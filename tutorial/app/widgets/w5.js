/* W5 · 投机解码经济学（第 11 章）
   受保护文件。

   公式（两条，都来自 Leviathan et al.，papers/04-speculative-decoding/speculative-decoding-leviathan.pdf）：

     接受长度（§3.1 式 (1)，p.3）
       tau = (1 - alpha^(gamma+1)) / (1 - alpha)
       alpha = 1 时取极限 tau = gamma + 1

     墙钟加速比（§3.3，p.4）
       speedup = tau / (gamma * c + 1)
       c 为草稿模型单次前向相对目标模型单次前向的成本比

   盈亏平衡 alpha：令 speedup = 1，即 tau = gamma*c + 1，对 alpha 二分求解。
   gamma*c >= gamma 时无解（草稿和目标一样贵），此时任何 alpha 都亏。

   这两条式子假设各位置的接受事件独立同分布（原文 §3.2 的简化假设），
   并且忽略了树形验证、显存挤占与并发影响——后两者见第 11 章失效边界。
   所以这里算出的是「上界形状」，不是对你机器的预测。 */
function initW5(root) {
  root.innerHTML =
    '<div class="w-head">投机解码经济学</div>' +
    '<p class="w-sub">两个旋钮（猜几个、草稿多贵）加一个量出来的数（接受率），决定开了是赚还是亏。</p>' +
    '<div class="w-row"><label for="w5a">接受率 α</label>' +
      '<input type="range" id="w5a" min="5" max="95" step="1" value="70"><span class="w-out" id="w5av"></span></div>' +
    '<div class="w-row"><label for="w5g">投机长度 γ</label>' +
      '<input type="range" id="w5g" min="1" max="12" step="1" value="4"><span class="w-out" id="w5gv"></span></div>' +
    '<div class="w-row"><label for="w5c">草稿成本比 c</label>' +
      '<input type="range" id="w5c" min="2" max="60" step="1" value="10"><span class="w-out" id="w5cv"></span></div>' +
    '<svg id="w5svg" viewBox="0 0 640 160" style="width:100%;height:auto;margin-top:.6rem"></svg>' +
    '<div id="w5out" style="font:400 .84rem/1.8 var(--font-m);margin-top:.4rem"></div>';

  var q = function (s) { return root.querySelector(s); };

  function tau(a, g) {
    if (a >= 0.9999) return g + 1;
    return (1 - Math.pow(a, g + 1)) / (1 - a);
  }

  function speedup(a, g, c) {
    return tau(a, g) / (g * c + 1);
  }

  /* 盈亏平衡 alpha：二分。tau 对 alpha 单调递增，所以可以二分 */
  function breakeven(g, c) {
    var target = g * c + 1;
    if (tau(0.99999, g) < target) return null;      // 连 alpha→1 都回不了本
    var lo = 0, hi = 1;
    for (var i = 0; i < 60; i++) {
      var m = (lo + hi) / 2;
      if (tau(m, g) < target) lo = m; else hi = m;
    }
    return hi;
  }

  function draw() {
    var a = +q("#w5a").value / 100;
    var g = +q("#w5g").value;
    var c = +q("#w5c").value / 100;

    q("#w5av").textContent = a.toFixed(2);
    q("#w5gv").textContent = g;
    q("#w5cv").textContent = c.toFixed(2);

    var t = tau(a, g);
    var sp = speedup(a, g, c);
    var be = breakeven(g, c);
    var cap = 1 / (1 - a);                 // tau 的上限

    /* 曲线：当前 gamma、c 下，speedup 随 alpha 变化 */
    /* 曲线要盖住滑块的整个范围。原先只画到 0.92，而滑块能到 0.95，
       于是最右边三档的圆点落在曲线之外（第 4 轮）。 */
    var AMIN = +q("#w5a").min / 100, AMAX = +q("#w5a").max / 100;
    var pts = [], i, NS = 96;
    for (i = 0; i <= NS; i++) {
      var av = AMIN + (AMAX - AMIN) * i / NS;
      pts.push([av, speedup(av, g, c)]);
    }
    var maxY = Math.max(2.2, Math.max.apply(null, pts.map(function (p) { return p[1]; })));
    var X = function (av) { return 70 + 520 * av; };
    var Y = function (sv) { return 126 - 104 * (sv / maxY); };

    var parts = [];
    parts.push('<line x1="70" y1="126" x2="600" y2="126" stroke="var(--fig-ink)" stroke-width="1.2"/>');
    parts.push('<line x1="70" y1="126" x2="70" y2="16" stroke="var(--fig-ink)" stroke-width="1.2"/>');
    parts.push('<text x="334" y="150" text-anchor="middle" font-size="11" fill="var(--fig-muted)">接受率 α</text>');
    parts.push('<text x="8" y="22" font-size="11" fill="var(--fig-muted)">加速比</text>');

    /* 1x 参考线 */
    parts.push('<line x1="70" y1="' + Y(1) + '" x2="600" y2="' + Y(1) +
      '" stroke="var(--fig-bad)" stroke-width="1.2" stroke-dasharray="5 4"/>');
    parts.push('<text x="604" y="' + (Y(1) + 4) + '" font-size="10.5" fill="var(--fig-bad)">1×</text>');

    var d = pts.map(function (p, k) {
      return (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1);
    }).join(" ");
    parts.push('<path d="' + d + '" fill="none" stroke="var(--fig-a)" stroke-width="2.2"/>');

    /* 盈亏平衡竖线 */
    if (be !== null && be < 0.96) {
      parts.push('<line x1="' + X(be).toFixed(1) + '" y1="16" x2="' + X(be).toFixed(1) +
        '" y2="126" stroke="var(--fig-warn)" stroke-width="1.4" stroke-dasharray="3 3"/>');
      parts.push('<text x="' + (X(be) + 5).toFixed(1) +
        '" y="28" font-size="10.5" fill="var(--fig-warn)">盈亏点 ' + be.toFixed(2) + "</text>");
    }

    /* 当前工作点 */
    parts.push('<circle cx="' + X(a).toFixed(1) + '" cy="' + Y(sp).toFixed(1) +
      '" r="5" fill="' + (sp >= 1 ? "var(--fig-good)" : "var(--fig-bad)") +
      '" stroke="var(--fig-surface)" stroke-width="1.4"/>');

    parts.push('<text x="70" y="140" font-size="10" fill="var(--fig-muted)">0</text>');
    parts.push('<text x="330" y="140" font-size="10" fill="var(--fig-muted)">0.5</text>');
    parts.push('<text x="590" y="140" font-size="10" fill="var(--fig-muted)">1.0</text>');

    q("#w5svg").innerHTML = parts.join("");

    var verdict;
    if (sp >= 1.5) verdict = "值得开。";
    else if (sp >= 1.1) verdict = "有收益，但不大——先确认这点收益在真实并发下还剩多少。";
    else if (sp >= 1) verdict = "基本打平。开它只增加复杂度，不如不开。";
    else verdict = "净亏损：开了比不开更慢。";

    var hint;
    var EPS = 1e-9;
    var bg = 1, bs = speedup(a, 1, c), gg;
    for (gg = 1; gg <= 12; gg++) {
      if (speedup(a, gg, c) > bs) { bs = speedup(a, gg, c); bg = gg; }
    }
    if (be === null) {
      hint = "这个 c 下无论 α 多高都回不了本——草稿模型太贵了（γ×c ≥ γ），换更小的草稿。";
    } else if (sp < 1 - EPS) {
      /* 2026-11-30（第 5 轮复查收尾）：三分支严格区分 α < c / α = c / α > c，
         消除 α === c 且 γ ≥ 2 时前句说「连 γ=1 都亏」后句又说「γ=1 就能回本（1.00×）」的自相矛盾。 */
      if (a < c - EPS) {
        hint = "当前 α 在盈亏点左侧（要到 " + be.toFixed(2) + " 才回本）。" +
          "而且 <b>α &lt; c</b>（" + a.toFixed(2) + " &lt; " + c.toFixed(2) +
          "）——<b>这种情况下不管 γ 取多大都回不了本</b>，连 γ=1 都亏：" +
          "草稿省下的时间还不够付它自己的成本。只能提高 α 或降低 c。" +
          " γ 从 1 到 12 扫一遍，最好的是 <b>γ = " + bg + "</b>，净加速 <b>" + bs.toFixed(2) +
          "×</b>，仍然亏损。";
      } else if (Math.abs(a - c) <= EPS) {
        hint = "当前 α 在盈亏点左侧（要到 " + be.toFixed(2) + " 才回本）。" +
          "且 <b>α = c</b>（" + a.toFixed(2) + " = " + c.toFixed(2) +
          "）——<b>最高只能在 γ = 1 时 1.00× 打平，拿不到净加速</b>，任何 γ ≥ 2 都会净亏。" +
          " 想真正赚到加速，必须提高 α 或降低 c（让 α &gt; c）。";
      } else {
        hint = "当前 α 在盈亏点左侧（要到 " + be.toFixed(2) + " 才回本）。" +
          "但 <b>α &gt; c</b>（" + a.toFixed(2) + " &gt; " + c.toFixed(2) +
          "），所以<b>不是「怎么调都没救」</b>——问题出在 γ 取大了。" +
          " γ 从 1 到 12 扫一遍，最好的是 <b>γ = " + bg + "</b>，净加速 <b>" + bs.toFixed(2) +
          "×</b>" + (bs > 1 + EPS ? "——<b>光把 γ 调到这里就能获得净加速</b>。" : "，勉强打平。");
      }
    } else if (Math.abs(a - c) <= EPS) {
      hint = "此时 <b>α = c</b>（" + a.toFixed(2) + " = " + c.toFixed(2) +
        "），γ = 1 刚好 1.00× 打平；<b>再加大 γ 反而会净亏</b>，想提速必须提高 α 或降低 c。";
    } else {
      var nextSp = g < 12 ? speedup(a, g + 1, c) : sp;
      if (t > 0.9 * cap || nextSp <= sp + EPS) {
        hint = (t > 0.9 * cap
          ? "τ 已经逼近上限 1/(1−α) = " + cap.toFixed(2) + "（现在 " + t.toFixed(2) + "），"
          : "当前 γ 已经到达或越过收益顶点，") +
          "<b>再加大 γ 几乎只增加成本、净加速反而会下降</b>" +
          (bg !== g && bs > sp + 0.005 ? "（1–12 中最优是 <b>γ = " + bg + "</b>，净加速 <b>" + bs.toFixed(2) + "×</b>）" : "") + "。";
      } else {
        hint = "τ 离上限 " + cap.toFixed(2) + " 还有距离，<b>调大 γ 还能再赚一点</b>" +
          (bg > g ? "（1–12 中最优是 <b>γ = " + bg + "</b>，净加速 <b>" + bs.toFixed(2) + "×</b>）" : "") + "。";
      }
    }

    q("#w5out").innerHTML =
      "接受长度 τ = <b>" + t.toFixed(2) + "</b>　·　一轮代价 γc+1 = <b>" + (g * c + 1).toFixed(2) +
      "</b>　·　净加速 <b style=\"color:" + (sp >= 1 ? "var(--fig-good)" : "var(--fig-bad)") + '">' +
      sp.toFixed(2) + "×</b>" +
      (be !== null ? "　·　盈亏平衡 α = <b>" + be.toFixed(2) + "</b>" : "") + "<br>" +
      '<span style="color:var(--muted)">' + verdict + " " + hint + "</span>";
  }

  ["#w5a", "#w5g", "#w5c"].forEach(function (s) { root.querySelector(s).addEventListener("input", draw); });
  draw();
}
