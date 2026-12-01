/* W7 · TP 通信成本（第 12 章）
   受保护文件。

   公式（来自 scaling-book inference.md「Distributing Inference Over Multiple Accelerators」
   的 Generation 一节，books/web-books/scaling-book/inference.md）：

     搬权重的时间   T_hbm = 2·D·F / (Y · W_hbm)      ← 被 Y 张卡分摊
     卡间通信时间   T_ici = 2·B·D / W_ici            ← 不被分摊
     通信成为瓶颈   Y > F / (B · beta)               beta = W_hbm / W_ici

   本组件不需要 D 和具体带宽，只需要 F、B、beta 三个量，因为上界只含这三个。
   每步时间按下式建模（量纲归一，用来看形状而非预测绝对值）：

     step(Y) = 1/Y + (Y > 1 ? B·beta/F + L_fixed·Y/Y_ref : 0)

   第一项是被分摊的权重加载，第二项是不被分摊的归约（由上面两条式子的比值得到），
   第三项是每层两次同步的固定延迟，它随卡数略增（环上跳数更多）——
   这一项是 scaling-book 附录 C「延迟受限通信」那个区间的来源，
   没有通用常数，这里取一个小值只为让曲线在右端下弯，与图 12-4 的形状一致。

   吞吐倍数 = step(1) / step(Y)。
   所以这里给出的是「形状和拐点位置」，绝对值请实测。 */
