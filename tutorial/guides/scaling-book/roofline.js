/* 伴读解说：How to Scale Your Model — Chapter 1: All About Rooflines
   体裁：Diátaxis Explanation | 主心智模型：3Blue1Brown（具体→视觉→公式）+ OSTEP 夹逼破案 */
window.IEGuide.register("books/web-books/scaling-book/roofline.md", {
  title: "屋顶线全解：为什么一次计算是 50ms 而不是 5ms",
  enTitle: "All About Rooflines",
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
  secondaryModelLabel: "OSTEP · 上下界破案",
  modelWhy: "屋顶线最容易被背成一条空洞公式。按 3Blue1Brown 路径，先拿 H100 与 TPU v5e/v6e 的 3 组具体数字手算耗时，再看对数屋顶线与矩阵长方体的体面积比几何，最后自然长出 B > 240、量化拐点与跨卡通信屋顶线。",
  tldr: String.raw`任何算子的耗时都被死死夹在 $\max(T_\text{math}, T_\text{comms})$ 与 $T_\text{math} + T_\text{comms}$ 这条**最多差 2 倍**的窄缝里。当算法算术强度 $\text{AI}=\text{FLOPs}/\text{Bytes}$ 超过硬件拐点（TPU v5e 为 **240**，H100 为 **295** FLOPs/byte）才吃满算力；对 bf16 矩阵乘，这等价于一条极简铁律：**单副本 token 批大小 $B > 240$（GPU 约 295）**。`,
  crux: String.raw`同样做 $10^{12}$ 次浮点运算，H100 理论只需 $1.01\text{ ms}$，为什么点积或小 batch 推理却慢上几十倍？把「算得多快」和「搬得多快」放进同一张屋顶线图，一切瓶颈瞬间显形。`,
  related: [
    { href: "ch/02-roofline.html", label: "第 02 章 · 屋顶线与算术强度" },
    { href: "ch/08-quantization.html", label: "第 08 章 · 量化如何撬动屋顶线" },
    { href: "ch/B-formulas.html", label: "附录 B · 核心公式速查" },
    { href: "ch/F-concepts.html#c-flops-intensity", label: "概念卡 · 算术强度与拐点" }
  ],
  glossary: [
    { en: "T_math / T_comms", zh: "计算时间 / 搬数时间", hint: "前者 = 总 FLOPs ÷ 算力速率；后者 = 总字节 ÷ 内存或网络带宽" },
    { en: "Arithmetic Intensity (AI)", zh: "算术强度（操作强度）", hint: "算法每搬运 1 字节数据所执行的浮点运算次数，单位 FLOPs/byte" },
    { en: "Peak / Critical Intensity", zh: "硬件临界算术强度（拐点）", hint: "硬件峰值算力 ÷ 带宽；TPU v5e MXU 为 240，H100 SXM 为 295" },
    { en: "Compute-bound", zh: "算力受限", hint: "T_math > T_comms，即算法 AI > 硬件拐点，算力单元吃满" },
    { en: "Comms / Memory-bound", zh: "通信（访存/带宽）受限", hint: "T_comms > T_math，算力单元大部分时间在干等数据搬运" },
    { en: "Per-replica Token Batch (B)", zh: "单副本 Token 批大小", hint: "注意单位是 token 而非序列条数！多卡模型并行不改变单副本的临界 B" }
  ],
  heroViz: {
    type: "widget",
    widget: "W1",
    title: "动手先玩：单卡 Roofline 屋顶线互动探针（W1）",
    sub: "拖动批大小与权重精度，观察工作点沿斜坡爬升直到撞上水平算力天花板。切到 H100 SXM 可直接验证原文课后题 Q2 与 Q5。",
    caption: "注意观察：把精度从 FP16 降到仅权重 4-bit（算力上限不变、搬运减为 1/4）时，工作点向右飞跃，临界批直接降为 1/4。"
  },
  sections: [
    {
      anchor: "Where Does the Time Go?",
      title: "时间究竟花在了哪？用 3 个具体数字夹出 2 倍窄缝",
      badge: "① 3B1B 具体算例 → 夹逼定理",
      md: String.raw`先别急着背公式，直接拿原文给出的 3 个真实芯片数字心算一下：假设你要做 $10^{12}$ 次 bf16 浮点运算：

- **NVIDIA H100 SXM**：峰值 $9.89\times 10^{14}\text{ FLOPs/s}$，HBM 带宽 $3.35\text{ TB/s}$ → 纯计算耗时 $T_\text{math} = \frac{10^{12}}{9.89\times 10^{14}} \approx \mathbf{1.01\text{ ms}}$；
- **Google TPU v6e**：峰值 $9.1\times 10^{14}\text{ FLOPs/s}$，HBM 带宽 $1.6\text{ TB/s}$ → 纯计算耗时 $\approx \mathbf{1.10\text{ ms}}$；
- **Google TPU v5e**：峰值 $1.97\times 10^{14}\text{ FLOPs/s}$，HBM 带宽 $8.2\times 10^{11}\text{ B/s}$ → 两者一除，恰好得到全书高频常数 **$\mathbf{240\text{ FLOPs/byte}}$**。

但芯片算东西前，必须先从内存（片内 HBM）或别的芯片（片间 ICI/DCN/PCIe）把张量搬过来：

$$T_\text{math} = \frac{\text{FLOPs}}{\text{Accelerator FLOPs/s}}, \qquad T_\text{comms} = \frac{\text{Bytes}}{\text{Bandwidth Bytes/s}}$$

这里藏着屋顶线模型**最值钱的 2 倍夹逼定理**：在芯片内部，计算和搬数通常可以流水线**重叠（overlap）**。完全重叠时总耗时是两者的最大值，完全串行时是两者的和——而它们之间最多只差 2 倍：

$$T_\text{lower} = \max(T_\text{math}, T_\text{comms}) \;\le\; T_\text{actual} \;\le\; T_\text{upper} = T_\text{math} + T_\text{comms} \;\le\; 2\cdot T_\text{lower}$$

把 $T_\text{math} > T_\text{comms}$ 移项整理，**算术强度（Arithmetic Intensity）**就自然跳出来了——一边只取决于**算法本身**，另一边只取决于**硬件本身**：

$$\underbrace{\frac{\text{Computation FLOPs}}{\text{Communication Bytes}}}_{\text{算法算术强度 }\text{AI}(\text{algo})} \;>\; \underbrace{\frac{\text{Accelerator FLOPs/s}}{\text{Bandwidth Bytes/s}}}_{\text{硬件临界拐点 }\text{AI}(\text{hw})}$$

拿原文的 **bf16 向量点积** <code>x · y</code> 试刀：读两个长度 $N$ 的 bf16 向量共 $4N$ 字节、写回 2 字节，只做 $2N-1$ 次乘加，所以 $\text{AI} = \frac{2N-1}{4N+2} \to \mathbf{0.5}$ FLOPs/byte！不管 $N$ 拉到一百万还是一亿，每搬 1 字节只算半次，永远远远够不到硬件拐点，注定死在带宽墙上。`,
      viz: {
        type: "svg",
        title: "计算与通信重叠的 2× 夹逼时间线",
        sub: "只要能把搬数和计算流水线重叠，真实耗时就贴近 max(T_math, T_comms)；哪怕完全不重叠，也绝不超过 2 倍下界。",
        caption: "工程估算一律先用 T_lower = max(T_math, T_comms) 抓主要矛盾：上排算力单元大面积空转（Comms-bound），下排才真正吃满硬件。",
        svg: `<svg viewBox="0 0 640 218" role="img" aria-label="计算时间与搬数时间的串行上界与重叠下界对比">
  <!-- Section 1: Comms-bound -->
  <text x="20" y="24" font-size="12" font-weight="600" fill="var(--fig-bad)">情形 A：通信受限（AI &lt; 硬件拐点，T_comms 远大于 T_math）</text>
  <text x="20" y="48" font-size="11" fill="var(--fig-muted)">串行上界 T_upper</text>
  <rect x="132" y="34" width="240" height="20" rx="4" fill="var(--fig-b)"/>
  <text x="252" y="48" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">搬数 T_comms = 8 ms</text>
  <rect x="374" y="34" width="60" height="20" rx="4" fill="var(--fig-a)"/>
  <text x="404" y="48" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">2 ms</text>
  <text x="446" y="48" font-size="11" fill="var(--fig-ink)">= 10 ms</text>

  <text x="20" y="79" font-size="11" fill="var(--fig-muted)">重叠下界 T_lower</text>
  <rect x="132" y="62" width="240" height="14" rx="3" fill="var(--fig-b)"/>
  <rect x="132" y="78" width="60" height="14" rx="3" fill="var(--fig-a)"/>
  <rect x="194" y="78" width="178" height="14" rx="3" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-dasharray="3 2"/>
  <text x="283" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">算力单元空转等待（浪费 75%）</text>
  <text x="384" y="78" font-size="11" font-weight="600" fill="var(--fig-bad)">= 8 ms（受限于搬数）</text>

  <line x1="20" y1="108" x2="620" y2="108" stroke="var(--fig-line)" stroke-width="1"/>

  <!-- Section 2: Compute-bound -->
  <text x="20" y="130" font-size="12" font-weight="600" fill="var(--fig-good)">情形 B：算力受限（AI &gt; 硬件拐点，T_math 盖过 T_comms）</text>
  <text x="20" y="154" font-size="11" fill="var(--fig-muted)">串行上界 T_upper</text>
  <rect x="132" y="140" width="90" height="20" rx="4" fill="var(--fig-b)"/>
  <text x="177" y="154" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">3 ms</text>
  <rect x="224" y="140" width="270" height="20" rx="4" fill="var(--fig-a)"/>
  <text x="359" y="154" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">计算 T_math = 9 ms</text>
  <text x="506" y="154" font-size="11" fill="var(--fig-ink)">= 12 ms</text>

  <text x="20" y="185" font-size="11" fill="var(--fig-muted)">重叠下界 T_lower</text>
  <rect x="132" y="168" width="270" height="14" rx="3" fill="var(--fig-a)"/>
  <rect x="132" y="184" width="90" height="14" rx="3" fill="var(--fig-b)"/>
  <text x="234" y="195" font-size="11" fill="var(--fig-good)">搬数被计算完全藏住 → 算力 100% 吃满</text>
  <text x="414" y="182" font-size="11" font-weight="600" fill="var(--fig-good)">= 9 ms</text>
</svg>`
      },
      readTip: "别漏看左侧的两个脚注：第一，H100/B200 实测常只跑到标称峰值 FLOPs 的 80~85%，而 TPU 较容易接近 95%；第二，点积其实跑在 TPU 的向量单元 VPU（v5p 拐点约 3）而非 MXU（拐点 240），但 0.5 依然低于 3，仍是带宽受限。",
      pitfall: "「通信受限（comms-bound）」在这本书里是广义说法——它既指芯片内部 HBM 访存带宽受限，也指跨芯片网络带宽受限。千万别看到 communication 就以为一定是多卡网络问题。"
    },
    {
      anchor: "Visualizing rooflines",
      title: "对数屋顶线的几何意义：两条直线怎么切出红黄绿三区",
      badge: "② 视觉直觉 · 双对数坐标系",
      md: String.raw`为什么论文里都爱把 Roofline 画在**双对数坐标（log-log plot）**上？因为实际可达算力是：

$$\text{Achieved FLOPs/s} = \min\bigl(\text{AI} \times \text{BW},\; C_\text{peak}\bigr)$$

两边取对数后，乘法变加法，于是图像变成了极其清爽的**「斜坡 + 平顶」屋檐**：

- **左段斜坡（红区，带宽受限）**：$\log(\text{Throughput}) = \log(\text{AI}) + \log(\text{BW})$，这是一条斜率恒为 $1$（45°）的直线。这里每把算法 AI 翻一倍，或者把硬件带宽从 $\text{BW}_1$ 升级到 $\text{BW}_2$（整条斜坡向上/向左平移），吞吐就老老实实翻一倍。
- **右段平顶（绿区，算力受限）**：撞上水平天花板 $C_\text{peak}$。此时算力单元已经 100% 满载，**你再把带宽加倍、再怎么放大 batch 提高 AI，吞吐纹丝不动**。
- **中间黄区（BW1 与 BW2 之间）**：恰好揭示了硬件演进的意义——从低带宽硬件升级到高带宽硬件（例如把数据放进片上 VMEM、或换上 HBM3e），会让拐点左移，把原本卡在红区的算法直接「解放」进绿区！

所以，面对一个卡在红区的慢算子，全世界工程师手里只有**两招**：要么**向右移**（攒批、算子融合、权重量化来拉高算法 AI），要么**抬斜坡**（利用片上缓存、或增加并行卡数聚合更多 HBM 带宽）。`,
      readTip: "看左侧的 roofline-improved.png 时，试着用手指比划 Algo 1 往右移动到绿区、和 BW1 向上抬到 BW2 这两个动作——后面整本书的所有优化（Batching、FlashAttention、Quantization、VMEM Prefetch）都能映射成这两个箭头之一。",
      pitfall: "注意上面的互动组件 W1 纵轴是线性刻度、横轴是对数刻度，所以斜坡看起来像一条向上弯曲的指数曲线；而原文图示是双对数坐标，斜坡才是直线。坐标刻度不同，但拐点数值完全一致。"
    },
    {
      anchor: "Matrix multiplication",
      title: "矩阵乘法的体面积比：为什么 B > 240 能当全书口诀？",
      badge: "③ 几何直觉 → 临界批公式",
      md: String.raw`Deep Learning 之所以能把芯片压榨到极限，全仰仗**矩阵乘法（matmul）**这个天选算子。看一个最常见的线性层投影 $X[B, D] \cdot Y[D, F] \to Z[B, F]$（全 bf16，每元素 2 字节）：

- **总计算量（长方体体积）**：输出 $B \times F$ 个元素，每个元素做 $D$ 次乘和 $D-1$ 次加，共约 **$2BDF$ FLOPs**；
- **总搬运量（三个面的表面积之和）**：读 $X$（$2BD$）+ 读权重 $Y$（$2DF$）+ 写 $Z$（$2BF$）。

两者一除，分子分母的 $2$ 消掉，得到一个美得惊人的**倒数和（调和平均）结构**：

$$\text{AI}(\text{matmul}) = \frac{2BDF}{2BD + 2DF + 2BF} = \frac{BDF}{BD + DF + BF} = \frac{1}{\frac{1}{F} + \frac{1}{B} + \frac{1}{D}}$$

盯着最后一个分式看一眼就秒懂了！**矩阵乘的算术强度，近似等于 $B, D, F$ 三条边里最短的那一条！**

在 LLM 里，模型宽度 $D$ 和前馈维 $F$ 动辄 $4096 \sim 28672$，而单副本 token 批大小 $B$ 往往小于 $1024$（$B \ll D, F$）。此时权重面 $DF$ 独霸分母，公式瞬间塌缩成：

$$\text{AI}(\text{matmul}) \approx \frac{BDF}{DF} = B \quad \Longrightarrow \quad \text{算力受限条件：} B > \frac{C_\text{peak}}{\text{BW}_\text{HBM}} \approx \mathbf{240\text{（TPU v5e）}} \text{ 或 } \mathbf{295\text{（H100）}}$$

这里务必盯紧两个工程细节：
1. **$B$ 是单副本的 token 数，不是序列（sequence）数！** 原文脚注举了个绝佳例子：512 条序列 × 每条 4096 tokens 跑在 2048 张卡上，全局是 2M tokens，单卡局部批是 <code>1024 tokens</code>（远高于 240，吃满算力）；反之线上 Decode 每步每条序列只吐 1 个 token，你得凑够 240~295 条并发请求才能吃满单卡！
2. **分块（Tiling）会轻微折损 AI**：真实大矩阵塞不进片上 VMEM/SMEM，必须切成小块 $(b_m, b_k, b_n)$ 反复加载，原文脚注推导了切块后的真实强度约 $\frac{b_m b_n}{b_m + b_n}$——所以 tile 切太小同样会掉进带宽坑。`,
      viz: {
        type: "svg",
        title: "矩阵乘法的体面积比直觉：体积 2BDF vs 表面积 2(BD+DF+BF)",
        sub: "当 B 远小于 D、F 时，激活 X 和输出 Z 只是两张薄纸，搬运账单几乎全被庞大的权重面 Y[D,F] 吃掉——每多凑 1 个 token，就多白嫖一次权重。",
        caption: "几何推论：把同一块权重 Y[D,F] 从 HBM 搬进片上后，连续服务 B 个 token，相当于把权重搬运成本摊薄了 B 倍。",
        svg: `<svg viewBox="0 0 640 225" role="img" aria-label="矩阵乘法 X[B,D] 乘以 Y[D,F] 得到 Z[B,F] 的体积与表面积几何直觉">
  <!-- X matrix (thin horizontal slab) -->
  <rect x="26" y="42" width="128" height="28" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="90" y="60" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">X [B, D]</text>
  <text x="90" y="34" text-anchor="middle" font-size="11" fill="var(--fig-muted)">D（如 8192）</text>
  <text x="18" y="60" text-anchor="end" font-size="11" fill="var(--fig-a)">B</text>
  <text x="90" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">读 2BD 字节（薄）</text>

  <text x="172" y="61" text-anchor="middle" font-size="16" font-weight="600" fill="var(--fig-ink)">×</text>

  <!-- Y weight matrix (huge square) -->
  <rect x="190" y="42" width="144" height="128" rx="5" fill="var(--gate-soft)" stroke="var(--fig-b)" stroke-width="2"/>
  <text x="262" y="100" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-b)">权重 Y [D, F]</text>
  <text x="262" y="120" text-anchor="middle" font-size="11" fill="var(--fig-ink)">读 2DF 字节（绝对大头！）</text>
  <text x="262" y="34" text-anchor="middle" font-size="11" fill="var(--fig-muted)">F（如 16384）</text>
  <text x="184" y="110" text-anchor="end" font-size="11" fill="var(--fig-muted)">D</text>

  <text x="352" y="110" text-anchor="middle" font-size="16" font-weight="600" fill="var(--fig-ink)">=</text>

  <!-- Z output matrix (thin slab) -->
  <rect x="370" y="42" width="144" height="28" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
  <text x="442" y="60" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Z [B, F]</text>
  <text x="442" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">写 2BF 字节（薄）</text>

  <!-- Summary callout card on bottom right -->
  <rect x="366" y="106" width="252" height="98" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="380" y="128" font-size="12" font-weight="600" fill="var(--fig-ink)">体面积比 = 算术强度</text>
  <text x="380" y="150" font-size="11" fill="var(--fig-ink)">总运算量 = 2 · B · D · F（3D 体积）</text>
  <text x="380" y="170" font-size="11" fill="var(--fig-b)">总搬运量 ≈ 2 · D · F（权重面积主导）</text>
  <text x="380" y="192" font-size="12" font-weight="600" fill="var(--fig-good)">⇒ AI ≈ B（每加 1 token，复用 +1×）</text>
</svg>`
      },
      readTip: "左侧这节只有短短几段，但脚注里藏着 3 个面试必考点：为什么输出虽然在 fp32 累加但通常降精度回写 bf16、为什么模型并行不改单副本临界批、以及 VMEM/SMEM 分块后的强度公式。",
      pitfall: "「B > 240 吃满算力」前提是 B 远小于 D 和 F！如果模型很窄（比如 Q3 里的 D = F = 1024）或者在做 MoE 里很小的专家矩阵，激活读写 2BD + 2BF 不再能忽略，真实临界批会几乎翻倍。"
    },
    {
      anchor: "Network communication rooflines",
      title: "换一根水管看屋顶线：跨卡矩阵乘里 B 竟然消掉了！",
      badge: "④ 反转直觉 · 跨芯片通信屋顶线",
      md: String.raw`前面全是在看**单卡内部的 HBM 水管**；现在把镜头拉远到多卡并行，Roofline 尺子完全不用换，只需把分母换成**芯片间网络带宽（ICI / NVLink / IB）**——但结果会出现一个惊人的反转！

拿原文的双卡例子推一遍：把 $X[B, D]$ 和 $Y[D, F]$ 沿 $D$ 维对半劈开给 2 颗 TPU（每颗峰值 $1.97\times 10^{14}$ FLOPs/s，双向互联单向带宽 $4.5\times 10^{10}$ B/s）：
1. 每颗卡各自算一半：$Z_0 = X[:, :D/2] \cdot Y[:D/2, :]$，耗时减半：
   $$T_\text{math} = \frac{2BDF}{2 \cdot C} = \frac{BDF}{1.97\times 10^{14}}$$
2. 算完必须把各自的**部分和矩阵 $Z_0, Z_1$**（大小 $2BF$ 字节）传给对方相加，跨卡耗时：
   $$T_\text{comms} = \frac{2BF}{W_\text{net}} = \frac{2BF}{4.5\times 10^{10}}$$

令 $T_\text{math} > T_\text{comms}$，奇迹发生了——**$B$ 和 $F$ 在分子分母里同时消掉！**

$$\frac{BDF}{2BF} = \frac{D}{2} > \frac{1.97\times 10^{14}}{4.5\times 10^{10}} = 4377 \quad \Longrightarrow \quad \mathbf{D > 8755}$$

**为什么单卡 HBM 看 $B$，双卡跨芯片却看 $D$？** 想通这个几何原因，你就打通了分布式并行的任督二脉：
- 放大 $B$ 时，计算量 $BDF$ 变大，但要跨网卡发出去的激活部分和 $Z[B, F]$ 也**同比例变大**，两者抵消；
- 只有拉长收缩维 $D$（被累加消掉的维度），计算量才涨而跨卡发送的 $2BF$ 不变！这正是后面 Ch 5 与 Ch 12 里「张量并行（TP）上限只取决于模型宽度 $F$、与 batch 无关」的源头。`,
      viz: {
        type: "sliders",
        title: "双水管 Roofline 实时试算器：单卡 HBM（精确字节）vs 双卡 ICI 通信",
        sub: "同时检验课后题 Q1/Q2/Q3 的精确 HBM 瓶颈与双卡跨芯片通信瓶颈：试着先调 B、再调 D，观察两根水管的敏感变量完全不同！",
        caption: "参数基准沿用原文 TPU v5e（bf16 197 TFLOPs/s、int8 394 TOPs/s、HBM 820 GB/s、ICI 单向 45 GB/s）。",
        controls: [
          {
            id: "mode",
            label: "精度模式（对应 Q1/Q2）",
            value: "bf16",
            options: [
              { value: "bf16", label: "W16A16（全 bf16，197 TF）" },
              { value: "w8a16", label: "W8A16（int8 权重 + bf16 算力，197 TF）" },
              { value: "int8", label: "W8A8（全 int8，394 TOPs）" }
            ]
          },
          { id: "B", label: "Token 批大小 B", min: 16, max: 1024, step: 16, value: 128, unit: "tokens" },
          { id: "D", label: "收缩维 D", min: 1024, max: 16384, step: 1024, value: 4096 },
          { id: "F", label: "输出维 F", min: 1024, max: 16384, step: 1024, value: 4096 }
        ],
        compute: function (v) {
          var B = v.B, D = v.D, F = v.F;
          var wBytes = v.mode === "bf16" ? 2 : 1;
          var aBytes = v.mode === "int8" ? 1 : 2;
          var flopsRate = v.mode === "int8" ? 3.94e14 : 1.97e14;
          var hbmBW = 8.2e11;
          var iciBW = 4.5e10;

          var totalOps = 2 * B * D * F;
          var hbmBytes = aBytes * B * D + wBytes * D * F + aBytes * B * F;
          var tMath1 = totalOps / flopsRate;
          var tHbm1 = hbmBytes / hbmBW;
          var aiHbm = totalOps / hbmBytes;
          var ridgeHbm = flopsRate / hbmBW;
          var utilHbm = Math.min(1, tMath1 / Math.max(tMath1, tHbm1));

          // 2-chip D-sharded matmul: (2*B*D*F / 2) / flopsRate > (aBytes*B*F) / iciBW => D > aBytes * flopsRate / iciBW
          var tMath2 = tMath1 / 2;
          var iciBytes = aBytes * B * F;
          var tIci2 = iciBytes / iciBW;
          var dCrit = aBytes * flopsRate / iciBW;
          var iciComputeBound = tMath2 >= tIci2;

          var maxT = Math.max(tMath1, tHbm1, tMath2, tIci2, 1e-9);
          var fmtUs = function (t) { return t >= 1e-3 ? (t * 1e3).toFixed(2) + " ms" : (t * 1e6).toFixed(1) + " µs"; };

          return {
            metrics: [
              { label: "单卡精确 AI（HBM）", value: aiHbm.toFixed(1) + " / " + ridgeHbm.toFixed(0), tone: aiHbm >= ridgeHbm ? "good" : "bad" },
              { label: "单卡算力利用率", value: (utilHbm * 100).toFixed(1) + "%", tone: utilHbm >= 0.99 ? "good" : utilHbm >= 0.5 ? "warn" : "bad" },
              { label: "双卡 ICI 临界 D", value: "D > " + Math.round(dCrit), tone: D > dCrit ? "good" : "bad" },
              { label: "双卡 ICI 状态", value: iciComputeBound ? "算力受限 ✓" : "跨卡通信受限 ✕", tone: iciComputeBound ? "good" : "bad" }
            ],
            bars: [
              { label: "单卡计算 T_math", pct: (tMath1 / maxT) * 100, text: fmtUs(tMath1), tone: "accent" },
              { label: "单卡 HBM 搬数", pct: (tHbm1 / maxT) * 100, text: fmtUs(tHbm1), tone: tHbm1 > tMath1 ? "bad" : "good" },
              { label: "双卡计算 T_math/2", pct: (tMath2 / maxT) * 100, text: fmtUs(tMath2), tone: "c" },
              { label: "双卡 ICI 发部分和", pct: (tIci2 / maxT) * 100, text: fmtUs(tIci2), tone: tIci2 > tMath2 ? "bad" : "good" }
            ],
            verdict: "**诊断结论：** 单卡 HBM 受 **B 与精确形状**控制（当前" +
              (aiHbm >= ridgeHbm ? "已越过拐点，算力吃满" : "仍在带宽受限区，需放大 B 或用 W8A16") +
              "）；而双卡沿 $D$ 切分时，$B$ 与 $F$ 彻底消去，必须满足 **$D > " + Math.round(dCrit) +
              "$** 才能把 ICI 通信藏进计算里（当前 $D = " + D + "$" +
              (D > dCrit ? "，跨卡已可隐藏通信" : "，跨卡仍会被 ICI 拖慢") + "）。"
          };
        }
      },
      readTip: "左侧这节末尾留了一句思考题：「Try to think why that is（想想为什么阈值依赖 D 而不依赖 B）」。现在你已经可以把答案用体面积比一句话讲透了。",
      pitfall: "上面双卡公式里把部分和相加的 BF 次加法忽略了——这在工程上是完全安全的，因为逐元素加法的 FLOPs 只有矩阵乘的 1/(2D)，连千分之一都不到。"
    },
    {
      anchor: "A Few Problems to Work",
      title: "5 道课后题藏着 5 条工业界必踩坑（步进拆解）",
      badge: "⑤ 实战破案 · 从习题提炼工程铁律",
      md: String.raw`不要把文末这 5 道题当普通练习——作者把**量化误区、窄矩阵效应、Decode Attention 本质、以及 NVIDIA 规格表水分**全部埋在了这 5 道题里！直接用下方步进器逐题拆解，把 5 条结论刻进肌肉记忆。`,
      viz: {
        type: "stepper",
        title: "课后题 Q1–Q5 逐题破案（点击切换每一题的核心反转）",
        sub: "每道题只改了一个前提，就把屋顶线结论翻了个底朝天。",
        caption: "对照左侧原文的折叠答案框，验证你是否能不看答案手推一遍。",
        steps: [
          {
            label: "Q1 · 全 int8（W8A8）",
            metrics: [
              { label: "搬运字节", value: "减半（1B）", tone: "good" },
              { label: "峰值算力", value: "翻倍（394 TOPs）", tone: "accent" },
              { label: "临界批 B_crit", value: "仍为 240！", tone: "warn" }
            ],
            bars: [
              { label: "bf16 耗时基准", pct: 100, text: "1.0×", tone: "accent" },
              { label: "W8A8 绝对耗时", pct: 50, text: "0.5×（快一倍）", tone: "good" }
            ],
            note: String.raw`**反转 1：W8A8 并不降低临界批！** 权重与激活都变成 1 字节，算术强度涨成 $2B$；但硬件 int8 算力也同步翻倍到 $394\text{ TOPs/s}$，硬件拐点飙到 $480$。于是 $2B > 480 \iff B > \mathbf{240}$，临界批纹丝不动！不过别误会：**无论在带宽区还是算力区，绝对耗时确实实打实快了一倍。**`
          },
          {
            label: "Q2 · 仅权重量化（W8A16）",
            metrics: [
              { label: "权重搬运", value: "减半（DF 字节）", tone: "good" },
              { label: "算力上限", value: "不变（197 TF）", tone: "accent" },
              { label: "临界批 B_crit", value: "腰斩至 120！", tone: "good" }
            ],
            bars: [
              { label: "bf16 临界批", pct: 100, text: "240 tokens", tone: "warn" },
              { label: "W8A16 临界批", pct: 50, text: "120 tokens", tone: "good" }
            ],
            note: String.raw`**反转 2：为什么小 batch 推理最爱 W8A16 / W4A16？** 把权重压到 int8（只读 $DF$ 字节），算力仍在 bf16（$197\text{ TF}$）上跑，硬件拐点不动仍为 240，而算法强度翻倍成 $2B$，于是 $2B > 240 \iff B > \mathbf{120}$！在低并发推理场景下，**仅权重量化（如 AWQ/GPTQ）不用难做的激活量化就能把吞吐翻倍（4-bit 甚至翻 4 倍）。**`
          },
          {
            label: "Q3 · 窄矩阵精确字节",
            metrics: [
              { label: "D=F=4096 临界批", value: "≈ 137", tone: "good" },
              { label: "D=F=1024 临界批", value: "≈ 226（近翻倍！）", tone: "bad" },
              { label: "罪魁祸首", value: "2BD + 2BF 不可忽略", tone: "warn" }
            ],
            bars: [
              { label: "D=F=4096（权重占比高）", pct: 58, text: "B ≈ 137 达峰", tone: "good" },
              { label: "D=F=1024（激活占比暴涨）", pct: 96, text: "B ≈ 226 才达峰", tone: "bad" }
            ],
            note: String.raw`**反转 3：公式里的「假设 $B \ll D, F$」什么时候破产？** 在 W8A16 下，精确搬运是 $2BD + DF + 2BF$。当 $D=F=1024$、$B=120$ 时，权重只有 $1\text{ MB}$，而 bf16 激活读写之和已达 $0.49\text{ MB}$，几乎占掉一半带宽！所以窄模型（如小 MoE 专家、小头投影）需要高得多的 batch 才能触顶。`
          },
          {
            label: "Q4 · 独立权重批量乘（Attention 剧透）",
            metrics: [
              { label: "总计算量", value: "2BDF", tone: "accent" },
              { label: "总搬运量", value: "BD + BDF + BF", tone: "bad" },
              { label: "算术强度 AI", value: "恒定 ≈ 2 ！", tone: "bad" }
            ],
            bars: [
              { label: "共享权重 matmul (B=256)", pct: 100, text: "AI ≈ 512", tone: "good" },
              { label: "每样本独立权重 (B=256)", pct: 2, text: "AI ≈ 2（锁死红区）", tone: "bad" }
            ],
            note: String.raw`**反转 4：全书推理篇的最大伏笔！** 当 $B$ 个样本各自乘一个**不同**的权重矩阵 <code>int8[B, D] · int8[B, D, F]</code> 时，权重没法跨样本复用，搬运量暴涨到 $BDF$，于是 $\text{AI} = \frac{2BDF}{BD+BDF+BF} \approx \mathbf{2}$——**无论 batch 开多大，永远死在带宽墙！** 这正是 LLM Decode 阶段 Attention 计算的真实写照：每个用户的 KV Cache 都不一样，根本没法靠加大并发 batch 摊薄访存（这也是 MQA / GQA 存在的物理意义）。`
          },
          {
            label: "Q5 · H100 规格表的稀疏陷阱",
            metrics: [
              { label: "宣传页标称 bf16", value: "1,979 TFLOPs*", tone: "bad" },
              { label: "真实稠密 bf16", value: "989 TFLOPs", tone: "accent" },
              { label: "H100 临界批", value: "989 / 3.35 = 295", tone: "good" }
            ],
            bars: [
              { label: "TPU v5e bf16 临界批", pct: 81, text: "240 tokens", tone: "c" },
              { label: "H100 SXM bf16 临界批", pct: 100, text: "295 tokens", tone: "accent" }
            ],
            note: String.raw`**反转 5：看 NVIDIA 规格表一定要找星号！** H100 官方表写着 <code>1,979 TFLOPS</code>，但角落小字注明「with 2:4 structured sparsity（需开启 2:4 结构化稀疏）」。日常稠密矩阵必须直接**砍半**得 <code>989 TFLOPs/s</code>，除以 <code>3.35 TB/s</code> HBM 带宽，得出 H100 真实的 bf16 临界批是 **$B_\text{crit} = \mathbf{295}$**，与 TPU v5e 的 240 处于同一量级。`
          }
        ]
      },
      readTip: "强烈建议自己把左侧 Q3 的 15 行 Python 代码看一眼：它示范了怎样用 5 行 numpy 写出精确（不靠近似）的屋顶线函数，你以后给自家模型做算子评估直接套这个模板就行。",
      pitfall: "很多工程团队评估 GPU 利用率时直接拿 NVIDIA 宣传册的稀疏峰值当分母，算出来 MFU 只有 20% 吓坏老板——记住稠密模型分母永远是去稀疏后的真实算力（H100 bf16 为 989 TFLOPs，不是 1979）。"
    }
  ],
  checks: [
    {
      q: "为什么 W8A8（权重和激活都量化到 int8）不会降低临界批 B_crit，而 W8A16（只量化权重到 int8）却把临界批直接砍半？",
      a: String.raw`临界批由「算法 AI = 硬件拐点」决定。W8A8 让算法搬运减半（AI 翻倍为 $2B$），但同时启用了 2× 速度的 int8 Tensor Core/MXU（硬件拐点也翻倍），两边同乘 2 抵消，临界批仍是 240；而 W8A16 只减半权重字节（AI 翻倍为 $2B$）、算力仍用 bf16（硬件拐点不变），所以 $B_\text{crit}$ 减半至 120。`
    },
    {
      q: "双卡沿收缩维 D 切分做矩阵乘时，为什么加大批大小 B 救不了跨卡通信瓶颈，而加大隐藏维 D 却可以？",
      a: String.raw`每张卡计算量是 $\frac{1}{2}\cdot 2BDF = BDF$，但算完要跨网络发送部分和矩阵 $Z[B, F]$ 共 $2BF$ 字节。算术强度 $\frac{BDF}{2BF} = \frac{D}{2}$ 与 $B$、$F$ 无关：增大 $B$ 会让计算量和跨卡发送量同步翻倍，只有拉大被累加消去的收缩维 $D$，才能在通信量不变的前提下增加计算量。`
    },
    {
      q: "课后题 Q4（每个 batch 元素乘各自独立的矩阵）为什么是理解 LLM Decode 阶段 Attention 瓶颈的钥匙？",
      a: String.raw`在线上批量推理的 Decode 阶段，虽然 MLP 权重被所有并发请求共享（AI 随 $B$ 线性增长），但**每个请求拥有各自独立的 KV Cache**。计算 $q_i \cdot K_i^T$ 等价于 Q4 的无共享批量乘，算术强度被锁死在常数（约 1~2），加大并发请求数 $B$ 根本无法提升 Attention 的算术强度——只能靠 GQA/MQA/MLA 在单请求内复用 KV 来救。`
    }
  ]
});
