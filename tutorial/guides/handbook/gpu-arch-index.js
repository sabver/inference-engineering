window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/gpu-architecture-fundamentals/index.mdx", {
  title: "GPU 架构二维总图：把软件执行层级严丝合缝贴到物理硬件上",
  enTitle: "GPU architecture",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 7,
  diataxis: "reference",
  diataxisLabel: "Diátaxis · 参考手册 (Reference)",
  diataxisShort: "参考手册",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "GPU 的术语（Grid/Block/Warp/Thread 与 SM/Tensor Core/SMEM/HBM）之所以让人头晕，是因为初学者把「软件抽象层」和「物理芯片层」搅成了一团。先看懂这张左右一一对应的二维全景图，后面四篇立刻豁然开朗。",
  tldr: "写 GPU Kernel 本质上是把**四级软件执行层级**（Grid → Block → Warp → Thread）严丝合缝地映射到**四级物理硬件与存储层级**（整卡 HBM/L2 → SM 的 SMEM/L1 → Warp 调度器 → 线程私有寄存器）。",
  crux: "不懂这张硬件-软件对照表，诸如「拉高 Occupancy」「避开 Bank Conflict」「保证合并访存」就全是死记硬背的教条；看懂对照表后，每条规则都会变成一眼可见的物理因果。",
  related: [
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" },
    { label: "第 03 章 · 显存去哪了", href: "ch/03-memory.html" }
  ],
  glossary: [
    { en: "Execution Model", zh: "软件执行模型", hint: "程序员写代码时使用的逻辑组织层次：Grid → Thread Block → Warp → Thread。" },
    { en: "Streaming Multiprocessor (SM)", zh: "流式多处理器", hint: "GPU 芯片上独立运行的物理计算核心群（如 H100 有 132 个 SM），接收并执行 Thread Block。" },
    { en: "Warp", zh: "线程束（32 线程）", hint: "NVIDIA SM 上真正的最小调度与指令发射单位，32 个线程步调一致执行同一条指令。" },
    { en: "Shared Memory (SMEM)", zh: "共享内存", hint: "位于 SM 内部的高速片上 SRAM，由同一个 Thread Block 内的全部线程共享与协作。" },
    { en: "HBM", zh: "高带宽主显存", hint: "位于 GPU 硅片之外的全局显存（如 H100 80GB / 3.35 TB/s），整张 Grid 共同读写。" }
  ],
  heroViz: {
    type: "svg",
    title: "GPU 软件执行层级 × 物理硬件与存储层级全景对照图",
    sub: "左列是你写 Kernel 时声明的逻辑层次，右列是真实硅片上的物理单元与存储作用域——每一行都有严格的对应边界！",
    svg: `<svg viewBox="0 0 640 330" role="img" aria-label="GPU 软件执行层级与物理硬件和存储层级二维全景对照图">
  <defs>
    <marker id="ga-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="298" rx="12" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Column Headers -->
  <text x="150" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">软件执行抽象（你写的 Kernel）</text>
  <text x="466" y="40" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">物理硬件 &amp; 存储层级（以 H100 为例）</text>
  <line x1="32" y1="49" x2="608" y2="49" stroke="var(--fig-line)"/>

  <!-- Row 1: Grid <-> GPU + HBM/L2 -->
  <rect x="34" y="60" width="232" height="52" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="150" y="81" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Grid（整个核函数网格）</text>
  <text x="150" y="99" text-anchor="middle" font-size="11" fill="var(--fig-ink)">包含数千个独立的 Thread Block</text>

  <line x1="268" y1="86" x2="318" y2="86" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ga-arr)"/>
  <text x="293" y="79" text-anchor="middle" font-size="11" fill="var(--fig-muted)">跨全卡</text>

  <rect x="324" y="60" width="282" height="52" rx="8" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <text x="465" y="81" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">整颗 GPU（132 SMs）+ L2 / HBM</text>
  <text x="465" y="99" text-anchor="middle" font-size="11" fill="var(--fig-bad)">HBM 80GB (~400+cy) · L2 50MB (~200cy)</text>

  <!-- Row 2: Thread Block <-> SM + SMEM/L1 -->
  <rect x="34" y="124" width="232" height="52" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="150" y="145" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Thread Block（线程块）</text>
  <text x="150" y="163" text-anchor="middle" font-size="11" fill="var(--fig-ink)">上限 1024 线程 · 块内可协作同步</text>

  <line x1="268" y1="150" x2="318" y2="150" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ga-arr)"/>
  <text x="293" y="143" text-anchor="middle" font-size="11" fill="var(--fig-muted)">驻留</text>

  <rect x="324" y="124" width="282" height="52" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="465" y="145" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">单个 SM + 共享内存 SMEM / L1</text>
  <text x="465" y="163" text-anchor="middle" font-size="11" fill="var(--fig-ink)">SMEM 最高 228KB (~20–30cy) · 不跨 SM 迁移</text>

  <!-- Row 3: Warp <-> Warp Scheduler + Tensor Cores -->
  <rect x="34" y="188" width="232" height="52" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="150" y="209" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Warp（32 线程束）</text>
  <text x="150" y="227" text-anchor="middle" font-size="11" fill="var(--fig-ink)">同发一条指令 · SIMT 最小调度粒度</text>

  <line x1="268" y1="214" x2="318" y2="214" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ga-arr)"/>
  <text x="293" y="207" text-anchor="middle" font-size="11" fill="var(--fig-muted)">发射</text>

  <rect x="324" y="188" width="282" height="52" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="465" y="209" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">Processing Block 调度器 + Tensor Core</text>
  <text x="465" y="227" text-anchor="middle" font-size="11" fill="var(--fig-ink)">每 SM 4 组子分区 · 合并访存按 32B Sector</text>

  <!-- Row 4: Thread <-> Registers & CUDA Core -->
  <rect x="34" y="252" width="232" height="50" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="150" y="273" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Thread（单个逻辑线程）</text>
  <text x="150" y="290" text-anchor="middle" font-size="11" fill="var(--fig-ink)">通常处理 1 个或几个元素</text>

  <line x1="268" y1="277" x2="318" y2="277" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#ga-arr)"/>
  <text x="293" y="270" text-anchor="middle" font-size="11" fill="var(--fig-muted)">独占</text>

  <rect x="324" y="252" width="282" height="50" rx="8" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="465" y="273" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-c)">私有寄存器（Registers）+ 执行通道</text>
  <text x="465" y="290" text-anchor="middle" font-size="11" fill="var(--fig-ink)">256KB/SM 寄存器池 (~1 周期) · 线程间不可直读</text>
</svg>`,
    caption: "请把这张二维对照图刻在脑子里：任何 Kernel 优化技巧，本质都是在调整左侧软件排布去迎合右侧物理硬件限制。"
  },
  sections: [
    {
      anchor: "Hardware and the execution model",
      title: "核心心法：把「芯片长什么样」和「代码怎么写」拆开再对齐",
      badge: "① 双视角分离",
      md: "原文一针见血地把 GPU 知识劈成两半：\n\n- **物理硬件（Hardware）**：硅片上真实焊接出来的东西——SM（流式多处理器）、Tensor Core、寄存器堆、Shared Memory/L1、L2 缓存、HBM 主显存。它们决定了**算力上限、片上能装下多少数据、以及搬运速度**。\n- **执行模型（Execution Model）**：你写 CUDA/Triton/Mojo 时用的软件抽象——把海量计算包装成 Thread → Warp → Block → Grid，然后由 GPU 硬件调度器自动派发到各个 SM 上。\n\n> 为什么软件不能直接写死「把第 3 块放到第 5 号 SM」？因为正是靠 **Block 级抽象**，同一份 Kernel 代码才能无缝跑在 108 个 SM 的 A100、132 个 SM 的 H100 和未来更多 SM 的新卡上！",
      readTip: "左侧这节也说明了为什么全章以 NVIDIA 术语为主：CUDA 生态在 LLM 推理中占主导，但背后的物理逻辑在 AMD（CU / Wavefront / Workgroup）等加速器上完全通用。",
      pitfall: "常见混淆：**Thread Block（软件线程块） ≠ Processing Block（SM 内部硬件子分区）**！一个软件 Thread Block 被分配到一颗 SM 后，它里面的多个 Warp 会被分散派发到该 SM 内部的 4 个硬件 Processing Block 中执行。"
    },
    {
      anchor: "GPU execution and memory map",
      title: "四个核心概念的精准尺标：别再搞混谁能协作、谁一起发射",
      badge: "② 作用域查表",
      md: "对照左侧列出的四个核心术语，用「协作能力」和「硬件边界」把它们彻底钉死：\n\n| 层次 | 典型规模 | 能不能直接互换数据？ | 对应的物理规律 |\n|---|---|---|---|\n| **Thread** | 1 个逻辑工人 | 寄存器私有，不可直接读别人寄存器 | 占用 SM 寄存器堆配额 |\n| **Warp** | 固定 **32 线程**（NV） | 支持超快 Warp Shuffle（寄存器级互换） | 同一拍同发一条指令；**分支分化**和**合并访存**都在这一层发生 |\n| **Thread Block** | 常见 128–1024 线程 | 共享同一块 **SMEM**，可用 `__syncthreads()` 同步 | 完整落在一颗 SM 上直到跑完，**块间不能直接通信** |\n| **SM** | H100 共 132 颗 | 可同时驻留多个 Block，用多 Warp 轮转藏延迟 | 资源池（寄存器/SMEM/Warp 槽）决定 **Occupancy** |",
      readTip: "左侧原文里的 `<GPUExecutionVisualizer />` 在网页版是一个交互动图；本地阅读时直接对照顶部我们绘制的全景对照 SVG，信息完全对齐且多标出了精确延迟周期。",
      pitfall: "误以为不同 Thread Block 之间可以随意用共享内存或全局屏障实时同步——因为 GPU 可能分批调度 Block，若已驻留的 Block 死等尚未上 SM 的 Block，会直接造成**硬件死锁（Deadlock）**！"
    },
    {
      anchor: "What's next",
      title: "四篇子文档速查诊断台：遇到什么症状就跳哪一篇？",
      badge: "③ 按症状索引",
      md: "后面四篇硬件基础文档分别对应 GPU 性能排查的四大核心维度。点选下面你最常遇到的性能疑问，直接定位对应篇章：",
      viz: {
        type: "decision",
        title: "GPU 性能排查快捷导航：你卡在哪一类问题上？",
        sub: "把抽象文档标题翻译成真实 Profiler 里的症状和工程直觉。",
        choices: [
          {
            label: "分支分化 / 线程坐标越界",
            metrics: [
              { label: "跳转目标", value: "threads-warps-blocks.md", tone: "accent" },
              { label: "核心公式", value: "blockIdx*blockDim + threadIdx", tone: "good" }
            ],
            summary: "想知道为什么 `if (tid % 2 == 0)` 会让 GPU 吞吐直接腰斩，或者想彻底看懂 CUDA/Mojo 启动参数 `<<<blocks, threads>>>` 怎么覆盖任意长度数组。",
            recommend: "精读 **Threads, warps, blocks, and grids**，重点玩透里面的 SIMT 掩码推演与坐标索引试算器。",
            avoid: "不要把 Warp 尺寸硬编码为 32 后直接拿去跑 AMD CDNA（64 线程 Wavefront），跨端应使用框架内置常量。"
          },
          {
            label: "Occupancy 低 / SM 利用率不足",
            metrics: [
              { label: "跳转目标", value: "streaming-multiprocessors.md", tone: "accent" },
              { label: "核心机制", value: "多 Warp 零开销轮转藏延迟", tone: "good" }
            ],
            summary: "Nsight 提示 Occupancy 只有 25%，或者 Decode 阶段 132 个 SM 闲着一半，想知道到底是寄存器爆了、SMEM 爆了，还是根本没必要强追 100% Occupancy。",
            recommend: "精读 **Streaming multiprocessors**，用里面的 H100 Occupancy 试算器亲自拉滑块看寄存器与 SMEM 谁先卡死驻留块数。",
            avoid: "不要为了硬凑 100% Occupancy 而暴力压低寄存器上限（`maxrregcount`），否则一旦触发 Register Spilling 性能反而崩盘。"
          },
          {
            label: "HBM 带宽浪费 / Bank Conflict",
            metrics: [
              { label: "跳转目标", value: "gpu-memory.md", tone: "accent" },
              { label: "核心数字", value: "1cy → 25cy → 200cy → 400+cy", tone: "warn" }
            ],
            summary: "明明算术量没变，把行遍历改成列遍历就慢了 8 倍？或者想知道为什么大家都说 Decode 是 HBM 带宽瓶颈、共享内存 32-Bank 冲突究竟是什么。",
            recommend: "精读 **GPU memory hierarchy**，重点看 32-byte Sector 合并访存步进图与四级存储金字塔延迟阶梯。",
            avoid: "不要指望 L1/L2 缓存能神奇修复糟糕的跨步访存——首次从 HBM 拖进来就已经白白浪费了 7/8 的内存事务带宽。"
          },
          {
            label: "用了 FP16/FP8 却没出峰值 TFLOPS",
            metrics: [
              { label: "跳转目标", value: "tensor-cores.md", tone: "accent" },
              { label: "核心指令", value: "D = A × B + C 瓦片 MMA", tone: "good" }
            ],
            summary: "换了 BF16/FP8 为什么 Decode 单请求没变快？为什么矩阵维度设为 1000 比 1024 慢一截？FP16 乘为什么还要用 FP32 累加？",
            recommend: "精读 **Tensor Cores**，用瓦片对齐与屋顶线探针试一试 Decode ($M=1$) 与 Prefill ($M=256$) 下 Tensor Core 利用率的剧烈反差。",
            avoid: "不要以为把张量 `.half()` 一下 Tensor Core 就自动满速运转——维度对齐、内存布局和算术强度缺一不可。"
          }
        ],
        caption: "点击不同症状标签，提前建立后面四篇 GPU 架构精讲的问题意识。"
      },
      readTip: "左侧 `What's next` 下方是四篇子文档卡片，按推荐顺序从 Threads/Warps/Blocks 开始一路读到 Tensor Cores 即可。",
      pitfall: "不要孤立地只看其中一篇：比如只看 Tensor Cores 却不懂 GPU Memory，就无法理解为什么 Tensor Core 算得飞快却经常被 HBM 带宽饿死。"
    }
  ],
  checks: [
    {
      q: "为什么 Thread Block 不能跨 SM 迁移，且不同 Thread Block 之间不能直接通过共享内存通信？",
      a: "共享内存（SMEM）物理上焊死在每一颗独立的 SM 硅片内部。只有驻留在同一颗 SM 上的同一个 Thread Block 里的线程才能访问同一块 SMEM 并执行 `__syncthreads()`；不同 Block 可能被派发到不同 SM 甚至先后分批执行，跨块共享状态只能通过全局 L2/HBM（通常在下一个 Kernel 边界同步）。"
    },
    {
      q: "请从大到小一口气对应出 GPU 的四级软件层级与它们各自绑定的主要存储层。",
      a: "**Grid** ↔ 全局 HBM & 共享 L2 缓存；**Thread Block** ↔ 单 SM 内的共享内存 SMEM（及 L1）；**Warp (32 线程)** ↔ Warp 调度器 + 寄存器级 Warp Shuffle + 32-byte Sector 合并访存；**Thread** ↔ 逻辑私有的 Registers。"
    }
  ]
});
