window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/prefix-caching.md", {
  title: "前缀缓存（Prefix Caching）：让 90% 的 Prefill 算力直接跳过，但差一个字节就全毁",
  enTitle: "Prefix caching",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 11,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型：Diátaxis · Prompt 命中率操作清单 (How-to)",
  modelWhy: "Prefix Caching 的物理原理极其简洁（因果注意力下前缀 KV 只取决于前面的 token），但线上能不能拿到 90% 收益全靠「避开一个字节破坏全链哈希」的工程纪律。用 OSTEP 拆机理 + How-to 清单防踩坑最实用。",
  tldr: "多轮对话、RAG 与 Agent 每次都在反复喂几千上万个完全相同的系统提示词与历史记录；**Prefix Caching 把这些前缀算好的 KV 块按前缀哈希留在显存里跨请求复用**，让新请求只算末尾变化的一小段，把 TTFT 与 Prefill 算力直接打掉 5–10 倍——但前提是**开头必须逐字节完全一致**。",
  crux: "一个 20 轮的 AI Agent 任务，输入输出比高达 100:1，每一轮都要把前面 15,000 个 token 重新跑一遍 Prefill——**怎么把「已经算过的前缀注意力状态」跨请求无损复用，同时避免 Prompt 写法里一个不起眼的动态时间戳把缓存命中率瞬间打回 0%？**",
  related: [
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 分页与前缀复用机制" },
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT 首字延迟拆解" },
    { href: "ch/13-serving.html", label: "第 13 章 · 前缀感知路由与集群服务" },
    { href: "ch/03-memory.html", label: "第 3 章 · 显存账本与 KV 容量估算" }
  ],
  glossary: [
    { en: "Prefix / Prompt / Context Caching", zh: "前缀 / 提示词 / 上下文缓存", hint: "同义词：跨请求复用输入开头相同 token 序列的 KV Cache" },
    { en: "Semantic Caching", zh: "语义缓存（对照概念）", hint: "把完整问答文本存库按相似度直接返回答案，与底层 KV 复用完全不同" },
    { en: "RadixAttention", zh: "基数树注意力缓存", hint: "SGLang 采用的树状前缀索引，默认按 1 token 细粒度匹配复用" },
    { en: "Deterministic Serialization", zh: "确定性序列化", hint: "保证 JSON 键顺序、空格、格式每次拼装完全一致，避免无谓缓存击穿" },
    { en: "Feature Composition", zh: "特性组合兼容性", hint: "前缀缓存与投机解码、VLM 图像编码、量化 KV、滑动窗口共存时的状态管理" }
  ],
  heroViz: {
    type: "sliders",
    title: "动手试算 · Prefix Caching 算力节省、TTFT 压缩与显存账本",
    sub: "拖动总输入长度、共享前缀占比与线上命中率，实时查看 Prefill 节省倍数、首字延迟缩短以及驻留前缀吃掉多少 HBM。",
    controls: [
      { id: "totalLen", label: "总输入长度 L", min: 1024, max: 65536, step: 1024, value: 16384, unit: "tok" },
      { id: "prefixPct", label: "共享前缀占比", min: 0, max: 95, step: 5, value: 80, unit: "%" },
      { id: "hitRate", label: "缓存命中率", min: 0, max: 100, step: 5, value: 85, unit: "%" },
      {
        id: "kvKb",
        label: "单 token KV 大小",
        value: 128,
        options: [
          { value: 128, label: "128 KB/tok (Llama-3-8B GQA FP16)" },
          { value: 320, label: "320 KB/tok (Llama-3-70B GQA FP16)" },
          { value: 512, label: "512 KB/tok (大上下文常规模型)" }
        ]
      }
    ],
    compute: function (v) {
      var L = v.totalLen;
      var pRatio = v.prefixPct / 100;
      var hit = v.hitRate / 100;
      var Lp = Math.round(L * pRatio);
      var Ls = Math.max(1, L - Lp);
      var skipped = Math.round(Lp * hit);
      var effPrefill = Math.max(1, L - skipped);
      var flopsSavedPct = (skipped / L) * 100;
      var hitSpeedup = L / Ls;
      var avgSpeedup = L / effPrefill;
      /* 简化 TTFT 量级模型：固定调度开销 20ms + 0.045ms/tok 线性 + 极小二次项 */
      var baseTtft = 20 + 0.045 * L + 0.0000004 * L * L;
      var hitTtft = 20 + 0.045 * Ls + 0.0000004 * Ls * L;
      var avgTtft = hit * hitTtft + (1 - hit) * baseTtft;
      var ttftDropPct = ((baseTtft - avgTtft) / baseTtft) * 100;
      var memGb = (Lp * v.kvKb) / (1024 * 1024);

      var barMaxW = 460;
      var prefW = Math.round(barMaxW * pRatio);
      var sufW = Math.max(8, barMaxW - prefW);
      var hitW = Math.round(barMaxW * (skipped / L));
      var remW = Math.max(8, barMaxW - hitW);

      var svg =
        '<svg viewBox="0 0 640 132" role="img" aria-label="无前缀缓存与开启前缀缓存的Prefill计算量对比条形图">' +
        '<text x="16" y="24" font-size="11.5" font-weight="600" fill="var(--fig-muted)">无缓存每次 Prefill</text>' +
        '<rect x="148" y="10" width="' + barMaxW + '" height="22" rx="4" fill="var(--fig-bad)"/>' +
        '<text x="' + (148 + barMaxW / 2) + '" y="25" text-anchor="middle" font-size="11" fill="var(--surface)">全量重算 ' + L + ' tokens（约 ' + Math.round(baseTtft) + ' ms）</text>' +
        '<text x="16" y="62" font-size="11.5" font-weight="600" fill="var(--fig-good)">命中时实际 Prefill</text>' +
        '<rect x="148" y="48" width="' + Math.max(0, prefW) + '" height="22" rx="4" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-dasharray="4 2"/>' +
        (prefW > 90 ? '<text x="' + (148 + prefW / 2) + '" y="63" text-anchor="middle" font-size="11" fill="var(--fig-good)">跳过 ' + Lp + ' tok</text>' : '') +
        '<rect x="' + (148 + prefW) + '" y="48" width="' + sufW + '" height="22" rx="4" fill="var(--fig-a)"/>' +
        (sufW > 70 ? '<text x="' + (148 + prefW + sufW / 2) + '" y="63" text-anchor="middle" font-size="11" fill="var(--surface)">仅算 ' + Ls + '</text>' : '') +
        '<text x="16" y="100" font-size="11.5" font-weight="600" fill="var(--fig-ink)">期望平均计算量</text>' +
        '<rect x="148" y="86" width="' + Math.max(0, hitW) + '" height="22" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-dasharray="3 2"/>' +
        '<rect x="' + (148 + hitW) + '" y="86" width="' + remW + '" height="22" rx="4" fill="var(--fig-c)"/>' +
        '<text x="' + (148 + barMaxW / 2) + '" y="124" text-anchor="middle" font-size="11" fill="var(--fig-muted)">命中率 ' + v.hitRate + '% 下，期望每请求仅需预填充 ' + effPrefill + ' / ' + L + ' tokens</text>' +
        '</svg>';

      var verdict;
      if (flopsSavedPct >= 60) {
        verdict = "**黄金收益区**：综合省下 **" + flopsSavedPct.toFixed(0) + "%** 的 Prefill 算力，期望首字提速 **" + avgSpeedup.toFixed(2) + "×**；只需确保多副本集群挂上 Prefix-aware 路由保住这 " + v.hitRate + "% 的命中率。";
      } else if (flopsSavedPct >= 25) {
        verdict = "收益可观：综合节省约 " + flopsSavedPct.toFixed(0) + "% Prefill 算力。检查是否把动态字段（如时间戳/UUID）塞进了共享前缀里，把命中率再往上拉 20% 往往只需改三行 Prompt 拼装代码。";
      } else {
        verdict = "当前综合节省偏低（仅 " + flopsSavedPct.toFixed(0) + "%）：要么共享前缀太短，要么命中率被路由打偏或前缀抖动击穿；请优先审计业务 Prompt 头部稳定性。";
      }

      return {
        svg: svg,
        metrics: [
          { label: "期望 Prefill 算力节省", value: flopsSavedPct.toFixed(1) + "%", tone: flopsSavedPct >= 50 ? "good" : flopsSavedPct >= 20 ? "warn" : "bad" },
          { label: "期望 TTFT 缩短", value: "-" + ttftDropPct.toFixed(1) + "% (" + Math.round(avgTtft) + " ms)", tone: ttftDropPct >= 45 ? "good" : "accent" },
          { label: "命中时峰值提速", value: hitSpeedup.toFixed(1) + "×", tone: "accent" },
          { label: "单份前缀驻留 HBM", value: memGb.toFixed(2) + " GiB", tone: memGb > 8 ? "warn" : "c" }
        ],
        bars: [
          { label: "Prefill 计算节省比例", pct: flopsSavedPct, text: flopsSavedPct.toFixed(0) + "%", tone: "good" },
          { label: "综合 TTFT 压降幅度", pct: Math.max(0, ttftDropPct), text: "-" + ttftDropPct.toFixed(0) + "%", tone: "accent" }
        ],
        verdict: verdict
      };
    },
    caption: "注意两笔反向账：前缀越长、命中率越高，TTFT 降得越爽；但每份不同的共享前缀都会长期占住一块 HBM，高租户数下需配合 LRU 淘汰或 KV Offloading。"
  },
  sections: [
    {
      anchor: "How does prefix caching work?",
      title: "破案原理：为什么前缀 KV 可以复用，而「差一个空格」就全盘作废？",
      badge: "OSTEP 破案 · 因果前缀不变性",
      md: "Prefix Caching 能成立，全靠 Decoder-only Transformer 里那把**因果注意力遮罩（Causal Attention Mask）**：\n\n- 位置 $i$ 的 Key 和 Value 向量，**只依赖 token $1 \\dots i$**，完全看不到它后面的 token $i+1 \\dots L$！\n- 因此，只要两条请求的**前 $P$ 个 token 逐一完全相同**，它们在每一层算出来的这 $P$ 个位置上的 K/V 矩阵在数学上就**比特级一模一样**。引擎只需从缓存里直接挂接这 $P$ 个 token 的物理 KV 块，仅对剩下的后缀 $L - P$ 个 token 跑一次短 Prefill 即可。\n\n对照左侧原文的 3 条 Prompt 例子，立刻区分 **Prefix Caching** 与 **Semantic Caching（语义缓存）**：\n\n| 对比项 | Prompt 2 vs Prompt 1 | Prompt 3 vs Prompt 1 |\n|---|---|---|\n| **文本** | `Summarize this incident report in` + `three bullet points.` | `Write a one-paragraph summary of this incident report.` |\n| **语义相似度** | 要求格式不同 | 语义几乎完全一致！ |\n| **Prefix Caching 命中？** | **命中前 5 个词！** 复用其 KV，只重算末尾 3 个词 | **0% 命中！** 第 1 个 token 就分叉，后续所有 KV 依赖前面位置全变了 |\n| **核心差异** | Prefix Caching 复用的是**底层注意力中间态**（哪怕最后问的问题截然不同也能省算力）；Semantic Caching 则是**直接查数据库返回旧回答** |\n\n原文紧接着用两个生产高频场景把收益放到最大：\n1. **静态系统提示词（System Prompt）**：成千上万用户共用同一份几千字的人设、规则与 Tool Schema，算一次，全服白嫖。\n2. **滚动增长的多轮对话（Chat History）**：如果不缓存前缀，一场 $N$ 轮对话每轮增加 $t$ 个 token，总 Prefill 计算量按等差数列累加为 $t + 2t + \\dots + Nt = \\mathbf{O(N^2)}$！开启 Prefix Caching 后每轮只算本轮新消息，总计算量断崖降到 $\\mathbf{O(N)}$。",
      readTip: "精读左侧 `Reusing a growing chat history` 里的 checkout API 两轮对话示例：留意最后一句的三个前提条件——**缓存尚未被淘汰、请求被路由到同一节点、历史消息序列化方式一字不差**。",
      pitfall: "很多团队在多轮对话里顺手做了「滑动窗口截断旧消息」：一旦删掉最早的第 1 轮对话，**整段对话的开头就变了**，后面 10 轮原本在缓存里的 KV 会瞬间 100% 全部失效！"
    },
    {
      anchor: "What is the difference between KV caching and prefix caching?",
      title: "一表划清：KV Caching（单请求纵向复用）vs Prefix Caching（跨请求横向复用）",
      badge: "概念辨析 · 防混淆",
      md: "新人最容易把这两个词混着用，其实它们是同一块物理显存的**两个正交复用维度**：\n\n| 维度 | **KV Caching（狭义 KV 缓存）** | **Prefix Caching（前缀缓存）** |\n|---|---|---|\n| **复用范围** | **单条请求内部**（第 $t$ 步复用前 $t-1$ 步） | **跨多条请求**（新请求复用旧请求的公共开头） |\n| **生命周期** | 请求一结束通常立刻销毁释放 | 请求结束后 KV 块**仍留在缓存池里**（按 LRU 淘汰），等待下一条命中的请求 |\n| **加速哪个阶段？** | **Decode（逐字生成阶段）** | **Prefill（首字预填充阶段）** |\n| **主要拉动什么指标？** | 把每步 Decode 从 $O(L^2)$ 降到 $O(L)$，保住 **TPOT / ITL** | 跳过重复前缀计算，狂降 **TTFT** 与 **Prefill GPU 算力成本** |\n| **依赖的数据结构** | 序列私有的 Block Table | 块内容前缀哈希表（vLLM）或 Radix Tree 基数树（SGLang） |\n\n记住一句话：**KV Caching 救的是同一条对话里「第 100 个字别重算前 99 个字」；Prefix Caching 救的是「第 2 位用户（或第 2 轮对话）别重算第 1 位已经算过的开头 5000 字」。**",
      readTip: "左侧这节很短，但它把「单请求 vs 跨请求」的切分说得极其干脆，适合直接背成面试标准答法。",
      pitfall: "别把 Prefix Caching 当成独立于 KV Cache 的另一套内存：在 vLLM/SGLang/MAX 里，**被缓存的前缀物理块就住在同一个 PagedAttention KV 块池里**——只是请求结束后没立刻清空内容，而是挂在空闲复用队列里，显存紧张时随时可被淘汰回收。"
    },
    {
      anchor: "How to structure prompts for maximum cache hits",
      title: "工程生死线：怎么写 Prompt 才能稳拿 90%+ 命中率？",
      badge: "Diátaxis How-to · 避坑清单",
      md: "因为缓存匹配是**严格从第 0 个 token 开始的块链哈希（前一块哈希参与下一块哈希计算）**，所以只要前缀最前面动了一个字符，后面几万 token 就会像多米诺骨牌一样全线失效。\n\n把左侧原文的 5 条最佳实践落成上线前必查清单：\n1. **静前动后（Front-load static content）**：绝对顺序固定为 `System Prompt → 稳定工具定义 / 少样本示例 → 共享长文档（RAG 公共底稿）→ 对话历史 → 本轮动态变量与用户输入`。\n2. **禁止把动态变量放进头部**：千万不要在 System Prompt 第一行写 `Current time: 2026-12-05 14:02:05` 或 `Request-ID: uuid`！把精确到秒的时间戳挪到最后一条 User 消息里（或者如果真需要日期，只保留按天不变的日期）。\n3. **JSON 与工具列表确定性序列化（Deterministic serialization）**：Python/Go 的 map 遍历顺序若不排序，每次生成 `tools` JSON 时字段顺序微调，逻辑完全等价却会把前缀缓存打成 0% 命中——务必开启 `sort_keys=True`！\n4. **聚合同前缀流量（Batch / Route similar requests）**：多租户或多 Agent 场景下，让共享同一大文档或人设的请求尽量落在相近时间窗口和同一推理副本上，减少 LRU 互相挤出。\n5. **把 Prefix Cache Hit Rate 当成核心 SLA 指标监控**：很多代码改动（例如给系统提示词加个调试字段）不会报任何错，只会悄悄让你的延迟翻三倍、账单暴涨——必须按业务线单独监控命中率。",
      viz: {
        type: "svg",
        title: "反面教材 vs 正确写法：1 个时间戳如何瞬间击穿 8,000 token 前缀缓存",
        sub: "每个 KV 块的哈希链依赖前面全部 token；头部哪怕改动 1 个字符，整条块链全线失效。",
        svg: `<svg viewBox="0 0 640 226" role="img" aria-label="动态时间戳放在Prompt头部导致全量缓存击穿与移到尾部实现高命中的对比图">
  <rect x="16" y="14" width="608" height="94" rx="9" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <text x="30" y="36" font-size="12" font-weight="600" fill="var(--fig-bad)">✕ 错误写法：把动态时间戳 / Request ID 放在 System Prompt 开头</text>
  <rect x="30" y="48" width="112" height="32" rx="5" fill="var(--fig-bad)"/>
  <text x="86" y="68" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">B0: 14:02:05 变!</text>
  <rect x="150" y="48" width="146" height="32" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-dasharray="4 2"/>
  <text x="223" y="68" text-anchor="middle" font-size="11" fill="var(--fig-bad)">B1: System (哈希全废)</text>
  <rect x="304" y="48" width="146" height="32" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-dasharray="4 2"/>
  <text x="377" y="68" text-anchor="middle" font-size="11" fill="var(--fig-bad)">B2: Tools (哈希全废)</text>
  <rect x="458" y="48" width="150" height="32" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-dasharray="4 2"/>
  <text x="533" y="68" text-anchor="middle" font-size="11" fill="var(--fig-bad)">B3: User (全量重算!)</text>
  <text x="30" y="98" font-size="11" fill="var(--fig-bad)">结果：0% 缓存命中，每条请求被迫重算全部 8,000 tokens 的 Prefill！</text>

  <rect x="16" y="120" width="608" height="94" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="30" y="142" font-size="12" font-weight="600" fill="var(--fig-good)">✓ 正确写法：稳定内容全部前置 + 确定性 JSON 排序 + 动态内容压到末尾</text>
  <rect x="30" y="154" width="146" height="32" rx="5" fill="var(--fig-good)"/>
  <text x="103" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">B0: System (HIT)</text>
  <rect x="184" y="154" width="146" height="32" rx="5" fill="var(--fig-good)"/>
  <text x="257" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">B1: Tools (HIT)</text>
  <rect x="338" y="154" width="140" height="32" rx="5" fill="var(--fig-good)"/>
  <text x="408" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">B2: History (HIT)</text>
  <rect x="486" y="154" width="122" height="32" rx="5" fill="var(--fig-a)"/>
  <text x="547" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">B3: 时间+新问</text>
  <text x="30" y="204" font-size="11" fill="var(--fig-good)">结果：B0–B2 直接零拷贝复用，仅需对末尾 B3 跑 Prefill，TTFT 与算力直降 80%+！</text>
</svg>`,
        caption: "Manus 等顶级 Agent 工程博客都把「围绕 KV Cache 命中率设计上下文」列为第一铁律：千万别手抖往系统提示词开头插秒级时间或随机工具顺序。"
      },
      readTip: "这五条虽然朴素，但在真实业务排查里 80% 的「开了前缀缓存但没效果」都直接死在**动态时间戳**和**未排序 JSON 字典**这两条上。",
      pitfall: "注意聊天模板（Chat Template）隐形杀手：部分框架升级 tokenizer 版本后默认模板多了一个换行符或改变默认系统时间占位符，上线前务必打印实际拼装好的 `token_ids` 前 64 位核对一致性！"
    },
    {
      anchor: "Adoption and performance gains",
      title: "真实账单收益与三大引擎粒度对照：固定块哈希 vs Radix Tree",
      badge: "引擎落地 · 指标与配置",
      md: "原文给出了极具冲击力的工业界实证数字：\n- **Anthropic Claude Sonnet**：Prompt Caching 最高带来 **90% 成本下降**与 **85% 延迟下降**；\n- **Google Gemini**：对命中的缓存 token 单独打折，并按驻留存储计费；\n- **AI Agent 极端收益**：很多编码/研究 Agent 的输入输出 token 比高达 **100:1**（每调用一次工具都要回传几万字上下文、只输出 100 字下一步动作），此时 Prefill 占掉 95%+ 算力，Prefix Caching 几乎是生死线级别的必选项。\n\n在自托管开源引擎里，**vLLM、SGLang、MAX 如今都默认开启 Prefix Caching**，真正的差异在于**匹配粒度与数据结构**：\n\n| 引擎 | 底层结构 | 匹配粒度参数 | 关闭方式（仅测基线用） | 工程特点 |\n|---|---|---|---|---|\n| **vLLM** | PagedAttention 块哈希表 | `--block-size 16` | `--no-enable-prefix-caching` | 凑满 16 token 整数倍块才可命中，开销低、易与分页显存统一 |\n| **MAX** | 大页块缓存 | `--kv-cache-page-size 256`（须为 128 倍数） | `--no-enable-prefix-caching` | 页更大、连续访存快，但短于 256 token 的共享前缀无法命中 |\n| **SGLang** | **RadixAttention**（基数树） | `--page-size 1`（默认 **token 级**！） | `--disable-radix-cache` | 任意长度前缀都能 100% 精准匹配，且天然支持树状多分支 Agent 共享 |",
      readTip: "留意原文的 Note 提醒：关掉 Prefix Caching 几乎永远不是优化手段，只用于做 A/B 压测时建立「无缓存基线」。",
      pitfall: "使用 MAX 或大 `--block-size` 配置时，如果共享前缀刚好是 250 token（差 6 个 token 凑满 256 页），整页都无法复用；此时把固定系统提示词微调或对齐到页大小的整数倍，能白捡一整个块的命中！"
    },
    {
      anchor: "Limitations",
      title: "失效边界：显存爆仓、多副本打偏，以及容易踩雷的「特性组合冲突」",
      badge: "OSTEP 破案 · 失效边界",
      md: "Prefix Caching 绝不是零代价的免费午餐，原文最后一段精准点出了**生产上最容易撞的三块暗礁**：\n\n1. **有限 HBM 的容量上限**：每个不同用户或不同文档的缓存前缀都在吃显存（16K 上下文在 Llama-3-70B 上一份就要 **~5 GiB**！）。并发租户一多，热缓存会迅速互相挤爆，必须配合 **LRU 淘汰** 或下一篇的 **KV Cache Offloading（分级卸载到主机内存/SSD）**。\n2. **多副本集群的路由失配**：如果你启了 8 个模型副本却用传统轮询（Round-Robin）负载均衡，第 1 轮对话打到副本 1，第 2 轮被打到副本 2——**命中率直接暴跌为 $1/8$**！必须配合 **Prefix-aware / KV-aware Routing**（见 `inference-routing.md`）。\n3. **前沿特性的组合复杂度（Feature Composition）**：原文特意提醒，纯 Full-Attention 单模型做前缀缓存很简单，但一旦叠加下面这些现代特性，缓存管理器就得同时维护多套异构状态：\n   - **投机解码（Speculative Decoding）**：要同时对齐 Draft 模型和 Target 模型两份 KV 缓存；\n   - **视觉多模态（VLM）**：除了文本 KV，还要缓存并复用图像编码器特征；\n   - **量化 KV Cache**：要随块保存每组量化缩放因子（scale metadata）；\n   - **混合 / 滑动窗口注意力（Sliding-Window / Hybrid Attention，如 Gemma / Mamba 混合模型）**：老 token 超出滑动窗口就被截断或压缩进循环状态，不能简单照搬纯注意力前缀块复用！",
      readTip: "最后一段关于 *feature composition* 和 *per-workload hit rate* 的洞见非常前沿——生产监控千万别只看全集群一个总命中率均值，否则高频健康业务会掩盖掉某个 Agent 业务 0% 命中的事故。",
      pitfall: "开启混合架构模型（如含 Sliding Window 或线性注意力层的模型）+ Prefix Caching 时，务必查看所用引擎版本的兼容矩阵并做数值一致性回归测试，切勿默认假设全部层都能安全复用。"
    }
  ],
  checks: [
    {
      q: "为什么两条语义几乎一模一样的 Prompt（`Summarize this report...` vs `Write a summary of this report...`）在 Prefix Caching 里命中率是 0%？",
      a: "因为 Prefix Caching 复用的是 Transformer 因果注意力算出的底层 K/V 向量，而位置 $i$ 的 K/V 严格依赖第 $1 \\dots i$ 个 token 的精确排列；第 1 个 token 就不同，后续所有位置的注意力分布和 K/V 都彻底改变，因此必须要求从开头起逐 token 精确匹配。"
    },
    {
      q: "一个 10 轮多轮对话 Agent 在没有 Prefix Caching 和开启 Prefix Caching 时，总 Prefill 计算量随轮次 $N$ 分别呈什么阶增长？",
      a: "没有 Prefix Caching 时每轮都要重算全部历史，总计算量呈等差数列累加即 $O(N^2)$；开启 Prefix Caching 且前缀稳定命中后，每轮只预填充新增的一轮消息，总计算量降至 $O(N)$。"
    },
    {
      q: "线上原本单卡 90% 的 Prefix Cache 命中率，在扩容到 8 张独立副本卡后突然掉到 12%，最可能是什么原因？怎么修？",
      a: "最常见原因是前端网关还在用随机或轮询（Round-Robin）负载均衡，导致同一会话或同一系统前缀被分散打到不同副本，每台机器只存了一小部分前缀。解法是引入 **Prefix-aware / KV-aware Routing**（或共享分布式 KV 缓存层如 Mooncake / LMCache）。"
    }
  ]
});
