/* 伴读解说：How to Scale Your Model — Part 4: All the Transformer Math You Need to Know
   诊断：Diátaxis 原理解释 (Explanation) · 主心智模型：3Blue1Brown（具体小维数点积 → 几何账本 → 通用公式） */
window.IEGuide.register("books/web-books/scaling-book/transformers.md", {
  title: "Transformer 算账全书：从点积数出 6ND、T > 8D 拐点与 KV 显存",
  enTitle: "All the Transformer Math You Need to Know",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 14,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "费曼手算账本",
  modelWhy: "Transformer 的 FLOPs、参数量与显存公式若靠死记极易漏掉 2 倍或 3 倍系数；用 3Blue1Brown 方法从 1 次向量点积的 2P 运算数起，把整层网络画成带张量维度的管道图，6ND 法则与 T = 8D 拐点就会像算术一样自然浮现。",
  tldr: String.raw`前向矩阵乘消耗 $2NPM$ FLOPs，反向传播再花 $4NPM$，合起来就是训练核心法则 $6 \cdot N_{\text{params}} \cdot N_{\text{tokens}}$；尽管 Attention 复杂度是 $O(T^2)$，但它的点积计算量只有在序列长超过 $T > 8D$（如 $D=8192$ 时超过 $64\text{K}$）后才真正压过线性层（MLP + QKVO）。`,
  crux: String.raw`人人都在说自注意力是 $O(T^2)$ 二次方瓶颈，为什么训练 70B 大模型跑 16K 甚至 32K 上下文时，算力账单里占绝对大头的反而是线性的 MLP？Attention 到底在哪个精确的序列长度 $T$ 才开始喧宾夺主？`,
  related: [
    { href: "ch/02-roofline.html", label: "第 02 章 · Roofline 与算力/带宽墙" },
    { href: "ch/03-memory.html", label: "第 03 章 · 显存账本与 KV Cache" },
    { href: "ch/07-attention.html", label: "第 07 章 · FlashAttention 与 GQA" },
    { href: "ch/F-concepts.html#c-flops-intensity", label: "概念卡 · FLOPs 与算术强度" }
  ],
  glossary: [
    { en: "Contracting vs Batching Dim", zh: "收缩维 vs 批维", hint: "收缩维被乘加消掉，批维透传到输出；算 einsum FLOPs 时两者都只乘一次" },
    { en: "6ND Rule", zh: "6ND 训练法则", hint: "前向 2ND + 权重梯度 2ND + 激活梯度 2ND = 每 Token 约 6×参数量 FLOPs" },
    { en: "Gating Einsum (SwiGLU)", zh: "门控前馈层", hint: "把上投影拆成 W_in1 与 W_in2 逐元素相乘，单层 MLP 参数为 3DF 而非 2DF" },
    { en: "GQA / GMQA (N, K, G)", zh: "分组查询注意力", hint: "N 个 Q 头共享 K 个 KV 头（每组 G=N/K 个 Q 头），KV 显存直降 G 倍" },
    { en: "Remat / Checkpointing", zh: "激活重计算", hint: "不存中间激活以省数十 TB 显存，反向时重算前向（FLOPs 从 6ND 升至 ~8ND）" },
    { en: "KV Cache", zh: "键值缓存", hint: "推理时缓存历史 K/V 投影 [2, S, L, K, H]，避免自回归每步重算历史前缀" },
    { en: "Online Softmax", zh: "在线分块 Softmax", hint: "FlashAttention 维护滚动最大值 M 与分母 L，避免把 O(T²) 矩阵写回 HBM" }
  ],
  heroViz: {
    type: "sliders",
    title: "Transformer 单层算账探针：MLP vs QKVO vs 点积 Attention 交叉拐点",
    sub: "拖动隐藏维 D、序列长 S 与批大小 B（设标准 SwiGLU F=4D、MHA N=K），亲眼看点积 Attention 何时跨过 6D（超 MLP）与 8D（超全线性层）。",
    controls: [
      { id: "D", label: "隐藏维 D", min: 2048, max: 16384, step: 1024, value: 8192, format: function (v) { return String(v); } },
      { id: "S", label: "序列长 S (=T)", min: 1024, max: 131072, step: 1024, value: 16384, format: function (v) { return (v / 1024).toFixed(0) + "K"; } },
      { id: "B", label: "批大小 B（序列数）", min: 1, max: 64, step: 1, value: 8, format: function (v) { return v + " seq"; } },
      {
        id: "mode",
        label: "计算阶段",
        value: "prefill",
        options: [
          { value: "prefill", label: "前向 / 推理 Prefill（1×：MLP 24BSD² vs Attn 4BS²D）" },
          { value: "train", label: "训练 前向+反向（3×：MLP 72BSD² vs Attn 12BS²D）" }
        ]
      }
    ],
    compute: function (v) {
      var D = v.D;
      var S = v.S;
      var B = v.B;
      var mult = v.mode === "train" ? 3 : 1;
      /* SwiGLU F=4D: forward MLP = 3 * 2 * B*S*D*(4D) = 24 B S D^2; QKVO = 4 * 2 * B*S*D^2 = 8 B S D^2; Dot-Attn (full) = 4 B S^2 D */
      var mlp = mult * 24 * B * S * D * D;
      var qkvo = mult * 8 * B * S * D * D;
      var lin = mlp + qkvo;
      var attn = mult * 4 * B * S * S * D;
      var tot = lin + attn;

      function fmtF(x) {
        if (x >= 1e15) return (x / 1e15).toFixed(2) + " PFLOPs";
        if (x >= 1e12) return (x / 1e12).toFixed(2) + " TFLOPs";
        return (x / 1e9).toFixed(1) + " GFLOPs";
      }

      var ratioAll = attn / lin; /* = S / (8D) */
      var ratioMlp = attn / mlp; /* = S / (6D) */
      var cross6D = 6 * D;
      var cross8D = 8 * D;

      /* Build dynamic crossover SVG: x = S from 0 to maxS, y = FLOPs per layer */
      var maxS = Math.max(131072, Math.ceil((10 * D) / 8192) * 8192);
      var maxY = Math.max(mult * 32 * B * maxS * D * D, mult * 4 * B * maxS * maxS * D);
      var x0 = 56, x1 = 604, y0 = 176, y1 = 30;
      var sx = function (sVal) { return x0 + (sVal / maxS) * (x1 - x0); };
      var sy = function (yVal) { return y0 - (yVal / maxY) * (y0 - y1); };

      /* Polyline points for quadratic Attention curve */
      var ptsAttn = [];
      for (var k = 0; k <= 24; k++) {
        var sk = (maxS * k) / 24;
        var yk = mult * 4 * B * sk * sk * D;
        ptsAttn.push(sx(sk).toFixed(1) + "," + sy(yk).toFixed(1));
      }
      var xCur = sx(Math.min(S, maxS));
      var yLinEnd = sy(mult * 32 * B * maxS * D * D);
      var yMlpEnd = sy(mult * 24 * B * maxS * D * D);
      var yCurAttn = sy(attn);
      var yCurLin = sy(lin);
      var xC8 = sx(Math.min(cross8D, maxS));
      var yC8 = sy(mult * 32 * B * Math.min(cross8D, maxS) * D * D);

      var svg = '<svg viewBox="0 0 640 212" role="img" aria-label="单层 Transformer 线性层与点积 Attention FLOPs 随序列长度变化的交叉曲线">' +
        '<rect x="16" y="12" width="608" height="188" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>' +
        '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y0 + '" stroke="var(--fig-line)" stroke-width="1.2"/>' +
        '<line x1="' + x0 + '" y1="' + y1 + '" x2="' + x0 + '" y2="' + y0 + '" stroke="var(--fig-line)" stroke-width="1.2"/>' +
        /* Linear MLP line */
        '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + yMlpEnd.toFixed(1) + '" stroke="var(--fig-a)" stroke-width="1.8" stroke-dasharray="5 3"/>' +
        /* Total linear (MLP+QKVO) line */
        '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + yLinEnd.toFixed(1) + '" stroke="var(--fig-good)" stroke-width="2.2"/>' +
        /* Quadratic Attention curve */
        '<polyline fill="none" stroke="var(--fig-b)" stroke-width="2.4" points="' + ptsAttn.join(" ") + '"/>' +
        /* 8D crossover marker if visible */
        (cross8D <= maxS ? (
          '<line x1="' + xC8.toFixed(1) + '" y1="' + y1 + '" x2="' + xC8.toFixed(1) + '" y2="' + y0 + '" stroke="var(--fig-warn)" stroke-width="1" stroke-dasharray="3 3"/>' +
          '<circle cx="' + xC8.toFixed(1) + '" cy="' + yC8.toFixed(1) + '" r="4.5" fill="var(--fig-warn)"/>' +
          '<text x="' + Math.min(548, Math.max(96, xC8)).toFixed(1) + '" y="26" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">拐点 8D = ' + (cross8D / 1024).toFixed(0) + 'K</text>'
        ) : "") +
        /* Current S vertical probe */
        '<line x1="' + xCur.toFixed(1) + '" y1="' + y1 + '" x2="' + xCur.toFixed(1) + '" y2="' + y0 + '" stroke="var(--fig-ink)" stroke-width="1.4" stroke-dasharray="4 2"/>' +
        '<circle cx="' + xCur.toFixed(1) + '" cy="' + yCurLin.toFixed(1) + '" r="4" fill="var(--fig-good)"/>' +
        '<circle cx="' + xCur.toFixed(1) + '" cy="' + yCurAttn.toFixed(1) + '" r="4" fill="var(--fig-b)"/>' +
        /* Legend */
        '<rect x="68" y="34" width="10" height="4" fill="var(--fig-good)"/>' +
        '<text x="84" y="39" font-size="11" fill="var(--fig-good)">全线性层 (MLP+QKVO, ' + (32 * mult) + 'BSD²)</text>' +
        '<rect x="68" y="50" width="10" height="4" fill="var(--fig-a)"/>' +
        '<text x="84" y="55" font-size="11" fill="var(--fig-a)">仅 MLP (' + (24 * mult) + 'BSD²)</text>' +
        '<rect x="68" y="66" width="10" height="4" fill="var(--fig-b)"/>' +
        '<text x="84" y="71" font-size="11" fill="var(--fig-b)">点积 Attention (' + (4 * mult) + 'BS²D)</text>' +
        /* Axis labels */
        '<text x="' + x0 + '" y="192" font-size="11" fill="var(--fig-muted)">S=0</text>' +
        '<text x="' + xCur.toFixed(1) + '" y="192" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">当前 ' + (S / 1024).toFixed(0) + 'K</text>' +
        '<text x="' + x1 + '" y="192" font-size="11" fill="var(--fig-muted)" text-anchor="end">' + (maxS / 1024).toFixed(0) + 'K</text>' +
        '<text x="48" y="42" font-size="11" fill="var(--fig-muted)" text-anchor="end">FLOPs</text>' +
        '</svg>';

      var verdict;
      if (S < cross6D) {
        verdict = "**线性层绝对主导**：当前 $S = " + S + "$ 远小于 $6D = " + cross6D + "$ 与 $8D = " + cross8D + "$，点积 Attention 仅占全线性层的 **" + (ratioAll * 100).toFixed(1) + "%**；此时 $6 \\cdot N_{\\text{params}} \\cdot N_{\\text{tokens}}$ 近似非常精确。";
      } else if (S < cross8D) {
        verdict = "**跨过 MLP，逼近总拐点**：当前 $S = " + S + "$ 已超过 MLP 拐点 $6D = " + cross6D + "$（Attn/MLP = **" + ratioMlp.toFixed(2) + "×**），但仍略低于全线性层拐点 $8D = " + cross8D + "$（若算上因果掩码减半，实际有效 Attention 仍小于 MLP）。";
      } else {
        verdict = "**进入二次方主导区！** 当前 $S = " + S + " \\ge 8D = " + cross8D + "$，点积 Attention 已是全线性层（MLP+QKVO）的 **" + ratioAll.toFixed(2) + "×**；长上下文下必须依赖 FlashAttention、局部注意力或环形序列并行来救场。";
      }

      return {
        svg: svg,
        metrics: [
          { label: "MLP 单层 FLOPs", value: fmtF(mlp), tone: "accent" },
          { label: "点积 Attn 单层 FLOPs", value: fmtF(attn), tone: ratioAll >= 1 ? "bad" : "good" },
          { label: "Attn / 全线性层 (S/8D)", value: ratioAll.toFixed(2) + "×", tone: ratioAll >= 1 ? "bad" : ratioMlp >= 1 ? "warn" : "good" },
          { label: "拐点 6D / 8D", value: (cross6D / 1024).toFixed(0) + "K / " + (cross8D / 1024).toFixed(0) + "K", tone: "accent" }
        ],
        bars: [
          { label: "MLP (" + (24 * mult) + "BSD²)", pct: (mlp / tot) * 100, text: ((mlp / tot) * 100).toFixed(1) + "%", tone: "accent" },
          { label: "QKVO (" + (8 * mult) + "BSD²)", pct: (qkvo / tot) * 100, text: ((qkvo / tot) * 100).toFixed(1) + "%", tone: "good" },
          { label: "点积 Attn (" + (4 * mult) + "BS²D)", pct: (attn / tot) * 100, text: ((attn / tot) * 100).toFixed(1) + "%", tone: ratioAll >= 1 ? "bad" : "warn" }
        ],
        verdict: verdict
      };
    },
    caption: "注：这里点积 Attention 取完整双向值（前向 4BS²D / 训练 12BS²D）；若开启解码器因果掩码（Causal Mask）并配合 FlashAttention，有效点积 FLOPs 还会再减半（拐点推迟至 16D）。"
  },
  sections: [
    {
      anchor: "Counting Dots",
      title: "从 2P 点积到 6NPM：为什么矩阵乘天然吃硬件缩放红利？",
      badge: "① 最小具体例子",
      md: String.raw`先忘掉庞大的模型，拿两个长度为 $P=4$ 的向量 $x, y$ 算一次内积：需要 4 次乘法 + 4 次加法 = **$2P = 8$ FLOPs**。
把这件事一步步往高维垒砖：
1. **矩阵 × 向量** $A[N,P] \cdot x[P]$：做 $N$ 次点积 → **$2NP$ FLOPs**，搬运 $NP + P$ 个元素。
2. **矩阵 × 矩阵** $A[N,P] \cdot B[P,M]$：对 $B$ 的 $M$ 列各做一次矩阵向量乘 → **$2NPM$ FLOPs**，搬运 $NP + PM$ 个元素。
3. **任意高维张量缩并（einsum）通用口诀**：把两个输入张量里出现的所有维度名相乘，但**<span style="color:var(--fig-bad)">收缩维</span>（两边都有、输出消失）**和**<span style="color:var(--fig-a)">批维</span>（两边都有、输出保留）**各自只乘一次，最后乘以 2（纯逐元素无收缩维则不乘 2）。

#### 为什么深度学习拼命把一切算子改写成矩阵乘？
对 $N \times N$ 方阵，计算量按立方 $O(N^3)$ 暴涨，而显存搬运只按平方 $O(N^2)$ 增长——**矩阵越大，算术强度越高，硬件越容易打满算力屋顶**。

#### 反向传播为何刚好再花 2 倍（合起来 = 3× 前向 = $6NPM$）？
前向算完 $C[N,M] = A[N,P] \cdot B[P,M]$（耗时 $2NPM$）后，反向传播必须求两个梯度：
- **对权重 $B$ 求导**（用来更新参数）：$\dfrac{\partial L}{\partial B} = A^T \left(\dfrac{\partial L}{\partial C}\right)$ → 收缩维是 $N$，消耗 **$2NPM$ FLOPs**。
- **对输入激活 $A$ 求导**（传给上一层）：$\dfrac{\partial L}{\partial A} = \left(\dfrac{\partial L}{\partial C}\right) B^T$ → 收缩维是 $M$，同样消耗 **$2NPM$ FLOPs**。

前向 $2NPM$ + 反向 $4NPM$ = **$6NPM$ FLOPs**！把 $PM$ 看成权重参数量、把 $N$ 看成 Token 数，这就是大模型界无人不知的 **$6 \cdot N_{\text{params}} \cdot N_{\text{tokens}}$** 的全部身世。`,
      readTip: "左侧原文里的「Forward and reverse FLOPs」非常短但极其关键：看清反向传播那两道矩阵乘公式，你就永远不会记错「推理 2×、训练 6×」的来历。",
      pitfall: "6× 法则只对「每个 Token 都要乘一遍该权重」的稠密矩阵成立！MoE 模型里总参数是 E 倍但激活参数只占 k/E，必须代入「单 Token 激活参数量」；另外如果开启整块重计算（Block Remat），反向要多跑一遍前向，系数会从 6 涨到 ~8。"
    },
    {
      anchor: "Transformer Accounting",
      title: "单层架构的张量管道图：SwiGLU、GQA 与 Pre-Norm 一次看透",
      badge: "② 几何形状视图",
      md: String.raw`Google DeepMind 全书用**单字母维度记号**统一所有张量，记住这 8 个字母就能无痛读懂后半本书：
- $B$：批大小（序列条数；注意第 5 章常把 $B\cdot T$ 合并简写成总 Token 数 $B$）
- $T, S$：Query 序列长与 Key/Value 序列长（自注意力训练/Prefill 时 $T=S$，Decode 生成时 $T=1$）
- $D = d_{\text{model}}$：残差流隐藏维；$F = d_{\text{ff}}$：MLP 中间扩张维（常见 $F \approx 3.5D \sim 4D$）
- $N$：Query 头数；$K$：Key/Value 头数（每组 $G = N/K$ 个 Q 头共享 1 个 KV 头）；$H$：单头维度（常取 $NH = D$）

读左侧单层结构图时盯紧现代开源大模型（LLaMA 3 / DeepSeek / Gemma）与 2017 原版论文的 **3 处现代改造**：
1. **门控前馈（Gating Einsum / SwiGLU）**：上投影拆成 $W_{\text{in1}}[D,F]$ 和 $W_{\text{in2}}[D,F]$ 两块矩阵，输出经非线性激活后逐元素相乘再过 $W_{\text{out}}[F,D]$。所以 MLP 参数是 **$3DF$**（而非老式 2 矩阵的 $2DF$）。
2. **分组多查询注意力（GQA / GMQA）**：$K=N$ 是标准 MHA，$K=1$ 是极端 MQA，$K \mid N$ 就是主流 GQA（如 LLaMA 3 70B 取 $N=64, K=8, G=8$），直接把 KV 投影参数与推理 KV Cache 压低 8 倍。
3. **Pre-Norm 残差结构**：写成 <code>x + attn(norm(x))</code> 而非原论文的 Post-Norm <code>norm(x + attn(x))</code>，训练深层网络更稳定。`,
      viz: {
        type: "svg",
        title: "单层现代 Transformer（Pre-Norm + GQA + SwiGLU）数据流与账本图",
        sub: "从左到右追踪主干残差流 [B, T, D] 经过 Attention 块与 MLP 块时的精确张量形状、参数量与训练 FLOPs。",
        svg: `<svg viewBox="0 0 640 302" role="img" aria-label="单层现代 Transformer 数据流图，标注 GQA 注意力块与 SwiGLU MLP 块的张量形状、参数量及训练 FLOPs">
  <defs>
    <marker id="sb-tf-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <!-- Outer frame -->
  <rect x="16" y="14" width="608" height="274" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <!-- Residual Highway on top -->
  <line x1="36" y1="42" x2="604" y2="42" stroke="var(--fig-ink)" stroke-width="1.8" stroke-dasharray="5 3" marker-end="url(#sb-tf-arr)"/>
  <text x="320" y="34" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">残差高速路 Residual Stream: bf16 [B, T, D]</text>

  <!-- Attention Block Box -->
  <rect x="28" y="64" width="280" height="176" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="40" y="84" font-size="12" font-weight="600" fill="var(--fig-a)">Attention 块（Pre-Norm + GQA）</text>
  <!-- QKV box -->
  <rect x="40" y="94" width="114" height="58" rx="5" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1"/>
  <text x="97" y="112" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">Q / K / V 投影</text>
  <text x="97" y="128" font-size="11" fill="var(--fig-muted)" text-anchor="middle">W_Q[D,N,H]</text>
  <text x="97" y="143" font-size="11" fill="var(--fig-muted)" text-anchor="middle">W_KV[D,K,H]×2</text>
  <!-- Dot-Attn box -->
  <rect x="174" y="94" width="122" height="58" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.2"/>
  <text x="235" y="112" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">点积 Attention</text>
  <text x="235" y="128" font-size="11" fill="var(--fig-ink)" text-anchor="middle">QKᵀ → Softmax → SV</text>
  <text x="235" y="143" font-size="11" fill="var(--fig-warn)" text-anchor="middle">训练 12BT²NH</text>
  <line x1="154" y1="123" x2="172" y2="123" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#sb-tf-arr)"/>
  <!-- O proj & KV cache -->
  <rect x="40" y="164" width="114" height="36" rx="5" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1"/>
  <text x="97" y="180" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">W_O 投影</text>
  <text x="97" y="194" font-size="11" fill="var(--fig-muted)" text-anchor="middle">[N, H, D] → [B,T,D]</text>
  <rect x="174" y="164" width="122" height="36" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1"/>
  <text x="235" y="180" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">推理 KV Cache</text>
  <text x="235" y="194" font-size="11" fill="var(--fig-muted)" text-anchor="middle">[2, S, L, K, H]</text>
  <text x="40" y="224" font-size="11" font-weight="600" fill="var(--fig-a)">参数: 2D(N+K)H · 投影 FLOPs: 12BTD(N+K)H</text>

  <!-- Connector between Attn and MLP -->
  <line x1="308" y1="146" x2="332" y2="146" stroke="var(--fig-ink)" stroke-width="1.6" marker-end="url(#sb-tf-arr)"/>

  <!-- MLP Block Box -->
  <rect x="336" y="64" width="276" height="176" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="348" y="84" font-size="12" font-weight="600" fill="var(--fig-good)">MLP 块（Pre-Norm + SwiGLU 门控）</text>
  <!-- W_in1 & W_in2 -->
  <rect x="348" y="94" width="112" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1"/>
  <text x="404" y="113" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">W_in1 [D, F]</text>
  <text x="404" y="129" font-size="11" fill="var(--fig-muted)" text-anchor="middle">σ(A·W_in1) [B,T,F]</text>
  <rect x="348" y="146" width="112" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1"/>
  <text x="404" y="165" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">W_in2 [D, F]</text>
  <text x="404" y="181" font-size="11" fill="var(--fig-muted)" text-anchor="middle">A·W_in2 [B,T,F]</text>
  <!-- Gate * and W_out -->
  <circle cx="484" cy="142" r="13" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="484" y="147" font-size="14" font-weight="600" fill="var(--fig-good)" text-anchor="middle">⊙</text>
  <line x1="460" y1="116" x2="473" y2="132" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="460" y1="168" x2="473" y2="152" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="497" y1="142" x2="512" y2="142" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#sb-tf-arr)"/>
  <rect x="516" y="112" width="86" height="60" rx="5" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1"/>
  <text x="559" y="137" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">W_out</text>
  <text x="559" y="153" font-size="11" fill="var(--fig-muted)" text-anchor="middle">[F, D]</text>
  <text x="559" y="167" font-size="11" fill="var(--fig-muted)" text-anchor="middle">→ [B,T,D]</text>
  <text x="348" y="224" font-size="11" font-weight="600" fill="var(--fig-good)">参数: 3DF (占 ~75%) · 训练 FLOPs: 18BTDF</text>

  <!-- Bottom summary bar -->
  <rect x="28" y="250" width="584" height="28" rx="6" fill="var(--fig-surface)"/>
  <text x="320" y="268" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">全层总计（忽略词表与 LN）：参数 L·(3DF + 2D(N+K)H) · 训练 FLOPs ≈ 6·N_params·N_tokens + 12·L·B·T²·N·H</text>
</svg>`,
        caption: "MLP 里的 3 块大矩阵（W_in1, W_in2, W_out）吃掉了全模型约 75%~80% 的参数和短上下文 FLOPs，这就是第 5 章敢把 Transformer 近似成纯 MLP 叠层来分析并行的底气。"
      },
      readTip: "对照左侧官方流程图（从上往下画的红色收缩维、蓝色批维），再看右图从左往右的残差主干视角，就能瞬间把每个矩阵的输入/输出形状印在脑子里。",
      pitfall: "老派教程常按 2DF 算 MLP 参数（GPT-2/3 时代无门控），而 LLaMA / Gemma / DeepSeek 全是 SwiGLU 3DF（对应 F 往往是 2.7D~3.5D 而非 4D，以保持参数总量相近）。套公式前先查 config.json 的 intermediate_size 和是否带 gate_proj！"
    },
    {
      anchor: "Global FLOPs and Params Calculation",
      title: "MLP、QKVO 与点积 Attention 三本账：精确推导 T = 8D 拐点",
      badge: "③ 逐项记账 → 临界拐点",
      md: String.raw`把单层 Transformer 的所有操作按「训练 FLOPs（= 3× 前向）」和「参数量」摊开算账：

1. **MLP 块**：$W_{\text{in1}}, W_{\text{in2}}, W_{\text{out}}$ 各 $6BTDF$，门控逐元素乘仅 $O(BTF)$ 可忽略 → 合计 **$18BTDF$ FLOPs**、**$3DF$ 参数**。
2. **Attention QKVO 投影**：$W_Q, W_O$ 各 $6BTDNH$，$W_K, W_V$ 各 $6BTDKH$ → 合计 **$12BTD(N+K)H$ FLOPs**、**$2D(N+K)H$ 参数**（标准 MHA $N=K$ 时为 $24BTDNH$ 与 $4DNH$）。
3. **点积 Attention 核心**（$QK^T$ 与 $SV$，无参数！）：
   - $Q[B,T,K,G,H] \cdot K[B,S,K,H]$：批维 $B, K$、收缩维 $H$ 只算一次，得 $6BTSKGH = 6BTSNH$。
   - $S[B,T,S,K,G] \cdot V[B,S,K,H]$：同样 $6BTSNH$。
   - 合计 **$12BT^2NH$ FLOPs**（训练期；推理 Prefill 除 3 为 $4BT^2NH$；因果掩码若配高效核函数再减半）。
4. **词表 Unembed（全模型仅末尾 1 次，非每层）**：$A[B,T,D] \cdot W_{\text{unembed}}[D,V]$ → $6BTDV$ FLOPs、$DV$ 参数；两处 LayerNorm 仅 $O(BTD)$ 可忽略。

#### 关键一除：Attention 何时压过全线性层？
取标准配置 $F = 4D,\; NH = D,\; N = K$，把点积 Attention 除以「MLP + QKVO 全部矩阵乘」：
$$\frac{\text{点积 Attention FLOPs}}{\text{全部矩阵乘 FLOPs}} = \frac{12BT^2D}{18BT(4D)D + 24BTD^2} = \frac{12BT^2D}{96BTD^2} = \frac{T}{8D}$$

- **结论**：必须等到 **$T > 8D$** 时，点积 Attention 才真正反超矩阵乘成为算力大头！
  - 对 70B 级模型（$D=8192$），拐点高达 **$65,536$ Tokens（64K）**——模型越大，MLP 吃得越肥，二次方 Attention 反而越不构成阻力。
  - 对中小模型（如 Gemma-27B，$D=4608$），拐点提前到 **$37\text{K}$**。
  - 若只跟 QKVO 投影本身比（$12BT^2NH$ vs $24BTDNH$），拐点是 **$T = 2D$**（习题 5）。`,
      readTip: "左侧正文里 $12BT^2D / 96BTD^2 = T / 8D$ 这行分式是全章最值钱的一行推导——不妨回到上面的滑块探针，把 D 调成 4096（Gemma/8B 级别）和 8192（70B 级别）亲自验证拐点位置。",
      pitfall: "「T < 8D 时 Attention 计算不占大头」绝不等于「长上下文在内存上不贵」！如果不使用 FlashAttention，朴素实现会把 [B, T, T, N] 注意力矩阵写回 HBM，内存带宽早就先于 FLOPs 崩盘。"
    },
    {
      anchor: "Miscellaneous Math",
      title: "现实世界的三大变体：MoE 稀疏激活、重计算与 KV Cache 账单",
      badge: "④ 工业界必备修正",
      md: String.raw`真实集群里的现代模型很少停留在纯稠密短文本，原文把三大工程关键数学一次补齐：

#### 1. 稀疏混合专家（MoE）
把单层 1 个稠密 MLP 换成 $E$ 个独立专家 MLP，每个 Token 动态路由激活其中 $k$ 个（如 DeepSeek-V3 有效 $E=256, k=8$，稀疏度 $E/k = 32$）。
- **显存/参数**按 $O(E)$ 膨胀，但**单 Token 计算量**只按 $k$ 算！
- 代价是每个 MoE 块前后多出两次 **AllToAll** 通信（把 Token 发去对应专家所在芯片，算完再发回原卡）；好消息是上一章刚证过，单轴双向环上 AllToAll 只花 AllGather 的 $1/4$ 时间。

#### 2. 梯度检查点 / 激活重计算（Gradient Checkpointing / Remat）
反向传播本质是用「存前向中间激活（$O(L)$ 显存）」换「不用 $O(L^2)$ 重算」。但存全量激活贵到离谱：
- **原文算例**：$B\cdot T = 4\text{M}$ Token、$L=64$ 层、$D=8192$，每层约有 ~20 个中间节点需要保存，bf16 激活总显存高达：
  $$2 \times 20 \times (4\times 10^6) \times 8192 \times 64 \approx \mathbf{84\text{ TB}}!$$
- **两种主流折中**：
  - **整块重计算（Block Remat）**：每层只存 1 份层输入（84 TB → **4.2 TB**，直降 20 倍！），代价是反向时重跑一遍前向，总训练 FLOPs 从 $6ND$ 涨到约 **$8ND$**。
  - **只存大矩阵乘输出（Big Matmuls Only）**：每层只存 7 个大 matmul 的输出（Q, K, V, O 与 3 个 MLP 矩阵），激活降至 ~7 份/层，反向只需重算轻量的非线性激活与 Attention，不重算大线性层！

#### 3. 推理 KV Cache 显存账本
推理分 Prefill（吞下整段 Prompt 生成 KV Cache）和 Decode（每步只算 1 个新 Token 并反复读全部 KV Cache）。单条序列的 KV Cache 形状为 $[2, S, L, K, H]$：
- **原文算例（int8）**：$S=8192,\; L=64,\; KH=NH=8192$（标准 MHA）时，**单条请求**的 KV Cache 就吃掉 $2 \times 8192 \times 64 \times 8192 = \mathbf{8\text{ GiB}}$（bf16 更是 16 GiB）！这就是所有现代大模型全面倒向 GQA（$K \ll N$）的生死原因。`,
      readTip: "这三小节分别直连三个工程热点：MoE（推理 Batch 门槛见习题 8）、Remat（第 6 章 LLaMA 3 显存预算的核心变量）、KV Cache（第 7 章推理吞吐墙的头号凶手）。",
      pitfall: "很多工程师误以为训练时「模型权重 + 优化器」是最大显存开销——84 TB vs 700 GB 的悬殊对比狠狠打破这个错觉：在大 Batch 训练里，如果不做激活重计算，中间激活比权重+优化器大出两个数量级！"
    },
    {
      anchor: "What Should You Take Away from this Section?",
      title: "全章四条铁律与单层算账速查表",
      badge: "⑤ 术语与公式归位",
      md: String.raw`合上这章前，把下面这张标准 MHA 账本表刻进肌肉记忆（批大小 $B$、序列长 $T$、词表 $V$、层数 $L$；推理前向 FLOPs 直接把训练列除以 3）：

| 模块 | 单层参数量 | 单层训练 FLOPs | 占比与备注 |
| :--- | :--- | :--- | :--- |
| **MLP（SwiGLU）** | $3DF$ | $18BTDF$ | 占总参数 ~75%，$T<8D$ 时主导算力 |
| **Attention（MHA）** | $4DNH$ | $24BTDNH + 12BT^2NH$ | GQA 时投影项缩为 $2D(N+K)H$ 与 $12BTD(N+K)H$ |
| **LayerNorm 等** | $2D$ | $O(BTD)$ | 一阶估算可直接忽略 |
| **词表 Embed/Unembed** | $DV$（全局非每层） | $12BTDV$（含输入/输出） | 小模型词表占比高，大模型可忽略 |

**四句随身铁律**：
1. 稠密模型短上下文训练总计算量 $\approx 6 \cdot N_{\text{params}} \cdot N_{\text{tokens}}$。
2. MLP 既主导参数量，也在 $T < 8D$ 时主导算力。
3. 单条推理序列的 KV Cache 字节数 $= 2 \cdot S \cdot L \cdot K \cdot H \cdot \text{bytes}$。
4. 权重/优化器不够塞就切参数，激活爆显存就靠 Remat 用 +33% 算力换 20× 显存。`,
      readTip: "左侧表格的 Vocab 栏写的是全局总量而非每层，计算总参数时切记别把词表再乘以层数 L（且 LLaMA 3 不共享输入输出词表权重，词表参数为 2DV）。",
      pitfall: "千万别把词表 Unembed 项 6BTDV 误乘层数 L！它只在最后一层输出 logits 时算一次；但在超大词表（如 LLaMA 3 的 V=128,256）小模型（1B~8B）里，2DV 可以占到总参数的 13%~25%，绝不能省略。"
    },
    {
      anchor: "A Few Problems to Work",
      title: "四道神级习题精解 + FlashAttention 省显存的数学核心",
      badge: "⑥ 习题与附录实战",
      md: String.raw`原文末的 8 道题加 Appendix A 藏着推理工程界最震撼的几个数字，挑出最值钱的 4 块精讲：

#### 1. 习题 4：GQA 注意力算术强度——为什么 Decode 永远算力吃不饱？
忽略 QKVO，单看 $QK^T$ 与 $SV$（总 FLOPs $= 4BTSKGH$，bf16 读写 $Q,K,V$ 与输出总字节 $= 4BHK(TG+S)$），算术强度化简后漂亮得惊人：
$$\text{AI}_{\text{GQA}} = \frac{4BTSKGH}{4BHK(TG + S)} = \frac{TSG}{TG + S}$$
- **Prefill（$T=S$）**：$\text{AI} = \dfrac{TG}{G+1} \approx T$ → 序列只要超过 ~240 Token 就稳稳算力受限！
- **Decode（$T=1$，且 $S \gg G$）**：$\text{AI} = \dfrac{SG}{G+S} \to \mathbf{G}$！无论上下文多长，算术强度都被死死锁在组大小 $G$（比如 8）上，远低于 TPU/GPU 的 ~240 FLOPs/byte 屋顶线——**Decode 阶段的自注意力永远是显存带宽受限**，增大 $G$（减少 KV 头）才能贴近算力屋顶。

#### 2. 习题 7：验算 DeepSeek-V3 真实训练硬件利用率（MFU）
论文公布：37B 激活参数、14.8T Tokens、2.79M H800 卡时、非稀疏 FP8（$1.513\text{ PFLOPs/s}$）。
- 模型理论 FLOPs：$6 \times 37\times 10^9 \times 14.8\times 10^{12} = 3.3\times 10^{24}$。
- 集群峰值供给：$2.79\times 10^6 \times 1.513\times 10^{15} \times 3600 = 1.52\times 10^{25}$。
- 实得 FP8 MFU $= 3.3 / 15.2 = \mathbf{21.7\%}$！用两行心算就能直接校验顶会论文的硬件账本。

#### 3. 习题 8：MoE 推理 Decode 要多大 Batch 才能吃满算力？（DeepSeek-V3 惊人数字）
每个专家权重都要从 HBM 读进来（int8 读 $E \cdot DF$ 字节），但每个 Token 只激活 $k$ 个专家（算 $2k \cdot BDF$ FLOPs）。要越过 TPU v5e 的 240 FLOPs/byte 屋顶：
$$\frac{2k \cdot BDF}{E \cdot DF} > 240 \implies B > 120 \cdot \frac{E}{k}$$
代入 DeepSeek-V3（$E=256, k=8$）：**$B > 120 \times 32 = 3,840$ Tokens**！这意味着在线 Decode 服务必须凑够近四千并发 Token 才能把稀疏 MoE 推到算力受限区！

#### 4. Appendix A：FlashAttention 的两个数学魔术
1. **前向不落盘 $O(T^2)$ 矩阵**：分块读取 $K, V$，在片上 SRAM/VMEM 维护三份小统计量——滚动最大值 $M$、滚动分母 $L$ 与输出 $O$。两块合并时用重缩放公式即可精确融合：
   $$L^{\text{combined}} = e^{M^1 - \max(M^1, M^2)} L^1 + e^{M^2 - \max(M^1, M^2)} L^2$$
2. **反向局部化恒等式**：反向求 $d(q_i \cdot k_j)$ 需要算跨整条序列长度 $S$ 的点积 $S_{ij} \cdot_j dS_{ij}$，但把 $dS_{ij} = dO_{id} \cdot_d V_{jd}$ 代入并交换求和次序，立刻化简成**仅在短头维 $H$ 上的本地点积**：
   $$S_{ij} \cdot_j dS_{ij} = dO_{id} \cdot_d O_{id}$$
   这个恒等式彻底消除了反向跨长序列同步，既成就了 FlashAttention 反向核函数，也是 Ring Attention 序列并行的数学基石。`,
      readTip: "如果你主攻推理工程，强烈建议亲手把左侧 Q4（GQA 算术强度）和 Q8（MoE 临界批大小）重算一遍；Appendix A 最后那 4 行反向恒等式推导堪称神来之笔。",
      pitfall: "算 Q8 的 MoE 批大小门槛时，前提是「同一批 Token 均匀落到全部 E 个专家上，以致所有 E 个专家权重都要加载」；在极端小 Batch（B < E/k）下并非所有专家都会被命中，实际加载量会略少，但算术强度只会更差而非更好。"
    }
  ],
  checks: [
    {
      q: "为什么在 D=8192 的大模型里，点积 Attention 的 FLOPs 直到序列长 T 超过 64K（8D）才反超线性层？如果换成一个小模型 D=2048，这个拐点会变长还是变短？",
      a: String.raw`因为线性层（SwiGLU MLP + QKVO）FLOPs 随隐藏维平方 $D^2$ 增长（训练 $96BTD^2$），而点积 Attention 只随 $D$ 线性增长、随序列长平方 $T^2$ 增长（训练 $12BT^2D$），二者之比恰好是 $\frac{T}{8D}$。因此小模型 $D=2048$ 时，拐点会大幅缩短到 $8 \times 2048 = 16\text{K}$——**模型越小，长上下文的二次方注意力占比越早爆发**。`
    },
    {
      q: "推理 Decode 阶段（T=1）使用 GQA 时，点积 Attention 的算术强度极限是多少？为什么增大上下文长度 S 也救不了它的算力利用率？",
      a: String.raw`将 $T=1$ 代入 $\frac{TSG}{TG+S}$ 得到 $\frac{SG}{G+S}$。当上下文 $S \to \infty$ 时，分子分母里的 $S$ 约掉，算术强度被死锁在上限 **$G = N/K$**（每个 KV 头服务的 Q 头数，例如 8 FLOPs/byte）。因为上下文每变长一倍，算力虽然翻倍，但要从 HBM 搬运的历史 KV Cache 字节数也同步翻倍，两者抵消，所以永远卡在带宽墙下。`
    },
    {
      q: "只保存每层 7 个大矩阵乘输出（Big Matmuls Only）的激活重计算策略，比完全不存（Block Remat）省了什么？又多付出了什么？",
      a: String.raw`Block Remat 每层只存 1 份输入，反向必须把整层所有大线性层和 Attention 全部重算一遍（总 FLOPs 从 $6ND$ 升至 $\sim 8ND$）；而「只存 7 个大矩阵乘输出」虽然激活显存多了约 7 倍（仍是全保存 20 份的 1/3），但反向传播无需重算 7 个巨型线性矩阵乘，只需重算 $QK^T$ 与 $\text{softmax}(QK^T)V$（习题 6：$4BT^2NH$ FLOPs）及轻量逐元素激活，在短上下文下几乎不增总 FLOPs。`
    },
    {
      q: "MoE 模型总参数很大但单 Token FLOPs 很少，为什么在 Decode 推理时反而极难打满 GPU/TPU 算力？",
      a: String.raw`因为路由把一个 Batch 里的 Token 分散到 $E$ 个专家上，只要 Batch 稍大，几乎全部 $E$ 份专家权重都必须从 HBM 加载一遍（带宽开销按 $E$ 算），但每个 Token 只在 $k$ 个专家上产生 FLOPs（算力按 $k$ 算）。算术强度被稀疏度 $E/k$ 稀释，要想越过 240 FLOPs/byte 屋顶，Decode 批大小必须达到 $B > 120 \cdot E/k$（如 DeepSeek-V3 需要 $> 3840$ Tokens）。`
    }
  ]
});
