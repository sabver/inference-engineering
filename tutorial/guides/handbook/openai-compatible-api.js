/* 伴读解说 · OpenAI-compatible API（LLM Inference Handbook · 模型交互与协议）
   体裁诊断：Diátaxis How-to Guide（操作指南）
   主心智模型：Diátaxis · 体裁分治与决策查表（副模型：多后端迁移排雷速查）
*/
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/openai-compatible-api.md", {
  title: "OpenAI 兼容 API：零改业务代码切换推理后端的事实标准与排雷手册",
  enTitle: "OpenAI-compatible API",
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
  secondaryModelLabel: "副模型 · 多后端兼容排雷查表",
  modelWhy: "原文是一篇典型的实战操作指南（定义、价值、Python/curl 流式与模型发现代码、成本与架构 FAQ）。用 Diátaxis 决策台 + 兼容差异速查表来伴读，可以让你直接落地『从闭源切自建 / 多后端网关路由』，同时躲开 Responses API、SSE 分片与参数漂移这些生产暗坑。",
  tldr: String.raw`OpenAI 兼容 API（核心为 <code>/v1/chat/completions</code> + <code>/v1/models</code> + SSE 流式协议）是 LLM 推理界的事实接口标准，让你只改 <code>base_url</code> 和 <code>model</code> 就能把业务从闭源 API 无痛切到 vLLM、SGLang、TRT-LLM 或 MAX；但<strong>接口兼容不等于行为等价，更不自带省钱</strong>——真正决定成本与体验的是底层引擎、GPU 利用率与高级参数兼容度。`,
  crux: String.raw`把 OpenAI SDK 里的 <code>base_url</code> 指向本地 vLLM 或 SGLang 只需要改两行代码——那为什么真正上线迁移时，团队仍频频在流式 <code>usage</code> 统计、<code>tool_calls</code> 增量拼接、<code>max_tokens</code> 字段名和 GPU 账单上踩坑？`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务引擎与路由" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 流式 SSE、TTFT 与 TPOT" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理提升 GPU 利用率" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Offloading 与 PD 分离降本" }
  ],
  glossary: [
    { en: "Drop-in Replacement", zh: "无缝即插替换", hint: "不重写上层 SDK 和业务编排，仅换端点地址与模型名即可切换推理后端" },
    { en: "Chat Completions API", zh: "对话补全接口", hint: "即 POST /v1/chat/completions，目前跨开源引擎支持最广的最大公约数接口" },
    { en: "Responses API", zh: "新版响应接口", hint: "OpenAI 官方力推的新接口形态，但在开源自建引擎中的覆盖度参差不齐" },
    { en: "SSE (Server-Sent Events)", zh: "服务端流式推送", hint: "stream=True 时基于 text/event-stream 逐块推送增量 token delta 的 HTTP 机制" },
    { en: "/v1/models", zh: "模型发现端点", hint: "查询后端当前加载并接受哪些 model ID 的标准接口，防模型名拼错 404" },
    { en: "Extra Body", zh: "扩展透传参数", hint: "OpenAI SDK 中用于向 vLLM/SGLang 传递非标推理参数（如 top_k）的逃生舱" }
  ],
  heroViz: {
    type: "decision",
    tag: "接入与迁移决策台",
    title: "OpenAI 兼容 API 四大实战场景：怎么切、查什么、别踩什么坑",
    sub: "按你当前的迁移或架构目标切换标签，获取直接可执行的核对清单",
    choices: [
      {
        label: "从闭源切开源自建",
        metrics: [
          { label: "代码改动面", value: "仅 base_url + model", tone: "good" },
          { label: "头号隐藏风险", value: "Tool / Reasoning 解析差异", tone: "warn" },
          { label: "成本结构变化", value: "按 Token → 按 GPU 小时", tone: "accent" }
        ],
        summary: String.raw`现有业务用官方 OpenAI Python/TS SDK 写成，准备迁到自建 GPU 集群（vLLM / SGLang / MAX）以控隐私或降单位成本。`,
        recommend: String.raw`- 先用 <code>GET /v1/models</code> 确认服务端暴露的精确 <code>model</code> ID（或启动时显式设 <code>--served-model-name</code>）。
- 内网测试可用 <code>api_key="EMPTY"</code>，但上生产网关前务必启用真实 Bearer 鉴权与配额限流。
- 用生产真实流量回放验证 <code>tool_calls</code>、<code>response_format</code> 与长上下文截断行为。`,
        avoid: String.raw`- 以为接口跑通就等价于原模型质量与延迟——不同开源底座的 Chat Template、停止符和吞吐曲线截然不同，必须单独调优采样参数与并发上限。`
      },
      {
        label: "多模型网关路由与容灾",
        metrics: [
          { label: "建议公共协议", value: "/v1/chat/completions", tone: "good" },
          { label: "主备切换难度", value: "低（Schema 一致）", tone: "good" },
          { label: "高频坑点", value: "非标参数 & 错误码漂移", tone: "warn" }
        ],
        summary: String.raw`同时对接自建开源模型、托管 API（Together / Fireworks 等）与闭源主备兜底，需要统一网关做路由、限流与熔断。`,
        recommend: String.raw`- 网关对外统一收敛在 <code>/v1/chat/completions</code> 的「最大公约数」字段集。
- 把仅某家后端支持的扩展参数（如 <code>top_k</code>、<code>guided_json</code>）隔离在网关适配器中，禁止透传泄露到业务代码。
- 统一归一化各后端的 429/503 错误码与 <code>usage</code> 计费字段。`,
        avoid: String.raw`- 在多后端混部体系里直接强依赖 OpenAI 最新 Responses API 特性，导致切回开源备用集群时整个容灾链路不可用。`
      },
      {
        label: "流式 SSE 与工具调用排雷",
        metrics: [
          { label: "核心体验指标", value: "TTFT 与 TPOT 平滑度", tone: "accent" },
          { label: "流式计费开关", value: "include_usage: true", tone: "warn" },
          { label: "常见崩溃点", value: "空 choices 尾帧 & 增量拼接", tone: "bad" }
        ],
        summary: String.raw`对话 UI 或 Agent 启用了 <code>stream=True</code>，同时需要统计 token 消耗并支持流式工具调用与推理思考链。`,
        recommend: String.raw`- 流式读取 <code>chunk.choices[0].delta</code> 前，<strong>务必先判空</strong> <code>if chunk.choices:</code>——开启 <code>stream_options={"include_usage": True}</code> 时，最后一个统计帧的 <code>choices</code> 往往是空数组！
- 做好增量 <code>delta.tool_calls</code> 按 <code>index</code> 拼接的单元测试，并在反向代理（Nginx/Envoy）关闭响应缓冲（<code>X-Accel-Buffering: no</code>）。`,
        avoid: String.raw`- 直接把 Nginx 默认缓冲套在 SSE 接口上，结果服务端 50ms 吐出首字，前端却硬生生憋到生成完毕才整段弹出，彻底毁掉流式 TTFT。`
      },
      {
        label: "成本账：换接口能省钱吗？",
        metrics: [
          { label: "兼容接口本身降本", value: "$0（只是统一语法）", tone: "warn" },
          { label: "托管兼容商计费", value: "仍按 Token 付费", tone: "accent" },
          { label: "自建划算门槛", value: "持续稳定高利用率", tone: "good" }
        ],
        summary: String.raw`评估切换 OpenAI 兼容自建部署是否真的比按 Token 付费更省钱，避免陷入「买了卡却更贵」的误区。`,
        recommend: String.raw`- 先用真实日均与峰谷流量曲线算出平均 GPU 利用率；只有稳定高负载场景，自建（叠加 Prefix Caching / KV Offload / PD 分离）单 Token 成本才会显著低于 Serverless。
- 峰谷差极大的业务采用「基线自建 + 峰值溢出到兼容 Serverless」的混合路由，接口零改动即可无缝切流。`,
        avoid: String.raw`- 把日均利用率不到 5% 的内部小流量工具迁到 24 小时常驻 8×H100 上，结果折算单 Token 成本比直接调云端 API 贵出十倍。`
      }
    ],
    caption: "OpenAI 兼容层的真正价值不是『免费降本』，而是把架构选择权（闭源 / 托管 / 自建）从业务代码里彻底解耦出来。"
  },
  sections: [
    {
      anchor: "What is an OpenAI-compatible API?",
      badge: "协议定位 · 事实标准的解耦层",
      title: "『说同一种语言，但不一定是同一个大脑』：OpenAI 兼容层的系统拓扑",
      md: String.raw`原文用了一个非常传神的比喻：OpenAI 兼容 API 只是**说同一种语言（接口 Schema、URL 路径、鉴权头）**，背后运行着的可以是完全不同的模型与硬件设施。

尽管 OpenAI 从未正式把它提交给 IETF/W3C 成为官方法定标准，但 2022 年底 ChatGPT 爆发后，整个 AI 工具链（SDK、LangChain/LlamaIndex、评测框架、Agent Harness、网关插件）都围绕它的 REST 契约长了出来——结果它自然演变成了 LLM 推理界的 **POSIX 接口**。

把视角拉到系统架构图，你会发现 OpenAI 兼容层恰好卡在**业务应用层**与**异构推理引擎层**的咽喉位置：`,
      viz: {
        type: "svg",
        tag: "系统拓扑图",
        title: "统一 OpenAI 兼容协议网关对接多推理后端架构图",
        sub: "客户端只面向单一 /v1/* 契约编程，路由网关下方可以自由替换或混部任何主流开源与托管引擎",
        svg: '<svg viewBox="0 0 640 264" role="img" aria-label="统一 OpenAI 兼容协议网关对接 vLLM、SGLang、TensorRT-LLM、MAX 与托管服务架构图">' +
          '<defs>' +
          '<marker id="oai-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-a)"/></marker>' +
          '<marker id="oai-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-good)"/></marker>' +
          '</defs>' +
          '<rect x="16" y="20" width="144" height="224" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
          '<text x="88" y="42" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-ink)">客户端与生态</text>' +
          '<rect x="28" y="58" width="120" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>' +
          '<text x="88" y="80" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">OpenAI Python/TS</text>' +
          '<rect x="28" y="108" width="120" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>' +
          '<text x="88" y="130" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">Agent / 评测框架</text>' +
          '<rect x="28" y="158" width="120" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>' +
          '<text x="88" y="180" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">curl / 业务微服务</text>' +
          '<text x="88" y="226" text-anchor="middle" font-size="11" fill="var(--fig-muted)">零改动切后端</text>' +
          '<rect x="218" y="20" width="166" height="224" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.8"/>' +
          '<text x="301" y="42" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-a)">OpenAI 兼容协议层</text>' +
          '<rect x="230" y="56" width="142" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>' +
          '<text x="301" y="77" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">/v1/chat/completions</text>' +
          '<rect x="230" y="100" width="142" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="301" y="119" text-anchor="middle" font-size="11" fill="var(--fig-ink)">/v1/models · embeddings</text>' +
          '<rect x="230" y="140" width="142" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="301" y="159" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">网关治理职责</text>' +
          '<text x="301" y="175" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Bearer 鉴权 / 限流 / 路由</text>' +
          '<rect x="230" y="194" width="142" height="36" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>' +
          '<text x="301" y="216" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">SSE 实时流式转发</text>' +
          '<rect x="442" y="20" width="182" height="224" rx="10" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.4"/>' +
          '<text x="533" y="42" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-good)">可替换推理后端</text>' +
          '<rect x="456" y="56" width="154" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-good)"/>' +
          '<text x="533" y="76" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">vLLM / SGLang 集群</text>' +
          '<rect x="456" y="98" width="154" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-good)"/>' +
          '<text x="533" y="118" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">TensorRT-LLM / MAX</text>' +
          '<rect x="456" y="140" width="154" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="533" y="160" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">托管 API (Fireworks等)</text>' +
          '<rect x="456" y="182" width="154" height="48" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>' +
          '<text x="533" y="201" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">引擎各自负责</text>' +
          '<text x="533" y="219" text-anchor="middle" font-size="11" fill="var(--fig-muted)">模板 / KV 调度 / Parser</text>' +
          '<line x1="160" y1="76" x2="210" y2="76" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#oai-a)"/>' +
          '<line x1="160" y1="126" x2="210" y2="126" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#oai-a)"/>' +
          '<line x1="160" y1="176" x2="210" y2="176" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#oai-a)"/>' +
          '<line x1="384" y1="72" x2="448" y2="72" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#oai-g)"/>' +
          '<line x1="384" y1="114" x2="448" y2="114" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#oai-g)"/>' +
          '<line x1="384" y1="156" x2="448" y2="156" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#oai-g)"/>' +
          '</svg>',
        caption: "架构隔离带来的最大红利：应用团队专注业务与 Prompt，推理基建团队可以在网关下方无缝升级引擎、量化权重或切卡。"
      },
      readTip: "前两节交代了历史脉络与解耦价值，可以快速通读，把精力留给第三节的代码细节与第四节的成本 FAQ。",
      pitfall: "很多自研内部推理服务喜欢自己发明一套专有 RPC/HTTP JSON 格式，短期看似省事，但很快就会发现市面上所有评测工具、Agent Harness 和网关插件全都接不进来，最后还是得补写一层 OpenAI 兼容转译器。"
    },
    {
      anchor: "Why does compatibility matter?",
      badge: "架构红利 · 解除锁定与版本分叉",
      title: "解耦三件事与一个容易忽略的协议分叉：Chat Completions vs Responses API",
      md: String.raw`原文总结了兼容性的三大直接收益：**即插即换（Drop-in replacement）**、**平滑迁移（Seamless migration）**与**生态一致（Consistent integration）**——vLLM、SGLang、MAX 等主流推理框架全部开箱内置 OpenAI 兼容服务端。

但读到下一节开头时，务必留心原文埋下的一个非常现实的协议分叉提示：
- **Chat Completions API（<code>/v1/chat/completions</code>）**：无状态、契约极其稳定，几乎 100% 的开源推理引擎、第三方云商和老牌 SDK 都优先完整支持，是当前**跨后端可移植性的最大公约数**。
- **Responses API（<code>/v1/responses</code>）**：OpenAI 官方文档如今向新托管应用力推的新接口（原生把服务端状态、内置工具、思考过程块等糅进统一模型），但在各大开源推理框架中的兼容完整度参差不齐。

**选型原则**：如果你的核心诉求是「随时能无缝切到自建开源模型或多供应商容灾」，业务抽象层应牢牢锚定在 **Chat Completions API**；只有在明确接受绑定或已验证目标开源引擎完整支持 Responses API 的前提下，才使用新端点。`,
      readTip: "注意原文第 66–69 行关于 Chat Completions 与 Responses API 覆盖差异的提醒——这是 2025–2026 年迁移项目最常遇到的『文档说兼容，一跑就 404』的源头。",
      pitfall: "不要混用客户端高版本 SDK 的专属便捷方法（如依赖 Responses API 或 Beta Structured Parse 辅助封装）去直连老版本开源推理镜像，先对照目标后端的 /openapi.json 核验已实现的路径。"
    },
    {
      anchor: "How to call an OpenAI-compatible API",
      badge: "操作菜谱 · 接入代码与多后端差异速查表",
      title: "三段核心代码背后的生产排雷：base_url、SSE 流式与非标参数",
      md: String.raw`原文示范了三个最常用的操作模式：标准对话补全（Python SDK & <code>curl</code>）、流式推送（<code>stream=True</code>）以及动态发现模型（<code>/v1/models</code>）。在把它搬上生产前，逐项核对下面这张**多后端兼容差异速查表**：

| 检查项 | 官方 OpenAI 习惯 | 自建开源引擎（vLLM / SGLang / MAX）常见差异 | 生产防坑写法 |
| :--- | :--- | :--- | :--- |
| **<code>base_url</code> 末尾** | SDK 默认拼到 <code>/v1</code> | 几乎所有 OpenAI SDK 都需要以 <code>/v1</code> 结尾 | 统一写 <code>https://host/v1</code>，切忌漏掉 <code>/v1</code> 或写重 |
| **<code>api_key</code> 校验** | 强制校验真实密钥 | 开源框架默认不校验（常用 <code>"EMPTY"</code>），配 <code>--api-key</code> 后才校验 | 本地用占位符，生产统一挂在 API 网关做真实 Bearer 校验 |
| **<code>model</code> 名称** | 短别名如 <code>gpt-4o</code> | 默认是 Hugging Face 仓库全路径或本地挂载目录名 | 先调 <code>GET /v1/models</code> 校验，或服务端配 <code>--served-model-name</code> |
| **SSE 流式尾帧** | <code>data: [DONE]</code> 结束 | 开启 <code>include_usage</code> 后末尾会出现 <code>choices: []</code> 的纯统计帧 | 读取前写 <code>if chunk.choices and chunk.choices[0].delta.content:</code> |
| **思考链字段** | 闭源推理模型通常隐藏原始 CoT | DeepSeek-R1 / Qwen3 等引擎常在扩展字段 <code>delta.reasoning_content</code> 中输出思考 | 流式客户端按需分别渲染 <code>reasoning_content</code> 与 <code>content</code> |
| **生成上限与采样参数** | 逐步转向 <code>max_completion_tokens</code>，无 <code>top_k</code> | 很多引擎仍主用 <code>max_tokens</code>；<code>top_k</code> / <code>min_p</code> 需放 <code>extra_body</code> | 公共层用标准参数，引擎特有参数通过 <code>extra_body</code> 显式隔离 |

原文在流式和参数两处都反复提醒了一句很朴素的话：*「The exact schema / support varies across providers and self-hosted backends — always verify before production.」* 把这张表做成自动化冒烟测试脚本，每次升级推理引擎镜像跑一遍，能拦掉 90% 的线上协议事故。`,
      readTip: "左侧的 3 段 Python 与 2 段 curl 代码可以直接拷贝当冒烟测试模板；重点留意第 94–95 行 api_key 说明与第 144–145、176–178 行的兼容性警示。",
      pitfall: "很多人在流式输出代码里直接写 chunk.choices[0].delta.content 而没有检查 chunk.choices 是否为空——一旦后续打开 stream_options.include_usage 统计 Token 用量，线上会在每条回答的最后一帧抛出 IndexError！"
    },
    {
      anchor: "FAQs",
      badge: "认知排雷 · 兼容 ≠ 等价，接口 ≠ 省钱",
      title: "拆穿『换了兼容 API 就能省钱』的错觉：算清 GPU 利用率的盈亏平衡线",
      md: String.raw`文末四个 FAQ 里，最硬核也最容易被决策层误读的是第四条：*「Does using an OpenAI-compatible API save cost? — Not by itself.」*

**接口格式只是语法糖，真正决定账单的是你按 Token 付费还是按 GPU 小时付费**。对于自建 GPU 部署，单百万 Token 的真实成本由下式决定：

$$C_{\text{1M tok}} = \frac{P_{\text{GPU/hr}} \times 10^6}{\text{有效吞吐 } R_{\text{tok/s}} \times 3600 \times \text{平均利用率 } u}$$

代入一组直观数字感受一下利用率 $u$ 的决定性威力：假设 1 张 H100 租金 $P = \$3/\text{hr}$，服务一台量化后的模型，满载有效总吞吐 $R = 1{,}500\text{ tok/s}$：
- **场景 A（稳定高负载，平均利用率 $u = 60\%$）**：
  $$C_{\text{1M tok}} = \frac{3 \times 10^6}{1500 \times 3600 \times 0.60} \approx \$0.93 / \text{1M tok}$$
  远低于主流闭源旗舰按 Token 定价，而且通过原文提到的 **KV Cache Offloading** 与 **Prefill–Decode 分离（PD Disaggregation）** 进一步拉高吞吐 $R$ 和并发利用率 $u$，成本还能继续下探。
- **场景 B（偶发小流量，夜间空转，平均利用率 $u = 5\%$）**：
  $$C_{\text{1M tok}} = \frac{3 \times 10^6}{1500 \times 3600 \times 0.05} \approx \$11.11 / \text{1M tok}$$
  足足飙升 **12 倍**！这时直接调 OpenAI 兼容的 Serverless 托管商反而便宜得多。

所以原文最后的结语极其精准：让团队省钱的不是兼容 API 本身，而是它赋予了你**在不改一行应用代码的前提下，根据流量阶段自由切换 Serverless 与高利用率自建集群的机动权**。`,
      readTip: "重点精读左侧第 210–233 行『Does using an OpenAI-compatible API save cost?』，并顺手点击它引用的 KV Cache Offloading 与 PD Disaggregation 延伸理解自建降本的真正杠杆。",
      pitfall: "对比自建与 Serverless 成本时，千万别用单卡压测出来的『峰值吞吐』直接除以时薪——真实线上有潮汐波谷、热备冗余节点和运维人力成本，必须按 24 小时加权平均利用率核算。"
    }
  ],
  checks: [
    {
      q: "为什么说使用 OpenAI 兼容 API 本身并不会降低推理成本？在什么条件下切到自建开源部署才会真正省钱？",
      a: String.raw`API 格式只是统一了请求/响应契约，不改变底层算力消耗。如果你调用的是托管商的 OpenAI 兼容 API，本质仍是按 Token 付费；只有当你**自建部署（vLLM / SGLang / MAX 等）且拥有持续稳定的高流量、让 GPU 保持较高平均利用率**（并配合连续批处理、KV Offloading、PD 分离等优化抬升有效吞吐）时，折算单 Token 成本才会显著低于 Serverless。`
    },
    {
      q: "从官方 OpenAI API 迁移到自建开源推理引擎时，为什么推荐优先基于 /v1/chat/completions 而不是直接绑定最新的 Responses API？",
      a: String.raw`因为 <code>/v1/chat/completions</code> 是所有主流推理引擎（vLLM、SGLang、TRT-LLM、MAX）、第三方托管商和 Agent 框架支持最成熟、覆盖率最高的最大公约数接口；而较新的 Responses API 在各开源引擎中的实现进度和功能覆盖差异较大，过早绑定会削弱多后端切换与容灾能力。`
    },
    {
      q: "线上开启 stream=True 与 usage 统计后，流式消费循环里有哪些典型兼容雷区必须提前做防御？",
      a: String.raw`至少三处：① 开启 <code>stream_options={"include_usage": True}</code> 时，尾部统计帧的 <code>chunk.choices</code> 常为空列表，直接索引 <code>choices[0]</code> 会崩溃；② 反向代理层若未关闭缓冲，会吞掉 SSE 逐字推送效果导致前端感知 TTFT 暴涨；③ 不同引擎在增量 <code>delta.tool_calls</code> 和推理模型的 <code>delta.reasoning_content</code> 扩展字段上存在差异，需通过端到端测试验证。`
    }
  ]
});
