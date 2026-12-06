window.IEGuide.register("books/web-books/llm-inference-handbook/docs/llm-inference-basics/how-does-llm-inference-work.md", {
  title: "LLM 推理内核解剖：4 个 Token 走完 Prefill、Decode 与 KV Cache",
  enTitle: "How does an LLM work?",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 18,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "OSTEP · 串行瓶颈与 KV 缓存破案",
  modelWhy: "这是整套 Foundations 里技术密度最高的一篇。直接背「Prefill 算力受限、Decode 访存受限」很容易流于口号；用 3Blue1Brown 的做法，跟踪 4 个具体 Token 走完从分词、因果掩码、矩阵乘法到 KV Cache 增长的每一步，所有公式与瓶颈自然水落石出。",
  tldr: "Decoder-only LLM 的推理天然分裂成性格截然相反的两半：**Prefill 把整段 Prompt 并行喂成大矩阵乘法（GEMM，算力受限，决定 TTFT）**；**Decode 每次只吐 1 个 Token，必须全量重读权重与持续膨胀的 KV Cache（GEMV，显存带宽受限，决定 ITL/TPOT）**。后续几乎所有推理优化都在解决这对物理矛盾。",
  crux: "为什么同样一张 H100，读入 2000 个 Prompt Token 只要几十毫秒（上万 tok/s），自己往外吐 200 个回复 Token 却要好几秒（每秒仅几十 tok/s）？盯住**「从 HBM 搬一次模型权重，到底算了几个 Token」**，谜底一秒揭开。",
  related: [
    { href: "ch/01-decode-loop.html", label: "主教程第 1 章：解码循环与两阶段" },
    { href: "ch/02-roofline.html", label: "主教程第 2 章：Roofline 与算术强度" },
    { href: "ch/07-attention.html", label: "主教程第 7 章：Attention 与 FlashAttention" },
    { href: "ch/10-kv-cache.html", label: "主教程第 10 章：KV Cache 与 PagedAttention" }
  ],
  glossary: [
    { en: "Token & Vocabulary", zh: "词元与词表", hint: "模型处理的最小语言单元（词/子词/字符）及固定映射字典，决定最后输出头维度" },
    { en: "RoPE", zh: "旋转位置编码", hint: "Rotary Positional Embeddings：在注意力点积中注入相对位置信息的主流方案" },
    { en: "Causal Mask", zh: "因果掩码", hint: "把未来位置注意力分数置为 −∞ 的下三角掩码，保证每个 Token 只能看过去" },
    { en: "Prefill Phase", zh: "预填充阶段", hint: "并行处理全部输入 Prompt、构建初始 KV Cache 并吐出第 1 个新 Token 的阶段" },
    { en: "Decode Phase", zh: "解码阶段", hint: "自回归逐字生成后续 Token、每步追加并重读 KV Cache 的内存带宽受限阶段" },
    { en: "KV Cache", zh: "键值缓存", hint: "保存历史 Token 在每层算出的 K/V 向量，用显存换算力避免 O(n²) 重复投影" },
    { en: "Context Window", zh: "上下文窗口", hint: "单次前向能容纳的最大总 Token 数；LLM 无原生记忆，多轮靠重发历史维持连贯" },
    { en: "dLLM (Diffusion LLM)", zh: "扩散语言模型", hint: "通过多步并行去噪一次性生成整段文本的新架构路线，打破逐字串行瓶颈" }
  ],
  heroViz: {
    type: "stepper",
    title: "4 个具体 Token 的完整一生：从 Prompt 并行 Prefill 到逐字 Decode",
    sub: "跟踪具体输入 [\"The\", \" cat\", \" sat\", \" on\"] 生成 \" the mat.\" 的 5 个关键时刻，直观看穿 GEMM vs GEMV 的算术强度悬崖！",
    steps: [
      {
        label: "① 分词与嵌入",
        svg: `<svg viewBox="0 0 640 198" role="img" aria-label="步骤1：4个Token分词为ID并嵌入为4xd矩阵">
  <defs>
    <marker id="hb-how-s1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>
  <text x="20" y="26" font-size="12" font-weight="600" fill="var(--fig-ink)">原始输入文本："The cat sat on"</text>
  <rect x="20" y="42" width="110" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="75" y="63" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">T0: "The"</text>
  <rect x="142" y="42" width="110" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="197" y="63" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">T1: " cat"</text>
  <rect x="264" y="42" width="110" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="319" y="63" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">T2: " sat"</text>
  <rect x="386" y="42" width="110" height="34" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="441" y="63" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">T3: " on"</text>

  <line x1="258" y1="80" x2="258" y2="104" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#hb-how-s1)"/>
  <text x="272" y="96" font-size="11" fill="var(--fig-muted)">Tokenizer 查表 → IDs [976, 3797, 7732, 319] → Embedding Lookup</text>

  <rect x="20" y="110" width="380" height="72" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="36" y="132" font-size="12" font-weight="600" fill="var(--fig-good)">输入隐藏矩阵 X ∈ R^(4 × d_model)</text>
  <text x="36" y="152" font-size="11" fill="var(--fig-ink)">每行是一个高维向量（如 Llama 3 8B 中 d_model = 4096）</text>
  <text x="36" y="170" font-size="11" fill="var(--fig-muted)">随后进入每层 Attention 时，通过 RoPE 旋转注入位置 0, 1, 2, 3</text>

  <rect x="420" y="110" width="200" height="72" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="520" y="135" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">KV Cache 状态</text>
  <text x="520" y="156" text-anchor="middle" font-size="12" fill="var(--fig-muted)">当前长度：0 tokens</text>
  <text x="520" y="173" text-anchor="middle" font-size="11" fill="var(--fig-muted)">尚未进入 Transformer 层</text>
</svg>`,
        metrics: [
          { label: "阶段", value: "Tokenize + Embed", tone: "accent" },
          { label: "活跃 Token 数", value: "4 个（Prompt 全部就绪）", tone: "good" },
          { label: "KV Cache 长度", value: "0", tone: "c" }
        ],
        note: "Prompt 在推理开始前就**完整已知**——这是 Prefill 能做大规模并行的根本前提。注意空格通常黏在词首（如 `\" cat\"`），不同模型的词表大小（32K–200K）直接影响最后输出头的矩阵大小。"
      },
      {
        label: "② Prefill 并行建缓存",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="步骤2：Prefill阶段4个Token并行做GEMM与因果注意力并写入KV Cache">
  <defs>
    <marker id="hb-how-s2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <rect x="18" y="16" width="188" height="172" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="112" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">并行矩阵乘 GEMM</text>
  <text x="112" y="57" text-anchor="middle" font-size="11" fill="var(--fig-ink)">X(4×d) × W_QKV(d×3d)</text>
  <rect x="34" y="70" width="156" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1"/>
  <text x="112" y="89" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">读一次权重 W</text>
  <text x="112" y="105" text-anchor="middle" font-size="11" fill="var(--fig-good)">同时算 4 个 Token!</text>
  <text x="112" y="135" text-anchor="middle" font-size="11" fill="var(--fig-muted)">真实长 Prompt L=2048 时</text>
  <text x="112" y="152" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">1 次权重搬运复用 2048 次</text>
  <text x="112" y="172" text-anchor="middle" font-size="11" fill="var(--fig-a)">→ Compute-bound 算力打满</text>

  <line x1="206" y1="102" x2="226" y2="102" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#hb-how-s2)"/>

  <rect x="230" y="16" width="176" height="172" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="318" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">4×4 因果掩码注意力</text>
  <text x="266" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">K0</text>
  <text x="300" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">K1</text>
  <text x="334" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">K2</text>
  <text x="368" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">K3</text>

  <rect x="252" y="64" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="286" y="64" width="28" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)"/>
  <rect x="320" y="64" width="28" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)"/>
  <rect x="354" y="64" width="28" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="300" y="79" text-anchor="middle" font-size="11" fill="var(--fig-muted)">-∞</text>
  <text x="334" y="79" text-anchor="middle" font-size="11" fill="var(--fig-muted)">-∞</text>
  <text x="368" y="79" text-anchor="middle" font-size="11" fill="var(--fig-muted)">-∞</text>

  <rect x="252" y="90" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="286" y="90" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="320" y="90" width="28" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)"/>
  <rect x="354" y="90" width="28" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="334" y="105" text-anchor="middle" font-size="11" fill="var(--fig-muted)">-∞</text>
  <text x="368" y="105" text-anchor="middle" font-size="11" fill="var(--fig-muted)">-∞</text>

  <rect x="252" y="116" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="286" y="116" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="320" y="116" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="354" y="116" width="28" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="368" y="131" text-anchor="middle" font-size="11" fill="var(--fig-muted)">-∞</text>

  <rect x="252" y="142" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="286" y="142" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="320" y="142" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="354" y="142" width="28" height="22" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="318" y="180" text-anchor="middle" font-size="11" fill="var(--fig-good)">下三角全并行一次算完</text>

  <line x1="406" y1="102" x2="426" y2="102" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#hb-how-s2)"/>

  <rect x="430" y="16" width="192" height="172" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="526" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">产物 1：填充 KV Cache</text>
  <rect x="446" y="48" width="160" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-good)"/>
  <text x="526" y="67" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">K[0..3], V[0..3]</text>
  <text x="526" y="83" text-anchor="middle" font-size="11" fill="var(--fig-muted)">每层存入 HBM 供后续复用</text>

  <text x="526" y="114" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">产物 2：吐出首字 T4</text>
  <rect x="446" y="124" width="160" height="50" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="526" y="145" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">采样 → T4: " the"</text>
  <text x="526" y="164" text-anchor="middle" font-size="11" fill="var(--fig-ink)">⏱ TTFT 计时到此结束!</text>
</svg>`,
        metrics: [
          { label: "计算形态", value: "GEMM（大矩阵 × 大矩阵）", tone: "good" },
          { label: "长 Prompt 算术强度", value: "≫ 295 FLOP/byte（H100 拐点）", tone: "good" },
          { label: "物理瓶颈", value: "Compute-bound（算力受限）", tone: "accent" },
          { label: "产出指标", value: "TTFT 结束 · KV 长度 = 4", tone: "good" }
        ],
        bars: [
          { label: "Tensor Core 算力利用率", pct: 88, text: "≈ 85–95% 吃饱", tone: "good" },
          { label: "HBM 带宽浪费率", pct: 12, text: "权重高度复用", tone: "good" }
        ],
        note: "Prefill 一石二鸟：**既填满了 $K_{0..3}, V_{0..3}$ 的 KV Cache，又拿最后位置 $T_3$ 的隐藏状态过输出头采样出了第 1 个新 Token $T_4=$ `\" the\"`**。由于所有输入并行算，搬一次权重服务 $L$ 个 Token，GPU 算力被吃得满满当当。"
      },
      {
        label: "③ Decode 第 1 步（带宽悬崖）",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="步骤3：Decode第1步只输入1个Token形成GEMV导致带宽受限">
  <defs>
    <marker id="hb-how-s3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-b)"/>
    </marker>
  </defs>
  <rect x="18" y="16" width="194" height="172" rx="8" fill="var(--gate-soft)" stroke="var(--fig-b)" stroke-width="1.5"/>
  <text x="115" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-b)">单向量乘矩阵 GEMV</text>
  <text x="115" y="57" text-anchor="middle" font-size="11" fill="var(--fig-ink)">仅喂入 T4(" the"): 1 × d</text>
  <rect x="32" y="70" width="166" height="48" rx="6" fill="var(--surface)" stroke="var(--fig-b)" stroke-width="1"/>
  <text x="115" y="89" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">全量搬运 16 GB 权重 W</text>
  <text x="115" y="107" text-anchor="middle" font-size="11" fill="var(--fig-ink)">却只为算这 1 个 Token!</text>
  <text x="115" y="138" text-anchor="middle" font-size="11" fill="var(--fig-muted)">算术强度暴跌至 ≈ 1 FLOP/B</text>
  <text x="115" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">99% 时间 Tensor Core 在发呆</text>
  <text x="115" y="174" text-anchor="middle" font-size="11" fill="var(--fig-b)">→ Memory-bound 带宽锁死</text>

  <line x1="212" y1="102" x2="232" y2="102" stroke="var(--fig-b)" stroke-width="1.5" marker-end="url(#hb-how-s3)"/>

  <rect x="236" y="16" width="204" height="172" rx="8" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.3"/>
  <text x="338" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">单行注意力 + KV 追加</text>
  <text x="338" y="58" text-anchor="middle" font-size="11" fill="var(--fig-ink)">算出 q4, k4, v4 并追加进缓存</text>
  <rect x="250" y="70" width="136" height="32" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="318" y="90" text-anchor="middle" font-size="11" fill="var(--fig-ink)">旧 KV: [0, 1, 2, 3]</text>
  <rect x="390" y="70" width="38" height="32" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="409" y="90" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">+4</text>
  <text x="338" y="124" text-anchor="middle" font-size="11" fill="var(--fig-ink)">q4 只与 K[0..4] 做 1×5 点积</text>
  <text x="338" y="144" text-anchor="middle" font-size="11" fill="var(--fig-muted)">天然无未来 Token，无需掩码</text>
  <text x="338" y="166" text-anchor="middle" font-size="11" fill="var(--fig-warn)">每步都要把全部旧 KV 从 HBM 读一遍!</text>

  <line x1="440" y1="102" x2="460" y2="102" stroke="var(--fig-b)" stroke-width="1.5" marker-end="url(#hb-how-s3)"/>

  <rect x="464" y="16" width="158" height="172" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="543" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">产出 T5</text>
  <rect x="480" y="58" width="126" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="543" y="85" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">T5: " mat"</text>
  <text x="543" y="126" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">⏱ 耗时 = 1 次 ITL</text>
  <text x="543" y="148" text-anchor="middle" font-size="11" fill="var(--fig-muted)">KV 长度：4 → 5</text>
  <text x="543" y="168" text-anchor="middle" font-size="11" fill="var(--fig-muted)">必须等 T5 算完才能算 T6</text>
