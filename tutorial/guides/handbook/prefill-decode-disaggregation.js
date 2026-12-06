window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/prefill-decode-disaggregation.md", {
  title: "Prefill-Decode 分离：解耦算力墙与带宽墙的盈亏账",
  enTitle: "Prefill-decode disaggregation",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 13,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型 · 3B1B 盈亏定量探针",
  modelWhy: "PD 分离是典型的「系统矛盾驱动架构演化」案例：先看清 Prefill 和 Decode 混部在同一块 GPU 上如何互相卡脖子（The Crux），再拆池解耦，最后反向追问「拆池引入的 KV 网络搬运什么时候反而成了负优化」，全篇逻辑严丝合缝。",
  tldr: String.raw`Prefill 是**算力受限（决定 TTFT）**，Decode 是**显存带宽受限（决定 ITL）**。把两者混部在同一组卡上，一个长 Prefill 会把全机在途 Decode 全部卡死（拉爆 P99）；**PD 分离**把两阶段拆到独立资源池并各调并行度，但必须用高速互联（NVLink / RDMA / NIXL）搬运 KV Cache——只有当**消除的混部干扰收益 > KV 搬运成本**（长输入、低前缀复用、高互联带宽）时分离才划算，否则性能反而可能倒退 20–30%。`,
  crux: String.raw`**The Crux（核心难题）**：同一张 GPU 在同一时刻要么在做吃满 Tensor Core 的大矩阵 Prefill，要么在做吃满 HBM 带宽的小批量 Decode——混部时无论怎么调 Batch 和 TP，都永远在「压低 TTFT」和「稳住 ITL」之间顾此失彼。但拆开以后，动辄几 GB 的 KV Cache 怎么跨卡搬过去而不把省下的时间全赔在网卡上？`,
  related: [
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline 算力墙与带宽墙" },
    { href: "ch/09-batching.html", label: "第 9 章 · Chunked Prefill 与调度对比" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 显存体积与复用" },
    { href: "ch/13-serving.html", label: "第 13 章 · 在线服务化与 Goodput" }
  ],
  glossary: [
    { en: "Collocation", zh: "PD 混部", hint: "传统做法：同一组 GPU 交替执行 Prefill 和 Decode，两阶段争抢执行槽位导致延迟抖动" },
    { en: "PD Disaggregation", zh: "Prefill-Decode 分离", hint: "将 Prefill 与 Decode 拆到各自独立的计算池，按不同硬件与并行策略独立扩缩容" },
    { en: "TTFT / ITL", zh: "首字延迟 / 词间延迟", hint: "TTFT 主要由 Prefill 决定，ITL 主要由 Decode 决定，两者对 P95/P99 尾延迟极其敏感" },
    { en: "NIXL", zh: "NVIDIA 推理传输库", hint: "NVIDIA Inference Xfer Library，专为跨卡/跨节点低延迟、硬件无关 KV Cache 传输设计" },
    { en: "Eager vs Lazy Transfer", zh: "急迫推送 vs 懒拉取", hint: "Prefill 完成后立即推送 KV 给 Decode，还是等 Decode 真正排到调度时再拉取" },
    { en: "PrfaaS", zh: "Prefill 即服务", hint: "Prefill-as-a-Service：只把长且未命中的请求送去远端算力集群，短/命中请求留在本地" }
  ],
  heroViz: {
    type: "sliders",
    title: "PD 分离盈亏与 KV 传输开销探针",
    sub: "调输入长度、模型单 Token KV 体积、P→D 互联带宽与 8 卡 P:D 配比，实时算 KV 搬运占 TTFT 比例与分离是否划算。",
    controls: [
      { id: "isl", label: "输入长度 ISL", min: 512, max: 32768, step: 512, value: 4096, unit: "tokens" },
      {
        id: "kvPerTok",
        label: "模型单 Token KV 体积",
        value: 320,
        options: [
          { value: 70, label: "紧凑 MLA / 8B 量化 (~70 KiB/tok)" },
          { value: 160, label: "Llama-3 70B GQA FP8 (~160 KiB/tok)" },
          { value: 320, label: "Llama-3 70B GQA FP16 (~320 KiB/tok)" },
          { value: 512, label: "405B 大模型 GQA FP16 (~512 KiB/tok)" }
        ]
      },
      {
        id: "bw",
        label: "P → D 有效互联带宽",
        value: 50,
        options: [
          { value: 400, label: "同机 NVLink 4.0 (~400 GB/s)" },
          { value: 50, label: "同集群 InfiniBand RDMA (~50 GB/s)" },
          { value: 12, label: "100GbE 普通以太网 (~12 GB/s)" },
          { value: 3, label: "跨集群 / 跨机房专线 (~3 GB/s)" }
        ]
      },
      {
        id: "pGpus",
        label: "8 卡总池中 P:D 配比",
        min: 1,
        max: 6,
        step: 1,
        value: 2,
        format: function (x) { return x + "P : " + (8 - x) + "D"; }
      }
    ],
    compute: function (v) {
      var kvMB = (v.isl * v.kvPerTok) / 1024;
      var kvGB = kvMB / 1024;
      var fixedMs = v.bw >= 300 ? 0.3 : v.bw >= 40 ? 1.2 : v.bw >= 10 ? 3.5 : 10.0;
      var tXferMs = (kvGB / v.bw) * 1000 + fixedMs;
      var msPerTok = v.kvPerTok <= 80 ? 0.016 : v.kvPerTok <= 180 ? 0.032 : v.kvPerTok <= 350 ? 0.052 : 0.095;
      var tPrefillMs = v.isl * msPerTok + 6;
      var ttftMs = tPrefillMs + tXferMs;
      var xferShare = (tXferMs / ttftMs) * 100;

      /* 假设平均输出 OSL=512，估算理想 P:D 卡数配比 */
      var dTokPerSec = v.kvPerTok <= 80 ? 3600 : v.kvPerTok <= 180 ? 2200 : v.kvPerTok <= 350 ? 1400 : 800;
      var pWorkSec = tPrefillMs / 1000;
      var dWorkSec = 512 / dTokPerSec;
      var idealPShare = pWorkSec / (pWorkSec + dWorkSec);
      var idealP = Math.max(1, Math.min(7, Math.round(8 * idealPShare)));
      var dGpus = 8 - v.pGpus;
      var pLoad = (pWorkSec / v.pGpus);
      var dLoad = (dWorkSec / dGpus);
      var balancePct = (Math.min(pLoad, dLoad) / Math.max(pLoad, dLoad)) * 100;
      var bottleText = pLoad > dLoad * 1.25 ? "Prefill 池偏紧" : dLoad > pLoad * 1.25 ? "Decode 池偏紧" : "P/D 配比均衡";

      var verdictTone, verdictMsg;
      if (v.isl <= 1024) {
        verdictTone = "bad";
        verdictMsg = String.raw`**负优化警告（建议本地 Prefill）**：输入仅 ` + v.isl + String.raw` tokens，Prefill 计算本身只要 ` + tPrefillMs.toFixed(0) + String.raw` ms，但 KV 传输 + 调度交接吃掉 **` + xferShare.toFixed(1) + String.raw`%** 的 TTFT。对照原文「Thresholds matter / Local prefill can be faster」——短请求强行拆池往往让吞吐和延迟倒退 20–30%。`;
      } else if (xferShare <= 15) {
        verdictTone = "good";
        verdictMsg = String.raw`**强烈值得 PD 分离**：本次需搬运 **` + (kvGB >= 1 ? kvGB.toFixed(2) + " GB" : kvMB.toFixed(0) + " MB") + String.raw`** KV Cache，但高带宽互联把传输压到 **` + tXferMs.toFixed(1) + String.raw` ms**（仅占 TTFT 的 **` + xferShare.toFixed(1) + String.raw`%**），几乎零代价换取 P/D 零干扰与独立并行调优！建议 8 卡参考配比约 **` + idealP + "P:" + (8 - idealP) + "D**" + String.raw`（当前 ` + bottleText + String.raw`）。`;
      } else if (xferShare <= 35) {
        verdictTone = "warn";
        verdictMsg = String.raw`**临界区（适合 PrfaaS 选择性分离）**：KV 传输占到 TTFT 的 **` + xferShare.toFixed(1) + String.raw`%**（` + tXferMs.toFixed(1) + String.raw` ms）。建议仅将未命中 Prefix Cache 的长请求送往远端 Prefill 池，短请求和缓存高命中请求直接留在 Decode 节点本地处理，或开启 KV FP8 量化/MLA 把传输体积砍半。`;
      } else {
        verdictTone = "bad";
        verdictMsg = String.raw`**传输拖垮收益（不建议盲目分离）**：KV 传输耗时高达 **` + tXferMs.toFixed(0) + String.raw` ms**，竟占总 TTFT 的 **` + xferShare.toFixed(1) + String.raw`%**！网络搬运彻底吞掉了拆分算力的红利。必须升级互联（如 RDMA/NIXL）、压缩 KV 体积（FP8/MLA），或退回同机混部 + Chunked Prefill。`;
      }

      return {
        metrics: [
          { label: "需搬运 KV 体积", value: kvGB >= 1 ? kvGB.toFixed(2) + " GB" : kvMB.toFixed(0) + " MB", tone: kvGB > 2 ? "warn" : "accent" },
          { label: "Prefill 计算耗时", value: tPrefillMs.toFixed(0) + " ms", tone: "accent" },
          { label: "KV 搬运耗时", value: tXferMs.toFixed(1) + " ms", tone: xferShare <= 15 ? "good" : xferShare <= 35 ? "warn" : "bad" },
          { label: "传输占 TTFT 比例", value: xferShare.toFixed(1) + "%", tone: verdictTone }
        ],
        bars: [
          { label: "Prefill 计算占比", pct: (tPrefillMs / ttftMs) * 100, text: tPrefillMs.toFixed(0) + " ms", tone: "accent" },
          { label: "KV 传输占比", pct: xferShare, text: xferShare.toFixed(1) + "%", tone: xferShare <= 15 ? "good" : xferShare <= 35 ? "warn" : "bad" },
          { label: "P:D 卡池均衡度", pct: balancePct, text: bottleText + " (建议 " + idealP + "P:" + (8 - idealP) + "D)", tone: balancePct >= 75 ? "good" : "warn" }
        ],
        verdict: verdictMsg
      };
    },
    caption: "按典型 OSL=512 与 H100 量级估算，用来看「ISL、KV 体积、互联带宽、P:D 配比」四者的盈亏拐点；具体线上配比仍需按实际前缀命中率与流量波形实测。"
  },
  sections: [
    {
      anchor: "The problems with collocating prefill and decode",
      title: "锁定病灶 (The Crux)：Prefill 与 Decode 混部为什么必然互相毁灭？",
      badge: "OSTEP 第 1 步 · 核心难题",
      md: String.raw`先看两阶段在 GPU 物理资源上的极端分裂：
- **Prefill（计算密集）**：一次性并行处理整段 Prompt 并写出初始 KV Cache。矩阵规模大、算术强度高，卡在 **Tensor Core 算力墙**，直接决定用户等第一字的时间 **TTFT**。
- **Decode（带宽密集）**：每次只生成 1 个 token，却要把整套模型权重 + 不断膨胀的 KV Cache 从 HBM 完整读一遍。算力大量闲置、卡在 **HBM 显存带宽墙**，直接决定流式吐字流畅度 **ITL**。

**传统混部（Collocation）撞上了什么墙？**
在多请求并发到达时，GPU 同一时刻只能跑一种阶段：
1. **长 Prefill 劫持全机 Decode**：只要进来一条 16k token 的长 Prompt，GPU 被它的 Prefill 霸占几百毫秒，所有正在流式吐字的 Decode 请求集体原地卡住，**P95/P99 ITL 瞬间飙出毛刺**（这正是原文 Figure 2 引用的 **DistServe** 经典实验结论）。
2. **并行与 Batch 调参互相打架**：想压低 TTFT 往往需要更大 TP 或限制混批，想压低 Decode 成本又需要超大 Batch 摊薄权重读取——两阶段绑在同一张卡上，任何调优都顾此失彼。`,
      readTip: "看左文 Figure 2（DistServe 结果图）时抓住重点：混部恶化的不只是平均延迟，而是尾延迟（Tail Latency）——只要队列里偶尔混进一条长输入，所有在线用户的吐字就会一起卡顿。",
      pitfall: "有人会问「Chunked Prefill（如 SARATHI）不是能把长 Prefill 切块塞进 Decode 吗？」确实能大幅缓解 ITL 毛刺，但它依然让两阶段共享同一套 TP/硬件配置，且无法独立按流量波形扩缩 Prefill 与 Decode 算力。"
    },
    {
      anchor: "Why disaggregation makes sense",
      title: "架构破局：拆成 Prefill 池 + Decode 池，让两堵墙各自独立优化",
      badge: "OSTEP 第 2 步 · 拆池解耦",
      md: String.raw`既然两阶段脾气截然相反，**PD 分离**的做法干脆利落：**物理上划分专门的 Prefill Worker 池与 Decode Worker 池**。新请求先发往 Prefill 池算完 Prompt 产出 KV Cache，再经高速互联把 KV Cache 移交给 Decode 池持续吐字。

拆完之后，系统立刻解锁三项混部永远做不到的红利：
1. **按业务特征独立配比扩缩容（Dedicated Resource Allocation）**：如果业务是重度多轮对话或 Agent（前缀重叠率极高、Prefix Cache 命中率高），Prefill 实际计算量很少，就可以把绝大部分 GPU 划给 Decode 池（例如 ` + "`1P : 7D`" + String.raw`），不再浪费算力。
2. **彻底消除阶段互扰与 P99 毛刺（Parallel Execution）**：长 Prefill 再重也只影响 Prefill 池队列，Decode 池可以像节拍器一样匀速输出，尾延迟大幅收敛。
3. **各自定制最优并行策略（Independent Tuning）**：Prefill 池可以选最利于压低 TTFT 的并行切法，Decode 池可以选最利于扩大 Batch、塞满 KV Cache 的并行切法，互不妥协。

如今主流生态都已原生跟进：**vLLM、SGLang、MAX、NVIDIA Dynamo、llm-d** 均已支持 PD 分离架构。`,
      viz: {
        type: "svg",
        title: "PD 混部干扰时间线 vs PD 分离池与 KV 传输架构",
        sub: "上：混部 GPU 上长 Prefill 暴力打断所有在途 Decode，制造严重 ITL 尾延迟；下：独立 P/D 池解耦并行，通过高速通道异步移交 KV。",
        svg: `<svg viewBox="0 0 640 296" role="img" aria-label="PD 混部干扰时间线与 PD 分离架构对比图">
  <defs>
    <marker id="pd-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-ink)"/>
    </marker>
    <marker id="pd-arr-warn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-warn)"/>
    </marker>
  </defs>

  <!-- Top: Collocated -->
  <rect x="16" y="16" width="608" height="108" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="30" y="37" font-size="12" font-weight="600" fill="var(--fig-bad)">① 传统 PD 混部（同一组 GPU）：长 Prefill 直接卡死在途 Decode</text>

  <text x="30" y="72" font-size="11" font-weight="600" fill="var(--fig-ink)">GPU 时间轴</text>
  <rect x="104" y="54" width="38" height="28" rx="4" fill="var(--fig-good)"/>
  <text x="123" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">D1</text>
  <rect x="146" y="54" width="38" height="28" rx="4" fill="var(--fig-good)"/>
  <text x="165" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">D2</text>
  <rect x="190" y="54" width="186" height="28" rx="4" fill="var(--fig-bad)"/>
  <text x="283" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">Req B · 长 Prefill（霸占算力）</text>
  <rect x="382" y="54" width="38" height="28" rx="4" fill="var(--fig-good)"/>
  <text x="401" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">D3</text>
  <rect x="424" y="54" width="38" height="28" rx="4" fill="var(--fig-good)"/>
  <text x="443" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">D4</text>
  <rect x="468" y="54" width="138" height="28" rx="4" fill="var(--fig-bad)" opacity="0.85"/>
  <text x="537" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">Req C · 长 Prefill</text>

  <line x1="186" y1="90" x2="380" y2="90" stroke="var(--fig-bad)" stroke-width="1.5" stroke-dasharray="3 3"/>
  <text x="283" y="109" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">在途用户 A 被迫停顿：ITL P99 暴涨！</text>

  <!-- Bottom: Disaggregated -->
  <rect x="16" y="138" width="608" height="142" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="30" y="159" font-size="12" font-weight="600" fill="var(--fig-good)">② PD 分离架构：独立算力池与带宽池，零互扰 + 各自最优并行</text>

  <!-- Prefill Pool -->
  <rect x="30" y="174" width="182" height="90" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="121" y="195" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">Prefill 池（算力优先）</text>
  <text x="121" y="214" text-anchor="middle" font-size="11" fill="var(--fig-ink)">专攻长 Prompt 并行计算</text>
  <text x="121" y="232" text-anchor="middle" font-size="11" fill="var(--fig-muted)">独立 TP · 压低 TTFT</text>
  <text x="121" y="250" text-anchor="middle" font-size="11" fill="var(--fig-muted)">产出初始 KV Cache</text>

  <!-- KV Transfer bridge -->
  <rect x="234" y="190" width="150" height="58" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="309" y="211" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">高速 KV Cache 传输</text>
  <text x="309" y="229" text-anchor="middle" font-size="11" fill="var(--fig-ink)">NVLink / RDMA / NIXL</text>
  <text x="309" y="244" text-anchor="middle" font-size="11" fill="var(--fig-muted)">盈亏决定线！</text>

  <line x1="212" y1="219" x2="232" y2="219" stroke="var(--fig-warn)" stroke-width="2" marker-end="url(#pd-arr-warn)"/>
  <line x1="384" y1="219" x2="404" y2="219" stroke="var(--fig-warn)" stroke-width="2" marker-end="url(#pd-arr-warn)"/>

  <!-- Decode Pool -->
  <rect x="406" y="174" width="204" height="90" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="508" y="195" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Decode 池（显存带宽优先）</text>
  <rect x="422" y="206" width="32" height="22" rx="3" fill="var(--fig-good)"/>
  <text x="438" y="221" text-anchor="middle" font-size="11" fill="var(--surface)">D1</text>
  <rect x="458" y="206" width="32" height="22" rx="3" fill="var(--fig-good)"/>
  <text x="474" y="221" text-anchor="middle" font-size="11" fill="var(--surface)">D2</text>
  <rect x="494" y="206" width="32" height="22" rx="3" fill="var(--fig-good)"/>
  <text x="510" y="221" text-anchor="middle" font-size="11" fill="var(--surface)">D3</text>
  <rect x="530" y="206" width="32" height="22" rx="3" fill="var(--fig-good)"/>
  <text x="546" y="221" text-anchor="middle" font-size="11" fill="var(--surface)">D4</text>
  <rect x="566" y="206" width="32" height="22" rx="3" fill="var(--fig-good)"/>
  <text x="582" y="221" text-anchor="middle" font-size="11" fill="var(--surface)">D5</text>
  <text x="508" y="249" text-anchor="middle" font-size="11" fill="var(--fig-ink)">匀速流式吐字 · P99 ITL 平滑</text>
</svg>`,
        caption: "PD 分离的核心交换：用一次可控的高速 KV 搬运，买断整个生成周期内不再被长 Prefill 打断的确定性。"
      },
      readTip: "读左文「Key benefits」三条时，把第一条（按前缀重叠率调整 P:D 配比）和第三条（独立并行调优）圈出来，这是区分 PD 分离与 Chunked Prefill 的关键价值。",
      pitfall: "很多团队以为拆完池就万事大吉，忘了 P:D 静态卡数配比本身也会失衡——白天短问答、晚上长文档分析时，固定 2P:6D 会导致白天 P 闲着、晚上 D 饿死。"
    },
    {
      anchor: "Disaggregation isn’t always a silver bullet",
      title: "反转与现实校验：为什么盲目上 PD 分离会让性能倒退 20–30%？",
      badge: "OSTEP 第 3 步 · 暴露新瓶颈",
      md: String.raw`这是整篇文章最有工程含金量的一节。原文毫不客气地泼了四盆冷水——PD 分离绝不是银弹，配错了甚至比混部慢 **20–30%**：

1. **规模与配置门槛（Thresholds matter）**：负载太小、卡数太少或 P:D 配比失调时，拆池反而导致一边排队、一边空转，资源碎片化吞掉所有收益。
2. **短 Prompt 与高缓存命中时，本地 Prefill 更快**：如果请求本身只有几百 token，或者 Decode 节点上已经命中了 90% 的 Prefix Cache，剩下 10% 直接在 Decode 卡本地算完只需几毫秒，远比跨节点调度再传 KV 省事又快。
3. **KV 搬运协议与三道架构选择题**：必须依赖低延迟、硬件无关的传输层（如 **NIXL、CXL、NVMe-oF**），并在上线前回答三个系统设计问题：
   - Decode 直接从 Prefill 拉取 KV 块，还是双方读写同一个共享缓存层？
   - Prefill 算完立刻推送（Eager），还是等 Decode 真正排到它时再拉取（Lazy）？
   - 路由器怎么判断某条请求该复用已有缓存、本地 Prefill，还是送往独立 Prefill 池？
4. **KV 布局与异构缓存兼容性（Cache compatibility）**：P 端和 D 端必须在 **KV 内存排布（Layout）、Page Size、dtype、Attention 变体**上完全对齐；一旦涉及量化 KV、VLM 视觉编码器状态、或投机解码的辅助缓存，跨端交接的复杂度会成倍上升。`,
      readTip: "仔细看原文列出的那三个带问号的生产设计题，以及末尾提醒——PD 分离必须和 Prefix Caching、KV Cache Offloading 当成同一套架构整体设计。",
      pitfall: "上线异构模型（例如 VLM 多模态或开启 FP8 KV Cache + 投机解码）时，千万别假设 P/D 传输层开箱即用：P 端和 D 端的 block_size、KV dtype 或并行切分维度只要对不上，就会触发隐式格式重排把传输延迟翻倍。"
    },
    {
      anchor: "Cross-cluster prefill-decode disaggregation",
      title: "前沿演化：跨集群 / 跨机房 PD 分离，给算力芯片和带宽芯片各配专场",
      badge: "OSTEP 第 4 步 · 异构硬件解耦",
      md: String.raw`过去 PD 分离默认 P 节点和 D 节点是同一个高带宽集群里的邻居；但硬件生态正在向极端专业化分化，催生了**跨集群（甚至跨数据中心）PD 分离**：

- **专芯专用（The right chip for the right job）**：原文点名了两类代表性硅片——**NVIDIA Rubin CPX** 专注拉满 Prefill 算力吞吐，而 **Groq LPU** 专注提供极致 Decode 内存带宽。现实中这些异构芯片通常按硬件类型部署在各自独立的集群里，不拆跨集群根本没法把两者拼到同一条推理流水线上。
- **弹性扩缩容（Flexibility）**：业务流量、Prompt 长度、Prefix 命中率全天剧烈波动，把 P 和 D 锁死在单个机房集群里等于被固定卡数配比绑架；跨集群后可以各自独立弹性扩缩。

**但跨集群立刻把「KV 搬运成本」放大了一个数量级**：
在顶部探针里把互联切换到 ` + "`跨集群专线 (~3 GB/s)`" + String.raw`，一条 8k Prompt 的 70B FP16 KV Cache 体积高达 $2.5\text{ GB}$，光走网线就要 **840+ ms**——比算力集群帮你省下的 Prefill 时间还长！如果傻傻把所有请求都跨机房发过去，性能必然崩盘。`,
      readTip: "结合顶部滑块探针把带宽从 400 GB/s 拖到 3 GB/s，亲眼看传输占比从 1.5% 飙升到 60%+，就能瞬间理解左文「The core problem: KV cache movement」为什么是跨集群的生死线。",
      pitfall: "跨集群 PD 分离对单 Token KV 体积极度敏感：相比标准 MHA/GQA FP16，采用 MLA（如 DeepSeek 系列）或激进 KV 量化的模型因为 KV 体积缩小 4–8 倍，才是跨集群分离真正能跑通的先决条件。"
    },
    {
      anchor: "Prefill-as-a-Service",
      title: "终极解药 PrfaaS：别全量跨集群，只把「长且未命中」的请求送去远端",
      badge: "OSTEP 第 5 步 · 选择性路由",
      md: String.raw`既然跨集群全量外发会亏在短请求和已缓存请求上，**Prefill-as-a-Service（PrfaaS）** 给出的思路极其优雅：**把跨集群 PD 变成一道智能路由分流题——挑食，不挑全吃！**

- **留在本地 Decode 集群**：短 Prompt，或者本地已有高比例 Prefix Cache 命中的请求（重算量小，省掉跨网传输）。
- **发往远端 Prefill 算力集群**：真正**长且未命中缓存**的重型 Prefill（远端算力加速省下的时间远大于跨集群传 KV 的开销）。

调度器综合 **未命中 Prompt 长度、Prefix 缓存局部性、Prefill 队列压力、Decode 余量、可用网络带宽** 五个信号实时做决策。原文引用论文结果显示，相比标准全量 PD 基线，这种选择性分流拿到了：
- **+54%** 更高总吞吐
- **-64%** 更低 P90 TTFT

核心启示在于：这些惊人收益**不只是靠更快的芯片，而是靠把每条请求送到边际收益为正的那一边**。`,
      viz: {
        type: "svg",
        title: "PrfaaS 选择性跨集群路由：短/命中留本地，长/冷请求去远端算力池",
        sub: "用未命中 token 长度与网络带宽作为闸门，避免为短请求白付跨机房 KV 搬运税。",
        svg: `<svg viewBox="0 0 640 226" role="img" aria-label="PrfaaS 选择性跨集群 PD 分离路由分流图">
  <defs>
    <marker id="pd-prfaas-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-ink)"/>
    </marker>
    <marker id="pd-prfaas-good" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
    <marker id="pd-prfaas-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-a)"/>
    </marker>
  </defs>

  <rect x="16" y="16" width="608" height="194" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>

  <!-- Incoming -->
  <rect x="28" y="84" width="94" height="54" rx="8" fill="var(--surface)" stroke="var(--fig-ink)" stroke-width="1.3"/>
  <text x="75" y="106" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">新到达请求</text>
  <text x="75" y="124" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Prompt + 上下文</text>

  <!-- Router / Gate -->
  <rect x="148" y="64" width="144" height="94" rx="8" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="220" y="86" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">PrfaaS 智能调度闸门</text>
  <text x="220" y="106" text-anchor="middle" font-size="11" fill="var(--fig-ink)">① 未命中 token 数</text>
  <text x="220" y="124" text-anchor="middle" font-size="11" fill="var(--fig-ink)">② Prefix 局部性 &amp; 队列</text>
  <text x="220" y="142" text-anchor="middle" font-size="11" fill="var(--fig-ink)">③ 跨集群可用带宽</text>

  <line x1="122" y1="111" x2="146" y2="111" stroke="var(--fig-ink)" stroke-width="1.8" marker-end="url(#pd-prfaas-arr)"/>

  <!-- Top Path: Short or Cached -> Local -->
  <path d="M 292 84 L 352 84 L 352 60 L 420 60" fill="none" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#pd-prfaas-good)"/>
  <text x="355" y="49" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">短 / 高缓存命中</text>

  <rect x="424" y="30" width="186" height="62" rx="8" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.4"/>
  <text x="517" y="53" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">本地 Decode 集群直算</text>
  <text x="517" y="72" text-anchor="middle" font-size="11" fill="var(--fig-ink)">复用本地 KV · 零跨网开销</text>

  <!-- Bottom Path: Long Uncached -> Remote Prefill -> KV back to Decode -->
  <path d="M 292 138 L 328 138 L 328 162 L 350 162" fill="none" stroke="var(--fig-a)" stroke-width="1.8" marker-end="url(#pd-prfaas-a)"/>
  <text x="328" y="198" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">长且未命中</text>

  <rect x="354" y="128" width="144" height="66" rx="8" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.4"/>
  <text x="426" y="150" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">远端 Prefill 算力集群</text>
  <text x="426" y="168" text-anchor="middle" font-size="11" fill="var(--fig-ink)">如 Rubin CPX 专算</text>
  <text x="426" y="184" text-anchor="middle" font-size="11" fill="var(--fig-muted)">省下海量算力时间</text>

  <!-- Return KV arrow -->
  <path d="M 498 162 L 548 162 L 548 95" fill="none" stroke="var(--fig-warn)" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#pd-prfaas-arr)"/>
  <text x="580" y="136" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">回传 KV</text>
</svg>`,
        caption: "PrfaaS 的本质是把「全拆还是不拆」的二元对立，升级成逐请求按收益动态决策的混合路由架构。"
      },
      readTip: "读完左文最后两段记住判断标准：只有「大量长且未命中缓存的 Prompt + 懂缓存和带宽的调度器」同时具备时，跨集群 PD 分离才值得投入；否则老老实实留在单集群内最稳最快。",
      pitfall: "千万别把「系统有长输入」等同于「需要跨集群 PD」：如果是 32k 上下文的多轮客服或代码仓对话，但 95% 前缀都在本地 Decode 池命中缓存，真正未命中的只有最后 200 token，这时强推远端 Prefill 纯属画蛇添足。"
    }
  ],
  checks: [
    {
      q: "为什么在 PD 混部下，偶尔进来一条 16k token 的长请求会让所有正在流式输出的普通聊天用户同时感受到卡顿？",
      a: String.raw`因为 Prefill 是算力密集型整块矩阵运算，同一张 GPU 同一时刻只能运行一个阶段；长请求占据 GPU 执行几百毫秒 Prefill 期间，所有在途 Decode 请求被强制排队等待，直接造成 **ITL（词间延迟）P95/P99 尾延迟暴涨**。`
    },
    {
      q: "用顶部探针算一算：部署 Llama-3 70B GQA FP16（320 KiB/tok）处理 8,192 token 输入时，同机 NVLink（400 GB/s）和跨机房 25 Gbps（~3 GB/s）搬运一次 KV Cache 的耗时相差多少倍？这说明什么？",
      a: String.raw`KV 体积 $= 8192 \times 320\text{ KiB} = 2.5\text{ GiB}$。在 400 GB/s NVLink 下只需约 **6.5 ms**（占 TTFT 不到 2%），PD 分离净赚巨大；而在 3 GB/s 跨机房链路上光传输就要 **840+ ms**（比 Prefill 计算本身还久！），相差超过 **120 倍**。这说明 PD 分离的盈亏高度依赖「互联带宽 × KV 体积」，跨集群必须结合 KV 压缩（如 MLA/FP8）和 PrfaaS 选择性路由。`
    },
    {
      q: "为什么 PrfaaS（Prefill-as-a-Service）不是把所有请求都送到远端算力集群，而是只送「长且未命中缓存」的请求？",
      a: String.raw`因为短 Prompt 或高 Prefix Cache 命中请求实际需要重算的 token 极少，远端算力集群省下的计算时间远小于跨集群搬运 KV Cache 的网络延迟；把它们留在本地 Decode 集群直接算完，只把真正重的冷长 Prefill 外发，才能避免为短请求白交跨网过路费（论文报告由此获得 +54% 吞吐与 -64% P90 TTFT）。`
    }
  ]
});
