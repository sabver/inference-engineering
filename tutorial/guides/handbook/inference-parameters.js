window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/inference-parameters.md", {
  title: "采样参数解剖：5 个 Logits 手算温度、Top-p 与 Top-k",
  enTitle: "LLM inference parameters",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 12,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "Diátaxis · 业务参数速查表",
  modelWhy: "原文以查表手册方式罗列了十余个参数，但如果不把具体的 5 个 Logits 扔进 Softmax 亲手算一遍，就很难真正理解为什么 Top-p 能自适应分布胖瘦、为什么低温不能消除幻觉。先从 5 个数字的交互探针长出直觉，再回归原文的参数速查表。",
  tldr: String.raw`推理参数**绝不改动模型权重**，它们只作用于解码循环的最后一步：用 ` + "`temperature`" + String.raw`、` + "`top_p`" + String.raw`、` + "`top_k`" + String.raw` 和惩罚项重塑词表 Logits 的概率分布，再用 ` + "`max_tokens`" + String.raw`、` + "`stop`" + String.raw`、` + "`n`" + String.raw`/` + "`best_of`" + String.raw` 直接框住延迟、KV Cache 占位与算力账单。`,
  crux: String.raw`同样 5 个候选词，原始打分分别是 ` + "`[4.2, 3.4, 2.5, 1.3, 0.4]`" + String.raw`——拖动一次 Temperature 就能让第一名胜率从 **98%** 跌到 **34%**；你真的知道调参时是在对概率分布施什么魔法吗？`,
  related: [
    { href: "ch/01-decode-loop.html", label: "第 1 章 · 自回归解码与采样位置" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 输出长度如何支配延迟" },
    { href: "ch/09-batching.html", label: "第 9 章 · 长输出对批调度的挤压" }
  ],
  glossary: [
    { en: "Logits", zh: "原始未归一化分数", hint: "模型 LM Head 输出的实数向量，还没过 Softmax，可正可负" },
    { en: "Temperature (T)", zh: "温度缩放系数", hint: "在 Softmax 前把 logits 除以 T；T<1 尖锐集中，T>1 扁平发散" },
    { en: "Top-p (Nucleus Sampling)", zh: "核采样 / 累积概率截断", hint: "按概率从高到低累加，只保留刚好凑满阈值 p 的最小候选集合" },
    { en: "Top-k", zh: "固定前 k 名截断", hint: "无视概率分布胖瘦，硬切只保留排名前 k 的候选词" },
    { en: "Presence / Frequency Penalty", zh: "存在惩罚 / 频率惩罚", hint: "前者对出现过的词一次性扣分，后者按出现次数线性加倍扣分" },
    { en: "Logprobs", zh: "对数概率", hint: "返回每个选中/候选 token 的 log p，用于置信度打分与调试" }
  ],
  heroViz: {
    type: "sliders",
    title: "动手试算：5 个候选词的采样分布实时重塑探针",
    sub: "给定上文 “To cut LLM latency, we should ...” 后 5 个候选词的原始 Logits = [4.2, 3.4, 2.5, 1.3, 0.4]，拖动参数观察截断与重归一化后的真实概率。",
    controls: [
      { id: "temp", label: "Temperature (T)", min: 0.1, max: 2.0, step: 0.1, value: 1.0, format: function (v) { return Number(v).toFixed(1); } },
      { id: "topk", label: "Top-k 硬切上限", min: 1, max: 5, step: 1, value: 5, format: function (v) { return "前 " + v + " 个"; } },
      { id: "topp", label: "Top-p 核阈值", min: 0.30, max: 1.00, step: 0.05, value: 0.90, format: function (v) { return Number(v).toFixed(2); } }
    ],
    compute: function (v) {
      var tokens = [
        { name: "cache", z: 4.2 },
        { name: "quantize", z: 3.4 },
        { name: "batch", z: 2.5 },
        { name: "prune", z: 1.3 },
        { name: "rewrite", z: 0.4 }
      ];
      var T = Math.max(0.05, Number(v.temp));
      var topk = Math.max(1, Math.min(5, Math.round(Number(v.topk))));
      var topp = Math.max(0.1, Math.min(1.0, Number(v.topp)));

      /* 1. Temperature 缩放 + Softmax */
      var maxS = tokens[0].z / T;
      var exps = tokens.map(function (t) { return Math.exp(t.z / T - maxS); });
      var sumE = exps.reduce(function (a, b) { return a + b; }, 0);
      var baseP = exps.map(function (e) { return e / sumE; });

      /* 2. 先 Top-k 过滤 */
      var afterK = baseP.map(function (p, i) { return i < topk ? p : 0; });
      var sumK = afterK.reduce(function (a, b) { return a + b; }, 0);
      var normK = afterK.map(function (p) { return sumK > 0 ? p / sumK : 0; });

      /* 3. 再 Top-p 核过滤（至少保留 Top-1） */
      var cum = 0;
      var kept = [];
      for (var i = 0; i < tokens.length; i++) {
        if (i >= topk) {
          kept.push(false);
        } else if (i === 0) {
          kept.push(true);
          cum += normK[i];
        } else if (cum < topp - 1e-9) {
          kept.push(true);
          cum += normK[i];
        } else {
          kept.push(false);
        }
      }

      /* 4. 最终重归一化 */
      var sumFinal = 0;
      for (var j = 0; j < tokens.length; j++) {
        if (kept[j]) sumFinal += normK[j];
      }
      var finalP = tokens.map(function (_, idx) {
        return kept[idx] && sumFinal > 0 ? normK[idx] / sumFinal : 0;
      });

      /* 5. 计算熵 H 与有效候选数 2^H */
      var H = 0;
      var activeCnt = 0;
      for (var m = 0; m < finalP.length; m++) {
        if (finalP[m] > 1e-12) {
          activeCnt++;
          H -= finalP[m] * Math.log(finalP[m]) / Math.LN2;
        }
      }
      var effN = Math.pow(2, H);
      var top1Pct = finalP[0] * 100;

      var toneH = H < 0.6 ? "good" : (H < 1.5 ? "accent" : "warn");
      var bars = tokens.map(function (t, idx) {
        var fp = finalP[idx] * 100;
        var bp = baseP[idx] * 100;
        if (!kept[idx]) {
          var reason = idx >= topk ? "被 Top-k 剪掉" : "被 Top-p 剪掉";
          return {
            label: t.name + " (z=" + t.z.toFixed(1) + ")",
            pct: 0,
            text: "0.0% · " + reason + "（原 " + bp.toFixed(1) + "%）",
            tone: "bad"
          };
        }
        return {
          label: t.name + " (z=" + t.z.toFixed(1) + ")",
          pct: fp,
          text: fp.toFixed(1) + "%（缩放后原 " + bp.toFixed(1) + "%）",
          tone: idx === 0 ? "accent" : "good"
        };
      });

      var verdict;
      if (activeCnt === 1 || top1Pct >= 96) {
        verdict = "**近贪心锁定状态**：`" + tokens[0].name + "` 胜率高达 **" + top1Pct.toFixed(1) + "%**，输出极稳，适合分类、信息抽取与代码补全；但长文本易显呆板或循环复读。";
      } else if (H <= 1.35) {
        verdict = "**均衡探索状态**：保留了 **" + activeCnt + "** 个高质量候选，尾部低分噪音已被剪除，有效选择数 $2^H \\approx " + effN.toFixed(2) + "$，适合通用对话与摘要。";
      } else {
        verdict = "**高熵发散状态**：熵 $H = " + H.toFixed(2) + "$ bits（最大 2.32），尾部弱候选获得显著出场权，创意提升但格式漂移与胡说风险同步飙升！";
      }

      return {
        metrics: [
          { label: "Top-1 (cache) 胜率", value: top1Pct.toFixed(1) + "%", tone: top1Pct > 85 ? "good" : "accent" },
          { label: "保留候选词数", value: activeCnt + " / 5", tone: "c" },
          { label: "香农熵 H (bits)", value: H.toFixed(2), tone: toneH },
          { label: "有效选择数 2^H", value: effN.toFixed(2) + " 词", tone: toneH }
        ],
        bars: bars,
        verdict: verdict
      };
    },
    caption: "按主流推理引擎顺序计算：先做 logits/T 与 Softmax，再执行 Top-k 硬切，随后做 Top-p 核截断并重新归一化。"
  },
  sections: [
    {
      anchor: "Common inference parameters",
      title: "先把 12 个参数按“改什么”分进 4 个抽屉",
      badge: "全局鸟瞰 · 4 类控制面",
      md: String.raw`原文一上来给了 12 个常见参数的速查表。死背表格很累，按**它们在推理管线里动手脚的位置**分成 4 组，瞬间就记牢了：

1. **概率塑形组（控制“选谁”）**：` + "`temperature`" + String.raw`、` + "`top_p`" + String.raw`、` + "`top_k`" + String.raw`、` + "`presence_penalty`" + String.raw`、` + "`frequency_penalty`" + String.raw`、` + "`repetition_penalty`" + String.raw`、` + "`logit_bias`" + String.raw`。
2. **长度与停止组（控制“何时停”）**：` + "`max_tokens`" + String.raw`、` + "`min_tokens`" + String.raw`、` + "`stop`" + String.raw` / ` + "`stop_token_ids`" + String.raw`。
3. **算力倍增组（控制“出几份”）**：` + "`n`" + String.raw`、` + "`best_of`" + String.raw`。
4. **观测与复现组（控制“怎么查”）**：` + "`seed`" + String.raw`、` + "`logprobs`" + String.raw`。

下面这张流水线图把这 4 组参数在单步 Decode 中的精确拦截位置标了出来：`,
      viz: {
        type: "svg",
        title: "单步 Decode 的 Logits → 采样完整流水线",
        sub: "模型前向算完 Logits 之后，不同参数按先后次序逐级过滤与重塑分布。",
        svg: `<svg viewBox="0 0 640 232" role="img" aria-label="单步解码中 Logits 经过惩罚项、温度缩放、Softmax、Top-k、Top-p 与最终采样的流水线图">
          <defs>
            <marker id="mi-par-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
            </marker>
            <marker id="mi-par-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
          </defs>

          <!-- 第一行：前向输出 -> 惩罚与偏置 -> 温度缩放 -> Softmax -->
          <rect x="18" y="26" width="118" height="74" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
          <text x="77" y="50" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">1. 原始 Logits</text>
          <text x="77" y="70" text-anchor="middle" font-size="11" fill="var(--fig-muted)">LM Head 输出 z</text>
          <text x="77" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">长度 = 词表 |V|</text>

          <line x1="136" y1="63" x2="164" y2="63" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#mi-par-arr-a)"/>

          <rect x="166" y="26" width="138" height="74" rx="9" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.4"/>
          <text x="235" y="50" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">2. 惩罚与掩码</text>
          <text x="235" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">重复惩罚 / logit_bias</text>
          <text x="235" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">约束解码非法置 -∞</text>

          <line x1="304" y1="63" x2="332" y2="63" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#mi-par-arr-a)"/>

          <rect x="334" y="26" width="128" height="74" rx="9" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="398" y="50" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">3. 温度缩放</text>
          <text x="398" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">z' = z / T</text>
          <text x="398" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T→0 退化为 argmax</text>

          <line x1="462" y1="63" x2="490" y2="63" stroke="var(--fig-a)" stroke-width="1.5" marker-end="url(#mi-par-arr-a)"/>

          <rect x="492" y="26" width="130" height="74" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.4"/>
          <text x="557" y="50" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">4. Softmax</text>
          <text x="557" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">p_i = exp(z'_i)/Σ</text>
          <text x="557" y="88" text-anchor="middle" font-size="11" fill="var(--fig-muted)">此处可导出 logprobs</text>

          <!-- 折返箭头到第二行 -->
          <path d="M 557 100 L 557 120 L 94 120 L 94 136" fill="none" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#mi-par-arr)"/>

          <!-- 第二行：Top-k -> Top-p -> 多项采样 -> 停止检查 -->
          <rect x="18" y="138" width="146" height="76" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
          <text x="91" y="162" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">5. Top-k 硬截断</text>
          <text x="91" y="182" text-anchor="middle" font-size="11" fill="var(--fig-ink)">只留最高 k 个词</text>
          <text x="91" y="200" text-anchor="middle" font-size="11" fill="var(--fig-muted)">砍掉极低排名长尾</text>

          <line x1="164" y1="176" x2="190" y2="176" stroke="var(--fig-c)" stroke-width="1.5" marker-end="url(#mi-par-arr)"/>

          <rect x="192" y="138" width="148" height="76" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
          <text x="266" y="162" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">6. Top-p 核截断</text>
          <text x="266" y="182" text-anchor="middle" font-size="11" fill="var(--fig-ink)">累积概率 ≥ p 截止</text>
          <text x="266" y="200" text-anchor="middle" font-size="11" fill="var(--fig-muted)">自适应胖瘦并重归一化</text>

          <line x1="340" y1="176" x2="366" y2="176" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#mi-par-arr)"/>

          <rect x="368" y="138" width="122" height="76" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
          <text x="429" y="162" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">7. 抽样 (Seed)</text>
          <text x="429" y="182" text-anchor="middle" font-size="11" fill="var(--fig-ink)">按重归一化分布</text>
          <text x="429" y="200" text-anchor="middle" font-size="11" fill="var(--fig-muted)">掷骰子选出 token</text>

          <line x1="490" y1="176" x2="512" y2="176" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#mi-par-arr)"/>

          <rect x="514" y="138" width="108" height="76" rx="9" fill="var(--fig-surface)" stroke="var(--fig-b)" stroke-width="1.4"/>
          <text x="568" y="162" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-b)">8. 终止判定</text>
          <text x="568" y="182" text-anchor="middle" font-size="11" fill="var(--fig-ink)">EOS / stop 串</text>
          <text x="568" y="200" text-anchor="middle" font-size="11" fill="var(--fig-muted)">max / min_tokens</text>
        </svg>`,
        caption: "不同推理框架在步骤 2、3、5、6 的具体先后顺序可能有细微差异（例如先 T 再惩罚或先惩罚再 T），因此跨框架迁移时必须把参数当成评测变量重新验证。"
      },
      readTip: "留意原文表后紧跟的警告：不同服务商和引擎对同名参数的实现细节并不完全一致，千万别把参数当成跨模型可移植的保证。",
      pitfall: "很多团队换了推理框架（例如从 OpenAI 迁到自托管 vLLM），直接照搬旧的 `temperature` 和 `repetition_penalty`，结果线上画风突变——不同模型的 Logits 尺度（尖锐度）本身就不一样。"
    },
    {
      anchor: "Temperature",
      title: "Temperature 的数学直觉：放大还是抹平“分差”",
      badge: "① 具体手算 → 通用公式",
      md: String.raw`Temperature 做的事极简单——在进 Softmax 前，把每个候选词的 logit 统统除以 $T$：

$$p_i(T) = \frac{\exp(z_i / T)}{\sum_{j} \exp(z_j / T)}$$

关键不在绝对值，而在**任意两个候选词的分差** $\Delta z = z_1 - z_2$ 被缩放成了 $\Delta z / T$！拿顶部探针里的前两名 ` + "`cache`" + String.raw` ($z_1=4.2$) 与 ` + "`quantize`" + String.raw` ($z_2=3.4$，分差 $\Delta z = 0.8$) 手算三档温度：

| 温度 $T$ | 缩放后分差 $\Delta z / T$ | 两者胜率比 $e^{\Delta z / T}$ | ` + "`cache`" + String.raw` 最终概率（含其余 3 词） | 直觉效果 |
|---|---|---|---|---|
| **$T = 0.2$** | $0.8 / 0.2 = 4.0$ | $e^{4.0} \approx 54.6 : 1$ | **98.1%** | 赢家通吃，近乎确定 |
| **$T = 1.0$** | $0.8 / 1.0 = 0.8$ | $e^{0.8} \approx 2.23 : 1$ | **58.5%** | 忠实保留模型原生态分布 |
| **$T = 2.0$** | $0.8 / 2.0 = 0.4$ | $e^{0.4} \approx 1.49 : 1$ | **34.5%** | 强行拉平，尾部弱词疯狂逆袭 |

- 当 $T \to 0^+$ 时，哪怕第一名只领先 ` + "`0.001`" + String.raw`，除以极小数后差距趋近 $+\infty$，概率 100% 坍缩到最大项，这就是**贪心解码（Greedy Decoding）**。
- 当 $T \to +\infty$ 时，所有分差归零，词表里 128,000 个词变成完全均匀分布，胡言乱语。`,
      readTip: "重点读本节最后一段关于「低温 ≠ 事实准确」的澄清——这是面试和工程评审里最高频的误区之一。",
      pitfall: "把 `temperature=0` 当作“抗幻觉开关”是错觉：温度只管采样随机性，不管知识对错。若 Prompt 没给足检索依据（RAG）或模型本来就记错了，低温只会让模型每次都**稳稳地复读同一个错误答案**。"
    },
    {
      anchor: "Top-p and top-k sampling",
      title: "为什么 Top-p 比 Top-k 更聪明：自适应截断 vs 一刀切",
      badge: "② 视觉对比 · 分布胖瘦",
      md: String.raw`即使设了中等温度，大词表（往往 5 万～15 万个 token）的尾部仍有成千上万个概率只有 $10^{-5}$ 的离谱词——单个概率极小，但合起来能占到几个百分点，一旦抽中就会让整句话脱轨。**Top-k 和 Top-p 都是“剪尾巴”的剪刀，但剪法截然不同**：

- **Top-k（死板硬切）**：不管模型此刻是“笃定唯一答案”还是“八个词都挺合适”，永远只留前 $k$ 个。
- **Top-p（自适应核采样）**：按概率从大到小累加，凑够阈值 $p$（如 $0.90$）立刻收手。模型越笃定，留下的候选越少；模型越开放，留下的候选越多。

左侧原文里有一个网页交互组件 ` + "`<TopPvsTopK />`" + String.raw`，离线阅读时这里直接给你画透它要揭示的核心反差：`,
      viz: {
        type: "svg",
        title: "尖锐分布 vs 扁平分布：Top-p (0.9) 与 Top-k (4) 的截断差异",
        sub: "同样 6 个候选词，Top-k 死守“保留 4 个”，而 Top-p 自动在 1 个和 5 个之间伸缩。",
        svg: `<svg viewBox="0 0 640 248" role="img" aria-label="对比尖锐分布与扁平分布下 Top-p 自适应截断和 Top-k 固定截断的差异图">
          <!-- 左面板：尖锐分布 -->
          <rect x="18" y="18" width="292" height="212" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="164" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">场景 A：答案很明确（尖锐分布）</text>
          <text x="164" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">如 "Paris is the capital of ___"</text>

          <!-- 柱子基线 y=176，高满 100px -->
          <line x1="36" y1="176" x2="294" y2="176" stroke="var(--fig-line)" stroke-width="1.2"/>
          <!-- 92%, 3%, 2%, 1.5%, 1%, 0.5% -->
          <rect x="46" y="84" width="28" height="92" rx="3" fill="var(--fig-good)"/>
          <text x="60" y="79" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">92%</text>
          <rect x="88" y="170" width="28" height="6" rx="2" fill="var(--fig-warn)"/>
          <rect x="130" y="171" width="28" height="5" rx="2" fill="var(--fig-warn)"/>
          <rect x="172" y="172" width="28" height="4" rx="2" fill="var(--fig-warn)"/>
          <rect x="214" y="173" width="28" height="3" rx="2" fill="var(--fig-line)"/>
          <rect x="256" y="174" width="28" height="2" rx="2" fill="var(--fig-line)"/>

          <!-- Top-p 竖虚线（仅留1个） -->
          <line x1="81" y1="74" x2="81" y2="186" stroke="var(--fig-good)" stroke-width="1.6" stroke-dasharray="4 3"/>
          <text x="84" y="106" font-size="11" font-weight="600" fill="var(--fig-good)">Top-p=0.9 止步于此 (1词)</text>

          <!-- Top-k 竖虚线（硬留4个） -->
          <line x1="207" y1="116" x2="207" y2="186" stroke="var(--fig-warn)" stroke-width="1.6" stroke-dasharray="4 3"/>
          <text x="202" y="132" text-anchor="end" font-size="11" fill="var(--fig-warn)">Top-k=4 硬放进3个噪音</text>

          <text x="164" y="212" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Top-p 干净锁定唯一高分项，不放垃圾进池子</text>

          <!-- 右面板：扁平分布 -->
          <rect x="330" y="18" width="292" height="212" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="476" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">场景 B：多种续写都合理（扁平分布）</text>
          <text x="476" y="60" text-anchor="middle" font-size="11" fill="var(--fig-muted)">如 "Once upon a time, a ___"</text>

          <line x1="348" y1="176" x2="606" y2="176" stroke="var(--fig-line)" stroke-width="1.2"/>
          <!-- 24%, 21%, 18%, 16%, 13%, 8% -->
          <rect x="358" y="116" width="28" height="60" rx="3" fill="var(--fig-a)"/>
          <text x="372" y="111" text-anchor="middle" font-size="11" fill="var(--fig-a)">24%</text>
          <rect x="400" y="124" width="28" height="52" rx="3" fill="var(--fig-a)"/>
          <text x="414" y="119" text-anchor="middle" font-size="11" fill="var(--fig-a)">21%</text>
          <rect x="442" y="131" width="28" height="45" rx="3" fill="var(--fig-a)"/>
          <text x="456" y="126" text-anchor="middle" font-size="11" fill="var(--fig-a)">18%</text>
          <rect x="484" y="136" width="28" height="40" rx="3" fill="var(--fig-a)"/>
          <text x="498" y="131" text-anchor="middle" font-size="11" fill="var(--fig-a)">16%</text>
          <rect x="526" y="144" width="28" height="32" rx="3" fill="var(--fig-good)"/>
          <text x="540" y="139" text-anchor="middle" font-size="11" fill="var(--fig-good)">13%</text>
          <rect x="568" y="156" width="28" height="20" rx="3" fill="var(--fig-line)"/>
          <text x="582" y="151" text-anchor="middle" font-size="11" fill="var(--fig-muted)">8%</text>

          <!-- Top-k=4 线 -->
          <line x1="519" y1="84" x2="519" y2="186" stroke="var(--fig-warn)" stroke-width="1.6" stroke-dasharray="4 3"/>
          <text x="514" y="96" text-anchor="end" font-size="11" fill="var(--fig-warn)">Top-k=4 错杀第5个好词</text>

          <!-- Top-p=0.9 线（前5个累加92%） -->
          <line x1="561" y1="74" x2="561" y2="186" stroke="var(--fig-good)" stroke-width="1.6" stroke-dasharray="4 3"/>
          <text x="556" y="83" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">Top-p=0.9 留前5词 (92%)</text>

          <text x="476" y="212" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Top-p 随不确定度扩张池子，保留合理多样性</text>
        </svg>`,
        caption: "工业界默认优先调 temperature + top_p，而非单靠 top_k；两者联用时，通常由 top_k 先设一个宽松硬上限（如 50），再交给 top_p 精细收口。"
      },
      readTip: "顺着原文「Which one should you tune」的小清单记一条铁律：**评测调参时永远控制变量，不要把 T、top_p、top_k 三个一起改**。",
      pitfall: "很多模型官方推荐默认配置（如 Qwen / Llama 某些版本的推荐 `top_k=20, top_p=0.8`）是结合其后训练分布标定过的；如果发现设了很低温度仍然偶尔崩坏，先检查是不是忘了关掉极端的 `top_k` 或过高的惩罚项。"
    },
    {
      anchor: "Output length",
      title: "长度控制：max_tokens 其实是显存与尾延迟的保险丝",
      badge: "③ 系统账本 · 吞吐与显存",
      md: String.raw`从算法视角看，` + "`max_tokens`" + String.raw` 只是“最多写多少字”；但从**推理系统视角**看，Decode 是逐 token 串行的显存带宽瓶颈过程，每多吐 1 个 token 就意味着：

1. **多读一次全模型权重**：对于 70B FP8 模型，每步都要从 HBM 搬 ~70 GB 权重，输出长度翻倍 ≈ Decode 延迟直接翻倍；
2. **多占一帧 KV Cache 槽位**：长请求赖在 Running Batch 里不走，会长期锁住显存块，导致后面排队的新请求迟迟进不了批（队头阻塞 / 抬高 P99 延迟）。

因此原文给的工程铁律极其务实：
- **短任务（分类/打标/抽取）**：把 ` + "`max_tokens`" + String.raw` 压死（如 ` + "`< 50`" + String.raw` 或 ` + "`< 100`" + String.raw`），防止一条异常 Prompt 让模型发疯写 4096 字小作文拖垮整批作业；
- **批处理离线任务**：必须设硬上限，避免 1% 的“死循环坏样本”把整个 Batch 的完成时间拖慢 10 倍；
- **` + "`min_tokens`" + String.raw` 慎用**：它会屏蔽 ` + "`<EOS>`" + String.raw` 强制模型凑字数，一旦自然答案提前说完，模型只能强行注水废话。`,
      readTip: "注意原文最后一段如何把参数拉回调度器与 KV Cache——这就是“推理工程”看参数和纯“提示词玩家”看参数的分水岭。",
      pitfall: "线上最常见事故之一：开启了结构化 JSON 输出，却把 `max_tokens` 设得过紧，结果 JSON 在最后一个 `}` 前被硬生生腰斩，下游反序列化全线报错！"
    },
    {
      anchor: "Stop sequences",
      title: "Stop Sequences：好用的“刹车线”，但不是 Schema 护栏",
      badge: "④ 边界控制 · 停止机制",
      md: String.raw`停止序列（字符串级的 ` + "`stop`" + String.raw` 或底层 token 级的 ` + "`stop_token_ids`" + String.raw`）就像给解码器拉一条红外绊线：一旦生成序列撞上 ` + "`\"\\n\\nUser:\"`" + String.raw` 或 ` + "`\"</sql>\"`" + String.raw`，立刻掐断解码，省掉后续无意义 token 的延迟与费用。

但必须分清它与约束解码的本质差别：
- ` + "`stop`" + String.raw` 是**事后被动刹车**——只管停，不管停之前的内容是否合法；
- 如果需要 100% 合法 JSON / 字段类型合规，必须用下一篇讲的 **Structured Outputs / Constrained Decoding**。`,
      readTip: "留意原文关于 `stop`（字符串）与 `stop_token_ids`（底层 token ID）的区分：自托管引擎上用 token ID 能避免分词边界错位。",
      pitfall: "千万别拿常见子串当 stop 序列！比如把 `\"}\"` 当 stop 序列去截嵌套 JSON，或者把 `\"Note\"` 当 stop 序列——只要正文里正常出现这个词，回答就会被一刀腰斩。"
    },
    {
      anchor: "Repetition penalties",
      title: "三种重复惩罚：线性扣分 vs 倍数压缩的细微差别",
      badge: "⑤ 分布修正 · 防复读机",
      md: String.raw`贪心或低温解码最经典的病灶就是陷入复读死循环（如 ` + "`\"...and so on and so on...\"`" + String.raw`）。三种常见惩罚参数虽然都给出现过的词减分，但数学机制不同：

| 参数 | 触发条件 | 数学直觉（记词 $i$ 已出现 $c_i$ 次） | 适用场景 |
|---|---|---|---|
| **` + "`presence_penalty`" + String.raw`** | 只要出现过（$c_i \ge 1$） | $z_i' = z_i - \alpha_{\text{pres}} \cdot \mathbb{1}[c_i > 0]$（一次性扣分） | 鼓励换新话题、发散列举 |
| **` + "`frequency_penalty`" + String.raw`** | 出现越多次扣越狠 | $z_i' = z_i - \alpha_{\text{freq}} \cdot c_i$（随频次线性叠加） | 压制口头禅与高频短语重复 |
| **` + "`repetition_penalty`" + String.raw`** | 常见于开源引擎（涵盖 Prompt+输出） | 正 logit 除以 $\theta$、负 logit 乘以 $\theta$（$\theta > 1$ 抑制） | vLLM / HuggingFace 栈通用防循环 |

把它们看成**止痛药而非治本药**：如果复读是因为上下文太脏、指令冲突或任务本身就需要重复出现 JSON 键名，猛加惩罚只会逼模型为了躲避旧词而开始造生僻词、毁掉语法。`,
      readTip: "原文提醒 `repetition_penalty > 1` 抑制重复、`< 1` 反而鼓励重复，和 OpenAI 体系中正值即抑制的 `presence/frequency_penalty` 基准点不同（一个是 1.0，一个是 0.0）。",
      pitfall: "在写代码或生成 JSON 列表时开启过高 `frequency_penalty` 或 `repetition_penalty` 是灾难：模型会被迫回避重复出现合法的变量名、引号或字段名，导致代码编译失败或 JSON 键名漂移！"
    },
    {
      anchor: "Multiple candidates",
      title: "n 与 best_of：一次请求引爆 N 倍 Decode 算力账单",
      badge: "⑥ 算力杠杆 · 成本警示",
      md: String.raw`部分接口允许单次请求同时采样多条候选回答：
- **` + "`n`" + String.raw`**：最终返回给调用方的候选条数；
- **` + "`best_of`" + String.raw`**：服务端在内部先生成更多条，再按平均 logprob 等指标挑出最好的 ` + "`n`" + String.raw` 条返回（要求 ` + "`best_of >= n`" + String.raw`）。

Prefill 阶段所有候选可以**共享同一份 Prompt 的 KV Cache**，看似省了一半？错！在输出较长的场景里，真正烧钱的是 Decode：请求 ` + "`best_of=5`" + String.raw` 相当于同时跑 5 条独立解码轨迹，不仅产生接近 **5 倍的生成 token 计算与 KV Cache 增量**，还会把未返回的 4 条草稿的算力成本全部记在你头上。`,
      readTip: "对照原文的 Good / Poor / Risky fit 三分法：只把它留在离线评测、Test-time Scaling 精排或头脑风暴，别默认开在高频在线对话里。",
      pitfall: "在线聊天如果开启 `best_of=4` 做隐藏择优，不仅成本暴涨，而且由于必须等 4 条候选中**最慢的那一条**生成完毕才能比较挑选，流式首字体验和 P99 延迟会直接崩掉。"
    },
    {
      anchor: "Reproducibility and log probabilities",
      title: "seed 与 logprobs：调试显微镜，而非线上铁律",
      badge: "⑦ 可观测性 · 复现边界",
      md: String.raw`- **` + "`seed`" + String.raw`**：固定采样器的伪随机数种子。在**模型版本、硬件内核、批处理形态完全不变**的前提下，它能让非零温度的采样也尽量复现，非常适合 Prompt A/B 测试和 Bug 复现。
- **` + "`logprobs`" + String.raw` / ` + "`prompt_logprobs`" + String.raw`**：直接把 Softmax 后的对数概率摊给你看。比如做二分类（` + "`Yes`" + String.raw` / ` + "`No`" + String.raw`）时，你不再只能看到离散标签，还能拿到 $P(\text{Yes}) = 0.61$ vs $0.99$ 的**连续置信度**，进而设拒识阈值或路由给人工/大模型。

> **铺垫悬念**：为什么原文强调即便设了 ` + "`seed`" + String.raw`（甚至 ` + "`temperature=0`" + String.raw`），线上依然可能吐出不同答案？这个谜题会在本组最后一篇 **Deterministic inference** 里彻底破案。`,
      readTip: "留意 `logprobs` 的网络与序列化开销：开启 `top_logprobs=20` 会把每个输出 token 的 JSON 载荷放大数倍，只在需要置信度信号或排障时按需开启。",
      pitfall: "把 `seed` 当作生产级合规复现承诺是危险的——在托管 API 上，服务端只要热更新了内核版本或并发批大小变了，同一个 `seed` 照样会飘。"
    },
    {
      anchor: "Advanced controls",
      title: "进阶手术刀：logit_bias、bad_words 与 allowed_token_ids",
      badge: "⑧ 词表直操 · 精准干预",
      md: String.raw`当调温和写提示词都太软时，可以直接对词表动手术：
- **` + "`logit_bias`" + String.raw`**：给指定 ` + "`token_id`" + String.raw` 的原始 logit 直接加减一个偏置（如 ` + "`+5`" + String.raw` 强推、` + "`-100`" + String.raw` 彻底封杀）；
- **` + "`bad_words`" + String.raw`**：屏蔽特定多 token 词组序列；
- **` + "`allowed_token_ids`" + String.raw`**：白名单锁死只允许输出指定 token 集合（例如强制只输出 ` + "`0`" + String.raw`/` + "`1`" + String.raw` 对应的 ID）。

这些参数威力巨大，但**高度绑定具体 Tokenizer**——换一个模型家族，同一个词的 ` + "`token_id`" + String.raw` 就全变了。`,
      readTip: "把这一节看作通往下一篇 `Structured outputs` 的桥梁：约束解码本质上就是每一步自动动态计算 `allowed_token_ids` 的状态机。",
      pitfall: "最经典的分词坑：你想用 `logit_bias` 封杀英文单词 `apple`，却只屏蔽了 `\"apple\"` 的 token ID，忘了还有带前导空格的 `\" apple\"`、首字母大写的 `\" Apple\"` 以及拆成子词的 `\"app\" + \"le\"`！"
    },
    {
      anchor: "Recommended starting points",
      title: "生产起点速查：别盲猜，先从这张基线表起步",
      badge: "Diátaxis · 实战查表",
      md: String.raw`结合原文推荐表与推理系统视角，上线前可以按任务类型先定初始基线，再在自己的真实评测集上单变量微调：

- **强确定 / 机器消费类（分类、抽取、代码补全）**：` + "`temperature: 0.0–0.2`" + String.raw`，` + "`top_p: 1.0`" + String.raw`，配紧凑 ` + "`max_tokens`" + String.raw`（外加结构化约束解码兜底）；
- **知识接地类（RAG 问答、摘要）**：` + "`temperature: 0.1–0.5`" + String.raw`，` + "`top_p: 0.9–1.0`" + String.raw`，在准确忠实与行文流畅间取平衡；
- **通用对话**：` + "`temperature: 0.5–0.8`" + String.raw`，` + "`top_p: 0.9–1.0`" + String.raw`；
- **强发散类（头脑风暴、创意写作）**：` + "`temperature: 0.7–1.2`" + String.raw`，` + "`top_p: 0.9–0.95`" + String.raw`（此时一定要留着 ` + "`top_p`" + String.raw` 兜底砍掉离谱长尾！）。`,
      readTip: "原文最后一段再次点题：生产调参同时也是基础设施决策，任何放宽输出长度或采样发散度的改动，都要在压测中观察 P99 延迟和 KV Cache 水位。"
    },
    {
      anchor: "FAQs",
      title: "三个常考澄清：推理参数 vs 训练超参、提前截断与跨栈兼容",
      badge: "排错清单 · FAQ 提炼",
      md: String.raw`1. **推理参数 ≠ 训练超参数（Hyperparameters）**：学习率、Batch Size、层数是训练期定死的超参；推理参数是模型训完后、**每次请求实时传入**的解码控制项。
2. **输出莫名提前截断，按这 4 步秒查**：① ` + "`max_tokens`" + String.raw` 触顶（看返回 ` + "`finish_reason == \"length\"`" + String.raw`）；② 误撞 ` + "`stop`" + String.raw` 序列；③ 模型自己提前吐了 ` + "`<EOS>`" + String.raw`；④ 触发服务商侧安全过滤或上下文总窗上限。
3. **跨引擎兼容性**：OpenAI 兼容接口不保证支持所有开源引擎参数（如 ` + "`top_k`" + String.raw`、` + "`min_tokens`" + String.raw`、` + "`repetition_penalty`" + String.raw` 在标准 OpenAI API 里默认不存在，需通过 ` + "`extra_body`" + String.raw` 透传给 vLLM/SGLang）。`,
      readTip: "排查线上截断事故时，永远第一时间打印 API 响应里的 `finish_reason` 字段，它比肉眼猜快十倍。"
    }
  ],
  checks: [
    {
      q: "为什么在 `temperature = 1.2` 做创意写作时，通常还要配合 `top_p = 0.9` 而不是 `top_p = 1.0`？",
      a: String.raw`高温度会把词表里成千上万个极低分的离谱尾部词概率集体抬高；配合 ` + "`top_p = 0.9`" + String.raw` 可以在保留多个合理创意分支的同时，一刀剪掉底部 10% 的长尾噪音，防止高熵采样突然蹦出乱码或语法崩坏。`
    },
    {
      q: "手算验证：如果两个候选词的原始 logit 差 1.0，把 Temperature 从 1.0 调到 0.5，它们的概率比值会怎么变？",
      a: String.raw`原始概率比值为 $e^{1.0/1.0} = e^1 \approx 2.72$；温度降到 $0.5$ 后，缩放分差变成 $1.0/0.5 = 2.0$，概率比值变为 $e^2 \approx 7.39$——领先优势呈**指数级**扩大。`
    },
    {
      q: "某团队把在线客服接口的 `best_of` 从 1 改成 4 以期提升回答质量，上线后为什么 P99 延迟和 GPU 显存占用一起爆表？",
      a: String.raw`因为 ` + "`best_of=4`" + String.raw` 会让服务端在 Decode 阶段为每条请求并发生成 4 条独立序列，不仅消耗近 4 倍的生成算力与 KV Cache 增量，还必须等待 4 条中最长/最慢的那条完成后才能统一择优返回，直接拉爆长尾延迟。`
    }
  ]
});
