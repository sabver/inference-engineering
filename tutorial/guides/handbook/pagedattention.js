window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/pagedattention.md", {
  title: "PagedAttention：把操作系统虚拟内存搬进 GPU，夺回 60%+ 被浪费的显存",
  enTitle: "PagedAttention",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 10,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型：操作系统虚拟内存分页类比",
  modelWhy: "PagedAttention 的全部灵魂，正是 OSTEP 操作系统课里最经典的一章——用「虚拟地址连续、物理内存分页散放 + 页表映射」终结外部碎片与预分配浪费。按 4 步破案推演，一眼就能看透它和 FlashAttention 的本质区别。",
  tldr: String.raw`PagedAttention **不是更快的注意力数学算子，而是服务层的 KV Cache 显存分配器**。它把每条请求原本必须连续预留的一大块 <code>max_seq_len</code> 显存，拆成固定大小的非连续物理 Block 并用 Block Table 查表索引，将论文实测中 **60%–80% 的显存碎片浪费压到接近零**，直接撬动数倍并发与零拷贝前缀共享。`,
  crux: String.raw`推理开始前谁也不知道用户这条回复会吐 20 个字还是 2000 个字——**如果必须把每条请求的 KV Cache 存成一块连续显存，要么按最坏长度预留导致 60%–80% 显存白白空置，要么动态扩容触发灾难性的拷贝停顿；怎么破？**`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · PagedAttention 与块管理器实现" },
    { href: "ch/03-memory.html", label: "第 3 章 · GPU 显存账本与 KV 占用" },
    { href: "ch/07-attention.html", label: "第 7 章 · FlashAttention（内核层对照）" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理如何依赖分页显存" }
  ],
  glossary: [
    { en: "Contiguous Allocation", zh: "连续显存分配", hint: "早期引擎给每条请求一次性划出一整段连续 HBM，按 max_seq_len 预留" },
    { en: "Internal / External Fragmentation", zh: "内碎片 / 外碎片", hint: "内碎片是预留了没用完的尾巴；外碎片是请求释放后夹在中间拼不起来的碎空洞" },
    { en: "KV Block / Page", zh: "KV 物理块（页）", hint: "固定容纳 B 个 token（如 16 或 256）K/V 状态的最小分配单元" },
    { en: "Block Table", zh: "块表（页表）", hint: "记录每条请求的「逻辑第 k 块」映射到 GPU 哪一块物理 Block 的查找表" },
    { en: "Copy-on-Write (CoW)", zh: "写时复制共享", hint: "多条请求共享同一份前缀物理块，仅在生成分叉写新 token 时才各自申请新块" }
  ],
  heroViz: {
    type: "stepper",
    title: "PagedAttention 破案 4 步推演：从 23% 利用率到零拷贝共享",
    sub: "点击下方步骤按钮，跟着操作系统工程师的思路，一步步把 KV 显存浪费从 77% 压到 4% 以下。",
    steps: [
      {
        label: "① 连续预分配（撞墙）",
        svg: `<svg viewBox="0 0 640 164" role="img" aria-label="连续按最大长度预分配导致严重内外碎片的显存示意图">
  <text x="18" y="24" font-size="12" font-weight="600" fill="var(--fig-bad)">早期引擎：每条请求按 max_seq_len=2048 预留一整段连续 HBM</text>
  <rect x="18" y="38" width="604" height="58" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
  <rect x="22" y="42" width="44" height="50" rx="4" fill="var(--fig-a)"/>
  <text x="44" y="71" text-anchor="middle" font-size="11" fill="var(--surface)">R1</text>
  <rect x="68" y="42" width="128" height="50" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>
  <text x="132" y="71" text-anchor="middle" font-size="11" fill="var(--fig-bad)">R1 预留闲置 (76%)</text>

  <rect x="200" y="42" width="30" height="50" rx="4" fill="var(--fig-c)"/>
  <text x="215" y="71" text-anchor="middle" font-size="11" fill="var(--surface)">R2</text>
  <rect x="232" y="42" width="142" height="50" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>
  <text x="303" y="71" text-anchor="middle" font-size="11" fill="var(--fig-bad)">R2 预留闲置 (84%)</text>

  <rect x="378" y="42" width="54" height="50" rx="4" fill="var(--fig-good)"/>
  <text x="405" y="71" text-anchor="middle" font-size="11" fill="var(--surface)">R3</text>
  <rect x="434" y="42" width="118" height="50" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-dasharray="4 3"/>
  <text x="493" y="71" text-anchor="middle" font-size="11" fill="var(--fig-bad)">R3 闲置 (70%)</text>

  <rect x="556" y="42" width="62" height="50" rx="4" fill="var(--surface)" stroke="var(--fig-muted)" stroke-dasharray="3 3"/>
  <text x="587" y="65" text-anchor="middle" font-size="11" fill="var(--fig-muted)">外碎片</text>
  <text x="587" y="81" text-anchor="middle" font-size="11" fill="var(--fig-muted)">塞不下R4</text>

  <text x="18" y="122" font-size="11.5" fill="var(--fig-ink)">R1/R2/R3 实际只生成 490 / 320 / 610 token，但被迫圈走 3 × 2048 = 6144 槽位。</text>
  <text x="18" y="144" font-size="11.5" fill="var(--fig-bad)">新请求 R4 到达时明明还剩大量空地，却因找不到连续 2048 槽而直接 OOM / 排队！</text>
</svg>`,
        metrics: [
          { label: "有效显存利用率", value: "23.1%", tone: "bad" },
          { label: "论文实测区间", value: "20.4%–38.2%", tone: "bad" },
          { label: "最大并发请求", value: "3 条（即满）", tone: "warn" }
        ],
        bars: [
          { label: "真正存 token 的显存", pct: 23.1, text: "23.1%", tone: "good" },
          { label: "预留 + 内外碎片浪费", pct: 76.9, text: "76.9% 浪费", tone: "bad" }
        ],
        note: String.raw`早期系统（如 FasterTransformer / 早期 Orca）为了喂给标准连续 Attention 内核，只能按 <code>max_seq_len</code> 预分配连续显存，结果 **60%–80% 的宝贵 HBM 在给根本没生成的未来 token 占坑**。`
      },
      {
        label: "② 动态扩容拷贝（新坑）",
        svg: `<svg viewBox="0 0 640 164" role="img" aria-label="按需翻倍动态扩容引发显存拷贝卡顿与外部空洞的示意图">
  <defs>
    <marker id="pa-s2-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-warn)"/>
    </marker>
  </defs>
  <text x="18" y="24" font-size="12" font-weight="600" fill="var(--fig-warn)">直觉改良：像 std::vector 一样按需扩容（256 → 512 → 1024）</text>
  <rect x="18" y="42" width="604" height="44" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
  <rect x="22" y="46" width="90" height="36" rx="4" fill="var(--surface)" stroke="var(--fig-warn)" stroke-dasharray="4 3"/>
  <text x="67" y="68" text-anchor="middle" font-size="11" fill="var(--fig-warn)">R1 旧位空洞</text>
  <rect x="116" y="46" width="96" height="36" rx="4" fill="var(--fig-c)"/>
  <text x="164" y="68" text-anchor="middle" font-size="11" fill="var(--surface)">R2 (挡住后面)</text>
  <rect x="216" y="46" width="180" height="36" rx="4" fill="var(--fig-a)"/>
  <text x="306" y="68" text-anchor="middle" font-size="11" fill="var(--surface)">R1 搬家后的翻倍连续块</text>
  <rect x="400" y="46" width="110" height="36" rx="4" fill="var(--fig-good)"/>
  <text x="455" y="68" text-anchor="middle" font-size="11" fill="var(--surface)">R3</text>

  <path d="M 67 88 Q 180 122 295 88" fill="none" stroke="var(--fig-warn)" stroke-width="2" marker-end="url(#pa-s2-arr)"/>
  <text x="180" y="124" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-warn)">CUDA memcpy 整段搬家 → 吃光显存带宽 + 触发 ITL 抖动</text>
  <text x="18" y="150" font-size="11.5" fill="var(--fig-muted)">只要还死守「物理必须连续」，大小不一的空洞就会演变成经典的外部碎片死局。</text>
</svg>`,
        metrics: [
          { label: "有效显存利用率", value: "~55%", tone: "warn" },
          { label: "扩容代价", value: "频繁 HBM 整块拷贝", tone: "bad" },
          { label: "外部碎片", value: "严重（空洞拼不起来）", tone: "bad" }
        ],
        bars: [
          { label: "有效数据占比", pct: 55, text: "55%", tone: "warn" },
          { label: "外部空洞 + 翻倍余量", pct: 45, text: "45% 损耗", tone: "bad" }
        ],
        note: String.raw`去掉「按最大长度预留」还不够：只要还要求单条序列的 KV 在物理显存上**连续**，就躲不开外部碎片和扩容时昂贵的 <code>memcpy</code> 搬运停顿。`
      },
      {
        label: "③ 分页 + 块表（破案！）",
        svg: `<svg viewBox="0 0 640 176" role="img" aria-label="PagedAttention逻辑块通过Block Table映射到非连续物理块的架构图">
  <defs>
    <marker id="pa-s3-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-a)"/>
    </marker>
    <marker id="pa-s3-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <text x="18" y="22" font-size="12" font-weight="600" fill="var(--fig-good)">PagedAttention：逻辑连续视角 → 块表查索引 → 物理离散固定页（B=16 tokens）</text>

  <text x="86" y="44" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">请求 R1 逻辑块</text>
  <rect x="24" y="52" width="124" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="86" y="71" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">L0 [tok 0..15]</text>
  <rect x="24" y="88" width="124" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="86" y="107" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">L1 [tok 16..31]</text>
  <rect x="24" y="124" width="124" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="86" y="143" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">L2 [tok 32..39] 未满</text>

  <text x="278" y="44" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">Block Table 映射表</text>
  <rect x="210" y="52" width="136" height="102" rx="6" fill="var(--surface)" stroke="var(--fig-ink)" stroke-width="1.3"/>
  <text x="278" y="74" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">L0  →  物理块 #7</text>
  <line x1="222" y1="84" x2="334" y2="84" stroke="var(--fig-line)"/>
  <text x="278" y="106" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">L1  →  物理块 #1</text>
  <line x1="222" y1="116" x2="334" y2="116" stroke="var(--fig-line)"/>
  <text x="278" y="138" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">L2  →  物理块 #5</text>

  <text x="514" y="44" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-muted)">GPU HBM 物理块池（等大无外碎片）</text>
  <rect x="410" y="52" width="98" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="459" y="68" text-anchor="middle" font-size="11" fill="var(--fig-muted)">#0 (R2 占用)</text>
  <rect x="516" y="52" width="98" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="565" y="68" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">#1 ← R1.L1</text>

  <rect x="410" y="82" width="98" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="459" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">#2 (空闲)</text>
  <rect x="516" y="82" width="98" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="565" y="98" text-anchor="middle" font-size="11" fill="var(--fig-muted)">#3 (R3 占用)</text>

  <rect x="410" y="112" width="98" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="459" y="128" text-anchor="middle" font-size="11" fill="var(--fig-muted)">#4 (空闲)</text>
  <rect x="516" y="112" width="98" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="565" y="128" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">#5 ← R1.L2</text>

  <rect x="410" y="142" width="98" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="459" y="158" text-anchor="middle" font-size="11" fill="var(--fig-muted)">#6 (R2 占用)</text>
  <rect x="516" y="142" width="98" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="565" y="158" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">#7 ← R1.L0</text>

  <line x1="148" y1="67" x2="206" y2="67" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#pa-s3-arr)"/>
  <line x1="148" y1="103" x2="206" y2="103" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#pa-s3-arr)"/>
  <line x1="148" y1="139" x2="206" y2="139" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#pa-s3-arr)"/>
  <path d="M 346 69 L 404 152 L 512 152" fill="none" stroke="var(--fig-good)" stroke-width="1.4" marker-end="url(#pa-s3-arr2)"/>
  <path d="M 346 102 L 406 64 L 512 64" fill="none" stroke="var(--fig-good)" stroke-width="1.4" marker-end="url(#pa-s3-arr2)"/>
  <path d="M 346 135 L 512 124" fill="none" stroke="var(--fig-good)" stroke-width="1.4" marker-end="url(#pa-s3-arr2)"/>
</svg>`,
        metrics: [
          { label: "有效显存利用率", value: "96.2%", tone: "good" },
          { label: "外部碎片", value: "0%（全部等大）", tone: "good" },
          { label: "内部碎片上限", value: "< 1 个 Block/序列", tone: "accent" }
        ],
        bars: [
          { label: "有效 token 状态占比", pct: 96.2, text: "96.2%+", tone: "good" },
          { label: "仅尾块未填满余量", pct: 3.8, text: "< 4%", tone: "accent" }
        ],
        note: String.raw`把整块 HBM 预先切成等大物理页（如每页存 16 个 token）：**外部碎片彻底清零**，序列每长满 16 个 token 才按需领 1 块新页，全序列最多只浪费最后半页！`
      },
      {
        label: "④ 零拷贝共享（红利！）",
        svg: `<svg viewBox="0 0 640 166" role="img" aria-label="多条请求通过Block Table零拷贝共享前缀物理块并写时复制的示意图">
  <defs>
    <marker id="pa-s4-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-c)"/>
    </marker>
  </defs>
  <text x="18" y="22" font-size="12" font-weight="600" fill="var(--fig-c)">分页意外红利：不同请求 / 多路采样直接指向同一组物理块（Copy-on-Write）</text>

  <rect x="20" y="40" width="166" height="44" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="103" y="58" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">请求 A 块表</text>
  <text x="103" y="75" text-anchor="middle" font-size="11" fill="var(--fig-muted)">[L0→#2, L1→#9, L2→#4]</text>

  <rect x="20" y="102" width="166" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="103" y="120" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">请求 B 块表</text>
  <text x="103" y="137" text-anchor="middle" font-size="11" fill="var(--fig-muted)">[L0→#2, L1→#9, L2→#6]</text>

  <rect x="266" y="42" width="150" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.8"/>
  <text x="341" y="61" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-c)">共享物理块 #2, #9</text>
  <text x="341" y="77" text-anchor="middle" font-size="11" fill="var(--fig-muted)">System Prompt · ref=2</text>

  <rect x="460" y="38" width="156" height="40" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="538" y="62" text-anchor="middle" font-size="11" fill="var(--fig-ink)">私有块 #4 (A 分叉输出)</text>

  <rect x="460" y="106" width="156" height="40" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="538" y="130" text-anchor="middle" font-size="11" fill="var(--fig-ink)">私有块 #6 (B 分叉输出)</text>

  <line x1="186" y1="62" x2="262" y2="62" stroke="var(--fig-c)" stroke-width="1.6" marker-end="url(#pa-s4-arr)"/>
  <line x1="186" y1="120" x2="262" y2="74" stroke="var(--fig-c)" stroke-width="1.6" marker-end="url(#pa-s4-arr)"/>
  <line x1="416" y1="58" x2="456" y2="58" stroke="var(--fig-a)" stroke-width="1.5"/>
  <line x1="416" y1="74" x2="456" y2="122" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="341" y="146" text-anchor="middle" font-size="11" fill="var(--fig-muted)">只需维护引用计数 ref_count，前缀显存零拷贝、零重复计算</text>
</svg>`,
        metrics: [
          { label: "共享前缀拷贝量", value: "0 Bytes", tone: "good" },
          { label: "解锁能力", value: "Prefix Caching / Beam / BoN", tone: "c" },
          { label: "有效并发放大", value: "2×–4×+", tone: "good" }
        ],
        bars: [
          { label: "同一份 HBM 支持的有效 token 容量", pct: 100, text: "破百倍复用", tone: "c" }
        ],
        note: String.raw`正因为逻辑与物理彻底解耦，多条共享系统提示词或同 Prompt 采样多条候选（Best-of-N / Beam Search）的请求，只需在各自块表里指向**同一批物理块**即可零拷贝共享！`
      }
    ],
    caption: "PagedAttention 源自 vLLM（SOSP 2023），如今已成为 vLLM、SGLang、TensorRT-LLM、MAX 等几乎所有推理引擎的默认显存底座。"
  },
  sections: [
    {
      anchor: "Attention and the KV cache",
      title: "先划清战场：为什么 PagedAttention 属于「推理系统层」而不是「内核层」？",
      badge: "OSTEP 破案 · 精准定位",
      md: String.raw`原文第一段就抛出了一个极容易被误解的关键判断：**PagedAttention 带来的巨大吞吐收益，并不是因为它让单次 Attention 算子算得更快，而是因为它把服务层的 KV 显存分配管明白了！**

对比两项名字极像的明星技术，边界瞬间清晰：

| 维度 | **FlashAttention**（内核层） | **PagedAttention**（服务层分配器） |
|---|---|---|
| **核心痛点** | $N \times N$ 注意力分数矩阵写回 HBM 导致显存爆炸与 IO 瓶颈 | 并发请求长度不定，连续预分配导致 60%–80% HBM 碎片浪费 |
| **解决手法** | 片上 SRAM 分块 Tiling + 在线 Softmax 融合，不落盘大矩阵 | 借用 OS 分页机制：非连续物理 Block + Block Table 查表 |
| **直接收益** | 单次 Attention kernel 更快、激活显存 $O(N^2) \to O(N)$ | 同样一张卡能塞下 **2–4 倍并发请求**，吞吐大涨 |
| **两者关系** | **正交互补！** 现代引擎（FlashInfer / FlashAttention-Paged）把分页查表直接融进 FlashAttention 内核里一起跑 | 同左 |

在自回归解码中，每吐 1 个新 token 都要拿它的 Query 去和前面所有 token 的 Key、Value 做点积加权。把历史 K/V 缓存起来虽然省掉了 $O(S^2)$ 重算，却让 KV Cache 随着并发与上下文迅速膨胀成显存里的头号大户——怎么分配这块动态增长的显存，才是 PagedAttention 的真正战场。`,
      readTip: "务必细读原文开篇那句「The primary serving benefit does not come from a faster attention kernel. It comes from how the serving engine allocates and manages KV cache memory.」——这是全篇最核心的架构定性。",
      pitfall: "不要以为开了 PagedAttention 单请求延迟就会变快！事实上，因为内核每次读 K/V 多了一步查 Block Table 的间接寻址，单请求微基准里它甚至可能比连续布局慢 1%–3%；它的惊人提速来自显存翻倍释放后，批处理吞吐暴涨带来的系统级红利。"
    },
    {
      anchor: "Why contiguous KV cache allocation wastes memory",
      title: "算一笔显存浪费账：连续预分配是怎么吞掉 70% HBM 的？",
      badge: "OSTEP 破案 · 案发现场",
      md: String.raw`原文给出了早期引擎给**单条请求**预分配连续 KV 张量的简化形状：

$$\text{KV 槽位数/请求} = 2 \times \text{num\_layers} \times \text{num\_heads} \times \text{head\_dim} \times \text{max\_seq\_len}$$

（在现代 GQA 模型里，<code>num_heads</code> 对应 <code>num_kv_heads</code>，再乘上元素字节数如 FP16 = 2 Bytes 与批大小 $B$。）

**代入具体数字手算一次**，立刻感受到有多痛：
- 以 **Llama-3.1-8B**（GQA：<code>num_layers = 32</code>，<code>num_kv_heads = 8</code>，<code>head_dim = 128</code>，FP16 = <code>2 B</code>）为例：
  - 每 1 个 token 的 KV 显存 $= 2 \times 32 \times 8 \times 128 \times 2 = 131{,}072\text{ B} = \mathbf{128\text{ KB/token}}$。
  - 如果业务允许 <code>max_seq_len = 8192</code>，连续预分配方案就必须给**每一条**进来的请求一口气锁死 $8192 \times 128\text{ KB} = \mathbf{1.0\text{ GiB}}$！
  - 假设一张 80 GB GPU 装完权重和激活后还剩 **40 GiB** 给 KV Cache：按连续预分配，这张卡最多同时接 **40 条请求**。
  - 可真实流量里平均每条对话其实只有 **800 token**（真正只需 $100\text{ MB}$）——也就是说 **90% 的 KV 显存都在发呆**，卡本来能同时服务 400 人，却被硬生生卡死在 40 人！

原论文将这三种浪费拆得很细：**预留浪费（Reservation）**给未来可能生成的 token 占坑、**内部碎片（Internal）**按最大长度划拨却提前 <code>&lt;EOS&gt;</code> 结束、**外部碎片（External）**不同长度请求释放后留下拼不起来的空洞——三者叠加，实测有效利用率惨至 **20.4%–38.2%**。`,
      readTip: "左侧公式特意加了注释「before accounting for batch size and the number of bytes per element」—— 实战算容量时千万别漏乘 2 bytes (BF16/FP16) 或 1 byte (FP8)！",
      pitfall: "不少人在调 max_model_len 时觉得「反正不花钱，顺手设成 128K 吧」——在无分页老系统里这直接 OOM；即使开了 PagedAttention，部分引擎的激活缓冲或 CUDA Graph 仍受 max_model_len 影响，仍应按业务真实上限合理设置。"
    },
    {
      anchor: "How does PagedAttention work?",
      title: "操作系统分页照搬指南：Block Size 怎么选，以及它为什么撬动了整套现代引擎？",
      badge: "OSTEP 破案 · 架构映射与调参",
      md: String.raw`PagedAttention 把操作系统教科书里的虚拟内存原封不动搬进了 GPU：

| 操作系统虚拟内存 | PagedAttention KV 管理器 | 工程含义 |
|---|---|---|
| 进程（Process） | 单条推理请求（Sequence） | 各自认为自己拥有一块从 0 开始的连续 token 空间 |
| 虚拟页（Virtual Page） | 逻辑 KV Block（Logical Block） | 每块固定存 $B$ 个 token（如 16 个）的 K/V |
| 页表（Page Table） | 块表（Block Table） | 极小的整数索引数组，随请求传给 GPU Attention 内核 |
| 物理页帧（Physical Frame） | 物理 KV Block（Physical Block） | 启动时把可用 HBM 统一切成等大块池，任意借还，零外部碎片 |

**两个关键工程洞察（直接对应左侧 vLLM vs MAX 的配置 Tabs）**：
1. **Block Size 并非越大越好、也不是越小越好**：
   - 左侧可以看到 **vLLM** 默认 <code>--block-size 16</code>，而 **MAX** 示例用了 <code>--kv-cache-page-size 256</code>。
   - **块太小**（如 4）：Block Table 变大、GPU 读取离散小块时合并访存（memory coalescing）效率变差，内核开销上升。
   - **块太大**（如 256）：单块内连续访存更爽、适合大算子向量化，但**平均每条序列会浪费 $B/2 = 128$ 个 token 的尾块内部碎片**，而且后续做 Prefix Caching 时前缀必须按 256 token 对齐才能复用（不够 256 的共同前缀没法命中！）。
2. **为什么原文说它是整套优化的地基？**
   有了固定物理块 + 引用计数，**Continuous Batching** 才能随时插拔长短请求，**Prefix Caching** 才能按块哈希零拷贝复用，**KV Offloading** 才能像 OS 缺页换出（Swap Out / Swap In）一样把冷块搬到主机内存或 SSD！`,
      viz: {
        type: "svg",
        title: "Block Size 调参天平：小块（16 tok）vs 大块（256 tok）的四维权衡",
        sub: "为什么 vLLM 常用 16/32，而 MAX 等引擎在长上下文与特定内核下可选 128/256？",
        svg: `<svg viewBox="0 0 640 194" role="img" aria-label="KV Block Size 选小块与大块的碎片、内核效率与前缀复用权衡图">
  <rect x="18" y="16" width="286" height="162" rx="9" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="161" y="40" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-a)">小块策略（如 vLLM block-size = 16）</text>
  <text x="34" y="68" font-size="11.5" fill="var(--fig-good)">✓ 尾块平均浪费极小（仅 ~8 tokens/请求）</text>
  <text x="34" y="92" font-size="11.5" fill="var(--fig-good)">✓ Prefix Caching 命中粒度细（每 16 tok 可复用）</text>
  <text x="34" y="116" font-size="11.5" fill="var(--fig-good)">✓ 极适合短对话、高并发多租户场景</text>
  <text x="34" y="142" font-size="11.5" fill="var(--fig-warn)">△ 块表较长，极长上下文下查表与离散读略多</text>
  <text x="34" y="164" font-size="11" fill="var(--fig-muted)">命令：vllm serve ... --block-size 16</text>

  <rect x="336" y="16" width="286" height="162" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="479" y="40" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-c)">大块策略（如 MAX page-size = 256）</text>
  <text x="352" y="68" font-size="11.5" fill="var(--fig-good)">✓ 单块内存连续跨度大，GPU 访存吞吐更高</text>
  <text x="352" y="92" font-size="11.5" fill="var(--fig-good)">✓ 块表极小，长上下文与 DMA 卸载搬运更高效</text>
  <text x="352" y="116" font-size="11.5" fill="var(--fig-warn)">△ 尾块平均浪费 ~128 tokens（短回复占比偏高）</text>
  <text x="352" y="142" font-size="11.5" fill="var(--fig-warn)">△ 前缀复用需按 256 token 边界对齐才命中</text>
  <text x="352" y="164" font-size="11" fill="var(--fig-muted)">命令：max serve ... --kv-cache-page-size 256</text>
</svg>`,
        caption: "和操作系统默认 4 KB 页 vs HugePages（2 MB）完全一样的权衡：短请求高并发偏小块，超长上下文 + 异步卸载偏大块。"
      },
      readTip: "左侧最后两段把 PagedAttention 串联到了 Continuous Batching、Prefix Caching、KV Offloading——读完本篇，你已经拿到了打开后面三篇的同一把钥匙。",
      pitfall: "不要误以为 PagedAttention 能凭空「变出」显存：如果所有活跃请求加起来的真实 KV 总和本来就超过空闲 HBM，它依然会触发抢占（Preemption / Swap / Recompute）。它消灭的是碎片浪费，不是真实 KV 体积。"
    }
  ],
  checks: [
    {
      q: "为什么说 PagedAttention 和 FlashAttention 不是替代关系，而是互补关系？",
      a: String.raw`FlashAttention 是**内核层**优化，通过 SRAM 分块融合避免把 $O(N^2)$ 注意力分数矩阵写回 HBM；PagedAttention 是**服务层** KV 显存分配器，通过固定物理块和块表消除 60%–80% 的显存碎片以放大并发。现代引擎把二者结合（分页版 FlashAttention），既算得快又装得多。`
    },
    {
      q: "PagedAttention 彻底消除了外部碎片，为什么说它的浪费是「nearly zero」而不是绝对 0%？",
      a: String.raw`因为每条序列的**最后一个逻辑块**通常不会刚好填满（平均只填满半个 Block），会产生不超过 1 个 Block 的内部碎片。当 <code>block_size = 16</code> 而序列长几百上千 token 时，这部分浪费通常低于 4%。`
    },
    {
      q: "把 block_size 从 16 调大到 256，对短回复场景和 Prefix Caching 命中率会带来什么副作用？",
      a: String.raw`① 短回复（例如只生成 30 个 token）也要占用整块 256 槽，尾块内部碎片比例暴增；② 基于固定块哈希的 Prefix Caching 必须攒满完整的 256 token 块边界才能复用，如果两段 Prompt 共享了 240 个 token 就会一个块都命不中。`
    }
  ]
});
