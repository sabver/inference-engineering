/* 复习数据注册表（PLAN §10.5）
   受保护文件。章节只写 ch/NN.data.js，不改这里。

   用法：聚合页面按 toc.js 的清单注入 <script src="ch/NN.data.js">，
   每个数据文件调用一次 IE.addChapterData({...})。 */
(function () {
  "use strict";

  var IE = window.IE || (window.IE = {});
  IE.chapters = IE.chapters || [];
  IE._byCh = IE._byCh || {};

  IE.addChapterData = function (d) {
    if (!d || !d.ch) { console.warn("addChapterData: 缺少 ch 字段", d); return; }
    if (IE._byCh[d.ch]) { console.warn("addChapterData: 第 " + d.ch + " 章重复注册，忽略后一次"); return; }
    d.concepts = d.concepts || [];
    d.english = d.english || [];
    d.concepts.forEach(function (c) { c.ch = d.ch; });
    d.english.forEach(function (e, i) { e.ch = d.ch; e.id = d.ch + "-" + (i + 1); });
    IE._byCh[d.ch] = d;
    IE.chapters.push(d);
    IE.chapters.sort(function (a, b) { return String(a.ch).localeCompare(String(b.ch)); });
  };

  IE.allConcepts = function () {
    return IE.chapters.reduce(function (a, c) { return a.concat(c.concepts); }, []);
  };
  IE.allEnglish = function () {
    return IE.chapters.reduce(function (a, c) { return a.concat(c.english); }, []);
  };

  /* 按 toc.js 加载所有已建章节的数据文件，返回 Promise

     只取正文章节：附录（phase "px"）没有复习数据，放进来会去 fetch 一个
     不存在的 ch/<n>.data.js，于是每次打开 review.html / english.html 都报一条 404。
     （这是 2026-11-29 修的；在那之前附录 E 一直在报 404 ch/E.data.js。） */
  IE.loadAll = function (base) {
    base = base || "ch/";
    var toc = (window.TOC && window.TOC.chapters) || [];
    var built = toc.filter(function (c) { return c.status === "built" && c.phase !== "px"; });
    return Promise.all(built.map(function (c) {
      return new Promise(function (res) {
        var s = document.createElement("script");
        s.src = base + c.n + ".data.js";
        s.onload = function () { res({ ch: c.n, ok: true }); };
        s.onerror = function () { console.warn("第 " + c.n + " 章缺少数据文件 " + s.src); res({ ch: c.n, ok: false }); };
        document.head.appendChild(s);
      });
    }));
  };

  /* 自检：给写章节的人用，控制台会报出不合规的条目（PLAN §10.5.1） */
  IE.lint = function () {
    var bad = [];
    IE.chapters.forEach(function (d) {
      if (d.concepts.length < 8) bad.push("第 " + d.ch + " 章概念不足 8 个（" + d.concepts.length + "）");
      if (d.english.length < 10) bad.push("第 " + d.ch + " 章英译不足 10 道（" + d.english.length + "）");
      d.concepts.forEach(function (c) {
        if (!c.def) bad.push(d.ch + " · " + c.en + " 缺 def");
        else if (c.def.length > 40) bad.push(d.ch + " · " + c.en + " 的 def 超过 40 字（" + c.def.length + "）");
        if (!c.fig && !c.sec) bad.push(d.ch + " · " + c.en + " 既无 fig 也无 sec");
      });
      var kinds = {};
      d.english.forEach(function (e) {
        kinds[e.kind] = 1;
        if (!e.keys || !e.keys.length) bad.push(d.ch + " · 英译 " + e.id + " 缺 keys");
      });
      ["def", "explain", "collocation"].forEach(function (k) {
        if (!kinds[k]) bad.push("第 " + d.ch + " 章英译缺 kind=" + k + " 的题");
      });
    });
    return bad;
  };
})();
