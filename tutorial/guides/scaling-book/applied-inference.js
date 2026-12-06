window.IEGuide.register("books/web-books/scaling-book/applied-inference.md", {
  title: "实战 LLaMA 3-70B 部署：TPU 选型、切片与帕累托账本",
  enTitle: "Serving LLaMA 3-70B on TPUs",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 16,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "副模型：3Blue1Brown · 算例反推直觉",
  modelWhy: "这一章是全书最硬核的“纸笔算大账”实战：直接把 LLaMA 3-70B 丢进真实云厂商报价与 TPU v5e 规格表里，算清每一毫秒延迟和每一分钱的成本。先给你一台实时试算记分牌打整场球，再逐层剥开量化、拓扑、Prefill 配比与帕累托前沿，就能彻底悟透为何“能装下的最小切片往往最贵”。",
  tldr: String.raw`在 TPU v5e（$5.8\times 10^{17}$ FLOPs/\$，性价比领先 H100 与 v5p）上部署 LLaMA 3-70B 的核心铁律是**“装得下 $\ne$ 跑得省”**：最小切片装完权重后只剩 **43 条** 8k KV 席位，远未触达临界批大小（$B_\text{crit}=120/240$）；把切片加倍或用 INT8/INT4 量化，能同时释放 KV 容量与通信余量，让单芯片 QPS 提升 **60% 以上**！`,
  crux: String.raw`整场球诊断书：在 TPU v5e 4×4（16 芯）上用 INT8 权重跑 LLaMA 3-70B，为什么把单 token 延迟仅仅放宽约 2 倍（5.5 ms → 11 ms），单 token 成本就能暴降近 **100 倍**？又为什么上下文一超过 2048，算力再猛也干不过 KV 搬运？`,
  related: [
    { href: "ch/03-memory.html", label: "第 3 章 · 显存账本与 KV 容量" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT、TPOT 与吞吐权衡" },
    { href: "ch/08-quantization.html", label: "第 8 章 · W8A16 / INT4 量化收益" },
    { href: "ch/13-serving.html", label: "第 13 章 · 分离部署与容量规划" }
  ],
  glossary: [
    { en: "FLOPs / Dollar", zh: "每美元算力", hint: "推理芯片选型的第一性启发指标：TPU v5e 达 5.8e17，高于 v5p 的 3.9e17 与 H100 的 3.3e17" },
    { en: "Minimum Slice", zh: "最小可装切片", hint: "刚好塞下模型权重所需的最小 TPU 拓扑（如 70B INT8 需 4x2=8 芯），但常因 KV 空间小而吞吐惨淡" },
    { en: "Full-HBM Step Floor", zh: "满显存步长常数", hint: "塞满一张 TPU v5e 的 16 GB HBM 并在每步读完它固定耗时 16GB / 820GB/s ≈ 19 ms" },
    { en: "W8A16", zh: "INT8 权重 + bf16 算力", hint: "无损量化最常用配置：权重搬运减半而算力不变，临界批大小 B_crit 从 240 降至 120" },
    { en: "QPS / Chip", zh: "单芯片每秒查询数", hint: "衡量推理成本效率的核心指标，直接与每 token 美元成本成反比" },
    { en: "P:G Server Ratio", zh: "Prefill / Generate 副本比", hint: "分离式部署下让两个池子同时打满所需的服务器数量比，取决于入参/出参长度与单步耗时" },
    { en: "Pareto Frontier", zh: "帕累托前沿", hint: "给定硬件与上下文下，调节 Batch Size 得到的延迟-吞吐最优包络曲线" }
  ],
  heroViz: {
    type: "sliders",
    title: "整场球试算台 · LLaMA 3-70B (TPU v5e) 拓扑、精度与帕累托实时推演器",
    sub: "自由调节芯片数、量化格式、解码批大小与上下文长度，实时复现原文所有纸笔算例（公式完全对齐原文末尾 Python 仿真脚本）。",
    controls: [
      { id: "chips", label: "TPU v5e 切片规模", options: [
        { value: 4, label: "2×2 = 4 芯 (64 GB HBM)" },
        { value: 8, label: "4×2 = 8 芯 (128 GB HBM)" },
        { value: 16, label: "4×4 = 16 芯 (256 GB HBM)" },
        { value: 32, label: "4×8 = 32 芯 (512 GB HBM)" },
        { value: 64, label: "8×8 = 64 芯 (1024 GB HBM)" }
      ], value: 16 },
      { id: "dtype", label: "权重与 KV 精度", options: [
        { value: 2, label: "bf16 (W16A16, 140 GB, 320 kB/tok)" },
        { value: 1, label: "int8 (W8A16, 70 GB, 160 kB/tok)" },
        { value: 0.5, label: "int4 (W4A16, 35 GB, 80 kB/tok)" }
      ], value: 1 },
      { id: "bs", label: "Decode 批大小 B", min: 1, max: 256, step: 1, value: 32, unit: "seqs" },
      { id: "ctx", label: "上下文长度 S", options: [
        { value: 2048, label: "2,048 tokens" },
        { value: 4096, label: "4,096 tokens" },
        { value: 8192, label: "8,192 tokens（原文基准）" },
        { value: 16384, label: "16,384 tokens" },
        { value: 32768, label: "32,768 tokens" }
      ], value: 8192 }
    ],
    compute: function (v) {
      var N = v.chips;
      var bpp = v.dtype;
      var B = v.bs;
      var S = v.ctx;
      var hbmPerChip = 16e9;
      var bwPerChip = 8.2e11;
      var flopsPerChip = 1.97e14;
      var params = 70e9;
      var paramBytes = params * bpp;
      var kvPerTok = 2 * 8 * 128 * 80 * bpp; // 163,840 * bpp bytes
      var kvBytes = B * S * kvPerTok;
      var totalGB = (paramBytes + kvBytes) / 1e9;
      var capGB = (N * hbmPerChip) / 1e9;
      var paramGB = paramBytes / 1e9;
      var kvGB = kvBytes / 1e9;
      var oom = totalGB > capGB;

      var kvMs = (kvBytes / (N * bwPerChip)) * 1000;
      var paramMs = (paramBytes / (N * bwPerChip)) * 1000;
      var flopsMs = ((2 * params * B) / (N * flopsPerChip)) * 1000;
      var mlpMs = Math.max(paramMs, flopsMs);
      var stepMs = kvMs + mlpMs;
      var tpsPerChip = B / (stepMs / 1000) / N;
      var qpsPerChip = tpsPerChip / 512; // median 512 decode tokens
      var maxBsFit = Math.max(0, Math.floor((N * hbmPerChip - paramBytes) / (S * kvPerTok)));
      var iciBoundMem = Math.floor(28672 / (8 * B));
      var iciWarn = N > 26 && B >= 120 * bpp;

      var memPct = Math.min(100, (totalGB / capGB) * 100);
      var kvShare = (kvMs / stepMs) * 100;
      var mlpShare = (mlpMs / stepMs) * 100;
      var wMlp = Math.max(6, Math.round(520 * (mlpMs / stepMs)));
      var wKv = 520 - wMlp;
      var mlpKind = flopsMs > paramMs ? "MLP 算力受限" : "权重 HBM 搬运";
      var mlpColor = flopsMs > paramMs ? "var(--fig-good)" : "var(--fig-a)";

      var svg = '<svg viewBox="0 0 640 112" role="img" aria-label="LLaMA 3-70B 单步解码耗时分解条形图">' +
        '<text x="20" y="24" font-size="12" font-weight="600" fill="var(--fig-ink)">TPOT 耗时分解：' + stepMs.toFixed(2) + ' ms/tok（满显存上限约 19.5 ms，当前可装最大 Batch = ' + maxBsFit + '）</text>' +
        '<rect x="20" y="36" width="' + wMlp + '" height="30" rx="5" fill="' + mlpColor + '"/>' +
        '<rect x="' + (20 + wMlp) + '" y="36" width="' + wKv + '" height="30" rx="5" fill="var(--fig-b)"/>' +
        (wMlp > 96 ? '<text x="' + (20 + wMlp / 2).toFixed(0) + '" y="55" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">' + mlpKind + ' ' + mlpMs.toFixed(1) + 'ms</text>' : '') +
        (wKv > 74 ? '<text x="' + (20 + wMlp + wKv / 2).toFixed(0) + '" y="55" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">KV ' + kvMs.toFixed(1) + 'ms</text>' : '') +
        '<text x="20" y="90" font-size="11" fill="' + (oom ? 'var(--fig-bad)' : 'var(--fig-muted)') + '">权重 ' + paramGB.toFixed(0) + ' GB + KV ' + kvGB.toFixed(1) + ' GB = ' + totalGB.toFixed(1) + ' / ' + capGB.toFixed(0) + ' GB' + (oom ? '（OOM！请加芯片、降精度或减 Batch）' : ' · 理论最大 QPS(512出参)/芯 ≈ ' + qpsPerChip.toFixed(2)) + '</text>' +
        '</svg>';

      var verdict;
      if (oom) {
        verdict = "**显存溢出（OOM）！** 当前配置最多只能装下 **Batch = " + maxBsFit + "**。原文的关键启示：如果不想牺牲吞吐，宁可把切片规模翻倍（如 4×2 → 4×4）或切换到更低精度（INT8 / INT4）。";
      } else if (iciWarn) {
        verdict = "**注意 ICI 通信天花板！** 处于大 Batch 算力区时，2 轴模型并行上界约为 $2\\times 28672 / 2200 \\approx 26$ 芯；当前 **" + N + " 芯** 纯 TP 会撞上通信墙。";
      } else if (kvMs > mlpMs) {
        verdict = "**KV 带宽主导区（占 " + kvShare.toFixed(0) + "%）**：就像原文帕累托图展示的那样，长上下文下 KV 搬运已压倒权重与 FLOPs；继续增大 Batch 只会线性拉长延迟。当前小批内存受限 TP 上界约为 " + iciBoundMem + " 路。";
      } else if (flopsMs > paramMs) {
        verdict = "**高效算力区！** 线性层已跨过临界批大小 $B_\\text{crit}=" + Math.round(240 * bpp) + "$，单芯片吞吐逼近硬件峰值（**" + Math.round(tpsPerChip) + " tok/s/chip**）。";
      } else {
        verdict = "**权重带宽主导区**：线性层尚未跨过临界批大小 $B_\\text{crit}=" + Math.round(240 * bpp) + "$，还有 **" + (capGB - totalGB).toFixed(0) + " GB** 闲置 HBM；增大 Batch 可直接换取更高单芯片吞吐。";
      }

      return {
        svg: svg,
        metrics: [
          { label: "单步延迟 TPOT", value: stepMs.toFixed(2) + " ms", tone: stepMs <= 12 ? "good" : (stepMs <= 20 ? "warn" : "bad") },
          { label: "单芯片吞吐", value: Math.round(tpsPerChip) + " tok/s/chip", tone: tpsPerChip > 600 ? "good" : "accent" },
          { label: "单芯片 QPS (512出参)", value: qpsPerChip.toFixed(2) + " QPS", tone: "c" },
          { label: "HBM 总占用", value: totalGB.toFixed(1) + " / " + capGB.toFixed(0) + " GB", tone: oom ? "bad" : (memPct > 85 ? "warn" : "good") }
        ],
        bars: [
          { label: "HBM 容量水位", pct: memPct, text: memPct.toFixed(0) + "%" + (oom ? " OOM" : ""), tone: oom ? "bad" : (memPct > 85 ? "warn" : "good") },
          { label: "KV 搬运时间占比", pct: kvShare, text: kvShare.toFixed(0) + "%", tone: kvShare > 55 ? "bad" : "accent" },
          { label: mlpKind + "占比", pct: mlpShare, text: mlpShare.toFixed(0) + "%", tone: flopsMs > paramMs ? "good" : "c" }
        ],
        verdict: verdict
      };
    },
    caption: "按原文 LLaMA 3-70B 架构参数（L=80, K=8, H=128, F=28672）与 TPU v5e（16 GB / 820 GB/s / 197 TF/s bf16）精确计算。"
  },
  sections: [
    {
      anchor: "What's the LLaMA Serving Story?",
      title: "整场球第 1 步：先看硬件性价比底牌与 70B 的 KV 显存底账",
      badge: "整场球起点 · 选芯片 + 算显存",
      md: String.raw`打开记分牌前，先把两个最硬的物理常数拍在桌上：

### 1. 选什么芯片部署？先算 **FLOPs / Dollar**
按 2025 年 2 月 GCP 报价横向对比：

| 芯片型号 | bf16 算力 (FLOPs/s) | 云端报价 (USD/h) | 性价比 (FLOPs / \$) | 定位判断 |
| :--- | :---: | :---: | :---: | :--- |
| NVIDIA H100 | $9.9\times 10^{14}$ | \$10.8 | $3.3\times 10^{17}$ | 算力/带宽单卡最猛，但每美元算力贵 |
| TPU v5p | $4.59\times 10^{14}$ | \$4.2 | $3.9\times 10^{17}$ | 训练主力 |
| **TPU v5e** | **$1.97\times 10^{14}$** | **\$1.2** | **$5.8\times 10^{17}$** | **推理性价比之王**（缺点是单芯仅 16 GB HBM） |

### 2. LLaMA 3-70B 的 KV 账本（即便有 1:8 GQA 依然吓人！）
LLaMA 3-70B 虽然已经把 KV 头砍到 $K=8$（相比 64 个 Query 头压缩了 8 倍），在 INT8 精度下每 token KV 仍占：
$$2 \times 8(K) \times 128(H) \times 80(L) \times 1\text{ B} \approx \mathbf{160\text{ kB/token}}$$
- 若上下文拉到 **32k**，单条序列 KV 就是 **5.3 GB**；若想跑满 $B=240$，总 KV 竟然高达 **1.3 TB**，光为了装下它就需要 **86 颗 TPU v5e**（是 70 GB 权重的近 19 倍）！
- 回到常规配置（**$B=32$, 8k 上下文, INT8 权重+KV**）：KV 占 $41.9\text{ GB}$ + 权重 $70\text{ GB} = \mathbf{112\text{ GB}}$。
  - 塞进 **4×2（8 芯，128 GB）**：极紧凑，步长 $112\text{ GB} / (8 \times 820\text{ GB/s}) \approx \mathbf{17\text{ ms}}$，单芯片吞吐 $\mathbf{235\text{ tok/s/chip}}$。
  - 升级到 **4×4（16 芯，256 GB）**：ICI 仍在安全区（$2\times 28672/2200 \approx 26 > 16$），**延迟直接砍半至 8.5 ms**，单芯片吞吐依然保持 235 tok/s/chip 不打折！`,
      readTip: "原文开篇的三道折叠问答其实是递进关系的：单 token KV → BS=32 总显存与最小切片 → 4×2 与 4×4 的步长对比。建议用上面的互动试算台逐一验证一遍。",
      pitfall: "4×2 切片虽然理论上 128 GB > 112 GB，但完全没给工作激活、编译临时缓存和系统开销留余量；生产环境往往得退一步减 Batch，或直接上 4×4。"
    },
    {
      anchor: "Thinking about throughput",
      title: "剥洋葱第 1 层：为什么“最小能装下的切片”往往单价最贵？",
      badge: "洋葱第 1 层 · 最小切片陷阱与 19 ms 定律",
      md: String.raw`这是整章最反直觉、也最具工程含金量的一课。先把 LLaMA 3-70B 三种精度放进各自“刚好装下权重”的最小 TPU v5e 切片（8k 上下文）：

| 精度 | 权重大小 | 最小切片 | 剩余 HBM | 可塞 8k KV 数（最大 Batch） | 满 HBM 单步延迟 | 最小切片 QPS/芯 | **切片翻倍后 QPS/芯** |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **bf16** | 140 GB | 4×4 (16 芯) | 116 GB | **43** | ~19 ms | 0.27 | **0.44**（4×8，+63%） |
| **int8** | 70 GB | 4×2 (8 芯) | 58 GB | **43** | ~19 ms | 0.55 | **0.90**（4×4，+64%） |
| **int4** | 35 GB | 2×2 (4 芯) | 29 GB | **43** | ~19 ms | 1.11 | **1.80**（2×4，+62%） |

盯紧这张表里藏着的三条黄金规律：

1. **惊人的 “19 ms 满显存常数”**：只要你把每个 TPU v5e 的 16 GB HBM 塞满（权重 + KV），每步解码要把整颗芯片的 HBM 从头读一遍，耗时永远约等于：
   $$\frac{16\text{ GB}}{820\text{ GB/s}} \approx \mathbf{19\text{ ms/step}}$$
   与精度无关、与切片大小无关！（若中位输出 512 token，整句生成约 9 秒。）
2. **为什么切片翻倍，单芯片成本反而暴降？** 最小切片里权重吃掉了一大半 HBM，不管哪种精度都只挤得下 **43 条**请求（远低于临界批大小 120 / 240）。一旦芯片数翻倍，多出来的整整一半 HBM **100% 净赚给 KV Cache**——bf16 4×8 的最大 Batch 从 43 暴涨到 **140**（超 3 倍！），于是单芯片 QPS 瞬间暴涨 60%+！
3. **量化隐藏的“第二重红利”——绕开 ICI 通信墙**：
   - 在 bf16 4×8（32 芯）上跑大 Batch 算力区时，2 轴模型并行上界只有 $Y \le 2\times 28672 / 2200 \approx \mathbf{26}$——32 芯纯 TP 撞通信墙了，拿不到满血峰值吞吐！
   - 而在 **int8（4×4 = 16 芯）** 或 **int4（2×4 = 8 芯）** 下，不仅单芯片 QPS 天生翻倍/四倍，更关键的是芯片数落在 $\le 16$ 的 ICI 甜点区，**纯模型并行就能跑出接近峰值的满载吞吐**！（不过如果在 bf16 4×8 上只跑小批 $B=64$，内存受限 TP 上界 $Y=28672/(8\times 64)=56 > 32$，$T_\text{ici}=11\,\mu\text{s} < T_\text{hbm}=18\,\mu\text{s}$，仍可用 4×8 来换更低延迟。）`,
      readTip: "注意原文在算完 0.27 / 0.55 / 1.11 QPS 后的坦诚注脚：这是忽略激活工作内存的乐观上界，真实生产往往约为理论值的一半，因此追求极致吞吐时拓扑往往要翻倍以上。",
      pitfall: "很多团队为了省机器预算，按“权重总字节 ÷ 单卡显存”向上取整买最小拓扑——结果因为 KV 池太小导致 Batch 上不去、算力严重空转，最终算下来每百万 token 的真实成本反而贵出一大截！"
    },
    {
      anchor: "What about prefill?",
      title: "剥洋葱第 2 层：Prefill 耗掉近 1 秒？P/D 分离配比怎么算？",
      badge: "洋葱第 2 层 · Prefill 算账与 P:G 配比",
      md: String.raw`把视角拉回端到端服务，Prefill 和 Decode 共同构成一条生产流水线：

### 1. 一次 8k Prefill 要等多久？（TTFT）
8192 token 早就铁板钉钉进入算力受限区。LLaMA 3-70B 前向每 token 约 $2 \times 70\text{B} = 140\text{ GFLOPs}$，在 16×TPU v5e 上假设拿下 **40% MFU**：
$$T_\text{prefill} = \frac{2 \times 70\times 10^9 \times 8192}{16 \times 1.97\times 10^{14} \times 0.4} \approx \mathbf{0.91\text{ 秒}}$$
对比 Decode 的 19 ms/步，单条长提示词的 Prefill 居然耗时近整整一秒！

### 2. Decode 池每一步腾出多少 KV 空间？
假设中位输入 $P$、中位输出 $G$、Decode 批大小 $B$：每步平均有 $B/G$ 条请求吐完 <code>&lt;EOS&gt;</code> 离开，每条释放 $P+G$ 个 token 的 KV，因此每步平均驱逐的 KV token 数为：
$$\text{Evicted tokens/step} = \frac{B \cdot (P + G)}{G}$$
代入原文例子（$B=32, P=8192, G=4096$）：每步驱逐 $32 \times 12288 / 4096 = \mathbf{96\text{ tokens/step}}$。

### 3. P/D 分离部署：Prefill 和 Decode 服务器按几比几配？
要让上游 Prefill 池生产 KV 的速率刚好等于下游 Decode 池消费请求的速率，列一道流量守恒方程即可：
$$\frac{P_\text{srv}}{T_\text{prefill}} = \frac{B \cdot G_\text{srv}}{T_\text{step} \cdot G}$$
代入原文场景（$P=8192, G=512, T_\text{prefill}=0.91\text{ s}, T_\text{step}=0.019\text{ s}, B \approx 32$）：
$$\frac{P_\text{srv}}{0.91} = \frac{32 \cdot G_\text{srv}}{0.019 \times 512} \implies \mathbf{P_\text{srv} \approx 3\, G_\text{srv}}$$
**长输入、短输出场景（如 RAG / 文档摘要）里，竟然需要配 3 倍于 Decode 的 Prefill 切片**，否则上游队列会立刻堵爆、TTFT 雪崩！`,
      readTip: "这三道问答完美串起了容量规划的闭环：单次 Prefill 时长 → KV 回收速率 → 稳态 P:G 比例。实际业务中一旦输入/输出长度比发生变化，就必须动态调整 P:G 配比。",
      pitfall: "公式里把 B=43 近似取 B=32 是为了给工作内存留出安全垫；如果线上命中了高比例 Prefix Cache（比如多轮对话或统一系统提示词），有效 Prefill 耗时大幅缩短，所需 Prefill 切片数也能成比例砍掉。"
    },
    {
      anchor: "Visualizing the Latency Throughput Tradeoff",
      title: "剥洋葱第 3 层：看穿 LLaMA 3-70B 帕累托前沿与 KV 统治区",
      badge: "洋葱第 3 层 · 帕累托曲线与源码拆解",
      md: String.raw`原文在这一节放出了两张极具震撼力的 Plotly 交互图（TPU v5e 4×4，INT8 权重 + bf16 算力），并贴出了全部 40 行 Python 仿真源码。读这两张图时，盯紧三个核心转折点：

1. **延迟翻倍换 100 倍成本暴跌**：从 $B=1$（约 5.5 ms/tok，几乎全在空搬 70 GB 权重）一路增大 Batch 到 $B \approx 120$（约 11–13 ms/tok），因为权重搬运时间被所有请求平摊，**单 token 延迟只涨了一倍，单芯片吞吐却暴涨了近 100 倍**！
2. **2k 上下文 vs 长上下文的命运分叉**：
   - 在 **2k 上下文**下，256 GB HBM 轻松装下 $B > 120$，曲线顺利冲上 **1 tok/ms/chip（1000 tok/s/chip）** 的算力天花板并拉平。
   - 一旦上下文拉到 **8k / 32k**，曲线**根本摸不到算力天花板就被 HBM OOM 硬生生截断**（8k 最多 $B \approx 139$，32k 最多 $B \approx 34$），而且曲线整体向右下方剧烈塌陷——同等吞吐下延迟大幅抬升。
3. **对数拆解图的残酷真相**：把单步耗时拆成 <code>param_comms_time</code>、<code>flops_time</code>、<code>kv_comms_time</code> 三条线后会发现——**只要上下文超过 2048，KV 缓存读取时间在几乎所有大 Batch 下都稳稳压过 FLOPs 计算时间**！这也是为何原文源码里用 <code>latency = max(flops_time, param_comms_time) + kv_comms_time</code> 来建模。`,
      viz: {
        type: "svg",
        title: "LLaMA 3-70B (TPU v5e 4×4, INT8 权重) 延迟-吞吐帕累托前沿与 SLA 边界",
        sub: "三条曲线精确按原文 40 行模型绘制：每条曲线自左向右增大 Batch Size，直至撞上 256 GB HBM 上限（终点圆点）。",
        svg: `<svg viewBox="0 0 640 264" role="img" aria-label="LLaMA 3-70B 在 TPU v5e 4x4 上不同上下文长度的延迟吞吐帕累托前沿曲线图">
  <rect x="16" y="16" width="608" height="232" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="34" y="38" font-size="13" font-weight="600" fill="var(--fig-ink)">单芯片吞吐 (tok/s/chip) vs 单步延迟 TPOT (ms) · 16×TPU v5e (INT8)</text>
  <line x1="68" y1="208" x2="600" y2="208" stroke="var(--fig-ink)" stroke-width="1.2"/>
  <line x1="68" y1="208" x2="68" y2="54" stroke="var(--fig-ink)" stroke-width="1.2"/>

  <line x1="68" y1="169" x2="600" y2="169" stroke="var(--fig-line)" stroke-width="0.9" stroke-dasharray="3 3"/>
  <line x1="68" y1="130" x2="600" y2="130" stroke="var(--fig-line)" stroke-width="0.9" stroke-dasharray="3 3"/>
  <line x1="68" y1="91" x2="600" y2="91" stroke="var(--fig-line)" stroke-width="0.9" stroke-dasharray="3 3"/>
  <text x="60" y="212" text-anchor="end" font-size="11" fill="var(--fig-muted)">0</text>
  <text x="60" y="173" text-anchor="end" font-size="11" fill="var(--fig-muted)">300</text>
  <text x="60" y="134" text-anchor="end" font-size="11" fill="var(--fig-muted)">600</text>
  <text x="60" y="95" text-anchor="end" font-size="11" fill="var(--fig-muted)">900</text>
  <text x="60" y="62" text-anchor="end" font-size="11" fill="var(--fig-muted)">1100</text>

  <text x="122" y="226" text-anchor="middle" font-size="11" fill="var(--fig-muted)">5 ms</text>
  <text x="242" y="226" text-anchor="middle" font-size="11" fill="var(--fig-muted)">10 ms</text>
  <text x="362" y="226" text-anchor="middle" font-size="11" fill="var(--fig-muted)">15 ms</text>
  <text x="482" y="226" text-anchor="middle" font-size="11" fill="var(--fig-muted)">20 ms</text>
  <text x="580" y="226" text-anchor="middle" font-size="11" fill="var(--fig-muted)">25 ms</text>

  <line x1="362" y1="54" x2="362" y2="208" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="5 3"/>
  <text x="368" y="68" font-size="11" font-weight="600" fill="var(--fig-warn)">典型 SLA 红线 (15 ms)</text>

  <line x1="470" y1="54" x2="470" y2="208" stroke="var(--fig-bad)" stroke-width="1.3" stroke-dasharray="3 3"/>
  <text x="476" y="84" font-size="11" fill="var(--fig-bad)">满 HBM 边界 (~19.5 ms)</text>

  <!-- 2k context curve: B=1 (5.36ms, 12) -> B=120 (8.3ms, 900) -> B=240 (16.6ms, 905) -> OOM around B=550 -->
  <path d="M 131 206 C 145 190 170 120 202 91 C 248 87 380 86 588 86" fill="none" stroke="var(--fig-good)" stroke-width="2.5"/>
  <circle cx="202" cy="91" r="4.5" fill="var(--fig-good)"/>
  <text x="208" y="82" font-size="11" font-weight="600" fill="var(--fig-good)">2k 上下文 (B=120 触顶)</text>

  <!-- 8k context curve: B=1 (5.43ms, 12) -> B=64 (11.7ms, 342) -> B=120 (17.2ms, 435) -> B=139 OOM (20.2ms, 430) -->
  <path d="M 132 206 C 175 186 260 162 415 151 L 486 152" fill="none" stroke="var(--fig-a)" stroke-width="2.5"/>
  <circle cx="486" cy="152" r="4.5" fill="var(--fig-a)"/>
  <text x="494" y="149" font-size="11" font-weight="600" fill="var(--fig-a)">8k (OOM@B=139)</text>

  <!-- 32k context curve: B=1 (5.73ms, 11) -> B=16 (11.7ms, 85) -> B=34 OOM (18.9ms, 112) -->
  <path d="M 139 206 C 210 198 330 194 456 193" fill="none" stroke="var(--fig-b)" stroke-width="2.5"/>
  <circle cx="456" cy="193" r="4.5" fill="var(--fig-b)"/>
  <text x="464" y="191" font-size="11" font-weight="600" fill="var(--fig-b)">32k (OOM@B=34)</text>

  <text x="334" y="242" text-anchor="middle" font-size="11" fill="var(--fig-muted)">每条曲线向左 = 延迟优先（小 Batch），向右 = 吞吐优先（大 Batch，止于 HBM 上限）</text>
</svg>`,
        caption: "清晰可见 2k 上下文早早冲上 ~900 tok/s/chip 平台，而 8k 与 32k 被 KV 带宽压低且提前撞上 256 GB HBM 截断点。"
      },
      readTip: "左侧原文的折叠代码块（The code for this is quite simple）非常值得一读——短短 40 行 NumPy 就搭出了一个完整的工业级 Roofline 模拟器，你完全可以改 5 行参数拿去评估任何模型（Qwen / DeepSeek / Gemma）。",
      pitfall: "注意原文代码第 350 行写的是 2 * param_size * batch_sizes——它碰巧在 bytes_per_param = 1（int8）时等于 2 * param_count * batch_sizes！如果你把脚本改去算 bf16 或 int4，一定要改成 param_count 而不是 param_size，否则算力会差 2 倍！"
    },
    {
      anchor: "Worked Problems",
      title: "整场球收官：从 405B 的 15 ms 红线到亲手实现 LLaMA 推理引擎",
      badge: "实战演练 · 405B 算账与 5 步动手路线",
      md: String.raw`最后 4 道题把整章知识从 70B 推广到 8B / 405B，并给出了最扎实的落地路径：

- **Q1（LLaMA 3-405B 单 token 前向 FLOPs）**：约 $2 \times 405\text{B} = \mathbf{8.1\times 10^{11}\text{ FLOPs/token}}$；在 $N$ 颗 TPU v5e 上算力下界为 $\frac{8.1\times 10^{11} B}{N \cdot 1.97\times 10^{14}}$，带宽下界为 $\frac{S_\text{param} + B \cdot S_\text{KV}}{N \cdot 8.2\times 10^{11}}$。
- **Q2（LLaMA 3-8B @ BS=240, INT8）**：权重仅 **8 GB**，KV 头 $K=8, L=32, H=128 \implies$ 每 token 仅 $2\times 8\times 128\times 32 = \mathbf{65.5\text{ kB}}$；8k 上下文 × 240 条请求占 KV 约 **126 GB**，加上 8 GB 权重与工作激活 $\approx 134\text{ GB}$，至少需要 **16 颗 TPU v5e（256 GB）**——再次印证“小模型在大 Batch 下几乎全是 KV Cache”。
- **Q3（405B 死守 15 ms/token 红线）**：INT8 权重高达 **405 GB**，哪怕只算搬权重、完全不计 KV，要在 15 ms 内搬完也至少需要：
  $$N \ge \frac{405\text{ GB}}{0.015\text{ s} \times 820\text{ GB/s}} \approx 32.9 \implies \text{至少上 }\mathbf{64\text{ 芯（8×8）}}$$
  在 64 芯上光搬权重就花 **7.7 ms**，剩下的 7.3 ms 决定你能塞多少条 KV（也受 2D 切分或 ICI 通信约束）。
- **Q4（从零写一个 LLaMA 3-8B 推理引擎的 5 级通关图）**：
  1. 下载权重并用 <code>TreeScope</code> 点清参数账；
  2. 先写出能吐出连贯文本的朴素循环（攻克 RoPE 与因果 Mask）；
  3. 加上 KV Cache 体验数量级提速；
  4. 拆出独立 Prefill 与 Batched Decode 切片；
  5. 用 **Pallas** 不看参考手写一版 FlashAttention！`,
      readTip: "如果手头有单卡 GPU 或 Colab/Kaggle TPU，强烈建议照着 Q4 的 5 步走完至少前 3 步——亲手调试一次 RoPE 位置偏移和 KV Cache 写入索引，胜过空读十篇论文。",
      pitfall: "做 Q3 估算 405B 的 64 芯拓扑时，别忘了回到第 7 章 Q7：超过 ~26–32 芯后传统 1D Megatron TP 会撞上 ICI 墙，需要结合 2D Weight-Stationary 切分和 KV 二维切分才能逼近理论下界。"
    }
  ],
  checks: [
    {
      q: "为什么在 TPU v5e 上，LLaMA 3-70B 无论是 bf16（4×4）、int8（4×2）还是 int4（2×2），装满 8k KV Cache 后单步解码延迟几乎都是 19 ms？",
      a: String.raw`因为当 Batch Size 拉满整颗 TPU v5e 的 16 GB HBM 时，每一步解码都需要把单卡上的全部 16 GB（权重分片 + KV 分片）从 HBM 读进计算单元一次。只要仍处于带宽受限区，耗时就是常数 $\frac{16\text{ GB}}{820\text{ GB/s}} \approx 19.5\text{ ms}$，与量化精度和总芯片数无关。`
    },
    {
      q: "老板要求压缩成本，提议把 LLaMA 3-70B INT8 塞进刚好装得下的 4×2（8 芯）而不是 4×4（16 芯）。你如何用数字说服他 4×4 反而更省钱？",
      a: String.raw`在 4×2（128 GB）上，70 GB 权重占掉一半多空间，只剩 58 GB 装约 43 条 8k KV，单芯吞吐约 0.55 QPS/芯；升级到 4×4（256 GB）后，新增的 128 GB 全给 KV Cache，可装批大小飙升超 3 倍（约 140 条），单芯片 QPS 反而暴涨到 **0.90 QPS/芯**（成本降近 40%）——同时还没撞上 ICI 通信上界！`
    },
    {
      q: "在一个 RAG 系统里，平均输入 prompt 长 8192 token，平均回答仅 512 token。为什么 P/D 分离部署时 Prefill 切片要比 Decode 切片多配好几倍？",
      a: String.raw`按稳态流量守恒 $\frac{P_\text{srv}}{T_\text{prefill}} = \frac{B \cdot G_\text{srv}}{T_\text{step} \cdot G}$：8192 长度的 Prefill 单次耗时约 $0.91\text{ s}$，而 1 台 Decode 服务器可以同时并发 $B\approx 32$ 条请求、每条只需 $512 \times 19\text{ ms} \approx 9.7\text{ s}$，每秒能消化 $32/9.7 \approx 3.3$ 条请求，因此需要约 **3 倍** 的 Prefill 服务器才能喂饱 1 台 Decode 服务器。`
    }
  ]
});
