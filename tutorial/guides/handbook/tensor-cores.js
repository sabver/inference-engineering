window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/gpu-architecture-fundamentals/tensor-cores.md", {
  title: "Tensor Core 揭秘：单拍矩阵瓦片 MMA、对齐陷阱与 Prefill/Decode 分化",
  enTitle: "Tensor Cores",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "从「1 个标量 FMA 算 2 FLOPs vs 1 个 4×4 瓦片 MMA 算 128 FLOPs」的几何暴击出发，再亲手拖动矩阵维度 M/N/K 和精度探针，瞬间看懂为什么 Decode 喂不饱 Tensor Core 而 Prefill/大 Batch 能吃满上千 TFLOPS。",
  tldr: "**Tensor Core** 是专为矩阵乘加 $D = A \\times B + C$ 打造的专用硬件，单条指令直接吞吐整块小矩阵瓦片（算力超标量 CUDA Core 十倍以上）。但它极其挑食：必须同时满足**精度支持、8/16 维度对齐、寄存器/SMEM 布局与足够高的算术强度**——因此它在 **Prefill 和大 Batch Decode** 称王，在 **Batch=1 Decode** 却大多在空转等 HBM！",
  crux: "把权重转成 FP16 甚至 FP8 绝不等于自动拿到 1000–2000 TFLOPS：如果矩阵维度不对齐、或者处于单请求 Decode（$M=1$，算术强度 $\\approx 1$ FLOP/B），Tensor Core 99% 的时钟周期都在「捧着空碗等显存」！",
  related: [
    { label: "第 02 章 · 算术强度与屋顶线", href: "ch/02-roofline.html" },
    { label: "第 08 章 · 量化", href: "ch/08-quantization.html" },
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 09 章 · 批处理与调度", href: "ch/09-batching.html" }
  ],
  glossary: [
    { en: "Tensor Core", zh: "张量核心", hint: "NVIDIA 专用于矩阵乘加（D = A×B + C）瓦片指令的硬件加速单元，自 Volta 架构引入。" },
    { en: "MMA (Matrix Multiply-Accumulate)", zh: "矩阵乘加指令", hint: "由整个 Warp 或 Warp 组协同发射一条指令，一次性算出小输出瓦片 D = A×B + C。" },
    { en: "Accumulator Precision", zh: "累加器精度", hint: "如输入用 FP16/BF16/FP8 做乘法，但累加结果 C/D 保留在 FP32 中，防止长求和溢出或精度丢失。" },
    { en: "Tile Fragment", zh: "瓦片寄存器碎片", hint: "一个矩阵瓦片拆散后按架构专用布局存放在同 Warp 各线程私有寄存器里的局部数据。" },
    { en: "Swizzling", zh: "共享内存地址交错重排", hint: "在 SMEM 中对矩阵瓦片下标做异或错位映射，让 Tensor Core 加载数据时彻底避开 Bank Conflict。" },
    { en: "Transformer Engine", zh: "Transformer 引擎", hint: "Hopper/Blackwell 配套软硬件协同机制，自动管理 FP8/FP4 动态缩放因子以维持高精度。" }
  ],
  heroViz: {
    type: "sliders",
    title: "Tensor Core 瓦片对齐与屋顶线吞吐探针（H100 SXM 参考模型）",
    sub: "调矩阵尺寸 M（Token 数/Batch）、N、K 与精度模式：先试试把 M 从 1（Decode）拉到 256（Prefill），再试试把 N 改成 1004（破坏 8/16 对齐）！",
    controls: [
      { id: "prec", label: "计算精度路径", options: [{ value: "fp32", label: "FP32 标量 CUDA Core (67 TF)" }, { value: "tf32", label: "TF32 Tensor Core (495 TF)" }, { value: "fp16", label: "FP16/BF16 Tensor Core (989 TF)" }, { value: "fp8", label: "FP8 Tensor Core (1979 TF)" }], value: "fp16" },
      { id: "m", label: "M 维 (Batch×Seq)", min: 1, max: 256, step: 1, value: 16, unit: "tokens" },
      { id: "n", label: "N 维 (输出通道)", min: 64, max: 4096, step: 4, value: 4096 },
      { id: "k", label: "K 维 (规约维度)", min: 64, max: 4096, step: 4, value: 4096 }
    ],
    compute: function (v) {
      var specs = {
        fp32: { name: "FP32 CUDA Core", peak: 67, bIn: 4, bOut: 4, align: 1, tM: 1, tN: 1, tK: 1, isTC: false },
        tf32: { name: "TF32 Tensor Core", peak: 495, bIn: 4, bOut: 4, align: 4, tM: 16, tN: 8, tK: 8, isTC: true },
        fp16: { name: "FP16/BF16 Tensor Core", peak: 989, bIn: 2, bOut: 2, align: 8, tM: 16, tN: 8, tK: 16, isTC: true },
        fp8:  { name: "FP8 Tensor Core", peak: 1979, bIn: 1, bOut: 2, align: 16, tM: 16, tN: 8, tK: 32, isTC: true }
      };
      var sp = specs[v.prec] || specs.fp16;
      var M = v.m, N = v.n, K = v.k;
      var hbmBW = 3.35; /* TB/s */

      var flops = 2 * M * N * K;
      var bytes = (M * K + K * N) * sp.bIn + (M * N) * sp.bOut;
      var ai = flops / bytes;

      var padM = Math.ceil(M / sp.tM) * sp.tM;
      var padN = Math.ceil(N / sp.tN) * sp.tN;
      var padK = Math.ceil(K / sp.tK) * sp.tK;
      var tileEff = (M * N * K) / (padM * padN * padK);

      var alignedNK = (N % sp.align === 0) && (K % sp.align === 0);
      var alignedM = (M % sp.align === 0);
      var alignPenalty = sp.isTC ? (alignedNK ? 1.0 : 0.78) : 1.0;

      var computeCap = sp.peak * tileEff * alignPenalty;
      var memCap = ai * hbmBW;
      var effTF = Math.min(computeCap, memCap);
      var utilPct = (effTF / sp.peak) * 100;
      var isMemBound = memCap < computeCap;

      /* FP32 CUDA baseline on same shape */
      var fp32Bytes = (M * K + K * N + M * N) * 4;
      var fp32AI = flops / fp32Bytes;
      var fp32TF = Math.min(67, fp32AI * hbmBW);
      var speedup = effTF / Math.max(0.01, fp32TF);

      var ridge = sp.peak / hbmBW;

      /* Dynamic SVG illustrating M-tile coverage & roofline gauge */
      var mMod = M % sp.tM;
      var mFillW = Math.min(220, Math.max(8, (M / padM) * 220));
      var padW = 220 - mFillW;
      var aiBarPct = Math.min(100, (ai / Math.max(1, ridge)) * 100);
      var aiX = 350 + (aiBarPct / 100) * 240;

      var svg = '<svg viewBox="0 0 640 164" role="img" aria-label="Tensor Core 瓦片填充效率与屋顶线瓶颈探针">' +
        '<rect x="16" y="12" width="608" height="140" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>' +
        /* Left panel: Tile coverage */
        '<text x="34" y="36" font-size="11" font-weight="600" fill="var(--fig-ink)">MMA 瓦片有效占比（单块 ' + sp.tM + '×' + sp.tN + '×' + sp.tK + '）</text>' +
        '<rect x="34" y="48" width="' + mFillW.toFixed(1) + '" height="36" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>' +
        (padW > 2 ? '<rect x="' + (34 + mFillW).toFixed(1) + '" y="48" width="' + padW.toFixed(1) + '" height="36" rx="5" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>' : '') +
        '<text x="144" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">有效 ' + (tileEff * 100).toFixed(1) + '%（Padding ' + ((1 - tileEff) * 100).toFixed(1) + '%）</text>' +
        '<text x="34" y="108" font-size="11" fill="' + (alignedNK ? 'var(--fig-good)' : 'var(--fig-bad)') + '">' + (sp.isTC ? ('N,K ' + sp.align + '-元素对齐：' + (alignedNK ? '满足 ✓ (16B 向量加载)' : '不满足 ✕ (触发边角掩码降速)')) : '标量逐元素执行（无瓦片要求）') + '</text>' +
        '<text x="34" y="130" font-size="11" fill="var(--fig-muted)">M=' + M + ' → 需对齐到 ' + padM + '（' + (mMod === 0 ? '无尾部浪费' : '尾部空填 ' + (padM - M) + ' 行') + '）</text>' +
        /* Divider */
        '<line x1="322" y1="26" x2="322" y2="138" stroke="var(--fig-line)"/>' +
        /* Right panel: Roofline position */
        '<text x="350" y="36" font-size="11" font-weight="600" fill="var(--fig-ink)">屋顶线位置（拐点 ' + ridge.toFixed(0) + ' FLOPs/B）</text>' +
        '<rect x="350" y="54" width="240" height="24" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>' +
        '<rect x="350" y="54" width="' + (aiBarPct * 2.4).toFixed(1) + '" height="24" rx="5" fill="' + (isMemBound ? 'var(--gate-soft)' : 'var(--done-soft)') + '" stroke="' + (isMemBound ? 'var(--fig-warn)' : 'var(--fig-good)') + '"/>' +
        '<circle cx="' + aiX.toFixed(1) + '" cy="66" r="5" fill="' + (isMemBound ? 'var(--fig-bad)' : 'var(--fig-good)') + '"/>' +
        '<text x="350" y="102" font-size="11" font-weight="600" fill="' + (isMemBound ? 'var(--fig-bad)' : 'var(--fig-good)') + '">' + (isMemBound ? 'HBM 带宽受限（Tensor Core 饥饿！）' : '算力受限（Tensor Core 真正喂饱 ✓）') + '</text>' +
        '<text x="350" y="124" font-size="11" fill="var(--fig-muted)">当前算术强度 AI = ' + ai.toFixed(1) + ' FLOPs/B</text>' +
        '</svg>';

      return {
        svg: svg,
        metrics: [
          { label: "估算有效吞吐", value: effTF.toFixed(1) + " TFLOPS", tone: isMemBound ? "warn" : "good" },
          { label: "峰值算力利用率", value: utilPct.toFixed(1) + "%", tone: utilPct >= 60 ? "good" : (utilPct >= 20 ? "warn" : "bad") },
          { label: "相对 FP32 CUDA 加速", value: speedup.toFixed(1) + "×", tone: speedup >= 5 ? "good" : "accent" },
          { label: "当前物理瓶颈", value: isMemBound ? "HBM 带宽墙" : "Tensor Core 算力", tone: isMemBound ? "bad" : "good" }
        ],
        bars: [
          { label: "Tensor Core / 算力利用率", pct: utilPct, text: effTF.toFixed(1) + " / " + sp.peak + " TF", tone: utilPct >= 60 ? "good" : "warn" },
          { label: "瓦片有效计算比（无 Padding 浪费）", pct: tileEff * 100, text: (tileEff * 100).toFixed(1) + "%", tone: tileEff >= 0.85 ? "good" : "bad" }
        ],
        verdict: isMemBound
          ? "**典型 Decode 现象（M=" + M + "）：** 算术强度仅 `" + ai.toFixed(1) + " FLOPs/B`（远低于 " + sp.name + " 拐点 `" + ridge.toFixed(0) + "`），此时就算换更强算力的 Tensor Core 也快不了；你看到的 `" + speedup.toFixed(1) + "×` 加速其实主要来自**低精度权重更省 HBM 带宽**！把 M 拉大（批处理 Batching）就能唤醒 Tensor Core！"
          : "**Tensor Core 火力全开！** 算术强度 `" + ai.toFixed(1) + " FLOPs/B` 越过屋顶线拐点，当前受算力与瓦片效率支配。" + (alignedNK ? " 维度完美对齐 16B，发挥了接近峰值的吞吐！" : " **警告**：N=" + N + " 或 K=" + K + " 不是 " + sp.align + " 的倍数，触发边角补齐与非对齐惩罚，建议对齐到 " + sp.align + " 的整数倍！")
      };
    },
    caption: "动手对比：① M=1（Decode 单请求）→ FP8 仅比 FP32 快 ~4×（纯靠省带宽）；② M=256（Prefill/大 Batch）→ FP8 飙升至 10×–25×（算力彻底解放）！"
  },
  sections: [
    {
      anchor: "Matrix instructions and tiles",
      title: "几何直观：1 条 CUDA Core 指令 vs 1 条 Tensor Core 瓦片指令差多少？",
      badge: "① 3B1B 几何暴击 · MMA",
      md: "为什么同样是做乘加，Tensor Core 能比通用 CUDA Core 快出一个数量级？看它们每发射 **1 条指令** 干的活有多大差距：\n\n- **CUDA Core（标量 FMA）**：1 个线程拿 3 个标量算 $d = a \\cdot b + c$，产出 **2 FLOPs**；\n- **Tensor Core（矩阵瓦片 MMA）**：1 个 Warp（或 Hopper 上的 Warp Group）齐发 1 条指令，直接算一整块小矩阵乘加：\n\n$$D = A \\times B + C$$\n\n哪怕只是最基础的 $4\\times 4$ 小瓦片，一次矩阵乘加就包含 $4\\times 4\\times 4 = 64$ 次乘加 = **128 FLOPs**；在 Hopper/Blackwell 上单条 WGMMA/tcgen05 指令的瓦片规模更大，指令译码和寄存器读写开销被摊薄了数十倍！\n\n业务里的大矩阵（如 $4096\\times 4096$）不可能一次塞进硬件，所以 cuBLAS / Triton 会把大矩阵切成上万个小瓦片，循环调用硬件 MMA 并把结果不断累加回 $C/D$。",
      viz: {
        type: "svg",
        title: "CUDA Core 标量 FMA vs Tensor Core 矩阵瓦片 MMA 单拍吞吐对比",
        sub: "一条标量指令只更新 1 个数字；一条 Tensor Core 指令直接吞吐整块矩阵瓦片，把控制与取指开销摊薄一个数量级。",
        svg: `<svg viewBox="0 0 640 225" role="img" aria-label="CUDA Core 标量乘加与 Tensor Core 矩阵瓦片乘加对比示意图">
  <rect x="16" y="16" width="608" height="193" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Left: CUDA Core -->
  <rect x="30" y="30" width="246" height="165" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="153" y="52" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-muted)">CUDA Core · 标量 FMA</text>
  <text x="153" y="72" text-anchor="middle" font-size="11" fill="var(--fig-ink)">d = a × b + c（单个数字）</text>

  <rect x="52" y="92" width="28" height="28" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="66" y="110" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">a</text>
  <text x="92" y="110" text-anchor="middle" font-size="12" fill="var(--fig-muted)">×</text>
  <rect x="104" y="92" width="28" height="28" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="118" y="110" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">b</text>
  <text x="144" y="110" text-anchor="middle" font-size="12" fill="var(--fig-muted)">+</text>
  <rect x="156" y="92" width="28" height="28" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="170" y="110" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">c</text>
  <text x="196" y="110" text-anchor="middle" font-size="12" fill="var(--fig-muted)">=</text>
  <rect x="208" y="92" width="32" height="28" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="224" y="110" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">d</text>

  <text x="153" y="152" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">单次算子：2 FLOPs</text>
  <text x="153" y="172" text-anchor="middle" font-size="11" fill="var(--fig-muted)">H100 FP32 峰值：67 TFLOPS</text>

  <!-- Right: Tensor Core -->
  <rect x="294" y="30" width="316" height="165" rx="8" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.6"/>
  <text x="452" y="52" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Tensor Core · 矩阵瓦片 MMA</text>
  <text x="452" y="72" text-anchor="middle" font-size="11" fill="var(--fig-ink)">D = A × B + C（整块 4×4 / 16×8×16 瓦片）</text>

  <!-- 4x4 grid A -->
  <rect x="312" y="84" width="48" height="48" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <line x1="324" y1="84" x2="324" y2="132" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="336" y1="84" x2="336" y2="132" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="348" y1="84" x2="348" y2="132" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="312" y1="96" x2="360" y2="96" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="312" y1="108" x2="360" y2="108" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="312" y1="120" x2="360" y2="120" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <text x="336" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">A (FP16)</text>

  <text x="372" y="112" text-anchor="middle" font-size="12" fill="var(--fig-muted)">×</text>

  <!-- 4x4 grid B -->
  <rect x="384" y="84" width="48" height="48" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <line x1="396" y1="84" x2="396" y2="132" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="408" y1="84" x2="408" y2="132" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="420" y1="84" x2="420" y2="132" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="384" y1="96" x2="432" y2="96" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="384" y1="108" x2="432" y2="108" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <line x1="384" y1="120" x2="432" y2="120" stroke="var(--fig-a)" stroke-opacity="0.4"/>
  <text x="408" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">B (FP16)</text>

  <text x="444" y="112" text-anchor="middle" font-size="12" fill="var(--fig-muted)">+</text>

  <!-- 4x4 grid C -->
  <rect x="456" y="84" width="48" height="48" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="480" y="112" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">C</text>
  <text x="480" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">FP32 累加</text>

  <text x="516" y="112" text-anchor="middle" font-size="12" fill="var(--fig-muted)">=</text>

  <!-- 4x4 grid D -->
  <rect x="528" y="84" width="60" height="48" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="558" y="112" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">D 瓦片</text>
  <text x="558" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">128+ FLOPs</text>

  <text x="452" y="176" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">H100 峰值：BF16 989 TF (15×) · FP8 1979 TF (30×)</text>
</svg>`,
        caption: "注意混合精度设计：A、B 用低精度（FP16/BF16/FP8）省带宽提吞吐，C/D 累加器常用 FP32 防止上千项连加溢出或精度归零。"
      },
      readTip: "读左侧本节时，留意最后对编程接口的分层说明：cuBLAS/cuBLASLt 自动调 Tensor Core；Triton 自动把块级 `tl.dot()` 编译成 Tensor Core 指令；手写 WMMA/PTX 掌控最强但也锁死单代架构。",
      pitfall: "很多初学者误以为「Tensor Core 只能算 4×4 矩阵」——4×4 是 Volta 初代的概念尺寸，现代 Ampere/Hopper/Blackwell 的指令级瓦片常见 `16×8×16`、`64×N×16` 乃至更大，且靠软件分块拼接支持任意大矩阵。"
    },
    {
      anchor: "Supported precision",
      title: "四代架构精度进化表：为什么乘法用 FP16/FP8，累加却常保 FP32？",
      badge: "② 硬件代际查表 · 混合精度",
      md: "NVIDIA 每一代旗舰都在往更低位宽推进，把 Tensor Core 吞吐不断翻倍：\n\n| GPU 架构代表 | 新增主力精度 | 工程核心意义 |\n|---|---|---|\n| **Volta (V100)** | FP16 输入 + 高精度累加 | 首次引入 Tensor Core，引爆混合精度训练 |\n| **Ampere (A100)** | **BF16**、**TF32**、INT8/INT4 | BF16 拥有和 FP32 相同的指数范围，极大减少推理溢出 |\n| **Hopper (H100/H200)** | **FP8** + WGMMA + Transformer Engine | 权重显存再砍一半、峰值算力再翻一倍（~1979 TFLOPS） |\n| **Blackwell (B200)** | **FP4 / FP6** + 第二代 Transformer Engine | 把极限低比特量化原生推上硬件高速路 |\n\n**为什么要「低精输入 + 高精累加」（如 FP16 × FP16 → FP32）？**\n原文点透了数值分析真相：**误差最容易在「连加（Accumulation）」阶段滚雪球**！做一次维度 $K=8192$ 的点积时，如果用 16 位累加器，不仅极易超过 FP16 的最大值 $65504$ 瞬间变 `NaN`，而且当累加和已经很大时，后面加进去的小数会因尾数精度不足直接被「吞掉」（Swamping）。保留 FP32 累加器既无损速度又能守住精度！",
      readTip: "左侧对「input precision vs accumulator precision」的解释非常经典，看懂它就能理解为什么模型推理框架里常出现 `compute_type=FP32`、`storage_type=BF16/FP8` 这种配置。",
      pitfall: "在 Ampere/Hopper 上拿 A100/H100 跑 FP8 模型时务必核对 Compute Capability：**A100（sm_80）没有原生 FP8 Tensor Core**！把 FP8 权重扔给 A100 要么报错、要么被迫先反量化成 FP16 再算（只能省显存带宽，吃不到 FP8 双倍算力）。"
    },
    {
      anchor: "Tile and layout requirements",
      title: "喂饱 Tensor Core 的五道门槛：为什么「改个维度」性能就会塌方？",
      badge: "③ 挑食清单 · 5 大约束",
      md: "Tensor Core 就像一台每分钟烧掉一吨燃料的火箭发动机——**供油管道有一点堵，推力立刻断崖下跌**。原文列齐了让它满血运转必须同时过关的 **5 道门槛**：\n\n1. **Shape（矩阵尺寸够填满瓦片）**：维度尽量是 **8（FP16/BF16）或 16（FP8/INT8）甚至 64/128 的倍数**；像 `N=1000` 这种边角维度会逼出 Padding、Mask 甚至回退到慢速路径（在顶部探针里亲手试过就知道！）。\n2. **Alignment（内存指针与步长对齐）**：首地址和 Leading Dimension 满足 16 字节对齐，才能发射高效向量化加载指令。\n3. **Layout（寄存器碎片与 SMEM Swizzle）**：共享内存里的瓦片常需要做 **Swizzling（地址异或交错）** 防止回读进 Tensor Core 时发生 32-Bank 冲突。\n4. **Precision（受支持的输入/累加组合）**：须与当前 GPU 代际严格匹配。\n5. **Data Supply（HBM + SMEM 供血速度跟得上）**：这也是最致命的一条——供不上数据，算力再猛也白搭！",
      readTip: "读完这五条，回头看 LLM 架构设计：为什么主流模型的 `hidden_size`、`vocab_size`（甚至刻意 pad 词表到 128256 = 128×1002！）全都是 64/128 的整数倍？全都是为了迎合 Tensor Core 的对齐与瓦片要求！",
      pitfall: "别忽视 **词表投影层（LM Head）的 `vocab_size` 对齐**：一些自定义微调加了几个特殊 Token 把词表从 `128000` 变成 `128003`，结果最后一层 GEMM 破坏了 8/16 对齐，单层延迟凭空多出一大截！加完新 Token 记得向上 Pad 到 64 或 128 的倍数。"
    },
    {
      anchor: "Why Tensor Cores are important for LLM inference",
      title: "LLM 推理的终极反转：Prefill 吃满算力，Decode 却让 Tensor Core 坐冷板凳",
      badge: "④ 推理全貌 · 量化与批处理联动",
      md: "把整本手册最核心的几条线在这节彻底拧成一股绳：\n\n1. **量化 × Tensor Core 的双重正反馈**\n   把权重和激活压成 **FP8 / INT8 / FP4**，不仅把 HBM 显存占用和搬运时间砍半，还同时把计算送上了吞吐翻倍的更高速 Tensor Core 通道——**内存侧与计算侧双重加速**！\n2. **Prefill vs Decode 的彻底分化**\n   - **Prefill（大矩阵，算术强度高）**：一次处理几百上千 Token（$M$ 很大），屋顶线稳稳落在**算力受限区**，Tensor Core 峰值 TFLOPS 直接决定 TTFT（首字延迟）！\n   - **小 Batch Decode（瘦矩阵，算术强度 $\\approx 1$）**：每步每个请求只算 1 个新 Token（$M = \\text{Batch}$ 很小），瓶颈立刻切换为 **HBM 带宽**，Tensor Core 大部分时间空转。\n   - **Continuous Batching 的物理意义**：把几十上百个用户的 Decode 请求打包拼在一起，把矩阵维度从 $M=1$ 拉高到 $M=64/128/256$——**本质就是把 Decode 重新推回 Tensor Core 的高效工作区，大幅拉高总吞吐、摊薄单 Token 成本**！",
      readTip: "结合左侧 `FAQs` 里的两道自检题（特别是「用了 FP16/FP8 会不会自动激活 Tensor Core？——NO！必须实测确认！」），把整章 GPU 架构四篇的知识彻底闭环。",
      pitfall: "用 **仅权重量化（W4A16，如 AWQ/GPTQ）** 时容易产生一个误解：它只把权重压缩到 4-bit 省下 HBM 搬运（对小 Batch Decode 奇效），算之前还是要在寄存器里反量化回 FP16 再送进 FP16 Tensor Core——所以 **W4A16 不会像 W8A8/FP8 那样把 Prefill 的 Tensor Core 峰值算力翻倍**，在大 Batch Prefill 下反量化甚至可能带来轻微额外开销！"
    }
  ],
  checks: [
    {
      q: "为什么在单请求（Batch=1）Decode 阶段，把模型从 FP16 量化到 FP8 也能提速接近 2 倍，但此时功劳其实并不主要来自 Tensor Core 的 2× 算力？",
      a: "因为 Batch=1 Decode 时矩阵乘退化成向量-矩阵乘（$M=1$），算术强度极低（远低于 H100 的屋顶线拐点），完全受 **HBM 显存带宽** 限制，Tensor Core 处于严重饥饿状态。FP8 提速 ~2× 主要是因为权重在 HBM 里体积减半、搬运时间减半；只有等到 Prefill 或大 Batch Decode 越过拐点时，FP8 Tensor Core 翻倍的 TFLOPS 才真正发威。"
    },
    {
      q: "为什么 FP16 / BF16 矩阵乘通常要配 **FP32 累加器（Accumulator）**？",
      a: "矩阵乘的规约维度 $K$ 动辄几千（如 $K=4096/8192$），误差和溢出主要发生在数千项连续求和过程中。16 位累加器动态范围和尾数精度太窄，极易溢出或吞掉小数值；用低精度做输入乘法省带宽、用 FP32 做累加器则能兼顾高吞吐与数值稳定。"
    },
    {
      q: "你在模型微调时往词表里新增了 3 个自定义特殊 Token，使 `vocab_size` 变成 `32003`，为什么性能工程师会要求你顺手把词表维度 Pad 到 `32064` 或 `32128`？",
      a: "因为 Tensor Core 指令与高效 128-bit 向量化访存要求矩阵维度满足 **8/16 乃至 64/128 的整数倍对齐**。`32003` 破坏了对齐，会导致 LM Head 的大矩阵乘触发边角掩码、额外 Padding 甚至掉出最优 Tensor Core Kernel 路径；补齐到 64/128 倍数几乎不增显存却能保住峰值速度。"
    }
  ]
});