</svg>`,
        metrics: [
          { label: "计算形态", value: "GEMV（1×d 向量 × d×d 矩阵）", tone: "bad" },
          { label: "单流算术强度", value: "≈ 1 FLOP/byte（FP16 权重）", tone: "bad" },
          { label: "物理瓶颈", value: "Memory-bound（HBM 带宽受限）", tone: "warn" },
          { label: "KV Cache 长度", value: "5 tokens（追加 k4, v4）", tone: "accent" }
        ],
        bars: [
          { label: "Tensor Core 算力利用率", pct: 3, text: "< 3% 严重饿死", tone: "bad" },
          { label: "HBM 显存带宽占用", pct: 92, text: "≈ 90% 顶满上限", tone: "warn" }
        ],
        note: "这就是「LLM 推理为什么慢」的第一性原理：在 FP16 下做一次权重乘加，$2$ FLOPs 需要读 $2$ 字节权重，**Batch=1 时算术强度 $\\approx 1\\text{ FLOP/byte}$**，而 H100 的算力/带宽平衡点高达 $\\approx 295\\text{ FLOP/byte}$！**所以想要解救 Decode，要么批处理凑大 $B$，要么量化缩小权重字节数，要么用投机解码一次校验多字。**"
      },
      {
        label: "④ Decode 持续循环与终止",
        svg: `<svg viewBox="0 0 640 198" role="img" aria-label="步骤4：Decode循环追加Token直到EOS并观察KV Cache线性膨胀">
  <rect x="18" y="18" width="604" height="58" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="32" y="40" font-size="12" font-weight="600" fill="var(--fig-ink)">生长中的序列与 KV Cache（每步 +1 槽位，不可变旧槽位只读不重算）：</text>
  <rect x="32" y="48" width="76" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="70" y="63" text-anchor="middle" font-size="11" fill="var(--fig-ink)">0: The</text>
  <rect x="114" y="48" width="76" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="152" y="63" text-anchor="middle" font-size="11" fill="var(--fig-ink)">1: cat</text>
  <rect x="196" y="48" width="76" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="234" y="63" text-anchor="middle" font-size="11" fill="var(--fig-ink)">2: sat</text>
  <rect x="278" y="48" width="76" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="316" y="63" text-anchor="middle" font-size="11" fill="var(--fig-ink)">3: on</text>
  <rect x="360" y="48" width="76" height="22" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="398" y="63" text-anchor="middle" font-size="11" fill="var(--fig-a)">4: the</text>
  <rect x="442" y="48" width="76" height="22" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="480" y="63" text-anchor="middle" font-size="11" fill="var(--fig-a)">5: mat</text>
  <rect x="524" y="48" width="84" height="22" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="566" y="63" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">6: . &lt;eos&gt;</text>

  <rect x="18" y="92" width="294" height="90" rx="8" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="32" y="114" font-size="12" font-weight="600" fill="var(--fig-ink)">3 种停止条件（满足其一即退出循环）</text>
  <text x="32" y="135" font-size="11" fill="var(--fig-muted)">1. 命中特殊结束符 &lt;eos&gt; / &lt;|eot_id|&gt;</text>
  <text x="32" y="153" font-size="11" fill="var(--fig-muted)">2. 命中用户配置的 stop word 停止串</text>
  <text x="32" y="171" font-size="11" fill="var(--fig-muted)">3. 达到 max_tokens 输出长度上限</text>

  <rect x="328" y="92" width="294" height="90" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="342" y="114" font-size="12" font-weight="600" fill="var(--fig-warn)">长序列隐患：KV Cache 成为新瓶颈</text>
  <text x="342" y="135" font-size="11" fill="var(--fig-ink)">Llama 3 8B (FP16) 单条 8K 序列 ≈ 1 GB KV</text>
  <text x="342" y="153" font-size="11" fill="var(--fig-ink)">80 GB 卡扣掉 16 GB 权重仅剩 ~64 GB</text>
  <text x="342" y="171" font-size="11" font-weight="600" fill="var(--fig-b)">理论上限 ≈ 60 并发，KV 比权重更早撑爆显存!</text>
