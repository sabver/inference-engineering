window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/flashattention.md", {
  title: "FlashAttention 破案实录：从 HBM 撞墙到 Online Softmax 与 FA4 演进",
  enTitle: "FlashAttention",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 14,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题 + 试错破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "3Blue1Brown · 小数手算 Online Softmax",
  modelWhy: "FlashAttention 是整个 LLM 时代最漂亮的「IO 感知破案故事」：标准 Attention 撞死在 N×N 显存墙 → 想分块却被 Softmax 全局分母拦住 → 用 Online Softmax 绝境翻盘 → 再随 H100/B200 硬件代际演进到 FA4。",
  tldr: "FlashAttention 是**零近似的精确注意力**，它不减少总 FLOPs，而是通过 **SRAM 分块（Tiling）+ Online Softmax 动态重缩放 + 单 Kernel 融合**，彻底消灭 $N\\times N$ 注意力矩阵在 HBM 中的物化与来回搬运，换来 2–4× 提速与线性级显存占用。",
  crux: "**The Crux（核心难题）**：标准注意力把 $N\\times N$ 矩阵来回写进 HBM（16K 长度比 1K 多吃 **256 倍**显存）；想按小块塞进 SRAM 算完就丢，可 Softmax 的分母 $\\sum_{j=1}^N e^{s_{ij}}$ 却要看完整行才能算——怎么在「只看一小块」的情况下算出精确的全局 Softmax？",
  related: [
    { label: "第 07 章 · 注意力的演化", href: "ch/07-attention.html" },
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" },
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" }
  ],
  glossary: [
    { en: "IO-Awareness", zh: "IO 感知算法设计", hint: "设计算法时显式把 HBM（慢大）与 SRAM（快小）之间的数据搬运字节数当作一等优化目标。" },
    { en: "Materialize (N×N)", zh: "物化显存矩阵", hint: "把完整的 N×N 中间注意力分数矩阵实际写入 HBM 显存，是标准实现慢和 OOM 的罪魁祸首。" },
    { en: "Tiling", zh: "分块计算", hint: "把 Q、K、V 切成能完整装进几十 KB 片上 SRAM 的小块，逐块计算并累加输出。" },
    { en: "Online Softmax", zh: "在线流式 Softmax", hint: "每读入新一块 K 时动态更新当前行最大值 m 与归一化分母 l，用指数修正因子原地缩放旧累加值。" },
    { en: "Asymmetric Scaling", zh: "硬件非对称缩放", hint: "FA4 核心洞察：Blackwell 的 Tensor Core 算力暴涨，但 SMEM 带宽与 SFU（算 exp）没按同比例涨，瓶颈发生转移。" },
    { en: "SFU", zh: "特殊函数单元", hint: "SM 内专门算 exp/sin/rsqrt 等超越函数的硬件单元，在 B200 上成为 Softmax 的新瓶颈。" }
  ],
  heroViz: {
    type: "stepper",
    title: "FlashAttention 破案四步推演（附真实 HBM 字节账本）",
    sub: "以单个 Head、序列长度 N=4096、头维度 d=128、FP16（2 字节）为例，一步步看懂 FlashAttention 如何把 128 MB 的 HBM 灾难压到几 MB。",
    steps: [
      {
        label: "① 朴素实现：N×N 写回 HBM 撞墙",
        svg: `<svg viewBox="0 0 640 220" role="img" aria-label="标准注意力把 N×N 矩阵反复读写 HBM">
  <defs>
    <marker id="fa-m1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="188" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="320" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">标准 Attention（3 个独立 Kernel）：每步都要在 HBM 里读写 32 MB 的 N×N 巨型矩阵</text>

  <!-- Compute boxes -->
  <rect x="38" y="54" width="146" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="111" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">1. S = QKᵀ/√d</text>
  <text x="111" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">写 32 MB S 回 HBM</text>

  <rect x="247" y="54" width="146" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="320" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">2. P = softmax(S)</text>
  <text x="320" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">读 S 32MB → 写 P 32MB</text>

  <rect x="456" y="54" width="146" height="44" rx="7" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="529" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">3. O = P · V</text>
  <text x="529" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">读 P 32MB → 写 O 1MB</text>

  <!-- HBM -->
  <rect x="38" y="146" width="564" height="42" rx="7" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.6"/>
  <text x="320" y="165" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">HBM（1–3.35 TB/s）：单 Head 仅 S 与 P 就来回搬运 4 × 32 MB = 128 MB！</text>
  <text x="320" y="181" text-anchor="middle" font-size="11" fill="var(--fig-muted)">而输入 Q, K, V 与输出 O 加起来总共才 4 MB（多搬了 32 倍无用中间数据！）</text>

  <line x1="111" y1="99" x2="111" y2="142" stroke="var(--fig-bad)" stroke-width="1.8" marker-end="url(#fa-m1)"/>
  <line x1="296" y1="144" x2="296" y2="102" stroke="var(--fig-bad)" stroke-width="1.8" marker-end="url(#fa-m1)"/>
  <line x1="344" y1="99" x2="344" y2="142" stroke="var(--fig-bad)" stroke-width="1.8" marker-end="url(#fa-m1)"/>
  <line x1="529" y1="144" x2="529" y2="102" stroke="var(--fig-bad)" stroke-width="1.8" marker-end="url(#fa-m1)"/>
</svg>`,
        metrics: [
          { label: "单 Head S/P 矩阵体积", value: "32 MB (16M 元素)", tone: "bad" },
          { label: "单 Head HBM 总 IO", value: "~132 MB（O(N²)）", tone: "bad" },
          { label: "16K vs 1K 显存膨胀", value: "256×", tone: "bad" }
        ],
        bars: [
          { label: "HBM 读写量（相对 QKV 真实大小）", pct: 100, text: "132 MB (33×)", tone: "bad" },
          { label: "Tensor Core 有效利用率", pct: 18, text: "~18%（严重饿死）", tone: "bad" }
        ],
        note: "当 $N=4096$ 时，$N\\times N \\approx 1677\\text{ 万}$ 个元素（FP16 下占 $32\\text{ MB}$）。算力其实够快，但 HBM（1–3.35 TB/s）比片上 SRAM（10–20 TB/s）慢一个数量级，90% 时间全浪费在来回搬运 $S$ 和 $P$！"
      },
      {
        label: "② 朴素分块撞墙：被 Softmax 全局分母卡死",
        svg: `<svg viewBox="0 0 640 210" role="img" aria-label="朴素分块卡在 Softmax 的整行归一化分母">
  <rect x="16" y="16" width="608" height="178" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="320" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">试图把 K, V 切成块 1、块 2 分别塞进 SRAM——却被一行 Softmax 拦住了！</text>

  <!-- Row of scores split into tiles -->
  <rect x="44" y="58" width="248" height="58" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="168" y="79" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Tile 1 已在 SRAM：[ 2,  4 ]</text>
  <text x="168" y="100" text-anchor="middle" font-size="11" fill="var(--fig-ink)">局部最大 m₁ = 4，局部和 = e⁻² + e⁰</text>

  <rect x="348" y="58" width="248" height="58" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5" stroke-dasharray="5 3"/>
  <text x="472" y="79" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">Tile 2 还没读进来：[ 6,  2 ]</text>
  <text x="472" y="100" text-anchor="middle" font-size="11" fill="var(--fig-warn)">隐藏着更大的最大值 m₂ = 6 !</text>

  <!-- Conflict callout -->
  <rect x="44" y="132" width="552" height="46" rx="7" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.4"/>
  <text x="320" y="152" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">矛盾：不看完 Tile 2，就不知道全局最大值 max=6 和全局分母 Σe^(s-m)</text>
  <text x="320" y="170" text-anchor="middle" font-size="11" fill="var(--fig-muted)">难道为了算 Softmax，非得把整行 S 先全算完、写回 HBM 等齐了再读？</text>
</svg>`,
        metrics: [
          { label: "矩阵乘分块难度", value: "简单（直接累加）", tone: "good" },
          { label: "Softmax 耦合范围", value: "跨整行 1..N", tone: "bad" },
          { label: "朴素分块结论", value: "直接算会出错", tone: "warn" }
        ],
        note: "普通矩阵乘 $AB$ 切块很简单（每块部分和相加即可），但 Softmax 要求**先看完整行**求出全局最大值 $m=\\max_j s_j$（防指数溢出）和全局分母 $\\ell = \\sum_j e^{s_j - m}$。如果在 Tile 1 用错的局部最大 $m_1=4$ 和局部分母算完了 $O_1$，Tile 2 冒出个 $6$ 怎么办？"
      },
      {
        label: "③ 绝境破案：Online Softmax 动态修分母",
        svg: `<svg viewBox="0 0 640 220" role="img" aria-label="Online Softmax 用修正因子原地缩放旧累加结果">
  <defs>
    <marker id="fa-m2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="188" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="320" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">关键洞见：只需保留每行 2 个标量 (m, l)，新块到来时给旧值乘上修正因子 e^(m_old - m_new)！</text>

  <!-- Step A -->
  <rect x="34" y="56" width="168" height="80" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="118" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">读完 Tile 1: [2, 4]</text>
  <text x="118" y="96" text-anchor="middle" font-size="11" fill="var(--fig-ink)">m₁ = 4</text>
  <text x="118" y="113" text-anchor="middle" font-size="11" fill="var(--fig-ink)">l₁ = e⁻² + 1 ≈ 1.135</text>
  <text x="118" y="129" text-anchor="middle" font-size="11" fill="var(--fig-muted)">暂存未归一分子 Õ₁</text>

  <line x1="204" y1="96" x2="238" y2="96" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#fa-m2)"/>

  <!-- Step B -->
  <rect x="242" y="56" width="176" height="80" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="330" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">读入 Tile 2: [6, 2]</text>
  <text x="330" y="96" text-anchor="middle" font-size="11" fill="var(--fig-ink)">m_new = max(4, 6) = 6</text>
  <text x="330" y="113" text-anchor="middle" font-size="11" fill="var(--fig-good)">旧值乘修正因子 e^(4-6)=e⁻²</text>
  <text x="330" y="129" text-anchor="middle" font-size="11" fill="var(--fig-ink)">l₂ = l₁·e⁻² + (1 + e⁻⁴)</text>

  <line x1="420" y1="96" x2="454" y2="96" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#fa-m2)"/>

  <!-- Step C -->
  <rect x="458" y="56" width="148" height="80" rx="8" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="532" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">精确无损收尾</text>
  <text x="532" y="96" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Õ₂ = Õ₁·e⁻² + P̃₂V₂</text>
  <text x="532" y="113" text-anchor="middle" font-size="11" fill="var(--fig-ink)">最后一步 O = Õ₂ / l₂</text>
  <text x="532" y="129" text-anchor="middle" font-size="11" fill="var(--fig-good)">数学上 100% 精确!</text>

  <text x="320" y="164" text-anchor="middle" font-size="11" fill="var(--fig-ink)">验算：l₂ = (e⁻² + 1)·e⁻² + (e⁰ + e⁻⁴) = e⁻⁴ + e⁻² + e⁰ + e⁻⁴ = Σ e^(sⱼ - 6) 完全相等！</text>
  <text x="320" y="186" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Tile 1 的 32 MB 原始分数矩阵算完立刻丢弃，根本不需要写回 HBM！</text>
</svg>`,
        metrics: [
          { label: "每行额外片上状态", value: "仅 2 个标量 (m, l)", tone: "good" },
          { label: "数值精度", value: "Exact（零近似）", tone: "good" },
          { label: "N×N 矩阵写回 HBM", value: "0 字节！", tone: "good" }
        ],
        note: "看一眼上面四个具体数字 `[2, 4]` 和 `[6, 2]` 的手算：新块把最大值从 $4$ 推高到 $6$，只需给旧统计量乘一个 $e^{4-6}=e^{-2}$，就把旧块所有项的基准无缝对齐到 $6$！不需要回头重读 Tile 1 的原始分数矩阵。"
      },
      {
        label: "④ 终局融合：全片上 SRAM 循环 + FA1→FA4 飞跃",
        svg: `<svg viewBox="0 0 640 220" role="img" aria-label="FlashAttention SRAM 单核融合架构与 HBM 读写锐减">
  <defs>
    <marker id="fa-m3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="188" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- On-chip SRAM -->
  <rect x="38" y="28" width="564" height="96" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>
  <text x="320" y="48" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">单个融合 Kernel · 片上 SRAM（10–20 TB/s，全链路在芯片内闭环）</text>

  <rect x="56" y="60" width="118" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="115" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">加载 Qᵢ 块</text>
  <text x="115" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">常驻寄存器/SMEM</text>

  <rect x="194" y="60" width="174" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="281" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">循环加载 Kⱼ, Vⱼ 块</text>
  <text x="281" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">片上算 Sᵢⱼ → Online Softmax</text>

  <rect x="388" y="60" width="196" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-good)"/>
  <text x="486" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">原地重缩放累加 Oᵢ</text>
  <text x="486" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">算完立刻丢弃 Sᵢⱼ, Pᵢⱼ 块</text>

  <!-- HBM -->
  <rect x="38" y="154" width="564" height="36" rx="7" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
  <text x="320" y="176" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">HBM 全局显存：仅按块读取 Q, K, V → 最终一次性写回 O（~5–10 MB！）</text>

  <line x1="150" y1="152" x2="150" y2="128" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#fa-m3)"/>
  <line x1="486" y1="126" x2="486" y2="150" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#fa-m3)"/>
</svg>`,
        metrics: [
          { label: "单 Head HBM IO", value: "132 MB → ~6 MB (-95%)", tone: "good" },
          { label: "FA-3 (H100) 吞吐", value: "740 TFLOPS (75% 利用率)", tone: "good" },
          { label: "FA-4 (B200) 吞吐", value: "1613 TFLOPS (71% 利用率)", tone: "accent" }
        ],
        bars: [
          { label: "标准 Attention HBM 流量", pct: 100, text: "132 MB", tone: "bad" },
          { label: "FlashAttention HBM 流量", pct: 6, text: "~6 MB（降 20×）", tone: "good" }
        ],
        note: "把 Q 块常驻片上、外层流式扫过 K/V 块，整个 `Matmul → Softmax → Matmul` 融成单一 Kernel：**把 Attention 从严重访存受限推回算力受限**，从此 128K 长上下文才真正具备工程可行性！"
      }
    ],
    caption: "一步步推进，体会 FlashAttention 如何只靠重排 IO 与数学重缩放就拿到 2–4× 提速与 10× 显存节省。"
  },
  sections: [
    {
      anchor: "Why attention is slow in the first place",
      title: "案发现场：为什么 Attention 是典型的「访存受限」怪物？",
      badge: "破案第 1 步 · 量化 $O(N^2)$ 墙",
      md: "标准缩放点积注意力公式只有一行：\n\n$$\\text{Attention}(Q, K, V) = \\mathrm{softmax}\\!\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$\n\n但在 GPU 眼里，这行优雅的公式暗藏显存灾难：\n- $Q, K, V$ 的尺寸是 $N \\times d$（随序列长度 $N$ 线性增长），但中间结果 $S = QK^T$ 和 $P = \\mathrm{softmax}(S)$ 的尺寸是 **$N \\times N$（平方爆炸）**。\n- 原文给出两个极具冲击力的锚点数字：\n  - $N = 4096$ 时，单头注意力矩阵就有 **约 1600 万个元素**（FP16 占 32 MB，32 头直接吃掉 1 GB 中间显存）。\n  - 长度从 1K 增到 16K 时，注意力矩阵显存暴涨 **$16^2 = 256\\times$**！\n- 同时硬件存在巨大速度鸿沟：**HBM 大但慢（1–2 TB/s 量级，H100 约 3.35 TB/s），片上 SRAM 小但快（10–20 TB/s 量级）**。朴素实现把 $S$ 写回 HBM、Softmax 读出再把 $P$ 写回 HBM、最后再读 $P$ 乘 $V$——GPU 计算单元全程在等慢速 HBM。",
      readTip: "左侧这节用 4096 tokens 和 16K vs 1K = 256× 两个数字直接点明了问题本质：Attention 慢不是因为算不动，而是因为 **memory-bound**。",
      pitfall: "很多初学者混淆了「训练/Prefill 的 $N\times N$ 矩阵」和「Decode 阶段单步 Attention」：单步 Decode 时新 Query 只有 1 个 Token（矩阵是 $1\times N$ 而非 $N\times N$），它的瓶颈变成**从 HBM 搬运整个 KV Cache**，因此推理引擎又发展出 FlashDecoding（沿序列维度并行切分 KV Cache）。"
    },
    {
      anchor: "How does FlashAttention work?",
      title: "核心破案手段：Tiling 分块 + Online Softmax + 单 Kernel 融合",
      badge: "破案第 2 步 · IO 感知双剑合璧",
      md: "FlashAttention 的核心铁律只有一句话：**绝对不让完整的 $N\\times N$ 矩阵在 HBM 里诞生**。它靠两把武器把计算锁死在高速片上 SRAM：\n\n1. **分块与重算（Tiling & Recomputation）**\n   把 $Q$ 切成块大小 $B_r \\times d$、把 $K, V$ 切成块大小 $B_c \\times d$，保证单块 $S_{ij} \\in \\mathbb{R}^{B_r \\times B_c}$ 完整放进每个 SM 几十到上百 KB 的 SRAM。\n   - **推理/前向**：借助上面推演器里的 **Online Softmax**，每读入一块 $(K_j, V_j)$ 就更新当前行最大值 $m_i$、归一化分母 $\\ell_i$ 和输出累加器 $O_i$，算完立刻丢弃 $S_{ij}, P_{ij}$。\n   - **训练反向传播（Recomputation）**：因为前向没存 $N\\times N$ 矩阵，反向时只根据存下的 $O, m, \\ell$ 在 SRAM 里重算 $S_{ij}$——虽然多做了一点廉价的片上 FLOPs，却省下了天价的 HBM 往返，反而整体快得多！\n2. **算子融合（Kernel Fusion）**\n   把 `QK^T → Scale/Mask → Softmax → PV` 全部压进**同一个 GPU Kernel**，既零 HBM 中间落盘，又彻底消灭了多 Kernel 启动开销。\n\n定量来看，假设片上 SRAM 容量为 $M$，标准实现的 HBM 访存量为 $\\Theta(Nd + N^2)$，而 FlashAttention 降至：\n\n$$\\text{HBM IO}_{\\text{FA}} = \\Theta\\!\\left(\\frac{N^2 d^2}{M}\\right)$$\n\n因为典型配置下 $d^2 \\ll M$（例如 $d=64 \\Rightarrow d^2=4096$，而 SRAM 容量 $M \\sim 10^5$ 元素），IO 搬运量直接下降了一个数量级！",
      readTip: "结合左侧 Figure 1 和我们的四步推演器对照读，特别体会「多算一点 FLOPs 换取少搬十倍 HBM 字节」的 IO-Aware 思维——这是整个 Kernel 工程的灵魂。",
      pitfall: "注意「Recomputation（重算）」主要是**训练反向传播**里的概念；**推理（Inference）不需要反向传播**，推理获益完全来自前向的 SRAM 分块融合 + Online Softmax + 免物化 $N\times N$ 矩阵。"
    },
    {
      anchor: "The benefits of FlashAttention",
      title: "上线收益清单：为什么它是 128K 长上下文的入场券？",
      badge: "破案第 3 步 · 收益核对",
      md: "原文列出的五大工程红利，每一条都直击线上痛点：\n- **2–4× 端到端注意力加速**：从访存受限切回算力受限。\n- **最高 10× 显存节省**：不再分配 $O(N^2)$ 中间张量，直接把省下来的 HBM 留给更大的 Batch Size 或更长的 KV Cache。\n- **解锁 128K+ 超长上下文**：如果没有 FlashAttention，光是 Prefill 阶段 128K 长度的单层注意力矩阵就会直接 OOM 炸穿整张 80 GB GPU。\n- **全生态默认标配**：训练侧（PyTorch、DeepSpeed）与推理侧（vLLM、SGLang、MAX、TensorRT-LLM）全部将其作为主力 Attention 后端。",
      readTip: "左侧这节很直观，记住它不是某种「有损近似（如稀疏/线性注意力）」，而是**数学等价的 Exact Attention**，因此几乎没有精度切换门槛。",
      pitfall: "「数学精确」不等于「逐比特完全相同」：由于分块累加顺序改变了浮点加法结合律（以及低精度中间缩放），FlashAttention 与朴素 PyTorch 实现在 FP16/BF16 下会有 $10^{-3}$ 量级的正常浮点舍入差异，属完全正常现象。"
    },
    {
      anchor: "FlashAttention version comparison",
      title: "四代演进地图（FA-1 → FA-4）：硬件瓶颈是怎么一代代转移的？",
      badge: "破案第 4 步 · 从 Ampere 到 Blackwell",
      md: "左侧的 4 代版本对比表信息密度极高！别死背年份和数字，要看懂**每一代解决的都是上一代打通后暴露出的「下一个新瓶颈」**：\n\n- **FA-1（2022，Ampere 时代）**：解决 **HBM 带宽墙**——发明 IO-Aware Tiling + Online Softmax 融合，提速 2–4×、显存省 10×。\n- **FA-2（2023）**：HBM 不卡了，发现 **GPU 并行度和非 Matmul 指令成了瓶颈**——把并行维度扩到序列维、优化 Warp 间分工（减少 SMEM 通信）并压低非矩阵乘 FLOPs，比 FA-1 再快 **2×**。\n- **FA-3（2024，Hopper H100 时代）**：H100 引入异步张量搬运（TMA）与异步矩阵乘（WGMMA）及 **FP8**——利用 **Warp Specialization（一部分 Warp 专职搬数据、一部分专职做计算，流水线重叠）** + 块量化降噪，H100 冲上 **740 TFLOPS（75% 利用率）**，FP8 数值误差比基线降低 **2.6×**。\n- **FA-4（2026，Blackwell B200 时代）**：面对全新的**硬件非对称缩放（Asymmetric Hardware Scaling）**！B200 的 Tensor Core 算力暴涨，但 **SMEM 带宽、算 `exp()` 的特殊函数单元（SFU）以及寄存器调度能力没按同比例暴涨**。FA-4 用 **CuTeDSL** 重写，引入全异步 MMA、Tensor Memory (TMEM)、**2-CTA MMA**、**软件模拟指数（缓解 SFU 堵车）**与**条件 Softmax 重缩放**，在 B200 BF16 上干到 **1613 TFLOPS/s（71% 利用率）**，比 cuDNN 9.13 快 1.3×、比 Triton 快 2.7×！",
      viz: {
        type: "svg",
        title: "FlashAttention 四代瓶颈迁移图（FA-1 → FA-4）",
        sub: "每消灭一个瓶颈，下一代 GPU 架构就会把新的短板推上台前。",
        svg: `<svg viewBox="0 0 640 245" role="img" aria-label="FlashAttention 从第一代到第四代的硬件瓶颈迁移演进">
  <defs>
    <marker id="fa-evo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="213" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- FA1 -->
  <rect x="28" y="34" width="132" height="178" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="94" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">FA-1 (2022)</text>
  <text x="94" y="72" text-anchor="middle" font-size="11" fill="var(--fig-bad)">瓶颈: HBM IO</text>
  <line x1="40" y1="82" x2="148" y2="82" stroke="var(--fig-line)"/>
  <text x="94" y="100" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SRAM 分块</text>
  <text x="94" y="118" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Online Softmax</text>
  <text x="94" y="136" text-anchor="middle" font-size="11" fill="var(--fig-ink)">单核融合</text>
  <rect x="38" y="162" width="112" height="38" rx="5" fill="var(--accent-soft)"/>
  <text x="94" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">2–4× 提速</text>
  <text x="94" y="193" text-anchor="middle" font-size="11" fill="var(--fig-muted)">省 10× 显存</text>

  <line x1="162" y1="122" x2="176" y2="122" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#fa-evo)"/>

  <!-- FA2 -->
  <rect x="180" y="34" width="132" height="178" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="246" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">FA-2 (2023)</text>
  <text x="246" y="72" text-anchor="middle" font-size="11" fill="var(--fig-bad)">瓶颈: Warp 分工</text>
  <line x1="192" y1="82" x2="300" y2="82" stroke="var(--fig-line)"/>
  <text x="246" y="100" text-anchor="middle" font-size="11" fill="var(--fig-ink)">序列维并行</text>
  <text x="246" y="118" text-anchor="middle" font-size="11" fill="var(--fig-ink)">优化 Warp 切分</text>
  <text x="246" y="136" text-anchor="middle" font-size="11" fill="var(--fig-ink)">减非 Matmul 算</text>
  <rect x="190" y="162" width="112" height="38" rx="5" fill="var(--accent-soft)"/>
  <text x="246" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">再快 2×</text>
  <text x="246" y="193" text-anchor="middle" font-size="11" fill="var(--fig-muted)">主力工业标配</text>

  <line x1="314" y1="122" x2="328" y2="122" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#fa-evo)"/>

  <!-- FA3 -->
  <rect x="332" y="34" width="132" height="178" rx="8" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="398" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">FA-3 (2024)</text>
  <text x="398" y="72" text-anchor="middle" font-size="11" fill="var(--fig-warn)">瓶颈: 同步阻塞</text>
  <line x1="344" y1="82" x2="452" y2="82" stroke="var(--fig-line)"/>
  <text x="398" y="100" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Hopper 异步 TMA</text>
  <text x="398" y="118" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Warp 专职流水</text>
  <text x="398" y="136" text-anchor="middle" font-size="11" fill="var(--fig-ink)">低误差 FP8</text>
  <rect x="342" y="162" width="112" height="38" rx="5" fill="var(--done-soft)"/>
  <text x="398" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">740 TFLOPS</text>
  <text x="398" y="193" text-anchor="middle" font-size="11" fill="var(--fig-muted)">H100 75% 利用率</text>

  <line x1="466" y1="122" x2="480" y2="122" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#fa-evo)"/>

  <!-- FA4 -->
  <rect x="484" y="34" width="132" height="178" rx="8" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.6"/>
  <text x="550" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">FA-4 (2026)</text>
  <text x="550" y="72" text-anchor="middle" font-size="11" fill="var(--fig-warn)">瓶颈: SFU/SMEM</text>
  <line x1="496" y1="82" x2="604" y2="82" stroke="var(--fig-line)"/>
  <text x="550" y="100" text-anchor="middle" font-size="11" fill="var(--fig-ink)">TMEM + 2-CTA</text>
  <text x="550" y="118" text-anchor="middle" font-size="11" fill="var(--fig-ink)">软模拟 exp()</text>
  <text x="550" y="136" text-anchor="middle" font-size="11" fill="var(--fig-ink)">CuTeDSL 编写</text>
  <rect x="494" y="162" width="112" height="38" rx="5" fill="var(--gate-soft)"/>
  <text x="550" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">1613 TFLOPS</text>
  <text x="550" y="193" text-anchor="middle" font-size="11" fill="var(--fig-muted)">B200 71% 利用率</text>
</svg>`,
        caption: "FlashAttention 的 4 代演化就是一部微型 GPU 架构演进史：从 Ampere 到 Hopper 再到 Blackwell。"
      },
      readTip: "左侧表格下方那段「asymmetric hardware scaling（非对称硬件缩放）」是读懂 Blackwell 时代 Kernel 工程的钥匙：今后不再只是「Tensor Core 越快越好」，Softmax 里的 `exp` 也会反向拖慢整条流水线！",
      pitfall: "不要把 FA-3 / FA-4 当成老卡的免费午餐：FA-3 的核心加速依赖 Hopper 硬件特性（TMA / WGMMA / FP8），FA-4 强依赖 Blackwell 的 TMEM 与 2-CTA MMA；在 A100 上主力依然是 FA-2。"
    },
    {
      anchor: "How to use FlashAttention",
      title: "工程落地姿势：PyTorch SDPA、flash-attn 与 FA4 包怎么选？",
      badge: "实操接入 · 最短路径",
      md: "绝大多数时候你**不需要自己手调底层 API**：\n\n1. **优先零侵入路径**：现代 PyTorch 的 `torch.nn.functional.scaled_dot_product_attention` (SDPA) 会在形状、精度和 GPU 架构满足条件时**自动路由到 FlashAttention 后端**；vLLM / SGLang / TensorRT-LLM 也内置了对应的调度后端。\n2. **显式安装经典版**：需要最新特性或独立调用时，按原文执行 `pip install flash-attn --no-build-isolation`。\n3. **尝鲜 Blackwell / FA-4**：官方拆出了基于 CuTeDSL 的独立包 `flash-attn-4`（CUDA 13 推荐 `flash-attn-4[cu13]`），通过 `from flash_attn.cute import flash_attn_func` 调用。\n\n> 上线前一定要做「后端生效校验」：PyTorch SDPA 只要遇到不支持的自定义浮点 Attention Mask、头维度超限或 FP32 输入，就会**静默回退到慢速 Math 实现**，吞吐可能瞬间掉 3 倍却不报任何错！",
      readTip: "左侧这一节给出了可直接复制的安装和调用片段，注意 FA-4 的包名和导入路径与传统 `flash_attn` 不同，且版本迭代快，生产上线前务必锁版本压测。",
      pitfall: "线上最隐蔽的坑就是 **SDPA 静默回退（Silent Fallback）**：传入任意形状的加性 float mask 而非 `is_causal=True`，或者把张量留在 FP32，都会让 FlashAttention 后端被静默跳过。务必用 `torch.backends.cuda.can_use_flash_attention` 或 Nsight 验证真实命中的 Kernel 名！"
    }
  ],
  checks: [
    {
      q: "为什么分块（Tiling）做普通矩阵乘很简单，做 Attention 却必须发明 Online Softmax？",
      a: "因为矩阵乘满足加法结合律，切块算完直接累加就行；而 Softmax 的分母 $\\sum_j e^{s_{ij} - m_i}$ 依赖整行最大值 $m_i$ 与所有列之和。Online Softmax 通过只维护 $(m_i, \\ell_i)$ 并在新块到来时给旧累加项乘以修正因子 $e^{m_{\\text{old}} - m_{\\text{new}}}$，实现了逐块流式计算且数学 100% 精确。"
    },
    {
      q: "FlashAttention-4 为什么要专门用「软件模拟指数（software-emulated exponentials）」这种听起来很反直觉的技巧？",
      a: "这就是 Blackwell 架构的「非对称硬件缩放」：B200 的 Tensor Core 算矩阵乘暴涨，但 SM 内部负责算指数的特殊函数单元（SFU）吞吐没跟着暴涨。当矩阵乘飞快完成时，Softmax 里的 `exp()` 会把 SFU 堵死，因此 FA-4 改用普通指令软件近似/模拟部分指数运算来分担 SFU 压力。"
    },
    {
      q: "你给 PyTorch 模型调用了 `F.scaled_dot_product_attention`，怎么确保它真的走了 FlashAttention 而不是静默回退到慢速 $O(N^2)$ 路径？",
      a: "检查三点：① 输入为 FP16/BF16（非 FP32）且在受支持的 GPU 上；② 优先用 `is_causal=True` 而非通用浮点 Mask；③ 用 `torch.nn.attention.sdpa_kernel(SDPBackend.FLASH_ATTENTION)` 上下文管理器强制开启（不满足时直接报错而非静默回退），或通过 Profiler 确认实际触发了 flash attention kernel。"
    }
  ]
});
