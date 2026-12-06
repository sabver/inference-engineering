window.IEGuide.register("books/web-books/llm-inference-handbook/docs/llm-inference-basics/index.mdx", {
  title: "推理基础导览：用 5 篇文章搭好整个推理栈的地基",
  enTitle: "Foundations",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  secondaryModelLabel: "Whole Game · 因果链导览",
  modelWhy: "左侧原文是 Foundations 模块的入口索引页（仅含简介与文档卡片占位）。最适合用 Diátaxis 导航视角，把本节 5 篇基础文章的因果顺序、解决的问题与跳读决策一次摆清楚。",
  tldr: "Foundations 模块只有 5 篇文章，却严丝合缝地构成了一条 **「划边界 → 算总账 → 拆内核 → 选硬件 → 定标尺」** 的完整因果链；读完这 5 篇，后面几十篇优化、核函数与运维文章的「为什么」就全通了。",
  crux: "很多工程师急着直接跳去学 PagedAttention、量化或 PD 分离，结果一知半解——因为几乎所有高级优化都依赖这 5 篇里的**三个前置锚点**：Prefill/Decode 两阶段物理差异、HBM 内存带宽瓶颈，以及带 SLO 约束的 Goodput 标尺。",
  related: [
    { href: "ch/00-what-is-inference-engineering.html", label: "主教程第 0 章：推理工程全景" },
    { href: "ch/01-decode-loop.html", label: "主教程第 1 章：解码循环与两阶段" },
    { href: "ch/04-latency-metrics.html", label: "主教程第 4 章：延迟与吞吐指标" },
    { href: "ch/F-concepts.html", label: "附录 F：核心概念速查" }
  ],
  glossary: [
    { en: "Foundations", zh: "推理基础模块", hint: "本手册第 1 模块，共 5 篇核心原理篇，奠定全书共同词汇" },
    { en: "Prefill / Decode", zh: "预填充 / 解码", hint: "LLM 推理泾渭分明的两阶段：前者算力受限，后者带宽受限" },
    { en: "KV Cache", zh: "键值缓存", hint: "缓存历史 Token 的 K/V 向量以避免重复计算，是显存并发上限的决定因子" },
    { en: "Memory Bandwidth", zh: "显存带宽", hint: "GPU/TPU 芯片从 HBM 搬运权重和 KV 到计算核心的吞吐上限（TB/s）" },
    { en: "Goodput", zh: "有效吞吐", hint: "只统计满足延迟 SLO 的请求吞吐，是生产系统真正的北极星指标" }
  ],
  heroViz: {
    type: "svg",
    title: "Foundations 5 篇基础文章的因果链地图",
    sub: "按原书 sidebar_position 1 → 5 排布：每篇都在回答前一篇留下的追问，层层递进到最终的度量标尺。",
    svg: `<svg viewBox="0 0 640 248" role="img" aria-label="Foundations 5篇基础文章因果链地图">
  <defs>
    <marker id="hb-bi-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <rect x="16" y="20" width="184" height="84" rx="9" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="28" y="40" font-size="11" font-weight="600" fill="var(--fig-a)">01 · 划边界</text>
  <text x="28" y="58" font-size="12" font-weight="600" fill="var(--fig-ink)">What is LLM inference?</text>
  <text x="28" y="76" font-size="11" fill="var(--fig-muted)">区分 Inference 纯计算</text>
  <text x="28" y="92" font-size="11" fill="var(--fig-muted)">与 Serving 生产服务</text>

  <line x1="200" y1="62" x2="224" y2="62" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#hb-bi-arr)"/>

  <rect x="228" y="20" width="184" height="84" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="240" y="40" font-size="11" font-weight="600" fill="var(--fig-good)">02 · 算总账</text>
  <text x="240" y="58" font-size="12" font-weight="600" fill="var(--fig-ink)">Training vs. inference</text>
  <text x="240" y="76" font-size="11" fill="var(--fig-muted)">一次性沉没训练投入 vs</text>
  <text x="240" y="92" font-size="11" fill="var(--fig-muted)">随流量飙升的长期成本</text>

  <line x1="412" y1="62" x2="436" y2="62" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#hb-bi-arr)"/>

  <rect x="440" y="20" width="184" height="84" rx="9" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="452" y="40" font-size="11" font-weight="600" fill="var(--fig-warn)">03 · 拆内核（最核心）</text>
  <text x="452" y="58" font-size="12" font-weight="600" fill="var(--fig-ink)">How does an LLM work?</text>
  <text x="452" y="76" font-size="11" fill="var(--fig-muted)">Prefill 并行 / Decode 串行</text>
  <text x="452" y="92" font-size="11" fill="var(--fig-muted)">因果掩码 · KV Cache · dLLM</text>

  <path d="M 532 104 L 532 124 L 166 124 L 166 142" fill="none" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#hb-bi-arr)"/>

  <rect x="52" y="146" width="236" height="84" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <text x="66" y="166" font-size="11" font-weight="600" fill="var(--fig-c)">04 · 选硬件与部署形态</text>
  <text x="66" y="184" font-size="12" font-weight="600" fill="var(--fig-ink)">Where is LLM inference run?</text>
  <text x="66" y="202" font-size="11" fill="var(--fig-muted)">CPU vs GPU vs TPU 硅片与带宽差异</text>
  <text x="66" y="218" font-size="11" fill="var(--fig-muted)">Cloud / Multi-cloud / BYOC / On-prem / Edge</text>

  <line x1="288" y1="188" x2="346" y2="188" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#hb-bi-arr)"/>

  <rect x="350" y="146" width="238" height="84" rx="9" fill="var(--accent-soft)" stroke="var(--fig-b)" stroke-width="1.5"/>
  <text x="364" y="166" font-size="11" font-weight="600" fill="var(--fig-b)">05 · 定标尺（衔接所有优化）</text>
  <text x="364" y="184" font-size="12" font-weight="600" fill="var(--fig-ink)">Key metrics for LLM inference</text>
  <text x="364" y="202" font-size="11" fill="var(--fig-muted)">TTFT · TPOT · ITL · E2EL · P99</text>
  <text x="364" y="218" font-size="11" fill="var(--fig-muted)">TPS · Goodput · 吞吐与延迟权衡</text>
</svg>`,
    caption: "逻辑主线：明确研究对象（01）→ 明白为什么值得优化（02）→ 剖析慢在何处（03）→ 匹配物理载体（04）→ 量化优化收益（05）。"
  },
  sections: [
    {
      anchor: "Foundations",
      title: "5 篇基础文章全景查表：每篇解决什么问题、耗时多久？",
      badge: "Diátaxis · 查表导航",
      md: "左侧原文用 Docusaurus 的 `<DocCardList />` 自动列出本节 5 篇子文档。在双栏伴读阅读器中，你可以直接参考下面这张精确对照表，了解每一篇的定位与核心收获：\n\n| 顺序 | 英文篇名 | 核心问题（一句话） | 伴读心智模型 | 建议精读时间 |\n|---|---|---|---|---|\n| **1** | `what-is-llm-inference.md` | 裸跑 `forward()` 和生产级 Serving 系统差在哪？ | 整场球剥洋葱 | 10 min |\n| **2** | `training-inference-differences.md` | 同一模型训练和推理的显存、算力与长期账单差多少？ | 3B1B 手算账本 | 10 min |\n| **3** | `how-does-llm-inference-work.md` | Prefill 为什么算力受限、Decode 为什么带宽受限？KV Cache 怎么算？ | 3B1B 4-Token 推演 | 18 min |\n| **4** | `cpu-vs-gpu-vs-tpu.md` | 为什么推理首选 GPU/TPU 而不是 CPU？5 种部署模式怎么选？ | 3B1B 硅片直觉 + 决策 | 12 min |\n| **5** | `llm-inference-metrics.md` | TTFT/TPOT/ITL/E2EL/TPS/Goodput 怎么算？吞吐延迟怎么权衡？ | 3B1B 时间轴 + 整场球 | 15 min |\n\n整组 5 篇加起来约 **1 小时**，却能帮你省下后面读论文与调参数时几十小时的弯路。",
      readTip: "左侧 `.mdx` 文件本身只有一段引语和卡片占位标签，重点直接看本伴读的因果链地图与下方的「按问题跳读决策台」。",
      pitfall: "别被第 1、2 篇看似「入门概念」的标题骗到而直接跳过——线上大量沟通事故（例如把 Inference 延迟当成端到端 Serving 延迟、把微调误算成推理预算）都源头于此。"
    },
    {
      title: "该先读哪一篇？按你此刻卡住的问题直接分诊",
      badge: "Diátaxis · 决策闸门",
      md: "如果你不是从零通读，而是带着手头一个具体问题进来的，直接点击下面最符合你现状的卡片，跳转到最高杠杆的那一篇开始精读。",
      viz: {
        type: "decision",
        title: "基础 5 篇选读分诊台",
        sub: "根据你的背景与当下痛点，选出应该立刻点开的第 1 篇。",
        choices: [
          {
            label: "从零系统打底（推荐顺序）",
            metrics: [
              { label: "首推起点", value: "01 → 02 → 03 → 04 → 05", tone: "good" },
              { label: "总投入", value: "约 65 分钟", tone: "accent" }
            ],
            summary: "按原书编号 1 到 5 顺读最顺滑：前两篇建立宏观商业与系统视角，第 3 篇彻底解剖内部计算机理，第 4 篇落到硬件与机房，第 5 篇用数学公式与 SLO 封口。",
            recommend: "- 先打开 **What is LLM inference?** 建立 Inference vs Serving 边界。\n- 在 **How does an LLM work?** 这一篇放慢速度，把 4-token 步进推演和 Llama 3 8B 的 1 GB KV Cache 手算一遍。",
            avoid: "- 不要一口气只刷文字不动手算；第 3 篇和第 5 篇的互动滑块/步进器是建立直觉的关键。"
          },
          {
            label: "懂 Transformer，想马上懂推理瓶颈",
            metrics: [
              { label: "直达入口", value: "03 How it works + 05 Metrics", tone: "accent" },
              { label: "省时幅度", value: "约 35 分钟直击核心", tone: "good" }
            ],
            summary: "如果你做过模型训练或熟读《Attention Is All You Need》，最需要立刻补上的不是 Q/K/V 定义，而是 **Prefill vs Decode 的屋顶线分裂、Collocation 抢占干扰，以及 Goodput / ITL-vs-TPOT 口径差异**。",
            recommend: "- 直接跳到 **03 How does an LLM work?** 的 *The two phases of LLM inference* 与 *FAQs (KV cache)*。\n- 然后精读 **05 Key metrics**，特别注意 request-weighted TPOT 与 token-weighted ITL 的数学差异。",
            avoid: "- 别跳过 **02 Training vs. inference** 的显存账本滑块——很多训练背景的工程师会低估推理期 KV Cache 在高并发长上下文下的爆发力。"
          },
          {
            label: "要做硬件采购 / 上云方案评审",
            metrics: [
              { label: "直达入口", value: "04 Hardware + 02 Cost + 05 SLO", tone: "warn" },
              { label: "交付产出", value: "硬件与部署架构选型依据", tone: "good" }
            ],
            summary: "面对老板问「为什么不能用闲置 CPU 跑大模型？」「上公有云、BYOC 还是自建机房？」「买卡看 TFLOPS 还是看 HBM 带宽？」，这三篇能直接给你拿出站得住脚的物理与经济论据。",
            recommend: "- 精读 **04 Where is LLM inference run?**（CPU/GPU/TPU 对比 + 5 种部署模式）。\n- 配合 **02 Training vs. inference** 的持续 OPEX 视角与 **05 Key metrics** 的按业务选指标表格撰写评审文档。",
            avoid: "- 切忌只拿 GPU 宣传页的峰值 FP8 TFLOPS 做单卡并发预测——Decode 阶段几乎全卡在 HBM 带宽和 KV 显存容量上。"
          },
          {
            label: "团队压测指标吵架 / 看不懂 Benchmark",
            metrics: [
              { label: "直达入口", value: "05 Key metrics for LLM inference", tone: "accent" },
              { label: "立刻止损", value: "统一压测与 SLO 口径", tone: "good" }
            ],
            summary: "如果两家厂商或两个团队报出的 TPS 差了 3 倍、或者均值很漂亮但线上用户依然骂卡顿，立刻去第 5 篇把 **Mean/P50/P99、Input vs Output TPS、ITL vs TPOT、Throughput vs Goodput** 统一成一套语言。",
            recommend: "- 直接精读 **05 Key metrics for LLM inference**，并把伴读里的 SLO Goodput 滑块试算器拿来做团队口径对齐。",
            avoid: "- 别拿不同 Prompt/Output 长度分布的 RPS 或混合 TPS 去横向比较两个引擎。"
          }
        ],
        caption: "按需切入后，仍建议回头补齐其余几篇，避免知识拼图缺角。"
      },
      pitfall: "跳过基础篇直接去读 Continuous Batching 或 FlashAttention 时，一旦遇到「算术强度」「首字延迟抖动」「HBM 带宽受限」等词就会频繁卡壳——到时候记得回到这 5 篇查源头。"
    },
    {
      title: "读完本模块的「通关验收标准」",
      badge: "Diátaxis · 验收清单",
      md: "如何判断你真的吃透了 Foundations 这 5 篇，可以昂首进入后续的选型与系统优化模块？合上书，检查自己能否顺畅讲清这 4 件事：\n\n1. **分得清两层职责**：给一个具体功能（如流式 SSE、KV 缓存、自动扩缩容、矩阵乘法），能立刻说出它属于 Inference（计算）、Serving（服务）还是跨层 Optimization。\n2. **算得清两笔账**：能背出同一模型训练的静态显存（$\\approx 16P$ 字节）vs 推理的权重 + KV Cache 显存公式，并解释为什么上线后推理总费用常反超训练。\n3. **讲得透两阶段分裂**：能用「读一次权重算 $L$ 个 token」vs「读一次权重算 1 个 token」一句话讲清楚为什么 Prefill 卡算力、Decode 卡带宽。\n4. **定得出正确标尺**：能按业务（聊天 / 代码补全 / Agent / 离线批处理）挑出首要指标，并画出「裸吞吐上升但 Goodput 归零」的临界点。"
    }
  ],
  checks: [
    {
      q: "为什么 Foundations 模块把「How does an LLM work?」排在「Where is LLM inference run? (CPU/GPU/TPU)」之前？",
      a: "因为只有先看懂 LLM 内部计算是由**密集矩阵乘（Prefill）**和**高频读取权重与 KV 缓存的向量-矩阵乘（Decode）**组成，你才能明白为什么硬件必须同时具备「海量并行乘加单元」与「TB/s 级 HBM 显存带宽」——从而从第一性原理理解为什么 CPU 跑不动生产级 LLM 而 GPU/TPU 可以。"
    },
    {
      q: "为什么「Key metrics」被放在 5 篇基础的压轴位置，而不是第 1 篇？",
      a: "因为每个关键指标都直接锚定在前面的物理机制上：**TTFT** 锚定 Prefill 与排队、**ITL/TPOT** 锚定 Decode 带宽与 KV 体积、**Goodput** 锚定 Serving 层的并发 SLO 权衡。先懂机制再学指标，指标就不再是枯燥缩写，而是定位系统病灶的听诊器。"
    }
  ]
});
