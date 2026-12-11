/* 附录 F · 8 个 3Blue1Brown 交互迷你实验 + 搜索/分类筛选 + 来源章节一键返回 */
(function () {
  "use strict";

  function bindBtns(wrapId, fn) {
    var btns = document.querySelectorAll("#" + wrapId + " .mp-btn");
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(btns, function (x) { x.classList.toggle("on", x === b); });
        fn(b);
      });
    });
  }

  /* ── 1. #c-latency-hiding 延迟隐藏交互 ── */
  (function () {
    var svg = document.getElementById("lat-svg"), note = document.getElementById("lat-note");
    if (!svg) return;
    var COLS = ["var(--fig-a)", "var(--fig-c)", "var(--fig-good)", "var(--fig-warn)"];
    function render(warps) {
      /* 每子分区每轮 40 周期独立算术/指令发射 + 400 周期显存延迟 (T = 440)
         4 Warps (1/sub) -> 9.1%，16 Warps (4/sub) -> 36.4%，32 Warps (8/sub) -> 72.7%，48 Warps (12/sub) -> 100% */
      var wSub = warps / 4, work = 40, lat = 400, T = work + lat;
      var util = Math.min(100, (wSub * work / T) * 100);
      var slots = 48, busy = Math.round(slots * util / 100);
      var sw = 608 / slots, p = [];
      p.push('<text x="16" y="18" font-size="11" fill="var(--fig-muted)">单子分区（持 ' + wSub + ' 个 Warp · 每轮 40c 计算 / 400c 显存延迟）：实心=发射 · 红虚=STALL</text>');
      for (var i = 0; i < slots; i++) {
        var x = (16 + i * sw).toFixed(1), rw = (sw - 2).toFixed(1);
        if (i < busy) {
          p.push('<rect x="' + x + '" y="30" width="' + rw + '" height="44" rx="2" fill="' + COLS[i % Math.min(wSub, 4)] + '" fill-opacity="0.78"/>');
        } else {
          p.push('<rect x="' + x + '" y="30" width="' + rw + '" height="44" rx="2" fill="var(--fig-bad)" fill-opacity="0.18" stroke="var(--fig-bad)" stroke-width="0.8" stroke-dasharray="2 2"/>');
        }
      }
      p.push('<text x="16" y="98" font-size="11.5" font-weight="600" fill="' + (util >= 65 ? 'var(--fig-good)' : 'var(--fig-bad)') + '">有效发射利用率：' + util.toFixed(1) + '%　｜　显存等待空泡：' + (100 - util).toFixed(1) + '%</text>');
      p.push('<text x="16" y="118" font-size="11" fill="var(--fig-muted)">全部 ' + warps + ' 个 Warp 寄存器常驻片上 256 KB 寄存器堆，切换 0 周期开销。</text>');
      svg.innerHTML = p.join("");
      note.innerHTML = warps === 4
        ? "<b>仅 4 Warps（每子分区 1 个）</b>：刚发完 1 次访存整个子分区就干等 400 周期，超过 90% 时间在空转！"
        : warps === 48
          ? "<b>48 Warps（100% Occupancy）</b>：空泡已彻底清零！但受 SM 8.9 每 Warp 256 寄存器（每线程 8 个）分配粒度约束，此时每线程最多只能用 <b>40 个寄存器</b>（超过 40 会向上取整到 48，导致驻留降到 40 Warps）。"
          : "<b>" + warps + " Warps</b>：驻留数量越多，越能用其他 Warp 的算术指令盖住 400 周期显存延迟（32 Warps 时利用率已超 72%）。";
    }
    bindBtns("lat-btns", function (b) { render(+b.getAttribute("data-w")); });
    render(32);
  })();

  /* ── 2. #c-coalescing 32B Sector 交互 ── */
  (function () {
    var svg = document.getElementById("coal-svg"), note = document.getElementById("coal-note");
    if (!svg) return;
    function render(stride) {
      var secs = {}, used = {};
      for (var lane = 0; lane < 32; lane++) {
        var wid = lane * stride;
        secs[Math.floor(wid / 8)] = 1;
        used[wid] = 1;
      }
      var ids = Object.keys(secs).map(Number).sort(function (a, b) { return a - b; });
      var eff = (128 / (ids.length * 32)) * 100;
      var show = Math.min(ids.length, 8), p = [];
      p.push('<text x="14" y="18" font-size="11" fill="var(--fig-muted)">共触发 ' + ids.length + ' 个 32B Sector（前 ' + show + ' 盒 · 每盒 8 个 float · 绿=有用 · 红=浪费）</text>');
      for (var i = 0; i < show; i++) {
        var sid = ids[i], r = Math.floor(i / 4), c = i % 4;
        var sx = 14 + c * 155, sy = 28 + r * 34;
        p.push('<rect x="' + sx + '" y="' + sy + '" width="148" height="26" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>');
        p.push('<text x="' + (sx + 4) + '" y="' + (sy + 17) + '" font-size="11" fill="var(--fig-muted)">S' + sid + '</text>');
        for (var k = 0; k < 8; k++) {
          var hit = !!used[sid * 8 + k];
          p.push('<rect x="' + (sx + 34 + k * 13.5).toFixed(1) + '" y="' + (sy + 5) + '" width="10.5" height="16" rx="2" fill="' + (hit ? 'var(--fig-good)' : 'var(--fig-bad)') + '" fill-opacity="' + (hit ? '0.8' : '0.18') + '"/>');
        }
      }
      p.push('<text x="14" y="114" font-size="11.5" font-weight="600" fill="' + (eff >= 99 ? 'var(--fig-good)' : 'var(--fig-bad)') + '">需要 128 B · 实际搬运 ' + (ids.length * 32) + ' B · 总线有效利用率 = ' + eff.toFixed(1) + '%</text>');
      svg.innerHTML = p.join("");
      note.innerHTML = stride === 1
        ? "<b>Stride = 1（理想合并）</b>：32 个线程正好填满 4 个 32B Sector，1 字节不浪费！"
        : "<b>Stride = " + stride + "</b>：显存不得不搬运 <b>" + (ids.length * 32) + " B</b>（浪费 " + (100 - eff).toFixed(1) + "%），实测带宽直接按比例暴跌！";
    }
    bindBtns("coal-btns", function (b) { render(+b.getAttribute("data-s")); });
    render(1);
  })();

  /* ── 3. #c-bank-conflict 32-Bank 交互 ── */
  (function () {
    var svg = document.getElementById("bank-svg"), note = document.getElementById("bank-note");
    if (!svg) return;
    function render(mode) {
      var sets = [];
      for (var b = 0; b < 32; b++) sets.push({});
      for (var tx = 0; tx < 32; tx++) {
        var r = mode === "bcast" ? 0 : tx, c = 0;
        var st = mode === "pad1" ? 33 : 32;
        var cm = mode === "swizzle" ? (c ^ r) : c;
        var w = r * st + cm;
        sets[w % 32][w] = 1;
      }
      var cnts = sets.map(function (s) { return Object.keys(s).length; });
      var mx = Math.max.apply(null, cnts), sc = Math.max(4, mx), p = [];
      p.push('<text x="14" y="16" font-size="11" fill="var(--fig-muted)">Bank 0–31 各自收到的「不同地址」请求数（1 = 零冲突，越高越堵）</text>');
      p.push('<line x1="14" y1="98" x2="626" y2="98" stroke="var(--fig-line)"/>');
      for (var i = 0; i < 32; i++) {
        var v = cnts[i], h = v > 0 ? Math.max(8, (v / sc) * 68) : 2;
        var x = 16 + i * 19, y = 98 - h;
        var col = v === 0 ? "var(--fig-line)" : v === 1 ? "var(--fig-good)" : "var(--fig-bad)";
        p.push('<rect x="' + x + '" y="' + y.toFixed(1) + '" width="15" height="' + h.toFixed(1) + '" rx="2" fill="' + col + '" fill-opacity="' + (v ? '0.82' : '0.3') + '"/>');
        if (v > 1) p.push('<text x="' + (x + 7.5) + '" y="' + (y - 3).toFixed(1) + '" text-anchor="middle" font-size="11" fill="var(--fig-bad)" font-weight="600">' + v + '</text>');
        if (i % 4 === 0 || i === 31) p.push('<text x="' + (x + 7.5) + '" y="114" text-anchor="middle" font-size="11" fill="var(--fig-muted)">B' + i + '</text>');
      }
      svg.innerHTML = p.join("");
      note.innerHTML = mode === "none"
        ? "<b>32-way 满冲突!</b> 32 个线程的 <code>tile[tx][0]</code> 全撞在 Bank 0 上排队 32 趟。"
        : mode === "pad1"
          ? "<b>+1 Padding → 零冲突!</b> 步长变成 33（与 32 互质），32 个线程均匀铺满 B0–B31，代价仅 +128 B。"
          : mode === "swizzle"
            ? "<b>XOR Swizzle → 零冲突且 0 额外空间!</b> <code>c ^ r</code> 在 0..31 上形成完美双射，是 LeetCUDA HGEMM 的核心技巧。"
            : "<b>Broadcast 广播 → 零冲突!</b> 32 个线程读完全相同的地址，硬件一次读出广播给全 Warp。";
    }
    bindBtns("bank-btns", function (b) { render(b.getAttribute("data-m")); });
    render("none");
  })();

  /* ── 4. #c-warp-shuffle 8 线程蝴蝶树交互 ── */
  (function () {
    var svg = document.getElementById("shfl-svg"), note = document.getElementById("shfl-note");
    if (!svg) return;
    var STEPS = [
      { v: [3, 1, 4, 2, 5, 2, 6, 1], act: 8, off: 0, msg: "<b>初始状态</b>：8 个线程寄存器里各自拿着 1 个数（总和 = 24），准备无共享内存归约。" },
      { v: [8, 3, 10, 3, 5, 2, 6, 1], act: 4, off: 4, msg: "<b>offset = 4</b>：Lane 0..3 直接从 Lane 4..7 寄存器读数相加（3+5=8, 1+2=3, 4+6=10, 2+1=3）。" },
      { v: [18, 6, 10, 3, 5, 2, 6, 1], act: 2, off: 2, msg: "<b>offset = 2</b>：Lane 0..1 再从 Lane 2..3 隔空取数相加（8+10=18, 3+3=6）。" },
      { v: [24, 6, 10, 3, 5, 2, 6, 1], act: 1, off: 1, msg: "<b>offset = 1 完成!</b> Lane 0 拿到全部 8 个数的精确总和 <b>24</b>，全程 0 次共享内存读写、0 次 __syncthreads()！" }
    ];
    function render(st) {
      var d = STEPS[st], p = [];
      p.push('<text x="14" y="18" font-size="11" fill="var(--fig-muted)">Lane 0..7 寄存器值（绿色 = 正在汇聚的有效活跃通道）</text>');
      for (var i = 0; i < 8; i++) {
        var x = 18 + i * 76, isAct = i < d.act;
        var col = isAct ? (st === 3 && i === 0 ? "var(--fig-good)" : "var(--fig-a)") : "var(--fig-line)";
        p.push('<rect x="' + x + '" y="32" width="64" height="44" rx="6" fill="' + col + '" fill-opacity="' + (isAct ? '0.26' : '0.14') + '" stroke="' + col + '" stroke-width="' + (isAct ? '1.5' : '1') + '"/>');
        p.push('<text x="' + (x + 32) + '" y="50" text-anchor="middle" font-size="11" fill="var(--fig-muted)">L' + i + '</text>');
        p.push('<text x="' + (x + 32) + '" y="68" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">' + d.v[i] + '</text>');
        if (d.off > 0 && i < d.act) {
          var x2 = 18 + (i + d.off) * 76 + 32, x1 = x + 32;
          p.push('<path d="M ' + x2 + ' 78 Q ' + ((x1 + x2) / 2) + ' 110 ' + x1 + ' 78" fill="none" stroke="var(--fig-c)" stroke-width="1.4" stroke-dasharray="3 2"/>');
        }
      }
      p.push('<text x="14" y="122" font-size="11" fill="var(--fig-c)">' + (d.off ? '虚线弧 = 本步 __shfl_down_sync 寄存器直传方向（L[i+Δ] → L[i]）' : '点击上方按钮逐步执行 3 轮折半规约') + '</text>');
      svg.innerHTML = p.join("");
      note.innerHTML = d.msg;
    }
    bindBtns("shfl-btns", function (b) { render(+b.getAttribute("data-st")); });
    render(0);
  })();

  /* ── 5. #c-prefix-sum Hillis-Steele 步进交互 ── */
  (function () {
    var svg = document.getElementById("scan-svg"), note = document.getElementById("scan-note");
    if (!svg) return;
    var STEPS = [
      { v: [3, 1, 7, 0, 4, 1, 6, 3], d: 0, msg: "<b>输入数组</b>：目标算出包含前缀和 [3, 4, 11, 11, 15, 16, 22, 25]。串行要 7 步，并行只需 3 步！" },
      { v: [3, 4, 8, 7, 4, 5, 7, 9], d: 1, msg: "<b>步 1 (d = 1)</b>：i ≥ 1 全部并行加上左边 1 格（每格现在装的是长度为 2 的局部和）。" },
      { v: [3, 4, 11, 11, 12, 12, 11, 14], d: 2, msg: "<b>步 2 (d = 2)</b>：i ≥ 2 并行加上左边 2 格（每格现在装的是长度为 4 的局部和）。" },
      { v: [3, 4, 11, 11, 15, 16, 22, 25], d: 4, msg: "<b>步 3 (d = 4 · 完工!)</b>：i ≥ 4 并行加上左边 4 格——全部 8 格同时得出精确前缀和！" }
    ];
    function render(st) {
      var s = STEPS[st], p = [];
      p.push('<text x="14" y="18" font-size="11" fill="var(--fig-muted)">数组下标 0..7（亮色格 = 本步已并行累加更新的槽位）</text>');
      for (var i = 0; i < 8; i++) {
        var x = 18 + i * 76, upd = s.d > 0 && i >= s.d;
        var col = st === 3 ? "var(--fig-good)" : (upd ? "var(--fig-a)" : "var(--fig-line)");
        p.push('<rect x="' + x + '" y="32" width="64" height="46" rx="6" fill="' + col + '" fill-opacity="' + (upd || st === 3 ? '0.26' : '0.14') + '" stroke="' + col + '" stroke-width="1.3"/>');
        p.push('<text x="' + (x + 32) + '" y="50" text-anchor="middle" font-size="11" fill="var(--fig-muted)">idx ' + i + '</text>');
        p.push('<text x="' + (x + 32) + '" y="70" text-anchor="middle" font-size="13.5" font-weight="600" fill="var(--fig-ink)">' + s.v[i] + '</text>');
      }
      p.push('<text x="14" y="108" font-size="11" fill="var(--fig-muted)">' + (s.d ? '本步所有 i ≥ ' + s.d + ' 同步执行 out[i] = in[i] + in[i - ' + s.d + ']' : '点击步进按钮查看 d = 1 → 2 → 4 倍增过程') + '</text>');
      svg.innerHTML = p.join("");
      note.innerHTML = s.msg;
    }
    bindBtns("scan-btns", function (b) { render(+b.getAttribute("data-st")); });
    render(0);
  })();

  /* ── 6. #c-online-softmax 递推步进交互 ── */
  (function () {
    var svg = document.getElementById("osm-svg"), note = document.getElementById("osm-note");
    if (!svg) return;
    var X = [2, 5, 1, 4];
    var trueM = Math.max.apply(null, X);
    var trueD = X.reduce(function (acc, x) { return acc + Math.exp(x - trueM); }, 0);
    var trueDStr = trueD.toFixed(4); // 1.4360
    function render(st) {
      var m = -Infinity, d = 0, scale = 1, prevM = 0;
      for (var i = 0; i <= st; i++) {
        prevM = m;
        var newM = Math.max(m, X[i]);
        scale = i === 0 ? 0 : Math.exp(m - newM);
        d = (i === 0 ? 0 : d * scale) + Math.exp(X[i] - newM);
        m = newM;
      }
      var p = [];
      p.push('<text x="14" y="18" font-size="11" fill="var(--fig-muted)">输入流 [2, 5, 1, 4]（绿框 = 当前元素 · 绝不回头重读左边！）</text>');
      for (var k = 0; k < 4; k++) {
        var x = 16 + k * 82, cur = k === st, seen = k < st;
        var col = cur ? "var(--fig-good)" : seen ? "var(--fig-a)" : "var(--fig-line)";
        p.push('<rect x="' + x + '" y="30" width="70" height="44" rx="6" fill="' + col + '" fill-opacity="' + (cur ? '0.32' : seen ? '0.16' : '0.1') + '" stroke="' + col + '" stroke-width="' + (cur ? '1.8' : '1') + '"/>');
        p.push('<text x="' + (x + 35) + '" y="48" text-anchor="middle" font-size="11" fill="var(--fig-muted)">x[' + k + ']</text>');
        p.push('<text x="' + (x + 35) + '" y="66" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">' + X[k] + '</text>');
      }
      p.push('<rect x="356" y="24" width="272" height="96" rx="8" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.3"/>');
      p.push('<text x="368" y="45" font-size="11.5" font-weight="600" fill="var(--fig-a)">当前状态（仅维护 2 个标量）</text>');
      p.push('<text x="368" y="67" font-size="11" fill="var(--fig-ink)">m_new = max(' + (st === 0 ? '-∞' : prevM) + ', ' + X[st] + ') = ' + m + '</text>');
      p.push('<text x="368" y="88" font-size="11" fill="var(--fig-warn)">缩放 e^(m_old−m_new) = ' + (st === 0 ? '—' : scale.toFixed(4)) + '</text>');
      p.push('<text x="368" y="109" font-size="11.5" font-weight="600" fill="var(--fig-good)">d_new = ' + d.toFixed(4) + '</text>');
      p.push('<text x="16" y="96" font-size="11" fill="var(--fig-muted)">3-Pass 基准：m = ' + trueM + '</text>');
      p.push('<text x="16" y="114" font-size="11" fill="var(--fig-muted)">d = e⁻³+e⁰+e⁻⁴+e⁻¹ = ' + trueDStr + '</text>');
      svg.innerHTML = p.join("");
      note.innerHTML = st === 1
        ? "<b>关键一步!</b> 碰到新高 x=5，无需重读 x=2——只需把旧分母乘上 <code>e^(2−5) = 0.0498</code> 再加 <code>e^0 = 1</code>，数学上与直接算 <code>e^(2−5)+e^(5−5)</code> 完全等价！"
        : st === 3
          ? "<b>扫完验证通过!</b> Online 单趟结果 <b>d = " + d.toFixed(4) + "</b>，与 3-Pass 精确四舍五入值 <b>" + trueDStr + "</b> 完全一致，少扫整整 1 趟 HBM！"
          : "递推公式：<code>m' = max(m, x)</code>，<code>d' = d · exp(m − m') + exp(x − m')</code>。";
    }
    bindBtns("osm-btns", function (b) { render(+b.getAttribute("data-st")); });
    render(0);
  })();

  /* ── 7. #c-gemm-tiling 三级分块访存交互 ── */
  (function () {
    var svg = document.getElementById("gemm-svg"), note = document.getElementById("gemm-note");
    if (!svg) return;
    var DATA = [
      { t: "v0 朴素（每线程算 1 个输出）", hbm: 2.0, smem: 0.0, perf: "~2% cuBLAS", col: "var(--fig-bad)", msg: "<b>每算 1 次 FMA 要从 400 周期 HBM 读 2 个 float！</b> 算术强度仅 0.25 FLOP/B，99% 的算力都在睡觉。" },
      { t: "v1 Block SMEM（32×32 分块）", hbm: 0.0625, smem: 2.0, perf: "~15% cuBLAS", col: "var(--fig-warn)", msg: "<b>HBM 读取骤降 32×！</b> 但现在每做 1 次 FMA 仍要从 Shared Memory 读 2 个 float，立刻撞上第二堵墙：SMEM 带宽墙。" },
      { t: "v2 + Register 2D Tile（每线程 8×8）", hbm: 0.0156, smem: 0.25, perf: "~85%+ cuBLAS", col: "var(--fig-good)", msg: "<b>双墙齐破!</b> 每线程从 SMEM 读 8+8=16 个数进寄存器，在寄存器里做 8×8=64 次外积 FMA——SMEM 读取再降 8×，算力终于拉满！" }
    ];
    function render(lv) {
      var d = DATA[lv], p = [];
      p.push('<text x="14" y="20" font-size="11.5" font-weight="600" fill="' + d.col + '">' + d.t + '　→　典型可达：' + d.perf + '</text>');
      var bars = [
        { lbl: "每 FMA 的 HBM 读（个）", val: d.hbm, max: 2.0, col: "var(--fig-b)" },
        { lbl: "每 FMA 的 SMEM 读（个）", val: d.smem, max: 2.0, col: "var(--fig-c)" }
      ];
      bars.forEach(function (b, idx) {
        var y = 42 + idx * 42;
        var w = Math.max(4, (b.val / b.max) * 340);
        p.push('<text x="14" y="' + (y + 16) + '" font-size="11" fill="var(--fig-ink)">' + b.lbl + '</text>');
        p.push('<rect x="194" y="' + y + '" width="340" height="22" rx="4" fill="var(--fig-surface)" stroke="var(--fig-line)"/>');
        p.push('<rect x="194" y="' + y + '" width="' + w.toFixed(1) + '" height="22" rx="4" fill="' + b.col + '" fill-opacity="0.72"/>');
        p.push('<text x="546" y="' + (y + 16) + '" font-size="11.5" font-weight="600" fill="var(--fig-ink)">' + b.val + '</text>');
      });
      p.push('<text x="14" y="128" font-size="11" fill="var(--fig-muted)">记住比例：v2 把 HBM 读降到 1/128、SMEM 读降到 1/8，全靠 64 寄存器外积！</text>');
      svg.innerHTML = p.join("");
      note.innerHTML = d.msg;
    }
    bindBtns("gemm-btns", function (b) { render(+b.getAttribute("data-lv")); });
    render(2);
  })();

  /* ── 8. #c-cute-layout Layout 代数交互 ── */
  (function () {
    var svg = document.getElementById("cute-svg"), note = document.getElementById("cute-note");
    if (!svg) return;
    var LAYOUTS = [
      { name: "(4, 2) : (1, 4) — 列主序", fn: function (r, c) { return r * 1 + c * 4; }, msg: "<b>列主序（CuTe 默认风格）</b>：offset = r·1 + c·4。沿着列走内存加 1，翻到下一列跳 4。" },
      { name: "(4, 2) : (2, 1) — 行主序", fn: function (r, c) { return r * 2 + c * 1; }, msg: "<b>C/PyTorch 行主序</b>：offset = r·2 + c·1。不用改任何循环代码，换一个 Layout 类型立刻切行/列主序！" },
      { name: "(4, 2) : (2, 8) — 隔行跨步", fn: function (r, c) { return r * 2 + c * 8; }, msg: "<b>带跨步切片</b>：offset = r·2 + c·8。描述大矩阵里隔行/Padding 后的子视图照样只需 4 个整数！" },
      { name: "((2,2), 2) : ((1,4), 2) — 2×2 层次分块", fn: function (r, c) { var r0 = r % 2, r1 = Math.floor(r / 2); return r0 * 1 + r1 * 4 + c * 2; }, msg: "<b>CuTe 杀手锏：嵌套分块!</b> 上半 2×2 子块紧凑占地址 0..3，下半 2×2 占 4..7——这正是 Tensor Core Tile 布局的数学本质！" }
    ];
    function render(idx) {
      var L = LAYOUTS[idx], p = [];
      p.push('<text x="14" y="18" font-size="11.5" font-weight="600" fill="var(--fig-a)">' + L.name + '</text>');
      p.push('<text x="290" y="18" font-size="11" fill="var(--fig-muted)">右侧：按物理 1D 内存顺序排列的落点</text>');
      var maxOff = 0;
      for (var r = 0; r < 4; r++) for (var c = 0; c < 2; c++) maxOff = Math.max(maxOff, L.fn(r, c));
      var map1d = {};
      for (var r = 0; r < 4; r++) {
        for (var c = 0; c < 2; c++) {
          var off = L.fn(r, c);
          map1d[off] = "(" + r + "," + c + ")";
          var x = 24 + c * 104, y = 28 + r * 24;
          var col = r < 2 ? "var(--fig-a)" : "var(--fig-c)";
          p.push('<rect x="' + x + '" y="' + y + '" width="96" height="20" rx="4" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '"/>');
          p.push('<text x="' + (x + 48) + '" y="' + (y + 14) + '" text-anchor="middle" font-size="11" fill="var(--fig-ink)">(' + r + ',' + c + ') → #' + off + '</text>');
        }
      }
      var n1d = Math.min(16, maxOff + 1);
      for (var k = 0; k < n1d; k++) {
        var bx = 290 + (k % 8) * 42, by = 32 + Math.floor(k / 8) * 44;
        var hit = !!map1d[k];
        p.push('<rect x="' + bx + '" y="' + by + '" width="38" height="36" rx="4" fill="' + (hit ? 'var(--fig-good)' : 'var(--fig-surface)') + '" fill-opacity="' + (hit ? '0.26' : '1') + '" stroke="' + (hit ? 'var(--fig-good)' : 'var(--fig-line)') + '"/>');
        p.push('<text x="' + (bx + 19) + '" y="' + (by + 14) + '" text-anchor="middle" font-size="11" fill="var(--fig-muted)">#' + k + '</text>');
        p.push('<text x="' + (bx + 19) + '" y="' + (by + 30) + '" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">' + (map1d[k] || '—') + '</text>');
      }
      svg.innerHTML = p.join("");
      note.innerHTML = L.msg;
    }
    bindBtns("cute-btns", function (b) { render(+b.getAttribute("data-l")); });
    render(0);
  })();

  /* ── 9. 搜索、分组筛选、0 匹配空状态提示、哈希跳转自动解滤与安全返回按钮 ── */
  var cq = document.getElementById("cq");
  var pills = document.querySelectorAll(".c-pill[data-g]");
  var cards = document.querySelectorAll(".c-card");
  var cardsWrap = document.getElementById("cards");
  var emptyMsg = null;
  if (cardsWrap) {
    emptyMsg = document.createElement("p");
    emptyMsg.id = "c-empty";
    emptyMsg.style.cssText = "display:none;padding:1.4rem;text-align:center;color:var(--muted);background:var(--surface);border:1px dashed var(--line);border-radius:10px;margin:1rem 0";
    cardsWrap.parentNode.insertBefore(emptyMsg, cardsWrap.nextSibling);
  }
  var curG = "all";
  function filterCards() {
    var q = (cq && cq.value ? cq.value : "").trim().toLowerCase();
    var shown = 0;
    Array.prototype.forEach.call(cards, function (el) {
      var gOk = curG === "all" || el.getAttribute("data-g") === curG;
      var hay = (el.textContent + " " + (el.getAttribute("data-kw") || "")).toLowerCase();
      var qOk = !q || hay.indexOf(q) >= 0;
      var vis = gOk && qOk;
      el.style.display = vis ? "" : "none";
      if (vis) shown++;
    });
    if (emptyMsg) {
      emptyMsg.style.display = shown === 0 ? "" : "none";
      if (shown === 0) {
        emptyMsg.textContent = "没有找到匹配「" + (cq && cq.value ? cq.value.trim() : curG) + "」的概念卡片——请清空搜索词或点「全部 23 个」恢复。";
      }
    }
  }
  function revealHashTarget() {
    var h = location.hash;
    if (!h || h.length < 2) return;
    var target = document.getElementById(h.slice(1));
    if (!target || !target.classList.contains("c-card")) return;
    if (target.style.display === "none" || curG !== "all" || (cq && cq.value)) {
      curG = "all";
      if (cq) cq.value = "";
      Array.prototype.forEach.call(pills, function (x) { x.classList.toggle("on", x.getAttribute("data-g") === "all"); });
      filterCards();
    }
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (cq) cq.addEventListener("input", filterCards);
  Array.prototype.forEach.call(pills, function (p) {
    p.addEventListener("click", function () {
      curG = p.getAttribute("data-g");
      Array.prototype.forEach.call(pills, function (x) { x.classList.toggle("on", x === p); });
      filterCards();
    });
  });
  window.addEventListener("hashchange", revealHashTarget);
  revealHashTarget();

  if (document.referrer && location.origin && location.origin !== "null") {
    try {
      var refUrl = new URL(document.referrer);
      if (refUrl.origin === location.origin && refUrl.href !== location.href) {
        var back = document.getElementById("back-link");
        if (back) { back.href = refUrl.href; back.style.display = ""; }
      }
    } catch (e) {}
  }
})();
