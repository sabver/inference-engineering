window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/calculating-gpu-memory-for-llms.md", {
  title: "算清 GPU 显存账本：逐字节手算权重、KV Cache 与并发上限",
  enTitle: "Calculating GPU memory for serving LLMs",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 11,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "显存估算最忌一上来就背「乘以 1.2」的经验系数。用 3Blue1Brown 路径先拿一个 8B 具体模型逐字节手算三笔账，看懂几何显存条，再切进 W2 交互计算器亲手拉滑块验算，才能彻底杜绝上线 OOM。",
  tldr: String.raw`LLM 显存不是只有「参数量 × 字节数」一笔静态账，而是 **静态权重 + 动态暴涨的 KV Cache + 激活与框架预留** 三段账本；原文的 $M = P \times \frac{Q}{8} \times (1+\text{Overhead})$ 只是快速门槛估算，生产长上下文并发必须单独把 KV Cache 算穿。`,
  crux: String.raw`原文一开头就举了一个最经典的翻车案例：7B 模型用 FP16 权重约 $14\text{ GB}$，明明能成功加载进一张 $16\text{ GB}$ GPU——**为什么它依然绝对上不了生产？** 因为留给 KV Cache 和运行时的余量只剩不到 $2\text{ GB}$，来 2 个长对话就会当场 OOM。`,
  related: [
    { href: "ch/03-memory.html", label: "第 03 章 · 显存三段账本与并发推导" },
    { href: "ch/08-quantization.html", label: "第 08 章 · 权重量化与 KV 量化" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · PagedAttention 与 KV 碎片" },
    { href: "ch/B-formulas.html", label: "附录 B · 推理核心公式速查表" },
    { href: "ch/F-concepts.html#c-kv-cache", label: "附录 F · KV Cache 微教程" }
  ],
  glossary: [
    { en: "Model Weights", zh: "静态模型权重", hint: "服务常驻显存的固定底数，仅取决于总参数量 P 与量化位宽 Q" },
    { en: "Bit Precision (Q)", zh: "数值位宽", hint: "每参数占用比特数（FP32=32, FP16/BF16=16, FP8/INT8=8, INT4/FP4=4）" },
    { en: "torch_dtype", zh: "权重精度配置项", hint: "Hugging Face 模型仓库 config.json 中标明原始权重数据类型的字段" },
    { en: "KV Cache", zh: "键值缓存", hint: "为避免 Decode 重复算历史 token 注意力而缓存的 K/V 向量，随长度与并发线性膨胀" },
    { en: "Workspace / Activations", zh: "激活值与工作区缓冲", hint: "前向计算中的临时中间张量、CUDA Graphs 捕获缓冲与框架自身预留显存" },
    { en: "GQA (Grouped-Query Attention)", zh: "分组查询注意力", hint: "多个查询头共享少量 KV 头（如 Llama-3-8B 为 32 Q 头配 8 KV 头），把 KV Cache 压成 1/4" }
  ],
  heroViz: {
    type: "widget",
    widget: "W2",
    title: "W2 · 显存与并发交互计算器（动手验算）",
    sub: "复用本教程第 3 章核心计算器：拖动显存大小、权重精度、KV 缓存精度与上下文长度，实时观察哪个旋钮对提升并发最划算。",
    caption: "实操建议：先切到「7B · 分组查询 (8 KV 头)」，把显存设成 16 GB、权重设 FP16，亲眼看它只剩极少缓存空间；再把权重降到 INT8 或 4-bit，感受并发上限瞬间弹起的幅度！"
  },
  sections: [
    {
      anchor: "Calculating GPU memory for serving LLMs",
      title: "① 3B1B 具体小例子：拿 Llama-3.1-8B 逐字节算清三段账本",
      badge: "① 具体小例子 + 几何图",
      md: String.raw`忘掉抽象百分比，我们先拿最常见的 **Llama-3.1-8B**（$P = 8\text{B}$，$L = 32$ 层，采用 GQA 共有 $n_{\text{kv}} = 8$ 个 KV 头，单头维度 $d_{\text{head}} = 128$）装进一张 **24 GB NVIDIA L4**，一笔一笔把三段账算出来：

1. **第一段 · 静态权重（不随用户数变化）**
   - 若用 BF16/FP16（$Q = 16\text{ bit} = 2\text{ B}$）：
     $$M_{\text{weight}} = 8 \times 10^9 \times 2\text{ B} = 16.0\text{ GB}$$
   - 若量化到 FP8/INT8（$Q = 8\text{ bit} = 1\text{ B}$）：立刻腰斩到 **$8.0\text{ GB}$**！
2. **第二段 · 运行时预留（激活值 + Workspace + CUDA Graphs）**
   - 推理框架（如 vLLM 默认 ` + "`gpu_memory_utilization = 0.90`" + String.raw`）通常会留出约 **10%（2.4 GB）** 给前向临时激活、CUDA 上下文和框架缓冲，防止算子峰值瞬间爆显存。
3. **第三段 · 剩下全归动态 KV Cache（真正决定能接多少并发）**
   - 在 BF16 下，这张 24 GB 卡留给 KV Cache 的净预算仅剩：
     $$24.0 - 16.0 - 2.4 = 5.6\text{ GB}$$
   - 单条 8B 模型每多 1 个 token，在 FP16 下需要存 K 和 V 两个张量：
     $$\text{单 token KV} = 2 \times 32 \times 8 \times 128 \times 2\text{ B} = 131{,}072\text{ B} = 128\text{ KB}$$
   - 于是每条 **4096 token** 的请求占用 $4096 \times 128\text{ KB} = 512\text{ MB} = 0.5\text{ GB}$。
   - **账本揭晓**：
     - 跑 **FP16 权重**：$5.6\text{ GB} \div 0.5\text{ GB} \approx \mathbf{11}$ 条并发；
     - 仅把权重压成 **FP8/INT8**：KV 预算暴增到 $24.0 - 8.0 - 2.4 = 13.6\text{ GB}$，同一张卡并发直接跳到 **27 条（2.45×）**！`,
      viz: {
        type: "svg",
        title: "单卡 GPU 显存三段账本几何解剖：为何「能加载 ≠ 能上线」",
        sub: "对比三种真实部署配置：把 100% 显存切成「静态权重 / 可用 KV Cache 池 / 10% 运行时预留」三段，直观看清并发瓶颈。",
        svg: `<svg viewBox="0 0 640 264" role="img" aria-label="三种不同显存与精度配置下的 GPU 显存三段分配几何对比条形图">
          <text x="20" y="25" font-size="13" font-weight="600" fill="var(--fig-ink)">同一张卡怎么切蛋糕？权重省下的每一 GB 都直接变成并发</text>

          <!-- Row 1: 16GB + 7B FP16 -->
          <text x="20" y="54" font-size="11" font-weight="600" fill="var(--fig-bad)">16 GB 卡 · 7B FP16</text>
          <text x="620" y="54" font-size="11" text-anchor="end" fill="var(--fig-bad)">KV 仅剩 0.4 GB → 仅能单条短测，上线即 OOM</text>
          <rect x="20" y="62" width="600" height="30" rx="5" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <!-- 87.5% weights = 525px, 2.5% kv = 15px, 10% reserve = 60px -->
          <rect x="20" y="62" width="525" height="30" rx="5" fill="var(--fig-a)" fill-opacity="0.38" stroke="var(--fig-a)" stroke-width="1"/>
          <rect x="545" y="62" width="15" height="30" fill="var(--fig-good)" fill-opacity="0.45"/>
          <rect x="560" y="62" width="60" height="30" rx="4" fill="var(--fig-warn)" fill-opacity="0.35" stroke="var(--fig-warn)" stroke-width="1"/>
          <text x="282" y="81" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">静态权重 14.0 GB (87.5%)</text>
          <text x="590" y="81" font-size="11" text-anchor="middle" fill="var(--fig-ink)">1.6G</text>

          <!-- Row 2: 24GB L4 + 8B FP16 -->
          <text x="20" y="116" font-size="11" font-weight="600" fill="var(--fig-ink)">24 GB L4 · 8B FP16</text>
          <text x="620" y="116" font-size="11" text-anchor="end" fill="var(--fig-muted)">KV 预算 5.6 GB → 4K 长度约 11 并发</text>
          <rect x="20" y="124" width="600" height="30" rx="5" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <!-- 66.7% weights = 400px, 23.3% kv = 140px, 10% reserve = 60px -->
          <rect x="20" y="124" width="400" height="30" rx="5" fill="var(--fig-a)" fill-opacity="0.38" stroke="var(--fig-a)" stroke-width="1"/>
          <rect x="420" y="124" width="140" height="30" fill="var(--fig-good)" fill-opacity="0.38" stroke="var(--fig-good)" stroke-width="1"/>
          <rect x="560" y="124" width="60" height="30" rx="4" fill="var(--fig-warn)" fill-opacity="0.35" stroke="var(--fig-warn)" stroke-width="1"/>
          <text x="220" y="143" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">静态权重 16.0 GB (66.7%)</text>
          <text x="490" y="143" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-good)">KV 5.6 GB</text>
          <text x="590" y="143" font-size="11" text-anchor="middle" fill="var(--fig-ink)">2.4G</text>

          <!-- Row 3: 24GB L4 + 8B FP8 -->
          <text x="20" y="178" font-size="11" font-weight="600" fill="var(--fig-good)">24 GB L4 · 8B FP8/INT8</text>
          <text x="620" y="178" font-size="11" text-anchor="end" fill="var(--fig-good)">KV 预算 13.6 GB → 4K 长度飙至 27 并发 (2.45×)</text>
          <rect x="20" y="186" width="600" height="30" rx="5" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <!-- 33.3% weights = 200px, 56.7% kv = 340px, 10% reserve = 60px -->
          <rect x="20" y="186" width="200" height="30" rx="5" fill="var(--fig-a)" fill-opacity="0.38" stroke="var(--fig-a)" stroke-width="1"/>
          <rect x="220" y="186" width="340" height="30" fill="var(--fig-good)" fill-opacity="0.38" stroke="var(--fig-good)" stroke-width="1"/>
          <rect x="560" y="186" width="60" height="30" rx="4" fill="var(--fig-warn)" fill-opacity="0.35" stroke="var(--fig-warn)" stroke-width="1"/>
          <text x="120" y="205" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">权重 8.0 GB (33%)</text>
          <text x="390" y="205" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-good)">KV Cache 池 13.6 GB (56.7%)</text>
          <text x="590" y="205" font-size="11" text-anchor="middle" fill="var(--fig-ink)">2.4G</text>

          <!-- Legend -->
          <rect x="20" y="232" width="14" height="14" rx="3" fill="var(--fig-a)" fill-opacity="0.38" stroke="var(--fig-a)" stroke-width="1"/>
          <text x="40" y="243" font-size="11" fill="var(--fig-ink)">静态权重 (固定底数)</text>

          <rect x="195" y="232" width="14" height="14" rx="3" fill="var(--fig-good)" fill-opacity="0.38" stroke="var(--fig-good)" stroke-width="1"/>
          <text x="215" y="243" font-size="11" fill="var(--fig-ink)">KV Cache 池 (决定并发×长度)</text>

          <rect x="415" y="232" width="14" height="14" rx="3" fill="var(--fig-warn)" fill-opacity="0.35" stroke="var(--fig-warn)" stroke-width="1"/>
          <text x="435" y="243" font-size="11" fill="var(--fig-ink)">激活 / Workspace / CUDA Graphs</text>
        </svg>`,
        caption: "几何直觉：把权重从 16 GB 减半到 8 GB，并不只是省了 8 GB 显存——而是让净可用 KV Cache 池从 5.6 GB 扩大到 13.6 GB，直接换来近 2.5 倍的并发容量！"
      },
      readTip: "对照左侧第 3–4 段关于 7B FP16 与 16 GB GPU 的论述，你会立刻明白作者为什么反复强调「能加载权重 ≠ 具备生产余量」。",
      pitfall: "别把所有模型都按 128 KB/token 套公式——那是 Llama-3-8B（8 KV 头、FP16 KV）的数字；老式多头注意力（MHA，32 KV 头）单 token KV 是它的 4 倍（512 KB），而 DeepSeek 的 MLA 架构则能压缩一个数量级。"
    },
    {
      anchor: "",
      title: "② 通用公式对照：速算版为什么在长上下文下会严重翻车？",
      badge: "② 通用公式归位",
      md: String.raw`原文给出的入门速算公式非常简洁：

$$\text{Memory (GB)} = P \times \frac{Q}{8} \times (1 + \text{Overhead})$$

其中 $P$ 是十亿参数量，$Q$ 是比特精度（除以 8 换算成字节），$\text{Overhead}$ 通常取 $10\%\text{–}30\%$。

**为什么原文紧接着自己就打了补丁警告？**
因为 $\text{Overhead} = 20\%$ 只适合**短上下文、低并发**的快速立项拍脑袋。一旦你做 RAG、代码库分析或长文档 Agent，必须把第二项替换成**精确 KV Cache 公式**：

$$M_{\text{KV}} = 2 \times L \times n_{\text{kv}} \times d_{\text{head}} \times s \times B \times b_{\text{kv}}$$

- $2$：Key 和 Value 两份缓存；
- $L$：Transformer 层数（` + "`num_hidden_layers`" + String.raw`）；
- $n_{\text{kv}}$：KV 注意力头数（` + "`num_key_value_heads`" + String.raw`）；
- $d_{\text{head}}$：单头维度（通常为 ` + "`hidden_size / num_attention_heads`" + String.raw`）；
- $s$：平均上下文长度（输入 + 输出总 token）；
- $B$：同时在线的并发序列数（Batch Size）；
- $b_{\text{kv}}$：KV 缓存精度字节数（FP16=2，FP8=1）。

**算一个震撼数字**：还是 Llama-3.1-8B（权重 FP16 = $16\text{ GB}$），如果业务要跑 **$s = 32{,}768$ 长上下文、$B = 16$ 并发**：
$$M_{\text{KV}} = 128\text{ KB/tok} \times 32{,}768 \times 16 = \mathbf{64\text{ GB}}$$
此时 KV Cache 竟然是模型权重本身的 **$400\%$**！如果你用「权重 × 1.2 = 19.2 GB」去买一张 24 GB 卡，线上会直接崩盘。`,
      readTip: "仔细看左侧公式下方那段「The percentage-based overhead is a quick sizing shortcut...」——这就是上面这组精确 KV 公式的由来。",
      pitfall: "还要留意十进制 GB（10^9 字节）与二进制 GiB（1024^3 ≈ 1.074×10^9 字节）的 7.4% 口径差：标称 80 GB 的 H100 实际约 79.2 GiB，卡在边界线上时这 7% 足够决定会不会 OOM。"
    },
    {
      anchor: "",
      title: "③ 解锁原文 <GPUMemoryCalculator /> 的 6 档经典模型需卡速查表",
      badge: "③ 实战查表",
      md: String.raw`左侧原文嵌入的 ` + "`<GPUMemoryCalculator />`" + String.raw` 预设了 6 个最常见的开源模型量级。下表按原文公式（含默认 20% 基础 Overhead）算出最低门槛显存与对应推荐配置，并标注生产高并发建议：

| 预设模型 | FP16 / BF16 门槛（含 20%） | FP8 / INT8 门槛（含 20%） | INT4 / FP4 门槛（含 20%） | 生产推荐起步卡型（按常见量化） |
| :--- | :---: | :---: | :---: | :--- |
| **Llama 3.2 3B** | 7.2 GB | 3.6 GB | 1.8 GB | 1× L4 / T4（甚至笔记本端侧） |
| **Llama 3.1 8B** | 19.2 GB | 9.6 GB | 4.8 GB | 1× L4 (24GB，用 FP8 留足并发) |
| **Qwen2.5 32B** | 76.8 GB | 38.4 GB | 19.2 GB | 1× H100 (80GB，FP8 留 ~40GB KV) |
| **Llama 3.3 70B** | 168.0 GB | 84.0 GB | 42.0 GB | 2× H100 (FP8) 或 1× H200 (141GB) |
| **Llama 3.1 405B** | 972.0 GB | 486.0 GB | 243.0 GB | 8× H100 / 4× H200 (FP8) |
| **DeepSeek V3 671B** | 1610.4 GB | 805.2 GB | 402.6 GB | 8× H200 (1.13 TB) 或 8× MI300X |

**读表要诀**：表中 70B FP8 算出 84 GB——刚好比单张 80GB H100 多出 4 GB，这就是为什么 70B FP8 单卡 H100 硬塞极易崩溃，而 **2× H100** 或 **1× H200 (141GB)** 才是舒服的生产落点！`,
      readTip: "结合顶部的 W2 交互计算器，你可以把表里任一档位的上下文长度从 2048 拖到 16384，亲自验证为何「卡型起步价」和「长上下文高并发价」是两回事。",
      pitfall: "启用多卡张量并行（TP）时，每张卡除了权重分片外，还会各自保有一份 CUDA 运行时、NCCL 通信缓冲区与少量未切分的 Embedding/Norm 层副本，因此多卡总开销略大于单卡之和。"
    },
    {
      anchor: "",
      title: "④ 查 config.json 与硬件精度硬闸门：别买错不支持 FP8/FP4 的卡",
      badge: "④ 硬件精度核对",
      md: String.raw`上线前只需 30 秒，打开 Hugging Face 模型仓库里的 ` + "`config.json`" + String.raw`，抓出 4 个字段就能独立完成全部精确估算：
- ` + "`torch_dtype`" + String.raw`（或 ` + "`quantization_config`" + String.raw`）：看清原仓权重是 ` + "`bfloat16`" + String.raw`、` + "`float8_e4m3fn`" + String.raw` 还是 ` + "`int4`" + String.raw`；
- ` + "`num_hidden_layers`" + String.raw`：层数 $L$；
- ` + "`num_key_value_heads`" + String.raw`：KV 头数 $n_{\text{kv}}$；
- ` + "`hidden_size`" + String.raw` 与 ` + "`num_attention_heads`" + String.raw`：相除即得单头维度 $d_{\text{head}}$。

**最后对照原文末尾的硬件精度硬门槛（:::note）**：
- **Ampere（A100 / A10G / RTX 3090）**：原生支持 **BF16 / FP16 / INT8**，但**没有硬件 FP8 Tensor Core**；
- **Hopper / Ada（H100 / H200 / L4 / L40S）**：原生支持 **FP8**；
- **Blackwell / CDNA4（B200 / MI355X）**：新增原生 **FP4** 硬件支持（更老的卡跑 4-bit 多采用 W4A16 仅权重量化，算前反量化回 FP16）。`,
      readTip: "精读左侧底部的 Note 警示框——这是线上最常出现的「纸面算得通、上卡跑不动」的硬件代差坑。",
      pitfall: "看到模型名写着 FP8 别直接拉到 A100 上跑——即使部分引擎通过 Marlin 等软件反量化内核勉强跑起来，也会丢失原生 FP8 翻倍算力，有时还不如直接选 AWQ INT4。"
    }
  ],
  checks: [
    {
      q: "为什么在 24 GB 的 L4 上跑 Llama-3.1-8B 时，把权重从 FP16 量化到 FP8（体积只缩了一半），却能让 4K 上下文的最大并发数暴涨约 2.45 倍而不只是 2 倍？",
      a: String.raw`因为静态权重吃掉的是固定基数，真正决定并发数的是「**扣除权重与预留后剩下的 KV Cache 净预算**」：
- FP16 权重占 $16\text{ GB}$，扣除 $2.4\text{ GB}$ 预留后，净 KV 预算只剩 $5.6\text{ GB}$；
- FP8 权重降为 $8\text{ GB}$，净 KV 预算暴涨至 $13.6\text{ GB}$；
- 并发比例等于净 KV 预算之比：$\frac{13.6}{5.6} \approx \mathbf{2.43\times}$！这种杠杆效应在显存紧张的卡上尤其惊人。`
    },
    {
      q: "估算生产显存时，在什么情况下可以直接用原文的「Memory = P × (Q/8) × 1.2」速算，什么情况下绝对不行？",
      a: String.raw`- **可以用**：单用户或低并发（$B \le 4$）、短上下文（$s \le 2\text{K}$）的早期立项粗估，快速判断大概要几张卡起步；
- **绝对不行**：长上下文（$s \ge 16\text{K}$）、高并发在线 API 或多轮 Agent 场景。因为 KV Cache 与 $B \times s$ 成正比，可以轻松膨胀到权重本身的 $1\times\text{–}4\times$，必须套用精确公式 $2 \cdot L \cdot n_{\text{kv}} \cdot d_{\text{head}} \cdot s \cdot B \cdot b_{\text{kv}}$（或直接用本页 W2 计算器）核定容量。`
    }
  ]
});
