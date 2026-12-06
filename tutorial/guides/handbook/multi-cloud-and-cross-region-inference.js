window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/multi-cloud-and-cross-region-inference.md", {
  title: "多云与跨区域推理部署：全球路由、容灾与成本博弈",
  enTitle: "Multi-cloud and cross-region inference",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 12,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 场景决策矩阵",
  modelWhy: "多云与跨区部署不是「越复杂越高级」，而是一场在 GPU 供货、跨洲延迟、区域宕机、合规红线与出网账单之间的多目标博弈。用 Whole Game 先亮出真实故障与全球流量大局，再配 Diátaxis 场景决策台，能帮你第一时间判断自己到底该选单云跨区、多云双活还是原地不动。",
  tldr: String.raw`多云（同时跑在多个云商）与跨区（同云跨地理区域复制同一服务）核心解决的是 **GPU 缺货、大区宕机、全球 RTT、数据驻留合规与厂商锁定**五重风险；但落地成败取决于三道硬纪律：**合规规则先于延迟/成本路由、RAG/向量库必须与推理同区驻留防出网费爆炸、跨区 KV 亲和路由可同时降延迟与成本**。`,
  crux: String.raw`2025 年 10 月 19–20 日，AWS <code>us-east-1</code> 中断约 **14.5 小时**：单区推理集群不只变慢，而是**新 GPU 起不来、自动扩缩容卡死、全区请求全灭**。面对单云缺卡、跨洲延迟、GDPR 红线与区域中断四重夹击，你的全局拓扑该怎么画才既抗打又不把账单炸穿？`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务系统" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 与前缀复用" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 延迟指标与 SLO" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 云上 GPU 环境选型" }
  ],
  glossary: [
    { en: "Multi-cloud inference", zh: "多云推理", hint: "同时在两家及以上云商（如 AWS+GCP+Azure）运行推理，而非一次性迁移" },
    { en: "Cross-region inference", zh: "跨区域推理", hint: "在同一个云商的多个地理区域复制同一模型应用，就近服务并互为容灾" },
    { en: "Hybrid cloud inference", zh: "混合云推理", hint: "私有数据中心（On-Prem）承接敏感/稳态流量，峰值再向公有云弹性溢出" },
    { en: "Data residency", zh: "数据驻留合规", hint: "法律（如欧盟 GDPR）强制要求个人/敏感数据必须在特定地理边界内处理与存储" },
    { en: "Egress cost", zh: "出网流量费", hint: "云商对离开本区域或跨云传输的数据收的过路费——模型权重、日志和跨区 RAG 最烧钱" },
    { en: "BYOC (Bring Your Own Cloud)", zh: "自带云托管", hint: "推理平台的控制面把模型直接部署在你自己的多云账号里，兼顾数据主权与免运维" },
    { en: "KV cache-aware routing", zh: "KV 缓存感知路由", hint: "跨区/跨副本优先把请求打到已持有相同前缀 KV 的节点，兼顾负载均衡" }
  ],
  heroViz: {
    type: "decision",
    title: "多云 / 跨区部署策略决策台：按核心痛点对号入座",
    sub: "点击你当前最紧迫的线上压力，查看推荐拓扑、路由策略与「什么时候别这么做」的红线。",
    choices: [
      {
        label: "① 解决 GPU 供货瓶颈",
        metrics: [
          { label: "推荐拓扑", value: "多云 + 跨区溢出", tone: "accent" },
          { label: "核心路由", value: "Capacity + Cost 感知", tone: "good" },
          { label: "模型同步难度", value: "高（跨云权重分发）", tone: "warn" },
          { label: "出网费风险", value: "中-高（慎防跨云 RAG）", tone: "warn" }
        ],
        bars: [
          { label: "稀缺 GPU 获取率", pct: 92, text: "多云池互补", tone: "good" },
          { label: "运维与编排负担", pct: 82, text: "需跨云统一抽象", tone: "bad" },
          { label: "单 Token 议价空间", pct: 85, text: "可跨区套利", tone: "good" }
        ],
        summary: String.raw`当业务依赖 B200、MI355X 等稀缺旗舰卡，或产品发布引发分钟级流量暴涨时，单云单区很容易「有钱也开不出卡」。用**多云并行 + 容量感知路由**把主云打满后的溢出流量导到第二云商/NeoCloud，同时顺手压低采购溢价。`,
        recommend: String.raw`- 在 2 家云商预备相同容器镜像与权重缓存，主池吃紧时按队列深度自动溢出。
- 对延迟不敏感的离线/批处理任务叠加 **Cost-aware** 路由，专挑低价区域与 Spot 算力。`,
        avoid: String.raw`- 千万别把向量数据库只放在云 A 却把推理溢出到云 B：跨云传输 RAG 文档块不仅拉高延迟，还会产生高额 **Egress 出网费**。
- 若你的模型在单云常规卡（如 L40S/A100）上货源充足，不要盲目跨云自找麻烦。`
      },
      {
        label: "② 全球低延迟就近接入",
        metrics: [
          { label: "推荐拓扑", value: "同云三区 Active-Active", tone: "good" },
          { label: "核心路由", value: "Latency + KV 亲和", tone: "accent" },
          { label: "跨洲 RTT 削减", value: "180 ms → 25 ms", tone: "good" },
          { label: "运维复杂度", value: "中（同云 API 统一）", tone: "good" }
        ],
        bars: [
          { label: "全球交互 TTFT 体验", pct: 94, text: "就近毫秒接入", tone: "good" },
          { label: "运维与编排负担", pct: 48, text: "同云工具链复用", tone: "accent" },
          { label: "闲置冗余成本", pct: 55, text: "需维护多区热副本", tone: "warn" }
        ],
        summary: String.raw`面向北美、欧洲、亚太全球交互式用户的对话/编程助手，没必要先折腾多云——**同云跨区**（如 <code>us-east-1</code>、<code>eu-west-1</code>、<code>ap-southeast-1</code>）即可直接砍掉跨洋往返延迟，再用 **KV Cache-aware** 路由保住多轮对话的前缀命中率。`,
        recommend: String.raw`- 先做**同云多区**，复用同一套 IAM、VPC 镜像仓库与监控栈，大幅压缩运维成本。
- 多轮 Agent 场景引入跨区/区内 KV 亲和路由（参考 SkyWalker 论文思路），兼顾低延迟与缓存命中。`,
        avoid: String.raw`- 若单个大区日均 QPS 连一张卡都喂不饱，在 3 个区各常驻一套 8×H100 会让空闲显存吞噬全部利润。
- 不要在路由层只看 DNS 地理位置而不探活：节点过载排队 2 秒比绕道多走 80 ms RTT 惨得多。`
      },
      {
        label: "③ 区域高可用容灾",
        metrics: [
          { label: "推荐拓扑", value: "双区/双云热备或双活", tone: "good" },
          { label: "核心路由", value: "健康探针 + 自动故障转移", tone: "good" },
          { label: "抗大区中断能力", value: "可扛 14.5h 级故障", tone: "good" },
          { label: "故障期余量成本", value: "需保留热容量缓冲", tone: "warn" }
        ],
        bars: [
          { label: "核心业务 SLA 保障", pct: 96, text: "消除大区 SPOF", tone: "good" },
          { label: "故障切换速度", pct: 88, text: "秒级~分钟级切流", tone: "good" },
          { label: "冗余算力成本", pct: 64, text: "需留热备/弹性配额", tone: "warn" }
        ],
        summary: String.raw`以 2025 年 AWS <code>us-east-1</code> 中断 14.5 小时为镜：一旦主区控制面宕机，**现场临时扩新机器是绝对行不通的**。真正的容灾要求第二区域（或第二云）平时就在跑活流量，且提前拿好 GPU 配额，故障时全局路由器秒级切流。`,
        recommend: String.raw`- 采用 **Active-Active（双活）** 而非冷备：平时两区都接真实流量，才能保证备区配置没漂移、权重已预热。
- 提前规划容灾期降级策略（如备区承压时优先保核心 SLA 租户或自动切轻量化模型）。`,
        avoid: String.raw`- 不要相信「出事再靠 Terraform 去另一个区临时起 GPU 节点」——区域大故障时邻区 GPU 配额往往几分钟内被全网抢空。
- 切换路径也要演练，未演练过的 Failover 等于没有 Failover。`
      },
      {
        label: "④ 金融政务数据合规",
        metrics: [
          { label: "推荐拓扑", value: "合规硬围栏 + BYOC/混合云", tone: "accent" },
          { label: "核心路由", value: "Geo 围栏优先（硬约束）", tone: "good" },
          { label: "跨区故障溢出", value: "仅限同合规域内区", tone: "warn" },
          { label: "数据出境风险", value: "零容忍（强制拦截）", tone: "good" }
        ],
        bars: [
          { label: "法规审计合规度", pct: 98, text: "本地驻留闭环", tone: "good" },
          { label: "算力跨区弹性", pct: 40, text: "不可跨法域借卡", tone: "warn" },
          { label: "运维治理门槛", pct: 74, text: "需权限+日志审计", tone: "warn" }
        ],
        summary: String.raw`当 AI Agent 或 RAG 需要读取欧盟用户 PII、银行流水或病历时，**法规是不可妥协的一票否决项**。路由策略必须把地域合规锁死在最前面：哪怕美东 GPU 全在空转，欧盟用户的 Prompt 也绝对不能越界。`,
        recommend: String.raw`- 在全球路由最前端写死 **Geo-based 合规围栏**：欧盟请求只能落欧盟区（如 <code>eu-west-1</code> / <code>eu-central-1</code>），RAG 向量库与日志审计同域落盘。
- 对第三方托管有顾虑时，优先采用 **BYOC**（平台跑在自家云账号内）或 **Hybrid Cloud**（核心敏感放本地机房）。`,
        avoid: String.raw`- 绝不能把「自动故障转移」默认配置为跨大洲兜底（例如 EU 故障自动切到 US），那会直接构成合规事故！
- 别忘了排查观测日志与 Tracing 上报链路，防止 Prompt 经由跨区监控后台悄悄出境。`
      }
    ],
    caption: "Diátaxis 决策铁律：先明确你在解决这 4 个问题里的哪一个，再决定要不要背上多云的运维与出网账单。"
  },
  sections: [
    {
      anchor: "Multi-cloud inference",
      title: "先把三种拓扑切干净：多云 ≠ 迁移，跨区 ≠ 异构拆模型",
      badge: "全局定界 · 避免术语混用",
      md: String.raw`原文开篇用极简笔墨划清了三种极易混淆的部署形态，动手画架构图前先对齐词汇：

- **多云推理（Multi-cloud）**：不是「从 AWS 搬家到 GCP」，而是**同一时刻在多家云商并行对外服务**（例如 AWS 接主力流量、GCP 接另一批用户、Azure 作兜底），核心价值是**分散 GPU 供货与厂商绑定风险**。
- **跨区域推理（Cross-region）**：在**同一云商的多个地理区域**部署**同一套模型应用**的完整副本（如 <code>us-east-1</code> / <code>eu-west-1</code> / <code>ap-southeast-1</code>），核心价值是**就近降 RTT + 单区宕机切换**。
- **混合云推理（Hybrid cloud）**：把企业私有数据中心（On-Prem）和公有云连在一起——稳态或强合规流量留本地，突发尖峰再溢出到公有云。`,
      readTip: "留意原文里刻意加的澄清：Cross-region 不是「每个区跑不同模型」，而是「同一应用在多地复制」；Multi-cloud 强调的是「simultaneously（同时运营）」。",
      pitfall: "很多团队为了「听起来高大上」跳过同云跨区直接上多云，结果第一天就撞上两套云 IAM、镜像仓库、GPU 驱动和网络互通的泥潭——如果痛点只是全球延迟或单区容灾，同云跨区的投入产出比远高于多云。"
    },
    {
      anchor: "Cross-region inference",
      title: "整场球全景图：正常就近路由 + 单区中断秒级切流",
      badge: "整场球架构 · 路由与容灾闭环",
      md: String.raw`把多云和跨区拼到一张生产拓扑图里，你会发现决定系统生死的不是单台 GPU 跑多快，而是最前面那层**全球路由平面（Global Router）**与各区内部**数据同址部署**的配合：

1. **常态路径**：北美打美东、欧洲打欧洲（带 GDPR 硬锁）、亚太打新加坡，客户端到首字节的网络 RTT 被压到几十毫秒。
2. **故障路径（对应原文 Figure 1）**：当 <code>ap-southeast-1</code> 出现区域宕机或 GPU 售罄时，健康检查触发摘流，亚太流量经全球路由器自动切往 <code>eu-west-1</code>——虽然会多付出跨洲网络 RTT（约 $+120\text{–}160\text{ ms}$），但服务可用性得以保住。
3. **关键配套**：每个推理区域旁边必须配套**本区模型权重缓存 + 本区 RAG 向量库**，绝不跨区回源拉检索文档。`,
      viz: {
        type: "svg",
        title: "全球流量路由 + 跨云/跨区 Active-Active 故障切换拓扑图",
        sub: "实线为正常就近路径，虚线为 ap-southeast-1 中断时自动重定向至 eu-west-1 的容灾路径。",
        svg: `<svg viewBox="0 0 640 302" role="img" aria-label="全球多云与跨区域推理路由及 Active-Active 故障切换拓扑图">
          <defs>
            <marker id="mc-arr-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
            <marker id="mc-arr-good" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
            </marker>
            <marker id="mc-arr-fail" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
            </marker>
          </defs>
          <rect x="28" y="18" width="150" height="42" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
          <text x="103" y="37" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">北美用户</text>
          <text x="103" y="52" text-anchor="middle" font-size="11" fill="var(--fig-muted)">低延迟交互</text>
          <rect x="245" y="18" width="150" height="42" rx="8" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.4"/>
          <text x="320" y="37" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">欧洲用户 (GDPR)</text>
          <text x="320" y="52" text-anchor="middle" font-size="11" fill="var(--fig-muted)">严禁数据出欧</text>
          <rect x="462" y="18" width="150" height="42" rx="8" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.4"/>
          <text x="537" y="37" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">亚太用户</text>
          <text x="537" y="52" text-anchor="middle" font-size="11" fill="var(--fig-muted)">本区突发中断</text>
          <line x1="103" y1="62" x2="170" y2="86" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mc-arr-ok)"/>
          <line x1="320" y1="62" x2="320" y2="86" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#mc-arr-good)"/>
          <line x1="537" y1="62" x2="470" y2="86" stroke="var(--fig-bad)" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#mc-arr-fail)"/>
          <rect x="52" y="90" width="536" height="48" rx="10" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="2"/>
          <text x="320" y="111" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">全球智能路由平面（Global Router / LB）</text>
          <text x="320" y="128" text-anchor="middle" font-size="11" fill="var(--fig-muted)">① 合规围栏硬过滤 → ② 区域健康与容量探活 → ③ 延迟 / 成本 / KV 前缀亲和打分</text>
          <line x1="150" y1="140" x2="112" y2="174" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#mc-arr-ok)"/>
          <line x1="320" y1="140" x2="320" y2="174" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#mc-arr-good)"/>
          <path d="M 468 140 C 468 158, 388 152, 368 174" fill="none" stroke="var(--fig-bad)" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#mc-arr-fail)"/>
          <text x="454" y="164" font-size="11" font-weight="600" fill="var(--fig-bad)">故障切换重定向</text>
          <rect x="20" y="180" width="186" height="104" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.8"/>
          <text x="113" y="202" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">AWS us-east-1 · Active</text>
          <text x="113" y="222" text-anchor="middle" font-size="11" fill="var(--fig-ink)">LLM 推理集群 + 热权重</text>
          <rect x="34" y="234" width="158" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="113" y="256" text-anchor="middle" font-size="11" fill="var(--fig-muted)">同区 VectorDB / RAG</text>
          <rect x="227" y="180" width="186" height="104" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>
          <text x="320" y="202" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">GCP eu-west-1 · Active</text>
          <text x="320" y="222" text-anchor="middle" font-size="11" fill="var(--fig-ink)">EU 驻留 + 承接亚太溢出</text>
          <rect x="241" y="234" width="158" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="320" y="256" text-anchor="middle" font-size="11" fill="var(--fig-muted)">同区 VectorDB + 审计日志</text>
          <rect x="434" y="180" width="186" height="104" rx="10" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.8" stroke-dasharray="6 4"/>
          <text x="527" y="202" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">AWS ap-southeast-1</text>
          <text x="527" y="224" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">区域中断 / GPU 耗尽</text>
          <text x="527" y="246" text-anchor="middle" font-size="11" fill="var(--fig-muted)">探针自动摘除，恢复后</text>
          <text x="527" y="264" text-anchor="middle" font-size="11" fill="var(--fig-muted)">灰度切回本区低延迟</text>
        </svg>`,
        caption: "架构核心原则：推理节点走到哪，RAG 检索数据与模型镜像缓存就跟着复制到哪，只让轻量的文本 Prompt/Response 跨区容灾。"
      },
      readTip: "对照左侧 Figure 1 的图注，把目光放在「正常路由」和「故障重定向」两条路径上——实际工程里，如果跨云容灾（例如 AWS 到 GCP），还要额外验证两边容器运行时、量化权重精度和 API 契约完全一致。",
      pitfall: "跨洲 Failover 期间，目标区（如 eu-west-1）的流量可能瞬间翻倍；若平时把每个区都打到 85% 利用率且没留弹性余量，切流会引发「多米诺雪崩」，把健康区一并拖垮。"
    },
    {
      anchor: "Why multi-cloud and cross-region inference matters",
      title: "剥开单云单区的五层真实病灶",
      badge: "洋葱逐层拆解 · 五大刚需驱动",
      md: String.raw`原文非常接地气地拆了 5 个让企业被迫走向多云/跨区的现实痛点，每一个都有硬账可算：

1. **流量突变 + 旗舰 GPU 缺货（Unpredictable demand）**：推理不像训练能提前排期，爆款功能几分钟就能把集群打满；而 DeepSeek-V4、GLM-5.3 这类前沿开源模型吃的是 **NVIDIA B200、AMD MI355X** 等极度稀缺卡，多云/跨区本质上是**扩大找卡的池子**。
2. **合规与数据驻留（Compliance & data residency）**：Agent 与 RAG 频繁触碰客户记录；欧盟 GDPR 等法规要求个人数据不出境，迫使全球应用在多地跑「只服务当地用户」的独立副本。
3. **跨云/跨区 GPU 价差套利（GPU pricing）**：同一款 GPU 在不同云商、不同大区甚至不同 AZ 之间价格差异显著且随供需波动。前沿模型常年推理账单动辄数百万美元，哪怕靠跨区路由省下 20%，也是一笔巨款。
4. **区域级大故障（Regional outages）**：原文直接举了 **2025 年 10 月 19–20 日 AWS <code>us-east-1</code> 约 14.5 小时中断**的实锤案例——单区部署在事故中连扩容自救都做不到，只有已在第二区/第二云热运行的副本能接住流量。
5. **反厂商锁定（Vendor lock-in）**：一旦全栈绑死单家云商的专有 API 和 GPU SKU，面对突然涨价、停售某款卡或服务中断时毫无议价权。`,
      readTip: "精读「Unpredictable demand」和「Regional outages」两小节——前者讲清了 LLM 推理为什么比传统 CPU 微服务更吃多云（稀缺 GPU 约束），后者给出了最硬核的容灾说服论据。",
      pitfall: "别把「多云议价」当成小团队的优先事项：月 GPU 账单不到几万美元时，多云引入的工程师维护时间成本往往远超你能省下来的机时差价。"
    },
    {
      anchor: "Should you adopt a multi-cloud or cross-region inference strategy?",
      title: "决策闸门：多云/跨区到底什么时候划算？",
      badge: "成本-收益闸门 · 什么时候别碰",
      md: String.raw`原文专门立了一节泼冷水：**并非每个团队都需要多云或跨区。**工程上可以用一道清晰的盈亏不等式来做上线前闸门：

$$\Delta \text{GPU 采购套利} + \text{停机/合规避险价值} \;>\; \text{多区冗余闲置成本} + \text{跨区出网费} + \text{多云运维人力}$$

对照原文 5 条触发条件，**至少命中一条硬刚需**再启动，否则优先守住单云单区把微观优化（量化、连续批处理、KV 复用）吃干榨净：
- 业务强依赖紧缺旗舰 GPU，单云拿不到足够配额；
- 存在不可妥协的 GDPR / 本地数据驻留法律红线；
- 规模已足够大，需要用多云对抗厂商锁定与涨价；
- 业务 SLA 要求扛住区域级中断（不能接受十几个小时全灭）；
- 持续高消耗场景，跨区/跨云价差能覆盖冗余和工程开销。`,
      readTip: "这一节非常短，却是给老板或架构评审会写「Why now / Why not yet」文档的现成框架。",
      pitfall: "最隐蔽的账单刺客是「冗余闲置成本（idle capacity）」：在 3 个区各保底 1 组 8×H100 热备，哪怕低峰全空转也要交 24 张卡的租金。"
    },
    {
      anchor: "Build vs. Buy",
      title: "落地路线权衡：DIY 拼装 vs 第三方平台 vs BYOC",
      badge: "操作指南 · 三条实现路径对比",
      md: String.raw`决定要做多云/跨区后，下一步是「自己搭还是买现成」。原文把两条主路和一条折中路（BYOC）拆得很透：

| 落地方式 | 核心组件/机制 | 你拿到的好处 | 必须提前审视的坑 |
|---|---|---|---|
| **DIY 自建** | vLLM + K8s + Terraform + 全局 LB | 最大可控度与深度定制自由 | ① 跨区模型权重一致分发；② 实时容量感知路由；③ 跨云统一观测；④ 持续容灾/网络运维重担 |
| **第三方托管平台** | 开箱即用全球 LB、自动权重复制、分区域指标、内置 Failover | 上线快、极大减少运维负担 | ① 跨区 Token 定价是否一致与流量费；② 重路由附加延迟；③ 可选云商/区域是否受限；④ Failover 附加费 |
| **BYOC（折中）** | 托管控制面直接部署在你自己的多云账号里 | 兼顾**免自建编排**与**数据/账号主权**、可直接用自家云折扣 | 仍需管理底层云账号配额与网络边界权限 |`,
      readTip: "如果你准备采购第三方推理平台，直接把左侧「Third-party inference platforms」下面那 4 条评估清单（定价与流量费、额外延迟、云区自由度、容灾加价）做成 RFP 问卷发给供应商。",
      pitfall: "DIY 团队最容易低估的是模型权重分发：一个 FP16 70B 镜像上百 GB，如果每次扩缩容都要跨区拉权重，冷启动时间能直接飙到十几分钟，容灾根本来不及救火。"
    },
    {
      anchor: "FAQs",
      title: "路由策略全景与两道必避的账单/合规暗礁",
      badge: "实战手册 · 五大路由 + SkyWalker 实证",
      md: String.raw`原文 FAQ 才是全篇含金量最高的实战干货，浓缩了 **5 种全球路由策略**和 **2 条不可违背的铁律**：

1. **五种路由策略如何组合**：
   - **Geo-based（地理规则）**：锁死合规域与可预测落点；
   - **Latency-based（实测延迟）**：全球交互式应用的常态主力；
   - **Capacity-aware（空闲容量/最短队列）**：抗尖峰流量与紧缺 GPU 溢出；
   - **Cost-aware（满足 SLO 前提下最便宜区）**：批处理与非实时任务省钱利器；
   - **KV cache-aware（前缀缓存亲和）**：长前缀、多轮对话与 Agent 的隐藏大杀器！原文引用跨区缓存感知负载均衡论文 **SkyWalker** 的实测数据：相比传统负载均衡，**吞吐提升 $1.12\text{–}2.06\times$、延迟降低 $1.74\text{–}6.30\times$、服务成本下降 $25\%$**。

2. **铁律一（合规优先级最高）**：路由引擎必须先跑 **Geo 合规硬过滤**，再做延迟/成本/容量优化——欧盟请求绝不可借用美东空闲卡。
3. **铁律二（盯死出网流量大头）**：纯文本 Prompt/Response 体积很小，真正把 Egress 账单刷爆的是**跨区同步模型权重、集中回传海量日志/Trace、以及跨区查 RAG 向量库**。解法很直接：**检索数据与向量库必须和推理模型部署在同一区域**。`,
      viz: {
        type: "svg",
        title: "全球路由决策流水线：为什么合规必须卡在最前面",
        sub: "组合多种路由策略时，硬约束（合规、健康）必须前置为过滤器，软目标（KV 命中、延迟、成本）后置打分。",
        svg: `<svg viewBox="0 0 640 192" role="img" aria-label="全球 LLM 路由决策优先级流水线：先合规过滤，再健康容量过滤，最后按 KV 亲和、延迟与成本打分">
          <defs>
            <marker id="mc-g-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
          </defs>
          <rect x="20" y="42" width="118" height="96" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>
          <text x="79" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Step 1 · 硬约束</text>
          <text x="79" y="88" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Geo 合规围栏</text>
          <text x="79" y="110" text-anchor="middle" font-size="11" fill="var(--fig-muted)">剔除越界区域</text>
          <text x="79" y="126" text-anchor="middle" font-size="11" fill="var(--fig-good)">绝不妥协</text>
          <line x1="140" y1="90" x2="168" y2="90" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#mc-g-arr)"/>
          <rect x="174" y="42" width="128" height="96" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.8"/>
          <text x="238" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Step 2 · 活体过滤</text>
          <text x="238" y="88" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">健康 + 容量探针</text>
          <text x="238" y="110" text-anchor="middle" font-size="11" fill="var(--fig-muted)">剔除宕机/队列爆</text>
          <text x="238" y="126" text-anchor="middle" font-size="11" fill="var(--fig-warn)">防雪崩打穿</text>
          <line x1="304" y1="90" x2="332" y2="90" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#mc-g-arr)"/>
          <rect x="338" y="42" width="152" height="96" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.8"/>
          <text x="414" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Step 3 · 联合打分</text>
          <text x="414" y="88" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">KV 亲和 + RTT + 价格</text>
          <text x="414" y="110" text-anchor="middle" font-size="11" fill="var(--fig-muted)">交互重延迟与 KV</text>
          <text x="414" y="126" text-anchor="middle" font-size="11" fill="var(--fig-muted)">批处理重单价套利</text>
          <line x1="492" y1="90" x2="520" y2="90" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#mc-g-arr)"/>
          <rect x="526" y="42" width="94" height="96" rx="8" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.8"/>
          <text x="573" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">最优落点</text>
          <text x="573" y="98" text-anchor="middle" font-size="11" fill="var(--fig-ink)">区域 + 副本</text>
          <text x="573" y="118" text-anchor="middle" font-size="11" fill="var(--fig-muted)">同区读 RAG</text>
          <text x="320" y="168" text-anchor="middle" font-size="11" fill="var(--fig-muted)">提示：KV 缓存感知在跨区场景同样有效（SkyWalker 实测省 25% 成本、降延迟 1.74–6.30×）</text>
        </svg>`,
        caption: "把路由逻辑做成可组合的过滤 + 打分流水线，比写死一堆 if-else 更容易在多云和合规扩张时维护。"
      },
      readTip: "重点看原文 FAQ 里的 5 行路由对照表以及末尾的 SkyWalker 论文数据——那是把「微观 KV 缓存」提升到「宏观跨区路由」的关键桥梁。",
      pitfall: "切忌把多云日志/Trace/Prompt 全量明文回传到某一个中心区域的观测库：一来产生持续出网费，二来可能无意中违反数据驻留法规。正确做法是区域内本地落盘与脱敏聚合。"
    }
  ],
  checks: [
    {
      q: "欧盟区的 GPU 集群突然打满排队，而此时美东区有大量空闲 H100。按照本文合规原则，全球路由器能把欧盟用户的请求临时溢出到美东吗？为什么？",
      a: String.raw`如果请求包含受 GDPR 约束的个人/敏感数据，**绝对不能**。原文明确指出：合规/数据驻留规则（Geo-based）必须先于延迟、容量或成本优化执行；跨区溢出只能在**同一合规法域内**的其他可用区/欧洲区域之间进行。`
    },
    {
      q: "文本 Prompt 和生成的回复不过几 KB，为什么很多团队上了多云推理后，云账单里的出网流量费（Egress）还是高得吓人？",
      a: String.raw`因为真正吃出网流量的不是那几 KB 对话文本，而是三大隐形巨兽：① **上百 GB 的模型权重跨区/跨云复制分发**；② **海量推理日志与链路 Trace 跨区汇聚**；③ **RAG 场景跨区访问中心向量数据库拉取文档块**。必须把权重镜像缓存在各区本地，并让向量库与推理集群同区部署。`
    },
    {
      q: "如果团队目前既没有 GDPR 跨洲合规要求，使用的 GPU 也不紧缺，只是想让北美和亚太用户延迟更低、且能扛住单区故障，应该先做多云还是先做同云跨区？",
      a: String.raw`优先做**同云跨区（Cross-region）**。它能直接解决全球就近低延迟与区域容灾两大目标，同时复用同一套云商 IAM、镜像仓库、网络与监控工具链，省掉多云带来的跨生态运维与出网复杂度；等后续遇到单云 GPU 断货或需要采购议价时，再扩展到多云。`
    }
  ]
});
