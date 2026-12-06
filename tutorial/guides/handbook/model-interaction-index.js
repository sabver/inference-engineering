window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/index.mdx", {
  title: "模型交互层全景：从 API 协议到 Logits 驯服",
  enTitle: "Model interaction",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "原文只是一张极短的目录入口页，背后串起 9 篇横跨 API 协议、Prompt、采样、约束解码与确定性的文档。用 Diátaxis 分类导航 + 场景分诊台，能先搭出全链路骨架，按工程痛点直奔对应章节。",
  tldr: String.raw`当模型权重冻结后，**模型交互层（Model Interaction）就是应用驯服 LLM 的全部控制面**：向上通过 OpenAI / Anthropic 协议、Function Calling、MCP 与 Agent Harness 连接业务和外部工具，向下通过 Prompt 排布、采样参数、约束解码与确定性内核直接塑造每一次解码的 Logits、TTFT 与 KV Cache 成本。`,
  crux: String.raw`很多工程师以为「模型交互」只是调个 REST 接口；实际上，**Prompt 怎么排布决定 Prefix Cache 命中率，` + "`max_tokens`" + String.raw` 与重试决定长尾延迟，而批处理下的浮点规约顺序甚至能让 ` + "`temperature=0`" + String.raw` 也吐出不同答案。**`,
  related: [
    { href: "ch/01-decode-loop.html", label: "第 1 章 · 自回归解码循环" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 与 Prefix 复用" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务系统架构" }
  ],
  glossary: [
    { en: "Model Interaction", zh: "模型交互层", hint: "不改模型权重，在请求期控制输入、解码与工具闭环的整套接口与机制" },
    { en: "Logits", zh: "未归一化打分向量", hint: "模型输出头对词表每个 token 给出的原始分数，经温度/掩码/Softmax 后才采样" },
    { en: "Constrained Decoding", zh: "约束解码", hint: "逐 token 把违反 JSON Schema/语法的候选置为负无穷，强制 100% 合规" },
    { en: "Agent Harness", zh: "Agent 运行时外骨骼", hint: "包裹模型的状态循环、工具执行、权限控制与上下文管理框架" },
    { en: "MCP (Model Context Protocol)", zh: "模型上下文协议", hint: "连接 AI 宿主与外部数据源/工具服务器的开放通信标准" },
    { en: "Batch Invariance", zh: "批不变性", hint: "单条请求的数值结果不随同批其他请求数量变化，是确定性推理的关键" }
  ],
  heroViz: {
    type: "svg",
    title: "模型交互层端到端全链路：一次请求如何穿过 9 篇主题",
    sub: "从应用业务意图出发，经协议层、提示词与缓存层、解码控制层，再到外部工具闭环。",
    svg: `<svg viewBox="0 0 640 286" role="img" aria-label="模型交互层全链路架构图：应用请求经由 API 协议、Prompt 与工具组装、采样与约束解码控制、最终形成外部工具闭环">
      <defs>
        <marker id="mi-idx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
        </marker>
        <marker id="mi-idx-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
        </marker>
      </defs>

      <!-- 顶部泳道框：左到右主干 -->
      <rect x="18" y="22" width="128" height="92" rx="10" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
      <text x="82" y="46" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">1. 应用与外骨骼</text>
      <text x="82" y="68" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Agent Harness</text>
      <text x="82" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">状态机 / 多轮循环</text>
      <text x="82" y="103" text-anchor="middle" font-size="11" fill="var(--fig-muted)">工具审批与观测</text>

      <line x1="146" y1="68" x2="174" y2="68" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mi-idx-arr-a)"/>

      <rect x="176" y="22" width="136" height="92" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
      <text x="244" y="46" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">2. API 兼容协议</text>
      <text x="244" y="68" text-anchor="middle" font-size="11" fill="var(--fig-ink)">OpenAI / Anthropic</text>
      <text x="244" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Messages / SSE 流式</text>
      <text x="244" y="103" text-anchor="middle" font-size="11" fill="var(--fig-muted)">无痛切换自托管引擎</text>

      <line x1="312" y1="68" x2="340" y2="68" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mi-idx-arr-a)"/>

      <rect x="342" y="22" width="136" height="92" rx="10" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
      <text x="410" y="46" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">3. Prompt 组装</text>
      <text x="410" y="68" text-anchor="middle" font-size="11" fill="var(--fig-ink)">System / User / Tools</text>
      <text x="410" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">决定 Prefill TTFT</text>
      <text x="410" y="103" text-anchor="middle" font-size="11" fill="var(--fig-muted)">与 Prefix Cache 命中</text>

      <line x1="478" y1="68" x2="504" y2="68" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mi-idx-arr-a)"/>

      <rect x="506" y="22" width="116" height="92" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
      <text x="564" y="46" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">4. 推理引擎</text>
      <text x="564" y="68" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Prefill + Decode</text>
      <text x="564" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">输出词表 Logits</text>
      <text x="564" y="103" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Batch-Invariant 核</text>

      <!-- 向下进入解码控制层 -->
      <line x1="564" y1="114" x2="564" y2="148" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mi-idx-arr-a)"/>

      <!-- 下排右侧：解码控制层 -->
      <rect x="336" y="150" width="286" height="114" rx="10" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
      <text x="479" y="173" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">5. 解码与输出驯服层（Logits → Token）</text>

      <rect x="350" y="186" width="82" height="64" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
      <text x="391" y="207" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">采样参数</text>
      <text x="391" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T / Top-p</text>
      <text x="391" y="240" text-anchor="middle" font-size="11" fill="var(--fig-muted)">惩罚与长度</text>

      <rect x="442" y="186" width="84" height="64" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
      <text x="484" y="207" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">结构化约束</text>
      <text x="484" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">FSM 掩码</text>
      <text x="484" y="240" text-anchor="middle" font-size="11" fill="var(--fig-muted)">100% 合法</text>

      <rect x="536" y="186" width="74" height="64" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
      <text x="573" y="207" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">确定性</text>
      <text x="573" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">固定规约</text>
      <text x="573" y="240" text-anchor="middle" font-size="11" fill="var(--fig-muted)">逐比特复现</text>

      <!-- 向左进入工具与 MCP 闭环 -->
      <line x1="336" y1="207" x2="294" y2="207" stroke="var(--fig-muted)" stroke-width="1.6" marker-end="url(#mi-idx-arr)"/>

      <rect x="18" y="150" width="274" height="114" rx="10" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.5"/>
      <text x="155" y="173" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">6. 行动与外部世界闭环</text>

      <rect x="32" y="186" width="118" height="64" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
      <text x="91" y="207" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Function Calling</text>
      <text x="91" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">输出结构化调用</text>
      <text x="91" y="240" text-anchor="middle" font-size="11" fill="var(--fig-muted)">交由宿主执行</text>

      <rect x="162" y="186" width="116" height="64" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
      <text x="220" y="207" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">MCP 协议</text>
      <text x="220" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">统一连接数据库</text>
      <text x="220" y="240" text-anchor="middle" font-size="11" fill="var(--fig-muted)">IDE / API / 仓库</text>

      <!-- 工具结果回流到 Agent Harness -->
      <line x1="82" y1="150" x2="82" y2="117" stroke="var(--fig-warn)" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#mi-idx-arr)"/>
      <text x="92" y="138" font-size="11" fill="var(--fig-warn)">观测结果回填下一轮</text>
    </svg>`,
    caption: "模型交互层的 6 个环节首尾相接：请求端决定输入效率与协议兼容，解码端决定输出质量与确定性，工具端把纯文本变成可执行动作。"
  },
  sections: [
    {
      anchor: "Model interaction",
      title: "先定坐标：模型交互层到底解决什么问题？",
      badge: "决策闸门 · 按痛点分诊",
      md: String.raw`原文用两句话给出了定义：*Model interaction* 是向模型发送输入并拿到期望输出的完整过程。听起来很轻，但在真实生产系统里，它恰恰是**算法能力与工程落地之间最容易翻车的接口层**。

你可以把推理系统一刀切开：
- **底层引擎（模型权重 + GPU 算子 + 批调度）**：解决「算得快不快、省不省显存」；
- **模型交互层（本目录全部 9 篇）**：解决「**在不重新训练权重的前提下，如何低延迟、低成本、可解析、可复现地把算力变成业务结果**」。

下面这个互动分诊台把你在线上最常遇到的 5 类问题，直接映射到本目录对应的篇章与避坑边界：`,
      viz: {
        type: "decision",
        title: "9 篇文档场景分诊台：你的工程痛点该先读哪一篇？",
        sub: "点击当前卡住你的业务问题，立刻定位目标章节与红线提醒。",
        choices: [
          {
            label: "输出太飘 / 爱胡说 / 爱复读",
            metrics: [
              { label: "首选篇章", value: "inference-parameters", tone: "accent" },
              { label: "次选篇章", value: "prompt-engineering", tone: "c" },
              { label: "主要影响", value: "采样分布 & 输出长度", tone: "good" }
            ],
            summary: String.raw`先检查采样参数（` + "`temperature`" + String.raw`、` + "`top_p`" + String.raw`、` + "`max_tokens`" + String.raw`、重复惩罚）是否配置失当，再审视 Prompt 约束是否含糊。`,
            recommend: String.raw`分类/抽取先把 ` + "`temperature`" + String.raw` 降到 ` + "`0.0–0.2`" + String.raw` 并设紧 ` + "`max_tokens`" + String.raw`；一次只调一个参数做对照评测。`,
            avoid: String.raw`不要把低温当成“消除幻觉的银弹”——模型不知道的知识，低温只会让它更自信地答错。`
          },
          {
            label: "JSON 经常缺括号，下游解析崩",
            metrics: [
              { label: "首选篇章", value: "structured-outputs", tone: "accent" },
              { label: "次选篇章", value: "prompt-engineering", tone: "c" },
              { label: "核心机制", value: "FSM / CFG Logit 掩码", tone: "good" }
            ],
            summary: String.raw`别再靠写一堆正则擦屁股或无休止重发 Prompt。自托管引擎（vLLM / SGLang / MAX）直接开启基于 FSM/CFG 的**约束解码（Constrained Decoding）**。`,
            recommend: String.raw`在线高并发服务优先用原生 Structured Outputs 或 XGrammar / Outlines 约束解码，实现 100% 语法合规、0 次重试。`,
            avoid: String.raw`不要只用 ` + "`stop`" + String.raw` 序列或纯 Prompt 承诺来代替 Schema 校验；也不要在强吞吐服务里滥用多轮 Re-prompting 重试。`
          },
          {
            label: "Prompt 太长拖垮 TTFT 与并发",
            metrics: [
              { label: "首选篇章", value: "prompt-engineering", tone: "accent" },
              { label: "关联优化", value: "Prefix Caching", tone: "good" },
              { label: "关键指标", value: "TTFT & KV 显存", tone: "warn" }
            ],
            summary: String.raw`每个额外输入 token 都要付两笔账：Prefill 算力账（拉长 TTFT）和 KV Cache 显存账（挤压并发数）。Prompt 结构排布直接决定前缀缓存能否命中。`,
            recommend: String.raw`把稳定不变的 System Prompt、工具定义与 Few-shot 放在最前面，把时间戳、用户问题、动态检索放在最末尾。`,
            avoid: String.raw`切忌把每秒都在变的 ` + "`current_time`" + String.raw` 或随机 ` + "`request_id`" + String.raw` 塞在 System Prompt 第 1 行——那会让全量 Prefix Cache 命中率瞬间归零。`
          },
          {
            label: "T=0 同输入居然吐出不同答案",
            metrics: [
              { label: "首选篇章", value: "deterministic-inference", tone: "accent" },
              { label: "根因定位", value: "浮点非结合律 + 动态批", tone: "bad" },
              { label: "解法开关", value: "Batch-Invariant Kernel", tone: "good" }
            ],
            summary: String.raw`连续批处理下，并发批大小变化会让 GPU 矩阵乘/注意力内核切换规约切分（如 Split-K），导致浮点舍入末位漂移，最终翻转险胜的 Logits。`,
            recommend: String.raw`在回归测试、RL 轨迹调试、合规审计场景开启 vLLM ` + "`VLLM_BATCH_INVARIANT=1`" + String.raw` 或 SGLang ` + "`--enable-deterministic-inference`" + String.raw`。`,
            avoid: String.raw`不要以为设了 ` + "`temperature=0`" + String.raw` 或传了 ` + "`seed`" + String.raw` 就能在云端多租户 API 上拿到逐比特复现。`
          },
          {
            label: "切换模型引擎 / 接入工具与 Agent",
            metrics: [
              { label: "协议篇", value: "OpenAI / Anthropic API", tone: "accent" },
              { label: "工具篇", value: "Function Calling & MCP", tone: "c" },
              { label: "闭环篇", value: "Agent Harnesses", tone: "good" }
            ],
            summary: String.raw`业务代码要与底层模型解耦，用兼容 API 层屏蔽厂商差异；让模型操作外部世界时，用 Function Calling + MCP 标准化工具接口，再用 Agent Harness 管理多轮控制循环。`,
            recommend: String.raw`先选准目标生态的兼容协议（通用选 OpenAI Chat/Responses，Claude Code 生态选 Anthropic Messages），再把工具权限与状态机收口在 Harness 中。`,
            avoid: String.raw`不要在业务代码里硬编码私有模型接口，也不要指望单次 Prompt 替代具备重试、观测与安全护栏的 Agent Harness。`
          }
        ]
      },
      readTip: "左侧原文只有极简导语与目录卡片；直接用右侧这张全链路图与分诊台建立全局心智地图，再按需点进对应子篇精读。",
      pitfall: "很多团队把「Prompt 调优」「采样调参」「后端推理优化」割裂给不同角色，结果前端随意改 Prompt 格式或加 `best_of=5`，直接把后端 GPU 集群的 Prefix Cache 与 P99 延迟打崩。"
    },
    {
      anchor: "",
      title: "第一板块（5 篇）：向上连接应用与外部世界的协议栈",
      badge: "查表 · 接口与行动层",
      md: String.raw`本目录里有 5 篇聚焦「**如何把推理引擎接进软件工程与外部环境**」，构成从单次 HTTP 请求到自主 Agent 的渐进栈：

| 篇目 | 核心定位 | 解决的工程问题 | 你什么时候必须读 |
|---|---|---|---|
| **OpenAI-compatible API** | 事实上的行业通用接口 | 一行改 ` + "`base_url`" + String.raw`，把闭源 API 无缝切到自托管 vLLM / SGLang / MAX | 搭建统一网关、迁移开源模型 |
| **Anthropic-compatible API** | Claude / Agent 生态接口 | 让 Claude Code、Anthropic SDK 直接驱动开源模型（Llama/Qwen/DeepSeek） | 承接 Claude 生态工具与多块内容流 |
| **Function Calling** | 模型发指令、宿主来执行 | 模型不直接调外部接口，而是吐出结构化函数名+参数，由应用执行后回填结果 | 给 LLM 查实时数据、写库、触发业务动作 |
| **Model Context Protocol (MCP)** | 工具接入的 USB-C 标准 | Host / Client / Server 三元解耦，避免每个应用为每个数据源写一遍胶水代码 | 要把多个数据库、Git 仓库、IDE 统一接入模型 |
| **Agent Harnesses** | ` + "`Agent = Model + Harness`" + String.raw` | 用循环状态机管好上下文、工具审批、错误观测与停止条件 | 从单轮问答升级为多步自主任务系统 |

> **关键认知**：Function Calling、MCP 和 Agent Harness **都不会改变模型权重**；它们靠把「环境观测」一轮轮喂回上下文窗口，放大模型解决复杂任务的能力——同时也会让多轮上下文迅速膨胀，反过来倒逼你用好 Prompt 排布与 Prefix Caching。`,
      readTip: "如果你正在做 API 网关或 Agent 编排，按 OpenAI/Anthropic API → Function Calling → MCP → Agent Harnesses 顺序通读最顺畅。"
    },
    {
      anchor: "",
      title: "第二板块（4 篇）：向下直击 Logits 与推理系统的控制面",
      badge: "查表 · 输入与解码控制",
      md: String.raw`另外 4 篇则是本批伴读的**硬核核心**——它们直接干预请求在推理引擎里的前向计算与逐 token 采样：

| 篇目 | 干预位置 | 决定的核心指标 | 一句话核心洞见 |
|---|---|---|---|
| **Prompt engineering** | Prefill 输入序列构造 | TTFT、KV Cache 显存、指令遵循 | 提示词不仅是文案，更是**决定 Prefix Cache 命中率与显存占用的运行时控制层** |
| **LLM inference parameters** | Decode 采样管线（Logits 变换） | 输出多样性、解码步数、尾延迟与成本 | ` + "`temperature`" + String.raw`/` + "`top_p`" + String.raw`/` + "`top_k`" + String.raw` 重塑概率分布，` + "`max_tokens`" + String.raw`/` + "`n`" + String.raw`/` + "`best_of`" + String.raw` 直接是算力账单 |
| **Structured outputs** | Logits → Softmax 之间的掩码门 | 下游解析成功率、零重试吞吐 | 用 FSM/CFG 约束解码在采样前把非法 token 置 $-\infty$，彻底消灭解析崩溃与重试风暴 |
| **Deterministic inference** | GPU Kernel 规约拓扑（MatMul/Attn） | 同输入逐比特复现率、跨负载稳定性 | ` + "`T=0`" + String.raw` 不等于确定性；只有**批不变内核（Batch-Invariant Kernels）**能根治动态批下的浮点漂移 |`,
      pitfall: "这 4 项控制彼此强耦合：例如同时开启 `structured_outputs` + `temperature=0` + `prefix_caching` 时，缓存的前缀若是在不同批形下算出的 KV，依然可能引入微小浮点差异破坏逐比特确定性。"
    },
    {
      anchor: "",
      title: "建议阅读路线：按角色挑最短路径",
      badge: "学习导航 · 省时策略",
      md: String.raw`不必从头到尾按字母顺序死啃 9 篇，按你的当前目标选路径：

1. **推理系统工程师（关注吞吐、延迟与线上稳定性）**：
   ` + "`Prompt engineering`" + String.raw`（看 KV Cache 与前缀结构）→ ` + "`Inference parameters`" + String.raw`（看长度与多候选的算力账）→ ` + "`Structured outputs`" + String.raw`（看约束解码掩码机制）→ ` + "`Deterministic inference`" + String.raw`（深挖动态批与 Split-K 规约）。
2. **LLM 应用 / 后端开发（关注可靠性与可维护性）**：
   ` + "`OpenAI/Anthropic-compatible API`" + String.raw` → ` + "`Structured outputs`" + String.raw` → ` + "`Inference parameters`" + String.raw` → ` + "`Function Calling`" + String.raw` & ` + "`MCP`" + String.raw`。
3. **Agent / 评测与 RL 工程师（关注多轮闭环与可复现实验）**：
   ` + "`Agent Harnesses`" + String.raw` → ` + "`Prompt engineering`" + String.raw` → ` + "`Deterministic inference`" + String.raw`。`,
      readTip: "读完这篇总览后，推荐紧接着打开 `inference-parameters.md` 或 `prompt-engineering.md`，亲手操作交互探针把抽象概念变成肌肉记忆。"
    }
  ],
  checks: [
    {
      q: "为什么说 Prompt 工程、采样参数和结构化输出不只是“应用层技巧”，而是直接关系到推理基础设施成本？",
      a: String.raw`因为它们直接控制三个硬件瓶颈：① Prompt 长度与前缀稳定性决定 Prefill 计算量（TTFT）、Prefix Cache 命中率和 KV Cache 显存占用（决定最大并发数）；② ` + "`max_tokens`" + String.raw`、` + "`n`" + String.raw`/` + "`best_of`" + String.raw` 与 CoT 长度直接乘数级放大 Decode 阶段的显存带宽消耗；③ 缺少约束解码时的 Re-prompting 重试会把单次请求放大成多次完整调用，抬高 P99 延迟。`
    },
    {
      q: "在不改模型权重的前提下，如果你想把一段自由文本输出变成下游数据库可直接入库的 100% 合法 JSON，模型交互层里哪三道机制在配合工作？",
      a: String.raw`① **Prompt 工程**（明确字段语义与任务边界，必要时配合 Assistant Prefilling）；② **推理参数**（低 ` + "`temperature`" + String.raw` 降低无意义抖动，合理设置 ` + "`max_tokens`" + String.raw` 防 JSON 截断）；③ **约束解码（Structured Outputs）**（用 FSM/CFG 在每步采样前将违法 token 的 logit 置为 $-\infty$，从语法层兜底 100% 合法）。`
    }
  ]
});
