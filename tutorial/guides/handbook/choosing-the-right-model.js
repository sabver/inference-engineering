window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/choosing-the-right-model.md", {
  title: "选对模型：Base/Instruct、Dense/MoE 与权重格式决策手册",
  enTitle: "Choosing the right model",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 12,
  diataxis: "howto",
  diataxisLabel: "Diátaxis · 操作指南 (How-to)",
  diataxisShort: "操作指南",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "模型选型本质是在能力、延迟、显存、许可与格式五个维度做排除法，用 Diátaxis 场景决策台 + 几何对照图能把「看花眼的模型命名」立刻翻译成可落地的工程判断。",
  tldr: String.raw`选模型不是挑榜单第一名，而是先锁 **4 个开关**：训练阶段（生产用 **Instruct/Chat**，二次训练才碰 **Base**）、架构（**Dense** 简单稳健 vs **MoE** 省算力但**不省总显存**）、系统组合（大路由小 + Embedding/VLM）、以及分发格式（云端生产一律 **Safetensors**，本地端侧才选 **GGUF**）。`,
  crux: String.raw`看到 ` + "`Qwen3.6-35B-A3B`" + String.raw` 或 ` + "`DeepSeek-V3.2 (685B-A37B)`" + String.raw` 时，新手最容易掉进一个昂贵的陷阱：以为「只激活 3B / 37B 参数，那我拿张 24GB 或 80GB 单卡就能跑！」——**错！显存按总参数算，算力与带宽才按激活参数算。**`,
  related: [
    { href: "ch/03-memory.html", label: "第 03 章 · 显存容量与并发边界" },
    { href: "ch/08-quantization.html", label: "第 08 章 · 量化精度与权重格式" },
    { href: "ch/14-modalities.html", label: "第 14 章 · 多模态与复合管线" },
    { href: "ch/F-concepts.html#c-precision", label: "附录 F · 浮点精度直觉" }
  ],
  glossary: [
    { en: "Base Model", zh: "基座模型", hint: "仅完成无监督预训练的续写器，擅长 few-shot 和二次微调，但不听指令" },
    { en: "Instruction-tuned", zh: "指令微调模型", hint: "经指令-回复数据微调，听懂单轮任务命令，但不一定擅长长多轮对话" },
    { en: "MoE (Mixture of Experts)", zh: "混合专家架构", hint: "每个 token 只路由到少数专家子网，计算快但全部专家权重都要进显存" },
    { en: "Active vs. Total Params", zh: "激活参数 vs 总参数", hint: "总参数决定显存下限，激活参数决定单 token 的计算量与读取带宽" },
    { en: "Gated Model", zh: "受限/需审批模型", hint: "Hugging Face 上须签协议并配 HF_TOKEN 才能下载，常伴随商用条款限制" },
    { en: "Safetensors", zh: "安全张量格式", hint: "无任意代码执行风险、支持 mmap 零拷贝高速加载，是生产推理框架标配" },
    { en: "GGUF", zh: "端侧量化单文件格式", hint: "专为 llama.cpp 等本地/CPU/小显存环境设计，自带 Q4/Q5/Q8 压缩权重" }
  ],
  heroViz: {
    type: "decision",
    title: "按业务场景选模型架构与交付形态",
    sub: "点击你的核心业务场景，直接锁定架构类型、代表开源谱系、权重格式与避坑红线（融合原文 ModelExplorer 真实模型数据）。",
    choices: [
      {
        label: "通用多轮对话 / 客服",
        metrics: [
          { label: "首选变体", value: "Chat / Instruct", tone: "good" },
          { label: "参数甜点", value: "8B–32B Dense 或 35B-A3B MoE", tone: "accent" },
          { label: "推荐格式", value: "Safetensors (BF16/FP8)", tone: "good" }
        ],
        summary: String.raw`面向终端用户的交互式对话需要稳定的多轮上下文记忆、安全对齐与低首字延迟（TTFT）。原文 ModelExplorer 中的 **Qwen3.8-27B**、**gemma-4-12B-it** 或 **Qwen3.6-35B-A3B** 均可单卡 H100/H200 支撑高并发。`,
        recommend: String.raw`选带 ` + "`-Instruct`" + String.raw` / ` + "`-it`" + String.raw` / ` + "`Chat`" + String.raw` 后缀、经过 SFT + RLHF/DPO 对齐的型号；检查模型卡确认对话模板（chat template）与商用协议（Apache-2.0 / MIT 优先）。`,
        avoid: String.raw`不要把 Base 模型直接接在线客服——它会把用户的提问当成文章开头继续往下续写，甚至自问自答。`
      },
      {
        label: "低延迟高频分类 / 路由",
        metrics: [
          { label: "首选架构", value: "SLM (1B–9B) / 小 MoE", tone: "good" },
          { label: "部署硬件", value: "单卡 L4 / A10G (24GB)", tone: "good" },
          { label: "组合策略", value: "小模型前置分流 + 大模型兜底", tone: "accent" }
        ],
        summary: String.raw`意图识别、敏感词审核、JSON 抽取、RAG 召回重排等高 QPS 任务，瓶颈往往在单 token 延迟与千次调用成本，而非百科知识面。`,
        recommend: String.raw`采用原文强调的 **SLM（Small Language Model）+ Embedding 模型**组合：用小模型或微调后的 3B–9B Instruct 模型扛 80% 简单流量，仅把疑难请求路由给旗舰大模型。`,
        avoid: String.raw`不要用 671B/1T 级别的旗舰 MoE 去跑二分类或字段提取——光多卡跨卡通信延迟就会拖慢响应。`
      },
      {
        label: "强推理 / 长上下文 Agent",
        metrics: [
          { label: "首选架构", value: "大总参、低激活 MoE", tone: "accent" },
          { label: "典型代表", value: "DeepSeek-V3.2 / GLM-5.3 / Kimi", tone: "accent" },
          { label: "硬件门槛", value: "8× H200 / B200 / MI300X", tone: "warn" }
        ],
        summary: String.raw`代码 Agent、多步工具调用与 128K–1M 长文档分析依赖庞大的知识容量与推理深度。原文 ModelExplorer 收录的前沿开源旗舰几乎全转向 **MoE + FP8/FP4 混合精度**（如 DeepSeek-V3.2 685B-A37B、Ling-3.0-flash 124B-A5.1B）。`,
        recommend: String.raw`核对模型的 **工具调用解析器（tool-call parser）**、**原生上下文长度**与目标引擎（vLLM / SGLang）的官方 recipe，并按总参数量配足多卡 HBM。`,
        avoid: String.raw`不要只看激活参数（如 A37B、A17B）就按中小模型采购显存；也不要忽略多卡间专家路由（All-to-All）对高速互联的要求。`
      },
      {
        label: "笔记本 / 端侧离线运行",
        metrics: [
          { label: "首选格式", value: "GGUF (Q4_K_M / Q5_K_M)", tone: "good" },
          { label: "首选运行时", value: "llama.cpp / Ollama / MLC-LLM", tone: "good" },
          { label: "参数甜点", value: "3B–14B（或 20B-A3B 量化）", tone: "accent" }
        ],
        summary: String.raw`个人开发、隐私绝对不出本机、或无云端网络环境的端侧应用，受限于统一内存或 8–24GB 消费级显存，核心矛盾是**装得下且读得快**。`,
        recommend: String.raw`下载 GGUF 格式的 4-bit / 5-bit 量化版本（如 ` + "`model.Q4_K_M.gguf`" + String.raw`），优先保证整套权重加 KV Cache 全部常驻显存/统一内存，避免回退到磁盘换页。`,
        avoid: String.raw`不要把 GGUF 拿去部署高并发云端 API 服务——生产多并发引擎（vLLM / SGLang / TRT-LLM）原生优化的是 Safetensors + FP8/AWQ/GPTQ，而非 GGUF。`
      }
    ],
    caption: "决策视角：原文页面顶部的 <ModelExplorer /> 收录了 DeepSeek、Qwen、Gemma、GLM、Kimi、gpt-oss 等 11 个主流开源家族——本决策台已把其中的代表型号与部署门槛直接映射到具体业务场景。"
  },
  sections: [
    {
      anchor: "What are base models?",
      title: "基座模型（Base）：它是「原料钢坯」，不是「成品工具」",
      badge: "选型第 1 关 · 训练阶段",
      md: String.raw`基座模型（Base / Foundation Model）只在海量无标注语料上做过**下一 token 预测（Pretraining）**。它学到了语法、语义、世界知识与一定程度的上下文少样本（few-shot）规律，但**根本不知道「回答用户问题」是什么意思**。

工程上如何快速识别它的边界：
- **输入**：「请总结下面三段会议纪要」
- **Base 模型的典型反应**：顺着把「请总结下面三段会议纪要」当成某篇博客的标题，接着续写「4. 会议纪要写作规范 5. 如何提升开会效率……」
- **唯一该直接拿 Base 模型的场景**：你要做**继续预训练（CPT）**、垂直领域全量微调（SFT）、或者自己走一遍完整对齐（RLHF/DPO）管线。典型代表如原文列出的 ` + "`Qwen3.5-0.8B-Base`" + String.raw`、` + "`DeepSeek-V3-Base`" + String.raw`。`,
      readTip: "精读左侧列表的 4 种衍生品（Instruction-tuned / Chat / Fine-tuned domain / RLHF aligned），记住 Base 是它们的共同起点。",
      pitfall: "不要因为某款模型名字里没写 Base 就默认它是对话模型——一定要看 Hugging Face 模型卡里的训练阶段说明和是否存在 chat_template。"
    },
    {
      anchor: "Instruction-tuned vs. chat models",
      title: "Instruct vs Chat：单轮「干活」与多轮「聊天」的微妙差别",
      badge: "选型第 1 关 · 细分对齐",
      md: String.raw`很多人把 Instruct 和 Chat 当完全同义词，但原文专门点出了两者在后训练数据上的侧重差异：

| 维度 | Instruction-tuned（指令微调） | Chat Model（对话微调） |
| :--- | :--- | :--- |
| **核心训练数据** | 「指令 → 高质量单次输出」配对 | 多轮来回对话轨迹 + 偏好对齐（RLHF / DPO） |
| **拿手好戏** | 摘要、翻译、分类、代码生成、结构化抽取 | 记住前 10 轮上下文指代、追问澄清、多角色交互与安全拒答 |
| **命名信号** | 常见 ` + "`-Instruct`" + String.raw`、` + "`-it`" + String.raw`（如 Llama-3-8B-Instruct、gemma-4-12B-it） | 早期标 ` + "`-Chat`" + String.raw`；如今很多新系 Instruct 已融合多轮能力，须以模型卡为准 |

**实操判断法**：如果你做的是**无状态流水线任务**（每条文档独立摘要/打标），Instruct 就够且风格更干脆；如果你做的是**多轮助手或带记忆的 Agent**，务必实测它在 5–10 轮追问后是否会「忘掉人设」或重复复读。`,
      readTip: "注意原文提到当今许多 Instruct 模型（如 Llama-3-8B-Instruct、Qwen3-4B-Instruct）其实已涵盖基础对话，但名字叫 Instruct 不自动保证多轮长对话体验达到产品级。",
      pitfall: "切忌把 Chat 模型的特殊对话角色标签（如 system / user / assistant 分隔符）手写拼错——哪怕少一个换行或结束符，输出质量都会断崖式下跌，务必使用 tokenizer 自带的 chat template。"
    },
    {
      anchor: "Dense models vs. Mixture of Experts (MoE) models",
      title: "Dense vs MoE：破除「MoE 显存小」的头号幻觉",
      badge: "选型第 2 关 · 核心架构",
      md: String.raw`这一节是全篇最直接影响 GPU 采购账单的架构分水岭：

- **Dense（稠密模型）**：每生成一个 token，**100% 的参数**都要从 HBM 读进计算单元做一遍矩阵乘。结构简单、没有路由开销，但模型做到 100B+ 后，每 token 的算力和延迟都会线性暴涨。
- **MoE（混合专家模型）**：把前馈层拆成几十到上百个小型专家子网（Experts），路由器（Router）根据当前 token 的特征**只激活其中一小撮专家**（例如总参数 $685\text{B}$，每 token 仅激活 $37\text{B}$，激活率仅 $5.4\%$）。

为什么工程里一定要把**总参数 $P_{\text{total}}$** 与**激活参数 $P_{\text{active}}$** 分开记账？
- **显存容量看 $P_{\text{total}}$**：因为下一个 token 会路由到哪个专家在运行前无法预知，**所有专家的权重都必须常驻在 GPU 显存（HBM）里**！
- **单请求 Decode 速度与 FLOPs 看 $P_{\text{active}}$**：每次前向只搬运并计算被选中的专家权重，所以 $35\text{B}\text{-A}3\text{B}$ 的生成速度接近 $3\text{B}$ 稠密模型，却拥有接近中等模型的知识容量。`,
      viz: {
        type: "svg",
        title: "Dense vs MoE 显存常驻 vs 单 Token 激活几何对照（取自原文 ModelExplorer 真实型号）",
        sub: "整个外框面积 = 必须放进 HBM 显存的总参数；高亮着色块 = 每生成一个 token 真正读取并计算的激活参数。",
        svg: `<svg viewBox="0 0 640 276" role="img" aria-label="Dense 与 MoE 模型总显存占用与单 token 激活参数对比图">
          <text x="20" y="26" font-size="13" font-weight="600" fill="var(--fig-ink)">三个真实开源模型：谁决定显存，谁决定速度？</text>
          <text x="620" y="26" font-size="11" text-anchor="end" fill="var(--fig-muted)">高亮块 = 单 token 激活参数</text>

          <!-- Card 1: Dense 27B -->
          <rect x="18" y="42" width="188" height="178" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <text x="112" y="63" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">Dense · Qwen3.8-27B</text>
          <text x="112" y="80" font-size="11" text-anchor="middle" fill="var(--fig-muted)">总参 27B · 激活 27B (100%)</text>
          <rect x="44" y="92" width="136" height="62" rx="6" fill="var(--fig-a)" fill-opacity="0.32" stroke="var(--fig-a)" stroke-width="1.5"/>
          <text x="112" y="120" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">全部权重均参与计算</text>
          <text x="112" y="139" font-size="11" text-anchor="middle" fill="var(--fig-a)">BF16 权重 ≈ 54 GB</text>
          <text x="112" y="176" font-size="11" text-anchor="middle" fill="var(--fig-ink)">硬件：1× H100 / H200</text>
          <text x="112" y="195" font-size="11" text-anchor="middle" fill="var(--fig-muted)">算力与显存严格 1:1 绑定</text>

          <!-- Card 2: Small MoE 35B-A3B -->
          <rect x="226" y="42" width="188" height="178" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <text x="320" y="63" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">MoE · Qwen3.6-35B-A3B</text>
          <text x="320" y="80" font-size="11" text-anchor="middle" fill="var(--fig-muted)">总参 35B · 激活 3B (8.6%)</text>
          <!-- 8 expert cells in 4x2 grid -->
          <rect x="246" y="92" width="148" height="62" rx="6" fill="none" stroke="var(--fig-c)" stroke-width="1.5" stroke-dasharray="4 3"/>
          <rect x="252" y="98" width="31" height="22" rx="4" fill="var(--fig-good)" fill-opacity="0.45" stroke="var(--fig-good)" stroke-width="1.4"/>
          <rect x="287" y="98" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="322" y="98" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="357" y="98" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="252" y="126" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="287" y="126" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="322" y="126" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="357" y="126" width="31" height="22" rx="4" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="267" y="113" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">3B</text>
          <text x="320" y="176" font-size="11" text-anchor="middle" fill="var(--fig-ink)">显存仍按 35B 算 (FP8≈35G)</text>
          <text x="320" y="195" font-size="11" text-anchor="middle" fill="var(--fig-good)">单 token 速度像 3B 小模型</text>

          <!-- Card 3: Frontier MoE 685B-A37B -->
          <rect x="434" y="42" width="188" height="178" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
          <text x="528" y="63" font-size="12" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">MoE · DeepSeek-V3.2</text>
          <text x="528" y="80" font-size="11" text-anchor="middle" fill="var(--fig-muted)">总参 685B · 激活 37B (5.4%)</text>
          <rect x="454" y="92" width="148" height="62" rx="6" fill="none" stroke="var(--fig-b)" stroke-width="1.5" stroke-dasharray="4 3"/>
          <rect x="460" y="98" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="488" y="98" width="24" height="22" rx="3" fill="var(--fig-good)" fill-opacity="0.45" stroke="var(--fig-good)" stroke-width="1.4"/>
          <rect x="516" y="98" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="544" y="98" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="572" y="98" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="460" y="126" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="488" y="126" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="516" y="126" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="544" y="126" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <rect x="572" y="126" width="24" height="22" rx="3" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1"/>
          <text x="500" y="113" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">A</text>
          <text x="528" y="176" font-size="11" text-anchor="middle" fill="var(--fig-bad)">FP8 权重 ≈ 685 GB → 8× H200</text>
          <text x="528" y="195" font-size="11" text-anchor="middle" fill="var(--fig-muted)">大批量并发时各专家均被唤醒</text>

          <!-- Bottom rule -->
          <rect x="18" y="232" width="604" height="30" rx="6" fill="var(--gate-soft)" stroke="var(--gate)" stroke-width="1"/>
          <text x="320" y="251" font-size="11" font-weight="600" text-anchor="middle" fill="var(--gate)">核心铁律：显存容量按「总参数」买单，单请求速度按「激活参数」受益——高并发大 Batch 下 MoE 会同时唤醒绝大多数专家</text>
        </svg>`,
        caption: "对比最右两张卡片：MoE 让单条请求快如小模型，但大 Batch 下不同请求会命中不同专家，导致几乎所有专家权重仍会被读一遍，算术强度行为会与小 Batch 截然不同。"
      },
      readTip: "结合左侧 Dense vs MoE 简洁表格，再思考一个进阶推论：在大并发批处理（Batch = 64）时，每个 token 选不同专家，MoE 省的是 FLOPs，却不一定省整批读取的总权重字节数。",
      pitfall: "很多团队忽略 MoE 的路由复杂度：跨多卡部署 MoE 时通常需要 Expert Parallelism（EP）和 All-to-All 通信，若专家负载不均还会出现木桶效应（长尾专家拖慢整批）。"
    },
    {
      anchor: "Combining LLMs with other models",
      title: "复合 AI 系统：别用一把 70B 锤子敲所有钉子",
      badge: "选型第 3 关 · 系统编排",
      md: String.raw`现代生产 AI 应用极少只跑一个孤立的文本 LLM，而是把多种专精模型拼成一条**多模型推理管线（Compound AI System）**。原文列出了 5 类最常见的「黄金搭档」：

1. **SLM（小语言模型）**：做前置分类、安全护栏、意图路由或端侧降级兜底，把 70% 简单请求挡在大模型门外。
2. **Embedding 模型**：把文本/图像编码为稠密向量，撑起语义检索、RAG 召回与去重聚类（通常只需几百 MB 显存，毫秒级完成）。
3. **图像生成模型（如 Stable Diffusion / FLUX）**：由 LLM 先改写并扩充提示词，再交给扩散模型出图。
4. **VLM（视觉语言模型，如 Qwen2.5-VL / NVLM 1.0）**：直接看懂截图、财报表格和架构图，省去脆弱的 OCR 拼接链路。
5. **TTS / ASR 语音模型**：接在 LLM 的流式 token 输出后面，逐句合成语音，构成低延迟实时语音 Agent。`,
      readTip: "左侧这节很像一份组件清单——读的时候不妨画一下自己产品的请求链路，标出哪一步真正需要强推理 LLM，哪一步换成 Embedding 或 3B SLM 就能把延迟砍掉 80%。",
      pitfall: "多模型串联的延迟是叠加的：如果前端 STT + RAG Embedding + 主 LLM + 护栏 LLM + TTS 串行等待完整输出，端到端延迟会飙到 5 秒以上——必须尽量做流式管线重叠（streaming pipeline）。"
    },
    {
      anchor: "Where to get models",
      title: "模型获取渠道与合规排雷：Hugging Face、ModelScope 与 OpenRouter",
      badge: "选型第 4 关 · 渠道与法务",
      md: String.raw`选型不仅是技术问题，也是**供应链与法务问题**。原文对比了三个定位截然不同的入口：

| 平台 | 定位 | 最佳使用时机 | 工程排雷清单 |
| :--- | :--- | :--- | :--- |
| **Hugging Face** | 全球开源模型默认主库，各大推理框架原生直连 | 几乎所有自建推理的正式拉取源 | 区分 **Open vs Gated**（需申请权限 + 配置 ` + "`HF_TOKEN`" + String.raw`）；严查 License（Apache-2.0 / MIT vs 限制月活/禁商用的自定义协议） |
| **ModelScope（魔搭）** | 阿里运营的开源模型社区，中文/多模态生态极强 | 面向中文用户、国内机房拉取加速、或某些国产模型首发期 | 部分模型会先发 ModelScope 再同步 HF，生产 CI/CD 建议自建内网制品库镜像，勿强依赖外网实时拉取 |
| **OpenRouter** | 统一 API 聚合与路由层（非权重下载站） | 早期原型、多模型盲测 A/B 对比、验证业务闭环 | 数据经过第三方聚合层，**不能替代自建推理栈**来换取极致延迟、数据主权与大规模成本优势 |`,
      readTip: "重点精读左侧 Hugging Face 小节里关于 Gated 模型和 License 的警示段落——上线前一天被法务卡掉许可协议，比调优失败痛十倍。",
      pitfall: "生产环境千万不要在容器冷启动时直接从公网 Hugging Face 现下 140GB 权重——不仅冷启动慢到几十分钟，一旦上游仓库改名、限流或撤稿，整个扩容链路会直接瘫痪。"
    },
    {
      anchor: "Model weight formats",
      title: "权重文件格式：为什么生产只认 Safetensors，端侧偏爱 GGUF？",
      badge: "选型第 5 关 · 交付格式",
      md: String.raw`下载开源模型时，你会看到 3 种常见后缀，它们直接决定了**安全性、加载速度与适配框架**：

1. **PyTorch Checkpoints（` + "`.bin`" + String.raw` / ` + "`.pt`" + String.raw`）—— 历史包袱，尽量避开**
   - 基于 Python ` + "`pickle`" + String.raw` 序列化，加载时存在**任意代码执行（RCE）安全漏洞**；且需要反序列化拷贝，大模型冷启动慢。
2. **Safetensors（` + "`model-00001-of-00004.safetensors`" + String.raw`）—— 生产推理唯一推荐标配**
   - 纯张量二进制布局，杜绝恶意代码执行；支持操作系统级 **memory mapping（` + "`mmap`" + String.raw`）** 零拷贝高速加载；被 vLLM、SGLang、TensorRT-LLM、MAX 全面原生支持。
   - 大模型按分片（shard）存放，并附带 ` + "`model.safetensors.index.json`" + String.raw` 作为目录表，记录「第几层的哪个权重矩阵在第几个分片里」——排查缺分片或改权重时必看这个 JSON。
3. **GGUF（如 ` + "`model.Q4_K_M.gguf`" + String.raw`）—— 本地/端侧/CPU 推理首选**
   - 单文件打包权重与元数据，专为 ` + "`llama.cpp`" + String.raw` 体系优化，天然主打 4/5/8-bit 量化（` + "`Q4_K_M`" + String.raw` 代表 4-bit K-quant 中等精度平衡档），非常适合笔记本和低显存单卡。`,
      readTip: "左侧给出的 `model.safetensors.index.json` 和 `model.Q4_K_M.gguf` 命名示例非常实用，日后下权重校验文件完整性时直接用得上。",
      pitfall: "切勿把同一个模型的 .bin 和 .safetensors 两套权重同时留在磁盘里——不仅白占双倍存储和拉取带宽，部分加载器配置不当时还会优先踩到慢吞吞的 .bin。"
    },
    {
      anchor: "FAQs",
      title: "看懂让人头晕的 LLM 命名密码（并修正原文一处细节）",
      badge: "速查技巧 · 命名解剖",
      md: String.raw`看到一长串名字如 ` + "`Qwen3.6-35B-A3B-Instruct-FP8-2507`" + String.raw`，5 秒拆解出全部工程信息：

- **家族与代际**（` + "`Qwen3.6`" + String.raw`）：决定架构特性（如是否用 GQA、MLA、长上下文 RoPE 方案）与引擎支持进度。
- **总参数量**（` + "`35B`" + String.raw`）：$35 \times 10^9$ 参数，直接决定 **VRAM 权重底线**。
- **MoE 激活参数**（` + "`A3B`" + String.raw`）：` + "`A`" + String.raw` = Active，每个 token 仅激活 $3\text{B}$ 参数，直接决定 **单 token 算力与读取量**。
- **对齐阶段**（` + "`Instruct`" + String.raw` / ` + "`it`" + String.raw` / ` + "`Thinking`" + String.raw` / ` + "`Base`" + String.raw`）：决定能否直接接生产对话或推理链。
- **量化标记**（` + "`FP8`" + String.raw` / ` + "`AWQ`" + String.raw` / ` + "`GPTQ`" + String.raw` / ` + "`Q4_K_M`" + String.raw`）：决定每参数字节数与硬件指令集门槛。
- **发布时间戳**（` + "`2507`" + String.raw` / ` + "`0528`" + String.raw`）：区分小版本权重刷新，生产部署务必锁定具体 commit hash 或带日期版本号，别追漂移的 ` + "`latest`" + String.raw`。`,
      readTip: "读左侧 FAQ 的最后两条时，对照上面 6 个槽位，顺手把你在 Hugging Face 收藏夹里最常用的 2 个模型名拆解一遍。",
      pitfall: "细心读左侧原文最后两行会发现一个小瑕疵：原文拿 Qwen3.5-35B-A3B 举例，却把那两个数字解释成「总专家数 / 激活专家数」。准确来说，35B-A3B 指的是「总参数量 35B / 每次激活参数量 3B」；只有像 Mixtral-8x7B 这种乘号命名，前面的 8 才指总专家数。"
    }
  ],
  checks: [
    {
      q: "DeepSeek-V3.2 是 685B 总参数、37B 激活参数的 MoE 模型。如果只服务 1 个用户，能否用单张 80GB H100（FP8 精度）跑起来？为什么？",
      a: String.raw`**绝对装不下。** 因为路由是动态的，每个 token 可能命中任意专家，所以全部 $685\text{B}$ 参数都必须常驻显存。FP8 下仅权重就需要约 $685\text{ GB}$，至少需要 **8× H200 (141GB)** 或 **8× MI300X (192GB)** 才能装下权重并留出 KV Cache 空间；37B 激活参数省的是单 token 的读取时间与 FLOPs，不是总显存容量。`
    },
    {
      q: "为什么云端高并发生产服务普遍采用 Safetensors 而非 PyTorch .bin 或 GGUF？",
      a: String.raw`1. 相比 ` + "`.bin`" + String.raw`：Safetensors 消除了 ` + "`pickle`" + String.raw` 反序列化的任意代码执行安全风险，并通过 ` + "`mmap`" + String.raw` 显著加快大模型冷启动加载速度；
2. 相比 GGUF：GGUF 主要针对 ` + "`llama.cpp`" + String.raw` 的 CPU/单用户/小显存端侧推理优化，而云端高并发引擎（vLLM、SGLang、TensorRT-LLM、MAX）围绕 Safetensors + FP8/INT4 张量核心算子构建了最高效的连续批处理与多卡并行管线。`
    }
  ]
});
