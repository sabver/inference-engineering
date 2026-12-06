window.IEGuide.register("books/web-books/llm-inference-handbook/docs/inference-optimization/kv-cache-offloading.md", {
  title: "KV Cache 分级卸载：把冷会话挪出昂贵 HBM，但必须算清「搬运 vs 重算」盈亏拐点",
  enTitle: "KV cache offloading",
  book: "LLM Inference Handbook",
  group: "hb-inference-opt",
  groupLabel: "LLM Inference Handbook · 推理系统优化",
  readMin: 12,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "ostep",
  modelLabel: "OSTEP · 核心难题破案",
  modelShort: "OSTEP 破案",
  secondaryModelLabel: "副模型：3Blue1Brown · 搬运 vs 重算盈亏拐点手算",
  modelWhy: "KV Offloading 看似直觉（「显存放不下就挪去内存或 SSD」），但真实工程成败完全取决于一道不等式：$T_{\\text{搬运}} < T_{\\text{重算}}$，外加「选择性卸载丢事实」的隐形质量陷阱。用 OSTEP 拆动机 + 3B1B 滑块手算拐点，能一眼看穿何时狂赚、何时血亏。",
  tldr: "昂贵的 GPU HBM 不该被正在打字发呆或几小时前暂停的会话 KV 霸占；**KV Offloading 将冷 KV 异步分级降级到 CPU RAM / 本地 NVMe / 分布式存储，下次命中再通过 DMA 异步拉回**。但只有当**传输耗时明显低于直接重算 Prefill 耗时**（长上下文 + GQA 小 KV + 高速通道）时才赚钱，且采用「选择性只拉回部分 KV」时必须严防上下文密集任务的精度塌方。",
  crux: "长上下文多轮对话和共享代码库把 80 GB HBM 迅速吃干抹净：**留在 GPU 显存里会锁死并发，直接踢掉又会在用户下一句回来时被迫重算几万 token 的 Prefill——把 KV 卸到主机内存或磁盘再搬回来，到底比直接重算快还是慢？**",
  related: [
    { href: "ch/03-memory.html", label: "第 3 章 · GPU 显存账本与 KV 大小推导" },
    { href: "ch/10-kv-cache.html", label: "第 10 章 · KV Cache 分页、复用与卸载" },
    { href: "ch/02-roofline.html", label: "第 2 章 · Roofline：搬运带宽 vs 重算算力" },
    { href: "ch/13-serving.html", label: "第 13 章 · 分布式推理与共享缓存架构" }
  ],
  glossary: [
    { en: "KV Cache Offloading", zh: "KV 缓存分级卸载", hint: "将非活跃或共享的 KV 块从 GPU HBM 移至 CPU RAM、NVMe SSD 或远端存储" },
    { en: "DMA Copy Engine", zh: "DMA 异步拷贝引擎", hint: "让主机内存与 GPU 之间的 KV 搬运和 GPU 计算并行重叠，不卡住前向推理" },
    { en: "Transfer vs. Recomputation", zh: "搬运与重算权衡", hint: "搬运时间线性 O(S)，Prefill 注意力重算含二次项 O(S²)，长序列卸载优势急剧放大" },
    { en: "Selective KV Offloading", zh: "选择性 KV 卸载", hint: "推理时只把「估计重要」的部分历史 KV 搬回 GPU，可能漏掉关键事实导致掉点" },
    { en: "Context Intensity", zh: "上下文信息密度", hint: "区分「长文本找一根针」与「多文档/代码库需综合几十条细节」的关键维度" },
    { en: "KV Connector / Tiering", zh: "KV 连接器 / 多级存储", hint: "vLLM/MAX/SGLang 抽象出的多级 KV 换入换出接口（如 HiCache、LMCache、Mooncake）" }
  ],
  heroViz: {
    type: "sliders",
    title: "盈亏探针 · 从内存/盘拉回 KV vs 直接在 GPU 重算 Prefill，谁更快？",
    sub: "调大上下文长度或切换通道带宽（NVMe 4 GB/s → PCIe Gen4/5 → GH200 C2C），亲眼观察 O(S) 搬运与 O(S²) 重算的交叉盈亏拐点！",
    controls: [
      { id: "ctxLen", label: "上下文长度 S", min: 2048, max: 131072, step: 2048, value: 32768, unit: "tok" },
      {
        id: "kvKb",
        label: "单 token KV 大小",
        value: 128,
        options: [
          { value: 128, label: "128 KB/tok (Llama-3-8B GQA)" },
          { value: 320, label: "320 KB/tok (Llama-3-70B GQA)" },
          { value: 1024, label: "1024 KB/tok (早期 MHA 大 KV)" }
        ]
      },
      {
        id: "bw",
        label: "回传通道有效带宽",
        value: 25,
        options: [
          { value: 4, label: "4 GB/s（本地 NVMe SSD / 慢速网络）" },
          { value: 25, label: "25 GB/s（PCIe Gen4 x16 主机内存）" },
          { value: 50, label: "50 GB/s（PCIe Gen5 x16 主机内存）" },
          { value: 200, label: "200 GB/s（GH200 NVLink-C2C / 高速 RDMA）" }
        ]
      },
      {
        id: "modelB",
        label: "模型规模（影响重算量）",
        value: 8,
        options: [
          { value: 8, label: "8B 模型（H100 有效 500 TFLOP/s）" },
          { value: 70, label: "70B 模型（4×H100 有效 1800 TFLOP/s）" }
        ]
      }
    ],
    compute: function (v) {
      var S = v.ctxLen;
      var kvGiB = (S * v.kvKb) / (1024 * 1024);
      var tXfer = (kvGiB / v.bw) * 1000 + 2; // ms, 含 2ms DMA 调度底噪

      /* Prefill 重算 FLOPs = 线性层 2*N*S + 注意力 4*L*d*S^2（因果折半约 2*L*d*S^2，加读写开销近似 3*L*d*S^2） */
      var N = v.modelB * 1e9;
      var Ld = v.modelB === 8 ? (32 * 4096) : (80 * 8192);
      var effTflops = v.modelB === 8 ? 500 : 1800;
      var flops = 2 * N * S + 3 * Ld * S * S;
      var tRecomp = (flops / (effTflops * 1e12)) * 1000 + 5;

      var ratio = tRecomp / tXfer;
      var maxT = Math.max(tXfer, tRecomp, 1);
      var xferW = Math.max(10, Math.round((tXfer / maxT) * 430));
      var recompW = Math.max(10, Math.round((tRecomp / maxT) * 430));
      var winOffload = tXfer < tRecomp;

      var svg =
        '<svg viewBox="0 0 640 124" role="img" aria-label="KV卸载拉回耗时与直接重算Prefill耗时的动态对比图">' +
        '<text x="16" y="28" font-size="11.5" font-weight="600" fill="' + (winOffload ? 'var(--fig-good)' : 'var(--fig-bad)') + '">从外存拉回 KV</text>' +
        '<rect x="136" y="14" width="' + xferW + '" height="24" rx="4" fill="' + (winOffload ? 'var(--fig-good)' : 'var(--fig-bad)') + '"/>' +
        '<text x="' + Math.min(622, 144 + xferW) + '" y="30" font-size="11.5" font-weight="600" fill="var(--fig-ink)">' + Math.round(tXfer) + ' ms</text>' +
        '<text x="16" y="68" font-size="11.5" font-weight="600" fill="var(--fig-a)">GPU 直接重算</text>' +
        '<rect x="136" y="54" width="' + recompW + '" height="24" rx="4" fill="var(--fig-a)"/>' +
        '<text x="' + Math.min(622, 144 + recompW) + '" y="70" font-size="11.5" font-weight="600" fill="var(--fig-ink)">' + Math.round(tRecomp) + ' ms</text>' +
        '<text x="16" y="106" font-size="11" fill="var(--fig-muted)">KV 总搬运体积 = ' + kvGiB.toFixed(2) + ' GiB ｜ 通道带宽 = ' + v.bw + ' GB/s ｜ 卸载相对重算速度比 = ' + ratio.toFixed(2) + '×</text>' +
        '</svg>';

      var verdict;
      if (ratio >= 3) {
        verdict = "**卸载大赚（提速 " + ratio.toFixed(1) + "×）**：长上下文让重算的 $O(S^2)$ 注意力与线性开销急剧膨胀，而 GQA + 高速通道搬运只需 " + Math.round(tXfer) + " ms，TTFT 收益极其显著！";
      } else if (ratio >= 1.15) {
        verdict = "**卸载略赚（提速 " + ratio.toFixed(2) + "×）**：搬运快于重算，可开启主机内存层卸载并尽量用异步 DMA 与计算重叠；但若命中率偏低，别盲目落到更慢的本地磁盘层。";
      } else {
        verdict = "**卸载血亏（搬运比直接重算还慢 " + (1 / ratio).toFixed(2) + "×）！** 上下文较短、单 token KV 偏大或通道太慢（如 4 GB/s 慢盘），老老实实丢掉重算反而更快。";
      }

      return {
        svg: svg,
        metrics: [
          { label: "单会话 KV 体积", value: kvGiB.toFixed(2) + " GiB", tone: kvGiB > 16 ? "warn" : "c" },
          { label: "外存拉回耗时", value: Math.round(tXfer) + " ms", tone: winOffload ? "good" : "bad" },
          { label: "直接重算耗时", value: Math.round(tRecomp) + " ms", tone: "accent" },
          { label: "TTFT 加速比", value: ratio.toFixed(2) + "×", tone: ratio >= 2 ? "good" : ratio >= 1 ? "warn" : "bad" }
        ],
        bars: [
          { label: "搬运占比（相对较慢者）", pct: (tXfer / maxT) * 100, text: Math.round(tXfer) + " ms", tone: winOffload ? "good" : "bad" },
          { label: "重算占比（相对较慢者）", pct: (tRecomp / maxT) * 100, text: Math.round(tRecomp) + " ms", tone: "accent" }
        ],
        verdict: verdict
      };
    },
    caption: "把上面的滑块切到「MHA 1024 KB/tok + 4 GB/s 慢盘 + 4K 上下文」试试看——立刻就能亲手验证为什么 GQA 与 PCIe/C2C 带宽是 KV Offloading 真正起飞的前提。"
  },
  sections: [
    {
      anchor: "Why does KV cache become a bottleneck in LLM inference?",
      title: "破案起点：HBM 不是被正在说话的人撑爆的，而是被「发呆的老会话」占死的",
      badge: "OSTEP 破案 · 显存矛盾",
      md: "前面我们用 PagedAttention 消除了碎片，用 Prefix Caching 复用了共享开头，但很快会撞上第三堵墙：**真实世界的对话是断断续续的！**\n\n- 用户问完一个问题，花 3 分钟读完回复、思考、再慢慢敲下一句；\n- IDE 里的编码助手，几十位工程师一天里反复在同一个 60K token 的代码仓库上下文上提问；\n- 后台 Agent 等外部工具返回需要几十秒。\n\n在这些间隙里，这几 GB 的 KV Cache **一动不动地霸占着每 GB 价格极高的 HBM**：\n- **死守在 HBM 里**：活跃并发被彻底锁死，昂贵的 GPU 算力空转；\n- **直接清空扔掉**：用户 2 分钟后回来发第二句，GPU 又得把 32K 上下文从头跑一遍 Prefill，TTFT 飙到几秒！\n\n**KV Cache Offloading 的破局思路酷似操作系统的内存换出（Swap）**：既然冷会话短期用不到，就把它异步降级到便宜 10–100 倍、容量大几十倍的 **CPU DRAM / 本地 NVMe / 分布式内存池**里存着；一旦用户回来或另一位同事命中了同一段前缀，再按需异步搬回 GPU。",
      readTip: "紧扣原文第三段的洞见：*not all KV cache data needs to stay in GPU memory at all times* —— 把「热 KV 留 HBM 跑计算、冷 KV 驻 DRAM/盘保状态」分层，是长上下文降本增效的关键。",
      pitfall: "不要把 KV Offloading 理解成「单条超长请求显存放不下时一边 decode 一边从硬盘流式读 KV」——虽然研究界有逐层流式换入，但生产引擎（vLLM/SGLang/MAX）最成熟、收益最高的是**把已完成的前缀块作为 L2/L3 外部前缀缓存**，在下一轮 Prefill 时拉回复用！"
    },
    {
      anchor: "How to calculate the KV cache size",
      title: "3B1B 手算账本：一条 32K 上下文的 KV 到底吃掉多少 GB？",
      badge: "3B1B 手算 · 容量公式",
      md: "原文内置了一个 `KVCacheCalculator` 计算器，它背后的精确公式非常简单，每个推理工程师都该闭眼写出来：\n\n$$\\text{KV Size (Bytes)} = 2 \\times N_{\\text{layers}} \\times N_{\\text{kv\\_heads}} \\times D_{\\text{head}} \\times S \\times \\text{bytes} \\times B$$\n\n- **$2$**：Key 和 Value 各存一份；\n- **$N_{\\text{layers}}$**：Transformer 层数（`num_hidden_layers`）；\n- **$N_{\\text{kv\\_heads}} \\times D_{\\text{head}}$**：注意原文 Info 提示——对于早期 **MHA** 模型，它等于 `hidden_size`；但对于现代 **GQA** 模型（如 Llama-3 / Qwen2.5），`num_key_value_heads` 远小于 `num_attention_heads`，千万别直接拿 `hidden_size` 算，会算大 4–8 倍！\n- **$\\text{bytes}$**：FP16/BF16 为 `2`，FP8 KV 量化为 `1`。\n\n**两个具体数字对照，立刻建立体感**：\n- **Llama-3.1-8B（GQA）**：$N_{\\text{layers}}=32,\\ N_{\\text{kv\\_heads}}=8,\\ D_{\\text{head}}=128,\\ \\text{BF16}=2\\text{B}$\n  $$\\text{每 token} = 2 \\times 32 \\times 8 \\times 128 \\times 2 = \\mathbf{128\\text{ KB}} \\implies 32\\text{K 上下文} = \\mathbf{4.0\\text{ GiB/会话}}$$\n- **早期 MHA-13B**：$N_{\\text{layers}}=40,\\ H=40,\\ D=128,\\ \\text{BF16}=2\\text{B}$\n  $$\\text{每 token} = 2 \\times 40 \\times 40 \\times 128 \\times 2 = \\mathbf{800\\text{ KB}} \\implies 32\\text{K 上下文} = \\mathbf{25.0\\text{ GiB/会话}}$$\n\n看清这组数字你就明白：哪怕是 GQA 瘦身后的 8B 模型，只要同时有 20 个 32K 休眠会话，就会吃掉整整 **80 GiB**——一张 A100/H100 瞬间归零！",
      readTip: "左侧 Info 框告诉你直接去 Hugging Face 仓库的 `config.json` 里查这几个字段；实操时重点找 `num_hidden_layers`、`num_key_value_heads` 和 `head_dim`（缺省则为 `hidden_size / num_attention_heads`）。",
      pitfall: "计算 GQA 模型时误用 `hidden_size` 代替 `num_key_value_heads × head_dim` 是全行业最高频的算术乌龙（比如给 Llama-3-70B 算错 8 倍显存），上线排配机器前务必核对 `num_key_value_heads`！"
    },
    {
      anchor: "When should you offload the KV cache for LLMs?",
      title: "五大适用场景与「HBM → DRAM → NVMe → 分布式存储」四级卸载阶梯",
      badge: "Whole Game · 存储金字塔",
      md: "原文列出了最值得上 KV Offloading 的五大生产场景：**超长上下文窗口**、**多用户/多 Agent 共享同一文档或代码库**、**显存吃紧需压成本**、**多节点分布式共享缓存**、以及**间歇性停顿的多轮会话**。\n\n把这些场景映射到底层硬件，你就看到了现代推理栈的**四级 KV 存储阶梯**——每一往下走一层，容量暴涨一个数量级、每 GB 成本暴跌一个数量级，但回传带宽也逐级下降：",
      viz: {
        type: "svg",
        title: "HBM → CPU RAM → 本地 NVMe → 分布式存储：四级 KV 卸载阶梯",
        sub: "左到右容量扩大百倍、成本大降；引擎通过异步 DMA 拷贝引擎把冷块逐级下沉、命中时提前预取回 GPU。",
        svg: `<svg viewBox="0 0 640 248" role="img" aria-label="GPU HBM到CPU内存、本地NVMe与分布式存储的四级KV缓存卸载阶梯图">
  <defs>
    <marker id="kvo-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-a)"/>
    </marker>
    <marker id="kvo-arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 Z" fill="var(--fig-good)"/>
    </marker>
  </defs>

  <rect x="16" y="22" width="136" height="142" rx="9" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.8"/>
  <text x="84" y="44" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-a)">L1 · GPU HBM</text>
  <text x="84" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">容量：80–141 GB</text>
  <text x="84" y="86" text-anchor="middle" font-size="11" fill="var(--fig-good)">带宽：3.3–4.8 TB/s</text>
  <text x="84" y="106" text-anchor="middle" font-size="11" fill="var(--fig-bad)">成本：极高</text>
  <line x1="28" y1="118" x2="140" y2="118" stroke="var(--fig-line)"/>
  <text x="84" y="138" text-anchor="middle" font-size="11" fill="var(--fig-muted)">活跃解码请求</text>
  <text x="84" y="154" text-anchor="middle" font-size="11" fill="var(--fig-muted)">最高频热前缀</text>

  <rect x="174" y="22" width="136" height="142" rx="9" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="242" y="44" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-good)">L2 · CPU RAM</text>
  <text x="242" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">容量：512 GB–2 TB</text>
  <text x="242" y="86" text-anchor="middle" font-size="11" fill="var(--fig-ink)">PCIe4/5：25–55 GB/s</text>
  <text x="242" y="106" text-anchor="middle" font-size="11" fill="var(--fig-good)">GH200 C2C：450 GB/s</text>
  <line x1="186" y1="118" x2="298" y2="118" stroke="var(--fig-line)"/>
  <text x="242" y="138" text-anchor="middle" font-size="11" fill="var(--fig-muted)">短暂停顿会话</text>
  <text x="242" y="154" text-anchor="middle" font-size="11" fill="var(--fig-muted)">性价比最高主力层</text>

  <rect x="332" y="22" width="136" height="142" rx="9" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="400" y="44" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-warn)">L3 · 本地 NVMe</text>
  <text x="400" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">容量：4–30 TB</text>
  <text x="400" y="86" text-anchor="middle" font-size="11" fill="var(--fig-warn)">带宽：3–12 GB/s</text>
  <text x="400" y="106" text-anchor="middle" font-size="11" fill="var(--fig-good)">成本：很低</text>
  <line x1="344" y1="118" x2="456" y2="118" stroke="var(--fig-line)"/>
  <text x="400" y="138" text-anchor="middle" font-size="11" fill="var(--fig-muted)">长文档冷归档</text>
  <text x="400" y="154" text-anchor="middle" font-size="11" fill="var(--fig-muted)">需校验重算拐点</text>

  <rect x="490" y="22" width="134" height="142" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>
  <text x="557" y="44" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--fig-c)">L4 · 分布式缓存池</text>
  <text x="557" y="66" text-anchor="middle" font-size="11" fill="var(--fig-ink)">容量：PB 级跨节点</text>
  <text x="557" y="86" text-anchor="middle" font-size="11" fill="var(--fig-c)">RDMA：25–100 GB/s</text>
  <text x="557" y="106" text-anchor="middle" font-size="11" fill="var(--fig-muted)">Mooncake / LMCache</text>
  <line x1="502" y1="118" x2="612" y2="118" stroke="var(--fig-line)"/>
  <text x="557" y="138" text-anchor="middle" font-size="11" fill="var(--fig-muted)">跨副本零重算共享</text>
  <text x="557" y="154" text-anchor="middle" font-size="11" fill="var(--fig-muted)">支撑 PD 分离传输</text>

  <line x1="152" y1="74" x2="170" y2="74" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#kvo-arr)"/>
  <line x1="310" y1="74" x2="328" y2="74" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#kvo-arr)"/>
  <line x1="468" y1="74" x2="486" y2="74" stroke="var(--fig-a)" stroke-width="1.6" marker-end="url(#kvo-arr)"/>

  <line x1="172" y1="108" x2="154" y2="108" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#kvo-arr2)"/>
  <line x1="330" y1="108" x2="312" y2="108" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#kvo-arr2)"/>
  <line x1="488" y1="108" x2="470" y2="108" stroke="var(--fig-good)" stroke-width="1.6" marker-end="url(#kvo-arr2)"/>

  <rect x="16" y="180" width="608" height="52" rx="8" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.3"/>
  <text x="320" y="201" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">关键工程机制：异步 DMA 拷贝引擎（DMA Copy Engines）</text>
  <text x="320" y="221" text-anchor="middle" font-size="11" fill="var(--fig-muted)">下沉（Demote）与预取（Promote）走独立 PCIe/RDMA DMA 通道，与 GPU Tensor Core 计算并行重叠，避免停顿</text>
</svg>`,
        caption: "大多数单机集群落地时，优先配好 L1 HBM → L2 CPU RAM（主机内存便宜大碗且 PCIe 带宽够用），确认命中有余量再考虑落盘 L3 或跨机 L4。"
      },
      readTip: "重点看原文的 IDE 编码助手例子：当几十位开发者反复对同一份仓库代码发问时，L2/L4 共享卸载层的缓存复用价值甚至远超单人多轮对话。",
      pitfall: "如果你的业务都是「一问一答、每次 Prompt 截然不同、上下文只有 1K token」的无状态短调用，KV Offloading 几乎零命中，开启它只会白白消耗写穿（write-through）PCIe 带宽！"
    },
    {
      anchor: "Benefits of KV cache offloading",
      title: "三大核心收益：并发破顶、成本下移与高达 14× 的 TTFT 跃升",
      badge: "收益账本 · 量化对照",
      md: "把原文三条收益翻译成硬件账单，你会看到非常硬核的杠杆效应：\n\n1. **打破 HBM 并发天花板**：冷会话腾出来的几十 GB HBM 立刻变成新活跃请求的 KV 物理块池，同张卡能承接更高的实时并发而不 OOM。\n2. **用白菜价 DRAM 替代天价 HBM**：单台 8 卡 GPU 服务器往往标配 1–2 TB 主机内存，每 GB 价格比 GPU HBM 低一个数量级；过去很多团队为了装下更多会话 KV 被迫多买几张 H100，现在靠主机内存层就能顶住。\n3. **重度长上下文下 TTFT 提速高达 14×**：原文引用 NVIDIA GH200 实测数据——在超长多轮交互中，通过高速 NVLink-C2C 从主机内存直接拉回 KV 相比从头重算 Prefill，**TTFT 最高快了 14 倍**（你在上方互动探针里调到 32K+ 上下文 + 高速通道，就能亲手复现这个量级！）。",
      readTip: "注意 NVIDIA 的 14× 数据是在 **GH200 Superchip**（CPU-GPU 间拥有超高带宽 NVLink-C2C 互联）上跑出的极限参考值；普通 PCIe Gen4 机器上的加速比虽略低，但在 32K–128K 长上下文上依然非常可观。",
      pitfall: "不要把「主机内存带宽」和「PCIe 通道带宽」混为一谈：CPU DDR5 内存自己可能能跑 300 GB/s，但数据送进 GPU 必须过 PCIe x16 总线（Gen4 有效仅 ~25 GB/s，Gen5 ~50 GB/s），盈亏计算必须按**最窄瓶颈（PCIe 有效带宽）**来算！"
    },
    {
      anchor: "Trade-offs in KV cache offloading",
      title: "双重生死线：搬运盈亏拐点 + 「选择性卸载」的隐形精度塌方",
      badge: "OSTEP 破案 · 权衡与陷阱",
      md: "这节是整篇最具含金量的警钟——它一口气揭穿了**速度**和**质量**两条极易踩雷的红线：\n\n1. **速度红线：搬运耗时必须严格小于重算耗时**\n   $$\\frac{\\text{KV Size}}{\\text{Effective Transfer Bandwidth}} < T_{\\text{Prefill Recompute}}$$\n   因为 KV 体积随上下文长度线性增长 $O(S)$，而 Prefill 里的注意力计算含二次项 $O(S^2)$，所以**上下文越长、模型参数越大、GQA 压缩比越高，搬运越划算**；反过来，短序列 + 慢磁盘很容易出现「搬回来花了 400 ms，原地重算只要 80 ms」的倒挂！\n\n2. **质量红线（极重要！）：区分「全量无损卸载」与「选择性卸载（Selective KV Offloading）」**\n   - **全量卸载（Tiered Prefix Cache）**：把命中的整段历史 KV 完整搬回 GPU，**数学 100% 无损**。\n   - **选择性卸载（Selective Offloading）**：在超长上下文解码时，为了省搬运时间，系统只挑「估计注意力分数最高的一部分 token 的 KV」搬回 GPU，其余留在 CPU。\n   - 原文引用前沿论文（`arxiv:2604.08426`）发出严厉警告：**长上下文长度（long context length）≠ 上下文信息密度（context intensity）！** 很多选择性卸载算法在「大海捞针（单事实检索）」榜单上跑得极好，但一遇到**多文档问答、法律合同审查、整仓代码推理**这类需要综合几十处分散细节的任务，漏掉几个没搬回来的关键 token 就会直接答错！",
      readTip: "精读最后一段：上线任何**选择性（有损）KV 卸载**之前，必须拿真实业务任务和 Full-Attention 基线逐题对比质量，同时盯紧 6 个监控项：回答质量、TTFT、TPOT、吞吐、HBM 占用、Host-to-Device 传输速率。",
      pitfall: "千万别拿「大海捞针（NIAH）100% 满分」当作选择性 KV 卸载或 KV 驱逐算法无损的通行证！大海捞针只需要保留少数高激活 token，而真实法律/代码推理往往要求高召回率。"
    },
    {
      anchor: "How to offload the KV cache",
      title: "生产落地地图：三大引擎内置分级卸载 vs 三大专用分布式 KV 层",
      badge: "Diátaxis How-to · 选型查表",
      md: "原文明确指出：**你几乎不需要自己手写 KV 卸载引擎**——今天已经形成了清晰的「单机内置」与「跨机专用」两层生态：\n\n**第一层：推理框架内置卸载（零额外运维基础设施，单机开箱即用）**\n机制高度一致——都在扩展原有的 Prefix Cache，通过 **DMA 异步引擎**在 GPU ↔ CPU RAM ↔ 本地磁盘之间自动降级/升级：\n\n| 引擎 | 核心模块名 | 关键启动配置（详见左侧 Tabs） | 特点 |\n|---|---|---|---|\n| **MAX** | `KVConnectorConfig` (`rust_tiered`) | `--kv-connector-config '{\"type\":\"rust_tiered\",\"host_offload_max_gb\":128,\"disk_offload_max_gb\":512}'` | Rust 实现的多级连接器，清晰控制内存与磁盘预算 |\n| **vLLM** | `OffloadingConnector` | `--kv-offloading-backend native --kv-offloading-size 100`（多级用 `--kv-transfer-config`） | 顶层双参数快速开启，支持二级文件系统盘扩展 |\n| **SGLang** | **HiCache** | `--enable-hierarchical-cache --hicache-size 100 --hicache-write-policy write_through` | 在 RadixAttention 之上构建三级分层缓存，支持写策略调优 |\n\n**第二层：专用分布式 KV 缓存引擎（跨节点共享 + PD 分离必备）**\n- **LMCache**：厂商中立的分级持久化 KV 管理层，可同时接 CPU RAM、本地盘、Redis、Valkey、Mooncake、InfiniStore。\n- **Mooncake Store**：专为大模型推理打造的分布式 KV 存储引擎，深度支持 **Prefill-Decode 分离**与跨 GPU/跨节点高速传输，已广泛接入 vLLM/SGLang/LMCache。\n- **NVIDIA Dynamo KVBM（KV Block Manager）**：面向异构分布式集群的统一 KV 块分配与远程共享层。\n\n**收尾运维铁律**：按存储层**分别监控命中率（per-tier hit rate）**！如果 L2 主机内存命中率高且 TTFT 明显下降，说明配置成功；如果 L3 磁盘层命中率只有 2%，它大概率只在白白消耗落盘写带宽，应该果断关掉磁盘层。",
      readTip: "左侧框架命令下方有明确提示：KV Offloading 处于高速迭代期，CLI 参数名随版本演进较快，部署时以你当前运行版本的官方文档为准。",
      pitfall: "配 SGLang HiCache 或 vLLM 卸载时容易忘记把**主机内存上限**锁紧（例如不设上限导致 OOM Killer 杀掉整个推理进程）；务必根据物理机可用 RAM 留足 OS 与其他进程余量后再分配卸载缓冲池。"
    }
  ],
  checks: [
    {
      q: "为什么同一块 PCIe Gen4 通道下，32K 上下文做 KV Offloading 能大赚，而 2K 短上下文（尤其是 MHA 模型）反而可能比直接重算更慢？",
      a: "因为搬运耗时随上下文长度线性增长 $O(S)$，且与单 token KV 大小成正比（MHA 是 GQA 的 4–8 倍）；而 GPU 重算 Prefill 的注意力部分随长度呈二次项增长 $O(S^2)$。短上下文下重算极快，搬运带宽瓶颈反而成为负担；长上下文 + GQA 下重算代价暴涨，搬运优势瞬间拉开。"
    },
    {
      q: "为什么「选择性 KV 卸载（Selective KV Offloading）」在长上下文大海捞针测试中表现优异，却可能在法律合同审查或代码库推理中翻车？",
      a: "因为「上下文长度」不等于「上下文信息密度（context intensity）」。大海捞针只需找回个别高显著性 token；而多文档问答、法务与代码推理依赖大量分散细节，选择性卸载一旦把某个关键细节 token 留在 CPU 未拉回 GPU，就会引发隐蔽的漏信息或幻觉。"
    },
    {
      q: "生产环境里同时配了 CPU RAM（L2）和本地 NVMe（L3）两级卸载，应该看哪组核心指标来决定 L3 该留还是该关？",
      a: "必须**分层统计每一级的缓存命中率（per-tier hit rate）**并联动观察 TTFT 和带宽开销。若 L3 磁盘层命中率极低，落盘与换入产生的 I/O 与延迟税远大于节省的算力，就应该关闭 L3 只保留高效的 L2 主机内存层。"
    }
  ]
});
