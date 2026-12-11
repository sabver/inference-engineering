/* W12 · Wave Quantization 尾波空转 vs Persistent Kernel + Stream-K 排波模拟器（Ch09）
   真实 K-维作业切分数学模型（与 labs/ch09_persistent_streamk.cu 100% 一致）：
     - 输出块总数 total_tiles = ceil(M/T) * ceil(N/T)
     - 经典分波调度：waves = ceil(total_tiles / sms)，理论利用率 = total_tiles / (waves * sms)
     - Stream-K 调度：总 K 迭代步 total_work = total_tiles * (K / BK)，均摊到全部 sms 个常驻 SM：
         iters_per_sm = ceil(total_work / sms)
         若 total_tiles % sms != 0，跨 SM 边界块需要局部归约 Fixup（按每次约 2 个 K-iter 等效开销建模）
         Stream-K 有效利用率 = total_work / (sms * (iters_per_sm + fixup_equiv)) */
(function () {
  "use strict";

  var GPUS = {
    rtx4070: { name: "RTX 4070 (46 SM)", sms: 46 },
    a100:    { name: "A100 SXM (108 SM)", sms: 108 },
    h100:    { name: "H100 SXM (132 SM)", sms: 132 }
  };

  window.initW12 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W12 · 排波模拟器</span>Wave Quantization 尾波空转 vs Stream-K 负载均衡</div>' +
      '<div class="w-sub">选定目标 GPU、Tile 大小与 K 深度，拖动 <code>M</code> / <code>N</code>——按真实 <code>K / BK</code> 作业切分 + 边界 Fixup 开销公式，对比常规分波与 Stream-K 的实际利用率！</div>' +
      '<div class="w-row" style="gap:.55rem;flex-wrap:wrap">' +
        '<label for="w12-gpu" style="min-width:4.6rem">目标 GPU</label>' +
        '<select id="w12-gpu">' +
          '<option value="rtx4070" selected>RTX 4070（46 SM）</option>' +
          '<option value="a100">A100 SXM（108 SM）</option>' +
          '<option value="h100">H100 SXM（132 SM）</option>' +
        '</select>' +
        '<label for="w12-tile" style="min-width:4.4rem">输出 Tile</label>' +
        '<select id="w12-tile">' +
          '<option value="128" selected>128×128（大 Tile）</option>' +
          '<option value="64">64×64（缩小 Tile）</option>' +
        '</select>' +
        '<label for="w12-k" style="min-width:3.8rem">K 深度</label>' +
        '<select id="w12-k">' +
          '<option value="512">K = 512（16 步 · Fixup 敏感）</option>' +
          '<option value="2048">K = 2048（64 步）</option>' +
          '<option value="4096" selected>K = 4096（128 步 · 主流 LLM）</option>' +
          '<option value="8192">K = 8192（256 步）</option>' +
        '</select>' +
      '</div>' +
      '<div class="w-row"><label for="w12-m">矩阵行数 M</label><input id="w12-m" type="range" min="256" max="4096" step="128" value="512"><span class="w-out" id="w12-m-v">512</span></div>' +
      '<div class="w-row"><label for="w12-n">矩阵列数 N</label><input id="w12-n" type="range" min="256" max="4096" step="128" value="1920"><span class="w-out" id="w12-n-v">1920</span></div>' +
      '<div class="w-stats" id="w12-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w12-svg" viewBox="0 0 680 184" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="常规波次调度尾波闲置 SM 对比 Stream-K 在全部 SM 间均匀切分 K 维的利用率条形图"></svg></div>' +
      '<p class="w-note" id="w12-note"></p>';

    var elG = root.querySelector("#w12-gpu");
    var elT = root.querySelector("#w12-tile");
    var elK = root.querySelector("#w12-k");
    var elM = root.querySelector("#w12-m");
    var elN = root.querySelector("#w12-n");

    function render() {
      var gpu = GPUS[elG.value];
      var tile = parseInt(elT.value, 10);
      var K = parseInt(elK.value, 10);
      var M = parseInt(elM.value, 10);
      var N = parseInt(elN.value, 10);
      root.querySelector("#w12-m-v").textContent = String(M);
      root.querySelector("#w12-n-v").textContent = String(N);

      var BK = 32;
      var kIters = Math.ceil(K / BK);
      var tm = Math.ceil(M / tile);
      var tn = Math.ceil(N / tile);
      var total = tm * tn;
      var waves = Math.ceil(total / gpu.sms);
      var lastBusy = total - (waves - 1) * gpu.sms;
      var lastIdle = gpu.sms - lastBusy;
      var classicUtil = (100.0 * total) / (waves * gpu.sms);

      /* 真实 Stream-K 模型：把 total * kIters 个 K-切片均匀分给全部 SM，若不能整除则计入边界 Fixup 同步开销 (≈2 K-iters) */
      var totalWork = total * kIters;
      var starved = totalWork < gpu.sms;
      var activeSmsSk = Math.min(gpu.sms, totalWork);
      var itersPerSm = Math.ceil(totalWork / gpu.sms);
      var needsSplit = (total % gpu.sms) !== 0;
      var fixupEquiv = needsSplit ? 2 : 0;
      var streamkUtil = (100.0 * totalWork) / (gpu.sms * (itersPerSm + fixupEquiv));
      var classicCls = classicUtil < 75 ? "bad" : (classicUtil < 90 ? "warn" : "good");
      var skCls = starved || streamkUtil < 70 ? "bad" : (streamkUtil >= 92 ? "good" : "warn");

      root.querySelector("#w12-stats").innerHTML =
        '<div class="w-stat"><span>输出块 × K 步数</span><b>' + total + ' 块 × ' + kIters + ' = ' + totalWork.toLocaleString() + '</b></div>' +
        '<div class="w-stat"><span>常规波次 &amp; 尾波空转</span><b>' + waves + ' 波（尾波闲 ' + lastIdle + ' SM）</b></div>' +
        '<div class="w-stat"><span>常规调度利用率</span><b class="' + classicCls + '">' + classicUtil.toFixed(1) + '%</b></div>' +
        '<div class="w-stat"><span>Stream-K 有效利用率</span><b class="' + skCls + '">' + streamkUtil.toFixed(1) + '%</b></div>';

      var p = [];
      var barX = 112, barW = 548;
      p.push('<text x="16" y="20" font-size="11.5" font-weight="600" fill="var(--fig-ink)">' + gpu.name + ' · 每 SM 驻留 1 块时的常规波次占用（前 2 波 + 尾波）：</text>');

      var showWaves = [];
      if (waves <= 3) {
        for (var w = 1; w <= waves; w++) showWaves.push({ idx: w, busy: w < waves ? gpu.sms : lastBusy });
      } else {
        showWaves.push({ idx: 1, busy: gpu.sms });
        showWaves.push({ idx: "2.." + (waves - 1), busy: gpu.sms, mid: true });
        showWaves.push({ idx: waves, busy: lastBusy });
      }

      showWaves.forEach(function (wv, i) {
        var y = 32 + i * 32;
        var ratio = wv.busy / gpu.sms;
        var busyW = Math.max(4, ratio * barW);
        var idleW = barW - busyW;
        p.push('<text x="16" y="' + (y + 15) + '" font-size="10.5" fill="var(--fig-ink)">Wave ' + wv.idx + '</text>');
        p.push('<rect x="' + barX + '" y="' + y + '" width="' + busyW.toFixed(1) + '" height="22" rx="4" fill="' + (wv.mid ? 'var(--fig-c)' : 'var(--fig-a)') + '" fill-opacity="0.28" stroke="' + (wv.mid ? 'var(--fig-c)' : 'var(--fig-a)') + '" stroke-width="1"/>');
        if (idleW > 2) {
          p.push('<rect x="' + (barX + busyW + 2).toFixed(1) + '" y="' + y + '" width="' + Math.max(0, idleW - 2).toFixed(1) + '" height="22" rx="4" fill="var(--fig-bad)" fill-opacity="0.14" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>');
        }
        var lbl = wv.busy + '/' + gpu.sms + ' SM 忙碌' + (gpu.sms - wv.busy > 0 ? '（闲置 ' + (gpu.sms - wv.busy) + ' SM!）' : '（100% 满载）');
        p.push('<text x="' + (barX + barW / 2) + '" y="' + (y + 15) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--fig-ink)">' + lbl + '</text>');
      });

      var sy = 142;
      var skCol = skCls === "good" ? "var(--fig-good)" : (skCls === "warn" ? "var(--fig-warn)" : "var(--fig-bad)");
      var skBusyW = Math.max(4, Math.min(1, streamkUtil / 100.0) * barW);
      var skIdleW = barW - skBusyW;
      p.push('<text x="16" y="' + (sy + 15) + '" font-size="10.5" font-weight="600" fill="' + skCol + '">Stream-K</text>');
      p.push('<rect x="' + barX + '" y="' + sy + '" width="' + skBusyW.toFixed(1) + '" height="24" rx="4" fill="' + skCol + '" fill-opacity="0.24" stroke="' + skCol + '" stroke-width="1.3"/>');
      if (skIdleW > 3) {
        p.push('<rect x="' + (barX + skBusyW + 2).toFixed(1) + '" y="' + sy + '" width="' + Math.max(0, skIdleW - 2).toFixed(1) + '" height="24" rx="4" fill="var(--fig-bad)" fill-opacity="0.12" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>');
      }
      var skLbl = starved
        ? ('总作业仅 ' + totalWork + ' 步 < ' + gpu.sms + ' SM（闲置 ' + (gpu.sms - activeSmsSk) + ' SM · 含 Fixup → ' + streamkUtil.toFixed(1) + '%）')
        : (gpu.sms + ' SM 均摊 ' + totalWork.toLocaleString() + ' 步 K 迭代（每 SM ' + itersPerSm + ' 步' + (needsSplit ? ' + Fixup' : ' · 零拆块') + ' → ' + streamkUtil.toFixed(1) + '%）');
      p.push('<text x="' + (barX + barW / 2) + '" y="' + (sy + 16) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--fig-ink)">' + skLbl + '</text>');

      root.querySelector("#w12-svg").innerHTML = p.join("");

      if (starved) {
        root.querySelector("#w12-note").textContent = "严重算力饥饿！全部输出块 × K 步总作业仅 " + totalWork + " 步，连 " + gpu.sms + " 个 SM 每人分 1 步都不够（至少闲置 " + (gpu.sms - activeSmsSk) + " 个 SM，含 Fixup 有效利用率仅 " + streamkUtil.toFixed(1) + "%）——此时应立刻把输出 Tile 缩小到 64×64 来翻倍并行度！";
      } else if (classicUtil < 75) {
        root.querySelector("#w12-note").textContent = "严重 Wave Quantization！尾波有 " + lastIdle + " 个 SM 空转，常规利用率仅 " + classicUtil.toFixed(1) + "%；Stream-K 将全部 " + totalWork.toLocaleString() + " 步 K 迭代按每 SM " + itersPerSm + " 步拉平，即使计入边界 Fixup 归约开销仍达 " + streamkUtil.toFixed(1) + "%！";
      } else if (streamkUtil <= classicUtil + 1.5) {
        root.querySelector("#w12-note").textContent = "常规调度已达 " + classicUtil.toFixed(1) + "%（或 K 较短使 Fixup 占比偏高），Stream-K（" + streamkUtil.toFixed(1) + "%）优势微弱——此时直接用普通 Persistent Tile-Scheduled GEMM + L2 Swizzle 更干脆！";
      } else {
        root.querySelector("#w12-note").textContent = "中等尾波浪费：常规 " + classicUtil.toFixed(1) + "% vs Stream-K " + streamkUtil.toFixed(1) + "%。可试着把 K 调小到 512，亲眼观察短 K 下边界 Fixup 开销如何拉低 Stream-K 净收益！";
      }
    }

    [elG, elT, elK].forEach(function (el) { el.addEventListener("change", render); });
    [elM, elN].forEach(function (el) { el.addEventListener("input", render); });
    render();
  };
})();
