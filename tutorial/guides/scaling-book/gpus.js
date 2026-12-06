/* 伴读解说：How to Scale Your Model — Chapter 12: How to Think About GPUs
   体裁：Diátaxis Explanation | 主心智模型：3Blue1Brown（微架构到胖树几何）+ OSTEP 逐层破案 */
window.IEGuide.register("books/web-books/scaling-book/gpus.md", {
  title: "看懂 GPU：从 SM/Tensor Core 到 NVSwitch、Fat-Tree 与并行屋顶线",
  enTitle: "How to Think About GPUs",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 25,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "OSTEP · 带宽断崖破案",
  modelWhy: "这篇 94KB 压轴大章横跨四个物理尺度：单 SM 微架构 → 节点内 NVSwitch → 跨节点 InfiniBand 胖树 → 四大并行屋顶线。先用 3B1B 几何拆穿 1 个 SM 的四象限，再用 OSTEP 破案法沿着「NVLink → IB 带宽断崖」推演，最后连 DeepSeek-V3 和 LLaMA-3 的万卡配方都能一眼算穿。",
  tldr: String.raw`GPU 用 **百余个独立 SM + 硬件多线程 Warp** 换来远胜 TPU 的编程灵活性，但也付出了 **更小更慢的片上缓存（SMEM+不可编程 L2）** 和 **NVLink → InfiniBand 阶梯式带宽断崖** 的代价。在 H100 上，单卡访存临界批约 **295**，跨节点 DP/FSDP 临界批飙升至 **~2475 tokens/GPU**，TP 通常卡死在单节点（8 卡）内——破局之道唯有 **用 PP/EP 跨节点摊薄外层 DP**，或升级 **GB200 NVL72** 把高速域一口气扩至 72 卡。`,
  crux: String.raw`OSTEP 破案入口：为什么 H100 单卡算力高达 990 TF、节点内 NVLink 有 450 GB/s，可 LLaMA-3 16k 卡训练偏偏不敢只开 ZeRO-3，非要硬啃复杂的 8×TP + 16×PP + 128×DP？而 DeepSeek-V3 又为什么要故意只开 **2-way DP**？顺着「微架构 → 网络带宽 → 集合通信 → 并行屋顶线」逐层查案，每一步都有精确算式！`,
  related: [
    { href: "ch/05-gpu-model.html", label: "第 05 章 · GPU 架构与执行模型" },
    { href: "ch/06-kernels.html", label: "第 06 章 · Kernel 与显存层次" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · TP/PP/EP/DP 分布式并行" },
    { href: "ch/02-roofline.html", label: "第 02 章 · 屋顶线模型基础" }
  ],
  glossary: [
    { en: "SM & Subpartition", zh: "流式多处理器与 4 子分区", hint: "H100 有 132 个 SM（B200 148 个），每 SM 拆成 4 象限：各含 1 Tensor Core、32 CUDA 核与 16K 寄存器" },
    { en: "SIMT & Warp Divergence", zh: "单指令多线程与分支分化", hint: "32 线程同属一个 Warp；若走 if/else 不同分支，硬件只能串行跑两路并掩码屏蔽空闲核" },
    { en: "SMEM / TMEM / L2", zh: "共享内存 / 张量内存 / 二级缓存", hint: "SMEM 每 SM 256KB；Blackwell 新增 256KB TMEM 喂养大 TC；全卡共享 50/126MB 黑盒 L2" },
    { en: "NVLink Domain", zh: "NVLink 节点高速域", hint: "经 NVSwitch 一跳全互联的 GPU 集合：H100/B200 为 8 卡，GB200 NVL72 暴增至 72 卡" },
    { en: "SU & Fat-Tree", zh: "可扩展单元与无阻塞胖树", hint: "H100 参考集群 32 节点（256 卡）= 1 SU（8 台 Leaf IB），4 SU 接 16 台 Spine 保持满对分带宽" },
    { en: "SHARP", zh: "交换机内归约", hint: "由 NVSwitch/IB 交换机直接做求和并组播；理论 AllReduce 提速 2×，实测仅约 30%" },
    { en: "Ragged AllToAll", zh: "稀疏不规则全对全", hint: "MoE 仅将每个 token 发给 top-k 专家；但跨节点无法像 AllReduce 一样层级聚合" }
  ],
  heroViz: {
    type: "sliders",
    title: "GPU 单卡 / 多节点互联 Roofline 探针（H100 / B200 / GB200 NVL72）",
    sub: "自由切换 GPU 世代、前馈隐藏维 F、模型并行跨越节点数（如 PP 阶段数）与 MoE 稀疏度 E/k，实时看穿 HBM、节点内 TP 与跨节点 DP/FSDP 临界批！",
    caption: "必试对照：① 切 H100→B200（8卡），观察跨节点 DP 临界批为何恶化到 5625；② 再切 GB200 NVL72，看 3.6 TB/s 节点出口带宽如何把跨节点临界批骤降到 625；③ 选 H100 + 跨 8 节点（PP=8）复现 Quiz 5 Q2 的 309 tokens/GPU！",
    controls: [
      {
        id: "gpu",
        label: "GPU 硬件平台",
        value: "h100",
        options: [
          { value: "h100", label: "H100 SXM（8 卡节点 · IB 400 GB/s）" },
          { value: "b200", label: "B200 DGX（8 卡节点 · IB 仍 400 GB/s）" },
          { value: "gb200", label: "GB200 NVL72（72 卡域 · IB 3.6 TB/s）" }
        ]
      },
      { id: "ffnF", label: "FFN 隐藏维 F（LLaMA-3 70B = 28672）", min: 8192, max: 49152, step: 2048, value: 28672 },
      {
        id: "mpNodes",
        label: "内层模型并行（TP/PP/EP）跨越节点数",
        value: 1,
        options: [
          { value: 1, label: "1 节点（仅节点内 TP，不摊薄跨机 DP）" },
          { value: 2, label: "2 节点（外层 DP 带宽 ×2）" },
          { value: 8, label: "8 节点（如 PP=8，带宽 ×8）" },
          { value: 16, label: "16 节点（如 LLaMA-3 PP=16，带宽 ×16）" }
        ]
      },
      {
        id: "moeRatio",
        label: "模型稀疏度 E / k（稠密 = 1）",
        value: 1,
        options: [
          { value: 1, label: "稠密模型（E/k = 1，如 LLaMA-3）" },
          { value: 8, label: "中等 MoE（E/k = 8）" },
          { value: 32, label: "高度稀疏 MoE（E/k = 32，如 DeepSeek/OSS）" }
        ]
      }
    ],
    compute: function (v) {
      var GPUS = {
        h100:  { name: "H100 SXM",    bf16: 990,  hbmBW: 3350, nodeGpus: 8,  gpuEgress: 450, nodeEgress: 400 },
        b200:  { name: "B200 (8卡)",  bf16: 2250, hbmBW: 8000, nodeGpus: 8,  gpuEgress: 900, nodeEgress: 400 },
        gb200: { name: "GB200 NVL72", bf16: 2250, hbmBW: 8000, nodeGpus: 72, gpuEgress: 900, nodeEgress: 3600 }
      };
      var g = GPUS[v.gpu] || GPUS.h100;
      var F = v.ffnF;
      var mpNodes = v.mpNodes;
      var moe = v.moeRatio;

      var hbmCrit = (g.bf16 * 1e12) / (g.hbmBW * 1e9);
      var dpIntra = moe * (g.bf16 * 1e12) / (g.gpuEgress * 1e9);
      // Cross-node DP/FSDP effective bandwidth scales with mpNodes spanned by inner model parallelism!
      var effCrossBW = mpNodes * g.nodeEgress;
      var dpCross = moe * (g.bf16 * 1e12) / (effCrossBW * 1e9);
      var dpCrossBase = moe * (g.bf16 * 1e12) / (g.nodeEgress * 1e9);
      // Max compute-bound TP within node: Y < F * W_gpu / C
      var maxTpIntra = (F * g.gpuEgress * 1e9) / (g.bf16 * 1e12);
      var maxTpPractical = Math.min(g.nodeGpus, Math.floor(maxTpIntra));

      var logBar = function (val) {
        return Math.max(5, Math.min(100, (Math.log10(Math.max(val, 10)) / 5) * 100));
      };

      return {
        metrics: [
          { label: "单卡 HBM 临界批", value: Math.round(hbmCrit) + " tok", tone: "accent" },
          { label: "节点内最大算力受限 TP", value: maxTpIntra.toFixed(1) + "-way（域上限 " + g.nodeGpus + "）", tone: maxTpIntra >= 8 ? "good" : "warn" },
          { label: "跨节点 DP 临界批（原始）", value: Math.round(dpCrossBase).toLocaleString() + " tok/GPU", tone: dpCrossBase > 3000 ? "bad" : "warn" },
          { label: "计入跨 " + mpNodes + " 节点 MP 后", value: Math.round(dpCross).toLocaleString() + " tok/GPU", tone: dpCross <= 1024 ? "good" : dpCross <= 2600 ? "warn" : "bad" }
        ],
        bars: [
          { label: "单卡 HBM 访存临界批", pct: logBar(hbmCrit), text: Math.round(hbmCrit) + " tok", tone: "good" },
          { label: "节点内 NVLink DP 临界批", pct: logBar(dpIntra), text: Math.round(dpIntra).toLocaleString() + " tok", tone: "accent" },
          { label: "跨节点 DP（未摊薄）", pct: logBar(dpCrossBase), text: Math.round(dpCrossBase).toLocaleString() + " tok", tone: "bad" },
          { label: "跨节点 DP（跨 " + mpNodes + " 节点摊薄）", pct: logBar(dpCross), text: Math.round(dpCross).toLocaleString() + " tok", tone: dpCross <= 1024 ? "good" : "warn" }
        ],
        verdict: "**" + g.name + " 诊断：** 节点内单卡出口 **" + g.gpuEgress + " GB/s**，跨节点出口 **" + g.nodeEgress + " GB/s**。" +
          (v.gpu === "b200"
            ? "注意 **B200 8 卡陷阱**：算力暴涨 2.25× 而跨节点 IB 纹丝不动（仍 400 GB/s），原始跨机 DP 临界批恶化到 **" + Math.round(dpCrossBase).toLocaleString() + "**！"
            : v.gpu === "gb200"
              ? "**GB200 NVL72 破局**：72 卡共享 900 GB/s NVLink 域且整机柜出口达 3.6 TB/s（9× H100），跨机通信压力骤降 4×，实际瓶颈反而可能回到节点内！"
              : "H100 节点内 TP 最多稳吃约 " + maxTpPractical + "-way（单节点 8 卡），但只要用 PP/EP 跨越 **" + mpNodes + " 个节点**，外层 DP/FSDP 的有效带宽就放大 " + mpNodes + "×，把临界批压到 **" + Math.round(dpCross).toLocaleString() + " tok/GPU**。")
      };
    }
  },
  sections: [
    {
      anchor: "What Is a GPU?",
      title: "单卡微架构解剖：132 个 SM 四象限、SIMT 灵活性的代价与五级存储",
      badge: "① 芯片解剖 · GPU vs TPU 底层对决",
      md: String.raw`剥掉游戏显卡的历史外壳，现代 AI GPU（H100 / B200）和 TPU 长得惊人地相似，本质区别只有一句：**TPU 是「1~2 颗巨无霸 TensorCore」，而 GPU 是「上百个各自为战的微型 SM（Streaming Multiprocessor）」**（H100 有 **132** 个 SM，B200 有 **148** 个）。

把 1 个 H100 SM 剖开，它对称分成 **4 个子分区（Subpartition）**，每个象限配齐三件套：
- **1 个 Tensor Core（TC）**：全卡算力的绝对霸主！H100 共 <code>132 × 4 = 528</code> 个 TC，撑起 **<code>990 TFLOPs/s</code> bf16**（每个 TC 每周期约 <code>1024 FLOPs</code>，B200 约 <code>2048</code>）；而全卡 <code>132 × 4 × 32 = 16,896</code> 个 fp32 **CUDA Cores** 就算跑满 Boost 1.98 GHz（不算 FMA）也只有 **<code>33.5 TFLOPs/s</code>**——**相差 30 倍！**
- **1 个 Warp Scheduler + 32 个 CUDA Cores**：GPU 走的是 **SIMT**（单指令多线程）而非 TPU 的纯 SIMD。同一 Warp 内 32 条线程能写各自独立的 <code>if/else</code> 控制流，但一旦发生**分支分化（Warp Divergence）**，硬件只能把两路串行执行、掩码屏蔽空闲核，静默掉速！
- **超强硬件多线程隐藏延迟**：每个 SM 可同时驻留多达 **64 个 Warp**，遇到显存等待就零开销秒切别的 Warp——代价是如果每线程吃满上限 256 个 32-bit 寄存器，256 KB 寄存器堆立刻爆满，驻留 Warp 骤降到只剩 8 个！

**五级存储金字塔（也是 GPU 与 TPU 最大的分水岭）：**
1. **Registers（寄存器）**：256 KB/SM（全卡 ~33 MB），最快但按线程严格切分；
2. **SMEM / L1 缓存**：256 KB/SM（全卡 ~33 MB），可编程共享内存，喂给 TC 做矩阵乘；
3. **TMEM（Blackwell 新增）**：B200 的 TC 变大到连累加器都塞不进寄存器/SMEM（需要跨 2 个 SM 协同喂料），NVIDIA 只好在每 SM 硬加 **256 KB 专用 Tensor Memory**；
4. **L2 缓存（~50 MB H100 / 126 MB B200）**：全卡共享（物理拆成两半各 25 MB），实测单向仅 **~5.5 TB/s**（全双工约 3× HBM），**最要命的是它不可编程**——触发原文形容的「幽灵般的超距作用（spooky action at a distance）」，稍微改改访存顺序就可能把 L2 打穿；
5. **HBM（显存）**：H100 <code>80 GB @ 3.35 TB/s</code> → H200 <code>141 GB @ 4.8 TB/s</code> → B200 <code>192 GB @ 8.0 TB/s</code>。

**一表秒懂芯片级对比（H100 vs TPU v5p）与 Quiz 1 核心数字：**
- **组件映射**：<code>SM (132) ↔ TPU TensorCore (2)</code>、<code>Warp Scheduler (528) ↔ VPU slots (8)</code>、<code>SMEM (32 MB) ↔ VMEM (128 MB)</code>、<code>Tensor Core (528) ↔ MXU (8)</code>。
- **临界批高度一致**：H100 bf16 为 <code>990 / 3.35 = 295</code>，B200 为 <code>2250 / 8.0 = 281</code>，与 TPU 240 处于同一量级；fp8 算力与拐点同翻倍（590 / 562）。
- **逐元素向量算子永远死在带宽墙（Quiz 1 Q7）**：<code>fp32[N]</code> 向量相加读 8N 写 4N 做 N 次加，$\text{AI} = 1/12$，远低于 CUDA Core 拐点 <code>33.5 / 3.35 = 10</code>（有意思的是 B200 的 <code>80 / 8 = 10</code> 保持恒定！）。`,
      viz: {
        type: "svg",
        title: "H100 / B200 单卡微架构与五级存储金字塔",
        sub: "左侧：132/148 个独立 SM 共享拆分式 L2 与 HBM；右侧放大单个 SM 的 4 象限子分区结构（Blackwell 新增 TMEM）。",
        caption: "与 TPU 最核心的区别：TPU 有 128 MB 可编程超高速 VMEM（~40 TB/s），而 GPU 的 50 MB L2 仅 ~5.5 TB/s 且无法手动管控。",
        svg: `<svg viewBox="0 0 640 268" role="img" aria-label="NVIDIA H100 和 B200 单卡 SM 四象限微架构与五级存储金字塔">
  <defs>
    <marker id="gpu-sm-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>
  <!-- Left: Full GPU chip overview -->
  <rect x="18" y="18" width="244" height="232" rx="10" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="140" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">GPU 整卡（H100: 132 SM · B200: 148 SM）</text>

  <!-- Mini SM grid -->
  <g fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.1">
    <rect x="32" y="50" width="44" height="24" rx="4"/><rect x="82" y="50" width="44" height="24" rx="4"/>
    <rect x="132" y="50" width="44" height="24" rx="4"/><rect x="182" y="50" width="66" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
    <rect x="32" y="80" width="44" height="24" rx="4"/><rect x="82" y="80" width="44" height="24" rx="4"/>
    <rect x="132" y="80" width="44" height="24" rx="4"/><rect x="182" y="80" width="66" height="24" rx="4"/>
  </g>
  <g text-anchor="middle" font-size="11" fill="var(--fig-ink)">
    <text x="54" y="66">SM 0</text><text x="104" y="66">SM 1</text><text x="154" y="66">SM 2</text>
    <text x="215" y="66" font-weight="600" fill="var(--fig-good)">SM 放大 →</text>
    <text x="54" y="96">SM …</text><text x="104" y="96">SM …</text><text x="154" y="96">SM …</text><text x="215" y="96">SM 131</text>
  </g>

  <!-- Split L2 Cache -->
  <line x1="140" y1="106" x2="140" y2="128" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#gpu-sm-arr)"/>
  <rect x="32" y="132" width="102" height="38" rx="6" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <rect x="146" y="132" width="102" height="38" rx="6" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <text x="83" y="150" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">L2 左半</text>
  <text x="83" y="164" text-anchor="middle" font-size="11" fill="var(--fig-muted)">25 MB</text>
  <text x="197" y="150" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">L2 右半</text>
  <text x="197" y="164" text-anchor="middle" font-size="11" fill="var(--fig-muted)">~5.5 TB/s 黑盒</text>

  <!-- HBM -->
  <line x1="140" y1="172" x2="140" y2="194" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#gpu-sm-arr)"/>
  <rect x="32" y="198" width="216" height="40" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.6"/>
  <text x="140" y="216" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">HBM（主显存）</text>
  <text x="140" y="232" text-anchor="middle" font-size="11" fill="var(--fig-warn)">H100: 80GB@3.35TB/s · B200: 192GB@8TB/s</text>

  <!-- Connector from highlighted SM to right zoom box -->
  <line x1="250" y1="62" x2="288" y2="62" stroke="var(--fig-good)" stroke-width="1.8" stroke-dasharray="4 3"/>

  <!-- Right: Zoom into 1 SM -->
  <rect x="290" y="18" width="332" height="232" rx="10" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.6"/>
  <text x="456" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">单个 SM 内部：4 个对称子分区（Subpartitions）</text>

  <!-- 4 Subpartitions (2x2) -->
  <rect x="304" y="48" width="146" height="62" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="377" y="64" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">子分区 0（Warp 调度器）</text>
  <text x="377" y="81" text-anchor="middle" font-size="11" fill="var(--fig-a)">1× Tensor Core (主力)</text>
  <text x="377" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">32 CUDA 核 · 16K 寄存器</text>

  <rect x="462" y="48" width="146" height="62" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="535" y="64" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">子分区 1（Warp 调度器）</text>
  <text x="535" y="81" text-anchor="middle" font-size="11" fill="var(--fig-a)">1× Tensor Core</text>
  <text x="535" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">32 CUDA 核 · 16K 寄存器</text>

  <rect x="304" y="118" width="146" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="377" y="137" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">子分区 2</text>
  <text x="377" y="153" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TC + 32 CUDA + 64KB 寄存器</text>

  <rect x="462" y="118" width="146" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="535" y="137" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">子分区 3</text>
  <text x="535" y="153" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TC + 32 CUDA + 64KB 寄存器</text>

  <!-- Shared SMEM + TMEM -->
  <rect x="304" y="172" width="176" height="32" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="392" y="192" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">SMEM / L1：256 KB / SM</text>

  <rect x="488" y="172" width="120" height="32" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="4 2"/>
  <text x="548" y="192" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">TMEM 256KB (B200)</text>

  <text x="456" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">全 SM 寄存器总计 256 KB · 最多 64 个常驻 Warp 轮转遮蔽访存延迟</text>
  <text x="456" y="241" text-anchor="middle" font-size="11" fill="var(--fig-b)">代价：任意两 SM 虽独立执行，却仍会被共享 L2 的容量与一致性牵制</text>
</svg>`
      },
      readTip: "左侧的 7 道 Quiz 1 题全是最硬核的手算训练（特别是 Q2 的 FMA 双倍口径、Q6 用 80 TFLOPs 反推 B200 液冷主频 ~2.1 GHz、Q7 的 fp32 add 实测 vs 理论）。对照着扫一遍，你以后看任何显卡发布会都不会被 marketing 数字唬住。",
      pitfall: "NVIDIA 规格表爱用 FMA（一次乘加记 2 FLOPs）把 CUDA Core 向量算力写翻倍（例如 H100 标 67 TFLOPs，其实纯加法只有 33.5 TFLOPs），同时还会在 Tensor Core 上标 2:4 稀疏翻倍值——两处水分都要会挤干。"
    },
    {
      anchor: "Networking",
      title: "节点内互联：NVLink 全双工带宽与 NVSwitch 满对分账本",
      badge: "② 节点内高速域 · 一跳全互联",
      md: String.raw`如果说单卡微架构上 GPU 和 TPU 正在趋同，那**集群互联就是两者分道扬镳的最大战场**。

GPU 的第一层网络叫 **Node（节点 / NVLink 域）**：通常由 **8 张 GPU** 组成（GB200 NVL72 扩大到 **72 张**），每张 GPU 通过超高速、低协议开销的 **NVLink** 连到几颗巨型 **NVSwitch** 交换芯片上，实现任意两卡之间**一跳直达、全带宽无阻塞**。

以最经典的 **8×H100 节点（NVLink 4.0 + 4 颗 NVSwitch 3.0）** 为例，亲手核对 Quiz 2 的三笔账：
1. **单卡出口带宽**：每张 H100 有 **18 条** NVLink 4.0 链路（按 <code>5 + 4 + 4 + 5</code> 接到 4 颗 NVSwitch），每条全双工 <code>25 GB/s</code>（发 25 + 收 25 互不干扰），因此单卡出向带宽 = $18 \times 25 = \mathbf{450\text{ GB/s}}$（全双工口径下双向合计 900 GB/s，注意全书通信公式一律用单向/全双工单边出口 **<code>450 GB/s</code>**！）。
2. **整节点总带宽（Quiz 2 Q1）**：4 颗 64 口 NVSwitch 理论交换能力是 $4 \times 64 \times 25 = 6.4\text{ TB/s}$，但 8 张 GPU 自己的端口总出口上限是 $8 \times 450 = \mathbf{3.6\text{ TB/s}}$——瓶颈在 GPU 端口而非交换机，所以整节点峰值带宽是 **<code>3.6 TB/s</code>**。
3. **对分带宽（Bisection Bandwidth，Quiz 2 Q2）**：把 8 张卡任意劈成 4 vs 4 两半，左边 4 卡往右发 <code>4 × 450 = 1.8 TB/s</code>，右边 4 卡往左发 <code>1.8 TB/s</code>，双向跨剖面总带宽恰好等于 **<code>3.6 TB/s</code>**！

| 世代 | NVLink / NVSwitch | 单链路全双工 | 链路数/卡 | 单卡出口（全双工单边） | NVLink 域规模 | NVSwitch 颗数 |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Ampere (A100)** | 3.0 / 2.0 | 25 GB/s | 12 | **300 GB/s** | 8 卡 | 6 |
| **Hopper (H100)** | 4.0 / 3.0 | 25 GB/s | 18 | **450 GB/s** | 8 卡 | 4 |
| **Blackwell (B200 / GB200)** | 5.0 / 4.0 | 50 GB/s | 18 | **900 GB/s** | **8 / 72 卡** | **2 / 18** |`,
      readTip: "务必读一下左侧正文关于「node」一词多义性的脚注：以前 1 个 NVLink 域 = 1 台主机（8 卡）；到了 GB200 NVL72，72 张卡共享一个 NVLink 域但仍按每 4/8 卡挂载到主机，本章统一用 node 指代 NVLink 域。",
      pitfall: "NVIDIA 市场宣传常把 H100 NVLink 写成「900 GB/s」、B200 写成「1.8 TB/s」——那是把发和收加在一起的双向总和！代入 AllGather/ReduceScatter 公式计算时间时，每张卡的发送（egress）上限永远是它的一半：H100 用 450 GB/s，B200 用 900 GB/s！"
    },
    {
      anchor: "Beyond the node level",
      title: "跨节点扩容：1024 卡 DGX SuperPod 的三层 InfiniBand 胖树（Fat-Tree）",
      badge: "③ 跨机集群 · 无阻塞满对分架构",
      md: String.raw`一旦模型或训练规模超过 8 张卡，数据就必须离开 NVSwitch，经由每张 GPU 自带的 **400 Gbps（= 50 GB/s 全双工）CX7 InfiniBand 网卡** 踏入更宽阔但更慢的 **Scale-out（跨节点扩展）网络**。

NVIDIA 参考的 **1024-GPU H100 DGX SuperPod** 是一座极其工整的三层**胖树（Fat-Tree）**建筑——全集群竟然用掉了 **<code>512 + 32 + 16 = 560</code> 台交换机**：

1. **Node 层（8 卡 × 128 个节点）**：每个节点 8 张 GPU × 1 块 50 GB/s IB 网卡 → **整节点出口带宽 <code>400 GB/s</code>**（注意！这里比单卡 NVLink 的 <code>450 GB/s</code> 略低，而分摊到每张 GPU 上跨机点对点只有 **<code>50 GB/s</code>**！）。
2. **SU / Leaf 层（4 个 Scalable Unit，每 SU 含 32 节点 = 256 卡）**：每个 SU 顶上挂 **8 台 64 口 NDR IB Leaf 交换机**。每台 Leaf 下行 32 口接 32 个节点、上行 32 口接 Spine。下行总带宽 = $32 \times 400\text{ GB/s} = \mathbf{12.8\text{ TB/s}}$，刚好与交换机半边 32 口能力严丝合缝！
3. **Spine 层（16 台顶层 Spine IB 交换机）**：每个 SU 的 8 台 Leaf 各自拉 **2 条** 50 GB/s 线到 16 台 Spine，每个 SU 上行 $8 \times 16 \times 2 \times 50 = \mathbf{12.8\text{ TB/s}}$；16 台 Spine 总交换力 $16 \times 64 \times 50 = \mathbf{51.2\text{ TB/s}}$，除以 128 节点还是精准的 **<code>400 GB/s/节点</code>**！

**为什么花这么大血本堆满对分带宽（Full Bisection Bandwidth）？**
因为只要胖树无阻塞，无论你把 128 个节点任意切两半，每个节点都能同时满速 <code>400 GB/s</code> 跨剖面通信——等价于你可以在任意节点集合上拉出一个恒定 <code>400 GB/s</code> 的逻辑环！

**再扩到 2048 / 4096 卡怎么办（Quiz 3 Q2）？**
- 扩到 **2048 卡（8 SU）**：把每台 Leaf 连每台 Spine 的 2 条线改成 **1 条**，刚好腾出端口连到 32 台 Spine，无需加层；
- 扩到 **4096 卡**：64 口交换机端口彻底耗尽，只能再加一层 **Core 交换机**（128 Spine + 64 Core），成本与跳数延迟随之上升。

而 **GB200 NVL72** 彻底改写了基线：每个 72 卡机柜对外引出 <code>4 × 18 × 50 = 3.6 TB/s</code> IB 出口带宽——整整是 H100 节点的 **9 倍**！`,
      viz: {
        type: "svg",
        title: "1024-GPU H100 SuperPod 三层无阻塞胖树（Fat-Tree）账本",
        sub: "逐层核对下行与上行总带宽：Node 400 GB/s → SU 12.8 TB/s → Spine 51.2 TB/s，每一级都精准 1:1 满对分无超卖。",
        caption: "对比关键数字：节点内单卡 NVLink = 450 GB/s，跨节点整节点 IB = 400 GB/s（但单卡 IB 仅 50 GB/s，差 9 倍！）。",
        svg: `<svg viewBox="0 0 640 256" role="img" aria-label="1024卡 H100 DGX SuperPod 三层胖树网络：Node NVSwitch、Leaf SU、Spine IB 交换机与满对分带宽">
  <defs>
    <marker id="gpu-ft-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <!-- Tier 3: Spine -->
  <rect x="92" y="16" width="456" height="44" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.6"/>
  <text x="320" y="36" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Spine 层：16 台 64 口 NDR IB 交换机（全部 64 口下行）</text>
  <text x="320" y="52" text-anchor="middle" font-size="11" fill="var(--fig-warn)">总带宽 51.2 TB/s · 128 节点满对分 400 GB/s/节点</text>

  <!-- Links Spine <-> SU -->
  <g stroke="var(--fig-warn)" stroke-width="1.5">
    <line x1="150" y1="60" x2="96" y2="92"/><line x1="250" y1="60" x2="246" y2="92"/>
    <line x1="390" y1="60" x2="394" y2="92"/><line x1="490" y1="60" x2="544" y2="92"/>
  </g>
  <text x="320" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">每 SU 经 8×16×2 条 400Gbps IB 线 = 12.8 TB/s 上行</text>

  <!-- Tier 2: 4 SUs (Leaf) -->
  <rect x="20" y="94" width="142" height="48" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="91" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">SU 0（256 卡）</text>
  <text x="91" y="132" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8 台 Leaf IB · 12.8 TB/s</text>

  <rect x="174" y="94" width="142" height="48" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="245" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">SU 1（256 卡）</text>
  <text x="245" y="132" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8 台 Leaf IB · 12.8 TB/s</text>

  <rect x="328" y="94" width="142" height="48" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="399" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">SU 2（256 卡）</text>
  <text x="399" y="132" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8 台 Leaf IB · 12.8 TB/s</text>

  <rect x="482" y="94" width="140" height="48" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="552" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">SU 3（256 卡）</text>
  <text x="552" y="132" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8 台 Leaf IB · 12.8 TB/s</text>

  <!-- Links SU 0 -> Nodes -->
  <g stroke="var(--fig-a)" stroke-width="1.4">
    <line x1="60" y1="142" x2="80" y2="174"/><line x1="91" y1="142" x2="218" y2="174"/>
    <line x1="122" y1="142" x2="356" y2="174"/>
  </g>
  <text x="278" y="164" text-anchor="middle" font-size="11" fill="var(--fig-muted)">每节点 8×50 GB/s = 400 GB/s 接入 8 台 Leaf</text>

  <!-- Tier 1: Nodes -->
  <rect x="20" y="176" width="136" height="62" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="88" y="196" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Node 0（8×H100）</text>
  <text x="88" y="213" text-anchor="middle" font-size="11" fill="var(--fig-ink)">4 NVSwitch · 450 GB/s/卡</text>
  <text x="88" y="229" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8×CX7 IB 网卡</text>

  <rect x="166" y="176" width="124" height="62" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="228" y="202" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Node 1</text>
  <text x="228" y="220" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8×H100 · 400 GB/s 出</text>

  <rect x="300" y="176" width="124" height="62" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="362" y="202" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">… Node 31</text>
  <text x="362" y="220" text-anchor="middle" font-size="11" fill="var(--fig-muted)">共 32 节点 / SU</text>

  <!-- Summary callout -->
  <rect x="436" y="176" width="186" height="62" rx="7" fill="var(--surface)" stroke="var(--fig-b)" stroke-width="1.4"/>
  <text x="529" y="196" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">全集群合计 560 台交换机</text>
  <text x="529" y="214" text-anchor="middle" font-size="11" fill="var(--fig-ink)">单卡 NVLink：450 GB/s</text>
  <text x="529" y="230" text-anchor="middle" font-size="11" fill="var(--fig-ink)">单卡 IB：50 GB/s（9× 断崖）</text>
</svg>`
      },
      readTip: "左侧原文特别提醒：并非所有云厂商都严格建了无阻塞 1:1 胖树——例如 Meta 训练 LLaMA-3 时就用了 3 层以太网，且顶层做了超卖（oversubscribed）。算自家集群屋顶线前，一定要问清网络收敛比！",
      pitfall: "极易混淆「单卡 IB 带宽 50 GB/s」和「整节点 IB 带宽 400 GB/s」：做层级可聚合的 AllReduce/AllGather 时用整节点 400 GB/s；但做非层级跨机 AllToAll（如 MoE 路由）时，单卡只能吃 50 GB/s！"
    },
    {
      anchor: "How Do Collectives Work on GPUs?",
      title: "GPU 集合通信账本：理论公式、实测打折、SHARP 祛魅与双轴分片红利",
      badge: "④ 集合通信破案 · 理论 vs 实测",
      md: String.raw`这一节是全章最值钱的推导，把 **NCCL / NVSHMEM** 里的四大原语拆成「节点内」与「跨节点」两张账本：

**1. 节点内（NVLink 450 GB/s）：**
- **AllGather / ReduceScatter**：沿逻辑环跑 $N-1$ 步（小消息延迟敏感时改跑 $\log N$ 跳树归约），耗时：
  $$T_\text{AG / RS} = \frac{N-1}{N}\cdot \frac{B}{W_\text{gpu}} \approx \frac{B}{W_\text{gpu}}$$
  AllReduce = RS + AG = 2 倍耗时。
- **AllToAll（全对全）**：节点内一跳直达，耗时 $\frac{B(N-1)}{W N^2} \approx \frac{B}{8W}$，**理论比 TPU 的 $\frac{B}{4W}$ 快 2 倍**；MoE 稀疏 Top-$k$（Ragged AllToAll）再乘稀疏因子 $\min(k/N, 1)$。
- **OSTEP 实测反转①（理论很丰满，实测很骨感）**：H100 标称 450 GB/s，实测 NCCL AllReduce BusBW 哪怕拉到 **10 GB 巨型张量也才勉强摸到 ~370 GB/s**；换成真实 LLaMA-3 70B 的 58 MB 单层张量，实测带宽竟然掉到仅 **~150 GB/s**（只有标称三分之一！）——反观 TPU 在小得多的数据量上就能跑满带宽。
- **OSTEP 实测反转②（SHARP 交换机归约祛魅）**：理论上把求和操作塞进 NVSwitch 组播能把 AllReduce 从 $2B/W$ 砍半到 $B/W$（+75%）；实测只多出 **~30%**（~480 GB/s），而且 FSDP/TP 用的是 RS+AG 而非纯 AR，实战收益很有限。

**2. 跨节点（Fat-Tree 400 GB/s/节点）的三条神律：**
- **神律一（层级聚合保住 400 GB/s）**：AllGather / ReduceScatter 先在节点内规约、再由整节点聚合 <code>400 GB/s</code> 往 Leaf/Spine 发，各层流水线重叠，总耗时取各层最慢者：
  $$T_\text{AG / RS} = B \cdot \max_i \left[\frac{D_i - 1}{D_i \cdot W_i}\right] \xrightarrow{\text{H100}} \frac{B}{\min(514, 413, 17100)\text{ GB/s}} \approx \frac{B}{400\text{ GB/s}}$$
- **神律二（AllToAll 跨节点 4× 断崖）**：AllToAll 不能在节点内先合并，跨越 $M = N/8$ 个节点时耗时 $\frac{B(M-1)}{M^2 W_\text{node}} \approx \frac{B}{M \cdot 400\text{ GB/s}}$——从单节点 <code>8×450 = 3.6 TB/s</code> 跨到 2 节点直接跌成 <code>2×400 = 800 GB/s</code>，**暴跌超 4 倍！**
- **神律三（双轴分片加速律 + 2 节点半价红利）**：若张量先沿内轴 $Y$ 分片，再沿外轴 $X$ 做归约，外轴跨机通信量只随 **$Y$ 跨越的节点数** $\frac{\max(Y, D_\text{node})}{D_\text{node}}$ 缩小！
  - **关键洞察**：开 8 路节点内 TP（$Y=8$）只加速节点内、**完全不减少跨节点 FSDP 通信时间**；必须让 $Y > 8$（跨多节点，例如 PP 或多机 EP），外层 FSDP 才会按节点数成倍加速！
  - **2 节点半价彩蛋（Quiz 4 Q5）**：恰好跨 **2 个节点** 做 AllGather/DP 时，因子 $\frac{M-1}{M} = \frac{1}{2}$ 把跨节点有效带宽翻倍到 **<code>800 GB/s</code>**（甚至反超节点内的 <code>514 GB/s</code>！）——这就是 DeepSeek-V3 钟爱 **2-way DP** 的底层密码。`,
      viz: {
        type: "svg",
        title: "GPU 集合通信三大核心直觉：Ring vs SHARP 与双轴分片阶梯效应",
        sub: "左：传统 Ring 需经 GPU 两次（2B/W）vs SHARP 在交换机内一次归约组播（理论 B/W，实测约 +30%）；右：双轴 AllGather 随内轴 Y 变化的耗时曲线。",
        caption: "盯紧右图的平顶段（Y ≤ 8）：节点内 8 路分片对跨机通信耗时毫无帮助，只有 Y 跨越多个节点（如 16、32、64）才开始线性提速！",
        svg: `<svg viewBox="0 0 640 232" role="img" aria-label="Ring AllReduce 与 SHARP 交换机内归约对比，以及双轴分片 AllGather 耗时随内轴 Y 变化的阶梯曲线">
  <defs>
    <marker id="gpu-coll-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-a)"/>
    </marker>
    <marker id="gpu-coll-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <!-- Left panel: Ring vs SHARP -->
  <rect x="18" y="16" width="286" height="200" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="161" y="37" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">AllReduce：传统 Ring vs SHARP</text>

  <!-- Ring box -->
  <rect x="32" y="48" width="258" height="68" rx="6" fill="var(--surface)" stroke="var(--fig-b)" stroke-width="1.3"/>
  <text x="44" y="66" font-size="11" font-weight="600" fill="var(--fig-b)">传统 Ring（RS + AG，进出卡 2 趟）</text>
  <rect x="44" y="76" width="42" height="24" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="65" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">G0</text>
  <line x1="88" y1="88" x2="112" y2="88" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#gpu-coll-arr)"/>
  <rect x="116" y="76" width="42" height="24" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="137" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">G1</text>
  <line x1="160" y1="88" x2="184" y2="88" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#gpu-coll-arr)"/>
  <rect x="188" y="76" width="42" height="24" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="209" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">G…</text>
  <text x="260" y="92" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">2B/W</text>

  <!-- SHARP box -->
  <rect x="32" y="126" width="258" height="78" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="44" y="144" font-size="11" font-weight="600" fill="var(--fig-good)">SHARP（交换机内求和 + 组播，1 趟）</text>
  <rect x="108" y="152" width="106" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="161" y="167" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">NVSwitch 内部 Σ</text>
  <line x1="72" y1="186" x2="118" y2="174" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#gpu-coll-arr-g)"/>
  <line x1="250" y1="186" x2="204" y2="174" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#gpu-coll-arr-g)"/>
  <text x="161" y="196" text-anchor="middle" font-size="11" fill="var(--fig-ink)">理论 B/W（省半）· 实测增速仅 ~30%</text>

  <!-- Right panel: 2-axis sharded AllGather curve -->
  <rect x="320" y="16" width="302" height="200" rx="9" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="471" y="37" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">跨机 AllGather_X(A_Y) 耗时 vs 内轴 Y</text>

  <!-- Axes -->
  <line x1="360" y1="176" x2="602" y2="176" stroke="var(--fig-line)" stroke-width="1.5"/>
  <line x1="360" y1="54" x2="360" y2="176" stroke="var(--fig-line)" stroke-width="1.5"/>
  <text x="352" y="66" text-anchor="end" font-size="11" fill="var(--fig-muted)">高</text>
  <text x="352" y="176" text-anchor="end" font-size="11" fill="var(--fig-muted)">0</text>
  <text x="380" y="194" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Y=1</text>
  <text x="444" y="194" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">Y=8(1节点)</text>
  <text x="504" y="194" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Y=16</text>
  <text x="556" y="194" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Y=32</text>
  <text x="596" y="194" text-anchor="middle" font-size="11" fill="var(--fig-muted)">64</text>

  <!-- Vertical split line at Y=8 -->
  <line x1="444" y1="56" x2="444" y2="176" stroke="var(--fig-b)" stroke-width="1.3" stroke-dasharray="4 3"/>

  <!-- Curve: flat from Y=1 to Y=8, then drops 1/2, 1/4, 1/8 -->
  <path d="M368,74 L444,74 L504,125 L556,150 L596,163" fill="none" stroke="var(--fig-a)" stroke-width="2.6"/>
  <circle cx="380" cy="74" r="4" fill="var(--fig-b)"/>
  <circle cx="444" cy="74" r="4.5" fill="var(--fig-b)"/>
  <circle cx="504" cy="125" r="4" fill="var(--fig-good)"/>
  <circle cx="556" cy="150" r="4" fill="var(--fig-good)"/>
  <circle cx="596" cy="163" r="4" fill="var(--fig-good)"/>

  <text x="404" y="65" text-anchor="middle" font-size="11" fill="var(--fig-b)">平顶：不降耗时！</text>
  <text x="546" y="96" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">跨多节点后</text>
  <text x="546" y="112" text-anchor="middle" font-size="11" fill="var(--fig-good)">按节点数 1/M 骤降</text>
  <text x="471" y="210" text-anchor="middle" font-size="11" fill="var(--fig-muted)">口诀：内轴跨几台节点，外层 FSDP 带宽就乘几倍</text>
</svg>`
      },
      readTip: "仔细看左侧原文里的三张实测曲线图（gpu-all-reduce-bw.png、sharp-all-reduce-cost.png、sharded-all-gather-cost.png）——它们把「理论纸面值」和「工程真实现状」之间的鸿沟钉得死死的。",
      pitfall: "很多团队在多机训练时想当然以为「开 8 路 TP 把权重切小了 8 倍，跨机 FSDP 通信就少 8 倍」——大错特错！因为单节点内 8 张卡聚合到 Leaf 交换机的出口带宽总共就 400 GB/s，8 路 TP 只是节点内部省力，跨节点发出的总字节还是整份权重，跨机耗时一毫秒都没省！"
    },
    {
      anchor: "Rooflines for LLM Scaling on GPUs",
      title: "四大并行屋顶线终极汇总 & 破译 LLaMA-3 与 DeepSeek-V3 真实配方",
      badge: "⑤ 终极破案 · 四大并行公式与万卡实战",
      md: String.raw`前面铺垫了四万字，全为了这一刻！以标准 MLP 块 $x[B,D] \cdot W_\text{in}[D,F] \cdot W_\text{out}[F,D]$ 为锚（$B$ 为全局 token 批大小，H100 $C=990\text{ TF}$、$W_\text{gpu}=450\text{ GB/s}$、$W_\text{node}=400\text{ GB/s}$），四条并行屋顶线一览无余：

| 并行方式 | 核心算力受限条件 | H100 数值阈值 | 实战硬结论 |
| :--- | :--- | :--- | :--- |
| **DP / FSDP（ZeRO-1/3）** | $\dfrac{B}{X} > \dfrac{E}{k}\cdot\dfrac{C}{W_\text{coll}}$ | 节点内 **2200** / 跨节点 **2475** tok/GPU（2 节点减半至 **1237**） | 比 TPU（~850）苛刻近 3 倍！MoE 再乘 $E/k$（如 OpenAI OSS $32\times \implies 79{,}200$） |
| **TP（张量并行 $Y$ 路）** | $Y < \dfrac{F\cdot W_\text{coll}}{C}$ | $F / 2200$（内）或 $F / 2475$（跨机） | 对 LLaMA-3（$F=28672$）上限 ~11 路，实战锁死在 **1 节点 8 路**（至多借 2 节点加成跑 16 路） |
| **EP（MoE 专家并行 $Z$ 路）** | 两个安全区：$F > \alpha(Z-8)/k$ 或 $F > 8\alpha$ | $\alpha = C/W_\text{node} \approx 2475$，$8\alpha \approx 19{,}800$ | 窄专家（$F$ 小，如 DeepSeek-V3）限制在少量跨节点；宽专家（$F > 8\alpha$）可一路扩到 $E$ 路！ |
| **PP（流水线并行）** | 单层通信 $\approx 1.5\cdot\dfrac{2BD}{W\cdot N_\text{layers}}$ | 除以层数 $N_\text{layers}$，**通信近乎免费** | 真正价值：跨多节点摊薄外层 DP！代价是 Zero-Bubble 代码极复杂、且**与 ZeRO-3 冲突**（只能配 ZeRO-1） |

**为什么 PP 和 ZeRO-3 势同水火？** 因为 ZeRO-3 要求**每个微批（microbatch）**都 AllGather 一次权重，而微批只有 $B / N_\text{MB}$ 个 token，根本摊不平通信；并且反向传播时梯度必须等到最后一个微批跑完才能 AllReduce，导致尾段通信无法被计算藏住！所以生产级大集群几乎清一色采用 **「TP + PP（或 EP+PP）+ ZeRO-1」**。

用下面这个 4 步破案器，亲手复现 Quiz 5 Q2 的 **LLaMA-3 70B 调优历程**，再直击 **LLaMA-3 405B** 与 **DeepSeek-V3** 的真实万卡配方！`,
      viz: {
        type: "stepper",
        title: "万卡配方现场破案：从 OOM 撞墙到 LLaMA-3 / DeepSeek-V3 终极解",
        sub: "跟着 Quiz 5 Q2 的 4096 卡 H100 训练 LLaMA-3 70B（F=28672，全局批 4M tokens = 976 tok/GPU），看朴素方案如何一步步撞墙又如何破局。",
        caption: "注意观察第 3 步：加入 8-way PP 并不是为了省激活显存，而是为了把外层跨机 DP 带宽放大 8 倍！",
        steps: [
          {
            label: "方案 v0：8-TP + 512-纯 DP（撞显存墙！）",
            metrics: [
              { label: "模型+Adam 显存", value: "700 GB（2B+8B）", tone: "warn" },
              { label: "8 路切分后单卡", value: "87.5 GB > 80 GB", tone: "bad" },
              { label: "结局", value: "直接 OOM ✕", tone: "bad" }
            ],
            bars: [
              { label: "单卡所需权重+优化器", pct: 100, text: "87.5 GB（爆 80GB 显存！）", tone: "bad" },
              { label: "H100 显存红线", pct: 91, text: "80 GB", tone: "warn" }
            ],
            note: String.raw`70B 参数在 bf16 权重（2B）+ fp32 Adam 状态（8B）下至少占 **700 GB**（还不算激活检查点）。节点内开满 8-way TP 后，单卡仍需 <code>87.5 GB</code> > H100 的 80 GB，**还没开跑就直接 OOM 死机！**`
          },
          {
            label: "方案 v1：8-TP + 512-ZeRO-3（撞通信墙！）",
            metrics: [
              { label: "显存占用", value: "彻底解决 ✓", tone: "good" },
              { label: "单卡局部批", value: "976 tok/GPU", tone: "warn" },
              { label: "跨机 FSDP 临界批", value: "2475+ tok/GPU", tone: "bad" }
            ],
            bars: [
              { label: "实际单卡批大小", pct: 39, text: "976 tok/GPU", tone: "bad" },
              { label: "跨节点 FSDP 临界门槛", pct: 100, text: "2475 tok/GPU", tone: "warn" }
            ],
            note: String.raw`开启 512 路 ZeRO-3 后显存瞬间轻松，但 **8-way TP 没跨出节点，帮不了跨机 FSDP 半点忙！** 单卡只有 <code>4M / 4096 = 976</code> tokens，连纯 DP 的 2475 门槛都够不到（ZeRO-3 还要多搬权重更苛刻），算力单元大面积空转等 IB 网卡。`
          },
          {
            label: "方案 v2：8-TP + 8-PP + 64-DP（破局成功 ✓）",
            metrics: [
              { label: "内层跨节点数", value: "8 节点（PP=8）", tone: "good" },
              { label: "外层 DP 有效带宽", value: "8 × 400 = 3.2 TB/s", tone: "good" },
              { label: "新临界批", value: "309 < 976 ✓", tone: "good" }
            ],
            bars: [
              { label: "实际单卡批大小", pct: 100, text: "976 tok/GPU（吃满算力！）", tone: "good" },
              { label: "8-PP 摊薄后临界门槛", pct: 32, text: "309 tok/GPU", tone: "accent" }
            ],
            note: String.raw`加入 **8-way PP** 后，一个完整的模型并行副本横跨 **8 个节点**！套用神律三，外层跨节点 AllReduce/AllGather 带宽直接乘以 8 变成 **<code>3.2 TB/s</code>**，临界批骤降到 $\frac{990\text{ TF}}{3.2\text{ TB/s}} = \mathbf{309\text{ tok/GPU}} \ll 976$！同时每卡显存再降 8 倍，**完美回到算力受限区**（15T tokens 在 45% MFU 下约训 **40 天**）。`
          },
          {
            label: "真实业界蓝本：LLaMA-3 vs DeepSeek-V3",
            metrics: [
              { label: "LLaMA-3（16k H100）", value: "8 TP × 16 PP × 128 ZeRO-1", tone: "accent" },
              { label: "DeepSeek-V3（2048 H800）", value: "64 EP × 16 PP × 2 ZeRO-1", tone: "c" },
              { label: "共同心法", value: "多机 MP 摊薄 + ZeRO-1", tone: "good" }
            ],
            bars: [
              { label: "LLaMA-3（16M 批 → 1k/卡）", pct: 100, text: "16-PP 把 DP 门槛压低 16×", tone: "accent" },
              { label: "DeepSeek-V3（63M 批 → 30k/卡）", pct: 100, text: "2-DP 吃 2× 带宽红利", tone: "c" }
            ],
            note: String.raw`- **LLaMA-3（16k H100，稠密）**：全局批 16M（单卡仅 1k tokens），靠 **16-way PP** 把跨机 DP 成本砍到 1/16，轻松压过门槛；
- **DeepSeek-V3（2048 H800，稀疏 MoE $k=8, E=256$）**：H800 NVLink 被阉割到 300 GB/s 且 $E/k = 32$ 极其苛刻，他们开到 63M 巨型稳态批（30k tok/卡），用 **64-EP（8节点）× 16-PP = 1024 路模型并行**，最外层只留 **2-way ZeRO-1 DP**——既吃满 2 节点 $\frac{2}{2-1} = 2\times$ 带宽红利，又方便把最后一次梯度归约藏进流水线尾段！`
          }
        ]
      },
      readTip: "左侧 Quiz 5 Q3 还让你用同一套公式复核了 Megatron-LM 官网贴出的 16B / 70B / 314B 高 MFU 配置表：算完你会发现 70B 和 314B 恰好都落在 2048 tok/GPU，靠 16/64 路模型并行把门槛压到 1k/300 以下，理论与工业实践分毫不差！",
      pitfall: "别把公式里的理论值当成无条件安全线：文末特别警告了「GPU 实测延迟坑」——即使理论上跨多机 EP 算力受限，小消息延迟也常让真实带宽跌破 50%，所以实战仍尽量把 TP/EP 压在尽量少的节点内。"
    },
    {
      anchor: "Appendix A: How does this change with GB200?",
      title: "附录 A：为什么 8 卡 B200 让跨机更难，而 GB200 NVL72 彻底翻盘？",
      badge: "⑥ 硬件代际拐点 · Blackwell 两种形态",
      md: String.raw`很多人把 **B200** 和 **GB200 NVL72** 混着叫「Blackwell」，但在 Roofline 眼里，**它们是两台命运截然相反的机器**！

- **8 卡 B200（DGX B200）的隐形陷阱（见 Quiz 5 Q1）**：
  - 单卡 bf16 算力从 <code>990 TF</code> 飙到 **<code>2250 TF</code>（2.25×）**，节点内 NVLink 5 同步翻倍到 **<code>900 GB/s</code>（2×）** → 节点内 TP 临界比率几乎不变（<code>2250/900 = 2500</code>，只略升一点）；
  - **但是！跨节点 IB 出口带宽依然停在 <code>400 GB/s</code>！** 算力涨了 2.25 倍而跨机水管没加粗，结果跨节点 DP/FSDP 临界批从 H100 的 2475 **暴涨恶化到 <code>5625 tokens/GPU</code>**！
- **GB200 NVL72 的暴力破局**：
  - 直接用 **18 颗 NVSwitch** 把 **72 张 B200** 焊进同一个高速 NVLink 5 域（每卡 <code>900 GB/s</code> 任意一跳全互联，整机柜如同一台超级巨节点！）；
  - 对外引出 <code>4 × 18 × 50 = 3.6 TB/s</code> IB 出口带宽（H100 的 **9 倍**）！即便算力翻倍，**跨机柜集合通信屋顶线仍净改善约 4 倍**——甚至首次出现「跨机不再是瓶颈、反而要回头担心节点内带宽」的反转！
  - 对 MoE 推理与训练更是天赐神器：72 张卡全部在 NVLink 域内直接跑高带宽 AllToAll，彻底绕开跨机 4× 断崖！
- **Grace CPU 与 NVLink-C2C 红利**：GB200（2 B200 + 1 Grace）和 GH200 用 **NVLink C2C** 直连 CPU 与 GPU，**访问主机 RAM 的带宽竟然追平了访问另一张 GPU HBM 的 NVLink 带宽**——这让 CPU 内存卸载（KV Cache / 优化器卸载）第一次告别了 PCIe 龟速时代。`,
      readTip: "结合页面顶部的 GPU Roofline 探针，把平台依次从 H100 → B200 (8卡) → GB200 NVL72 切一遍，肉眼见证这三次剧烈跳变。",
      pitfall: "选型采购集群时千万别只问「是不是 Blackwell」：8 卡风冷/液冷 B200 节点和 72 卡整机柜液冷 GB200 NVL72 在跨机 FSDP 临界批上差了足足 9 倍（5625 vs 625），对大 MoE 推理的 EP 吞吐更是天壤之别。"
    },
    {
      anchor: "Appendix B: More networking details",
      title: "附录 B：三层交换机端口验算、实测起飞曲线与 Ragged AllToAll 精确式",
      badge: "⑦ 硬核验算 · 端口守恒与精确概率",
      md: String.raw`最后这一节给了硬件发烧友三份「底账证据」：

1. **H100 SuperPod 三层交换机 vs 线缆精确守恒账**：
   - **Node 层**：4 NVSwitch 交换力 <code>6.4 TB/s</code> > 8 GPU 线缆总出口 <code>3.6 TB/s</code> → 瓶颈在线缆（单卡 <code>450 GB/s</code>）；
   - **SU / Leaf 层**：8 Leaf 下行交换力 <code>8 × 1.6 = 12.8 TB/s</code> **=** 32 节点线缆 <code>12.8 TB/s</code> → 精确匹配（单卡 <code>50 GB/s</code>）；
   - **Spine 层**：16 Spine 全下行 <code>16 × 3.2 = 51.2 TB/s</code> **=** 4 SU 线缆 <code>51.2 TB/s</code> → 精确匹配（单卡 <code>50 GB/s</code>）。
2. **GPU vs TPU 实测起飞点对比**：把附录里 4 张实测曲线（H100 AR/AG vs TPU v5p AR / v5e AG）并排看，最扎眼的事实是——**TPU 几 MB~几十 MB 就能把曲线拉平到接近理论峰值，而 H100 往往要等到数 GB 才爬到 ~370 GB/s**。这再次印证了 GPU 软件栈延迟与小包损耗远大于 TPU 静态编译调度。
3. **MoE Ragged AllToAll 的精确概率式**：每个 token 随机挑 $K$ 个专家落到 $Z$ 个分片上，真正命中不同分片的期望比例遵循「掷骰子不重复期望」：
   $$\left(1 - \left(\frac{Z-1}{Z}\right)^K\right)\cdot \frac{Z-1}{Z}$$
   正文用的线性近似 $\min(K/Z, 1)\cdot \frac{Z-1}{Z}$ 只有在 $Z$ 很小时略微高估，大 $Z$ 时高度贴合。`,
      readTip: "左侧的 nvlink4.png 把单颗 NVLink 4 交换芯片里的 64 端口与大 Crossbar（交叉开关）画了出来，可以和 Ch 2 里 TPU 用微镜反射光束的 OCS 形成鲜明对比。",
      pitfall: "别拿小张量（如几 MB 的单层推理激活）去套 370~450 GB/s 的峰值带宽估算延迟！小消息区间完全被固定协议延迟（latency）主导，实际耗时会比 B/W 公式慢好几倍。"
    }
  ],
  checks: [
    {
      q: "在多机 H100 训练中，开启节点内 8-way TP 后，为什么跨节点 FSDP/DP 的通信时间一毫秒都没有减少？怎样才能真正压低它？",
      a: String.raw`因为跨节点瓶颈卡在每台节点的 <code>400 GB/s</code> IB 出口上。8-way TP 全部窝在单台节点内部，节点对外仍需同步完整份权重（只是每张卡发 1/8、8 卡合起来仍占满 400 GB/s）。套用双轴分片规律，只有让内层模型并行（如 **PP** 或跨节点 **EP/TP**）跨越 $M$ 台节点，外层 FSDP 才会被分摊到 $M$ 台节点的 IB 出口，有效带宽乘以 $M$、临界批降为 $1/M$。`
    },
    {
      q: "为什么 8 卡 B200 节点反而让跨节点数据并行（DP/FSDP）的临界批比 H100 更苛刻，而 GB200 NVL72 却让跨机变得容易 4 倍？",
      a: String.raw`8 卡 B200 的 bf16 算力涨了 2.25 倍（990 → 2250 TF），但节点 IB 出口仍停在 400 GB/s，于是临界批 $C / W_\text{node}$ 从 2475 恶化到 **5625 tok/GPU**；而 GB200 NVL72 把 72 张卡融成 1 个大节点，机柜对外 IB 出口飙升 9 倍至 **3.6 TB/s**，抵消 2.25× 算力增长后仍净改善 **4×**（跨机柜临界批骤降至 **625**）。`
    },
    {
      q: "DeepSeek-V3 为什么在 2048 张 H800 上选择了 64-EP × 16-PP × 2-DP（而不是更大的 DP 或 8-TP）？",
      a: String.raw`三个物理原因叠加：① 作为极度稀疏 MoE（$E/k = 256/8 = 32$），大路数 DP/FSDP 的临界批会被放大 32 倍根本吃不消；② 64-EP × 16-PP 把模型并行撑到 1024 卡，压榨出庞大的 Spine 带宽；③ 最外层只开 **2-way ZeRO-1 DP** 恰好触发 2 节点 $\frac{2-1}{2} = \frac{1}{2}$ 的 **2× 带宽红利**，而且更容易把梯度同步与流水线尾段重叠。`
    },
    {
      q: "NVIDIA SHARP 交换机内归约理论上能把 AllReduce 耗时减半，为什么原文却说「在大模型训练里它并没有特别有用」？",
      a: String.raw`两重原因：① 实测性能远不如纸面：理论上应提速 ~75%，但实测 NCCL 仅带来约 **~30%** 增益（到 ~480 GB/s）；② 现代大模型训练主要用 FSDP/ZeRO 与张量并行，核心通信原语是 **ReduceScatter + AllGather** 而非纯 AllReduce，纯 DP 场景本身极少。`
    }
  ]
});
