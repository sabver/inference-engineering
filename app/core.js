/* core.js — registry, storage, router, small utils. No build step, works from file:// */
window.IE = (function () {
  const chapters = [];
  const chapterById = {};
  const diagrams = {};
  let glossary = [];

  /* ---------------- registry ---------------- */
  function addChapter(ch) {
    ch.concepts = ch.concepts || [];
    ch.exercises = ch.exercises || [];
    ch.diagrams = ch.diagrams || [];
    ch.sections = ch.sections || [];
    ch.concepts.forEach((c, i) => { c.id = ch.id + '-c' + i; c.chapter = ch.id; });
    ch.exercises.forEach((e, i) => { e.id = ch.id + '-e' + i; e.chapter = ch.id; });
    chapters.push(ch);
    chapterById[ch.id] = ch;
    chapters.sort((a, b) => a.num - b.num);
  }
  function addDiagram(d) { diagrams[d.id] = d; }
  function setGlossary(list) { glossary = list; }

  /* ---------------- storage ---------------- */
  const KEY = 'ie-study-v1';
  const defaults = () => ({
    theme: 'dark',
    concepts: {},          // conceptId -> 'ok' | 'warn'
    exercises: {},         // exerciseId -> {n, ok, last, bestScore}
    mistakes: [],          // [{id, mode, at, score}]
    days: [],              // 'YYYY-MM-DD' study days
    totals: { translate: 0, cloze: 0, correctCloze: 0, blanks: 0 },
    blankRate: 0.22,
    drillLen: 8
  });
  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      return Object.assign(defaults(), JSON.parse(raw));
    } catch (e) { return defaults(); }
  }
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    }, 120);
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function touchDay() {
    const t = today();
    if (state.days[state.days.length - 1] !== t) { state.days.push(t); save(); }
  }
  function streak() {
    if (!state.days.length) return 0;
    const set = new Set(state.days);
    let n = 0;
    const d = new Date();
    for (;;) {
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      if (set.has(k)) { n++; d.setDate(d.getDate() - 1); } else break;
    }
    return n;
  }

  function markConcept(id, status) {
    if (!status || state.concepts[id] === status) delete state.concepts[id];
    else state.concepts[id] = status;
    touchDay(); save();
  }
  function conceptStatus(id) { return state.concepts[id] || null; }

  function recordExercise(ex, mode, score) {
    const rec = state.exercises[ex.id] || { n: 0, ok: 0, best: 0 };
    rec.n++; rec.last = Date.now();
    rec.best = Math.max(rec.best || 0, score);
    if (score >= 0.8) rec.ok++;
    state.exercises[ex.id] = rec;
    if (mode === 'cloze') state.totals.cloze++; else state.totals.translate++;
    if (score < 0.8) {
      state.mistakes = state.mistakes.filter(m => m.id !== ex.id);
      state.mistakes.unshift({ id: ex.id, mode: mode, at: Date.now(), score: score });
      if (state.mistakes.length > 300) state.mistakes.length = 300;
    } else {
      state.mistakes = state.mistakes.filter(m => m.id !== ex.id);
    }
    touchDay(); save();
  }
  function exerciseById(id) {
    const ch = chapterById[id.split('-')[0]];
    if (!ch) return null;
    return ch.exercises.find(e => e.id === id) || null;
  }
  function conceptById(id) {
    const ch = chapterById[id.split('-')[0]];
    if (!ch) return null;
    return ch.concepts.find(c => c.id === id) || null;
  }

  function chapterProgress(ch) {
    const total = ch.concepts.length || 1;
    let ok = 0;
    ch.concepts.forEach(c => { if (state.concepts[c.id] === 'ok') ok++; });
    const exTotal = ch.exercises.length || 1;
    let exOk = 0;
    ch.exercises.forEach(e => { const r = state.exercises[e.id]; if (r && r.best >= 0.8) exOk++; });
    return {
      conceptPct: ok / total,
      exercisePct: exOk / exTotal,
      overall: (ok / total) * 0.5 + (exOk / exTotal) * 0.5,
      conceptOk: ok, conceptTotal: ch.concepts.length,
      exerciseOk: exOk, exerciseTotal: ch.exercises.length
    };
  }

  /* ---------------- utils ---------------- */
  function h(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'html') el.innerHTML = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) el.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(c => { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  // deterministic PRNG so a drill set can be reproduced / varied by seed
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function shuffle(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor((rand ? rand() : Math.random()) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function pct(x) { return Math.round(x * 100) + '%'; }

  function allConcepts() { return chapters.reduce((a, c) => a.concat(c.concepts), []); }
  function allExercises() { return chapters.reduce((a, c) => a.concat(c.exercises), []); }

  return {
    chapters, chapterById, diagrams,
    get glossary() { return glossary; },
    addChapter, addDiagram, setGlossary,
    get state() { return state; },
    save, load, today, touchDay, streak,
    markConcept, conceptStatus, recordExercise, exerciseById, conceptById,
    chapterProgress, allConcepts, allExercises,
    h, esc, rng, shuffle, pct,
    resetAll() { state = defaults(); try { localStorage.removeItem(KEY); } catch (e) {} }
  };
})();
