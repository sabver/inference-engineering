window.IEGuide.register("books/web-books/llm-inference-handbook/docs/llm-inference-basics/training-inference-differences.md", {
  title: "训练 vs 推理：同一颗 7B/70B 模型，为什么显存、算力与账单完全不同？",
  enTitle: "Training vs. inference",
  book: "LLM Inference Handbook",
  group: "hb-basics",
  groupLabel: "LLM Inference Handbook · 基础原理",
  readMin: 11,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  secondaryModelLabel: "Whole Game · 全生命周期 TCO 账本",
  modelWhy: "原文用宏观视角对比了训练与推理，但只有拿同一颗 7B/32B/70B 模型把「显存字节账、每 Token 算力账、上线 12 个月云账单」亲手算出来，你才会真正震撼：同一套权重在两个阶段跑的是完全不同的物理游戏。",
  tldr: String.raw`训练是**高静态显存（$\approx 16P$ 字节：权重+梯度+Adam 优化器）、$6P$ 算力/Token、追求吞吐的一次性沉没投入**；推理砍掉了梯度与优化器，但背上了**动态膨胀的 KV Cache、严苛的毫秒级延迟 SLO，以及随用户流量永不停歇的长期持续账单**。`,
  crux: String.raw`为什么一颗 7B 模型在推理时单张 24 GB 消费卡（甚至量化后 8 GB）就能跑得飞起，拿来做全参数混合精度训练却动辄吃掉 **130+ GB 显存**（单张 80 GB H100 都塞不下）？拨动下面的显存探针，一眼看清多出来的 100 多 GB 究竟去哪了。`,
  related: [
    { href: "ch/02-roofline.html", label: "主教程第 2 章：Roofline 计算与访存瓶颈" },
    { href: "ch/03-memory.html", label: "主教程第 3 章：GPU 显存账本与 KV Cache" },
    { href: "ch/08-quantization.html", label: "主教程第 8 章：推理量化瘦身" },
    { href: "ch/B-formulas.html", label: "附录 B：核心显存与算力速算公式" }
  ],
  glossary: [
    { en: "Optimizer States", zh: "优化器状态", hint: "训练专属的显存巨兽：FP32 AdamW 需保存主权重、一阶矩与二阶矩，共占 12P 字节" },
    { en: "Gradients", zh: "梯度", hint: "反向传播算出的参数更新量，仅训练与微调需要，推理全程冻结不计算" },
    { en: "Activations", zh: "中间激活值", hint: "训练前向时必须缓存以供反向求导的中间张量；推理层算完即可释放（仅留 KV Cache）" },
    { en: "One-time vs Ongoing Cost", zh: "一次性投入 vs 持续支出", hint: "训练近似一次性 CAPEX，推理随请求量与 Prompt 长度按秒计费，长期总成本常反超训练" },
    { en: "Fine-tuning", zh: "微调", hint: "用领域数据继续更新部分或全部权重——本质属于训练而非推理" },
    { en: "Model Lifecycle", zh: "模型全生命周期", hint: "预训练 → 对齐/微调 → 评测 → 部署 → 线上推理服务（Serving）的完整闭环" }
  ],
  heroViz: {
    type: "sliders",
    title: "训练 vs 推理：同一颗模型的显存账本与算力形态实时探针",
    sub: "选一个模型规模，再拖大并发 Batch 与序列长度，亲眼看「训练的 16P 静态重装」与「推理的动态 KV Cache 爆炸」如何各自接管显存！",
    controls: [
      {
        id: "params",
        label: "模型参数量 P",
        value: 7,
        options: [
          { value: 7, label: "7B / 8B 级（如 Llama 3 8B）" },
          { value: 32, label: "32B 级（如 Qwen 2.5 32B）" },
          { value: 70, label: "70B 级（如 Llama 3 70B）" }
        ]
      },
      {
        id: "batch",
        label: "并发序列数 Batch B",
        min: 1,
        max: 128,
        step: 1,
        value: 16,
        unit: "条"
      },
      {
        id: "seqLen",
        label: "序列长度 S",
        min: 1024,
        max: 16384,
        step: 1024,
        value: 4096,
        unit: "tok"
      },
      {
        id: "infPrec",
        label: "推理权重精度",
        value: 2,
        options: [
          { value: 2, label: "BF16（权重 2B + KV FP16）" },
          { value: 1, label: "FP8（权重 1B + KV FP8）" },
          { value: 0.5, label: "INT4 W4A16（权重 0.5B + KV FP16）" }
        ]
      }
    ],
    compute: function (v) {
      var P = Number(v.params) || 7;
      var B = Number(v.batch) || 16;
      var S = Number(v.seqLen) || 4096;
      var prec = Number(v.infPrec) || 2;

      var kvKiBPerTokFp16 = P === 7 ? 128 : (P === 32 ? 256 : 320);
      var actMiBPerTok = P === 7 ? 0.35 : (P === 32 ? 0.65 : 1.2);

      var trW = 2 * P;
      var trG = 2 * P;
      var trOpt = 12 * P;
      var trAct = +(actMiBPerTok * B * S / 1024).toFixed(1);
      var trTotal = +(trW + trG + trOpt + trAct).toFixed(1);

      var infW = +(prec * P).toFixed(1);
      var kvScale = prec === 1 ? 0.5 : 1.0;
      var infKv = +((kvKiBPerTokFp16 * kvScale * B * S) / (1024 * 1024)).toFixed(1);
      var infTotal = +(infW + infKv).toFixed(1);

      var ratio = +(trTotal / Math.max(0.1, infTotal)).toFixed(1);
      var infGpus = Math.max(1, Math.ceil((infTotal * 1.15) / 80));
      var trGpus = Math.max(1, Math.ceil((trTotal * 1.1) / 80));

      var maxGB = Math.max(trTotal, infTotal, 100);
      var barX = 116;
      var barW = 490;
      var scale = barW / maxGB;

      var w1 = Math.max(2, trW * scale);
      var w2 = Math.max(2, trG * scale);
      var w3 = Math.max(2, trOpt * scale);
      var w4 = Math.max(2, trAct * scale);

      var iw1 = Math.max(2, infW * scale);
      var iw2 = Math.max(2, infKv * scale);

      var h100X = barX + 80 * scale;
      var h100Line = "";
      if (h100X <= barX + barW - 8) {
        h100Line =
          '<line x1="' + h100X.toFixed(1) + '" y1="30" x2="' + h100X.toFixed(1) + '" y2="152" stroke="var(--fig-b)" stroke-width="1.4" stroke-dasharray="4 3"/>' +
          '<text x="' + Math.min(barX + barW - 56, h100X + 4).toFixed(1) + '" y="26" font-size="11" font-weight="600" fill="var(--fig-b)">单卡 H100 (80GB)</text>';
      }

      var svg =
        '<svg viewBox="0 0 640 198" role="img" aria-label="训练与推理显存组成横向堆叠对比图">' +
        '<text x="20" y="26" font-size="12" font-weight="600" fill="var(--fig-ink)">同一 ' + P + 'B 模型显存账本对比（单位：GB）</text>' +
        h100Line +
        '<text x="20" y="64" font-size="12" font-weight="600" fill="var(--fig-ink)">全参训练</text>' +
        '<text x="20" y="80" font-size="11" fill="var(--fig-muted)">' + trTotal + ' GB</text>' +
        '<rect x="' + barX + '" y="46" width="' + w1.toFixed(1) + '" height="36" fill="var(--fig-a)" fill-opacity="0.85"/>' +
        '<rect x="' + (barX + w1).toFixed(1) + '" y="46" width="' + w2.toFixed(1) + '" height="36" fill="var(--fig-c)" fill-opacity="0.85"/>' +
        '<rect x="' + (barX + w1 + w2).toFixed(1) + '" y="46" width="' + w3.toFixed(1) + '" height="36" fill="var(--fig-b)" fill-opacity="0.82"/>' +
        '<rect x="' + (barX + w1 + w2 + w3).toFixed(1) + '" y="46" width="' + w4.toFixed(1) + '" height="36" fill="var(--fig-warn)" fill-opacity="0.82"/>' +

        '<text x="20" y="124" font-size="12" font-weight="600" fill="var(--fig-ink)">线上推理</text>' +
        '<text x="20" y="140" font-size="11" fill="var(--fig-good)">' + infTotal + ' GB</text>' +
        '<rect x="' + barX + '" y="106" width="' + iw1.toFixed(1) + '" height="36" fill="var(--fig-a)" fill-opacity="0.85"/>' +
        '<rect x="' + (barX + iw1).toFixed(1) + '" y="106" width="' + iw2.toFixed(1) + '" height="36" fill="var(--fig-good)" fill-opacity="0.85"/>' +

        '<rect x="20" y="166" width="12" height="12" rx="2" fill="var(--fig-a)" fill-opacity="0.85"/>' +
        '<text x="37" y="176" font-size="11" fill="var(--fig-ink)">权重 (' + trW + ' vs ' + infW + ' GB)</text>' +
        '<rect x="172" y="166" width="12" height="12" rx="2" fill="var(--fig-c)" fill-opacity="0.85"/>' +
        '<text x="189" y="176" font-size="11" fill="var(--fig-ink)">梯度 (' + trG + ' GB)</text>' +
        '<rect x="292" y="166" width="12" height="12" rx="2" fill="var(--fig-b)" fill-opacity="0.82"/>' +
        '<text x="309" y="176" font-size="11" fill="var(--fig-ink)">Adam 状态 (' + trOpt + ' GB)</text>' +
        '<rect x="444" y="166" width="12" height="12" rx="2" fill="var(--fig-warn)" fill-opacity="0.82"/>' +
        '<text x="461" y="176" font-size="11" fill="var(--fig-ink)">激活 (' + trAct + ' GB)</text>' +
        '<rect x="546" y="166" width="12" height="12" rx="2" fill="var(--fig-good)" fill-opacity="0.85"/>' +
        '<text x="563" y="176" font-size="11" fill="var(--fig-ink)">KV (' + infKv + ' GB)</text>' +
        '</svg>';

      var kvPctOfInf = Math.round((infKv / Math.max(0.1, infTotal)) * 100);
      var verdict =
        "在 **" + P + "B、Batch=" + B + "、序列长度 " + S + "** 下：全参混合精度训练需要约 **" + trTotal + " GB**（静态 16P 状态就占 " + (trW + trG + trOpt) + " GB），是推理显存（**" + infTotal + " GB**）的 **" + ratio + " 倍**！";
      if (kvPctOfInf >= 50) {
        verdict += " 但注意推理侧 **KV Cache 已占推理总显存的 " + kvPctOfInf + "%**（反超权重本身！）——这正是高并发长上下文推理必须上 PagedAttention 与 KV 量化的根本原因。";
      } else {
        verdict += " 当前推理显存仍以模型权重为主（KV 仅占 " + kvPctOfInf + "%），把 Batch 或序列长度拉大即可看到 KV Cache 反超权重的拐点！";
      }

      return {
        svg: svg,
        metrics: [
          { label: "训练总显存（含重计算激活）", value: trTotal + " GB（≈" + trGpus + "×H100）", tone: "bad" },
          { label: "推理总显存（权重 + KV）", value: infTotal + " GB（≈" + infGpus + "×H100）", tone: infGpus === 1 ? "good" : "accent" },
          { label: "单 Token 理论算力比", value: "训练 6P vs 推理 2P（3×）", tone: "accent" },
          { label: "推理 KV 显存占比", value: kvPctOfInf + "%（" + infKv + " GB）", tone: kvPctOfInf >= 50 ? "warn" : "good" }
        ],
        bars: [
          { label: "训练静态 16P 占比", pct: Math.round(((trW + trG + trOpt) / trTotal) * 100), text: (trW + trG + trOpt) + " GB", tone: "bad" },
          { label: "推理权重占比", pct: Math.round((infW / infTotal) * 100), text: infW + " GB", tone: "accent" },
          { label: "推理 KV Cache 占比", pct: kvPctOfInf, text: infKv + " GB", tone: kvPctOfInf >= 50 ? "warn" : "good" }
        ],
        verdict: verdict
      };
    },
    caption: "按现代 GQA 模型与标准 BF16+FP32 AdamW 混合精度、Gradient Checkpointing 估算。试着把 Batch 拖到 64、序列长度拖到 8192，观察推理侧绿色 KV 条如何反超蓝色权重条！"
  },
  sections: [
    {
      anchor: "Training: Building the model’s understanding",
      title: "① 训练阶段账本：为什么训练像「重工业造船」？",
      badge: "3B1B 第 1 步 · 训练物理账",
      md: String.raw`原文指出训练的目的是「让模型学会规律并持续更新参数」，常见范式包括**自监督预训练（Self-supervised）**、**监督微调（SFT）**和**强化学习对齐（RLHF/GRPO）**。

拿一颗 **7B 模型**把训练的物理账算透，你会立刻明白为什么训练和推理完全是两套工具链：
1. **显存账（$16P + \text{Activations}$）**：标准混合精度（BF16 + FP32 AdamW）下，每个参数不仅要存 BF16 权重（$2\text{ B}$），还要存 BF16 梯度（$2\text{ B}$），更要命的是 AdamW 优化器要存 FP32 主权重（$4\text{ B}$）+ 一阶动量 $m$（$4\text{ B}$）+ 二阶方差 $v$（$4\text{ B}$）。
   $$\text{静态显存} = (2 + 2 + 12)P = \mathbf{16P\text{ bytes}}$$
   7B 模型光静态状态就吃掉 **$112\text{ GB}$**，还没算反向传播要留存的中间激活值！
2. **算力账（$\approx 6P\text{ FLOPs/token}$）**：前向传播约 $2P$，反向传播求输入梯度和权重梯度各 $2P$，合计每训练 1 个 Token 消耗约 **$6P$ FLOPs**。
3. **运行形态**：因为全部训练样本事先在硬盘里准备好，可以喂超大全局 Batch（百万级 Token）并行跑完前反向——**训练几乎永远是 Compute-bound（拼极限吞吐 MFU，不在乎单条样本延迟）**。`,
      readTip: "左侧原文用一句话定性训练的财务属性：「While this initial cost can be very high, it is more or less a one-time expense（高昂但近似一次性投入）」。",
      pitfall: "很多做算法出身的同学以为「训练能用 PyTorch DDP/DeepSpeed 跑起来，推理直接 `model.eval()` 上线就行」——结果忽略了推理没有大 Batch 缓冲、不能离线排队、且多出了动态 KV Cache，上线直接 OOM 或延迟爆表。"
    },
    {
      anchor: "Inference: Using the model in real time",
      title: "② 推理阶段账本：甩掉 14P 沉重包袱后，迎面撞上哪 3 座新大山？",
      badge: "3B1B 第 2 步 · 推理反差对照",
      md: String.raw`推理阶段冻结全部参数，不做反向传播——瞬间甩掉了梯度（$2P$）、Adam 优化器（$12P$）和全套反向激活图！每处理 1 个 Token 也只需要前向的 **$\approx 2P$ FLOPs**（是训练的 $1/3$）。

**那为什么推理工程反而更难做？** 因为甩掉旧包袱的同时，迎面撞上了训练里根本不存在的 **3 座新大山**：
1. **实时低延迟硬约束**：训练跑 3 周没关系，只要总吞吐高；推理每条请求必须在 **几百毫秒内吐出首字**，否则用户直接关掉页面。
2. **自回归串行 + 带宽墙**：训练时整段文本同时已知、并行计算；推理时 Decode 只能一个字一个字蹦，小 Batch 下 HBM 搬运权重锁死速度。
3. **动态 KV Cache 显存碎片**：不同用户随时进来、随时结束、长度从 50 到 100K 随机波动，显存池必须像操作系统虚拟内存一样动态分页管理（PagedAttention）。

原文末尾的 7 维对比表非常经典，核心差异浓缩为一句话：**训练是「离线批处理超算作业（PyTorch/Megatron/JAX）」，推理是「7×24 高并发低延迟在线数据库与编译器（vLLM/SGLang/TensorRT-LLM/MAX）」。**`,
      readTip: "精读左侧原文的 7 行横向对比表（Purpose / Data / Compute / Cost model / Hardware / Time / Tools），重点注意最后一行工具链已经完全分道扬镳。",
      pitfall: "不要把「推理单步算力只是训练的 $1/3$」误解成「推理一定比训练便宜」——训练看总 Token 数，线上高日活产品的推理总 Token 量常常是预训练语料库的几十倍甚至上百倍！"
    },
    {
      anchor: "Where do training and inference fit in the LLM lifecycle?",
      title: "③ 全生命周期坐标：训练造引擎，推理跑里程，Serving 建高速路",
      badge: "Whole Game · 生命周期闭环",
      md: String.raw`结合原文两个 FAQ（*What is model serving?* 与 *Where do training and inference fit in the LLM lifecycle?*），把一颗大模型从诞生到退役的 6 站路排成一条线：

1. **Pre-training（预训练）**：吃万亿级无标注语料，学语言结构与世界知识；
2. **Post-training / Alignment（对齐与微调）**：SFT + RLHF/DPO/GRPO，把「续写机器」驯化成听指令、懂安全的助手；
3. **Evaluation & Optimization（评测与上线前准备）**：基准测试、量化（FP8/INT4）、蒸馏；
4. **Deployment（部署上线）**：打包权重、装进 vLLM/SGLang 等引擎、挂上 GPU；
5. **Online Inference & Serving（7×24 生产推理服务）**：面对真实用户流量，持续平衡延迟、成本、稳定性与安全；
6. **Data Flywheel（数据飞轮回流）**：线上推理收集到的真实 Bad Case 与用户偏好，反哺下一轮微调或对齐。`,
      readTip: "左侧原文开头的 `<LLMLifecycleMap />` 在本地不渲染，直接对照本节 6 站路即可清晰看到「训练只占早期一次，推理持续整个产品寿命」。",
      pitfall: "很多企业把 90% 的 AI 预算花在模型选型与微调上，却只留 10% 给推理部署与持续观测——模型上线后才发现，真正吃掉年度预算大头的是第 5 站。"
    },
    {
      anchor: "Why does LLM inference often cost more than training?",
      title: "④ 经济学拐点：为什么推理总账单常常反超训练 5×–10×？",
      badge: "3B1B 第 3 步 · 算一笔真实云账单",
      md: String.raw`原文回答了一个极其关键的商业问题：**为什么推理往往比训练贵？**

我们用一组贴近真实生产的小数字手算一遍，立刻见分晓：
- **一次性微调/定制训练成本**：租 8×H100（约 \$25/小时）跑 40 小时完成高质量领域微调与评测 → 一次性投入约 **\$1,000**（即便做中等规模继续预训练，也常是几万到几十万美元的一次性支出）。
- **持续在线推理成本**：假设上线后日活 5 万用户，每人每天 20 轮对话（每轮平均 2,000 输入 + 300 输出 Token），全月累计约 **$600\text{ 亿}$ 输入 Token + $90\text{ 亿}$ 输出 Token**；按峰值冗余需常驻 16 张 H100（约 \$3.2/卡·时 × 16 × 720 小时）→ **每月固定消耗 ≈ \$36,800，一年就是 \$44 万+！**

上线不到 **1 个月**，持续推理账单就已经反超训练成本；运行 1–2 年后，**推理成本轻松占据整个 AI 项目总拥有成本（TCO）的 80%–95%**！这也是为什么在推理侧哪怕多抠出 2× 吞吐优化，直接省下的就是真金白银的净利润。`,
      viz: {
        type: "svg",
        title: "LLM 全生命周期累积成本交叉图：一次性训练 vs 持续在线推理",
        sub: "训练是起点高但几乎水平的阶梯线；推理从 0 起步，但随上线月份与流量复利攀升，迅速交叉并拉开数倍差距。",
        svg: `<svg viewBox="0 0 640 248" role="img" aria-label="一次性训练成本与持续在线推理累积成本随时间交叉曲线图">
  <defs>
    <marker id="hb-tr-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>

  <line x1="64" y1="202" x2="604" y2="202" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#hb-tr-arr)"/>
  <line x1="64" y1="202" x2="64" y2="22" stroke="var(--fig-muted)" stroke-width="1.3" marker-end="url(#hb-tr-arr)"/>
  <text x="596" y="222" text-anchor="end" font-size="11" fill="var(--fig-muted)">上线运行时间（月）→</text>
  <text x="20" y="34" font-size="11" fill="var(--fig-muted)">累积</text>
  <text x="20" y="48" font-size="11" fill="var(--fig-muted)">总成本</text>

  <line x1="64" y1="150" x2="588" y2="150" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="3 3"/>
  <line x1="64" y1="98" x2="588" y2="98" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="3 3"/>
  <line x1="64" y1="46" x2="588" y2="46" stroke="var(--fig-line)" stroke-width="1" stroke-dasharray="3 3"/>

  <text x="150" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">第 3 月</text>
  <text x="275" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">第 6 月</text>
  <text x="415" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">第 12 月</text>
  <text x="555" y="218" text-anchor="middle" font-size="11" fill="var(--fig-muted)">第 18 月</text>

  <path d="M 64 148 L 310 148 L 316 132 L 574 132" fill="none" stroke="var(--fig-a)" stroke-width="2.4"/>
  <text x="328" y="124" font-size="11" font-weight="600" fill="var(--fig-a)">训练/微调累积成本（近似一次性 + 偶尔重训台阶）</text>

  <path d="M 64 202 Q 210 176 340 120 T 574 34" fill="none" stroke="var(--fig-b)" stroke-width="2.6"/>
  <text x="436" y="46" font-size="11" font-weight="600" fill="var(--fig-b)">未优化推理累积账单</text>

  <path d="M 64 202 Q 250 188 415 150 T 574 102" fill="none" stroke="var(--fig-good)" stroke-width="2.2" stroke-dasharray="6 3"/>
  <text x="430" y="100" font-size="11" font-weight="600" fill="var(--fig-good)">优化后推理（量化+批处理+缓存）</text>

  <circle cx="268" cy="148" r="5" fill="var(--fig-warn)"/>
  <line x1="268" y1="154" x2="268" y2="202" stroke="var(--fig-warn)" stroke-width="1.2" stroke-dasharray="3 3"/>
  <rect x="132" y="162" width="126" height="30" rx="5" fill="var(--gate-soft)" stroke="var(--fig-warn)"/>
  <text x="195" y="181" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">成本反超拐点!</text>

  <line x1="560" y1="42" x2="560" y2="96" stroke="var(--fig-good)" stroke-width="1.6"/>
  <text x="552" y="74" text-anchor="end" font-size="11" font-weight="600" fill="var(--fig-good)">推理优化省下的纯利润</text>
</svg>`,
        caption: "只要产品有真实增长，红色曲线（持续推理）注定穿过蓝色曲线（训练投入）；推理优化把红线压成绿线，省下的是随业务增长持续放大的复利。"
      },
      readTip: "左侧原文特别提醒了「applications with heavy usage or long prompts」——因为多轮 Agent 与 RAG 场景下 Prompt 动辄几万 Token，会让推理曲线的斜率变得极其陡峭。",
      pitfall: "做商业测算时切忌只按「平均 QPS」算推理成本：在线服务必须按「高峰 QPS + 冗余副本」留卡，如果晚高峰是平峰的 5 倍又做不到秒级扩缩容，实际账单会比按均值算的高出数倍。"
    },
    {
      anchor: "Should I train my own LLM?",
      title: "⑤ 工程选型红线：自研预训练、微调（本质仍是训练）与直接推理的边界",
      badge: "Diátaxis · 决策收束",
      md: String.raw`最后两个 FAQ（*Should I train my own LLM?* 与 *Is fine-tuning considered training or inference?*）给出了一条非常清醒的工业界铁律：

1. **绝大多数团队都不应该从零预训练（Train from scratch）**：从零训一个有竞争力的基础模型需要海量清洗语料、数百到数千卡集群与顶尖科研团队。99% 的业务应该沿着这条**投入产出比递增阶梯**走：
   $$\text{Prompt 工程 / RAG} \;\longrightarrow\; \text{开源模型 + 推理优化} \;\longrightarrow\; \text{LoRA / 全参微调} \;\longrightarrow\; \text{（极少数）从零预训练}$$
2. **微调（Fine-tuning）本质上属于训练，不是推理！**
   只要你在用新数据算 Loss、反向传播并**修改权重**（哪怕只改 1% 的 LoRA 适配器参数），它就属于训练阶段。推理绝不修改模型权重——不过有个高频工程联动点：**LoRA 微调出的多个轻量适配器，可以在推理阶段通过 Multi-LoRA Serving 共享同一份冻结底座权重在线动态切换**，大幅节省多租户显存！`,
      readTip: "把左侧最后两个 FAQ 合起来看：核心判断标准就一个——「权重有没有被更新？」更新了就是训练（含微调），冻结了就是推理。",
      pitfall: "很多团队在还没把 Prompt、RAG、工具调用与开源强模型调到极限之前，就盲目投入数月做全参微调，结果不仅维护成本飙升，基础通用推理能力反而被微调「训坏（灾难性遗忘）」。"
    }
  ],
  checks: [
    {
      q: "一颗 7B 模型在标准混合精度（BF16 + FP32 AdamW）下做全参训练，不算激活值光静态显存就要占多少 GB？如果拿它做 FP8 推理（单并发短序列），显存缩小了多少倍？",
      a: String.raw`训练静态显存 $= (2\text{ 权重} + 2\text{ 梯度} + 12\text{ AdamW}) \times 7\text{B} = 16 \times 7 = \mathbf{112\text{ GB}}$。FP8 推理权重只需 $1 \times 7 = \mathbf{7\text{ GB}}$（加极少量 KV Cache），静态显存足足缩小了 **16 倍**！`
    },
    {
      q: "为什么在显存探针里，当你把 7B 模型的推理 Batch 调到 64、序列长度调到 8192 时，推理总显存突然反超 70 GB 甚至逼近训练静态显存？",
      a: String.raw`因为虽然推理甩掉了梯度与优化器，但每条 8K 序列在 FP16 下约占 1 GB 的 KV Cache，64 条并发仅 KV Cache 就吃掉 **64 GB**，远超 7B 权重本身（14 GB 或 7 GB）。这说明推理的显存瓶颈从「静态参数大小」转移到了「动态并发 × 上下文长度」。`
    },
    {
      q: "为什么技术负责人经常说「微调一次花不了多少钱，真正烧穿预算的是上线后的推理」？",
      a: String.raw`微调属于训练，是一次性或低频（按周/月）发生的有限计算；而推理会在产品上线后被**每一次用户请求、每一轮多轮对话和每一次 Agent 工具调用**反复触发，属于随流量与上下文长度持续放大的长期 OPEX，几个月内累积成本就会轻松反超训练/微调投入。`
    }
  ]
});
