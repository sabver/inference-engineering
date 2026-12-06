window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/gpu-architecture-fundamentals/streaming-multiprocessors.md", {
  title: "SM 内部剖析：Warp 零开销轮转、Block 驻留与 Occupancy 真相",
  enTitle: "Streaming multiprocessors",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 13,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "Occupancy 是 GPU 优化里最常被滥用的词。通过亲手拖动 H100 单颗 SM 的寄存器与共享内存滑块、观察哪项资源最先卡死驻留 Block，再对照多 Warp 轮转时间线，你就能一次性建立铁打的物理直觉。",
  tldr: "每颗 **SM（流式多处理器）** 是一座自带 4 组调度子分区、寄存器堆、共享内存和 Tensor Core 的微型并行工厂。它靠**零开销瞬切多个常驻 Warp** 来藏住 400+ 周期的 HBM 延迟；**Occupancy** 只是「可切换备胎池有多大」的诊断指标，绝非越高越好。",
  crux: "CPU 靠巨大的缓存和乱序执行来对抗内存延迟；GPU 反向押注——把芯片面积几乎全砸给算术单元和超大寄存器堆，只要 SM 里同时驻留足够多 **Ready Warp**，一个 Warp 等显存时下一拍无缝换另一个 Warp 干活，就能把延迟「藏」得无影无踪！",
  related: [
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" },
    { label: "第 02 章 · 算术强度与屋顶线", href: "ch/02-roofline.html" }
  ],
  glossary: [
    { en: "Streaming Multiprocessor (SM)", zh: "流式多处理器", hint: "NVIDIA GPU 的核心计算集群（A100 有 108 颗，H100 SXM 有 132 颗），独立调度并执行多个 Thread Block。" },
    { en: "Processing Block (Sub-partition)", zh: "SM 硬件子分区", hint: "H100 每颗 SM 内部的 4 块固定硬件分区，各自拥有独立 Warp 调度器、寄存器和计算单元，共享 L1/SMEM。" },
    { en: "Warp Scheduler", zh: "Warp 调度器", hint: "每个时钟周期从常驻的 Ready Warp 池里挑一个发出指令，切换成本为 0 周期。" },
    { en: "Block Residency", zh: "线程块驻留数", hint: "同一时刻能同时塞进一颗 SM 里并发执行的 Thread Block 数量，受四项硬上限共同木桶限制。" },
    { en: "Occupancy", zh: "占用率", hint: "单颗 SM 当前活跃 Warp 数 ÷ 该 SM 硬件支持的最大活跃 Warp 数（如 H100 为 64 Warps）。" },
    { en: "On-chip vs Off-chip", zh: "片上 vs 片外", hint: "片上指直接刻在 GPU 硅片内紧邻算术单元（寄存器/SMEM/L1/L2）；片外指需跨导线走的 HBM。" }
  ],
  heroViz: {
    type: "sliders",
    title: "H100 SM Occupancy 资源约束试算器（实时木桶诊断）",
    sub: "基于 H100 单 SM 真实上限：64 Warps（2048 线程）、32 Blocks、65,536 个 32-bit 寄存器（256 KB）、最高 228 KB 共享内存。拖滑块看哪根木板先卡死！",
    controls: [
      { id: "tpb", label: "每块线程数", options: [{ value: 64, label: "64 (2 Warps)" }, { value: 128, label: "128 (4 Warps)" }, { value: 256, label: "256 (8 Warps)" }, { value: 512, label: "512 (16 Warps)" }, { value: 1024, label: "1024 (32 Warps)" }], value: 256 },
      { id: "regs", label: "每线程寄存器数", min: 16, max: 248, step: 8, value: 64, unit: "regs" },
      { id: "smem", label: "每块共享内存", min: 0, max: 228, step: 4, value: 48, unit: "KB" }
    ],
    compute: function (v) {
      var maxWarps = 64;
      var maxBlocks = 32;
      var maxRegs = 65536;
      var maxSmem = 228;
      var tpb = v.tpb;
      var wpb = tpb / 32;
      var regs = v.regs;
      var smem = v.smem;

      var limWarps = Math.floor(maxWarps / wpb);
      var limBlocks = maxBlocks;
      var limRegs = Math.floor(maxRegs / (tpb * regs));
      var limSmem = smem === 0 ? maxBlocks : Math.floor(maxSmem / smem);

      var resident = Math.min(limWarps, limBlocks, limRegs, limSmem);
      var activeWarps = resident * wpb;
      var occ = (activeWarps / maxWarps) * 100;
      var regUsedPct = (resident * tpb * regs / maxRegs) * 100;
      var smemUsedPct = (resident * smem / maxSmem) * 100;

      var reasons = [];
      if (resident === limRegs && limRegs < limWarps) reasons.push("寄存器堆 (65,536/SM)");
      if (resident === limSmem && limSmem < limWarps) reasons.push("共享内存 (228 KB/SM)");
      if (resident === limBlocks && limBlocks < limWarps) reasons.push("最大块数槽位 (32/SM)");
      if (!reasons.length) reasons.push("Warp/线程硬上限 (64 Warps/SM)");

      var tone = occ >= 75 ? "good" : (occ >= 37.5 ? "warn" : "bad");

      /* Dynamic SVG showing 64 warp slots split into resident blocks */
      var slotsW = 576;
      var blockW = resident > 0 ? (wpb / maxWarps) * slotsW : 0;
      var rects = "";
      for (var i = 0; i < resident; i++) {
        var bx = 32 + i * blockW;
        rects += '<rect x="' + (bx + 1).toFixed(1) + '" y="48" width="' + Math.max(2, blockW - 3).toFixed(1) + '" height="44" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>';
        if (blockW >= 42) {
          rects += '<text x="' + (bx + blockW / 2).toFixed(1) + '" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">B' + i + '</text>';
        }
      }
      var emptyX = 32 + resident * blockW;
      var emptyW = slotsW - resident * blockW;
      if (emptyW > 4) {
        rects += '<rect x="' + (emptyX + 1).toFixed(1) + '" y="48" width="' + (emptyW - 2).toFixed(1) + '" height="44" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>';
        if (emptyW >= 90) {
          rects += '<text x="' + (emptyX + emptyW / 2).toFixed(1) + '" y="74" text-anchor="middle" font-size="11" fill="var(--fig-muted)">闲置槽位 (' + (maxWarps - activeWarps) + ' Warps)</text>';
        }
      }

      var svg = '<svg viewBox="0 0 640 148" role="img" aria-label="H100 单 SM 的 64 个 Warp 槽位驻留分布">' +
        '<rect x="16" y="12" width="608" height="124" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>' +
        '<text x="32" y="36" font-size="12" font-weight="600" fill="var(--fig-ink)">单颗 H100 SM 的 64 个 Warp 硬件槽位分布（每格代表 1 个驻留 Block，共 ' + resident + ' 块）</text>' +
        rects +
        '<text x="32" y="118" font-size="11" fill="var(--fig-muted)">四项上限 → 线程允许 ' + limWarps + ' 块 · 寄存器允许 ' + limRegs + ' 块 · SMEM 允许 ' + limSmem + ' 块 · 硬件块槽上限 32 块</text>' +
        '</svg>';

      return {
        svg: svg,
        metrics: [
          { label: "SM 驻留 Block 数", value: resident + " 块 / SM", tone: resident > 0 ? tone : "bad" },
          { label: "活跃 Warp 数", value: activeWarps + " / 64 Warps", tone: tone },
          { label: "理论 Occupancy", value: occ.toFixed(1) + "%", tone: tone },
          { label: "当前卡死木板", value: reasons.join(" + "), tone: occ >= 75 ? "good" : "warn" }
        ],
        bars: [
          { label: "Warp 槽位占用（Occupancy）", pct: occ, text: activeWarps + "/64 (" + occ.toFixed(0) + "%)", tone: tone },
          { label: "SM 寄存器堆占用", pct: Math.min(100, regUsedPct), text: (resident * tpb * regs) + " / 65536", tone: resident === limRegs ? "warn" : "accent" },
          { label: "SM 共享内存占用", pct: Math.min(100, smemUsedPct), text: (resident * smem) + " / 228 KB", tone: resident === limSmem ? "warn" : "c" }
        ],
        verdict: resident === 0
          ? "**配置超限，无法启动！** 单个 Block 的寄存器或共享内存需求已经超过整颗 SM 的硬上限，Kernel 将直接启动失败。"
          : "**瓶颈锁定：" + reasons.join("、") + "。** " + (occ < 50
            ? "注意：Occupancy 偏低不一定慢！像 FlashAttention 经常为了把大瓦片塞进 100+ KB SMEM 而故意接受 25%–50% Occupancy，用减少 HBM 往返赚回更大收益。"
            : "每颗 SM 拥有充足的 Ready Warp 备胎池，4 个 Warp Scheduler 能从容掩盖内存延迟。")
      };
    },
    caption: "动手模拟 FlashAttention：试试把每块 SMEM 拉到 112 KB、每线程寄存器调到 128，看驻留块如何降到 2 块但依然高效！"
  },
  sections: [
    {
      anchor: "What an SM contains",
      title: "拆开一颗 H100 SM：四个 Processing Block + 共享的 L1/SMEM 池",
      badge: "① 芯片微架构 · 内部平面图",
      md: "一颗数据中心 GPU 上焊着上百座彼此独立的 **SM（A100 有 108 颗，H100 SXM 有 132 颗）**。走进单颗 H100 SM 内部，它并不是一锅乱炖，而是工整地切成 **4 个硬件子分区（Processing Blocks / SM Sub-partitions）**：\n\n- **每个子分区独享**：1 个 Warp Scheduler + 独立寄存器堆片段 + CUDA Cores（INT/FP）+ Tensor Core；\n- **4 个子分区共享**：一整块片上 **L1 Cache / Shared Memory 统一 SRAM 池**（H100 为 256 KB，可配置最高 228 KB 给 SMEM）。\n\n> 千万区分两个长得像的名字（原文 `:::note` 重点警告）：\n> - **Thread Block**：你启动 Kernel 时定义的**软件线程块**；\n> - **Processing Block**：刻在 SM 硅片里的**固定 4 块硬件分区**。\n> 当 GPU 把一个包含 8 个 Warp 的 Thread Block 派给一颗 SM 后，这 8 个 Warp 会均匀分摊到该 SM 的 4 个 Processing Block 里各领 2 个执行！",
      readTip: "左侧原文的 `:::note` 明确区分了 on-chip vs off-chip 以及 processing block vs thread block，读完下面我们的平面图 + 调度时间线就能永久分清。",
      pitfall: "别以为一个 Thread Block 只用一颗 SM 里的 1 个 Processing Block——如果一个 Block 只配了 1 个 Warp（32 线程），那么另外 3 个硬件 Processing Block 的 Warp Scheduler 就拿不到这个 Block 的任何活！所以单 Block 通常至少配 4 个 Warp（128 线程）。"
    },
    {
      anchor: "How warp scheduling hides latency",
      title: "GPU 最硬核的魔法：零开销 Warp 轮转如何藏住 400 周期 HBM 延迟？",
      badge: "② 延迟隐藏几何 · 时间线图解",
      md: "CPU 切线程要保存寄存器到内存、走操作系统内核，动辄几千周期；**GPU 切换 Warp 的成本是字面意义上的 0 个时钟周期**！\n\n为什么能零开销？因为 SM 上所有驻留 Warp 的寄存器和程序计数器**全部常驻在片上超大寄存器堆里**。只要 Warp 0 发出一笔全局显存读取卡住等待（Stall），Warp Scheduler 下一拍直接把执行权拨给手头就绪的 Warp 1、Warp 2、Warp 3……等轮了一大圈回来，Warp 0 要的数据也正好从 HBM 运到了！",
      viz: {
        type: "svg",
        title: "SM 内部结构与多 Warp 零开销切换隐藏延迟时间线",
        sub: "对比「仅 1 个 Warp 干等 HBM」vs「4 个 Warp 轮流上场」，看懂为什么 GPU 宁可要大寄存器堆也要养活几十个常驻 Warp。",
        svg: `<svg viewBox="0 0 640 250" role="img" aria-label="Warp 调度器通过多 Warp 零开销切换隐藏 HBM 延迟时间线">
  <rect x="16" y="16" width="608" height="218" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Top Scenario: Low Occupancy (1 Warp) -->
  <text x="34" y="40" font-size="12" font-weight="600" fill="var(--fig-bad)">情形 A · 仅 1 个常驻 Warp：发出 HBM 读取后整颗执行单元彻底停摆干等！</text>
  <text x="34" y="66" font-size="11" fill="var(--fig-ink)">Warp 0</text>
  <rect x="92" y="50" width="76" height="24" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="130" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">发 Load</text>
  <rect x="172" y="50" width="324" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>
  <text x="334" y="66" text-anchor="middle" font-size="11" fill="var(--fig-bad)">Stall 空等 HBM 数据返回（~400 周期芯片闲置！）</text>
  <rect x="500" y="50" width="104" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="552" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">继续算</text>

  <line x1="34" y1="90" x2="606" y2="90" stroke="var(--fig-line)"/>

  <!-- Bottom Scenario: Multi-Warp Latency Hiding -->
  <text x="34" y="112" font-size="12" font-weight="600" fill="var(--fig-good)">情形 B · 多 Warp 常驻寄存器堆：0 周期瞬切补位，执行流水线几乎无缝跑满！</text>

  <text x="34" y="138" font-size="11" fill="var(--fig-ink)">Warp 0</text>
  <rect x="92" y="123" width="76" height="20" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="130" y="137" text-anchor="middle" font-size="11" fill="var(--fig-a)">Issue</text>
  <rect x="172" y="123" width="234" height="20" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="3 3"/>
  <text x="289" y="137" text-anchor="middle" font-size="11" fill="var(--fig-muted)">等 HBM（被藏住）</text>
  <rect x="410" y="123" width="94" height="20" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="457" y="137" text-anchor="middle" font-size="11" fill="var(--fig-a)">数据到·算</text>

  <text x="34" y="164" font-size="11" fill="var(--fig-ink)">Warp 1</text>
  <rect x="172" y="149" width="76" height="20" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="210" y="163" text-anchor="middle" font-size="11" fill="var(--fig-good)">Issue</text>
  <rect x="252" y="149" width="250" height="20" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="3 3"/>
  <rect x="506" y="149" width="98" height="20" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="555" y="163" text-anchor="middle" font-size="11" fill="var(--fig-good)">数据到·算</text>

  <text x="34" y="190" font-size="11" fill="var(--fig-ink)">Warp 2/3</text>
  <rect x="252" y="175" width="154" height="20" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="329" y="189" text-anchor="middle" font-size="11" fill="var(--fig-warn)">Warp 2 → Warp 3 接力填满空档</text>

  <!-- Scheduler Output Track -->
  <text x="34" y="218" font-size="11" font-weight="600" fill="var(--fig-ink)">调度器</text>
  <rect x="92" y="203" width="512" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="348" y="218" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">W0 | W1 | W2 | W3 | W0 | W1 … 每一拍都有有效指令发射，几乎零气泡！</text>
</svg>`,
        caption: "左侧 `<WarpSchedulerVisualizer />` 展示的正是这个原理：多 Warp 常驻 = 用空间（寄存器堆）换时间（掩盖访存延迟）。"
      },
      readTip: "留意左侧本节最后一句关键转折：「如果所有 Warp 全都在等同一个瓶颈（如 HBM 带宽已经打满），再塞更多 Warp 也无济于事！」",
      pitfall: "很多调优新手看到内存 Stall 就盲目增加 Warp 数量；如果此时 HBM 物理带宽（3.35 TB/s）已经吃满 95%，增加并发 Warp 只会让排队队伍更长，甚至把 L1/L2 缓存互相挤爆（Cache Thrashing）导致性能倒退！"
    },
    {
      anchor: "Block residency",
      title: "SM 的四块「木桶短板」：决定同时能塞进几个 Thread Block",
      badge: "③ 资源木桶公式",
      md: "一个 Thread Block 进来后就一直赖在当前 SM 上直到完工。同一颗 SM 能同时收留多少个 Block（**Block Residency**），取决于四个硬上限里的**最短木板**：\n\n$$\\text{Blocks}_{\\text{SM}} = \\min\\!\\left(\\left\\lfloor\\frac{W_{\\max}}{W_{\\text{blk}}}\\right\\rfloor,\\; B_{\\max},\\; \\left\\lfloor\\frac{R_{\\max}}{T_{\\text{blk}}\\cdot R_{\\text{thr}}}\\right\\rfloor,\\; \\left\\lfloor\\frac{S_{\\max}}{S_{\\text{blk}}}\\right\\rfloor\\right)$$\n\n对照 H100 的四个具体数字（已在顶部试算器中实装）：\n1. **最大 Warp 数** $W_{\\max} = 64$（即 2048 线程）；\n2. **最大 Block 槽位数** $B_{\\max} = 32$；\n3. **寄存器堆上限** $R_{\\max} = 65{,}536$ 个 32-bit 寄存器（256 KB）；\n4. **共享内存上限** $S_{\\max} = 228\\text{ KB}$（总 256 KB 池中最多配给 SMEM）。\n\n> 举个一眼秒懂的例子：每个 Block 仅用 256 线程（8 Warps），线程槽位明明塞得下 8 块；可如果每块声明了 **128 KB** 的共享内存瓦片，那 $\\lfloor 228/128 \\rfloor = 1$——**SMEM 木板瞬间把整颗 SM 卡死在只能驻留 1 个 Block（8 Warps，Occupancy 12.5%）**！",
      readTip: "结合顶部的 H100 Occupancy 试算器把上面那个 128 KB 例子亲手拉一遍，立刻对「one limit usually becomes binding first」产生体感。",
      pitfall: "实际硬件给寄存器和 SMEM 分配时存在**对齐粒度（Allocation Granularity）**（例如按 256 寄存器/Warp 向上取整），所以真实驻留数有时会比纯除法略少 1 块；上线精调时要看 Nsight Compute 的真实 Occupancy 曲线而非只看手算值。"
    },
    {
      anchor: "Occupancy",
      title: "打破最大迷思：为什么 FlashAttention 宁可低 Occupancy 也跑得飞快？",
      badge: "④ 反直觉洞察 · 别盲追 100%",
      md: "Occupancy 的定义很直白：\n\n$$\\text{Occupancy} = \\frac{\\text{Active Warps per SM}}{\\text{Maximum Active Warps per SM}}$$\n\n但原文给出了整篇最重要的一句忠告：**「Occupancy is not a score to maximize blindly（绝不要盲目把 Occupancy 当分数刷到 100%）」！**\n\n为什么？因为 **片上复用（少跑 HBM）** 和 **高 Occupancy（多塞 Warp）** 经常正面冲突：\n- 把大块 $Q, K, V$ 瓦片装进 SMEM、把局部累加矩阵留在寄存器里（就像 **FlashAttention** 和高性能 GEMM 做的那样），每块吃掉海量寄存器与 SMEM，导致 Occupancy 常常只有 **25%–50%**；\n- 但这么做把昂贵的 HBM 读写直接砍掉了 10 倍，而且少量驻留 Warp 内部也有充足的指令级并行（ILP）能喂饱 Tensor Core！\n\n> 记住工程铁律：**Occupancy 是用来解释为什么慢的「诊断线索」，不是用来盲刷的「KPI」**。真正拍板永远看端到端耗时与 Nsight 里的 Stall 原因分布。",
      readTip: "左侧这节专门点了 FlashAttention 当反例——这是面试和线上调优最常考的深度知识点。",
      pitfall: "强制在编译选项加 `-maxrregcount=32` 来硬把 Occupancy 从 50% 拉到 100%，结果编译器被迫把放不进寄存器的变量溢写（Spill）到慢速 Local Memory（走 L1/L2/HBM），实测延迟反而暴涨 2–5 倍！"
    },
    {
      anchor: "Why SM utilization matters for inference",
      title: "Prefill vs Decode 的冰火两重天：为什么 SM 利用率必须分阶段看？",
      badge: "⑤ 推理实战 · 阶段视角",
      md: "原文点破了线上监控仪表盘里最常骗人的指标——**把整个推理过程的 GPU/SM 利用率平均成一个单一百分比**：\n\n- **Prefill 阶段（大 Prompt 并行算）**：几千个 Token 组成大矩阵，Grid 切出成百上千个重型 Block，132 个 SM 和 Tensor Core 被喂得满满当当；\n- **Decode 阶段（小 Batch 逐 Token 吐字）**：如果 Batch=1，不仅矩阵退化成瘦长向量（算术强度极低），有时连独立 Block 数量都凑不够 132 个，大量 SM 都在干等权重和 KV Cache 从 HBM 流进来！\n\n因此排查推理性能时，必须把 **Prefill 指标与 Decode 指标分开采样**，再结合连续批处理、Split-K / FlashDecoding 等手段去填满 Decode 阶段的 SM 空闲。",
      readTip: "读左侧 `FAQs` 里的两道快问快答，检验自己是否真正吸收了「SM 更多未必更快」和「低 Occupancy 未必是病」两条核心结论。",
      pitfall: "很多云监控里的 `nvidia-smi` 显示 `GPU-Util 98%` 就以为集群跑满了——错！`nvidia-smi` 的 GPU-Util 只统计「采样窗口内至少有 1 个 Kernel 在 GPU 上运行的时间占比」，哪怕 **132 个 SM 里只有 1 个 SM 在干活、其余 131 个全空转**，它一样显示 98%！看真实 SM 利用率必须用 Nsight Compute / DCGM SM Occupancy 与 Tensor Active 指标。"
    }
  ],
  checks: [
    {
      q: "为什么 GPU 在 SM 上切换 Warp 可以做到 0 时钟周期开销，而 CPU 切换 OS 线程却要几千周期？",
      a: "因为 GPU 在每个 SM 上配备了巨大的片上寄存器堆（如 H100 单 SM 256 KB），所有驻留 Warp 的寄存器上下文都**物理常驻在芯片上**无需倒腾进内存；Warp Scheduler 每一拍只需换个 Warp ID 发射指令即可无缝切换。"
    },
    {
      q: "你的 Kernel 在 H100 上每块用 256 线程、每线程用 64 寄存器、每块用 120 KB 共享内存。请心算：单 SM 最多驻留几个 Block？Occupancy 是多少？被哪项资源卡死了？",
      a: "四项分别算：线程上限 $2048/256=8$ 块；寄存器上限 $65536/(256\\times 64)=4$ 块；SMEM 上限 $\\lfloor 228/120 \\rfloor = 1$ 块；块槽上限 32 块。取最小值 = **1 块/SM**，活跃 Warp = $8$ 个，Occupancy = $8/64 = \\mathbf{12.5\\%}$，完全被 **共享内存（SMEM）** 卡死！若把 SMEM 微微压到 112 KB 以下，驻留块和 Occupancy 立刻翻倍！"
    },
    {
      q: "为什么不能拿 `nvidia-smi` 看到的 `GPU-Util 95%` 证明你的 Decode Kernel 已经跑满 132 个 SM？",
      a: "因为 `nvidia-smi` 的 Utilization 反映的是「GPU 是否非空（时间维忙不忙）」，而不是「SM 与 Tensor Core 空间维是否吃满」。Decode 单请求启动少量 Block、或者全卡在等 HBM 带宽时，时间上一直在跑 Kernel，`GPU-Util` 依然接近 100%，但真实算力利用率可能不到 5%。"
    }
  ]
});
