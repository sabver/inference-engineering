/* 伴读解说：How to Scale Your Model — Part 3: Sharded Matrices and How to Multiply Them
   诊断：Diátaxis 原理解释 (Explanation) · 主心智模型：3Blue1Brown（具体切块 → 视觉数据流 → 通用公式） */
window.IEGuide.register("books/web-books/scaling-book/sharding.md", {
  title: "分片矩阵乘法与四大集合通信：一套下标看穿集群搬运账",
  enTitle: "Sharded Matrices and How to Multiply Them",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 15,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "OSTEP · 四种碰撞法则",
  modelWhy: "分布式训练最劝退的往往是满屏抽象的 MPI 原语；这篇恰恰最适合 3Blue1Brown 路径——先盯住一块 4×4 矩阵在 2×2 四张芯片上的具体切法，看清收缩维 J 是否被切碎，再把四大集合通信与耗时公式自然长出来。",
  tldr: String.raw`用命名轴记号 $A[I_X, J_Y]$ 标清「哪个逻辑维切在哪个硬件轴上」之后，所有分布式矩阵乘只分 4 种情况；只要盯紧收缩维 $J$ 的下标，就能一眼判定是否通信与选用哪种原语，且带宽受限时 AllGather / ReduceScatter 耗时 $T = \frac{V}{W_{\text{ici}}}$ **与芯片数量 $X$ 无关**。`,
  crux: String.raw`当一块权重矩阵大到单张芯片 HBM 塞不下、被迫切成 4 块分到 $2 \times 2$ 芯片网格上后，做一次矩阵乘 $A \cdot B$ 到底该「先拼全再乘」还是「各自先乘再加总」？怎么用 3 秒钟心算出跨 ICI 通信的微秒账单？`,
  related: [
    { href: "ch/12-parallelism.html", label: "第 12 章 · 并行策略与通信开销" },
    { href: "ch/F-concepts.html#c-allreduce", label: "概念卡 · AllReduce 与集合通信" },
    { href: "ch/02-roofline.html", label: "第 02 章 · Roofline 与算术强度" },
    { href: "ch/B-formulas.html", label: "附录 B · 公式速查" }
  ],
  glossary: [
    { en: "Device Mesh", zh: "设备网格", hint: "把物理芯片排成 2D/3D 逻辑阵列并命名硬件轴，如 Mesh({'X':2, 'Y':2})" },
    { en: "Sharding A[I_X, J_Y]", zh: "分片记号", hint: "下标代表该逻辑维切分到对应硬件轴；未出现的硬件轴意味着完整复制" },
    { en: "Contracting Dim", zh: "收缩维", hint: "矩阵乘 A[I,J]·B[J,K] 中被乘加消掉的公共内维 J，决定要不要通信" },
    { en: "Unreduced {U_X}", zh: "未规约态", hint: "各芯片仅持有外积部分和，必须沿 X 轴求和才得到真实结果" },
    { en: "AllGather", zh: "全收集", hint: "消除下标 [I_X, J] → [I, J]，沿环把碎片收集成每卡一份完整副本" },
    { en: "ReduceScatter", zh: "规约散射", hint: "消除 {U_X} 并引入新下标 [I, J]{U_X} → [I_X, J]，是 AllGather 的转置/导数" },
    { en: "AllToAll", zh: "全对全重排", hint: "把下标换到另一维 [I_X, J] → [I, J_X]，单轴双向环耗时仅 AllGather 的 1/4" }
  ],
  heroViz: {
    type: "stepper",
    title: "同一矩阵乘 A[4,4] · B[4,4] 的 4 种分片碰撞推演",
    sub: "固定 2×2 四张芯片（硬件轴 X=2, Y=2），点按 4 个案例观察收缩维 J 怎么触发不同的通信原语与耗时。",
    steps: [
      {
        label: "Case 1 · 零通信",
        svg: `<svg viewBox="0 0 640 225" role="img" aria-label="Case 1：收缩维 J 未切分，四张芯片零通信独立计算 2D 输出分片">
  <rect x="16" y="16" width="608" height="193" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="40" font-size="13" font-weight="600" fill="var(--fig-ink)">A[I_X, J] · B[J, K_Y] → C[I_X, K_Y]（收缩维 J 在每张卡上都完整）</text>
  <text x="32" y="58" font-size="11" fill="var(--fig-muted)">A 按行沿 X 切（沿 Y 复制），B 按列沿 Y 切（沿 X 复制），每张卡本地直接做完整内积</text>
  <!-- Matrix A -->
  <text x="86" y="84" font-size="12" font-weight="600" fill="var(--fig-a)" text-anchor="middle">A [I_X, J]</text>
  <rect x="34" y="92" width="104" height="44" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="86" y="118" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">A₀ (X=0): 行 0-1</text>
  <rect x="34" y="140" width="104" height="44" rx="4" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="86" y="166" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">A₁ (X=1): 行 2-3</text>
  <text x="158" y="144" font-size="18" font-weight="600" fill="var(--fig-muted)" text-anchor="middle">×</text>
  <!-- Matrix B -->
  <text x="234" y="84" font-size="12" font-weight="600" fill="var(--fig-c)" text-anchor="middle">B [J, K_Y]</text>
  <rect x="180" y="92" width="52" height="92" rx="4" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="206" y="135" font-size="11" font-weight="600" fill="var(--fig-c)" text-anchor="middle">B₀</text>
  <text x="206" y="152" font-size="11" fill="var(--fig-muted)" text-anchor="middle">Y=0</text>
  <rect x="236" y="92" width="52" height="92" rx="4" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="262" y="135" font-size="11" font-weight="600" fill="var(--fig-c)" text-anchor="middle">B₁</text>
  <text x="262" y="152" font-size="11" fill="var(--fig-muted)" text-anchor="middle">Y=1</text>
  <!-- Arrow -->
  <line x1="306" y1="138" x2="366" y2="138" stroke="var(--fig-good)" stroke-width="2"/>
  <polygon points="366,133 376,138 366,143" fill="var(--fig-good)"/>
  <text x="339" y="128" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">0 字节 ICI</text>
  <!-- 2x2 TPU Grid -->
  <text x="498" y="84" font-size="12" font-weight="600" fill="var(--fig-good)" text-anchor="middle">2×2 网格输出 C [I_X, K_Y]</text>
  <rect x="394" y="92" width="100" height="44" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="444" y="111" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">TPU(0,0)</text>
  <text x="444" y="127" font-size="11" fill="var(--fig-good)" text-anchor="middle">C₀₀ = A₀·B₀</text>
  <rect x="502" y="92" width="100" height="44" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="552" y="111" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">TPU(0,1)</text>
  <text x="552" y="127" font-size="11" fill="var(--fig-good)" text-anchor="middle">C₀₁ = A₀·B₁</text>
  <rect x="394" y="142" width="100" height="44" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="444" y="161" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">TPU(1,0)</text>
  <text x="444" y="177" font-size="11" fill="var(--fig-good)" text-anchor="middle">C₁₀ = A₁·B₀</text>
  <rect x="502" y="142" width="100" height="44" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="552" y="161" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">TPU(1,1)</text>
  <text x="552" y="177" font-size="11" fill="var(--fig-good)" text-anchor="middle">C₁₁ = A₁·B₁</text>
</svg>`,
        metrics: [
          { label: "收缩维 J 状态", value: "双边均未切分", tone: "good" },
          { label: "所需集合通信", value: "无（纯本地算）", tone: "good" },
          { label: "跨芯通信耗时", value: "0 μs", tone: "good" },
          { label: "输出分片形态", value: "C[I_X, K_Y]", tone: "accent" }
        ],
        note: String.raw`只要**收缩维 $J$ 没切、且 $A$ 和 $B$ 的非收缩维没撞在同一个硬件轴上**，每张芯片就天然握有算完自己那块输出所需的全部原料，直接本地做小矩阵乘，连一根 ICI 线都不必碰。`
      },
      {
        label: "Case 2 · AllGather",
        svg: `<svg viewBox="0 0 640 225" role="img" aria-label="Case 2：仅 A 切分收缩维 J，需先沿 X 轴 AllGather A 再本地计算">
  <rect x="16" y="16" width="608" height="193" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="40" font-size="13" font-weight="600" fill="var(--fig-ink)">A[I, J_X] · B[J, K] → 先 AllGather_X(A) → A[I, J] · B[J, K]</text>
  <text x="32" y="58" font-size="11" fill="var(--fig-muted)">只有 A 的收缩维 J 被切在 X 轴上，B 完整复制；先沿 X 收集拼出完整 A，再各自本地乘</text>
  <!-- Split A -->
  <text x="92" y="84" font-size="12" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">A [I, J_X] (缺半边J)</text>
  <rect x="34" y="92" width="56" height="92" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="62" y="135" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">A_L</text>
  <text x="62" y="152" font-size="11" fill="var(--fig-muted)" text-anchor="middle">X=0</text>
  <rect x="94" y="92" width="56" height="92" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="122" y="135" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">A_R</text>
  <text x="122" y="152" font-size="11" fill="var(--fig-muted)" text-anchor="middle">X=1</text>
  <!-- AllGather Arrow -->
  <line x1="162" y1="138" x2="254" y2="138" stroke="var(--fig-warn)" stroke-width="2"/>
  <polygon points="254,133 264,138 254,143" fill="var(--fig-warn)"/>
  <text x="210" y="122" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">AllGather_X</text>
  <text x="210" y="158" font-size="11" fill="var(--fig-muted)" text-anchor="middle">耗时 V_A / W_ici</text>
  <!-- Gathered A on both chips -->
  <text x="334" y="84" font-size="12" font-weight="600" fill="var(--fig-a)" text-anchor="middle">各卡均拼全 A[I, J]</text>
  <rect x="274" y="92" width="120" height="42" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="334" y="117" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">X=0: [ A_L | A_R ]</text>
  <rect x="274" y="142" width="120" height="42" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="334" y="167" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">X=1: [ A_L | A_R ]</text>
  <!-- Multiply B -->
  <text x="414" y="144" font-size="16" font-weight="600" fill="var(--fig-muted)" text-anchor="middle">·B→</text>
  <rect x="442" y="92" width="160" height="92" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="522" y="124" font-size="12" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">本地完整乘得 C[I, K]</text>
  <text x="522" y="145" font-size="11" fill="var(--fig-good)" text-anchor="middle">下标 J_X 被抹除</text>
  <text x="522" y="164" font-size="11" fill="var(--fig-muted)" text-anchor="middle">FSDP 前向搬权重正是此例</text>
</svg>`,
        metrics: [
          { label: "收缩维 J 状态", value: "仅单侧切分", tone: "warn" },
          { label: "所需集合通信", value: "AllGather_X(A)", tone: "warn" },
          { label: "带宽受限耗时", value: "V_A / W_ici", tone: "warn" },
          { label: "核心直觉", value: "抹掉一个下标", tone: "accent" }
        ],
        note: String.raw`当只有一侧在收缩维 $J$ 上被切分，各卡拿到的只是残缺行向量。典型解法是在计算前执行 $\text{AllGather}_X(A[I, J_X]) \to A[I, J]$，抹掉下标后再做本地矩阵乘。FSDP 训练里前向临时收集权重 $W_{\text{in}}[D_X, F]$ 用的就是 Case 2。`
      },
      {
        label: "Case 3 · AllReduce/RS",
        svg: `<svg viewBox="0 0 640 225" role="img" aria-label="Case 3：A 与 B 同步切分收缩维 J，先本地外积得部分和，再 AllReduce 或 ReduceScatter">
  <rect x="16" y="16" width="608" height="193" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="40" font-size="13" font-weight="600" fill="var(--fig-ink)">A[I, J_X] ·_LOCAL B[J_X, K] → C[I, K]{U_X} → AllReduce / ReduceScatter</text>
  <text x="32" y="58" font-size="11" fill="var(--fig-muted)">两矩阵的收缩维 J 同步切在 X 轴：各卡先把对应块相乘得到部分和，再跨 X 求和</text>
  <!-- Chip 0 local -->
  <rect x="32" y="78" width="188" height="50" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="126" y="99" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">X=0: A_L · B_Top = P₀</text>
  <text x="126" y="117" font-size="11" fill="var(--fig-a)" text-anchor="middle">形状完整 [I, K]，但只是前一半和</text>
  <!-- Chip 1 local -->
  <rect x="32" y="140" width="188" height="50" rx="5" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="126" y="161" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">X=1: A_R · B_Bot = P₁</text>
  <text x="126" y="179" font-size="11" fill="var(--fig-c)" text-anchor="middle">形状完整 [I, K]，但只是后一半和</text>
  <!-- Branch arrows -->
  <line x1="226" y1="103" x2="296" y2="103" stroke="var(--fig-bad)" stroke-width="2"/>
  <polygon points="296,98 306,103 296,108" fill="var(--fig-bad)"/>
  <text x="264" y="94" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">2V_C/W</text>
  <line x1="226" y1="165" x2="296" y2="165" stroke="var(--fig-good)" stroke-width="2"/>
  <polygon points="296,160 306,165 296,170" fill="var(--fig-good)"/>
  <text x="264" y="156" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">1V_C/W</text>
  <!-- Option A: AllReduce -->
  <rect x="312" y="78" width="292" height="50" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="458" y="99" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">方案 A · AllReduce_X → C[I, K]</text>
  <text x="458" y="117" font-size="11" fill="var(--fig-warn)" text-anchor="middle">每卡拿到完整 P₀+P₁（= RS + AG，2 倍耗时）</text>
  <!-- Option B: ReduceScatter -->
  <rect x="312" y="140" width="292" height="50" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="458" y="161" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">方案 B · ReduceScatter_{X,K} → C[I, K_X]</text>
  <text x="458" y="179" font-size="11" fill="var(--fig-good)" text-anchor="middle">求和同时再沿 K 切开，省一半通信（TP 标配）</text>
</svg>`,
        metrics: [
          { label: "收缩维 J 状态", value: "双边同轴切分", tone: "accent" },
          { label: "局部产物状态", value: "C[I, K]{U_X}", tone: "warn" },
          { label: "AllReduce 耗时", value: "2 · V_C / W_ici", tone: "bad" },
          { label: "ReduceScatter 耗时", value: "1 · V_C / W_ici", tone: "good" }
        ],
        note: String.raw`按矩阵外积分解 $A \cdot B = \sum_i A_{:,i} \otimes B_{i,:}$，每张卡算出的是完整形状但未求和的「部分和」$C[I,K]\{U_X\}$。如果下游本来就要分片，用 **ReduceScatter** 直接落到 $C[I, K_X]$，比 AllReduce 省一半通信时间！`
      },
      {
        label: "Case 4 · 同轴冲突",
        svg: `<svg viewBox="0 0 640 225" role="img" aria-label="Case 4：非收缩维同轴冲突 A[I_X, J] 乘 B[J, K_X]，局部只能算对角块，非对角块丢失">
  <rect x="16" y="16" width="608" height="193" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="40" font-size="13" font-weight="600" fill="var(--fig-bad)">非法分片：A[I_X, J] · B[J, K_X] ↛ C[I_X, K_X]（硬件轴 X 被“透支”两次！）</text>
  <text x="32" y="58" font-size="11" fill="var(--fig-muted)">卡 0 只有行 0 和列 0，卡 1 只有行 1 和列 1——谁也算不出交叉块 C₀₁ 和 C₁₀！</text>
  <!-- Forbidden output grid -->
  <text x="128" y="84" font-size="12" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">硬乘只会残缺成对角块</text>
  <rect x="44" y="92" width="80" height="44" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="84" y="118" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">C₀₀ (卡0有)</text>
  <rect x="130" y="92" width="80" height="44" rx="4" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="170" y="118" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">C₀₁ 缺失!</text>
  <rect x="44" y="142" width="80" height="44" rx="4" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="84" y="168" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="middle">C₁₀ 缺失!</text>
  <rect x="130" y="142" width="80" height="44" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="170" y="168" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">C₁₁ (卡1有)</text>
  <!-- Fix arrow -->
  <line x1="226" y1="138" x2="292" y2="138" stroke="var(--fig-a)" stroke-width="2"/>
  <polygon points="292,133 302,138 292,143" fill="var(--fig-a)"/>
  <text x="262" y="128" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="middle">二选一解套</text>
  <!-- Two fixes -->
  <rect x="312" y="84" width="292" height="46" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="458" y="104" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">解 1：AllGather_X(A) → A[I, J] · B[J, K_X] → C[I, K_X]</text>
  <text x="458" y="120" font-size="11" fill="var(--fig-a)" text-anchor="middle">当 A 更小（如激活比权重小）时选此路</text>
  <rect x="312" y="140" width="292" height="46" rx="5" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="458" y="160" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">解 2：AllGather_X(B) → A[I_X, J] · B[J, K] → C[I_X, K]</text>
  <text x="458" y="176" font-size="11" fill="var(--fig-c)" text-anchor="middle">当 B 更小或下游要求 C 按 I 切分时选此路</text>
</svg>`,
        metrics: [
          { label: "报错原因", value: "X 轴在输出中重复", tone: "bad" },
          { label: "丢失数据", value: "全部非对角子块", tone: "bad" },
          { label: "唯一解法", value: "先 AllGather 较小侧", tone: "warn" },
          { label: "铁律口诀", value: "一轴不可切两维", tone: "accent" }
        ],
        note: String.raw`同一个硬件网格轴 $X$ 在任何合法张量记号中最多出现一次。看到 $A[I_X, J] \cdot B[J, K_X]$ 这种「撞轴」组合，必须先 AllGather $A$ 或 $B$ 其中之一——具体收集哪边，取决于哪边字节数更小以及下一层希望输出怎样分片。`
      }
    ],
    caption: "整章的分布式线性代数其实就浓缩在这 4 个案例里：第 5 章的 DP、FSDP、TP、混合并行全是把这 4 条规则往 Transformer 权重和激活上套。"
  },
  sections: [
    {
      anchor: "Partitioning Notation and Collective Operations",
      title: "用下标说出谁切了、谁复制了：A[I_X, J_Y] 与 JAX 实景映射",
      badge: "① 具体切块 → 记号直觉",
      md: String.raw`先把集群想象成一张贴好坐标名的棋盘——**设备网格（Device Mesh）**。假设你有 4 张 TPU，排成 $2 \times 2$，横向轴叫 $X$、纵向轴叫 $Y$，记作 <code>Mesh({'X': 2, 'Y': 2})</code>。

现在拿一块全局形状（Logical Shape）为 $(4, 128)$ 的矩阵 $A$ 放到这张棋盘上，只用「给逻辑维加下标」就能唯一描述内存布局：

| 分片记号 | 含义拆解 | 单卡本地形状（2×2 网格） | 集群总份数 |
| :--- | :--- | :--- | :--- |
| $A[I, J]$ | 没写任何下标 → 全量复制 | $(4, 128)$ | 4 份（浪费 4× 显存） |
| $A[I_X, J]$ | 行沿 $X$ 切 2 份；**未提 $Y$，故沿 $Y$ 复制** | $(2, 128)$ | 2 份 |
| $A[I_X, J_Y]$ | 行沿 $X$ 切、列沿 $Y$ 切（全分片） | $(2, 64)$ | 1 份（零冗余） |
| $A[I_{XY}, J]$ | 把 $X,Y$ 展平成一根大轴，行切 4 份 | $(1, 128)$ | 1 份（下标顺序决定遍历序） |
| $A[I_X, J_X]$ | **非法！** 同一硬件轴用完即“耗尽” | — | 无意义 |

#### 用原文两道 Pop Quiz 手算验真
1. **双轴拼切一维**：<code>fp32[1024, 4096]</code> 按 $A[I_{XY}, J]$ 放到 <code>{'X': 8, 'Y': 2}</code>（16 卡）。单卡本地形状为 $[1024 / (8 \times 2), 4096] = [64, 4096]$，占显存 $4 \times 64 \times 4096 = 1\text{ MiB}$；在 H100（$3.4\text{ TB/s}$）上理论读取仅 $294\text{ ns}$（实测因启动开销更高）。
2. **隐藏复制陷阱**：<code>int8[128, 2048]</code> 按 $A[I_{XY}, J]$ 放到 3D 网格 <code>{'X': 2, 'Y': 8, 'Z': 2}</code>（32 卡）。单卡本地形状是 $[128/16, 2048] = [8, 2048] = 16\text{ KiB}$，但因为记号里**没出现 $Z$**，每个 $Z$ 平面都各有一份完整矩阵，所以全集群总显存是 $2 \times (128 \times 2048) = 512\text{ KiB}$！

#### 落回代码（JAX <code>NamedSharding</code>）
这套记号并非纸上谈兵，它和 JAX 的 <code>PartitionSpec</code> 一一对应：<code>P('X', 'Y')</code> 就是 $[I_X, J_Y]$，<code>P(None, 'Y')</code> 就是 $[I, J_Y]$。最妙的是，代码中 <code>B.shape</code> 永远返回**全局形状**，你可以像写单卡代码一样写 <code>jnp.einsum('BD,DF->BF', A, B)</code>，XLA 编译器会根据输入/输出分片自动插入通信原语；只有查 <code>B.addressable_shards</code> 时才看到单卡真实切片。`,
      readTip: "左侧原文 6 张彩色方块图把「单轴切、双轴切、扁平多轴切」对比得极直观；读代码段时重点区分 B.shape（全局逻辑视图）与 addressable_shards（单卡物理视图）。",
      pitfall: "初学者最常忘掉「未出现在下标里的网格轴 = 隐式复制」。比如在 3D 网格 {X, Y, Z} 上写 A[I_X, J_Y]，你在 Z 轴上其实存了 |Z| 份完整副本——算集群总显存或算额外重复 FLOPs 时千万别漏乘 |Z|！"
    },
    {
      anchor: "Computation With Sharded Arrays",
      title: "收缩维 J 决定通信生死：Ring AllGather 耗时为何与芯片数 X 无关？",
      badge: "② 视觉环路 → 带宽公式",
      md: String.raw`逐元素操作（ReLU、LayerNorm 的局部缩放、残差相加）只要两张张量分片对齐，就**零通信**。真正决定集群性能的是**分块矩阵乘（Block Matmul）**：

$$\begin{pmatrix} A_{00} & A_{01} \\ A_{10} & A_{11} \end{pmatrix} \cdot \begin{pmatrix} B_{00} & B_{01} \\ B_{10} & B_{11} \end{pmatrix} = \begin{pmatrix} A_{00}B_{00}+A_{01}B_{10} & A_{00}B_{01}+A_{01}B_{11} \\ A_{10}B_{00}+A_{11}B_{10} & A_{10}B_{01}+A_{11}B_{11} \end{pmatrix}$$

把上方 Hero 步进器里的 4 个 Case 记熟后，最反直觉也最核心的数学结论藏在 **Ring AllGather 的耗时推导**里：

#### 推导：为什么芯片越多，双向环 AllGather 耗时反而不变？
设总张量体积为 $V$ 字节，沿长度 $|X|$ 的双向环切分（每卡初始只拿 $V/|X|$ 字节），每张芯片双向 ICI 带宽为 $W_{\text{ici}}$：
1. 每跳（hop）同时向左右邻居各发 $V/|X|$ 字节（合计 $2V/|X|$），所以单跳时间：
   $$T_{\text{hop}} = \frac{2V}{|X| \cdot W_{\text{ici}}}$$
2. 沿双向环传遍所有芯片只需 $|X|/2$ 跳（严格说 $\lfloor |X|/2 \rfloor$ 跳），相乘后 **$|X|$ 神奇地约掉了！**
   $$T_{\text{AllGather}} = \frac{|X|}{2} \cdot \frac{2V}{|X| \cdot W_{\text{ici}}} = \frac{V}{W_{\text{ici}}}$$

芯片增多时，跳数虽然变多了，但每卡切出的包裹按同比例变小，一增一减刚好抵消——瓶颈纯粹落在**单条链路的带宽**与**总数据量 $V$** 上。

#### 两个必须补全的真实硬件修正项
1. **小包延迟墙（Latency-bound）**：每跨 1 跳有约 $T_{\min} \approx 1\,\mu\text{s}$ 的固有物理延迟。对 TPU v5e（单向 $45\text{ GB/s}$），任何小于 $45\text{ GB/s} \times 1\,\mu\text{s} = 45\text{ kB}$ 的分片都会撞上延迟墙，此时耗时重新与跳数成正比！若跨 $N_{\text{axes}}$ 根网格轴并行收集，聚合带宽放大 $N_{\text{axes}}$ 倍，完整公式为：
   $$T_{\text{total}} = \max\!\left(\frac{T_{\min}\sum_i |X_i|}{2},\; \frac{V}{W_{\text{ici}} \cdot N_{\text{axes}}}\right)$$
2. **AllReduce = ReduceScatter + AllGather**：Case 3 双边切收缩维得到未规约部分和 $C[I,K]\{U_X\}$ 后，完整求和并广播给所有人（AllReduce）可以拆成先 ReduceScatter（$V/W_{\text{ici}}$）再 AllGather（$V/W_{\text{ici}}$），因此：
   $$T_{\text{ReduceScatter}} = \frac{V}{W_{\text{ici}}}, \qquad T_{\text{AllReduce}} = \frac{2V}{W_{\text{ici}}}$$`,
      readTip: "重点看原文 Pop Quiz 2（TPU v5e 上 34 MB 的 AllGather）：理论双向环是 377 μs，但因为 TPU v5e 只有轴长达到 16 时才有首尾回环线（wraparound），长度 4 的轴只能跑 3 跳单向（560 μs，实测 680 μs）——这个细节极其真实！",
      pitfall: "别把 W_ici 的「单向」和「双向」搞混！TPU v5e/v4p 单向是 4.5e10 B/s，双向是 9e10 B/s（v5p 单向 9e10、双向 1.8e11）。用 T = V / W_ici 时必须代双向带宽且确认拓扑存在环回连接；若没有 wraparound，有效带宽直接腰斩。"
    },
    {
      anchor: "A Deeper Dive into TPU Communication Primitives",
      title: "四大原语数据流全景：AllToAll 1/4 耗时之谜、导数对偶与计算重叠",
      badge: "③ 视觉全景与深层对称性",
      md: String.raw`除了从矩阵乘里直接冒出来的 AllGather、ReduceScatter、AllReduce，大模型（尤其是 **MoE 混合专家**与序列/头维度重排）还绕不开第四个原语：**AllToAll**。

#### 1. AllToAll：把下标从一维“搬家”到另一维
$$\text{AllToAll}_{X, J}:\; A[I_X, J] \longrightarrow A[I, J_X]$$
它不把每份数据复制给所有人，而是做**分布式转置**：卡 0 的碎片里只有 1/4 留给自己、1/4 发给卡 1、1/4 发给卡 2、1/4 发给卡 3。

为什么单轴双向环上 AllToAll 只花 AllGather 的 **1/4 时间**？拆成两步直觉秒懂：
- **单向环省一半（$\times 1/2$）**：AllGather 要把整条分片传满 $N-1$ 跳，总流量正比于 $N \cdot (N-1)$；而 AllToAll 里越远的块越少，链路承载的是等差数列 $1+2+\dots+(N-1) = N(N-1)/2$，刚好省一半。
- **加上双向环再省一半（$\times 1/2$）**：对 AllGather，双向只让链路减半（$2\times$ 加速）；对 AllToAll，左右分流后每块最远只需走 $N/2$ 跳，等差数列上限减半让面积缩为 $1/4$（$4\times$ 加速）！两项比值叠加就是 $\frac{1}{2} \times \frac{2}{4} = \frac{1}{4}$。

推广到 $A \times B \times C$ 多维网格（总卡数 $N = ABC$），瓶颈由**最窄二分带宽**（切在最长轴上）决定：
$$T_{\text{AllToAll}} = \frac{V \cdot \max(A, B, C, \dots)}{4 \cdot N \cdot W_{\text{ici}}}$$

#### 2. ReduceScatter 与 AllGather 互为数学导数（反向传播自动对偶）
把广播（broadcast）和求和（reduce）写成线性算子，它们互为转置矩阵：$\text{reduce} = \text{broadcast}^T$。套上 Kronecker 积后立得：
$$\text{AllGather}^T = \text{ReduceScatter}, \qquad \text{ReduceScatter}^T = \text{AllGather}$$
这在工程上极其优雅：**前向做了 AllGather，反向传播求梯度就自动变成 ReduceScatter；前向做了 ReduceScatter，反向就自动变成 AllGather**，两者通信量完全对称！而且把 AllReduce 拆成 ReduceScatter + 延迟 AllGather，还能让激活一直保持分片态，省下海量显存。

#### 3. 集合通信矩阵乘（Collective Matmul）怎么把通信藏起来？
只要把矩阵切成小条（tile），一边算第 $k$ 块的局部矩阵乘，一边在后台沿 ICI 环把第 $k+1$ 块数据发给邻居，就能让 $T_{\text{total}} \approx \max(T_{\text{math}}, T_{\text{comms}})$ 而不是两者相加。`,
      viz: {
        type: "svg",
        title: "四大集合通信原语全景对比（以 4 张芯片组成的 1D 双向环为例）",
        sub: "盯住每张卡上颜色块的变化：谁在复制、谁在累加、谁在跨卡换位，以及对应的带宽受限耗时。",
        svg: `<svg viewBox="0 0 640 318" role="img" aria-label="四大集合通信原语对比图：AllGather、ReduceScatter、AllReduce、AllToAll 在 4 张芯片上的数据流动与耗时公式">
  <defs>
    <marker id="sb-shard-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <!-- Panel 1: AllGather -->
  <rect x="16" y="16" width="296" height="136" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="28" y="37" font-size="12" font-weight="600" fill="var(--fig-a)">1. AllGather · [I_X, J] → [I, J]</text>
  <text x="298" y="37" font-size="11" font-weight="600" fill="var(--fig-a)" text-anchor="end">V / W_ici</text>
  <text x="28" y="54" font-size="11" fill="var(--fig-muted)">每卡仅 1 块碎片 → 收集后每卡持全部 4 块</text>
  <!-- Before 4 chips -->
  <rect x="28" y="66" width="24" height="14" rx="2" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="40" y="77" font-size="11" fill="var(--fig-a)" text-anchor="middle">0</text>
  <rect x="28" y="84" width="24" height="14" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="40" y="95" font-size="11" fill="var(--fig-good)" text-anchor="middle">1</text>
  <rect x="28" y="102" width="24" height="14" rx="2" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="40" y="113" font-size="11" fill="var(--fig-warn)" text-anchor="middle">2</text>
  <rect x="28" y="120" width="24" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
  <text x="40" y="131" font-size="11" fill="var(--fig-c)" text-anchor="middle">3</text>
  <line x1="62" y1="100" x2="112" y2="100" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#sb-shard-arr)"/>
  <text x="87" y="92" font-size="11" fill="var(--fig-muted)" text-anchor="middle">消除下标</text>
  <!-- After 4 chips full -->
  <rect x="122" y="66" width="174" height="14" rx="2" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="209" y="77" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡0: [ 0 | 1 | 2 | 3 ]</text>
  <rect x="122" y="84" width="174" height="14" rx="2" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="209" y="95" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡1: [ 0 | 1 | 2 | 3 ]</text>
  <rect x="122" y="102" width="174" height="14" rx="2" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="209" y="113" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡2: [ 0 | 1 | 2 | 3 ]</text>
  <rect x="122" y="120" width="174" height="14" rx="2" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="209" y="131" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡3: [ 0 | 1 | 2 | 3 ]</text>

  <!-- Panel 2: ReduceScatter -->
  <rect x="328" y="16" width="296" height="136" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="340" y="37" font-size="12" font-weight="600" fill="var(--fig-good)">2. ReduceScatter · [I, J]{U_X} → [I_X, J]</text>
  <text x="610" y="37" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="end">V / W_ici</text>
  <text x="340" y="54" font-size="11" fill="var(--fig-muted)">每卡持 4 块部分和 → 跨卡累加并各自只留 1 块</text>
  <rect x="340" y="66" width="118" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="399" y="77" font-size="11" fill="var(--fig-muted)" text-anchor="middle">卡0: [p0|p1|p2|p3]</text>
  <rect x="340" y="84" width="118" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="399" y="95" font-size="11" fill="var(--fig-muted)" text-anchor="middle">卡1: [q0|q1|q2|q3]</text>
  <rect x="340" y="102" width="118" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="399" y="113" font-size="11" fill="var(--fig-muted)" text-anchor="middle">卡2: [r0|r1|r2|r3]</text>
  <rect x="340" y="120" width="118" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="399" y="131" font-size="11" fill="var(--fig-muted)" text-anchor="middle">卡3: [s0|s1|s2|s3]</text>
  <line x1="466" y1="100" x2="508" y2="100" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#sb-shard-arr)"/>
  <text x="487" y="92" font-size="11" fill="var(--fig-muted)" text-anchor="middle">求和切分</text>
  <rect x="518" y="66" width="92" height="14" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="564" y="77" font-size="11" fill="var(--fig-good)" text-anchor="middle">Σ 块 0</text>
  <rect x="518" y="84" width="92" height="14" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="564" y="95" font-size="11" fill="var(--fig-good)" text-anchor="middle">Σ 块 1</text>
  <rect x="518" y="102" width="92" height="14" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="564" y="113" font-size="11" fill="var(--fig-good)" text-anchor="middle">Σ 块 2</text>
  <rect x="518" y="120" width="92" height="14" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="564" y="131" font-size="11" fill="var(--fig-good)" text-anchor="middle">Σ 块 3</text>

  <!-- Panel 3: AllReduce -->
  <rect x="16" y="166" width="296" height="136" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="28" y="187" font-size="12" font-weight="600" fill="var(--fig-warn)">3. AllReduce · [I, J]{U_X} → [I, J]</text>
  <text x="298" y="187" font-size="11" font-weight="600" fill="var(--fig-bad)" text-anchor="end">2V / W_ici</text>
  <text x="28" y="204" font-size="11" fill="var(--fig-muted)">复合原语 = ReduceScatter + AllGather（2 倍代价）</text>
  <rect x="28" y="220" width="76" height="62" rx="5" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="66" y="246" font-size="11" font-weight="600" fill="var(--fig-ink)" text-anchor="middle">4 份部分和</text>
  <text x="66" y="264" font-size="11" fill="var(--fig-muted)" text-anchor="middle">{U_X}</text>
  <line x1="108" y1="251" x2="134" y2="251" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#sb-shard-arr)"/>
  <rect x="138" y="220" width="58" height="62" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="167" y="246" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="middle">RS</text>
  <text x="167" y="264" font-size="11" fill="var(--fig-muted)" text-anchor="middle">1V/W</text>
  <line x1="200" y1="251" x2="226" y2="251" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#sb-shard-arr)"/>
  <rect x="230" y="220" width="70" height="62" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="265" y="246" font-size="11" font-weight="600" fill="var(--fig-warn)" text-anchor="middle">AG→全和</text>
  <text x="265" y="264" font-size="11" fill="var(--fig-muted)" text-anchor="middle">+1V/W</text>

  <!-- Panel 4: AllToAll -->
  <rect x="328" y="166" width="296" height="136" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="340" y="187" font-size="12" font-weight="600" fill="var(--fig-c)">4. AllToAll · [I_X, J] → [I, J_X]</text>
  <text x="610" y="187" font-size="11" font-weight="600" fill="var(--fig-good)" text-anchor="end">V / (4·W_ici)</text>
  <text x="340" y="204" font-size="11" fill="var(--fig-muted)">分布式转置（MoE 路由）：只寄给目标卡，不复制</text>
  <rect x="340" y="216" width="110" height="14" rx="2" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="395" y="227" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡0: [A0|A1|A2|A3]</text>
  <rect x="340" y="234" width="110" height="14" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="395" y="245" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡1: [B0|B1|B2|B3]</text>
  <rect x="340" y="252" width="110" height="14" rx="2" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="395" y="263" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡2: [C0|C1|C2|C3]</text>
  <rect x="340" y="270" width="110" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
  <text x="395" y="281" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡3: [D0|D1|D2|D3]</text>
  <line x1="458" y1="250" x2="494" y2="250" stroke="var(--fig-c)" stroke-width="1.5" marker-end="url(#sb-shard-arr)"/>
  <text x="476" y="242" font-size="11" fill="var(--fig-c)" text-anchor="middle">转置</text>
  <rect x="502" y="216" width="110" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
  <text x="557" y="227" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡0: [A0|B0|C0|D0]</text>
  <rect x="502" y="234" width="110" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
  <text x="557" y="245" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡1: [A1|B1|C1|D1]</text>
  <rect x="502" y="252" width="110" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
  <text x="557" y="263" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡2: [A2|B2|C2|D2]</text>
  <rect x="502" y="270" width="110" height="14" rx="2" fill="var(--fig-surface)" stroke="var(--fig-c)"/>
  <text x="557" y="281" font-size="11" fill="var(--fig-ink)" text-anchor="middle">卡3: [A3|B3|C3|D3]</text>
</svg>`,
        caption: "记住 4 个相对倍率：AllToAll = 0.25×、AllGather = 1×、ReduceScatter = 1×、AllReduce = 2×（同总字节数 V、同 1D 双向环下）。"
      },
      readTip: "左侧正文里「ReduceScatter 是 AllGather 的导数」那段折叠证明非常精彩，用 n=1, p=2 的 2 维向量就能手算一遍；AllToAll 的二分带宽（bisection bandwidth）斜体旁注也是极简推导。",
      pitfall: "AllToAll 的 1/4 耗时只在「1D 双向环」且「数据均匀分布」下成立！若切在拉长的 2D 矩形网格（如 16×2）上，最长轴 max(A,B)=16 会拉大跳数；而在 MoE 实战里如果热门专家负载不均，也会打破均匀假设。"
    },
    {
      anchor: "What Have We Learned?",
      title: "速查归位：一张表背下记号、语法与两段式耗时公式",
      badge: "④ 公式与规则归位",
      md: String.raw`把整章压成开发分布式并行方案时随时翻看的速查表（设总字节数 $V$、单向/双向中取**双向**带宽 $W_{\text{ici}}$、跨轴数 $N_{\text{axes}}$）：

| 原语 | 记号变换 | 带宽受限耗时（1D 双向环） | 典型出没场景 |
| :--- | :--- | :--- | :--- |
| **AllGather** | $[I_X, J] \to [I, J]$ | $\dfrac{V}{W_{\text{ici}} \cdot N_{\text{axes}}}$ | FSDP 前向收集权重；TP 块入口收集激活 |
| **ReduceScatter** | $[I, J]\{U_X\} \to [I_X, J]$ | $\dfrac{V}{W_{\text{ici}} \cdot N_{\text{axes}}}$ | FSDP 反向梯度规约；TP 块出口规约激活 |
| **AllReduce** | $[I, J]\{U_X\} \to [I, J]$ | $\dfrac{2V}{W_{\text{ici}} \cdot N_{\text{axes}}}$ | 纯 DP 同步梯度；未做序列分片的 TP 出口 |
| **AllToAll** | $[I_X, J] \to [I, J_X]$ | $\dfrac{V}{4 \cdot W_{\text{ici}}}$（ND 见上节） | MoE 令牌路由到专家；注意力头/序列切分转换 |

**两句话防错清单**：
1. 算耗时前先查**带宽墙 vs 延迟墙**：若单跳发送量 $V/|X|$ 小于 $W_{\text{uni}} \cdot T_{\min}$（TPU v5e 上约 $45\text{ kB}$），不要代 $V/W_{\text{ici}}$，直接按跳数 $\times 1\,\mu\text{s}$ 估算。
2. 看到矩阵乘 $A \cdot B$，先问两个问题：① **收缩维 $J$ 切了吗？**（都没切 → 0 通信；切一边 → AG；切两边 → 局部乘 + AR/RS）；② **输出里有没有重复硬件轴？**（有 → 必先 AG 较小那侧）。`,
      readTip: "左侧本节末端的总结表是后续 Part 5（训练并行）和 Part 7（推理并行）反复调用的底层公理，建议对照记住。",
      pitfall: "表格里的 V 是「全量张量总字节数」（或在该通信子组内聚合出来的完整切片总字节数），不是单卡字节数！若另一个维度本来就按 Y 切分（如 [B_X, D_Y] 沿 X 做 AllGather），则每个 Y 切片各自独立通信，有效体积是 V_total / |Y|。"
    },
    {
      anchor: "Some Problems to Work",
      title: "高含金量习题精解：闲置轴白嫖、Case 2 反杀与小 Batch 选 TP",
      badge: "⑤ 实战算题通关",
      md: String.raw`原文末的 10 道题含金量极高，其中 4 道直接打通了工程直觉：

#### 1. Q2 闲置轴“白嫖”技巧（TPU v4p 4×4×4，$B=1024, D=4096$, bf16）
- 直接做 $\text{AllGather}_X([B_X, D_Y])$：只看单个 $Y$ 切片，体积是 $2BD/Y = 2\text{ MB}$，耗时 $2\text{ MB} / (90\text{ GB/s}) \approx 23\,\mu\text{s}$。
- **高手优化**：因为张量沿 $Z$ 轴本来就**完整复制**，$Z$ 轴链路全闲着！可以先**零成本丢弃部分数据**重分片为 $[B_{XZ}, D_Y]$，再同时沿 $X, Z$ 两根轴做 $\text{AllGather}_{XZ}$——带宽翻倍，耗时直接砍半到 **$11.5\,\mu\text{s}$**！这也是为什么在实践中应尽量把张量切得越细越好。

#### 2. Q4 / Q9：Case 2 一定要先 AllGather 吗？什么时候反而不如先算再 AllReduce？
计算 $X[B, D] \cdot_D Y[D_X, F] \to Z[B, F]$ 有两条路：
- **策略 1（先 AG 权重 $Y$ 再全量复制算）**：$T_1 = \max\!\left(\dfrac{2BDF}{C},\; \dfrac{2DF}{W_{\text{ici}}}\right)$
- **策略 2（把 $X$ 本地截成 $D_X$ 局部乘，再 AllReduce 输出 $Z$）**：算力除以 $X$，但要跨卡加总 $Z$，耗时 $T_2 = \max\!\left(\dfrac{2BDF}{XC},\; \dfrac{4BF}{W_{\text{ici}}}\right)$

比较两者通信项：$\frac{4BF}{W} < \frac{2DF}{W} \iff D > 2B$！也就是说，当 **Batch 很小、隐藏维 $D$ 很大**（例如推理 Decode 阶段）时，搬运巨大的权重 $Y$ 太贵，反而「各自算局部外积 + 规约小激活 $Z$」更划算！如果允许输出保留分片（用 ReduceScatter 代替 AllReduce），两种策略的通信量比值就是直观的 $M/K$（权重维 vs 输出维）。

#### 3. Q7：2×2 TPU v5e（每卡限 300 MB）跑 $D=8192, F=32768, B=128$ 的 MLP
单块权重 $W_{\text{in}}$ 就占 $2 \times 8192 \times 32768 = 536\text{ MB}$，必须切权重；而激活 <code>In</code> 仅 $2 \times 128 \times 8192 = 2\text{ MB}$。
- 若选 **FSDP**（权重沿 $XY$ 切、前向 AllGather 536 MB 权重）：通信巨贵！
- 若选 **TP**（$W_{\text{in}}[D, F_{XY}], W_{\text{out}}[F_{XY}, D]$，只 AllGather/ReduceScatter 2 MB 激活）：通信量小 **268 倍**！这提前剧透了第 5、7 章的终极规律：**小 Batch 搬激活（TP），大 Batch 搬权重（FSDP）**。`,
      readTip: "左侧 Q1–Q10 的折叠答案建议先遮住自己列一遍方程再展开核对，尤其是 Q4 和 Q7，它们正是下一章训练并行和推理并行的直接预演。",
      pitfall: "算 Q2(1) 时最容易忘记除以 |Y|：虽然全局张量是 2BD 字节，但沿 X 做 AllGather 时不同 Y 平面互不干扰、并行发生，每个 Y 平面只在搬 2BD/|Y| 字节。"
    }
  ],
  checks: [
    {
      q: "为什么在带宽受限的双向环上，把 AllGather 从 4 张芯片扩到 16 张芯片，总耗时几乎不变？什么情况下这个结论会失效？",
      a: String.raw`因为跳数从 $4/2=2$ 增到 $16/2=8$（放大 4 倍），但每卡切出来的单块大小 $V/|X|$ 同步缩小了 4 倍，单跳耗时除以 4，总时间 $\frac{|X|}{2} \cdot \frac{2V}{|X| W_{\text{ici}}} = \frac{V}{W_{\text{ici}}}$ 中 $|X|$ 完全约掉。**失效边界**：当 $V/|X|$ 小到单跳传输时间低于链路固有延迟 $T_{\min} \approx 1\,\mu\text{s}$（如 TPU v5e 小于 45 kB）时进入**延迟受限区**，耗时变为 $\frac{|X|}{2} T_{\min}$，随芯片数线性增长；另外若硬件轴没有首尾回环（wraparound），有效带宽会减半。`
    },
    {
      q: "做矩阵乘 A[I_X, J] · B[J, K_X] 为什么编译器会直接判非法？如何根据张量大小决定修复策略？",
      a: String.raw`因为输出结果想写成 $C[I_X, K_X]$，违反了「同一硬件轴在一个张量中最多出现一次」的规则。直观来看，芯片 $i$ 只持有 $A$ 的第 $i$ 行块与 $B$ 的第 $i$ 列块，只能算出 $C$ 的对角块 $C_{ii}$，所有非对角块 $C_{ij}\ (i \neq j)$ 彻底缺失。修复方法是先沿 $X$ 轴 AllGather $A$ 或 $B$ 其中之一——谁的字节数更小（以及下游更需要 $C[I, K_X]$ 还是 $C[I_X, K]$）就收集谁。`
    },
    {
      q: "为什么说 FSDP 里的「前向 AllGather + 反向 ReduceScatter」和纯 DP 里的「反向 AllReduce」总通信量一模一样？",
      a: String.raw`因为一次完整的 AllReduce 在环形拓扑上本来就是由 1 次 ReduceScatter（$V/W_{\text{ici}}$）加 1 次 AllGather（$V/W_{\text{ici}}$）拼出来的，总计 $2V/W_{\text{ici}}$；而且 ReduceScatter 与 AllGather 互为线性算子转置（导数）。FSDP 只是把这笔 $2V/W_{\text{ici}}$ 拆开：前向做 AllGather 收集权重，反向做 ReduceScatter 规约梯度，通信总量不增反能把权重与优化器显存除以 $|X|$。`
    }
  ]
});
