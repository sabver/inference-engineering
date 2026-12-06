/* 伴读解说：LLM Inference Handbook · LLM distillation */
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-preparation/llm-distillation.md", {
  title: "LLM 知识蒸馏直觉：温度 T 里的「暗知识」与 671B→8B 的推理红利",
  enTitle: "LLM distillation",
  book: "LLM Inference Handbook",
  group: "hb-model-prep",
  groupLabel: "LLM Inference Handbook · 上线前模型处理",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "很多人把蒸馏简单理解成「让小模型背大模型生成的答案」，却说不清为什么它比直接拿真实标签训小模型强得多。先拿 4 个词的 logits 手算一遍温度缩放 softmax(z/T)，亲眼看着被 One-hot 抹平的次优候选词「暗知识」浮出水面，公式和 DeepSeek-R1 蒸馏的威力就会豁然开朗。",
  tldr: String.raw`量化压低现有权重的「单参数位宽 $b$」，而知识蒸馏直接用大 Teacher 教出一个**参数量 $N$ 小一个数量级的全新 Student 模型**。它之所以能让小模型以小博大，靠的是 Teacher 软概率分布（或长思维链轨迹）里携带的「暗知识」——不仅告诉学生正确答案是谁，还传递了次优候选词之间的语义远近与推理路径。`,
  crux: String.raw`**具体起点**：补全句子 <code>"The self-driving ____"</code>，传统硬标签只给独热向量 <code>[1, 0, 0, 0]</code>（<code>"car"=1</code>，其余全 0），把极近义词 <code>"vehicle"</code> 和毫无关系的 <code>"banana"</code> 当成一样错。Teacher 软分布（如 <code>"car": 40%, "vehicle": 30%</code>）多出来的到底是什么？温度参数 $T$ 又是怎么把这些信息「显影」出来的？`,
  related: [
    { href: "ch/01-decode-loop.html", label: "第 01 章 · Token 生成与 Logits 采样" },
    { href: "ch/F-concepts.html#c-token-logits", label: "微教程 · Token 与 Logits 概率分布" },
    { href: "ch/08-quantization.html", label: "第 08 章 · 量化（与蒸馏叠加降本）" },
    { href: "ch/11-speculative.html", label: "第 11 章 · 投机解码（小模型的另一妙用）" }
  ],
  glossary: [
    { en: "Teacher / Student model", zh: "教师 / 学生模型", hint: "能力强但推理昂贵的大源模型（如 DeepSeek-R1 671B）与小而快的部署目标模型（如 7B/8B/14B）。" },
    { en: "Hard labels (One-hot)", zh: "硬标签", hint: "只在真实答案位置为 1、其余词全为 0 的监督信号，丢弃了候选词之间的语义相似度。" },
    { en: "Soft labels (Dark knowledge)", zh: "软标签 / 暗知识", hint: "Teacher 输出的完整词表概率分布，揭示哪些替代词合理、模型有多确定。" },
    { en: "Temperature (T)", zh: "蒸馏温度", hint: "在 Softmax 前把 logits 除以 T；T > 1 会压平尖峰，让隐藏在尾部的小概率关系浮现。" },
    { en: "Distillation loss (KL)", zh: "蒸馏损失", hint: "用 KL 散度逼迫 Student 概率分布贴近 Teacher 软分布，常与常规交叉熵损失联合训练。" },
    { en: "Chain-of-thought distillation", zh: "思维链蒸馏", hint: "让 Teacher 生成完整分步推理轨迹（CoT），再对 Student 做监督微调（DeepSeek-R1 路线）。" }
  ],
  heroViz: {
    type: "sliders",
    title: "动手显影：蒸馏温度 T 与软标签「暗知识」探针",
    sub: "固定上文 \"The self-driving ____\" 四个候选词的原始 logits z = [6.0, 5.2, 2.5, -1.0]，拖动温度 T 看 Softmax(z/T) 如何把被硬标签掩盖的语义层次「洗出来」。",
    controls: [
      {
        id: "T",
        label: "蒸馏温度 T",
        min: 0.5,
        max: 5.0,
        step: 0.1,
        value: 2.5,
        format: function (x) { return "T = " + Number(x).toFixed(1); }
      },
      {
        id: "alpha",
        label: "软/硬损失配比 α",
        min: 0.0,
        max: 1.0,
        step: 0.1,
        value: 0.7,
        format: function (x) { return Math.round(x * 100) + "% 软标签 + " + Math.round((1 - x) * 100) + "% 硬标签"; }
      }
    ],
    compute: function (v) {
      var T = Math.max(0.5, Number(v.T) || 1.0);
      var alpha = Number(v.alpha);
      if (isNaN(alpha)) alpha = 0.7;
      var toks = [
        { word: '"car" (正解)', z: 6.0, hard: 1.0, color: "var(--fig-a)" },
        { word: '"vehicle" (近义)', z: 5.2, hard: 0.0, color: "var(--fig-good)" },
        { word: '"truck" (相关)', z: 2.5, hard: 0.0, color: "var(--fig-c)" },
        { word: '"banana" (无关)', z: -1.0, hard: 0.0, color: "var(--fig-b)" }
      ];
      var maxS = toks[0].z / T;
      var exps = toks.map(function (t) { return Math.exp((t.z / T) - maxS); });
      var sum = exps.reduce(function (a, b) { return a + b; }, 0);
      var probs = exps.map(function (e) { return e / sum; });
      var entropy = probs.reduce(function (acc, p) {
        return p > 1e-9 ? acc - p * (Math.log(p) / Math.LN2) : acc;
      }, 0);
      var darkMass = (1 - probs[0]) * 100;
      var ratioTB = probs[3] > 1e-6 ? (probs[2] / probs[3]) : 9999;

      /* 动态主题安全 SVG：左为 One-hot 硬标签，右为 softmax(z/T) 软标签 */
      var rowsSvg = toks.map(function (t, i) {
        var y = 58 + i * 32;
        var hardW = Math.max(2, t.hard * 140);
        var softW = Math.max(2, probs[i] * 175);
        var pTxt = (probs[i] * 100).toFixed(1) + "%";
        return (
          '<text x="28" y="' + (y + 15) + '" font-size="11.5" font-weight="600" fill="var(--fig-ink)">' + t.word + '</text>' +
          '<rect x="148" y="' + y + '" width="140" height="20" rx="4" fill="var(--fig-surface)"/>' +
          '<rect x="148" y="' + y + '" width="' + hardW.toFixed(1) + '" height="20" rx="4" fill="var(--fig-muted)"/>' +
          '<text x="296" y="' + (y + 14) + '" font-size="11" fill="var(--fig-muted)">' + (t.hard * 100).toFixed(0) + '%</text>' +
          '<rect x="366" y="' + y + '" width="175" height="20" rx="4" fill="var(--fig-surface)"/>' +
          '<rect x="366" y="' + y + '" width="' + softW.toFixed(1) + '" height="20" rx="4" fill="' + t.color + '"/>' +
          '<text x="549" y="' + (y + 14) + '" font-size="11.5" font-weight="700" fill="' + t.color + '">' + pTxt + '</text>'
        );
      }).join("");

      var svg =
        '<svg viewBox="0 0 640 202" role="img" aria-label="硬标签与温度缩放软标签概率分布实时对比图">' +
        '<rect x="16" y="16" width="608" height="170" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
        '<text x="28" y="39" font-size="12" font-weight="700" fill="var(--fig-ink)">候选 Token</text>' +
        '<text x="148" y="39" font-size="12" font-weight="700" fill="var(--fig-muted)">硬标签 One-hot（传统）</text>' +
        '<line x1="344" y1="26" x2="344" y2="176" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="4 3"/>' +
        '<text x="366" y="39" font-size="12" font-weight="700" fill="var(--fig-a)">Teacher 软分布 softmax(z / ' + T.toFixed(1) + ')</text>' +
        rowsSvg +
        '</svg>';

      var verdict;
      if (T < 0.85) {
        verdict = "**温度过低（退化回硬标签）**：此时 `\"car\"` 几乎独吞全部概率，`\"truck\"` 只剩 `" + (probs[2] * 100).toFixed(2) + "%`，几乎看不出它比 `\"banana\"` 更合理，蒸馏退化成普通硬标签训练。";
      } else if (T <= 3.5) {
        verdict = "**暗知识显影甜点区（推荐 T ≈ 1.5–3.5）**：`\"car\"` 保持最高（`" + (probs[0] * 100).toFixed(1) + "%`），但 `\"vehicle\"`（`" + (probs[1] * 100).toFixed(1) + "%`）与 `\"truck\"`（`" + (probs[2] * 100).toFixed(1) + "%`）清晰浮现，且 `\"truck\"` 概率仍是 `\"banana\"` 的 **" + ratioTB.toFixed(1) + "×**——Student 一步就学到了完整的语义层级！";
      } else {
        verdict = "**温度偏高（过度平滑，噪声抬头）**：分布被压得过于平坦，连完全无关的 `\"banana\"` 都被抬到了 `" + (probs[3] * 100).toFixed(1) + "%`，Teacher 的置信度信号开始被噪声稀释。";
      }

      return {
        svg: svg,
        metrics: [
          { label: 'Top-1 "car" 概率', value: (probs[0] * 100).toFixed(1) + "%", tone: "accent" },
          { label: "次优暗知识总占比", value: darkMass.toFixed(1) + "%", tone: darkMass >= 30 && darkMass <= 65 ? "good" : "warn" },
          { label: "单步信息熵 H(p)", value: entropy.toFixed(2) + " / 2.00 bit", tone: "c" },
          { label: "损失函数主导项", value: alpha >= 0.5 ? "KL 蒸馏主导" : "硬交叉熵主导", tone: alpha >= 0.5 ? "good" : "warn" }
        ],
        verdict: verdict
      };
    },
    caption: "把 T 从 0.5 慢慢拉到 2.5 再拉到 5.0：你会亲眼看到软分布如何先「放大近义词信号」、过头后又「放大无关噪声」。"
  },
  sections: [
    {
      anchor: "How distillation works",
      title: "从 4 个词的算例长出公式：软标签为什么比硬标签多教了好几倍信息",
      badge: "① 具体→公式 · 暗知识数学",
      md: String.raw`玩过上面的温度探针后，左侧原文里 <code>"car" 40% / "vehicle" 30%</code> 这段话就不再是抽象比喻，而是可以精确写下来的信息论事实：

- **硬标签（One-hot）**在每一步只提供 1 个尖锐事实：<code>"car"</code> 对，其余几万个词全错——它的梯度强迫小模型把 <code>"vehicle"</code> 和 <code>"banana"</code> 往同一个低概率谷底猛推；
- **软标签（Soft labels）**经温度 $T > 1$ 软化后，把 Teacher 见过万亿 token 才学到的**词间相似几何结构**直接暴露给 Student：
  $$p_i^{(T)} = \frac{\exp(z_i / T)}{\sum_j \exp(z_j / T)}$$

于是经典的知识蒸馏训练目标（Hinton et al., 2015）自然把原文提到的两项损失拼在一起：

$$\mathcal{L} = \alpha \cdot T^2 \cdot D_{\text{KL}}\!\left(p_{\text{teacher}}^{(T)} \,\Big\|\, p_{\text{student}}^{(T)}\right) + (1 - \alpha) \cdot \mathcal{L}_{\text{CE}}\!\left(y_{\text{hard}},\, p_{\text{student}}^{(1)}\right)$$

### 为什么 KL 项前面要乘一个奇怪的 $T^2$？
很多读者第一次见公式都会被 $T^2$ 绊住，其实直觉极简单：计算 Softmax 时我们把 logits 除以了 $T$，反向传播求梯度 $\partial \mathcal{L}_{\text{KL}} / \partial z_{\text{student}}$ 时，链式法则会在 Teacher 和 Student 两侧各带出一个 $1/T$ 因子，导致软损失梯度整体缩小 $1/T^2$。乘上 $T^2$ 恰好把它缩放回原量级，这样你调温度 $T$ 时，**软损失和硬损失的梯度话语权才不会失衡**。

> 注意：训练结束后进入线上推理时，Student 恢复常规采样温度（不再固定乘 $T$）。`,
      readTip: "左侧用「car 40% / vehicle 30%」两行字点出了暗知识的灵魂；对照这里的公式，把原文的 Distillation loss 和 Cross-entropy loss 分别对号入座到 KL 散度项与标准交叉熵项。",
      pitfall: "并不是完全只靠软标签（α = 1.0）就一定最好——Teacher 自己也会犯错！保留一定比例的真实硬标签交叉熵，就像在学生身旁放一份标准答案兜底，防止 Teacher 的系统性幻觉被原封不动复制给 Student。"
    },
    {
      anchor: "Types of distillation",
      title: "三种蒸馏范式全景：响应蒸馏、特征蒸馏与思维链（CoT）蒸馏",
      badge: "② 视觉全景 · 三条技术路线",
      md: String.raw`并非所有场景都拿得到 Teacher 整个 128k 词表的 logits，甚至有时 Teacher 与 Student 连架构（层数、隐藏维）都完全不同。原文因此把工业界实践归纳为三条并行路线：

1. **响应蒸馏（Response / Logit distillation）**：对齐最终输出概率分布 $p^{(T)}$。只需 Teacher 的输出端，不要求层数与隐藏维度一致，最适合通用小模型压缩（如 70B → 8B 在线/离线 logits 蒸馏）。
2. **特征蒸馏（Feature distillation）**：连中间层的隐藏状态 $h_l$、注意力权重矩阵 $A_l$ 一起逼近。监督信号最密，但**必须白盒访问 Teacher 内部**，且通常需要投影层对齐维度、显存与实现复杂度最高。
3. **思维链蒸馏（Chain-of-thought distillation）**：这正是 **DeepSeek-R1（671B）蒸馏出 1.5B / 7B / 8B / 14B / 32B / 70B** 系列引爆社区的路线！让 Teacher 批量生成包含完整分步思考过程（<code>&lt;think&gt;...&lt;/think&gt;</code>）的推理轨迹，经答案校验过滤后，直接拿这些高质量合成轨迹对小模型做 SFT——**连词表 logits 都不用存，单靠推理过程本身就能把逻辑拆解能力跨代迁给小模型**。`,
      viz: {
        type: "svg",
        title: "Teacher → Student 三大蒸馏范式对比（响应 · 特征 · 思维链合成数据）",
        sub: "从左到右：对 Teacher 内部可见性的要求逐步降低，工程落地的黑盒兼容度逐步提高。",
        svg: `<svg viewBox="0 0 640 284" role="img" aria-label="响应蒸馏、特征蒸馏与思维链蒸馏三种Teacher到Student知识迁移范式对比图">
  <defs>
    <marker id="kd-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/></marker>
    <marker id="kd-arr-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-c)"/></marker>
    <marker id="kd-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/></marker>
  </defs>

  <!-- Card 1: Response Distillation -->
  <rect x="16" y="16" width="194" height="252" rx="10" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <rect x="16" y="16" width="194" height="36" rx="10" fill="var(--accent-soft)"/>
  <text x="113" y="39" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-a)">① 响应蒸馏 (Logits)</text>

  <rect x="34" y="66" width="158" height="42" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="113" y="85" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-ink)">大 Teacher</text>
  <text x="113" y="101" text-anchor="middle" font-size="11" fill="var(--fig-muted)">输出软分布 p(T)</text>

  <line x1="113" y1="108" x2="113" y2="144" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#kd-arr-a)"/>
  <rect x="44" y="116" width="138" height="22" rx="11" fill="var(--accent-soft)"/>
  <text x="113" y="131" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">KL 散度对齐输出</text>

  <rect x="34" y="148" width="158" height="42" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.1"/>
  <text x="113" y="167" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-a)">小 Student</text>
  <text x="113" y="183" text-anchor="middle" font-size="11" fill="var(--fig-muted)">模仿全词表概率</text>

  <text x="30" y="214" font-size="11" fill="var(--fig-ink)">• 仅需输出 logits（灰盒）</text>
  <text x="30" y="233" font-size="11" fill="var(--fig-ink)">• 架构可不同，易扩展</text>
  <text x="30" y="252" font-size="11" fill="var(--fig-muted)">• 需同词表或词表对齐</text>

  <!-- Card 2: Feature Distillation -->
  <rect x="223" y="16" width="194" height="252" rx="10" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.3"/>
  <rect x="223" y="16" width="194" height="36" rx="10" fill="var(--fig-surface)"/>
  <text x="320" y="39" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-c)">② 特征蒸馏 (Hidden)</text>

  <rect x="241" y="66" width="158" height="42" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="320" y="85" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-ink)">Teacher 中间层</text>
  <text x="320" y="101" text-anchor="middle" font-size="11" fill="var(--fig-muted)">隐状态 h_l + 注意力 A_l</text>

  <line x1="278" y1="108" x2="278" y2="144" stroke="var(--fig-c)" stroke-width="1.6" marker-end="url(#kd-arr-c)"/>
  <line x1="320" y1="108" x2="320" y2="144" stroke="var(--fig-c)" stroke-width="1.6" marker-end="url(#kd-arr-c)"/>
  <line x1="362" y1="108" x2="362" y2="144" stroke="var(--fig-c)" stroke-width="1.6" marker-end="url(#kd-arr-c)"/>
  <rect x="249" y="116" width="142" height="22" rx="11" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="0.9"/>
  <text x="320" y="131" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">逐层特征 MSE / 余弦</text>

  <rect x="241" y="148" width="158" height="42" rx="7" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.1"/>
  <text x="320" y="167" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-c)">Student 对应层</text>
  <text x="320" y="183" text-anchor="middle" font-size="11" fill="var(--fig-muted)">经线性投影对齐维度</text>

  <text x="237" y="214" font-size="11" fill="var(--fig-ink)">• 需白盒访问内部张量</text>
  <text x="237" y="233" font-size="11" fill="var(--fig-ink)">• 监督最密、同族效果好</text>
  <text x="237" y="252" font-size="11" fill="var(--fig-muted)">• 工程与显存开销最高</text>

  <!-- Card 3: CoT / Synthetic Data Distillation -->
  <rect x="430" y="16" width="194" height="252" rx="10" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <rect x="430" y="16" width="194" height="36" rx="10" fill="var(--done-soft)"/>
  <text x="527" y="39" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--fig-good)">③ 思维链蒸馏 (CoT)</text>

  <rect x="448" y="66" width="158" height="42" rx="7" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="527" y="85" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-ink)">强推理 Teacher</text>
  <text x="527" y="101" text-anchor="middle" font-size="11" fill="var(--fig-muted)">如 DeepSeek-R1 671B</text>

  <line x1="527" y1="108" x2="527" y2="144" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#kd-arr-g)"/>
  <rect x="446" y="116" width="162" height="22" rx="11" fill="var(--done-soft)"/>
  <text x="527" y="131" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">生成 &lt;think&gt; 轨迹 + 过滤</text>

  <rect x="448" y="148" width="158" height="42" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.1"/>
  <text x="527" y="167" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--fig-good)">小 Student SFT</text>
  <text x="527" y="183" text-anchor="middle" font-size="11" fill="var(--fig-muted)">1.5B / 7B / 8B / 32B</text>

  <text x="444" y="214" font-size="11" fill="var(--fig-ink)">• 纯文本轨迹即可（黑盒）</text>
  <text x="444" y="233" font-size="11" fill="var(--fig-ink)">• 数学/代码/推理收益炸裂</text>
  <text x="444" y="252" font-size="11" fill="var(--fig-muted)">• 高度依赖轨迹质检过滤</text>
</svg>`,
        caption: "DeepSeek-R1 开源小模型用的正是第 ③ 条路线：先离线批量采样与验算过滤思维链，再拿干净数据对 Qwen/Llama 基座做 SFT。"
      },
      readTip: "左侧把三种方法写得非常简练，读「Chain-of-thought distillation」时重点体会为什么 CoT 轨迹本质上也是一种「高维软信息」——它把 Teacher 隐含的解题策略显式展开成了几千个可学习的中间 token。",
      pitfall: "CoT 蒸馏最大的坑是「只生成不过滤」：Teacher 偶尔也会在长思考里自相矛盾、绕死循环或算错最终答案。生产上必须配自动化验证器（代码跑单测、数学验终值、多采样一致性投票）把脏轨迹剔除干净。"
    },
    {
      anchor: "When to use distillation",
      title: "决策边界与合规红线：什么时候值得蒸馏，什么时候踩刹车",
      badge: "③ 边界闸门 · 能力鸿沟与协议红线",
      md: String.raw`蒸馏不是万能药。对照左侧的正反清单，重点盯住三个最容易翻车的边界条件：

1. **能力鸿沟（Capacity gap）不能太大**：Student 模型的参数容量有物理上限。把 70B 蒸馏进 8B/14B 往往能保留大部分垂直能力；但如果硬要把 671B 的复杂多步规划能力全塞进 1.5B，小模型会「死背表面套话、遇到变式立刻崩盘」。学术界和工程界常通过引入**中间尺寸助教模型（Teacher Assistant）**或缩小任务域来缓解这一鸿沟。
2. **Teacher 推理账单别算漏**：不管是在线 KL 蒸馏（训练每步都要前向跑一遍巨型 Teacher 拿 logits）还是离线 CoT 蒸馏（批量生成几十万条长思考样本），跑 Teacher 的算力本身就是一笔不小的预算。如果现有开源模型的量化版或 LoRA 版已经够用，就没必要启动蒸馏项目。
3. **法律与许可证红线（原文专门用 Note 强调）**：**不是所有模型都能拿来当 Teacher！**许多闭源商业 API 的服务条款（ToS）明确禁止用其输出训练其它模型。生产环境想安全蒸馏，优先选用许可证允许衍生训练的开源强 Teacher（例如 MIT、Apache-2.0 许可的权重）。`,
      readTip: "一定不要略过左侧那个醒目的 Note 提示框——合规审核不过，前面训好的 Student 根本无法合法上线商用。",
      pitfall: "另一个实战盲区是「离线蒸馏后忘了验证推理长度」：CoT 蒸馏出的 8B 模型虽然单 token 比 70B 快 8 倍，但如果它被训成每回答一道简单题都要先写 3,000 字长思考，最终端到端延迟反而可能比不思考的大模型更慢！上线前务必监控单次请求总输出 token 数。"
    },
    {
      anchor: "How distillation impacts inference",
      title: "算一笔推理账：从 70B 到 8B 再叠加量化，吞吐与成本如何跨代跃迁",
      badge: "④ 推理红利 · 乘法流水线效应",
      md: String.raw`原文用三句极凝练的话道破了整个推理优化体系的分工：

- **蒸馏（Distillation）**让模型**更小**（砍参数量 $N$、层数 $L$ 与隐藏维 $d$）；
- **量化（Quantization）**让模型**更轻**（砍每参数位宽 $b$）；
- **推理优化（Inference optimization）**让服务**更高效**（Prefix Caching、Continuous Batching 等）。

它们按流水线串联：<code>Large model → Distill → Smaller model → Quantize → Optimize serving → Deploy</code>，收益是**相乘**而非相加！我们拿一张 **24 GB 显卡（或 80 GB 显卡）**算一笔直观的物理账：

| 阶段 | 模型形态 | 权重显存 | 模型层数 | Decode 单 token 搬运量 | 单 token KV Cache（GQA 8 头） |
|---|---|---|---|---|---|
| **原始 Teacher** | 70B FP16 | ~140 GB | 80 层 | 140 GB（需多卡 TP） | 320 KB / token |
| **蒸馏后 Student** | 8B FP16 | ~16 GB | 32 层 | **16 GB（降 8.75×）** | **128 KB / token（降 2.5×）** |
| **蒸馏 + 量化** | 8B W4A16 | **~4.2 GB** | 32 层 | **4.2 GB（降 33×）** | 128 KB（开 FP8 KV 可再砍半至 64 KB） |

看最后两列就懂了为什么原文说「distillation reduces the **baseline cost** of inference before any runtime optimizations are applied」：蒸馏是唯一能把**权重搬运、Prefill FLOPs 和 KV Cache 三座大山同时砍掉一截**的上游降维打击。`,
      readTip: "左侧最后那条流水线箭头「Large model → Distill → Smaller model → Quantize → Optimize serving → Deploy」建议背下来，它是整个《LLM Inference Handbook》上下半场的总连接线。",
      pitfall: "估算蒸馏带来的端到端成本节省时，记得把「离线合成数据 + 训练集群开销」按预计线上请求总量摊销进去——日调用量只有几千次的小业务直接调大模型 API 更划算，日调用量数百万次以上的高频流量才是蒸馏回本最快的战场。"
    },
    {
      anchor: "FAQs",
      title: "蒸馏 vs 量化终极对照：一表分清「换小引擎」和「给引擎减重」",
      badge: "⑤ 术语归位 · 终极对比",
      md: String.raw`原文的两个 FAQ 把所有悬念收拢成一个最务实的工程排序：**为什么多数团队总是先试量化，压不动了再上蒸馏？**

一句话总结区别：
- **量化**是「给现有引擎换轻量化碳纤维零件」——还是同一台发动机，**训练后花几分钟到几小时离线转换即可上线**，改动对象是「每参数位宽」，不改变参数个数与架构；
- **蒸馏**是「拿 V12 引擎当老师，重新造一台高性能四缸涡轮引擎」——产出的是**一个全新小模型**，必须经过数据生成、清洗过滤、训练和完整回归评测，周期长、算力门槛高，但一旦造出来，就永久改写了线上服务的硬件门槛与单位成本。

### 生产选型速记口诀
- 还能塞进目标卡且 TPOT 达标 → **量化就够了**；
- 量化到 4-bit 依然装不下、太慢、或为了端侧/高并发必须降档到 7B–14B → **先找开源现成蒸馏模型（如 DeepSeek-R1-Distill），不够贴合业务再自研蒸馏**。`,
      readTip: "左侧第二个 FAQ 的 7 行对比表（What it changes / Output / When it happens / Compute required / Impact on size / Ease of use / Typical use case）堪称面试和架构评审的标准答案模板。",
      pitfall: "别把「直接从头预训练一个小模型」和「用大模型蒸馏一个小模型」混为一谈：同为 8B 参数，靠硬标签从头训往往学不出复杂推理策略，而经 671B 强 Teacher 思维链蒸馏过的 8B 模型，在数学与代码基准上能跨级吊打同尺寸甚至大一倍的常规模型。"
    }
  ],
  checks: [
    {
      q: "为什么在响应蒸馏中要把 Teacher 和 Student 的 logits 同时除以温度 T > 1 再算 Softmax？如果 T 设得太大（比如 T = 10）会出什么问题？",
      a: String.raw`常规 $T=1$ 下 Softmax 往往过于尖锐，正确答案占 99%，次优近义词与完全无关词的概率全挤在接近 0 的小数点后几位，梯度几乎传不过去。调高 $T>1$ 能压平概率分布，让次优候选词之间的相对高低（「暗知识」）显露出来。但如果 $T$ 过大，分布趋近均匀分布，原本概率极低的无关噪声词（如 <code>"banana"</code>）会被过度抬高，反而淹没了 Teacher 的真实判别信号。`
    },
    {
      q: "DeepSeek-R1 的 8B/14B/32B 蒸馏版为什么不采用传统的「在线全词表 KL 散度对齐」，而采用思维链（CoT）合成轨迹微调？",
      a: String.raw`原因有三点：① **工程成本**：在线 KL 蒸馏要求训练每一步都实时前向运行 671B Teacher 并对齐超大词表概率，算力与显存开销极高；② **跨家族兼容**：CoT 轨迹是纯文本，能直接跨词表、跨架构迁移到 Qwen 和 Llama 等完全不同的小模型基座上；③ **推理特性**：把隐式推理展开成显式长思考步骤并做答案验算过滤，本身就把最宝贵的解题策略打包成了高质量训练信号。`
    },
    {
      q: "某团队手里有一个 70B 模型，目标是部署在单张 24 GB 显卡上并且支撑 20 路并发。单纯靠量化能做到吗？该如何组合方案？",
      a: String.raw`单纯量化做不到：70B 就算压成 INT4 权重也要 **~36 GB**，根本塞不进 24 GB 显卡（压到 2-bit 虽然约 18 GB 但精度严重崩塌，且留给 20 路并发 KV Cache 的空间远远不够）。正确路径是先用 **知识蒸馏**把能力迁移到 **8B 或 14B Student 模型**（例如 8B FP16 仅 16 GB），再叠加 **W4A16 量化**把权重压到 ~4.2 GB（或 14B W4A16 压到 ~7.5 GB），留出十几 GB 显存轻松撑起 20 路以上高并发！`
    }
  ]
});
