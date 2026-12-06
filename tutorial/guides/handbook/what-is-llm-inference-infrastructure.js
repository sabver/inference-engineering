window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/what-is-llm-inference-infrastructure.md", {
  title: "为什么把通用 K8s 搬来跑 LLM 会处处撞墙",
  enTitle: "What is LLM inference infrastructure?",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 14,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 8 层技术栈与 Build vs Buy 决策",
  modelWhy: "这篇是整个基础设施模块的「总纲」。与其逐个背诵 8 个模块的名字，不如先站到整场球视角看清「自建 vs 买平台 vs API」的全局抉择，再从「为什么通用 Web/K8s 会撞 4 堵墙」切入，逐层剥开 LLM 专用技术栈的每一层为什么非这么设计不可。",
  tldr: String.raw`通用云原生（K8s + CPU HPA + 轮询 LB）建立在「无状态、轻量启动、请求均质、CPU 可弹性切分」四大假设上，而 LLM 推理把这四条假设**全部打破**。真正可投产的 LLM 基础设施是由**硬件、引擎、打包、编排、路由、观测、运维、安全** 8 层咬合而成的专用技术栈；选型本质不是选软件，而是决定**把哪几层留给自己养团队管**。`,
  crux: String.raw`**核心冲突：** 你公司已经有非常成熟的 Kubernetes 平台、Nginx 网关和 Prometheus 监控——到底能不能直接把 vLLM 镜像塞进现有 K8s 跑生产？答案是「能跑起来，但会在 4 个地方同时撞墙」。`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 服务化架构、路由与容量规划" },
    { href: "ch/03-memory.html", label: "第 3 章 · 权重与 KV Cache 显存账" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 复用与前缀缓存" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 张量/流水线多卡并行" }
  ],
  glossary: [
    { en: "Stateful Replica", zh: "有状态推理副本", hint: "每个副本显存里攥着活跃请求和历史前缀的 KV Cache，不再像 Web 副本一样彼此等价" },
    { en: "Prefix-Aware Routing", zh: "前缀感知路由", hint: "把带有相同系统提示/上下文前缀的请求尽量送往已缓存该前缀的副本" },
    { en: "Serving Runtime", zh: "推理运行时/引擎", hint: "vLLM、SGLang、MAX 等直接把权重加载到 GPU 并执行调度与生成的软件层" },
    { en: "PD Disaggregation", zh: "Prefill-Decode 分离", hint: "把吃算力的首字预填充和吃带宽的逐字解码拆到两个独立扩缩容的 GPU 池" },
    { en: "Cost-to-Serve", zh: "单业务服务成本治理", hint: "按模型、租户或功能归因真实 GPU 消耗，防止账单失控" },
    { en: "BYOC (Bring Your Own Cloud)", zh: "自带云账号托管", hint: "GPU 与数据留在你自己的 AWS/GCP/Azure VPC，但由平台方帮你托管推理技术栈" }
  ],
  heroViz: {
    type: "decision",
    title: "推理基础设施选型分诊台：API vs 托管平台 vs BYOC vs 自建 K8s",
    sub: "选型不是「哪个技术更酷」，而是「你愿意接管技术栈的哪几层」。点击 4 种常见处境看对应架构落点。",
    choices: [
      {
        label: "① Serverless LLM API",
        metrics: [
          { label: "你管理的层级", value: "0 层（仅调 API）", tone: "good" },
          { label: "上线速度", value: "分钟级", tone: "good" },
          { label: "数据边界", value: "离开自有 VPC", tone: "warn" },
          { label: "大稳态成本", value: "偏高（按 token 付）", tone: "bad" }
        ],
        bars: [
          { label: "团队运维负担", pct: 8, text: "极低", tone: "good" },
          { label: "底层定制自由度", pct: 12, text: "极低", tone: "warn" },
          { label: "波峰/低量性价比", pct: 95, text: "极高", tone: "good" }
        ],
        summary: "包括 OpenAI / Anthropic 等闭源模型 API，以及 Together AI / Fireworks AI 等开源模型 Serverless 端点。你只管发 HTTP 请求按 Token 付钱，底下硬件、引擎、扩容全黑盒。",
        recommend: "适合**原型验证、流量低或峰谷极度尖锐**的业务，以及必须依赖闭源前沿模型的场景。很多成熟团队也会采用混合策略：主干稳态自建、长尾/前沿模型走 API。",
        avoid: "当稳态吞吐很高（足以把专用 GPU 喂饱）、有严格数据不出 VPC 合规要求，或需要深度控制 P99 延迟与定制微调权重时，纯 Serverless API 会迅速变贵或卡在合规门外。"
      },
      {
        label: "② 托管推理平台（Hosted）",
        metrics: [
          { label: "你管理的层级", value: "模型 + 业务代码", tone: "good" },
          { label: "上线速度", value: "小时 ~ 天级", tone: "good" },
          { label: "数据边界", value: "进入平台方 GPU", tone: "warn" },
          { label: "定制能力", value: "中高（自有权重）", tone: "accent" }
        ],
        bars: [
          { label: "团队运维负担", pct: 25, text: "低", tone: "good" },
          { label: "底层定制自由度", pct: 55, text: "中等", tone: "accent" },
          { label: "稳态开源模型性价比", pct: 78, text: "较高", tone: "good" }
        ],
        summary: "注意区分**托管平台**与**推理引擎（vLLM/MAX）**：平台不仅替你跑引擎，还把打包、快扩容、KV 路由、可观测性和多卡 GPU 供给一并兜底（例如 Fireworks / Together 的专属部署 Dedicated Deployment）。",
        recommend: "适合想跑开源模型或自有微调权重、追求独占稳定吞吐，但**不想养一支专职 GPU + K8s 平台团队**的中型研发组织。",
        avoid: "如果你的法务要求客户提示词绝对不能离开自家云账号（VPC），或者你的架构强依赖某种平台尚未支持的前沿特性（如特定 PD 分离拓扑），托管版会受制于平台路线图。"
      },
      {
        label: "③ 混合托管（BYOC）",
        metrics: [
          { label: "你管理的层级", value: "云账号/VPC + 模型", tone: "accent" },
          { label: "上线速度", value: "天 ~ 周级", tone: "good" },
          { label: "数据边界", value: "数据留自有 VPC", tone: "good" },
          { label: "定制能力", value: "高（可用自有云折扣）", tone: "good" }
        ],
        bars: [
          { label: "团队运维负担", pct: 35, text: "较低", tone: "good" },
          { label: "底层定制自由度", pct: 72, text: "高", tone: "accent" },
          { label: "合规与省人力平衡", pct: 90, text: "极佳", tone: "good" }
        ],
        summary: "**Bring Your Own Cloud**：GPU 实例开在你自己的 AWS/GCP/Azure 账号里，流量和提示词全程不出 VPC，同时可消耗你已签的云厂商承诺折扣（EDP/Reserved）；但引擎、快扩容、路由和监控仍由专业平台控制面代管。",
        recommend: "适合**强合规/金融/企业级 SaaS 团队**——既要数据留在自家云内、用上大客户云折扣，又不想花半年从零拼 K8s GPU 调度与权重流式加载。",
        avoid: "如果团队规模极小且连自有云 VPC/IAM 都没有专人维护，BYOC 的初始云账号对接反而比直接用 Serverless/Hosted 多一道门槛。"
      },
      {
        label: "④ 自建 Kubernetes 全栈",
        metrics: [
          { label: "你管理的层级", value: "全部 8 层", tone: "bad" },
          { label: "上线速度", value: "月级", tone: "bad" },
          { label: "数据边界", value: "100% 自主可控", tone: "good" },
          { label: "固定人力成本", value: "高（需 7×24 轮值）", tone: "bad" }
        ],
        bars: [
          { label: "团队运维负担", pct: 95, text: "极高", tone: "bad" },
          { label: "底层定制自由度", pct: 100, text: "完全掌控", tone: "good" },
          { label: "超大规模极致成本", pct: 92, text: "最优", tone: "good" }
        ],
        summary: "自己采购/编排 GPU 节点，选型维护 vLLM/SGLang/MAX，手写并发感知扩缩容、KV 亲和路由、高速权重分发、DCGM/引擎监控和发布体系。",
        recommend: "适合**超大规模稳态流量**（足够摊薄全职 Infra 团队年薪）、或有**极端定制需求**（自研 Kernel、特殊多机并行/PD 分离、自有物理机房）的头部团队。",
        avoid: "不要在日均并发连几张卡都喂不饱时为了「技术自主」去自建 K8s 全栈——你省下的 Token 差价远远填不平工程机会成本和版本维护债。"
      }
    ],
    caption: "对照原文「Inference infrastructure solutions: build, buy, or both」与 Figure 1 责任共担栈。"
  },
  sections: [
    {
      anchor: "Why general-purpose cloud stacks fall short",
      title: "照搬通用云原生的 4 堵墙：为什么 K8s 不能直接拿来跑 LLM",
      badge: "洋葱第 1 层 · 击碎 4 条默认假设",
      md: String.raw`过去十年，Web 后端用「Docker + K8s + HPA + 轮询负载均衡」几乎统一了天下。但 LLM 推理一放上去就处处别扭，根源在于它把这套体系的**四个底层假设**全部推翻了：

1. **GPU 不能像 CPU 那样按毫秒弹性切分**：一个 CPU 容器突发时可以临时借半个核，但 Llama 3.1 70B 的 BF16 权重高达 **140 GB**，放不进单卡就得硬占整组多卡——「要么全装下，要么跑不起来」。而空转 GPU 极贵，想靠多备闲置机器防突发会直接炸预算。
2. **副本不再无状态（Stateful Replicas）**：每个推理副本显存里都扛着活跃请求的 **KV Cache**；开了 Prefix Caching 后，不同副本还留着不同历史对话的前缀缓存。普通网关按 Round-Robin 轮询转发，会把本可复用几千 Token 预填充的请求打到冷副本上，白白重算。
3. **请求工作量极度不均**：同样是 1 次 HTTP POST，A 请求只吐 **20 个 Token**，B 请求狂吐 **4,000 个 Token**，工作量相差两个数量级。传统网关最爱盯的 **RPS / QPS** 在这里几乎丧失参考价值。
4. **冷启动慢到错过波峰**：Web 容器往往几十 MB、2 秒就绪；LLM 镜像动辄十几 GB、外加几十上百 GB 权重下载与引擎初始化。等响应式扩容把新节点拉起来，突发流量早就触发客户端超时了。

下面这张 5 层对照图，把「通用 Web 基础设施」和「LLM 专用推理栈」逐层摆在一起，一眼看清差异在哪里：`,
      viz: {
        type: "svg",
        title: "通用 Web 云原生栈 vs LLM 专用推理技术栈（5 层对照）",
        sub: "左列是成熟微服务默认件，右列是 LLM 生产环境必须替换或补强的专用能力。",
        svg: `<svg viewBox="0 0 640 318" role="img" aria-label="通用 Web 基础设施与 LLM 专用推理技术栈五层对比图">
  <defs>
    <marker id="infra-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <!-- 表头 -->
  <rect x="20" y="16" width="246" height="30" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="143" y="35" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-muted)">通用 Web 云原生栈（无状态 CPU）</text>

  <rect x="330" y="16" width="290" height="30" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="475" y="35" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">LLM 专用推理技术栈（有状态 GPU）</text>

  <!-- 层 1：网关与路由 -->
  <rect x="20" y="58" width="246" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="75" font-size="11.5" font-weight="600" fill="var(--fig-ink)">1. 网关路由：Round-Robin / 最少连接</text>
  <text x="32" y="91" font-size="11" fill="var(--fig-muted)">假设副本完全等价，只按请求数均摊</text>
  <line x1="270" y1="79" x2="322" y2="79" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#infra-arr)"/>
  <text x="296" y="73" text-anchor="middle" font-size="11" fill="var(--fig-b)">丢缓存</text>
  <rect x="330" y="58" width="290" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="342" y="75" font-size="11.5" font-weight="600" fill="var(--fig-ink)">1. KV / Prefix 感知网关 + Token 限流</text>
  <text x="342" y="91" font-size="11" fill="var(--fig-muted)">亲和命中前缀缓存、按 PD 池分流与护栏</text>

  <!-- 层 2：可观测性 -->
  <rect x="20" y="108" width="246" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="125" font-size="11.5" font-weight="600" fill="var(--fig-ink)">2. 监控观测：RPS + 平均延迟 + 5xx</text>
  <text x="32" y="141" font-size="11" fill="var(--fig-muted)">单次响应耗时一眼定生死</text>
  <line x1="270" y1="129" x2="322" y2="129" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#infra-arr)"/>
  <text x="296" y="123" text-anchor="middle" font-size="11" fill="var(--fig-b)">看不清</text>
  <rect x="330" y="108" width="290" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="342" y="125" font-size="11.5" font-weight="600" fill="var(--fig-ink)">2. 分段延迟 + 引擎 KV + 业务成本归因</text>
  <text x="342" y="141" font-size="11" fill="var(--fig-muted)">TTFT / ITL / 抢占 / 命中率 / Cost-to-Serve</text>

  <!-- 层 3：编排与扩缩容 -->
  <rect x="20" y="158" width="246" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="175" font-size="11.5" font-weight="600" fill="var(--fig-ink)">3. 弹性编排：CPU% 触发 HPA</text>
  <text x="32" y="191" font-size="11" fill="var(--fig-muted)">单机独立调度，几秒拉起新副本</text>
  <line x1="270" y1="179" x2="322" y2="179" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#infra-arr)"/>
  <text x="296" y="173" text-anchor="middle" font-size="11" fill="var(--fig-b)">误判慢</text>
  <rect x="330" y="158" width="290" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="342" y="175" font-size="11.5" font-weight="600" fill="var(--fig-ink)">3. 并发/队列扩容 + 拓扑与 PD 池编排</text>
  <text x="342" y="191" font-size="11" fill="var(--fig-muted)">跨卡高速互联摆位、提前留余量抗冷启动</text>

  <!-- 层 4：打包与运行时 -->
  <rect x="20" y="208" width="246" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="225" font-size="11.5" font-weight="600" fill="var(--fig-ink)">4. 打包运行：百 MB 镜像 + 通用框架</text>
  <text x="32" y="241" font-size="11" fill="var(--fig-muted)">代码即镜像，启动几乎零权重搬运</text>
  <line x1="270" y1="229" x2="322" y2="229" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#infra-arr)"/>
  <text x="296" y="223" text-anchor="middle" font-size="11" fill="var(--fig-b)">百GB重</text>
  <rect x="330" y="208" width="290" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="342" y="225" font-size="11.5" font-weight="600" fill="var(--fig-ink)">4. 镜权分离打包 + 专用引擎（vLLM/MAX）</text>
  <text x="342" y="241" font-size="11" fill="var(--fig-muted)">流式权重加载 + 连续批处理/PagedAttention</text>

  <!-- 层 5：硬件底座 -->
  <rect x="20" y="258" width="246" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="275" font-size="11.5" font-weight="600" fill="var(--fig-ink)">5. 硬件底座：可切分的廉价 CPU 集群</text>
  <text x="32" y="291" font-size="11" fill="var(--fig-muted)">多区供给充足，超卖与弹性成本极低</text>
  <line x1="270" y1="279" x2="322" y2="279" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#infra-arr)"/>
  <text x="296" y="273" text-anchor="middle" font-size="11" fill="var(--fig-b)">显存墙</text>
  <rect x="330" y="258" width="290" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="342" y="275" font-size="11.5" font-weight="600" fill="var(--fig-ink)">5. 高带宽 HBM GPU + NVLink + 多区供给</text>
  <text x="342" y="291" font-size="11" fill="var(--fig-muted)">受限于 HBM 容量/带宽与卡间互联带宽</text>
</svg>`,
        caption: "中间红色文字标出了通用云原生照搬到 LLM 时最先爆雷的 5 个失配点。"
      },
      readTip: "左侧这四条 bullet 是整篇文章的立论基石——后面 8 层技术栈里的每一个设计（前缀路由、并发扩容、流式权重、专用监控），都是在精准修补这 4 条裂缝。",
      pitfall: "别误以为「给 K8s 装上 NVIDIA GPU Operator 就算有 LLM 基础设施了」。GPU Operator 只让 K8s 认识卡，完全不解决 KV 缓存亲和、冷启动加速或并发感知扩容。"
    },
    {
      anchor: "The LLM inference stack",
      title: "底座两层：为什么 HBM 与互联卡住硬件，引擎决定单卡天花板",
      badge: "洋葱第 2 层 · Compute Hardware + Serving Runtime",
      md: String.raw`原文把 LLM 推理技术栈拆成 8 层，最底下的两层直接锁死了物理与算法效率上限：

### 1. 计算硬件（Compute Hardware）：先算显存，再看算力

Decode 阶段是典型的**访存受限（Memory-bandwidth bound）**，而且在跑起来之前，你得先把模型和缓存**装得进显存**。原文给出了两个立即可背下来的标尺数字（以 **Llama 3.1 70B BF16** 为例）：

- **纯权重显存**：$70\text{B} \times 2\text{ B} \approx \mathbf{140\text{ GB}}$。一张 **NVIDIA H100** 只有 **80 GB HBM**——所以哪怕 0 个用户、1 个请求还没进来，这个模型也必须至少拆到 **2 张 H100** 上。
- **单请求 KV Cache 显存**：同一模型每个 Token 约占 **320 KB** KV Cache。一旦用户喂进来一段 **128K** 长上下文：
  $$128{,}000 \times 320\text{ KB} \approx \mathbf{40\text{ GB}}$$
  仅仅**一个长上下文请求**就会在权重之外再吃掉半张 H100 的显存！

模型一旦被切到多张 GPU 上，卡间同步激活值与 KV 的**互联带宽（NVLink / InfiniBand）**立刻变成与 HBM 同等重要的硬瓶颈。此外，选硬件不只是选型号，还要同步决定部署形态（本地 On-prem / 自有云 BYOC / 托管平台）和高峰跨区跨云补卡能力。

### 2. 推理运行时（Serving Runtime）：把硬件潜能兑现成 tok/s

代表如 **vLLM、SGLang、MAX**。同一张 H100 跑同一份权重，换一个运行时吞吐可以差出几倍，决定胜负的是它对 6 大推理优化技术的支持深度：

| 优化技术 | 它在运行时里干什么 | 没开会怎样 |
| --- | --- | --- |
| Continuous Batching | 请求随到随插、随完随走 | 短请求被长请求拖死，GPU 长期空等 |
| PagedAttention | 分页管理 KV Cache | 显存碎片浪费过半，最大并发腰斩 |
| Prefix Caching | 跨请求复用共享前缀的 KV | 每次重复重算系统提示词，TTFT 飙升 |
| Quantization | 压低权重/KV 精度（FP8/INT4） | 本可 1 卡跑的模型被迫占 2 卡 |
| Speculative Decoding | 草稿模型批量猜 + 目标模型一次验 | 低并发单流生成速度被 HBM 带宽锁死 |
| Parallelism | TP / PP / EP 多卡协同切分 | 70B+ 模型根本装不进单卡 |`,
      readTip: "精读左侧 Compute hardware 时重点记住「140 GB 权重 / 80 GB H100 / 320 KB per token / 40 GB @ 128K」这组数字，这是面试和容量评审最常用的心算锚点。",
      pitfall: "很多人挑 GPU 只盯宣传册上的 FP16 TFLOPS 峰值算力，却忽略 HBM 容量和带宽——在真实在线 Decode 负载下，两倍算力但显存装不下并发 KV Cache 的卡，吞吐往往还不如大显存卡。"
    },
    {
      anchor: "Model packaging and deployment",
      title: "中段两层：打包决定冷启动下限，编排要懂拓扑与 PD 分离",
      badge: "洋葱第 3 层 · Packaging + Orchestration",
      md: String.raw`模型在单卡上调顺之后，接下来要解决「**如何把几十 GB ~ 1 TB 的东西快速复制到新机器并弹性伸缩**」：

### 3. 模型打包与部署（Model Packaging & Deployment）

把模型变成可交付产物，包含 5 样东西：容器镜像、模型权重文件、微调适配器（LoRA 等）、运行时配置、API 包装代码。

这里最容易踩死坑的架构决策只有一句话：**千万别把几十 GB 权重焊死在 Docker 镜像里！**
- 权重焊进镜像 → 镜像膨胀到上百 GB，每次改一行包装代码或换个 LoRA 都要重打重推重拉，冷启动直接爆炸；
- 权重与镜像分离 → 轻量镜像预缓存在节点，权重从同区对象存储或本地 NVMe **流式并行加载**，扩缩容层才有可能实现秒级补齐算力。

### 4. 编排与扩缩容（Orchestration & Scaling）

生产环境大多基于 **Kubernetes + GPU 感知自动扩缩容**，但要比普通 K8s 多管三件棘手的事：

1. **冷启动时间差**：节点申请 + 镜像拉取 + 权重加载耗时极长，等指标报警再扩容往往已经超时。
2. **标准指标双盲**：CPU 利用率跟 GPU 推理负载无关；GPU 利用率只要有任意 Kernel 在跑就报「忙」，哪怕批大小只有 1、还有 90% 余量也会误判——扩缩容必须盯引擎层的并发与队列。
3. **拓扑感知与 PD 分离摆位**：单个副本可能跨 2/4/8 卡甚至多节点；采用 **Prefill-Decode 分离** 时，Prefill 池和 Decode 池不仅要按**不同信号独立扩缩容**，编排器还必须把它们摆在拥有高速网络（RDMA/NVLink）的物理位置上，否则跨池传 KV Cache 会把分离收益吃光。`,
      readTip: "左侧 Orchestration and scaling 是通往后续三篇硬核专题（Fast scaling / Distributed inference / Multi-cloud）的枢纽，留意它把「摆位（Placement）」和「扩缩容（Scaling）」拆开讲的视角。",
      pitfall: "很多团队在打包阶段偷懒把权重 COPY 进 Dockerfile，到了编排阶段又怪 K8s 扩容太慢——打包层犯的懒，编排层神仙也救不回来。"
    },
    {
      anchor: "Gateway and routing",
      title: "上层两层：网关必须「懂缓存」，监控必须「看得见账单」",
      badge: "洋葱第 4 层 · Gateway + Observability",
      md: String.raw`进入请求入口与反馈闭环，LLM 推理又把两个通用组件改造成了专用件：

### 5. 网关与路由（Gateway & Routing）

对外，它暴露标准的 OpenAI / Anthropic 兼容接口，做鉴权与限流；对内，**它的路由决策直接决定 GPU 要多干还是少干几千个 Token 的活**：
- 普通网关只看谁空闲；
- **前缀/缓存感知路由器**知道「副本 A 显存里已经缓存了这份 16K 的长系统提示词与知识库文档，副本 B 没有」，把后续对话路由回副本 A，直接省下整段 Prefill 算力；
- 在多模型复合应用（如先分类再路由到大/小模型，或串联 RAG + 生成）里，网关还承担**多模型流水线编排**角色。

### 6. 可观测性与服务成本治理（Observability & Cost-to-Serve）

通用监控里的 QPS 与错误率远远不够，必须新增 5 组 LLM 专属仪表盘：
- **分段延迟**：TTFT（首字等待）与 ITL（逐字流畅度）
- **真实产出**：每副本 & 每请求 Tokens/s
- **拥塞水位**：排队时长与在途请求并发（In-flight）
- **缓存健康度**：KV Cache 占用率与 Prefix Cache 命中率
- **显存红线**：GPU 显存余量与 OOM 事件

原文在这里埋了一句极容易被工程师跳过、却让无数 CTO 深夜惊醒的话：**可观测层必须内置 Cost-to-Serve Management（服务成本治理）**。推理费用不像一次性训练那样封顶，它是**随流量持续线性上涨的经常性支出**——上线首月不起眼，流量涨 20 倍后往往成了公司账单第一大项。不把 Token 与卡时归因到具体模型、租户和功能，你就根本不知道是谁在烧钱。`,
      readTip: "对照左侧 Observability 第二段重点读 cost-to-serve management：把监控从「排障工具」升级成「财务归因工具」，这是高级平台工程师的分水岭。",
      pitfall: "前缀感知路由不是无脑粘性哈希——如果某一热门前缀流量暴涨，死把所有请求都粘到同一副本会把该副本 KV 挤爆、队列排长队，必须在「缓存亲和」和「副本负载均衡」之间动态权衡。"
    },
    {
      anchor: "Inference operations",
      title: "横切两层：把模型当软件管（InferenceOps）与 5 层安全围栏",
      badge: "洋葱第 5 层 · Operations + Security & Compliance",
      md: String.raw`前 6 层让系统能跑、能扩、看得见；最后两层确保系统**在人来人往、模型月月换代、审计年年来查的现实世界里不出事故**：

### 7. 推理运维（InferenceOps）

把「手工登机器换权重」变成可重复的工程流水线：模型发布 CI/CD、金丝雀（Canary）与蓝绿灰度切换、指标异常自动回滚、访问控制、成本分摊，以及**自动清理无人认领的闲置 GPU**（生产集群里最隐蔽的漏钱黑洞）。

### 8. 全栈安全与合规（Security & Compliance）

很多企业费劲自建 LLM 基础设施，头号理由就是「数据不出内网」。但原文一针见血地指出：**自建本身不等于安全**，你必须在 5 个层面上逐一筑墙，少一层就破功：

| 栈层 | LLM 专属安全与合规职责 | 常见漏洞 |
| --- | --- | --- |
| **Gateway 网关** | 鉴权、按租户限流、输入/输出过滤（Prompt 注入、越狱、密钥泄露） | 恶意超长 Prompt 打爆显存，或模型把系统提示/秘钥吐给用户 |
| **Orchestration 编排** | 按 GDPR 等数据驻留法规锁定部署地域、按集群或节点隔离租户 | 跨区容灾误把欧盟用户数据路由到美国节点 |
| **Packaging & Runtime** | 控制权重/LoRA/微调数据访问权限，部署前校验产物来源（Provenance） | 混入被篡改的第三方 Pickle 权重文件导致容器逃逸 |
| **Observability 可观测** | 调试记录 Prompt/输出时做好脱敏与留存期限控制 | 推理本身不出 VPC，结果全量明文 Prompt 却被日志系统永久落盘 |
| **Operations 运维** | 生产模型 RBAC 权限隔离、全量发布审计日志、模型变更审批流 | 任何人可直接覆盖线上权重，出事故查无对证 |`,
      readTip: "看左侧 Security and compliance 的 5 条分拆，试着拿它去体检你自己的团队：通常大家最容易漏掉「Observability 日志留存敏感 Prompt」和「跨区容灾触碰数据驻留红线」。",
      pitfall: "「用了开源模型本地部署 = 合规过关」是极大误区。一旦为了排障把全量用户输入打进集中日志或送进第三方 Tracing SaaS，数据边界照样失守。"
    },
    {
      anchor: "Inference infrastructure solutions: build, buy, or both",
      title: "终极拍板：Build / Buy / BYOC 怎么选？现有 K8s 到底能不能用？",
      badge: "决策收口 · 责任边界与两大高频 FAQ",
      md: String.raw`看完 8 层技术栈后，回到文章开头（也是顶部分诊台）的核心决策：**越往下自己管，控制权越大，固定工程与运维投入也越陡峭。**

可以把三种路径浓缩成一条**三因素决策公式**：**流量体量（Volume）× 定制/合规刚需（Control）÷ 专职 Infra 人力（Staffing）**：

- **低量/尖峰/尝鲜 → Serverless API**：先跑业务验证，不背固定卡费；
- **稳态开源/不想养平台团队 → 托管平台（合规强就选 BYOC）**：把最耗人力的打包、快扩容、KV 路由、监控外包给专业平台；
- **超大稳态/深度魔改 → 自建 K8s 全栈**：用团队年薪换取超大规模下的极致每 Token 成本与 100% 掌控。
- **现实中最常见的答案其实是「混合并用」**：核心大流量主力模型自建或 BYOC，长尾低频任务与前沿闭源能力继续走 API。

### 顺手拆穿最后两个高频 FAQ

1. **「我需要自建，还是直接用 API 就够了？」**  
   起步一律优先 API（前提是数据合规允许）。只有跨过三道门槛之一才考虑切自有基础设施：① 稳态 Token 账单明确超过自建全口径 TCO；② 强合规要求数据不出域；③ 延迟 SLO 或自定义模型/路由是核心竞争力。
2. **「我能直接跑在现有的 Kubernetes 集群上吗？」**  
   **能，而且绝大多数自建团队都跑在 K8s 上。** 但千万别高估 K8s 替你干了多少活——它帮你搞定了**通用部分**（把 Pod 调度到 GPU 节点、滚动发布、挂了重启），却完全不管 **LLM 专属的三大硬骨头**：
   - ① 按**请求并发/队列**（而非 CPU）扩缩容的 Autoscaler；
   - ② 懂 **KV Cache 局部性**（而非 Round-Robin）的路由器；
   - ③ 让几十上百 GB 权重秒级落地新节点的**高速加载通路**。  
   自建团队 80% 的工程精力，全砸在这三块上面。`,
      readTip: "左侧最后两道 FAQ 把全文收得很实在：尤其是第二道对 K8s 能力边界的一刀切分（K8s 管通用生命周期，但不管并发扩容、KV 路由和快速权重加载），建议直接拿来做内部技术方案评审清单。",
      pitfall: "千万别混淆「Serving Runtime（如 vLLM）」和「Managed Inference Platform（托管推理平台）」。装好 vLLM 只覆盖了 8 层里的第 2 层，剩下 7 层如果不买平台，全得你自己一砖一瓦搭出来。"
    }
  ],
  checks: [
    {
      q: "为什么在 Llama 3.1 70B（BF16）服务场景下，原文说「单靠单张 H100 连 0 并发都起不来，而一个 128K 长上下文请求就可能吃光半张卡」？请复述背后的数量级。",
      a: String.raw`Llama 3.1 70B BF16 仅模型权重就约需 $70\text{B} \times 2\text{ B} \approx 140\text{ GB}$，超过单张 H100 的 **80 GB HBM**，因此至少需要 2 卡并行切分；同时其 KV Cache 约 **320 KB/token**，一个 128K 上下文请求额外占用 $128{,}000 \times 320\text{ KB} \approx 40\text{ GB}$，直接占去半张 H100 显存。`
    },
    {
      q: "如果公司已经有成熟的 Kubernetes 集群，为什么直接把 vLLM 放上去跑大流量还是会出问题？你必须自己补齐哪 3 块 LLM-aware 组件？",
      a: String.raw`K8s 只负责通用 Pod 调度、滚动更新与故障重启，不理解 LLM 的有状态与重资产特性。你必须补齐：① **并发/队列感知的自动扩缩容**（替代失效的 CPU/GPU% HPA）；② **KV / Prefix 感知路由器**（替代打散缓存的 Round-Robin）；③ **镜权分离与高速权重加载通路**（解决分钟级冷启动）。`
    },
    {
      q: "某金融团队既想把开源模型和客户数据 100% 留在自家 AWS VPC 内、用上自家云折扣，又只有 2 名后端工程师没精力自建整套 K8s 推理平台，四种方案中应优先选哪种？",
      a: String.raw`应优先考虑 **BYOC（Bring Your Own Cloud）托管推理平台**：GPU 节点与数据流留在团队自己的 AWS VPC 内满足合规并享受自有云折扣，而引擎调优、快扩容、KV 路由与可观测性由平台控制面托管，避免 2 人团队陷入 8 层全栈运维泥潭。`
    }
  ]
});
