/* 伴读解说运行时（tutorial/app/guide.js）
   职责：
   - 维护伴读注册表 IEGuide.register(srcPath, data)
   - 根据 manifest.json 动态按需加载当前文档对应的 guides/<book>/<slug>.js
   - 渲染右侧解说栏（Diátaxis 诊断 + 5 大心智模型徽章 + 术语速查 + 互动可视化 + 逐节卡片 + 自测）
   - 建立左侧英文原文 h2/h3 与右侧解说卡片的双向定位与滚动联动
   - 提供「伴读资料库」抽屉检索全部已配解说的英文资料
*/
(function () {
  "use strict";
  var G = window.IEGuide = {};
  var registry = {};
  var scriptPromises = {};
  var manifestPromise = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function normText(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[^\w\u4e00-\u9fff]+/g, " ")
      .trim();
  }

  function slugify(s) {
    if (window.IEMd && typeof window.IEMd.slug === "function") return window.IEMd.slug(s);
    return normText(s).replace(/\s+/g, "-");
  }

  G.register = function (srcPath, data) {
    if (!srcPath || !data) return;
    registry[srcPath] = data;
  };

  G.loadManifest = function () {
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetch("guides/manifest.json")
      .then(function (r) { return r.ok ? r.json() : { items: [] }; })
      .catch(function () { return { items: [] }; });
    return manifestPromise;
  };

  G.loadFor = function (srcPath) {
    if (registry[srcPath]) return Promise.resolve(registry[srcPath]);
    return G.loadManifest().then(function (mf) {
      var items = (mf && mf.items) || [];
      var hit = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].src === srcPath) { hit = items[i]; break; }
      }
      if (!hit || !hit.file) return null;
      if (registry[srcPath]) return registry[srcPath];
      var scriptUrl = "guides/" + hit.file;
      if (!scriptPromises[scriptUrl]) {
        scriptPromises[scriptUrl] = new Promise(function (resolve, reject) {
          var s = document.createElement("script");
          s.src = scriptUrl;
          s.onload = function () { resolve(); };
          s.onerror = function () { reject(new Error("加载解说文件失败：" + scriptUrl)); };
          document.head.appendChild(s);
        });
      }
      return scriptPromises[scriptUrl].then(function () {
        return registry[srcPath] || null;
      });
    });
  };

  function renderMd(mdText, srcPath) {
    if (!mdText) return "";
    if (window.IEMd && typeof window.IEMd.render === "function") {
      return window.IEMd.render(String(mdText), {
        srcPath: srcPath,
        readerBase: "read.html",
        rootPrefix: "../"
      });
    }
    return "<p>" + esc(mdText) + "</p>";
  }

  function flashEl(el) {
    if (!el) return;
    el.classList.remove("is-flash");
    void el.offsetWidth;
    el.classList.add("is-flash");
  }

  /* 匹配解说节的 anchor 到左侧原文的 h1/h2/h3 节点 */
  function matchHeading(anchor, headings) {
    if (!anchor || !headings.length) return null;
    var aSlug = slugify(anchor);
    var aNorm = normText(anchor);
    var i, h, hSlug, hNorm;
    /* 1. 精确 id / slug 匹配 */
    for (i = 0; i < headings.length; i++) {
      h = headings[i];
      if (h.id && (h.id === anchor || h.id === aSlug)) return h;
    }
    /* 2. 精确规范化文本匹配 */
    for (i = 0; i < headings.length; i++) {
      h = headings[i];
      hNorm = normText(h.getAttribute("data-orig-title") || h.textContent);
      if (hNorm && hNorm === aNorm) return h;
    }
    /* 3. 子串包含匹配 */
    for (i = 0; i < headings.length; i++) {
      h = headings[i];
      hNorm = normText(h.getAttribute("data-orig-title") || h.textContent);
      hSlug = h.id || "";
      if ((aNorm && hNorm && (hNorm.indexOf(aNorm) >= 0 || aNorm.indexOf(hNorm) >= 0)) ||
          (aSlug && hSlug && (hSlug.indexOf(aSlug) >= 0 || aSlug.indexOf(hSlug) >= 0))) {
        return h;
      }
    }
    return null;
  }

  function scrollInside(scroller, target, offset) {
    if (!target) return;
    offset = offset || 18;
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 4) {
      var sRect = scroller.getBoundingClientRect();
      var tRect = target.getBoundingClientRect();
      var top = scroller.scrollTop + (tRect.top - sRect.top) - offset;
      scroller.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    } else {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  var MODEL_META = {
    diataxis: "Diátaxis · 体裁分治与决策查表",
    ostep: "OSTEP · 核心难题 + 试错破案",
    "3b1b": "3Blue1Brown · 具体→视觉→公式",
    build: "Build-to-Understand · 机器演进",
    wholegame: "Whole Game · 先打整场球再剥洋葱"
  };

  var DIATAXIS_META = {
    tutorial: "Diátaxis · Tutorial (动手教程)",
    explanation: "Diátaxis · Explanation (原理解释)",
    howto: "Diátaxis · How-to Guide (操作指南)",
    reference: "Diátaxis · Reference (参考手册)"
  };

  /* 挂载伴读解说到右侧容器，并建立左右双向联动 */
  G.mount = function (opts) {
    var guide = opts.guide;
    var srcPath = opts.srcPath;
    var secQuery = (opts.sec || "").trim();
    var origOut = opts.origOut;
    var guideOut = opts.guideOut;
    var origPane = opts.origPane;
    var guidePane = opts.guidePane;
    var isSyncOn = opts.isSyncOn || function () { return true; };
    var onMobileSwitch = opts.onMobileSwitch || function () {};

    if (!guide) {
      guideOut.innerHTML =
        '<div class="g-empty"><b>当前文档暂未配置伴读解说</b><p style="margin:.45rem 0 0">' +
        "中文资料（如 ROADMAP、PLAN、TODO 等）可直接阅读左侧正文；点击顶栏「伴读目录」可浏览全部英文原著的中文教程与交互可视化。</p></div>";
      return { matched: 0 };
    }

    var diagLabel = guide.diataxisLabel || DIATAXIS_META[guide.diataxis] || "Diátaxis · 原理解释";
    var modelLabel = guide.modelLabel || MODEL_META[guide.model] || "经典教学心智模型";

    var html = [];
    /* 1. Hero 卡片 */
    html.push('<div class="g-hero">');
    html.push('<div class="g-badges">' +
      '<span class="g-badge g-badge-diataxis">' + esc(diagLabel) + "</span>" +
      '<span class="g-badge g-badge-model">' + esc(modelLabel) + "</span>" +
      (guide.secondaryModelLabel ? '<span class="g-badge g-badge-sub">' + esc(guide.secondaryModelLabel) + "</span>" : "") +
      (guide.readMin ? '<span class="g-badge g-badge-time">伴读约 ' + esc(guide.readMin) + " min</span>" : "") +
    "</div>");
    html.push("<h2>" + esc(guide.title || guide.enTitle || "伴读解说") + "</h2>");
    if (guide.modelWhy) {
      html.push('<p class="g-model-why"><b>为何选此心智模型：</b>' + esc(guide.modelWhy) + "</p>");
    }
    if (guide.tldr) {
      html.push('<div class="g-tldr"><b>30 秒抓主线</b>' + renderMd(guide.tldr, srcPath) + "</div>");
    }
    if (guide.crux) {
      html.push('<div class="g-crux"><b>核心难题 / 观察入口</b>' + renderMd(guide.crux, srcPath) + "</div>");
    }
    if (guide.related && guide.related.length) {
      html.push('<div class="g-related">' + guide.related.map(function (r) {
        return '<a href="' + esc(r.href) + '">' + esc(r.label) + " →</a>";
      }).join("") + "</div>");
    }
    html.push("</div>");

    /* 2. 术语速查表（默认折叠在首屏或展开，不超过 8 条） */
    if (guide.glossary && guide.glossary.length) {
      html.push('<details class="g-gloss" open><summary>高频英文术语速查（' + guide.glossary.length + " 词，读左文防卡壳）</summary>" +
        '<div class="g-gloss-grid">' +
        guide.glossary.map(function (t) {
          return '<div class="g-term"><span class="g-term-en">' + esc(t.en) + "</span>" +
            '<span class="g-term-zh">' + esc(t.zh) + "</span>" +
            '<span class="g-term-hint">' + esc(t.hint || "") + "</span></div>";
        }).join("") +
        "</div></details>");
    }

    /* 3. 全篇级可视化挂载点 */
    if (guide.heroViz) {
      html.push('<div id="g-hero-viz"></div>');
    }

    /* 4. 单节精读模式提示 */
    var sections = guide.sections || [];
    var focusedIdx = -1;
    if (secQuery && sections.length) {
      var sqNorm = normText(secQuery), sqSlug = slugify(secQuery);
      for (var si = 0; si < sections.length; si++) {
        var an = normText(sections[si].anchor || "");
        var as = slugify(sections[si].anchor || "");
        if (an && (an === sqNorm || an.indexOf(sqNorm) >= 0 || sqNorm.indexOf(an) >= 0 || (as && as === sqSlug))) {
          focusedIdx = si;
          break;
        }
      }
      if (focusedIdx >= 0) {
        html.push('<div class="g-sec-banner"><span>当前左侧只展示 <b>' + esc(secQuery) + '</b> 一节，已把对应解说高亮置顶。</span>' +
          '<button type="button" class="rbar-btn" id="g-show-all-sec">高亮全部小节</button></div>');
      }
    }

    /* 5. 逐节伴读卡片 */
    var order = sections.map(function (_, i) { return i; });
    if (focusedIdx > 0) {
      order.splice(order.indexOf(focusedIdx), 1);
      order.unshift(focusedIdx);
    }
    order.forEach(function (idx) {
      var s = sections[idx];
      var dimCls = (focusedIdx >= 0 && idx !== focusedIdx) ? " is-dimmed" : "";
      var actCls = (focusedIdx >= 0 && idx === focusedIdx) ? " is-active" : "";
      html.push('<article class="g-sec' + dimCls + actCls + '" data-gsec-idx="' + idx + '" id="gsec-' + idx + '">');
      html.push('<div class="g-sec-head"><div>' +
        (s.badge ? '<span class="g-sec-kicker">' + esc(s.badge) + "</span>" : "") +
        "<h3>" + esc(s.title) + "</h3>" +
        (s.anchor ? '<span class="g-sec-en">对应原文 § ' + esc(s.anchor) + "</span>" : "") +
      "</div>" +
        (s.anchor ? '<button type="button" class="g-jump-orig" data-jump-idx="' + idx + '">← 对照原文</button>' : "") +
      "</div>");
      if (s.md) {
        html.push('<div class="g-sec-body md-body">' + renderMd(s.md, srcPath) + "</div>");
      }
      if (s.viz) {
        html.push('<div class="g-sec-viz" data-viz-idx="' + idx + '"></div>');
      }
      if (s.readTip) {
        html.push('<div class="g-readtip"><b>读左文抓手：</b>' + esc(s.readTip) + "</div>");
      }
      if (s.pitfall) {
        html.push('<div class="g-pitfall"><b>踩坑与失效边界：</b>' + esc(s.pitfall) + "</div>");
      }
      html.push("</article>");
    });

    /* 6. 自测思考题 */
    if (guide.checks && guide.checks.length) {
      html.push('<section class="g-checks"><h3>读完自测 · 合上原文你能讲清楚吗？</h3>' +
        guide.checks.map(function (c, i) {
          return '<details class="g-check"><summary><span>' + (i + 1) + ". " + esc(c.q) + "</span></summary>" +
            '<div class="g-check-a">' + renderMd(c.a, srcPath) + "</div></details>";
        }).join("") + "</section>");
    }

    guideOut.innerHTML = html.join("");

    /* 对解说里的 Markdown 链接增强（如互链其他文档） */
    if (window.IEMd && typeof window.IEMd.enhance === "function") {
      Array.prototype.forEach.call(guideOut.querySelectorAll(".g-sec-body"), function (el) {
        window.IEMd.enhance(el, { srcPath: srcPath, readerBase: "read.html", rootPrefix: "../", isSectionView: false });
      });
    }

    /* 挂载全篇 & 各节可视化 */
    if (window.IEGuideViz) {
      if (guide.heroViz) {
        var hv = guideOut.querySelector("#g-hero-viz");
        if (hv) window.IEGuideViz.mount(hv, guide.heroViz);
      }
      Array.prototype.forEach.call(guideOut.querySelectorAll(".g-sec-viz[data-viz-idx]"), function (el) {
        var idx = parseInt(el.getAttribute("data-viz-idx"), 10);
        if (sections[idx] && sections[idx].viz) {
          window.IEGuideViz.mount(el, sections[idx].viz);
        }
      });
    }

    /* 单节模式「高亮全部小节」按钮 */
    var showAllBtn = guideOut.querySelector("#g-show-all-sec");
    if (showAllBtn) {
      showAllBtn.addEventListener("click", function () {
        Array.prototype.forEach.call(guideOut.querySelectorAll(".g-sec.is-dimmed"), function (el) {
          el.classList.remove("is-dimmed");
        });
        showAllBtn.style.display = "none";
      });
    }

    /* 建立左侧原文标题 <-> 右侧解说卡片双向映射 */
    var origHeadings = Array.prototype.filter.call(
      origOut.querySelectorAll("h1, h2, h3"),
      function (h) {
        return !(h.closest && (h.closest(".md-footnotes") || h.closest(".md-details") || h.closest(".md-linklist")));
      }
    );
    origHeadings.forEach(function (h) {
      if (!h.getAttribute("data-orig-title")) h.setAttribute("data-orig-title", h.textContent.trim());
    });

    var pairs = [];
    var idxToHeading = {};
    sections.forEach(function (s, idx) {
      var h = matchHeading(s.anchor, origHeadings);
      if (!h) return;
      idxToHeading[idx] = h;
      pairs.push({ idx: idx, heading: h, card: guideOut.querySelector("#gsec-" + idx) });
      if (!h.querySelector(".orig-jump-guide")) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "orig-jump-guide";
        btn.textContent = "解说 →";
        btn.setAttribute("data-gsec", String(idx));
        btn.title = "跳转到右侧对应中文解说";
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          onMobileSwitch("guide");
          var card = guideOut.querySelector("#gsec-" + idx);
          setActive(idx, true);
          flashEl(card);
        });
        h.appendChild(btn);
      }
    });

    /* 右侧「← 对照原文」按钮事件 */
    Array.prototype.forEach.call(guideOut.querySelectorAll(".g-jump-orig[data-jump-idx]"), function (btn) {
      var idx = parseInt(btn.getAttribute("data-jump-idx"), 10);
      var h = idxToHeading[idx];
      if (!h) {
        btn.disabled = true;
        btn.textContent = secQuery ? "在全文中" : "整篇导读";
        return;
      }
      btn.addEventListener("click", function () {
        onMobileSwitch("orig");
        scrollInside(origPane, h, 20);
        flashEl(h);
        setActive(idx, false);
      });
    });

    /* 滚动联动（带防抖与手动滚动保护，绝不跟用户滚轮打架） */
    var activeIdx = focusedIdx;
    var guideUserScrollUntil = 0;
    if (guidePane) {
      guidePane.addEventListener("wheel", function () { guideUserScrollUntil = Date.now() + 1800; }, { passive: true });
      guidePane.addEventListener("touchstart", function () { guideUserScrollUntil = Date.now() + 1800; }, { passive: true });
    }

    function setActive(idx, forceScrollGuide) {
      activeIdx = idx;
      Array.prototype.forEach.call(guideOut.querySelectorAll(".g-sec"), function (el) {
        el.classList.toggle("is-active", Number(el.getAttribute("data-gsec-idx")) === idx);
      });
      Array.prototype.forEach.call(origOut.querySelectorAll(".orig-jump-guide"), function (b) {
        b.classList.toggle("is-active", Number(b.getAttribute("data-gsec")) === idx);
      });
      var card = guideOut.querySelector("#gsec-" + idx);
      if (card && (forceScrollGuide || (isSyncOn() && Date.now() > guideUserScrollUntil))) {
        /* 仅当目标卡不在右侧可视区中部时才平滑滚动 */
        if (guidePane && guidePane.scrollHeight > guidePane.clientHeight + 4) {
          var gRect = guidePane.getBoundingClientRect();
          var cRect = card.getBoundingClientRect();
          if (forceScrollGuide || cRect.top < gRect.top + 8 || cRect.top > gRect.bottom - 90) {
            scrollInside(guidePane, card, 16);
          }
        } else if (forceScrollGuide) {
          card.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }

    if (pairs.length && origPane) {
      var scrollTick = null;
      var onOrigScroll = function () {
        if (!isSyncOn() || scrollTick) return;
        scrollTick = requestAnimationFrame(function () {
          scrollTick = null;
          var pRect = origPane.getBoundingClientRect();
          var threshold = pRect.top + 90;
          var best = pairs[0];
          for (var i = 0; i < pairs.length; i++) {
            var r = pairs[i].heading.getBoundingClientRect();
            if (r.top <= threshold) best = pairs[i];
          }
          if (best && best.idx !== activeIdx) setActive(best.idx, false);
        });
      };
      origPane.addEventListener("scroll", onOrigScroll, { passive: true });
      window.addEventListener("scroll", onOrigScroll, { passive: true });
    }

    return { matched: pairs.length };
  };

  /* 渲染「伴读资料库」抽屉 */
  G.initLibrary = function (opts) {
    var backdrop = opts.backdrop;
    var listEl = opts.listEl;
    var searchEl = opts.searchEl;
    var modelEl = opts.modelEl;
    var currentSrc = opts.currentSrc || "";
    var countBadge = opts.countBadge;
    var allItems = [];

    function renderList() {
      var q = (searchEl.value || "").trim().toLowerCase();
      var mf = modelEl.value || "";
      var filtered = allItems.filter(function (it) {
        if (mf && it.model !== mf) return false;
        if (q) {
          var hay = (it.title + " " + it.enTitle + " " + it.src + " " + (it.groupLabel || "") + " " + (it.modelLabel || "")).toLowerCase();
          if (hay.indexOf(q) < 0) return false;
        }
        return true;
      });
      if (!filtered.length) {
        listEl.innerHTML = '<p style="color:var(--muted);font-size:.9rem">没有匹配的伴读篇目。</p>';
        return;
      }
      var groups = {}, order = [];
      filtered.forEach(function (it) {
        var g = it.groupLabel || it.book || "其他";
        if (!groups[g]) { groups[g] = []; order.push(g); }
        groups[g].push(it);
      });
      listEl.innerHTML = order.map(function (g) {
        return '<div class="lib-grp"><div class="lib-grp-h">' + esc(g) + "（" + groups[g].length + "）</div>" +
          groups[g].map(function (it) {
            var cls = "lib-item" + (it.src === currentSrc ? " is-cur" : "");
            return '<a class="' + cls + '" href="read.html?src=' + encodeURIComponent(it.src) + '">' +
              '<span class="lib-item-t">' + esc(it.title) + "</span>" +
              '<span class="lib-item-en">' + esc(it.enTitle) + "</span>" +
              '<div class="lib-item-tags">' +
                '<span class="lt-m">' + esc(it.modelShort || it.model) + "</span>" +
                '<span>' + esc(it.diataxisShort || it.diataxis) + "</span>" +
              "</div></a>";
          }).join("") + "</div>";
      }).join("");
    }

    G.loadManifest().then(function (mf) {
      allItems = (mf && mf.items) || [];
      if (countBadge) countBadge.textContent = String(allItems.length);
      renderList();
    });

    searchEl.addEventListener("input", renderList);
    modelEl.addEventListener("change", renderList);

    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) backdrop.hidden = true;
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !backdrop.hidden) backdrop.hidden = true;
    });
  };
})();
