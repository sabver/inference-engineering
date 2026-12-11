/* W4 · 32-Thread Warp Shuffle 蝴蝶树归约模拟器（Ch03）
   严格模拟真实 GPU 硬件行为（offset = 16 -> 8 -> 4 -> 2 -> 1）：
     - down 模式：当 lane + offset >= 32 时，__shfl_down_sync 硬件返回调用者自身值（导致非活跃 Lane 自倍增），
                  因此归约结束后只有 Lane 0 持有语义有效的全 Warp 总和！
     - xor  模式：val += __shfl_xor_sync(0xffffffff, val, offset) → 蝴蝶交换，最终 32 个 Lane 全部持有精确总和！
   出处：NVIDIA CUDA Programming Guide (Warp Shuffle Functions) */
(function () {
  "use strict";

  window.initW4 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W4 · 互动模拟</span>32-Thread Warp Shuffle 归约步进器</div>' +
      '<div class="w-sub">切换 <code>__shfl_down_sync</code>（只给 Lane 0）与 <code>__shfl_xor_sync</code>（蝴蝶全员广播），逐步走完 5 条指令（offset = 16 → 8 → 4 → 2 → 1）。</div>' +
      '<div class="w-row"><label for="w4-mode">原语模式</label>' +
        '<select id="w4-mode">' +
          '<option value="down" selected>__shfl_down_sync（汇聚到 Lane 0 · Reduction/SGEMV）</option>' +
          '<option value="xor">__shfl_xor_sync（蝴蝶全员广播 · Softmax/RMSNorm）</option>' +
        '</select></div>' +
      '<div class="w-row"><label for="w4-init">初始寄存器值</label>' +
        '<select id="w4-init">' +
          '<option value="ones" selected>全 1（32 个 1 → 总和 32，最易看清翻倍）</option>' +
          '<option value="seq">递增 1..32（总和 528，一眼看出 down 非活跃通道已脏）</option>' +
        '</select></div>' +
      '<div class="w-row"><label for="w4-step">执行步数（共 5 步）</label>' +
        '<input id="w4-step" type="range" min="0" max="5" step="1" value="0">' +
        '<span class="w-out" id="w4-step-v">初始状态</span></div>' +
      '<div class="w-stats" id="w4-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w4-svg" viewBox="0 0 680 186" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="32 线程 Warp Shuffle 五步寄存器值演变网格"></svg></div>' +
      '<p class="w-note" id="w4-note"></p>';

    var elM = root.querySelector("#w4-mode");
    var elI = root.querySelector("#w4-init");
    var elS = root.querySelector("#w4-step");
    var OFFSETS = [0, 16, 8, 4, 2, 1];

    function simulate(mode, initKind, targetStep) {
      var vals = [];
      for (var i = 0; i < 32; i++) vals.push(initKind === "ones" ? 1 : (i + 1));
      var total = vals.reduce(function (a, b) { return a + b; }, 0);
      for (var s = 1; s <= targetStep; s++) {
        var off = OFFSETS[s];
        var next = vals.slice();
        for (var lane = 0; lane < 32; lane++) {
          if (mode === "down") {
            /* 真实 GPU 语义：lane + off >= 32 时返回自身值，执行 val += val */
            var src = (lane + off < 32) ? (lane + off) : lane;
            next[lane] = vals[lane] + vals[src];
          } else {
            next[lane] = vals[lane] + vals[lane ^ off];
          }
        }
        vals = next;
      }
      return { vals: vals, total: total, off: OFFSETS[targetStep] };
    }

    function update() {
      var mode = elM.value;
      var initKind = elI.value;
      var step = parseInt(elS.value, 10);
      var res = simulate(mode, initKind, step);

      root.querySelector("#w4-step-v").textContent = step === 0 ? "步 0（初始）" : "步 " + step + " (Δ=" + res.off + ")";
      var activeLanes = mode === "xor" ? 32 : (step === 0 ? 32 : (32 >> step));
      /* 按硬件语义判定有效归约结果通道（避免全 1 时非活跃通道碰巧自倍增到 32 被误算） */
      var exactCount = (step === 5) ? (mode === "xor" ? 32 : 1) : 0;

      root.querySelector("#w4-stats").innerHTML =
        '<div class="w-stat"><span>当前指令 offset</span><b>' + (step === 0 ? "—" : "Δ = " + res.off) + '</b></div>' +
        '<div class="w-stat"><span>共享内存 / 同步开销</span><b class="good">0 B / 0 次</b></div>' +
        '<div class="w-stat"><span>Lane 0 当前值</span><b>' + res.vals[0] + ' / ' + res.total + '</b></div>' +
        '<div class="w-stat"><span>语义有效结果通道</span><b class="' + (exactCount > 0 ? "good" : "") + '">' + exactCount + ' / 32</b></div>';

      /* 2 行 × 16 列绘制全部 32 个 Lane 寄存器盒 */
      var svg = '<text x="14" y="18" font-size="11.5" fill="var(--fig-muted)">' +
        'Lane 0–31 寄存器实况（绿=最终有效总和 ' + res.total + ' · 蓝绿=有效汇聚 · 灰=退场/自倍增垃圾值）</text>';

      for (var i = 0; i < 32; i++) {
        var r = Math.floor(i / 16), c = i % 16;
        var x = 14 + c * 41, y = 32 + r * 68;
        var isExact = (step === 5) && (mode === "xor" || i === 0);
        var isAct = mode === "xor" || i < activeLanes;
        var col = isExact ? "var(--fig-good)" : isAct ? "var(--fig-a)" : "var(--fig-line)";
        var op = isExact ? "0.34" : isAct ? "0.2" : "0.14";
        svg += '<rect x="' + x + '" y="' + y + '" width="37" height="52" rx="5" fill="' + col + '" fill-opacity="' + op + '" stroke="' + col + '" stroke-width="' + (isExact ? "1.6" : "1") + '"/>';
        svg += '<text x="' + (x + 18.5) + '" y="' + (y + 17) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">L' + i + '</text>';
        svg += '<text x="' + (x + 18.5) + '" y="' + (y + 39) + '" text-anchor="middle" font-size="11.5" font-weight="600" fill="' + (isAct || isExact ? 'var(--fig-ink)' : 'var(--fig-muted)') + '">' + res.vals[i] + '</text>';
      }
      svg += '<text x="14" y="174" font-size="10.5" fill="var(--fig-c)">' +
        (mode === "down"
          ? "down 语义：lane+Δ ≥ 32 时硬件返回自身值（产生自倍增），第 5 步结束仅 Lane 0 的值语义有效！"
          : "xor 语义：每步成对双向交换相加，第 5 步结束时全部 32 个 Lane 同时拿到精确总和（省去广播！）。") + '</text>';
      root.querySelector("#w4-svg").innerHTML = svg;

      var note = step === 0
        ? "向右拖动步数滑块，观察 5 条寄存器直传指令如何在 0 字节共享内存下完成 32 线程归约。"
        : step < 5
          ? "当前已执行 " + step + " 条 Shuffle 指令（最近一步 Δ = " + res.off + "），" + (mode === "down" ? "Lane 0.." + (activeLanes - 1) + " 已汇总完各自对应的 " + (1 << step) + " 个元素；其余灰色 Lane 因 lane+Δ≥32 返回自身值已变为无效中间值。" : "每个通道都已拿到各自 " + (1 << step) + " 元子组之和。")
          : (mode === "down"
            ? "全部 5 步完工！只有 Lane 0 拿到语义有效的总和 " + res.total + "（切到「递增 1..32」可清晰看到 Lane 1..31 都是无意义的自加结果），下一步由 Lane 0 写进 smem[warp_id] 即可。"
            : "全部 5 步完工！全部 32 个 Lane 都拿到了精确总和 " + res.total + "，可以直接拿去做 Softmax / RMSNorm 除法，无需广播！");
      root.querySelector("#w4-note").textContent = note;
    }

    elM.addEventListener("change", update);
    elI.addEventListener("change", update);
    elS.addEventListener("input", update);
    update();
  };
})();
