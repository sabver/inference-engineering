/* 伴读解说：How to Scale Your Model — Part 11: Conclusions and Further Reading
   体裁：Diátaxis Reference | 主心智模型：Whole Game（终局复盘闭环）+ Diátaxis 进阶路线查表 */
window.IEGuide.register("books/web-books/scaling-book/conclusion.md", {
  title: "全书终局复盘与进阶书单",
  enTitle: "Conclusions and Further Reading",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 10,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "wholegame",
  modelLabel: "Whole Game · 先打整场球再剥洋葱",
  modelShort: "整场球",
  secondaryModelLabel: "辅以 Diátaxis 进阶路由",
  modelWhy: "全书收官页没有新公式，真正价值在于把前面 11 章的硬件、通信、数学、训练、推理与 Profiling 拧成同一套第一性原理闭环，并按你的下一个实战目标精准指路延伸阅读。",
  tldr: String.raw`读完《How to Scale Your Model》的核心收获不是背下几十个公式，而是建立一套**可手算的硬件-通信-模型统一账本**：拿到任意芯片与模型，3 分钟内先用 Roofline 与临界批 $B_{\text{crit}}$ 定出性能天花板，再用 XProf/Profiler 抓出离天花板还差的那一截。`,
  crux: String.raw`从「看完一整本 Scaling Book」到「明天就能在真实 GPU/TPU 集群上定位瓶颈、做选型决策」，最该把哪 5 条核心心法刻进肌肉记忆？接下来 15 篇推荐延伸阅读又该先读哪几篇？`,
  related: [
    { label: "教程 Ch00 · 推理工程全景坐标系", href: "ch/00-what-is-inference-engineering.html" },
    { label: "附录 B · 全教程估算公式工具箱", href: "ch/B-formulas.html" },
    { label: "附录 C · 本地论文与书目索引", href: "ch/C-sources.html" }
  ],
  glossary: [
    { en: "First-Principles Scaling", zh: "第一性原理扩展分析", hint: "从 FLOPs/s、HBM 带宽、互联带宽三个物理常数出发反推最优并行与批大小" },
    { en: "Systems View of the Transformer", zh: "Transformer 系统视角", hint: "不把模型看作抽象公式，而是看作矩阵乘、KV 状态、片上缓存与集合通信的调度图" },
    { en: "Pallas / Triton / CUDA", zh: "三层自定义 Kernel 生态", hint: "TPU 侧写 Pallas，GPU 侧写 Triton 或 CUDA/CUTLASS，底层目标同样是减少 HBM 往返" },
    { en: "GSPMD / Sharded Einsum", zh: "张量分片统一语言", hint: "无论 JAX 还是 PyTorch，多卡并行本质都是同一套切分维度与集合通信原语" }
  ],
  heroViz: {
    type: "svg",
    title: "全书知识闭环终局蓝图：从 3 个物理常数到线上吞吐-延迟前沿",
    sub: "每一章都不是孤立知识点，而是同一条因果链上的一环——遇到线上问题时，按虚线逆向回溯即可定位根因。",
    svg: `<svg viewBox="0 0 640 278" role="img" aria-label="How to Scale Your Model 全书 12 章知识闭环蓝图">
      <defs>
        <marker id="arr-conc-1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
        </marker>
        <marker id="arr-conc-2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-muted)"/>
        </marker>
      </defs>

      <!-- Row 1: Physical Foundations -->
      <rect x="20" y="18" width="184" height="62" rx="9" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.6"/>
      <text x="112" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">1. 屋顶线 Roofline</text>
      <text x="112" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">FLOPs/s · HBM · 临界批</text>
      <text x="112" y="72" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Part 1 · 算 vs 搬下界</text>

      <line x1="204" y1="49" x2="226" y2="49" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#arr-conc-1)"/>

      <rect x="228" y="18" width="184" height="62" rx="9" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.6"/>
      <text x="320" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">2. 芯片与互联拓扑</text>
      <text x="320" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TPU Torus / GPU NVLink</text>
      <text x="320" y="72" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Part 2 &amp; 12 · 硬件常数</text>

      <line x1="412" y1="49" x2="434" y2="49" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#arr-conc-1)"/>

      <rect x="436" y="18" width="184" height="62" rx="9" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.6"/>
      <text x="528" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">3. 矩阵分片与集合通信</text>
      <text x="528" y="58" text-anchor="middle" font-size="11" fill="var(--fig-muted)">AllGather / ReduceScatter</text>
      <text x="528" y="72" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Part 3 · 4 条切分法则</text>

      <!-- Down arrow to Row 2 -->
      <line x1="528" y1="80" x2="528" y2="106" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#arr-conc-1)"/>

      <!-- Row 2: Model Math -> Training / Inference -->
      <rect x="436" y="108" width="184" height="62" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.6"/>
      <text x="528" y="130" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">4. Transformer 算账</text>
      <text x="528" y="148" text-anchor="middle" font-size="11" fill="var(--fig-muted)">6ND 训练 · KV Cache 显存</text>
      <text x="528" y="162" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Part 4 · 算力与字节清单</text>

      <line x1="436" y1="139" x2="414" y2="139" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#arr-conc-1)"/>

      <rect x="228" y="108" width="184" height="62" rx="9" fill="var(--fig-surface)" stroke="var(--fig-good)" stroke-width="1.8"/>
      <text x="320" y="130" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">5. 训练 &amp; 推理系统设计</text>
      <text x="320" y="148" text-anchor="middle" font-size="11" fill="var(--fig-muted)">FSDP/TP/PP · Prefill/Decode</text>
      <text x="320" y="162" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Part 5–8 · LLaMA 3 实战</text>

      <line x1="228" y1="139" x2="206" y2="139" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#arr-conc-1)"/>

      <rect x="20" y="108" width="184" height="62" rx="9" fill="var(--fig-surface)" stroke="var(--fig-warn)" stroke-width="1.6"/>
      <text x="112" y="130" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">6. 代码落地与 Profiling</text>
      <text x="112" y="148" text-anchor="middle" font-size="11" fill="var(--fig-muted)">JAX shard_map · XProf</text>
      <text x="112" y="162" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Part 9–10 · 实测对账闭环</text>

      <!-- Feedback loop bar at bottom -->
      <path d="M 112 170 L 112 204 L 528 204" fill="none" stroke="var(--fig-muted)" stroke-width="1.4" stroke-dasharray="5 4"/>
      <line x1="112" y1="204" x2="112" y2="83" stroke="var(--fig-muted)" stroke-width="1.4" stroke-dasharray="5 4" marker-end="url(#arr-conc-2)"/>
      <rect x="132" y="218" width="376" height="44" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
      <text x="320" y="237" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">终局工作流：先手算 Roofline 下界 → 再跑 Profiler 找偏差</text>
      <text x="320" y="253" text-anchor="middle" font-size="11" fill="var(--fig-muted)">实测与理论下界差 2 倍以上？一定存在未重叠通信、Host 阻塞或小算子碎片</text>
    </svg>`,
    caption: "这张闭环图浓缩了整本《How to Scale Your Model》的方法论：永远先在纸上算出硬件极限，再进集群用 Profiler 追回流失的利用率。"
  },
  sections: [
    {
      anchor: "Acknowledgments",
      title: "致谢背后藏着全书的「工程血统」——别漏掉 Part 12 GPU 篇",
      badge: "① 溯源与补完",
      md: String.raw`致谢名单里点出的四位先驱（James Bradbury、Reiner Pope、Noam Shazeer、Blake Hechtman）正是论文 **《Efficiently Scaling Transformer Inference》**（即本地论文包 <code>papers/01-foundations/efficiently-scaling-transformer-inference.pdf</code>）的核心作者群体——可以说，整本 Scaling Book 就是那篇经典论文从 TPU 推理一路扩写到完整硬件、分片、训练、Profiling 的教科书化版本。

更重要的是原文致谢末尾用橙色提示框强调的那一句：**如果你平时用 NVIDIA GPU，千万别在这里停下，继续去读全书最新补上的 Part 12（<code>gpus.md</code>）！** 本书前 11 章以 TPU（MXU + 2D/3D Torus ICI）作为主讲载体，而 Part 12 把同一套 Roofline 与集合通信分析完整平移到了 H100 / B200 / GB200 NVL72 + NVLink + InfiniBand Fat-Tree 上。`,
      readTip: "看一眼原文末尾的 announce 框即可快速跳转到 Part 12 GPUs；如果只关心推理落地，现在已经可以把 Part 1 + Part 4 + Part 7 + Part 8 + Part 12 串成一套完整心智框架。",
      pitfall: "不要把本书的 TPU 结论机械套到 GPU 上：TPU 是 2D/3D Torus 环形互联，GPU 节点内是全互连 NVSwitch、跨节点是 Fat-Tree InfiniBand，二者集合通信拓扑与跳数成本完全不同。"
    },
    {
      anchor: "Further Reading",
      title: "15 份延伸阅读怎么挑？按你的下一个实战目标精准路由",
      badge: "② Diátaxis 进阶路由",
      md: String.raw`原文一口气列了 **15 份含金量极高的进阶资料**，一口全吞只会消化不良。按 **Diátaxis 目标分治**，把它们拆成 4 条互不干扰的进阶路线，并且标注了哪些**已经躺在本项目本地资料库里**：

| 进阶方向 | 原文推荐的必读条目 | 核心补全什么短板 |
|---|---|---|
| **① GPU 推理与第一性原理** | *Making Deep Learning Go Brrrr*（Horace He）、*Efficiently Scaling Transformer Inference*（**本地已有 PDF**）、*Transformer Inference Arithmetic*（Kipply） | 把 TPU 视角的 Roofline 彻底落到 PyTorch / NVIDIA GPU 与自回归生成算账上 |
| **② 底层 Kernel 与硬件微架构** | *How to Optimize a CUDA Matmul Kernel*（Simon Boehm）、*Writing TPU Kernels with Pallas*、*TPU Deep Dive*、*Domain-Specific Architectures* | 从宏观 Roofline 下钻到片上共享内存（SMEM）、寄存器、Warp 分块与指令流水线 |
| **③ 大规模并行与 PyTorch 实战** | *HuggingFace Ultra-Scale Playbook*（**本地已有 PDF**）、*ezyang's Sharding with Einsum*、*Anatomy of Collective Communication*、*Stanford CS336*（**路线图已收录**） | 把本书的 JAX/GSPMD 理论无缝映射到 PyTorch FSDP2 / Megatron / 真实多卡集群 |
| **④ 生产基础设施与集群运维** | *Stas Bekman's ML Engineering Handbook* | 补上本书刻意未写的部分：云厂商 GPU 选型谈判、节点故障处理、实测硬件吞吐与集群运维 |

点击下方交互路由台，直接按你当前的工程目标锁定下一步最该翻开的 2–3 份资料：`,
      viz: {
        type: "decision",
        title: "读完本书后的下一步：4 条进阶实战路线分诊台",
        sub: "别同时开 15 个浏览器标签页——按你未来 2 周最想攻克的真实工程任务选 1 条路即可。",
        choices: [
          {
            label: "深耕 GPU 推理引擎与部署",
            summary: String.raw`你的核心目标是把 vLLM / SGLang / TRT-LLM 调到极致，算准 TTFT / TPOT / 并发与成本。`,
            recommend: String.raw`1. 先补完本书 **Part 12 (<code>gpus.md</code>)**；\n2. 精读本地论文 <code>efficiently-scaling-transformer-inference.pdf</code>；\n3. 回到本阅读器刷 *LLM Inference Handbook* 的 <code>inference-optimization</code> 与 <code>infrastructure-and-operations</code> 分册。`,
            avoid: String.raw`暂时跳过 Pallas TPU Kernel 与超大规模训练（Applied Training / Ultra-Scale 训练细节），避免分散注意力。`,
            metrics: [
              { label: "首选本地资料", value: "gpus.md + Handbook", tone: "accent" },
              { label: "核心补强", value: "GPU 互联 + Serving 调度", tone: "good" }
            ]
          },
          {
            label: "下钻手写高性能 Kernel",
            summary: String.raw`你想看懂 FlashAttention / GEMM 为什么能跑满 80% Tensor Core，甚至自己写 Triton / CUDA / Pallas 算子。`,
            recommend: String.raw`1. 精读 Simon Boehm 的 **CUDA Matmul Worklog**（GPU 界最经典的 Build-to-Understand 教程，10 步逼近 cuBLAS）；\n2. 做 **Stanford CS336 Assignment 2**（Triton 实现 FlashAttention-2）；\n3. 配合本阅读器 Handbook 的 <code>gpu-architecture-fundamentals</code> 4 篇。`,
            avoid: String.raw`不要在还没搞清 Memory Coalescing、SMEM Bank Conflict 和 Occupancy 之前直接硬啃 CUTLASS 源码。`,
            metrics: [
              { label: "代表作", value: "CUDA Matmul Worklog", tone: "accent" },
              { label: "实战作业", value: "CS336 A2 (Triton FA2)", tone: "good" }
            ]
          },
          {
            label: "攻克 PyTorch 多机训练与并行",
            summary: String.raw`你要在 NVIDIA 多机集群上跑大参数训练或微调，需要把本书的分片数学落到 PyTorch 生态。`,
            recommend: String.raw`1. 翻开本地 <code>books/free/Ultra-Scale-Playbook.pdf</code>（4,000+ 次 GPU 实测实验，本书最佳 GPU 姐妹篇）；\n2. 读 **ezyang 的 Sharding with Einsum** 与 **Anatomy of Collective Communication** 补齐多维集合通信细节。`,
            avoid: String.raw`不要死记某框架旧版 API 参数，先把本书 Part 3/5 的通信隐藏条件与临界批套进新框架里验算。`,
            metrics: [
              { label: "首选本地书", value: "Ultra-Scale Playbook", tone: "accent" },
              { label: "核心补强", value: "GPU FSDP / TP / PP / CP", tone: "good" }
            ]
          },
          {
            label: "真机集群运维与容量落地",
            summary: String.raw`你负责真实线上集群稳定性、采购选卡、成本核算、故障恢复与硬件压测。`,
            recommend: String.raw`1. 速查 **Stas Bekman 的 ML Engineering Handbook**（硬件压测脚本、故障排查、云采购经验全在一处）；\n2. 结合本教程 **Ch13 服务工程** + **附录 E 云环境搭建**，亲手跑通实测压测与容量规划表。`,
            avoid: String.raw`不要只看纸面 TFLOPS 标称值签合同——务必用真实模型和目标 ISL/OSL 跑 Goodput 压测。`,
            metrics: [
              { label: "首选参考", value: "ML Engineering Handbook", tone: "accent" },
              { label: "关键验证", value: "实测带宽 + Goodput", tone: "good" }
            ]
          }
        ]
      },
      readTip: "左侧 15 个链接里，标记 [2211.05102] 和 HuggingFace Ultra-Scale Playbook 的两份已经下载在本项目 books/ 和 papers/ 目录，无需翻墙即可离线打开。",
      pitfall: "很多工程师读完理论就忍不住想买卡或租大模型机器才肯动手——原文特意提醒：大量 Roofline 估算、小矩阵微基准和单卡实验在普通环境甚至纸笔上就能验证核心规律。"
    },
    {
      anchor: "Feedback",
      title: "开源共创：用实战反例去检验书里的每一条估算",
      badge: "③ 验证与闭环",
      md: String.raw`本书本身托管在 GitHub（<code>jax-ml/scaling-book</code>），作者们在最后欢迎读者用真实集群的实测数据提交 Issue 与 PR——这也是硬件性能工程最迷人的地方：**任何纸面模型都不是教条，而是用来和真实 Profiler 对账的标尺**。当你测出某个新架构（如 Blackwell GB200、DeepSeek MLA / MoE）偏离了经典近似公式，那个偏差本身就是最值得写下来的工程发现。`,
      readTip: "左侧 Feedback 段包含 GitHub 仓库与讨论区入口，若你在阅读本书习题或新硬件参数时发现版本迭代变化，可直接去原仓查看最新修订。"
    }
  ],
  checks: [
    {
      q: "如果明天接手一个新的 GPU 集群和 70B 模型部署任务，按《How to Scale Your Model》全书的终局方法论，上机跑压测前你应该先手算哪 3 个数字？",
      a: String.raw`1. **硬件拐点（ops:byte）**：峰值算力 $\div$ HBM 带宽，定出单卡进入算力墙的临界批大小 $B_{\text{crit}}$；\n2. **单步最小延迟与显存上限**：权重总字节 $\div$ 有效总 HBM 带宽（Decode 下界），以及剩余显存能塞下的最大并发 KV Cache token 总数；\n3. **多卡 TP 通信边界**：对照互联带宽检查 $Y$ 路张量并行是否仍能把 AllReduce 藏在计算时间后面。上机后用 Profiler 对比实测与这 3 个下界的差距，差距大于 2 倍立刻查 Host 阻塞、未融合算子或通信未重叠。`
    },
    {
      q: "已经读完本书前 11 章的 GPU 工程师，为什么延伸阅读里最应该优先配读 Part 12（gpus.md）与 Ultra-Scale Playbook？",
      a: String.raw`前 11 章的硬件拓扑与通信原语假设基于 TPU（2D/3D Torus + ICI + XLA/JAX），而 NVIDIA GPU 集群是节点内全互连 NVSwitch + 节点间 InfiniBand Fat-Tree + PyTorch/NCCL 生态。配读 Part 12 和 Ultra-Scale Playbook 能把同一套 Roofline 与集合通信分析完整迁移到 GPU 实战。`
    }
  ]
});
