window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/comprehensive-observability.md", {
  title: "线上 P99 从 1.2s 炸到 12s？LLM 五层可观测性与排障手册",
  enTitle: "LLM observability",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 15,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 故障分诊台与工具拼装查表",
  modelWhy: "可观测性不是背 30 个 Prometheus 指标名，而是「凌晨三点值班群炸了，怎么在 5 分钟内把根因从 5 层技术栈里揪出来」。先直接上「整场球故障分诊台」直面 5 类真实线上告警，再逐层剥开为什么通用监控会致盲、四类遥测信号怎么联动、五层指标如何各司其职，以及开源工具怎么拼装。",
  tldr: "传统 Web 监控（RPS + 平均延迟 + <code>nvidia-smi</code> 利用率）对 LLM 推理几乎是盲的：它分不清 Prefill 与 Decode，看不到引擎内部 KV 抢占与缓存失效，更会被 <code>utilization.gpu = 100%</code> 的采样假象欺骗。生产级自建 LLM 可观测性必须打通 **5 层指标（集群 → GPU → 推理引擎 → 请求延迟 → 应用质量）× 4 类信号（Metrics / Logs / Traces / Events）**，并用「基建 Prometheus/DCGM + 应用 Tracing」双栈拼接。",
  crux: "**凌晨 2 点真实告警：** 线上监控报 **P99 延迟从 1.2 秒飙到 12 秒**，但 K8s 所有 Pod 状态都是 <code>Running</code>，<code>nvidia-smi</code> 显示 GPU 利用率 98%，接口也没有大量 5xx——到底是谁卡住了？是网关排队、KV Cache 满载疯狂驱逐抢占、长输入打断了 Decode，还是某张卡热降频/报 XID 了？",
  related: [
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT / ITL / Goodput 指标定义" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 占用、驱逐与前缀缓存" },
    { href: "ch/09-batching.html", label: "第 9 章 · Chunked Prefill 与批调度干扰" },
    { href: "ch/13-serving.html", label: "第 13 章 · 生产路由、监控与 SLO 守护" }
  ],
  glossary: [
    { en: "Goodput", zh: "达标有效吞吐", hint: "同时满足你的 TTFT/ITL 延迟 SLO 的每秒请求数——超过延迟红线的吞吐不算有效产能" },
    { en: "Preemption", zh: "请求抢占/驱逐", hint: "KV Cache 见底时引擎被迫暂停运行中请求并换出其缓存，是典型的静默性能杀手" },
    { en: "SM Activity", zh: "流多处理器活跃度", hint: "DCGM 指标：平均每个 SM 至少有一个 Warp 活跃的时间占比，比 gpu_util 更真实" },
    { en: "XID Errors", zh: "NVIDIA 硬件错误码", hint: "GPU 驱动/硬件故障报告码，排查 Pod 异常重启时必须在重调度前先核查" },
    { en: "DCGM Exporter", zh: "GPU 遥测采集器", hint: "NVIDIA 官方 Prometheus Exporter，暴露 SM/Tensor Core/NVLink/温控/XID 等细粒度指标" },
    { en: "Silent Degradation", zh: "静默劣化", hint: "健康检查全绿、无 5xx 报错，但副本正持续抢占或缓存颠簸导致体验与成本双崩" }
  ],
  heroViz: {
    type: "decision",
    title: "线上 LLM 推理故障分诊台 · 点击真实告警立刻排障",
    sub: "模拟值班告警场景：选一个症状，立刻锁定先查哪 3 个核心指标、大概率根因、止血动作与常见误判坑。",
    choices: [
      {
        label: "① 告警：TTFT 飙升",
        metrics: [
          { label: "必查指标 #1", value: "Waiting Requests / Queue Time", tone: "bad" },
          { label: "必查指标 #2", value: "KV Cache Usage (%)", tone: "warn" },
          { label: "必查指标 #3", value: "单副本队列 & 扩容 Events", tone: "accent" }
        ],
        bars: [
          { label: "全局饱和排队概率", pct: 85, text: "极高", tone: "bad" },
          { label: "路由倾斜/冷启动", pct: 65, text: "高发", tone: "warn" },
          { label: "GPU 硬件故障概率", pct: 15, text: "较低", tone: "good" }
        ],
        summary: "先做**一刀切分**：是**全部副本**的 TTFT 一起涨，还是**只有个别副本**高？① 全部涨 + 队列堆积 + KV 逼近 100% → 集群整体饱和；② 仅个别副本队列长/前缀命中低 → 负载均衡不懂缓存或负载倾斜；③ 只在流量突增期飙升 + 伴随 Scale-up Event → 新副本卡在冷启动。",
        recommend: "1. 全局饱和：立即扩容，若 KV 满载先调低单副本最大并发或开启 KV Offloading；\n2. 单副本偏高：切到**负载 + 前缀缓存感知路由**；\n3. 突发期飙升：保留温热副本并优化镜像/权重冷启动链路。",
        avoid: "不要看到 TTFT 涨就盲目调高 `max_num_seqs`！当 KV Cache 已经逼近 100% 时，放进更多并发只会触发剧烈抢占，把 TTFT 和 ITL 一起拖崩。"
      },
      {
        label: "② 告警：TTFT 稳但 TPOT/ITL 抖动",
        metrics: [
          { label: "必查指标 #1", value: "ITL P99（非均值！）", tone: "bad" },
          { label: "必查指标 #2", value: "Running Batch Size", tone: "warn" },
          { label: "必查指标 #3", value: "Prompt 长度分布", tone: "accent" }
        ],
        bars: [
          { label: "长 Prefill 打断 Decode", pct: 90, text: "头号嫌疑", tone: "bad" },
          { label: "Batch 过大吃满带宽", pct: 70, text: "常见", tone: "warn" },
          { label: "温控/功耗降频", pct: 25, text: "次要排查", tone: "c" }
        ],
        summary: "首字出得很快，但打字机流式输出一卡一卡的（ITL 出现几百毫秒毛刺）。最经典的原因是**长输入 Prefill 与正在进行的 Decode 混在同一张卡上**：每当一个 16K Prompt 进来做预填充，同一批里所有正在吐字的请求都得干等几百毫秒。",
        recommend: "1. 开启或调小 **Chunked Prefill** 分块大小，把巨型 Prefill 切碎穿插在 Decode 之间；\n2. 限制单步最大 Token 预算 / Batch 上限；\n3. 高流量强 SLO 业务直接上 **Prefill-Decode 分离（PD Disaggregation）**。",
        avoid: "不要只看平均 ITL！一个 40ms 的健康均值完全可以掩盖每隔几秒一次 800ms 的 P99 冻结停顿，必须按 **P90 / P99** 盯紧 ITL。"
      },
      {
        label: "③ 告警：GPU 100% 但吞吐断崖跌",
        metrics: [
          { label: "必查指标 #1", value: "DCGM SM & Tensor Activity", tone: "bad" },
          { label: "必查指标 #2", value: "Running Batch Size & tok/s", tone: "warn" },
          { label: "必查指标 #3", value: "CPU / Tokenizer 耗时", tone: "accent" }
        ],
        bars: [
          { label: "NVML 采样假象（小 Batch）", pct: 85, text: "最常见", tone: "bad" },
          { label: "CPU 侧瓶颈（Tokenizer 等）", pct: 60, text: "高发", tone: "warn" },
          { label: "NVLink / 降频限速", pct: 35, text: "需核查", tone: "c" }
        ],
        summary: "`nvidia-smi` 的 `utilization.gpu` 飙到 95–100%，但每秒产出 Token 数极低！这是经典陷阱：`utilization.gpu` 只要采样周期里有 1 个极小的 Kernel 在跑就算 100%，哪怕只占了 10% 的 SM 或算力。",
        recommend: "1. 立刻看 DCGM 的 **SM Activity、Tensor Core Activity 和 Memory Bandwidth Activity**，确认 GPU 真实饱和度；\n2. 若 Batch Size 很小，检查上游路由/限流或拉高并发攒批；\n3. 检查 CPU 侧分词（Tokenization）、前后处理和 Python GIL 是否成了喂料瓶颈。",
        avoid: "千万别看到 `nvidia-smi = 100%` 就以为单卡已经榨干、急着花大钱加倍买卡——先看 SM/Tensor/显存带宽，常常能发现 GPU 其实在「空转等喂料」。"
      },
      {
        label: "④ 告警：Pod 频繁 OOM / 崩溃重启",
        metrics: [
          { label: "必查指标 #1", value: "Pod Events & 容器 Logs", tone: "bad" },
          { label: "必查指标 #2", value: "GPU Memory Used", tone: "warn" },
          { label: "必查指标 #3", value: "DCGM XID Error Codes", tone: "bad" }
        ],
        bars: [
          { label: "显存配置过激/OOM", pct: 75, text: "高发", tone: "warn" },
          { label: "GPU 硬件/驱动 XID 故障", pct: 55, text: "致命隐患", tone: "bad" },
          { label: "畸形输入触发引擎 Bug", pct: 30, text: "需查日志", tone: "accent" }
        ],
        summary: "副本反复 CrashLoopBackOff 或 CUDA error 退出。两类根因处理方式截然不同：① 显存余量预留过小（如 `gpu_memory_utilization` 设得太满叠加超长输入/激活峰值）触发 OOM；② 物理 GPU 出现显存 ECC 不可纠正错误或驱动崩溃（报 **XID 错误码**）。",
        recommend: "1. 先对照容器日志与 `GPU Memory Used` 核查显存上限、最大上下文与并发配置；\n2. **第一时间查 DCGM XID 错误码**！一旦命中硬件级 XID，立刻给问题节点打污点（Cordon）并报修，**在查清 XID 前不要盲目把健康 Pod 反复排回坏卡**。",
        avoid: "不要依赖 K8s 自动无限重启来「扛过」硬件 XID 故障——Pod 每次重启拉百 GB 权重又撞上同一张坏卡，会直接形成雪崩黑洞。"
      },
      {
        label: "⑤ 静默劣化：无报错但又慢又烧钱",
        metrics: [
          { label: "必查指标 #1", value: "Preemptions（抢占次数）", tone: "bad" },
          { label: "必查指标 #2", value: "Prefix Cache Hit Rate", tone: "warn" },
          { label: "必查指标 #3", value: "单功能 Token 与卡时成本", tone: "accent" }
        ],
        bars: [
          { label: "KV 满载持续抢占重算", pct: 80, text: "隐蔽杀手", tone: "bad" },
          { label: "动态前缀击穿缓存", pct: 75, text: "极常见", tone: "warn" },
          { label: "输出格式/质量偷偷退化", pct: 50, text: "需应用监控", tone: "c" }
        ],
        summary: "服务健康检查全程 200 OK、没有任何报错，却悄无声息地劣化了好几个小时：要么是 KV 满载导致引擎疯狂把运行中请求驱逐重算（Preemption），要么是业务在 System Prompt 开头插了个动态时间戳/请求 ID，把 **Prefix Cache 命中率从 85% 一夜打回 0%**！",
        recommend: "1. 给 **持续非零的 Preemptions** 配强告警：调低最大并发、给 KV 更多显存或扩容；\n2. 重构 Prompt 模板，把静态共享前缀放最前、动态变量放末尾，并启用前缀感知路由；\n3. 在应用层加格式校验与评估抽检，防模型/Prompt 改动引发静默降智。",
        avoid: "不要只给 HTTP 5xx 和 Pod 重启配报警——LLM 生产最贵的事故往往是「零报错但 GPU 做了 3 倍重复无用功」。"
      }
    ],
    caption: "浓缩自原文「How to diagnose common LLM inference problems」8 大症状诊断表与 5 层监控指标体系。"
  },
  sections: [
    {
      anchor: "Why LLM inference needs dedicated observability",
      title: "为什么传统云监控对 LLM 几乎「睁眼瞎」：5 个结构性盲区",
      badge: "洋葱第 1 层 · 先戳破传统仪表盘的 5 个假象",
      md: "Gartner 预测，到 2028 年 LLM 可观测性投入将覆盖 **50%** 的生成式 AI 生产部署（2026 年仅为 15%）。这不是跟风买新工具，而是因为传统云监控套在 LLM 上有 **5 个硬盲区**：\n\n1. **请求极度不均匀**：一个请求吐 **20 个 Token**，另一个吐 **4,000 个 Token**，光盯 **RPS** 根本看不出 GPU 真实负载——必须换成 **Token 计数与并发数**；\n2. **延迟是两段截然不同的物理过程**：**Prefill**（算力受限）管首字等待，**Decode**（访存受限）管逐字吐出。把它们揉成一个「平均请求延迟」，你永远不知道到底是排队慢、输入太长，还是逐字生成卡住了；\n3. **副本有状态（KV & Prefix Cache）**：通用 Web 面板压根看不到每台副本的 KV Cache 压力和前缀缓存命中率，而这两项恰恰直接左右延迟和吞吐；\n4. **<code>nvidia-smi</code> 的 <code>utilization.gpu</code> 是头号谎言**：按 NVIDIA 官方定义，它测的只是「采样周期内**至少有一个 GPU Kernel 在运行的时间占比**」——它不管你占了 132 个 SM 里的 2 个还是 130 个，也不管 HBM 带宽跑了多少。只要有个小 Kernel 连续跑，它就能理直气壮地报 **100%**！\n5. **最危险的故障是静默的（Silent Failures）**：副本存活探针一路绿灯，背地里却可能在疯狂驱逐抢占请求、缓存颠簸，或者吐出破损的 JSON / 幻觉回复。",
      readTip: "左侧这 5 点与《What is LLM inference infrastructure?》的四堵墙遥相呼应，尤其推荐把第 4 条（utilization.gpu 的精确定义）背下来——这是排障时戳破「GPU 满载假象」的利器。",
      pitfall: "很多团队监控面板上挂着一块大红数字「GPU 利用率 99%」，老板一看就批预算加买 16 张 H100——结果加完发现只是因为单个小 Batch Kernel 一直在转，根本没做并发攒批。"
    },
    {
      anchor: "The four signals of LLM observability",
      title: "排障四件套：Metrics、Logs、Traces、Events 怎么串成证据链",
      badge: "洋葱第 2 层 · 四类遥测信号的分工与关联破案",
      md: "单靠某一种信号永远只能看到局部，四类遥测回答四个截然不同的问题：\n\n| 信号类型 | 回答的核心问题 | 在 LLM 推理里的典型例子 | 存储与查询特点 |\n| --- | --- | --- | --- |\n| **Metrics（指标）** | **现在正在发生什么？** | TTFT、KV Cache 占比、GPU 显存、抢占次数 | 数值时序，便宜、最适合大盘趋势与告警 |\n| **Logs（日志）** | **具体哪个请求/进程出了什么错？** | CUDA OOM 堆栈、权重加载分段耗时、畸形输入报错 | 带时间戳的文本记录，需跨副本集中检索 |\n| **Traces（链路追踪）** | **单次请求的耗时花在链路哪一跳？** | 网关 → 路由器 → 引擎 → 检索/工具调用 Span | 复合 **Agent 与多模型流水线**的必备透视镜 |\n| **Events（集群事件）** | **系统在何时、为何发生了状态变更？** | Pod 重启、HPA 扩容动作、调度延迟、模型灰度发布 | 解释「为什么 14:05 指标突然拐头」的关键坐标 |\n\n### 教科书级关联破案（原文实例）\n\n单独看任何一条都像悬案，**把四条按时间轴对齐，真凶瞬间现形**：\n- <code>14:02:10</code> **Metric 告警**：P99 TTFT 突然从 400ms 飙升到 9s；\n- <code>14:02:05</code> **Event 对照**：HPA 刚刚触发了一次 Scale-Up（新拉 2 个 Pod）；\n- <code>14:02:05 ~ 14:04:40</code> **Log 实锤**：新 Pod 启动日志显示下载 140 GB 权重耗时 155 秒。  \n→ **结论瞬间锁定：** 不是模型变慢、也不是 GPU 坏了，而是突发流量叠加新副本**冷启动过慢**！",
      readTip: "读左侧最后一段的关联案例时，思考一下你的监控系统现在能不能在同一张时间线上把「Prometheus 指标曲线 + K8s 扩容事件标记 + 容器启动日志」叠在一起看——能叠在一起，排障效率直接翻倍。",
      pitfall: "不要把大体积全量 Prompt/响应正文直接写进高频 Metrics 标签（会导致时序库高基数爆炸），也不要在高频日志里无节制打印明文用户输入而触碰合规红线。"
    },
    {
      anchor: "What to monitor: LLM metrics by layer",
      title: "五层穿透监控全景：底层出毛病，症状永远冒在顶层",
      badge: "洋葱第 3 层 · 从硬件到应用的三级五层指标树",
      md: "原文明确了一条排障铁律：**下层的故障，总是以「上层指标变差」的症状浮出水面**。因此监控必须从底向上打穿 5 个层级（工程排障时通常归为「硬件/集群层 → 推理引擎层 → 请求/应用层」三大战区）：",
      viz: {
        type: "svg",
        title: "应用与请求层 → 推理引擎调度层 → 集群与 GPU 硬件层监控全景图",
        sub: "向上是「故障传导链」（底层隐患引发上层告警），向下是「排障溯源链」（值班按三层逐级下钻）。",
        svg: `<svg viewBox="0 0 640 332" role="img" aria-label="LLM 推理三层五级监控指标穿透全图">
  <defs>
    <marker id="obs-arr-up" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-bad)"/>
    </marker>
    <marker id="obs-arr-dn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <!-- 左侧：故障传导方向 -->
  <line x1="34" y1="296" x2="34" y2="38" stroke="var(--fig-bad)" stroke-width="1.8" marker-end="url(#obs-arr-up)"/>
  <text x="24" y="168" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)" transform="rotate(-90 24 168)">故障向上传导</text>

  <!-- 右侧：排障下钻方向 -->
  <line x1="606" y1="38" x2="606" y2="296" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#obs-arr-dn)"/>
  <text x="616" y="168" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)" transform="rotate(90 616 168)">排障向下溯源</text>

  <!-- 战区 1：应用质量 + 请求延迟层 -->
  <rect x="56" y="18" width="528" height="92" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="70" y="37" font-size="12" font-weight="600" fill="var(--fig-a)">上层 · 应用质量 &amp; 请求体验层（用户直接感知 + 账单归因）</text>
  <rect x="70" y="46" width="244" height="54" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="82" y="64" font-size="11.5" font-weight="600" fill="var(--fig-ink)">L5 应用与质量（Tracing / Eval）</text>
  <text x="82" y="80" font-size="11" fill="var(--fig-muted)">Agent 链路 Span · 按租户/功能归因成本</text>
  <text x="82" y="94" font-size="11" fill="var(--fig-muted)">格式校验 · 函数调用成功率 · 护栏触发</text>
  <rect x="326" y="46" width="244" height="54" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="338" y="64" font-size="11.5" font-weight="600" fill="var(--fig-ink)">L4 请求与延迟（盯 P50 / P90 / P99）</text>
  <text x="338" y="80" font-size="11" fill="var(--fig-muted)">TTFT（排队+Prefill）· ITL/TPOT（Decode）</text>
  <text x="338" y="94" font-size="11" fill="var(--fig-muted)">Queue Time · tok/s · Error · Goodput</text>

  <!-- 战区 2：推理引擎调度层 -->
  <rect x="56" y="122" width="528" height="84" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="70" y="141" font-size="12" font-weight="600" fill="var(--fig-good)">中层 · 推理引擎调度层（通用监控最常漏掉的黄金黑盒 /metrics）</text>
  <rect x="70" y="150" width="160" height="46" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="80" y="168" font-size="11.5" font-weight="600" fill="var(--fig-ink)">并发与队列</text>
  <text x="80" y="185" font-size="11" fill="var(--fig-muted)">Running / Waiting</text>
  <rect x="240" y="150" width="160" height="46" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.1"/>
  <text x="250" y="168" font-size="11.5" font-weight="600" fill="var(--fig-ink)">KV 与前缀缓存</text>
  <text x="250" y="185" font-size="11" fill="var(--fig-muted)">KV Usage · Hit Rate</text>
  <rect x="410" y="150" width="160" height="46" rx="6" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.1"/>
  <text x="420" y="168" font-size="11.5" font-weight="600" fill="var(--fig-bad)">抢占与真实 Token</text>
  <text x="420" y="185" font-size="11" fill="var(--fig-muted)">Preemptions · In/Out</text>

  <!-- 战区 3：集群容器 + GPU 硬件层 -->
  <rect x="56" y="218" width="528" height="96" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="70" y="237" font-size="12" font-weight="600" fill="var(--fig-warn)">底层 · K8s 集群容器 &amp; GPU 硬件遥测层（DCGM Exporter + K8s Events）</text>
  <rect x="70" y="246" width="244" height="58" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="82" y="264" font-size="11.5" font-weight="600" fill="var(--fig-ink)">L2 GPU 硬件（别只看 gpu_util！）</text>
  <text x="82" y="280" font-size="11" fill="var(--fig-muted)">SM / Tensor Core / 显存带宽活跃度</text>
  <text x="82" y="295" font-size="11" fill="var(--fig-muted)">HBM 已用 · 温控降频 · NVLink · XID 错</text>
  <rect x="326" y="246" width="244" height="58" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="338" y="264" font-size="11.5" font-weight="600" fill="var(--fig-ink)">L1 集群与容器基础设施</text>
  <text x="338" y="280" font-size="11" fill="var(--fig-muted)">Pod 状态与 Crash 重启 · 副本数曲线</text>
  <text x="338" y="295" font-size="11" fill="var(--fig-muted)">扩容事件 &amp; 冷启动耗时 · 资源配额</text>
</svg>`,
        caption: "对应原文 Figure 1 五层模型：L1 集群容器 → L2 GPU → L3 推理引擎 → L4 请求延迟 → L5 应用质量。"
      },
      readTip: "精读左侧 GPUs、Inference engine、Requests and latency 三张表时，重点标注三个最容易混淆的概念：① SM Activity vs GPU Utilization（前者看全卡占了多少 SM，但注意活跃 Warp 也可能在等显存）；② Goodput（只算满足延迟 SLO 的有效吞吐，比裸 tok/s 更诚实）；③ 引擎 /metrics 端点（主流开源引擎都自带 Prometheus 指标，无需手写埋点）。",
      pitfall: "千万别只看 P50（中位数）延迟！一个看起来极其健康的 P50（比如 350ms），完全可能藏着最差 1% 用户在排队等待 3.5 秒以上的灾难尾延迟（P99）。"
    },
    {
      anchor: "How to diagnose common LLM inference problems",
      title: "8 大高频故障的「症状 → 指标 → 根因」实战模式总结",
      badge: "实战剧本 · 把原文 8 行诊断表收拢成 4 类根因模型",
      md: "左侧原文给出了一张极有价值的 8 行故障排障表（已在顶部交互分诊台里拆解为可直接点选的告警卡）。如果把这 8 种症状按底层机理归纳，其实只逃不出 **4 大根因家族**：\n\n1. **容量与排队家族（TTFT 普遍拉长 / 突发期延迟飙升）**\n   - 判据：<code>Waiting Requests</code> 飙高、<code>Queue Time</code> 占比暴涨，或对齐到 <code>Scale-up Event</code> 与漫长的权重下载日志；\n   - 解法：扩容、缩短冷启动、提前温热副本；若 KV 满载，收紧单副本并发或开 KV Offload。\n2. **显存与缓存家族（抢占飙升 / 个别副本慢 / 前缀命中率低）**\n   - 判据：<code>KV Cache Usage</code> 贴近 100%、<code>Preemptions</code> 持续非零、不同副本 <code>Prefix Cache Hit Rate</code> 失衡或全线偏低；\n   - 解法：**不要把动态内容（时间戳、UUID）放进 Prompt 开头**；把轮询路由换成**负载 + 前缀感知路由**；给 KV 留足显存空间。\n3. **调度与喂料家族（ITL 抖动 / GPU 100% 但低吞吐）**\n   - 判据：TTFT 正常但 <code>ITL P99</code> 锯齿抖动（长 Prefill 打断 Decode）；或 <code>gpu_util</code> 很高但 <code>SM / Tensor Activity</code> 和 <code>Batch Size</code> 极低；\n   - 解法：调小 **Chunked Prefill** 分块或上 PD 分离；放大批并发，排查 CPU 侧 Tokenizer 瓶颈。\n4. **崩溃与硬件家族（Pod 重启 / 异常报错）**\n   - 判据：<code>Pod Events</code> + 日志 OOM + <code>GPU Memory Used</code> + **<code>DCGM XID Errors</code>**；\n   - 解法：先分辨软件显存配置问题还是硬件 XID 坏卡——坏卡先隔离再排障，切勿盲目放任 K8s 循环重启。",
      readTip: "强烈建议把左侧 How to diagnose common LLM inference problems 的 8 行原表直接打印或收藏成团队 Runbook 模板，每次线上复盘往表里补上你们自己的指标名和阈值。",
      pitfall: "排障最忌「一杆子打到底只看单层」：例如看到低前缀命中率就立刻去改路由算法，结果其实是业务前端在每条请求的 System Prompt 第一行加了「当前时间：2026-10-20 14:03:21」，任何路由器都救不了。"
    },
    {
      anchor: "LLM observability tools",
      title: "工具栈拼装指南：为什么没有任何单一开源工具能包打天下",
      badge: "Diátaxis 选型查表 · 基建监控 + 应用追踪双栈合流",
      md: "原文点破了一个很多团队选型时都会走弯路的事实：**目前没有任何一个开源 LLM 可观测工具能覆盖全部 5 层**。生产标准解法是把**两半工具栈拼在一起**：\n\n| 工具半区 | 负责覆盖的层级 | 开源代表工具 | 核心盲区（必须靠另一半补） |\n| --- | --- | --- | --- |\n| **基础设施与推理服务栈** | L1 集群 + L2 GPU + L3 引擎 + L4 请求延迟 | **Prometheus**（抓取引擎/DCGM/K8s）· **Grafana**（大盘告警）· **NVIDIA DCGM Exporter**（硬件剖析）· **OpenTelemetry**（含开发中 GenAI 语义规范）· **Loki / Elasticsearch**（集中日志） | 看不到 Prompt 语义、Agent 多跳工具逻辑、结构化输出合规率与回答质量退化 |\n| **应用追踪与评估栈** | L5 应用逻辑、多步链路与回答质量 | **Langfuse** · **Arize Phoenix**（基于 OTel）· **OpenLLMetry** · **MLflow Tracing** · **W&B Weave** | **只能从外部看每一次请求！完全看不见引擎内部的 KV Cache 压力、请求抢占和 GPU XID 硬件报错** |\n\n**一句话架构落地原则：** 只要你是**自建推理（Self-hosted）**，就绝不能只装一个 Langfuse/Phoenix 就完事——必须以 **Prometheus + DCGM + 引擎 `/metrics` + Grafana** 守住底层生死线，再叠加应用层 Tracing 看清上层业务链路与质量。",
      readTip: "留意左侧对 OpenTelemetry GenAI semantic conventions 的实事求是提醒：它目前仍处于演进开发期（in development），字段命名可能会变动，接入时做好适配层隔离。",
      pitfall: "很多应用团队习惯直接把生产 Prompt 同步上报给外部 SaaS Tracing 平台——不仅可能违反数据不出 VPC 合规，如果上报 SDK 放在请求主路径里同步阻塞，Tracing 平台一抖动还会反手拖慢你的推理延迟。"
    },
    {
      anchor: "FAQs",
      title: "从零落地的 3 个实操问题：先配哪几个指标？TTFT 多快算好？怎么靠它省钱？",
      badge: "落地闭环 · MVP 指标清单、SLO 标尺与 FinOps 闭环",
      md: "### 1. 起步阶段先监控哪几个指标最划算（MVP 最小集）？\n\n不要第一天就铺 200 张图表，按**三层递进**落地就够抓出 90% 的问题：\n1. **用户体验层（立刻上线）**：TTFT、ITL、端到端延迟（含 P90/P99）、Error Rate、Tokens/s；\n2. **推理引擎层（核心增补）**：Running & Waiting Requests、KV Cache Usage、Prefix Cache Hit Rate、Preemptions；\n3. **GPU 硬件层（防暗雷）**：GPU Memory Used、SM Activity、XID Errors。\n\n### 2. 什么样的 TTFT 才算「合格」？\n\n没有统一标准，必须按交互形态设 **P90 或 P99 SLO**：\n- **代码补全（Code Completion）**：通常要求 **$< 100\\text{ ms}$**（稍慢就打断打字节奏）；\n- **实时对话（Interactive Chat）**：通常目标 **$< 500\\text{ ms}$**；\n- **离线批处理（Batch Jobs）**：可容忍**数秒甚至更长**，重点应转向每美元吞吐。\n\n### 3. 可观测性怎么直接帮你省真金白银？\n\n它把原本「一笔糊涂账的 GPU 发票」变成可动刀的浪费清单：\n- 揪出夜间或低频模型的**空转副本**；\n- 揪出并发太小没攒起批的**低效 GPU**；\n- 揪出动态前缀导致重复算 Prefill 的**低缓存命中率**；\n- 把 Token 数和 GPU-hours 精确分摊到**具体模型、租户和功能**，立刻看清哪条业务线吃掉了 80% 算力预算。",
      readTip: "左侧这三道 FAQ 非常适合直接拿来做团队监控体系评审的验收标准：先对照第 1 题检查三层最小集齐不齐，再拿第 2 题和产品经理签下 P99 TTFT SLO 契约。",
      pitfall: "把不同场景混在同一个 SLO 目标里（比如拿代码补全 100ms 的标准去要求后台文档总结任务）会让你为了根本不需要的低延迟买下几倍冗余 GPU——先按场景分级定 SLO，再配资源。"
    }
  ],
  checks: [
    {
      q: "线上大盘显示某张 H100 的 nvidia-smi 利用率长期 99%，但每秒输出 Token 吞吐还不到预期的一半。为什么 utilization.gpu 会制造这个假象？你下一步应该看哪 3 个指标来定性？",
      a: "因为 NVML 的 <code>utilization.gpu</code> 只统计「采样窗口内是否至少有 1 个 Kernel 运行过」，不管它占用了多少 SM 或显存带宽（即使 Batch=1 的小 Kernel 连续跑也能报 100%）。下一步应立刻查 DCGM 的 **SM Activity / Tensor Core Activity / Memory Bandwidth Activity**，同时对照引擎的 **Running Batch Size** 与 **CPU/Tokenizer 耗时**，区分是并发太小没攒起批，还是 CPU 喂料阻塞。"
    },
    {
      q: "线上实时对话服务的 TTFT 一直稳在 300ms 左右，但用户普遍反馈输出文字「一卡一卡的」。用本文五层监控思路，最先怀疑什么根因？怎么验证与修复？",
      a: "这是典型的 **TTFT 正常但 ITL P99 剧烈抖动**。头号嫌疑是**长输入 Prefill 与正在进行的 Decode 混在同一批里互相抢占**（或 Batch 过大拖慢单步 Decode）。验证方法：对照 **ITL P90/P99、Prompt Length 分布与 Batch Size**；修复手段：开启并调细 **Chunked Prefill** 分块、控制单步批上限，或在高并发下升级为 **Prefill-Decode 分离**。"
    },
    {
      q: "为什么原文强调「已经接入了 Langfuse 或 Arize Phoenix，自建推理集群依然盲了一大半」？它们和 Prometheus + DCGM 的边界在哪里？",
      a: "Langfuse、Arize Phoenix 这类应用层 Tracing/Eval 工具只能从**请求外部**观测端到端耗时、多步 Agent Span、Prompt 与回答质量，**完全看不到推理引擎内部的 KV Cache 水位、请求抢占（Preemptions）、队列堆积，也看不到 GPU 硬件的 SM 活跃度、温控降频和 XID 报错**。自建推理必须用「Prometheus + DCGM + 引擎 <code>/metrics</code> + Grafana」与应用 Tracing 双栈拼接。"
    }
  ]
});
