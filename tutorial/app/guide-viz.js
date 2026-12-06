/* 伴读解说互动可视化引擎（tutorial/app/guide-viz.js）
   支持 6 种声明式可视化类型，全部使用 tutorial.css 的语义 token，纯客户端零外网依赖：
     1. svg        — 自定义内联主题 token SVG 图解
     2. widget     — 按需复用 tutorial/app/widgets/w1..w8.js
     3. stepper    — 交互式步进推演器（适合 OSTEP 试错破案 / Build-to-Understand 演化）
     4. sliders    — 实时滑块 + 公式 + 动态柱状图/SVG 探针（适合 3Blue1Brown 具体→视觉→公式）
     5. decision   — 场景决策树 / 诊断分诊台（适合 Diátaxis How-to / Reference）
     6. scoreboard — 整场球剥洋葱记分牌（勾选叠加优化层，实时看 TTFT/TPOT/吞吐/成本变化）
*/
(function () {
  "use strict";
  var V = window.IEGuideViz = {};
  var loadedWidgets = {};

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function renderMdInline(text) {
    if (!text) return "";
    if (window.IEMd && typeof window.IEMd.render === "function") {
      return window.IEMd.render(String(text), { readerBase: "read.html", rootPrefix: "../" });
    }
    return "<p>" + esc(text) + "</p>";
  }

  function loadWidgetScript(id) {
    var stem = String(id || "").toLowerCase();
    var fnName = "init" + String(id || "").toUpperCase();
    if (typeof window[fnName] === "function") return Promise.resolve(window[fnName]);
    if (loadedWidgets[stem]) return loadedWidgets[stem];
    loadedWidgets[stem] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "app/widgets/" + stem + ".js";
      s.onload = function () {
        if (typeof window[fnName] === "function") resolve(window[fnName]);
        else reject(new Error("未找到组件入口 " + fnName));
      };
      s.onerror = function () { reject(new Error("加载组件脚本失败：" + s.src)); };
      document.head.appendChild(s);
    });
    return loadedWidgets[stem];
  }

  function renderMetricsHtml(metrics) {
    if (!metrics || !metrics.length) return "";
    return '<div class="gv-metrics">' + metrics.map(function (m) {
      var cls = m.tone ? " tone-" + esc(m.tone) : "";
      return '<div class="gv-metric' + cls + '">' +
        '<span class="gv-metric-l">' + esc(m.label) + "</span>" +
        '<span class="gv-metric-v">' + esc(m.value) + "</span></div>";
    }).join("") + "</div>";
  }

  function renderBarsHtml(bars) {
    if (!bars || !bars.length) return "";
    return '<div class="gv-bars">' + bars.map(function (b) {
      var pct = Math.max(0, Math.min(100, Number(b.pct) || 0));
      var cls = b.tone ? " tone-" + esc(b.tone) : "";
      return '<div class="gv-bar-row">' +
        '<span class="gv-bar-lbl" title="' + esc(b.label) + '">' + esc(b.label) + "</span>" +
        '<div class="gv-bar-track"><div class="gv-bar-fill' + cls + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<span class="gv-bar-val">' + esc(b.text != null ? b.text : pct.toFixed(0) + "%") + "</span></div>";
    }).join("") + "</div>";
  }

  function headerHtml(spec, badgeText) {
    var html = '<div class="gv-head">';
    if (spec.title) html += '<span class="gv-title">' + esc(spec.title) + "</span>";
    if (badgeText) html += '<span class="gv-tag">' + esc(badgeText) + "</span>";
    html += "</div>";
    if (spec.sub) html += '<p class="gv-sub">' + esc(spec.sub) + "</p>";
    return html;
  }

  /* 1. 内联 SVG */
  function mountSvg(root, spec) {
    root.innerHTML =
      headerHtml(spec, spec.tag || "可视化图解") +
      '<div class="gv-svg-wrap">' + (spec.svg || "") + "</div>" +
      (spec.caption ? '<div class="gv-cap">' + esc(spec.caption) + "</div>" : "");
  }

  /* 2. 复用现有教程交互组件 W1–W8 */
  function mountWidget(root, spec) {
    root.innerHTML =
      headerHtml(spec, spec.tag || ("互动组件 · " + spec.widget)) +
      '<div class="gv-widget-host"><p style="color:var(--muted);font-size:.85rem">正在加载互动组件…</p></div>' +
      (spec.caption ? '<div class="gv-cap">' + esc(spec.caption) + "</div>" : "");
    var host = root.querySelector(".gv-widget-host");
    loadWidgetScript(spec.widget).then(function (fn) {
      host.innerHTML = "";
      fn(host, spec.opts || {});
    }).catch(function (e) {
      host.innerHTML = '<p class="w-miss">互动组件加载失败：' + esc(e.message) + "</p>";
    });
  }

  /* 3. Stepper：交互步进推演器 */
  function mountStepper(root, spec) {
    var steps = spec.steps || [];
    if (!steps.length) return;
    var cur = 0;

    root.innerHTML =
      headerHtml(spec, spec.tag || "交互推演") +
      '<div class="gv-tabs" role="tablist"></div>' +
      '<div class="gv-stage"></div>' +
      '<div class="gv-nav">' +
        '<button type="button" class="gv-prev">← 上一步</button>' +
        '<span class="gv-step-ind"></span>' +
        '<button type="button" class="gv-next">下一步 →</button>' +
      "</div>" +
      (spec.caption ? '<div class="gv-cap">' + esc(spec.caption) + "</div>" : "");

    var tabsEl = root.querySelector(".gv-tabs");
    var stageEl = root.querySelector(".gv-stage");
    var prevBtn = root.querySelector(".gv-prev");
    var nextBtn = root.querySelector(".gv-next");
    var indEl = root.querySelector(".gv-step-ind");

    tabsEl.innerHTML = steps.map(function (st, idx) {
      return '<button type="button" class="gv-tab" data-idx="' + idx + '">' + esc(st.label || ("步骤 " + (idx + 1))) + "</button>";
    }).join("");

    function render() {
      var st = steps[cur];
      Array.prototype.forEach.call(tabsEl.querySelectorAll(".gv-tab"), function (b, i) {
        b.classList.toggle("is-on", i === cur);
      });
      var parts = [];
      if (st.svg) parts.push('<div class="gv-svg-wrap">' + st.svg + "</div>");
      if (st.metrics) parts.push(renderMetricsHtml(st.metrics));
      if (st.bars) parts.push(renderBarsHtml(st.bars));
      if (st.note) parts.push('<div class="gv-note">' + renderMdInline(st.note) + "</div>");
      if (st.code) parts.push('<pre><code>' + esc(st.code) + "</code></pre>");
      stageEl.innerHTML = parts.join("");
      indEl.textContent = (cur + 1) + " / " + steps.length;
      prevBtn.disabled = cur === 0;
      nextBtn.disabled = cur === steps.length - 1;
    }

    tabsEl.addEventListener("click", function (e) {
      var b = e.target.closest(".gv-tab");
      if (!b) return;
      cur = parseInt(b.getAttribute("data-idx"), 10) || 0;
      render();
    });
    prevBtn.addEventListener("click", function () { if (cur > 0) { cur--; render(); } });
    nextBtn.addEventListener("click", function () { if (cur < steps.length - 1) { cur++; render(); } });
    render();
  }

  /* 4. Sliders：实时滑块与参数计算探针 */
  function mountSliders(root, spec) {
    var controls = spec.controls || [];
    if (!controls.length || typeof spec.compute !== "function") return;
    var vals = {};
    controls.forEach(function (c) { vals[c.id] = c.value; });

    root.innerHTML =
      headerHtml(spec, spec.tag || "动手试算") +
      '<div class="gv-ctrls"></div>' +
      '<div class="gv-out"></div>' +
      (spec.caption ? '<div class="gv-cap">' + esc(spec.caption) + "</div>" : "");

    var ctrlsEl = root.querySelector(".gv-ctrls");
    var outEl = root.querySelector(".gv-out");

    ctrlsEl.innerHTML = controls.map(function (c) {
      if (c.options && c.options.length) {
        return '<div class="gv-ctrl-row">' +
          '<label>' + esc(c.label) + "</label>" +
          '<select data-cid="' + esc(c.id) + '">' +
          c.options.map(function (opt) {
            var ov = typeof opt === "object" ? opt.value : opt;
            var ol = typeof opt === "object" ? opt.label : opt;
            return '<option value="' + esc(ov) + '"' + (String(ov) === String(c.value) ? " selected" : "") + ">" + esc(ol) + "</option>";
          }).join("") +
          "</select></div>";
      }
      return '<div class="gv-ctrl-row">' +
        '<label>' + esc(c.label) + "</label>" +
        '<input type="range" data-cid="' + esc(c.id) + '" min="' + esc(c.min) + '" max="' + esc(c.max) + '" step="' + esc(c.step || 1) + '" value="' + esc(c.value) + '">' +
        '<span class="gv-ctrl-val" data-cval="' + esc(c.id) + '"></span></div>';
    }).join("");

    function render() {
      controls.forEach(function (c) {
        if (!c.options) {
          var vEl = ctrlsEl.querySelector('[data-cval="' + c.id + '"]');
          if (vEl) {
            var txt = typeof c.format === "function" ? c.format(vals[c.id]) : (vals[c.id] + (c.unit ? " " + c.unit : ""));
            vEl.textContent = txt;
          }
        }
      });
      var res = spec.compute(vals) || {};
      var parts = [];
      if (res.svg) parts.push('<div class="gv-svg-wrap">' + res.svg + "</div>");
      if (res.metrics) parts.push(renderMetricsHtml(res.metrics));
      if (res.bars) parts.push(renderBarsHtml(res.bars));
      if (res.verdict) parts.push('<div class="gv-verdict">' + renderMdInline(res.verdict) + "</div>");
      outEl.innerHTML = parts.join("");
    }

    ctrlsEl.addEventListener("input", function (e) {
      var el = e.target;
      var cid = el.getAttribute("data-cid");
      if (!cid) return;
      vals[cid] = el.tagName === "SELECT" ? (isNaN(Number(el.value)) ? el.value : Number(el.value)) : Number(el.value);
      render();
    });
    ctrlsEl.addEventListener("change", function (e) {
      var el = e.target;
      var cid = el.getAttribute("data-cid");
      if (!cid) return;
      vals[cid] = el.tagName === "SELECT" ? (isNaN(Number(el.value)) ? el.value : Number(el.value)) : Number(el.value);
      render();
    });
    render();
  }

  /* 5. Decision：交互决策台 / 分诊器 */
  function mountDecision(root, spec) {
    var choices = spec.choices || [];
    if (!choices.length) return;
    var cur = 0;

    root.innerHTML =
      headerHtml(spec, spec.tag || "场景决策") +
      '<div class="gv-tabs" role="tablist"></div>' +
      '<div class="gv-stage"></div>' +
      (spec.caption ? '<div class="gv-cap">' + esc(spec.caption) + "</div>" : "");

    var tabsEl = root.querySelector(".gv-tabs");
    var stageEl = root.querySelector(".gv-stage");

    tabsEl.innerHTML = choices.map(function (ch, idx) {
      return '<button type="button" class="gv-tab" data-idx="' + idx + '">' + esc(ch.label) + "</button>";
    }).join("");

    function render() {
      var ch = choices[cur];
      Array.prototype.forEach.call(tabsEl.querySelectorAll(".gv-tab"), function (b, i) {
        b.classList.toggle("is-on", i === cur);
      });
      var parts = [];
      if (ch.svg) parts.push('<div class="gv-svg-wrap">' + ch.svg + "</div>");
      if (ch.metrics) parts.push(renderMetricsHtml(ch.metrics));
      if (ch.bars) parts.push(renderBarsHtml(ch.bars));
      if (ch.summary) parts.push('<div class="gv-note">' + renderMdInline(ch.summary) + "</div>");
      if (ch.recommend || ch.avoid) {
        parts.push('<div class="gv-decision-cols">' +
          (ch.recommend ? '<div class="gv-dec-card is-rec"><h4>✓ 推荐做法</h4>' + renderMdInline(ch.recommend) + "</div>" : "") +
          (ch.avoid ? '<div class="gv-dec-card is-avoid"><h4>✕ 什么时候别这么做</h4>' + renderMdInline(ch.avoid) + "</div>" : "") +
        "</div>");
      }
      stageEl.innerHTML = parts.join("");
    }

    tabsEl.addEventListener("click", function (e) {
      var b = e.target.closest(".gv-tab");
      if (!b) return;
      cur = parseInt(b.getAttribute("data-idx"), 10) || 0;
      render();
    });
    render();
  }

  /* 6. Scoreboard：Whole-Game 剥洋葱优化记分牌 */
  function mountScoreboard(root, spec) {
    var layers = spec.layers || [];
    if (!layers.length || typeof spec.compute !== "function") return;
    var state = {};
    layers.forEach(function (l) { state[l.id] = !!l.on; });

    root.innerHTML =
      headerHtml(spec, spec.tag || "整场球记分牌") +
      '<div class="gv-layers"></div>' +
      '<div class="gv-out"></div>' +
      (spec.caption ? '<div class="gv-cap">' + esc(spec.caption) + "</div>" : "");

    var layersEl = root.querySelector(".gv-layers");
    var outEl = root.querySelector(".gv-out");

    function render() {
      layersEl.innerHTML = layers.map(function (l) {
        var on = !!state[l.id];
        return '<label class="gv-layer' + (on ? " is-on" : "") + '">' +
          '<input type="checkbox" data-lid="' + esc(l.id) + '"' + (on ? " checked" : "") + ">" +
          '<span><span class="gv-layer-t">' + esc(l.label) + "</span>" +
          (l.desc ? '<span class="gv-layer-d">' + esc(l.desc) + "</span>" : "") + "</span></label>";
      }).join("");

      var res = spec.compute(state) || {};
      var parts = [];
      if (res.metrics) parts.push(renderMetricsHtml(res.metrics));
      if (res.bars) parts.push(renderBarsHtml(res.bars));
      if (res.verdict) parts.push('<div class="gv-verdict">' + renderMdInline(res.verdict) + "</div>");
      outEl.innerHTML = parts.join("");
    }

    layersEl.addEventListener("change", function (e) {
      var cb = e.target;
      var lid = cb.getAttribute("data-lid");
      if (!lid) return;
      state[lid] = !!cb.checked;
      render();
    });
    render();
  }

  V.mount = function (container, spec) {
    if (!container || !spec) return;
    container.className = "gv-box";
    var t = spec.type || (spec.svg ? "svg" : spec.widget ? "widget" : "");
    if (t === "svg") mountSvg(container, spec);
    else if (t === "widget") mountWidget(container, spec);
    else if (t === "stepper") mountStepper(container, spec);
    else if (t === "sliders") mountSliders(container, spec);
    else if (t === "decision") mountDecision(container, spec);
    else if (t === "scoreboard") mountScoreboard(container, spec);
  };
})();
