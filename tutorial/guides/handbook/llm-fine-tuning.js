/* 伴读解说：LLM Inference Handbook · LLM fine-tuning */
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-preparation/llm-fine-tuning.md", {
  title: "LLM 微调演进手册：从 Prompt 到 LoRA/QLoRA，以及何时别碰微调",
  enTitle: "LLM fine-tuning",
  book: "LLM Inference Handbook",
  group: "hb-model-prep",
  groupLabel: "LLM Inference Handbook · 上线前模型处理",
  readMin: 13,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "Diátaxis · 框架选型与避坑清单",
  modelWhy: "微调在生产中最常见的坑，是还没验证 Prompt 与 RAG 就直接冲向高显存训练。把同一个 8B 开源模型当成一台逐级进化的定制机器——从零改权重的 Prompt/RAG 一路升级到 LoRA、QLoRA 与全量微调——每一步都算清显存账、数据账和线上运维账，你就知道该停在哪一级。",
  tldr: String.raw`微调通过继续训练更新模型权重，把领域专长、固定语气与结构化格式「固化」进参数；但它也把业务耦合到了特定基座版本。工程铁律是先跑通「评估集 → Prompt / RAG / 工具调用 → 量化复测」闭环，确认存在系统性失败后再动微调；大多数团队用 **LoRA / QLoRA** 在单张消费卡上即可逼近全量效果，并通过离线合并或 **Multi-LoRA** 优雅上线。`,
  crux: String.raw`**机器演进基线**：假设你要把一个 **8B 参数（BF16）开源模型**打造成医疗/法务结构化问答助手。全量微调仅静态训练状态（权重 + 主权重 + 梯度 + AdamW 动量）就要吃掉 **~128 GB 显存**，单张 80 GB GPU 都装不下——怎么沿着「Prompt → RAG → LoRA → QLoRA → Full FT」五级阶梯，按需投入最少资源拿到最稳产出？`,
  related: [
    { href: "ch/03-memory.html", label: "第 03 章 · 显存占用拆解" },
    { href: "ch/08-quantization.html", label: "第 08 章 · 量化原理（理解 QLoRA）" },
    { href: "ch/06-kernels.html", label: "第 06 章 · Kernel 融合与 Triton（理解 Unsloth）" },
    { href: "ch/13-serving.html", label: "第 13 章 · 服务工程与多租户路由" }
  ],
  glossary: [
    { en: "Full fine-tuning", zh: "全量微调", hint: "更新模型全部参数；混合精度 AdamW 静态显存约 16 B/参数，8B 模型轻松突破 128 GB。" },
    { en: "LoRA (Low-Rank Adaptation)", zh: "低秩适配", hint: "冻结原始权重 W，只训练旁路低秩矩阵乘积 BA（通常 <1% 参数），显存大幅锐减。" },
    { en: "QLoRA", zh: "量化低秩适配", hint: "将冻结基座压至 4-bit（如 NF4），仅用 BF16 训练 LoRA 旁路，8B 模型可塞进 12–16 GB 显卡。" },
    { en: "Multi-LoRA serving", zh: "多租户 LoRA 服务", hint: "显存只常驻一份共享基座权重，推理时按请求动态叠加不同业务线的轻量化 LoRA 适配器。" },
    { en: "Evaluation set", zh: "评估集", hint: "来自真实业务的固定回归考卷；没有它，根本无法判断微调是真变强还是只换了腔调。" },
    { en: "SFT / DPO / ORPO", zh: "监督微调 / 偏好对齐", hint: "SFT 教模型模仿标准答案，DPO/ORPO 用「好回答 vs 差回答」偏好对微调对齐与安全性。" },
    { en: "Base model lifecycle", zh: "基座生命周期", hint: "托管微调产物绑定底层基座，一旦厂商弃用基座（如 OpenAI 退役计划），模型必须迁移。" }
  ],
  heroViz: {
    type: "stepper",
    title: "8B 模型定制化五级阶梯演进（Prompt → RAG → LoRA → QLoRA → 全量微调）",
    sub: "围绕同一台 8B BF16 模型，逐级观察训练显存、数据门槛、推理延迟影响与架构 Diff。",
    steps: [
      {
        label: "v0 · Prompt + 结构化输出",
        svg: `<svg viewBox="0 0 640 148" role="img" aria-label="v0 Prompt工程与结构化输出架构图">
  <defs><marker id="ft-arr0" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/></marker></defs>
  <rect x="16" y="16" width="608" height="116" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <rect x="34" y="42" width="166" height="64" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="117" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-a)">长 System Prompt</text>
  <text x="117" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">规则 + Few-shot 示例</text>
  <line x1="200" y1="74" x2="244" y2="74" stroke="var(--fig-muted)" stroke-width="1.6" marker-end="url(#ft-arr0)"/>
  <rect x="248" y="38" width="166" height="72" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="331" y="67" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-ink)">冻结 8B 基座 W</text>
  <text x="331" y="87" text-anchor="middle" font-size="11" fill="var(--fig-muted)">零参数更新 · 16 GB 推理</text>
  <line x1="414" y1="74" x2="458" y2="74" stroke="var(--fig-muted)" stroke-width="1.6" marker-end="url(#ft-arr0)"/>
  <rect x="462" y="42" width="144" height="64" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="534" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-good)">Schema 约束解码</text>
  <text x="534" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">JSON / 工具调用校验</text>
</svg>`,
        metrics: [
          { label: "训练显存", value: "0 GB（无需训练）", tone: "good" },
          { label: "数据需求", value: "5–50 条高质量示例", tone: "good" },
          { label: "推理延迟影响", value: "长 Prompt 抬高 TTFT", tone: "warn" },
          { label: "回滚与跨模型迁移", value: "分钟级，极易迁移", tone: "good" }
        ],
        note: String.raw`**起点基线**：先不改一个权重！靠清晰指令、Few-shot 与 Structured Outputs 建立第一版评估集基线。只有在「Prompt 塞到几千 token 仍不稳定」或「每次请求 Prefill 成本过高」时，才往下一级走。`
      },
      {
        label: "v1 · RAG + 工具调用",
        svg: `<svg viewBox="0 0 640 148" role="img" aria-label="v1 RAG检索增强与工具调用架构图">
  <defs><marker id="ft-arr1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/></marker></defs>
  <rect x="16" y="16" width="608" height="116" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <rect x="34" y="34" width="144" height="36" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="106" y="56" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-a)">用户 Query</text>
  <rect x="34" y="80" width="144" height="38" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.2"/>
  <text x="106" y="103" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-warn)">向量库 / 实时 API</text>
  <line x1="178" y1="52" x2="236" y2="70" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ft-arr1)"/>
  <line x1="178" y1="99" x2="236" y2="80" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ft-arr1)"/>
  <rect x="240" y="38" width="174" height="72" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="327" y="67" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-ink)">拼接新鲜上下文</text>
  <text x="327" y="87" text-anchor="middle" font-size="11" fill="var(--fig-muted)">+ 冻结 8B 基座 W</text>
  <line x1="414" y1="74" x2="458" y2="74" stroke="var(--fig-muted)" stroke-width="1.6" marker-end="url(#ft-arr1)"/>
  <rect x="462" y="42" width="144" height="64" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="534" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-good)">可溯源事实回答</text>
  <text x="534" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">知识随时更新免重训</text>
</svg>`,
        metrics: [
          { label: "训练显存", value: "0 GB（仅索引构建）", tone: "good" },
          { label: "数据需求", value: "实时文档 / 数据库", tone: "good" },
          { label: "推理延迟影响", value: "+检索耗时 + 长 KV 占用", tone: "warn" },
          { label: "知识新鲜度", value: "秒级同步，无幻觉过时", tone: "good" }
        ],
        note: String.raw`**解决「缺少事实」**：文档每天更新、价格实时变动时，绝不要把事实硬塞进权重里。但 RAG 救不了「模型读完资料后依然不按行业逻辑推理、语气和格式总跑偏」——这时才轮到微调登场。`
      },
      {
        label: "v2 · LoRA（冻结基座 + 低秩旁路）",
        svg: `<svg viewBox="0 0 640 148" role="img" aria-label="v2 LoRA低秩旁路微调架构图">
  <defs><marker id="ft-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/></marker></defs>
  <rect x="16" y="16" width="608" height="116" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <rect x="34" y="52" width="76" height="44" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="72" y="78" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">输入 x</text>
  <line x1="110" y1="64" x2="170" y2="48" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ft-arr2)"/>
  <line x1="110" y1="84" x2="170" y2="100" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ft-arr2)"/>
  <rect x="174" y="28" width="214" height="40" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="281" y="52" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-muted)">冻结 BF16 基座 W (16 GB · 无梯度)</text>
  <rect x="174" y="80" width="214" height="40" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="281" y="104" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-a)">可训旁路 B·A (&lt;1% 参数 · ~50 MB)</text>
  <line x1="388" y1="48" x2="444" y2="66" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ft-arr2)"/>
  <line x1="388" y1="100" x2="444" y2="82" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ft-arr2)"/>
  <circle cx="462" cy="74" r="15" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="462" y="79" text-anchor="middle" font-size="15" font-weight="700" fill="var(--fig-good)">+</text>
  <line x1="477" y1="74" x2="508" y2="74" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ft-arr2)"/>
  <rect x="512" y="44" width="94" height="60" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="559" y="70" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-good)">W' = W+BA</text>
  <text x="559" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">可合并/热切换</text>
</svg>`,
        metrics: [
          { label: "8B 训练显存", value: "~20–24 GB（单卡 24G）", tone: "good" },
          { label: "数据需求", value: "1k–10k 高质量样本", tone: "accent" },
          { label: "推理延迟影响", value: "合并后 0 开销；动态挂载 ~5–15%", tone: "good" },
          { label: "单任务存储体积", value: "仅 ~50–200 MB 适配器", tone: "good" }
        ],
        note: String.raw`**主力甜点**：因为冻结了 99%+ 权重，优化器只需为不到 1% 的旁路参数维护 AdamW 动量，8B 显存从 ~128 GB 骤降到 **~20–24 GB**！更妙的是上线时可以把 $BA$ 直接加回 $W$ 实现零额外延迟，或在多租户场景共享 1 份基座按请求切换适配器。`
      },
      {
        label: "v3 · QLoRA（4-bit 基座 + BF16 旁路）",
        svg: `<svg viewBox="0 0 640 148" role="img" aria-label="v3 QLoRA 4-bit冻结基座与BF16旁路微调架构图">
  <defs><marker id="ft-arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/></marker></defs>
  <rect x="16" y="16" width="608" height="116" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <rect x="34" y="30" width="234" height="40" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="151" y="54" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-warn)">冻结 4-bit 基座 W (仅 ~4.5 GB)</text>
  <rect x="34" y="82" width="234" height="38" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="151" y="105" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-a)">可训 BF16 旁路 B·A (&lt;1.5 GB 状态)</text>
  <line x1="268" y1="50" x2="328" y2="50" stroke="var(--fig-warn)" stroke-width="1.5" marker-end="url(#ft-arr3)"/>
  <rect x="332" y="30" width="128" height="40" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="396" y="54" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">前/反向即时反量化</text>
  <line x1="460" y1="50" x2="504" y2="66" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#ft-arr3)"/>
  <line x1="268" y1="101" x2="504" y2="82" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ft-arr3)"/>
  <rect x="508" y="42" width="98" height="64" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="557" y="68" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-good)">消费卡可训</text>
  <text x="557" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8B 仅需 8–12G</text>
</svg>`,
        metrics: [
          { label: "8B 训练显存", value: "~8–12 GB（Colab/消费卡）", tone: "good" },
          { label: "训练吞吐代价", value: "因反量化慢 ~20–30%", tone: "warn" },
          { label: "效果 vs LoRA", value: "极接近（常 <1% 差距）", tone: "good" },
          { label: "Unlsoth 加成", value: "Triton 融合可再省显存", tone: "accent" }
        ],
        note: String.raw`**极限降显存**：把冻结基座进一步压成 4-bit（如 NF4 双重量化），8B 基座权重从 16 GB 缩到 ~4.5 GB，配合梯度检查点与 Unsloth 自定义 Triton 算子，甚至在免费 Colab T4 或单张 12 GB 显卡上就能训 8B 模型！`
      },
      {
        label: "v4 · 全量微调（Full FT）",
        svg: `<svg viewBox="0 0 640 148" role="img" aria-label="v4 全量微调显存与多卡分布式训练示意图">
  <rect x="16" y="16" width="608" height="116" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="34" y="42" font-size="12" font-weight="700" fill="var(--fig-ink)">8B 混合精度全量微调静态显存组成（未含激活值 ≈ 128 GB）</text>
  <!-- 4 blocks totaling 572px wide from x=34 to 606 -->
  <rect x="34" y="54" width="72" height="36" rx="4" fill="var(--fig-a)"/>
  <text x="70" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">BF16 16G</text>
  <rect x="110" y="54" width="142" height="36" rx="4" fill="var(--fig-c)"/>
  <text x="181" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">FP32 主权重 32G</text>
  <rect x="256" y="54" width="72" height="36" rx="4" fill="var(--fig-warn)"/>
  <text x="292" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">梯度 16G</text>
  <rect x="332" y="54" width="274" height="36" rx="4" fill="var(--fig-b)"/>
  <text x="469" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">AdamW 一阶/二阶动量 (FP32) 64G</text>
  <text x="34" y="114" font-size="11.5" fill="var(--fig-muted)">需多卡 FSDP / DeepSpeed ZeRO 分片训练；每个业务线独立产出完整 16 GB checkpoint，且更易发生灾难性遗忘</text>
</svg>`,
        metrics: [
          { label: "8B 静态训练显存", value: "~128 GB+（需多卡 FSDP）", tone: "bad" },
          { label: "数据需求", value: "数万 ~ 数十万高质量样本", tone: "bad" },
          { label: "推理延迟影响", value: "0 额外开销（原尺寸）", tone: "good" },
          { label: "主要风险", value: "易灾难性遗忘通用能力", tone: "bad" }
        ],
        note: String.raw`**终极重器**：只有在任务需要大面积重塑底层知识（如新增小语种、大规模代码库预训练、百万级 CoT 蒸馏）且手握多卡集群与海量高质量数据时，才值得动用全量微调。`
      }
    ],
    caption: "演进原则：能停在 v0/v1 绝不进 v2，能用 v2/v3（LoRA/QLoRA）搞定绝不上 v4（全量微调）。"
  },
  sections: [
    {
      anchor: "Where fine-tuning fits in the customization stack",
      title: "别一上来就训模型：定制化栈里的「四步验证闭环」",
      badge: "演进起点 · 止损闸门",
      md: String.raw`原文一开头就非常清醒地提醒：**微调会改写模型权重**，而 Prompt Engineering、Function Calling、Structured Outputs 全都是**运行时手段（Runtime techniques）**。这个本质差异在生产环境里意味着天壤之别：

- **运行时手段**：改一行提示词 10 秒上线、随时一键回滚、明天从 Llama 换成 Qwen 几乎无缝迁移；
- **微调**：训练几小时起、强绑定特定基座模型和分词器、升级基座时必须重训整套流水线。

因此原文给出了一套含金量极高的 **4 步实践闭环**：
1. **先用真实业务样本建评估集（Eval Set）**；
2. **把 Prompt、Few-shot 示例、检索（RAG）、工具调用与输出校验打磨到位**；
3. **用同一套评估集量化打分**；
4. **只有当残余错误是「系统性、跨大量请求反复出现」时，才把这些行为固化进微调权重**。

### 一个常被忽略的推理收益：用微调压缩超长 Prompt
如果为了哄好基座模型，你的每次请求都必须塞 **2,500 tokens 的规则 + 10 个 Few-shot 范例**，微调把这些规则「内化」进权重后，提示词可以缩减到 200 tokens——这不仅让格式更稳定，还直接大幅降低了每次请求的 **Prefill 算力账单与首字延迟（TTFT）**！`,
      readTip: "左侧这四步清单看着朴素，却是区分业余玩具和生产团队的分水岭。精读「stable, appears across many requests, and cannot be handled cleanly by prompts or retrieved context alone」这三个判断条件。",
      pitfall: "不要用微调去修补「偶尔出现的边缘 bug」或「还在剧烈变动的产品需求」——规则每周一改，你的训练流水线永远追不上产品文档。"
    },
    {
      anchor: "Common fine-tuning frameworks",
      title: "LoRA 矩阵拆解 + 四大开源微调框架实战选型",
      badge: "机器内核 · 低秩旁路与工具链",
      md: String.raw`原文介绍了四个最主流的开源微调框架，但先花 30 秒看懂它们都在卖力优化的核心引擎——**LoRA 与 QLoRA**，再对照选框架会清晰十倍。

### 为什么 LoRA 能把 8B 微调显存从 128 GB 打到 20 GB？
对于 Transformer 里的一个大投影矩阵 $W \in \mathbb{R}^{d \times d}$（以 Llama-3 8B 为例，$d = 4096$，单个矩阵就有 $4096 \times 4096 \approx 1678\text{ 万}$ 参数），LoRA 冻结原矩阵 $W$，只在旁边挂两个极瘦小的可训练矩阵 $A \in \mathbb{R}^{r \times d}$ 和 $B \in \mathbb{R}^{d \times r}$（常取秩 $r = 16$）：

$$h = W x + \frac{\alpha}{r} B A x$$

- **参数量骤缩**：$A$ 和 $B$ 加起来只有 $2 \times 4096 \times 16 = 13.1\text{ 万}$ 参数，仅占原矩阵的 **$0.78\%$（缩减 128 倍）**！
- **显存骤缩**：梯度和极其吃显存的 FP32 AdamW 一阶/二阶动量只针对这 $0.78\%$ 参数开辟；如果再把冻结基座 $W$ 用 **QLoRA** 压到 4-bit，整个 8B 训练直接跌破 12 GB。
- **线上部署灵活**：单业务上线直接离线计算 $W' = W + \frac{\alpha}{r}BA$ 合并成普通权重，**推理延迟增加精确为 0**；多租户 SaaS 则让 GPU 只存 1 份 16 GB 基座，按请求动态加载各客户几十 MB 的适配器（Multi-LoRA）。

### 四大开源微调框架一表选型

| 框架 | 核心亮点（原文依据） | 最适合谁 |
|---|---|---|
| **Axolotl** | YAML 声明式配置；支持全量/LoRA/QLoRA/ReLoRA/GPTQ；内置 FlashAttention、Liger kernel、sample packing 与 FSDP/DeepSpeed 多卡扩展 | 想专注数据与任务的标准生产团队 |
| **Unsloth** | 手写 Triton 自定义算子，实现 **2× 训练提速 + 最高 80% 显存节省**；兼容 vLLM / SGLang / MAX，支持 LoRA/QLoRA/DPO/ORPO | 单张消费卡或 Colab 资源受限的极速实验 |
| **Torchtune** | PyTorch 原生纯代码、组合优于继承、无黑盒抽象、强调可复现性与清晰训练循环 | 需要深度魔改训练逻辑的算法工程师与研究者 |
| **LLaMA Factory** | 支持 100+ 开源模型，提供零代码 **Web UI** + CLI；内置 SFT/PPO/DPO/ORPO/KTO 与 GaLore/DoRA/LongLoRA | 快速零代码上手，同时兼顾前沿对齐方法验证 |`,
      viz: {
        type: "svg",
        title: "LoRA 低秩旁路拆解（W + BA）与两种上线部署模式",
        sub: "以 8B 模型 4096×4096 线性层（秩 r=16）为例：可训练参数缩小 128 倍，且支持零开销合并或 Multi-LoRA 共享基座。",
        svg: `<svg viewBox="0 0 640 272" role="img" aria-label="LoRA 低秩矩阵拆解 W+BA 维度对比以及离线合并与多租户动态挂载部署示意图">
  <defs><marker id="ft-marr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/></marker></defs>
  <rect x="16" y="16" width="608" height="240" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>

  <!-- Left Panel: Matrix Decomposition -->
  <text x="34" y="40" font-size="12.5" font-weight="700" fill="var(--fig-ink)">① 单层低秩拆解 (d = 4096, r = 16)</text>

  <!-- Frozen W square -->
  <rect x="38" y="60" width="124" height="124" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="100" y="114" text-anchor="middle" font-size="13" font-weight="700" fill="var(--fig-muted)">冻结原权重 W</text>
  <text x="100" y="134" text-anchor="middle" font-size="11" fill="var(--fig-muted)">4096 × 4096</text>
  <text x="100" y="152" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">16.78M 参数</text>

  <text x="179" y="128" text-anchor="middle" font-size="18" font-weight="700" fill="var(--fig-ink)">+</text>

  <!-- Matrix B (tall & thin: 4096 x 16) -->
  <rect x="196" y="60" width="32" height="124" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="212" y="118" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-a)">B</text>
  <text x="212" y="136" text-anchor="middle" font-size="11" fill="var(--fig-a)">d×r</text>

  <text x="241" y="126" text-anchor="middle" font-size="14" font-weight="700" fill="var(--fig-a)">×</text>

  <!-- Matrix A (short & wide: 16 x 4096) -->
  <rect x="254" y="106" width="114" height="32" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="311" y="126" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fig-good)">A (r × d)</text>

  <!-- Summary pill under B*A -->
  <rect x="196" y="196" width="172" height="44" rx="7" fill="var(--accent-soft)"/>
  <text x="282" y="215" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-a)">仅训 0.13M 参数 (0.78%)</text>
  <text x="282" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">初始化 B=0，起步等价原模型</text>

  <text x="100" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">无梯度 · 无优化器状态</text>

  <!-- Vertical Divider -->
  <line x1="386" y1="30" x2="386" y2="244" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="4 3"/>

  <!-- Right Panel: Two Deployment Paths -->
  <text x="404" y="40" font-size="12.5" font-weight="700" fill="var(--fig-ink)">② 两种线上部署路径</text>

  <!-- Path A: Merge -->
  <rect x="404" y="56" width="204" height="78" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="418" y="77" font-size="12" font-weight="700" fill="var(--fig-good)">路径 A：离线合并 (单业务)</text>
  <text x="418" y="98" font-size="11" fill="var(--fig-ink)">直接算 W' = W + (α/r)·BA 落盘</text>
  <text x="418" y="118" font-size="11" font-weight="600" fill="var(--fig-good)">→ 线上推理 0 额外延迟！</text>

  <!-- Path B: Multi-LoRA -->
  <rect x="404" y="148" width="204" height="92" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.2"/>
  <text x="418" y="169" font-size="12" font-weight="700" fill="var(--fig-warn)">路径 B：Multi-LoRA (多租户)</text>
  <text x="418" y="189" font-size="11" fill="var(--fig-ink)">显存只驻留 1 份 16G 共享基座</text>
  <rect x="418" y="199" width="54" height="26" rx="5" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="445" y="216" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">法务 A</text>
  <rect x="479" y="199" width="54" height="26" rx="5" fill="var(--surface)" stroke="var(--fig-c)"/>
  <text x="506" y="216" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">医疗 B</text>
  <rect x="540" y="199" width="54" height="26" rx="5" fill="var(--surface)" stroke="var(--fig-good)"/>
  <text x="567" y="216" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">代码 C</text>
</svg>`,
        caption: "左侧看懂参数为何缩减 128 倍，右侧看懂为什么 vLLM / SGLang 能在单卡上同时服务上百个微调租户。"
      },
      readTip: "左侧随后依次展开 Axolotl、Unsloth、Torchtune、LLaMA Factory 四个框架的小节；对照上面的选型表按团队画像直接锁定 1 个主框架精读即可，不必逐条背诵特性清单。",
      pitfall: "很多团队忽略了原文框架节末尾的那段提示：动手自己训之前，先去 Hugging Face 搜一圈官方或社区已经微调好的指令/领域变体，拿你的评估集测一下——往往直接就能拿到 85 分基线，省下数天数据清洗和调参成本。"
    },
    {
      anchor: "Fine-tuning through a hosted provider",
      title: "托管 API 微调的隐性成本：供应商锁定与基座退役风险",
      badge: "运维视角 · 生命周期治理",
      md: String.raw`托管微调（上传 JSONL 给 API 厂商、几小时后拿到一个专属 model ID）表面上看最省心，不需要管 GPU 集群和分布式训练；但原文举了一个极其真实的行业警示案例：

> **OpenAI 自助微调更新**：2026 年 5 月 7 日起新组织无法再创建自助微调任务，现有活跃客户仅能创建至 2027 年 1 月 6 日，已有微调模型也只能运行到其底层基座模型被弃用为止。

这背后暴露的是一条普适的架构原则：**托管微调模型不是「一劳永逸的私有资产」，而是绑在外部基座生命周期上的「易耗生产制品」**。一旦底层基座退役或定价策略调整，你无法把权重下载下来迁到自建集群，只能重新用原始数据在新基座上从头适配与评测。

### 生产治理三件套（无论自建还是托管都必做）
1. **资产留存**：训练数据集、数据清洗脚本与 Prompt 模板必须进版本控制，永远不只留一个线上 model ID；
2. **固定回归考卷**：把评估集独立保存，基座升级或切开源权重时 10 分钟内跑出新旧模型对比分；
3. **逃生预案**：提前验证同体量开源模型 + LoRA 在你评估集上的分数，确保不被单一供应商卡脖子。`,
      readTip: "左侧这一节很短但含金量极高，核心观点在最后一段：「treat a fine-tuned hosted model as a maintained production artifact」。",
      pitfall: "把线上用户日志直接喂给托管 API 微调前，务必确认数据脱敏（PII）和合规条款；同时别把「微调模型 ID」硬编码在业务代码里，抽象出路由层方便基座退役时平滑切流。"
    },
    {
      anchor: "FAQs",
      title: "工程高频五问：推理 vs 微调、何时避坑、数据量与卡的硬门槛",
      badge: "速查验证 · 边界问答",
      md: String.raw`原文最后五个 FAQ 几乎涵盖了团队评审微调立项时会被追问的全部尖锐问题，我们把它们压缩成五条硬核判定标准：

1. **微调 vs 推理（本质差在哪）**：推理是「只读权重 + 单次前向传播」（毫秒~秒级），微调是「多轮反向传播 + 改写权重产出新 checkpoint」（分钟~天级）。
2. **微调 vs Prompt 工程（什么时候切换）**：Prompt 适合早期探索、快速迭代；当你发现「规则怎么写模型还是有 15% 概率不听话」，或者长 Prompt 让推理账单暴涨，再把稳定模式沉淀到微调里。
3. **三大劝退信号（When to avoid fine-tuning）**：
   - **缺实时/常变事实** → 上 RAG 或工具调用，别靠微调背会过期的事实；
   - **没有可靠评估集** → 盲训只能凭感觉看几条样本，极易把模型训偏还不自知；
   - **部署栈与基座未定型** → 短期内还准备换模型家族或供应商，先把逻辑留在可移植的运行时层。
4. **到底要多少数据**：**质量远大于数量**。清洗干净、逻辑一致的 **1,000–5,000 条**黄金样本，效果常常完胜 10 万条充满格式噪声与矛盾答案的爬虫数据；复杂垂直领域才需要数万到数十万条。
5. **需要多强的 GPU**：全量微调才需要多张大显存数据中心卡；用 Unsloth / Axolotl / LLaMA Factory 跑 **LoRA / QLoRA**，单张消费级 GPU（如 RTX 4090 24 GB）甚至 Colab 免费卡就能训 7B–14B 模型。`,
      readTip: "左侧第一个 FAQ 的对比表非常适合给非算法同事科普「为什么一次微调不能像发一次 API 请求那样 3 秒完成」；重点精读第三个 FAQ（When should I avoid fine-tuning?），逐条对照自己手头的项目。",
      pitfall: "SFT 微调里最隐蔽的翻车点是「数据污染与分布崩塌」：如果训练集里 100% 都是极短的 JSON 回答且没混入少量通用指令样本，微调完的模型虽然会按格式输出，却可能丧失基本的拒答安全性和多轮对话能力（灾难性遗忘）。常规经验是在领域数据中混入 5%–15% 高质量通用回放数据。"
    }
  ],
  checks: [
    {
      q: "为什么 8B 参数模型做 BF16 推理只要 ~16 GB 显存，做全量微调却轻松吃掉 128 GB+？LoRA 和 QLoRA 分别把哪一块显存砍掉了？",
      a: String.raw`推理只需存 BF16 权重（2 B/参数 ≈ 16 GB）和 KV Cache；混合精度全量微调还要额外保存 FP32 主权重（4 B）、梯度（2 B）和 AdamW 一阶/二阶动量（8 B），仅静态状态就高达 $16\text{ B/参数} \approx 128\text{ GB}$（还不算前向激活）。**LoRA** 冻结基座权重，把梯度与优化器状态只留给 <1% 的旁路参数（静态显存骤降到 ~17–18 GB）；**QLoRA** 再把那份冻结基座从 BF16（16 GB）压成 4-bit（~4.5 GB），让 8B 微调得以塞进 12 GB 消费卡。`
    },
    {
      q: "线上客服系统需要「严格按公司法务话术模板回复」，同时还要「准确引用每天上午更新的促销活动规则」。你会怎么组合设计？",
      a: String.raw`把两件事拆开各司其职：**稳定的法务话术风格与拒答规范**用 LoRA 微调固化进模型权重（或先用短评估集验证 Prompt 是否足够）；**每天更新的促销活动规则**绝对不能靠微调记忆，而是通过 **RAG / 工具调用**在推理时动态检索最新规则拼入上下文。`
    },
    {
      q: "如果公司有 50 个企业客户，每个客户都用私有工单数据在同一个 8B 基座上训了专属 LoRA 适配器，线上部署应该离线合并成 50 个完整模型还是使用 Multi-LoRA 动态加载？",
      a: String.raw`应该用 **Multi-LoRA 动态加载**。离线合并会产出 $50 \times 16\text{ GB} = 800\text{ GB}$ 的完整权重，根本无法在少量 GPU 上同时热驻留；而 Multi-LoRA 在显存里只需常驻 **1 份 16 GB 共享基座**，50 个客户适配器加起来才 ~2–5 GB，推理引擎（如 vLLM / SGLang）按请求租户 ID 动态叠加对应 $BA$ 旁路，只付出极小的算子开销就能换来几十倍的显存利用率。`
    }
  ]
});
