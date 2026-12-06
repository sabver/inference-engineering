window.IEGuide.register("books/web-books/scaling-book/inference.md", {
  title: "Transformer 推理全解：从单步解码到分布式引擎",
  enTitle: "All About Transformer Inference",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 22,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "副模型：OSTEP · 核心难题破案",
  modelWhy: "这一章把推理系统从最原始的重复前向一路演进到分离式集群引擎（JetStream）。用机器演进视角把每一步升级的瓶颈、收益和失效边界摆成清晰对比，就能看透 KV Cache、GQA、TP 通信上界与 P/D 分离为何环环相扣。",
  tldr: String.raw`Transformer 推理其实是**两头性格截然相反的猛兽**：Prefill 一次吞下整段提示词，几乎总是**算力受限**；Generation（Decode）一次只能吐 1 个 token，Attention 的算术强度被钉死在 $\approx 1$，整个推理工程都在“吞吐—延迟帕累托前沿”上与权重和 KV Cache 的 HBM 带宽做博弈。`,
  crux: String.raw`核心难题：同一个 Transformer 权重、同一张 TPU/GPU，为什么训练和 Prefill 轻易吃满算力，一到 Decode 逐字生成就退化成昂贵的“内存搬运工”？我们如何把一台单卡 $B=1$ 的朴素解码机一步步改造成支撑高并发、低延迟的分布式推理引擎？`,
  related: [
    { href: "ch/01-decode-loop.html", label: "第 1 章 · 解码循环与 KV Cache" },
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline 与临界批大小" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理与调度" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · PagedAttention 与前缀缓存" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 张量并行与通信上界" }
  ],
  glossary: [
    { en: "Prefill", zh: "预填充阶段", hint: "一次性并行处理整段提示词并写出初始 KV Cache，决定首字延迟 TTFT" },
    { en: "Generation / Decode", zh: "自回归解码阶段", hint: "逐 token 循环生成并追加 KV Cache，决定每字延迟 TPOT" },
    { en: "KV Cache", zh: "键值缓存", hint: "缓存历史 token 的 Key/Value 投影，把生成复杂度从 O(n^2)/O(n^3) 压到 O(n)/O(n^2)" },
    { en: "Critical Batch Size (B_crit)", zh: "临界批大小", hint: "线性层从带宽受限跃迁到算力受限的最小 token 批大小（TPU v5e bf16 为 240）" },
    { en: "GMQA / GQA", zh: "分组多查询注意力", hint: "多个 Query 头共享更少的 KV 头，按比例直接缩小 KV 显存与带宽压力" },
    { en: "Disaggregated Serving", zh: "P/D 分离部署", hint: "把 Prefill 与 Decode 拆到不同机器切片，消除互相阻塞并各自采用最优切分" },
    { en: "Continuous Batching", zh: "连续批处理", hint: "在 token 步粒度动态插入新请求、释放已完成槽位，消灭静态批尾部长尾空转" },
    { en: "Prefix Caching", zh: "前缀缓存", hint: "用 LRU Trie 复用多轮对话或系统提示词的公共前缀 KV，直接省掉重复 Prefill 算力" }
  ],
  heroViz: {
    type: "widget",
    widget: "W7",
    title: "全篇核心互动 · Decode 张量并行通信上界 Y ≤ F / (B·β)",
    sub: "先动手拨动前馈维度 F、解码批大小 B 与带宽比 β = W_hbm / W_ici，提前感受原文第三节最反直觉的结论：小批 Decode 可以切得比训练更碎！",
    caption: "复用本教程组件 W7；公式直接源自左侧原文 Distributing Inference → Generation 一节。"
  },
  sections: [
    {
      anchor: "The Basics of Transformer Inference",
      title: "演进 v0 → v1：从朴素重算撞墙到 Prefill/Decode 算术强度分叉",
      badge: "v0 → v1 · 机器起手式与 Roofline 分叉",
      md: String.raw`如果你把训练好的 Transformer 直接套个 <code>for</code> 循环每次把整段前缀重新送进模型，生成 $n$ 个 token 在 FFW 上是 $O(n^2)$、在 Attention 上高达 $O(n^3)$。给机器装上第一块关键部件——**KV Cache**，把历史 token 的 $K, V$ 投影存下来，推理就一分为二：

- **Prefill（预填充）**：一次并行算完长度为 $T$ 的整段 prompt，把所有历史 $K, V$ 写入显存，顺手拿到第一个输出 token 的 logits（决定 **TTFT**）。
- **Generation / Decode（生成）**：每步只喂 1 个新 token，读出全部权重 + 历史 KV Cache，算完把新 token 的 $k,v$ 追加进缓存（决定 **TPOT / 每步延迟**）。

### 算账：为什么线性层和 Attention 在两个阶段判若两人？

把 Transformer 拆成 **线性层（MLP + QKV/O 投影）** 与 **点积 Attention** 两块，各自算一次算术强度（$\text{FLOPs} / \text{Bytes}$）：

1. **线性层** $\text{bf16}[B, D] \times \text{bf16}[D, F]$：当 $B \ll D, F$ 时，访存主要花在读权重 $2DF$ 上，算力为 $2BDF$，于是算术强度 $\approx B$。要打满算力，每副本 token 批大小必须跨过**临界批大小**：
   $$B_\text{crit} = \beta \cdot \alpha_\text{hbm} = \frac{\text{bits per param}}{\text{bits per activation}} \cdot \frac{C}{W_\text{hbm}}$$
   - **TPU v5e（bf16）**：$\frac{1.97\times 10^{14}}{8.20\times 10^{11}} = \mathbf{240}$；**H100（bf16）**：$\approx \mathbf{280}$。
   - **W8A16 权重量化**（INT8 权重 + bf16 算力）：搬运量减半而算力不变，$B_\text{crit}$ 腰斩到 **120**！
   - **W8A8 全量化**（INT8 权重 + INT8 算力）：TPU v5e INT8 算力翻倍至 $394\text{ TOPS/s}$，$B_\text{crit}$ 又弹回 **240**。
   - Prefill 随便一段 prompt 就有几百上千 token，轻易超过 240；而 Decode 每个请求只贡献 1 个 token，必须同时并发 **240 个请求** 才能让线性层进入算力区！

2. **点积 Attention（FlashAttention 融合后）**：读 $Q[B,T,D]$、读 $KV[B,S,D]$、写 $O[B,T,D]$，总访存 $4BSD + 4BTD$，总算力 $4BSTD$，于是：
   $$\text{AI}_\text{attn} = \frac{4BSTD}{4BSD + 4BTD} = \frac{ST}{S + T}$$
   - **Prefill** 时 $S = T \implies \text{AI}_\text{attn} = T/2$（超过 ~480 token 即算力受限）。
   - **Decode** 时 $T = 1 \ll S \implies \text{AI}_\text{attn} \approx \mathbf{1}$！注意 $B$ 和 $D$ 全被消掉了——**无论你怎么增大 Batch Size，每个请求都背着自己的 KV Cache，Decode Attention 永远死死钉在 HBM 带宽墙上。**`,
      viz: {
        type: "svg",
        title: "Prefill vs Decode 算术强度分叉图（TPU v5e bf16 硬件拐点 = 240）",
        sub: "同样一份代码与硬件，Prefill 随序列长度快速冲进算力区，Decode 却在 Attention 上被结构性锁死在带宽区。",
        svg: `<svg viewBox="0 0 640 236" role="img" aria-label="Prefill 与 Decode 在线性层和注意力层的算术强度分叉示意图">
  <defs>
    <marker id="inf-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
    <marker id="inf-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-b)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="296" height="204" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="32" y="39" font-size="13" font-weight="600" fill="var(--fig-ink)">1. 线性层 (MLP / QKV / O)</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">AI ≈ B（靠所有 token 共享同一份权重）</text>
  <line x1="42" y1="184" x2="294" y2="184" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <line x1="42" y1="184" x2="42" y2="74" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <rect x="43" y="76" width="132" height="107" fill="var(--gate-soft)" opacity="0.55"/>
  <rect x="175" y="76" width="118" height="107" fill="var(--done-soft)" opacity="0.55"/>
  <line x1="175" y1="74" x2="175" y2="184" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="4 3"/>
  <text x="175" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">B_crit = 240</text>
  <path d="M 42 184 L 175 96 L 290 96" fill="none" stroke="var(--fig-a)" stroke-width="2.4"/>
  <circle cx="88" cy="153" r="5" fill="var(--fig-b)"/>
  <text x="97" y="157" font-size="11" font-weight="600" fill="var(--fig-b)">Decode (B小)</text>
  <circle cx="238" cy="96" r="5" fill="var(--fig-good)"/>
  <text x="238" y="114" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Prefill (T≫240)</text>
  <text x="108" y="202" text-anchor="middle" font-size="11" fill="var(--fig-muted)">HBM 带宽受限</text>
  <text x="234" y="202" text-anchor="middle" font-size="11" fill="var(--fig-good)">MXU 算力受限</text>

  <rect x="328" y="16" width="296" height="204" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="344" y="39" font-size="13" font-weight="600" fill="var(--fig-ink)">2. 点积注意力 (FlashAttention)</text>
  <text x="344" y="56" font-size="11" fill="var(--fig-muted)">AI = S·T / (S + T)（B 与 D 全被约掉）</text>
  <line x1="354" y1="184" x2="606" y2="184" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <line x1="354" y1="184" x2="354" y2="74" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <line x1="354" y1="100" x2="604" y2="100" stroke="var(--fig-warn)" stroke-width="1.3" stroke-dasharray="4 3"/>
  <text x="602" y="94" text-anchor="end" font-size="11" fill="var(--fig-warn)">算力阈值 240</text>
  <path d="M 358 176 L 560 80" fill="none" stroke="var(--fig-a)" stroke-width="2.4" marker-end="url(#inf-arr-a)"/>
  <text x="488" y="128" font-size="11" font-weight="600" fill="var(--fig-a)">Prefill: T/2 (线性爬升)</text>
  <path d="M 358 176 L 586 176" fill="none" stroke="var(--fig-b)" stroke-width="2.6" marker-end="url(#inf-arr-b)"/>
  <text x="478" y="166" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">Decode (T=1): AI ≈ 1（永远贴地）</text>
  <text x="480" y="204" text-anchor="middle" font-size="11" fill="var(--fig-muted)">上下文长度 S 或批大小 B 增大 →</text>
</svg>`,
        caption: "读左文 Linear operations 与 What about attention 两小节时，对照这张分叉图能一眼看清为何 Decode 增大 Batch 也救不了 Attention。"
      },
      readTip: "原文开头的 What do we actually want to optimize? 区分了离线批量、在线流式对话与端侧单用户三种场景；重点精读 Linear operations 的 240/120 推导和 Attention 约掉 B、D 的那一步。",
      pitfall: "很多初学者误以为“只要把 Decode Batch Size 拉到 240，整个模型就吃满算力了”。错！拉到 240 只能让 MLP 和投影矩阵进入算力区，Decode Attention 仍因每个请求独享 KV Cache 而卡在 HBM 带宽上。"
    },
    {
      anchor: "Theoretical estimates for LLM latency and throughput",
      title: "演进标尺：全章最核心的一条步长公式与 LLaMA 2-13B 显存实算",
      badge: "v1 记分牌 · 吞吐/延迟下界公式",
      md: String.raw`作者在原文里特意加粗强调：**如果整章只带走一条公式，就是这条通用解码步长下界**：

$$T_\text{step} = \underbrace{\frac{B \cdot S_\text{KV}}{W_\text{HBM}}}_{\text{Attention（永远带宽受限）}} + \underbrace{\max\!\left(\frac{2 B P}{C},\;\frac{S_\text{param}}{W_\text{HBM}}\right)}_{\text{MLP 与线性层（随 } B \text{ 切换）}}$$

把公式套进原文的两个硬核数字算例，立刻长出“数量级直觉”：

### 算例 1：随堂小测（30B INT8 @ TPU v5e 4×4，8k 上下文，100 kB/tok KV）
- 16 芯总带宽 $16 \times 820\text{ GB/s} = 13.12\text{ TB/s}$，总 bf16 算力 $16 \times 197\text{ TF/s} = 3152\text{ TF/s}$；单条 KV = $819.2\text{ MB}$。
- **$B = 4$（小批，全带宽受限）**：$(4 \times 0.819 + 30)\text{ GB} / 13.12\text{ TB/s} \approx \mathbf{2.5\text{ ms}}$。
- **$B = 256$（大批，MLP 算力受限）**：KV 搬运 $(256 \times 0.819)/13120 \approx 16.0\text{ ms}$ + MLP 算力 $(2\times 256\times 30)/(3.152\times 10^6) \approx 4.9\text{ ms} \approx \mathbf{21\text{ ms}}$。注意大 Batch 下 **KV 搬运居然是算力的 3 倍多**！

### 算例 2：LLaMA 2-13B 在 8×TPU v5e（128 GiB HBM）上的惨案与反转
推理没有优化器状态与反向激活检查点，bf16 权重只占 26 GB。但 LLaMA 2-13B 用的是 40 头纯 MHA，单条 8k 上下文的 KV Cache 高达：
$$8192 \times 40 \times 128 \times 40 \times 2 \times 2 = \mathbf{6.7\text{ GB}}$$
**4 条请求的 KV Cache 就超过了整个 13B 模型的权重！** 跑在 8 芯 128 GiB 上，刚到 $B=16$（133.2 GiB）就直接 OOM，吞吐卡死在 ~788 tok/s。而只要把 KV 头从 40 降到 8（1:5 GQA），单条 KV 缩成 1.34 GB，立刻塞进 $B=64$，步长从 69.3 ms 暴降到 **17.0 ms**，吞吐飙升 **4 倍以上**（3757 tok/s）！`,
      viz: {
        type: "sliders",
        title: "动手试算 · LLaMA 2-13B (8×TPU v5e) 权重 vs KV Cache 显存与带宽探针",
        sub: "拖动批大小、上下文长度、KV 头数与量化格式，复现原文 LLaMA 2-13B 的两张对照表，亲眼看 OOM 红线和 KV 吞噬带宽的拐点。",
        controls: [
          { id: "bs", label: "Decode 批大小 B", min: 1, max: 240, step: 1, value: 16, unit: "seqs" },
          { id: "ctx", label: "上下文长度 S", options: [
            { value: 2048, label: "2,048 tokens" },
            { value: 4096, label: "4,096 tokens" },
            { value: 8192, label: "8,192 tokens（原文基准）" },
            { value: 16384, label: "16,384 tokens" }
          ], value: 8192 },
          { id: "kvh", label: "KV 注意力头数 K", options: [
            { value: 40, label: "K=40（原版 MHA）" },
            { value: 8, label: "K=8（1:5 GQA，原文对照）" },
            { value: 1, label: "K=1（极限 MQA）" }
          ], value: 40 },
          { id: "bpp", label: "权重与 KV 精度", options: [
            { value: 2, label: "bf16 (2 B/元素)" },
            { value: 1, label: "int8 (1 B/元素，bf16 算力)" }
          ], value: 2 }
        ],
        compute: function (v) {
          var chips = 8, hbmCap = 128, bw = 6.56e12, flops = 1.576e15;
          var params = 13e9;
          var paramBytes = params * v.bpp;
          var kvPerSeq = 2 * v.bpp * 128 * v.kvh * 40 * v.ctx;
          var kvBytes = v.bs * kvPerSeq;
          var totalGiB = (paramBytes + kvBytes) / 1e9;
          var paramGiB = paramBytes / 1e9;
          var kvGiB = kvBytes / 1e9;
          var kvMs = (kvBytes / bw) * 1000;
          var paramMs = (paramBytes / bw) * 1000;
          var flopsMs = ((2 * v.bs * params) / flops) * 1000;
          var mlpMs = Math.max(paramMs, flopsMs);
          var stepMs = kvMs + mlpMs;
          var tps = v.bs / (stepMs / 1000);
          var oom = totalGiB > hbmCap;
          var kvPct = (kvMs / stepMs) * 100;
          var mlpPct = (mlpMs / stepMs) * 100;
          var memPct = Math.min(100, (totalGiB / hbmCap) * 100);
          var kw = Math.max(6, Math.round(520 * (kvMs / stepMs)));
          var mw = 520 - kw;
          var mlpLabel = flopsMs > paramMs ? "MLP 算力主导" : "权重 HBM 搬运";
          var svg = '<svg viewBox="0 0 640 108" role="img" aria-label="单步解码延迟分解条形图">' +
            '<text x="20" y="24" font-size="12" font-weight="600" fill="var(--fig-ink)">单步时间构成（总计 ' + stepMs.toFixed(2) + ' ms）</text>' +
            '<rect x="20" y="36" width="' + mw + '" height="30" rx="5" fill="' + (flopsMs > paramMs ? 'var(--fig-good)' : 'var(--fig-a)') + '"/>' +
            '<rect x="' + (20 + mw) + '" y="36" width="' + kw + '" height="30" rx="5" fill="var(--fig-b)"/>' +
            (mw > 90 ? '<text x="' + (20 + mw / 2).toFixed(0) + '" y="55" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">' + mlpLabel + ' ' + mlpMs.toFixed(1) + 'ms</text>' : '') +
            (kw > 78 ? '<text x="' + (20 + mw + kw / 2).toFixed(0) + '" y="55" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">KV ' + kvMs.toFixed(1) + 'ms</text>' : '') +
            '<text x="20" y="88" font-size="11" fill="var(--fig-muted)">权重 ' + paramGiB.toFixed(1) + ' GB + KV ' + kvGiB.toFixed(1) + ' GB = ' + totalGiB.toFixed(1) + ' GB / 128 GB' + (oom ? '（已超 HBM 上限 OOM！）' : '（可装入 8×TPU v5e）') + '</text>' +
            '</svg>';
          return {
            svg: svg,
            metrics: [
              { label: "理论单步延迟", value: stepMs.toFixed(2) + " ms", tone: stepMs > 30 ? "warn" : "good" },
              { label: "8 芯总吞吐", value: Math.round(tps).toLocaleString() + " tok/s", tone: "accent" },
              { label: "总显存占用", value: totalGiB.toFixed(1) + " / 128 GB", tone: oom ? "bad" : "good" },
              { label: "当前瓶颈", value: kvMs > mlpMs ? "KV Cache 带宽" : (flopsMs > paramMs ? "MLP 算力受限" : "权重加载带宽"), tone: kvMs > mlpMs ? "bad" : (flopsMs > paramMs ? "good" : "warn") }
            ],
            bars: [
              { label: "HBM 容量占用", pct: memPct, text: totalGiB.toFixed(1) + " GB" + (oom ? " OOM" : ""), tone: oom ? "bad" : (memPct > 85 ? "warn" : "good") },
              { label: "KV 搬运耗时占比", pct: kvPct, text: kvPct.toFixed(0) + "%", tone: kvPct > 50 ? "bad" : "accent" },
              { label: mlpLabel + "占比", pct: mlpPct, text: mlpPct.toFixed(0) + "%", tone: flopsMs > paramMs ? "good" : "c" }
            ],
            verdict: oom
              ? "**已触发 OOM！** 当前 KV Cache 独占 **" + kvGiB.toFixed(1) + " GB**，远超 8 芯 128 GB 上限。试着把 KV 头数切到 **K=8 (GQA)** 或精度切到 **int8**，看看吞吐如何瞬间解放。"
              : (kvMs > mlpMs
                ? "KV 搬运已经压倒线性层（占单步 **" + kvPct.toFixed(0) + "%**）：再盲目加大批大小只换来边际递减的吞吐，且单步延迟线性恶化。"
                : "当前线性层仍占主导：继续增大批大小（在 128 GB 显存内）可以更充分分摊权重搬运成本，推高单芯片吞吐。")
          };
        },
        caption: "参数严格对齐原文 LLaMA 2-13B (L=40, H=128) 与 8×TPU v5e（128 GB HBM / 6.56 TB/s / 1576 TF/s）。"
      },
      readTip: "原文中那张 PaLM 帕累托图（来自 ESTI 论文）里有一个绿色异常点（C:32, B:16）：它掉出前沿的原因正是 32 张卡的 HBM 装不下更大 Batch，导致吞吐反而低于 64 张卡。",
      pitfall: "理论 Roofline 假设 HBM 读取与计算、ICI 通信完美重叠；原文细节折叠框明确提醒：XLA 并非完美，带模型并行的线性层往往在 BS=32 以上就会因通信未完全隐藏而开始出现延迟抬升。"
    },
    {
      anchor: "Tricks for Improving Generation Throughput and Latency",
      title: "演进 v2：给 KV Cache 动五台外科手术",
      badge: "v2 演进 · 压缩 KV 体积与带宽",
      md: String.raw`既然 KV Cache 既吃容量（卡死最大 Batch）又吃带宽（拖垮每步延迟），现代 LLM 推理用“架构改造 + 运行时优化”双管齐下，能把 KV 体积整体压缩 **一个数量级以上**：

| 优化手段 | 所属层面 | 砍容量？ | 砍每步 HBM 带宽？ | 核心机制与代价 |
| :--- | :---: | :---: | :---: | :--- |
| **GQA / GMQA**（分组多查询） | 模型架构 | ✅ 按 Q:KV 比例 | ✅ 同步大降 | 多 Query 头共享少量 KV 头，还顺便把 Attention 算术强度拉高 $N/K$ 倍 |
| **Local + Global 交替注意力** | 模型架构 | ✅ 封顶局部层 | ✅ 同步大降 | 局部层用滑动窗口封死最大 KV 长度，长上下文收益巨大 |
| **跨层共享 KV（CLA）** | 模型架构 | ✅ 显著省显存 | ⚠️ **未必降步长** | 相邻层复用同一份 KV，利于放大 Batch 和离线缓存，但多层计算可能仍需多次从 HBM 重读 |
| **量化（INT8 / FP8 / INT4）** | 训练后可用 | ✅ 2×–4× | ✅ 2×–4× | 无需重训就能砍权重和 KV 带宽，且 W8A16 可将 $B_\text{crit}$ 减半至 120 |
| **Ragged 读取 / PagedAttention** | 推理运行时 | ✅ 消灭 Padding | ✅ 只读有效长度 | 用 OS 页表思路按块分配 KV，彻底告别按 max_len 预留浪费，代价值得注意是内核与调度复杂度上升 |`,
      readTip: "注意原文对 Cross-layer KV sharing 的一句冷峻点评：它虽然缩小了 KV 显存占用，但未必降低单步延迟——这是区分“容量优化”与“带宽优化”的绝佳案例。",
      pitfall: "不要把“模型支持 128k 上下文”和“每条请求都要读满 128k KV”混为一谈：如果没有 Ragged Attention 或 PagedAttention，静态按最大长度 padding 会让短请求白白承担长请求的带宽税。"
    },
    {
      anchor: "Distributing Inference Over Multiple Accelerators",
      title: "演进 v3：把一台单卡推理机切上多卡集群（为什么 FSDP 是死刑）",
      badge: "v3 演进 · 多卡切分与通信边界",
      md: String.raw`单卡装不下大模型，或者单卡带宽不够压低延迟，就必须跨多张芯片分布推理。但 **Prefill 和 Decode 的切分法则天差地别**：

### 1. Prefill 切分：几乎等同训练
单条长序列本身算力受限，规则很简单：先做**张量/模型并行（TP）**直到触碰 FLOPs-ICI 拐点（单轴约 $F / 2200$，通常 4–8 路），再往外扩就切**序列并行（Sequence Parallel / Ring Attention）**。

### 2. Decode 切分：三大禁区 + 唯一出路（模型并行）
为什么训练时的三大法宝在 Decode 全线失灵？
1. **FSDP 是死刑**：Decode 读 HBM 权重都已经慢成瓶颈了，再通过比 HBM 慢一个数量级的 ICI 去 AllGather 权重，性能会直接退化一个数量级！（原文脚注提醒：训练完忘了关 FSDP 是线上最常见惨案之一。）
2. **纯数据并行（DP）毫无意义**：每张卡复制一份完整权重并不会加快权重加载，不如直接起多个独立模型副本服务小批请求。
3. **没有序列维度**：每步只有 1 个 token，没法对当前步切 Sequence。

**唯一出路是模型并行（让大块权重与 KV 躺平不动，只搬小块激活！）**。而且有一个极妙的红利——在 Decode 内存受限区，只要 ICI 通信还没盖过 HBM 权重搬运，就能继续加卡切分换低延迟：
$$T_\text{HBM} = \frac{2DF}{Y \cdot W_\text{hbm}},\quad T_\text{ICI} = \frac{2BD}{W_\text{ici}} \implies \text{通信成为瓶颈的条件：}\; Y > \frac{F}{B \cdot \beta}$$
其中 $\beta = W_\text{hbm}/W_\text{ici}$（TPU v5e/v6e 约等于 **8**）。举例：$F=16384, B=32, \beta=8 \implies$ 理论可切到 **64 路** 而不掉吞吐！

### 3. 切分 KV Cache：卡数超过 KV 头数怎么办？
优先沿 KV 头数 $K$ 切分（Megatron 风格）。一旦模型并行度超过 $K$（例如 GQA 只有 8 个 KV 头却要切 32 张卡），千万别把 KV 复制 4 份浪费带宽，而是**沿 Batch 维继续做二维切分** $\text{KV}[2, B_Z, S, K_Y, H]$！代价仅仅是在每层 Attention 前后多做两次轻量的 **AllToAll**（先把 $Q$ 从头分片转成批分片去乘本地静止的 KV，算完再把 $O$ 转回模型分片）。如果 Batch 太小或上下文极长，还可以沿序列维 $S$ 切分 KV 并做 FlashAttention 式的跨卡归约。`,
      viz: {
        type: "svg",
        title: "Decode 多卡切分核心机制：TP 通信边界与 GQA KV 二维切分",
        sub: "左图：为什么小 Batch 允许超额模型并行；右图：当总卡数 Y·Z 超过 KV 头数 K 时，用两次小激活 AllToAll 保住 KV 零复制。",
        svg: `<svg viewBox="0 0 640 248" role="img" aria-label="Decode 阶段张量并行通信上界与 KV Cache 二维分片流程图">
  <defs>
    <marker id="inf-arr-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-c)"/>
    </marker>
    <marker id="inf-arr-k" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-ink)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="292" height="216" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="32" y="39" font-size="13" font-weight="600" fill="var(--fig-ink)">MLP 模型并行上界 Y ≤ F / (B·β)</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">卡数 Y 增加：权重搬运 1/Y 下降，ICI 通信持平</text>
  <line x1="42" y1="186" x2="290" y2="186" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <line x1="42" y1="186" x2="42" y2="74" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <path d="M 52 84 Q 96 154 282 174" fill="none" stroke="var(--fig-a)" stroke-width="2.4"/>
  <text x="114" y="96" font-size="11" font-weight="600" fill="var(--fig-a)">T_HBM = 2DF / (Y·W_hbm)</text>
  <line x1="46" y1="146" x2="286" y2="146" stroke="var(--fig-b)" stroke-width="2.2" stroke-dasharray="5 3"/>
  <text x="284" y="138" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-b)">T_ICI = 2BD / W_ici</text>
  <line x1="158" y1="74" x2="158" y2="186" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="3 3"/>
  <circle cx="158" cy="146" r="4.5" fill="var(--fig-warn)"/>
  <text x="158" y="206" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">拐点 Y* = F / (B·β)</text>
  <text x="98" y="222" text-anchor="middle" font-size="11" fill="var(--fig-good)">安全提速区</text>
  <text x="228" y="222" text-anchor="middle" font-size="11" fill="var(--fig-bad)">ICI 拖累区</text>

  <rect x="324" y="16" width="300" height="216" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="340" y="39" font-size="13" font-weight="600" fill="var(--fig-ink)">KV 二维分片 (Y·Z &gt; K 时的两步 AllToAll)</text>
  <text x="340" y="56" font-size="11" fill="var(--fig-muted)">不动笨重 KV[B_Z, S, K_Y, H]，只搬轻量 Q/O</text>

  <rect x="342" y="72" width="114" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="399" y="92" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Q [B, N_YZ, H]</text>

  <line x1="456" y1="88" x2="494" y2="88" stroke="var(--fig-c)" stroke-width="1.8" marker-end="url(#inf-arr-c)"/>
  <text x="475" y="80" text-anchor="middle" font-size="11" fill="var(--fig-c)">A2A</text>

  <rect x="498" y="72" width="112" height="32" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="554" y="92" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Q [B_Z, N_Y, H]</text>

  <line x1="554" y1="104" x2="554" y2="128" stroke="var(--fig-ink)" stroke-width="1.5" marker-end="url(#inf-arr-k)"/>

  <rect x="342" y="132" width="268" height="34" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="476" y="153" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">本地 Attention × 静止 KV [B_Z, S, K_Y, H]</text>

  <line x1="554" y1="166" x2="554" y2="186" stroke="var(--fig-ink)" stroke-width="1.5" marker-end="url(#inf-arr-k)"/>

  <rect x="498" y="188" width="112" height="32" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="554" y="208" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">O [B_Z, K_Y, M]</text>

  <line x1="498" y1="204" x2="460" y2="204" stroke="var(--fig-c)" stroke-width="1.8" marker-end="url(#inf-arr-c)"/>
  <text x="479" y="196" text-anchor="middle" font-size="11" fill="var(--fig-c)">A2A</text>

  <rect x="342" y="188" width="114" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="399" y="208" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">O [B, N_YZ, H]→AR</text>
</svg>`,
        caption: "左侧通信拐点与页首 W7 互动滑块完全一致；右侧对应原文 Sharding the KV cache 折叠框里的 12 步精确算法。"
      },
      readTip: "务必点开原文 Sharding the KV cache 下的算法折叠框（12 行伪代码），顺着下标 B_Z、K_Y、N_YZ 走一遍，就能彻底理解两步 AllToAll 是怎么把张量形状严丝合缝对上的。",
      pitfall: "别被 64 路理论值冲昏头脑：第一，前提是 KV Cache 也能跟着切满 64 份；第二，一旦 Batch 太小导致激活字节数跌破延迟墙（见附录 C），ICI 延迟会比带宽先撞墙。"
    },
    {
      anchor: "Designing an Effective Inference Engine",
      title: "演进 v4：把单步算子组装成引擎——静态批 → 交错调度 → 分离式 JetStream",
      badge: "v4 终极形态 · 推理引擎三代演进",
      md: String.raw`单步算得再快，调度器设计错了照样白搭。原文沿着清晰的试错路径，把推理引擎演进了三代：

1. **第 1 代：静态批处理（Batched Prefill → Batched Decode）**
   - 攒满一批请求一起 Prefill，再一起 Decode 到最慢那条结束。
   - **四大死穴**：① TTFT 与 Decode Batch 强耦合；② 短请求干等长请求，尾部槽位空转；③ 批量 Prefill 必须按最长 prompt 做 Padding 浪费算力；④ Prefill 与 Decode 被迫共用一套硬件切分。只适合端侧单用户或早期原型。

2. **第 2 代：交错调度（Interleaved：Prefill $B=1$ + 连续批 Decode）**
   - 只要 Decode 槽位一空，立刻用 $B=1$ 插队做一条新请求的 Prefill（单条足够吃满算力且无 Padding），再把 KV 塞进连续批 Decode。
   - **适用与痛点**：非常适合只看吞吐的离线评测；但在在线对话里，**用户 B 的一次长 Prefill 会瞬间冻住所有正在流畅吐字的用户 A**，造成剧烈的流式卡顿（jitter）。

3. **第 3 代：P/D 分离部署（Disaggregated Serving）+ 前缀缓存（Prefix Caching）**
   - 把 **Prefill 切片**和 **Decode 切片**物理拆开：Prefill 专注算力与低 TTFT，算完通过网络把 KV 发给 Decode 切片插入连续批池；两边可以按流量独立扩缩容、各自选用最优拓扑（Decode 切更多路 TP，Prefill 省出全部 HBM 做前缀缓存）。
   - **Prefix Caching（LRU Trie）**：多轮对话和系统提示词的公共前缀 KV 完全一致，直接复用可免去海量 Prefill 算力；除了闲置 HBM，还可以借用宿主机的海量 **Host DRAM**（例如 8×TPU v5e 有 128 GiB HBM，但配了约 **450 GiB Host DRAM**），只需配合亲和路由（affinity routing）把同一会话的后续轮次送回同一副本。
   - **开源样板 JetStream**：整个引擎被干净地抽象成 3 个线程（<code>prefill thread</code> / <code>transfer thread</code> / <code>generate thread</code>）和 3 个引擎接口方法（<code>prefill</code> / <code>insert</code> / <code>generate</code>）。`,
      viz: {
        type: "svg",
        title: "推理引擎演进：吞吐-延迟帕累托前沿推移与 JetStream 分离架构",
        sub: "从静态批到 P/D 分离 + 连续批处理，本质是把“批大小耦合”与“互相阻塞”一层层剥离，整体把帕累托曲线向左下方（更低延迟、更高吞吐）推近。",
        svg: `<svg viewBox="0 0 640 250" role="img" aria-label="三代推理引擎帕累托前沿对比与 JetStream P/D 分离流水线图">
  <defs>
    <marker id="inf-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
    <marker id="inf-arr-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="286" height="218" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="32" y="39" font-size="13" font-weight="600" fill="var(--fig-ink)">吞吐 — 延迟帕累托前沿推移</text>
  <line x1="48" y1="196" x2="284" y2="196" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <line x1="48" y1="196" x2="48" y2="58" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <text x="166" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">单 token 延迟 (越左越快)</text>
  <text x="58" y="68" font-size="11" fill="var(--fig-muted)">吞吐/芯 (越高越省)</text>
  <path d="M 118 182 Q 168 148 272 138" fill="none" stroke="var(--fig-muted)" stroke-width="1.8" stroke-dasharray="4 3"/>
  <text x="272" y="132" text-anchor="end" font-size="11" fill="var(--fig-muted)">v1 静态批</text>
  <path d="M 88 176 Q 134 114 270 104" fill="none" stroke="var(--fig-a)" stroke-width="2"/>
  <text x="270" y="98" text-anchor="end" font-size="11" fill="var(--fig-a)">v2 交错连续批</text>
  <path d="M 64 166 Q 94 78 270 72" fill="none" stroke="var(--fig-good)" stroke-width="2.6"/>
  <text x="270" y="66" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">v3 分离 + 前缀缓存</text>
  <line x1="168" y1="142" x2="112" y2="92" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#inf-arr-g)"/>

  <rect x="314" y="16" width="310" height="218" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="330" y="39" font-size="13" font-weight="600" fill="var(--fig-ink)">JetStream 分离式引擎流水线</text>
  <text x="330" y="56" font-size="11" fill="var(--fig-muted)">三大接口：prefill() → insert() → generate()</text>

  <rect x="330" y="72" width="114" height="72" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="387" y="94" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Prefill 切片</text>
  <text x="387" y="112" text-anchor="middle" font-size="11" fill="var(--fig-ink)">B=1 算力优先</text>
  <text x="387" y="129" text-anchor="middle" font-size="11" fill="var(--fig-muted)">+ LRU Trie 缓存</text>

  <line x1="444" y1="108" x2="490" y2="108" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#inf-arr-m)"/>
  <text x="467" y="96" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">KV 传输</text>
  <text x="467" y="124" text-anchor="middle" font-size="11" fill="var(--fig-muted)">insert()</text>

  <rect x="494" y="72" width="116" height="72" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="552" y="94" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Decode 切片</text>
  <text x="552" y="112" text-anchor="middle" font-size="11" fill="var(--fig-ink)">大 Batch 连续批</text>
  <text x="552" y="129" text-anchor="middle" font-size="11" fill="var(--fig-muted)">多路 TP 压低延迟</text>

  <rect x="330" y="160" width="280" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.1"/>
  <text x="470" y="181" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Orchestrator 调度器（独立扩缩 Prefill / Decode）</text>
  <text x="470" y="200" text-anchor="middle" font-size="11" fill="var(--fig-muted)">亲和路由命中前缀缓存 · 450 GB Host DRAM 兜底冷 KV</text>
</svg>`,
        caption: "左侧示意帕累托前沿随调度演进向左上方移动；右侧对应原文 JetStream 的三线程/三接口架构。"
      },
      readTip: "结合左侧原文的 continuous-batching.gif 和 prefix-caching-trie.png 一起看：注意 Prefix Caching 需要 affinity routing，这会在工程上引入负载均衡与缓存命中率之间的权衡。",
      pitfall: "P/D 分离并非零成本：Prefill 算好的 KV Cache 必须跨网络传输到 Decode 切片。如果模型没做 GQA/量化导致 KV 过于庞大，网络传输时间就会反过来吃掉 TTFT 收益。"
    },
    {
      anchor: "Worked Problems",
      title: "习题精解：MoE 为什么把临界批大小放大 8 倍？2D 切分何时反超？",
      badge: "硬核习题 · 7 题关键洞见速查",
      md: String.raw`原文的 7 道课后题不是机械重复，而是藏着 **MoE 推理** 和 **大规模 2D 模型切分** 两大干货：

- **Q1–Q3（18.4B 自造模型，$L=64, D=4096, F=16384, N=32, K=8, H=256$）**：
  - 总参数 $L D(3F + 2H(N+K)) + DV \approx \mathbf{18.4\text{B}}$；INT8 KV 为 $2LKH = \mathbf{262\text{ kB/tok}}$。
  - 在 128k 超长上下文下，单条 KV 高达 **33.5 GB**！TPU v5e 4×4（256 GB）扣掉权重后只能塞下 **7 条**并发；把 KV 头砍到 $K=1$（MQA）立刻涨 8 倍到 **56 条**！权重全分片加载下界仅 $18.4/13120 \approx \mathbf{1.4\text{ ms}}$。
- **Q5–Q6（MoE 推理的致命数学：$E=16, k=2$）**：
  - 总参数暴涨 12 倍至 **212B**，但每 token 激活参数仅涨到 **31.2B**（$<2\times$），FLOPs 为 $2 \times 31.2\text{B} \times T$，KV 体积**完全不变**。
  - **最惊人的结论**：因为我们要从 HBM 读出 $E$ 份专家权重，却只做了 $k$ 份专家的 FLOPs，MoE 线性层的临界批大小暴涨 $E/k$ 倍！在 TPU v5e 上需要 $240 \times (16/2) = \mathbf{1920\text{ tokens}}$ 才能打满算力——这就是为什么 MoE 推理比稠密模型更渴望超大 Batch 和 Expert Sharding（<code>[E_Z, D_X, F_Y]</code>）。
- **Q7（2D Weight-Stationary 切分什么时候打赢传统 1D Megatron？）**：
  - 传统 1D 切分只切 $F$ 维，通信量 $T_\text{1D} = \frac{4BD}{3 W_\text{ici}}$ 不随卡数 $N$ 减小；
  - 2D 切分同时切 $D$ 和 $F$ 维，最优配比 $X=\sqrt{N/8}, YZ=\sqrt{8N}$ 下通信量竟然按 $1/\sqrt{N}$ 持续下降：
    $$T_\text{2D} \approx \frac{11.3 BD}{\sqrt{N} W_\text{ici}} < \frac{4BD}{3 W_\text{ici}} \iff N > \mathbf{72\text{ 芯}}$$
    这意味着超大规模（$>72$ 芯）推理时，2D 切分能打破传统 ~20 路 TP 的通信天花板！`,
      readTip: "做 Q5（MoE）和 Q7（2D 切分）时先遮住折叠答案，自己推一遍 E/k 因子和 √N 因子——这两条结论在现代 DeepSeek/Mixtral 推理架构里高频出现。",
      pitfall: "MoE 推理计算单步最小延迟时，小批 B=1 只需加载命中的 k 个专家，而一旦 B 稍微大一点几乎所有 E 个专家都会被命中，权重搬运量瞬间从 k 跳变到 E，延迟会出现断崖式跃升。"
    },
    {
      anchor: "Appendix",
      title: "四个隐藏彩蛋：实测 BS=240 曲线、延迟受限通信墙与投机采样",
      badge: "附录精选 · 工程实战边界补丁",
      md: String.raw`千万别跳过末尾的 4 个附录——它们专门修补正文里被理想化掉的工程现实：

1. **Appendix A（BS > 240 规则有多真实？）**：作者用 Colab 实测了 <code>d_model=8192, d_ff=32768</code> 的两层 matmul，结果与理论高度吻合——步长在 $B=240$ 之前几乎平躺（得益于权重预取），跨过 240 后呈清晰斜线爬升。
2. **Appendix B（2D Weight Stationary 图解）**：当卡数很大时，1D Megatron 把 $F$ 切得比 $D$ 还窄导致通信失衡；2D 同时切 $D$ 与 $F$ 使每个权重块接近正方形，降低总通信字节数。
3. **Appendix C（延迟受限通信——小 Batch 推理的隐形杀手！）**：
   $$T_\text{total} = \max\!\left(\frac{T_\text{min} \cdot |X|}{2},\;\frac{B_\text{bytes}}{W_\text{ICI}}\right)$$
   在 TPU 上每跳（hop）存在约 $1\,\mu\text{s}$ 的固定派发延迟。单向 ICI 带宽 $45\text{ GB/s}$ 时，只要单分片传输字节 $< 45\text{ kB}$（8 路 TP 时总 buffer $< \mathbf{360\text{ kB}}$），通信就不再受带宽限制而是**被跳数延迟卡死**！算一笔账：<code>BS=16, D=8192</code> 用 INT8 传输，激活才 **131 kB**——早早就撞上延迟墙了！
4. **Appendix D（Speculative Sampling 投机采样）**：
   - 用便宜的小模型（或 EAGLE/Medusa/DeepSeek MTP 这类内嵌草稿头）一口气猜出 $K$ 个 token，再交给大模型**单次前向并行校验**。
   - **为什么是“白嫖算力”？** 大模型本来就卡在 HBM 带宽上，校验 $K+1$ 个 token 和生成 1 个 token 的权重与 KV 搬运时间几乎一样，却一次性换回多个 token，而且通过贪心比对或非贪心 Metropolis-Hastings 拒绝采样，**数学上严格保证输出分布零偏移**！长上下文下因为多个 token 分摊了一次 KV 读取，甚至能实现“延迟降 + 吞吐升”双赢。`,
      readTip: "重点记住 Appendix C 的判据：INT8 下只要 Y > BD / 45000，TP 通信就进入延迟受限区；以及 Appendix D 中 Chinchilla 70B+4B 在代码任务（HumanEval）比自然语言（XSum）能猜更长步数的实测规律。",
      pitfall: "投机采样在“大 Batch 已经打满算力”的场景下会适得其反——因为校验额外草稿 token 会增加真实的 FLOPs 耗时；它只在小批低延迟或长上下文 KV 带宽主导时最具威力。"
    }
  ],
  checks: [
    {
      q: "为什么在 Decode 阶段增大 Batch Size 可以让 MLP 变成算力受限，却永远救不了纯 MHA Attention 的算术强度？",
      a: String.raw`MLP 的权重被整个 Batch 的 $B$ 个 token 共享，因此算术强度 $\approx B$，跨过 $B_\text{crit}$ 即可进入算力区；而 Attention 中每个请求拥有独立的 KV Cache，公式 $\frac{4BSTD}{4BSD+4BTD} = \frac{ST}{S+T}$ 里 $B$ 被彻底约掉，Decode 时 $T=1 \implies \text{AI}\approx 1$，永远被钉死在 HBM 带宽墙上。`
    },
    {
      q: "同样是在 TPU v5e 上把权重从 bf16 量化到 int8，为什么 W8A16 的临界批大小从 240 降到了 120，而 W8A8 又回到了 240？",
      a: String.raw`临界批大小 $B_\text{crit} = \beta \cdot C / W_\text{hbm}$。W8A16 把权重搬运量砍半（$\beta=0.5$）但算力仍用 bf16 的 $197\text{ TF/s}$，故 $B_\text{crit}=120$；W8A8 把算力也换成了翻倍的 int8 $394\text{ TOPS/s}$（$C$ 翻倍抵消了权重搬运减半），于是 $B_\text{crit}$ 回到 240——但它带来的收益是算力上限翻倍、延迟更低。`
    },
    {
      q: "在 Decode 阶段，为什么说“训练完忘了关 FSDP 会导致性能暴跌一个数量级”，而模型并行（TP）却可以切得比训练更深？",
      a: String.raw`Decode 本身就已经受限于从 HBM 搬运权重；FSDP 要求每层通过比 HBM 慢 ~8 倍的 ICI 跨卡 AllGather 权重，把最慢的瓶颈再恶化一个数量级。相反，TP 让权重留在本地 HBM 并被 $Y$ 张卡分摊（加载变快 $Y$ 倍），只需跨卡搬运极小的激活张量，因此在 $Y \le F/(B\cdot \beta)$ 内都可以持续换取更低延迟。`
    },
    {
      q: "把一个稠密模型改造成 E=16、k=2 的 MoE 后，它的临界批大小为什么会飙升到原来的 8 倍？这对推理部署意味着什么？",
      a: String.raw`大批推理时几乎全部 $E=16$ 个专家的权重都要从 HBM 搬进计算单元（访存 $\propto E$），但每个 token 只经过其中 $k=2$ 个专家（算力 $\propto k$），算术强度被稀释了 $E/k = 8$ 倍，导致在 TPU v5e 上需要 $240 \times 8 = 1920$ 个并发 token 才能打满算力。部署时必须配更大 Batch、量化专家权重，并采用 Expert Sharding 聚合更多芯片的 HBM 带宽。`
    }
  ]
});
