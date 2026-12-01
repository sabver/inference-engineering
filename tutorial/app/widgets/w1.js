/* W1 · roofline 探针（第 2 章）
   受保护文件。

   公式（出处见第 2 章正文）：
     算术强度  intensity = 2 × params × batch / (params × dtype_bytes) = 2 × batch / dtype_bytes
       —— decode 阶段的读取量以权重为主，故分母用权重字节数
     硬件拐点  ridge = peak_flops / bandwidth
     可达算力  achieved = min(intensity × bandwidth, peak_flops)
     利用率    util = achieved / peak_flops

   预设卡的数字：RTX 4070 的 504 GB/s 与 29.1 TFLOPS(FP32) 来自多家规格站一致口径；
   FP16 Tensor 取 58.2 TFLOPS。

   2026-11-29 改口径（第 2、5 章的结论，T-CHROME-1）：
   这里原先有第二个预设叫「保守口径 29.15」，注释说「若 FP16 实际等于 FP32 速率」。
   **那条岔路已经被排除了**：29.15 不是 FP16 的另一种口径，它就是 CUDA Core 的 FP32 速率，
   可以用 46 SM × 4 子分区 × 32 核 × 2(FMA) × 2.47 GHz 原样复算出来；
   在数据中心卡（如 H100）上 Tensor Core 比 CUDA Core 高一个数量级，消费级 4070 上 58.2 也是 29.15 的 2 倍。拿它去算拐点会得到错的数，
   所以那个预设已删除，换成「标称打八折」——scaling-book 说 H100/B200 实际
   只跑到标称峰值的 80–85%，这才是真正该做的保守估计。
   其余预设为常见档位的量级参考，**用于演示形状，不要当作规格表引用**。
*/
function initW1(root) {
  var CARDS = [
    { n: "RTX 4070（你的卡）", bw: 504, tf: 58.2, note: "FP16 Tensor 标称值" },
    { n: "RTX 4070 · 标称打八折", bw: 504, tf: 46.6, note: "实际可达约标称的 80–85%，见第 2 章" },
    { n: "A100 80GB 量级", bw: 2039, tf: 312, note: "量级参考，非规格表引用" },
    { n: "H100 SXM 量级", bw: 3350, tf: 989, note: "量级参考，非规格表引用" }
  ];

  root.innerHTML =
    '<div class="w-head">roofline 探针</div>' +
    '<p class="w-sub">拖批大小，看工作点在屋顶线上往哪走。拐点之前加批几乎免费，之后就要别人等。</p>' +
    '<div class="w-row"><label for="w1card">卡</label>' +
      '<select id="w1card" style="flex:1;min-width:10rem;font:400 .8rem/1 var(--font-m);padding:.45rem;' +
      'background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px">' +
      CARDS.map(function (c, i) { return '<option value="' + i + '">' + c.n + "</option>"; }).join("") +
      "</select></div>" +
    '<div class="w-row"><label for="w1b">批大小</label>' +
      '<input type="range" id="w1b" min="0" max="9" step="1" value="0">' +
      '<span class="w-out" id="w1bv"></span></div>' +
    '<div class="w-row"><label for="w1d">权重精度</label>' +
      '<input type="range" id="w1d" min="0" max="2" step="1" value="2">' +
      '<span class="w-out" id="w1dv"></span></div>' +
    '<svg id="w1svg" viewBox="0 0 640 260" style="width:100%;height:auto;margin-top:.6rem"></svg>' +
    '<div id="w1out" style="font:400 .85rem/1.9 var(--font-m);margin-top:.5rem"></div>';

  var sel = root.querySelector("#w1card"), ib = root.querySelector("#w1b"), id_ = root.querySelector("#w1d");
  var ob = root.querySelector("#w1bv"), od = root.querySelector("#w1dv");
  var svg = root.querySelector("#w1svg"), out = root.querySelector("#w1out");
  var BATCHES = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
  /* 原先滑块是 min=1 max=4 step=1，于是有「3 字节 (24-bit)」这么一档不存在的精度，
     而**最常用的 4-bit 反而给不出来**（第 4 轮）。现在改成显式的档位表。 */
  var DTYPES = [
    { b: 0.5, n: "4-bit（仅权重）" },
    { b: 1, n: "INT8 / FP8" },
    { b: 2, n: "FP16 / BF16" }
  ];

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  function draw() {
    var c = CARDS[+sel.value];
    var batch = BATCHES[+ib.value];
    var dt = DTYPES[+id_.value], dbytes = dt.b;
    var intensity = 2 * batch / dbytes;          // FLOP per byte of weights
    var ridge = c.tf * 1e12 / (c.bw * 1e9);      // FLOP per byte
    var achieved = Math.min(intensity * c.bw * 1e9, c.tf * 1e12) / 1e12;  // TFLOPS
    var util = achieved / c.tf;

    ob.textContent = batch;
    od.textContent = dbytes + " 字节 · " + dt.n;

    /* 对数横轴：1 .. 4096 FLOP/byte。
       原先只画到 1024（除以 10），而加了 4-bit 这一档之后，
       批 512 的强度是 2×512÷0.5 = **2048**，算出来的 curX = 665 > viewBox 的 640，
       工作点直接飞出画布看不见（第 6 轮）。档位表能取到的最大强度就是 2048，
       所以把轴拉到 4096 留一档余量。 */
    var LXMAX = 12;                       // log2(4096)
    var X0 = 56, X1 = 610, Y0 = 210, Y1 = 28;
    var lx = function (v) { return X0 + (Math.log2(Math.max(v, 1)) / LXMAX) * (X1 - X0); };
    var ly = function (v) { return Y0 - (v / c.tf) * (Y0 - Y1); };

    var ridgeX = lx(ridge), curX = lx(intensity), curY = ly(achieved);
    var parts = [];
    parts.push('<line x1="' + X0 + '" y1="' + Y0 + '" x2="' + X1 + '" y2="' + Y0 + '" stroke="var(--fig-line)" stroke-width="1.5"/>');
    parts.push('<line x1="' + X0 + '" y1="' + Y1 + '" x2="' + X0 + '" y2="' + Y0 + '" stroke="var(--fig-line)" stroke-width="1.5"/>');
    [1, 8, 64, 512, 4096].forEach(function (v) {
      parts.push('<text x="' + lx(v) + '" y="' + (Y0 + 16) + '" text-anchor="middle" font-size="10" fill="var(--fig-muted)">' + v + "</text>");
    });
    parts.push('<text x="' + ((X0 + X1) / 2) + '" y="' + (Y0 + 36) + '" text-anchor="middle" font-size="11" fill="var(--fig-muted)">算术强度 FLOP/byte（对数轴）</text>');
    parts.push('<text x="' + X0 + '" y="' + (Y1 - 8) + '" font-size="10" fill="var(--fig-muted)">' + c.tf + " TFLOPS</text>");
    /* 屋顶线的斜边。
       横轴是对数、纵轴是线性，所以 achieved = intensity × bw 在这张图上**不是直线**，
       而是一条指数曲线。第 4 轮之前这里画的是从 (X0,Y0) 到 (ridgeX,Y1) 的直线弦，
       而工作点是按真值 ly(achieved) 放的，于是圆点会悬在那条线下方最多 60 多 px。
       现在按真函数采样成折线，圆点就落在线上了。 */
    var slope = [];
    for (var si = 0; si <= 60; si++) {
      var iv = Math.pow(2, LXMAX * si / 60);             // 1 .. 4096 FLOP/byte
      if (iv > ridge) { slope.push([ridgeX, Y1]); break; }
      slope.push([lx(iv), ly(Math.min(iv * c.bw * 1e9, c.tf * 1e12) / 1e12)]);
    }
    parts.push('<path d="M' + slope.map(function (p) {
      return p[0].toFixed(1) + "," + p[1].toFixed(1);
    }).join(" L") + '" stroke="var(--fig-b)" stroke-width="2.5" fill="none"/>');
    parts.push('<line x1="' + ridgeX + '" y1="' + Y1 + '" x2="' + X1 + '" y2="' + Y1 + '" stroke="var(--fig-a)" stroke-width="2.5"/>');
    parts.push('<line x1="' + ridgeX + '" y1="' + Y1 + '" x2="' + ridgeX + '" y2="' + Y0 + '" stroke="var(--fig-c)" stroke-width="1.2" stroke-dasharray="4 4"/>');
    parts.push('<text x="' + ridgeX + '" y="' + (Y1 - 8) + '" text-anchor="middle" font-size="11" fill="var(--fig-c)">拐点 ' + ridge.toFixed(0) + "</text>");
    /* 工作点 */
    parts.push('<line x1="' + curX + '" y1="' + curY + '" x2="' + curX + '" y2="' + Y0 + '" stroke="var(--fig-muted)" stroke-width="1" stroke-dasharray="3 3"/>');
    parts.push('<circle cx="' + curX + '" cy="' + curY + '" r="6" fill="' + (intensity >= ridge ? "var(--fig-good)" : "var(--fig-bad)") + '"/>');
    svg.innerHTML = parts.join("");

    var bound = intensity >= ridge ? "受算力限制" : "受带宽限制";
    var need = Math.ceil(ridge * dbytes / 2);
    out.innerHTML =
      "算术强度 <b>" + intensity.toFixed(1) + "</b> FLOP/byte　·　拐点 <b>" + ridge.toFixed(0) + "</b>　·　" +
      '<span style="color:' + (intensity >= ridge ? "var(--fig-good)" : "var(--fig-bad)") + '">' + bound + "</span><br>" +
      "算力利用率 <b>" + (util * 100).toFixed(1) + "%</b>" +
      (intensity < ridge
        ? "　→　批加到约 <b>" + need + "</b> 才能喂饱这张卡"
        : "　→　已越过拐点，再加批只增延迟不增吞吐") +
      '<br><span style="color:var(--muted)">' + esc(c.note) +
      "　·　拐点按 <b>FP16 Tensor</b> 算力算：<b>仅权重量化（W4A16）不改算力</b>，" +
      "所以压位宽是把工作点往右推、拐点不动；而 W8A8 之类算力也跟着翻倍的，拐点会一起右移，" +
      "两边同时变，相对位置不变。</span>";
  }

  sel.addEventListener("change", draw);
  ib.addEventListener("input", draw);
  id_.addEventListener("input", draw);
  draw();
}
