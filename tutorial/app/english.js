/* 英语训练：翻译评分 + 挖空生成 / 批改
   受保护文件。UI/UX 与评分口径对齐项目根目录的复习台（app/exercise.js），避免两套体验。

   翻译评分：
     score = 关键表达覆盖率 × 0.6 + 词袋 F1 × 0.4        （没有 keys 时退化为纯 F1）
     词袋 F1 = 实词的 precision 与 recall 的调和平均（去停用词、轻量词干化）
     ≥ 80 分达标；低于 80 进错题本，重练达标后移出。

   挖空出题：按「值不值得挖」给每个词打分，优先挖术语、缩写、连字符复合词和易错介词，
   并避免两个空挨在一起。
*/
(function () {
  "use strict";
  var E = window.IEEng = {};

  var STOP = ("a an the is are was were be been being am of to in on at for with by from as and " +
    "or that this these those it its you your we our they their he she i not no do does did so " +
    "if than then but into out up down over under about more most very can could will would " +
    "should may might must have has had there here when while because only just also which who").split(" ");
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });

  /* 介词搭配是中国学习者的高频错点，即使是停用词也值得挖 */
  var WORTH_BLANK = { of: 1, to: 1, in: 1, on: 1, at: 1, for: 1, with: 1, by: 1, from: 1, into: 1, than: 1 };

  function normWord(w) { return String(w).toLowerCase().replace(/[^a-z0-9-]/g, ""); }

  function stem(w) {
    w = normWord(w);
    if (w.length < 4) return w;
    if (/ies$/.test(w)) return w.slice(0, -3) + "y";
    if (/sses$/.test(w)) return w.slice(0, -2);
    if (/ss$/.test(w)) return w;
    if (/s$/.test(w)) w = w.slice(0, -1);
    if (/ing$/.test(w) && w.length > 5) w = w.slice(0, -3);
    else if (/ed$/.test(w) && w.length > 4) w = w.slice(0, -2);
    return w.replace(/e$/, "");
  }
  E.stem = stem;

  /* 切成 token：{t 原文, word 是否是可处理的词} */
  function tokenize(s) {
    return String(s || "").split(/(\s+|[.,;:!?()"'“”])/).filter(function (t) { return t !== ""; })
      .map(function (t) { return { t: t, word: /[A-Za-z0-9]/.test(t) }; });
  }
  E.tokenize = tokenize;

  /* 2026-11-29（P2 打磨）：将连字符拆词统一到 bagScore / wordDiff / markup，
     避免 "grouped query attention" vs "grouped-query attention" 在关键词分与词袋分/高亮上口径割裂。
     tokenize() 保持原样，让挖空题（makeCloze）仍将连字符复合词视作一个空。 */
  function splitWords(s) {
    return tokenize(s).filter(function (t) { return t.word; }).reduce(function (acc, t) {
      String(t.t).split(/-+/).forEach(function (part) {
        if (/[A-Za-z0-9]/.test(part)) acc.push(part);
      });
      return acc;
    }, []);
  }

  function contentStems(s) {
    return splitWords(s)
      .map(function (w) { return { raw: normWord(w), st: stem(w) }; })
      .filter(function (o) { return o.raw && !STOPSET[o.raw]; });
  }

  function bagScore(user, ref) {
    var u = contentStems(user).map(function (o) { return o.st; });
    var r = contentStems(ref).map(function (o) { return o.st; });
    if (!r.length) return 0;
    var pool = {};
    u.forEach(function (w) { pool[w] = (pool[w] || 0) + 1; });
    var hit = 0;
    r.forEach(function (w) { if (pool[w] > 0) { pool[w]--; hit++; } });
    var recall = hit / r.length;
    var precision = u.length ? hit / u.length : 0;
    return (precision + recall) ? (2 * precision * recall) / (precision + recall) : 0;
  }
  E.bagScore = bagScore;

  /* 词级 LCS diff：标出你多写的和漏掉的 */
  function wordDiff(user, ref) {
    var A = splitWords(user);
    var B = splitWords(ref);
    var an = A.map(stem), bn = B.map(stem);
    var n = A.length, m = B.length;
    var dp = [];
    for (var x = 0; x <= n; x++) dp.push(new Uint16Array(m + 1));
    for (var i = n - 1; i >= 0; i--)
      for (var j = m - 1; j >= 0; j--)
        dp[i][j] = an[i] === bn[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    var out = [], a = 0, b = 0;
    while (a < n && b < m) {
      if (an[a] === bn[b]) { out.push({ k: "same", t: B[b] }); a++; b++; }
      else if (dp[a + 1][b] >= dp[a][b + 1]) { out.push({ k: "del", t: A[a] }); a++; }
      else { out.push({ k: "add", t: B[b] }); b++; }
    }
    while (a < n) out.push({ k: "del", t: A[a++] });
    while (b < m) out.push({ k: "add", t: B[b++] });
    return out;
  }
  E.wordDiff = wordDiff;

  E.grade = function (user, item) {
    var kws = item.keys || [];
    var uTok = tokenize(user).filter(function (t) { return t.word; }).map(function (t) { return normWord(t.t); });
    var uStem = uTok.map(stem);
    /* 连字符要拆开再比。全站 32 个 keys 带连字符（grouped-query attention、
       out-of-memory、mixture-of-experts…），而 normWord 保留 `-`、
       split 只按空白切——用户敲「grouped query attention」会判成没命中（第 5 轮）。
       把连字符一律当成分词符，两种写法就都能命中；
       只在拆完之后滤掉纯连接词，免得 of / to 这种自己凑成命中。 */
    var STOP = { of: 1, to: 1, in: 1, on: 1, at: 1, by: 1, the: 1, a: 1, an: 1, and: 1, or: 1, for: 1 };
    function flatten(x) {
      return String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
    }
    var uFlat = [], uFlatStem = [];
    uTok.forEach(function (t) {
      flatten(t).forEach(function (w) { uFlat.push(w); uFlatStem.push(stem(w)); });
    });
    var kwResults = kws.map(function (k) {
      var parts = flatten(k).filter(function (p) { return !STOP[p]; });
      if (!parts.length) parts = flatten(k);
      var hit = parts.every(function (p) {
        return uFlat.indexOf(p) >= 0 || uFlatStem.indexOf(stem(p)) >= 0;
      });
      return { kw: k, hit: hit };
    });
    var kwCov = kws.length ? kwResults.filter(function (r) { return r.hit; }).length / kws.length : null;
    var bag = bagScore(user, item.en);
    var raw = kwCov === null ? bag : kwCov * 0.6 + bag * 0.4;
    var score = Math.round(raw * 100);
    if (!String(user || "").trim()) score = 0;
    return {
      score: score, pass: score >= 80, kwCov: kwCov, bag: bag,
      keywords: kwResults,
      keyHits: kwResults.filter(function (r) { return r.hit; }).map(function (r) { return r.kw; }),
      keyMisses: kwResults.filter(function (r) { return !r.hit; }).map(function (r) { return r.kw; }),
      diff: wordDiff(user, item.en)
    };
  };

  /* 参考答案逐词着色：命中绿、漏掉红（停用词不着色；连字符复合词按子词着色与评分口径对齐） */
  E.markup = function (item, res) {
    var uStem = {};
    splitWords(res._user || "").forEach(function (w) { uStem[stem(w)] = 1; });
    return tokenize(item.en).map(function (tk) {
      if (!tk.word) return tk.t;
      if (tk.t.indexOf("-") >= 0) {
        return tk.t.split(/(-+)/).map(function (seg) {
          if (!seg || /^-+$/.test(seg)) return seg;
          var raw = normWord(seg);
          if (!raw || STOPSET[raw]) return '<span class="w-stop">' + seg + "</span>";
          return '<span class="' + (uStem[stem(seg)] ? "w-hit" : "w-miss-w") + '">' + seg + "</span>";
        }).join("");
      }
      var raw = normWord(tk.t);
      if (STOPSET[raw]) return '<span class="w-stop">' + tk.t + "</span>";
      return '<span class="' + (uStem[stem(tk.t)] ? "w-hit" : "w-miss-w") + '">' + tk.t + "</span>";
    }).join("");
  };

  /* ---------- 挖空填词 ---------- */
  function blankWorth(tok) {
    var raw = normWord(tok.t);
    if (!raw) return 0;
    var s = 1;
    if (STOPSET[raw]) s = WORTH_BLANK[raw] ? 0.9 : 0;
    if (/^\d+(\.\d+)?$/.test(raw)) s = 0.4;
    if (/^[A-Z]{2,}$/.test(tok.t.replace(/[^A-Za-z]/g, ""))) s += 2.2;   // TTFT / KV / GPU
    if (tok.t.indexOf("-") > 0) s += 1.8;                                 // memory-bound
    if (raw.length > 7) s += 0.6;
    return s;
  }

  /* 生成挖空题。n 为挖几个空（2–7），随机但偏向高价值词，且不相邻 */
  E.makeCloze = function (item, n) {
    var toks = tokenize(item.en);
    var cand = [];
    toks.forEach(function (tk, i) {
      if (!tk.word) return;
      var w = blankWorth(tk);
      if (w > 0) cand.push({ i: i, w: w + Math.random() * 0.5 });
    });
    cand.sort(function (a, b) { return b.w - a.w; });
    n = Math.max(2, Math.min(n || 4, 7, cand.length));
    var chosen = [], used = {};
    for (var k = 0; k < cand.length && chosen.length < n; k++) {
      var idx = cand[k].i;
      if (used[idx - 2] || used[idx - 1] || used[idx + 1] || used[idx + 2]) continue;  // 不挨着
      used[idx] = 1; chosen.push(idx);
    }
    chosen.sort(function (a, b) { return a - b; });
    return {
      tokens: toks,
      blanks: chosen.map(function (i) { return { i: i, answer: toks[i].t }; })
    };
  };

  E.checkBlank = function (ans, answer) {
    var a = normWord(ans), b = normWord(answer);
    if (!a) return false;
    if (a === b) return true;
    if (a.replace(/-/g, "") === b.replace(/-/g, "")) return true;   // memory bound ≈ memory-bound
    return b.length > 4 && stem(a) === stem(b);                      // 单复数 / 时态
  };
})();
