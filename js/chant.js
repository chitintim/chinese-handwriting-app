(function () {
  'use strict';
  // 誦經 · 念佛 (docs/CHANT.md, docs/SPEC.md revisions 26 and 30): the chant list (#/chant), a 法會 (#/chant/service/<id>), the reader (#/chant/<textId>[/<sectionId>],
  // #/chant/item/<id>, #/chant/service/<id>/<step|go>) and the 念佛 counter (#/chant/name/<id>). What is read is put together by js/chantdata.js.
  // The reader never measures the text: every character takes a fixed slot, so lines and pages are computed from character counts and the font size, and only the current page is drawn.
  // Data: library/chant/ (readings, rites.json, texts/, services.json); everything may be missing (the reader then has no 注音 / no 前後加誦).
  var MX = window.MX, h = MX.h, Store = MX.Store, Lib = MX.Library, Data = MX.ChantData;
  var C = MX.Chant = {};

  var CFG_KEY = 'chant:cfg:v1', POS_KEY = 'chant:pos:v1', LOG_KEY = 'chant:log:v1', LAST_KEY = 'chant:last:v1', TIMER_KEY = 'chant:timer:v1';        // device-local (store.js LOCAL_ONLY): not in a backup
  var GOALS = [0, 10, 20, 30];                     // 念佛: 0 = 108 一輪, else minutes
  var SMALL_HEAD = 0.55, LEAD_SIZE = 0.78;          // of the type size: cues and labels; the officiant's part
  var SIZES = [24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80, 88, 96, 108, 120];
  var ROUNDS = [1, 3, 7, 21, 49, 108, 0];          // 0 = 不限
  var PACE_MIN = 40, PACE_MAX = 300, PACE_STEP = 10;
  var BEADS = 108;
  var GAP = 0.5;                                    // slots between two phrases that share a line (緊湊)
  var OPEN = '\u300c\u300e\uff08\u300a\u3008\u3010\u3014\u201c\u2018';
  var ROTATE = '\u300c\u300d\u300e\u300f\uff08\uff09\u300a\u300b\u3008\u3009\u3010\u3011\u3014\u3015\u2014\u2026\uff5e\uff0d\uff1a\uff1b';       // marks turned a quarter in a column (直排)
  var SHIFT = '\uff0c\u3002\u3001';                                  // 简 fonts put these bottom-left; a column wants them top-right
  var RT_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Helvetica Neue",Arial,sans-serif';        // the pinyin tone marks need a system sans
  var COUNT_WORDS = '〇一二三四五六七八九十';
  var RECITE = '稱称';                                  // 三稱 / 三称
  C.SIZES = SIZES;
  C.ROUNDS = ROUNDS;

  // ------------------------------------------------------------------ settings, positions, tallies
  function get(k) { try { return Store.get(k) || {}; } catch (e) { return {}; } }
  function set(k, v) { try { Store.set(k, v); } catch (e) { MX.err(e); } }
  function defaultRt() {
    var l = '';
    try { l = String((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase(); } catch (e) { l = ''; }
    return /^(zh-(hant-)?(hk|mo)|yue)/.test(l) || MX.I18n.lang === 'trad' ? 'jy' : 'py';
  }
  function cfg() {
    var c = get(CFG_KEY), o = {};
    o.size = c.size || {};                                       // {port, land}: remembered per orientation
    o.dir = c.dir === 'h' || c.dir === 'v' ? c.dir : null;       // null = by the script: 繁 直排, 简 橫排
    o.script = c.script === 'simp' || c.script === 'trad' ? c.script : (MX.Model.settings.libScript === 'simp' ? 'simp' : 'trad');
    o.show = c.show === 'none' || c.show === 'all' ? c.show : 'hard';
    o.rt = c.rt === 'py' || c.rt === 'jy' ? c.rt : defaultRt();
    o.layout = c.layout === 'line' ? 'line' : 'compact';
    o.rites = !!c.rites;
    o.rounds = ROUNDS.indexOf(c.rounds) >= 0 ? c.rounds : 1;
    o.auto = !!c.auto;
    o.pace = c.pace ? MX.clamp(c.pace, PACE_MIN, PACE_MAX) : 120;
    o.lead = c.lead === 'hide' ? 'hide' : 'show';          // 法師念的部分
    o.goal = GOALS.indexOf(c.goal) >= 0 ? c.goal : 0;
    return o;
  }
  function saveCfg(patch) {
    var c = get(CFG_KEY), o = {};
    Object.keys(c).forEach(function (k) { o[k] = c[k]; });
    Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
    set(CFG_KEY, o);
  }
  C.cfg = cfg;

  function today() { return MX.fmtDate(Date.now()); }       // local time
  function tally(id) {
    var r = get(LOG_KEY)[id] || {};
    var same = r.day === today();
    return { total: r.total || 0, last: r.last || 0, day: today(), today: same ? (r.today || 0) : 0, cur: r.cur || 0, rounds: same ? (r.rounds || 0) : 0 };
  }
  function saveTally(id, t) {
    var all = get(LOG_KEY), o = {};
    Object.keys(all).forEach(function (k) { o[k] = all[k]; });
    o[id] = t;
    set(LOG_KEY, o);
  }
  C.tally = tally;
  function addRound(id) {
    var t = tally(id);
    t.total++; t.today++; t.last = Date.now();
    saveTally(id, t);
  }
  function remember(id) { set(LAST_KEY, { id: id, t: Date.now() }); }
  // what was open last: recorded as it is opened; before that existed, the text read last
  function lastOpened() {
    var l = get(LAST_KEY), all = get(POS_KEY), best = null;
    if (l.id) return l.id;
    Object.keys(all).forEach(function (id) { if (all[id] && (!best || (all[id].t || 0) > (all[best].t || 0))) best = id; });
    return best;
  }
  function position(id) { return get(POS_KEY)[id] || null; }
  function savePosition(id, p) {
    var all = get(POS_KEY), o = {};
    Object.keys(all).forEach(function (k) { o[k] = all[k]; });
    if (p) o[id] = p; else delete o[id];
    set(POS_KEY, o);
  }

  // ------------------------------------------------------------------ text -> phrases
  function isCJK(c) { return MX.Closing.isCJK(c); }
  // A body cut into phrases: a phrase is the text between punctuation marks; the mark stays with the phrase before it, opening marks with the one after.
  // [{g: [characters], i: [CJK index of each (from `at`), -1 for a mark], br: starts a new paragraph}]
  function phrases(body, at) {
    var out = [], cur = null, closed = false, hasCjk = false, br = false;
    function flush() {
      if (cur) out.push(cur);
      cur = null; closed = false; hasCjk = false;
    }
    function push(c, idx) {
      if (!cur) { cur = { g: [], i: [], br: br }; br = false; }
      cur.g.push(c); cur.i.push(idx);
    }
    Array.from(body || '').forEach(function (c) {
      if (c === '\n') { flush(); br = true; return; }
      if (/\s/.test(c)) return;
      if (isCJK(c) || /[0-9A-Za-z]/.test(c)) {
        if (closed) flush();
        hasCjk = true;
        push(c, isCJK(c) ? at++ : -1);
      } else if (OPEN.indexOf(c) >= 0) {
        if (hasCjk) flush();
        push(c, -1);
      } else if (!cur && out.length && !br) {
        out[out.length - 1].g.push(c); out[out.length - 1].i.push(-1);
      } else {
        push(c, -1);
        if (hasCjk) closed = true;
      }
    });
    flush();
    return out;
  }
  function cjkLen(s) { return Array.from(s || '').filter(isCJK).length; }
  C.phrases = phrases;

  // readings of one piece: {py, jy: [syllable per CJK character], hard: {index: true}} shifted to `at`, appended into `into`; a list whose length does not match the body is not used
  function addReadings(into, src, n, at) {
    if (!src) return;
    ['py', 'jy'].forEach(function (k) {
      var a = typeof src[k] === 'string' ? src[k].trim().split(/\s+/) : (src[k] || []);
      if (a.length !== n || !a.some(Boolean)) return;
      for (var i = 0; i < n; i++) into[k][at + i] = a[i];
      into.has[k] = true;
    });
    (src.hard || []).forEach(function (i) { if (i >= 0 && i < n) into.hard[at + i] = true; });
  }
  function emptyPart() { return { items: [], n: 0, py: [], jy: [], hard: {}, has: { py: false, jy: false }, starts: {}, at: {} }; }      // starts: a section's first character, at: its first item
  // the heading 「法師」 before the officiant's part, the line left of it when it is folded away, the brackets of a cue
  var LEAD_LABEL = { trad: '〈法師〉', simp: '〈法师〉' }, LEAD_FOLD = { trad: '〈法師開示〉', simp: '〈法师开示〉' };
  // 迴向偈 with the name in it (items with 「○○」): the name is 迴向給; it has no readings of its own; with no name the item's form without one
  function named(it, script, ded) {
    var blank = /[\u25cb\u3007]{2}/g;
    if (!ded) { var v = it.noname; return { body: v.body[script] || v.body.trad, rd: v }; }
    var body = it.body[script] || it.body.trad, parts = String(it.body.trad).split(blank), gap = [];
    Array.from(ded.to).filter(isCJK).forEach(function () { gap.push(''); });
    var rd = { py: [], jy: [], hard: [] }, src = { py: String(it.py).split(/\s+/), jy: String(it.jy).split(/\s+/) }, from = 0, at = 0;
    parts.forEach(function (part, i) {
      var n = cjkLen(part);
      if (i) { rd.py = rd.py.concat(gap); rd.jy = rd.jy.concat(gap); at += gap.length; }
      rd.py = rd.py.concat(src.py.slice(from, from + n)); rd.jy = rd.jy.concat(src.jy.slice(from, from + n));
      (it.hard || []).forEach(function (j) { if (j >= from && j < from + n) rd.hard.push(at + j - from); });
      from += n; at += n;
    });
    return { body: body.replace(blank, ded.to), rd: rd };
  }
  // the text itself: doc (js/chantdata.js), its segments as items. Character indices count everything, folded or not, so a place is kept when 法師念的部分 changes.
  function mainPart(doc, script, opt) {
    var p = emptyPart(), step, lead = false, fold = null, base = 0, nth = 0;
    function push(it) { if (step !== undefined) it.step = step; it.id = base + nth++; p.items.push(it); return it; }
    function body(seg, text, rd) {
      var n = cjkLen(text), x = seg.x || 1;
      addReadings(p, rd, n, p.n);
      if (seg.role === 'lead' && opt.fold) {
        if (!fold) fold = push({ head: LEAD_FOLD[script], cls: 'fold', weight: 0 });
        fold.weight += n * x;
        p.n += n;
        return;
      }
      fold = null;
      if (seg.role === 'lead' && !lead) push({ head: LEAD_LABEL[script], cls: 'label' });
      lead = seg.role === 'lead';
      nth = 1;
      phrases(text, p.n).forEach(function (u, k) {
        if (k === 0 && seg.para) u.br = true;
        if (lead) u.role = 'lead';
        if (x > 1) u.x = x;
        if (seg.ded) u.ded = true;
        push(u);
      });
      p.n += n;
    }
    if (doc.withTitle && opt.title) p.items.push({ head: Lib.zh(doc.title, script) });
    doc.segs.forEach(function (seg, at) {
      step = seg.step; base = (at + 1) * 100000; nth = 0;
      if (seg.sec !== undefined) { p.starts[seg.sec] = p.n; p.at[seg.sec] = p.items.length; }
      if (seg.mark) return;
      if (seg.h) {
        var tw = seg.word ? timesWord(seg.times, script) : '', name = Lib.zh(seg.h, script);
        fold = null; lead = false;
        if (seg.cue) push({ head: '（' + tw + '）', cls: 'cue' });
        else push({ head: name + (tw ? '　' + tw : ''), sec: seg.sec, page: !!seg.page, times: seg.word ? seg.times : 1 });
      } else if (seg.name) {
        fold = null; lead = false;
        push({ counter: seg, at: p.n });
        p.n += 1;               // a place of its own, so that 繼續 can come back to it
      } else if (seg.role === 'cue') {
        lead = false;
        push({ head: '（' + Lib.zh(seg.body, script) + '）', cls: 'cue' });
      } else if (seg.plain) {
        var v = named(seg.plain, script, opt.ded);
        body({ role: 'all', x: seg.x, para: true }, v.body, v.rd);
      } else if (seg.ded) {
        var line = MX.Closing.dedLine(script, opt.ded, true);
        if (line) body({ role: 'all', x: 1, para: true, ded: true }, line, null);
      } else body(seg, seg.body[script] || seg.body.trad, seg.rd);
    });
    return p;
  }
  function timesWord(t, script) { return t > 1 ? (COUNT_WORDS.charAt(t) || String(t)) + RECITE.charAt(script === 'simp' ? 1 : 0) : ''; }
  // the 前後加誦 pieces of one side: each starts on a new page with its small title
  // ded = 迴向給 (Closing.dedOf): its line follows the 迴向偈; with 前後加誦 off (only = true) the closing is the 迴向偈 and that line
  // the ids of one side: the text's own list, else (sutras) the default one
  function riteIds(rites, textId, side, def) {
    var map = rites && rites[side];
    return map ? (map[textId] || (def ? map['default'] : null) || []) : [];
  }
  function ritesPart(rites, textId, side, script, ded, only, def) {
    var p = emptyPart(), ids = only ? ['huixiang'] : riteIds(rites, textId, side, def), line = MX.Closing.dedLine(script, ded, true), put = false;
    function dedicate() { phrases(line, p.n).forEach(function (u) { u.ded = true; p.items.push(u); }); p.n += cjkLen(line); put = true; }
    ids.forEach(function (id) {
      var it = rites.items && rites.items[id];
      if (!it || !it.body) return;
      var body = it.body[script] || it.body.trad, n = cjkLen(body), tw = timesWord(it.times, script);
      p.items.push({ head: Lib.zh(it.title, script) + (tw ? '　' + tw : ''), page: true, rite: id, times: it.times || 1 });
      addReadings(p, it, n, p.n);
      phrases(body, p.n).forEach(function (u) { p.items.push(u); });
      p.n += n;
      if (line && id === 'huixiang') dedicate();
    });
    if (line && !put) { p.items.push({ head: MX.Closing.dedWord(script), page: true, rite: 'ded', times: 1 }); dedicate(); }
    return p;
  }

  // ------------------------------------------------------------------ geometry and pagination (from counts only)
  // o = {w, h: the page box; size: the chosen font size; dir: 'h' | 'v'; ruby: true when room for readings is kept}. S = the size used (smaller only when the chosen one does not fit).
  function geometry(o) {
    var S = o.size, g;
    for (;;) {
      var R = o.ruby ? Math.max(12, Math.round(S * 0.34)) : 0;
      var A = R ? Math.max(Math.round(S * 1.15), Math.ceil(R * 3.1)) : Math.round(S * 1.06);
      var rs = R ? Math.ceil(R * 1.25) : 0;             // the reading strip: above the line (橫排) or right of the column (直排)
      var lead = Math.round(S * (o.dir === 'h' ? (R ? 0.3 : 0.45) : (R ? 0.3 : 0.5)));
      var pitch = rs + S + lead;
      var along = o.dir === 'h' ? o.w : o.h, cross = o.dir === 'h' ? o.h : o.w;
      var Cn = Math.floor(along / A), L = Math.floor((cross + lead) / pitch);
      g = { w: o.w, h: o.h, dir: o.dir, S: S, R: R, A: A, rs: rs, lead: lead, pitch: pitch, C: Cn, L: L };
      if ((Cn >= 2 && L >= 1) || S <= 14) break;
      S -= 2;
    }
    g.C = Math.max(2, g.C); g.L = Math.max(1, g.L);
    g.a0 = Math.max(0, Math.floor(((g.dir === 'h' ? g.w : g.h) - g.C * g.A) / 2));                          // margin before the first slot
    g.c0 = Math.max(0, Math.floor(((g.dir === 'h' ? g.h : g.w) - (g.L * g.pitch - g.lead)) / 2));           // margin before the first line
    g.hA = Math.round(g.S * 0.75);                       // heading: character advance
    g.hC = Math.max(2, Math.floor(g.C * g.A / g.hA));
    return g;
  }
  C.geometry = geometry;

  var CLOSING = /^[^\u3400-\u9fff\uf900-\ufaff0-9A-Za-z\ud800-\udfff]$/;
  function closing(ch) { return CLOSING.test(ch) && OPEN.indexOf(ch) < 0; }
  // glyph ranges [from, to) of a phrase longer than a line: no line starts with a closing mark, none ends with an opening one
  function chunks(g, cap) {
    var out = [], at = 0;
    while (at < g.length) {
      var to = Math.min(g.length, at + cap);
      if (to < g.length) {
        var t = to;
        while (t > at + 1 && (closing(g[t]) || OPEN.indexOf(g[t - 1]) >= 0)) t--;
        if (t > at + 1) to = t;
      }
      out.push([at, to]);
      at = to;
    }
    return out;
  }
  // -> [{lines: [{head, text} | {segs: [{u, from, to, at}], used, cont}], first: first CJK index, n: CJK count, w: characters said (三稱 counted three times), counter?}]
  function paginate(items, g, compact) {
    var groups = [], open = null;       // a group = lines that stay on one page; open = the line that may take another phrase
    var pending = null;                 // heading lines waiting for the group they go with
    function close(group) {
      if (pending) {
        if (pending.lines.length + group.lines.length <= g.L) { pending.lines = pending.lines.concat(group.lines); groups.push(pending); } else { groups.push(pending); groups.push(group); }
        pending = null;
      } else groups.push(group);
    }
    function idOf(u) { return items[u].id === undefined ? u : items[u].id; }
    items.forEach(function (it, u) {
      if (it.head !== undefined) {
        var t = Array.from(it.head), lines = [];
        chunks(t, g.hC).forEach(function (r) { lines.push({ head: true, id: idOf(u), at: r[0], text: t.slice(r[0], r[1]), times: it.times || 1, cls: it.cls, step: it.step }); });
        if (lines.length && it.weight) lines[0].weight = it.weight;
        // headings that follow each other (a step, then 「法師」) stay together
        if (pending && !it.page && pending.lines.length + lines.length <= g.L) pending.lines = pending.lines.concat(lines);
        else {
          if (pending) groups.push(pending);
          pending = { lines: lines, page: !!it.page };
        }
        open = null;
        return;
      }
      if (it.counter) {         // 念佛 by the clock: a page of its own
        groups.push({ lines: pending ? pending.lines : [], page: true, counter: it });
        pending = null; open = null;
        return;
      }
      var len = it.g.length;
      if (len <= g.C) {
        if (compact && open && !it.br && open.used + GAP + len <= g.C) {
          open.segs.push({ u: u, from: 0, to: len, at: open.used + GAP });
          open.used += GAP + len;
          return;
        }
        open = { segs: [{ u: u, from: 0, to: len, at: 0 }], used: len };
        close({ lines: [open] });
        return;
      }
      var ls = chunks(it.g, g.C).map(function (r, k) { return { segs: [{ u: u, from: r[0], to: r[1], at: 0 }], used: r[1] - r[0], cont: k > 0 }; });
      open = ls[ls.length - 1];
      close({ lines: ls });
    });
    if (pending) groups.push(pending);

    var pages = [], cur = [];
    function flush() { if (cur.length) pages.push({ lines: cur }); cur = []; }
    groups.forEach(function (gr) {
      if (gr.page) flush();
      if (gr.counter) { pages.push({ lines: gr.lines, counter: gr.counter }); return; }
      if (cur.length && cur.length + gr.lines.length > g.L) flush();
      for (var i = 0; i < gr.lines.length; i++) {       // more lines than a page holds: only then is a group cut
        if (cur.length >= g.L) flush();
        cur.push(gr.lines[i]);
      }
    });
    flush();
    var seen = 0, times = 1;            // times: a 三稱 piece is said three times (自動翻頁 waits for all of them)
    pages.forEach(function (p) {
      p.lines.forEach(function (ln) { (ln.segs || []).forEach(function (s) { s.id = idOf(s.u); }); });
      var first = -1, n = 0, w = 0;
      p.lines.forEach(function (ln) {
        if (ln.head) { times = ln.times; w += ln.weight || 0; if (p.step === undefined) p.step = ln.step; }
        (ln.segs || []).forEach(function (s) {
          if (p.step === undefined) p.step = items[s.u].step;
          for (var i = s.from; i < s.to; i++) {
            var k = items[s.u].i[i];
            if (k < 0) continue;
            if (first < 0) first = k;
            n++;
            w += items[s.u].x || times;
          }
        });
      });
      if (p.counter) { first = p.counter.at; p.step = p.counter.step; }
      p.first = first < 0 ? seen : first;
      p.n = n;
      p.w = w;
      p.times = times;
      seen = p.first + (p.counter ? 1 : n);
    });
    return pages;
  }
  C.paginate = paginate;

  // ------------------------------------------------------------------ screen on, events
  var live = null;          // the open reader or counter: {listeners, timers, dead}
  function on(target, type, fn) { target.addEventListener(type, fn); live.listeners.push([target, type, fn]); }
  function bridge() { return window.MoBridge || null; }
  function keepOn(v) {
    var b = bridge();
    if (b && typeof b.keepScreenOn === 'function') { try { b.keepScreenOn(!!v); } catch (e) { MX.err(e); } return; }
    var L = live;
    if (!L) return;
    if (!v) { if (L.lock) { try { L.lock.release().catch(function () { /* ignore */ }); } catch (e) { /* ignore */ } L.lock = null; } return; }
    try {
      if (navigator.wakeLock && !document.hidden) {
        navigator.wakeLock.request('screen').then(function (lock) {
          if (L.dead) lock.release().catch(function () { /* ignore */ }); else L.lock = lock;
        }).catch(function () { /* not allowed: nothing to do */ });
      }
    } catch (e) { MX.err(e); }
  }
  function begin() {
    C.hide();
    live = { listeners: [], cleanups: [], timer: null, resize: null, dead: false, lock: null };
    on(document, 'visibilitychange', function () { if (!document.hidden) keepOn(true); });
    keepOn(true);
    return live;
  }
  C.hide = function () {
    if (!live) return;
    var L = live;
    keepOn(false);
    L.dead = true;
    clearTimeout(L.timer); clearTimeout(L.resize);
    L.cleanups.forEach(function (f) { f(); });
    L.listeners.forEach(function (x) { x[0].removeEventListener(x[1], x[2]); });
    live = null;
  };
  function modalOpen() { return !!document.querySelector('#layer .modal-bg'); }
  function onButton(e) { return e.target && e.target.closest && e.target.closest('button, a, input'); }

  // ------------------------------------------------------------------ the list
  var opened = {};          // the groups shown in full, while the app runs (返回 comes back to the same list)
  var FOLD = 3;
  function sutras() {
    var seen = {}, out = [];
    Lib.texts('buddhist').concat(Lib.chantIds().map(function (id) { return Lib.entry(id); })).forEach(function (e) {
      if (e && !seen[e.id]) { seen[e.id] = true; out.push(e); }
    });
    return out;
  }
  function isMantra(e) { return /-zhou$/.test(e.id) || e.kind === 'mantra'; }
  function minutes(chars, pace) { return MX.t('約 {n} 分鐘', { n: Math.max(1, Math.ceil(chars / pace)) }); }
  function textMeta(id, chars, pace) {
    var p = position(id), done = tally(id).total, meta = chars ? [minutes(chars, pace)] : [];
    if (p && !p.e && p.pgs && (p.pg > 1 || p.r > 1)) meta.push(MX.t('繼續：第 {n} / {total} 頁', { n: p.pg, total: p.pgs }));
    if (done) meta.push(MX.t('已誦 {n} 遍', { n: done }));
    return meta.join(' · ');
  }
  function row(attrs, title, meta, hash, sc) {
    var o = { type: 'button', class: 'chrow', onclick: function () { location.hash = hash; } };
    Object.keys(attrs).forEach(function (k) { o[k] = attrs[k]; });
    return h('button', o, [h('span', { class: 't', style: 'font-family:' + MX.Draw.uiFam(sc) }, [Lib.bi(title, true, sc)]),
      meta ? h('span', { class: 'm', 'data-role': 'meta', text: meta }) : null]);
  }
  // a heading and its rows; with `limit`, the rows beyond it wait behind 顯示全部
  function group(box, key, title, rows, limit) {
    box.innerHTML = '';
    if (!rows.length) return;
    box.appendChild(h('h2', { text: title }));
    rows.forEach(function (r) { box.appendChild(r); });
    if (!limit || rows.length <= limit + 1 || opened[key]) return;
    var rest = rows.slice(limit);
    rest.forEach(function (r) { r.hidden = true; });
    var more = h('button', { type: 'button', class: 'chmore', 'data-act': 'all', text: MX.t('顯示全部（{n}）', { n: rows.length }), onclick: function () {
      opened[key] = true;
      rest.forEach(function (r) { r.hidden = false; });
      more.parentNode.removeChild(more);
      try { rest[0].focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    } });
    box.appendChild(more);
  }
  function hashOf(id) {
    var m = /^(name|item|service):(.*)$/.exec(id);
    if (!m) return '#/chant/' + encodeURIComponent(id);
    return '#/chant/' + m[1] + '/' + encodeURIComponent(m[2]) + (m[1] === 'service' ? '/go' : '');
  }
  // a chant file that is not on the device (offline after an incomplete download): said plainly, with 重試 and, on a screen of its own, 返回
  function missing(el, back) {
    var retry = h('button', { type: 'button', class: 'on big', 'data-act': 'retry', text: MX.t('重試'), onclick: function () {
      retry.disabled = true;
      (Lib.chantFailed ? Lib.loadChantManifest() : Promise.resolve()).then(MX.route);
    } });
    el.appendChild(h('div', { 'data-role': 'text-error' }, [
      h('p', { class: 'note b', text: MX.t('部分誦經資料未能載入。請連上網路後按「重試」。') }),
      h('div', { class: 'btnrow' }, [retry, back ? h('button', { type: 'button', class: 'big', 'data-act': 'back', text: MX.t('返回'), onclick: function () { MX.nav.back(back); } }) : null])]));
  }
  C.list = function (root) {
    var el = MX.Screens.ui.screen(root, MX.t('誦經 · 念佛'), '#/');
    el.setAttribute('data-screen', 'chant');
    var sc = cfg().script, pace = cfg().pace;
    function box(role) { var b = h('div', { 'data-role': role }); el.appendChild(b); return b; }
    var error = box('chant-error'), resume = box('chant-resume'), jumps = box('chant-jump'), services = box('chant-services'), texts = box('chant-texts'), verses = box('chant-verses');
    var own = Object.keys(Lib.chantOwn).map(function (id) { return Lib.chantOwn[id]; });
    function ofKind(k) { return own.filter(function (t) { return t.kind === k; }); }
    function textRow(e) { return row({ 'data-text': e.id }, e.title, textMeta(e.id, e.chars, pace), hashOf(e.id), sc); }
    var all = sutras().concat(ofKind('sutra'), ofKind('mantra'));
    var sutraBox = h('div', { 'data-group': 'sutra' }), mantraBox = h('div', { 'data-group': 'mantra' });
    texts.appendChild(sutraBox);
    texts.appendChild(mantraBox);
    group(sutraBox, 'sutra', MX.t('經#chant'), all.filter(function (e) { return !isMantra(e); }).map(textRow));
    group(mantraBox, 'mantra', MX.t('咒'), all.filter(isMantra).map(textRow), FOLD);
    group(verses, 'verse', MX.t('讚偈'), ofKind('verse').map(textRow), FOLD);
    var names = h('div', { class: 'chnames', 'data-role': 'chant-names' }), head = h('h2', { text: MX.t('念佛') });
    head.hidden = true;
    el.appendChild(head);
    el.appendChild(names);

    // 繼續: what was open last, once its title is known
    function showResume(rites, list) {
      var id = lastOpened(), m, title = null, meta = '';
      if (!id) return;
      m = /^(name|item|service):(.*)$/.exec(id);
      if (!m) {
        var e = Lib.entry(id) || Lib.chantOwn[id];
        if (e) { title = e.title; meta = textMeta(id, e.chars, pace); }
      } else if (m[1] === 'name') {
        var n = rites && (rites.names || []).filter(function (x) { return x.id === m[2]; })[0];
        if (n) { title = { trad: n.trad, simp: n.simp || n.trad, en: n.en }; meta = MX.t('今日 {a} · 累計 {b}', { a: tally(id).today, b: tally(id).total }); }
      } else if (m[1] === 'item') {
        var it = rites && rites.items && rites.items[m[2]];
        if (it) { title = it.title; meta = textMeta(id, 0, pace); }
      } else {
        var sv = list.filter(function (x) { return x.id === m[2]; })[0], p = position(id);
        if (sv) {
          title = sv.title;
          var st = p && !p.e && sv.steps[p.step];
          meta = st ? MX.t('繼續：{step}', { step: Lib.ts(st.title, sc) }) : textMeta(id, 0, pace);
        }
      }
      if (title) group(resume, 'resume', MX.t('繼續'), [row({ 'data-resume': id }, title, meta, hashOf(id), sc)]);
    }
    var failed = Lib.chantFailed;
    var soft = function (p, v) { return p.catch(function (e) { MX.err(e); failed = true; return v; }); };
    Promise.all([soft(Lib.getRites(), null), soft(Lib.getServices(), [])]).then(function (r) {
      if (!el.parentNode) return;
      if (failed) missing(error);
      var rites = r[0], list = r[1], used = {};
      list.forEach(function (sv) {
        sv.steps.forEach(function (st) { var p = st.ref && Data.parseRef(st.ref); if (p && p.kind === 'own') used[p.id] = true; });
      });
      var rows = list.map(function (sv) {
        var done = tally('service:' + sv.id).total;
        return row({ 'data-service': sv.id }, sv.title, done ? MX.t('已誦 {n} 遍', { n: done }) : (MX.I18n.isEn() && sv.desc.en ? sv.desc.en.split(/\.(\s|$)/)[0] : Lib.zh(sv.desc, sc).split('。')[0]),
          '#/chant/service/' + encodeURIComponent(sv.id), sc);
      }).concat(ofKind('service').filter(function (t) { return !used[t.id]; }).map(textRow));
      group(services, 'service', MX.t('法會與功課'), rows, 6);
      var items = rites && rites.items ? Object.keys(rites.items).map(function (k) {
        return row({ 'data-item': k }, rites.items[k].title, textMeta('item:' + k, 0, pace), hashOf('item:' + k), sc);
      }) : [];
      group(verses, 'verse', MX.t('讚偈'), items.concat(ofKind('verse').map(textRow)), FOLD);
      if (rites && rites.names && rites.names.length) {
        head.hidden = false;
        rites.names.forEach(function (n) {
          var t = tally('name:' + n.id);
          names.appendChild(row({ 'data-name': n.id }, { trad: n.trad, simp: n.simp || n.trad, en: n.en }, MX.t('今日 {a} · 累計 {b}', { a: t.today, b: t.total }), hashOf('name:' + n.id), sc));
        });
      }
      showResume(rites, list);
      // one button per group, so that nothing far down the list has to be scrolled for
      jumps.className = 'chjump';
      jumps.innerHTML = '';
      [['service', MX.t('法會#jump'), services], ['sutra', MX.t('經#chant'), sutraBox], ['mantra', MX.t('咒'), mantraBox], ['verse', MX.t('讚偈'), verses], ['name', MX.t('念佛#jump'), head]].forEach(function (j) {
        var target = j[2];
        if (target === head ? head.hidden : !target.firstChild) return;
        jumps.appendChild(h('button', { type: 'button', 'data-jump': j[0], text: j[1], onclick: function () { target.scrollIntoView(true); } }));
      });
      MX.nav.restore();       // the rows arrive after the screen: a kept scroll position can only now be reached
    }).catch(function (e) { MX.err(e); });
  };

  // ------------------------------------------------------------------ one 法會: what it is and its steps
  function stepChars(st, rites) {
    var p = Data.parseRef(st.ref);
    if (!p) return 0;
    var times = st.times || 1;
    if (p.kind === 'item') {
      var it = rites && rites.items && rites.items[p.id];
      return it ? cjkLen(it.body.trad) * (st.times || it.times || 1) : 0;
    }
    if (p.kind === 'own') {
      var t = Lib.chantOwn[p.id];
      if (!t) return 0;
      if (!p.sec) return t.chars * times;
      return (t.sections || []).reduce(function (n, x) { return n + (x[0] === p.sec ? x[1] : 0); }, 0) * times;
    }
    var e = Lib.entry(p.id);
    return e && !p.sec ? e.chars * times : 0;
  }
  C.service = function (root, id) {
    var el = MX.Screens.ui.screen(root, MX.t('法會與功課'), '#/chant');
    el.setAttribute('data-screen', 'chant-service');
    el.setAttribute('data-service', id);
    var sc = cfg().script, pace = cfg().pace;
    var failed = Lib.chantFailed;
    var soft = function (p, v) { return p.catch(function (e) { MX.err(e); failed = true; return v; }); };
    Promise.all([soft(Lib.getServices(), []), soft(Lib.getRites(), null)]).then(function (r) {
      if (!el.parentNode) return;
      if (failed) { missing(el, '#/chant'); return; }
      var sv = r[0].filter(function (s) { return s.id === id; })[0];
      if (!sv) { location.hash = '#/chant'; return; }
      el.appendChild(h('h2', { class: 'chsvtitle', 'data-role': 'service-title', style: 'font-family:' + MX.Draw.uiFam(sc) }, [Lib.bi(sv.title, true, sc)]));
      var desc = MX.I18n.isEn() && sv.desc.en ? sv.desc.en : Lib.zh(sv.desc, sc);
      el.appendChild(h('p', { class: 'chdesc', 'data-role': 'service-desc', text: desc }));
      var base = '#/chant/service/' + encodeURIComponent(id) + '/', p = position('service:' + id);
      if (p && !p.e && p.step !== undefined && sv.steps[p.step] && (p.pg > 1)) {
        el.appendChild(h('button', { type: 'button', class: 'chrow on', 'data-act': 'resume', onclick: function () { location.hash = base + 'go'; } }, [
          h('span', { class: 't', text: MX.t('繼續') }),
          h('span', { class: 'm', 'data-role': 'meta', text: placeWords(p) })]));
      }
      var held = p && !p.e && p.h;
      if (held && sv.steps[held.step]) {
        el.appendChild(h('button', { type: 'button', class: 'chrow', 'data-act': 'held', onclick: function () {
          savePosition('service:' + id, held);
          location.hash = base + 'go';
        } }, [h('span', { class: 't', text: MX.t('上次讀到') }), h('span', { class: 'm', 'data-role': 'meta', text: placeWords(held) })]));
      }
      function placeWords(at) { return Lib.ts(sv.steps[at.step].title, sc) + ' · ' + MX.t('第 {n} / {total} 頁', { n: at.pg, total: at.pgs }); }
      var box = h('div', { 'data-role': 'chant-steps' });
      sv.steps.forEach(function (st, k) {
        var meta, tw = timesWord(st.times || 1, sc);
        if (st.name) meta = MX.t('念佛 {n} 分鐘', { n: st.minutes });
        else { var n = stepChars(st, r[1]); meta = n ? minutes(n, pace) : ''; }
        var title = tw ? { trad: st.title.trad + '　' + timesWord(st.times, 'trad'), simp: st.title.simp + '　' + timesWord(st.times, 'simp'), en: st.title.en } : st.title;
        box.appendChild(row({ 'data-step': String(k + 1) }, title, meta, base + (k + 1), sc));
      });
      el.appendChild(box);
      MX.nav.restore();
    }).catch(function (e) { MX.err(e); });
  };

  // ------------------------------------------------------------------ the reader
  C.reader = function (root, textId, sectionId) {
    var back = textId.indexOf('service:') === 0 ? '#/chant/service/' + encodeURIComponent(textId.slice(8)) : '#/chant';
    if (!Data.exists(textId)) {
      if (!Lib.chantFailed) { location.hash = '#/chant'; return null; }
      var lost = h('div', { class: 'screen', 'data-screen': 'chant-read' });
      root.appendChild(lost);
      missing(lost, '#/chant');
      return null;
    }
    var L = begin();
    var el = h('div', { class: 'chant', 'data-screen': 'chant-read', 'data-text': textId });
    root.appendChild(el);
    el.appendChild(h('div', { class: 'note', 'data-role': 'loading', text: MX.t('載入中…') }));
    return Data.load(textId).then(function (doc) {
      if (L.dead) return;
      el.innerHTML = '';
      openReader(L, el, doc, sectionId, back);
      if (doc.partial) MX.toast(MX.t('部分誦經資料未能載入（注音或前後加誦）。連上網路後重開即可。'), 6000);
    }).catch(function (e) {
      MX.err(e);
      if (L.dead) return;
      el.innerHTML = '';
      missing(el, back);
      MX.nav.restore();
    });
  };

  function openReader(L, el, doc, sectionId, back) {
    var textId = doc.id, rites = doc.rites, steps = doc.steps;
    // a 法會 is said once through, with its own pieces: no 遍數 and no 前後加誦 there
    function conf() {
      var c = cfg();
      if (steps) { c.rounds = 1; c.rites = false; }
      return c;
    }
    var S = {
      cfg: conf(), parts: null, pages: null, g: null, built: '', r: 1, p: 'main', c: 0, u: null, done: 0, closing: false, end: false, idx: 0, list: [],
      paused: false, painted: 0, counted: [], sessions: {}
    };
    var counter = null;          // the 念佛 page on show
    remember(textId);
    var saved = position(textId);
    if (saved && !saved.e) { S.r = saved.r || 1; S.p = saved.p || 'main'; S.c = saved.c || 0; S.u = saved.u || null; S.done = saved.d || 0; S.closing = !!saved.x; S.counted = saved.dn || []; }
    else if (!saved) S.p = null;           // never read: start at the very beginning (前後加誦 included)
    if (saved && saved.e) S.p = null;
    S.held = (saved && !saved.e && saved.h) || null;        // a 法會: the place read to before a step was tapped, kept until it is reached again
    if (saved && saved.e && history.state && history.state.chantEnd === textId) {
      S.end = true; S.r = S.done = saved.r || 1; S.p = saved.p || 'main'; S.c = saved.c || 0; S.u = saved.u || null; S.closing = !!saved.x;
    }

    // ---- the frame: top bar, the page, the footer
    var title = h('div', { class: 'chtitle' });
    var roundBox = h('span', { class: 'chround', 'data-role': 'round' });
    var autoBtn = h('button', { type: 'button', class: 'chauto', 'data-act': 'auto', onclick: function () { togglePause(); autoBtn.blur(); } });
    var smaller = h('button', { type: 'button', 'data-act': 'smaller', text: 'A－', 'aria-label': MX.t('縮小字'), onclick: function () { resize(-1); } });
    var bigger = h('button', { type: 'button', 'data-act': 'bigger', text: 'A+', 'aria-label': MX.t('放大字'), onclick: function () { resize(1); } });
    var tocBtn = doc.sections.length > 1 ? h('button', { type: 'button', 'data-act': 'toc', text: MX.t('目錄'), onclick: openToc }) : null;
    var bar = h('div', { class: 'chbar' }, [
      h('button', { type: 'button', class: 'backbtn', 'data-act': 'back', text: MX.t('返回'), onclick: function () { MX.nav.back(back); } }),
      h('div', { class: 'chinfo' }, [title, h('div', { class: 'chstate' }, [roundBox, autoBtn])]),
      smaller, bigger, tocBtn,
      h('button', { type: 'button', 'data-act': 'options', text: MX.t('選項'), onclick: openOptions })]);
    var page = h('div', { class: 'chpage', 'data-role': 'page' });
    var stage = h('div', { class: 'chstage', 'data-role': 'stage' }, [page]);
    var pageNo = h('span', { class: 'chno', 'data-role': 'pageno' });
    var next = h('span', { class: 'chpeek', 'data-role': 'next' });
    var prevBtn = h('button', { type: 'button', class: 'chflip', 'data-act': 'prev', text: MX.t('上一頁'), onclick: function () { flip(-1); prevBtn.blur(); } });
    var nextBtn = h('button', { type: 'button', class: 'chflip', 'data-act': 'next', text: MX.t('下一頁'), onclick: function () { flip(1); nextBtn.blur(); } });
    var btnRow = h('div', { class: 'chflips' }, [prevBtn, nextBtn]);        // in place before the stage is measured
    el.appendChild(bar);
    el.appendChild(stage);
    el.appendChild(h('div', { class: 'chfoot' }, [h('div', { class: 'chline' }, [pageNo, next]), btnRow]));

    function dir() { return S.cfg.dir || (S.cfg.script === 'simp' ? 'h' : 'v'); }
    function orient() { return window.innerWidth > window.innerHeight ? 'land' : 'port'; }
    function defaultSize() {
      var v = Math.max(MX.Device.isPhone() ? 32 : 28, Math.round(Math.min(window.innerWidth, window.innerHeight) / 16));       // held in the hand a phone needs the larger floor
      return SIZES.reduce(function (a, b) { return Math.abs(b - v) < Math.abs(a - v) ? b : a; });
    }
    // the size chosen for this orientation, else the one chosen for the other (a page that cannot hold it takes a smaller one, geometry)
    function size() {
      var o = orient(), v = S.cfg.size[o];
      if (SIZES.indexOf(v) < 0) v = S.cfg.size[o === 'port' ? 'land' : 'port'];
      return SIZES.indexOf(v) >= 0 ? v : defaultSize();
    }

    // ---- text, parts, pages
    function ritesOn() { return S.cfg.rites && hasRites(); }
    function buildParts() {
      var ded = MX.Closing.dedOf(MX.Closing.chantDed()), line = MX.Closing.dedLine(S.cfg.script, ded, true), fold = S.cfg.lead === 'hide';
      var key = S.cfg.script + '|' + (ritesOn() ? 1 : 0) + '|' + line + '|' + (fold ? 1 : 0);
      if (S.built === key) return;
      S.built = key;
      var auto = ded && doc.def;          // 迴向給 closes a sutra even with 前後加誦 off
      S.parts = {
        pre: ritesOn() ? ritesPart(rites, textId, 'before', S.cfg.script, null, false, doc.def) : emptyPart(),
        main: mainPart(doc, S.cfg.script, { fold: fold, ded: ded, title: ritesOn() }),
        post: ritesOn() || auto ? ritesPart(rites || {}, textId, 'after', S.cfg.script, ded, !ritesOn(), doc.def) : emptyPart()
      };
    }
    function hasRites() { return !steps && !!rites && (riteIds(rites, textId, 'before', doc.def).length > 0 || riteIds(rites, textId, 'after', doc.def).length > 0); }
    function hasRuby() { return ['pre', 'main', 'post'].some(function (k) { return S.parts[k].has[S.cfg.rt]; }); }
    function layout() {
      buildParts();
      var W = stage.clientWidth - 2 * PAD, H = stage.clientHeight - 2 * PAD;
      var g = S.g = geometry({ w: Math.max(60, W), h: Math.max(60, H), size: size(), dir: dir(), ruby: S.cfg.show !== 'none' && hasRuby() });
      S.pages = {};
      ['pre', 'main', 'post'].forEach(function (k) {
        S.pages[k] = paginate(S.parts[k].items, g, S.cfg.layout === 'compact');
        S.pages[k].forEach(function (p) { p.part = k; });
      });
    }
    var PAD = 10;

    // the pages of round r in order: 前 only before the first round, 後 only after the last
    function isLast(r) { return S.cfg.rounds > 0 ? r >= S.cfg.rounds : S.closing; }
    function listOf(r) {
      var a = r === 1 ? S.pages.pre.slice() : [];
      a = a.concat(S.pages.main);
      return isLast(r) ? a.concat(S.pages.post) : a;
    }
    // Where a page starts: its first character (S.c), and for a page of headings and cues only, which has no character of its own and shares
    // S.c with the next page, also its first line [item, offset] (S.u). The page shown when leaving is the page shown on return, at any size.
    function holds(page, u) {
      return page.lines.some(function (ln) {
        if (ln.head) return ln.id === u[0] && u[1] >= ln.at && u[1] < ln.at + ln.text.length;
        return ln.segs.some(function (s) { return s.id === u[0] && u[1] >= s.from && u[1] < s.to; });
      });
    }
    function after1(page, id) { return page.lines.some(function (ln) { return (ln.head ? ln.id : ln.segs[ln.segs.length - 1].id) > id; }); }
    function mark(page) {
      var ln = page.lines[0];
      if (page.n || page.counter || !ln) return null;
      return ln.head ? [ln.id, ln.at] : [ln.segs[0].id, ln.segs[0].from];
    }
    // the page of the current list that holds line u, else character c, of part p
    function find(list, p, c, u) {
      var at = -1, i;
      // the line decides, not the character count (folded parts are on no page); a line that is folded away: the next one that is shown
      if (u) {
        var next = -1;
        for (i = 0; i < list.length; i++) {
          if (list[i].part !== p) continue;
          if (holds(list[i], u)) return i;
          if (next < 0 && after1(list[i], u[0])) next = i;
        }
        if (next >= 0) return next;
      }
      for (i = 0; i < list.length; i++) {
        if (list[i].part !== p) continue;
        if (at < 0 || list[i].first <= c) at = i;
      }
      if (at >= 0) return at;
      if (p === 'post') for (i = list.length - 1; i >= 0; i--) if (list[i].part === 'main') return i;
      for (i = 0; i < list.length; i++) if (list[i].part === 'main') return i;
      return 0;
    }
    function seek() {
      if (S.cfg.rounds > 0 && S.r > S.cfg.rounds) S.r = S.cfg.rounds;
      S.list = listOf(S.r);
      if (S.p === null) { S.idx = 0; anchor(); } else S.idx = find(S.list, S.p, S.c, S.u);
    }
    // where a flip forward from here goes (no side effects): {end} | {r, list, idx}
    function after() {
      if (S.idx + 1 < S.list.length) return { r: S.r, list: S.list, idx: S.idx + 1 };
      if (S.cfg.rounds > 0 ? S.r < S.cfg.rounds : !S.closing) return { r: S.r + 1, list: listOf(S.r + 1), idx: 0 };
      return { end: true };
    }
    function anchor() { var p = S.list[S.idx]; if (p) { S.p = p.part; S.c = p.first; S.u = mark(p); } }
    function save() {
      var v = { r: S.r, p: S.p, c: S.c, u: S.u || undefined, d: S.done, x: S.closing ? 1 : 0, e: S.end ? 1 : 0, pg: S.idx + 1, pgs: S.list.length, t: Date.now() };
      if (steps) {
        v.step = S.list[S.idx].step || 0; v.dn = S.counted;
        var held = S.held;
        if (held && (S.end || (held.r === S.r && find(S.list, held.p, held.c, held.u) === S.idx))) S.held = null;
        if (S.held) v.h = S.held;
      }
      savePosition(textId, v);
    }
    // a 法會: a whole text read through to the next step counts for that text too (once per time through)
    function leaveStep(from, to) {
      var k = from.step, st = steps && steps[k];
      if (!st || !st.tally || S.counted.indexOf(k) >= 0 || (to && to.step === k)) return;
      S.counted = S.counted.concat([k]);
      for (var i = 0; i < st.times; i++) addRound(st.tally);
    }

    function flip(d) {
      if (!S.pages) return;
      if (S.end) {
        if (d > 0) return;
        S.end = false;
      } else if (d > 0) {
        var p = S.list[S.idx], n = S.list[S.idx + 1];
        if (p && p.part === 'main' && (!n || n.part !== 'main') && S.r > S.done) { S.done = S.r; addRound(textId); }
        if (steps) leaveStep(p, n);
        var to = after();
        if (to.end) S.end = true;
        else { S.r = to.r; S.list = to.list; S.idx = to.idx; anchor(); }
      } else {
        if (S.idx > 0) S.idx--;
        else if (S.r > 1) { S.r--; S.list = listOf(S.r); S.idx = S.list.length - 1; }
        else return;
        anchor();
      }
      render();
    }

    // ---- drawing
    function phraseAt(p) {
      var items = S.parts[p.part].items, i, s;
      for (i = 0; i < p.lines.length; i++) {
        s = p.lines[i].segs && p.lines[i].segs[0];
        if (s) return items[s.u].g.slice(s.from).join('');
      }
      return p.lines.length ? p.lines[0].text.join('') : p.counter.counter.name[S.cfg.script === 'simp' ? 'simp' : 'trad'];
    }
    var widths = {}, meter = null;
    function textWidth(s) {          // width of a reading at 100 px (once per syllable)
      if (widths[s] === undefined) {
        if (!meter) { meter = document.createElement('canvas').getContext('2d'); meter.font = '100px ' + RT_FONT; }
        widths[s] = meter.measureText(s).width;
      }
      return widths[s];
    }
    function box(cls, text, x, y, w, ht, fs, extra) {
      return h('span', { class: cls, text: text, style: 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + ht + 'px;font-size:' + fs + 'px;line-height:' + ht + 'px;' + (extra || '') });
    }
    function drawPage(pg) {
      var g = S.g, part = S.parts[pg.part], vert = g.dir === 'v', readings = g.R ? part[S.cfg.rt] : null, frag = document.createDocumentFragment();
      var origin = g.w - g.c0;          // 直排: the right edge of the first column
      pg.lines.forEach(function (ln, li) {
        var lineTop = g.c0 + li * g.pitch, right = origin - li * g.pitch;
        var cross = vert ? right - g.rs - g.S : lineTop + g.rs;        // where the glyphs of this line sit across it
        function place(ch, pos, adv, fs, cls) {
          var off = Math.round((adv - fs) / 2), x, y, turn = '';
          var across = cross + Math.round((g.S - fs) / 2);
          if (vert) {
            x = across; y = Math.round(pos) + off;
            if (ROTATE.indexOf(ch) >= 0) turn = 'transform:rotate(90deg);';
            else if (S.cfg.script === 'simp' && SHIFT.indexOf(ch) >= 0) turn = 'transform:translate(55%,-55%);';
          } else { x = Math.round(pos) + off; y = across; }
          var sp = box(cls, ch, x, y, fs, fs, fs, turn);
          frag.appendChild(sp);
          return sp;
        }
        if (ln.head) {
          var fs = ln.cls ? Math.max(16, Math.round(g.S * SMALL_HEAD)) : Math.round(g.S * 0.7), adv = ln.cls ? Math.min(g.hA, Math.round(fs * 1.06)) : g.hA;
          ln.text.forEach(function (ch, i) { place(ch, g.a0 + i * adv, adv, fs, ln.cls ? 'ch ' + ln.cls : 'ch'); });
          return;
        }
        // the officiant's part: smaller, with a rule along its side
        var quiet = ln.segs.length && part.items[ln.segs[0].u].role === 'lead';
        if (quiet) {
          var len = Math.round(ln.used * g.A);
          frag.appendChild(h('span', { class: 'crule', style: vert ? 'left:' + Math.max(0, cross) + 'px;top:' + g.a0 + 'px;width:2px;height:' + len + 'px'
            : 'left:' + g.a0 + 'px;top:' + (cross + g.S - 2) + 'px;width:' + len + 'px;height:2px' }));
        }
        ln.segs.forEach(function (s) {
          var u = part.items[s.u];
          for (var i = s.from; i < s.to; i++) {
            var pos = g.a0 + (s.at + i - s.from) * g.A, k = u.i[i];
            var sp = place(u.g[i], pos, g.A, quiet ? Math.round(g.S * LEAD_SIZE) : g.S, quiet ? 'cg lead' : 'cg');
            sp.setAttribute('data-u', s.u);
            if (k < 0) continue;
            sp.setAttribute('data-i', k);
            var rd = readings && readings[k];
            if (!rd || (S.cfg.show === 'hard' && !part.hard[k])) continue;
            var fit = Math.min(1, (g.A - 2) / (textWidth(rd) * g.R / 100));
            var cx, cy;
            if (vert) { cx = right - g.rs / 2; cy = pos + g.A / 2; } else { cx = pos + g.A / 2; cy = lineTop + g.rs / 2; }
            var w = g.A - 2;
            var r = box('cr', rd, Math.round(cx - w / 2), Math.round(cy - g.rs / 2), w, g.rs, g.R,
              'font-family:' + RT_FONT.replace(/"/g, "'") + ';' + (vert || fit < 1 ? 'transform:' + (vert ? 'rotate(90deg) ' : '') + (fit < 1 ? 'scaleX(' + fit.toFixed(3) + ')' : '') + ';' : ''));
            r.setAttribute('data-r', k);
            frag.appendChild(r);
          }
        });
      });
      page.appendChild(frag);
    }
    function drawEnd() {
      var t = tally(textId);
      keepTimers(function (k) { return k.indexOf(textId + '/') === 0; });
      page.appendChild(h('div', { class: 'chend', 'data-role': 'end' }, [
        h('div', { class: 'big', style: 'font-family:' + MX.Draw.uiFam(S.cfg.script), text: MX.t('圓滿') }),
        h('div', { 'data-role': 'end-today', text: MX.t('今日 {n} 遍', { n: t.today }) }),
        h('div', { 'data-role': 'end-total', text: MX.t('累計 {n} 遍', { n: t.total }) }),
        h('div', { class: 'btnrow' }, [
          h('button', { type: 'button', class: 'on big', 'data-act': 'again', text: MX.t('再誦一次'), onclick: restart }),
          doc.lib ? h('button', { type: 'button', class: 'big', 'data-act': 'write', text: MX.t('抄寫這篇'), onclick: copyText }) : null,
          notesSection() ? h('button', { type: 'button', class: 'big', 'data-act': 'notes', text: MX.t('解說'), onclick: openNotes }) : null,
          h('button', { type: 'button', class: 'big', 'data-act': 'leave', text: MX.t('返回'), onclick: function () { MX.nav.back(back); } })])]));
    }
    // 解說 of the section the reader was opened on, else the first one that has notes
    function notesSection() {
      if (!doc.lib) return null;
      var ids = doc.lib.sections.map(function (s) { return s.id; });
      if (ids.indexOf(sectionId) >= 0) ids.unshift(sectionId);
      return ids.filter(function (id) { return Lib.hasNotes(textId, id); })[0] || null;
    }
    // leaving from the 圓滿 page: this history entry remembers it, so that 返回 comes back to it
    function keepEnd() { try { history.replaceState(Object.assign({}, history.state, { chantEnd: textId }), ''); } catch (e) { /* ignore */ } }
    function openNotes() { keepEnd(); MX.nav.go(MX.Screens.hash('notes', textId, notesSection())); }
    // 抄寫這篇: a text of one section is written at once, a longer one starts on its page (which chapter)
    function copyText(e) {
      var btn = e.currentTarget;
      keepEnd();
      if (doc.lib.sections.length > 1) { MX.nav.go(MX.Screens.hash('text', textId)); return; }
      btn.disabled = true;
      MX.Screens.write(textId, doc.lib.sections[0].id).catch(function (err) {
        btn.disabled = false; MX.err(err); MX.toast(MX.t('無法開始：{msg}', { msg: String(err && err.message || err) }));
      });
    }
    function restart() { S.end = false; S.closing = false; S.r = 1; S.done = 0; S.counted = []; S.sessions = {}; S.p = null; seek(); render(); }

    function render() {
      if (L.dead) return;
      var g = S.g, pg = S.list[S.idx];
      if (counter) { counter.stop(); counter = null; }
      page.innerHTML = '';
      page.style.cssText = 'left:' + PAD + 'px;top:' + PAD + 'px;width:' + g.w + 'px;height:' + g.h + 'px;font-family:' + MX.Draw.uiFam(S.cfg.script);
      page.setAttribute('lang', S.cfg.script === 'simp' ? 'zh-Hans' : 'zh-Hant');
      el.setAttribute('data-dir', g.dir);
      el.setAttribute('data-size', String(g.S));
      el.setAttribute('data-part', S.end ? 'end' : pg.part);
      el.setAttribute('data-page', String(S.idx + 1));
      el.setAttribute('data-pages', String(S.list.length));
      el.setAttribute('data-step', steps && !S.end ? String((pg.step || 0) + 1) : '');
      if (S.end) drawEnd(); else if (pg.counter) drawCounter(pg.counter); else drawPage(pg);
      title.textContent = Lib.zh(steps && !S.end ? steps[pg.step || 0].title : doc.title, S.cfg.script);
      title.style.fontFamily = MX.Draw.uiFam(S.cfg.script);
      roundBox.textContent = S.cfg.rounds === 1 ? '' : (S.cfg.rounds ? MX.t('第 {n} / {total} 遍', { n: S.r, total: S.cfg.rounds }) : MX.t('第 {n} 遍', { n: S.r }));
      pageNo.textContent = S.end ? '' : MX.t('第 {n} / {total} 頁', { n: S.idx + 1, total: S.list.length });
      var peek = '';
      if (!S.end) {
        var to = after();
        if (to.end) peek = MX.t('下頁：{text}', { text: MX.t('圓滿') });
        else if (to.r !== S.r) peek = MX.t('下頁（第 {n} 遍）：{text}', { n: to.r, text: phraseAt(to.list[to.idx]) });
        else peek = MX.t('下頁：{text}', { text: phraseAt(to.list[to.idx]) });
      }
      next.textContent = peek;
      // the button of the forward direction is on the side the text runs to
      btnRow.innerHTML = '';
      (g.dir === 'v' ? [nextBtn, prevBtn] : [prevBtn, nextBtn]).forEach(function (b) { btnRow.appendChild(b); });
      var nx = S.list[S.idx + 1];
      nextBtn.textContent = !S.end && pg.counter && steps && nx && nx.step !== pg.step ? MX.t('下一項') : MX.t('下一頁');
      prevBtn.disabled = !S.end && S.idx === 0 && S.r === 1;
      nextBtn.disabled = S.end;
      // A+ stops where a larger size would not show larger characters
      var at = SIZES.indexOf(size());
      smaller.disabled = at <= 0;
      bigger.disabled = at >= SIZES.length - 1 || g.S < size();
      S.painted++;
      save();
      autoStart();
    }

    var lastBox = '';
    function stageBox() { return stage.clientWidth + 'x' + stage.clientHeight; }
    // lay out, draw, and once more when the bars changed the height of the stage while they were filled
    function relayout() {
      for (var i = 0; i < 2; i++) {
        lastBox = stageBox();
        layout(); seek(); render();
        if (stageBox() === lastBox) break;
      }
    }
    function resize(d) {
      var at = SIZES.indexOf(size()), to = MX.clamp(at + d, 0, SIZES.length - 1);
      if (d < 0 && S.g && S.g.S < size()) { while (to > 0 && SIZES[to] >= S.g.S) to--; }
      if (to === at) return;
      var m = {};
      Object.keys(S.cfg.size).forEach(function (k) { m[k] = S.cfg.size[k]; });
      m[orient()] = SIZES[to];
      change({ size: m });
    }
    function change(patch) {
      saveCfg(patch);
      S.cfg = conf();
      if (patch.rounds !== undefined) S.closing = false;
      if (S.end) S.end = false;
      relayout();
    }

    // ---- 自動翻頁: the page turns after its characters at the chosen pace
    function auto() { return S.cfg.auto && !S.end; }
    function autoStart() {
      clearTimeout(L.timer);
      L.timer = null;
      var run = auto() && !S.paused && !document.hidden && !modalOpen() && !(S.list[S.idx] && S.list[S.idx].counter), ms = 0;
      if (run) {
        ms = Math.max(1500, Math.round(S.list[S.idx].w / S.cfg.pace * 60000));
        L.timer = setTimeout(function () { flip(1); }, ms);
      }
      autoBtn.hidden = !auto();
      autoBtn.textContent = S.paused ? MX.t('已暫停') : MX.t('自動翻頁中');
      autoBtn.className = 'chauto' + (S.paused ? ' on' : '');
      autoBtn.setAttribute('aria-pressed', S.paused ? 'true' : 'false');
      el.setAttribute('data-auto', !auto() ? 'off' : (S.paused ? 'paused' : (run ? 'run' : 'wait')));
      el.setAttribute('data-auto-ms', String(ms));
    }
    function togglePause() { S.paused = !S.paused; autoStart(); }
    // 念佛 as a step: the counter on the page itself, by the step's minutes (changed with 目標, for this time through)
    function drawCounter(it) {
      var seg = it.counter, key = String(it.at), sess = S.sessions[key] || (S.sessions[key] = newSession(seg.minutes, textId + '/' + (steps ? it.step : it.at)));
      var host = h('div', { class: 'chcount chstep', 'data-name': seg.name.id });
      page.appendChild(host);
      counter = counterView(L, host, seg.name, sess, { embedded: true, script: S.cfg.script, rt: S.cfg.rt });
    }

    // ---- sheets
    function sheet(o) {
      var m = MX.sheet({ title: o.title, body: o.body, role: o.role, onClose: function () { if (!L.dead) autoStart(); } });
      autoStart();
      return m;
    }
    function openToc() {
      var list = h('div', { class: 'chtoc' }), m, here = null, now = null, c = S.list[S.idx];
      // the section on show: the last one that starts at or before this page
      if (!S.end && c.part === 'main') doc.sections.forEach(function (s) {
        var at = S.parts.main.starts[s.id];
        if (at !== undefined && at <= c.first + Math.max(0, c.n - 1) && (now === null || at > S.parts.main.starts[now] || (at === S.parts.main.starts[now]))) now = s.id;
      });
      doc.sections.forEach(function (s) {
        var b = h('button', { type: 'button', class: s.depth ? 'sub' : '', 'data-section': s.id, style: 'font-family:' + MX.Draw.uiFam(S.cfg.script), text: Lib.zh(s.title, S.cfg.script), onclick: function () {
          m.close(); jump(s.id);
        } });
        if (s.id === now) { b.className += ' on'; b.setAttribute('aria-current', 'true'); here = b; }
        list.appendChild(b);
      });
      m = sheet({ title: MX.t('目錄'), body: list, role: 'chant-toc' });
      if (here) here.scrollIntoView({ block: 'center' });
    }
    // a section's first page, headings and cues included
    function goSection(sid) { S.p = 'main'; S.c = S.parts.main.starts[sid]; var it = S.parts.main.items[S.parts.main.at[sid]]; S.u = it ? [it.id === undefined ? S.parts.main.at[sid] : it.id, 0] : null; }
    function jump(sid) {
      var start = S.parts.main.starts[sid];
      if (start === undefined) return;
      S.end = false; goSection(sid);
      seek();
      render();
    }
    function dedNow() { if (!L.dead) { if (S.end) S.end = false; relayout(); } }
    var dedLater = MX.debounce(dedNow, 350);
    // 迴向給, and 祝願 only once there is a name. The row under a field being typed in is added or taken away; the field itself is never drawn again.
    function dedOptions(body) {
      var st = MX.Model.settings, rows = MX.Form.dedRows(MX.Form.dedChant(st), function (k) { MX.Model.saveSettings(); if (k === 'dedTo') { wish(); dedLater(); } else dedNow(); });
      var note = h('div', { class: 'note', 'data-role': 'ded-note', text: MX.t('圓滿時接在迴向偈後，不影響抄經落款。名字只存在這部裝置，不會上傳（備份裡會有）。') });
      body.appendChild(rows[0]);
      body.appendChild(note);
      function wish() {
        var named = !!String(MX.Closing.chantDed().to || '').trim();
        if (named && !rows[1].parentNode) body.insertBefore(rows[1], note);
        else if (!named && rows[1].parentNode) body.removeChild(rows[1]);
        note.hidden = !named;
      }
      wish();
    }
    function openOptions() {
      var body = h('div'), m;
      function row(into, label, opts, value, key, fn) {
        into.appendChild(MX.Form.row(label, MX.Form.seg(opts, value, function (v) { fn(v); paint(); }), key));
      }
      // the sheet is drawn again after each change (rows come and go): the button that had the focus gets it back
      function paint() {
        var f = body.contains(document.activeElement) ? document.activeElement : null, fr = f && f.closest('.frow'), key = fr && fr.getAttribute('data-k'), act = f && f.getAttribute('data-act');
        draw();
        if (!f) return;
        var to = act ? body.querySelector('[data-act="' + act + '"]') : null;
        if (!to && key) to = body.querySelector('[data-k="' + key + '"] button.on');
        if (to) { try { to.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      }
      function draw() {
        body.innerHTML = '';
        var c = S.cfg;
        if (!steps) row(body, '遍數', ROUNDS.map(function (n) { return [n, n ? String(n) : '不限']; }), c.rounds, 'rounds', function (v) { change({ rounds: v }); });
        if (hasRuby()) {
          row(body, '注音', [['none', '無#kind'], ['hard', '難字'], ['all', '全部']], c.show, 'show', function (v) { change({ show: v }); });
          if (c.show !== 'none') row(body, '讀音', [['jy', '粵拼'], ['py', '拼音']], c.rt, 'rt', function (v) { change({ rt: v }); });
        }
        row(body, '自動翻頁', [[true, '開'], [false, '關']], c.auto, 'auto', function (v) { S.paused = false; change({ auto: v }); });
        if (c.auto) {
          var pace = function (d) { change({ pace: MX.clamp(S.cfg.pace + d, PACE_MIN, PACE_MAX) }); paint(); };
          body.appendChild(MX.Form.row('速度', h('div', { class: 'chpace' }, [
            h('button', { type: 'button', 'data-act': 'slower', text: '－', 'aria-label': MX.t('放慢'), disabled: c.pace <= PACE_MIN ? true : null, onclick: function () { pace(-PACE_STEP); } }),
            h('span', { 'data-role': 'pace', text: MX.t('{n} 字 / 分', { n: c.pace }) }),
            h('button', { type: 'button', 'data-act': 'faster', text: '＋', 'aria-label': MX.t('加快'), disabled: c.pace >= PACE_MAX ? true : null, onclick: function () { pace(PACE_STEP); } })]), 'pace'));
        }
        if (hasRites()) row(body, '前後加誦', [[true, '開'], [false, '關']], c.rites, 'rites', function (v) { change({ rites: v }); });
        if (doc.segs.some(function (x) { return x.role === 'lead'; })) row(body, '法師念的部分', [['show', '顯示'], ['hide', '收起']], c.lead, 'lead', function (v) { change({ lead: v }); });
        dedOptions(body);
        var more = [];
        var box = { appendChild: function (n) { more.push(n); } };
        row(box, '方向', [['v', '直排'], ['h', '橫排']], dir(), 'dir', function (v) { change({ dir: v }); });
        row(box, '繁簡', [['trad', '繁體'], ['simp', '简体']], c.script, 'script', function (v) { change({ script: v }); });
        row(box, '排法', [['compact', '緊湊'], ['line', '一句一行']], c.layout, 'layout', function (v) { change({ layout: v }); });
        body.appendChild(MX.Form.adv('chant', more));
        var acts = h('div', { class: 'btnrow' }, [h('button', { type: 'button', 'data-act': 'restart', text: MX.t('從頭開始'), onclick: function () { m.close(); restart(); } })]);
        if (!c.rounds && S.pages.post.length) {       // 不限 has no last round: the closing pieces are asked for
          acts.appendChild(h('button', { type: 'button', 'data-act': 'closing', text: MX.t('迴向圓滿'), onclick: function () {
            m.close(); S.end = false; S.closing = true; S.p = 'post'; S.c = 0; S.u = [0, 0]; seek(); render();
          } }));
        }
        body.appendChild(acts);
      }
      draw();
      m = sheet({ title: MX.t('選項'), body: body, role: 'chant-options' });
    }

    // ---- input: tap zones, swipes, keys
    var down = null;
    on(stage, 'pointerdown', function (e) { down = onButton(e) || e.button > 0 ? null : { x: e.clientX, y: e.clientY }; });
    on(stage, 'pointercancel', function () { down = null; });
    on(stage, 'pointerup', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      var vert = S.g.dir === 'v';
      if (Math.abs(dx) > 40 || Math.abs(dy) > 40) {
        // 直排 is a right-bound book: the next page is drawn in from the left (finger moves right); 橫排 the other way; up = next in both
        if (Math.abs(dx) >= Math.abs(dy)) flip((dx > 0) === vert ? 1 : -1); else flip(dy < 0 ? 1 : -1);
        return;
      }
      if (S.end) return;
      if (counter) { counter.add(1); return; }
      if (auto()) { togglePause(); return; }
      var r = stage.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
      flip((vert ? f < 2 / 3 : f > 1 / 3) ? 1 : -1);
    });
    on(document, 'keydown', function (e) {
      if (modalOpen() || e.ctrlKey || e.metaKey || e.altKey || !S.g) return;
      var k = e.key, vert = S.g.dir === 'v', d = 0;
      if (k === 'PageDown' || k === 'ArrowDown' || k === ' ' || k === 'AudioVolumeDown' || e.keyCode === 25) d = 1;
      else if (k === 'PageUp' || k === 'ArrowUp' || k === 'AudioVolumeUp' || e.keyCode === 24) d = -1;
      else if (k === 'ArrowLeft') d = vert ? 1 : -1;
      else if (k === 'ArrowRight') d = vert ? -1 : 1;
      else return;
      e.preventDefault();
      if (counter) { if (!e.repeat) counter.add(1); return; }          // on a 念佛 page the keys count; 上一頁 / 下一項 and swipes turn
      flip(d);
    });
    on(window, 'mo-key', function (e) {
      if (modalOpen()) return;
      if (counter) { if (e.detail === 'next' || e.detail === 'prev') counter.add(1); return; }
      if (e.detail === 'next') flip(1); else if (e.detail === 'prev') flip(-1);
    });
    on(document, 'visibilitychange', function () { if (S.g) autoStart(); });
    function onResize() {
      clearTimeout(L.resize);
      L.resize = setTimeout(function () {
        if (L.dead || stageBox() === lastBox) return;
        S.cfg = conf();
        relayout();
      }, 150);
    }
    on(window, 'resize', onResize);
    on(window, 'orientationchange', onResize);

    // ---- start
    buildParts();
    var starts = S.parts.main.starts;
    if (steps) {
      // #/chant/service/<id>/<step> starts that step; /go goes on where it was
      var k = parseInt(sectionId, 10);
      if (k >= 1 && starts['s' + k] !== undefined) {
        if (!S.held && saved && !saved.e && saved.pg > 1) { S.held = Object.assign({}, saved); delete S.held.h; }
        S.end = false; S.r = 1; S.done = 0; S.counted = S.counted.filter(function (x) { return x < k - 1; });
        if (k > 1) goSection('s' + k); else S.p = null;
      }
      MX.nav.amend('#/chant/service/' + encodeURIComponent(textId.slice(8)) + '/go');
    } else if (sectionId) {
      if (starts[sectionId] !== undefined) {
        var secs = doc.sections.map(function (s) { return s.id; });
        // the first section of a text is its beginning (with 前後加誦 before it)
        S.end = false;
        if (secs.indexOf(sectionId) > 0) goSection(sectionId); else S.p = null;
      }
      MX.nav.amend('#/chant/' + encodeURIComponent(textId));
    }
    relayout();

    // test hooks: page data without drawing, go to a page of the current round
    C.test = {
      state: function () { return { r: S.r, part: S.p, c: S.c, idx: S.idx, pages: S.list.length, done: S.done, end: S.end, closing: S.closing, g: S.g, painted: S.painted }; },
      go: function (i) { S.end = false; S.idx = MX.clamp(i, 0, S.list.length - 1); anchor(); render(); },
      flip: flip,
      parts: function () { return S.parts; },
      pages: function () { return S.list; }
    };
  }

  // ------------------------------------------------------------------ 念佛 counter
  // A goal: 108 一輪, or minutes by the clock. The time runs from the first tap, waits while the screen is hidden or a sheet is open, and is shown once a minute.
  // Timed 念佛 is kept for the day under `store`: left and opened again it goes on with the time that is left (kept: 重新開始 is offered).
  function newSession(goal, store) {
    var s = { goal: goal || 0, def: goal || 0, ms: 0, at: 0, on: false, done: false, kept: false, store: store };
    var v = get(TIMER_KEY)[store];
    if (v && v.d === today() && v.def === s.def) { s.goal = v.g; s.ms = v.ms; s.done = !!v.done; s.on = !s.done; s.kept = true; }
    return s;
  }
  function keepTimers(drop, store, v) {
    var all = get(TIMER_KEY), o = {};
    Object.keys(all).forEach(function (k) { if (all[k].d === today() && !drop(k)) o[k] = all[k]; });
    if (v) o[store] = v;
    set(TIMER_KEY, o);
  }
  // time that only goes forward, whatever the device's clock is set to
  function mono() { return performance.now(); }
  function goalWord(g) { return g ? MX.t('{n} 分鐘', { n: g }) : MX.t('108 一輪'); }

  // the counter in `area` (a whole screen, or a page of a 法會) -> {add(d), stop()}. o = {embedded, script, rt, head (the goal row's parent), extra (more nodes under the sums)}
  function counterView(L, host, n, sess, o) {
    var key = 'name:' + n.id, script = o.script, timer = null, stopped = false, full = false;
    var chars = Array.from(script === 'simp' ? (n.simp || n.trad) : n.trad);
    var syl = String(n[o.rt] || '').trim().split(/\s+/);
    if (syl.length !== chars.filter(isCJK).length) syl = [];
    var goalBtn = h('button', { type: 'button', class: 'chgoalbtn', 'data-act': 'goal', onclick: function (e) { e.stopPropagation(); goalBtn.blur(); chooseGoal(); } });
    var over = h('button', { type: 'button', class: 'chover', 'data-act': 'over', text: MX.t('重新開始'), onclick: function () {
      over.blur();
      sess.ms = 0; sess.at = 0; sess.on = false; sess.done = false; sess.kept = false;
      keep(); paint(); clock(); fit();
    } });
    over.hidden = true;
    var row = h('div', { class: 'chgoal' }, [h('span', { text: MX.t('目標') }), goalBtn, over]);
    var name = h('div', { class: 'chname', lang: script === 'simp' ? 'zh-Hans' : 'zh-Hant', style: 'font-family:' + MX.Draw.uiFam(script) });
    var k = 0;
    chars.forEach(function (ch) {
      var r = isCJK(ch) ? syl[k++] : '';
      name.appendChild(h('span', { class: 'chn' }, [h('span', { class: 'chnr', 'data-role': 'reading', style: 'font-family:' + RT_FONT, text: r || '' }), h('span', { class: 'chnc', text: ch })]));
    });
    var cur = h('div', { class: 'chcur', 'data-role': 'count' }), hint = h('div', { class: 'chhint', 'data-role': 'hint', 'aria-live': 'polite' });
    var left = h('div', { class: 'chleft', 'data-role': 'left' }), rounds = h('span', { 'data-role': 'rounds' }), day = h('span', { 'data-role': 'today' }), total = h('span', { 'data-role': 'total' });
    var sums = h('div', { class: 'chsums' }, [rounds, day, total]);
    var area = h('div', { class: 'chtap', 'data-role': 'tap' }, [name, cur, hint, sums].concat(o.extra || []));
    // a sloppy tap counts too: a finger that moved a little or stayed long gives no `click` on a touch screen, so the pointer is followed (detail 0: a click made by a key or a script)
    if (!o.embedded) {
      var down = null;
      area.addEventListener('pointerdown', function (e) { down = e.button > 0 ? null : { x: e.clientX, y: e.clientY }; });
      area.addEventListener('pointercancel', function () { down = null; });
      area.addEventListener('pointerup', function (e) {
        if (down && Math.abs(e.clientX - down.x) <= 40 && Math.abs(e.clientY - down.y) <= 40) add(1);
        down = null;
      });
      area.addEventListener('click', function (e) { if (!e.detail) add(1); });
    }
    host.appendChild(row);
    host.appendChild(area);
    if (o.embedded) row.appendChild(h('button', { type: 'button', class: 'chsmall', 'data-act': 'minus', text: '－1', onclick: function () { add(-1); } }));

    function fit() {
      var w = area.clientWidth - 24, ht = area.clientHeight;
      var nf0 = Math.max(32, Math.floor(Math.min(w / chars.length / 1.1, ht * 0.28))), cf0 = Math.max(40, Math.floor(Math.min(w / 4, ht * 0.2)));
      function need() {
        var n = 0;
        Array.prototype.forEach.call(area.children, function (c) { var st = getComputedStyle(c); if (c.offsetHeight) n += c.offsetHeight + (parseFloat(st.marginTop) || 0); });
        return n;
      }
      var room = ht - (parseFloat(getComputedStyle(area).paddingBottom) || 0);
      area.classList.remove('tight', 'tighter');
      // a short screen (a phone on its side): smaller until everything is on it; a 法會 page with large 介面字 has less room still, so then the words under the number get small, and last give way
      for (var level = 0; level < 3; level++) {
        if (level === 1) area.classList.add('tight');
        if (level === 2) area.classList.add('tighter');
        var nf = nf0, cf = cf0;
        for (var i = 0; i < 16; i++) {
          name.style.fontSize = nf + 'px'; cur.style.fontSize = cf + 'px';
          if (need() <= room) return;
          if (nf <= 20) break;
          nf = Math.max(20, Math.floor(nf * 0.9)); cf = Math.max(28, Math.floor(cf * 0.9));
        }
      }
    }
    // ---- the clock
    function elapsed() { return sess.ms + (sess.at ? mono() - sess.at : 0); }
    function keep() { keepTimers(function (k) { return k === sess.store; }, sess.store, sess.goal && (sess.on || sess.done) ? { d: today(), def: sess.def, g: sess.goal, ms: elapsed(), done: sess.done } : null); }
    function running() { return !stopped && sess.on && sess.goal > 0 && !sess.done && !document.hidden && !modalOpen(); }
    function clock() {
      clearTimeout(timer);
      var run = running();
      if (run && !sess.at) sess.at = mono();
      else if (!run && sess.at) { sess.ms += mono() - sess.at; sess.at = 0; }
      var rest = sess.goal * 60000 - elapsed();
      if (sess.goal && sess.on && !sess.done && rest <= 0) {
        sess.done = true;
        try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) { /* ignore */ }
        keep();
        paint();
        return;
      }
      if (sess.on) keep();
      paintLeft();
      if (run) timer = setTimeout(clock, rest % 60000 || 60000);          // the next whole minute: the number changes once a minute
    }
    function paintLeft() {
      if (sess.goal && !left.parentNode) area.insertBefore(left, sums);       // no line at all without a time
      else if (!sess.goal && left.parentNode) area.removeChild(left);
      host.setAttribute('data-goal', String(sess.goal));
      host.setAttribute('data-clock', !sess.goal ? '' : (sess.done ? 'done' : (sess.at ? 'run' : 'wait')));
      goalBtn.textContent = goalWord(sess.goal);
      var back = !!sess.goal && (sess.kept || sess.done);
      if (over.hidden === back) { over.hidden = !back; if (area.clientHeight) fit(); }
      if (!sess.goal) return;
      var min = Math.max(0, Math.ceil((sess.goal * 60000 - elapsed()) / 60000));
      var text = sess.done ? MX.t('{n} 分鐘已滿', { n: sess.goal }) : MX.t('還有 {n} 分鐘', { n: min });
      if (left.textContent !== text) left.textContent = text;
    }
    function paint() {
      var t = tally(key);
      // the 108th tap stays on show as 108 / 108 until the next one (stored: 0 of the next round, as before)
      cur.textContent = (full ? BEADS : t.cur) + ' / ' + BEADS;
      hint.textContent = sess.done ? MX.t('圓滿') : (full ? MX.t('滿一輪') : (t.today ? '' : MX.t('輕點任何地方計數')));
      hint.classList.toggle('full', full || sess.done);
      rounds.textContent = MX.t('{n} 輪', { n: t.rounds });
      day.textContent = MX.t('今日 {n}', { n: t.today });
      total.textContent = MX.t('累計 {n}', { n: t.total });
      paintLeft();
    }
    function add(d) {
      var t = tally(key), round = false;
      if (d > 0) {
        t.cur++; t.total++; t.today++; t.last = Date.now();
        if (t.cur >= BEADS) { t.cur = 0; t.rounds++; round = true; }
      } else {
        if (t.total <= 0) return;
        if (t.cur === 0) {          // back over the end of a round
          if (!t.rounds) return;
          t.rounds--; t.cur = BEADS;
        }
        t.cur--; t.total--; t.today = Math.max(0, t.today - 1);
      }
      saveTally(key, t);
      full = round;
      if (d > 0 && !sess.on) { sess.on = true; clock(); }
      paint();
      if (round) { try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) { /* ignore */ } }
    }
    function chooseGoal() {
      var body = h('div', { class: 'chtoc' }), m;
      GOALS.forEach(function (g) {
        body.appendChild(h('button', { type: 'button', class: g === sess.goal ? 'on' : '', 'data-goal': String(g), text: goalWord(g), onclick: function () {
          m.close();
          if (g === sess.goal) return;
          sess.goal = g; sess.ms = 0; sess.at = 0; sess.on = false; sess.done = false; sess.kept = false;
          if (!o.embedded) { saveCfg({ goal: g }); sess.def = g; }
          keep();
          paint(); fit();
        } }));
      });
      m = MX.sheet({ title: MX.t('目標'), body: body, role: 'chant-goal', onClose: function () { if (!L.dead) clock(); } });
      clock();
    }
    // a sheet or a dialog opening or closing, the screen going dark: the clock stops and goes on
    var watch = new MutationObserver(clock);
    watch.observe(MX.layer(), { childList: true, subtree: true });
    document.addEventListener('visibilitychange', clock);
    function stop() {
      if (stopped) return;
      stopped = true;
      clock();
      watch.disconnect();
      document.removeEventListener('visibilitychange', clock);
    }
    L.cleanups.push(stop);
    paint();
    fit();
    clock();
    return { add: add, stop: stop, fit: fit, paint: paint, reset: function () { full = false; paint(); } };
  }

  C.counter = function (root, id) {
    var L = begin();
    var el = h('div', { class: 'chant chcount', 'data-screen': 'chant-count', 'data-name': id });
    root.appendChild(el);
    return Lib.getRites().then(function (r) {
      if (L.dead) return;
      var n = r && r.names && r.names.filter(function (x) { return x.id === id; })[0];
      if (!n) { if (Lib.chantFailed) missing(el, '#/chant'); else location.hash = '#/chant'; return; }
      openCounter(L, el, n);
    }).catch(function (e) { MX.err(e); if (!L.dead) missing(el, '#/chant'); });
  };
  function openCounter(L, el, n) {
    var key = 'name:' + n.id, c = cfg(), script = c.script, dl = MX.Closing.dedLine(script, MX.Closing.chantDed(), true).replace(/。$/, '');
    var view = null;
    remember(key);
    var minus = h('button', { type: 'button', class: 'chsmall', 'data-act': 'minus', text: '－1', onclick: function () { view.add(-1); minus.blur(); } });
    var reset = h('button', { type: 'button', class: 'chsmall', 'data-act': 'reset', text: MX.t('重設本輪'), onclick: function () {
      reset.blur();
      MX.confirm(MX.t('將本輪的計數歸零？今日和累計不變。'), MX.t('重設本輪')).then(function (ok) {
        if (!ok || L.dead) return;
        var t = tally(key); t.cur = 0; saveTally(key, t); view.reset();
      });
    } });
    el.appendChild(h('div', { class: 'chbar' }, [
      h('button', { type: 'button', class: 'backbtn', 'data-act': 'back', text: MX.t('返回'), onclick: function () { MX.nav.back('#/chant'); } }),
      h('div', { class: 'chinfo' }), minus, reset]));
    var ded = dl ? h('div', { class: 'chded', 'data-role': 'ded', lang: script === 'simp' ? 'zh-Hans' : 'zh-Hant', style: 'font-family:' + MX.Draw.uiFam(script), text: dl }) : null;
    view = counterView(L, el, n, newSession(c.goal, key), { script: script, rt: c.rt, extra: ded ? [ded] : [] });
    on(document, 'keydown', function (e) {
      if (modalOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      var k2 = e.key;
      if (k2 === ' ' || k2 === 'PageDown' || k2 === 'PageUp' || k2 === 'AudioVolumeDown' || k2 === 'AudioVolumeUp' || k2 === 'ArrowDown' || k2 === 'ArrowUp' || k2 === 'ArrowLeft' || k2 === 'ArrowRight' || e.keyCode === 24 || e.keyCode === 25) {
        e.preventDefault();
        if (!e.repeat) view.add(1);
      }
    });
    on(window, 'mo-key', function (e) { if (!modalOpen() && (e.detail === 'next' || e.detail === 'prev')) view.add(1); });
    on(window, 'resize', function () { clearTimeout(L.resize); L.resize = setTimeout(view.fit, 150); });
  }
})();
