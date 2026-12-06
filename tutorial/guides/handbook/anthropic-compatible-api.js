/* 伴读解说 · Anthropic-compatible API（LLM Inference Handbook · 模型交互与协议）
   体裁诊断：Diátaxis How-to Guide（操作指南）
   主心智模型：Diátaxis · 体裁分治与决策查表（副模型：双协议语义对照与排雷）
*/
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/anthropic-compatible-api.md", {
  title: "Anthropic 兼容 API：Messages 内容块协议、与 OpenAI 的核心语义差异及双协议选型",
  enTitle: "Anthropic-compatible API",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 12,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  secondaryModelLabel: "副模型 · 双协议差异对照手册",
  modelWhy: "原文重点围绕『如何用 Anthropic SDK 接入自建端点』『哪些高级字段容易掉坑』以及『OpenAI vs Anthropic 协议对比』展开，天生适合 Diátaxis 决策分诊 + 逐项协议查表：帮你一眼看清内容块结构差异，避免把 Claude Code 接到开源模型时在 URL、Header、Prompt Caching 和 Extended Thinking 上反复碰壁。",
  tldr: String.raw`Anthropic Messages API（<code>POST /v1/messages</code>）凭借 Claude Code 与 Claude Agent SDK 已成为 LLM 生态的第二套事实协议：它以<strong>顶层 <code>system</code> 字段、强类型内容块数组（<code>text</code> / <code>tool_use</code> / <code>tool_result</code> / <code>thinking</code>）与强类型 SSE 事件流</strong>为核心；自建推理集群只需暴露兼容层，就能让同一组开源模型权重同时服务 OpenAI 与 Anthropic 两套客户端，但务必逐项验证 <code>cache_control</code>、扩展思考与多模态块的支持度。`,
  crux: String.raw`把 Claude Code 或 Anthropic SDK 指向自建开源推理引擎时，为什么经常第一步就报 <code>404 /v1/v1/messages</code> 或 <code>400 max_tokens required</code>？即便连通了对话，为什么 <code>cache_control</code> 和 <code>thinking</code> 字段常常被静默忽略？`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · Prefix Caching 与显式缓存断点" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务引擎与协议网关" },
    { href: "ch/14-modalities.html", label: "第 14 章 · 多模态输入（图像/文档）差异" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 流式事件与延迟指标" }
  ],
  glossary: [
    { en: "Messages API (/v1/messages)", zh: "Anthropic 核心对话端点", hint: "Anthropic 统一处理文本、多模态、工具调用与思考块的主入口" },
    { en: "Content Blocks", zh: "强类型内容块", hint: "响应与消息体由 type 区分的有序块数组组成（text / tool_use / tool_result / thinking）" },
    { en: "x-api-key & anthropic-version", zh: "Anthropic 认证与版本头", hint: "与 OpenAI Bearer 不同的请求头组合，curl 直调时缺版本号常报 400" },
    { en: "cache_control", zh: "显式缓存断点标记", hint: "Anthropic 协议用来显式声明前缀缓存切点的字段；开源引擎多靠自动 Prefix Caching" },
    { en: "Extended Thinking", zh: "扩展思考模式", hint: "在回复前输出独立 thinking 内容块的推理机制，开源侧依赖推理模型与 Parser 映射" },
    { en: "Typed Stream Events", zh: "强类型流式事件", hint: "按 message_start → content_block_start/delta/stop → message_stop 状态机推送的 SSE 事件" }
  ],
  heroViz: {
    type: "decision",
    tag: "协议选型与迁移对照台",
    title: "Anthropic 兼容 vs OpenAI 兼容：四类真实架构场景怎么选？",
    sub: "根据你当前的客户端生态、自建平台形态与高级特性依赖切换决策",
    choices: [
      {
        label: "现有栈绑定 Claude 生态",
        metrics: [
          { label: "推荐方案", value: "暴露 Anthropic 兼容端点", tone: "good" },
          { label: "客户端改动", value: "仅换 base_url / 环境变量", tone: "good" },
          { label: "重点验证项", value: "tool_use 块 + 流式事件", tone: "warn" }
        ],
        summary: String.raw`团队主力在使用 Claude Code、Claude Agent SDK，或已有大量基于 Anthropic Messages API <code>content[]</code> 块与 <code>tool_use</code> 写的业务代码。`,
        recommend: String.raw`- 直接在自建推理引擎（vLLM / SGLang 原生或前端协议网关）暴露 <code>/v1/messages</code> 端点。
- 通过环境变量（如 <code>ANTHROPIC_BASE_URL</code> 与密钥变量）注入端点，零改动保留原有 Agent 循环与工具编排。
- 专门回归测试多轮 <code>tool_use</code> → <code>tool_result</code> 块拼接与流式 <code>text_stream</code>。`,
        avoid: String.raw`- 为了迁到开源模型而花几周重写整套 Claude Agent SDK 的客户端逻辑——维护一套薄协议适配层比改业务代码便宜得多。`
      },
      {
        label: "从零启动新应用 / 通用平台",
        metrics: [
          { label: "推荐默认协议", value: "OpenAI Chat Completions", tone: "good" },
          { label: "引擎覆盖度", value: "最广（全行业默认优先）", tone: "good" },
          { label: "生态可移植性", value: "最高", tone: "good" }
        ],
        summary: String.raw`全新的 AI 应用或内部中台，尚未绑定任何一家厂商 SDK，希望以最小心智负担覆盖最多开源引擎和托管供应商。`,
        recommend: String.raw`- 遵循原文建议：新应用默认选 <strong>OpenAI 兼容 API</strong> 作为主接入面。
- 若强依赖确定性机器可读输出，同时核对目标后端对 <strong>Structured Outputs</strong> 约束解码的支持度。`,
        avoid: String.raw`- 在没有任何 Claude 客户端历史包袱的情况下，仅因觉得 Schema 好看就全线采用 Anthropic 协议，导致未来对接小众引擎或评测工具时频繁自己写转换脚本。`
      },
      {
        label: "企业统一推理平台（双协议）",
        metrics: [
          { label: "推荐架构", value: "单模型权重 + 双协议入口", tone: "accent" },
          { label: "GPU 显存复用", value: "100% 共享同一模型实例", tone: "good" },
          { label: "进阶注意项", value: "双入口模板对齐以享缓存", tone: "warn" }
        ],
        summary: String.raw`平台团队服务公司内多个研发组：有人用 Claude Code（讲 Anthropic 语），有人用 Cline/自研服务（讲 OpenAI 语），底层只想运维一套开源模型集群。`,
        recommend: String.raw`- 在同一套 vLLM / SGLang / 统一网关上同时开启 <code>/v1/chat/completions</code> 与 <code>/v1/messages</code>。
- 底层模型权重、Continuous Batching 队列和 KV Cache 池完全共享，按业务需要自由分配客户端协议。`,
        avoid: String.raw`- 为两种协议分别起两套物理 GPU 集群——不仅白白浪费一半显存，还切碎了批处理规模与前缀缓存热度。`
      },
      {
        label: "强依赖高级特性迁移",
        metrics: [
          { label: "特性兼容风险", value: "高（易静默忽略或 400）", tone: "bad" },
          { label: "高危特性清单", value: "cache_control / thinking / PDF", tone: "warn" },
          { label: "必做动作", value: "抓包核对响应字段", tone: "accent" }
        ],
        summary: String.raw`原应用重度依赖 Anthropic 的 PDF <code>document</code> 块、显式 <code>cache_control</code> 计费统计，或 <code>thinking</code> 预算控制。`,
        recommend: String.raw`- 迁移前做逐特性契约测试：确认自建后端是否把 <code>&lt;think&gt;</code> 正确封装为 <code>thinking</code> 块，以及自动 Prefix Caching 能否等价替代显式 <code>cache_control</code>。
- 对 <code>document</code> (PDF) / <code>image</code> 输入，先确认开源底座是纯文本 LLM 还是 VLM，必要时在网关前置 PDF 文本提取。`,
        avoid: String.raw`- 看见 API 返回 HTTP 200 就以为高级参数生效了——很多兼容层对不认识的 <code>cache_control</code> 或 <code>thinking</code> 字段采取『静默丢弃』策略，上线后才发现缓存命中统计全为 0。`
      }
    ],
    caption: "协议层与模型权重完全正交：选 OpenAI 还是 Anthropic 兼容端点，取决于你的客户端栈，而不是你要跑哪个开源模型。"
  },
  sections: [
    {
      anchor: "What is an Anthropic-compatible API?",
      badge: "协议设计 · 内容块与强类型事件流",
      title: "为什么出现第二套事实标准：看懂 Anthropic Messages API 的结构映射",
      md: String.raw`随着 Claude 系列模型凭借 **Claude Code** 与 **Claude Agent SDK** 在编程智能体领域迅速普及，越来越多工具与框架原生说上了 Anthropic 的 Messages API。

从数据结构上看，Anthropic 协议从诞生起就采用**强类型内容块（Content Blocks）**设计：每条消息的 <code>content</code> 可以是一个有序块数组，把自然语言文本（<code>text</code>）、深度思考（<code>thinking</code>）、发起工具调用（<code>tool_use</code>）、回填工具结果（<code>tool_result</code>）乃至图片/文档块（<code>image</code> / <code>document</code>）整齐地装在同一个结构里；流式响应则是一个严谨的**块级状态机**（<code>message_start</code> → <code>content_block_start</code> → <code>content_block_delta</code> → <code>content_block_stop</code> → <code>message_delta</code> → <code>message_stop</code>）。

当自建开源推理引擎暴露 Anthropic 兼容端点时，协议适配层需要完成下图所示的双向翻译：`,
      viz: {
        type: "svg",
        tag: "协议映射图",
        title: "Anthropic Messages API 请求/响应内容块与开源推理引擎映射图",
        sub: "左侧是 Anthropic 协议字段，中间兼容层完成模板/解析器映射，右侧由开源权重执行实际推理",
        svg: '<svg viewBox="0 0 640 286" role="img" aria-label="Anthropic Messages API 请求内容块结构到开源推理引擎与响应内容块的双向映射图">' +
          '<defs>' +
          '<marker id="ant-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-a)"/></marker>' +
          '<marker id="ant-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-good)"/></marker>' +
          '<marker id="ant-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-c)"/></marker>' +
          '</defs>' +
          '<rect x="16" y="16" width="184" height="254" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>' +
          '<text x="108" y="37" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-a)">Anthropic 请求体</text>' +
          '<text x="108" y="53" text-anchor="middle" font-size="11" fill="var(--fig-muted)">POST /v1/messages</text>' +
          '<rect x="28" y="64" width="160" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>' +
          '<text x="108" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Headers</text>' +
          '<text x="108" y="93" text-anchor="middle" font-size="11" fill="var(--fig-muted)">x-api-key + version</text>' +
          '<rect x="28" y="106" width="160" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>' +
          '<text x="108" y="122" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">顶层 system + tools</text>' +
          '<text x="108" y="136" text-anchor="middle" font-size="11" fill="var(--fig-warn)">max_tokens（必填！）</text>' +
          '<rect x="28" y="150" width="160" height="58" rx="6" fill="var(--surface)" stroke="var(--fig-c)"/>' +
          '<text x="108" y="167" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">messages[].content[]</text>' +
          '<text x="108" y="183" text-anchor="middle" font-size="11" fill="var(--fig-ink)">text / tool_use</text>' +
          '<text x="108" y="198" text-anchor="middle" font-size="11" fill="var(--fig-ink)">tool_result / image</text>' +
          '<rect x="28" y="216" width="160" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>' +
          '<text x="108" y="234" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">高级扩展字段</text>' +
          '<text x="108" y="250" text-anchor="middle" font-size="11" fill="var(--fig-muted)">cache_control · thinking</text>' +
          '<rect x="236" y="16" width="176" height="254" rx="10" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.6"/>' +
          '<text x="324" y="37" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-c)">兼容适配翻译层</text>' +
          '<text x="324" y="53" text-anchor="middle" font-size="11" fill="var(--fig-muted)">引擎原生或协议网关</text>' +
          '<rect x="248" y="68" width="152" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="324" y="86" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">入站模板转译</text>' +
          '<text x="324" y="102" text-anchor="middle" font-size="11" fill="var(--fig-muted)">顶层 system → 模板头</text>' +
          '<rect x="248" y="122" width="152" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="324" y="140" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">缓存与特性降级</text>' +
          '<text x="324" y="157" text-anchor="middle" font-size="11" fill="var(--fig-muted)">交由自动 Prefix Cache</text>' +
          '<rect x="248" y="178" width="152" height="78" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>' +
          '<text x="324" y="198" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">出站内容块封装</text>' +
          '<text x="324" y="216" text-anchor="middle" font-size="11" fill="var(--fig-ink)">&lt;think&gt; → thinking 块</text>' +
          '<text x="324" y="232" text-anchor="middle" font-size="11" fill="var(--fig-ink)">&lt;tool_call&gt; → tool_use</text>' +
          '<text x="324" y="248" text-anchor="middle" font-size="11" fill="var(--fig-muted)">封装强类型 SSE 事件流</text>' +
          '<rect x="448" y="16" width="176" height="254" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>' +
          '<text x="536" y="37" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-good)">开源推理引擎</text>' +
          '<text x="536" y="53" text-anchor="middle" font-size="11" fill="var(--fig-muted)">vLLM / SGLang / MAX</text>' +
          '<rect x="460" y="72" width="152" height="50" rx="6" fill="var(--surface)" stroke="var(--fig-good)"/>' +
          '<text x="536" y="93" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">统一开源权重</text>' +
          '<text x="536" y="111" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Llama / Qwen / DeepSeek</text>' +
          '<rect x="460" y="138" width="152" height="50" rx="6" fill="var(--surface)" stroke="var(--fig-good)"/>' +
          '<text x="536" y="159" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">自动 Prefix Cache</text>' +
          '<text x="536" y="177" text-anchor="middle" font-size="11" fill="var(--fig-muted)">APC / RadixAttention</text>' +
          '<rect x="460" y="204" width="152" height="50" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="536" y="225" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Tool / Reason Parser</text>' +
          '<text x="536" y="243" text-anchor="middle" font-size="11" fill="var(--fig-muted)">抽取标签与结构化参数</text>' +
          '<line x1="200" y1="112" x2="228" y2="112" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#ant-a)"/>' +
          '<line x1="412" y1="112" x2="440" y2="112" stroke="var(--fig-c)" stroke-width="2" marker-end="url(#ant-c)"/>' +
          '<line x1="448" y1="216" x2="420" y2="216" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#ant-g)"/>' +
          '<line x1="236" y1="216" x2="208" y2="216" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#ant-g)"/>' +
          '</svg>',
        caption: "兼容层最考验功力的不是文本转发，而是出站时把开源模型的推理标签与工具调用精准还原为 Anthropic 内容块与事件流。"
      },
      readTip: "左侧开篇交代了生态动因（Claude Code 与 Claude Agent SDK），核心抓住一点：兼容层改变的只是『外表面协议』，底层依然跑你自己的开源模型权重。",
      pitfall: "别把响应解析想当然写成 OpenAI 风格：Anthropic 的非流式文本在 response.content[0].text，且当模型先思考或调工具时，content[0] 很可能是 thinking 块或 tool_use 块而不是 text 块，遍历 content[] 按 block.type 过滤才是健壮写法。"
    },
    {
      anchor: "How to call an Anthropic-compatible API",
      badge: "操作菜谱 · Day-1 高频踩坑四件套",
      title: "接通 Anthropic 兼容端点的四个隐蔽细节：少写 /v1、必填 max_tokens 与环境变量",
      md: String.raw`对照左侧给出的 Python SDK 与 <code>curl</code> 示例，有四个从 OpenAI 迁移过来的工程师 **Day 1 几乎必踩** 的细节，请直接对照排雷：

1. **<code>base_url</code> 不要手多加 <code>/v1</code>（头号 404 陷阱）**
   看左侧第 38 行代码：<code>base_url="https://your-custom-endpoint.com"</code>（**末尾没有 <code>/v1</code>**），而第 57 行 <code>curl</code> 访问的是 <code>.../v1/messages</code>！因为 Anthropic 官方 SDK 会自动帮你拼上 <code>/v1/messages</code>；如果沿用 OpenAI SDK 的肌肉记忆填了 <code>https://host/v1</code>，请求就会发到 <code>/v1/v1/messages</code> 直接 404！
2. **<code>max_tokens</code> 是必填字段**
   OpenAI Chat Completions 可以省略 <code>max_tokens</code>，但 Anthropic Messages API 强制要求每次请求都显式传入 <code>max_tokens</code>（如第 44 行的 <code>max_tokens=1024</code>），漏传通常直接被校验层 400 拒绝。
3. **双 Header 组合认证**
   手写 HTTP / <code>curl</code> 调用时，鉴权头不是 <code>Authorization: Bearer</code>，而是 <code>x-api-key</code> **加上** <code>anthropic-version: 2023-06-01</code>。
4. **流式消费封装 <code>messages.stream()</code> 与上下文管理器**
   左侧第 84–92 行使用了 <code>with client.messages.stream(...) as stream:</code> 迭代 <code>stream.text_stream</code>。在兼容后端上，如果底层发出的 SSE <code>event:</code> 名称或 <code>content_block_delta</code> 格式稍有偏差，官方 SDK 的严格事件校验就会直接抛异常，所以务必像原文第 95 行警告的那样，用真实工具调用和长回复实测流式兼容度。`,
      readTip: "精读左侧代码时，把第 38 行的 base_url、第 44–45 行的 max_tokens 与顶层 system、以及第 58–59 行的两个请求头和上一篇 OpenAI-compatible API 并排对照，记忆最牢。",
      pitfall: "很多团队通过环境变量（如 ANTHROPIC_BASE_URL / ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN）把 Claude Code 指向自建服务；不同客户端或代理网关读取的变量名略有差异，且若同时存在旧的真实 Anthropic 密钥环境变量，可能触发『双头冲突』或误打到公网官方 API！"
    },
    {
      anchor: "Things to keep in mind",
      badge: "兼容深水区 · 三级特性风险雷达",
      title: "HTTP 200 不等于全兼容：模态、Prompt Caching 与 Extended Thinking 的真相",
      md: String.raw`原文这一节的含金量最高——它拆解了所有「看似兼容、上线掉链子」的深水区。把各项能力按开源兼容层的真实可用度分为三级，上线前逐项验明正身：

| 兼容层级 | 字段 / 特性 | 开源推理后端的真实表现 | 工程核验动作 |
| :--- | :--- | :--- | :--- |
| **Tier 1 · 稳健可用** | <code>model</code>、<code>messages</code>（纯文本）、<code>system</code>、<code>max_tokens</code>、基础流式 | 几乎所有兼容实现（vLLM / SGLang / LiteLLM 等）都能稳定跑通 | 用 <code>/v1/models</code> 核对模型 ID 即可 |
| **Tier 2 · 依赖解析器** | <code>tools</code>、<code>tool_use</code> / <code>tool_result</code> 块、<code>tool_choice</code> | 依赖开源模型自身的工具训练与后端 <code>tool-call-parser</code>；部分 <code>tool_choice</code> 强制模式可能不支持 | 必测多工具并发调用与工具报错回填 |
| **Tier 3 · 高危降级区** | **多模态块**（<code>image</code>、<code>document</code> PDF） | 纯文本开源 LLM（如标准 Llama/DeepSeek 文本权重）直接报错拒收；PDF <code>document</code> 块极少被原生支持 | 查底座是否为 VLM；PDF 需在网关层预解析成文本 |
| **Tier 3 · 高危降级区** | **Prompt Caching**（<code>cache_control</code>） | <strong>最隐蔽的语义差</strong>：Anthropic 需要客户端显式打 <code>cache_control</code> 断点；而 vLLM/SGLang 走的是<strong>自动 Prefix Caching</strong>，兼容层常忽略该标记，甚至不回传 <code>cache_read_input_tokens</code> 指标 | 别只看客户端返回的 cache 字段，直接看引擎侧 Prometheus 的 prefix cache 命中率 |
| **Tier 3 · 高危降级区** | **Extended Thinking**（<code>thinking</code> 参数与块） | 仅在推理模型（DeepSeek-R1 / Qwen3 等）+ 开启 <code>reasoning-parser</code> 时才能正确封出 <code>thinking</code> 块；<code>budget_tokens</code> 往往无法精确硬控 | 实测检查返回数组里思考内容是被隔离在 <code>thinking</code> 块还是混进了 <code>text</code> 块 |`,
      readTip: "对照左侧第 139–151 行的两级列表（Modalities 与 Advanced features），把它当成『迁移 Claude 应用到开源模型』的必检红线清单。",
      pitfall: "特别警惕 Prompt Caching 的语义错位：如果你的成本核算或 Agent 上下文策略强依赖响应里的 usage.cache_read_input_tokens 来判断缓存是否生效，切到忽略 cache_control 的开源兼容层后，可能误判缓存失效而触发无意义的降级或告警。"
    },
    {
      anchor: "When to use it",
      badge: "架构取舍 · 什么时候该提供双协议",
      title: "别被协议牵着鼻子走：何时坚持 OpenAI，何时暴露 Anthropic，何时双协议共存",
      md: String.raw`原文在这一节与第一则 FAQ 给出了一条极其务实的工程铁律：**选哪种协议，只看你上游的客户端与工具链生态，而不取决于你打算运行哪一款大模型**。

- **优先 Anthropic 兼容**：已有 Claude Code、Claude Agent SDK 或大量 Anthropic 风格 <code>tool_use</code> 业务代码，不想重写集成层。
- **优先 OpenAI 兼容**：全新立项、需要对接最多评测/网关/框架工具、或计划在大量开源推理框架之间高频切换。
- **平台级最佳实践——双协议共存**：现代推理服务（或前置协议网关）完全可以在同一组 GPU 实例上**同时监听 <code>/v1/chat/completions</code> 与 <code>/v1/messages</code>**。模型权重只加载一份，显存和批处理队列完全共享。

**双协议共存时的一个进阶细节**：如果公司内有两组业务分别用 OpenAI 和 Anthropic 协议调用同一个底座模型，并且希望它们能共享同一份系统提示词的 **Prefix Cache**，务必验证两个协议入口最终经 Chat Template 渲染出的 **Token ID 序列是否逐字完全一致**——哪怕多了一个换行符，前缀缓存就无法跨协议共享。`,
      readTip: "把左侧『When to use it』和 FAQ 第一问放在一起读，重点体会『The model behind either endpoint can be the same; only the API surface changes』这句话的架构解耦意味。",
      pitfall: "不要在客户端代码里硬编码同时维护两套手写 HTTP 调用分支去兼容两家协议——应该把协议差异收敛在推理网关层，让业务客户端只讲它原本最顺手的那一种语言。"
    },
    {
      anchor: "What is the difference between the OpenAI API and the Anthropic API?",
      badge: "参考速查 · 7 维语义精确对照",
      title: "OpenAI API vs Anthropic API：7 个维度的精确对照与代理转换陷阱",
      md: String.raw`原文末尾给出了一张精炼的 5 行对比表；在实际开发兼容层或排查转换 Bug 时，我们把最关键的 2 项工程隐含差异（角色轮次规则与缓存协议）补全，形成下面这张 **7 维速查表**：

| 对比维度 | OpenAI API | Anthropic API | 协议转换 / 排雷注意点 |
| :--- | :--- | :--- | :--- |
| **主对话端点** | <code>/v1/chat/completions</code>（或新版 Responses API） | <code>/v1/messages</code> | Anthropic SDK 的 <code>base_url</code> **不含** <code>/v1</code> |
| **鉴权与版本头** | <code>Authorization: Bearer ...</code> | <code>x-api-key</code> + <code>anthropic-version</code> | 网关鉴权需同时识别两类 Header |
| **System Prompt 位置** | 放在 <code>messages</code> 数组中（<code>role: "system"</code> / <code>"developer"</code>） | 顶层独立字段 <code>system</code>（字符串或文本块数组） | 转译器需抽取/回插系统提示词，确保落入模板头部 |
| **最大输出长度** | <code>max_tokens</code> / <code>max_completion_tokens</code>（可选） | <code>max_tokens</code>（**必填**） | 从 OpenAI 转 Anthropic 时必须补默认上限值 |
| **工具调用与回填** | 独立 <code>tool_calls</code> 字段 + 专用 <code>role: "tool"</code> 消息 | <code>assistant</code> 含 <code>tool_use</code> 块；<code>user</code> 含 <code>tool_result</code> 块 | Anthropic 要求 <code>user</code> / <code>assistant</code> 严格交替，多个工具结果需合并到同一条 <code>user</code> 消息的块数组中 |
| **流式 SSE 模型** | 增量 <code>choices[].delta</code> JSON 块 + <code>data: [DONE]</code> | 强类型生命周期事件（<code>content_block_start/delta/stop</code> 等） | 代理层翻译流式工具调用时必须维护块索引状态机 |
| **前缀缓存机制** | 云端自动缓存 / 开源引擎自动 Prefix Caching | 显式 <code>cache_control</code> 断点声明 + 细分读/写 Token 统计 | 开源引擎用自动缓存承接，但统计指标需单独对齐 |`,
      readTip: "左侧原文的 5 行对比表是绝佳的面试与架构设计速查卡；收藏本节补齐的第 5 行『user/assistant 严格交替 + tool_result 放进 user 块』，这是自写 OpenAI↔Anthropic 代理时排名第一的 400 报错原因。",
      pitfall: "把 OpenAI 的多轮对话（可能出现连续两条 user 消息，或者多条独立的 role: tool 消息）直接 1:1 映射成 Anthropic messages 数组时，若没有合并相邻同角色消息，严格遵循 Anthropic 规范的客户端或校验器会立刻拒收。"
    }
  ],
  checks: [
    {
      q: "把 Anthropic Python SDK 指向自建兼容端点时，为什么经常遇到 404 或 400 错误？最先该检查哪三处配置？",
      a: String.raw`最先检查：① **<code>base_url</code> 是否多写了 <code>/v1</code>**（Anthropic SDK 会自动拼接 <code>/v1/messages</code>，多写会变成 <code>/v1/v1/messages</code> 报 404）；② 请求是否漏传了必填的 **<code>max_tokens</code>**；③ 若用 <code>curl</code> 直调，是否带齐了 **<code>x-api-key</code> 与 <code>anthropic-version</code>** 两个 Header。`
    },
    {
      q: "Anthropic API 的 Prompt Caching（cache_control）和 vLLM / SGLang 的 Prefix Caching 在机制上有什么区别？迁移时要注意什么？",
      a: String.raw`Anthropic 采用**显式声明断点**（在特定内容块上标注 <code>cache_control: {"type": "ephemeral"}</code>）并在响应里返回细分的缓存读写 token 计数；而 vLLM（APC）与 SGLang（RadixAttention）采用**服务端自动前缀匹配缓存**。开源兼容层通常会静默忽略 <code>cache_control</code> 字段并交给引擎自动缓存，因此迁移时必须直接观测引擎侧的 prefix cache 命中率，切勿盲信客户端字段。`
    },
    {
      q: "团队既有人用 Claude Code（Anthropic 协议），又有人用 OpenAI SDK，是否需要部署两套独立的 GPU 模型实例？",
      a: String.raw`不需要。协议层与底层模型权重完全解耦：可以在同一套开源推理引擎（或前置双协议网关）上同时暴露 <code>/v1/chat/completions</code> 与 <code>/v1/messages</code>，共享同一份 GPU 模型权重、连续批处理队列与 KV Cache 池。只需留意两端渲染后的模板前缀是否一致，以最大化前缀缓存复用。`
    }
  ]
});
