/* exercise.js — 翻译评分 + 挖空生成 / 批改 */
(function (IE) {
  const STOP = new Set(('a an the of to in on for and or but is are be been being by with as that this these those it its from at than then ' +
    'into can could may might will would shall should must do does did not no nor so such both each more most other some any ' +
    'only own same too very just also while when where which who whom whose what how why if because about across after before ' +
    'between during over under up down out off again further once here there all they them their you your we our i he she his her ' +
    'one two three many much per via rather often usually typically generally always never still yet already even ever').split(' '));

  // 这些词即使在停用词表里也值得挖（介词搭配是中国学习者的高频错点）
  const KEEP_PREP = new Set(['per', 'into', 'across', 'between', 'during', 'rather', 'than', 'via', 'onto', 'within', 'without', 'beyond']);

  function normWord(w) {
    return String(w).toLowerCase().replace(/^[^a-z0-9À-ɏ]+|[^a-z0-9À-ɏ]+$/g, '');
  }
  // 轻量词干化：只为了让「单复数 / 时态」不同也能算答对
  function stem(w) {
    w = normWord(w);
    if (w.length < 4) return w;
    if (/ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (/sses$/.test(w)) w = w.slice(0, -2);          // processes → process
    else if (/ss$/.test(w)) { /* process, access: 保持原样 */ }
    else if (/(ing|edly|ied|ed|ly)$/.test(w)) w = w.replace(/(ing|edly|ied|ed|ly)$/, '');
    else if (/s$/.test(w)) w = w.slice(0, -1);
    return w.replace(/e$/, '');                            // calculate/calculating → calculat
  }
  // 把句子切成 token：{t: 原文, w: 可挖词(或 null)}
  function tokenize(s) {
    const out = [];
    const re = /([A-Za-z0-9][A-Za-z0-9'’\-\.:\/]*[A-Za-z0-9)]|[A-Za-z0-9])|(\s+)|([^A-Za-z0-9\s]+)/g;
    let m;
    while ((m = re.exec(s))) {
      if (m[1]) out.push({ t: m[1], word: true });
      else out.push({ t: m[0], word: false });
    }
    return out;
  }

  function blankScore(tok, keywords) {
    const n = normWord(tok.t);
    if (!n || n.length < 2) return -1;
    if (/^\d+(\.\d+)?$/.test(n)) return 0.4;              // 数字可挖但优先级低
    let s = 0;
    const kwHit = keywords && keywords.some(k => normWord(k) === n || stem(k) === stem(n));
    if (kwHit) s += 3;
    if (/^[A-Z]{2,}$/.test(tok.t.replace(/[^A-Za-z]/g, ''))) s += 2.2;  // 缩写 TTFT / KV / MoE
    if (tok.t.indexOf('-') > 0) s += 1.8;                               // memory-bound
    if (STOP.has(n)) s += KEEP_PREP.has(n) ? 0.35 : -2;
    if (n.length >= 9) s += 1.2; else if (n.length >= 6) s += 0.7;
    if (/(ing|tion|sion|ment|ity|ance|ence|ness)$/.test(n)) s += 0.5;
    return s;
  }

  /* 生成挖空题：返回 {tokens, blanks:[{i, answer}]} */
  function makeCloze(en, keywords, rate, rand) {
    const tokens = tokenize(en);
    const cand = [];
    tokens.forEach((tk, i) => {
      if (!tk.word) return;
      const s = blankScore(tk, keywords);
      if (s > 0) cand.push({ i: i, s: s + rand() * 0.9 });
    });
    const wordCount = tokens.filter(t => t.word).length;
    let want = Math.round(wordCount * (rate || 0.22));
    want = Math.max(2, Math.min(want, 7, cand.length));
    cand.sort((a, b) => b.s - a.s);
    // 避免相邻两个空挨在一起，读起来还算完整句子
    const chosen = [];
    const gap = wordCount < 10 ? 1 : 2;
    for (const c of cand) {
      if (chosen.length >= want) break;
      if (chosen.some(x => Math.abs(x.i - c.i) <= gap)) continue;
      chosen.push(c);
    }
    if (chosen.length < 2) cand.slice(0, 2).forEach(c => { if (!chosen.includes(c)) chosen.push(c); });
    chosen.sort((a, b) => a.i - b.i);
    return {
      tokens: tokens,
      blanks: chosen.map(c => ({ i: c.i, answer: tokens[c.i].t }))
    };
  }

  function checkBlank(input, answer) {
    const a = normWord(input), b = normWord(answer);
    if (!a) return false;
    if (a === b) return true;
    if (a.replace(/-/g, '') === b.replace(/-/g, '')) return true;   // memory bound ≈ memory-bound
    if (b.length > 5 && stem(a) === stem(b)) return true;           // 允许单复数 / 时态
    return false;
  }

  /* ---------------- 翻译评分 ---------------- */
  function bagScore(user, ref) {
    const u = tokenize(user).filter(t => t.word).map(t => stem(t.t)).filter(w => w && !STOP.has(w));
    const r = tokenize(ref).filter(t => t.word).map(t => stem(t.t)).filter(w => w && !STOP.has(w));
    if (!r.length) return 0;
    const pool = {};
    u.forEach(w => pool[w] = (pool[w] || 0) + 1);
    let hit = 0;
    r.forEach(w => { if (pool[w] > 0) { pool[w]--; hit++; } });
    const recall = hit / r.length;
    const precision = u.length ? hit / u.length : 0;
    return precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  }

  function gradeTranslation(user, ex) {
    const kws = ex.keywords || [];
    const uTok = tokenize(user).filter(t => t.word).map(t => normWord(t.t));
    const uStem = uTok.map(stem);
    const kwResults = kws.map(k => {
      const parts = String(k).trim().split(/\s+/).map(normWord).filter(Boolean);
      const hit = parts.every(p => uTok.indexOf(p) >= 0 || uStem.indexOf(stem(p)) >= 0);
      return { kw: k, hit: hit };
    });
    const kwCov = kws.length ? kwResults.filter(r => r.hit).length / kws.length : null;
    const bag = bagScore(user, ex.en);
    const score = kwCov === null ? bag : kwCov * 0.6 + bag * 0.4;
    return { score: score, bag: bag, kwCov: kwCov, keywords: kwResults, diff: wordDiff(user, ex.en) };
  }

  /* LCS 词级 diff：标出你写的多余词 / 漏掉的词 */
  function wordDiff(user, ref) {
    const A = tokenize(user).filter(t => t.word).map(t => t.t);
    const B = tokenize(ref).filter(t => t.word).map(t => t.t);
    const an = A.map(stem), bn = B.map(stem);
    const n = A.length, m = B.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        dp[i][j] = an[i] === bn[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (an[i] === bn[j]) { out.push({ k: 'same', t: B[j] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ k: 'del', t: A[i] }); i++; }
      else { out.push({ k: 'add', t: B[j] }); j++; }
    }
    while (i < n) out.push({ k: 'del', t: A[i++] });
    while (j < m) out.push({ k: 'add', t: B[j++] });
    return out;
  }

  /* 高亮参考答案中命中 / 未命中的词 */
  function markReference(user, ref) {
    const uStem = new Set(tokenize(user).filter(t => t.word).map(t => stem(t.t)));
    return tokenize(ref).map(tk => {
      if (!tk.word) return IE.esc(tk.t);
      const s = stem(tk.t);
      if (STOP.has(normWord(tk.t))) return IE.esc(tk.t);
      return '<span class="' + (uStem.has(s) ? 'hit' : 'miss') + '">' + IE.esc(tk.t) + '</span>';
    }).join('');
  }

  /* 组卷：从若干章里抽题 */
  function buildSet(opts) {
    const rand = IE.rng(opts.seed || Date.now());
    let pool = [];
    (opts.chapters && opts.chapters.length ? opts.chapters : IE.chapters.map(c => c.id))
      .forEach(id => { const ch = IE.chapterById[id]; if (ch) pool = pool.concat(ch.exercises); });
    if (opts.types && opts.types.length) pool = pool.filter(e => opts.types.indexOf(e.type) >= 0);
    if (opts.onlyMistakes) {
      const ids = new Set(IE.state.mistakes.map(m => m.id));
      pool = pool.filter(e => ids.has(e.id));
    }
    if (opts.weakFirst) {
      pool = pool.map(e => {
        const r = IE.state.exercises[e.id];
        const w = !r ? 1.0 : (r.best >= 0.8 ? 0.15 : 0.7);
        return { e: e, k: w + rand() * 0.5 };
      }).sort((a, b) => b.k - a.k).map(x => x.e);
    } else {
      pool = IE.shuffle(pool, rand);
    }
    const n = Math.min(opts.count || 8, pool.length);
    return pool.slice(0, n);
  }

  IE.ex = { tokenize, normWord, stem, makeCloze, checkBlank, gradeTranslation, markReference, wordDiff, buildSet };
})(window.IE);
