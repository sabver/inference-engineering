window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/gpu-architecture-fundamentals/threads-warps-blocks.md", {
  title: "线程、Warp、Block 与 Grid：看懂 SIMT 并发与分支分化陷阱",
  enTitle: "GPU threads, warps, blocks, and grids",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "从「1 个具体数组加法的下标怎么算」长出整个四级嵌套几何，再用 32 个小格子的点亮/熄灭一眼看透 Warp Divergence——这是建立 GPU 并发直觉最丝滑的 3B1B 路径。",
  tldr: "GPU 用 **SIMT（单指令多线程）**管理百万并发：代码按线程写，但硬件永远以 **32 线程的 Warp** 为步调一起发射指令；**Thread Block** 提供共享内存与跨卡缩放能力，而全局坐标靠一条黄金公式 `tid = blockIdx.x * blockDim.x + threadIdx.x` 算出来。",
  crux: "只要同一个 32 线程 Warp 里有人走 `if`、有人走 `else`，硬件就必须把两条分支**串行执行两遍**（每次用掩码关掉另一半线程），有效算力瞬间腰斩！",
  related: [
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" }
  ],
  glossary: [
    { en: "SIMT", zh: "单指令多线程", hint: "Single Instruction, Multiple Threads：同一套代码跑在成千上万个线程上，靠各自坐标处理不同数据。" },
    { en: "Warp / Wavefront", zh: "线程束（NV 32 / AMD 64）", hint: "硬件调度器真正发指令的最小单位；同一 Warp 内 32 线程共享同一指令发射。" },
    { en: "Warp Divergence", zh: "线程束分支分化", hint: "同一 Warp 内不同线程进了不同条件分支，被迫用活跃掩码串行轮流执行，空转浪费算力。" },
    { en: "Thread Block / Workgroup", zh: "线程块", hint: "一组驻留在同一 SM 上、可通过 SMEM 协作和同步的线程（常见上限 1024 线程）。" },
    { en: "Grid", zh: "网格", hint: "一次 Kernel 启动所生成的全部 Thread Block 集合，覆盖整份输入数据。" },
    { en: "Execution Configuration", zh: "执行配置", hint: "CUDA 里 `<<<gridDim, blockDim>>>`（或 Mojo `grid_dim`/`block_dim`）指定的启动几何尺寸。" }
  ],
  heroViz: {
    type: "stepper",
    title: "SIMT 步进推演：Warp 32 个线程是怎么一起干活、又是怎么被 if/else 打爆的？",
    sub: "盯着下面这组 32 个线程组成的 Warp（为了清晰每格代表 4 个 Lane），观察活跃掩码（Active Mask）如何决定真实吞吐！",
    steps: [
      {
        label: "① 理想齐步走：32 线程全员同路径",
        svg: `<svg viewBox="0 0 640 195" role="img" aria-label="无分支分化时 Warp 内 32 个线程全部活跃并发执行">
  <rect x="16" y="16" width="608" height="163" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="40" font-size="12" font-weight="600" fill="var(--fig-good)">Cycle 1 · 发射指令：C[i] = A[i] + B[i]（无分化，Active Mask = 1111...1111）</text>

  <!-- 8 groups of 4 lanes = 32 threads -->
  <rect x="34" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="67" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T0–3 ✓</text>

  <rect x="106" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="139" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T4–7 ✓</text>

  <rect x="178" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="211" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T8–11 ✓</text>

  <rect x="250" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="283" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T12–15 ✓</text>

  <rect x="322" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="355" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T16–19 ✓</text>

  <rect x="394" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="427" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T20–23 ✓</text>

  <rect x="466" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="499" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T24–27 ✓</text>

  <rect x="538" y="56" width="66" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="571" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">T28–31 ✓</text>

  <text x="34" y="130" font-size="11" fill="var(--fig-ink)">• 32 个线程拿同一条加法指令，各自操作私有寄存器里的 A[i] 与 B[i]。</text>
  <text x="34" y="152" font-size="11" fill="var(--fig-good)">• 1 拍全部搞定，零空转，SIMT 算力利用率 = 100%！</text>
</svg>`,
        metrics: [
          { label: "执行耗时", value: "1× 基准", tone: "good" },
          { label: "活跃线程比", value: "32 / 32 (100%)", tone: "good" },
          { label: "分支分化惩罚", value: "无", tone: "good" }
        ],
        bars: [
          { label: "Warp 有效算力利用率", pct: 100, text: "100%", tone: "good" }
        ],
        note: "当同一 Warp 内 32 个线程走向相同代码路径时，Warp 调度器只需发射 1 遍指令，32 条执行通道同时满载产出结果。"
      },
      {
        label: "② Warp 内分化（前半拍）：奇偶分裂，一半干等",
        svg: `<svg viewBox="0 0 640 205" role="img" aria-label="Warp 分支分化前半拍：仅偶数线程执行 if 分支，奇数线程被掩码屏蔽">
  <rect x="16" y="16" width="608" height="173" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="40" font-size="12" font-weight="600" fill="var(--fig-bad)">Pass 1 · 执行 if (tid % 2 == 0) 分支（奇数 Lane 被掩码关机！）</text>

  <!-- Alternating active/idle for 16 visual pairs (representing 32 lanes) -->
  <rect x="34" y="56" width="66" height="42" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="67" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">偶 T0,2 ✓</text>

  <rect x="106" y="56" width="66" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="139" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">奇 T1,3 ✕</text>

  <rect x="178" y="56" width="66" height="42" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="211" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">偶 T4,6 ✓</text>

  <rect x="250" y="56" width="66" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="283" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">奇 T5,7 ✕</text>

  <rect x="322" y="56" width="66" height="42" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="355" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">偶 T8..30</text>

  <rect x="394" y="56" width="66" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="427" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">奇 T9..31</text>

  <rect x="470" y="56" width="134" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="537" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Mask = 0x55555555</text>
  <text x="537" y="90" text-anchor="middle" font-size="11" fill="var(--fig-muted)">16 干活 · 16 闲置</text>

  <text x="34" y="132" font-size="11" fill="var(--fig-ink)">• 硬件在一个周期只能给同一 Warp 发 1 条指令，无法同时跑 if 和 else！</text>
  <text x="34" y="156" font-size="11" fill="var(--fig-bad)">• 第一趟只让偶数线程干活，16 个奇数线程对应的算术单元白白空转。</text>
</svg>`,
        metrics: [
          { label: "当前阶段", value: "Pass 1 (if 路径)", tone: "warn" },
          { label: "本拍活跃线程", value: "16 / 32 (50%)", tone: "bad" },
          { label: "闲置浪费", value: "50% 算力空转", tone: "bad" }
        ],
        bars: [
          { label: "Pass 1 活跃通道占比", pct: 50, text: "16/32 (50%)", tone: "bad" }
        ],
        note: "遇到 `if (tid % 2 == 0) { workA(); } else { workB(); }` 时，Warp 先把掩码设为只激活偶数线程，跑完整个 `workA()`——此时所有奇数线程只能原地罚站。"
      },
      {
        label: "③ Warp 内分化（后半拍）：反转掩码再跑一遍",
        svg: `<svg viewBox="0 0 640 205" role="img" aria-label="Warp 分支分化后半拍：反转掩码跑 else 分支，总耗时翻倍">
  <rect x="16" y="16" width="608" height="173" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="40" font-size="12" font-weight="600" fill="var(--fig-bad)">Pass 2 · 反转掩码执行 else 分支 → 两条路径被迫串行！总时间 = T(if) + T(else)</text>

  <rect x="34" y="56" width="66" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="67" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">偶 T0,2 ✕</text>

  <rect x="106" y="56" width="66" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="139" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">奇 T1,3 ✓</text>

  <rect x="178" y="56" width="66" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="211" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">偶 T4,6 ✕</text>

  <rect x="250" y="56" width="66" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="283" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">奇 T5,7 ✓</text>

  <rect x="322" y="56" width="66" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="355" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">偶 T8..30</text>

  <rect x="394" y="56" width="66" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="427" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">奇 T9..31</text>

  <rect x="470" y="56" width="134" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <text x="537" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Mask = 0xAAAAAAAA</text>
  <text x="537" y="90" text-anchor="middle" font-size="11" fill="var(--fig-bad)">总耗时 ≈ 2× 暴涨!</text>

  <text x="34" y="132" font-size="11" fill="var(--fig-ink)">• 最极端情况：一个 32 路 switch-case 若 32 个线程各走一路，Warp 要串行跑 32 趟！</text>
  <text x="34" y="156" font-size="11" fill="var(--fig-muted)">• 合并点（Reconvergence）：else 跑完后全员重新汇合继续齐步走。</text>
</svg>`,
        metrics: [
          { label: "累计执行耗时", value: "2×（吞吐腰斩）", tone: "bad" },
          { label: "平均通道利用率", value: "50%", tone: "bad" },
          { label: "N 路分化最坏耗时", value: "最高 32× 退化", tone: "bad" }
        ],
        bars: [
          { label: "综合算力利用率", pct: 50, text: "50% 惨遭腰斩", tone: "bad" }
        ],
        note: "即使只放进一个看似无害的 `if/else`，只要条件按单个线程交错，Warp 就必须把 `if` 和 `else` 的耗时加起来。"
      },
      {
        label: "④ 化解之道：把分支对齐到 Warp 边界！",
        svg: `<svg viewBox="0 0 640 205" role="img" aria-label="按 Warp 粒度分组数据消除 Warp 内分支分化">
  <rect x="16" y="16" width="608" height="173" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="40" font-size="12" font-weight="600" fill="var(--fig-good)">解法：改写条件或重排数据，让 Warp 0 全体走 if、Warp 1 全体走 else！</text>

  <!-- Warp 0 -->
  <rect x="34" y="56" width="268" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="168" y="75" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Warp 0 (T0–T31)：全员 if ✓</text>
  <text x="168" y="91" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Mask = 1111...1111（只跑 1 趟）</text>

  <!-- Warp 1 -->
  <rect x="336" y="56" width="268" height="44" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="470" y="75" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Warp 1 (T32–T63)：全员 else ✓</text>
  <text x="470" y="91" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Mask = 1111...1111（独立并行）</text>

  <text x="34" y="132" font-size="11" fill="var(--fig-ink)">• 不同 Warp 之间完全独立！Warp 0 跑 if 时，Warp 1 可以毫无干扰地跑 else。</text>
  <text x="34" y="156" font-size="11" fill="var(--fig-good)">• 实战举例：Causal Mask 整块处于上三角时整 Warp 跳过；边界检查仅影响最后一个尾 Warp，几乎零损耗。</text>
</svg>`,
        metrics: [
          { label: "Warp 0 利用率", value: "100%", tone: "good" },
          { label: "Warp 1 利用率", value: "100%", tone: "good" },
          { label: "总执行耗时", value: "恢复 1× 满速", tone: "good" }
        ],
        bars: [
          { label: "对齐后 SIMT 利用率", pct: 100, text: "100% 零分化", tone: "good" }
        ],
        note: "这就是为什么原文说「不同 Warp 相互独立」：分支本身并不可怕，可怕的是**同一个 32 线程 Warp 内部出现意见不合**。只要按 32 的倍数对齐条件，分支损耗直接归零！"
      }
    ],
    caption: "一步步切换，彻底看懂左侧原文 `<WarpDivergenceVisualizer />` 背后的硬件掩码机制。"
  },
  sections: [
    {
      anchor: "Threads",
      title: "最底层的逻辑工人：为什么一份代码能同时喂饱百万线程？",
      badge: "① 具体直觉 · SIMT",
      md: "在 CPU 上写循环是「1 个工人从 `i = 0` 干到 `999999`」；在 GPU 上写 Kernel 是「**把同一张说明书复印 100 万份发给 100 万个工人，每个工人先低头看自己的工号，再挑走对应的那一个元素**」。\n\n- NVIDIA 叫 **Thread**，AMD 叫 **Work unit**；\n- 这套「单份代码、海量独立数据坐标」的执行范式就叫 **SIMT（Single Instruction, Multiple Threads）**；\n- 坐标可以是 1D（向量）、2D（矩阵瓦片，最契合 LLM 里的 GEMM 和 Attention）或 3D（体素/批张量）。",
      readTip: "读左侧 `Threads` 一节时，抓住关键词 **built-in coordinates（内置坐标）**——GPU 编程的核心不是写外层 `for` 循环，而是写「给定坐标，我该算哪一小块」。",
      pitfall: "不要把 GPU Thread 想象成操作系统里的 POSIX 线程：OS 线程创建和切换需要微秒级上下文开销；GPU 线程是超轻量硬件槽位，成千上万个线程同时驻留在芯片寄存器堆里，切换开销是 **0 周期**。"
    },
    {
      anchor: "Warps",
      title: "真正的硬件主角：32 线程 Warp 与分支分化",
      badge: "② 硬件粒度 · 32 线程齐步",
      md: "代码里你声明的是 Block 和 Thread，但 SM 调度器眼里**根本没有单个线程，只有 Warp**！\n\n- **尺寸**：NVIDIA GPU 固定为 **32 线程 = 1 Warp**；AMD 叫 **Wavefront**，CDNA 数据中心卡为 64 线程（RDNA 可 32/64）。\n- **单拍同指**：每当 Warp 调度器选中一个 Warp，就给它发一条指令，所有活跃线程在各自的寄存器数据上同步执行。\n- **分支分化（Warp Divergence）**：同一 Warp 里有人进 `if`、有人进 `else` → 硬件拆成两拍串行跑（见顶部推演器）。\n- **一个小安慰**：如果两个分支里都只有一两行极轻的赋值，编译器往往会用 **Predication（条件谓词指令）**化解，不会有大问题；只有分支体内含重计算/循环时，分化才会造成惨重性能损失。",
      readTip: "结合顶部的 4 步推演器读左侧 `Warps` 小节，记住「active-thread mask（活跃线程掩码）」这个词，以后读 Nsight 报告立刻秒懂。",
      pitfall: "很多新手为了避开 `if (workIndex < vectorLength)` 越界检查而不敢写边界判断——其实这个 `if` 只在**最后一个尾块里的最后一个 Warp** 才会分化，占百万线程的不到 0.01%，完全无需焦虑！"
    },
    {
      anchor: "Thread blocks",
      title: "为什么要在 Grid 和 Warp 之间多塞一层 Thread Block？",
      badge: "③ 几何嵌套 · 三大设计使命",
      md: "如果只是为了并行，直接把几万个 Warp 扔给 GPU 不行吗？原文给出 **Thread Block（AMD 称 Workgroup）** 不可替代的三大理由：\n\n1. **独立切分与调度弹性**：把大任务拆成彼此独立的小块，硬件可以任意顺序派给空闲 SM；\n2. **协作与共享内存作用域**：同一 Block 内的所有线程（现代卡上限通常为 **1024 线程 = 32 个 Warp**）共用一片片上高速 SMEM，可以互相交换数据并做屏障同步；\n3. **跨代自动扩展（Transparent Scalability）**：同一份 4096-Block 的 Kernel，扔到 108 SM 的 A100 或 132 SM 的 H100 上无需改一行代码——SM 越多，同时消化的 Block 越多，自然跑得越快！",
      viz: {
        type: "svg",
        title: "Grid → Thread Block → Warp (32) → Thread 四级嵌套几何图",
        sub: "以向量长度 N=1000、blockDim=256、gridDim=ceil(1000/256)=4 为例，一眼看清硬件如何把 1024 个线程映射到数组上。",
        svg: `<svg viewBox="0 0 640 250" role="img" aria-label="Grid、Thread Block、Warp 与 Thread 的四级嵌套几何示意图">
  <rect x="16" y="16" width="608" height="218" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Grid Frame -->
  <text x="32" y="38" font-size="12" font-weight="600" fill="var(--fig-a)">Grid（gridDim.x = 4 个 Block，共启动 4 × 256 = 1024 线程覆盖 N = 1000 元素）</text>

  <!-- 4 Blocks -->
  <rect x="32" y="48" width="134" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="99" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Block 0</text>
  <text x="99" y="83" text-anchor="middle" font-size="11" fill="var(--fig-muted)">tid 0 – 255</text>

  <rect x="178" y="48" width="134" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="245" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Block 1</text>
  <text x="245" y="83" text-anchor="middle" font-size="11" fill="var(--fig-muted)">tid 256 – 511</text>

  <rect x="324" y="48" width="134" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="391" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Block 2</text>
  <text x="391" y="83" text-anchor="middle" font-size="11" fill="var(--fig-muted)">tid 512 – 767</text>

  <rect x="470" y="48" width="138" height="44" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="539" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Block 3（尾块）</text>
  <text x="539" y="83" text-anchor="middle" font-size="11" fill="var(--fig-warn)">768–999 有效 · 24 越界</text>

  <!-- Zoom lines from Block 1 -->
  <line x1="178" y1="92" x2="48" y2="116" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <line x1="312" y1="92" x2="592" y2="116" stroke="var(--fig-line)" stroke-dasharray="4 3"/>

  <!-- Zoomed Block 1 -->
  <rect x="48" y="116" width="544" height="104" rx="8" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="64" y="137" font-size="11" font-weight="600" fill="var(--fig-good)">展开 Block 1（blockDim.x = 256 线程 = 8 个独立 Warp，共用同一 SM 与共享内存 SMEM）</text>

  <!-- 8 Warps -->
  <rect x="64" y="148" width="122" height="30" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="125" y="167" text-anchor="middle" font-size="11" fill="var(--fig-good)">Warp 0 (t0–31)</text>
  <rect x="194" y="148" width="122" height="30" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="255" y="167" text-anchor="middle" font-size="11" fill="var(--fig-good)">Warp 1 (t32–63)</text>
  <rect x="324" y="148" width="122" height="30" rx="5" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="385" y="167" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Warp 2 … Warp 6</text>
  <rect x="454" y="148" width="122" height="30" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="515" y="167" text-anchor="middle" font-size="11" fill="var(--fig-good)">Warp 7 (t224–255)</text>

  <text x="64" y="205" font-size="11" fill="var(--fig-ink)">例：Block 1 中 threadIdx.x = 35 → 全局坐标 tid = 1 × 256 + 35 = 291（落在 Warp 1 的第 3 号 Lane）</text>
</svg>`,
        caption: "牢记：Block 一旦被分到某颗 SM 上就不会再迁移；块内线程可共享 SMEM，跨块不可直接通信。"
      },
      readTip: "左侧这节强调了两个物理硬规则：① 每块上限通常 1024 线程；② Block 派给一颗 SM 后直到结束都不会迁移（blocks are not migrated between SMs）。",
      pitfall: "很多初学者设置 `blockDim = 100`（不是 32 的倍数），结果最后一个 Warp 只有 4 个有效线程、其余 28 个硬件通道从头到尾空转！`blockDim` 几乎总是取 32 的整数倍（如 128、256、512）。"
    },
    {
      anchor: "Grids and indexing",
      title: "亲手算坐标：把 `blockIdx * blockDim + threadIdx` 玩出肌肉记忆",
      badge: "④ 互动公式探针",
      md: "任何 1D GPU Kernel 的第一行几乎都长这样：\n\n$$\\text{workIndex} = \\text{blockIdx.x} \\times \\text{blockDim.x} + \\text{threadIdx.x}$$\n\n而为了保证整张 Grid 覆盖全部 $N$ 个元素，需要向上取整计算 Block 数量：\n\n$$\\text{gridDim.x} = \\left\\lceil \\frac{N}{\\text{blockDim.x}} \\right\\rceil = \\left\\lfloor \\frac{N + \\text{blockDim.x} - 1}{\\text{blockDim.x}} \\right\\rfloor$$\n\n拖动下面滑块，亲自感受任意一个线程是怎么定位自己的全局下标、所在 Warp 与 Lane，以及为什么最后一块必须写 `if (workIndex < N)`！",
      viz: {
        type: "sliders",
        title: "GPU 线程索引与启动几何试算器",
        sub: "调大或调小数组长度 N、块大小与线程坐标，观察向上取整的 Grid 与尾块越界保护。",
        controls: [
          { id: "n", label: "数组长度 N", min: 100, max: 4096, step: 10, value: 1000, unit: "元素" },
          { id: "bdim", label: "每块线程 blockDim", options: [{ value: 64, label: "64 (2 Warps)" }, { value: 128, label: "128 (4 Warps)" }, { value: 256, label: "256 (8 Warps)" }, { value: 512, label: "512 (16 Warps)" }], value: 256 },
          { id: "bidx", label: "观察块号 blockIdx.x", min: 0, max: 15, step: 1, value: 3 },
          { id: "tidx", label: "块内号 threadIdx.x", min: 0, max: 255, step: 1, value: 240 }
        ],
        compute: function (v) {
          var n = v.n;
          var bdim = v.bdim;
          var gdim = Math.ceil(n / bdim);
          var bidx = Math.min(v.bidx, gdim - 1);
          var tidx = Math.min(v.tidx, bdim - 1);
          var wid = bidx * bdim + tidx;
          var totalThreads = gdim * bdim;
          var idleThreads = totalThreads - n;
          var warpId = Math.floor(tidx / 32);
          var laneId = tidx % 32;
          var inBounds = wid < n;
          var effPct = (n / totalThreads) * 100;
          return {
            metrics: [
              { label: "启动块数 gridDim.x", value: gdim + " 块（共 " + totalThreads + " 线程）", tone: "accent" },
              { label: "全局下标 workIndex", value: bidx + "×" + bdim + "+" + tidx + " = " + wid, tone: inBounds ? "good" : "bad" },
              { label: "块内位置", value: "Warp " + warpId + " · Lane " + laneId, tone: "c" },
              { label: "边界检查 workIndex < N", value: inBounds ? "通过 ✓（处理元素 " + wid + "）" : "越界 ✕（跳过保护！）", tone: inBounds ? "good" : "bad" }
            ],
            bars: [
              { label: "有效覆盖线程占比", pct: effPct, text: n + " / " + totalThreads + " (" + effPct.toFixed(1) + "%)", tone: effPct > 90 ? "good" : "warn" }
            ],
            verdict: inBounds
              ? "**当前线程安全命中！** 整张 Grid 多启动了 `" + idleThreads + "` 个尾部填充线程（全落在最后一块 Block " + (gdim - 1) + " 里），它们会被 `if (workIndex < " + n + ")` 静默跳过。"
              : "**触发越界保护！** 你观察的 `workIndex = " + wid + " >= N (" + n + ")`！如果没有写 `if (workIndex < N)`，这个线程就会直接读写非法显存地址，引发 CUDA Illegal Memory Access 崩溃！"
          };
        },
        caption: "试试把 blockIdx 调到最大尾块、把 threadIdx 拉大，看清为什么公式 `(N + threads - 1) / threads` 必然配一条越界检查。"
      },
      readTip: "左侧列出的四个内置变量 `gridDim` / `blockDim` / `blockIdx` / `threadIdx` 记成两对就行：`Dim` 是尺寸大小，`Idx` 是当前编号。",
      pitfall: "整数除法向上取整 `(vectorLength + threads - 1) / threads` 在 `vectorLength` 极大时注意 `int` 溢出（超过 $2^{31}-1$ 需改用 `size_t` / `int64_t`），在大词表或长序列展平张量里真实发生过线上越界 Bug！"
    },
    {
      anchor: "Writing a kernel function",
      title: "代码照妖镜：同一份向量加法在 CUDA C++ 与 Mojo 里长什么样？",
      badge: "⑤ 跨语言对照",
      md: "对照左侧两段代码，你会惊喜地发现**底层的执行模型完全同源**：\n\n| 要素 | CUDA C++（仅限 NVIDIA） | Mojo / MAX（跨 NVIDIA / AMD / Apple） |\n|---|---|---|\n| 启动几何 | `vecAdd<<<blocks, threads>>>(...)` | `ctx.enqueue_function[kernel](grid_dim=..., block_dim=...)` |\n| 全局坐标 | `threadIdx.x + blockDim.x * blockIdx.x` | `block_idx.x * block_dim.x + thread_idx.x`（或简写 `global_idx.x`） |\n| 扩展性 | 块数远多于 SM 数，硬件动态排队喂饱整卡 | 同样靠 Grid 级 Block 队列自动适配任意 SM 数量 |\n\n> 留意原文 `:::note` 中的生态洞察：vLLM 和 SGLang 底层必须同时维护 CUDA C++（NVIDIA）和 ROCm/HIP（AMD）两套变体加各自调优，而 Mojo 试图用统一前端抹平这部分分裂。",
      readTip: "读左侧 `vecAdd` 时，顺便把「Grid 块数通常远多于 GPU 的 SM 总数」这条记住——正是靠多余的 Block 排队补位（Wave Scheduling），哪怕某些 Block 先跑完，SM 也不会闲下来。",
      pitfall: "注意「尾波效应（Tail Effect / Wave Quantization）」：假如 H100 有 132 个 SM，每个 SM 同时能放 1 个 Block，而你的 Grid 启动了 **133 个 Block**——前 132 个并行跑完后，最后那孤零零的第 133 个 Block 还要独占整张 GPU 跑一整轮，整体延迟几乎翻倍！"
    },
    {
      anchor: "How the hierarchy affects kernel performance",
      title: "四条黄金几何法则：为什么「永远用 256 线程」只是起点？",
      badge: "⑥ 性能落地清单",
      md: "原文结尾浓缩了决定 Launch Geometry 好坏的四条铁律，恰好一一预告了后面三篇硬件精讲：\n\n1. **Block 大小走钢丝**：太小（如 32 线程）无法提供足够 Warp 隐藏延迟；太大（如 1024 线程）可能吃光单 SM 的寄存器或 SMEM 反而压低并发（→ 详见下一篇 *Streaming Multiprocessors*）。\n2. **相邻线程读相邻地址**：让一个 Warp 的 32 线程命中连续 32-byte Sector 实现合并访存（→ 详见 *GPU Memory*）。\n3. **分支尽量对齐 Warp**：避免 Warp 内半数线程空转。\n4. **Grid 块数必须足够多**：如果只启动了 32 个 Block 跑在 132 SM 的 H100 上，直接浪费 75% 的芯片！",
      readTip: "左侧最后一句「Fixed rules such as always use 256 threads are starting points, not universal answers」是资深性能工程师的共识——实际永远靠 Profiling 实测定几何尺寸。",
      pitfall: "在 Decode 阶段（Batch=1，Attention 只有 32 个 Head），如果每个 Block 只处理 1 个 Head，那么整张 132 SM 的 H100 只能点亮 32 个 SM（利用率 < 25%）！这就是为什么 **FlashDecoding** 要沿 KV 序列长度维度把一个 Head 切分成多个 Block（Split-K）喂给更多 SM。"
    }
  ],
  checks: [
    {
      q: "为什么在 GPU Kernel 中，`if (tid % 2 == 0)` 会让吞吐腰斩，而 `if (tid < 32)` 在有 256 个线程的 Block 里却几乎没有分支分化惩罚？",
      a: "因为分支分化只发生在**同一个 32 线程 Warp 内部**！`tid % 2 == 0` 把每个 Warp 都一分为二（16 偶 + 16 奇），每个 Warp 都要串行跑两遍；而 `tid < 32` 恰好落在 Warp 边界上——Warp 0 全体满足条件，Warp 1–7 全体不满足条件，没有任何一个 Warp 内部分裂！"
    },
    {
      q: "假如数组长度 `N = 5000`，你把 `blockDim.x` 设为 `256`，需要启动几个 Block？有多少个线程会触发 `if (workIndex < N)` 越界跳过？",
      a: "需要启动 $\\lceil 5000 / 256 \\rceil = \\lfloor (5000+255)/256 \\rfloor = 20$ 个 Block，共 $20 \\times 256 = 5120$ 个线程；最后一块（Block 19）末尾有 $5120 - 5000 = 120$ 个线程会触发越界检查并安全跳过。"
    },
    {
      q: "在一张拥有 132 个 SM 的 H100 上，为什么一个只启动 16 个 Block 的小 Kernel 注定跑不出高算力？",
      a: "因为 1 个 Thread Block 只能分配给 1 颗 SM 执行。只启动 16 个 Block 时，最多只能点亮 16 颗 SM，其余 **116 颗 SM 全程彻底闲置**（接近 88% 硬件算力白白浪费）。"
    }
  ]
});
