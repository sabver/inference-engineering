window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/choosing-the-right-gpu.md", {
  title: "选对 GPU：用显存、带宽、算力与互联四个硬数字拍板",
  enTitle: "Choosing the right GPU",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 14,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  secondaryModelLabel: "副模型 · 3B1B 数值直觉",
  modelWhy: "GPU 选型最怕被厂商纸面峰值 TFLOPS 带偏；用 Diátaxis 场景分诊台锁定卡型区间，再叠加 3Blue1Brown 式的四维硬数字手算与二维象限图，就能一眼看穿每张卡的真实上限。",
  tldr: String.raw`LLM 推理选卡只盯 **4 个硬数字**：**VRAM 容量**决定模型与并发装不装得下，**HBM 带宽**直接卡死 Decode 生成速度天花板，**Tensor Core 算力与原生精度（FP8/FP4）**决定 Prefill 速度，**NVLink / InfiniBand 互联**决定多卡扩展效率。`,
  crux: String.raw`为什么一张 80GB H100 跑 70B FP16 模型（假设装得下 140GB 权重），哪怕把计算核心性能翻 10 倍，单流生成速度也**绝不可能超过 $\frac{3350\text{ GB/s}}{140\text{ GB}} \approx 24\text{ tokens/s}$**？看懂这道除法，你就超越了 80% 只看 TFLOPS 跑分表选卡的人。`,
  related: [
    { href: "ch/02-roofline.html", label: "第 02 章 · Roofline 算力与带宽瓶颈" },
    { href: "ch/05-gpu-model.html", label: "第 05 章 · GPU 硬件抽象与 HBM" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 多卡张量并行与互联" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 云端 GPU 租用与实操" },
    { href: "ch/F-concepts.html#c-hbm-sram", label: "附录 F · HBM 与片上 SRAM" }
  ],
  glossary: [
    { en: "VRAM / HBM", zh: "高带宽显存", hint: "GPU 封装内紧贴计算芯片的堆叠显存，容量与带宽同时决定推理上限" },
    { en: "Memory-bound (Decode)", zh: "访存受限（解码阶段）", hint: "每吐 1 个 token 都要重读全模型权重，算得少读得多，瓶颈在 HBM 带宽" },
    { en: "Compute-bound (Prefill)", zh: "算力受限（预填充阶段）", hint: "并行消化整段长 Prompt，算术强度高，瓶颈在 Tensor/Matrix Core FLOPS" },
    { en: "Native FP8 / FP4", zh: "原生低精度硬件支持", hint: "A100 无原生 FP8；H100/H200 起支持原生 FP8；B200/MI355X 起支持原生 FP4" },
    { en: "NVLink / Infinity Fabric", zh: "机内高速互联", hint: "同机多卡直连通道，H100 NVLink 双向 900 GB/s，约 PCIe 5.0 的 7 倍" },
    { en: "GPU CAP Theorem", zh: "GPU 基础设施不可能三角", hint: "控制权（Control）、按需可得性（Availability）与低价（Price）难以三者兼得" },
    { en: "CUDA Driver vs. Toolkit", zh: "驱动版本 vs 工具包版本", hint: "硬铁律：宿主机 Driver 支持的 CUDA 版本必须 ≥ 框架编译用的 Toolkit 版本" }
  ],
  heroViz: {
    type: "decision",
    title: "按模型规模与 SLA 选型数据中心 GPU",
    sub: "融合原文 <GPUTable /> 全部 10 款 NVIDIA & AMD 实测规格，按你的目标模型量级与成本约束直接给出选卡与避坑方案。",
    choices: [
      {
        label: "轻量 7B–9B（L4 / T4 / L40S）",
        metrics: [
          { label: "显存区间", value: "16 / 24 / 48 GB", tone: "good" },
          { label: "带宽区间", value: "300–864 GB/s", tone: "warn" },
          { label: "适配代表", value: "Llama-3-8B / Qwen3.5-9B", tone: "accent" }
        ],
        summary: String.raw`小模型分类、摘要、私有客服与开发测试环境，核心诉求是**单卡低时薪与高云端可得性**。NVIDIA L4（24GB / 300 GB/s）在各大云普遍现货充足；L40S（48GB / 864 GB/s）则兼顾更大显存、原生 FP8 与较高性价比。`,
        recommend: String.raw`8B 模型优先用 FP8/INT4 量化跑在 **L4 (24GB)** 或 **L40S (48GB)**，给 KV Cache 留足至少 8–20GB 并发空间；T4 (16GB) 仅建议跑 4-bit 量化小模型或 Embedding。`,
        avoid: String.raw`L4 带宽仅 300 GB/s（不到 H100 的 1/10），不要指望它在 FP16 下给出极快单流生成速度，也不要硬塞 32B 模型再跨多卡 PCIe 硬拼。`
      },
      {
        label: "主力 20B–70B（A100 vs H100）",
        metrics: [
          { label: "单卡显存", value: "80 GB HBM", tone: "accent" },
          { label: "带宽跃迁", value: "2.0 → 3.35 TB/s", tone: "good" },
          { label: "精度分水岭", value: "H100 起支持原生 FP8", tone: "warn" }
        ],
        summary: String.raw`企业最常见的主力战场。同样是 80GB 显存，**H100 相比 A100 有三重降维打击**：HBM 带宽快 1.68×（Decode 更快）、原生 FP8 令吞吐与显存等效翻倍、NVLink 达 900 GB/s。`,
        recommend: String.raw`跑 **27B–32B Dense**（如 Qwen3.8-27B、Gemma-4-31B）或 **70B FP8** 时优先选 **H100 SXM**；仅当手头有极低折扣 A100 且模型用 BF16/INT8/AWQ 时才继续留在 A100。`,
        avoid: String.raw`千万别在 A100 上部署依赖原生 FP8 Tensor Core 的新模型——A100 缺乏硬件 FP8 支持，被迫反量化回 FP16 会直接抹平性能收益。`
      },
      {
        label: "百 B 旗舰 / 长上下文（H200 / MI300X）",
        metrics: [
          { label: "单卡显存", value: "141 GB / 192 GB", tone: "good" },
          { label: "HBM 带宽", value: "4.8 / 5.3 TB/s", tone: "good" },
          { label: "适配代表", value: "DeepSeek-R1 / MiniMax-M3", tone: "accent" }
        ],
        summary: String.raw`当模型跃升至 120B–685B 或业务需要 128K–1M 超长上下文时，80GB 卡被迫开高倍率张量并行（TP=8），通信损耗剧增。**H200 (141GB)** 与 **AMD MI300X (192GB)** 靠超大单卡 HBM 把原本要 2 节点的模型塞回单机 8 卡！`,
        recommend: String.raw`原文明确举例：671B 参数的 **DeepSeek-V3 / R1** 在 FP8 下刚好由 **8× H200 (总计 1.13 TB)** 或 **8× MI300X (1.54 TB)** 单节点吃下；若软件栈已验证 vLLM/SGLang ROCm 稳定，MI300X 单位显存性价比极有竞争力。`,
        avoid: String.raw`选 AMD MI300X/MI325X 前，务必先在目标版本 ROCm 上实测你所需的特定 kernel（如 MLA、FP8 GEMM、FlashAttention），切忌假设所有 CUDA 新特性零延迟同步。`
      },
      {
        label: "万亿级 / 原生 FP4（B200 / MI355X）",
        metrics: [
          { label: "单卡显存", value: "192 GB / 288 GB", tone: "good" },
          { label: "HBM 带宽", value: "8.0 TB/s", tone: "good" },
          { label: "杀手锏", value: "原生 FP4 硬件加速", tone: "accent" }
        ],
        summary: String.raw`面向 800B–2.8T 级前沿 MoE（如原文 ModelExplorer 中的 DeepSeek-V4-Pro 1.6T、Kimi-K3 2.8T）以及超高并发低延迟生产集群，**8.0 TB/s 带宽 + 原生 FP4** 把单位 token 成本压到新台阶。`,
        recommend: String.raw`当你的业务已经跑到大规模稳态吞吐，且推理框架已适配 NVFP4 / MXFP4（如 MAX、TRT-LLM、SGLang 新版）时，按「每百万 token 总成本」而不是「单卡时薪」评估 B200 / MI355X。`,
        avoid: String.raw`如果你的并发还很低或框架仍只能跑 BF16，盲目租顶级 B200 往往会把昂贵的 8 TB/s 带宽闲置在 10% 利用率以下。`
      }
    ],
    caption: "所有卡型显存与带宽数据均核对自原文 React 组件 <GPUTable />（T4/L4/A100/H100/H200/B200 与 MI250/MI300X/MI325X/MI355X）。"
  },
  sections: [
    {
      anchor: "GPUs vs. Graphics Cards vs. Accelerators",
      title: "先正名：GPU 芯片、显卡整卡与 AI 加速器别混为一谈",
      badge: "概念厘清",
      md: String.raw`看云厂商报价和硬件白皮书时，三个词经常被混用，其实存在严格的包含关系：

- **GPU（芯片本体）**：真正执行数千路并行计算的硅片「大脑」。
- **Graphics Card（完整板卡）**：芯片 + 显存（VRAM）+ 供电 + 散热 + 接口的完整硬件模组（数据中心常呈 SXM 模组或 PCIe 加速卡形态，甚至无显示输出口）。
- **Accelerator（加速器大类）**：一切专用计算硬件的统称——GPU 只是其中一种，此外还有 Google TPU、Intel NPU、FPGA 等。

**一句话记忆**：所有显卡里都有 GPU，所有 GPU 都是加速器，但**不是所有加速器都是 GPU**。`,
      readTip: "左侧这节很轻快，1 分钟扫过即可，重点记住 SXM 模组卡与消费级 PCIe 显卡在散热、供电与互联上完全不是一回事。",
      pitfall: "同样叫「H100」，云上经常有 H100 PCIe（带宽 ~2.0 TB/s，无完整 NVSwitch）和 H100 SXM（带宽 3.35 TB/s，900 GB/s NVLink）两种版本——租卡下单前一定要看清是 SXM 还是 PCIe！"
    },
    {
      anchor: "Why GPU choice matters for inference",
      title: "为什么 LLM 选卡的本质是「按工作负载配准性价比」",
      badge: "核心权衡",
      md: String.raw`原文用两个极端例子画出了选卡谱系的两端：
- **旗舰巨兽**（如 671B 参数的 DeepSeek-V3.1）：必须动用 H200 / MI300X 级别的大显存、高带宽集群才能释放全部潜力；
- **轻量主力**（如 Llama-3.1-8B）：跑在 NVIDIA L4 或 AMD MI250 上就能拿到极佳的性价比。

**选错卡的两种对称亏损**：
1. **配小了（Under-provisioned）**：显存顶满导致并发锁死、HBM 带宽拖垮单流生成速度，被迫加更多节点，通信开销与单 token 成本反升；
2. **配大了（Over-provisioned）**：拿 8× H200 去扛每天几万次 8B 短文本请求，GPU 利用率常年低于 5%，每一分钱都在为空气买单。`,
      readTip: "把这一节当作全篇的总目标陈述：目标不是买最快的卡，而是买「在满足 TTFT/ITL 延迟红线下，每百万 token 成本最低」的卡。",
      pitfall: "不要直接拿游戏显卡天梯图或单张基准跑分当作 LLM 选卡依据——同一个 GPU 在短 Prompt 高并发与长 Prompt 低并发下的胜负关系可能完全反转。"
    },
    {
      anchor: "Understanding GPU types",
      title: "消费卡、工作站卡与数据中心卡：三条产品线的真实边界",
      badge: "硬件分层",
      md: String.raw`别被「RTX 4090 算力好像也不低」迷惑，三类卡的工程定位泾渭分明：

| 类别 | 代表型号 | 显存与互联特征 | 真正适合的场景 |
| :--- | :--- | :--- | :--- |
| **消费级（Consumer）** | RTX 4090 / RX 7900 XTX | 24GB GDDR6X、无高速多卡互联、无 ECC | 个人本地实验、小模型原型、低成本非关键任务 |
| **工作站级（Workstation）** | RTX A6000 / Radeon Pro W6800 | 48GB 级显存、主动散热、单机友好 | 团队内部研发机、3D/多模态原型、单机中模型调试 |
| **数据中心级（Data Center）** | A100 / H100 / H200 / B200 / MI300X / MI355X | 40–288GB HBM、TB/s 级带宽、NVLink/Infinity Fabric、MIG 切分、ECC | **企业生产级 LLM 推理与多机集群唯一主力** |`,
      readTip: "重点看数据中心卡独有的三件套：超大 HBM 容量、高速卡间互联（NVLink）和 MIG 硬件多租户隔离。",
      pitfall: "除了显存和互联，消费级显卡还有常被忽略的合规雷区：NVIDIA GeForce 驱动 EULA 限制在商业数据中心大规模部署消费卡，且缺乏 7×24 满载的 ECC 纠错与质保。"
    },
    {
      anchor: "Key considerations for choosing GPUs",
      title: "拍板选卡的 6 维硬核核对单（含 3B1B 手算直觉）",
      badge: "核心机制 · 四大硬数字",
      md: String.raw`这是全篇含金量最高的一节。把左侧 6 个子标题浓缩成 **4 个硬件公式 + 2 个系统约束**：

### ① 显存容量（VRAM）—— 先过「装得下」门槛
显存必须同时装下 **静态权重 + 动态 KV Cache + 激活与框架缓冲**。原文实算：DeepSeek V3/R1（671B）需要 **8× H200（每张 141GB）**；量化后的 Phi-3 可缩进 16–24GB。上线后真正吃爆显存的往往不是权重，而是**随序列长度和并发数线性膨胀的 KV Cache**。

### ② 显存带宽（Memory Bandwidth）—— 卡死 Decode 天花板
生成阶段（Decode）每吐出 1 个新 token，都要把几乎整套权重（外加 KV Cache）从 HBM 搬进计算核心，却只做极少运算——这就是经典的 **Memory-bound（访存受限）**。原文给出极简上限公式：

$$\text{单流最大 Decode 速度 (tok/s)} \approx \frac{\text{HBM 显存带宽}}{\text{每 token 读取字节数}}$$

**拿原文数字手算一遍**：
- 模型：70B 参数，FP16（每参数 2 字节）$\Rightarrow$ 权重约 $140\text{ GB}$；
- 显卡：H100 SXM，HBM 带宽 $3.35\text{ TB/s} = 3350\text{ GB/s}$；
- 理论单流天花板（尚未扣 KV Cache 读取与算子开销）：
  $$\frac{3350\text{ GB/s}}{140\text{ GB}} \approx 23.9 \approx 24\text{ tokens/s}$$
- **为什么 Batching 能救吞吐？** 同样读一次 $140\text{ GB}$ 权重，如果同时算 32 条请求，权重读取被分摊 32 倍，总吞吐直奔数百 tok/s！

### ③ 算力吞吐（FLOPS）—— 决定 Prefill 与大 Batch
读入长 Prompt（Prefill）时所有输入 token 并行做大矩阵乘，属于 **Compute-bound（算力受限）**。看参数表牢记三条排雷：
1. **盯紧星号（Sparsity）**：厂商常标「开启 2:4 稀疏」的翻倍 FLOPS，对比必须拉齐到**同精度、同稠密（Dense）口径**；
2. **FLOPS 不是用户体验**：最终看的是 TTFT 与 ITL，算力再大若 HBM 带宽跟不上，Decode 一样慢；
3. **精度支持是硬闸门**：低一档精度（FP16 → FP8 → FP4）理论算力约翻倍，但前提是硬件原生支持。

### ④ 互联带宽（Interconnect）—— 多卡并行的隐形天花板
- **机内互联**：H100 的 **NVLink 双向达 900 GB/s**，约单条 **PCIe 5.0（128 GB/s）的 7 倍**；做张量并行（TP）每层都要做 AllReduce 同步，PCIe 慢互联会把多卡加速吃成负收益。
- **机间互联**：单机通常 4–8 卡，跨节点通信必须靠 **InfiniBand + GPUDirect RDMA** 或深度调优的 **RoCEv2**。铁律：**把通信最密集的张量并行锁在单机 NVLink 域内！**

### ⑤ 成本与可得性：GPU CAP 不可能三角
原文提出一个极其精辟的 **GPU CAP 定理**——任何 GPU 供给模式都无法同时满足 **高控制权（Control）、随叫随到（Availability）、最低价（Price）**：
- **超大规模云（Hyperscaler：AWS/GCP/Azure）**：控制强、价格高、热门卡按需可得性中等；
- **NeoCloud 按需/Serverless（如 CoreWeave/Nebius）**：弹性好、价格中等、控制弱；
- **NeoCloud 长期包年承诺**：价格最低，但丧失按需弹性；
- **On-prem 自建机房**：控制满格，但前期重资产且扩容周期以月计。

### ⑥ 生态与软件栈
硬件纸面参数再强，没有内核支持也是零：NVIDIA 胜在 CUDA / cuBLAS / NCCL / TRT-LLM 极致成熟；AMD ROCm 已在 PyTorch / vLLM / SGLang / MAX 快速补齐，但上线前须按具体模型实测。`,
      readTip: "左侧这一节的 6 个 H3 建议逐字精读，尤其是 Memory bandwidth 里的 70B÷3.35TB/s≈24 tok/s 算例、NVLink 900 vs PCIe 128 GB/s 对比，以及 GPU CAP 定理表格。",
      pitfall: "别把双卡 H100 的单流理论速度想当然翻倍到 48 tok/s——虽然两张卡合计带宽 6.7 TB/s，但 TP=2 每层多了两次 AllReduce 同步与 KV Cache 搬运开销，真实实测通常在理论值的 60%–75%。"
    },
    {
      anchor: "Matching GPUs to open-source LLMs",
      title: "主流数据中心 GPU 二维全景图（解锁原文 <GPUTable /> 数据）",
      badge: "选卡查表 · 视觉象限",
      md: String.raw`左侧原文的 ` + "`<GPUTable />`" + String.raw` 交互表格在静态阅读里可能无法直接交互，下方我们把表格里**全部 10 款 NVIDIA & AMD 数据中心 GPU**（外加常见的 L40S 作为参考）精准画到了「**显存容量 (GB) × HBM 带宽 (TB/s)**」二维象限图上。

**看图选卡三秒口诀**：
- **左下角（≤48GB / <1 TB/s）**：T4、L4、L40S —— 8B 级小模型与轻量多模态的性价比之王；
- **中左区（80GB / 2–3.35 TB/s）**：A100、H100 —— 27B–70B 主力区，H100 凭原生 FP8 与高带宽明显拉开了与 A100 的纵轴代差；
- **右上角（141–288GB / 4.8–8.0 TB/s）**：H200、B200 与 AMD MI300X/MI325X/MI355X —— 专治 400B–2T 级前沿 MoE 与 1M 超长上下文。`,
      viz: {
        type: "svg",
        title: "数据中心 GPU 显存容量 vs HBM 带宽二维象限图",
        sub: "横轴 = 单卡显存容量 (GB)，决定装不装得下；纵轴 = HBM 显存带宽 (TB/s)，决定单流 Decode 速度上限。圆点 = NVIDIA，方块 = AMD。",
        svg: `<svg viewBox="0 0 640 312" role="img" aria-label="NVIDIA 与 AMD 主流数据中心 GPU 显存容量与 HBM 带宽二维散点象限图">
          <!-- Plot frame -->
          <rect x="72" y="38" width="534" height="220" fill="var(--fig-surface)" fill-opacity="0.45" stroke="var(--fig-line)" stroke-width="1.2"/>

          <!-- Quadrant dividers: x=250 (100GB), y=154 (4.0 TB/s) -->
          <line x1="250" y1="38" x2="250" y2="258" stroke="var(--fig-line)" stroke-width="1.2" stroke-dasharray="5 4"/>
          <line x1="72" y1="154" x2="606" y2="154" stroke="var(--fig-line)" stroke-width="1.2" stroke-dasharray="5 4"/>

          <!-- Quadrant subtle labels -->
          <text x="596" y="144" font-size="11" text-anchor="end" fill="var(--fig-good)">前沿大模型 / 1M 长上下文区</text>
          <text x="82" y="144" font-size="11" fill="var(--fig-muted)">高带宽中显存</text>

          <!-- Legend top-left (empty sky area) -->
          <rect x="82" y="48" width="160" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <circle cx="96" cy="63" r="5" fill="var(--fig-a)"/>
          <text x="108" y="67" font-size="11" fill="var(--fig-ink)">NVIDIA (CUDA / NVLink)</text>
          <rect x="91" y="75" width="10" height="10" rx="2" fill="var(--fig-b)"/>
          <text x="108" y="84" font-size="11" fill="var(--fig-ink)">AMD (ROCm / CDNA)</text>

          <!-- X-axis ticks: 0, 80, 150, 200, 300 GB -->
          <text x="72" y="276" font-size="11" text-anchor="middle" fill="var(--fig-muted)">0</text>
          <text x="214" y="276" font-size="11" text-anchor="middle" fill="var(--fig-muted)">80</text>
          <text x="339" y="276" font-size="11" text-anchor="middle" fill="var(--fig-muted)">150</text>
          <text x="428" y="276" font-size="11" text-anchor="middle" fill="var(--fig-muted)">200</text>
          <text x="606" y="276" font-size="11" text-anchor="middle" fill="var(--fig-muted)">300 GB</text>
          <text x="339" y="298" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">单卡显存容量 VRAM (GB) → 决定能装多大权重与并发 KV Cache</text>

          <!-- Y-axis ticks: 0, 2, 4, 6, 8 TB/s -->
          <text x="64" y="261" font-size="11" text-anchor="end" fill="var(--fig-muted)">0</text>
          <text x="64" y="210" font-size="11" text-anchor="end" fill="var(--fig-muted)">2.0</text>
          <text x="64" y="158" font-size="11" text-anchor="end" fill="var(--fig-muted)">4.0</text>
          <text x="64" y="106" font-size="11" text-anchor="end" fill="var(--fig-muted)">6.0</text>
          <text x="64" y="55" font-size="11" text-anchor="end" fill="var(--fig-muted)">8.0</text>
          <text x="22" y="24" font-size="12" font-weight="600" fill="var(--fig-ink)">HBM 带宽 (TB/s)</text>
          <text x="606" y="24" font-size="11" text-anchor="end" fill="var(--fig-muted)">越靠右上越强（B200 / MI355X 原生 FP4）</text>

          <!-- Data points: px = 72 + (vram/300)*534, py = 258 - (bw/8.5)*220 -->
          <!-- T4: (16, 0.32) -> (100, 250) -->
          <circle cx="100" cy="250" r="5" fill="var(--fig-a)"/>
          <line x1="100" y1="245" x2="96" y2="231" stroke="var(--fig-muted)" stroke-width="1"/>
          <text x="78" y="226" font-size="11" fill="var(--fig-ink)">T4 16G</text>

          <!-- L4: (24, 0.30) -> (115, 250) -->
          <circle cx="115" cy="250" r="5" fill="var(--fig-a)"/>
          <text x="125" y="253" font-size="11" fill="var(--fig-ink)">L4 24G</text>

          <!-- L40S: (48, 0.86) -> (157, 236) -->
          <circle cx="157" cy="236" r="5" fill="var(--fig-a)"/>
          <text x="167" y="234" font-size="11" fill="var(--fig-ink)">L40S 48G</text>

          <!-- A100: (80, 2.0) -> (214, 206) -->
          <circle cx="214" cy="206" r="5.5" fill="var(--fig-a)"/>
          <text x="204" y="209" font-size="11" text-anchor="end" fill="var(--fig-ink)">A100 80G (2.0)</text>

          <!-- H100: (80, 3.35) -> (214, 171) -->
          <circle cx="214" cy="171" r="6" fill="var(--fig-a)"/>
          <text x="204" y="175" font-size="11" font-weight="600" text-anchor="end" fill="var(--fig-a)">H100 80G (3.35)</text>

          <!-- MI250: (128, 3.2) -> (300, 175) -->
          <rect x="295" y="170" width="10" height="10" rx="2" fill="var(--fig-b)"/>
          <text x="311" y="179" font-size="11" fill="var(--fig-b)">MI250 128G (3.2)</text>

          <!-- H200: (141, 4.8) -> (323, 134) -->
          <circle cx="323" cy="134" r="6" fill="var(--fig-a)"/>
          <text x="313" y="132" font-size="11" font-weight="600" text-anchor="end" fill="var(--fig-a)">H200 141G (4.8)</text>

          <!-- MI300X: (192, 5.3) -> (414, 121) -->
          <rect x="409" y="116" width="10" height="10" rx="2" fill="var(--fig-b)"/>
          <text x="425" y="125" font-size="11" font-weight="600" fill="var(--fig-b)">MI300X 192G (5.3)</text>

          <!-- MI325X: (256, 6.0) -> (528, 103) -->
          <rect x="523" y="98" width="10" height="10" rx="2" fill="var(--fig-b)"/>
          <text x="517" y="106" font-size="11" text-anchor="end" fill="var(--fig-b)">MI325X 256G (6.0)</text>

          <!-- B200: (192, 8.0) -> (414, 51) -->
          <circle cx="414" cy="51" r="6.5" fill="var(--fig-a)"/>
          <text x="403" y="55" font-size="11" font-weight="600" text-anchor="end" fill="var(--fig-a)">B200 192G (8.0)</text>

          <!-- MI355X: (288, 8.0) -> (585, 51) -->
          <rect x="580" y="46" width="10" height="10" rx="2" fill="var(--fig-b)"/>
          <text x="575" y="75" font-size="11" font-weight="600" text-anchor="end" fill="var(--fig-b)">MI355X 288G (8.0)</text>
        </svg>`,
        caption: "读图要点：垂直向上看「同显存下的带宽代差」（如 A100→H100、MI300X→B200）；水平向右看「同带宽区间的大容量优势」（如 H200→MI300X、B200→MI355X 减少所需卡数）。"
      },
      readTip: "结合左侧「Things to keep in mind」三条忠告：原生 FP8 硬件门槛、单卡能跑不代表高并发划算、大多数模型并不绑死某一芯片架构，真正卡人的是显存和集群规模。",
      pitfall: "注意 AMD MI250 虽然标 128GB 显存，但它本质是双 GCD 封装（每颗 64GB），调度时往往被视作 2 张逻辑卡，做显存估算和并行切分时要按实测拓扑核对。"
    },
    {
      anchor: "FAQs",
      title: "上线前最后两道工程坎：权重冷启动流水线与 CUDA 版本对齐",
      badge: "运维排雷 · FAQ 精华",
      md: String.raw`左侧 FAQ 藏着两段极为干货的运维实战知识，新手上线第一天几乎必撞：

### 1. 权重到底怎么进 GPU 显存的？（冷启动慢的物理真相）
权重加载只在**服务进程启动时**发生一次，走三级带宽断崖：
$$\text{磁盘/网络存储 (1–10 GB/s)} \xrightarrow{\text{CPU 读取}} \text{CPU 内存暂存 (50–200 GB/s)} \xrightarrow{\text{PCIe 搬运}} \text{GPU HBM (常驻)}$$
- 一旦进 HBM，后续每次 Decode **绝不会回磁盘或 CPU 重读权重**，而是反复从 HBM 直接流式喂给核心。
- 但这也解释了为什么 140GB 模型从慢速网络盘冷启动要花几分钟——加速冷启动要靠**本地 NVMe 缓存 + Safetensors ` + "`mmap`" + String.raw` + 张量并行多卡并行拉取**。

### 2. CUDA Driver 与 Toolkit 对齐铁律
在宿主机敲 ` + "`nvidia-smi`" + String.raw`，右上角显示的 ` + "`CUDA Version: 12.2`" + String.raw` **不是你装了 CUDA 12.2 Toolkit，而是当前驱动最高支持的运行时上限**！
- **铁律**：$$\text{宿主机 Driver 支持的 CUDA 版本} \ge \text{推理框架编译时的 CUDA Toolkit 版本}$$
- 驱动**向下兼容**旧版框架镜像（驱动 12.2 可跑 CUDA 12.1 / 11.8 镜像）；
- 旧驱动**绝对跑不动**新版框架镜像（驱动 12.2 跑 CUDA 12.4 镜像直接报错 ` + "`CUDA driver version is insufficient`" + String.raw` 或静默丢失 FlashAttention / FP8 算子）。`,
      readTip: "把左侧 `nvidia-smi` 示例输出和 `amd-smi` 命令记进你的运维笔记；排查「为何新卡没开出 FP8 加速」时，先查驱动与容器内 PyTorch/框架的 CUDA 版本链。",
      pitfall: "在 Kubernetes 云集群里，宿主机内核驱动由云厂商节点镜像（AMI）锁死，升级容器内的 CUDA Toolkit 并不能升级宿主机驱动——选框架镜像前先看清节点驱动上限！"
    }
  ],
  checks: [
    {
      q: "手算题：一个 32B 模型用 FP8（1 字节/参数）部署在单张 H100 SXM（HBM 带宽 3.35 TB/s）上，不计 KV Cache 和框架开销时，单条请求的理论最大 Decode 速度约为多少 tokens/s？如果换成 L40S（864 GB/s）呢？",
      a: String.raw`- **权重读取量**：$32\text{B} \times 1\text{ B} = 32\text{ GB}$；
- **H100 SXM**：$\frac{3350\text{ GB/s}}{32\text{ GB}} \approx 104.7\text{ tokens/s}$；
- **L40S**：$\frac{864\text{ GB/s}}{32\text{ GB}} = 27.0\text{ tokens/s}$。
这就是为什么同样装得下 32B FP8，H100 单流体感丝滑，而 L40S 在单流或长序列下明显偏慢。`
    },
    {
      q: "为什么在 4 卡张量并行（TP=4）部署 70B 模型时，把 4 张卡放在一台带 NVLink 的服务器里，远好于放在 PCIe 机器或跨两台普通以太网服务器？",
      a: String.raw`张量并行在每一层 Attention 和 MLP 之后都要执行 **AllReduce 集合通信**汇总分片结果，频率极高（70B 约 80 层 = 每 token 上百次同步）。H100 NVLink 双向带宽达 $900\text{ GB/s}$，是单条 PCIe 5.0（$128\text{ GB/s}$）的约 $7\times$，更远超普通以太网；若互联太慢，GPU 会把大量时间耗在等通信同步上，增加卡数反而拖慢延迟。`
    },
    {
      q: "宿主机 nvidia-smi 显示 Driver 支持 CUDA 12.2，能直接拉取基于 CUDA 12.4 编译的 vLLM 官方 Docker 镜像吗？",
      a: String.raw`**不能（或必须依赖有限的 Forward Compatibility 补丁且风险极高）。** 常规铁律是宿主机驱动的 CUDA 版本必须 $\ge$ 容器内框架编译所用的 CUDA Toolkit 版本。正确做法是拉取 CUDA 12.1/12.2 构建的镜像，或升级宿主机 GPU 节点驱动至 12.4+。`
    }
  ]
});
