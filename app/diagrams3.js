/* diagrams3.js — Chapter 4 软件 + Chapter 5 技术 */
(function (IE) {
  const G = IE.G, D = IE.addDiagram;

  /* ======================================================================
     Chapter 4 — Software
     ====================================================================== */
  D({
    id: 'software-stack', chapter: 'ch4',
    titleCn: '软件栈：抽象层级从下往上', title: 'The software stack',
    sub: '硬件迭代很慢，软件迭代很快。今天大部分推理工程发生在上面两层：配置和部署推理引擎、编排多卡推理。',
    svg() {
      const W = 760;
      let s = '';
      const layers = [
        ['NVIDIA Dynamo', '分布式编排：KV 复用 · 分离部署 · 多节点并行', '§4.4', 'bx-a2'],
        ['推理引擎 Inference engines', 'vLLM · SGLang · TensorRT-LLM —— 可配置的、PyTorch 支撑的现成方案', '§4.3', 'bx-a'],
        ['深度学习框架与库', 'PyTorch（torch.compile）· Transformers / Diffusers · ONNX Runtime / TensorRT', '§4.2', 'bx-a3'],
        ['内核库', 'cuBLAS（GEMM）· cuDNN · CUTLASS · CuTe · FlashInfer · DeepGEMM', '§4.1.1', 'bx'],
        ['CUDA', 'kernel · graph · driver · runtime —— 直接和 GPU 对话', '§4.1', 'bx'],
        ['GPU 硬件', 'SM · Tensor Core · HBM', '第 3 章', 'bx-dash']
      ];
      const x = 90, w = 580, hh = 48, gap = 8;
      layers.forEach((L, i) => {
        const y = 10 + i * (hh + gap);
        s += G.box(x, y, w, hh, L[0], [L[1]], { c: L[3] });
        s += G.t(x - 12, y + hh / 2 + 4, L[2], { a: 'end', c: 't-mono t-xs t-acc' });
      });
      s += G.t(696, 10 + 0.5 * hh, '抽象高', { a: 'start', c: 't-faint t-xs' });
      s += G.t(696, 10 + 5 * (hh + gap) + hh / 2, '抽象低', { a: 'start', c: 't-faint t-xs' });
      const yb = 10 + layers.length * (hh + gap);
      s += G.t(380, yb + 10, '无论你在哪一层工作，都要对相邻层级有清晰的心智模型。', { c: 't-acc t-sm t-b' });
      return G.svg(W, yb + 22, s);
    },
    notes: [
      '<b>关键玩家</b>：NVIDIA（CUDA 到 Dynamo，部分闭源）· Hugging Face（模型仓库 + transformers / diffusers）· Linux 基金会（PyTorch、vLLM）· LMSYS Org（SGLang）。',
      '<b>为什么新模型发布当天常要装 nightly 版</b>：硬件一两年一代，软件却天天在变——day-zero 支持往往来自预发布版本。',
      'transformers / diffusers <b>不是为大规模生产推理设计的</b>，它们提供参考实现、模型卡示例代码和下载权重的工具，适合学习与本地跑。'
    ]
  });

  D({
    id: 'kernel-fusion', chapter: 'ch4',
    titleCn: 'Kernel fusion：省掉一次来回内存的往返', title: 'Kernel fusion',
    sub: '两个内核背靠背跑，中间那次写回 + 读出纯属浪费。decode 是带宽受限的阶段，付不起这个账。',
    svg() {
      const W = 760;
      let s = '';
      // 未融合
      s += G.group(14, 8, 352, 250, '未融合：两个内核', { tc: 't-bad' });
      const un = ['① 从显存读入 [1,2,3]', '② 执行 multiply_by_2', '③ 把 [2,4,6] 写回显存', '④ 再从显存读入 [2,4,6]', '⑤ 执行 multiply_by_3', '⑥ 把 [6,12,18] 写回显存'];
      un.forEach((t, i) => {
        const y = 38 + i * 35;
        const waste = i === 2 || i === 3;
        s += G.box(34, y, 312, 28, t, [], { c: waste ? 'bx-bad' : 'bx', r: 5 });
      });
      s += G.t(190, 252, '③④ 是多余的内存往返', { c: 't-bad t-xs' });
      // 融合
      s += G.group(394, 8, 352, 250, '融合后：一个内核', { tc: 't-ok' });
      const fu = ['① 从显存读入 [1,2,3]', '② 执行 multiply_by_6', '③ 把 [6,12,18] 写回显存'];
      fu.forEach((t, i) => {
        const y = 60 + i * 50;
        s += G.box(414, y, 312, 36, t, [], { c: 'bx-ok', r: 5 });
      });
      s += G.t(570, 236, '内存访问次数从 4 次降到 2 次', { c: 't-ok t-sm t-b' });
      s += G.box(60, 272, 640, 48, '推理中常见的融合模式', ['矩阵乘 + 加偏置 + 激活函数 合成一个内核；FlashAttention 则是整个注意力的手写融合实现'], { c: 'bx-a', lh: 14 });
      return G.svg(W, 332, s);
    },
    notes: [
      '<b>融合可以自动也可以手写</b>：编译器能识别简单的融合机会；FlashAttention 这类复杂算法必须手写，再以插件方式接入推理。',
      '<b>torch.compile 的局限</b>：它做自动内核选择和融合，但<b>融合不了 DeepGEMM、FlashAttention 这类插件内核</b>——而 LLM 推理里大多数内核恰好是定制的。它更适合优化冷门架构和一长串轻量内核。',
      '现实中的融合远比例子复杂：函数更复杂、数据重叠也没这么干净。'
    ]
  });

  D({
    id: 'engine-compare', chapter: 'ch4',
    titleCn: '三大推理引擎怎么选', title: 'vLLM vs SGLang vs TensorRT-LLM',
    sub: '三个都要熟，按部署逐个选。Baseten 三个都用，其中 TensorRT-LLM 用得最多。',
    svg() {
      const W = 760;
      let s = '';
      const cols = ['', 'vLLM', 'SGLang', 'TensorRT-LLM'];
      const rows = [
        ['性能', '好', '好', '最好'],
        ['易用性', '简单', '简单', '难'],
        ['模型支持', '最多', '多', '部分'],
        ['硬件', 'GPU, TPU', 'NVIDIA, AMD', '仅 NVIDIA'],
        ['许可证', 'Apache 2.0', 'Apache 2.0', 'Apache 2.0'],
        ['启动命令', 'vllm serve', 'sglang.launch_server', 'trtllm-serve + config.yaml']
      ];
      const cw = [120, 180, 190, 230], x0 = 16;
      let x = x0;
      cols.forEach((c, i) => {
        s += G.r(x, 10, cw[i] - 6, 34, { c: i === 0 ? 'bx-dash' : i === 3 ? 'bx-a' : 'bx-a3', r: 6 });
        if (c) s += G.t(x + cw[i] / 2 - 3, 32, c, { c: 't-b t-sm' });
        x += cw[i];
      });
      rows.forEach((r, ri) => {
        let xx = x0;
        const y = 50 + ri * 36;
        r.forEach((cell, ci) => {
          s += G.r(xx, y, cw[ci] - 6, 30, { c: 'bx', r: 5 });
          s += G.t(xx + cw[ci] / 2 - 3, y + 19, cell, { c: ci === 0 ? 't-faint t-xs t-b' : (cell === '最好' ? 't-acc t-sm t-b' : 't-dim t-sm') });
          xx += cw[ci];
        });
      });
      const yb = 50 + rows.length * 36 + 10;
      s += G.box(16, yb, 236, 86, '用 vLLM 当', ['想快速起一个几乎任何开源模型的服务', '要跑多模态 Omni 模型', '用的是小卡或老架构'], { c: 'bx-a3', lh: 14 });
      s += G.box(262, yb, 236, 86, '用 SGLang 当', ['跑 DeepSeek / Kimi 这类大 MoE', '想要图像视频生成的引擎体验', '想深度定制并参与社区'], { c: 'bx-a3', lh: 14 });
      s += G.box(508, yb, 236, 86, '用 TensorRT-LLM 当', ['Hopper 及以后 + 支持良好的架构', '愿意多花工程量换极致性能', '打算配合 Dynamo 使用'], { c: 'bx-a', lh: 14 });
      return G.svg(W, yb + 98, s);
    },
    notes: [
      '<b>三个引擎都自带连续批处理</b>，也都支持主要优化技术：训练后量化、投机解码、前缀缓存、并行、分离部署。',
      '<b>TensorRT-LLM 为什么最快</b>：它能用到 NVIDIA 工程师写的内核（含闭源内核），对最新架构和 NVFP4 这类自家格式支持最好。',
      '<b>版本命名的坑</b>：TensorRT-LLM V0（0.X.Y）是 TensorRT 的插件；V1（1.X.Y，2025 年夏）是基于 PyTorch 的独立包，和 TensorRT 没有依赖关系。<b>一定要确认自己用的是哪个版本</b>。',
      '<b>vLLM 的卖点是覆盖面</b>：NVIDIA / AMD / Intel GPU 加 Google TPU，几乎每个开源 LLM 都是 day-zero 支持。但作者的经验是，它达不到 TensorRT-LLM 那种窄而深的极致性能——这正是「约束越多性能越好」的又一例证。'
    ]
  });

  D({
    id: 'bench-vs-profile', chapter: 'ch4',
    titleCn: '压测 vs 剖析：先量「多少」，再查「为什么」', title: 'Benchmarking vs profiling',
    sub: '压测给你一个数字（P90 TTFT 是 350 ms），剖析告诉你这 350 毫秒花在哪儿。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 352, 268, 'Benchmarking 压测', { tc: 't-acc' });
      s += G.box(34, 38, 312, 44, '回答「性能如何」', ['单一数字：P90 TTFT = 350 ms'], { c: 'bx-a' });
      s += G.box(34, 90, 312, 86, '要像真实流量', ['最好做法：shadow 真实生产流量', '否则要在四个维度上还原：', '序列长度 · 流量量与形态 · 请求内容 · 输入参数'], { c: 'bx', lh: 14 });
      s += G.box(34, 184, 312, 80, '工具', ['SGLang genai-bench · NVIDIA GenAI-Perf', 'Locust（通用压测，可模拟百万用户）', 'MMLU / gsm8k / SWE-bench 作为真实输入'], { c: 'bx', lh: 14 });

      s += G.group(394, 8, 352, 268, 'Profiling 剖析', { tc: 't-acc2' });
      s += G.box(414, 38, 312, 44, '回答「为什么这样」', ['每一毫秒花在哪个算子上'], { c: 'bx-a2' });
      s += G.box(414, 90, 312, 86, '什么时候需要', ['给 vLLM / SGLang 这类框架做贡献', '自己用 PyTorch 写推理服务', '在视频生成等新模态的前沿工作'], { c: 'bx', lh: 14 });
      s += G.box(414, 184, 312, 80, '工具', ['PyTorch Profiler（CPU/GPU 时间、显存）', 'NVIDIA Nsight Systems（系统级、跨卡）', 'NVIDIA Nsight Compute（单个内核深挖）'], { c: 'bx', lh: 14 });
      s += G.box(110, 290, 540, 44, '闭环', ['剖析发现瓶颈 → 写/换内核 → 重新压测，看是否达成延迟目标'], { c: 'bx-a3', lh: 14 });
      return G.svg(W, 346, s);
    },
    notes: [
      '<b>先有 baseline，再谈优化</b>：保持压测配置一致，每个优化<b>单独测一次、再合起来测一次</b>，才知道收益来自哪里。',
      '<b>一次只改一个变量</b>——这条实验原则同样适用于压测配置本身。',
      '<b>有些优化会互相打架</b>：比如投机解码配大批量就不灵（算力被批处理吃光，没有余量做验证）。',
      '用公开评测集当压测输入有双重好处：既是多样真实的输入，又能顺手确认优化没有伤到输出质量。',
      '如果你用的是 TensorRT-LLM 这类已经很快的工具，<b>日常是「配置 → 压测」的循环，剖析反而是多余的</b>。'
    ]
  });

  /* ======================================================================
     Chapter 5 — Techniques
     ====================================================================== */
  D({
    id: 'number-formats', chapter: 'ch5',
    titleCn: '数字格式：符号、指数、尾数', title: 'Number formats for inference',
    sub: '浮点格式比整数格式更适合推理，因为指数位带来更大的动态范围，能更好地表示离群值。',
    svg() {
      const W = 760;
      let s = '';
      const fmts = [
        ['FP32', 1, 8, 23, '训练偶尔用，推理几乎不用'],
        ['FP16', 1, 5, 10, '常见的原生精度'],
        ['BF16', 1, 8, 7, '指数位比 FP16 多，动态范围更大'],
        ['FP8 (E4M3)', 1, 4, 3, 'Hopper 引入 · 推理的甜点'],
        ['FP4', 1, 2, 1, 'Blackwell 引入'],
        ['INT8', 1, 0, 7, '只有符号位和数值位，没有指数']
      ];
      const x0 = 118, unit = 17;
      fmts.forEach((f, i) => {
        const y = 24 + i * 44;
        s += G.t(x0 - 12, y + 18, f[0], { a: 'end', c: 't-mono t-sm t-b' });
        let x = x0;
        s += G.r(x, y, unit, 26, { c: 'bx-a2', r: 3 }); x += unit + 2;
        if (f[2]) {
          const ew = f[2] * unit;
          s += G.r(x, y, ew, 26, { c: 'bx-a', r: 3 });
          s += G.t(x + ew / 2, y + 18, ew >= 68 ? f[2] + ' 位指数' : 'E' + f[2], { c: 't-xs' });
          x += ew + 2;
        }
        const mw = f[3] * unit;
        s += G.r(x, y, mw, 26, { c: 'bx-a3', r: 3 });
        s += G.t(x + mw / 2, y + 18, mw >= 68 ? f[3] + ' 位' + (f[2] ? '尾数' : '数值') : (f[2] ? 'M' : 'V') + f[3], { c: 't-xs' });
        s += G.t(748, y + 18, f[4], { a: 'end', c: 't-faint t-xs' });
      });
      s += G.t(x0 + 8, 16, 'S', { c: 't-xs t-faint' });
      const yb = 24 + fmts.length * 44;
      s += G.box(16, yb + 6, 236, 64, '动态范围 Dynamic range', ['能表示的最小值到最大值的跨度', '指数位越多，范围越大'], { c: 'bx', lh: 14 });
      s += G.box(262, yb + 6, 236, 64, '粒度 Granularity', ['多少个值共用一个缩放因子', '张量级 → 通道级 → 块级'], { c: 'bx', lh: 14 });
      s += G.box(508, yb + 6, 236, 64, '微缩放格式', ['MXFP8 / MXFP4：每 32 个值一个', 'NVFP4：每 16 个 + 32 位全局缩放'], { c: 'bx-a', lh: 14 });
      return G.svg(W, yb + 80, s);
    },
    notes: [
      '<b>16 位能表示 65,536 个不同值，8 位只有 256 个。</b>关键不只是数量，而是这些值如何分布——也就是动态范围。',
      '<b>为什么浮点优于整数</b>：指数位让它能同时表达很大和很小的数，而<b>离群值在推理里很重要</b>，量化后能不能保住它们直接决定质量。',
      '<b>E4M3</b> 的意思是 4 位指数 + 3 位尾数（再加 1 位符号）。',
      '<b>粒度的取舍</b>：越细越不容易把离群值抹平，质量更好；但缩放因子本身要存、要算，会吃掉一部分收益。Blackwell 把缩放因子的应用放进 Tensor Core 来抵消这个开销。',
      '<b>生产建议</b>：坚持用浮点格式。FP8 / MXFP8 是「性能提升而不牺牲质量」的甜点，尤其在量化 KV cache 时最灵活；整数格式动态范围不足，不适合质量敏感的负载（本地推理的 1.58-bit 这类动态量化另当别论）。'
    ]
  });

  D({
    id: 'quant-sensitivity', chapter: 'ch5',
    titleCn: '量化风险阶梯：先量什么，别碰什么', title: 'What to quantize',
    sub: '模型各部件对量化的敏感度不同。从下往上，风险递增。',
    svg() {
      const W = 760;
      let s = '';
      const items = [
        ['注意力层 Attention', '高风险', ['对动态范围极敏感；而且每次注意力都依赖上一次的结果，', '误差会在几千个 token 上快速累积。softmax 几乎总是保留原精度。'], 'bx-bad'],
        ['KV cache', '中等风险', ['量化后能存更多、读更快，直接强化前缀缓存和分离部署。', '但每个 token 的 KV 会被后续所有 token 使用，误差会逐 token 累积。'], 'bx-a2'],
        ['激活值 Activations', '较低风险', ['激活函数的中间输出，只有一定程度的敏感性。', '激活函数本身很少被量化，因为它在权重里占比极小。'], 'bx-a'],
        ['权重 Weights（线性层）', '最低风险', ['最不敏感，得益于它们的体量。', '但首尾层（输入层、输出层）通常保留原精度。'], 'bx-ok']
      ];
      items.forEach((it, i) => {
        const y = 10 + i * 72;
        s += G.r(16, y, 728, 62, { c: it[3] });
        s += G.t(36, y + 26, it[0], { a: 'start', c: 't-b t-sm' });
        s += G.t(36, y + 46, it[1], { a: 'start', c: 't-mono t-xs' });
        s += G.t(250, y + 28, it[2][0], { a: 'start', c: 't-dim t-xs' });
        s += G.t(250, y + 48, it[2][1], { a: 'start', c: 't-dim t-xs' });
      });
      s += G.box(110, 302, 540, 48, '稳妥方案', ['用 FP8 / MXFP8 这类高动态范围格式，谨慎量化选定的线性层、激活值，常常也包括 KV cache'], { c: 'bx-a', lh: 14 });
      return G.svg(W, 362, s);
    },
    notes: [
      '<b>量化不是开关，而是一条光谱</b>：量到 FP8 而不是 FP4、或者只量更少的部件（weights-only），都能在更低风险下拿到一部分收益。',
      '<b>参数越多的模型对量化越不敏感</b>（每个参数的重要性被摊薄），但即使超大模型也要小心量。',
      '<b>训练后量化 vs 量化感知训练</b>：拿开源权重的工程师只能做前者；后者需要在训练时就一起算缩放因子（GPT-OSS 的 MXFP4、Kimi K2 Thinking 的 INT4 就是这样来的）。',
      '<b>精度误差会累积</b>：书里用 π 举例——3.14159 的立方是 31.006，3.14 是 30.959，3 则变成 27。',
      '工具：NVIDIA TensorRT Model Optimizer（ModelOpt），输出兼容 vLLM / SGLang / TensorRT-LLM。'
    ]
  });

  D({
    id: 'quant-gain', chapter: 'ch5',
    titleCn: '量化带来多少收益', title: 'What quantization buys you',
    sub: '精度减半，prefill 拿到双倍算力，decode 等于双倍带宽——但有开销，实际一般是 30–50%。',
    svg: '',
    mount(body, fig) {
      const st = { params: 70, from: 16, to: 8 };
      function render() {
        const W = 760, H = 250;
        let s = '';
        const gBefore = st.params * st.from / 8, gAfter = st.params * st.to / 8;
        const maxG = Math.max(gBefore, 1);
        const w = 560;
        s += G.t(70, 30, '权重显存占用', { a: 'start', c: 't-faint t-xs t-b' });
        s += G.r(70, 40, w * gBefore / maxG, 36, { c: 'fill-dim', r: 5 });
        s += G.t(70 + w * gBefore / maxG / 2, 64, 'FP' + st.from + '：' + gBefore.toFixed(0) + ' GB', { c: 't-sm' });
        s += G.r(70, 84, w * gAfter / maxG, 36, { c: 'fill-a', r: 5, style: 'opacity:.85' });
        s += G.t(70 + w * gAfter / maxG / 2, 108, 'FP' + st.to + '：' + gAfter.toFixed(0) + ' GB', { c: 't-ink t-sm t-b' });
        s += G.t(748, 108, '省下 ' + (gBefore - gAfter).toFixed(0) + ' GB', { a: 'end', c: 't-acc t-sm t-b' });
        const levels = Math.log2(st.from / st.to);
        const theo = Math.pow(2, levels), real = Math.min(1 + levels * 0.4, theo);
        s += G.box(70, 140, 200, 70, theo.toFixed(0) + '×', ['理论：Tensor Core 算力', '与有效带宽'], { c: 'bx', big: true, lh: 14 });
        s += G.box(286, 140, 200, 70, '+' + Math.round((real - 1) * 100) + '%', ['实际：每降一级精度', '通常 30–50% 提升'], { c: 'bx-a', big: true, lh: 14 });
        s += G.box(502, 140, 228, 70, '连带收益', ['省下的显存让前缀缓存、', '分离部署、投机解码更有余地'], { c: 'bx-a2', lh: 14 });
        s += G.t(380, 232, '量化同时改善 TTFT 和 TPS —— 但它是本章唯一会动到质量的技术。', { c: 't-acc2 t-sm t-b' });
        body.innerHTML = G.svg(W, H, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('参数量', 1, 700, st.params, 1, v => v + 'B', v => { st.params = v; render(); }),
        IE.slider('原精度', 8, 16, st.from, 8, v => 'FP' + v, v => { st.from = v; if (st.to >= v) st.to = v / 2; render(); }),
        IE.slider('量化到', 4, 8, st.to, 4, v => 'FP' + v, v => { st.to = v; render(); })
      ]);
    },
    notes: [
      '<b>两阶段各自的收益</b>：prefill（算力受限）跑在低精度 Tensor Core 上，FLOPS 翻倍；decode（带宽受限）每个值只搬一半字节，等于带宽翻倍。',
      '<b>不是线性的</b>：处理量化数据本身有开销，所以 16 → 8 位不会真的快一倍，实践中每降一级大约 30–50%。',
      '<b>生产标准是「零可感知质量损失」</b>。三种检查方式：困惑度（perplexity，最简单）、智力基准（MMLU / SWE-bench）、自己的评测集。你要找的是「和噪声无法区分」的差异——LLM 本来就非确定，每次跑分都会有波动。',
      '如果你在高度敏感的领域、完全不能冒质量风险：<b>本章其他所有技术都是无损的</b>。'
    ]
  });

  D({
    id: 'spec-decoding', chapter: 'ch5',
    titleCn: '投机解码：一次前向传播吐出 N+1 个 token', title: 'Speculative decoding',
    sub: '解数独很难，验算一个已填好的数独很容易。decode 时算力正闲着，拿去生成草稿再验证。',
    svg: '',
    mount(body, fig) {
      const st = { draft: 4, accept: 70, overhead: 25 };
      function render() {
        const W = 760, H = 300;
        let s = '';
        const acc = st.accept / 100;
        // 期望接受长度（第一个被拒之后全部作废）
        let expected = 0;
        for (let k = 1; k <= st.draft; k++) expected += Math.pow(acc, k);
        const tokensPerPass = 1 + expected;
        const cost = 1 + st.overhead / 100;
        const speedup = tokensPerPass / cost;
        // 时间线
        s += G.t(16, 26, '普通 decode：一次前向 = 一个 token', { a: 'start', c: 't-faint t-xs t-b' });
        for (let i = 0; i < 6; i++) {
          s += G.r(16 + i * 120, 36, 108, 32, { c: 'bx', r: 5 });
          s += G.t(70 + i * 120, 57, 'pass ' + (i + 1) + ' → 1 tok', { c: 't-xs' });
        }
        s += G.t(16, 96, '投机解码：一次前向 = 草稿接受数 + 1', { a: 'start', c: 't-faint t-xs t-b' });
        let x = 16;
        for (let p = 0; p < 3; p++) {
          const bw = 236;
          s += G.r(x, 106, bw, 64, { c: 'bx-a', r: 6 });
          s += G.t(x + bw / 2, 124, '前向传播 ' + (p + 1), { c: 't-xs t-b' });
          for (let d = 0; d < st.draft; d++) {
            const ok = d < Math.round(expected);
            s += G.r(x + 14 + d * 34, 134, 28, 24, { c: ok ? 'bx-ok' : 'bx-bad', r: 3 });
            s += G.t(x + 28 + d * 34, 151, ok ? '✓' : '✗', { c: (ok ? 't-ok' : 't-bad') + ' t-xs' });
          }
          s += G.r(x + 14 + st.draft * 34, 134, 28, 24, { c: 'bx-a2', r: 3 });
          s += G.t(x + 28 + st.draft * 34, 151, '+1', { c: 't-xs' });
          x += bw + 12;
        }
        s += G.t(16, 190, '绿＝草稿被接受　红＝被拒（之后全部作废）　橙＝目标模型自己生成的那一个', { a: 'start', c: 't-faint t-xs' });
        s += G.box(16, 204, 232, 72, tokensPerPass.toFixed(2), ['每次前向的期望 token 数'], { c: 'bx-a', big: true });
        s += G.box(262, 204, 232, 72, speedup.toFixed(2) + '×', ['计入草稿开销后的 TPS 提升'], { c: speedup > 1.2 ? 'bx-ok' : speedup > 1 ? 'bx' : 'bx-bad', big: true });
        s += G.box(508, 204, 236, 72, '只改善 TPS / ITL', ['对 TTFT 没有帮助'], { c: 'bx-a2', big: false, lh: 14 });
        body.innerHTML = G.svg(W, H, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('草稿长度', 1, 10, st.draft, 1, v => v + ' token', v => { st.draft = v; render(); }),
        IE.slider('接受率', 10, 95, st.accept, 5, v => v + '%', v => { st.accept = v; render(); }),
        IE.slider('草稿开销', 0, 60, st.overhead, 5, v => '+' + v + '%', v => { st.overhead = v; render(); })
      ]);
    },
    notes: [
      '<b>三步机制</b>：① 投机器生成若干草稿 token；② 目标模型验证它们是否和自己会生成的一致；③ 接受所有有效草稿，并自己再生成一个——于是一次前向产出 <b>N+1</b> 个 token。',
      '<b>性能取决于三个因素</b>：草稿 token 的成本、草稿序列长度、token 接受率。',
      '<b>要短而准的序列</b>：越往后的草稿越不可靠，而且<b>一旦某个草稿被拒，它后面的全部作废</b>。把接受率拉到 30% 看看——提升立刻消失。',
      '<b>温度会伤害接受率</b>：温度越高，分布越难预测。甚至题材都有影响（草稿模型可能更擅长数学而不是历史）。',
      '<b>和大批量互斥</b>：投机解码只在低批量、算力有余时有用；批量一大就必须动态关掉它，因为算力已经饱和，验证都腾不出来。'
    ]
  });

  D({
    id: 'spec-variants', chapter: 'ch5',
    titleCn: '四种投机算法怎么选', title: 'Speculation algorithms',
    sub: '从「外挂一个小模型」到「给模型加几个头」再到「根本不用模型」。',
    svg() {
      const W = 760;
      let s = '';
      const algs = [
        ['Draft-target 草稿-目标',
         ['另跑一个小模型做草稿：建议比目标模型小 10 倍以上，', '最好是同家族的小模型，以共享 tokenizer 和行为'],
         '开箱即用、无需训练', '开销最大：草稿模型的权重、激活、KV 都占显存', 'bx'],
        ['Medusa',
         ['微调目标模型，嫁接 2–4 个额外解码头，', '每个头生成一个顺序草稿 token'],
         '不用维护单独的模型', '草稿数和接受率都受限，今天生产里用得不多', 'bx'],
        ['EAGLE',
         ['专门训练的小草稿模型（常 <1B），吃早/中/晚三层的隐藏状态，', '可生成多达 8 个草稿 token'],
         '接受率高；可与目标模型同模块，一次前向跑完', '需要有能力训练 EAGLE 头；仍要压低批量', 'bx-a'],
        ['N-gram / Lookahead',
         ['没有草稿模型：prefill 时顺带建一张 n-gram 词典，', '记下「起始 token → 观察到的后续序列」'],
         '序列可超过 10 个 token，代码补全胜过 EAGLE', '只有输出与输入高度相似时接受率才高', 'bx-a2']
      ];
      let y = 10;
      algs.forEach(a => {
        s += G.r(16, y, 728, 92, { c: a[4] });
        s += G.t(36, y + 24, a[0], { a: 'start', c: 't-b t-sm' });
        s += G.t(36, y + 44, a[1][0], { a: 'start', c: 't-dim t-xs' });
        s += G.t(36, y + 60, a[1][1], { a: 'start', c: 't-dim t-xs' });
        s += G.t(36, y + 82, '＋ ' + a[2], { a: 'start', c: 't-ok t-xs' });
        s += G.t(400, y + 82, '－ ' + a[3], { a: 'start', c: 't-bad t-xs' });
        y += 100;
      });
      s += G.t(380, y + 12, '所有投机算法的共同目标：减少生成完整输出所需的前向传播总次数。', { c: 't-acc t-sm t-b' });
      return G.svg(W, y + 24, s);
    },
    notes: [
      '<b>EAGLE 是今天的通用首选</b>（在有能力训练 EAGLE 头的团队里），引擎支持也好。它解决了现成小模型的根本问题：Qwen 0.5B 是被设计成「在便宜硬件上当个好 LLM」，而不是「在 B200 上当个好草稿器」。',
      '<b>N-gram 在代码补全上无可匹敌</b>：代码语法可预测、输出和输入高度重合，n-gram 序列能超过 10 个 token，在这个领域轻松超过 EAGLE。',
      '<b>共同代价</b>：为了用投机解码换延迟，通常要降低批量，于是吞吐下降、成本上升。'
    ]
  });

  D({
    id: 'prefix-cache', chapter: 'ch5',
    titleCn: '前缀缓存：省掉重复的 prefill', title: 'Prefix caching',
    sub: '前缀从序列开头一直匹配到第一个不同的 token 为止。所以——把新内容放到上下文的最后面。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 352, 146, '✓ 有命中：共享前缀在开头', { tc: 't-ok' });
      const a1 = ['Weather', 'in', 'Paris', '?'], a2 = ['Weather', 'in', 'Tokyo', '?'];
      [a1, a2].forEach((seq, r) => {
        seq.forEach((tk, i) => {
          const hit = r === 1 && i < 2;
          s += G.r(34 + i * 80, 44 + r * 46, 72, 32, { c: hit ? 'bx-ok' : r === 1 && i >= 2 ? 'bx-a2' : 'bx', r: 5 });
          s += G.t(70 + i * 80, 65 + r * 46, tk, { c: 't-xs' });
        });
      });
      s += G.t(190, 142, '第 2 条请求跳过前 2 个 token 的 prefill', { c: 't-ok t-xs' });

      s += G.group(394, 8, 352, 146, '✗ 没命中：第一个 token 就不同', { tc: 't-bad' });
      const b1 = ['Paris', 'weather', 'today', '?'], b2 = ['Tokyo', 'weather', 'today', '?'];
      [b1, b2].forEach((seq, r) => {
        seq.forEach((tk, i) => {
          s += G.r(414 + i * 80, 44 + r * 46, 72, 32, { c: 'bx-a2', r: 5 });
          s += G.t(450 + i * 80, 65 + r * 46, tk, { c: 't-xs' });
        });
      });
      s += G.t(570, 142, '后面三个 token 一样也没用', { c: 't-bad t-xs' });

      s += G.t(380, 180, '四个最能吃到前缀缓存红利的场景', { c: 't-faint t-xs t-b' });
      const cases = [['复杂系统提示词', 'Agent、客服机器人、RAG 脚手架、工具调用'],
                     ['代码补全', '每次都要传同样的几千行代码作为共享上下文'],
                     ['文档与检索', '摘要、问答、检索都会在用户提问前拼上重复上下文'],
                     ['多轮对话', '每一轮都把整段聊天记录重放一遍，轮次越多省得越多']];
      cases.forEach((c, i) => {
        s += G.box(16 + (i % 2) * 372, 194 + Math.floor(i / 2) * 62, 356, 52, c[0], [c[1]], { c: 'bx-a', lh: 13 });
      });
      s += G.t(380, 334, '要点：让新出现的 token 尽量靠后。这是「上下文工程」直接决定 TTFT 的地方。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 348, s);
    },
    notes: [
      '<b>为什么前缀必须从头开始</b>：LLM 是自回归的，每个 token 影响之后所有 token。一个新 token 就会改变模型对整段序列的内部表示——哪怕在人眼看来两段话差不多。',
      '按 token 计费的 API 对「缓存命中」的输入 token 收费更低，<b>原因就在这里</b>：复用缓存几乎不花算力。',
      '非前缀的 KV 复用是活跃的研究方向（CacheBlend、LMCache），但要同时修正位置编码并选择性重算 KV 才能保住质量。'
    ]
  });

  D({
    id: 'kv-storage-tiers', chapter: 'ch5',
    titleCn: 'KV cache 存哪儿：四级存储', title: 'Where to store the KV cache',
    sub: '显存装不下就往外挪。带宽递减、容量递增——把最常用的块留在最快的那一层。',
    svg() {
      const W = 760;
      let s = '';
      const tiers = [
        ['G1', '设备显存 Device memory (GPU VRAM)', 'TB/s 级', '几十到几百 GB', 'bx-a'],
        ['G2', '主机内存 Host memory (CPU RAM)', '几十到几百 GB/s', '几百 GB 到 TB', 'bx-a3'],
        ['G3', '本地 SSD', '5–10 GB/s', '若干 TB', 'bx'],
        ['G4', '网络 SSD', 'GB/s 级', '几十 TB', 'bx-a2']
      ];
      tiers.forEach((t, i) => {
        const y = 14 + i * 62, w = 700 - i * 40;
        s += G.r(16, y, w, 52, { c: t[4] });
        s += G.t(36, y + 32, t[0], { a: 'start', c: 't-mono t-sm t-b' });
        s += G.t(84, y + 32, t[1], { a: 'start', c: 't-sm' });
        s += G.t(w - 160, y + 32, t[2], { a: 'end', c: 't-mono t-xs t-acc' });
        s += G.t(w - 10, y + 32, t[3], { a: 'end', c: 't-faint t-xs' });
      });
      s += G.t(380, 282, '带宽递减 ↓　容量递增 ↓', { c: 't-faint t-xs' });
      s += G.box(16, 296, 356, 62, '谁管这件事', ['NVIDIA Dynamo 的 KVBM（KV Block Manager）', '提供在各级内存之间搬运 KV 块的 API'], { c: 'bx', lh: 14 });
      s += G.box(388, 296, 356, 62, 'G2 为什么重要', ['GB200 这类 SKU 的 CPU 与互联特别快', '（NVLink-C2C 900 GB/s）→ 卸载非常划算'], { c: 'bx-a3', lh: 14 });
      return G.svg(W, 370, s);
    },
    notes: [
      '<b>先把显存配置好</b>：引擎里可以指定「剩余显存的百分之多少给 KV cache」。例：B200 有 180 GB，权重和缓冲占 100 GB，按 80% 分配就是剩下 80 GB 里的 64 GB。',
      '<b>这块空间会很快填满</b>，然后就得开始删旧缓存，未来请求的命中率随之下降——这正是往外卸载的动机。',
      '<b>一般规则</b>：最常用的块留在高带宽层，不常用的降到慢存储，需要时再取回。',
      '用 G4 网络存储还能建<b>全局 KV 缓存</b>：所有副本最终都能访问任何已算过的序列，而且副本在扩缩容时被回收也不会丢缓存。'
    ]
  });

  D({
    id: 'cache-routing', chapter: 'ch5',
    titleCn: '缓存感知路由', title: 'Cache-aware routing',
    sub: '普通负载均衡按「谁最闲」分发；但如果你重度依赖前缀缓存，就该按「谁手里有缓存」分发。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(16, 96, 120, 56, '用户 A', ['长对话第 5 轮'], { c: 'bx-a2' });
      s += G.box(16, 170, 120, 56, '用户 B', ['新请求'], { c: 'bx' });
      s += G.box(180, 128, 130, 72, '路由器 Router', ['按负载 + 前缀命中', '+ LoRA 可用性'], { c: 'bx-a3', lh: 13 });
      s += G.a(140, 124, 176, 150) + G.a(140, 198, 176, 170);
      for (let i = 0; i < 3; i++) {
        const y = 30 + i * 90;
        const hot = i === 0;
        s += G.box(380, y, 200, 70, '副本 ' + (i + 1), [hot ? 'KV 缓存里有 A 的前缀' : '缓存为空'], { c: hot ? 'bx-a' : 'bx', lh: 13 });
        s += G.a(314, 164, 374, y + 35, { c: hot ? 'ar-a' : 'ar-dash' });
      }
      s += G.box(612, 100, 132, 128, '全局 KV 缓存', ['（可选）G4 网络存储', '让所有副本最终', '都能拿到任何已算过的序列'], { c: 'bx-a2', lh: 14 });
      [0, 1, 2].forEach(i => { s += G.a(584, 65 + i * 90, 608, 140, { c: 'ar-dash' }); });
      s += G.t(380, 300, '把同一个用户的后续请求送回同一个副本 → 命中缓存 → 更快、更便宜。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 314, s);
    },
    notes: [
      '一个在和聊天机器人长谈、或者连着问同一个代码库的用户，<b>应该尽量被路由回同一个副本</b>。',
      '有全局缓存时路由依然重要：<b>手里有热 G1 缓存的副本</b>永远比从 G4 读的副本快。'
    ]
  });

  D({
    id: 'parallelism', chapter: 'ch5',
    titleCn: '三种模型并行：TP / EP / PP', title: 'Model parallelism',
    sub: '前沿模型都装不下单卡。关键限制是 GPU 之间的通信开销——这门学问叫「拓扑感知并行」。',
    svg() {
      const W = 760;
      let s = '';
      const cols = [
        ['张量并行 TP', 'Tensor Parallelism',
          ['把每一层内部的张量', '切开分到各卡'],
          ['每层结果要 all-reduce', '汇总后才能算下一层'],
          ['最佳每用户延迟', '默认选它；只在节点内用'], 'bx-a'],
        ['专家并行 EP', 'Expert Parallelism',
          ['把 MoE 的专家整个分到各卡', '128 专家 EP8 → 每卡 16 个'],
          ['只需在专家之间传 token', '不必汇总每层结果'],
          ['通信开销低 → 吞吐高', '能扩展到多节点'], 'bx-a2'],
        ['流水线并行 PP', 'Pipeline Parallelism',
          ['按层切成若干阶段', '每卡负责一段'],
          ['流水线有气泡', '有的卡在等别人算完'],
          ['延迟和利用率都差', '只用于多节点'], 'bx']
      ];
      cols.forEach((c, i) => {
        const x = 16 + i * 248, w = 232;
        s += G.box(x, 10, w, 46, c[0], [c[1]], { c: c[5] });
        s += G.box(x, 62, w, 70, '机制', c[2], { c: 'bx', lh: 14 });
        s += G.box(x, 138, w, 70, '通信', c[3], { c: 'bx', lh: 14 });
        s += G.box(x, 214, w, 70, '结论', c[4], { c: 'bx', lh: 14 });
      });
      s += G.box(60, 298, 640, 46, '多节点怎么配', ['密集模型：节点内 TP + 节点间 PP（如 TP8PP2）　·　MoE 模型：也可以直接 EP16'], { c: 'bx-a3', lh: 14 });
      s += G.t(380, 362, 'TP8PP2 通常每用户延迟更低，EP16 通常系统总吞吐更高。很多部署两者混用：注意力用 TP，稀疏 MoE 层用 EP。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 376, s);
    },
    notes: [
      '<b>先算要几张卡</b>：FP8 下大约 1 GB / 10 亿参数。DeepSeek-V3.1 有 671B → 单张 B200 直接 OOM。4×B200（720 GB）理论上装得下权重，但<b>KV cache 常常要占掉权重之外 80% 以上的显存</b>，所以真实生产要一整个 8 卡节点。',
      '估算方法：<b>精度 × 参数量 × 预期 KV 分配</b>相乘，然后向上取整到可用的实例规格。',
      '<b>为什么 TP 不能跨节点</b>：它需要频繁的 all-reduce 同步，而 InfiniBand 比 NVLink 慢一个数量级。',
      '<b>EP 的通信更省在哪</b>：专家路由器很小，可以复制到每张卡上；卡间只需传递 token，不需要汇总每层结果。',
      '除非模型和 KV cache 真的大到必须多节点，否则<b>多出来的节点更应该用来横向扩副本或做分离部署</b>。'
    ]
  });

  D({
    id: 'disaggregation', chapter: 'ch5',
    titleCn: '分离部署：让 prefill 和 decode 各走各的', title: 'Disaggregation',
    sub: '两个阶段在同一个节点上抢资源。拆开之后，每一侧都能单独优化、单独扩缩。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(16, 80, 110, 56, '请求', [], { c: 'bx' });
      s += G.box(150, 70, 150, 76, '条件判断', ['已缓存？够短？', '→ 本地做 prefill'], { c: 'bx-a3', lh: 13 });
      s += G.a(130, 108, 146, 108);
      s += G.group(324, 8, 200, 200, 'Prefill 引擎', { tc: 't-acc2' });
      s += G.box(344, 40, 160, 70, '算力密集', ['处理输入序列', '产出 KV cache + 首 token'], { c: 'bx-a2', lh: 13 });
      s += G.box(344, 120, 160, 70, '可以用更低的 TP', ['独立扩缩', '前面挂一个 prefill 队列'], { c: 'bx', lh: 13 });
      s += G.group(548, 8, 198, 200, 'Decode 引擎', { tc: 't-acc' });
      s += G.box(566, 40, 160, 70, '带宽密集', ['生成后续所有 token', '吃 KV cache 和显存'], { c: 'bx-a', lh: 13 });
      s += G.box(566, 120, 160, 70, '需要更高的 TP', ['独立扩缩', '压力大时 KV 会不够用'], { c: 'bx', lh: 13 });
      s += G.a(304, 108, 320, 108, { c: 'ar-a2' });
      s += G.a(528, 108, 544, 108, { c: 'ar-a' });
      s += G.t(536, 96, 'KV 经互联传输', { c: 't-faint t-xs' });
      s += G.box(16, 222, 356, 78, '什么时候用（三条都要满足）', ['① 日均 1 亿–10 亿 token 级别的大流量', '② 模型至少千亿参数', '③ 流量是 prefill 密集、输入序列很长'], { c: 'bx-a', lh: 15 });
      s += G.box(388, 222, 356, 78, '新的瓶颈', ['prefill 队列长度（别让它堆太长）', 'decode 引擎的 KV cache 在高负载下耗尽', '→ 用 KV 量化和卸载扩容'], { c: 'bx-a2', lh: 15 });
      s += G.t(380, 318, 'xPyD 记法：5P3D ＝ 五个 prefill 引擎 + 三个 decode 引擎服务同一个部署。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 332, s);
    },
    notes: [
      '<b>分离部署把三个想法合在一起</b>：① prefill 算力受限决定 TTFT、decode 带宽受限决定 TPS；② 特化能提升性能；③ 只要避开低带宽互联的瓶颈，就能跨多卡甚至多节点并行。',
      '<b>条件式分离更适合真实流量</b>：请求先到 decode 引擎，它判断「已经缓存过了吗？够短吗？」——是就本地做完，否则才转给 prefill 引擎。',
      '<b>典型适用场景</b>：代码编辑器里服务一个前沿 LLM——大量开发者同时传入又大又杂的代码上下文，海量 token、以 prefill 为主、模型上万亿参数，教科书式的工况。',
      '<b>如果 ①② 不成立</b>，你多半是在为微小收益白花硬件钱；<b>如果 ③ 不成立</b>，不如把多出来的 GPU 拿去横向扩副本。',
      'Dynamo 提供了生产级支持：prefill 队列、条件式分离的可配置阈值、基于 NIXL 的高效 KV 传输（还带一个在两侧 TP 配置不同时转置 KV 块布局的内核），从而实现<b>运行时动态调整 xPyD</b>。'
    ]
  });

})(window.IE);
