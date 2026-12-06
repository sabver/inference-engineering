/* 伴读解说 · Function Calling（LLM Inference Handbook · 模型交互与协议）
   体裁诊断：Diátaxis How-to Guide（操作指南）
   主心智模型：Build-to-Understand · 机器演进（拆解多轮状态机与推理引擎开销）
*/
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/function-calling.md", {
  title: "Function Calling：拆开『模型调工具』的四段状态机与推理开销",
  enTitle: "Function calling",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 11,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "副模型 · OSTEP 状态机拆解",
  modelWhy: "原文只有两页概念导览，最容易让人误以为『大模型自己会调 API』。用 Build-to-Understand 把 Function Calling 一步步还原成 4 段请求-执行闭环，才能看清它在推理引擎内部如何消耗 Prefill、触发约束解码并高度依赖 Prefix Caching。",
  tldr: String.raw`LLM 从不真正执行任何外部函数——它只是在拼接了 Tool Schema 的提示词上预测出特定格式的 token 序列并停下；真正的工具执行发生在应用端，再把结果作为新消息回填发起**第二轮推理**，因此 Function Calling 成倍增加了往返次数，极度依赖**约束解码（保证 JSON 合法）**与**前缀缓存（避免重算整段工具定义）**。`,
  crux: String.raw`如果用户只问一句「苹果股价多少？」（10 个 token），为什么一次 Function Calling 在推理引擎里往往要吃掉超过 1,500 token 的输入、经历两次 Prefill，甚至还会出现「模型明明输出了 JSON，业务代码却收到空 <code>tool_calls</code>」的怪病？`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 与前缀复用" },
    { href: "ch/01-decode-loop.html", label: "第 1 章 · Prefill 与 Decode 循环" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT 与端到端延迟" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务引擎架构" }
  ],
  glossary: [
    { en: "Tool Schema", zh: "工具定义模式", hint: "声明函数名、用途与 JSON 参数规范的元数据，会被模板注入系统提示词" },
    { en: "Tool-Call Parser", zh: "工具调用解析器", hint: "推理引擎后处理组件，把模型生成的特殊标签文本解析成结构化 tool_calls 字段" },
    { en: "Structured Outputs", zh: "结构化输出", hint: "用文法/状态机约束模型输出格式（如合法 JSON），管『长什么样』" },
    { en: "Constrained Decoding", zh: "约束解码", hint: "每步解码用 FSM/CFG 屏蔽非法 token 的 logit，零重采样保证语法合规" },
    { en: "Stop Token", zh: "终止符", hint: "模型吐完工具调用后输出的特殊结束标记，通知引擎中止本轮解码" },
    { en: "Prefix Caching", zh: "前缀缓存", hint: "复用多轮往返中完全一致的 System + Tool Schema KV 块，砍掉重复 Prefill" }
  ],
  heroViz: {
    type: "stepper",
    tag: "4 步状态闭环推演",
    title: "一次 Function Calling 的完整往返状态机（以查询 AAPL 股价为例）",
    sub: "逐步切换 4 个阶段，观察应用端、推理引擎（KV Cache + 解码器）与外部 API 之间的真实接力",
    steps: [
      {
        label: "① 注入 Schema 并发起首轮请求",
        svg: '<svg viewBox="0 0 640 215" role="img" aria-label="步骤一：应用向推理引擎发送系统提示词、工具模式与用户问题">' +
          '<defs><marker id="fc1-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-a)"/></marker></defs>' +
          '<rect x="16" y="18" width="144" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.8"/>' +
          '<text x="88" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">应用层 App</text>' +
          '<text x="88" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">编排器 / 业务后端</text>' +
          '<rect x="248" y="18" width="164" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.8"/>' +
          '<text x="330" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">推理引擎 + LLM</text>' +
          '<text x="330" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">vLLM / SGLang / MAX</text>' +
          '<rect x="492" y="18" width="132" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>' +
          '<text x="558" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-muted)">外部工具 API</text>' +
          '<text x="558" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">行情接口 / DB</text>' +
          '<line x1="88" y1="62" x2="88" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="330" y1="62" x2="330" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="558" y1="62" x2="558" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="94" y1="98" x2="322" y2="98" stroke="var(--fig-a)" stroke-width="2.4" marker-end="url(#fc1-a)"/>' +
          '<rect x="114" y="74" width="188" height="20" rx="4" fill="var(--surface)" stroke="none"/>' +
          '<text x="208" y="88" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-a)">① POST /v1/chat/completions</text>' +
          '<rect x="256" y="114" width="148" height="68" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>' +
          '<text x="330" y="134" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Chat Template 拼装</text>' +
          '<text x="330" y="152" text-anchor="middle" font-size="11" fill="var(--fig-muted)">System + Tool Schema</text>' +
          '<text x="330" y="169" text-anchor="middle" font-size="11" fill="var(--fig-a)">冷启 Prefill：438 tok</text>' +
          '</svg>',
        metrics: [
          { label: "Tool Schema 开销", value: "420 tok", tone: "warn" },
          { label: "用户问题", value: "18 tok", tone: "accent" },
          { label: "本轮 Prefill 计算", value: "438 tok（冷启）", tone: "warn" },
          { label: "KV 缓存命中率", value: "0%", tone: "bad" }
        ],
        note: String.raw`应用把 <code>tools</code> JSON Schema 与用户问题一并提交。推理引擎的 <strong>Chat Template</strong> 会把工具签名原样展开成一大段文本拼在 prompt 最前面——对 Transformer 来说，它看到的依然只是一串普通 token。`,
        code: '{\n  "messages": [{"role": "user", "content": "What\'s the current price of Apple stock?"}],\n  "tools": [{"type": "function", "function": {\n    "name": "get_stock_price",\n    "parameters": {"type": "object", "properties": {"ticker": {"type": "string"}}, "required": ["ticker"]}\n  }}]\n}'
      },
      {
        label: "② 模型产出调用指令并中止",
        svg: '<svg viewBox="0 0 640 215" role="img" aria-label="步骤二：推理引擎解码出工具调用指令并通过解析器返回给应用">' +
          '<defs><marker id="fc2-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-c)"/></marker></defs>' +
          '<rect x="16" y="18" width="144" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>' +
          '<text x="88" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">应用层 App</text>' +
          '<text x="88" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">等待解析结果</text>' +
          '<rect x="248" y="18" width="164" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--fig-c)" stroke-width="1.8"/>' +
          '<text x="330" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">推理引擎 + LLM</text>' +
          '<text x="330" y="54" text-anchor="middle" font-size="11" fill="var(--fig-c)">受限解码 + Parser</text>' +
          '<rect x="492" y="18" width="132" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>' +
          '<text x="558" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-muted)">外部工具 API</text>' +
          '<text x="558" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">尚未被调用</text>' +
          '<line x1="88" y1="62" x2="88" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="330" y1="62" x2="330" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="558" y1="62" x2="558" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<rect x="242" y="76" width="176" height="58" rx="7" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>' +
          '<text x="330" y="96" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">Decode + FSM 语法掩码</text>' +
          '<text x="330" y="114" text-anchor="middle" font-size="11" fill="var(--fig-ink)">输出 &lt;tool_call&gt;...&lt;/tool_call&gt;</text>' +
          '<text x="330" y="128" text-anchor="middle" font-size="11" fill="var(--fig-muted)">命中 Stop Token 立即停机</text>' +
          '<line x1="322" y1="162" x2="96" y2="162" stroke="var(--fig-c)" stroke-width="2.4" marker-end="url(#fc2-b)"/>' +
          '<rect x="116" y="140" width="184" height="18" rx="4" fill="var(--surface)" stroke="none"/>' +
          '<text x="208" y="153" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-c)">② finish_reason: tool_calls</text>' +
          '</svg>',
        metrics: [
          { label: "本轮 Decode 输出", value: "19 tok", tone: "c" },
          { label: "语法保障机制", value: "FSM / CFG 掩码", tone: "good" },
          { label: "返回状态", value: "finish_reason=tool_calls", tone: "accent" },
          { label: "前缀 KV 状态", value: "写入 Radix/Block 缓存", tone: "good" }
        ],
        note: String.raw`模型预测出调用意图与参数 <code>{"ticker":"AAPL"}</code>，随即输出终止符停下。引擎侧的 <strong>Tool-Call Parser</strong> 把原始标签文本抽成标准 JSON 字段返回。注意：此时一次完整的 HTTP 推理请求已经彻底结束！`,
        code: '{\n  "finish_reason": "tool_calls",\n  "message": {\n    "role": "assistant",\n    "tool_calls": [{"id": "call_01", "type": "function",\n      "function": {"name": "get_stock_price", "arguments": "{\\"ticker\\":\\"AAPL\\"}"}}]\n  }\n}'
      },
      {
        label: "③ 应用端沙箱执行外部工具",
        svg: '<svg viewBox="0 0 640 215" role="img" aria-label="步骤三：应用端调用外部股票行情 API，推理引擎 GPU 处于空闲释放状态">' +
          '<defs>' +
          '<marker id="fc3-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-warn)"/></marker>' +
          '<marker id="fc3-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-good)"/></marker>' +
          '</defs>' +
          '<rect x="16" y="18" width="144" height="44" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.8"/>' +
          '<text x="88" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">应用层 App</text>' +
          '<text x="88" y="54" text-anchor="middle" font-size="11" fill="var(--fig-warn)">权限校验 + 路由调用</text>' +
          '<rect x="248" y="18" width="164" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>' +
          '<text x="330" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-muted)">推理引擎 + LLM</text>' +
          '<text x="330" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">槽位已释放 · KV 待命中</text>' +
          '<rect x="492" y="18" width="132" height="44" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>' +
          '<text x="558" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">外部工具 API</text>' +
          '<text x="558" y="54" text-anchor="middle" font-size="11" fill="var(--fig-good)">执行 get_stock_price</text>' +
          '<line x1="88" y1="62" x2="88" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="330" y1="62" x2="330" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="558" y1="62" x2="558" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="94" y1="100" x2="550" y2="100" stroke="var(--fig-warn)" stroke-width="2.2" marker-end="url(#fc3-w)"/>' +
          '<rect x="220" y="78" width="212" height="18" rx="4" fill="var(--surface)" stroke="none"/>' +
          '<text x="326" y="91" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-warn)">③ get_stock_price("AAPL")</text>' +
          '<line x1="550" y1="146" x2="96" y2="146" stroke="var(--fig-good)" stroke-width="2.2" marker-end="url(#fc3-g)"/>' +
          '<rect x="242" y="124" width="168" height="18" rx="4" fill="var(--surface)" stroke="none"/>' +
          '<text x="326" y="137" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-good)">返回实时结果："$195.25"</text>' +
          '<rect x="234" y="164" width="192" height="28" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>' +
          '<text x="330" y="182" text-anchor="middle" font-size="11" fill="var(--fig-muted)">GPU 不空等外部 I/O（防 LRU 驱逐）</text>' +
          '</svg>',
        metrics: [
          { label: "GPU 算力占用", value: "0%（已让给其他请求）", tone: "good" },
          { label: "外部 I/O 耗时", value: "~120 ms", tone: "warn" },
          { label: "工具返回值", value: '"$195.25"', tone: "good" },
          { label: "缓存风险", value: "工具太慢会被 LRU 逐出", tone: "warn" }
        ],
        note: String.raw`应用层收到 <code>tool_calls</code> 后，自行鉴权并请求外部股票行情 API，拿到 <code>"$195.25"</code>。这一步完全在 GPU 之外执行，推理服务器不会傻等 I/O；但若外部工具耗时长达数分钟，先前留下的前缀 KV 块可能已被并发流量从 HBM 中 LRU 淘汰。`,
        code: '// 应用端执行器\nconst result = await stockApi.getPrice("AAPL"); // "$195.25"\nmessages.push(assistantToolCallMsg);\nmessages.push({ role: "tool", tool_call_id: "call_01", content: "$195.25" });'
      },
      {
        label: "④ 回填观测并复用前缀作答",
        svg: '<svg viewBox="0 0 640 215" role="img" aria-label="步骤四：应用把完整历史和工具结果回填推理引擎，命中前缀缓存并生成最终回答">' +
          '<defs>' +
          '<marker id="fc4-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-a)"/></marker>' +
          '<marker id="fc4-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-good)"/></marker>' +
          '</defs>' +
          '<rect x="16" y="18" width="144" height="44" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>' +
          '<text x="88" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">应用层 App</text>' +
          '<text x="88" y="54" text-anchor="middle" font-size="11" fill="var(--fig-good)">流式呈现给用户</text>' +
          '<rect x="248" y="18" width="164" height="44" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>' +
          '<text x="330" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">推理引擎 + LLM</text>' +
          '<text x="330" y="54" text-anchor="middle" font-size="11" fill="var(--fig-good)">Prefix Cache 命中 94%</text>' +
          '<rect x="492" y="18" width="132" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>' +
          '<text x="558" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-muted)">外部工具 API</text>' +
          '<text x="558" y="54" text-anchor="middle" font-size="11" fill="var(--fig-muted)">已完成</text>' +
          '<line x1="88" y1="62" x2="88" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="330" y1="62" x2="330" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="558" y1="62" x2="558" y2="196" stroke="var(--fig-line)" stroke-dasharray="4 4"/>' +
          '<line x1="94" y1="90" x2="322" y2="90" stroke="var(--fig-a)" stroke-width="2.2" marker-end="url(#fc4-a)"/>' +
          '<rect x="114" y="68" width="192" height="18" rx="4" fill="var(--surface)" stroke="none"/>' +
          '<text x="210" y="81" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-a)">④ 回填全量历史 + role:tool</text>' +
          '<rect x="242" y="102" width="176" height="48" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>' +
          '<text x="330" y="121" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-good)">复用 457 tok KV 块</text>' +
          '<text x="330" y="139" text-anchor="middle" font-size="11" fill="var(--fig-ink)">仅增量 Prefill 28 tok！</text>' +
          '<line x1="322" y1="176" x2="96" y2="176" stroke="var(--fig-good)" stroke-width="2.4" marker-end="url(#fc4-g)"/>' +
          '<rect x="108" y="155" width="204" height="18" rx="4" fill="var(--surface)" stroke="none"/>' +
          '<text x="210" y="168" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-good)">最终回复："Apple stock is $195.25"</text>' +
          '</svg>',
        metrics: [
          { label: "二轮总输入长度", value: "485 tok", tone: "accent" },
          { label: "Prefix Cache 命中", value: "457 tok (94.2%)", tone: "good" },
          { label: "实际增量 Prefill", value: "仅 28 tok", tone: "good" },
          { label: "最终自然语言回答", value: "15 tok", tone: "good" }
        ],
        note: String.raw`应用把「原历史 + 工具调用 + 工具返回值」整包再次发给推理引擎。如果开启了 <strong>Prefix Caching</strong>，前 457 个 token（System + Tools + User + Tool Call）的 KV 直接复用，GPU 只算新增的 28 个工具观测 token，二轮 TTFT 瞬间缩水一个数量级。`,
        code: '// 最终返回 finish_reason: "stop"\n"The current price of Apple stock is $195.25"'
      }
    ],
    caption: "Function Calling 本质是『两次或多次无状态推理请求 + 应用层状态拼接』，前缀缓存决定了二轮 TTFT 会不会翻倍。"
  },
  sections: [
    {
      anchor: "Function calling",
      badge: "机器演进 v0 → v1 · 推理引擎内部拆解",
      title: "模型从不『调用』函数：拆开 Function Calling 的延迟公式与内部流水线",
      md: String.raw`原文用「查询苹果股价」的五步对话给出了直观印象，但对推理工程师而言，真正关键的是下面那句常被一扫而过的技术定性：*"At a technical level, the LLM still predicts the next token."*

这句话背后藏着两件极其重要的系统事实：

1. **Tool Schema 会变成实打实的输入 Token**：你注册的每一个函数名、参数类型和自然语言描述，都会在推理引擎里经由 **Chat Template** 渲染成一段长文本并塞进 System Prompt。假设一个业务挂载了 10 个工具，每个 Schema 占 $150\text{ tok}$，哪怕用户只问 20 个字，每轮请求的输入基线就已经是 $L_{\text{tools}} = 1{,}500\text{ tok}$。
2. **一次工具问答 = 至少两轮串行推理 + 外部 I/O**：端到端延迟公式不是单次问答的 $\text{TTFT} + N\cdot\text{TPOT}$，而是两轮叠加：

$$T_{\text{e2e}} = \underbrace{\text{TTFT}_1(L_{\text{sys}} + L_{\text{tools}} + L_{\text{user}}) + N_{\text{call}}\cdot\text{TPOT}}_{\text{Round 1：生成工具调用}} + T_{\text{ext}} + \underbrace{\text{TTFT}_2(L_{\text{prefix}} + L_{\text{obs}}) + N_{\text{ans}}\cdot\text{TPOT}}_{\text{Round 2：读回结果作答}}$$

**用具体数字算一笔账**：设 $L_{\text{sys}} + L_{\text{tools}} = 1{,}500$、$L_{\text{user}} = 100$、$N_{\text{call}} = 25$、$L_{\text{obs}} = 35$。
- **未开启 Prefix Caching**：Round 1 Prefill $1{,}600\text{ tok}$，Round 2 重算全部 $1{,}660\text{ tok}$，总 Prefill 计算量 $= 3{,}260\text{ tok}$（超过 2 倍！）。
- **开启 Prefix Caching（vLLM APC / SGLang RadixAttention）**：Round 2 命中前 $1{,}625\text{ tok}$ 的 KV 块，只对新增的 $35\text{ tok}$ 做增量 Prefill，总 Prefill 计算量降至 $1{,}635\text{ tok}$，二轮 $\text{TTFT}_2$ 降低超过 **95%**。`,
      viz: {
        type: "svg",
        tag: "引擎内部解剖",
        title: "推理引擎内部如何处理一次 Function Calling 请求",
        sub: "从 HTTP JSON 到 GPU Prefill/Decode，再经解析器还原成标准 tool_calls 的完整数据路径",
        svg: '<svg viewBox="0 0 640 248" role="img" aria-label="推理引擎内部 Function Calling 处理流水线：Chat Template、前缀缓存树、约束解码 FSM 与 Tool-Call Parser">' +
          '<defs>' +
          '<marker id="fc-p-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-a)"/></marker>' +
          '<marker id="fc-p-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-good)"/></marker>' +
          '<marker id="fc-p-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-c)"/></marker>' +
          '</defs>' +
          '<rect x="16" y="16" width="608" height="216" rx="12" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
          '<text x="32" y="38" font-size="12" font-weight="600" fill="var(--fig-muted)">推理服务进程（vLLM / SGLang / MAX）内部边界</text>' +
          '<rect x="28" y="54" width="124" height="76" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.6"/>' +
          '<text x="90" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">1. Chat Template</text>' +
          '<text x="90" y="95" text-anchor="middle" font-size="11" fill="var(--fig-muted)">tools[] 序列化进</text>' +
          '<text x="90" y="111" text-anchor="middle" font-size="11" fill="var(--fig-a)">Prompt 前缀</text>' +
          '<line x1="152" y1="92" x2="176" y2="92" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#fc-p-a)"/>' +
          '<rect x="180" y="54" width="136" height="76" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>' +
          '<text x="248" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">2. Prefix Cache</text>' +
          '<text x="248" y="95" text-anchor="middle" font-size="11" fill="var(--fig-good)">命中 System+Tools</text>' +
          '<text x="248" y="111" text-anchor="middle" font-size="11" fill="var(--fig-muted)">跳过重复 Prefill</text>' +
          '<line x1="316" y1="92" x2="340" y2="92" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#fc-p-g)"/>' +
          '<rect x="344" y="54" width="128" height="76" rx="8" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.6"/>' +
          '<text x="408" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">3. Decode + FSM</text>' +
          '<text x="408" y="95" text-anchor="middle" font-size="11" fill="var(--fig-c)">Logit 掩码约束</text>' +
          '<text x="408" y="111" text-anchor="middle" font-size="11" fill="var(--fig-muted)">保证合法 JSON</text>' +
          '<line x1="472" y1="92" x2="496" y2="92" stroke="var(--fig-c)" stroke-width="2" marker-end="url(#fc-p-c)"/>' +
          '<rect x="500" y="54" width="112" height="76" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>' +
          '<text x="556" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">4. Tool Parser</text>' +
          '<text x="556" y="95" text-anchor="middle" font-size="11" fill="var(--fig-muted)">抽取标签并封装</text>' +
          '<text x="556" y="111" text-anchor="middle" font-size="11" fill="var(--fig-a)">tool_calls JSON</text>' +
          '<rect x="28" y="150" width="584" height="66" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
          '<text x="44" y="172" font-size="11.5" font-weight="600" fill="var(--fig-ink)">最常见的 KV 缓存杀手（Prefix Cache 失效点）：</text>' +
          '<text x="44" y="192" font-size="11" fill="var(--fig-bad)">✕ 每次请求动态打乱 tools 数组顺序，或在 System Prompt 头部插入当前秒级时间戳</text>' +
          '<text x="44" y="208" font-size="11" fill="var(--fig-good)">✓ 固定 tools 排序、保持稳定前缀在前，动态参数与工具结果只往尾部追加</text>' +
          '</svg>',
        caption: "四个环节缺一不可：模板决定模型看懂工具，前缀缓存救回延迟，FSM 兜底语法，解析器对接业务 SDK。"
      },
      readTip: "左侧正文前 39 行非常精炼，精读时把注意力锁在『At a technical level, the LLM still predicts the next token』这一段——它是把产品概念还原为推理系统工程问题的钥匙。",
      pitfall: "不要把每次都会变的动态信息（如精确到秒的系统时间、随机 request_id 或顺序漂移的 tools 列表）放进 System Prompt 头部，否则第 1 个 token 就失配，二轮回填和跨请求 Prefix Caching 会直接归零。"
    },
    {
      anchor: "What is the difference between function calling and structured outputs?",
      badge: "机器演进 v2 · 语义触发 vs 语法约束",
      title: "Function Calling 与 Structured Outputs：『要不要行动』和『必须长什么样』",
      md: String.raw`这两者经常被混为一谈，因为工具调用的参数本身大多也是 JSON。把它们放到推理引擎的视角里，分工一目了然：

| 维度 | Structured Outputs（结构化输出） | Function Calling（函数调用） |
| :--- | :--- | :--- |
| **核心问题** | 模型输出**必须符合什么格式**（JSON Schema / Regex / EBNF） | 模型**是否以及何时**需要向外部请求执行动作 |
| **触发方式** | 通常对整条回复强制生效（<code>response_format</code>） | 模型自主决策（<code>tool_choice="auto"</code>），既可直接聊天也可触发工具 |
| **推理引擎机制** | 编译 Schema 为有限状态机（FSM/CFG，如 xgrammar / llguidance），每步 Decode 屏蔽非法 token 的 logit | Chat Template 注入工具清单 + 专用微调信号 + Tool-Call Parser 抽取字段 |
| **二者协同** | 开启 <code>strict: true</code> 时，引擎用**结构化输出约束解码**给 Function Calling 的参数 JSON 兜底 | 一次完整动作既要选对函数（语义决策），又要吐出可反序列化的参数（语法约束） |

**推理工程里的微妙张力**：当模型同时开启「推理思考链（<code>&lt;think&gt;...&lt;/think&gt;</code>）」和「严格工具参数约束」时，约束状态机**不能**从第 1 个输出 token 就死锁在 JSON 语法上，必须允许自由生成思考块与自然语言，只在检测到工具调用起始标记（如 <code>&lt;tool_call&gt;</code>）之后才切入 JSON 语法掩码状态。`,
      readTip: "左侧 FAQ 用两句短对比划清界限，重点看最后一句『Both can be used together』——在生产环境里，没有语法约束兜底的 Function Calling 极易因为少一个反括号导致整个 Agent 崩溃。",
      pitfall: "某些模型开启过于僵硬的全局 JSON 约束后，会压制模型『不确定时直接向用户追问』的能力，导致它强行编造参数调用工具。能用 tool_choice=\"auto\" + 局部参数约束，就别用全局硬锁 JSON 替代。"
    },
    {
      anchor: "Do all LLMs support function calling?",
      badge: "机器演进 v3 · 开源模型三件套对齐",
      title: "开源模型跑通 Function Calling 的三道闸门：权重、模板、解析器",
      md: String.raw`原文提到 Llama、Qwen、DeepSeek 配合 vLLM、SGLang、MAX 通常能很好地支持 Function Calling。但真正上线自建模型时，**90% 的故障都发生在「三件套没对齐」**，而非模型智商不够：

1. **闸门 ①：后训练权重能力（Post-Training）**
   基础预训练模型（Base）几乎不会可靠地发起工具调用；必须选择经过工具调用 SFT / RL 后训练的 Instruct 或 Thinking 权重，并且确认它在**多工具歧义**与**工具报错后自我修正**上的表现。
2. **闸门 ②：完全匹配的 Chat Template（Jinja 模板）**
   不同家族定义工具的特殊 token 天差地别——Qwen/Hermes 常见 <code>&lt;tool_call&gt;</code>，Llama-3 系列使用 <code>&lt;|python_tag|&gt;</code> 或 JSON 块，DeepSeek-V3/R1 又有专属的 tool delimiter。只要服务启动时加载了旧版或错误的 <code>tokenizer_config.json</code>，模型就会「听不懂」工具列表。
3. **闸门 ③：服务端 Tool-Call Parser（解析器）**
   以 vLLM 为例，必须显式开启自动工具选择并指定与模型家族一一对应的解析器（如 <code>--enable-auto-tool-choice --tool-call-parser hermes</code> 或 <code>qwen3_xml</code> / <code>deepseek_v3</code> / <code>llama3_json</code>）。

**经典故障现场**：如果你在客户端发现 <code>response.choices[0].message.tool_calls</code> 为 <code>null</code>，但 <code>message.content</code> 里赫然躺着一段 <code>&lt;tool_call&gt;{"name":"get_stock_price",...}&lt;/tool_call&gt;</code> 原始字符串——恭喜，模型本身完全正常，出锅的是**闸门 ③ 的 Parser 没开或选错了家族**！`,
      readTip: "记住左侧点名的典型组合（Llama / Qwen / DeepSeek + vLLM / SGLang / MAX），每次换新模型权重，第一件事就是查对应引擎文档里的 Tool-Call Parser 映射表。",
      pitfall: "开启流式输出（stream=True）时，Tool-Call Parser 的难度陡增：引擎必须边解码边缓冲判断当前 token 是普通正文还是工具标签前缀，一旦 Parser 实现有缺陷，就会出现『非流式正常、流式把 JSON 吐到正文里』的典型线上 Bug。"
    },
    {
      anchor: "Is function calling the same as tools or agents?",
      badge: "机器演进 v4 · 三层抽象边界",
      title: "Tool、Function Calling、Agent 三层抽象：别把单次接口当成控制环",
      md: String.raw`原文最后一则 FAQ 给出了一组极其干净的分层定义，工程架构设计中切忌把这三层揉成一团：

- **Layer 1 · Tool（工具）**：外部世界里真实可执行的能力（查库 SQL、调行情 HTTP API、跑单测命令、发邮件）。它属于传统软件工程，完全独立于大模型。
- **Layer 2 · Function Calling（函数调用原语）**：模型与宿主应用之间的**单次通信协议**——让模型能够用结构化方式表达「我建议以参数 $X$ 调用工具 $F$」。
- **Layer 3 · Agent（智能体系统）**：围绕模型套上的**多轮控制循环（Harness）**——把 Function Calling 放进 <code>while (finish_reason == "tool_calls")</code> 循环中，加上上下文裁剪、错误重试、权限审批与任务完成校验。

把这三层分开看，后面两篇资料的位置也就瞬间清晰了：**MCP** 负责标准化 Layer 1（Tool）如何即插即用地接入宿主，而 **Agent Harness** 负责把 Layer 2（Function Calling）编排成安全、可控、能收敛的 Layer 3（Agent）。`,
      readTip: "用这一节作为跳板，顺手把下一篇《Model Context Protocol》和《Agent harnesses》拼进同一张架构脑图里。",
      pitfall: "仅写一个无上限的 while 循环去不断响应 tool_calls 并不等于生产级 Agent——没有最大步数限制、工具超时、上下文压缩和危险操作确认，一个模型死循环十分钟就能烧穿 GPU 预算。"
    }
  ],
  checks: [
    {
      q: "在一次完整的 Function Calling（用户提问 → 调一次工具 → 返回最终回答）中，推理引擎一共执行了几轮 Prefill？为什么 Prefix Caching 对它如此关键？",
      a: String.raw`一共执行了 **2 轮 Prefill**。第 1 轮需要计算「System + Tool Schemas + User Query」；应用在外部执行完工具后，必须把完整历史加上 <code>role: "tool"</code> 结果整包发回发起第 2 轮推理。如果没有 Prefix Caching，动辄上千 token 的 Tool Schema 会在第 2 轮（以及后续每一轮）被反复重算，白白翻倍 TTFT 与 GPU 算力消耗。`
    },
    {
      q: "线上接入自建 Qwen/Llama 模型时，返回结果里 message.tool_calls 始终为空，但 message.content 中出现了原始 JSON 或 <tool_call> 标签，最可能的原因是什么？",
      a: String.raw`最常见原因是推理服务端的 **Tool-Call Parser 未启用或与模型 Chat Template 不匹配**（例如 vLLM 漏配 <code>--enable-auto-tool-choice</code> 或选错了 <code>--tool-call-parser</code> 类型），导致模型实际上已经按模板生成了调用文本，但引擎没能把它拦截并解析成标准 <code>tool_calls</code> 字段。`
    },
    {
      q: "Structured Outputs 和 Function Calling 的根本区别是什么？两者何时一起使用？",
      a: String.raw`Structured Outputs 决定**输出长什么样**（通过 FSM/CFG 约束解码强制满足 JSON Schema 等格式）；Function Calling 决定**模型何时请求执行外部动作**。生产中常把二者叠加（如 <code>strict: true</code>）：让模型自主决定要不要调工具，一旦触发工具调用，再用约束解码确保参数 JSON 100% 合法可解析。`
    }
  ]
});
