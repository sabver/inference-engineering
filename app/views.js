/* views.js — 页面渲染 */
(function (IE) {
  const view = () => document.getElementById('view');
  const h = IE.h, esc = IE.esc;

  function setView(nodes) {
    const v = view();
    v.innerHTML = '';
    (Array.isArray(nodes) ? nodes : [nodes]).forEach(n => n && v.appendChild(n));
    v.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  function go(route) { location.hash = route; }

  function pageHead(eyebrow, title, en, lede) {
    return h('div', { class: 'page-head' }, [
      h('div', { class: 'eyebrow', text: eyebrow }),
      h('h1', { html: esc(title) + (en ? ' <span class="h1-en">' + esc(en) + '</span>' : '') }),
      lede ? h('p', { class: 'lede', html: lede }) : null
    ]);
  }

  function typeLabel(t) {
    return t === 'def' ? '概念定义句' : t === 'long' ? '技术说明句' : t === 'phrase' ? '术语搭配' : t;
  }

  /* ============================= 学习面板 ============================= */
  function home() {
    const concepts = IE.allConcepts(), exs = IE.allExercises();
    const okC = concepts.filter(c => IE.conceptStatus(c.id) === 'ok').length;
    const warnC = concepts.filter(c => IE.conceptStatus(c.id) === 'warn').length;
    const okE = exs.filter(e => { const r = IE.state.exercises[e.id]; return r && r.best >= 0.8; }).length;
    const doneE = exs.filter(e => IE.state.exercises[e.id]).length;
    const figures = Object.keys(IE.diagrams).length;

    const stats = h('div', { class: 'grid four' }, [
      stat('概念掌握', okC + ' / ' + concepts.length, warnC ? warnC + ' 个标记为“模糊”' : '点概念卡上的按钮标记'),
      stat('英语练习', okE + ' / ' + exs.length, '已练 ' + doneE + ' 题，达标 80 分以上'),
      stat('连续学习', IE.streak() + ' 天', '累计 ' + IE.state.days.length + ' 天'),
      stat('错题本', String(IE.state.mistakes.length), IE.state.mistakes.length ? '建议先清掉错题' : '暂无错题')
    ]);

    const quick = h('div', { class: 'card' }, [
      h('h3', { text: '快速开始', style: 'margin-top:0' }),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn', onclick: () => go('#/drill?mode=mix&weak=1&n=' + IE.state.drillLen) }, ['▶ 今日混合训练 ' + IE.state.drillLen + ' 题']),
        h('button', { class: 'btn ghost', onclick: () => go('#/drill?mode=translate&weak=1&n=6') }, ['中译英 6 题']),
        h('button', { class: 'btn ghost', onclick: () => go('#/drill?mode=cloze&weak=1&n=8') }, ['挖空填词 8 题']),
        IE.state.mistakes.length ? h('button', { class: 'btn ghost', onclick: () => go('#/mistakes') }, ['错题重练 (' + IE.state.mistakes.length + ')']) : null,
        h('button', { class: 'btn ghost', onclick: () => go('#/flash') }, ['概念速记卡'])
      ])
    ]);

    const chCards = h('div', { class: 'grid two' }, IE.chapters.map(ch => {
      const p = IE.chapterProgress(ch);
      return h('div', { class: 'card', style: 'cursor:pointer', onclick: () => go('#/ch/' + ch.id) }, [
        h('div', { style: 'display:flex;align-items:baseline;gap:8px' }, [
          h('span', { class: 'mono', style: 'color:var(--fg-faint);font-size:12px', text: 'CH ' + ch.num }),
          h('strong', { style: 'font-size:15.5px', text: ch.titleCn }),
          h('span', { style: 'color:var(--fg-faint);font-size:12.5px', text: ch.title }),
          h('span', { class: 'mono', style: 'margin-left:auto;font-size:12px;color:var(--accent)', text: IE.pct(p.overall) })
        ]),
        h('div', { class: 'progress-line', style: 'margin:8px 0 6px' }, [h('i', { style: 'width:' + IE.pct(p.overall) })]),
        h('div', { style: 'font-size:12.5px;color:var(--fg-dim)', text: ch.tagline }),
        h('div', { style: 'margin-top:8px;display:flex;gap:6px;flex-wrap:wrap' }, [
          h('span', { class: 'tag', text: '概念 ' + p.conceptOk + '/' + p.conceptTotal }),
          h('span', { class: 'tag', text: '图解 ' + ch.diagrams.length }),
          h('span', { class: 'tag', text: '练习 ' + p.exerciseOk + '/' + p.exerciseTotal })
        ])
      ]);
    }));

    setView([
      pageHead('Inference Engineering · Philip Kiely', '学习面板', '',
        '这本书讲的是<b>把模型跑进生产环境</b>：从产品约束 → 模型机制 → GPU 硬件 → 软件栈 → 优化技术 → 多模态 → 生产运维。' +
        '左侧按章复习<b>概念定义</b>与<b>图解</b>，再用<b>中译英</b>和<b>挖空填词</b>把术语和句式练到能自己写出来。' +
        '共 ' + concepts.length + ' 个概念卡、' + figures + ' 张图解、' + exs.length + ' 道英语练习。'),
      stats, h('div', { style: 'height:14px' }), quick,
      h('h2', { text: '章节' }), chCards
    ]);
  }
  function stat(k, v, sub) {
    return h('div', { class: 'stat' }, [
      h('div', { class: 'stat-k', text: k }),
      h('div', { class: 'stat-v', text: v }),
      h('div', { class: 'stat-sub', text: sub || '' })
    ]);
  }

  /* ============================= 章节页 ============================= */
  let chapterTab = {};
  function chapter(id, tab) {
    const ch = IE.chapterById[id];
    if (!ch) return setView(h('div', { class: 'empty' }, [h('h3', { text: '没有这一章' })]));
    tab = tab || chapterTab[id] || 'overview';
    chapterTab[id] = tab;
    const p = IE.chapterProgress(ch);

    const tabs = h('div', { class: 'tabs' }, [
      mkTab('overview', '本章概览', '', tab, id),
      mkTab('concepts', '概念卡', ch.concepts.length, tab, id),
      mkTab('figures', '图解', ch.diagrams.length, tab, id),
      mkTab('drill', '英语练习', ch.exercises.length, tab, id)
    ]);

    let body;
    if (tab === 'overview') body = chapterOverview(ch, p);
    else if (tab === 'concepts') body = chapterConcepts(ch);
    else if (tab === 'figures') body = chapterFigures(ch);
    else body = chapterDrillHome(ch);

    setView([
      pageHead('Chapter ' + ch.num + (ch.pages ? ' · p.' + ch.pages : ''), ch.titleCn, ch.title, ch.tagline),
      tabs, body
    ]);
  }
  function mkTab(key, label, n, cur, chId) {
    return h('button', {
      class: 'tab' + (cur === key ? ' active' : ''),
      onclick: () => chapter(chId, key),
      html: esc(label) + (n ? ' <span class="tab-n">' + n + '</span>' : '')
    });
  }

  function chapterOverview(ch, p) {
    const wrap = h('div');
    if (ch.overview) {
      wrap.appendChild(h('div', { class: 'card' }, [
        h('h3', { style: 'margin-top:0', text: '一句话总结' }),
        h('p', { html: ch.overview.cn, style: 'margin-bottom:0' })
      ]));
      if (ch.overview.points && ch.overview.points.length) {
        wrap.appendChild(h('div', { class: 'card' }, [
          h('h3', { style: 'margin-top:0', text: '必须记住的几件事' }),
          h('ul', { class: 'plain', html: ch.overview.points.map(x => '<li>' + x + '</li>').join('') })
        ]));
      }
    }
    if (ch.sections.length) {
      wrap.appendChild(h('h2', { text: '小节脉络' }));
      const tbl = h('table', { class: 'data' }, [
        h('thead', {}, [h('tr', {}, [
          h('th', { class: 'mono', text: '§' }), h('th', { text: '小节' }), h('th', { text: '要点' })
        ])]),
        h('tbody', {}, ch.sections.map(s => h('tr', {}, [
          h('td', { class: 'mono', text: s.no }),
          h('td', { html: '<b>' + esc(s.titleCn) + '</b><br><span style="color:var(--fg-faint);font-size:12px">' + esc(s.title) + '</span>' }),
          h('td', { html: s.cn })
        ])))
      ]);
      wrap.appendChild(h('div', { class: 'card flush' }, [tbl]));
    }
    wrap.appendChild(h('div', { class: 'btn-row' }, [
      h('button', { class: 'btn', onclick: () => chapter(ch.id, 'figures') }, ['看本章图解 →']),
      h('button', { class: 'btn ghost', onclick: () => chapter(ch.id, 'concepts') }, ['过概念卡 (' + ch.concepts.length + ')']),
      h('button', { class: 'btn ghost', onclick: () => go('#/drill?ch=' + ch.id + '&mode=mix&n=8') }, ['练本章英语'])
    ]));
    return wrap;
  }

  function chapterConcepts(ch) {
    const wrap = h('div');
    let filter = 'all';
    const list = h('div');
    const counts = () => ({
      all: ch.concepts.length,
      todo: ch.concepts.filter(c => IE.conceptStatus(c.id) !== 'ok').length,
      warn: ch.concepts.filter(c => IE.conceptStatus(c.id) === 'warn').length
    });
    function draw() {
      list.innerHTML = '';
      const items = ch.concepts.filter(c => {
        const st = IE.conceptStatus(c.id);
        if (filter === 'todo') return st !== 'ok';
        if (filter === 'warn') return st === 'warn';
        return true;
      });
      if (!items.length) list.appendChild(h('div', { class: 'empty' }, [h('h3', { text: '这一组是空的 🎉' })]));
      items.forEach(c => list.appendChild(conceptCard(c, draw)));
    }
    const c0 = counts();
    const seg = h('div', { class: 'seg' }, [
      segBtn('全部 ' + c0.all, true, () => { filter = 'all'; draw(); }),
      segBtn('未掌握 ' + c0.todo, false, () => { filter = 'todo'; draw(); }),
      segBtn('模糊 ' + c0.warn, false, () => { filter = 'warn'; draw(); })
    ]);
    wrap.appendChild(h('div', { class: 'filter-row' }, [
      seg,
      h('span', { style: 'font-size:12.5px;color:var(--fg-faint)', text: '标记「掌握」后会计入章节进度；标记「模糊」的概念会优先出现在速记卡里。' })
    ]));
    wrap.appendChild(list);
    draw();
    return wrap;
  }
  function segBtn(label, active, fn) {
    const b = h('button', { class: active ? 'active' : '', text: label });
    b.addEventListener('click', () => {
      Array.from(b.parentNode.children).forEach(x => x.classList.remove('active'));
      b.classList.add('active'); fn();
    });
    return b;
  }

  function conceptCard(c, onchange) {
    const st = IE.conceptStatus(c.id);
    const card = h('div', { class: 'concept' + (st === 'ok' ? ' mastered' : st === 'warn' ? ' fuzzy' : '') }, [
      h('div', { class: 'concept-head' }, [
        h('span', { class: 'concept-term', text: c.term }),
        h('span', { class: 'concept-cn', text: c.cn }),
        h('span', { class: 'concept-tags' }, (c.tags || []).map(t =>
          h('span', { class: 'tag' + (t === '核心' ? ' core' : t === '硬件' ? ' hw' : t === '指标' ? ' metric' : ''), text: t })))
      ]),
      c.def_en ? h('div', { class: 'concept-def-en', text: c.def_en }) : null,
      h('div', { class: 'concept-def-cn', html: c.def_cn }),
      c.why ? h('div', { class: 'concept-why', html: '<b>为什么重要：</b>' + c.why }) : null,
      h('div', { class: 'concept-actions' }, [
        h('button', { class: 'chip' + (st === 'ok' ? ' on-ok' : ''), text: st === 'ok' ? '✓ 已掌握' : '标记掌握', onclick: () => { IE.markConcept(c.id, 'ok'); onchange && onchange(); } }),
        h('button', { class: 'chip' + (st === 'warn' ? ' on-warn' : ''), text: st === 'warn' ? '● 模糊' : '标记模糊', onclick: () => { IE.markConcept(c.id, 'warn'); onchange && onchange(); } }),
        c.fig ? h('button', { class: 'chip', text: '看图解 →', onclick: () => { go('#/fig/' + c.fig); } }) : null
      ])
    ]);
    return card;
  }

  /* ============================= 图解 ============================= */
  function chapterFigures(ch) {
    const wrap = h('div');
    if (!ch.diagrams.length) return h('div', { class: 'empty' }, [h('h3', { text: '本章暂无图解' })]);
    ch.diagrams.forEach(fid => {
      const d = IE.diagrams[fid];
      if (d) wrap.appendChild(figureNode(d));
    });
    return wrap;
  }
  function figureNode(d) {
    const body = h('div', { class: 'figure-body' });
    const node = h('div', { class: 'figure' }, [
      h('div', { class: 'figure-head' }, [
        h('div', { class: 'figure-title', html: esc(d.titleCn) + (d.title ? ' <span class="fig-en">' + esc(d.title) + '</span>' : '') }),
        d.sub ? h('div', { class: 'figure-sub', html: d.sub }) : null
      ]),
      body
    ]);
    try {
      if (typeof d.svg === 'function') body.innerHTML = d.svg();
      else if (d.svg) body.innerHTML = d.svg;
      if (d.mount) d.mount(body, node);
    } catch (e) {
      body.innerHTML = '<div class="empty">图解渲染出错：' + esc(e.message) + '</div>';
    }
    if (d.notes && d.notes.length) {
      node.appendChild(h('div', { class: 'figure-notes' }, [
        h('ul', { html: d.notes.map(n => '<li>' + n + '</li>').join('') })
      ]));
    }
    return node;
  }
  function singleFigure(id) {
    const d = IE.diagrams[id];
    if (!d) return setView(h('div', { class: 'empty' }, [h('h3', { text: '没有这张图' })]));
    const ch = IE.chapterById[d.chapter];
    setView([
      pageHead(ch ? 'Chapter ' + ch.num + ' · ' + ch.titleCn : '图解', d.titleCn, d.title, ''),
      figureNode(d),
      h('div', { class: 'btn-row' }, [
        ch ? h('button', { class: 'btn ghost', onclick: () => go('#/ch/' + ch.id) }, ['← 回到 ' + ch.titleCn]) : null
      ])
    ]);
  }

  /* ============================= 章节练习入口 ============================= */
  function chapterDrillHome(ch) {
    const byType = {};
    ch.exercises.forEach(e => { byType[e.type] = (byType[e.type] || 0) + 1; });
    return h('div', {}, [
      h('div', { class: 'card' }, [
        h('h3', { style: 'margin-top:0', text: '两种练法' }),
        h('ul', { class: 'plain', html:
          '<li><b>中译英</b>：先看中文，自己写出英文，再对照参考句——练输出。</li>' +
          '<li><b>挖空填词</b>：给出中文和英文句子，随机挖掉几个关键词让你补——练搭配与术语拼写。</li>' }),
        h('div', { style: 'font-size:12.5px;color:var(--fg-faint)' , text:
          '本章题库：' + Object.keys(byType).map(t => typeLabel(t) + ' ' + byType[t] + ' 条').join(' · ') })
      ]),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn', onclick: () => go('#/drill?ch=' + ch.id + '&mode=mix&n=8') }, ['混合练 8 题']),
        h('button', { class: 'btn ghost', onclick: () => go('#/drill?ch=' + ch.id + '&mode=translate&n=6') }, ['只练中译英']),
        h('button', { class: 'btn ghost', onclick: () => go('#/drill?ch=' + ch.id + '&mode=cloze&n=10') }, ['只练挖空']),
        h('button', { class: 'btn ghost', onclick: () => go('#/drill?ch=' + ch.id + '&mode=mix&n=' + ch.exercises.length) }, ['全章 ' + ch.exercises.length + ' 题'])
      ]),
      h('h2', { text: '题库预览' }),
      h('div', { class: 'card flush' }, [
        h('table', { class: 'data' }, [
          h('thead', {}, [h('tr', {}, [h('th', { text: '类型' }), h('th', { text: '中文' }), h('th', { text: '状态' })])]),
          h('tbody', {}, ch.exercises.map(e => {
            const r = IE.state.exercises[e.id];
            return h('tr', {}, [
              h('td', { html: '<span class="tag">' + typeLabel(e.type) + '</span>' }),
              h('td', { text: e.cn }),
              h('td', { class: 'mono', html: !r ? '<span style="color:var(--fg-faint)">未练</span>'
                : r.best >= 0.8 ? '<span style="color:var(--ok)">' + Math.round(r.best * 100) + '</span>'
                : '<span style="color:var(--danger)">' + Math.round(r.best * 100) + '</span>' })
            ]);
          }))
        ])
      ])
    ]);
  }

  /* ============================= 训练场 ============================= */
  function drillSetup() {
    const sel = new Set(IE.chapters.map(c => c.id));
    const types = new Set(['def', 'long', 'phrase']);
    let mode = 'mix', n = IE.state.drillLen, weak = true;

    const chBoxes = h('div', { class: 'grid three' }, IE.chapters.map(ch =>
      h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:13.5px;cursor:pointer' }, [
        (() => {
          const i = h('input', { type: 'checkbox', checked: true, style: 'accent-color:var(--accent)' });
          i.addEventListener('change', () => { i.checked ? sel.add(ch.id) : sel.delete(ch.id); });
          return i;
        })(),
        h('span', { html: '<span class="mono" style="color:var(--fg-faint)">C' + ch.num + '</span> ' + esc(ch.titleCn) + ' <span style="color:var(--fg-faint)">(' + ch.exercises.length + ')</span>' })
      ])));

    const typeBoxes = h('div', { class: 'grid three' }, ['def', 'long', 'phrase'].map(t =>
      h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:13.5px;cursor:pointer' }, [
        (() => {
          const i = h('input', { type: 'checkbox', checked: true, style: 'accent-color:var(--accent)' });
          i.addEventListener('change', () => { i.checked ? types.add(t) : types.delete(t); });
          return i;
        })(),
        h('span', { text: typeLabel(t) })
      ])));

    const modeSeg = h('div', { class: 'seg' }, [
      segBtn('混合', true, () => mode = 'mix'),
      segBtn('只中译英', false, () => mode = 'translate'),
      segBtn('只挖空', false, () => mode = 'cloze')
    ]);
    const nSeg = h('div', { class: 'seg' }, [
      segBtn('6 题', n === 6, () => n = 6),
      segBtn('8 题', n === 8, () => n = 8),
      segBtn('12 题', n === 12, () => n = 12),
      segBtn('20 题', n === 20, () => n = 20)
    ]);
    Array.from(nSeg.children).forEach(b => b.classList.remove('active'));
    (nSeg.children[[6, 8, 12, 20].indexOf(n) >= 0 ? [6, 8, 12, 20].indexOf(n) : 1]).classList.add('active');

    const weakBox = h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:13.5px;cursor:pointer' }, [
      (() => { const i = h('input', { type: 'checkbox', checked: true, style: 'accent-color:var(--accent)' }); i.addEventListener('change', () => weak = i.checked); return i; })(),
      h('span', { text: '优先出没练过 / 分数低的题' })
    ]);

    setView([
      pageHead('Drill', '英语训练场', 'Translate & Cloze', '选范围 → 选练法 → 开始。所有记录存在这台设备的浏览器里。'),
      h('div', { class: 'card' }, [h('h3', { style: 'margin-top:0', text: '练法' }), modeSeg,
        h('h3', { text: '题量' }), nSeg,
        h('div', { style: 'margin-top:12px' }, [weakBox])]),
      h('div', { class: 'card' }, [h('h3', { style: 'margin-top:0', text: '句子类型' }), typeBoxes]),
      h('div', { class: 'card' }, [h('h3', { style: 'margin-top:0', text: '章节范围' }), chBoxes]),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn', onclick: () => {
          IE.state.drillLen = n; IE.save();
          startDrill({ chapters: Array.from(sel), types: Array.from(types), mode: mode, count: n, weakFirst: weak });
        } }, ['开始训练 →'])
      ])
    ]);
  }

  let D = null;
  function startDrill(opts) {
    const items = IE.ex.buildSet(opts);
    if (!items.length) {
      return setView([pageHead('Drill', '没有可练的题'), h('div', { class: 'empty' }, [
        h('h3', { text: '这个筛选条件下没有题目' }),
        h('button', { class: 'btn ghost', onclick: () => go('#/drill') }, ['回到训练场设置'])
      ])]);
    }
    D = { items: items, i: 0, mode: opts.mode || 'mix', scores: [], wrong: [], opts: opts, seed: Date.now() };
    renderQuestion();
  }

  function pickMode(ex, i) {
    if (D.mode === 'translate' || D.mode === 'cloze') return D.mode;
    return (i + (ex.type === 'phrase' ? 1 : 0)) % 2 === 0 ? 'translate' : 'cloze';
  }

  function renderQuestion() {
    const ex = D.items[D.i];
    const mode = pickMode(ex, D.i);
    const ch = IE.chapterById[ex.chapter];
    const head = h('div', {}, [
      h('div', { class: 'drill-meta' }, [
        h('span', { text: (D.i + 1) + ' / ' + D.items.length }),
        h('span', { text: mode === 'translate' ? '中译英' : '挖空填词' }),
        h('span', { text: typeLabel(ex.type) }),
        h('span', { text: ch ? 'C' + ch.num + ' ' + ch.titleCn : '' }),
        h('span', { style: 'margin-left:auto' }, [
          h('button', { class: 'btn ghost sm', onclick: () => quitDrill() }, ['结束'])
        ])
      ]),
      h('div', { class: 'progress-line' }, [h('i', { style: 'width:' + (D.i / D.items.length * 100) + '%' })])
    ]);
    const wrap = h('div', { class: 'drill-wrap' }, [head]);
    if (mode === 'translate') translateQ(wrap, ex);
    else clozeQ(wrap, ex);
    setView(wrap);
  }

  function nextOrFinish() {
    D.i++;
    if (D.i >= D.items.length) finishDrill(); else renderQuestion();
  }

  /* ---- 中译英 ---- */
  function translateQ(wrap, ex) {
    const words = ex.en.split(/\s+/).length;
    wrap.appendChild(h('div', { class: 'prompt-cn', html: esc(ex.cn) }));
    wrap.appendChild(h('div', { class: 'prompt-hint', html:
      '参考答案约 <b>' + words + '</b> 词' +
      (ex.keywords && ex.keywords.length ? ' · 需要用到的关键表达 <b>' + ex.keywords.length + '</b> 个' : '') +
      (ex.hint ? ' · 提示：' + esc(ex.hint) : '') }));
    const ta = h('textarea', { class: 'answer', placeholder: '把上面的中文写成英文…（Ctrl+Enter 提交）', spellcheck: 'false' });
    wrap.appendChild(ta);
    const revealBox = h('div');
    const submit = h('button', { class: 'btn' }, ['提交批改']);
    const skip = h('button', { class: 'btn ghost' }, ['不会，直接看答案']);
    const row = h('div', { class: 'btn-row' }, [submit, skip,
      h('span', { style: 'font-size:12px;color:var(--fg-faint)' }, ['Ctrl+Enter 提交'])]);
    wrap.appendChild(row);
    wrap.appendChild(revealBox);
    setTimeout(() => ta.focus(), 30);

    function doGrade(skipped) {
      const user = skipped ? '' : ta.value.trim();
      if (!skipped && !user) { ta.focus(); return; }
      const g = skipped ? { score: 0, kwCov: 0, bag: 0, keywords: (ex.keywords || []).map(k => ({ kw: k, hit: false })), diff: [] } : IE.ex.gradeTranslation(user, ex);
      IE.recordExercise(ex, 'translate', g.score);
      D.scores.push(g.score);
      if (g.score < 0.8) D.wrong.push({ ex: ex, mode: 'translate', score: g.score });
      ta.disabled = true; submit.disabled = true; skip.disabled = true;
      const cls = g.score >= 0.8 ? 'good' : g.score >= 0.5 ? 'mid' : 'bad';
      const rev = h('div', { class: 'reveal' }, [
        h('div', { class: 'score-row' }, [
          h('span', { class: 'score-pill ' + cls, text: '得分 ' + Math.round(g.score * 100) }),
          g.kwCov !== null ? h('span', { class: 'score-pill', text: '关键表达 ' + Math.round(g.kwCov * 100) + '%' }) : null,
          h('span', { class: 'score-pill', text: '词面重合 ' + Math.round(g.bag * 100) + '%' })
        ]),
        h('div', { class: 'ref-label', text: '参考答案（绿色＝你写到了，红色＝漏掉的实词）' }),
        h('div', { class: 'ref-en', html: skipped ? esc(ex.en) : IE.ex.markReference(ta.value, ex.en) }),
        ex.keywords && ex.keywords.length ? h('div', { class: 'keywords' }, g.keywords.map(k =>
          h('span', { class: 'kw ' + (k.hit ? 'hit' : 'miss'), text: k.kw }))) : null,
        ex.note ? h('div', { class: 'concept-why', html: '<b>讲解：</b>' + ex.note }) : null,
        !skipped && g.diff.length ? h('details', { style: 'margin-top:10px' }, [
          h('summary', { style: 'cursor:pointer;font-size:12.5px;color:var(--fg-faint)', text: '逐词对照（删除线＝多余或用错，绿色＝参考答案里的词）' }),
          h('div', { class: 'diff-box', html: g.diff.map(d =>
            '<span class="d-' + d.k + '">' + esc(d.t) + '</span>').join(' ') })
        ]) : null,
        h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn', onclick: nextOrFinish }, [D.i + 1 >= D.items.length ? '看本组总结 →' : '下一题 →']),
          h('button', { class: 'btn ghost', onclick: () => { ta.disabled = false; ta.value = ''; ta.focus(); revealBox.innerHTML = ''; submit.disabled = false; skip.disabled = false; } }, ['再写一遍'])
        ])
      ]);
      revealBox.innerHTML = '';
      revealBox.appendChild(rev);
      rev.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    submit.addEventListener('click', () => doGrade(false));
    skip.addEventListener('click', () => doGrade(true));
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doGrade(false); } });
  }

  /* ---- 挖空 ---- */
  function clozeQ(wrap, ex) {
    const rand = IE.rng((D.seed + D.i * 7919) >>> 0);
    const cz = IE.ex.makeCloze(ex.en, ex.keywords, IE.state.blankRate, rand);
    wrap.appendChild(h('div', { class: 'prompt-cn', html: esc(ex.cn) }));
    wrap.appendChild(h('div', { class: 'prompt-hint', html: '把英文句子里的 <b>' + cz.blanks.length + '</b> 个空补完整' + (ex.hint ? ' · 提示：' + esc(ex.hint) : '') }));

    const sent = h('div', { class: 'cloze-sentence' });
    const inputs = [];
    let bi = 0;
    cz.tokens.forEach((tk, idx) => {
      const b = cz.blanks.find(x => x.i === idx);
      if (b) {
        bi++;
        const ans = b.answer;
        const inp = h('input', {
          type: 'text', size: Math.max(4, ans.length + 1), spellcheck: 'false',
          autocapitalize: 'off', autocomplete: 'off',
          'data-answer': ans, placeholder: ans[0] + '…'
        });
        inp.style.width = Math.max(52, ans.length * 11 + 18) + 'px';
        inputs.push(inp);
        sent.appendChild(inp);
        sent.appendChild(h('sup', { class: 'blank-i', text: String(bi) }));
      } else {
        sent.appendChild(document.createTextNode(tk.t));
      }
    });
    wrap.appendChild(h('div', { class: 'card' }, [sent]));

    const revealBox = h('div');
    const check = h('button', { class: 'btn' }, ['检查']);
    const show = h('button', { class: 'btn ghost' }, ['显示答案']);
    wrap.appendChild(h('div', { class: 'btn-row' }, [check, show,
      h('span', { style: 'font-size:12px;color:var(--fg-faint)' }, ['Enter 跳到下一个空 · Ctrl+Enter 检查'])]));
    wrap.appendChild(revealBox);
    setTimeout(() => inputs[0] && inputs[0].focus(), 30);

    inputs.forEach((inp, k) => {
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doCheck(false); }
        else if (e.key === 'Enter') { e.preventDefault(); if (inputs[k + 1]) inputs[k + 1].focus(); else doCheck(false); }
      });
    });

    function doCheck(revealAll) {
      let right = 0;
      inputs.forEach(inp => {
        const ok = !revealAll && IE.ex.checkBlank(inp.value, inp.dataset.answer);
        inp.classList.add(ok ? 'right' : 'wrong');
        inp.disabled = true;
        if (ok) right++;
        else {
          if (revealAll && !inp.value) inp.classList.remove('wrong');
          const fix = h('span', { class: 'fixme', text: inp.dataset.answer });
          inp.parentNode.insertBefore(fix, inp.nextSibling ? inp.nextSibling.nextSibling : null);
        }
      });
      const score = revealAll ? 0 : right / inputs.length;
      IE.recordExercise(ex, 'cloze', score);
      IE.state.totals.blanks += inputs.length;
      IE.state.totals.correctCloze += right;
      IE.save();
      D.scores.push(score);
      if (score < 0.8) D.wrong.push({ ex: ex, mode: 'cloze', score: score });
      check.disabled = true; show.disabled = true;
      const cls = score >= 0.8 ? 'good' : score >= 0.5 ? 'mid' : 'bad';
      revealBox.innerHTML = '';
      revealBox.appendChild(h('div', { class: 'reveal' }, [
        h('div', { class: 'score-row' }, [
          h('span', { class: 'score-pill ' + cls, text: right + ' / ' + inputs.length + ' 正确' })
        ]),
        h('div', { class: 'ref-label', text: '完整句子' }),
        h('div', { class: 'ref-en', text: ex.en }),
        ex.note ? h('div', { class: 'concept-why', html: '<b>讲解：</b>' + ex.note }) : null,
        h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn', onclick: nextOrFinish }, [D.i + 1 >= D.items.length ? '看本组总结 →' : '下一题 →']),
          h('button', { class: 'btn ghost', onclick: () => renderQuestion() }, ['换一组空再来'])
        ])
      ]));
    }
    check.addEventListener('click', () => doCheck(false));
    show.addEventListener('click', () => doCheck(true));
  }

  function quitDrill() { if (D && D.scores.length) finishDrill(); else go('#/home'); }

  function finishDrill() {
    const avg = D.scores.length ? D.scores.reduce((a, b) => a + b, 0) / D.scores.length : 0;
    const good = D.scores.filter(s => s >= 0.8).length;
    const wrongList = D.wrong;
    setView([
      pageHead('Drill 完成', '本组总结', '', ''),
      h('div', { class: 'grid three' }, [
        stat('平均分', String(Math.round(avg * 100)), '80 分以上算过关'),
        stat('过关题数', good + ' / ' + D.scores.length, ''),
        stat('进错题本', String(wrongList.length), wrongList.length ? '稍后可重练' : '全过了 🎉')
      ]),
      wrongList.length ? h('div', {}, [
        h('h2', { text: '这些要再看一眼' }),
        h('div', { class: 'card flush' }, [
          h('table', { class: 'data' }, [
            h('thead', {}, [h('tr', {}, [h('th', { text: '中文' }), h('th', { text: '参考英文' }), h('th', { class: 'mono', text: '分' })])]),
            h('tbody', {}, wrongList.map(w => h('tr', {}, [
              h('td', { text: w.ex.cn }),
              h('td', { style: 'color:var(--fg-dim)', text: w.ex.en }),
              h('td', { class: 'mono', text: Math.round(w.score * 100) })
            ])))
          ])
        ])
      ]) : null,
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn', onclick: () => startDrill(D.opts) }, ['再来一组 →']),
        wrongList.length ? h('button', { class: 'btn ghost', onclick: () => startDrill({ chapters: D.opts.chapters, types: D.opts.types, mode: D.mode, count: wrongList.length, onlyMistakes: true }) }, ['只练刚才错的']) : null,
        h('button', { class: 'btn ghost', onclick: () => go('#/home') }, ['回面板'])
      ])
    ]);
  }

  /* ============================= 错题本 ============================= */
  function mistakes() {
    const list = IE.state.mistakes.map(m => ({ m: m, ex: IE.exerciseById(m.id) })).filter(x => x.ex);
    setView([
      pageHead('Mistakes', '错题本', '', '得分低于 80 的题会自动进来，重练达标后自动移出。'),
      list.length ? h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn', onclick: () => startDrill({ mode: 'mix', count: Math.min(10, list.length), onlyMistakes: true }) }, ['重练 ' + Math.min(10, list.length) + ' 题 →']),
        h('button', { class: 'btn ghost', onclick: () => startDrill({ mode: 'translate', count: Math.min(10, list.length), onlyMistakes: true }) }, ['只用中译英重练']),
        h('button', { class: 'btn ghost', onclick: () => { IE.state.mistakes = []; IE.save(); mistakes(); } }, ['清空错题本'])
      ]) : null,
      list.length ? h('div', { class: 'card flush' }, [
        h('table', { class: 'data' }, [
          h('thead', {}, [h('tr', {}, [h('th', { text: '章' }), h('th', { text: '中文' }), h('th', { text: '参考英文' }), h('th', { class: 'mono', text: '分' })])]),
          h('tbody', {}, list.map(x => {
            const ch = IE.chapterById[x.ex.chapter];
            return h('tr', {}, [
              h('td', { class: 'mono', text: ch ? 'C' + ch.num : '' }),
              h('td', { text: x.ex.cn }),
              h('td', { style: 'color:var(--fg-dim)', text: x.ex.en }),
              h('td', { class: 'mono', style: 'color:var(--danger)', text: Math.round(x.m.score * 100) })
            ]);
          }))
        ])
      ]) : h('div', { class: 'empty' }, [h('h3', { text: '错题本是空的' }), h('p', { text: '去训练场练几组吧。' }),
        h('button', { class: 'btn', onclick: () => go('#/drill') }, ['进训练场'])])
    ]);
  }

  /* ============================= 概念速记卡 ============================= */
  let FC = null;
  function flash(scope) {
    let pool = IE.allConcepts();
    if (scope && IE.chapterById[scope]) pool = IE.chapterById[scope].concepts;
    const warn = pool.filter(c => IE.conceptStatus(c.id) === 'warn');
    const todo = pool.filter(c => !IE.conceptStatus(c.id));
    const deck = IE.shuffle(warn.concat(warn, todo, pool));
    FC = { deck: deck, i: 0, flipped: false, dir: 'en2cn' };
    drawFlash(scope);
  }
  function drawFlash(scope) {
    const c = FC.deck[FC.i % FC.deck.length];
    if (!c) return setView(h('div', { class: 'empty' }, [h('h3', { text: '没有概念卡' })]));
    const ch = IE.chapterById[c.chapter];
    const front = FC.dir === 'en2cn'
      ? h('div', {}, [h('div', { class: 'flash-front', text: c.term }), h('div', { class: 'flash-sub', text: '这个术语的中文和定义是？' })])
      : h('div', {}, [h('div', { class: 'flash-front', text: c.cn }), h('div', { class: 'flash-sub', text: '对应的英文术语是？' })]);
    const back = FC.flipped ? h('div', { class: 'flash-back' }, [
      h('div', { style: 'font-size:17px;font-weight:700' }, [c.term, h('span', { style: 'color:var(--accent);margin-left:8px;font-size:14px', text: c.cn })]),
      c.def_en ? h('div', { class: 'concept-def-en', text: c.def_en }) : null,
      h('div', { class: 'concept-def-cn', html: c.def_cn }),
      h('div', { style: 'margin-top:8px' }, [h('span', { class: 'tag', text: ch ? 'C' + ch.num + ' ' + ch.titleCn : '' })])
    ]) : null;

    const card = h('div', { class: 'card flash-card', onclick: () => { FC.flipped = !FC.flipped; drawFlash(scope); } }, [front, back]);
    setView([
      pageHead('Flashcards', '概念速记卡', '', '点卡片翻面。标记「模糊」的概念会被多抽到。'),
      h('div', { class: 'filter-row' }, [
        h('div', { class: 'seg' }, [
          segBtn('英 → 中', FC.dir === 'en2cn', () => { FC.dir = 'en2cn'; FC.flipped = false; drawFlash(scope); }),
          segBtn('中 → 英', FC.dir !== 'en2cn', () => { FC.dir = 'cn2en'; FC.flipped = false; drawFlash(scope); })
        ]),
        h('span', { class: 'mono', style: 'font-size:12px;color:var(--fg-faint)', text: (FC.i % FC.deck.length + 1) + ' / ' + FC.deck.length })
      ]),
      card,
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn ghost', onclick: () => { IE.markConcept(c.id, 'warn'); FC.i++; FC.flipped = false; drawFlash(scope); } }, ['● 还模糊']),
        h('button', { class: 'btn', onclick: () => { IE.markConcept(c.id, 'ok'); FC.i++; FC.flipped = false; drawFlash(scope); } }, ['✓ 记住了']),
        h('button', { class: 'btn ghost', onclick: () => { FC.i++; FC.flipped = false; drawFlash(scope); } }, ['跳过 →'])
      ])
    ]);
  }

  /* ============================= 用语集 ============================= */
  function glossary() {
    const wrap = h('div');
    const input = h('input', { type: 'search', placeholder: '搜索术语 / 中文 / 定义…', style: 'width:100%;max-width:420px;padding:8px 12px;border-radius:999px;border:1px solid var(--line);background:var(--bg-input);color:var(--fg);outline:none' });
    const body = h('tbody');
    const info = h('span', { class: 'mono', style: 'font-size:12px;color:var(--fg-faint)' });
    function draw() {
      const q = input.value.trim().toLowerCase();
      const rows = IE.glossary.filter(g => !q ||
        g.term.toLowerCase().indexOf(q) >= 0 || (g.cn || '').indexOf(q) >= 0 ||
        (g.def_cn || '').toLowerCase().indexOf(q) >= 0 || (g.def_en || '').toLowerCase().indexOf(q) >= 0);
      info.textContent = rows.length + ' / ' + IE.glossary.length + ' 条';
      body.innerHTML = '';
      rows.forEach(g => body.appendChild(h('tr', {}, [
        h('td', { html: '<b>' + esc(g.term) + '</b>' + (g.cn ? '<br><span style="color:var(--accent);font-size:12.5px">' + esc(g.cn) + '</span>' : '') }),
        h('td', { html: (g.def_cn ? esc(g.def_cn) : '') + (g.def_en ? '<div style="color:var(--fg-faint);font-size:12.5px;margin-top:3px">' + esc(g.def_en) + '</div>' : '') }),
        h('td', { class: 'mono', style: 'white-space:nowrap', text: (g.ch || []).map(c => 'C' + (IE.chapterById[c] ? IE.chapterById[c].num : '')).join(' ') })
      ])));
    }
    input.addEventListener('input', draw);
    wrap.appendChild(h('div', { class: 'filter-row' }, [input, info]));
    wrap.appendChild(h('div', { class: 'card flush' }, [
      h('table', { class: 'data' }, [
        h('thead', {}, [h('tr', {}, [h('th', { text: '术语' }), h('th', { text: '释义' }), h('th', { text: '章' })])]),
        body
      ])
    ]));
    draw();
    setView([pageHead('Appendix A', '双语用语集', 'Inference Glossary', '全书 ' + IE.glossary.length + ' 条术语，中英对照。查词用上面的搜索框，或直接用顶部全局搜索。'), wrap]);
  }

  /* ============================= 知识地图 ============================= */
  function map() {
    setView([
      pageHead('Map', '知识地图', '', '整本书的推理栈：从上到下，一个请求会穿过这些层；每一层都有自己的瓶颈和优化手段。'),
      IE.diagrams['book-stack'] ? figureNode(IE.diagrams['book-stack']) : null,
      IE.diagrams['request-journey'] ? figureNode(IE.diagrams['request-journey']) : null,
      h('h2', { text: '按章查图' }),
      h('div', { class: 'grid two' }, IE.chapters.map(ch => h('div', { class: 'card' }, [
        h('div', { style: 'font-weight:700' }, [h('span', { class: 'mono', style: 'color:var(--fg-faint);font-size:12px', text: 'C' + ch.num + ' ' }), ch.titleCn]),
        h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px' }, ch.diagrams.map(fid => {
          const d = IE.diagrams[fid];
          return d ? h('button', { class: 'chip', text: d.titleCn, onclick: () => go('#/fig/' + fid) }) : null;
        }))
      ])))
    ]);
  }

  /* ============================= 设置 ============================= */
  function settings() {
    const rate = h('input', { type: 'range', min: '10', max: '45', step: '1', value: String(Math.round(IE.state.blankRate * 100)) });
    const rateOut = h('span', { class: 'fig-readout', text: Math.round(IE.state.blankRate * 100) + '%' });
    rate.addEventListener('input', () => { rateOut.textContent = rate.value + '%'; IE.state.blankRate = rate.value / 100; IE.save(); });

    const ta = h('textarea', { class: 'answer', style: 'min-height:120px;font-family:var(--mono);font-size:12px', placeholder: '把导出的 JSON 粘到这里，然后点“导入”' });

    setView([
      pageHead('Settings', '设置与数据', '', '所有学习记录保存在这台设备的浏览器 localStorage 里，不上传。换设备可以用下面的导出/导入。'),
      h('div', { class: 'card' }, [
        h('h3', { style: 'margin-top:0', text: '挖空密度' }),
        h('div', { class: 'fig-controls', style: 'border:0;padding:0' }, [
          h('label', {}, ['每句挖掉的词占比', rate]), rateOut
        ]),
        h('p', { style: 'font-size:12.5px;color:var(--fg-faint);margin:8px 0 0', text: '默认 22%，每句最多 7 个空。调高更难。' })
      ]),
      h('div', { class: 'card' }, [
        h('h3', { style: 'margin-top:0', text: '主题' }),
        h('div', { class: 'seg' }, [
          segBtn('深色', document.documentElement.dataset.theme !== 'light', () => setTheme('dark')),
          segBtn('浅色', document.documentElement.dataset.theme === 'light', () => setTheme('light'))
        ])
      ]),
      h('div', { class: 'card' }, [
        h('h3', { style: 'margin-top:0', text: '备份 / 迁移' }),
        h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn ghost', onclick: () => { ta.value = JSON.stringify(IE.state); ta.select(); } }, ['导出到下面的文本框']),
          h('button', { class: 'btn ghost', onclick: () => {
            try {
              const obj = JSON.parse(ta.value);
              Object.assign(IE.state, obj); IE.save();
              alert('导入成功'); location.reload();
            } catch (e) { alert('JSON 解析失败：' + e.message); }
          } }, ['导入']),
          h('button', { class: 'btn ghost', onclick: () => {
            if (confirm('确定清空所有学习记录？不可撤销。')) { IE.resetAll(); location.reload(); }
          } }, ['清空全部记录'])
        ]),
        ta
      ]),
      h('div', { class: 'card' }, [
        h('h3', { style: 'margin-top:0', text: '关于内容' }),
        h('p', { style: 'font-size:13px;color:var(--fg-dim);margin:0', html:
          '概念释义与例句由《Inference Engineering》(Philip Kiely, Baseten Books, 2026) 的内容<b>改写与归纳</b>而成，' +
          '供个人复习使用，不是原文摘录。图解为按书中机制重绘的示意图，参数以书中给出的数据为准。' })
      ])
    ]);
  }

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    IE.state.theme = t; IE.save();
  }

  IE.views = { home, chapter, drillSetup, startDrill, mistakes, flash, glossary, map, settings, singleFigure, setTheme, figureNode, setView, pageHead };
})(window.IE);
