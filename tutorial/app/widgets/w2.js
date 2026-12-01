/* W2 · 显存与并发计算器（第 3 章）
   受保护文件。

   公式（出处见第 3 章正文与 Handbook 的显存计算一节；1 GB = 1024 MB，与第 3 章及附录 B 统一二进制口径）：
     权重字节      = params × weight_bytes
     单 token 缓存 = 2 × layers × kv_heads × head_dim × kv_bytes
     可用于缓存    = 显存总量 × util − 权重字节          （util 默认 0.90，留给激活与框架）
     可容纳 token  = 可用于缓存 ÷ 单 token 缓存
     并发上限      = 可容纳 token ÷ 每条上下文长度

   预设取常见的 7B / 13B 量级配置，用于演示量级关系；
   **真用的时候请把数字换成你自己模型 config.json 里的值。**
*/
function initW2(root) {
  var PRESETS = [
    { n: "7B · 多头注意力", p: 7, layers: 32, kv: 32, hd: 128 },
    { n: "7B · 分组查询（8 KV 头）", p: 7, layers: 32, kv: 8, hd: 128 },
    { n: "13B · 分组查询（8 KV 头）", p: 13, layers: 40, kv: 8, hd: 128 },
    { n: "3B · 分组查询（4 KV 头）", p: 3, layers: 28, kv: 4, hd: 128 }
  ];
  var WB = [[0.5, "4-bit"], [1, "INT8"], [2, "FP16"]];
  var LENS = [512, 1024, 2048, 4096, 8192, 16384, 32768];

  root.innerHTML =
    '<div class="w-head">显存与并发计算器</div>' +
    '<p class="w-sub">先算再开机。显存不够时，看看哪个旋钮最划算。</p>' +
    '<div class="w-row"><label for="w2m">模型</label>' +
      '<select id="w2m" style="flex:1;min-width:11rem;font:400 .8rem/1 var(--font-m);padding:.45rem;' +
      'background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px">' +
      PRESETS.map(function (p, i) { return '<option value="' + i + '">' + p.n + "</option>"; }).join("") + "</select></div>" +
    '<div class="w-row"><label for="w2v">显存 GB</label>' +
      '<input type="range" id="w2v" min="8" max="96" step="4" value="12"><span class="w-out" id="w2vv"></span></div>' +
    '<div class="w-row"><label for="w2w">权重精度</label>' +
      '<input type="range" id="w2w" min="0" max="2" step="1" value="0"><span class="w-out" id="w2wv"></span></div>' +
    '<div class="w-row"><label for="w2k">缓存精度</label>' +
      '<input type="range" id="w2k" min="0" max="2" step="1" value="2"><span class="w-out" id="w2kv"></span></div>' +
    '<div class="w-row"><label for="w2l">上下文长度</label>' +
      '<input type="range" id="w2l" min="0" max="6" step="1" value="2"><span class="w-out" id="w2lv"></span></div>' +
    '<svg id="w2svg" viewBox="0 0 640 86" style="width:100%;height:auto;margin:.7rem 0 .4rem"></svg>' +
    '<div id="w2out" style="font:400 .85rem/1.9 var(--font-m)"></div>';

  var q = function (s) { return root.querySelector(s); };
  var els = { m: q("#w2m"), v: q("#w2v"), w: q("#w2w"), k: q("#w2k"), l: q("#w2l") };

  function draw() {
    var P = PRESETS[+els.m.value];
    var vram = +els.v.value;
    var wb = WB[+els.w.value], kb = WB[+els.k.value];
    var len = LENS[+els.l.value];
    var UTIL = 0.90;

    q("#w2vv").textContent = vram + " GB";
    q("#w2wv").textContent = wb[1];
    q("#w2kv").textContent = kb[1];
    q("#w2lv").textContent = len.toLocaleString();

    /* 2026-11-30（第 5 轮复查收尾）：统一用二进制 GiB（1024³），与第 3 章正文、附录 B 及 perTok/1024 同口径。 */
    var GIB = 1024 * 1024 * 1024;
    var wBytes = P.p * GIB * wb[0];
    var perTok = 2 * P.layers * P.kv * P.hd * kb[0];
    var budget = vram * GIB * UTIL - wBytes;
    var toks = budget > 0 ? budget / perTok : 0;
    var conc = Math.floor(toks / len);

    var total = vram * GIB;
    var wFrac = Math.min(wBytes / total, 1);
    var cFrac = Math.max(Math.min(budget / total, 1 - wFrac), 0);
    var W = 600, X = 20;
    var bars =
      '<rect x="' + X + '" y="18" width="' + W + '" height="34" rx="6" fill="none" stroke="var(--fig-line)" stroke-width="1.5"/>' +
      '<rect x="' + X + '" y="18" width="' + (W * wFrac) + '" height="34" fill="var(--fig-a)" opacity="0.45"/>' +
      '<rect x="' + (X + W * wFrac) + '" y="18" width="' + (W * cFrac) + '" height="34" fill="var(--fig-b)" opacity="0.45"/>' +
      '<text x="' + (X + 8) + '" y="40" font-size="12" fill="var(--fig-ink)">权重 ' + (wBytes / GIB).toFixed(1) + " GB</text>" +
      (cFrac > 0.12 ? '<text x="' + (X + W * wFrac + 8) + '" y="40" font-size="12" fill="var(--fig-ink)">缓存可用 ' + (budget / GIB).toFixed(1) + " GB</text>" : "") +
      '<text x="' + X + '" y="74" font-size="11" fill="var(--fig-muted)">按可用显存的 ' + (UTIL * 100) + "% 计，其余留给激活与框架</text>";
    q("#w2svg").innerHTML = bars;

    var out;
    if (budget <= 0) {
      out = '<span style="color:var(--fig-bad)"><b>装不下。</b>光权重就要 ' + (wBytes / GIB).toFixed(1) +
        " GB，超过这张卡的可用显存。</span><br>试试把权重精度调低，或者换更大的卡。";
    } else {
      out = "单 token 缓存 <b>" + (perTok / 1024).toFixed(0) + "</b> KB　·　总共能装 <b>" +
        Math.round(toks).toLocaleString() + "</b> token<br>" +
        "在 " + len.toLocaleString() + " 长度下，并发上限约 <b style=\"color:" +
        (conc >= 32 ? "var(--fig-good)" : conc >= 8 ? "var(--fig-warn)" : "var(--fig-bad)") +
        '">' + conc + "</b> 条";
      /* 拐点跟着精度走：FP16 是 115，而 4-bit 仅权重量化把它左移到 29（第 3 章）。
         原先无条件按 32 判「离拐点还很远」，于是 7B GQA 4-bit（28–29 条）
         明明已经贴着 29，却被说成还很远（第 6 轮）。 */
      var ridge = wb[0] <= 0.5 ? 29 : wb[0] <= 1 ? 58 : 115;   // 权重字节数在 wb[0]
      if (conc < ridge * 0.6) {
        out += '<br><span style="color:var(--muted)">离这一档精度的算力拐点（≈ ' + ridge +
          '）还很远——瓶颈在显存，不在算力。</span>';
      } else if (conc < ridge * 1.4) {
        out += '<br><span style="color:var(--muted)"><b>已经贴着这一档精度的拐点（≈ ' + ridge +
          '）了</b>——显存和算力差不多同时到顶，这其实是最理想的工作点。</span>';
      } else {
        out += '<br><span style="color:var(--muted)">已经越过拐点（≈ ' + ridge +
          '）——再加并发是算力受限，不再是显存说了算。</span>';
      }
    }
    q("#w2out").innerHTML = out;
  }

  ["m", "v", "w", "k", "l"].forEach(function (k) {
    els[k].addEventListener(els[k].tagName === "SELECT" ? "change" : "input", draw);
  });
  draw();
}
