(function () {
  'use strict';
  // The text lists (category, search), the text page, the setup screen, the custom text editor: S.category, S.search, S.text, S.setup, S.custom. Helpers: S.ui (js/screens.js).
  var MX = window.MX, h = MX.h, Model = MX.Model, Store = MX.Store, Lib = MX.Library;
  var S = MX.Screens, U = S.ui, STR = S.STR;
  var screen = U.screen, assign = U.assign, H = U.H, qs = U.qs, libScript = U.libScript, T = U.T, TS = U.TS, byline = U.byline, uiFont = U.uiFont, catCrumbs = U.catCrumbs, pagedHost = U.pagedHost, empty = U.empty, lrow = U.lrow, pctOf = U.pctOf, sectionButtons = U.sectionButtons, sectionMeta = U.sectionMeta, startButton = U.startButton, progressMeta = U.progressMeta, scriptOf = U.scriptOf, dedFor = U.dedFor, chantButton = U.chantButton;
  var ADV_KEY = 'setupAdv:v2';       // 進階選項 of the setup screen is open (device-local: not in a backup)

  // The choices of a copy in words (米字格 · 直書 · 中格 ...; 無外框 / 顯示標點 / 無標題 only when they differ from the usual): the text page's line under 開始.
  var SIZE_WORD = { XL: '特大格', L: '大格', ML: '中大格', M: '中格', S: '小格', XS: '特小格' };
  function cfgWords(d) {
    var D = Model.DEF_CFG, get = function (k) { return d[k] === undefined ? D[k] : d[k]; };
    var parts = [get('guide') === false ? MX.t('無格線') : (get('grid') === 'tian' ? MX.t('田字格') : MX.t('米字格'))];
    if (get('box') === false) parts.push(MX.t('無外框'));
    parts.push(get('dir') === 'h' ? MX.t('橫書') : MX.t('直書'), MX.t(SIZE_WORD[get('size')] || '中格'));
    if (get('punct') === 'show') parts.push(MX.t('顯示標點'));
    if (get('title') === false) parts.push(MX.t('無標題'));
    parts.push(get('sign') === false ? MX.t('無落款') : MX.t('含落款'));
    return parts;
  }
  function cfgLine(d) {
    var D = Model.DEF_CFG, mode = d.mode === undefined ? D.mode : d.mode;
    return [(d.script === undefined ? D.script : d.script) === 'simp' ? MX.t('简体') : MX.t('繁體'), { trace: MX.t('描'), copy: MX.t('臨'), recall: MX.t('默') }[mode] || MX.t('描')].concat(cfgWords(d)).join(' · ');
  }
  var SORT_FROM = 13;              // sort and search controls only when a list has more than 12 texts
  var CFG_SOURCE = { text: '本篇上次的選項', 'default': '新字帖預設', builtin: '內建預設' };      // keys of the string table (read through MX.t)

  // ------------------------------------------------------------------ text lists: a category, and the search page
  var SORTS = [['def', '預設'], ['chars', '字數'], ['prog', '進度']];
  function textProgressOf(e) {
    return e.sections > 1 ? Model.textProgress(e.id, e.sections) : Model.copyFrac(Model.activeCopy(e.id, 'main'));
  }
  function sortEntries(list, mode) {
    var idx = list.map(function (e, i) { return { e: e, i: i, prog: textProgressOf(e) }; });
    if (mode === 'chars') idx.sort(function (a, b) { return (b.e.chars - a.e.chars) || (a.i - b.i); });
    else if (mode === 'prog') idx.sort(function (a, b) { return (b.prog - a.prog) || (a.i - b.i); });
    return idx.map(function (x) { return x.e; });
  }
  function matches(e, q) {
    q = String(q || '').trim().toLowerCase();
    return !q || Lib.matches(e, q);
  }
  // a list row: the title opens the text page, the button writes at once (a text with sections: the next one)
  function textRow(e, onFav) {
    var multi = e.sections > 1, custom = !!e.custom, by = byline(e);
    var meta = multi ? progressMeta(e.chars, Math.floor(100 * Model.textProgress(e.id, e.sections)), Model.doneCount(e.id),
      [MX.t('{secs}章', { secs: e.sections })].concat(Model.sectionsDone(e.id) ? [MX.t('已完成 {done}/{secs}', { done: Model.sectionsDone(e.id), secs: e.sections })] : []))
      : sectionMeta(e.id, 'main', e.chars);
    if (Lib.hasNotes(e.id)) meta += MX.t(' · 有解說');
    var buttons = [startButton(e.id, multi ? null : 'main', true), { node: MX.favButton(e.id, null, onFav) }];
    if (custom) buttons.splice(1, 0, { label: MX.t('編輯'), act: 'edit-custom', onclick: function () { location.hash = H('custom', e.id); } });
    return lrow({
      title: e.title, page: true, by: by, meta: meta, font: uiFont(multi ? libScript() : scriptOf(e.id, 'main')), attrs: { 'data-text': e.id },
      open: function () { location.hash = H('text', e.id); },
      buttons: buttons
    });
  }
  // sort (預設 / 字數 / 進度) + title search box; `entries` = function returning the candidate entries
  function textList(el, o) {
    var q0 = qs(o.query), st = { p: parseInt(q0.p, 10) || 1, s: SORTS.some(function (x) { return x[0] === q0.s; }) ? q0.s : 'def', q: q0.q || '' }, pl;
    var ctl = h('div', { class: 'ctl', 'data-role': 'controls' });
    if (o.sortable !== false) {
      var seg = MX.Form.seg(SORTS, st.s, function (v) { st.s = v; st.p = 1; pl.render(); pl.sync(); }, false);
      ctl.appendChild(MX.Form.row(MX.t('排序'), seg, 'sort'));
    }
    var input = h('input', { type: 'text', value: st.q, placeholder: MX.t('搜尋書名、作者、朝代'), 'data-role': 'search', 'aria-label': MX.t('搜尋'), maxlength: '30' });
    input.addEventListener('input', function () { st.q = input.value; st.p = 1; pl.render(); pl.sync(); });
    ctl.appendChild(h('div', { class: 'frow searchrow', 'data-k': 'search' }, [input]));
    if (o.controls !== false) el.appendChild(ctl);
    else { st.s = 'def'; st.q = ''; }
    pl = pagedHost(el, {
      state: st, link: function (s) { return o.link(s); },
      rows: function (s) {
        var list = o.entries().filter(function (e) { return matches(e, s.q); });
        if (!String(s.q || '').trim() && o.needQuery) return [];
        return sortEntries(list, s.s).map(function (e) { return textRow(e, function () { /* the star flips in place */ }); });
      },
      empty: function (s) { return o.empty(s); }
    });
    pl.render();
    return { input: input, pl: pl };
  }

  S.category = function (root, catId, query) {
    var cat = Lib.category(catId);
    if (!cat) { location.hash = '#/'; return; }
    var custom = catId === Lib.CUSTOM;
    var el = screen(root, cat.title, '#/', null, [[MX.t('首頁'), '#/'], [cat.title, H('lib', catId)]]);
    el.setAttribute('data-screen', 'category');
    el.setAttribute('data-cat', catId);
    if (custom) {
      el.appendChild(h('div', { class: 'btnrow' }, [h('button', { class: 'on big', 'data-act': 'new-custom', text: MX.t('新增自訂文本'), onclick: function () { location.hash = H('custom', 'new'); } })]));
      el.appendChild(h('div', { class: 'note', text: MX.t('貼上任何文字，繁體、簡體都照原樣使用。只存在這台裝置，會包含在資料備份中。') }));
    }
    textList(el, {
      controls: Lib.texts(catId).length >= SORT_FROM, query: query, entries: function () { return Lib.texts(catId); }, link: function (s) { return H('lib', catId, null, listQuery(s)); },
      empty: function (s) { return s.q ? empty(MX.t('找不到「{q}」', { q: s.q }), MX.t('換個關鍵字，或清除搜尋。')) : empty(custom ? MX.t('還沒有自訂文本') : MX.t('這個分類沒有文本'), custom ? MX.t('按上面的「新增自訂文本」貼上自己的文字。') : ''); }
    });
  };
  function listQuery(s) {
    var a = [];
    if (s.p > 1) a.push('p=' + s.p);
    if (s.s && s.s !== 'def') a.push('s=' + s.s);
    if (s.q) a.push('q=' + encodeURIComponent(s.q));
    return a.join('&');
  }

  S.search = function (root, query) {
    var el = screen(root, MX.t('搜尋'), '#/', null, [[MX.t('首頁'), '#/'], [MX.t('搜尋'), '#/search']]);
    el.setAttribute('data-screen', 'search');
    var r = textList(el, {
      query: query, needQuery: true, entries: function () { return ((Lib.index && Lib.index.texts) || []).concat(Lib.texts(Lib.CUSTOM)); },
      link: function (s) { return H('search', null, null, listQuery(s)); },
      empty: function (s) { return s.q ? empty(MX.t('找不到「{q}」', { q: s.q }), MX.t('試試書名的一個字，如「心」「論」。')) : empty(MX.t('輸入書名、作者或朝代'), MX.t('找到的文本會列在這裡（含自訂文本）。')); }
    });
    try { r.input.focus(); } catch (e) { /* ignore */ }
  };

  // ------------------------------------------------------------------ the text page: one for every text
  // The panel at the top: the section to write next (Model.nextSection: the one in progress, else the first one with nothing written), 開始 / 繼續 / 再抄一遍 (S.write), 調整選項,
  // and the choices it will use in one line.
  function textPanel(textId, text, nx) {
    var n = text.sections.length, idx = 0, sec = text.sections[0], multi = n > 1;
    text.sections.forEach(function (s, i) { if (s.id === nx.id) { sec = s; idx = i; } });
    var copy = Model.activeCopy(textId, sec.id), doing = !!(copy && !copy.completedAt && copy.filled > 0), finished = !!(copy && copy.completedAt);
    var again = multi ? nx.state === 'done' : finished;
    var d = assign({}, doing ? copy.cfg : Model.textCfg(textId));
    var done = Model.doneCount(textId, sec.id);
    var meta = progressMeta(Lib.sectionChars(sec), doing ? pctOf(copy) : 0, done);
    var e = Lib.entry(textId), count = MX.t('{chars}字', { chars: Lib.sectionChars(sec) });
    if (!multi && e.description && (e.description.trad || '').indexOf(String(Lib.sectionChars(sec))) >= 0) meta = meta.split(' · ').filter(function (x) { return x !== count; }).join(' · ');      // the description above says it already
    var label = doing ? MX.t('繼續（{a} / {b}）', { a: copy.filled || 0, b: copy.total || 0 }) : (again ? MX.t('再抄一遍') : MX.t('開始'));
    var go = h('button', { class: 'on big startbtn', 'data-act': 'qstart', text: label, onclick: async function () {
      go.disabled = true;
      try { await S.write(textId, sec.id); } catch (e) { go.disabled = false; MX.err(e); MX.toast(MX.t('無法開始：{msg}', { msg: String(e && e.message || e) })); }
    } });
    var info = [];
    if (multi && nx.state === 'done') info.push(h('div', { class: 'qk', 'data-role': 'qs-kind', text: MX.t('全部 {n} 章都抄過了', { n: n }) }));
    if (multi) info.push(h('div', { class: 'qt', 'data-role': 'qs-title', style: 'font-family:' + uiFont(doing ? copy.cfg.script : d.script) }, [MX.t('第 {i} / {n} 章 · ', { i: idx + 1, n: n }), Lib.bi(sec.title, true)]));
    if (meta) info.push(h('div', { class: 'qm', 'data-role': 'qs-meta', text: meta }));
    info.push(h('div', { class: 'qline', 'data-role': 'qs-choices', text: cfgLine(d) }));
    return h('div', { class: 'qstart', 'data-role': 'quickstart', 'data-state': nx.state, 'data-next': sec.id }, [
      h('div', { class: 'qinfo' }, info),
      h('div', { class: 'qbtns btnrow' }, [go, h('button', { class: 'qadjust', 'data-act': 'qadjust', text: MX.t('調整選項'), onclick: function () { location.hash = H('setup', textId, sec.id); } })])
    ]);
  }

  S.text = function (root, textId, query) {
    var entry = Lib.entry(textId);
    if (!entry) { location.hash = '#/'; return; }
    var cats = catCrumbs(entry);
    var el = screen(root, entry.title, H('lib', entry.custom ? Lib.CUSTOM : entry.category), [MX.favButton(textId, null, null, true)], cats.concat([[entry.title, H('text', textId)]]));
    el.setAttribute('data-screen', 'text');
    el.setAttribute('data-text-id', textId);
    var by = byline(entry);
    if (by) el.appendChild(h('div', { class: 'note', 'data-role': 'byline', text: by }));
    if (T(entry.description)) el.appendChild(h('div', { class: 'note', 'data-role': 'description' }, [Lib.bi(entry.description, true)]));
    // the page is never an empty list: the panel's place is taken by 載入中… while the text loads, and by the error with 重試 when it does not
    var qsBox = h('div', { 'data-role': 'qs-host' }), acts = h('div', { class: 'btnrow textacts', 'data-role': 'text-actions' });
    var sum = h('div', { class: 'note', 'data-role': 'summary' }), barBox = h('div'), listBox = h('div', { 'data-role': 'list-host' });
    [qsBox, acts, sum, barBox, listBox].forEach(function (n) { el.appendChild(n); });
    var q = qs(query), pst = { p: parseInt(q.p, 10) || 1 };
    function ids(text) { return text.sections.map(function (s) { return s.id; }); }
    // what else can be done with this text: 誦讀 · 解說 · 列印練習紙 · 這篇的作品 (the section the panel shows)
    function actions(text, nx) {
      acts.innerHTML = '';
      var cb = chantButton(textId, nx.id), n = Model.works().filter(function (c) { return c.textId === textId; }).length;
      if (cb) acts.appendChild(cb);
      if (Lib.hasNotes(textId)) acts.appendChild(h('button', { text: MX.t('解說'), 'data-act': 'notes', onclick: function () {
        location.hash = H('notes', textId, Lib.hasNotes(textId, nx.id) ? nx.id : Lib.notesSections(textId)[0]);
      } }));
      acts.appendChild(h('button', { text: MX.t('列印練習紙'), 'data-act': 'practice-sheet', onclick: function () {
        MX.Export.openPractice(textId, nx.id).catch(function (e) { MX.err(e); MX.toast(MX.t('無法開啟練習紙')); });
      } }));
      if (n) acts.appendChild(h('button', { text: MX.t('這篇的作品 {n}', { n: n }), 'data-act': 'archives', onclick: function () { location.hash = H('works', null, null, 't=' + encodeURIComponent(textId)); } }));
    }
    function build(text) {
      var total = text.sections.length, doneSecs = 0, nx = Model.nextSection(textId, ids(text));
      text.sections.forEach(function (s) { if (Model.doneCount(textId, s.id) > 0) doneSecs++; });
      qsBox.innerHTML = ''; barBox.innerHTML = ''; listBox.innerHTML = '';
      qsBox.appendChild(textPanel(textId, text, nx));
      actions(text, nx);
      if (total < 2) { MX.nav.restore(); return; }
      sum.textContent = MX.t('共 {total} 章 · {chars} 字 · 已完成 {done} / {total} 章 · 已抄 {n} 遍', { total: total, chars: entry.chars, done: doneSecs, n: Model.doneCount(textId) });
      barBox.appendChild(h('div', { class: 'bar', style: 'margin-top:0' }, [h('i', { style: 'width:' + Math.floor(100 * doneSecs / total) + '%' })]));
      var pl = pagedHost(el, {
        state: pst, into: listBox, link: function (st) { return H('text', textId, null, st.p > 1 ? 'p=' + st.p : ''); },
        rows: function () {
          var out = [];
          text.sections.forEach(function (sec) {
            try {
              out.push(lrow({
                title: sec.title, meta: sectionMeta(textId, sec.id, Lib.sectionChars(sec), sec.author ? TS(sec.author) : ''), font: uiFont(scriptOf(textId, sec.id)), cls: sec.id === nx.id ? 'next' : '',
                attrs: { 'data-section': sec.id, 'data-state': Model.sectionState(textId, sec.id), 'data-notes': Lib.hasNotes(textId, sec.id) ? '1' : null }, buttons: sectionButtons(textId, sec.id, sec.id),
                open: function () { location.hash = H('setup', textId, sec.id); }
              }));
            } catch (e) { MX.err(e); }       // one broken record never takes the list away
          });
          return out;
        }
      });
      pl.render();
      MX.nav.restore();
    }
    function load() {
      qsBox.innerHTML = '';
      qsBox.appendChild(h('div', { class: 'note', 'data-role': 'loading', text: MX.t('載入中…') }));
      Lib.getText(textId).then(function (text) { if (el.parentNode) build(text); }).catch(function (e) {
        MX.err(e);
        if (!el.parentNode) return;
        qsBox.innerHTML = '';
        qsBox.appendChild(h('div', { class: 'qstart err', 'data-role': 'text-error' }, [
          h('div', { class: 'qinfo' }, [h('div', { class: 'qm', text: MX.t('無法載入文本：{msg}', { msg: String(e && e.message || e) }) })]),
          h('div', { class: 'qbtns btnrow' }, [h('button', { class: 'on big startbtn', 'data-act': 'retry', text: MX.t('重試'), onclick: load })])
        ]));
      });
    }
    load();
  };

  // ------------------------------------------------------------------ setup = 調整選項
  S.setup = function (root, textId, sectionId, query) {
    var entry = Lib.entry(textId);
    if (!entry) { location.hash = '#/'; return; }
    sectionId = sectionId || 'main';
    var active = Model.activeCopy(textId, sectionId);
    var finished = active && active.completedAt ? active : null;         // a finished copy is not continued: a new writing begins and it is archived (S.write)
    var copy = finished ? null : active;                                 // the copy whose choices and signature this screen edits; null = the next new one
    if (copy) Model.loadInk(copy);
    var inprog = !!(copy && Model.recount(copy) > 0);
    var d = assign({}, inprog ? copy.cfg : Model.textCfg(textId));       // this copy's choices when it has ink, else the text's remembered ones (Model.textCfg)
    var dedEdited = false;
    var crumbs = catCrumbs(entry);
    crumbs.push([entry.title, H('text', textId)], [MX.t('調整選項'), H('setup', textId, sectionId)]);
    var el = screen(root, entry.title, H('text', textId), null, crumbs);
    el.setAttribute('data-screen', 'setup');
    el.setAttribute('data-section', sectionId);
    // Layout: 繁簡, 書寫方式 (three drawn cards), 格大小, 方向, the size of the writing, ONE primary button, then two closed blocks (署名與迴向, 進階選項). A phone writes one
    // character per screen: 格大小 and 方向 are in 進階選項.
    var phone = MX.Device.isPhone(), viewTxt = null, smp = [], sget = function () { return { cfg: d, st: Model.settings }; };
    var info = h('div', { class: 'note scount', 'data-role': 'cellcount' });
    function cellsOf(txt) {
      return MX.Layout.cellsFor(txt, { cfg: d, createdAt: copy ? copy.createdAt : Date.now(), sig: copy ? copy.sig : undefined, ded: copy && (inprog || dedEdited || Model.ownDed(copy)) ? copy.ded : dedFor(txt) });
    }
    var viewP = Lib.getView(textId, sectionId);
    // an estimate of the pages in the tablet / laptop layout (the phone shows one cell per page: no page count there)
    function pagesOf(cells) {
      if (phone) return 0;
      var dm = MX.Layout.DIMS[d.size] || MX.Layout.DIMS.M, portrait = window.innerWidth < window.innerHeight, cols = portrait ? dm[0] : dm[1], rows = portrait ? dm[1] : dm[0];
      return MX.Layout.paginate(cells, { dir: d.dir === 'h' ? 'h' : 'v', cols: cols, rows: rows, perPage: cols * rows }).length;
    }
    function refreshInfo() {
      viewP.then(function (txt) {
        var cells = cellsOf(txt), pg = pagesOf(cells), n = cells.filter(function (c) { return c.sec === 'body'; }).length;
        var parts = [n === cells.length ? MX.t('正文 {n} 字', { n: n }) : MX.t('正文 {n} 字，連標題與落款共 {m} 格', { n: n, m: cells.length })];
        if (pg) parts.push(MX.t('約 {pages} 頁', { pages: pg }));
        info.textContent = parts.join(' · ');
        info.setAttribute('data-cells', String(cells.length));
      }).catch(function (e) { info.textContent = MX.t('無法載入文本：{msg}', { msg: e && e.message || e }); });
    }
    function refreshSamples() {
      var cs = viewTxt ? cellsOf(viewTxt).map(function (c) { return c.ch; }).filter(function (c) { return MX.Closing.isCJK(c); }) : [];
      smp.forEach(function (x) { if (cs.length) x.setChars(cs); else x.update(); });
    }
    function changed(k) {
      if (k === 'dedTo' || k === 'dedWish') dedEdited = true;
      refreshInfo(); refreshSamples();
    }
    var ctx = { st: Model.settings, cfg: d, copy: copy || undefined, locked: inprog, on: changed };
    el.appendChild(MX.Form.list(['script'], ctx));
    var modeSmp = MX.Sample.modes(sget, function (v) { d.mode = v; changed('mode'); }, { compact: true });
    smp.push(modeSmp);
    el.appendChild(MX.Form.row(MX.t('書寫方式'), modeSmp.el, 'mode'));
    if (!phone) el.appendChild(MX.Form.list(['size', 'dir'], ctx));
    el.appendChild(info);

    var row = h('div', { class: 'btnrow actions startrow' });
    var go = h('button', {
      class: 'on big startbtn', 'data-act': 'go', text: inprog ? MX.t('繼續抄寫（{a} / {b}）', { a: Model.recount(copy), b: copy.total || 0 }) : (finished ? MX.t('再抄一遍') : MX.t('開始抄寫')),
      onclick: async function () {
        go.disabled = true;
        try { await S.write(textId, sectionId, { cfg: d, replace: true, keepDed: dedEdited }); } catch (e) { go.disabled = false; MX.err(e); MX.toast(MX.t('無法開始：{msg}', { msg: String(e && e.message || e) })); }
      }
    });
    row.appendChild(go);
    if (inprog) {
      row.appendChild(h('button', {
        class: 'restartbtn', 'data-act': 'newcopy', text: MX.t('再抄一遍'),
        onclick: async function () {
          var ok = await MX.confirm(MX.t('這一遍還沒寫完。存入「我的作品」，另外開始新的一遍？'), MX.t('再抄一遍'), MX.t('再抄一遍'));
          if (!ok) return;
          Model.archive(copy);
          MX.nav.replace(H('setup', textId, sectionId, 'new=' + Date.now()));
        }
      }));
    }
    el.appendChild(row);
    if (inprog) el.appendChild(h('div', { class: 'note', 'data-role': 'locked-note', text: MX.t('已開始書寫，繁簡不能再改。要改請按「再抄一遍」。') }));
    if (finished) el.appendChild(h('div', { class: 'note finnote', 'data-role': 'finished-note', text: MX.fmt(STR.againNote, { date: MX.fmtDate(finished.completedAt) }) }));

    el.appendChild(MX.Form.list(['tplFont'], ctx));       // below the button, so 開始 stays where it was on a short screen

    var signHold = h('div', { 'data-role': 'sign-host' });
    el.appendChild(signHold);

    try { if (Store.get('setupAdv:v1') !== undefined) Store.del('setupAdv:v1'); } catch (e) { /* ignore */ }       // reset once: the old flag is gone, 進階選項 starts collapsed
    // 進階選項: collapsed by default; the choice is remembered per device (Store `setupAdv:v2`, device-local; v1 is deleted once)
    function advOpen() { try { return !!Store.get(ADV_KEY); } catch (e) { return false; } }
    var adv = h('div', { class: 'advbody', id: 'setup-adv', 'data-role': 'adv-body' });
    var advBtn = h('button', { type: 'button', class: 'advbtn', 'data-act': 'adv', 'aria-controls': 'setup-adv', onclick: function () {
      try { if (advOpen()) Store.del(ADV_KEY); else Store.set(ADV_KEY, 1); } catch (e) { MX.err(e); }
      syncAdv();
    } });
    function syncAdv() {
      var open = advOpen();
      adv.hidden = !open;
      advBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      advBtn.innerHTML = '';
      advBtn.appendChild(h('span', { text: MX.t('進階選項') }));
      advBtn.appendChild(MX.icon(open ? 'tri-u' : 'tri-d', 18));
    }
    var cellSmp = MX.Sample.cells(sget, { compact: true });
    smp.push(cellSmp);
    adv.appendChild(cellSmp.el);
    adv.appendChild(MX.Form.list((phone ? ['size', 'dir'] : []).concat(['guides', 'box', 'punct', 'title']), ctx));
    // where these choices come from (the Model.textCfg rule), and that the other sections of the text start with them too
    adv.appendChild(h('div', { class: 'note cfgorigin', 'data-role': 'cfg-origin', text: MX.t('選項沿用：{src}', { src: inprog ? MX.t('這份字帖的選項') : MX.t(CFG_SOURCE[Model.cfgSource(textId)]) }) + (entry.sections > 1 ? MX.t(' · 其他章節同用') : '') }));
    el.appendChild(advBtn);
    el.appendChild(adv);
    syncAdv();

    viewP.then(function (v) {         // the sample cells show the first characters of this very text; the signature rows depend on its kind
      viewTxt = v;
      if (!el.parentNode) return;
      if (v.multi) { var h1 = el.querySelector('h1'); h1.textContent = ''; h1.appendChild(Lib.bi(Lib.join([v.textTitle, v.sectionTitle], ' · '), true)); }
      refreshSamples();
      var bud = v.category === 'buddhist';
      var list = MX.Form.list(['sign', 'name', 'sigDate', 'sigWord', 'sigDizi', 'sigHui', 'dedTo', 'dedWish'], assign(assign({}, ctx), { buddhist: bud }));
      var scope = h('div', { class: 'note', 'data-role': 'sig-scope', text: copy ? MX.t('這裡改的只影響這一遍；第一次填的姓名，以後也照用。') : (bud ? MX.t('這裡填的姓名與迴向，以後新的一遍也照用。') : MX.t('這裡填的姓名，以後新的一遍也照用。')) });
      signHold.appendChild(MX.Form.block('setup-sig', bud ? '署名與迴向' : '署名與落款', [scope, list]));
      MX.nav.restore();
    }).catch(function () { /* the cell count shows the error */ });
    refreshInfo();
  };

  // ------------------------------------------------------------------ custom text editor
  var PUNCT = /[\s，。、；：？！「」『』（）《》〈〉【】〔〕…—～·．﹏“”‘’,.;:?!'"()\-]/;
  S.custom = function (root, id) {
    var isNew = !id || id === 'new', old = isNew ? null : Store.get('custom:' + id);
    if (!isNew && !(old && old.id)) { location.hash = H('lib', Lib.CUSTOM); return; }
    var el = screen(root, isNew ? MX.t('新增自訂文本') : MX.t('編輯自訂文本'), H('lib', Lib.CUSTOM));
    el.setAttribute('data-screen', 'custom');
    var used = !isNew && (Object.keys(Model.copies).some(function (k) { return Model.copies[k].textId === id; }) || Model.doneCount(id) > 0);
    var title = h('input', { type: 'text', value: old && !old.autoTitle ? old.title : '', placeholder: MX.t('可不填，會用開頭幾個字'), maxlength: '40', 'data-role': 'custom-title' });
    var body = h('textarea', { class: 'cbody', 'aria-label': MX.t('貼上或輸入要練習的文字'), placeholder: MX.t('貼上或輸入要練習的文字'), 'data-role': 'custom-body', disabled: used ? true : null });
    body.value = old ? old.body : '';
    var msg = h('div', { class: 'note', 'data-role': 'custom-msg' });
    var count = h('div', { class: 'note', 'data-role': 'custom-count' }), skip = h('div', { class: 'note', 'data-role': 'custom-skipped' });
    // the same test as the layout (Closing.isCJK): every other character takes no cell. Spaces and Chinese punctuation are expected, so only the rest is reported.
    function recount() {
      var n = 0, out = 0;
      Array.from(body.value).forEach(function (c) { if (MX.Closing.isCJK(c)) n++; else if (!PUNCT.test(c)) out++; });
      count.textContent = MX.t('漢字 {n} 個（上限 {max} 字）', { n: n, max: Lib.MAX_CUSTOM });
      skip.textContent = out ? MX.t('會略過 {n} 個非漢字（英文、數字、符號）', { n: out }) : '';
      skip.hidden = !out;
    }
    body.addEventListener('input', recount);
    el.appendChild(MX.Form.row(MX.t('標題'), title));
    el.appendChild(body);
    el.appendChild(count);
    el.appendChild(skip);
    if (used) el.appendChild(h('div', { class: 'note', text: MX.t('已有抄寫紀錄，內文不能再改（標題可以）。要換內文請新增另一篇。') }));
    el.appendChild(msg);
    recount();
    var btns = h('div', { class: 'btnrow', style: 'margin-top:12px' });
    btns.appendChild(h('button', { class: 'on big', 'data-act': 'save-custom', text: MX.t('儲存'),
      onclick: function () {
        var r = Lib.saveCustom(isNew ? null : id, title.value, used ? old.body : body.value);
        if (r.error) { msg.textContent = r.error; return; }
        MX.toast(MX.t('已儲存'));
        MX.nav.backTo(H('lib', Lib.CUSTOM));
      } }));
    if (!isNew) {
      btns.appendChild(h('button', { class: 'big', 'data-act': 'delete-custom', text: MX.t('刪除'),
        onclick: async function () {
          var ok = await MX.confirm(MX.t('刪除這篇自訂文本和它的所有抄寫紀錄？無法復原。'), MX.t('刪除'), MX.t('刪除自訂文本'));
          if (!ok) return;
          Object.keys(Model.copies).map(function (k) { return Model.copies[k]; }).filter(function (c) { return c.textId === id; }).forEach(function (c) { Model.remove(c); });
          Store.keys('done:').forEach(function (k) { var dn = Store.get(k); if (dn && dn.textId === id) Store.del(k); });
          Store.del('textcfg:' + id);
          Lib.removeCustom(id);
          MX.nav.backTo(H('lib', Lib.CUSTOM));
        } }));
    }
    el.appendChild(btns);
  };
})();
