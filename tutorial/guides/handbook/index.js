window.IEGuide.register("books/web-books/llm-inference-handbook/docs/index.md", {
  title: "LLM 推理工程全栈地图：如何把一本手册读成体系",
  enTitle: "LLM Inference Handbook",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 8,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 按角色选读路线",
  modelWhy: "这是整本《LLM Inference Handbook》的总目录与导航页。直接从第 1 页死啃很容易迷失在几十篇主题里；用「Whole Game」先看清 7 大模块构成的生产全栈，再按你的工程角色切入，效率最高。",
  tldr: "这本手册把散落在论文、厂商博客、GitHub Issue 和 Discord 里的碎片化推理知识，收拢成了一套从 **Prefill/Decode 物理基础 → 选型准备 → 调度优化 → GPU 核函数 → 生产运维** 的 7 模块全栈知识图谱，既可系统通读，也能按症状随时查表。",
  crux: "面对几十篇推理主题（从 $TTFT / Goodput$、Continuous Batching、Prefix Caching、PD 分离，到 GPU Warp/HBM 与 BYOC/On-prem 部署），不同背景的工程师**最容易踩的坑不是看不懂单个技巧，而是不知道自己当前系统的瓶颈究竟在哪一层**。",
  related: [
    { href: "ch/00-what-is-inference-engineering.html", label: "主教程第 0 章：什么是推理工程" },
    { href: "ch/02-roofline.html", label: "主教程第 2 章：Roofline 瓶颈心智模型" },
    { href: "ch/13-serving.html", label: "主教程第 13 章：生产级 Serving 架构" },
    { href: "ch/A-glossary.html", label: "附录 A：推理工程术语表" }
  ],
  glossary: [
    { en: "Goodput", zh: "有效吞吐", hint: "只在满足延迟 SLO 的前提下计数的吞吐，比裸 TPS 更贴近线上体验" },
    { en: "Continuous Batching", zh: "连续批处理", hint: "按 iteration 粒度动态插队与释放已完成请求，大幅抬高 GPU 利用率" },
    { en: "Prefix Caching", zh: "前缀缓存", hint: "跨请求复用公共提示词（如 System Prompt）的 KV Cache，省掉重复 Prefill" },
    { en: "PD Disaggregation", zh: "预填充-解码分离", hint: "把算力密集的 Prefill 与带宽密集的 Decode 拆到不同机器池执行" },
    { en: "BYOC", zh: "自带云部署", hint: "Bring Your Own Cloud：厂商编排软件跑在企业自己的云账号内，兼顾合规与省心" },
    { en: "SLO", zh: "服务等级目标", hint: "Service-Level Objective：如 P95 TTFT ≤ 300ms、TPOT ≤ 40ms 的硬性达标线" }
  ],
  heroViz: {
    type: "decision",
    title: "按你的工程角色：选一条最省时间的通读路线",
    sub: "《LLM Inference Handbook》共 7 大模块、近 50 篇深度文章。点击最贴近你当前工作的角色，直接拿到阅读顺序与避坑清单。",
    choices: [
      {
        label: "① 应用/后端工程师（刚切入自建）",
        metrics: [
          { label: "核心目标", value: "先跑通、控成本、稳接口", tone: "accent" },
          { label: "必读模块", value: "Foundations + Getting Started + Interaction", tone: "good" },
          { label: "优先指标", value: "TTFT / E2EL / 单百万 Token 成本", tone: "warn" }
        ],
        bars: [
          { label: "基础与指标", pct: 95, text: "先精读", tone: "good" },
          { label: "选型与 API 交互", pct: 90, text: "马上用", tone: "accent" },
          { label: "系统级优化", pct: 55, text: "按需查", tone: "c" },
          { label: "GPU 底层核函数", pct: 15, text: "暂跳过", tone: "warn" }
        ],
        summary: "你目前最大的困惑通常是「什么时候该从 OpenAI/Anthropic Serverless API 切到自建 vLLM/SGLang？一张 80 GB 卡到底能塞多大的模型？」。先建立 **两阶段执行（Prefill/Decode）+ 显存账本 + 指标口径** 三板斧。",
        recommend: "- 先读 **Foundations** 全部 5 篇，立住 TTFT/TPOT/Goodput 与 KV Cache 直觉。\n- 紧接着读 **Getting Started**（Serverless vs Self-hosted、显存估算、选模型与框架）。\n- 再按业务看 **Model Interaction**（Structured Outputs、Function Calling、Agent Harness）。",
        avoid: "- 别一上来就扎进 Warp Divergence 或手写 CUDA/Triton Kernel；应用层 80% 的收益来自选对模型尺寸、开 Prefix Caching 和管好 Prompt 长度。"
      },
      {
        label: "② 推理平台 / Infra 工程师",
        metrics: [
          { label: "核心目标", value: "拉满 Goodput、压低 P99 与单卡成本", tone: "accent" },
          { label: "必读模块", value: "Inference Opt + Infra & Ops", tone: "good" },
          { label: "优先指标", value: "Goodput / P99 TTFT / GPU 利用率", tone: "warn" }
        ],
        bars: [
          { label: "调度与 KV 优化", pct: 100, text: "核心战场", tone: "good" },
          { label: "路由与多机运维", pct: 95, text: "核心战场", tone: "accent" },
          { label: "量化与硬件选型", pct: 75, text: "紧密联动", tone: "c" },
          { label: "Prompt 技巧", pct: 20, text: "了解即可", tone: "warn" }
        ],
        summary: "你负责高并发线上集群：流量有波峰波谷、长短请求混跑、业务方既要低首字延迟又要省 GPU 账单。你的主战场是 **调度、显存池化、跨机并行与容量成本核算**。",
        recommend: "- 精读 **Inference Optimization** 全模块：Continuous Batching、Chunked Prefill、PagedAttention、Prefix Caching、KV Offloading、PD 分离与多维并行（TP/PP/EP/DP）。\n- 精读 **Infrastructure & Ops**：路由策略（KV-aware Routing）、冷启动扩缩容（Fast Scaling）、全链路可观测性与隐藏自建成本核算。",
        avoid: "- 切忌只盯着离线压测的「峰值 Output TPS」做架构决策；不带延迟约束的吞吐只会把线上 P99 拖崩。"
      },
      {
        label: "③ 模型 / 算法工程师（压缩与加速）",
        metrics: [
          { label: "核心目标", value: "无损/低损瘦身，让大模型塞进更少卡", tone: "accent" },
          { label: "必读模块", value: "Model Prep + Inference Opt + Basics", tone: "good" },
          { label: "优先指标", value: "精度保持率 / 单流 TPOT / 显存压缩比", tone: "warn" }
        ],
        bars: [
          { label: "量化/蒸馏/微调", pct: 100, text: "核心战场", tone: "good" },
          { label: "投机解码与并行", pct: 85, text: "直接提速", tone: "accent" },
          { label: "显存与带宽原理", pct: 80, text: "避免拍脑袋", tone: "c" },
          { label: "多云/BYOC 运维", pct: 25, text: "按需了解", tone: "warn" }
        ],
        summary: "你熟悉训练与模型结构，想把 70B 压缩到单卡/双卡跑出更快速度，同时不掉点。关键是理解 **推理 Decode 阶段卡在显存带宽而非算力**——这就是为什么权重量化（W4A16/FP8）和 Speculative Decoding 特别管用。",
        recommend: "- 先读 **Training vs. Inference** 与 **How does an LLM work?**，切换「训练吞吐思维」到「推理带宽/延迟思维」。\n- 精读 **Model Preparation**（Quantization、Distillation、Fine-tuning）以及 **Speculative Decoding**。",
        avoid: "- 不要以为「FLOPs 减半就一定快一倍」；如果没缩小权重字节数或 KV Cache 体积，Decode 阶段的 HBM 搬运时间几乎纹丝不动。"
      },
      {
        label: "④ 底层性能 / GPU Kernel 工程师",
        metrics: [
          { label: "核心目标", value: "榨干 Tensor Core 与 HBM 带宽物理极限", tone: "accent" },
          { label: "必读模块", value: "Kernel Opt + GPU Arch + FlashAttention", tone: "good" },
          { label: "优先指标", value: "HBM 带宽利用率 / MFU / 算术强度", tone: "warn" }
        ],
        bars: [
          { label: "GPU 微架构与访存", pct: 100, text: "核心战场", tone: "good" },
          { label: "FlashAttention/融合", pct: 95, text: "核心战场", tone: "accent" },
          { label: "两阶段算子瓶颈", pct: 80, text: "定位热点", tone: "c" },
          { label: "业务 API 规范", pct: 15, text: "按需浏览", tone: "warn" }
        ],
        summary: "你要把框架层还剩的 20%–40% 硬件红利抠出来：消除非融合算子的 HBM 往返读写、修好内存合并访问（Coalescing）、藏住 Warp 延迟、用满 Tensor Core。",
        recommend: "- 精读 **Kernel Optimization** 全套：Threads/Warps/Blocks、GPU 内存层级与合并访问、SM 调度器、Tensor Cores、Kernel Fusion 与 FlashAttention。\n- 结合 **Metrics** 与 **Roofline** 定位算子到底是 Compute-bound 还是 Memory-bound 再动手改写。",
        avoid: "- 别在还没 profile 出热点算子前就手写自定义内核；如果线上瓶颈在排队等待或 Python 调度开销，把矩阵乘优化快 15% 几乎测不出端到端收益。"
      }
    ],
    caption: "先选角色再定阅读顺序，可以把 50 篇手册压缩成 10 篇直击你当前瓶颈的高杠杆路径。"
  },
  sections: [
    {
      anchor: "Motivation",
      title: "为什么 LLM 推理知识总是「东一块西一块」？",
      badge: "整场球 · 痛点诊断",
      md: "原文一针见血地指出了推理工程师的共同困境：推理知识散落在 **学术论文（如 FlashAttention、DistServe）、硬件厂商博客、vLLM/SGLang 的 GitHub Issue 和 Discord 讨论串** 里，而且几乎每篇资料都默认你已经懂了另外半个技术栈。\n\n更麻烦的是，推理是一个 **强耦合的系统工程**，任何单点概念离开上下文都会变形：\n- 不懂 **训练 vs 推理的显存账本差异**，就会用训练的 Batch 吞吐直觉去部署线上服务，结果 P99 延迟爆炸；\n- 不懂 **Goodput vs 裸 Throughput** 的区别，就会被离线 benchmark 刷出来的高 TPS 误导，上线后用户流失；\n- 不懂 **Prefill（算力密集）与 Decode（带宽密集）的物理冲突**，就看不懂为什么大厂都在做 **Prefill-Decode 分离（Disaggregation）**。\n\n这本手册的价值，不是发明新算法，而是把「为什么这些技术必须拼在一起才能工作」的**整套因果链**串了起来。",
      readTip: "左侧原文在这一节顺手抛出了 3 个贯穿全书的锚点链接：训练与推理差异、Goodput、PD 分离。这 3 个词正是全书从入门到进阶的 3 道分水岭。",
      pitfall: "很多初学者把推理理解成「会跑 vLLM 启动命令」或「会背几个量化缩写」。真正的推理工程是跨硬件、内核、调度与成本的权衡艺术。"
    },
    {
      anchor: "Who this is for",
      title: "更快、更省、更稳：三股力量如何彼此拉扯？",
      badge: "整场球 · 生产铁三角",
      md: "原文将目标读者定位为「在生产中部署、扩展、运维 LLM 的工程师」，并把全部工程目标浓缩成三个词：**Faster（更快）、Cheaper（更省）、More reliable（更稳）**。\n\n在真实生产系统里，这三者构成一个紧绷的「不可能三角」，本书后续几乎每一项技术都是在**重新拨动这个三角的杠杆**：\n\n| 目标 | 工程对应的硬指标 | 最容易牺牲掉什么？ | 典型破局技术 |\n|---|---|---|---|\n| **更快 (Faster)** | 低 TTFT、低 TPOT、低 E2EL | 压小 Batch 会让 GPU 算力闲置，单 token 成本飙升 | FP8/INT4 量化、Speculative Decoding、Tensor Parallelism |\n| **更省 (Cheaper)** | 低 \\$/1M tokens、高 GPU 利用率 | 拉大 Batch 拼吞吐，单用户排队与首字延迟变慢 | Continuous Batching、Prefix Caching、KV Offloading |\n| **更稳 (Reliable)** | 高 P99 达标率、高 Goodput、零 OOM | 预留过多安全冗余（显存/机器），平峰期烧钱严重 | PagedAttention、Chunked Prefill、PD 分离、多云路由 |",
      readTip: "读左侧这一小段时，把自己手头正在做（或准备做）的业务对号入座：你的老板或用户目前最痛的是慢、贵，还是经常抖动超时？",
      pitfall: "不要试图用「单一参数配置」同时满足对话机器人和离线文档摘要——两者的延迟/吞吐权重完全相反，必须按业务 SLO 分别调校。"
    },
    {
      anchor: "How to use this",
      title: "全书 7 大模块全景地图：一张图看穿整套推理栈",
      badge: "整场球 · 7 层架构地图",
      md: "原文说「既可以从头读到尾，也可以当速查手册」。为了让你查表时不迷路，下面把整本手册的 **7 大目录** 按自顶向下的系统层级摊开。\n\n你会发现它们刚好覆盖了一笔请求从用户发出、经 API 协议、进模型权重、过调度引擎、落 GPU 算子、最终跑在云或本地机房集群上的**完整全栈**：\n\n1. **LLM Inference Basics（基础原理 · 5 篇）**：建坐标系——两阶段执行、训练 vs 推理、CPU/GPU/TPU、指标与 Goodput。\n2. **Getting Started（上手与选型 · 7 篇）**：做初期决策——Serverless vs 自建、显存计算、选模型/GPU/框架、BYOC/On-prem。\n3. **Model Preparation（模型准备 · 3 篇）**：上线前瘦身与特化——量化（Quantization）、蒸馏（Distillation）、微调（Fine-tuning）。\n4. **Model Interaction（模型交互 · 8 篇）**：应用层协议与控制——采样参数、结构化输出、Function Calling、MCP、Agent Harness、确定性推理。\n5. **Inference Optimization（推理系统优化 · 10 篇）**：全书最硬核的系统层——Continuous Batching、PagedAttention、Prefix Caching、KV Offloading、Speculative Decoding、PD 分离、TP/PP/EP/DP 并行与路由。\n6. **Kernel Optimization（核函数与 GPU 微架构 · 8 篇）**：贴近硬件极限——Thread/Warp/SM/HBM、合并访存、Tensor Core、Kernel Fusion 与 FlashAttention。\n7. **Infrastructure & Ops（基础设施与运维 · 8 篇）**：大规模生产落地——分布式推理、极速扩缩容、多云跨区、全链路观测与隐性运维成本。",
      viz: {
        type: "svg",
        title: "LLM Inference Handbook · 7 大模块全栈架构图",
        sub: "从上到下是一条线上请求穿过整个技术栈的真实路径；右侧底座贯穿全栈。",
        svg: `<svg viewBox="0 0 640 316" role="img" aria-label="LLM Inference Handbook 7大模块全栈架构图">
  <defs>
    <marker id="hb-idx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <rect x="16" y="14" width="446" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="30" y="34" font-size="13" font-weight="600" fill="var(--fig-ink)">④ Model Interaction · 应用交互层</text>
  <text x="30" y="50" font-size="11" fill="var(--fig-muted)">OpenAI/Anthropic API · 采样参数 · 结构化输出 · Function Calling · MCP · Agent</text>

  <line x1="239" y1="58" x2="239" y2="72" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#hb-idx-arr)"/>

  <rect x="16" y="74" width="218" height="48" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="28" y="94" font-size="12" font-weight="600" fill="var(--fig-ink)">② Getting Started · 选型落地</text>
  <text x="28" y="111" font-size="11" fill="var(--fig-muted)">模型/GPU/框架选型 · 显存估算</text>

  <rect x="244" y="74" width="218" height="48" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="256" y="94" font-size="12" font-weight="600" fill="var(--fig-ink)">③ Model Preparation · 模型准备</text>
  <text x="256" y="111" font-size="11" fill="var(--fig-muted)">量化 FP8/INT4 · 蒸馏 · 微调</text>

  <line x1="239" y1="122" x2="239" y2="136" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#hb-idx-arr)"/>

  <rect x="16" y="138" width="446" height="50" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="30" y="159" font-size="13" font-weight="600" fill="var(--fig-ink)">⑤ Inference Optimization · 推理系统优化（核心引擎）</text>
  <text x="30" y="177" font-size="11" fill="var(--fig-muted)">Continuous Batching · PagedAttention · Prefix Cache · Speculative · PD 分离 · 并行</text>

  <line x1="239" y1="188" x2="239" y2="202" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#hb-idx-arr)"/>

  <rect x="16" y="204" width="446" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.3"/>
  <text x="30" y="224" font-size="13" font-weight="600" fill="var(--fig-ink)">⑥ Kernel Optimization · GPU 核函数与微架构</text>
  <text x="30" y="240" font-size="11" fill="var(--fig-muted)">SM / Warp / Tensor Core · HBM 合并访存 · Kernel Fusion · FlashAttention</text>

  <line x1="239" y1="248" x2="239" y2="262" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#hb-idx-arr)"/>

  <rect x="16" y="264" width="446" height="38" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="30" y="287" font-size="12" font-weight="600" fill="var(--fig-ink)">⑦ Infra &amp; Ops · 分布式集群 · 极速扩缩容 · 多云/BYOC · 观测与成本</text>

  <rect x="478" y="14" width="146" height="288" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4" stroke-dasharray="5 3"/>
  <text x="551" y="42" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-a)">① Foundations</text>
  <text x="551" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">全栈公共物理底座</text>
  <line x1="494" y1="74" x2="608" y2="74" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="492" y="98" font-size="11" font-weight="600" fill="var(--fig-ink)">• Inference vs Serving</text>
  <text x="492" y="114" font-size="11" fill="var(--fig-muted)">划清计算与服务边界</text>
  <text x="492" y="140" font-size="11" font-weight="600" fill="var(--fig-ink)">• Training vs Inference</text>
  <text x="492" y="156" font-size="11" fill="var(--fig-muted)">显存/算力/成本账本</text>
  <text x="492" y="182" font-size="11" font-weight="600" fill="var(--fig-ink)">• Prefill &amp; Decode</text>
  <text x="492" y="198" font-size="11" fill="var(--fig-muted)">并行算力 vs 串行带宽</text>
  <text x="492" y="224" font-size="11" font-weight="600" fill="var(--fig-ink)">• CPU / GPU / TPU</text>
  <text x="492" y="240" font-size="11" fill="var(--fig-muted)">微架构与部署形态</text>
  <text x="492" y="266" font-size="11" font-weight="600" fill="var(--fig-ink)">• Metrics &amp; Goodput</text>
  <text x="492" y="282" font-size="11" fill="var(--fig-muted)">用 SLO 统一度量标尺</text>
</svg>`,
        caption: "左侧 6 层按系统调用栈自顶向下排列，右侧 ① Foundations 是理解其余全部 6 层所需的共同语言与物理直觉。"
      },
      readTip: "左侧原文嵌入的 `<StackQuiz />` 在本地静态 Markdown 阅读器中不执行 React 组件，直接用上方「按角色选读路线」决策器替代即可。",
      pitfall: "不要把第 ⑤ 层（调度优化）和第 ⑥ 层（核函数优化）混为一谈：前者解决「多请求共享显存和 GPU 时间片」，后者解决「单个矩阵或注意力算子少走几趟 HBM」。"
    },
    {
      anchor: "Interactive tools",
      title: "22 个交互工具背后的 4 组核心心智模型",
      badge: "整场球 · 动手工具箱索引",
      md: "原文列出了官网配套的 **22 个交互式计算器与模拟器**。在本地纯 Markdown 阅读环境下，这些网页 React 组件不会直接显示，但它们对应的核心物理模型**已经全部收敛到本教程自带的 W1–W8 互动组件与各篇伴读可视化里**。\n\n按解决的工程问题归类，这 22 个工具其实只围绕 4 件大事打转：\n\n| 问题域 | 原书代表交互工具 | 背后的核心直觉 | 本教程对应互动入口 |\n|---|---|---|---|\n| **请求执行与指标** | Request Lifecycle、Decode Stepper、Context Window、Latency Metrics | 眼见为实：Prefill 一次并行 vs Decode 逐字串行 + SLO 决定 Goodput | 本章后续伴读滑块/步进器 + 主教程第 1、4 章 |\n| **显存与选型账本** | GPU Memory Calc、Quantization Impact、KV Cache Calc、Cost Calc | 权重只是入场券，真正卡死并发上限的是动态膨胀的 KV Cache | 组件 `W2`（显存/KV）、`W6`（量化）、`W8`（容量成本） |\n| **批处理与调度** | Batching Simulator、Chunked Prefill Scheduler | 如何让长 Prompt 不阻塞活跃 Decode，消除气泡与尾延迟 | 组件 `W3`（连续批处理）、`W4`（Chunked Prefill）、`W5`（投机解码） |\n| **GPU 硬件微架构** | Warp Divergence、Memory Coalescing、SM Explorer、Kernel Fusion | 一切核函数优化的本质：提高算术强度、合并访存、减少 HBM 往返 | 组件 `W1`（Roofline）、`W7`（TP 通信）+ 主教程第 5–7 章 |",
      readTip: "左侧列表里的 22 条链接是绝佳的「自检清单」：读完相关章节后，回头扫一眼这 22 个工具名，如果每个名字你都能说出它在调哪两个变量、权衡什么指标，就说明真学透了。",
      pitfall: "只看静态公式容易对数量级没感觉（例如 8K 上下文的 KV Cache 到底是几 MB 还是几 GB）；每学一个概念务必动手拨一次滑块，把数量级刻进肌肉记忆。"
    },
    {
      anchor: "Contributing",
      title: "推理栈日新月异：什么会过时，什么永远不变？",
      badge: "整场球 · 长期主义视角",
      md: "手册结尾提到这个开源仓库由 Modular 社区持续维护，因为「今天最好的做法，明天可能就不再是最优解」。\n\n作为工程师，读这类快速演进的技术手册，最聪明的方法是把知识切成两层来记：\n- **半衰期短的「瞬态层」**（6–18 个月更新一次）：具体框架的 CLI 启动参数、某代特定卡型的市场租价、某篇最新论文的默认启发式阈值。这些**用的时候现查**即可。\n- **半衰期极长的「物理不变量层」**（10 年内依然成立）：\n  1. 芯片的 **算力（FLOP/s）增速远高于内存带宽（GB/s）增速**（Memory Wall）；\n  2. 自回归生成天然存在 **步间数据依赖**，决定单流 Decode 受限于访存带宽；\n  3. **吞吐与延迟存在帕累托权衡**，最终评判标准一定是带业务 SLO 约束的 Goodput 与单位成本。\n\n抓住物理不变量，无论明年冒出什么新框架、新模型或新硬件，你都能在 10 分钟内看穿它到底解决了哪一层瓶颈。",
      readTip: "至此你已经拿到了全书的「上帝视角地图」。下一步强烈建议直接进入第一模块 `LLM Inference Basics`（基础原理 5 篇），先立住物理底座。",
      pitfall: "把大量精力花在死记某框架某版本的配置参数，却不理解底层为什么需要这个开关，是推理工程师成长最慢的姿势。"
    }
  ],
  checks: [
    {
      q: "如果你刚接手一个从 Serverless API 迁往自建集群的在线对话业务，面对全书 7 大模块，最合理的阅读顺序是什么？为什么不建议先啃 Kernel Optimization？",
      a: "建议顺序：**① Foundations（立指标与两阶段心智）→ ② Getting Started（算显存、选模型与框架）→ ⑤ Inference Optimization（Continuous Batching / Prefix Caching / PagedAttention）→ ⑦ Infra & Ops（观测与扩缩容）**。因为在线迁移期 80% 的延迟与成本问题出在选型、批处理与 KV 复用上；现代推理引擎（vLLM/SGLang/TensorRT-LLM）已经内置了成熟的 FlashAttention 等底层核函数，过早钻入自定义 Kernel 投入产出比极低。"
    },
    {
      q: "手册提到「更快、更省、更稳」三大目标，请举一个「拉高了某项指标，却伤害了另一项指标」的真实推理例子。",
      a: "最经典的例子是**盲目调大 Batch Size**：它能显著提升 GPU 利用率与总 Output TPS（更省），但会导致新请求排队更久、单步 Decode 耗时拉长，从而推高 TTFT 和 TPOT（变慢），并可能击穿 P99 SLO，反而让有效吞吐（Goodput）下降（更不稳）。"
    },
    {
      q: "手册为什么要专门把「Goodput」和「Prefill-Decode Disaggregation」在首页 Motivation 里就拿出来当核心卖点？",
      a: "因为这两个概念代表了现代生产推理的两个关键范式转折：**Goodput** 纠正了「只看裸 TPS 不看用户体验 SLO」的错误度量；**PD 分离** 纠正了「把算力密集的 Prefill 和带宽密集的 Decode 硬塞进同一张卡互相干扰」的传统部署架构。"
    }
  ]
});
