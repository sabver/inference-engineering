window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/inferenceops-and-management.md", {
  title: "InferenceOps 生产治理：从 Day-0 上线到 Day-2 规模化运维",
  enTitle: "InferenceOps and management",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 10,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · Day-2 生产治理清单",
  modelWhy: "原文篇幅精悍，高度浓缩了从 1 个模型上线到 100 个模型跨云治理的 4 根支柱。用 Whole Game 先亮出「Day-2 生产成熟度记分牌」，让你逐项勾选治理能力、亲眼看变更故障率、MTTR 与僵尸 GPU 浪费账单的变化，再逐层剥开每个运维动作的实操要点，远比干背清单记得牢。",
  tldr: String.raw`把第一个 LLM 推上线（Day-0）只是入场券，**Day-2 的 InferenceOps 治理**才决定团队是被救火拖死还是能稳健扩到几十上百个模型：必须依次补齐**标准化 CI/CD 打包发布**、**灰度与自动回滚/故障隔离**、**统一控制面与模型注册表**以及**闲置 GPU 清理与权限审计**四道护城河。`,
  crux: String.raw`很多 AI 团队一周就能跑通线上 Demo，三个月后却陷入「手工改参数导致线上漂移、换个量化版本引发沉默精度崩塌、两台没人认领的 8×H100 僵尸节点空转一个月白烧 $36,000+」的运维泥潭。点击下方记分牌，逐层把 Day-2 治理拼上，看看系统健康度如何逆转。`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务系统与运维" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 延迟指标与告警阈值" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 云上 GPU 选型与成本" },
    { href: "ch/00-what-is-inference-engineering.html", label: "第 0 章 · 什么是推理工程" }
  ],
  glossary: [
    { en: "InferenceOps", zh: "推理运维治理", hint: "面向大规模生产模型持续部署、安全升级、多云管控与成本卫生的工程体系" },
    { en: "Canary deployment", zh: "金丝雀灰度发布", hint: "先切极小比例真实流量到新版本验证延迟与生成质量，无异常再逐步放量" },
    { en: "Blue-green deployment", zh: "蓝绿发布", hint: "同时保留新旧两套完整环境，验证通过后一键切流；回滚极快但临时 GPU 成本翻倍" },
    { en: "Circuit breaker / Load shedding", zh: "熔断与限流降级", hint: "下游模型异常或过载时主动截断/丢弃超额请求，防止局部故障拖垮整个应用" },
    { en: "Model registry", zh: "模型注册表", hint: "统一登记所有模型的部署位置、版本血缘、性能基线、负责人与合规元数据的总账本" },
    { en: "Unified control plane", zh: "统一控制面", hint: "跨云/跨集群用同一套系统完成部署、监控与扩缩，消除多团队孤岛与配置漂移" },
    { en: "Orphaned GPU instances", zh: "僵尸/孤儿 GPU 实例", hint: "实验结束或下线后忘记释放的闲置 GPU 机器，动辄空跑数周甚至数月默默烧钱" }
  ],
  heroViz: {
    type: "scoreboard",
    title: "InferenceOps Day-2 生产成熟度记分牌",
    sub: "从零治理的「手工救火基线」开始，逐项勾选 4 层 InferenceOps 能力，观察故障率、恢复耗时、有效 GPU 利用率与浪费账单的变化。",
    layers: [
      {
        id: "cicd",
        label: "① 标准化模型镜像与 CI/CD 门禁",
        desc: "模型权重 + 推理引擎 + 缓存/量化配置统一代码化评审，自动跑回归质量、延迟与 Token 生成检查",
        on: false
      },
      {
        id: "canary",
        label: "② 金丝雀灰度、自动回滚与故障隔离",
        desc: "渐进切流 + 滚动/蓝绿发布，延迟/精度越线自动回滚，叠加超时、熔断与限流降级",
        on: false
      },
      {
        id: "controlplane",
        label: "③ 统一控制面、模型注册表与多租户配额",
        desc: "单一平台跨云/跨区统一发版与观测，追踪模型归属/版本/合规元数据，杜绝配置漂移",
        on: false
      },
      {
        id: "hygiene",
        label: "④ 闲置 GPU 自动清理、权限审计与成本归因",
        desc: "自动回收僵尸 GPU 实例、低峰缩容、RBAC 变更鉴权与全链路操作审计日志",
        on: false
      }
    ],
    compute: function (s) {
      var cfr = 28 - (s.cicd ? 13 : 0) - (s.canary ? 9 : 0) - (s.controlplane ? 3 : 0) - (s.hygiene ? 1 : 0);
      var mttr = s.canary ? (s.controlplane ? 2 : 4) : (s.cicd ? 22 : 48);
      var gpuUtil = 31 + (s.cicd ? 6 : 0) + (s.canary ? 5 : 0) + (s.controlplane ? 13 : 0) + (s.hygiene ? 20 : 0);
      var wastePct = 42 - (s.hygiene ? 22 : 0) - (s.controlplane ? 10 : 0) - (s.cicd ? 4 : 0);
      var stability = 22 + (s.cicd ? 24 : 0) + (s.canary ? 32 : 0) + (s.controlplane ? 14 : 0) + (s.hygiene ? 6 : 0);
      var auditScore = 15 + (s.cicd ? 20 : 0) + (s.canary ? 15 : 0) + (s.controlplane ? 25 : 0) + (s.hygiene ? 25 : 0);

      var count = (s.cicd ? 1 : 0) + (s.canary ? 1 : 0) + (s.controlplane ? 1 : 0) + (s.hygiene ? 1 : 0);
      var verdict;
      if (count === 0) {
        verdict = "**Day-0 裸奔状态**：靠人工 SSH / 手改配置发版，每次升级都像拆炸弹（变更故障率 28%，手动排障近 1 小时），且大量实验期僵尸 GPU 默默吞噬超过 40% 预算。";
      } else if (count < 4) {
        var missing = [];
        if (!s.cicd) missing.push("缺 CI/CD 回归与延迟门禁（坏镜像仍会流入线上）");
        if (!s.canary) missing.push("缺灰度与自动回滚（一次异常即波及全量用户）");
        if (!s.controlplane) missing.push("缺统一控制面与注册表（超过 10 个模型后配置漂移失控）");
        if (!s.hygiene) missing.push("缺闲置 GPU 清理与权限审计（僵尸卡继续烧钱且变更难溯源）");
        verdict = "已建成 **" + count + " / 4** 层治理，但仍有明显短板：" + missing.join("；") + "。";
      } else {
        verdict = "**Day-2 成熟生产态**：变更故障率压到 **2%**、异常 **2 分钟内自动回滚**、GPU 有效利用率拉升至 **75%**，闲置浪费缩减到 6%，团队终于能把精力从半夜救火转回模型与业务创新。";
      }

      return {
        metrics: [
          { label: "变更引发故障率", value: cfr + "%", tone: cfr <= 6 ? "good" : (cfr <= 15 ? "warn" : "bad") },
          { label: "故障恢复 MTTR", value: mttr + " min", tone: mttr <= 5 ? "good" : (mttr <= 25 ? "warn" : "bad") },
          { label: "有效 GPU 利用率", value: gpuUtil + "%", tone: gpuUtil >= 65 ? "good" : (gpuUtil >= 45 ? "warn" : "bad") },
          { label: "闲置/僵尸算力浪费", value: wastePct + "%", tone: wastePct <= 10 ? "good" : (wastePct <= 24 ? "warn" : "bad") }
        ],
        bars: [
          { label: "线上稳定性指数", pct: stability, text: stability + " 分", tone: stability >= 80 ? "good" : (stability >= 50 ? "accent" : "bad") },
          { label: "GPU 有效利用率", pct: gpuUtil, text: gpuUtil + "%", tone: gpuUtil >= 65 ? "good" : (gpuUtil >= 45 ? "warn" : "bad") },
          { label: "合规与审计就绪度", pct: auditScore, text: auditScore + " 分", tone: auditScore >= 80 ? "good" : (auditScore >= 50 ? "accent" : "warn") }
        ],
        verdict: verdict
      };
    },
    caption: "生产真相：没有④资源卫生，前三层做得再稳也会被僵尸 GPU 烧穿预算；没有①②发布护盾，每次换模型权重都在拿线上 SLA 赌博。"
  },
  sections: [
    {
      anchor: "Standardized deployment workflows",
      title: "洋葱第 1 层：把「玄学手工上线」变成可重复的 CI/CD 与灰度发布",
      badge: "Day-0 → Day-1 · 标准化交付流水线",
      md: String.raw`传统后端团队早就告别了手工拷包上线，但很多 AI 团队发模型时还在「本地改完启动脚本 → 手动改 K8s YAML → 祈祷不 OOM」。原文第一层就瞄准这个乱象：

1. **面向模型的 CI/CD 流水线**：
   - 把**模型权重版本、推理引擎镜像、基础设施参数（GPU 配额、KV 缓存与量化配置）**放进同一条代码评审与自动化流水线；
   - 发版前强制自动跑**回归测试、TTFT/ITL 延迟基准、Token 生成质量检查**，确保任何工程师都能可重复、可审计地安全交付，不再靠某个核心同学「人肉救火」。
2. **两种渐进式发布策略怎么选**：

| 发布策略 | 工作方式 | 回滚速度 | 额外 GPU 成本 | LLM 推理实战建议 |
|---|---|---|---|---|
| **金丝雀（Canary）** | 先切 $1\%\text{–}5\%$ 真实流量到新版本，观察延迟/错误/质量无异常再放量 | 秒级（路由切回 0%） | **极低**（只需少量新副本） | **大参数模型首选**：GPU 昂贵且紧缺时最省卡 |
| **蓝绿（Blue-Green）** | 新旧两套完整生产环境同时在线，验证通过后瞬间全量切换 | **瞬时**（切回旧环境） | **翻倍**（切换期需 2× GPU） | 适合中小模型或对零抖动切换要求极高且预算充足场景 |`,
      viz: {
        type: "svg",
        title: "InferenceOps Day-0 到 Day-2 生产运维闭环图",
        sub: "顶行解决「怎么安全发出去」，底行解决「规模化后怎么管得住、不烧冤枉钱」，红线代表指标越线时的自动熔断与回滚。",
        svg: `<svg viewBox="0 0 640 278" role="img" aria-label="InferenceOps Day-0 到 Day-2 生产运维闭环图：包含 CI/CD、灰度发布、故障隔离自动回滚、资源卫生清理与统一控制面">
          <defs>
            <marker id="io-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
            <marker id="io-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
            </marker>
            <marker id="io-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
            </marker>
          </defs>
          <text x="24" y="22" font-size="11" font-weight="600" fill="var(--fig-a)">Day-0 / Day-1 · 标准化发布与安全护盾</text>
          <rect x="20" y="34" width="174" height="76" rx="9" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
          <text x="107" y="56" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">① 模型 CI/CD 门禁</text>
          <text x="107" y="76" text-anchor="middle" font-size="11" fill="var(--fig-ink)">权重+引擎+KV配置打包</text>
          <text x="107" y="95" text-anchor="middle" font-size="11" fill="var(--fig-muted)">自动回归/延迟/生成检测</text>
          <line x1="196" y1="72" x2="226" y2="72" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#io-arr)"/>
          <rect x="232" y="34" width="176" height="76" rx="9" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.6"/>
          <text x="320" y="56" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">② 渐进式发布</text>
          <text x="320" y="76" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Canary 灰度 / Blue-Green</text>
          <text x="320" y="95" text-anchor="middle" font-size="11" fill="var(--fig-muted)">滚动替换 + 预热就绪验证</text>
          <line x1="410" y1="72" x2="440" y2="72" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#io-arr)"/>
          <rect x="446" y="34" width="174" height="76" rx="9" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.6"/>
          <text x="533" y="56" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">③ 线上护盾与容错</text>
          <text x="533" y="76" text-anchor="middle" font-size="11" fill="var(--fig-ink)">延迟/精度实时告警</text>
          <text x="533" y="95" text-anchor="middle" font-size="11" fill="var(--fig-muted)">超时 · 熔断 · 限流降级</text>
          <path d="M 498 112 C 498 138, 356 138, 356 114" fill="none" stroke="var(--fig-bad)" stroke-width="1.8" stroke-dasharray="5 3" marker-end="url(#io-arr-b)"/>
          <text x="427" y="144" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">异常越线 → 自动回滚 + 审计留痕</text>
          <line x1="566" y1="112" x2="566" y2="162" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#io-arr-g)"/>
          <text x="618" y="146" text-anchor="end" font-size="11" fill="var(--fig-good)">稳态运行 ↓</text>
          <text x="24" y="264" font-size="11" font-weight="600" fill="var(--fig-good)">Day-2 · 规模化集中治理与成本卫生（反哺下一轮迭代）</text>
          <rect x="446" y="168" width="174" height="76" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="533" y="190" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">④ 资源卫生与审计</text>
          <text x="533" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">自动清理僵尸/闲置 GPU</text>
          <text x="533" y="229" text-anchor="middle" font-size="11" fill="var(--fig-muted)">RBAC 鉴权 + 变更审计日志</text>
          <line x1="444" y1="206" x2="414" y2="206" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#io-arr-g)"/>
          <rect x="232" y="168" width="176" height="76" rx="9" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="320" y="190" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">⑤ 统一控制面与注册表</text>
          <text x="320" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">多团队/多云/多区统一编排</text>
          <text x="320" y="229" text-anchor="middle" font-size="11" fill="var(--fig-muted)">版本血缘 · 归属 · 合规元数据</text>
          <path d="M 230 206 L 107 206 L 107 114" fill="none" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#io-arr-g)"/>
          <text x="158" y="198" text-anchor="middle" font-size="11" fill="var(--fig-good)">基线反馈与下一轮发布</text>
        </svg>`,
        caption: "把 5 个方块连成闭环，才能让「换一次模型量化参数」和「发一次普通 Web 代码」一样平淡无奇。"
      },
      readTip: "读左侧这一节时重点记下 CI/CD 里针对 LLM 特有的校验项：latency + token generation checks（光靠 HTTP 200 状态码完全拦不住模型开始输出乱码或死循环！）。",
      pitfall: "很多团队给模型做了 CI 却漏了「推理配置（caching / quantization / max_model_len）」的版本化——结果模型权重没变，某人手工改小了 KV 显存比例导致并发雪崩，回滚代码都没用。"
    },
    {
      anchor: "Safe updates and fault tolerance",
      title: "洋葱第 2 层：变更不断线，单点出事绝不连累全站",
      badge: "Day-1 韧性 · 回滚与爆炸半径封锁",
      md: String.raw`上线之后，调优、修 Bug、切新模型权重会成为每周常态。原文给线上变更装了三层安全气囊：

1. **滚动更新（Rolling updates）**：逐个副本替换并在切入流量前完成就绪校验，避免整站停服。**LLM 专属提醒**：大模型冷启动拉权重、编图（CUDA Graph）往往要 $1\text{–}5$ 分钟，就绪探针必须等真实预热推理通过后再放流量，并控制好最大不可用副本数（<code>maxUnavailable</code>）。
2. **自动回滚与告警（Automatic rollback & alerting）**：一旦线上监控捕获到**延迟尖峰、精度/质量下滑或超时激增**，系统不应傻等值班工程师半夜爬起来点按钮，而应立即触发三连击：**推送告警 → 自动切回上一稳定版本或路由配置 → 写审计日志供事后复盘**。
3. **故障隔离（Fault isolation）**：单个模型崩溃绝不能把主应用拖垮。必须把经典分布式护城河搬进推理调用链：**有界重试（Retries）、严格超时（Timeouts）、熔断器（Circuit breakers）和过载限流丢弃（Load shedding）**——宁可优雅降级或快速拒绝 $5\%$ 超额流量，也不要让排队雪崩把 $100\%$ 用户全部拖死。`,
      readTip: "左侧最后一条点出了四个经典防御原语（retries, timeouts, circuit breakers, load shedding），在复合 AI 流水线和多模型 Agent 场景里缺一不可。",
      pitfall: "「无节制重试（Retry Storm）」是把局部慢推理放大成全站宕机的头号帮凶：推理超时后如果客户端立刻疯狂重试 3 次，会让本就打满的 GPU 队列瞬间膨胀 $4\times$，必须叠加指数退避与熔断上限。"
    },
    {
      anchor: "Centralized management at scale",
      title: "洋葱第 3 层：从 3 个模型扩到 100 个模型，如何不陷入失控？",
      badge: "Day-2 规模化 · 打破团队孤岛与配置漂移",
      md: String.raw`3 个模型靠几个脚本和一张表格就能管；当公司扩到**几十上百个模型、横跨多个业务团队与多套云环境**时，手工管理会断崖式崩塌——没人知道线上到底跑着哪些模型、谁负责、用了什么合规数据、美东和欧洲的配置是不是早就漂移了。

原文给出了规模化治理的「三件套」：
- **模型注册表与全生命周期台账（Model registry & lifecycle tracking）**：一眼查清三笔账——① **什么模型部署在哪里、由谁部署**；② **版本演进历史与实测性能基线**；③ **归属人（Ownership）与合规元数据**。
- **统一控制面（Unified control plane）**：用同一套平台完成跨云、跨环境的部署、监控与弹性伸缩，终结每个业务线各自造一套「野路子推理集群」的孤岛局面。
- **多区与多云协同发布（Multi-region & multi-cloud support）**：统一编排跨地理区域的灰度推进，从根源上消除**环境间配置漂移（Drift）**。`,
      readTip: "注意作者把「ownership and compliance metadata（归属人与合规元数据）」放进了模型注册表——这看似是行政字段，却是半夜出事故能第一时间找到人、以及砍掉废弃模型前敢不敢下线的唯一依据。",
      pitfall: "没有明确 Owner 和到期时间（TTL）的模型服务，90% 会在原作者转岗或实验结束后变成「谁也不敢关、天天在烧卡」的永久幽灵服务。"
    },
    {
      anchor: "Cost control and resource hygiene",
      title: "洋葱第 4 层：清理「僵尸 GPU」与锁死生产变更权限",
      badge: "Day-2 成本卫生 · 堵住最大隐形出血口",
      md: String.raw`原文最后一节虽然只有短短两条，却直戳绝大多数 AI 基础设施团队最痛的钱包伤口——算一笔具体账就触目惊心：

假设某业务线做完压测后忘了释放 **2 台 8×H100 节点**（按常见按需价约 $\$25/\text{小时/节点}$ 估算），它们静静空跑 1 个月烧掉的冤枉钱是：
$$\text{月度僵尸浪费} = 2 \times \$25/\text{hr} \times 730\text{ hr} = \$36{,}500/\text{月}$$
原文直言：**孤儿/僵尸 GPU 实例空跑几周甚至几个月在业界司空见惯！** 必须靠制度加自动化双管齐下：

1. **闲置 GPU 自动清理（Idle GPU cleanup）**：基于真实请求量与显存活跃度设定自动缩容到零（Scale-to-Zero）或闲置超时回收策略，把无人认领或长期低利用率的实验/影子实例自动清理掉。
2. **权限控制与审计日志（Access control & audit logs）**：生产模型变更必须经过严格的 RBAC 鉴权，杜绝任何人直接改线上配置；**每一次发版、扩缩、切流和回滚全量落审计日志**，既满足金融/政企合规检查，也让线上事故复盘有据可查。`,
      readTip: "这短短 8 行字是给技术管理者和平台负责人看的「立竿见影降本项」——上线一套自动清理僵尸卡 + 归属人告警脚本，往往第一周省下来的 GPU 费就能抵掉半个平台团队的工资。",
      pitfall: "对延迟敏感的在线核心生产模型，切忌一刀切开启「闲置 5 分钟缩容到零」——冷启动拉模型动辄数分钟会把下一个真实用户直接超时干掉！正确做法是：测试/离线/长尾低频模型积极缩零与自动回收，核心在线服务保留最小热副本 + 弹性扩缩。"
    }
  ],
  checks: [
    {
      q: "同样是零停机发布，为什么对 70B+ 超大参数 LLM，实战中往往优先用金丝雀（Canary）而不是蓝绿（Blue-Green）发布？",
      a: String.raw`因为蓝绿发布要求在验证与切换窗口内**同时运行两套完整的生产环境**，对于动辄占用几十上百张 H100/B200 的大参数 LLM 集群来说，GPU 成本与配额需求瞬间翻倍，很多时候云上根本开不出双倍卡；而金丝雀只需额外起极少量新版本副本接 $1\%\text{–}5\%$ 流量即可完成真实延迟与生成质量验证。`
    },
    {
      q: "为什么在 LLM 服务的 CI/CD 里，光检查「接口返回 HTTP 200 且吞吐达标」是远远不够的？",
      a: String.raw`LLM 的大量生产事故属于**沉默退化（Silent degradation）**：例如量化参数误配、Tokenizer 版本不匹配或 Chat Template 改动后，服务依然稳定返回 HTTP 200 且速度飞快，但生成的 Token 质量暴跌、输出乱码或反复复读。因此原文强调 CI 必须包含**回归质量与 Token 生成检查**以及**延迟基准校验**。`
    },
    {
      q: "公司 GPU 月账单突然涨了 40%，但业务 QPS 几乎没变。按照本文 Day-2 治理框架，你最先排查哪三件事？",
      a: String.raw`① **查僵尸/孤儿 GPU 实例**：结合模型注册表与真实 QPS/显存指标，找出压测、灰度或旧版本遗留未销毁的长期空转机器；② **查变更审计日志**：排查是否有未经审批的配置改动（如调高最小副本数、误开蓝绿未清理旧环境或关闭自动缩容）；③ **查归属人与配额隔离**：定位是哪个团队/实验环境突破了预算配额，补齐自动回收与 RBAC 护栏。`
    }
  ]
});
