/* 伴读解说：How to Scale Your Model — Part 5: How to Parallelize a Transformer for Training
   诊断：Diátaxis 原理解释 (Explanation) · 主心智模型：Build-to-Understand（从单卡 OOM 逐步演进至 3D 混合并行） */
window.IEGuide.register("books/web-books/scaling-book/training.md", {
  title: "大模型训练并行演进史：从单卡爆显存到 3D 混合并行的算术边界",
  enTitle: "How to Parallelize a Transformer for Training",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 18,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "OSTEP · 通信掩盖临界点",
  modelWhy: "DP、FSDP、TP、PP 放在一起像一锅字母汤，但只要锁定同一台 70B 训练任务，从 v0 单卡爆显存起步，看每一代架构如何破除上一代的显存或通信死结，并实时对照单卡显存、通信下界与算力利用率记分牌，所有公式都会自然长出来。",
  tldr: String.raw`训练强扩展（Strong Scaling）的唯一胜负手是让跨芯通信藏进矩阵乘算力里（$T_{\text{math}} > T_{\text{comms}}$）：纯 DP 显存撑不过 $9\text{B}$，FSDP 零加价消灭冗余显存但卡在单卡批大小 $B/X > 2550/M_X$，纯 TP 止步于 $Y < M_Y F/2550$，而 **FSDP + TP 混合并行**把单卡临界批大小压低近 8 倍到 $B/N > 2550^2/(2F) \approx 100$。`,
  crux: String.raw`手里有一个 70B 参数模型（bf16 权重 140 GB + fp32 Adam 状态 560 GB = 700 GB）和固定全局 Batch（如 4M Tokens），要摊到数千张单卡仅 96 GB 的 TPU v5p 上训练：为什么每多加一倍芯片，算力没白赚，反而更容易被跨芯通信卡死？`,
  related: [
    { href: "ch/12-parallelism.html", label: "第 12 章 · 并行策略与通信开销" },
    { href: "ch/02-roofline.html", label: "第 02 章 · Roofline 屋顶线模型" },
    { href: "ch/03-memory.html", label: "第 03 章 · 显存占用拆解" },
    { href: "ch/B-formulas.html", label: "附录 B · 公式速查" }
  ],
  glossary: [
    { en: "Strong Scaling", zh: "强扩展", hint: "固定全局 Batch 大小，芯片翻倍时单步耗时成比例减半的理想扩展状态" },
    { en: "ICI Intensity (α = C / W_ici)", zh: "互联算术强度", hint: "单芯峰值算力除以双向 ICI 带宽，TPU v5p 上约为 2550 tokens/芯片" },
    { en: "FSDP / ZeRO-3", zh: "全分片数据并行", hint: "参数、梯度、优化器全沿数据轴切分，前向 AllGather 权重、反向 ReduceScatter 梯度" },
    { en: "Tensor Parallelism (TP)", zh: "张量/模型并行", hint: "权重沿 F 维切、激活沿 D 维切，块入口 AllGather、出口 ReduceScatter（位于关键路径）" },
    { en: "Critical Batch Size", zh: "临界批大小", hint: "超过该 Batch 后梯度去噪收益递减，迫使工程在固定较小 Batch 下向万卡扩展" },
    { en: "Mesh Axes (M_X, M_Y)", zh: "并行跨轴数", hint: "某并行维度占用的物理硬件轴数，占 M 根轴可把聚合环带宽近似放大 M 倍" },
    { en: "Pipeline Bubble", zh: "流水线气泡", hint: "按层切分时首尾阶段空等上下游激活或梯度导致的算力空转" },
    { en: "DCN Roofline (C / W_dcn)", zh: "跨 Pod 网卡屋顶", hint: "TPU v5p 单芯 DCN 仅 6.25 GB/s，跨 Pod 纯 DP 要求每片 ICI 域 Batch > 73,440 tokens" }
  ],
  heroViz: {
    type: "stepper",
    title: "一台 70B 训练机的五代演进（LLaMA 3-70B · Batch=4M · TPU v5p 96GB）",
    sub: "固定 D=8192、F=28672、全局 Batch=4M Tokens，逐步升级并行方案，盯紧单卡显存、通信下界与算力利用率记分牌。",
    steps: [
      {
        label: "v0 单卡 · OOM",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="v0 单卡基线：70B 模型光权重与优化器就占 700 GB，远超单张 TPU v5p 96 GB HBM 直接 OOM">
  <rect x="16" y="14" width="608" height="178" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="38" font-size="13" font-weight="600" fill="var(--fig-bad)">v0 基线：1 张 TPU v5p 塞 70B 模型 → 显存爆表 7.3 倍直接崩溃</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">单卡 HBM 上限 96 GB，但 bf16 权重 (140 GB) + fp32 Adam 状态 (560 GB) 已达 700 GB（还未算 TB 级激活！）</text>
  <!-- HBM Limit bar -->
  <text x="32" y="88" font-size="11" font-weight="600" fill="var(--fig-ink)">单卡可用 HBM</text>
  <rect x="136" y="74" width="70" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="171" y="89" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">96 GB</text>
  <line x1="206" y1="68" x2="206" y2="152" stroke="var(--fig-bad)" stroke-width="1.8" stroke-dasharray="4 3"/>
  <text x="214" y="82" font-size="11" font-weight="600" fill="var(--fig-bad)">← HBM 物理死线</text>
  <!-- Needed bar -->
  <text x="32" y="128" font-size="11" font-weight="600" fill="var(--fig-ink)">70B 静态需求</text>
  <rect x="136" y="114" width="96" height="24" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="184" y="130" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">权重 140 GB</text>
  <rect x="234" y="114" width="370" height="24" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <text x="419" y="130" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">fp32 Adam 一阶/二阶矩 560 GB（单卡溢出 604 GB!）</text>
  <text x="32" y="174" font-size="11" fill="var(--fig-muted)">单卡训练 15T Tokens 还需 435 年 —— 必须同时切分显存与扩展算力。</text>
</svg>`,
        metrics: [
          { label: "单卡静态显存", value: "700 / 96 GB", tone: "bad" },
          { label: "芯片总数", value: "1 张", tone: "warn" },
          { label: "跨芯通信", value: "0 字节", tone: "good" },
          { label: "可行状态", value: "OOM 无法启动", tone: "bad" }
        ],
        bars: [
          { label: "单卡 HBM 占用", pct: 100, text: "729% (OOM!)", tone: "bad" },
          { label: "有效算力产出", pct: 0, text: "0%", tone: "bad" }
        ],
        note: String.raw`公式记账：bf16 权重 $2\text{B/param}$ + fp32 Adam 一阶/二阶矩 $8\text{B/param}$ = **$10\text{ B/param}$**。因此单张 96 GB 芯片连 10B 模型都装不下，必须走向多卡并行。`
      },
      {
        label: "v1 纯 DP · 仍 OOM",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="v1 纯数据并行：激活沿 X 轴切分，但每张芯片仍完整复制 700 GB 权重与优化器，70B 依旧 OOM">
  <rect x="16" y="14" width="608" height="178" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="38" font-size="13" font-weight="600" fill="var(--fig-warn)">v1 纯数据并行 (DP)：In[B_X, D] · W[D, F] —— 救了激活，没救权重</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">前向零通信、反向异步 AllReduce 梯度；但权重与 Adam 在每张卡上全量复制，单卡上限仍锁死在 HBM/10 ≈ 9B</text>
  <!-- Chip 0..2 -->
  <rect x="32" y="72" width="172" height="104" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="118" y="92" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">TPU 0（分到 B/X 激活）</text>
  <rect x="44" y="100" width="148" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="118" y="116" font-size="11" fill="var(--fig-good)" text-anchor="middle">激活 1/X（大幅减压）</text>
  <rect x="44" y="130" width="148" height="34" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)"/>
  <text x="118" y="145" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">完整 W + Adam</text>
  <text x="118" y="159" font-size="11" fill="var(--fig-bad)" text-anchor="middle">700 GB 仍爆 96 GB!</text>

  <rect x="234" y="72" width="172" height="104" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="320" y="92" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">TPU 1（分到 B/X 激活）</text>
  <rect x="246" y="100" width="148" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="320" y="116" font-size="11" fill="var(--fig-good)" text-anchor="middle">激活 1/X</text>
  <rect x="246" y="130" width="148" height="34" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)"/>
  <text x="320" y="145" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">完整 W + Adam (重复!)</text>
  <text x="320" y="159" font-size="11" fill="var(--fig-bad)" text-anchor="middle">700 GB OOM!</text>

  <rect x="436" y="72" width="172" height="104" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="522" y="94" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">反向梯度同步</text>
  <text x="522" y="116" font-size="11" fill="var(--fig-ink)" text-anchor="middle">AllReduce(dW)</text>
  <text x="522" y="136" font-size="11" fill="var(--fig-muted)" text-anchor="middle">通信掩盖条件：</text>
  <text x="522" y="156" font-size="12" font-weight="600" fill="var(--fig-a)" text-anchor="middle">B/X &gt; 2550 / M_X</text>
</svg>`,
        metrics: [
          { label: "单卡静态显存", value: "仍为 700 GB", tone: "bad" },
          { label: "模型上限 (96GB)", value: "仅 ≤ 9B 参数", tone: "bad" },
          { label: "反向通信原语", value: "AllReduce(dW)", tone: "accent" },
          { label: "算力受限门槛", value: "B/X > 850 (3轴)", tone: "good" }
        ],
        bars: [
          { label: "单卡权重+Adam", pct: 100, text: "700 GB (全量冗余)", tone: "bad" },
          { label: "前向通信开销", pct: 0, text: "0 字节", tone: "good" }
        ],
        note: String.raw`纯 DP 把激活切碎了，却在每张卡上原样拷贝一份完整的权重、梯度和优化器，导致 **70B 依旧 OOM**，而且所有芯片反向同步完梯度后都在做一模一样的 Adam 更新。下一步必须把冗余的权重与优化器也切开！`
      },
      {
        label: "v2 FSDP · 显存破冰但撞通信墙",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="v2 FSDP/ZeRO-3：权重与优化器沿 X 轴全分片，显存暴降至 1.3 GB/卡，但在 8960 卡 4M Batch 下撞上 ICI 通信墙">
  <rect x="16" y="14" width="608" height="178" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="38" font-size="13" font-weight="600" fill="var(--fig-a)">v2 FSDP (ZeRO-3)：In[B_X, D] · W_in[D_X, F] · W_out[F, D_X]</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">把 DP 的 AllReduce 拆成「前向 AllGather 权重 + 反向 ReduceScatter 梯度」，总通信量不变，单卡显存暴降 X 倍！</text>
  <!-- Forward -->
  <rect x="32" y="72" width="180" height="50" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="122" y="93" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">前向：提前 AllGather_X(W)</text>
  <text x="122" y="110" font-size="11" fill="var(--fig-ink)" text-anchor="middle">算完即释放完整权重，只留 1/X</text>
  <!-- Backward -->
  <rect x="32" y="130" width="180" height="48" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="122" y="150" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">反向：ReduceScatter_X(dW)</text>
  <text x="122" y="167" font-size="11" fill="var(--fig-ink)" text-anchor="middle">各卡只更新自己 1/X 的 Adam</text>
  <!-- Bottleneck box -->
  <rect x="232" y="72" width="376" height="106" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="420" y="94" font-size="12" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">新病灶暴露：摊到 8960 卡（1 Pod）时被通信卡死！</text>
  <text x="248" y="116" font-size="11" fill="var(--fig-ink)">• 显存大捷：700 GB / 8960 = 0.08 GB/卡（加激活仅 ~1.3 GB/卡）</text>
  <text x="248" y="136" font-size="11" fill="var(--fig-ink)">• 但单卡批大小仅 B/X = 4.19M / 8960 = 468 tokens/卡</text>
  <text x="248" y="156" font-size="11" font-weight="600" fill="var(--fig-bad)">• 3 轴 FSDP 最低门槛是 2550 / 3 = 850 → 468 &lt; 850，通信压垮算力！</text>
</svg>`,
        metrics: [
          { label: "单卡总显存", value: "~1.3 GB / 96 GB", tone: "good" },
          { label: "单卡批大小 B/X", value: "468 tokens", tone: "bad" },
          { label: "3 轴 FSDP 下界", value: "850 tokens", tone: "warn" },
          { label: "瓶颈诊断", value: "ICI 通信受限", tone: "bad" }
        ],
        bars: [
          { label: "单卡 HBM 占用", pct: 2, text: "1.3 / 96 GB", tone: "good" },
          { label: "算力掩盖通信比", pct: 55, text: "468 / 850 = 0.55×", tone: "bad" }
        ],
        note: String.raw`FSDP 彻底治好了显存焦虑，且与纯 DP 的通信门槛完全一致（$B/X > 2550/M_X$）。可当全局 Batch 被缩放定律锁死在 4M、却想用整座 8960 芯 Pod 加速时，每张卡只分到 468 Token，搬运整块权重 $W$ 的时间超过矩阵乘时间，芯片近半数时间在空等通信！`
      },
      {
        label: "v3 FSDP+TP · 8× 破壁",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="v3 FSDP 加 TP 混合并行：沿 X 切 Batch 和权重 D 维，沿 Y 切权重 F 维和激活 D 维，单卡临界批大小骤降近 8 倍至 113">
  <rect x="16" y="14" width="608" height="178" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="38" font-size="13" font-weight="600" fill="var(--fig-good)">v3 FSDP(X=2048) × TP(Y=4)：互相替对方把通信包裹缩小！</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">In[B_X, D_Y] · W_in[D_X, F_Y] · W_out[F_Y, D_X] → FSDP 搬的权重缩小 Y 倍，TP 搬的激活缩小 X 倍</text>
  <!-- X axis box -->
  <rect x="32" y="72" width="272" height="58" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="168" y="93" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">X 轴（2 根物理轴 · FSDP=2048）</text>
  <text x="168" y="111" font-size="11" fill="var(--fig-ink)" text-anchor="middle">AG 权重体积 ÷ Y：4DF / (Y · M_X · W_ici)</text>
  <!-- Y axis box -->
  <rect x="336" y="72" width="272" height="58" rx="6" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <text x="472" y="93" font-size="11" font-weight="600" fill="var(--fig-c)" text-anchor="middle">Y 轴（1 根物理轴 · TP=4）</text>
  <text x="472" y="111" font-size="11" fill="var(--fig-ink)" text-anchor="middle">AG/RS 激活体积 ÷ X：4BD / (X · M_Y · W_ici)</text>
  <!-- Result banner -->
  <rect x="32" y="140" width="576" height="40" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="320" y="158" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">临界单卡批大小从 850 直降至 2550² / (2F) = 113 tokens/卡！</text>
  <text x="320" y="173" font-size="11" fill="var(--fig-ink)" text-anchor="middle">当前 468 tokens/卡 远超 113 → 两条正交轴通信完美重叠藏进 MXU 算力，满血强扩展！</text>
</svg>`,
        metrics: [
          { label: "单卡总显存", value: "~1.3 GB / 96 GB", tone: "good" },
          { label: "单卡批大小 B/N", value: "468 tokens", tone: "good" },
          { label: "混合并行下界", value: "113 tokens (↓7.5×)", tone: "good" },
          { label: "瓶颈诊断", value: "算力受限 (理想!)", tone: "good" }
        ],
        bars: [
          { label: "单卡 HBM 占用", pct: 2, text: "1.3 / 96 GB", tone: "good" },
          { label: "算力掩盖通信比", pct: 100, text: "√(468/113) ≈ 2.0× 余量", tone: "good" }
        ],
        note: String.raw`正交组合的奇迹：让 $T_{\text{FSDP}} = T_{\text{TP}}$ 平衡两条轴的通信，最优切分 $X_{\text{opt}} = \sqrt{\frac{B}{F}\frac{M_X}{M_Y}N} \approx 1618 \to 2048$（配 4 路 TP），临界批大小骤降至 $\alpha^2/(2F) = 113$，在单座 TPU v5p Pod 上稳稳跑回算力受限区！`
      },
      {
        label: "v4 3D 混合 + 跨 Pod",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="v4 万卡集群：Pod 内跑 FSDP 加 TP，跨 Pod 通过 DCN 跑纯 DP，低带宽 GPU 集群再叠 Z 轴流水线并行">
  <rect x="16" y="14" width="608" height="178" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="38" font-size="13" font-weight="600" fill="var(--fig-c)">v4 超大规模：Pod 内 2D/3D (FSDP×TP×PP) + 跨 Pod DCN 纯 DP</text>
  <text x="32" y="56" font-size="11" fill="var(--fig-muted)">跨出单 Pod 8960 卡边界后走低速以太网 DCN（6.25 GB/s/卡），靠 NIC 数量随 Pod 线性增长扛住带宽</text>
  <!-- Pod 0 -->
  <rect x="32" y="72" width="168" height="72" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="116" y="94" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">Pod 0 (8,960 芯片)</text>
  <text x="116" y="112" font-size="11" fill="var(--fig-ink)" text-anchor="middle">ICI 内: FSDP × TP</text>
  <text x="116" y="129" font-size="11" fill="var(--fig-muted)" text-anchor="middle">可选 PP 切层 L_Z</text>
  <!-- DCN link -->
  <line x1="204" y1="108" x2="254" y2="108" stroke="var(--fig-warn)" stroke-width="2" stroke-dasharray="4 2"/>
  <text x="229" y="98" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">DCN</text>
  <text x="229" y="124" font-size="11" fill="var(--fig-muted)" text-anchor="middle">DP 环</text>
  <!-- Pod 1 -->
  <rect x="258" y="72" width="168" height="72" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="342" y="94" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">Pod 1 (8,960 芯片)</text>
  <text x="342" y="112" font-size="11" fill="var(--fig-ink)" text-anchor="middle">ICI 内: FSDP × TP</text>
  <text x="342" y="129" font-size="11" fill="var(--fig-muted)" text-anchor="middle">每 Pod Batch ≥ 73.4K</text>
  <!-- PP / DualPipe box -->
  <rect x="444" y="72" width="164" height="72" rx="7" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <text x="526" y="94" font-size="11" font-weight="600" fill="var(--fig-c)" text-anchor="middle">低带宽集群加 PP</text>
  <text x="526" y="112" font-size="11" fill="var(--fig-ink)" text-anchor="middle">层间仅点对点传激活</text>
  <text x="526" y="129" font-size="11" fill="var(--fig-muted)" text-anchor="middle">微批 / DualPipe 消气泡</text>
  <!-- Bottom bar -->
  <rect x="32" y="152" width="576" height="28" rx="6" fill="var(--done-soft)"/>
  <text x="320" y="170" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">跨 Pod 铁律：只要每片 ICI 域分到的 Batch &gt; C / W_dcn = 73,440 tokens，DCN 就不会拖慢训练！</text>
</svg>`,
        metrics: [
          { label: "跨 Pod 策略", value: "DCN 纯 DP 同步", tone: "accent" },
          { label: "每 Pod 最低 Batch", value: "73,440 tokens", tone: "warn" },
          { label: "低带宽补救", value: "Pipeline (L_Z)", tone: "accent" },
          { label: "典型万卡规模", value: "2~8 Pods 线性扩", tone: "good" }
        ],
        bars: [
          { label: "DCN 带宽掩盖度", pct: 100, text: "1M / 73.4K = 13.6× 余量", tone: "good" },
          { label: "Pod 内 ICI 掩盖度", pct: 100, text: "FSDP×TP 满血", tone: "good" }
        ],
        note: String.raw`单 Pod 放不下更多算力时，把 Pod 当作超级节点做跨 Pod 纯 DP 即可——因为整座 Pod 的网卡聚合带宽随芯片数 $M$ 同步长大，门槛只需 **每 Pod Batch $> 73,440$ Tokens**（动辄百万 Token 的单 Pod Batch 轻松过关 10 倍以上）。`
      }
    ],
    caption: "整篇 60 KB 原文的核心主线就是这五步升级：每一步都是为了打破上一代撞上的硬墙（显存墙 → ICI 批大小墙 → DCN/跨机带宽墙）。"
  },
  sections: [
    {
      anchor: "What Do We Mean By Scaling?",
      title: "强扩展的本质：把所有并行方案压成一行 MLP 分片式",
      badge: "① 问题定义与统一模型",
      md: String.raw`单卡优化拼的是「HBM 带宽 vs MXU 算力」；集群缩放（**强扩展 Strong Scaling**，即固定 Batch、加芯片让步时线性缩短）拼的是「**ICI 跨芯通信 vs 单卡矩阵乘算力**」。难度在于：**芯片越多，单卡算力分到的工作量越小，能用来掩盖通信的时间窗口反而越窄**。

为了不被细节淹没，原文沿用上一章结论（短/中上下文里 MLP 占 75% 以上计算与参数），把每层 Transformer 简化为两块大矩阵乘（先忽略门控与 Attention）：
$$\text{In}[B, D] \xrightarrow{\;W_{\text{in}}[D, F]\;} \text{Tmp}[B, F] \xrightarrow{\;W_{\text{out}}[F, D]\;} \text{Out}[B, D]$$
其中 $B$ 直接表示**总 Token 批大小**（序列数 × 序列长）。四大并行策略只需看谁切在哪个硬件轴（$X, Y, Z$）就一目了然：

| 并行策略 | 一行分片语法 | 通信搬运对象 |
| :--- | :--- | :--- |
| **1. 纯 DP** | $\text{In}[B_X, D] \cdot W_{\text{in}}[D, F] \cdot W_{\text{out}}[F, D]$ | 反向 AllReduce 梯度 $dW$ |
| **2. FSDP / ZeRO-3** | $\text{In}[B_X, D] \cdot W_{\text{in}}[D_X, F] \cdot W_{\text{out}}[F, D_X]$ | 前向 AG 权重 $W$ + 反向 RS 梯度 $dW$ |
| **3. Tensor Parallel (TP)** | $\text{In}[B, D_Y] \cdot W_{\text{in}}[D, F_Y] \cdot W_{\text{out}}[F_Y, D]$ | 块前 AG 激活 + 块后 RS 激活 |
| **4. Pipeline (PP)** | $W_{\text{in}}[L_Z, D, F],\; W_{\text{out}}[L_Z, F, D]$ | 阶段边界点对点传递激活/梯度 |`,
      readTip: "左侧正文开头两张符号表务必先扫一眼：从这一章起，字母 B 不再是「序列条数」，而是「全局总 Token 数」（原 B×T），这样所有公式都清爽了一倍。",
      pitfall: "忽略门控矩阵（把 SwiGLU 3 矩阵简写为 2 矩阵）不会改变任何「算力 vs 通信」的临界比值！因为加第 3 块矩阵时，分子的矩阵乘 FLOPs 和分母的权重/激活通信（对 DP/FSDP 而言）等比例变化；但在做 TP 时要注意门控两块上投影复用同一次输入 AllGather，因此真实 SwiGLU 的 TP 临界比会比 2 矩阵略宽松约 1.5 倍（原文按保守 2 矩阵推导）。"
    },
    {
      anchor: "Data Parallelism",
      title: "v1 纯数据并行：前向零通信的甜蜜与 9B 显存死墙",
      badge: "② 演进第 1 代 · DP",
      md: String.raw`当模型能轻松装进单卡时，**纯数据并行永远是第一选择**。它把激活沿 $X$ 切分（$\text{In}[B_X, D]$）、权重完整复制到每张卡（$W[D, F]$）：
- **前向**：收缩维 $D, F$ 都没切，属于第 3 章 Case 1 —— **0 通信**！
- **反向**：求权重梯度 $dW_{\text{out}}[F,D]\{U_X\} = \text{Tmp}[B_X, F] \cdot_B d\text{Out}[B_X, D]$ 时，收缩维 $B$ 双边切在 $X$ 上（Case 3），需要两次 **AllReduce**（且不在关键路径上，可边往回算前面层边异步通信）。

#### 算力掩盖通信的精确门槛（反向单层）
- **计算耗时**（反向 4 次矩阵乘，每次 $2(B/X)DF$ FLOPs）：$T_{\text{math}} = \dfrac{8BDF}{X \cdot C}$
- **通信耗时**（2 次 bf16 权重 AllReduce，每次 $2 \times 2DF$ 字节）：$T_{\text{comms}} = \dfrac{8DF}{W_{\text{ici}}}$

令 $T_{\text{math}} > T_{\text{comms}}$，分子上的 $8DF$ 神奇约掉，只剩一条简洁铁律：
$$\frac{B}{X} > \frac{C}{W_{\text{ici}}} \equiv \alpha$$
代入 TPU v5p（$C = 4.59\times 10^{14}\text{ FLOPs/s}$，双向 $W_{\text{ici}} = 1.8\times 10^{11}\text{ B/s}$）：单轴需要 $B/X > \mathbf{2,550}$ Tokens/芯片；若把 3D 网格的 $M_X = 3$ 根轴全给 DP，带宽 $\times 3$，只需 **$B/X > 850$ Tokens/芯片**！

#### 为什么纯 DP 救不了大模型？
因为权重（bf16 = 2B）+ Adam 一阶/二阶矩（fp32 = 8B）= **$10\text{ B/param}$** 全量复制在每张卡上，单张 96 GB TPU v5p 最多只装得下 $\sim 9\text{B}$ 参数（还不算激活）。`,
      readTip: "别漏读原文里蓝色高亮框「Note [context parallelism]」：对 MLP 来说「Token 就是 Token」，因此数据并行既可以切在样本维，也可以顺延切到序列维（Context/Sequence Parallelism，配合 Ring Attention 处理跨 Token 注意力），数学上完全等价。",
      pitfall: "注意原文脚注里的 10 bytes/param 假设是「bf16 权重 + fp32 Adam 一阶矩 m + fp32 二阶矩 v」；在工程实践中，很多框架还会再存一份 fp32 master weights（主权重副本，+4B）和 bf16/fp32 梯度缓存（+2~4B），实际静态显存往往高达 16~18 bytes/param，单卡上限更低！"
    },
    {
      anchor: "Fully-Sharded Data Parallelism (FSDP)",
      title: "v2 FSDP / ZeRO-3：拆开 AllReduce 白赚显存，为何仍撞上小 Batch 墙？",
      badge: "③ 演进第 2 代 · FSDP",
      md: String.raw`纯 DP 的荒谬之处在于每张卡算完 AllReduce 后都在重复更新同一份庞大的 Adam 状态。利用第 3 章的恒等式 **$\text{AllReduce} = \text{ReduceScatter} + \text{AllGather}$**，FSDP（ZeRO-3）做了一次堪称教科书级的“免费午餐”改造：
- **平时只存 $1/X$**：权重 $W_{\text{in}}[D_X, F]$、优化器状态和梯度全部沿 $X$ 轴切分，显存直降 $X$ 倍！
- **前向**：算这一层前提前异步 $\text{AllGather}_X(W)$ 拼出完整权重，算完立刻扔掉释放显存。
- **反向**：梯度用 $\text{ReduceScatter}_X(dW)$ 规约并切回各卡，每卡只更新属于自己的 $1/X$ Adam 参数。

#### 通信真的“零加价”吗？算前向单层验证！
- $T_{\text{math}} = \dfrac{4BDF}{X \cdot C}$（前向 2 次矩阵乘）
- $T_{\text{comms}} = \dfrac{4DF}{W_{\text{ici}}}$（前向 2 次 bf16 权重 AllGather）

比值仍是 **$\dfrac{B}{X} > \dfrac{C}{W_{\text{ici}} \cdot M_X} = \dfrac{2550}{M_X}$** —— 与纯 DP 一字不差！
- **大 Batch 狂欢**：DeepSeek-V2 用 40M Token Batch，纯 3 轴 FSDP 可一口气扩到 $40\text{M}/850 \approx \mathbf{47,000}$ 张芯片（~5 座 Pod）；LLaMA 3-70B 若用 16M Batch，可扩到 18,823 卡（~2 座 Pod），50% MFU 下 **17 天**训完！
- **小 Batch 撞墙（Critical Batch Size）**：缩放定律决定训练 Batch 不能无限放大（太大梯度噪声消失、泛化变差或发散）。一旦全局 Batch 被钉死在 4M，扩到 8960 卡时 $B/X = 468 < 850$，FSDP 立刻被 ICI 通信锁喉！`,
      readTip: "左侧折叠的 FSDP 完整算法清单里，注意标着「not on critical path / ahead of time」的注释——FSDP 之所以在工程上极易跑出高 MFU，正因为你可以边算第 L 层、边预取第 L+1 层权重、边归约第 L-1 层梯度，通信不在关键路径上。",
      pitfall: "很多团队以为「ZeRO-1 / ZeRO-2 比 ZeRO-3 通信少」——原文明确指出：ZeRO-1/2/3 的总通信字节数在稳态下几乎一样（AllReduce = AG + RS；只是 ZeRO-3 若反向也重收集权重会多一次权重 AG，使反向通信从 4DF 增至 8DF，但同时反向 FLOPs 也比前向大 2 倍，算力/通信比值依然守恒！），所以显存吃紧时大可直接上 FSDP/ZeRO-3。"
    },
    {
      anchor: "Tensor Parallelism",
      title: "v3 张量并行（Megatron）：改搬激活不搬权重，为何上限锁死在 8–16 路？",
      badge: "④ 演进第 3 代 · TP",
      md: String.raw`FSDP 败在「Batch 太小时权重太大、搬权重太贵」。**张量并行（TP）**反其道而行之：**权重原地不动（按中间维 $F$ 切开），只跨卡搬运变小的激活**！

Megatron 切分最精妙之处在于两块权重一列切、一行切配对，省掉中间通信：
1. 入口 $\text{AllGather}_Y(\text{In}[B, D_Y]) \to \text{In}[B, D]$（**位于关键路径！**）
2. 乘 $W_{\text{in}}[D, F_Y]$ 得 $\text{Tmp}[B, F_Y]$（收缩维 $D$ 未切 → **0 通信**）
3. 乘 $W_{\text{out}}[F_Y, D]$ 得 $\text{Out}[B, D]\{U_Y\}$（收缩维 $F$ 双边切 → 产生部分和）
4. 出口 $\text{ReduceScatter}_Y(\text{Out}[B, D]\{U_Y\}) \to \text{Out}[B, D_Y]$（比 AllReduce 省一半！）

#### 算力掩盖通信门槛：Batch 居然从公式里消失了！
前向单层：
$$T_{\text{math}} = \frac{4BDF}{Y \cdot C}, \qquad T_{\text{comms}} = \frac{2 \cdot 2BD}{W_{\text{ici}} \cdot M_Y}$$
令 $T_{\text{math}} > T_{\text{comms}}$，两边 **$4BD$ 直接全约掉**，得到一条与批大小 $B$ 毫无关系的纯模型几何上限：
$$Y < M_Y \cdot \frac{F}{C / W_{\text{ici}}} = M_Y \cdot \frac{F}{2550}$$

**两条反直觉的硬结论**：
1. **和精度无关**：换成 int8 时，$C$ 翻倍让 $C/W$ 变成 5100，但激活通信字节也减半，两个 2 倍精准抵消！
2. **典型上限锁在 8–16 路**：LLaMA 3-70B（$F \approx 28.7\text{k}$）单轴 $Y < 11.2 \to$ 稳稳跑 **8 路 TP**，上 16 路必撞墙；Gemma-7B（$F \approx 50\text{k}$）可达 **16 路 TP**。`,
      readTip: "注意对比算法框里 TP 和 FSDP 的注释差异：FSDP 的 AG/RS 可以提前或延后异步做，而 TP 的 AG 和 RS 标着「on critical path」（在关键路径上）——必须靠第 3 章的 Collective Matmul 分块流水才能把通信藏进算力里。",
      pitfall: "别把纯 TP 用在跨机低带宽网络上！上面 8–16 路的前提是 TPU ICI 级别的超高双向带宽（180 GB/s）或 GPU 节点内 NVLink（单机 8 卡）；一旦 TP 跨越慢速网卡，C/W 飙升数十倍，TP 立刻全线崩溃。"
    },
    {
      anchor: "Combining FSDP and Tensor Parallelism",
      title: "v4 黄金混合配方：用正交轴把单卡临界批大小压低近 8 倍",
      badge: "⑤ 演进第 4 代 · 最优解推导",
      md: String.raw`单独看，FSDP 嫌 Batch 小、TP 嫌 $Y$ 不能超过 8~16。把两者沿**正交硬件轴**叠在一起（总卡数 $N = X \cdot Y$，物理轴数 $M_X + M_Y = 3$）：
$$\text{In}[B_X, D_Y] \cdot_D W_{\text{in}}[D_X, F_Y] \cdot_F W_{\text{out}}[F_Y, D_X] \longrightarrow \text{Out}[B_X, D_Y]$$

奇迹发生了——**两条轴互相替对方减肥**：
- FSDP 在 $X$ 轴搬的权重只剩 $1/Y$：$T_{\text{FSDP}} = \dfrac{4DF}{Y \cdot W_{\text{ici}} \cdot M_X} = \dfrac{4D}{W_{\text{ici}}}\cdot\dfrac{FX}{N M_X}$ （随 $X$ **线性上升**）
- TP 在 $Y$ 轴搬的激活只剩 $1/X$：$T_{\text{TP}} = \dfrac{4BD}{X \cdot W_{\text{ici}} \cdot M_Y} = \dfrac{4D}{W_{\text{ici}}}\cdot\dfrac{B}{X M_Y}$ （随 $X$ **双曲下降**）

#### 两步求出最优配比 $X_{\text{opt}}$ 与最低批大小下界
1. **让两条正交轴通信打平（$T_{\text{FSDP}} = T_{\text{TP}}$）**，使 $\max(T_{\text{FSDP}}, T_{\text{TP}})$ 取 V 字谷底：
   $$\frac{F X_{\text{opt}}}{N M_X} = \frac{B}{X_{\text{opt}} M_Y} \implies \boxed{X_{\text{opt}} = \sqrt{\frac{B}{F}\cdot\frac{M_X}{M_Y}\cdot N}}$$
   *代入原文算例*：$N=64$（4×4×4）、$B=48,000$、$F=32,768$（$M_X=2, M_Y=1$）$\implies X_{\text{opt}} \approx 13.9 \to$ 选 **$X=16$（FSDP）× $Y=4$（TP）**！
2. **代回算力掩盖条件 $T_{\text{comms}}(X_{\text{opt}}) < T_{\text{math}}$**（记 $\alpha = C/W_{\text{ici}} = 2550$）：
   $$\frac{T_{\text{math}}}{T_{\text{comms}}} = \frac{\sqrt{BF}\sqrt{M_X M_Y}}{\alpha\sqrt{N}} > 1 \implies \boxed{\frac{B}{N} > \frac{\alpha^2}{M_X M_Y F}}$$

代入 $F = 32,768,\; M_X M_Y = 2$：**$B/N > 2550^2 / (2 \times 32768) \approx \mathbf{99}$ Tokens/芯片**！对比 3 轴纯 FSDP 的 850，混合并行硬生生把最低批大小砍掉了 **8 倍以上**！`,
      viz: {
        type: "svg",
        title: "通信隐藏条件与最优切分 X_opt 几何推导图（兼三大批大小工作区）",
        sub: "左图看固定芯片数 N 时如何平衡 FSDP 与 TP 两条正交轴找到 V 字谷底 X_opt；右图看随单卡批大小 B/N 变化的三段策略切换区。",
        svg: `<svg viewBox="0 0 640 264" role="img" aria-label="左图展示 FSDP 通信随 X 上升与 TP 通信随 X 下降交于最低点 X_opt 且低于 T_math；右图展示 B/N 从小于 100 到大于 850 的三大并行区间">
  <!-- Left Panel: T_fsdp vs T_tp intersection -->
  <rect x="16" y="14" width="300" height="236" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="30" y="36" font-size="12" font-weight="600" fill="var(--fig-ink)">1. 找最优 FSDP 路数 X_opt（固定 B, N）</text>
  <!-- Axes -->
  <line x1="48" y1="210" x2="296" y2="210" stroke="var(--fig-line)" stroke-width="1.2"/>
  <line x1="48" y1="54" x2="48" y2="210" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="296" y="226" font-size="11" fill="var(--fig-muted)" text-anchor="end">FSDP 路数 X →</text>
  <text x="42" y="64" font-size="11" fill="var(--fig-muted)" text-anchor="end">耗时</text>
  <!-- T_math horizontal ceiling -->
  <line x1="48" y1="112" x2="292" y2="112" stroke="var(--fig-good)" stroke-width="2" stroke-dasharray="6 3"/>
  <text x="290" y="104" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="end">T_math 算力上限（低于此线可隐藏）</text>
  <!-- Safe green zone under T_math -->
  <rect x="116" y="112" width="112" height="98" fill="var(--done-soft)" opacity="0.5"/>
  <!-- T_fsdp rising line (x=54..288, y=200..62) -->
  <line x1="56" y1="202" x2="288" y2="68" stroke="var(--fig-a)" stroke-width="2.2"/>
  <text x="284" y="62" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="end">T_FSDP ∝ X</text>
  <!-- T_tp hyperbola falling -->
  <path d="M 64,62 Q 108,144 172,135 T 288,186" fill="none" stroke="var(--fig-c)" stroke-width="2.2"/>
  <text x="72" y="72" font-size="11" font-weight="600" fill="var(--fig-c)">T_TP ∝ 1/X</text>
  <!-- Intersection point X_opt at (172, 135) -->
  <line x1="172" y1="135" x2="172" y2="210" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="3 3"/>
  <circle cx="172" cy="135" r="5" fill="var(--fig-warn)"/>
  <text x="172" y="226" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">X_opt</text>
  <text x="172" y="156" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">最小通信谷底</text>

  <!-- Right Panel: Three regimes of B/N -->
  <rect x="328" y="14" width="296" height="236" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="342" y="36" font-size="12" font-weight="600" fill="var(--fig-ink)">2. 单卡批大小 B/N 三大工作区（TPU v5p）</text>
  <!-- Zone 1: Comms-bound wall -->
  <rect x="342" y="54" width="268" height="50" rx="6" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.4"/>
  <text x="354" y="74" font-size="11" font-weight="600" fill="var(--fig-bad)">死区：B/N &lt; α² / (2F) ≈ 100</text>
  <text x="354" y="92" font-size="11" fill="var(--fig-ink)">任何 FSDP/TP 组合皆通信受限，需减卡或增 Batch</text>
  <!-- Zone 2: Mixed sweet spot -->
  <rect x="342" y="114" width="268" height="58" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="354" y="134" font-size="11" font-weight="600" fill="var(--fig-a)">混合甜蜜区：100 &lt; B/N &lt; 850</text>
  <text x="354" y="152" font-size="11" fill="var(--fig-ink)">唯一能算力受限的方案：FSDP(X_opt) × TP(N/X_opt)</text>
  <text x="354" y="166" font-size="11" fill="var(--fig-muted)">算力/通信比随 √B 增长，LLaMA 3 万卡训练主战场</text>
  <!-- Zone 3: Pure FSDP -->
  <rect x="342" y="182" width="268" height="52" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="354" y="202" font-size="11" font-weight="600" fill="var(--fig-good)">大 Batch 舒适区：B/N &gt; 850 (3轴)</text>
  <text x="354" y="220" font-size="11" fill="var(--fig-ink)">纯 FSDP 即可全隐藏，免去 TP 关键路径复杂度</text>
</svg>`,
        caption: "记住右图这三段阈值（以 TPU v5p、F≈32K 为标尺）：100 以下撞死墙、100~850 必用 FSDP+TP、850 以上纯 FSDP 最省心。"
      },
      readTip: "左侧原文在本节末端嵌了一个交互式 Plotly 图（TPU v5p 16×16×16 切分屋顶线），能直观看到 FSDP=512 × TP=8 在 Batch=4e5 处与黑色算力线相交，而 TP≥16 在任何 Batch 下都飘在算力线之上（永不解套）。",
      pitfall: "公式里默认 X 和 Y 分别独占不同的物理网格轴（M_X + M_Y = 3，故在 3D 立方体上 M_X·M_Y 必为 2×1=2），并且两轴通信完全并行重叠！如果错误地把 FSDP 和 TP 挤到同一根物理轴上争抢带宽，这个 8 倍红利会大幅缩水。"
    },
    {
      anchor: "Pipelining",
      title: "v5 流水线并行（PP）：切层不切矩阵，低带宽 GPU 集群的救命稻草",
      badge: "⑥ 演进第 5 代 · PP",
      md: String.raw`当权重切到层维度 $W[L_Z, D_X, F_Y]$ 上，第 $i$ 组芯片只负责第 $i$ 段网络层，前向算完把激活传给下一阶段，反向算完把梯度传回上一阶段：
- **最大优势——极低通信带宽**：阶段之间只需要点对点传递薄薄一层激活 $[B_{\text{micro}}, D]$，**根本不需要高带宽全互联集合通信**！因此跨机带宽远不如 TPU ICI 的 GPU 集群极度依赖流水线并行（而拥有 8960 芯高密 ICI 的 TPU Pod 往往仅靠 FSDP+TP 就够了）。
- **最大痛点——流水线气泡（Pipeline Bubble）**：朴素执行时，阶段 0 算完前向后必须傻等整条流水线跑完所有层再传回反向梯度，利用率极低。
- **两大破泡绝技**：
  1. **微批次（Microbatching / 1F1B）**：把大 Batch 切碎成多个微批连发进管道，让各阶段尽快填满；
  2. **拆解反向 $dx$ 与 $dW$（DeepSeek-V3 DualPipe）**：把反向拆成「必须立刻传给上游的 $dx$」和「可以延后填空的 $dW$」，优先算 $dx$ 放行上游阶段、用 $dW$ 填补气泡空洞，做到近乎**零气泡**。`,
      readTip: "看左侧 DeepSeek-V3 流水线调度图（橙色前向、绿色 dL/dx、蓝色 dL/dW）：体会为什么把绿色提前、蓝色延后能把原本空转的白色气泡彻底填平。",
      pitfall: "流水线并行虽然省带宽，但引入了严峻的「显存不均衡」与「首阶段激活堆积」问题——如果微批切得太多以压低气泡，第 0 阶段必须同时在 HBM 里暂存大量尚未等到反向梯度的前向激活，极易成为整群 OOM 的木桶短板。"
    },
    {
      anchor: "Scaling Across Pods",
      title: "翻越 DCN 慢速网卡：跨 Pod 纯 DP 只需每 Pod 73,440 Tokens",
      badge: "⑦ 跨 Pod 万卡破壁",
      md: String.raw`一座 TPU v5p SuperPod 最多 8,960 张芯片（2,240 台宿主机）。想继续堆算力，就必须跨越 **DCN（数据中心以太网）** 边界。每张 TPU v5p 分摊到的全双工 DCN 带宽只有 **$6.25\text{ GB/s}$** —— 比片间 ICI 慢了将近 **29 倍**！

听起来惨不忍睹，为什么实战中跨 Pod 扩展反而非常顺滑？看通信公式里的关键因子 **$M$**（单个 ICI Pod 内的芯片数）：
$$T_{\text{math}} = \frac{8BDF}{N \cdot C}, \qquad T_{\text{comms}} = \frac{8DF}{M \cdot W_{\text{dcn}}}$$
因为每个 ICI Pod 里的每台主机都有自己的 NIC 网卡，**整座 Pod 的聚合 DCN 出口带宽随 Pod 规模 $M$ 线性放大**！令 $T_{\text{math}} > T_{\text{comms}}$，其中 $N/M$ 恰好等于 Pod 数量（记 $\text{slice} = N/M$）：
$$\frac{B}{\text{slice}} > \frac{C}{W_{\text{dcn}}} = \frac{4.59\times 10^{14}}{6.25\times 10^{9}} = \mathbf{73,440\text{ tokens / Pod}}$$

#### 拿 LLaMA 3-70B（$B = 2\text{M}$ Tokens）实战验算
- **单 Pod（8960 卡）以内**：纯 3 轴 FSDP 最多撑 $2\text{M}/850 \approx 2400$ 卡；换 FSDP+TP（门槛 $108$ tokens/卡）理论上可扩到 $2\text{M}/108 \approx 18\text{k}$ 卡（2 座 Pod）！
- **跨 2 座 Pod 走 DCN**：每座 Pod 分到 $1\text{M}$ Tokens，远超 $73,440$ 的 DCN 门槛（余量 **13.6 倍**！）；Pod 内部单卡 $1\text{M}/8960 = 111 > 108$，用 <code>FSDP=1024 × TP=8</code> 稳稳过关！`,
      readTip: "抓住这一节最反直觉的洞察：DCN 虽然单卡慢 29 倍，但跨 Pod 通信的批大小门槛是按「每座 Pod」算的（73.4K），不是按「每张芯片」算的——只要你每个 ICI 切片足够大，DCN 几乎不会成为瓶颈。",
      pitfall: "千万别把「跨 Pod DP」和「跨 Pod FSDP」混为一谈：如果跨 Pod 做 FSDP，每层前向都要经慢速 DCN 收集权重；通常做法是「Pod 内做 FSDP+TP，跨 Pod 做纯 DP 同步梯度」，或者把跨 Pod 梯度通信与多步微批累加结合起来进一步稀释 DCN 压力。"
    },
    {
      anchor: "Takeaways from LLM Training on TPUs",
      title: "全局总账记分牌：四大策略算力、通信量与屋顶阈值一表查清",
      badge: "⑧ 机器演进终极记分牌",
      md: String.raw`把整章推导浓缩进这张架构师决策查表（前向+反向单层，忽略门控，设 $X$ 为 FSDP、$Y$ 为 TP、$\alpha = C/W_{\text{ici}} = 2550$）：

| 策略 | 单层计算 FLOPs（前+反） | 单层通信字节（前+反） | 算力受限门槛（TPU v5p） |
| :--- | :--- | :--- | :--- |
| **纯 DP** | $4BDF/X + 8BDF/X$ | $0 + 8DF$ | $B/X > 2550/M_X$（且模型 $\le 9\text{B}$） |
| **FSDP (ZeRO-3)** | $4BDF/X + 8BDF/X$ | $4DF + 8DF$ | $B/X > 2550/M_X$（3 轴 $\approx 850$） |
| **纯 TP** | $4BDF/Y + 8BDF/Y$ | $4BD + 4BD$ | $Y < M_Y F / 2550$（通常 $8\sim 16$ 路） |
| **FSDP + TP** | $4BDF/(XY) + 8BDF/(XY)$ | $(\frac{4BD}{X}+\frac{4DF}{Y}) + (\frac{8BD}{X}+\frac{8DF}{Y})$ | $B/(XY) > 2550^2/(2F) \approx 100$ |
| **跨 Pod DP (DCN)** | $12BDF/N$ | 跨 Pod 反向 $8DF$ | $B/\text{Pod} > 73,440$ |

**三段式工程选型口诀**：
1. 批很大（$B/N > 850$）或模型很小 → **纯 FSDP**（跨 Pod 加 DCN DP），最简单高效；
2. 批适中（$100 < B/N < 850$）→ **FSDP($X_{\text{opt}}$) + TP($N/X_{\text{opt}}$)**，正交减负；
3. 批极小（$B/N < 100$）→ 已经撞上物理通信墙，要么砍芯片数省钱，要么增大全局 Batch（或在多机低带宽 GPU 上换用 PP）。`,
      readTip: "核对表格里 FSDP+TP 的反向通信项 (8BD/X + 8DF/Y)：里面多出来的那一半来自反向重收集权重（FSDP）和反向重新收集输入/输出梯度（TP）。",
      pitfall: "表中所有阈值都是按「理想通信-计算 100% 重叠」导出的理论下界；实战里通信同步和延迟会让真实拐点往右漂移 20%~40%，规划集群时务必留出余量，别贴着 100 的悬崖边跑。"
    },
    {
      anchor: "Some Problems to Work",
      title: "LLaMA-2 13B 综合验算与 Appendix A 反向通信速推法",
      badge: "⑨ 实战演练与附录",
      md: String.raw`用原文末的 **LLaMA-2 13B**（$L=40, D=5120, F=13824, N=K=40, H=128, V=32000$）在 TPU v5p 16×16×16（$N=4096$ 卡，总 HBM $393\text{ TB}$）、$B=3\text{M}$ Tokens（序列长 32K → 96 条序列）上走一遍完整“排雷流程”：

1. **能纯 DP 吗？—— 否（显存爆）**：参数+Adam 占 $10 \times 13\text{B} = \mathbf{130\text{ GB}} > 96\text{ GB}$，单卡装不下。
2. **能纯 FSDP 吗？—— 否（通信爆）**：
   - 显存稳稳够：每层存 3 个 FFW 输出激活约 $7.86\text{ TB}$ + $130\text{ GB} \approx 8\text{ TB} \ll 393\text{ TB}$。
   - 但 3 轴 FSDP 最低需要 $850 \times 4096 = \mathbf{3.48\text{M}} > 3\text{M}$ Tokens，撞上通信墙！
3. **换 FSDP + TP 混合并行！—— 完美过关**：
   - 混合门槛：$2550^2 / (2 \times 13824) = \mathbf{235}$ Tokens/卡；当前 $3\text{M}/4096 = \mathbf{732} \gg 235$！
   - 代入最优公式：$X_{\text{opt}} = \sqrt{\dfrac{3\times 10^6 \times 2 \times 4096}{13824}} = 1333 \to$ 取 **1024 路 FSDP × 4 路 TP**！
   - 40% MFU 单步耗时：$\dfrac{6 \times 3\times 10^6 \times 13\times 10^9}{4096 \times 4.59\times 10^{14} \times 0.4} \approx \mathbf{300\text{ ms}}$。

#### Appendix A 速记：怎么 10 秒推出任意并行方案的反向通信？
别死背反向算法清单！只要写出无分片数学式（$dW_{\text{out}} = \text{Tmp}^T d\text{Out},\; d\text{Tmp} = d\text{Out}\,W_{\text{out}}^T,\; dW_{\text{in}} = \text{In}^T d\text{Tmp},\; d\text{In} = d\text{Tmp}\,W_{\text{in}}^T$），再把前向各张量的下标直接贴上去（记住 $d\text{Out}$ 与 $\text{Out}$ 分片相同），逐条套第 3 章的 Case 1–4 规则，反向需要哪些 AG/RS 自动就蹦出来了！`,
      readTip: "左侧 Appendix A 的思想非常值得体会：正向分片方案一旦定死，反向传播所有集合通信都由链式法则 + Sharded Matmul 4 条公理唯一确定，这正是 JAX/XLA 自动微分能自动推导分布式反向通信的原理。",
      pitfall: "在 Q3 里，序列长 32K、总 Batch 3M 只有 96 条独立序列，却要做 1024 路 FSDP——这必然用到了「序列/上下文并行」（把 32K 序列本身也切开分给多张卡，相当于 96 路样本 DP × ~11 路序列并行），单靠样本维切不到 1024 路！"
    }
  ],
  checks: [
    {
      q: "为什么在 TPU v5p 上纯张量并行（TP）的上限 Y < M_Y · F / 2550 既不依赖批大小 B，也不依赖计算精度（bf16 vs int8）？",
      a: String.raw`因为 TP 的单层计算量 $T_{\text{math}} = \frac{4BDF}{YC}$ 和单层激活通信量 $T_{\text{comms}} = \frac{4BD}{W_{\text{ici}} M_Y}$ **同时正比于 $B \cdot D$**，相除时 $B$ 和 $D$ 全部消掉，只剩 $F/Y$ 与 $C/W_{\text{ici}}$ 的博弈。换成 int8 时，算力 $C$ 翻倍让 $C/W$ 翻倍，但激活传输字节也减半，分子分母的 2 倍精准抵消。`
    },
    {
      q: "FSDP 与 TP 混合并行是怎么把单卡临界批大小从 ~850 压低到 ~100 的？它们各自替对方省了什么通信？",
      a: String.raw`纯 FSDP 搬运完整权重（$4DF$），加了 $Y$ 路 TP 后权重先被切成了 $1/Y$，FSDP 通信缩为 $4DF/Y$；纯 TP 搬运完整激活（$4BD$），加了 $X$ 路 FSDP 后激活先被切成了 $1/X$，TP 通信缩为 $4BD/X$。两者沿正交轴并行重叠，平衡点 $X_{\text{opt}} = \sqrt{(B/F)(M_X/M_Y)N}$ 使最大通信耗时仅随 $\sqrt{B}$ 增长，从而把临界门槛从 $\alpha/3 \approx 850$ 压到 $\alpha^2/(2F) \approx 100$。`
    },
    {
      q: "TPU v5p 单卡 DCN 带宽只有 6.25 GB/s（比 ICI 慢近 29 倍），为什么跨 2~4 座 Pod 做数据并行反而很少卡在 DCN 上？",
      a: String.raw`因为跨 Pod 做纯 DP 时，每座 Pod 内全部 $M$ 张芯片各自的网卡共同对外并行搬运梯度，总出口带宽随 $M$ 同步放大（$T_{\text{comms}} = 8DF / (M W_{\text{dcn}})$），因此算力掩盖条件落在**整座 Pod 的批大小** $B/\text{Pod} > C/W_{\text{dcn}} = 73,440$ Tokens，而不是单卡批大小。预训练单 Pod 动辄承接 1M~4M Tokens，余量超过 10 倍。`
    },
    {
      q: "为什么 DeepSeek-V3 等大规模 GPU 集群高度依赖流水线并行（PP）和 DualPipe，而 Google TPU Pod 往往仅用 FSDP+TP 就够了？",
      a: String.raw`TPU Pod（如 v5p）内部用高密度 3D 环面 ICI 把多达 8,960 张芯片直接互联成一片高带宽域，无需切层就能靠 FSDP+TP 消化完几千张卡；而 GPU 集群通常仅在单机 8 卡（或 NVL72 机柜）内具备超高 NVLink 带宽，跨机以太网/InfiniBand 带宽骤降，这时通信量极小、只需阶段间点对点传激活的流水线并行就成了刚需，并用 DualPipe 拆分 $dx$ 与 $dW$ 消除气泡。`
    }
  ]
});
