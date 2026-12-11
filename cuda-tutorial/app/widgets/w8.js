/* W8 · CuTe Layout (Shape):(Stride) 与 Swizzle<B,M,S> 互动代数探索器（Ch08）
   基于 CUTLASS CuTe 官方定义（media/docs/cpp/cute/01_layout.md & swizzle.hpp）：
     - Layout(Shape, Stride): offset(r, c) = dot(coord, stride)
     - 复合顺序：(Swizzle<2,0,2> ∘ Layout)(r, c) = Swizzle(Layout(r, c))，先算线性偏移 idx 再做位异或！
   在 4×4 迷你矩阵上直观对比行主序、列主序、嵌套分块与 Swizzle<2,0,2> 对 Shared Memory 4-Bank 冲突的消除效果。 */
(function () {
  "use strict";

  var PRESETS = [
    {
      id: "row",
      label: "(4, 4) : (4, 1) 行主序",
      formula: "f(r, c) = 4·r + 1·c",
      swizzle: false,
      offset: function (r, c) { return 4 * r + c; },
      desc: "标准 C/CUDA 行主序：同一行相邻元素连续（Bank 0,1,2,3 无冲突），但按列竖读时第 0 列地址为 0, 4, 8, 12——全部撞进 Bank 0（4-way 冲突）！"
    },
    {
      id: "col",
      label: "(4, 4) : (1, 4) 列主序",
      formula: "f(r, c) = 1·r + 4·c",
      swizzle: false,
      offset: function (r, c) { return r + 4 * c; },
      desc: "零拷贝转置：底层显存一个字节不动，仅把 Stride 从 (4,1) 换成 (1,4)，按列竖读变成连续 0,1,2,3（无冲突），但按行横读反而撞进同一个 Bank！"
    },
    {
      id: "hier",
      label: "((2,2),(2,2)) : ((1,4),(2,8)) 嵌套分块",
      formula: "f((r0,r1),(c0,c1)) = 1·r0 + 4·r1 + 2·c0 + 8·c1",
      swizzle: false,
      offset: function (r, c) {
        var r0 = r & 1, r1 = r >> 1;
        var c0 = c & 1, c1 = c >> 1;
        return r0 * 1 + r1 * 4 + c0 * 2 + c1 * 8;
      },
      desc: "CuTe 最强大的分层布局（Hierarchical Layout）：把 4×4 逻辑矩阵切成四块连续存放的 2×2 子块（偏移 0..3、4..7、8..11、12..15），对应 Tensor Core 的 8×8 硬件小块！"
    },
    {
      id: "swz",
      label: "Swizzle<2,0,2> ∘ (4,4):(4,1)",
      formula: "swz(idx) = idx ^ ((idx >> 2) & 3) = 4·r + (c ^ r)",
      swizzle: true,
      offset: function (r, c) {
        var idx = 4 * r + c;
        return idx ^ ((idx >> 2) & 3);
      },
      desc: "零 Padding 消除冲突的魔法！数学复合顺序 (Swizzle ∘ Layout)(r,c) = Swizzle(Layout(r,c))：先把 (r,c) 算成线性偏移 idx，再把高 2 位行号 XOR 进低 2 位列号——无论按行横读还是按列竖读，冲突数统统为 0！"
    }
  ];

  window.initW8 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W8 · 互动探索</span>CuTe <code>(Shape):(Stride)</code> 与 <code>Swizzle&lt;B,M,S&gt;</code> 代数映射台</div>' +
      '<div class="w-sub">先选一个 CuTe Layout，再切换「按行横读 / 按列竖读」探针——亲眼验证 <code>Swizzle&lt;2,0,2&gt; ∘ Layout</code> 如何不浪费 1 字节 Padding，同时消灭行读与列读的 Bank 冲突！</div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.45rem" id="w8-presets"></div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.45rem;margin-top:.35rem">' +
        '<span style="font-size:.82rem;color:var(--muted);margin-right:.25rem">访存探针：</span>' +
        '<button type="button" class="mp-btn on" data-probe="col0">竖读第 0 列（c = 0）</button>' +
        '<button type="button" class="mp-btn" data-probe="col1">竖读第 1 列（c = 1）</button>' +
        '<button type="button" class="mp-btn" data-probe="row0">横读第 0 行（r = 0）</button>' +
        '<button type="button" class="mp-btn" data-probe="row2">横读第 2 行（r = 2）</button>' +
      '</div>' +
      '<div class="w-stats" id="w8-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w8-svg" viewBox="0 0 680 228" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="CuTe Layout 将 4x4 逻辑坐标映射到 1D 物理地址偏移并统计 4-Bank 冲突数"></svg></div>' +
      '<p class="w-note" id="w8-note"></p>';

    var presetBox = root.querySelector("#w8-presets");
    PRESETS.forEach(function (pr, idx) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mp-btn" + (idx === 0 ? " on" : "");
      b.setAttribute("data-idx", String(idx));
      b.textContent = pr.label;
      presetBox.appendChild(b);
    });

    var curIdx = 0;
    var curProbe = "col0";
    var BANK_COLS = ["var(--fig-a)", "var(--fig-c)", "var(--fig-good)", "var(--fig-warn)"];

    function isProbed(r, c) {
      if (curProbe === "col0") return c === 0;
      if (curProbe === "col1") return c === 1;
      if (curProbe === "row0") return r === 0;
      return r === 2;
    }

    function render() {
      var pr = PRESETS[curIdx];
      var bankHits = [0, 0, 0, 0];
      var probedOffsets = [];
      for (var r = 0; r < 4; r++) {
        for (var c = 0; c < 4; c++) {
          if (isProbed(r, c)) {
            var off = pr.offset(r, c);
            probedOffsets.push({ r: r, c: c, off: off, bank: off % 4 });
            bankHits[off % 4]++;
          }
        }
      }
      var maxWay = Math.max(bankHits[0], bankHits[1], bankHits[2], bankHits[3]);
      var conflictLabel = maxWay === 1 ? "0 冲突（1-way 满速!）" : (maxWay + "-way Bank 冲突!");
      var conflictCls = maxWay === 1 ? "good" : "bad";

      root.querySelector("#w8-stats").innerHTML =
        '<div class="w-stat"><span>代数公式</span><b style="font-size:.82rem">' + pr.formula + '</b></div>' +
        '<div class="w-stat"><span>命中物理偏移</span><b>[' + probedOffsets.map(function (x) { return x.off; }).join(", ") + ']</b></div>' +
        '<div class="w-stat"><span>命中 Bank (mod 4)</span><b>[' + probedOffsets.map(function (x) { return "B" + x.bank; }).join(", ") + ']</b></div>' +
        '<div class="w-stat"><span>共享内存冲突</span><b class="' + conflictCls + '">' + conflictLabel + '</b></div>';

      var p = [];

      /* 左侧：4×4 逻辑坐标矩阵（标题稳居中，绝不裁出 x=0） */
      var gx0 = 34, gy0 = 42, cell = 37;
      p.push('<text x="' + (gx0 + 2 * cell) + '" y="24" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">逻辑 4×4（格内=1D偏移）</text>');
      for (var cH = 0; cH < 4; cH++) {
        p.push('<text x="' + (gx0 + cH * cell + cell / 2) + '" y="38" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">c=' + cH + '</text>');
      }
      for (var r2 = 0; r2 < 4; r2++) {
        p.push('<text x="' + (gx0 - 14) + '" y="' + (gy0 + r2 * cell + 23) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">r=' + r2 + '</text>');
        for (var c2 = 0; c2 < 4; c2++) {
          var off2 = pr.offset(r2, c2);
          var bk2 = off2 % 4;
          var hit = isProbed(r2, c2);
          var x = gx0 + c2 * cell, y = gy0 + r2 * cell;
          p.push('<rect x="' + x + '" y="' + y + '" width="' + (cell - 3) + '" height="' + (cell - 3) + '" rx="5" fill="' + BANK_COLS[bk2] + '" fill-opacity="' + (hit ? '0.42' : '0.13') + '" stroke="' + (hit ? BANK_COLS[bk2] : 'var(--fig-line)') + '" stroke-width="' + (hit ? '2.2' : '1') + '"/>');
          p.push('<text x="' + (x + (cell - 3) / 2) + '" y="' + (y + 16) + '" text-anchor="middle" font-size="12" font-weight="' + (hit ? '700' : '500') + '" fill="var(--fig-ink)">' + off2 + '</text>');
          p.push('<text x="' + (x + (cell - 3) / 2) + '" y="' + (y + 29) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">B' + bk2 + '</text>');
        }
      }

      /* 中间箭头与映射说明 */
      p.push('<line x1="194" y1="118" x2="236" y2="118" stroke="var(--fig-a)" stroke-width="2"/>');
      p.push('<polygon points="236,113 246,118 236,123" fill="var(--fig-a)"/>');
      p.push('<text x="218" y="106" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--fig-a)">Layout</text>');

      /* 右上：1D 物理显存条 (0..15) */
      var sx0 = 258, sy0 = 46, sw = 25.5;
      p.push('<text x="' + (sx0 + 8 * sw) + '" y="24" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fig-ink)">物理 1D 显存偏移 [0 .. 15]（颜色 = Bank 0..3）</text>');
      var probedSet = {};
      probedOffsets.forEach(function (item) { probedSet[item.off] = "(" + item.r + "," + item.c + ")"; });
      for (var i = 0; i < 16; i++) {
        var bx = sx0 + i * sw;
        var bki = i % 4;
        var isHit = !!probedSet[i];
        p.push('<rect x="' + bx.toFixed(1) + '" y="' + sy0 + '" width="' + (sw - 2).toFixed(1) + '" height="44" rx="4" fill="' + BANK_COLS[bki] + '" fill-opacity="' + (isHit ? '0.48' : '0.12') + '" stroke="' + (isHit ? BANK_COLS[bki] : 'var(--fig-line)') + '" stroke-width="' + (isHit ? '2' : '0.9') + '"/>');
        p.push('<text x="' + (bx + (sw - 2) / 2).toFixed(1) + '" y="' + (sy0 + 18) + '" text-anchor="middle" font-size="10.5" font-weight="' + (isHit ? '700' : '400') + '" fill="var(--fig-ink)">' + i + '</text>');
        p.push('<text x="' + (bx + (sw - 2) / 2).toFixed(1) + '" y="' + (sy0 + 35) + '" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">B' + bki + '</text>');
      }

      /* 右下：4 个物理 Bank 并发排队柱状图 */
      p.push('<text x="258" y="120" font-size="11" font-weight="600" fill="var(--fig-ink)">当前探针在 4 个物理 Bank 上的并发请求数：</text>');
      for (var b = 0; b < 4; b++) {
        var by = 132 + b * 21;
        var cnt = bankHits[b];
        var col = cnt > 1 ? "var(--fig-bad)" : (cnt === 1 ? "var(--fig-good)" : "var(--fig-line)");
        p.push('<text x="258" y="' + (by + 13) + '" font-size="10.5" font-weight="600" fill="' + BANK_COLS[b] + '">Bank ' + b + '</text>');
        p.push('<rect x="312" y="' + by + '" width="220" height="16" rx="3" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="0.9"/>');
        if (cnt > 0) {
          p.push('<rect x="312" y="' + by + '" width="' + (cnt * 55) + '" height="16" rx="3" fill="' + col + '" fill-opacity="0.65"/>');
        }
        p.push('<text x="542" y="' + (by + 12.5) + '" font-size="10.5" font-weight="600" fill="' + (cnt > 1 ? 'var(--fig-bad)' : 'var(--fig-muted)') + '">' + cnt + ' 次访问' + (cnt > 1 ? '（串行排队!）' : (cnt === 1 ? '（并行直达）' : '')) + '</text>');
      }

      root.querySelector("#w8-svg").innerHTML = p.join("");
      root.querySelector("#w8-note").textContent = pr.desc;
    }

    presetBox.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-idx]");
      if (!btn) return;
      presetBox.querySelectorAll("button").forEach(function (x) { x.classList.remove("on"); });
      btn.classList.add("on");
      curIdx = parseInt(btn.getAttribute("data-idx"), 10);
      render();
    });

    root.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-probe]");
      if (!btn) return;
      root.querySelectorAll("button[data-probe]").forEach(function (x) { x.classList.remove("on"); });
      btn.classList.add("on");
      curProbe = btn.getAttribute("data-probe");
      render();
    });

    render();
  };
})();