function initW7(root) {
  var FIXED = 0.012;         // 固定同步延迟的相对权重，见上面注释
  var YS = [1, 2, 4, 8, 16, 32, 64];

  root.innerHTML =
    '<div class="w-head">TP 通信成本</div>' +
    '<p class="w-sub">三个量决定你能切几刀：前馈维度、批大小、以及显存带宽比卡间带宽（β）。β 要自己量。</p>' +
    '<div class="w-row"><label for="w7f">前馈维度 F</label>' +
      '<input type="range" id="w7f" min="4096" max="32768" step="2048" value="16384"><span class="w-out" id="w7fv"></span></div>' +
    '<div class="w-row"><label for="w7b">批 token 数 B</label>' +
      '<input type="range" id="w7b" min="1" max="512" step="1" value="32"><span class="w-out" id="w7bv"></span></div>' +
    '<div class="w-row"><label for="w7e">β = 显存带宽 / 卡间带宽</label>' +
      '<input type="range" id="w7e" min="2" max="160" step="1" value="8"><span class="w-out" id="w7ev"></span></div>' +
    '<svg id="w7svg" viewBox="0 0 640 170" style="width:100%;height:auto;margin-top:.6rem"></svg>' +
    '<div id="w7out" style="font:400 .84rem/1.8 var(--font-m);margin-top:.4rem"></div>';

  var q = function (s) { return root.querySelector(s); };

  function step(Y, F, B, beta) {
    /* 单卡没有卡间通信，也没有每层两次同步。原先这两项在 Y=1 上照扣，
       而 base = step(1) 就是加速比的分子，于是单卡被白白罚了一刀（第 4 轮）。 */
    if (Y <= 1) return 1;
    return 1 / Y + (B * beta / F) + FIXED * Y / 8;
  }

  function draw() {
    var F = +q("#w7f").value, B = +q("#w7b").value, beta = +q("#w7e").value;
    q("#w7fv").textContent = F.toLocaleString();
    q("#w7bv").textContent = B;
    q("#w7ev").textContent = beta;

    var bound = F / (B * beta);                    // TP 上界
    var base = step(1, F, B, beta);
    var sp = YS.map(function (Y) { return base / step(Y, F, B, beta); });

    /* 最优卡数：吞吐倍数最大的那一档 */
    var bestI = 0;
    sp.forEach(function (v, i) { if (v > sp[bestI]) bestI = i; });

    var maxY = Math.max(2, Math.max.apply(null, sp));
    var X = function (i) { return 70 + i * 86; };
    var Yc = function (v) { return 130 - 106 * (v / maxY); };

    var parts = [];
    parts.push('<line x1="62" y1="130" x2="616" y2="130" stroke="var(--fig-ink)" stroke-width="1.2"/>');
    parts.push('<line x1="62" y1="130" x2="62" y2="16" stroke="var(--fig-ink)" stroke-width="1.2"/>');
    parts.push('<text x="8" y="22" font-size="10.5" fill="var(--fig-muted)">吞吐倍数</text>');
    parts.push('<text x="340" y="160" text-anchor="middle" font-size="11" fill="var(--fig-muted)">TP 度数</text>');

    /* 理想线性参考 */
    var ideal = YS.map(function (Y, i) {
      return (i ? "L" : "M") + X(i) + " " + Yc(Math.min(Y, maxY));
    }).join(" ");
    parts.push('<path d="' + ideal + '" fill="none" stroke="var(--fig-line)" stroke-width="1.4" stroke-dasharray="4 4"/>');

    var d = sp.map(function (v, i) {
      return (i ? "L" : "M") + X(i) + " " + Yc(v).toFixed(1);
    }).join(" ");
    parts.push('<path d="' + d + '" fill="none" stroke="var(--fig-a)" stroke-width="2.3"/>');

    YS.forEach(function (Y, i) {
      var on = i === bestI;
      parts.push('<circle cx="' + X(i) + '" cy="' + Yc(sp[i]).toFixed(1) + '" r="' + (on ? 5 : 3) +
        '" fill="' + (on ? "var(--fig-good)" : "var(--fig-a)") + '"/>');
      parts.push('<text x="' + X(i) + '" y="146" text-anchor="middle" font-size="10.5" fill="' +
        (on ? "var(--fig-good)" : "var(--fig-muted)") + '">' + Y + "</text>");
      parts.push('<text x="' + X(i) + '" y="' + (Yc(sp[i]) - 9).toFixed(1) +
        '" text-anchor="middle" font-size="10" fill="var(--fig-muted)">' + sp[i].toFixed(1) + "×</text>");
    });

    /* 上界竖线 */
    if (bound >= 1 && bound <= 64) {
      var bi = Math.log(bound) / Math.log(2);       // 在 1,2,4,…64 的等距刻度上的位置
      var bx = 70 + bi * 86;
      parts.push('<line x1="' + bx.toFixed(1) + '" y1="16" x2="' + bx.toFixed(1) +
        '" y2="130" stroke="var(--fig-warn)" stroke-width="1.5" stroke-dasharray="3 3"/>');
      /* 上界落在 64 路（bx=586）时标签从 591 起、约 60px 宽，会越出 640 的 viewBox
         右边 9.6px——默认参数 F=16384、B=32、β=32 正好就是这一档（第 4 轮）。
         贴着右边时改成右对齐画在竖线左侧。 */
      var flip = bx + 5 + 62 > 640;
      parts.push('<text x="' + (flip ? (bx - 5).toFixed(1) : (bx + 5).toFixed(1)) +
        '" y="28" font-size="10.5"' + (flip ? ' text-anchor="end"' : "") +
        ' fill="var(--fig-warn)">上界 ' + bound.toFixed(1) + " 路</text>");
    }

    q("#w7svg").innerHTML = parts.join("");

    var note;
    if (bound < 2) {
      note = "上界不到 2 路：<b>这台机器上 TP 根本不划算</b>。要么减小批（B 在分母上），要么换互联更快的机器，要么改用多副本。";
    } else if (bound < 5) {
      note = "上界只有几路——典型的 PCIe 机器。<b>加到第 4 张卡之前一定要实测</b>，不要照搬 NVLink 机器上的配置。";
    } else if (bound > 32) {
      note = "上界很高，说明互联相对显存带宽很快（NVLink 量级）或批很小。这时候<b>限制你的多半不是通信而是 KV 头数</b>——切得比 KV 头还多会需要额外手段。";
    } else {
      note = "中间地带。按公式切到上界附近是安全的，再往上就要开始权衡吞吐和延迟了。";
    }

    q("#w7out").innerHTML =
      "TP 上界 Y ≤ F/(B·β) = <b>" + bound.toFixed(1) + "</b> 路（通信<i>开始</i>成为瓶颈的位置）　·　曲线峰值在 <b style=\"color:var(--fig-good)\">" +
      YS[bestI] + " 路</b>（" + sp[bestI].toFixed(2) + "×，理想应为 " + YS[bestI] +
      "×）—— 两者含义不同，峰值靠后不代表切到那里划算<br>" +
      '<span style="color:var(--muted)">' + note +
      " 把 B 加大一倍，上界就减半——追吞吐和追延迟的 TP 度数本来就该不一样。</span>";
  }

  ["#w7f", "#w7b", "#w7e"].forEach(function (s) { root.querySelector(s).addEventListener("input", draw); });
  draw();
}
