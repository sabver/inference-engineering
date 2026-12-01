/* diagrams4.js — Chapter 6 模态 + Chapter 7 生产 */
(function (IE) {
  const G = IE.G, D = IE.addDiagram;

  /* ======================================================================
     Chapter 6 — Modalities
     ====================================================================== */
  D({
    id: 'modality-archetypes', chapter: 'ch6',
    titleCn: '模态很多，原型只有两个', title: 'Modalities and the two archetypes',
    sub: '模态＝模型接受什么输入、产出什么输出。不管多少种模态，底层只有两种生成方式。',
    svg() {
      const W = 760;
      let s = '';
      const rows = [
        ['文本 + 图像/视频', '文本', '视觉语言 VLM', 'A'],
        ['文本或图像/视频', '向量', '嵌入 Embedding', 'A'],
        ['音频（语音）', '文本', '转写 ASR', 'A'],
        ['文本', '音频（语音）', '语音合成 TTS', 'A'],
        ['音频（语音）', '音频（语音）', '语音到语音', 'A'],
        ['文本和/或图像', '图像 / 视频', '图像 / 视频生成', 'D'],
        ['文本和图像', '图像', '图像编辑', 'D'],
        ['图像/视频', '文本 / 掩码', '描述 / 分割', 'A']
      ];
      s += G.t(100, 22, '输入', { c: 't-faint t-xs t-b' });
      s += G.t(270, 22, '输出', { c: 't-faint t-xs t-b' });
      s += G.t(430, 22, '类别', { c: 't-faint t-xs t-b' });
      s += G.t(560, 22, '原型', { c: 't-faint t-xs t-b' });
      rows.forEach((r, i) => {
        const y = 30 + i * 32;
        s += G.r(16, y, 520, 28, { c: 'bx', r: 5 });
        s += G.t(100, y + 19, r[0], { c: 't-sm' });
        s += G.t(270, y + 19, r[1], { c: 't-sm' });
        s += G.t(430, y + 19, r[2], { c: 't-sm t-b' });
        s += G.r(520, y, 80, 28, { c: r[3] === 'A' ? 'bx-a' : 'bx-a2', r: 5 });
        s += G.t(560, y + 19, r[3] === 'A' ? '自回归' : '去噪', { c: 't-xs' });
      });
      s += G.box(612, 40, 134, 92, '自回归生成', ['从 token 序列出发', '预测下一个 token', '≈ LLM 的工具链'], { c: 'bx-a', lh: 14 });
      s += G.box(612, 144, 134, 92, '迭代去噪', ['从噪声出发', '逐步精修到输出', '工具链完全不同'], { c: 'bx-a2', lh: 14 });
      s += G.t(380, 312, '每换一种模态，都要重新思考怎么度量延迟、吞吐和质量。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 326, s);
    },
    notes: [
      '<b>好消息</b>：VLM、嵌入、ASR、TTS 都沿用类似 LLM 的架构，<b>同一套引擎和技术基本都能用</b>。',
      '<b>坏消息</b>：图像和视频生成是迭代去噪，从内核选择到调参的哲学虽然相通，细节完全不同。',
      '<b>指标要跟着换</b>：TTS 的一个音频 token 单独没意义，所以不量 TTFT，而量「首字节」或者更贴近用户的「首句话耗时」。'
    ]
  });

  D({
    id: 'vlm-pipeline', chapter: 'ch6',
    titleCn: 'VLM：小小的视觉编码器，长长的输入序列', title: 'Vision language models',
    sub: '一张高分辨率图 ≈ 1,000 个视觉 token。四秒视频 ≈ 近 10 万 token——所以降采样几乎是必须的。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(16, 70, 130, 60, '图像 / 视频', [], { c: 'bx' });
      s += G.box(16, 142, 130, 48, '文本提示词', [], { c: 'bx' });
      s += G.box(176, 64, 150, 72, '视觉编码器', ['小模型', '转成图像 token'], { c: 'bx-a2', lh: 13 });
      s += G.a(150, 100, 172, 100);
      s += G.box(356, 86, 150, 86, 'LLM', ['大得多的那一半'], { c: 'bx-a', big: true });
      s += G.a(330, 100, 352, 110) + G.a(150, 166, 352, 150, { c: 'ar-dash' });
      s += G.box(536, 98, 130, 60, '文本输出', [], { c: 'bx' });
      s += G.a(510, 128, 532, 128);
      s += G.t(380, 32, '例：Mistral Large 3 —— 视觉编码器 2B，语言模型 673B', { c: 't-faint t-xs' });
      s += G.box(16, 206, 236, 92, '核心挑战', ['更长的输入序列', '更大的 KV cache', '→ 第 5 章的每项技术都用得上'], { c: 'bx-a', lh: 15 });
      s += G.box(262, 206, 236, 92, '新的质量-速度旋钮', ['降采样 downsampling', '高分辨率约是低分辨率的 4 倍 token', '单图一般不用降，多图/视频常需要'], { c: 'bx-a2', lh: 15 });
      s += G.box(508, 206, 238, 92, '运行时支持更碎片化', ['各家视觉编码器架构不同', '→ vLLM 和 SGLang 更重要'], { c: 'bx', lh: 15 });
      return G.svg(W, 312, s);
    },
    notes: [
      '<b>视频的算术</b>：一秒电影级视频有 24 帧，每帧约 1,000 token → 四秒就是近 10 万 token 的输入序列。所以必须降低分辨率和帧率，而视频理解模型目前也只能吃很短的片段。',
      '<b>视频不只是帧的总和</b>：它还有音频（很多 VLM 处理不了，要单独转写后塞进提示词）和帧间的运动信息——所以高质量推理要求<b>整段视频一次调用</b>。',
      '<b>Omni 模型的取舍</b>：多模态混合带来独特能力，但专用小模型在各自领域往往更快更准（比如 VLM 自带的文字识别就比不过专门的 OCR 模型，而后者通常只有零头大小）。',
      '生产里的 VLM 往往是<b>一条多模型流水线</b>（PDF 抽取、OCR、音频转写……），每个部件都要单独优化、单独扩缩，才不会出现瓶颈。'
    ]
  });

  D({
    id: 'embedding-profiles', chapter: 'ch6',
    titleCn: '嵌入模型：两种流量画像', title: 'Embedding models',
    sub: '把变长输入变成定长向量。推理工程的第一步是搞清你要服务哪一种流量。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(16, 20, 130, 56, '变长文本', [], { c: 'bx' });
      s += G.a(150, 48, 176, 48);
      s += G.box(180, 14, 170, 68, '嵌入模型', ['BERT 式 或 LLM 式'], { c: 'bx-a' });
      s += G.a(354, 48, 380, 48);
      s += G.box(384, 14, 170, 68, '定长向量', ['几百到几千个值'], { c: 'bx-a3' });
      s += G.a(558, 48, 584, 48);
      s += G.box(588, 14, 158, 68, '向量数据库', ['余弦相似度比较'], { c: 'bx' });
      s += G.box(16, 100, 362, 96, '① 高吞吐回填 Backfills', ['给几百万文档建索引、更新商品目录、', '为预训练准备数据', '→ 大批量、队列、按吞吐优化'], { c: 'bx-a2', lh: 15 });
      s += G.box(388, 100, 358, 96, '② 低延迟查询 Lookups', ['面向用户的搜索、检索、推荐', '每一毫秒都影响体验', '→ 按延迟优化'], { c: 'bx-a', lh: 15 });
      s += G.t(380, 216, '两种都要做、流量又够大？那就为每种用法建一套独立系统。', { c: 't-acc t-sm t-b' });
      s += G.box(16, 230, 236, 84, '两种架构', ['BERT 式：encoder-only，通常 <1B', 'LLM 式：现代模型改造，一般 ≤8B', 'LLM 式能力强得多'], { c: 'bx', lh: 14 });
      s += G.box(262, 230, 236, 84, 'Matryoshka 表示', ['向量前面的部分编码更多语义', '可以动态截短换取存储和检索速度', '维度不影响推理时间'], { c: 'bx', lh: 14 });
      s += G.box(508, 230, 238, 84, '不适用的优化', ['前缀缓存、分离部署（并行处理 token）', '多卡并行（模型太小）', '→ 横向扩，每卡一个副本'], { c: 'bx-bad', lh: 14 });
      return G.svg(W, 328, s);
    },
    notes: [
      '<b>最好的运行时</b>：vLLM、SGLang、Infinity、TEI 都行，但把 TensorRT-LLM 改造来跑这些模型性能最好（优化过的 XQA 注意力内核 + 内核融合）。',
      '<b>量化检查有个妙招</b>：把同样的输入分别过原模型和量化模型，比较输出向量的<b>余弦相似度</b>——100% 表示完全一致，<b>至少要 99% 才敢用</b>。',
      '<b>批量可以开得很大</b>：一个请求就可能批进几十上百条文本，而且很多请求能在单卡上并行。流量超过批量上限时，<b>健壮的队列是必需的基础设施</b>。',
      '不同嵌入模型的向量<b>不能互相比较</b>，哪怕长度一样——它们编码到不同的语义空间里。'
    ]
  });

  D({
    id: 'asr-pipelines', chapter: 'ch6',
    titleCn: 'ASR：实时转写 vs 长文件转写', title: 'ASR: streaming vs long files',
    sub: 'Whisper 是 encoder-decoder，绝大部分时间花在 decoder 上——而 decoder 就是个 LLM。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 352, 230, '实时转写：目标 200 ms 往返', { tc: 't-acc' });
      const live = [['音频流', 'WebSocket 持续进'], ['VAD 模型', '切成有语音的块'], ['Whisper 推理', '按块正常跑'], ['文本流回', '上一块的输出当下一块的前缀']];
      live.forEach((l, i) => {
        const y = 38 + i * 48;
        s += G.box(34, y, 312, 38, l[0], [l[1]], { c: i === 1 ? 'bx-a2' : 'bx-a', lh: 12 });
        if (i < 3) s += G.a(190, y + 39, 190, y + 46, { c: 'ar-dash' });
      });
      s += G.group(394, 8, 352, 230, '长文件转写：RTF 越大越好', { tc: 't-acc2' });
      const longf = [['VAD（独占硬件）', '去掉静音、按语义切块，不按时间硬切'], ['并行转写', '多 GPU / 多 MIG，每卡再 in-flight 批处理'], ['按时间戳拼接', '合并各块的文本'], ['幻觉检测与重试', '压缩比 + 每分钟词数异常 → 换温度或重切']];
      longf.forEach((l, i) => {
        const y = 38 + i * 48;
        s += G.box(414, y, 312, 38, l[0], [l[1]], { c: i === 1 ? 'bx-a2' : 'bx', lh: 12 });
        if (i < 3) s += G.a(570, y + 39, 570, y + 46, { c: 'ar-dash' });
      });
      s += G.box(16, 252, 236, 70, '200 ms', ['单块往返的目标', '＝人类平均反应时间'], { c: 'bx-a', big: true, lh: 14 });
      s += G.box(262, 252, 236, 70, 'RTF 1000×', ['一小时音频 <4 秒转完', 'RTF 随 GPU 数近似线性提升'], { c: 'bx-a2', big: true, lh: 14 });
      s += G.box(508, 252, 238, 70, 'Whisper 3 Large', ['只有 1.55B 参数', 'MIG 切片上跑得飞快'], { c: 'bx', big: false, lh: 14 });
      return G.svg(W, 334, s);
    },
    notes: [
      '<b>实时转写的收益主要来自编排和基础设施，不是运行时</b>：Whisper 跑在优化好的 TensorRT-LLM 上，运行时层已经没多少可做的了。最大的体验升级是<b>流式</b>，而流式是在 API 服务层实现的（WebSocket），ASR 运行时本身什么都不用变。',
      '<b>Whisper 一次只能吃 30 秒</b>，所以长文件要另一套管线。注意用 VAD 按语义切块，而不是按固定时间切——后者可能把词切成两半。',
      '<b>并行转写会失去「用上一段当前缀」的质量优势</b>，但可以用幻觉检测补回来：发现重复词句时，① 用<b>更高</b>的温度重跑（反直觉，目的是打破重复循环），② 把音频重切成更小的块再跑。',
      '<b>说话人分离（diarization）是完全不同的一类模型</b>：pyannote 这类是经典 ML 模型组成的管线（分割 + 嵌入 + 聚类），即便高度优化，处理同一段音频也要比转写慢至少一倍。'
    ]
  });

  D({
    id: 'tts-voice-stack', chapter: 'ch6',
    titleCn: 'TTS 与语音应用的级联管线', title: 'TTS and the cascading voice stack',
    sub: '现代 TTS 就是微调过的 LLM（Orpheus 来自 Llama 3.2 3B），所以 LLM 的优化基本都能复用。',
    svg() {
      const W = 760;
      let s = '';
      s += G.t(380, 20, '级联式语音应用：听 → 想 → 说', { c: 't-faint t-xs t-b' });
      const chain = [['用户说话', 'bx'], ['VAD', 'bx-a2'], ['ASR', 'bx-a'], ['LLM', 'bx-a'], ['TTS', 'bx-a'], ['音频解码器', 'bx-a2'], ['播放', 'bx']];
      let x = 16;
      chain.forEach((c, i) => {
        const w = 96;
        s += G.box(x, 34, w, 44, c[0], [], { c: c[1] });
        if (i < chain.length - 1) s += G.a(x + w + 1, 56, x + w + 9, 56);
        x += w + 10;
      });
      s += G.t(380, 96, '每一步都要单独优化、单独扩缩；而且必须在同一个集群里（跨集群多 40 ms，五步管线就吃掉 1 秒 SLA 的 20%）', { c: 't-faint t-xs' });
      s += G.box(16, 116, 236, 100, 'TTS 的工作方式', ['扩展 LLM 词表，加入几万个音频 token', '用「文本输入 + 音频 token 输出」对训练', '→ 必须再接一个音频解码器转成波形'], { c: 'bx-a', lh: 15 });
      s += G.box(262, 116, 236, 100, '音频解码器是新瓶颈', ['用 PyTorch 实现并针对目标 GPU 编译', '用动态批处理 + 很短的超时（如 15 ms）', '它无法使用 in-flight batching'], { c: 'bx-a2', lh: 15 });
      s += G.box(508, 116, 238, 100, '指标不一样', ['TTFB：相当于 TTS 的 TTFT', '首句耗时：更贴近用户感受', 'TPS：够实时就行，不必更高'], { c: 'bx', lh: 15 });
      s += G.box(60, 230, 300, 70, '150 ms', ['Orpheus 在单张 H100 上可达的 TTFB'], { c: 'bx-a', big: true, lh: 14 });
      s += G.box(400, 230, 300, 70, '80–100 tok/s', ['实时合成所需的速度上限', '再快也没有意义'], { c: 'bx-a2', big: true, lh: 14 });
      return G.svg(W, 312, s);
    },
    notes: [
      '<b>超过实时速度之后，优化方向就变了</b>：不是让单个用户更快，而是让一张卡能同时支撑更多路实时输出——并发越高，每用户成本越低。',
      '<b>TTS 可以量化到 FP8</b>（权重和 KV cache 都行），而 ASR 一般跑 FP16。两者都小，<b>H100 的 MIG 切片是很划算的部署方式</b>。',
      '<b>TTS 不擅长长输入</b>：大约 30 秒之后语音质量开始退化，所以批量场景要切短。',
      '<b>语音到语音模型</b>（如 gpt-realtime）把整条管线合成一个模型——之所以可行，是因为 ASR / LLM / TTS 的架构（尤其 decoder）本来就很像。但出版时还没有商业可用的开源方案，闭源方案也明显不如级联管线强、还更贵。'
    ]
  });

  D({
    id: 'imagegen-tricks', chapter: 'ch6',
    titleCn: '图像生成的内核优化与一个妙招', title: 'Image generation optimizations',
    sub: '理论上它是 compute bound，但你常常得先选对内存高效的内核、做好融合，才摸得到那个瓶颈。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(16, 10, 236, 86, 'SGLang Diffusion', ['为主流架构做的推理引擎', '想要「能用且现在就要」选它'], { c: 'bx-a', lh: 14 });
      s += G.box(262, 10, 236, 86, 'TensorRT', ['NVIDIA 自家内核的黑盒实现', '开箱即用质量高'], { c: 'bx-a', lh: 14 });
      s += G.box(508, 10, 238, 86, 'PyTorch', ['自己选内核 + 融合', '控制力、灵活性、最高性能'], { c: 'bx-a2', lh: 14 });
      s += G.t(380, 116, '最该优化的三类内核', { c: 't-faint t-xs t-b' });
      const k = [['注意力内核', '很多模型默认 FlashAttention 2；Hopper 用 FA3、Blackwell 用 FA4 更快'],
                 ['归一化等小内核', 'RMSNorm 这类是融合的好目标，保证内存使用效率'],
                 ['GEMM 内核', '线性层用；量化到 8 位浮点可拿双倍 Tensor Core FLOPS；CuTe / CUTLASS / DeepGEMM 看模型而定']];
      k.forEach((kk, i) => {
        s += G.box(16, 130 + i * 50, 730, 42, kk[0], [kk[1]], { c: 'bx', lh: 13 });
      });
      s += G.t(380, 300, '一个妙招：中途关掉 guidance', { c: 't-acc2 t-sm t-b' });
      let x = 60;
      for (let i = 0; i < 10; i++) {
        const late = i >= 6;
        s += G.r(x, 312, 56, 40, { c: late ? 'bx' : 'bx-a2', r: 5 });
        s += G.t(x + 28, 330, late ? '×1' : '×2', { c: 't-xs t-b' });
        s += G.t(x + 28, 345, late ? '步' : '步', { c: 't-xs t-faint' });
        x += 64;
      }
      s += G.t(380, 374, '前期每步两次前向（有条件 + 无条件），后期只跑一次 —— 50 步从 100 次前向降到 80 次，质量基本不变。', { c: 't-dim t-xs' });
      return G.svg(W, 390, s);
    },
    notes: [
      '<b>妙招的原理</b>：前几步就把图的大轮廓定下来了，后面的步骤只是补细节——模型不会画到一半把猫改成狗。所以<b>提示词贴合度在早期更重要</b>，后期可以不跑那次有条件的前向。',
      '<b>Torch 编译</b>自带自动内核融合，还有插件系统可以插入手选内核，编译产物要缓存（编译要好几分钟，直接影响冷启动）。注意：<b>编译针对执行编译的那块 GPU</b>——要在 B200 上跑就得在 B200 上编译。',
      '<b>图像质量很难程序化评估</b>：用 VLM 做自动评估最多给个方向性信号，还可能和人类偏好背离。主流做法仍是让人在成千上万张图里挑，把「感觉」聚合成质量基准。',
      '模型仓库里的示例代码一般用 diffusers 且几乎没有优化——<b>不要直接拿来当生产实现</b>。'
    ]
  });

  D({
    id: 'videogen-attention', chapter: 'ch6',
    titleCn: '视频生成：注意力占 70–80% 的算力', title: 'Video generation',
    sub: '最吃资源的模态。整个 8 卡节点、batch size 为 1，一次只做一个视频。',
    svg() {
      const W = 760;
      let s = '';
      s += G.t(60, 24, '一次视频生成的算力构成', { a: 'start', c: 't-faint t-xs t-b' });
      s += G.r(60, 34, 520, 44, { c: 'fill-a', r: 5, style: 'opacity:.85' });
      s += G.t(320, 62, '注意力 70–80%', { c: 't-ink t-sm t-b' });
      s += G.r(584, 34, 110, 44, { c: 'fill-a3', r: 5, style: 'opacity:.7' });
      s += G.t(639, 62, '线性层等', { c: 't-ink t-xs' });
      s += G.r(698, 34, 46, 44, { c: 'fill-line', r: 5 });
      s += G.t(721, 62, 'VAE', { c: 't-xs' });
      s += G.t(380, 96, 'VAE 解码只占 3–5%，但也能并行', { c: 't-faint t-xs' });

      s += G.box(16, 112, 236, 104, '① 内核选择', ['测 FlashAttention / DeepGEMM /', 'CuTe / CUTLASS 看谁最快'], { c: 'bx-a', lh: 15 });
      s += G.box(262, 112, 236, 104, '② 缓存复用', ['按时间步缓存：跳过整步', '按 transformer 缓存：跳过层', '实践中可快 30–40%，但要仔细验证质量'], { c: 'bx-a2', lh: 15 });
      s += G.box(508, 112, 238, 104, '③ 量化注意力', ['选择性量化：早期步保 FP16、后期量化；', '首尾层保留、隐藏层量化', 'MXFP8 微缩放更好地保住离群值', '例：SageAttention（8 位注意力内核）'], { c: 'bx-a3', lh: 14 });

      s += G.t(380, 240, '上下文并行 Context Parallelism（不是张量并行）', { c: 't-acc t-sm t-b' });
      for (let i = 0; i < 8; i++) {
        const x = 40 + i * 90;
        s += G.r(x, 254, 76, 52, { c: 'bx-a', r: 6 });
        s += G.t(x + 38, 274, 'GPU ' + (i + 1), { c: 't-xs' });
        s += G.t(x + 38, 292, '权重副本', { c: 't-xs t-faint' });
        s += G.a(x + 78, 280, x + 86, 280, { c: i === 7 ? 'ar-dash' : 'ar-a' });
      }
      s += G.t(380, 326, 'Ring attention：每卡持有一段上下文，把中间结果传给环上的下一张卡', { c: 't-faint t-xs' });
      return G.svg(W, 340, s);
    },
    notes: [
      '<b>和文本生成最大的不同</b>：视频生成是 compute bound，<b>批处理没用</b>。不能靠调批量在延迟和吞吐之间取舍——唯一提高吞吐和降低成本的办法是<b>让模型本身更快</b>。',
      '<b>为什么是上下文并行而不是张量并行</b>：视频模型足够小，把权重复制八份虽然占不少显存但在 B200 上可行；切开的是<b>注意力的上下文</b>，而不是模型。注意力是多头的、各头独立，所以天然可以分开算再合并。',
      '<b>量化的重点换了</b>：语言模型量化盯的是权重（大线性层，影响可忽略）；视频模型里这些层只占算力的一小部分，所以<b>量化要落在注意力上</b>——而注意力恰恰是最危险的部位。好在视频只有约 50 步，不像自回归生成那样要迭代几千次，风险略低。',
      '<b>硬件建议</b>：尽量用 Blackwell（或 Rubin）——大显存支撑上下文并行、快 Tensor Core 算注意力、微缩放格式做更精确的量化。'
    ]
  });

  /* ======================================================================
     Chapter 7 — Production
     ====================================================================== */
  D({
    id: 'container-layers', chapter: 'ch7',
    titleCn: '容器分层与依赖管理', title: 'Containers and dependencies',
    sub: '推理的依赖链又长又脆。容器的价值在于把一个「能跑的构建」原封不动保存下来。',
    svg() {
      const W = 760;
      let s = '';
      const layers = [
        ['容器层 Container layer', '运行时创建的可写薄层，容器一停就没了', 'bx-dash'],
        ['附加层 Additional layers', '依赖、应用代码、配置，由 Dockerfile 指令定义', 'bx-a'],
        ['基础镜像 Base image', 'Ubuntu 这类发行版，或仓库里的现成镜像（本身也分层）', 'bx-a3']
      ];
      layers.forEach((L, i) => {
        const y = 10 + i * 62, w = 440 + i * 50;
        s += G.box(40, y, w, 54, L[0], [L[1]], { c: L[2], lh: 14 });
      });
      s += G.t(60, 210, '从 vLLM / SGLang 的官方基础镜像起步，通常比自己从零搭更稳。', { a: 'start', c: 't-acc t-sm t-b' });
      s += G.box(552, 10, 194, 170, '镜像里有什么', ['CUDA / cuDNN / 驱动版本', 'torch、transformers 等 Python 包', '推理引擎版本', 'ffmpeg 等系统包'], { c: 'bx', lh: 16 });
      s += G.box(16, 230, 236, 84, '轻装上阵', ['推理镜像动辄几个 GB', '只装严格必要的依赖', '→ 构建快、冷启动也快'], { c: 'bx-a', lh: 14 });
      s += G.box(262, 230, 236, 84, '钉死版本', ['每个依赖都写死确切版本', 'uv / poetry / pip 会在构建时报冲突', '→ 可重复构建，防破坏性变更'], { c: 'bx-a', lh: 14 });
      s += G.box(508, 230, 238, 84, '新模型发布时', ['常常只能用 nightly 或预发布版', '这些版本更容易有 bug', '→ 几天后要在稳定版上重建'], { c: 'bx-a2', lh: 14 });
      return G.svg(W, 326, s);
    },
    notes: [
      '<b>容器为什么轻</b>：它们共享宿主机的操作系统内核（这里的 kernel 指 Linux 内核，不是 CUDA kernel）。',
      '四个术语别混：<b>容器</b>（正在跑的隔离环境）、<b>镜像</b>（可执行的打包）、<b>Dockerfile</b>（人类可读、机器可解释的构建指令）、<b>镜像仓库</b>（集中存储分发的地方）。',
      '<b>NIM</b> 是 NVIDIA 为热门开源模型预构建的容器，分「多模型 NIM」和「单模型 NIM」。可以当起点、当参考架构、或者直接开箱即用；但<b>想要最大控制权，不如从一个不那么有主见的基础镜像自己搭</b>。'
    ]
  });

  D({
    id: 'autoscaling', chapter: 'ch7',
    titleCn: '自动扩缩：让资源贴着需求走', title: 'Autoscaling',
    sub: '目标是既不丢 SLA、也不为闲置 GPU 付钱。拖动滑块看五个参数怎么影响结果。',
    svg: '',
    mount(body, fig) {
      const st = { window: 60, delay: 120, concurrency: 16, min: 1 };
      function render() {
        const W = 760, H = 300, x0 = 50, y0 = 210, w = 660, hh = 170;
        let s = '';
        s += G.line(x0, y0, x0 + w, y0) + G.line(x0, y0, x0, y0 - hh);
        // 流量曲线
        const traffic = [];
        for (let i = 0; i <= 100; i++) {
          const t = i / 100;
          let v = 0.25 + 0.2 * Math.sin(t * 6.3);
          if (t > 0.35 && t < 0.6) v += 0.55 * Math.sin((t - 0.35) / 0.25 * 3.14);
          traffic.push(Math.max(0.05, v));
        }
        s += '<polyline points="' + traffic.map((v, i) => (x0 + i / 100 * w).toFixed(1) + ',' + (y0 - v * hh).toFixed(1)).join(' ') + '" class="ln-a2"/>';
        // 副本阶梯：按窗口平滑 + 缩容延迟
        const lagSteps = Math.round(st.window / 20);
        const downLag = Math.round(st.delay / 20);
        const reps = [];
        let cur = st.min;
        for (let i = 0; i <= 100; i++) {
          const need = Math.max(st.min, Math.ceil(traffic[Math.max(0, i - lagSteps)] * 100 / st.concurrency));
          if (need > cur) cur = need;
          else {
            const future = traffic.slice(Math.max(0, i - downLag), i + 1);
            const peak = Math.max.apply(null, future);
            const peakNeed = Math.max(st.min, Math.ceil(peak * 100 / st.concurrency));
            cur = Math.min(cur, peakNeed);
          }
          reps.push(cur);
        }
        const maxRep = Math.max.apply(null, reps) || 1;
        s += '<polyline points="' + reps.map((v, i) => (x0 + i / 100 * w).toFixed(1) + ',' + (y0 - v / maxRep * hh * 0.92).toFixed(1)).join(' ') + '" class="ln-a"/>';
        s += G.t(x0 + 6, 24, '—— 流量', { a: 'start', c: 't-acc2 t-xs t-b' });
        s += G.t(x0 + 70, 24, '—— 副本数（阶梯）', { a: 'start', c: 't-acc t-xs t-b' });
        s += G.t(x0 + w, y0 + 20, '时间 →', { a: 'end', c: 't-faint t-xs' });
        // 浪费与缺口
        let waste = 0, gap = 0;
        reps.forEach((r, i) => {
          const need = traffic[i] * 100 / st.concurrency;
          if (r > need) waste += r - need; else gap += need - r;
        });
        s += G.box(x0, y0 + 32, 210, 54, Math.round(waste) + ' 单位', ['闲置浪费（副本多于需要）'], { c: waste > 120 ? 'bx-bad' : 'bx', big: true, lh: 14 });
        s += G.box(x0 + 222, y0 + 32, 210, 54, Math.round(gap) + ' 单位', ['容量缺口（请求要排队）'], { c: gap > 20 ? 'bx-bad' : 'bx-ok', big: true, lh: 14 });
        s += G.box(x0 + 444, y0 + 32, 216, 54, '峰值 ' + maxRep + ' 副本', ['并发目标 ' + st.concurrency + ' / 副本'], { c: 'bx-a', big: true, lh: 14 });
        body.innerHTML = G.svg(W, H + 20, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('扩缩窗口', 20, 300, st.window, 20, v => v + ' s', v => { st.window = v; render(); }),
        IE.slider('缩容延迟', 0, 600, st.delay, 20, v => v + ' s', v => { st.delay = v; render(); }),
        IE.slider('并发目标', 4, 64, st.concurrency, 2, v => v + ' /副本', v => { st.concurrency = v; render(); }),
        IE.slider('最小副本', 0, 5, st.min, 1, v => v + '', v => { st.min = v; render(); })
      ]);
    },
    notes: [
      '<b>五个要配的参数</b>：最小副本、最大副本、扩缩窗口（用多长的滑动时间窗来判断）、缩容延迟（建议缩容后再等多久，以防又来尖峰）、并发目标（每个副本能同时处理多少请求）。',
      '<b>两种决策信号</b>：<b>利用率</b>（显存/算力占用）和<b>流量</b>（在处理的请求数）。两者并不总是一致——几个几十万 token 的未缓存请求造成的利用率，可能远高于大量命中缓存的小请求。<b>流量可以提前决策，利用率是滞后指标，两个一起用。</b>',
      '<b>把缩容延迟调长</b>：对尖峰流量更稳，但流量真的降下来后会白烧钱。这就是那个权衡。',
      '<b>并发目标要和副本的批量大小对上</b>：所有活跃副本都跑到最大并发 → 该扩容；足够多的副本在跑半空的批次 → 该缩容。'
    ]
  });

  D({
    id: 'batching-modes', chapter: 'ch7',
    titleCn: '三种批处理方式', title: 'Static vs dynamic vs continuous batching',
    sub: '批量大小是用延迟换吞吐。引擎默认的连续批处理把这个代价降到最小。',
    svg() {
      const W = 760;
      let s = '';
      const modes = [
        ['静态批处理 Static', '等批次装满才开始推理', '早到的请求要干等很久', 'bx-bad'],
        ['动态批处理 Dynamic', '装满或者超时，哪个先到算哪个', '稳住延迟，但仍有空等', 'bx-a2'],
        ['连续批处理 Continuous', '在 token 级别持续运行，有空位就换新请求进来', 'GPU 槽位始终满载，延迟代价最小', 'bx-ok']
      ];
      modes.forEach((m, i) => {
        const y = 10 + i * 104;
        s += G.box(16, y, 200, 86, m[0], [], { c: m[3] });
        s += G.t(230, y + 24, m[1], { a: 'start', c: 't-sm' });
        s += G.t(230, y + 46, m[2], { a: 'start', c: 't-dim t-xs' });
        // 小时间轴
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 8; c++) {
            let on;
            if (i === 0) on = c >= 3;
            else if (i === 1) on = c >= 2;
            else on = true;
            const newReq = i === 2 && r === 1 && c >= 4;
            s += G.r(520 + c * 28, y + 14 + r * 24, 24, 18, { c: on ? (newReq ? 'bx-a2' : 'bx-a') : 'bx-dash', r: 3 });
          }
        }
      });
      s += G.t(380, 326, '这在自动扩缩层面由「并发目标」控制，在副本层面由「批量大小」控制——两者必须对上。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 340, s);
    },
    notes: [
      'vLLM、SGLang、TensorRT-LLM 都实现了健壮的连续批处理（TensorRT-LLM 叫 in-flight batching），<b>在 token 级别批处理</b>。',
      '<b>要实测</b>：在多个批量大小下测性能，找到适合你的模型、实例、延迟目标和预算的那一个。'
    ]
  });

  D({
    id: 'cold-start', chapter: 'ch7',
    titleCn: '冷启动拆成四段，各自优化', title: 'Cold starts',
    sub: '冷启动越快，你才越敢缩容；缩不下去就只能长期超配。',
    svg() {
      const W = 760;
      let s = '';
      const steps = [
        ['GPU 获取', '把卡加进集群', ['主要取决于云厂商', '节点启动时间是合同里可谈的条款之一'], 220],
        ['镜像加载', '写到新实例上', ['要么让镜像更小，要么拿到更多带宽', '只装必要依赖 → 镜像小、构建快、冷启动快'], 160],
        ['权重加载', '几十到几百 GB', ['量化让权重更小、加载更快', '从同机房、物理靠近 GPU 的缓存走内网加载'], 240],
        ['引擎启动', '含编译时间', ['TensorRT-LLM / torch.compile 常要几分钟', '→ 缓存编译好的引擎（环境必须完全一致）'], 140]
      ];
      let x = 20;
      const total = steps.reduce((a, b) => a + b[3], 0);
      steps.forEach((st, i) => {
        const w = st[3] / total * 700;
        s += G.r(x, 40, w - 6, 56, { c: 'bx-a', r: 6 });
        s += G.t(x + w / 2 - 3, 64, st[0], { c: 't-sm t-b' });
        s += G.t(x + w / 2 - 3, 82, st[1], { c: 't-xs t-faint' });
        x += w;
      });
      s += G.t(20, 28, '冷启动＝从零到第一次成功响应', { a: 'start', c: 't-faint t-xs t-b' });
      steps.forEach((st, i) => {
        s += G.box(16, 112 + i * 54, 730, 46, st[0], st[2], { c: 'bx', lh: 14 });
      });
      s += G.t(380, 344, '小模型过去会把权重打进镜像；但现在模型动辄几百亿参数，权重远大于镜像，分开加载更好。', { c: 't-dim t-xs' });
      return G.svg(W, 358, s);
    },
    notes: [
      '<b>加载权重的两条路</b>：让它更小（量化顺带的好处）或者拿到更多带宽。要加载几千亿参数的模型，你需要<b>每秒 GB 级的带宽</b>——最好的办法是从同一数据中心内、物理上靠近 GPU 实例的缓存中走内网加载。',
      '从 Hugging Face 这类第三方拉，受制于对方的出口带宽；放自己的 S3 桶又有网络延迟和流量费。',
      '<b>缓存编译好的引擎能极大改善冷启动</b>，但缓存的引擎必须加载到 GPU 型号、CUDA 版本和软件依赖<b>完全一致</b>的环境里才能正常运行。',
      'vLLM 和 SGLang 启动很快；TensorRT-LLM 和用 PyTorch 优化过的模型有编译步骤，常要几分钟。'
    ]
  });

  D({
    id: 'routing-queue', chapter: 'ch7',
    titleCn: '路由、负载均衡与队列', title: 'Routing, load balancing, and queueing',
    sub: '路由器问「这个请求应该去哪」，负载均衡器问「这个请求可以去哪」。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(16, 100, 110, 56, '请求流', [], { c: 'bx' });
      s += G.box(146, 70, 150, 116, '路由器 Router', ['请求级别', '"应该去哪？"', '按序列长度 / 前缀 / LoRA'], { c: 'bx-a', lh: 15 });
      s += G.box(316, 70, 150, 116, '负载均衡器', ['系统级别', '"可以去哪？"', '把负载摊平'], { c: 'bx-a3', lh: 15 });
      s += G.a(130, 128, 142, 128) + G.a(300, 128, 312, 128);
      for (let i = 0; i < 3; i++) {
        s += G.box(506, 40 + i * 70, 160, 54, '副本 ' + (i + 1), [i === 0 ? 'KV 里有匹配前缀' : i === 1 ? '已加载所需 LoRA' : '空闲'], { c: i < 2 ? 'bx-a' : 'bx', lh: 13 });
        s += G.a(470, 128, 500, 67 + i * 70, { c: i === 0 ? 'ar-a' : 'ar-dash' });
      }
      s += G.box(146, 206, 320, 70, '队列 Queue', ['超出处理能力时暂存请求：先进先出，', '也可以做优先队列（如付费用户优先）'], { c: 'bx-a2', lh: 15 });
      s += G.a(226, 190, 226, 202, { c: 'ar-dash' });
      s += G.t(380, 300, '新副本一上线，就要立刻从队列里领到满额并发——否则请求还在傻等老副本。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 314, s);
    },
    notes: [
      '<b>平均分不等于均衡</b>：三个副本十二个请求，不能简单一人四个。大多数请求 100 个输入 token，突然来一个 10,000 token 的就会把简单系统打歪。',
      '<b>两种智能路由</b>：KV 缓存感知（送到已有匹配前缀的副本）和 LoRA 感知（送到已加载所需微调权重的副本）。信息来自推理引擎和 Dynamo 这类编排器。',
      '复杂系统里<b>不止一个路由器和一个负载均衡器</b>：路由贯穿整个栈，负载均衡器插在关键节点上维持全局稳定。'
    ]
  });

  D({
    id: 'multicloud-planes', chapter: 'ch7',
    titleCn: '多云容量管理：控制面与工作面', title: 'Multi-cloud capacity management',
    sub: '把不同云、不同区域的算力池当作可互换的资源——这才叫真正的多云，而不是一堆孤岛。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(260, 10, 240, 60, '控制面 Control plane', ['模型部署与全局调度决策', '接收实时事件流'], { c: 'bx-a', lh: 14 });
      const planes = [['AWS us-east', 'bx-a3'], ['CoreWeave eu', 'bx-a3'], ['GCP asia', 'bx-a3'], ['自建 / 隔离', 'bx']];
      planes.forEach((p, i) => {
        const x = 16 + i * 186;
        s += G.box(x, 120, 170, 86, '工作面', [p[0], '处理推理流量', '上报利用率与需求'], { c: p[1], lh: 14 });
        s += G.a(380, 72, x + 85, 116, { c: 'ar-dash' });
      });
      s += G.t(380, 226, '职责分离：控制面或任一工作面出问题，其他工作负载都不应受影响。', { c: 't-acc t-sm t-b' });
      const gains = [['容量', ['汇聚多家供给', 'GPU 更充足更灵活']], ['冗余', ['跨厂商分散', '抵御单点故障']],
                     ['延迟', ['跑在离终端用户', '更近的地方']], ['合规', ['满足数据主权等', '监管要求']]];
      gains.forEach((g, i) => {
        s += G.box(16 + (i % 4) * 186, 244, 170, 70, g[0], g[1], { c: 'bx', lh: 14 });
      });
      return G.svg(W, 328, s);
    },
    notes: [
      '<b>GPU 的三类来源</b>：hyperscaler（AWS/GCP，通常贵一些）、neocloud（CoreWeave、Nebius）、转售市场（如 SF Compute）。三种采购方式：<b>预留</b>（几百上千卡包月包年，有折扣）、<b>按需</b>（配额内随时开，单价高）、<b>竞价</b>（便宜但会在约定的通知期后被抢占，常常只有几分钟）。大规模推理通常是「预留打底 + 按需和竞价应付尖峰」的组合。',
      '<b>地理负载均衡的心算规则</b>：请求每跨一个时区约 5 ms。纽约到旧金山单程约 15 ms——在小得可怜的延迟预算面前，这不是小数。',
      '<b>GPU 一定会坏</b>：Llama 3 论文里，16,000 张 GPU 跑 54 天出现 419 次意外中断，主要是硬件故障——约每 5 万 GPU 小时一次。而一个 8 卡节点跑满一年就超过 7 万 GPU 小时。<b>要把硬件故障当作必然事件来设计。</b>GPU 健康是节点级问题：一张卡坏了，同节点其他卡往往随后也坏或需要下线维护。',
      '<b>两种高可用姿态</b>：active-active（多个区域同时服务真实流量，任一平面挂掉流量无缝继续）和 active-passive（热备集群闲置待命，主平面故障时切过去）。'
    ]
  });

  D({
    id: 'deploy-strategies', chapter: 'ch7',
    titleCn: '零停机部署：蓝绿 vs 金丝雀', title: 'Zero-downtime deployment',
    sub: '蓝绿要双份 GPU，对大规模推理太贵。金丝雀用更少的硬件拿到类似的好处。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 352, 150, '蓝绿 Blue-green', { tc: 't-acc3' });
      s += G.box(34, 40, 150, 50, '蓝（现网）', ['100 GPU'], { c: 'bx-a3' });
      s += G.box(196, 40, 150, 50, '绿（新版）', ['还要 100 GPU'], { c: 'bx-a3' });
      s += G.a(188, 106, 196, 106);
      s += G.t(190, 118, '绿就绪后，流量整体切过去；蓝留着随时回滚', { c: 't-faint t-xs' });
      s += G.t(190, 140, '问题：GPU 成本直接翻倍', { c: 't-bad t-xs t-b' });

      s += G.group(394, 8, 352, 150, '金丝雀 Canary', { tc: 't-ok' });
      [5, 25, 60, 100].forEach((p, i) => {
        const x = 414 + i * 82;
        s += G.r(x, 40, 70, 50, { c: 'bx-ok', r: 6 });
        s += G.t(x + 35, 62, p + '%', { c: 't-sm t-b' });
        s += G.t(x + 35, 78, '新版本', { c: 't-xs t-faint' });
        if (i < 3) s += G.a(x + 72, 65, x + 80, 65);
      });
      s += G.t(570, 118, '逐步放量，每一步都盯住指标，有问题立刻回退', { c: 't-faint t-xs' });
      s += G.t(570, 140, '配合自动扩缩，成本几乎不增加', { c: 't-ok t-xs t-b' });

      s += G.box(16, 176, 236, 96, '四步流程', ['① 构建新部署并准备好接流量', '② 放一小部分真实流量过去', '③ 监控；有问题就回退', '④ 边监控边加到 100%'], { c: 'bx-a', lh: 15 });
      s += G.box(262, 176, 236, 96, '三种测试方式', ['手动测试：脚本发合成流量', '负载测试：大流量验扩缩与稳定', '影子流量：复制真流量到测试部署'], { c: 'bx', lh: 15 });
      s += G.box(508, 176, 238, 96, '注意', ['新部署在无流量时会停在最小副本', '放量过程中要确保它有足够活跃副本', '否则用户会撞上排队造成的延迟尖峰'], { c: 'bx-a2', lh: 15 });
      return G.svg(W, 286, s);
    },
    notes: [
      '<b>为什么金丝雀在推理里更划算</b>：减少打到老部署的流量会让它自动缩容，所以总 GPU 数几乎不变。',
      '<b>测试本身很贵</b>：既花工程时间，也花 GPU。可以先用一小部分随机采样的影子流量，再跑一段更短的负载测试。',
      '测试时别忘了：<b>AI 产品的用量通常有明显的日周期和周周期。</b>'
    ]
  });

  D({
    id: 'cost-compare', chapter: 'ch7',
    titleCn: '按 token 付费 vs 自建：算总账', title: 'Cost estimation',
    sub: '别试图从 GPU 账单反推每 token 价格；把 API 的 token 价换算成总成本，再和自建比。',
    svg: '',
    mount(body, fig) {
      const st = { reqPerDay: 200000, isl: 2000, osl: 400, inPrice: 0.5, outPrice: 1.5, gpus: 8, gpuHour: 3.5, util: 55 };
      function render() {
        const W = 760, H = 250;
        const apiDaily = st.reqPerDay * (st.isl / 1e6 * st.inPrice + st.osl / 1e6 * st.outPrice);
        const dedicatedDaily = st.gpus * st.gpuHour * 24;
        const tokensPerDay = st.reqPerDay * (st.isl + st.osl);
        let s = '';
        const max = Math.max(apiDaily, dedicatedDaily, 1);
        const w = 560;
        s += G.t(60, 30, '每日成本对比', { a: 'start', c: 't-faint t-xs t-b' });
        s += G.r(60, 42, w * apiDaily / max, 44, { c: 'fill-a3', r: 5, style: 'opacity:.85' });
        s += G.t(70, 70, '按 token API：$' + apiDaily.toFixed(0), { a: 'start', c: 't-ink t-sm t-b' });
        s += G.r(60, 94, w * dedicatedDaily / max, 44, { c: 'fill-a', r: 5, style: 'opacity:.85' });
        s += G.t(70, 122, '自建 ' + st.gpus + ' 卡：$' + dedicatedDaily.toFixed(0) + '/天', { a: 'start', c: 't-ink t-sm t-b' });
        const cheaper = dedicatedDaily < apiDaily;
        s += G.box(60, 156, 220, 72, cheaper ? '自建更便宜' : '先用 API',
          [cheaper ? '每天省 $' + (apiDaily - dedicatedDaily).toFixed(0) : '每天贵 $' + (dedicatedDaily - apiDaily).toFixed(0)],
          { c: cheaper ? 'bx-ok' : 'bx-a2', big: true, lh: 14 });
        s += G.box(292, 156, 220, 72, (tokensPerDay / 1e6).toFixed(1) + 'M', ['每日 token 总量'], { c: 'bx', big: true });
        s += G.box(524, 156, 220, 72, '$' + (dedicatedDaily / (tokensPerDay / 1e6)).toFixed(2), ['自建的等效每百万 token 成本'], { c: 'bx-a', big: true, lh: 14 });
        s += G.t(380, 244, '别忘了把工程时间算进总拥有成本（TCO）。', { c: 't-faint t-xs' });
        body.innerHTML = G.svg(W, H + 10, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('日请求数', 10000, 2000000, st.reqPerDay, 10000, v => (v / 1000) + 'k', v => { st.reqPerDay = v; render(); }),
        IE.slider('输入长度', 200, 20000, st.isl, 200, v => v + ' tok', v => { st.isl = v; render(); }),
        IE.slider('输出长度', 50, 4000, st.osl, 50, v => v + ' tok', v => { st.osl = v; render(); }),
        IE.slider('GPU 数', 1, 64, st.gpus, 1, v => v + ' 卡', v => { st.gpus = v; render(); }),
        IE.slider('每卡时价', 1, 12, st.gpuHour, 0.5, v => '$' + v, v => { st.gpuHour = v; render(); })
      ]);
    },
    notes: [
      '<b>两种成本结构完全不同</b>：公共 API 是「每百万 token 单价 × 用量」的线性函数；自建之后，成本变成<b>批量大小、流量形态、序列长度</b>等多个变量的函数。这既是福气（你有了控制权）也是麻烦（估算变难）。',
      '<b>作者的建议</b>：把 token 价换算成总成本去和自建比，而不是反过来从 GPU 开销里倒推一个每 token 价格。',
      '<b>估算要用长时间窗口</b>，至少一周，把用量波动抹平。',
      '<b>别漏掉工程时间</b>：建设和维护推理系统的人力投入，要和 GPU 成本一起算进 TCO。'
    ]
  });

  D({
    id: 'observability', chapter: 'ch7',
    titleCn: '推理要监控什么', title: 'Inference observability',
    sub: '这些指标是互相关联的。只有放在一起看，你才知道「为什么」，而不只是「发生了什么」。',
    svg() {
      const W = 760;
      let s = '';
      const metrics = [
        ['总量 Total volume', '模型部署收到的请求数'],
        ['请求 / 响应大小', '正在处理的 ISL 与 OSL'],
        ['响应码', '2XX / 4XX / 5XX 的计数'],
        ['延迟', 'TTFT、TPS、端到端，按 P50 / P90 / P99'],
        ['副本数', '正在服务的实例数，以及正在启动的实例数'],
        ['利用率', 'CPU、主机内存、GPU、显存'],
        ['队列深度', '异步流量下排队等待的请求数']
      ];
      metrics.forEach((m, i) => {
        const x = 16 + (i % 2) * 372, y = 10 + Math.floor(i / 2) * 60;
        s += G.box(x, y, 356, 50, m[0], [m[1]], { c: 'bx-a', lh: 13 });
      });
      s += G.box(16, 250, 730, 56, '延迟尖峰可能来自请求量，也可能来自超长的输入序列——指标要一起看', [], { c: 'bx-a2' });
      s += G.t(380, 328, '不要把可观测性做成孤岛：深度集成 Grafana、Datadog、PagerDuty、Sentry 等现有工具。', { c: 't-acc t-sm t-b' });
      return G.svg(W, 342, s);
    },
    notes: [
      '<b>出问题时你需要信息</b>：服务器日志和展示推理服务变更的审计日志，都要实时可查。',
      '推理是关键业务，<b>就该像应用里其他关键组件一样被监控</b>——告警、日志、可观测性都建在合适的抽象层级上。'
    ]
  });

  D({
    id: 'client-protocols', chapter: 'ch7',
    titleCn: '客户端与协议：被忽略的那段延迟', title: 'Client code and protocols',
    sub: 'GPU 上的推理时间只是端到端延迟的一部分。TLS 握手就可能吃掉 10% 的预算。',
    svg() {
      const W = 760;
      let s = '';
      s += G.t(60, 26, '端到端延迟里，GPU 推理只占一段', { a: 'start', c: 't-faint t-xs t-b' });
      const segs = [['建立连接 / TLS 握手', 120, 'fill-a2'], ['网络往返', 90, 'fill-line'], ['排队 + 路由', 70, 'fill-a3'], ['GPU 推理', 300, 'fill-a'], ['回传与渲染', 80, 'fill-line']];
      const tot = segs.reduce((a, b) => a + b[1], 0);
      let x = 60;
      segs.forEach(sg => {
        const w = sg[1] / tot * 660;
        s += G.r(x, 36, w - 3, 46, { c: sg[2], r: 4, style: 'opacity:.8' });
        if (w > 90) s += G.t(x + w / 2, 64, sg[0], { c: 't-ink t-xs t-b' });
        x += w;
      });
      s += G.t(380, 100, '在 300 ms 的 P95 SLA 里，光 TLS 握手就至少 10% —— 复用会话能省下这笔。', { c: 't-acc2 t-xs' });
      const protos = [
        ['HTTP（含 SSE 流式）', '文本输出流式足够用；一问一答的场景合适', 'bx'],
        ['WebSocket', '双向流式，适合音频这类非结构化实时数据；不强制 schema；并发上限可配，满了要等', 'bx-a'],
        ['gRPC', '双向流式但面向结构化数据，必须遵循预定义 schema；省去解析负担，但多一层校验所以略慢', 'bx-a3'],
        ['异步任务', '"发了就不管"：立即确认，结果稍后回调到 webhook；时限按小时算而非分钟', 'bx-a2']
      ];
      protos.forEach((p, i) => {
        s += G.box(16, 120 + i * 58, 730, 50, p[0], [p[1]], { c: p[2], lh: 14 });
      });
      return G.svg(W, 366, s);
    },
    notes: [
      '<b>客户端标准是 OpenAI SDK</b>，兼容很多厂商；LangChain、Vercel AI SDK、LiteLLM、LlamaIndex 等也常作为客户端。',
      '<b>会话复用不是新点子</b>，OpenAI SDK 这类工具默默就做了。但你为非标准模态自己写客户端时，要记得遵循这些最佳实践。',
      '<b>异步推理适合吞吐导向的场景</b>：批量文档处理、语料嵌入。同步请求一般几分钟就超时，异步任务配上强健的服务端队列要稳健得多。'
    ]
  });

})(window.IE);
