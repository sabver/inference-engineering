window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/prompt-engineering.md", {
  title: "推理视角看 Prompt 工程：显存账、TTFT 与前缀缓存",
  enTitle: "Prompt engineering",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 11,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  secondaryModelLabel: "推理系统 · 显存与延迟账本",
  modelWhy: "网上绝大多数 Prompt 教程只教“怎么写话术”；这篇手册的独特价值在于把 Prompt 放回推理引擎里审视——它同时决定 Prefill 延迟、KV Cache 并发上限与 Prefix Caching 命中率。用 Diátaxis 操作指南 + 场景权衡台，最能直接指导线上排布。",
  tldr: String.raw`Prompt 不只是给模型看的“文案”，它是**权重冻结后的运行时控制面**，更是直接敲打 GPU 账单的开关：**输入多 2,000 个多余 token，既拖慢首字延迟（TTFT），又在并发请求里吃掉几十 GB 的 KV Cache 显存；而把静态前缀和动态输入排反顺序，能直接让 Prefix Caching 命中率归零。**`,
  crux: String.raw`两条语义完全等价的提示词模板，仅仅因为把「当前时间 / 请求 ID」放到了 System Prompt 开头还是末尾，线上 **TTFT 就能相差 5～8 倍**——这就是用推理系统视角写 Prompt 的威力。`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 显存与 Prefix Caching" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · Prefill TTFT 与 Decode 延迟" },
    { href: "ch/09-batching.html", label: "第 9 章 · 长上下文如何挤压并发吞吐" }
  ],
  glossary: [
    { en: "Prefill", zh: "预填充阶段", hint: "一次性并行处理整个输入 Prompt 并写满初始 KV Cache，直接决定 TTFT" },
    { en: "KV Cache", zh: "键值缓存", hint: "保存历史 token 的注意力 K/V 向量，随 Prompt 长度线性增长并占据显存大头" },
    { en: "Prefix Caching", zh: "前缀缓存复用", hint: "多个请求共享相同开头的 token 序列时直接复用已算好的 KV 块，省掉重复 Prefill" },
    { en: "Assistant Prefilling", zh: "助手回复预填", hint: "开发者手动塞入一段 assistant 开头（如 `{`），让自回归模型顺着往下续写" },
    { en: "Few-shot Prompting", zh: "少样本提示", hint: "在指令后附带若干输入-输出示范样例，换取更高格式一致性与额外 token 开销" },
    { en: "Chain-of-Thought (CoT)", zh: "思维链提示", hint: "诱导模型先输出中间推理步骤再给答案，用更长的 Decode 延迟换复杂推理准确率" }
  ],
  heroViz: {
    type: "decision",
    title: "Prompt 工程 × 推理性能权衡决策台",
    sub: "按生产场景切换，直看「怎么排布最省算力」与「最容易踩的性能暗坑」。",
    choices: [
      {
        label: "1. Prefix Cache 友好排布",
        metrics: [
          { label: "Prefill 复用率", value: "可达 80%–95%", tone: "good" },
          { label: "TTFT 收益", value: "降低 3×–10×", tone: "accent" },
          { label: "改动成本", value: "零模型改动", tone: "good" }
        ],
        summary: String.raw`Prefix Caching（如 vLLM APC / SGLang RadixAttention）严格按**从第 1 个 token 开始的连续完全匹配**命中。只要前面出现 1 个变动 token，后面所有内容都要从头重算 Prefill！`,
        recommend: String.raw`严格按「**越稳定越靠前**」排布：` + "`System Prompt`" + String.raw` → ` + "`工具 Schema`" + String.raw` → ` + "`固定 Few-shot`" + String.raw` → ` + "`共享文档`" + String.raw` → ` + "`动态时间戳 + 当前 User 问题`" + String.raw`。`,
        avoid: String.raw`绝不要在 System Prompt 第一行插 ` + "`Current time: 2026-12-05 14:23:09`" + String.raw` 或随机 ` + "`trace_id`" + String.raw`——这一个字段就能把整条集群的前缀缓存打穿成 0% 命中。`
      },
      {
        label: "2. Few-shot 样例 vs 微调边界",
        metrics: [
          { label: "迭代速度", value: "秒级改模板", tone: "good" },
          { label: "显存代价", value: "每请求线性增长", tone: "warn" },
          { label: "切换微调信号", value: "样例堆到数千 tok", tone: "c" }
        ],
        summary: String.raw`Zero-shot 省 token 但格式易漂；Few-shot 能显著拉齐输出风格，但每个请求都要反复背负样例长度——如果没命中前缀缓存，等于反复为同一套说明书付 Prefill 算力费。`,
        recommend: String.raw`按「Zero-shot → 1~3 个高覆盖度静态 Few-shot（放前缀吃缓存）→ 仍不稳或 Prompt 过长时再 Fine-tuning 固化进权重」三步演进。`,
        avoid: String.raw`不要往单次请求里塞几十条雷同样例；更不要每次请求随机打乱 Few-shot 顺序（会顺带破坏 Prefix Caching！）。`
      },
      {
        label: "3. 多轮对话历史膨胀治理",
        metrics: [
          { label: "模型视角", value: "历史=普通输入token", tone: "accent" },
          { label: "核心瓶颈", value: "KV 显存与并发数", tone: "bad" },
          { label: "常用手段", value: "截断/摘要/前缀缓存", tone: "good" }
        ],
        summary: String.raw`模型本身没有“跨请求记忆”——每续一轮对话，应用都要把前几轮全部 ` + "`user`" + String.raw` + ` + "`assistant`" + String.raw` 拼回输入。长对话会按轮次呈二次方累积总处理 token 数。`,
        recommend: String.raw`短会话依赖 Prefix Caching 增量只算最新一轮；超长会话结合滑动窗口截断、周期性摘要压缩，或在低成本层开启 KV Cache Offloading。`,
        avoid: String.raw`不要在每一轮都微调或重写早期历史消息内容——一旦改动中间某一轮，其后所有轮次的 Prefix Cache 会全部失效重算。`
      },
      {
        label: "4. Assistant Prefilling 与 CoT",
        metrics: [
          { label: "Prefilling 代价", value: "几乎零额外延迟", tone: "good" },
          { label: "CoT 代价", value: "拉长 Decode 步数", tone: "warn" },
          { label: "格式强保障", value: "仍需约束解码", tone: "accent" }
        ],
        summary: String.raw`**Assistant Prefilling**（预填 ` + "`{`" + String.raw` 或 ` + "`{\"answer\":`" + String.raw`）利用自回归续写本能绕过开场废话；**CoT** 让模型先写推导再答，大幅提准但把算力成本从便宜的 Prefill 转移到了昂贵的逐 token Decode。`,
        recommend: String.raw`数学/逻辑/复杂决策按需开 CoT，并在前端过滤只返最终结论；轻量去废话可用 Assistant Prefilling。`,
        avoid: String.raw`不要对简单分类或高频低延迟接口无脑开长 CoT；也不要假设所有闭源 API 都一致支持 Assistant Prefilling（部分推理模型禁止预填助手消息）。`
      }
    ]
  },
  sections: [
    {
      anchor: "What is prompt engineering?",
      title: "重新定义 Prompt：不是写作文，是给无状态函数传参",
      badge: "心智校准 · 运行时接口",
      md: String.raw`原文开篇用了一个极简对比：` + "`Summarize this article.`" + String.raw` vs 三条具体要求（3 条要点、聚焦技术洞察、禁止营销语气）。这背后藏着一个工程事实：

在大模型推理期间，**权重参数 $W$ 完全冻结**。模型本质上是一个庞大的条件概率采样器 $P(y \mid x; W)$——它不知道你的业务背景、下游数据结构和语气边界，你没写进输入 $x$ 的约束，它就只能按预训练统计先验“猜”。

因此，把 Prompt 工程当作**接口契约设计**来写：每一句都应明确回答三件事之一——① 做什么任务（Task）、② 输出什么形态（Format）、③ 绝对不能做什么（Constraints）。`,
      readTip: "左侧这节很轻快，1 分钟扫完即可；把精力重点留给下一节「Why prompt engineering matters for inference」。"
    },
    {
      anchor: "Why prompt engineering matters for inference",
      title: "算一笔推理硬件账：多写 2,000 个 Prompt Token 代价多大？",
      badge: "核心账本 · TTFT × KV Cache × Prefix",
      md: String.raw`这是全文最值得精读的一节。原文把 Prompt 对推理系统的影响拆成了 4 根支柱——我们替它补上**具体可算的数字账**（以 Llama-3-70B、BF16 精度为例，每 token 的 KV Cache 占用为 $2 \times 80\text{ 层} \times 8\text{ KV头} \times 128\text{ 维} \times 2\text{ B} = 320\text{ KiB}$）：

| 维度 | 若每条请求多出 2,000 个冗余 Prompt Token | 系统级连锁反应 |
|---|---|---|
| **Prefill 算力与 TTFT** | 多算 $2000$ token 的 QKV/MLP 矩阵乘 + 注意力 | 首字响应明显变慢；高并发下 Prefill 抢占 Decode 造成卡顿 |
| **KV Cache 显存账** | 单请求多占 $2000 \times 320\text{ KiB} \approx \mathbf{625\text{ MiB}}$ | 32 并发就吃掉 **~19.5 GiB** 显存，直接把单卡/多卡最大并发腰斩！ |
| **API / 算力账单** | 输入 token 计费随长度线性暴涨 | 百万次调用下，精简模板比换便宜硬件来得更快 |
| **系统可靠性** | 脏上下文稀释注意力、格式飘移 | 下游解析失败触发重试，把总负载再乘以 $2\times$ |

更致命的是 **Prompt 排布顺序与 Prefix Caching 的生死关系**——看下面这张对比图，一眼看穿线上最常见的“缓存失血”反模式：`,
      viz: {
        type: "svg",
        title: "同样 2,500 tokens 的 Prompt：排布顺序决定 Prefix Cache 命中 0% 还是 92%",
        sub: "Prefix Cache 要求从第 1 个 token 起逐字一致；任何动态字段只要放错位置，后续几千 token 全部被迫重算。",
        svg: `<svg viewBox="0 0 640 272" role="img" aria-label="对比动态字段放开头导致 Prefix Cache 命中 0% 与静态前缀放开头命中 92% 的 Prefill 延迟差异">
          <!-- 上半部：反模式 -->
          <rect x="18" y="16" width="604" height="108" rx="10" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.4"/>
          <text x="32" y="38" font-size="12" font-weight="600" fill="var(--fig-bad)">反模式：把变动字段放最前（Prefix Cache 命中 0%，2500 tok 全重算）</text>

          <!-- token 条：总宽 576 (x=32..608) -->
          <rect x="32" y="50" width="62" height="36" rx="5" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.5"/>
          <text x="63" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">时间戳</text>
          <text x="63" y="80" text-anchor="middle" font-size="11" fill="var(--fig-bad)">变动!</text>

          <rect x="98" y="50" width="286" height="36" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="4 3"/>
          <text x="241" y="72" text-anchor="middle" font-size="11" fill="var(--fig-ink)">System Prompt (1500 tok) · 缓存失效重算</text>

          <rect x="388" y="50" width="142" height="36" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="4 3"/>
          <text x="459" y="72" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Few-shot (800 tok)</text>

          <rect x="534" y="50" width="74" height="36" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="4 3"/>
          <text x="571" y="72" text-anchor="middle" font-size="11" fill="var(--fig-ink)">User 200</text>

          <text x="32" y="109" font-size="11" fill="var(--fig-bad)">第 1 个 token 就失配 → GPU 每次必须满载 Prefill 全部 2500 tokens（TTFT 高，吞吐低）</text>

          <!-- 下半部：黄金排布 -->
          <rect x="18" y="142" width="604" height="114" rx="10" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
          <text x="32" y="164" font-size="12" font-weight="600" fill="var(--fig-good)">黄金排布：静态前缀置顶 + 动态查询置底（Prefix Cache 命中 92%，仅算 200 tok）</text>

          <rect x="32" y="176" width="296" height="36" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
          <text x="180" y="198" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">System Prompt (1500 tok) · KV 直接复用</text>

          <rect x="332" y="176" width="164" height="36" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
          <text x="414" y="198" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Few-shot (800 tok) · 复用</text>

          <rect x="500" y="176" width="108" height="36" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="554" y="192" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">时间戳+User</text>
          <text x="554" y="206" text-anchor="middle" font-size="11" fill="var(--fig-a)">仅算 200 tok</text>

          <!-- 括号说明 -->
          <line x1="32" y1="224" x2="496" y2="224" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="264" y="242" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">前 2300 tokens 零计算直接命中缓存（KV 跨请求共享）</text>
          <text x="554" y="242" text-anchor="middle" font-size="11" fill="var(--fig-a)">TTFT 锐减</text>
        </svg>`,
        caption: "很多 RAG / Agent 系统的 TTFT 优化第一招甚至不用换引擎——先把模板里的动态变量挪到 Prompt 末尾，再检查 KV Cache 前缀命中率。"
      },
      readTip: "重点对照原文四个小节（Token usage / KV cache / Model reliability / Runtime control layer），体会「不改权重却能实时改行为」的弹性与成本交换。",
      pitfall: "除了时间戳和 Request ID，另一个隐蔽的缓存杀手是**按用户动态注入用户名/权限列表到 System Prompt 顶部**；应将全局共享规则放最前，用户画像与检索内容放靠后的消息块中。"
    },
    {
      anchor: "Prompt roles",
      title: "拆穿角色幻觉：System / User / Assistant 进 GPU 后全是同一串 Token",
      badge: "机制解构 · Chat Template 与 Prefilling",
      md: String.raw`现代 API 把输入分成 ` + "`system`" + String.raw`、` + "`user`" + String.raw`、` + "`assistant`" + String.raw` 三种角色，但在模型内部**并不存在三个不同的神经网络入口**——推理框架会用模型的 **Chat Template**（例如特殊标记 ` + "`<|im_start|>system`" + String.raw` / ` + "`<|im_end|>`" + String.raw`）把它们拼成**一条扁平的连续 token 序列**送进 Transformer！

认清这一点后，原文里两个工程技巧瞬间豁然开朗：
1. **多轮对话的成本本质**：把过去 10 轮 ` + "`assistant`" + String.raw` 回复放回 ` + "`messages`" + String.raw` 数组里，对引擎来说就是把输入变长了 10 轮——所以长对话必须配合截断、摘要、Prefix Caching 或 KV Cache Offloading。
2. **Assistant Prefilling（回复预填）为什么管用**：因为模型是纯自回归的，它**分辨不出 ` + "`assistant`" + String.raw` 角色里的开头字符是自己上一毫秒吐的，还是开发者硬塞进去的**！当你预填 ` + "`{\"issues\": [`" + String.raw` 时，模型只能被迫沿着合法 JSON 语法继续往后补全，彻底跳过“好的，以下是你要的 JSON：”这类废话。`,
      readTip: "重点看原文 `Injected by developers` 中的 JSON 预填代码示例，以及紧随其后的 `:::note` 兼容性提示。",
      pitfall: "Assistant Prefilling 有两大失效边界：① 部分思考型/推理模型或云厂商 API 会禁用或改写末尾的 `assistant` 消息；② 预填只能强行定好“开头”，挡不住模型写到一半格式崩坏——强契约场景仍需 Constrained Decoding。"
    },
    {
      anchor: "Practical tips for better prompts",
      title: "生产级 Prompt 编写四步检查清单",
      badge: "操作菜谱 · 写清 / 定型 / 瘦身 / 回归",
      md: String.raw`把原文的四条实用建议翻译成上线前可执行的 Code Review 清单：

1. **显式化（Be explicit）**：写明受众、粒度、长度上限与负面约束（例如“3 条要点、每条不超过 30 字、不要解释过程”），别让模型靠猜填补空白；
2. **提前声明输出结构（Specify output format）**：哪怕开了 Structured Outputs，在 Prompt 里写清每个字段的业务语义（例如 ` + "`confidence`" + String.raw` 必须是 0~1 的浮点数而非百分数）依然能显著提升语义准确率；
3. **保持单任务聚焦（Keep prompts focused）**：把 5 个互相打架的分支规则堆进 4,000 字巨型 Prompt，既烧 Prefill/KV 显存，又会导致“中间遗忘”与指令冲突——复杂流程应拆成多步管道或路由；
4. **模板版本化与评测回归（Test variations）**：把 Prompt Template 像代码一样纳入 Git 版本管理，每次改动跑固定评测集，防止“修好 A 样本、搞崩 B 样本”。`,
      readTip: "这节最后一段把 Prompt 与 Structured Outputs、Tool Calling、Fine-tuning 串成了组合拳——不要把单一技巧用到极限才想起换工具。"
    },
    {
      anchor: "What are zero-shot, one-shot, and few-shot prompting?",
      title: "Zero / One / Few-shot：每加一个样例都在用显存换确定性",
      badge: "策略选型 · 样例投入产出比",
      md: String.raw`原文的对比表非常直观，再补一条**推理工程视角的选型经验**：

- **Zero-shot（0 样例）**：最省输入 token，优先用于模型已经非常熟练的通用任务（翻译、常规摘要、常识问答）。
- **One-shot（1 样例）**：性价比往往最高！很多时候模型并不是不会做，而是不知道你要什么输出风格/分隔符；给 **1 个标杆样例**就能把格式合规率从 70% 拉到 95%，且 token 开销极小。
- **Few-shot（3–8 样例）**：用于边界模糊的分类、专有行业术语映射。**关键细节**：尽量把样例覆盖“典型正例 + 易错边界例 + 拒识例”，并把它们**固定在 Prompt 前半段**以吃满 Prefix Caching。`,
      readTip: "读左侧三段情感分类示例，体会 Few-shot 如何在不增加长篇规则解释的情况下，靠模式匹配教会模型输出格式。",
      pitfall: "Few-shot 并非越多越好：样例之间如果风格不统一或标签有噪声，模型会精准学到你的噪声；且当样例膨胀到数千 token 仍不够稳时，每条请求都在白烧显存，说明该切去微调了。"
    },
    {
      anchor: "What are the differences between prompt engineering and fine-tuning?",
      title: "什么时候该停止死磕 Prompt，转向 Fine-tuning？",
      badge: "架构决策 · 提示词 vs 微调",
      md: String.raw`原文给出了极其清晰的切换判据：Prompt 改的是**每次请求的输入**（零训练门槛、迭代最快），Fine-tuning 改的是**模型权重**（一次训练、推理期永久减负）。

当你在线上撞到以下 4 个信号之一，就别再继续堆 Prompt 了：
1. **Prompt 已经膨胀成“巨型说明书”**（如每次都要塞 3,000+ token 的规则与样例），靠 Fine-tuning 把规则内化进权重后，单次请求输入可砍掉 80%，用小模型（如 8B）就能打平大模型 + 长 Prompt 的效果；
2. **领域私有知识或特殊语法**不在基座模型预训练分布内（注意：高频变化的事实知识应该用 **RAG**，稳定的风格/格式/领域范式才适合 **Fine-tuning**）；
3. **百万级请求下的极致一致性与低延迟要求**，Prompt 边际收益已经见顶。`,
      readTip: "记住原文底部的三阶生产路径：1. 先调 Prompt → 2. 补 Few-shot → 3. 摸到天花板再微调——别一上来就盲目拉卡训模型。"
    },
    {
      anchor: "What is Chain-of-Thought (CoT) prompting?",
      title: "思维链（CoT）的隐藏账单：把质量换成了昂贵的 Decode Token",
      badge: "权衡分析 · 准确率 vs 延迟成本",
      md: String.raw`Jason Wei 等人（2022）提出的 CoT 证明了让模型“把解题步骤写出来”能大幅拉升数学与逻辑推理准确率。本质上，Transformer 每生成一个 token 才做一次固定深度的前向计算——**CoT 相当于把草稿纸塞回上下文，让模型用更多步前向传播（Test-time Compute）换更深的推理深度**。

但在推理系统账本上，这笔账很贵：
- CoT 增加的是 **Output tokens（Decode 阶段）**，而不是 Input tokens（Prefill 阶段）；
- Decode 受 HBM 显存带宽限制、必须逐字串行，1 个输出 token 的真实延迟与成本往往是 1 个输入 token 的 **3～5 倍以上**；
- 如果产品只需要最终结论（例如风控标签），服务端还要额外承担隐藏推理过程的截断、解析与流式过滤开销。`,
      readTip: "结合左侧 Figure 1 对比标准提示与 CoT 的输出长度差异，思考你的业务能否承受额外的端到端延迟。",
      pitfall: "不要在延迟预算严格（如 <300ms 实时补全或简单意图路由）的场景里盲目加 `Let's think step by step`——它可能让平均响应时间翻 5 倍，而准确率只涨了 0.3%。"
    },
    {
      anchor: "When does prompt engineering fail?",
      title: "认清 Prompt 的失效边界：何时必须请出 RAG、微调与约束解码",
      badge: "失效边界 · 能力护栏",
      md: String.raw`成熟工程师的标志是知道工具的边界。Prompt 工程再精妙，遇到下面三堵墙也会撞碎，必须立刻换兵器：

| 撞到的墙 | 为什么 Prompt 搞不定 | 正确组合解法 |
|---|---|---|
| **缺外部/最新事实知识** | Prompt 无法凭空变出模型没学过的私有数据 | **RAG**（检索增强）把权威片段动态注入上下文 |
| **100% 严格机器可解析格式** | 自然语言指令永远是“软建议”，百万请求必现偶发漏括号 | **Constrained Decoding**（约束解码）在 Logits 层硬强制 |
| **超长复杂规则 / 低成本小模型替代** | 长 Prompt 拖垮 TTFT 与 KV Cache 并发 | **Fine-tuning** 把任务范式蒸馏进小模型权重 |`,
      readTip: "这一节正好承上启下：接下来翻开 `structured-outputs.md`，看看推理引擎如何用约束解码把“软指令”变成“100% 硬语法保障”。"
    }
  ],
  checks: [
    {
      q: "为什么在 System Prompt 第一行写入精确到秒的当前时间，会对高并发推理服务的 TTFT 造成灾难性打击？",
      a: String.raw`因为 Prefix Caching（前缀缓存）依赖从第 1 个 token 开始的连续前缀完全一致。把每秒变化的字段放在最开头，会导致后续数千个完全相同的静态规则与 Few-shot 样例全部失配，命中率跌到 0%，每次请求都被迫全量重算 Prefill。正确做法是把静态内容置顶、把时间戳与用户查询置底。`
    },
    {
      q: "从 Transformer 执行原理看，为什么开发者手动注入一段 `assistant` 消息（Assistant Prefilling）能引导模型输出特定格式？",
      a: String.raw`因为 chat roles 经 Chat Template 拼接后只是同一串 token 序列；自回归模型只按上文预测下一个 token，并不区分 ` + "`assistant`" + String.raw` 前缀是自己生成的还是开发者预填的。因此预填 ` + "`{`" + String.raw` 会让模型自然按 JSON 语法继续补全。`
    },
    {
      q: "为什么在低延迟分类场景下，同样多加 300 个 token，用 CoT 输出 300 个推理 token 通常比在缓存命中的前缀里多放 300 个 Few-shot token 贵得多、慢得多？",
      a: String.raw`一方面，静态 Few-shot 放前缀可以命中 Prefix Cache 实现近零重算，即便未命中也是并行计算密集的 Prefill；另一方面，CoT 产出的 300 个 token 属于逐字串行、受 HBM 显存带宽限制的 Decode 阶段，既直接拉长端到端延迟，又持续占用 KV Cache 槽位直到生成结束。`
    }
  ]
});
