window.IEGuide.register("books/web-books/llm-inference-handbook/docs/llm-inference-basics/what-is-llm-inference.md", {
  title: "什么是 LLM 推理：从单次前向传播到生产级服务系统",
  enTitle: "What is LLM inference?",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 10,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 概念边界划清",
  modelWhy: "这篇入门文章最大的陷阱是把「推理、服务、引擎、优化」混成一团。用 Whole Game 先亮出一条线上请求穿过 4 层系统后的真实记分牌，再逐层剥开每一层的职责边界，概念一次立稳。",
  tldr: String.raw`**Inference 是纯数学计算**（给 Token 跑前向传播、吐下一个 Token 的概率分布），**Serving 是把它变成可靠线上服务的全部工程外壳**（API、排队、批处理、流式、扩缩容、观测），而 **Optimization** 则是横跨两层、能把单百万 Token 成本打低 **$5\times\text{–}10\times$** 的杠杆组合。`,
  crux: String.raw`你在 Jupyter Notebook 里跑 ` + "`model.generate()`" + String.raw` 能出字，为什么直接包一层 FastAPI 上线就会在 10 个并发下崩成灾难？——因为你只有 **Inference（内核计算）**，缺了 **Serving（调度与并发系统）** 和 **Optimization（带宽与显存压榨）**。`,
  related: [
    { href: "ch/00-what-is-inference-engineering.html", label: "主教程第 0 章：什么是推理工程" },
    { href: "ch/09-batching.html", label: "主教程第 9 章：连续批处理与调度" },
    { href: "ch/13-serving.html", label: "主教程第 13 章：生产级 Serving 架构" },
    { href: "ch/F-concepts.html", label: "附录 F：推理工程核心概念" }
  ],
  glossary: [
    { en: "LLM Inference", zh: "大模型推理", hint: "用训练好的冻结权重执行前向传播（Prefill + Decode）生成输出的计算过程" },
    { en: "Inference Server", zh: "推理服务器", hint: "负责加载模型、对接 GPU、接收请求并返回流式结果的运行时组件" },
    { en: "Inference Framework", zh: "推理框架", hint: "更广义的工具集（如 vLLM、SGLang、MAX、TensorRT-LLM），打包了引擎、优化算子与 API" },
    { en: "Model Serving", zh: "模型服务化", hint: "涵盖 HTTP/gRPC、排队调度、多副本负载均衡、自动扩缩容与监控的生产化全流程" },
    { en: "Inference Optimization", zh: "推理优化", hint: "在不损精度前提下压低延迟、抬高吞吐、节省显存的技术集合" },
    { en: "Serverless API", zh: "无服务器 API", hint: "按 Token 计费的托管接口（如 OpenAI/Anthropic），隐藏了底层 GPU 与调度细节" }
  ],
  heroViz: {
    type: "scoreboard",
    title: "整场球记分牌：把裸脚本变成生产级 LLM 服务的 4 层剥洋葱",
    sub: "基线：单张 H100 (80GB) 跑 8B FP16 模型，裸 Python 脚本单请求串行执行（有 Inference，无 Serving）。逐层勾选看看每一层到底动了哪项指标！",
    layers: [
      {
        id: "serving",
        label: "① Serving 层：Continuous Batching + 流式 SSE",
        desc: "用 vLLM/SGLang 替代裸脚本：支持 32 并发动态拼批，首字即刻流式推送",
        on: true
      },
      {
        id: "kv",
        label: "② 显存与复用层：PagedAttention + Prefix Caching",
        desc: "消除 KV 显存碎片，2K 长 System Prompt 跨请求命中缓存免重算",
        on: false
      },
      {
        id: "quant",
        label: "③ 计算内核层：FP8 权重量化（显存与搬运减半）",
        desc: "权重从 16 GB 降至 8 GB，Decode 带宽吞吐翻倍并腾出更多 KV 并发空间",
        on: false
      },
      {
        id: "spec",
        label: "④ 解码加速层：Speculative Decoding（小草稿模型）",
        desc: "小模型一次猜 4 个词、大模型并行验证，专打单流 TPOT 延迟",
        on: false
      }
    ],
    compute: function (s) {
      var tps = 75;
      var ttft = 480;
      var tpot = 13.5;
      var costIdx = 1.0;

      if (s.serving) {
        tps = 1650;
        ttft = 320;
        tpot = 24.0;
        costIdx = 0.09;
      }
      if (s.kv) {
        tps = Math.round(tps * (s.serving ? 1.45 : 1.15));
        ttft = Math.round(ttft * 0.42);
        costIdx = costIdx * (s.serving ? 0.69 : 0.87);
      }
      if (s.quant) {
        tps = Math.round(tps * 1.65);
        ttft = Math.round(ttft * 0.72);
        tpot = +(tpot * 0.62).toFixed(1);
        costIdx = costIdx * 0.61;
      }
      if (s.spec) {
        tps = Math.round(tps * (s.serving ? 1.12 : 1.85));
        tpot = +(tpot * 0.55).toFixed(1);
        costIdx = costIdx * (s.serving ? 0.92 : 0.56);
      }

      var costMultiple = +(1 / costIdx).toFixed(1);
      var costStr = costMultiple <= 1.05 ? "1.0×（基线最贵）" : ("降为基线的 1/" + costMultiple + "×");
      var tpsPct = Math.min(100, Math.round((tps / 4500) * 100));
      var ttftPct = Math.min(100, Math.round((ttft / 600) * 100));
      var tpotPct = Math.min(100, Math.round((tpot / 35) * 100));
      var costPct = Math.min(100, Math.max(4, Math.round(costIdx * 100)));

      var notes = [];
      if (!s.serving && !s.kv && !s.quant && !s.spec) {
        notes.push("**当前只是纯 Inference（无 Serving）**：单流速度虽快（TPOT 13.5 ms），但 95%+ GPU 算力在空转，每百万 Token 成本极高，且第 2 个并发用户必须排队干等。");
      } else {
        if (s.serving) notes.push("**Serving + 连续批处理** 是吞吐质变开关：把单卡输出从 ~75 tok/s 抬到千级，代价是单流 TPOT 略有上升（典型吞吐-延迟权衡）。");
        if (s.kv) notes.push("**Prefix Caching + PagedAttention** 砍掉重复 Prefill，把首字延迟 TTFT 砍半以上，同时释放显存给更多并发。");
        if (s.quant) notes.push("**FP8 量化** 直接作用于底层 HBM 搬运量，罕见地同时改善了吞吐、TTFT 与 TPOT 三项指标。");
        if (s.spec) notes.push("**Speculative Decoding** 专攻自回归串行瓶颈，把单流 TPOT 压到极低，低并发下收益最炸裂。");
      }

      return {
        metrics: [
          { label: "单卡总输出吞吐", value: tps + " tok/s", tone: tps > 1500 ? "good" : "warn" },
          { label: "P95 首字延迟 TTFT", value: ttft + " ms", tone: ttft <= 200 ? "good" : ttft <= 350 ? "accent" : "warn" },
          { label: "单流生成间隔 TPOT", value: tpot + " ms/tok", tone: tpot <= 15 ? "good" : tpot <= 25 ? "accent" : "warn" },
          { label: "单位 Token 相对成本", value: costStr, tone: costMultiple >= 10 ? "good" : costMultiple >= 3 ? "accent" : "bad" }
        ],
        bars: [
          { label: "总吞吐利用率", pct: tpsPct, text: tps + " tok/s", tone: "good" },
          { label: "TTFT 耗时占比", pct: ttftPct, text: ttft + " ms", tone: ttft <= 200 ? "good" : "warn" },
          { label: "TPOT 单字延迟", pct: tpotPct, text: tpot + " ms", tone: tpot <= 15 ? "good" : "c" },
          { label: "相对算力账单", pct: costPct, text: (costIdx * 100).toFixed(1) + "%", tone: costPct <= 15 ? "good" : "bad" }
        ],
        verdict: notes.join(" ")
      };
    },
    caption: "示意参数基于单卡 H100 (80GB) 8B 模型的工程量级估算，直观体现「未优化 vs 优化栈」之间高达 10×+ 的单位成本差距（呼应原文 Why should I care 一节）。"
  },
  sections: [
    {
      anchor: "What is LLM inference?",
      title: "先看整场球：LLM「上线干活」的 4 类典型工作负载",
      badge: "整场球 · 全景入口",
      md: String.raw`原文开篇用一句话给 **LLM Inference** 定性：用已经训练好的大模型（如 GPT-5、GLM-5、DeepSeek-V3.2），把用户的 Prompt 送进海量冻结参数中运算，生成文本、代码、摘要或决策——这就是模型真正「上场打球（in action）」的时刻。

注意原文列出的 4 个真实场景，它们在**系统负载形态**上截然不同：

| 业务场景 | 典型输入/输出形态 | 用户最敏感的指标 | 隐藏的工程痛点 |
|---|---|---|---|
| **客服聊天机器人** | 中短输入、流式短输出 | **TTFT**（首字别让人干等） | 公共 System Prompt 极多 → Prefix Caching 收益巨大 |
| **写作 / 长文摘要** | 超长输入、中短输出 | **Input TPS & TTFT** | Prefill 计算极重，极易阻塞同卡其他人的 Decode |
| **编程代码补全** | 中等上下文、极短输出 | **极低 TTFT（<100 ms）** | 延迟要求苛刻，无法用超大 Batch 硬拼吞吐 |
| **自主 AI Agent** | 多轮工具调用、超长累积上下文 | **E2EL**（每步全拿完才能走下一步） | 每轮重发完整历史，KV Cache 暴涨、多步串行放大延迟 |

从这一节就能嗅出全书的伏笔：不存在「一套配置通吃所有推理场景」。`,
      readTip: "左侧原文的 `<RequestLifecycle />` 是网页交互组件，精读时可以直接结合上方 4 层记分牌与下一篇 `how-does-llm-inference-work.md` 的 4-Token 步进器来建立请求生命周期直觉。",
      pitfall: "别把 LLM Inference 狭隘地理解成「问一句答一句的聊天」。在 Agent 时代，一次用户点击背后可能触发 10–30 次嵌套推理调用，每次调用都在放大延迟与 Token 账单。"
    },
    {
      anchor: "What is an inference server?",
      title: "为什么生产环境不能直接把 `model.generate()` 挂上 HTTP？",
      badge: "剥洋葱第 1 层 · 运行时外壳",
      md: String.raw`如果你用 Hugging Face ` + "`transformers`" + String.raw` 写一个单进程脚本，收到一个请求就跑一次前向传播，立刻会撞上 4 堵墙——而 **Inference Server（推理服务器）** 正是为撞破这 4 堵墙而生的运行时：

1. **Batching（批处理）**：单条请求在 Decode 阶段只用到 H100 不到 1% 的算力，99% 时间都在等显存搬权重。服务器把多个并发请求拼成一批，搬一次权重服务 32 个人，GPU 利用率立刻翻几十倍。
2. **Streaming（流式输出）**：一条 500 字回复等全部生成完可能要 12 秒，但逐字通过 SSE 推出去，用户 0.3 秒就能看到第一个字并开始阅读，体感延迟骤降。
3. **Scaling（弹性扩缩）**：白天高峰 500 QPS、凌晨 5 QPS，服务器需要支持按流量指标快速拉起或回收 GPU 副本。
4. **Monitoring（可观测性）**：把 TTFT、TPOT、KV Cache 占用率、排队长度暴露给 Prometheus/Grafana，线上变慢时能秒级定位是显存满了还是算力满了。

原文还温和地辨析了两个日常混用的词：
- **Inference Server（推理服务器）**：偏重「正在跑着接请求的运行时进程」；
- **Inference Framework（推理框架）**：偏重「包含引擎、优化算子、API 封装与生态集成的整套软件栈」（如 **vLLM、SGLang、MAX、TensorRT-LLM**）。`,
      readTip: "记住原文点名的 4 个代表性现代框架：vLLM、SGLang、MAX、TensorRT-LLM。后续 Getting Started 模块会专门拆解它们的选型差异。",
      pitfall: "不要把通用 Web 框架（FastAPI/Gunicorn）里的多线程并发当成 GPU 批处理——如果只是开 8 个 worker 各自加载一份权重，不仅显存瞬间 OOM，还会互相抢占 SM 导致性能更差。"
    },
    {
      anchor: "What's the difference between serving and inference?",
      title: "划清架构红线：Inference（纯计算）vs Serving（生产系统）",
      badge: "剥洋葱第 2 层 · 核心边界",
      md: String.raw`这是本篇最值得逐字精读的一节。原文给出一句极其精炼的判据：

> **Inference is the computation. Serving is the production process that makes that computation available to users and applications.**
> （推理是计算本身；服务化是把这份计算可靠交付给用户和应用的整套生产流程。）

为什么平时大家老混着叫，但**一旦开始画基础设施架构图，就必须把两者切开**？

- **Inference（内核计算）**只关心一件事：给定 Token ID 序列，跑过 Prefill 和 Decode 前向循环，吐出下一 Token 概率分布。你在离线的 Jupyter Notebook 里跑一个 Python 脚本，完全没有网络、没有队列、没有多副本——**这依然是 100% 纯粹的 Inference，但你根本没有在 Serving 任何东西**。
- **Serving（生产服务）**涵盖包裹在计算之外的全部分布式系统能力：HTTP/gRPC API 网关、请求排队与优先级调度、跨并发动态批处理、多副本负载均衡（如感知前缀缓存的路由）、自动扩缩容、模型权重加载与灰度版本管理、健康探针、可观测性与 GPU 配额管理。

画图排障时，这条红线能救命：**当线上 P99 突然飙升 2 秒，如果 Inference 引擎内单步耗时没变，说明病灶在 Serving 层（排队、冷启动或路由倾斜）——此时去调量化或换 FlashAttention 完全是南辕北辙！**`,
      viz: {
        type: "svg",
        title: "Inference vs Serving vs Optimization 三层架构边界图",
        sub: "外环 Serving 管「并发交付与稳态」，内核 Inference 管「张量前向计算」，两侧 Optimization 杠杆分别撬动不同层。",
        svg: `<svg viewBox="0 0 640 284" role="img" aria-label="Inference vs Serving vs Optimization 三层架构边界图">
  <defs>
    <marker id="hb-what-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <rect x="16" y="16" width="608" height="252" rx="12" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.6" stroke-dasharray="6 3"/>
  <text x="32" y="39" font-size="13" font-weight="600" fill="var(--fig-a)">Serving 生产服务平面（让计算高可用、可扩展、可观测）</text>

  <rect x="32" y="54" width="136" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="100" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">API 网关 &amp; 流式</text>
  <text x="100" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">HTTP/gRPC · SSE</text>

  <rect x="180" y="54" width="144" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="252" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">排队与动态调度</text>
  <text x="252" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Batching · 优先级</text>

  <rect x="336" y="54" width="136" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="404" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">路由与弹性扩缩</text>
  <text x="404" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">LB · Autoscaling</text>

  <rect x="484" y="54" width="124" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="546" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">观测与生命周期</text>
  <text x="546" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">SLO · 版本 · 探针</text>

  <line x1="320" y1="98" x2="320" y2="118" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#hb-what-arr)"/>

  <rect x="32" y="122" width="388" height="130" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
  <text x="48" y="145" font-size="13" font-weight="600" fill="var(--fig-good)">Inference 核心计算引擎（纯前向传播）</text>

  <rect x="48" y="158" width="96" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.1"/>
  <text x="96" y="176" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Tokenize</text>
  <text x="96" y="191" text-anchor="middle" font-size="11" fill="var(--fig-muted)">文本 → IDs</text>

  <line x1="144" y1="179" x2="162" y2="179" stroke="var(--fig-good)" stroke-width="1.4" marker-end="url(#hb-what-arr)"/>

  <rect x="166" y="158" width="122" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.1"/>
  <text x="227" y="176" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Prefill &amp; Decode</text>
  <text x="227" y="191" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Attention + FFN</text>

  <line x1="288" y1="179" x2="306" y2="179" stroke="var(--fig-good)" stroke-width="1.4" marker-end="url(#hb-what-arr)"/>

  <rect x="310" y="158" width="94" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.1"/>
  <text x="357" y="176" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Sampling</text>
  <text x="357" y="191" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Logits → Token</text>

  <rect x="48" y="212" width="356" height="28" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="226" y="230" text-anchor="middle" font-size="11" fill="var(--fig-muted)">物理载体：GPU / TPU 显存（模型权重 + KV Cache）与 Tensor Core</text>

  <rect x="434" y="122" width="174" height="130" rx="10" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="521" y="144" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">Optimization 跨层杠杆</text>
  <text x="446" y="168" font-size="11" font-weight="600" fill="var(--fig-ink)">偏 Serving / 显存调度：</text>
  <text x="446" y="184" font-size="11" fill="var(--fig-muted)">• Continuous Batching</text>
  <text x="446" y="199" font-size="11" fill="var(--fig-muted)">• Prefix Cache / Offload</text>
  <text x="446" y="222" font-size="11" font-weight="600" fill="var(--fig-ink)">偏 Inference / 计算核：</text>
  <text x="446" y="238" font-size="11" fill="var(--fig-muted)">• FP8 量化 / Speculative</text>
</svg>`,
        caption: "架构评审时的黄金习惯：先把问题归类到外框（Serving）还是内框（Inference），再从右侧挑对应杠杆，绝不混诊。"
      },
      readTip: "左侧原文专门强调了「vLLM/SGLang 同时干了 Inference 和 Serving 两件事，所以大家平时口头上混用很正常，但设计架构时绝不能混」。这是非常老练的工程表述。",
      pitfall: "很多团队做 PoC 测试时只测了单请求 Inference 耗时（比如 20 ms/tok），以为上线稳了，结果忘了加 Serving 层的并发排队、冷启动拉权重和重试熔断，上线第一天就触发雪崩。"
    },
    {
      anchor: "What is inference optimization?",
      title: "6 大推理优化杠杆速览：按「治什么病」归类记忆",
      badge: "剥洋葱第 3 层 · 杠杆地图",
      md: String.raw`原文一口气列了 6 种最主流的推理优化技术。别死背名字，把它们直接映射到「**它到底缓解了哪个物理瓶颈**」，就能秒懂它们的分工：

| 优化技术 | 直接缓解的物理瓶颈 | 主攻收益 | 典型适用场景 |
|---|---|---|---|
| **Continuous Batching** | Decode 阶段 GPU 算力闲置、静态批气泡 | 吞吐（TPS）暴涨 | 一切在线并发服务（默认必开） |
| **KV Cache 管理 / Offloading** | 长上下文下 GPU 显存被 KV 撑爆 | 提升并发上限、防 OOM | 超长文档对话、多轮 Agent |
| **Speculative Decoding** | 自回归逐字生成的串行带宽墙 | 单流 TPOT 显著下降 | 低并发、对单用户吐字速度极敏感 |
| **Quantization（INT8/FP8/INT4）** | 权重显存占用 + HBM 读取字节数 | 省卡 + 降延迟 + 提吞吐 | 几乎所有生产部署（精度验收通过即可） |
| **Prefix Caching** | 多请求重复计算同一段长前缀的 Prefill | TTFT 暴跌 + 省算力 | 固定长 System Prompt、多轮历史、RAG 共享文档 |
| **Multi-GPU Parallelism** | 单卡显存放不下模型或单卡算力不足 | 解锁超大模型 / 降延迟 | 70B+ 模型（TP 降延迟、DP 扩吞吐、EP 跑 MoE） |

你可以把这些杠杆看作「拼乐高」：生产级引擎通常会同时打开 **Continuous Batching + Paged KV + Prefix Caching + FP8**，再视延迟约束叠加 TP 或 Speculative Decoding。`,
      readTip: "左侧这一节的 6 条列表其实是全书 `Inference Optimization` 与 `Model Preparation` 章节的总目录预览，先记清每招治什么病即可。",
      pitfall: "优化并非免费午餐：例如 Speculative Decoding 在极高并发（大 Batch）下，草稿验证反而抢占本已打满的算力，可能导致总吞吐不升反降。"
    },
    {
      anchor: "Why should I care about LLM inference?",
      title: "「我只调 OpenAI API 也要懂推理吗？」——10× 成本差距与演进拐点",
      badge: "剥洋葱第 4 层 · 商业与职业账",
      md: String.raw`这是整篇文章最有洞察力的一节。很多应用开发者会问：「我按 Token 付费调 Serverless API 就够了，底层推理关我什么事？」

原文用一句话点破规律：**The further you go, the more inference matters（业务跑得越深，推理越决定生死）**。因为当流量、业务复杂度或合规要求跨过拐点，你会不可避免地撞上 Serverless API 无法兜底的 4 堵墙：
1. **成本墙**：原文明确指出，一个糟糕的推理配置可能**多烧 $10\times$ GPU 小时费，性能却更差**；反之，大流量稳定业务切到优化后的自建/混合部署，单位成本常能砍掉一半以上。
2. **延迟墙**：Serverless API 是多租户共享池，你控制不了 Batch 策略与路由，P99 偶发尖刺难以签硬性 SLA。
3. **定制墙**：私有微调权重、自定义量化/投机草稿模型、确定性采样或专用结构化约束，往往要求掌控推理栈。
4. **合规墙**：金融、医疗、政企数据不允许出境或过第三方公有云，必须上 BYOC 或 On-prem。

即便你短期内继续只调 Serverless API，懂推理依然能帮你立刻省钱提速：**比如知道 Prefix Caching 的命中机制，你就会把变动内容放到 Prompt 末尾而非开头，白赚 50%–90% 的 Cached Input 折扣和更低的 TTFT！**`,
      readTip: "留意左侧最后针对三类人（开发者、技术负责人、AI 爱好者）的不同视角，尤其技术负责人那句「10× GPU hours with worse performance」是做推理团队立项的黄金论据。",
      pitfall: "别陷入另一个极端：业务刚起步、日活只有几百人时就急着买卡自建集群。低流量下 GPU 空转的固定折旧远高于 Serverless 按量付费，自建存在明确的「流量盈亏平衡点」。"
    }
  ],
  checks: [
    {
      q: "请用一句话区分 Inference 和 Serving，并举例说明为什么线上故障排查时必须分清两者。",
      a: String.raw`**Inference** 是输入 Token 经前向传播生成下一 Token 概率分布的纯计算过程；**Serving** 是把该计算包装成可靠生产服务的全部外壳（API、排队、批处理、路由、扩缩容、观测）。排查 P99 飙升时，必须先看耗时涨在排队/路由（Serving 层）还是单步前向（Inference 层），否则优化方向完全错位。`
    },
    {
      q: "哪怕你目前只调用 OpenAI/Anthropic 的 Serverless API，理解推理机制（如 Prefix Caching、Prefill/Decode）也能带来什么立竿见影的收益？",
      a: String.raw`至少三点：① 设计 Prompt 时把固定 System Prompt / 工具定义放在最前面、把动态时间戳/用户变量放最后，最大化命中厂商的 **Prefix Caching**，直接降 TTFT 并拿缓存输入折扣；② 理解长上下文会线性推高 Prefill 计算与输入成本，避免无脑塞冗长历史；③ 能看懂厂商报价与压测指标（如 TTFT vs TPOT），避免被高裸吞吐、差尾延迟的供应商坑掉。`
    },
    {
      q: "为什么原文说「糟糕的推理配置可能多花 10× 的 GPU 费用，体验反而更差」？",
      a: String.raw`例如直接用无连续批处理、无 PagedAttention、未量化的 FP16 原生脚本部署：静态批处理造成大量填充气泡与显存浪费，单卡只能扛极小并发，为了兜住流量只能堆 10 倍数量的 GPU；同时由于缺乏 Chunked Prefill / Prefix Caching，长请求频繁卡死短请求，导致账单翻 10 倍、P99 延迟却依然糟糕。`
    }
  ]
});
