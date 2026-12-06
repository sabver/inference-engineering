window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/serverless-vs-self-hosted-llm-inference.md", {
  title: "Serverless vs 自建推理：拿月账单、峰谷比与护城河算清总账",
  enTitle: "Serverless vs. self-hosted LLM inference",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 12,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "副模型 · Diátaxis 决策查表",
  modelWhy: "讨论「调 API 还是自建集群」空谈优缺点毫无意义——先亮出一张真实的月成本盈亏计算器（整场球记分牌），用日均 token、峰谷比和隐性运维系数算出谁便宜，再逐层剥开隐私、定制化与冷启动等隐藏账单。",
  tldr: String.raw`Serverless API 按 token 线性计费、零闲置税，最适合起步、低量与高波峰业务；自建推理靠包卡把边际单价压低，但要扛住 **峰谷闲置税 + 运维/冗余/冷启动成本**——只有当 **稳态规模跨过盈亏线** 或面临 **数据合规/定制优化刚需** 时，自建才真正划算。`,
  crux: String.raw`很多团队做过一道极其误导人的算术题：「租 1 张 H100 每小时 $3，能跑 1500 tok/s，算下来每百万 token 才 $0.55，比 API 便宜 4 倍，赶紧自建！」——**为什么上线半年对账单却发现反而更贵了？** 因为这道题偷偷假设了你的业务 24 小时 100% 满载、零峰谷波动、零冗余备机、且运维工程师免费。`,
  related: [
    { href: "ch/04-latency-metrics.html", label: "第 04 章 · 延迟 SLA 与 Goodput" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线扩缩容与真实成本核算" },
    { href: "ch/F-concepts.html#c-autoscaling-cost", label: "附录 F · 扩缩容、冷启动与闲置税" }
  ],
  glossary: [
    { en: "Serverless Inference", zh: "无服务器托管推理", hint: "按实际消耗的输入/输出 token 付费，免除 GPU 采购、扩容与运维" },
    { en: "Self-hosted Inference", zh: "自托管推理", hint: "在自有云 GPU、VPC 或本地机房部署开源/微调模型，掌控全栈控制权" },
    { en: "Peak-to-Average Ratio", zh: "峰谷比（峰值/均值）", hint: "业务晚高峰 QPS 与 24 小时平均 QPS 之比，直接决定包卡的夜间闲置浪费" },
    { en: "Compound AI System", zh: "复合 AI 系统", hint: "把多个专精模型、检索与工具链编排在一起，是企业构建长期壁垒的关键" },
    { en: "Cold Start", zh: "冷启动延迟", hint: "弹性扩容时拉起 GPU 节点、拉容器镜像并把百 GB 权重读入 HBM 的耗时" },
    { en: "InferenceOps Overhead", zh: "推理运维隐性成本", hint: "含 DevOps 人力、TTFT/TPS 监控告警、存储带宽费与高可用冗余副本" }
  ],
  heroViz: {
    type: "sliders",
    title: "整场球财务沙盘：Serverless API vs 自建 GPU 月成本盈亏计算器",
    sub: "调动日均 token 量、业务峰谷比、API 单价与单卡实测吞吐，实时看清「闲置税」如何左右盈亏临界点（自建侧自动计入 20% 运维/存储/冗余隐性系数，且按 70% 峰值安全负载配卡以保 SLA）。",
    controls: [
      { id: "dailyM", label: "日均 Token 量", min: 5, max: 300, step: 5, value: 60, unit: "M / 天" },
      { id: "peakRatio", label: "业务峰谷比", min: 1.0, max: 6.0, step: 0.5, value: 3.0, format: function (x) { return x.toFixed(1) + "×"; } },
      { id: "apiPrice", label: "API 综合单价", min: 0.3, max: 6.0, step: 0.1, value: 2.5, format: function (x) { return "$" + x.toFixed(1) + "/M"; } },
      { id: "gpuHour", label: "单卡小时租金", min: 1.0, max: 6.0, step: 0.25, value: 3.0, format: function (x) { return "$" + x.toFixed(2) + "/h"; } },
      { id: "gpuTps", label: "单卡有效吞吐", min: 400, max: 3000, step: 100, value: 1500, unit: "tok/s" }
    ],
    compute: function (v) {
      var avgTps = (v.dailyM * 1e6) / 86400;
      var peakTps = avgTps * v.peakRatio;
      var safeCap = v.gpuTps * 0.7;
      var gpus = Math.max(1, Math.ceil(peakTps / safeCap));
      var avgUtil = Math.min(100, (avgTps / (gpus * v.gpuTps)) * 100);
      var svMonth = v.dailyM * 30 * v.apiPrice;
      var gpuRaw = gpus * v.gpuHour * 730;
      var selfMonth = gpuRaw * 1.2;
      var effSelfPerM = selfMonth / (v.dailyM * 30);
      var beTps1 = ((v.gpuHour * 1.2) / 3600) / (v.apiPrice / 1e6);
      var maxCost = Math.max(svMonth, selfMonth, 1);
      var selfWins = selfMonth < svMonth;
      var diffPct = Math.abs((selfMonth - svMonth) / Math.max(svMonth, 1) * 100).toFixed(0);
      return {
        metrics: [
          { label: "Serverless 月账单", value: "$" + Math.round(svMonth).toLocaleString(), tone: selfWins ? "warn" : "good" },
          { label: "自建含运维月账单", value: "$" + Math.round(selfMonth).toLocaleString(), tone: selfWins ? "good" : "bad" },
          { label: "扛峰需配卡 / 均载", value: gpus + " 卡 · " + avgUtil.toFixed(0) + "%", tone: avgUtil >= 45 ? "good" : avgUtil >= 25 ? "warn" : "bad" },
          { label: "单卡盈亏临界吞吐", value: Math.round(beTps1) + " tok/s", tone: "accent" }
        ],
        bars: [
          { label: "Serverless 月费", pct: (svMonth / maxCost) * 100, text: "$" + Math.round(svMonth).toLocaleString() + " ($" + v.apiPrice.toFixed(2) + "/M)", tone: selfWins ? "warn" : "good" },
          { label: "自建综合月费", pct: (selfMonth / maxCost) * 100, text: "$" + Math.round(selfMonth).toLocaleString() + " ($" + effSelfPerM.toFixed(2) + "/M)", tone: selfWins ? "good" : "bad" },
          { label: "包卡全天利用率", pct: avgUtil, text: avgUtil.toFixed(1) + "% (越低闲置税越重)", tone: avgUtil >= 45 ? "good" : avgUtil >= 25 ? "warn" : "bad" }
        ],
        verdict: selfWins
          ? String.raw`**结论：自建集群更划算（约省 ` + diffPct + String.raw`%）。** 你的全天平均需求已达 ` + Math.round(avgTps) + String.raw` tok/s，把 ` + gpus + String.raw` 张卡的平均利用率托到 ` + avgUtil.toFixed(0) + String.raw`%，自建折合单价 $` + effSelfPerM.toFixed(2) + String.raw`/M 低于 API 的 $` + v.apiPrice.toFixed(2) + String.raw`/M。`
          : String.raw`**结论：继续留在 Serverless 更省钱（自建反而贵 ` + diffPct + String.raw`%）。** 为了扛住 ` + v.peakRatio.toFixed(1) + String.raw`× 峰值（` + Math.round(peakTps) + String.raw` tok/s），包卡被迫配 ` + gpus + String.raw` 张卡，导致全天平均利用率仅 ` + avgUtil.toFixed(0) + String.raw`%——把峰谷比往下拉，或把日均量拉高，你会立刻看到盈亏反转！`
      };
    },
    caption: "动手实验：保持默认 60M/天 不变，仅把「业务峰谷比」从 3.0× 拖到 1.5×（模拟离线批处理或全球跨时区稳态流量），观察自建成本如何瞬间反超 Serverless！"
  },
  sections: [
    {
      anchor: "Serverless LLM inference",
      title: "第一层洋葱：Serverless API 的真正红利不只是「省事」",
      badge: "洋葱第 1 层 · 托管优势",
      md: String.raw`原文提醒了一个常被忽视的事实：**Serverless 不等于只能用闭源模型**。除了 OpenAI（GPT-5 等）和 Anthropic（Claude-Sonnet 等），Together AI、Fireworks 等托管推理商同样提供 DeepSeek-R1、Llama 4 等开源模型的按量 Serverless 端点。

它带来的三重核心价值在 0→1 阶段几乎不可替代：
1. **极速试错**：几行代码 + 一把 API Key 就能上线验证业务假设，避免先花一个月搭 GPU 底座；
2. **零硬件焦虑**：把 A100/H100 缺货、云账号配额审批、CUDA 驱动升级和节点故障全部外包；
3. **天然抗波峰**：今天 0 访问花 $0，明天突然爆火冲上 10 倍流量，平台多租户池帮你扛（只要没撞上速率限制）。`,
      readTip: "左侧开头第二句很关键：Serverless 和 Self-hosted 只是光谱的两端，真实生产常常落在中间（如主链路自建 + 突发流量溢出到 Serverless，或简单任务自建 + 难题路由旗舰 API）。",
      pitfall: "Serverless 看似零门槛，但上线后容易撞上三个隐形天花板：RPM/TPM 限流（Rate Limit）、突发期共享池抖动导致的 P99 延迟飙升，以及厂商悄然改版或下线旧模型快照。"
    },
    {
      anchor: "Self-hosted LLM inference",
      title: "第二层洋葱：什么情况下「非自建不可」？三大硬杠杆",
      badge: "洋葱第 2 层 · 自建护城河",
      md: String.raw`自建并不是为了「显得硬核」，而是为了拿到托管 API 给不了的**三大结构性控制权**：

1. **数据隐私与合规红线**：现代 RAG 和企业 Agent 需要高频喂入客户档案、病历、代码库和财务数据；在强监管行业，明文 Prompt 离开私有安全域直接一票否决。
2. **深度定制与推理优化**：你可以把整套推理栈按自己的业务 SLA 拧到极致——
   - 精确权衡 TTFT 与吞吐；
   - 按需开启 **PD 分离（Prefill-Decode Disaggregation）**、**前缀缓存**、**投机解码**与**严格结构化输出（Schema Decoding）**；
   - 用私有业务数据微调出在垂直领域吊打通用大模型的专精权重。
3. **可预测的确定性 SLA**：不再受制于外部 API 的突然限流、涨价、策略审查误杀或服务降级。`,
      readTip: "精读左侧自建优势下的 5 条优化子项——它们几乎就是整本 Handbook 后续「Inference Optimization」大章的预告清单。",
      pitfall: "不要因为「我们未来可能会做微调」就提前一年自建集群——先拿开源权重或 API 跑通高质量评测集与业务闭环，真要微调时再切换成本低得多。"
    },
    {
      anchor: "Comparison summary",
      title: "一张决策速查表：五个维度直面两者的硬取舍",
      badge: "Diátaxis 决策对照",
      md: String.raw`左侧的 5 行对照表是给架构评审准备的绝佳摘要，我们把它翻译成工程落地时的**一票否决判据**：

- **如果团队 < 2 名能扛 GPU/K8s 的工程师，且数据无强合规红线** → 先留 Serverless；
- **如果涉及强合规/医疗/金融私有数据** → 必须走自建（或下一篇介绍的 BYOC）；
- **如果处于大规模稳态流量，且模型已收敛** → 用顶部沙盘算清自建是否跨过盈亏线；
- **如果业务依赖多模型串联、极致低延迟或私有微调权重** → 必须掌控自己的推理栈。`,
      readTip: "看左侧表格第 4 行「Cost at Scale」的谨慎措辞：自建写的是 Potentially lower（可能更低），不是必然更低——前提是你的集群利用率和优化水平到位。",
      pitfall: "把「API 很贵」当成绝对真理是危险的：如果你自建时只跑出 10% GPU 利用率且没开连续批处理和量化，自建单价完全可能比 Serverless 贵 2–5 倍。"
    },
    {
      anchor: "How to think about costs",
      title: "第三层洋葱：算账的真相——线性账单 vs 包卡闲置税与价格通缩",
      badge: "洋葱第 3 层 · 成本几何",
      md: String.raw`看懂下面这张流量曲线图，你就彻底明白为什么「纸面算力单价」和「财务真实账单」常常南辕北辙：

- **Serverless 的费用 = 流量曲线下方的蓝色面积**：用多少付多少，凌晨没人用就花 0 元，但总支出随调用量严格线性飙升，没有规模折扣天花板。
- **自建包卡的费用 = 为扛住晚高峰而划出的整块矩形面积**：为了保证高峰期不排队爆 TTFT，你必须按峰值需求配足 GPU；结果凌晨和低谷期空出来的红色大片面积，全部成了白烧租金的**「闲置税」**！

**同时别忘了原文指出的全行业通缩红利**：由于 API 价格战、新一代 GPU（H200/B200）能效跃升、vLLM/SGLang/MAX 引擎提效以及更强的小模型涌现，**Serverless 与自建两边的单 token 成本都在以年为单位断崖式下跌**——所以切忌拿两年前的 API 价格表拍板今天的三年重资产采购！`,
      viz: {
        type: "svg",
        title: "24 小时业务流量曲线 vs 包卡固定容量「闲置税」几何对比",
        sub: "Serverless 只为蓝色曲线下方付费；静态包卡必须按晚高峰红线配卡，曲线与红线之间的红色大片全是夜间闲置浪费。",
        svg: `<svg viewBox="0 0 640 256" role="img" aria-label="24 小时业务 QPS 峰谷曲线与自建包卡固定容量闲置浪费对比图">
          <text x="20" y="24" font-size="13" font-weight="600" fill="var(--fig-ink)">为什么峰谷比 3× 会让「纸面便宜的包卡」输给 Serverless？</text>

          <!-- Plot frame -->
          <rect x="56" y="40" width="554" height="162" fill="var(--fig-surface)" fill-opacity="0.35" stroke="var(--fig-line)" stroke-width="1"/>

          <!-- Wasted idle region between capacity line y=64 and traffic curve -->
          <path d="M 56 64 L 610 64 L 610 176 L 564 148 L 518 96 L 472 78 L 426 84 L 380 112 L 334 102 L 288 122 L 242 150 L 196 184 L 150 192 L 104 192 L 56 188 Z" fill="var(--fig-bad)" fill-opacity="0.16"/>

          <!-- Useful traffic area under curve -->
          <path d="M 56 188 L 104 192 L 150 192 L 196 184 L 242 150 L 288 122 L 334 102 L 380 112 L 426 84 L 472 78 L 518 96 L 564 148 L 610 176 L 610 202 L 56 202 Z" fill="var(--fig-a)" fill-opacity="0.30"/>

          <!-- Traffic polyline -->
          <path d="M 56 188 L 104 192 L 150 192 L 196 184 L 242 150 L 288 122 L 334 102 L 380 112 L 426 84 L 472 78 L 518 96 L 564 148 L 610 176" fill="none" stroke="var(--fig-a)" stroke-width="2.2"/>

          <!-- Fixed GPU capacity line -->
          <line x1="56" y1="64" x2="610" y2="64" stroke="var(--fig-bad)" stroke-width="2" stroke-dasharray="6 4"/>
          <text x="64" y="57" font-size="11" font-weight="600" fill="var(--fig-bad)">包卡固定容量红线（按晚高峰 + 30% SLA 余量配足 GPU）</text>

          <!-- Region labels cleanly positioned in open spaces -->
          <text x="170" y="122" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-bad)">包卡夜间/低谷闲置税</text>
          <text x="170" y="139" font-size="11" text-anchor="middle" fill="var(--fig-muted)">（GPU 空转却照付全额小时费）</text>

          <text x="456" y="156" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-a)">真实有效请求量</text>
          <text x="456" y="173" font-size="11" text-anchor="middle" fill="var(--fig-ink)">（Serverless 仅按此面积计费）</text>

          <!-- Y axis -->
          <text x="48" y="68" font-size="11" text-anchor="end" fill="var(--fig-muted)">峰值</text>
          <text x="48" y="138" font-size="11" text-anchor="end" fill="var(--fig-muted)">均值</text>
          <text x="48" y="204" font-size="11" text-anchor="end" fill="var(--fig-muted)">0</text>

          <!-- X axis hours -->
          <text x="56" y="220" font-size="11" text-anchor="middle" fill="var(--fig-muted)">00:00</text>
          <text x="195" y="220" font-size="11" text-anchor="middle" fill="var(--fig-muted)">06:00</text>
          <text x="333" y="220" font-size="11" text-anchor="middle" fill="var(--fig-muted)">12:00</text>
          <text x="472" y="220" font-size="11" text-anchor="middle" fill="var(--fig-muted)">18:00</text>
          <text x="610" y="220" font-size="11" text-anchor="middle" fill="var(--fig-muted)">24:00</text>

          <!-- Takeaway footer -->
          <text x="320" y="244" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-good)">破局之道：离线批处理填满凌晨红区，或用「稳态底座包卡 + 峰值溢出 Serverless」混合架构</text>
        </svg>`,
        caption: "几何洞察：如果能把离线数据清洗、批量评测或跨时区流量调度到 00:00–08:00 的红色空窗期，就能直接把包卡利用率从 25% 拉上 70%，让自建单价腰斩。"
      },
      readTip: "结合左侧 Figure 1 的 GPT-4 级别模型 token 价格暴跌曲线一起看：每过 6–12 个月，你的「自建 vs Serverless」盈亏平衡表都值得重新算一遍。",
      pitfall: "不要天真地以为「开 Kubernetes 自动扩缩容（Scale-to-zero）」就能彻底消灭红色闲置区——大模型节点拉起加权重加载往往要 2–8 分钟，突发流量等不到新卡就绪就已经超时报错了。"
    },
    {
      anchor: "When to start serverless and when to take control",
      title: "战略拐点：为什么「推理质量就是产品质量」？",
      badge: "演进判断",
      md: String.raw`如果只做「套壳调同一个公有 API」，所有竞争对手拿到的模型智商、延迟和成本曲线完全一致，产品很难形成护城河。原文点出真正头部 AI 团队转向掌控推理层的 3 个胜负手：

1. **复合 AI 系统（Compound AI Systems）**：把路由小模型、检索、主推理模型和工具执行编排成低延迟协同链路；
2. **量身定制的推理栈**：按核心产品的 SLA 精确设计 KV 复用、投机解码与批处理策略；
3. **私有微调与专属权重**：把行业专有数据沉淀进自托管权重，既护住核心 IP，又能在垂直场景反超通用闭源旗舰。

**务实路线图**：用 Serverless 快速起跑验证 PMF → 流量稳定或差异化受阻时，优先把**最高频、最核心的那条链路**迁移到自托管推理。`,
      readTip: "左侧加粗的那句「Inference quality is product quality」值得记住——当 AI 变成核心主流程而不是边缘小功能，延迟抖动、上下文缓存命中率与输出确定性直接决定留存率。",
      pitfall: "切换不必「一刀切」：最稳健的企业架构往往是混合的——80% 高频标准化流量走自建微调开源模型省钱控延迟，20% 极难长尾任务走顶级闭源 API 兜底。"
    },
    {
      anchor: "What do I need to solve if I choose self-hosting?",
      title: "第四层洋葱：自建签字前必核对的 5 笔隐性账单",
      badge: "洋葱第 4 层 · 隐性成本",
      md: String.raw`如果只算云账单上的 GPU 时薪，你会漏掉自建工程里最耗精力的 **5 项真实成本**：

1. **DevOps / Infra 维护人力**：环境部署、驱动与框架升级、安全补丁与故障值班（1 名资深工程师年薪折合每个月就是十几张 H100 的租金！）；
2. **LLM 专属可观测性**：普通 CPU/内存监控看不出推理病灶，必须建设覆盖 **TTFT、ITL、TPS、排队时长、KV Cache 命中率与 OOM 告警** 的全套指标体系；
3. **存储与跨区数据传输费**：百 GB 级权重多副本分发、对象存储与跨可用区/跨云 egress 流量费；
4. **高可用冗余副本**：生产绝不能跑「单点 1 张卡」——为了容忍单卡/单机硬件掉卡（GPU 故障率显著高于普通 CPU 服务器），至少要配热备冗余；
5. **慢冷启动治理**：租新卡、拉数 GB 容器镜像、把权重从存储加载到 HBM 的分钟级延迟，直接决定弹性扩容能不能扛住突发流量。`,
      readTip: "把左侧这 5 个 bullet 与顶部计算器里默认乘上的「1.2× 运维冗余系数」对应起来——如果你的团队完全从零手搓这 5 项，初期隐性系数甚至可能高达 1.4×–1.8×。",
      pitfall: "很多团队忽略第 4 项（高可用冗余）：就算你的计算显示「1 张卡就够了」，生产环境为了零停机发版与防单卡宕机，起步往往至少是 2 个独立副本。"
    },
    {
      anchor: "FAQs",
      title: "常见疑问：闭源模型一定比开源强吗？",
      badge: "FAQ 破除迷思",
      md: String.raw`左侧 FAQ 给出一个非常清醒的工程回答：**分场景，不再是单边碾压**。
- **通用百科、极难开放推理与即开即用**：头部闭源模型（GPT / Claude 系列）仍常具先发优势，且免运维；
- **垂直领域（法律、医疗、金融、企业代码规范）与成本/延迟极致优化**：开源谱系（Llama、Qwen、DeepSeek 等）的通用差距已极速收窄；一旦结合企业**私有数据微调（Fine-tuning）**与专属推理栈优化，在垂直任务上**完全可以反超通用闭源模型**，同时保留 100% 数据主权与可控延迟。`,
      readTip: "结合本文第一篇选模型指南，用真实业务评测集（而不是网上公开刷榜分数）同时盲测 1 个闭源 API 和 2 个开源候选，让数据替你做决定。",
      pitfall: "评估「开源 vs 闭源」时务必拉齐对比口径：拿开源模型的「裸权重成本」去比闭源 API 的「全包服务费」是不公平的，两边都要按「端到端总成本 + 业务任务通过率」比。"
    }
  ],
  checks: [
    {
      q: "为什么同样是每天 6000 万 token 的总用量，一个「白天极忙、凌晨几乎无人」的 2C 对话产品，和一个「24 小时匀速跑」的离线批处理任务，在 Serverless vs 自建的盈亏结论上会截然相反？",
      a: String.raw`因为静态包卡的卡数由**峰值 QPS**（而非平均 QPS）决定：
- 峰谷比 $3\text{–}4\times$ 的 2C 产品为了保晚高峰延迟，必须配 3–4 倍于均值的 GPU，结果凌晨和低谷期 70%+ 算力空转，包卡有效单价被闲置税拉高 3 倍，往往 Serverless 更省；
- 峰谷比 $\approx 1.0\times$ 的 24 小时匀速批处理任务能让 GPU 全天候保持 70%–90% 高利用率，几乎零闲置税，自建单价大幅击穿 Serverless。`
    },
    {
      q: "即使按当前流量算出来 Serverless 账单还比自建便宜 20%，哪些真实业务理由依然会促使企业果断转向自建？",
      a: String.raw`至少有三类非纯硬件价格驱动的硬理由：
1. **数据合规与隐私主权**：金融、医疗、政府或含核心源码的 RAG/Agent 严禁明文出私有域；
2. **深度性能与功能定制**：需要自控 P99 TTFT、前缀缓存、投机解码、严格结构化输出或私有领域微调权重；
3. **业务确定性**：规避外部 API 限流、不可控的模型静默更新与厂商服务中断风险。`
    }
  ]
});
