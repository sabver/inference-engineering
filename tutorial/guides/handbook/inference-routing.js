window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/inference-routing.md", {
  title: "推理路由破案：为什么普通负载均衡会击穿 Prefix Cache",
  enTitle: "Inference routing",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 13,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型 · Diátaxis 策略对比与选型",
  modelWhy: "推理路由不是给 Nginx 换个名字，而是一场典型的 OSTEP 式破案：传统轮询和最少连接在 LLM 面前接连撞墙，我们必须逐层揭开「状态性 KV Cache、百倍耗时差、显存驱逐压力」三个隐藏变量，最终拼出多信号混合打分器。",
  tldr: String.raw`传统负载均衡假设「后端无状态、请求耗时接近」，而 LLM 推理把这两条前提彻底打碎：请求耗时相差可达 $100\times$ 以上，且每个 Worker 都背着昂贵的本地 **KV Cache**。用普通轮询在 $N$ 个副本间派发多轮对话，Prefix Cache 命中率直接跌到 $1/N$；真正的生产推理路由必须演化为**结合前缀缓存命中、KV 显存水位、队列深度与活跃 Decode 负载的多信号混合打分器**。`,
  crux: String.raw`**The Crux（核心难题）**：如果只追负载均衡（Least-Loaded），路由器会把带 16k 共享前缀的请求打到空卡上白白全量重算；如果只追缓存亲和（Prefix-Greedy），热门前缀会把某一张卡的 KV 显存直接打爆触发排队与驱逐。如何在「复用缓存」和「防止过载」之间做实时最优权衡？`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 与 Prefix Caching" },
    { href: "ch/13-serving.html", label: "第 13 章 · 线上服务路由与扩缩容" },
    { href: "ch/09-batching.html", label: "第 9 章 · 队列与连续批处理调度" }
  ],
  glossary: [
    { en: "Worker", zh: "可路由推理单元", hint: "拥有独立运行态与 KV Cache 的调度对象：可以是单进程副本、K8s Pod 或一个 TP 多卡组，不一定等于整台物理机" },
    { en: "Cache-blind Routing", zh: "缓存盲区路由", hint: "轮询、随机、最少连接等完全不知道各副本存了哪些 KV 前缀的传统策略" },
    { en: "KV Cache Utilization", zh: "KV 显存水位", hint: "Worker 上 KV 块已占用的显存比例；逼近上限时会引发缓存驱逐、批大小塌缩或拒绝长请求" },
    { en: "Prefix-aware Routing", zh: "前缀感知路由", hint: "尽量把含相同上下文前缀的请求发往已缓存该前缀的 Worker，避免重复执行 Prefill" },
    { en: "Endpoint Picker (EPP)", zh: "端点选择器", hint: "Kubernetes Gateway API Inference Extension 组件，采集 KV 水位、队列与 LoRA 状态做智能路由" },
    { en: "Hybrid Scoring", zh: "多信号混合打分", hint: "将缓存命中率、KV 显存余量、队列长度、活跃 Decode token、LoRA 与 SLA 综合计分选点" }
  ],
  heroViz: {
    type: "sliders",
    title: "混合路由打分器（Hybrid Scoring）互动实验",
    sub: "一条 8,192 token 的多轮对话请求到达 3 副本集群：调节缓存命中、队列负载、KV 水位三项权重与 Worker A 突发压力，看路由决策如何翻转及真实预估 TTFT 变化。",
    controls: [
      { id: "wCache", label: "Prefix 缓存命中权重", min: 0, max: 100, step: 5, value: 55 },
      { id: "wLoad", label: "队列 / 活跃负载权重", min: 0, max: 100, step: 5, value: 25 },
      { id: "wKv", label: "KV 显存余量权重", min: 0, max: 100, step: 5, value: 20 },
      { id: "burstA", label: "Worker A 瞬时突发加压", min: 0, max: 8, step: 1, value: 3, format: function (x) { return "+" + x + " 排队请求"; } }
    ],
    compute: function (v) {
      var sumW = Math.max(1, v.wCache + v.wLoad + v.wKv);
      var workers = [
        {
          id: "A",
          name: "Worker A（热缓存·高压）",
          hit: 85,
          queue: 3 + v.burstA,
          kv: Math.min(98, 84 + v.burstA * 2)
        },
        {
          id: "B",
          name: "Worker B（半缓存·均衡）",
          hit: 45,
          queue: 2,
          kv: 52
        },
        {
          id: "C",
          name: "Worker C（冷缓存·空闲）",
          hit: 0,
          queue: 0,
          kv: 18
        }
      ];

      var bestScoreIdx = 0;
      var bestTtftIdx = 0;
      workers.forEach(function (w, idx) {
        var sCache = w.hit;
        var sLoad = Math.max(0, 100 - w.queue * 9.5);
        var sKv = w.kv >= 90 ? Math.max(0, (100 - w.kv) * 2) : (100 - w.kv);
        w.score = (v.wCache * sCache + v.wLoad * sLoad + v.wKv * sKv) / sumW;

        var uncachedTok = Math.round(8192 * (1 - w.hit / 100));
        var prefillMs = uncachedTok * 0.045;
        var queueMs = w.queue * 38;
        var evictMs = w.kv >= 88 ? (w.kv - 86) * 26 : 0;
        w.ttft = prefillMs + queueMs + evictMs;
        w.uncached = uncachedTok;
        if (w.score > workers[bestScoreIdx].score) bestScoreIdx = idx;
        if (w.ttft < workers[bestTtftIdx].ttft) bestTtftIdx = idx;
      });

      var picked = workers[bestScoreIdx];
      var optimal = workers[bestTtftIdx];
      var gap = picked.ttft - optimal.ttft;
      var isOptimal = bestScoreIdx === bestTtftIdx;

      var verdict;
      if (isOptimal) {
        verdict = "**命中物理最优节点：" + picked.name + "**！当前权重配置成功避开了盲目选冷卡全量重算或死磕过载热卡的陷阱，预估 TTFT 仅 **" + picked.ttft.toFixed(0) + " ms**（跳过 " + picked.hit + "% Prefill，仅算 " + picked.uncached + " tokens）。";
      } else if (picked.id === "A") {
        verdict = "**警惕「缓存贪婪反杀」**：因为缓存权重过高，路由器执意选中了高压的 **Worker A**（队列 " + picked.queue + "、KV 水位 " + picked.kv + "%），虽然命中 85% 缓存，但排队与 KV 驱逐把 TTFT 拖到 **" + picked.ttft.toFixed(0) + " ms**，比选 **" + optimal.name + "**（" + optimal.ttft.toFixed(0) + " ms）反而慢了 **+" + gap.toFixed(0) + " ms**！试着调高队列与 KV 权重。";
      } else {
        verdict = "**警惕「缓存盲区浪费」**：当前负载权重压倒了缓存亲和，把请求发去了 **" + picked.name + "**（TTFT **" + picked.ttft.toFixed(0) + " ms**，重算 " + picked.uncached + " tokens），错过了 **" + optimal.name + "**（仅需 " + optimal.ttft.toFixed(0) + " ms），白白多等 **+" + gap.toFixed(0) + " ms** 并浪费 GPU 算力。";
      }

      return {
        metrics: [
          { label: "路由器选中", value: "Worker " + picked.id, tone: isOptimal ? "good" : "warn" },
          { label: "选中节点预估 TTFT", value: picked.ttft.toFixed(0) + " ms", tone: isOptimal ? "good" : "bad" },
          { label: "理论最快节点", value: "Worker " + optimal.id + " (" + optimal.ttft.toFixed(0) + " ms)", tone: "accent" },
          { label: "节省 Prefill 算力", value: picked.hit + "%", tone: picked.hit >= 45 ? "good" : "warn" }
        ],
        bars: workers.map(function (w, i) {
          var tone = i === bestScoreIdx ? (isOptimal ? "good" : "warn") : (w.kv >= 90 ? "bad" : "accent");
          return {
            label: w.name,
            pct: w.score,
            text: w.score.toFixed(0) + "分 · TTFT " + w.ttft.toFixed(0) + "ms (KV " + w.kv + "%)",
            tone: tone
          };
        }),
        verdict: verdict
      };
    },
    caption: "亲手把「缓存权重」拉到 100 且给 Worker A 加压 +6：你将亲眼验证原文 FAQ 的核心结论——高命中但在过载节点上，依然可能比低命中但宽松的节点更慢。"
  },
  sections: [
    {
      anchor: "Why routing is different for inference",
      title: "核心难题 (The Crux)：LLM 彻底打碎传统无状态负载均衡的 4 个前提",
      badge: "OSTEP 第 1 步 · 破案起点",
      md: String.raw`先把左文开头的 ` + "`:::note`" + String.raw` 概念厘清：在推理路由语境下，一个 **Worker** 指的是**独立执行推理并持有本地 KV Cache 的最小可路由单元**（可能是一个 vLLM/SGLang/MAX 进程、一个 K8s Pod、或一个 TP=4 多卡组，不一定等于一整台物理机）。

传统 Web 负载均衡（如 Nginx 轮询）能工作良好，是因为 HTTP API 请求通常短小、无状态、单次成本相近。**LLM 推理同时击碎了这四条假设**：
1. **请求体量天差地别**：一条 100 token 问答几毫秒结束，一条 100k token 长文档推理或长思考 Agent 可能跑上好几分钟——「发给每个节点同样数量的请求」完全不等于负载均衡。
2. **Worker 是有状态的（Stateful）**：Prefill 产出的 KV Cache 留在具体某张卡的显存里。多轮对话或共享 System Prompt 的 Agent 只有**再次落回同一台 Worker** 才能复用缓存。
3. **Prefill 与 Decode 压力错位**：Prefill 吃算力、Decode 吃显存带宽，同一台正在吐字的机器是否还能接新 Prefill 取决于内部资源状态。
4. **不同业务 SLA 迥异**：代码补全要毫秒级 TTFT，长 Agent 和批量任务要高吞吐——混在同一个盲路由池里，长生成会直接把代码补全堵死。

看一个最扎心的数学算例：集群有 $N=8$ 个相同副本，如果用普通轮询（Round-Robin），用户发第二轮对话时刚好落回同一副本的概率只有：
$$P(\text{命中缓存}) = \frac{1}{N} = \frac{1}{8} = 12.5\%$$
也就是说，**高达 $87.5\%$ 的 Prefix Cache 被网关亲手击穿**，GPU 全在反复重算一模一样的历史上下文！`,
      viz: {
        type: "svg",
        title: "普通轮询击穿 Prefix Cache vs KV-Aware 路由命中对比",
        sub: "同样 3 轮共享 8k 历史前缀的对话：轮询把它打散到 3 个副本导致次次全量重算；KV-Aware 路由精准命中同一副本并避开高压节点。",
        svg: `<svg viewBox="0 0 640 282" role="img" aria-label="普通轮询击穿缓存与KV感知路由对比图">
  <defs>
    <marker id="rt-arr-bad" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
    </marker>
    <marker id="rt-arr-good" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
    <marker id="rt-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <!-- Left Half: Round-Robin -->
  <rect x="16" y="16" width="296" height="250" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="30" y="38" font-size="12" font-weight="600" fill="var(--fig-bad)">✕ 普通轮询 (Round-Robin · 缓存盲区)</text>

  <rect x="30" y="54" width="114" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="87" y="74" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Turn 1 (前缀 P)</text>
  <rect x="30" y="100" width="114" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="87" y="120" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Turn 2 (P + 新问)</text>
  <rect x="30" y="146" width="114" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="87" y="166" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Turn 3 (P + 追问)</text>

  <rect x="186" y="50" width="112" height="40" rx="6" fill="var(--gate-soft)" stroke="var(--fig-bad)"/>
  <text x="242" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Worker 1</text>
  <text x="242" y="83" text-anchor="middle" font-size="11" fill="var(--fig-bad)">全量算 P (Miss)</text>

  <rect x="186" y="96" width="112" height="40" rx="6" fill="var(--gate-soft)" stroke="var(--fig-bad)"/>
  <text x="242" y="113" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Worker 2</text>
  <text x="242" y="129" text-anchor="middle" font-size="11" fill="var(--fig-bad)">重算 P (Miss!)</text>

  <rect x="186" y="142" width="112" height="40" rx="6" fill="var(--gate-soft)" stroke="var(--fig-bad)"/>
  <text x="242" y="159" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Worker 3</text>
  <text x="242" y="175" text-anchor="middle" font-size="11" fill="var(--fig-bad)">再重算 P (Miss!)</text>

  <line x1="144" y1="70" x2="184" y2="70" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#rt-arr-bad)"/>
  <line x1="144" y1="116" x2="184" y2="116" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#rt-arr-bad)"/>
  <line x1="144" y1="162" x2="184" y2="162" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#rt-arr-bad)"/>

  <rect x="30" y="198" width="268" height="54" rx="7" fill="var(--surface)" stroke="var(--fig-bad)" stroke-dasharray="3 3"/>
  <text x="164" y="219" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">结果：同一前缀 P 被白算 3 遍！</text>
  <text x="164" y="239" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TTFT 飙升 · KV 显存冗余存 3 份</text>

  <!-- Right Half: KV-Aware -->
  <rect x="328" y="16" width="296" height="250" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="342" y="38" font-size="12" font-weight="600" fill="var(--fig-good)">✓ KV-Aware + 水位感知路由</text>

  <rect x="342" y="54" width="110" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="397" y="74" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Turn 1 / 2 / 3</text>
  <rect x="342" y="138" width="110" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="397" y="160" text-anchor="middle" font-size="11" fill="var(--fig-ink)">新会话 Q (冷)</text>

  <rect x="494" y="50" width="116" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="552" y="68" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Worker 1 (存 P)</text>
  <text x="552" y="85" text-anchor="middle" font-size="11" fill="var(--fig-good)">命中 P · 仅算增量</text>

  <rect x="494" y="102" width="116" height="36" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="552" y="124" text-anchor="middle" font-size="11" fill="var(--fig-warn)">Worker 2 (KV 92%)</text>

  <rect x="494" y="146" width="116" height="38" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="552" y="169" text-anchor="middle" font-size="11" fill="var(--fig-a)">Worker 3 (KV 20%)</text>

  <line x1="452" y1="70" x2="492" y2="70" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#rt-arr-good)"/>
  <line x1="452" y1="158" x2="492" y2="165" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#rt-arr-a)"/>

  <rect x="342" y="198" width="268" height="54" rx="7" fill="var(--surface)" stroke="var(--fig-good)" stroke-dasharray="3 3"/>
  <text x="476" y="219" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">结果：热前缀精准复用 + 冷请求避开满卡</text>
  <text x="476" y="239" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TTFT 大幅下降 · 集群 GPU 有效算力拉满</text>
</svg>`,
        caption: "推理路由的本质不是「把请求数量均摊」，而是「最小化全集群总重算代价 + 防止单点 KV 驱逐雪崩」。"
      },
      readTip: "别跳过左文开篇那句经济视角：在大规模平台上，路由不只是为了给单条请求提速，更是为了在多租户突发流量下把昂贵的 GPU 算力压榨到极致。",
      pitfall: "很多团队在推理引擎里高高兴兴开了 --enable-prefix-caching，却把 8 个副本挂在普通 K8s Service（随机/轮询）后面，线上监控一看 Prefix 命中率不到 15%，白欢喜一场。"
    },
    {
      anchor: "Routing strategies",
      title: "朴素尝试 1–4：轮询、随机、最少连接与直连，为何各自撞墙？",
      badge: "OSTEP 第 2 步 · 朴素方案试错",
      md: String.raw`先看四种最常见的基础路由在 LLM 场景下的真实表现：

| 策略 | 做法 | 解决了什么 | 撞上了什么墙 |
| :--- | :--- | :--- | :--- |
| **Round-Robin（轮询）** | 依次轮流派发 | 简单确定，适合短且无重复 Prompt 的基线 | 完全缓存盲区（$1/N$ 命中）；无视长短请求百倍耗时差 |
| **Random（随机）** | 随机选副本 | 实现零状态，压测时避免引入路由偏置 | 同样无视缓存、队列长度与活跃 Decode 压力 |
| **Least-Loaded（最少负载）** | 派往当前活跃请求/连接最少的 Worker | **缓解了长短请求不均**：正在跑长生成的卡自然少接新单，适合缺乏缓存元数据时的兜底 | **依然缓存盲区！** 会把原本能跳过 90% Prefill 的请求发给空卡从头算 |
| **Direct Routing（直连）** | 上游网关/调度器显式指定目标 Worker（如 Dynamo routing hints） | 避免多层重复决策 | 本身不是策略，只是「执行上游已有决策」的通道 |

破案推进到这里很清楚了：**哪怕升级到 Least-Loaded，只要路由器看不见 Worker 内部的显存水位和前缀缓存分布，就永远会在关键时刻选错卡。**`,
      readTip: "留意原文对 Least-Loaded 的公允评价：当你手里还没有可靠的缓存元数据时，它依然是比轮询稳妥得多的保底策略。",
      pitfall: "Least-Loaded 按「连接数」计数在 LLM 场景里也有盲区：1 条 64k 上下文的请求吃掉的显存和算力，可能比 20 条 200 token 的短请求加起来还大。"
    },
    {
      anchor: "KV cache utilization-aware routing",
      title: "线索一：盯着 KV 显存水位，防止「命中缓存却被排队/驱逐反杀」",
      badge: "OSTEP 第 3 步 · 显存水位信号",
      md: String.raw`长上下文推理最反直觉的现象之一：**GPU 计算利用率看起来只有 40%，但服务已经快崩溃了**——因为 KV Cache 显存水位冲到了 90%+！

当一个 Worker 的 KV 显存逼近天花板时，再往它身上派请求会触发三重连锁灾难：
1. **疯狂驱逐热缓存块**：为了给新请求腾显存，被迫踢掉刚算完的有用 Prefix Cache。
2. **拒绝长 Prompt 或触发抢占（Preemption）**：新请求被堵在等待队列，甚至在途请求被换出重算。
3. **批处理效率塌缩**：能并发装进显存的 Batch Size 骤降，Decode 退回低算术强度区间。

因此，**KV Cache 水位感知路由**（如左文 Figure 1 所示）会实时读取每个副本的剩余显存余量（Headroom），把新流量导向仍有充足空间的副本。原文重点介绍了 Kubernetes 社区的 **Gateway API Inference Extension** 项目——通过 **Endpoint Picker（EPP）** 聚合各副本的 **KV 利用率、队列长度、已加载 LoRA 适配器** 信号来做统一派发。`,
      readTip: "记住左文那句金句：A cache hit on a saturated worker can still be slower than a smaller cache hit on a worker with enough headroom——可以用顶部滑块立刻复现。",
      pitfall: "不要只靠节点级 nvidia-smi 显存占用率来判断 KV 水位！vLLM / SGLang 启动时会一次性预占 90% GPU 显存做 KV 内存池，nvidia-smi 永远显示 90%，必须采集引擎暴露的「KV block 实际使用率」指标。"
    },
    {
      anchor: "Prefix-aware routing",
      title: "线索二：从粗糙哈希到精确事件流，追踪前缀缓存的 4 档精度",
      badge: "OSTEP 第 4 步 · 前缀追踪谱系",
      md: String.raw`想把请求精准送到已经缓存了相同前缀的副本，业界演进出了**精度由低到高、协调开销也由低到高**的四档方案：

| 精度档位 | 典型实现 | 优点 | 核心短板 |
| :--- | :--- | :--- | :--- |
| **1. Prefix / Session Affinity** | 按客户端 IP 或会话 ID 黏滞绑定 | 实现最简单 | 单个大客户/热点前缀会打爆单台 Worker；**不同用户间共享同一 System Prompt 无法互相复用** |
| **2. Prefix-aware Consistent Hashing** | 对 Prompt 前 $N$ 个 token/字符做一致性哈希 | 路由层几乎不存状态元数据 | 极度依赖前缀截断长度 $N$ 和 Prompt 分布（前面几个字不同就全漂移） |
| **3. 路由侧近似前缀树（Approximate）** | 路由器本地维护各副本的近似 Radix Tree（如 SGLang Router） | 不需要引擎高频上报事件 | 副本发生 LRU 驱逐或重启后，路由视图会出现**陈旧漂移（Stale View）** |
| **4. 精确 KV 事件流（Precise）** | 引擎（vLLM/SGLang）实时发射 KV 块增删事件，路由器维护精确全局地图（如 **llm-d**） | 命中率最高，驱逐即时感知，可按实际重叠长度精确算分 | 跨组件事件协调开销与路由层计算量更高 |

规律非常清晰：**越精确的缓存视图省下的 Prefill 算力越多，但你也要为此付出更高的元数据同步与路由计算成本。**`,
      readTip: "对照读左文四个要点时，把「会话黏滞无法跨客户端共享 System Prompt」和「近似树会因驱逐变陈旧」这两个工程差异记牢，面试和架构评审高频考点。",
      pitfall: "千万别把 Prompt 的前 16 个字符直接哈希做分流：很多业务会在 System Prompt 开头拼一个带时间戳的「Current date: 2026-12-05 14:32:01」，瞬间让前 N 字符哈希和 Prefix Cache 一起全军覆没。"
    },
    {
      anchor: "Prefill/decode-aware routing",
      title: "进阶场景：当 PD 分离遇上路由，多了一维「搬运 vs 重算」权衡",
      badge: "OSTEP 第 5 步 · PD 联动",
      md: String.raw`一旦集群采用了 **Prefill-Decode 分离**，路由器的职责从「挑一个副本」升级成了**联合编排四个问题**：
1. 这条请求是走**本地 Prefill** 还是送去**独立 Prefill 池**？
2. 哪个 **Decode Worker** 来接管后续生成？
3. KV Cache 在 P 与 D 之间如何传输？
4. 命中已有缓存的收益，是否抵得过跨节点传输开销？

典型分界依然遵循物理第一性原理：
- **短 Prompt**：留在本地直接算更快，省去跨节点搬运 KV 的固定延迟。
- **长 Prompt + 高前缀重叠**：优先把请求送到已有缓存的节点跳过重算，比盲目追求空卡划算得多。

正因如此，原文点明了一个根本认知：**推理路由早已不是传统 L4/L7 网络层的活，它必须深度接入模型运行时（Runtime）、调度器（Scheduler）和缓存管理器（Cache Manager）。**`,
      readTip: "这一节是理解「推理路由、Prefix Caching、PD 分离为什么必须统一设计」的桥梁段落，建议与《Prefill-Decode 分离》伴读互参。",
      pitfall: "如果 PD 分离后的网关仍各自独立做随机转发，Prefill 池里刚暖好的 Prefix Cache 和 Decode 池里的多轮对话缓存都会彼此失联，集群整体效率大打折扣。"
    },
    {
      anchor: "Hybrid scoring",
      title: "真正解法：多信号混合打分器（SGLang / Dynamo / llm-d 实战拆解）",
      badge: "OSTEP 第 6 步 · 终局架构",
      md: String.raw`现代推理路由器最终都走向了**多信号成本估算（Hybrid Scoring）**——把下面 7 个维度的运行态信号揉成一张综合记分卡：

1. **Prefix / KV 命中概率**（省多少 Prefill 算力）
2. **KV Cache 显存水位**（离驱逐红线还有多远）
3. **等待队列长度**（要排队等多久）
4. **活跃 Decode token 数**（显存带宽被吃得多满）
5. **LoRA 适配器驻留状态**（避免运行时昂贵的 Adapter 换入换出）
6. **Prefill / Decode 角色标签**（适配 PD 分离池）
7. **SLA / 优先级等级**（保护低延迟高优业务不被离线长请求拖垮）

**三大开源项目落地实现对照（来自原文）**：
- **SGLang Router**：用近似 Radix Tree 追踪前缀局部性，同时监控各节点队列失衡度——**系统均衡时优先走缓存感知，一旦失衡超阈值立刻切回最短队列兜底**。
- **NVIDIA Dynamo Router**：直接建立 Prefill + Decode 联合代价模型，把 KV 重叠块与活跃 Decode 块放进同一个目标函数里最小化总执行成本。
- **llm-d**：构建在 Kubernetes **Gateway API Inference Extension** 之上，订阅 vLLM/SGLang 精确 KV 块事件并叠加负载水位在 K8s 原生调度。`,
      readTip: "结合顶部「混合路由打分器」互动实验回头看 SGLang 的「失衡回退最短队列」策略：它本质上就是在 Worker A 突发加压时动态提高负载权重，防止热缓存节点被冲垮。",
      pitfall: "多信号打分最容易踩的坑是「指标采集延迟（Telemetry Lag）」：如果路由层每 5 秒才拉一次各副本的 KV 水位，高 QPS 突发流量会在 5 秒内把同一个「看起来很空」的副本瞬间淹没（羊群效应），必须结合路由器本地飞行中请求计数做即时扣减。"
    },
    {
      anchor: "FAQs",
      title: "反直觉边界与选型分诊：什么时候千万别盲目上缓存感知路由？",
      badge: "Diátaxis · 选型决策",
      md: String.raw`原文末尾的三道 FAQ 帮我们划清了最关键的工程边界：
- **推理路由 ≠ 负载均衡**：负载均衡只是「摊平流量」，推理路由追求的是「压低全局算力重算成本 + 守住不同业务 SLA」。
- **缓存命中 ≠ 一定更快**：命中一个队列深、KV 逼近 90% 的热点副本，排队和驱逐延迟完全可能反超空卡全量重算。
- **并非所有自托管部署都需要 Cache-Aware 路由**：低并发、短 Prompt、前缀几乎不重复的业务，直接用简单策略反而运维更稳、延迟更低。`,
      viz: {
        type: "decision",
        title: "推理路由三档选型决策台",
        sub: "按你的业务上下文长度、前缀复用率和集群规模，决定该停在简单兜底，还是升级到精确混合打分。",
        choices: [
          {
            label: "① 简单基线（RR / Least-Loaded）",
            metrics: [
              { label: "适用前缀复用", value: "低（< 15%）", tone: "good" },
              { label: "运维复杂度", value: "极低", tone: "good" },
              { label: "推荐兜底", value: "Least-Loaded", tone: "accent" }
            ],
            bars: [
              { label: "落地速度", pct: 95, text: "开箱即用", tone: "good" },
              { label: "长对话省算力", pct: 15, text: "几乎无复用", tone: "bad" },
              { label: "抗长尾阻塞", pct: 60, text: "Least-Loaded 中等", tone: "warn" }
            ],
            summary: String.raw`单轮短问答、一次性分类/翻译、低 QPS 或只有 1–2 个副本的场景，缓存复用收益微乎其微。`,
            recommend: String.raw`优先选 **Least-Loaded（最少活跃请求）** 而不是纯 Round-Robin，至少能避开长短请求耗时不均造成的排队阻塞。`,
            avoid: String.raw`线上出现多轮对话、长 RAG 文档或固定大 System Prompt（> 2k tokens）且副本数 ≥ 4 时，继续裸跑会白烧大量 Prefill GPU 费用。`
          },
          {
            label: "② 近似前缀 + 负载均衡回退",
            metrics: [
              { label: "代表方案", value: "SGLang Router / 一致性哈希", tone: "accent" },
              { label: "协调开销", value: "低（无需引擎事件流）", tone: "good" },
              { label: "适用规模", value: "4–32 副本中小集群", tone: "good" }
            ],
            bars: [
              { label: "Prefix 缓存命中", pct: 78, text: "大幅提升", tone: "good" },
              { label: "抗热点过载", pct: 80, text: "失衡自动回退", tone: "good" },
              { label: "视图精确度", pct: 68, text: "驱逐后略有漂移", tone: "warn" }
            ],
            summary: String.raw`路由器本地维护近似前缀树或前缀哈希，同时盯住各节点队列差值，热点过载时自动回退最短队列。`,
            recommend: String.raw`检查业务 Prompt 头部有没有塞动态时间戳破坏前缀一致；设好失衡阈值避免热前缀把单卡打穿。`,
            avoid: String.raw`多租户 KV 显存极度紧绷、频繁发生 LRU 驱逐时，近似树容易和副本真实缓存脱节，此时需要升级到精确事件流。`
          },
          {
            label: "③ 精确多信号混合打分器",
            metrics: [
              { label: "代表方案", value: "llm-d (EPP) / NVIDIA Dynamo", tone: "c" },
              { label: "融合信号", value: "KV事件 + 水位 + 队列 + LoRA", tone: "accent" },
              { label: "适用规模", value: "大规模多租户 / PD 分离", tone: "c" }
            ],
            bars: [
              { label: "缓存与显存全局最优", pct: 95, text: "精准感知驱逐", tone: "good" },
              { label: "多 SLA / LoRA 隔离", pct: 92, text: "原生支持", tone: "good" },
              { label: "工程与运维投入", pct: 82, text: "较高", tone: "warn" }
            ],
            summary: String.raw`订阅各副本实时 KV 块增删事件、KV 水位、活跃 Decode token 和 LoRA 状态，对每条请求动态算分，并无缝衔接 PD 分离。`,
            recommend: String.raw`在 Kubernetes 上对接 Gateway API Inference Extension，结合飞行中请求计数避免指标采集延迟引起羊群效应。`,
            avoid: String.raw`早期小团队只有两张卡跑 POC 时别过度设计——先把模型量化、批处理和基础监控跑顺再引入分布式路由平面。`
          }
        ],
        caption: "架构演进铁律：不要为不存在的复用率引入复杂控制面，也不要在明显高复用长上下文场景里容忍 1/N 缓存击穿。"
      },
      readTip: "这三条 FAQ 本质上是一份上线前自检表：对照自己业务当前的 Prompt 长度和复用率，决定该站在上面三档里的哪一档。",
      pitfall: "很多团队上了智能路由后只盯着「Cache Hit Rate 涨了多少」汇报成绩，却忘了同步监控 P99 TTFT 和各副本 KV 驱逐次数——如果热点卡被打爆，高命中率反而可能伴随更差的 P99。"
    }
  ],
  checks: [
    {
      q: "在一个 8 副本的在线多轮聊天集群里，为什么只用普通 Round-Robin 负载均衡会让 Prefix Caching 几乎失效？",
      a: String.raw`因为每个副本的 KV Cache 存在各自本地显存中，Round-Robin 完全看不见缓存位置；用户发第 $k+1$ 轮对话时，请求刚好落回上一轮所在副本的概率只有 $1/N = 1/8 = 12.5\%$，其余 $87.5\%$ 全部落到没有历史 KV 的副本上被迫从头重算 Prefill。`
    },
    {
      q: "为什么在长上下文推理场景下，只看 GPU 计算利用率和「是否命中前缀缓存」仍然会做出糟糕的路由决策？",
      a: String.raw`因为长上下文很容易让某个副本在算力利用率还不高时就先**撞上 KV Cache 显存上限**。如果路由器只贪图缓存命中，继续把请求塞给 KV 占满 90% 的热节点，会触发缓存驱逐、排队阻塞和批大小萎缩，最终 TTFT 反而比发往缓存命中率较低但显存宽松的副本更慢。`
    },
    {
      q: "对比「路由侧近似前缀树（如 SGLang Router）」和「精确 KV 事件路由（如 llm-d）」，两者的核心权衡是什么？",
      a: String.raw`近似前缀树不需要推理引擎高频上报内部缓存事件，路由层协调成本低，但一旦后端副本发生 LRU 驱逐或重启，路由器视图会过时失准；精确事件路由通过订阅引擎的 KV 块事件维持准确全局视图、复用率更高，但需要承受更高的元数据同步与控制面复杂度。`
    }
  ]
});
