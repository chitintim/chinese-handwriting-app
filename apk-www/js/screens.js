(function () {
  'use strict';
  // The screens' shared helpers (S.ui, S.hash, S.exportCopy, S.backFor). The screens themselves: home.js (S.home, S.shelf), text.js (S.category, S.search, S.text, S.setup, S.custom),
  // settings.js (S.settings), done.js (S.done).
  var MX = window.MX, h = MX.h, Model = MX.Model, Store = MX.Store, Lib = MX.Library;
  var S = MX.Screens = {};
  var GITHUB_URL = 'https://github.com/chitintim/chinese-handwriting-app';       // 關於 · GitHub (the APK's WebView hands every external https link to the system browser: MainActivity.handleNavigation)
  var ROW_H = 98;          // one list row (88 px + 10 px margin, see .lrow)
  var ROW_H_PHONE = 140;   // the same in the phone layout (132 px + 8 px margin)
  var EN_ROW = 16;         // the English interface shows the English name under the Chinese one: every list row is this much taller (css html[data-ui=en] .lrow ...)
  // sentences of this file that are new in revision 21 (kept together so a later interface-language toggle can swap them in one place)
  var STR = {
    start: '開始', resume: '繼續', again: '再抄一遍',
    againNote: '上一遍（{date} 完成）會存入「我的作品」，這一遍另外開始。',
    archivedToast: '上一遍已存入我的作品', worksRow: '我的作品 · {n} 份'
  };
  MX.I18n.live(STR);       // read through MX.t each time (a language switch redraws the screen)
  S.STR = STR;

  // A screen: top bar = 返回 (top left, never at the bottom edge), title, extra buttons (right); then an optional breadcrumb line crumbs = [[label, hash], ...] (the last one is the page itself).
  // 返回 goes where you came from (MX.nav.back); backHash is where it goes when the app was opened on this screen. keepLang: the 繁/简/EN toggle also on a phone (首頁; 設定 has its own bar).
  function screen(root, title, backHash, extra, crumbs, keepLang) {
    var el = h('div', { class: 'screen' });
    var top = h('div', { class: 'topbar' });
    if (backHash) top.appendChild(h('button', { text: MX.t('返回'), class: 'backbtn', 'data-act': 'back', onclick: function () { MX.nav.back(backHash); } }));
    top.appendChild(h('h1', { class: 'grow' }, [typeof title === 'string' ? title : Lib.bi(title, true)]));       // title: a string, or a library name (the English interface adds the English below)
    if (keepLang || !MX.Device.isPhone()) top.appendChild(MX.langToggle());       // 繁 / 简 / EN, right after the title (the screen's own buttons stay at the right edge); on a phone it squeezed the titles
    if (extra) extra.forEach(function (n) { if (n) top.appendChild(n); });
    el.appendChild(top);
    if (crumbs && crumbs.length) el.appendChild(crumbRow(crumbs));
    root.appendChild(el);
    return el;
  }
  function crumbRow(crumbs) {
    var row = h('div', { class: 'crumbs', 'data-role': 'crumbs' });
    crumbs.forEach(function (c, i) {
      if (i) row.appendChild(h('span', { class: 'sep', text: MX.t('〉') }));
      var label = typeof c[0] === 'string' ? c[0] : Lib.bi(c[0], false);       // a library name (an object) shows its English beside it in the English interface
      if (i < crumbs.length - 1) row.appendChild(h('button', { class: 'crumb', 'data-act': 'crumb', onclick: function () { location.hash = c[1]; } }, [label]));
      else row.appendChild(h('span', { class: 'here' }, [label]));
    });
    return row;
  }
  function assign(t, s) { Object.keys(s).forEach(function (k) { t[k] = s[k]; }); return t; }

  // ---- routes: #/<name>/<a>/<b>?query ; ids are URL-encoded
  function H(name, a, b, q) {
    return '#/' + [name, a, b].filter(Boolean).map(encodeURIComponent).join('/') + (q ? '?' + q : '');
  }
  S.hash = H;
  function qs(query) {
    var o = {};
    String(query || '').split('&').forEach(function (p) { if (p) { var i = p.indexOf('='); o[decodeURIComponent(i < 0 ? p : p.slice(0, i))] = i < 0 ? '' : decodeURIComponent(p.slice(i + 1)); } });
    return o;
  }
  function libScript() { return Model.settings.libScript === 'simp' ? 'simp' : 'trad'; }
  function T(v) { return v ? (v[libScript()] || v.trad || '') : ''; }      // the Chinese name (library script)
  function TS(v) { return Lib.ts(v); }                                      // "中文 (English)" in the English interface, for a sentence / a line of text
  function xh() { return MX.I18n.isEn() ? EN_ROW : 0; }                     // extra row height of the English interface
  // the byline of an entry: "玄奘 唐" (English interface: "玄奘 唐 (Xuanzang, Tang)")
  function byline(e) {
    var zh = [T(e.author), T(e.dynasty)].filter(Boolean).join(' '), en = [Lib.en(e.author), Lib.en(e.dynasty)].filter(Boolean).join(', ');
    return en ? (zh ? zh + ' (' + en + ')' : en) : zh;
  }
  function uiFont(script) { return MX.Draw.uiFam(script || libScript()); }
  // where 返回 goes from a text's pages: its chapter list, or its category
  S.backFor = function (textId) {
    var e = Lib.entry(textId);
    if (!e) return '#/';
    if (e.custom) return H('lib', Lib.CUSTOM);
    return e.sections > 1 ? H('text', textId) : H('lib', e.category);
  };
  function catCrumbs(e) {
    var cat = e ? Lib.category(e.custom ? Lib.CUSTOM : e.category) : null;
    return [[MX.t('首頁'), '#/'], [cat ? cat.title : MX.t('書庫'), cat ? H('lib', cat.id) : '#/']];
  }
  function dateOf(ts) { return ts ? MX.fmtDate(ts) : '—'; }

  // 介面字大小 above 標準: rows grow with their text, so a list counts with the height they really have (the tallest, with its margin). box = where they will be drawn; left empty.
  function tallest(box, rows) {
    if (!rows.length) return 0;
    rows.forEach(function (r) { box.appendChild(r); });
    fitTitles(box);
    var max = rows.reduce(function (m, r) { return Math.max(m, r.offsetHeight + (parseFloat(getComputedStyle(r).marginBottom) || 0)); }, 0);
    rows.forEach(function (r) { box.removeChild(r); });
    return max;
  }
  // ---- paged lists (no scrolling on e-ink): as many rows as fit below what is already on the screen. A list is re-rendered in place (search, sort, pager) and keeps its state
  // in the URL (MX.nav.amend: Back never steps through pages). o = {state:{p,...}, rows(state)->nodes, link(state)->hash, rowH, reserve, empty(state)->node, into (the node the list goes in; default el)}
  function pagedHost(el, o) {
    var host = h('div', { 'data-role': 'listhost' }), st = o.state, rowH = (o.rowH || (MX.Device.isPhone() ? ROW_H_PHONE : ROW_H)) + (o.rowH ? 0 : xh()), reserve = o.reserve === undefined ? 80 : o.reserve;
    (o.into || el).appendChild(host);
    function sync() { MX.nav.amend(o.link(st)); }
    function render() {
      host.innerHTML = '';
      var rows = o.rows(st);
      if (!rows.length) { if (o.empty) host.appendChild(o.empty(st)); return; }
      var top = host.getBoundingClientRect().top + 2, pb = parseFloat(getComputedStyle(el).paddingBottom) || 0;
      var box = h('div', { 'data-role': 'list' }), rh = rowH;
      host.appendChild(box);
      if (MX.textScale() > 1) rh = tallest(box, rows);
      var per = Math.max(o.minPer || 3, Math.min(40, Math.floor((el.clientHeight - pb - top - reserve) / rh)));
      if (MX.Device.isWide() && !o.single) per *= 2;       // two columns on the wide layout (a list of tall rows, o.single, keeps one)
      var pages = Math.max(1, Math.ceil(rows.length / per));
      st.p = MX.clamp(parseInt(st.p, 10) || 1, 1, pages);
      box.setAttribute('data-per', per);
      rows.slice((st.p - 1) * per, st.p * per).forEach(function (r) { box.appendChild(r); });
      fitTitles(box);
      if (pages > 1) {
        host.appendChild(h('div', { class: 'pager', 'data-role': 'pager' }, [
          h('button', { 'data-act': 'ppage-prev', text: MX.t('上一頁'), disabled: st.p <= 1 ? true : null, onclick: function () { st.p--; render(); sync(); } }),
          h('div', { class: 'ctr', 'data-role': 'pager-ctr', text: st.p + ' / ' + pages }),
          h('button', { 'data-act': 'ppage-next', text: MX.t('下一頁'), disabled: st.p >= pages ? true : null, onclick: function () { st.p++; render(); sync(); } })
        ]));
      }
    }
    return { render: render, sync: sync, host: host, state: st };
  }
  function empty(msg, hint) {
    return h('div', { class: 'empty', 'data-role': 'empty' }, [h('div', { class: 'et', text: msg }), hint ? h('div', { class: 'eh', text: hint }) : null]);
  }
  // S.ui: what the screen files (home.js, text.js, settings.js, done.js, works.js, chant.js) build their screens from.
  // screen(root, title, backHash, extra, crumbs) = an empty screen with its top bar; pagedHost(el, o) = a paged list; lrow(o) = one list row; beginCopy(textId, sectionId, cfg, copy) -> Promise(copy).
  var U = S.ui = { screen: screen, pagedHost: pagedHost, empty: empty, qs: qs, T: T, uiFont: uiFont };
  // A row's title for the keyboard and screen readers: a real button lying over the whole of .lmain, named after the title (css .lopen; the drawn title is hidden from them).
  // It takes no pointer: a tap lands on what is under it, as before. Enter / Space click it, and the click reaches .lmain's handler.
  function titleButton(title) {
    var b = h('button', { type: 'button', class: 'lopen' }), tx = h('span', { class: 'tx' }, [title]);
    function name() { b.setAttribute('aria-label', tx.textContent); }
    name();
    return [b, h('div', { class: 't', 'data-role': 'title', 'aria-hidden': 'true' }, [tx]), name];
  }
  // a title too long for one line takes two (css .twol). Call once the rows are on the screen: all widths are read first, then written.
  function fitTitles(root) {
    function cut(el) { return !!el && el.scrollWidth > el.clientWidth + 1; }
    function fit() {
      var rows = Array.prototype.slice.call(root.querySelectorAll('.lrow'));
      rows.map(function (r) {
        var tx = r.querySelector('.lmain .tx');
        if (!tx || r.classList.contains('twol')) return '';
        var zh = tx.querySelector('.bi.stack>.zh'), en = tx.querySelector('.bi.stack>.en');
        if (!zh) return cut(tx) ? 'twol' : '';
        return cut(zh) ? 'twol twol-zh' : (cut(en) ? 'twol twol-en' : '');
      }).forEach(function (c, i) { if (c) c.split(' ').forEach(function (x) { rows[i].classList.add(x); }); });
    }
    fit();
    if (document.fonts && document.fonts.status === 'loading') document.fonts.ready.then(fit);       // the widths change with the font
  }
  // a list row: main part (title, meta; tap = primary) + buttons [{label, act, primary, onclick} | {node}]; o.page = the title opens a text page (says so: 詳情)
  function lrow(o) {
    var tb = titleButton(typeof o.title === 'string' ? o.title : Lib.bi(o.title, true)), title = tb[1];       // o.title: a string, or a library name (English below it in the English interface)
    var main = h('div', { class: 'lmain', onclick: o.open }, [
      tb[0],
      o.page ? h('div', { class: 'thead' }, [title, h('span', { class: 'lgo', 'data-role': 'row-more', 'aria-hidden': 'true' }, [MX.t('詳情'), MX.icon('tri-r', 10)])]) : title,
      o.by ? h('div', { class: 'by', 'data-role': 'row-byline', text: o.by }) : null,
      h('div', { class: 'm', 'data-role': 'meta', text: o.meta || '' }),
      o.pct === undefined ? null : h('div', { class: 'lbar', 'data-role': 'card-bar' }, [h('i', { style: 'width:' + o.pct + '%' })])      // only the wide layout's cards show it
    ]);
    if (o.font) main.style.cssText = 'font-family:' + o.font;
    var btns = h('div', { class: 'lbtns' });
    (o.buttons || []).forEach(function (b) {
      btns.appendChild(b.node || h('button', { class: b.primary ? 'on' : '', 'data-act': b.act, text: b.label, onclick: b.onclick }));
    });
    var attrs = { class: 'lrow' + (o.compact ? ' compact' : '') + (o.by ? ' hasby' : '') + (o.cls ? ' ' + o.cls : '') };
    Object.keys(o.attrs || {}).forEach(function (k) { attrs[k] = o.attrs[k]; });
    return h('div', attrs, [main, btns]);
  }
  function pctOf(copy) { return copy && copy.total ? Math.floor(100 * copy.filled / copy.total) : 0; }
  // 儲存／分享 for a copy from a list (loads its text and ink first): the 儲存作品 sheet
  S.exportCopy = async function (c) {
    var txt = await Lib.getView(c.textId, Model.sid(c));
    Model.loadInk(c);
    Model.upgradeKeys(c, txt);
    MX.Export.openSheet(MX.Export.ctx(c, txt, MX.Layout.cellsFor(txt, c)));
  };
  function exportBtn(c) { return { label: MX.t('儲存／分享'), act: 'export', onclick: function () { S.exportCopy(c).catch(function (e) { MX.err(e); MX.toast(MX.t('打不開儲存畫面')); }); } }; }

  function inked(c) { return !!(c && !c.completedAt && c.filled > 0); }
  // 開始 / 繼續 / 再抄一遍 of a section, or (sectionId null) of a whole text: 繼續 only when a copy has ink
  function startLabel(textId, sectionId) {
    var e = Lib.entry(textId), a;
    if (!sectionId && e && e.sections > 1) {
      if (Model.recent().some(function (c) { return c.textId === textId && Model.sid(c) !== 'main'; })) return STR.resume;
      return Model.sectionsDone(textId) >= e.sections ? STR.again : STR.start;
    }
    a = Model.activeCopy(textId, sectionId || 'main');
    return a && a.completedAt ? STR.again : (inked(a) ? STR.resume : STR.start);
  }
  // the row button: writes at once (S.write); a text with sections takes the next one
  function startButton(textId, sectionId, primary) {
    var busy = false;
    return { label: startLabel(textId, sectionId), act: 'start', primary: primary, onclick: async function () {
      if (busy) return;
      busy = true;
      try {
        var sid = sectionId, e = Lib.entry(textId);
        if (!sid && e && e.sections > 1) sid = Model.nextSection(textId, (await Lib.getText(textId)).sections.map(function (x) { return x.id; })).id;
        await S.write(textId, sid || 'main');
      } catch (err) { busy = false; MX.err(err); MX.toast(MX.t('無法開始：{msg}', { msg: String(err && err.message || err) })); }
    } };
  }
  // buttons of a (text, section) row: 開始/繼續/再抄一遍 and 收藏
  function sectionButtons(textId, sectionId, favSec, onFav) {
    return [startButton(textId, sectionId, true), { node: MX.favButton(textId, favSec, onFav) }];
  }
  // one line about a row: characters, then only what has happened
  function progressMeta(chars, pct, done, more) {
    var a = [MX.t('{chars}字', { chars: chars })].concat(more || []);
    if (pct > 0) a.push(MX.t('進度 {pct}%', { pct: pct }));
    if (done > 0) a.push(MX.t('已抄 {n} 遍', { n: done }));
    return a.join(' · ');
  }
  function sectionMeta(textId, sectionId, chars, prefix) {
    var s = progressMeta(chars, pctOf(Model.activeCopy(textId, sectionId)), Model.doneCount(textId, sectionId));
    return (prefix ? prefix + ' · ' : '') + s;
  }
  function scriptOf(textId, sectionId) {
    var copy = Model.activeCopy(textId, sectionId);
    return copy ? copy.cfg.script : libScript();
  }
  // Start (or continue) a section with the choices d: makes the copy when there is none, otherwise gives it the choices (a section with ink keeps its 字體), and remembers d for the text.
  // 迴向給 of a copy that begins now: the name in the settings, for a buddhist text only (undefined = none; not stored)
  function dedFor(txt) { return (txt.category === 'buddhist' && MX.Closing.dedSetting()) || undefined; }
  // Shared by the setup screen and the text page's quick-start panel. Resolves to the copy.
  async function beginCopy(textId, sectionId, d, copy, keepDed) {
    var txt = await Lib.getView(textId, sectionId), c = copy;
    Model.saveTextCfg(textId, d);
    if (c && c.completedAt) {
      // starting a section whose copy is finished: that writing is kept whole (archived, in 我的作品) and a new one begins
      Model.archive(c);
      c = null;
      MX.toastNext(STR.archivedToast);
    }
    if (!c) {
      c = Model.create(textId, d, '', 0, sectionId, Lib.fingerprint(txt, d.script));
      c.ded = dedFor(txt);
      c.dedOwn = 0;
      c.total = MX.Layout.cellsFor(txt, c).length;
      Model.saveMeta(c);
    } else {
      Model.loadInk(c);
      Model.recount(c);
      var locked = Object.keys(c.ink).some(function (k) { return c.ink[k].length; });       // any ink, also in cells that are switched off now
      var contentChanged = MX.Model.CONTENT_KEYS.some(function (k) { return c.cfg[k] !== d[k]; });
      c.cfg = assign({}, d);
      if (!locked && !keepDed && !Model.ownDed(c)) c.ded = dedFor(txt) || null;        // nothing written yet and never given its own: the 迴向給 of the settings, like a new copy
      if (!locked) { c.fp = Lib.fingerprint(txt, d.script); c.libv = Lib.version(); c.fpAck = undefined; }       // no ink yet: the copy follows the text as it is now
      if (contentChanged && !locked) c.pos = 0;
      c.total = MX.Layout.cellsFor(txt, c).length;
      Model.saveMeta(c);
    }
    return c;
  }

  // S.write(textId, sectionId, opts) -> Promise(copy): write that section now. An unfinished copy with ink is opened as it is; a finished one is archived (stays in 我的作品, with a toast)
  // and a new one begins; otherwise the copy is made. opts.cfg = the choices to use (調整選項; an unfinished copy takes them too); without it: the text's remembered or default ones.
  // opts.replace = the writing page takes the place of this screen in the history (調整選項 -> 書寫). opts.keepDed = keep this copy's 迴向給 (set on 調整選項).
  S.write = async function (textId, sectionId, opts) {
    var o = opts || {}, sid = sectionId || 'main', c = Model.activeCopy(textId, sid);
    var keep = c && !c.completedAt && !o.cfg;
    if (keep) { Model.loadInk(c); keep = Object.keys(c.ink).some(function (k) { return c.ink[k].length; }); if (keep) Model.recount(c); }
    if (!keep) c = await beginCopy(textId, sid, o.cfg || Model.textCfg(textId), c, o.keepDed);
    if (o.replace) MX.nav.replace(H('practice', c.id)); else MX.nav.go(H('practice', c.id));
    return c;
  };

  // 誦讀: only for a text with readings; opens the reader at that section
  function chantButton(textId, sectionId) {
    if (!Lib.hasChant(textId)) return null;
    return h('button', { type: 'button', class: 'chantgo', 'data-act': 'chant-read', text: MX.t('誦讀'), onclick: function () { location.hash = H('chant', textId, sectionId); } });
  }

  // title of "text · section" for a multi-section text, filled in once the text is loaded
  function refineTitle(row, textId, sectionId) {
    Lib.getText(textId).then(function (t) {
      var sec = t.sections.filter(function (s) { return s.id === sectionId; })[0];
      var el = row.querySelector('[data-role=title] .tx');
      if (sec && el && row.parentNode) {
        el.textContent = '';
        el.appendChild(Lib.bi(t.sections.length > 1 ? Lib.join([t.title, sec.title], ' · ') : t.title, true));
        row.querySelector('.lopen').setAttribute('aria-label', el.textContent);
        row.classList.remove('twol', 'twol-zh', 'twol-en');
        fitTitles(row.parentNode);
      }
    }).catch(function () { /* the text title stays */ });
  }

  Object.assign(U, { GITHUB_URL: GITHUB_URL, assign: assign, H: H, libScript: libScript, TS: TS, xh: xh, byline: byline, catCrumbs: catCrumbs, dateOf: dateOf, lrow: lrow, titleButton: titleButton, fitTitles: fitTitles, tallest: tallest, pctOf: pctOf, exportBtn: exportBtn, startButton: startButton, startLabel: startLabel, progressMeta: progressMeta, sectionButtons: sectionButtons, sectionMeta: sectionMeta, scriptOf: scriptOf, dedFor: dedFor, beginCopy: beginCopy, chantButton: chantButton, refineTitle: refineTitle });
})();