</svg>`,
        metrics: [
          { label: "循环本质", value: "T₀..Tₙ₋₁ → Tₙ（严格串行）", tone: "warn" },
          { label: "KV 增长规律", value: "随序列长度 × 并发数线性增长", tone: "warn" },
          { label: "收尾步骤", value: "Detokenize 还原为人类可读文本", tone: "good" }
        ],
        note: "每生成 1 个新 Token，KV Cache 就长胖一格；而且在并发服务里，**不是权重、而是所有活跃请求的 KV Cache 总和决定了单卡最大并发上限**。"
      },
      {
        label: "⑤ 合池撞车：Prefill 堵死 Decode",
        svg: `<svg viewBox="0 0 640 198" role="img" aria-label="步骤5：同一GPU上新请求的Prefill抢占导致老请求Decode出现ITL尖刺">
  <text x="20" y="24" font-size="12" font-weight="600" fill="var(--fig-ink)">传统合池部署（Collocation）：单张 GPU 时间轴上两阶段互相撞车</text>

  <text x="20" y="54" font-size="11" font-weight="600" fill="var(--fig-ink)">请求 A (Decode)</text>
  <rect x="132" y="38" width="44" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="154" y="54" text-anchor="middle" font-size="11" fill="var(--fig-ink)">t1</text>
  <rect x="182" y="38" width="44" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="204" y="54" text-anchor="middle" font-size="11" fill="var(--fig-ink)">t2</text>

  <rect x="232" y="38" width="248" height="24" rx="4" fill="var(--gate-soft)" stroke="var(--fig-b)" stroke-dasharray="4 3"/>
  <text x="356" y="54" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">⏸ 被迫挂起干等！ITL 暴涨出现卡顿尖刺</text>

  <rect x="486" y="38" width="44" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="508" y="54" text-anchor="middle" font-size="11" fill="var(--fig-ink)">t3</text>
  <rect x="536" y="38" width="44" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="558" y="54" text-anchor="middle" font-size="11" fill="var(--fig-ink)">t4</text>

  <text x="20" y="96" font-size="11" font-weight="600" fill="var(--fig-ink)">请求 B (长 Prompt)</text>
  <rect x="232" y="78" width="248" height="28" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="356" y="96" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">🔥 4096-Token 重型 Prefill 霸占全部 SM</text>

  <rect x="20" y="124" width="292" height="60" rx="8" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="34" y="145" font-size="12" font-weight="600" fill="var(--fig-ink)">缓解方案 1：Chunked Prefill</text>
  <text x="34" y="165" font-size="11" fill="var(--fig-muted)">把长 Prefill 切成小块，穿插着让 Decode 走</text>

  <rect x="328" y="124" width="294" height="60" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="342" y="145" font-size="12" font-weight="600" fill="var(--fig-good)">彻底解法 2：PD Disaggregation</text>
  <text x="342" y="165" font-size="11" fill="var(--fig-ink)">Prefill 池与 Decode 池物理拆机，只传 KV Cache</text>
