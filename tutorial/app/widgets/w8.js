/* W8 · 容量与成本规划（第 13 章）
   受保护文件。

   公式（来自 handbook infrastructure-and-operations/build-and-maintenance-cost.md
   「How to measure inference cost」一节）：

     每百万 token 成本 = GPU 每小时成本 × 1e6 / (每秒 token 数 × 3600)

   副本数按峰值并发倒推（本章 s-quant 那条式子）：
     每请求 token 数   = 输入 + 输出
     峰值 token/s      = 峰值 QPS × 每请求 token 数
     需要的副本数      = ceil(峰值 token/s / (单副本 token/s × 可用率))
     可用率            = 1 − 余量，余量按冷启动留（本章 s-quant）

   日均口径按峰谷比折算：
     日均 token/s = 峰值 token/s / 峰谷比
   卡数按峰值配、token 按日均产出，所以日均口径的每 token 成本更高——
   这个差额就是 handbook 那张「有效成本」表在说的事（1.33 → 4.42 美元那一组）。

   单副本吞吐和卡时价必须换成你自己的数：吞吐要在你的 SLO 下实测，
   价格天天变。这里的默认值只是让组件打开就能用。 */
function initW8(root) {
  root.innerHTML =
    '<div class="w-head">容量与成本规划</div>' +
    '<p class="w-sub">从峰值流量倒推卡数和每百万 token 成本。注意峰谷比那一格——它通常比任何引擎调参都重要。</p>' +
    '<div class="w-row"><label for="w8q">峰值 QPS</label>' +
      '<input type="range" id="w8q" min="1" max="200" step="1" value="20"><span class="w-out" id="w8qv"></span></div>' +
    '<div class="w-row"><label for="w8t">每请求 token 数</label>' +
      '<input type="range" id="w8t" min="100" max="8000" step="100" value="1200"><span class="w-out" id="w8tv"></span></div>' +
    '<div class="w-row"><label for="w8r">单副本吞吐 token/s</label>' +
      '<input type="range" id="w8r" min="200" max="12000" step="200" value="2000"><span class="w-out" id="w8rv"></span></div>' +
    '<div class="w-row"><label for="w8p">单副本卡时成本 $/h</label>' +
      '<input type="range" id="w8p" min="1" max="60" step="1" value="12"><span class="w-out" id="w8pv"></span></div>' +
    '<div class="w-row"><label for="w8h">预留余量 %</label>' +
      '<input type="range" id="w8h" min="0" max="50" step="5" value="25"><span class="w-out" id="w8hv"></span></div>' +
    '<div class="w-row"><label for="w8d">峰谷比（峰值 ÷ 日均）</label>' +
      '<input type="range" id="w8d" min="10" max="60" step="1" value="33"><span class="w-out" id="w8dv"></span></div>' +
    '<svg id="w8svg" viewBox="0 0 640 120" style="width:100%;height:auto;margin-top:.6rem"></svg>' +
    '<div id="w8out" style="font:400 .84rem/1.8 var(--font-m);margin-top:.4rem"></div>';

  var q = function (s) { return root.querySelector(s); };

  function draw() {
    var qps = +q("#w8q").value;
    var tpr = +q("#w8t").value;
    var rtps = +q("#w8r").value;
    var price = +q("#w8p").value;
    var head = +q("#w8h").value / 100;
    var ratio = +q("#w8d").value / 10;          // 1.0 – 6.0

    q("#w8qv").textContent = qps;
    q("#w8tv").textContent = tpr.toLocaleString();
    q("#w8rv").textContent = rtps.toLocaleString();
    q("#w8pv").textContent = "$" + price;
    q("#w8hv").textContent = (head * 100).toFixed(0) + "%";
    q("#w8dv").textContent = ratio.toFixed(1) + "×";

    var peakTps = qps * tpr;
    var usable = rtps * (1 - head);
    var replicas = Math.max(1, Math.ceil(peakTps / usable));
    var costPerHour = replicas * price;

    var costPeak = costPerHour * 1e6 / (peakTps * 3600);
    var avgTps = peakTps / ratio;
    var costAvg = costPerHour * 1e6 / (avgTps * 3600);

    /* 没有余量时要几个副本 —— 用来显示余量的价格 */
    var bare = Math.max(1, Math.ceil(peakTps / rtps));

    var parts = [];
    var W = 520, x0 = 92;
    var maxC = Math.max(costAvg, costPeak);

    parts.push('<text x="8" y="26" font-size="11" fill="var(--fig-muted)">峰值口径</text>');
    parts.push('<rect x="' + x0 + '" y="14" width="' + W + '" height="18" rx="3" fill="var(--fig-line)" opacity="0.25"/>');
    parts.push('<rect x="' + x0 + '" y="14" width="' + (W * costPeak / maxC).toFixed(1) +
      '" height="18" rx="3" fill="var(--fig-good)" opacity="0.5"/>');
    parts.push('<text x="' + (x0 + 8) + '" y="27" font-size="11" fill="var(--fig-ink)">$' +
      costPeak.toFixed(2) + " / 百万 token</text>");

    parts.push('<text x="8" y="62" font-size="11" fill="var(--fig-muted)">日均口径</text>');
    parts.push('<rect x="' + x0 + '" y="50" width="' + W + '" height="18" rx="3" fill="var(--fig-line)" opacity="0.25"/>');
    parts.push('<rect x="' + x0 + '" y="50" width="' + (W * costAvg / maxC).toFixed(1) +
      '" height="18" rx="3" fill="var(--fig-bad)" opacity="0.45"/>');
    parts.push('<text x="' + (x0 + 8) + '" y="63" font-size="11" fill="var(--fig-ink)">$' +
      costAvg.toFixed(2) + " / 百万 token</text>");

    parts.push('<text x="' + x0 + '" y="92" font-size="11.5" fill="var(--fig-bad)">两条的差额 ' +
      (costAvg - costPeak).toFixed(2) + " 美元，全部来自卡按峰值配、token 按日均产出。</text>");
    parts.push('<text x="' + x0 + '" y="110" font-size="11" fill="var(--fig-muted)">峰谷比拖到 1.0 看一眼——那是完美错峰的理论下限。</text>');

    q("#w8svg").innerHTML = parts.join("");

    var note;
    if (ratio >= 3) {
      note = "峰谷比 " + ratio.toFixed(1) + "× 意味着<b>大部分卡时是空转的</b>。这一项的改善空间（错峰、填谷、缩容到零）通常比引擎调参大一个量级——先做它。";
    } else if (ratio >= 1.8) {
      note = "峰谷比还有压缩空间。离线批处理任务安排到低谷，或者利用多区域的时区差（第 13 章图 13-6）。";
    } else {
      note = "峰谷比已经很好了。这时候引擎调参和单卡吞吐优化才真正值得花时间。";
    }

    q("#w8out").innerHTML =
      "需要 <b>" + replicas + "</b> 个副本（不留余量只需 " + bare + " 个，<b>余量的价格是 " +
      (replicas - bare) + " 个副本</b>）　·　峰值 " + (peakTps / 1000).toFixed(1) +
      "k token/s　·　总 <b>$" + costPerHour.toFixed(0) + "/小时</b><br>" +
      '<span style="color:var(--muted)">' + note + "</span>";
  }

  ["#w8q", "#w8t", "#w8r", "#w8p", "#w8h", "#w8d"].forEach(function (s) {
    root.querySelector(s).addEventListener("input", draw);
  });
  draw();
}
