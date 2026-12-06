/* 伴读解说：LLM Inference Handbook · Model preparation (index.mdx) */
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-preparation/index.mdx", {
  title: "上线前模型处理总览：量化、微调与蒸馏如何三选一",
  enTitle: "Model preparation",
  book: "LLM Inference Handbook",
  group: "hb-model-prep",
  groupLabel: "LLM Inference Handbook · 上线前模型处理",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "原文目录页只有一句定义和子章节入口，属于典型的导航型参考页。用 Diátaxis 决策分诊台先把「压缩位宽 / 定制行为 / 换小架构」三把刀的切入点划清，读后续三章时才不会把概念混为一谈。",
  tldr: String.raw`上线前模型处理（Model preparation）是在**请求到来之前、直接对静态模型权重动刀**的三板斧：**微调**改能力与行为分布、**量化**压单参数位宽 $b$、**蒸馏**压总参数量 $N$。三者作用于正交维度，在真实生产线中常按「蒸馏 → 微调 → 量化 → 运行时优化」串联叠加。`,
  crux: String.raw`上线一个 LLM 前你手上有三张牌：显存爆了该压位宽（量化）还是换小模型（蒸馏）？业务输出老跑偏该微调还是改提示词？先看清每一刀切在「能力上限、参数总量 $N$、单参数位宽 $b$」哪个维度，再决定从哪章切入。`,
  related: [
    { href: "ch/08-quantization.html", label: "第 08 章 · 量化原理与精度边界" },
    { href: "ch/03-memory.html", label: "第 03 章 · 显存去哪了" },
    { href: "ch/02-roofline.html", label: "第 02 章 · 算术强度与屋顶线" },
    { href: "ch/F-concepts.html#c-precision", label: "微教程 · 数值精度与位宽" }
  ],
  glossary: [
    { en: "Model preparation", zh: "上线前模型处理", hint: "推理服务启动前的离线改造阶段，核心产出是新的或更轻的模型权重文件。" },
    { en: "Quantization", zh: "量化", hint: "保留参数个数 N 不变，将每参数存储位宽 b 从 FP16 压低到 FP8 / INT8 / INT4。" },
    { en: "Fine-tuning", zh: "微调", hint: "用业务数据继续训练部分或全部权重，把领域知识、语气与输出格式固化进模型。" },
    { en: "Distillation", zh: "蒸馏", hint: "用大 Teacher 的概率分布或思维链数据，训练一个参数量 N 小得多的新 Student 模型。" },
    { en: "Runtime optimization", zh: "运行时优化", hint: "不修改权重，在引擎侧做批处理、KV Cache 复用与 Kernel 融合（见下一章）。" }
  ],
  heroViz: {
    type: "decision",
    title: "模型上线前优化 · 三选一分诊台",
    sub: "点选你当前最痛的工程瓶颈，直接给出推荐主刀、预期收益与「什么时候别这么做」。",
    choices: [
      {
        label: "① 能力够用，但显存塞不下 / Decode 太慢",
        metrics: [
          { label: "首选手段", value: "量化 (FP8 / W4A16)", tone: "good" },
          { label: "显存降幅", value: "2× ~ 4×", tone: "good" },
          { label: "落地耗时", value: "分钟 ~ 数小时", tone: "accent" },
          { label: "数据需求", value: "极少校准样本 / 零样本", tone: "good" }
        ],
        bars: [
          { label: "显存压缩收益", pct: 85, text: "2×–4× 权重减重", tone: "good" },
          { label: "Decode 提速潜力", pct: 75, text: "小 batch 近位宽比", tone: "accent" },
          { label: "训练算力门槛", pct: 12, text: "几乎免训练", tone: "good" },
          { label: "精度折损风险", pct: 22, text: "FP8/AWQ 极小", tone: "warn" }
        ],
        summary: String.raw`模型本身回答质量已过关，瓶颈纯粹在「卡装不下」或「Decode 显存带宽搬运太慢」。把权重从 FP16（2 B）降到 FP8（1 B）或 AWQ/GPTQ INT4（0.5 B），不动模型架构即可立竿见影。`,
        recommend: String.raw`- Hopper/Blackwell 显卡优先用原生 **FP8**，几乎零精度损失且 Tensor Core 算力翻倍；
- 显存紧张（如 24 GB 单卡）或低并发延迟敏感场景，选 **W4A16（AWQ / GPTQ）**；
- 先查 Hugging Face 现成的官方量化版，验证指标达标再上线。`,
        avoid: String.raw`- 模型本身已经很小（如 1B–3B），继续压到 4-bit 以下收益小、掉点快；
- 旧显卡没有低精度反量化/原生计算内核，强行量化可能反而变慢；
- 压到 4-bit 依然远超显存或延迟预算——这时必须换 **蒸馏**。`
      },
      {
        label: "② 懂通识但不懂业务 / 输出格式总失控",
        metrics: [
          { label: "首选手段", value: "LoRA / QLoRA 微调", tone: "accent" },
          { label: "核心改变量", value: "行为分布 & 领域精度", tone: "good" },
          { label: "落地耗时", value: "数小时 ~ 数天", tone: "warn" },
          { label: "数据需求", value: "1k–10k 高质量样本", tone: "warn" }
        ],
        bars: [
          { label: "领域准确率提升", pct: 90, text: "固化风格与专有逻辑", tone: "good" },
          { label: "显存压缩收益", pct: 10, text: "不缩小基座体积", tone: "warn" },
          { label: "数据清洗工作量", pct: 78, text: "质量决定成败", tone: "warn" },
          { label: "运维绑定度", pct: 72, text: "绑定特定基座版本", tone: "bad" }
        ],
        summary: String.raw`模型算得够快，但总在专有术语、输出规范或安全策略上翻车，且冗长的 System Prompt 已堆到几千 token 仍不稳定。微调把「期望行为」写进权重，还能省掉超长 Prompt 的 Prefill 耗时。`,
        recommend: String.raw`- **先建评估集**，把 Prompt / RAG / 结构化输出压榨到极限后再进场微调；
- 90% 业务场景优先 **LoRA / QLoRA**（Unsloth、Axolotl、LLaMA Factory），而非上来就全量训练；
- 单任务上线可将 $W + BA$ 离线合并（零额外延迟），多租户场景用 Multi-LoRA 共享基座。`,
        avoid: String.raw`- 问题是「缺少最新事实或私有文档」（如每日变动的价格、工单）——这必须用 **RAG / 工具调用**；
- 手头还没有可量化的评估集，根本测不出微调到底变强了还是只变了腔调；
- 底层基座模型或 API 供应商近期准备大换代。`
      },
      {
        label: "③ 大模型能力强，但量化到 4-bit 仍太慢/太贵",
        metrics: [
          { label: "首选手段", value: "知识蒸馏 (Teacher→Student)", tone: "c" },
          { label: "显存/计算降幅", value: "5× ~ 20×（换小架构）", tone: "good" },
          { label: "落地耗时", value: "数天 ~ 数周", tone: "bad" },
          { label: "前置条件", value: "强 Teacher + 合规授权", tone: "warn" }
        ],
        bars: [
          { label: "单请求推理成本降幅", pct: 95, text: "权重+FLOPs+KV 齐降", tone: "good" },
          { label: "训练与合成数据开销", pct: 88, text: "需跑 Teacher + 训练", tone: "bad" },
          { label: "架构自由度", pct: 92, text: "产出全新小模型", tone: "accent" },
          { label: "精度上限天花板", pct: 68, text: "受 Student 容量约束", tone: "warn" }
        ],
        summary: String.raw`当 70B/671B 级大模型就算压成 INT4 依然超出端侧显存或高并发成本红线，唯一办法是换掉引擎本体：把 Teacher 的软概率分布或长思维链（CoT）迁移到 7B/8B/14B 学生模型，让权重、算力与 KV Cache 一起降维。`,
        recommend: String.raw`- 推理/数学/代码任务优先采用 **思维链（CoT）蒸馏**（如 DeepSeek-R1 系列路线），工程门槛低于在线 Logits 对齐；
- 确认 Teacher 与 Student 容量鸿沟不过大（如 70B→8B 通常稳健，直接 671B→1.5B 需警惕退化）；
- 蒸馏出小模型后再叠加 FP8/INT4 量化，吃满乘法级收益。`,
        avoid: String.raw`- **先查模型许可证！**许多闭源 API 协议明确禁止拿其输出训练其它模型；
- 现有同尺寸开源小模型微调或大模型量化就能达标，没必要支付蒸馏的高昂训练成本；
- 团队没有足够算力跑 Teacher 批量生成或筛选高质量合成轨迹。`
      },
      {
        label: "④ 既要强推理 + 行业专精，又要单卡极致吞吐",
        metrics: [
          { label: "推荐路线", value: "蒸馏 → 微调 → 量化", tone: "good" },
          { label: "组合杠杆", value: "架构缩容 × 位宽压缩", tone: "good" },
          { label: "适用阶段", value: "成熟期大规模降本", tone: "accent" },
          { label: "关键前提", value: "每步独立过评估集", tone: "warn" }
        ],
        bars: [
          { label: "最终单卡吞吐潜力", pct: 96, text: "乘数级叠加收益", tone: "good" },
          { label: "工程流水线复杂度", pct: 85, text: "三阶段串联校验", tone: "warn" },
          { label: "领域专精能力", pct: 88, text: "推理底座 + 业务对齐", tone: "accent" },
          { label: "单百万 Token 成本", pct: 18, text: "压缩至原方案零头", tone: "good" }
        ],
        summary: String.raw`三板斧互不冲突：蒸馏先决定「多大的引擎」（参数量 $N$），微调决定「引擎往哪开」（任务行为），量化再给引擎「减重」（位宽 $b$），最后交给推理引擎的 Prefix Caching 和连续批处理把吞吐榨干。`,
        recommend: String.raw`- 严守顺序：**先蒸馏确定小模型 → 再在 FP16/BF16 下做业务微调 → 最后做部署量化**；
- 每完成一个阶段，都用同一套离线评估集测一遍准确率与 P99 延迟，防止误差叠加却找不到归因；
- 若仅需微调已蒸馏好的开源模型（如 DeepSeek-R1-Distill-8B），直接从第二步起步即可。`,
        avoid: String.raw`- 不要把顺序搞反——先量化成 INT4 再拿去做全量微调会因精度截断导致训练震荡（QLoRA 也只是冻结 4-bit 基座、在 BF16 上训旁路）；
- 切忌在项目第 1 周就三箭齐发，应该先跑通最简单基线拿到真实流量与评估集。`
      }
    ],
    caption: "Diátaxis 分诊心法：先问「坏在能力还是坏在资源」，再决定先翻开微调、量化还是蒸馏。"
  },
  sections: [
    {
      anchor: "Model preparation",
      title: "三板斧全景：能力、显存与延迟的影响矩阵",
      badge: "查表第 1 步 · 维度正交拆解",
      md: String.raw`左侧原文把这一大章概括为一句话：**Model preparation is the process of preparing the model for inference.** 别小看这句轻描淡写的话——它精准划出了推理工程的一条分水岭：

- **上线前（Model preparation）**：改变磁盘上的 **checkpoint 权重文件**（参数个数 $N$、参数数值 $W$、或单参数位宽 $b$），属于一次性离线投入；
- **上线后（Inference optimization）**：权重原封不动，靠调度器、KV Cache 管理和算子融合榨干 GPU（如 Continuous Batching、PagedAttention、Prefix Caching）。

抓住下面这个极简显存公式，三项技术各自改哪一项立刻一目了然：

$$M_{\text{weights}} = N \times b, \qquad t_{\text{decode}} \propto \frac{N \times b}{\text{HBM Bandwidth}}$$

1. **量化（Quantization）改 $b$**：保持 $N$ 不变，把每参数位宽从 16 bit 压成 8 bit 或 4 bit。显存和 Decode 权重搬运量直接降 $2\times\text{--}4\times$，但**单 token 的 KV Cache 不会自动变小**（除非额外量化 KV）。
2. **蒸馏（Distillation）改 $N$**：直接把 70B（80 层）换成一个全新的 8B（32 层）Student 模型。不仅权重缩 $8.75\times$，连 Prefill 计算量（FLOPs）和每 token KV Cache 体积也跟着一起塌缩。
3. **微调（Fine-tuning）改权重内容 $W$**：主要目标不是变小，而是把原本需要塞在 Prompt 里的领域规则与格式规范「烧录」进参数里；反而只有在省掉数千 token 冗长提示词时，才会附带降低 TTFT。`,
      viz: {
        type: "svg",
        title: "量化 vs 微调 vs 蒸馏：能力 · 显存 · 延迟 · 成本影响矩阵",
        sub: "一眼看清三种模型准备手段各自撬动什么指标，以及离线投入代价的量级差异。",
        svg: `<svg viewBox="0 0 640 278" role="img" aria-label="量化、微调与蒸馏在能力、显存、延迟与投入成本上的影响对比矩阵">
  <rect x="16" y="16" width="608" height="246" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <rect x="16" y="16" width="608" height="38" rx="10" fill="var(--fig-surface)"/>
  <line x1="16" y1="54" x2="624" y2="54" stroke="var(--fig-line)" stroke-width="1"/>
  <line x1="146" y1="16" x2="146" y2="262" stroke="var(--fig-line)" stroke-width="1"/>
  <line x1="258" y1="16" x2="258" y2="262" stroke="var(--fig-line)" stroke-width="1"/>
  <line x1="376" y1="16" x2="376" y2="262" stroke="var(--fig-line)" stroke-width="1"/>
  <line x1="498" y1="16" x2="498" y2="262" stroke="var(--fig-line)" stroke-width="1"/>

  <text x="81" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-ink)">改造手段</text>
  <text x="202" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-ink)">改动对象</text>
  <text x="317" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-ink)">领域/任务能力</text>
  <text x="437" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-ink)">显存与延迟</text>
  <text x="561" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-ink)">离线训练成本</text>

  <line x1="16" y1="124" x2="624" y2="124" stroke="var(--fig-line)" stroke-width="1"/>
  <line x1="16" y1="194" x2="624" y2="194" stroke="var(--fig-line)" stroke-width="1"/>

  <!-- Row 1: Quantization -->
  <rect x="28" y="68" width="106" height="40" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="81" y="86" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-a)">量化</text>
  <text x="81" y="102" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Quantization</text>

  <text x="202" y="84" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">每参数位宽 b</text>
  <text x="202" y="102" text-anchor="middle" font-size="11" fill="var(--fig-muted)">FP16 → FP8 / INT4</text>

  <rect x="272" y="70" width="90" height="22" rx="11" fill="var(--gate-soft)"/>
  <text x="317" y="85" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">持平 / 微降</text>
  <text x="317" y="108" text-anchor="middle" font-size="11" fill="var(--fig-muted)">不新增能力</text>

  <rect x="388" y="70" width="98" height="22" rx="11" fill="var(--done-soft)"/>
  <text x="437" y="85" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">权重 2×–4× 压缩</text>
  <text x="437" y="108" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Decode 带宽减负</text>

  <rect x="514" y="70" width="94" height="22" rx="11" fill="var(--done-soft)"/>
  <text x="561" y="85" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">极低（分钟级）</text>
  <text x="561" y="108" text-anchor="middle" font-size="11" fill="var(--fig-muted)">通常免重训 PTQ</text>

  <!-- Row 2: Fine-tuning -->
  <rect x="28" y="138" width="106" height="40" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="81" y="156" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-good)">微调</text>
  <text x="81" y="172" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Fine-tuning</text>

  <text x="202" y="154" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">权重数值 W</text>
  <text x="202" y="172" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Full / LoRA / QLoRA</text>

  <rect x="272" y="140" width="90" height="22" rx="11" fill="var(--done-soft)"/>
  <text x="317" y="155" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">定向大幅增强</text>
  <text x="317" y="178" text-anchor="middle" font-size="11" fill="var(--fig-muted)">风格/格式/领域</text>

  <rect x="388" y="140" width="98" height="22" rx="11" fill="var(--fig-surface)"/>
  <text x="437" y="155" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">基本不变</text>
  <text x="437" y="178" text-anchor="middle" font-size="11" fill="var(--fig-muted)">可省长 Prompt</text>

  <rect x="514" y="140" width="94" height="22" rx="11" fill="var(--gate-soft)"/>
  <text x="561" y="155" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">中等（小时~天）</text>
  <text x="561" y="178" text-anchor="middle" font-size="11" fill="var(--fig-muted)">LoRA 单卡可跑</text>

  <!-- Row 3: Distillation -->
  <rect x="28" y="208" width="106" height="40" rx="7" fill="var(--gate-soft)" stroke="var(--fig-c)" stroke-width="1.2"/>
  <text x="81" y="226" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-c)">蒸馏</text>
  <text x="81" y="242" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Distillation</text>

  <text x="202" y="224" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">参数总量 N</text>
  <text x="202" y="242" text-anchor="middle" font-size="11" fill="var(--fig-muted)">70B/671B → 8B</text>

  <rect x="272" y="210" width="90" height="22" rx="11" fill="var(--accent-soft)"/>
  <text x="317" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">小模型越级提升</text>
  <text x="317" y="248" text-anchor="middle" font-size="11" fill="var(--fig-muted)">逼近 Teacher 上限</text>

  <rect x="388" y="210" width="98" height="22" rx="11" fill="var(--done-soft)"/>
  <text x="437" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">全维度 5×–20×</text>
  <text x="437" y="248" text-anchor="middle" font-size="11" fill="var(--fig-muted)">权重+KV+算力齐降</text>

  <rect x="514" y="210" width="94" height="22" rx="11" fill="var(--fig-surface)"/>
  <text x="561" y="225" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">高（数天~数周）</text>
  <text x="561" y="248" text-anchor="middle" font-size="11" fill="var(--fig-muted)">需教师推理+重训</text>
</svg>`,
        caption: "记住三列核心区分：量化砍位宽 b、蒸馏砍参数量 N、微调改权重内容 W。"
      },
      readTip: "左侧目录页下方三张卡片（LLM fine-tuning / LLM quantization / LLM distillation）正好对应这里的三行，不必按目录顺序死读，按你当前的业务瓶颈直接跳进去即可。",
      pitfall: "最常见的误解是把「量化」和「蒸馏」当成一回事：量化不改变模型层数与注意力头数，因此不缩小 KV Cache 与 Prefill 计算图；蒸馏换了一个全新的小架构，才真正改写了模型的计算与显存基线。"
    },
    {
      title: "算一笔 70B 基线账：为什么三板斧在生产中常串联使用",
      badge: "查表第 2 步 · 串联路线与阅读顺序",
      md: String.raw`光看定性描述容易飘，我们拿一个真实的 **70B FP16 基线模型**（权重约 **140 GB**，单张 80 GB H100 都塞不下，必须双卡张量并行）算三笔账，感受每种改造的物理尺度：

| 方案 | 产出模型 | 权重显存 | 部署卡数（单卡 80GB / 24GB） | 解决的核心矛盾 |
|---|---|---|---|---|
| **基线** | 70B FP16 | ~140 GB | 至少 2×80GB | — |
| **只做量化** | 70B W4A16 (AWQ/GPTQ) | ~36 GB | 可塞进 **1×80GB** | 保留 70B 知识面，把双卡压成单卡、免去 TP 通信 |
| **只做蒸馏** | 8B FP16（70B 蒸馏出） | ~16 GB | 可塞进 **1×24GB** | 权重降 $8.75\times$、层数从 80→32、KV Cache 与算力同步骤降 |
| **蒸馏 + 微调 + 量化** | 8B 领域版 + W4A16 | **~4.2 GB** | 单张 24GB 留 ~18 GB 给 KV | 既有业务专精，又能在一张消费卡上撑起高并发批处理 |

### 推荐阅读顺序（按你当前任务选路）
- **想立刻把推理账单砍半 / 单卡塞下大模型**：先读下一篇 **<code>LLM quantization</code>**（性价比最高，往往几条命令就能验证）。
- **模型答得太泛、JSON 格式总坏、行业术语不准**：先读 **<code>LLM fine-tuning</code>**，重点先看「何时别微调」与「LoRA/QLoRA 演进」。
- **想把 DeepSeek-R1 这类大模型的强推理能力搬到 8B/14B 小模型上**：直接读 **<code>LLM distillation</code>**，看清软标签温度与 CoT 蒸馏为什么能以小博大。`,
      readTip: "读完本目录总览后，直接点左侧卡片进入目标子章；若你正在系统学习整本书，推荐顺序为：Quantization → Fine-tuning → Distillation（从零训练成本一路过渡到高训练投入）。",
      pitfall: "切记工程黄金法则：先用同一套评估集（Eval Set）把离线 Prompt / RAG 和现成量化版跑通，拿到真实吞吐和准确率基线，再去投入微调或蒸馏的训练算力。"
    }
  ],
  checks: [
    {
      q: "为什么把 70B 模型从 FP16 量化到 INT4 后，每 token 的 KV Cache 占用并没有跟着缩小 4 倍，而蒸馏成 8B 模型却能让 KV Cache 明显缩小？",
      a: String.raw`权重量化只改权重位宽 $b$，模型的层数 $L$、KV 头数 $n_{\text{kv}}$ 和头维度 $d_h$ 全部没变，所以默认 FP16 存储的 KV Cache 单 token 大小（$2 L n_{\text{kv}} d_h \cdot 2\text{ B}$）不变（需单独开启 KV 量化才会缩小）。而蒸馏直接换了一个层数更少、隐藏维度更窄的 Student 模型，$L$ 与 $n_{\text{kv}} d_h$ 同时下降，KV Cache 自然同步缩水。`
    },
    {
      q: "如果你的线上服务同时需要「领域微调」和「INT4 量化部署」，正确的先后顺序是什么？为什么？",
      a: String.raw`正确顺序是**先在高精度（BF16/FP16）或 QLoRA 框架下完成领域微调，再对合并后的模型做部署量化**。原因：微调需要细粒度梯度更新权重，直接把已量化成离散 4-bit 网格的权重拿去全量更新会导致梯度截断与震荡；且先微调后量化能让量化校准集直接贴合你微调后的目标业务分布。`
    },
    {
      q: "产品经理说「我们的客服机器人老记不住上周新发布的活动规则，安排微调一下吧」，你该怎么用本节框架回应？",
      a: String.raw`高频变动的事实信息属于「缺失上下文」而非「行为分布缺陷」，微调既慢又昂贵、下周改规则还得重训，而且容易产生幻觉。正确做法是用 **RAG 或工具调用**在推理时动态查库注入上下文，把微调留给稳定的输出风格、领域推理习惯和严格格式约束。`
    }
  ]
});
