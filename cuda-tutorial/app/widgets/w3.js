/* W3 · Shared Memory 32-Bank 冲突探针（Ch02）
   物理模型（NVIDIA 32-Bank 4-Byte Interleaved Shared Memory）：
     - bank(wordAddr) = wordAddr % 32
     - 同一 Warp 内 32 个线程 (lane = 0..31) 并发访存时：
         · 若多个线程访问完全相同的 wordAddr → 硬件 Broadcast，不产生冲突！
         · 统计每个 Bank 收到多少个「互不相同的 wordAddr」，最大值即为 N-way Bank Conflict（1 = 零冲突）。
     - 三种布局对比：
         · none:    addr(r, c) = r * W + c
         · pad1:    addr(r, c) = r * (W + 1) + c
         · swizzle: 当 W >= 32 时 c ^ (r % 32)；当 W = 16（2 行共占 32 Bank）时 c ^ ((r >> 1) & 15) → 全宽度 1-way 零冲突！
   出处：NVIDIA CUDA C++ Best Practices Guide + Modal GPU Glossary */
(function () {
  "use strict";

  window.initW3 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W3 · 互动模拟</span>Shared Memory 32-Bank 冲突探针</div>' +
      '<div class="w-sub">切换「访问方向」和「消冲突方案（无 / +1 Padding / XOR Swizzle）」，立刻看到 32 个 Bank 的并发负载。</div>' +
      '<div class="w-row"><label for="w3-w">Tile 逻辑宽度 W</label>' +
        '<select id="w3-w"><option value="16">16 列</option><option value="32" selected>32 列（最常见转置块）</option><option value="64">64 列</option></select></div>' +
      '<div class="w-row"><label for="w3-mode">Warp 访问模式</label>' +
        '<select id="w3-mode">' +
          '<option value="col" selected>按列竖读：tile[tx][0]（转置写回阶段）</option>' +
          '<option value="row">按行横读：tile[0][tx]（合并载入阶段）</option>' +
          '<option value="diag">对角线读：tile[tx][tx]</option>' +
          '<option value="bcast">同地址广播：tile[0][0]（全员读同一元素）</option>' +
        '</select></div>' +
      '<div class="w-row"><label for="w3-fix">消冲突方案</label>' +
        '<select id="w3-fix">' +
          '<option value="none" selected>无优化：tile[32][W]</option>' +
          '<option value="pad1">+1 Padding：tile[32][W + 1]</option>' +
          '<option value="swizzle">XOR Swizzle（零额外空间 · 按 32-Bank 周期异或）</option>' +
        '</select></div>' +
      '<div class="w-stats" id="w3-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w3-svg" viewBox="0 0 680 156" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="32 个 Shared Memory Bank 冲突柱状热力图"></svg></div>' +
      '<p class="w-note" id="w3-note"></p>';

    var elW = root.querySelector("#w3-w");
    var elM = root.querySelector("#w3-mode");
    var elF = root.querySelector("#w3-fix");

    function update() {
      var W = parseInt(elW.value, 10);
      var mode = elM.value;
      var fix = elF.value;
      var stride = fix === "pad1" ? W + 1 : W;

      var bankSets = [];
      for (var b = 0; b < 32; b++) bankSets.push({});
      var trace = [];

      for (var tx = 0; tx < 32; tx++) {
        var r = 0, c = 0;
        if (mode === "col") { r = tx; c = 0; }
        else if (mode === "row") { r = 0; c = tx % W; }
        else if (mode === "diag") { r = tx; c = tx % W; }
        else { r = 0; c = 0; }

        /* W=16 时相邻 2 行合占 1 个 32-Bank 周期，需用 (r >> 1) & 15 做 XOR 避免 r 与 r+16 撞车 */
        var colMapped = fix === "swizzle"
          ? (W === 16 ? (c ^ ((r >> 1) & 15)) : (c ^ (r % 32)))
          : c;
        var wordIdx = r * stride + colMapped;
        var bank = wordIdx % 32;
        bankSets[bank][wordIdx] = 1;
        if (tx < 4) trace.push("T" + tx + "→B" + bank);
      }

      var counts = bankSets.map(function (s) { return Object.keys(s).length; });
      var maxWay = Math.max.apply(null, counts);
      var activeBanks = counts.filter(function (x) { return x > 0; }).length;
      var extraB = fix === "pad1" ? (32 * 4) : 0;
      var cCls = maxWay === 1 ? "good" : maxWay <= 4 ? "warn" : "bad";

      root.querySelector("#w3-stats").innerHTML =
        '<div class="w-stat"><span>冲突度（串行周期数）</span><b class="' + cCls + '">' +
          (maxWay === 1 ? '1-way（零冲突!）' : maxWay + '-way 冲突') + '</b></div>' +
        '<div class="w-stat"><span>并行服务 Bank 数</span><b>' + activeBanks + ' / 32</b></div>' +
        '<div class="w-stat"><span>额外 SMEM 空间代价</span><b>+' + extraB + ' Bytes</b></div>' +
        '<div class="w-stat"><span>T0–T3 落点示例</span><b>' + trace.join(" ") + '</b></div>';

      /* 渲染 32 根 Bank 柱子 */
      var x0 = 16, yBase = 122, maxH = 82, bw = 16, gap = 4.4;
      var svg = '<text x="16" y="18" font-size="11.5" fill="var(--fig-muted)">32 个物理 Bank（B0–B31）各自承受的不同地址请求数（全平 = 1 为理想零冲突）</text>';
      svg += '<line x1="14" y1="' + yBase + '" x2="668" y2="' + yBase + '" stroke="var(--fig-line)" stroke-width="1.2"/>';

      var scaleMax = Math.max(4, maxWay);
      for (var i = 0; i < 32; i++) {
        var cnt = counts[i];
        var h = cnt > 0 ? Math.max(8, (cnt / scaleMax) * maxH) : 2;
        var x = (x0 + i * (bw + gap)).toFixed(1);
        var y = (yBase - h).toFixed(1);
        var col = cnt === 0 ? "var(--fig-line)" : cnt === 1 ? "var(--fig-good)" : cnt <= 4 ? "var(--fig-warn)" : "var(--fig-bad)";
        svg += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="2.5" fill="' + col + '" fill-opacity="' + (cnt === 0 ? "0.35" : "0.82") + '"/>';
        if (cnt > 1) {
          svg += '<text x="' + (parseFloat(x) + bw / 2).toFixed(1) + '" y="' + (parseFloat(y) - 4).toFixed(1) + '" text-anchor="middle" font-size="10.5" fill="' + col + '" font-weight="600">' + cnt + '</text>';
        }
        if (i % 4 === 0 || i === 31) {
          svg += '<text x="' + (parseFloat(x) + bw / 2).toFixed(1) + '" y="140" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">B' + i + '</text>';
        }
      }
      root.querySelector("#w3-svg").innerHTML = svg;

      var note = "";
      if (mode === "bcast") {
        note = "硬件 Broadcast！32 个线程访问的是完全同一个地址（wordIdx 相同），只需 1 次读并广播给全 Warp，不算 Bank Conflict。";
      } else if (maxWay === 1) {
        note = fix === "swizzle"
          ? (W === 16
              ? "XOR Swizzle 达成零冲突！注意 W = 16 时每 2 行合占 1 轮 32 Bank，必须按 32-Bank 行组号 (r >> 1) 做 c ^ ((r >> 1) & 15) 才能让 32 行全部错开。"
              : "XOR Swizzle 达成完美零冲突，而且比 +1 Padding 省掉了全部额外填充字节——这正是 CUTLASS / LeetCUDA HGEMM 的标准做法！")
          : (fix === "pad1" ? "+1 Padding 把每行步长变成奇数（" + stride + "），与 32 互质，32 个线程全部错开，1 周期并发读完！" : "当前访问模式下 32 个线程天然错开，零 Bank Conflict。");
      } else if (mode === "diag") {
        note = fix === "swizzle"
          ? "反直觉彩蛋！对角线访问本身满足 c = r，套用 c ^ r 后恒等于 0，反倒把 32 个线程全折回 Bank 0 触发 " + maxWay + "-way 冲突！对角线天然无冲突，直接选「无优化」即可（+1 Padding 会使步幅 W+2 变偶数而产生 2-way 冲突）。"
          : "触发了 " + maxWay + "-way 冲突！对角线步幅为 stride + 1 = " + (stride + 1) + "（与 32 存在公因子 " + maxWay + "）；把「消冲突方案」切回「无优化」（步幅 W+1 为奇数与 32 互质）即可恢复零冲突！";
      } else {
        note = "触发了 " + maxWay + "-way Bank Conflict！同 Warp 被迫串行分 " + maxWay + " 趟读取共享内存。把「消冲突方案」切到 +1 Padding 或 XOR Swizzle 立刻看变化。";
      }
      root.querySelector("#w3-note").textContent = note;
    }

    elW.addEventListener("change", update);
    elM.addEventListener("change", update);
    elF.addEventListener("change", update);
    update();
  };
})();
