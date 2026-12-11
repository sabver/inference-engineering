/* W7 · PTX mma.sync.aligned.m16n8k16 32-Lane 精确寄存器 Fragment 探针（Ch07）
   严格依据 NVIDIA PTX ISA §9.7.14 (mma.sync.aligned.m16n8k16.row.col.f32.f16.f16.f32)：
     - lane ∈ [0, 31], groupID = lane >> 2 (0..7), tid = lane & 3 (0..3)
     - A [16×16] (4 regs a0..a3, 每 reg 装 2 个 f16)
     - B [16×8]  (2 regs b0..b1, 每 reg 装 2 个 f16)
     - C/D [16×8] (4 FP32 regs c0..c3)
   出处：NVIDIA PTX ISA Official Specification */
(function () {
  "use strict";

  window.initW7 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W7 · 互动探针</span>PTX <code>mma.m16n8k16</code> 32-Lane 精确寄存器分布</div>' +
      '<div class="w-sub">拖动 <code>Lane ID (0..31)</code>，实时高亮该线程在 <b>A (16×16)</b>、<b>B (16×8)</b> 与 <b>C/D (16×8)</b> 中持有的全部寄存器元素——15 秒看懂 <code>ldmatrix.x4</code> 为什么天生对齐 8×8 块！</div>' +
      '<div class="w-row"><label for="w7-lane">选中线程 Lane</label>' +
        '<input id="w7-lane" type="range" min="0" max="31" step="1" value="0">' +
        '<span class="w-out" id="w7-lane-v">Lane 0</span></div>' +
      '<div class="w-stats" id="w7-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w7-svg" viewBox="0 0 680 242" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="mma.m16n8k16 中选中线程在 A、B、C 三个矩阵中的精确寄存器落点"></svg></div>' +
      '<p class="w-note" id="w7-note"></p>';

    var elL = root.querySelector("#w7-lane");

    function update() {
      var lane = parseInt(elL.value, 10);
      var g = lane >> 2;
      var t = lane & 3;
      root.querySelector("#w7-lane-v").textContent = "Lane " + lane + " (g=" + g + ", t=" + t + ")";

      root.querySelector("#w7-stats").innerHTML =
        '<div class="w-stat"><span>groupID = lane &gt;&gt; 2</span><b>' + g + '（行组 0..7）</b></div>' +
        '<div class="w-stat"><span>tid = lane &amp; 3</span><b>' + t + '（列对 ' + (t * 2) + ',' + (t * 2 + 1) + '）</b></div>' +
        '<div class="w-stat"><span>A 碎片 (a0..a3)</span><b class="good">4 regs = 8 FP16</b></div>' +
        '<div class="w-stat"><span>B / C 碎片</span><b>2 regs / 4 FP32</b></div>';

      var p = [];
      var cs = 11.5;

      /* 绘制矩阵 A [16 × 16] at (16, 32) */
      var ax0 = 16, ay0 = 32;
      p.push('<text x="' + (ax0 + 8 * cs) + '" y="22" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">A [16×16]（4 块 8×8）</text>');
      var aHits = {};
      aHits[g + "," + (t * 2)] = "a0";     aHits[g + "," + (t * 2 + 1)] = "a0";
      aHits[(g + 8) + "," + (t * 2)] = "a1"; aHits[(g + 8) + "," + (t * 2 + 1)] = "a1";
      aHits[g + "," + (t * 2 + 8)] = "a2"; aHits[g + "," + (t * 2 + 9)] = "a2";
      aHits[(g + 8) + "," + (t * 2 + 8)] = "a3"; aHits[(g + 8) + "," + (t * 2 + 9)] = "a3";

      var aCols = { a0: "var(--fig-a)", a1: "var(--fig-c)", a2: "var(--fig-good)", a3: "var(--fig-warn)" };
      for (var r = 0; r < 16; r++) {
        for (var c = 0; c < 16; c++) {
          var key = r + "," + c, tag = aHits[key];
          var x = (ax0 + c * cs).toFixed(1), y = (ay0 + r * cs).toFixed(1);
          p.push('<rect x="' + x + '" y="' + y + '" width="' + (cs - 1.2).toFixed(1) + '" height="' + (cs - 1.2).toFixed(1) + '" rx="1.5" fill="' + (tag ? aCols[tag] : 'var(--fig-surface)') + '" fill-opacity="' + (tag ? '0.88' : '1') + '" stroke="' + (tag ? aCols[tag] : 'var(--fig-line)') + '" stroke-width="0.6"/>');
        }
      }
      p.push('<line x1="' + (ax0 + 8 * cs) + '" y1="' + ay0 + '" x2="' + (ax0 + 8 * cs) + '" y2="' + (ay0 + 16 * cs) + '" stroke="var(--fig-ink)" stroke-width="1.2" stroke-dasharray="3 2"/>');
      p.push('<line x1="' + ax0 + '" y1="' + (ay0 + 8 * cs) + '" x2="' + (ax0 + 16 * cs) + '" y2="' + (ay0 + 8 * cs) + '" stroke="var(--fig-ink)" stroke-width="1.2" stroke-dasharray="3 2"/>');

      p.push('<text x="218" y="128" text-anchor="middle" font-size="16" font-weight="600" fill="var(--fig-ink)">×</text>');

      /* 绘制矩阵 B [16 × 8] at (236, 32) */
      var bx0 = 236, by0 = 32;
      p.push('<text x="' + (bx0 + 4 * cs) + '" y="22" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">B [16×8] (2块)</text>');
      var bHits = {};
      bHits[(t * 2) + "," + g] = "b0";     bHits[(t * 2 + 1) + "," + g] = "b0";
      bHits[(t * 2 + 8) + "," + g] = "b1"; bHits[(t * 2 + 9) + "," + g] = "b1";
      for (var r2 = 0; r2 < 16; r2++) {
        for (var c2 = 0; c2 < 8; c2++) {
          var k2 = r2 + "," + c2, t2 = bHits[k2];
          var x2 = (bx0 + c2 * cs).toFixed(1), y2 = (by0 + r2 * cs).toFixed(1);
          var bc = t2 === "b0" ? "var(--fig-c)" : "var(--fig-warn)";
          p.push('<rect x="' + x2 + '" y="' + y2 + '" width="' + (cs - 1.2).toFixed(1) + '" height="' + (cs - 1.2).toFixed(1) + '" rx="1.5" fill="' + (t2 ? bc : 'var(--fig-surface)') + '" fill-opacity="' + (t2 ? '0.88' : '1') + '" stroke="' + (t2 ? bc : 'var(--fig-line)') + '" stroke-width="0.6"/>');
        }
      }
      p.push('<line x1="' + bx0 + '" y1="' + (by0 + 8 * cs) + '" x2="' + (bx0 + 8 * cs) + '" y2="' + (by0 + 8 * cs) + '" stroke="var(--fig-ink)" stroke-width="1.2" stroke-dasharray="3 2"/>');

      p.push('<text x="348" y="128" text-anchor="middle" font-size="16" font-weight="600" fill="var(--fig-ink)">=</text>');

      /* 绘制矩阵 C/D [16 × 8] at (368, 32) */
      var cx0 = 368, cy0 = 32;
      p.push('<text x="' + (cx0 + 4 * cs) + '" y="22" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">C/D [16×8] (FP32)</text>');
      var cHits = {};
      cHits[g + "," + (t * 2)] = "c0";         cHits[g + "," + (t * 2 + 1)] = "c1";
      cHits[(g + 8) + "," + (t * 2)] = "c2";   cHits[(g + 8) + "," + (t * 2 + 1)] = "c3";
      for (var r3 = 0; r3 < 16; r3++) {
        for (var c3 = 0; c3 < 8; c3++) {
          var k3 = r3 + "," + c3, t3 = cHits[k3];
          var x3 = (cx0 + c3 * cs).toFixed(1), y3 = (cy0 + r3 * cs).toFixed(1);
          p.push('<rect x="' + x3 + '" y="' + y3 + '" width="' + (cs - 1.2).toFixed(1) + '" height="' + (cs - 1.2).toFixed(1) + '" rx="1.5" fill="' + (t3 ? 'var(--fig-good)' : 'var(--fig-surface)') + '" fill-opacity="' + (t3 ? '0.88' : '1') + '" stroke="' + (t3 ? 'var(--fig-good)' : 'var(--fig-line)') + '" stroke-width="0.6"/>');
        }
      }
      p.push('<line x1="' + cx0 + '" y1="' + (cy0 + 8 * cs) + '" x2="' + (cx0 + 8 * cs) + '" y2="' + (cy0 + 8 * cs) + '" stroke="var(--fig-ink)" stroke-width="1.2" stroke-dasharray="3 2"/>');

      /* 右侧精确坐标读数面板 */
      p.push('<rect x="478" y="32" width="190" height="184" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>');
      p.push('<text x="490" y="54" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Lane ' + lane + ' 持有坐标：</text>');
      p.push('<text x="490" y="76" font-size="10.5" fill="var(--fig-a)">a0: A[' + g + '][' + (t * 2) + ',' + (t * 2 + 1) + ']</text>');
      p.push('<text x="490" y="94" font-size="10.5" fill="var(--fig-c)">a1: A[' + (g + 8) + '][' + (t * 2) + ',' + (t * 2 + 1) + ']</text>');
      p.push('<text x="490" y="112" font-size="10.5" fill="var(--fig-good)">a2: A[' + g + '][' + (t * 2 + 8) + ',' + (t * 2 + 9) + ']</text>');
      p.push('<text x="490" y="130" font-size="10.5" fill="var(--fig-warn)">a3: A[' + (g + 8) + '][' + (t * 2 + 8) + ',' + (t * 2 + 9) + ']</text>');
      p.push('<text x="490" y="154" font-size="10.5" fill="var(--fig-c)">b0/b1: B[' + (t * 2) + '..' + (t * 2 + 1) + ' &amp; +8][' + g + ']</text>');
      p.push('<text x="490" y="178" font-size="10.5" fill="var(--fig-good)">c0,c1: C[' + g + '][' + (t * 2) + ',' + (t * 2 + 1) + ']</text>');
      p.push('<text x="490" y="196" font-size="10.5" fill="var(--fig-good)">c2,c3: C[' + (g + 8) + '][' + (t * 2) + ',' + (t * 2 + 1) + ']</text>');

      p.push('<text x="16" y="232" font-size="10.5" fill="var(--fig-muted)">虚线标出 8×8 硬件基本块：A 正好是 4 块 8×8（ldmatrix.x4），B 是 2 块 8×8（ldmatrix.x2.trans）！</text>');

      root.querySelector("#w7-svg").innerHTML = p.join("");
      root.querySelector("#w7-note").textContent =
        "Lane " + lane + " 写回输出矩阵 C 时，只需把寄存器 c0, c1 写到 C[" + g + "][" + (t * 2) + ".." + (t * 2 + 1) + "]、c2, c3 写到 C[" + (g + 8) + "][" + (t * 2) + ".." + (t * 2 + 1) + "]——这就是 LeetCUDA 里 hgemm/mma/ 写回 Epilogue 的全部秘密！";
    }

    elL.addEventListener("input", update);
    update();
  };
})();
