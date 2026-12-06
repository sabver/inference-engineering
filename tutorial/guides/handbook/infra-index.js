window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/index.mdx", {
  title: "生产级 LLM 基础设施与运维全景地图",
  enTitle: "Infrastructure and operations",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 导航地图与选读分诊",
  modelWhy: "本页是《LLM Inference Handbook》最后一章的目录入口，原文高度浓缩，却是从「单机把模型跑快」跨向「7×24 全球生产交付」的分水岭。先用「整场球」俯瞰 8 篇核心拼图如何咬合，再按你当前的生产痛点精准跳转。",
  tldr: String.raw`好模型与推理优化决定单请求的**性能上限**，而基础设施平台与运维实践（InferenceOps）决定你的服务**能扩多大、有多稳、月底账单会不会爆表**。本章 8 篇文章完整覆盖从技术栈选型、TCO 算账、分布式扩展、秒级弹性到全球多云与持续发布的全链路。`,
  crux: String.raw`**整场球拷问：** 你在单卡开发机上用 vLLM 跑通了 Llama-3-70B，首字延迟 350ms 很漂亮——但如果明天上线 500 并发、早高峰突增 5 倍、某云可用区 H100 售罄、半夜 P99 突然炸到 12 秒，且业务方每周要热更一次权重，单机引擎和生产服务之间究竟隔着哪 8 块工程拼图？`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 服务化、路由与容量规划" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 多卡并行与分布式推理" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT / TPOT 与延迟指标" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 云上 GPU 实操与环境准备" }
  ],
  glossary: [
    { en: "Inference Infrastructure", zh: "推理基础设施", hint: "承载训练后模型在线服务的 GPU、引擎、编排、路由与观测全栈" },
    { en: "InferenceOps", zh: "推理运维工程", hint: "围绕模型持续打包、灰度发布、回滚、权限与闲置清理的标准化流程" },
    { en: "TCO (Total Cost of Ownership)", zh: "总拥有成本", hint: "远不止 GPU 时薪，还含闲置浪费、流量存储、工程建设与 7×24 人力" },
    { en: "Cold Start", zh: "冷启动延迟", hint: "扩容决策发出到新 GPU 副本吐出第一个 Token 之间的全部等待时间" },
    { en: "Observability", zh: "可观测性", hint: "贯穿应用、引擎调度（KV/抢占）与 GPU 硬件（SM/XID）的四类遥测信号" },
    { en: "Multi-Model Pipeline", zh: "多模型推理流水线", hint: "把检索、OCR、分类、生成与护栏串成一张有向图协作完成单次请求" }
  ],
  heroViz: {
    type: "svg",
    title: "LLM 生产推理基础设施 8 大模块全景图",
    sub: "从左侧用户请求进入，到中间多卡/多云弹性执行，再到下方成本、观测与运维底座——这 8 块拼图一一对应本章 8 篇专题。",
    svg: `<svg viewBox="0 0 640 316" role="img" aria-label="LLM 推理基础设施 8 大核心模块全景架构图">
  <defs>
    <marker id="idx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-muted)"/>
    </marker>
    <marker id="idx-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <!-- 顶栏：总蓝图 -->
  <rect x="20" y="18" width="600" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="36" y="37" font-size="12" font-weight="600" fill="var(--fig-a)">① 架构总蓝图 · What is LLM Inference Infrastructure?</text>
  <text x="36" y="53" font-size="11" fill="var(--fig-muted)">为什么通用 K8s 照搬会撞墙 · 8 层推理技术栈全景 · API / 托管平台 / BYOC / 自建选型</text>

  <!-- 中段左：请求编排与复合系统 -->
  <rect x="20" y="80" width="186" height="122" rx="8" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <text x="32" y="100" font-size="11.5" font-weight="600" fill="var(--fig-c)">⑥ 多模型流水线</text>
  <text x="32" y="116" font-size="11" fill="var(--fig-muted)">Multi-Model Pipelines</text>
  <rect x="32" y="126" width="162" height="26" rx="5" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="113" y="143" text-anchor="middle" font-size="11" fill="var(--fig-ink)">RAG / OCR / 护栏 / 路由</text>
  <rect x="32" y="160" width="162" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="113" y="178" text-anchor="middle" font-size="11" fill="var(--fig-ink)">串行 · 扇出扇入 · 条件分支</text>

  <!-- 连接箭头 -->
  <line x1="206" y1="141" x2="224" y2="141" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#idx-arr-a)"/>

  <!-- 中段中：核心执行平面（分布式 + 弹性） -->
  <rect x="228" y="80" width="200" height="122" rx="8" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="240" y="100" font-size="11.5" font-weight="600" fill="var(--fig-a)">执行与扩展核心平面</text>
  <rect x="240" y="110" width="176" height="38" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.1"/>
  <text x="250" y="126" font-size="11.5" font-weight="600" fill="var(--fig-ink)">③ 分布式推理</text>
  <text x="250" y="141" font-size="11" fill="var(--fig-muted)">跨卡 / 跨节点 / PD 分离协同</text>
  <rect x="240" y="154" width="176" height="38" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.1"/>
  <text x="250" y="170" font-size="11.5" font-weight="600" fill="var(--fig-ink)">⑤ 快速弹性与冷启动</text>
  <text x="250" y="185" font-size="11" fill="var(--fig-muted)">砍冷启动 · 并发扩容 · 缩容到零</text>

  <!-- 连接箭头 -->
  <line x1="428" y1="141" x2="446" y2="141" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#idx-arr-a)"/>

  <!-- 中段右：多云跨区容灾 -->
  <rect x="450" y="80" width="170" height="122" rx="8" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="462" y="100" font-size="11.5" font-weight="600" fill="var(--fig-good)">⑦ 多云与跨区推理</text>
  <text x="462" y="116" font-size="11" fill="var(--fig-muted)">Multi-Cloud &amp; Region</text>
  <rect x="462" y="126" width="146" height="26" rx="5" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="535" y="143" text-anchor="middle" font-size="11" fill="var(--fig-ink)">破单区缺卡 · 全球低延迟</text>
  <rect x="462" y="160" width="146" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="535" y="178" text-anchor="middle" font-size="11" fill="var(--fig-ink)">合规数据驻留 · 跨云套利</text>

  <!-- 向下连线到三大运营底座 -->
  <line x1="113" y1="202" x2="113" y2="220" stroke="var(--fig-muted)" stroke-width="1.2" marker-end="url(#idx-arr)"/>
  <line x1="328" y1="202" x2="328" y2="220" stroke="var(--fig-muted)" stroke-width="1.2" marker-end="url(#idx-arr)"/>
  <line x1="535" y1="202" x2="535" y2="220" stroke="var(--fig-muted)" stroke-width="1.2" marker-end="url(#idx-arr)"/>

  <!-- 底栏：三大横切运营底座 -->
  <rect x="20" y="224" width="190" height="74" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="32" y="244" font-size="11.5" font-weight="600" fill="var(--fig-warn)">② TCO 与成本核算</text>
  <text x="32" y="261" font-size="11" fill="var(--fig-ink)">卡时价只是冰山一角</text>
  <text x="32" y="278" font-size="11" fill="var(--fig-muted)">峰谷闲置 · 工程维护 · 人才账</text>

  <rect x="225" y="224" width="190" height="74" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="237" y="244" font-size="11.5" font-weight="600" fill="var(--fig-good)">④ 全栈可观测性</text>
  <text x="237" y="261" font-size="11" fill="var(--fig-ink)">5 层监控 × 4 类遥测信号</text>
  <text x="237" y="278" font-size="11" fill="var(--fig-muted)">TTFT/ITL · KV 抢占 · DCGM</text>

  <rect x="430" y="224" width="190" height="74" rx="8" fill="var(--fig-surface)" stroke="var(--fig-b)" stroke-width="1.3"/>
  <text x="442" y="244" font-size="11.5" font-weight="600" fill="var(--fig-b)">⑧ InferenceOps 治理</text>
  <text x="442" y="261" font-size="11" fill="var(--fig-ink)">把救火变成标准化流水线</text>
  <text x="442" y="278" font-size="11" fill="var(--fig-muted)">CI/CD · 金丝雀回滚 · 权限审计</text>
</svg>`,
    caption: "编号 ①–⑧ 与原书左侧边栏顺序一致：上面是蓝图，中间是流量与算力执行面，下面是决定长期成败的三大横切运营底座。"
  },
  sections: [
    {
      anchor: "Infrastructure and operations",
      title: "为什么「引擎调快 ≠ 生产稳得住」：8 块拼图速查与选读路径",
      badge: "整场球地图 · 8 篇核心专题一览",
      md: String.raw`原文开宗明义划出了一条极其关键的工程分界线：

- **前六章（模型准备 + 推理优化 + Kernel）**解决的是**单副本效率**——同一张 GPU 在实验室压测里能吐出多少 tok/s；
- **本章（Infrastructure and operations）**解决的是**生产系统弹性与生命周期**——流量有峰谷、机器会故障、权重上百 GB、新模型隔月发布、月底财务要对账。

这两件事一旦脱节，线上就会出现经典悖论：引擎在单卡 benchmark 上跑出 3,000 tok/s，但上线后因为冷启动要 5 分钟、负载均衡把相同前缀的请求打散、凌晨 GPU 空转 14 小时，最终用户体验更差、每百万 Token 成本反而比直接买 API 贵 3 倍。

### 本章 8 篇专题速查地图

| 序号 | 专题（点击直接伴读） | 核心解决的工程难题 | 最适合谁优先精读 |
| --- | --- | --- | --- |
| 1 | [What is LLM inference infrastructure?](/infrastructure-and-operations/what-is-llm-inference-infrastructure/) | 通用 K8s 为什么不适配 LLM；8 层推理技术栈拆解；API / 托管 / BYOC / 自建怎么选 | 准备立项或从 API 切自建的架构师 |
| 2 | [Inference cost](/infrastructure-and-operations/build-and-maintenance-cost/) | 把 GPU 时薪换算成真实每百万 Token 成本，挖出闲置、运维与人才 6 大隐性成本 | 做预算审批、对比自建与 API 盈亏线的负责人 |
| 3 | [Distributed inference](/infrastructure-and-operations/distributed-inference/) | 单卡装不下/吞吐不够时，如何跨卡、跨节点、跨地域协同扩展 | 跑 70B+ 大模型或高并发集群的系统工程师 |
| 4 | [LLM observability](/infrastructure-and-operations/comprehensive-observability/) | 建立 5 层监控 × 4 类信号，用 8 种典型告警症状反推根因 | 正在经历线上 P99 抖动或盲人摸象的 SRE |
| 5 | [LLM autoscaling and cold starts](/infrastructure-and-operations/fast-scaling/) | 拆解分钟级冷启动 4 阶段瓶颈，选对扩缩容指标（并发而非 CPU/GPU%）与策略 | 被早高峰超时或夜间 GPU 空转困扰的平台团队 |
| 6 | [Multi-model inference pipelines](/infrastructure-and-operations/multi-model-inference-pipelines/) | 把 RAG、OCR、路由、多 LLM 串成复合流水线，权衡专业化与串联延迟 | 搭建 Agent、文档处理或多模态系统的应用团队 |
| 7 | [Multi-cloud and cross-region inference](/infrastructure-and-operations/multi-cloud-and-cross-region-inference/) | 破局单区高端 GPU 缺货、满足 GDPR 数据驻留与跨云成本套利 | 面向全球用户或强合规行业的企业团队 |
| 8 | [InferenceOps and management](/infrastructure-and-operations/inferenceops-and-management/) | 建立模型 CI/CD、金丝雀灰度、自动回滚与资源治理的标准化日常运维 | 已上线多个模型、不想天天人工救火的团队 |

下面用**场景分诊台**锁定你现在最该先翻开哪 2–3 篇，不必从头线性硬啃。`,
      viz: {
        type: "decision",
        title: "选读分诊台 · 按你此刻最痛的生产问题切入",
        sub: "点击最接近你当前阶段的场景，直接给出推荐阅读顺序与避坑提醒。",
        choices: [
          {
            label: "① 正评估：继续买 API 还是自建？",
            metrics: [
              { label: "必读首篇", value: "① 基础设施 + ② 成本", tone: "accent" },
              { label: "决策核心", value: "稳态流量 × 团队人力", tone: "warn" },
              { label: "常见误判", value: "只算 GPU 时薪", tone: "bad" }
            ],
            summary: "很多团队算完「8×H100 每小时 48 美元，除以满载吞吐比 API 便宜 4 倍」就冲进自建，结果半年后才发现加上 **30% 真实利用率** 和 **2 名专职 Infra 工程师** 后反亏。先看清 8 层技术栈谁来管，再算全口径 TCO。",
            recommend: "1. 先读 **① What is LLM inference infrastructure** 看清 Build / Managed / BYOC 的责任边界；\n2. 紧接着读 **② Inference cost** 用真实峰谷比算出盈亏平衡点。",
            avoid: "不要拿单卡离线压测的峰值 tok/s 直接除以 GPU 时薪去跟 Serverless API 比价，也不要忽略 7×24 On-Call 至少需要 2–3 名懂全栈的工程师轮值。"
          },
          {
            label: "② 已上线：高峰超时、夜里账单吓人",
            metrics: [
              { label: "必读首篇", value: "⑤ 快速扩容 + ② 成本", tone: "accent" },
              { label: "核心病灶", value: "冷启动慢 + 用错指标", tone: "bad" },
              { label: "止血优先级", value: "改并发扩容 + 砍冷启动", tone: "good" }
            ],
            summary: "现象几乎都一样：配了 K8s HPA 盯 CPU 或 GPU 利用率，结果高峰来了新 Pod 卡在拉 15GB 镜像和下 140GB 权重，等 5 分钟启动完早就被用户重试打崩；为了不超时只能按峰值 24 小时常开，账单直接翻 3 倍。",
            recommend: "1. 优先精读 **⑤ LLM autoscaling and cold starts**，把扩容信号换成引擎并发数/队列深度，逐段压冷启动；\n2. 配合 **④ LLM observability** 把 KV 压力和排队时长暴露给扩缩容与路由器。",
            avoid: "不要在没优化冷启动之前贸然开启 `minReplicas: 0` 给实时聊天业务省钱，否则第一个唤醒用户会硬扛数分钟超时。"
          },
          {
            label: "③ 排障中：P99 飙升或 GPU 假忙",
            metrics: [
              { label: "必读首篇", value: "④ 全栈可观测性", tone: "accent" },
              { label: "核心盲区", value: "只看 RPS 与 nvidia-smi", tone: "bad" },
              { label: "定位武器", value: "5 层指标 × 4 类信号", tone: "good" }
            ],
            summary: "应用监控一切「绿灯」、`nvidia-smi` 显示 GPU 100%，但用户体感卡顿、吞吐腰斩——这是 LLM 推理最经典的静默劣化：可能是长输入打断 Decode、KV Cache 满载触发持续抢占（Preemption），或动态前缀把 Prefix Cache 命中率打归零。",
            recommend: "1. 直接打开 **④ LLM observability** 的 8 大故障症状速查表，按 TTFT / ITL / Preemptions / SM Activity 分层锁定病灶；\n2. 若涉及跨卡通信瓶颈，再联动读 **③ Distributed inference**。",
            avoid: "不要把 `utilization.gpu = 100%` 当成「算力已打满」，也不要只部署 Langfuse 这类应用层 Tracing 就以为覆盖了引擎和硬件故障。"
          },
          {
            label: "④ 规模化：多模型、多区容灾与频繁发布",
            metrics: [
              { label: "必读首篇", value: "③ 分布式 + ⑦ 多云 + ⑧ Ops", tone: "accent" },
              { label: "核心挑战", value: "单区缺卡 + 串联尾延迟", tone: "warn" },
              { label: "治理目标", value: "标准化发布 + 跨区容灾", tone: "good" }
            ],
            summary: "当业务从单个聊天接口演进为 RAG + 护栏 + 多模型 Agent，且覆盖欧美亚用户并受 GDPR 约束时，瓶颈不再是某台机器，而是跨云 GPU 供给、多阶段端到端尾延迟与高频权重发布带来的变更风险。",
            recommend: "1. 用 **⑥ Multi-model inference pipelines** 梳理串联/扇出拓扑与延迟预算；\n2. 用 **⑦ Multi-cloud & cross-region** 解锁多区供给与合规驻留；\n3. 用 **⑧ InferenceOps** 建立自动化 CI/CD、金丝雀发布与回滚闭环。",
            avoid: "不要靠人工 SSH 改配置、手动拉权重来维护多区域多模型集群——一旦模型版本和 CUDA 驱动漂移，故障恢复时间会呈指数级恶化。"
          }
        ],
        caption: "8 篇文章彼此高度互链：建议先用上面的分诊路径解决当下最急的 1 个问题，再顺着互链补齐其余拼图。"
      },
      readTip: "左侧原文只有两段引导语和自动生成的 8 张导航卡片，精读价值在于把「模型与优化（Performance）」和「基础设施与运维（Scale & Reliability）」的边界刻在脑子里，然后直接点左侧卡片进入对应专题。",
      pitfall: "很多算法出身的同学会把全部精力花在把单卡吞吐多榨出 15%，却对 3 倍峰谷闲置、5 分钟冷启动和毫无前缀亲和的轮询路由视而不见——在生产环境里，基础设施层的一个错配往往能把引擎层辛辛苦苦省下的 2 倍加速全部吃干抹净。"
    }
  ],
  checks: [
    {
      q: "为什么原书开篇说「好模型 + 强推理优化」还不足以支撑生产系统？基础设施与运维到底补上了哪两个维度？",
      a: String.raw`模型与推理优化决定单副本在理想负载下的**质量与速度上限**；而基础设施与运维补上的是 **Scale（如何随波峰波谷弹性扩展、跨机跨区不断供）** 与 **Reliability & Economics（如何在 7×24 故障、高频模型更新与真实峰谷比下守住 SLO 和预算）**。`
    },
    {
      q: "如果你现在只有一个单卡 vLLM Demo，准备承接面向外部用户的真实并发，按最容易先踩雷的顺序，本章 8 篇里最先该补哪 3 块？",
      a: String.raw`优先顺序通常是：**① 架构与选型（先判断要不要自建，别过早造轮子）→ ② TCO 成本核算（算清真实利用率与人力账）→ ④ 可观测性 + ⑤ 弹性扩容（上线前至少要看得见 TTFT/KV/队列，并解决冷启动与并发扩容）**。多云与复杂多模型流水线则随业务规模再逐步引入。`
    }
  ]
});
