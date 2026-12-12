/* A 股交易主张检验 · 网页版脚本。
   数据来自 data/claims.js（由 scripts/build_site_data.py 从 data/claims.csv 生成）。
   所有来自数据的文字都用 textContent 写进页面，不拼 HTML。 */
(function () {
  'use strict';

  var REPO = 'https://github.com/kisssanshao/a-share-trading-claims';
  var BLOB = REPO + '/blob/main/';
  var HOW_TESTED = '自己用数据检验';
  var VERDICT_STYLE = {
    '不成立': 'v-fail',
    '证据不足': 'v-weak', '仍在观察': 'v-weak',
    '成立': 'v-adopt', '定为交易规则': 'v-adopt', '采纳为研究规矩': 'v-adopt'
  };

  var D = window.CLAIMS_DATA;
  var listEl = document.getElementById('list');
  if (!D || !D.rows || !D.rows.length) {
    listEl.textContent = '数据没有加载成功。可以直接看 GitHub 上的完整清单：' + BLOB + '04-full-catalog.md';
    return;
  }
  var rows = D.rows;
  var catByName = {};
  D.categories.forEach(function (c) { catByName[c.name] = c; });

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function byId(id) { return document.getElementById(id); }
  function pct(n, d) { return d ? Math.round(n / d * 100) + '%' : '—'; }
  function countBy(arr, key) {
    var m = {};
    arr.forEach(function (r) { m[r[key]] = (m[r[key]] || 0) + 1; });
    return m;
  }
  function link(text, href, newTab) {
    var a = el('a', null, text);
    a.href = href;
    if (newTab) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }

  /* ---------- 总览数字 ---------- */
  var tested = rows.filter(function (r) { return r.how_class === HOW_TESTED; });
  var testedByVerdict = countBy(tested, 'verdict_class');
  var byHow = countBy(rows, 'how_class');
  var stats = {
    'stat-total': rows.length,
    'stat-tested': tested.length,
    'stat-pass': testedByVerdict['成立'] || 0,
    'stat-fail': testedByVerdict['不成立'] || 0,
    'stat-weak': testedByVerdict['证据不足'] || 0
  };
  Object.keys(stats).forEach(function (id) { var e = byId(id); if (e) e.textContent = String(stats[id]); });
  document.querySelectorAll('[data-stat]').forEach(function (e) {
    var v = e.getAttribute('data-stat') === 'tested' ? tested.length : rows.length;
    e.textContent = String(v);
  });

  /* ---------- 分段条：205 项按检验方式 ---------- */
  var segEl = byId('segbar'), legendEl = byId('seg-legend');
  var segLabel = [];
  D.how_order.forEach(function (how, i) {
    var n = byHow[how] || 0;
    segLabel.push(how + ' ' + n + ' 项');
    if (n > 0) {
      var s = el('span', 'seg-' + (i + 1));
      s.style.flexGrow = String(n);
      s.style.flexBasis = '0';
      s.title = how + ' ' + n + ' 项';
      segEl.appendChild(s);
    }
    var btn = el('button', 'legend-item');
    btn.type = 'button';
    btn.appendChild(el('span', 'sw seg-' + (i + 1)));
    btn.appendChild(document.createTextNode(how));
    btn.appendChild(el('b', null, n + ' 项'));
    btn.title = '只看「' + how + '」的条目';
    btn.addEventListener('click', function () {
      setState({ q: '', cat: '', how: how, verdict: '', featured: false });
      scrollToList();
    });
    legendEl.appendChild(btn);
  });
  segEl.setAttribute('aria-label', rows.length + ' 项按检验方式分三段：' + segLabel.join('，'));

  /* ---------- 条形图：83 项的结论分布 ---------- */
  var chartCard = byId('chart-card'), barsEl = byId('verdict-bars'), tip = byId('tooltip'), tableEl = byId('verdict-table');
  var verdicts = D.verdict_order.filter(function (v) { return v === '成立' || testedByVerdict[v]; });
  var maxN = 0;
  verdicts.forEach(function (v) { maxN = Math.max(maxN, testedByVerdict[v] || 0); });

  function placeTip(x, y) {
    var r = chartCard.getBoundingClientRect();
    var left = Math.min(Math.max(x - r.left, 90), r.width - 90);
    tip.style.left = left + 'px';
    tip.style.top = (y - r.top) + 'px';
  }
  function showTip(v, n, x, y) {
    clear(tip);
    tip.appendChild(el('b', null, n + ' 项'));
    tip.appendChild(document.createTextNode(' · ' + v + ' · 占 ' + tested.length + ' 项的 ' + pct(n, tested.length)));
    placeTip(x, y);
    tip.classList.add('show');
  }
  function hideTip() { tip.classList.remove('show'); }

  verdicts.forEach(function (v) {
    var n = testedByVerdict[v] || 0;
    var label = el('div', 'bar-label', v);
    var track = el('div', 'bar-track');
    track.tabIndex = 0;
    track.setAttribute('role', 'button');
    track.setAttribute('aria-label', v + ' ' + n + ' 项，占用数据检验的 ' + tested.length + ' 项的 ' + pct(n, tested.length) + '。按回车只看这些条目');
    var bar = el('div', 'bar');
    bar.style.width = 'calc((100% - 56px) * ' + (maxN ? n / maxN : 0) + ')';
    var val = el('span', 'bar-value', n);
    track.appendChild(bar);
    track.appendChild(val);
    track.addEventListener('pointermove', function (ev) { showTip(v, n, ev.clientX, ev.clientY); });
    track.addEventListener('pointerleave', hideTip);
    track.addEventListener('focus', function () {
      var b = bar.getBoundingClientRect();
      showTip(v, n, b.right, b.top);
    });
    track.addEventListener('blur', hideTip);
    track.addEventListener('click', function () {
      setState({ q: '', cat: '', how: HOW_TESTED, verdict: v, featured: false });
      scrollToList();
    });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); track.click(); }
    });
    barsEl.appendChild(label);
    barsEl.appendChild(track);
  });

  (function buildTable() {
    var thead = el('thead'), tr = el('tr');
    tr.appendChild(el('th', null, '结论'));
    tr.appendChild(el('th', 'num', '项数'));
    tr.appendChild(el('th', 'num', '占比'));
    thead.appendChild(tr);
    tableEl.appendChild(thead);
    var tbody = el('tbody');
    verdicts.forEach(function (v) {
      var n = testedByVerdict[v] || 0;
      var row = el('tr');
      row.appendChild(el('td', null, v));
      row.appendChild(el('td', 'num', n));
      row.appendChild(el('td', 'num', pct(n, tested.length)));
      tbody.appendChild(row);
    });
    var total = el('tr');
    total.appendChild(el('td', null, '合计'));
    total.appendChild(el('td', 'num', tested.length));
    total.appendChild(el('td', 'num', '100%'));
    tbody.appendChild(total);
    tableEl.appendChild(tbody);
  })();

  /* ---------- 筛选 ---------- */
  var inputs = {
    q: byId('q'), cat: byId('f-cat'), how: byId('f-how'), verdict: byId('f-verdict'), featured: byId('f-featured')
  };
  var countEl = byId('count');
  var state = { q: '', cat: '', how: '', verdict: '', featured: false };

  function addOptions(select, values) {
    values.forEach(function (v) {
      var o = el('option', null, v);
      o.value = v;
      select.appendChild(o);
    });
  }
  addOptions(inputs.cat, D.categories.map(function (c) { return c.name; }));
  addOptions(inputs.how, D.how_order);
  var presentVerdicts = countBy(rows, 'verdict_class');
  addOptions(inputs.verdict, D.verdict_order.filter(function (v) { return v === '成立' || presentVerdicts[v]; }));

  function readHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return null;
    if (/^[CQ]\d+$/.test(h)) return { open: h };
    if (h.indexOf('=') < 0) return null;
    var s = { q: '', cat: '', how: '', verdict: '', featured: false };
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 0) return;
      var k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
      if (k === 'q') s.q = v;
      else if (k === 'cat') s.cat = v;
      else if (k === 'how') s.how = v;
      else if (k === 'v') s.verdict = v;
      else if (k === 'f') s.featured = v === '1';
    });
    return { state: s };
  }
  function writeHash() {
    var parts = [];
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.cat) parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.how) parts.push('how=' + encodeURIComponent(state.how));
    if (state.verdict) parts.push('v=' + encodeURIComponent(state.verdict));
    if (state.featured) parts.push('f=1');
    var url = location.pathname + location.search + (parts.length ? '#' + parts.join('&') : '');
    history.replaceState(null, '', url);
  }
  function syncInputs() {
    inputs.q.value = state.q;
    inputs.cat.value = state.cat;
    inputs.how.value = state.how;
    inputs.verdict.value = state.verdict;
    inputs.featured.checked = state.featured;
  }
  function setState(s) {
    state = { q: s.q || '', cat: s.cat || '', how: s.how || '', verdict: s.verdict || '', featured: !!s.featured };
    syncInputs();
    writeHash();
    render();
  }
  function readInputs() {
    setState({
      q: inputs.q.value.trim(), cat: inputs.cat.value, how: inputs.how.value,
      verdict: inputs.verdict.value, featured: inputs.featured.checked
    });
  }
  function terms() {
    return state.q.toLowerCase().split(/\s+/).filter(Boolean);
  }
  function matches(r, ts) {
    if (state.cat && r.cat !== state.cat) return false;
    if (state.how && r.how_class !== state.how) return false;
    if (state.verdict && r.verdict_class !== state.verdict) return false;
    if (state.featured && !D.featured[r.id]) return false;
    if (ts.length) {
      var hay = (r.id + ' ' + r.name + ' ' + r.rule + ' ' + r.how + ' ' + r.result + ' ' + r.verdict + ' ' + r.cat).toLowerCase();
      for (var i = 0; i < ts.length; i++) if (hay.indexOf(ts[i]) < 0) return false;
    }
    return true;
  }
  function hasFilter() { return !!(state.q || state.cat || state.how || state.verdict || state.featured); }

  /* 搜索词高亮：只操作文本节点 */
  function highlighted(text, ts) {
    var frag = document.createDocumentFragment();
    text = text || '';
    if (!ts.length || !text) { frag.appendChild(document.createTextNode(text)); return frag; }
    var lower = text.toLowerCase(), pos = 0;
    while (pos < text.length) {
      var best = -1, len = 0;
      for (var i = 0; i < ts.length; i++) {
        var k = lower.indexOf(ts[i], pos);
        if (k >= 0 && (best < 0 || k < best)) { best = k; len = ts[i].length; }
      }
      if (best < 0) break;
      if (best > pos) frag.appendChild(document.createTextNode(text.slice(pos, best)));
      frag.appendChild(el('mark', null, text.slice(best, best + len)));
      pos = best + len;
    }
    if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
    return frag;
  }

  function renderItem(r, ts) {
    var d = el('details', 'claim');
    d.id = r.id;
    var s = el('summary');
    s.appendChild(el('span', 'cid', r.id));
    var name = el('span', 'cname');
    name.appendChild(highlighted(r.name, ts));
    var f = D.featured[r.id];
    if (f) {
      var star = el('span', 'star', '精选 ' + f.n);
      star.title = '精选检验第 ' + f.n + ' 项';
      name.appendChild(star);
    }
    s.appendChild(name);
    var tags = el('span', 'tags');
    tags.appendChild(el('span', 'tag', r.how_class));
    tags.appendChild(el('span', 'tag ' + (VERDICT_STYLE[r.verdict_class] || ''), r.verdict_class));
    s.appendChild(tags);
    s.appendChild(el('span', 'chev', '›'));
    d.appendChild(s);

    var body = el('div', 'body');
    var dl = el('dl');
    [['规则要点', r.rule], ['检验方式', r.how], ['结果', r.result], ['结论', r.verdict]].forEach(function (p) {
      dl.appendChild(el('dt', null, p[0]));
      var dd = el('dd');
      dd.appendChild(highlighted(p[1], ts));
      dl.appendChild(dd);
    });
    body.appendChild(dl);

    var links = el('p', 'links');
    var cat = catByName[r.cat];
    links.appendChild(link('在完整清单里看「' + (cat ? cat.heading : r.cat) + '」', BLOB + '04-full-catalog.md' + (cat ? '#' + cat.anchor : ''), true));
    if (f) {
      links.appendChild(document.createTextNode(' · '));
      links.appendChild(link('精选检验第 ' + f.n + ' 项的全文', BLOB + '01-selected-tests.md#' + f.anchor, true));
    }
    links.appendChild(document.createTextNode(' · '));
    var self = link('本条链接', '#' + r.id, false);
    self.addEventListener('click', function (ev) {
      ev.preventDefault();
      history.replaceState(null, '', location.pathname + location.search + '#' + r.id);
      d.open = true;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(location.href).then(function () {
          self.textContent = '链接已复制';
          setTimeout(function () { self.textContent = '本条链接'; }, 1500);
        }, function () {});
      }
    });
    links.appendChild(self);
    body.appendChild(links);
    d.appendChild(body);
    return d;
  }

  function render() {
    var ts = terms();
    var shown = rows.filter(function (r) { return matches(r, ts); });
    clear(listEl);
    if (!shown.length) {
      var p = el('p', 'empty');
      if (state.verdict === '成立' && state.how === HOW_TESTED) {
        p.textContent = tested.length + ' 项用数据检验的说法里，没有一项被判为「成立」。这不是漏了，就是结果。';
      } else {
        p.textContent = '没有匹配的条目。';
      }
      p.appendChild(document.createTextNode(' '));
      var reset = el('a', null, '清除筛选');
      reset.href = '#';
      reset.addEventListener('click', function (ev) { ev.preventDefault(); setState({}); });
      p.appendChild(reset);
      listEl.appendChild(p);
    } else {
      var groups = {};
      shown.forEach(function (r) { (groups[r.cat] = groups[r.cat] || []).push(r); });
      D.categories.forEach(function (c) {
        var items = groups[c.name];
        if (!items) return;
        var sec = el('section', 'group');
        var h = el('h2', null, c.heading);
        h.appendChild(el('span', 'n', items.length + ' 项'));
        sec.appendChild(h);
        items.forEach(function (r) { sec.appendChild(renderItem(r, ts)); });
        listEl.appendChild(sec);
      });
    }
    countEl.textContent = hasFilter()
      ? '显示 ' + shown.length + ' / ' + rows.length + ' 项'
      : '显示全部 ' + rows.length + ' 项，点一行展开';
  }

  function scrollToList() {
    var top = byId('list').getBoundingClientRect().top + window.pageYOffset - 110;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  var timer = null;
  inputs.q.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(readInputs, 150);
  });
  ['cat', 'how', 'verdict', 'featured'].forEach(function (k) {
    inputs[k].addEventListener('change', readInputs);
  });
  byId('f-reset').addEventListener('click', function () { setState({}); });
  byId('expand-all').addEventListener('click', function () {
    listEl.querySelectorAll('details.claim').forEach(function (d) { d.open = true; });
  });
  byId('collapse-all').addEventListener('click', function () {
    listEl.querySelectorAll('details.claim').forEach(function (d) { d.open = false; });
  });

  function openFromHash(id) {
    var d = byId(id);
    if (!d && hasFilter()) {
      // 这一条被当前筛选藏起来了：先清掉筛选再找
      state = { q: '', cat: '', how: '', verdict: '', featured: false };
      syncInputs();
      render();
      d = byId(id);
    }
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ block: 'center' });
  }
  window.addEventListener('hashchange', function () {
    var h = readHash();
    if (h && h.open) openFromHash(h.open);
    else if (h && h.state) setState(h.state);
  });

  /* ---------- 待检验队列 ---------- */
  (function renderQueue() {
    var Q = D.queue || [];
    var qList = byId('queue-list'), qIntro = byId('queue-intro');
    if (!qList) return;
    var nDone = Q.filter(function (q) { return q.status !== '待检验'; }).length;
    byId('queue-count').textContent = Q.length + ' 项' + (nDone ? '，已测 ' + nDone + ' 项' : '') + '，不计入上面的 ' + rows.length + ' 项';
    if (!Q.length) { byId('queue').hidden = true; return; }
    var src = D.queue_source || {};
    qIntro.appendChild(document.createTextNode('准备检验的说法。这一批是从公开仓库 '));
    qIntro.appendChild(link('trading-mastery', src.repo || '#', true));
    qIntro.appendChild(document.createTextNode(' 的游资笔记里摘出的带数字的规则，用自己的话重写；「出处」只说明规则出现在哪份笔记里，不代表游资本人原话。测完的写上结果和结论，先留在这里，攒够一批再并入上面的清单。完整说明见 '));
    qIntro.appendChild(link('05-queue.md', BLOB + '05-queue.md', true));
    qIntro.appendChild(document.createTextNode('。'));
    Q.forEach(function (q) {
      var d = el('details', 'claim');
      d.id = q.id;
      var s = el('summary');
      s.appendChild(el('span', 'cid', q.id));
      s.appendChild(el('span', 'cname', q.name));
      var tags = el('span', 'tags');
      tags.appendChild(el('span', 'tag', q.topic));
      tags.appendChild(el('span', 'tag ' + (q.status === '待检验' ? 'v-queue' : (q.status.indexOf('不成立') >= 0 ? 'v-fail' : 'v-weak')), q.status));
      s.appendChild(tags);
      s.appendChild(el('span', 'chev', '›'));
      d.appendChild(s);
      var body = el('div', 'body'), dl = el('dl');
      [['规则要点', q.rule], ['出处', q.source], ['已有条目', q.relation], ['计划检验', q.plan]].concat(q.result ? [['检验结果', q.result]] : []).forEach(function (p) {
        dl.appendChild(el('dt', null, p[0]));
        dl.appendChild(el('dd', null, p[1] || '—'));
      });
      body.appendChild(dl);
      d.appendChild(body);
      qList.appendChild(d);
    });
  })();

  var initial = readHash();
  if (initial && initial.state) {
    state = initial.state;
    syncInputs();
  }
  render();
  if (initial && initial.open) openFromHash(initial.open);
})();
