window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/choosing-the-right-inference-framework.md", {
  title: "选对推理框架：引擎全景图、部署模式与 6 步淘汰法",
  enTitle: "Choosing the right inference framework",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 13,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "市面上推理引擎迭代极快，没有「永远的第一名」。用 Diátaxis 决策台按场景做硬条件筛选，再配一张架构对比图厘清 Library vs Server 边界，就能避免盲目迷信跑分榜。",
  tldr: String.raw`推理框架不是给 ` + "`model.forward()`" + String.raw` 套层 HTTP 壳——它用 **连续批处理、PagedAttention、前缀缓存与定制算子** 把同一张卡的吞吐推高 **10×–24×**；选型遵循 **6 步淘汰法**（硬件 → 模型精确格式 → 负载形态 → 必备特性 → 运维成本 → 拿自己真实流量压测）。`,
  crux: String.raw`为什么经典 ML 时代的 TorchServe / TensorFlow Serving / 传统 Triton 扛不住 LLM，而直接用 Hugging Face ` + "`transformers.generate()`" + String.raw` 上生产会被打穿？因为 LLM 请求**长度不可预测、逐 token 自回归生成、且每条请求都拖着一块动态暴涨的 KV Cache**。`,
  related: [
    { href: "ch/09-batching.html", label: "第 09 章 · 连续批处理与调度" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · PagedAttention 与前缀缓存" },
    { href: "ch/13-serving.html", label: "第 13 章 · 生产推理服务架构" },
    { href: "ch/F-concepts.html#c-batching-paged", label: "附录 F · 连续批处理与分页缓存" }
  ],
  glossary: [
    { en: "Continuous Batching", zh: "连续批处理", hint: "不等整批最慢请求结束，有空槽立刻插入新请求，消除 GPU 空转气泡" },
    { en: "Prefix Caching", zh: "前缀缓存", hint: "多请求共享相同 System Prompt 或历史对话的 KV Cache，跳过重复 Prefill" },
    { en: "Library Mode", zh: "嵌入式库模式", hint: "推理引擎直接运行在业务 Python 进程内，零网络跳数，适合离线批处理" },
    { en: "Server Mode", zh: "独立服务模式", hint: "引擎以独立进程暴露 OpenAI 兼容 HTTP/SSE API，故障隔离且易水平扩展" },
    { en: "OpenAI-compatible API", zh: "OpenAI 兼容接口", hint: "遵循 /v1/chat/completions 规范，换底层引擎时业务客户端几乎零改动" },
    { en: "Runtime-agnostic", zh: "运行时无关架构", hint: "上层网关屏蔽引擎差异，允许按模型/场景混部多个引擎而不被单一栈锁死" }
  ],
  heroViz: {
    type: "decision",
    title: "推理引擎选型决策台：4 类典型负载对号入座",
    sub: "点击你最核心的生产或开发场景，查看推荐候选引擎、真实优势边界与千万别踩的误用陷阱。",
    choices: [
      {
        label: "高并发通用生产 API",
        metrics: [
          { label: "首选候选", value: "vLLM / MAX", tone: "good" },
          { label: "核心优势", value: "模型生态最全 / 跨硬件", tone: "accent" },
          { label: "部署模式", value: "Server Mode + OpenAI API", tone: "good" }
        ],
        summary: String.raw`多数企业生产推理的默认主战场：需要 Day-0 快速跟进最新开源模型、稳定的连续批处理与 PagedAttention，以及低运维成本的容器镜像。`,
        recommend: String.raw`**vLLM** 是开源模型覆盖面最广的稳妥默认项（社区 recipe 极全）；若需同一套代码横跨 NVIDIA / AMD 甚至 CPU 并在前沿卡上追求低 P99 TTFT，可将 **Modular MAX** 纳入 2 选 1 压测清单。`,
        avoid: String.raw`不要在新立项里选择已进入 **维护模式（maintenance mode）** 的 Hugging Face TGI——它已停止重大新特性与性能优化开发。`
      },
      {
        label: "复杂 Agent / 高前缀复用",
        metrics: [
          { label: "首选候选", value: "SGLang（对比 vLLM）", tone: "good" },
          { label: "杀手锏", value: "RadixAttention 前缀缓存", tone: "accent" },
          { label: "高频特性", value: "结构化输出 / 工具调用", tone: "good" }
        ],
        summary: String.raw`多轮 Agent、RAG 长系统提示词、树状搜索与严格 JSON Schema 输出场景下，大量请求共享数千 token 公共前缀且需零开销受限解码。`,
        recommend: String.raw`优先压测 **SGLang**（前后端协同设计、前缀树缓存与结构化解码极强），以及主打 Agent 场景的新兴引擎（如原文提及的 TokenSpeed）与开启自动前缀缓存的 vLLM。`,
        avoid: String.raw`不要只用随机短 Prompt 跑分来选 Agent 引擎——必须用带真实长 System Prompt 和多轮复用的流量回放，才能测出前缀缓存命中率的真实差距。`
      },
      {
        label: "极致榨干 NVIDIA 固定模型",
        metrics: [
          { label: "首选候选", value: "TensorRT-LLM", tone: "accent" },
          { label: "硬件约束", value: "强绑定 NVIDIA GPU", tone: "warn" },
          { label: "核心代价", value: "构建编译与升级成本较高", tone: "warn" }
        ],
        summary: String.raw`当你的核心业务长年锁定 1–2 个主力模型、全部跑在 NVIDIA 高端卡（H100/H200/B200）上，且每降低 10% 延迟或提升 15% 吞吐都能换回百万级年收益。`,
        recommend: String.raw`在确定模型与硬件组合长期稳定后，引入 **TensorRT-LLM** 深度压榨 FP8/FP4 Tensor Core 融合内核与定制算子，并预留专门的引擎编译与回归测试流水线。`,
        avoid: String.raw`如果团队每周都要换新发布的开源模型，或计划后续混部 AMD MI300X 降本，强绑 TensorRT-LLM 会显著拖慢迭代速度。`
      },
      {
        label: "本地开发 / 个人笔记本 / 端侧",
        metrics: [
          { label: "首选候选", value: "llama.cpp / Ollama / MLC-LLM", tone: "good" },
          { label: "硬件门槛", value: "Mac / 消费卡 / 手机 / 浏览器", tone: "good" },
          { label: "核心局限", value: "不适合多并发生产 API", tone: "bad" }
        ],
        summary: String.raw`本地 Prompt 调试、隐私离线助手、边缘盒子或移动端部署，首要指标是**零依赖快速装好、能在 CPU 或小显存上流畅吐字**。`,
        recommend: String.raw`个人笔记本 1 分钟上手选 **Ollama**（封装了 llama.cpp）；需精细控制 C++ 嵌入与量化选 **llama.cpp**；要编译部署到 iOS / Android / 浏览器 WebGPU 选 **MLC-LLM**。`,
        avoid: String.raw`严禁拿 **Ollama** 当高并发线上后端——原文明确点出它面向单请求场景，缺乏生产级连续批处理与高并发 KV 调度，多人同时访问会严重排队。`
      }
    ],
    caption: "选型铁律：先靠硬件与特性筛出 2–3 个候选，再用自己的真实 Prompt 长度、输出长度与并发分布跑压测，绝不迷信别人的单一基准图。"
  },
  sections: [
    {
      anchor: "What are inference frameworks?",
      title: "推理框架到底替你干了啥？为何传统模型服务器扛不住 LLM",
      badge: "问题边界",
      md: String.raw`不管是叫 inference runtime、engine、backend 还是 model server，它的核心使命都是把「研究笔记本里的权重」变成「可抗线上并发的生产系统」。

**为什么 TensorFlow Serving、TorchServe、传统 Triton 在 LLM 面前集体吃力？**
- **经典 ML / CV 请求**：输入尺寸固定（如 $224 \times 224$ 图片）、一次前向即出结果、耗时高度可预测。
- **LLM 请求的三重反常**：
  1. 输入输出长度跨度百倍（从 20 token 到 128K token）；
  2. 必须逐 token 自回归循环，无法提前知道何时吐出结束符 ` + "`<EOS>`" + String.raw`；
  3. 每条活跃请求都伴随一块持续变大的 **KV Cache 状态**，必须在显存里动态分配与回收。

现代 LLM 推理框架正是为了驯服这三头怪兽而生的专用操作系统。`,
      readTip: "精读左侧最后一段关于经典 model server 与 LLM 负载差异的对比，这是理解后续连续批处理与 PagedAttention 的总前提。",
      pitfall: "注意 NVIDIA Triton 如今通常是通过对接 TensorRT-LLM / vLLM backend 来服务 LLM，而不是用老式固定 shape 的普通模型批处理逻辑硬扛。"
    },
    {
      anchor: "Why do I need an inference framework?",
      title: "裸跑 PyTorch 差多远？顺便看懂三大引擎的统一调优旋钮",
      badge: "核心价值与 CLI 对照",
      md: String.raw`用 Hugging Face Transformers 裸跑 ` + "`generate()`" + String.raw` 做单人实验没问题，一上并发就会遇到显存碎片、静态批处理木桶等待和无流式调度。原文给出两组震撼量级：
- 2023 年 vLLM 基准：同一模型同一硬件，相对原生 Transformers 实现高达 **24× 吞吐提升**；
- 2026 年 Modular 基准：即便是生产引擎之间，不同内核与调度实现也会拉开显著差距（如 B200 跑 ` + "`gemma-4-31B-it`" + String.raw` 上 MAX 相对 vLLM 录得 2.5× P99 TTFT 与 1.5× 吞吐差异）——但原文也诚实强调：**这些数字高度依赖具体负载，只说明「值得压测」，不代表全局排名**。

### 看懂左侧三引擎启动命令的「同义旋钮对照」
左侧标签页展示了用 MAX、vLLM、SGLang 部署同一款 ` + "`google/gemma-4-31B-it`" + String.raw` 的命令。参数名虽不同，但管的是同一批核心旋钮：

| 底层工程旋钮 | MAX | vLLM | SGLang |
| :--- | :--- | :--- | :--- |
| **多卡切分** | ` + "`--devices gpu:0,1`" + String.raw` | ` + "`--tensor-parallel-size 2`" + String.raw` | ` + "`--tp 2`" + String.raw`（多卡时） |
| **显存占用上限** | ` + "`--device-memory-utilization 0.95`" + String.raw` | ` + "`--gpu-memory-utilization 0.90`" + String.raw` | ` + "`--mem-fraction-static 0.9`" + String.raw` |
| **推理链 / 工具解析** | 内置或服务参数 | ` + "`--reasoning-parser gemma4 --tool-call-parser gemma4`" + String.raw` | ` + "`--reasoning-parser gemma4 --tool-call-parser gemma4`" + String.raw` |`,
      readTip: "点击切换左侧的 MAX / vLLM / SGLang 三个代码块，重点对照上面那张「同义旋钮对照表」，以后换引擎看文档会快 5 倍。",
      pitfall: "很多团队上线时照抄默认参数跑分，结果发现吞吐很差——显存利用率、最大批大小、chunked prefill、异步调度（如 vLLM 的 --async-scheduling）等开关不调，性能可能差出一倍以上。"
    },
    {
      anchor: "Inference frameworks and tools",
      title: "推理引擎全景速查表：数据中心、端侧与扩散模型三阵营",
      badge: "Reference 全景查表",
      md: String.raw`左侧清单按部署环境划成了清晰的三块版图：

1. **高吞吐数据中心阵营**：
   - **vLLM**：事实上的开源默认基线，生态、模型适配速度与社区资料最全；
   - **SGLang**：前后端协同，RadixAttention 前缀复用、多模态与 Agent 结构化输出极强；
   - **MAX（Modular）**：跨硬件（NVIDIA/AMD/CPU）统一编译与内核定制能力突出；
   - **TensorRT-LLM**：NVIDIA 亲儿子，极度贴合 Tensor Core，适合固定模型榨干硬件；
   - **LMDeploy**：擅长高并发解码与丰富量化方案（TurboMind 后端）；
   - **TokenSpeed**：面向 Agent 负载的新兴引擎，主打可插拔内核与安全 KV 调度；
   - **Hugging Face TGI**：**已进入维护模式（Maintenance Mode）**，存量系统可继续用，但应规划迁移。
2. **低资源 / 桌面 / 端侧阵营**：
   - **llama.cpp**：纯 C/C++ 零依赖，可移植性之王，支持 Llama/Qwen/DeepSeek/Mistral 等绝大多数架构；
   - **MLC-LLM**：基于 Apache TVM 编译器，需预先编译转换权重，覆盖手机 iOS/Android 与浏览器；
   - **Ollama**：套在 llama.cpp 上的极简本地工具，上手无敌，但**不是高并发生产服务器**。
3. **跨出纯文本：扩散模型（图/视频/多模态）扩展**：
   - **SGLang Diffusion**（FLUX / Wan / Qwen-Image）、**vLLM-Omni**（扩展至 DiT 与非自回归多模态）、**MAX**（FLUX 相对原生 PyTorch 高达 4× 加速）。`,
      readTip: "左侧这节无需背诵，把它当成选型字典，重点标红两点：TGI 已入维护期、Ollama 仅适合单用户/轻量本地。",
      pitfall: "看到名字叫 llama.cpp 别误以为只能跑 Meta Llama——它早已支持 Qwen、DeepSeek、Mistral、Gemma 等几乎所有主流开源架构。"
    },
    {
      anchor: "Library mode vs. server mode",
      title: "Library Mode vs Server Mode：什么时候嵌入进程，什么时候拆独立服务？",
      badge: "架构边界对照",
      md: String.raw`vLLM 和 SGLang 都同时提供 **嵌入式库（Library Mode）** 与 **独立服务器（Server Mode）** 两种集成方式。两者底层用的都是同一套调度与 KV Cache 引擎，核心差别在**故障域与调用边界**：

- **Library Mode（` + "`LLM(...)`" + String.raw` / ` + "`sgl.Engine(...)`" + String.raw`）**：把引擎直接装进你的 Python 主进程。没有 HTTP 序列化与网络跳数，特别适合**离线百万条数据批处理、模型打分评测（Eval）和单机脚本**。代价是业务代码要自己背锅管理引擎生命周期，一次 GPU OOM 会把主进程整锅端掉。
- **Server Mode（` + "`vllm serve`" + String.raw` / ` + "`sglang serve`" + String.raw` / ` + "`max serve`" + String.raw`）**：把推理引擎隔进独立进程/容器，对外暴露标准 OpenAI 兼容接口。虽然多了一点本地或内网网络开销，但换来了**多语言客户端共享、故障隔离、统一鉴权监控与独立弹性扩缩容**。`,
      viz: {
        type: "svg",
        title: "Library Mode（进程内）vs Server Mode（独立进程）架构边界对比",
        sub: "左图省掉网络跳数但共享崩溃半径；右图多一层 HTTP/SSE 边界，换来生产级隔离、多语言接入与独立扩缩容。",
        svg: `<svg viewBox="0 0 640 248" role="img" aria-label="Library Mode 与 Server Mode 两种推理引擎集成架构对比图">
          <defs>
            <marker id="gs-fw-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
            </marker>
          </defs>

          <text x="20" y="25" font-size="13" font-weight="600" fill="var(--fig-ink)">同一套推理引擎，两种完全不同的故障半径</text>

          <!-- Left: Library Mode -->
          <rect x="18" y="40" width="290" height="166" rx="10" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.6"/>
          <text x="163" y="61" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-warn)">Library Mode · 同一进程 (PID 1024)</text>

          <rect x="38" y="74" width="250" height="34" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="163" y="95" font-size="11" text-anchor="middle" fill="var(--fig-ink)">Python 业务 / 离线批处理 / 评测脚本</text>

          <line x1="163" y1="108" x2="163" y2="127" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#gs-fw-arr)"/>
          <text x="225" y="121" font-size="11" fill="var(--fig-muted)">进程内直接调用</text>

          <rect x="38" y="131" width="250" height="38" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
          <text x="163" y="154" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-a)">vLLM.LLM / sgl.Engine + GPU 显存</text>

          <text x="163" y="191" font-size="11" text-anchor="middle" fill="var(--fig-bad)">风险：依赖冲突或 GPU OOM 会拖垮整个应用</text>

          <!-- Right: Server Mode -->
          <rect x="332" y="40" width="290" height="166" rx="10" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.6"/>
          <text x="477" y="61" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-good)">Server Mode · 独立进程 + 边界隔离</text>

          <rect x="352" y="74" width="250" height="32" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="477" y="94" font-size="11" text-anchor="middle" fill="var(--fig-ink)">多语言客户端 (Python / Go / TS / Agent)</text>

          <!-- Boundary dashed line -->
          <line x1="348" y1="119" x2="606" y2="119" stroke="var(--fig-good)" stroke-width="1.2" stroke-dasharray="4 3"/>
          <line x1="477" y1="106" x2="477" y2="132" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#gs-fw-arr)"/>
          <text x="546" y="116" font-size="11" fill="var(--fig-good)">OpenAI HTTP/SSE</text>

          <rect x="352" y="136" width="250" height="40" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
          <text x="477" y="153" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">独立推理服务 (vllm / sglang / max serve)</text>
          <text x="477" y="169" font-size="11" text-anchor="middle" fill="var(--fig-muted)">批处理调度 + KV 池 + 监控指标 + 水平扩容</text>

          <text x="477" y="195" font-size="11" text-anchor="middle" fill="var(--fig-good)">优势：隔离故障、统一鉴权、换引擎零改客户端</text>

          <!-- Footer -->
          <rect x="18" y="216" width="604" height="24" rx="6" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="320" y="232" font-size="11" text-anchor="middle" fill="var(--fig-ink)">工程默契：离线脚本/批量打标选 Library Mode；凡是在线 API 与多团队共享一律走 Server Mode</text>
        </svg>`,
        caption: "注意右侧 OpenAI SDK 示例：只要底层推理服务器暴露 /v1/chat/completions，客户端代码只需改 base_url 和 model 名，就能在 vLLM、SGLang、MAX 之间无缝热切换。"
      },
      readTip: "对比左侧 Library Mode 的 Python 代码和 Server Mode 的 OpenAI 客户端代码，体会为什么 OpenAI 兼容层是生产解耦的关键抓手。",
      pitfall: "不要在 FastAPI / Gunicorn 多 Worker Web 服务里用 Library Mode 直接初始化 LLM——每个 Worker 进程都会重复加载一份完整权重，瞬间炸光 GPU 显存！"
    },
    {
      anchor: "How to select the right inference framework",
      title: "6 步淘汰法：在跑第一条压测命令前先筛掉 80% 选项",
      badge: "Diátaxis 决策菜谱",
      md: String.raw`面对十几个框架别一上来就挨个搭环境跑分，按原文的 **6 个硬问题顺序排查**，每过一关就能划掉一批候选：

1. **跑在哪类硬件上？** 锁定 NVIDIA 可考虑 TRT-LLM；要跨 NVIDIA / AMD / CPU 可移植则看 MAX、vLLM、SGLang；端侧则锁 llama.cpp / MLC-LLM。
2. **是否精确支持你的「模型 + 尺寸 + 量化格式」？** 不能只看「支持 Qwen 家族」，要核对具体型号（如 MoE、MLA、FP8/FP4 混合精度）是否已合入稳定版。
3. **你的流量长什么样？** 在线对话重 TTFT/ITL；Agent/RAG 重 Prefix Caching；巨模型重 TP/EP 多卡并行；长输入混合负载重 Prefill-Decode 分离（PD Disaggregation）。
4. **哪些硬特性必须成熟可用？** 结构化输出（JSON/Grammar）、投机解码、多 LoRA 适配器、Tool Calling、多模态输入——核查实测稳定性，别只信 README 打钩。
5. **团队能不能扛住长期运维？** OpenAI 兼容度、Prometheus 指标完备性、官方容器质量、发版节奏、社区活跃度与开源协议。
6. **在「自己的真实流量」上跑 2–3 名决赛选手**：用真实 Prompt 长度分布、输出长度与目标并发压测，并且**先调优各自参数再比高低**。`,
      readTip: "左侧这 6 条问题可以直接复制进你公司的技术选型评审模板（RFC），逐条填写就能产出有理有据的选型结论。",
      pitfall: "第 6 步最容易作弊或误判的地方是「拿 A 框架精调后的配置去对比 B 框架的出厂默认配置」，或者只测 batch=1 的单流延迟却用来决定高并发集群引擎。"
    },
    {
      anchor: "Why do you need multiple inference runtimes?",
      title: "为什么成熟团队往往同时跑多个推理引擎？",
      badge: "架构演进视野",
      md: String.raw`当 AI 业务从单个聊天框长成产品矩阵，强行用「一个引擎打天下」反而会到处凑合：
- **不同负载天然适配不同运行时**：高并发在线文本用 vLLM/SGLang/MAX，端侧离线用 llama.cpp/MLC-LLM，文生图/视频用 SGLang Diffusion / vLLM-Omni / MAX。
- **前沿模型首发支持不均**：某新架构发布当天可能只在 SGLang 或 vLLM 之一落地了最优内核，几周后另一边才跟上。

**破解锁定之道**：在推理引擎之上放一层 **OpenAI 兼容的统一路由网关（Runtime-agnostic Layer）**，业务方只认逻辑模型名，底层随时按性价比切换引擎。`,
      readTip: "把这一节和上一节 Server Mode 的 OpenAI 兼容层连起来看——正是因为统一了 HTTP 契约，多引擎混部才不会变成业务代码的噩梦。",
      pitfall: "多引擎混部的前提是监控指标与日志格式统一（TTFT、ITL、KV Cache 命中率、报错码映射），否则排障时会在三套不同的监控面板之间抓狂。"
    },
    {
      anchor: "Scaling from local LLMs to distributed inference",
      title: "从笔记本到分布式集群：推理基建的三段成长曲线",
      badge: "演进路径",
      md: String.raw`原文勾勒了绝大多数 AI 团队真实的 3 阶段爬坡轨迹：

1. **阶段一：本地单机试玩（Ollama / llama.cpp）**
   - 优点：隐私、零费用、5 分钟跑通 Demo；
   - 天花板：单用户、无真正高并发批处理。
2. **阶段二：数据中心单机/小集群引擎（vLLM / SGLang / MAX）**
   - 优点：解锁连续批处理、PagedAttention、多卡张量并行，压榨出 GPU 高利用率；
   - 天花板：引擎本身不管**跨区路由、自动故障转移、GPU 弹性扩缩容与慢冷启动**。
3. **阶段三：分布式推理平台（Distributed Inference Platform）**
   - 把引擎包进具备自动扩缩容、KV 感知路由（KV-aware routing）、PD 分离、全链路可观测性与合规审计的平台层，让算法和应用工程师重新聚焦业务本身。`,
      readTip: "对照自己的团队正处于哪一段：在阶段二不要低估「把单节点 vLLM 变成高可用多节点集群」背后的基础设施工作量。",
      pitfall: "很多团队以为把 vLLM 放进 Kubernetes Deployment 配个普通 CPU/内存 HPA 就算完成阶段三了——LLM 扩容真正要看的是排队长度、KV Cache 占用率与 TTFT，而且冷启动时间动辄数分钟。"
    },
    {
      anchor: "FAQs",
      title: "入门实操 3 问：兼容性、分布式能力与最佳起步路线",
      badge: "FAQ 速查",
      md: String.raw`左侧 3 条 FAQ 给出非常务实的入门答疑：
- **所有框架都兼容所有模型吗？** 不是。新架构、自定义 Attention（如 MLA、滑动窗口）、投机解码与多卡并行在各引擎间的落地存在明显时间差，选型前必查支持矩阵。
- **哪些引擎原生发力分布式高级优化？** vLLM、SGLang、MAX 都在推进 **Prefill-Decode 分离（PD Disaggregation）** 与 **KV 感知路由**，用于突破单卡显存和长上下文并发天花板。
- **零基础怎么起步最省力？** 先在笔记本用 **Ollama** 摸清模型脾气和 Prompt 写法；一旦要评估生产吞吐、延迟和批处理行为，立刻切到 **vLLM / SGLang / MAX** 上真实 GPU 测，不要拿 Ollama 的表现推演线上容量。`,
      readTip: "如果你正准备动手做第一个实验，直接走 FAQ 第 3 题推荐的「Ollama 摸手感 → vLLM/SGLang 上云压测」两步走。",
      pitfall: "千万别把笔记本 Ollama 测出来的生成速度直接线性外推到云端多用户并发——两者连调度机制都不是同一代东西。"
    }
  ],
  checks: [
    {
      q: "你的团队要每天凌晨离线跑 50 万条用户评论的情感打标，同时白天还要向 5 个不同语言的内部微服务提供实时对话 API。这两类需求分别适合 Library Mode 还是 Server Mode？",
      a: String.raw`- **凌晨 50 万条离线批处理**：适合 **Library Mode**（如 ` + "`vllm.LLM`" + String.raw` 离线接口），省去 HTTP 序列化与网络开销，引擎可以一次性全速吞吐整批数据，跑完自动释放 GPU；
- **白天多语言实时对话 API**：必须用 **Server Mode**（` + "`vllm/sglang/max serve`" + String.raw`），统一暴露 OpenAI 兼容 HTTP/SSE 流式接口，实现跨语言复用、故障隔离、统一限流监控与独立扩缩容。`
    },
    {
      q: "为什么在笔记本上用 Ollama 跑得飞快的 8B 模型，绝对不能直接把 Ollama 搬上服务器去扛 50 人同时在线问答？",
      a: String.raw`Ollama 基于 llama.cpp 封装，主要面向单用户/轻量本地交互设计，缺乏生产级高并发推理引擎（vLLM / SGLang / MAX）所具备的深度连续批处理调度、大规模分页 KV Cache 管理与前缀缓存优化。50 人并发涌入时，请求会严重串行排队，P99 TTFT 与吞吐都会远逊于专业服务引擎。`
    }
  ]
});
