window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/build-and-maintenance-cost.md", {
  title: "自建 LLM 推理的 TCO 冰山账单：别只盯 GPU 时薪",
  enTitle: "Inference cost",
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
  secondaryModelLabel: "Diátaxis · TCO 核算公式与 9 大降本杠杆",
  modelWhy: "算自建推理成本最大的坑，是「拿满载压测吞吐除以 GPU 标价」就把自己骗进去了。先用整场球沙盘直接算出峰谷比和余量如何把单价翻 3 倍，再像剥洋葱一样拆开 TCO 冰山水面以下的 6 笔隐性账，最后用 Diátaxis 查表锁定真正见效的降本杠杆。",
  tldr: String.raw`一台 AWS 8×H100（<code>p5.48xlarge</code>）包月约 **\$34,900**——但 GPU 时薪只是冰山露出水面的一角。当全天有效利用率掉到 30% 时，同一台机器的每百万 Token 成本会从 **\$1.33 暴涨到 \$4.42**；再加上存储/跨区流量、数月基建机会成本、框架与 CUDA 维护债，以及 7×24 稀缺人才排班，**全口径 TCO 往往才是自建与 API 胜负的分水岭**。`,
  crux: String.raw`**真实账单诊断：** 同样一台每小时 \$47.76 的 8×H100 节点，为什么压测报告写着「比买 API 便宜 70%」，真正上线三个月后财务拉出的单 Token 成本却比 API 还贵？答案藏在**峰谷空转率**和**水面下 6 类隐性成本**里。`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 服务化容量规划与成本核算" },
    { href: "ch/08-quantization.html", label: "第 8 章 · 量化如何少买一半 GPU" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理榨干单卡吞吐" },
    { href: "ch/B-formulas.html", label: "附录 B · 推理工程核心公式速查表" }
  ],
  glossary: [
    { en: "Cost per Million Tokens", zh: "每百万 Token 成本", hint: "与 API 价格拉齐对标的唯一公平单价（需区分输入/输出比例）" },
    { en: "Effective Busy GPU-Hour", zh: "有效忙碌卡时价", hint: "标价除以实际服务占比：30% 利用率会把 $5.97/h 放大成 $19.90/h" },
    { en: "Capacity Block", zh: "云上算力容量块", hint: "AWS 等云厂提供的短期锁定高端 GPU 集群计费模式" },
    { en: "Idle Capacity", zh: "闲置容量成本", hint: "按高峰配卡后在低谷时段白白付钱空转的 GPU 时长" },
    { en: "Opportunity Cost", zh: "工程机会成本", hint: "团队花数月造基础设施轮子而耽误的产品迭代与模型优化时间" },
    { en: "Runtime Pinning", zh: "运行时版本锁定", hint: "为求稳定把 PyTorch/vLLM 锁死在旧版本，长期积累升级债务与模型滞后" }
  ],
  heroViz: {
    type: "widget",
    widget: "W8",
    title: "整场球沙盘 · 容量、峰谷比与每百万 Token 成本（W8）",
    sub: "别急着背公式，先拖动「峰谷比」和「预留余量」滑块：感受「按峰值买卡、按日均吐 Token」如何瞬间吞掉引擎优化的红利。",
    caption: "复用本教程第 13 章 W8 容量与成本规划器：其口径与左侧原文 8×H100 从 $1.33 涨到 $4.42 的算例完全一致。"
  },
  sections: [
    {
      anchor: "How to measure inference cost",
      title: "先统一记账口径：三个计价单位与那条核心换算式",
      badge: "整场球口径 · 从 GPU 时薪换算到每百万 Token",
      md: String.raw`评审自建方案时，团队常在三个单位里各说各话，结果算出完全相反的结论：

- **每百万 Token 成本（Cost per million tokens）**：与 Serverless API 直接对标的通用货币；
- **每请求成本（Cost per request）**：特别适合 **Agent 或多模型流水线**——用户发 1 次请求，后台可能偷偷调了 8 次 LLM，只看单次 Token 价会严重低估真实开销；
- **每 GPU 小时成本（Cost per GPU-hour）**：原始硬件租价，**不能直接拿来跟 API 比价**，因为它完全忽略了你每秒钟到底能吐出多少 Token。

把 GPU 时薪换算成 API 同口径单价，起手式只有一条公式：

$$
\text{Cost per million tokens}
= \frac{\text{GPU cost per hour} \times 1{,}000{,}000}
       {\text{Tokens per second} \times 3{,}600}
$$

### 拿原文的真实数字手算一遍

以 2026 年 10 月 AWS 美东区的 1 台 <code>p5.48xlarge</code>（8×H100 Capacity Block）为例，机时价约 **\$47.76/h**（7×24 全月约 **\$34,900**）：

| 运行状态 | 实际平均吞吐 | 每小时产出 Token | 纯 GPU 每百万 Token 成本 |
| --- | --- | --- | --- |
| 100% 持续满载 | <code>10,000 tok/s</code> | <code>36.0 M</code> | **\$1.33 / 1M** |
| 真实业务 30% 时间满载（全天折算） | <code>3,000 tok/s</code> | <code>10.8 M</code> | **\$4.42 / 1M（暴涨 3.3×！）** |

**两个最常见的算账作弊动作**（原文重点提醒）：
1. 把离线压测跑出来的**峰值吞吐（Peak benchmark）**代进分母，而不是真实线上 SLO 约束下的**持续吞吐（Sustained throughput）**；
2. 对比 API 价格时，没有对齐**输入 Token 与输出 Token 的真实配比**（API 通常把输出定价设为输入的 3–5 倍）。`,
      readTip: "左侧这节只有短短一页，却藏着最硬的财务常识：以后看任何「自建比 API 便宜 X 倍」的 PPT，第一反应就是问——分母里的 tok/s 是实验室峰值，还是 24 小时含夜里空转的真实均值？",
      pitfall: "很多团队算每百万 Token 成本时把 Prompt 输入和 Decode 输出直接相加去跟 API 输出价对比，或者漏算 Agent 多轮工具调用膨胀的 5–10 倍上下文重传，导致线上实际账单远超预算。"
    },
    {
      anchor: "Hidden costs of self-hosted inference",
      title: "冰山全貌：水面之上 1 张 GPU 发票，水面之下 6 笔隐性账",
      badge: "整场球账单 · 全口径 TCO 结构拆解",
      md: String.raw`上面那条公式只算了**纯 GPU 租费**。买 Serverless API 时，供应商把所有基建、空转、工程师年薪都折进了一个每百万 Token 单价里；而一旦自建，这 6 项隐藏支出会一项不落地摊到你头上：

$$
\text{Total cost}
= \text{GPU cost} + \text{Infra cost} + \text{Ops cost} + \text{Eng \& talent cost} + \cdots
$$

$$
\text{True Cost per million tokens}
= \frac{\text{Total cost} \times 1{,}000{,}000}{\text{Tokens served in period}}
$$

观察公式分母 $\text{Tokens served}$ 就懂了自建的**规模效应本质**：
- 工程、运维、人才和最低保底 GPU 都是**强固定成本（Fixed Cost）**；
- 业务量小时，固定成本除在一个很小的分母上，每百万 Token 天价；
- 只有当稳态 Token 总量足够大、把固定成本摊薄成毛毛雨时，自建曲线才会真正下穿 API 价格线。`,
      viz: {
        type: "svg",
        title: "自建 LLM 推理 TCO 冰山成本分解图",
        sub: "决策评审会上大家只盯着水面以上 1 行 GPU 时薪，真正吞噬利润的是水面以下 6 层持续开销。",
        svg: `<svg viewBox="0 0 640 318" role="img" aria-label="自建 LLM 推理 TCO 冰山成本分解图">
  <defs>
    <marker id="cost-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>

  <!-- 背景分区：水上 vs 水下 -->
  <rect x="16" y="16" width="608" height="72" rx="8" fill="var(--bg)" stroke="var(--fig-line)" stroke-width="1"/>
  <rect x="16" y="96" width="608" height="206" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>

  <!-- 水面线 -->
  <line x1="16" y1="92" x2="624" y2="92" stroke="var(--fig-a)" stroke-width="2" stroke-dasharray="6 4"/>
  <rect x="478" y="80" width="134" height="22" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1"/>
  <text x="545" y="95" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">预算表可见水面线</text>

  <!-- 冰山尖端（水上） -->
  <polygon points="150,24 218,86 82,86" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="150" y="64" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-a)">GPU 标价</text>
  <text x="150" y="80" text-anchor="middle" font-size="11" fill="var(--fig-ink)">可见账单</text>

  <!-- 水上右侧说明 -->
  <line x1="210" y1="56" x2="254" y2="56" stroke="var(--fig-a)" stroke-width="1.2"/>
  <rect x="258" y="28" width="350" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="270" y="47" font-size="12" font-weight="600" fill="var(--fig-ink)">① GPU 计算时薪（如 8×H100 约 $47.76/h）</text>
  <text x="270" y="65" font-size="11" fill="var(--fig-muted)">最显眼，但按满载算会制造「极其便宜」的幻觉</text>

  <!-- 冰山主体（水下） -->
  <polygon points="82,98 218,98 242,164 216,246 150,292 84,246 58,164" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="150" y="138" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-bad)">峰谷空转浪费</text>
  <text x="150" y="172" text-anchor="middle" font-size="11" fill="var(--fig-ink)">存储 / 跨区流量</text>
  <text x="150" y="206" text-anchor="middle" font-size="11" fill="var(--fig-ink)">工程初建 + 维护债</text>
  <text x="150" y="242" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-warn)">7×24 运维与人才</text>

  <!-- 水下右侧 4 组隐性成本卡 -->
  <line x1="234" y1="126" x2="256" y2="126" stroke="var(--fig-bad)" stroke-width="1.2"/>
  <rect x="258" y="106" width="350" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
  <text x="270" y="123" font-size="11.5" font-weight="600" fill="var(--fig-bad)">② 闲置容量（Idle Capacity）</text>
  <text x="270" y="139" font-size="11" fill="var(--fig-muted)">按峰值买卡、夜间空转：30% 利用率让有效卡价翻 3.3×</text>

  <line x1="239" y1="172" x2="256" y2="172" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <rect x="258" y="152" width="350" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.1"/>
  <text x="270" y="169" font-size="11.5" font-weight="600" fill="var(--fig-ink)">③ 存储、镜像仓库与跨区出网流量</text>
  <text x="270" y="185" font-size="11" fill="var(--fig-muted)">百 GB 权重多区拷贝 + 本地 NVMe；下载慢还倒逼多留热卡</text>

  <line x1="227" y1="218" x2="256" y2="218" stroke="var(--fig-warn)" stroke-width="1.2"/>
  <rect x="258" y="198" width="350" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-warn)" stroke-width="1.2"/>
  <text x="270" y="215" font-size="11.5" font-weight="600" fill="var(--fig-warn)">④ 基建工程 + 机会成本 + 框架/CUDA 维护债</text>
  <text x="270" y="231" font-size="11" fill="var(--fig-muted)">搭 8 层栈耗时数月；锁定旧版本导致新模型无法及时上线</text>

  <line x1="200" y1="264" x2="256" y2="264" stroke="var(--fig-c)" stroke-width="1.2"/>
  <rect x="258" y="244" width="350" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.2"/>
  <text x="270" y="262" font-size="11.5" font-weight="600" fill="var(--fig-c)">⑤ 7×24 On-Call 运维 + 复合稀缺人才成本</text>
  <text x="270" y="279" font-size="11" fill="var(--fig-muted)">懂 GPU + K8s + 分布式的人才昂贵，且必须多人轮值兜底</text>
</svg>`,
        caption: "对着这张冰山图逐项填表，才能把自建 TCO 与 Serverless API 的单 Token 报价拉到同一张天平上。"
      },
      readTip: "左侧原文中嵌入的在线 InferenceCostCalculator 已由顶部本地的 W8 组件接管；精读重点是那张 7 行成本分类表，特别留意「Idle capacity 已经藏在 GPU 账单里，而不是单独一张发票」。",
      pitfall: "别把「团队已经发着工资的工程师」当成零成本——原文明确指出，他们花 8 周搭推理平台意味着少迭代 8 周核心产品与模型效果，这笔机会成本在高速竞争的 AI 赛道里往往比 GPU 发票更贵。"
    },
    {
      anchor: "GPU compute cost",
      title: "GPU 账单里的两个反直觉：贵卡可能更省钱，闲置比单价致命",
      badge: "洋葱第 1 层 · 跨代性价比与有效忙碌卡时",
      md: String.raw`原文用 2026 年 10 月 AWS 美东 Capacity Block 报价直观展现了跨代 GPU 的单价阶梯：

| AWS 实例 | GPU 配置 | 实例时价 | 单卡时价（\$/GPU-h） | 相比 H100 单卡倍率 |
| --- | --- | --- | --- | --- |
| <code>p5.48xlarge</code> | 8×H100 | \$47.76 | **\$5.97** | <code>1.00×</code> |
| <code>p5en.48xlarge</code> | 8×H200 | \$63.16 | **\$7.90** | <code>1.32×</code> |
| <code>p6-b200.48xlarge</code> | 8×B200 | \$113.67 | **\$14.21** | <code>2.38×</code> |

### 反直觉 #1：更贵的新卡，单 Token 反而可能更便宜

B200 时薪是 H100 的 **2.38 倍**，但如果它靠更大的 HBM 容量/带宽与 FP4/FP8 Tensor Core，在你的模型与延迟 SLO 下跑出 **3 倍以上**的有效吞吐，它的**每百万 Token 成本反而比 H100 便宜 20% 以上**！选卡必须比 $\text{时价} \div \text{实测吞吐}$，绝不能只比小时单价。

### 反直觉 #2：利用率暴跌带来的非线性爆炸（Why GPU capacity use matters）

GPU 不管有没有请求都在按秒跳表。拿 **\$5.97/h** 的单张 H100 算一笔「有效忙碌卡时价」账：

- 100% 时间在干活 → **\$5.97 / 忙碌卡时**
- 70% 时间在干活 → **\$8.53 / 忙碌卡时**（+43%）
- 30% 时间在干活 → **\$19.90 / 忙碌卡时**（**3.3×**）
- 5% 时间在干活（典型低频内部工具）→ **\$119.40 / 忙碌卡时**（**20×！**）

这就是为什么「让集群能快扩快缩、甚至缩容到零」和「用 Continuous Batching 填满单卡」通常比换一张便宜 15% 的云厂商显卡省钱得多。`,
      readTip: "左侧 Why GPU capacity use matters 的 4 行小表极具杀伤力——5% 利用率把 $5.97 放大成 $119.40，是拿去说服业务方把低频模型切回 Serverless API 的最佳量化证据。",
      pitfall: "注意原文脚注：表中数字是 2026 年 10 月美东 Capacity Block 快照价，按需价、预留合约（Reserved）和竞价实例（Spot）差价巨大，做真实预算必须拉取最新实盘报价。"
    },
    {
      anchor: "Storage and network cost",
      title: "存储与网络：不只是一张 S3 发票，它还会反噬 GPU 账单",
      badge: "洋葱第 2 层 · 被低估的耦合放大器",
      md: String.raw`单独看对象存储和镜像仓库，费用通常远小于 GPU 账单，但它有一个极隐蔽的**二级放大效应**：

1. **四处花钱的明账**：
   - 模型权重、微调分支与历史回滚版本的对象存储费；
   - 动辄十几 GB、塞满 CUDA/引擎的大镜像仓库存储与拉取费；
   - 新副本拉权重与**跨地域/跨云出网流量费（Egress）**——多开一个区就要多存一份权重、多付一份传输；
   - 为了加速启动而配的高吞吐本地 NVMe / 分布式缓存费用。
2. **反噬 GPU 账单的暗账**：  
   如果图省存储钱用了低吞吐远端盘，导致新副本下载 140 GB 权重需要 3 分钟，你就不得不**长年多养几张热备 GPU 当缓冲区**来扛冷启动——省了几十美元盘费，多烧了几千美元 GPU 钱！而**量化（Quantization）**能同时把权重体积砍半甚至砍到 1/4，一举压缩存储、传输与冷启动三重账单。`,
      readTip: "读左侧最后一段时，重点体会「Storage and network performance also affect GPU cost」这句因果链——架构里很多看似无关的钱袋子其实是联动的。",
      pitfall: "做多云或跨区域容灾时，千万别让不同云上的副本跨公网去拉同一份 S3 权重，出网 Egress 账单和下载耗时都会双双失控，必须在每个目标区域就近缓存权重副本。"
    },
    {
      anchor: "Engineering cost",
      title: "首日上线前的工程账：8 件与「模型效果」毫无关系的重活",
      badge: "洋葱第 3 层 · 建设成本与机会成本",
      md: String.raw`在第一个真实用户请求打进来之前，自建团队要先把 8 块纯底层砖头全砌齐：

1. 抢购并编排稀缺的高端 GPU（常受限于特定可用区配额）；
2. 解决 CUDA 版本、宿主机驱动与容器依赖的地狱级兼容；
3. 配齐并发感知自动扩缩容、并发流控与缩容到零机制；
4. 落地 Prefix Caching、Prefill-Decode 分离等进阶推理优化；
5. 接通前后处理逻辑与业务自定义 API 协议；
6. 搭建覆盖 GPU、引擎与请求链路的观测与故障发现体系；
7. 处理流式 SSE、有状态缓存与缓存感知路由；
8. 为超单卡模型铺设多卡/多机分布式推理集群。

把这 8 件事硬塞进为无状态 Web 设计的通用 K8s 栈里，不仅上线周期拉长，还会造成隐性**机会成本**——核心 AI 工程师去修 NCCL 和镜像拉取超时，就没有精力去微调模型或做能直接变现的产品功能。`,
      readTip: "左侧这 8 条清单可以直接当「自建工作量评估表（WBS）」来用：拿去让团队给每条估人周，再乘以人力成本，往往一算就能冷静下来。",
      pitfall: "最危险的估算方式是「Demo 两天就跑通了，所以上线大概只要两周」。从单机跑通 vLLM 到具备上述 8 项生产级能力，工程量通常是 Demo 的 10 倍以上。"
    },
    {
      anchor: "Maintenance cost",
      title: "维护债与「锁版本悖论」：AI 栈的折旧速度远超传统软件",
      badge: "洋葱第 4 层 · 持续升级的复利负担",
      md: String.raw`传统 Java/Go 微服务框架可以一套版本稳跑三年，但 LLM 生态的迭代节奏是**新模型架构与推理引擎隔月发大版，新 GPU 世代几乎一年一换**。

很多自建团队为了生产可复现、避免依赖炸裂，会把 PyTorch、vLLM、Transformers 死死锁定（Pin）在某个旧版本上。短期省心，长期却触发三重复利债：

- **新模型落地慢半拍**：社区出了性价比翻倍的新开源模型（如新 MoE / 新 Attention 变体），你的旧引擎不支持，得先测兼容、重构镜像、过回归测试；
- **技术债滚雪球**：每跳过两个小版本，下一次大版本升级的破坏性变更就叠成一座大山，越拖越不敢升；
- **业务竞争力掉队**：对手用托管平台或 API 当天就切上了更强更便宜的新模型，你还在排期升级 CUDA 驱动和打安全补丁。`,
      readTip: "左侧 Maintenance cost 精辟点出了「Pinning versions」的双刃剑效应——稳定性和迭代速度在高速演进的推理栈里天然冲突。",
      pitfall: "做 TCO 预算时切忌把工程投入算成「一次性项目费用（One-time CAPEX）」。GPU 驱动升级、CVE 安全补丁、新架构适配和跨代卡迁移，是只要服务活着就永远停不下来的经常性开销（OPEX）。"
    },
    {
      anchor: "Talent cost",
      title: "人才账：全栈「独角兽」稀缺，且 7×24 排班逼出人数下限",
      badge: "洋葱第 5 层 · 最容易被拍脑袋抹掉的一行预算",
      md: String.raw`能独立扛住生产级 LLM 基础设施的人，需要同时跨四个专业深水区：**GPU/CUDA 硬件底层 + Kubernetes 云原生 + ML 推理框架 + 分布式系统**。这种复合背景的工程师在市场上本就极度抢手、薪酬高昂。

更残酷的是**人头数的硬下限**：
- 你不能只招 1 个大神！只要服务背着 **7×24 可用性 SLA**，就必须建立 **On-Call 轮值**，至少需要 2–3 名同样摸透全栈的工程师互为备份，否则一个人休假或离职整个推理平台就陷入单点瘫痪；
- 招聘只是开始，随着新卡、新内核、新引擎不断冒出来，持续培训和留人同样是刚性支出。`,
      readTip: "左侧这段很短但分量极重：把 2–3 名资深 Infra 工程师的年包摊进自建预算后，你会立刻算出自家业务需要达到多大月度 Token 量，才值得养起这支团队。",
      pitfall: "不要指望「让现有的常规 Web SRE 顺手兼管 GPU 推理集群」就能零成本过关——一旦碰到 NVLink 掉卡、XID 硬件报错、KV 驱逐抖动或张量并行死锁，没有系统培训根本无从下手。"
    },
    {
      anchor: "How to reduce inference cost",
      title: "9 大降本杠杆行动表：先灭空转，再榨单卡，最后做采购治理",
      badge: "Diátaxis 查表 · 按 ROI 排序的降本路线图",
      md: String.raw`原文列出的 9 个降本动作如果一拥而上，很容易主次颠倒。按工程实战 ROI 排成三个梯队，优先打最大的出血口：

| 梯队 | 原文降本杠杆 | 怎么省钱 | 什么时候最先做 |
| --- | --- | --- | --- |
| **第一梯队：砍掉白付的闲置费** | **快扩容 & 缩容到零** | 按需开关卡，压缩夜间与低谷空转 | 峰谷比 $> 2.5\times$、夜间流量稀少时 |
| | **非实时任务转离线批处理** | 把评测、摘要、数据清洗挪到低谷/便宜算力跑（填谷） | 存在大量不要求秒回的后台任务时 |
| **第二梯队：榨干每张运行中的卡** | **选对硬件型号与卡数** | 按显存与单位美元吞吐（而非卡时标价）匹配模型 | 选型期、或小模型错配到顶配卡时 |
| | **模型量化（FP8 / INT4）** | 显存减半，2 卡变 1 卡 + 带宽提速 + 加载更快 | 精度评测过关后几乎必做 |
| | **Continuous Batching** | 动态拼批拉高单卡并发吞吐 | 任何在线服务的基础必选项 |
| | **Prefix Caching & KV Offload** | 复用共享长提示词 KV，省掉重复 Prefill | 多轮对话、RAG、固定长 System Prompt 场景 |
| | **Speculative Decoding** | 草稿批量猜 + 一次验证，减少主模型访存步数 | 低并发下追求高速度且有富余算力时 |
| **第三梯队：采购套利与精细化治理** | **多云 / 跨区低价算力** | 哪有便宜又有货的 GPU 就把弹性流量切去哪 | 单云溢价高或高端卡经常缺货时 |
| | **按功能/租户追踪成本** | 靠可观测性抓出烧钱的 Prompt、租户或废旧实验副本 | 团队多业务共享集群、账单说不清去向时 |`,
      readTip: "结合顶部的 W8 沙盘看这张表：先确认你的峰谷比是不是还在 3× 以上——如果是，第一梯队随手省下的钱往往比在第二梯队里死抠 15% 吞吐多出一个量级。",
      pitfall: "降本杠杆之间有耦合约束：比如 Speculative Decoding 在极高并发（已经算力受限）时反而可能因为额外计算拉低总吞吐；量化前必须跑业务核心集评估，防止省了卡费却把函数调用准确率搞崩。"
    },
    {
      anchor: "FAQs",
      title: "两大终极追问：自建何时更划算？价格每年暴跌 13 倍意味着什么？",
      badge: "战略收口 · 盈亏平衡与通缩周期风险",
      md: String.raw`### Q1：自建 LLM 到底比买 API 便宜吗？

**只在「高且平稳的流量（High, steady volume）」下成立。**
- 高稳态量把 GPU 保底费和工程人力摊薄到极低，自建胜出；
- 低量或尖峰流量下，闲置 GPU + 工程/人才成本几乎必然让 API 更省钱。
- 对比的铁律：**同等级模型质量 + 同等级延迟 SLO + 同样的输入/输出 Token 比例 + 真实含闲置利用率 + 加上工程与人才折旧**。

### Q2：LLM 推理成本是在持续下跌吗？为什么？

**是的，而且跌速极其惊人。** 原文引用了两份 2026 年的硬数据：
- **Epoch AI（2026 年 9 月）**：自 2023 年以来，在基准测试上达到**同等 AI 性能水平**的推理成本，大约以 **每年 13 倍（13×/year）** 的惊人速度暴跌！
- **Silicon Data LLM Token Expenditure Index（2026 年 10 月 20 日）**：跨模型按用量加权的综合每百万 Token 支出已降至 **\$0.96**。

四大推手：**更强更高性价比的新硬件 + 更高效的推理引擎 + 开源模型激烈竞争 + 更小尺寸模型追平过去大模型的智能水平**。

**给架构师的隐藏启示：** 在一个单位价格每年腰斩再腰斩的剧烈通缩市场里，**签下 3 年重资产硬件锁定或花半年重金自建僵化架构存在巨大贬值风险**——保持架构灵活、能快速切模型与切新卡，本身就是最强的财务风控。`,
      readTip: "读左侧第二道 FAQ 时，留意把「每年跌 13 倍」和前面「Maintenance cost（锁定版本导致跟不上新模型）」连起来看——价格下跌很大一部分靠的是「换用更小更强的新模型与新卡」，锁死旧栈就吃不到这波红利。",
      pitfall: "别把 Silicon Data 指数（$0.96/1M）直接当成你自家业务的预算基准——它是全市场按用量加权的平均值，如果你的应用全是长输出推理模型（Reasoning models），真实均值会显著高于指数。"
    }
  ],
  checks: [
    {
      q: "一台 $47.76/h 的 8×H100 在满载 10,000 tok/s 时每百万 Token 是 $1.33。如果它每天白天 8 小时跑满、夜间 16 小时几乎空转（综合利用率约 33%），纯 GPU 单价大约会涨到多少？如果还要加上每月 $30,000 的工程与运维人力成本，对最终单价有何影响？",
      a: String.raw`33% 利用率下全天平均吞吐约 $3{,}333\text{ tok/s}$，纯 GPU 成本跳涨约 3 倍至 **约 \$3.98 / 1M tokens**。若加上每月 \$30,000 人力成本（几乎与单节点 \$34,900 的 GPU 月费相当！），总成本接近翻倍，最终真实单价飙升至 **约 \$7.4 / 1M tokens**——这就是为什么只有 1 台节点时自建几乎必亏，必须靠更大集群规模去摊薄人力固定成本。`
    },
    {
      q: "为什么 B200 的每小时租金（$14.21/GPU-h）比 H100（$5.97/GPU-h）贵了 2.38 倍，但在某些大流量生产场景下反而更省钱？",
      a: String.raw`决定经济性的不是「每 GPU 小时租金」，而是「每百万 Token 成本 = 时薪 ÷ 有效吞吐」。只要 B200 在目标延迟 SLO 下凭借更高 HBM 带宽/容量与低精度算力带来的**持续吞吐增幅超过 2.38 倍**（例如达到 3×），它生产每百万 Token 的真实花费就反而低于 H100。`
    },
    {
      q: "某团队为了省对象存储和本地 NVMe 费用，把 140 GB 权重放在跨区慢速存储上。请解释为什么这个「省钱」决定反而可能推高整个集群的 GPU 账单？",
      a: String.raw`慢速跨区存储会拉长新副本的权重下载与冷启动时间（甚至多出跨区 Egress 费用）；为了避免流量突发时等数分钟冷启动导致用户超时，团队被迫**长期多保留额外热备 GPU 当缓冲区**——省下的少量存储费远远抵不上多养闲置 GPU 的高额卡时费。`
    }
  ]
});
