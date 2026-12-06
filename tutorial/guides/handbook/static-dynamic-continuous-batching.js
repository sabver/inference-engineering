window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/static-dynamic-continuous-batching.md", {
  title: "批处理三代演进与分块预填充：彻底消灭空槽与流式卡顿",
  enTitle: "Static, dynamic and continuous batching",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型：Build-to-Understand · 调度器四代演进",
  modelWhy: "从静态批 → 动态批 → 连续批 → 分块预填充，本身就是一部教科书级的「发现瓶颈 → 打补丁 → 暴露新瓶颈 → 彻底重构粒度」的系统演进破案史，用 OSTEP 方式一步步拆解最能吃透每次架构跃迁的动机。",
  tldr: String.raw`Batching 的物理本质是**读一次模型权重，同时给 $B$ 条请求算下一步**，把 Decode 从访存泥潭拉向算力屋顶；但 LLM 输出长短悬殊且 Prefill/Decode 耗时差百倍，必须把调度粒度拆细到**单步迭代（Continuous Batching）**再叠加上**Token 预算切块（Chunked Prefill）**，才能同时保住高吞吐与丝滑 ITL。`,
  crux: String.raw`每条 LLM 请求的输入长短不一、输出何时吐出 <code>&lt;EOS&gt;</code> 更是事前未知——**怎样在不让短请求干等长请求、也不让新来的长 Prompt 冻住老用户流式输出的前提下，让 GPU 每一步都满载干活？**`,
  related: [
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline：为什么单请求喂不饱 GPU" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理与分块预填充深讲" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT 与 ITL 延迟指标" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · PagedAttention 与混合长度 KV 管理" }
  ],
  glossary: [
    { en: "Batch Window", zh: "攒批时间窗", hint: "动态批处理里等待新请求凑单的最长超时，像公交车发车间隔" },
    { en: "Iteration-level Scheduling", zh: "迭代级调度", hint: "每个 Decode step 重新决定谁留下、谁退出、谁立刻补位" },
    { en: "In-flight / Persistent Batching", zh: "飞行中 / 持续批处理", hint: "TensorRT-LLM 与 LMDeploy 对 Continuous Batching 的不同叫法" },
    { en: "Chunked Prefill", zh: "分块预填充", hint: "把超长 Prompt 切成多块，分步穿插在 Decode 迭代中处理" },
    { en: "Decode-maximal Batching", zh: "解码最大化混批", hint: "SARATHI 论文策略：用一个 Prefill 块填满算力，顺带免费捎带多条 Decode" },
    { en: "Ragged Tensor", zh: "不规则张量", hint: "把不同长度的真实 token 紧挨拼接并附带偏移元数据，消灭 PAD 填充浪费" }
  ],
  heroViz: {
    type: "widget",
    widget: "W3",
    title: "互动模拟 · 静态批处理 vs 连续批处理时间线",
    sub: "试着把「长短悬殊」拖到 20 以上：观察静态批里右侧大片刺眼的空槽，以及迭代级补位如何把总步数和平均完成时间拦腰斩断。",
    caption: "对应左侧原文开篇的 BatchingSimulator：同一批请求，把「整批同步下车」改成「谁吐完 EOS 谁立刻让座」，位置利用率瞬间拉满。"
  },
  sections: [
    {
      anchor: "Static batching",
      title: "破案第 1 步（v0 静态批）：凑齐发车、集体下车，为什么前后两头都亏？",
      badge: "OSTEP 破案 · v0 撞墙",
      md: String.raw`先看物理起点：GPU 算力动辄几百 TFLOP/s，但单条 Decode 请求每步只算 1 个 token，却要把整份模型权重（例如 70B FP16 约 140 GB）从 HBM 完整读一遍，算术强度只有 ~1 FLOP/Byte，99% 的计算单元在干等。**Batching 的核心就是「一份权重读进来，顺手给 $B$ 条请求同时乘」**，直接把权重访存分摊成 $1/B$。

最朴素的 **Static Batching（静态批处理）** 把批容量锁死为固定值 $B$：凑满 $B$ 条才启动，且必须等整批全部结束才收尾。手算一个极小的具体例子就能看出它撞的两堵墙：

- 假设批容量 $B = 4$，批内 4 条请求实际生成的 token 数分别是 $[10,\ 20,\ 15,\ 200]$。
- 整批被迫跑满最长的 $200$ 步，总槽位步数 $= 4 \times 200 = 800$；但真正产出有效 token 的步数只有 $10 + 20 + 15 + 200 = 245$。
- **有效槽位利用率仅有 $245 / 800 = 30.6\%$**——将近 **70% 的迭代槽位全在给已结束的短请求空转！**
- 这还没算**发车前**的干等：如果低峰期第 1 个用户来了，后面 3 个迟迟不来，他就像站在「攒够 4 份才肯启动的打印机」前白白消耗 TTFT。`,
      readTip: "抓住原文的两个生活隐喻——「攒够份数才印的打印机」对应入队等待延迟，「短回答陪跑长推理」对应尾部空槽浪费。",
      pitfall: "传统视觉/分类模型的静态批处理几乎没有尾部浪费，因为每张图片前向步数恒定为 1；正是 LLM 输出长度不可预测且方差极大，把静态批的缺点放大了十倍。"
    },
    {
      anchor: "Dynamic batching",
      title: "破案第 2 步（v1 动态批）：给发车设闹钟，治了「等上车」却没治「等下车」",
      badge: "OSTEP 破案 · v1 改良",
      md: String.raw`为了不让早到的用户无限期苦等，系统引入了 **Dynamic Batching（动态批处理）**：设置一个**最大等待时间窗（Batch Window）**与最大批大小 $B_{\max}$——就像**公交车，要么人坐满立刻发车，要么到点准时发车**，先到条件者触发。

这步改良成功掐断了低峰期的无限等待，但它留下了两个硬伤：

1. **发车依然可能「半空跑」**：低流量下时间窗到期，车上只有 1–2 个乘客就得发车，吞吐和 GPU 算力利用率依然吃不满。
2. **「车门焊死」问题原封不动**：一旦发车，这趟车依然属于**请求级（request-level）批处理**——只要车上有一条请求在写 1000 字长推理，同车那条只回答 <code>"Yes."</code> 的请求照样得被绑在车厢里陪跑，空出来的算力槽位也无法在中途接新乘客上车。`,
      readTip: "对比 Figure 1 和 Figure 2：动态批只是把每批的「高度（批大小）」变成可变的，但每批右侧对齐最长请求的「长方形尾巴」一点没少。",
      pitfall: "面试或读框架文档时最容易混淆 Dynamic Batching 与 Continuous Batching：Triton 早期面向 CV/NLP 的 Dynamic Batcher 只解决「发车前攒批」，并不能在自回归解码中途踢出已结束序列。"
    },
    {
      anchor: "Continuous batching",
      title: "破案第 3 步（v2 连续批）：把调度粒度从「整条请求」劈成「单步迭代」",
      badge: "OSTEP 破案 · v2 突破",
      md: String.raw`破案的关键转折极其优雅（最早由 Orca 论文系统提出）：**为什么非要等整批所有请求都吐完 <code>&lt;EOS&gt;</code> 才重新组批？模型本来就是一个 token 一步地往前算的！**

**Continuous Batching（连续批处理）**把调度时钟从「整条请求完成」下沉到**每一次解码迭代（iteration-level scheduling）**：

- 每跑完 1 个 token 生成步，调度器立刻检查：谁吐出了结束符？
- 只要某条序列结束，立刻把它的结果返回用户、释放槽位，并在**下一个迭代**直接把排队队列里的新请求塞进空位。
- 就像原文举的**流水线**比喻：不等整排工位全部完工才换下一批工件，哪个工位空了立刻补件，GPU 槽位占用率接近 100%。

各主流引擎名字略有不同，但本质完全一致：vLLM / SGLang / MAX 叫 **Continuous Batching**，NVIDIA TensorRT-LLM 叫 **In-flight Batching**，LMDeploy 叫 **Persistent Batching**。而它之所以能落地，背后离不开下一篇的 **PagedAttention**——因为每条序列随时进出、长度千差万别，显存管理器必须支持动态非连续分配。`,
      viz: {
        type: "svg",
        title: "三代批处理槽位对比：静态批 vs 动态批 vs 连续批（同 6 条请求）",
        sub: "蓝色代表有效计算，虚线灰块代表「短等长」的空转浪费；连续批在单步结束瞬间立刻插补新请求。",
        svg: `<svg viewBox="0 0 640 278" role="img" aria-label="静态批处理、动态批处理与连续批处理的时间线槽位对比图">
  <text x="18" y="26" font-size="12" font-weight="600" fill="var(--fig-bad)">① Static Batching（固定 B=3，凑满才走 + 全批等最长）</text>
  <text x="18" y="47" font-size="11" fill="var(--fig-muted)">槽 1</text>
  <rect x="52" y="34" width="60" height="17" rx="3" fill="var(--fig-a)"/>
  <text x="82" y="46" text-anchor="middle" font-size="11" fill="var(--surface)">A (短)</text>
  <rect x="114" y="34" width="166" height="17" rx="3" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>
  <text x="197" y="46" text-anchor="middle" font-size="11" fill="var(--fig-bad)">空转陪跑</text>
  <rect x="286" y="34" width="110" height="17" rx="3" fill="var(--fig-c)"/>
  <text x="341" y="46" text-anchor="middle" font-size="11" fill="var(--surface)">D (中)</text>
  <rect x="398" y="34" width="90" height="17" rx="3" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>

  <text x="18" y="69" font-size="11" fill="var(--fig-muted)">槽 2</text>
  <rect x="52" y="56" width="228" height="17" rx="3" fill="var(--fig-a)"/>
  <text x="166" y="68" text-anchor="middle" font-size="11" fill="var(--surface)">B (超长输出，锁死第一批)</text>
  <rect x="286" y="56" width="54" height="17" rx="3" fill="var(--fig-c)"/>
  <text x="313" y="68" text-anchor="middle" font-size="11" fill="var(--surface)">E</text>
  <rect x="342" y="56" width="146" height="17" rx="3" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>

  <text x="18" y="91" font-size="11" fill="var(--fig-muted)">槽 3</text>
  <rect x="52" y="78" width="90" height="17" rx="3" fill="var(--fig-a)"/>
  <text x="97" y="90" text-anchor="middle" font-size="11" fill="var(--surface)">C (中)</text>
  <rect x="144" y="78" width="136" height="17" rx="3" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>
  <rect x="286" y="78" width="202" height="17" rx="3" fill="var(--fig-c)"/>
  <text x="387" y="90" text-anchor="middle" font-size="11" fill="var(--surface)">F (长输出，锁死第二批)</text>
  <line x1="283" y1="30" x2="283" y2="98" stroke="var(--fig-warn)" stroke-width="1.5" stroke-dasharray="3 2"/>
  <text x="504" y="68" font-size="11.5" font-weight="600" fill="var(--fig-bad)">总耗时 436 步</text>

  <text x="18" y="124" font-size="12" font-weight="600" fill="var(--fig-warn)">② Dynamic Batching（到点发车少等客，但仍整批同退）</text>
  <text x="18" y="145" font-size="11" fill="var(--fig-muted)">槽 1</text>
  <rect x="52" y="132" width="60" height="17" rx="3" fill="var(--fig-a)"/>
  <text x="82" y="144" text-anchor="middle" font-size="11" fill="var(--surface)">A</text>
  <rect x="114" y="132" width="166" height="17" rx="3" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <rect x="286" y="132" width="90" height="17" rx="3" fill="var(--fig-c)"/>
  <text x="331" y="144" text-anchor="middle" font-size="11" fill="var(--surface)">C</text>
  <rect x="378" y="132" width="110" height="17" rx="3" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="18" y="167" font-size="11" fill="var(--fig-muted)">槽 2</text>
  <rect x="52" y="154" width="228" height="17" rx="3" fill="var(--fig-a)"/>
  <text x="166" y="166" text-anchor="middle" font-size="11" fill="var(--surface)">B (先到先发 2 条，仍拖死槽 1)</text>
  <rect x="286" y="154" width="202" height="17" rx="3" fill="var(--fig-c)"/>
  <text x="387" y="166" text-anchor="middle" font-size="11" fill="var(--surface)">F (与 C/D/E 凑满再跑)</text>
  <text x="504" y="158" font-size="11.5" font-weight="600" fill="var(--fig-warn)">仍有大片尾空槽</text>

  <text x="18" y="200" font-size="12" font-weight="600" fill="var(--fig-good)">③ Continuous Batching（迭代级调度：谁结束谁立刻补位）</text>
  <text x="18" y="221" font-size="11" fill="var(--fig-muted)">槽 1</text>
  <rect x="52" y="208" width="60" height="17" rx="3" fill="var(--fig-good)"/>
  <text x="82" y="220" text-anchor="middle" font-size="11" fill="var(--surface)">A</text>
  <rect x="115" y="208" width="110" height="17" rx="3" fill="var(--fig-good)"/>
  <text x="170" y="220" text-anchor="middle" font-size="11" fill="var(--surface)">D (立即顶上)</text>
  <rect x="228" y="208" width="54" height="17" rx="3" fill="var(--fig-good)"/>
  <text x="255" y="220" text-anchor="middle" font-size="11" fill="var(--surface)">E</text>

  <text x="18" y="243" font-size="11" fill="var(--fig-muted)">槽 2</text>
  <rect x="52" y="230" width="228" height="17" rx="3" fill="var(--fig-good)"/>
  <text x="166" y="242" text-anchor="middle" font-size="11" fill="var(--surface)">B (长序列不停歇)</text>

  <text x="18" y="265" font-size="11" fill="var(--fig-muted)">槽 3</text>
  <rect x="52" y="252" width="90" height="17" rx="3" fill="var(--fig-good)"/>
  <text x="97" y="264" text-anchor="middle" font-size="11" fill="var(--surface)">C</text>
  <rect x="145" y="252" width="202" height="17" rx="3" fill="var(--fig-good)"/>
  <text x="246" y="264" text-anchor="middle" font-size="11" fill="var(--surface)">F (空槽瞬间接棒)</text>
  <text x="366" y="245" font-size="12" font-weight="600" fill="var(--fig-good)">总耗时缩至 295 步（槽位几乎零空转！）</text>
</svg>`,
        caption: "Anyscale 基准曾记录 Continuous Batching 带来高达 23× 吞吐提升的同时还压低了 P50 延迟——原因就藏在这张图消失的虚线空槽里。"
      },
      readTip: "结合左侧 Figure 3（Anyscale 7 序列图）看「S1 刚吐完立刻换 S5 进场」的瞬间，那就是迭代级调度的精髓。",
      pitfall: "连续批处理解决了「不同输出长度互等」的问题，但它立刻撞上了下一个更隐蔽的调度冲突——当新补位进来的请求带着 8K token 的长 Prompt 需要做 Prefill 时，正在跑 Decode 的老请求会被整整冻住一大截！"
    },
    {
      anchor: "Chunked prefill",
      title: "破案第 4 步（v3 分块预填充）：把长 Prefill 切碎捎带 Decode，消灭流式停顿",
      badge: "OSTEP 破案 · v3 终极补丁",
      md: String.raw`当 Continuous Batching 里新来一条 8192 token 的长 Prompt 时，调度器面临两难：
- **一口气跑完整个 Prefill**：新用户的 TTFT 最低，但这一步可能耗时 250 ms，同卡正在流式吐字的 30 个老用户集体卡顿 250 ms，**ITL（字间延迟）瞬间飙出尖刺**。
- **彻底等老用户吐完再做 Prefill**：新用户 TTFT 饿死。

**Chunked Prefill（分块预填充）**给出了绝妙的拆解：把 8192 token 的 Prompt 按单步 token 预算切成多块（比如每块 1024 或 2048 token），每次迭代把「**1 个 Prefill 块 + 全部在跑请求的 Decode token**」打包进同一个混合批一起算！

1. **为什么数学上 100% 等价无损？**
   因果注意力中，第 2 块 token 只需要 attend 第 1 块写进 KV Cache 的历史状态和自己块内前面的 token，结果与整段一次性前向完全一致，只在最后一块算完时吐出首字。
2. **SARATHI 论文的黄金洞察——Decode-Maximal Batching**：
   纯 Decode 批吃不满算力，纯 Prefill 批会卡死老用户；把它们混在一起时，**Prefill 块把 GPU 算力屋顶吃满，正在解码的几十个单 token 几乎是「免费搭顺风车」**，顺带把流水线并行（PP）里的气泡也压平了。
3. **三大框架调参对照（原文 Tabs 核心参数）**：
   - **MAX**：<code>--enable-chunked-prefill</code> + <code>--max-batch-input-tokens 8192</code> + <code>--chunked-prefill-min-chunk-size 512</code>
   - **vLLM**：<code>--enable-chunked-prefill</code> + <code>--max-num-batched-tokens 8192</code>（单步总 token 上限，同时框住 Prefill 块与 Decode）
   - **SGLang**：<code>--chunked-prefill-size 8192</code>（设为 <code>-1</code> 关闭）`,
      viz: {
        type: "widget",
        widget: "W4",
        title: "互动调参 · Chunked Prefill 块大小 vs TTFT / ITL 权衡",
        sub: "把「块大小」往左拧，老用户 ITL 极其顺滑但新用户 TTFT 变长；往右拧，TTFT 更快但老用户每字卡顿变重。注意观察在跑请求数增多时的挤压效应。",
        caption: "对应左侧原文的 ChunkedPrefillVisualizer：没有放之四海皆准的魔数，块大小本质是业务在 TTFT 与 ITL 之间的预算切刀。"
      },
      readTip: "重点看原文最后三条调参原则——特别是第三条：为什么 chunk 太小不仅增加调度次数，还会触发额外的 KV Cache 重复读取开销。",
      pitfall: "别把 chunk size 无脑设得很小（如 128）！处理第 k 块时，注意力算子必须从 HBM 把前面 k−1 块的 KV Cache 全部重新读一遍。切 32 块意味着前面的 KV 被反复读了 O(C²) 次，算力利用率和 TTFT 会双双暴跌。"
    },
    {
      anchor: "FAQs",
      title: "底层数据结构揭秘：为什么 Padding 浪费惊人，引擎都转向 Ragged Tensors？",
      badge: "底层支撑 · 数据布局",
      md: String.raw`最后两则 FAQ 回答了一个常被忽略的工程细节：前面说要把不同长度的请求装进同一个 Batch 送进 GPU，但标准矩阵/张量要求**矩形对齐**，长短不一怎么拼？

1. **老派做法：Padding Tokens（补零对齐）**
   直接拿原文里的真实例子算一笔账：一批 4 条请求的真实长度是 <code>[1024, 1000, 50, 20]</code>。
   - 若补齐到矩形 <code>[4, 1024]</code>，总槽位 $= 4096$ 个 token，但有效 token 只有 $1024+1000+50+20 = 2094$ 个——**整整 48.9% 全是毫无意义的 <code>&lt;pad&gt;</code> 占位符**！
   - 对那条 20 token 的短请求来说，**98% 的显存与线性层计算都在给空气打工**（Attention Mask 只保证它不影响最终数学结果，却救不回白算的 GEMM 和白占的显存）。

2. **现代解法：Ragged Tensors（不规则 / 紧致展平张量）**
   把批里所有请求的真实 token 首尾相连压成一条 1D 紧致序列（长度就是 <code>2094</code>，**0 个 Padding**！），额外附带极小的元数据数组记录每条序列的起止偏移 <code>cu_seqlens = [0, 1024, 2024, 2074, 2094]</code> 以及各自的 KV 物理块表。
   - 线性投影（QKV / FFN）直接对 <code>[2094, hidden]</code> 做一次紧致矩阵乘，零浪费；
   - FlashAttention / PagedAttention 内核读取 <code>cu_seqlens</code> 与块表，在算子内部精准隔离各条序列的注意力边界。

这就是 Continuous Batching + Chunked Prefill 能在一次前向里同时混跑 1 条 512-token Prefill 块与 32 条 1-token Decode 的底层张量魔法。`,
      readTip: "左侧的 [1024, 1000, 50, 20] 例子极好记——下次见到 FlashAttention 的 varlen（变长）接口或 vLLM 的 input_ids 变成一维数组时，你就知道它就是 Ragged Tensor。",
      pitfall: "很多自己写 PyTorch 推理脚本的同学随手调用 tokenizer(..., padding=True) 然后测吞吐，结果把一半算力烧在了 PAD 上，测出来的吞吐与生产引擎差了数倍。"
    }
  ],
  checks: [
    {
      q: "为什么 Dynamic Batching 已经用了超时发车窗口，在 LLM 场景下吞吐依然远不如 Continuous Batching？",
      a: String.raw`Dynamic Batching 只优化了「发车前等待」，但一旦启动仍是**请求级批处理**——整批必须等到最长的那条序列生成完毕才能一起退出，已完成的短序列槽位持续空转；而 Continuous Batching 在**每个解码迭代**都会移出已完成请求并立刻补入新请求。`
    },
    {
      q: "Chunked Prefill 把一个 8K Prompt 切成 4 个 2K 块分步计算，为什么不会改变最终生成的数学结果？块是不是切得越小越好？",
      a: String.raw`因为因果注意力里每个 token 只看它自己和之前的 token，后续 chunk 只需从 KV Cache 读取前面已算 chunk 的 K/V，与整段一次算数学等价。但块**不是越小越好**：切得过碎除了拉长 TTFT 和调度开销，还会导致后续每个 chunk 反复从 HBM 重读前面所有块的 KV Cache，造成严重的带宽放大浪费。`
    },
    {
      q: "Ragged Tensor 相比 Padding + Attention Mask 省掉了哪两笔开销？",
      a: String.raw`Attention Mask 只能阻止 Padding 污染注意力分数，却无法省掉 Padding 位置在 QKV/FFN 线性层里消耗的**无效 FLOPs** 与激活/KV **无效显存**；Ragged Tensor 把真实 token 紧致拼接并配合 <code>cu_seqlens</code> 元数据，把这两笔开销一起归零。`
    }
  ]
});
