/* 聚合工具（PLAN §10.5.2）
   受保护文件。figures.html / review.html 用它从章节 HTML 里抽节点。
   原则：不复制内容，单一真相源仍是章节文件。 */
(function () {
  "use strict";
  var A = window.IEAgg = {};

  function builtChapters() {
    /* 只聚合正文。附录（phase "px"）既没有图也没有复习数据，
       以前没过滤，于是 figures/review/C/D 每次加载都多抓 5 个附录——
       附录 C 甚至会抓自己（第 4 轮）。 */
    return ((window.TOC && window.TOC.chapters) || []).filter(function (c) {
      return c.status === "built" && c.file && c.phase !== "px";
    });
  }
  A.builtChapters = builtChapters;

  /* 拉取所有已建章节的 DOM。base 是章节目录前缀。 */
  A.fetchDocs = function (base) {
    base = base || "ch/";
    var p = new DOMParser();
    return Promise.all(builtChapters().map(function (c) {
      return fetch(base + c.file)
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (t) { return { ch: c.n, title: c.title, file: c.file, doc: p.parseFromString(t, "text/html") }; })
        .catch(function (e) {
          console.warn("抓取第 " + c.n + " 章失败：" + e.message);
          return { ch: c.n, title: c.title, file: c.file, doc: null, error: e.message };
        });
    })).then(function (docs) {
      /* 每个 fetch 的异常都在上面被吞掉了，于是调用方的 .catch() 永远不触发——
         在 file:// 下用户只会看到空白的「0 份资料」而收不到「要用本地服务器」的提示。
         全军覆没时在这里抛出去，让 C / D 的 .catch() 真的能跑（第 4 轮）。 */
      if (docs.length && docs.every(function (d) { return !d.doc; })) {
        throw new Error("一章都没抓到（" + (docs[0].error || "未知原因") + "）");
      }
      return docs;
    });
  };

  /* 取一章里所有 <figure class="fig"> */
  A.figuresOf = function (entry) {
    if (!entry.doc) return [];
    return Array.prototype.slice.call(entry.doc.querySelectorAll("figure.fig"));
  };

  /* 按 id 取某张图，返回可直接插入当前文档的克隆节点 */
  A.figureById = function (docs, id) {
    for (var i = 0; i < docs.length; i++) {
      if (!docs[i].doc) continue;
      var f = docs[i].doc.getElementById(id);
      if (f) return { node: document.importNode(f, true), ch: docs[i].ch, file: docs[i].file };
    }
    return null;
  };

  /* SVG 里的 marker id 在聚合页面会撞车（多章的图放一页），重写成唯一的 */
  A.dedupeMarkers = function (root, salt) {
    var defs = root.querySelectorAll("marker[id]");
    Array.prototype.forEach.call(defs, function (m) {
      var old = m.id, neo = old + "-" + salt;
      m.id = neo;
      var users = root.querySelectorAll('[marker-end],[marker-start],[marker-mid]');
      Array.prototype.forEach.call(users, function (u) {
        ["marker-end", "marker-start", "marker-mid"].forEach(function (attr) {
          var v = u.getAttribute(attr);
          if (v && v.indexOf("#" + old + ")") >= 0) u.setAttribute(attr, "url(#" + neo + ")");
        });
      });
    });
    return root;
  };

  A.load = function (base) {
    return (window.IE && window.IE.loadAll ? window.IE.loadAll(base) : Promise.resolve([]))
      .then(function () { return A.fetchDocs(base); });
  };
})();
