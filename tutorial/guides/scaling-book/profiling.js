window.IEGuide.register("books/web-books/scaling-book/profiling.md", {
  title: "TPU 性能剖析实战：看懂 XLA、HLO 与 XProf 火焰图",
  enTitle: "How to Profile TPU Programs",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 14,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "副模型：Diátaxis · 症状分诊与操作菜谱",
  modelWhy: "前八章全是纸面 Roofline 理论，一上真实集群，XLA 编译器随时会插入意料之外的 AllGather 或布局拷贝。先通过 XProf 症状分诊台建立全局排错直觉，再沿着软件栈（JAX→HLO→LLO）与 Trace/Graph/Memory 三大视图逐层剥开病灶，是最贴近日常性能调优的读法。",
  tldr: String.raw`纸面 Roofline 告诉你“这层理论最快应该跑多少毫秒”，**XProf（Trace Viewer + Graph Viewer + Memory Profile）** 告诉你“真实时间到底烧在了哪个 HLO 算子、通信还是拷贝里”——用实测除以理论下界，就能把 184 ms 的烂代码一步步压回 67 ms 的硬件极限。`,
  crux: String.raw`真实线上诊断书：在 8 核 TPU 上跑一个 Transformer FFW 块，纸面 Roofline 算出上投影只要 **95.6 ms**、ReduceScatter 只要 **1.1 ms**；可打开 XProf 一看，你的单层总耗时却飙到了 **184 ms**！怎么只看火焰图和一行 <code>%fusion.3</code> 字符串，迅速锁定病灶是 Host 气泡、错分片通信、隐式 Retile 拷贝还是带宽墙？`,
  related: [
    { href: "ch/02-roofline.html", label: "第 2 章 · 用 Roofline 给实测打分" },
    { href: "ch/05-gpu-model.html", label: "第 5 章 · 硬件执行模型与瓶颈定位" },
    { href: "ch/06-kernels.html", label: "第 6 章 · 算子融合与内存访问布局" }
  ],
  glossary: [
    { en: "StableHLO", zh: "平台无关 ML 中间表示", hint: "jax.jit 追踪 Python 后吐出的第一层标准 IR，再交由 XLA 降级优化" },
    { en: "HLO (High-Level Optimizer)", zh: "XLA 高层计算图 IR", hint: "XProf Trace/Graph 视图里看到的所有算子名、融合块与分片通信都来自这一层" },
    { en: "LLO (Low-Level Optimizer)", zh: "TPU 底层调度 IR", hint: "直接编排 DMA 内存搬运与脉动阵列（MXU）压栈/出栈，最终编成 IMEM 机器码" },
    { en: "S(1) vs S(0)", zh: "VMEM 与 HBM 内存空间标记", hint: "HLO 布局后缀：S(1) 表示张量驻留高速片上 VMEM，S(0)（常省略）表示主存 HBM" },
    { en: "Tiling T(8,128)(2,1)", zh: "二级内存分块布局", hint: "TPU 为对齐脉动阵列与 4 字节 bf16 加载采用的物理分块方式，不匹配会诱发隐式 copy" },
    { en: "Fusion Op", zh: "融合算子", hint: "XLA 将至多 1 个矩阵乘（dot）与周边逐元素 VPU 算子揉成一个内核，避免多余 HBM 写回" },
    { en: "Pallas", zh: "JAX 自定义内核逃生舱", hint: "当 XLA 自动调度/融合实在不给力时，用来手写 TPU/GPU 底层 kernel 的扩展接口" }
  ],
  heroViz: {
    type: "decision",
    title: "整场球分诊台 · XProf Trace Viewer 常见异常火焰图排错指南",
    sub: "拿到一份慢吞吞的 Trace，先看时间线上最扎眼的是哪一种形状——点击下方 4 种典型病灶，直接查根因、核对指标与修复处方。",
    choices: [
      {
        label: "① 大段空白（Host 阻塞）",
        svg: `<svg viewBox="0 0 640 94" role="img" aria-label="Trace Viewer 出现大段空闲空白的 Host 阻塞示意图">
  <rect x="16" y="14" width="608" height="66" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="28" y="34" font-size="11" font-weight="600" fill="var(--fig-muted)">TPU:0 XLA Ops</text>
  <rect x="128" y="20" width="72" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="164" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">step 1</text>
  <rect x="206" y="20" width="176" height="22" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="4 3"/>
  <text x="294" y="35" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">TPU 干等气泡 (Idle Gap)</text>
  <rect x="388" y="20" width="72" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="424" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">step 2</text>
  <rect x="466" y="20" width="144" height="22" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="4 3"/>
  <text x="538" y="35" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Host 阻塞空白</text>
  <text x="28" y="66" font-size="11" fill="var(--fig-muted)">CPU Host 轨道：Python 循环 / 数据加载 / 过早 block_until_ready() 卡死派发队列</text>
</svg>`,
        metrics: [
          { label: "首查轨道", value: "Host CPU / Input Pipeline", tone: "warn" },
          { label: "核心症状", value: "TPU 算子之间大片留白", tone: "bad" },
          { label: "优先层级", value: "剥洋葱第 1 层（最容易修）", tone: "good" }
        ],
        summary: String.raw`TPU 算力再强也怕 CPU 喂不饱：如果 ` + "`jax.jit`" + String.raw` 粒度太碎、每步都在 Python 里打印 loss / 调 ` + "`np.array()`" + String.raw` 触发隐式同步，或者数据管线拖后腿，Trace 里就会出现周期性大段空白。`,
        recommend: String.raw`把多步循环收进更大的 ` + "`jax.jit`" + String.raw` / ` + "`jax.lax.scan`" + String.raw` 中减少 Host 派发；只在计时边界（而非每层内部）调用 ` + "`block_until_ready()`" + String.raw`；为数据加载开启异步预取。`,
        avoid: String.raw`别在没消除 Host 气泡之前就去手写 Pallas kernel 或折腾矩阵分片——算子优化 2 倍也救不了 50% 的纯空等时间。`
      },
      {
        label: "② AllReduce / AllGather 突刺",
        svg: `<svg viewBox="0 0 640 94" role="img" aria-label="Trace Viewer 出现巨大阻塞式 AllGather 与 AllReduce 突刺的示意图">
  <rect x="16" y="14" width="608" height="66" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="28" y="34" font-size="11" font-weight="600" fill="var(--fig-muted)">TPU:0 XLA Ops</text>
  <rect x="128" y="20" width="94" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="175" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">fusion.dot</text>
  <rect x="226" y="20" width="184" height="22" rx="4" fill="var(--fig-bad)"/>
  <text x="318" y="35" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">阻塞 all-gather / all-reduce</text>
  <rect x="414" y="20" width="94" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="461" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">fusion.dot</text>
  <rect x="512" y="20" width="98" height="22" rx="4" fill="var(--fig-warn)"/>
  <text x="561" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">reduce-scatter</text>
  <text x="28" y="66" font-size="11" fill="var(--fig-muted)">常见元凶：GSPMD/Shardy 推导出错误中间分片，或通信未被集体矩阵乘重叠</text>
</svg>`,
        metrics: [
          { label: "首查字段", value: "replica_groups & 张量字节", tone: "warn" },
          { label: "核对公式", value: "实测 ms vs Bytes / W_ici", tone: "accent" },
          { label: "典型提速", value: "原文 Q2: 184ms → 67ms", tone: "good" }
        ],
        summary: String.raw`当 ` + "`all-gather`" + String.raw`、` + "`all-reduce`" + String.raw` 像红墙一样横亘在两个 ` + "`fusion`" + String.raw` 之间且耗时占比惊人时，通常有两种可能：① 自动分片器推错了中间张量布局，插入了不该有的巨型跨卡汇聚；② 集合通信没有与矩阵乘重叠。`,
        recommend: String.raw`点击该 HLO 算子核对 ` + "`replica_groups`" + String.raw` 与分片形状，用 ` + "`jax.lax.with_sharding_constraint`" + String.raw` 或 Explicit Sharding 锁定预期分片；追求极致重叠时切到 ` + "`shard_map`" + String.raw` 实现 Collective Matmul。`,
        avoid: String.raw`不要只看通信耗时绝对值就盲目判刑——先用 $\text{Bytes}/W_\text{ici}$ 算出理论下界（如原文 128 MB / 120 GB/s = 1.1 ms vs 实测 1.13 ms，那说明已经贴近物理极限了）。`
      },
      {
        label: "③ 碎片小 Kernel / 隐式 Copy",
        svg: `<svg viewBox="0 0 640 94" role="img" aria-label="Trace Viewer 出现大量碎片化小算子与隐式 copy 重排的示意图">
  <rect x="16" y="14" width="608" height="66" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="28" y="34" font-size="11" font-weight="600" fill="var(--fig-muted)">TPU:0 XLA Ops</text>
  <rect x="128" y="20" width="58" height="22" rx="4" fill="var(--fig-warn)"/>
  <text x="157" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">copy</text>
  <rect x="190" y="20" width="44" height="22" rx="4" fill="var(--fig-c)"/>
  <text x="212" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">cvt</text>
  <rect x="238" y="20" width="84" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="280" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">dot</text>
  <rect x="326" y="20" width="58" height="22" rx="4" fill="var(--fig-warn)"/>
  <text x="355" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">copy</text>
  <rect x="388" y="20" width="46" height="22" rx="4" fill="var(--fig-c)"/>
  <text x="411" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">mul</text>
  <rect x="438" y="20" width="46" height="22" rx="4" fill="var(--fig-c)"/>
  <text x="461" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">add</text>
  <rect x="488" y="20" width="60" height="22" rx="4" fill="var(--fig-warn)"/>
  <text x="518" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">copy</text>
  <rect x="552" y="20" width="58" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="581" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">dot</text>
  <text x="28" y="66" font-size="11" fill="var(--fig-muted)">常见元凶：输入 Tiling 布局不合 XLA 胃口导致频繁 retile copy，或逐元素算子未融进 fusion</text>
</svg>`,
        metrics: [
          { label: "首查字段", value: "Layout {2,1,0:T(8,128)}", tone: "warn" },
          { label: "典型陷阱", value: "非对齐维度导致 1.6× 填充膨胀", tone: "bad" },
          { label: "官方解法", value: "JAX AUTO Input Layout", tone: "good" }
        ],
        summary: String.raw`如果时间线上夹杂着大量 ` + "`copy`" + String.raw`、` + "`transpose`" + String.raw` 或没融进主矩阵乘的零碎 VPU 算子，说明 XLA 正在把张量反复从 HBM 读出来重新铺排（retile）或换算类型，白烧内存带宽。`,
        recommend: String.raw`把隐藏维与批维对齐到 ` + "`8`" + String.raw` 和 ` + "`128`" + String.raw` 的倍数（契合 ` + "`T(8,128)(2,1)`" + String.raw`）；使用 JAX 的 ` + "`AUTO`" + String.raw` layout 特性让 ` + "`jax.jit`" + String.raw` 吐出编译器偏好的输入布局并预先按该布局加载；关键热点上 Pallas 手动融合。`,
        avoid: String.raw`不要把随便造的模拟张量直接喂给上线模型当永久布局，否则每一步推理入口都要交一笔隐式 ` + "`copy`" + String.raw` 税。`
      },
      {
        label: "④ MXU 利用率低（带宽墙 / 精度错位）",
        svg: `<svg viewBox="0 0 640 94" role="img" aria-label="算子拉长但实测远慢于算力 Roofline 的带宽墙与精度提升示意图">
  <rect x="16" y="14" width="608" height="66" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="28" y="34" font-size="11" font-weight="600" fill="var(--fig-muted)">TPU:0 XLA Ops</text>
  <rect x="128" y="20" width="290" height="22" rx="4" fill="var(--fig-warn)"/>
  <text x="273" y="35" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">fusion.dot (实测 180 ms vs 算力理论 45 ms)</text>
  <rect x="424" y="20" width="186" height="22" rx="4" fill="var(--fig-c)"/>
  <text x="517" y="35" text-anchor="middle" font-size="11" fill="var(--surface)">convert(bf16 → f32) + S(0) HBM</text>
  <text x="28" y="66" font-size="11" fill="var(--fig-muted)">常见元凶：Batch 小于 B_crit、VMEM 溢出回 HBM S(0)，或混用 f32/bf16 触发隐式升精度</text>
</svg>`,
        metrics: [
          { label: "首查字段", value: "dtype (f32/bf16) & S(0)/S(1)", tone: "warn" },
          { label: "核心判据", value: "实测 ms / (2BDF / N·C)", tone: "accent" },
          { label: "显存检查", value: "切去 Memory Profile 查水位", tone: "c" }
        ],
        summary: String.raw`时间线看起来满满当当没有气泡，也没有多余通信，但单个 ` + "`fusion`" + String.raw` 跑得比算力 Roofline 慢好几倍。排查重点有三：批大小低于 $B_\text{crit}$ 掉进 HBM 带宽墙、张量从 VMEM ` + "`S(1)`" + String.raw` 溢写到 HBM ` + "`S(0)`" + String.raw`，或者像原文第一段 HLO 那样不小心把 ` + "`f32`" + String.raw` 和 ` + "`bf16`" + String.raw` 相乘触发了隐式 ` + "`convert`" + String.raw`！`,
        recommend: String.raw`点开算子详情确认左右输入 dtype 一致（都是 ` + "`bf16`" + String.raw` 或量化类型）；核对局部 shape 的 token 批大小是否跨过临界值；检查 Graph Viewer 与 Memory Profile 确认有无不必要的大临时张量。`,
        avoid: String.raw`不要把 Decode 阶段的低 MFU 当成 bug——Decode 本来就受限于 HBM 带宽，此时应该用“实测字节吞吐 ÷ 硬件 HBM 带宽”（带宽利用率）而不是 MFU 来打分！`
      }
    ],
    caption: "遇到任何 XProf 性能问题，先按这 4 种火焰图形态分诊，再结合下文逐层深入 HLO 与 Graph Viewer。"
  },
  sections: [
    {
      anchor: "A Thousand-Foot View of the TPU Software Stack",
      title: "洋葱第 1 层：俯瞰 TPU 软件栈——一行 JAX 是怎么变成机器码的？",
      badge: "软件栈全景 · JAX → StableHLO → HLO → LLO",
      md: String.raw`写 JAX 时你像在写抽象的 NumPy，但性能调优时你必须清楚代码底下经过了哪四道“降级流水线”：

1. **JAX Python 层**：写 <code>jnp.einsum('bf,fd->db', x, y)</code> 并包上 <code>jax.jit</code>。
2. **StableHLO 层**：<code>jax.jit</code> 追踪函数形状与类型，吐出平台无关的标准 ML IR（StableHLO）。
3. **XLA HLO 层（性能剖析的主战场！）**：XLA 编译器对图做大量优化——决定哪些算子**融合（fusion）**、选定物理内存**布局（layout / tiling）**、插入分布式通信——最终产出你在 XProf 里看到的 HLO。随时可用一行命令直接打印它：

~~~python
print(jax.jit(f).lower(*args, **kwargs).compile().as_text())
~~~

   > **眼尖彩蛋**：看原文开篇那段 <code>multiply</code> 的 HLO！因为 <code>x</code> 默认是 <code>f32</code> 而 <code>y</code> 是 <code>bf16</code>，XLA 悄悄插入了一行 <code>%convert.3 = f32[256,16] convert(bf16[256,16])</code>，把整个矩阵乘降级成了慢得多的 <code>f32</code> 计算！这就是会读 HLO 立刻能抓出的隐藏虫子。
4. **LLO 层 → IMEM 机器码**：XLA 再把 HLO 降级为底层优化器 IR（LLO），直接编排 DMA 在 HBM / VMEM 间搬运数据、把分块推入脉动阵列（MXU），最终编译进 TPU 指令缓存（IMEM）执行。

绝大多数优化都在 **JAX 层（结合读 HLO）** 解决；只有当 XLA 底层生成实在扶不起时，才拉动终极逃生舱——用 **Pallas** 手写自定义 TPU Kernel。`,
      viz: {
        type: "svg",
        title: "TPU 软件栈 4 级降级链条与 XProf 观测落点",
        sub: "XProf 展示的全部时间线、算子名与融合图都对齐在 HLO 层；Pallas 则是绕过 XLA 自动调度直达底层的逃生舱。",
        svg: `<svg viewBox="0 0 640 232" role="img" aria-label="TPU 软件栈从 JAX 到 StableHLO、HLO、LLO 与硬件执行层的降级结构图">
  <defs>
    <marker id="prof-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-ink)"/>
    </marker>
    <marker id="prof-arr-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-c)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="200" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>

  <rect x="30" y="34" width="110" height="62" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="85" y="58" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">JAX Python</text>
  <text x="85" y="76" text-anchor="middle" font-size="11" fill="var(--fig-muted)">einsum / jax.jit</text>

  <line x1="140" y1="65" x2="168" y2="65" stroke="var(--fig-ink)" stroke-width="1.6" marker-end="url(#prof-arr)"/>

  <rect x="172" y="34" width="110" height="62" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="227" y="58" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">StableHLO</text>
  <text x="227" y="76" text-anchor="middle" font-size="11" fill="var(--fig-muted)">平台无关 ML IR</text>

  <line x1="282" y1="65" x2="310" y2="65" stroke="var(--fig-ink)" stroke-width="1.6" marker-end="url(#prof-arr)"/>

  <rect x="314" y="28" width="136" height="74" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.8"/>
  <text x="382" y="52" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">XLA HLO 层</text>
  <text x="382" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">融合 · Tiling · 通信</text>
  <text x="382" y="88" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">★ XProf 主观测层</text>

  <line x1="450" y1="65" x2="478" y2="65" stroke="var(--fig-ink)" stroke-width="1.6" marker-end="url(#prof-arr)"/>

  <rect x="482" y="34" width="126" height="62" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="545" y="58" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">LLO → 机器码</text>
  <text x="545" y="76" text-anchor="middle" font-size="11" fill="var(--fig-muted)">DMA / MXU / IMEM</text>

  <!-- Pallas escape hatch -->
  <path d="M 85 96 L 85 170 L 478 170" fill="none" stroke="var(--fig-c)" stroke-width="1.8" stroke-dasharray="5 3" marker-end="url(#prof-arr-c)"/>
  <rect x="132" y="152" width="174" height="36" rx="6" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.2"/>
  <text x="219" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">逃生舱：Pallas 自定义 Kernel</text>

  <!-- XProf box -->
  <rect x="330" y="124" width="278" height="74" rx="8" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <text x="469" y="146" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">XProf / TensorBoard 三大核心视图</text>
  <text x="469" y="166" text-anchor="middle" font-size="11" fill="var(--fig-muted)">1. Trace Viewer（毫秒级时间线）</text>
  <text x="469" y="184" text-anchor="middle" font-size="11" fill="var(--fig-muted)">2. Graph Viewer（HLO 融合图） · 3. Memory Profile</text>
</svg>`,
        caption: "日常调优 90% 的时间都花在“读 XProf 的 HLO → 回 JAX 改分片/形状/精度 → 重新抓 Trace”的闭环里。"
      },
      readTip: "留意原文 HLO 代码块里 lhs_contracting_dims={0}, rhs_contracting_dims={1}——XLA 把输入顺序调换成了 %convert.3 在左、%Arg_0.1 在右，读图时要看清谁是左谁是右。",
      pitfall: "没给 jnp.ones((128, 256)) 指定 dtype=jnp.bfloat16 时默认生成 float32，和 bf16 相乘会被隐式升精度成 f32 计算！这是真实项目里算力莫名掉一半的头号暗坑。"
    },
    {
      anchor: "The JAX Profiler: A Multi-Purpose TPU Profiler",
      title: "操作菜谱：5 行代码抓取 Trace 并打开三大核心视图",
      badge: "How-to 菜谱 · 抓包与启动命令",
      md: String.raw`抓取一份完整的 TPU 性能档案只需要 5 行标准模板代码：

~~~python
import jax
with jax.profiler.trace("/tmp/tensorboard"):
  key = jax.random.key(0)
  x = jax.random.normal(key, (1024, 1024))
  y = x @ x
  y.block_until_ready()  # 极关键！不加这行，Trace 关了计算还没跑完！
~~~

抓完之后安装 <code>xprof</code> 与 <code>protobuf</code>，运行 <code>tensorboard --logdir=/tmp/tensorboard</code>（或在 Colab 里用 <code>%tensorboard</code> 魔法命令），直奔三个核心页签：

| XProf 页签 | 它回答什么问题？ | 什么时候优先打开它？ |
| :--- | :--- | :--- |
| **Trace Viewer** | 每个微秒 TPU 到底在干嘛？有没有空等或巨型通信？ | **永远第一个打开！** 90% 的瓶颈在时间线上一眼现形 |
| **Graph Viewer** | 某个 <code>fusion</code> 内部到底融了哪些算子？张量怎么分片的？ | 在 Trace 里点中可疑慢算子后，顺着链接跳进来深挖 |
| **Memory Profile / Viewer** | 运行全周期的显存水位曲线与峰值分配明细 | 遇到 OOM，或者想确认还能把 Batch Size 塞多大时 |`,
      readTip: "手头没有 TPU 也不用干看：原文在后文提供了现成的 Perfetto Trace 在线链接，且支持用 jax.config.update('jax_num_cpu_devices', 8) 在普通 CPU 上模拟 8 核追踪 HLO 图（注意耗时不代表真实 TPU）。",
      pitfall: "忘了写 y.block_until_ready() 是 JAX 抓 Profile 第一大新手坑！因为 JAX 是异步派发（async dispatch），Python 瞬间走出 with 上下文关闭追踪器，结果抓出一份空文件。此外要记得先跑 1–2 次 warm-up 排除 JIT 编译时间。"
    },
    {
      anchor: "Trace Viewer",
      title: "洋葱第 2 层：像打游戏一样玩转 Trace Viewer 时间线",
      badge: "时间线实战 · 轨道层级与快捷键",
      md: String.raw`打开 Trace Viewer 后，通常只需要盯紧 **TPU:0** 一条设备组（SPMD 模式下所有 TPU 跑相同指令），自上而下分清两种轨道：

1. **最顶行 <code>XLA Ops</code>（铁证层）**：展示 TPU 上真刀真枪执行的 HLO 算子及精确微秒耗时，一切算账以这一行为准。
2. **下方多层嵌套轨道（路标层）**：由你在代码里加的 <code>jax.named_scope</code>、<code>jax.named_call</code> 以及 Python 调用栈近似映射出来，用来帮你把冷冰冰的 <code>fusion.32</code> 对应回“第 3 层 Attention 的 Q 投影”。

### 高效操作口诀
- **游戏键位导航**：<code>W / S</code> 放大缩小时间轴，<code>A / D</code> 左右平移（比鼠标滚轮丝滑十倍）。
- **先找周期块**：缩小视野，一眼认出不断重复的 Transformer Layer 块，锁定单层范围再放大拆解 Attention vs MLP。
- **点击联动源码**：选中任何一根可疑 XLA Op 柱子，底栏不仅显示输入输出 Shape 和耗时，还直接给出跳往 **Graph Viewer** 和对应 Python 代码行的超链接！`,
      viz: {
        type: "svg",
        title: "XProf Trace Viewer 轨道结构解剖示意图（TPU:0 单层视野）",
        sub: "上层 XLA Ops 呈现真实硬件执行耗时，下层 named_scope 帮你将 HLO 算子映射回模型模块；用理论 Roofline 逐段对账。",
        svg: `<svg viewBox="0 0 640 218" role="img" aria-label="XProf Trace Viewer 中 XLA Ops 轨道与 named_scope 轨道上下对照示意图">
  <rect x="16" y="16" width="608" height="186" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="30" y="37" font-size="12" font-weight="600" fill="var(--fig-ink)">TPU:0 时间线（W/S 缩放 · A/D 平移）</text>
  <text x="610" y="37" text-anchor="end" font-size="11" fill="var(--fig-muted)">时间轴 →</text>

  <!-- Track 1: XLA Ops -->
  <text x="30" y="72" font-size="11" font-weight="600" fill="var(--fig-a)">XLA Ops</text>
  <text x="30" y="86" font-size="11" fill="var(--fig-muted)">(真实 HLO)</text>
  <rect x="108" y="54" width="128" height="36" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="172" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">fusion.qkv_attn</text>

  <rect x="242" y="54" width="166" height="36" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="325" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">fusion.ffw_up</text>
  <text x="325" y="84" text-anchor="middle" font-size="11" fill="var(--fig-good)">实测 96ms ≈ 95.6ms</text>

  <rect x="414" y="54" width="124" height="36" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="476" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">fusion.ffw_down</text>

  <rect x="544" y="54" width="66" height="36" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="577" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">RS</text>
  <text x="577" y="84" text-anchor="middle" font-size="11" fill="var(--fig-warn)">1.13ms</text>

  <!-- Track 2: named_scope -->
  <text x="30" y="126" font-size="11" font-weight="600" fill="var(--fig-ink)">named_scope</text>
  <text x="30" y="140" font-size="11" fill="var(--fig-muted)">(代码路标)</text>
  <rect x="108" y="110" width="128" height="28" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.1"/>
  <text x="172" y="128" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Layer_0 / Attention</text>

  <rect x="242" y="110" width="368" height="28" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.1"/>
  <text x="426" y="128" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Layer_0 / FFW_Block</text>

  <!-- Bottom detail bar -->
  <rect x="30" y="154" width="580" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="44" y="175" font-size="11" fill="var(--fig-ink)">点击任意 XLA Op → 底栏查看：精确微秒耗时 · 输入/输出 HLO Shape &amp; Tiling · 源码行号 · Graph Viewer 链接</text>
</svg>`,
        caption: "时间线上标出的 96 ms 与 1.13 ms 均取自原文真实 8 核 TPU v2 示例对账结果。"
      },
      readTip: "写模型代码时顺手在 Attention、FFW、LayerNorm 外包一层 with jax.named_scope('ffw')，以后读 Trace 能省下 80% 猜谜时间。",
      pitfall: "不要把下层 named_scope 的时间条当成精确硬件耗时——XLA 做跨作用域算子融合后，多个 scope 的代码可能被合并进同一个上层 fusion 里执行，精确计时永远看最顶行的 XLA Ops。"
    },
    {
      anchor: "How to read an XLA op",
      title: "洋葱第 3 层：逐字符拆解一条“天书级” HLO 算子签名",
      badge: "HLO 密码本 · Shape、Layout、Tiling 与 S(1)",
      md: String.raw`看见下面这行 HLO 别发怵，它其实只包含 5 段高度规整的信息：

~~~text
%fusion.3 = bf16[32,32,4096]{2,1,0:T(8,128)(2,1)S(1)} fusion(bf16[32,32,8192]{2,1,0:T(8,128)(2,1)S(1)} %fusion.32), kind=kCustom, calls=%all-reduce-scatter.3
~~~

| 片段 | 含义拆解 | 调优时盯什么？ |
| :--- | :--- | :--- |
| <code>%fusion.3</code> | 算子名：通常含至多 1 个 <code>dot</code> + 一串逐元素 VPU 算子（此处是定制集合融合） | 看 <code>kind</code>（<code>kLoop</code>/<code>kCustom</code>）和 <code>calls=</code> 知道本质干啥 |
| <code>bf16[32,32,4096]</code> | **本设备局部（per-shard）** 输出类型与逻辑形状 | **注意不是全局形状！** 拿它对照你的分片策略验证是否切对了 |
| <code>{2,1,0:...}</code> | 物理内存轴序（**从最次要 minor 到最主要 major**，从右往左读） | <code>{1,0}</code> 表示行主序（第 1 维连续）；轴序变了可能触发昂贵转置 |
| <code>T(8,128)(2,1)</code> | **两级物理分块 Tiling**：外层 <code>(8,128)</code> 契合 TPU 阵列，内层 <code>(2,1)</code> 让 2 字节 bf16 凑成 4 字节对齐读取 | **填充陷阱！** 原文小例子 <code>f32[3,5]{1,0:T(2,2)}</code> 会被 padding 成 <code>[4,6]</code>，显存白白膨胀 **1.6 倍**！ |
| <code>S(1)</code> | 内存空间编号：**<code>S(1)</code> = 高速 VMEM**，<code>S(0)</code>（常省略）= HBM | 看到关键中间结果留在 <code>S(1)</code> 就放心了；掉回 <code>S(0)</code> 说明发生 HBM 往返 |`,
      readTip: "务必对照左侧原文的 tiling.png 和 tiling2.png 两张彩色格子图把 {1,0:T(2,2)} 与 T(2,4)(2,1) 走一遍，从此再也不怕 HLO 里的花括号！",
      pitfall: "很多性能掉队源于不经意的“非 128 倍数”维度（比如词表大小或奇特的隐藏维）被 TPU 的 T(8,128) 强行 padding，既浪费 HBM 又诱发 XLA 插入隐藏的 retile copy 算子。"
    },
    {
      anchor: "Graph Viewer",
      title: "洋葱第 4 层：用 Graph Viewer 透视 Fusion 内部与分片流向",
      badge: "计算图透视 · 验证融合与通信归属",
      md: String.raw`当 Trace Viewer 里出现一个巨大的 <code>fusion</code> 或莫名其妙的 <code>all-reduce-scatter</code> 时，点一下它的 Graph Viewer 链接就能展开完整数据流图：

- **看懂算子边界**：确认你的激活函数（SwiGLU / GeLU）、LayerNorm 和类型转换有没有被干净地融进邻近矩阵乘，而不是单独写回 HBM 再读出。
- **定位罪魁源码**：鼠标悬停在图上任意节点上，XProf 会直接浮现定义它的 Python 文件名和行号。
- **养成“看图识码”手感**：原文建议多盯着几个典型模型的 HLO 图，把每个方框和代码里的 <code>einsum</code> 一一连线——练熟之后，甚至不看源码都能反推出模型架构（见文末 Q1）。`,
      readTip: "左侧原文的 graph-viewer.png 和 reduce-scatter-xprof.png 展示了典型融合块和集合通信节点的长相，留意方框上的输入/输出形状标签。",
      pitfall: "大型模型的整张 HLO 图极其庞大，直接全图展开会卡死浏览器——永远从 Trace Viewer 点中单个热点 op 跳转进来，按有限跳数（search depth）局部展开上下游节点。"
    },
    {
      anchor: "Looking at a real(ish) example profile",
      title: "整场球对账：用纸面 Roofline 逐项核销 8 核 TPU 实测毫秒",
      badge: "核心闭环 · 理论值 vs 实测值",
      md: String.raw`这一节示范了性能工程师最标准的“对账动作”——把前几章学的公式直接拍到真实 Trace 上核销（硬件：8 核 TPU v2，单核算力 $23\text{ TF/s}$，双向 ICI 带宽 $120\text{ GB/s}$；分片：4 路 DP × 2 路 MP）：

### 对账项 1：FFW 上投影 MatMul
- Trace 里看到的**局部形状**：<code>bf16[8, 1024, 8192] × bf16[8192, 16384] → bf16[8, 1024, 16384]</code>。
- 还原回**全局形状**（乘上 4 路 DP 和 2 路 MP）：<code>bf16[32, 1024, 8192] × bf16[8192, 32768]</code>。
- 每 DP 分片有 $8\times 1024 = 8192$ 个 token，妥妥算力受限，理论耗时：
  $$T_\text{math} = \frac{2 \times 32 \times 1024 \times 8192 \times 32768}{8 \times 23\times 10^{12}} = \mathbf{95.6\text{ ms}}$$
- **XProf 实测耗时**：**96 ms**！理论与实测误差不到 0.5%，证明 MFU 几乎拉满！

### 对账项 2：第二层矩阵乘末尾的 ReduceScatter
- HLO 签名：<code>%fusion.1 = bf16[8,1024,4096] fusion(bf16[8,1024,8192] %fusion.31), calls=%all-reduce-scatter.1</code>。
- 单个 DP 分片的数据量：$2 \times 8 \times 1024 \times 8192 = \mathbf{128\text{ MB}}$；在 4×2 网格上沿着 2 路 MP 轴只需跨 **1 跳**（$120\text{ GB/s}$ 双向带宽）：
  $$T_\text{comm} = \frac{128\text{ MB}}{120\text{ GB/s}} \approx \mathbf{1.1\text{ ms}}$$
- **XProf 实测耗时**：**1.13 ms**！同样完美贴合 Roofline。`,
      readTip: "原文附带了一条很实用的环境贴士：Colab 现已不免费发 TPU v2-8，想亲自跑通这套对账实验可以直接用 Kaggle 免费提供的 8 核 TPU，或在 GCP 临时开一张切片。",
      pitfall: "拿 Trace 里的 shape 算理论 FLOPs 时，最容易犯的错误是把局部形状（单卡）和全局设备数混用：要么用“全局 FLOPs ÷ 总核数算力”，要么用“局部 FLOPs ÷ 单核算力”，千万别除重了！"
    },
    {
      anchor: "Memory Profile",
      title: "显存视图排查：一眼区分常驻权重与瞬间峰值 OOM",
      badge: "显存诊断 · Memory Profile",
      md: String.raw`当程序报 OOM 或者你想知道还能把 Batch Size 往上加多少时，切到 **Memory Profile / Memory Viewer**：

- **时间序列水位图**：横轴是程序执行步骤，纵轴是 HBM 占用。原文示例里可以清晰看到大约 **7.5 GB** 稳稳占在模型参数（常驻基线），上方还有 **8.5 GB** 闲置空间可以继续塞 Batch 或 KV Cache。
- **抓瞬时尖刺**：如果基线很低却在某一步突然冲顶 OOM，用 Memory Viewer 定位那个峰值时刻分配出来的最大临时缓冲区（常见元凶：没融合的 <code>[B, N, S, S]</code> 注意力矩阵，或未及时释放的 AllGather 全量权重副本）。`,
      readTip: "结合左侧 memory-viewer.png 观察常驻内存块（深色底盘）与临时激活峰值的形态差异。",
      pitfall: "OOM 报错信息往往发生在编译期静态规划阶段，此时可能拿不到完整运行 Trace；可以先缩小 Batch 或层数跑通一份 Memory Profile，看清峰值来源再按比例放回。"
    },
    {
      anchor: "Worked Problems",
      title: "破案实战：不看源码反推架构 & 把 184 ms 单层压到 67 ms",
      badge: "终极检验 · 两道高含金量破案题",
      md: String.raw`这两道课后题是检验你有没有真正学会 XProf 的试金石：

- **Q1（盲看 Profile 反推源码与并行度）**：
  - 看到 <code>%fusion.1 = bf16[4096] fusion(bf16[4096,8192] %param.1, bf16[8192] %reduce.6)</code>，立刻读出单分片正在做 <code>bf16[8192] × bf16[4096, 8192] → bf16[4096]</code>。
  - 再看末尾 AllReduce 的 <code>replica_groups={{0,16,32,48,64,80,96,112}, ...}</code>——每组 **8 颗芯片**！从而直接还原出全局 8 路模型并行矩阵乘：<code>bf16[8, 8192] × bf16[32768, 8192] → bf16[8, 32768]</code>。
- **Q2（修复 GSPMD 自动分片翻车）**：
  - 原始脚本直接把简易 Transformer 交给 GSPMD 自动分片，结果因中间激活分片不理想插入了大量通信，单层耗时高达 **184 ms**；
  - 用 <code>jax.lax.with_sharding_constraint</code> 钉死关键中间激活的分片后，单层耗时骤降到 **67 ms**（提速近 **2.75 倍**！）。原文也贴心补充：新版 XLA 编译器已经聪明了不少，原始版降到了 ~90 ms，但手动加约束依然能再榨出 ~10 ms（到 80 ms）——**永远别盲信编译器，一切以 XProf 实测为准！**`,
      readTip: "做 Q1 时先别点开折叠答案，直接放大左侧 all-reduce-profile.png 试着自己读出矩阵形状和分组数；这正是真实线上排查别人代码时的核心技能。",
      pitfall: "用 with_sharding_constraint 调优时记得同时核对 Attention 与 MLP 的占比：别只盯着 MLP 压榨掉 5 ms，结果忽略了旁边悄悄膨胀的 Attention 通信。"
    }
  ],
  checks: [
    {
      q: "在一条 HLO 签名 bf16[8,1024,4096]{2,1,0:T(8,128)(2,1)S(1)} 中，形状是全局还是局部？S(1) 和 (2,1) 分别代表什么？",
      a: String.raw`形状 <code>[8,1024,4096]</code> 是**单设备局部（per-shard）形状**；<code>S(1)</code> 表示该张量驻留在高速片上 **VMEM**（<code>S(0)</code> 才是 HBM）；内层分块 <code>(2,1)</code> 是专门针对 2 字节 <code>bf16</code> 的二级 tiling，用于确保每次片上加载都对齐 4 字节边界。`
    },
    {
      q: "为什么在 with jax.profiler.trace(...) 代码块末尾必须加上 y.block_until_ready()？如果不加会发生什么？",
      a: String.raw`JAX 采用异步派发机制，Python 把计算指令提交给 TPU 队列后立刻返回，不会等 TPU 算完。如果不调用 <code>y.block_until_ready()</code> 等待硬件执行结束，程序会瞬间退出 <code>with</code> 块并关闭追踪器，导致抓到的 Trace 残缺甚至完全空白。`
    },
    {
      q: "在 XProf Trace Viewer 中看到一个 FFW 矩阵乘耗时 96 ms，一个 ReduceScatter 耗时 1.13 ms。你如何判断这两个算子到底“算快了还是算慢了”？",
      a: String.raw`绝对毫秒数本身没有好坏，必须拿去和纸面 Roofline 理论下界对账：矩阵乘算 $2\cdot B_{\text{tok}}\cdot D\cdot F / (N\cdot C) = 95.6\text{ ms}$，通信算 $\text{ShardBytes} / W_\text{ici} = 128\text{ MB}/120\text{ GB/s} = 1.1\text{ ms}$。实测与理论误差均在 3% 以内，说明这两个算子已贴近物理天花板，不需要再优化。`
    }
  ]
});
