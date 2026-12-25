(function () {
  'use strict';
  // 我的作品 (SPEC revision 21): every writing on this device in one list - in progress, finished, archived - newest first, filtered by status and text, each row with a small
  // static preview of its first page (drawn lazily, one at a time, cached). A row has three buttons: 繼續 (unfinished) or 儲存／分享, 檢視, 更多 (回去修改, 備份這份, 刪除).
  var MX = window.MX, h = MX.h, Model = MX.Model, Lib = MX.Library, Store = MX.Store, S = MX.Screens, U = S.ui, B = MX.Backup;
  var TW = 72, TH = 96;              // thumbnail box (CSS px): a portrait page
  var MAX_CACHE = 80;
  var STR = {
    title: '我的作品', all: '全部', doing: '進行中', done: '已完成', text: '文本', allTexts: '全部文本', status: '狀態',
    metaDoing: '第 {no} 遍 · 進度 {pct}% · 最後書寫 {date}', metaDone: '第 {no} 遍 · 已完成 · {date}', metaArchDone: '第 {no} 遍 · 已完成 · {date} · 已存檔',
    metaArchPart: '第 {no} 遍 · 進度 {pct}% · 最後書寫 {date} · 已存檔', fpTag: '內容已更新', gone: '（文本已移除）',
    cont: '繼續', view: '檢視', share: '儲存／分享', more: '更多', edit: '回去修改', backupOne: '備份這份', del: '刪除', backupAll: '備份全部', restore: '從備份還原',
    empty: '還沒有作品', emptyHint: '寫完的和寫到一半的字帖都會列在這裡。', noMatch: '沒有符合的作品', noMatchHint: '換一個狀態或文本看看。', pick: '選一篇開始抄寫',
    delTitle: '刪除這份作品？', delDone: '這份作品會從這台裝置刪除，無法復原。要保留的話，請先按「儲存／分享」或「備份這份」。', delDoing: '這份作品還沒寫完，刪除後無法復原。要保留的話，請先按「備份這份」。',
    delOk: '刪除', deleted: '已刪除', backupText: '備份這篇文本的全部作品', shareFail: '儲存失敗'
  };
  MX.I18n.live(STR);       // read through MX.t each time
  var FILTERS = ['all', 'doing', 'done'];       // an archived writing says so in its row
  var cache = {}, order = [];       // thumbnails: key -> canvas
  var queue = [], busy = false;
  var stats = { drawn: 0, cached: 0, queued: 0 };

  function pct(c) { return c.total ? Math.min(100, Math.floor(100 * c.filled / c.total)) : 0; }
  function strokesOf(c, key) {
    if (c.ink) return c.ink[key] || [];
    var v = Store.get('ink:' + c.id + ':' + key), out = [];
    if (v && v.length) v.forEach(function (s) { var d = MX.Ink.decode(s); if (d) out.push(d); });
    return out;
  }
  function hasInk(c, key) { if (c.ink) return !!(c.ink[key] && c.ink[key].length); var v = Store.get('ink:' + c.id + ':' + key); return !!(v && v.length); }

  // ---- the preview: the first page (the first one with ink) of the writing in the tablet page geometry, ink only, pure black on white. Cheap on purpose: the strokes are
  // drawn as plain round-capped polylines (a cell is only ~12 px here), not with the brush model.
  function render(c, view) {
    var cfg = c.cfg || {}, cells = MX.Layout.cellsFor(view, c), dm = MX.Layout.DIMS[cfg.size] || MX.Layout.DIMS.M, cols = dm[0], rows = dm[1], dir = cfg.dir === 'h' ? 'h' : 'v';
    var g = { dir: dir, cols: cols, rows: rows, perPage: cols * rows }, pages = MX.Layout.paginate(cells, g), pg = pages[0], i, s, idx;
    for (i = 0; i < pages.length; i++) {
      if (pages[i].some(function (x) { return x >= 0 && hasInk(c, cells[x].key); })) { pg = pages[i]; break; }
    }
    var d = Math.min(window.devicePixelRatio || 1, 2), cv = h('canvas', { class: 'wcv', width: Math.round(TW * d), height: Math.round(TH * d), style: 'width:' + TW + 'px;height:' + TH + 'px' });
    var ctx = cv.getContext('2d'), cell = Math.floor(Math.min((TW - 4) / cols, (TH - 4) / rows)), ox = Math.floor((TW - cell * cols) / 2), oy = Math.floor((TH - cell * rows) / 2), n = 0;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, TW, TH);
    ctx.strokeStyle = '#000'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, cell * 0.085);
    for (s = 0; s < pg.length; s++) {
      idx = pg[s];
      if (idx < 0) continue;
      var cr = MX.Layout.slotToColRow(g, s), x0 = ox + cr.col * cell, y0 = oy + cr.row * cell, k = cell / 1000;
      strokesOf(c, cells[idx].key).forEach(function (st) {
        var m = st.length / 6, step = Math.max(1, Math.floor(m / 24)), j;
        ctx.beginPath();
        ctx.moveTo(x0 + st[0] * k, y0 + st[1] * k);
        for (j = step; j < m; j += step) ctx.lineTo(x0 + st[j * 6] * k, y0 + st[j * 6 + 1] * k);
        ctx.lineTo(x0 + st[(m - 1) * 6] * k, y0 + st[(m - 1) * 6 + 1] * k);
        if (m === 1) ctx.lineTo(x0 + st[0] * k + 0.1, y0 + st[1] * k);
        ctx.stroke();
        n++;
      });
    }
    cv.setAttribute('data-strokes', String(n));
    return cv;
  }
  function cacheKey(c) { return c.id + '|' + Model.stamp(c) + '|' + (c.filled || 0) + '|' + ((c.cfg || {}).size || '') + ((c.cfg || {}).dir || ''); }
  function remember(key, cv) {
    cache[key] = cv; order.push(key);
    while (order.length > MAX_CACHE) delete cache[order.shift()];
  }
  // The previews (and the text lookups of the rows) are made one row at a time, ~12 ms apart, and only for rows that are on the screen when their turn comes: a list of
  // hundreds of writings costs the page that is shown, not the whole list. A finished preview is cached (by copy + last change) and reused.
  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    setTimeout(function () {
      var job;
      while ((job = queue.shift()) && !job.row.isConnected) { /* rows of an earlier render that are gone */ }
      busy = false;
      if (job) { try { hydrate(job.row, job.c, job.e); } catch (er) { MX.err(er); } }
      if (queue.length) pump();
    }, 12);
  }
  function hydrate(r, c, e) {
    var box = r.querySelector('[data-role=thumb]'), title = r.querySelector('[data-role=title]'), meta = r.querySelector('[data-role=meta]'), key = cacheKey(c), cv = cache[key];
    if (cv) { stats.cached++; box.appendChild(cv); box.setAttribute('data-thumb', 'done'); }
    Lib.getView(c.textId, Model.sid(c)).then(function (v) {
      if (!r.isConnected) return;
      if (!cv) {
        cv = cache[key] || render(c, v);
        if (!cache[key]) { remember(key, cv); stats.drawn++; }
        box.appendChild(cv); box.setAttribute('data-thumb', 'done');
      }
      if (e && v.multi) { var n = Lib.join([e.title, v.sectionTitle], ' · '), tx = title.querySelector('.tx'); tx.textContent = ''; tx.appendChild(Lib.bi(n, true)); r.querySelector('.lopen').setAttribute('aria-label', tx.textContent); r.setAttribute('data-name', Lib.ts(n)); r.classList.remove('twol', 'twol-zh', 'twol-en'); if (r.parentNode) U.fitTitles(r.parentNode); }
      if (Model.fpChanged(c, v)) { r.setAttribute('data-fp', 'changed'); meta.textContent += ' · ' + STR.fpTag; }
    }).catch(function () { if (!cv) box.setAttribute('data-thumb', 'none'); });
  }

  // ---- rows
  function metaOf(c) {
    var st = Model.workStatus(c), no = MX.Export.writingNo(c), date = MX.fmtDate(MX.Export.copyDate(c)), p = pct(c);
    var tpl = st === 'doing' ? STR.metaDoing : (st === 'done' ? STR.metaDone : (c.completedAt ? STR.metaArchDone : STR.metaArchPart));
    return MX.fmt(tpl, { no: no, pct: p, date: date });
  }
  function fail(msg) { return function (er) { MX.err(er); MX.toast(msg); }; }
  function share(c) { S.exportCopy(c).catch(fail(STR.shareFail)); }
  function open(name, c) { MX.nav.go(S.hash(name, c.id)); }
  // 更多: what is wanted now and then, and 刪除 apart at the end (never one tap beside a frequent button)
  function more(c, r, again, backedUp) {
    var st = Model.workStatus(c), name = r.getAttribute('data-name') || r.querySelector('[data-role=title]').textContent, m;
    function item(label, act, fn, cls) { return h('button', { type: 'button', class: cls || '', 'data-act': act, text: label, onclick: function () { m.close(); fn(); } }); }
    var kids = [
      h('div', { class: 'note', 'data-role': 'more-meta', text: metaOf(c) }),
      st === 'doing' ? item(STR.share, 'export', function () { share(c); }) : null,
      st === 'done' ? item(STR.edit, 'edit', function () { open('practice', c); }) : null,
      item(STR.backupOne, 'backup', function () { B.save({ copy: c.id }).then(backedUp).catch(fail(B.STR.saveFail)); }),
      item(STR.del, 'delete', function () {
        MX.confirm([h('p', { class: 'b', text: name }), h('p', { text: st === 'doing' ? STR.delDoing : STR.delDone })], STR.delOk, STR.delTitle).then(function (ok) {
          if (!ok) return;
          Model.remove(c);
          MX.toast(STR.deleted);
          again();
        });
      }, 'wdelete')
    ];
    m = MX.sheet({ title: name, body: kids, role: 'work-more' });
  }
  function row(c, again, backedUp) {
    var st = Model.workStatus(c), e = Lib.entry(c.textId), thumb = h('div', { class: 'wthumb', 'data-role': 'thumb' });
    var tb = U.titleButton(e ? Lib.bi(e.title, true) : c.textId + STR.gone), title = tb[1];       // the English interface adds the English title below the Chinese one
    var meta = h('div', { class: 'm', 'data-role': 'meta', text: metaOf(c) });
    var btns = h('div', { class: 'lbtns' }), r;
    function btn(label, act, fn, primary) { btns.appendChild(h('button', { type: 'button', class: primary ? 'on' : '', 'data-act': act, text: label, onclick: fn })); }
    if (st === 'doing') btn(STR.cont, 'continue', function () { open('practice', c); }, true);
    else btn(STR.share, 'export', function () { share(c); }, true);
    btn(STR.view, 'view', function () { open('view', c); });
    btn(STR.more, 'more', function () { more(c, r, again, backedUp); });
    // tapping the row: an unfinished writing is continued; a finished or archived one is looked at, never put under the pen
    r = h('div', { class: 'lrow work', 'data-role': 'work', 'data-copy': c.id, 'data-status': st, 'data-text': c.textId, 'data-completed': c.completedAt ? '1' : '0' }, [
      thumb, h('div', { class: 'lmain', onclick: function () { open(st === 'doing' ? 'practice' : 'view', c); } }, [tb[0], title, meta]), btns
    ]);
    if (e) title.style.fontFamily = U.uiFont(c.cfg && c.cfg.script);
    thumb.setAttribute('data-thumb', 'pending');
    queue.push({ row: r, c: c, e: e });
    pump();
    return r;
  }

  // ---- the screen: #/works?f=<all|doing|done|archived>&t=<textId>&p=<page>
  S.works = function (root, query) {
    var q = U.qs(query), st = { p: parseInt(q.p, 10) || 1, f: FILTERS.indexOf(q.f) >= 0 ? q.f : 'all', t: q.t || '' }, pl;
    var el = U.screen(root, STR.title, '#/', null, [[MX.t('首頁'), '#/'], [STR.title, S.hash('works')]]);
    el.setAttribute('data-screen', 'works');
    function link(s) {
      var a = [];
      if (s.f !== 'all') a.push('f=' + s.f);
      if (s.t) a.push('t=' + encodeURIComponent(s.t));
      if (s.p > 1) a.push('p=' + s.p);
      return S.hash('works', null, null, a.join('&'));
    }
    function inText(c) { return !st.t || c.textId === st.t; }
    function inFilter(c, f) {
      return f === 'all' || (f === 'doing' && Model.workStatus(c) === 'doing') || (f === 'done' && !!c.completedAt);
    }
    var all = Model.works(), texts = [];
    all.forEach(function (c) { if (texts.indexOf(c.textId) < 0) texts.push(c.textId); });
    if (st.t && texts.indexOf(st.t) < 0) st.t = '';
    var ctl = h('div', { class: 'ctl', 'data-role': 'controls' }), segHost = h('div', { class: 'seghost' });
    var sel = null, lastLine = h('div', { class: 'note', 'data-role': 'last-backup', text: B.lastLine() });
    function backedUp() { lastLine.textContent = B.lastLine(); }
    // 備份全部 and when it was last done, above everything: these writings are on this device only
    if (all.length) el.appendChild(h('div', { class: 'wbackup', 'data-role': 'works-backup' }, [
      h('button', { type: 'button', text: STR.backupAll, 'data-act': 'backup-all', onclick: function () { B.save(null).then(backedUp).catch(fail(B.STR.saveFail)); } }), lastLine]));
    function drawSeg() {
      segHost.innerHTML = '';
      var opts = FILTERS.map(function (f) {
        var n = Model.works().filter(function (c) { return inText(c) && inFilter(c, f); }).length;
        return [f, STR[f] + ' ' + n];
      });
      var seg = MX.Form.seg(opts, st.f, function (v) { st.f = v; st.p = 1; drawSeg(); pl.render(); pl.sync(); }, false);
      seg.setAttribute('data-role', 'work-filter');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', STR.status);
      segHost.appendChild(seg);
    }
    if (texts.length > 1) {
      sel = h('select', { 'data-role': 'text-filter', 'aria-label': STR.text, onchange: function () { st.t = sel.value; st.p = 1; drawSeg(); pl.render(); pl.sync(); drawBk(); } },
        [h('option', { value: '', text: STR.allTexts })].concat(texts.map(function (id) {
          var e = Lib.entry(id);
          return h('option', { value: id, text: e ? Lib.ts(e.title) : id, selected: id === st.t ? true : null });
        })));
    }
    var bkHost = h('div', { class: 'bkhost' });
    function drawBk() {
      bkHost.innerHTML = '';
      if (st.t) bkHost.appendChild(h('button', { text: STR.backupText, 'data-act': 'backup-text', onclick: function () { B.save({ text: st.t }).then(backedUp).catch(fail(B.STR.saveFail)); } }));
    }
    ctl.appendChild(segHost);
    if (sel) ctl.appendChild(sel);       // its first choice is 全部文本: it needs no label
    ctl.appendChild(bkHost);
    if (all.length) el.appendChild(ctl);       // the filter's own numbers say how many there are
    var rowH = MX.I18n.isEn() ? (MX.Device.isPhone() ? 192 : 170) : (MX.Device.isPhone() ? 168 : 154);       // the English interface: taller rows (names in two languages)
    pl = U.pagedHost(el, {
      state: st, link: link, rowH: rowH, single: true, minPer: 1,
      rows: function () {
        var list = Model.works().filter(function (c) { return inText(c) && inFilter(c, st.f); });
        return list.map(function (c) { return row(c, function () { drawSeg(); pl.render(); }, backedUp); });
      },
      empty: function () {
        if (Model.works().length) return U.empty(STR.noMatch, STR.noMatchHint);
        var box = U.empty(STR.empty, STR.emptyHint);
        box.appendChild(h('div', { class: 'btnrow' }, [
          h('button', { type: 'button', class: 'on', 'data-act': 'pick-text', text: STR.pick, onclick: function () { MX.nav.go('#/'); } }),
          h('button', { type: 'button', 'data-act': 'restore', text: STR.restore, onclick: function () { MX.nav.go('#/settings/data'); } })
        ]));
        return box;
      }
    });
    drawSeg(); drawBk();
    pl.render();
  };
  MX.Works = { STR: STR, stats: function () { return { drawn: stats.drawn, cached: stats.cached, queued: queue.length, cache: order.length }; }, clearCache: function () { cache = {}; order = []; queue = []; } };
})();
