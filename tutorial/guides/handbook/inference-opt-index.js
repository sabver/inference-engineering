window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/index.mdx", {
  title: "推理系统优化全景地图：把 10 项技术按「四堵墙」归位",
  enTitle: "Inference optimization",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "副模型：Diátaxis · 瓶颈分诊决策台",
  modelWhy: "本章导览页本身很短，但它统领了全书最硬核的 10 篇优化专题。先用 Whole Game 视角把所有技术映射到「显存墙 / 带宽墙 / 调度干扰 / 多卡扩展」四张底牌，再逐篇深挖，才不会在几十个名词里迷路。",
  tldr: String.raw`推理优化不是把所有开关全打开，而是**先定位线上到底撞了哪堵墙**（显存容量、HBM 带宽、Prefill/Decode 互相卡死，还是跨卡通信与路由打偏），再用对应杠杆精准拆墙，并始终以真实业务基准（Benchmark）验票。`,
  crux: String.raw`为什么单人 Demo 跑得飞快，一接真实并发就同时出现**排队雪崩、GPU 算力闲置与账单飙升**？因为自回归推理把计算密集（Prefill）与访存密集（Decode）、长短迥异的请求强行塞进了同一张显存和同一条时间线。`,
  related: [
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline 算力与带宽屋顶" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT / TPOT / 吞吐指标" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理与分块预填充" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 分页、复用与卸载" }
  ],
  glossary: [
    { en: "Latency vs. Throughput", zh: "延迟与吞吐权衡", hint: "交互场景死守 TTFT/ITL，批处理场景榨干 tok/s/$，二者往往反向拉扯" },
    { en: "KV Cache Pressure", zh: "KV 显存压力", hint: "长上下文与高并发下，历史 K/V 状态迅速吞掉剩余 HBM，锁死最大并发数" },
    { en: "Multi-tenant Scheduling", zh: "多租户调度隔离", hint: "防止一个超长 Prompt 或长输出请求把同卡其他用户的流式输出拖卡" },
    { en: "Serverless vs. Self-hosted", zh: "按量 API 与自托管", hint: "用 API 时优化决定账单与限流；自托管时你必须亲手配齐整套引擎开关" }
  ],
  heroViz: {
    type: "decision",
    title: "线上症状分诊台：撞了哪堵墙，就翻哪几篇？",
    sub: "点击你当前最痛的线上症状，立刻看到对应的核心病灶、首选优化组合以及什么时候千万别盲目开启。",
    choices: [
      {
        label: "① 显存墙（OOM / 并发上不去）",
        metrics: [
          { label: "典型信号", value: "GPU 算力 < 30% 但显存已满", tone: "bad" },
          { label: "头号病灶", value: "KV 碎片 + 冗余重算 + 冷会话占坑", tone: "warn" },
          { label: "核心杠杆", value: "Paged + Prefix + Offload", tone: "good" }
        ],
        bars: [
          { label: "PagedAttention（消碎片）", pct: 95, text: "必开地基", tone: "good" },
          { label: "Prefix Caching（去重）", pct: 85, text: "共享前缀极赚", tone: "accent" },
          { label: "KV Cache Offloading", pct: 70, text: "长上下文/多轮", tone: "c" }
        ],
        summary: String.raw`当请求长度波动剧烈、对话轮次深或上下文超过 16K–128K 时，模型权重只占显存一部分，真正把 HBM 撑爆的是 KV Cache。先消碎片，再消重复，最后把冷数据分级卸到 CPU RAM / NVMe。`,
        recommend: String.raw`- **PagedAttention**：把 KV 碎片率从 60%+ 压到接近 0%，立竿见影放大最大并发。
- **Prefix Caching**：系统提示词、Agent 工具定义、多轮历史零拷贝复用。
- **KV Offloading**：把休眠会话或超长冷上下文异步移到主机内存/SSD，按需拉回。`,
        avoid: String.raw`- 不要在单卡 HBM 已见底时硬加独立的 **Speculative Decoding** 草稿模型，会进一步挤爆 KV 空间。
- 若搬运带宽极低（如慢盘）且上下文很短，**KV Offloading** 拉回比直接重算还慢，别盲开。`
      },
      {
        label: "② 带宽墙（单请求逐字慢 / GPU 发呆）",
        metrics: [
          { label: "典型信号", value: "TPOT 高、算术强度远低于拐点", tone: "bad" },
          { label: "头号病灶", value: "每吐 1 token 都要扫一遍全量权重", tone: "warn" },
          { label: "核心杠杆", value: "Continuous Batch + Speculative", tone: "good" }
        ],
        bars: [
          { label: "Continuous Batching", pct: 95, text: "摊薄权重读取", tone: "good" },
          { label: "Speculative Decoding", pct: 85, text: "低并发降 TPOT 2-3x", tone: "accent" },
          { label: "Offline Batching", pct: 75, text: "离线极致吞吐", tone: "c" }
        ],
        summary: String.raw`Decode 阶段每步只算 1 个新 token，却必须把几十 GB 权重从 HBM 读进片上缓存，95% 算力在等数据。要么靠**增大有效并发**摊薄权重读取，要么靠**一次并行验多个草稿 token**把单请求喂成小批。`,
        recommend: String.raw`- **Continuous Batching**：按迭代动态补位，消灭静态批里的空槽，把多请求的权重读取合成一次。
- **Speculative Decoding**：交互低并发下直接把单用户 TPOT 砍半甚至降到 1/3，且数学严格无损。
- **Offline Batch Inference**：无实时要求的大规模数据处理，直接拉满超大 Batch 吃满算力屋顶。`,
        avoid: String.raw`- 高并发已进入**算力受限区**时，大投机步数 $\gamma$ 会和正常请求抢 FLOPs，反而拉高尾延迟。
- 业务高度发散（高温度创意写作）导致接受率 $\alpha < 0.4$ 时，投机解码会做大量无用功。`
      },
      {
        label: "③ 调度干扰（长 Prompt 卡死流式 ITL）",
        metrics: [
          { label: "典型信号", value: "流式输出一卡一顿、P99 ITL 尖刺", tone: "bad" },
          { label: "头号病灶", value: "长 Prefill 独占整步阻断 Decode", tone: "warn" },
          { label: "核心杠杆", value: "Chunked Prefill + PD 分离", tone: "good" }
        ],
        bars: [
          { label: "Chunked Prefill", pct: 92, text: "单机立即可用", tone: "good" },
          { label: "PD Disaggregation", pct: 82, text: "大规模集群根治", tone: "accent" },
          { label: "Prefix Caching", pct: 72, text: "直接跳过长 Prefill", tone: "c" }
        ],
        summary: String.raw`一个 16K token 的新请求闯入 Prefill，可能霸占 GPU 几百毫秒；同一张卡上正在逐字吐出的 30 位老用户被迫集体冻结。核心思路是「**切碎插空**」或「**物理分家**」。`,
        recommend: String.raw`- **Chunked Prefill**：把长 Prompt 切成小块与 Decode 混批（decode-maximal batching），快速平抑 ITL 毛刺。
- **PD Disaggregation**：把 Prefill 节点与 Decode 节点彻底拆到不同 GPU 池，各自按算力/带宽独立扩缩容。`,
        avoid: String.raw`- Chunked Prefill 切得**过细**（如 128 token）会让后续 chunk 反复重读前面已算的 KV，拖慢 TTFT。
- 只有 1–2 张卡的小集群别强上 **PD 分离**，跨节点传输 KV 的网络延迟与运维复杂度得不偿失。`
      },
      {
        label: "④ 多卡与集群扩展（单卡放不下 / 缓存打偏）",
        metrics: [
          { label: "典型信号", value: "多副本命中率低、跨机通信拖垮", tone: "bad" },
          { label: "头号病灶", value: "模型超单卡容量或轮询路由击穿缓存", tone: "warn" },
          { label: "核心杠杆", value: "TP/PP/EP/DP + KV-aware Routing", tone: "good" }
        ],
        bars: [
          { label: "TP / PP / EP / DP 并行", pct: 95, text: "先选对切分维度", tone: "good" },
          { label: "Inference Routing", pct: 88, text: "保住跨副本前缀命中", tone: "accent" },
          { label: "LLM Benchmarks", pct: 90, text: "每改必测吞吐与 SLO", tone: "c" }
        ],
        summary: String.raw`当单机扩展到多卡与多副本集群时，瓶颈从单芯片转移到**互联通信**与**全局调度**：模型怎么切分最少通信、同一会话怎么路由到存着它 KV 的那台机器，全靠系统级协同。`,
        recommend: String.raw`- **并行策略（TP/PP/EP/DP）**：机内 NVLink 优先 TP 降延迟，多副本优先 DP 扩吞吐，超大 MoE 配合 EP。
- **KV-aware / Prefix-aware Routing**：把共享前缀或多轮后续请求粘性路由到持有热 KV 的副本，避免缓存失效。
- **自定义 Benchmark**：按真实输入/输出分布与并发压测，绝不拿公开榜单代替生产选型。`,
        avoid: String.raw`- 跨慢速以太网强拉 **Tensor Parallelism (TP)**：每层两次 AllReduce 会把延迟直接打废。
- 开了 Prefix Caching 却在前面挂普通随机/轮询负载均衡：副本越多，缓存命中率越趋近 $1/N$。`
      }
    ],
    caption: "记住整场球铁律：先用 Benchmark 量出瓶口，再按上面的 4 张处方逐层叠加，不要凭感觉盲调参数。"
  },
  sections: [
    {
      anchor: "Inference optimization",
      title: "10 项推理优化技术全景地图：它们各自在拆哪堵墙？",
      badge: "整场球 · 全景地图",
      md: String.raw`左侧页面是 **Inference Optimization** 章节的总目录入口。原书在这一章里一共收编了 **10 篇**彼此咬合的专题文章。如果你按字母或目录顺序平铺着读，很容易觉得它们是 10 个互不相关的黑科技；其实把它们放回硬件物理约束里，它们精准落在**一条度量标尺 + 四大瓶颈战场**上：

| 瓶颈维度 | 收录专题（共 10 篇） | 一句话解决什么问题 |
|---|---|---|
| **度量标尺（先量再改）** | ① <code>LLM performance benchmarks</code> | 拿真实 Prompt/输出分布和 SLO 压测，建立改前改后可信对比 |
| **显存墙（装得下、不浪费）** | ② <code>PagedAttention</code> · ③ <code>Prefix caching</code> · ④ <code>KV cache offloading</code> | 消除 60%+ 显存碎片 → 跨请求零拷贝复用前缀 → 冷 KV 卸到 CPU/SSD |
| **带宽墙（吐字快、吃满卡）** | ⑤ <code>Continuous batching</code> · ⑥ <code>Speculative decoding</code> · ⑦ <code>Offline batch inference</code> | 按迭代填满空槽摊薄权重读取 → 小模型猜、大模型并行验 → 离线拉满大 Batch |
| **调度干扰（Prefill 别卡死 Decode）** | ⑤ <code>Chunked prefill</code>（同批处理篇） · ⑧ <code>Prefill-decode disaggregation</code> | 单机把长 Prompt 切块与 Decode 混跑 → 集群把 P/D 拆到独立 GPU 池 |
| **多卡与集群扩展** | ⑨ <code>DP/TP/PP/EP/Hybrid parallelism</code> · ⑩ <code>Inference routing</code> | 选对多卡切分避免通信墙 → 感知 KV 位置与队列深度做智能路由 |

阅读这 10 篇时，强烈建议先吃透 **Part A 核心六篇**（批处理与分块预填充 → PagedAttention → Prefix Caching → KV Offloading → Speculative Decoding），它们共同构成现代单机/节点内推理引擎（vLLM / SGLang / MAX）的心脏。`,
      viz: {
        type: "svg",
        title: "Inference Optimization 10 项技术瓶颈定位图",
        sub: "从底部的「度量标尺」出发，四根支柱分别对准显存、带宽、调度干扰与集群扩展四堵墙。",
        svg: `<svg viewBox="0 0 640 310" role="img" aria-label="10项推理优化技术按四大瓶颈分类的全景定位图">
  <rect x="16" y="14" width="608" height="38" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="320" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">生产推理总目标：在可承受成本（$/1M tok）内同时守住 TTFT、ITL 与系统吞吐 SLO</text>

  <line x1="100" y1="52" x2="100" y2="68" stroke="var(--fig-line)" stroke-width="1.5"/>
  <line x1="246" y1="52" x2="246" y2="68" stroke="var(--fig-line)" stroke-width="1.5"/>
  <line x1="394" y1="52" x2="394" y2="68" stroke="var(--fig-line)" stroke-width="1.5"/>
  <line x1="540" y1="52" x2="540" y2="68" stroke="var(--fig-line)" stroke-width="1.5"/>

  <rect x="16" y="68" width="144" height="174" rx="9" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <rect x="16" y="68" width="144" height="28" rx="9" fill="var(--done-soft)"/>
  <text x="88" y="87" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">① 显存墙 (HBM)</text>
  <rect x="26" y="106" width="124" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="88" y="122" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">PagedAttention</text>
  <text x="88" y="136" text-anchor="middle" font-size="11" fill="var(--fig-muted)">分页消灭 60%+ 碎片</text>
  <rect x="26" y="150" width="124" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="88" y="166" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Prefix Caching</text>
  <text x="88" y="180" text-anchor="middle" font-size="11" fill="var(--fig-muted)">跨请求复用热前缀</text>
  <rect x="26" y="194" width="124" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="88" y="210" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">KV Offloading</text>
  <text x="88" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">冷 KV 卸至内存/盘</text>

  <rect x="170" y="68" width="144" height="174" rx="9" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <rect x="170" y="68" width="144" height="28" rx="9" fill="var(--accent-soft)"/>
  <text x="242" y="87" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">② 带宽墙 (Decode)</text>
  <rect x="180" y="106" width="124" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="242" y="122" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Continuous Batch</text>
  <text x="242" y="136" text-anchor="middle" font-size="11" fill="var(--fig-muted)">迭代级补位摊薄权重</text>
  <rect x="180" y="150" width="124" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="242" y="166" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Speculative Dec.</text>
  <text x="242" y="180" text-anchor="middle" font-size="11" fill="var(--fig-muted)">猜多步一次并行校验</text>
  <rect x="180" y="194" width="124" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="242" y="210" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Offline Batching</text>
  <text x="242" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">离线拉满算力屋顶</text>

  <rect x="324" y="68" width="144" height="174" rx="9" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <rect x="324" y="68" width="144" height="28" rx="9" fill="var(--gate-soft)"/>
  <text x="396" y="87" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">③ 调度干扰 (P/D)</text>
  <rect x="334" y="114" width="124" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="396" y="134" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Chunked Prefill</text>
  <text x="396" y="150" text-anchor="middle" font-size="11" fill="var(--fig-muted)">单机切块防 ITL 卡顿</text>
  <rect x="334" y="174" width="124" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="396" y="194" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">PD Disaggregation</text>
  <text x="396" y="210" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Prefill/Decode 物理分家</text>

  <rect x="478" y="68" width="146" height="174" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <rect x="478" y="68" width="146" height="28" rx="9" fill="var(--fig-surface)"/>
  <text x="551" y="87" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">④ 多卡与集群扩展</text>
  <rect x="488" y="114" width="126" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="551" y="134" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">DP/TP/PP/EP 并行</text>
  <text x="551" y="150" text-anchor="middle" font-size="11" fill="var(--fig-muted)">装下大模型并控通信</text>
  <rect x="488" y="174" width="126" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="551" y="194" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">Inference Routing</text>
  <text x="551" y="210" text-anchor="middle" font-size="11" fill="var(--fig-muted)">KV 感知 + 队列路由</text>

  <rect x="16" y="256" width="608" height="40" rx="8" fill="var(--surface)" stroke="var(--fig-ink)" stroke-width="1.5" stroke-dasharray="5 3"/>
  <text x="320" y="280" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-ink)">共同底座 · LLM Performance Benchmarks（先测真实流量基线，每次只动一个旋钮，用数字验收）</text>
</svg>`,
        caption: "全章 10 篇并非孤立技巧：PagedAttention 是显存底座，Continuous Batching 是调度底座，其余 8 项都在此之上针对特定瓶颈叠加。"
      },
      readTip: "左侧页面下方的 DocCardList 在原站渲染成 10 张子页面卡片。记住上面四根支柱，后面翻哪篇就能立刻定位它在整套推理栈中的坐标。",
      pitfall: "很多团队的第一个误区是「看到论文说 3× 加速就全开」——例如同时开大投机步数、极细的分块预填充和慢速磁盘卸载，结果互相打架导致吞吐反降。"
    },
    {
      anchor: "Why do you need to optimize inference?",
      title: "为什么要优化：Demo 与生产的鸿沟，以及 API / 自托管的双重视角",
      badge: "整场球 · 业务账本与顺序",
      md: String.raw`原文用非常克制的三段话点破了生产推理的残酷现实——把这三段翻译成工程决策，就是**三组必须提前拍板的权衡**：

1. **从 Demo 到真实流量，非线性崩塌从排队开始**
   单并发下你只看到单次前向时间；一旦请求到达率 $\lambda$ 逼近单卡处理率 $\mu$，排队论告诉我们等待延迟会按 $\frac{1}{\mu - \lambda}$ 急剧翘尾，而吞吐早在硬件理论屋顶之前就因为 KV 显存耗尽或批内短等长而撞顶。
2. **没有「全能最优配置」，只有「按业务形态选杠杆」**
   - **实时交互（Chat / Coding）**：用户盯着光标，优先押注低 TTFT（Prefix Caching）与低 ITL（Chunked Prefill + Speculative Decoding + TP）。
   - **离线批处理（数据清洗 / 评估 / 批量总结）**：没人等首字，优先拉满大 Batch、关掉高开销投机、榨干每美元 Token 数。
   - **长上下文与多租户**：KV 管理（PagedAttention + Offloading）和隔离路由（PD 分离 + KV-aware Routing）比纯算子调优收益高一个数量级。
3. **哪怕你只调 Serverless API，懂推理优化照样省真金白银**
   原文特意提醒：就算你用的是 OpenAI / Claude / Gemini API，底层优化依然直接映射成**价格折扣、限流策略与响应延迟**——比如把固定 System Prompt 放最前面吃到 **90% Prompt Caching 折扣**，或者把非实时任务丢进 Batch API 省一半费用，底层靠的正是本章讲的技术。

**自托管落地推荐顺序（少走 80% 弯路）**：
先跑通真实分布 Benchmark → 打开现代引擎默认三件套（PagedAttention + Continuous Batching + Prefix Caching） → 按 ITL 尖刺调 Chunked Prefill → 最后再按真实压测决定是否引入 Speculative Decoding、KV Offloading 或 PD 分离。`,
      readTip: "精读最后一段关于 serverless endpoint 与 self-hosting 的对比：它解释了为什么「应用层 Prompt 工程」与「底层推理引擎优化」在 KV Cache 上是同一件事的两面。",
      pitfall: "别拿默认 runtime 参数直接上生产！引擎默认值通常为通用安全保守值（例如较大的分块上限或未调优的显存水位），面对超长输入或极短高并发时往往远非最优。"
    }
  ],
  checks: [
    {
      q: "线上监控显示 GPU 显存占用 95%、排队变长，但 GPU 算力利用率只有 25%，你应优先排查哪一根支柱里的技术？",
      a: String.raw`优先排查 **① 显存墙**！算力低而显存满说明并发被 KV Cache 锁死了：确认是否开启了 PagedAttention、是否存在大量可复用的重复前缀（开启 Prefix Caching 并检查 Prompt 结构），以及长会话冷 KV 是否需要 KV Offloading 或缩短空闲驻留。`
    },
    {
      q: "如果团队只调用商业大模型 API（不自己管 GPU），学这一章的推理优化有什么直接价值？",
      a: String.raw`至少有三大直接省钱提速点：① 按 Prefix Caching 机制改造 Prompt（静前动后、稳定序列化），直接吃到商业 API 高达 50%–90% 的缓存 Token 折扣与更低 TTFT；② 把非实时批量任务拆到 Offline Batch API；③ 理解长上下文为何让 TTFT 非线性上升以及为何会有并发限流。`
    },
    {
      q: "为什么在开启任何单项优化之前，原书把 LLM Performance Benchmarks 排在目录第 1 位？",
      a: String.raw`因为每项优化都有权衡（如 Chunked Prefill 降 ITL 但可能升 TTFT，Speculative Decoding 低并发降 TPOT 但在高并发算力受限时可能拖累吞吐）。没有基于自己真实 Prompt/输出分布和并发的基线压测，就无法判断某项优化究竟是提速还是帮倒忙。`
    }
  ]
});
