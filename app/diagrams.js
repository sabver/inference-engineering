/* diagrams.js — SVG helpers + 全书地图 / Ch0 / Ch1 / Ch2 图解 */
(function (IE) {
  const esc = IE.esc;

  /* ---------------- 共享 defs（箭头）---------------- */
  (function injectDefs() {
    const d = document.createElement('div');
    d.id = 'ie-svg-defs';
    d.innerHTML =
      '<svg class="ie-svg" aria-hidden="true"><defs>' +
      ['ie-ar mk-ar', 'ie-ar-a mk-ar-a', 'ie-ar-a2 mk-ar-a2'].map(s => {
        const [id, cls] = s.split(' ');
        return '<marker id="' + id + '" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">' +
          '<path d="M 0 1 L 9 5 L 0 9 z" class="' + cls + '"/></marker>';
      }).join('') + '</defs></svg>';
    (document.body || document.documentElement).appendChild(d);
  })();

  /* ---------------- 原语 ---------------- */
  const G = {
    svg(w, h, inner) {
      return '<svg class="ie-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="xMidYMid meet">' + inner + '</svg>';
    },
    r(x, y, w, h, o) {
      o = o || {};
      return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (o.r == null ? 7 : o.r) +
        '" class="' + (o.c || 'bx') + '"' + (o.style ? ' style="' + o.style + '"' : '') + '/>';
    },
    t(x, y, s, o) {
      o = o || {};
      return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || 'middle') + '" class="' + (o.c || '') + '"' +
        (o.rot ? ' transform="rotate(' + o.rot + ' ' + x + ' ' + y + ')"' : '') + '>' + esc(s) + '</text>';
    },
    // 居中标题 + 若干副行的方块
    box(x, y, w, h, title, lines, o) {
      o = o || {};
      lines = lines || [];
      let s = G.r(x, y, w, h, { c: o.c || 'bx', r: o.r });
      const cx = x + w / 2;
      const titleSize = o.big ? 15 : 13;
      const lh = o.lh || 13;
      const total = (title ? titleSize : 0) + lines.length * lh;
      let ty = y + h / 2 - total / 2 + titleSize - 1;
      if (title) {
        s += G.t(cx, ty, title, { c: (o.tc || '') + ' t-b' + (o.big ? ' t-lg' : '') });
        ty += 2;
      }
      lines.forEach((ln, i) => {
        s += G.t(cx, ty + lh * (i + 1), ln, { c: (o.lc || 't-dim') + ' t-xs' });
      });
      return s;
    },
    a(x1, y1, x2, y2, o) {
      o = o || {};
      return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + (o.c || 'ar') + '"/>';
    },
    poly(points, o) {
      o = o || {};
      return '<polyline points="' + points.map(p => p.join(',')).join(' ') + '" class="' + (o.c || 'ar') + '"/>';
    },
    path(d, o) {
      o = o || {};
      return '<path d="' + d + '" class="' + (o.c || 'ln-a') + '"/>';
    },
    line(x1, y1, x2, y2, o) {
      o = o || {};
      return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + (o.c || 'ln') + '"/>';
    },
    circle(cx, cy, r, o) {
      o = o || {};
      return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" class="' + (o.c || 'fill-a') + '"/>';
    },
    // 带标题的分组虚线框
    group(x, y, w, h, label, o) {
      o = o || {};
      return G.r(x, y, w, h, { c: o.c || 'bx-dash', r: 10 }) +
        G.t(x + 10, y + 15, label, { a: 'start', c: (o.tc || 't-faint') + ' t-xs t-b' });
    }
  };
  IE.G = G;

  /* 简易滑块控件：返回 {el, value} */
  function slider(label, min, max, val, step, fmt, onchange) {
    const wrap = IE.h('label', {}, []);
    const input = IE.h('input', { type: 'range', min: min, max: max, value: val, step: step || 1 });
    const out = IE.h('span', { class: 'fig-readout', text: fmt(val) });
    wrap.appendChild(document.createTextNode(label));
    wrap.appendChild(input);
    wrap.appendChild(out);
    input.addEventListener('input', () => {
      out.textContent = fmt(+input.value);
      onchange(+input.value);
    });
    return wrap;
  }
  IE.slider = slider;
  function controls(body, figNode, children) {
    const bar = IE.h('div', { class: 'fig-controls' }, children);
    figNode.insertBefore(bar, body.nextSibling);
    return bar;
  }
  IE.figControls = controls;

  const D = IE.addDiagram;

  /* ======================================================================
     全书地图
     ====================================================================== */
  D({
    id: 'book-stack', chapter: 'ch0',
    titleCn: '推理栈全景：一本书的七层', title: 'The inference stack',
    sub: '一个请求自上而下穿过这些层。每一层都有自己的瓶颈，书里每一章对应其中一层或几层。',
    svg() {
      const layers = [
        ['应用层', 'Application', '模态、延迟预算、单位经济学', 'C1', 'bx-a3'],
        ['客户端与协议', 'Client & protocol', 'SSE / WebSocket / gRPC，客户端开销', 'C7', 'bx'],
        ['服务编排', 'Serving & scaling', '自动扩缩、路由、队列、冷启动', 'C7', 'bx'],
        ['推理引擎', 'Inference engine', 'vLLM / SGLang / TensorRT-LLM + 批处理、缓存、量化、投机', 'C4 C5', 'bx-a'],
        ['模型', 'Model', 'Transformer / MoE / 扩散模型；各种模态', 'C2 C6', 'bx-a'],
        ['内核与框架', 'Kernels & frameworks', 'CUDA、GEMM、FlashAttention、kernel fusion', 'C4', 'bx'],
        ['硬件与容量', 'Hardware & capacity', 'GPU、NVLink、节点、多云 GPU 供给', 'C3 C7', 'bx-a2']
      ];
      const W = 760, lh = 46, gap = 9, x = 92, w = 560;
      let s = '';
      layers.forEach((L, i) => {
        const y = 10 + i * (lh + gap);
        s += G.box(x, y, w, lh, L[0] + '  ·  ' + L[1], [L[2]], { c: L[4] });
        s += G.t(x - 12, y + lh / 2 + 4, L[3], { a: 'end', c: 't-mono t-xs t-acc' });
        if (i < layers.length - 1) s += G.a(x + w / 2 - 110, y + lh + 1, x + w / 2 - 110, y + lh + gap - 1, { c: 'ar-dash' });
      });
      const yb = 10 + layers.length * (lh + gap);
      s += G.t(x + w / 2, yb + 10, '越往下越贵、越难换；越往上改动越快。优化先从上面几层找，硬件通常是最后一招。', { c: 't-faint t-xs' });
      s += G.t(x - 12, 24, '章节', { a: 'end', c: 't-faint t-xs' });
      return G.svg(W, yb + 22, s);
    },
    notes: [
      '<b>读书顺序的逻辑</b>：先知道产品要什么（C1），再理解模型在算什么（C2），然后是算它的硬件（C3）和软件（C4），接着是让它更快的技术（C5），扩展到其他模态（C6），最后是把它稳定跑在生产里（C7）。',
      '<b>优化要从上往下找</b>：换个更小的模型、降低输出长度、复用前缀缓存，往往比换 GPU 更划算。'
    ]
  });

  D({
    id: 'request-journey', chapter: 'ch0',
    titleCn: '一个请求的一生与三个延迟指标', title: 'Request lifecycle & latency metrics',
    sub: '从用户点下回车到最后一个 token 落地，时间花在哪里，以及 TTFT / ITL / 端到端延迟分别量的是哪一段。',
    svg() {
      const W = 760;
      let s = '';
      const steps = [
        ['客户端', 'client', 56],
        ['队列', 'queue', 52],
        ['路由', 'routing', 52],
        ['分词', 'tokenize', 60],
        ['预填充', 'prefill', 72],
        ['解码循环', 'decode loop', 108],
        ['流式返回', 'stream out', 78]
      ];
      let x = 14;
      const y = 34, hh = 44;
      const centers = [];
      steps.forEach((st, i) => {
        const cls = st[1] === 'prefill' ? 'bx-a2' : st[1] === 'decode loop' ? 'bx-a' : 'bx';
        s += G.box(x, y, st[2], hh, st[0], [st[1]], { c: cls });
        centers.push(x + st[2] / 2);
        if (i < steps.length - 1) s += G.a(x + st[2] + 2, y + hh / 2, x + st[2] + 12, y + hh / 2);
        x += st[2] + 14;
      });
      const endX = x - 14;
      // token 流
      const ty = 108;
      s += G.t(14, ty - 6, '输出 token 流', { a: 'start', c: 't-faint t-xs' });
      for (let i = 0; i < 16; i++) {
        s += G.r(centers[5] - 40 + i * 20, ty, 15, 15, { c: i === 0 ? 'bx-a2' : 'bx-a', r: 3 });
      }
      // 指标跨度
      const m1 = ty + 40, m2 = ty + 66, m3 = ty + 92;
      s += G.a(14, m1, centers[5] - 28, m1, { c: 'ar-a2' }) + G.a(centers[5] - 28, m1, 14, m1, { c: 'ar-a2' });
      s += G.t((14 + centers[5] - 28) / 2, m1 - 6, 'TTFT  首 token 延迟', { c: 't-acc2 t-sm t-b' });
      s += G.a(centers[5] - 20, m2, centers[5], m2, { c: 'ar-a' }) + G.a(centers[5], m2, centers[5] - 20, m2, { c: 'ar-a' });
      s += G.t(centers[5] + 74, m2 - 6, 'ITL  token 间延迟 → 感知 TPS', { c: 't-acc t-sm t-b' });
      s += G.a(14, m3, endX, m3, { c: 'ar' }) + G.a(endX, m3, 14, m3, { c: 'ar' });
      s += G.t(W / 2 - 100, m3 - 6, '端到端延迟 E2E = TTFT + OSL × ITL + 客户端开销', { c: 't-dim t-sm' });
      s += G.t(14, 18, '一次请求', { a: 'start', c: 't-faint t-xs t-b' });
      return G.svg(W, m3 + 16, s);
    },
    notes: [
      '<b>TTFT</b> 由排队 + 路由 + prefill 决定；想降 TTFT，最有效的是<b>前缀缓存</b>（跳过重复 prefill）和缩短输入。',
      '<b>ITL</b> 由 decode 阶段的显存带宽决定；想降 ITL，用更小的权重精度（量化）、更少的层、或者投机解码一次吐多个 token。',
      '<b>2 ms 的 ITL ≈ 500 TPS</b>。用户感知的「打字速度」就是感知 TPS（perceived TPS）。',
      '工程上常犯的错：只盯平均值。要看 <b>P50 / P90 / P99</b>，P99 才代表最差那批用户的体验。'
    ]
  });

  /* ======================================================================
     Chapter 0 — Inference
     ====================================================================== */
  D({
    id: 'training-vs-inference', chapter: 'ch0',
    titleCn: '训练 vs 推理：两件完全不同的事', title: 'Training vs inference',
    sub: '训练是一次性的大工程，推理是永远在跑的生产系统。成本结构、硬件诉求、失败后果都不一样。',
    svg() {
      const W = 760;
      let s = '';
      const rows = [
        ['目标', '把权重学出来', '用权重服务请求'],
        ['运行方式', '离线、一次性、可重跑', '在线、7×24、不能停'],
        ['主要指标', '收敛速度、最终质量', '延迟 / 吞吐 / 成本 / 可用性'],
        ['硬件诉求', '大集群、高互联带宽', '单节点够用即可，更在意显存带宽'],
        ['失败代价', '重跑一次', '用户当场看到错误'],
        ['花钱方式', '一笔资本性支出', '随流量线性增长的运营成本']
      ];
      s += G.box(60, 10, 290, 34, '训练 Training', [], { c: 'bx-a3' });
      s += G.box(410, 10, 290, 34, '推理 Inference', [], { c: 'bx-a' });
      rows.forEach((r, i) => {
        const y = 56 + i * 36;
        s += G.t(52, y + 20, r[0], { a: 'end', c: 't-faint t-xs t-b' });
        s += G.box(60, y, 290, 30, '', [], { c: 'bx', r: 6 });
        s += G.t(205, y + 19, r[1], { c: 't-dim t-sm' });
        s += G.box(410, y, 290, 30, '', [], { c: 'bx', r: 6 });
        s += G.t(555, y + 19, r[2], { c: 't-sm' });
      });
      const yb = 56 + rows.length * 36 + 8;
      s += G.t(380, yb + 12, '这本书只讲右边那一列。', { c: 't-acc t-sm t-b' });
      return G.svg(W, yb + 24, s);
    },
    notes: [
      '推理的成本是<b>随用量线性增长</b>的，所以「每百万 token 多少钱」会直接决定产品的毛利。',
      '一个常见误区：训练用的 GPU 配置不一定适合推理。推理更看重<b>显存带宽</b>和单请求延迟，而不是 all-to-all 互联。'
    ]
  });

  D({
    id: 'online-offline', chapter: 'ch0',
    titleCn: '在线推理 vs 离线推理', title: 'Online vs offline inference',
    sub: '同一个模型，这两种用法的优化方向几乎是相反的。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 358, 196, '在线 Online · 实时', { tc: 't-acc' });
      s += G.box(34, 36, 318, 38, '目标：守住延迟预算', ['用户在等，TTFT 和 ITL 是硬指标'], { c: 'bx-a' });
      s += G.box(34, 82, 318, 38, '手段', ['小批量、前缀缓存、投机解码、TP 降延迟'], { c: 'bx' });
      s += G.box(34, 128, 318, 38, '代价', ['为了尖峰流量留出余量，GPU 利用率低'], { c: 'bx' });
      s += G.t(193, 190, '聊天、代码补全、语音、Agent', { c: 't-faint t-xs' });

      s += G.group(388, 8, 358, 196, '离线 Offline · 批处理', { tc: 't-acc2' });
      s += G.box(408, 36, 318, 38, '目标：把每 token 成本压到最低', ['没人等结果，吞吐和利用率优先'], { c: 'bx-a2' });
      s += G.box(408, 82, 318, 38, '手段', ['大批量、队列堆满、按便宜容量调度'], { c: 'bx' });
      s += G.box(408, 128, 318, 38, '代价', ['单条请求可能等很久'], { c: 'bx' });
      s += G.t(567, 190, '数据清洗、批量打标、文档向量化、评测', { c: 't-faint t-xs' });
      return G.svg(W, 212, s);
    },
    notes: [
      '一句话判断：<b>有人在等结果吗？</b>有，就按在线优化；没有，就把批量开到硬件吃满。',
      '很多团队把离线任务塞进在线服务里跑，结果尖峰时把延迟 SLA 拖崩了——这类工作应该用独立的离线队列和独立扩缩的副本。'
    ]
  });

  D({
    id: 'tradeoff-triangle', chapter: 'ch0',
    titleCn: '推理工程的三角权衡', title: 'The latency / throughput / cost triangle',
    sub: '质量、延迟、成本三者里，你最多同时抓紧两个。几乎所有优化技术都是在这个三角里换位置。',
    svg() {
      const W = 760, H = 300;
      let s = '';
      const A = [380, 30], B = [160, 240], C = [600, 240];
      s += '<polygon points="' + [A, B, C].map(p => p.join(',')).join(' ') + '" class="bx-dash"/>';
      s += G.box(A[0] - 92, A[1] - 16, 184, 40, '质量 Quality', ['基准分、评测集、人类偏好'], { c: 'bx-a3' });
      s += G.box(B[0] - 100, B[1] - 6, 200, 40, '延迟 Latency', ['TTFT / ITL / P99'], { c: 'bx-a' });
      s += G.box(C[0] - 100, C[1] - 6, 200, 40, '成本 Cost', ['$ / 百万 token'], { c: 'bx-a2' });
      const mid = [[270, 140, '量化 · 蒸馏 · 小模型'], [490, 140, '大批量 · 高利用率'], [380, 236, '投机解码 · 前缀缓存']];
      mid.forEach(m => { s += G.t(m[0], m[1], m[2], { c: 't-faint t-xs' }); });
      s += G.t(380, 170, '你站在这里', { c: 't-acc t-sm t-b' });
      s += G.circle(380, 150, 5, { c: 'fill-a' });
      s += G.t(380, 288, '少数技术（如前缀缓存、投机解码、kernel fusion）能同时改善两个角——优先做这些。', { c: 't-dim t-xs' });
      return G.svg(W, H, s);
    },
    notes: [
      '<b>纯取舍</b>：加大批量 → 吞吐↑成本↓，但每用户延迟↑。量化 → 速度↑成本↓，但质量可能↓。',
      '<b>免费的午餐</b>（接近帕累托改进）：前缀缓存、连续批处理、kernel fusion、投机解码——它们减少的是浪费，而不是在三角里挪位置。'
    ]
  });

  /* ======================================================================
     Chapter 1 — Prerequisites
     ====================================================================== */
  D({
    id: 'latency-percentiles', chapter: 'ch1',
    titleCn: '为什么要看 P99 而不是平均值', title: 'Latency percentiles',
    sub: '真实流量的延迟分布是长尾的。平均值会把最差的那批用户藏起来。',
    svg() {
      const W = 760, H = 270, x0 = 60, y0 = 210, w = 640, hh = 170;
      let s = '';
      s += G.line(x0, y0, x0 + w, y0) + G.line(x0, y0, x0, y0 - hh);
      // 对数正态形状的分布
      const pts = [];
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        const v = Math.exp(-Math.pow(Math.log(t * 7 + 0.35) - 0.05, 2) / 0.42);
        pts.push([x0 + t * w, y0 - v * hh * 0.92]);
      }
      s += '<polyline points="' + pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ') + '" class="ln-a"/>';
      const marks = [[0.22, 'P50', 't-acc', '320 ms'], [0.46, 'P90', 't-acc2', '610 ms'], [0.58, 'P95', 't-acc2', '780 ms'], [0.78, 'P99', 't-bad', '1.9 s']];
      marks.forEach(m => {
        const xx = x0 + m[0] * w;
        s += G.line(xx, y0, xx, y0 - hh * 0.95, { c: 'ln-dash' });
        s += G.t(xx, y0 - hh - 4, m[1], { c: m[2] + ' t-sm t-b' });
        s += G.t(xx, y0 + 16, m[3], { c: m[2] + ' t-mono t-xs' });
      });
      const avg = x0 + 0.3 * w;
      s += G.line(avg, y0, avg, y0 - hh * 0.5, { c: 'ln-bad' });
      s += G.t(avg + 46, y0 - hh * 0.5 - 6, '平均值 ≈ 430 ms（骗人的）', { c: 't-bad t-xs' });
      s += G.t(x0 + w, y0 + 32, '请求延迟 →', { a: 'end', c: 't-faint t-xs' });
      s += G.t(x0 - 8, y0 - hh + 10, '请求数', { a: 'end', c: 't-faint t-xs' });
      s += G.t(x0 + w * 0.88, y0 - 30, '长尾：排队、冷启动、\n抢占、缓存未命中', { c: 't-faint t-xs' });
      return G.svg(W, H, s);
    },
    notes: [
      '<b>P99 = 1% 的请求比这个还慢</b>。在 Agent 场景里一次任务要串十几次推理，P99 会被放大成用户必然遇到的体验。',
      '长尾通常来自四个地方：<b>排队</b>、<b>冷启动</b>、<b>前缀缓存未命中</b>、<b>长输入挤占了批次</b>。',
      'SLA 是对外承诺，SLO 是内部目标；SLO 要定得比 SLA 更严，才有余量。'
    ]
  });

  D({
    id: 'metric-anatomy', chapter: 'ch1',
    titleCn: '把延迟指标拆开算一遍', title: 'End-to-end latency math',
    sub: '拖动滑块看哪个参数真正决定了用户等待时间。',
    svg: '',
    mount(body, fig) {
      const st = { isl: 2000, osl: 300, ttft: 350, itl: 12, client: 40 };
      function render() {
        const e2e = st.ttft + st.osl * st.itl + st.client;
        const tps = Math.round(1000 / st.itl);
        const W = 760, H = 206;
        let s = '';
        const total = e2e;
        const bars = [
          ['排队 + prefill → TTFT', st.ttft, 'fill-a2'],
          ['解码 OSL × ITL', st.osl * st.itl, 'fill-a'],
          ['客户端开销', st.client, 'fill-line']
        ];
        let x = 60;
        const y = 44, bh = 46, w = 640;
        bars.forEach(b => {
          const bw = Math.max(2, b[1] / total * w);
          s += G.r(x, y, bw, bh, { c: b[2], r: 4, style: 'opacity:.85' });
          if (bw > 70) {
            s += G.t(x + bw / 2, y + 20, b[0], { c: 't-ink t-xs t-b' });
            s += G.t(x + bw / 2, y + 36, Math.round(b[1]) + ' ms', { c: 't-ink t-mono t-xs' });
          }
          x += bw;
        });
        s += G.t(60, 30, '一次请求的时间构成', { a: 'start', c: 't-faint t-xs t-b' });
        s += G.t(700, 30, Math.round(total) + ' ms 端到端', { a: 'end', c: 't-acc t-mono t-sm t-b' });
        const cards = [
          ['感知 TPS', tps + ' tok/s', '1000 / ITL'],
          ['首 token', st.ttft + ' ms', 'TTFT'],
          ['解码占比', Math.round(st.osl * st.itl / total * 100) + '%', '输出越长，ITL 越重要'],
          ['总 token', (st.isl + st.osl) + '', 'ISL ' + st.isl + ' + OSL ' + st.osl]
        ];
        cards.forEach((c, i) => {
          const cx = 60 + i * 162;
          s += G.box(cx, 120, 152, 60, c[1], [c[0], c[2]], { c: 'bx', big: true, lh: 14 });
        });
        body.innerHTML = G.svg(W, H, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('ISL 输入长度', 100, 100000, st.isl, 100, v => v + ' tok', v => { st.isl = v; st.ttft = Math.round(80 + v * 0.00135 * 100) ; render(); }),
        IE.slider('OSL 输出长度', 20, 4000, st.osl, 20, v => v + ' tok', v => { st.osl = v; render(); }),
        IE.slider('ITL', 2, 60, st.itl, 1, v => v + ' ms', v => { st.itl = v; render(); })
      ]);
    },
    notes: [
      '<b>E2E = TTFT + OSL × ITL + 客户端开销</b>。这个公式是全书所有优化的记分板。',
      '输入很长时（RAG、长上下文 Agent），<b>TTFT 主导</b>，优化重点是前缀缓存和 chunked prefill。',
      '输出很长时（推理模型、长文生成），<b>解码主导</b>，优化重点是量化、投机解码、张量并行。',
      '把 ISL 拉到 100k 看看：prefill 的时间会把 TTFT 彻底变成瓶颈。'
    ]
  });

  D({
    id: 'model-selection', chapter: 'ch1',
    titleCn: '模型选型的决策链', title: 'Model selection',
    sub: '先用最强的模型验证产品，再往小、往便宜的方向挪——而不是反过来。',
    svg() {
      const W = 760;
      let s = '';
      const steps = [
        ['① 定义评测集', 'Evals', '用你自己的真实任务，而不是公开榜单', 'bx-a3'],
        ['② 选基线模型', 'Baseline', '先用够强的模型证明产品做得通', 'bx'],
        ['③ 能否换小模型', 'Smaller', '同样的评测分，参数少一个量级就意味着成本降一个量级', 'bx'],
        ['④ 微调', 'Fine-tuning', '给小模型补上领域知识与输出格式', 'bx-a'],
        ['⑤ 蒸馏', 'Distillation', '让小学生模型学大老师模型的概率分布', 'bx-a'],
        ['⑥ 定模型，再谈优化', 'Lock & optimize', '模型定了，才轮到量化 / 投机 / 缓存', 'bx-a2']
      ];
      const x = 40, w = 680, hh = 42, gap = 10;
      steps.forEach((st, i) => {
        const y = 10 + i * (hh + gap);
        s += G.box(x, y, w, hh, st[0] + '   ' + st[1], [st[2]], { c: st[3] });
        if (i < steps.length - 1) s += G.a(x + 70, y + hh + 1, x + 70, y + hh + gap - 1, { c: 'ar-dash' });
      });
      const yb = 10 + steps.length * (hh + gap);
      s += G.t(380, yb + 10, 'Goodhart 定律：一旦某个指标变成目标，它就不再是个好指标。评测集要跟着产品一起演进。', { c: 't-faint t-xs' });
      return G.svg(W, yb + 22, s);
    },
    notes: [
      '顺序很重要：<b>先质量，后速度</b>。在一个达不到质量门槛的模型上做性能优化是纯浪费。',
      '<b>蒸馏</b>不只是拿老师的输出做训练数据，而是学它的<b>概率分布</b>，这样小模型才能保留更多行为。',
      '开源模型 vs 闭源模型的真正差别不在分数，而在于你能不能<b>自己部署、自己量化、自己控成本和数据</b>。'
    ]
  });

  D({
    id: 'app-constraints', chapter: 'ch1',
    titleCn: 'AI-native 应用的四个约束', title: 'App constraints drive inference choices',
    sub: '推理方案不是技术选型题，而是被产品形态反推出来的。',
    svg() {
      const W = 760;
      let s = '';
      const items = [
        ['模态 Modality', '文本 / 图像 / 语音 / 视频', '决定模型结构与瓶颈类型'],
        ['延迟预算 Latency budget', '语音 < 300 ms；批处理可以几分钟', '决定能不能用大批量'],
        ['单位经济学 Unit economics', '每次调用能花多少钱', '决定模型大小与量化策略'],
        ['使用模式 Usage patterns', '尖峰 / 平稳 / 稀疏', '决定扩缩容与是否 scale to zero']
      ];
      items.forEach((it, i) => {
        const x = 20 + (i % 2) * 372, y = 12 + Math.floor(i / 2) * 98;
        s += G.box(x, y, 348, 82, it[0], [it[1], '→ ' + it[2]], { c: i % 2 ? 'bx-a2' : 'bx-a', lh: 15 });
      });
      s += G.box(200, 212, 360, 44, '这四条先定下来，推理方案基本就被确定了', [], { c: 'bx-a3' });
      return G.svg(W, 268, s);
    },
    notes: [
      '典型对照：<b>消费级</b>产品流量尖峰大、对成本敏感、需要 scale to zero；<b>B2B</b> 流量平稳、更在意 P99 和合规（数据主权）。',
      '延迟预算要拆到端到端：语音对话里，ASR + LLM + TTS 三段要一起塞进 300 ms 级别的预算。'
    ]
  });

  /* ======================================================================
     Chapter 2 — Models
     ====================================================================== */
  D({
    id: 'nn-basics', chapter: 'ch2',
    titleCn: '神经网络只有两种零件', title: 'Linear layers + activation functions',
    sub: '线性层做矩阵乘法，激活函数提供非线性——没有后者，多少层都会塌缩成一个矩阵乘。',
    svg() {
      const W = 760;
      let s = '';
      const y = 46, hh = 56;
      const seq = [
        ['输入 x', 'Input', 'bx'],
        ['线性层', 'W·x + b  (matmul)', 'bx-a'],
        ['激活函数', 'ReLU / GELU / SiLU', 'bx-a2'],
        ['线性层', 'W·x + b  (matmul)', 'bx-a'],
        ['激活函数', 'nonlinearity', 'bx-a2'],
        ['输出', 'Output', 'bx']
      ];
      let x = 20;
      seq.forEach((n, i) => {
        const w = i === 0 || i === seq.length - 1 ? 92 : 128;
        s += G.box(x, y, w, hh, n[0], [n[1]], { c: n[2] });
        if (i < seq.length - 1) s += G.a(x + w + 2, y + hh / 2, x + w + 14, y + hh / 2);
        x += w + 16;
      });
      s += G.t(20, 28, '前向传播 forward pass', { a: 'start', c: 't-faint t-xs t-b' });
      s += G.r(148, 124, 464, 34, { c: 'bx-dash' });
      s += G.t(380, 145, '去掉激活函数：W₂(W₁x) = (W₂W₁)x —— 两层退化成一层', { c: 't-bad t-sm' });
      s += G.t(380, 182, '推理的绝大部分算力都花在这些 matmul（GEMM）上，所以 Tensor Core 才是最重要的计算单元。', { c: 't-dim t-xs' });
      return G.svg(W, 198, s);
    },
    notes: [
      '<b>matmul = GEMM</b>（general matrix-matrix multiplication）是推理里最关键的那个操作，BLAS 库和 Tensor Core 都是为它准备的。',
      '激活函数是<b>逐元素</b>操作，算力需求很小但要读写整个张量——所以它是 kernel fusion 的首选目标。'
    ]
  });

  D({
    id: 'transformer-block', chapter: 'ch2',
    titleCn: 'Transformer block 里有什么', title: 'Inside a transformer block',
    sub: 'LLM 就是把这个 block 叠几十到上百层，再加上 embedding 和最后的 LM head。',
    svg() {
      const W = 760;
      let s = '';
      // 左：整体结构
      s += G.group(14, 8, 240, 300, 'LLM 整体 / Model', { tc: 't-acc3' });
      const stack = [['Tokenizer → Embedding', 'bx'], ['Transformer block × N', 'bx-a'], ['LM Head → logits', 'bx'], ['Sampling → token', 'bx-a2']];
      stack.forEach((n, i) => {
        const y = 40 + i * 62;
        s += G.box(34, y, 200, 46, n[0], [], { c: n[1] });
        if (i < stack.length - 1) s += G.a(134, y + 47, 134, y + 60);
      });
      // 右：block 内部
      s += G.group(274, 8, 472, 300, '一层 block 内部', { tc: 't-acc' });
      const inner = [
        ['LayerNorm', '归一化', 'bx'],
        ['Attention (Q/K/V + softmax)', '让 token 看见前面的 token · 读写 KV cache', 'bx-a'],
        ['残差连接 Residual', '+ 输入', 'bx-dash'],
        ['LayerNorm', '归一化', 'bx'],
        ['MLP / FFN（或 MoE 路由）', '大部分权重和算力在这里', 'bx-a2'],
        ['残差连接 Residual', '+ 输入', 'bx-dash']
      ];
      inner.forEach((n, i) => {
        const y = 36 + i * 45;
        s += G.box(294, y, 432, 36, n[0], [n[1]], { c: n[2], lh: 12 });
        if (i < inner.length - 1) s += G.a(510, y + 37, 510, y + 43, { c: 'ar-dash' });
      });
      s += G.a(238, 110, 290, 110, { c: 'ar-a' });
      return G.svg(W, 316, s);
    },
    notes: [
      '参数量的大头在 <b>MLP/FFN</b>，但推理的麻烦事大多在 <b>attention</b>（KV cache 占显存、长上下文变慢）。',
      'MoE 模型把 MLP 换成一堆稀疏专家 + 一个路由器：<b>总参数很大，但每个 token 只激活一小部分</b>。',
      '每生成一个 token，都要把<b>全部激活的权重</b>从显存读一遍——这就是 decode 阶段受显存带宽限制的根本原因。'
    ]
  });

  D({
    id: 'attention-kv', chapter: 'ch2',
    titleCn: 'Attention 与 KV cache：从 O(n²) 到 O(n)', title: 'Attention and the KV cache',
    sub: '每个新 token 都要和前面所有 token 算一遍关系。把 K/V 缓存下来，就不用每步重算整段历史。',
    svg() {
      const W = 760;
      let s = '';
      // 左：Q/K/V
      s += G.group(14, 8, 352, 250, 'Attention 一步在算什么', { tc: 't-acc' });
      s += G.box(34, 40, 96, 40, 'Q', ['当前 token'], { c: 'bx-a' });
      s += G.box(140, 40, 96, 40, 'K', ['历史的键'], { c: 'bx-a3' });
      s += G.box(246, 40, 96, 40, 'V', ['历史的值'], { c: 'bx-a3' });
      s += G.box(88, 104, 200, 36, 'Q · Kᵀ → scores', [], { c: 'bx' });
      s += G.box(88, 150, 200, 36, 'softmax → 权重', [], { c: 'bx' });
      s += G.box(88, 196, 200, 36, '权重 · V → 输出', [], { c: 'bx-a2' });
      s += G.a(82, 82, 150, 102) + G.a(188, 82, 188, 102) + G.a(294, 170, 292, 212, { c: 'ar-dash' });
      s += G.a(188, 141, 188, 148) + G.a(188, 187, 188, 194);
      // 右：KV cache
      s += G.group(386, 8, 360, 250, 'KV cache 的作用', { tc: 't-acc2' });
      s += G.t(406, 38, '不缓存：每生成一个 token 都重算整段', { a: 'start', c: 't-bad t-xs' });
      for (let step = 0; step < 4; step++) {
        for (let i = 0; i <= step; i++) {
          s += G.r(410 + i * 15, 46 + step * 17, 12, 12, { c: 'bx-bad', r: 2 });
        }
        s += G.t(500, 56 + step * 17, (step + 1) + ' 次计算', { a: 'start', c: 't-faint t-xs' });
      }
      s += G.t(406, 140, '缓存 K/V：每步只算新 token 的那一列', { a: 'start', c: 't-ok t-xs' });
      for (let step = 0; step < 4; step++) {
        for (let i = 0; i <= step; i++) {
          s += G.r(410 + i * 15, 148 + step * 17, 12, 12, { c: i === step ? 'bx-ok' : 'bx', r: 2 });
        }
        s += G.t(500, 158 + step * 17, '1 次计算 + 读缓存', { a: 'start', c: 't-faint t-xs' });
      }
      s += G.t(566, 232, '代价：KV cache 要占显存，而且随 batch × 上下文线性增长', { a: 'end', c: 't-dim t-xs' });
      return G.svg(W, 266, s);
    },
    notes: [
      'KV cache 把注意力从<b>二次时间</b>变成<b>线性时间</b>，代价是把时间换成了<b>显存</b>。',
      '于是出现了一整套围绕 KV cache 的技术：<b>PagedAttention</b>（分页存放，减少碎片）、<b>前缀缓存</b>（跨请求复用）、<b>KV 卸载</b>（放到主机内存或 SSD）。',
      '<b>FlashAttention</b> 优化的是另一件事：把注意力算子的中间结果留在片上 SRAM 里，少读写 HBM。'
    ]
  });

  D({
    id: 'prefill-decode', chapter: 'ch2',
    titleCn: 'Prefill 与 Decode：一个算力饱和，一个带宽饥饿', title: 'Prefill vs decode',
    sub: '自回归生成天生分成两段，它们的瓶颈完全不同——这是整本书最重要的一张图。',
    svg() {
      const W = 760;
      let s = '';
      s += G.group(14, 8, 352, 268, 'Prefill 预填充', { tc: 't-acc2' });
      s += G.box(34, 38, 312, 44, '一次性处理整个输入序列', ['所有输入 token 可以并行算'], { c: 'bx-a2' });
      let row = '';
      for (let i = 0; i < 12; i++) row += G.r(40 + i * 25, 96, 20, 20, { c: 'bx-a2', r: 3 });
      s += row;
      s += G.t(190, 134, '↓ 一次前向传播，全部并行', { c: 't-faint t-xs' });
      s += G.box(34, 146, 312, 40, '产出：KV cache + 第一个 token', [], { c: 'bx' });
      s += G.box(34, 194, 312, 64, '瓶颈：算力（compute bound）', ['算术强度高 → Tensor Core 吃满', '优化：更高算力的 GPU、FP8/FP4、chunked prefill'], { c: 'bx', lh: 14 });

      s += G.group(386, 8, 360, 268, 'Decode 解码', { tc: 't-acc' });
      s += G.box(406, 38, 320, 44, '一个 token 一次前向传播', ['每步都依赖上一步的输出，无法并行'], { c: 'bx-a' });
      for (let i = 0; i < 6; i++) {
        s += G.r(410 + i * 52, 96, 20, 20, { c: 'bx-a', r: 3 });
        if (i < 5) s += G.a(432 + i * 52, 106, 458 + i * 52, 106);
      }
      s += G.t(566, 134, '↓ 每步都要把权重整个读一遍', { c: 't-faint t-xs' });
      s += G.box(406, 146, 320, 40, '产出：一个 token，然后再来一次', [], { c: 'bx' });
      s += G.box(406, 194, 320, 64, '瓶颈：显存带宽（memory bound）', ['算术强度极低 → Tensor Core 大量闲置', '优化：量化、投机解码、张量并行、大批量'], { c: 'bx', lh: 14 });
      return G.svg(W, 284, s);
    },
    notes: [
      '一句话记住：<b>prefill 受算力限制，decode 受显存带宽限制</b>。所以同一个优化手段对两段的效果常常相反。',
      '批处理之所以有用，是因为 decode 时 GPU 本来就在等显存——顺手多算几条请求几乎不额外花时间。',
      '两段争抢同一块 GPU 会互相拖慢：长输入的 prefill 会卡住别人的 decode。解法是 <b>chunked prefill</b>，或者干脆 <b>disaggregation</b>（把两段拆到不同 GPU 上）。'
    ]
  });

  D({
    id: 'moe', chapter: 'ch2',
    titleCn: 'MoE：总参数很大，每次只用一小部分', title: 'Mixture of Experts',
    sub: '路由器为每个 token 挑几个专家。显存要装下全部专家，但算力只付激活那几个的账。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(30, 110, 110, 52, 'token', ['进入这一层'], { c: 'bx' });
      s += G.box(170, 104, 110, 64, 'Router', ['打分 + top-k'], { c: 'bx-a2' });
      s += G.a(142, 136, 168, 136);
      const n = 8, chosen = [1, 4];
      for (let i = 0; i < n; i++) {
        const y = 14 + i * 32;
        const on = chosen.indexOf(i) >= 0;
        s += G.box(330, y, 160, 26, 'Expert ' + (i + 1), [], { c: on ? 'bx-a' : 'bx', r: 5 });
        s += G.a(282, 136, 326, y + 13, { c: on ? 'ar-a' : 'ar-dash' });
        if (on) s += G.t(500, y + 18, '激活', { a: 'start', c: 't-acc t-xs t-mono' });
      }
      s += G.box(560, 104, 180, 64, '加权求和 → 输出', ['只有被选中的专家参与计算'], { c: 'bx-a' });
      chosen.forEach(i => { s += G.a(492, 14 + i * 32 + 13, 556, 136, { c: 'ar-a' }); });
      s += G.box(30, 196, 250, 70, '显存：装全部专家', ['例：总参数 400B 全部要进 VRAM', '→ 需要多卡 / 专家并行'], { c: 'bx-a3', lh: 14 });
      s += G.box(300, 196, 250, 70, '算力：只算 top-k', ['例：每 token 激活约 30B', '→ 算得快，像小模型'], { c: 'bx-a', lh: 14 });
      s += G.box(570, 196, 170, 70, '新瓶颈', ['专家之间的通信', '与负载不均衡'], { c: 'bx-a2', lh: 14 });
      return G.svg(W, 280, s);
    },
    notes: [
      'MoE 的交易是：<b>用显存换算力</b>。所以它特别适合有很多卡、追求吞吐的部署，而不适合单卡小显存。',
      '对应的并行策略是 <b>专家并行（EP）</b>：每张卡放若干个完整专家，卡间通信量比张量并行小得多。',
      '麻烦在于<b>热门专家</b>会被打爆（负载不均），所以 MoE 的服务要考虑专家级别的负载均衡。'
    ]
  });

  D({
    id: 'diffusion-pipeline', chapter: 'ch2',
    titleCn: '图像生成是一条流水线，不是一个模型', title: 'Image generation pipeline',
    sub: '文本编码器 → 迭代去噪 → VAE 解码。耗时几乎全在中间那个循环里。',
    svg() {
      const W = 760;
      let s = '';
      s += G.box(14, 60, 136, 60, '文本编码器', ['CLIP 或 LLM', '把提示词变成条件'], { c: 'bx-a3', lh: 13 });
      s += G.a(152, 90, 174, 90);
      s += G.group(176, 20, 380, 140, '迭代去噪 Denoising loop（在潜空间里）', { tc: 't-acc' });
      for (let i = 0; i < 5; i++) {
        const x = 196 + i * 72;
        s += G.r(x, 70, 54, 44, { c: i < 4 ? 'bx-a' : 'bx-a2', r: 6 });
        s += G.t(x + 27, 88, 'step', { c: 't-xs' });
        s += G.t(x + 27, 102, i < 4 ? String(i + 1) : 'N', { c: 't-mono t-xs t-acc' });
        if (i < 4) s += G.a(x + 56, 92, x + 70, 92);
      }
      s += G.t(366, 136, '每一步都是一次完整的模型前向传播 → 算力密集', { c: 't-faint t-xs' });
      s += G.t(366, 56, '交叉注意力把文本条件注入每一步', { c: 't-faint t-xs' });
      s += G.a(558, 90, 580, 90);
      s += G.box(582, 60, 164, 60, 'VAE 解码器', ['潜空间 → 像素', '128×128 → 1024×1024'], { c: 'bx-a2', lh: 13 });
      s += G.box(14, 182, 236, 56, '延迟 ≈ 步数 × 每步耗时', ['所以「少步模型」是最直接的加速'], { c: 'bx', lh: 14 });
      s += G.box(262, 182, 236, 56, 'Classifier-free guidance', ['每步要算有条件 + 无条件两遍', '引导强度越高越贴提示词'], { c: 'bx', lh: 14 });
      s += G.box(510, 182, 236, 56, '视频生成 = 加一个时间维', ['潜空间爆炸 → 需要上下文并行'], { c: 'bx', lh: 14 });
      return G.svg(W, 252, s);
    },
    notes: [
      '和 LLM 最大的区别：图像生成<b>没有自回归的 decode 阶段</b>，整个过程都是算力密集的，所以它吃的是 FLOPS 而不是显存带宽。',
      '<b>少步模型</b>（8 步以内）能快 80–90%，代价是细节质量下降——实时场景常用。',
      'SDXL 那套「基础模型 + refiner + CLIP」的结构，现代管线仍在沿用，只是每个部件都更大更强了。'
    ]
  });

  D({
    id: 'roofline', chapter: 'ch2',
    titleCn: 'Roofline：判断该优化带宽还是算力', title: 'The roofline model',
    sub: '把算子的「算术强度」和 GPU 的「ops:byte 比」一比，就知道自己卡在哪。拖动滑块试试。',
    svg: '',
    mount(body, fig) {
      const st = { ai: 62, obr: 295 };
      function render() {
        const W = 760, H = 346, x0 = 70, y0 = 240, w = 630, hh = 200;
        let s = '';
        s += G.line(x0, y0, x0 + w, y0) + G.line(x0, y0, x0, y0 - hh);
        s += G.t(x0 + w / 2, y0 + 34, '算术强度 Arithmetic intensity（每搬 1 字节做多少次运算）→', { c: 't-faint t-xs' });
        s += G.t(x0 - 10, y0 - hh - 8, '可达性能', { a: 'start', c: 't-faint t-xs' });
        // 屋顶：斜线到 knee，之后水平
        const kneeX = x0 + (st.obr / 1000) * w;
        s += G.path('M ' + x0 + ' ' + y0 + ' L ' + kneeX + ' ' + (y0 - hh * 0.86) + ' L ' + (x0 + w) + ' ' + (y0 - hh * 0.86), { c: 'ln-a' });
        s += G.t(kneeX, y0 - hh * 0.86 - 10, '峰值算力（Tensor Core 上限）', { c: 't-acc t-xs' });
        s += G.t((x0 + kneeX) / 2 - 30, y0 - hh * 0.4, '带宽上限', { c: 't-acc t-xs', rot: -34 });
        s += G.line(kneeX, y0, kneeX, y0 - hh * 0.9, { c: 'ln-dash' });
        s += G.t(kneeX, y0 + 16, 'ops:byte = ' + st.obr, { c: 't-mono t-xs t-dim' });
        // 当前点
        const px = x0 + (st.ai / 1000) * w;
        const bound = st.ai < st.obr;
        const py = bound ? y0 - (st.ai / st.obr) * hh * 0.86 : y0 - hh * 0.86;
        s += G.line(px, y0, px, py, { c: 'ln-dash' });
        s += G.circle(px, py, 6, { c: bound ? 'fill-bad' : 'fill-ok' });
        s += G.t(px + (px > x0 + w - 150 ? -90 : 90), py - 8, bound ? '受显存带宽限制' : '受算力限制', { c: (bound ? 't-bad' : 't-ok') + ' t-sm t-b' });
        s += G.t(px, y0 + 16, 'AI = ' + st.ai, { c: 't-mono t-xs' });
        // 示例标注
        const ex = [[62, '书中示例\ndecode AI=62'], [295, 'H100 FP16\nops:byte=295'], [560, 'LLM prefill'], [800, '图像 / 视频生成']];
        ex.forEach(e => {
          const xx = x0 + (e[0] / 1000) * w;
          s += G.r(xx - 3, y0 - 6, 6, 12, { c: 'fill-line', r: 2 });
          s += G.t(xx, y0 - 12, e[1].split('\n')[0], { c: 't-faint t-xs' });
          if (e[1].split('\n')[1]) s += G.t(xx, y0 - 24, e[1].split('\n')[1], { c: 't-faint t-xs' });
        });
        s += G.box(x0 + 150, y0 + 48, 380, 50,
          bound ? '现在：带宽饥饿 → 优化内存搬运' : '现在：算力饱和 → 优化计算',
          [bound ? '量化、kernel fusion、加大批量、投机解码' : '更强算力的 GPU、低精度 Tensor Core、分块 prefill'],
          { c: bound ? 'bx-bad' : 'bx-ok', lh: 14 });
        body.innerHTML = G.svg(W, H, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('算子的算术强度', 1, 1000, st.ai, 1, v => v + ' ops/byte', v => { st.ai = v; render(); }),
        IE.slider('GPU 的 ops:byte', 50, 900, st.obr, 10, v => v + '', v => { st.obr = v; render(); })
      ]);
    },
    notes: [
      '<b>算术强度 &lt; ops:byte → 受显存带宽限制</b>；反之受算力限制。这是全书判断瓶颈的通用方法。',
      '<b>书里的具体例子</b>：H100 在 FP16 下有 989 TFLOPS 算力 ÷ 3.35 TB/s 带宽 ≈ <b>ops:byte 295</b>；而 d=128、N=4096 的标准注意力 decode 步的算术强度只有 <b>62</b> —— 62 ≪ 295，所以 decode 是 memory bound，这就是「证明」。',
      '加大批量会把点往右推：同一次权重读取服务更多请求，算术强度上升、GPU 才开始吃满。',
      '换精度会改变屋顶：FP8/FP4 把峰值算力抬高，拐点右移——同一个算子可能从 compute bound 变回 memory bound。',
      '手算算术强度是个「做一次就够」的练习，不是日常工作，但做过一次才有直觉。'
    ]
  });

  D({
    id: 'kv-calculator', chapter: 'ch2',
    titleCn: 'KV cache 到底占多少显存', title: 'Sizing the KV cache',
    sub: '显存不是只装权重。KV cache 随并发 × 上下文长度线性涨，经常是真正的容量瓶颈。',
    svg: '',
    mount(body, fig) {
      const st = { params: 70, ctx: 8000, batch: 32, bytes: 2, layers: 80, kvHeads: 8, headDim: 128, vram: 180 };
      function render() {
        // KV 字节 = 2(K,V) × layers × kv_heads × head_dim × bytes × tokens
        const perToken = 2 * st.layers * st.kvHeads * st.headDim * st.bytes;
        const kvGB = perToken * st.ctx * st.batch / 1e9;
        const wGB = st.params * 2;
        const total = kvGB + wGB + 4;
        const W = 760, H = 232;
        let s = '';
        const x0 = 60, y = 54, w = 640, bh = 58;
        const scale = w / Math.max(total, st.vram);
        let x = x0;
        [['权重 Weights', wGB, 'fill-a3'], ['KV cache', kvGB, 'fill-a'], ['激活等开销', 4, 'fill-line']].forEach(b => {
          const bw = Math.max(1, b[1] * scale);
          s += G.r(x, y, bw, bh, { c: b[2], r: 4, style: 'opacity:.85' });
          if (bw > 86) {
            s += G.t(x + bw / 2, y + 26, b[0], { c: 't-ink t-xs t-b' });
            s += G.t(x + bw / 2, y + 42, b[1].toFixed(1) + ' GB', { c: 't-ink t-mono t-xs' });
          }
          x += bw;
        });
        const vx = x0 + st.vram * scale;
        s += G.line(vx, y - 14, vx, y + bh + 14, { c: 'ln-bad' });
        s += G.t(vx, y - 20, '显存上限 ' + st.vram + ' GB', { c: 't-bad t-xs t-b' });
        s += G.t(x0, y - 20, '显存占用合计 ' + total.toFixed(1) + ' GB', { a: 'start', c: 't-faint t-xs t-b' });
        const over = total > st.vram;
        s += G.box(x0, 134, 300, 62, over ? 'OOM：装不下' : '装得下',
          over ? ['降并发 / 缩上下文 / 量化 KV / 加卡'] : ['剩余 ' + (st.vram - total).toFixed(1) + ' GB 可用于更多并发'],
          { c: over ? 'bx-bad' : 'bx-ok', lh: 14 });
        s += G.box(378, 134, 160, 62, (perToken / 1024).toFixed(0) + ' KB', ['每个 token 的 KV'], { c: 'bx', big: true });
        s += G.box(548, 134, 152, 62, (perToken * st.ctx / 1e9).toFixed(2) + ' GB', ['每条满上下文请求'], { c: 'bx', big: true });
        s += G.t(380, 24, '70B 级模型示例：80 层 · 8 个 KV head · head_dim 128 · FP16 权重', { c: 't-faint t-xs' });
        body.innerHTML = G.svg(W, H, s);
      }
      render();
      IE.figControls(body, fig, [
        IE.slider('上下文长度', 1000, 128000, st.ctx, 1000, v => (v / 1000) + 'k tok', v => { st.ctx = v; render(); }),
        IE.slider('并发请求数', 1, 256, st.batch, 1, v => v + '', v => { st.batch = v; render(); }),
        IE.slider('KV 精度', 1, 2, st.bytes, 1, v => v === 1 ? 'FP8 (1B)' : 'FP16 (2B)', v => { st.bytes = v; render(); }),
        IE.slider('显存', 80, 288, st.vram, 8, v => v + ' GB', v => { st.vram = v; render(); })
      ]);
    },
    notes: [
      '<b>KV cache 的大小和模型参数量无关，和「层数 × KV 头数 × head_dim × 上下文 × 并发」有关。</b>',
      '把上下文拉到 128k、并发开到 64，你会看到 KV cache 轻松超过权重本身——这就是长上下文服务贵的原因。',
      '两个常用解法：<b>把 KV 量化到 FP8</b>（直接省一半），以及 <b>GQA / 更少的 KV 头</b>（现代模型的标配设计）。',
      '注意这里算的是「理论占用」。实际还要留出激活、碎片和引擎自身的开销，所以别把显存卡到 100%。'
    ]
  });

})(window.IE);
