/* W2 · Warp 合并访存与 32B Sector 可视化器（Ch01）
   物理模型（NVIDIA Volta/Ampere/Ada/Hopper L2/Global Memory 32B Sector 事务）：
     - 1 个 Warp = 32 个线程 (lane = 0..31)
     - 标量 float: elemBytes = 4；向量化 float4: elemBytes = 16
     - lane i 访问字节区间 [ (offset + i * stride) * elemBytes , + elemBytes - 1 ]
     - 显存按 32 字节 Sector 搬运：sectorId = floor(byteAddr / 32)
     - 实际搬运字节 = distinct(sectorId) * 32
     - 有效带宽利用率 = (32 * elemBytes) / (distinct(sectorId) * 32) * 100%
   出处：NVIDIA CUDA C++ Best Practices Guide (Coalesced Access) */
(function () {
  "use strict";

  window.initW2 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W2 · 互动模拟</span>32-Thread Warp 合并访存与 32B Sector 探针</div>' +
      '<div class="w-sub">调大「访存步幅 Stride」或「未对齐偏移」，直观看到显存控制器被迫多搬了多少浪费的 32B 数据块。</div>' +
      '<div class="w-row"><label for="w2-type">访存类型</label>' +
        '<select id="w2-type"><option value="4">标量 float（4 B / 线程 · LDG.32）</option><option value="16">向量化 float4（16 B / 线程 · LDG.128）</option></select>' +
        '<span class="w-out" id="w2-type-v">128 B / Warp</span></div>' +
      '<div class="w-row"><label for="w2-stride">线程步幅 Stride</label>' +
        '<input id="w2-stride" type="range" min="1" max="32" step="1" value="1">' +
        '<span class="w-out" id="w2-stride-v">stride = 1</span></div>' +
      '<div class="w-row"><label for="w2-off">首地址偏移（float）</label>' +
        '<input id="w2-off" type="range" min="0" max="15" step="1" value="0">' +
        '<span class="w-out" id="w2-off-v">+0 floats (0 B)</span></div>' +
      '<div class="w-stats" id="w2-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w2-svg" viewBox="0 0 680 186" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="32B 显存 Sector 命中与浪费可视化"></svg></div>' +
      '<p class="w-note" id="w2-note"></p>';

    var elT = root.querySelector("#w2-type");
    var elS = root.querySelector("#w2-stride");
    var elO = root.querySelector("#w2-off");

    function update() {
      var elemB = parseInt(elT.value, 10);
      var stride = parseInt(elS.value, 10);
      var offFloats = parseInt(elO.value, 10);
      var offB = offFloats * 4;

      root.querySelector("#w2-type-v").textContent = (32 * elemB) + " B / Warp";
      root.querySelector("#w2-stride-v").textContent = "stride = " + stride;
      root.querySelector("#w2-off-v").textContent = "+" + offFloats + " floats (" + offB + " B)";

      var misaligned = (elemB === 16) && (offB % 16 !== 0);
      var sectorMap = {};
      var slotUsed = {}; // word(4B) index -> true
      for (var lane = 0; lane < 32; lane++) {
        var baseB = offB + lane * stride * elemB;
        for (var b = 0; b < elemB; b += 4) {
          var addr = baseB + b;
          var sec = Math.floor(addr / 32);
          sectorMap[sec] = (sectorMap[sec] || 0) + 1;
          slotUsed[Math.floor(addr / 4)] = true;
        }
      }
      var secIds = Object.keys(sectorMap).map(Number).sort(function (a, b) { return a - b; });
      var reqB = 32 * elemB;
      var xferB = secIds.length * 32;
      var eff = (reqB / xferB) * 100;
      var lossPct = 100 - eff;
      var eCls = misaligned ? "bad" : (eff >= 95 ? "good" : eff >= 50 ? "warn" : "bad");

      root.querySelector("#w2-stats").innerHTML =
        '<div class="w-stat"><span>Warp 有效需求字节</span><b>' + reqB + ' B</b></div>' +
        '<div class="w-stat"><span>触发 32B Sector 数</span><b>' + secIds.length + ' 个 (' + xferB + ' B)</b></div>' +
        '<div class="w-stat"><span>总线有效利用率</span><b class="' + eCls + '">' + (misaligned ? '硬件异常!' : eff.toFixed(1) + '%') + '</b></div>' +
        '<div class="w-stat"><span>单次事务倍率</span><b>' + (xferB / reqB).toFixed(2) + '× 搬运</b></div>';

      /* 绘制前 16 个命中的 32B Sector，每个 Sector 拆成 8 个 float 小格 */
      var showN = Math.min(secIds.length, 16);
      var svg = '<text x="12" y="18" font-size="11.5" fill="var(--fig-muted)">' +
        '展示前 ' + showN + ' 个被触发的 32B Sector（每格 = 1 个 float 4B · 绿=需要 · 灰红=浪费）</text>';
      var cols = 4, cw = 158, ch = 26, gx = 10, gy = 8;
      for (var i = 0; i < showN; i++) {
        var sid = secIds[i];
        var r = Math.floor(i / cols), c = i % cols;
        var sx = 12 + c * (cw + gx);
        var sy = 28 + r * (ch + gy);
        svg += '<rect x="' + sx + '" y="' + sy + '" width="' + cw + '" height="' + ch + '" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>';
        svg += '<text x="' + (sx + 4) + '" y="' + (sy + 17) + '" font-size="10.5" fill="var(--fig-muted)">S' + sid + '</text>';
        for (var k = 0; k < 8; k++) {
          var wid = sid * 8 + k;
          var hit = !!slotUsed[wid];
          var bx = sx + 38 + k * 14.5;
          svg += '<rect x="' + bx.toFixed(1) + '" y="' + (sy + 5) + '" width="11.5" height="16" rx="2" fill="' +
            (hit ? (misaligned ? "var(--fig-bad)" : "var(--fig-good)") : "var(--fig-bad)") +
            '" fill-opacity="' + (hit ? "0.78" : "0.18") + '"/>';
        }
      }
      if (secIds.length > showN) {
        svg += '<text x="12" y="176" font-size="11" font-weight="600" fill="var(--fig-bad)">…还有另外 ' + (secIds.length - showN) + ' 个被拆散的 32B Sector 未画出！</text>';
      }
      root.querySelector("#w2-svg").innerHTML = svg;

      var note = "";
      if (misaligned) {
        note = "危险！float4 要求首地址 16 字节对齐（当前偏移 +" + offB + " B，模 16 ≠ 0）。在真实 GPU 上强转 float4* 会直接报 cudaErrorMisalignedAddress 崩溃！";
      } else if (stride === 1 && offB % 32 === 0) {
        note = "完美合并访存：100% 满载，零多余 Sector！" + (elemB === 16 ? " float4 更把每条指令搬运量扩大到 4 倍（512 B / Warp）。" : " 试着切换成 float4 看单次指令搬运量如何翻 4 倍。");
      } else if (stride === 1) {
        note = "首地址未按 32B 对齐会导致头尾多跨 1 个 Sector（多搬 " + (xferB - reqB) + " B），当前单次事务有效利用率损失 " + lossPct.toFixed(1) + "%（尽量保持 32B/128B 对齐即可消除）。";
      } else {
        note = "跨步 stride = " + stride + " 导致每个 Sector 里大部分字节被白白浪费，有效显存带宽仅剩理论值的 " + eff.toFixed(1) + "%！";
      }
      root.querySelector("#w2-note").textContent = note;
    }

    elT.addEventListener("change", update);
    elS.addEventListener("input", update);
    elO.addEventListener("input", update);
    update();
  };
})();
