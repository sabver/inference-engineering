/* W9 · FlashAttention-2 分块 SRAM Online-Rescale 步进推演器（Ch10）
   展示 1 个 Query 行依次流过 4 个 K/V 块（每块 2 个 token，共 8 个 token），
   逐步演示 S_ij = QK^T / sqrt(d)、Online Rescale 因子 alpha = exp(m_old - m_new)、
   未归一化累加器 O_acc 更新、以及末尾仅做 1 次 O_acc / l 与标准 3-Pass Attention 的精确一致性！ */
(function () {
  "use strict";

  var BLOCKS = [
    { name: "KV 块 0 (t=0,1)", s: [1.2, 0.4], v: [2.0, 4.0] },
    { name: "KV 块 1 (t=2,3)", s: [3.0, 1.5], v: [1.0, 5.0] },
    { name: "KV 块 2 (t=4,5)", s: [0.8, 2.2], v: [6.0, 3.0] },
    { name: "KV 块 3 (t=6,7)", s: [3.6, 1.0], v: [8.0, 2.0] }
  ];

  function computeExact() {
    var allS = [], allV = [];
    BLOCKS.forEach(function (b) { allS = allS.concat(b.s); allV = allV.concat(b.v); });
    var m = Math.max.apply(null, allS);
    var l = 0, num = 0;
    for (var i = 0; i < allS.length; i++) {
      var e = Math.exp(allS[i] - m);
      l += e;
      num += e * allV[i];
    }
    return { m: m, l: l, out: num / l };
  }

  function simulateUpTo(stepIdx) {
    var m = -Infinity, l = 0, o = 0;
    var hist = [];
    for (var j = 0; j <= stepIdx; j++) {
      var b = BLOCKS[j];
      var mBlock = Math.max(b.s[0], b.s[1]);
      var mNew = Math.max(m, mBlock);
      var alpha = (m === -Infinity) ? 0 : Math.exp(m - mNew);
      var p0 = Math.exp(b.s[0] - mNew);
      var p1 = Math.exp(b.s[1] - mNew);
      var lNew = alpha * l + p0 + p1;
      var oNew = alpha * o + p0 * b.v[0] + p1 * b.v[1];
      hist.push({
        j: j, mOld: m, mBlock: mBlock, mNew: mNew, alpha: alpha,
        p0: p0, p1: p1, lNew: lNew, oNew: oNew, normO: oNew / lNew
      });
      m = mNew; l = lNew; o = oNew;
    }
    return hist;
  }

  window.initW9 = function (root) {
    var exact = computeExact();
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W9 · 步进推演</span>FlashAttention-2（Split-Q）片上 SRAM 分块与 Online Rescale</div>' +
      '<div class="w-sub">点击推进 K/V 块编号 <code>j = 0..3</code>，观察 <code>Qᵢ</code> 与累加器 <code>O_acc</code> 如何全程驻留片上寄存器，绝不把 <code>S / P</code> 矩阵写回 HBM，且最终结果与标准 3-Pass 分毫不差！</div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.45rem" id="w9-btns">' +
        '<button type="button" class="mp-btn on" data-st="0">块 j=0（初始化）</button>' +
        '<button type="button" class="mp-btn" data-st="1">块 j=1（创新高 m=3.0!）</button>' +
        '<button type="button" class="mp-btn" data-st="2">块 j=2（m 不变，α=1）</button>' +
        '<button type="button" class="mp-btn" data-st="3">块 j=3（新高 m=3.6 · 收尾除以 l）</button>' +
      '</div>' +
      '<div class="w-stats" id="w9-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w9-svg" viewBox="0 0 680 210" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="FlashAttention-2 分块扫描 K/V 流并动态缩放更新片上输出 O_acc 的数据流图"></svg></div>' +
      '<p class="w-note" id="w9-note"></p>';

    var curStep = 0;

    function render() {
      var hist = simulateUpTo(curStep);
      var st = hist[hist.length - 1];
      var isLast = curStep === BLOCKS.length - 1;

      root.querySelector("#w9-stats").innerHTML =
        '<div class="w-stat"><span>当前行最大 m</span><b>' + st.mNew.toFixed(2) + (st.mOld !== -Infinity && st.mNew > st.mOld ? ' (↑ 新高!)' : '') + '</b></div>' +
        '<div class="w-stat"><span>修正因子 α = e^(m_old−m_new)</span><b class="' + (st.alpha < 1 && st.j > 0 ? 'warn' : 'good') + '">' + (st.j === 0 ? '— (首块)' : st.alpha.toFixed(4)) + '</b></div>' +
        '<div class="w-stat"><span>分母 l / 未归一化 O_acc</span><b>l=' + st.lNew.toFixed(3) + ' · O=' + st.oNew.toFixed(3) + '</b></div>' +
        '<div class="w-stat"><span>' + (isLast ? '最终输出 O/l vs 标准版' : '当前暂态 O/l') + '</span><b class="good">' + st.normO.toFixed(5) + (isLast ? ' (精确匹配 ' + exact.out.toFixed(5) + '!)' : '') + '</b></div>';

      var p = [];
      p.push('<text x="16" y="20" font-size="11.5" font-weight="600" fill="var(--fig-ink)">HBM 中的 K/V 分块队列（仅顺序读 1 遍，S/P 永不落盘！）：</text>');
      for (var i = 0; i < BLOCKS.length; i++) {
        var bx = 16 + i * 164;
        var active = i === curStep;
        var done = i < curStep;
        var col = active ? "var(--fig-a)" : (done ? "var(--fig-good)" : "var(--fig-line)");
        var op = active ? "0.24" : (done ? "0.14" : "1");
        p.push('<rect x="' + bx + '" y="30" width="152" height="52" rx="6" fill="' + (active || done ? col : 'var(--fig-surface)') + '" fill-opacity="' + op + '" stroke="' + col + '" stroke-width="' + (active ? '2' : '1.2') + '"/>');
        p.push('<text x="' + (bx + 76) + '" y="49" text-anchor="middle" font-size="11" font-weight="600" fill="' + (active ? 'var(--fig-a)' : 'var(--fig-ink)') + '">' + BLOCKS[i].name + '</text>');
        p.push('<text x="' + (bx + 76) + '" y="68" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">S=[' + BLOCKS[i].s[0].toFixed(1) + ',' + BLOCKS[i].s[1].toFixed(1) + '] V=[' + BLOCKS[i].v[0].toFixed(0) + ',' + BLOCKS[i].v[1].toFixed(0) + ']</text>');
      }

      var ax = 16 + curStep * 164 + 76;
      p.push('<line x1="' + ax + '" y1="84" x2="' + ax + '" y2="104" stroke="var(--fig-a)" stroke-width="2"/>');
      p.push('<polygon points="' + (ax - 5) + ',102 ' + (ax + 5) + ',102 ' + ax + ',110" fill="var(--fig-a)"/>');

      p.push('<rect x="16" y="112" width="648" height="86" rx="9" fill="var(--fig-surface)" stroke="var(--fig-c)" stroke-width="1.5"/>');
      p.push('<text x="30" y="132" font-size="11.5" font-weight="600" fill="var(--fig-c)">片上 SRAM + 寄存器（Qᵢ 与 O_acc 全程不离开芯片！）</text>');

      p.push('<rect x="30" y="142" width="186" height="44" rx="5" fill="var(--fig-a)" fill-opacity="0.16" stroke="var(--fig-a)"/>');
      p.push('<text x="123" y="160" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--fig-ink)">① 算块内指数 P_j</text>');
      p.push('<text x="123" y="177" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">P=[' + st.p0.toFixed(3) + ', ' + st.p1.toFixed(3) + ']</text>');

      p.push('<line x1="220" y1="164" x2="242" y2="164" stroke="var(--fig-muted)" stroke-width="1.6"/>');

      p.push('<rect x="246" y="142" width="206" height="44" rx="5" fill="var(--fig-warn)" fill-opacity="0.18" stroke="var(--fig-warn)"/>');
      p.push('<text x="349" y="160" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--fig-ink)">② 旧值缩放 + 叠加新块</text>');
      p.push('<text x="349" y="177" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">O_acc=' + (st.j === 0 ? '0' : st.alpha.toFixed(2) + '·O') + '+PV=' + st.oNew.toFixed(2) + '</text>');

      p.push('<line x1="456" y1="164" x2="478" y2="164" stroke="var(--fig-muted)" stroke-width="1.6"/>');

      p.push('<rect x="482" y="142" width="168" height="44" rx="5" fill="var(--fig-good)" fill-opacity="' + (isLast ? '0.28' : '0.12') + '" stroke="var(--fig-good)"/>');
      p.push('<text x="566" y="160" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--fig-good)">' + (isLast ? '③ 收尾归一化写回!' : '③ 留在寄存器等下块') + '</text>');
      p.push('<text x="566" y="177" text-anchor="middle" font-size="10.5" fill="var(--fig-ink)">' + (isLast ? 'O/l=' + st.normO.toFixed(4) + ' (误差0!)' : 'FA-2 延迟除法不写HBM') + '</text>');

      root.querySelector("#w9-svg").innerHTML = p.join("");

      if (curStep === 0) {
        root.querySelector("#w9-note").textContent = "第 0 块进入片上 SRAM：直接以本块最大值 m = 1.20 初始化分母 l 与未归一化累加器 O_acc（FA-2 不急着除以 l，省掉循环内每步的除法！）。";
      } else if (curStep === 1) {
        root.querySelector("#w9-note").textContent = "第 1 块出现新高 3.00！我们无需回头重读第 0 块的 K/V——只需把寄存器里的旧 l 和旧 O_acc 同乘以 α = exp(1.20 − 3.00) = 0.1653，再把新块 P·V 加上即可！";
      } else if (curStep === 2) {
        root.querySelector("#w9-note").textContent = "第 2 块最大分数 2.20 ≤ 当前 m (3.00)，修正因子 α = exp(0) = 1.0000，旧累加器原封不动直接累加新块！";
      } else {
        root.querySelector("#w9-note").textContent = "全部 4 块扫完！此时仅执行 1 次 O_acc / l = " + st.normO.toFixed(5) + " 并写回 HBM——与把整张 N×N 矩阵写进显存再读回来的标准 3-Pass Attention（" + exact.out.toFixed(5) + "）数学上 100% 严格等价！";
      }
    }

    root.querySelector("#w9-btns").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-st]");
      if (!b) return;
      root.querySelectorAll("#w9-btns button").forEach(function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      curStep = parseInt(b.getAttribute("data-st"), 10);
      render();
    });

    render();
  };
})();
