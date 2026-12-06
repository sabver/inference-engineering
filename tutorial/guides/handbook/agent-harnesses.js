/* 伴读解说 · Agent Harnesses（LLM Inference Handbook · 模型交互与协议）
   体裁诊断：Diátaxis Explanation（原理解释）
   主心智模型：Whole Game · 先打整场球再剥洋葱（先看 20 步循环把集群打崩，再逐层解剖 Harness 架构）
*/
window.IEGuide.register("books/web-books/llm-inference-handbook/docs/model-interaction/agent-harnesses.md", {
  title: "Agent Harnesses：为什么『同一款模型换套外壳判若两模』，以及 20 步循环如何打穿推理集群",
  enTitle: "Agent harnesses",
  book: "LLM Inference Handbook",
  group: "hb-model-interaction",
  groupLabel: "LLM Inference Handbook · 模型交互与协议",
  readMin: 14,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "副模型 · 开源接入六步清单",
  modelWhy: "原文把『什么是 Harness、为什么需要、常见产品与开源接入』拆得很完整，但读者很容易停留在产品分类层面。用 Whole Game 先亮出一份真实 Coding Agent 20 步循环打崩推理集群的『账单』，再逐层剥开控制环、运行时防线和自建部署细节，每条设计决策都会立刻长出工程因果感。",
  tldr: String.raw`<strong>Agent = Model + Harness</strong>：权重本身无状态、不能跑命令也无法验证对错，真正把 LLM 变成可用智能体的是外层的控制环运行时（Harness）。而在推理基础设施眼里，Agent 是最极端的负载——<strong>上下文只增不减、高频短输出、多轮串行放大 TTFT</strong>，无前缀缓存时的重算量呈 $O(T^2)$ 爆炸，极度依赖 Prefix Caching 与合理的 KV 显存容量规划。`,
  crux: String.raw`线上只接入了 10 个并发的 Coding Agent 用户，为什么推理集群的 GPU 算力和 HBM 显存瞬间双双告警？先拖动下方滑块算一笔 20 步循环的 Token 账，你就明白普通对话集群为什么扛不住 Agent 流量。`,
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 与 Prefix Caching" },
    { href: "ch/03-memory.html", label: "第 3 章 · 显存预算与并发上限" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理与 Chunked Prefill" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务引擎与调度" }
  ],
  glossary: [
    { en: "Agent Harness", zh: "智能体运行时外壳", hint: "包裹模型的状态机、工具执行器、上下文管理、权限边界与验收环" },
    { en: "Harness Engineering", zh: "外壳工程", hint: "不改模型权重，只迭代循环、提示、工具、校验与权限来大幅提升任务成功率" },
    { en: "Iterative Control Loop", zh: "迭代控制环", hint: "模型决策 → 工具执行 → 观测回填 → 校验继续/停止的闭环状态机" },
    { en: "Context Overload", zh: "上下文过载", hint: "海量日志、源码和工具输出挤占窗口，淹没核心指令并撑爆 KV Cache" },
    { en: "Trajectory", zh: "执行轨迹", hint: "Agent 完成一次真实任务所经历的完整多轮推理与工具调用序列" },
    { en: "Prefix Cache Reuse", zh: "前缀缓存复用", hint: "多步追加上下文时直接复用上一轮计算好的 KV 块，把 O(T²) 重算拉回 O(T)" }
  ],
  heroViz: {
    type: "sliders",
    tag: "整场球账单试算",
    title: "Agent 多步循环 Token 消耗与 Prefix Caching 收益计算器",
    sub: "调大循环步数 T 与每轮工具输出 ΔL，亲眼看无前缀缓存时的二次方重算风暴 vs 开启后的线性增量",
    controls: [
      { id: "turns", label: "Agent 循环步数 T", min: 2, max: 40, step: 1, value: 20, unit: "轮" },
      { id: "basePrompt", label: "固定前缀（System + Tools）L₀", min: 1000, max: 20000, step: 500, value: 6000, unit: "tok" },
      { id: "stepDelta", label: "每轮新增（观测+输出）ΔL", min: 200, max: 4000, step: 100, value: 1200, unit: "tok/轮" },
      { id: "cacheHit", label: "Prefix Cache 命中率 h", min: 0, max: 100, step: 5, value: 95, unit: "%" }
    ],
    compute: function (v) {
      var T = v.turns;
      var L0 = v.basePrompt;
      var dL = v.stepDelta;
      var h = v.cacheHit / 100;

      var peakCtx = L0 + (T - 1) * dL;
      var noCacheTotal = T * L0 + (T * (T - 1) / 2) * dL;
      /* 上一轮可复用前缀之和：sum_{k=2..T} (L0 + (k-2)*dL) */
      var reusableSum = (T - 1) * L0 + ((T - 1) * (T - 2) / 2) * dL;
      var cachedTotal = Math.round(L0 + (T - 1) * dL + (1 - h) * reusableSum);
      var savedRatio = noCacheTotal > 0 ? (noCacheTotal / Math.max(1, cachedTotal)) : 1;
      var savedPct = noCacheTotal > 0 ? ((noCacheTotal - cachedTotal) / noCacheTotal * 100) : 0;
      /* Llama-3-70B BF16 KV 约 0.32 MB/tok（80 层 × 8 KV头 × 128 × 2 × 2B = 327,680 B） */
      var kvGB = (peakCtx * 0.32768) / 1024;

      function fmtK(n) {
        if (n >= 1000000) return (n / 1000000).toFixed(2) + "M";
        if (n >= 1000) return (n / 1000).toFixed(1) + "K";
        return String(Math.round(n));
      }

      /* 绘制动态对比 SVG：每轮上下文阶梯（无缓存每次重算整柱 vs 开缓存仅算顶部新增） */
      var plotX = 52, plotY = 34, plotW = 556, plotH = 122;
      var barSlot = plotW / T;
      var barW = Math.max(4, barSlot - 3);
      var maxY = Math.max(1, peakCtx);
      var rects = [];
      for (var i = 0; i < T; i++) {
        var x = plotX + i * barSlot + (barSlot - barW) / 2;
        var curLen = L0 + i * dL;
        var totalH = (curLen / maxY) * plotH;
        var yTop = plotY + plotH - totalH;
        var prevLen = i === 0 ? 0 : (L0 + (i - 1) * dL);
        var reusedLen = prevLen * h;
        var freshLen = curLen - reusedLen;
        var freshH = (freshLen / maxY) * plotH;
        var reusedH = Math.max(0, totalH - freshH);
        if (reusedH > 0.5) {
          rects.push('<rect x="' + x.toFixed(1) + '" y="' + (yTop + freshH).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + reusedH.toFixed(1) + '" rx="2" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="0.8"/>');
        }
        rects.push('<rect x="' + x.toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(1.5, freshH).toFixed(1) + '" rx="2" fill="var(--fig-b)" stroke="none"/>');
      }

      var svg = '<svg viewBox="0 0 640 198" role="img" aria-label="Agent 多轮循环每步输入上下文增长与前缀缓存命中分布图">' +
        '<rect x="16" y="10" width="608" height="178" rx="8" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>' +
        '<text x="28" y="27" font-size="11.5" font-weight="600" fill="var(--fig-ink)">每轮输入长度分布（红块 = 本轮必须计算的 Prefill；绿块 = Prefix Cache 直接跳过）</text>' +
        '<line x1="52" y1="156" x2="612" y2="156" stroke="var(--fig-line)" stroke-width="1.2"/>' +
        '<line x1="52" y1="34" x2="52" y2="156" stroke="var(--fig-line)" stroke-width="1.2"/>' +
        '<text x="46" y="42" text-anchor="end" font-size="11" fill="var(--fig-muted)">' + fmtK(peakCtx) + '</text>' +
        '<text x="46" y="158" text-anchor="end" font-size="11" fill="var(--fig-muted)">0</text>' +
        rects.join("") +
        '<text x="58" y="176" font-size="11" fill="var(--fig-muted)">第 1 轮（' + fmtK(L0) + ' tok）</text>' +
        '<text x="606" y="176" text-anchor="end" font-size="11" fill="var(--fig-muted)">第 ' + T + ' 轮（峰值 ' + fmtK(peakCtx) + ' tok）</text>' +
        '</svg>';

      var ratioPct = Math.min(100, (cachedTotal / Math.max(1, noCacheTotal)) * 100);
      var toneRatio = savedRatio >= 5 ? "good" : (savedRatio >= 2 ? "accent" : "warn");
      var toneKv = kvGB >= 15 ? "bad" : (kvGB >= 8 ? "warn" : "good");

      return {
        svg: svg,
        metrics: [
          { label: "无缓存累计 Prefill (O(T²))", value: fmtK(noCacheTotal) + " tok", tone: "bad" },
          { label: "开启缓存实际计算", value: fmtK(cachedTotal) + " tok", tone: "good" },
          { label: "Prefill 算力节省", value: savedRatio.toFixed(1) + "×（省 " + savedPct.toFixed(0) + "%）", tone: toneRatio },
          { label: "单会话峰值 KV (70B BF16)", value: kvGB.toFixed(1) + " GB", tone: toneKv }
        ],
        bars: [
          { label: "无前缀缓存重算总量", pct: 100, text: fmtK(noCacheTotal) + " tok", tone: "bad" },
          { label: "当前命中率实际计算", pct: ratioPct, text: fmtK(cachedTotal) + " tok", tone: "good" }
        ],
        verdict: String.raw`在这条 <strong>` + T + String.raw` 轮</strong> 轨迹里，上下文从 ` + fmtK(L0) + String.raw` 膨胀到峰值 <strong>` + fmtK(peakCtx) + String.raw` tok</strong>。若无 Prefix Caching，GPU 要硬算 <strong>` + fmtK(noCacheTotal) + String.raw`</strong> 个输入 token（二次方项 $\frac{T(T-1)}{2}\Delta L$ 主导）；命中率 ` + v.cacheHit + String.raw`% 时实际仅算 <strong>` + fmtK(cachedTotal) + String.raw`</strong> tok（省掉 <strong>` + savedPct.toFixed(0) + String.raw`%</strong> Prefill）。同时注意显存账：10 个并发会话峰值将吃掉约 <strong>` + (kvGB * 10).toFixed(0) + String.raw` GB</strong> KV Cache！`
      };
    },
    caption: "这就是 Agent 负载的核心特征：Prefill 算力靠 Prefix Caching 救命，但峰值上下文长度吃掉的 HBM KV 显存并不会因为缓存命中而消失。"
  },
  sections: [
    {
      anchor: "Agent harnesses",
      badge: "整场球全景 · Agent = Model + Harness",
      title: "模型权重从未改变：拆开 Agent Harness 控制环与无状态推理引擎的协作图",
      md: String.raw`开篇一句公式点破了整篇资料的灵魂：

$$\text{Agent} = \text{Model} + \text{Harness}$$

在单轮聊天里，模型看起来无所不能；可一旦放到真实软件工程或深度研究里，**大语言模型本质上是一个无状态的纯函数**：你喂进一串 token，它吐出一串 token，请求结束即失忆——它既不知道自己上一秒改坏了哪行代码，也不能自己敲 <code>pytest</code>，更不知道任务到底做完没有。

**Harness（外壳/运行时）** 补齐的正是模型外围的全部工程闭环：维护持久对话与轨迹状态、把可用工具编译进上下文、拦截高危操作、在沙箱里执行工具、把外部世界的真实反馈（报错堆栈、单测输出、检索文档）喂回模型，并决定何时终止循环。`,
      viz: {
        type: "svg",
        tag: "系统架构图",
        title: "Agent Harness 控制环与无状态推理引擎的交互边界",
        sub: "状态、权限、验收与工具执行全部落在 Harness；GPU 推理集群专注低延迟 Prefill/Decode 与前缀缓存复用",
        svg: '<svg viewBox="0 0 640 278" role="img" aria-label="Agent Harness 控制环与无状态推理引擎、外部环境交互架构图">' +
          '<defs>' +
          '<marker id="ah-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-a)"/></marker>' +
          '<marker id="ah-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-good)"/></marker>' +
          '<marker id="ah-w" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="var(--fig-warn)"/></marker>' +
          '</defs>' +
          '<rect x="16" y="18" width="248" height="244" rx="10" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.6"/>' +
          '<text x="140" y="40" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-a)">Agent Harness 运行时（有状态）</text>' +
          '<rect x="30" y="54" width="220" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.2"/>' +
          '<text x="140" y="71" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">1. 上下文与状态管理</text>' +
          '<text x="140" y="87" text-anchor="middle" font-size="11" fill="var(--fig-muted)">轨迹追加 / 压缩 / 检查点</text>' +
          '<rect x="30" y="106" width="220" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-warn)" stroke-width="1.2"/>' +
          '<text x="140" y="123" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">2. 权限闸门与沙箱执行</text>' +
          '<text x="140" y="139" text-anchor="middle" font-size="11" fill="var(--fig-muted)">审批策略 / 命令白名单 / 超时</text>' +
          '<rect x="30" y="158" width="220" height="40" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.2"/>' +
          '<text x="140" y="175" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">3. 校验器与终止判定</text>' +
          '<text x="140" y="191" text-anchor="middle" font-size="11" fill="var(--fig-muted)">单测通过？步数上限？重试？</text>' +
          '<rect x="30" y="210" width="220" height="38" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
          '<text x="140" y="233" text-anchor="middle" font-size="11" fill="var(--fig-muted)">全链路 Trace / Token 预算监控</text>' +
          '<rect x="376" y="18" width="248" height="120" rx="10" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.6"/>' +
          '<text x="500" y="40" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-good)">推理引擎集群（无状态 API）</text>' +
          '<rect x="392" y="54" width="216" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.2"/>' +
          '<text x="500" y="74" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">Prefix Cache (APC / RadixAttention)</text>' +
          '<rect x="392" y="94" width="216" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>' +
          '<text x="500" y="114" text-anchor="middle" font-size="11.5" fill="var(--fig-ink)">Chat Template + Tool/Reasoning Parser</text>' +
          '<rect x="376" y="158" width="248" height="104" rx="10" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.6"/>' +
          '<text x="500" y="180" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-warn)">外部真实环境（副作用区）</text>' +
          '<rect x="392" y="194" width="102" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="443" y="212" text-anchor="middle" font-size="11" fill="var(--fig-ink)">代码库 / Shell</text>' +
          '<rect x="506" y="194" width="102" height="28" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="557" y="212" text-anchor="middle" font-size="11" fill="var(--fig-ink)">MCP Servers</text>' +
          '<rect x="392" y="228" width="216" height="24" rx="5" fill="var(--surface)" stroke="var(--fig-line)"/>' +
          '<text x="500" y="244" text-anchor="middle" font-size="11" fill="var(--fig-muted)">浏览器 / 数据库 / 测试套件</text>' +
          '<line x1="264" y1="62" x2="368" y2="62" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#ah-a)"/>' +
          '<text x="316" y="54" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">追加上下文</text>' +
          '<line x1="376" y1="104" x2="272" y2="104" stroke="var(--fig-good)" stroke-width="2" marker-end="url(#ah-g)"/>' +
          '<text x="324" y="96" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">tool_calls</text>' +
          '<line x1="264" y1="186" x2="368" y2="186" stroke="var(--fig-warn)" stroke-width="2" marker-end="url(#ah-w)"/>' +
          '<text x="316" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">执行动作</text>' +
          '<line x1="376" y1="224" x2="272" y2="224" stroke="var(--fig-a)" stroke-width="2" marker-end="url(#ah-a)"/>' +
          '<text x="324" y="216" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">真实观测</text>' +
          '</svg>',
        caption: "清晰切分三块地盘：Harness 管状态与安全，推理集群管算力与前缀缓存，外部环境产生真实反馈。"
      },
      readTip: "左侧开篇短小精悍，牢记『The harness doesn't make the model more capable as the weights are unchanged』——它不是魔法，而是把模型放进带反馈、有护栏的控制回路里。",
      pitfall: "切忌把推理服务器做成有状态会话容器去保存 Agent 循环逻辑：推理层应当只保留无状态请求 + 被动 Prefix Cache，把重试、状态机与检查点留在 Harness 进程，方便横向扩缩容。"
    },
    {
      anchor: "Why do you need an agent harness?",
      badge: "洋葱第 1 层 · 六大失控模式",
      title: "换更贵的模型治不好的六种病：Harness 必须兜底的运行时防线",
      md: String.raw`原文一针见血地指出：即便接上了 Function Calling 和 MCP，只要缺少深思熟虑的 Harness，Agent 仍会以**六种完全可预测的方式崩盘**。把它们一一映射到 Harness 机制与推理侧后果，就是一份现成的架构评审清单：

| 失控模式（原文） | 真实翻车现场 | Harness 必须补上的机制 | 对推理集群的伤害 |
| :--- | :--- | :--- | :--- |
| **Unbounded loops**（死循环） | 反复改同一行代码、不断重跑报错命令却零进展 | 最大步数/Token 预算上限、重复动作检测、陷入停滞强制回退 | 单任务空转几十轮，持续占满 Prefill 队列 |
| **Context overload**（上下文过载） | 一次 <code>grep</code> 或全量构建日志吐出 50,000 token 淹没系统指令 | 工具输出截断、分页读取、历史摘要压缩（Compaction） | 单请求瞬间击穿 <code>max_model_len</code> 甚至触发抢占换出 |
| **Unsafe actions**（越权动作） | 合法语法的 <code>bash</code> 调用执行了删库或越界网络外联 | 沙箱隔离、读写权限分级、危险动作人工审批 | 非推理问题，但属于生产事故红线 |
| **False completion**（虚假完工） | 模型自信宣称「已修复 Bug」，其实从未运行测试 | 强制外部验证闭环（编译/单测/Schema 校验不通过不许结束） | 多跑无效返工轮次 |
| **Brittle recovery**（脆弱恢复） | 第 18 步偶发网络超时或畸形 JSON，前 17 步全白干 | 轨迹 Checkpoint、指数退避重试、错误提示自愈回填 | 重头重跑浪费整条 $O(T^2)$ 算力 |
| **Opaque failures**（黑盒失败） | 最终答案错了，却查不出是哪步检索脏数据导致 | 每步 Prompt、工具入参/出参、耗时与 Token 全链路 Trace | 无法定位是模型弱、模板错还是工具坏 |

记住原文的总结金句：*「A model upgrade doesn't replace control flow, permissions, or verification.」* 靠升级模型去赌它不犯错，永远不如在 Harness 层把控制流写死。`,
      readTip: "左侧这 6 条项目符号含金量极高，做任何内部 Agent 评审时都可以直接拿来逐项打勾验收。",
      pitfall: "很多团队为了解决 Context Overload，每轮都动态删改早期历史消息来『省 token』——注意这会破坏前缀一致性！正确的上下文压缩应当『攒到阈值（如 70% 窗口）再一次性做 Checkpoint 摘要』，而不是每步微调前缀把 Prefix Cache 天天打穿。"
    },
    {
      anchor: "Agent harness use cases",
      badge: "洋葱第 2 层 · 负载画像拆解",
      title: "五大 Agent 场景的推理流量解剖：为什么 Coding 与 Deep Research 最吃硬件",
      md: String.raw`从业务上看，原文列举的五类场景形态各异；但放到推理工程师的监控大盘里，它们的共同点是**极端的输入/输出比与非线性并发扇出**：

- **Coding Agents（编程智能体）**：原文特别标注为 *among the most demanding*。典型特征是输入/输出比高达 $50:1 \sim 200:1$（每次读入数万 token 仓库代码与报错，只输出几十到几百 token 的 edit diff 或工具调用），且单任务连续运行 15–50 轮，对 **Prefix Caching 命中率** 和 **极低 TTFT** 最敏感。
- **Deep Research（深度研究）**：不仅单轨迹持续极长，还会**扇出（fan-out）多个并行子 Agent** 同时检索阅读网页与论文——瞬间把 1 个用户请求放大成 5–10 条超长上下文并发流，直接考验集群的 **KV 显存池总量** 与 **KV Cache Offloading** 能力。
- **Customer Support（客服工单）**：单轮工具输出相对短，但高度依赖**确定性策略校验与高危操作（退款/改账）人工审批**，审批等待期间（数十秒到数分钟）如何避免前缀 KV 被逐出或改走 CPU/NVMe Offload 是关键。
- **Browser & Computer Use（GUI 操作）**：每步操作都要附带高分辨率截图，视觉 Token 会让上下文增速陡增（单张高分截图动辄 $1{,}000\text{–}2{,}000\text{ tok}$），往往需要滑动保留最近 $N$ 帧截图的专用上下文策略。
- **Multi-Agent Pipelines（多智能体编排）**：规划器（Planner）可用强推理模型，子执行器（Worker）路由到低成本小模型，通过异构路由大幅拉低整条任务的单位成本。`,
      readTip: "对比左侧五类场景时，试着给每一类标出它的三大推理指标画像：上下文峰值、输入/输出比、以及是否会发生子 Agent 并发扇出。",
      pitfall: "不要用普通聊天场景（例如平均 500 输入 / 300 输出）的压测 QPS 去规划 Coding Agent 集群——两者的 Prefill 占比、长上下文 KV 显存占用与批处理动态完全是两种物理形态。"
    },
    {
      anchor: "Popular agent harnesses",
      badge: "洋葱第 3 层 · 生态分类与安全半径",
      title: "两大阵营的本质差异：按任务隔离的编程外壳 vs 常驻宿主的通用助手",
      md: String.raw`原文把当下代表性开源/商业 Harness 分为两大类，它们背后的系统架构与风险半径截然不同：

1. **Coding Agent Harnesses（编程型，按任务启动）**：如 **Claude Code、Codex、OpenCode、Cline、Letta Code**（以及厂商模型配套的 Qwen Code / ZCode / Kimi Code）。
   - **运行特征**：通常在终端或 IDE 中按单个开发任务唤起，操作半径严格收敛在单个代码仓库与构建测试命令内（如 Codex 强调 sandbox-first）。
   - **前沿演进**：像 Letta Code 开始探索**跨会话持久记忆（Persistent Memory）**与可检索历史，避免每次新任务都重新摸索仓库。
2. **General-Purpose Assistant Harnesses（常驻通用型）**：如 **OpenClaw、Hermes Agent**。
   - **运行特征**：不再按任务启停，而是通过本地控制平面 Gateway 长期在线，桥接 Telegram、Slack、Discord、邮件、日历、浏览器与宿主机文件系统；像 Hermes Agent 甚至在完成任务后沉淀可复用的 Skill 形成自学习循环。
   - **核心红线**：原文特意敲了警钟——权限半径从「单个代码仓」放大到「整个宿主机与个人数字生活」后，一条藏在网页或邮件里的 **Prompt Injection** 或恶意 Skill 就可能触发真实发信、删文件或窃密动作，权限最小化与显式确认机制是生死线。`,
      readTip: "读这一节不必死记产品清单，重点抓原文划出的两条分界线：『按任务 vs 常驻』与『单仓沙箱 vs 全宿主权限半径』。",
      pitfall: "很多团队把开源 Coding Harness 拿来魔改通用办公助手，却沿用了编程场景的『全自动放行命令行』模式——在外部不可信文本（邮件、网页、工单）进入上下文的场景下，这等价于把宿主机 Shell 直接暴露给陌生人。"
    },
    {
      anchor: "How to use an agent harness with open-source LLMs",
      badge: "洋葱第 4 层 · 开源自建六步排雷与容量账",
      title: "把 Harness 接到自建开源推理引擎：API 跑通只是 20%，另外 80% 在哪？",
      md: String.raw`原文给了极其实战的**六步接入清单**，同时留下了一句必须反复画重点的警告：*「API compatibility makes the connection possible, but protocol compatibility alone doesn't guarantee good agent behavior.」*

按顺序过完这六道关，才算真正跑通开源自建 Agent：

1. **选对『受过工具训练』的模型**：不仅看单次调用语法对不对，更要测**工具报错后能否读懂 traceback 并自我修正**。
2. **对齐 API 协议面**：先查清目标 Harness 依赖的是 OpenAI Chat Completions、较新的 OpenAI Responses API，还是 Anthropic Messages API（例如 Claude Code 默认走 Anthropic 协议）。
3. **推理服务端五件套精确配置**：在 vLLM / SGLang / MAX 启动参数中，逐一核对 **Chat Template、Tool-Call Parser、Reasoning Parser、Stop Tokens 与 <code>max_model_len</code>**。任何一项错配都会导致循环中断或思考过程漏出到工具参数里。
4. **指向自建端点**：配置 <code>base_url</code>、<code>model</code> 名称与占位或真实密钥。
5. **做端到端轨迹评测（Full-Loop Eval）**：别只看 MMLU 或单轮回复流畅度，必须实测多步工具调用准确率、任务完成率、故障恢复率与上下文增速。
6. **把 Prefix Caching 调到极致**：把稳定系统指令与工具定义锁死在 Prompt 最前端，并持续监控引擎的 <code>prefix_cache_hit_rate</code>。

**别漏掉原文最后那段容量规划警钟**：来算一笔开源部署最常踩的显存 OOM 账——假设你在 2×H100（160 GB 显存）上用 FP8 部署 Llama-3.1-70B（权重约占 **72 GB**，剩余约 **80 GB** 给 KV Cache 与激活）。如果单个 Coding Agent 轨迹跑到 $32{,}768\text{ tok}$：
- 按 BF16 KV（$0.32\text{ MB/tok}$）算，单条轨迹峰值 KV $\approx 10.5\text{ GB}$，80 GB 显存**最多只够 7 个并发会话**！
- 一旦并发冲到 20 个会话，KV 需求高达 **210 GB**（接近模型权重体积的 **3 倍**），未做压测就直接上线必然疯狂触发抢占换出、延迟雪崩！`,
      readTip: "左侧这 6 条编号清单就是自建开源 Agent 的上线 Checklist；第 3 步的五项服务端配置和文末的『GPU memory beyond model weights』提醒最值得收藏。",
      pitfall: "很多厂商 Harness 表面上标称『兼容 OpenAI』，实际偷偷依赖 Responses API、特定流式 tool_call delta 格式或专有缓存字段——选型前务必跑通一条 10 步以上的真实含报错恢复的完整轨迹，千万别测完一句 Hello World 就以为兼容了。"
    },
    {
      anchor: "FAQs",
      badge: "概念校准 · Harness Engineering 三辨析",
      title: "Harness Engineering、Agent Framework 与模型互换性的三道精确边界",
      md: String.raw`文末三则 FAQ 厘清了当下工程圈最容易混淆的三个词：

1. **Harness Engineering（外壳工程）为什么越来越重要？**
   同样一份冻结权重的模型，在同一套真实任务基准（如 SWE-bench）上，换一套更干净的工具定义、更克制的上下文注入策略、更可靠的测试验证环，得分往往能拉开十几个百分点。**把 Harness 当作可度量的工程系统去端到端迭代**，常常比盲目微调模型性价比高得多。
2. **Agent Harness vs Agent Framework**：
   - **Harness** 是围绕模型实际跑起来的**运行时层**（控制环 + 权限 + 观测 + 验收）。
   - **Framework** 是帮你搭建这套运行时层（或其中一部分）的**代码库/脚手架**。成品 Agent 产品里一定包含 Harness，但不一定把 Harness 抽成通用库对外开放。
3. **开源模型能不能随意互换？**
   **不能**。即便 API 端点同为 <code>/v1/chat/completions</code>，不同模型在工具调用风格、推理标签（<code>&lt;think&gt;</code>）、长上下文退化拐点和停止符习惯上差异巨大；每次更换底座模型，都必须把它与 Harness 作为一个整体重新做端到端轨迹回归验证。`,
      readTip: "重点读第一则 FAQ『What is harness engineering?』——它解释了为什么推理工程与 Agent 工程正在合流：调优系统闭环与上下文构造，正在成为仅次于模型本身的核心护城河。",
      pitfall: "评测 Harness 改动时，切忌只看单轮人工观感或合成短题——很多看似『更聪明』的提示词改动会在长轨迹第 15 步诱发循环震荡或额外多花 3 倍 Token，必须用真实端到端任务通过率 + 总 Token 成本双指标评估。"
    }
  ],
  checks: [
    {
      q: "为什么一个 20 步的 Coding Agent 在没有 Prefix Caching 时会引发『二次方 Prefill 风暴』？开启 Prefix Caching 后，显存压力是不是也一起消失了？",
      a: String.raw`每步工具观测都会追加到历史末尾，第 $k$ 步输入长度为 $L_0 + (k-1)\Delta L$，20 步累计输入 token 为 $T L_0 + \frac{T(T-1)}{2}\Delta L$，随步数 $T$ 呈 $O(T^2)$ 增长。开启 Prefix Caching 可以把**实际重算的 Prefill 算力**压回线性 $O(T)$，但**峰值长上下文对应的 KV Cache 仍必须驻留在显存（或 Offload 层）里**，高并发多轨迹依然会迅速吃满 GPU HBM。`
    },
    {
      q: "原文列出的 6 种 Agent 失控模式中，为什么靠『升级更强的大模型』无法彻底根治它们？请举两个例子。",
      a: String.raw`因为它们本质是**运行时系统控制问题**而非纯语言能力问题。例如：① **Unsafe actions（越权动作）**：即便最强模型也可能中招 Prompt Injection，必须靠 Harness 的沙箱隔离与权限审批兜底；② **False completion（虚假完工）**与 **Brittle recovery（超时断链）**：模型本身无法执行外部单测验证，也无法在网络断连后恢复本地状态，必须由 Harness 提供验证闭环与 Checkpoint 重试。`
    },
    {
      q: "把 Claude Code 或 OpenCode 指向本地 vLLM/SGLang 开源模型时，为什么仅仅 API 地址连通还远远不够？至少要检查哪 4 项配置？",
      a: String.raw`协议连通只保证 HTTP 200。必须同时对齐：① 底座模型确实经过工具使用与错误恢复训练；② 服务端配置了精确匹配的 **Chat Template**、**Tool-Call Parser**、**Reasoning Parser** 与 **Stop Tokens**；③ <code>max_model_len</code> 与 KV Cache 显存预算能扛住真实并发轨迹长度；④ 固定系统提示词与工具前缀并开启 **Prefix Caching**，否则多步循环延迟与成本会失控。`
    }
  ]
});
