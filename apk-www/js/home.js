(function () {
  'use strict';
  // 首頁 and the full shelves (繼續書寫 / 收藏): S.home, S.shelf. The shared helpers are S.ui (js/screens.js).
  var MX = window.MX, h = MX.h, Model = MX.Model, Store = MX.Store, Lib = MX.Library;
  var S = MX.Screens, U = S.ui, STR = S.STR;
  var screen = U.screen, H = U.H, qs = U.qs, xh = U.xh, byline = U.byline, uiFont = U.uiFont, dateOf = U.dateOf, pagedHost = U.pagedHost, empty = U.empty, lrow = U.lrow, pctOf = U.pctOf, exportBtn = U.exportBtn, scriptOf = U.scriptOf, startButton = U.startButton, progressMeta = U.progressMeta, refineTitle = U.refineTitle, GITHUB_URL = U.GITHUB_URL;
  var APK_URL = 'https://github.com/chitintim/chinese-handwriting-app/releases/latest/download/moxie.apk';
  var RELEASES_URL = 'https://github.com/chitintim/chinese-handwriting-app/releases';     // the fallback when the APK link does nothing
  var CROW_H = 84;         // one compact shelf row on the home screen (76 px + 8 px margin, .lrow.compact)
  var WIDE_CARDS = 4;      // cards per shelf row on the wide (laptop) layout
  var SHELF_MAX = 3;       // rows of a shelf on the home screen (the rest is behind 全部)

  // ---- the shelves (home + their full pages). primary = this row's button is the screen's one black button.
  function resumeRow(c, compact, primary) {
    var e = Lib.entry(c.textId);
    var r = lrow({
      title: e.title, meta: MX.t('進度 {pct}% · 最後書寫 {date}', { pct: pctOf(c), date: dateOf(c.updatedAt) }), font: uiFont(c.cfg.script), compact: compact, pct: pctOf(c),
      attrs: { 'data-role': 'resume', 'data-copy': c.id, 'data-text': null }, open: function () { location.hash = H('practice', c.id); },
      buttons: [{ label: MX.t('繼續'), act: 'resume', primary: primary, onclick: function () { location.hash = H('practice', c.id); } }, exportBtn(c)]
    });
    if (e.sections > 1) refineTitle(r, c.textId, Model.sid(c));
    return r;
  }
  // a favourite: its button writes at once; the title opens the text page (a section: its 調整選項)
  function favRow(f, compact, onFav, primary) {
    var e = Lib.entry(f.textId);
    if (!e) return null;
    var multi = e.sections > 1, sec = f.sectionId, r, start = startButton(f.textId, sec, primary);
    if (sec) {
      var copy = Model.activeCopy(f.textId, sec), done = Model.doneCount(f.textId, sec);
      var meta = [pctOf(copy) ? MX.t('進度 {pct}%', { pct: pctOf(copy) }) : '', done ? MX.t('已抄 {n} 遍', { n: done }) : ''].filter(Boolean).join(' · ');
      r = lrow({
        title: e.title, meta: meta, font: uiFont(scriptOf(f.textId, sec)), compact: compact, pct: pctOf(copy),
        attrs: { 'data-role': 'fav', 'data-fav-text': f.textId, 'data-fav-section': sec }, open: function () { location.hash = H('setup', f.textId, sec); },
        buttons: [start, { node: MX.favButton(f.textId, sec, onFav) }]
      });
      refineTitle(r, f.textId, sec);
      return r;
    }
    var by = byline(e);
    var prog = multi ? Math.floor(100 * Model.textProgress(f.textId, e.sections)) : pctOf(Model.activeCopy(f.textId, 'main'));
    return lrow({
      title: e.title, page: true, meta: (by && !compact ? by + ' · ' : '') + progressMeta(e.chars, prog, 0), font: uiFont(), compact: compact, pct: prog,
      attrs: { 'data-role': 'fav', 'data-fav-text': f.textId }, open: function () { location.hash = H('text', f.textId); },
      buttons: [start, { node: MX.favButton(f.textId, null, onFav) }]
    });
  }
  // a copy saved before its text was split into sections (sectionId 'main' of a text that now has sections) has no section to open: left out of 繼續書寫, its data kept
  function stale(c) { var e = Lib.entry(c.textId); return !e || (e.sections > 1 && Model.sid(c) === 'main'); }
  function resumeItems() { return Model.recent().filter(function (c) { return !stale(c); }); }
  function favItems() { return Model.favs().filter(function (f) { return Lib.entry(f.textId); }); }

  function redraw() { MX.route(); }       // the same screen again: MX.nav keeps the scroll position

  // the one notice of home, in this order: web or app update > library update > iOS install tip > backup nudge
  function homeNotice() {
    if (MX.updateReady) {
      return h('div', { class: 'card update', 'data-role': 'update' }, [
        h('div', { class: 'm', text: MX.t('有新版本可用。'), style: 'margin-bottom:8px' }),
        h('button', { class: 'on big', 'data-act': 'reload', text: MX.t('重新載入以更新'), onclick: function () { location.reload(); } })
      ]);
    }
    var c = MX.Update.apkCard() || MX.Update.libCard();
    if (c) return c;
    // iOS Safari, not installed to the Home Screen: the browser may delete site data after about 7 days without a visit
    if (MX.Device.needsInstallTip()) {
      return h('div', { class: 'card tip', 'data-role': 'ios-tip' }, [
        h('div', { class: 't', text: MX.t('加到主畫面，保護你的字跡') }),
        h('div', { class: 'm', text: MX.t('Safari 可能在約 7 天沒開啟後清除網站資料。請按分享鈕，選「加入主畫面」，之後從主畫面圖示開啟：字跡才會長期保存，也能全螢幕書寫。也請定期到「設定 → 資料」按「備份全部」。') }),
        h('div', { class: 'btnrow' }, [
          h('button', { class: 'on', text: MX.t('知道了'), 'data-act': 'tip-ok', onclick: function () { MX.Device.dismissInstallTip(); MX.route(); } }),
          h('button', { text: MX.t('去備份'), 'data-act': 'tip-backup', onclick: function () { MX.Device.dismissInstallTip(); location.hash = '#/settings/data'; } })
        ])
      ]);
    }
    return MX.Backup.nudgeCard();          // 建議備份: unbacked-up work after 3+ finished writings or 14+ days (一週後再提醒)
  }

  // ------------------------------------------------------------------ home
  S.home = function (root, query) {
    // 誦經 · 念佛 (reading aloud, js/chant.js), in black: a button of the top bar, where it takes no height from the shelves; on a phone and in EN on a narrow tablet the bar is full:
    // there it is the first tile of 書庫
    var toChant = { type: 'button', 'data-act': 'chant', 'aria-label': MX.t('誦經 · 念佛'), onclick: function () { location.hash = '#/chant'; } };
    var chantInBar = !MX.Device.isPhone() && (!MX.I18n.isEn() || window.innerWidth >= 800);
    var el = screen(root, MX.t('墨字帖'), null, [
      chantInBar ? h('button', Object.assign({ class: 'on', text: MX.t('誦經#bar') }, toChant)) : null,
      h('button', { text: MX.t('搜尋'), 'data-act': 'search', onclick: function () { location.hash = '#/search'; } }),
      h('button', { text: MX.t('設定'), 'data-act': 'settings', onclick: function () { location.hash = '#/settings'; } })
    ], null, true);
    el.setAttribute('data-screen', 'home');
    var notice = homeNotice();       // at most one; the others wait for their turn
    if (notice) { notice.classList.add('hnotice'); el.appendChild(notice); }

    // the intro card near the top of home, right under the header and notices, in every layout (wide: a two-column card). Black text.
    // Title, a short story (English + 中文), the ask, and two separate big links: 關於與隨喜 (opens the intro dialog) and GitHub. On the 電子紙 tablet the 中文 line comes first and the English one is smaller (keeps the shelves above the fold).
    // 收起 (remembered on this device, homeIntro:v1) leaves one slim line: the title, 關於與隨喜, 展開.
    var introMin = MX.Store.get('homeIntro:v1') === 'min';
    function foldIntro(min) { if (min) MX.Store.set('homeIntro:v1', 'min'); else MX.Store.del('homeIntro:v1'); MX.route(); }
    var aboutLink = h('a', { class: 'ilink', 'data-act': 'about', href: '#/about', onclick: function (e) { e.preventDefault(); if (MX.Intro) MX.Intro.open(); } }, [MX.t('關於與隨喜'), MX.icon('tri-r', 12)]);
    var compactIntro = !MX.Device.isWide() && !MX.Device.isPhone() && Model.settings.screenType === 'eink';
    var iEn = h('p', { class: 'ien', lang: 'en', 'data-role': 'intro-en', text: MX.t('Hey, it\'s Tim 👋 I vibe-coded this while sitting with my mom in hospital. She was a devoted Buddhist, and 抄心經 was close to her heart. She has since passed, and I keep this little library going in her memory. 🙏') });
    var zhText = MX.t('在醫院陪媽媽的日子裡，由一篇《心經》開始，慢慢做成這個小字帖庫。媽媽已往生，謹以此紀念她。');       // '' in EN: the English line says it
    var iZh = zhText ? h('p', { class: 'izh', lang: 'zh', 'data-role': 'intro-zh', text: zhText }) : null;
    var introEl = introMin ? h('div', { class: 'intro min', 'data-role': 'home-intro' }, [
      h('div', { class: 'i1', 'data-role': 'intro-title', text: MX.t('墨字帖 · 抄經、臨帖的描紅練習') }), aboutLink,
      h('button', { type: 'button', class: 'ilink ifold', 'data-act': 'intro-more', 'aria-expanded': 'false', text: MX.t('展開'), onclick: function () { foldIntro(false); } })
    ]) : h('div', { class: 'intro' + (compactIntro ? ' compact' : ''), 'data-role': 'home-intro' }, [
      h('div', { class: 'i1', 'data-role': 'intro-title', text: MX.t('墨字帖 · 抄經、臨帖的描紅練習') }),
      h('div', { class: 'ibodies' }, compactIntro ? [iZh, iEn] : [iEn, iZh]),
      h('div', { class: 'i3', 'data-role': 'intro-ask', 'data-zh': '', text: MX.t('Free, always. If you like it, please consider a kind donation to Dana-Farber, or a visit to 西方寺 — 如覺得有用，歡迎隨喜。') }),
      h('div', { class: 'i4', 'data-role': 'intro-links' }, [
        aboutLink,
        h('a', { class: 'ilink', 'data-act': 'github', href: GITHUB_URL, target: '_blank', rel: 'noopener', text: 'GitHub' }),
        h('button', { type: 'button', class: 'ilink ifold', 'data-act': 'intro-less', 'aria-expanded': 'true', text: MX.t('收起'), onclick: function () { foldIntro(true); } })
      ])
    ]);
    el.appendChild(introEl);

    // shelves: 繼續書寫 and 收藏, only when they have something. Their rows are added last, as many as the screen has room for (see below). Landscape: shelves left, 書庫 right.
    var wrap = h('div', { class: 'homewrap' }), colA = h('div', { class: 'hcol' }), colB = h('div', { class: 'hcol' });
    el.appendChild(wrap);
    var rItems = resumeItems(), fItems = favItems();
    if (rItems.length || fItems.length) wrap.appendChild(colA);
    wrap.appendChild(colB);
    function shelf(kind, title, items) {
      if (!items.length) return null;
      var box = h('div', { class: 'shelf', 'data-shelf': kind });
      box.appendChild(h('div', { class: 'shead' }, [h('h2', { text: title, 'data-role': 'shelf-title' }),
        h('button', { 'data-act': 'shelf-all', text: MX.t('全部 {n}', { n: items.length }), onclick: function () { location.hash = H('shelf', kind); } })]));
      var rows = h('div', { 'data-role': 'shelf-rows' });
      box.appendChild(rows);
      colA.appendChild(box);
      return rows;
    }
    var rRows = shelf('resume', MX.t('繼續書寫'), rItems);
    var fRows = shelf('fav', MX.t('收藏'), fItems);

    // 書庫: category tiles
    colB.appendChild(h('div', { class: 'shead' }, [h('h2', { text: MX.t('書庫') })]));
    var tiles = h('div', { class: 'tiles', 'data-role': 'tiles' });
    if (!chantInBar) {
      tiles.appendChild(h('button', Object.assign({ class: 'tile on', style: 'font-family:' + uiFont() }, toChant), [h('div', { class: 't', text: MX.t('誦經#bar') }), h('div', { class: 'm', text: MX.t('念佛') })]));
    }
    var cats = Lib.categories();
    if (MX.Device.isPhone() && cats.length > 2) cats.splice(1, 0, cats.pop());       // one screen column pair: 自訂 (last) would be far below the fold
    cats.forEach(function (c) {
      var n = Lib.texts(c.id).length, done = 0;
      Lib.texts(c.id).forEach(function (e) { done += Model.doneCount(e.id); });
      var meta = c.custom && !n ? MX.t('貼上文字') : MX.t('{n} 篇', { n: n });
      var t = h('button', { class: 'tile', 'data-cat': c.id, 'data-act': 'open', style: 'font-family:' + uiFont(), onclick: function () { location.hash = H('lib', c.id); } }, [
        h('div', { class: 't' }, [Lib.bi(c.title, true)]),
        h('div', { class: 'm', text: meta, title: done ? MX.t('已抄 {n} 遍', { n: done }) : null })
      ]);
      tiles.appendChild(t);
    });
    if (!tiles.children.length) tiles.appendChild(h('p', { text: MX.t('文庫是空的。') }));
    colB.appendChild(tiles);
    // 我的作品: every writing (in progress, finished, archived); one row, only the way in
    var ws = Model.works();
    if (ws.length) {
      el.appendChild(h('div', { class: 'worksrow', 'data-shelf': 'works' }, [
        h('button', { type: 'button', 'data-act': 'works', onclick: function () { location.hash = '#/works'; } }, [h('span', { 'data-role': 'works-summary', text: MX.fmt(STR.worksRow, { n: ws.length }) }), MX.icon('tri-r', 16)])
      ]));
    }
    if (MX.Device.env().android && !window.MoBridge) {
      // an Android browser only: offer the Android app (hidden inside the APK)
      el.appendChild(h('div', { class: 'card install compactcard', 'data-role': 'apk-install' }, [
        h('div', { class: 'ct' }, [h('div', { class: 't', text: MX.t('安裝 App (APK)') }), h('div', { class: 'm', text: MX.t('安裝到平板，可離線使用。') })]),
        h('a', { class: 'btnlink', 'data-act': 'apk', href: APK_URL, text: MX.t('安裝 App (APK)') }),
        h('a', { class: 'btnlink plain', 'data-act': 'apk-help', href: MX.I18n.downloadHref(), text: MX.t('安裝步驟') }),
        // a plain link (no download attribute, no target): the browser's own download manager handles it; if nothing happens, the note says what to do
        h('div', { class: 'note apkfb', 'data-role': 'apk-fallback' }, [MX.t('若下載無反應：長按連結 → 下載連結，或開啟 '), h('a', { class: 'flink', 'data-act': 'apk-releases', href: RELEASES_URL, text: MX.t('GitHub Releases 頁面') })])
      ]));
    }
    // rows: whatever height is left, shared between the two shelves (at least one row each when they have any)
    var last = el.lastElementChild, pb = parseFloat(getComputedStyle(el).paddingBottom) || 0;
    var left = el.clientHeight - pb - (last ? last.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(last).marginBottom) || 0) : 0) - 6;
    if (getComputedStyle(wrap).display === 'flex') left += Math.max(0, colB.getBoundingClientRect().bottom - colA.getBoundingClientRect().bottom);     // side by side: the shelves may grow down to the end of the 書庫 column
    if (MX.Device.isWide()) {
      // wide layout: each shelf is one row of WIDE_CARDS uniform cards (the rest is behind 全部)
      rItems.slice(0, WIDE_CARDS).forEach(function (c, i) { rRows.appendChild(resumeRow(c, true, i === 0)); });
      fItems.slice(0, WIDE_CARDS).forEach(function (f, i) { var r = favRow(f, true, redraw, i === 0 && !rItems.length); if (r) fRows.appendChild(r); });
    } else if (rItems.length || fItems.length) {
      var resume = function (c, i) { return resumeRow(c, true, i === 0); }, fav = function (f, i) { return favRow(f, true, redraw, i === 0 && !rItems.length); };
      var rowH = (MX.Device.isPhone() ? 132 : CROW_H) + xh(), rBuilt = null, fBuilt = null;
      if (MX.textScale() > 1) {       // 介面字大小: as many as fit at the height the rows really have
        rBuilt = rItems.slice(0, SHELF_MAX).map(resume);
        fBuilt = fItems.slice(0, SHELF_MAX).map(fav);
        rowH = Math.max(rRows ? U.tallest(rRows, rBuilt) : 0, fRows ? U.tallest(fRows, fBuilt.filter(Boolean)) : 0) || rowH;
      }
      var total = Math.max(0, Math.floor(left / rowH)), a = 0, b = 0, progress = true;
      if (rItems.length) a = 1;
      if (fItems.length) b = 1;
      total -= a + b;
      while (total > 0 && progress) {
        progress = false;
        if (a < rItems.length && a < SHELF_MAX && total > 0) { a++; total--; progress = true; }
        if (b < fItems.length && b < SHELF_MAX && total > 0) { b++; total--; progress = true; }
      }
      rItems.slice(0, a).forEach(function (c, i) { rRows.appendChild(rBuilt ? rBuilt[i] : resume(c, i)); });
      fItems.slice(0, b).forEach(function (f, i) {
        var r = fBuilt ? fBuilt[i] : fav(f, i);
        if (r) fRows.appendChild(r);
      });
    }
    U.fitTitles(el);
  };

  // ------------------------------------------------------------------ a full shelf (all copies in progress / all favourites)
  S.shelf = function (root, kind, query) {
    var isFav = kind === 'fav', title = isFav ? MX.t('收藏') : MX.t('繼續書寫');
    var el = screen(root, title, '#/', null, [[MX.t('首頁'), '#/'], [title, H('shelf', kind)]]);
    el.setAttribute('data-screen', 'shelf');
    el.setAttribute('data-shelf', kind);
    var q = qs(query), pl;
    pl = pagedHost(el, {
      state: { p: parseInt(q.p, 10) || 1 }, link: function (st) { return H('shelf', kind, null, st.p > 1 ? 'p=' + st.p : ''); },
      rows: function () {
        if (!isFav) return resumeItems().map(function (c, i) { return resumeRow(c, false, i === 0); });
        return favItems().map(function (f, i) { return favRow(f, false, function () { pl.render(); }, i === 0); }).filter(Boolean);
      },
      empty: function () { return isFav ? empty(MX.t('還沒有收藏'), MX.t('點文本或章節旁的星號，加進這裡。')) : empty(MX.t('還沒有進行中的字帖'), MX.t('從書庫選一篇開始。')); }
    });
    pl.render();
  };
})();
