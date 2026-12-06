window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/bring-your-own-cloud.md", {
  title: "BYOC 自带云部署：控制面与数据面分离的企业级中间解",
  enTitle: "Bring Your Own Cloud (BYOC)",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 10,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "BYOC 是企业级 AI 架构里最常被误解的中间形态。用 Diátaxis 三方架构决策台搭配一张清晰的控制面/数据面安全边界图，能让你 3 分钟讲明白它怎么同时解决「合规过审」与「运维提效」。",
  tldr: String.raw`一句话看懂三种形态：**SaaS** 是厂商全包；**On-prem** 是你全包；**BYOC** 则是 **「厂商管控制面编排，你的云 VPC 留住数据面与 GPU」**——既不让敏感数据出域，又能直接花自己的云信用额度与折扣，还省掉从零手搓分布式推理平台的半年工期。`,
  crux: String.raw`成长期企业普遍陷入一个两难死局：用 **SaaS 托管推理**，安全部一票否决（数据出了 VPC、合规审不过、云账单不透明）；转向 **纯自研/本地机房**，团队又没精力追赶每周迭代的推理引擎、扩缩容和监控栈。**BYOC 正是把「编排复杂度」与「数据/算力主权」沿安全边界精准劈开的架构解法。**`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 生产推理基础设施与扩缩容" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 云账号选卡与部署实操" }
  ],
  glossary: [
    { en: "BYOC (Bring Your Own Cloud)", zh: "自带云部署模式", hint: "将厂商推理平台的数据面直接部署在你自己的 AWS/GCP/Azure 云账号内" },
    { en: "Control Plane", zh: "控制面", hint: "负责部署编排、扩缩容策略、调度与版本更新的大脑层，不接触业务明文数据" },
    { en: "Data Plane", zh: "数据面", hint: "真正运行 GPU、模型权重、Prompt 请求与业务响应的执行层，完全留在客户 VPC" },
    { en: "VPC (Virtual Private Cloud)", zh: "虚拟私有云", hint: "公有云中逻辑隔离的私有网络边界，BYOC 确保数据全程不离开此边界" },
    { en: "IAM Scoped Role", zh: "最小权限 IAM 角色", hint: "通过跨账号精细授权，让控制面只能启停算力而无法读取或外泄业务数据" },
    { en: "Egress Fees", zh: "云出网流量费", hint: "数据跨云或流出公网产生的高额传输费；BYOC 让推理紧贴数据同 VPC 运行从而免除" }
  ],
  heroViz: {
    type: "decision",
    title: "SaaS vs BYOC vs On-prem 部署架构分诊台",
    sub: "按你所在的企业约束点击对应场景，直接给出最优架构落点、核心红利与反模式警示。",
    choices: [
      {
        label: "初创 / 敏捷 MVP（无敏感数据）",
        metrics: [
          { label: "首选架构", value: "SaaS 托管推理", tone: "good" },
          { label: "上线速度", value: "分钟级", tone: "good" },
          { label: "运维负担", value: "几乎为零", tone: "good" }
        ],
        summary: String.raw`业务还在找产品市场契合点（PMF），不涉及金融/医疗/核心商密数据，时间窗口比基础设施控制权重要十倍。`,
        recommend: String.raw`直接用成熟 **SaaS 托管推理平台 / Serverless API**，把全部研发精力投入产品交互与评测集建设。`,
        avoid: String.raw`不要在还没产生稳定营收时就花数周配置跨账号 IAM、私有 VPC 子网与 BYOC 审计链路。`
      },
      {
        label: "合规企业 + 已有云预算 / 折扣",
        metrics: [
          { label: "首选架构", value: "BYOC（主力推荐）", tone: "good" },
          { label: "数据主权", value: "100% 留自有 VPC", tone: "good" },
          { label: "财务红利", value: "抵扣云信用 / 承诺折扣", tone: "accent" }
        ],
        summary: String.raw`中大型企业或高速成长的 B2B AI 公司：客户数据、RAG 知识库本就在自己的 AWS / GCP / Azure 里，安全团队严禁数据出 VPC，且账上有现成云 Credits 或企业阶梯折扣。`,
        recommend: String.raw`采用 **BYOC**：让厂商托管控制面处理引擎编排、冷启动优化与扩缩容，让 GPU、vLLM/SGLang/MAX 实例、日志与业务库全待在自有 VPC，**合规过审 + 省去出网费 + 消耗已有云折扣**一举三得。`,
        avoid: String.raw`不要在签 BYOC 合同时偷懒给厂商开过大权限（如 AdministratorAccess）——必须用最小权限跨账号 IAM Role 锁死「能编排算力、不能读业务桶」。`
      },
      {
        label: "多云套利 / 跨区抗 GPU 缺货",
        metrics: [
          { label: "首选架构", value: "Multi-cloud BYOC", tone: "accent" },
          { label: "核心收益", value: "哪里有卡便宜跑哪里", tone: "good" },
          { label: "附加价值", value: "零单云锁定 (No Lock-in)", tone: "good" }
        ],
        summary: String.raw`H100 / H200 / B200 在不同云厂商与地域的现货供给和价格剧烈波动；业务既想把最敏感数据锁在主合规云，又想把全球非敏感流量动态调度到性价比最高的云区与异构卡（NVIDIA + AMD）。`,
        recommend: String.raw`用支持 **多云的 BYOC 控制面** 统一管理 AWS、GCP、Azure 多个自有云账号，按地域现货价、Spot/预留折扣与 GPU 型号（A100/H100/MI300X）动态混部。`,
        avoid: String.raw`跨云部署时注意别把重度依赖大体积 RAG 检索的推理节点放到与向量库不同的云商——高额跨云 Egress 流量费和跨网延迟会立刻吞掉算力差价。`
      },
      {
        label: "国防 / 涉密 / 物理断网场景",
        metrics: [
          { label: "首选架构", value: "全私有 On-prem / 全托管离线", tone: "warn" },
          { label: "控制面要求", value: "控制面 + 数据面全隔离", tone: "bad" },
          { label: "典型行业", value: "国防 / 军工 / 极高涉密机构", tone: "warn" }
        ],
        summary: String.raw`即使控制面只传输调度元数据，在绝对物理断网（Air-gapped）或严苛监管场景下也不允许任何出网控制连接。`,
        recommend: String.raw`遵循原文 Note 提示：转向 **On-prem 私有化部署**，或要求厂商将**控制面与数据面全部打包离线交付**进你的完全隔离机房。`,
        avoid: String.raw`不要试图用标准 SaaS 控制面的 BYOC 去硬闯物理断网验收——控制面断联会让扩缩容与发布机制失效。`
      }
    ],
    caption: "决策抓手：BYOC 不是「所有人的唯一解」，但对绝大多数有合规要求又不想养一整支分布式推理基建团队的企业，它是甜点最宽的中间解。"
  },
  sections: [
    {
      anchor: "What is Bring Your Own Cloud (BYOC)?",
      title: "什么是 BYOC？把「软件能力」与「数据算力主权」彻底解耦",
      badge: "核心定位",
      md: String.raw`用一句话对照清三种架构的归属权：
- **SaaS**：厂商在厂商的云里，替你跑一切（快，但数据出域、GPU 溢价不透明、合规难过）；
- **On-prem**：你在自己的物理机房里，自己扛一切（最可控，但硬件采购与平台研发周期太慢，追不上每周都在变的推理技术）；
- **BYOC**：**厂商把推理编排软件跑在你的云账号里，按你的安全规则运行**。

为什么 BYOC 在 LLM 时代从边缘需求变成主流？因为 AI 推理层同时撞上了两股反向拉力：**算法与引擎演进极快**（自己造轮子永远慢半拍），而 **企业 Agent/RAG 接触的数据极度敏感**（绝不能往公有 SaaS 传）。BYOC 正好卡在这两股拉力的平衡点上。`,
      readTip: "左侧开头列的 3 条 SaaS 痛点（数据离开 VPC、看不清真实 GPU 单价、合规难过）正是你在公司内部立项推动 BYOC 时最硬的说服论据。",
      pitfall: "别把 BYOC 误解成「把厂商的开源代码拷回来自己运维」——真正的 BYOC 依然保留了厂商持续交付与托管编排的红利，只是执行场地挪进了你的云账单和 VPC。"
    },
    {
      anchor: "How does BYOC work?",
      title: "BYOC 的架构心脏：控制面与数据面的安全边界图",
      badge: "核心机制 · 安全边界",
      md: String.raw`BYOC 靠一套清晰的 **责任共担边界（Shared Responsibility）** 实现「放手给厂商管编排，却绝不放手数据」：

1. **Control Plane（厂商托管控制面）**：负责部署协调、版本升级、扩缩容策略与健康调度，通过加密控制 API 与你的云环境通信；
2. **Data Plane（客户自有数据面）**：所有 GPU 节点、vLLM/SGLang/MAX 推理进程、模型权重、Prompt 请求、生成结果与业务日志，**100% 运行并沉淀在你的私有 VPC 之内**；
3. **IAM 与网络权限隔离墙**：通过精细的跨账号 IAM Role 授权，厂商控制面只能调用有限基础设施操作（如按策略启停推理实例），**在权限设计上根本无法窥探或拖走你的业务明文数据**。`,
      viz: {
        type: "svg",
        title: "BYOC 架构安全边界图：厂商控制面 vs 客户自有 VPC 数据面",
        sub: "左翼只管「怎么调度与升级」；右翼死守「算力、模型、数据与账单」；中间安全墙把控制指令与敏感业务数据彻底隔离。",
        svg: `<svg viewBox="0 0 640 280" role="img" aria-label="BYOC 控制面与客户自有 VPC 数据面分离及 IAM 安全边界架构图">
          <defs>
            <marker id="gs-byoc-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
            <marker id="gs-byoc-ret" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
            </marker>
          </defs>

          <text x="20" y="25" font-size="13" font-weight="600" fill="var(--fig-ink)">BYOC 责任共担架构：编排外包，数据与算力主权零出域</text>

          <!-- Left: Vendor Control Plane -->
          <rect x="18" y="42" width="194" height="186" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="115" y="64" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-a)">Control Plane (厂商托管)</text>

          <rect x="32" y="78" width="166" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="115" y="99" font-size="11" text-anchor="middle" fill="var(--fig-ink)">部署编排 &amp; 版本升级</text>

          <rect x="32" y="122" width="166" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="115" y="143" font-size="11" text-anchor="middle" fill="var(--fig-ink)">弹性扩缩容 &amp; 路由策略</text>

          <rect x="32" y="166" width="166" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="115" y="185" font-size="11" text-anchor="middle" fill="var(--fig-ink)">健康心跳 &amp; 脱敏遥测</text>
          <text x="115" y="201" font-size="11" text-anchor="middle" fill="var(--fig-muted)">（不碰原始业务明文）</text>

          <!-- Middle Security Boundary -->
          <line x1="268" y1="44" x2="268" y2="226" stroke="var(--fig-warn)" stroke-width="2" stroke-dasharray="6 4"/>
          <rect x="220" y="46" width="96" height="22" rx="4" fill="var(--gate-soft)" stroke="var(--gate)" stroke-width="1"/>
          <text x="268" y="61" font-size="11" font-weight="600" text-anchor="middle" fill="var(--gate)">IAM 安全边界</text>

          <!-- Allowed control arrow -->
          <line x1="212" y1="100" x2="320" y2="100" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#gs-byoc-arr)"/>
          <text x="268" y="92" font-size="11" text-anchor="middle" fill="var(--fig-a)">受限控制 API</text>

          <!-- Telemetry return arrow -->
          <line x1="324" y1="142" x2="216" y2="142" stroke="var(--fig-muted)" stroke-width="1.5" stroke-dasharray="3 3" marker-end="url(#gs-byoc-ret)"/>
          <text x="268" y="134" font-size="11" text-anchor="middle" fill="var(--fig-muted)">健康状态/指标</text>

          <!-- Blocked data box -->
          <rect x="218" y="172" width="100" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.4"/>
          <text x="268" y="190" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-bad)">✕ 严禁穿墙</text>
          <text x="268" y="206" font-size="11" text-anchor="middle" fill="var(--fig-bad)">明文数据/日志</text>

          <!-- Right: Customer VPC Data Plane -->
          <rect x="326" y="42" width="296" height="186" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="474" y="64" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-good)">Data Plane · 客户自有 VPC (AWS / GCP / Azure)</text>

          <rect x="342" y="78" width="264" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.2"/>
          <text x="474" y="97" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">GPU 节点集群 + vLLM / SGLang / MAX</text>
          <text x="474" y="113" font-size="11" text-anchor="middle" fill="var(--fig-muted)">直接消耗自有云折扣、Credits 与预留实例</text>

          <rect x="342" y="132" width="126" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="405" y="150" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">私有 RAG / 数据库</text>
          <text x="405" y="165" font-size="11" text-anchor="middle" fill="var(--fig-muted)">同 VPC 零出网费</text>

          <rect x="480" y="132" width="126" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="543" y="150" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">模型权重与日志</text>
          <text x="543" y="165" font-size="11" text-anchor="middle" fill="var(--fig-muted)">全程加密不出域</text>

          <text x="474" y="198" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-good)">业务客户端走内网直连推理端点，绕开公网与厂商服务器</text>
          <text x="474" y="216" font-size="11" text-anchor="middle" fill="var(--fig-muted)">满足 GDPR / 金融 / 医疗等严苛合规与安全审计</text>

          <!-- Footer -->
          <rect x="18" y="240" width="604" height="28" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="320" y="258" font-size="11" text-anchor="middle" fill="var(--fig-ink)">极端合规特例（国防/涉密）：可进一步把左翼 Control Plane 也私有化打包进客户隔离网，实现 100% 离线</text>
        </svg>`,
        caption: "审图要点：真正的数据流（你的业务应用 ↔ RAG 数据库 ↔ GPU 推理引擎）完全闭合在右侧绿色框内；左侧蓝色控制面只负责下发编排指令，根本不在推理请求的实时路径上。"
      },
      readTip: "留意左侧文本里一个很诚实的括号细节：「Logs (the vendor may have access to them for debugging purposes)」——做安全评审时务必逐项核对厂商默认会回传哪些调试日志，并把含 Prompt 内容的日志明确关在 VPC 内。",
      pitfall: "BYOC 的安全前提是「最小权限 IAM」与「严控出网路由」：如果运维图省事把推理节点的日志全量转发到厂商公有排查端，等于亲手在安全墙上开了后门。"
    },
    {
      anchor: "Benefits of BYOC for LLM workloads",
      title: "超越合规：BYOC 给企业财务和算力采购带来的 4 项隐形红利",
      badge: "价值拆解",
      md: String.raw`很多人以为 BYOC 只是为了应付法务合规，其实原文列出的另外 3 条商业与架构红利同样极具杀伤力：

1. **数据主权与合规加速**：所有输入输出和模型权重留在指定云地域的私有 VPC 内，极大缩短 GDPR、金融与医疗安全评审周期；
2. **GPU 供给弹性与异构套利**：同一套 BYOC 编排常支持跨 AWS / GCP / Azure 多云运行，哪家云区有 H100/H200/MI300X 现货且价格低就调度到哪家，不再被单一云商缺卡卡脖子；
3. **直接兑现已有云投入（CFO 最爱）**：
   - 推理算力紧贴你的业务数据源运行，砍掉昂贵的跨云 **Egress 出网流量费**；
   - 直接烧掉初创/企业账上的 **云代金券（Cloud Credits）**；
   - 叠加企业已签的 **预留承诺折扣（CUD / Savings Plans）** 与 **Spot 竞价实例**，把全部云消费合并冲抵更高阶梯折扣；
4. **避免云厂商锁定（No Vendor Lock-in）**：保持底层云中立，未来随 GPU 价格与技术格局变化随时平滑迁徙。`,
      readTip: "如果你的团队手头有几十万美元的 AWS/GCP/Azure 云额度，或者已经签了大额云年框协议，精读「Cost optimization and efficiency」这一小节——仅凭云额度抵扣这一条，BYOC 就常比 SaaS 省下一大笔真金白银。",
      pitfall: "别忘了 BYOC 的总成本 = 「你直接付给云厂商的 GPU 账单」+「付给 BYOC 平台厂商的控制面软件服务费」——做 TCO 预算时两笔账要加在一起跟纯自研和 SaaS 对比。"
    },
    {
      anchor: "SaaS vs. BYOC vs. On-prem",
      title: "三方终极对照：你在为哪一种「自由」买单？",
      badge: "决策查表",
      md: String.raw`把左侧的三行对照表压缩成一条清晰的**「控制权 ↔ 运维负担」光谱**：

| 维度 | SaaS | BYOC | On-prem |
| :--- | :--- | :--- | :--- |
| **运行位置** | 厂商多租户云 | 你的公有云账号 (VPC) | 你的自有物理机房 |
| **谁管基础设施** | 厂商全管 | **共管**：厂商管编排，你管云账号与网络 | 你全管（含硬件/电力/网络） |
| **数据控制力** | 低（数据离域） | **高（数据留 VPC）** | 最高（物理隔离） |
| **弹性扩容速度** | 极快 | 快（依托公有云 GPU 池） | 慢（硬件采购以月计） |
| **财务形态** | 纯 OpEx 按量 | 透明云账单 + 平台订阅费 | 重 CapEx 前期采购 + 机房运维 |

**一句话结论**：对于绝大多数既要数据安全、又要快步迭代的现代企业，**BYOC 是综合 ROI 最高的中间甜点**。`,
      readTip: "结合上一篇 Serverless 和下一篇 On-prem 一起横向读这张表，部署形态的完整版图就拼齐了。",
      pitfall: "评估 BYOC 时必须确认「如果某天停止续费控制面，我的 VPC 内推理服务能否继续运行或平滑退回到原生 Kubernetes + vLLM」，这决定你是否真的做到了 No Vendor Lock-in。"
    },
    {
      anchor: "Frequently asked questions",
      title: "落地前必问 3 题：多云支持、与 SaaS 的界线以及真实代价",
      badge: "FAQ 排雷",
      md: String.raw`左侧 3 个 FAQ 直指企业选型时最常卡壳的实操问题：
- **能同时跨多个公有云跑吗？** 可以。非常典型的混合策略是：把涉密客户数据留在指定合规主云 VPC，把全球非敏感流量就近扩展到其他云厂商地域以换取低延迟和更便宜的 GPU 现货。
- **和 SaaS 的本质分水岭在哪？** 算力、存储与网络资源的**所有权和云账单归属**完全在客户名下，数据平面在客户 VPC 内部运行。
- **BYOC 的代价是什么？** 天下没有免费的午餐——你换回了数据主权与财务透明度，但相应也要承担起**自有云账号治理、IAM 最小权限管理、云 GPU 配额申请与基础网络/监控对接**的运维职责。`,
      readTip: "第三条 FAQ 特别重要——推行 BYOC 前，先确认公司内部已经有基本的 Cloud / DevOps 工程师能配合审批云账号 VPC 与 IAM 权限，否则项目会卡在权限审批流程里。",
      pitfall: "不要忽视公有云 GPU 配额（Quota）审批周期！BYOC 用的依然是你自己云账号下的 GPU 配额，在 AWS/GCP/Azure 新账号里申请 8× H100 / H200 配额往往需要提前数周跟云客户经理沟通。"
    }
  ],
  checks: [
    {
      q: "为什么在 BYOC 架构里，厂商的 Control Plane 能够帮你升级推理引擎和弹性扩缩容，却看不到你客户的敏感 Prompt 内容？",
      a: String.raw`因为 BYOC 实行了**控制面与数据面物理/网络分离**：
1. 推理请求从你的业务应用通过 VPC 内网直连部署在自有 VPC 内的推理实例（Data Plane），全程不经过厂商服务器；
2. 厂商控制面仅通过最小权限的跨账号 IAM Role / 控制 API 下发实例启停、镜像拉取和扩缩容策略，只接收健康状态与脱敏系统指标，权限与网络路由上都阻断了对业务明文数据和私有存储桶的读取。`
    },
    {
      q: "除了合规安全之外，为什么很多已有大型公有云合约的企业，用 BYOC 的账单反而比直接买 SaaS 托管 API 更划算？",
      a: String.raw`主要有三笔财务红利：
1. **消除中间加价**：直接按你自己的云协议价付 GPU 费用，叠加企业承诺折扣（CUD/Savings Plans）、Spot 折扣或现成的云代金券（Credits）；
2. **省掉跨云 Egress 出网费**：推理与你的 RAG 数据库、对象存储在同一个云 VPC 内就近通信；
3. **跨云多卡套利**：支持按现货供给和价格灵活切换云区与异构 GPU，避免单一托管商缺货或提价。`
    }
  ]
});
