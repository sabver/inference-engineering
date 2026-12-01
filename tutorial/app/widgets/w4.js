/* W4 · 分块预填充调参（第 9 章）
   受保护文件。

   模型（2026-11-29 第 4 轮重建，直接用第 9 章正文那条式子）：
     每步 token 预算 B、长提示词 P、在跑请求数 D（每条每步恰好 1 个 token）
     留给预填充搭车的额度    = B − D                （前提 D < B）
     预填充步数              steps = ceil(P / (B − D))
     每步耗时随批内 token 数线性增长              t(n) = T0 + K·n
       纯 decode 一步        t_dec = T0 + K·D
       混合批**满载**一步    t_hyb = T0 + K·B      ← token 预算卡住的就是这个
     新请求首字              TTFT = Σ 各步的实际耗时
                             第 i 步实际处理 D + min(B−D, 剩余 prefill) 个 token
     在跑请求的逐字间隔      ITL  = T0 + K·(D + min(B−D, P))（该请求触发的实际单步峰值）

   **尾步必须按实际剩余量计费**：第 6 轮之前这里写的是 `TTFT = steps × t_hyb`，
   把只剩几个 token 的最后一步也按满载 B 收钱。P=4096、D=8、B=4096 时第二步
   其实只剩 **8 个** prefill token，却按 4096 算，多收了 4080 个不存在的 token、
   TTFT 虚高 122 ms。**而且我在这个 bug 上面搭了一句结论**：
   「首字不是越切越好，中间有个最小值」——真实的 TTFT 随 B **单调非增**，
   那个「最小值」完全是计费 bug 造出来的。
   切太粗真正的代价在 **ITL**（在跑的请求每个字都要多等），不在新请求的 TTFT。
   2026-11-30（第 5 轮复查收尾）：当提示词短于单步额度（P < B − D）时，只需 1 步且只处理 D + P 个 token，
   若 ITL 仍按未发生过的满载 B 报出，会出现 TTFT < ITL；改为实际单步峰值 tPeak 后，
   全参数空间严格满足 TTFT ≥ ITL（steps = 1 时两者相等）；
   而 D 变大 → 额度变小 → 步数变多 → TTFT 变长。

   **上一版的模型是错的，记在这里免得改回去**：它用
   share = chunk/(chunk + R·64)、itl = step/(1−share)，
   于是 R 从 1 加到 32 时 ITL 从 180 ms 掉到 25 ms——**并发越高反而越顺，方向反了**；
   而 chunk = P 时还会给出 TTFT = 20 ms < ITL = 400 ms 这种不可能的组合。

   T0 / K 是量级参考（T0 = 12 ms 的固定开销，K = 0.03 ms/token），换成你实测的值结论不变。

   机制出处（PLAN §8.2 要求标明）：
     分块预填充与无停顿批处理出自 Sarathi-Serve §4.1–4.2，
     papers/03-serving-scheduling/sarathi-serve-chunked-prefill.pdf（p.7–8）；
     「混合批一步比纯 decode 一步更贵」正是该文图 9（p.8）在量的东西。
     此处的绝对值是示意，不是论文数据。
*/
function initW4(root) {
  var CHUNKS = [128, 256, 512, 1024, 2048, 4096];
  var T0 = 12, K = 0.03;        // 每步固定开销 ms、每 token 边际成本 ms

  root.innerHTML =
    '<div class="w-head">分块预填充调参</div>' +
    '<p class="w-sub">往左拧，老用户顺畅、新用户等得久；往右拧，反过来。找你能接受的那个点。</p>' +
    '<div class="w-row"><label for="w4c">块大小</label>' +
      '<input type="range" id="w4c" min="0" max="5" step="1" value="2"><span class="w-out" id="w4cv"></span></div>' +
    '<div class="w-row"><label for="w4p">提示词长度</label>' +
      '<input type="range" id="w4p" min="512" max="16384" step="512" value="4096"><span class="w-out" id="w4pv"></span></div>' +
    '<div class="w-row"><label for="w4r">在跑请求数</label>' +
      '<input type="range" id="w4r" min="1" max="256" step="1" value="8"><span class="w-out" id="w4rv"></span></div>' +
    '<svg id="w4svg" viewBox="0 0 640 130" style="width:100%;height:auto;margin-top:.6rem"></svg>' +
    '<div id="w4out" style="font:400 .84rem/1.8 var(--font-m);margin-top:.4rem"></div>';

  var q = function (s) { return root.querySelector(s); };

  function calc(B, P, D) {
    var room = B - D;                       // 一步里留给预填充的额度
    var tHyb = T0 + K * B;                  // 混合批满载一步（饿死分支对照用）
    var tDec = T0 + K * D;                  // 纯 decode 一步（对照）
    if (room <= 0) {
      return { steps: Infinity, ttft: Infinity, itl: tHyb, tDec: tDec, room: room, starved: true };
    }
    var steps = Math.ceil(P / room);
    /* 该请求实际触发的单步峰值耗时：P < room 时只跑 1 步（D + P 个 token），
       不再按未发生过的满载 B 报 ITL，从而在全参数空间严格保证 TTFT ≥ ITL（2026-11-30）。 */
    var tPeak = T0 + K * (D + Math.min(room, P));
    /* 逐步累加，尾步按**实际剩余**的 prefill token 计费，不按满预算（第 6 轮）。 */
    var rem = P, ttft = 0;
    while (rem > 0) {
      var pre = Math.min(room, rem);
      ttft += T0 + K * (D + pre);
      rem -= pre;
    }
    return { steps: steps, ttft: ttft, itl: tPeak, tDec: tDec, room: room, starved: false };
  }

  function draw() {
    var chunk = CHUNKS[+q("#w4c").value];
    var P = +q("#w4p").value, R = +q("#w4r").value;
    q("#w4cv").textContent = chunk;
    q("#w4pv").textContent = P.toLocaleString();
    q("#w4rv").textContent = R;

    var cur = calc(chunk, P, R);
    var all = CHUNKS.map(function (c) { return calc(c, P, R); });
    var fin = all.filter(function (x) { return isFinite(x.ttft); });
    var maxT = fin.length ? Math.max.apply(null, fin.map(function (x) { return x.ttft; })) : 1;
    var maxI = Math.max.apply(null, all.map(function (x) { return x.itl; }));

    var parts = ['<text x="8" y="14" font-size="11" fill="var(--fig-muted)">各档块大小下的两个指标</text>'];
    CHUNKS.forEach(function (c, i) {
      var x = 50 + i * 100, r = all[i];
      var hT = isFinite(r.ttft) ? 60 * (r.ttft / maxT) : 60, hI = 60 * (r.itl / maxI);
      var on = c === chunk;
      parts.push('<rect x="' + x + '" y="' + (88 - hT) + '" width="26" height="' + hT +
        '" rx="2" fill="var(--fig-' + (r.starved ? "bad" : "a") + '" opacity="' + (on ? 0.8 : 0.3) + '"/>');
      parts.push('<rect x="' + (x + 30) + '" y="' + (88 - hI) + '" width="26" height="' + hI +
        '" rx="2" fill="var(--fig-b)" opacity="' + (on ? 0.8 : 0.3) + '"/>');
      parts.push('<text x="' + (x + 28) + '" y="104" text-anchor="middle" font-size="10" fill="' +
        (on ? "var(--fig-ink)" : "var(--fig-muted)") + '">' + c + "</text>");
    });
    parts.push('<rect x="50" y="116" width="12" height="10" fill="var(--fig-a)" opacity="0.7"/>');
    parts.push('<text x="68" y="125" font-size="10.5" fill="var(--fig-muted)">新请求首字延迟</text>');
    parts.push('<rect x="190" y="116" width="12" height="10" fill="var(--fig-b)" opacity="0.7"/>');
    parts.push('<text x="208" y="125" font-size="10.5" fill="var(--fig-muted)">在跑请求逐字间隔</text>');
    q("#w4svg").innerHTML = parts.join("");

    q("#w4out").innerHTML = cur.starved
      ? "<b>在跑的请求数已经顶到 token 预算</b>（D = " + R + " ≥ B = " + chunk +
        "）：这一步<b>一个预填充 token 都搭不上</b>，新请求只能干等。" +
        '<br><span style="color:var(--muted)">这正是式子里 B − D 当分母的意思。' +
        "把预算调大，或者限制并发。</span>"
      : "预填充要 <b>" + cur.steps + "</b> 步（每步能搭 " + cur.room +
        " 个 token）　·　新请求首字 <b>" + (cur.ttft / 1000).toFixed(2) +
        " s</b>　·　在跑请求逐字 <b>" + cur.itl.toFixed(1) + " ms</b>" +
        "（纯 decode 一步只要 " + cur.tDec.toFixed(1) + " ms，<b>贵了 " +
        (cur.itl / cur.tDec).toFixed(1) + "×</b>）<br>" +
        '<span style="color:var(--muted)">' +
        (chunk >= 2048
          ? "块很大：一步装得下更多预填充，所以步数少；但<b>每一步本身变长</b>，在跑的请求每个字都要多等——接近「不切」的行为。"
          : chunk <= 256
            ? "块很小：每步很短，在跑的请求几乎不受影响；代价是<b>步数多</b>，新请求的首字被拖长。"
            : "中间地带。") +
        " <b>注意两个指标是反向的</b>：块越大，步数越少、<b>首字越快</b>（上面这一列单调往下走），" +
        "代价是每一步越长、<b>在跑请求的逐字间隔越差</b>。" +
        "<b>所以这里没有「首字的最优块大小」可找</b>——真正要权衡的是「新请求等多久」对" +
        "「老用户卡不卡」，甜区取决于你的提示词长度分布和 SLO，必须自己测。</span>";
  }

  ["#w4c", "#w4p", "#w4r"].forEach(function (s) { root.querySelector(s).addEventListener("input", draw); });
  draw();
}
