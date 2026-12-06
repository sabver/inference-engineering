window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/kernel-optimization-for-llm-inference.md", {
  title: "为什么理论算力够用却跑得慢？Kernel 融合与优化边界破案",
  enTitle: "Kernel optimization for LLM inference",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 10,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题 + 试错破案",
  modelShort: "OSTEP 破案",
  modelWhy: "这篇表面在科普「什么是 Kernel 优化」，本质是在回答一个经典工程谜题：GPU 算力明明高达上千 TFLOPS，为什么按步骤执行几个简单算子却慢上好几倍？用 OSTEP 的「难题→撞墙→破案→边界」思路读最透彻。",
  tldr: "单个 Token 生成背后要触发几十上百个 GPU Kernel；逐个启动不仅带来 Launch 开销，更致命的是**每步都把中间张量写回慢速 HBM 再读出**。算子融合把中间结果锁在片上高速区，但大多数团队应先榨干推理框架，只在撞上新架构或底层天花板时才碰 Kernel。",
  crux: "**The Crux（核心难题）**：H100 算一次加法只要零点几纳秒，可从 HBM 搬一次数却要等几百个时钟周期——如果每个小算子各自启动、各自读写显存，GPU 90% 的时间都在「空等搬砖」，理论 FLOPs 根本派不上用场！",
  related: [
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" },
    { label: "第 02 章 · 算术强度与屋顶线", href: "ch/02-roofline.html" },
    { label: "第 09 章 · 批处理与调度", href: "ch/09-batching.html" }
  ],
  glossary: [
    { en: "GPU Kernel", zh: "GPU 核函数", hint: "一次提交到 GPU 上由海量线程并行执行的计算函数，是推理的内层循环（inner loop）。" },
    { en: "Kernel Fusion", zh: "算子融合", hint: "将多个连续算子合并为单一 Kernel，避免中间结果写回 HBM，同时消减多次启动开销。" },
    { en: "Kernel Launch Overhead", zh: "核函数启动开销", hint: "CPU 向 GPU 排队并下发一个 Kernel 的固定微秒级开销，小算子连发时会把 GPU 切碎。" },
    { en: "Kernel DSL", zh: "核函数领域语言", hint: "如 Triton：以数据块（Tile）而非单线程视角写 Kernel，在易用性与底层掌控间取中。" },
    { en: "Compiler-driven Opt", zh: "编译器驱动优化", hint: "如 TVM / XLA：从高层计算图自动做融合、重排与代码生成，门槛低但对新架构常滞后。" },
    { en: "Hardware Lock-in", zh: "硬件生态锁定", hint: "手写 CUDA Kernel 只能跑在 NVIDIA GPU 上，迁移到 AMD 或其他加速器几乎需重写。" }
  ],
  heroViz: {
    type: "stepper",
    title: "OSTEP 破案推演：RMSNorm + SiLU × Gate 为何融合后快 3 倍？",
    sub: "以典型 LLM FFN 片段（Batch=64, Hidden=4096, BF16，单张量仅 0.5 MB）为例，拆解「冰箱 HBM ↔ 操作台 SRAM/寄存器」的真实搬运账本。",
    steps: [
      {
        label: "① 案发现场：逐算子朴素执行",
        svg: `<svg viewBox="0 0 640 215" role="img" aria-label="未融合的三个独立 Kernel 反复往返 HBM">
  <defs>
    <marker id="kf-a1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="183" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <!-- HBM Bar -->
  <rect x="34" y="142" width="572" height="40" rx="7" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <text x="320" y="166" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">HBM 全局显存（冰箱：慢、带宽 3.35 TB/s、延迟 ~400 周期）</text>

  <!-- 3 separate kernels -->
  <rect x="44" y="34" width="156" height="52" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="122" y="56" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Kernel 1: RMSNorm</text>
  <text x="122" y="74" text-anchor="middle" font-size="11" fill="var(--fig-muted)">读 X,W → 写 Y₁</text>

  <rect x="242" y="34" width="156" height="52" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="320" y="56" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Kernel 2: SiLU</text>
  <text x="320" y="74" text-anchor="middle" font-size="11" fill="var(--fig-muted)">读 Y₁ → 写 Y₂</text>

  <rect x="440" y="34" width="156" height="52" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="518" y="56" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Kernel 3: Mul Gate</text>
  <text x="518" y="74" text-anchor="middle" font-size="11" fill="var(--fig-muted)">读 Y₂,G → 写 Out</text>

  <!-- Round trips -->
  <line x1="90" y1="140" x2="90" y2="90" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#kf-a1)"/>
  <line x1="154" y1="88" x2="154" y2="138" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#kf-a1)"/>
  <line x1="288" y1="140" x2="288" y2="90" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#kf-a1)"/>
  <line x1="352" y1="88" x2="352" y2="138" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#kf-a1)"/>
  <line x1="486" y1="140" x2="486" y2="90" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#kf-a1)"/>
  <line x1="550" y1="88" x2="550" y2="138" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#kf-a1)"/>
  <text x="220" y="118" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Y₁ 写回又重读!</text>
  <text x="418" y="118" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Y₂ 写回又重读!</text>
</svg>`,
        metrics: [
          { label: "Kernel 启动次数", value: "3 次", tone: "bad" },
          { label: "HBM 张量读写总趟数", value: "7 趟（~3.5 MB）", tone: "bad" },
          { label: "算术计算占比", value: "< 8%", tone: "bad" }
        ],
        bars: [
          { label: "HBM 数据搬运 + Launch 耗时", pct: 92, text: "92% 空等搬砖", tone: "bad" },
          { label: "实际浮点算术耗时", pct: 8, text: "8% 有效计算", tone: "accent" }
        ],
        note: "原文用「做三明治」比喻这一幕：烤完面包塞回冰箱（HBM），下一秒再跑去冰箱拿出来加火腿，再塞回冰箱……对于 $64\\times 4096$ BF16（每张量 $0.5\\text{ MB}$），3 个独立 Kernel 共发生 **3 次启动 + 7 次整张量级别的 HBM 读写**（$X\\to Y_1\\to Y_1\\to Y_2\\to Y_2,G\\to \\text{Out}$），几乎全在等显存。"
      },
      {
        label: "② 隐藏刺客：Launch 开销 + 零散碎算子",
        svg: `<svg viewBox="0 0 640 195" role="img" aria-label="CPU 启动开销与 GPU 流水线空洞">
  <rect x="16" y="16" width="608" height="163" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="42" font-size="12" font-weight="600" fill="var(--fig-ink)">GPU 执行时间线（小 Batch Decode 场景：单个 Kernel 仅跑 2–4 μs）</text>

  <!-- Timeline -->
  <rect x="34" y="64" width="52" height="36" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="60" y="86" text-anchor="middle" font-size="11" fill="var(--fig-warn)">Launch</text>
  <rect x="90" y="64" width="94" height="36" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="137" y="86" text-anchor="middle" font-size="11" fill="var(--fig-a)">RMSNorm</text>

  <rect x="190" y="64" width="52" height="36" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="216" y="86" text-anchor="middle" font-size="11" fill="var(--fig-warn)">Launch</text>
  <rect x="246" y="64" width="76" height="36" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="284" y="86" text-anchor="middle" font-size="11" fill="var(--fig-a)">SiLU</text>

  <rect x="328" y="64" width="52" height="36" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="354" y="86" text-anchor="middle" font-size="11" fill="var(--fig-warn)">Launch</text>
  <rect x="384" y="64" width="84" height="36" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="426" y="86" text-anchor="middle" font-size="11" fill="var(--fig-a)">Mul Gate</text>

  <rect x="476" y="64" width="128" height="36" rx="5" fill="var(--surface)" stroke="var(--fig-line)" stroke-dasharray="4 3"/>
  <text x="540" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">GPU Bubble 空洞</text>

  <text x="34" y="132" font-size="11" fill="var(--fig-ink)">• 每次独立 Kernel Launch 在 CPU/驱动侧耗费 ~3–10 μs；若单层 80 个小算子，光排队就能吃掉几百微秒。</text>
  <text x="34" y="154" font-size="11" fill="var(--fig-bad)">• 双重暴击：Launch 空洞 + 中间结果反复落盘 HBM → 吞吐远低于硬件上限。</text>
</svg>`,
        metrics: [
          { label: "单次 Launch 固定开销", value: "~3–10 μs", tone: "warn" },
          { label: "32 层累计碎算子", value: "数百次调度", tone: "bad" },
          { label: "单算子屋顶线状态", value: "极度访存受限", tone: "bad" }
        ],
        bars: [
          { label: "有效计算算术强度", pct: 6, text: "< 2 FLOPs/B", tone: "bad" },
          { label: "H100 屋顶线拐点需求", pct: 100, text: "~295 FLOPs/B (BF16)", tone: "accent" }
        ],
        note: "除了显存搬运，小 Batch Decode 时单个逐元素算子本身执行极短，CPU 下发 Kernel 的 Launch 开销甚至和算子本身一样长，把 GPU 流水线切成一片片「气泡（Bubble）」。"
      },
      {
        label: "③ 破案解法：算子融合（Kernel Fusion）",
        svg: `<svg viewBox="0 0 640 215" role="img" aria-label="融合后的单一 Kernel 将中间结果保留在寄存器和共享内存">
  <defs>
    <marker id="kf-a2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
    <marker id="kf-a3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="183" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Fused Kernel Box -->
  <rect x="44" y="28" width="552" height="82" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>
  <text x="320" y="48" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">1 个融合 Kernel（片上操作台：寄存器 ~1 周期 / SMEM ~20 周期）</text>

  <rect x="66" y="58" width="136" height="38" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="134" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">1. RMSNorm</text>

  <line x1="204" y1="77" x2="246" y2="77" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#kf-a3)"/>
  <text x="225" y="70" text-anchor="middle" font-size="11" fill="var(--fig-a)">Reg</text>

  <rect x="252" y="58" width="136" height="38" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="320" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">2. SiLU</text>

  <line x1="390" y1="77" x2="432" y2="77" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#kf-a3)"/>
  <text x="411" y="70" text-anchor="middle" font-size="11" fill="var(--fig-a)">Reg</text>

  <rect x="438" y="58" width="136" height="38" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="506" y="81" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">3. Mul Gate</text>

  <!-- HBM Bar -->
  <rect x="44" y="146" width="552" height="38" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
  <text x="320" y="169" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">HBM 全局显存（仅读 1 次输入 X, W, G → 仅写 1 次最终 Out！）</text>

  <line x1="134" y1="144" x2="134" y2="114" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#kf-a2)"/>
  <text x="176" y="133" font-size="11" font-weight="600" fill="var(--fig-good)">读入 X, W, G</text>
  <line x1="506" y1="112" x2="506" y2="142" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#kf-a2)"/>
  <text x="454" y="133" font-size="11" font-weight="600" fill="var(--fig-good)">只写 Out</text>
</svg>`,
        metrics: [
          { label: "Kernel 启动次数", value: "3 → 1 次", tone: "good" },
          { label: "HBM 读写总字节", value: "3.5 MB → 1.5 MB (-57%)", tone: "good" },
          { label: "端到端算子延迟", value: "典型提速 2–3×", tone: "good" }
        ],
        bars: [
          { label: "未融合 HBM 搬运量", pct: 100, text: "7 趟（3.5 MB）", tone: "bad" },
          { label: "融合后 HBM 搬运量", pct: 43, text: "3 趟（1.5 MB）", tone: "good" }
        ],
        note: "把三步融进同一个 Kernel 后，中间产物 $Y_1, Y_2$ 从未离开芯片上的寄存器/SRAM：**HBM 流量砍掉一半以上，Kernel Launch 减少 2/3**，算术强度直接翻倍。这正是左侧原文末尾 `<KernelFusionVisualizer />` 想让你一眼记住的直觉！"
      }
    ],
    caption: "点击步骤标签，体会「少跑冰箱（HBM）、把中间菜留在台面（寄存器/SMEM）」的融合威力。"
  },
  sections: [
    {
      anchor: "What is kernel optimization?",
      title: "破案基线：什么是 Kernel？手写与编译器两条路怎么分？",
      badge: "破案第 1 步 · 锁定对象",
      md: "每当你看到 LLM 吐出一个 Token，底层 GPU 实际是在按序执行一长串高度并行的 **Kernel**（矩阵乘 GEMM、Attention、RMSNorm、RoPE、SiLU 激活……）。它们就像推理引擎的**最内层循环（inner loop）**，吃掉了绝大部分真实的算力与显存时间。\n\nKernel 优化紧盯三个硬目标：\n- **压低单次算子延迟**（少等显存、少发碎 Kernel）\n- **拉高硬件利用率**（让 Tensor Core 与内存带宽贴近硬件峰值）\n- **砍掉多余数据搬运**（片上能复用的绝不写回 HBM）\n\n原文把实现路径切成了清晰的「两条路」：\n\n| 维度 | 手写 Kernel（CUDA / Triton） | 编译器驱动（TVM / XLA / torch.compile） |\n|---|---|---|\n| 你写什么 | **How**：自己定分块 Tile、访存布局与融合边界 | **What**：只描述计算图，编译器自动融和调度 |\n| 性能上限 | 最高（FlashAttention 等突破全来自此路径） | 常规算子链表现好，前沿新结构往往滞后 |\n| 工程成本 | CUDA 极高；**Triton 以 Tile 抽象大幅折中** | 上手门槛最低 |\n\n> 特别留意原文的 `:::note` 提醒：**Triton 仍属于「手写 Kernel」阵营**——它帮你藏起了 Warp 管理和繁琐的共享内存同步，但数据怎么切块、怎么少搬 HBM，依然要由你来思考。",
      readTip: "读左侧本节时，重点对照 Hand-written kernels 与 Compiler-driven optimization 两段里的核心张力：控制力（Control）vs 门槛（Barrier）vs 新架构跟进速度。",
      pitfall: "误以为「开了编译器（如 XLA/TVM）就永远不需要手写 Kernel」。当模型引入全新算法（如 FlashAttention 的 Online Softmax 重算、FP8 细粒度量化 GEMM）时，通用图编译器无法凭空发明新数学等价变换，只能靠人先写出标杆 Kernel。"
    },
    {
      anchor: "What kernel optimization is not",
      title: "先画边界：别把系统层优化和 Kernel 层优化混为一谈",
      badge: "破案第 2 步 · 划清两层天花板",
      md: "工程团队最容易犯的错误，是把 **Serving 系统优化** 和 **Kernel 优化** 揉成一锅粥。原文给出了一句极干净的切割线：\n\n- **系统优化（System optimization）**：解决「请求怎么高效流过整套服务基础设施」——Continuous Batching、Prefix Caching、KV Cache 路由与卸载、多卡负载均衡。\n- **Kernel 优化（Kernel optimization）**：往下一层，解决「单个算子在 GPU 硅片上到底跑多快」。\n\n两者是**乘法关系而非替代关系**：系统层把 Batch 攒得再漂亮，最后还是要下发给底层 Kernel 算；Kernel 写得再快，如果上层还在做静态批处理导致大批气泡，整机吞吐一样惨不忍睹。",
      viz: {
        type: "svg",
        title: "LLM 推理性能的双层架构：系统调度层 vs GPU Kernel 层",
        sub: "上层决定「喂给 GPU 什么形状的活」，下层决定「GPU 干完这堆活要花几微秒」。",
        svg: `<svg viewBox="0 0 640 230" role="img" aria-label="系统层优化与 Kernel 层优化的边界对照">
  <defs>
    <marker id="kb-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="198" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- System Layer -->
  <rect x="34" y="30" width="572" height="72" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="50" y="51" font-size="12" font-weight="600" fill="var(--fig-a)">上层 · 系统与运行时优化（vLLM / SGLang / TensorRT-LLM 调度层）</text>
  <rect x="50" y="61" width="124" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="112" y="80" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Continuous Batch</text>
  <rect x="184" y="61" width="114" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="241" y="80" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Prefix Caching</text>
  <rect x="308" y="61" width="134" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="375" y="80" text-anchor="middle" font-size="11" fill="var(--fig-ink)">KV Routing/Offload</text>
  <rect x="452" y="61" width="138" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="521" y="80" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Load Balancing</text>

  <!-- Arrow Down -->
  <line x1="320" y1="104" x2="320" y2="124" stroke="var(--fig-muted)" stroke-width="1.8" marker-end="url(#kb-arr)"/>
  <text x="334" y="119" font-size="11" fill="var(--fig-muted)">最终全部下发（Dispatch）到底层 Kernel</text>

  <!-- Kernel Layer -->
  <rect x="34" y="128" width="572" height="72" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="50" y="149" font-size="12" font-weight="600" fill="var(--fig-good)">下层 · GPU Kernel 优化（决定整套系统的物理性能天花板）</text>
  <rect x="50" y="159" width="124" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="112" y="178" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Operator Fusion</text>
  <rect x="184" y="159" width="124" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="246" y="178" text-anchor="middle" font-size="11" fill="var(--fig-ink)">FlashAttention</text>
  <rect x="318" y="159" width="134" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="385" y="178" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Quantized GEMM</text>
  <rect x="462" y="159" width="128" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="526" y="178" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Tiling &amp; Coalescing</text>
</svg>`,
        caption: "推理框架（vLLM/SGLang）本质上是「上层调度编排 + 下层预置 Kernel 库」的组合体。"
      },
      readTip: "左侧这节很短，记住「how fast a single operation runs vs how efficiently requests flow」这一对对比就够了。",
      pitfall: "很多性能排查报告把「PagedAttention 省显存」错当成「Attention 算子变快了」。实际上 PagedAttention 解决的是显存碎片与并发容量（偏系统/内存管理），而 FlashAttention 解决的才是单次算子的 SRAM/HBM IO 效率。"
    },
    {
      anchor: "Why most teams never touch this layer",
      title: "反直觉但关键：什么时候「根本不该」自己写 Kernel？",
      badge: "破案第 3 步 · 工程 ROI 闸门",
      md: "原文非常诚实：大多数 AI 工程师一辈子没写过一行 GPU Kernel，而且**这完全是正确的设计结果**。\n\nvLLM、SGLang、TensorRT-LLM 等现代推理引擎刻意把底层复杂度藏在 API 后面，让你只管加载模型、调参数、做产品。\n\n**动手写自定义 Kernel 之前的 3 道「劝退检查」**：\n1. 你的模型是不是标准 Llama / Qwen / DeepSeek 等主流结构？如果是，成熟引擎里已有顶尖团队打磨过的 cuBLAS / FlashAttention / FlashInfer Kernel。\n2. 你用 Nsight / PyTorch Profiler 看过热点吗？如果某个算子只占端到端延迟的 3%，就算你花两周把它加速 10 倍，整体也只快了 2.7%（Amdahl 定律）。\n3. 换用 `torch.compile`、调整引擎版本、开启 FP8/AWQ 或 CUDA Graph 能不能先解决问题？",
      readTip: "左侧这一节旨在帮你建立健康的工程克制：抽象层存在是为了让你把精力花在回报最高的地方。",
      pitfall: "「手里拿着锤子（刚学 Triton/CUDA），看啥都像钉子」——自己手写一个不如 cuBLAS 快、还埋下升级维护债务的自定义算子，是团队最常见的负优化。"
    },
    {
      anchor: "Why kernel optimization still matters",
      title: "真正撞墙的三类场景：新架构空窗期、物理天花板与硬件锁定",
      badge: "破案第 4 步 · 不可回避的硬核理由",
      md: "既然框架这么强，为什么你依然必须懂 Kernel 层？原文指出三个绕不开的现实：\n\n1. **新架构发布到高效上线之间的「Kernel 空窗期」**\n   每当新模型引入全新 Attention（如 MLA、线性注意力、稀疏滑窗）、奇怪张量形状或特殊 MoE 路由，推理框架在 Day-1 往往只能回退到慢速通用实现（甚至不支持）。当年 **FlashAttention** 也不是推理框架凭空变出来的，而是独立的 Kernel 算法先证明价值，框架才陆续集成。\n2. **性能天花板是真实存在的**\n   vLLM / SGLang 本质是 Kernel 编排层——**系统速度永远不可能突破底层 Kernel 的物理速度上限**。一旦瓶颈真的落在算子内部，调再多调度参数也无济于事。\n3. **硬件可移植性与 CUDA 锁定**\n   高度手工调优的 CUDA Kernel 只认 NVIDIA GPU，甚至换一代架构（如 Ampere → Hopper → Blackwell）性能都会明显滑坡；迁往 AMD 或其他加速器更是几乎要重写。这正是编译器层和跨后端方案（Triton / MLIR / Mojo）越来越受重视的根源。",
      readTip: "重点看左侧三个 H3 小节（New architectures / The performance ceiling / Hardware portability），它们正好构成你向老板解释「为什么团队要投入 Kernel 能力」的三大商业理由。",
      pitfall: "以为「只要能跑通 AMD ROCm 就算完成迁移」——很多 CUDA Kernel 机械翻译成 HIP 后虽然不报错，但因为 Warp 尺寸（32 vs 64）、缓存布局不同，实测性能可能暴跌 40% 以上。"
    },
    {
      anchor: "FAQs",
      title: "把「冰箱三明治」升级成你的算子融合直觉",
      badge: "破案收官 · 融合本质",
      md: "左侧 FAQ 里的「做三明治」比喻堪称经典，对照我们的真实硬件参数记牢它的映射关系：\n\n- **冰箱 = 全局显存（HBM）**：空间大（80 GB+），但走一趟太远（~400+ 周期，带宽仅 3.35 TB/s）。\n- **厨房操作台 = 片上存储（寄存器 / 共享内存 SMEM / 缓存）**：台面小（每 SM 仅几百 KB），但伸手就拿得到（~1–30 周期，带宽高出一个量级）。\n\n**没融合** = 烤面包→放回冰箱→拿出来加火腿→放回冰箱→拿出来加芝士→放回冰箱。\n**融合后** = 一次把原料搬上台面，连续做完三步，最后只把成品放回一次冰箱。\n\n> 定量感受：对于任意**逐元素算子链**（如 Bias + Residual Add + RMSNorm + SwiGLU），融合不减少一次浮点乘法，却能把 HBM 读写量砍掉 50%–75%，因此延迟几乎按同比例直线下降！",
      readTip: "结合页面顶部的交互推演器再看一遍左侧 `What is kernel fusion?` 段落，立刻就能把抽象概念翻译成字节数和微秒数。",
      pitfall: "融合并非「越多越好」！把过多算子硬塞进一个 Kernel 会导致单线程寄存器用量暴涨，发生 **Register Spilling（寄存器溢出到本地显存）** 或把 SM 驻留 Warp 压得极低，反而比拆成两个干净的 Kernel 更慢。"
    }
  ],
  checks: [
    {
      q: "算子融合（Kernel Fusion）既没有减少浮点运算次数（FLOPs），为什么经常能让 LLM 里的 Norm+Activation 链路提速 2–3 倍？",
      a: "因为这类算子处于屋顶线的**访存受限区（Memory-bound）**，耗时由 HBM 读写字节数和多次 Kernel Launch 决定，而非算力决定。融合后中间结果留在寄存器/共享内存中，省去了多次往返 HBM 的读写和多余的 Launch 开销。"
    },
    {
      q: "把连续 10 个算子全部融合成 1 个超级 Kernel，一定会比融合成 2–3 个 Kernel 更快吗？为什么？",
      a: "不一定。过度融合会导致单个线程占用大量寄存器或块占用过多 SMEM，从而降低 SM 的 Occupancy（驻留 Warp 数减少，隐藏延迟能力下降），甚至触发 Register Spilling（溢写回慢速显存），反而降低性能。"
    },
    {
      q: "为什么 FlashAttention 刚出来时，很多推理框架不能在模型发布当天就自动获得同样加速？",
      a: "因为推理框架依赖预置的 Kernel 库；像 FlashAttention 这样需要改变访存分块、引入 Online Softmax 与融合调度的底层创新，必须先针对目标 GPU 写出并验证专用 Kernel，再集成进框架调度层。"
    }
  ]
});
