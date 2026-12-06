window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/distributed-inference.md", {
  title: "分布式推理架构演进：从单卡到跨节点生产集群",
  enTitle: "Distributed inference",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 13,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "OSTEP · 瓶颈驱动的架构取舍",
  modelWhy: "原文把分布式推理拆成「宏观部署拓扑 + 微观并行优化」两张网，又列举了 4 个动因、4 类挑战和 3 层组件。如果平铺直叙地背概念，极易迷失；最有效的读法是跟着一套真实线上服务，从 v0 单卡一路打怪升级到 v3 跨节点 PD 分离集群，看清每一层复杂度到底是在给哪道物理天花板擦屁股。",
  tldr: String.raw`分布式推理不是「多买几张 GPU 挂到负载均衡后面」那么简单，而是由**宏观层**（在哪算：多区/多云/异构 GPU 池）与**微观层**（怎么算得快：并行切分、PD 分离、KV 卸载、前缀感知路由）咬合而成的系统工程；每提升一个量级的容量与容错，你都必须用**网络带宽、状态一致性与可观测性**来买单。`,
  crux: String.raw`假设我们要把一个 70B 级线上服务（FP8 权重 $\approx 70\text{ GB}$）推到高并发、长上下文、99.95% 可用性：单张 80 GB GPU 塞完权重后仅剩约 $10\text{ GB}$ 给 KV Cache，并发 4 路长对话就触发排队或 OOM。你的架构每跨过一道瓶颈，下一步一定会撞上什么新墙？`,
  related: [
    { href: "ch/12-parallelism.html", label: "第 12 章 · 分布式并行" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务系统" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 内存管理" },
    { href: "ch/09-batching.html", label: "第 9 章 · 批处理与调度" }
  ],
  glossary: [
    { en: "Macro-level distributed inference", zh: "宏观分布式推理", hint: "决定「在哪算」：跨区域、多云/NeoCloud、混合云与异构 GPU 池的全局编排" },
    { en: "Micro-level distributed inference", zh: "微观分布式推理", hint: "决定「怎么算得快」：模型并行、PD 分离、KV 卸载与前缀感知路由" },
    { en: "Prefill–decode disaggregation", zh: "Prefill-Decode 分离", hint: "把算力密集的 Prefill 和带宽密集的 Decode 拆到不同 GPU 池，消除互相阻塞" },
    { en: "KV cache offloading", zh: "KV Cache 卸载", hint: "把历史 KV Cache 移到 CPU 内存或远端存储，缓解显存压力并跨轮次复用" },
    { en: "Prefix-aware routing", zh: "前缀感知路由", hint: "把共享长提示前缀的请求优先打给已缓存对应 KV 的副本，避免重复 Prefill" },
    { en: "Single point of failure (SPOF)", zh: "单点故障", hint: "任何一张卡、一台机或一个可用区挂掉即导致整个服务不可用的脆弱结构" },
    { en: "Configuration drift", zh: "配置漂移", hint: "多集群/多环境经手工修改后参数逐渐不一致，导致扩缩容与线上行为不可预测" }
  ],
  heroViz: {
    type: "stepper",
    title: "推理集群 4 阶段演进步进器：v0 单卡 → v3 跨节点 PD 分离",
    sub: "逐阶切换，观察每一步打破了哪道单机瓶颈，又同步引入了哪种网络、状态或运维新债务。",
    steps: [
      {
        label: "v0 · 单卡基线",
        svg: `<svg viewBox="0 0 640 210" role="img" aria-label="v0 单卡基线架构：权重占满绝大部分显存，请求排队且存在单点故障">
          <defs>
            <marker id="di-s0-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
            </marker>
          </defs>
          <rect x="20" y="34" width="136" height="142" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
          <text x="88" y="60" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">线上并发流量</text>
          <rect x="36" y="76" width="104" height="22" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="88" y="91" text-anchor="middle" font-size="11" fill="var(--fig-a)">Req 1..4 (运行)</text>
          <rect x="36" y="106" width="104" height="22" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="88" y="121" text-anchor="middle" font-size="11" fill="var(--fig-warn)">Req 5..20 (排队)</text>
          <text x="88" y="156" text-anchor="middle" font-size="11" fill="var(--fig-muted)">尖峰直接超时</text>
          <line x1="158" y1="105" x2="206" y2="105" stroke="var(--fig-muted)" stroke-width="2" marker-end="url(#di-s0-arr)"/>
          <rect x="212" y="24" width="246" height="162" rx="10" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="2"/>
          <text x="335" y="48" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">1× H100 80GB（单机单卡）</text>
          <rect x="230" y="64" width="174" height="58" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="317" y="90" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">70B FP8 权重 (~70 GB)</text>
          <text x="317" y="108" text-anchor="middle" font-size="11" fill="var(--fig-muted)">显存直接吃掉 87.5%</text>
          <rect x="410" y="64" width="32" height="58" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="426" y="97" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">KV</text>
          <text x="335" y="146" text-anchor="middle" font-size="11" fill="var(--fig-bad)">剩余 ~10 GB KV：4 路 8K 即见顶</text>
          <text x="335" y="168" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Prefill 与 Decode 互相抢算力</text>
          <rect x="484" y="46" width="136" height="118" rx="10" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="5 4"/>
          <text x="552" y="76" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-bad)">故障域 = 100%</text>
          <text x="552" y="102" text-anchor="middle" font-size="11" fill="var(--fig-ink)">GPU ECC 报错或</text>
          <text x="552" y="120" text-anchor="middle" font-size="11" fill="var(--fig-ink)">宿主机重启</text>
          <text x="552" y="144" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">全站直接中断</text>
        </svg>`,
        metrics: [
          { label: "单副本容量", value: "≤70B FP8 / 4路8K", tone: "bad" },
          { label: "容错能力", value: "零容错 (SPOF)", tone: "bad" },
          { label: "网络通信税", value: "0 ms (片内)", tone: "good" },
          { label: "运维复杂度", value: "极低 (单进程)", tone: "good" }
        ],
        bars: [
          { label: "模型与并发容量", pct: 18, text: "1× 基线", tone: "bad" },
          { label: "高可用韧性", pct: 10, text: "单点即挂", tone: "bad" },
          { label: "网络/运维开销", pct: 12, text: "极简", tone: "good" }
        ],
        note: String.raw`**起点诊断**：没有网络通信税，调试最爽；但**显存墙、吞吐墙、单点故障墙**三座大山同时压顶。只要模型超过单卡显存或并发略微抖动，系统立刻雪崩。`
      },
      {
        label: "v1 · 单机多卡 TP",
        svg: `<svg viewBox="0 0 640 218" role="img" aria-label="v1 单机多卡张量并行架构：权重均摊到 4 卡释放大 KV 空间，但存在 NVLink All-Reduce 同步且仍为单机故障域">
          <defs>
            <marker id="di-s1-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
          </defs>
          <rect x="20" y="68" width="96" height="76" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
          <text x="68" y="100" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">单机入口</text>
          <text x="68" y="120" text-anchor="middle" font-size="11" fill="var(--fig-muted)">大批量并发</text>
          <line x1="118" y1="106" x2="148" y2="106" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#di-s1-arr)"/>
          <rect x="154" y="20" width="322" height="178" rx="10" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.8"/>
          <text x="315" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">单节点 4× H100（TP=4 张量并行）</text>
          <rect x="170" y="54" width="66" height="82" rx="6" fill="var(--fig-surface)" stroke="var(--fig-a)"/>
          <text x="203" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">GPU 0</text>
          <rect x="176" y="82" width="54" height="18" rx="3" fill="var(--accent-soft)"/>
          <text x="203" y="95" text-anchor="middle" font-size="11" fill="var(--fig-a)">W/4</text>
          <rect x="176" y="104" width="54" height="24" rx="3" fill="var(--done-soft)"/>
          <text x="203" y="120" text-anchor="middle" font-size="11" fill="var(--fig-good)">大KV</text>
          <rect x="245" y="54" width="66" height="82" rx="6" fill="var(--fig-surface)" stroke="var(--fig-a)"/>
          <text x="278" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">GPU 1</text>
          <rect x="251" y="82" width="54" height="18" rx="3" fill="var(--accent-soft)"/>
          <text x="278" y="95" text-anchor="middle" font-size="11" fill="var(--fig-a)">W/4</text>
          <rect x="251" y="104" width="54" height="24" rx="3" fill="var(--done-soft)"/>
          <text x="278" y="120" text-anchor="middle" font-size="11" fill="var(--fig-good)">大KV</text>
          <rect x="320" y="54" width="66" height="82" rx="6" fill="var(--fig-surface)" stroke="var(--fig-a)"/>
          <text x="353" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">GPU 2</text>
          <rect x="326" y="82" width="54" height="18" rx="3" fill="var(--accent-soft)"/>
          <text x="353" y="95" text-anchor="middle" font-size="11" fill="var(--fig-a)">W/4</text>
          <rect x="326" y="104" width="54" height="24" rx="3" fill="var(--done-soft)"/>
          <text x="353" y="120" text-anchor="middle" font-size="11" fill="var(--fig-good)">大KV</text>
          <rect x="395" y="54" width="66" height="82" rx="6" fill="var(--fig-surface)" stroke="var(--fig-a)"/>
          <text x="428" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">GPU 3</text>
          <rect x="401" y="82" width="54" height="18" rx="3" fill="var(--accent-soft)"/>
          <text x="428" y="95" text-anchor="middle" font-size="11" fill="var(--fig-a)">W/4</text>
          <rect x="401" y="104" width="54" height="24" rx="3" fill="var(--done-soft)"/>
          <text x="428" y="120" text-anchor="middle" font-size="11" fill="var(--fig-good)">大KV</text>
          <rect x="170" y="148" width="291" height="34" rx="6" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
          <text x="315" y="169" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">NVLink 900 GB/s · 每层 2 次 All-Reduce 同步</text>
          <rect x="496" y="42" width="124" height="132" rx="10" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
          <text x="558" y="70" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">新瓶颈浮现</text>
          <text x="558" y="96" text-anchor="middle" font-size="11" fill="var(--fig-ink)">1. 仍为单机 SPOF</text>
          <text x="558" y="118" text-anchor="middle" font-size="11" fill="var(--fig-ink)">2. 1张卡挂=4卡全挂</text>
          <text x="558" y="140" text-anchor="middle" font-size="11" fill="var(--fig-ink)">3. 吞吐卡死在单机</text>
        </svg>`,
        metrics: [
          { label: "KV 可用显存", value: "10 GB → ~250 GB", tone: "good" },
          { label: "单请求 ITL", value: "显存带宽近 4× 提速", tone: "good" },
          { label: "故障爆炸半径", value: "单卡坏连累整机", tone: "warn" },
          { label: "通信依赖", value: "强依赖机内 NVLink", tone: "warn" }
        ],
        bars: [
          { label: "模型与并发容量", pct: 48, text: "放得下 70B+", tone: "accent" },
          { label: "高可用韧性", pct: 18, text: "仍无副本冗余", tone: "bad" },
          { label: "网络/运维开销", pct: 32, text: "机内 All-Reduce", tone: "warn" }
        ],
        note: String.raw`**v0 → v1 演化 Diff**：用单机多卡张量并行（TP）砸碎了「模型装不下 + KV 显存不够」的墙，但 **TP 把 4 张卡绑成了命运共同体**——任意一张卡掉线整组推理即崩，且并发流量再翻倍也无法靠单机撑住。`
      },
      {
        label: "v2 · 多副本 + KV 路由",
        svg: `<svg viewBox="0 0 640 226" role="img" aria-label="v2 多副本与前缀感知路由架构：水平扩展吞吐并隔离单副本故障，但需管理跨副本 KV 状态亲和">
          <defs>
            <marker id="di-s2-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
            </marker>
            <marker id="di-s2-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
          </defs>
          <rect x="20" y="74" width="104" height="76" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
          <text x="72" y="102" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">多租户请求</text>
          <text x="72" y="122" text-anchor="middle" font-size="11" fill="var(--fig-muted)">含共享系统前缀</text>
          <line x1="126" y1="112" x2="156" y2="112" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#di-s2-arr2)"/>
          <rect x="162" y="42" width="152" height="142" rx="10" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="2"/>
          <text x="238" y="68" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">状态感知路由器</text>
          <text x="238" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">· KV 前缀哈希索引</text>
          <text x="238" y="112" text-anchor="middle" font-size="11" fill="var(--fig-ink)">· 实时队列深度/显存</text>
          <text x="238" y="132" text-anchor="middle" font-size="11" fill="var(--fig-ink)">· 健康检查自动摘流</text>
          <text x="238" y="160" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">替代朴素 Round-Robin</text>
          <path d="M 316 82 C 344 82, 344 50, 372 50" fill="none" stroke="var(--fig-good)" stroke-width="2.2" marker-end="url(#di-s2-arr)"/>
          <path d="M 316 112 L 372 112" fill="none" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#di-s2-arr2)"/>
          <path d="M 316 144 C 344 144, 344 176, 372 176" fill="none" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="4 4"/>
          <rect x="378" y="24" width="242" height="52" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
          <text x="499" y="46" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Replica A (4×H100) · 命中 Prefix KV</text>
          <text x="499" y="64" text-anchor="middle" font-size="11" fill="var(--fig-ink)">跳过重复 Prefill，TTFT 大降</text>
          <rect x="378" y="88" width="242" height="52" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="499" y="110" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Replica B (4×H100) · 低负载分流</text>
          <text x="499" y="128" text-anchor="middle" font-size="11" fill="var(--fig-ink)">承接新会话与突发流量</text>
          <rect x="378" y="152" width="242" height="52" rx="8" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="5 4"/>
          <text x="499" y="174" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">Replica C · 故障已隔离摘除</text>
          <text x="499" y="192" text-anchor="middle" font-size="11" fill="var(--fig-muted)">服务不中断，仅局部缓存重建</text>
        </svg>`,
        metrics: [
          { label: "水平吞吐扩展", value: "近线性随副本增长", tone: "good" },
          { label: "节点容错", value: "单机故障自动摘流", tone: "good" },
          { label: "状态管理难度", value: "需跟踪跨副本 KV 亲和", tone: "warn" },
          { label: "长短请求干扰", value: "同副本内 P/D 仍互抢", tone: "warn" }
        ],
        bars: [
          { label: "模型与并发容量", pct: 78, text: "水平弹性扩容", tone: "good" },
          { label: "高可用韧性", pct: 74, text: "单机故障无感", tone: "good" },
          { label: "网络/运维开销", pct: 56, text: "状态路由+监控", tone: "warn" }
        ],
        note: String.raw`**v1 → v2 演化 Diff**：多副本水平扩展解决了吞吐与单机容灾，前缀感知路由避免 Round-Robin 把同一会话打散造成 KV 反复重算。但此时**长 Prompt 的 Prefill 仍会在副本内部卡住正在吐字的 Decode**，且超大上下文会撑爆单副本显存。`
      },
      {
        label: "v3 · 跨节点 + PD 分离",
        svg: `<svg viewBox="0 0 640 236" role="img" aria-label="v3 跨节点分布式与 Prefill-Decode 分离架构：异构分工、RDMA 传输 KV、统一控制面实现跨区容灾与观测">
          <defs>
            <marker id="di-s3-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
            <marker id="di-s3-kv" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-warn)"/>
            </marker>
          </defs>
          <rect x="20" y="34" width="114" height="110" rx="10" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.8"/>
          <text x="77" y="64" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">全局调度层</text>
          <text x="77" y="88" text-anchor="middle" font-size="11" fill="var(--fig-ink)">多区/多云路由</text>
          <text x="77" y="108" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SLO 与成本选址</text>
          <text x="77" y="128" text-anchor="middle" font-size="11" fill="var(--fig-muted)">跨区无缝容灾</text>
          <line x1="136" y1="88" x2="164" y2="88" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#di-s3-arr)"/>
          <rect x="170" y="24" width="166" height="126" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.8"/>
          <text x="253" y="48" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Prefill 专享池</text>
          <text x="253" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">算力密集型 GPU</text>
          <text x="253" y="90" text-anchor="middle" font-size="11" fill="var(--fig-ink)">独立扩缩压低 TTFT</text>
          <rect x="186" y="104" width="134" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="253" y="124" text-anchor="middle" font-size="11" fill="var(--fig-muted)">+ 远端/CPU KV 卸载</text>
          <line x1="338" y1="88" x2="432" y2="88" stroke="var(--fig-warn)" stroke-width="2.4" marker-end="url(#di-s3-kv)"/>
          <text x="385" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">RDMA / IB</text>
          <text x="385" y="106" text-anchor="middle" font-size="11" fill="var(--fig-warn)">KV 迁移</text>
          <rect x="438" y="24" width="182" height="126" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>
          <text x="529" y="48" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Decode 专享池</text>
          <text x="529" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">高带宽/高显存配比</text>
          <text x="529" y="90" text-anchor="middle" font-size="11" fill="var(--fig-ink)">稳定高批大小保 ITL</text>
          <rect x="454" y="104" width="150" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="529" y="124" text-anchor="middle" font-size="11" fill="var(--fig-good)">不再被长 Prompt 卡顿</text>
          <rect x="20" y="170" width="600" height="46" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
          <text x="320" y="190" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">统一编排 · 自动扩缩容 · 端到端 TTFT/ITL 观测 · 多租户成本归因</text>
          <text x="320" y="207" text-anchor="middle" font-size="11" fill="var(--fig-bad)">代价：强依赖高速互联（IB/RoCE），编排与全链路排障复杂度跃升</text>
        </svg>`,
        metrics: [
          { label: "TTFT / ITL 解耦", value: "P/D 各自独立达标", tone: "good" },
          { label: "跨区容灾与成本", value: "异构选卡 + 跨区容灾", tone: "good" },
          { label: "互联带宽门槛", value: "依赖 IB/RDMA 低抖动", tone: "bad" },
          { label: "工程投入", value: "平台级编排与观测", tone: "bad" }
        ],
        bars: [
          { label: "模型与并发容量", pct: 98, text: "百万级并发可扩展", tone: "good" },
          { label: "高可用韧性", pct: 95, text: "跨节点+跨区韧性", tone: "good" },
          { label: "网络/运维开销", pct: 90, text: "最高（慎防过度设计）", tone: "bad" }
        ],
        note: String.raw`**v2 → v3 演化 Diff**：把 Prefill 与 Decode 拆成异构专享池并辅以 KV 卸载和全局调度，彻底解耦 TTFT 与 ITL；但此时**网络互联取代算力成为首要瓶颈**，若无成熟控制面与观测体系，运维复杂度会反噬性能收益。`
      }
    ],
    caption: "Build-to-Understand 铁律：永远只在当前版本撞到真实业务上限时，才向下一阶段演化，不要一上来就造 v3 宇宙飞船。"
  },
  sections: [
    {
      anchor: "Understanding distributed inference",
      title: "先画清两层坐标系：宏观「在哪算」vs 微观「怎么算」",
      badge: "演进坐标 · 消除概念混战",
      md: String.raw`工程师聊「分布式推理」时经常鸡同鸭讲——架构师脑子里是「美东+欧洲双活容灾」，而推理内核工程师脑子里是「8 卡 TP + Prefill-Decode 分离」。原文开篇一针见血地切了两刀，把它们分到两个正交层次：

| 层次 | 核心问题 | 典型技术手段 | 决定什么指标 |
|---|---|---|---|
| **宏观层（Macro）** | 推理**跑在哪里**？ | 跨地理区域多副本、异构 GPU 集群、多云/NeoCloud 与本地机房混合编排 | 跨洲 RTT、数据合规、大区级故障域、GPU 供货与采购价 |
| **微观层（Micro）** | 单请求/单批次**怎么拆开算**？ | PD 分离、KV Cache 卸载、前缀感知路由、TP/PP/EP 并行切分 | 单机/单集群吞吐、TTFT 与 ITL、显存利用率、单位 Token 成本 |

理想的生产级分布式推理系统，会把宏观上散落各处的异构算力**抽象成一层统一的逻辑服务面（one logical serving layer）**，让上层业务只管发请求，底层同时完成跨区选址与微观高效执行。`,
      viz: {
        type: "svg",
        title: "宏观调度层 × 微观执行层：分布式推理双层解耦全景图",
        sub: "读懂这两层的边界，就能一眼看清 vLLM/SGLang 管到哪、Kubernetes/全局平台又从哪接手。",
        svg: `<svg viewBox="0 0 640 264" role="img" aria-label="宏观分布式推理与微观分布式推理双层架构对比图">
          <defs>
            <marker id="di-mm-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-c)"/>
            </marker>
          </defs>
          <rect x="18" y="18" width="604" height="104" rx="10" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.6"/>
          <text x="34" y="40" font-size="12" font-weight="600" fill="var(--fig-c)">宏观层（Macro）· 决定「在哪里算」：选址、GPU 供货、大区故障域</text>
          <rect x="34" y="54" width="144" height="52" rx="7" fill="var(--surface)" stroke="var(--fig-c)"/>
          <text x="106" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">全局流量入口</text>
          <text x="106" y="94" text-anchor="middle" font-size="11" fill="var(--fig-muted)">延迟/负载/成本/合规</text>
          <line x1="180" y1="80" x2="212" y2="80" stroke="var(--fig-c)" stroke-width="1.8" marker-end="url(#di-mm-arr)"/>
          <rect x="218" y="54" width="122" height="52" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="279" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">公有云区域 A</text>
          <text x="279" y="94" text-anchor="middle" font-size="11" fill="var(--fig-muted)">H100 / B200 池</text>
          <rect x="352" y="54" width="122" height="52" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)"/>
          <text x="413" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">NeoCloud / 区域 B</text>
          <text x="413" y="94" text-anchor="middle" font-size="11" fill="var(--fig-muted)">高性价比溢出池</text>
          <rect x="486" y="54" width="120" height="52" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="546" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">本地机房 On-Prem</text>
          <text x="546" y="94" text-anchor="middle" font-size="11" fill="var(--fig-muted)">敏感数据驻留</text>
          <line x1="279" y1="108" x2="279" y2="140" stroke="var(--fig-c)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#di-mm-arr)"/>
          <text x="364" y="133" font-size="11" fill="var(--fig-muted)">放大单个集群内部 ↓</text>
          <rect x="18" y="144" width="604" height="102" rx="10" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.6"/>
          <text x="34" y="166" font-size="12" font-weight="600" fill="var(--fig-a)">微观层（Micro）· 决定「怎么算得快」：拆解单请求与批次内部计算</text>
          <rect x="34" y="180" width="132" height="50" rx="7" fill="var(--fig-surface)" stroke="var(--fig-a)"/>
          <text x="100" y="201" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">模型并行切分</text>
          <text x="100" y="219" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TP / PP / EP 跨卡</text>
          <rect x="180" y="180" width="132" height="50" rx="7" fill="var(--fig-surface)" stroke="var(--fig-good)"/>
          <text x="246" y="201" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">PD 分离部署</text>
          <text x="246" y="219" text-anchor="middle" font-size="11" fill="var(--fig-muted)">算力池 ∥ 带宽池</text>
          <rect x="326" y="180" width="132" height="50" rx="7" fill="var(--fig-surface)" stroke="var(--fig-warn)"/>
          <text x="392" y="201" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">KV Cache 卸载</text>
          <text x="392" y="219" text-anchor="middle" font-size="11" fill="var(--fig-muted)">显存 → CPU/远端</text>
          <rect x="472" y="180" width="134" height="50" rx="7" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
          <text x="539" y="201" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">前缀感知路由</text>
          <text x="539" y="219" text-anchor="middle" font-size="11" fill="var(--fig-muted)">命中缓存免重算</text>
        </svg>`,
        caption: "两个层面彼此独立却紧密耦合：只有微观优化没有宏观编排，扛不住跨区中断；只有宏观多区没有微观优化，每张卡都在空转烧钱。"
      },
      readTip: "左侧原文在两节末尾各给了一句黄金总结——宏观关注「where inference runs」，微观关注「how inference runs efficiently」。读时顺手记下这 4 个微观超链接，它们正是本手册 Inference Optimization 章节的索引。",
      pitfall: "不要把「用了 vLLM 跑 8 卡 TP」误当成「已经实现生产级分布式推理」——那只是解决了微观里的模型装不下问题，跨机扩缩容、跨区容灾、多租户成本归因全还在空白状态。"
    },
    {
      anchor: "Why should you run distributed inference?",
      title: "四道单机物理天花板：什么时候单服务器彻底不够用了",
      badge: "v0 → v1/v2 演进动因",
      md: String.raw`为什么原文强调分布式推理是「现实刚需而非锦上添花」？拿一个具体数字手算一次就懂了：

假设你在线上部署 Llama-3 70B（FP8 权重 $\approx 70\text{ GB}$，80 层，GQA $n_{kv}=8$，$d_h=128$，KV 用 FP16 保存），单 Token KV 体积为：
$$\text{KV}_{\text{1 tok}} = 2 \times 80 \times 8 \times 128 \times 2\text{ B} = 327{,}680\text{ B} \approx 320\text{ KB}$$
一张 80 GB H100 扣掉权重与激活缓冲后只剩约 $10\text{ GB}$ 给 KV Cache，总共只能同时容纳约 $32\text{K}$ Token——**只要同时进来 4 个 8K 上下文的 Agent 对话，单卡就彻底撞墙！**

这直接对应原文列出的 4 个核心驱动力：
1. **突破单卡并发与吞吐上限**：并发聊天、Agent 多轮调用、大吞吐批处理与长上下文 KV Cache，必须靠水平加副本才能随流量生长。
2. **装下超大规模模型**：哪怕做了量化，405B 或 671B MoE 级模型加上动态 KV Cache 仍远超单卡显存，必须跨卡甚至跨节点切分。
3. **消除单点故障（高可用）**：GPU 会 ECC 报错宕机、宿主机会重启、甚至整个云区域会中断；多副本与跨区布局让你能自动摘除故障节点并动态重平衡容量。
4. **更精细地压低单请求成本**：不必为峰值常年租最贵巨无霸机型，而是**异构混用 GPU**、低峰自动缩容、路由到更便宜的区域/云商，再配合 KV 卸载省出昂贵显存。`,
      readTip: "原文底部用分隔线拎出了一个 4 条自检清单（流量是否尖峰难测、模型是否显存饥渴、SLA 是否敏感、GPU 成本是否要精打细算），拿它对照自己当前业务，命中 ≥2 条就该规划分布式。",
      pitfall: "很多团队误以为「分布式必然更贵」。事实上，如果把 Prefill/Decode 或大小负载都硬塞在同一种高配单机上按峰值 24 小时预留，反而比异构+弹性缩容的分布式集群贵得多。"
    },
    {
      anchor: "Challenges of distributed inference",
      title: "演进必须付清的四笔系统债：网络、运维、观测与状态",
      badge: "系统债拆解 · 瓶颈转移定律",
      md: String.raw`机器从 v0 升级到 v3，算力天花板没了，但**瓶颈会立刻转移到卡与卡、机与机之间的连线上**。原文精炼地点出了 4 个最容易把团队拖垮的坑：

1. **网络通信开销取代算力成为瓶颈**：模型切分（TP All-Reduce）、PD 分离的 KV 迁移、跨节点协调全靠通信。传输一份 $S_{\text{KV}}$ 的 KV Cache 所需时间近似为：
   $$t_{\text{xfer}} = \frac{S_{\text{KV}}}{B_{\text{net}}} + t_{\text{lat}}$$
   举例：16K 上下文在 70B 上约 $5\text{ GB}$ KV。若走 400 Gbps（$50\text{ GB/s}$）InfiniBand/RDMA，传输约 $100\text{ ms}$ 尚可接受；若误跑在 25 Gbps（$\sim 3\text{ GB/s}$）普通以太网上，光传 KV 就要超过 $1.6\text{ s}$，直接把 TTFT 拖死！
2. **构建与运维复杂度飙升**：编排、自动扩缩容、路由、健康检查、跨集群发版与**防配置漂移（Configuration Drift）**，每一环都是故障放大器。
3. **全局可观测性与成本黑箱**：请求穿过网关、路由器、多个 GPU 池后，TTFT/ITL 抖动到底卡在哪一跳？哪几张 GPU 在空转却还在计费？没有集中式观测与成本归因，集群越扩越像黑盒。
4. **有状态推理的难题（Statefulness）**：传统 Web 服务是无状态的，挂一台随便切；但 LLM 多轮对话、Agent 工作流与 KV 复用是**强有状态**的——KV 存在哪、跨节点怎么共享或迁移、持有热缓存的 Worker 崩了怎么兜底，处理不好就会引发大规模缓存失效与重算风暴。`,
      readTip: "精读「Network communication overhead」和「State management and consistency」两段，它们解释了为什么传统微服务 K8s 经验直接照搬到 LLM 推理集群经常水土不服。",
      pitfall: "跨节点做 TP（张量并行）是新手最惨的踩坑现场：机内 NVLink 是 900 GB/s，跨机普通以太网低了两个数量级，盲目把 TP 跨出节点边界往往不升反降。"
    },
    {
      anchor: "Designing and running a distributed inference system",
      title: "生产级分布式推理的三大核心拼图",
      badge: "架构蓝图 · 控制面与执行面分工",
      md: String.raw`要把一堆 GPU 机器变成稳定好用的推理系统，原文把整个技术栈抽成了清晰的三大组件——看懂它们，你就知道开源引擎和编排平台各自负责哪一截：

- **① 智能调度与请求路由（大脑）**：为什么朴素 Round-Robin（轮询）一上生产就崩？因为 LLM 请求极度异构——A 请求 200 Token 瞬间完成，B 请求 32K Prompt 吃干一张卡，C 请求又恰好和某副本里的热 KV 共享 10K 系统前缀。现代调度器必须联合感知 **5 个信号**：GPU 显存压力、实时队列深度、请求特征（Prompt 长度/批大小/流式）、KV 缓存局部性、延迟与成本约束。
- **② 分布式推理运行时（肌肉）**：工程上不会手写分布式内核，而是用 **vLLM、SGLang、llm-d** 等跑在 Kubernetes 上。**关键划界**：它们主攻的是**微观层**（并行切分、前缀路由等单集群效率），本身并**不能自动解决**跨区域路由、全局跨池扩缩容和企业级运维观测。
- **③ 编排、弹性伸缩与统一观测（骨架与神经）**：把 GPU 池扩缩容策略、健康探针与故障恢复、端到端指标（TTFT / ITL / 吞吐 / 错误率 / GPU 利用率）以及按模型/区域/租户的成本归因串成闭环。原文直言：**多集群或多云下，绝大多数工程精力都耗在这一层。**`,
      readTip: "特别留意原文在「Distributed inference runtimes」里对 vLLM、SGLang、llm-d on Kubernetes 的客观定性：它们解决微观执行，但宏观编排与观测仍需补齐。",
      pitfall: "只在 Kubernetes 上按 CPU 或平均 GPU Utilization 做 HPA 扩缩容很容易失效——LLM 推理经常出现显存 KV 水位 95% 队列排长队，但 GPU 算力利用率仍偏低（Decode 带宽受限），必须把队列深度与 KV Cache 使用率接入扩缩容指标。"
    },
    {
      anchor: "Using a platform instead of building everything yourself",
      title: "收口决策：什么时候自研拼装，什么时候用托管平台",
      badge: "工程权衡 · Build vs Buy",
      md: String.raw`原文最后一节带有 BentoML 推理平台的推荐立场，作为工程读者，我们应该拨开营销外衣，提炼出真正决定「自研还是上平台」的硬边界：

| 决策维度 | 自研拼装（K8s + vLLM/SGLang/llm-d + 自建网关/观测） | 采用推理平台（含 BYOC 形态） |
|---|---|---|
| **团队条件** | 有专职 Infra / K8s / GPU 调度团队（≥3–5 人持续维护） | 团队重心在模型微调、Agent 与产品迭代 |
| **定制深度** | 需要深度魔改调度策略、自定义算子或特殊安全审计 | 标准微服务 + PD 分离 + 跨区容灾与观测即可满足 |
| **隐性成本** | 长期维护配置漂移、跨云排障、版本升级的人力成本高 | 需评估平台抽成、跨云锁定与黑盒排障边界 |

最务实的演进路径往往是：**先用标准化推理引擎跑通 v1/v2，把流量特征和真实瓶颈摸清楚；当维护跨集群路由、PD 分离与成本归因开始拖慢业务交付时，再决定是抽专人建平台团队，还是引入外部/BYOC 推理平台。**`,
      readTip: "左侧末尾 ContactCallout 是原书作者团队的商业产品介绍，快速浏览其列出的 4 项能力清单（智能路由、PD 分离、多云跨区、观测容灾）——刚好可以拿来当「自建平台验收 checklist」用！",
      pitfall: "无论自研还是买平台，都不要在单卡都没压测明白时就提前上马最复杂的跨云 PD 分离架构——先看监控数据证明瓶颈真的在那里。"
    }
  ],
  checks: [
    {
      q: "同事说「我们已经在单机 8 卡 H100 上跑起 vLLM TP=8 了，算搞定分布式推理了」。你会怎么用宏观/微观两层框架指出当前架构的盲区？",
      a: String.raw`单机 8 卡 TP=8 仅解决了**微观层**的模型装不下与单请求加速问题，但存在三重生产盲区：① **单机单点故障**（任意 1 张 GPU 故障导致整组 8 卡服务中断）；② **吞吐无法水平扩展**，面对流量尖峰无冗余副本可分流；③ 缺乏**宏观层**的多区容灾、状态感知多副本路由、统一 TTFT/ITL 观测与成本归因。`
    },
    {
      q: "为什么传统 Web 服务好用的 Round-Robin（轮询）负载均衡，放到多副本 LLM 推理集群上会显著拖慢 TTFT 和吞吐？",
      a: String.raw`两点原因：① **请求极度异构**，长 Prompt 与短请求耗时相差数十倍，轮询会把新请求继续塞进正在被大 Prompt 堵死的副本；② **破坏 KV Cache 局部性**，多轮对话或共享系统前缀的请求被随机打散到不同副本，导致每个副本都要重复做昂贵的 Prefill 计算。现代路由必须综合感知队列深度、显存压力与 KV 前缀命中。`
    },
    {
      q: "既然 Prefill-Decode 分离（v3）能同时优化 TTFT 和 ITL，为什么不是所有团队一上来就应该用它？",
      a: String.raw`因为 PD 分离把计算瓶颈转嫁给了**节点间网络通信与编排系统**：每条请求完成 Prefill 后都要跨机传输庞大的 KV Cache（GB 级），如果底层没有高速低抖动的 IB/RDMA 互联，传输耗时反而会吃光分离带来的收益；同时还要多维护两套异构 GPU 池的配比扩缩容与跨池故障恢复。`
    }
  ]
});
