window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/kernel-optimization-tools.md", {
  title: "五层 Kernel 优化工具选型手册：什么时候该停在哪一层？",
  enTitle: "Choosing the right kernel optimization tool",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 12,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "这是一篇典型的工程选型指南（How-to）：没有「全宇宙最好的工具」，只有「在当前算子形态、团队技能与跨卡诉求下最划算的一层」。用决策台 + 五层抽象阶梯查表来读最直接。",
  tldr: "Kernel 优化工具构成一条**从高抽象到硬核掌控的五层阶梯**：厂商库（cuBLAS/cuDNN）→ AI 编译器（TVM/XLA/torch.compile）→ Kernel DSL（Triton）→ 全栈跨后端（Mojo/MAX）→ 手写 CUDA/CUTLASS。**铁律是永远从最顶层往下试，只有顶层解决不了瓶颈才往下一层掉。**",
  crux: "**选型核心权衡**：每往阶梯下走一层，你拿到更多对 Tiling、显存和调度的控制权，但同步付出三倍以上的 GPU 专家门槛与更重的维护和硬件绑定债。",
  related: [
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" },
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 07 章 · 注意力的演化", href: "ch/07-attention.html" }
  ],
  glossary: [
    { en: "cuBLAS / cuBLASLt / cuDNN", zh: "NVIDIA 官方算子库", hint: "针对每代 GPU 精细调优的 GEMM、卷积与融合注意力库，标准算子首选天花板。" },
    { en: "AI Compiler (TVM / XLA)", zh: "AI 编译器", hint: "从 PyTorch/JAX 计算图出发，经 IR 自动做图融合、布局变换与代码生成。" },
    { en: "Auto-tuning", zh: "自动调优搜索", hint: "以 TVM 为代表，暴力或智能搜索成千上万种分块/调度方案，实测挑最快的，但编译耗时极长。" },
    { en: "Kernel DSL (Triton)", zh: "核函数领域语言", hint: "面向 Block/Tile 编程的 Python 风格内核语言，省去手管 threadIdx 与共享内存同步。" },
    { en: "MLIR", zh: "多级中间表示", hint: "模块化编译器基础设施，Mojo/MAX 与现代 AI 编译器借它把同一份代码降级到不同硬件。" },
    { en: "Vertical Integration", zh: "垂直全栈整合", hint: "Mojo + MAX 的思路：把语言、图编译器、Kernel 与推理运行时融为一体，打通跨层优化。" }
  ],
  heroViz: {
    type: "decision",
    title: "场景分诊台：按团队实力与算子形态锁定你的最佳工具层",
    sub: "选出最像你当前线上任务的场景，查看首选工具层、预期投入与「千万别踩的坑」。",
    choices: [
      {
        label: "① 标准模型线上部署",
        metrics: [
          { label: "推荐层级", value: "L1 · 厂商库 + 引擎", tone: "good" },
          { label: "代表工具", value: "cuBLASLt / cuDNN / FlashInfer", tone: "accent" },
          { label: "研发周期", value: "0 天（开箱即用）", tone: "good" }
        ],
        bars: [
          { label: "性能达成率（标准算子）", pct: 96, text: "95%+ 峰值", tone: "good" },
          { label: "工程与维护成本", pct: 8, text: "极低", tone: "good" }
        ],
        summary: "Llama、Qwen、Mistral 等标准 Transformer，核心热点是常规 GEMM + 常规 GQA/FlashAttention + 常规 RMSNorm。NVIDIA 团队已为 Ampere/Hopper/Blackwell 投入数年精细调优。",
        recommend: "直接通过 **vLLM / SGLang / TensorRT-LLM** 复用 **cuBLASLt / cuDNN / FlashAttention / FlashInfer**，把精力花在量化精度、批调度和显存容量规划上。",
        avoid: "自己从零手写通用矩阵乘（GEMM）——个人手写 CUDA 极难打赢 NVIDIA 官方团队按代微调的 cuBLASLt。"
      },
      {
        label: "② 零碎小算子链 / 整图提速",
        metrics: [
          { label: "推荐层级", value: "L2 · AI 编译器", tone: "accent" },
          { label: "代表工具", value: "torch.compile / XLA / TVM", tone: "accent" },
          { label: "研发周期", value: "几小时 ~ 几天", tone: "good" }
        ],
        bars: [
          { label: "逐元素融合收益", pct: 85, text: "省 50%+ HBM 搬运", tone: "good" },
          { label: "前沿新算法适应力", pct: 40, text: "滞后于手写", tone: "warn" }
        ],
        summary: "模型里有大量 `matmul + bias + activation`、前后处理或常规小算子串联，每个都单独启动 Kernel 写回 HBM，但算子本身都是框架内置原语。",
        recommend: "优先在 PyTorch 里开 **torch.compile（Inductor）**，JAX/TPU 生态走 **XLA/OpenXLA**，边缘端或固定模型可评估 **Apache TVM** 做整图融合与布局优化。",
        avoid: "指望 TVM 自动搜索在动态变长 GenAI 推理上快速出结果（搜索空间编译极慢），或指望编译器凭空「自动发明」FlashAttention 级算法。"
      },
      {
        label: "③ 自研新算子 / 融合点算子",
        metrics: [
          { label: "推荐层级", value: "L3 · Kernel DSL", tone: "c" },
          { label: "代表工具", value: "Triton（Python Tile DSL）", tone: "c" },
          { label: "研发周期", value: "几天 ~ 2 周", tone: "accent" }
        ],
        bars: [
          { label: "相对手写 CUDA 开发效率", pct: 90, text: "代码量少 3–5×", tone: "good" },
          { label: "性能达成率", pct: 86, text: "接近手写 CUDA 85–95%", tone: "good" }
        ],
        summary: "你的模型引入了厂商库尚未覆盖的新 Attention 变体、定制 RoPE+Quant 融合、特殊 MoE 路由或稀疏块计算，PyTorch Eager 太慢，但团队主要是 Python/算法背景。",
        recommend: "用 **Triton** 编写 Tile 级自定义 Kernel：保留 Python 研发体验，用 `tl.load` / `tl.store` 显式控制数据块搬运，无需手写 `threadIdx` 和共享内存 Bank 细节。",
        avoid: "以为写了 `@triton.jit` 就能自动跑满 GPU——Triton 不自动帮你选最佳 `BLOCK_SIZE` 和访存合并模式，仍需结合 Profiler 调块大小与 Occupancy。"
      },
      {
        label: "④ 异构多卡集群（NV + AMD）",
        metrics: [
          { label: "推荐层级", value: "L4 · 跨后端全栈", tone: "warn" },
          { label: "代表工具", value: "Mojo + MAX（基于 MLIR）", tone: "warn" },
          { label: "核心价值", value: "一套 Kernel 编译多端", tone: "good" }
        ],
        bars: [
          { label: "跨硬件源码复用度", pct: 92, text: "NV/AMD/Apple 同源", tone: "good" },
          { label: "生态成熟度对比 CUDA", pct: 65, text: "快速演进中", tone: "warn" }
        ],
        summary: "集群同时采购了 NVIDIA H100/B200 与 AMD MI300X（或想摆脱单一厂商锁定），维护两套 CUDA C++ 和 ROCm HIP 代码库的成本已经失控。",
        recommend: "评估 **Mojo + MAX**（或具备成熟 ROCm 后端的 Triton）：借 MLIR 在编译期按 `is_nvidia_gpu()` / `is_amd_gpu()` 自动映射到各家 Warp 同步与矩阵指令，避免重复造轮子。",
        avoid: "在高度绑定 NVIDIA 私有特性（如 Hopper TMA/WGMMA PTX 内联汇编）的 CUDA 代码上幻想「零成本一键迁往 AMD」。"
      },
      {
        label: "⑤ 榨干单代旗舰极限（前沿基建）",
        metrics: [
          { label: "推荐层级", value: "L5 · 手写底层 Kernel", tone: "bad" },
          { label: "代表工具", value: "CUDA C++ / CUTLASS / CuTe", tone: "bad" },
          { label: "研发周期", value: "数周 ~ 数月", tone: "bad" }
        ],
        bars: [
          { label: "硬件极限掌控力", pct: 100, text: "直触 PTX/TMA/TMEM", tone: "accent" },
          { label: "专家稀缺度与维护债", pct: 98, text: "极高（换代即重写）", tone: "bad" }
        ],
        summary: "你在打造基础推理引擎（如 FlashAttention-3/4、DeepGEMM、vLLM 核心库），单卡多榨出 15% 算力就能帮万卡集群省下数百万美元电费和租卡费。",
        recommend: "下探到 **CUDA C++ / CUTLASS / CuTe**，手动编排 Warp Specialization、异步双缓冲流水线、Shared Memory Swizzle 与寄存器级累加。",
        avoid: "小团队业务还在快速试错阶段就贸然手写原始 CUDA——下代 GPU 一发布或模型一改维度，维护成本会瞬间反噬业务迭代。"
      }
    ],
    caption: "点选上方 5 类典型工程场景，用 Diátaxis 决策视角快速锁定工具栈。"
  },
  sections: [
    {
      anchor: "A simple mental model for the tool stack",
      title: "一张图看懂五层「控制力阶梯」：往下走一步换来什么、付出什么？",
      badge: "全局框架 · 阶梯权衡",
      md: "原文一开头就给出了最值钱的心智模型：**把 Kernel 工具看作一条「控制力阶梯（Ladder of Control）」**。\n\n每沿着阶梯往底层下一级，必然同时触发三个物理规律般的后果：\n1. **掌控力上升**：对 Tiling 分块、SMEM 布局、异步流水和指令调度的控制越精细；\n2. **门槛与工时飙升**：对 GPU 硬件微架构专家与调优工时的依赖呈指数增长；\n3. **免费可移植性下降**：越贴近单代芯片特性，越难无缝搬到其他厂商甚至下一代 GPU（Mojo/MAX 正是试图打破这条权衡曲线的新路线）。",
      viz: {
        type: "svg",
        title: "Kernel 优化 5 层工具阶梯：底层掌控力 vs 工程门槛与跨硬件移植性",
        sub: "从左下角零门槛起步，仅在真实瓶颈逼迫下向右上方「下潜」；Mojo/MAX 尝试在保持高掌控的同时拉回跨卡可移植性。",
        svg: `<svg viewBox="0 0 640 285" role="img" aria-label="五层 Kernel 工具性能掌控力与开发成本对比图">
  <defs>
    <marker id="kt-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="253" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Axes -->
  <line x1="68" y1="234" x2="604" y2="234" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#kt-arr)"/>
  <line x1="68" y1="234" x2="68" y2="34" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#kt-arr)"/>
  <text x="336" y="258" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">开发成本、调试难度与 GPU 微架构专业门槛 →</text>
  <text x="32" y="138" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)" transform="rotate(-90 32 138)">底层掌控力与定制上限 →</text>

  <!-- Step 1: Vendor Libs -->
  <rect x="84" y="182" width="128" height="40" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="148" y="200" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">1. cuBLAS / cuDNN</text>
  <text x="148" y="215" text-anchor="middle" font-size="11" fill="var(--fig-muted)">标品最快 · NV 锁定</text>

  <!-- Step 2: AI Compilers -->
  <rect x="184" y="140" width="136" height="40" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="252" y="158" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">2. TVM / XLA / Compile</text>
  <text x="252" y="173" text-anchor="middle" font-size="11" fill="var(--fig-muted)">整图自动融合 · 跨端</text>

  <!-- Step 3: Triton DSL -->
  <rect x="304" y="98" width="132" height="40" rx="7" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="370" y="116" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">3. Triton (Tile DSL)</text>
  <text x="370" y="131" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Python 写块 · 主力甜点</text>

  <!-- Step 4: Mojo / MAX (Bridge) -->
  <rect x="356" y="46" width="144" height="42" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5" stroke-dasharray="5 3"/>
  <text x="428" y="64" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">4. Mojo / MAX 全栈</text>
  <text x="428" y="80" text-anchor="middle" font-size="11" fill="var(--fig-ink)">MLIR 跨 NV/AMD/Apple</text>

  <!-- Step 5: Raw CUDA -->
  <rect x="466" y="98" width="140" height="46" rx="7" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.6"/>
  <text x="536" y="117" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">5. CUDA / CUTLASS</text>
  <text x="536" y="134" text-anchor="middle" font-size="11" fill="var(--fig-muted)">物理极限 · 高债强绑定</text>

  <!-- Sweet spot bracket note -->
  <text x="536" y="168" text-anchor="middle" font-size="11" fill="var(--fig-bad)">FlashAttention-3/4</text>
  <text x="536" y="184" text-anchor="middle" font-size="11" fill="var(--fig-muted)">DeepGEMM 等基建级</text>
</svg>`,
        caption: "大多数业务团队的甜点区在 L1（厂商库）→ L2（编译器）→ L3（Triton）；只有基建级瓶颈或异构多卡诉求才需下探 L4/L5。"
      },
      readTip: "先看懂左侧第一小节最后的三条 bullet（control / expertise / portability），后面五大工具章节全是在展开这三者的不同组合。",
      pitfall: "把工具阶梯误解为「越底层越高级」——能用 L1 厂商库跑出 95% 硬件效率却非要下探 L5 写 CUDA，不是炫技而是工程决策失误。"
    },
    {
      anchor: "High-level CUDA libraries",
      title: "第一层 · 厂商算子库（cuBLAS / cuDNN）：免费白嫖数年代际调优",
      badge: "工具层 L1 · 默认起点",
      md: "NVIDIA 官方库（cuBLAS / cuBLASLt 管矩阵乘、cuDNN 管神经网络原语与融合注意力）是 PyTorch、TensorRT-LLM 的底层基石。\n\n- **为什么几乎必选**：GPU 每一代架构（Ampere → Hopper → Blackwell）的缓存层级、Tensor Core 指令和调度细节都在剧变，NVIDIA 官方团队会为新卡重写微架构级调优——调库等于免费继承这份红利。\n- **三大失效边界（何时必须离开这一层）**：\n  1. **只覆盖已知标准算子**：新论文发明的变体 Attention 或特殊量化布局不在目录里；\n  2. **跨库融合困难**：想把前一个算子的尾部和后一个 GEMM 头部融成一个 Kernel，黑盒库调用往往无能为力；\n  3. **强绑定 NVIDIA 生态**：换到 AMD MI300X 或 TPU 时无法直接复用。",
      readTip: "左侧这节着重强调了「跨代架构 retuning」的价值——这正是为什么很多团队自己维护的手写 GEMM 在换新卡后会输给新版 cuBLAS。",
      pitfall: "以为调用 cuBLAS 就永远满速：如果传入的矩阵维度不满足 8/16 对齐、或者张量不连续（non-contiguous）被迫拷贝，同样会掉出快路径。"
    },
    {
      anchor: "AI compilers",
      title: "第二层 · AI 编译器（TVM / XLA）：五步流水线与自动化的边界",
      badge: "工具层 L2 · 整图自动优化",
      md: "AI 编译器站在模型代码和硬件之间，核心动作是把 `matmul + bias + activation` 这种多步图自动融合并降级成目标硬件代码。原文清晰拆解了通用 5 步编译流水线：\n**导入模型（PyTorch/ONNX）→ 图级优化（剪枝/算子融合）→ 算子级调度优化 → 低级代码生成（LLVM/CUDA）→ 运行时执行**。\n\n| 编译器代表 | 杀手锏 | 实战硬伤 |\n|---|---|---|\n| **Apache TVM** | **Auto-tuning 自动搜索**数千种分块与调度实测挑优，跨硬件灵活 | ① 难吃满 Tensor Core 极限 ② 厂商分叉导致生态碎片化 ③ **动态 GenAI 新算子难跟上** ④ 自动调优编译极慢 |\n| **XLA / OpenXLA** | 与 **JAX / TensorFlow / TPU** 深度咬合，看全图激进融合重排 | ① 高层抽象限制了对显存和低精度的细粒度控制 ② **在 NVIDIA GPU 上峰值性能仍常靠回退调 CUDA 库** |\n\n> 关键转折（原文精华）：编译器试图隐藏硬件细节，但前沿 GenAI 偏偏要求**精细操控片上显存与自定义数学融合**——这就是为什么我们需要位于中间的 **Kernel DSL**！",
      readTip: "左侧对 Internal XLA（Google 内部 TPU 栈）与 OpenXLA（开源多端栈，共享 StableHLO）做了重要区分，阅读社区基准测试时别混为一谈。",
      pitfall: "动态 Shape（LLM 推理中每个请求序列长度与 Batch Size 时刻变化）是传统静态图编译器的天敌，稍不注意就会触发反复重编译（Recompilation Storm）导致 P99 延迟毛刺。"
    },
    {
      anchor: "Triton and Python kernel DSLs",
      title: "第三层 · Triton：为什么「面向 Tile 编程」成了研究与实战甜点？",
      badge: "工具层 L3 · Tile 级 DSL",
      md: "看一眼左侧仅 7 行的 Triton 向量加法代码，抓出它与 CUDA 最本质的编程心智差异：\n\n- **CUDA 视角**：你是**一个微观线程**，必须自己算 `threadIdx.x`、自己管 32 线程 Warp 协作、自己配 Shared Memory 和同步栅栏；\n- **Triton 视角**：你是**一整块数据瓦片（Block/Tile）的指挥官**——用 `pid = tl.program_id(0)` 定位块号，用 `tl.arange(0, BLOCK_SIZE)` 一次抓起一整片偏移，`tl.load` / `tl.store` 显式控制块级读写，编译器自动帮你操心线程分配、合并访存与部分共享内存细节！\n\n**何时用 Triton**：自定义 Attention 变体、融合逐元素/归约算子（RMSNorm/CrossEntropy/RoPE）、快速科研验证。\n**三大现实局限**：调试依然不轻松；性能调优（如块大小、num_warps、num_stages）不是全自动的；非 NVIDIA 后端成熟度参差不齐。",
      readTip: "细读左侧 `@triton.jit` 示例下面的三条总结，体会「lowers the barrier without pretending the problem has become easy」——你依然需要懂 GPU 访存与分块直觉！",
      pitfall: "Triton 代码写起来像 NumPy，导致新手容易忘记加 `mask = offsets < n` 越界保护，或者在循环里写出无法合并的跨步 `tl.load`，性能瞬间腰斩。"
    },
    {
      anchor: "Custom kernels",
      title: "第五层 · 手写定制 CUDA Kernel：突破诞生地与高昂维护债",
      badge: "工具层 L5 · 前沿极限",
      md: "当模型抛出全新算法、库没支持、编译器融不动、Triton 又摸不到最前沿硬件指令（如 Blackwell TMEM / 2-CTA MMA / 极限双缓冲）时，手写底层 Kernel 成为唯一出路——**FlashAttention 正是这样诞生的**。\n\n但原文冷静指出了它**无法规模化**的三大死穴：\n1. **极高研发与人才门槛**：必须同时精通 Warp、Occupancy、Bank Conflict、Tensor Core 寄存器碎片布局；\n2. **极难维护**：换一代 GPU 或改个张量布局，硬编码的 Tile 尺寸和内联指令可能瞬间失效甚至掉速；\n3. **重度硬件锁定**：CUDA 只能跑 NVIDIA，迁往 AMD 或自研芯片等于重写。",
      readTip: "把这一节当成写自定义 CUDA 前的「成本预算清单」：不仅要算写出来的工时，更要算未来两年换卡升级时的维护账。",
      pitfall: "盲目把旧架构（如 A100）网上抄来的 CUDA Kernel 直接用到 H100/B200 上，往往还不如框架自带的新版 Triton 或 cuDNN 快。"
    },
    {
      anchor: "Mojo and MAX: a full-stack approach",
      title: "第四层 · Mojo 与 MAX：用 MLIR 垂直整合打破「性能 vs 跨卡」魔咒",
      badge: "工具层 L4 · 全栈新路径",
      md: "Modular（也是本手册作者团队）给出的破局思路是**不再把语言、图编译器、Kernel 和运行时割裂拼接**，而是用 **Mojo + MAX** 垂直打通：\n\n- **Mojo 语言（基于 MLIR）**：类 Python 语法，却能渐进下探到底层 GPU 编程；最亮眼之处看左侧 `syncwarp()` 代码示例——靠编译期分支 `comptime if is_nvidia_gpu()` / `is_amd_gpu()` / `is_apple_gpu()`，**同一份 Kernel 源码直接降级为各家原生 Warp/Wavefront/SIMDGroup 指令**！\n- **MAX 推理栈**：在 Mojo 之上统管模型定义、MLIR 图编译与 Kernel 执行，尝试消除 PyTorch + vLLM + 手写 CUDA 多层拼接的割裂感。",
      readTip: "精读左侧 `syncwarp` 的 Mojo 代码块：它具象展示了 MLIR 如何解决「写一份内核、编译到 NVIDIA/AMD/Apple 不同硬件同步指令」的跨端难题。",
      pitfall: "注意视角平衡：本手册由 Modular 编写，因此对 Mojo/MAX 篇幅较厚。实际做生产选型时，除了欣赏架构理念，还要务实评估你们现有模型支持列表、团队学习曲线以及与 vLLM/SGLang 庞大社区生态的兼容成本。"
    },
    {
      anchor: "How should you choose among these tools",
      title: "四问决策清单：上线前 60 秒拍板该用哪一层",
      badge: "决策查表 · 行动菜谱",
      md: "合上细节前，用原文结尾的**四个核心发问**快速拍板：\n\n| 诊断问题 | 回答 A → 停留上层 | 回答 B → 向下探一层 |\n|---|---|---|\n| 1. 算子是标准还是全新？ | 标准 GEMM/Attention → **cuBLAS / cuDNN / 引擎** | 全新变体/特殊融合 → **Triton / Mojo / CUDA** |\n| 2. 要单卡极限还是多端可移植？ | 异构多卡（NV+AMD） → **编译器 / Triton / Mojo** | 单代旗舰榨干 100% → **CUDA / CUTLASS / CuTe** |\n| 3. 团队擅长什么？ | 算法/Python 背景 → **库 → torch.compile → Triton** | 专职 GPU/编译器团队 → **CUDA / MLIR / Mojo** |\n| 4. 业务定位是什么？ | 通用 AI 应用/推理服务 → **尽量别手写 Kernel** | 前沿基础模型/推理引擎 → **在核心 1% 热点深挖** |",
      readTip: "结合左侧 `FAQs` 里的三道快问快答（尤其是 Triton 与 TVM/XLA 的本质差异：前者是你手写内核逻辑、后者是图级自动降级），彻底理清这五层工具的边界。",
      pitfall: "最常被混为一谈的是「Triton vs AI 编译器（TVM/XLA）」：请牢记 Triton 是 **Kernel Authoring Model（内核编写工具）**，它让你自己控制块加载和算法逻辑；而 TVM/XLA 是 **Graph Compiler（整图编译器）**，负责跨算子自动重写与代码生成（事实上 `torch.compile` 的 Inductor 后端会自动把图编译生成 Triton 代码！）。"
    }
  ],
  checks: [
    {
      q: "同样都在做算子加速，Triton 和 TVM / XLA 的本质区别是什么？它们是互斥的吗？",
      a: "TVM/XLA 是**图级 AI 编译器**，输入高层计算图，自动做融合、重排与代码生成；Triton 是**面向 Tile 的 Kernel DSL**，开发者仍需亲自编写 Kernel 算法并显式控制 `tl.load`/`tl.store`。两者并不互斥——例如 PyTorch 的 `torch.compile` (Inductor) 就扮演图编译器角色，把计算图融合后自动生成 Triton Kernel！"
    },
    {
      q: "为什么连 Google 的 XLA 在 NVIDIA GPU 上跑旗舰大模型时，很多核心矩阵乘最终还是去调 cuBLAS 而不是纯靠编译器自己生成代码？",
      a: "因为现代 GPU 的 Tensor Core 指令、共享内存 Bank 避让与异步流水线极其复杂，NVIDIA 官方团队针对每代微架构手工精调的 cuBLAS/cuDNN 极难被通用编译器自动搜索超越；因此编译器通常把常规重计算下发给厂商库，自己专注做图级融合与非标小算子代码生成。"
    },
    {
      q: "假如你们团队刚微调了一个带自定义门控机制的新模型，在 PyTorch 里跑得偏慢，你会按什么顺序推进优化？",
      a: "先 Profiler 确认耗时瓶颈在自定义门控而非 GEMM/调度；第 1 步尝试 `torch.compile` 看能否自动融合逐元素链；第 2 步若编译融合不理想，用 **Triton** 花几天写一个融合 Tile Kernel（保留标准 GEMM 继续走 cuBLAS）；只有在确认核心瓶颈仍距离屋顶线很远且业务规模足以覆盖维护成本时，才考虑下探 CUDA/CUTLASS。"
    }
  ]
});
