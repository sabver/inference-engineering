/* 伴读解说：How to Scale Your Model — Chapter 2: How to Think About TPUs
   体裁：Diátaxis Explanation | 主心智模型：3Blue1Brown（空间几何直觉）+ Diátaxis 规格查表 */
window.IEGuide.register("books/web-books/scaling-book/tpus.md", {
  title: "看懂 TPU：脉动阵列、片上 VMEM 与 2D/3D 环面网络",
  enTitle: "How to Think About TPUs",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 16,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "Diátaxis · 规格查表",
  modelWhy: "TPU 硬件结构极其纯粹：片内是「HBM → VMEM → 256×256 脉动阵列」流水线，片外是 2D/3D 近邻环面直连。用 3B1B 的空间几何（格子波前、环面绕回、带宽金字塔）就能把全章的规格表与 6 道习题一气贯通。",
  tldr: String.raw`TPU 是把矩阵乘法做到极致的专用流水线：片内靠 **HBM → 高速暂存器 VMEM（带宽高出 7~22×）→ MXU 脉动阵列** 压榨算力；片间抛弃昂贵交换机，用 **2D/3D Torus（ICI 近邻直连）** 线性扩张到 9216 颗芯片（TPU7x）。决定一切性能的，是 **VMEM > HBM > ICI > PCIe > DCN 五级带宽阶梯** 与 **切片是否凑满绕回环**。`,
  crux: String.raw`每颗 TPU 芯片只连 4 个或 6 个物理邻居、没有昂贵的 NVSwitch 交换机，凭什么能组出 9216 芯片、21 ExaFLOPs 的超级计算机？代价又是什么——为什么租一块 <code>2×2×4</code> 的小切片，通信耗时会莫名其妙翻倍？`,
  related: [
    { href: "ch/02-roofline.html", label: "第 02 章 · 屋顶线与算术强度" },
    { href: "ch/05-gpu-model.html", label: "第 05 章 · GPU 架构对照视角" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 分布式并行与拓扑" }
  ],
  glossary: [
    { en: "TensorCore (TPU)", zh: "TPU 张量核", hint: "与 GPU 同名不同物！TPU 的 TensorCore 是含 MXU+VPU+VMEM 的整颗大核（每芯 1~2 核）" },
    { en: "MXU (Systolic Array)", zh: "矩阵乘单元（脉动阵列）", hint: "TPU v6e/7x 为 256×256（旧代 128×128）硬件乘加方阵，决定矩阵维度对齐步长" },
    { en: "VMEM", zh: "片上向量暂存器", hint: "编译器显式管理的片上高速 SRAM（TPU7x 128 MiB/芯），带宽比 HBM 高约 7~22 倍" },
    { en: "Megacore", zh: "双核合一", hint: "v4/v5/v6 把同芯片上共享 HBM 的双核合称 1 个逻辑大核；v5e/v6e 为单核，TPU7x 改用核间高带宽链路" },
    { en: "ICI & Wraparound", zh: "片间直连与环面绕回", hint: "直连 4/6 邻居的高速网络；凑满整轴才有首尾绕回环（Torus），缺绕回则通信耗时翻倍" },
    { en: "OCS", zh: "光路电路交换机", hint: "用微镜将 4×4×4 立方体动态拼接成任意 4n×4m×4k 3D Torus 并保持绕回环" },
    { en: "Slice vs. DCN", zh: "切片 vs 数据中心网络", hint: "同切片内走高速 ICI；跨切片必须绕道 CPU 主机走慢两个量级的 PCIe + DCN" }
  ],
  heroViz: {
    type: "sliders",
    title: "TPU 切片拓扑与四级带宽 Roofline 试算器",
    sub: "切换 TPU 代际（v5e / v5p / v6e / TPU7x）、切片卡数、是否具备环面绕回与模型参数量，实时算穿 HBM/ICI/PCIe 临界批与 Decode 权加载下界。",
    caption: "小实验：选 TPU v6e + 32 芯片 + 200B 模型，立刻复现课后题 Q1 的 7.8 ms 采样延迟物理下界！再切「无绕回」看 ICI 带宽腰斩。",
    controls: [
      {
        id: "chip",
        label: "TPU 芯片型号",
        value: "v6e",
        options: [
          { value: "v5e", label: "TPU v5e（2D 推理芯片，16 GiB）" },
          { value: "v5p", label: "TPU v5p（3D 训练芯片，96 GiB）" },
          { value: "v6e", label: "TPU v6e / Trillium（2D，32 GiB）" },
          { value: "tpu7x", label: "TPU7x（3D 旗舰，192 GiB）" }
        ]
      },
      {
        id: "chips",
        label: "切片规模（芯片数）",
        value: 32,
        options: [
          { value: 4, label: "4 芯片（1 托盘）" },
          { value: 16, label: "16 芯片（如 4×4）" },
          { value: 32, label: "32 芯片（验证 Q1）" },
          { value: 64, label: "64 芯片（4×4×4 整立方体）" },
          { value: 256, label: "256 芯片（16×16 满 2D Pod）" }
        ]
      },
      {
        id: "wrap",
        label: "环面绕回环（Wraparound）",
        value: 1,
        options: [
          { value: 1, label: "有绕回（完整环，双向 ICI 生效）" },
          { value: 0, label: "无绕回（小切片，单向瓶颈、耗时翻倍）" }
        ]
      },
      { id: "modelB", label: "模型参数量（bf16）", min: 10, max: 400, step: 10, value: 200, unit: "B" }
    ],
    compute: function (v) {
      var SPECS = {
        v5e:   { name: "TPU v5e",  dim: "2D (4 邻居)", hbmGB: 16,  hbmBW: 820,  bf16: 197,  iciUni: 45,  pcie: 16, dcn: 3.125, mxu: 128 },
        v5p:   { name: "TPU v5p",  dim: "3D (6 邻居)", hbmGB: 96,  hbmBW: 2800, bf16: 459,  iciUni: 90,  pcie: 16, dcn: 6.25,  mxu: 128 },
        v6e:   { name: "TPU v6e",  dim: "2D (4 邻居)", hbmGB: 32,  hbmBW: 1600, bf16: 920,  iciUni: 90,  pcie: 32, dcn: 12.5,  mxu: 256 },
        tpu7x: { name: "TPU7x",    dim: "3D (6 邻居)", hbmGB: 192, hbmBW: 7400, bf16: 2310, iciUni: 90,  pcie: 32, dcn: 12.5,  mxu: 256 }
      };
      var s = SPECS[v.chip] || SPECS.v6e;
      var n = v.chips;
      var hasWrap = Number(v.wrap) === 1;
      var effIci = hasWrap ? s.iciUni * 2 : s.iciUni;
      var totalHbmGB = s.hbmGB * n;
      var totalPFlops = (s.bf16 * n) / 1000;
      var bCritHbm = (s.bf16 * 1e12) / (s.hbmBW * 1e9);
      var bCritPcie = (s.bf16 * 1e12) / (s.pcie * 1e9);
      var weightBytesGB = v.modelB * 2; // bf16: 2 bytes/param
      var fits = weightBytesGB <= totalHbmGB * 0.9;
      var decodeFloorMs = (weightBytesGB * 1e9) / (n * s.hbmBW * 1e9) * 1000;

      // Log-scale bar helper (1 GB/s .. 10000 GB/s)
      var logPct = function (bw) {
        return Math.max(4, Math.min(100, (Math.log10(Math.max(bw, 1)) / 4) * 100));
      };

      return {
        metrics: [
          { label: "切片总显存 / 总算力", value: (totalHbmGB >= 1024 ? (totalHbmGB / 1024).toFixed(1) + " TiB" : totalHbmGB + " GiB") + " · " + totalPFlops.toFixed(1) + " PF", tone: fits ? "good" : "bad" },
          { label: "单芯 HBM 临界批", value: "B > " + Math.round(bCritHbm), tone: bCritHbm > 400 ? "warn" : "accent" },
          { label: "有效单轴 ICI 带宽", value: effIci + " GB/s", tone: hasWrap ? "good" : "bad" },
          { label: "Decode 读权重下界", value: fits ? decodeFloorMs.toFixed(1) + " ms/tok" : "显存装不下！", tone: fits ? "good" : "bad" }
        ],
        bars: [
          { label: "HBM 带宽（对数）", pct: logPct(s.hbmBW), text: s.hbmBW + " GB/s", tone: "good" },
          { label: "单轴 ICI（" + (hasWrap ? "双向环" : "无绕回") + "）", pct: logPct(effIci), text: effIci + " GB/s", tone: hasWrap ? "accent" : "warn" },
          { label: "PCIe 主机链路", pct: logPct(s.pcie), text: s.pcie + " GB/s", tone: "warn" },
          { label: "跨切片 DCN 网络", pct: logPct(s.dcn), text: s.dcn + " GB/s", tone: "bad" }
        ],
        verdict: "**" + s.name + "（" + s.dim + "，MXU " + s.mxu + "×" + s.mxu + "）**：" +
          "HBM 临界批为 **$B > " + Math.round(bCritHbm) + "$**；若把权重卸载到 CPU DRAM 走 PCIe，临界批会暴涨到 **$B > " + Math.round(bCritPcie).toLocaleString() + "$**！" +
          "当前 " + v.modelB + "B（bf16 约 " + weightBytesGB + " GB）权重" +
          (fits
            ? "可均匀切分至 " + n + " 芯（单芯 " + (weightBytesGB / n).toFixed(1) + " GB），每步采样光读权重至少耗时 **" + decodeFloorMs.toFixed(1) + " ms**。"
            : "超出总显存上限（" + totalHbmGB + " GiB），需增加切片规模或做低比特量化。")
      };
    }
  },
  sections: [
    {
      anchor: "What Is a TPU?",
      title: "TPU 芯片解剖：三件套流水线 + 为什么 VMEM 能把临界批砍掉一个量级",
      badge: "① 片内架构 · 极简专用机器",
      md: String.raw`如果把现代 GPU 比作「百余个小作坊并行的万能工厂」，那 **TPU 就是一条把矩阵乘法做到极致的超级流水线**。一颗 TPU 芯片的核心结构简单到令人惊讶——只有一个或两个大号 **TensorCore**，配上大容量的 **HBM**：

- **MXU（矩阵乘单元）**：绝对的算力引擎。在 TPU7x 上，每颗芯片有 2 个 TensorCore、每个 TensorCore 含 2 个 <code>256×256</code> 脉动阵列 MXU，每 4 个周期完成一次 <code>bf16[8,256] @ bf16[256,256] -&gt; f32[8,256]</code>，单颗 MXU 在 2.2 GHz 下输出 <code>580 TFLOPs/s</code>，整颗芯片高达 **<code>2.3 PFLOPs/s</code> bf16（<code>4.6 POPs/s</code> fp8）**！
- **VPU（向量处理单元）**：负责 ReLU、LayerNorm、逐元素加乘、规约求和等非矩阵运算。
- **VMEM（片上向量暂存器）**：紧贴 MXU/VPU 的超高速 SRAM（TPU7x 为 **128 MiB/芯**，远小于 192 GiB HBM），但**完全由程序员/编译器显式控制**（不像 CPU/GPU 的黑盒缓存）。一切张量必须先从 HBM 流式搬进 VMEM，才能喂给 MXU/VPU。

**这里藏着 TPU 推理提速的秘密武器——VMEM 带宽红利：**
在 TPU7x 上，VMEM 到 MXU 的带宽比 HBM 高约 **7 倍**（在旧代 TPU v5e 上甚至高 **22 倍**）。套回 Ch 1 的 Roofline 公式：如果你能把一层的权重放进 VMEM，或在跑 Attention 时提前把下一层 FFN 权重**预取（VMEM prefetch）**进来，**临界批大小直接缩水 7~22 倍**——原本必须攒 240 个 token 才吃满的矩阵乘，从 VMEM 读只要十几个 token 就能吃满算力！

再往外走两步，就是板级封装与主机连接：
- **Megacore 与双核**：v4 / v5p / v6 把同一颗芯片上共享 HBM 的 2 个核合并成 1 个逻辑大核（Megacore）；推理卡 v5e/v6e 每芯只有 1 个核；最新的 TPU7x 取消 Megacore，改为核间超高速互联。
- **Tray（托盘）与 PCIe 窄管**：每 4 颗芯片组成一张托盘通过 PCIe 连到 CPU 主机（v5e/v6e 一台主机插 2 张托盘 = 8 芯）。但 PCIe 带宽仅 **16~32 GB/s**，比 HBM 慢了整整两个数量级——所以 CPU 内存卸载（Host Offload）极容易撞上带宽悬崖。`,
      viz: {
        type: "svg",
        title: "TPU 单芯片内部数据流与带宽阶梯（以 TPU7x / v6e 为例）",
        sub: "所有算子都被流水线化重叠执行：HBM 按块流式喂给 VMEM，再同步驱动 MXU（矩阵）或 VPU（向量），不等待整张大张量落盘。",
        caption: "注意带宽落差：VMEM（~50 TB/s）≫ HBM（1.6~7.4 TB/s）≫ ICI（90~400 GB/s/轴）≫ PCIe（16~32 GB/s）≫ DCN（3~12.5 GB/s）。",
        svg: `<svg viewBox="0 0 640 250" role="img" aria-label="TPU 单芯片内部架构图：Host PCIe 连接 HBM，HBM 经 VMEM 驱动 MXU 脉动阵列和 VPU 向量单元">
  <defs>
    <marker id="tpu-arch-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-a)"/>
    </marker>
    <marker id="tpu-arch-arr-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <!-- Host CPU -->
  <rect x="18" y="34" width="96" height="106" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="66" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Host CPU</text>
  <text x="66" y="96" text-anchor="middle" font-size="11" fill="var(--fig-muted)">主机 DRAM</text>
  <text x="66" y="116" text-anchor="middle" font-size="11" fill="var(--fig-bad)">DCN 跨切片</text>

  <!-- PCIe arrow -->
  <line x1="114" y1="88" x2="162" y2="88" stroke="var(--fig-muted)" stroke-width="1.8" marker-start="url(#tpu-arch-arr-m)" marker-end="url(#tpu-arch-arr-m)"/>
  <text x="138" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">PCIe</text>
  <text x="138" y="106" text-anchor="middle" font-size="11" fill="var(--fig-muted)">16~32 GB/s</text>

  <!-- TPU Chip Outer Box -->
  <rect x="166" y="18" width="456" height="214" rx="10" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="182" y="38" font-size="12" font-weight="600" fill="var(--fig-a)">TPU 芯片（Chip）</text>

  <!-- HBM -->
  <rect x="182" y="50" width="102" height="126" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="233" y="98" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">HBM</text>
  <text x="233" y="118" text-anchor="middle" font-size="11" fill="var(--fig-muted)">16~192 GiB</text>
  <text x="233" y="138" text-anchor="middle" font-size="11" fill="var(--fig-warn)">1.6~7.4 TB/s</text>

  <!-- ICI bottom bar -->
  <rect x="182" y="188" width="102" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="233" y="208" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">ICI 邻居直连</text>

  <!-- HBM <-> VMEM -->
  <line x1="286" y1="112" x2="336" y2="112" stroke="var(--fig-a)" stroke-width="2.2" marker-start="url(#tpu-arch-arr)" marker-end="url(#tpu-arch-arr)"/>
  <text x="311" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">DMA</text>
  <text x="311" y="130" text-anchor="middle" font-size="11" fill="var(--fig-muted)">流水线</text>

  <!-- TensorCore box -->
  <rect x="340" y="48" width="268" height="172" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
  <text x="354" y="68" font-size="12" font-weight="600" fill="var(--fig-ink)">TensorCore（片内大核）</text>

  <!-- VMEM -->
  <rect x="354" y="78" width="84" height="92" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
  <text x="396" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">VMEM</text>
  <text x="396" y="133" text-anchor="middle" font-size="11" fill="var(--fig-ink)">128 MiB</text>
  <text x="396" y="151" text-anchor="middle" font-size="11" fill="var(--fig-good)">7~22× HBM</text>

  <!-- VMEM -> MXU / VPU arrows -->
  <line x1="440" y1="104" x2="472" y2="104" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#tpu-arch-arr)"/>
  <line x1="440" y1="146" x2="472" y2="146" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#tpu-arch-arr)"/>

  <!-- MXU -->
  <rect x="476" y="78" width="120" height="44" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="536" y="98" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">MXU 脉动阵列</text>
  <text x="536" y="115" text-anchor="middle" font-size="11" fill="var(--fig-muted)">256×256 矩阵乘</text>

  <!-- VPU -->
  <rect x="476" y="128" width="120" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="536" y="147" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">VPU + VREGs</text>
  <text x="536" y="163" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8×128 逐元素/规约</text>

  <!-- Scalar Core -->
  <rect x="354" y="180" width="242" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="475" y="199" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Scalar Core + SMEM（单线程控制流 · 1 DMA/cycle）</text>
</svg>`
      },
      readTip: "左侧原文里的逐元素乘动图（pointwise-product.gif）非常传神：盯住数据如何被切块流式送进 VMEM → VREG → Vector Unit 再流水线写回，矩阵乘的唯一区别只是把数据送进了 MXU 并复用了权重块。",
      pitfall: "很多熟悉 GPU 的工程师一看到 TensorCore 就误以为是矩阵乘子单元——在 TPU 语境下，TensorCore 是相当于 GPU 整个 SM 的大框，里面的 MXU 才是对标 GPU Tensor Core 的矩阵乘硬件。"
    },
    {
      anchor: "TPU Networking",
      title: "2D/3D Torus 与光路开关 OCS：省掉交换机换来万卡扩展，代价是什么？",
      badge: "② 拓扑几何 · 环面绕回与多切片",
      md: String.raw`TPU 和 GPU 在集群网络上走了两条**截然相反**的路线：

- **GPU 路线（层级交换树）**：买大量昂贵的 NVSwitch 与 InfiniBand 交换机，让你在逻辑上感觉任意两张卡「一步直达」；但卡数一涨，交换机层数、线缆数和成本指数级飙升。
- **TPU 路线（ICI 2D/3D Torus 近邻直连）**：彻底取消点对点交换机！每颗芯片直接用高速铜缆/光缆连到物理上紧挨着的 **4 个邻居（2D：v5e / v6e）** 或 **6 个邻居（3D：v4p / v5p / TPU7x）**，完全不经过 CPU 主机。因为每颗芯片的接口数恒定，Google 能以极低成本把 TPU7x 一路扩到 **9216 颗芯片（21 bf16 ExaFLOPs/s）** 的 Superpod！

这套网格网络里有**三个必须刻进脑子的几何陷阱**：
1. **有没有绕回（Wraparound），通信速度差整整 2 倍！** 把一条链的首尾接成环（Torus），最远两点跳数从 $N$ 减半到 $N/2$，而且一条轴上左右两个端口可以**双向满载跑环**。更进一步，TPU 还支持类似莫比乌斯带的 **Twisted Torus（扭曲环面）** 继续缩短平均跳距。
2. **小切片没有绕回！**
   - 推理芯片（v5e / v6e）最大 Pod 为 <code>16×16</code> 2D 环面：只有长度恰好为 **16** 的轴才有绕回（如 <code>8×16</code> 仅长轴有绕回，<code>4×4</code> 两条轴全无绕回）；
   - 训练芯片（v4p / v5p / TPU7x）以 <code>4×4×4</code> 立方体为最小单位，靠 **OCS（光路电路交换机）** 动态重组成任意 <code>4n×4m×4k</code> 并保持绕回；如果你租了 <code>2×2×4</code> 这种非整立方体切片，**绕回消失、通信时间直接翻倍**！
3. **跨切片（Multi-slice）撞上 DCN 断崖**：同一套 ICI 连起来的叫一个 **Slice**；如果模型规模超过单 Pod（如多块 <code>16×16</code> v6e 协同），跨切片通信必须走一条漫长的慢路径：<code>HBM → PCIe → Host CPU → DCN → 目标 Host → PCIe → HBM</code>。在 TPU7x 上，单芯 HBM 是 <code>7.4 TB/s</code>，总双向 ICI 是 <code>1.2 TB/s</code>（每轴 <code>400 GB/s</code>），而 DCN 只有 **<code>12.5 GB/s</code>**——差出整整两个数量级！`,
      viz: {
        type: "svg",
        title: "无绕回小切片（4×4）vs 完整环面 Torus（带绕回环）",
        sub: "左图：4×4 小切片的角落芯片 (0,0) 只有 2 个可用端口，发往 (3,3) 需走 6 跳且无法双向成环；右图：整轴绕回把网格闭合为双向环，距离减半、吞吐翻倍。",
        caption: "这就是为什么课后题 Q5 中 4×4 v5e 从 (0,0) 到 (3,3) 只能用 2×45=90 GB/s 带宽且要跳 6 步（6 µs），而非 4 端口双向环。",
        svg: `<svg viewBox="0 0 640 232" role="img" aria-label="4乘4 无绕回子切片与带绕回环面的 2D Torus 拓扑对比">
  <defs>
    <marker id="tpu-torus-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <!-- Left panel: 4x4 no wraparound -->
  <rect x="18" y="16" width="286" height="200" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="161" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">无绕回小切片（如 v5e 4×4）</text>

  <!-- 4x4 grid edges -->
  <g stroke="var(--fig-line)" stroke-width="1.6">
    <line x1="68" y1="68" x2="236" y2="68"/><line x1="68" y1="102" x2="236" y2="102"/>
    <line x1="68" y1="136" x2="236" y2="136"/><line x1="68" y1="170" x2="236" y2="170"/>
    <line x1="68" y1="68" x2="68" y2="170"/><line x1="124" y1="68" x2="124" y2="170"/>
    <line x1="180" y1="68" x2="180" y2="170"/><line x1="236" y1="68" x2="236" y2="170"/>
  </g>
  <!-- Highlighted 2 egress paths from (0,0) to (3,3) -->
  <path d="M68,68 L236,68 L236,170" fill="none" stroke="var(--fig-b)" stroke-width="2.4"/>
  <path d="M68,68 L68,170 L236,170" fill="none" stroke="var(--fig-b)" stroke-width="2.4" stroke-dasharray="5 3"/>

  <!-- Nodes -->
  <g fill="var(--surface)" stroke="var(--fig-muted)" stroke-width="1.4">
    <circle cx="124" cy="68" r="6"/><circle cx="180" cy="68" r="6"/><circle cx="236" cy="68" r="6"/>
    <circle cx="68" cy="102" r="6"/><circle cx="124" cy="102" r="6"/><circle cx="180" cy="102" r="6"/><circle cx="236" cy="102" r="6"/>
    <circle cx="68" cy="136" r="6"/><circle cx="124" cy="136" r="6"/><circle cx="180" cy="136" r="6"/><circle cx="236" cy="136" r="6"/>
    <circle cx="68" cy="170" r="6"/><circle cx="124" cy="170" r="6"/><circle cx="180" cy="170" r="6"/>
  </g>
  <circle cx="68" cy="68" r="9" fill="var(--fig-a)"/>
  <text x="68" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">0</text>
  <circle cx="236" cy="170" r="9" fill="var(--fig-b)"/>
  <text x="236" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">T</text>

  <text x="161" y="198" text-anchor="middle" font-size="11" fill="var(--fig-ink)">仅 2 端口可用 · 最远 6 跳 · 耗时 ×2</text>

  <!-- Right panel: Torus with wraparound -->
  <rect x="336" y="16" width="286" height="200" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="479" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">完整 Torus（满轴 / OCS 4×4×4）</text>

  <!-- Inner grid -->
  <g stroke="var(--fig-line)" stroke-width="1.6">
    <line x1="400" y1="74" x2="556" y2="74"/><line x1="400" y1="112" x2="556" y2="112"/><line x1="400" y1="150" x2="556" y2="150"/>
    <line x1="400" y1="74" x2="400" y2="150"/><line x1="452" y1="74" x2="452" y2="150"/>
    <line x1="504" y1="74" x2="504" y2="150"/><line x1="556" y1="74" x2="556" y2="150"/>
  </g>
  <!-- Wraparound arcs (horizontal and vertical) -->
  <path d="M400,74 C400,48 556,48 556,74" fill="none" stroke="var(--fig-good)" stroke-width="2.2" stroke-dasharray="5 3" marker-end="url(#tpu-torus-arr)"/>
  <path d="M400,150 C400,176 556,176 556,150" fill="none" stroke="var(--fig-good)" stroke-width="2.2" stroke-dasharray="5 3"/>
  <path d="M400,74 C368,74 368,150 400,150" fill="none" stroke="var(--fig-a)" stroke-width="2.2" stroke-dasharray="5 3"/>
  <path d="M556,74 C588,74 588,150 556,150" fill="none" stroke="var(--fig-a)" stroke-width="2.2" stroke-dasharray="5 3"/>

  <!-- Nodes -->
  <g fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.6">
    <circle cx="400" cy="74" r="6"/><circle cx="452" cy="74" r="6"/><circle cx="504" cy="74" r="6"/><circle cx="556" cy="74" r="6"/>
    <circle cx="400" cy="112" r="6"/><circle cx="452" cy="112" r="6"/><circle cx="504" cy="112" r="6"/><circle cx="556" cy="112" r="6"/>
    <circle cx="400" cy="150" r="6"/><circle cx="452" cy="150" r="6"/><circle cx="504" cy="150" r="6"/><circle cx="556" cy="150" r="6"/>
  </g>
  <text x="479" y="198" text-anchor="middle" font-size="11" fill="var(--fig-ink)">首尾绕回成双向环 · 最大跳数减半（N/2）</text>
</svg>`
      },
      readTip: "左侧原文里的 subslices.png 和 more-subslices.png 画出了真实 TPU 切片被切出来时的绕回断开位置，配合这里的结构图一眼就能看懂为什么 8×16 只有长轴能双向成环。",
      pitfall: "很多人在云上申请 TPU 时随便选一个芯片数，却忘了检查各维长度：在 3D 训练芯片（v4p/v5p/7x）上，只有每个维都是 4 的倍数且构成整块 4×4×4 立方体拼接时，OCS 光路绕回才生效。"
    },
    {
      anchor: "Key Takeaways",
      title: "规格表背后的隐形规律：为什么 TPU v6e 的临界批飙到了 575？",
      badge: "③ 规格查表 · 代际演进与 3 条硬约束",
      md: String.raw`原文的 <code>TPU specs</code> 表格乍看只是一堆枯燥数字，但如果你顺手把**每代的 bf16 算力 ÷ HBM 带宽**除一下，会立刻挖出一个极其反直觉的工程真相：

| TPU 型号 | 拓扑 | 单芯 HBM | HBM 带宽 | bf16 算力 | **HBM 临界批 $B_\text{crit}$** | 单轴 ICI（双向） | MXU 对齐 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **TPU v5e** | 2D <code>16×16</code> | 16 GiB | 0.82 TB/s | 197 TF | **240** | 90 GB/s | 128 |
| **TPU v5p** | 3D <code>16×20×28</code> | 96 GiB | 2.80 TB/s | 459 TF | **164** | 180 GB/s | 128 |
| **TPU v6e** | 2D <code>16×16</code> | 32 GiB | 1.60 TB/s | 920 TF | **575（！）** | 180 GB/s | **256** |
| **TPU7x** | 3D <code>4×4×576</code> | 192 GiB | 7.40 TB/s | 2310 TF | **312** | 180 GB/s（每链路） | **256** |

盯住 **TPU v6e（Trillium）** 那一行！从 v5e 升级到 v6e，bf16 算力暴涨了 **4.7 倍**，而 HBM 带宽只翻了 **2 倍**——结果 v6e 的 HBM 临界批从 240 一路飙升到 **<code>575 tokens</code>**！这意味着在 v6e 上跑小 batch 推理，如果不做量化（如 int8/int4 权重量化）或不够大的批处理，你的 MXU 利用率反而更容易掉进红区；而旗舰 **TPU7x** 把 HBM 带宽一口气拉到 <code>7.4 TB/s</code>，才把临界批重新拉回 <code>312</code> 的舒适区。

此外，务必把这一节的 **3 条硬约束**贴在工位旁：
1. **维度对齐 256（旧代 128）**：权重矩阵两维若不是 MXU 边长的整数倍，XLA 会自动零填充（padding），白烧算力与显存；
2. **低精度只加速 MXU，不加速 VPU**：v6e 的 int8/int4 矩阵乘能快 2×/4×，TPU7x 的 fp8 快 2×，但 VPU 向量算子（Softmax、Norm、激活函数）依然跑在 fp32/bf16；
3. **信道匹配原则**：往 HBM / ICI / PCIe / DCN 每条管道里塞的通信字节数，必须和它的带宽成比例，绝不能拿慢管道（PCIe/DCN）做高频同步。`,
      readTip: "左侧表格把 ICI 区分成了 one-way（单向）和 bidi（双向）两列：记住公式里只要有完整环（wraparound），就用双向带宽；没有环时立刻降回单向带宽。",
      pitfall: "注意 TPU7x 在正文「TPU Networking」里写了总双向 ICI 1200 GB/s（每轴 400 GB/s），而规格表按单链路口径写了 90 / 180 GB/s——实际估算跨芯片并行时要确认口径是「单链路」还是「单轴聚合」。"
    },
    {
      anchor: "Worked Problems",
      title: "6 道课后实战题全透视：从 7.8ms 延迟下界到 4 级流水线终极 BOSS 题",
      badge: "④ 实战演练 · 统一解题模板",
      md: String.raw`这 6 道题层层加码，把全章公式变成了真实的工程手感：
- **Q1（采样延迟物理下界）**：200B bf16 模型（400 GB）切给 32 颗 v6e（单芯 12.5 GB ÷ 1.6 TB/s）→ **每步采样光读权重就要 <code>7.8 ms</code>**。这就是单请求 Decode 延迟无法突破的物理底线（除非多加卡、量化或投机解码）。
- **Q2（整座 Pod 算账）**：v5e 满 Pod <code>16×16</code> = 32 台主机、256 核、51 PFLOPs、4 TiB HBM；v5p 满 Pod <code>16×20×28</code> = 2240 台主机、17920 核、**4.1 ExaFLOPs、840 TiB HBM**。
- **Q3（PCIe 卸载的残酷真相）**：若把 bf16 权重放在主机 CPU 内存，经 16 GB/s PCIe 喂给单颗 v6e（920 TF），需要 **$B > \frac{9.2\times 10^{14}}{1.6\times 10^{10}} \approx 57{,}500$ tokens** 才能吃满算力！一句话判了「交互式低延迟推理用 CPU 卸载权重」的死刑。
- **Q4（精确字节 + VMEM 威力）**：在单颗 v5e 上跑 <code>int8[B, 4096] @ int8[4096, 16384]</code>，计入精确激活字节后 HBM 临界批从 240 微升至 **267**；一旦挪进带宽 22× 的 VMEM，临界批直接暴跌到 **<code>B &gt; 11</code>**（实战约 20）！
- **Q5（时延 + 带宽双项模型）**：<code>4×4</code> 无绕回 v5e 从 <code>(0,0)</code> 发 <code>17 MB</code> 到 <code>(3,3)</code>，2 端口并发带宽 <code>90 GB/s</code> 耗时 <code>188 µs</code>，加上 6 跳 × <code>1 µs</code> 传播延迟 = **<code>194 µs</code>**（记住：总耗时 = 传播延迟 + 字节/带宽，小消息看延迟、大消息看带宽）。
- **Q6（终极综合题：16 GB 卸载矩阵跨 4×4 切片汇聚相乘）**：用下方步进器亲眼看一遍 4 级流水线到底卡在哪一步！`,
      viz: {
        type: "stepper",
        title: "终极 BOSS 题（Q6）四级流水线逐段拆解",
        sub: "16 GB int8 大矩阵均匀散落在 4×4 TPU v5e（2 台主机）的 CPU DRAM 里，要全部聚到 TPU(0,0) 并乘一个 bf16[8, 131072] 向量。怎么搬最快、卡在哪一级？",
        caption: "核心思路：先选路线（绝不走慢 DCN，而是 16 条 PCIe 并行入 HBM 再走 ICI 汇聚），再算四级各自耗时取 max。",
        steps: [
          {
            label: "第 1 级 · 16 条 PCIe 并行加载",
            metrics: [
              { label: "单卡数据量", value: "16 GB / 16 = 1 GB", tone: "accent" },
              { label: "并发链路", value: "16 条 PCIe 同步跑", tone: "good" },
              { label: "本级耗时", value: "63 ms", tone: "warn" }
            ],
            bars: [
              { label: "① PCIe 读入 HBM", pct: 38, text: "63 ms", tone: "warn" },
              { label: "② ICI 汇聚至 (0,0)", pct: 100, text: "167 ms（瓶颈！）", tone: "bad" },
              { label: "③ HBM → MXU", pct: 12, text: "20 ms", tone: "accent" },
              { label: "④ MXU 计算 FLOPs", pct: 2, text: "1.4 ms", tone: "good" }
            ],
            note: String.raw`**路线抉择先赢一半：** 千万别把 Host 1 上的 8 GB 先经 DCN（仅 <code>3.125 GB/s/芯</code>）传给 Host 0 再挤过单主机 PCIe！正确姿势是让 **16 颗芯片同时通过各自 16 GB/s 的 PCIe 把 1 GB 分片拉进本地 HBM**：$\frac{16\text{ GB}}{16 \times 16\text{ GB/s}} \approx \mathbf{63\text{ ms}}$。`
          },
          {
            label: "第 2 级 · 2 端口 ICI 汇聚（全场瓶颈！）",
            metrics: [
              { label: "目标接收量", value: "15 GB → TPU(0,0)", tone: "bad" },
              { label: "角落可用端口", value: "仅 2 条（无绕回！）", tone: "bad" },
              { label: "本级下界耗时", value: "167 ms", tone: "bad" }
            ],
            bars: [
              { label: "① PCIe 读入 HBM", pct: 38, text: "63 ms", tone: "warn" },
              { label: "② ICI 汇聚至 (0,0)", pct: 100, text: "167 ms（全场最慢）", tone: "bad" },
              { label: "③ HBM → MXU", pct: 12, text: "20 ms", tone: "accent" },
              { label: "④ MXU 计算 FLOPs", pct: 2, text: "1.4 ms", tone: "good" }
            ],
            note: String.raw`**为什么卡死在这里？** 因为 <code>4×4</code> v5e 没有绕回，角落里的 <code>TPU(0,0)</code> 只有右、下 **2 个 ICI 接收口**，聚合入向带宽仅 $2 \times 45 = 90\text{ GB/s}$。其余 15 颗卡要把 15 GB 塞进这 2 个口，理论下界就是 $\frac{15\text{ GB}}{90\text{ GB/s}} = \mathbf{167\text{ ms}}$！`
          },
          {
            label: "第 3 级 · HBM 读入 MXU",
            metrics: [
              { label: "搬运字节", value: "16 GB（权重）+ 2 MB", tone: "accent" },
              { label: "v5e HBM 带宽", value: "820 GB/s", tone: "good" },
              { label: "本级耗时", value: "20 ms", tone: "accent" }
            ],
            bars: [
              { label: "① PCIe 读入 HBM", pct: 38, text: "63 ms", tone: "warn" },
              { label: "② ICI 汇聚至 (0,0)", pct: 100, text: "167 ms", tone: "bad" },
              { label: "③ HBM → MXU", pct: 12, text: "20 ms（轻松被隐藏）", tone: "accent" },
              { label: "④ MXU 计算 FLOPs", pct: 2, text: "1.4 ms", tone: "good" }
            ],
            note: String.raw`数据到了 <code>TPU(0,0)</code> 的 HBM 后，只需要把它流进 MXU。激活向量 <code>bf16[8, 128K]</code> 仅 2 MB 可忽略不计，读 16 GB 权重耗时 $\frac{16\text{ GB}}{820\text{ GB/s}} \approx \mathbf{20\text{ ms}}$。`
          },
          {
            label: "第 4 级 · MXU 矩阵乘与流水线总评",
            metrics: [
              { label: "总 FLOPs", value: "2.7 × 10^11", tone: "accent" },
              { label: "纯计算时间", value: "1.4 ms（几乎为零）", tone: "good" },
              { label: "流水线总耗时", value: "≥ 167 ms（实测 ~200 ms）", tone: "bad" }
            ],
            bars: [
              { label: "串行上界（四级相加）", pct: 100, text: "251 ms", tone: "warn" },
              { label: "流水线下界（max）", pct: 67, text: "167 ms（被 ICI 锁死）", tone: "bad" },
              { label: "真实估算（含不完美重叠）", pct: 80, text: "~200 ms", tone: "accent" }
            ],
            note: String.raw`计算只花区区 **1.4 ms**，不到 ICI 传输的 1%！把四级按流水线重叠起来，瓶颈就是最慢的那一级 **167 ms**（考虑负载不均和重叠损耗，工程估值约 **200 ms**）。记住这个四级拆解法——所有异构/多级搬运题都是同一套模板！`
          }
        ]
      },
      readTip: "左侧 Q6 的配图 challenge-problem.png 直观画出了「每颗 TPU 既有纵向 PCIe 连主机、又有横向 ICI 跨主机直连邻居」——这正是选项 (2) 碾压选项 (1) 的物理前提。",
      pitfall: "做 Q5/Q6 类题目时极易犯的一个错：把双向 ICI 带宽（90 GB/s）当成单向接收带宽。记住「双向 = 发 45 + 收 45」，如果数据只是单向涌入 TPU(0,0)，每个端口的接收上限是 45 GB/s，不是 90 GB/s！"
    },
    {
      anchor: "Appendix A: More on TPU internals",
      title: "附录 A 拆解：8×128 VPU 几何与「1 核控 4096 ALU」的代价",
      badge: "⑤ 芯片微架构 · VPU 与 Scalar Core",
      md: String.raw`写 Pallas / Triton 底层算子时，必须看清 MXU 旁边的另外两个部件（以下以 TPU7x 为基准）：

1. **VPU（8×128 二维 SIMD 阵列）与 VREGs**：
   - 每个核有 64 个 32-bit 向量寄存器（VREG），每个形状 <code>(8, 128)</code>，总计 <code>64 × 8 × 128 × 4 = 256 KB/核</code>；每周期最多 4 次 VMEM 读写（<code>3读1写</code> 或 <code>2读2写</code>）。
   - VPU 的 <code>(8, 128)</code> 网格叫 **8 个 sublane（子通道）× 128 个 lane（通道）**，每格塞 4 个独立 ALU。在 2.2 GHz 时，单核 fp32 算力 = <code>8 × 128 × 4 × 2.2e9 = 9 TFLOPs/s</code>（打包 bf16 翻倍到 <code>18 TFLOPs/s</code>）——**比单核 MXU 的 <code>1.15 PFLOPs/s</code> 慢了足足 64 倍！** 这意味着哪怕模型里只有 2% 的运算落到 VPU，也可能和 98% 的矩阵乘花一样长的时间。
   - **黄金布局法则**：沿 **sublane（长度为 8）** 做归约只需 1 周期的片内 shuffle（滚 4、2、1 三步搞定）；但**跨 lane（长度为 128）** 归约必须走昂贵缓慢的 **XLU（跨通道单元）**！这和 GPU 上「Warp 内 shuffle 极快、跨 Warp 必须走 SMEM」完全同构。
2. **极度精简的单线程 Scalar Core**：
   - 仅用 **1 个标量控制核**，去指挥 4096 个 VPU ALU、2 个 MXU、2 个 XLU 和多个 DMA 引擎（每周期只能发 1 个 DMA 请求）。
   - **双刃剑**：省掉海量控制电路面积，换来超高能效与性价比；代价是**几乎没法做数据依赖的复杂分支**，极度依赖 XLA 编译器把一切调度静态排好。`,
      readTip: "左侧 Pop Quiz 演示了怎么从频率和 ALU 个数反推 VPU 峰值算力，这个心算套路在 Ch 12（反推 H100/B200 CUDA Core 算力和主频）还会原样再用一次。",
      pitfall: "写 TPU 自定义算子（Pallas）时，如果你把 Softmax 的归约轴不小心排在了 128 的 lane 维而不是 8 的 sublane 维，就会疯狂触发 XLU 瓶颈，算子速度掉好几倍。"
    },
    {
      anchor: "Appendix B: How does a systolic array work?",
      title: "附录 B 脉动阵列几何：为什么矩阵小于 256×256 就白烧硅片？",
      badge: "⑥ 3B1B 脉动波前 · 对齐填充的物理根源",
      md: String.raw`「脉动阵列（Systolic Array）」名字听着玄乎，直觉其实就是**心脏泵血一样、让数据按节拍在二维乘加方阵里接力流动**，彻底省掉每算一步就读写寄存器的庞大能耗。

把 TPU v6e/7x 的 <code>256×256</code>（65,536 个 MAC 单元）缩小成下面的 <code>4×4</code> 小方阵，一眼看懂全过程：
1. **权重 $W$（RHS，如 <code>256×256</code>）** 从上方加载并驻留在网格里（Weight-stationary 视角，或随节拍向下加载）；
2. **激活 $X$（LHS，如 <code>8×256</code>）** 按**斜对角线错开节拍（staggered wavefront）**从左侧水平推进——第 0 行最先进入，第 1 行晚 1 拍，第 2 行晚 2 拍……
3. 每个格子在每一拍做同一件事：**把左来的 $x$ 乘上本地 $w$，加上上方传来的部分和，把新部分和传给下一格，同时把 $x$ 原封不动传给右邻**！

这样一来，一旦渡过最初的**流水线气泡（pipeline bubble）**，满载状态下每 4 个周期就吐出整整一块 <code>f32[8, 256]</code> 结果，新矩阵紧挨着无缝接上，**65,536 个乘法器每拍全在干活**！

但几何约束也随之而来：如果你的矩阵只有 <code>64×64</code>，硬件方阵还是物理焊死的 <code>256×256</code>，剩下的 <code>15/16</code> 个乘加单元只能填 0 空转！更进一步，当一颗 TPU 有多个 MXU（v4/v5 有 4 个、v6e/7x 有 2 个）时，切块维度必须大于 **<code>256 × MXU 数量</code>** 才能把所有阵列同时喂饱。`,
      viz: {
        type: "svg",
        title: "脉动阵列（Systolic Array）对角波前流动示意图（4×4 缩微版）",
        sub: "激活 X 错拍从左向右穿行、权重 W 驻留方格、累加部分和 P 逐拍向下汇出——无须反复回写寄存器，却要求矩阵尺寸贴合方阵边长。",
        caption: "真实硬件将此 4×4 网格放大为 128×128（v3~v5）或 256×256（v6e/7x），满载时每 4 周期吞吐一次 [8,256]×[256,256]。",
        svg: `<svg viewBox="0 0 640 226" role="img" aria-label="4乘4 脉动阵列数据波前流动图：左侧激活错拍输入，方格驻留权重，下方流出累加结果">
  <defs>
    <marker id="tpu-sys-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-a)"/>
    </marker>
    <marker id="tpu-sys-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <!-- Left staggered LHS activations -->
  <text x="108" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">LHS 激活 X（按对角错拍左入）</text>
  <rect x="136" y="40" width="44" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="158" y="55" text-anchor="middle" font-size="11" fill="var(--fig-ink)">x₀,₀</text>
  <rect x="86" y="40" width="44" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="108" y="55" text-anchor="middle" font-size="11" fill="var(--fig-ink)">x₁,₀</text>

  <rect x="106" y="74" width="44" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="128" y="89" text-anchor="middle" font-size="11" fill="var(--fig-ink)">x₀,₁</text>
  <rect x="56" y="74" width="44" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="78" y="89" text-anchor="middle" font-size="11" fill="var(--fig-ink)">x₁,₁</text>

  <rect x="76" y="108" width="44" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="98" y="123" text-anchor="middle" font-size="11" fill="var(--fig-ink)">x₀,₂</text>

  <rect x="46" y="142" width="44" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="68" y="157" text-anchor="middle" font-size="11" fill="var(--fig-ink)">x₀,₃</text>

  <!-- Feed arrows -->
  <line x1="184" y1="51" x2="212" y2="51" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#tpu-sys-arr-g)"/>
  <line x1="154" y1="85" x2="212" y2="85" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#tpu-sys-arr-g)"/>
  <line x1="124" y1="119" x2="212" y2="119" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#tpu-sys-arr-g)"/>
  <line x1="94" y1="153" x2="212" y2="153" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#tpu-sys-arr-g)"/>

  <!-- 4x4 MXU Grid -->
  <text x="308" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">MXU 乘加网格（RHS 权重 W 驻留）</text>
  <g stroke="var(--fig-a)" stroke-width="1.3">
    <!-- Row 0 -->
    <rect x="218" y="38" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="266" y="38" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="314" y="38" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="362" y="38" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <!-- Row 1 -->
    <rect x="218" y="72" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="266" y="72" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="314" y="72" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="362" y="72" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <!-- Row 2 -->
    <rect x="218" y="106" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="266" y="106" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="314" y="106" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="362" y="106" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <!-- Row 3 -->
    <rect x="218" y="140" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="266" y="140" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="314" y="140" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
    <rect x="362" y="140" width="42" height="26" rx="4" fill="var(--accent-soft)"/>
  </g>
  <g text-anchor="middle" font-size="11" fill="var(--fig-ink)">
    <text x="239" y="55">w₀₀</text><text x="287" y="55">w₀₁</text><text x="335" y="55">w₀₂</text><text x="383" y="55">w₀₃</text>
    <text x="239" y="89">w₁₀</text><text x="287" y="89">w₁₁</text><text x="335" y="89">w₁₂</text><text x="383" y="89">w₁₃</text>
    <text x="239" y="123">w₂₀</text><text x="287" y="123">w₂₁</text><text x="335" y="123">w₂₂</text><text x="383" y="123">w₂₃</text>
    <text x="239" y="157">w₃₀</text><text x="287" y="157">w₃₁</text><text x="335" y="157">w₃₂</text><text x="383" y="157">w₃₃</text>
  </g>

  <!-- Downward partial sum arrows -->
  <line x1="239" y1="168" x2="239" y2="194" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#tpu-sys-arr)"/>
  <line x1="287" y1="168" x2="287" y2="194" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#tpu-sys-arr)"/>
  <line x1="335" y1="168" x2="335" y2="194" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#tpu-sys-arr)"/>
  <line x1="383" y1="168" x2="383" y2="194" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#tpu-sys-arr)"/>
  <text x="311" y="213" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">累加和 f32 输出流下（y₀, y₁, y₂, y₃）</text>

  <!-- Right explanation box -->
  <rect x="424" y="38" width="198" height="162" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="438" y="60" font-size="12" font-weight="600" fill="var(--fig-ink)">每格每拍只做 1 件事：</text>
  <text x="438" y="82" font-size="11" fill="var(--fig-a)">p_out = p_in + x · w</text>
  <text x="438" y="102" font-size="11" fill="var(--fig-muted)">• x 向右接力给邻格</text>
  <text x="438" y="121" font-size="11" fill="var(--fig-muted)">• p 向下接力累加</text>
  <line x1="438" y1="136" x2="608" y2="136" stroke="var(--fig-line)"/>
  <text x="438" y="156" font-size="11" font-weight="600" fill="var(--fig-warn)">硬件硬约束：</text>
  <text x="438" y="175" font-size="11" fill="var(--fig-ink)">尺寸须对齐 256 的倍数</text>
  <text x="438" y="192" font-size="11" fill="var(--fig-muted)">否则空单元填 0 浪费硅片</text>
</svg>`
      },
      readTip: "左侧原文附带了三段非常经典的动态 GIF（systolic-array.gif 等）展示对角线波前如何穿过方阵，配合右侧这张静态解剖图看，5 秒就能建立终身难忘的视觉模型。",
      pitfall: "别以为只有模型隐藏维需要对齐 128/256：在多卡张量并行切分之后，单卡分到的局部维度（如 F/TP 或词表分片）同样要对齐 MXU 边长，否则每张卡都在白白垫 0！"
    }
  ],
  checks: [
    {
      q: "为什么在 TPU v5p / TPU7x 上租一块 2×2×4 的切片，跨卡通信耗时会比 4×4×4 整块翻倍？",
      a: String.raw`因为 3D TPU 的环面绕回环（wraparound）由光路交换机 **OCS** 提供，而 OCS 的最小重配置颗粒度是完整的 <code>4×4×4</code> 立方体。<code>2×2×4</code> 不是整立方体，拿不到绕回连接，环断成了链——最远距离加倍且无法在单轴上双向跑满全环，通信耗时因此接近翻倍。`
    },
    {
      q: "从规格表看，TPU v6e 相比 v5e 的 bf16 算力涨了 4.7 倍，为什么小 batch 推理工程师反而要更小心它的 Roofline？",
      a: String.raw`因为 v6e 的 HBM 带宽只涨了 2 倍（0.82 → 1.6 TB/s），远慢于 bf16 算力增速（197 → 920 TF），导致单芯 bf16 HBM 临界批从 **240 飙升到 575**。如果不靠量化（int8/int4 权重）或放大并发批大小，v6e 在小 batch 下极易深陷带宽受限区。`
    },
    {
      q: "为什么在交互式大模型推理里，把冷门权重卸载到 CPU 主机内存（Host Offload）几乎不可行？",
      a: String.raw`对照课后题 Q3 的数字：TPU v6e 的算力高达 920 TFLOPs/s，而 PCIe 带宽仅 16~32 GB/s，两者相差 4~5 个数量级，导致经 PCIe 读权重的临界批高达 **2.8万~5.7万 tokens**！交互式场景根本凑不出这么大的批，算力单元 99.9% 的时间都在干等 PCIe。`
    }
  ]
});
