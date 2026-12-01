/* 教程运行时：导航、阅读进度、费曼组件、widget 挂载
   受保护文件（PLAN §4）。章节不要改这里。

   localStorage 键：
     ie-tutorial-progress        已读章节 { "00": 1, ... }
     ie-tutorial-fey-<data-fey>  单道费曼题的作答
*/
(function () {
  "use strict";

  var PK = "ie-tutorial-progress", FK = "ie-tutorial-fey-";

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function getS(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function setS(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  /* 清空答案要把键删掉，而不是存一个空串——否则 collectNotes() 会把它数进去，
     「你写过 N 条笔记」凭空多出几条（第 5 轮）。 */
  function putS(k, v) {
    if (!String(v || "").trim()) { try { localStorage.removeItem(k); } catch (e) {} return true; }
    return setS(k, v);
  }

  var progress = load(PK, {}) || {};
  var TOC = window.TOC || { chapters: [], phases: [] };
  /* 阅读进度只数**正文章节**。附录（phase "px"）是查阅材料，不是要通读的东西；
     2026-11-29 建了 A–D 四个附录之后，分母会从 15 跳到 20，
     读完全部正文也只显示「15/20」，进度条永远到不了头（T-REV-3）。 */
  var built = TOC.chapters.filter(function (c) {
    return c.status === "built" && c.phase !== "px";
  });
  /* 2026-11-29（第 4 轮）：分母过滤了，分子没有。附录页也会写 progress["A"]…["E"]，
     于是点完五个附录的「标记读完」会显示「已读 20/15」（133%）。
     分子同样只认正文章节；旧的附录键留在 localStorage 里也不再计入。 */
  var isBody = {};
  built.forEach(function (c) { isBody[c.n] = 1; });
  function readCount() {
    return Object.keys(progress).filter(function (k) { return isBody[k]; }).length;
  }

  /* 附录的吸顶工具条要停在顶栏下面而不是钻进去。顶栏在窄屏会换行变高，
     所以高度在这里实测后写进 --navh，CSS 用 var(--navh) 定位（第 4 轮）。
     2026-11-29（P2 打磨）：窗口缩放时顶栏可能重新换行，补上 resize 监听同步更新。 */
  function syncNavHeight() {
    var nav = document.getElementById("site-nav");
    if (!nav) return;
    var h = nav.offsetHeight;
    if (h) document.documentElement.style.setProperty("--navh", h + "px");
  }

  /* ── 导航 ── */
  function renderNav() {
    var nav = document.getElementById("site-nav");
    if (!nav) return;
    var main = document.querySelector(".chapter");
    var cur = main ? main.getAttribute("data-ch") : null;
    var info = cur ? TOC.chapters.filter(function (c) { return c.n === cur; })[0] : null;
    var done = readCount();
    var pct = built.length ? Math.round(done / built.length * 100) : 0;
    var home = cur ? "../index.html" : "index.html";

    nav.innerHTML =
      '<div class="nav-in">' +
      '<a class="nav-home" href="' + home + '">推理工程教程</a>' +
      '<span class="nav-ch">' + (info ? label(info, false) : "目录") + "</span>" +
      '<span class="nav-meter"><i style="width:' + pct + '%"></i></span>' +
      '<span class="nav-pct">已读 ' + done + "/" + built.length + "</span>" +
      "</div>";

    syncNavHeight();
  }

  /* 附录（phase "px"）的标题自己就带「附录 X · 」，再套「第 X 章」会读成
     「第 E 章 · 附录 E · 云环境搭建」。2026-11-29 补这个措辞函数（T-CHROME-1）。 */
  function label(c, arrow) {
    if (!c) return "";
    if (c.phase === "px") return esc(c.title);
    return "第 " + c.n + " 章" + (arrow ? "" : " · " + esc(c.title));
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ── 章尾：上一章 / 下一章 / 标记读完 ── */
  function renderFoot() {
    var main = document.querySelector(".chapter");
    if (!main) return;
    var cur = main.getAttribute("data-ch");
    var idx = -1;
    TOC.chapters.forEach(function (c, i) { if (c.n === cur) idx = i; });
    if (idx < 0) return;

    var prev = null, next = null, i;
    for (i = idx - 1; i >= 0; i--) if (TOC.chapters[i].file) { prev = TOC.chapters[i]; break; }
    for (i = idx + 1; i < TOC.chapters.length; i++) if (TOC.chapters[i].file) { next = TOC.chapters[i]; break; }

    var foot = document.createElement("div");
    foot.className = "ch-foot";
    foot.innerHTML =
      (prev ? '<a href="' + prev.file + '">← ' + label(prev, true) + "</a>" : "") +
      (next ? '<a href="' + next.file + '">' + label(next, true) + " →</a>" : "") +
      /* 附录是查阅材料，不计入阅读进度，所以也不给「标记读完」按钮（第 4 轮）。 */
      (isBody[cur]
        ? '<button type="button" class="done-btn' + (progress[cur] ? " is-done" : "") + '">' +
          (progress[cur] ? "已读完" : "标记读完") + "</button>"
        : "");
    main.appendChild(foot);

    var db = foot.querySelector(".done-btn");
    if (db) db.addEventListener("click", function () {
      if (progress[cur]) delete progress[cur]; else progress[cur] = 1;
      save(PK, progress);
      this.classList.toggle("is-done", !!progress[cur]);
      this.textContent = progress[cur] ? "已读完" : "标记读完";
      renderNav();
    });
  }

  /* ── 费曼组件（PLAN §10） ──
     结构：.fey[data-fey][data-min] > .fey-q + textarea + .fey-bar(.fey-count,.fey-reveal) + .fey-ref[hidden]
     规则：字数不到 data-min，对照按钮不解锁。 */
  function initFeynman() {
    var blocks = document.querySelectorAll(".fey[data-fey]");
    Array.prototype.forEach.call(blocks, function (b) {
      var id = b.getAttribute("data-fey");
      var min = parseInt(b.getAttribute("data-min") || "100", 10);
      var ta = b.querySelector("textarea");
      var cnt = b.querySelector(".fey-count");
      var btn = b.querySelector(".fey-reveal");
      var ref = b.querySelector(".fey-ref");
      if (!ta || !cnt || !btn || !ref) return;

      ta.value = getS(FK + id);

      function tick() {
        var n = ta.value.replace(/\s/g, "").length;
        cnt.textContent = n + " / " + min + " 字";
        var ok = n >= min;
        cnt.classList.toggle("ok", ok);
        btn.disabled = !ok;
        if (!ok && !ref.hidden) { ref.hidden = true; btn.textContent = "对照参考解释"; }
      }
      var t;
      ta.addEventListener("input", function () {
        tick();
        clearTimeout(t);
        t = setTimeout(function () { putS(FK + id, ta.value); }, 400);
      });
      ta.addEventListener("blur", function () { putS(FK + id, ta.value); });
      btn.addEventListener("click", function () {
        ref.hidden = !ref.hidden;
        btn.textContent = ref.hidden ? "对照参考解释" : "收起";
      });
      tick();
    });
  }

  /* ── 费曼笔记导出 ── */
  function collectNotes() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        /* 历史上存下来的空串键也要滤掉，否则老用户的计数还是虚的 */
        if (k && k.indexOf(FK) === 0) {
          var v = localStorage.getItem(k);
          if (v && v.trim()) out[k.slice(FK.length)] = v;
        }
      }
    } catch (e) { /* 存储不可用时返回空 */ }
    return out;
  }
  window.ieExportNotes = function (mode) {
    var notes = collectNotes(), keys = Object.keys(notes).sort();
    if (!keys.length) return null;
    if (mode === "json") return JSON.stringify(notes, null, 2);
    return keys.map(function (k) { return "## " + k + "\n\n" + notes[k] + "\n"; }).join("\n");
  };
  window.ieNoteCount = function () { return Object.keys(collectNotes()).length; };

  /* ── widget 挂载（PLAN §8.2） ──
     <div data-widget="W1"></div> → 调用全局 initW1(rootEl) */
  function mountWidgets() {
    var nodes = document.querySelectorAll("[data-widget]");
    Array.prototype.forEach.call(nodes, function (el) {
      var id = el.getAttribute("data-widget");
      var fn = window["init" + id];
      if (typeof fn === "function") {
        try { fn(el, {}); }
        catch (e) { el.innerHTML = '<p class="w-miss">组件 ' + esc(id) + " 初始化失败：" + esc(e.message) + "</p>"; }
      } else {
        el.innerHTML = '<p class="w-miss">组件 ' + esc(id) + " 尚未实现（见 tutorial/TODO.md）。</p>";
      }
    });
  }

  /* ── 启动 ── */
  function boot() {
    renderNav();
    window.addEventListener("resize", syncNavHeight);
    renderFoot();
    initFeynman();
    mountWidgets();
    if (typeof window.ieIndexInit === "function") window.ieIndexInit({ TOC: TOC, progress: progress, built: built });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
