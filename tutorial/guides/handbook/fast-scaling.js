window.IEGuide.register("books/web-books/llm-inference-handbook/docs/infrastructure-and-operations/fast-scaling.md", {
  title: "GPU 弹性扩容破案录：如何把 4 分钟冷启动压到秒级",
  enTitle: "LLM autoscaling and cold starts",
  book: "LLM Inference Handbook",
  group: "hb-infra",
  groupLabel: "LLM Inference Handbook · 基础设施与生产运维",
  readMin: 15,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题 + 试错破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "Diátaxis · 扩缩容指标与策略手册",
  modelWhy: "LLM 自动扩缩容是一个教科书级的 OSTEP 破案故事：先抛出核心死结（突发流量来了，新卡却要 4–8 分钟才能干活），再用「剥洋葱记分牌」亲手试错看单点优化为什么会被阿姆达尔定律卡死，接着戳破 CPU/GPU%/QPS 三个假仪表盘，最后用扩容提前量与平滑下线策略完成闭环。",
  tldr: String.raw`LLM 弹性扩缩容只取决于两件事：**新副本启动有多快（砍冷启动）**，以及**扩缩容判断有多准（选对指标与策略）**。全冷节点上「拉 GPU 实例 → 拉 10–20 GB 镜像 → 下 140 GB 权重 → 搬入显存 → 编译与 CUDA Graph」串行叠加动辄数分钟；而标准 CPU/GPU 利用率与 QPS 都会误判负载，生产必须改盯**请求并发、队列深度与 KV 水位**，并按冷启动时长提前留足扩容余量。`,
  crux: String.raw`**The Crux（核心难题）：** 早高峰突发流量把现有副本打满，Autoscaler 立刻触发扩容——但新 GPU 副本需要 4 分钟才能吐出第一个 Token，用户早在第 30 秒就超时重试甚至流失了。怎样既不 24 小时养昂贵闲卡，又能在流量袭来时秒级补上算力？`,
  related: [
    { href: "ch/13-serving.html", label: "第 13 章 · 服务化容量规划、余量与扩缩容" },
    { href: "ch/06-kernels.html", label: "第 6 章 · CUDA Graph 与编译开销原理" },
    { href: "ch/08-quantization.html", label: "第 8 章 · 量化减小权重体积加快加载" },
    { href: "ch/09-batching.html", label: "第 9 章 · 连续批处理与单副本并发上限" }
  ],
  glossary: [
    { en: "Cold Start", zh: "冷启动耗时", hint: "从 Autoscaler 决定加副本到新副本能处理首个请求的端到端延迟" },
    { en: "Warm Standby", zh: "温热备用池", hint: "提前备好已挂驱动的空闲 GPU 节点或预加载副本，用少量闲置费换掉分钟级等待" },
    { en: "Lazy-Loading (SOCI / stargz)", zh: "镜像层懒加载", hint: "不等 15GB 镜像全部下完就先起容器，按需拉取真正读到的文件块" },
    { en: "CUDA Graph Capture", zh: "CUDA Graph 录制", hint: "启动时预录不同 Batch 形状的 GPU 执行图以加速 Decode，但会明显拖慢冷启动" },
    { en: "Concurrency", zh: "请求并发数", hint: "当前正在执行 + 排队等待的活跃请求总数，是 LLM 扩容最核心的主信号" },
    { en: "Stabilization Window", zh: "缩容冷却稳定窗", hint: "K8s HPA 缩容前观察等待期（默认 5 分钟），防止流量小抖动引发反复冷启动震荡" }
  ],
  heroViz: {
    type: "scoreboard",
    title: "破案实验台 · 冷启动 240 秒剥洋葱优化记分牌",
    sub: "默认是一个全冷 Kubernetes GPU 节点部署 70B BF16（140 GB 权重）的典型耗时（共 240s）。逐项勾选优化手段，特别试试「只优化权重而不开预热池」会发生什么！",
    layers: [
      {
        id: "warm_pool",
        label: "① 预热节点池（Warm Standby / 混合预留）",
        desc: "绕开云厂商分配 GPU 实例、拉起驱动与 GPU Operator 就绪等待（95s → 4s）",
        on: false
      },
      {
        id: "slim_img",
        label: "② 轻量镜像 + 节点预拉 / 懒加载（SOCI / stargz）",
        desc: "权重剥离镜像、精简构建工具，靠 DaemonSet 预拉或按需加载层（45s → 5s）",
        on: false
      },
      {
        id: "stream_nvme",
        label: "③ 同区 NVMe 缓存 + 并行流式直推显存（safetensors）",
        desc: "跳过远端慢速下载与落盘再读的串行多跳，分块并行直接流向 GPU（60s+15s → 6s+4s）",
        on: false
      },
      {
        id: "compile_cg",
        label: "④ 持久化 torch.compile 缓存 + 精简 CUDA Graph 录制",
        desc: "共享卷复用已编译 Kernel，裁剪非核心 Batch 形状的 Graph 录制（25s → 7s）",
        on: false
      },
      {
        id: "sleep_mode",
        label: "⑤ 热副本休眠唤醒（如 vLLM Sleep Mode，权重驻留 CPU 内存）",
        desc: "闲时只释放显存不杀进程，唤醒直接跳过前 4 阶段，仅做 PCIe 恢复（整体压至 ~8s）",
        on: false
      }
    ],
    compute: function (s) {
      var tProv = s.warm_pool ? 4 : 95;
      var tImg = s.slim_img ? 5 : 45;
      var tDown = s.stream_nvme ? 6 : 60;
      var tLoad = s.stream_nvme ? 4 : 15;
      var tInit = s.compile_cg ? 7 : 25;

      if (s.sleep_mode) {
        tProv = 0;
        tImg = 0;
        tDown = 0;
        tLoad = 6;
        tInit = 2;
      }

      var total = tProv + tImg + tDown + tLoad + tInit;
      var saved = 240 - total;
      var speedup = (240 / Math.max(1, total)).toFixed(1);
      var tone = total <= 30 ? "good" : (total <= 90 ? "warn" : "bad");
      var verdict;

      if (s.sleep_mode) {
        verdict = "<b>秒级热唤醒达成（" + total + "s，提速 " + speedup + "×）！</b> vLLM Sleep Mode 把权重留在宿主机 CPU 内存并保持进程存活，彻底跨过节点/镜像/网络下载；代价是需为驻留节点与 CPU 内存买单，无法彻底缩容到零省掉整机费。";
      } else if (total === 240) {
        verdict = "<b>全冷基线 240 秒（4 分钟）：</b> 5 个阶段首尾串行，任何突发流量都早已触发客户端超时。试着先勾选 ③ 看单点优化的局限，再逐项叠加！";
      } else if (!s.warm_pool && (s.slim_img || s.stream_nvme || s.compile_cg)) {
        verdict = "<b>触发阿姆达尔陷阱！</b> 你把后续环节压到了 " + (total - tProv) + "s，但「① 云端分配 GPU 实例」仍死占 <b>" + tProv + "s</b>（占总耗时 " + Math.round(tProv * 100 / total) + "%）。没砍掉最长串行段，端到端冷启动依然停留在分钟级！";
      } else if (total <= 30) {
        verdict = "<b>端到端压入 30 秒内（" + total + "s，省下 " + saved + "s）！</b> 四个短板全部补齐后，再配合「预留 25–30% 并发余量」的扩容策略，即可平稳承接绝大多数线上突发高峰。";
      } else {
        var maxName = "云端拉卡";
        var maxV = tProv;
        if (tImg > maxV) { maxV = tImg; maxName = "镜像拉取"; }
        if (tDown + tLoad > maxV) { maxV = tDown + tLoad; maxName = "权重下载与载入"; }
        if (tInit > maxV) { maxV = tInit; maxName = "引擎编译/CUDA Graph"; }
        verdict = "<b>当前总耗时 " + total + "s（已提速 " + speedup + "×）：</b> 下一个最大木桶短板是「<b>" + maxName + "（" + maxV + "s）</b>」，优先勾选对应优化层继续压低瓶颈。";
      }

      return {
        metrics: [
          { label: "端到端冷启动", value: total + " s", tone: tone },
          { label: "相对全冷提速", value: speedup + "×", tone: total <= 30 ? "good" : "accent" },
          { label: "已砍掉耗时", value: "-" + saved + " s", tone: saved > 100 ? "good" : "warn" },
          { label: "抗突发等级", value: total <= 15 ? "秒级实时" : (total <= 35 ? "可控（配余量）" : (total <= 100 ? "吃力（易超时）" : "灾难（必超时）")), tone: tone }
        ],
        bars: [
          { label: "1. 拉 GPU 实例", pct: Math.round(tProv / 240 * 100), text: tProv + " s", tone: tProv > 30 ? "bad" : "good" },
          { label: "2. 拉/解压镜像", pct: Math.round(tImg / 240 * 100), text: tImg + " s", tone: tImg > 20 ? "warn" : "good" },
          { label: "3. 下载百GB权重", pct: Math.round(tDown / 240 * 100), text: tDown + " s", tone: tDown > 25 ? "bad" : "good" },
          { label: "4. 搬运载入显存", pct: Math.round(tLoad / 240 * 100), text: tLoad + " s", tone: tLoad > 10 ? "warn" : "good" },
          { label: "5. 编译/CUDA图", pct: Math.round(tInit / 240 * 100), text: tInit + " s", tone: tInit > 15 ? "c" : "good" }
        ],
        verdict: verdict
      };
    },
    caption: "耗时为 70B BF16 模型在典型公有云新节点上的量级示意；真实场景中，引擎初始化有时甚至比权重加载本身更慢，请用引擎启动日志实测每段占比。"
  },
  sections: [
    {
      anchor: "Why fast autoscaling is important",
      title: "破案起点：为什么不能拿「训练思维」给推理配卡",
      badge: "破案第 1 步 · 认清训练与推理的弹性鸿沟",
      md: String.raw`很多团队从训练切到推理时，习惯沿用「按季度包断固定 GPU 集群」的训练思路。但两者的流量物理特性完全不同：

- **训练（Training）**：计划性强、负载恒定、按周持续跑满，容忍几分钟重启；
- **推理（Inference）**：由真实用户实时驱动，突发尖锐、难以预测，对几秒的延迟抖动或宕机零容忍。

拿固定容量硬扛实时推理，必然掉进**三输困局**：
1. **过度预留（Over-provisioning）**：按全天最高峰买卡，其余 18 小时 GPU 昂贵空转；
2. **容量不足（Under-provisioning）**：按均值买卡，早高峰或活动突发立刻丢请求、TTFT 飙爆；
3. **预算僵化（Inflexible budgets）**：长期包断锁死了现金流，业务流量涨跌无法随行就市。

破解三输的唯一出路是**真弹性**：高峰来时快速扩出算力，低谷来时果断缩容（甚至缩容到零）。而挡在真弹性面前的第一座大山，就是**冷启动**。`,
      readTip: "左侧开头两段把整个弹性问题的靶心定得很准：一切技术手段都围绕两个目标——缩短新副本就绪时间 + 提高扩缩容判断精度。",
      pitfall: "弹性不等于「100% 全靠按需卡动态扩容」。在高端 GPU 供给紧张的云区，最稳的姿势通常是「基线流量用预留卡 + 突发流量靠快速弹性扩缩」。"
    },
    {
      anchor: "The cold start problem",
      title: "拆黑盒：全冷节点的 4 大阶段（5 段瀑布）凭什么拖成 4 分钟",
      badge: "The Crux · 逐段量出冷启动时间到底丢在哪",
      md: String.raw`当一个新副本落到一台**全新的 Kubernetes 节点**上（本地既无镜像缓存也无模型权重）时，它必须首尾相接地走完 **4 个主阶段（拆解权重下载与显存搬运后为 5 段串行瀑布）**：

1. **云端节点供给（Cloud Provisioning）**：云厂分配 GPU 实例、加入集群，再等宿主机 GPU 驱动与 **GPU Operator / Device Plugin** 把卡注册给 K8s 调度器。普通 GPU 动辄数分钟，紧俏的 **H200 / B200** 甚至可能因缺货直接分配失败。
2. **大镜像拉取与解压（Container Image Pulling）**：LLM 推理镜像塞满了 CUDA、PyTorch、NCCL 与引擎依赖，体积高达 **10–20 GB**。真实下载速率远低于网卡标称带宽，外加逐层解压落盘，冷拉轻松吃掉数分钟。
3. **百 GB 权重加载（Model Loading）**：以 **70B BF16（≈ 140 GB）** 为例，哪怕持续维持 <code>1 GB/s</code> 吞吐，纯读完都要 **140 秒（超 2 分钟）**。默认做法藏着两个致命瓶颈：
   - **远端拉取慢且脆弱**：扩容高峰时多个新副本同时向远端 Hub/对象存储抢带宽，把外部服务变成了关键路径单点；
   - **串行多跳数据流**：<code>远端存储 → 本地磁盘 → CPU 内存 → GPU 显存</code>。下完全部文件才开始载入，网络/磁盘/PCIe 毫无流水线重叠，且白白多了一轮落盘写 + 读回 I/O！
4. **引擎初始化（Engine Initialization）**：权重大致进了显存还不能接客！引擎还要分配 KV Cache、初始化多卡通信、执行 **<code>torch.compile</code> Kernel 编译**、跑 Warm-up、**录制 CUDA Graphs**。在无缓存的新节点上，这一步动辄数分钟，**有时甚至比加载权重本身更久**。

因为上述阶段默认几乎**完全串行**，总冷启动时间近似等于各段之和——这就是为什么**只加速权重加载，端到端冷启动改善却常不及预期**！`,
      viz: {
        type: "svg",
        title: "冷启动 5 段串行瀑布 vs 全链路优化压缩对比时间线",
        sub: "上行：全冷节点默认串行叠加（≈240s）；下行：砍掉最长段并流水线并行后的秒级路径（≈26s）。",
        svg: `<svg viewBox="0 0 640 264" role="img" aria-label="LLM 冷启动五阶段瀑布时间线与优化对比图">
  <!-- 时间标尺 -->
  <line x1="28" y1="36" x2="612" y2="36" stroke="var(--fig-line)" stroke-width="1"/>
  <text x="28" y="26" font-size="11" fill="var(--fig-muted)">0s</text>
  <text x="174" y="26" text-anchor="middle" font-size="11" fill="var(--fig-muted)">60s</text>
  <text x="320" y="26" text-anchor="middle" font-size="11" fill="var(--fig-muted)">120s</text>
  <text x="466" y="26" text-anchor="middle" font-size="11" fill="var(--fig-muted)">180s</text>
  <text x="612" y="26" text-anchor="end" font-size="11" fill="var(--fig-bad)">240s</text>

  <!-- 纵向辅助虚线 -->
  <line x1="174" y1="36" x2="174" y2="238" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="3 3"/>
  <line x1="320" y1="36" x2="320" y2="238" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="3 3"/>
  <line x1="466" y1="36" x2="466" y2="238" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="3 3"/>

  <!-- 标题 1：全冷串行瀑布 -->
  <text x="28" y="58" font-size="12" font-weight="600" fill="var(--fig-bad)">A. 默认全冷节点（串行叠加 ≈ 240s，用户早就超时）</text>

  <!-- 阶段 1: 0-95s (w = 95/240 * 584 = 231) -->
  <rect x="28" y="66" width="231" height="24" rx="4" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.2"/>
  <text x="143" y="82" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">① 拉 GPU 实例 + 驱动 (95s)</text>

  <!-- 阶段 2: 95-140s (x=259, w=110) -->
  <rect x="259" y="94" width="110" height="24" rx="4" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.2"/>
  <text x="314" y="110" text-anchor="middle" font-size="11" fill="var(--fig-warn)">② 镜像 15GB (45s)</text>

  <!-- 阶段 3: 140-200s (x=369, w=146) -->
  <rect x="369" y="122" width="146" height="24" rx="4" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <text x="442" y="138" text-anchor="middle" font-size="11" fill="var(--fig-a)">③ 远端下 140GB 权重 (60s)</text>

  <!-- 阶段 4+5: 200-215s (w=36) & 215-240s (w=61) -->
  <rect x="515" y="150" width="36" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-ink)" stroke-width="1.1"/>
  <text x="506" y="166" text-anchor="end" font-size="11" fill="var(--fig-muted)">④ 盘→CPU→GPU (15s)</text>

  <rect x="551" y="178" width="61" height="24" rx="4" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.2"/>
  <text x="542" y="194" text-anchor="end" font-size="11" fill="var(--fig-c)">⑤ 编译 + CUDA Graph (25s)</text>

  <!-- 标题 2：全栈优化后 -->
  <text x="28" y="220" font-size="12" font-weight="600" fill="var(--fig-good)">B. 全栈优化后（温热池 + 预拉/懒加载 + 流式直推 + 编译缓存 ≈ 26s）</text>
  <!-- 26/240 * 584 = 63px -->
  <rect x="28" y="228" width="10" height="20" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <rect x="39" y="228" width="12" height="20" rx="3" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.2"/>
  <rect x="52" y="228" width="24" height="20" rx="3" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.2"/>
  <rect x="77" y="228" width="17" height="20" rx="3" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.2"/>
  <text x="104" y="242" font-size="11.5" font-weight="600" fill="var(--fig-good)">26s 即可接流（省下 214s，缩窄 9.2×）</text>
</svg>`,
        caption: "注意 B 行的关键：只有当 5 段木桶短板全部缩短，总长度才会从 240s 坍缩到 26s。"
      },
      readTip: "左侧 The cold start problem 提到的「remote storage → local disk → CPU memory → GPU」四跳链路，是理解后面为什么「流式直推显存 + safetensors」能提速数倍的物理钥匙。",
      pitfall: "别靠猜来优化冷启动！就像原文提醒的「检查引擎启动日志（engine startup logs）」——很多团队花三周优化权重下载，一看日志才发现 70% 的时间花在 torch.compile 每次从零编译和录制 50 个 CUDA Graph 上。"
    },
    {
      anchor: "How to reduce LLM cold starts",
      title: "逐段破案：4 大阶段的对症拆弹清单（含隐藏失效边界）",
      badge: "破案第 2 步 · 针对 4 个环节的工程手术刀",
      md: String.raw`既然 4 个阶段各自受不同物理限制，就必须对症拆弹：

### 1. 云端供给（Cloud Provisioning）— 你催不动云厂，只能把它移出关键路径
- **温热缓冲池（Warm Standby）**：留少量空闲 GPU 节点或已就绪副本，用可控闲置费买断分钟级等待；
- **预留 + 按需/竞价混部**：稳定基线用 Reserved，突发增量用 On-Demand/Spot；
- **多区多云算力池**：某区 H100/H200 售罄时自动向有货地域溢出。

### 2. 镜像拉取（Container Image Pulling）— 瘦身、解耦、预热、懒加载
- **镜像瘦身与层排序**：剔除编译工具与测试文件，把变动最少的 CUDA 基础层放最底复用缓存；
- **严禁把权重打进镜像**：权重外置，否则每次换模型都要重拉上百 GB 镜像；
- **节点预拉 & 集群内镜像镜像源**：通过 DaemonSet 或定制节点镜像提前把常用推理镜像铺好；
- **懒加载 Snapshotter（<code>stargz-snapshotter</code> / AWS <code>SOCI</code>）**：不用等 15 GB 镜像全部落盘，容器先秒起，后台按需读取真正用到的文件。

### 3. 权重加载（Model Loading）— 就近、并行、少跳、少字节
- **就近缓存**：放同区对象存储、高速共享文件系统，并用**本地 NVMe 缓存**让同机后续副本免下载；
- **分块并行下载 + 直接流式推入显存（Tensor Streaming）**：边下边送 GPU，消灭「先落盘再读盘」的额外 I/O 跳；
- **快格式 <code>safetensors</code>**：支持内存映射（<code>mmap</code>），告别老旧 Pickle 慢反序列化与安全隐患；
- **从源头少传字节**：满足质量前提下选更小模型或做**量化**（权重砍半，加载和显存双赢）。

### 4. 引擎初始化（Engine Initialization）— 缓存编译产物、权衡 CUDA Graph、热休眠
- **持久化 <code>torch.compile</code> 缓存**：把编译缓存目录挂到共享卷或烤进节点镜像。**注意严格复用条件**：模型、引擎版本、编译配置、GPU 型号和软件栈必须完全匹配！
- **精细权衡 CUDA Graph 录制**：启动时录太多 Batch 形状会拖慢冷启动；全关虽然起得快，但可能拉低 Decode 吞吐——必须结合自己负载压测找甜点；
- **热副本休眠（如 vLLM Sleep Mode）**：空闲时不杀进程，只释放大部分显存并把权重暂存 CPU 内存，再次唤醒比全冷启动快得多。`,
      readTip: "左侧这四个小节堪称「冷启动优化手术手册」——逐条对照自己集群的启动日志打勾，优先啃占比最高的那一段。",
      pitfall: "torch.compile 缓存一旦跨 GPU 型号（例如在 A100 生成的缓存挂载到 H100）或引擎版本漂移就会失效甚至报错，缓存目录路径务必带上 gpu_arch + engine_ver + model_hash 隔离键。"
    },
    {
      anchor: "Scaling metrics",
      title: "破案转折：换掉 3 个「说谎的传统指标」，盯紧引擎真负载",
      badge: "破案第 3 步 · 为什么 CPU / GPU% / QPS 都会坑惨扩容",
      md: String.raw`就算你把冷启动压到了 20 秒，如果 Autoscaler 还在看**错的指标**，系统依然会在该扩时不扩、不该扩时瞎扩。原文逐一拆穿了三大传统 Web 监控指标在 LLM 上的失真机理：

| 指标 | 为什么会误导 LLM 扩缩容 / 正确用法 | 推荐角色 |
| --- | --- | --- |
| **CPU 利用率** | 重活都在 GPU 上跑，而且 **Python GIL** 锁死了 CPU 多核并行上限，CPU 低不代表 GPU 闲 | ✕ 废弃 |
| **GPU 利用率（NVML）** | 只要采样窗口内**有任意一个 Kernel 哪怕短暂跑过**就报 100%「忙碌」，完全看不出当前 Batch 是 1 还是 64——极易误触发提前扩容或制造满载假象 | ✕ 切勿单独用于扩容 |
| **QPS（每秒请求数）** | 一个 20-token 请求和一个 4,000-token 请求算力差百倍，同一 QPS 对应完全不同的 GPU 负荷 | ✕ 难以定阈值 |
| **请求并发（Concurrency）** | 正在处理 + 排队中的活跃请求总数，直接对应副本能稳健承接的 Batch 上限（需引擎暴露指标） | **✓ 首选主信号** |
| **队列深度（Queue Depth）** | 引擎已排不进去的等待请求数——准确但**滞后**（排起队说明已经打满饱和了） | **✓ 与并发配对** |
| **KV Cache 占用率** | 逼近 100% 时即将触发排队或抢占，但受序列长度波动大 | **✓ 辅助保底信号** |

记住一句实战口诀：**用 Concurrency 做「提前预警的油门」，用 Queue Depth 和 KV Cache Usage 做「防过载的红线」**。`,
      readTip: "读左侧 Scaling metrics 时重点把 NVML GPU utilization 为什么说谎搞清楚——同一个底层原理在下一篇《LLM observability》里还会再次作为核心排障坑出现。",
      pitfall: "千万别单用 Queue Depth > 0 作为唯一扩容信号！队列开始堆积的那一刻，副本其实已经 100% 饱和、用户 TTFT 已经开始上涨了——再加上冷启动等待时间，等你把新卡拉起来早就炸穿 SLO。"
    },
    {
      anchor: "Scaling policies",
      title: "策略闭环：用冷启动反推扩容提前量，以及 K8s 缩容到零的两道暗坑",
      badge: "破案第 4 步 · 扩得早、缩得稳、缩到零不丢包",
      md: String.raw`选对指标只是看到水位，**扩缩容策略（Scaling Policies）**决定水位涨落时怎么拧阀门——所有参数都必须围绕**冷启动时长**倒推：

### 1. 扩容（Scaling Up）：宁早勿晚，快步跟进
- **按冷启动留足余量（Headroom）**：新卡就绪前的整段冷启动窗口，全靠现有副本硬扛增长流量。原文给出一个极其直观的数字：如果单副本能稳健扛 **32 个并发**，就把扩容目标设在 **20–24**——中间空出的 8–12 个并发缓冲槽，专门吸收冷启动期间新涌进来的请求。
- **扩容不做冷却等待**：K8s HPA 默认对 Scale-Up 不加稳定窗口（发现超标立刻扩），**务必保持这一默认行为**，把谨慎留给缩容方向。
- **可预测高峰提前定时扩容**：早 9 点上班、晚 8 点直播这类周期波峰，直接用定时任务提前把 <code>minReplicas</code> 抬上去，别傻等实时指标报警。

### 2. 缩容（Scaling Down）：宁慢勿急，绝不掐断流式响应
- **强制缩容冷却期**：保留或拉长 HPA 缩容稳定窗（默认 **5 分钟**），防止流量短暂回落 2 分钟刚杀掉副本，下一分钟流量反弹又挨一记重冷启动（震荡抖动）。
- **优雅排空在途长流（Drain In-Flight Requests）**：LLM 流式输出动辄持续几十秒甚至数分钟！而 K8s 默认的 <code>terminationGracePeriodSeconds</code> 只有 **30 秒**——不调大它，每次缩容都会把正在打字的长回答拦腰砍断。必须先摘流停止接新请求，并把宽限期拉长到覆盖你最长响应耗时。

### 3. 缩容到零（Scale-to-Zero）：K8s 1.37 之后仍有的两道硬限制
适合内部工具、离线批处理和偶发长尾模型；面向外部实时聊天若背着严格延迟 SLO，应至少保留 1 个温热副本。

原文特别补充了最新实践细节：**从 Kubernetes 1.37 起，原生 HPA 已默认启用 beta 特性 <code>minReplicas: 0</code>**，但落地 LLM 推理时仍有两大硬限制必须补齐：
1. **必须用外部/对象指标**：缩成 0 个 Pod 后没有任何 Pod 指标可读，仅配 CPU/内存指标的缩零 HPA 会直接被 API Server 拒绝——必须接入副本之外的信号（如外部请求队列长度）；
2. **原生 K8s Service 不会替你暂存 HTTP 请求**：0 副本时打来的 HTTP 请求如果不缓冲就会直接报错！批处理任务可以安稳躺在消息队列里等开机，而实时 HTTP 推理接口必须加一层**请求激活暂存器**（如 **Knative Activator** 或 **KEDA HTTP Add-on**），先接住连接、拉起首副本、就绪后再转发。`,
      readTip: "左侧 Scaling to zero 末尾这两条 K8s 1.37 限制极其干货——不仅点出了「无 Pod 就无 Pod 指标」的逻辑死循环，还点名了 Knative Activator 与 KEDA HTTP Add-on 这两个落地解法。",
      pitfall: "很多团队上线前忘了改 terminationGracePeriodSeconds（默认 30s），上线后每次低谷自动缩容都会冒出一批 502 / stream aborted 报错，排查半天还以为是推理引擎崩了。"
    }
  ],
  checks: [
    {
      q: "某团队把 70B 模型的权重下载从 60 秒优化到了 8 秒，结果线上突发扩容时端到端冷启动还是超过 2 分钟。结合阿姆达尔定律和本文 4 阶段拆解，最可能漏掉了哪两个耗时黑洞？",
      a: String.raw`最常见是漏掉了 **① 云端分配新 GPU 节点 + GPU Operator 就绪**（无温热池时动辄 1–3 分钟），以及 **④ 引擎初始化（<code>torch.compile</code> 无持久化缓存重新编译 + 全量 CUDA Graph 录制）**，或者仍把十几 GB 的镜像冷拉留在关键路径上。四个串行阶段必须全链路缩短，端到端冷启动才会质变。`
    },
    {
      q: "为什么不能拿 nvidia-smi 或 NVML 暴露的 GPU 利用率（GPU Utilization）来驱动 LLM 的 K8s HPA 自动扩容？应该换成什么指标组合？",
      a: String.raw`NVML 的 GPU 利用率只统计「采样周期内是否至少有一个 Kernel 在运行」，不管 Batch 是 1 还是 64、不管 SM 与带宽还剩多少余量，都会报接近 100%，极易触发过早扩容或误判负载。生产应改用引擎暴露的 **Concurrency（活跃+排队并发数）** 作为主信号，搭配 **Queue Depth（队列深度）** 与 **KV Cache Usage（显存水位）** 兜底。`
    },
    {
      q: "在 Kubernetes 1.37 上给在线 HTTP 推理服务配好 minReplicas: 0 缩容到零后，为什么还必须同时引入「外部指标」和「Knative Activator / KEDA HTTP Add-on」？",
      a: String.raw`① **外部指标**：缩到 0 个 Pod 时根本不存在 Pod 内部指标，HPA 无法靠资源指标触发 0→1 扩容，必须靠集群外部/网关队列指标唤醒；② **请求暂存器**：原生 K8s Service 在 0 个就绪 Pod 时不会替 HTTP 请求排队等待，没有 Activator / HTTP Add-on 先接住并挂起连接，唤醒期间的用户请求会直接失败。`
    }
  ]
});