</svg>`,
        metrics: [
          { label: "干扰本质", value: "同一时刻 GPU 无法兼顾重算力与低延迟", tone: "bad" },
          { label: "线上症状", value: "流式输出突然停顿几百毫秒（ITL 尖刺）", tone: "bad" },
          { label: "演进方向", value: "Chunked Prefill → PD 分离架构", tone: "good" }
        ],
        note: "这正是 DistServe 与现代大模型集群推行 **Prefill-Decode Disaggregation（PD 分离）** 的物理根源：把「爱吃算力」的 Prefill 和「爱吃带宽、怕卡顿」的 Decode 分房住，互不干扰！"
      }
    ],
    caption: "点击上方 5 个步骤标签，完整走一遍 4 个 Token 如何催生出整个现代 LLM 推理优化学科。"
  },
  sections: [
    {
      anchor: "What are tokens and tokenization?",
      title: "① 最小输入单元：Token、词表与你容易忽略的输出头代价",
      badge: "3B1B 第 1 步 · 最小具体单元",
      md: "原文用一句经典英文例句演示了分词：\n`The quick brown fox jumps over the lazy dog.` → 10 个 Token（含句号，且词首空格被归并进子词里，如 `\" quick\"`），映射为 10 个整数 ID。\n\n从**推理性能工程**视角，Tokenization 藏着 3 个极其实际的后果：\n1. **同样语义，不同语言/词表的 Token 数差 $2\\times\\text{–}3\\times$**：中文、代码、JSON 括号如果切得很碎，你的 Prefill 长度、Decode 步数、KV Cache 占用与 API 账单会同步翻倍。\n2. **词表越大并非全无代价**：正如原文在 Decode 一节补充的，最后一层输出头 `lm_head` 是一个 $d_{\\text{model}} \\times |V|$ 的大矩阵。当词表 $|V|$ 从 32,000（Llama 2）扩张到 128,256（Llama 3）甚至 150K+，每次生成都要对十几万个候选词算 logits 和 softmax，**输出头本身的显存和计算占比显著上升**。\n3. **Tokenizer 本身跑在 CPU 上**：高并发下如果用纯 Python 慢速分词器，高 QPS 短请求甚至会在进入 GPU 之前就卡死在 CPU 分词线程上（现代引擎普遍用 Rust 版 `tiktoken` / `tokenizers`）。",
      readTip: "左侧原文给出了一组具体的 GPT-5 Tokenizer 输出，注意观察前导空格如何被编进 Token（如 `\" brown\"`），这就是为什么有时 Prompt 里多敲一个尾随空格会让模型行为微微变化。",
      pitfall: "不要用「字符数 ÷ 4」去估算中文或代码任务的 KV Cache——英文约 1 token ≈ 0.75 词，而中文常见 1–2 个汉字对应 1–2 个 token，实测务必直接跑目标模型的真实 Tokenizer。"
    },
    {
      anchor: "What's inside an LLM?",
      title: "② Decoder-only 三段式解剖：每一段在推理时花钱在哪？",
      badge: "3B1B 第 2 步 · 结构拆解",
      md: "现代生成式 LLM 几乎清一色是 **Decoder-only Transformer**，拆开只有 3 段，每段对应推理系统里的不同热点：\n\n1. **输入表示（Embedding + RoPE）**：把离散整数 ID 查表变成 $d_{\\text{model}}$ 维稠密向量。注意位置编码不再像初代 Transformer 那样用固定正弦表加在输入上，现代模型（Llama / Qwen / DeepSeek 等）普遍用 **RoPE（旋转位置编码）**，直接在每层 Attention 里对 $Q, K$ 向量按位置角度旋转——这意味着 **KV Cache 里存的 $K$ 已经绑定了绝对位置信息**（前缀移位后不能直接乱拼）。\n2. **Transformer 层堆叠（Attention + FFN）**：主体算力与显存大户（如 32 层或 80 层）。\n   - **Self-Attention**：唯一在**不同 Token 之间混合信息**的地方 → 催生了 KV Cache、GQA/MLA、FlashAttention。\n   - **FFN（前馈网络 / SwiGLU 或 MoE）**：对每个 Token **各自独立**做非线性变换，但参数量通常占全模型 $65\\%\\text{–}75\\%$ → Decode 时搬运权重的最大头！\n3. **输出头（LM Head → Logits）**：把最后一层隐藏向量投影成词表大小 $|V|$ 的原始打分（logits），交给采样器挑出下一个 Token。",
      readTip: "左侧原文最后一句话是全篇题眼：「Many inference optimizations target either attention computation or the KV cache that attention uses during generation.」抓住 Attention 和 FFN 权重搬运这两条主线即可。",
      pitfall: "别把 Self-Attention 当成参数量最大的模块：在稠密 Transformer 里，FFN 才是吃掉三分之二权重显存的大户；Attention 之所以成为推理头号优化目标，是因为它既有 $O(L^2)$ 计算又生出了动态膨胀的 KV Cache。"
    },
    {
      anchor: "The attention mechanism",
      title: "③ 用最小数字直觉看懂 Q/K/V 检索与 $\\frac{QK^\\top}{\\sqrt{d_k}}$",
      badge: "3B1B 第 3 步 · 几何与公式",
      md: "不要被三个字母吓住，把 Attention 当成一次**「可微分的软哈希表检索」**：\n- **Query ($Q$)**：「我现在要查什么信息？」（例如看到 `bank` 时发出查询：前文是金融还是地理？）\n- **Key ($K$)**：「我这个位置能提供哪类线索？」（`river` 的 $K$ 喊着「我是地理水文词」）\n- **Value ($V$)**：「如果你选中了我，我实际递给你的语义内容是什么？」\n\n用 3 步极简算例把公式长出来（假设 $d_k = 4$，故 $\\sqrt{d_k} = 2$）：\n1. **打分（只用 $Q$ 和 $K$，$V$ 完全不参与）**：拿当前词的 $q$ 与历史各词 $k_i$ 做点积并除以 $\\sqrt{d_k}$：\n   $$\\text{score}_i = \\frac{q \\cdot k_i}{\\sqrt{d_k}}$$\n   *为什么要除以 $\\sqrt{d_k}$？* 若向量维度 $d_k=128$，点积数值动辄几十上百，直接进 Softmax 会饱和成极端 one-hot（梯度消失、权重极化）；除以 $\\sqrt{d_k}$ 把方差拉回 $O(1)$。\n2. **归一化成权重**：对允许看见的位置做 Softmax，得到和为 1 的注意力权重 $a_i$。\n3. **按权重加权求和 $V$**：$\\text{out} = \\sum_i a_i v_i$。于是 `\"river bank\"` 里的 `bank` 吸进了河岸语义，`\"bank account\"` 里的 `bank` 吸进了银行语义。\n\n最后记住一句通向 KV Cache 的桥梁：**每个位置算出来的 $k_i, v_i$，就是稍后要塞进 KV Cache 的本体。**",
      readTip: "左侧原文用 `river bank` vs `bank account` 一句话点透了上下文消歧的本质，非常直观。",
      pitfall: "很多初学者误以为 $W_Q, W_K, W_V$ 是每个位置各有一套权重——错！它们是**所有 Token 位置共享**的投影矩阵，区分位置靠的是输入内容差异与 RoPE 旋转。"
    },
    {
      anchor: "The attention mask",
      title: "④ 因果掩码下三角：为什么它既是规则，也是 KV Cache 成立的数学前提？",
      badge: "3B1B 第 4 步 · 视觉几何",
      md: "原文讲了两类掩码：**因果掩码（Causal / Look-ahead Mask）**和**填充掩码（Padding Mask）**。\n\n其中因果掩码把矩阵右上角（未来位置 $j > i$）的分数在 Softmax 之前设为 $-\\infty$，由于 $e^{-\\infty} = 0$，未来 Token 的权重严格归零。\n\n从推理工程视角，这个下三角结构带来**两个极其关键的推论**：\n1. **为什么掩码只在训练和 Prefill 起作用，单步 Decode 不用？**\n   因为 Prefill 一次性并行算 $L$ 个 Token，不遮住右上角，$T_0$ 就会偷看到 $T_3$；而单步 Decode 时缓存里**物理上只存在过去已经生成的 Token**，根本没有「未来 Token」可偷看！\n2. **为什么 KV Cache 在数学上 100% 精确等价、绝不近似？**\n   正因为有因果掩码，第 $i$ 个 Token 的隐藏状态、以及它投影出的 $k_i, v_i$，**只依赖于 $0..i$，永远不会受后面新生成的第 $i+1, i+2, \\dots$ 个 Token 影响**！一旦算完，它们就是**终生不可变（Immutable）**的，放心存进显存反复复用即可。",
      viz: {
        type: "svg",
        title: "因果掩码与 Prefill vs Decode 两阶段物理特征对照",
        sub: "左侧看因果下三角为何保证历史 K/V 永久不可变；右侧看两阶段在算力与带宽上的截然分裂。",
        svg: `<svg viewBox="0 0 640 258" role="img" aria-label="因果掩码下三角与Prefill和Decode两阶段物理特性对比图">
  <rect x="16" y="16" width="250" height="226" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="141" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">因果掩码（下三角不可逆依赖）</text>

  <text x="86" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T0</text>
  <text x="128" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T1</text>
  <text x="170" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T2</text>
  <text x="212" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T3</text>

  <text x="48" y="84" text-anchor="end" font-size="11" fill="var(--fig-muted)">Q0</text>
  <rect x="68" y="68" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="86" y="84" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">✓</text>
  <rect x="110" y="68" width="36" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="128" y="84" text-anchor="middle" font-size="11" fill="var(--fig-muted)">−∞</text>
  <rect x="152" y="68" width="36" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="170" y="84" text-anchor="middle" font-size="11" fill="var(--fig-muted)">−∞</text>
  <rect x="194" y="68" width="36" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="212" y="84" text-anchor="middle" font-size="11" fill="var(--fig-muted)">−∞</text>

  <text x="48" y="114" text-anchor="end" font-size="11" fill="var(--fig-muted)">Q1</text>
  <rect x="68" y="98" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="110" y="98" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="152" y="98" width="36" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="170" y="114" text-anchor="middle" font-size="11" fill="var(--fig-muted)">−∞</text>
  <rect x="194" y="98" width="36" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="212" y="114" text-anchor="middle" font-size="11" fill="var(--fig-muted)">−∞</text>

  <text x="48" y="144" text-anchor="end" font-size="11" fill="var(--fig-muted)">Q2</text>
  <rect x="68" y="128" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="110" y="128" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="152" y="128" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="194" y="128" width="36" height="24" rx="4" fill="var(--surface)" stroke="var(--fig-line)"/>
  <text x="212" y="144" text-anchor="middle" font-size="11" fill="var(--fig-muted)">−∞</text>

  <text x="48" y="174" text-anchor="end" font-size="11" fill="var(--fig-muted)">Q3</text>
  <rect x="68" y="158" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="110" y="158" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="152" y="158" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <rect x="194" y="158" width="36" height="24" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)"/>

  <text x="141" y="206" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">历史 K/V 绝不受未来影响</text>
  <text x="141" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">→ KV Cache 与 Prefix Cache 的数学基石</text>

  <rect x="282" y="16" width="342" height="106" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="298" y="38" font-size="13" font-weight="600" fill="var(--fig-a)">阶段 1：Prefill（预填充）</text>
  <text x="298" y="59" font-size="11" fill="var(--fig-ink)">• 并行处理全部 L 个输入 Token → 矩阵乘矩阵（GEMM）</text>
  <text x="298" y="78" font-size="11" fill="var(--fig-ink)">• 算术强度高 → Compute-bound（吃满 Tensor Core）</text>
  <text x="298" y="97" font-size="11" font-weight="600" fill="var(--fig-good)">• 关键指标：TTFT（首字延迟） · 产物：初始 KV Cache</text>

  <rect x="282" y="136" width="342" height="106" rx="10" fill="var(--gate-soft)" stroke="var(--fig-b)" stroke-width="1.4"/>
  <text x="298" y="158" font-size="13" font-weight="600" fill="var(--fig-b)">阶段 2：Decode（逐字解码）</text>
  <text x="298" y="179" font-size="11" fill="var(--fig-ink)">• 每次仅喂入 1 个新 Token → 向量乘矩阵（GEMV）</text>
  <text x="298" y="198" font-size="11" fill="var(--fig-ink)">• 每步重读全量权重 + 历史 KV → Memory-bound（卡带宽）</text>
  <text x="298" y="217" font-size="11" font-weight="600" fill="var(--fig-b)">• 关键指标：ITL / TPOT · 并发瓶颈：KV 显存上限</text>
</svg>`,
        caption: "这张图是整个推理工程的「总原理图」：左图解释了为何能缓存 KV，右图解释了为何要拆解优化 Prefill 与 Decode。"
      },
      readTip: "左侧原文特别说明：因果掩码不是可选超参，而是 Decoder-only 架构的固有约束；另外现代引擎（vLLM/FlashAttention varlen）已通过变长打包消除了传统 Padding Token 的算力浪费。",
      pitfall: "使用双向注意力的 Encoder-only 模型（如 BERT）或 Diffusion LLM 没有因果掩码，因此无法像自回归 Decoder 那样直接套用单向增量 KV Cache。"
    },
    {
      anchor: "Prefill",
      title: "⑤ 第一阶段 Prefill：一次吃下整段 Prompt 的大矩阵狂欢",
      badge: "3B1B 第 5 步 · 算力受限阶段",
      md: "当用户提交一段 $L$ 个 Token 的 Prompt，Prefill 一次性做完 3 件事：\n1. 全部 $L$ 个 Token 查表嵌入，拼成矩阵 $X \\in \\mathbb{R}^{L \\times d}$；\n2. 逐层穿过 Transformer，计算全量 $Q, K, V$ 与带因果掩码的自注意力（复杂度在标准注意力下随 $L^2$ 增长，但矩阵投影随 $L$ 线性增长）；\n3. **把每层算出的 $K, V$ 写进显存成为 KV Cache**，并拿最后一个位置 $T_{L-1}$ 的输出采样出第 1 个回复词 $T_L$。\n\n为什么 Prefill 几乎总是 **Compute-bound（算力受限）**？\n算一笔小账：假设权重矩阵 $W$ 是 FP16（2 字节/参数），一次前向每个参数贡献 $2$ FLOPs（一次乘、一次加）。当你一次喂入 $L=1024$ 个 Token：\n$$\\text{算术强度} \\approx \\frac{2 \\times L \\times |W|}{2 \\times |W|} = L = 1024\\text{ FLOP/byte}$$\nH100 的算力/带宽脊点（Ridge Point）约 $295\\text{ FLOP/byte}$，$1024 \\gg 295$，所以计算单元直接满载，**优化 Prefill（即压低 TTFT）的核心是提算力（FP8 Tensor Core）、省重复算（Prefix Caching）或用 Tensor Parallelism 并行切分。**",
      readTip: "左侧原文点出 Prefill 的核心度量就是 TTFT（Time to First Token），但别忘了线上真实 TTFT = 排队时间 + Prefill 计算时间。",
      pitfall: "短 Prompt（比如只有 16 个 Token 的单条问候）在 Batch=1 时，Prefill 的算术强度其实也很低，同样会落回 Memory-bound——「Prefill 算力受限」的前提是总输入 Token 数 $B \times L$ 跨过了硬件脊点。"
    },
    {
      anchor: "Decode",
      title: "⑥ 第二阶段 Decode：每吐 1 字搬空一次显存 + 手算 Llama 3 8B 的 1 GB KV Cache",
      badge: "3B1B 第 6 步 · 带宽地狱与手算验证",
      md: "进入 Decode 后，画风突变：模型必须**严格串行**地用 $T_0..T_{n-1}$ 推出 $T_n$，再拿 $T_n$ 推出 $T_{n+1}$。\n\n每走 1 步，GPU 要干两件疯狂吃显存带宽的事：\n1. 把整个模型的权重从 HBM 搬进片上 SRAM 扫一遍（例如 8B FP16 模型 = **16 GB**）；\n2. 把这条请求历史所有层、所有 Token 的 KV Cache 全部读一遍，与新算出的 $q_n$ 做点积。\n\n**让我们亲手验算原文 FAQs 里给出的 Llama 3 8B 经典数字**（原文说：FP16 下单条 8K 序列占约 **1 GB KV Cache**，80 GB 卡扣掉 16 GB 权重最多塞约 **60 条**并发）：\n\n查 Llama 3 8B 的真实架构参数：层数 $N_{\\text{layer}} = 32$，使用 GQA 后 KV 头数 $n_{\\text{kv}} = 8$，每头维度 $d_h = 128$，K 和 V 共 $2$ 份，FP16 占 $2$ 字节：\n$$\\text{每 Token KV 大小} = 2 \\times N_{\\text{layer}} \\times n_{\\text{kv}} \\times d_h \\times 2\\text{ B} = 2 \\times 32 \\times 8 \\times 128 \\times 2 = 131{,}072\\text{ B} = 128\\text{ KiB}$$\n乘以 $8\\text{K} = 8192$ 个 Token：\n$$8192 \\times 128\\text{ KiB} = 1{,}048{,}576\\text{ KiB} = \\mathbf{1.0\\text{ GiB!}}$$\n80 GB 卡减去 16 GB 权重再扣去少量运行时激活与 CUDA 上下文（约 3–4 GB），剩下约 60 GB ÷ 1 GB/序列 $\\approx \\mathbf{60\\text{ 条并发上限}}$！\n\n**这就是为什么原文强调：生产服务里，先撑爆显存、锁死并发上限的通常不是模型权重，而是 KV Cache！**",
      readTip: "左侧原文在这一节末尾引出了 4 条围绕 KV Cache 的王牌优化：PagedAttention（防碎片）、Prefix Caching（跨请求共享前缀）、KV Offloading（卸载到 CPU/SSD）、PD Disaggregation（拆池传 KV）。",
      pitfall: "很多初学者算 KV Cache 时错把总注意力头数 $n_q=32$ 代进公式，算成 4 GB 而不是 1 GB——现代主流模型（Llama 3 / Qwen / DeepSeek）全都采用了 **GQA（Grouped-Query Attention）** 或 **MLA**，算 KV 一定要用 **$n_{\text{kv}}$**！"
    },
    {
      anchor: "Collocating prefill and decode",
      title: "⑦ 为什么 Prefill 和 Decode 住在一起会互相「堵车」？",
      badge: "OSTEP 破案 · 冲突爆发点",
      md: "传统推理引擎把 Prefill 和 Decode 放在同一张 GPU 上混跑（Collocation），听起来省事，一上高并发立刻暴露出**结构性冲突**：\n\n- **算力 vs 带宽的性格冲突**：Prefill 想要把 SM 算力拉到 100%，往往一跑就是 200–800 ms；Decode 只需要很低的单步时间（比如 20 ms），但极其害怕被打断。\n- **相互干扰（Prefill-Decode Interference）**：当老请求 A 正在以 25 ms/tok 顺滑吐字时，新请求 B 带着一段 8K 长文档杀进来做 Prefill，整张卡被 B 霸占 500 ms——请求 A 的用户屏幕瞬间卡住半秒（ITL 暴涨 20 倍！）；反过来，为了照顾 A 频繁切回 Decode，又会拖慢 B 的 TTFT。\n\n工业界演进出了两代解法：\n1. **同卡缓解：Chunked Prefill**（如 vLLM/Sarathi-Serve）：把 B 的 8K Prefill 切成 16 块 512-token 小块，每块搭着 A 的 Decode 一起算，大幅削平 ITL 尖刺；\n2. **彻底解耦：Prefill-Decode Disaggregation（PD 分离）**（如 DistServe / Mooncake / Dynamo）：专门划出 Prefill 机器池和 Decode 机器池，各自按最优并行度与卡型配置，Prefill 完通过高速 RDMA/NVLink 把 KV Cache 传给 Decode 节点。",
      readTip: "左侧原文虽然只写了短短两段，却直接埋下了后面整个 `Prefill-Decode Disaggregation` 专题的动机，务必记住「一次只能跑一种最优形态、互相抢占导致 ITL 抖动」这个根因。",
      pitfall: "PD 分离不是零成本银弹：节点间传输几百 MB 到几 GB 的 KV Cache 高度依赖高速互联（NVLink / InfiniBand RDMA），在低带宽以太网或极短 Prompt 场景下，传 KV 的延迟可能抵消分离收益。"
    },
    {
      anchor: "What is a context window and how does it work in LLM inference?",
      title: "⑧ LLM 其实每一轮都在「失忆」：多轮对话与 Prefix Caching 的真相",
      badge: "3B1B 第 7 步 · 状态真相",
      md: "新手最常有的误解是「ChatGPT 记住了我刚才说的话」。原文一针见血地打破幻觉：**LLM 本身是完全无状态的（Stateless），没有任何持久记忆！**\n\n所谓多轮对话，其实是客户端/后端在底层**每次都把「历史第 1 轮 + 第 2 轮 + … + 本轮新问题」整坨重新拼成一个越来越长的 Prompt 发给模型**：\n- 第 1 轮发 200 tokens，模型回 300 tokens；\n- 第 2 轮必须重发 $200 + 300 + 100 = 600$ tokens；\n- 第 10 轮可能每次都在重发 15,000 tokens！\n\n如果每次都老实重算前面 14,900 个历史 Token 的 Prefill，算力与 TTFT 会呈**二次方（$O(\\text{turns}^2)$）灾难性爆炸**。\n\n救星就是 **Prefix Caching（前缀缓存 / KV 跨请求复用）**：\n- 单请求内复用旧 Token 的 KV → 叫 **KV Cache**；\n- **跨请求**把前面一模一样的对话历史（或共享 System Prompt）的 KV Cache 留下来，下一轮来了直接跳过前 14,900 个 Token 的 Prefill、只算最后新增的 100 个 Token → 叫 **Prefix Caching**！",
      readTip: "留意左侧原文最后一句的精准术语区分：单次 Decode 内部复用叫 KV cache，跨多次请求复用共享前缀的 KV 叫 Prefix caching。",
      pitfall: "Prefix Caching 要求前缀 **Token ID 逐字完全一致**。如果在 System Prompt 最开头塞了一个每秒变化的 `Current time: 14:23:05`，就会导致 100% 缓存穿透失效！永远把动态字段放在 Prompt 末尾。"
    },
    {
      anchor: "Diffusion LLMs (dLLMs)",
      title: "⑨ 跳出自回归枷锁：Diffusion LLM 如何把逐字吐变成「整幅去噪」？",
      badge: "前沿拓展 · 架构跃迁",
      md: "既然自回归逐字解码（Autoregressive Decoding）的串行依赖是 Decode 慢的万恶之源，有没有办法从架构根子上干掉它？\n\n原文介绍了近年最受瞩目的新路线——**Diffusion LLMs（dLLMs，扩散语言模型）**，例如 Inception AI 的 **Mercury** 与 Google DeepMind 的 **Gemini Diffusion**：\n1. 不再从左到右一个字一个字蹦，而是先在目标长度上铺满一团离散「噪声/掩码占位」；\n2. 通过有限步（例如十几步到几十步）并行前向迭代「去噪」，每步同时修正整段话里的多个位置；\n3. 整段回答像照片对焦一样**并行清晰浮现**。\n\n它的双重潜力在于：**吞吐上**打破了「生成 500 字必须搬运 500 次模型权重」的带宽魔咒（有望提速数倍至 $10\\times$）；**能力上**天然支持双向视野与边生成边全局修改，非常适合代码补全、编辑改写与数学推理。",
      readTip: "左侧原文对现状的判断非常冷静务实：目前生产主流依然是自回归 Decoder-only 架构，dLLM 属于值得持续跟踪的下一代范式。",
      pitfall: "dLLM 也有自己的工程新难题：由于缺乏单向因果掩码，传统精准 KV Cache 不能直接照搬，且事先需要确定/管理生成块长度，目前生态、长上下文支持与质量稳定性仍在追赶主流自回归模型。"
    },
    {
      anchor: "FAQs",
      title: "⑩ 5 道高频面试与架构快问快答：把全篇零散知识拧成钢丝",
      badge: "3B1B 收束 · 术语归位",
      md: "原文末尾的 5 个 FAQ 含金量极高，直接帮你把 5 个最容易被面试官或同事追问的细节一口气封死：\n\n1. **所有 LLM 都是 Decoder-only 吗？**\n   不是。还有 **Encoder-only**（BERT/RoBERTa：一次前向无自回归，适合分类与向量检索）和 **Encoder-Decoder**（T5/BART：编码一次 + 解码自回归）。但现代对话/代码大模型几乎清一色是 **Decoder-only**，本手册默认「LLM = Decoder-only」。\n2. **KV Cache 为什么能提速、又为什么卡并发？**\n   因为历史 Token 的 $K, V$ 永不变，缓存后第 1,000 步不用重算前 999 个词；代价是随长度线性膨胀（Llama 3 8B FP16 下 8K 上下文 = 1 GB，80 GB 卡扣掉 16 GB 权重仅够 ~60 条并发）。\n3. **Token 是怎么采样出来的？（Temperature 的数学作用）**\n   模型输出的是原始打分 logits $z_i$，采样前先除以温度 $T$ 再过 Softmax：\n   $$P_i = \\frac{\\exp(z_i / T)}{\\sum_j \\exp(z_j / T)}$$\n   - $T$ 越低（趋近 0），高分项被指数级拉爆，分布越尖锐（趋近贪心确定输出）；\n   - $T$ 越高，差距被压扁，分布越平坦（更有创意但也更容易胡言乱语）；之后再叠 Top-k / Top-p 截断长尾噪声。\n4. **单次推理完整 5 步循环**：分词 → Prefill 建 KV → Decode 循环（算分布 + 采样）→ 遇停词/EOS/上限终止 → Detokenize。\n5. **LLM 推理慢的两大根本原因**：① **串行逐字解码**限制并行度；② **显存带宽瓶颈**（每步反复重读权重与膨胀的 KV Cache）。",
      readTip: "重点核对原文 FAQ #1 的三种 Transformer 架构对比表，以及 FAQ #2 里 Llama 3 8B 的 1 GB / 16 GB / 60 sequences 实例，这组数字非常值得背下来做量级锚点。",
      pitfall: "不要以为把 `temperature=0` 就 100% 保证跨机器完全逐字节确定性输出——GPU 浮点归约顺序与动态批处理尺寸变化仍可能导致边界 logits 翻盘（详见后续 `Deterministic Inference` 章节）。"
    }
  ],
  checks: [
    {
      q: "为什么说「因果掩码（Causal Mask）」是 KV Cache 在数学上严格成立、零精度损失的前提？",
      a: "因果掩码强制位置 $i$ 的 Token 只能关注 $0..i$ 而无法看到任何未来位置 $j>i$。这意味着一旦位置 $i$ 的隐藏状态与 $k_i, v_i$ 计算完成，后续无论新生成多少个 Token，都不会反过来改变 $k_i, v_i$ 的数值——因此缓存它们并直接复用与每次从头重算在数学上完全等价。"
    },
    {
      q: "请不看笔记，手算一遍：一个 32 层、$n_{\text{kv}}=8$、$d_h=128$ 的模型在 FP16 下，单条 8192 Token 序列的 KV Cache 占多少显存？如果换成 FP8 KV Cache 呢？",
      a: "每 Token 占用 $= 2\\text{ (K\\&V)} \\times 32 \\times 8 \\times 128 \\times 2\\text{ B} = 131{,}072\\text{ B} = 128\\text{ KiB}$。8192 Token 共占 $8192 \\times 128\\text{ KiB} = 1{,}048{,}576\\text{ KiB} = \\mathbf{1.0\\text{ GiB}}$。若启用 FP8 KV Cache（每元素 1 字节），体积直接减半为 **0.5 GiB**，同等显存下理论最大并发直接翻倍！"
    },
    {
      q: "为什么在传统单卡合池部署下，一个新进来的 8K 长 Prompt 会把正在顺畅吐字的老用户直接「卡顿半秒」？如何解决？",
      a: "因为 8K Prompt 的 Prefill 是极重的 compute-bound 矩阵操作，会独占 GPU 算力数百毫秒；期间正在跑的 Decode 请求无法拿到 GPU 时间片，导致相邻两字间隔（ITL）骤增出现明显卡顿。短期可用 **Chunked Prefill** 把长 Prefill 切片穿插执行；大规模高 SLO 场景则用 **Prefill-Decode Disaggregation（PD 分离）**把两类负载拆到独立机器池。"
    }
  ]
});
