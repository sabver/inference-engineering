/* 伴读解说 · Model Context Protocol（LLM Inference Handbook · 模型交互与协议）
   体裁诊断：Diátaxis Explanation（原理解释）
   主心智模型：Diátaxis · 体裁分治与决策查表（副模型：OSTEP 集成爆炸破案）
*/
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/model-context-protocol.md", {
  title: "Model Context Protocol (MCP)：从 M×N 胶水爆炸到 M+N 协议总线（及推理上下文代价）",
  enTitle: "Model Context Protocol",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 10,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  secondaryModelLabel: "副模型 · OSTEP 集成爆炸破案",
  modelWhy: "原文是一篇极简的架构概念页（四组件 + 五步骤），读完容易知道『MCP 是什么』，却不清楚『它和直接 Function Calling 怎么选』以及『接满 MCP Server 会对推理引擎的 KV Cache 和 TTFT 带来什么冲击』。用 Diátaxis 决策查表配合 M×N 集成难题破案，能一次把定位、边界与推理代价全钉死。",
  tldr: String.raw`MCP 是 AI 应用界的「USB-C 接口标准」：它把 $M$ 个 AI 应用（Host）对接 $N$ 个外部数据源/工具的 $M \times N$ 定制胶水代码，压缩为 $M + N$ 的标准 Client–Server 协议；但站在推理工程视角，MCP 并不免费——挂载过多 Server 会把数千乃至上万 token 的 Tool Schema 塞进上下文，直接推高 Prefill 延迟与 KV 显存，且动态工具表顺序漂移会瞬间击穿 Prefix Caching。`,
  crux: String.raw`假设团队已经用 Function Calling 接通了 3 个内部接口，为什么还要引入一套 Host / Client / Server 的 MCP 架构？反过来，如果图省事一口气挂上 8 个现成 MCP Server、暴露出 60 个工具，你的推理集群会发生什么？`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 与 Prefix Caching" },
    { href: "ch/03-memory.html", label: "第 3 章 · 显存占用与长上下文代价" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT 与 Prefill 延迟" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线推理服务与路由" }
  ],
  glossary: [
    { en: "MCP Host", zh: "MCP 宿主应用", hint: "面向用户的 AI 容器（如 Claude Desktop、IDE 助手），负责权限审批与编排" },
    { en: "MCP Client", zh: "MCP 客户端", hint: "内置于 Host 内的协议实例，与单个 MCP Server 维持 1:1 隔离连接" },
    { en: "MCP Server", zh: "MCP 服务端", hint: "轻量化连接器进程，封装数据库、GitHub、本地文件等能力并对外暴露标准原语" },
    { en: "Tools / Resources / Prompts", zh: "MCP 三大原语", hint: "Tool 供模型主动调用，Resource 供只读上下文拉取，Prompt 是可复用交互模板" },
    { en: "JSON-RPC 2.0", zh: "底层消息协议", hint: "MCP 在本地 stdio 或远程 Streamable HTTP 传输层之上采用的统一请求/响应格式" },
    { en: "Schema Bloat", zh: "工具定义膨胀", hint: "挂载大量 MCP Server 后，所有工具 JSON Schema 拼进 Prompt 造成的输入 token 激增" }
  ],
  heroViz: {
    type: "svg",
    tag: "拓扑对比图",
    title: "破案核心：传统 M×N 定制胶水网 vs MCP 标准化 M+N 协议总线",
    sub: "左图每新增 1 个应用或数据源都要重写一排适配器；右图通过标准 MCP 协议彻底解耦双方",
    svg: '<svg viewBox="0 0 640 284" role="img" aria-label="传统 M 乘 N 定制集成网与 MCP 标准化 M 加 N 协议拓扑对比图">' +
      '<rect x="16" y="16" width="290" height="252" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
      '<text x="161" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-bad)">传统方案：M × N 定制胶水（3×4 = 12 套）</text>' +
      '<rect x="30" y="64" width="82" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-ink)" stroke-width="1.2"/>' +
      '<text x="71" y="85" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">IDE 助手</text>' +
      '<rect x="30" y="128" width="82" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-ink)" stroke-width="1.2"/>' +
      '<text x="71" y="149" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">Chat 应用</text>' +
      '<rect x="30" y="192" width="82" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-ink)" stroke-width="1.2"/>' +
      '<text x="71" y="213" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">自建 Agent</text>' +
      '<rect x="210" y="54" width="82" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-muted)" stroke-width="1.2"/>' +
      '<text x="251" y="73" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Postgres DB</text>' +
      '<rect x="210" y="102" width="82" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-muted)" stroke-width="1.2"/>' +
      '<text x="251" y="121" text-anchor="middle" font-size="11" fill="var(--fig-ink)">GitHub API</text>' +
      '<rect x="210" y="150" width="82" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-muted)" stroke-width="1.2"/>' +
      '<text x="251" y="169" text-anchor="middle" font-size="11" fill="var(--fig-ink)">本地文件</text>' +
      '<rect x="210" y="198" width="82" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-muted)" stroke-width="1.2"/>' +
      '<text x="251" y="217" text-anchor="middle" font-size="11" fill="var(--fig-ink)">工单系统</text>' +
      '<line x1="112" y1="81" x2="210" y2="69" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="81" x2="210" y2="117" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="81" x2="210" y2="165" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="81" x2="210" y2="213" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="145" x2="210" y2="69" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="145" x2="210" y2="117" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="145" x2="210" y2="165" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="145" x2="210" y2="213" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="209" x2="210" y2="69" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="209" x2="210" y2="117" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="209" x2="210" y2="165" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<line x1="112" y1="209" x2="210" y2="213" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="3 2"/>' +
      '<text x="161" y="253" text-anchor="middle" font-size="11" fill="var(--fig-muted)">鉴权、Schema、错误处理每处重复造轮子</text>' +
      '<rect x="322" y="16" width="302" height="252" rx="10" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.4"/>' +
      '<text x="473" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-good)">MCP 方案：M + N 标准总线（3+4 = 7 份）</text>' +
      '<rect x="334" y="64" width="84" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>' +
      '<text x="376" y="85" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Host 1 (IDE)</text>' +
      '<rect x="334" y="128" width="84" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>' +
      '<text x="376" y="149" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Host 2 (Chat)</text>' +
      '<rect x="334" y="192" width="84" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>' +
      '<text x="376" y="213" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Host 3 (CLI)</text>' +
      '<rect x="444" y="54" width="54" height="174" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>' +
      '<text x="471" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">MCP</text>' +
      '<text x="471" y="133" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Client</text>' +
      '<text x="471" y="150" text-anchor="middle" font-size="11" fill="var(--fig-ink)">↕</text>' +
      '<text x="471" y="168" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Server</text>' +
      '<text x="471" y="186" text-anchor="middle" font-size="11" fill="var(--fig-muted)">协议层</text>' +
      '<rect x="524" y="54" width="88" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.4"/>' +
      '<text x="568" y="73" text-anchor="middle" font-size="11" fill="var(--fig-ink)">DB Server</text>' +
      '<rect x="524" y="102" width="88" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.4"/>' +
      '<text x="568" y="121" text-anchor="middle" font-size="11" fill="var(--fig-ink)">GitHub Srv</text>' +
      '<rect x="524" y="150" width="88" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.4"/>' +
      '<text x="568" y="169" text-anchor="middle" font-size="11" fill="var(--fig-ink)">FS Server</text>' +
      '<rect x="524" y="198" width="88" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.4"/>' +
      '<text x="568" y="217" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Jira Server</text>' +
      '<line x1="418" y1="81" x2="444" y2="81" stroke="var(--fig-a)" stroke-width="2"/>' +
      '<line x1="418" y1="145" x2="444" y2="145" stroke="var(--fig-a)" stroke-width="2"/>' +
      '<line x1="418" y1="209" x2="444" y2="209" stroke="var(--fig-a)" stroke-width="2"/>' +
      '<line x1="498" y1="69" x2="524" y2="69" stroke="var(--fig-good)" stroke-width="2"/>' +
      '<line x1="498" y1="117" x2="524" y2="117" stroke="var(--fig-good)" stroke-width="2"/>' +
      '<line x1="498" y1="165" x2="524" y2="165" stroke="var(--fig-good)" stroke-width="2"/>' +
      '<line x1="498" y1="213" x2="524" y2="213" stroke="var(--fig-good)" stroke-width="2"/>' +
      '<text x="473" y="253" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Host 实现 1 次 Client，工具实现 1 次 Server</text>' +
      '</svg>',
    caption: "当 M=5 个 AI 应用对接 N=20 个外部系统时，传统集成需要 100 套胶水，MCP 只需 25 份标准实现。"
  },
  sections: [
    {
      anchor: "Model Context Protocol",
      badge: "破案主线 · 四角色分工与五步调用链",
      title: "MCP 四大组件各管什么：为什么 Host 里还要单独拆出一层 Client？",
      md: String.raw`原文把 MCP 拆成 **Host / Clients / Servers / Protocol** 四个角色，初读时最容易困惑的是：「Host 和 Client 都在本地应用里，为什么要多画一层 Client？」

答案在**状态与权限隔离**：一个 Host（比如你的 IDE 编码助手）可能同时连着 5 个完全不同的 MCP Server（本地文件系统、公司只读数据库、GitHub、Slack、内部监控）。Host 为每个 Server 实例化一个**一对一（one-to-one）的 MCP Client**，让能力协商、会话状态与权限边界彼此隔离，互不串扰：

| 角色 | 所在进程 | 核心职责 | 类比理解 |
| :--- | :--- | :--- | :--- |
| **MCP Host** | AI 应用主进程（Claude Desktop / IDE / Agent） | 管 LLM 对话循环、汇总工具列表、向用户弹权限确认框 | 电脑主板与操作系统 |
| **MCP Client** | Host 内部连接实例（1:1 绑定单个 Server） | 维护单条协议握手、能力发现（<code>tools/list</code>）与调用转发 | 单个 USB 接口控制器 |
| **MCP Server** | 本地子进程或远程微服务 | 把数据库、API、文件系统封装为标准 **Tools / Resources / Prompts** | 外设驱动与外设本身 |
| **MCP Protocol** | 传输与消息层（<code>stdio</code> 或 Streamable HTTP + JSON-RPC 2.0） | 统一工具发现、参数调用、结果回传与错误码格式 | USB-C 线缆与电气标准 |

**把原文末尾的 5 步流程放回完整推理链里看**：模型本身从不直接连接 MCP Server！实际上是 **LLM 先通过 Function Calling 吐出工具请求 → MCP Host 拦截并校验权限 → 对应的 MCP Client 经 MCP 协议发往 MCP Server → Server 访问真实后端返回数据 → Host 把结果回填进 Prompt 发给 LLM 做下一轮推理**。`,
      readTip: "左侧原文只有 44 行，重点核对第 17–28 行对 Host 与 Client『一对多 vs 一对一』关系的精准措辞，以及第 38–44 行的五步接力顺序。",
      pitfall: "MCP 不是 Agent 框架，也不替代 Function Calling：MCP 只管『怎么把外部工具和数据接进来』，至于模型要不要调工具、调几次、什么时候停止，依然由 Function Calling 与 Agent Harness 决定。"
    },
    {
      badge: "推理工程暗面 · Token 膨胀与缓存失效",
      title: "接上 10 个 MCP Server 之后：长上下文膨胀与 KV Prefix Cache 灾难",
      md: String.raw`应用工程师眼里的 MCP 是「即插即用真香」，但推理工程师看到的却是**隐形的 Prompt 膨胀炸弹**。因为 MCP Server 暴露出来的每一个工具，最终都必须被 Host 收集起来，转换成 Function Calling 的 JSON Schema 放进每一次 LLM 请求里！

用一组真实量级手算一下代价：假设你的 IDE 或 Agent 挂了 6 个常见 MCP Server（GitHub、Postgres、Filesystem、Jira、Slack、Playwright），一共暴露 $K = 60$ 个工具，每个工具名称、说明与参数 Schema 平均占 $180\text{ tok}$：

$$L_{\text{mcp\_tools}} = 60 \times 180 = 10{,}800\text{ tokens}$$

用户哪怕只敲一句 <code>"帮我看看刚才报错的原因"</code>（15 token），推理引擎收到的第一轮 Prefill 长度就已经飙升到 **10.8K tokens**！这会立刻引发三大推理工程连锁反应：

1. **TTFT 与 KV 显存双飙升**：按 Llama-3-70B（GQA 8 KV heads，BF16，约 $0.32\text{ MB/tok}$）计算，仅这 10.8K 工具前缀就为每个并发会话吃掉 $10{,}800 \times 0.32\text{ MB} \approx 3.46\text{ GB}$ KV 显存（若开启 FP8 KV 也需 $1.73\text{ GB}$）。并发 20 个会话，光是放「工具说明书」就要占掉近 70 GB 显存！
2. **工具表漂移击穿 Prefix Caching**：如果某个 MCP Server 重连后返回的工具顺序变了，或者 Host 把每次变化的动态 **Resource**（如当前打开的文件内容、实时日志）插在了静态 Tool Schema **前面**，引擎的前缀哈希从第 1 块就彻底失配，10.8K tokens 每轮全部重算。
3. **开源模型『工具挑花眼』**：当几十个语义相近的 MCP 工具同时出现在上下文中，开源中小模型（7B–32B）的参数幻觉率与选错工具率会陡增。

**四条生产级止血准则**：
- **确定性排序**：Host 在拼装来自多个 MCP Server 的工具清单前，按 <code>(server_name, tool_name)</code> 做稳定排序，锁死前缀字节一致。
- **静态在前、动态在后**：把稳定的 System Prompt 与 MCP Tool Schemas 钉在最前端，把每次变化的 MCP Resource 放在尾部用户消息附近。
- **按需延迟加载（Progressive Disclosure / Tool Search）**：工具数超过 20 个时，不要全量灌进上下文，而是只暴露一个轻量的 <code>search_tools</code> 元工具，命中后再动态注入子集。
- **裁剪工具描述**：精简冗余示例字段，往往能直接砍掉 40%–60% 的 Schema Token。`,
      readTip: "左侧原文没有展开推理层的性能代价，这一节正好补齐『把 MCP 接到自建 vLLM/SGLang 集群时为什么突然变慢、显存告警』的因果链。",
      pitfall: "很多团队在本地调通 Claude API 时感觉不到 10K 工具前缀的痛点，是因为云端厂商自动做了高命中率缓存与算力池摊销；一旦切到自建开源 GPU，如果没开 Prefix Caching 或前缀不稳定，TTFT 会瞬间从 300ms 恶化到数秒。"
    },
    {
      badge: "Diátaxis 决策台 · 选型与避坑",
      title: "什么时候用直接 Function Calling，什么时候上 MCP？",
      md: String.raw`不要把 MCP 当成所有工具集成的唯一正解。协议标准化的收益来自**跨宿主复用与生态解耦**，代价则是多一层进程/网络边界、协议维护与工具表治理。点击下方场景切换，核对最适合当前阶段的接入姿势：`,
      viz: {
        type: "decision",
        tag: "协议选型分诊台",
        title: "直接 Function Calling vs 引入 MCP：四类典型工程场景决策",
        sub: "按团队规模、复用需求与延迟约束切换场景，查看推荐架构与反模式",
        choices: [
          {
            label: "单应用 + ≤5 个内部工具",
            metrics: [
              { label: "推荐方案", value: "直接 Function Calling", tone: "good" },
              { label: "额外进程/网络跳数", value: "0（进程内直调）", tone: "good" },
              { label: "Schema Token 预算", value: "< 1,000 tok", tone: "good" }
            ],
            summary: String.raw`你的业务只是一个独立的后端服务，只需要调 3–5 个自研微服务或内部查询函数，短期内也没有给 IDE、桌面端或其他团队复用的打算。`,
            recommend: String.raw`- 直接在应用代码里定义精简的 JSON Schema 并传给 <code>tools</code> 参数。
- 进程内直接路由执行，延迟最低、链路追踪和单测最简单。
- 精确控制每个参数的描述长度，把前缀 token 压到极致。`,
            avoid: String.raw`- 为了「紧跟潮流」把 2 个内部 REST API 强行包装成独立 MCP Server，平白多出进程保活、序列化、跨容器鉴权和故障排查成本。`
          },
          {
            label: "多宿主复用 / 接入第三方生态",
            metrics: [
              { label: "推荐方案", value: "标准 MCP Server", tone: "good" },
              { label: "集成复杂度", value: "M + N（一次封装处处可用）", tone: "accent" },
              { label: "必配治理", value: "工具白名单 + 排序锁定", tone: "warn" }
            ],
            summary: String.raw`企业内同时有 Coding Agent、客服助手、数据分析聊天端等多个 AI 应用，都要接入 GitHub、Jira、文档库或数仓；或者希望直接白嫖开源社区现成的 MCP Server。`,
            recommend: String.raw`- 为每个核心数据源维护一套统一鉴权、带审计日志的 MCP Server。
- 在 Host 端强制按 <code>(server, tool)</code> 排序并只挂载当前场景需要的工具子集。
- 开启推理引擎 Prefix Caching，把公共 MCP Schema 的 KV 跨请求复用起来。`,
            avoid: String.raw`- 不加筛选地把一个 Server 的 40 个管理接口全量暴露给模型——既浪费上万 token，又给 Prompt Injection 留下删库、改权限的危险攻击面。`
          },
          {
            label: "本地隐私数据 / 开发者桌面端",
            metrics: [
              { label: "推荐方案", value: "本地 stdio MCP Server", tone: "good" },
              { label: "数据出境风险", value: "可控（按需传结果）", tone: "good" },
              { label: "安全基线", value: "Host 显式人工审批", tone: "warn" }
            ],
            summary: String.raw`需要让 AI 助手读取本机代码仓库、SQLite、浏览器标签或个人笔记，但不想把整盘数据上传到云端向量库。`,
            recommend: String.raw`- 采用本地 <code>stdio</code> 传输启动轻量化 MCP Server，数据只在需要时按条返回给 Host。
- 对写文件、执行 Shell 等高危 Tool 在 Host 层开启「每次确认」或目录白名单。`,
            avoid: String.raw`- 盲目安装未经审计的第三方社区 MCP Server，或把本地 MCP 端口直接绑定到 <code>0.0.0.0</code> 暴露在局域网内。`
          },
          {
            label: "高 QPS 在线推理流水线",
            metrics: [
              { label: "推荐方案", value: "直调 FC 或静态精简 MCP", tone: "accent" },
              { label: "首要 KPI", value: "P99 TTFT 与 KV 利用率", tone: "warn" },
              { label: "最大雷区", value: "动态工具表破坏前缀缓存", tone: "bad" }
            ],
            summary: String.raw`面向 C 端的大流量在线服务，对 P99 延迟和单次请求成本高度敏感，GPU 显存紧张。`,
            recommend: String.raw`- 启动时一次性拉取并冻结工具 Schema，避免请求级动态变更导致 Prefix Cache 雪崩。
- 对工具返回值做硬性截断（例如上限 1,000 tok），防止单次工具吐出巨型 JSON 撑爆 KV Cache。`,
            avoid: String.raw`- 让每个在线用户请求动态拼接不同组合的远程 MCP Server，导致几乎零前缀复用、集群被重复 Prefill 打满。`
          }
        ],
        caption: "记住这条经验法则：内部封闭少工具直接 Function Calling；多端复用接生态上 MCP；无论哪种，都要严控工具 Schema 的 token 预算与前缀稳定性。"
      },
      readTip: "读完本节可以把 Function Calling、MCP、Agent Harness 三者的关系连成一条线：MCP 是工具侧的标准插座，Function Calling 是模型侧的触发信号，Agent Harness 是把一切跑起来的引擎盖。",
      pitfall: "跨安全域暴露远程 MCP Server 时，务必区分『用户身份鉴权』与『服务账号权限』——切忌让所有用户共享同一个高权限管理员 Token 去访问底层数据库。"
    }
  ],
  checks: [
    {
      q: "为什么说 MCP 把集成复杂度从 M×N 降到了 M+N？MCP Host、Client、Server 三个角色分别负责什么？",
      a: String.raw`没有统一协议时，$M$ 个 AI 应用对接 $N$ 个数据源需要两两写定制适配代码（$M\times N$）。引入 MCP 后，每个应用只需实现 1 套 **MCP Client**，每个数据源只需封装 1 个 **MCP Server**，总工作量变为 $M + N$。其中 **Host** 是 AI 应用主体（管循环与权限审批），**Client** 驻留在 Host 内与单个 Server 保持 1:1 隔离连接，**Server** 负责对接真实后端并暴露 Tools/Resources/Prompts。`
    },
    {
      q: "如果一个 Agent 通过 MCP 挂载了 50 个工具，会对自建推理引擎（如 vLLM/SGLang）造成哪两类直接冲击？该如何缓解？",
      a: String.raw`第一是 **Prompt 与 KV 显存膨胀**：50 个工具的 JSON Schema 轻松突破 8,000–10,000 tokens，拉高首轮 TTFT 并挤压并发会话的 KV 空间。第二是 **Prefix Cache 失配风险**：若多 Server 工具列表排序不稳定或动态 Resource 插在静态 Schema 之前，每轮都会重算整段前缀。缓解手段包括：按 <code>(server, tool)</code> 固定排序、静态前缀置顶、裁剪冗余描述，以及工具过多时采用按需工具搜索（Tool Search）延迟加载。`
    },
    {
      q: "已经用上了 MCP，是不是就不再需要 Function Calling 或 Agent Harness 了？",
      a: String.raw`不是。三者处于不同抽象层：**MCP** 标准化「工具与数据源如何被发现和调用」；**Function Calling** 是模型在推理时发出调用请求的原语；**Agent Harness** 则是执行多轮控制循环、上下文管理、沙箱权限与结果验收的运行时系统。三者是上下游协同关系，互不替代。`
    }
  ]
});
