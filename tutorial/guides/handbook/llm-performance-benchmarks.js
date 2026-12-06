window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/llm-performance-benchmarks.md", {
  title: "拆穿「5000 tok/s」压测榜单：如何设计可复现的 LLM 性能基准",
  enTitle: "LLM performance benchmarks",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 13,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "副模型 · Diátaxis 工具与压测模板",
  modelWhy: "公开榜单上的「5000 tok/s」就像一份只贴了总分却不贴考卷的成绩单。用 Whole Game 先把这份失真榜单摆上手术台，再一层层剥开隐藏的控制变量，你会立刻建立起工程师审视和设计基准测试的 X 光眼。",
  tldr: String.raw`脱离上下文的「$5{,}000\text{ tok/s}$」几乎毫无意义：质量榜（MMLU/HumanEval）测不了线上速度，公开性能榜也永远对不上你的真实输入/输出长度、并发度、缓存复用与硬件环境。一份可信的 LLM 性能压测必须**同时锁死模型与精度、硬件、服务端配置、客户端负载分布四组变量**，并在 **Goodput（满足 TTFT/ITL/P99 SLO 下的有效吞吐）、单位成本与 GPU 利用率**之间完整交代权衡。`,
  crux: String.raw`**开局诊断书**：某厂商海报宣称「某推理框架跑出 **5,120 tok/s**、每百万 Token 仅 **$0.14**」。别急着签采购单——试着在下方核查台逐项勾选还原真实生产条件，看看这颗漂亮数字的水分是怎么一层层被挤干的。`,
  related: [
    { href: "ch/04-latency-metrics.html", label: "第 4 章 · TTFT / TPOT / P99 与 Goodput" },
    { href: "ch/13-serving.html", label: "第 13 章 · 容量规划与单位 Token 成本" },
    { href: "ch/02-roofline.html", label: "第 2 章 · 用 Roofline 校验实测上限" }
  ],
  glossary: [
    { en: "Quality Benchmark", zh: "质量/能力基准", hint: "测模型有多聪明（如 MMLU、GSM8K、HumanEval、TruthfulQA），不反映推理速度和成本" },
    { en: "Performance Benchmark", zh: "性能基准测试", hint: "测推理系统跑得多快多省（吞吐、TTFT/ITL/P99、每百万 token 成本、GPU 利用率）" },
    { en: "Goodput", zh: "达标有效吞吐", hint: "仅统计同时满足 TTFT 与 ITL/P99 延迟 SLO 门限的请求吞吐，剔除无限排队刷出来的死吞吐" },
    { en: "ISL / OSL", zh: "输入 / 输出序列长度", hint: "Input/Output Sequence Length；长度分布微小变化即可剧烈改变 KV 占用与吞吐结果" },
    { en: "Perceived tokens/sec", zh: "用户感知吐字速率", hint: "流式输出场景下终端用户肉眼感受到的每秒出字速度，区别于集群总聚合输出吞吐" },
    { en: "GenAI-Perf / LLMPerf", zh: "专用 LLM 压测工具", hint: "专门测量 TTFT、ITL 与流式吞吐的基准工具，注意不同工具内部指标口径仍有差异" }
  ],
  heroViz: {
    type: "scoreboard",
    title: "压测可信度剥洋葱台：拆穿「5,120 tok/s」营销榜单",
    sub: "逐项勾选控制变量，把一张只挑最好看口径的营销成绩单，还原为可指导生产容量规划的真实 Goodput 报告。",
    layers: [
      {
        id: "fixLen",
        label: "① 固定真实 ISL / OSL 分布",
        desc: "从超短刷榜样本 (64/32) 换成业务真实分布 (输入 2048 / 输出 512)，暴露真实 KV 压力",
        on: false
      },
      {
        id: "goodput",
        label: "② 施加 Goodput SLO 门限",
        desc: "限制并发直到 P99 TTFT ≤ 500 ms 且 ITL 达标，剔除靠 5 秒大队列堆出的虚高吞吐",
        on: false
      },
      {
        id: "noFakeCache",
        label: "③ 消除重复 Prompt 假缓存",
        desc: "禁用完全相同的 Prompt 循环轰炸，按线上真实前缀复用率发压，挤掉虚假 Prefix Cache 水分",
        on: false
      },
      {
        id: "sameHw",
        label: "④ 对齐生产同卡、同量化精度与预热",
        desc: "统一成生产实装 GPU、同等 FP16/FP8 精度、写清框架版本并剔除冷启动预热抖动",
        on: false
      },
      {
        id: "perceived",
        label: "⑤ 补齐感知速率、利用率与全链路成本",
        desc: "同时汇报总聚合吞吐、单用户流式感知 tok/s、GPU 利用率与统一口径的 $/1M tokens",
        on: false
      }
    ],
    compute: function (s) {
      var tps = 5120;
      var cost = 0.14;
      var p99 = 4800;
      var cred = 15;
      var missing = [];

      if (s.fixLen) {
        tps *= 0.54;
        cost *= 1.85;
        cred += 20;
      } else {
        missing.push("短序列刷榜（未对齐真实 ISL/OSL）");
      }

      if (s.goodput) {
        tps *= 0.62;
        cost *= 1.55;
        p99 = s.fixLen ? 340 : 210;
        cred += 25;
      } else {
        missing.push("无 SLO 约束（靠长队列刷死吞吐）");
      }

      if (s.noFakeCache) {
        tps *= 0.72;
        cost *= 1.38;
        cred += 20;
      } else {
        missing.push("重复 Prompt 假 Prefix Cache 命中");
      }

      if (s.sameHw) {
        tps *= 0.78;
        cost *= 1.25;
        cred += 12;
      } else {
        missing.push("异构高端卡 / 激进量化口径错配");
      }

      if (s.perceived) {
        cred += 8;
      } else {
        missing.push("缺失单用户感知速率与利用率对照");
      }

      var realRatio = (tps / 5120) * 100;
      var verdict;
      if (cred === 100) {
        verdict = "**挤干全部水分，得到可信生产基准！** 最初海报上的 5,120 tok/s 还原为 **" + Math.round(tps) + " tok/s 真实 Goodput**（仅为标称值的 " + realRatio.toFixed(0) + "%），P99 TTFT 稳定在 **" + p99 + " ms**，真实单位成本 **$" + cost.toFixed(2) + " / 1M tokens**——拿着这份数据去做机器预算才不会线上翻车。";
      } else if (cred >= 60) {
        verdict = "**已剥开大半猫腻（可信度 " + cred + "%）**，但仍残留 **" + missing.length + " 处盲区**：" + missing.join("；") + "。继续勾选剩余控制项，看数字如何进一步收敛。";
      } else {
        verdict = "**高危营销失真区间（可信度仅 " + cred + "%）！** 当前标称吞吐 **" + Math.round(tps) + " tok/s** 隐藏了以下水分：" + missing.join("；") + "。直接照这个数字算线上需要几张 GPU，上线当天就会触发 P99 雪崩。";
      }

      return {
        metrics: [
          { label: "当前口径吞吐", value: Math.round(tps).toLocaleString() + " tok/s", tone: cred >= 80 ? "good" : "warn" },
          { label: "P99 TTFT", value: s.goodput ? (p99 + " ms（达标）") : (p99 + " ms（隐藏爆表）"), tone: s.goodput ? "good" : "bad" },
          { label: "估算成本 / 1M tok", value: "$" + cost.toFixed(2), tone: cred >= 80 ? "accent" : "warn" },
          { label: "报告可信度", value: cred + "%", tone: cred === 100 ? "good" : cred >= 60 ? "warn" : "bad" }
        ],
        bars: [
          { label: "剩余真实有效吞吐占比", pct: realRatio, text: realRatio.toFixed(0) + "% (相对标称 5,120)", tone: "accent" },
          { label: "延迟 SLO 可控度", pct: s.goodput ? 94 : 18, text: s.goodput ? "Goodput 达标" : "未控尾延迟", tone: s.goodput ? "good" : "bad" },
          { label: "压测报告可复现可信度", pct: cred, text: cred + "%", tone: cred === 100 ? "good" : cred >= 60 ? "warn" : "bad" }
        ],
        verdict: verdict
      };
    },
    caption: "压测造假通常不需要改代码，只需偷偷挑短输入、不卡 P99、循环发同一条 Prompt、再换个量化精度，就能把纸面吞吐凭空放大 5 倍以上。"
  },
  sections: [
    {
      anchor: "What are LLM benchmarks",
      title: "洋葱第 1 层：质量榜 (MMLU/HumanEval) ≠ 性能榜，别拿智商表买单吞吐",
      badge: "剥洋葱第 1 层 · 分清目标",
      md: String.raw`大家日常刷到的各种「大模型天梯榜（Leaderboards）」，其实混杂着两类截然不同的测试：

| 维度 | 质量基准（Quality Benchmarks） | 性能基准（Performance Benchmarks） |
| :--- | :--- | :--- |
| **回答的问题** | 模型答得准不准、推理强不强？ | 系统跑得快不快、抗不抗压、贵不贵？ |
| **代表测试/指标** | MMLU、GSM8K、HumanEval、TruthfulQA | 吞吐（tok/s）、TTFT、中位与 P99 延迟、每百万 Token 成本、GPU 利用率 |
| **线上失配风险** | 榜一模型如果 TTFT 3 秒或单价超预算，上线照样不可用 | 跑得飞快的模型若答非所问，业务同样无意义 |

原文开篇就给出一个具体生产约束例子：**要求输出吞吐达到 ` + "`120 tokens/second`" + String.raw` 的同时把端到端延迟压在 ` + "`300 ms`" + String.raw` 以内**。没有任何公开排行榜能替你回答「哪套模型 + 框架 + 硬件组合能同时卡进这两个数字」，你必须自己跑定制性能基准。`,
      readTip: "读左文开篇两节时记住核心立场：质量榜用来缩圈候选模型，性能压测用来在「质量、速度、成本」三角里做最终工程拍板。",
      pitfall: "上线前千万别只跑性能压测而忘了复测质量！当你为了压测吞吐开了 FP8/INT4 量化或激进的投机解码/KV 压缩后，必须用业务抽样质量集二次确认没有掉智商。"
    },
    {
      anchor: "When you should run performance benchmarks",
      title: "洋葱第 2 层：5 类必须自建压测的工程决策点",
      badge: "剥洋葱第 2 层 · 何时必测",
      md: String.raw`自定义性能压测不是为了写 PPT，而是为了给下面 **5 类真金白银的架构决策** 提供可复现证据：

1. **模型选型对比**：在两个质量接近的候选模型（例如 Dense 70B vs 稀疏 MoE）之间，实测自己业务长度分布下的延迟与每百万 Token 成本。
2. **推理框架横评**：对比 **vLLM、SGLang、MAX、TensorRT-LLM、TGI** 在同一张卡和同一批请求下的真实表现，而不是听信各自官方博客的 cherry-pick 跑分。
3. **基础设施迁移评估**：从 ` + "`A10G`" + String.raw` 升到 ` + "`H100`" + String.raw`，或从本地机房迁到云端实例前，验证单位美元吞吐（tok/s/$）是否真的划算。
4. **验收优化开关的真实收益**：任何新上的系统优化——**投机解码、Prefix Caching、PD 分离、KV Offloading**——都必须在同一套回放集上做 Before/After 对照（前面《PD 分离》就展示过：配不好反而掉 20–30%）。
5. **上线前容量压测（Scaling）**：按预期峰值 QPS 和并发度摸出系统的吞吐拐点与 P99 崩溃悬崖，反推出需要准备几组副本和何时触发自动扩缩容。`,
      readTip: "左文这 5 条正好可以当成团队的「压测立项准入清单」——凡涉及换模型、换引擎、换卡、开新优化或大促扩容，一律拿证据说话。",
      pitfall: "测优化收益时最常见的失误是一次性同时打开 4 个开关（量化 + Prefix Cache + Chunked Prefill + 换新版本引擎），结果延迟变慢了根本分不清是谁拖的后腿；务必一次只改一个变量做对照实验。"
    },
    {
      anchor: "When benchmarks don’t help",
      title: "洋葱第 3 层：公开榜单失效的 5 大陷阱（为什么别人的 5000 tok/s 搬不到你线上）",
      badge: "剥洋葱第 3 层 · 识别失真",
      md: String.raw`看到别人博客里耀眼的压测曲线，先用这 **5 把照妖镜** 检查一遍——只要撞中任何一条，那些数字就不能直接用来做生产决策：

1. **负载形态错配（Mismatch with your workload）**：测试只跑了极短 Prompt 和低并发，而你的线上是 16k RAG 文档 + 100 并发 + 严苛 TTFT 红线。
2. **数据集毫不相关（Irrelevant datasets）**：你在做中文电商客服，拿 GSM8K 数学题或 HumanEval 代码题的榜单挑模型完全跑偏（连生成长度分布和词表切分比例都不同）。
3. **基础设施与缓存环境不同（Different infra setups）**：对方可能用了专用 NVLink 8 卡整机 + 提前暖好的 Prefix Cache + 定制 CUDA Kernel，和你的生产容器环境天差地别。
4. **只晒单一指标（Focusing on a single metric）**：只报「总吞吐 tok/s」不报 P99 TTFT，本质上是通过把并发堆到排队 5 秒换来的不可用数字。
5. **忽略成本与规模运维约束（Overlooking cost & scaling）**：纸面速度第一的方案可能需要昂贵稀疏卡型或极复杂的分布式集群，算上总拥有成本（TCO）与故障恢复反而血亏。

牢记左文那句定海神针：**把公开基准当成初筛参考（Reference），绝不当成最终决策者（Final Decision-Maker）。**`,
      readTip: "把左文这 5 条和顶部剥洋葱台的 5 个勾选框一一对应起来读，你就能看清每一项水分在真实压测报告里具体怎么伪装。",
      pitfall: "特别警惕把「ShareGPT 平均长度」直接当成你自己的线上分布：如果你的真实业务有 5% 超长 32k 文档请求，那 5% 的长尾足以撑爆 KV 显存、拖垮其余 95% 用户的 P99，而均匀短样本测试完全测不出来。"
    },
    {
      anchor: "Choosing the right benchmark tools",
      title: "洋葱第 4 层：三类压测工具怎么选，以及框架内置命令的默认参数暗坑",
      badge: "Diátaxis · 工具选型台",
      md: String.raw`左文把压测工具清晰地分成三层——它们测的不是同一个层面，往往需要配合使用。同时注意左文给出的三个框架内置命令里**暗藏的默认数据集差异**：
- ` + "`max benchmark`" + String.raw` 示例默认用了 ` + "`--dataset-name sonnet`" + String.raw`
- ` + "`vllm bench serve`" + String.raw` 示例用了 ` + "`--dataset-name sharegpt`" + String.raw`
- ` + "`sglang.bench_serving`" + String.raw` 示例用了 ` + "`--dataset-name random --random-input-len 256 --random-output-len 32 --max-concurrency 16`" + String.raw`

**千万别直接拿这三条命令各自跑出来的分数去横向对比三个框架！** 它们的默认数据集、输入/输出长度（` + "`256/32`" + String.raw` vs ShareGPT 变长）、端点（` + "`/v1/chat/completions`" + String.raw` vs ` + "`/v1/completions`" + String.raw`）全都不一样，比出来全是噪音！`,
      viz: {
        type: "decision",
        title: "三类 LLM 压测工具选型分诊台",
        sub: "按你当前想定位的瓶颈层次（整条网关链路 vs 跨框架公平对决 vs 单框架调参），挑选最顺手的压测武器。",
        choices: [
          {
            label: "① 通用负载测试（Locust / K6）",
            metrics: [
              { label: "擅长定位", value: "网关 / 扩缩容 / 全链路", tone: "accent" },
              { label: "Token 级指标", value: "需自行写 SSE 解析", tone: "warn" },
              { label: "适合阶段", value: "上线前全链路仿真", tone: "good" }
            ],
            bars: [
              { label: "模拟真实网络与鉴权", pct: 95, text: "极强", tone: "good" },
              { label: "开箱 TTFT/ITL 统计", pct: 35, text: "需定制脚本", tone: "warn" },
              { label: "验证自动扩缩容", pct: 92, text: "原生长项", tone: "good" }
            ],
            summary: String.raw`经典 HTTP 压测框架，擅长模拟真实多用户并发流量波形、检验 API 网关、负载均衡、超时熔断与 K8s 自动扩缩容策略。`,
            recommend: String.raw`全链路联调和上线前大促演练必用；在脚本里解析 SSE 流式首包和逐块时间戳即可补齐业务视角的 TTFT/ITL。`,
            avoid: String.raw`只想知道「同张 H100 上 vLLM 和 SGLang 谁的内核更快」时，没必要绕一大圈写 Locust 脚本。`
          },
          {
            label: "② 专用 LLM 压测器（GenAI-Perf / LLMPerf）",
            metrics: [
              { label: "擅长定位", value: "跨框架标准对齐", tone: "good" },
              { label: "核心指标", value: "TTFT / ITL / 流式吞吐", tone: "good" },
              { label: "注意陷阱", value: "不同工具定义略有差异", tone: "warn" }
            ],
            bars: [
              { label: "跨引擎公平性", pct: 92, text: "同一客户端打压", tone: "good" },
              { label: "推理指标丰富度", pct: 90, text: "开箱齐全", tone: "good" },
              { label: "网关/业务仿真", pct: 60, text: "偏模型端点级", tone: "warn" }
            ],
            summary: String.raw`专为大模型推理打造的第三方客户端，用完全相同的发压逻辑、长度分布和统计公式去打不同后端引擎。`,
            recommend: String.raw`做跨框架选型（vLLM vs SGLang vs TensorRT-LLM vs MAX）时，**固定使用同一款第三方压测工具**确保统计口径 100% 一致。`,
            avoid: String.raw`混用 GenAI-Perf 测 A 框架、拿 LLMPerf 测 B 框架然后直接把两张表拼在一起对比——不同工具对 TTFT 起止点或分位数算法可能不一致。`
          },
          {
            label: "③ 框架内置压测（max / vllm / sglang bench）",
            metrics: [
              { label: "擅长定位", value: "单框架快速调参", tone: "good" },
              { label: "上手速度", value: "一条命令即跑", tone: "good" },
              { label: "最大暗坑", value: "默认数据集与参数各异", tone: "bad" }
            ],
            bars: [
              { label: "单引擎参数迭代速度", pct: 96, text: "极快", tone: "good" },
              { label: "跨引擎横向可比性", pct: 28, text: "易被默认参数带偏", tone: "bad" },
              { label: "与生产流量贴合度", pct: 55, text: "需换自建数据集", tone: "warn" }
            ],
            summary: String.raw`随引擎自带的基准命令，非常适合快速验证本框架内某项优化（如 TP=4 vs TP=2、开启 Prefix Caching 或 FP8）的前后差异。`,
            recommend: String.raw`务必显式覆盖默认参数：锁死自己的长度分布、请求到达率、并发上限与 ` + "`--ignore-eos`" + String.raw` 行为，并先启动目标服务端再发压。`,
            avoid: String.raw`直接拿 ` + "`sglang.bench_serving`" + String.raw` 的默认 random 256/32 结果去和 ` + "`vllm bench serve`" + String.raw` 的 ShareGPT 结果比大小。`
          }
        ],
        caption: "黄金法则：单框架调优用内置 bench 最快，跨框架比武必须用同一客户端+同一数据集，上线验收叠加 Locust/K6 验全链路。"
      },
      readTip: "仔细看左文三个代码标签页里的命令参数差异，亲眼体会原文警告「always pay close attention to their default parameters」有多实在。",
      pitfall: "框架内置工具测「随机 token 压测」时常自动开启强制忽略停止符（ignore-eos）以保证精确生成固定长度；虽然利于控制变量，但可能掩盖真实业务里模型早停导致的输出长度方差与调度特性。"
    },
    {
      anchor: "What metrics should you benchmark",
      title: "洋葱第 5 层：打破单一指标迷信——4 大指标族与 4 组控制变量",
      badge: "剥洋葱第 5 层 · 指标与变量",
      md: String.raw`一个合格的压测报告不能只写一个数，必须同时亮出 **4 个维度的指标**：
1. **吞吐（Throughput）**：每秒处理的输入/输出 token 数或完成请求数——衡量极限扩展效率。
2. **延迟（Latency）**：**TTFT、ITL、中位数（P50）与尾延迟（P95/P99）**——决定交互体感，也是界定 Goodput 的硬红线。
3. **成本（Cost）**：统一换算成 **每百万/每千 token 成本** 或单请求成本。自托管场景里 GPU 折旧/租赁几乎主导总成本，别让「快 10% 但贵 3 倍的卡」蒙混过关。
4. **资源利用率（Resource Utilization）**：GPU 算力利用率、KV 显存水位、**Prefix Cache 命中率**——它直接解释「你的每一美元到底有多少花在了有效计算上」。

同时，必须把下面 **4 组会剧烈左右结果的控制变量** 全部白纸黑字钉死在实验记录里：
- **服务端参数**：并行策略（DP/TP/PP/EP）、缓存策略（Prefix Cache / Offloading）、显存分配比例；
- **客户端参数**：请求到达率（Request Rate）、并发上限（Concurrency）、批大小、超时时间；
- **框架差异**：具体版本号与开启的内核/调度优化开关；
- **负载变化**：模型权重、输入长度分布（ISL）、输出长度分布（OSL）及到达分布（泊松流 vs 突发波峰）。`,
      readTip: "把这 4 大指标和 4 组控制变量当成你的压测 README 检查表：评审任何性能对比结论时，只要缺了其中任何一组，都可以立刻打回去补齐。",
      pitfall: "很多压测用「固定并发循环发送（Closed-loop）」来测延迟——一旦系统变慢，发压端自动跟着变慢，掩盖了真实生产中按泊松到达率涌入（Open-loop）时产生的排队雪崩（Coordinated Omission 问题）！"
    },
    {
      anchor: "How to create good LLM performance benchmarks",
      title: "回到整场球：照着这份「防造假压测档案模板」交付可复现报告",
      badge: "回归整场球 · 落地模板",
      md: String.raw`最后回到一整张真实可复现的压测档案。左文给出了一个覆盖 **Model / Hardware / Server Config / Client Config / Results** 五大区块的示范模板（` + "`Llama-3.1-8B-Instruct FP16`" + String.raw` 在 ` + "`4 × A10G 24GB`" + String.raw` 上跑 ` + "`TP=1, DP=4`" + String.raw`，每百万 token ` + "`$0.52`" + String.raw`）。

照着这份模板写报告时，务必做三步**工程师自检（Sanity Check）**：
1. **锁死精确版本号**：不仅写 ` + "`vLLM`" + String.raw`，要写到 ` + "`vLLM 0.4.2`" + String.raw`（甚至 CUDA / 驱动版本），一个小版本更新引入新 Attention 内核就可能让数据变化 30%。
2. **区分「集群总输出速率」与「单用户感知速率（Perceived tok/s）」**：原文倒数第二条提示极其关键——对流式聊天来说，集群总输出 ` + "`1,600 tok/s`" + String.raw` 除以 100 并发只剩每人 ` + "`16 tok/s`" + String.raw`；既要看总吞吐算成本，更要看用户肉眼感知速率保体验。
3. **交叉验算表格内部自洽性**：哪怕是审阅别人提交的压测表（比如左文标注了 dummy data 的示例表），也要随手心算一下量纲关系：若 ` + "`Request Rate = 50 req/s`" + String.raw` 且 ` + "`Output = 512 tok`" + String.raw`，理论上满载稳态需求是 $50 \times 512 = 25{,}600\text{ tok/s}$——如果结果栏只产出 ` + "`98 tok/s`" + String.raw`，那就说明要么这个 ` + "`98 tok/s`" + String.raw` 指的是单请求感知速率，要么服务端早已严重积压拒单！养成随手做量纲核对的习惯，任何不自洽的榜单都逃不过你的眼睛。`,
      viz: {
        type: "svg",
        title: "LLM 性能压测设计六要素闭环",
        sub: "从固定四组控制变量出发，产出多维 Goodput 与成本指标，再回馈架构调优与版本回归，形成完整闭环。",
        svg: `<svg viewBox="0 0 640 286" role="img" aria-label="LLM性能压测设计六要素闭环图">
  <defs>
    <marker id="bm-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
    <marker id="bm-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>

  <rect x="16" y="16" width="608" height="254" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Row 1: 3 boxes -->
  <rect x="30" y="32" width="174" height="78" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="117" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">1. 模型与精度口径</text>
  <text x="117" y="73" text-anchor="middle" font-size="11" fill="var(--fig-ink)">权重版本 · FP16/FP8/INT4</text>
  <text x="117" y="91" text-anchor="middle" font-size="11" fill="var(--fig-muted)">框架精确版本号</text>

  <rect x="233" y="32" width="174" height="78" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="320" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">2. 硬件与互联环境</text>
  <text x="320" y="73" text-anchor="middle" font-size="11" fill="var(--fig-ink)">GPU 型号 · 显存容量</text>
  <text x="320" y="91" text-anchor="middle" font-size="11" fill="var(--fig-muted)">NVLink / RDMA · 卡单价</text>

  <rect x="436" y="32" width="174" height="78" rx="8" fill="var(--surface)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="523" y="54" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">3. 服务端引擎配置</text>
  <text x="523" y="73" text-anchor="middle" font-size="11" fill="var(--fig-ink)">TP / DP / EP · Max Batch</text>
  <text x="523" y="91" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Prefix Cache · PD 分离</text>

  <line x1="204" y1="71" x2="231" y2="71" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#bm-arr)"/>
  <line x1="407" y1="71" x2="434" y2="71" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#bm-arr)"/>

  <!-- Right connector down -->
  <line x1="523" y1="110" x2="523" y2="156" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#bm-arr-g)"/>

  <!-- Center Hub Badge -->
  <rect x="196" y="121" width="248" height="26" rx="13" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="320" y="138" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">核心纪律：一次只改一个变量 + 量纲自洽验算</text>

  <!-- Row 2: 3 boxes (right to left flow) -->
  <rect x="436" y="160" width="174" height="86" rx="8" fill="var(--accent-soft)" stroke="var(--fig-c)" stroke-width="1.3"/>
  <text x="523" y="182" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">4. 客户端真实负载</text>
  <text x="523" y="201" text-anchor="middle" font-size="11" fill="var(--fig-ink)">ISL / OSL 分布 · 到达率</text>
  <text x="523" y="219" text-anchor="middle" font-size="11" fill="var(--fig-ink)">真实前缀复用率 · 预热</text>
  <text x="523" y="236" text-anchor="middle" font-size="11" fill="var(--fig-muted)">拒绝重复假缓存</text>

  <rect x="233" y="160" width="174" height="86" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="320" y="182" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">5. 多维结果交付</text>
  <text x="320" y="201" text-anchor="middle" font-size="11" fill="var(--fig-ink)">Goodput · 感知 tok/s</text>
  <text x="320" y="219" text-anchor="middle" font-size="11" fill="var(--fig-ink)">TTFT / ITL / P99 尾延迟</text>
  <text x="320" y="236" text-anchor="middle" font-size="11" fill="var(--fig-ink)">$/1M tok · GPU 利用率</text>

  <rect x="30" y="160" width="174" height="86" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.3"/>
  <text x="117" y="182" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">6. 决策与持续回归</text>
  <text x="117" y="201" text-anchor="middle" font-size="11" fill="var(--fig-ink)">反推容量预算与扩缩线</text>
  <text x="117" y="219" text-anchor="middle" font-size="11" fill="var(--fig-ink)">质量集二次校验防退化</text>
  <text x="117" y="236" text-anchor="middle" font-size="11" fill="var(--fig-muted)">固化为 CI 性能基线</text>

  <line x1="436" y1="203" x2="409" y2="203" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#bm-arr-g)"/>
  <line x1="233" y1="203" x2="206" y2="203" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#bm-arr-g)"/>
  <line x1="117" y1="160" x2="117" y2="112" stroke="var(--fig-a)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#bm-arr)"/>
</svg>`,
        caption: "把这六个环节固化成团队标准压测档案，任何框架升级、量化上线或硬件采购都有据可查、随时可复现。"
      },
      readTip: "照着左文那张 5 类别压测模板建一份团队内部 Markdown 模板；以后无论谁提交「性能提升 2×」的评审文档，先把这 5 个区块填满再讨论。",
      pitfall: "压测时最容易忘记「排除预热期（Warmup）」与「持续足够长时间」：前 10 秒往往包含 CUDA Graph 捕获、首次权重分页和冷缓存填充，只跑 30 秒的短压测既受冷启动污染，又测不出长尾 KV 碎片累积后的真实稳态表现。"
    }
  ],
  checks: [
    {
      q: "为什么一份只写着「5,000 tokens/sec」却没写 ISL/OSL、并发度、P99 TTFT 和前缀复用率的压测结果几乎不能用于生产容量规划？",
      a: String.raw`因为只要改用极短序列（如 64/32）、无限拉高并发放任排队 4–5 秒、循环发送完全相同的 Prompt 刷满假 Prefix Cache，就能在纸面上轻松造出高于真实可用 **Goodput** 5 倍以上的虚假吞吐。没有延迟 SLO 与负载分布约束的吞吐，根本无法指导线上机器预算。`
    },
    {
      q: "想公平对比 vLLM、SGLang 和 MAX 三个框架在自家业务上的性能，为什么不能直接分别运行它们各自文档里的内置 benchmark 命令示例？",
      a: String.raw`因为各框架内置示例的默认数据集、长度分布、端点路径和并发限制各不相同（如原文示例里分别用了 ` + "`sonnet`" + String.raw`、` + "`sharegpt`" + String.raw` 和 ` + "`random 256/32`" + String.raw`），且各工具对 TTFT/吞吐的统计口径也可能有差异。跨框架对比必须使用**同一套外部客户端（如 GenAI-Perf/LLMPerf）+ 同一份贴近业务的固定数据集与到达率**。`
    },
    {
      q: "流式聊天业务里，为什么原文特别提醒要看「Perceived tokens/sec（用户感知速率）」而不只看系统总吞吐？",
      a: String.raw`系统总吞吐衡量的是整机每美元能产出多少 token（决定成本），但在高并发下，总吞吐 ` + "`1,600 tok/s`" + String.raw` 摊到 100 个同时在线用户身上每人只剩 ` + "`16 tok/s`" + String.raw`——如果再叠加 TTFT 首字排队，终端用户看到的流式吐字体验依然卡顿。必须把总吞吐与单用户感知速率、P99 延迟放在同一张表里共同决策。`
    }
  ]
});
