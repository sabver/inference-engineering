/* 内联摘录（配合 read.html 与 app/md.js）
   受保护文件。

   用法：
     <div class="excerpt" data-src="books/web-books/scaling-book/roofline.md"
          data-sec="Visualizing rooflines" data-n="2"></div>

   行为：按需加载离线 markdown-it + KaTeX，读取本地文件，抽出指定小节的前 n 段，
   就地完整渲染 Markdown / 数学公式 / 链接，并附署名和「读全文」。
   这是在读者自己的浏览器里渲染他本地已有的文件，不往教程里复制任何副本。

   只对本地 Markdown 有效。论文 PDF 和版权书一律用链接 + 页码锚点，不做摘录。 */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function meta(src, json) {
    var best = null;
    if (json && json.sources) {
      Object.keys(json.sources).forEach(function (k) {
        var s = json.sources[k];
        if (s.local && src.indexOf(s.local) === 0) {
          if (!best || s.local.length > best.local.length) best = s;
        }
      });
    }
    return best;
  }

  function init() {
    var nodes = document.querySelectorAll(".excerpt[data-src]");
    if (!nodes.length || !window.IEMd) return;
    var base = location.pathname.indexOf("/ch/") >= 0 ? "../../" : "../";
    var readerBase = location.pathname.indexOf("/ch/") >= 0 ? "../read.html" : "read.html";
    var needBib = Array.prototype.some.call(nodes, function (el) {
      return (el.getAttribute("data-src") || "").indexOf("books/web-books/scaling-book/") === 0;
    });

    Promise.all([
      window.IEMd.ready ? window.IEMd.ready() : Promise.resolve(),
      fetch(base + "roadmap-sources.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      needBib
        ? fetch(base + "books/web-books/scaling-book/assets/bibliography/main.bib")
            .then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; })
        : Promise.resolve("")
    ]).then(function (res) {
      var json = res[1];
      var bib = res[2] && window.IEMd.parseBib ? window.IEMd.parseBib(res[2]) : {};

      Array.prototype.forEach.call(nodes, function (el) {
        var src = el.getAttribute("data-src");
        var sec = el.getAttribute("data-sec");
        var n = parseInt(el.getAttribute("data-n") || "2", 10);
        var info = meta(src, json);
        var href = readerBase + "?src=" + encodeURIComponent(src) + (sec ? "&sec=" + encodeURIComponent(sec) : "");

        fetch(base + src)
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
          .then(function (text) {
            var body = text, title = sec || "";
            if (sec) {
              var s = window.IEMd.section(text, sec);
              if (s) { body = s.md; title = s.title; }
            }
            var lead = window.IEMd.lead(body, n);
            var rendered = window.IEMd.render(lead, {
              srcPath: src,
              bib: bib,
              onlineUrl: info && info.url,
              readerBase: readerBase,
              rootPrefix: base
            });
            el.innerHTML =
              '<div class="ex-head">' + esc(info ? info.title : src.split("/").pop()) +
                (title ? ' <span class="ex-sec">· ' + esc(title) + "</span>" : "") + "</div>" +
              '<div class="ex-body md-body">' + rendered + "</div>" +
              '<div class="ex-foot"><a href="' + esc(href) + '">在阅读器里读全文 →</a>' +
                (info && info.url ? ' <a href="' + esc(info.url) + '" target="_blank" rel="noopener">原版</a>' : "") +
              "</div>";
            var exBody = el.querySelector(".ex-body");
            if (exBody && window.IEMd.enhance) {
              window.IEMd.enhance(exBody, {
                srcPath: src,
                readerBase: readerBase,
                rootPrefix: base,
                isSectionView: true
              });
            }
          })
          .catch(function (e) {
            el.innerHTML = '<div class="ex-body" style="color:var(--muted)">摘录读取失败（' + esc(e.message) +
              '）。<a href="' + esc(href) + '">在阅读器里打开 →</a></div>';
          });
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
