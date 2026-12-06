window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/speculative-decoding.md", {
  title: "投机解码（Speculative Decoding）：用闲置算力一次验多步，且数学严格 100% 无损",
  enTitle: "Speculative decoding",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 15,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型：3Blue1Brown · 无损拒绝采样几何与加速比公式",
  modelWhy: "投机解码藏着推理工程最迷人的魔术：「小模型随便猜、大模型一次并行验，居然能把单用户吐字速度翻 2–6 倍，还保证输出概率分布丝毫不变」。先用 OSTEP 锁定带宽闲置难题，再用 3B1B 几何直觉证明为何严格无损，最后把 7 大流派（含最新 EAGLE-3 / DFlash / DSpark）与自适应调度一网打尽。",
  tldr: "自回归 Decode 是严重**访存受限**的串行循环：读 140 GB 权重只算 1 个 token，GPU 95% 算力在发呆。**投机解码用极廉价的草稿器一口气猜 $\\gamma$ 步，再让大模型在一次前向里并行校验这 $\\gamma$ 个 token**——读一次权重干 $(\\gamma+1)$ 倍的活，配合**修正拒绝采样**严格保证输出分布与原大模型 100% 一致；成败关键在于接受率 $\\alpha$、投机步数 $\\gamma$ 与线上并发度是否撞上算力墙。",
  crux: "每个新 token 都严格依赖前一个 token，看起来天生只能一个字一个字串行吐——**怎样在「不破坏因果依赖、不牺牲哪怕 0.1% 输出质量」的前提下，把串行解码撬出并行度，让低并发单用户的吐字速度翻两三倍？**",
  related: [
    { href: "ch/11-speculative.html", label: "第 11 章 · 投机解码原理、证明与经济学" },
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline：为什么并行验 5 个字几乎不加时" },
    { href: "ch/01-decode-loop.html", label: "第 1 章 · 自回归 Decode 循环结构" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · Tensor Parallelism 与多卡并发交互" }
  ],
  glossary: [
    { en: "Draft Model / Target Model", zh: "草稿模型 / 目标大模型", hint: "小模型快猜 γ 个候选 token，大模型单次并行打分验收" },
    { en: "Acceptance Rate (α)", zh: "单步接受率 α", hint: "草稿模型与目标模型分布吻合度的核心度量，直接决定加速比" },
    { en: "Acceptance Length (τ)", zh: "平均接受长度 τ", hint: "每轮验证平均白赚的总 token 数（含大模型兜底补发的第 h+1 个）" },
    { en: "Tree Attention", zh: "树形并行验证", hint: "Medusa / EAGLE-2 一次验证一整棵多分支候选树，压榨更高接受长度" },
    { en: "Block Diffusion Drafting (DFlash)", zh: "块扩散并行起草", hint: "不再逐字串行猜 γ 步，而是用轻量块扩散单次前向吐出整块草稿" },
    { en: "Multi-modal Collision / Suffix Decay", zh: "多模态碰撞 / 后缀衰减", hint: "并行起草因各位置互不可见拼出「Of problem」等错配，DSpark 用半自回归修正化解" }
  ],
  heroViz: {
    type: "widget",
    widget: "W5",
    title: "互动试算 · 投机解码经济学（接受率 α × 步数 γ × 草稿成本比 c）",
    sub: "试试把 α 降到 0.45 或把 c 调高：感受一下何时从「狂赚 2.5×」瞬间滑入「低于 1× 倒贴算力」的亏损区！",
    caption: "公式对应原文 Leviathan et al.：τ = (1 - α^(γ+1)) / (1 - α)，墙钟加速比 = τ / (γ·c + 1)。注意这里假设目标验证一步耗时近似常数（低并发访存受限成立）。"
  },
  sections: [
    {
      anchor: "Why speculative decoding",
      title: "核心难题（The Crux）：GPU 算力闲着发呆，为什么一次多验几个字几乎不要钱？",
      badge: "OSTEP 破案 · 两大物理前提",
      md: "自回归解码把 GPU 逼进了最尴尬的境地：每吐出 1 个 token，就得把整份模型权重（例如 70B FP16 约 140 GB）从 HBM 拖进片上缓存算一次向量-矩阵乘；**算术强度低至 ~1 FLOP/Byte，95% 以上的 Tensor Core 在干等数据到达**。\n\n投机解码（借用 CPU 分支预测里「先猜着跑，猜错就回滚」的**投机执行 Speculative Execution** 思想）精准踩中了原文总结的两条物理事实：\n\n1. **Decode 严重受限于显存带宽（Memory-bound）**：对一张 H100 来说，低并发下读取 140 GB 权重同时算 **1 个 token** 还是并行算 **5 个 token**（就像做一次长度 5 的小 Prefill），**墙钟时间几乎完全一样**！多出来的 4 个 token 的校验计算，用的是原本白白闲置的算力！\n2. **自然语言和代码里大量 token 极其好猜**：像 `the`、`function`、右括号 `})`、固定短语和代码模板，根本不需要动用 70B 顶级大脑——一个 1B 小模型甚至规则检索就能猜中八九不离十，只有关键转折词才需要大模型亲自拍板。\n\n这条路线由 Stern et al. (2018) 奠基，随后 DeepMind 与 Google Research (2023) 用严格的统计学方法升级为 **Speculative Sampling**，把「启发式加速」变成了**数学严格无损**的标准工业武器。",
      readTip: "抓住左侧两句加粗的观察（*LLM inference is memory-bound* 与 *Some tokens are easier to predict than others*）：只要其中任意一条在你的场景不成立（比如超高并发下已经变成 Compute-bound，或文本极难预测），投机解码的收益就会立刻缩水甚至转负。",
      pitfall: "很多初学者误以为「大模型一次校验 $K$ 个 token 会比算 1 个 token 慢 $K$ 倍」——这只在 Compute-bound（大 Batch）下成立；在低并发 Memory-bound 区间，算 1 个和算 5 个读的是完全相同的权重字节数，耗时几乎持平！"
    },
    {
      anchor: "How does speculative decoding work",
      title: "3B1B 直觉破案：Draft 猜 $K$ 步 + Target 并行验 + 凭什么保证 100% 无损？",
      badge: "3B1B 直觉 · 无损拒绝采样",
      md: "一轮投机解码的 5 步循环很直观（见左侧 Figure 1）：小模型（Draft）先串行猜出 $K$ 个草稿 token $\\tilde{x}_1 \\dots \\tilde{x}_K$；大模型（Target）一次性把 `[前缀, x̃₁, …, x̃_K]` 并行送进单次前向，同时吐出每个位置上的真实概率分布 $p_1 \\dots p_{K+1}$；从左往右逐个验收，接受最长吻合前缀 $h$ 个，并在第 $h+1$ 处由大模型亲自修正输出 1 个保证正确的 token（即使全被拒收 $h=0$，大模型也至少白产出 1 个字，绝不死循环！）。\n\n**最让人惊叹的问题来了：如果用了随机采样（Temperature > 0），怎么保证最终抽出来的字，分布和直接跑大模型 $p(x)$ 丝毫不差？**\n\n拿一个只有 3 个词的**极小数字例子**手算 10 秒，瞬间顿悟 DeepMind 的 **Speculative Sampling** 定理：\n- 假设当前位置大模型真实分布是 $p = [0.6,\\ 0.3,\\ 0.1]$，小模型猜的分布是 $q = [0.8,\\ 0.1,\\ 0.1]$。\n- 显然小模型**高估了词 A**（$0.8 > 0.6$）、**低估了词 B**（$0.1 < 0.3$）。\n- **无损修正规则（两步走）**：\n  1. **验收草稿 $x \\sim q$**：以概率 $\\min\\!\\left(1,\\ \\frac{p(x)}{q(x)}\\right)$ 直接接受它！\n     - 若小模型猜中词 A（概率 0.8），只以 $0.6/0.8 = 75\\%$ 的概率放行 $\\implies$ 词 A 直接通过的总概率恰好是 $0.8 \\times 0.75 = \\mathbf{0.6 = p(\\text{A})}$！\n     - 若猜中词 B（概率 0.1），因为 $p > q$，以 $100\\%$ 放行（目前仅拿到 $0.1$，还差 $0.2$）。\n  2. **一旦被拒收（总拒收概率 = $0.8 \\times 25\\% = 0.2$）**：从**残差正分布** $p'(x) = \\text{norm}\\big(\\max(0,\\ p(x) - q(x))\\big)$ 重采样！\n     - 这里 $p - q = [-0.2,\\ +0.2,\\ 0]$，截掉负数归一化后 **100% 落在词 B**！\n     - 于是词 B 总产出概率 $= 0.1\\text{（直接过）} + 0.2\\text{（拒收补回）} = \\mathbf{0.3 = p(\\text{B})}$！\n\n**结论**：词 A = 0.6、词 B = 0.3、词 C = 0.1 —— **与单独跑大模型的概率分布逐点恒等，连小数点后第 100 位都不变！**",
      viz: {
        type: "svg",
        title: "投机解码双视图：并行验证时间线 + 3B1B 无损拒绝采样几何",
        sub: "上：一次验证拿下 h=3 个草稿 + 1 个大模型兜底字；下：削去草稿高估的峰（拒绝区），精准填补进目标低估的谷（残差重采样）。",
        svg: `<svg viewBox="0 0 640 278" role="img" aria-label="投机解码并行验证流程与无损拒绝采样概率分布守恒几何图">
  <defs>
    <marker id="sd-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-a)"/>
    </marker>
    <marker id="sd-arrg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-good)"/>
    </marker>
  </defs>

  <text x="18" y="22" font-size="12" font-weight="600" fill="var(--fig-ink)">① Draft-then-Verify 一轮循环（γ = 4，仅消耗 1 次 Target 并行前向）</text>
  <rect x="18" y="34" width="114" height="34" rx="5" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="75" y="55" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">前缀: The cat</text>

  <rect x="148" y="34" width="66" height="34" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="181" y="49" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">sat ✓</text>
  <text x="181" y="63" text-anchor="middle" font-size="11" fill="var(--fig-muted)">草稿 1</text>

  <rect x="220" y="34" width="66" height="34" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="253" y="49" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">on ✓</text>
  <text x="253" y="63" text-anchor="middle" font-size="11" fill="var(--fig-muted)">草稿 2</text>

  <rect x="292" y="34" width="66" height="34" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="325" y="49" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">the ✓</text>
  <text x="325" y="63" text-anchor="middle" font-size="11" fill="var(--fig-muted)">草稿 3</text>

  <rect x="364" y="34" width="68" height="34" rx="5" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="4 2"/>
  <text x="398" y="49" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">roof ✕</text>
  <text x="398" y="63" text-anchor="middle" font-size="11" fill="var(--fig-bad)">拒收!</text>

  <rect x="460" y="34" width="160" height="34" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
  <text x="540" y="49" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-a)">Target 残差修正 → mat</text>
  <text x="540" y="63" text-anchor="middle" font-size="11" fill="var(--fig-muted)">本轮净赚 3 + 1 = 4 tokens</text>
  <line x1="432" y1="51" x2="456" y2="51" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#sd-arr)"/>

  <rect x="148" y="76" width="284" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-a)"/>
  <text x="290" y="91" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Target 模型单次前向并行校验全部 4 个草稿（读一次权重）</text>

  <line x1="18" y1="114" x2="622" y2="114" stroke="var(--fig-line)" stroke-dasharray="4 3"/>

  <text x="18" y="136" font-size="12" font-weight="600" fill="var(--fig-ink)">② 为什么严格无损？——「削峰填谷」概率守恒几何（p=[0.6, 0.3, 0.1] vs q=[0.8, 0.1, 0.1]）</text>

  <rect x="44" y="164" width="38" height="72" rx="3" fill="var(--fig-a)"/>
  <rect x="86" y="140" width="38" height="24" rx="3" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="3 2"/>
  <rect x="86" y="164" width="38" height="72" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="63" y="205" text-anchor="middle" font-size="11" fill="var(--surface)">p=0.6</text>
  <text x="105" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">拒0.2</text>
  <text x="105" y="205" text-anchor="middle" font-size="11" fill="var(--fig-good)">过0.6</text>
  <text x="84" y="254" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">词 A (高估)</text>

  <rect x="206" y="200" width="38" height="36" rx="3" fill="var(--fig-a)"/>
  <rect x="248" y="200" width="38" height="24" rx="3" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5" stroke-dasharray="3 2"/>
  <rect x="248" y="224" width="38" height="12" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="225" y="222" text-anchor="middle" font-size="11" fill="var(--surface)">0.3</text>
  <text x="267" y="216" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">补0.2</text>
  <text x="246" y="254" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">词 B (低估)</text>

  <rect x="352" y="224" width="34" height="12" rx="3" fill="var(--fig-a)"/>
  <rect x="390" y="224" width="34" height="12" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="388" y="254" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">词 C (0.1=0.1)</text>

  <path d="M 126 152 Q 196 144 264 196" fill="none" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#sd-arrg)"/>
  <text x="210" y="160" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">削掉多余的 0.2 → 精准填进词 B！</text>

  <rect x="448" y="152" width="174" height="106" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="535" y="174" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">总概率严格守恒</text>
  <text x="462" y="196" font-size="11" fill="var(--fig-good)">P(A) = 0.6 + 0   = 0.6</text>
  <text x="462" y="216" font-size="11" fill="var(--fig-a)">P(B) = 0.1 + 0.2 = 0.3</text>
  <text x="462" y="236" font-size="11" fill="var(--fig-ink)">P(C) = 0.1 + 0   = 0.1</text>
  <text x="535" y="252" text-anchor="middle" font-size="11" fill="var(--fig-muted)">与原 Target 分布 100% 等同</text>
</svg>`,
        caption: "记住这幅「削峰填谷」图：绿色通过面积 + 蓝色残差补回面积 = 深蓝目标概率柱子，数学上无损就是这么直观。"
      },
      readTip: "结合左侧步骤 4：就算大模型接收了 $h$ 个草稿，它还会免费再给出第 $h+1$ 个字——所以每轮**至少前进 1 个字**，最多一口气前进 $K+1$ 个字！",
      pitfall: "「数学分布严格等价」不代表在贪心解码（`temperature = 0`）或 FP16 浮点累加顺序微小差异下逐字符永远比特一致（批大小变了 GEMM 累加误差会带来极少数 tie-break 差异），但在统计学分布与基准质量分数上是真正无损的。"
    },
    {
      anchor: "Understanding the performance of speculative decoding",
      title: "量化经济学：从理论公式 $\\tau$ 到线上 TP=1 vs TP=2 真实反转",
      badge: "3B1B 公式 · 实测反直觉",
      md: "衡量投机解码只盯死三个核心数——**接受率 $\\alpha$**、**投机步数 $\\gamma$**、以及**平均每轮接受总长度 $\\tau$**（原文给出的经典公式，独立同分布近似）：\n\n$$\\tau = \\frac{1 - \\alpha^{\\gamma + 1}}{1 - \\alpha}$$\n\n代入两组具体数字，感受一下为什么 $\\alpha$ 是命门：\n- **好草稿（$\\alpha = 0.8,\\ \\gamma = 5$）**：$\\tau = \\frac{1 - 0.8^6}{1 - 0.8} = \\frac{1 - 0.262}{0.2} = \\mathbf{3.69}$ 个 token/轮！如果草稿单步成本只有目标的 $5\\%$（$c=0.05$），理论墙钟加速比 $= \\frac{3.69}{5 \\times 0.05 + 1} = \\mathbf{2.95\\times}$。\n- **烂草稿（$\\alpha = 0.3,\\ \\gamma = 5$）**：$\\tau = \\frac{1 - 0.3^6}{0.7} = \\mathbf{1.43}$ ——辛辛苦苦连跑 5 步草稿、多验 5 个位置，平均只多赚到 0.43 个字，净亏！\n\n**为什么真实线上实测比合成实验（`--synthetic-acceptance-rate`）复杂得多？**\n仔细看左侧 BentoML 在 H100 上跑 **Llama-3.3-70B** 的 Figure 2 与 Figure 3，藏着一个极重要的系统规律：\n- **单卡 TP=1（Figure 2）**：虽然单用户 **TPOT 确实快了 ~2×**，但总吞吐早在 **20–30 并发**就提前撞平，甚至不如基线！原因很硬核：单卡同时塞两个模型挤占 KV 显存 + 协调开销，而且并发一高，大模型自己已经吃满算力了。\n- **双卡 TP=2（Figure 3）**：拆分显存并增加带宽后，投机解码总吞吐显著超越基线；但注意看 **$\\gamma = 5$ 在 40+ 高并发时爆出了大幅延迟尖刺**！因为高并发叠加 5 倍校验 token，瞬间把 GPU 顶进了 **Compute-bound** 区，多余的校验 token 不再免费！",
      readTip: "一定要细看左侧 Figure 2 与 Figure 3 下的两段解说：这是从「单请求玩具测试」跨入「高并发生产压测」最经典的教训——**投机解码的甜蜜点是低到中并发，高并发下必须收窄 $\\gamma$**。",
      pitfall: "很多团队只在 `concurrency = 1` 下测出 2.8× 提速就兴冲冲全量上线，结果业务晚高峰并发一到 64，P99 延迟反而比不开投机解码更差！"
    },
    {
      anchor: "Tips for using speculative decoding",
      title: "生产避坑三条军规：显存挤占、废功损耗与领域对齐微调",
      badge: "Diátaxis How-to · 避坑指南",
      md: "把原文三条经验浓缩成上线前 3 个必答题：\n\n1. **显存账算过吗？**\n   独立草稿模型模式要同时把 Draft 和 Target 装进 HBM，单卡吃紧时会硬生生砍掉你的 KV Cache 并发容量。如果卡已经很挤，要么加卡走 **TP > 1**，要么改用免独立大草稿的 **EAGLE / Medusa / MTP / N-gram**。\n2. **废功（Wasted Compute）可观测吗？**\n   拒收的草稿 token 白跑了草稿生成、又白占了目标验证的算力——线上必须把**实时平均接受长度 $\\tau$** 接入监控大盘，一旦某个新业务上线把 $\\tau$ 拉低到盈亏线以下，立刻报警或切小 $\\gamma$。\n3. **草稿模型跟你的领域对得上吗？**\n   通用小模型在代码补全、垂直医疗/金融术语、或超长上下文里经常猜不准；用你自己的业务流量蒸馏微调一个小草稿（或 EAGLE 头），往往能把 $\\alpha$ 从 0.5 拉到 0.8+，收益比换 GPU 还猛。",
      readTip: "左侧这三小节就是你给老板写「要不要上投机解码」评审文档的现成 checklist。",
      pitfall: "别忘了草稿模型与目标模型必须**共用完全一致的 Tokenizer 词表**（除非采用特殊跨词表方案），否则连 token ID 都对不上！"
    },
    {
      anchor: "Speculative decoding methods",
      title: "七大门派全景进化史：从外挂小模型到 EAGLE-3、块扩散 DFlash 与 DeepSeek DSpark",
      badge: "演进图谱 · 选型决策表",
      md: "这节是整篇文章信息密度最高的宝库！原文把繁杂的研究脉络精准归成 **4 大类 × 7 大代表方法**，每一代都在死磕上一代的一个具体痛点：\n\n1. **经典独立草稿（Standalone Draft）**：配一个同族小模型（如 8B 配 70B）。优点是免训练开箱试，缺点是显存贵、难找完美对齐的搭档。\n2. **原生/外挂多头（Model-integrated：Medusa & MTP）**：\n   - **Medusa**：砍掉独立小模型，直接在目标模型最后一层隐藏态上插几个轻量预测头同时预测 $t+2, t+3, \\dots$，再用 **Tree Attention** 一次验证候选树。**Medusa-1** 冻结主干（>2.2×，严格无损），**Medusa-2** 联合微调（2.3–3.6×，需防主干漂移）。\n   - **MTP（Multi-Token Prediction，DeepSeek-V3 走红）**：干脆在**预训练阶段**就顺带训练串行因果 MTP 模块——既给训练加了稠密监督信号，推理时又白捡一套与主模型天然高度对齐的原生草稿头！\n3. **零训练检索派（Training-free：N-gram Speculation）**：\n   - 连小模型和训练头都不要！直接拿最近 2–4 个 token 去前面的 Prompt 或已生成文本里搜相同片段，把后面跟着的词直接抄过来当草稿让大模型验！\n   - 在**摘要改写、代码局部编辑、RAG 摘录、固定 Schema 填表**场景下堪称「零成本白嫖神器」。\n4. **目标专属轻量辅助草稿器（EAGLE → DFlash → DSpark，前沿最强三连跳！）**：\n   - **EAGLE 家族**：洞察到「在倒数第二层特征（hidden states）空间做自回归比在 token 空间容易得多」，并把**实际采样出来的 token 错位喂回去**，彻底解开了随机采样下「`I am` vs `I always` 下一步特征不确定」的死结！从 **EAGLE-1** 演化到 **EAGLE-2**（置信度动态草稿树，3.05–4.26×）再到 **EAGLE-3**（融合浅/中/深多层特征直接预测 token，论文报告 **3.0–6.5×**！）。\n   - **DFlash（块扩散 Block Diffusion 起草）**：直击 EAGLE 和传统草稿的最后一个串行死穴——猜 $\\gamma$ 个字还得跑 $\\gamma$ 次串行小前向！DFlash 借用**块扩散**思想，把目标模型多层隐藏特征注入草稿 KV，**仅用 1 次前向同时并行填满整块草稿**，再交给自回归大模型严格无损校验（Qwen3-8B 上报告超 **6×** 加速！）。\n   - **DSpark（DeepSeek 对并行起草的绝妙补刀）**：DFlash 虽然一步吐整块，但暴露了**后缀衰减（Suffix Decay）与多模态碰撞（Multi-modal Collision）**——看原文那个拍案叫绝的例子：用户说 `\"Thanks!\"`，回复既可以是 `\"Of course\"` 也可以是 `\"No problem\"`，并行起草各位置互不知道对方选了啥，极易拼出 `\"Of problem\"` 或 `\"No course\"` 被大模型瞬间拒收！DSpark 用两招根治：① **半自回归轻量顺序修正头**（看到前面选了 `\"Of\"` 就立刻抬高 `\"course\"`、压低 `\"problem\"`）；② **置信度动态调度验证**（预测前缀存活率，结合硬件吞吐只把划算的那一截送去校验！）。\n\n| 方法 | 需额外草稿权重？ | 需训练？ | 最适合何时选它 | 什么时候别用 |\n|---|---|---|---|---|\n| **N-gram 检索** | 否 | 否 | 代码修改、RAG 摘录、文本改写、模板填充（零成本必试） | 开放式纯创意写作（几乎无重复片段） |\n| **原生 MTP** | 否（内置） | 预训练自带 | 模型原生自带 MTP（如 DeepSeek-V3）直接开！ | 目标模型未预训练 MTP 模块 |\n| **EAGLE-2 / 3** | 是（极轻量） | 需官方/自训权重 | 通用对话/代码/推理，框架支持最成熟、加速比极稳 | 找不到该模型的 EAGLE 权重且没预算训练 |\n| **DFlash / DSpark** | 是（块扩散权重） | 是 | 追求极限单用户吞吐（尤其数学/代码长链路）、需要超长草稿块 | 生态权重尚未覆盖你的冷门私有模型 |\n| **Medusa** | 否（附加头） | 是 | 希望单模型架构简单、无独立草稿调度 | 已有现成 EAGLE-3 / MTP 权重（通常更快） |",
      readTip: "左侧对 **EAGLE 的 feature uncertainty**、**DFlash 的 block diffusion**、以及 **DSpark 的 `Of problem` 多模态碰撞**讲得非常通透，建议逐字对照读完，这三段把 2024–2026 最前沿的投机解码脉络串成了一条完整因果链。",
      pitfall: "看到某篇论文写「最高 6.5× 加速」千万别直接代入你的线上预算：论文极限值大多在 `batch_size = 1`、温度 0、数学/代码高可预测集上测得；真实多并发线上系统里拿到 **1.8×–3×** 已是顶级表现。"
    },
    {
      anchor: "Adaptive speculative decoding",
      title: "终极进化：为什么固定 $\\gamma$ 注定顾此失彼，以及三种自适应调度流派",
      badge: "OSTEP 破案 · 运行时自适应",
      md: "前面我们看到一个挥之不去的矛盾：**固定的投机长度 $\\\\gamma$ 永远是妥协品**——\n- 低并发 + 正在生成样板代码时，GPU 空着且 $\\alpha \\approx 0.9$，固定 $\\gamma = 3$ 太保守，白白浪费大把提速空间；\n- 流量突发高并发 + 切到复杂开放问答时，$\\alpha$ 跌到 0.4，固定 $\\gamma = 7$ 又太激进，废功直接拉爆 TPOT！\n\n**Adaptive Speculative Decoding（自适应投机解码）**让系统在运行时动态调参，按是否严格无损分成两条路线：\n\n1. **只动态调投机长度 $\\gamma$（严格无损，生产首选！）**\n   - **SGLang 内置自适应**：最务实的工程范本！每轮验证后用指数移动平均（EMA）跟踪实际接受长度，在预捕获好 CUDA Graph 的离散档位（默认 `[1, 3, 7]`）之间零开销无缝切换——**反应式、批级别、100% 无损**。\n   - **AdaSpec（基于 vLLM 的研究系统）**：更进一步做**预测式 SLO 调度**——在起草前就拿草稿置信度估接受率，叠加上批大小与上下文长度的性能模型，直接挑出守住 TPOT SLO 的最优配置（论文报告较静态投机最高再快 66%）。\n2. **连验收门槛也一起放宽（有损提速，务必谨慎！）**\n   - **AdaSD**：同时用**草稿熵（Entropy）**决定何时停猜，并用草稿与目标分布的 **Jensen–Shannon (JS) 距离**放宽验收标准——允许「足够像但非严格相等」的词过关（论文较常规投机再提速 1.46×、精度降幅 < 1.8%，但**要求共享词表**且已变为有损方案，金融/代码严谨场景慎用）。\n\n**一句落地决策法则**：流量平稳、并发恒定时，离线压测挑一个固定 $\\gamma$ 简单可靠；遇到**潮汐突发流量、混合任务或接受率剧烈波动**的生产集群，优先开启像 SGLang 这样基于预捕获 CUDA Graph 的**无损自适应 $\\gamma$ 档位切换**。",
      readTip: "留意 SGLang 为什么只设 `[1, 3, 7]` 几个离散档位而不是让 $\\gamma$ 在 1..10 任意取值——答案就在左侧原文里：**每一档都预捕获好了独立 CUDA Graph**，切换时免去昂贵的 Graph 重建开销！",
      pitfall: "上线任何放宽验收准则的有损自适应方法（如 AdaSD）前，务必向业务方明确告知它**不再与原大模型分布数学等价**，并在核心业务评估集上设置严格的质量红线。"
    }
  ],
  checks: [
    {
      q: "为什么在 `TP=1` 单卡高并发（30–50 请求）压测中，投机解码的总吞吐可能反而打不过普通解码，而在低并发下却能把 TPOT 降一半？",
      a: "投机解码省时间的前提是目标模型处于 **Memory-bound（算力闲置）**，此时多验证 $\\gamma$ 个草稿 token 几乎不增加单步耗时。一旦并发升高进入 **Compute-bound**，额外校验的 token（尤其是被拒收的废功）会直接与正常请求抢算力，加上单卡双模型挤占 KV 显存，就会拖平甚至拉低总吞吐。"
    },
    {
      q: "在无损 Speculative Sampling 中，若草稿模型高估了某词（$q(x) > p(x)$），为什么直接用 $\\min(1, p(x)/q(x))$ 接受并在拒收后从 $\\text{norm}(\\max(0, p-q))$ 重采样，能保证最终分布精确等于 $p(x)$？",
      a: "对高估词 $x$，直接通过的概率为 $q(x)\\cdot\\frac{p(x)}{q(x)} = p(x)$，且它在残差 $\\max(0, p-q)$ 中为 0，总概率刚好是 $p(x)$；所有高估词被拒收出来的总概率质量 $\\sum \\max(0, q-p)$ 恰好等于所有低估词缺口之和 $\\sum \\max(0, p-q)$，重采样按比例补回给低估词后，每个低估词总概率也恰好等于 $q(x) + (p(x)-q(x)) = p(x)$。"
    },
    {
      q: "DFlash 已经能一次前向并行吐出整块草稿了，DeepSeek 的 DSpark 为什么还要在上面再加一个轻量顺序修正头？",
      a: "因为完全独立的并行起草在后面位置会产生**多模态碰撞 / 后缀衰减**（例如同时面对 `\"Of course\"` 和 `\"No problem\"` 两种合法续写，独立采样可能拼出 `\"Of problem\"` 导致被大模型拒收）。DSpark 的轻量顺序修正头能依据前一位实际选中的词动态校准后一位，再结合置信度调度只验高胜率前缀，显著拉长有效接受长度。"
    }
  ]
});
