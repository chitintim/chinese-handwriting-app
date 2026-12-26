(function () {
  'use strict';
  // 設定: S.settings. The shared helpers are S.ui (js/screens.js); the option rows are Form.list (js/form.js).
  var MX = window.MX, h = MX.h, Model = MX.Model, Lib = MX.Library, F = MX.Form;
  var S = MX.Screens, U = S.ui;
  var GITHUB_URL = U.GITHUB_URL;

  // the choices a text that was never started begins with (Model.defaultCfg); the others are app settings, saved by Form itself
  var CFG_KEYS = ['mode', 'size', 'dir', 'guides', 'box', 'punct', 'title', 'sign'];

  // ------------------------------------------------------------------ app settings
  // Every change applies and is saved at once (no save button). Each heading says whose option it is: new copies, new texts, or this device. 返回 stays at the top while scrolling.
  // Outside 進階選項 are the few things an ordinary writer changes; a row that can do nothing here and now is not drawn (Form.list).
  S.settings = function (root, sectionId) {       // #/settings/<section id>: opens scrolled to it
    var el = h('div', { class: 'screen settings' });
    root.appendChild(el);
    el.setAttribute('data-screen', 'settings');
    var st = Model.settings, phone = MX.Device.isPhone(), dc = Model.defaultCfg(), lists = [], samples = [];
    var top = h('div', { class: 'topbar' }, [
      h('button', { class: 'backbtn', 'data-act': 'back', text: MX.t('返回'), onclick: function () { MX.nav.back('#/'); } }),
      h('h1', { class: 'grow', text: MX.t('設定') }), MX.langToggle()]);
    el.appendChild(top);
    var index = h('nav', { class: 'sindex', 'data-role': 'section-index' });
    el.appendChild(index);

    var ctx = { st: st, cfg: dc, buddhist: null, on: changed };
    function changed(k) {
      if (CFG_KEYS.indexOf(k) >= 0) Model.setDefaultCfg(dc);
      lists.forEach(function (l) { l.sync(); });
      refresh();
    }
    function refresh() {
      lists.forEach(function (l) { if (l.box) l.box.hidden = !l.querySelector('.frow'); });
      samples.forEach(function (x) { x.update(); });
    }
    // option rows, with at most one short line under them; the line goes when none of the rows applies
    function rows(keys, help) {
      var l = F.list(keys, ctx);
      l.box = h('div', { class: 'sitem' }, [l, help ? note(keys[0] + '-help', help) : null]);
      lists.push(l);
      return l.box;
    }
    function note(role, text) { return h('div', { class: 'note', 'data-role': role, text: MX.t(text) }); }
    function sub(title) { return h('h3', { class: 'subh', text: MX.t(title) }); }

    var sections = {};
    var SHORT = { lang: '語言', pen: '筆', sign: '落款', page: '字帖', display: '翻頁', data: '資料', adv: '進階', about: '關於' };       // the index: one or two lines even on a phone
    function section(id, title, scope, kids) {
      var box = h('section', { class: 'sect', 'data-sect': id }, [title ? h('h2', null, [MX.t(title), scope ? h('span', { class: 'sscope', 'data-role': 'scope', text: MX.t(scope) }) : null]) : null]);
      kids.forEach(function (n) { if (n) box.appendChild(n); });
      sections[id] = box;
      el.appendChild(box);
      index.appendChild(h('button', { type: 'button', text: MX.t(SHORT[id]), 'data-act': 'goto-' + id, onclick: function () {
        var b = box.querySelector('.advbtn');
        if (!title && b && b.getAttribute('aria-expanded') === 'false') b.click();
        jump(id);       // no animation
      } }));
      return box;
    }
    function jump(id) { el.scrollTop = sections[id].offsetTop - top.offsetHeight - 4; }

    section('lang', '語言', null, [rows(['uiLang', 'textSize', 'scriptAll'])]);

    var width = F.widthSample(st);
    samples.push(width);
    section('pen', '筆', '（新的一遍）', [width.el, rows(['brush', 'inkWidth']), note('pen-note', '正在抄的一遍，在抄寫畫面的「更多」裡改。')]);

    section('sign', '署名與迴向', '（新的一遍）', [rows(['name', 'sigDate', 'dedTo', 'dedWish']), note('sign-note', '署名、日期、敬語：落款還沒寫的字帖會跟著改。迴向給、祝願：只用在還沒落筆的字帖；寫過的請在該字帖「更多」裡改。')]);

    var modes = MX.Sample.modes(function () { return { cfg: dc, st: st }; }, function (v) { dc.mode = v; changed('mode'); }, { compact: !phone });
    samples.push(modes);
    section('page', '字帖', '（新的文本）', [
      h('div', { class: 'frow', 'data-k': 'mode' }, [h('label', { text: MX.t('書寫方式') }), modes.el]),
      phone ? null : rows(['size', 'dir']),       // a phone writes one character at a time: these two are 進階 there
      rows(['tplFont'], '字型用於所有字帖。'),
      note('page-note', '寫過的文本會沿用上次的選擇。')]);

    section('display', '翻頁與顯示', '（這部裝置）', [rows(['turn', 'wait']), rows(['tplTone'])]);

    section('data', '資料', null, MX.Backup.panel());

    var cells = MX.Sample.cells(function () { return { cfg: dc, st: st }; }, { compact: true });
    samples.push(cells);
    var legacy = F.legacy(ctx), old = null;
    if (legacy) {
      lists.push(legacy);
      old = h('div', { 'data-role': 'legacy' }, [sub('舊版本留下的設定'), legacy,
        h('div', { class: 'btnrow' }, [h('button', { type: 'button', 'data-act': 'legacy-reset', text: MX.t('改回建議值'), onclick: function () {
          MX.Model.applyScreenType(st, st.screenType);
          st.gridDensity = 'mid'; st.tplSize = 'md'; st.lowLat = 'auto';
          Model.saveSettings();
          MX.route();
        } })])]);
    }
    section('adv', null, null, [F.block('settings', '進階選項', [
      sub('筆（新的一遍）'),
      rows(['pressRange'], '力道輕重讓線變細變粗的程度。'),
      rows(['stab'], '減少手抖造成的鋸齒。'),
      rows(['pressure'], '固定：不理會下筆的力道。'),
      h('div', { class: 'btnrow' }, [h('button', { type: 'button', 'data-act': 'pentest', text: MX.t('筆測與調校'), onclick: function () { MX.nav.go('#/pentest'); } })]),
      sub('署名與迴向（新的一遍）'),
      rows(['sigWord', 'sigDizi', 'sigHui']),
      sub('字帖（新的文本）'),
      phone ? rows(['size', 'dir']) : null,
      rows(['guides', 'box', 'punct', 'title', 'sign']),
      h('div', { class: 'btnrow' }, [h('button', { type: 'button', 'data-act': 'cfg-reset', text: MX.t('還原內建預設'), title: MX.t('這一組選項回到內建的預設'), onclick: function () {
        Model.setDefaultCfg(null);
        MX.route();
        MX.toast(MX.t('已還原內建預設'));
      } })]),
      sub('範字（所有字帖）'),
      cells.el,
      rows(['tplStyle']),
      sub('這部裝置'),
      rows(['input'], '「觸控筆」：手指和手掌不會寫出筆跡。'),
      rows(['screenType'], '電子紙用黑點格線，一般螢幕用淺灰格線。'),
      rows(['layoutMode'], '自動：小螢幕一次寫一個字。'),
      rows(['edge'], '螢幕邊緣寫不到時，加大留白。'),
      rows(['strokeTap']),
      rows(['lowLat'], '書寫區變黑時，請選「關」。'),
      rows(['perf'], '畫面較順，字跡沒那麼細緻。'),
      old
    ])]);

    about(section('about', '關於', null, []));
    refresh();
    if (sectionId && sections[sectionId]) {
      var t = sections[sectionId].querySelector('.advbtn');
      if (sectionId === 'adv' && t.getAttribute('aria-expanded') === 'false') t.click();
      jump(sectionId);
    }

    // ---- 關於 (+ updates)
    function about(ab) {
      var ver = (document.querySelector('meta[name=mx-version]') || {}).content || '';
      var native = window.MoBridge ? MX.Update.current() : '';
      ab.appendChild(h('div', { class: 'note', 'data-role': 'version', text: (native ? MX.t('App 版本 {ver} · ', { ver: native }) : '') + MX.t('網頁版本 {ver} · 字帖庫 {lib}', { ver: ver, lib: Lib.version() }) }));
      var out = h('div', { 'data-role': 'upd-result' });
      ab.appendChild(h('div', { class: 'btnrow' }, [h('button', { type: 'button', text: MX.t('檢查更新'), 'data-act': 'check-update', onclick: function () { MX.Update.check(out); } })]));
      ab.appendChild(out);
      ab.appendChild(h('div', { class: 'btnrow', 'data-role': 'about-links' }, [
        h('button', { text: MX.t('關於與隨喜'), 'data-act': 'about', onclick: function () { if (MX.Intro) MX.Intro.open(); } }),
        h('a', { class: 'btnlink plain', 'data-act': 'about-github', href: GITHUB_URL, target: '_blank', rel: 'noopener', text: MX.t('完整介紹 · GitHub') })
      ]));
      ab.appendChild(h('div', { class: 'note', 'data-role': 'privacy-note', text: MX.Notes.CREDITS.privacy }));
      var credit = function (role, k) { return h('div', { class: 'note', 'data-role': role, text: MX.Notes.CREDITS[k] }); };
      ab.appendChild(F.block('credits', '字型與資料來源', [credit('font-credit', 'font'), credit('notes-credit', 'notes'), credit('stroke-credit', 'stroke')]));
    }
  };
})();
