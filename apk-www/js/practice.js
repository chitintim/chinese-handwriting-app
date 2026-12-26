(function () {
  'use strict';
  var MX = window.MX, h = MX.h, Draw = MX.Draw, Layout = MX.Layout, Model = MX.Model, Store = MX.Store;
  var S = null;          // active practice state
  var showSeq = 0;

  function settings() { return Model.settings; }
  function bridge() { return window.MoBridge || null; }
  function keepOn(v) {
    try { var b = bridge(); if (b && typeof b.keepScreenOn === 'function') b.keepScreenOn(!!v); } catch (e) { MX.err(e); }
  }
  function inkStyle() { return MX.Ink.style(Model.penOf(S && S.copy)); }       // the copy's own pen once it is written
  var Ink = MX.Ink;
  var stats = { full: 0, region: 0, paints: 0, clears: 0 };     // instrumentation (tests): full-page ink redraws vs. region repaints

  // ------------------------------------------------------------------ show / hide
  var P = MX.Practice = {
    show: async function (root, copyId, opts) {
      P.hide();
      var seq = ++showSeq;
      var copy = Model.copies[copyId];
      if (!copy) { location.hash = '#/'; return; }
      if (copy.status === 'archived') opts = { readOnly: true };   // e.g. Back after 新抄一遍: never edit an archived copy
      var text;
      try { text = await MX.Library.getView(copy.textId, Model.sid(copy)); } catch (e) {
        // the section is gone (a copy saved before the text was split into sections): the text's section list instead of an error page; the copy is kept
        if (/^unknown section/.test(e.message || '') && (MX.Library.entry(copy.textId) || {}).sections > 1) {
          if (seq === showSeq) {
            window.addEventListener('hashchange', function () { setTimeout(function () { MX.toast(MX.t('這份字帖的章節已更新，請從章節列表選擇。'), 4000); }, 0); }, { once: true });     // after the route has cleared #layer
            MX.nav.replace(MX.Screens.hash('text', copy.textId));
          }
          return;
        }
        root.appendChild(h('div', { class: 'screen' }, [h('h1', { text: MX.t('無法載入文本') }), h('p', { text: String(e.message || e) }),
          h('button', { text: MX.t('返回'), onclick: function () { location.hash = '#/'; } })]));
        return;
      }
      if (seq !== showSeq) return;
      Model.loadInk(copy);
      Model.upgradeKeys(copy, text);
      var cells = Layout.cellsFor(text, copy);
      Model.recount(copy, cells);
      if (!(opts && opts.readOnly) && copy.status !== 'archived') {
        // resume at the page holding the first empty cell (a finished copy keeps its last position)
        if (P.resume && P.resume.id === copy.id && P.resume.pos < cells.length) copy.pos = P.resume.pos;      // redrawn in the other layout: stay where we were
        else for (var ei = 0; ei < cells.length; ei++) if (!(copy.ink[cells[ei].key] || []).length) { copy.pos = ei; break; }
      }
      P.resume = null;
      S = {
        phone: MX.Device.isPhone(), root: h('div', { class: 'practice' }), copy: copy, text: text, cells: cells, readOnly: !!(opts && opts.readOnly),
        cfg: copy.cfg, g: null, pages: [], pageIdx: 0, slotOf: {}, dpr: 1, token: 0,
        active: null, stroke: null, erasing: null, ops: [], focus: -1, penSeen: false, lastPen: 0, tick: 0, refused: 0, offered: false,
        cap: new Ink.Sampler(), rawOk: false, hint: -1, timers: {}, banner: null, rect: null, listeners: [], bai: null, baiFail: false
      };
      root.appendChild(S.root);
      S.bar = h('div', { class: S.phone ? 'pbtns' : 'pbar', 'data-role': S.phone ? 'phone-buttons' : null });
      S.stage = h('div', { class: 'stage' });
      S.bg = h('canvas', { id: 'bg' });
      S.ink = h('canvas', { id: 'ink' });
      S.stage.appendChild(S.bg); S.stage.appendChild(S.ink);
      if (S.phone) {
        // phone layout: context header (title, neighbouring characters, progress) / one big cell / buttons
        S.top = h('div', { class: 'ptop', 'data-role': 'phone-top' });
        S.root.appendChild(S.top); S.root.appendChild(S.stage); S.root.appendChild(S.bar);
      } else { S.root.appendChild(S.bar); S.root.appendChild(S.stage); }
      S.bgx = S.bg.getContext('2d');
      // Low-latency (desynchronized) canvas only where MX.Device.lowLatency() says so (iReader, or the 低延遲筆跡 setting): on many Android GPUs it composites the transparent ink layer as solid black.
      try { S.inkx = MX.Device.lowLatency() ? S.ink.getContext('2d', { desynchronized: true }) : S.ink.getContext('2d'); } catch (e) { S.inkx = null; }
      if (!S.inkx) S.inkx = S.ink.getContext('2d');
      attach();
      layout();
      keepOn(true);
      if (!S.readOnly) MX.Strokes.loadManifest().catch(function (e) { MX.err(e); });       // the stroke counts decide automatic turning (no chunk is fetched)
      recallNote();
      try { fpNotice(copy, text); } catch (e) { MX.err(e); }
    },
    hide: function () {
      if (!S) return;
      var s = S;
      if (MX.StrokePop) MX.StrokePop.close();
      flush();
      s.listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
      Object.keys(s.timers).forEach(function (k) { clearTimeout(s.timers[k]); });
      if (s.root.parentNode) s.root.parentNode.removeChild(s.root);
      S = null;
      keepOn(false);
    },
    active: function () { return !!S; },
    busy: function () { return !!S && S.active !== null; },
    resume: null,
    rememberPos: function () { if (S) P.resume = { id: S.copy.id, pos: S.copy.pos || 0 }; },
    next: function () { goRel(1); },
    prev: function () { goRel(-1); },
    refresh: refresh
  };

  // The library text is not the one this copy was written against (a corrected text may put a character in another cell): say so, once per version of the text. Nothing is moved or deleted.
  function fpNotice(copy, view) {
    var FP_STR = Model.FP_STR;
    if (Model.checkFp(copy, view) !== 'changed') return;
    MX.modal({
      title: FP_STR.title, body: [h('p', { 'data-role': 'fp-note', text: FP_STR.note }), h('p', { class: 'note', text: FP_STR.keep })],
      buttons: [{ label: FP_STR.ok, act: 'fp-ok', primary: true, onClick: function () { Model.ackFp(copy, view); } }]
    });
  }

  function on(target, type, fn, opt) {
    target.addEventListener(type, fn, opt);
    S.listeners.push([target, type, fn, opt]);
  }
  function attach() {
    var ink = S.ink;
    if (S.phone) {
      // no page scroll / zoom / pull-to-refresh / text selection while writing (CSS touch-action:none etc. does most; these catch the browsers that need an explicit preventDefault)
      var stop = function (e) { if (e.cancelable) e.preventDefault(); };
      on(S.stage, 'touchstart', stop, { passive: false });
      on(S.stage, 'touchmove', stop, { passive: false });
      on(S.root, 'touchmove', function (e) { if (e.target === S.stage || S.stage.contains(e.target)) stop(e); }, { passive: false });
      ['gesturestart', 'gesturechange'].forEach(function (t) { on(document, t, stop, { passive: false }); });
    }
    on(ink, 'pointerdown', onDown);
    // pointerrawupdate (Chrome 77+, secure contexts) delivers every digitizer sample as it arrives, ahead of the frame-aligned pointermove;
    // without it pointermove's coalesced events carry the same samples. Both are fed through the Sampler, which drops what it already has.
    S.rawOk = 'onpointerrawupdate' in window;
    if (S.rawOk) on(ink, 'pointerrawupdate', onMove);
    on(ink, 'pointermove', onMove);
    on(ink, 'pointerup', onUp);
    on(ink, 'pointercancel', onUp);
    on(ink, 'lostpointercapture', onUp);
    on(ink, 'contextmenu', function (e) { e.preventDefault(); });
    // finger double-tap -> stroke order (gesture.js). The recognizer sees every touch event first; it only ever acts in pen-only mode. Pen events anywhere on the page discard a sequence in progress.
    S.dt = new MX.Gesture.DoubleTap({ hit: hitClient, enabled: tapEnabled, onDouble: function (idx) { openStroke(idx); } });
    on(ink, 'pointerdown', function (e) { var i = hitClient(e.clientX, e.clientY); if (i >= 0) S.lastCell = i; S.dt.down(e); }, true);
    on(ink, 'pointermove', function (e) { S.dt.move(e); }, true);
    on(ink, 'pointerup', function (e) { S.dt.up(e); }, true);
    on(ink, 'pointercancel', function (e) { S.dt.cancel(e); }, true);
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerenter', 'pointerrawupdate'].forEach(function (t) {
      on(window, t, function (e) { if (S && e.pointerType === 'pen') { penArrived(); if (S.dt) S.dt.pen(e); } }, true);
    });
    on(window, 'resize', onResize);
    on(window, 'orientationchange', onResize);
    on(document, 'pointerdown', function (e) { if (S && S.chooser && !S.chooser.contains(e.target) && !(S.pill && S.pill.contains(e.target))) closeChooser(); }, true);
    on(document, 'keydown', onKey);
    on(window, 'mo-key', function (e) {
      var d = e.detail;
      if (MX.dialogOpen()) return;       // nothing turns behind a dialog or a full-screen page (the stroke-order popup uses the keys to step characters)
      if (d === 'next') goRel(1); else if (d === 'prev') goRel(-1);
    });
    on(document, 'visibilitychange', function () { if (document.hidden) flush(); });
    on(window, 'pagehide', flush);
  }
  function viewport() { return window.innerWidth + 'x' + window.innerHeight + '@' + (window.devicePixelRatio || 1); }
  var onResize = MX.debounce(function () {
    if (!S) return;
    if (S.active !== null) { onResize(); return; }
    if (S.vp === viewport()) return;       // the same size and pixel ratio: nothing to draw again (a full page takes long, and e-ink flashes)
    if (S.bai && S.g) S.copy.pos = stayPos();         // the band changes the page grid with the orientation: stay on the page of the cell being written
    layout();
  }, 150);

  // ink is stored per cell KEY (body '12', title 't0', 落款 's3'); pages, focus and `pos` use the position in S.cells
  function KY(idx) { return S.cells[idx].key; }
  function dirty(idx) { Model.markDirty(S.copy, KY(idx)); }

  // ------------------------------------------------------------------ layout & render
  function pageOf(pos) {
    for (var i = 0; i < S.pages.length; i++) if (S.pages[i].indexOf(pos) >= 0) return i;
    return 0;
  }
  function firstIdx(page) {
    for (var i = 0; i < page.length; i++) if (page[i] >= 0) return page[i];
    return 0;
  }
  function lastIdx(page) {
    for (var i = page.length - 1; i >= 0; i--) if (page[i] >= 0) return page[i];
    return -1;
  }
  // ---- phone layout. Top bar: [返回 ... 自動 筆順 更多] / mode word · title + n / total / context strip / progress. Bottom bar (thumb): [撤銷 (提示) 上一字 下一字].
  // 自動 = the auto-advance pill (settings.phoneAuto, tap = on / off, long press = the delay chooser); the delay itself is settings.flipDelay.
  function autoOn() { return settings().phoneAuto !== false; }
  function delayMs() {
    var ms = (parseFloat(settings().flipDelay) || 2) * 1000;
    if (MX.test && MX.test.flipMs) ms = MX.test.flipMs;
    return ms;
  }
  function secText(ms) { return String(Math.round(ms / 100) / 10); }
  // 電子紙 (and reduced motion): no animation, the button shows static text instead of a progress fill
  function staticPending() {
    if (settings().screenType === 'eink') return true;
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  var MODE_WORD = { trace: '描', copy: '臨', recall: '默' };
  function syncPill() {
    if (!S || !S.pill) return;
    var on = autoOn();
    S.pill.setAttribute('aria-pressed', on ? 'true' : 'false');
    S.pill.firstChild.textContent = MX.t('自動 {state}', { state: on ? MX.t('開') : MX.t('關') });
  }
  function toggleAuto() {
    if (!S) return;
    settings().phoneAuto = !autoOn();
    Model.saveSettings();
    hideNext();
    syncPill();
    if (S.status) S.status.textContent = MX.t('自動下一字：{state}', { state: autoOn() ? MX.t('開') : MX.t('關') });
  }
  function openChooser() {
    if (!S || S.chooser || !S.top) return;
    hideNext();
    var cur = parseFloat(settings().flipDelay) || 2;
    var row = h('div', { class: 'achoose', 'data-role': 'auto-chooser', role: 'group', 'aria-label': MX.t('自動下一字的等待時間') }, [h('span', { class: 'al', text: MX.t('等待') })]);
    [['1', MX.t('1 秒')], ['1.5', MX.t('1.5 秒')], ['2', MX.t('2 秒')], ['3', MX.t('3 秒')]].forEach(function (o) {
      var sel = parseFloat(o[0]) === cur;
      row.appendChild(h('button', { type: 'button', 'data-v': o[0], class: sel ? 'on' : null, 'aria-pressed': sel ? 'true' : 'false', text: o[1], onclick: function () {
        settings().flipDelay = o[0]; Model.saveSettings(); closeChooser();
      } }));
    });
    S.top.appendChild(row);
    S.chooser = row;
    if (MX.textScale() > 1) fitOne(row, row, MX.textScale());
  }
  function closeChooser() {
    if (!S || !S.chooser) return;
    if (S.chooser.parentNode) S.chooser.parentNode.removeChild(S.chooser);
    S.chooser = null;
  }
  // The pill sits in the top bar, outside the cell: a press on it never reaches the ink canvas, so a long press can not be a stroke.
  function buildPill() {
    var b = h('button', { type: 'button', class: 'autopill', 'data-act': 'auto', 'aria-label': MX.t('自動下一字'), 'aria-haspopup': 'true', title: MX.t('點一下開關；長按設定等待時間') }, [h('span', { class: 't' })]);
    var sx = 0, sy = 0;
    function stop() { clearTimeout(S.timers.pill); }
    b.addEventListener('pointerdown', function (e) {
      S.pillLong = false; sx = e.clientX; sy = e.clientY;
      stop();
      S.timers.pill = setTimeout(function () { if (!S) return; S.pillLong = true; openChooser(); }, 500);
    });
    b.addEventListener('pointermove', function (e) { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 12) stop(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { b.addEventListener(t, stop); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); stop(); S.pillLong = true; openChooser(); });
    b.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openChooser(); } });
    b.addEventListener('click', function () {
      if (S.pillLong) { S.pillLong = false; return; }       // the long press already opened the chooser
      closeChooser();
      toggleAuto();
    });
    S.pill = b;
    syncPill();
    return b;
  }
  function buildPhoneBar() {
    var bar = S.bar, top = S.top;
    closeChooser();
    bar.innerHTML = ''; top.innerHTML = '';
    var sc = S.cfg.script === 'simp' ? 'simp' : 'trad', tt = S.text.textTitle || S.text.title, st = S.text.sectionTitle || S.text.title;
    var title = S.text.multi ? tt[sc] + ' · ' + st[sc] : S.text.title[sc];
    title = MX.t(MODE_WORD[S.cfg.mode] || '描') + ' · ' + (title || '');       // which way of writing this is
    S.counter = h('div', { class: 'ctr', 'data-role': 'counter' });
    S.progress = h('i', { style: 'width:0%' });
    S.progBar = h('div', { class: 'bar', 'data-role': 'phone-progress', role: 'progressbar', 'aria-label': MX.t('進度'), 'aria-valuemin': '1' }, [S.progress]);
    S.ctx = h('div', { class: 'pctx', 'data-role': 'ctx-strip', 'data-zh': '', style: 'font-family:' + MX.Draw.uiFam(S.cfg.script) });
    var head = h('div', { class: 'prow head' }, [
      h('button', { type: 'button', text: MX.t('返回'), 'data-act': 'back', onclick: function () { flush(); MX.nav.back(MX.Screens.backFor(S.copy.textId)); } }),
      h('div', { class: 'sp' })
    ]);
    S.pill = null;
    if (!S.readOnly) head.appendChild(buildPill());
    head.appendChild(h('button', { type: 'button', text: MX.t('筆順'), 'data-act': 'stroke', onclick: strokeButton }));
    if (S.readOnly) head.appendChild(h('button', { type: 'button', text: MX.t('儲存／分享'), 'data-act': 'export', onclick: openExport }));
    else head.appendChild(h('button', { type: 'button', text: MX.t('更多'), 'data-act': 'settings', onclick: openMore }));
    top.appendChild(head);
    top.appendChild(h('div', { class: 'ptrow' }, [h('div', { class: 'ptitle', 'data-role': 'phone-title', text: title, style: 'font-family:' + MX.Draw.uiFam(S.cfg.script) }), S.counter]));
    top.appendChild(S.ctx);
    top.appendChild(h('div', { class: 'pprog' }, [S.progBar]));
    S.btnPrev = h('button', { type: 'button', text: MX.t('上一字'), 'data-act': 'prev', onclick: function () { goRel(-1); } });
    buildNext('tri-r', true);
    S.status = h('span', { class: 'sr', role: 'status', 'aria-live': 'polite', 'data-role': 'auto-status' });
    var row = h('div', { class: 'prow main' });
    if (!S.readOnly) {
      row.appendChild(h('button', { type: 'button', text: MX.t('撤銷'), 'data-act': 'undo', onclick: undo }));
      if (S.cfg.mode === 'recall') row.appendChild(h('button', { type: 'button', text: MX.t('提示'), 'data-act': 'hint', onclick: hint }));
    }
    row.appendChild(S.btnPrev);
    row.appendChild(S.btnNext);
    bar.appendChild(row);
    bar.appendChild(S.status);
  }
  // the characters around the current one, in sequence (reading) order, left to right whatever the writing direction; 默 hides the current and the following ones
  function fillCtx() {
    var cur = S.pages[S.pageIdx][0], n = S.cells.length, i, c, masked, b, key = cur + ' ' + n + ' ' + S.cfg.mode;
    for (i = Math.max(0, cur - 3); i <= Math.min(n - 1, cur + 3); i++) key += ' ' + S.cells[i].ch + (S.cells[i].sec !== S.cells[cur].sec ? '*' : '');
    if (S.ctx.getAttribute('data-key') === key) return;
    S.ctx.setAttribute('data-key', key);
    S.ctx.innerHTML = '';
    for (i = Math.max(0, cur - 3); i <= Math.min(n - 1, cur + 3); i++) {
      c = S.cells[i]; masked = S.cfg.mode === 'recall' && i >= cur;
      b = h('button', { type: 'button', class: 'cx' + (i === cur ? ' cur' : '') + (c.sec !== S.cells[cur].sec ? ' other' : ''), 'data-idx': i, 'data-cur': i === cur ? '1' : null,
        'aria-current': i === cur ? 'true' : null, 'aria-label': masked ? MX.t('第 {n} 字（尚未顯示）', { n: i + 1 }) : MX.t('跳到第 {n} 字 {ch}', { n: i + 1, ch: c.ch }), onclick: (function (k) { return function () { go(pageOf(k)); }; })(i) }, [h('span', { class: 'ch', text: masked ? '○' : c.ch })]);
      S.ctx.appendChild(b);
    }
  }
  // ---- the next button (the same in every layout) is a state machine (data-state): next = go on; gaps = on the last page with cells still empty (tap: the first of them); finish = on the last
  // page, every cell written (tap: complete(), the only way a copy is ever completed); done = on the last page of a completed copy (tap: 圓滿完成).
  function nextState() {
    var c = S.copy;
    if (S.readOnly || S.pageIdx < S.pages.length - 1) return 'next';
    if (c.completedAt) return 'done';
    return c.total > 0 && c.filled >= c.total ? 'finish' : 'gaps';
  }
  function nextWord(state) {
    if (state === 'gaps') return MX.t('還有 {n} 字', { n: S.copy.total - S.copy.filled });
    if (state === 'finish') return MX.I18n.isEn() ? MX.t('完成這一遍') : MX.t('完成');       // (完成 alone is the sheets' "Done")
    if (state === 'done') return MX.t('已完成');
    return S.phone ? MX.t('下一字') : (MX.I18n.isEn() ? MX.t('下一字') : MX.t('下一頁'));       // the English bar uses the short word
  }
  function buildNext(icon, iconRight) {
    S.nextLabel = h('span', { class: 'lbl' });
    var ico = MX.icon(icon, 18);
    S.btnNext = h('button', { type: 'button', class: 'withico nx', 'data-act': 'next', onclick: nextTap }, iconRight ? [S.nextLabel, ico] : [ico, S.nextLabel]);
    S.btnNext.addEventListener('pointerdown', function () { if (S) S.nextDown = performance.now(); });
    return S.btnNext;
  }
  // the bars are written only where a value changed: after a stroke an e-ink screen must not refresh them for nothing
  function setAttr(el, name, v) { v = String(v); if (el.getAttribute(name) !== v) el.setAttribute(name, v); }
  function setText(el, v) { if (el.textContent !== v) el.textContent = v; }
  function setOff(el, off) { if (el.disabled !== off) el.disabled = off; }
  // 完成 takes the place of 下一頁 under the finger: it answers only a press that began FINISH_WAIT after it appeared (an earlier one starts the wait again, but never
  // beyond FINISH_MAX after it appeared, so that impatient taps do end it)
  var FINISH_WAIT = 700, FINISH_MAX = 1500;
  function syncNext() {
    var st = nextState(), b = S.btnNext;
    if (st === 'finish' && b.getAttribute('data-state') !== 'finish') S.finishAt = S.finishShown = performance.now();
    setOff(b, !!S.readOnly && S.pageIdx >= S.pages.length - 1);
    setAttr(b, 'data-state', st);
    setAttr(b, 'data-act', st === 'finish' ? 'finish' : (st === 'done' ? 'finished' : 'next'));
    S.nextWord = nextWord(st);
    if (!S.pend) setText(S.nextLabel, S.nextWord);
  }
  function firstEmpty() {
    for (var i = 0; i < S.cells.length; i++) if (isEmpty(i)) return i;
    return -1;
  }
  function nextTap(e) {
    if (!S) return;
    var began = e && e.detail && S.nextDown ? S.nextDown : performance.now();       // the keyboard has no press of its own
    hideNext();
    var st = nextState(), i;
    if (st === 'next') goRel(1);
    else if (st === 'gaps') {
      i = firstEmpty();
      if (i < 0) return;
      if (S.slotOf[i] !== undefined) MX.toast(S.phone ? MX.t('這個字還沒有字跡') : MX.t('這一頁還有空格'));
      else go(pageOf(i));
    } else if (st === 'finish') {
      var early = began - S.finishAt < (window.__MX_FINISH_MS === undefined ? FINISH_WAIT : window.__MX_FINISH_MS);       // (the older tests press at once)
      if (early && began - S.finishShown < FINISH_MAX) S.finishAt = performance.now();
      else if (S.active === null) complete();
    }
    else MX.nav.go(MX.Screens.hash('done', S.copy.id));
  }
  // ---- the pending auto-advance: LCD = the button fills over the delay (a black copy of its content is uncovered by CSS); 電子紙 = static text on the button ("1.5 秒後下一字").
  // The button keeps its size either way (flex-basis 0, fixed height), so nothing moves.
  function showPending(ms, kind) {
    if (!S || !S.phone || !S.btnNext) return;
    var word = MX.t('下一字'), sec = secText(ms);
    S.pend = { ms: ms, kind: kind };
    S.status.textContent = MX.t('{sec} 秒後{word}', { sec: sec, word: word });
    if (staticPending()) {
      S.btnNext.setAttribute('data-pending', 'static');
      S.nextLabel.textContent = '';
      S.nextLabel.appendChild(h('span', { class: 'l1', text: MX.t('{sec} 秒後', { sec: sec }) }));
      S.nextLabel.appendChild(h('span', { class: 'l2', text: word }));
    } else {
      S.btnNext.setAttribute('data-pending', 'fill');
      S.btnNext.appendChild(h('i', { class: 'afill', 'data-role': 'auto-progress', 'aria-hidden': 'true', style: 'animation-duration:' + ms + 'ms' }, [h('span', { class: 'lbl', text: word }), MX.icon('tri-r', 18)]));
    }
  }
  function clearPending() {
    if (!S || !S.pend) return;
    S.pend = null;
    if (S.btnNext) {
      S.btnNext.removeAttribute('data-pending');
      var f = S.btnNext.querySelector('.afill');
      if (f) S.btnNext.removeChild(f);
      S.nextLabel.textContent = S.nextWord;
    }
    if (S.status) S.status.textContent = '';
  }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* not available (iOS Safari) */ } }
  // ---- 介面字大小 on the writing screen: the page (cells, page breaks, canvas) is the same at every size, so the bars keep their height. Their text takes the largest size up to the chosen one
  // at which nothing in them spills, is cut or makes them taller than at 標準 (the value is --ts on the bar itself). A group is fitted as one; the next button and the phone's title
  // (and each button of a tablet's side column) on their own.
  function spills(e) {
    if (e.scrollWidth > e.clientWidth + 1) return true;
    var r = e.getBoundingClientRect(), g = document.createRange();
    g.selectNodeContents(e);
    return Array.prototype.some.call(g.getClientRects(), function (t) { return t.width > 0 && (t.left < r.left - 1 || t.right > r.right + 1 || t.top < r.top - 3 || t.bottom > r.bottom + 3); });
  }
  function barState(box, skip) {
    var r = box.getBoundingClientRect(), parts = [box].concat(Array.prototype.slice.call(box.querySelectorAll('button,.ctr,.ptitle,.al')));
    return { h: box.offsetHeight, sh: box.scrollHeight, bad: parts.map(function (e) {
      if (e.classList.contains('cx') || (skip && e.classList.contains(skip))) return false;
      var b = e.getBoundingClientRect();
      return (e !== box && b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) || (e !== box && spills(e)) || (e === box && e.scrollWidth > e.clientWidth + 1);
    }) };
  }
  function fitOne(el, box, scale, skip) {
    el.style.setProperty('--ts', '1');
    var base = barState(box, skip), s, now;
    for (s = scale; s > 1.001; s = Math.round((s - 0.05) * 100) / 100) {
      el.style.setProperty('--ts', String(s));
      now = barState(box, skip);
      if (now.h <= base.h && now.sh <= Math.max(base.sh, box.clientHeight) && now.bad.every(function (x, i) { return !x || base.bad[i]; })) return s;
    }
    el.style.setProperty('--ts', '1');
    return 1;
  }
  // one fit serves the whole copy: it is made with the longest the counter, the 自動 pill and each word of the next button can get, and the smallest size wins
  function fitBars(force) {
    if (!S || !S.bar) return;
    var scale = MX.textScale();
    if (scale === 1) return;       // (the size is changed in 設定: the bars are built anew afterwards)
    var key = [window.innerWidth, window.innerHeight, scale, S.root.className].join('|');
    if (!force && S.fitKey === key) return;
    S.fitKey = key;
    var held = [], hold = function (el, text) { if (!el) return; held.push([el, Array.prototype.slice.call(el.childNodes)]); el.textContent = text; };
    var n = String(S.cells.length).replace(/./g, '8');
    hold(S.counter, n + ' / ' + n);
    hold(S.pill && S.pill.firstChild, MX.t('自動 {state}', { state: MX.t('關') }));
    hold(S.nextLabel, '');
    var words = S.readOnly ? [nextWord('next')] : [nextWord('next'), nextWord('finish'), nextWord('done'), MX.t('還有 {n} 字', { n: S.cells.length })];
    var state = S.btnNext.getAttribute('data-state'), states = S.readOnly ? ['next'] : ['next', 'finish', 'done', 'gaps'];
    var side = !S.phone && S.root.className.indexOf('land') >= 0, bars = S.phone ? [S.top, S.bar] : [S.bar], least = [];
    words.forEach(function (word, w) {
      S.nextLabel.textContent = word;
      S.btnNext.setAttribute('data-state', states[w]);
      var i = 0, keep = function (e, s) { least[i] = { e: e, s: w ? Math.min(least[i].s, s) : s }; i++; };
      bars.forEach(function (bar) {
        var own = Array.prototype.slice.call(bar.querySelectorAll(side ? 'button,.ctr' : '.nx,.ptitle'));
        bar.style.removeProperty('--ts');
        own.forEach(function (e) { e.style.setProperty('--ts', '1'); });
        if (side) { own.forEach(function (e) { keep(e, fitOne(e, bar, scale)); }); return; }
        bar.style.setProperty('--ts', '1');       // the bar as at 標準
        var title = own.filter(function (e) { return e.classList.contains('ptitle'); })[0];
        var group = fitOne(bar, bar, scale, title && spills(title) ? 'ptitle' : null);       // a title that is cut at 標準 too does not hold the buttons back
        keep(bar, group);
        own.forEach(function (e) { keep(e, fitOne(e, bar, e.classList.contains('nx') ? scale : group)); });
      });
    });
    least.forEach(function (x) { x.e.style.setProperty('--ts', String(x.s)); });
    S.btnNext.setAttribute('data-state', state);
    held.forEach(function (x) { x[0].textContent = ''; x[1].forEach(function (c) { x[0].appendChild(c); }); });
  }
  function buildBar() {
    if (S.phone) { buildPhoneBar(); return; }
    var land = S.root.className.indexOf('land') >= 0;
    var vert = S.cfg.dir === 'v';
    var bar = S.bar;
    bar.innerHTML = '';
    function btn(label, act, fn) { return h('button', { type: 'button', text: label, 'data-act': act, onclick: fn }); }
    // 返回 first (top left of the bar; never at the bottom edge), then the page buttons. Arrows are inline SVG (the UI font has no ◀ ▶).
    bar.appendChild(btn(MX.t('返回'), 'back', function () { flush(); MX.nav.back(MX.Screens.backFor(S.copy.textId)); }));
    S.btnPrev = MX.btn({ label: MX.I18n.isEn() ? MX.t('上一字') : MX.t('上一頁'), aria: MX.t('上一頁'), act: 'prev', onclick: function () { goRel(-1); }, iconSize: 18,
      icon: land ? 'tri-u' : (vert ? 'tri-r' : 'tri-l'), iconRight: !land && vert });
    buildNext(land ? 'tri-d' : (vert ? 'tri-l' : 'tri-r'), !land && !vert);
    S.counter = h('div', { class: 'ctr', 'data-role': 'counter' });
    var first, second;
    if (!land && vert) { first = S.btnNext; second = S.btnPrev; } else { first = S.btnPrev; second = S.btnNext; }
    bar.appendChild(first); bar.appendChild(S.counter); bar.appendChild(second);
    if (S.readOnly) {
      bar.appendChild(btn(MX.t('筆順'), 'stroke', strokeButton));
      bar.appendChild(btn(MX.t('儲存／分享'), 'export', openExport));
      return;
    }
    bar.appendChild(btn(MX.t('撤銷'), 'undo', undo));
    if (S.cfg.mode === 'recall') bar.appendChild(btn(MX.t('提示'), 'hint', hint));
    bar.appendChild(btn(MX.t('筆順'), 'stroke', strokeButton));
    if (settings().screenType === 'eink' && S.cfg.mode !== 'recall') bar.appendChild(btn(MX.t('刷新'), 'refresh', function () { refresh(); }));
    bar.appendChild(btn(MX.t('更多'), 'settings', openMore));
  }
  function openNotes() {
    if (!S) return;
    flush();
    MX.nav.go(MX.Screens.hash('notes', S.copy.textId, Model.sid(S.copy), 'copy=' + S.copy.id));
  }
  // 對照模式: a strip beside (landscape) / below (portrait, above the edge margin) the stage with the 要旨 and glossary of this section. It exists only when the setting is on
  // and the section has notes; the stage gets what is left (the cells are laid out in the stage only).
  function syncStrip() {
    var want = !S.phone && !!(settings().sideNotes && MX.Library.hasNotes(S.copy.textId, Model.sid(S.copy)));
    if (!want) {
      if (S.pnotes) { if (S.pnotes.parentNode) S.pnotes.parentNode.removeChild(S.pnotes); S.pnotes = null; S.nsec = null; }
      return;
    }
    if (!S.pnotes) {
      S.pnotes = h('div', { class: 'pnotes', 'data-role': 'notes-strip' });
      S.root.appendChild(S.pnotes);
      var box = S.pnotes;
      MX.Notes.load(S.copy.textId, Model.sid(S.copy)).then(function (n) {
        if (!S || S.pnotes !== box) return;
        S.nsec = n || false;
        fillStrip();
      }).catch(function (e) { MX.err(e); if (S && S.pnotes === box) { S.nsec = false; fillStrip(); } });
    }
    if (S.nsec !== undefined && S.nsec !== null) fillStrip();
  }
  function fillStrip() {
    if (!S || !S.pnotes) return;
    MX.Notes.fillStrip(S.pnotes, S.nsec || null, S.cfg.script === 'simp' ? 'simp' : 'trad', openNotes);
  }

  // ---- 白話 beside the text (js/bai.js). A band between the toolbar and the writing page (portrait: on top, 14 - 18 % of the height; landscape: on the left, 20 - 24 % of the width;
  // phone 16 - 20 %) while the setting is on (device-local baiSide:v1) and the text has 白話. The cell size the user chose is kept: the page loses rows (portrait) or columns (landscape),
  // never below one line. The band is HTML text outside the canvases (never in an export, a print or a PDF); it is filled when the page is drawn and when the writer moves into another
  // sentence (after pen-up), never while the pen moves.
  // Sentence numbers: the sentences that START on a page are numbered 1, 2, 3 ... on that page (small numbers). The number is drawn in the top right corner of the sentence's first cell
  // (the 臨 model character takes the top left, the punctuation the bottom right) by a span of the layer `.bmarks` between the template canvas and the ink canvas, and leads the
  // sentence in the band. A sentence that comes over from the previous page is marked on its first cell of this page and its band entry leads with "…n", n = the number it had on the page it started on. The layer is
  // built when the page is drawn; when the writer moves on only the class of two spans changes. Never the template canvas, never the pen path.
  function syncBai() {
    var want = !S.baiFail && MX.Bai.on() && MX.Bai.has(S.copy.textId);
    if (!want) {
      if (S.bai) { [S.bai.el, S.bai.lay].forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); }); S.bai = null; }
      return;
    }
    S.root.className += ' bai';
    if (S.bai) return;
    var el = h('div', { class: 'pbai', 'data-role': 'bai-band', role: 'region', 'aria-label': MX.t('白話'), style: 'font-family:' + Draw.uiFam(S.cfg.script) });
    var b = S.bai = { el: el, segs: null, list: [], cur: -2, from: 0, off: 0, lang: '', fills: 0, lay: h('div', { class: 'bmarks', 'aria-hidden': 'true', 'data-role': 'bai-marks', style: 'font-family:' + Draw.uiFam(S.cfg.script) }), mtk: -1, nums: null, numsFor: null };
    S.root.insertBefore(el, S.stage);
    S.stage.insertBefore(b.lay, S.ink);       // between the template canvas and the ink canvas
    // the sentences are measured to see what fits: again once the font chunks of their characters have loaded
    if (document.fonts && document.fonts.addEventListener) on(document.fonts, 'loadingdone', function () { clearTimeout(S.timers.baifont); S.timers.baifont = setTimeout(function () { fillBai(false, true); }, 30); });
    MX.Library.getSectionBai(S.copy.textId, Model.sid(S.copy)).then(function (segs) {
      if (!S || S.bai !== b) return;
      if (!segs || !segs.length) { baiGone(); return; }
      b.segs = segs;
      fillBai(true);
    }).catch(function (e) { MX.err(e); if (S && S.bai === b) baiGone(); });
  }
  function baiGone() { S.baiFail = true; S.copy.pos = stayPos(); layout(); }       // the sentences cannot be loaded: no band
  // the cell to stay on when the page grid changes: the cell written last when it is on this page, else the first cell of the page
  function stayPos() {
    return S.focus >= 0 && S.slotOf[S.focus] !== undefined ? S.focus : firstIdx(S.pages[S.pageIdx]);
  }
  // The band's size and the lines it costs. g0 = the grid of the stage without the band: its cell size is kept, the band takes what is left after as many lines as still fit
  // (at least one; then the cell shrinks). Share of the view [aimed at, at most when the page has room to spare anyway]: portrait 14 % / 18 % of the height, landscape 20 % / 24 % of
  // the width, phone 16 % / 20 % (the landscape phone column not under 140 px).
  var BAI_FRAC = { port: [0.14, 0.18], land: [0.20, 0.24], phone: [0.16, 0.20] };
  function baiSpan(land) {
    var P = land ? S.root.clientWidth : S.root.clientHeight, f = BAI_FRAC[S.phone ? 'phone' : (land ? 'land' : 'port')];
    return { B: Math.max(Math.round(P * f[0]), S.phone && land ? 140 : 0), Bmax: Math.round(P * f[1]) };
  }
  function planBai(g0, W, H, land) {
    var sp = baiSpan(land), B = sp.B, Bmax = Math.max(sp.Bmax, B);
    var ext = land ? W : H, ins = land ? S.inset.l + S.inset.r : S.inset.t + S.inset.b, avail = ext - ins, c0 = g0.cell, lines0 = land ? g0.cols : g0.rows;
    var lines = Math.max(1, Math.min(lines0, Math.floor((avail - B) / c0))), left = avail - lines * c0;
    var px = left >= B ? Math.min(left, Bmax) : Math.min(B, Math.round(avail * 0.45));
    var opts = { portrait: g0.portrait, cell: c0 };
    opts[land ? 'cols' : 'rows'] = lines;
    return { px: px, opts: opts, lines: lines };
  }
  // the phone has one cell on the stage: the band takes what the cell leaves along the axis of the band, else the cell gets smaller
  function planBaiOne(g0, W, H, land) {
    var sp = baiSpan(land), ext = land ? W : H, left = ext - g0.cell - 16;
    return { px: left >= sp.B ? Math.min(left, Math.max(sp.Bmax, sp.B)) : Math.min(sp.B, Math.round(ext * 0.45)) };
  }
  // the sentence being written: the one holding the cell the writer is at; while that is a title cell (it has no sentence) the first sentence of the page's body
  function curSeg() {
    var b = S.bai, pg = S.pages[S.pageIdx], c = MX.Bai.markCell(pg, S.focus, function (i) { return !isEmpty(i); }), i;
    if (c >= 0 && S.cells[c].sec === 'title') {
      c = -1;
      for (i = 0; i < pg.length; i++) if (pg[i] >= 0 && S.cells[pg[i]].sec === 'body') { c = pg[i]; break; }
    }
    return c >= 0 && S.cells[c].sec === 'body' ? MX.Bai.segOf(b.segs, +S.cells[c].key) : -1;
  }
  // The numbers of the sentences: { sentence index: { page: the page it starts on, n: its number there } }, from the pages of this layout (built once per layout)
  function baiNums() {
    var b = S.bai;
    if (b.numsFor === S.pages) return b.nums;
    var nums = {};
    S.pages.forEach(function (pg, pi) {
      var n = 0;
      pg.forEach(function (idx) {
        var c = idx >= 0 ? S.cells[idx] : null, k, si;
        if (!c || c.sec !== 'body') return;
        k = +c.key; si = MX.Bai.segOf(b.segs, k);
        if (si >= 0 && b.segs[si].start === k) nums[si] = { page: pi, n: ++n };
      });
    });
    b.nums = nums; b.numsFor = S.pages;
    return nums;
  }
  // what leads a sentence in the band: its number, "…n" when it started on an earlier page, '' when it has none
  function baiLabel(si) {
    var m = baiNums()[si];
    return m ? (m.page < S.pageIdx ? '\u2026' : '') + m.n : '';
  }
  // The markers on the grid: one for every sentence of the page, on its first cell on this page (the top right corner), the same label as its band entry ("…n" when it came over from
  // the previous page). Built when the page is drawn (b.mtk = the draw they belong to), later only the current one changes class.
  function baiMarks() {
    var b = S.bai, lay = b.lay, g = S.g, sz = Math.max(10, Math.round(g.cell * 0.13)), kids, i, on;
    if (b.mtk !== S.token) {
      var seen = {};
      lay.innerHTML = '';
      lay.style.setProperty('--mk', (g.single ? Math.min(sz, 16) : sz) + 'px');
      S.pages[S.pageIdx].forEach(function (idx, s) {
        var c = idx >= 0 ? S.cells[idx] : null, si = c && c.sec === 'body' ? MX.Bai.segOf(b.segs, +c.key) : -1, o, t;
        if (si < 0 || seen[si] || !(t = baiLabel(si))) return;
        seen[si] = 1;
        o = slotOrigin(s);
        lay.appendChild(h('span', { class: 'bmk', 'data-seg': si, 'data-cont': t.charAt(0) === '\u2026' ? '1' : null, text: t, style: 'top:' + (o.y + 2) + 'px;right:' + (g.W - o.x - g.cell + 2) + 'px' }));
      });
      b.mtk = S.token;
    }
    kids = lay.children;
    for (i = 0; i < kids.length; i++) {
      on = +kids[i].getAttribute('data-seg') === b.cur;
      if (kids[i].classList.contains('cur') !== on) kids[i].classList.toggle('cur', on);
    }
  }
  function fillBai(reset, remeasure) {
    var b = S && S.bai;
    if (!b || !b.segs) return;
    b.lang = MX.Bai.lang(S.copy.textId, S.cfg.script === 'simp' ? 'simp' : 'trad');
    b.list = MX.Bai.pageSegs(b.segs, S.cells, S.pages[S.pageIdx]);
    b.cur = curSeg();
    if (reset) { b.from = Math.max(0, b.list.indexOf(b.cur)); b.off = 0; }       // too long for the band: from the sentence being written on
    var r = MX.Bai.fill(b.el, { segs: b.segs, list: b.list, cur: b.cur, from: b.from, off: b.off, lang: b.lang, label: baiLabel, onMore: function (f, off) { b.from = f; b.off = off; fillBai(false); } });
    b.from = r.from; b.off = r.off;
    baiMarks();
    if (!remeasure) b.fills++;       // (a redraw only to measure again after a font load is not counted: tests count the draws the writer causes)
    b.el.setAttribute('data-lang', b.lang);
  }
  // after a stroke, an undo, a clear: only when the writer is now in another sentence is the band drawn again (after the stroke has been painted; never on pen move)
  function scheduleBai() {
    if (!S || !S.bai) return;
    clearTimeout(S.timers.bai);
    S.timers.bai = setTimeout(function () {
      if (S && S.bai && S.bai.segs && curSeg() !== S.bai.cur) fillBai(true);
    }, 0);
  }
  // a band that is a short row (portrait, under 240 px) gets the compact 更多 row: 44 px instead of 56 (css .pbai.compact)
  function baiCompact(el, land, px) { el.classList.toggle('compact', !land && px < 240); }
  
  function layout() {
    if (!S) return;
    if (S.phone !== MX.Device.isPhone()) {      // the layout mode flipped (版面 setting, window resized across 520 px): rebuild the view in the other layout
      var cur = S;
      P.rememberPos();
      setTimeout(function () { if (S === cur) MX.route(); }, 0);
      return;
    }
    var land = window.innerWidth >= window.innerHeight;
    S.root.className = 'practice ' + (land ? 'land' : 'port') + (S.phone ? ' phone' : '');
    buildBar();
    S.fitKey = null;
    fitBars();
    if (MX.textScale() > 1 && document.fonts && document.fonts.status === 'loading') { var was = S; document.fonts.ready.then(function () { if (S === was) fitBars(true); }); }       // the widths change with the font
    syncStrip();
    syncBai();
    var bai = S.bai ? S.bai.el : null;
    if (bai) bai.style.display = 'none';       // the stage is measured without the band first (its cell size is kept)
    var r = S.stage.getBoundingClientRect();
    var W = Math.floor(r.width), H = Math.floor(r.height);
    if (W < 40 || H < 40) { if (bai) bai.style.display = ''; return; }
    // keep every cell clear of the screen-edge dead zone (pen digitizer / system gestures): margins only where the stage touches the viewport edge
    var vw = window.innerWidth, vh = window.innerHeight;
    if (S.phone) {
      S.inset = { l: 0, t: 0, r: 0, b: 0 };
      if (bai) {
        var one = planBaiOne(Layout.gridOne(W, H, S.cfg, S.inset, 8), W, H, land);
        bai.style.display = ''; bai.style.width = land ? one.px + 'px' : ''; bai.style.height = land ? '' : one.px + 'px';       // a column left of the page (landscape) / a row under the head (portrait)
        baiCompact(bai, land, one.px);
        r = S.stage.getBoundingClientRect();
        W = Math.floor(r.width); H = Math.floor(r.height);
      }
      S.g = Layout.gridOne(W, H, S.cfg, S.inset, 8);      // one cell, as big as the stage allows
    } else {
      S.inset = Layout.insets(settings(), vw, vh, { left: r.left < 2, top: r.top < 2, right: r.right > vw - 2, bottom: r.bottom > vh - 2 });
      S.g = Layout.grid(W, H, S.cfg, S.inset);
      if (bai) {
        var plan = planBai(S.g, W, H, land);
        bai.style.display = ''; bai.style.width = land ? plan.px + 'px' : ''; bai.style.height = land ? '' : plan.px + 'px';
        baiCompact(bai, land, plan.px);
        r = S.stage.getBoundingClientRect();
        W = Math.floor(r.width); H = Math.floor(r.height);
        S.g = Layout.grid(W, H, S.cfg, S.inset, plan.opts);
      }
    }
    S.pages = Layout.paginate(S.cells, S.g);
    // Both canvases use the real device pixel ratio (up to 3; 2.625 on the iReader) so one canvas pixel is one screen pixel: the 1-device-pixel
    // dots of the grid stay black (resampling would turn them grey and a fast e-ink mode would drop them) and ink edges are not blurred by a
    // 1.31x upscale. Performance mode renders at 1x. The ink transform uses the exact canvas/CSS ratio (Math.round of W * dpr is not exact).
    S.dpr = S.bdpr = Math.min(window.devicePixelRatio || 1, settings().perf ? 1 : 3);
    [S.bg, S.ink].forEach(function (c) {
      c.style.width = W + 'px'; c.style.height = H + 'px';
      c.width = Math.round(W * S.dpr); c.height = Math.round(H * S.dpr);
    });
    S.kx = S.ink.width / W; S.ky = S.ink.height / H;
    S.bgx.setTransform(S.bdpr, 0, 0, S.bdpr, 0, 0);
    S.inkx.setTransform(S.kx, 0, 0, S.ky, 0, 0);
    S.pageIdx = pageOf(S.copy.pos || 0);
    S.vp = viewport();
    renderPage();
  }

  function slotOrigin(s) {
    var cr = Layout.slotToColRow(S.g, s);
    return { x: S.g.ox + cr.col * S.g.cell, y: S.g.oy + cr.row * S.g.cell, col: cr.col, row: cr.row };
  }
  function drawBg(withTpl) {
    var g = S.g, page = S.pages[S.pageIdx], st = settings();
    S.bgx.clearRect(0, 0, g.W, g.H);
    var color = Draw.TONE[st.tplTone] || Draw.TONE.mid, gr = Draw.gridOf(S.cfg);
    for (var s = 0; s < page.length; s++) {
      var idx = page[s];
      if (idx < 0) continue;
      var o = slotOrigin(s);
      Draw.cell(S.bgx, o.x, o.y, g.cell, S.cells[idx], {
        box: gr.box, guide: gr.guide, gstyle: gr.style, look: st.gridLook, density: st.gridDensity, dpr: S.bdpr, tplScale: Draw.tplScale(st.tplSize), font: st.tplFont,
        mode: S.cfg.mode, script: S.cfg.script, tplStyle: st.tplStyle, tplColor: color,
        punct: S.cfg.punct === 'show', tpl: withTpl && (S.cfg.mode === 'trace' || idx === S.hint)
      });
    }
  }
  function renderPage() {
    S.token++;
    var tk = S.token, page = S.pages[S.pageIdx];
    S.hint = -1;
    S.slotOf = {};
    page.forEach(function (idx, s) { if (idx >= 0) S.slotOf[idx] = s; });
    hideNext();
    drawBg(false);
    // the fonts are unicode-range chunks: what has to be loaded depends on the characters of this page
    var chars = page.map(function (i) { return i >= 0 ? S.cells[i].ch + S.cells[i].punct : ''; }).join(''), all = !!S.text.custom;
    if (Draw.fontsLoaded(S.cfg.script, settings().tplFont, chars, all)) drawBg(true);
    else Draw.fontsReady(S.cfg.script, chars, settings().tplFont, all).then(function () { if (S && tk === S.token) drawBg(true); });
    redrawInk();
    updateUi();
    fillBai(true);
    S.root.setAttribute('data-page', S.pageIdx);
  }
  function redrawInk() {
    var g = S.g, ctx = S.inkx, style = inkStyle();
    stats.full++;
    ctx.clearRect(0, 0, g.W, g.H);
    var page = S.pages[S.pageIdx];
    for (var s = 0; s < page.length; s++) {
      var idx = page[s];
      if (idx < 0) continue;
      var strokes = S.copy.ink[KY(idx)];
      if (!strokes) continue;
      var o = slotOrigin(s);
      for (var i = 0; i < strokes.length; i++) Ink.paintStroke(ctx, strokes[i], o.x, o.y, g.cell / 1000, style, '#000', { px: S.kx });
    }
  }
  function updateUi() {
    setText(S.counter, (S.pageIdx + 1) + ' / ' + S.pages.length);
    setOff(S.btnPrev, S.pageIdx <= 0);
    syncNext();
    if (S.phone) {
      setAttr(S.progBar, 'aria-valuemax', S.pages.length); setAttr(S.progBar, 'aria-valuenow', S.pageIdx + 1); setAttr(S.progBar, 'aria-valuetext', S.counter.textContent);
      var w = (100 * (S.pageIdx + 1) / Math.max(1, S.pages.length)) + '%';
      if (S.progress.getAttribute('data-w') !== w) { S.progress.setAttribute('data-w', w); S.progress.style.width = w; }
      setAttr(S.root, 'data-cell', S.pages[S.pageIdx][0]);
      fillCtx();
    }
    fitBars();
  }

  // ------------------------------------------------------------------ navigation
  function go(i) {
    if (!S || S.active !== null) return;
    i = MX.clamp(i, 0, S.pages.length - 1);
    if (i === S.pageIdx) return;
    flush();
    S.pageIdx = i;
    S.copy.pos = firstIdx(S.pages[i]);
    Model.saveMeta(S.copy);
    renderPage();
  }
  function goRel(d) { if (S) go(S.pageIdx + d); }
  function onKey(e) {
    if (!S || MX.dialogOpen()) return;       // no writing shortcut (撤銷, page turn) works behind a dialog, sheet or full-screen page
    var k = e.key, c = e.keyCode, d = 0, vert = S.cfg.dir === 'v';
    if (k === 'Escape' && S.chooser) { closeChooser(); return; }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (k === 'z' || k === 'Z') && !S.readOnly && !(e.target.closest && e.target.closest('input,textarea'))) { e.preventDefault(); undo(); return; }      // ⌘Z / Ctrl+Z
    if (k === 'ArrowLeft') d = vert ? 1 : -1;
    else if (k === 'ArrowRight') d = vert ? -1 : 1;
    else if (k === 'PageDown' || k === 'AudioVolumeDown' || k === 'VolumeDown' || c === 25) d = 1;
    else if (k === 'PageUp' || k === 'AudioVolumeUp' || k === 'VolumeUp' || c === 24) d = -1;
    if (d) { e.preventDefault(); goRel(d); }
  }

  // ------------------------------------------------------------------ save
  function flush() {
    if (!S) return;
    clearTimeout(S.timers.save);
    Model.flush(S.copy);
  }
  function scheduleSave() {
    clearTimeout(S.timers.save);
    S.timers.save = setTimeout(flush, 600);
  }

  // ------------------------------------------------------------------ stroke order (筆順): finger double-tap on a cell, or the toolbar button
  function hitClient(cx, cy) {
    if (!S || !S.g) return -1;
    var r = S.ink.getBoundingClientRect();
    return hit(cx - r.left, cy - r.top);
  }
  // the double-tap exists only on the tablet layout, while the finger never inks (書寫工具 觸控筆, or 自動 there) and the setting 雙擊看筆順 is on (the phone layout has the 筆順 button)
  function tapEnabled() { return !!S && !S.phone && settings().strokeTap !== false && !fingerOk(); }
  // the popup steps through the whole reading order (S.cells: title, body, 落款), starting at idx
  function openStroke(idx) {
    if (!S || !S.cells[idx]) return;
    S.lastCell = idx;
    MX.StrokePop.open({ ch: S.cells[idx].ch, script: S.cfg.script, nav: { cells: S.cells, idx: idx } });
  }
  function isEmpty(i) { return !(S.copy.ink[KY(i)] || []).length; }
  // the toolbar button: the next character that is not written yet, starting at the current one (phone: the character on the screen; tablet: the cell touched last when it is on this
  // page, else the cell written last, else the first cell of the page). Everything written: the current one. A finger double-tap opens the tapped cell itself (openStroke).
  function strokeButton() {
    if (!S) return;
    var cur = S.phone ? S.pages[S.pageIdx][0]
      : (S.lastCell !== undefined && S.slotOf[S.lastCell] !== undefined ? S.lastCell : (S.focus >= 0 && S.slotOf[S.focus] !== undefined ? S.focus : firstIdx(S.pages[S.pageIdx]))), i;
    for (i = cur; i < S.cells.length; i++) if (isEmpty(i)) { openStroke(i); return; }
    openStroke(cur);
  }

  // ------------------------------------------------------------------ pointer input
  function hit(x, y) {
    if (S.phone) return S.pages[S.pageIdx][0];      // the whole stage is the one cell's writing area
    var g = S.g, col = Math.floor((x - g.ox) / g.cell), row = Math.floor((y - g.oy) / g.cell);
    if (col < 0 || row < 0 || col >= g.cols || row >= g.rows) return -1;
    var s = Layout.colRowToSlot(g, col, row);
    var idx = S.pages[S.pageIdx][s];
    return idx === undefined ? -1 : idx;
  }
  function tickTime(isDown) {
    var now = Date.now();
    if (S.tick) {
      var d = now - S.tick;
      if (isDown) S.copy.activeMs += Math.min(d, 8000); else if (d < 3000) S.copy.activeMs += d;
    }
    S.tick = now;
  }
  // ---- samples -> ink. The Sampler turns events (coalesced, de-duplicated, never predicted) into stored integer samples
  // [x, y, p, tx, ty, t]; the Ink.Builder of the stroke paints each new sample incrementally.
  function mapFor(st) {
    return function (ev) {
      var g = S.g;
      return [Math.round((ev.clientX - S.rect.left - st.cx) / g.cell * 1000), Math.round((ev.clientY - S.rect.top - st.cy) / g.cell * 1000)];
    };
  }
  function feed() {
    var st = S.stroke, pts = S.cap.pts, n = pts.length / 6, k;
    for (k = st.fed; k < n; k++) st.pen.add(pts[k * 6], pts[k * 6 + 1], pts[k * 6 + 2], pts[k * 6 + 3], pts[k * 6 + 4], pts[k * 6 + 5]);
    if (n > st.fed) { st.fed = n; st.pen.draw(); stats.paints++; }
  }
  // Does a finger (or a mouse standing in for one) ink? 書寫工具 (settings.inputMode, MX.Device.input): 手指 yes, 觸控筆 never (a pen still inks), 自動 = the phone layout yes, the tablet layout no.
  // A laptop (no touch screen) never meets a finger; in the phone layout (版面 手機) its mouse stands in for one (allowed()).
  function fingerOk() {
    return MX.Device.input(settings()).mode === 'touch';
  }
  function allowed(e) {
    if (e.pointerType === 'pen') return true;
    if (e.pointerType === 'mouse' && !S.phone && MX.Device.env().desktop) {       // desktop without touch or pen: the mouse writes (else the app is unusable); a one-time hint says a tablet or pen is best
      if (!settings().mouseTip) { settings().mouseTip = true; Model.saveSettings(); MX.toast(MX.t('用滑鼠也能書寫；用平板或手寫筆效果最好。'), 4000); }
      return true;
    }
    if (!fingerOk()) return false;
    if (Math.max(e.width || 0, e.height || 0) > (S.phone ? 120 : 45)) return false;   // big contact area = palm
    return Date.now() - S.lastPen > 1500;   // palm rejection while a pen is around
  }
  function onDown(e) {
    if (!S || S.readOnly || S.clearing) return;
    var isPen = e.pointerType === 'pen', trial = false;
    if (isPen) { penArrived(); hideNext(); }       // any pen contact, also beside the cells
    if (S.active !== null) {
      // phone, a second finger down with the first, before it has moved: perhaps a pinch or a slip, perhaps a palm landing beside a real stroke. The first goes on; when it is
      // lifted it is dropped only if the second (not a broad contact) travelled too, or neither wrote anything (finish).
      if (S.phone && e.pointerType === 'touch' && S.activeType === 'touch' && S.stroke && !S.stroke.other && e.timeStamp - S.downAt < 150 && S.stroke.moved < 10 &&
          Math.max(e.width || 0, e.height || 0) <= 60) { S.stroke.other = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; return; }
      // a new pointer while one is down: ignore (palm / second finger), unless the pen arrives or the old pointer went silent (lost pointerup). A touch NEVER cancels a pen stroke
      // (a pen held still for a moment is not "silent"; only a pen that has sent nothing for 8 s is treated as lost)
      if (!isPen && Date.now() - S.lastEv < (S.activeType === 'pen' ? 8000 : 1500)) return;
      finish(isPen);       // only a pen coming down takes a touch stroke away; one that merely went silent (held still, then a palm) is kept
    }
    flushCells();       // a name typed a moment ago: the cells are where they will be before the stroke is given to one
    if (!allowed(e)) {
      if (!trialAllowed(e)) { refusedTouch(e); return; }
      trial = true;
    }
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 5) return;
    S.rect = S.ink.getBoundingClientRect();
    var x = e.clientX - S.rect.left, y = e.clientY - S.rect.top;
    var idx = hit(x, y);
    if (idx < 0) return;
    e.preventDefault();
    S.active = e.pointerId;
    S.activeType = e.pointerType;
    S.lastEv = Date.now();
    try { S.ink.setPointerCapture(e.pointerId); } catch (x2) { /* synthetic pointer */ }
    hideNext();
    tickTime(true);
    if (S.hint >= 0) { S.hint = -1; drawBg(true); }
    S.focus = idx;
    if ((e.buttons & 32) || e.button === 5) {
      S.erasing = { items: [] };
      eraseAt(x, y);
      return;
    }
    var o = slotOrigin(S.slotOf[idx]);
    S.cap.reset();
    S.stroke = { idx: idx, cx: o.x, cy: o.y, fed: 0, style: inkStyle(), trial: trial, x0: e.clientX, y0: e.clientY, moved: 0 };
    S.downAt = e.timeStamp;
    // finger / mouse: no real pressure -> width from the writing speed (touch always; a mouse only in the phone layout, where it stands in for a finger)
    if (e.pointerType === 'touch' || e.pointerType === 'mouse') { var sty = S.stroke.style; S.cap.synth = function (n) { return Ink.rawFor(sty, n); }; }
    S.stroke.map = mapFor(S.stroke);
    S.stroke.pen = Ink.pen(S.inkx, o.x, o.y, S.g.cell / 1000, S.stroke.style, { px: S.kx });
    S.cap.take(e, S.stroke.map);
    feed();
  }
  function trackOther(e) {
    var o = S.stroke && S.stroke.other;
    if (o && e.pointerId === o.id) o.moved = Math.max(o.moved, Math.hypot(e.clientX - o.x, e.clientY - o.y));
  }
  function onMove(e) {
    if (!S) return;
    trackOther(e);
    if (S.promptFor && e.pointerId === S.promptFor.id && Math.hypot(e.clientX - S.promptFor.x, e.clientY - S.promptFor.y) > 10) { S.promptFor = null; countRefused(); }
    if (S.active === null || e.pointerId !== S.active) return;
    S.lastEv = Date.now();
    if (S.stroke) S.stroke.moved = Math.max(S.stroke.moved, Math.hypot(e.clientX - S.stroke.x0, e.clientY - S.stroke.y0));
    tickTime(false);
    var evs = Ink.Sampler.events(e), i;
    if (S.erasing) {
      for (i = 0; i < evs.length; i++) eraseAt(evs[i].clientX - S.rect.left, evs[i].clientY - S.rect.top);
      return;
    }
    if (S.cap.take(e, S.stroke.map)) feed();
  }
  function onUp(e) {
    if (S && e.type === 'pointerup') trackOther(e);
    if (S && S.promptFor && e.pointerId === S.promptFor.id) S.promptFor = null;
    if (!S || S.active === null || e.pointerId !== S.active) return;
    if (e.type === 'pointerup' && S.stroke) {
      S.stroke.moved = Math.max(S.stroke.moved, Math.hypot(e.clientX - S.stroke.x0, e.clientY - S.stroke.y0));
      tickTime(false);
      S.cap.end(e, S.stroke.map);       // the final position is always kept: pen-up flushes the stroke to where the pen really stopped
      feed();
      S.stroke.pen.end();               // ... and adds the 出鋒 tail (the only thing painted at pen-up; the region repaint below reproduces it exactly)
    }
    finish(false);
  }
  function finish(cancelled) {
    var wasErase = S.erasing, wasType = S.activeType;
    S.active = null; S.activeType = null;
    if (wasErase) {
      S.erasing = null;
      if (wasErase.items.length) { pushOp(signed({ k: 'del', items: wasErase.items })); scheduleSave(); afterChange(); }
      return;
    }
    var st = S.stroke;
    if (!st) return;
    S.stroke = null;
    var pts = S.cap.pts.slice();      // flat samples [x, y, p, tx, ty, t, ...] (absolute, integers)
    if (!pts.length) return;
    if (cancelled && wasType !== 'pen') { repaintRect(strokeRect(st, pts)); return; }   // a pen took over from a touch/palm stroke: drop it
    if (st.other && (st.other.moved >= 24 || st.moved < 10)) { repaintRect(strokeRect(st, pts)); return; }       // two fingers: a pinch or a two-finger tap, not writing
    if (st.trial && st.moved < 10) { repaintRect(strokeRect(st, pts)); return; }        // a trial finger that did not move: a tap, perhaps the first of the double tap for 筆順
    var arr = S.copy.ink[KY(st.idx)] || (S.copy.ink[KY(st.idx)] = []);
    arr.push(pts);
    var key = String(KY(st.idx));
    // pen-up polish: re-render just this stroke's bounding box from the stored samples (clean taper, full-lookahead smoothing); never the page
    repaintRect(strokeRect(st, pts));
    // learn the pen's pressure floor and working range (settings.pressFloor / pressLo / pressHi) only now: the stroke on screen was drawn with the old values,
    // so the repaint above gives the same pixels (a later full redraw uses the updated range)
    if (wasType === 'pen' && S.cap.pressureSeen && settings().pressure !== 'off' && pts.length >= 24 && Ink.learn(settings(), S.cap.minP, pts)) Model.saveSettings();
    var op = { k: 'add', key: KY(st.idx), stroke: pts };
    pushOp(op);
    dirty(st.idx);
    scheduleSave();
    afterChange();
    // written is written: the first stroke fixes this copy's pen, the first one in a 落款 cell its signature (the 迴向給 cells s500.. have copy.ded). The save
    // already scheduled stores them, ink first.
    Model.freezePen(S.copy);
    if (key.charAt(0) === 's' && +key.slice(1) < MX.Closing.DED_KEY) Model.freezeSig(S.copy);
    if (st.trial && !penKnown()) { hideNext(); showBanner(true); return; }
    armNext();
  }
  // ---- region repaint: clear a rectangle of the ink canvas and repaint the strokes that reach into it (no full-page redraw)
  function strokeRect(st, pts) {
    return Ink.bounds(pts, st.cx, st.cy, S.g.cell / 1000, inkStyle(), S.kx);
  }
  function repaintRect(rect) {
    var g = S.g, page = S.pages[S.pageIdx], items = [], s, idx, strokes, i, o;
    for (s = 0; s < page.length; s++) {
      idx = page[s];
      if (idx < 0) continue;
      strokes = S.copy.ink[KY(idx)];
      if (!strokes || !strokes.length) continue;
      o = slotOrigin(s);
      if (o.x + g.cell * 1.4 < rect.x0 || o.x - g.cell * 0.4 > rect.x1 || o.y + g.cell * 1.4 < rect.y0 || o.y - g.cell * 0.4 > rect.y1) continue;
      for (i = 0; i < strokes.length; i++) items.push({ st: strokes[i], ox: o.x, oy: o.y, sc: g.cell / 1000 });
    }
    stats.region++;
    return Ink.repaintRegion(S.inkx, S.kx, S.ky, rect, items, inkStyle(), S.kx);
  }
  function pushOp(op) { S.ops.push(op); if (S.ops.length > 400) S.ops.shift(); }
  // after the ink changed: counts, the 白話 mark, the next button. Nothing here completes a copy (only the 完成 button does).
  function afterChange() {
    var before = S.copy.filled;
    Model.recount(S.copy, S.cells);
    scheduleBai();
    updateUi();
    var c = S.copy;
    if (!c.completedAt && !S.allToast && c.total > 0 && c.filled >= c.total && before < c.total && S.pageIdx < S.pages.length - 1) {
      S.allToast = true;
      MX.toast(MX.t('全部寫好了，到最後一頁按「完成」。'), 4000);
    }
  }

  // ------------------------------------------------------------------ erasing
  function strokeHit(pts, ox, oy, sc, x, y, r) {
    var n = pts.length / 6, i;
    var px = ox + pts[0] * sc, py = oy + pts[1] * sc;
    if (n === 1) return Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)) <= r;
    for (i = 1; i < n; i++) {
      var qx = ox + pts[i * 6] * sc, qy = oy + pts[i * 6 + 1] * sc;
      var dx = qx - px, dy = qy - py, l2 = dx * dx + dy * dy, t = l2 ? ((x - px) * dx + (y - py) * dy) / l2 : 0;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var cx = px + t * dx - x, cy = py + t * dy - y;
      if (cx * cx + cy * cy <= r * r) return true;
      px = qx; py = qy;
    }
    return false;
  }
  function eraseAt(x, y) {
    var g = S.g, page = S.pages[S.pageIdx], r = Math.max(10, g.cell * 0.05), removed = null, style = inkStyle();
    for (var s = 0; s < page.length; s++) {
      var idx = page[s];
      if (idx < 0) continue;
      var strokes = S.copy.ink[KY(idx)];
      if (!strokes || !strokes.length) continue;
      var o = slotOrigin(s);
      if (x < o.x - g.cell * 0.3 || x > o.x + g.cell * 1.3 || y < o.y - g.cell * 0.3 || y > o.y + g.cell * 1.3) continue;
      for (var i = strokes.length - 1; i >= 0; i--) {
        if (strokeHit(strokes[i], o.x, o.y, g.cell / 1000, x, y, r)) {
          S.erasing.items.push({ key: KY(idx), index: i, stroke: strokes[i] });
          removed = Ink.union(removed, Ink.bounds(strokes[i], o.x, o.y, g.cell / 1000, style, S.kx));
          strokes.splice(i, 1);
          dirty(idx);
        }
      }
    }
    if (removed) repaintRect(removed);
  }

  // ------------------------------------------------------------------ toolbar actions
  // position in S.cells of an ink key, -1 when the cell is not there now (title or 落款 switched off)
  function posOf(key) {
    for (var i = 0; i < S.cells.length; i++) if (KY(i) === key) return i;
    return -1;
  }
  function opKeys(op) {
    return op.k === 'add' ? [op.key] : (op.k === 'del' ? op.items.map(function (it) { return it.key; }) : Object.keys(op.layer.cells));
  }
  // grow `rect` by the ink of strokes drawn in the cell at position `pos` (nothing when that cell is not on this page)
  function grow(rect, pos, strokes) {
    if (S.slotOf[pos] === undefined) return rect;
    var o = slotOrigin(S.slotOf[pos]), style = inkStyle();
    for (var i = 0; i < strokes.length; i++) rect = Ink.union(rect, Ink.bounds(strokes[i], o.x, o.y, S.g.cell / 1000, style, S.kx));
    return rect;
  }
  // ---- what the signature cells say. An operation that takes ink out of them (清除, the eraser) or puts it back (還原) keeps copy.sig / copy.ded with it, so that the ink never
  // returns under other characters.
  function signed(op) {
    opKeys(op).forEach(function (k) {
      var g = Model.signGroup(k);
      if (g === 'sig') op.sig = S.copy.sig; else if (g === 'ded') op.ded = S.copy.ded || null;
    });
    return op;
  }
  function signNow(g) { return g === 'sig' ? MX.Closing.sigFor(S.copy) : (S.copy.ded || null); }
  // the keys of the cells the copy would have under {sig, ded} (a value left undefined: as now)
  function keysUnder(v) {
    var c = {}, o = {};
    Object.keys(S.copy).forEach(function (k) { c[k] = S.copy[k]; });
    if (v.sig !== undefined) c.sig = v.sig;
    if (v.ded !== undefined) c.ded = v.ded;
    Layout.cellsFor(S.text, c).forEach(function (x) { o[x.key] = 1; });
    return o;
  }
  // make the copy's 署名 / 迴向 those of {sig, ded}; true (cells rebuilt) when their characters change
  function useSign(v) {
    var changed = false;
    if (v.sig !== undefined && !Model.sameSign('sig', v.sig, signNow('sig'))) { S.copy.sig = v.sig; changed = true; }
    if (v.ded !== undefined && !Model.sameSign('ded', v.ded, signNow('ded'))) { S.copy.ded = v.ded; S.copy.dedOwn = 1; changed = true; }
    if (changed) rebuildCells();
    return changed;
  }
  // 撤銷: the last operation of this visit, whatever its page: go there first, then take it back. Only the area of the strokes that changed is painted again.
  function undo() {
    if (!S || S.active !== null || S.clearing) return;
    hideNext();
    flushCells();
    var i, op = null, pos, keys, at = -1, changed = false;
    for (i = S.ops.length - 1; i >= 0 && !op; i--) {
      var o = S.ops[i];
      if (o.k === 'add' && (S.copy.ink[o.key] || []).indexOf(o.stroke) < 0) { S.ops.splice(i, 1); continue; }       // that stroke is gone already
      keys = o.k === 'del' ? keysUnder(o) : null;
      if (opKeys(o).every(function (k) { return keys ? keys[k] : posOf(k) >= 0; })) { op = o; at = i; }
    }
    if (!op) { undoStored(); return; }
    if (op.k === 'del') {
      // signature ink written since under other characters: the two cannot share the cells
      var ink = Model.signInk(S.copy);
      if ((ink.sig && op.sig !== undefined && !Model.sameSign('sig', op.sig, signNow('sig'))) || (ink.ded && op.ded !== undefined && !Model.sameSign('ded', op.ded, signNow('ded')))) {
        MX.toast(MX.t('落款已另外寫了字，原先的字跡放不回去；清除那些格子後可再按「撤銷」。'), 4000);
        return;
      }
    }
    S.ops.splice(at, 1);
    if (op.k === 'del') changed = useSign(op);
    pos = posOf(opKeys(op)[0]);
    if (pos >= 0 && S.slotOf[pos] === undefined) go(pageOf(pos));
    S.focus = pos;        // the writer is back at the cell the undone stroke was in (the 白話 band marks its sentence)
    var rect = null, arr;
    if (op.k === 'add') {
      arr = S.copy.ink[op.key];
      rect = grow(rect, pos, [op.stroke]);
      arr.splice(arr.indexOf(op.stroke), 1);
      dirty(pos);
    } else if (op.k === 'del') {
      for (i = op.items.length - 1; i >= 0; i--) {       // the reverse of the order they were taken out in
        var it = op.items[i], p = posOf(it.key);
        arr = S.copy.ink[it.key] || (S.copy.ink[it.key] = []);
        arr.splice(Math.min(it.index, arr.length), 0, it.stroke);
        rect = grow(rect, p, [it.stroke]);
        dirty(p);
      }
      if (op.cleared) forgetRestored();
    } else {       // 'restore': put the record back, empty those cells again, give the copy the 署名 / 迴向 it had
      Store.set(clearedKey(), Model.stackCleared(op.layer, clearedRecord()));
      Object.keys(op.layer.cells).forEach(function (k) {
        var q = posOf(k);
        rect = grow(rect, q, S.copy.ink[k] || []);
        S.copy.ink[k] = op.swap ? JSON.parse(op.swap[k]).map(Ink.decode).filter(Boolean) : [];
        Model.markDirty(S.copy, k);
      });
      changed = useSign(op.was);
      if (op.swap) { notePut(Object.keys(op.layer.cells)); forgetRestored(); }
      op.dels.forEach(function (d) { d.op.items = d.items; if (S.ops.indexOf(d.op) < 0) S.ops.splice(Math.min(d.at, S.ops.length), 0, d.op); });
    }
    undone(changed ? null : rect);
    if (changed) { redrawInk(); MX.toast(MX.t('署名與迴向已改回清除時的樣子。'), 4000); }
  }
  // nothing of this visit left (e.g. after a reload): the last stroke of the focus cell, else of the last written cell on this page
  function undoStored() {
    var page = S.pages[S.pageIdx], target = -1, k;
    if (S.focus >= 0 && S.slotOf[S.focus] !== undefined && !isEmpty(S.focus)) target = S.focus;
    else for (k = page.length - 1; k >= 0; k--) if (page[k] >= 0 && !isEmpty(page[k])) { target = page[k]; break; }
    if (target < 0) { MX.toast(MX.t('沒有可撤銷的筆畫')); return; }
    var rect = grow(null, target, [S.copy.ink[KY(target)].pop()]);
    dirty(target);
    undone(rect);
  }
  function undone(rect) {
    Model.recount(S.copy, S.cells);
    if (rect) repaintRect(rect);
    scheduleSave(); scheduleBai(); updateUi();
  }

  // ---- 清除 and 還原清除的字. What 清除 takes away is first written to sys:cleared:<copyId> (this device only; its form: Model.stackCleared), so that it can be brought back after
  // leaving or restarting. An entry leaves the record only once its cell is stored again.
  function clearedKey() { return 'sys:cleared:' + S.copy.id; }
  function clearedRecord() { return Store.get(clearedKey()) || null; }
  function setCleared(rec) { if (rec) Store.set(clearedKey(), rec); else Store.del(clearedKey()); }
  // what 還原 last put into each cell {key: stored strokes as JSON}: while a cell still holds exactly that and another writing of it waits, 還原 changes the two over
  function putKey() { return 'sys:put:' + S.copy.id; }
  function inkJson(k) { return JSON.stringify((S.copy.ink[k] || []).map(Ink.encode)); }
  function notePut(keys) {
    var m = {}, old = Store.get(putKey()) || {};
    Object.keys(old).forEach(function (k) { m[k] = old[k]; });
    keys.forEach(function (k) { m[k] = inkJson(k); });
    Store.set(putKey(), m);
  }
  // What 還原 can bring back now: a cell the copy has, still empty, whose signature characters are (or can again be) those it was written under. -> {cells: {key: strokes}, sig, ded, n,
  // left: entries of the record that stay there, swap: {key: what the cell holds now} when instead of filling empty cells it changes writings over}
  function restorePlan() {
    var out = { cells: {}, sig: undefined, ded: undefined, n: 0, left: 0 }, inked = Model.signInk(S.copy), cur = { sig: signNow('sig'), ded: signNow('ded') }, layers = Model.clearedLayers(clearedRecord()), seen = {};
    layers.forEach(function (l) {
      var under = {}, take = {};
      Object.keys(l.cells).forEach(function (k) {
        var g = Model.signGroup(k);
        if (out.cells[k] || (S.copy.ink[k] || []).length) return;
        if (g && inked[g] && !Model.sameSign(g, l[g], cur[g])) return;
        if (g && !inked[g] && l[g] !== undefined) under[g] = l[g];
        take[k] = g;
      });
      var there = keysUnder({ sig: under.sig !== undefined ? under.sig : out.sig, ded: under.ded !== undefined ? under.ded : out.ded });
      Object.keys(take).forEach(function (k) {
        var g = take[k];
        if (!there[k]) return;       // the 落款 or 標題 is switched off: it stays in the record
        out.cells[k] = l.cells[k];
        out.n++;
        if (g) { inked[g] = true; if (under[g] !== undefined) { out[g] = under[g]; cur[g] = under[g]; } }
      });
    });
    // nothing empty to fill: a cell that holds what 還原 put there, with another writing of it waiting (the next older one), can change them over
    var put = Store.get(putKey()) || {}, swap = {}, nSwap = 0, sw = {}, there = keysUnder(cur);
    Object.keys(put).forEach(function (k) {
      var g = Model.signGroup(k), now;
      if (!there[k] || !(S.copy.ink[k] || []).length || (now = inkJson(k)) !== put[k]) return;
      layers.some(function (l) {
        if (!l.cells[k] || JSON.stringify(l.cells[k]) === now || (g && !Model.sameSign(g, l[g], cur[g]))) return false;
        sw[k] = l.cells[k]; swap[k] = now; nSwap++;
        return true;
      });
    });
    out.swappable = nSwap;
    if (!out.n && nSwap) { out.cells = sw; out.swap = swap; out.n = nSwap; }
    layers.forEach(function (l) { Object.keys(l.cells).forEach(function (k) {
      var was = JSON.stringify(l.cells[k]);
      if (out.cells[k] !== l.cells[k] && inkJson(k) !== was) seen[k + was] = 1;       // (the very writing already there is not waiting)
    }); });
    out.left = Object.keys(seen).length;
    return out;
  }
  // drop from the record what is in its cell again, after that ink is stored
  function forgetRestored() {
    var s = S, copy = S.copy, key = clearedKey(), errs = Store.writeErrors();
    clearTimeout(s.timers.save);
    Model.flush(copy);
    Store.idle().then(function () {
      var rec = Store.get(key);
      if (!rec || Store.writeErrors() !== errs) return;
      var layers = Model.clearedLayers(rec).map(function (l) {
        var cells = {};
        Object.keys(l.cells).forEach(function (k) { if (JSON.stringify((copy.ink[k] || []).map(Ink.encode)) !== JSON.stringify(l.cells[k])) cells[k] = l.cells[k]; });
        return { at: l.at, cells: cells, sig: l.sig, ded: l.ded };
      });
      var next = Model.chainLayers(layers);
      if (next) Store.set(key, next); else Store.del(key);
    });
  }
  // false = not kept: the store refused it, or gave no answer within CLEAR_WAIT (the pen must not stay locked)
  var CLEAR_WAIT = 3000;
  function saveRecord(rec) {
    return new Promise(function (res) {
      var t = setTimeout(function () { res(false); }, CLEAR_WAIT);
      Store.set(clearedKey(), rec, { done: function (ok) { clearTimeout(t); res(ok); } });
    });
  }
  async function clearPage() {
    if (!S || S.active !== null || S.clearing) return;
    var s = S, page = S.pages[S.pageIdx], items = [];
    page.forEach(function (idx) {
      if (idx < 0) return;
      var arr = S.copy.ink[KY(idx)] || [];
      for (var i = arr.length - 1; i >= 0; i--) items.push({ key: KY(idx), index: i, stroke: arr[i] });       // last stroke first: undo puts them back first stroke first
    });
    if (!items.length) { MX.toast(S.phone ? MX.t('這個字還沒有字跡') : MX.t('此頁沒有字跡')); return; }
    var title = S.phone ? MX.t('清除此字') : MX.t('清除此頁');
    var ok = await MX.confirm(S.phone ? MX.t('清除這個字的字跡？清除後可以還原。') : MX.t('清除此頁所有字跡？清除後可以還原。'), title, title);
    if (!ok || S !== s || S.clearing) return;
    var op = signed({ k: 'del', items: items, cleared: true }), layer = { cells: {}, sig: op.sig, ded: op.ded }, prev = clearedRecord();
    page.forEach(function (idx) { if (idx >= 0 && !isEmpty(idx)) layer.cells[KY(idx)] = S.copy.ink[KY(idx)].map(Ink.encode); });
    // first the copy of the writing, stored for certain; only then does the writing go
    S.clearing = true;
    var kept = await saveRecord(Model.stackCleared(layer, prev));
    if (S !== s) return;
    S.clearing = false;
    if (!kept) {
      ok = await MX.confirm(MX.t('沒能存下「還原清除的字」要用的副本（儲存空間不足？）。仍要清除嗎？清除後只能在離開書寫畫面之前按「撤銷」取回。'), title, title);
      if (S !== s) return;
      if (!ok) { setCleared(prev); return; }
    }
    page.forEach(function (idx) {
      if (idx >= 0 && !isEmpty(idx)) { S.copy.ink[KY(idx)] = []; dirty(idx); }
    });
    pushOp(op);
    hideNext();
    Model.recount(S.copy, S.cells);
    flush();
    redrawInk(); scheduleBai(); updateUi();
  }
  // fill the cells that are still empty with what 清除 took from them; what cannot go back stays in the record
  function restoreCleared() {
    if (!S || S.active !== null || S.clearing) return;
    var plan = restorePlan(), keys = Object.keys(plan.cells), rect = null, first = -1, dels = [], said = [];
    if (!keys.length) return;
    hideNext();
    var op = { k: 'restore', layer: { cells: plan.cells, sig: undefined, ded: undefined }, was: { sig: S.copy.sig, ded: S.copy.ded || null }, dels: dels, swap: plan.swap };
    if (plan.swap) {       // the writings that leave their cells go to the bottom of the record first, stored before the cells change
      var out = { at: Date.now(), cells: {}, sig: signNow('sig'), ded: signNow('ded') };
      keys.forEach(function (k) { out.cells[k] = JSON.parse(plan.swap[k]); });
      setCleared(Model.chainLayers(Model.clearedLayers(clearedRecord()).concat([out])));
    }
    var changed = useSign(plan);
    keys.forEach(function (k) {
      var p = posOf(k), g = Model.signGroup(k);
      if (g) op.layer[g] = signNow(g);
      if (p >= 0 && (first < 0 || p < first)) first = p;
    });
    if (first >= 0 && S.slotOf[first] === undefined) go(pageOf(first));
    keys.forEach(function (k) {
      var p = posOf(k);
      S.copy.ink[k] = plan.cells[k].map(Ink.decode).filter(Boolean);
      Model.markDirty(S.copy, k);
      if (p >= 0) rect = grow(rect, p, S.copy.ink[k]);
    });
    // the cells brought back leave this visit's clears: no second copy of the strokes through 撤銷
    S.ops.slice().forEach(function (o) {
      if (o.k !== 'del' || !o.cleared) return;
      var rest = o.items.filter(function (it) { return plan.swap || !plan.cells[it.key]; });
      if (rest.length === o.items.length) return;
      dels.push({ op: o, items: o.items, at: S.ops.indexOf(o) });
      o.items = rest;
      if (!rest.length) S.ops.splice(S.ops.indexOf(o), 1);
    });
    dels.reverse();
    pushOp(op);
    Model.recount(S.copy, S.cells);
    notePut(keys);
    forgetRestored();
    if (changed) redrawInk(); else if (rect) repaintRect(rect);
    scheduleBai(); updateUi();
    if (plan.swap) said.push(MX.t('已換成較早的字跡；再按一次「還原」可換回來。'));
    else if (plan.left) said.push(MX.t('已還原 {n} 字；另有 {m} 字現在放不回去（格子裡另有字跡、落款已改寫或已關閉），原先的字跡仍保存著。', { n: plan.n, m: plan.left }));
    if (!plan.swap && restorePlan().swappable) said.push(MX.t('再按一次「還原」可換成較早的字跡。'));
    if (changed) said.push(MX.t('署名與迴向已改回清除時的樣子。'));
    if (said.length) MX.toast(said.join(MX.I18n.sep()), 5000);
  }
  // 提示 (默): the character written last (phone: the one on the screen) while it lacks strokes, else the first empty one of the page
  function hint() {
    if (!S || S.cfg.mode !== 'recall') return;
    var page = S.pages[S.pageIdx], f = S.phone ? page[0] : (S.focus >= 0 && S.slotOf[S.focus] !== undefined ? S.focus : -1), t = -1, n, i;
    if (f >= 0 && !isEmpty(f)) { n = MX.Strokes.count(S.cells[f].ch); if (!n || S.copy.ink[KY(f)].length < n) t = f; }
    for (i = 0; t < 0 && i < page.length; i++) if (page[i] >= 0 && isEmpty(page[i])) t = page[i];
    if (t < 0) t = f;
    if (t < 0) return;
    S.hint = t;
    drawBg(true);
  }
  function refresh() {
    return new Promise(function (resolve) {
      var d = h('div', { class: 'flash', style: 'background:#000', 'data-role': 'flash' });
      MX.layer().appendChild(d);
      setTimeout(function () {
        d.style.background = '#fff';
        setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); resolve(); }, 220);
      }, 260);
    });
  }

  // ------------------------------------------------------------------ automatic turning
  function hideNext() {
    if (!S) return;
    clearTimeout(S.timers.next);
    clearPending();
  }
  // Page complete = every cell of the page has ink.
  function pageFull(page) {
    var n = 0;
    for (var i = 0; i < page.length; i++) {
      if (page[i] < 0) continue;
      n++;
      if (isEmpty(page[i])) return false;
    }
    return n > 0;
  }
  // How long after this stroke the page may turn, in units of the set wait, judged by the character written last: all its strokes there = 1; two thirds of them or more (strokes joined,
  // 行書) = 3; fewer, or a character without stroke data = 0, never. So a timer does not leave a half-written character.
  function turnFactor() {
    var f = S.focus;
    if (f < 0 || S.slotOf[f] === undefined) return 0;
    var n = MX.Strokes.count(S.cells[f].ch), k = (S.copy.ink[KY(f)] || []).length;
    if (!n) return 0;
    return k >= n ? 1 : (3 * k >= 2 * n ? 3 : 0);
  }
  // Called after a stroke: if the page is now full, turn to the next page after the idle delay (one instant step, no animation). The wait counts from the last pen-up.
  // Any new pen contact (hideNext), page change, undo or clear cancels it. Never from the last page, and it never completes a copy.
  function armNext() {
    hideNext();
    if (S.readOnly || !(S.phone ? autoOn() : settings().autoFlip !== false)) return;       // phone: its own 自動下一字 (the pill); the tablet's 自動翻頁 is a separate setting
    if (S.pageIdx >= S.pages.length - 1 || !pageFull(S.pages[S.pageIdx])) return;
    var x = turnFactor(), seq = S.token, ms = delayMs() * x;
    if (!x) return;
    if (S.phone) showPending(ms, 'next');
    S.timers.next = setTimeout(function () {
      if (!S || S.token !== seq) return;
      if (S.active !== null || MX.dialogOpen()) { clearPending(); return; }
      buzz(); goRel(1);       // one page change = one redraw (renderPage); hideNext there clears the countdown
    }, ms);
  }

  // ------------------------------------------------------------------ a finger on a tablet
  // 書寫工具 自動 on a tablet where no pen has ever been seen: one finger writes at once and a banner asks. What a finger has finished writing is never removed by the app (撤銷 takes it
  // back): a pen arriving, or 只用筆, only changes what writes from then on. Without an answer the question comes back next time. 觸控筆 chosen: a finger that keeps trying (the third
  // time) is offered the change, once per visit.
  function penKnown() {
    var st = settings();
    return S.penSeen || !!Store.get('sys:pen') || st.pressN > 0 || st.pressNm > 0 || !!st.pressCal;       // (a learned pressure: a pen wrote here before sys:pen was kept)
  }
  function penArrived() {
    S.lastPen = Date.now();
    S.penSeen = true;
    if (!Store.get('sys:pen')) Store.set('sys:pen', 1);
    if (S.banner) {
      if (S.banner.getAttribute('data-role') === 'touch-prompt') { MX.Device.setInput(settings(), 'pen'); Model.saveSettings(); }
      closeBanner();
    }
  }
  function smallTouch(e) { return e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) <= 45; }
  function trialAllowed(e) {
    return !S.phone && smallTouch(e) && MX.Device.hasInputChoice() && MX.Device.input(settings()).auto && !penKnown();
  }
  function refusedTouch(e) {
    var inp = MX.Device.input(settings());
    if (inp.auto || inp.mode !== 'pen' || S.penSeen || S.offered || !smallTouch(e)) return;
    // with 雙擊看筆順 on, a plain tap counts for nothing (it may be the double tap): the touch counts once it moves
    if (tapEnabled()) S.promptFor = { id: e.pointerId, x: e.clientX, y: e.clientY }; else countRefused();
  }
  function countRefused() {
    if (S.offered || S.penSeen) return;
    S.refused++;
    if (S.refused >= 3) { S.offered = true; showBanner(false); }
  }
  // ask = after a finger's trial strokes; otherwise the offer to a finger under 觸控筆
  function showBanner(ask) {
    if (S.banner) return;
    function answer(fn) {
      return function () { settings().touchPrompted = true; fn(); Model.saveSettings(); closeBanner(); };
    }
    S.banner = h('div', { class: 'banner', 'data-role': ask ? 'touch-prompt' : 'pen-hint', role: 'group' }, [
      h('div', { text: ask ? MX.t('要用手指寫嗎？') : MX.t('現在只有筆能寫。要改用手指嗎？') }),
      h('div', { class: 'btnrow' }, [
        h('button', { type: 'button', text: ask ? MX.t('用手指寫') : MX.t('改用手指'), 'data-act': 'allow-touch', onclick: answer(function () {
          MX.Device.setInput(settings(), 'touch'); MX.toast(MX.t('已改為手指書寫'));
        }) }),
        h('button', { type: 'button', text: ask ? MX.t('只用筆') : MX.t('不用'), 'data-act': 'deny-touch', onclick: answer(function () {
          if (ask) MX.Device.setInput(settings(), 'pen');
        }) })
      ])
    ]);
    S.stage.appendChild(S.banner);
  }
  function closeBanner() { if (S && S.banner) { if (S.banner.parentNode) S.banner.parentNode.removeChild(S.banner); S.banner = null; } }

  // ------------------------------------------------------------------ sheets
  function cp() { return MX.Export.ctx(S.copy, S.text, S.cells); }
  function openExport() {
    var s = S;
    MX.Export.openSheet(cp(), { onClose: function () { if (S === s && cellsChanged()) rebuildCells(); } });
  }
  // The cells changed (title / 落款 switched, name or date style edited): rebuild the list. Ink is keyed by cell key, so what was written stays where it was, whatever the
  // template under it now says; totals and progress follow the cells that exist.
  var rebuildLater = MX.debounce(function () { flushCells(); }, 350);
  function flushCells() { if (S && S.stale) rebuildCells(); }
  // after 儲存作品 (it can name the copy): draw again only if the cells are not what they were
  function cellsChanged() {
    var sum = function (cells) { return cells.map(function (c) { return c.key + c.ch; }).join(); };
    return sum(Layout.cellsFor(S.text, S.copy)) !== sum(S.cells);
  }
  function rebuildCells() {
    if (!S) return;
    S.stale = false;
    var keep = S.cells[S.copy.pos] ? S.cells[S.copy.pos].key : null, i;
    S.cells = Layout.cellsFor(S.text, S.copy);
    Model.recount(S.copy, S.cells);
    S.focus = -1;
    S.copy.pos = 0;
    for (i = 0; i < S.cells.length; i++) if (S.cells[i].key === keep) { S.copy.pos = i; break; }
    Model.saveMeta(S.copy);
    layout();
  }
  // 更多: what is not used every few seconds. Buttons first, then this copy's choices, then what holds for every 字帖, then two closed blocks.
  var SIG_ROWS = ['sign', 'name', 'sigDate', 'sigWord', 'sigDizi', 'sigHui', 'dedTo', 'dedWish'];
  function openMore() {
    if (!S) return;
    hideNext();
    var st = settings(), api, body = [], F = MX.Form;
    function act(id, label, fn) { return h('button', { type: 'button', 'data-act': id, text: label, onclick: function () { api.close(); if (S) fn(); } }); }
    var tools = [act('clear', S.phone ? MX.t('清除此字') : MX.t('清除此頁'), clearPage)];
    if (restorePlan().n) tools.push(act('restore', MX.t('還原清除的字'), restoreCleared));
    if (st.screenType === 'eink' && S.cfg.mode === 'recall') tools.push(act('refresh', MX.t('刷新'), refresh));       // else it is on the bar already
    if (MX.Library.hasNotes(S.copy.textId, Model.sid(S.copy))) tools.push(act('notes', MX.t('解說'), openNotes));
    tools.push(act('export', MX.t('儲存／分享'), openExport));
    tools.push(act('allsettings', MX.t('全部設定'), function () { flush(); MX.nav.go('#/settings'); }));       // at the top: never below the screen
    body.push(h('div', { class: 'btnrow', 'data-role': 'more-tools' }, tools));
    var ctx = { st: st, copy: S.copy, cfg: S.cfg, text: S.text, buddhist: S.text.category === 'buddhist', on: moreChanged };
    var modes = MX.Sample.modes(function () { return { cfg: S.cfg, st: settings() }; }, function (v) {
      if (!S) return;
      S.cfg.mode = v; moreChanged('mode'); modes.update();
    }, { compact: true });
    body.push(h('h3', { text: MX.t('這一遍'), 'data-group': 'copy' }), modes.el, F.list(['brush', 'inkWidth'], ctx), h('div', { class: 'note', 'data-role': 'pen-also', text: MX.t('之後新的一遍也用這個筆觸和粗細。') }));
    if (!S.phone) body.push(F.list(['size'], ctx));
    body.push(h('h3', { text: MX.t('顯示與翻頁（所有字帖）'), 'data-group': 'device' }), F.list(['beside', 'tplTone', 'turn', 'wait'], ctx));
    body.push(F.block('copy-sig', '署名與迴向', [h('div', { class: 'note', 'data-role': 'sig-scope', text: MX.t('這裡改的只影響這一遍；第一次填的姓名，以後也照用。') }), F.list(SIG_ROWS, ctx)]));
    body.push(F.adv('copy-more', [F.list(['dir', 'guides', 'box', 'punct', 'title', 'pressRange', 'stab', 'pressure', 'inputMode'], ctx)]));
    var end = [];
    if (S.copy.completedAt || S.copy.filled > 0) end.push(act('newcopy', MX.t('再抄一遍'), newCopy));
    if (end.length) body.push(h('div', { class: 'btnrow', 'data-role': 'more-end' }, end));
    api = MX.sheet({ title: MX.t('更多'), body: body, role: 'more', onClose: flushCells });
  }
  // a row of 更多 was changed (the settings and this copy's pen / signature are saved by Form)
  function moreChanged(k) {
    if (!S) return;
    if (['mode', 'size', 'dir', 'guides', 'box', 'punct', 'title', 'sign'].indexOf(k) >= 0) { Model.saveMeta(S.copy); Model.saveTextCfg(S.copy.textId, S.cfg); }
    if (k === 'name' || k === 'dedTo') { S.stale = true; rebuildLater(); return; }       // while typing
    if (k === 'title' || SIG_ROWS.indexOf(k) >= 0) { rebuildCells(); return; }
    if (k === 'turn' || k === 'wait') { syncPill(); return; }
    if (k === 'input' || k === 'inputMode') { closeBanner(); return; }
    if (k === 'beside') S.baiFail = false;
    S.copy.pos = stayPos();
    layout();
    if (k === 'mode') recallNote();
  }
  // 默, nothing written yet: what is expected
  function recallNote() {
    if (!S || S.readOnly || S.cfg.mode !== 'recall') return;
    if (!Object.keys(S.copy.ink).some(function (k) { return S.copy.ink[k].length; })) MX.toast(MX.t('憑記憶寫；忘了就按「提示」。'), 4000);
  }
  async function newCopy() {
    if (!S) return;
    var s = S, c = S.copy, cfg = {};
    Object.keys(c.cfg).forEach(function (k) { cfg[k] = c.cfg[k]; });
    if (!c.completedAt) {       // an unfinished copy is never put away without asking
      var ok = await MX.confirm(MX.t('這一遍尚未完成。仍要存起來，再抄一遍？'), MX.t('再抄一遍'), MX.t('再抄一遍'));
      if (!ok || S !== s) return;
      flush();
      Model.archive(c);
    }
    MX.Screens.write(c.textId, Model.sid(c), { cfg: cfg, replace: true }).catch(function (e) { MX.err(e); });
  }
  // The only way a copy is completed: the 完成 button. The signature, pen and learned pressure are frozen, then 圓滿完成 takes this screen's place in the history.
  function complete() {
    var c = S.copy;
    if (c.completedAt) return;
    c.completedAt = Date.now();
    Model.freezeWork(c);
    Model.flush(c);
    Model.addDone(c);
    updateUi();
    MX.nav.replace(MX.Screens.hash('done', c.id));
  }

  // ------------------------------------------------------------------ test hooks
  MX.test = {
    info: function () {
      if (!S) return null;
      var r = S.ink.getBoundingClientRect(), g = S.g, page = S.pages[S.pageIdx], cells = [];
      page.forEach(function (idx, s) {
        var o = slotOrigin(s);
        cells.push({ slot: s, idx: idx, ch: idx >= 0 ? S.cells[idx].ch : '', punct: idx >= 0 ? S.cells[idx].punct : '',
          col: o.col, row: o.row, x: r.left + o.x, y: r.top + o.y, size: g.cell });
      });
      return { phone: S.phone, page: S.pageIdx, pages: S.pages.length, inset: g.inset, stage: [g.W, g.H], gx: g.ox, gy: g.oy, cols: g.cols, rows: g.rows, cell: g.cell, dir: g.dir, portrait: g.portrait,
        perPage: g.perPage, total: S.cells.length, filled: S.copy.filled, cells: cells, copyId: S.copy.id, completed: !!S.copy.completedAt, state: nextState(),
        mode: S.cfg.mode, pending: S.pend ? S.pend.kind : null, chooser: !!S.chooser, pressureSeen: S.cap.pressureSeen, hint: S.hint, rawOk: S.rawOk, kx: S.kx, ky: S.ky, dpr: S.dpr,
        inkSize: [S.ink.width, S.ink.height], inkCss: [S.ink.style.width, S.ink.style.height] };
    },
    flipMs: 0,
    bai: function () {
      var b = S && S.bai;
      return b ? { loaded: !!b.segs, list: b.list.slice(), cur: b.cur, from: b.from, lang: b.lang, fills: b.fills, rows: S.g.rows, cols: S.g.cols, cell: S.g.cell } : null;
    },
    stats: function () { return { full: stats.full, region: stats.region, paints: stats.paints }; },
    style: function () { return inkStyle(); },
    relayout: function () { if (S) layout(); },
    go: go,
    cells: function () { return S ? S.cells : []; },
    keys: function () { return S ? S.cells.map(function (c) { return c.key; }).join() : ''; },
    cellsAll: function () { return S ? S.cells.map(function (c) { return c.ch; }).join('') : ''; },
    inkOf: function (idx) { return S && S.cells[idx] ? (S.copy.ink[S.cells[idx].key] || []) : []; },
    setPos: function (p) { if (S) { S.copy.pos = p; layout(); } },
    strokeMs: 0,
    lastCell: function () { return S ? S.lastCell : undefined; },
    clearLast: function () { if (S) { S.lastCell = undefined; S.focus = -1; } }
  };
})();
