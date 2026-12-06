window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/deterministic-inference.md", {
  title: "T=0 仍飘移破案实录：浮点非结合律与 Batch-Invariant 内核",
  enTitle: "Deterministic inference",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题 + 试错破案",
  modelShort: "OSTEP 破案",
  modelWhy: "这篇文章天然是一桩绝佳的计算机系统悬案：明明关掉了全部采样随机性（temperature=0），同输入发 1000 次却吐出 80 种不同回答！沿着 OSTEP 破案路径——锁定反直觉现象 → 检验浮点物证 → 揪出动态批处理真凶 → 上 Batch-Invariant 解法并盘点性能代价——读完彻底通透。",
  tldr: "**`temperature=0` 只关掉了采样掷骰子，却关不掉 GPU 上的浮点规约顺序变化**。在线服务的连续批处理（Continuous Batching）随并发负载动态改变 Batch Size，促使矩阵乘/注意力内核在 Split-K 与常规切分间来回切换；由于浮点加法不满足结合律 $(a+b)+c \\ne a+(b+c)$，末位微小的舍入差异足以翻转险胜的 Logits。真正解法是启用**批不变内核（Batch-Invariant Kernels）**。",
  crux: "**The Crux（核心悬案）**：Thinking Machines Lab 在 Qwen3-235B-A22B 上把 `temperature=0` 锁死，连发 **1,000 次**完全相同的 `\"Tell me about Richard Feynman\"`，前 102 个 token 纹丝不动，第 103 个 token 却骤然分叉出 **80 种不同回答**！没有随机数发生器参与，随机性究竟从哪冒出来的？",
  related: [
    { href: "ch/05-gpu-model.html", label: "第 5 章 · GPU SM 并行与线程块调度" },
    { href: "ch/06-kernels.html", label: "第 6 章 · 算子 Tiling 与 Split-K 规约" },
    { href: "ch/09-batching.html", label: "第 9 章 · Continuous Batching 动态组批" },
    { href: "ch/01-decode-loop.html", label: "第 1 章 · 自回归解码与贪心采样" }
  ],
  glossary: [
    { en: "Deterministic Inference", zh: "确定性推理", hint: "相同模型、输入、参数与环境下，每次请求返回逐比特（bit-for-bit）完全一致的输出" },
    { en: "Greedy Decoding (T=0)", zh: "贪心解码", hint: "跳过概率采样，每步直接选最大 logit 对应 token（argmax）" },
    { en: "Floating-Point Non-Associativity", zh: "浮点加法非结合律", hint: "有限尾数舍入导致 (a+b)+c ≠ a+(b+c)，累加顺序不同结果就可能差末位比特" },
    { en: "Reduction Order", zh: "规约顺序", hint: "GPU 把海量乘加值拆成部分和再汇总的树状合并顺序" },
    { en: "Split-K", zh: "沿规约维 K 切分", hint: "小 Batch 时为喂饱所有 SM，把单个点积累加拆给多个线程块并行算部分和再二次相加的优化" },
    { en: "Batch Invariance", zh: "批不变性", hint: "算子对任意 Batch Size 采用统一规约顺序，保证单条请求的数值结果不受同批其他请求干扰" }
  ],
  heroViz: {
    type: "stepper",
    title: "OSTEP 破案 4 步推演：为什么 T=0 照样跑出不同答案？",
    sub: "沿着案发现场 → 物证检验 → 揪出真凶 → 结案权衡 4 步点击推进，看穿从硬件舍入到文本分叉的完整因果链。",
    steps: [
      {
        label: "① 案发现场：T=0 惊现分叉",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="破案第一步：temperature=0 时两个几乎打平的候选词 logit 末位差 0.001 即翻转贪心胜者，引发后续自回归分叉">
          <rect x="18" y="16" width="276" height="174" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
          <text x="156" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">上文相同："The best way to learn..."</text>

          <text x="34" y="66" font-size="11" font-weight="600" fill="var(--fig-muted)">Token</text>
          <text x="150" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Run 1 logit</text>
          <text x="236" y="66" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-b)">Run 2 logit</text>
          <line x1="30" y1="74" x2="280" y2="74" stroke="var(--fig-line)"/>

          <rect x="30" y="82" width="250" height="28" rx="5" fill="var(--accent-soft)"/>
          <text x="42" y="100" font-size="12" font-weight="600" fill="var(--fig-ink)">to</text>
          <text x="150" y="100" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">19.8125 ★</text>
          <text x="236" y="100" text-anchor="middle" font-size="12" fill="var(--fig-muted)">19.8125</text>

          <rect x="30" y="116" width="250" height="28" rx="5" fill="var(--gate-soft)"/>
          <text x="42" y="134" font-size="12" font-weight="600" fill="var(--fig-ink)">by</text>
          <text x="150" y="134" text-anchor="middle" font-size="12" fill="var(--fig-muted)">19.8120</text>
          <text x="236" y="134" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-b)">19.8130 ★</text>

          <text x="42" y="168" font-size="11" fill="var(--fig-muted)">through</text>
          <text x="150" y="168" text-anchor="middle" font-size="11" fill="var(--fig-muted)">16.4062</text>
          <text x="236" y="168" text-anchor="middle" font-size="11" fill="var(--fig-muted)">16.4062</text>

          <!-- 右侧：蝴蝶效应分叉 -->
          <rect x="312" y="16" width="310" height="174" rx="10" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.4"/>
          <text x="467" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">末位差 0.001 → 自回归蝴蝶效应</text>

          <rect x="330" y="58" width="274" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="342" y="76" font-size="11" font-weight="600" fill="var(--fig-a)">Run 1 选中 "to"：</text>
          <text x="342" y="93" font-size="11" fill="var(--fig-ink)">"...to practice every day with..."</text>

          <rect x="330" y="114" width="274" height="44" rx="7" fill="var(--gate-soft)" stroke="var(--fig-b)"/>
          <text x="342" y="132" font-size="11" font-weight="600" fill="var(--fig-b)">Run 2 选中 "by"：</text>
          <text x="342" y="149" font-size="11" fill="var(--fig-ink)">"...by speaking with native..."</text>

          <text x="467" y="178" text-anchor="middle" font-size="11" fill="var(--fig-muted)">一旦 1 个词翻转，后续所有条件前缀全变</text>
        </svg>`,
        metrics: [
          { label: "实测请求次数", value: "1,000 次 (T=0)", tone: "accent" },
          { label: "唯一输出种数", value: "80 种!", tone: "bad" },
          { label: "首次分叉位置", value: "第 103 token", tone: "warn" }
        ],
        note: "T=0 只是忠实执行 `argmax`。平时第一名遥遥领先时看不出问题；一旦撞上 `to` vs `by` 或 `\"Queens, New York\"` vs `\"New York City\"` 这种旗鼓相当的节点，小数点后第 4 位差 `0.001` 就足以掀翻冠军！"
      },
      {
        label: "② 物证检验：浮点非结合律",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="破案第二步：用 3 位有效数字演示浮点加法不满足结合律 (100+0.4)+0.4=100 而 100+(0.4+0.4)=101">
          <!-- 左树：(100 + 0.4) + 0.4 -->
          <rect x="18" y="16" width="292" height="174" rx="10" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
          <text x="164" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">顺序合并：(100 + 0.4) + 0.4</text>
          <text x="164" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">假设 3 位有效数字舍入（类比 BF16 有限尾数）</text>

          <rect x="38" y="72" width="128" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="102" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">100 + 0.4 → 100</text>
          <text x="102" y="118" text-anchor="middle" font-size="11" fill="var(--fig-bad)">(小数 0.4 被大数吃掉!)</text>

          <rect x="184" y="72" width="108" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="238" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">再 + 0.4 → 100</text>
          <text x="238" y="118" text-anchor="middle" font-size="11" fill="var(--fig-bad)">(再次被吃掉!)</text>

          <rect x="86" y="140" width="156" height="34" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="164" y="162" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-a)">最终结果 = 100</text>

          <!-- 右树：100 + (0.4 + 0.4) -->
          <rect x="330" y="16" width="292" height="174" rx="10" fill="var(--fig-surface)" stroke="var(--fig-b)" stroke-width="1.4"/>
          <text x="476" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-b)">分段并行：100 + (0.4 + 0.4)</text>
          <text x="476" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">先分别求局部部分和，最后再合并</text>

          <rect x="350" y="72" width="128" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="414" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">0.4 + 0.4 → 0.8</text>
          <text x="414" y="118" text-anchor="middle" font-size="11" fill="var(--fig-good)">(两个小数先聚沙成塔)</text>

          <rect x="496" y="72" width="108" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="550" y="92" text-anchor="middle" font-size="11" fill="var(--fig-ink)">100 + 0.8 → 101</text>
          <text x="550" y="118" text-anchor="middle" font-size="11" fill="var(--fig-good)">(四舍五入进位!)</text>

          <rect x="398" y="140" width="156" height="34" rx="7" fill="var(--gate-soft)" stroke="var(--fig-b)" stroke-width="1.5"/>
          <text x="476" y="162" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-b)">最终结果 = 101</text>
        </svg>`,
        metrics: [
          { label: "数学公理", value: "(a+b)+c ≠ a+(b+c)", tone: "bad" },
          { label: "根源", value: "有限尾数舍入", tone: "warn" },
          { label: "传播放大", value: "32~80 层叠加", tone: "accent" }
        ],
        note: "浮点运算本身**不是随机的**——同样的加法顺序跑一万遍都一模一样！但它极度挑剔**加法括号怎么打**。一个 70B 模型前向要经历几十层 MatMul、Attention 和 RMSNorm，只要括号顺序变了，末位舍入误差就会层层滚雪球。"
      },
      {
        label: "③ 揪出真凶：动态批改切分",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="破案第三步：线上连续批处理随负载改变 Batch Size，小批触发 Split-K 跨 SM 规约，大批切换无 Split-K 规约">
          <rect x="18" y="16" width="292" height="174" rx="10" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.4"/>
          <text x="164" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">低峰期：Batch Size = 2（启用 Split-K）</text>
          <text x="164" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">SM 空闲多 → 把点积拆成 4 段分给 4 个 SM 并行算</text>

          <rect x="34" y="72" width="58" height="30" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="63" y="91" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SM1 段1</text>
          <rect x="102" y="72" width="58" height="30" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="131" y="91" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SM2 段2</text>
          <rect x="170" y="72" width="58" height="30" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="199" y="91" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SM3 段3</text>
          <rect x="238" y="72" width="58" height="30" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="267" y="91" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SM4 段4</text>

          <rect x="74" y="122" width="180" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-warn)"/>
          <text x="164" y="141" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">二次汇总：(s1+s2)+(s3+s4)</text>
          <text x="164" y="174" text-anchor="middle" font-size="11" fill="var(--fig-muted)">产出 logit("by") = 19.8120</text>

          <rect x="330" y="16" width="292" height="174" rx="10" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
          <text x="476" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">高峰期：Batch Size = 64（关闭 Split-K）</text>
          <text x="476" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">SM 已吃饱 → 单 SM 顺序跑完整条 K 维累加</text>

          <rect x="352" y="72" width="248" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="476" y="91" text-anchor="middle" font-size="11" fill="var(--fig-ink)">单个 SM：(((k1+k2)+k3)+...+k_N)</text>

          <rect x="386" y="122" width="180" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
          <text x="476" y="141" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">单次线性规约（无跨 SM 二次加）</text>
          <text x="476" y="174" text-anchor="middle" font-size="11" fill="var(--fig-muted)">产出 logit("by") = 19.8130 → 翻转!</text>
        </svg>`,
        metrics: [
          { label: "同批复跑结果", value: "其实 100% 稳定", tone: "good" },
          { label: "真正变数", value: "隔壁用户的流量", tone: "bad" },
          { label: "内核行为", value: "按 Batch 切策略", tone: "warn" }
        ],
        note: "真相大白！GPU 根本没有在掷骰子——**是线上 Continuous Batching 里“恰好和你拼在同一批的陌生人数量”在变**！批大小一变，GEMM / Attention 内核就换了另一套 Tiling / Split-K 规约树，彻底改写了浮点舍入末位。"
      },
      {
        label: "④ 结案：批不变内核与权衡",
        svg: `<svg viewBox="0 0 640 206" role="img" aria-label="破案第四步：Batch-Invariant Kernel 对所有 Batch Size 锁定同一规约策略，换取逐比特确定性与一定吞吐权衡">
          <rect x="18" y="16" width="604" height="174" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="320" y="42" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Batch-Invariant Kernel：无论 Batch=1 还是 Batch=64，锁死同一套规约顺序</text>

          <rect x="36" y="58" width="166" height="58" rx="7" fill="var(--surface)" stroke="var(--fig-good)"/>
          <text x="119" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Batch = 1 / 2 / 64</text>
          <text x="119" y="100" text-anchor="middle" font-size="11" fill="var(--fig-good)">统一固定切分与累加树</text>

          <rect x="226" y="58" width="190" height="58" rx="7" fill="var(--surface)" stroke="var(--fig-a)"/>
          <text x="321" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">vLLM / SGLang 现成开关</text>
          <text x="321" y="97" text-anchor="middle" font-size="11" fill="var(--fig-ink)">VLLM_BATCH_INVARIANT=1</text>
          <text x="321" y="111" text-anchor="middle" font-size="11" fill="var(--fig-ink)">--enable-deterministic-inference</text>

          <rect x="440" y="58" width="164" height="58" rx="7" fill="var(--surface)" stroke="var(--fig-warn)"/>
          <text x="522" y="80" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">工程代价（权衡）</text>
          <text x="522" y="100" text-anchor="middle" font-size="11" fill="var(--fig-muted)">放弃按批形动态调优</text>

          <text x="320" y="148" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">收益：同硬件/同部署下跨负载 100% 逐比特复现，RL 轨迹与回归测试彻底可信</text>
          <text x="320" y="170" text-anchor="middle" font-size="11" fill="var(--fig-muted)">边界：换 GPU 型号 / 改 TP 度 / 升级 CUDA 仍会变；且确定性 ≠ 更准确</text>
        </svg>`,
        metrics: [
          { label: "同部署复现率", value: "100% 逐比特", tone: "good" },
          { label: "跨负载稳定性", value: "完全批不变", tone: "good" },
          { label: "吞吐/延迟代价", value: "牺牲部分动态优化", tone: "warn" }
        ],
        note: "解法直击七寸：不再根据 Batch Size 临场换规约树，而是用 **Batch-Invariant Kernel** 把 MatMul、Attention、RMSNorm 的规约顺序锁死。代价是无法在小批/大批间动态切换最激进的硬件切分，因此应按业务需要精准开启。"
      }
    ],
    caption: "这就是推理工程里最经典的底层洞察：表层是“API 吐字不一致”，根因一路穿到 GPU SM 的 Split-K 浮点规约树。"
  },
  sections: [
    {
      anchor: "Why temperature 0 isn't deterministic",
      title: "破案第 1 步：T=0 只关了骰子，却关不掉“差 0.001 翻盘”",
      badge: "现场取证 · argmax 悬崖效应",
      md: "很多人以为 `temperature=0` 意味着确定性，因为贪心解码跳过 Softmax 采样，直接取 `argmax(logits)`。\n\n问题在于：**`argmax` 是一个不连续的阶跃函数**！对照原文表格：\n- 当候选词 `to` 和 `by` 语义同样通顺时，它们的 logits 可能只差万分之五（`19.8125` vs `19.8120`）；\n- 只要某次运行的底层数值计算让 `by` 往上挪了微不足道的 `0.001`（变成 `19.8130`），胜者瞬间易主；\n- 接下来最致命的是**自回归放大器**：第 103 步一偏，第 104 步以后看到的整个前缀都变了，于是如 Thinking Machines Lab 实测那样，1000 次请求直接裂变成 **80 条截然不同的回答**！",
      readTip: "务必仔细看原文中 Thinking Machines Lab 在 Qwen3-235B 上的实测数据（前 102 token 全一致，第 103 token 分出 992 vs 8）——这是向同事解释这一现象最有说服力的真实证据。",
      pitfall: "别被“我测了 10 次都一样，所以我的接口是确定性的”骗了：在单人测试环境下并发批大小一直是 1，根本触发不了动态批切分；一上生产高并发，分叉立刻浮现。"
    },
    {
      anchor: "What causes nondeterminism",
      title: "破案第 2 步：别甩锅给“GPU 有硬件随机性”，真凶是顺序",
      badge: "排除误判 · 追查数值漂移源头",
      md: "工程师排查到这里常会冒出两个错误猜测：\n- 误猜 A：“GPU 多线程并发乱序抢写导致随机”——部分老式 `atomicAdd` 内核确实如此，但现代主流推理 GEMM/FlashAttention 内核在**固定输入形状与批大小下其实是严格确定性的**；\n- 误猜 B：“肯定是驱动或随机种子没设对”——就算彻底关掉采样随机性，只要 logits 末位变了，照样分叉。\n\n原文接下来把真正原因剥成了精准的三层：先是数学底层（浮点非结合律），再是系统核心（批大小改变规约顺序），最后是部署环境外围变量。",
      readTip: "顺着原文接下来的三个 H3 小节往下读，它们构成严密的“数学前提 → 核心诱因 → 完整清单”三段论。"
    },
    {
      anchor: "Floating-point addition isn't associative",
      title: "物证核心：为什么 $(a+b)+c \\ne a+(b+c)$ 在 GPU 上处处发生？",
      badge: "数学本质 · 有限尾数舍入",
      md: "实数加法满足结合律，但 IEEE-754 浮点数（特别是 LLM 推理主力 **BF16 仅 7 位尾数**、**FP16 仅 10 位尾数**、**FP8 仅 2~3 位尾数**）每次加法后都必须把结果截断舍入回有限精度：\n\n$$(a + b) + c \\neq a + (b + c)$$\n\n一个经典机制就是**大数吃小数**：如果一个大数先加一堆小数，每次小数都会在舍入中被吞掉；而如果先让小数彼此相加积攒到足够量级，再去和大数相加，就能成功进位！\n\n在一次 70B 模型前向中，单次矩阵乘的点积维度 $K$ 动辄 8,192～28,672，还要跨 80 层串联 RMSNorm、RoPE、Attention Softmax 与残差连接——**只要某几层的累加括号打法变了，末位舍入偏差就足以跨过险胜门槛**。",
      readTip: "注意原文引用的论文 *Understanding and Mitigating Numerical Sources of Nondeterminism in LLM Inference*（2025），它量化了精度格式（BF16 vs FP32）对分叉概率的影响。"
    },
    {
      anchor: "Batch size changes the reduction order",
      title: "揪出主谋：Continuous Batching 如何悄悄改写你的规约树？",
      badge: "核心机制 · Split-K 与批不变性",
      md: "这是全篇技术含金量最高的一节！理解它只需要抓住一个词：**Reduction（规约）**——矩阵乘里算一个输出元素，就是把长度 $K$ 的乘积序列全部加起来。\n\nGPU 上有上百个 SM（例如 H100 有 132 个 SM）。为了让硬件永远满载，高性能算子库（cuBLAS / CUTLASS / Triton）会**根据当前的输入形状（尤其是 Batch Size $B$）动态挑选执行策略**：\n\n- **低峰期（小 Batch，例如 $B=2$）**：输出矩阵元素很少，按常规分工很多 SM 会闲着干瞪眼；于是内核自动开启 **Split-K**，把单个点积的 $K$ 维切成多段，派给多个 SM 并行求部分和，最后再合并。\n- **高峰期（大 Batch，例如 $B=64$）**：光输出元素就已经把 132 个 SM 塞得满满当当，再开 Split-K 反而增加二次汇总开销；于是内核关掉 Split-K，让单个 SM 顺序累加完整条 $K$ 维。\n\n结果就是下面这张图揭示的荒诞局面：**你发的请求一字未改，仅仅因为隔壁并发进来了 62 个陌生用户，GPU 就换了另一棵加法规约树，把你算出了不同的末位比特！**",
      viz: {
        type: "svg",
        title: "同一条请求在不同 Batch Size 下的 GPU 规约树差异",
        sub: "左边小批走 Split-K 二叉/多路合并，右边大批走单 SM 线性累加；括号不同，浮点末位随之漂移。",
        svg: `<svg viewBox="0 0 640 248" role="img" aria-label="对比同一请求在 B=2 走 Split-K 树形规约与在 B=64 走单 SM 顺序规约导致浮点末位不同的原理图">
          <defs>
            <marker id="mi-det-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
            </marker>
          </defs>

          <!-- 左栏：Split-K 树形规约 -->
          <rect x="18" y="16" width="292" height="216" rx="10" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.4"/>
          <text x="164" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">请求处于 B=2（Split-K = 4）</text>

          <rect x="34" y="56" width="56" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-warn)"/>
          <text x="62" y="74" text-anchor="middle" font-size="11" fill="var(--fig-ink)">k[0..1k]</text>
          <rect x="102" y="56" width="56" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-warn)"/>
          <text x="130" y="74" text-anchor="middle" font-size="11" fill="var(--fig-ink)">k[1k..2k]</text>
          <rect x="170" y="56" width="56" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-warn)"/>
          <text x="198" y="74" text-anchor="middle" font-size="11" fill="var(--fig-ink)">k[2k..3k]</text>
          <rect x="238" y="56" width="56" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-warn)"/>
          <text x="266" y="74" text-anchor="middle" font-size="11" fill="var(--fig-ink)">k[3k..4k]</text>

          <line x1="62" y1="84" x2="96" y2="112" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#mi-det-arr)"/>
          <line x1="130" y1="84" x2="104" y2="112" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#mi-det-arr)"/>
          <line x1="198" y1="84" x2="226" y2="112" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#mi-det-arr)"/>
          <line x1="266" y1="84" x2="234" y2="112" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#mi-det-arr)"/>

          <rect x="52" y="114" width="96" height="28" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="100" y="132" text-anchor="middle" font-size="11" fill="var(--fig-ink)">部分和 P1 + P2</text>
          <rect x="180" y="114" width="96" height="28" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="228" y="132" text-anchor="middle" font-size="11" fill="var(--fig-ink)">部分和 P3 + P4</text>

          <line x1="100" y1="142" x2="156" y2="168" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#mi-det-arr)"/>
          <line x1="228" y1="142" x2="172" y2="168" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#mi-det-arr)"/>

          <rect x="74" y="170" width="180" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-warn)" stroke-width="1.5"/>
          <text x="164" y="189" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">输出 = 19.8120（舍入路径 A）</text>
          <text x="164" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">并行树状规约 · 吃满空闲 SM</text>

          <!-- 右栏：非 Split-K 顺序规约 -->
          <rect x="330" y="16" width="292" height="216" rx="10" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.4"/>
          <text x="476" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">请求处于 B=64（无 Split-K）</text>

          <rect x="348" y="56" width="256" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="476" y="76" text-anchor="middle" font-size="11" fill="var(--fig-ink)">单个 SM 连续滑过 k[0..4k] 累加</text>

          <line x1="476" y1="88" x2="476" y2="112" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#mi-det-arr)"/>

          <rect x="356" y="114" width="240" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-a)"/>
          <text x="476" y="134" text-anchor="middle" font-size="11" fill="var(--fig-ink)">(((P1 + P2) + P3) + P4) 顺序累进</text>

          <line x1="476" y1="146" x2="476" y2="168" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#mi-det-arr)"/>

          <rect x="386" y="170" width="180" height="30" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="476" y="189" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">输出 = 19.8130（舍入路径 B）</text>
          <text x="476" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">单块线性规约 · 减少跨 SM 同步</text>
        </svg>`,
        caption: "不光是 GEMM，FlashAttention（FlashDecoding Split-KV）和 RMSNorm 同样存在随 Batch / 序列长度变化而切换规约切分的现象。"
      },
      readTip: "精读本节对 **batch-invariant**（批不变）的精确定义：单条请求的数值结果不依赖于同批大小及同批中的其他请求。",
      pitfall: "很多工程师只知道 GEMM 有 Split-K，却忘了 **Attention 解码（Split-KV / FlashDecoding）** 和 **RMSNorm** 也会因批形或序列分块不同而改变规约顺序——所以真正实现 Batch Invariance 必须同步改造这三大算子。"
    },
    {
      anchor: "Other sources of execution variability",
      title: "同案帮凶清单：除了 Batch Size，还有哪 4 个因素会让输出漂移？",
      badge: "排查清单 · 完整变量表",
      md: "即便在同一套部署上锁死了 Batch Invariance，只要下面 4 个变量之一动了，规约顺序或数值表示照样会变：\n\n1. **张量并行度（TP）变化**：TP=2 变 TP=4 时，All-Reduce 跨卡规约的切分边界完全重排；\n2. **软硬件栈升级**：换 GPU 架构（A100 → H100）、升 CUDA / 驱动 / 推理框架版本，底层默认选中的算子模板会换；\n3. **量化格式或 Attention 后端切换**：BF16 ↔ FP8 或 FlashAttention-2 ↔ FlashAttention-3，舍入精度与分块尺寸全不同；\n4. **Prefix Caching 与 Chunked Prefill 切块差异**：这个极隐蔽！如果一段前缀的 KV 是昨晚在 `chunk=512, B=16` 下算完缓存的，而今天重算时走的是 `chunk=2048, B=1`，缓存命中的 KV 末位比特就会与现算的略微不同！",
      readTip: "第 4 点（Prefix Caching / Chunked Prefill 带来的隐性数值差异）极容易在线上调试中被忽略——务必打星标记。"
    },
    {
      anchor: "When do you need deterministic inference",
      title: "冷静评估：哪些场景真需要确定性，哪些根本没必要花这笔吞吐代价？",
      badge: "价值分诊 · 别盲目全局开启",
      md: "确定性推理不是免费的，因此先分清**什么时候真需要**、**什么时候别折腾**：\n\n- **强烈需要**：\n  1. **排障与回归测试**：复现线上偶发离谱回答、验证升级框架/量化前后到底有没有引入质量退化；\n  2. **RL（强化学习）训练与评测**：在 GRPO/PPO 等 RL 流水线里，Rollout 引擎（如 vLLM/SGLang）与训练引擎的数值分歧会放大 Off-policy 偏差、让 reward 波动难以归因；固定确定性内核（配合受控随机种子）是调试 RL 训练稳定性的利器；\n  3. **强一致性路由/抽取**：同一份工单或文档重复提交必须落入相同下游分支，避免跨副本结果打架；\n  4. **金融/医疗等合规审计**：需事后复盘并重现模型当年为何给出该决策（注意：还必须同步归档权重哈希、输入、参数与镜像版本）。\n- **通常不需要**：普通 C 端闲聊、创意写作、内容总结——用户根本不在乎两次问同一句话措辞差了两个形容词，省下来的 GPU 吞吐直接变成真金白银。",
      readTip: "注意原文关于 RL 训练的精准区分：RL 探索期仍然需要随机采样（`T > 0`），开启确定性推理是为了**控制随机性、消除基础设施层噪声**，而不是把 RL 变成贪心。"
    },
    {
      anchor: "How to enable deterministic inference",
      title: "落地开关：vLLM 与 SGLang 如何一键启用 Batch-Invariant 模式",
      badge: "操作落地 · 引擎配置",
      md: "主流闭源 Serverless API 即使接收 `seed` 参数，也只能当作 **best-effort（尽力而为）**——云端多租户共享池随时会变动批大小、底层硬件和内核版本。\n\n需要严格跨负载确定性时，必须在自托管受控环境里开启基于 Thinking Machines Lab 研究实现的批不变模式：\n- **vLLM**（当前为 beta 特性）：启动前设环境变量 `VLLM_BATCH_INVARIANT=1`，强制 Attention 与核心算子走批不变内核；\n- **SGLang**：启动加标志 `--enable-deterministic-inference`（配 `--attention-backend fa3` 等支持后端），并原生兼容 Chunked Prefill、CUDA Graphs、Radix Cache 与非贪心采样。\n\n**上线前必做压测**：批不变内核通过放弃按 Batch Size 动态切换 Split-K / Tiling 换取稳定，因此在小批延迟或满载吞吐上通常伴随一定性能折损——务必在你的目标并发水位上测清真实 TPOT 与吞吐代价，只给需要的服务/队列开启。",
      readTip: "左侧原文用 Tabs 并列给出了 vLLM 与 SGLang 的精确启动命令，可以直接拿去你的实验机做对比压测。"
    },
    {
      anchor: "FAQs",
      title: "最后三道防误解防火墙：批不变 ≠ 跨卡一致 ≠ 更准确",
      badge: "失效边界 · FAQ 铁律",
      md: "原文末尾的 3 个 FAQ 恰好堵住了工程评审里最容易说错的三句话：\n\n1. **Batch Invariance 只是 Deterministic Inference 的必要条件，不是全部**：批不变解决的是「同一套部署下，流量忽高忽低时结果不飘」；但它管不了你半夜偷偷升级了 CUDA 或换了量化格式。\n2. **别指望 A100 和 H100 跑出逐比特一致**：不同代 GPU 的 Tensor Core 指令、累加位宽和内核实现不同，跨异构集群依然会有末位差异。\n3. **确定性 ≠ 更准确**：它只是保证“**稳定地复现同一个结果**”——如果模型原本就会答错，开启确定性推理只会保证它**每次都一字不差地答错**。",
      readTip: "文末的 Additional resources 里还收录了 2026 年的新前沿（如 LLM-42 验证推测确定性、CoRun 填充批不变），学有余力强烈推荐顺藤摸瓜。"
    }
  ],
  checks: [
    {
      q: "如果一台 GPU 推理服务器当前只有你一个用户，连续发 10 次相同的请求（T=0）结果全一致；为什么这就不能证明系统具备确定性？",
      a: "因为单用户独占时每次 Batch Size 都是 1，内核每次走的规约路径恰好相同。一旦上线接入真实流量，Continuous Batching 会把你的请求和不同数量的并发请求动态混批，导致批大小在 1、8、64 间跳动，触发 Split-K 等规约策略切换，浮点末位漂移就会立刻暴露。"
    },
    {
      q: "请用一句话串联起「浮点非结合律」「Split-K」「Continuous Batching」和「自回归解码」四个概念，解释 T=0 输出分叉的完整链路。",
      a: "Continuous Batching 随并发负载改变 Batch Size，促使 GPU 算子在 Split-K 与非 Split-K 规约策略间切换，从而改变了浮点加法顺序；由于浮点加法不满足结合律，末位舍入差异使原本接近打平的两个候选词 logits 翻转 `argmax` 胜者，再经自回归解码把这 1 个词的差异放大成整段分叉。"
    },
    {
      q: "为什么在开启了 Prefix Caching 的确定性推理服务里，仍然可能因为缓存命中与否出现微小数值差异？",
      a: "如果底层的 Prefill / Attention 内核不是严格批不变或块不变（chunk-invariant）的，先前缓存下来的前缀 KV 可能是在某个特定 Batch 大小或 Chunked Prefill 切块尺寸下算出的，而新请求在另一批形下现算的 KV 规约顺序不同，二者末位比特存在差异。"
    }
  ]
});
