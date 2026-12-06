window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/on-prem-llms.md", {
  title: "On-prem 本地机房部署：算清主权红利与全生命周期隐性冰山",
  enTitle: "On-prem LLM deployments",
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
  modelWhy: "本地机房买卡部署是一笔动辄百万级的不可逆重资产决策。用 Diátaxis 场景分诊台先锁死「什么时候真该买、什么时候千万别买」，再用一张隐性成本冰山图把容易漏算的电力、网络、折旧与人力摊在桌面上。",
  tldr: String.raw`On-prem 把 **数据安全、极致性能调优与零外部依赖** 拉到满格，且在 7×24 高稳态流量下拥有最低长期边际成本；但它的真实账单绝不止 GPU 裸机报价——**高密供电液冷、高速网络、月级扩容周期、硬件折旧与稀缺 InferenceOps 团队** 往往构成水面下另一半巨额 TCO。`,
  crux: String.raw`为什么不少企业高喊「租云卡太贵，不如一次性买 4 台 8 卡服务器回机房更划算」，结果买回来一年后既要扛电费和坏卡运维、又眼睁睁看着新一代支持原生 FP4 的卡把自家旧卡性价比打成半价？——因为他们只算了**硬件采购价（CapEx）**，漏算了水面下的 **全生命周期隐性冰山（TCO）**。`,
  related: [
    { href: "ch/05-gpu-model.html", label: "第 05 章 · 硬件架构与集群拓扑" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 多机互联与分布式并行" },
    { href: "ch/13-serving.html", label: "第 13 章 · 生产运维、SLA 与成本" }
  ],
  glossary: [
    { en: "On-prem (On-premises)", zh: "本地私有化机房部署", hint: "从 GPU 硬件、网络到推理软件栈全部署并运行在企业自有物理数据中心" },
    { en: "Air-gapped Environment", zh: "物理隔离/断网环境", hint: "与外部互联网完全物理断开的高敏网络，常见于国防、军工、核心金融与医疗" },
    { en: "CapEx vs. OpEx", zh: "资本性支出 vs 运营支出", hint: "买断硬件的一次性重投入（CapEx）vs 按使用周期持续支出的云租费/电费（OpEx）" },
    { en: "TCO (Total Cost of Ownership)", zh: "全生命周期总拥有成本", hint: "裸机采购价 + 网络存储 + 机房供电散热 + 运维人力 + 折旧与冗余备件之和" },
    { en: "InferenceOps", zh: "推理运维工程", hint: "融合 DevOps、MLOps、GPU 固件/驱动排障与 LLM 专属延迟监控的复合稀缺工种" },
    { en: "Hardware Refresh Cycle", zh: "硬件更新换代周期", hint: "AI GPU 约 18–24 个月换代一次，新精度（FP8/FP4）会加速旧卡的性价比贬值" }
  ],
  heroViz: {
    type: "decision",
    title: "On-prem vs Cloud 真实业务场景分诊台",
    sub: "点击最贴合你组织的约束条件，直接看清该买机房硬件、上云/BYOC，还是采用混合架构。",
    choices: [
      {
        label: "物理断网 / 强监管红线",
        metrics: [
          { label: "首选方案", value: "On-prem 本地机房", tone: "good" },
          { label: "决胜因素", value: "物理隔离 + 自主审计", tone: "good" },
          { label: "必备准备", value: "离线制品库与专职运维", tone: "warn" }
        ],
        summary: String.raw`国防、政务涉密、核心银行交易风控或医院本地病历系统，法规或安全红线直接禁止数据接入公有云，甚至要求物理断网（Air-gapped）。`,
        recommend: String.raw`果断建设 **On-prem 私有化集群**，同步建设内网模型权重制品库（镜像 Safetensors 与容器）、离线推理依赖源以及自定义统一鉴权审计链路。`,
        avoid: String.raw`不要低估离线环境的软件升级难度——提前规划好安全摆渡机制与驱动/框架兼容测试机，否则一年后软件栈会彻底僵死。`
      },
      {
        label: "7×24 稳态高载 + 3 年摊销",
        metrics: [
          { label: "首选方案", value: "On-prem（算清 TCO 后）", tone: "accent" },
          { label: "回本前提", value: "全天候平均利用率 ≥ 60%", tone: "warn" },
          { label: "提效杠杆", value: "前缀缓存 + KV 卸载", tone: "good" }
        ],
        summary: String.raw`业务模型已定型，全天流量极其平稳（如大规模后台流水线、全球跨时区高并发客服或海量代码审查），云端长期包卡年支出已达数百万级别。`,
        recommend: String.raw`用 **3 年全生命周期 TCO**（含机柜电费、InfiniBand、备件与 2–3 名专职 Infra 人力）与云端 3 年预留折扣价逐项 PK；确认总账更低且已落地 Prefix Caching / KV Offloading 压榨吞吐后再拍板采购。`,
        avoid: String.raw`千万不要按「5 年或 7 年」去摊销 AI GPU 硬件折旧——新一代芯片（如 A100 → H100 → B200）2 年内就能把单位 token 能效翻倍，3 年后旧卡的电费和机位费可能都不划算。`
      },
      {
        label: "爆发波动型 / 快速试错期",
        metrics: [
          { label: "首选方案", value: "Cloud / BYOC", tone: "good" },
          { label: "核心优势", value: "零重资产 + 随时换最新卡", tone: "good" },
          { label: "On-prem 致命伤", value: "买少扛不住，买多全闲置", tone: "bad" }
        ],
        summary: String.raw`业务处于快速迭代期，经常切换最新开源大模型，或者流量呈明显波峰（如电商大促、白天高峰凌晨归零、突发营销活动）。`,
        recommend: String.raw`留在 **公有云 GPU 或 BYOC**，用按需弹性与最新现货硬件换取最高迭代速度，把工程师解放出来做业务创新而非修硬件、等采购。`,
        avoid: String.raw`绝对不要为「一年只出现 5 次的峰值流量」去本地机房买断一大排平时吃灰的昂贵 GPU 服务器。`
      },
      {
        label: "混合云：稳态留本地 + 峰值上云",
        metrics: [
          { label: "首选方案", value: "Hybrid (On-prem + Cloud Burst)", tone: "accent" },
          { label: "数据策略", value: "高敏走本地，脱敏溢云端", tone: "good" },
          { label: "关键挑战", value: "统一推理路由与模型同步", tone: "warn" }
        ],
        summary: String.raw`已有本地合规机房承载核心稳态基线流量和涉密数据，但希望避免为偶尔的 3× 突发流量超额囤积物理显卡。`,
        recommend: String.raw`建立 **Runtime-agnostic 统一路由层**：把 100% 涉密与基础稳态流量稳吃在本地 On-prem（保持 70%+ 高利用率），把可脱敏的溢出峰值动态路由到云端 BYOC 弹性节点。`,
        avoid: String.raw`混合架构切忌在两端维护两套完全不同的引擎参数和模型版本——必须保证两边 OpenAI 兼容契约与输出质量基线一致。`
      }
    ],
    caption: "原文核心立场：On-prem 与 Cloud 没有绝对谁更好，胜负完全由「合规硬红线 + 流量平稳度 + 团队基础设施承载力」三角决定。"
  },
  sections: [
    {
      anchor: "Why teams choose on-prem LLM deployments",
      title: "为什么要顶着重资产上 On-prem？四大不可替代动因与三条准入线",
      badge: "立项动机",
      md: String.raw`企业甘愿扛起从机柜到推理引擎的全栈重担，通常由 **4 股硬驱动力** 推动：

1. **极致数据安全与合规**：所有推理都在自有物理网络闭环，极大降低敏感信息泄漏面，直接契合医疗、金融、政府与军工审计红线；
2. **长期可预测的边际成本**：硬件一次性投入完成后，面对高稳态大流量时单 token 边际成本可显著低于按量 Serverless（前提是必须配上 **KV Cache Offloading**、**Prefix Caching** 等优化把单卡吞吐榨出来）；
3. **绝对的性能调优主权**：不受云厂商共享底层抖动或外部 SLA 限制，从 BIOS/NCCL/网络拓扑到推理调度全栈自控，满足严苛低延迟 SLA；
4. **零外部供应商依赖**：自定义身份认证、细粒度访问控制与完整审计日志，切断外部故障和外部策略变更的传导链。

**原文给出的三条「真值得上 On-prem」准入闸门**（三者至少强满足前两条之一，且必须满足第三条）：
- 业务对延迟极度敏感且绑定严苛 SLA；
- 强合规红线明令禁止使用任何第三方云方案；
- **组织真有长期财力与专职团队支撑基建与持续维护**。`,
      readTip: "精读左侧结尾那 3 条「make the most sense when...」判断标准——只要第 3 条（持续基建与运维承载力）答不出「有」，就应立刻转向 BYOC 或混合云。",
      pitfall: "很多团队算完「买断服务器省钱」后忽略了原文括号里的前提：如果本地机房只是把模型裸跑起来，没做量化、前缀缓存和批处理优化，硬件买得再便宜也一样跑不回本。"
    },
    {
      anchor: "Challenges of on-prem LLM deployments",
      title: "水面下的成本冰山：On-prem 必须直面的 5 大真实工程挑战",
      badge: "核心风险 · TCO 解剖",
      md: String.raw`本地机房部署最容易翻车的不是「第一天点亮机器」，而是**上线后第 6 到第 36 个月的持续失血**。原文精准戳中 5 个硬骨头：

1. **巨额前期资本投入与换代折旧（High Upfront Cost）**：除了 GPU 整机，配套高速网络与全闪存存储动辄百万起步，且 AI 芯片 18–24 个月换代一次，硬件刷新极其烧钱；
2. **全栈运维复杂度（Operational Complexity）**：自动扩缩容、驱动/固件/引擎升级、坏卡故障切换与 LLM 监控全归你自己扛；
3. **创新迭代变慢（Slower Iteration）**：当新模型、新精度（如原生 FP4）或新内核爆发时，老旧硬件跑不动、增购审批走流程，工程师陷入无休止的基建救火，产品上市时间（Time-to-Market）被严重拖慢；
4. **物理扩容天花板（GPU Availability）**：就算机器归你所有，业务突然暴涨时加购并上架新 GPU 往往要等 **数周甚至数月**，远水解不了近渴；
5. **高薪稀缺人才门槛（Talent Requirements）**：跑通生产级集群需要横跨 **DevOps + InferenceOps + MLOps** 的复合专家，招聘难、薪资高、离职风险大。`,
      viz: {
        type: "svg",
        title: "On-prem 本地机房 3 年真实 TCO 隐性成本冰山图",
        sub: "立项 PPT 上往往只写了水面之上的「GPU 整机报价」；真正决定项目成败的，是水面之下常占 45%–60% 的五块隐性开销。",
        svg: `<svg viewBox="0 0 640 290" role="img" aria-label="On-prem 本地机房 LLM 部署显性采购价与五大隐性全生命周期成本冰山结构图">
          <text x="20" y="24" font-size="13" font-weight="600" fill="var(--fig-ink)">别只看服务器报价单：On-prem 全生命周期（3 年 TCO）成本真相</text>

          <!-- Above waterline: Visible CapEx -->
          <rect x="130" y="42" width="380" height="54" rx="9" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
          <text x="320" y="65" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-a)">显性采购价 (CapEx)：GPU 服务器裸机报价</text>
          <text x="320" y="84" font-size="11" text-anchor="middle" fill="var(--fig-ink)">8× H200 / B200 整机采购（常仅占 3 年总 TCO 的 40%–55%）</text>

          <!-- Waterline -->
          <line x1="18" y1="112" x2="622" y2="112" stroke="var(--fig-warn)" stroke-width="2" stroke-dasharray="7 4"/>
          <rect x="220" y="101" width="200" height="22" rx="4" fill="var(--gate-soft)" stroke="var(--gate)" stroke-width="1"/>
          <text x="320" y="116" font-size="11" font-weight="600" text-anchor="middle" fill="var(--gate)">水面线：预算评审极易漏算区</text>

          <!-- Below waterline Row 1: 3 hidden costs -->
          <rect x="18" y="134" width="194" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.3"/>
          <text x="115" y="156" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-bad)">① 高速互联与存储</text>
          <text x="115" y="176" font-size="11" text-anchor="middle" fill="var(--fig-muted)">InfiniBand / 交换机 / NVMe</text>

          <rect x="223" y="134" width="194" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.3"/>
          <text x="320" y="156" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-bad)">② 机房供电与液冷散热</text>
          <text x="320" y="176" font-size="11" text-anchor="middle" fill="var(--fig-muted)">高密机柜 PUE / 7×24 电费</text>

          <rect x="428" y="134" width="194" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.3"/>
          <text x="525" y="156" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-bad)">③ 快速折旧与代际淘汰</text>
          <text x="525" y="176" font-size="11" text-anchor="middle" fill="var(--fig-muted)">2 年换代 / 缺新精度(FP4)</text>

          <!-- Below waterline Row 2: 2 wider hidden costs -->
          <rect x="18" y="204" width="296" height="54" rx="8" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.3"/>
          <text x="166" y="226" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-warn)">④ 专职 InferenceOps / DevOps 人力</text>
          <text x="166" y="245" font-size="11" text-anchor="middle" fill="var(--fig-muted)">驱动/引擎升级、坏卡替换、LLM 延迟监控与值班</text>

          <rect x="326" y="204" width="296" height="54" rx="8" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.3"/>
          <text x="474" y="226" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-warn)">⑤ 峰值冗余超配与月级采购期</text>
          <text x="474" y="245" font-size="11" text-anchor="middle" fill="var(--fig-muted)">为扛突发预买闲置卡 + 硬件备件池 + 机会成本</text>

          <!-- Bottom note -->
          <text x="320" y="278" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">核算口诀：把水面下 5 块按 36 个月全额摊进每百万 token，再拿最终数字去跟云端 BYOC 对账</text>
        </svg>`,
        caption: "工程提醒：高密 AI 服务器单机柜功耗已从传统 CPU 机柜的 5–10 kW 飙升至 40–120 kW（常需液冷改造），不少企业的旧企业机房根本插不进现代 8 卡 H200/B200 整机，被迫额外租用专业托管机房（Colocation）。"
      },
      readTip: "结合左侧 5 个挑战点，把「Slower iteration（迭代变慢的机会成本）」放在最高优先级思考——对多数非超大规模企业，拖慢产品上线半年的商业损失远大于省下的 GPU 差价。",
      pitfall: "采购本地 GPU 集群时常忘掉「坏卡率」：满载运行的大规模 GPU 集群硬件故障率远高于普通业务服务器，不预留备机与原厂 NBD 维保服务，坏一张卡就会拖垮整台 8 卡节点。"
    },
    {
      anchor: "On-prem vs. Cloud LLMs",
      title: "6 维终极对比矩阵：从合规到弹性的最后一锤定音",
      badge: "Diátaxis 决策总表",
      md: String.raw`左侧末尾的 6 行矩阵把整个「Getting Started · 选型与上手」板块的部署形态问题画上了圆满句号。读表时按下面 **3 道快筛问题** 逐级过关：

1. **合规是否绝对禁止数据上公有云（哪怕自有加密 VPC）？**
   - 是 → **On-prem**（无二选）；
   - 否 → 进入第 2 题。
2. **未来 2–3 年的流量是否高度稳态、高负载，且团队已具备现成数据中心与专职 GPU 运维班子？**
   - 是 → 算清 3 年全冰山 TCO，与云端 3 年承诺价正面 PK；
   - 否 → 优先 **Cloud / BYOC**。
3. **如果你选择了 Cloud，还需警惕什么？**
   - 原文在表格里非常中肯地留了一记回马枪：云端虽然号称「近乎无限弹性」，但 LLM 庞大的镜像与百 GB 权重意味着**如果不做冷启动加速优化，云端扩容一样会慢**；同时可以通过 **BYOC** 把部分繁重运维交给平台方，自己保留 VPC 数据控制权。`,
      readTip: "重点看左侧矩阵「Scalability」与「Maintenance and operations」两行——作者没有把云端吹成完美无缺，而是如实指出了云端冷启动调优与 BYOC 分担运维的现实细节。",
      pitfall: "别把「On-prem vs Cloud」看成一辈子只能选一次的终身契约：很多大型 AI 公司都是「探索期用 Serverless → 增长期用 Cloud/BYOC 跑出精确流量画像 → 成熟稳态大盘迁部分底座进 On-prem 降本，峰值继续留在云端」。"
    }
  ],
  checks: [
    {
      q: "某公司算账发现「买一台 8× H200 服务器花 35 万美元，而云上租 3 年要花 50 万美元」，于是立刻决定买断放回公司机房。这笔账漏掉了哪几项关键成本，可能导致实际总花费超过 50 万？",
      a: String.raw`至少漏算了水面下 5 块核心隐性 TCO：
1. **机房与供电液冷改造成本**：高密 GPU 服务器单机功耗极大，3 年电费、制冷 PUE 与机柜托管费非常可观；
2. **配套高速网络与存储**：InfiniBand/高速交换机与高速 NVMe 存储；
3. **高可用冗余与备件**：单台物理机无容灾，坏卡或升级即全站停服，通常需买双机或高价维保；
4. **专职运维人力**：即使只折算 0.5–1 名资深 Infra/InferenceOps 工程师 3 年人力成本，就轻易超过 15–30 万美元；
5. **代际淘汰与扩容弹性损失**：2 年内若业务翻倍或需要原生 FP4 新架构，旧机既难迅速扩容又难以转手。`
    },
    {
      q: "On-prem 本地机房与公有云 BYOC 在「数据控制」和「弹性扩容」上最本质的差别是什么？",
      a: String.raw`- **数据控制**：On-prem 实现物理级完全自有隔离（支持完全断网 Air-gapped）；BYOC 把数据与计算留在客户自有公有云 VPC 内（逻辑隔离，满足绝大多数金融/医疗/GDPR 要求，但仍依托公有云底座并通常连着控制面）；
- **弹性扩容**：On-prem 受限于已买断的物理卡数，扩卡采购上架以周/月计；BYOC 可在公有云甚至多云池中按需弹性拉起 GPU（瓶颈主要在容器/权重冷启动与云配额）。`
    }
  ]
});
