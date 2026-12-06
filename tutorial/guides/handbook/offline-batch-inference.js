window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/offline-batch-inference.md", {
  title: "离线批量推理改造：把在线低延迟服务压榨成极限吞吐流水线",
  enTitle: "Offline batch inference",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 9,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "副模型 · Diátaxis 场景判别",
  modelWhy: "左文虽短却点出了离线批处理与在线推理的本质分界（非交互、大数据集、可先校验再发布）；用 Build-to-Understand 从一台按在线 SLO 配置的推理服务起步，分 4 步拆掉延迟紧箍咒，你会亲眼看到单百万 token 成本为何能打下整整一个数量级。",
  tldr: String.raw`在线推理为了守住 **TTFT / ITL** 延迟紧箍咒，被迫在小 Batch 下长期浪费 80%+ 的 GPU 算力；**离线批量推理（Offline Batch Inference）** 把面向静态大数据集的推理变成批处理作业——放宽单条延迟约束、把 Batch 拉满到 Roofline 算力墙、按长度分桶排序、切到低价 **Spot GPU** 配合**分片断点续传（Checkpointing）**与上线前合规质检，往往能把吞吐拉高 $5\text{–}6\times$、把单位推理成本打低 $80\text{–}90\%$。`,
  crux: String.raw`**改造目标**：手里有 **100 万条静态历史工单（平均输入 512 / 输出 256 tokens，总计 7.68 亿 tokens）** 需要用 70B 级大模型做分类、摘要和合规审查。直接拿在线低延迟接口跑要 38 小时、烧掉 $114；下面四步演进把它改造成高吞吐离线流水线。`,
  related: [
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline 与算力墙拐点" },
    { href: "ch/09-batching.html", label: "第 9 章 · Continuous Batching 吞吐本质" },
    { href: "ch/13-serving.html", label: "第 13 章 · 服务成本与容量规划" }
  ],
  glossary: [
    { en: "Offline Batch Inference", zh: "离线批量推理", hint: "对静态大规模数据集按批次离线跑完预测并落盘复用，不追求单条实时交互响应" },
    { en: "Online Inference", zh: "在线实时推理", hint: "请求到达时按需生成并流式返回，必须严格守住 TTFT、ITL 和 P99 尾延迟" },
    { en: "Length Bucketing", zh: "按长度分桶排序", hint: "离线全量可见数据时的专属红利：将长度相近的样本编成同批，大幅减少 Padding 与尾部空等" },
    { en: "Spot / Preemptible GPU", zh: "竞价 / 抢占式 GPU", hint: "云厂商便宜 60–70% 但可能随时被回收的闲置算力，在线服务不敢用，离线批处理绝配" },
    { en: "Shard Checkpointing", zh: "分片断点续传", hint: "把百万级数据集切成独立分片逐片异步落盘并记录状态，机器被抢占后只需重跑当前分片" },
    { en: "Post-processing & Validation", zh: "离线后处理与质检", hint: "把模型产出先经过格式校验、质量抽检或合规过滤，确认达标后再写入生产库供用户消费" }
  ],
  heroViz: {
    type: "stepper",
    title: "在线服务 → 离线高吞吐批处理 4 步改造推演",
    sub: "逐步演进同一份 100 万条样本（约 2.56 亿输出 tokens）的批处理任务，观察每一步的吞吐、耗时、GPU 算力利用率与总成本变化。",
    steps: [
      {
        label: "v0 · 在线接口基线",
        metrics: [
          { label: "有效输出吞吐", value: "1,850 tok/s", tone: "bad" },
          { label: "算力利用率", value: "16%（带宽墙）", tone: "bad" },
          { label: "总耗时 (100万条)", value: "38.4 小时", tone: "warn" },
          { label: "GPU 总成本", value: "$114（按需卡）", tone: "bad" }
        ],
        bars: [
          { label: "吞吐倍数 (vs 基线)", pct: 16, text: "1.0×", tone: "warn" },
          { label: "Tensor Core 利用率", pct: 16, text: "16%", tone: "bad" },
          { label: "相对单位成本", pct: 100, text: "$0.45 / 1M 输出", tone: "bad" }
        ],
        note: String.raw`**起点痛点**：直接调在线部署的 API 跑离线数据。为了护住交互用户的 ` + "`TTFT < 300ms`" + String.raw` 与 ` + "`ITL < 35ms`" + String.raw`，并发批大小被死死锁在 $B=16$；每生成一个 token 都要从 HBM 把整套权重搬一遍，却只摊给 16 条请求，GPU 84% 的算力都在空转！`,
        code: "# v0: 沿用在线低延迟服务配置（为了保 TTFT/ITL 锁死了小 Batch）\nvllm serve model --max-num-seqs 16 --max-num-batched-tokens 2048"
      },
      {
        label: "v1 · 拉满 Batch 撞算力墙",
        metrics: [
          { label: "有效输出吞吐", value: "7,770 tok/s", tone: "accent" },
          { label: "算力利用率", value: "68%（近算力墙）", tone: "good" },
          { label: "总耗时 (100万条)", value: "9.1 小时", tone: "accent" },
          { label: "GPU 总成本", value: "$27.3（按需卡）", tone: "accent" }
        ],
        bars: [
          { label: "吞吐倍数 (vs 基线)", pct: 68, text: "4.2×", tone: "accent" },
          { label: "Tensor Core 利用率", pct: 68, text: "68%", tone: "good" },
          { label: "相对单位成本", pct: 24, text: "$0.11 / 1M 输出 (-76%)", tone: "good" }
        ],
        note: String.raw`**第 1 步改造**：彻底解除实时延迟约束，关闭流式输出，使用离线引擎把并发批大小拉到接近 Roofline 拐点（$B \approx 256$），让一次权重读取同时服务 256 条样本。单条耗时变长了，但**总吞吐暴涨 $4.2\times$，算力成本立省 76%**！`,
        code: "# v1: 切到离线引擎，释放显存与大 Batch 预算\nllm = LLM(model=MODEL, gpu_memory_utilization=0.95,\n          max_num_seqs=256, max_num_batched_tokens=32768)"
      },
      {
        label: "v2 · 长度分桶 + 前缀聚簇",
        metrics: [
          { label: "有效输出吞吐", value: "11,280 tok/s", tone: "good" },
          { label: "算力利用率", value: "89%（持续饱满）", tone: "good" },
          { label: "总耗时 (100万条)", value: "6.3 小时", tone: "good" },
          { label: "GPU 总成本", value: "$18.9（按需卡）", tone: "good" }
        ],
        bars: [
          { label: "吞吐倍数 (vs 基线)", pct: 100, text: "6.1×", tone: "good" },
          { label: "Tensor Core 利用率", pct: 89, text: "89%", tone: "good" },
          { label: "相对单位成本", pct: 16, text: "$0.07 / 1M 输出 (-84%)", tone: "good" }
        ],
        note: String.raw`**第 2 步改造**：利用「离线数据集全量已知」这个在线服务永远没有的上帝视角，先按**共享模板前缀聚簇**（吃满 Prefix Caching）、再按 **Prompt 长度排序分桶**，消除同批内长短序列互拖与 KV 碎片，吞吐进一步冲到基线的 **$6.1\times$**！`,
        code: "# v2: 离线预处理——先按共享 System Prompt 分组，再按输入长度排序\ndataset.sort(key=lambda r: (r.template_id, len(r.prompt_tokens)))\n# 配合 enable_prefix_caching=True，整组共享前缀几乎零重算"
      },
      {
        label: "v3 · Spot GPU + 断点续传 + 质检",
        metrics: [
          { label: "有效输出吞吐", value: "11,000 tok/s", tone: "good" },
          { label: "抗抢占损失上限", value: "< 1 分钟 / 分片", tone: "good" },
          { label: "总耗时 (含重跑)", value: "6.5 小时", tone: "good" },
          { label: "GPU 总成本", value: "$6.8（Spot 省 65%）", tone: "good" }
        ],
        bars: [
          { label: "吞吐倍数 (vs 基线)", pct: 98, text: "5.9×", tone: "good" },
          { label: "容错恢复率", pct: 99, text: "分片幂等续传", tone: "good" },
          { label: "相对单位成本", pct: 6, text: "$0.026 / 1M 输出 (-94%!)", tone: "good" }
        ],
        note: String.raw`**第 3–4 步终局改造**：离线任务不怕偶发中断，直接迁到便宜 65% 的 **Spot / 抢占式 GPU**；把 100 万条样本切成 1,000 个独立 Parquet 分片，每跑完一片立刻异步落盘打 Checkpoint；最后接一道**自动化格式与合规质检闸门**，验完再推入生产缓存库——总账单从 **$114 压到 $6.8**！`,
        code: "# v3: 分片幂等 Checkpoint + 异步落盘 + 离线质检闸门\nfor shard_id in pending_shards(checkpoint_db):\n    outputs = llm.generate(load_parquet(shard_id), sampling_params)\n    validated = run_schema_and_compliance_check(outputs)\n    write_parquet_atomic(shard_id, validated)  # 抢占重启自动跳过已完成分片"
      }
    ],
    caption: "同一批数据、同一套模型权重：仅仅通过解除实时延迟约束并重做批处理流水线，就能拿到 ~6× 吞吐与 90%+ 的成本压缩。"
  },
  sections: [
    {
      anchor: "Offline batch inference",
      title: "出发点：拆解在线 vs 离线推理的本质分水岭与 4 个适用判据",
      badge: "Build 起点 · 需求诊断",
      md: String.raw`左文篇幅精炼，却把**离线批量推理（Offline Batch Inference）**和**在线实时推理（Online Inference）**的核心差异刻画得非常透彻：不是「一次传 1 条还是传 10 条」的 API 写法区别，而是**系统优化目标的彻底反转**。

| 维度 | 在线实时推理（Online） | 离线批量推理（Offline Batch） |
| :--- | :--- | :--- |
| **首要优化目标** | 严守单条 **TTFT / ITL / P99** | 拉满全集群 **总吞吐（tok/s）与每美元产出** |
| **Roofline 落点** | 受延迟约束常困在 **带宽墙下方**（小 Batch） | 主动拉大 Batch 跨过拐点，直达 **算力墙** |
| **数据可见性** | 逐条随机突发到达（盲调度） | 静态大数据集全量已知（可全局排序、分桶、聚簇） |
| **可用模型复杂度** | 必须快，超大推理模型常因超时用不起 | **允许使用更重、更慢但质量更高的模型**提前算好 |
| **结果发布机制** | 边生成边直接流给终端用户 | **支持后处理、质量抽检与合规审查**后再上线 |
| **硬件采购策略** | 必须用高 SLA 按需/包年卡，留足波峰冗余 | 可大胆启用 **Spot 抢占卡** 或错峰利用夜间闲置 GPU |

对照左文末尾给出的 **4 条触发判据**，只要你的业务命中下面任意两条，就应该果断把推理搬到离线跑：
1. 数据更新频率低，不需要秒级实时现算；
2. 有大规模静态数据集，预计算结果可以落盘被线上反复复用（直接给实时系统减负）；
3. 想要上的高质量大模型太慢，在线交互根本跑不动，但提前算完全没问题；
4. 业务对输出质量或安全合规要求严苛，需要在用户看到前做一遍验证与审核。`,
      readTip: "精读左文的三条 Key benefits 与四条适用场景，把其中容易被忽略的两点记在心里：离线批处理不只是为了省钱，还能让你「用上在线跑不动的更强模型」和「上线前做合规质检」。",
      pitfall: "不要把「写个 Python for 循环并发调在线 HTTP 端点」当成离线批量推理！走在线网关既付了 HTTP/流式封装开销，又受制于在线服务的保守 max_num_seqs 与延迟保护队列，白白浪费大部分吞吐红利。"
    },
    {
      title: "改造第 1–2 步：解除延迟紧箍咒，从带宽墙推向算力墙并做长度分桶",
      badge: "Build 演进 v1 → v2",
      md: String.raw`为什么仅仅把 Batch 从 $B=16$ 拉到 $B=256$，吞吐就能暴涨 4 倍？答案藏在 **Roofline 算术强度公式** 里：

在 Decode 阶段，每步生成 $B$ 个 token，加载一遍模型权重的字节数是固定的（$2P$ 字节，假设 FP16），而执行的乘加运算约 $2PB$ FLOPs，因此算术强度近似正比于批大小 $B$：
$$I_{\text{decode}}(B) \approx \frac{2PB}{2P} = B \quad (\text{FLOPs/Byte})$$
对于 NVIDIA H100（FP16 算力约 $989\text{ TFLOPS}$，HBM 带宽 $3.35\text{ TB/s}$），算力墙与带宽墙交汇的拐点高达：
$$I_{\text{ridge}} = \frac{989 \times 10^{12}}{3.35 \times 10^{12}} \approx 295$$

- **在线服务（$B=16$）**：算术强度远低于 $295$，GPU 花几乎全部时间在搬权重，Tensor Core 严重吃不饱；
- **离线批处理（$B=256\text{–}512$）**：算术强度跨过或贴近 $I_{\text{ridge}}$，算力终于拉满！

**再叠加上离线专属的第二记重拳——全量排序分桶（Length Bucketing）与前缀聚簇**：
1. **前缀聚簇**：把共用相同 System Prompt / Few-shot 示例的样本排在相邻批次，开启 Prefix Caching 后只需算一次公共前缀 KV；
2. **长度分桶**：将长度接近的样本（如 400–600 tokens 一桶，2000–2500 tokens 一桶）一起喂进引擎，避免一条 8k 长样本卡住一整批短样本的显存释放与完成周期。`,
      viz: {
        type: "svg",
        title: "在线低延迟服务 vs 离线高吞吐批处理流水线架构对比",
        sub: "上：在线服务受随机到达与 TTFT/ITL 红线限制，GPU 大量闲置；下：离线流水线经分桶聚簇、饱和批处理、分片落盘与合规质检闭环。",
        svg: `<svg viewBox="0 0 640 284" role="img" aria-label="在线低延迟服务与离线高吞吐批处理流水线对比图">
  <defs>
    <marker id="ob-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-ink)"/>
    </marker>
    <marker id="ob-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>

  <!-- Top: Online -->
  <rect x="16" y="16" width="608" height="106" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="30" y="37" font-size="12" font-weight="600" fill="var(--fig-warn)">① 在线低延迟服务（严控 TTFT / ITL，被迫欠载运行）</text>

  <rect x="30" y="52" width="118" height="54" rx="7" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="89" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">随机突发请求</text>
  <text x="89" y="92" text-anchor="middle" font-size="11" fill="var(--fig-muted)">长短混杂 · 不可预测</text>

  <rect x="174" y="52" width="166" height="54" rx="7" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="257" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">小 Batch (B≈16) 护延迟</text>
  <text x="257" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">卡在带宽墙 · 算力利用率低</text>

  <rect x="366" y="52" width="114" height="54" rx="7" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="423" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">按需高 SLA 卡</text>
  <text x="423" y="92" text-anchor="middle" font-size="11" fill="var(--fig-muted)">波峰冗余 · 单价贵</text>

  <rect x="506" y="52" width="104" height="54" rx="7" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="558" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">流式直出</text>
  <text x="558" y="92" text-anchor="middle" font-size="11" fill="var(--fig-muted)">难做全量后置校验</text>

  <line x1="148" y1="79" x2="172" y2="79" stroke="var(--fig-ink)" stroke-width="1.5" marker-end="url(#ob-arr)"/>
  <line x1="340" y1="79" x2="364" y2="79" stroke="var(--fig-ink)" stroke-width="1.5" marker-end="url(#ob-arr)"/>
  <line x1="480" y1="79" x2="504" y2="79" stroke="var(--fig-ink)" stroke-width="1.5" marker-end="url(#ob-arr)"/>

  <!-- Bottom: Offline Batch Pipeline -->
  <rect x="16" y="136" width="608" height="132" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="30" y="157" font-size="12" font-weight="600" fill="var(--fig-good)">② 离线高吞吐批处理流水线（吞吐优先 + 容错省钱 + 质检闭环）</text>

  <rect x="30" y="172" width="112" height="58" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="86" y="193" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">1. 静态分片预处理</text>
  <text x="86" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">长度分桶+前缀聚簇</text>
  <text x="86" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Parquet 切片</text>

  <rect x="164" y="172" width="150" height="58" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="239" y="193" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">2. 饱和大 Batch 算力池</text>
  <text x="239" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">B≥256 跨过算力墙</text>
  <text x="239" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Spot GPU 降本 65%</text>

  <rect x="336" y="172" width="124" height="58" rx="7" fill="var(--surface)" stroke="var(--fig-c)"/>
  <text x="398" y="193" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">3. 异步落盘续传</text>
  <text x="398" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">原子写 Checkpoint</text>
  <text x="398" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">抢占零进度雪崩</text>

  <rect x="482" y="172" width="128" height="58" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="546" y="193" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">4. 质检闸门→入库</text>
  <text x="546" y="210" text-anchor="middle" font-size="11" fill="var(--fig-ink)">格式/质量/合规审核</text>
  <text x="546" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">预计算结果供线上复用</text>

  <line x1="142" y1="201" x2="162" y2="201" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#ob-arr-g)"/>
  <line x1="314" y1="201" x2="334" y2="201" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#ob-arr-g)"/>
  <line x1="460" y1="201" x2="480" y2="201" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#ob-arr-g)"/>

  <text x="320" y="253" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">关键收益：去掉交互 SLA 束缚后，吞吐提升 5–6×，叠合 Spot GPU 与错峰算力总成本降幅可达 80–90%</text>
</svg>`,
        caption: "把离线作业做成「预处理分桶 → 大 Batch Spot 算力 → 原子分片落盘 → 合规质检入库」四段流水线，彻底解放 GPU 吞吐。"
      },
      readTip: "结合第 2 章 Roofline 图记住核心数字：H100 FP16 拐点约 295，只有离线放宽延迟限制把并发 Batch 推向这一量级，你付的每一美元才真正买到了 Tensor Core 算力而不是 HBM 搬运时间。",
      pitfall: "不要把整份百万级数据直接一次性喂进单次 generate() 调用而不设内存上限——Tokenization 和输出列表常驻 CPU 内存可能先于 GPU 触发宿主机 OOM，务必按固定分片大小流式投喂。"
    },
    {
      title: "改造第 3–4 步：抗抢占 Checkpointing、异步落盘与合规质检闸门",
      badge: "Build 演进 v3 · 生产可靠",
      md: String.raw`拉满大 Batch 解决了单卡效率，但真正把离线任务搬到生产跑通 10 小时不翻车、且敢用便宜 65% 的 **Spot / 抢占式 GPU**，靠的是以下三条数据工程纪律：

1. **分片幂等 + 原子落盘（Shard Checkpointing）**
   - 将 100 万条输入提前切成 1,000 个独立 Parquet/JSONL 分片（每片 1,000 条，单片跑完约 20–40 秒）。
   - 每算完一片，用后台 I/O 线程**异步写入临时文件再原子 ` + "`rename`" + String.raw` 到对象存储（S3/GCS），避免 GPU 傻等磁盘写完；同时只在对象存储确认成功后标记分片完成。
   - 就算 Spot 实例半路被云厂商回收，新拉起的 Worker 扫描未完成分片继续跑，**最大损失永远锁定在不到 1 分钟**。
2. **失败隔离与死信队列（Dead-Letter Queue）**
   - 超长脏数据、触发词表截断或 JSON 解析失败的坏样本，记录错误原因打入死信表，**绝不让 1 条坏数据炸毁整个 6 小时的批处理作业**。
3. **上线前验证与合规闸门（Validation before Serving）**
   - 这直接呼应左文最独特的一条优势：**在结果推送给真实用户之前**，你可以从容地跑一遍 Schema 校验、幻觉/一致性抽检、敏感词与合规审核，甚至对低置信度样本用更强模型重跑兜底——把线上不可控的生成风险彻底前置消化。

> **自建引擎 vs 云端 Batch API**：如果你不想运维 Spot 集群，主流闭源模型 API（如 OpenAI / Anthropic / Gemini Batch API）普遍提供 **24 小时异步完成 + 50% 价格折扣**——底层原理一模一样，都是云厂商拿你的离线任务去填夜间波谷和拉满大 Batch！`,
      readTip: "思考一下为什么所有云端 LLM API 的 Batch 端点都敢直接打五折：正因为它们用你给的 24 小时宽限期完成了本节讲的大 Batch 凑满 + 波谷削峰填谷。",
      pitfall: "千万别把 Checkpoint 存在容器本地磁盘上！Spot 节点一旦被回收，本地盘数据随实例一同蒸发；状态文件与产出分片必须直接落入持久化对象存储或外部数据库。"
    },
    {
      title: "何时别用离线批处理：Diátaxis 场景边界与反模式清单",
      badge: "Diátaxis · 什么时候别用",
      md: String.raw`离线批处理虽然便宜高效，但前提假设很苛刻。遇到下面三类业务，强行离线预计算反而是灾难：

| 反模式场景 | 为什么离线批处理失效 | 正确替代方案 |
| :--- | :--- | :--- |
| **高频实时变动数据**（如实时行情解读、分钟级新闻 RAG） | 算完落盘还没来得及消费，原始事实已经过期 | 在线推理 + 增量向量检索 + 短 TTL 结果缓存 |
| **强个性化多轮交互**（如开放式聊天、代码结对编程） | 第 $t+1$ 轮输入依赖用户刚打出的上一句话，无法提前预知 | 在线 Continuous Batching + Prefix Caching + KV-Aware 路由 |
| **组合空间爆炸的预计算**（如 $10^6$ 用户 × $10^5$ 商品全量写推荐语） | 99.9% 的预计算结果永远不会被用户点开，总账单比在线按需算贵几百倍 | **混合架构**：只对 Top 1% 热门商品/高频查询做离线预计算，长尾走在线按需生成 + 写入缓存 |

工程上最高明的做法往往是**「冷热分层」**：用离线批量推理把 80% 静态、可复用、高计算量的底座内容（如文档向量化、商品结构化标签、知识库摘要、每日合规巡检）提前低成本算好并质检入库，让昂贵的在线 GPU 池只服务真正需要毫秒级实时交互的那 20% 流量。`,
      readTip: "回顾左文第一条收益「Precomputing predictions reduces the load on real-time systems」：离线和在线不是二选一，而是用离线削平在线峰值、把贵算力留给不可预知的实时交互。",
      pitfall: "做冷热分层离线预计算前，务必先算一笔「命中复用率账」：如果预计算 1,000 万条结果里最终被线上查到的不到 1%，即使离线单价便宜 90%，总账单依然比在线按需现算贵 10 倍！"
    }
  ],
  checks: [
    {
      q: "从 Roofline 模型的角度解释，为什么同一台 H100 跑离线大 Batch（B=256）能比在线低延迟服务（B=16）高出 4–6 倍吞吐？",
      a: String.raw`Decode 阶段算术强度近似正比于批大小 $B$（$I_{\text{decode}} \approx B$），而 H100 FP16 拐点约 $295$。在线服务为护住 TTFT/ITL 被迫停在 $B=16$，远低于拐点，权重反复从 HBM 搬运而 Tensor Core 大量空转；离线解除单条延迟限制后把 $B$ 拉向拐点附近，一次权重加载同时服务数百条序列，直接把瓶颈从显存带宽推向算力上限。`
    },
    {
      q: "离线推理相比在线推理独享「全量数据集提前可见」的上帝视角，这能带来哪两个在线做不到的效率优化？",
      a: String.raw`第一是**按共享前缀聚簇**，让使用相同 System Prompt 或模板的样本紧挨着执行，最大化 Prefix Cache 命中率；第二是**按长度分桶排序（Length Bucketing）**，把长度相近的样本编成同批，大幅减少同批内长短句互拖造成的 Padding 与 KV 内存空转。`
    },
    {
      q: "为什么离线批量作业必须把大数据集切成独立小分片并做原子 Checkpointing，而不是一次性把 100 万条全塞进内存跑完再统一存盘？",
      a: String.raw`一来防止 CPU 内存和状态队列 OOM；二来离线作业常跑在便宜 60–70% 的 **Spot / 抢占式 GPU** 上，随时可能被云厂商回收。分片异步原子落盘保证了无论何时中断，重跑代价永远被锁定在单个小分片（< 1 分钟）以内，同时方便把坏样本隔离进死信队列并接入上线前质检闸门。`
    }
  ]
});
