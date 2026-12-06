window.IEGuide.register("books/web-books/llm-inference-handbook/docs/llm-inference-basics/cpu-vs-gpu-vs-tpu.md", {
  title: "CPU vs GPU vs TPU：从芯片晶体管预算到云/本地/边缘部署选型",
  enTitle: "Where is LLM inference run?",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "Diátaxis · 硬件与部署决策分诊",
  modelWhy: "死记表格里 CPU/GPU/TPU 谁并行度高、谁带宽大很容易忘；用 3Blue1Brown 的几何直觉看懂三类芯片「如何分配有限的硅片晶体管面积」并手算同一颗 7B 模型的带宽天花板，再落回 Diátaxis 场景分诊台，硬件与部署选型一次通透。",
  tldr: "CPU 把硅片花在**分支预测与大缓存**上，单核机灵但带宽窄；GPU 把硅片铺满**数万并行核心 + TB/s 级 HBM**，是通用生产推理默认霸主；TPU 把硅片极致压缩成**巨型脉动阵列（Systolic Array）+ 专用互联**，在稠密张量能效与 Pod 扩展上登峰造极。",
  crux: "同样一颗 7B FP16 模型（$14\\text{ GB}$ 权重），单请求 Decode 每吐 1 个词都要把 $14\\text{ GB}$ 全扫一遍：在普通 DDR5 CPU（$\\sim 100\\text{ GB/s}$）上物理极限仅 **$\\sim 7\\text{ tok/s}$**，而在 H100 GPU（$3{,}350\\text{ GB/s}$ HBM3）上物理极限高达 **$\\sim 239\\text{ tok/s}$**——相差超过 **$30\\times$**！",
  related: [
    { href: "ch/02-roofline.html", label: "主教程第 2 章：Roofline 与硬件脊点" },
    { href: "ch/05-gpu-model.html", label: "主教程第 5 章：GPU 执行与内存模型" },
    { href: "ch/12-parallelism.html", label: "主教程第 12 章：多卡并行与通信" },
    { href: "ch/E-cloud-setup.html", label: "附录 E：云端 GPU 选型与环境搭建" }
  ],
  glossary: [
    { en: "HBM (High Bandwidth Memory)", zh: "高带宽显存", hint: "垂直堆叠在芯片旁的超宽总线内存（数 TB/s），是 GPU/TPU 跑得动 LLM Decode 的命门" },
    { en: "Systolic Array (MXU)", zh: "脉动阵列", hint: "TPU 核心矩阵单元：权重驻留网格中、数据像心跳节拍一样流过乘加单元，省去大量寄存器往返" },
    { en: "Memory Bandwidth Ceiling", zh: "内存带宽天花板", hint: "Decode 单流极限速度 ≤ 硬件带宽 ÷ (权重字节 + KV 字节)，决定硬件硬上限" },
    { en: "CUDA / ROCm / XLA", zh: "三大加速软件生态", hint: "分别对应 NVIDIA GPU、AMD GPU 与 Google TPU/JAX 的编译与算子栈，决定迁移成本" },
    { en: "BYOC", zh: "自带云部署", hint: "Bring Your Own Cloud：推理平台跑在企业自有云账户内，兼顾数据主权与托管省心" },
    { en: "Edge Inference", zh: "端侧/边缘推理", hint: "直接在手机、笔记本或本地网关运行量化小模型，零网络延迟且数据完全离线" }
  ],
  heroViz: {
    type: "decision",
    title: "CPU / GPU / TPU 与部署形态：工程选型分诊台",
    sub: "别问「哪种芯片最强」，先选你的业务约束（预算、并发、合规与生态），直接看推荐硬件与千万别踩的坑。",
    choices: [
      {
        label: "① 通用生产在线 LLM（绝大多数团队）",
        metrics: [
          { label: "首选硬件", value: "GPU（H100 / H200 / B200 / L40S）", tone: "good" },
          { label: "带宽量级", value: "0.8 – 8.0 TB/s (GDDR/HBM)", tone: "accent" },
          { label: "生态栈", value: "CUDA/ROCm + vLLM/SGLang/TRT-LLM", tone: "good" }
        ],
        bars: [
          { label: "开源框架支持度", pct: 100, text: "最成熟", tone: "good" },
          { label: "弹性采购便利度", pct: 90, text: "多云通用", tone: "accent" },
          { label: "极致能效比", pct: 78, text: "中高", tone: "c" }
        ],
        summary: "当你运行 Llama / Qwen / DeepSeek 等开源模型、需要频繁跟进新架构（如新 MoE、MLA、FP8/FP4 新量化格式）且不希望被单一云商锁死时，**GPU 凭借压倒性的生态速度仍是默认最优解**。",
        recommend: "- 中等规模/预算敏感：先上公有云或 **BYOC** 跑 L40S / A100 / H100。\n- 超长上下文或 70B+ 大模型：优先选 HBM 容量与带宽更大的 **H200 (141 GB)** 或 B200，减少跨卡通信开销。",
        avoid: "- 别在还没压测单卡吞吐前就盲买昂贵自建机房；也别为了省卡费硬塞 CPU 跑在线高并发。"
      },
      {
        label: "② 超大规模稳态推理 / JAX 技术栈",
        metrics: [
          { label: "首选硬件", value: "Google TPU（v5e / v5p / v6e Trillium）", tone: "good" },
          { label: "互联与扩展", value: "专用 3D Torus ICI，Pod 级线性扩展", tone: "accent" },
          { label: "生态栈", value: "JAX / XLA / vLLM-TPU / JetStream", tone: "warn" }
        ],
        bars: [
          { label: "稠密矩阵能效比", pct: 98, text: "极高", tone: "good" },
          { label: "超大 Pod 扩展性", pct: 95, text: "原生优势", tone: "good" },
          { label: "多云便携性", pct: 25, text: "强绑定 GCP", tone: "bad" }
        ],
        summary: "TPU 从晶体管层面为稠密张量计算定制（巨型脉动阵列 + 高能效比），且原生擅长在几十到上千芯片间无损扩展，适合**流量庞大、模型形态相对稳定、深度使用 Google Cloud / JAX** 的团队。",
        recommend: "- 使用静态编译友好的主流大吞吐推理或批量离线生成，充分利用 **v5e / v6e** 极高的每美元吞吐与每瓦特能效。\n- 搭配 XLA 静态图编译，避免频繁动态 shape 触发重编译。",
        avoid: "- 业务重度依赖动态控制流、非主流自定义 CUDA 核函数，或公司要求必须支持 AWS/Azure/本地多云可移植时，慎选 TPU。"
      },
      {
        label: "③ 个人本地 / 端侧隐私 / 极低频后台",
        metrics: [
          { label: "首选硬件", value: "CPU / 统一内存 SoC（Apple Silicon 等）", tone: "good" },
          { label: "带宽量级", value: "50 – 400+ GB/s（DDR5 / 统一内存）", tone: "warn" },
          { label: "典型模型", value: "1B–8B INT4 量化小模型", tone: "accent" }
        ],
        bars: [
          { label: "硬件门槛与成本", pct: 95, text: "几乎零增量", tone: "good" },
          { label: "离线隐私安全", pct: 100, text: "数据不出端", tone: "good" },
          { label: "高并发扩展性", pct: 15, text: "极弱", tone: "bad" }
        ],
        summary: "当并发几乎为 1（个人代码助手、离线文档处理、IoT 边缘节点，或每天只跑几次的内部脚本），用 INT4 量化把 7B 压缩到 ~4 GB，现代 CPU（llama.cpp）或统一内存端侧芯片完全够用且省去了 GPU 常驻租费。",
        recommend: "- 必开 **4-bit 量化（GGUF Q4_K_M 等）**直接把内存搬运量砍成 $1/4$，让 CPU/端侧读速翻 4 倍。\n- 严格把上下文与输出控制在短文本范围内。",
        avoid: "- 千万不要拿普通云服务器 CPU 去顶几十并发的在线生产流量——算力和带宽会瞬间打穿，延迟飙到几十秒。"
      },
      {
        label: "④ 强合规金融/医疗/政企部署",
        metrics: [
          { label: "推荐形态", value: "BYOC 或 On-prem（本地私有集群）", tone: "accent" },
          { label: "核心诉求", value: "数据不出 VPC / 物理机房、可审计", tone: "good" },
          { label: "主要代价", value: "需平衡自建运维人力与资本开支", tone: "warn" }
        ],
        bars: [
          { label: "数据主权与合规", pct: 100, text: "完全可控", tone: "good" },
          { label: "运维复杂度", pct: 75, text: "中至高", tone: "warn" },
          { label: "弹性扩缩速度", pct: 55, text: "受限于库存", tone: "c" }
        ],
        summary: "受限于监管法规不能调用公有 Serverless API 时，**BYOC** 和 **On-prem** 分别对应「借云弹性 + 保数据在自家账号」与「全栈物理自主」。",
        recommend: "- 有公有云账号（AWS/GCP/Azure）但要求数据不离场 → 优先选 **BYOC**，省掉机房供电散热与硬件故障维修团队。\n- 已有稳定 24/7 满载基线流量 + 严禁上公有云 → 上 **On-prem**，3 年折旧摊销后单卡成本往往低于云按需价。",
        avoid: "- 别低估 On-prem 的隐性成本：高速网络（InfiniBand/RoCE）、GPU 故障替换率（大规模集群每周都坏卡）与专职 Infra 团队人力，往往比买卡本身更难搞。"
      }
    ],
    caption: "硬件选型不是比纸面参数最大值，而是找「带宽够用、生态顺手、合规达标、总成本最低」的交集。"
  },
  sections: [
    {
      anchor: "CPUs",
      title: "① CPU 的硅片哲学：为什么「最聪明的通才」跑不动 LLM？",
      badge: "3B1B 第 1 步 · 晶体管预算直觉",
      md: "CPU 并非性能差——相反，它是人类工程史上最复杂的芯片。问题在于它把绝大部分宝贵的硅片面积和晶体管预算，都花在了**服务单线程复杂逻辑**上：\n- 庞大的**控制单元（Control Unit）**：深流水线、分支预测器、乱序执行引擎，专门用来应付 `if/else` 满天飞的操作系统、数据库与 Web 后端代码；\n- 巨大的 **L1 / L2 / L3 多级缓存**：用来把单线程反复访问的小块热数据留在片上，压低单次操作延迟；\n- 留给真正做加减乘除的 **ALU（算术逻辑单元）** 面积其实很小（服务器 CPU 通常只有几十到一百多个核心）。\n\n而 LLM 推理恰好是 CPU 最讨厌的负载：\n1. **几乎没有复杂分支**，全是规整得令人发指的巨型矩阵乘加 → CPU 花重金建的分支预测器全闲置了；\n2. **模型权重高达十几到几百 GB**，根本塞不进几十 MB 的 L3 Cache → 每算一个 Token 都得去读外部 **DRAM（DDR5，通常仅 $80\\text{–}300\\text{ GB/s}$）**。\n\n手算一下 7B FP16 模型（$14\\text{ GB}$）在 $100\\text{ GB/s}$ DDR5 CPU 上的 Decode 速度上限：\n$$\\text{Max TPS} \\le \\frac{100\\text{ GB/s}}{14\\text{ GB/token}} \\approx \\mathbf{7.1\\text{ tokens/s}}$$\n哪怕算力无限快，内存通道的物理水管也把单流锁死在每秒 7 个词左右，更别提多并发或长上下文！所以 CPU 只适合**极小/高度量化模型、低频离线或数据预处理**。",
      readTip: "左侧原文用一句话精准概括 CPU 的位置：广泛可用、适合小模型与低频请求，但在生产级大模型与高并发下延迟与吞吐双双落败。",
      pitfall: "注意 Apple M 系列芯片跑本地小模型比普通 PC CPU 快得多，核心秘密并不是 CPU 核更强，而是它的**统一内存（Unified Memory）提供了 $200\text{–}800\text{ GB/s}$ 的超高带宽**，同时集成了 GPU 核心——再次印证「Decode 速度紧盯内存带宽」这条铁律！"
    },
    {
      anchor: "GPUs",
      title: "② GPU 的硅片哲学：用数万个精简核心 + TB/s 级 HBM 拿下推理王座",
      badge: "3B1B 第 2 步 · 吞吐并行直觉",
      md: "GPU 原本为图形渲染而生（同时计算屏幕几百万像素的光照，像素之间互不依赖且逻辑一致），歪打正着成了深度学习与 LLM 的天选芯片：\n\n1. **硅片重分配**：大幅砍掉复杂的分支预测和大缓存，把晶体管铺成**成千上万个轻量级计算核心（CUDA Core）+ 专攻矩阵乘加的 Tensor Core**。单核延迟比 CPU 慢，但靠**几万条线程同时开工**把延迟彻底摊平隐藏（Throughput-oriented）。\n2. **HBM 超宽显存高速公路**：旗舰推理 GPU（如 A100/H100/H200/B200）在芯片紧邻处封装了 3D 堆叠的 **HBM2e / HBM3 / HBM3e**，显存带宽直接飙到 **$2.0\\text{–}8.0\\text{ TB/s}$**（是普通桌面 DDR5 的 **$20\\times\\text{–}80\\times$**！）。\n   再拿同一颗 7B FP16 模型（$14\\text{ GB}$）在 H100（$3{,}350\\text{ GB/s}$）上重算一遍 Decode 天花板：\n   $$\\text{Max TPS}_{\\text{H100}} \\le \\frac{3{,}350\\text{ GB/s}}{14\\text{ GB/token}} \\approx \\mathbf{239\\text{ tokens/s}}$$\n3. **无可匹敌的软件生态**：CUDA / ROCm 加上 vLLM、SGLang、MAX、LMDeploy、TensorRT-LLM、TGI 全部以 GPU 为一等公民，任何新论文模型发布当天就能跑出接近硬件极限的性能。",
      readTip: "留意左侧原文对比表里的一个关键细节：GPU 扩展性很好，但特别点出了一个生产痛点——`LLMs face cold start problems`（拉取几十 GB 权重到 GPU 显存的冷启动耗时，是弹性扩容的老大难）。",
      pitfall: "并不是所有带「GPU」名字的卡都适合跑高吞吐 LLM：例如消费级或中端卡（L4/L40S）用 GDDR6 带宽约 $300\text{–}864\text{ GB/s}$，而 H100/H200 用 HBM3/3e 带宽达 $3.35\text{–}4.8\text{ TB/s}$——选卡一定要对照自己的模型大小与延迟目标看带宽，别只看显存容量。"
    },
    {
      anchor: "TPUs",
      title: "③ TPU 的硅片哲学：把「矩阵乘法」直接焊成脉动阵列硬件",
      badge: "3B1B 第 3 步 · 硅片面积几何对比",
      md: "如果说 GPU 还是在「图形通用并行芯片」上加装 Tensor Core，那么 Google 设计的 **TPU（Tensor Processing Unit）** 就是彻底撕掉历史包袱，从零为神经网络张量运算造的专用 ASIC：\n\n- **核心武器：巨型脉动阵列（Systolic Array / MXU）**\n  普通处理器每做一次乘加（MAC），都要反复读寄存器、写回寄存器，搬运能耗远超计算本身。TPU 的脉动阵列把数万个乘加单元焊成规整的 2D 网格（如 $128\\times 128$ 或 $256\\times 256$）：**权重预先停驻在网格里，输入激活像心脏泵血的波阵面一样从左向右流过，部分和从上向下累加流出**——一次读取复用上百次，几乎零中间寄存器折返！\n- **结果**：省掉了图形管线与多余控制电路的功耗，换来**极高的稠密张量算力密度、每瓦特能效比（Performance/Watt）**，加上芯片间自带光/电直连的 **ICI（3D Torus）** 组成数千卡 TPU Pod，支撑了 Google Search 与 Gemini 的全栈推理。\n- **代价**：软件栈深度绑定 **XLA 编译器 + JAX/TensorFlow**（虽已有 PyTorch/XLA 与 vLLM-TPU 支持，但生态灵活度不如 CUDA），且主要通过 Google Cloud 获取。",
      viz: {
        type: "svg",
        title: "CPU vs GPU vs TPU 硅片面积分配与数据流几何直觉",
        sub: "同样一块芯片硅片面积，三种架构把晶体管押注在了截然不同的地方，直接决定了它们在 LLM 推理中的宿命。",
        svg: `<svg viewBox="0 0 640 288" role="img" aria-label="CPU、GPU与TPU三种芯片的晶体管面积分配与内存带宽几何对比图">
  <rect x="16" y="16" width="192" height="256" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="112" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">CPU（通才低延迟）</text>
  <rect x="30" y="50" width="164" height="58" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="112" y="75" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">庞大控制逻辑</text>
  <text x="112" y="93" text-anchor="middle" font-size="11" fill="var(--fig-muted)">分支预测 · 乱序执行</text>
  <rect x="30" y="114" width="164" height="54" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="112" y="138" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">巨型 L1 / L2 / L3 缓存</text>
  <text x="112" y="155" text-anchor="middle" font-size="11" fill="var(--fig-muted)">服务单线程热数据</text>
  <rect x="30" y="174" width="36" height="32" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="72" y="174" width="36" height="32" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="114" y="174" width="36" height="32" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="156" y="174" width="38" height="32" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="112" y="194" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">少量粗壮 ALU 核</text>
  <rect x="30" y="216" width="164" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-b)" stroke-dasharray="4 3"/>
  <text x="112" y="234" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">DRAM / DDR5 窄通道</text>
  <text x="112" y="250" text-anchor="middle" font-size="11" fill="var(--fig-muted)">~100–300 GB/s · 7B ≈ 7 tok/s</text>

  <rect x="224" y="16" width="192" height="256" rx="10" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="320" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-a)">GPU（并行吞吐王者）</text>
  <rect x="238" y="50" width="164" height="22" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="320" y="65" text-anchor="middle" font-size="11" fill="var(--fig-warn)">精简 Warp 调度控制</text>
  <rect x="238" y="78" width="164" height="22" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="320" y="93" text-anchor="middle" font-size="11" fill="var(--fig-a)">片上 SRAM / L2 共享池</text>
  <rect x="238" y="106" width="164" height="100" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <line x1="279" y1="106" x2="279" y2="206" stroke="var(--fig-good)" stroke-opacity="0.35"/>
  <line x1="320" y1="106" x2="320" y2="206" stroke="var(--fig-good)" stroke-opacity="0.35"/>
  <line x1="361" y1="106" x2="361" y2="206" stroke="var(--fig-good)" stroke-opacity="0.35"/>
  <line x1="238" y1="131" x2="402" y2="131" stroke="var(--fig-good)" stroke-opacity="0.35"/>
  <line x1="238" y1="156" x2="402" y2="156" stroke="var(--fig-good)" stroke-opacity="0.35"/>
  <line x1="238" y1="181" x2="402" y2="181" stroke="var(--fig-good)" stroke-opacity="0.35"/>
  <rect x="252" y="136" width="136" height="40" rx="5" fill="var(--surface)" stroke="var(--fig-good)"/>
  <text x="320" y="154" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">海量 SIMT + Tensor Core</text>
  <text x="320" y="170" text-anchor="middle" font-size="11" fill="var(--fig-muted)">数万线程并发藏延迟</text>
  <rect x="238" y="216" width="164" height="42" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="320" y="234" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">HBM3 / 3e 超宽高速公路</text>
  <text x="320" y="250" text-anchor="middle" font-size="11" fill="var(--fig-ink)">3.35–8 TB/s · 7B ≈ 239 tok/s</text>

  <rect x="432" y="16" width="192" height="256" rx="10" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="528" y="38" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-c)">TPU（专用张量脉动）</text>
  <rect x="446" y="50" width="164" height="22" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="528" y="65" text-anchor="middle" font-size="11" fill="var(--fig-muted)">极简标量/向量控制 + XLA</text>
  <rect x="446" y="78" width="164" height="128" rx="6" fill="var(--accent-soft)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <line x1="473" y1="78" x2="473" y2="206" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="500" y1="78" x2="500" y2="206" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="528" y1="78" x2="528" y2="206" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="556" y1="78" x2="556" y2="206" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="583" y1="78" x2="583" y2="206" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="446" y1="104" x2="610" y2="104" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="446" y1="130" x2="610" y2="130" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="446" y1="156" x2="610" y2="156" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <line x1="446" y1="182" x2="610" y2="182" stroke="var(--fig-c)" stroke-opacity="0.35"/>
  <rect x="458" y="118" width="140" height="48" rx="5" fill="var(--surface)" stroke="var(--fig-c)"/>
  <text x="528" y="138" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">巨型脉动阵列 MXU</text>
  <text x="528" y="156" text-anchor="middle" font-size="11" fill="var(--fig-muted)">波阵面流过 · 省寄存器读写</text>
  <rect x="446" y="216" width="164" height="42" rx="6" fill="var(--accent-soft)" stroke="var(--fig-c)" stroke-width="1.3"/>
  <text x="528" y="234" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">高带宽 HBM + 3D Torus ICI</text>
  <text x="528" y="250" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Pod 级高能效比线性扩展</text>
</svg>`,
        caption: "一眼记住三者区别：CPU 面积给「控制+缓存」，GPU 面积给「海量灵活并行核+HBM」，TPU 面积压给「巨型专用脉动矩阵+片间直连」。"
      },
      readTip: "左侧原文的 12 行三方对比表非常适合做复习查表，重点关注 **Memory type / Memory bandwidth / Software ecosystem / Scalability** 这四行。",
      pitfall: "不要把「TPU 在矩阵计算上能效比高于 GPU」直接等同于「我们团队应该立刻全迁 TPU」——如果算上模型适配、算子调试、人员招聘和多云锁定的「生态迁移税」，中小团队往往还是 GPU 的总拥有成本更低。"
    },
    {
      anchor: "Choosing the right hardware for your LLM inference",
      title: "④ 硬件选型 4 道硬核安检：别再被厂商 PPT 的峰值 TFLOPS 忽悠",
      badge: "Diátaxis · 硬件决策准则",
      md: "原文说选硬件要综合看模型大小、推理量、延迟目标、成本与现有设施。落到具体评审清单上，按下面 **4 道硬门槛** 依次过筛，绝不翻车：\n\n1. **先过容量关（装不装得下权重 + KV Cache？）**：\n   估算 $\\text{权重} + \\text{目标并发} \\times \\text{单序列 KV} + 15\\%\\text{ 预留}$。单卡能塞下就绝不拆双卡，因为跨卡 Tensor Parallelism 每次 All-Reduce 都在吃延迟与带宽。\n2. **再过带宽关（Decode 能不能满足单流 TPOT？）**：\n   算一下 $\\text{理论单流下限} \\approx \\frac{\\text{权重字节}}{\\text{HBM 带宽}}$，再按实际有效带宽利用率 $60\\%\\text{–}75\\%$ 折算。带宽不够，纸面 TFLOPS 再高也救不了吐字卡顿！\n3. **三过算力关（长 Prompt Prefill 的 TTFT 达不达标？）**：\n   这时才看 FP16/FP8 Tensor Core 峰值 TFLOPS（与实际 MFU）。\n4. **最后过生态与账单关（\\$/1M tokens 与迁移成本）**：\n   同样的预算，买 1 张高端卡还是 2 张中端卡？把推理引擎支持度（是否原生支持 FP8、FlashAttention-3、PagedAttention）一起算进总成本。",
      readTip: "左侧这一节引出了后续 Getting Started 模块的 `Choosing the right GPU`，那里会有主流开源模型与 NVIDIA/AMD 具体卡型的逐一配对表。",
      pitfall: "最常见的采购踩坑是「只看显存容量（比如某旧卡也有 80 GB），没看它是否支持 FP8 Tensor Core 或高速 NVLink」——缺少硬件原生 FP8 与 NVLink 会让高并发和大模型并行性能直接打对折。"
    },
    {
      anchor: "Choosing the right deployment pattern",
      title: "⑤ 五种部署形态矩阵：Cloud / Multi-cloud / BYOC / On-prem / Edge 怎么落子？",
      badge: "Diátaxis · 部署形态查表",
      md: "选完芯片，还要决定「把芯片放在哪儿跑」。原文精炼梳理了企业级落地的 **5 种主流部署形态**，它们本质上是在 **弹性、数据主权、全球延迟、运维人力** 四维空间里的不同平衡点：\n\n| 部署形态 | 基础设施归属 | 核心优势 | 核心短板 | 最佳适用团队 |\n|---|---|---|---|---|\n| **公有云 (Cloud)** | 单一云商 | 按需弹性最快、托管工具全、免管硬件 | 高峰抢卡难、单云锁定、长期满载较贵 | 绝大多数成长型 AI 产品 |\n| **多云跨区 (Multi-cloud)** | 多云多地域 | 压低全球用户网络延迟、防单云缺卡与宕机、满足数据驻留法规 | 跨云架构复杂、镜像/权重多地分发与观测难度大 | 全球化业务、强高可用要求 |\n| **自带云 (BYOC)** | 自家云账号 + 厂商编排 | **数据不出自家 VPC**、享云商折扣配额，又省去自研推理平台人力 | 仍需付平台软件许可费，受限于所选云商 GPU 库存 | 合规要求高但不想养庞大推理 Infra 团队的中大型企业 |\n| **本地私有云 (On-prem)** | 自建/托管机房 | 数据物理隔离、性能与定制完全掌控、长期满载摊薄后单价低 | 前期 CAPEX 极高、采购周期长、运维与换卡负担极重 | 军工/金融/超大规模 7×24 稳态算力大户 |\n| **边缘端侧 (Edge)** | 手机/PC/本地终端 | 零云端网络往返、可完全离线、极致隐私、零云推理账单 | 算力与内存极受限，只能跑 1B–8B 强量化小模型 | 离线助手、端侧实时语音/输入法、隐私敏感终端 |",
      readTip: "左侧原文把这 5 种模式写得非常紧凑，精读时留意 **BYOC**（Bring Your Own Cloud）——它是近年企业落地 AI 增速最快的折中形态，既过得了法务合规，又不用从零造一套推理调度平台。",
      pitfall: "「Edge 端侧免费」也有隐藏成本：你必须为不同芯片架构（iOS Metal / Android NPU / Windows DirectML / Linux CPU）做多端适配、分发几个 GB 的模型包，并忍受小模型显著低于云端大模型的智能上限——因此工业界越来越多采用「端侧小模型初筛 + 云端大模型兜底」的混合路由。"
    }
  ],
  checks: [
    {
      q: "从芯片晶体管预算的角度，用 2 句话解释为什么 CPU 跑生产级 LLM 推理会慢几十倍。",
      a: "第一，CPU 把大部分硅片花在了为单线程复杂分支服务的控制逻辑和大缓存上，并行乘加单元很少；第二，大模型权重远超 CPU 缓存容量，Decode 每步都要读外部 DRAM，而普通 DDR5 内存带宽（约 $100\\text{–}300\\text{ GB/s}$）比 GPU/TPU 的 HBM（$3\\text{–}8\\text{ TB/s}$）窄了数十倍，带宽墙直接锁死了吐字速度。"
    },
    {
      q: "TPU 的脉动阵列（Systolic Array）相比通用处理器做矩阵乘法，核心省掉了什么开销？",
      a: "省掉了**海量中间结果的寄存器/片上缓存反复读写开销**。数据像波阵面一样直接从相邻乘加单元接力流过并顺路完成累加，把有限的硅片面积和功耗几乎全部集中在有效乘加计算上，换取了极高的稠密张量能效比。"
    },
    {
      q: "一家中大型金融科技公司已有自己的 AWS 账号、数据严禁传给外部第三方 SaaS，但又没有精力养 15 人的底层推理平台研发团队——在 5 种部署形态里最推荐哪一种？为什么？",
      a: "最推荐 **BYOC（Bring Your Own Cloud）**。它把成熟推理平台的编排与优化引擎直接部署进企业自己的 AWS VPC 内，既满足了金融合规的「数据零出境/零过第三方」底线、又能用掉企业自身的 AWS 预留折扣，同时省去了 On-prem 的机房运维与自研调度系统的沉重人力成本。"
    }
  ]
});
