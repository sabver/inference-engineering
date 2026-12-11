/* W1 · SM 延迟隐藏与 Occupancy 模拟器（Ch00）
   物理模型（以 Ada SM 8.9 = 4 个子分区、每 SM 最多 48 个驻留 Warp 为基准）：
     - 每个子分区持有 w_sub = activeWarps / 4 个驻留 Warp
     - 每轮循环：每个 Warp 先做 workCycles 个算术周期，再发一次 HBM 访存等 memLatency 周期
     - 有效发射利用率 = min(100%, (w_sub * workCycles) / (workCycles + memLatency) * 100%)
     - 满载所需 Warp 按 4 子分区整倍取整：ceil(cycle / work) * 4
   出处：Modal GPU Glossary (Warp Scheduler / Occupancy) + NVIDIA CUDA Programming Guide */
(function () {
  "use strict";

  window.initW1 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W1 · 互动模拟</span>SM 延迟隐藏与 Occupancy 模拟器</div>' +
      '<div class="w-sub">拖动「每 SM 驻留 Warp 数」，观察一个 SM 子分区的发射管线如何从满屏红色 STALL 气泡变成连续满载。</div>' +
      '<div class="w-row"><label for="w1-warps">每 SM 驻留 Warp</label>' +
        '<input id="w1-warps" type="range" min="4" max="48" step="4" value="8">' +
        '<span class="w-out" id="w1-warps-v">8 Warps</span></div>' +
      '<div class="w-row"><label for="w1-lat">显存访存延迟</label>' +
        '<input id="w1-lat" type="range" min="100" max="600" step="20" value="400">' +
        '<span class="w-out" id="w1-lat-v">400 周期</span></div>' +
      '<div class="w-row"><label for="w1-work">每轮算术周期</label>' +
        '<input id="w1-work" type="range" min="4" max="64" step="4" value="20">' +
        '<span class="w-out" id="w1-work-v">20 周期</span></div>' +
      '<div class="w-stats" id="w1-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w1-svg" viewBox="0 0 680 132" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="SM 子分区时钟周期发射与停顿时间线"></svg></div>' +
      '<p class="w-note" id="w1-note"></p>';

    var elW = root.querySelector("#w1-warps");
    var elL = root.querySelector("#w1-lat");
    var elK = root.querySelector("#w1-work");
    var COLORS = ["var(--fig-a)", "var(--fig-c)", "var(--fig-good)", "var(--fig-warn)"];

    function update() {
      var warps = parseInt(elW.value, 10);
      var lat = parseInt(elL.value, 10);
      var work = parseInt(elK.value, 10);

      root.querySelector("#w1-warps-v").textContent = warps + " Warps (" + (warps * 32) + "T)";
      root.querySelector("#w1-lat-v").textContent = lat + " 周期";
      root.querySelector("#w1-work-v").textContent = work + " 周期";

      var wSub = warps / 4; // Ada/Ampere/Hopper 每 SM 4 个子分区
      var cycle = work + lat;
      var util = Math.min(100, (wSub * work / cycle) * 100);
      var stall = Math.max(0, 100 - util);
      var occ = (warps / 48) * 100;
      var needSub = Math.ceil(cycle / work);
      var needWarps = needSub * 4;

      var uCls = util >= 85 ? "good" : util >= 45 ? "warn" : "bad";
      root.querySelector("#w1-stats").innerHTML =
        '<div class="w-stat"><span>理论 Occupancy（48 上限）</span><b>' + occ.toFixed(0) + '%</b></div>' +
        '<div class="w-stat"><span>每子分区驻留 Warp</span><b>' + wSub + ' 个</b></div>' +
        '<div class="w-stat"><span>发射管线有效利用率</span><b class="' + uCls + '">' + util.toFixed(1) + '%</b></div>' +
        '<div class="w-stat"><span>显存等待 STALL 占比</span><b class="' + (stall > 30 ? "bad" : "good") + '">' + stall.toFixed(1) + '%</b></div>';

      /* 绘制 1 个子分区连续 60 格采样窗口 */
      var slots = 60;
      var busySlots = Math.min(slots, Math.round(slots * util / 100));
      var x0 = 12, y0 = 28, w = 656, sw = w / slots;
      var svg = '<text x="12" y="18" font-size="11.5" fill="var(--fig-muted)">单子分区指令发射窗口（共 ' + cycle + ' 周期一轮 · 实心=有效发射 · 虚线红框=显存 STALL 空泡）</text>';

      for (var i = 0; i < slots; i++) {
        var rx = (x0 + i * sw).toFixed(1);
        var rw = Math.max(2, sw - 2).toFixed(1);
        if (i < busySlots) {
          var wid = i % Math.max(1, Math.min(wSub, 4));
          svg += '<rect x="' + rx + '" y="' + y0 + '" width="' + rw + '" height="44" rx="2.5" fill="' + COLORS[wid] + '" fill-opacity="0.78"/>';
        } else {
          svg += '<rect x="' + rx + '" y="' + y0 + '" width="' + rw + '" height="44" rx="2.5" fill="var(--fig-bad)" fill-opacity="0.18" stroke="var(--fig-bad)" stroke-width="0.8" stroke-dasharray="2 2"/>';
        }
      }
      svg += '<text x="12" y="96" font-size="11" fill="var(--fig-ink)">填满 ' + lat + ' 周期延迟至少需 ' + needWarps + ' 个驻留 Warp / SM（每子分区 ' + needSub + ' 个）</text>';
      svg += '<text x="12" y="116" font-size="10.5" fill="' + (needWarps > 48 ? 'var(--fig-warn)' : 'var(--fig-good)') + '">' +
        (needWarps > 48
          ? '→ 已超 SM 8.9 硬件 48 Warp 上限：需靠 ILP / float4 向量化 / SMEM 增大每轮计算或缩短访存延迟！'
          : '→ 处于 SM 8.9 硬件 48 Warp 容量内，单靠驻留切换即可完全隐藏延迟！') + '</text>';
      root.querySelector("#w1-svg").innerHTML = svg;

      var note = util >= 90
        ? "延迟已基本隐藏完毕：继续硬挤 Occupancy 收益微弱，反而可能压垮每线程寄存器预算导致 Register Spill。"
        : "管线仍有 " + stall.toFixed(0) + "% 的时间在空等显存返回：可以调高每 SM 驻留 Warp 数，或者通过算子融合 / 共享内存把单次访存间的计算量拉大。";
      root.querySelector("#w1-note").textContent = note;
    }

    elW.addEventListener("input", update);
    elL.addEventListener("input", update);
    elK.addEventListener("input", update);
    update();
  };
})();
