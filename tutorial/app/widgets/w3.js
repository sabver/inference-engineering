/* W3 · 批处理时间线模拟（第 9 章）
   受保护文件。

   模型（简化，用来显示形状而非预测绝对值）：
     每一步耗时视为常数，统一记为 1 个「步」。
     静态批：整批的步数 = 批内最长请求的输出长度；所有请求在该时刻一起完成。
     按迭代：每条请求在自己的输出长度处完成；空出的位置立刻由队列补位。
   统计量：
     总步数        = 处理完全部请求所需的步数
     平均完成时间  = 各请求完成步数的平均
     位置利用率    = 实际有效占用 / (总步数 × 批容量)
   这是教学用的离散模拟，不含预填充、显存约束与抢占。

   机制出处（PLAN §8.2 要求标明）：
     迭代级调度与「谁结束谁补位」的做法出自 Orca，
     papers/03-serving-scheduling/orca-continuous-batching.pdf §4（p.8 起）。
     本组件只复现它的调度形状，不复现论文里的任何实测数字。
*/
function initW3(root) {
  root.innerHTML =
    '<div class="w-head">批处理时间线模拟</div>' +
    '<p class="w-sub">同一组请求，两种调度方式。看「平均完成时间」和「位置利用率」的差别。</p>' +
    '<div class="w-row"><label for="w3n">请求总数</label>' +
      '<input type="range" id="w3n" min="4" max="40" step="2" value="10"><span class="w-out" id="w3nv"></span></div>' +
    '<div class="w-row"><label for="w3c">批容量</label>' +
      '<input type="range" id="w3c" min="2" max="16" step="1" value="4"><span class="w-out" id="w3cv"></span></div>' +
    '<div class="w-row"><label for="w3s">长短悬殊</label>' +
      '<input type="range" id="w3s" min="1" max="40" step="1" value="20"><span class="w-out" id="w3sv"></span></div>' +
    '<svg id="w3svg" viewBox="0 0 640 150" style="width:100%;height:auto;margin-top:.6rem"></svg>' +
    '<div id="w3out" style="font:400 .84rem/1.8 var(--font-m);margin-top:.4rem"></div>';

  var q = function (s) { return root.querySelector(s); };

  function lengths(n, spread) {
    /* 固定序列，保证拖动滑块时结果稳定可比：大部分短，少数很长 */
    var out = [];
    for (var i = 0; i < n; i++) out.push(i % 5 === 4 ? 10 * spread : 10);
    return out;
  }

  function simStatic(lens, cap) {
    var steps = 0, finish = [], used = 0;
    for (var i = 0; i < lens.length; i += cap) {
      var grp = lens.slice(i, i + cap);
      var m = Math.max.apply(null, grp);
      grp.forEach(function (l) { finish.push(steps + m); used += l; });
      steps += m;
    }
    return { steps: steps, finish: finish, used: used, slots: steps * cap };
  }

  function simCont(lens, cap) {
    /* 容量固定，谁结束谁补位 */
    var queue = lens.slice(), running = [], t = 0, finish = [], used = 0;
    while (running.length < cap && queue.length) running.push({ left: queue.shift() });
    while (running.length) {
      t++;
      used += running.length;
      running.forEach(function (r) { r.left--; });
      running = running.filter(function (r) {
        if (r.left <= 0) { finish.push(t); return false; }
        return true;
      });
      while (running.length < cap && queue.length) running.push({ left: queue.shift() });
    }
    return { steps: t, finish: finish, used: used, slots: t * cap };
  }

  function bar(y, label, r, maxSteps, color) {
    var w = 540 * (r.steps / maxSteps);
    /* 条形到顶时 w=540，标签放在 94+w=634 处，而 viewBox 只有 640 宽——
       「410 步」这种标签直接被裁掉（第 4 轮）。
       条子长到放不下外面就把标签放进条子里，右对齐。 */
    var inside = 88 + w > 560;
    var tx = inside ? 88 + w - 8 : 94 + w;
    return '<text x="8" y="' + (y + 14) + '" font-size="11" fill="var(--fig-muted)">' + label + "</text>" +
      '<rect x="88" y="' + y + '" width="' + w + '" height="20" rx="3" fill="' + color + '" opacity="0.45"/>' +
      '<text x="' + tx + '" y="' + (y + 14) + '" font-size="10.5"' +
      (inside ? ' text-anchor="end" fill="var(--fig-ink)"' : ' fill="var(--fig-muted)"') +
      ">" + r.steps + " 步</text>";
  }

  function draw() {
    var n = +q("#w3n").value, cap = +q("#w3c").value, sp = +q("#w3s").value;
    q("#w3nv").textContent = n;
    q("#w3cv").textContent = cap;
    q("#w3sv").textContent = sp + "×";

    var lens = lengths(n, sp);
    var a = simStatic(lens, cap), b = simCont(lens, cap);
    var mx = Math.max(a.steps, b.steps);
    var avgA = a.finish.reduce(function (x, y) { return x + y; }, 0) / a.finish.length;
    var avgB = b.finish.reduce(function (x, y) { return x + y; }, 0) / b.finish.length;

    q("#w3svg").innerHTML =
      '<text x="8" y="14" font-size="11" fill="var(--fig-muted)">总耗时（步）</text>' +
      bar(28, "静态批", a, mx, "var(--fig-bad)") +
      bar(60, "按迭代", b, mx, "var(--fig-good)") +
      '<text x="8" y="116" font-size="11" fill="var(--fig-muted)">位置利用率</text>' +
      '<rect x="88" y="104" width="' + (540 * a.used / a.slots) + '" height="14" rx="3" fill="var(--fig-bad)" opacity="0.45"/>' +
      '<rect x="88" y="124" width="' + (540 * b.used / b.slots) + '" height="14" rx="3" fill="var(--fig-good)" opacity="0.45"/>' +
      '<text x="636" y="115" text-anchor="end" font-size="10.5" fill="var(--fig-muted)">' + (100 * a.used / a.slots).toFixed(0) + "%</text>" +
      '<text x="636" y="135" text-anchor="end" font-size="10.5" fill="var(--fig-muted)">' + (100 * b.used / b.slots).toFixed(0) + "%</text>";

    q("#w3out").innerHTML =
      "平均完成时间：静态 <b>" + avgA.toFixed(0) + "</b> 步 → 按迭代 <b style=\"color:var(--fig-good)\">" +
      avgB.toFixed(0) + "</b> 步（快 " + (avgA / avgB).toFixed(1) + "×）<br>" +
      '<span style="color:var(--muted)">' +
      (sp <= 3
        ? "长短接近时两者差别很小——这就是图 9-7 左端：等长负载看不出调度的价值。"
        : "注意总步数未必差很多，差的是<b>平均完成时间</b>——短请求不必再陪跑。") +
      "</span>";
  }

  ["#w3n", "#w3c", "#w3s"].forEach(function (s) { root.querySelector(s).addEventListener("input", draw); });
  draw();
}
