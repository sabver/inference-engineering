/* 伴读解说：How to Scale Your Model — Part 6: Training LLaMA 3 on TPUs
   诊断：Diátaxis 动手教程 (Tutorial) · 主心智模型：Build-to-Understand（拿真实 LLaMA 3 规格从零搭出万卡训练拓扑） */
window.IEGuide.register("books/web-books/scaling-book/applied-training.md", {
  title: "手把手算通 LLaMA 3 训练方案：8B / 70B / 405B 显存、算力与 TPU 拓扑实战",
  enTitle: "Training LLaMA 3 on TPUs",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 12,
  diataxis: "tutorial",
  diataxisLabel: "Diátaxis · 动手教程 (Tutorial)",
  diataxisShort: "动手教程",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "Diátaxis · 实战算账演练",
  modelWhy: "这一章不讲任何新定理，而是把第 4、5 章全部公式直接拍在真实的 LLaMA 3 家族 config.json 上；跟着 Build-to-Understand 一步步从配置单算出参数量、显存账、Pod 切分并演进否决不合法方案，才算真正把公式练进肌肉记忆。",
  tldr: String.raw`从 LLaMA 3-70B 的 7 个超参出发：算得 $70.4\text{B}$ 参数（MLP 占 $56.3\text{B}$）、$15\text{T}$ Tokens 共 $6.3\times 10^{24}$ FLOPs、整座 8,960 芯 TPU v5p Pod 在 40% MFU 下需 **44 天**；总显存 $11.2\text{ TB}$ 中**激活检查点占 94%**，但摊到整 Pod 每卡仅 $1.3\text{ GB}$；把 4M Batch 塞进 8,960 卡必须抛弃纯 FSDP，采用 **DP 1024 × SP 2（= FSDP 2048）× TP 4** 混合并行。`,
  crux: String.raw`给你一份公开的 HuggingFace <code>config.json</code> 和一座 8,960 芯片 TPU v5p Pod，不跑一行训练代码，怎么在 10 分钟内用纸笔精准算出：最低需要多少张卡才不 OOM？要训多少天？FSDP、序列并行和 TP 各自该切几路才不被通信卡死？`,
  related: [
    { href: "ch/12-parallelism.html", label: "第 12 章 · 并行策略与通信开销" },
    { href: "ch/03-memory.html", label: "第 03 章 · 显存占用拆解" },
    { href: "ch/02-roofline.html", label: "第 02 章 · Roofline 屋顶线" },
    { href: "ch/B-formulas.html", label: "附录 B · 公式速查" }
  ],
  glossary: [
    { en: "config.json Mapping", zh: "配置单映射", hint: "num_hidden_layers→L, hidden_size→D, intermediate_size→F, num_key_value_heads→K" },
    { en: "MFU (Model FLOPs Util)", zh: "模型算力利用率", hint: "实测有效 6ND 吞吐占芯片理论峰值算力的比例，预训练常按 40%~50% 估算" },
    { en: "YottaFLOP (10^24)", zh: "尧它浮点运算", hint: "LLaMA 3-70B 训 15T Tokens 需 6.3 YottaFLOPs，405B 需 36.5 YottaFLOPs" },
    { en: "Sequence Batch Size", zh: "序列批大小", hint: "总 Token 批大小 ÷ 序列长度（如 4M ÷ 4K = 1024 条序列），决定纯样本 DP 上限" },
    { en: "Context / Seq Parallel (SP)", zh: "上下文/序列并行", hint: "把单条长序列也切到多卡，让 FSDP 路数可以突破样本序列数 1024 的限制" },
    { en: "Activation Checkpoints", zh: "激活检查点显存", hint: "即便每层只存 2 份激活，70B 在 4M Batch 下也要 10.5 TB，远超 700 GB 权重+Adam" }
  ],
  heroViz: {
    type: "sliders",
    title: "LLaMA 3 训练规模与 TPU v5p 拓扑实战计算器（8B / 70B / 405B）",
    sub: "切换模型尺寸、TPU v5p Pod 规模、全局 Batch 与训练精度，实时算清显存、最优 FSDP×TP 切法、通信余量与 15T Tokens 总天数。",
    controls: [
      {
        id: "model",
        label: "LLaMA 3 规格",
        value: "70b",
        options: [
          { value: "8b", label: "LLaMA 3-8B (L=32, D=4096, F=14336, N=32, K=8)" },
          { value: "70b", label: "LLaMA 3-70B (L=80, D=8192, F=28672, N=64, K=8)" },
          { value: "405b", label: "LLaMA 3-405B (L=126, D=16384, F=53248, N=128, K=8)" }
        ]
      },
      {
        id: "pods",
        label: "TPU v5p 集群规模",
        value: 1,
        options: [
          { value: 0.125, label: "1/8 Pod (1,120 芯片)" },
          { value: 0.5, label: "1/2 Pod (4,480 芯片)" },
          { value: 1, label: "1 Pod (8,960 芯片 · 16×20×28)" },
          { value: 4, label: "4 Pods (35,840 芯片 · 跨 DCN)" },
          { value: 8, label: "8 Pods (71,680 芯片 · 跨 DCN)" }
        ]
      },
      { id: "batchM", label: "全局 Batch", min: 1, max: 16, step: 1, value: 4, format: function (v) { return v + "M tok"; } },
      {
        id: "prec",
        label: "训练精度方案",
        value: "bf16",
        options: [
          { value: "bf16", label: "bf16 权重+通信 + fp32 Adam (459 TF/s)" },
          { value: "fp8", label: "fp8 权重+通信 + fp32 Adam (918 TF/s)" }
        ]
      }
    ],
    compute: function (v) {
      var specs = {
        "8b": { name: "LLaMA 3-8B", L: 32, D: 4096, F: 14336, N: 32, K: 8, H: 128, V: 128256 },
        "70b": { name: "LLaMA 3-70B", L: 80, D: 8192, F: 28672, N: 64, K: 8, H: 128, V: 128256 },
        "405b": { name: "LLaMA 3-405B", L: 126, D: 16384, F: 53248, N: 128, K: 8, H: 128, V: 128256 }
      };
      var m = specs[v.model] || specs["70b"];
      var pods = Number(v.pods) || 1;
      var chips = Math.round(pods * 8960);
      var numPods = pods >= 1 ? Math.round(pods) : 1;
      var podChips = Math.round(chips / numPods);
      var B = v.batchM * 1024 * 1024;
      var Bpod = B / numPods;
      var bPerChip = B / chips;
      var isFp8 = v.prec === "fp8";
      var C = isFp8 ? 9.18e14 : 4.59e14;
      /* Note from Part 5: alpha_eff = C / (W_ici * (2/bytes_comm)) = 2550 for both bf16 and fp8 when comms match compute precision */
      var alpha = 2550;
      var bytesParam = isFp8 ? 1 : 2;
      var bytesStatic = bytesParam + 8; /* +8B fp32 Adam */

      var pFFW = 3 * m.L * m.D * m.F;
      var pAttn = m.L * (2 * m.D * m.N * m.H + 2 * m.D * m.K * m.H);
      var pVocab = 2 * m.V * m.D;
      var params = pFFW + pAttn + pVocab;

      /* Memory (GB = 1e9 for easy comparison with 96GB HBM) */
      var memStaticGlobalGB = (params * bytesStatic) / 1e9;
      /* 2 activation checkpoints per layer in bf16 (2 bytes) */
      var memActGlobalGB = (2 * 2 * m.L * B * m.D) / 1e9;
      /* Inside each Pod, params+Adam are sharded across podChips; across Pods replicated by numPods */
      var memStaticChipGB = memStaticGlobalGB / podChips;
      var memActChipGB = memActGlobalGB / chips;
      var memTotalChipGB = memStaticChipGB + memActChipGB;

      /* Roofline thresholds */
      var fsdpMinB = alpha / 3; /* 850 on 3 axes */
      var mixMinB = (alpha * alpha) / (2 * m.F);
      var dcnMinPodB = isFp8 ? 146880 / 2 : 73440; /* fp8 comms halve DCN bytes -> cancels 2x C -> 73,440 */
      var dcnRatio = numPods > 1 ? Bpod / dcnMinPodB : 99;

      /* Recommended sharding inside each Pod */
      var tp = 1;
      var fsdp = podChips;
      var stratName = "";
      var iciRatio = 1;
      if (bPerChip >= fsdpMinB) {
        tp = 1;
        fsdp = podChips;
        iciRatio = bPerChip / fsdpMinB;
        stratName = (numPods > 1 ? "跨Pod DP=" + numPods + " × " : "") + "Pod内纯 FSDP=" + fsdp;
      } else {
        var xOpt = Math.sqrt((2 * Bpod * podChips) / m.F);
        var yOpt = podChips / xOpt;
        var candTP = [1, 2, 4, 8, 16];
        var bestY = 4;
        var bestDist = 1e9;
        for (var i = 0; i < candTP.length; i++) {
          var cy = candTP[i];
          if (podChips % cy === 0) {
            var d = Math.abs(Math.log(cy / Math.max(1, yOpt)));
            if (d < bestDist) { bestDist = d; bestY = cy; }
          }
        }
        tp = bestY;
        fsdp = Math.round(podChips / tp);
        /* Actual comms ratio for chosen (fsdp, tp) with M_X=2, M_Y=1 */
        var fsdpCommsRatio = (bPerChip * tp * 2) / alpha; /* T_math / T_fsdp = (B*tp*2)/(podChips*alpha) = bPerChip*tp*2/alpha */
        var tpCommsRatio = m.F / (tp * alpha);            /* T_math / T_tp = F / (tp*alpha) */
        iciRatio = Math.min(fsdpCommsRatio, tpCommsRatio);
        stratName = (numPods > 1 ? "DP=" + numPods + " × " : "") + "FSDP=" + fsdp + " × TP=" + tp;
      }

      /* Compute step time & 15T days (at 40% MFU; penalize if comms-bound) */
      var stepFlops = 6 * params * B;
      var mfu = 0.4;
      var effRatio = Math.min(1, iciRatio, dcnRatio);
      var stepTimeSec = stepFlops / (chips * C * mfu * Math.max(0.15, effRatio));
      var total15TFlops = 6 * params * 15e12;
      var totalDays = total15TFlops / (chips * C * mfu * Math.max(0.15, effRatio) * 86400);

      function fmtMem(gb) {
        if (gb >= 1000) return (gb / 1000).toFixed(2) + " TB";
        if (gb >= 10) return gb.toFixed(1) + " GB";
        return gb.toFixed(2) + " GB";
      }

      /* Dynamic Roofline Ruler SVG (log scale from 20 to 4000 tokens/chip) */
      var xL = 36, xR = 604;
      function sx(val) {
        var lo = Math.log(20), hi = Math.log(4000);
        var cl = Math.max(20, Math.min(4000, val));
        return xL + ((Math.log(cl) - lo) / (hi - lo)) * (xR - xL);
      }
      var xMix = sx(mixMinB);
      var xFsdp = sx(fsdpMinB);
      var xCur = sx(bPerChip);
      var curTone = bPerChip < mixMinB ? "var(--fig-bad)" : bPerChip < fsdpMinB ? "var(--fig-a)" : "var(--fig-good)";

      var svg = '<svg viewBox="0 0 640 132" role="img" aria-label="单卡批大小屋顶线标尺：对比当前每芯片 Token 数与混合并行下界及纯 FSDP 下界">' +
        '<rect x="16" y="10" width="608" height="112" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>' +
        '<text x="32" y="30" font-size="11" font-weight="600" fill="var(--fig-ink)">单卡批大小屋顶标尺（对数轴 · Tokens / 芯片）</text>' +
        '<text x="608" y="30" font-size="11" fill="var(--fig-muted)" text-anchor="end">' + m.name + ' · ' + (params / 1e9).toFixed(1) + 'B 参数</text>' +
        /* Three colored zones */
        '<rect x="' + xL + '" y="48" width="' + (xMix - xL).toFixed(1) + '" height="24" rx="3" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1"/>' +
        '<rect x="' + xMix.toFixed(1) + '" y="48" width="' + (xFsdp - xMix).toFixed(1) + '" height="24" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1"/>' +
        '<rect x="' + xFsdp.toFixed(1) + '" y="48" width="' + (xR - xFsdp).toFixed(1) + '" height="24" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1"/>' +
        '<text x="' + ((xL + xMix) / 2).toFixed(1) + '" y="64" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">通信死区</text>' +
        '<text x="' + ((xMix + xFsdp) / 2).toFixed(1) + '" y="64" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">FSDP+TP 区</text>' +
        '<text x="' + ((xFsdp + xR) / 2).toFixed(1) + '" y="64" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">纯 FSDP 舒适区</text>' +
        /* Threshold ticks */
        '<text x="' + xMix.toFixed(1) + '" y="90" font-size="11" fill="var(--fig-bad)" text-anchor="middle">混合下界 ' + Math.round(mixMinB) + '</text>' +
        '<text x="' + xFsdp.toFixed(1) + '" y="90" font-size="11" fill="var(--fig-good)" text-anchor="middle">纯FSDP 850</text>' +
        /* Current marker */
        '<line x1="' + xCur.toFixed(1) + '" y1="40" x2="' + xCur.toFixed(1) + '" y2="104" stroke="' + curTone + '" stroke-width="2.4"/>' +
        '<circle cx="' + xCur.toFixed(1) + '" cy="60" r="5" fill="' + curTone + '"/>' +
        '<text x="' + Math.min(556, Math.max(84, xCur)).toFixed(1) + '" y="114" font-size="11" font-weight="600" fill="' + curTone + '" text-anchor="middle">当前 B/N = ' + Math.round(bPerChip) + ' tok/卡</text>' +
        '</svg>';

      var verdict;
      if (memTotalChipGB > 96) {
        verdict = "**显存告警（OOM）！** 单卡需 **" + fmtMem(memTotalChipGB) + "**（超过 TPU v5p 96 GB），请增加芯片数或启用更激进的每层 1 次重计算 / 微批累加。";
      } else if (iciRatio < 1 || dcnRatio < 1) {
        verdict = "**通信受限（Comms-Bound）**：当前单卡仅分到 **" + Math.round(bPerChip) + " tokens**，低于 " + m.name + " 的 FSDP+TP 最低门槛 **" + Math.round(mixMinB) + " tokens/卡**（或离散化后单轴余量不足），有效 MFU 被拖低至 **" + (mfu * effRatio * 100).toFixed(1) + "%**；建议调大全局 Batch 或减少芯片数。";
      } else {
        verdict = "**算力受限（理想强扩展）**：推荐 **" + stratName + "**，单卡 HBM 仅用 **" + fmtMem(memTotalChipGB) + " / 96 GB**（激活检查点占全局显存的 **" + ((memActGlobalGB / (memStaticGlobalGB + memActGlobalGB)) * 100).toFixed(0) + "%**），按 40% MFU 跑完 15T Tokens 约需 **" + totalDays.toFixed(1) + " 天**！";
      }

      return {
        svg: svg,
        metrics: [
          { label: "权重+Adam (全局/单卡)", value: fmtMem(memStaticGlobalGB) + " / " + fmtMem(memStaticChipGB), tone: "accent" },
          { label: "激活 2ckpt (全局/单卡)", value: fmtMem(memActGlobalGB) + " / " + fmtMem(memActChipGB), tone: memTotalChipGB > 96 ? "bad" : "good" },
          { label: "推荐切分拓扑", value: stratName, tone: effRatio >= 1 ? "good" : "warn" },
          { label: "单步耗时 / 15T 天数", value: (stepTimeSec * 1000).toFixed(0) + " ms / " + totalDays.toFixed(1) + " 天", tone: effRatio >= 1 ? "good" : "bad" }
        ],
        bars: [
          { label: "单卡 HBM 占用", pct: Math.min(100, (memTotalChipGB / 96) * 100), text: fmtMem(memTotalChipGB) + " / 96 GB", tone: memTotalChipGB > 96 ? "bad" : "good" },
          { label: "ICI 算力/通信余量", pct: Math.min(100, iciRatio * 50), text: iciRatio.toFixed(2) + "× " + (iciRatio >= 1 ? "(算力受限)" : "(通信受限!)"), tone: iciRatio >= 1 ? "good" : "bad" },
          { label: "DCN 跨Pod 余量", pct: numPods > 1 ? Math.min(100, (dcnRatio / 10) * 100) : 100, text: numPods > 1 ? dcnRatio.toFixed(1) + "× (" + (Bpod / 1e6).toFixed(2) + "M/Pod)" : "单 Pod 无需 DCN", tone: dcnRatio >= 1 ? "good" : "bad" }
        ],
        verdict: verdict
      };
    },
    caption: "注：405B 规格按 Meta 官方 config.json（L=126, D=16384, F=53248, N=128, K=8）；fp8 方案默认权重与集合通信均量化为 fp8（算力翻倍与通信字节减半相互抵消，故 α 仍为 2550）。"
  },
  sections: [
    {
      anchor: "What does LLaMA 3 look like?",
      title: "读懂一份真实 config.json：从 7 个超参一眼看透架构取舍",
      badge: "① 拆解模型配置单",
      md: String.raw`拿到任何开源大模型的第一件事，不是跑代码，而是把 HuggingFace 里的 <code>config.json</code> 抄成 7 行标准符号表。对比 LLaMA 3 全家桶三大主力规格：

| 符号 | 含义 | LLaMA 3-8B | LLaMA 3-70B（原文主例） | LLaMA 3-405B（习题 2） |
| :--- | :--- | :--- | :--- | :--- |
| $L$ | 层数 <code>num_hidden_layers</code> | 32 | **80** | 126 |
| $D$ | 隐藏维 <code>hidden_size</code> | 4,096 | **8,192** | 16,384 |
| $F$ | MLP 维 <code>intermediate_size</code> | 14,336 ($3.5D$) | **28,672 ($3.5D$)** | 53,248 ($3.25D$) |
| $N$ | Q 头数 <code>num_attention_heads</code> | 32 | **64** | 128 |
| $K$ | KV 头数 <code>num_key_value_heads</code> | 8 | **8** | 8 |
| $H$ | 单头维 $D/N$ | 128 | **128** | 128 |
| $V$ | 词表 <code>vocab_size</code> | 128,256 | **128,256** | 128,256 |

**三个立即可见的工程设计指纹**：
1. **激进的 GQA 压缩**：从 8B 到 405B，KV 头数 $K$ 全部锁死在 **8**！这意味着 70B 是 $8:1$ 分组，405B 更是惊人的 $16:1$ 分组——不仅把推理 KV Cache 压低 8~16 倍，也把 TP 的 KV 切分天然对齐到 8 路。
2. **SwiGLU 的 $3.5D$ 比例**：用 3 块矩阵的 SwiGLU 时取 $F=3.5D$，单层 MLP 参数 $3 \times 3.5 D^2 = 10.5 D^2$，略大于传统 2 矩阵 $8D^2$ 的比例。
3. **超大词表 $V = 128,256$**：在 8B 小模型里输入+输出词表（不共享权重，$2VD \approx 1.05\text{B}$）吃掉高达 **13%** 的参数，但在 70B 里仅占 3%，到 405B 只剩 1%。`,
      readTip: "左侧原文附了一张 config.json 字段对照箭头图——照着这份映射表，你以后看到 Qwen / DeepSeek / Gemma 任意新模型的 config.json 都能 30 秒建出算账表。",
      pitfall: "很多模型（如小尺寸 Gemma）开启了 tie_word_embeddings=true（输入 Embedding 与输出 LM Head 共享权重，词表参数只算 1·VD）；LLaMA 3 是 false，必须算 2·VD！"
    },
    {
      anchor: "Counting parameters and FLOPs",
      title: "三连手算 70.4B、6.3 YottaFLOPs 与 11.2 TB 显存：为何万卡集群从不缺显存？",
      badge: "② 算力与显存账本",
      md: String.raw`遮住左侧折叠答案，用第 4 章公式从零算一遍 LLaMA 3-70B，你会体验到“所有数字精准咬合”的爽感：

#### 1. 参数量（精准还原 70.4B）
- **MLP（SwiGLU 3 矩阵）**：$80 \times 3 \times 8192 \times 28672 = \mathbf{56.3\text{B}}$（独占 **80%**！）
- **Attention（GQA $N=64, K=8$）**：$80 \times [2 \times 8192 \times (64\times 128) + 2 \times 8192 \times (8\times 128)] = \mathbf{12.0\text{B}}$（占 17%）
- **词表（输入+输出）**：$2 \times 128256 \times 8192 = \mathbf{2.1\text{B}}$（占 3%）
- **合计**：$56.3 + 12.0 + 2.1 = \mathbf{70.4\text{B}}$。

#### 2. 算力与工期（15T Tokens 预训练）
- **单 Token 算力**：$6 \times 70\times 10^9 = 4.2\times 10^{11}\text{ FLOPs/token}$（单张 TPU v5p 满算约 1 ms 算 1 个 Token）。
- **总计算量**：$4.2\times 10^{11} \times 15\times 10^{12} = \mathbf{6.3\times 10^{24}\text{ FLOPs}}$（单卡要跑 **435 年**！）。
- **1 座 TPU v5p Pod（8,960 卡）@ 40% MFU**：
  $$T = \frac{6.3\times 10^{24}}{8960 \times 4.59\times 10^{14} \times 0.4} \approx 3.83\times 10^6\text{ s} \approx \mathbf{44\text{ 天}}$$

#### 3. 显存真相：为何 117 张卡就能装下，却要买 8,960 张卡？
按 $B=4\text{M}$ Tokens、bf16 参数 + fp32 Adam、极省的**每层仅 2 个激活检查点**（层入口 + Attention 后）算总显存：
- 权重 $140\text{ GB}$ + Adam $560\text{ GB}$ = **$700\text{ GB}$**（仅占 6.2%！）
- 激活检查点：$2\text{ B} \times 2\text{ ckpt} \times 80\text{ 层} \times 4\times 10^6 \times 8192 \approx \mathbf{10.5\text{ TB}}$（高达 **93.8%**！）
- **总计 $11.2\text{ TB}$**：理论上只需 $11.2\text{ TB} / 96\text{ GB} = \mathbf{117}$ 张 TPU v5p 就能塞下（但要训 **9.2 年**！）；一旦扩到 8,960 卡加速算力，**每张卡只占 1.3 GB** —— 哪怕把检查点放宽到每层 12 份（少做重计算，拿回 $8ND \to 6ND$ 算力），单卡也不过 **8 GB / 96 GB**！`,
      viz: {
        type: "svg",
        title: "LLaMA 3-70B 训练显存拆解与 TPU v5p Pod（16×20×28 = 8,960 芯）映射图",
        sub: "左半看清 11.2 TB 全局显存里“谁才是真正的显存巨兽”；右半看清整座 3D Pod 如何映射成 DP×SP×TP 混合并行。",
        svg: `<svg viewBox="0 0 640 276" role="img" aria-label="左图展示 LLaMA 3-70B 训练 11.2 TB 显存中激活检查点占 93.8%，参数与优化器仅占 6.2%；右图展示 TPU v5p 8960 芯片 Pod 映射为 DP 1024 乘 SP 2 乘 TP 4">
  <!-- Left Panel: Memory breakdown -->
  <rect x="16" y="14" width="296" height="248" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="30" y="36" font-size="12" font-weight="600" fill="var(--fig-ink)">1. 全局训练显存拆解（总计 11.2 TB）</text>
  <text x="30" y="53" font-size="11" fill="var(--fig-muted)">Batch=4M · bf16权重 · fp32 Adam · 2 ckpt/层</text>
  <!-- Stacked horizontal bar -->
  <rect x="30" y="66" width="12" height="32" rx="2" fill="var(--fig-a)"/>
  <rect x="43" y="66" width="22" height="32" fill="var(--fig-c)"/>
  <rect x="66" y="66" width="232" height="32" rx="3" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="182" y="86" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">激活检查点 10.5 TB (93.8%)</text>
  <!-- Legend rows -->
  <rect x="30" y="114" width="10" height="10" rx="2" fill="var(--fig-a)"/>
  <text x="46" y="123" font-size="11" fill="var(--fig-ink)">权重 bf16：140 GB（1.2%）</text>
  <rect x="30" y="134" width="10" height="10" rx="2" fill="var(--fig-c)"/>
  <text x="46" y="143" font-size="11" fill="var(--fig-ink)">Adam 状态 fp32：560 GB（5.0%）</text>
  <rect x="30" y="154" width="10" height="10" rx="2" fill="var(--fig-warn)"/>
  <text x="46" y="163" font-size="11" fill="var(--fig-ink)">激活检查点 (2/层)：10.5 TB（93.8%）</text>
  <!-- Per-chip comparison -->
  <rect x="30" y="180" width="268" height="68" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="42" y="199" font-size="11" font-weight="600" fill="var(--fig-good)">反直觉真相：大集群买的是 FLOPs 而非 HBM</text>
  <text x="42" y="218" font-size="11" fill="var(--fig-ink)">• 仅装下显存：117 张卡（但需训 9.2 年）</text>
  <text x="42" y="236" font-size="11" fill="var(--fig-ink)">• 1 座 Pod (8960 卡)：单卡仅 1.3 GB / 96 GB！</text>

  <!-- Right Panel: TPU v5p Pod mapping -->
  <rect x="328" y="14" width="296" height="248" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="342" y="36" font-size="12" font-weight="600" fill="var(--fig-ink)">2. TPU v5p 1 Pod (8,960 芯) 拓扑映射</text>
  <text x="342" y="53" font-size="11" fill="var(--fig-muted)">物理 3D 环面 16×20×28 · 4M Batch (1024×4K)</text>
  <!-- 3D mapping boxes -->
  <rect x="342" y="68" width="268" height="52" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="354" y="88" font-size="11" font-weight="600" fill="var(--fig-a)">X 轴 (M_X = 2 物理轴) → FSDP ≈ 2048 路</text>
  <text x="354" y="106" font-size="11" fill="var(--fig-ink)">= 样本数据并行 DP(1024) × 序列并行 SP(2)</text>

  <rect x="342" y="130" width="268" height="44" rx="6" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <text x="354" y="149" font-size="11" font-weight="600" fill="var(--fig-c)">Y 轴 (M_Y = 1 物理轴) → TP = 4 路</text>
  <text x="354" y="165" font-size="11" fill="var(--fig-ink)">沿 F=28,672 切权重，沿 D=8,192 切激活</text>

  <!-- Verification footer -->
  <rect x="342" y="184" width="268" height="64" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="354" y="203" font-size="11" font-weight="600" fill="var(--fig-good)">通信掩盖验收：468 &gt; 113（余量 4.1×）</text>
  <text x="354" y="221" font-size="11" fill="var(--fig-ink)">• 理论最优 X_opt = √(2·4.19M·8960/28672) = 1618</text>
  <text x="354" y="238" font-size="11" fill="var(--fig-ink)">• 40% MFU 单步极速推进，15T Tokens 仅 44 天</text>
</svg>`,
        caption: "这张图把前两章最核心的反直觉发现合二为一：在大规模预训练里，激活检查点才是显存大头（而非参数），但只要买够算力，单卡 HBM 又宽裕到可以大幅减少重计算！"
      },
      readTip: "左侧原文把「每卡只用 1.3 GB 意味着可以放宽到 12 次检查点（单卡仍仅 8 GB）」点得非常妙——记住：每层只存 2 个检查点会逼你多算约 33% 的重计算 FLOPs（8ND 而非 6ND），既然万卡显存多得用不完，就该多存检查点把 8ND 省回 6ND！",
      pitfall: "别把总显存 11.2 TB 除以单卡 96 GB 得到的 117 卡当成真实可用最小值——这还没算通信缓存、框架运行时开销以及 XLA 临时 buffer，工程上通常要按 75%~80% 可用 HBM 打折（约需 150 卡起步）。"
    },
    {
      anchor: "How to shard LLaMA 3-70B for training",
      title: "三轮切分方案演进：纯样本 DP 撞墙 → FSDP+SP 撞通信墙 → 2048×4 完美过关",
      badge: "③ 方案逐轮排雷",
      md: String.raw`现在把 **LLaMA 3-70B**（$B = 4\text{M}$ Tokens = $1,024$ 条长度 $4,096$ 的序列）往整座 **8,960 芯片 TPU v5p Pod** 上装。跟着原文经历三轮“试错—否决—升级”：

#### 第 1 轮试探：只做纯样本 FSDP（不切序列）
- **结果：直接否决！** 因为全局一共只有 **$1,024$ 条独立序列**，你不切序列维最多只能并行到 1,024 张芯片，剩下 7,936 张芯片根本分不到样本。

#### 第 2 轮升级：允许 FSDP 同时切样本维 + 序列维（FSDP + Context/Sequence Parallel）
- **结果：仍被否决（撞上 ICI 通信墙）！** 8,960 路全切分后，每张芯片只分到：
  $$\frac{B}{N} = \frac{4 \times 1024 \times 1024}{8960} = \mathbf{468\text{ tokens / 芯片}}$$
  即便把 3D Pod 的全部 $M_X = 3$ 根轴都压给 FSDP，单卡算力受限门槛依然是 $2550 / 3 = \mathbf{850}$ Tokens/卡。$468 < 850$，芯片将近一半时间卡在等权重 AllGather 上！

#### 第 3 轮定案：混合 FSDP + 张量并行（TP）
1. **先查生死门槛**：混合并行最低单卡批大小只需：
   $$\frac{2550^2}{2F} = \frac{2550^2}{2 \times 28672} = \mathbf{113\text{ tokens / 芯片}}$$
   当前 $468 \gg 113$，稳稳落进算力受限区！
2. **再算最优配比**（$M_X = 2,\; M_Y = 1$）：
   $$X_{\text{opt}} = \sqrt{\frac{2 B N}{F}} = \sqrt{\frac{2 \times 4.19\times 10^6 \times 8960}{28672}} = \mathbf{1,618}$$
3. **取整落盘**：取最接近的 2 的幂次 → **FSDP ≈ 2,048 路**（拆成 **1,024 路样本 DP × 2 路序列并行 SP**）**× 4 路 TP**（在 8,960 芯片物理网格上对应约 $2240 \times 4$），零瓶颈跑满整座 Pod！`,
      readTip: "这三轮问答完美示范了第 5 章公式的真实用法：先试最简单的纯 DP/FSDP，算出 B/N 不达标后再上 FSDP+TP，并用 X_opt 一键定出切分比例，而不是靠拍脑袋盲试。",
      pitfall: "在 16×20×28 = 8960 的物理网格上，2048×4=8192 并不正好等于 8960——实际部署时要么在 8192 芯片子切片（16×16×32）上跑 2048×4，要么把 FSDP 设为 2240（如 16×20×7）× TP 4（28/7=4），确保逻辑网格精确整除物理硬件轴！"
    },
    {
      anchor: "Worked Problems",
      title: "终极手算演练：4 Pod 狂飙 70B（11 天）与 8 Pod 征服 405B（32 天）",
      badge: "④ 习题完整答案推导",
      md: String.raw`原文末两道开放实战题没有附答案，这里用前两章公式手把手带你算出完整、可工程落地的解答：

#### 习题 1：把 LLaMA 3-70B 扩到 4 座 TPU v5p Pod（35,840 芯片），保持 $B = 4\text{M}$ Tokens
1. **查 DCN 跨 Pod 屋顶**：跨 4 座 Pod 用纯 DP，每 Pod 分到 $B_{\text{pod}} = 4.19\text{M} / 4 \approx \mathbf{1.05\text{M}}$ Tokens $\gg 73,440$（DCN 毫无压力，余量 14×！）。
2. **查 Pod 内 ICI 屋顶**：单卡批大小降至 $4.19\text{M} / 35840 = \mathbf{117}$ Tokens/芯片——对比混合并行门槛 **$113$ Tokens/芯片**，恰好踩在算力受限的悬崖边缘（勉强算力受限，再加 Pod 必撞墙！）。
3. **最优切分**：在每座 8,960 芯片 Pod 内代入 $X_{\text{opt}} = \sqrt{\dfrac{2 \times 1.05\text{M} \times 8960}{28672}} \approx \mathbf{810} \to$ 选 **跨 Pod DP=4 × Pod 内 FSDP=1,024（约 1,120）× TP=8**（恰好利用 $Y=8 < 28672/2550 = 11.2$ 的单轴极限！）。
4. **总训练工期**（40% MFU）：$44\text{ 天} / 4 \approx \mathbf{11\text{ 天}}$！

#### 习题 2：LLaMA 3-405B 全套算账 + 8 座 TPU v5p Pod（71,680 芯片）训练方案
1. **参数量精确拆解**（$L=126, D=16384, F=53248, N=128, K=8, H=128, V=128256$）：
   - MLP：$126 \times 3 \times 16384 \times 53248 = \mathbf{329.8\text{B}}$（占 81.3%）
   - Attention：$126 \times [2 \times 16384^2 + 2 \times 16384 \times 1024] = \mathbf{71.9\text{B}}$（占 17.7%）
   - 词表：$2 \times 128256 \times 16384 = \mathbf{4.2\text{B}}$（占 1.0%）
   - **总参数**：$\mathbf{405.8\text{B}}$（bf16 权重 + fp32 Adam = **$4.06\text{ TB}$**）。
2. **FLOPs 与 8 Pod 总工期（15T Tokens @ 40% MFU）**：
   - 单 Token：$6 \times 405.8\text{B} = \mathbf{2.43\text{ TFLOPs/token}}$；15T Tokens 共 **$3.65 \times 10^{25}$ FLOPs**（36.5 YottaFLOPs）。
   - 8 座 Pod（71,680 卡）在 40% MFU 下耗时：
     $$T = \frac{3.65\times 10^{25}}{71680 \times 4.59\times 10^{14} \times 0.4} \approx 2.77\times 10^6\text{ s} \approx \mathbf{32\text{ 天}}$$
3. **8 Pod 切分与通信判定**（按 LLaMA 3-405B 论文实际主力预训练 Batch **$B = 16\text{M}$ Tokens**）：
   - **跨 Pod DCN**：每 Pod 分得 $2\text{M}$ Tokens $\gg 73,440$（余量 27×，稳稳算力受限）。
   - **Pod 内 ICI**：单卡批大小 $16.8\text{M} / 71680 = \mathbf{234}$ Tokens/芯片；405B 因 $F=53,248$ 极其宽大，混合门槛低至 $2550^2/(2\times 53248) = \mathbf{61}$ Tokens/芯片！$234 \gg 61$，极度宽裕！
   - **最优切分**：每座 Pod 内 $X_{\text{opt}} = \sqrt{\dfrac{2 \times 2.1\text{M} \times 8960}{53248}} \approx \mathbf{840} \to$ **跨 Pod DP=8 × Pod 内 FSDP=1,024（约 1,120）× TP=8**！（注：若沿用 70B 的小 Batch $B=4\text{M}$，单卡仅 58.5 Tokens，会略低于 61 门槛而轻微进入通信受限，此时需调大到 16 路 TP 或扩大 Batch。）`,
      readTip: "做完这两题后，回到顶部的「LLaMA 3 实战计算器」，分别选「70B · 4 Pods · 4M」和「405B · 8 Pods · 16M」一键核对你的手算结果，看看标尺上的指针正好落在哪个位置！",
      pitfall: "LLaMA 3-405B 在 Meta 官方论文中实际是在 16,384 张 H100 GPU 上用 4D 并行（TP=8, CP=1/16, PP=16, DP=128）训了约 54 天（全局 Batch 从 4M 升至 16M）；之所以在 8 座 TPU v5p Pod 上不需要流水线并行，正因为 TPU Pod 单域 8,960 芯全靠 ICI 互联，直接用 FSDP+TP 就消化完了每座 Pod。"
    }
  ],
  checks: [
    {
      q: "为什么 LLaMA 3-70B 在 4M Batch 下明明 117 张 TPU v5p 就能塞下全部 11.2 TB 训练显存，实战却要动用 8,960 张芯片（每卡显存只用不到 2%）？",
      a: String.raw`因为预训练大集群买的是 **FLOPs 时间预算**而不是显存容量：117 张芯片算完 $6.3\times 10^{24}$ FLOPs 需要长达 **9.2 年**，而 8,960 张芯片只需 **44 天**。而且扩到 8,960 张卡后单卡显存宽裕到仅剩 1.3 GB，反过来允许团队把激活检查点从极省的 2 份/层放宽到 12 份/层（单卡仍仅 8 GB），免去重计算额外消耗的 33% 算力（从 $8ND$ 省回 $6ND$）。`
    },
    {
      q: "为什么 LLaMA 3-70B（4M Batch、4K 序列长）在 8,960 张芯片上，即使允许序列并行（SP）也不能只用纯 FSDP？",
      a: String.raw`因为 8,960 路全分片后每张卡分到的批大小只有 $4.19\text{M}/8960 = \mathbf{468}$ Tokens，而 TPU v5p 即使倾尽 3 根硬件轴做 FSDP，算力掩盖通信的最低门槛仍是 $2550/3 = \mathbf{850}$ Tokens/卡。$468 < 850$ 意味着 ICI 搬运权重的时间压过算力时间，必须引入 4 路 TP 把临界门槛拉低到 $2550^2/(2\times 28672) = 113$ Tokens/卡。`
    },
    {
      q: "把 LLaMA 3-70B（固定 4M Batch）扩展到 4 座 Pod（35,840 卡）后，再继续堆到 8 座 Pod 还能线性提速吗？为什么更大的 405B 反而能在 8 座 Pod 上跑得更从容？",
      a: String.raw`70B 在 4 座 Pod 上单卡仅 117 Tokens，已紧贴混合并行下界 $113$，扩到 8 座 Pod 后单卡跌至 58 Tokens $< 113$，会彻底撞上 ICI 通信墙、无法线性提速。而 **405B 的 $F = 53,248$ 接近 70B 的两倍**，把混合并行下界压低到了 $2550^2/(2\times 53248) = \mathbf{61}$ Tokens/卡，再加上 405B 通常采用 $16\text{M}$ 大 Batch（单卡 234 Tokens $\gg 61$），因此在 8 座 Pod 上依然稳稳算力受限！`
    }
  ]
});
