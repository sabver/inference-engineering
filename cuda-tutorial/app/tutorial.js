/* GPU 与 CUDA 算子工程教程 · 独立运行时
   localStorage 键（与 ../tutorial/ 完全隔离）：
     cuda-tutorial-progress    已读正文章节 { "00": 1, ... }
     cuda-tutorial-theme       "dark" | "light"
     cuda-tutorial-leetgpu     已通关 LeetGPU 题目 { "vector-add": 1, ... }
*/
(function () {
  "use strict";

  var PK = "cuda-tutorial-progress";
  var TK = "cuda-tutorial-theme";

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function getS(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function setS(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ── 主题初始化与切换 ── */
  function applyTheme(t) {
    if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
  }
  applyTheme(getS(TK));

  var progress = load(PK, {}) || {};
  var TOC = window.CUDA_TOC || { chapters: [], phases: [] };
  var built = TOC.chapters.filter(function (c) { return c.status === "built" && c.phase !== "px"; });
  var isBody = {};
  built.forEach(function (c) { isBody[c.n] = 1; });

  function readCount() {
    return Object.keys(progress).filter(function (k) { return isBody[k]; }).length;
  }

  function syncNavHeight() {
    var nav = document.getElementById("site-nav");
    if (!nav) return;
    var h = nav.offsetHeight;
    if (h) document.documentElement.style.setProperty("--navh", h + "px");
  }

  function label(c, shortMode) {
    if (!c) return "";
    if (c.phase === "px") return esc(c.title);
    return "Ch" + c.n + (shortMode ? "" : " · " + esc(c.title));
  }

  function renderNav() {
    var nav = document.getElementById("site-nav");
    if (!nav) return;
    var main = document.querySelector(".chapter");
    var cur = main ? main.getAttribute("data-ch") : null;
    var info = cur ? TOC.chapters.filter(function (c) { return c.n === cur; })[0] : null;
    var done = readCount();
    var pct = built.length ? Math.round((done / built.length) * 100) : 0;
    var base = cur ? "../" : "";

    nav.innerHTML =
      '<div class="nav-in">' +
      '<a class="nav-home" href="' + base + 'index.html"><span class="nav-badge">CUDA</span>GPU 算子工程教程</a>' +
      '<span class="nav-ch">' + (info ? label(info, false) : "独立入口 · LeetGPU & LeetCUDA") + "</span>" +
      '<div class="nav-links">' +
      '<a class="nav-mini" href="' + base + 'ch/B-leetgpu-map.html">LeetGPU 地图</a>' +
      '<a class="nav-mini" href="' + base + 'ch/C-leetcuda-guide.html">LeetCUDA 导读</a>' +
      '<a class="nav-mini" href="' + base + 'ch/F-concepts.html">可视化概念</a>' +
      "</div>" +
      '<span class="nav-meter" title="已建正文章节进度"><i style="width:' + pct + '%"></i></span>' +
      '<span class="nav-pct">已读 ' + done + "/" + built.length + "</span>" +
      '<button type="button" class="theme-btn" id="theme-toggle" title="切换明暗主题">◐</button>' +
      "</div>";

    var btn = document.getElementById("theme-toggle");
    if (btn) btn.addEventListener("click", function () {
      var curT = document.documentElement.getAttribute("data-theme");
      var isDark = curT === "dark" || (!curT && window.matchMedia && window.matchMedia("(prefers-color-scheme:dark)").matches);
      var nextT = isDark ? "light" : "dark";
      applyTheme(nextT);
      setS(TK, nextT);
    });
    syncNavHeight();
  }

  function renderFoot() {
    var main = document.querySelector(".chapter");
    if (!main) return;
    var cur = main.getAttribute("data-ch");
    var idx = -1;
    TOC.chapters.forEach(function (c, i) { if (c.n === cur) idx = i; });
    if (idx < 0) return;

    var prev = null, next = null, i;
    for (i = idx - 1; i >= 0; i--) if (TOC.chapters[i].file && TOC.chapters[i].phase !== "px") { prev = TOC.chapters[i]; break; }
    for (i = idx + 1; i < TOC.chapters.length; i++) if (TOC.chapters[i].file && TOC.chapters[i].phase !== "px") { next = TOC.chapters[i]; break; }

    var foot = document.createElement("div");
    foot.className = "ch-foot";
    if (isBody[cur]) {
      foot.innerHTML =
        (prev ? '<a href="' + prev.file + '">← ' + label(prev, true) + "</a>" : '<a href="../index.html">← 返回目录</a>') +
        (next ? '<a href="' + next.file + '">' + label(next, true) + " →</a>" : '<a href="B-leetgpu-map.html">去刷 LeetGPU 地图 →</a>') +
        '<button type="button" class="done-btn' + (progress[cur] ? " is-done" : "") + '">' +
        (progress[cur] ? "✓ 已读完" : "标记读完") + "</button>";
    } else {
      foot.innerHTML = '<a href="../index.html">← 返回 GPU 算子教程首页</a>';
    }
    main.appendChild(foot);

    var db = foot.querySelector(".done-btn");
    if (db) db.addEventListener("click", function () {
      if (progress[cur]) delete progress[cur]; else progress[cur] = 1;
      save(PK, progress);
      this.classList.toggle("is-done", !!progress[cur]);
      this.textContent = progress[cur] ? "✓ 已读完" : "标记读完";
      renderNav();
    });
  }

  function mountWidgets() {
    var nodes = document.querySelectorAll("[data-widget]");
    Array.prototype.forEach.call(nodes, function (el) {
      var id = el.getAttribute("data-widget");
      var fn = window["init" + id];
      if (typeof fn === "function") {
        try { fn(el, {}); }
        catch (e) { el.innerHTML = '<p class="w-miss">组件 ' + esc(id) + " 初始化失败：" + esc(e.message) + "</p>"; }
      } else {
        el.innerHTML = '<p class="w-miss">交互组件 ' + esc(id) + " 尚未加载。</p>";
      }
    });
  }

  function boot() {
    renderNav();
    window.addEventListener("resize", syncNavHeight);
    renderFoot();
    mountWidgets();
    if (typeof window.cudaIndexInit === "function") {
      window.cudaIndexInit({ TOC: TOC, progress: progress, built: built });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
