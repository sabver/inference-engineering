/* 伴读解说：How to Scale Your Model — Index / 全书导览
   体裁：Diátaxis Reference | 主心智模型：Whole Game（先打整场球）+ Diátaxis 选读路由 */
window.IEGuide.register("books/web-books/scaling-book/index.md", {
  title: "全书导览：从单卡算子到万卡集群的扩张科学",
  enTitle: "How to Scale Your Model",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 8,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "Diátaxis · 选读路由",
  modelWhy: "这篇开篇导论自己不推公式，而是用 12 章拼出「芯片 → 互联 → 算子 → 并行 → 剖析」整场球。先看全景依赖图，再按你的工程目标挑最短阅读路径，能省掉大量盲目通读的成本。",
  tldr: String.raw`大模型性能优化不是「炼丹玄学」，而是三把物理标尺的博弈：**算力（FLOPs/s）、带宽（Bytes/s）与显存容量（Bytes）**。本书的核心目标是**强扩展（Strong Scaling）**——芯片数翻倍时吞吐近乎线性翻倍；一旦通信时间盖过计算时间，再好的模型架构也会在万卡规模上失效。`,
  crux: String.raw`整场球诊断入口：原文抛出了一句极狠的工程铁律——**「如果在基准测试上赢了 20%，却让屋顶线效率掉了 20%，这个改进毫无意义。」** 遇到训不动、推理慢、加卡不提速时，你该翻到全书哪一章掏手术刀？先用下方分诊台锁定你的阅读路线。`,
  related: [
    { href: "ch/00-what-is-inference-engineering.html", label: "第 00 章 · 推理工程全景" },
    { href: "ch/02-roofline.html", label: "第 02 章 · 屋顶线与算术强度" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 分布式并行策略" },
    { href: "ch/C-sources.html", label: "附录 C · 原著与文献地图" }
  ],
  glossary: [
    { en: "Strong Scaling", zh: "强扩展", hint: "固定模型与任务，芯片数增加 N 倍时吞吐同步接近 N 倍、耗时降为 1/N" },
    { en: "Roofline Efficiency", zh: "屋顶线效率", hint: "实际跑出的算力占硬件理论天花板的比例；决定架构能否真正落地" },
    { en: "FLOPs vs. FLOPs/s", zh: "运算总量 vs 算力速率", hint: "本书严格区分：FLOPs 是总工作量，带 /s 才是每秒算力速率" },
    { en: "Compute / Comms-bound", zh: "算力受限 / 通信受限", hint: "算得慢还是搬数据慢？后者会让昂贵的算力单元大面积空转" },
    { en: "AllGather / AllReduce", zh: "全收集 / 全归约", hint: "多卡切分矩阵相乘时，把分片拼回或把部分和相加的核心通信原语" },
    { en: "Co-design", zh: "软硬件协同设计", hint: "提前 2~3 年押注未来算法形态来造芯片，并用硬件特性反推模型结构" }
  ],
  heroViz: {
    type: "decision",
    title: "选读分诊台：按你的工程目标挑最短路线",
    sub: "作者在导论末尾特别强调「不必按顺序从头读到尾」。点击你当前最紧迫的目标，拿到定制路线与避坑清单。",
    caption: "提示：无论选哪条路线，Ch 1（屋顶线）都是全书的共同语言，花 15 分钟拿下它收益最高。",
    choices: [
      {
        label: "只做推理部署（Serving）",
        metrics: [
          { label: "核心必读", value: "5 章", tone: "good" },
          { label: "可跳读", value: "Ch 5/6/10", tone: "accent" },
          { label: "核心指标", value: "TTFT · TPOT · 成本", tone: "warn" }
        ],
        summary: String.raw`**最短路径：<code>Ch 1 屋顶线 → Ch 4 Transformer 数学 → Ch 7 推理原理 → Ch 8 LLaMA-3 推理实战 → Ch 12 GPU</code>**。推理与训练最大的分水岭是**延迟约束**与 **KV Cache 显存墙**，且 decode 阶段几乎天然掉进访存带宽受限区。`,
        recommend: String.raw`- 先吃透 Ch 1 的临界批 $B > 240$（GPU 约 295）与 W8A16 权重量化收益
- 在 Ch 4 把单层参数量、FLOPs 与 KV Cache 字节数公式算顺手
- 重点精读 Ch 7 的 **Prefill/Decode 分离部署**与延迟-吞吐帕累托边界
- 用 Ch 12 把 TPU 带宽数字映射回你手头的 H100 / B200 / GB200`,
        avoid: String.raw`- 别一上来死磕 Ch 5 的 ZeRO/FSDP 反向传播与重计算，推理没有反向梯度与优化器状态
- 别把 Ch 10 的 JAX <code>shard_map</code> 当作唯一入口，线上 GPU 推理引擎（vLLM/SGLang）遵循的是同一套物理律而非同一套 API`
      },
      {
        label: "做大模型训练并行（Training）",
        metrics: [
          { label: "核心必读", value: "7 章", tone: "good" },
          { label: "核心原语", value: "DP/FSDP · TP · PP · EP", tone: "accent" },
          { label: "终极检验", value: "Ch 6 LLaMA-3 账本", tone: "warn" }
        ],
        summary: String.raw`**最短路径：<code>Ch 1 屋顶线 → Ch 2 TPU（或 Ch 12 GPU）→ Ch 3 分片矩阵乘 → Ch 4 Transformer 数学 → Ch 5 训练并行 → Ch 6 LLaMA-3 训练实战</code>**。训练的核心难题是在万卡规模上既塞得下优化器显存，又让每卡批大小撑过通信屋顶线。`,
        recommend: String.raw`- 千万别跳过 Ch 3 的矩阵分片记号（如 $A[I_X, J]$ 与局部归约 $\{U_X\}$），Ch 5/6 全靠它推导通信量
- 读完 Ch 5 立即拿 Ch 6 的 LLaMA-3 算例自测：给芯片数和全局 batch，能否反推出最优 DP×TP×PP 组合
- 如果用 NVIDIA 集群，把 Ch 12 的《Rooflines for LLM Scaling on GPUs》和 Ch 5 对照着读`,
        avoid: String.raw`- 别背「某模型用 8 路 TP」这种死结论；一旦换成 B200 或 GB200 NVL72、或换了隐藏维 $F$，临界点会彻底漂移
- 别忽略激活重计算（Rematerialization）与 ZeRO 通信的权衡：省下显存往往要用额外 FLOPs 或 AllGather 买单`
      },
      {
        label: "补 GPU / TPU 硬件底子",
        metrics: [
          { label: "核心必读", value: "4 章", tone: "good" },
          { label: "核心对比", value: "Torus vs Fat-Tree", tone: "c" },
          { label: "收获", value: "看穿硬件规格表", tone: "accent" }
        ],
        summary: String.raw`**最短路径：<code>Ch 1 屋顶线 → Ch 2 TPU 芯片与环网 → Ch 12 GPU 芯片与胖树网络 → Ch 3 集合通信代价</code>**。把芯片内部存储层级与跨卡网络带宽拆穿后，你再看任何新一代 AI 芯片发布会都能 30 秒算出它的真实瓶颈。`,
        recommend: String.raw`- 拿 Ch 1 课后题 Q5 练手：识别厂商标称 FLOPs 里的「2:4 稀疏翻倍」水分
- 对照 Ch 2 的 <code>MXU / VPU / VMEM / ICI Torus</code> 与 Ch 12 的 <code>Tensor Core / Warp / SMEM+L2 / NVSwitch+IB</code> 建一一映射表
- 亲手算一遍两章里的带宽金字塔：片上 SRAM → HBM → 节点内互联 → 跨节点网络 → PCIe/DCN`,
        avoid: String.raw`- 别只看单卡峰值 TFLOPs 不看 HBM 带宽和互联拓扑——单卡算力翻倍而跨节点 IB 不涨（如 8 卡 B200），反而会让跨机并行的临界批变苛刻
- 别把 TPU 的 TensorCore 和 GPU 的 Tensor Core 混为一谈，前者是整颗计算大核，后者只是 SM 四分之一象限里的矩阵单元`
      },
      {
        label: "排查实测性能 / 读懂 XProf",
        metrics: [
          { label: "核心必读", value: "4 章", tone: "good" },
          { label: "关键武器", value: "Trace + Roofline 对比", tone: "accent" },
          { label: "核心动作", value: "算理论下界找气泡", tone: "warn" }
        ],
        summary: String.raw`**最短路径：<code>Ch 1 屋顶线 → Ch 9 TPU 剖析与 XProf → Ch 10 JAX 并行编程 → 带着 Trace 瓶颈回查 Ch 5 / Ch 7</code>**。真实系统的性能往往只有理论值的 40%~60%，不先算理论下界，盯着火焰图根本不知道哪段「本来就该这么慢」。`,
        recommend: String.raw`- 养成「先纸笔算 $T_\text{math}$ 与 $T_\text{comms}$，再开 Profiler」的习惯：理论 2ms 实测 20ms 才值得深挖
- 学会在 Ch 9 的时间线上肉眼分辨三类病灶：计算通信未重叠、主机下发气泡（Host-bound）、隐式重排通信（Reshard）
- 用 Ch 10 理解 <code>NamedSharding</code> 与 <code>shard_map</code> 背后的 XLA 编译器行为`,
        avoid: String.raw`- 别在没建立理论屋顶线前就盲改 kernel 或瞎调超参，很多时候瓶颈只是 batch 太小或切分轴没对齐硬件拓扑
- 别以为理论重叠总能 100% 实现——实测中总有小消息延迟、未对齐 padding 与同步屏障，理论值只是尺子`
      }
    ]
  },
  sections: [
    {
      anchor: "Why should you care?",
      title: "为什么算法研究员也逃不开硬件与并行？",
      badge: "整场球第 1 步 · 底层动机",
      md: String.raw`三四年前，多数 ML 研究员只需要调调 PyTorch 模型结构就能发顶会；但今天，**Scaling Laws 把前沿模型死死顶在了硬件物理极限的悬崖边上**。原文脚注点出了一个非常精彩的历史周期——**「系统与软件的滴答（tick-tock）钟摆」**：

- **早期系统驱动**：Alex Krizhevsky 为了让 CNN 跑起来，不得不手写极难维护的底层 CUDA 代码；
- **软件抽象红利期**：随后 Theano、TensorFlow、PyTorch 把硬件细节藏起来，研究员得以专注算法；
- **当下再次撞墙**：大模型规模狂飙，哪怕「小模型」也逼近内存带宽与互联上限，**如果一个新架构无法在万卡上保持高屋顶线效率，基准测试涨 20% 却把硬件效率打掉 20%，等于原地踏步甚至倒退**。

作者顺势给出了全书最核心的定义——**强扩展（Strong Scaling）**：

$$\text{芯片数 } N \uparrow \quad \Longrightarrow \quad \text{单卡计算耗时 } T_\text{math} \downarrow \quad \text{但跨卡通信耗时 } T_\text{comms} \uparrow$$

当你把一个模型劈成多份放到更多卡上时，只要 $T_\text{comms} \le T_\text{math}$（且二者可重叠），加卡就能换来近乎线性的吞吐增长；一旦 $T_\text{comms} > T_\text{math}$，系统瞬间掉进**通信受限区（communication-bound）**，再买再多卡也只是让昂贵的算力单元排队等网卡。

反过来看硬件工程师的逆问题同样刺激：芯片流片周期长达 **2~3 年**，Google 当年押注**脉动阵列（Systolic Array）**造 TPU，本质上是赌定「矩阵乘法（每字节做 $O(N)$ 次运算的罕见高强度算子）」会统治未来十年的 AI；如果神经网络范式突然换成低算术强度算法，专用硬件就会血本无归。读懂这本书，你同时拿到了**算法适配硬件**与**硬件反推算法**两副眼镜。`,
      readTip: "左侧原文这一节不长，但 3 个脚注含金量极高：分别讲了 tick-tock 历史钟摆、单卡内存墙陷阱、以及芯片 2~3 年提前押注的 co-design 博弈，务必点开细读。",
      pitfall: "容易把「强扩展（Strong Scaling）」和「弱扩展（Weak Scaling）」混为一谈：如果加卡的同时把总 batch 等比例放大，单卡工作量没变，那是弱扩展；推理低延迟场景或固定全局 batch 训练要解决的是强扩展，难度高得多。"
    },
    {
      anchor: "High-Level Outline",
      title: "全书 12 章是怎么拼成一台完整机器的？",
      badge: "整场球第 2 步 · 知识依赖全景",
      md: String.raw`从顶层看，这本 12 章的书不是松散的博客合集，而是一张**四层递进的工程知识图谱**：

1. **物理律与机器底座（Ch 1–3 + Ch 12）**：先建立 Roofline 一把尺子（Ch 1），再解剖两套主流硬件——Google 的 TPU 脉动阵列 + 2D/3D Torus 环网（Ch 2）与 NVIDIA 的 GPU SM + NVSwitch/IB 胖树网络（Ch 12），最后把所有分布式并行归约成一个统一动作：**分片矩阵怎么相乘（Ch 3）**。
2. **唯一主角的精确算术账本（Ch 4）**：五年前 ML 还有 CNN、LSTM、MLP 百花齐放，如今几乎一统于 **Transformer**。Ch 4 把每一块权重矩阵的形状、参数量、前后向 FLOPs 和 KV Cache 显存算得清清楚楚，回答「什么时候 Attention 会反超 FFN 成为瓶颈」。
3. **两大核心战场：训练（Ch 5–6）与推理（Ch 7–8）**：带着前 4 章的公式，分别杀进训练和推理两大场景——用 **Data / Tensor / Pipeline / Expert** 四种并行加 **重计算、ZeRO、Offload、梯度累积** 驯服显存与通信，并用开源的 **LLaMA-3** 完整算一遍「要几张卡、跑多久、花多少钱」。
4. **落地调试闭环（Ch 9–10）**：理论再漂亮，线上跑出来总有坑。最后两章带你进 JAX + XLA + TensorBoard/XProf 剖析器，把纸面屋顶线和真实硬件 Trace 对齐。`,
      viz: {
        type: "svg",
        title: "全书 12 章「从单卡算子到万卡集群」依赖地图",
        sub: "自左向右推进：左侧 3 章建立通用物理标尺与分片语言，中间切入 Transformer 算术与双战场，右侧落地实测剖析。",
        caption: "虚线表示选修或平台镜像关系：只用 GPU 的工程师读完 Ch 1 后可直接并读 Ch 12 与 Ch 5/7。",
        svg: `<svg viewBox="0 0 640 278" role="img" aria-label="How to Scale Your Model 全书 12 章知识依赖地图">
  <defs>
    <marker id="idx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-muted)"/>
    </marker>
    <marker id="idx-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1 L9,5 L1,9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>
  <!-- Column headers -->
  <text x="86" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">L1 物理底座</text>
  <text x="234" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">L2 模型算术</text>
  <text x="396" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">L3 并行双战场</text>
  <text x="556" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">L4 落地剖析</text>

  <!-- L1 boxes -->
  <rect x="20" y="38" width="132" height="46" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="86" y="58" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 1 屋顶线</text>
  <text x="86" y="75" text-anchor="middle" font-size="11" fill="var(--fig-muted)">FLOPs · BW · AI</text>

  <rect x="20" y="98" width="132" height="46" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="86" y="118" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 2 TPU 架构</text>
  <text x="86" y="135" text-anchor="middle" font-size="11" fill="var(--fig-muted)">MXU · VMEM · Torus</text>

  <rect x="20" y="158" width="132" height="46" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="86" y="178" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 3 分片矩阵</text>
  <text x="86" y="195" text-anchor="middle" font-size="11" fill="var(--fig-muted)">AG · RS · AR 原语</text>

  <rect x="20" y="218" width="132" height="44" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="4 3"/>
  <text x="86" y="237" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 12 GPU 专题</text>
  <text x="86" y="253" text-anchor="middle" font-size="11" fill="var(--fig-muted)">SM · NVL · Fat-Tree</text>

  <!-- L2 box -->
  <rect x="176" y="98" width="116" height="80" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="234" y="124" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 4</text>
  <text x="234" y="142" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Transformer</text>
  <text x="234" y="160" text-anchor="middle" font-size="11" fill="var(--fig-muted)">参数 · FLOPs · KV</text>

  <!-- L3 Training track -->
  <rect x="322" y="42" width="148" height="84" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="396" y="64" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">训练主线</text>
  <text x="396" y="84" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Ch 5 训练并行原理</text>
  <text x="396" y="102" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Ch 6 LLaMA-3 训练实战</text>
  <text x="396" y="118" text-anchor="middle" font-size="11" fill="var(--fig-good)">FSDP · TP · PP · EP</text>

  <!-- L3 Inference track -->
  <rect x="322" y="148" width="148" height="84" rx="8" fill="var(--accent-soft)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="396" y="170" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">推理主线</text>
  <text x="396" y="190" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Ch 7 推理系统原理</text>
  <text x="396" y="208" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Ch 8 LLaMA-3 推理实战</text>
  <text x="396" y="224" text-anchor="middle" font-size="11" fill="var(--fig-c)">延迟 · KV · 分离部署</text>

  <!-- L4 Practice boxes -->
  <rect x="498" y="68" width="122" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="559" y="92" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 9 剖析调优</text>
  <text x="559" y="111" text-anchor="middle" font-size="11" fill="var(--fig-muted)">XLA · XProf 找气泡</text>

  <rect x="498" y="144" width="122" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
  <text x="559" y="168" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">Ch 10 JAX 实战</text>
  <text x="559" y="187" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Sharding · shard_map</text>

  <rect x="498" y="218" width="122" height="44" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2" stroke-dasharray="3 3"/>
  <text x="559" y="244" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Ch 11 总结与书单</text>

  <!-- Arrows -->
  <path d="M152,61 L164,61 L164,122 L174,122" fill="none" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#idx-arr-a)"/>
  <path d="M152,121 L174,132" fill="none" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#idx-arr)"/>
  <path d="M152,181 L164,181 L164,154 L174,154" fill="none" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#idx-arr)"/>
  <path d="M152,240 L298,240 L298,215 L320,215" fill="none" stroke="var(--fig-warn)" stroke-width="1.3" stroke-dasharray="4 3" marker-end="url(#idx-arr)"/>
  <path d="M292,126 L320,90" fill="none" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#idx-arr-a)"/>
  <path d="M292,152 L320,186" fill="none" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#idx-arr-a)"/>
  <path d="M470,84 L496,94" fill="none" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#idx-arr)"/>
  <path d="M470,190 L496,174" fill="none" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#idx-arr)"/>
</svg>`
      },
      readTip: "对照左侧两张配图看懂全书的两条轴：上面那张逐元素乘动画代表「芯片内数据流与带宽」，下面那张 Transformer 紫框图代表「参数矩阵与算术账本」——全书后半程都是在把紫框矩阵切开塞进上面的数据流里。",
      pitfall: "作者提到「FLOPs 指总操作数，FLOPs/s 才是速率」，但在业界很多博客和显卡评测里会把 FLOPS（全大写）当成每秒速率。读全书公式时务必盯紧分母有没有 /s，否则量纲会瞬间错位。"
    },
    {
      anchor: "Links to Sections",
      title: "12 章速查表：哪些是前置记号、哪些是硬菜？",
      badge: "整场球第 3 步 · 章节导航表",
      md: String.raw`为了防止你在厚重的目录里迷路，把全书 4 个部分按**工程定位**重新标一遍：

| 部分 | 章节 | 一句话定位 | 跳读策略 |
| :--- | :--- | :--- | :--- |
| **Part 1 预备** | Ch 1 屋顶线 | 全书通用尺子：算力/带宽/显存上下界 | **必读**，不可跳过 |
| **Part 1 预备** | Ch 2 TPU 架构 | 脉动阵列、VMEM、2D/3D Torus 与光路开关 | GPU 读者可略读后转 Ch 12，但建议看懂带宽金字塔 |
| **Part 1 预备** | Ch 3 分片矩阵 | 多卡矩阵乘记号与集合通信（AG/RS/AR/A2A） | **强烈建议精读**，后文记号全出自这里 |
| **Part 2 核心** | Ch 4 Transformer 数学 | 参数、前后向 FLOPs、KV Cache 与 Attention 占比 | 推理/训练双线共同起点 |
| **Part 2 核心** | Ch 5 & 6 训练并行 + LLaMA-3 | FSDP / TP / PP / EP 屋顶线与真实训练估算 | 偏推理者可先跳过，做训练者核心精读 |
| **Part 2 核心** | Ch 7 & 8 推理原理 + LLaMA-3 | 延迟-吞吐权衡、KV Cache 与 Prefill/Decode 分离 | **推理工程师主战场** |
| **Part 3 实践** | Ch 9 剖析 & Ch 10 JAX | XLA 编译栈、XProf 查瓶颈与 JAX 分片 API | 写代码或查线上性能时按需查阅 |
| **Part 4 扩展** | Ch 11 总结 & Ch 12 GPU | 总结书单 + NVIDIA H100/B200/GB200 全栈深潜 | **GPU 读者必读 Ch 12**（它几乎是 Ch 2+Ch 5 的 GPU 完整版） |

注意作者自己在文末留的小提示：**Part 1 虽然叫 Preliminaries（预备知识），但它定义了后文全部的符号记法**；即使你已有分布式经验，也最好快速扫一遍 Ch 1 的算术强度口径和 Ch 3 的矩阵下标分片记号，以免后面卡壳。`,
      readTip: "左侧目录里的每一条章节链接都可以直接点击跳转到本阅读器对应的原文章节，并自动挂载相应的中文伴读解说。",
      pitfall: "很多读者看到书副标题是 A Systems View of LLMs on TPUs 就误以为 GPU 工程师不用看。其实前 8 章 90% 的屋顶线推导对 TPU/GPU 完全通用，而新增的 Ch 12（94KB 重磅长文）专门把整套方法论原封不动落到了 H100/B200/GB200 上。"
    }
  ],
  checks: [
    {
      q: "作者为什么说「基准测试涨 20% 却让屋顶线效率掉 20% 是毫无意义的」？",
      a: String.raw`因为模型迭代最终受限于**固定算力预算（FLOPs / 美元 / 墙钟时间）**。若新架构为了 20% 的精度/样本效率提升，引入了低算术强度操作或破坏了并行通信比，使硬件利用率下降 20%，那同样时间或成本下你本来可以直接拿原架构多训 20% 步数或换更大模型来抵消甚至反超。`
    },
    {
      q: "如果你只负责线上 vLLM / SGLang 推理集群，打算用最短时间读完本书，你会挑哪几章、跳过哪几章？",
      a: String.raw`优先走 **Ch 1（屋顶线）→ Ch 4（Transformer 数学与 KV 账本）→ Ch 7（推理原理与 PD 分离）→ Ch 8（LLaMA-3 推理成本测算）→ Ch 12（NVIDIA GPU 硬件与互联）**；可暂时跳过 Ch 5/6 的反向传播与优化器显存分片，以及 Ch 10 的 JAX 训练 API。`
    },
    {
      q: "为什么在「强扩展」目标下，芯片数量不断增加最终一定会撞墙？撞的是哪面墙？",
      a: String.raw`固定总工作量时，把计算拆分给更多芯片会让单卡计算时间 $T_\text{math}$ 下降，但为了汇总部分结果或同步权重必须引入跨芯片通信 $T_\text{comms}$；同时单卡切分后的局部 batch 变小也会撞上单卡 HBM 带宽墙。一旦 $T_\text{comms} > T_\text{math}$，系统进入通信受限区，吞吐不再随芯片数线性增长。`
    }
  ]
});
