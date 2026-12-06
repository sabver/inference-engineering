window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/structured-outputs.md", {
  title: "结构化输出演进史：从祈祷 JSON 到 FSM 逐 Token 掩码",
  enTitle: "Structured outputs",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 10,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  modelWhy: "结构化输出的三条路线不是平行的三个选项，而是一部清晰的系统演进史：v0 纯 Prompt 祈祷 → v1 校验失败就 Re-prompt 重试 → v2 深入解码器内部用 FSM 状态机逐 token 掩码 Logits。按演进视角拆解，你立刻明白每一代解决了什么痛点、又留下什么开销。",
  tldr: "要把 LLM 接进数据库、API 和 Agent 管道，光靠 Prompt 说「请只返回 JSON」永远挡不住万分之一的格式崩溃。**约束解码（Constrained Decoding）把 JSON Schema 编译成有限状态机（FSM/CFG），在每步采样前把所有违规 token 的 logit 强行置为 $-\\infty$，做到 0 次重试、100% 语法合规。**",
  crux: "v0 靠 Prompt 祈祷会解析崩溃，v1 靠 Re-prompting 重试会烧掉 2×–3× 吞吐与长尾延迟——**怎么在不增加任何额外前向调用的前提下，让模型物理上“吐不出”哪怕一个非法字符？**",
  related: [
    { href: "ch/01-decode-loop.html", label: "第 1 章 · 解码循环中的 Logits 与采样" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 重试如何放大 P99 尾延迟" },
    { href: "ch/13-serving.html", label: "第 13 章 · 推理引擎集成架构" }
  ],
  glossary: [
    { en: "Structured Outputs", zh: "结构化输出", hint: "严格遵循 JSON Schema / XML / 正则等机器可读契约的模型响应" },
    { en: "JSON Mode", zh: "早期 JSON 模式", hint: "仅保证输出是合法 JSON 语法，但不强制字段名、类型与必填项符合指定 Schema" },
    { en: "Re-prompting", zh: "校验失败重提示", hint: "生成完毕后由客户端校验，不合规则把报错信息塞回 Prompt 让模型重写（如 Instructor）" },
    { en: "Constrained Decoding", zh: "约束解码 / 受控生成", hint: "在推理引擎每步采样前实时屏蔽违背语法状态的 token，从源头杜绝非法输出" },
    { en: "FSM / CFG", zh: "有限状态机 / 上下文无关文法", hint: "将正则或 JSON Schema 编译成可执行状态转移图，用于判断当前步哪些 token 合法" },
    { en: "Logit Masking", zh: "Logits 掩码屏蔽", hint: "将非法候选 token 的原始 logit 设为 -∞，使其经 Softmax 后采样概率严格为 0" }
  ],
  heroViz: {
    type: "stepper",
    title: "动手推演：FSM 状态机如何逐 Token 掩码，锁死 100% 合法 JSON",
    sub: "目标 Schema：{ sentiment: \"positive\"|\"negative\", confidence: float }。点击下一步观察每步哪些 token 拿绿灯、哪些被直接置 -∞。",
    steps: [
      {
        label: "步 1 · 起始状态 S0",
        svg: `<svg viewBox="0 0 640 202" role="img" aria-label="约束解码步骤1：起始状态 S0 只允许左大括号 token，屏蔽闲聊开场白">
          <rect x="18" y="16" width="184" height="170" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="110" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">FSM 状态：S0 (开始)</text>
          <text x="110" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">已生成前缀：</text>
          <rect x="34" y="78" width="152" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="110" y="99" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-muted)">(空)</text>
          <text x="110" y="136" text-anchor="middle" font-size="11" fill="var(--fig-muted)">唯一合法转移：</text>
          <text x="110" y="156" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">必须输出 "{"</text>

          <rect x="220" y="16" width="402" height="170" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="236" y="42" font-size="12" font-weight="600" fill="var(--fig-ink)">词表 Logits 实时掩码拦截（采样前）</text>

          <rect x="236" y="58" width="370" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="76" font-size="11" fill="var(--fig-muted)">"Sure"  原 z = +6.4</text>
          <text x="594" y="76" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞ (P=0%)</text>

          <rect x="236" y="94" width="370" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="112" font-size="11" fill="var(--fig-muted)">"Here"  原 z = +5.9</text>
          <text x="594" y="112" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞ (P=0%)</text>

          <rect x="236" y="130" width="370" height="32" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="248" y="151" font-size="12" font-weight="600" fill="var(--fig-good)">"{"  原 z = +4.1</text>
          <text x="594" y="151" text-anchor="end" font-size="12" font-weight="600" fill="var(--fig-good)">唯一合法 → 放行 (P=100%)</text>
        </svg>`,
        metrics: [
          { label: "合法 Token 数", value: "1 / 128,000", tone: "good" },
          { label: "屏蔽比例", value: "99.999%", tone: "accent" },
          { label: "选中 Token", value: "{", tone: "good" }
        ],
        note: "哪怕模型原本最想礼貌客套一句 `\"Sure, here is the JSON:\"`（原始 logit 高达 `+6.4`），掩码也会把这些开场白瞬间置为 $-\\infty$，强制从 `{` 开始！"
      },
      {
        label: "步 2 · 固定键名 S1",
        svg: `<svg viewBox="0 0 640 202" role="img" aria-label="约束解码步骤2：键名状态 S1 强制输出 schema 规定的 sentiment 字段名，支持 Jump-Forward 跳过">
          <rect x="18" y="16" width="184" height="170" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="110" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">FSM 状态：S1 (键名)</text>
          <text x="110" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">已生成前缀：</text>
          <rect x="34" y="78" width="152" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="110" y="99" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">{</text>
          <text x="110" y="136" text-anchor="middle" font-size="11" fill="var(--fig-muted)">压缩状态机提示：</text>
          <text x="110" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">固定语法串可前跳加速</text>

          <rect x="220" y="16" width="402" height="170" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="236" y="42" font-size="12" font-weight="600" fill="var(--fig-ink)">只放行 Schema 规定的键名路径</text>

          <rect x="236" y="58" width="370" height="32" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="248" y="79" font-size="12" font-weight="600" fill="var(--fig-good)">"\"sentiment\": \""</text>
          <text x="594" y="79" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">合法固定路径 → 放行/直填</text>

          <rect x="236" y="100" width="370" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="118" font-size="11" fill="var(--fig-muted)">"\"tone\":" (自造字段名)</text>
          <text x="594" y="118" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞</text>

          <rect x="236" y="136" width="370" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="154" font-size="11" fill="var(--fig-muted)">"\"Sentiment\":" (大小写漂移)</text>
          <text x="594" y="154" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞</text>
        </svg>`,
        metrics: [
          { label: "字段名漂移", value: "0% 可能", tone: "good" },
          { label: "加速技巧", value: "Jump-Forward", tone: "c" },
          { label: "当前累积", value: "{\"sentiment\": \"", tone: "accent" }
        ],
        note: "当 FSM 检测到连续几个 token 只有唯一确定路径（例如固定键名 `\"sentiment\": \"`），像 SGLang Compressed FSM 这类引擎甚至能直接 **Jump-Forward 一次填完**，少跑好几步昂贵的 GPU Decode！"
      },
      {
        label: "步 3 · 枚举分支 S2",
        svg: `<svg viewBox="0 0 640 202" role="img" aria-label="约束解码步骤3：枚举状态 S2 只放行 positive 或 negative，在合法集合内按模型真实概率选择">
          <rect x="18" y="16" width="184" height="170" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="110" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">FSM 状态：S2 (枚举值)</text>
          <text x="110" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">已生成前缀：</text>
          <rect x="28" y="78" width="164" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="110" y="99" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">{"sentiment": "</text>
          <text x="110" y="136" text-anchor="middle" font-size="11" fill="var(--fig-muted)">合法枚举分支：</text>
          <text x="110" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">positive | negative</text>

          <rect x="220" y="16" width="402" height="170" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="236" y="42" font-size="12" font-weight="600" fill="var(--fig-ink)">在合法分支内保留模型真实语义判断</text>

          <rect x="236" y="58" width="370" height="30" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="248" y="77" font-size="12" font-weight="600" fill="var(--fig-good)">"negative"  原 z = +7.8</text>
          <text x="594" y="77" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">合法 · 重归一化 99.6% ✓</text>

          <rect x="236" y="96" width="370" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>
          <text x="248" y="115" font-size="11" fill="var(--fig-ink)">"positive"  原 z = +2.3</text>
          <text x="594" y="115" text-anchor="end" font-size="11" fill="var(--fig-a)">合法 · 重归一化 0.4%</text>

          <rect x="236" y="134" width="370" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="153" font-size="11" fill="var(--fig-muted)">"very bad" / "neutral"  原 z = +6.1</text>
          <text x="594" y="153" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">超出枚举 → 置 -∞</text>
        </svg>`,
        metrics: [
          { label: "合法分支", value: "2 个枚举项", tone: "accent" },
          { label: "语义决策权", value: "仍归模型", tone: "good" },
          { label: "选中结果", value: "negative", tone: "good" }
        ],
        note: "关键直觉：约束解码**只锁结构、不代做判断**——工单内容偏负面时，模型在两个合法分支里把 `negative` 打到 `+7.8`，顺理成章胜出，同时把模型偶尔爱造的 `\"slightly negative\"` 彻底挡在门外。"
      },
      {
        label: "步 4 · 数值类型 S3",
        svg: `<svg viewBox="0 0 640 202" role="img" aria-label="约束解码步骤4：数值状态 S3 只放行数字和小数点，阻止带引号的字符串或百分号">
          <rect x="18" y="16" width="184" height="170" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="110" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">FSM 状态：S3 (浮点数)</text>
          <text x="110" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">已生成前缀：</text>
          <rect x="26" y="78" width="168" height="44" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="110" y="96" text-anchor="middle" font-size="11" fill="var(--fig-good)">{"sentiment":"negative",</text>
          <text x="110" y="113" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">"confidence":</text>
          <text x="110" y="150" text-anchor="middle" font-size="11" fill="var(--fig-muted)">合法字符集：[0-9] 与 .</text>

          <rect x="220" y="16" width="402" height="170" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="236" y="42" font-size="12" font-weight="600" fill="var(--fig-ink)">强类型守卫：杜绝把 float 写成字符串或百分号</text>

          <rect x="236" y="58" width="370" height="30" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="248" y="77" font-size="12" font-weight="600" fill="var(--fig-good)">"0.87"  (匹配 float 正则)</text>
          <text x="594" y="77" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">合法放行 ✓</text>

          <rect x="236" y="96" width="370" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="115" font-size="11" fill="var(--fig-muted)">"\"0.87\"" (误加双引号变 string)</text>
          <text x="594" y="115" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞</text>

          <rect x="236" y="134" width="370" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="248" y="153" font-size="11" fill="var(--fig-muted)">"87%" / "high"</text>
          <text x="594" y="153" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞</text>
        </svg>`,
        metrics: [
          { label: "类型契约", value: "JSON number", tone: "good" },
          { label: "强类型拦截", value: "引号 / % 全封杀", tone: "accent" },
          { label: "选中结果", value: "0.87", tone: "good" }
        ],
        note: "下游数据库/强类型语言最怕模型把浮点数写成 `\"0.87\"` 或 `\"high\"`——在 FSM 的数值状态下，双引号 `\"` 和字母 token 全被掩码直接封死。"
      },
      {
        label: "步 5 · 闭合终止 S4",
        svg: `<svg viewBox="0 0 640 202" role="img" aria-label="约束解码步骤5：闭合状态 S4 输出右大括号后立即锁定 EOS，防止尾随解释废话">
          <rect x="18" y="16" width="234" height="170" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="135" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">FSM 状态：S4 (接受态)</text>
          <rect x="30" y="58" width="210" height="72" rx="6" fill="var(--surface)" stroke="var(--fig-good)"/>
          <text x="42" y="80" font-size="11" font-weight="600" fill="var(--fig-ink)">{</text>
          <text x="52" y="96" font-size="11" fill="var(--fig-ink)">"sentiment": "negative",</text>
          <text x="52" y="112" font-size="11" fill="var(--fig-ink)">"confidence": 0.87</text>
          <text x="42" y="126" font-size="11" font-weight="600" fill="var(--fig-ink)">}</text>
          <text x="135" y="156" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">100% 一次通过 JSON.parse()</text>

          <rect x="268" y="16" width="354" height="170" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="284" y="42" font-size="12" font-weight="600" fill="var(--fig-ink)">闭合后立刻锁死终止，杜绝画蛇添足</text>

          <rect x="284" y="62" width="322" height="32" rx="5" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="296" y="83" font-size="12" font-weight="600" fill="var(--fig-good)">&lt;EOS&gt; (生成结束)</text>
          <text x="594" y="83" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">唯一合法 → 立刻停止 ✓</text>

          <rect x="284" y="106" width="322" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.2"/>
          <text x="296" y="125" font-size="11" fill="var(--fig-muted)">"\nHope this helps!"</text>
          <text x="594" y="125" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-bad)">非法 → 置 -∞</text>

          <text x="445" y="164" text-anchor="middle" font-size="11" fill="var(--fig-muted)">0 次重试 · 0 正则清洗 · 直接入库</text>
        </svg>`,
        metrics: [
          { label: "语法合规率", value: "100%", tone: "good" },
          { label: "重试次数", value: "0 次", tone: "good" },
          { label: "附加废话", value: "0 tokens", tone: "good" }
        ],
        note: "闭合 `}` 之后，FSM 进入接受态，只允许 `<EOS>`，把模型常爱追加的 `\"Hope this helps!\"` 和多余 Markdown 代码块围栏彻底掐断，顺带省掉无效 Decode token！"
      }
    ],
    caption: "整个过程只跑了 1 次模型推理；约束解码拦截发生在 LM Head 输出 Logits 之后、Softmax 采样之前。"
  },
  sections: [
    {
      anchor: "Why do structured outputs matter?",
      title: "从“给人看”到“给程序看”：为什么自由文本一进生产管道就崩？",
      badge: "起点问题 · 机器消费接口",
      md: "原文用客服工单分析的例子一针见血地切开了两个世界：\n- **给人类读**：`“Most customers complain about slow loading times...”` 很自然；\n- **给看板 / 数据库 / API 读**：你根本不知道“slow loading”出现了 42 次还是 4 次，情感分是 `0.87` 还是 `\"slightly negative\"`。\n\n一旦 LLM 进入**信息抽取、CRM 数据补全、Function Calling、多步 Agent 编排、自动化评测或合规审核**这 6 类生产链路，它的输出就不再是终点，而是**下游代码的强类型入参**——哪怕 99.5% 正常，剩下 0.5% 的格式畸形在百万日请求里就是每天 5,000 次线上告警。",
      readTip: "扫读左侧 6 个应用场景，对照一下你手里正在做的系统是不是已经踩中了“靠写正则从文本里抠字段”的泥潭。"
    },
    {
      anchor: "How to obtain structured outputs",
      title: "三代方案演进全景：v0 祈祷 → v1 重试 → v2 约束解码",
      badge: "Build-to-Understand · 架构演进对比",
      md: "把原文接下来要讲的三种主流方案（加最原始的 Prompt+手写解析基线）放到同一张机器演进图里，就能看清它们各自改了系统的哪一层，以及为什么吞吐和稳定性天差地别：",
      viz: {
        type: "svg",
        title: "结构化输出三代架构演进：在哪一层拦截格式错误？",
        sub: "越晚发现错误（客户端解析才发现），返工代价越高；把检查前移到每步 Logits 采样前，返工彻底清零。",
        svg: `<svg viewBox="0 0 640 274" role="img" aria-label="对比 v0 纯 Prompt 祈祷、v1 Re-prompting 重试循环与 v2 Constrained Decoding 约束解码的三代架构图">
          <defs>
            <marker id="mi-str-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
            </marker>
            <marker id="mi-str-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
            </marker>
            <marker id="mi-str-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
            </marker>
          </defs>

          <!-- v0 行 -->
          <rect x="18" y="16" width="604" height="68" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <text x="32" y="38" font-size="12" font-weight="600" fill="var(--fig-muted)">v0 基线：纯 Prompt 祈祷 + 脆弱正则</text>
          <rect x="32" y="46" width="110" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="87" y="64" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Prompt 要求 JSON</text>
          <line x1="142" y1="60" x2="176" y2="60" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#mi-str-arr)"/>
          <rect x="178" y="46" width="112" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="234" y="64" text-anchor="middle" font-size="11" fill="var(--fig-ink)">自由生成文本</text>
          <line x1="290" y1="60" x2="324" y2="60" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#mi-str-arr)"/>
          <rect x="326" y="46" width="128" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-bad)"/>
          <text x="390" y="64" text-anchor="middle" font-size="11" fill="var(--fig-bad)">JSON.parse 偶发崩</text>
          <text x="470" y="64" font-size="11" fill="var(--fig-muted)">无保障 · 维护噩梦</text>

          <!-- v1 行 -->
          <rect x="18" y="96" width="604" height="76" rx="9" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.3"/>
          <text x="32" y="118" font-size="12" font-weight="600" fill="var(--fig-warn)">v1 进化：Re-prompting（Instructor 校验重试循环）</text>
          <rect x="32" y="128" width="110" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="87" y="147" text-anchor="middle" font-size="11" fill="var(--fig-ink)">发送 Schema Prompt</text>
          <line x1="142" y1="143" x2="174" y2="143" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#mi-str-arr)"/>
          <rect x="176" y="128" width="114" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="233" y="147" text-anchor="middle" font-size="11" fill="var(--fig-ink)">生成完整输出</text>
          <line x1="290" y1="143" x2="322" y2="143" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#mi-str-arr)"/>
          <rect x="324" y="128" width="116" height="30" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="382" y="147" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Pydantic 事后校验</text>
          <path d="M 382 128 L 382 110 L 538 110 L 538 143 L 444 143" fill="none" stroke="var(--fig-bad)" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#mi-str-arr-b)"/>
          <text x="530" y="160" text-anchor="middle" font-size="11" fill="var(--fig-bad)">报错重试 → 2×~3× 延迟与费用</text>

          <!-- v2 行 -->
          <rect x="18" y="184" width="604" height="76" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="32" y="206" font-size="12" font-weight="600" fill="var(--fig-good)">v2 质变：Constrained Decoding（引擎内逐 Token Logit 掩码）</text>
          <rect x="32" y="216" width="114" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-good)"/>
          <text x="89" y="235" text-anchor="middle" font-size="11" fill="var(--fig-ink)">LLM 算出 Logits</text>
          <line x1="146" y1="231" x2="176" y2="231" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#mi-str-arr-g)"/>
          <rect x="178" y="216" width="144" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="250" y="235" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">FSM/CFG 掩码 (非法置-∞)</text>
          <line x1="322" y1="231" x2="352" y2="231" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#mi-str-arr-g)"/>
          <rect x="354" y="216" width="108" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-good)"/>
          <text x="408" y="235" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Softmax + 采样</text>
          <line x1="462" y1="231" x2="492" y2="231" stroke="var(--fig-good)" stroke-width="1.5" marker-end="url(#mi-str-arr-g)"/>
          <rect x="494" y="216" width="114" height="30" rx="5" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
          <text x="551" y="235" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">100% 合法 · 0 重试</text>
        </svg>`,
        caption: "记分牌一眼分高下：只有把约束推进采样循环内部，才能同时拿到「100% 语法合规」与「单次推理吞吐」。"
      },
      readTip: "接下来三节分别拆解云端原生 API、Re-prompting 和自托管 Constrained Decoding，阅读时随时拿它们对照上面这张演化记分牌。"
    },
    {
      anchor: "Serverless model API providers",
      title: "托管 API 路线：从松散 JSON Mode 进化到严格 Schema 强制",
      badge: "路线 A · 托管省心 vs 厂商锁定",
      md: "云厂商 API（OpenAI / Anthropic / Google）内部其实也大多采用了约束解码，只是把语法编译与掩码藏在了黑盒服务端，让你用 Pydantic `BaseModel` 一行声明即可。\n\n原文特别点出了一个历史演化坑：\n- **早期 `JSON Mode`**：只保证输出是“能被 JSON 解析器读通的文本”，**不保证字段名不缺、不保证类型对得上**（依然可能把 `confidence` 吐成字符串或漏掉 `issues`）；\n- **现代 `Structured Outputs`**：把你的 Pydantic / JSON Schema 直接编译成文法约束，保证键名、嵌套结构与类型严格对齐。\n\n但它仍有三个绕不开的工程权衡：**厂商锁定**、**`max_tokens` 触发截断时依然会产出残缺 JSON**、以及**不同厂商对复杂 JSON Schema 子集（如递归、联合类型、`minLength`）支持度参差不齐**。",
      readTip: "留意左侧 Python 代码中 `client.chat.completions.parse(..., response_format=SupportSummary)` 的简洁性，以及紧跟其后的三条 trade-offs。",
      pitfall: "很多云端 Structured Outputs 在你**第一次**传入一个全新复杂 Schema 时，服务端会花数秒到十几秒离线编译文法缓存（首请求冷启动抖动），上线压测时别忽略冷启动样本。"
    },
    {
      anchor: "Re-prompting",
      title: "v1 演进方案：Re-prompting 重试闭环的适用与失血点",
      badge: "路线 B · 通用灵活 vs 吞吐账单",
      md: "以 [Instructor](https://github.com/567-labs/instructor) 为代表的 Re-prompting 库把校验放到了客户端外环：\n\n1. 发 Prompt 请求模型输出目标格式；\n2. 用 Pydantic / 业务校验器检查响应；\n3. 失败则把**具体报错信息**（如 `confidence must be between 0 and 1`）追加回对话历史，要求模型自我修正；\n4. 循环直到通过或耗尽最大重试次数。\n\n**它真正不可替代的地方在于「跨字段语义校验」**：比如“结束日期必须晚于开始日期”、“提取出的实体必须存在于数据库白名单里”——这类复杂业务规则很难用纯语法状态机表达，Re-prompting 却能轻松校验并让模型纠错。\n\n**代价也很残酷**：每重试 1 次，不仅多花 1 次完整推理费用，而且因为把错误输出和报错信息都拼进了历史，第 2 次、第 3 次的输入越来越长，直接推高整条服务的 P99 延迟。",
      readTip: "把 Re-prompting 理解成「语义级重试兜底」，而不是高并发下替代语法级约束解码的首选方案。",
      pitfall: "如果底层小模型本身指令遵循能力弱、Schema 又嵌套很深，Re-prompting 很容易陷入“修好 A 字段、搞坏 B 字段”的死循环，把 3 次重试额度烧光后照样抛异常。"
    },
    {
      anchor: "Constrained decoding",
      title: "v2 终极形态：引擎内 FSM/CFG 约束解码与掩码开销账",
      badge: "路线 C · 原理深挖与性能真相",
      md: "自托管开源模型（vLLM / SGLang / MAX）时，**Constrained Decoding（约束解码）**是生产金标准。它背后的原理我们在顶部 5 步推演器里已经亲眼见过：把 Schema 编译成状态机，每吐 1 个 token，就按当前状态把词表里不合法的 token 对应的 logit 设为 $-\\infty$：\n\n$$\\tilde{z}_i = \\begin{cases} z_i, & \\text{if token } i \\text{ 在当前语法状态合法} \\\\ -\\infty, & \\text{otherwise} \\end{cases}$$\n\n**工程追问：词表动辄 128,000 个 token，每步 Decode 都逐个检查正则/文法，不会把 GPU 卡死在 CPU 掩码计算上吗？**\n这正是原文底部引用的三篇经典引擎工作（**Outlines**、**Compressed FSM**、**XGrammar**）真正解决的系统难题：\n1. **朴素做法确实会卡爆**：如果每步 Decode 在 CPU 上把 128k 词表逐个跑一遍正则匹配，单步耗时几十毫秒，直接超过 GPU 算完一层 Transformer 的时间！\n2. **预编译状态索引（Outlines）与压缩跳步（SGLang Compressed FSM）**：提前把 Schema 编译为「状态 → 合法 token 集合」映射表；遇到 JSON 固定语法符号（如 `{\"issues\": [{\"topic\": \"`）时直接 **Jump-Forward 一次跳过多步 Decode**，反而比自由生成更快！\n3. **词表上下文拆分与位掩码（XGrammar / llguidance）**：把词表提前拆成「上下文无关 token（占 ~99%，可离线预算出位图）」和极少量「上下文相关 token（运行时才查栈）」，配合异步掩码与 GPU 并行应用，把每步掩码开销压到**数十微秒级**，对端到端 TPOT 几乎零感知！",
      readTip: "留意原文最后提到的一个反直觉结论（Outlines 在 GSM8K 上的实验）：合理的约束不仅保证格式合法，有时还能减少模型胡乱跑偏、提升任务准确率。",
      pitfall: "切忌把约束解码神化成万能药——它只保**语法合法（Syntax）**，不保**语义聪明（Semantics）**！甚至有一个著名反作用：如果你用 Schema 强行逼模型“第一个字段就吐最终分类结论、不给 reasoning 字段空间”，反而会剥夺模型的思维空间导致准确率暴跌！正确姿势是在 Schema 里把 `reasoning` 字段排在 `answer` 字段前面。"
    }
  ],
  checks: [
    {
      q: "早期 JSON Mode 和现代 Structured Outputs / Constrained Decoding 的核心差别是什么？",
      a: "JSON Mode 仅约束输出是语法合法的任意 JSON，但模型仍可能漏字段、自造键名或写错数据类型；Structured Outputs / Constrained Decoding 则将具体的 JSON Schema 编译成 FSM/CFG 状态机，逐 token 掩码非法候选，强制字段名、嵌套层级、枚举值与类型 100% 严格匹配。"
    },
    {
      q: "为什么在结构化抽取复杂推理任务时，Schema 里把 `reasoning` 字段放在 `answer` 字段前面，准确率往往明显高于反过来放？",
      a: "因为 LLM 是从左到右自回归生成的。如果 Schema 强迫第一个字段就是 `answer`，模型必须在还没展开推理步骤前就草率下结论（且受掩码约束无法先写推导），后续的解释只能事后圆谎；把 `reasoning` 排在前面，就能在合法 JSON 结构内保留 CoT 思考空间。"
    },
    {
      q: "如果一个业务规则要求“JSON 中的 `end_date` 必须晚于 `start_date`”，单靠常规 JSON Schema 约束解码够吗？应该怎么组合方案？",
      a: "不够。常规 FSM/CFG 约束解码擅长保证语法、类型和日期格式（如 YYYY-MM-DD），但不擅长跨字段的动态语义比较。最佳实践是**两层叠加**：用 Constrained Decoding 保证每次 100% 吐出合法字段与日期格式（消灭语法重试），外层只针对极少数跨字段语义违规做轻量 Re-prompting。"
    }
  ]
});
