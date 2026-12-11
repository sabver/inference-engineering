/* W11 · Nsight Compute (ncu) Speed-of-Light + Warp Stall 瓶颈诊断决策台（Ch13）
   依据 NVIDIA Nsight Compute Profiling Guide（SOL Roofline 与 Warp State Statistics）：
     - 图形阈值与诊断逻辑严格统一为 65%（Compute SOL >= 65% 为算力区，Memory SOL >= 65% 为带宽区）
     - 使用官方 ncu Stall 命名（Math Pipe Throttle / MIO Throttle / Long & Short Scoreboard / LG Throttle / Barrier） */
(function () {
  "use strict";

  var PRESETS = [
    {
      name: "案例 1 · 跨步访存 / 朴素转置",
      comp: 8, mem: 34, stall: "long_sb",
      extra: "典型症状：写端跨步导致每 Warp 发 32 个 32B 事务，L2/DRAM 有效带宽暴跌，Long Scoreboard 飙高。"
    },
    {
      name: "案例 2 · 32-Way Bank Conflict",
      comp: 18, mem: 42, stall: "short_sb",
      extra: "典型症状：SMEM 读卡在 32 路排队（l1tex__data_bank_conflicts 极高），Short Scoreboard 主导停顿！"
    },
    {
      name: "案例 3 · 寄存器溢出 (Register Spill)",
      comp: 24, mem: 38, stall: "lg_throttle",
      extra: "典型症状：单线程数组动态下标或寄存器 >255 溢出到 Local Memory（真身是慢速 HBM！），LG Throttle 爆表。"
    },
    {
      name: "案例 4 · 满血 float4 Softmax / ReLU",
      comp: 14, mem: 86, stall: "long_sb",
      extra: "典型症状：Memory SOL 已飙到 86%！对访存密集算子来说这已经是理论通关线，唯一出路是算子融合或降到 FP16/FP8。"
    },
    {
      name: "案例 5 · 3-Stage PTX HGEMM",
      comp: 84, mem: 52, stall: "math_pipe",
      extra: "典型症状：Tensor Core 管线已被打满（Math Pipe Throttle），接近 cuBLAS 极限！若还差最后 5%，查 L2 Swizzle 与尾波量化。"
    }
  ];

  var STALLS = {
    long_sb: {
      short: "Long Scoreboard",
      label: "Long Scoreboard (等 HBM/L2 数据)",
      fixLines: ["查合并访存 (Ch01) + float4 向量化", "加 cp.async 预取 (Ch07) 或提 Occupancy"],
      fix: "检查合并访存（Ch01）、用 float4 向量化、增加 cp.async 多级预取（Ch07）或提升 Occupancy 隐藏 400 周期延迟。",
      ch: "Ch01 / Ch07"
    },
    short_sb: {
      short: "Short Scoreboard",
      label: "Short Scoreboard (等 SMEM 返回)",
      fixLines: ["查 l1tex__data_bank_conflicts 指标", "用 +1 Padding (Ch02) 或 Swizzle (Ch08)"],
      fix: "立刻查 l1tex__data_bank_conflicts_pipe_lsu_mem_shared！用 +1 Padding（Ch02）或 CuTe Swizzle<3,3,3>（Ch08）消灭 Bank 冲突。",
      ch: "Ch02 / Ch08"
    },
    lg_throttle: {
      short: "LG Throttle",
      label: "LG Throttle (LSU 队列满 / Spill)",
      fixLines: ["先跑 --ptxas-options=-v 查 spill!", "无 Spill 则改 float4 减少访存指令数"],
      fix: "先跑 nvcc --ptxas-options=-v 查 spill stores/loads！若为 0 则说明标量 load 太多，立刻合并为 float4 128-bit 加载！",
      ch: "Ch01 / Ch06"
    },
    barrier: {
      short: "Barrier",
      label: "Barrier (卡 __syncthreads/mbarrier)",
      fixLines: ["查块内负载不均 (SpMV / Causal Mask)", "改用 Warp Shuffle 替代共享内存同步"],
      fix: "同 Block 内线程负载不均（如 CSR SpMV 行长差异或 Causal Mask 尾块），或同步次数过密；尝试 Warp Shuffle 替代 SMEM 同步。",
      ch: "Ch03 / Ch04"
    },
    mio_throttle: {
      short: "MIO Throttle",
      label: "MIO Throttle (SFU/SMEM 队列塞车)",
      fixLines: ["常见于 expf/rsqrtf 塞爆 SFU (Ch10)", "用 exp2f(--use_fast_math) 或流水重叠"],
      fix: "SFU 特殊函数（expf/rsqrtf）或高频 SMEM 指令把 MIO 管线队列塞满！Attention 中改用 exp2f 配合 --use_fast_math，或用 Warp Specialization 重叠 MMA 与 SFU！",
      ch: "Ch05 / Ch10"
    },
    math_pipe: {
      short: "Math Pipe Throttle",
      label: "Math Pipe Throttle (算术/TC 管线满)",
      fixLines: ["SOL 高 = 算力已吃满接近硬件极限!", "换 Tensor Core / FP8 或查尾波量化"],
      fix: "好消息！如果 Compute SOL 也高，说明算术/Tensor Core 管线已吃满；想再快必须升级精度（FP16→FP8/NVFP4）或排查 L2 Swizzle 与尾波量化！",
      ch: "Ch07 / Ch09"
    }
  };

  window.initW11 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W11 · 诊断决策台</span><code>ncu</code> Speed-of-Light 四象限 + Warp Stall 处方模拟器</div>' +
      '<div class="w-sub">点选 5 个真实算子体检案例，或自由拖动 <code>Compute SOL%</code> / <code>Memory SOL%</code> 与主导 <code>Warp Stall</code>，30 秒读懂 Nsight Compute 该往哪动刀！</div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.4rem" id="w11-presets"></div>' +
      '<div class="w-row"><label for="w11-comp">Compute SOL %</label><input id="w11-comp" type="range" min="2" max="98" step="1" value="18"><span class="w-out" id="w11-comp-v">18%</span></div>' +
      '<div class="w-row"><label for="w11-mem">Memory SOL %</label><input id="w11-mem" type="range" min="2" max="98" step="1" value="42"><span class="w-out" id="w11-mem-v">42%</span></div>' +
      '<div class="w-row"><label for="w11-stall">Top Warp Stall</label>' +
        '<select id="w11-stall" style="flex:1;padding:.35rem .5rem;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--fg);font-size:.86rem">' +
          '<option value="long_sb">Long Scoreboard（等 HBM/L2 数据返回）</option>' +
          '<option value="short_sb" selected>Short Scoreboard（等 Shared Memory 返回）</option>' +
          '<option value="lg_throttle">LG Throttle（LSU 访存队列满 / Spill）</option>' +
          '<option value="barrier">Barrier（卡在 __syncthreads / mbarrier）</option>' +
          '<option value="mio_throttle">MIO Throttle（SFU expf/rsqrtf 或 SMEM 队列塞车）</option>' +
          '<option value="math_pipe">Math Pipe Throttle（算术 / Tensor Core 管线满载）</option>' +
        '</select></div>' +
      '<div class="w-stats" id="w11-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w11-svg" viewBox="0 0 680 198" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="Nsight Compute Compute SOL 与 Memory SOL 四象限坐标图及诊断处方"></svg></div>' +
      '<p class="w-note" id="w11-note"></p>';

    var pBox = root.querySelector("#w11-presets");
    PRESETS.forEach(function (pr, idx) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mp-btn" + (idx === 1 ? " on" : "");
      b.setAttribute("data-pi", String(idx));
      b.textContent = pr.name;
      pBox.appendChild(b);
    });

    var elC = root.querySelector("#w11-comp");
    var elM = root.querySelector("#w11-mem");
    var elS = root.querySelector("#w11-stall");
    var extraHint = PRESETS[1].extra;
    var THRESH = 65;

    function diagnose(comp, mem, stallKey) {
      var st = STALLS[stallKey];
      var quad, qCls, summary;
      if (comp >= THRESH) {
        quad = "Compute-Bound（算力区 ≥65%）";
        qCls = "good";
        summary = "恭喜！算力单元利用充分，若要再突破需切换更高吞吐硬件单元（CUDA Core → Tensor Core）或更低精度（FP16 → FP8/NVFP4）。";
      } else if (mem >= THRESH) {
        quad = "Memory-Bound（带宽区 ≥65%）";
        qCls = "warn";
        summary = "带宽墙已摸到天花板！对 Elementwise/Softmax 已接近物理极限；进一步提速唯有算子融合（省一趟读写）或降低数据位宽。";
      } else {
        quad = "Latency / Stall-Bound（双低卡顿！）";
        qCls = "bad";
        summary = "算力和带宽都没吃满（均 <65%）——说明 Warp 调度器大量周期发不出指令！请立刻按右侧 Top Warp Stall 精准动刀。";
      }
      return { quad: quad, qCls: qCls, summary: summary, st: st };
    }

    function render() {
      var comp = parseInt(elC.value, 10);
      var mem = parseInt(elM.value, 10);
      var stallKey = elS.value;
      root.querySelector("#w11-comp-v").textContent = comp + "%";
      root.querySelector("#w11-mem-v").textContent = mem + "%";

      var d = diagnose(comp, mem, stallKey);
      root.querySelector("#w11-stats").innerHTML =
        '<div class="w-stat"><span>SOL 象限判定</span><b class="' + d.qCls + '">' + d.quad + '</b></div>' +
        '<div class="w-stat"><span>主导 Stall 原因</span><b>' + d.st.short + '</b></div>' +
        '<div class="w-stat"><span>对症复习章节</span><b class="good">' + d.st.ch + '</b></div>';

      var x0 = 56, y0 = 22, w = 220, h = 148;
      var px = x0 + (mem / 100) * w;
      var py = y0 + (1 - comp / 100) * h;
      var xMid = x0 + (THRESH / 100) * w;
      var yMid = y0 + (1 - THRESH / 100) * h;

      var p = [];
      p.push('<rect x="' + x0 + '" y="' + yMid + '" width="' + (xMid - x0) + '" height="' + (y0 + h - yMid) + '" fill="var(--fig-bad)" fill-opacity="0.12"/>');
      p.push('<rect x="' + xMid + '" y="' + yMid + '" width="' + (x0 + w - xMid) + '" height="' + (y0 + h - yMid) + '" fill="var(--fig-warn)" fill-opacity="0.14"/>');
      p.push('<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + (yMid - y0) + '" fill="var(--fig-good)" fill-opacity="0.14"/>');
      p.push('<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + h + '" fill="none" stroke="var(--fig-line)" stroke-width="1.3"/>');
      p.push('<line x1="' + xMid + '" y1="' + yMid + '" x2="' + xMid + '" y2="' + (y0 + h) + '" stroke="var(--fig-muted)" stroke-dasharray="4 3"/>');
      p.push('<line x1="' + x0 + '" y1="' + yMid + '" x2="' + (x0 + w) + '" y2="' + yMid + '" stroke="var(--fig-muted)" stroke-dasharray="4 3"/>');

      p.push('<text x="' + (x0 + 68) + '" y="' + (yMid + 16) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-bad)" fill-opacity="0.82" font-weight="600">双低延迟区</text>');
      p.push('<text x="' + (xMid + 38) + '" y="' + (yMid + 16) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-warn)" fill-opacity="0.88" font-weight="600">带宽区</text>');
      p.push('<text x="' + (x0 + w - 8) + '" y="' + (y0 + 16) + '" text-anchor="end" font-size="10.5" fill="var(--fig-good)" fill-opacity="0.88" font-weight="600">算力极限区 (≥65%)</text>');

      p.push('<text x="' + (x0 + w / 2) + '" y="188" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">Memory SOL %（0% → 100%）</text>');
      p.push('<text x="16" y="' + (y0 + h / 2) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)" transform="rotate(-90 16 ' + (y0 + h / 2) + ')">Compute SOL %</text>');

      var lblY = comp >= 86 ? (py + 19) : Math.max(y0 + 14, py - 11);
      p.push('<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="7" fill="var(--fig-a)" stroke="var(--fig-surface)" stroke-width="2"/>');
      p.push('<text x="' + Math.min(x0 + w - 36, Math.max(x0 + 36, px)).toFixed(1) + '" y="' + lblY.toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--fig-a)">(' + mem + '%, ' + comp + '%)</text>');

      /* 右侧：诊断处方卡（手工双行排版，不截断任何指标名） */
      p.push('<rect x="302" y="22" width="364" height="154" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>');
      p.push('<text x="316" y="46" font-size="11.5" font-weight="600" fill="var(--fig-ink)">① 判定：' + d.quad + '</text>');
      p.push('<text x="316" y="68" font-size="10.5" fill="var(--fig-muted)">• 当前点位：Compute ' + comp + '% · Memory ' + mem + '%</text>');
      p.push('<text x="316" y="92" font-size="11" font-weight="600" fill="var(--fig-c)">② Stall：' + d.st.label + '</text>');
      p.push('<text x="316" y="114" font-size="10.5" fill="var(--fig-ink)">③ 首选动刀方向（回看 ' + d.st.ch + '）：</text>');
      p.push('<text x="316" y="135" font-size="10.5" fill="var(--fig-good)">• ' + d.st.fixLines[0] + '</text>');
      p.push('<text x="316" y="155" font-size="10.5" fill="var(--fig-good)">• ' + d.st.fixLines[1] + '</text>');

      root.querySelector("#w11-svg").innerHTML = p.join("");
      root.querySelector("#w11-note").textContent = (extraHint ? extraHint + " " : "") + d.summary + " 详细处方：" + d.st.fix;
    }

    function clearPresetHighlight() {
      pBox.querySelectorAll("button").forEach(function (x) { x.classList.remove("on"); });
    }

    pBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-pi]");
      if (!b) return;
      clearPresetHighlight();
      b.classList.add("on");
      var pr = PRESETS[parseInt(b.getAttribute("data-pi"), 10)];
      elC.value = String(pr.comp);
      elM.value = String(pr.mem);
      elS.value = pr.stall;
      extraHint = pr.extra;
      render();
    });

    elC.addEventListener("input", function () { clearPresetHighlight(); extraHint = ""; render(); });
    elM.addEventListener("input", function () { clearPresetHighlight(); extraHint = ""; render(); });
    elS.addEventListener("change", function () { clearPresetHighlight(); extraHint = ""; render(); });
    render();
  };
})();
