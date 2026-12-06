window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/data-tensor-pipeline-expert-hybrid-parallelism.md", {
  title: "五种多卡并行演进：从单卡 OOM 到 Hybrid 混合切分",
  enTitle: "Data, tensor, pipeline, expert and hybrid parallelisms",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 14,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "副模型 · Diátaxis 选型决策台",
  modelWhy: "并行策略不是五张孤立的概念卡片，而是工程师面对同一台机器的显存墙、延迟墙、互联墙和 MoE 稀疏性时，从单卡出发一步步长出来的五代演进版本；看清每一代省了什么、又把代价挪去了哪里，才不会盲目把 TP 拉满。",
  tldr: String.raw`多卡并行的本质是拿「显存冗余、卡间通信、流水气泡」三者换「装得下大模型、压低单请求延迟、拉高集群吞吐」：先问**单卡量化后能不能放得下**（放得下优先 DP），放不下再按**互联带宽与架构**决定切层内矩阵（TP）、切层间流水（PP）还是切 MoE 专家（EP），最终在 8 卡节点上往往要靠 **Hybrid（如 TP×DP）** 平衡通信开销与 KV Cache 剩余显存。`,
  crux: String.raw`把 **Llama 3.1 405B（FP8 权重约 405 GB）** 或 **Llama 3.3 70B（BF16 权重约 140 GB）** 放到一台 8×80 GB H100 节点上：单卡装不下时，切法选错会导致卡间通信吃掉一半算力，或者把 KV 空间挤干让 Prefix Caching 形同虚设。下面从 ` + "`v1`" + String.raw` 演进到 ` + "`v5`" + String.raw`，看每一步机器是怎么长出来的。`,
  related: [
    { href: "ch/12-parallelism.html", label: "第 12 章 · 多卡并行与通信边界" },
    { href: "ch/03-memory.html", label: "第 3 章 · 显存账本与 KV 空间" },
    { href: "ch/08-quantization.html", label: "第 8 章 · 先量化再切多卡" }
  ],
  glossary: [
    { en: "Data Parallelism (DP)", zh: "数据并行", hint: "每份副本完整复制模型权重，靠路由器把不同请求或微批分摊到多份副本上扩吞吐" },
    { en: "Tensor Parallelism (TP)", zh: "张量并行", hint: "把每一层内的权重矩阵切片分到多张卡，同算一个请求并在每层内做集体通信汇合" },
    { en: "All-Reduce / All-Gather", zh: "规约 / 聚合通信", hint: "TP 在每层注意力与 MLP 结束后必须执行的多卡同步原语，直接决定卡间通信墙" },
    { en: "Pipeline Bubble", zh: "流水线气泡", hint: "PP 中下游阶段空等上游激活、以及批次首尾排空时产生的 GPU 空转时间" },
    { en: "Expert Parallelism (EP)", zh: "专家并行", hint: "MoE 专属并行：把不同专家完整放到不同卡上，用 All-to-All 把 token 送去对应专家" },
    { en: "Hybrid Parallelism", zh: "混合并行", hint: "在节点内和跨节点组合多种并行维度（如 TP=4×DP=2），同时兼顾显存、KV 余量与通信" }
  ],
  heroViz: {
    type: "widget",
    widget: "W7",
    title: "核心边界探针：TP 并不是卡数越多越快",
    sub: "拖动前馈维度 F、批 token 数 B 和带宽比 β = 显存带宽 / 卡间带宽，观察 TP 吞吐拐点为何会在高 B 或低带宽（PCIe/跨节点）下迅速坍塌。",
    caption: "记住这条物理底线：权重搬运被 Y 张卡分摊，但 All-Reduce 通信量不被分摊；当 Y > F / (B·β) 时，多加的 TP 卡全在等网络。"
  },
  sections: [
    {
      anchor: "Data parallelism",
      title: "v1 · 数据并行 (DP)：单卡塞得下时，水平复制扩吞吐与隔离故障",
      badge: "演进 v1 · 吞吐与容灾基线",
      md: String.raw`当模型在单卡（或单个多卡副本）上已经放得下时，最干净的扩容方式不是把模型切碎，而是**原样复制多份副本（Replica）**，用前端路由器把请求分别送往不同副本。

用一组具体数字看懂 DP 的账本：
- 假设部署 **Llama 3.1 8B（FP16 权重 16 GB）** 在 8 张 80 GB H100 上，直接开 ` + "`DP=8`" + String.raw`：
  - **零卡间同步**：每个请求只待在一张卡内跑完，没有跨卡 All-Reduce 延迟。
  - **吞吐近似线性扩展**：8 个副本并发处理不同请求（离线场景也可把大 Batch 拆成 Microbatch 分发），总吞吐接近单卡的 $8\times$。
  - **天然故障隔离边界（Failure Boundary）**：健康检查发现某张卡宕机，路由器摘除该副本即可继续服务（代价是该副本上在途请求与本地 KV Cache 丢失，且剩余副本要有余量接住流量）。

但 DP 的**两堵硬墙**立刻迫使我们进入 v2：
1. **压不低单请求计算延迟**：单个请求仍由单个副本独自算完，卡再多 TTFT/ITL 也不会凭空变快。
2. **显存完全冗余复制**：每份副本都要存完整权重和独立 KV Cache。换到 **Llama 3.1 405B（FP8 权重约 405 GB）**，单张 80 GB 卡连启动都 OOM，纯 DP 无能为力。`,
      readTip: "精读左文时注意最后两段：原文把 DP 与推理路由（请求长度差异导致副本忙闲不均）直接串联，说明 DP 扩容后瓶颈很快会转移到路由策略。",
      pitfall: "不要误以为 DP=8 只能是 8 张单卡——原文明确指出一个 DP 副本内部本身就可以是 TP=4 或 PP=4 的多卡组；另外多副本会导致本地 Prefix Cache 分散，没有 KV-Aware 路由时多轮对话命中率会跌到 1/N。"
    },
    {
      anchor: "Tensor parallelism",
      title: "v2 · 张量并行 (TP)：切开每一层矩阵，突破单卡显存墙并压低单请求延迟",
      badge: "演进 v2 · 层内切片",
      md: String.raw`当单卡连权重都装不下（如原文举的 **Llama 3.1 405B FP8 需约 405 GB 权重**，还没算 KV Cache 和运行时开销），或者单请求延迟死活达不到 SLO 时，就得把**每一层内部的权重矩阵**切开，让多张卡合力算完同一个请求。

**为什么 TP 能同时省显存又降延迟？**
- 在每一层的矩阵乘法（Attention QKV/O 投影、MLP Up/Gate/Down 投影）中，每张卡只持有 $1/Y$ 的权重切片，只算局部结果。
- 搬运权重的显存时间被 $Y$ 张卡分摊：$T_{\text{hbm}} = \dfrac{2DF}{Y \cdot W_{\text{hbm}}}$，因此 Decode 单步权重加载变快，同时每张卡腾出更多显存给 KV Cache。

**代价挪去了哪里？——每层都要做集体通信！**
每算完一次分片矩阵乘，各卡必须通过 **All-Reduce** 或 **All-Gather** 把中间激活汇合，才能进入下一层。这部分跨卡通信量**不会**随着卡数 $Y$ 变大而分摊：
$$T_{\text{ici}} = \frac{2BD}{W_{\text{ici}}}, \qquad \text{通信撞墙边界：} Y > \frac{F}{B \cdot \beta} \quad \left(\beta = \frac{W_{\text{hbm}}}{W_{\text{ici}}}\right)$$

这就解释了原文强调的三条铁律：
1. **互联决定生死**：TP 强依赖节点内高带宽互联（如 **NVLink**）；一旦跨节点走以太网或普通集群网络，通信延迟会瞬间成为主导瓶颈。
2. **卡数受注意力头数整除约束**：TP 度数通常必须整除 Attention 头数（GQA 下更要盯紧 KV 头数，如 8 个 KV 头就很难自然切到 TP=16）。
3. **先量化再切 TP**：能靠 FP8/INT4 量化塞进单卡（或更小 TP 组），就别盲目多切一刀，因为 TP 很少给出线性加速。`,
      readTip: "对照顶部 W7 互动图和左文 Figure 2 一起读：原文明确提醒「上 TP 之前先检查量化后单卡能不能装得下」，这句话能帮团队省掉一半冤枉卡钱。",
      pitfall: "很多新手为了追求极致低 TTFT 在 8 卡节点上对 70B FP8 无脑开 TP=8，但高并发大 Batch 时 B 增大让上界 F/(B·β) 急剧缩小，跨卡 All-Reduce 反而把总吞吐拖得比 TP=2×DP=4 更低。"
    },
    {
      anchor: "Pipeline parallelism",
      title: "v3 · 流水线并行 (PP)：按层切流水，省通信频次换「气泡」与单请求延迟",
      badge: "演进 v3 · 层间流水",
      md: String.raw`如果机器之间没有 NVLink（例如跨多台低带宽节点部署超大模型），TP 每层同步两次的通信代价会把系统彻底拖死。**流水线并行（PP）** 换了一把切刀：不再切层内矩阵，而是把连续的 Transformer 层切成 $P$ 个顺序阶段（Stage），每张卡负责 $1/P$ 的层数。

**它省了什么？**
- 阶段内部所有层全部本地算完，**只在阶段边界点对点（P2P）发一次激活张量给下一张卡**。
- 通信频次从「每层 2 次集体规约」骤降为「每个阶段 1 次点对点传输」，对跨节点低带宽互联宽容得多。

**新暴露的瓶颈：流水线气泡（Pipeline Bubble）与不降延迟**
- 如果一次只送 1 个请求进来，4 张卡里永远有 3 张在干等，利用率只有 $25\%$。
- 解决办法是把请求拆成 $M$ 个 **Microbatch** 连续灌进流水线（GPipe 思路），让 Stage 1 算第 2 批时 Stage 2 同步算第 1 批；但批次启动（填充）和结束（排空）仍有无法消除的空转，理想气泡占比约为：
$$\text{Bubble 比例} \approx \frac{P - 1}{M + P - 1}$$
代两个具体数就秒懂：4 阶段流水线（$P=4$）若只有 $M=4$ 个微批，气泡高达 $\frac{3}{7} \approx 43\%$；拉到 $M=16$ 才能压到 $\frac{3}{19} \approx 15.8\%$。
- **单请求延迟不仅不降，反而略增**：每个请求仍要老老实实顺序走完所有层，还要多付几次跨卡激活传输耗时。`,
      viz: {
        type: "svg",
        title: "4 阶段流水线并行（PP=4）与微批填充气泡示意",
        sub: "微批数量 M 越大，中间稳态满载段越长，首尾气泡占比越小；但若某阶段耗时偏慢，下游所有阶段都会被连带拉出新气泡。",
        svg: `<svg viewBox="0 0 640 236" role="img" aria-label="4阶段流水线并行微批调度与气泡示意图">
  <rect x="16" y="16" width="608" height="204" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="38" font-size="12" font-weight="600" fill="var(--fig-ink)">时间推进 →（每个格子 = 1 个 Stage 处理 1 个 Microbatch）</text>
  <line x1="94" y1="48" x2="606" y2="48" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="32" y="76" font-size="12" font-weight="600" fill="var(--fig-ink)">GPU 0</text>
  <text x="32" y="90" font-size="11" fill="var(--fig-muted)">L1–L20</text>
  <text x="32" y="118" font-size="12" font-weight="600" fill="var(--fig-ink)">GPU 1</text>
  <text x="32" y="132" font-size="11" fill="var(--fig-muted)">L21–L40</text>
  <text x="32" y="160" font-size="12" font-weight="600" fill="var(--fig-ink)">GPU 2</text>
  <text x="32" y="174" font-size="11" fill="var(--fig-muted)">L41–L60</text>
  <text x="32" y="202" font-size="12" font-weight="600" fill="var(--fig-ink)">GPU 3</text>
  <text x="32" y="214" font-size="11" fill="var(--fig-muted)">L61–L80</text>

  <!-- GPU 0: MB1..MB5 then bubbles -->
  <rect x="96" y="58" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.9"/>
  <text x="125" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 1</text>
  <rect x="158" y="58" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.78"/>
  <text x="187" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 2</text>
  <rect x="220" y="58" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.66"/>
  <text x="249" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 3</text>
  <rect x="282" y="58" width="58" height="32" rx="5" fill="var(--fig-c)" opacity="0.85"/>
  <text x="311" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 4</text>
  <rect x="344" y="58" width="58" height="32" rx="5" fill="var(--fig-good)" opacity="0.85"/>
  <text x="373" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 5</text>
  <rect x="406" y="58" width="194" height="32" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="503" y="78" text-anchor="middle" font-size="11" fill="var(--fig-warn)">排空气泡（空闲）</text>

  <!-- GPU 1: 1 bubble, MB1..MB5, 2 bubbles -->
  <rect x="96" y="100" width="58" height="32" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="125" y="120" text-anchor="middle" font-size="11" fill="var(--fig-warn)">气泡</text>
  <rect x="158" y="100" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.9"/>
  <text x="187" y="120" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 1</text>
  <rect x="220" y="100" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.78"/>
  <text x="249" y="120" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 2</text>
  <rect x="282" y="100" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.66"/>
  <text x="311" y="120" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 3</text>
  <rect x="344" y="100" width="58" height="32" rx="5" fill="var(--fig-c)" opacity="0.85"/>
  <text x="373" y="120" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 4</text>
  <rect x="406" y="100" width="58" height="32" rx="5" fill="var(--fig-good)" opacity="0.85"/>
  <text x="435" y="120" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 5</text>
  <rect x="468" y="100" width="132" height="32" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="534" y="120" text-anchor="middle" font-size="11" fill="var(--fig-warn)">排空气泡</text>

  <!-- GPU 2: 2 bubbles, MB1..MB5, 1 bubble -->
  <rect x="96" y="142" width="120" height="32" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="156" y="162" text-anchor="middle" font-size="11" fill="var(--fig-warn)">填充气泡</text>
  <rect x="220" y="142" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.9"/>
  <text x="249" y="162" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 1</text>
  <rect x="282" y="142" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.78"/>
  <text x="311" y="162" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 2</text>
  <rect x="344" y="142" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.66"/>
  <text x="373" y="162" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 3</text>
  <rect x="406" y="142" width="58" height="32" rx="5" fill="var(--fig-c)" opacity="0.85"/>
  <text x="435" y="162" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 4</text>
  <rect x="468" y="142" width="58" height="32" rx="5" fill="var(--fig-good)" opacity="0.85"/>
  <text x="497" y="162" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 5</text>
  <rect x="530" y="142" width="70" height="32" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="565" y="162" text-anchor="middle" font-size="11" fill="var(--fig-warn)">气泡</text>

  <!-- GPU 3: 3 bubbles, MB1..MB5 -->
  <rect x="96" y="184" width="182" height="32" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="187" y="204" text-anchor="middle" font-size="11" fill="var(--fig-warn)">填充气泡（空等上游）</text>
  <rect x="282" y="184" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.9"/>
  <text x="311" y="204" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 1</text>
  <rect x="344" y="184" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.78"/>
  <text x="373" y="204" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 2</text>
  <rect x="406" y="184" width="58" height="32" rx="5" fill="var(--fig-a)" opacity="0.66"/>
  <text x="435" y="204" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 3</text>
  <rect x="468" y="184" width="58" height="32" rx="5" fill="var(--fig-c)" opacity="0.85"/>
  <text x="497" y="204" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 4</text>
  <rect x="530" y="184" width="70" height="32" rx="5" fill="var(--fig-good)" opacity="0.85"/>
  <text x="565" y="204" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">MB 5</text>
</svg>`,
        caption: "P=4、M=5 时总 32 个时间槽里有 12 个气泡（37.5% 空转）；只有并发微批持续涌入，中间稳态满载期才能摊薄气泡。"
      },
      readTip: "留意原文关于 Stage 切分的一句经验之谈：划界时要平衡「执行时间 + 显存占用」，而不仅是按层数均分——因为首尾层还要背 Embedding 和大词表 LM Head。",
      pitfall: "低并发在线交互场景（比如同时只有 1–2 个用户）千万别用 PP 代替 TP：没有足够微批填满流水线时，PP 既不降延迟又白白浪费 75% 算力。"
    },
    {
      anchor: "Expert parallelism",
      title: "v4 · 专家并行 (EP)：MoE 专属切法，让每张卡完整托管部分专家",
      badge: "演进 v4 · 稀疏架构专精",
      md: String.raw`来到 **DeepSeek-V3 / Mixtral** 这类 Mixture of Experts（MoE）大模型，总参数量动辄数百 B，但每个 token 实际只激活其中极少数专家（例如 256 个专家里只选 Top-8）。

如果硬套 Dense 模型的 TP 去切 MoE：
- TP 会把**每一个专家**本来就不算大的权重矩阵再切 8 刀分到 8 张卡上，结果每张卡都在算极瘦小的矩阵乘法（Tensor Core 吃不饱），算完还得全员做 All-Reduce。

**EP（Expert Parallelism）换了更顺应稀疏结构的分工方式**：
- **不切单个专家，而是切专家集合**：每张卡完整保存一部分专家的权重（例如 8 张卡上每张卡托管 32 个完整专家）。
- **按路由分发 token**：Router 选出每个 token 该去哪几个专家后，通过 **All-to-All** 通信把 token 发送到持有对应专家的 GPU，本地大块矩阵算完再发回汇总。
- 既避免了所有卡重复存全部专家的显存灾难，又让每个专家内部的 GEMM 保持饱满形状，显著提升 GPU 计算效率。`,
      readTip: "对比左文 Figure 5 与 Figure 2：把握一句核心区分——TP 是「每个专家被切碎到所有卡」，EP 是「每张卡完整持有部分专家」。",
      pitfall: "EP 最隐蔽的线上陷阱是「热点专家负载不均（Load Imbalance）」：如果某批业务流量刚好扎堆路由到 GPU 2 上的几个热门专家，其余 7 张卡就会在 All-to-All 同步点干等最慢的那张卡。"
    },
    {
      anchor: "Hybrid parallelism",
      title: "v5 · 混合并行 (Hybrid)：在 8 卡上选 TP=4×DP=2 还是 TP=2×DP=4？",
      badge: "演进 v5 · 生产终局权衡",
      md: String.raw`真实生产集群很少只用单一维度，通常是在**节点内做 TP/EP、跨副本做 DP、跨低带宽节点做 PP**。原文用 Figures 6 和 7 抛出了 8 卡节点上最经典的真实抉择：

假设你有一台 **8×80 GB H100** 节点，要部署一个 **70B BF16（权重 140 GB）** 模型，以下两种 8 卡切法都能跑起来，账本却截然不同：

| 配置方案 | 单卡权重显存 | 单卡留给 KV Cache 的余量 | 跨卡通信频次 | 适用倾向 |
| :--- | :---: | :---: | :---: | :--- |
| **TP=4 × DP=2**（图 6） | $140 / 4 = 35\text{ GB}$ | 约 **40 GB/卡**（宽松！） | 每层 4 卡 All-Reduce（偏高） | 长上下文、重 Prefix Caching、严 TTFT/ITL 延迟目标 |
| **TP=2 × DP=4**（图 7） | $140 / 2 = 70\text{ GB}$ | 仅约 **6 GB/卡**（告急！） | 每层 2 卡 All-Reduce（较低） | 短上下文、高并发吞吐优先（但需防 KV 爆满驱逐） |

**这就是原文指出的反直觉 Catch**：缩小 TP、扩大 DP 确实减少了跨卡通信，看似能提速；但权重挤占了单卡绝大部分显存，把 **KV Cache 和 Prefix Caching** 的生存空间压榨殆尽，长上下文一来就会频繁触发抢占/重算，反而把吞吐拖垮！`,
      viz: {
        type: "svg",
        title: "DP / TP / PP / EP 四种核心并行切分维度与通信模式全景对比",
        sub: "一眼看清四种切刀各自「切什么、每卡存什么、用什么通信、吃哪种硬件互联」，Hybrid 正是它们的正交组合。",
        svg: `<svg viewBox="0 0 640 312" role="img" aria-label="DP TP PP EP 四种并行切分维度与通信模式全景对比图">
  <defs>
    <marker id="par-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-ink)"/>
    </marker>
    <marker id="par-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
    <marker id="par-arr-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-c)"/>
    </marker>
  </defs>

  <!-- Card 1: DP -->
  <rect x="16" y="16" width="296" height="134" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="30" y="38" font-size="13" font-weight="600" fill="var(--fig-good)">1. 数据并行 (DP) · 切请求/批次</text>
  <rect x="30" y="50" width="116" height="46" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="88" y="69" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 0 · 完整模型</text>
  <text x="88" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Req A / Req C</text>
  <rect x="182" y="50" width="116" height="46" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="240" y="69" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 1 · 完整模型</text>
  <text x="240" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Req B / Req D</text>
  <text x="164" y="77" text-anchor="middle" font-size="11" fill="var(--fig-muted)">无同步</text>
  <text x="30" y="116" font-size="11" fill="var(--fig-ink)">通信：仅前置 Router 分发（零卡间同步）</text>
  <text x="30" y="135" font-size="11" fill="var(--fig-muted)">代价：权重与 KV 全量复制；不降单请求延迟</text>

  <!-- Card 2: TP -->
  <rect x="328" y="16" width="296" height="134" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="342" y="38" font-size="13" font-weight="600" fill="var(--fig-a)">2. 张量并行 (TP) · 切每层权重矩阵</text>
  <rect x="342" y="50" width="108" height="46" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="396" y="69" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 0 · 每层左半</text>
  <text x="396" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">1/Y 权重 + 头</text>
  <rect x="502" y="50" width="108" height="46" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="556" y="69" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 1 · 每层右半</text>
  <text x="556" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">1/Y 权重 + 头</text>
  <line x1="454" y1="73" x2="498" y2="73" stroke="var(--fig-a)" stroke-width="1.8" marker-start="url(#par-arr-a)" marker-end="url(#par-arr-a)"/>
  <text x="476" y="64" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">AR</text>
  <text x="342" y="116" font-size="11" fill="var(--fig-ink)">通信：每层 All-Reduce / All-Gather（高频）</text>
  <text x="342" y="135" font-size="11" fill="var(--fig-muted)">要求：同机 NVLink 高带宽 + 整除注意力头数</text>

  <!-- Card 3: PP -->
  <rect x="16" y="162" width="296" height="134" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="30" y="184" font-size="13" font-weight="600" fill="var(--fig-warn)">3. 流水线并行 (PP) · 按连续层切阶段</text>
  <rect x="30" y="196" width="108" height="46" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="84" y="215" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 0 · Stage 0</text>
  <text x="84" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Layers 1 – 40</text>
  <rect x="190" y="196" width="108" height="46" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="244" y="215" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 1 · Stage 1</text>
  <text x="244" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Layers 41 – 80</text>
  <line x1="142" y1="219" x2="186" y2="219" stroke="var(--fig-ink)" stroke-width="1.8" marker-end="url(#par-arr)"/>
  <text x="164" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">P2P</text>
  <text x="30" y="262" font-size="11" fill="var(--fig-ink)">通信：仅阶段边界 P2P 传激活（低频）</text>
  <text x="30" y="281" font-size="11" fill="var(--fig-muted)">代价：存在流水线气泡；适合跨节点大并发</text>

  <!-- Card 4: EP -->
  <rect x="328" y="162" width="296" height="134" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="342" y="184" font-size="13" font-weight="600" fill="var(--fig-c)">4. 专家并行 (EP) · 按 MoE 专家分卡</text>
  <rect x="342" y="196" width="108" height="46" rx="6" fill="var(--surface)" stroke="var(--fig-c)"/>
  <text x="396" y="215" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 0 · 专家 0–3</text>
  <text x="396" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">完整专家权重</text>
  <rect x="502" y="196" width="108" height="46" rx="6" fill="var(--surface)" stroke="var(--fig-c)"/>
  <text x="556" y="215" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 1 · 专家 4–7</text>
  <text x="556" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">完整专家权重</text>
  <line x1="454" y1="219" x2="498" y2="219" stroke="var(--fig-c)" stroke-width="1.8" marker-start="url(#par-arr-c)" marker-end="url(#par-arr-c)"/>
  <text x="476" y="210" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">A2A</text>
  <text x="342" y="262" font-size="11" fill="var(--fig-ink)">通信：Router 触发 All-to-All 分发与回收</text>
  <text x="342" y="281" font-size="11" fill="var(--fig-muted)">优势：免切碎小专家；需防热点专家偏斜</text>
</svg>`,
        caption: "工程口诀：先量权重 + KV 显存定下最小 TP/PP/EP 切法，再用剩余卡全部上 DP 换吞吐与高可用。"
      },
      readTip: "重点细读左文对比 Figure 6（TP=4, DP=2）与 Figure 7（TP=2, DP=4）的两段——那是全篇最贴近真实线上调优的干货。",
      pitfall: "不要把 TP 度数仅当成「能装下模型就行」的最小整数：KV Cache 余量过小会让并发批大小骤降，Prefix Cache 频繁失效，最终单卡吞吐反不如稍微提高一点 TP。"
    },
    {
      anchor: "How to configure parallelism",
      title: "落地实操：MAX / vLLM / SGLang 启动参数差异与 5 种并行选型决策台",
      badge: "Diátaxis · 参数查表与决策",
      md: String.raw`看清原理后，不同推理框架把并行开关暴露成了截然不同的命令行语义，直接照搬容易踩语法与行为暗坑：

| 框架 | 典型参数 | 关键实现差异（原文隐藏坑点） |
| :--- | :--- | :--- |
| **MAX** | ` + "`--devices`" + String.raw`, ` + "`--data-parallel-degree`" + String.raw`, ` + "`--ep-size`" + String.raw` | ` + "`--data-parallel-degree`" + String.raw` 目前只能填 ` + "`1`" + String.raw` 或总 GPU 数（暂不支持 8 卡上 ` + "`TP=4×DP=2`" + String.raw` 这种部分混布）；` + "`--ep-size`" + String.raw` 同理只支持 ` + "`1`" + String.raw` 或全卡数 |
| **vLLM** | ` + "`--tensor-parallel-size`" + String.raw`, ` + "`--data-parallel-size`" + String.raw`, ` + "`--enable-expert-parallel`" + String.raw` | **EP 是一个布尔开关而非度数**！打开后自动把 MoE 层路由覆盖在已声明的 ` + "`TP × DP`" + String.raw` 全部 GPU 上；不打开则退化为用 TP 切 MoE |
| **SGLang** | ` + "`--tp-size`" + String.raw`, ` + "`--dp-size`" + String.raw`, ` + "`--ep-size`" + String.raw` | 同时支持短参数和完整别名（` + "`--tensor-parallel-size`" + String.raw` 等），可灵活组合 8 卡布局 |

无论用哪个框架，记住原文的收尾忠告：**不要假设并行度数越高越快，务必拿真实输入/输出长度和并发压测每一种候选布局。**`,
      viz: {
        type: "decision",
        title: "5 种并行切法选型决策台",
        sub: "按你的模型规模、互联条件和 SLO 目标切换场景，看应该选哪一代切法、以及什么时候千万别这么选。",
        choices: [
          {
            label: "① 单卡装得下，要高吞吐",
            metrics: [
              { label: "首选策略", value: "Data Parallelism (DP)", tone: "good" },
              { label: "卡间通信", value: "零同步开销", tone: "good" },
              { label: "典型案例", value: "Llama-3.1-8B · DP=8", tone: "accent" }
            ],
            bars: [
              { label: "吞吐扩展效率", pct: 95, text: "近似线性", tone: "good" },
              { label: "单请求延迟改善", pct: 10, text: "无直接降低", tone: "warn" },
              { label: "故障隔离能力", pct: 92, text: "副本级隔离", tone: "good" }
            ],
            summary: String.raw`单卡放得下权重 + 充足 KV Cache 时，直接水平复制多副本（DP）拥有最高性价比，零 All-Reduce 损耗，还能靠路由摘除故障卡。`,
            recommend: String.raw`先验证 FP8/INT8 量化能否让模型缩进单卡；搭配 KV-Aware / Prefix-Aware 路由避免多轮对话跨副本击穿缓存。`,
            avoid: String.raw`单卡显存已逼近上限（KV 空间 < 15%）或单请求 TTFT/ITL 不达标时，别硬撑纯 DP，应先切 TP=2 再扩 DP。`
          },
          {
            label: "② 单卡装不下 / 极限低延迟",
            metrics: [
              { label: "首选策略", value: "Tensor Parallelism (TP)", tone: "accent" },
              { label: "互联硬前提", value: "同机 NVLink", tone: "warn" },
              { label: "典型案例", value: "70B TP=4 / 405B FP8 TP=8", tone: "accent" }
            ],
            bars: [
              { label: "单请求延迟加速", pct: 85, text: "显著降低", tone: "good" },
              { label: "通信敏感度", pct: 90, text: "极高（每层同步）", tone: "bad" },
              { label: "KV 显存释放", pct: 88, text: "权重均摊", tone: "good" }
            ],
            summary: String.raw`每层切分权重矩阵让多卡并行搬运权重并分摊显存，是唯一能直接把单个请求的 Decode 延迟打下来的经典切法。`,
            recommend: String.raw`限制在单个 NVLink 节点内（通常 TP=2/4/8），确认 TP 整除注意力 KV 头数，并用 W7 公式 $Y \le F/(B\cdot\beta)$ 检查是否撞通信墙。`,
            avoid: String.raw`跨节点以太网或 PCIe 弱互联机器上切高 TP——All-Reduce 延迟会吞掉全部算力收益。`
          },
          {
            label: "③ 跨节点低带宽 + 高并发批处理",
            metrics: [
              { label: "首选策略", value: "Pipeline Parallelism (PP)", tone: "warn" },
              { label: "通信模式", value: "阶段边界 P2P", tone: "good" },
              { label: "关键前提", value: "微批数 M ≫ 阶段数 P", tone: "warn" }
            ],
            bars: [
              { label: "跨节点宽容度", pct: 88, text: "通信频次低", tone: "good" },
              { label: "低并发利用率", pct: 25, text: "气泡严重", tone: "bad" },
              { label: "单请求延迟改善", pct: 5, text: "略微变慢", tone: "bad" }
            ],
            summary: String.raw`单机 8 卡仍装不下（如超大模型跨 2 机）且机间互联远慢于 NVLink 时，机内用 TP、机间用 PP 把通信频次降到每阶段一次。`,
            recommend: String.raw`保持足够高的并发微批让流水线满载，并按「算力 + 显存（含 Embedding/LM Head）」均衡划分每个 Stage 的层数。`,
            avoid: String.raw`低并发实时聊天或严卡单请求端到端延迟的场景——流水线气泡和串行激活传递会让体验双输。`
          },
          {
            label: "④ MoE 稀疏大模型",
            metrics: [
              { label: "首选策略", value: "Expert Parallelism (EP)", tone: "c" },
              { label: "通信原语", value: "All-to-All 分发", tone: "warn" },
              { label: "典型案例", value: "DeepSeek-V3 · EP=8", tone: "c" }
            ],
            bars: [
              { label: "矩阵计算饱满度", pct: 90, text: "专家不切碎", tone: "good" },
              { label: "总显存节省", pct: 92, text: "专家不重复存", tone: "good" },
              { label: "负载偏斜风险", pct: 70, text: "需防热点专家", tone: "warn" }
            ],
            summary: String.raw`MoE 每 token 只激活少数专家，用 EP 让每张卡完整托管部分专家，避免 TP 把小专家切得过碎导致 Tensor Core 算力浪费。`,
            recommend: String.raw`在 vLLM 中加 ` + "`--enable-expert-parallel`" + String.raw`，SGLang/MAX 中配置 ` + "`--ep-size`" + String.raw`；配合较大 Batch 摊薄 All-to-All 延迟。`,
            avoid: String.raw`Batch 极小（如 B=1）且对单条请求延迟极度敏感时，有时纯 TP 的低延迟反而优于 EP 的 All-to-All 同步。`
          },
          {
            label: "⑤ 8 卡大节点兼顾吞吐与 KV 空间",
            metrics: [
              { label: "首选策略", value: "Hybrid (如 TP=4 × DP=2)", tone: "good" },
              { label: "核心权衡", value: "通信开销 vs KV 余量", tone: "accent" },
              { label: "落地方式", value: "实测对比多组网格", tone: "good" }
            ],
            bars: [
              { label: "综合 Goodput", pct: 92, text: "全局最优解", tone: "good" },
              { label: "Prefix Cache 友好", pct: 84, text: "留足 KV 空间", tone: "good" },
              { label: "调优复杂度", pct: 75, text: "需网格压测", tone: "warn" }
            ],
            summary: String.raw`用最小能同时装下权重和充裕 KV Cache 的 TP 组成副本，再把剩余 GPU 全部划给 DP，是 8 卡 H100 节点最常见的生产形态。`,
            recommend: String.raw`在目标长/短上下文分布下实测 ` + "`TP=4×DP=2`" + String.raw` vs ` + "`TP=2×DP=4`" + String.raw` 的 Goodput 和 Prefix Cache 命中率后再定型。`,
            avoid: String.raw`只看模型权重能不能塞进去就盲选最低 TP，忽略 KV Cache 被压扁后引发的批量退化与频繁驱逐。`
          }
        ],
        caption: "按需切换 5 个典型生产场景：没有万能配置，选型永远围绕「显存余量、互联带宽、并发批量、模型结构」四个约束收敛。"
      },
      readTip: "在左文三个框架标签页里重点对比 vLLM 的 --enable-expert-parallel 注释和 MAX 的 --data-parallel-degree 限制，避免上线配参时踩坑。",
      pitfall: "很多团队写完部署脚本就直接锁死一个并行度，但业务从短问答演进到长文档 Agent 后，KV 占用暴涨，原本最优的 TP=2×DP=4 可能必须重新评估切换为 TP=4×DP=2。"
    }
  ],
  checks: [
    {
      q: "同样是 8 张 80 GB H100 部署 70B BF16（权重 140 GB）模型，为什么 TP=2×DP=4 通信更少，在线上长上下文场景里却可能比 TP=4×DP=2 更慢？",
      a: String.raw`因为 ` + "`TP=2×DP=4`" + String.raw` 下每张卡要背 **70 GB 权重**，80 GB 显存扣掉激活和框架开销后留给 **KV Cache** 的空间几乎见底；长上下文一来不仅最大并发 Batch 被打得很低，**Prefix Caching** 也因频繁驱逐失效，反而在重算 Prefill 上亏掉远超节省下来的一点 All-Reduce 通信时间。`
    },
    {
      q: "为什么跨两台普通以太网机器部署超大模型时，宁可机内 TP + 机间 PP，也不要跨机拉通大 TP？",
      a: String.raw`TP 在**每一层 Transformer 内部**都要做集体通信（All-Reduce/All-Gather），跨机低带宽会让 $\beta = W_{\text{hbm}}/W_{\text{ici}}$ 飙升，直接把 TP 有效上界 $F/(B\cdot\beta)$ 压塌；而 PP **只在阶段边界做一次点对点激活传输**，通信频次低一个数量级，只要并发微批足够把流水线填满就能避开网络瓶颈。`
    },
    {
      q: "MoE 模型如果不用 EP 而直接用 TP 会发生什么？vLLM 打开 EP 的方式和 SGLang 有什么区别？",
      a: String.raw`直接用 TP 会把每个本来就不大的专家矩阵进一步切碎到所有卡上，造成大量小尺寸 GEMM（GPU 算力利用率低）加高频 All-Reduce；EP 则让每张卡完整托管一部分专家并通过 All-to-All 路由 token。框架参数上，**vLLM 的 ` + "`--enable-expert-parallel`" + String.raw` 是布尔开关**，会自动在已分配的 ` + "`TP×DP`" + String.raw` 卡上启用 EP；而 **SGLang** 通过独立的 ` + "`--ep-size`" + String.raw` 显式指定专家并行度数。`
    }
  ]
});
