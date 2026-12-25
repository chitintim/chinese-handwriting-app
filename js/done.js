(function () {
  'use strict';
  // 圓滿完成 (#/done/<copyId>): what a writer sees on finishing a copy, and again from 已完成. It says that the work is kept, offers one next step (下一章, else 儲存／分享),
  // and, while the 落款 is not written yet, a place for 署名 and 迴向給. No scrolling on any device: nothing is added here that would not fit.
  var MX = window.MX, h = MX.h, Model = MX.Model, Lib = MX.Library, S = MX.Screens;
  // which fields this session offered for a copy: a row stays (filled in, so a slip can be corrected) when the screen is drawn again, e.g. after 解說 or 儲存作品
  var asked = {};

  function nth(copy) {       // 第 n 遍: the copies of this section in the order they were first finished
    var seen = [];
    Model.doneList().filter(function (d) { return d && d.textId === copy.textId && (d.sectionId || 'main') === Model.sid(copy); })
      .sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); })
      .forEach(function (d) { if (seen.indexOf(d.copyId) < 0) seen.push(d.copyId); });
    var i = seen.indexOf(copy.id);
    return i >= 0 ? i + 1 : Math.max(1, seen.length);
  }

  S.done = async function (root, copyId) {
    var c = Model.copies[copyId];
    if (!c) { MX.nav.replace('#/'); return; }
    if (!c.completedAt) { MX.nav.replace(S.hash(c.status === 'archived' ? 'view' : 'practice', c.id)); return; }
    var sid = Model.sid(c), el = S.ui.screen(root, MX.t('圓滿完成'), S.backFor(c.textId));
    el.className += ' donescreen';
    el.setAttribute('data-screen', 'done');
    el.setAttribute('data-copy', c.id);
    var col = h('div', { class: 'donecol' });
    el.appendChild(col);
    var view, text;
    try { view = await Lib.getView(c.textId, sid); text = await Lib.getText(c.textId); } catch (e) { MX.err(e); }
    if (!el.isConnected) return;
    var script = c.cfg.script === 'simp' ? 'simp' : 'trad';
    var name = view ? (view.multi ? Lib.join([view.textTitle, view.sectionTitle], ' · ') : view.title) : (Lib.entry(c.textId) || {}).title;
    var title = name ? Lib.ts(name, script) : c.textId, n = nth(c);
    col.appendChild(h('p', { class: 'donewhat', 'data-role': 'done-what', text: (c.activeMs >= 60000) ? MX.t('《{title}》第 {n} 遍 · 用時約 {time}', { title: title, n: n, time: MX.fmtDuration(c.activeMs) }) : MX.t('《{title}》第 {n} 遍', { title: title, n: n }) }));
    col.appendChild(h('p', { class: 'donekept', 'data-role': 'done-kept', text: MX.t('已存在「我的作品」') }));
    if (!view) { col.appendChild(h('p', { class: 'note', text: MX.t('無法載入這篇文本，作品仍然保存著。') })); return; }

    Model.loadInk(c);
    Model.upgradeKeys(c, view);
    var buddhist = view.category === 'buddhist';

    // ---- 署名 and 迴向給, only while the 落款 is on and unwritten; typed straight into this copy
    if (c.cfg.sign !== false && !Model.signInk(c).sig) {
      var was = asked[c.id] || {}, keys = [];
      if (was.name || !MX.Closing.sigFor(c).name) { keys.push('name'); was.name = true; }
      if (buddhist && !Model.signInk(c).ded && (was.ded || !MX.Closing.dedOf(c.ded))) { keys.push('dedTo', 'dedWish'); was.ded = true; }
      asked[c.id] = was;
      if (keys.length) {
        var retotal = function () { c.total = MX.Layout.cellsFor(view, c).length; Model.saveMeta(c); };
        col.appendChild(h('div', { class: 'donesign', 'data-role': 'done-sign' }, [
          h('p', { class: 'donehint', text: was.ded ? MX.t('可加上署名與迴向（不填也可以）') : MX.t('可加上署名（不填也可以）') }),
          MX.Form.list(keys, { st: Model.settings, copy: c, buddhist: buddhist, on: retotal })
        ]));
      }
    }

    // ---- the next step: 下一章 when the text goes on, else 儲存／分享; the other one is as large, not black
    var secs = text.sections.map(function (s) { return s.id; }), at = secs.indexOf(sid), next = at >= 0 && at < secs.length - 1 ? secs[at + 1] : null;
    function fail(e) { MX.err(e); MX.toast(MX.t('打不開，請再試一次')); }
    function save() {
      // drawn again after the sheet is closed: a name typed there is shown here too
      MX.Export.openSheet(MX.Export.ctx(c, view, MX.Layout.cellsFor(view, c)), { onClose: function () { if (el.isConnected) MX.route(); } });
    }
    var main = h('div', { class: 'donemain', 'data-role': 'done-actions' });
    if (next) main.appendChild(h('button', { type: 'button', class: 'on big', 'data-act': 'nextsec', text: MX.t('下一章'), onclick: function () { S.write(c.textId, next).catch(fail); } }));
    main.appendChild(h('button', { type: 'button', class: next ? 'big' : 'on big', 'data-act': 'export', text: MX.t('儲存／分享'), onclick: save }));
    col.appendChild(main);

    var more = h('div', { class: 'donemore', 'data-role': 'done-more' });
    if (Lib.hasNotes(c.textId, sid)) more.appendChild(h('button', { type: 'button', 'data-act': 'notes', text: MX.t('解說'), onclick: function () { location.hash = S.hash('notes', c.textId, sid, 'copy=' + c.id); } }));
    var open = Model.resumable(c.textId, sid), going = !!open && Model.recount(Model.loadInk(open) && open) > 0;
    more.appendChild(h('button', { type: 'button', 'data-act': 'newcopy', text: going ? MX.t('繼續抄寫') : MX.t('再抄一遍'), onclick: function () { S.write(c.textId, sid).catch(fail); } }));
    if (Lib.hasChant(c.textId)) more.appendChild(h('button', { type: 'button', 'data-act': 'chant-read', text: MX.t('誦讀'), onclick: function () { location.hash = S.hash('chant', c.textId, sid); } }));
    col.appendChild(more);
    MX.nav.restore();
  };
})();
