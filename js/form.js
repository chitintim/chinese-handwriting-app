(function () {
  'use strict';
  var MX = window.MX, h = MX.h;

  var ONOFF = [[true, '開'], [false, '關']];
  var advN = 0, listN = 0, rowN = 0;
  function press(buttons, one) {
    Array.prototype.forEach.call(buttons, function (c) { c.className = c === one ? 'on' : ''; c.setAttribute('aria-pressed', c === one ? 'true' : 'false'); });
  }

  function android() { var a = MX.Device.env().android; return a !== undefined ? !!a : /Android/i.test(navigator.userAgent || ''); }
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) { var s = arguments[i]; if (s) Object.keys(s).forEach(function (k) { t[k] = s[k]; }); }
    return t;
  }
  function note(role, text) { return h('div', { class: 'note', 'data-role': role, text: text }); }
  function lockNote() { return note('sig-lock', MX.t('落款已經寫了，不能再改。')); }
  function disable(el) { Array.prototype.forEach.call(el.querySelectorAll('input,button'), function (x) { x.disabled = true; }); }
  var F = MX.Form = {
    // per-copy config fields; content=true ones are locked once the copy has ink
    CFG: [
      { k: 'script', label: '繁簡', content: true, opts: [['trad', '繁體'], ['simp', '简体']] },
      { k: 'box', label: '外框', opts: [[true, '有'], [false, '無#kind']] },
      { k: 'guide', label: '格線', opts: [[true, '有'], [false, '無']] },
      { k: 'grid', label: '格線形狀', opts: [['mi', '米字格'], ['tian', '田字格']] },
      { k: 'size', label: '格大小', opts: [['XL', '特大 3×4'], ['L', '大 4×5'], ['ML', '中大 5×7'], ['M', '中 6×8'], ['S', '小 8×10'], ['XS', '特小 10×13']] },
      { k: 'dir', label: '方向', opts: [['v', '直書'], ['h', '橫書']] },
      { k: 'punct', label: '標點', opts: [['hide', '隱藏'], ['show', '顯示']] },
      { k: 'mode', label: '模式', opts: [['trace', '描'], ['copy', '臨'], ['recall', '默']] },
      { k: 'title', label: '標題', opts: ONOFF }
    ],
    SETTINGS: [
      { k: 'brush', label: '筆觸', pick: true, opts: [['mao', '毛筆'], ['classic', '經典'], ['xiu', '秀麗筆'], ['ying', '硬筆'], ['gang', '鋼筆'], ['custom', '自訂']] },
      { k: 'inkWidth', label: '粗細', pick: true, opts: [['thin', '細'], ['mthin', '中細'], ['mid', '中'], ['thick', '粗']] },
      { k: 'pressRange', label: '筆壓幅度', opts: [['small', '小'], ['mid', '中'], ['large', '大']] },
      { k: 'stab', label: '防抖', opts: [['off', '關'], ['light', '輕'], ['mid', '中']] },
      { k: 'tplStyle', label: '描紅樣式', opts: [['fill', '灰色'], ['dots', '網點'], ['outline', '空心']] },
      { k: 'tplFont', label: '字型', opts: [['ukai', '楷書'], ['tw', '正楷'], ['msz', '行楷'], ['wk', '硬筆']] },
      { k: 'screenType', label: '螢幕類型', opts: [['eink', '電子紙'], ['normal', '一般螢幕']] },
      { k: 'gridLook', label: '格線樣式', legacy: function (st) { return st.gridLook !== (st.screenType === 'normal' ? 'light' : 'dots'); }, opts: [['dots', '點線(黑)'], ['light', '實線淺灰'], ['black', '實線黑']] },
      { k: 'gridDensity', label: '點線疏密', legacy: function (st) { return st.gridDensity !== 'mid'; }, opts: [['sparse', '疏'], ['mid', '中'], ['dense', '密']] },
      { k: 'tplSize', label: '字大小', legacy: function (st) { return st.tplSize !== 'md'; }, opts: [['s', '小'], ['m', '中小'], ['md', '中'], ['l', '大'], ['xl', '特大']] },
      { k: 'tplTone', label: '範字深淺', opts: [['light', '淺'], ['mid', '中'], ['dark', '深']] },
      { k: 'pressure', label: '壓感', opts: [['auto', '自動'], ['off', '固定']] },
      { k: 'lowLat', label: '低延遲筆跡（實驗）', legacy: function (st) { return st.lowLat !== 'auto' && !android(); }, opts: [['auto', '自動'], ['on', '開'], ['off', '關']] },
      { k: 'layoutMode', label: '版面', opts: [['auto', '自動'], ['tablet', '平板'], ['phone', '手機']] },
      { k: 'inputMode', label: '書寫工具', input: true, when: function () { return MX.Device.hasInputChoice(); } },       // 自動 / 觸控筆 / 手指: MX.Device.inputOpts; a laptop has no choice to make
      { k: 'strokeTap', label: '雙擊看筆順', opts: ONOFF },
      { k: 'perf', label: '低解析度（較順）', opts: ONOFF },
      { k: 'autoFlip', label: '自動翻頁', opts: ONOFF },
      { k: 'phoneAuto', label: '自動下一字（手機）', opts: ONOFF },
      { k: 'flipDelay', label: '翻頁等待', opts: [['1', '1秒'], ['1.5', '1.5秒'], ['2', '2秒'], ['3', '3秒']] },
      { k: 'edgeBottom', label: '邊緣留白 下', opts: [['0', '0%'], ['2', '2%'], ['3.5', '3.5%'], ['5', '5%'], ['8', '8%']] },
      { k: 'edgeSide', label: '邊緣留白 左右上', opts: [['0', '0%'], ['1', '1%'], ['2', '2%'], ['3', '3%']] },
      { k: 'uiLang', label: '介面語言', lang: true, opts: [['trad', '繁體中文'], ['simp', '简体中文'], ['en', 'English']] },
      { k: 'textSize', label: '介面字大小', opts: [['s', '標準'], ['l', '大'], ['xl', '特大']] },
      { k: 'libScript', label: '抄寫文字繁簡', pick: true, opts: [['trad', '繁體'], ['simp', '简体']] },
      { k: 'sideNotes', label: '旁邊顯示', opts: ONOFF }
    ],
    // hiding cells that hold writing (落款 / 標題 switched off): ask first
    confirmHide: function (yes, no) {
      MX.confirm(MX.t('這些格子已經寫了字。隱藏後字跡會保留，可以再打開。'), MX.t('隱藏'), MX.t('隱藏這些格子？')).then(function (ok) { if (ok) yes(); else no(); });
    },
    // 迴向給: a name (private, optional) and the wish. acc = {get, set}; onChange('dedTo' | 'dedWish')
    dedChant: function (st) { return { get: MX.Closing.chantDed, set: function (v) { st.chantDed = { to: v.to, wish: v.wish }; } }; },
    dedRows: function (acc, onChange) {
      var v = acc.get() || {}, wish = MX.Closing.DED_WISH.indexOf(v.wish) >= 0 ? v.wish : 'pure';
      var inp = h('input', { type: 'text', value: v.to || '', placeholder: MX.t('姓名或稱呼（可不填）'), maxlength: '20', autocomplete: 'off', 'data-role': 'ded-to',
        oninput: function () { put('dedTo'); } });
      function put(k) { acc.set({ to: inp.value, wish: wish }); onChange(k); }
      return [F.row('迴向給', inp, 'dedTo'),
        F.row('祝願', F.seg([['pure', MX.t('往生淨土')], ['well', MX.t('福慧增長')], ['none', MX.t('不寫')]], wish, function (x) { wish = x; put('dedWish'); }), 'dedWish')];
    },
    // A small static sample of the stroke at the current 筆觸 / 粗細 / 筆壓幅度: three synthetic strokes at light / normal / hard pressure (n 0.1 / 0.5 / 0.95), drawn by the real
    // ink engine. Re-rendered only when update() is called (after a change of those settings). st = the settings object.
    widthSample: function (st) {
      var box = h('div', { class: 'wsample', 'data-role': 'width-sample' }), cvs = [], LABELS = [[MX.t('輕'), 0.1], [MX.t('平常'), 0.5], [MX.t('重'), 0.95]], W = 150, HH = 60, SC = 0.17;
      LABELS.forEach(function (x) {
        var c = h('canvas', { 'data-n': String(x[1]), style: 'width:' + W + 'px;height:' + HH + 'px' });
        cvs.push(c);
        box.appendChild(h('div', { class: 'wsi' }, [c, h('div', { class: 'note', text: x[0] })]));
      });
      function update() {
        var d = window.devicePixelRatio || 1, S = MX.Ink.style(st);
        cvs.forEach(function (c, k) {
          c.width = Math.round(W * d); c.height = Math.round(HH * d);
          var ctx = c.getContext('2d'), p = MX.Ink.rawFor(S, LABELS[k][1]), flat = [], i, x, y;
          ctx.setTransform(d, 0, 0, d, 0, 0);
          for (i = 0; i <= 30; i++) { x = 80 + 840 * i / 30; y = (HH / 2) / SC + 55 * Math.sin(i / 30 * Math.PI * 1.3); flat.push(Math.round(x), Math.round(y), p, 0, 0, i ? 4 : 0); }
          MX.Ink.paintStroke(ctx, flat, 0, 0, SC, S, '#000', { px: d });
        });
        box.setAttribute('data-v', (st.brush || '') + '|' + (st.inkWidth || '') + '|' + (st.pressRange || ''));
      }
      update();
      return { el: box, update: update };
    },
    // 進階選項: a collapsed block (static, no animation); open / closed is remembered per group and device (Store `setupAdv:g-<id>`, device-local: not in a backup)
    adv: function (id, kids) { return F.block(id, '進階選項', kids); },
    // the same closed block with its own title (署名與迴向)
    block: function (id, title, kids) {
      var key = 'setupAdv:g-' + id, uid = 'adv-' + id + '-' + (++advN);
      function open() { try { return !!MX.Store.get(key); } catch (e) { return false; } }
      var body = h('div', { class: 'advbody', id: uid, 'data-role': 'adv-body', 'data-adv': id }, kids);
      var btn = h('button', { type: 'button', class: 'advbtn', 'data-act': 'adv-' + id, 'aria-controls': uid, onclick: function () {
        try { if (open()) MX.Store.del(key); else MX.Store.set(key, 1); } catch (e) { MX.err(e); }
        sync();
      } });
      function sync() {
        var o = open();
        body.hidden = !o;
        btn.setAttribute('aria-expanded', o ? 'true' : 'false');
        btn.innerHTML = '';
        btn.appendChild(h('span', { text: MX.t(title) }));
        btn.appendChild(MX.icon(o ? 'tri-u' : 'tri-d', 18));
      }
      sync();
      return h('div', { class: 'advgrp', 'data-role': 'adv-group', 'data-adv-group': id }, [btn, body]);
    },
    // ---- one list of option rows for any screen (DESIGN 7.1 A). keys = CFG / SETTINGS keys, the signature keys (name sign sigDate sigWord sigDizi sigHui dedTo dedWish) and the
    // merged ones (guides turn wait beside edge scriptAll input). -> element .flist with one .frow[data-k] per key that applies here and now; a change that makes other rows apply (or
    // not) redraws them, never the text field being typed in.
    //   ctx = {st: the app settings, cfg?: the choices the 字帖 rows edit, copy?: the 字帖 (pen and signature rows then edit it: Model.setPen / setSig / setDed; cfg defaults to copy.cfg),
    //          text?: the library text, pen?, sig?: {get() -> object, set(patch)} to keep the pen / signature somewhere else, buddhist: true | false | null (not known: all rows),
    //          locked?: true when the content is fixed (繁簡 is then plain text; a copy with ink is locked by itself), on(k, v): called after a change}
    // App settings and the copy's pen / signature are saved here; after a change of a `cfg` row the caller saves and lays out (on).
    list: function (keys, ctx) {
      var el = h('div', { class: 'flist' }), rows = {}, extra = [], M = MX.Model;
      var uid = 'fl' + (++listN);
      function applies(k) { var d = F.def(k, ctx); return d && d.when() ? d : null; }
      function sync() {
        extra.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
        extra = [];
        var next = null;
        keys.slice().reverse().forEach(function (k) {
          var old = rows[k], d = applies(k), row = null;
          if (old && d && old.querySelector('input[type=text]')) { next = old; return; }       // never the field being typed in
          if (d) row = d.row(change);
          if (old && (!row || old.outerHTML !== row.outerHTML)) { el.removeChild(old); delete rows[k]; old = null; }
          if (!old && row) { el.insertBefore(row, next); rows[k] = row; }
          if (rows[k]) next = rows[k];
        });
        // the locks of a written 落款 / 迴向給
        var ink = ctx.copy ? M.signInk(ctx.copy) : { sig: false, ded: false }, last = null;
        keys.forEach(function (k) {
          var r = rows[k];
          if (!r) return;
          if ((ink.sig && ['name', 'sigDate', 'sigWord', 'sigDizi', 'sigHui'].indexOf(k) >= 0) || (ink.ded && (k === 'dedTo' || k === 'dedWish'))) { disable(r); last = r; }
        });
        if (last) { var n = lockNote(); el.insertBefore(n, last.nextSibling); extra.push(n); }
        if (rows.dedTo) { var dn = note('ded-note', dedNote()), after = rows.dedWish || rows.dedTo; el.insertBefore(dn, after.nextSibling); extra.push(dn); }
      }
      // one line under 迴向給: what will be written (the chosen wish, once there is a name) and that the name stays here
      function dedNote() {
        var d = MX.Closing.dedOf(ctx.copy ? ctx.copy.ded : { to: ctx.st.dedTo, wish: ctx.st.dedWish }), w = d ? d.wish : 'none';
        return MX.t(w === 'pure' ? '寫成「迴向○○○往生淨土」一行。' : (w === 'well' ? '寫成「迴向○○○福慧增長」一行。' : '寫成「迴向○○○」一行。')) + MX.I18n.sep() + MX.t('名字只存在這部裝置，不會上傳（你儲存的圖片和備份裡會有）。');
      }
      function change(k, v) { if (ctx.on) ctx.on(k, v); sync(); }
      el.setAttribute('data-list', uid);
      sync();
      el.sync = sync;
      return el;
    },
    // the rows of options that are gone but still hold another value than the one the app would choose (DESIGN 5.4), or null. Setting one to that value: it is not drawn next time.
    legacy: function (ctx) {
      var keys = F.SETTINGS.filter(function (f) { return f.legacy && f.legacy(ctx.st); }).map(function (f) { return f.k; });
      return keys.length ? F.list(keys, assign({}, ctx, { keep: keys })) : null;
    },
    // one key of F.list: {when() -> applies here and now, row(change) -> the .frow}
    def: function (k, ctx) {
      var M = MX.Model, D = MX.Device, st = ctx.st, copy = ctx.copy || null, cfg = ctx.cfg || (copy && copy.cfg) || null, bud = ctx.buddhist;
      var textId = copy ? copy.textId : (ctx.text && ctx.text.id), keep = !!ctx.keep && ctx.keep.indexOf(k) >= 0;
      var ALL = function () { return true; };
      function save() { if (st === M.settings) M.saveSettings(); }
      function mk(label, ctrl) { return F.row(label, ctrl, k); }
      function choice(label, opts, value, set, when) {
        return { when: when || ALL, row: function (change) { return mk(label, F.seg(opts, value(), function (v) { set(v); change(k, v); })); } };
      }
      function field(key) { return F.SETTINGS.concat(F.CFG).filter(function (f) { return f.k === key; })[0]; }
      var pen = ctx.pen || (copy ? { get: function () { return M.penOf(copy); }, set: function (p) { M.setPen(copy, p); } } : {
        get: function () { return st; },
        set: function (p) {
          Object.keys(p).forEach(function (x) { st[x] = p[x]; if (x === 'brush' || x === 'inkWidth') { st.picked = assign({}, st.picked); st.picked[x] = true; } });
          save();
        }
      });
      var SIGKEY = { date: 'sigDate', word: 'sigWord', dizi: 'sigDizi', hui: 'sigHui', name: 'name' };
      var sig = ctx.sig || (copy ? {
        get: function () { var s = MX.Closing.sigFor(copy), x = s.x || {}; return assign({}, s, { date: x.date || s.date, word: x.word || s.word, hui: x.hui !== undefined ? x.hui : s.hui }); },
        set: function (p, edit) { M.setSig(copy, p, edit); }
      } : {
        get: function () { return MX.Closing.sigSetting(st); },
        set: function (p) { Object.keys(p).forEach(function (x) { st[SIGKEY[x]] = p[x]; }); save(); }
      });
      var ded = copy ? { get: function () { return copy.ded || { wish: copy._dedWish }; }, set: function (v, edit) { M.setDed(copy, v, edit); } } :
        { get: function () { return { to: st.dedTo, wish: st.dedWish }; }, set: function (v) { st.dedTo = v.to; st.dedWish = v.wish; save(); } };
      function inked(test) { return !!copy && Object.keys(M.loadInk(copy).ink).some(function (c) { return copy.ink[c].length && test(c); }); }
      // a 字帖 switch whose cells may hold writing
      function cellSwitch(label, test) {
        return { when: function () { return !!cfg; }, row: function (change) {
          var r = mk(label, F.seg(ONOFF, cfg[k] !== false, function (v) {
            function go() {
              cfg[k] = v;
              if (k === 'title' && textId && MX.Library.isCustom(textId)) { cfg.titleOpt = true; delete cfg.titleAuto; }       // Model.textCfg
              change(k, v);
            }
            if (v || !inked(test)) { go(); return; }
            F.confirmHide(go, function () { F.syncSeg(r.parentNode, k, true); });
          }));
          return r;
        } };
      }
      function cfgChoice(label, opts) { return choice(label, opts, function () { return cfg[k]; }, function (v) { cfg[k] = v; }, function () { return !!cfg; }); }
      function setting(label, opts, when) {
        return choice(label, opts, function () { return st[k]; }, function (v) {
          st[k] = v;
          if (k === 'screenType') M.applyScreenType(st, v);
          save();
        }, when);
      }
      function penChoice(label, opts, when) { return choice(label, opts, function () { return pen.get()[k]; }, function (v) { var p = {}; p[k] = v; pen.set(p); }, when); }
      function sigChoice(label, key, opts, value, when) { return choice(label, opts, function () { return value(sig.get()); }, function (v) { var p = {}; p[key] = v; sig.set(p); }, when); }
      var turnKey = D.isPhone() ? 'phoneAuto' : 'autoFlip';
      var buddhist = function () { return bud !== false; };
      switch (k) {
        case 'script': return { when: function () { return !!cfg; }, row: function (change) {
          var f = field('script'), fixed = !!ctx.locked || inked(ALL);
          return mk('繁簡', fixed ? h('span', { class: 'fixed', text: MX.t(cfg.script === 'simp' ? '简体' : '繁體') }) : F.seg(f.opts, cfg.script, function (v) { cfg.script = v; change(k, v); }));
        } };
        case 'mode': case 'dir': case 'punct': case 'box': case 'grid': case 'guide': return cfgChoice(field(k).label, field(k).opts);
        case 'size': return cfgChoice('格大小', [['XL', '特大'], ['L', '大'], ['ML', '中大'], ['M', '中'], ['S', '小'], ['XS', '特小']]);
        case 'title': return cellSwitch('標題', function (c) { return c.charAt(0) === 't'; });
        case 'sign': return cellSwitch('落款', function (c) { return c.charAt(0) === 's'; });
        case 'guides': return choice('格線', [['mi', '米字格'], ['tian', '田字格'], ['none', '無#kind']], function () { return cfg.guide === false ? 'none' : cfg.grid; },
          function (v) { if (v === 'none') cfg.guide = false; else { cfg.guide = true; cfg.grid = v; } }, function () { return !!cfg; });
        case 'name': return { when: ALL, row: function (change) {
          var edit = {}, inp = h('input', { type: 'text', value: sig.get().name || '', placeholder: MX.t('輸入姓名（落款與印章用）'), maxlength: '20', 'data-role': 'name',
            oninput: function () { sig.set({ name: inp.value }, edit); change(k, inp.value); },
            onchange: function () { delete edit.name; } });
          return mk('署名', inp);
        } };
        case 'sigDate': return sigChoice('日期', 'date', [['gz', '干支年'], ['ce', '公元年'], ['none', '不寫']], function (s) { return s.date; });
        case 'sigWord':
          var words = bud === true ? [['jing', '敬書'], ['lu', '恭錄'], ['mu', '沐手敬書']] : (bud === false ? [['shu', '書'], ['lin', '臨']] : [['jing', '敬書'], ['lu', '恭錄'], ['mu', '沐手敬書'], ['shu', '書'], ['lin', '臨']]);
          return sigChoice('敬語', 'word', words, function (s) { return words.some(function (w) { return w[0] === s.word; }) ? s.word : words[0][0]; });
        case 'sigDizi': return sigChoice('弟子', 'dizi', ONOFF, function (s) { return s.dizi; }, buddhist);
        case 'sigHui': return sigChoice('迴向偈', 'hui', ONOFF, function (s) { return s.hui; }, buddhist);
        case 'dedTo': return { when: buddhist, row: function (change) {
          var edit = {}, inp = h('input', { type: 'text', value: ded.get().to || '', placeholder: MX.t('姓名或稱呼（可不填）'), maxlength: '20', autocomplete: 'off', 'data-role': 'ded-to',
            oninput: function () { ded.set({ to: inp.value, wish: ded.get().wish || st.dedWish || 'pure' }, edit); change(k, inp.value); },
            onchange: function () { delete edit.ded; } });
          return mk('迴向給', inp);
        } };
        case 'dedWish': return choice('祝願', [['pure', '往生淨土'], ['well', '福慧增長'], ['none', '不寫']],
          function () { var w = ded.get().wish || st.dedWish; return MX.Closing.DED_WISH.indexOf(w) >= 0 ? w : 'pure'; },
          function (v) { ded.set({ to: ded.get().to, wish: v }); if (!copy) st.dedWish = v; save(); },
          function () { return buddhist() && !!MX.Closing.dedOf(ded.get()); });
        case 'brush':
          var f = field('brush');
          return penChoice(f.label, f.opts.filter(function (o) { return o[0] !== 'custom' || pen.get().custom || pen.get().brush === 'custom'; }));
        case 'inkWidth': case 'pressRange': case 'stab': case 'pressure': return penChoice(field(k).label, field(k).opts);
        case 'turn': return choice(D.isPhone() ? '自動下一字' : '自動翻頁', ONOFF, function () { return st[turnKey] !== false; }, function (v) { st[turnKey] = v; save(); });
        case 'wait': return { when: function () { return st[turnKey] !== false; }, row: function (change) {
          return mk('等待', F.seg(field('flipDelay').opts, st.flipDelay, function (v) { st.flipDelay = v; save(); change(k, v); }));
        } };
        case 'beside':
          var opts = [['none', '不顯示']];
          if (!textId || MX.Library.hasBai(textId)) opts.push(['bai', '白話#beside']);
          if (!D.isPhone() && (!textId || MX.Library.hasNotes(textId, copy ? M.sid(copy) : undefined))) opts.push(['notes', '要旨字詞']);
          return choice('旁邊顯示', opts, function () { return MX.Bai.on() && opts.some(function (o) { return o[0] === 'bai'; }) ? 'bai' : (st.sideNotes && !D.isPhone() ? 'notes' : 'none'); },
            function (v) { MX.Bai.set(v === 'bai'); st.sideNotes = v === 'notes'; save(); }, function () { return opts.length > 1; });
        case 'edge':
          var std = ['3.5', D.env().ios ? '2' : '1'], EDGE = { small: ['0', '0'], std: std, large: ['8', '3'] };
          var cur = function () { return Object.keys(EDGE).filter(function (x) { return EDGE[x][0] === String(st.edgeBottom) && EDGE[x][1] === String(st.edgeSide); })[0] || 'custom'; };
          var eopts = [['small', '小'], ['std', '標準'], ['large', '大']];
          if (cur() === 'custom') eopts.push(['custom', '自訂']);
          return choice('邊緣留白', eopts, cur, function (v) { if (EDGE[v]) { st.edgeBottom = EDGE[v][0]; st.edgeSide = EDGE[v][1]; save(); } }, function () { return !D.isPhone() && !D.env().desktop; });
        case 'scriptAll': case 'libScript': return choice('抄寫文字繁簡', [['trad', '繁體'], ['simp', '简体']], function () { return st.libScript; }, function (v) { M.setScriptAll(v); if (cfg && !copy) cfg.script = v; });
        case 'input': case 'inputMode': return { when: function () { return D.hasInputChoice(); }, row: function (change) { return mk('書寫工具', F.inputSeg(st, function (v) { save(); change(k, v); })); } };
        case 'textSize': return choice(field(k).label, field(k).opts, function () { return st.textSize === 'l' || st.textSize === 'xl' ? st.textSize : 's'; }, function (v) { st.textSize = v; save(); MX.applyTextSize(v); });
        case 'uiLang': return choice(field(k).label, field(k).opts, function () { return MX.I18n.lang; }, function (v) { MX.I18n.set(v); });
        case 'screenType': case 'layoutMode': case 'tplFont': case 'tplStyle': return setting(field(k).label, field(k).opts);
        case 'tplTone': return setting('範字深淺', field(k).opts);
        case 'perf': return setting('低解析度（較順）', ONOFF, function () { return (window.devicePixelRatio || 1) > 1 || !!st.perf; });
        case 'strokeTap': return setting('雙擊看筆順', ONOFF, function () { return !D.isPhone() && !D.env().desktop && D.input(st).mode === 'pen'; });
        case 'gridLook': case 'gridDensity': case 'tplSize': return setting(field(k).label, field(k).opts);
        case 'lowLat': return setting(field(k).label, field(k).opts, function () { return keep || android(); });
        default: return null;
      }
    },
    // segmented single-choice control
    seg: function (opts, value, onChange, disabled) {
      var wrap = h('div', { class: 'seg', role: 'group' });
      opts.forEach(function (o) {
        var b = h('button', {
          type: 'button', text: MX.t(o[1]), class: o[0] === value ? 'on' : '', disabled: disabled ? true : null,
          'data-v': String(o[0]), 'aria-pressed': o[0] === value ? 'true' : 'false',
          onclick: function () {
            press(wrap.children, b);
            onChange(o[0]);
          }
        });
        wrap.appendChild(b);
      });
      return wrap;
    },
    // 書寫工具 segmented control for a settings object (MX.Device.inputOpts / setInput). onChange(v) after the choice was stored in st; saving is the caller's job.
    inputSeg: function (st, onChange) {
      var D = MX.Device;
      return F.seg(D.inputOpts(), D.inputValue(st), function (v) { D.setInput(st, v); if (onChange) onChange(v); });
    },
    // the label names its control: a field by for / id, a group of buttons by aria-labelledby
    row: function (label, ctrl, key) {
      var l = h('label', { text: MX.t(label) }), n = ++rowN;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(ctrl.tagName)) { if (!ctrl.id) ctrl.id = 'fc' + n; l.htmlFor = ctrl.id; }
      else { l.id = 'fl-l' + n; if (!ctrl.getAttribute('role')) ctrl.setAttribute('role', 'group'); ctrl.setAttribute('aria-labelledby', l.id); }
      return h('div', { class: 'frow', 'data-k': key || null }, [l, ctrl]);
    },
    // highlight `value` in the segmented control of row `key` inside `root` (after the value was changed from elsewhere)
    syncSeg: function (root, key, value) {
      var row = root && root.querySelector('[data-k="' + key + '"]');
      if (!row) return;
      var all = row.querySelectorAll('button');
      press(all, Array.prototype.filter.call(all, function (b) { return b.getAttribute('data-v') === String(value); })[0]);
    },
    // plain rows for SETTINGS definitions (筆測): obj = the object read and changed; onChange(k, v)
    build: function (fields, obj, onChange) {
      var box = h('div');
      fields.forEach(function (f) {
        box.appendChild(F.row(f.label, F.seg(f.opts, obj[f.k], function (v) {
          obj[f.k] = v;
          if (f.pick) { if (!obj.picked || typeof obj.picked !== 'object') obj.picked = {}; obj.picked[f.k] = true; }   // explicit choice: never replaced by a changed default
          if (onChange) onChange(f.k, v);
        }), f.k));
      });
      return box;
    }
  };
})();
