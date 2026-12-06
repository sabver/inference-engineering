window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/multi-model-inference-pipelines.md", {
  title: "多模型推理流水线：从串行延迟爆炸到路由分流与并行编排",
  enTitle: "Multi-model inference pipelines",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 13,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "3Blue1Brown · 尾延迟叠加与成本分流直觉",
  modelWhy: "多模型流水线极易陷入「看似每步很快很省，拼起来反而又慢又贵」的悖论。用 Build-to-Understand 把一条真实复合 AI 请求路径（意图路由 → RAG/重排 → 护栏 → 主 LLM → 校验）从朴素串行一步步改造成并行分支+条件路由，再用交互滑块亲自看清 P50/P95 与千次请求成本的剪刀差，就能一眼抓住全篇精髓。",
  tldr: String.raw`多模型推理流水线（Compound AI 系统的在线服务层）不是把一个模型切卡的 Pipeline Parallelism，而是把**多个专长模型编排成推理图（Inference Graph）**；它靠**能力专精、异构配卡、独立扩缩与路由分流**拿收益（RouteLLM 可降本 $>2\times$），但必须严防**串行跳数叠加尾延迟**与**过度拆分运维税**。`,
  crux: String.raw`把单一 70B 大模型拆成「意图路由 → Embedding/RAG → 安全护栏 → 主 LLM → 校验」5 个阶段后，为什么有些团队上线第一天 P95 延迟翻倍、总账单还比单模型更贵？动手调下面滑块，亲自拆解**串行关键路径**、**并行掩盖**与**大小模型分流比例**的真实账本。`,
  related: [
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · 延迟指标与 P95/P99" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务编排" },
    { href: "ch/14-modalities.html", label: "第 14 章 · 多模态流水线" },
    { href: "ch/12-parallelism.html", label: "第 12 章 · 区分 Pipeline Parallelism" }
  ],
  glossary: [
    { en: "Inference graph", zh: "推理计算图", hint: "比直线更真实的表达：包含串行、并行分支、条件路由与可选节点的有向无环图 (DAG)" },
    { en: "Parallel fan-out / fan-in", zh: "并行扇出 / 扇入", hint: "一次请求同时发往多个模型并行跑，再汇总打分或投票；省延迟但翻倍消耗总算力" },
    { en: "Conditional routing", zh: "条件路由分流", hint: "前置轻分类器/路由器按难度或安全等级决定下游走小模型、大模型或直接拦截" },
    { en: "Compound AI system", zh: "复合 AI 系统", hint: "BAIR 提出的概念：由多模型、检索器与外部工具协同完成任务；多模型流水线即其服务层" },
    { en: "Reranker", zh: "重排模型", hint: "接在向量检索后对候选文档精细打分的小模型，显著提质但会增加一跳串行延迟" },
    { en: "Agentic workflow", zh: "智能体工作流", hint: "比固定流水线更动态的超集：由模型在运行时决定调几次工具、走哪条路径，延迟方差更大" }
  ],
  heroViz: {
    type: "sliders",
    title: "多模型流水线延迟与成本分解器：串行 vs 并行 + 路由分流",
    sub: "拖动「小模型分流比例」并切换「护栏与 RAG 是否并行」「是否开启末端校验」，实时对比端到端 P50/P95 与千次请求成本（基线：单一大模型直出 780 ms / $4.20）。",
    controls: [
      { id: "smallPct", label: "简单请求走小模型比例", min: 0, max: 90, step: 5, value: 60, unit: "%" },
      {
        id: "parallel",
        label: "护栏与 RAG 执行模式",
        value: 1,
        options: [
          { value: 0, label: "串行级联（护栏 → RAG+重排 → LLM）" },
          { value: 1, label: "并行分支（护栏 ∥ RAG+重排 → LLM）" }
        ]
      },
      {
        id: "verifyOn",
        label: "末端校验 / 事实核查",
        value: 0,
        options: [
          { value: 0, label: "关闭（仅异步抽检）" },
          { value: 1, label: "全量开启（串行 +140 ms）" }
        ]
      },
      {
        id: "tailMul",
        label: "单跳尾延迟抖动 (P95/P50)",
        min: 1.4,
        max: 2.8,
        step: 0.2,
        value: 2.0,
        format: function (x) { return Number(x).toFixed(1) + "×"; }
      }
    ],
    compute: function (v) {
      var pSmall = v.smallPct / 100;
      var pLarge = 1 - pSmall;
      var isPar = Number(v.parallel) === 1;
      var hasVer = Number(v.verifyOn) === 1;
      var tail = Number(v.tailMul) || 2.0;

      var rtr = 18;
      var grd = 45;
      var rag = 120;
      var llmS = 260;
      var llmL = 780;
      var ver = hasVer ? 140 : 0;

      var preP50 = isPar ? (rtr + Math.max(grd, rag)) : (rtr + grd + rag);
      var llmAvg = pSmall * llmS + pLarge * llmL;
      var e2eP50 = Math.round(preP50 + llmAvg + ver);

      var hops = (isPar ? 2 : 3) + 1 + (hasVer ? 1 : 0);
      var llmTailBase = pLarge >= 0.08 ? llmL : (pLarge > 0 ? llmS + (llmL - llmS) * (pLarge / 0.08) : llmS);
      var preP95 = isPar
        ? (rtr * (1 + (tail - 1) * 0.55) + Math.max(grd, rag) * (1 + (tail - 1) * 0.85))
        : ((rtr + grd + rag) * (1 + (tail - 1) * 0.92));
      var hopPenalty = 1 + 0.055 * (hops - 2);
      var e2eP95 = Math.round((preP95 + llmTailBase * tail + ver * tail) * hopPenalty);

      var fixedCost = 0.03 + 0.05 + 0.18;
      var cost1k = fixedCost + pSmall * 0.40 + pLarge * 4.20 + (hasVer ? 0.35 : 0);
      var baseCost = 4.20;
      var savePct = Math.round((1 - cost1k / baseCost) * 100);

      var scaleMax = 1150;
      var x0 = 24;
      var plotW = 592;
      function sx(ms) { return Math.max(6, Math.min(plotW, (ms / scaleMax) * plotW)); }

      var wRtr = sx(rtr);
      var wGrd = sx(grd);
      var wRag = sx(rag);
      var wLlm = sx(llmAvg);
      var wVer = hasVer ? sx(ver) : 0;

      var xPreEnd = isPar ? (x0 + wRtr + Math.max(wGrd, wRag)) : (x0 + wRtr + wGrd + wRag);
      var xLlmEnd = Math.min(616, xPreEnd + wLlm);
      var xVerEnd = Math.min(616, xLlmEnd + wVer);

      var svgParts = [
        '<svg viewBox="0 0 640 134" role="img" aria-label="多模型流水线实时关键路径甘特图">',
        '<text x="24" y="20" font-size="11" font-weight="600" fill="var(--fig-muted)">实时 P50 关键路径拆解（单位 ms，横轴满格 = 1150 ms）</text>',
        '<line x1="24" y1="114" x2="616" y2="114" stroke="var(--fig-line)" stroke-width="1"/>',
        '<rect x="' + x0 + '" y="58" width="' + wRtr.toFixed(1) + '" height="28" rx="4" fill="var(--fig-c)"/>'
      ];
      if (isPar) {
        var xPar = x0 + wRtr + 3;
        svgParts.push(
          '<rect x="' + xPar.toFixed(1) + '" y="30" width="' + wGrd.toFixed(1) + '" height="20" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>',
          '<text x="' + (xPar + wGrd + 8).toFixed(1) + '" y="44" font-size="11" font-weight="600" fill="var(--fig-warn)">安全护栏 45 ms（与 RAG 并行执行，耗时已隐藏）</text>',
          '<rect x="' + xPar.toFixed(1) + '" y="58" width="' + wRag.toFixed(1) + '" height="28" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>',
          '<text x="' + (xPar + wRag / 2).toFixed(1) + '" y="76" text-anchor="middle" font-size="11" fill="var(--fig-a)">RAG</text>'
        );
        xPreEnd = xPar + Math.max(wGrd, wRag) + 4;
      } else {
        var xG = x0 + wRtr + 3;
        var xR = xG + wGrd + 3;
        svgParts.push(
          '<text x="' + xG.toFixed(1) + '" y="44" font-size="11" font-weight="600" fill="var(--fig-warn)">↓ 串行护栏 +45 ms（阻塞 RAG 启动）</text>',
          '<rect x="' + xG.toFixed(1) + '" y="58" width="' + wGrd.toFixed(1) + '" height="28" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>',
          '<rect x="' + xR.toFixed(1) + '" y="58" width="' + wRag.toFixed(1) + '" height="28" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)"/>',
          '<text x="' + (xR + wRag / 2).toFixed(1) + '" y="76" text-anchor="middle" font-size="11" fill="var(--fig-a)">RAG</text>'
        );
        xPreEnd = xR + wRag + 4;
      }
      var llmAvail = Math.max(40, Math.min(wLlm, 616 - xPreEnd - (hasVer ? wVer + 4 : 0)));
      var llmFill = pSmall >= 0.5 ? "var(--done-soft)" : "var(--accent-soft)";
      var llmStroke = pSmall >= 0.5 ? "var(--fig-good)" : "var(--fig-a)";
      svgParts.push(
        '<rect x="' + xPreEnd.toFixed(1) + '" y="58" width="' + llmAvail.toFixed(1) + '" height="28" rx="4" fill="' + llmFill + '" stroke="' + llmStroke + '" stroke-width="1.5"/>',
        '<text x="' + (xPreEnd + llmAvail / 2).toFixed(1) + '" y="76" text-anchor="middle" font-size="11" font-weight="600" fill="' + llmStroke + '">主 LLM 均值 ' + Math.round(llmAvg) + ' ms</text>'
      );
      if (hasVer) {
        var xV = xPreEnd + llmAvail + 4;
        var verAvail = Math.max(36, Math.min(wVer, 616 - xV));
        svgParts.push(
          '<rect x="' + xV.toFixed(1) + '" y="58" width="' + verAvail.toFixed(1) + '" height="28" rx="4" fill="var(--fig-surface)" stroke="var(--fig-bad)"/>',
          '<text x="' + (xV + verAvail / 2).toFixed(1) + '" y="76" text-anchor="middle" font-size="11" fill="var(--fig-bad)">校验</text>'
        );
      }
      svgParts.push(
        '<text x="24" y="106" font-size="11" fill="var(--fig-muted)">紫=路由 18ms · 蓝=RAG+重排 120ms</text>',
        '<text x="616" y="106" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-ink)">端到端 P50 = ' + e2eP50 + ' ms · P95 ≈ ' + e2eP95 + ' ms</text>',
        '</svg>'
      );

      var costTone = savePct >= 35 ? "good" : (savePct > 0 ? "accent" : "bad");
      var p95Tone = e2eP95 <= 1700 ? "good" : (e2eP95 <= 2200 ? "warn" : "bad");
      var verdict;
      if (savePct <= 0) {
        verdict = "警示：当前全量走大模型且叠加多跳前置/校验，平均成本反而比单一大模型**更贵 " + Math.abs(savePct) + "%**，端到端 P95 飙至 **" + e2eP95 + " ms**——这正是原文警告的「设计不当的流水线比单模型更烧钱且更慢」。";
      } else if (!isPar && hasVer) {
        verdict = "成本虽靠分流压低了 **" + savePct + "%**，但串行护栏 + 串行校验把关键路径拉到了 **" + hops + " 跳**，尾延迟叠加使 P95 达到 **" + e2eP95 + " ms**。把护栏改为与 RAG 并行、校验改为高风险条件触发，能立刻削掉一大截尾延迟。";
      } else {
        verdict = "健康形态：**" + v.smallPct + "%** 简单请求由小模型接住，平均千次请求成本从 $4.20 降到 **$" + cost1k.toFixed(2) + "**（节省 **" + savePct + "%**），同时并行编排隐藏了安全护栏 45 ms 耗时。";
      }

      return {
        svg: svgParts.join(""),
        metrics: [
          { label: "端到端均值 P50", value: e2eP50 + " ms", tone: e2eP50 <= 650 ? "good" : "warn" },
          { label: "端到端尾延迟 P95", value: e2eP95 + " ms", tone: p95Tone },
          { label: "千次请求均价", value: "$" + cost1k.toFixed(2), tone: costTone },
          { label: "对比单一大模型", value: (savePct >= 0 ? "省 " + savePct + "%" : "反贵 " + Math.abs(savePct) + "%"), tone: costTone }
        ],
        bars: [
          { label: "前置(路由/护栏/RAG)", pct: Math.min(100, (preP50 / e2eP50) * 100), text: preP50 + " ms", tone: isPar ? "accent" : "warn" },
          { label: "主生成模型(加权)", pct: Math.min(100, (llmAvg / e2eP50) * 100), text: Math.round(llmAvg) + " ms", tone: pSmall >= 0.5 ? "good" : "accent" },
          { label: "末端校验耗时", pct: Math.min(100, (ver / e2eP50) * 100), text: ver + " ms", tone: hasVer ? "bad" : "good" },
          { label: "成本占单模型比例", pct: Math.min(100, (cost1k / baseCost) * 100), text: Math.round((cost1k / baseCost) * 100) + "%", tone: costTone }
        ],
        verdict: verdict
      };
    },
    caption: "注意观察：即便 60% 请求走了小模型让 P50 大降，只要仍有 >5% 复杂请求命中大模型，P95 尾延迟依然由大模型分支 + 串行跳数决定！"
  },
  sections: [
    {
      anchor: "What a multi-model pipeline looks like",
      title: "先正名再看图：它不是 Pipeline Parallelism，而是推理 DAG",
      badge: "机器骨架 · 四种经典编排拓扑",
      md: String.raw`读左侧开头第一件事就是避开**最常见的名词撞车**：
- **Pipeline Parallelism（流水线并行）**：把**同一个大模型**的不同层切到多张 GPU 上接力计算；
- **Multi-model inference pipeline（多模型推理流水线）**：在**单次请求路径**里编排**多个不同模型**协同工作（检索、OCR、分类、生成、后处理）。

真实生产系统很少是笔直一条线，而是**推理图（Inference Graph）**，由 4 种基本原语拼装而成：
1. **串行级联（Sequential）**：$A \to B \to C$。结构最简单，但延迟线性相加——哪怕每步只花 $50\text{ ms}$，4 跳下来还没轮到主 LLM 吐第一个字就先吃掉 $200\text{ ms}$。
2. **并行扇出/扇入（Parallel fan-out / fan-in）**：请求同时发给多个模型再汇总/投票（如集成预测、多候选优选、同步跑目标检测+分割）。延迟逼近 $\max_i t_i$，但**总算力账单是各分支之和**。
3. **条件路由（Conditional routing）**：前置小模型看一眼请求，简单问题走小模型、难题走大模型、不安全输入直接拦截。原文引用 **RouteLLM** 研究：学习型路由器在强弱 LLM 间分流，可在**不掉质量的前提下削减超过 $2\times$ 成本**；但路由器一旦误判，会把难题错派给弱模型直接毁体验。
4. **多模态流水线（Multimodal）**：图像/语音/文档解析器接下游语言模型。核心痛点往往不在模型本身，而在**阶段之间搬运和归一化大体积中间产物（图像张量、OCR 版面 JSON）**。`,
      viz: {
        type: "svg",
        title: "串行级联 vs 并行分支 + 条件路由分流：多模型 DAG 对比",
        sub: "同样 5 个能力模块，改一下拓扑结构，就能同时藏掉并行分支延迟并把 60% 流量挡在昂贵大模型之外。",
        svg: `<svg viewBox="0 0 640 300" role="img" aria-label="串行级联多模型流水线与并行分支加条件路由分流多模型 DAG 对比图">
          <defs>
            <marker id="mm-arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
            </marker>
            <marker id="mm-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
            </marker>
            <marker id="mm-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
            </marker>
          </defs>
          <rect x="18" y="18" width="604" height="92" rx="10" fill="var(--fig-surface)" stroke="var(--fig-bad)" stroke-width="1.4"/>
          <text x="32" y="38" font-size="12" font-weight="600" fill="var(--fig-bad)">方案 A · 朴素串行级联：延迟逐跳相加 = 1085 ms，全量吃大模型账单</text>
          <rect x="32" y="52" width="76" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="70" y="77" text-anchor="middle" font-size="11" fill="var(--fig-ink)">用户输入</text>
          <line x1="110" y1="73" x2="132" y2="73" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#mm-arr-a)"/>
          <rect x="138" y="52" width="90" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="183" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">安全护栏</text>
          <text x="183" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">45 ms</text>
          <line x1="230" y1="73" x2="252" y2="73" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#mm-arr-a)"/>
          <rect x="258" y="52" width="102" height="42" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="309" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">RAG + 重排</text>
          <text x="309" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">120 ms</text>
          <line x1="362" y1="73" x2="384" y2="73" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#mm-arr-a)"/>
          <rect x="390" y="52" width="108" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-bad)"/>
          <text x="444" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">70B+ 主模型</text>
          <text x="444" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">780 ms (100%)</text>
          <line x1="500" y1="73" x2="522" y2="73" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#mm-arr-a)"/>
          <rect x="528" y="52" width="80" height="42" rx="6" fill="var(--surface)" stroke="var(--fig-line)"/>
          <text x="568" y="70" text-anchor="middle" font-size="11" fill="var(--fig-ink)">串行校验</text>
          <text x="568" y="86" text-anchor="middle" font-size="11" fill="var(--fig-muted)">140 ms</text>
          <rect x="18" y="128" width="604" height="154" rx="10" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="32" y="149" font-size="12" font-weight="600" fill="var(--fig-good)">方案 B · 并行分支 + 条件路由 DAG：隐藏护栏耗时，60% 流量走小模型降本 >50%</text>
          <rect x="32" y="186" width="90" height="48" rx="7" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
          <text x="77" y="207" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">意图路由器</text>
          <text x="77" y="224" text-anchor="middle" font-size="11" fill="var(--fig-muted)">18 ms · CPU/小卡</text>
          <path d="M 124 200 C 148 200, 148 180, 174 180" fill="none" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mm-arr-b)"/>
          <path d="M 124 220 C 148 220, 148 242, 174 242" fill="none" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#mm-arr-b)"/>
          <rect x="180" y="160" width="126" height="42" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
          <text x="243" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">安全护栏 (并行)</text>
          <text x="243" y="194" text-anchor="middle" font-size="11" fill="var(--fig-muted)">45 ms · 违规直接拦截</text>
          <rect x="180" y="220" width="126" height="42" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
          <text x="243" y="238" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">RAG + 重排 (并行)</text>
          <text x="243" y="254" text-anchor="middle" font-size="11" fill="var(--fig-muted)">120 ms · 决定前置上限</text>
          <path d="M 308 180 C 330 180, 330 202, 350 206" fill="none" stroke="var(--fig-a)" stroke-width="1.6"/>
          <path d="M 308 242 C 330 242, 330 218, 350 214" fill="none" stroke="var(--fig-a)" stroke-width="1.6"/>
          <circle cx="362" cy="210" r="14" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.6"/>
          <text x="362" y="214" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-c)">汇</text>
          <path d="M 378 204 C 406 204, 408 180, 444 180" fill="none" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#mm-arr-g)"/>
          <text x="410" y="176" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">60%</text>
          <path d="M 378 216 C 406 216, 408 242, 444 242" fill="none" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#mm-arr-b)"/>
          <text x="410" y="258" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">40%</text>
          <rect x="450" y="160" width="156" height="44" rx="7" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="528" y="179" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">8B 小模型 · 260 ms</text>
          <text x="528" y="196" text-anchor="middle" font-size="11" fill="var(--fig-ink)">低成本快响应（免重度校验）</text>
          <rect x="450" y="220" width="156" height="44" rx="7" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>
          <text x="528" y="239" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">70B+ 大模型 · 780 ms</text>
          <text x="528" y="256" text-anchor="middle" font-size="11" fill="var(--fig-ink)">专攻复杂推理与高风险任务</text>
        </svg>`,
        caption: "并行分支省的是「关键路径时间」，条件路由省的是「平均 GPU 算力账单」——两者组合才能兼得低延迟与低成本。"
      },
      readTip: "左侧原文这一节配有 4 种拓扑的说明，特别关注「Conditional routing」里引用的 RouteLLM 论文结论，以及「Multimodal pipelines」提到的中间数据归一化瓶颈。",
      pitfall: "并行扇出（Fan-out）如果滥用来「同时跑 3 个大模型再选最好的」，延迟确实没翻三倍，但 GPU 账单会立刻翻三倍；高并发线上系统通常只对低开销模型（如护栏 ∥ RAG）做并行。"
    },
    {
      anchor: "Why multi-model pipelines matter",
      title: "为什么要拆模型？五个让单体大模型望尘莫及的红利",
      badge: "演进动因 · 专业分工与异构配卡",
      md: String.raw`一个超强通用大模型虽然「啥都能干一点」，但在生产账本上常常输给精调的多模型流水线。原文归纳了 5 个根本原因：

1. **能力更专精（Better capability fit）**：OCR 专啃模糊 PDF、Embedding 专做语义召回、Reranker 专打相关性分、小分类器做安全审核与路由——把昂贵的通用大模型留给最终综合推理。
2. **硬件精准匹配（Better hardware fit）**：这是最容易被忽略的省钱大头！轻量预处理/校验跑 **CPU**，视觉编码器或重排器跑中端卡，只有最终生成阶段才占昂贵的旗舰 GPU（H100/B200），不再为全流程按最贵一环过度配卡。
3. **按需独立扩缩容（Independent scaling）**：检索器便宜但每条请求必经，大模型昂贵但过滤后只有一部分流量进来；拆成独立部署单元后，各自按自身队列深度和 GPU 利用率伸缩。
4. **更低单请求成本（Lower cost per request）**：小模型前置分流 + 廉价硬件承接窄任务。原文专门补了一记重锤：**前提是设计得当，烂流水线完全可能比单一大模型更贵！**
5. **更快的局部迭代（Better iteration speed）**：检索不准就只换 Embedding/Reranker，生成太贵就只替主 LLM，不用推倒整座单体系统。`,
      readTip: "把「Better hardware fit」和「Independent scaling」连起来读——这正是为什么多模型流水线不仅是个算法问题，更是典型的推理基础设施成本工程问题。",
      pitfall: "如果你把 5 个小模型全塞进同一张 H100 上共用同一个扩容策略，你就亲手废掉了「异构配卡」和「独立扩缩」这两大核心红利。"
    },
    {
      anchor: "When not to use a multi-model pipeline",
      title: "泼一盆冷水：模型编排的五重隐性税与尾延迟乘法效应",
      badge: "失效边界 · 防过度工程化",
      md: String.raw`原文用整整一节敲警钟：**如果一个模型就能满足你的质量、延迟和成本目标，就别拆！** 多模型编排自带五重「组合税」：更多服务要部署、更多阶段间接口契约、更难的端到端观测、更多局部失败模式，以及更棘手的全局调优。

最扎心的一笔账是**串行尾延迟与可用性衰减**：假设每个独立阶段在 SLA 内正常返回的概率都是 $p = 0.99$，当 $N$ 个阶段串行首尾相连时，整条请求链都不出幺蛾子的概率会骤降为：
$$P_{\text{E2E}} = p^N$$
- $N = 1$（单模型）：$99.0\%$ 达标（仅 $1\%$ 超时/异常）；
- $N = 5$（5 跳串行）：$0.99^5 \approx 95.1\%$ 达标——**尾延迟违约率直接放大近 $5\times$！**

因此原文给出了拆分前必答的 **5 道自查题**：每一跳解决的问题单模型真的做不好吗？收益压得过复杂度吗？延迟预算吃得下多跳排队吗？阶段接口在模型升级时稳得住吗？独立扩缩真的省钱还是只增运维？`,
      readTip: "左侧这 5 个 bullet 问题堪称技术方案评审（Design Doc Review）的灵魂拷问——团队有人提议「加一个重排模型和校验模型」时，直接把这 5 题贴到评审文档里。",
      pitfall: "「接口契约漂移（Contract Drift）」是线上隐形杀手：上游 OCR 或分类器偷偷升了个版本改了输出格式，下游主模型不会报错退出，而是悄悄开始胡说八道。"
    },
    {
      anchor: "Example architectures",
      title: "三条生产级样本拆解：RAG、文档 AI 与多模态助手",
      badge: "工程样板 · 真实请求路径",
      md: String.raw`原文挑了 3 个最适合多模型流水线的典型生产样本，重点不在抄架构，而在看清各自**最容易堵车的那个关节**：

1. **RAG 流水线**：<code>Query → Embed → Retrieve → Rerank → Generate → (Optional) Verify</code>
   - 关键工程取舍：Rerank 能大幅提升召回精度，但它是逐对打分的串行步骤；Verify（幻觉/引用核查）成本高且加延迟，通常做成**可选分支**（只对高风险场景或异步质检开启）。
2. **文档 AI 流水线（Document AI）**：<code>Document image → OCR → Layout extraction → Classify → Summarize → Structured Output</code>
   - 关键工程取舍：OCR 和版面还原与文本总结完全是两类任务，单模型极难兼顾精度与溯源；最大坑是**硕大的中间文档/图片载荷在多跳间反复序列化传递**，必须设计轻量载荷（如对象存储引用）并用 **Structured Outputs** 锁死交接契约。
3. **多模态助手（Multimodal assistant）**：音频、图像、文本各自走专用编码器后再汇入语言模型。
   - 关键工程取舍：语音转写、视觉编码和语言生成的算力特征与突发波形天差地别，是**异构硬件与独立扩缩**最出效果的战场。`,
      readTip: "注意 Document AI 一节对「large intermediate artifacts（大体积中间产物）」的提醒——很多跨服务流水线卡顿不是 GPU 算得慢，而是服务间传几十 MB 的 Base64 图片把网络和反序列化干崩了。",
      pitfall: "RAG 里如果把 Verify 校验模型串行堵在流式输出（Streaming）之前，用户就彻底失去了边生成边看的体验，感知 TTFT 直接退化为整段生成耗时 + 校验耗时！"
    },
    {
      anchor: "Single model vs. multi-model pipeline",
      title: "七维记分表：单模型 vs 多模型流水线终极对照",
      badge: "决策查表 · 最小可行架构原则",
      md: String.raw`原文用一张干净的 7 维对照表做了总结，核心思想没有「银弹」，只有**随业务演化渐进加层**：

- **单模型胜在**：极简架构、更低端到端延迟、最低运维负担；
- **多模型胜在**：硬件选型自由度、分阶段独立扩缩、窄任务专精质量、单阶段局部实验速度。

记住作者给的三条落地黄金法则：
1. **默认单模型起步**——先把选型、Prompt 与单模型推理优化做到位；
2. **用数据证明价值再加阶段**——只有当新增一跳能明确拉高核心质量或压低显著成本时才引入；
3. **始终把阶段总数压到最少**——每多一跳都是给延迟、可用性和排障多挖一个坑。`,
      readTip: "左侧对照表非常直观，可直接作为汇报材料里「为什么 v1 先单模型、v2 再拆成 RAG+路由」的架构依据。",
      pitfall: "前沿多模态大模型的单模型能力在快速演进——去年非拆 3 个模型不可的任务，今年升级底座模型后也许能重新合并回 1 个模型，要定期审视并敢于「删阶段」。"
    },
    {
      anchor: "FAQs",
      title: "高频边界厘清：服务合并、成本真相与 Agent 的本质区别",
      badge: "边界答疑 · 避免架构概念打架",
      md: String.raw`原文 FAQ 一次性答清了架构评审会上最常被追问的 5 个边界问题：

- **Compound AI System 与多模型流水线是什么关系？** 伯克利 BAIR 定义的复合 AI 系统（多模型 + 检索 + 工具）是应用范式，**多模型推理流水线就是它在生产环境里的在线服务层**。
- **所有 RAG 都必须拆成一堆微服务吗？** **概念上是多阶段，部署上未必！** 很多团队会把检索、重排、生成包在一个服务边界内以省掉网络跳数；关键在于你心里（和监控里）必须清楚每一阶段的瓶颈，不被单一入口的抽象蒙蔽。
- **什么时候该拆独立服务，什么时候放一个服务里？** 追求低跳数延迟和简单编排 → 放同一服务；需要**异构硬件、独立扩缩、不同发布节奏或故障隔离** → 拆独立服务。
- **和智能体工作流（Agentic workflow）有何本质区别？**
  - **多模型流水线**：**静态/预定义的推理图（Fixed DAG）**，路线事先画好，延迟和成本相对可控；
  - **Agent 工作流**：**动态决策超集**，模型在运行时自己决定调几次工具、循环几轮、下一步叫谁——灵活度拉满，但**延迟和成本方差大一个量级**。两者都需要靠 **Function Calling** 和 **Structured Outputs** 稳住节点间的接口契约。`,
      readTip: "重点读「Should all stages live in one service?」和「How is this different from an agentic workflow?」两条，分别精准界定了部署粒度与控制流动态性。",
      pitfall: "不要把明明可以用固定 DAG 流水线（确定性高、成本稳）解决的业务，硬包装成自由循环的 Multi-Agent 系统——后者不仅 P99 不可控，还容易陷入死循环把 Token 预算烧光。"
    }
  ],
  checks: [
    {
      q: "为什么一篇讨论多模型串联的文章，一上来就强调它和「Pipeline Parallelism（流水线并行）」不是一回事？",
      a: String.raw`Pipeline Parallelism 是把**单个超大模型**按层切分到多张 GPU 上接力前向计算（属于单模型分布式并行）；而多模型推理流水线是把**多个功能不同的独立模型**（如路由、Embedding、重排、安全护栏、主 LLM）编排成一条请求的推理 DAG，解决的是系统级的分工、异构硬件匹配与路由降本。`
    },
    {
      q: "你的 RAG 流水线已经上了「意图路由把 60% 请求分流到 8B 小模型」，为什么 P50 延迟大降了一半，但业务方反馈 P95 尾延迟几乎没改善？",
      a: String.raw`因为只要还有 $>5\%$（这里是 $40\%$）的复杂请求命中 70B+ 大模型分支，P95 样本依然稳稳落在大模型路径上；而且前置路由器、串行护栏、RAG+重排的每一跳尾延迟都在向上累加。要降 P95，需要把护栏与 RAG 改成**并行执行**、砍掉非必要串行校验，并单独优化大模型分支的 TTFT/ITL。`
    },
    {
      q: "什么情况下「不要把多模型流水线的每个阶段拆成独立微服务」反而更好？什么时候又非拆不可？",
      a: String.raw`如果各阶段共享相近硬件、流量比例一致且对跨服务网络跳数极度敏感，打包在同一个服务边界内可以减少序列化与网络开销；但一旦不同阶段需要**异构硬件（CPU vs 小卡 vs 旗舰 GPU）**、**独立扩缩策略**、**独立发版迭代**或**故障隔离**，就应当拆分为独立服务。`
    }
  ]
});
