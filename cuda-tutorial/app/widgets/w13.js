/* W13 · OpenAI Triton 2D 指针广播 & L2 GROUP_M Swizzle 交互探索器（Ch12）
   拆解初学者读 Triton GEMM 最容易看晕的两段核心语法：
     1. 左侧：4×4 输出块网格（16 个 Program）在 GROUP_M = 1 / 2 / 4 下的组内列主序派发顺序 pid → (pid_m, pid_n)
     2. 右侧：2D 指针广播 offs_m[:, None] * K + offs_k[None, :]（严格使用 2 的幂次 BLOCK_M=2, BLOCK_K=4, K=8） */
(function () {
  "use strict";

  window.initW13 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W13 · Triton 拆解台</span>2D 指针广播与 <code>GROUP_M</code> L2 Swizzle 步进探针</div>' +
      '<div class="w-sub">拖动 <code>pid (0..15)</code> 并切换 <code>GROUP_M = 1 / 2 / 4</code>，亲眼看清 Triton GEMM 里那 5 行取模公式到底把 <code>pid</code> 派到了 4×4 网格的哪一块！</div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.45rem" id="w13-grp">' +
        '<span style="font-size:.82rem;color:var(--muted);margin-right:.2rem">L2 分组宽 GROUP_M：</span>' +
        '<button type="button" class="mp-btn" data-g="1">GROUP_M = 1（常规逐行横扫）</button>' +
        '<button type="button" class="mp-btn on" data-g="2">GROUP_M = 2（两行一组列主序!）</button>' +
        '<button type="button" class="mp-btn" data-g="4">GROUP_M = 4（整列竖扫）</button>' +
      '</div>' +
      '<div class="w-row" style="margin-top:.35rem"><label for="w13-pid">当前 Program ID</label>' +
        '<input id="w13-pid" type="range" min="0" max="15" step="1" value="3">' +
        '<span class="w-out" id="w13-pid-v">pid = 3</span></div>' +
      '<div class="w-stats" id="w13-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w13-svg" viewBox="0 0 680 230" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="Triton 4x4 输出块在 GROUP_M 重排下的派发顺序以及 2D 指针广播地址矩阵示意"></svg></div>' +
      '<p class="w-note" id="w13-note"></p>';

    var grp = 2;
    var elPid = root.querySelector("#w13-pid");
    var NUM_M = 4, NUM_N = 4;

    function pidToCoord(pid, G) {
      var numInGrp = G * NUM_N;
      var grpId = Math.floor(pid / numInGrp);
      var firstM = grpId * G;
      var grpSizeM = Math.min(NUM_M - firstM, G);
      var pidM = firstM + ((pid % numInGrp) % grpSizeM);
      var pidN = Math.floor((pid % numInGrp) / grpSizeM);
      return { grpId: grpId, firstM: firstM, grpSizeM: grpSizeM, numInGrp: numInGrp, pidM: pidM, pidN: pidN };
    }

    function render() {
      var pid = parseInt(elPid.value, 10);
      root.querySelector("#w13-pid-v").textContent = "pid = " + pid;
      var cur = pidToCoord(pid, grp);

      var remInGrp = pid % cur.numInGrp;
      root.querySelector("#w13-stats").innerHTML =
        '<div class="w-stat"><span>num_in_grp = G×N</span><b>' + cur.numInGrp + '（每组 ' + cur.grpSizeM + ' 行 × 4 列）</b></div>' +
        '<div class="w-stat"><span>组号 / 组内偏移 r = pid % ' + cur.numInGrp + '</span><b>组 ' + cur.grpId + '（first_m=' + cur.firstM + ', r=' + remInGrp + '）</b></div>' +
        '<div class="w-stat"><span>pid_m = first_m + (r % ' + cur.grpSizeM + ')</span><b class="good">行块 ' + cur.pidM + '</b></div>' +
        '<div class="w-stat"><span>pid_n = r // ' + cur.grpSizeM + '</span><b class="good">列块 ' + cur.pidN + '</b></div>';

      var p = [];
      /* 左侧：4×4 输出块网格 */
      var gx0 = 32, gy0 = 42, cell = 37;
      p.push('<text x="' + (gx0 + 2 * cell) + '" y="22" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">4×4 派发顺序（格内=pid）</text>');
      for (var c = 0; c < 4; c++) {
        p.push('<text x="' + (gx0 + c * cell + cell / 2) + '" y="37" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">n=' + c + '</text>');
      }
      var coordToPid = {};
      for (var k = 0; k < 16; k++) {
        var cK = pidToCoord(k, grp);
        coordToPid[cK.pidM + "," + cK.pidN] = k;
      }
      for (var r = 0; r < 4; r++) {
        p.push('<text x="' + (gx0 - 13) + '" y="' + (gy0 + r * cell + 23) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">m=' + r + '</text>');
        for (var c2 = 0; c2 < 4; c2++) {
          var kId = coordToPid[r + "," + c2];
          var isCur = kId === pid;
          var isDone = kId < pid;
          var x = gx0 + c2 * cell, y = gy0 + r * cell;
          var fill = isCur ? "var(--fig-a)" : (isDone ? "var(--fig-good)" : "var(--fig-surface)");
          var op = isCur ? "0.42" : (isDone ? "0.2" : "1");
          var stroke = isCur ? "var(--fig-a)" : (isDone ? "var(--fig-good)" : "var(--fig-line)");
          p.push('<rect x="' + x + '" y="' + y + '" width="' + (cell - 3) + '" height="' + (cell - 3) + '" rx="5" fill="' + fill + '" fill-opacity="' + op + '" stroke="' + stroke + '" stroke-width="' + (isCur ? '2.2' : '1') + '"/>');
          p.push('<text x="' + (x + (cell - 3) / 2) + '" y="' + (y + 22) + '" text-anchor="middle" font-size="12" font-weight="' + (isCur ? '700' : '500') + '" fill="var(--fig-ink)">' + kId + '</text>');
        }
      }
      p.push('<text x="' + (gx0 + 2 * cell) + '" y="212" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">绿=已派发 · 亮=当前 pid=' + pid + '</text>');

      /* 右侧：2D 指针广播具象图（严格 2 的幂次：BLOCK_M=2, BLOCK_K=4, 行宽 K=8） */
      p.push('<rect x="218" y="16" width="448" height="198" rx="9" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>');
      p.push('<text x="442" y="38" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-c)">Triton 2D 指针广播：offs_m[:, None] * K + offs_k[None, :]</text>');
      p.push('<text x="442" y="56" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">2 的幂次块（K=8）：offs_m=[' + (cur.pidM * 2) + ',' + (cur.pidM * 2 + 1) + '], offs_k=[0,1,2,3]</text>');

      /* 列向量 offs_m[:, None] * 8 */
      var bx = 230, by = 78;
      p.push('<text x="' + (bx + 34) + '" y="' + (by - 4) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-a)" font-weight="600">(2,1)列</text>');
      var m0 = cur.pidM * 2, m1 = m0 + 1;
      [m0, m1].forEach(function (mv, i) {
        var ry = by + 6 + i * 38;
        p.push('<rect x="' + bx + '" y="' + ry + '" width="68" height="32" rx="4" fill="var(--fig-a)" fill-opacity="0.2" stroke="var(--fig-a)"/>');
        p.push('<text x="' + (bx + 34) + '" y="' + (ry + 20) + '" text-anchor="middle" font-size="11" fill="var(--fig-ink)">' + mv + '×8=' + (mv * 8) + '</text>');
      });

      p.push('<text x="310" y="124" text-anchor="middle" font-size="15" font-weight="600" fill="var(--fig-ink)">+</text>');

      /* 行向量 offs_k[None, :] (1, 4) */
      var kx = 322;
      p.push('<text x="' + (kx + 60) + '" y="' + (by - 4) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-warn)" font-weight="600">(1,4) 行向量</text>');
      for (var j = 0; j < 4; j++) {
        p.push('<rect x="' + (kx + j * 30) + '" y="' + (by + 25) + '" width="27" height="32" rx="4" fill="var(--fig-warn)" fill-opacity="0.22" stroke="var(--fig-warn)"/>');
        p.push('<text x="' + (kx + j * 30 + 13.5) + '" y="' + (by + 45) + '" text-anchor="middle" font-size="11" fill="var(--fig-ink)">' + j + '</text>');
      }

      p.push('<text x="454" y="124" text-anchor="middle" font-size="15" font-weight="600" fill="var(--fig-ink)">=</text>');

      /* 广播后 (2, 4) 2D 偏移矩阵 */
      var ox = 468;
      p.push('<text x="' + (ox + 92) + '" y="' + (by - 4) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-good)" font-weight="600">(2,4) 2D 地址块!</text>');
      [m0, m1].forEach(function (mv, i) {
        for (var j2 = 0; j2 < 4; j2++) {
          var cx = ox + j2 * 46, cy = by + 6 + i * 38;
          p.push('<rect x="' + cx + '" y="' + cy + '" width="43" height="32" rx="4" fill="var(--fig-good)" fill-opacity="0.24" stroke="var(--fig-good)"/>');
          p.push('<text x="' + (cx + 21.5) + '" y="' + (cy + 20) + '" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">+' + (mv * 8 + j2) + '</text>');
        }
      });

      p.push('<text x="442" y="178" text-anchor="middle" font-size="10.5" fill="var(--fig-ink)">把这张 (2,4) 偏移矩阵加 a_ptr 传给 tl.load(a_ptrs)，</text>');
      p.push('<text x="442" y="198" text-anchor="middle" font-size="10.5" fill="var(--fig-good)">Triton 自动编译为 32 线程连续合并的 128-bit 向量加载！</text>');

      root.querySelector("#w13-svg").innerHTML = p.join("");

      if (grp === 1) {
        root.querySelector("#w13-note").textContent = "GROUP_M = 1（1×4 逐行横扫）：前 4 个 Program 沿第 0 行复用同一条 A 行，但横扫了全部 4 列不同的 B 块（0 次 B 复用）——大矩阵扫完一整行后，L2 里的 B 块早被挤光！";
      } else if (grp === 2) {
        root.querySelector("#w13-note").textContent = "GROUP_M = 2（2×2 最佳平衡!）：前 4 个 Program (pid=0..3) 紧挨着组成 2×2 小方块，同时在 L2 中复用 2 行 A 与 2 列 B，访存总带宽降至最低！拖动 pid=0..7 看它按 2 行竖条组内列主序推进！";
      } else {
        root.querySelector("#w13-note").textContent = "GROUP_M = 4（4×1 整列竖扫）：前 4 个 Program 全挤在第 0 列，高度复用 B 的第 0 列，但分别读取 4 条不同的 A 行（零 A 复用）——可见 GROUP_M 太大或太小都会偏向一边，实操常取 4~8（对应大网格下的近正方形分组）！";
      }
    }

    root.querySelector("#w13-grp").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-g]");
      if (!b) return;
      root.querySelectorAll("#w13-grp button").forEach(function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      grp = parseInt(b.getAttribute("data-g"), 10);
      render();
    });
    elPid.addEventListener("input", render);
    render();
  };
})();
