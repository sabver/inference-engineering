window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/index.mdx", {
  title: "GPU Kernel 优化总览：从硬件直觉到算子实战的四层路线图",
  enTitle: "Kernel optimization",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "这是一篇目录索引页（Reference），不需要硬啃概念，而要快速建立「全章四层知识地图」和「按角色选读路线」——先搞清每篇解决什么痛点，再精准跳进去。",
  tldr: "系统层（批处理、路由、KV 缓存）决定请求怎么排队，而 **Kernel 层决定单次 GPU 算子跑多快、显存搬运省多少**——它是整套推理栈的物理性能天花板。",
  crux: "90% 的团队不需要手写 CUDA，但只要你想看懂为什么换了新架构掉速、为什么 FlashAttention 能提速 2–4 倍、或者什么时候该上 Triton，就必须打通这一章的四层拼图。",
  related: [
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" },
    { label: "第 07 章 · 注意力的演化", href: "ch/07-attention.html" },
    { label: "第 02 章 · 算术强度与屋顶线", href: "ch/02-roofline.html" }
  ],
  glossary: [
    { en: "GPU Kernel", zh: "GPU 核函数", hint: "在成千上万个 GPU 线程上并行执行的最小计算程序，如一次矩阵乘或 RMSNorm。" },
    { en: "Operator / Kernel Fusion", zh: "算子融合", hint: "把多个连续小算子合并成一个 Kernel，让中间结果留在片上高速存储，少跑几趟 HBM。" },
    { en: "On-chip Resources", zh: "片上资源", hint: "紧贴计算单元的寄存器（Register）、共享内存（SMEM）和 L1/L2 缓存，容量极小但带宽极高。" },
    { en: "Memory Bandwidth", zh: "显存带宽", hint: "数据在 HBM 主显存与计算单元之间搬运的速率（如 H100 为 3.35 TB/s），常是解码阶段瓶颈。" },
    { en: "Hardware Utilization", zh: "硬件利用率", hint: "SM 与 Tensor Core 实际在做有效算术计算的时间占比，而非干等数据或空转。" }
  ],
  heroViz: {
    type: "svg",
    title: "Kernel 优化全章四层学习地图（自底向上打通）",
    sub: "把左侧目录里的 8 篇正文章节折叠为 4 个递进层次：先懂硬件约束，再懂融合原理，再看王者案例 FlashAttention，最后拿工具栈落地。",
    svg: `<svg viewBox="0 0 640 310" role="img" aria-label="Kernel 优化四层学习地图">
  <defs>
    <marker id="ki-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="278" rx="12" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="320" y="40" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">Kernel Optimization 四层递进知识地图</text>

  <!-- Layer 4 Top -->
  <rect x="40" y="56" width="560" height="46" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="58" y="76" font-size="12" font-weight="600" fill="var(--fig-a)">L4 · 工程工具栈选型（How-to）</text>
  <text x="58" y="94" font-size="11" fill="var(--fig-ink)">cuBLAS/cuDNN → AI 编译器 (TVM/XLA) → Triton DSL → Mojo/MAX → 手写 CUDA</text>
  <text x="584" y="83" text-anchor="end" font-size="11" fill="var(--fig-muted)">tools.md</text>

  <!-- Layer 3 -->
  <rect x="40" y="114" width="560" height="46" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="58" y="134" font-size="12" font-weight="600" fill="var(--fig-good)">L3 · 标杆范式精解：FlashAttention（1→2→3→4）</text>
  <text x="58" y="152" font-size="11" fill="var(--fig-ink)">IO 感知分块 Tiling + Online Softmax + 算子融合，消灭 N×N 矩阵 HBM 读写</text>
  <text x="584" y="141" text-anchor="end" font-size="11" fill="var(--fig-muted)">flashattention.md</text>

  <!-- Layer 2 -->
  <rect x="40" y="172" width="560" height="46" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="58" y="192" font-size="12" font-weight="600" fill="var(--fig-warn)">L2 · 为什么需要 Kernel 优化 &amp; 算子融合心智模型</text>
  <text x="58" y="210" font-size="11" fill="var(--fig-ink)">区分系统层 vs Kernel 层天花板；理解「少跑冰箱（HBM）、留在台面（SRAM）」</text>
  <text x="584" y="199" text-anchor="end" font-size="11" fill="var(--fig-muted)">for-llm-inference.md</text>

  <!-- Layer 1 Bottom -->
  <rect x="40" y="230" width="560" height="50" rx="8" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="58" y="250" font-size="12" font-weight="600" fill="var(--fig-c)">L1 · GPU 硬件地基（4 篇精讲）</text>
  <text x="58" y="268" font-size="11" fill="var(--fig-ink)">线程/Warp/Block · SM 调度与 Occupancy · 四级存储与合并访存 · Tensor Core 瓦片</text>
  <text x="584" y="259" text-anchor="end" font-size="11" fill="var(--fig-muted)">gpu-arch/</text>

  <!-- Upward Arrows -->
  <line x1="28" y1="260" x2="28" y2="74" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ki-arr)"/>
</svg>`,
    caption: "建议从底层 L1 建立硬件物理直觉，再依次往上读 L2 融合逻辑、L3 FlashAttention 与 L4 工具选型；如果赶时间做技术选型，也可先看 L2 + L4。"
  },
  sections: [
    {
      anchor: "Kernel optimization",
      title: "一句话抓核心：Kernel 优化到底在优化哪三个物理量？",
      badge: "Diátaxis · 导航锚点",
      md: "左侧原文只有短短一段，却精准点出了 GPU Kernel 优化的**三大物理抓手**：\n\n1. **Compute（算力喂饱）**：别让 Tensor Core 和 CUDA Core 空转（避免分支分化、小矩阵不对齐、Warp 饥饿）。\n2. **Memory Bandwidth（少搬数据）**：HBM 带宽比片上算力稀缺得多；能把 3 个算子融成 1 个 Kernel、让中间结果待在寄存器/SMEM 里，就绝不写回 HBM。\n3. **On-chip Resources（片上资源平衡）**：寄存器和共享内存总量固定，用太狠会压低 SM 驻留的 Warp 数（Occupancy），用太少又会频繁掉回 HBM——写 Kernel 本质上是在**片上复用与并发隐藏延迟之间走钢丝**。\n\n| 章节文档 | Diátaxis 体裁 | 核心解答的问题 | 建议阅读时机 |\n|---|---|---|---|\n| `kernel-optimization-for-llm-inference.md` | Explanation | Kernel 优化和批处理/KV 缓存边界在哪？为什么融合这么有效？ | **首读**：先立边界 |\n| `gpu-architecture-fundamentals/` (4 篇) | Reference + Explanation | Warp、SM、HBM/SRAM、Tensor Core 各自怎么限制速度？ | **必修地基**：看懂一切调优建议 |\n| `flashattention.md` | Explanation | 标准 Attention 为何慢？FA1→FA4 如何靠分块 + Online Softmax 破局？ | **高潮实战**：看顶级 Kernel 长什么样 |\n| `kernel-optimization-tools.md` | How-to | 什么时候用 cuBLAS/torch.compile，什么时候写 Triton/CUDA/Mojo？ | **落地决策**：选型前查表 |",
      readTip: "左侧页面本身是 Docusaurus 的章节导览页（DocCardList 列出全部子文档），看清这三句话的关键词后即可直接点击对应子文档开读。",
      pitfall: "很多工程师一听到「性能优化」就冲去写自定义 CUDA，结果线上真正的瓶颈其实是连续批处理没开、Prefix Cache 命中率低或 CPU 调度卡顿。记住：先做系统级 Profiling，确认时间真的耗在 GPU Kernel 内部再往下钻。"
    },
    {
      anchor: "",
      title: "按你的工程角色选一条最短阅读路线",
      badge: "Diátaxis · 分诊决策台",
      md: "不同岗位的读者不需要用同一种顺序通读 8 篇文档。点选下面最贴合你当下目标的场景，获取最小必要阅读路径：",
      viz: {
        type: "decision",
        title: "你是哪类读者？点选匹配你的 Kernel 章节最短路径",
        sub: "根据你当前要解决的问题，选出最划算的阅读组合与「先别踩的坑」。",
        choices: [
          {
            label: "推理服务 / 平台工程师",
            metrics: [
              { label: "必读篇数", value: "3 篇", tone: "good" },
              { label: "核心产出", value: "读懂引擎选型与瓶颈定位", tone: "accent" },
              { label: "手写 CUDA 需求", value: "极低", tone: "good" }
            ],
            summary: "你主要用 vLLM / SGLang / TensorRT-LLM 部署模型，关注吞吐、延迟和成本。重点是看懂**哪些瓶颈调参数能救、哪些已经撞到 Kernel 天花板**。",
            recommend: "先读 **Kernel optimization for LLM inference** 分清系统层与 Kernel 层，再读 **FlashAttention** 看懂长上下文和 FA2/FA3/FA4 差异，最后扫一遍 **GPU memory** 理解 Decode 为什么吃 HBM 带宽。",
            avoid: "不要在还没配好 Continuous Batching、PagedAttention 和合适量化之前，就花几周尝试手改 CUDA Kernel。"
          },
          {
            label: "算法研究员 / 新架构适配",
            metrics: [
              { label: "必读篇数", value: "5 篇", tone: "accent" },
              { label: "核心产出", value: "用 Triton 快速验证新算子", tone: "good" },
              { label: "首选武器", value: "Triton / torch.compile", tone: "accent" }
            ],
            summary: "你设计了新的 Attention 变体、门控激活或状态空间算子，标准 PyTorch Eager 跑得慢如蜗牛，厂商库（cuBLAS/cuDNN）还没覆盖。",
            recommend: "先读 **Kernel optimization tools** 锁定 Triton / AI 编译器定位，精读 **FlashAttention** 学 Tiling + Online Softmax 套路，补齐 **GPU memory**（合并访存与 SMEM）和 **Tensor Cores**（维度 8/16 对齐）。",
            avoid: "研究原型阶段直接上手写 raw CUDA C++ 或 PTX——迭代周期会拉长 5–10 倍，且换代 GPU 后很难维护。"
          },
          {
            label: "性能工程师 / Kernel 开发者",
            metrics: [
              { label: "必读篇数", value: "全部 8 篇", tone: "warn" },
              { label: "核心产出", value: "建立完整硬件-代码映射", tone: "good" },
              { label: "核心工具", value: "Nsight Compute + Triton/CUDA/Mojo", tone: "c" }
            ],
            summary: "你需要看懂 Nsight Compute 里的 Stall Reasons、Occupancy、Sector Efficiency 和 Tensor Core Pipe 利用率，把关键算子推向屋顶线。",
            recommend: "按 L1→L2→L3→L4 顺序完整精读 **gpu-architecture-fundamentals 全部 4 篇**，动手玩透每篇的 Occupancy、Coalescing 和 Tensor Core 对齐试算器，再带着指标拆解 **FlashAttention 1→4** 的硬件代际演进。",
            avoid: "不要盲目迷信「把 Occupancy 拉到 100% 就最快」或「套用固定 blockDim=256」——一切以实测屋顶线与 Nsight 剖析为准。"
          },
          {
            label: "多卡异构 / 硬件选型负责人",
            metrics: [
              { label: "必读篇数", value: "4 篇", tone: "accent" },
              { label: "核心产出", value: "评估 CUDA 锁定与迁移成本", tone: "warn" },
              { label: "关注重点", value: "跨厂商可移植性", tone: "c" }
            ],
            summary: "你在评估 NVIDIA (A100/H100/B200) 与 AMD MI 系列混部，关心为什么换卡后推理速度不按纸面 TFLOPS 线性缩放。",
            recommend: "重点看 **Kernel optimization for LLM inference**（硬件锁定小节）、**Kernel optimization tools**（CUDA vs Triton vs Mojo/MAX 对比）以及 **GPU memory** 与 **Tensor Cores** 的架构差异。",
            avoid: "只对比 GPU 宣传页的峰值 FP8 TFLOPS，忽视软件栈 Kernel 成熟度与 HBM 带宽对 Decode 的真实约束。"
          }
        ],
        caption: "点击上方角色标签，快速定位你最值得优先精读的子文档。"
      },
      readTip: "如果左侧目录让你眼花缭乱，把本决策台当成书签：每读完一篇就回头对照四层地图，确认新知识挂在哪一层。",
      pitfall: "把硬件细节当成死记硬背的八股文（比如硬背 H100 有 132 个 SM）没有意义；真正值钱的是因果链——「因为 HBM 延迟 ~400 周期，所以需要多 Warp 轮转和算子融合」。"
    }
  ],
  checks: [
    {
      q: "如果线上 LLM 服务的 TTFT 和 TPOT 都偏慢，怎么判断该往「系统层（Inference Optimization）」找问题，还是往「Kernel 层（Kernel Optimization）」找问题？",
      a: "先看排队时间与批大小（System 层）：如果请求大量在队列里等待、Batch 经常只有 1–2 个或 KV Cache 频繁换出，先调 Continuous Batching / Prefix Cache / 路由；如果单次 GPU Forward 执行本身就很慢（Nsight 显示大量碎小 Kernel、HBM 带宽没打满或算子未融合、新架构回退到 PyTorch 慢路径），问题才在 Kernel 层。"
    },
    {
      q: "为什么整章把 GPU 架构基础（Threads/SM/Memory/Tensor Cores）放在 FlashAttention 和工具选型旁边？",
      a: "因为无论是算子融合、FlashAttention 的 SRAM 分块，还是 Triton 里调 `BLOCK_SIZE`，本质都是在迎合 GPU 的物理约束（32 线程 Warp、SM 寄存器/SMEM 容量、32 字节访存 Sector、Tensor Core 瓦片对齐）。不懂底层硬件，优化建议就只剩死记硬背。"
    }
  ]
});
