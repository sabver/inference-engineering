/* diagrams2.js — Ch0/Ch1/Ch2 补充 + Chapter 3 硬件图解 */
(function (IE) {
  const G = IE.G, D = IE.addDiagram;

  /* ---------------- Ch0：三层能力 ---------------- */
  D({
    id: 'three-layers', chapter: 'ch0',
    titleCn: '完整的推理能力＝三层', title: 'Runtime · Infrastructure · Tooling',
    sub: '作者在第 0 章立下的框架：这三层必须协同，才能支撑关键业务级别的大规模推理。',
    svg() {
      const W = 760;
      let s = '';
      const cols = [
        ['Runtime 运行时', 'bx-a', ['单模型 / 单实例的极致性能', 'CUDA → PyTorch → 推理引擎', 'FlashAttention 等内核优化', '六大技术：批处理 · 缓存 · 量化', '投机 · 并行 · 分离'], 'C2 C4 C5 C6'],
        ['Infrastructure 基础设施', 'bx-a2', ['跨集群 / 区域 / 云的扩展', '自动扩缩 → 容量管理', '避免资源孤岛', '把所有资源当成一个算力池', '顺带提升可用性与就近延迟'], 'C7'],
        ['Tooling 工具', 'bx-a3', ['给工程师的抽象层级', '一个极端：黑盒（交权重拿 API）', '另一个极端：只给裸计算/网络/磁盘', '正确答案在中间', '控制力 × 生产力'], 'C7']
      ];
      cols.forEach((c, i) => {
        const x = 16 + i * 248, w = 232;
        s += G.box(x, 10, w, 46, c[0], [], { c: c[1], big: true });
        s += G.r(x, 64, w, 150, { c: 'bx' });
        c[2].forEach((ln, j) => { s += G.t(x + w / 2, 88 + j * 26, ln, { c: 't-dim t-sm' }); });
        s += G.t(x + w / 2, 232, c[3], { c: 't-mono t-xs t-faint' });
      });
      s += G.t(380, 262, '单实例再快，流量照样会打爆它——那是系统问题，不是 CUDA 问题。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 276, s);
    },
    notes: [
      '这三层也是全书的目录结构：第 2–6 章基本都在 Runtime 层，第 7 章在 Infrastructure 和 Tooling 层。',
      '判断一家推理平台（或自建方案）好不好用，就看它在<b>控制力和生产力</b>之间站在哪个位置。'
    ]
  });

  /* ---------------- Ch1：共享 vs 独占 ---------------- */
  D({
    id: 'shared-vs-dedicated', chapter: 'ch1',
    titleCn: '共享推理 vs 独占部署', title: 'Shared inference vs dedicated deployments',
    sub: '大多数产品从按 token 计费的 API 起步。三个理由出现时，才值得切到独占部署。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 352, 230, '共享推理 Shared · 按 token 付费', { tc: 't-acc3' });
      const sp = [['✓ 成本随用量线性', 't-ok'], ['✓ 零运维开销，只付消费', 't-ok'], ['✓ 没有冷启动，模型永远在线', 't-ok'], ['✓ 一个 API key 就能开工', 't-ok'],
                  ['✗ 厂商 uptime 就是你的上限', 't-bad'], ['✗ 噪声邻居', 't-bad'], ['✗ 延迟 / 质量 / 限流都不由你', 't-bad']];
      sp.forEach((p, i) => { s += G.t(34, 42 + i * 26, p[0], { a: 'start', c: p[1] + ' t-sm' }); });
      s += G.group(394, 8, 352, 230, '独占部署 Dedicated · 按 GPU 小时付费', { tc: 't-acc2' });
      const dp = [['✓ 大流量下更划算', 't-ok'], ['✓ 自定义 / 微调模型随便跑', 't-ok'], ['✓ 延迟与可用性自己说了算', 't-ok'], ['✓ 多模型流水线放在一起，少走网络', 't-ok'],
                  ['✗ 工程面积变大', 't-bad'], ['✗ 月度开销有了下限', 't-bad'], ['✗ 冷启动、扩缩容都要自己管', 't-bad']];
      dp.forEach((p, i) => { s += G.t(414, 42 + i * 26, p[0], { a: 'start', c: p[1] + ' t-sm' }); });
      s += G.box(60, 252, 640, 56, '切换到独占部署的三个理由', ['规模 Scale：按卡比按 token 更便宜　·　特化 Specialization：自定义模型或特定延迟/可用性要求　·　编排 Orchestration：多模型多步流水线'], { c: 'bx-a', lh: 15 });
      s += G.t(380, 326, '只在有明确且紧迫的业务需要时才切。', { c: 't-acc2 t-sm t-b' });
      return G.svg(W, 340, s);
    },
    notes: [
      '注意作者的提醒：<b>共享 vs 独占 ≠ 闭源 vs 开源</b>。开源模型也有共享端点，闭源模型对大客户也提供独占方案。',
      '但采用开源模型的一个核心动机，正是它解锁了「不受限制的独占推理」。'
    ]
  });

  /* ---------------- Ch2：采样流程 ---------------- */
  D({
    id: 'sampling-pipeline', chapter: 'ch2',
    titleCn: '从 logits 到一个 token', title: 'Logits → sampling → token',
    sub: '神经网络输出的是向量不是 token。每次 decode 前向传播后，要走完这一串才会吐出一个字。',
    svg() {
      const W = 760;
      let s = '';
      const steps = [
        ['最后一层隐藏状态', 'hidden state', 'bx'],
        ['LMHead', '→ logits（长度＝词表大小）', 'bx-a3'],
        ['Temperature', '归一化之前调整 logits', 'bx-a2'],
        ['Softmax 归一化', '→ 概率分布', 'bx'],
        ['Top-k / Top-p', '归一化之后裁剪候选集', 'bx-a2'],
        ['Logit biasing', '约束 schema（JSON / 工具调用）', 'bx-a2'],
        ['加权随机采样', '→ 选出一个 token', 'bx-a']
      ];
      const x = 40, w = 440, hh = 36, gap = 8;
      steps.forEach((st, i) => {
        const y = 10 + i * (hh + gap);
        s += G.box(x, y, w, hh, st[0], [st[1]], { c: st[2], lh: 12 });
        if (i < steps.length - 1) s += G.a(x + 60, y + hh + 1, x + 60, y + hh + gap - 1, { c: 'ar-dash' });
      });
      const yb = 10 + steps.length * (hh + gap);
      s += G.box(506, 40, 230, 72, '词表 100,000+', ['logits 向量就有这么长', '每个值＝一个候选 token 的分数'], { c: 'bx', lh: 14 });
      s += G.box(506, 126, 230, 88, '调低任一项都更「确定」', ['temperature → 0', 'top-k → 1 等价于贪心解码', 'top-p 越小候选集越窄'], { c: 'bx', lh: 14 });
      s += G.box(506, 228, 230, 72, '直到生成 stop token', ['或者撞上上下文窗口 /', 'max_tokens 上限'], { c: 'bx-a', lh: 14 });
      s += G.t(380, yb + 8, '这整个循环每生成一个 token 就要走一遍——所以它必须足够快。', { c: 't-faint t-xs' });
      return G.svg(W, yb + 20, s);
    },
    notes: [
      '<b>作用时机要分清</b>：temperature 在归一化<b>之前</b>改 logits；top-k / top-p 在归一化<b>之后</b>裁剪候选并重新归一化。',
      '结构化输出（JSON、工具调用）靠 <b>logit biasing</b> 约束，而不是靠在提示词里请求模型——引擎实现得对不对，直接决定这类能力好不好用。'
    ]
  });

  /* ---------------- Ch2：注意力优化全景 ---------------- */
  D({
    id: 'attention-opt', chapter: 'ch2',
    titleCn: '优化注意力的两条路线', title: 'Two strategies for optimizing attention',
    sub: '一条改实现（无损，但仍是二次复杂度），一条改算法（改善复杂度，但要用质量换）。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(230, 8, 300, 40, '注意力：推理中最贵、最敏感的算子', [], { c: 'bx-a', big: true });
      s += G.a(300, 50, 220, 74) + G.a(460, 50, 540, 74);
      s += G.group(14, 74, 352, 250, '① 实现改进 Implementation · 无损', { tc: 't-ok' });
      s += G.box(34, 104, 312, 58, 'FlashAttention', ['手写融合内核，消除多余显存读写', 'FA3 → Hopper，FA4 → Blackwell（代码不同）'], { c: 'bx-ok', lh: 13 });
      s += G.box(34, 170, 312, 58, 'PagedAttention', ['KV cache 分页 + 查找表', '不再要求一整块连续显存'], { c: 'bx-ok', lh: 13 });
      s += G.box(34, 236, 312, 72, '特点', ['不改变质量；仍是 O(N²)', '对 compute bound 的 prefill、视频生成最有效', '基础算法几行代码，FlashAttention 上万行'], { c: 'bx', lh: 14 });

      s += G.group(394, 74, 352, 250, '② 新算法 Algorithms · 有损', { tc: 't-acc2' });
      const alg = [
        ['滑动窗口 Sliding window', 'O(N²) → O(Nw)，w 常 8K–32K'],
        ['门控 Gated', '对部分上下文做线性时间近似'],
        ['线性 Linear', '用线性算法替代二次的 softmax'],
        ['压缩 Compressed', '压缩早期上下文 + 保留近期原文'],
        ['多潜在 Multi-latent', '在低维潜空间里近似注意力']
      ];
      alg.forEach((a, i) => {
        const y = 104 + i * 38;
        s += G.box(414, y, 312, 32, a[0], [a[1]], { c: 'bx-a2', lh: 11 });
      });
      s += G.t(570, 314, '训练时就用同样的技术，推理时质量才保得住。', { c: 't-faint t-xs' });
      s += G.box(180, 338, 400, 44, '③ 干脆绕开：Mamba / 状态空间模型', ['用递归状态更新替代自注意力，对序列长度线性扩展；混合架构正变多'], { c: 'bx-a3', lh: 14 });
      return G.svg(W, 392, s);
    },
    notes: [
      '为什么注意力这么难优化：<b>每个 token 依赖所有前序 token</b>，小误差会快速累积，所以任何近似都要小心验证质量。',
      'FlashAttention 和 PagedAttention 很有价值，但<b>它们改变不了注意力是二次算法这个事实</b>——要改复杂度只能换算法。',
      '直觉支撑：邻近的 token 影响更大，远处的影响小——这正是滑动窗口、压缩注意力成立的前提。'
    ]
  });

  /* ======================================================================
     Chapter 3 — Hardware
     ====================================================================== */
  D({
    id: 'gpu-anatomy', chapter: 'ch3',
    titleCn: 'GPU 内部：SM、三种核心、三级缓存', title: 'Inside a GPU',
    sub: 'GPU 是吞吐机器：擅长对成千上万份独立数据做同一种运算。而推理正好是一连串向量和矩阵乘法。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 480, 240, 'GPU 芯片', { tc: 't-acc' });
      // 4 个 SM
      for (let i = 0; i < 4; i++) {
        const x = 32 + (i % 2) * 230, y = 36 + Math.floor(i / 2) * 92;
        s += G.r(x, y, 214, 80, { c: 'bx' });
        s += G.t(x + 107, y + 16, 'Streaming Multiprocessor (SM)', { c: 't-xs t-b' });
        s += G.r(x + 10, y + 24, 60, 24, { c: 'bx-a', r: 4 });
        s += G.t(x + 40, y + 40, 'Tensor', { c: 't-xs' });
        s += G.r(x + 76, y + 24, 60, 24, { c: 'bx-a3', r: 4 });
        s += G.t(x + 106, y + 40, 'CUDA', { c: 't-xs' });
        s += G.r(x + 142, y + 24, 60, 24, { c: 'bx-a2', r: 4 });
        s += G.t(x + 172, y + 40, 'SFU', { c: 't-xs' });
        s += G.r(x + 10, y + 54, 192, 18, { c: 'bx-dash', r: 4 });
        s += G.t(x + 106, y + 67, 'L1 / shared memory（H100：每 SM 256 KB）', { c: 't-faint t-xs' });
      }
      s += G.r(32, 220, 444, 20, { c: 'bx-a', r: 4 });
      s += G.t(254, 234, 'L2 全局缓存（H100 共 50 MB，SM 之间共享）', { c: 't-xs' });
      s += G.box(508, 36, 238, 92, 'VRAM（HBM3 / 3e / 4）', ['几十到几百 GB', '属于 DRAM：容量大、相对慢', '带宽决定 decode 的 TPS'], { c: 'bx-a2', lh: 14 });
      s += G.a(500, 128, 490, 128, { c: 'ar-a2' });
      s += G.a(490, 150, 500, 150, { c: 'ar-a2' });
      s += G.t(624, 146, '↕ 显存带宽：峰值传输速率', { c: 't-faint t-xs' });
      s += G.box(508, 164, 238, 84, '三种计算单元', ['CUDA Core：标量运算', 'Tensor Core：向量 / 矩阵（MMA）', 'SFU：sin / cos / log（softmax 要用）'], { c: 'bx', lh: 14 });
      s += G.t(380, 268, '衡量推理算力时，看的是 Tensor Core 的 FLOPS —— MMA 指令才是推理的地基。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 282, s);
    },
    notes: [
      '<b>GPU 的 core 和 CPU 的 core 不是一回事</b>：GPU 有 SM，每个 SM 里才有一堆 core。线程倒是类似概念，只是 GPU 有几万到几十万个，能在一个时钟周期内切换任务。',
      '<b>MMA = Matrix Multiply and Accumulate</b>：D = A×B + C。推理的地基就是它。',
      '<b>看规格表要小心两个坑</b>：① dense 还是 sparse（2:4 结构化稀疏下跳过乘 0，FLOPS 常翻倍，但推理默认是 dense）；② 精度（精度减半 FLOPS 通常翻倍，比较时必须同精度）。',
      '<b>SRAM vs DRAM</b>：L0/L1/L2 是片上 SRAM（KB~MB 级，快而贵），VRAM 是片外 DRAM（GB 级）。FlashAttention 的全部功力就在于尽量留在 SRAM 里。'
    ]
  });

  D({
    id: 'memory-sizing', chapter: 'ch3',
    titleCn: '显存够不够：权重 + 至少 50% 余量', title: 'Sizing VRAM',
    sub: '显存要装下权重，再留至少 50% 给 KV cache（长上下文、大批量、视频生成要更多）。',
    svg: '',
    mount(body, fig) {
      const st = { params: 70, bits: 16, vram: 141 };
      function render() {
        const wGB = st.params * st.bits / 8;
        const need = wGB * 1.5;
        const W = 760, H = 220, x0 = 60, w = 640;
        const scale = w / Math.max(need, st.vram) * 0.92;
        let s = '';
        s += G.r(x0, 60, wGB * scale, 54, { c: 'fill-a3', r: 5, style: 'opacity:.85' });
        s += G.t(x0 + wGB * scale / 2, 92, '权重 ' + wGB.toFixed(0) + ' GB', { c: 't-ink t-sm t-b' });
        s += G.r(x0 + wGB * scale, 60, wGB * 0.5 * scale, 54, { c: 'fill-a', r: 5, style: 'opacity:.55' });
        s += G.t(x0 + wGB * scale + wGB * 0.25 * scale, 92, '最低余量 +50%', { c: 't-ink t-xs t-b' });
        const vx = x0 + st.vram * scale;
        s += G.line(vx, 40, vx, 130, { c: 'ln-bad' });
        s += G.t(vx, 32, '可用显存 ' + st.vram + ' GB', { c: 't-bad t-xs t-b' });
        const ok = st.vram >= need;
        s += G.box(x0, 140, 300, 56, ok ? '放得下' : '放不下（OOM 风险）',
          [ok ? '余量 ' + (st.vram - wGB).toFixed(0) + ' GB 可给 KV cache' : '降精度 / 换更大显存 / 多卡并行'],
          { c: ok ? 'bx-ok' : 'bx-bad', lh: 14 });
        s += G.box(380, 140, 320, 56, '常见显存档位', ['L4 24 · L40 48 · H100 80 · H200 141 · B200 192 · B300 288'], { c: 'bx', lh: 14 });
        s += G.t(380, 24, '模型 ' + st.params + 'B 参数 · ' + (st.bits === 16 ? 'FP16/BF16' : st.bits === 8 ? 'FP8 / INT8' : 'FP4') + ' 权重', { c: 't-faint t-xs' });
        body.innerHTML = G.svg(W, H, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('参数量', 1, 700, st.params, 1, v => v + 'B', v => { st.params = v; render(); }),
        IE.slider('权重精度', 4, 16, st.bits, 4, v => v + ' bit', v => { st.bits = v; render(); }),
        IE.slider('显存', 24, 288, st.vram, 1, v => v + ' GB', v => { st.vram = v; render(); })
      ]);
    },
    notes: [
      '估权重显存的心算公式：<b>参数量(B) × 每参数字节数 = GB</b>。70B 的 FP16 ≈ 140 GB，量化到 FP8 ≈ 70 GB，FP4 ≈ 35 GB。',
      '<b>权重装得下不等于能跑</b>：余量不够时推理会很慢，或者直接 OOM 崩掉。',
      '选卡的两条简单规则：想要更高 TPS（decode）→ 选<b>带宽</b>更高的（H200 优于 H100）；prefill 或图像/视频生成为主 → 选 <b>FLOPS</b> 更高的。'
    ]
  });

  D({
    id: 'gpu-generations', chapter: 'ch3',
    titleCn: 'NVIDIA 代际与具体型号', title: 'GPU architecture generations',
    sub: '字母＝架构代，数字＝代内型号（越大越强越贵）。推理工程师一般只在最近 3–5 代里打转。',
    svg() {
      const W = 760;
      let s = '';
      const gens = [
        ['Turing / Ampere', '2018 / 2020', 'T4 · A10 · A100', '遗留与低流量系统里还能见到', 'bx'],
        ['Ada Lovelace', '2022', 'L4 · L40', '偏图形；支持 FP8，但<b>不支持 NVLink</b>', 'bx'],
        ['Hopper', '2022', 'H100 · H200', '引入 FP8；第四代 Tensor Core；异步编程', 'bx-a'],
        ['Blackwell', '2024-11', 'B200 · B300', 'FP4 + 微缩放格式；当前推理金标准', 'bx-a'],
        ['Rubin', '2026', 'Rubin · CPX', 'HBM4；CPX 专供 compute bound 的 prefill', 'bx-a2'],
        ['Feynman', '2028', '—', '细节很少，预期更大芯片 + 更快内存', 'bx-dash']
      ];
      gens.forEach((g, i) => {
        const y = 10 + i * 46;
        s += G.r(14, y, 732, 40, { c: g[4] });
        s += G.t(28, y + 25, g[0], { a: 'start', c: 't-b t-sm' });
        s += G.t(190, y + 25, g[1], { a: 'start', c: 't-mono t-xs t-faint' });
        s += G.t(280, y + 25, g[2], { a: 'start', c: 't-mono t-xs t-acc' });
        s += G.t(430, y + 25, g[3].replace(/<\/?b>/g, ''), { a: 'start', c: 't-dim t-xs' });
      });
      return G.svg(W, 10 + gens.length * 46 + 6, s);
    },
    notes: [
      '<b>规格对照（FP8 dense 算力 / 显存 / 带宽）</b>：H100 1,979 TF / 80 GB / 3.35 TB/s　·　H200 1,979 TF / 141 GB / 4.8 TB/s　·　L4 242 TF / 24 GB / 300 GB/s　·　L40 362 TF / 48 GB / 864 GB/s　·　B200 ≈5 PF / 192 GB / 最高 8 TB/s　·　B300 ≈5 PF / 288 GB / 最高 8 TB/s。',
      '<b>Lovelace 不支持 NVLink</b>，这是个大限制：只能单卡用，或者用流水线并行这种低效方式。L4 跑文本嵌入、计算机视觉这类小模型很便宜；L40 则不太值——同样显存，拿 H100 切 MIG 反而算力和带宽更高。',
      '<b>硬件迭代很慢</b>：从架构定稿到出货有数年前置期，所以「下一代 GPU」其实是在 AI 能力完全不同的年代设计的——架构要有前瞻性才能活过生命周期。',
      '评估新架构时<b>先别下结论，等能跑真实压测再说</b>：新架构加上全行业软件支持，通常要一年左右才完全成熟。'
    ]
  });

  D({
    id: 'node-topology', chapter: 'ch3',
    titleCn: '节点拓扑：NVLink、NVSwitch、InfiniBand', title: 'Node topology and interconnects',
    sub: '带宽相差一个数量级，这决定了并行策略怎么选。',
    svg() {
      const W = 760;
      let s = '';
      // node 1
      [0, 1].forEach(n => {
        const x0 = 20 + n * 380;
        s += G.group(x0, 8, 340, 190, '节点 ' + (n + 1) + ' Node = 8 GPU', { tc: 't-acc' });
        for (let i = 0; i < 8; i++) {
          const x = x0 + 18 + (i % 4) * 78, y = 40 + Math.floor(i / 4) * 46;
          s += G.r(x, y, 66, 34, { c: 'bx-a', r: 5 });
          s += G.t(x + 33, y + 22, 'GPU ' + (i + 1), { c: 't-xs' });
        }
        s += G.r(x0 + 18, 134, 300, 24, { c: 'bx-a3', r: 5 });
        s += G.t(x0 + 168, 150, 'NVSwitch：节点内 all-to-all', { c: 't-xs' });
        s += G.t(x0 + 168, 178, 'NVLink：点对点，Blackwell 1800 GB/s · Hopper 900 GB/s', { c: 't-faint t-xs' });
      });
      s += G.a(362, 100, 398, 100, { c: 'ar-a2' }) + G.a(398, 118, 362, 118, { c: 'ar-a2' });
      s += G.t(380, 212, 'InfiniBand：节点之间，每张网卡最高 400 Gb/s（以太网约 100 Gb/s）', { c: 't-acc2 t-sm t-b' });
      s += G.box(60, 228, 300, 62, '节点内', ['NVLink / NVSwitch 带宽极高', '→ 张量并行（TP）可行'], { c: 'bx-a', lh: 14 });
      s += G.box(400, 228, 300, 62, '跨节点', ['InfiniBand 比 NVLink 慢一个数量级', '→ 只能用 PP 或 EP，TP 的 all-to-all 太重'], { c: 'bx-a2', lh: 14 });
      return G.svg(W, 300, s);
    },
    notes: [
      '<b>记住这组数量级</b>：NVLink（900–1800 GB/s，节点内）≫ InfiniBand（400 Gb/s ≈ 50 GB/s，节点间）> 以太网（100 Gb/s）。单位注意 GB 和 Gb 的差别。',
      '这就是为什么<b>张量并行只在节点内用</b>：它需要频繁的 all-reduce 同步，跨节点会被互联打死。',
      'NVL72 是个例外：GB200 的整机柜系统把 <b>72 张 Blackwell GPU + 36 个 Grace CPU</b> 用 NVLink 连成一体，专门服务最大的模型。下一代是 Vera Rubin NVL144 CPX。',
      '选云的时候一定要<b>确认互联类型和实际带宽</b>：不是每家都提供 InfiniBand，有的只在部分机型上有。'
    ]
  });

  D({
    id: 'mig-slices', chapter: 'ch3',
    titleCn: 'MIG：GPU 太大了怎么办', title: 'Multi-Instance GPU',
    sub: '不是模型装不下，而是模型太小喂不饱卡。把一张 H100 切成最多七份，比用老卡更划算。',
    svg() {
      const W = 760;
      let s = '';
      s += G.t(60, 24, 'H100：8 个显存切片 / 7 个算力切片', { a: 'start', c: 't-faint t-xs t-b' });
      for (let i = 0; i < 8; i++) {
        s += G.r(60 + i * 86, 36, 78, 34, { c: 'bx-a3', r: 4 });
        s += G.t(99 + i * 86, 58, '10 GB', { c: 't-xs' });
      }
      s += G.t(40, 58, '显存', { a: 'end', c: 't-faint t-xs' });
      for (let i = 0; i < 7; i++) {
        s += G.r(60 + i * 98, 80, 90, 34, { c: 'bx-a', r: 4 });
        s += G.t(105 + i * 98, 102, '1/7 算力', { c: 't-xs' });
      }
      s += G.t(40, 102, '算力', { a: 'end', c: 't-faint t-xs' });
      s += G.t(380, 132, '132 个 SM 分成 7 份，余数闲置——所以是 7 不是 8。', { c: 't-faint t-xs' });
      s += G.box(60, 148, 320, 76, '示例：3 个切片的 MIG 实例', ['约 3/7 算力 + 最多一半显存（40 GB）', '另附约一半的 CPU、内存、存储、网络带宽'], { c: 'bx-a', lh: 14 });
      s += G.box(400, 148, 300, 76, '适用场景', ['几十亿参数以下的小模型', '例：3B 的 Orpheus TTS 用两个 MIG 实例', '比独占整卡更省'], { c: 'bx', lh: 14 });
      return G.svg(W, 238, s);
    },
    notes: [
      'MIG 是<b>硬件级</b>能力，A100 / H100 / H200 / B200 这类大卡才有，最多切七份。',
      '切出来的不只是 GPU 碎片：每份还带一份 CPU、RAM、存储和网络，构成一个完整的实例。',
      '它和「用老 GPU 跑小模型」是竞争关系——而作者的结论是：<b>切新卡通常比用老卡划算</b>。'
    ]
  });

  D({
    id: 'local-inference', chapter: 'ch3',
    titleCn: '本地推理：四个优点 vs 四个短板', title: 'Local (edge) inference',
    sub: '在终端设备上跑模型。理论上很美，实践中有明确的边界。',
    svg() {
      const W = 760;
      let s = '';
      const pros = [['零网络延迟', '省下几十到几百毫秒'], ['不依赖网络', '不受服务端故障和拥堵影响'], ['隐私更好', '用户数据不离开设备'], ['成本', '对开发者免费，解锁新商业模式']];
      const cons = [['硬件能力', '顶级消费级桌面也只有数据中心 GPU 的零头'], ['散热限制', '设备散热远不如机房'], ['支持矩阵碎片化', '软硬件组合无穷多，难标准化'], ['电池', '推理很耗电，手机笔电扛不住']];
      s += G.group(14, 8, 352, 216, '优点', { tc: 't-ok' });
      pros.forEach((p, i) => { s += G.box(34, 38 + i * 45, 312, 36, p[0], [p[1]], { c: 'bx-ok', lh: 12 }); });
      s += G.group(394, 8, 352, 216, '短板', { tc: 't-bad' });
      cons.forEach((p, i) => { s += G.box(414, 38 + i * 45, 312, 36, p[0], [p[1]], { c: 'bx-bad', lh: 12 }); });
      s += G.box(60, 238, 320, 70, 'RTX 5090', ['32 GB 显存 · 1,792 GB/s 带宽', '整机约 $5,000'], { c: 'bx', lh: 14 });
      s += G.box(400, 238, 300, 70, 'Apple M3 Ultra', ['512 GB 统一内存 · 819 GB/s', '整机约 $10,000'], { c: 'bx', lh: 14 });
      s += G.t(380, 326, '容量 vs 速度的典型取舍：苹果内存大但慢，NVIDIA 内存小但快。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 340, s);
    },
    notes: [
      '<b>苹果正在成为桌面推理的主角</b>：M 系列的统一内存让 GPU 能用上远超显卡的内存容量，代价是带宽较低。',
      '<b>MoE 对本地推理是顺风</b>：激活参数少，单个用户的单次请求只碰到一小部分权重。',
      '手机端更苛刻：即便高端手机，跑超过一两 B 参数的模型都吃力。但转写、语音合成这类延迟敏感且模型小的任务很适合放在端上。',
      '作者的结论：未来<b>不是本地或云，而是两者配合</b>——小模型和快查询在端上，重活留在数据中心。'
    ]
  });

})(window.IE);
