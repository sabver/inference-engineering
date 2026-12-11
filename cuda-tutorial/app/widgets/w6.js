/* W6 · GEMM 三级分块与硬件资源预算计算器（Ch06）
   物理模型（严格按本地 RTX 4070 · Ada SM 8.9 硬件分配粒度）：
     - 每 SM = 4 个子分区：每子分区 16,384 寄存器（共 65,536）、最多 12 Warps（共 48 Warps = 1,536 线程）
     - 寄存器分配粒度：每 Warp 256 寄存器（即每线程向上对齐到 8 的倍数），每线程硬件上限 255（实际可分配最大 256/线程槽位）
     - 每 SM 最大可用 SMEM = 100 KB（单 Block 默认静态上限 48 KB，动态扩展最高 99 KB）
     - 估算每线程寄存器 = TM * TN (累加器) + TM + TN (frag 缓冲) + 22 (地址/循环开销)
   出处：Simon Boehm CUDA-MMM + NVIDIA CUDA Occupancy Calculator (SM 8.9) */
(function () {
  "use strict";

  window.initW6 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W6 · 互动计算器</span>GEMM 三级分块与寄存器 / SMEM 预算探针</div>' +
      '<div class="w-sub">调节 <code>BM / BN / BK / TM / TN</code> 与双缓冲开关，按 <b>SM 8.9 真实 256 regs/warp 分配粒度</b>实时算出寄存器压力（是否触发 Register Spill!）与理论 Occupancy。</div>' +
      '<div class="w-row"><label for="w6-bm">Block Tile BM × BN</label>' +
        '<select id="w6-bm"><option value="32">32 × 32（v1 朴素分块）</option><option value="64">64 × 64（中小矩阵）</option><option value="128" selected>128 × 128（v2/v3 甜区）</option></select>' +
        '<label for="w6-bk" style="min-width:4.5rem">K 切片 BK</label>' +
        '<select id="w6-bk"><option value="8" selected>BK = 8</option><option value="16">BK = 16</option><option value="32">BK = 32</option></select></div>' +
      '<div class="w-row"><label for="w6-tm">Thread Tile TM × TN</label>' +
        '<select id="w6-tm">' +
          '<option value="1">1 × 1（无寄存器分块）</option>' +
          '<option value="4">4 × 4（16 累加器）</option>' +
          '<option value="8" selected>8 × 8（64 累加器 · 经典甜区）</option>' +
          '<option value="16">16 × 16（256 累加器 · 必爆 Spill!）</option>' +
        '</select>' +
        '<label for="w6-dbuf" style="min-width:4.5rem">双缓冲</label>' +
        '<select id="w6-dbuf"><option value="1">关（1× SMEM）</option><option value="2" selected>开（2× SMEM · dbuf）</option></select></div>' +
      '<div class="w-stats" id="w6-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w6-svg" viewBox="0 0 680 146" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="GEMM 分块参数下的四项硬件资源占用与瓶颈条形图"></svg></div>' +
      '<p class="w-note" id="w6-note"></p>';

    var elBM = root.querySelector("#w6-bm");
    var elBK = root.querySelector("#w6-bk");
    var elTM = root.querySelector("#w6-tm");
    var elDB = root.querySelector("#w6-dbuf");

    function update() {
      var BM = parseInt(elBM.value, 10), BN = BM;
      var BK = parseInt(elBK.value, 10);
      var TM = parseInt(elTM.value, 10), TN = TM;
      var db = parseInt(elDB.value, 10);

      var threads = (BM / TM) * (BN / TN);
      var invalidThreads = threads > 1024 || threads < 32 || (threads % 32 !== 0);
      var smemB = (BM * BK + BK * BN) * 4 * db;
      var smemKB = smemB / 1024;
      var estRegs = TM * TN + TM + TN + 22;
      var spill = estRegs > 255;

      /* SM 8.9 寄存器硬件对齐：每 Warp 256 regs (= 每线程 8 regs 向上取整)，按 4 子分区 (每区 16384 regs) 计算最大驻留 Warp */
      var allocRegsPerThr = Math.min(256, Math.ceil(Math.min(estRegs, 255) / 8) * 8);
      var regsPerWarp = allocRegsPerThr * 32;
      var maxWarpsPerSub = Math.min(12, Math.floor(16384 / regsPerWarp));
      var maxWarpsByReg = maxWarpsPerSub * 4;
      var warpsPerBlk = threads / 32;

      var hbmAI = (2 * BM * BN * BK) / ((BM * BK + BK * BN) * 4);
      var smemAI = (2 * TM * TN) / ((TM + TN) * 4);

      var blkByThr = invalidThreads ? 0 : Math.floor(1536 / threads);
      var blkByReg = invalidThreads ? 0 : Math.floor(maxWarpsByReg / warpsPerBlk);
      var blkBySm  = smemKB > 99 ? 0 : Math.floor(100 / smemKB);
      var activeBlks = Math.max(0, Math.min(blkByThr, blkByReg, blkBySm, 24));
      var occ = invalidThreads ? 0 : (activeBlks * threads / 1536) * 100;

      var regCls = spill ? "bad" : estRegs > 128 ? "warn" : "good";
      var smCls  = smemKB > 48 ? "bad" : smemKB > 32 ? "warn" : "good";
      var aiCls  = smemAI >= 1.5 ? "good" : smemAI >= 0.8 ? "warn" : "bad";

      root.querySelector("#w6-stats").innerHTML =
        '<div class="w-stat"><span>每 Block 线程数</span><b class="' + (invalidThreads ? "bad" : "good") + '">' + threads + (threads > 1024 ? ' (超1024!)' : threads < 32 ? ' (<1 Warp!)' : '') + '</b></div>' +
        '<div class="w-stat"><span>每线程寄存器（实占对齐）</span><b class="' + regCls + '">' + estRegs + (spill ? ' (SPILL!)' : ' → ' + allocRegsPerThr + ' / 255') + '</b></div>' +
        '<div class="w-stat"><span>每 Block SMEM</span><b class="' + smCls + '">' + smemKB.toFixed(1) + ' KB</b></div>' +
        '<div class="w-stat"><span>HBM / SMEM 算术强度</span><b class="' + aiCls + '">' + hbmAI.toFixed(1) + ' / ' + smemAI.toFixed(2) + ' F/B</b></div>';

      var bars = [
        { lbl: "寄存器 (" + estRegs + "→对齐" + allocRegsPerThr + ")", pct: Math.min(100, estRegs / 255 * 100), val: spill ? "溢出到 HBM!" : Math.round(estRegs / 255 * 100) + "%", col: spill ? "var(--fig-bad)" : estRegs > 128 ? "var(--fig-warn)" : "var(--fig-good)" },
        { lbl: "单块 SMEM (" + smemKB.toFixed(1) + "/48KB)", pct: Math.min(100, smemKB / 48 * 100), val: smemKB.toFixed(1) + " KB", col: smemKB > 48 ? "var(--fig-bad)" : "var(--fig-c)" },
        { lbl: "SMEM 复用 (" + smemAI.toFixed(2) + " F/B)", pct: Math.min(100, smemAI / 2.5 * 100), val: (TM * TN / (TM + TN)).toFixed(1) + " FMA/LDS", col: smemAI >= 1.5 ? "var(--fig-good)" : "var(--fig-warn)" },
        { lbl: "SM 8.9 理论 Occupancy", pct: Math.min(100, occ), val: activeBlks + " Blks (" + occ.toFixed(0) + "%)", col: occ >= 33 ? "var(--fig-a)" : "var(--fig-bad)" }
      ];
      var svg = '<text x="14" y="16" font-size="11.5" fill="var(--fig-muted)">SM 8.9 硬件实况（按 256 regs/warp 对齐与 4 子分区上限 · 静态 SMEM ≤48 KB）</text>';
      bars.forEach(function (b, idx) {
        var y = 28 + idx * 28;
        svg += '<text x="14" y="' + (y + 15) + '" font-size="10.5" fill="var(--fig-ink)">' + b.lbl + '</text>';
        svg += '<rect x="218" y="' + y + '" width="320" height="19" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>';
        svg += '<rect x="218" y="' + y + '" width="' + Math.max(4, b.pct * 3.2).toFixed(1) + '" height="19" rx="4" fill="' + b.col + '" fill-opacity="0.76"/>';
        svg += '<text x="548" y="' + (y + 14) + '" font-size="10.5" font-weight="600" fill="' + b.col + '">' + b.val + '</text>';
      });
      root.querySelector("#w6-svg").innerHTML = svg;

      var note = "";
      if (invalidThreads) note = "配置非法：Block 线程数 = " + threads + "（CUDA 要求 32–1024 且为 32 的倍数）。请同步调整 BM 与 TM 比例。";
      else if (spill) note = "严重警告！每线程估算需要 " + estRegs + " 个寄存器，超过硬件硬上限 255，必然发生 Register Spill（溢出到 400 周期显存），性能会断崖式崩塌！";
      else if (smemKB > 48) note = "单块 SMEM = " + smemKB.toFixed(1) + " KB 超过静态默认上限 48 KB（需动态扩展 cudaFuncSetAttribute），且每 SM 并发块数跌到 " + activeBlks + "。";
      else if (TM === 1) note = "无寄存器分块（v1 状态）：每算 1 次 FMA 就要发 2 次共享内存读（0.5 FMA/LDS），立刻撞上 SMEM 带宽墙！试着把 TM×TN 切到 8×8。";
      else note = "健康甜区！每线程 " + estRegs + " 寄存器按 8 对齐实占 " + allocRegsPerThr + " 个（每子分区最多 " + maxWarpsPerSub + " Warps），每 SM 并发 " + activeBlks + " 个 Block（Occupancy " + occ.toFixed(0) + "%），且每条 SMEM 读驱动 " + (TM * TN / (TM + TN)).toFixed(1) + " 次 FMA！";
      root.querySelector("#w6-note").textContent = note;
    }

    [elBM, elBK, elTM, elDB].forEach(function (el) { el.addEventListener("change", update); });
    update();
  };
})();
