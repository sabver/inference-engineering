window.IEGuide.register("books/web-books/llm-inference-handbook/docs/llm-inference-basics/llm-inference-metrics.md", {
  title: "LLM 推理指标体系：从一条请求的时间轴到 Goodput 与帕累托前沿",
  enTitle: "Key metrics for LLM inference",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 15,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "Whole Game · 吞吐-延迟权衡与 SLO",
  modelWhy: "推理 Benchmark 里的缩写满天飞（TTFT / TPOT / ITL / E2EL / RPS / TPS / Goodput / P99），死背定义一定混。用 3Blue1Brown 从一条具体请求的时间轴亲手长出所有公式，再用 2 条请求的小算例捅破 TPOT vs ITL 的统计陷阱，最后上升到 Whole Game 的吞吐-延迟帕累托前沿。",
  tldr: "所有推理指标围绕两个核心轴展开：**单用户体感（TTFT 首字 + TPOT/ITL 吐字流畅度 + E2EL 总耗时，必看 P50 与 P99）**与**集群赚钱效率（Input/Output TPS）**；把两者焊在一起的终极北极星是 **Goodput——只对满足业务 SLO 延迟红线的请求计数**。",
  crux: "同样跑 2 条请求（1 条短回复快、1 条长回复慢），**Average TPOT** 报出 `30 ms`，**Average ITL** 却报出 `46.4 ms`——差距超过 50%！而且把并发拉爆后，集群总 TPS 飙到历史新高，真实 Goodput 却可能瞬间掉到 **0**。为什么？",
  related: [
    { href: "ch/04-latency-metrics.html", label: "主教程第 4 章：延迟指标与分布分析" },
    { href: "ch/09-batching.html", label: "主教程第 9 章：批处理与吞吐-延迟权衡" },
    { href: "ch/13-serving.html", label: "主教程第 13 章：Goodput 与生产容量规划" },
    { href: "ch/B-formulas.html", label: "附录 B：延迟与吞吐公式速查" }
  ],
  glossary: [
    { en: "TTFT", zh: "首字延迟", hint: "Time to First Token：发出请求到看见第 1 个输出 Token 的总耗时（排队 + Prefill）" },
    { en: "E2EL", zh: "端到端总延迟", hint: "End-to-End Latency：从请求发出到收到最后一个输出 Token 的完整时长" },
    { en: "TPOT", zh: "平均每输出词耗时", hint: "Time per Output Token：(E2EL − TTFT) ÷ (输出数 − 1)，多请求聚合时按请求等权平均" },
    { en: "ITL", zh: "词间延迟", hint: "Inter-Token Latency：相邻两个输出 Token 的精确停顿；多请求聚合时按 Token 加权平均" },
    { en: "P50 / P95 / P99", zh: "分位延迟", hint: "中位数与尾延迟：P99 代表最慢的 1% 用户经历的糟糕上限，避免被 Mean 均值掩盖" },
    { en: "TPS (Input / Output)", zh: "每秒词元吞吐", hint: "Tokens per Second：系统每秒处理的输入或输出总 Token 数，务必分清口径" },
    { en: "SLO", zh: "服务等级目标", hint: "Service-Level Objective：如 95% 请求 TTFT ≤ 500ms 且 TPOT ≤ 40ms 的业务达标红线" },
    { en: "Goodput", zh: "有效吞吐", hint: "只在同时满足全部延迟 SLO 条件下完成的请求吞吐，防「废吞吐」刷分陷阱" }
  ],
  heroViz: {
    type: "sliders",
    title: "单条请求时间轴与 SLO Goodput 互动试算器",
    sub: "拨动 TTFT、TPOT、输出长度与业务 SLO 红线，实时观察时间轴伸缩、E2EL 公式演化与是否计入有效 Goodput！",
    controls: [
      { id: "ttft", label: "实际 TTFT", min: 50, max: 1800, step: 25, value: 300, unit: "ms" },
      { id: "tpot", label: "实际 TPOT", min: 8, max: 120, step: 2, value: 28, unit: "ms/tok" },
      { id: "outTok", label: "输出长度 N_out", min: 20, max: 800, step: 20, value: 200, unit: "tok" },
      { id: "sloTtft", label: "TTFT SLO 红线", min: 100, max: 1500, step: 50, value: 500, unit: "ms" },
      { id: "sloTpot", label: "TPOT SLO 红线", min: 15, max: 80, step: 5, value: 40, unit: "ms/tok" }
    ],
    compute: function (v) {
      var ttft = Number(v.ttft) || 300;
      var tpot = Number(v.tpot) || 28;
      var nOut = Math.max(2, Number(v.outTok) || 200);
      var sloTtft = Number(v.sloTtft) || 500;
      var sloTpot = Number(v.sloTpot) || 40;

      var genMs = tpot * (nOut - 1);
      var e2eMs = ttft + genMs;
      var e2eSec = +(e2eMs / 1000).toFixed(2);
      var userTps = +(1000 / tpot).toFixed(1);

      var okTtft = ttft <= sloTtft;
      var okTpot = tpot <= sloTpot;
      var passSlo = okTtft && okTpot;

      var ttftPct = Math.max(6, Math.min(82, (ttft / e2eMs) * 100));
      var genPct = 100 - ttftPct;

      var barX = 24;
      var barW = 592;
      var wTtft = +(barW * ttftPct / 100).toFixed(1);
      var wGen = +(barW * genPct / 100).toFixed(1);

      var ticks = "";
      var nTicks = Math.min(14, Math.max(3, Math.floor(wGen / 26)));
      for (var i = 1; i < nTicks; i++) {
        var tx = (barX + wTtft + (wGen * i) / nTicks).toFixed(1);
        ticks += '<line x1="' + tx + '" y1="54" x2="' + tx + '" y2="88" stroke="var(--surface)" stroke-width="1.2" stroke-opacity="0.7"/>';
      }

      var statusColor = passSlo ? "var(--fig-good)" : "var(--fig-b)";
      var statusBg = passSlo ? "var(--done-soft)" : "var(--gate-soft)";
      var statusText = passSlo ? "✓ 双 SLO 达标：计入有效 Goodput!" : "✕ 击穿 SLO：沦为「废吞吐」，不计 Goodput";

      var svg =
        '<svg viewBox="0 0 640 166" role="img" aria-label="单条LLM请求时间轴：TTFT与Token生成时间组成E2EL">' +
        '<text x="24" y="24" font-size="12" font-weight="600" fill="var(--fig-ink)">单条请求时间轴（总计 E2EL = ' + e2eSec + ' 秒 = ' + e2eMs + ' ms）</text>' +
        '<rect x="372" y="8" width="244" height="24" rx="5" fill="' + statusBg + '" stroke="' + statusColor + '"/>' +
        '<text x="494" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="' + statusColor + '">' + statusText + '</text>' +

        '<rect x="' + barX + '" y="52" width="' + wTtft + '" height="38" rx="5" fill="var(--accent-soft)" stroke="' + (okTtft ? "var(--fig-a)" : "var(--fig-b)") + '" stroke-width="1.5"/>' +
        '<rect x="' + (barX + wTtft).toFixed(1) + '" y="52" width="' + wGen + '" height="38" rx="5" fill="' + (okTpot ? "var(--done-soft)" : "var(--gate-soft)") + '" stroke="' + (okTpot ? "var(--fig-good)" : "var(--fig-b)") + '" stroke-width="1.5"/>' +
        ticks +

        '<text x="' + (barX + wTtft / 2).toFixed(1) + '" y="75" text-anchor="middle" font-size="11" font-weight="600" fill="' + (okTtft ? "var(--fig-a)" : "var(--fig-b)") + '">' + (wTtft >= 78 ? ("TTFT " + ttft + "ms") : "TTFT") + '</text>' +
        '<text x="' + (barX + wTtft + wGen / 2).toFixed(1) + '" y="75" text-anchor="middle" font-size="11" font-weight="600" fill="' + (okTpot ? "var(--fig-good)" : "var(--fig-b)") + '">' + (wGen >= 150 ? ("Decode 生成 " + (nOut - 1) + " 步 = " + (genMs / 1000).toFixed(2) + "s") : "Decode") + '</text>' +

        '<circle cx="' + barX + '" cy="108" r="4" fill="var(--fig-ink)"/>' +
        '<text x="' + barX + '" y="126" font-size="11" fill="var(--fig-muted)">请求发出 (t=0)</text>' +

        '<circle cx="' + (barX + wTtft).toFixed(1) + '" cy="108" r="4" fill="var(--fig-a)"/>' +
        '<text x="' + Math.max(120, Math.min(480, barX + wTtft)).toFixed(1) + '" y="126" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">首字 T1 到达</text>' +

        '<circle cx="' + (barX + barW) + '" cy="108" r="4" fill="var(--fig-good)"/>' +
        '<text x="' + (barX + barW) + '" y="126" text-anchor="end" font-size="11" fill="var(--fig-muted)">尾字 T' + nOut + ' 完成</text>' +

        '<line x1="' + barX + '" y1="142" x2="' + (barX + barW) + '" y2="142" stroke="var(--fig-line)" stroke-width="1.4"/>' +
        '<text x="320" y="158" text-anchor="middle" font-size="11" fill="var(--fig-muted)">E2EL = TTFT (' + ttft + ' ms) + TPOT (' + tpot + ' ms) × (' + nOut + ' − 1) = ' + e2eMs + ' ms</text>' +
        '</svg>';

      var ttftRatio = Math.min(100, Math.round((ttft / sloTtft) * 100));
      var tpotRatio = Math.min(100, Math.round((tpot / sloTpot) * 100));

      var verdict = "**单流吐字速度 = " + userTps + " tok/s**";
      if (userTps >= 20) verdict += "（远超人类约 5–8 tok/s 的阅读速度，流式体验极其丝滑）。";
      else if (userTps >= 8) verdict += "（略快于人类阅读速度，日常对话基本流畅）。";
      else verdict += "（低于人类正常阅读速度，用户会明显感觉一顿一顿！）。";

      if (!okTtft && !okTpot) {
        verdict += " **TTFT 与 TPOT 双双超标**：该请求虽算完了全部 Token，但在 Goodput 账本里记为 **0**。";
      } else if (!okTtft) {
        verdict += " **TTFT 超出红线**（" + ttft + " > " + sloTtft + " ms）：哪怕后面吐字再快，用户开头干等太久，仍不计入 Goodput！";
      } else if (!okTpot) {
        verdict += " **TPOT 超出红线**（" + tpot + " > " + sloTpot + " ms）：开头响应快，但后续吐字太慢拉崩整体体验，不计入 Goodput！";
      } else {
        verdict += " **TTFT 与 TPOT 均在安全红线内**（TTFT 占总耗时 " + Math.round((ttft / e2eMs) * 100) + "%），完美计入有效 Goodput！";
      }

      return {
        svg: svg,
        metrics: [
          { label: "端到端总延迟 E2EL", value: e2eSec + " s（" + e2eMs + " ms）", tone: "accent" },
          { label: "单流生成速度", value: userTps + " tok/s", tone: userTps >= 15 ? "good" : userTps >= 8 ? "warn" : "bad" },
          { label: "纯生成阶段占比", value: Math.round((genMs / e2eMs) * 100) + "%（" + (genMs / 1000).toFixed(2) + " s）", tone: "c" },
          { label: "Goodput 判定", value: passSlo ? "PASS（有效）" : "FAIL（废吞吐）", tone: passSlo ? "good" : "bad" }
        ],
        bars: [
          { label: "TTFT / SLO 预算", pct: ttftRatio, text: ttft + " / " + sloTtft + " ms", tone: okTtft ? "good" : "bad" },
          { label: "TPOT / SLO 预算", pct: tpotRatio, text: tpot + " / " + sloTpot + " ms", tone: okTpot ? "good" : "bad" }
        ],
        verdict: verdict
      };
    },
    caption: "注意公式分母是 (N_out − 1)：因为第 1 个输出 Token 已经在 TTFT 结束时产出了，剩下的 N_out − 1 个 Token 之间才存在间隔。"
  },
  sections: [
    {
      anchor: "Latency",
      title: "① 从一条时间轴长出 5 个延迟指标 + 2 条请求捅破 TPOT vs ITL 权重陷阱",
      badge: "3B1B 第 1 步 · 具体算例长公式",
      md: "把一条请求的时间轴切两刀，所有延迟公式自然浮现（设共生成 $N_{\\text{out}}$ 个输出 Token）：\n1. **TTFT（Time to First Token）**：用户点击发送到屏幕上蹦出第 1 个字 $T_1$ 的时间（包含排队 + Prefill + 首字采样）。\n2. **E2EL（End-to-End Latency）**：发出请求到收到尾字 $T_{N_{\\text{out}}}$ 的总时长。\n3. **Token Generation Time**：稳态生成时长 $= \\text{E2EL} - \\text{TTFT}$。\n4. **TPOT（Time per Output Token）**：排除首字后，平均每多吐 1 个字花多久：\n   $$\\text{TPOT} = \\frac{\\text{E2EL} - \\text{TTFT}}{N_{\\text{out}} - 1}$$\n   注意分母为什么是 $N_{\\text{out}} - 1$：因为 $T_1$ 已经算在 TTFT 里了，从 $T_1$ 到 $T_{N_{\\text{out}}}$ 中间只有 $N_{\\text{out}} - 1$ 段间隔！\n5. **ITL（Inter-Token Latency）**：相邻两字之间的精确停顿。\n\n#### 🔥 全篇最隐蔽的坑：多请求聚合时，Average TPOT ≠ Average ITL！\n对于**单条请求**，$\\text{Average ITL} \\equiv \\text{TPOT}$；但只要一到**多请求压测**，两者的加权方式完全不同！拿 **2 条具体请求**手算一遍立刻顿悟：\n- **请求 A（短回复）**：生成 $11$ 个 Token（$10$ 个间隔），每次间隔 **$10\\text{ ms}$** → $\\text{TPOT}_A = 10\\text{ ms}$\n- **请求 B（长回复）**：生成 $101$ 个 Token（$100$ 个间隔），每次间隔 **$50\\text{ ms}$** → $\\text{TPOT}_B = 50\\text{ ms}$\n\n看两种官方公式算出来的惊人差距：\n- **Average TPOT（按请求等权 Request-weighted）**：每条请求票数一样：\n  $$\\text{Average TPOT} = \\frac{10 + 50}{2} = \\mathbf{30.0\\text{ ms}}$$\n- **Average ITL（按 Token 加权 Token-weighted）**：长请求贡献了 10 倍的 Token 间隔，权重占绝对大头：\n  $$\\text{Average ITL} = \\frac{10 \\times 10 + 100 \\times 50}{10 + 100} = \\frac{5100}{110} \\approx \\mathbf{46.4\\text{ ms}}$$\n\n**相差 55%！** 以后看任何论文或厂商 Benchmark 报表，第一句就要问：**「你这张表里报的 TPOT/ITL，是 request-weighted 还是 token-weighted？」**",
      readTip: "左侧原文给出了一组非常实用的业务延迟体感锚点：聊天机器人 TTFT 宜 < 500 ms，代码补全需 < 100 ms，而离线日报生成 E2EL 跑 30 秒也没问题。",
      pitfall: "很多客户端压测脚本在计算 TPOT 时忘了给分母减 1，或者当 `max_tokens=1` 时发生除以 0 / 把 TTFT 混进 TPOT——遇到仅输出 1 个 Token 的分类任务，TPOT 是无定义的，只看 TTFT (= E2EL) 即可。"
    },
    {
      anchor: "Understanding mean, median, and P99 latency",
      title: "② 为什么只看 Mean（均值）会被骗？Mean / Median / P99 的线上分工",
      badge: "3B1B 第 2 步 · 分布与尾延迟",
      md: "LLM 推理的延迟分布从来不是对称正态分布，而是典型的**重尾右偏分布**（绝大多数请求很快，极少数撞上长 Prompt 排队、Prefill 抢占或显存换出的请求慢 10 倍）。\n\n用一个 100 条请求的极简算例感受差距：\n- 99 条请求 TTFT 都是 **$200\\text{ ms}$**；\n- 第 100 条撞上冷启动或长排队，TTFT 高达 **$10{,}200\\text{ ms}$（10.2 秒）**。\n\n三个统计量立刻分裂成三个世界：\n- **Median（P50 中位数）= $200\\text{ ms}$**：最抗离群值，准确反映「典型大多数用户」的体感；\n- **Mean（均值）= $300\\text{ ms}$**：被那 1 条慢请求生生拽高了 50%，既不代表普通人、又掩盖了最惨的 10 秒灾难；\n- **P99（99 分位）= $10{,}200\\text{ ms}$**：精准抓出最倒霉的 1% 用户的崩溃体验！\n\n在多步 **AI Agent** 场景里，P99 的破坏力还会被指数放大：如果一个 Agent 任务要串行调 20 次 LLM，每次有 1% 概率撞上 P99 慢请求，那么**整条任务链撞上至少一次慢请求的概率高达 $1 - 0.99^{20} \\approx \\mathbf{18.2\\%}$**——几乎每 5 个用户就有 1 个要踩雷！",
      readTip: "左侧原文还补充了 P90 / P95 的工程折中价值：当流量基数不大时，P99 容易受单次网络抖动噪声影响，团队常用 P95 作为告警与 SLO 门控指标。",
      pitfall: "压测报告里如果只写「平均 TTFT 250 ms」而绝口不提 P95/P99，大概率隐藏了严重的排队尖刺或 Prefill 阻塞问题。"
    },
    {
      anchor: "Throughput",
      title: "③ RPS 与 Input/Output TPS：为什么裸吞吐最容易在 Benchmark 里「刷分」？",
      badge: "3B1B 第 3 步 · 吞吐口径拆解",
      md: "延迟看单人体验，**Throughput（吞吐）**看一张 GPU 一秒钟能替你赚多少钱。原文区分了两大类、三个细分指标：\n\n1. **RPS（Requests per Second）**：单位时间完成的请求数。缺陷显而易见——回复 `\"Hi!\"` 和写一篇 2,000 字长文都算「1 个请求」，脱离输入/输出长度分布谈 RPS 毫无意义。\n2. **Input TPS（Prompt 处理吞吐）**：衡量 Prefill 消化能力，长文档摘要、代码库检索（RAG）最看重它。\n3. **Output TPS（Decode 生成吞吐）**：衡量解码产能，由于 Decode 每生成 1 个词都要过一次全模型前向，**每生成 1 个 Output Token 的真实硬件成本通常是 Input Token 的 $3\\times\\text{–}5\\times$**（这也是所有大模型 API 输出定价远高于输入的物理根源！）。\n\n#### 警惕 Benchmark「刷高 TPS」的 3 个经典手法（原文点名！）\n- **混报 Total TPS（Input + Output 打包）**：拿超长 Prompt 刷出几万 Input TPS，混在一起掩盖极低的 Output TPS；\n- **偷偷缩短 Prompt 长度**：降低 Prefill 工作量与 KV Cache 压力，让纸面 TPS 显得很漂亮；\n- **疯狂塞并发冲饱和点**：把并发堆到几百把 GPU 喂饱，吞吐曲线一路走高（直到过载掉头下跌），但此时排队延迟和单用户 TPOT 早已惨不忍睹！",
      readTip: "精读左侧原文加粗的警告：「always check whether TPS metrics refer to input, output, or a combined view」。看任何评测图先确认 Y 轴到底是 Output TPS、Total TPS 还是 Per-user TPS。",
      pitfall: "最容易混淆的两个 TPS：**System Output TPS（整张卡所有并发加起来的每秒总吐字，动辄 2,000+ tok/s）** vs **Per-user Output TPS（单条流速度 $= 1000/\text{TPOT}$，通常 30–100 tok/s）**。两者差着一个 Batch 倍数，切勿张冠李戴！"
    },
    {
      anchor: "Goodput",
      title: "④ Goodput（有效吞吐）：给吞吐套上 SLO 紧箍咒，终结「无效内卷」",
      badge: "Whole Game · 北极星指标",
      md: "如何彻底终结「为了冲高 TPS 把用户延迟拉爆」的病态优化？答案就是 **Goodput（有效吞吐）**——这一概念也是著名论文 *DistServe* 的核心灵魂。\n\n它的定义极其直白却威力无穷：\n$$\\text{Goodput} = \\frac{\\text{同时满足所有延迟 SLO（如 TTFT} \\le T_1 \\text{ 且 TPOT} \\le T_2\\text{）的完成请求数}}{\\text{统计时间窗口}}$$\n\n换句话说：**慢到超时的请求，不仅白烧了你的 GPU 电费和显存，在 Goodput 账本里贡献严格等于 0！**\n\n举个真实对比：\n- **配置 A（超大 Batch 刷分）**：单卡总 RPS = 40 req/s，但 P95 TTFT 飙到 1.8 s（SLO 要求 ≤ 0.5 s），90% 请求超时 → **Goodput 仅 4 req/s**；\n- **配置 B（合理并发 + Chunked Prefill）**：单卡总 RPS = 26 req/s，P95 TTFT = 0.35 s、TPOT = 32 ms，98% 达标 → **Goodput 高达 25.5 req/s**（真实可用产能是配置 A 的 **6 倍+**）！",
      readTip: "左侧原文的 Info 框清晰界定了 **SLO**（内部工程指标目标，如 95% TTFT < 200ms）与 **SLA**（对外签的商业违约协议）之间的包含关系。",
      pitfall: "定义 Goodput 时切忌只绑单一指标（例如只卡 TTFT 不卡 TPOT）——否则调度器会把所有算力优先给 Prefill 让首字飞快，却把后续 Decode 饿死成龟速。"
    },
    {
      anchor: "Latency vs. throughput tradeoffs",
      title: "⑤ 吞吐-延迟帕累托前沿：按业务挑指标，用系统旋钮把整条曲线往外推",
      badge: "Whole Game · 帕累托权衡与调优旋钮",
      md: "把整套指标收束到一张「吞吐 vs 延迟」坐标系里，你会看到整个推理优化学科的终极目标图景：\n\n1. **在同一套软硬件配置下（沿同一条曲线移动）**：\n   你只能在 **「省钱高吞吐（大 Batch、TPS/MW）」** 和 **「极致低延迟（小 Batch、高 Per-user TPS）」** 之间做权衡。最优工作点就是**曲线与水平 SLO 红线的交点**——那是你的最大 Goodput 点！\n2. **真正高明的推理优化（把整条曲线往右下角外推！）**：\n   原文在最后点名了 6 个系统级大旋钮：**DP（数据并行）、TP（张量并行）、EP（专家并行）、Batch Size、低精度量化（FP8/FP4）、PD 分离（Disaggregation）**。\n   - **纯调 Batch Size** 只是沿着旧曲线左右滑动；\n   - **上 FP8/FP4 量化、FlashAttention、Prefix Caching、PD 分离** 则是打破物理约束，把整条前沿曲线整体推向**「更低延迟 + 更高吞吐」的右下角**！\n\n牢记原文给出的 **5 类业务首要指标对照表**，上线评审直接查表定 SLO：\n- **实时对话**：先盯 **TTFT**，再盯 **TPOT/ITL**；\n- **长文流式输出**：**TPOT/ITL** + **E2EL**；\n- **Agent 多步工作流**：**E2EL**（下游工具必须等整段 JSON/代码吐完才能执行，首字快没用！）；\n- **离线大批量处理**：**总 TPS & 单 Token 成本**（不在乎单条延迟）；\n- **带 SLA 在线服务**：唯一真理 **Goodput**！",
      viz: {
        type: "svg",
        title: "吞吐-延迟帕累托前沿：Goodput 最优工作点与系统优化外推效应",
        sub: "向右调大 Batch 提升系统吞吐，但单用户延迟随之爬升；一旦冲破 SLO 红线即进入「废吞吐区」。",
        svg: `<svg viewBox="0 0 640 264" role="img" aria-label="LLM推理吞吐与延迟帕累托前沿曲线、SLO红线与Goodput最大点示意图">
  <defs>
    <marker id="hb-met-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-muted)"/>
    </marker>
    <marker id="hb-met-good" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>

  <rect x="68" y="24" width="530" height="72" fill="var(--gate-soft)" fill-opacity="0.55"/>
  <text x="588" y="42" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-b)">✕ 废吞吐区（超过 SLO 红线，不计入 Goodput）</text>

  <line x1="68" y1="214" x2="606" y2="214" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#hb-met-arr)"/>
  <line x1="68" y1="214" x2="68" y2="20" stroke="var(--fig-muted)" stroke-width="1.4" marker-end="url(#hb-met-arr)"/>
  <text x="598" y="234" text-anchor="end" font-size="11" fill="var(--fig-muted)">单卡系统总吞吐 Output TPS（调大 Batch →）</text>
  <text x="20" y="36" font-size="11" fill="var(--fig-muted)">单用户</text>
  <text x="20" y="50" font-size="11" fill="var(--fig-muted)">延迟</text>
  <text x="20" y="64" font-size="11" fill="var(--fig-muted)">TPOT</text>

  <line x1="68" y1="96" x2="598" y2="96" stroke="var(--fig-b)" stroke-width="1.6" stroke-dasharray="6 4"/>
  <text x="76" y="88" font-size="11" font-weight="600" fill="var(--fig-b)">业务延迟 SLO 上限（如 TPOT ≤ 40 ms）</text>

  <path d="M 96 184 Q 230 176 310 120 T 386 30" fill="none" stroke="var(--fig-a)" stroke-width="2.5"/>
  <text x="150" y="166" font-size="11" font-weight="600" fill="var(--fig-a)">基线配置前沿（BF16 + 合池）</text>

  <path d="M 118 198 Q 330 192 458 134 T 566 36" fill="none" stroke="var(--fig-good)" stroke-width="2.6"/>
  <text x="412" y="182" font-size="11" font-weight="600" fill="var(--fig-good)">优化后前沿（FP8 + 连续批 + PD分离）</text>

  <line x1="292" y1="138" x2="404" y2="156" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#hb-met-good)"/>
  <text x="348" y="136" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">系统优化外推</text>

  <circle cx="332" cy="96" r="5.5" fill="var(--fig-a)"/>
  <line x1="332" y1="96" x2="332" y2="214" stroke="var(--fig-a)" stroke-width="1.2" stroke-dasharray="3 3"/>
  <text x="332" y="230" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">基线最大 Goodput</text>

  <circle cx="496" cy="96" r="6" fill="var(--fig-good)"/>
  <line x1="496" y1="96" x2="496" y2="214" stroke="var(--fig-good)" stroke-width="1.2" stroke-dasharray="3 3"/>
  <text x="496" y="230" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">优化后最大 Goodput (↑)</text>

  <text x="80" y="204" font-size="11" fill="var(--fig-muted)">Batch=1（低延迟但 GPU 闲置）</text>
</svg>`,
        caption: "记住这条视觉心智：调 Batch 是「沿着蓝线滑行」，上量化/PD 分离/高质量内核是「把蓝线整体右移成绿线」，交点处就是最大 Goodput。"
      },
      readTip: "左侧最后两段把视角拉回了商业选择：Serverless API 替你藏起了这 6 个旋钮，省心但没法按自家 SLO 精细调校；自建可编程推理栈的价值就在于能把系统卡准在自家业务的帕累托最优交点上。",
      pitfall: "很多团队做 Agent 系统时错把聊天机器人的 SLO（极低 TTFT）照搬过去，牺牲大量吞吐去压首字延迟——其实在非人类直看的后台多步 Agent 里，首字快 200 ms 毫无意义，真正决定总耗时的是 **E2EL**！"
    }
  ],
  checks: [
    {
      q: "为什么在单条请求下 Average ITL 等于 TPOT，但在多条长短不一的请求混合压测时两者数值会相差很大？各自更适合用来评估什么？",
      a: "因为多请求聚合时，**Average TPOT 是按请求等权平均（Request-weighted）**，短请求和长请求权重相同，适合横向对比单次请求的平均服务体验；而 **Average ITL 是按 Token 总数加权平均（Token-weighted）**，长回复权重更大，更真实地反映系统整体的稳态流式吐字速度。"
    },
    {
      q: "假设一个后台多步 AI Agent 每次任务需要串行调用 15 次 LLM，而你把这套服务部署在「只看重 Mean TTFT、但 P99 延迟极差」的推理集群上，会发生什么？",
      a: "有两个致命后果：第一，Agent 必须拿到每一步完整输出才能触发工具调用，因此关注点应是 **E2EL** 而非 TTFT；第二，15 次串行调用会放大尾延迟风险（只要单步有 1% 概率撞上 P99，整条任务撞上至少一次慢响应的概率就放大到 $1 - 0.99^{15} \\approx 14\\%$），导致端到端任务频繁超时。"
    },
    {
      q: "为什么说在吞吐-延迟图上，「调大 Batch Size」和「开启 FP8 量化 + PD 分离」对帕累托曲线的影响有本质区别？",
      a: "调大 Batch Size 只是**沿着同一条既定的吞吐-延迟曲线向右上方滑动**（用更高延迟换更高吞吐，一旦越过 SLO 红线 Goodput 反而暴跌）；而 FP8 量化、FlashAttention、Prefix Caching 与 PD 分离改变了底层计算/带宽/干扰约束，能把**整条帕累托曲线向右下方整体外推**，在同等 SLO 红线下实打实抬高最大 Goodput。"
    }
  ]
});
