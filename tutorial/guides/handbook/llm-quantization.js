/* 伴读解说：LLM Inference Handbook · LLM quantization */
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-preparation/llm-quantization.md", {
  title: "LLM 量化破案：为什么压到 4-bit 会崩，以及现代算法怎么救回来",
  enTitle: "LLM quantization",
  book: "LLM Inference Handbook",
  group: "hb-model-prep",
  groupLabel: "LLM Inference Handbook · 上线前模型处理",
  readMin: 15,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题 + 试错破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "3Blue1Brown · 位宽与离群值直觉",
  modelWhy: "量化最容易被背成一堆零散缩写（FP8 / INT4 / AWQ / SmoothQuant / GPTQ），但它们其实是同一场破案的接力：从「朴素降位宽为什么会把模型压傻」出发，揪出激活离群值与权重敏感度两只真凶，每个算法的设计动机就瞬间清晰了。",
  tldr: String.raw`量化用更少比特表示权重、激活或 KV Cache：在带宽受限的 Decode 阶段，把权重从 FP16（2 B）压到 INT4（0.5 B）能让显存占用和权重搬运量近似降为 $1/4$。但「朴素均匀缩放」会被激活中的极端离群值撑爆动态范围，于是才诞生了 **AWQ（保护 1% 显著权重）、SmoothQuant（把离群值难度平摊给权重）、GPTQ（二阶误差逐列补偿）和 FP8（用指数位扛住动态范围）**。`,
  crux: String.raw`**The Crux（核心难题）**：把 7B 模型权重从 FP16（14 GB）压到 INT4（~3.5 GB），显存省 4 倍、Decode 搬运省 4 倍——既然这么划算，为什么不能把所有数字简单线性映射到 ` + "`[-7, +7]`" + String.raw` 一压了之？究竟是谁让朴素 4-bit 量化精度雪崩？`,
  related: [
    { href: "ch/08-quantization.html", label: "第 08 章 · 量化完整数学推导" },
    { href: "ch/F-concepts.html#c-quant-outlier", label: "微教程 · 离群值与量化精度" },
    { href: "ch/F-concepts.html#c-precision", label: "微教程 · FP16 / BF16 / FP8 / INT4" },
    { href: "ch/02-roofline.html", label: "第 02 章 · 屋顶线与算力拐点" }
  ],
  glossary: [
    { en: "W4A16 / W8A8", zh: "权重/激活位宽记法", hint: "W 代表权重位宽、A 代表激活位宽，如 W4A16 指 4-bit 权重存显存、算时反量化回 FP16。" },
    { en: "Memory-bandwidth bound", zh: "显存带宽受限", hint: "Decode 阶段算术强度极低，瓶颈不在算得慢，而在每步把几十 GB 权重从 HBM 搬进核心。" },
    { en: "Activation outliers", zh: "激活离群值", hint: "大模型少数固定通道中比其余值大几十倍的极端激活，会直接把均匀量化刻度压扁。" },
    { en: "PTQ (Post-Training Quantization)", zh: "训练后量化", hint: "无需重训，仅用少量校准样本离线统计分布并压缩权重（AWQ/SmoothQuant/GPTQ 均属此类）。" },
    { en: "Salient weights", zh: "显著权重", hint: "AWQ 发现对应大激活通道的约 1% 权重主导了模型精度，保护它们就能守住低比特质量。" },
    { en: "Pruning", zh: "剪枝", hint: "直接删掉不重要的参数（减少参数个数 N），而量化保留全部参数只减少单参数位宽 b。" },
    { en: "FP8 (E4M3)", zh: "8 位浮点数", hint: "1 位符号 + 4 位指数 + 3 位尾数，靠指数位自然覆盖大动态范围，H100 原生 2× 算力。" }
  ],
  heroViz: {
    type: "widget",
    widget: "W6",
    title: "动手验证：量化位宽探针（显存 · 并发上限 · 屋顶线提速）",
    sub: "拖动「参数量」「显存」「批大小」和「GPU 拐点」，亲眼验证为什么显存压缩比、并发放大倍数和实际提速倍数不是同一个数。",
    caption: "实验建议：先把参数量设 7B、显存 12 GB（FP16 直接装不下，INT4 瞬间跑出高并发）；再把批大小从 1 拖到 128，看算术强度跨过拐点后 4-bit 提速为何撞上算力顶棚。"
  },
  sections: [
    {
      anchor: "Why use quantization",
      title: "动机与屋顶线真相：省的不只是显存，更是每 token 的 HBM 搬运",
      badge: "破案第 1 步 · 收益从哪来",
      md: String.raw`原文开头给出 7B 模型的三档体积：FP32 需 **28 GB**、FP16 砍半至 **14 GB**、INT8 再砍半至 **7 GB**、INT4 压到 **~3.5 GB**（加上每组缩放因子约 3.6–3.7 GB）。为什么这件事对推理工程如此致命？因为它在硬件上同时撬动了三根杠杆：

1. **装得下（更少卡 / 免并行通信）**：70B 模型在 FP16 下重达 140 GB，单张 80 GB GPU 根本装不下，必须拆到两张卡做张量并行（TP=2）并忍受每层 AllReduce 通信；压成 INT4 后降到 ~36 GB，单卡直接拿下。
2. **搬得快（直击 Decode 带宽墙）**：自回归 Decode 每吐 1 个 token 都要把整套权重从 HBM 搬进计算单元一次。设搬运时间为 $t_{\text{mem}} = \frac{N \cdot b}{\text{BW}}$，把 $b$ 从 2 字节降到 0.5 字节，**小 batch 下每 token 延迟的物理下限直接缩成 $1/4$**。
3. **算得快（原生低精度 Tensor Core）**：原文给出 H100 SXM 实测规格——BF16/FP16 Tensor Core 峰值是 **1,979 TFLOPS**，切到 **FP8 / INT8** 直接翻倍至 **3,958 TFLOPS/TOPS**，算力屋顶整整抬高一倍。

### 关键细节：权重量化 ≠ KV Cache 自动变小
把权重从 14 GB 压到 3.5 GB 后，单张 24 GB 卡多腾出 10.5 GB 空间，所以**并发上限确实暴涨**——但那是因为「总池子变大了」，**单 token 的 KV Cache 体积本身没有变小**！要压单 token KV 占用，必须单独开启 KV Cache 量化（如 FP8 KV）。`,
      readTip: "读左侧这一节时重点盯住 H100 的 1,979 → 3,958 TFLOPS 这组对比，以及「Weight quantization does not reduce the KV cache size per token by itself」这句极容易被漏掉的澄清。",
      pitfall: "很多团队把模型压成 W4A16 后在超大 batch（如 batch=128）或长输入 Prefill 上压测，惊讶地发现「竟然没变快甚至略慢」！原因是 W4A16 仅压缩搬运量，计算时仍需反量化回 FP16 跑在 FP16 Tensor Core 上——一旦算术强度越过 GPU 屋顶线拐点变成计算受限，反量化本身反而成了额外指令负担。大 batch 要提速，必须上硬件原生支持的 W8A8 / FP8。"
    },
    {
      anchor: "Quantization formats",
      title: "比特位解剖与「朴素量化撞墙」：1 个离群值如何毁掉整个张量",
      badge: "3B1B 视觉 · 为什么朴素 INT4 会崩",
      md: String.raw`理解表格里 **FP32 / FP16 / FP8 / INT8 / INT4 / INT2** 差异的最好办法，不是死记「Accuracy Drop: Low / Moderate」，而是亲手算一个 4 个数字的小例子，看朴素均匀量化怎么把精度压崩。

### 4 个数字手算：均匀 INT4 遭遇离群值
假设某一层激活向量里有 4 个数：<code>[0.2, -0.5, 1.1, 48.0]</code>，前 3 个是正常信号，第 4 个 <code>48.0</code> 是 LLM 中常见的极端离群值。现在我们要做对称 INT4 量化（整数刻度只有 <code>[-7, +7]</code> 共 15 档）：

1. 为了不截断最大值 <code>48.0</code>，缩放因子被迫拉大到：
   $$\Delta = \frac{\max |x|}{7} = \frac{48.0}{7} \approx 6.86$$
2. 把 4 个数除以 $\Delta$ 并四舍五入取整：
   $$q = \operatorname{round}\!\left(\frac{[0.2,\; -0.5,\; 1.1,\; 48.0]}{6.86}\right) = [0,\; 0,\; 0,\; 7]$$
3. 反量化回浮点数 $\hat{x} = q \cdot \Delta$：
   $$\hat{x} = [0.0,\; 0.0,\; 0.0,\; 48.0]$$

**破案第一现场找到了！** 整段 <code>[-3.43, +3.43]</code> 里的所有精细信息全部塌缩进了同一个桶 <code>0</code>，前三个正常数瞬间全军覆没！而如果换用 **FP8 (E4M3)**，因为有 4 位指数位（动态范围像对数刻度一样非均匀分布），小数附近刻度密、大数附近刻度疏，天生就能同时保住 <code>0.2</code> 和 <code>48.0</code>。`,
      viz: {
        type: "svg",
        title: "比特位分配（FP16 / BF16 / FP8 / INT4）与离群值挤扁刻度示意",
        sub: "上半部：浮点靠指数位（E）保动态范围，定点数全靠均匀刻度；下半部：1 个 48.0 离群值如何把正常区间压成零。",
        svg: `<svg viewBox="0 0 640 312" role="img" aria-label="FP16、BF16、FP8 与 INT4 比特位分配及激活离群值导致均匀量化刻度坍缩示意图">
  <rect x="16" y="16" width="608" height="280" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>

  <!-- Part 1: Bit Layouts -->
  <text x="32" y="39" font-size="12.5" font-weight="700" fill="var(--fig-ink)">① 四种格式的比特位分配（符号 S · 指数 E · 尾数/整数 M）</text>
  <!-- Legend -->
  <rect x="410" y="27" width="12" height="12" rx="2" fill="var(--fig-b)"/>
  <text x="427" y="38" font-size="11" fill="var(--fig-muted)">符号 S</text>
  <rect x="474" y="27" width="12" height="12" rx="2" fill="var(--fig-a)"/>
  <text x="491" y="38" font-size="11" fill="var(--fig-muted)">指数 E（范围）</text>
  <rect x="568" y="27" width="12" height="12" rx="2" fill="var(--fig-good)"/>
  <text x="585" y="38" font-size="11" fill="var(--fig-muted)">尾数</text>

  <!-- FP16: 1 + 5 + 10 = 16 bits, 24px per bit = 384px total starting x=116 -->
  <text x="32" y="68" font-size="11.5" font-weight="600" fill="var(--fig-ink)">FP16 (16b)</text>
  <rect x="116" y="53" width="24" height="20" rx="3" fill="var(--fig-b)"/>
  <text x="128" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">1</text>
  <rect x="142" y="53" width="118" height="20" rx="3" fill="var(--fig-a)"/>
  <text x="201" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">5 位指数</text>
  <rect x="262" y="53" width="236" height="20" rx="3" fill="var(--fig-good)"/>
  <text x="380" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">10 位尾数（高精度）</text>
  <text x="510" y="67" font-size="11" fill="var(--fig-muted)">2 B / 参数</text>

  <!-- BF16: 1 + 8 + 7 = 16 bits -->
  <text x="32" y="96" font-size="11.5" font-weight="600" fill="var(--fig-ink)">BF16 (16b)</text>
  <rect x="116" y="81" width="24" height="20" rx="3" fill="var(--fig-b)"/>
  <text x="128" y="95" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">1</text>
  <rect x="142" y="81" width="190" height="20" rx="3" fill="var(--fig-a)"/>
  <text x="237" y="95" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">8 位指数（同 FP32 范围）</text>
  <rect x="334" y="81" width="164" height="20" rx="3" fill="var(--fig-good)"/>
  <text x="416" y="95" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">7 位尾数</text>
  <text x="510" y="95" font-size="11" fill="var(--fig-muted)">2 B / 参数</text>

  <!-- FP8 E4M3: 1 + 4 + 3 = 8 bits -->
  <text x="32" y="124" font-size="11.5" font-weight="600" fill="var(--fig-ink)">FP8 E4M3</text>
  <rect x="116" y="109" width="24" height="20" rx="3" fill="var(--fig-b)"/>
  <text x="128" y="123" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">1</text>
  <rect x="142" y="109" width="94" height="20" rx="3" fill="var(--fig-a)"/>
  <text x="189" y="123" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">4 位指数</text>
  <rect x="238" y="109" width="70" height="20" rx="3" fill="var(--fig-good)"/>
  <text x="273" y="123" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">3 位尾数</text>
  <text x="320" y="123" font-size="11" fill="var(--fig-a)">非均匀刻度，天然扛大范围</text>
  <text x="510" y="123" font-size="11" fill="var(--fig-muted)">1 B / 参数</text>

  <!-- INT4: 1 + 3 = 4 bits -->
  <text x="32" y="152" font-size="11.5" font-weight="600" fill="var(--fig-ink)">INT4 (4b)</text>
  <rect x="116" y="137" width="24" height="20" rx="3" fill="var(--fig-b)"/>
  <text x="128" y="151" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">1</text>
  <rect x="142" y="137" width="70" height="20" rx="3" fill="var(--fig-c)"/>
  <text x="177" y="151" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">3 位数值</text>
  <text x="224" y="151" font-size="11" fill="var(--fig-warn)">无指数位！仅 16 个等距刻度，极怕离群值</text>
  <text x="510" y="151" font-size="11" fill="var(--fig-muted)">0.5 B / 参数</text>

  <!-- Divider -->
  <line x1="32" y1="172" x2="608" y2="172" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="4 3"/>

  <!-- Part 2: Outlier Collapsing Uniform INT4 Bins -->
  <text x="32" y="194" font-size="12.5" font-weight="700" fill="var(--fig-ink)">② 均匀 INT4 量化撞墙现场：1 个 48.0 离群值把全部正常值挤进「0 桶」</text>

  <!-- Number line from 0 to 48 -->
  <line x1="60" y1="244" x2="584" y2="244" stroke="var(--fig-ink)" stroke-width="1.5"/>
  <!-- 7 uniform quantization bins: 0, 6.86, 13.7, 20.6, 27.4, 34.3, 41.1, 48.0 (step 74.8px) -->
  <rect x="60" y="218" width="37" height="26" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1"/>
  <line x1="60" y1="238" x2="60" y2="250" stroke="var(--fig-ink)" stroke-width="1.5"/>
  <line x1="135" y1="238" x2="135" y2="250" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="210" y1="238" x2="210" y2="250" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="285" y1="238" x2="285" y2="250" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="360" y1="238" x2="360" y2="250" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="435" y1="238" x2="435" y2="250" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="510" y1="238" x2="510" y2="250" stroke="var(--fig-muted)" stroke-width="1.2"/>
  <line x1="584" y1="238" x2="584" y2="250" stroke="var(--fig-b)" stroke-width="1.8"/>

  <!-- Bin labels -->
  <text x="60" y="266" text-anchor="middle" font-size="11" fill="var(--fig-ink)">q=0</text>
  <text x="135" y="266" text-anchor="middle" font-size="11" fill="var(--fig-muted)">q=1</text>
  <text x="210" y="266" text-anchor="middle" font-size="11" fill="var(--fig-muted)">q=2</text>
  <text x="285" y="266" text-anchor="middle" font-size="11" fill="var(--fig-muted)">q=3</text>
  <text x="360" y="266" text-anchor="middle" font-size="11" fill="var(--fig-muted)">q=4</text>
  <text x="435" y="266" text-anchor="middle" font-size="11" fill="var(--fig-muted)">q=5</text>
  <text x="510" y="266" text-anchor="middle" font-size="11" fill="var(--fig-muted)">q=6</text>
  <text x="584" y="266" text-anchor="middle" font-size="11" font-weight="700" fill="var(--fig-b)">q=7</text>

  <!-- Normal values clustered near 0 -->
  <circle cx="64" cy="233" r="4" fill="var(--fig-a)"/>
  <circle cx="71" cy="233" r="4" fill="var(--fig-a)"/>
  <circle cx="79" cy="233" r="4" fill="var(--fig-a)"/>
  <text x="108" y="214" font-size="11" font-weight="600" fill="var(--fig-warn)">99% 正常值 [0.2, 0.5, 1.1] 全塌缩到 q=0</text>
  <line x1="78" y1="226" x2="104" y2="213" stroke="var(--fig-warn)" stroke-width="1"/>

  <!-- Empty middle bins callout -->
  <text x="330" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">← 5 档宝贵刻度完全空置浪费 →</text>

  <!-- Outlier dot at 48.0 -->
  <circle cx="584" cy="233" r="5.5" fill="var(--fig-b)"/>
  <text x="546" y="214" text-anchor="middle" font-size="11" font-weight="700" fill="var(--fig-b)">离群值 48.0</text>
  <text x="320" y="286" text-anchor="middle" font-size="11" fill="var(--fig-muted)">对称 INT4 步长 Δ = 48.0 / 7 ≈ 6.86；去掉或平摊这个离群值，全部刻度瞬间恢复精细分辨力</text>
</svg>`,
        caption: "这就是一切现代 LLM 量化算法要对付的物理根源：有限的比特档位被极少数大值绑架了。"
      },
      readTip: "左侧表格下方有一句极重要的提醒：MoE 模型估算权重显存必须按「总存储参数量」（如 Mixtral 8×7B ≈ 47B）而不是每 token 激活参数量算，因为路由随时可能选中任意专家，所有专家都必须常驻显存。",
      pitfall: "别把 BF16 当成「更省显存的 FP16」——两者都是 16-bit（2 字节/参数），省的不是显存，而是 BF16 拿 3 位尾数换了 3 位指数，动态范围与 FP32 相同，训练和推理时远不容易上溢变成 NaN。"
    },
    {
      anchor: "What to quantize",
      title: "三类量化对象难度梯度：权重最乖、KV Cache 怕排错队、激活最凶",
      badge: "破案第 2 步 · 锁定案发现场",
      md: String.raw`原文把可量化的对象按难度排出了清晰梯度，记住每个对象的物理性格：

| 量化对象 | 生成时机 | 分布特征 | 典型方案与收益 |
|---|---|---|---|
| **权重 (Weights)** | 静态（离线已知） | 分布相对平滑，可离线分组（如每 128 个权重配 1 个 FP16 缩放因子） | **W4A16 / W8A16**，落地最稳，立刻砍权重显存与 Decode 带宽 |
| **KV Cache** | 运行时动态生成 | 长上下文 + 高并发时的显存头号杀手；Key 通道常出现离群值 | **FP8 KV Cache / INT8 KV**，必须保住 $Q \cdot K^T$ 注意力得分排序 |
| **激活 (Activations)** | 运行时动态生成 | 6.7B 以上模型会在**少数固定隐藏通道**稳定冒出 $10\times\text{--}100\times$ 离群值 | **FP8 (W8A8) 或 SmoothQuant INT8**，解锁 2× Tensor Core 算力 |

为什么原文特意强调 KV Cache 量化「unlike weight quantization」？因为权重可以离线慢慢搜最优缩放因子，但 KV Cache 是在每个请求到来时**实时写进显存**的，而且在随后几百上千步 Decode 中反复参与点积 $Q \cdot K^T$——一旦 Key 的精度失真导致 Softmax 把注意力错分给无关历史 token，长文回忆能力就会断崖下跌。`,
      readTip: "精读左侧本节最后一句「accurate key/query similarity scores」，理解 KV 量化为何对长上下文大海捞针（Needle-in-a-Haystack）评测特别敏感。",
      pitfall: "很多引擎默认只量化权重（例如加载一个 AWQ 模型时，KV Cache 依然是 BF16/FP16）。如果你的线上业务是 32k 长上下文、KV 占了 70% 显存，光量化权重治标不治本，必须额外开启 --kv-cache-dtype fp8（如 vLLM/SGLang）并在长文评测集上验过质量。"
    },
    {
      anchor: "Quantization vs. pruning",
      title: "量化 vs 剪枝：砍「位宽 b」还是砍「参数个数 N」？",
      badge: "边界对比 · 为什么生产首选量化",
      md: String.raw`原文把两者压缩成两句极其凝练的对比：
- **量化**减少每个权重的比特数（改 $b$）；
- **剪枝（Pruning）**直接删掉不重要的权重、神经元、注意力头甚至整层（改 $N$）。

两者甚至可以在流水线里串联：<code>Train → Prune → Fine-tune → Quantize → Deploy</code>（注意中间必须多一步 **Fine-tune 恢复精度**）。

### 为什么现实生产系统里量化远比剪枝普及？
这背后是硬核的 **GPU 硬件现实**：
1. **非结构化剪枝很难变成真实加速**：哪怕你把矩阵里 50% 接近零的权重置零，它们东一个西一个散落在矩阵里，GPU Tensor Core 依然要按密集矩阵读取与计算（除非做硬件支持的 2:4 半结构化稀疏，或者直接砍掉整层/整头——但那往往大幅伤精度且需重新微调恢复）。
2. **量化几乎零重训且硬件原生加速**：现代 GPU 的 Tensor Core 与定制反量化 kernel（Marlin、FP8 GEMM）直接把低比特变成实打实的显存减半与吞吐翻倍。`,
      readTip: "左侧给出了经典的五步部署流水线，留意第 3 步「Fine-tune the model」：剪枝后通常必须微调修补损伤，而现代 PTQ 量化往往可以跳过重训直接上线。",
      pitfall: "千万别以为「剪枝掉 50% 权重 = 推理快 2 倍」。只有结构化剪枝（删掉整行/整列/整头/整层）或匹配硬件稀疏格式（如 Ampere/Hopper 2:4 稀疏）才能把稀疏度兑现成真实延迟下降。"
    },
    {
      anchor: "When to use quantization",
      title: "工程决策闸门：什么时候果断量化，什么时候千万别硬压",
      badge: "止损清单 · 适用与禁区",
      md: String.raw`量化不是无脑开关。把左侧列出的「该用 / 不该用」拆成四条可直接执行的上线前检查项：

1. **看卡与模型体量**：单卡 24 GB 想塞 14B–32B，或者 80 GB 卡想免掉双卡 TP 部署 70B → **强烈推荐量化**；如果模型本身只有 1B–3B，参数冗余极少，压成 4-bit 省下的不到 2 GB 显存往往换不回逻辑能力的明显退化。
2. **看硬件原生支持**：H100 / B200 原生支持 FP8，直接上 FP8 几乎是免费午餐；旧卡（如 V100 / T4 甚至老消费卡）既缺 FP8 又缺高效 W4A16 内核，强行量化可能因软件模拟反量化而出现「省了显存、延迟反升」。
3. **看任务容错度**：代码生成、数学多步推理、医疗/金融合规判断对微小 logit 扰动比闲聊敏感得多——这类任务用 **FP8 或 W8A8** 通常稳健，上 **INT4** 必须跑你自己的领域评估集（不能只看公开 WikiText 困惑度）。
4. **先找现成量化版**：原文 Tip 非常务实——Hugging Face 模型树（Model Tree）上已有大量经过严格评测的官方/社区 FP8、AWQ、GPTQ 权重，优先拿来测，不要轻易从零手撸量化脚本。`,
      readTip: "左侧列出「Quantization reduces KV cache size per token」这一条时，结合前文「Weight quantization does not reduce the KV cache size per token by itself」一起看：完整含义是开启 KV Cache 量化才能缩小单 token KV，而纯权重量化是通过腾出显存间接提升并发。",
      pitfall: "最危险的评测陷阱是「只看困惑度（Perplexity）不看长程逻辑/格式遵循率」：很多 4-bit 模型困惑度只涨了 0.1，但在复杂 JSON 工具调用或多步推理里失效率翻倍。上线前务必用真实业务评估集做 A/B 回归。"
    },
    {
      anchor: "Quantization methods",
      title: "四大现代破案解法：AWQ、SmoothQuant、GPTQ 与框架一行命令落地",
      badge: "破案第 3 步 · 真正解法",
      md: String.raw`前面我们抓出了两只罪魁祸首：**激活里极少数通道的极端离群值**，以及 **4-bit 舍入误差累积**。现代三大代表性 PTQ 算法，各自用极其巧妙的数学把这两个问题拆了：

| 算法 | 目标位宽 | 核心数学武器 | 硬件甜点与定位 |
|---|---|---|---|
| **AWQ** | W4A16 | 用离线激活统计找出 ~1% 显著权重通道，对权重放大 $s$、对激活缩小 $s^{-1}$：$Y=(Xs^{-1})(sW)$ | 边缘端 / 单卡低并发低延迟首选，泛化极稳 |
| **SmoothQuant** | **W8A8** (INT8) | 用 $s_j = \frac{\max(|X_j|)^\alpha}{\max(|W_j|)^{1-\alpha}}$ 把激活尖峰削平、把量化难度平摊给权重 | 免训练全 INT8（原文：最高 2× 省显存、1.56× 提速） |
| **GPTQ** | W4A16 / 3-bit / 2-bit | 借二阶近似逆 Hessian 矩阵，逐列量化并把当前列舍入误差补偿到后面未量化列 | 超大模型（175B 仅 ~4 GPUh，定制 kernel 约 3.25× 提速） |
| **FP8 (E4M3 / MXFP8)** | **W8A8** (FP8) | 浮点指数位原生吸收大动态范围，基本免复杂离线重排 | Hopper / Blackwell 生产集群默认首选 |

点击下方步进推演器，一步步看清从「朴素量化崩盘」到三大算法与框架一行落地命令的完整破案链路。`,
      viz: {
        type: "stepper",
        title: "破案演进：朴素量化如何一步步进化到 AWQ / SmoothQuant / GPTQ / FP8",
        sub: "逐步点击，观察每个方法精确修补了哪一块缺陷。",
        steps: [
          {
            label: "0 · 朴素均匀量化（撞墙）",
            metrics: [
              { label: "目标格式", value: "Naive INT4 / W8A8", tone: "bad" },
              { label: "激活离群值", value: "直接撑爆刻度", tone: "bad" },
              { label: "模型质量", value: "困惑度飙升 / 乱码", tone: "bad" }
            ],
            bars: [
              { label: "显存压缩", pct: 95, text: "最高 4×", tone: "good" },
              { label: "精度保留", pct: 25, text: "严重失真", tone: "bad" }
            ],
            note: String.raw`直接按整个张量的 $\max |x|$ 算步长 $\Delta$：少数 $10\times\text{--}100\times$ 离群值把 99% 正常值挤进 0 附近，且对所有权重一视同仁，导致 4-bit 权重量化或 8-bit 激活量化精度雪崩。`
          },
          {
            label: "1 · AWQ（保 1% 显著权重）",
            metrics: [
              { label: "目标格式", value: "W4A16", tone: "good" },
              { label: "保护策略", value: "按激活均值选 ~1% 通道", tone: "accent" },
              { label: "是否需反向传播", value: "否（抗过拟合）", tone: "good" }
            ],
            bars: [
              { label: "显存压缩", pct: 90, text: "~3.8×（含 group scale）", tone: "good" },
              { label: "精度保留", pct: 92, text: "接近 FP16", tone: "good" }
            ],
            note: String.raw`**神来之笔**：先不把显著权重留在 FP16（混合精度会毁掉硬件对齐），而是用代数恒等变形 $Y = X W = (X \cdot s^{-1})(s \cdot W)$ 把对应大激活的 1% 权重通道乘大 $s>1$ 再做 INT4 量化——它们的相对舍入误差缩小 $s$ 倍，硬件内核却保持纯正统一 INT4！`
          },
          {
            label: "2 · SmoothQuant（难度转移 W8A8）",
            metrics: [
              { label: "目标格式", value: "W8A8 (INT8)", tone: "good" },
              { label: "实测省显存", value: "最高 2×", tone: "good" },
              { label: "实测提速", value: "最高 1.56×", tone: "accent" }
            ],
            bars: [
              { label: "激活平滑度", pct: 90, text: "尖峰削平，可进 INT8", tone: "good" },
              { label: "大 batch 算力利用率", pct: 88, text: "吃满 INT8 Tensor Core", tone: "accent" }
            ],
            note: String.raw`同样利用恒等变换 $Y = (X \operatorname{diag}(s)^{-1})(\operatorname{diag}(s) W)$，选 $s_j = \max(|X_j|)^\alpha / \max(|W_j|)^{1-\alpha}$（常用 $\alpha=0.5$）。原本激活极难量化、权重很平滑——乘完后两边都变得「刚刚好适合 INT8」，一举打通免训练全 INT8 推理！`
          },
          {
            label: "3 · GPTQ（二阶误差逐列补偿）",
            metrics: [
              { label: "目标格式", value: "W4A16 / 3-bit / 2-bit", tone: "accent" },
              { label: "175B 量化耗时", value: "~4 GPU 小时", tone: "good" },
              { label: "定制内核提速", value: "~3.25× vs FP16", tone: "good" }
            ],
            bars: [
              { label: "极致压缩下探能力", pct: 96, text: "支持 3-bit / 2-bit", tone: "accent" },
              { label: "精度保留 (4-bit)", pct: 90, text: "低困惑度", tone: "good" }
            ],
            note: String.raw`不满足于简单四舍五入：把矩阵按列块依次量化，每量化完一列产生舍入误差 $\delta_q$，就立刻利用校准集估计的二阶信息（近似逆 Hessian $H^{-1}$）去微调后面尚未量化的列，把整体输出误差 $\|(W-\hat{W})X\|_2^2$ 压到最低。`
          },
          {
            label: "4 · FP8 与现代引擎一行落地",
            metrics: [
              { label: "推荐格式", value: "FP8 (E4M3 / MXFP8)", tone: "good" },
              { label: "H100 算力", value: "3,958 TFLOPS (2×)", tone: "good" },
              { label: "上线门槛", value: "单条启动参数", tone: "good" }
            ],
            bars: [
              { label: "精度保留", pct: 98, text: "几乎无损", tone: "good" },
              { label: "运维简便度", pct: 96, text: "MAX/vLLM/SGLang 原生", tone: "good" }
            ],
            note: String.raw`现代推理引擎已经把量化封装成一行启动参数，无需手写底层算法：`,
            code: `# MAX (float8_e4m3fn / float4_e2m1fnx2 / q4_k / gptq)
max serve --model meta-llama/Llama-3.1-8B-Instruct --quantization-encoding float8_e4m3fn

# vLLM (fp8_per_tensor / fp8_per_block / mxfp8 / bitsandbytes)
vllm serve --model meta-llama/Llama-3.1-8B-Instruct --quantization mxfp8

# SGLang (awq / gptq / fp8 / bitsandbytes)
sglang serve --model-path meta-llama/Llama-3.1-8B-Instruct --quantization fp8`
          }
        ],
        caption: "对比观察：AWQ 和 SmoothQuant 用的竟是同一个矩阵等价变换公式，只是按不同目标选择缩放向量 s！"
      },
      readTip: "左侧在 MAX / vLLM / SGLang 三个标签页里列出了具体参数名（如 float8_e4m3fn、mxfp8、fp8_per_block、q4_k），可以把它们当成线上配置速查表——特别注意 vLLM 留空 --quantization 时会自动读取模型目录里的 quantization_config。",
      pitfall: "注意区分「在线量化（加载 FP16 权重在启动时转成 FP8）」与「离线预量化 checkpoint（如 AutoAWQ / AutoGPTQ 事先校准好的 4-bit 权重）」：FP8 在线量化往往几秒钟就绪且几乎无损，但 INT4 如果不做离线校准而强行在线暴力转换（如简单 bitsandbytes NF4），吞吐往往远不如离线 AWQ/GPTQ + Marlin 高性能内核。"
    }
  ],
  checks: [
    {
      q: "AWQ 和 SmoothQuant 都用了代数恒等变换 Y = (X · diag(s)^(-1))(diag(s) · W)，请说明两者选择缩放向量 s 的目的有什么本质区别？",
      a: String.raw`两者目标位宽不同：**SmoothQuant 做 W8A8**，痛点是激活 $X$ 尖峰太大压不进 INT8，所以它选 $s_j \approx \max(|X_j|)^{0.5}/\max(|W_j|)^{0.5}$ 把激活的动态范围削平、把困难分摊给原本平坦的权重；**AWQ 做 W4A16**，激活本来就留在 FP16 不怕尖峰，痛点是 4-bit 权重舍入误差太大，所以它找出激活幅值最大的 ~1% 显著通道，放大那部分权重 $s>1$ 来缩小其相对量化误差。`
    },
    {
      q: "为什么在单并发（batch=1）Decode 时，W4A16 往往能跑出接近 3× 的提速，但在 batch=128 或长文本 Prefill 时提速会大幅缩水甚至消失？",
      a: String.raw`Decode 在 batch=1 时处于典型的 **Memory-bandwidth bound**，算术强度极低，耗时主要由「从 HBM 搬运权重」决定，W4A16 搬运量缩为 $1/4$ 因此提速显著。但当 batch 增大或进入 Prefill 阶段，算术强度跃过 GPU 屋顶线拐点进入 **Compute bound**；此时 W4A16 仍需把 4-bit 反量化回 FP16 并在 FP16 Tensor Core 上做乘加，算力天花板没抬高，反而多出反量化指令开销。`
    },
    {
      q: "把一个 7B 模型从 FP16 权重量化到 INT4，单 token 的 KV Cache 占用变小了吗？那为什么实测最大并发请求数还是涨了好几倍？",
      a: String.raw`单 token 的 KV Cache **没有变小**（因为模型层数、KV 头数、头维和 KV 精度都没变）。最大并发数大涨是因为权重从 14 GB 降到 ~3.6 GB，释放出超过 10 GB 的宝贵 HBM 空间全部划给了 KV Cache 池——相当于「单个杯子一样大，但装杯子的桌子变宽了好几倍」。如果想让杯子本身也变小，需要额外开启 KV Cache 量化（如 FP8 KV）。`
    }
  ]
});
