window.IEGuide.register("books/web-books/llm-inference-handbook/docs/getting-started/index.mdx", {
  title: "部署规划总览：先算账，再选型，最后拍板架构",
  enTitle: "Planning your deployment",
  book: "LLM Inference Handbook",
  group: "hb-getting-started",
  groupLabel: "LLM Inference Handbook · 选型与上手",
  readMin: 6,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "diataxis",
  modelLabel: "Diátaxis · 体裁分治与决策查表",
  modelShort: "Diátaxis 决策",
  modelWhy: "本页是整章的目录索引与规划入口，最适合用 Diátaxis 参考手册视角，把 7 篇独立文档收束成一条有严格先后依赖的 5 步工程决策流水线，避免团队逆序踩坑。",
  tldr: String.raw`上线生产级 LLM 不是挑一个最火的模型直接买卡，而是按 **「是否自建 → 选模型 → 算显存 → 选 GPU → 选推理框架 → 定部署形态」** 的依赖链逐级收口——任何一步反着拍板，都会把硬件预算和 SLA 锁死在错误区间。`,
  crux: String.raw`为什么很多团队买完 8 张 GPU 才发现「模型能加载却扛不住 20 个并发」，或签完一年包卡合同后账单比直接调 Serverless API 还贵 3 倍？根源在于把这 7 篇文档当成互不相关的并列清单，而不是**环环相扣的约束传播链**。`,
  related: [
    { href: "ch/03-memory.html", label: "第 03 章 · 显存账本与并发上限" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务、SLO 与成本核算" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 云端 GPU 实操选卡指南" }
  ],
  glossary: [
    { en: "Self-hosted Inference", zh: "自托管推理", hint: "自己在云 GPU、私有 VPC 或本地机房部署并维护模型与推理引擎" },
    { en: "Serverless API", zh: "无服务器 API", hint: "按输入/输出 token 用量付费的托管端点，零运维但可控性与隐私受限" },
    { en: "BYOC", zh: "自带云部署", hint: "Bring Your Own Cloud：厂商管控制面编排，数据与 GPU 留在你的云 VPC 内" },
    { en: "On-prem", zh: "本地私有化机房", hint: "模型、算力与网络全在企业自有数据中心内，适用于强合规或离线场景" },
    { en: "VRAM Headroom", zh: "显存余量", hint: "扣除静态权重后留给动态 KV Cache、激活值与框架缓冲的可用显存空间" },
    { en: "Inference Framework", zh: "推理框架/引擎", hint: "负责连续批处理、PagedAttention、流式输出与多卡并行的运行时软件层" }
  ],
  heroViz: {
    type: "svg",
    title: "LLM 生产部署 5 步依赖链（7 篇子文档串联视图）",
    sub: "每一环节的输出都是下一环节的硬约束；若第 ③ 步显存或带宽超预算，必须沿底部回溯环回到第 ①② 步降精度或换架构。",
    svg: `<svg viewBox="0 0 640 252" role="img" aria-label="LLM 生产部署 5 步决策流程图：选模型、算显存、选 GPU、选引擎、定部署形态及反馈闭环">
      <defs>
        <marker id="gs-idx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
        </marker>
        <marker id="gs-idx-back" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-warn)"/>
        </marker>
      </defs>

      <text x="20" y="28" font-size="13" font-weight="600" fill="var(--fig-ink)">从业务需求到生产落地的 5 步约束传播链</text>
      <text x="620" y="28" font-size="11" text-anchor="end" fill="var(--fig-muted)">对应本节 7 篇子文档</text>

      <!-- Step 1 -->
      <rect x="18" y="48" width="104" height="94" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
      <text x="70" y="68" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-a)">STEP 1</text>
      <text x="70" y="89" font-size="13" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">选模型架构</text>
      <text x="70" y="109" font-size="11" text-anchor="middle" fill="var(--fig-muted)">Dense vs MoE</text>
      <text x="70" y="127" font-size="11" text-anchor="middle" fill="var(--fig-muted)">Safetensors/GGUF</text>

      <line x1="122" y1="95" x2="140" y2="95" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#gs-idx-arr)"/>

      <!-- Step 2 -->
      <rect x="144" y="48" width="104" height="94" rx="8" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
      <text x="196" y="68" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-c)">STEP 2</text>
      <text x="196" y="89" font-size="13" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">算显存账本</text>
      <text x="196" y="109" font-size="11" text-anchor="middle" fill="var(--fig-muted)">权重 + KV Cache</text>
      <text x="196" y="127" font-size="11" text-anchor="middle" fill="var(--fig-muted)">并发与精度预算</text>

      <line x1="248" y1="95" x2="266" y2="95" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#gs-idx-arr)"/>

      <!-- Step 3 -->
      <rect x="270" y="48" width="104" height="94" rx="8" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.5"/>
      <text x="322" y="68" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-a)">STEP 3</text>
      <text x="322" y="89" font-size="13" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">选 GPU 硬件</text>
      <text x="322" y="109" font-size="11" text-anchor="middle" fill="var(--fig-muted)">容量 / HBM 带宽</text>
      <text x="322" y="127" font-size="11" text-anchor="middle" fill="var(--fig-muted)">FP8/FP4 与 NVLink</text>

      <line x1="374" y1="95" x2="392" y2="95" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#gs-idx-arr)"/>

      <!-- Step 4 -->
      <rect x="396" y="48" width="104" height="94" rx="8" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
      <text x="448" y="68" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-good)">STEP 4</text>
      <text x="448" y="89" font-size="13" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">选推理引擎</text>
      <text x="448" y="109" font-size="11" text-anchor="middle" fill="var(--fig-muted)">vLLM / SGLang</text>
      <text x="448" y="127" font-size="11" text-anchor="middle" fill="var(--fig-muted)">MAX / TRT-LLM</text>

      <line x1="500" y1="95" x2="518" y2="95" stroke="var(--fig-muted)" stroke-width="1.5" marker-end="url(#gs-idx-arr)"/>

      <!-- Step 5 -->
      <rect x="522" y="48" width="100" height="94" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
      <text x="572" y="68" font-size="11" font-weight="600" text-anchor="middle" fill="var(--fig-good)">STEP 5</text>
      <text x="572" y="89" font-size="13" font-weight="600" text-anchor="middle" fill="var(--fig-ink)">定部署形态</text>
      <text x="572" y="109" font-size="11" text-anchor="middle" fill="var(--fig-muted)">Serverless</text>
      <text x="572" y="127" font-size="11" text-anchor="middle" fill="var(--fig-muted)">BYOC / On-prem</text>

      <!-- Feedback loop -->
      <path d="M 322 142 L 322 174 L 196 174 L 196 146" fill="none" stroke="var(--fig-warn)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#gs-idx-back)"/>
      <text x="259" y="194" font-size="11" text-anchor="middle" fill="var(--fig-warn)">显存/预算超标 → 降精度(FP8/INT4)或换 MoE 回算</text>

      <!-- Bottom prerequisite ribbon -->
      <rect x="18" y="210" width="604" height="28" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1"/>
      <text x="320" y="228" font-size="11" text-anchor="middle" fill="var(--fig-ink)">总闸门：先用「Serverless vs 自建」算盈亏，确认需要自建后再执行 STEP 1→4，并用 BYOC / On-prem 落地 STEP 5</text>
    </svg>`,
    caption: "读图抓手：箭头向右表示硬约束向下传递（例如模型总参数与精度决定显存下限，显存与带宽决定 GPU 型号，GPU 厂商决定框架候选集）；虚线回环表示预算超标时的工程折中路径。"
  },
  sections: [
    {
      anchor: "Planning your deployment",
      title: "按团队阶段导航：这 7 篇文档应该按什么顺序读？",
      badge: "Diátaxis 决策导航",
      md: String.raw`左侧英文原页是 Docusaurus 的目录卡片页，列出了 **Getting Started（部署规划）** 板块的全部 7 篇实战指南。很多工程师容易从第一眼看到的「选 GPU」或「选框架」直接切入，但这 7 篇其实按 **3 条决策主线** 分工：

1. **经济与边界闸门（先决定要不要自己扛集群）**：
   - *Serverless vs. self-hosted LLM inference*：用真实月调用量和峰谷比算账，判断是否该继续用托管 API。
   - *Bring Your Own Cloud (BYOC)*：既想要厂商托管编排、又要数据留在自有 VPC 时的中间解。
   - *On-prem LLM deployments*：合规红线、物理断网或超稳态流量下的本地机房全账本。
2. **技术容量链（模型 → 显存 → 硬件的硬约束闭环）**：
   - *Choosing the right model*：先锁业务能力、Base/Instruct/Chat、Dense vs MoE 与权重格式。
   - *Calculating GPU memory for serving LLMs*：再按权重 + KV Cache + 预留余量算出真实 VRAM 需求。
   - *Choosing the right GPU*：最后按显存容量、HBM 带宽、原生精度（FP8/FP4）与互联挑选具体卡型。
3. **软件执行层（把硬件算力兑现成 TTFT 与吞吐）**：
   - *Choosing the right inference framework*：在 vLLM / SGLang / MAX / TensorRT-LLM / llama.cpp 之间匹配模型、硬件与业务特性。`,
      viz: {
        type: "decision",
        title: "按团队现状快速分诊：你现在应该先读哪几篇？",
        sub: "点击最接近你当前阶段的场景，直接给出推荐阅读顺序与现阶段该刻意跳过的坑。",
        choices: [
          {
            label: "0 → 1 原型验证",
            metrics: [
              { label: "首读篇目", value: "Serverless + 选模型", tone: "good" },
              { label: "推荐形态", value: "托管 API / OpenRouter", tone: "accent" },
              { label: "预计落地", value: "1 天内", tone: "good" }
            ],
            summary: String.raw`业务价值和 Prompt 流程尚未跑通前，**任何买卡和搭集群都是过早优化**。先把精力花在选对模型家族与验证效果上。`,
            recommend: String.raw`1. 先读 **Serverless vs. self-hosted**，明确当前阶段留在 API 的合理性。\n2. 再读 **Choosing the right model**，用 OpenRouter 或本地 Ollama 快速横向对比不同模型能力与延迟。`,
            avoid: String.raw`不要在还没测出真实 token 分布和日均调用量前，就花两周折腾多机 TensorRT-LLM 或采购本地服务器。`
          },
          {
            label: "API 账单爆炸想自建",
            metrics: [
              { label: "首读篇目", value: "算显存 → 选 GPU → 选框架", tone: "accent" },
              { label: "关键指标", value: "峰谷比 & 平均利用率", tone: "warn" },
              { label: "核心杠杆", value: "量化 + 连续批处理", tone: "good" }
            ],
            summary: String.raw`月 API 支出已经超过数张包月 GPU 租金，且流量相对平稳，此时应按**显存→卡型→框架**的顺序完成技术选型与压测。`,
            recommend: String.raw`1. 用 **Calculating GPU memory** 算清权重 + 生产级 KV Cache 并发所需总显存。\n2. 读 **Choosing the right GPU** 对照 HBM 带宽与 FP8 支持。\n3. 读 **Choosing the right inference framework** 选出 2 个候选引擎做真实流量压测。`,
            avoid: String.raw`不要只拿「权重大小 ≤ 显存容量」就拍板单卡——漏算长上下文 KV Cache 会让你上线第一天就 OOM 或并发卡死在个位数。`
          },
          {
            label: "金融/医疗强合规企业",
            metrics: [
              { label: "首读篇目", value: "BYOC + 模型许可 + 选 GPU", tone: "accent" },
              { label: "核心红线", value: "数据不出 VPC", tone: "bad" },
              { label: "隐藏雷区", value: "Gated 模型商业协议", tone: "warn" }
            ],
            summary: String.raw`业务数据（客户记录、病历、财报）严禁流出私有网络，同时团队缺乏 24/7 维护底层 GPU 集群的专职 InferenceOps 人员。`,
            recommend: String.raw`1. 优先读 **Bring Your Own Cloud (BYOC)**，用「控制面托管 + 数据面留 VPC」兼顾合规与迭代速度。\n2. 读 **Choosing the right model** 的许可与 Gated 检查清单，避开非商用协议。`,
            avoid: String.raw`不要把「有合规要求」直接等同于「必须自建物理机房」——先评估 VPC 内 BYOC 能否过审，往往能省下半年基建周期。`
          },
          {
            label: "涉密断网 / 超大稳态流量",
            metrics: [
              { label: "首读篇目", value: "On-prem + GPU 互联 + 框架", tone: "warn" },
              { label: "核心指标", value: "3 年 TCO 与 PUE", tone: "warn" },
              { label: "关键瓶颈", value: "NVLink / IB 与运维人才", tone: "bad" }
            ],
            summary: String.raw`物理离线（Air-gapped）或 7×24 高负载稳态集群，已经具备长期硬件采购预算与专职运维团队。`,
            recommend: String.raw`1. 先读 **On-prem LLM deployments** 盘点电力、散热、网络、备件与人才的隐性全成本。\n2. 精读 **Choosing the right GPU** 的机内 NVLink 与机间 InfiniBand 互联要求。`,
            avoid: String.raw`不要按消费级或 PCIe 散卡拼装多机 70B/671B 集群——互联带宽差 7 倍会直接吃光并行加速收益。`
          }
        ],
        caption: "用法建议：先锁定你所在的业务阶段，再点左侧卡片直达对应章节，无需线性硬啃全部 7 篇。"
      },
      readTip: "左侧原页本身很短，真正的内容在它下方渲染出的 7 张子文档卡片里；把本页当作整个部署规划板块的总控仪表盘即可。",
      pitfall: "最常见的反模式是「硬件先行」——先按预算买了几张卡，后来才发现要跑的模型原生权重是 FP8 而手头是 A100，或者单卡显存刚好装下权重却装不下生产并发的 KV Cache。"
    },
    {
      anchor: "",
      title: "部署规划 5 大环节硬约束对照总表",
      badge: "Reference 速查表",
      md: String.raw`把这 7 篇的核心取舍压缩成一张架构评审前的 **Checklist**，每次做立项或扩容评审时逐项核对：

| 规划环节 | 必须先明确的输入条件 | 决胜硬指标 | 最容易踩的翻车点 |
| :--- | :--- | :--- | :--- |
| **① 选模型** | 任务类型、多模态需求、商用许可 | 质量达标下的最小**激活参数**与总参数 | 误以为 MoE 激活参数小 = 显存占用小；忽略 Gated 商用限制 |
| **② 算显存** | 目标上下文长度、峰值并发数、精度 | $\text{权重} + \text{KV Cache} + \text{10–20\% 预留} \le \text{VRAM}$ | 拿「权重 × 1.2」套长上下文高并发，线上直接 OOM |
| **③ 选 GPU** | Decode 延迟 SLA、Prefill 长度、卡数 | Decode 看 **HBM 带宽**；Prefill 看 **FLOPS**；多卡看 **NVLink** | 只看宣传峰值稀疏 TFLOPS；在 A100 上硬跑原生 FP8 模型 |
| **④ 选框架** | 模型新旧、硬件厂商、前缀复用/工具调用 | Day-0 支持度、真实业务流量压测 P99 TTFT / ITL | 拿 Ollama 扛多并发生产流量；新项目误选进入维护期的 TGI |
| **⑤ 定形态** | 日均 token、峰谷比、合规红线、运维人力 | 含闲置税的真实单百万 token 综合成本 | 只比纯 GPU 租金与 API 单价，忽略 3–5× 峰谷闲置和冷启动成本 |`,
      readTip: "每读完后续 7 篇中的一篇，都可以回到这张总表核对对应那一行，确认自己已经掌握了该环节的量化判据。",
      pitfall: "5 个环节并非一次性单向瀑布——当新模型发布（如从 Dense 转向高稀疏 MoE，或原生 FP4 权重普及）时，显存与算力平衡点会整体漂移，需要重新走一遍闭环。"
    }
  ],
  checks: [
    {
      q: "为什么部署规划必须按「模型 → 显存 → GPU → 框架」的顺序，而不能先买最便宜的 GPU 再挑模型？",
      a: String.raw`因为每一层的硬约束向下传播：
1. 模型架构与参数量决定静态权重大小与每 token 的 KV Cache 增量；
2. 两者叠加上下文长度和峰值并发后，才决定所需的最低 VRAM 容量与是否需要多卡；
3. 模型量化格式（如原生 FP8 / FP4）直接筛掉不支持该硬件指令集的老卡（如 A100 不支持原生 FP8）；
4. GPU 厂商（NVIDIA vs AMD）又直接决定推理框架的候选范围（如 TensorRT-LLM 仅支持 NVIDIA）。逆序决策必然导致硬件与模型错配。`
    },
    {
      q: "在什么情况下应该跳出「纯 Serverless API」与「纯本地机房」的二元对立？",
      a: String.raw`当团队同时面临 **数据合规不出域**（金融、医疗、企业私有知识库 RAG）与 **缺乏专职底层 GPU 运维团队** 两个约束时，应优先评估 **BYOC（Bring Your Own Cloud）**：把数据平面与 GPU 留在自己云账号的 VPC 内，把编排调度和升级维护交给厂商控制面。`
    }
  ]
});
