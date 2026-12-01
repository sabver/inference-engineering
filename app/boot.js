/* boot.js — 路由、侧边栏、全局搜索 */
(function (IE) {
  const h = IE.h, esc = IE.esc;

  /* ---------- 侧边栏 ---------- */
  function buildNav() {
    const nav = document.getElementById('chapterNav');
    nav.innerHTML = '';
    IE.chapters.forEach(ch => {
      const p = IE.chapterProgress(ch);
      nav.appendChild(h('a', { class: 'side-link', 'data-route': '#/ch/' + ch.id }, [
        h('span', { class: 'ch-num', text: String(ch.num) }),
        h('span', { class: 'ch-title', text: ch.titleCn }),
        h('span', { class: 'ch-bar' }, [h('i', { style: 'width:' + IE.pct(p.overall) })])
      ]));
    });
    document.querySelectorAll('.side-link').forEach(a => {
      a.addEventListener('click', e => {
        e.preventDefault();
        location.hash = a.dataset.route;
        document.getElementById('sidebar').classList.remove('open');
      });
    });
    refreshBadges();
  }
  function refreshBadges() {
    const mc = document.getElementById('mistakeCount');
    const n = IE.state.mistakes.length;
    mc.textContent = n || '';
    mc.className = 'side-count' + (n ? ' hot' : '');
    const s = IE.streak();
    document.getElementById('streakBadge').textContent = s ? '🔥 ' + s + ' 天' : '今天还没练';
    document.querySelectorAll('#chapterNav .side-link').forEach((a, i) => {
      const ch = IE.chapters[i];
      if (!ch) return;
      const bar = a.querySelector('.ch-bar i');
      if (bar) bar.style.width = IE.pct(IE.chapterProgress(ch).overall);
    });
  }
  function markActive(hash) {
    document.querySelectorAll('.side-link').forEach(a => {
      const r = a.dataset.route;
      a.classList.toggle('active', hash === r || (r !== '#/home' && hash.indexOf(r) === 0));
    });
  }

  /* ---------- 全局搜索 ---------- */
  function setupSearch() {
    const input = document.getElementById('globalSearch');
    const box = document.getElementById('searchResults');
    let items = [];
    function build() {
      items = [];
      IE.chapters.forEach(ch => {
        ch.concepts.forEach(c => items.push({
          kind: '概念', term: c.term, cn: c.cn, where: 'C' + ch.num,
          text: (c.term + ' ' + c.cn + ' ' + (c.def_cn || '') + ' ' + (c.def_en || '')).toLowerCase(),
          route: '#/ch/' + ch.id + '/concepts'
        }));
        ch.diagrams.forEach(fid => {
          const d = IE.diagrams[fid];
          if (d) items.push({
            kind: '图解', term: d.titleCn, cn: d.title || '', where: 'C' + ch.num,
            text: ((d.titleCn || '') + ' ' + (d.title || '') + ' ' + (d.sub || '')).toLowerCase(),
            route: '#/fig/' + fid
          });
        });
      });
      IE.glossary.forEach(g => items.push({
        kind: '术语', term: g.term, cn: g.cn || '', where: 'A',
        text: (g.term + ' ' + (g.cn || '') + ' ' + (g.def_cn || '') + ' ' + (g.def_en || '')).toLowerCase(),
        route: '#/glossary'
      }));
    }
    let cur = -1, shown = [];
    function draw(q) {
      if (!q) { box.hidden = true; return; }
      if (!items.length) build();
      const ql = q.toLowerCase();
      shown = items.filter(it => it.text.indexOf(ql) >= 0).slice(0, 40);
      box.innerHTML = '';
      if (!shown.length) { box.innerHTML = '<div class="sr-empty">没找到 “' + esc(q) + '”</div>'; box.hidden = false; return; }
      shown.forEach((it, i) => {
        const el = h('div', { class: 'sr-item' + (i === cur ? ' active' : '') }, [
          h('span', { class: 'sr-where', text: it.kind + ' ' + it.where }),
          h('div', { class: 'sr-term', text: it.term }),
          it.cn ? h('div', { class: 'sr-cn', text: it.cn }) : null
        ]);
        el.addEventListener('mousedown', e => { e.preventDefault(); pick(i); });
        box.appendChild(el);
      });
      box.hidden = false;
    }
    function pick(i) {
      const it = shown[i];
      if (!it) return;
      box.hidden = true;
      input.value = '';
      if (it.kind === '术语') { location.hash = '#/glossary'; setTimeout(() => {
        const gi = document.querySelector('#view input[type="search"]');
        if (gi) { gi.value = it.term; gi.dispatchEvent(new Event('input')); }
      }, 60); }
      else location.hash = it.route;
    }
    input.addEventListener('input', () => { cur = -1; draw(input.value.trim()); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); cur = Math.min(cur + 1, shown.length - 1); draw(input.value.trim()); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); cur = Math.max(cur - 1, 0); draw(input.value.trim()); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(cur < 0 ? 0 : cur); }
      else if (e.key === 'Escape') { input.value = ''; box.hidden = true; input.blur(); }
    });
    document.addEventListener('click', e => {
      if (!box.contains(e.target) && e.target !== input) box.hidden = true;
    });
    document.addEventListener('keydown', e => {
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && document.activeElement === document.body)) {
        e.preventDefault(); input.focus(); input.select();
      }
    });
  }

  /* ---------- 路由 ---------- */
  function parse(hash) {
    const [path, query] = hash.replace(/^#/, '').split('?');
    const parts = path.split('/').filter(Boolean);
    const q = {};
    (query || '').split('&').filter(Boolean).forEach(kv => {
      const [k, v] = kv.split('=');
      q[decodeURIComponent(k)] = decodeURIComponent(v == null ? '' : v);
    });
    return { parts, q };
  }
  function route() {
    const hash = location.hash || '#/home';
    const { parts, q } = parse(hash);
    const v = IE.views;
    markActive('#/' + parts.join('/'));
    switch (parts[0]) {
      case 'ch': v.chapter(parts[1], parts[2]); break;
      case 'fig': v.singleFigure(parts[1]); break;
      case 'drill':
        if (q.ch || q.mode || q.n || q.weak) {
          v.startDrill({
            chapters: q.ch ? q.ch.split(',') : null,
            mode: q.mode || 'mix',
            count: parseInt(q.n || IE.state.drillLen, 10),
            weakFirst: q.weak === '1',
            types: null
          });
        } else v.drillSetup();
        break;
      case 'mistakes': v.mistakes(); break;
      case 'flash': v.flash(parts[1]); break;
      case 'glossary': v.glossary(); break;
      case 'map': v.map(); break;
      case 'settings': v.settings(); break;
      default: v.home();
    }
    refreshBadges();
  }

  /* ---------- 启动 ---------- */
  function start() {
    document.documentElement.dataset.theme = IE.state.theme || 'dark';
    document.getElementById('themeBtn').addEventListener('click', () => {
      IE.views.setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
    });
    document.getElementById('menuBtn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });
    buildNav();
    setupSearch();
    window.addEventListener('hashchange', route);
    route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  IE.refreshBadges = refreshBadges;
})(window.IE);
