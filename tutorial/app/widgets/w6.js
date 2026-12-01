/* W6 · 量化位宽探针（第 8 章）
   受保护文件。

   公式（出处见第 3 章与第 8 章正文）：
     权重字节     = params × weight_bytes × (1 + factor_overhead)
     算术强度     = 2 × batch / weight_bytes                （decode，分母是每参数字节数）
     缓存可用     = vram × 0.90 − 权重字节
     并发上限     = 缓存可用 / (per_token_kv × ctx_len)
     相对提速     = min(intensity, ridge) / min(intensity_fp16, ridge)
       —— 受带宽限制时时间正比于搬运量，越过拐点后不再提速

   缩放因子开销（2026-11-29 定口径，T-CHROME-1）：
   同一件事有三种算法，差将近一倍，所以这里把三个都写出来再选一个：

     每组一个 FP16 因子                16 bit / 128 / 4 bit = 3.125%
     GPTQ 实测（group size 128）       0.15 位/权重 ÷ 4 位  = 3.75%   ← 本组件采用
     FP16 因子 + FP16 零点（非对称）   32 bit / 128 / 4 bit = 6.25%

   取 3.75%，理由是**第 8 章正文用的就是这个数，而它有页级出处**
   （GPTQ p.7：group size 128 的开销约 0.15 位/权重）。
   这个组件原先写的是 0.06（6.25% 那一档），**而它自己的注释写的是「一个 FP16 因子」
   也就是 3.125%——三个数三个口径，彼此都对不上**，现在统一到有出处的那个。
   换成非对称量化（带零点）时该用 0.0625，这一行按你的实现改。
*/
function initW6(root) {
  var FMT = [
    { n: "FP16", b: 2, ov: 0 },
    { n: "INT8", b: 1, ov: 0.02 },
    { n: "4-bit（每组 128）", b: 0.5, ov: 0.0375 }
  ];
  var BATCH = [1, 2, 4, 8, 16, 32, 64, 128];

  root.innerHTML =
    '<div class="w-head">量化位宽探针</div>' +
    '<p class="w-sub">同时看三件事：显存、并发上限、相对提速。注意它们不是同一个倍数。</p>' +
    '<div class="w-row"><label for="w6p">参数量 B</label>' +
      '<input type="range" id="w6p" min="1" max="70" step="1" value="7"><span class="w-out" id="w6pv"></span></div>' +
    '<div class="w-row"><label for="w6v">显存 GB</label>' +
      '<input type="range" id="w6v" min="8" max="96" step="4" value="12"><span class="w-out" id="w6vv"></span></div>' +
    '<div class="w-row"><label for="w6b">批大小</label>' +
      '<input type="range" id="w6b" min="0" max="7" step="1" value="0"><span class="w-out" id="w6bv"></span></div>' +
    '<div class="w-row"><label for="w6r">卡的拐点</label>' +
      '<input type="range" id="w6r" min="30" max="300" step="5" value="115"><span class="w-out" id="w6rv"></span></div>' +
    '<div id="w6out" style="margin-top:.7rem"></div>';

  var q = function (s) { return root.querySelector(s); };

  function draw() {
    var P = +q("#w6p").value, V = +q("#w6v").value;
    var batch = BATCH[+q("#w6b").value], ridge = +q("#w6r").value;
    q("#w6pv").textContent = P + "B";
    q("#w6vv").textContent = V + " GB";
    q("#w6bv").textContent = batch;
    q("#w6rv").textContent = ridge;

    /* 单 token 的 KV 要随模型大小变。原先这里硬编码 7B 的层数（32），
       于是把参数量拖到 70B 时仍按 7B 的单价算，并发上限高估约 2.5 倍（第 4 轮）。
       按 Llama 族 GQA 的形状取：头维 128、KV 头 8、层数随参数量在 32（7B）到 80（70B）之间线性取。 */
    var layers = Math.round(32 + (P - 7) / (70 - 7) * (80 - 32));
    layers = Math.max(16, Math.min(96, layers));
    var perTok = 2 * layers * 8 * 128 * 2;   // 2(K/V) × 层 × KV头 × 头维 × 2 字节
    var ctx = 2048;
    var base = null;

    var rows = FMT.map(function (f) {
      var wb = P * 1e9 * f.b * (1 + f.ov);
      var budget = V * 1e9 * 0.90 - wb;
      var conc = budget > 0 ? Math.floor(budget / (perTok * ctx)) : 0;
      var inten = 2 * batch / f.b;
      var eff = Math.min(inten, ridge);
      if (base === null) base = eff;
      return { f: f, wb: wb, budget: budget, conc: conc, inten: inten, speed: eff / base };
    });

    q("#w6out").innerHTML =
      '<table style="width:100%;border-collapse:collapse;font:400 .82rem/1.7 var(--font-m)">' +
      '<tr style="color:var(--muted)"><th style="text-align:left;padding:.3rem 0">格式</th>' +
      '<th style="text-align:right">权重</th><th style="text-align:right">并发上限</th>' +
      '<th style="text-align:right">算术强度</th><th style="text-align:right">相对提速</th></tr>' +
      rows.map(function (r) {
        var fit = r.budget > 0;
        var col = !fit ? "var(--fig-bad)" : r.conc >= 16 ? "var(--fig-good)" : "var(--fig-warn)";
        return '<tr style="border-top:1px solid var(--line)">' +
          '<td style="padding:.35rem 0">' + r.f.n + "</td>" +
          '<td style="text-align:right">' + (r.wb / 1e9).toFixed(1) + " GB</td>" +
          '<td style="text-align:right;color:' + col + '">' + (fit ? r.conc + " 条" : "装不下") + "</td>" +
          '<td style="text-align:right">' + r.inten.toFixed(0) + "</td>" +
          '<td style="text-align:right">' + (fit ? r.speed.toFixed(2) + "×" : "—") + "</td></tr>";
      }).join("") + "</table>" +
      '<p style="font:400 .8rem/1.7 var(--font-m);color:var(--muted);margin-top:.5rem">' +
      (BATCH[+q("#w6b").value] * 2 / 0.5 > ridge
        ? "当前批大小下 4-bit 已越过拐点，<b>再降位宽只省显存、不再提速</b>——和图 8-4 一致。"
        : "当前批大小下三种格式都在拐点左边，<b>提速倍数接近位宽比</b>。把批调大试试。") +
      "<br>并发上限按上下文 " + ctx + " token、<b>" + layers +
      " 层 GQA（8 个 KV 头、头维 128）</b>算，单 token 缓存 " +
      (perTok / 1048576).toFixed(3) + " MB——<b>层数随参数量变</b>，" +
      "所以把参数量拖大时并发上限会掉得比「权重变大」这一项更快。" +
      "</p>";
  }

  ["#w6p", "#w6v", "#w6b", "#w6r"].forEach(function (s) {
    root.querySelector(s).addEventListener("input", draw);
  });
  draw();
}
