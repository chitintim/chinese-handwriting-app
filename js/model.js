(function () {
  'use strict';
  var MX = window.MX;
  var Store = MX.Store;

  var DEF_SETTINGS = {
    inkWidth: 'thin', tplStyle: 'fill', tplTone: 'mid', gridLook: 'dots', gridDensity: 'mid', tplSize: 'md', tplFont: 'ukai', autoFlip: true, flipDelay: '2',
    name: '', perf: false, pressure: 'auto', autoNext: true, touchPrompted: false,
    brush: 'mao', custom: null, picked: {}, stab: 'light', pressFloor: 0, pressN: 0, pressLo: 0, pressHi: 0, pressCal: false, pressMx: [], pressMd: [], pressNm: 0, pressKnots: null, pressRange: 'mid',
    edgeBottom: '3.5', edgeSide: (MX.Device && MX.Device.env().ios) ? '2' : '1',     // iOS: keep the cells clear of Safari's edge-swipe-back
    screenType: '', exp: null, libScript: 'trad',
    sigDate: 'gz', sigWord: '', sigDizi: true, sigHui: false,
    dedTo: '', dedWish: 'pure',       // 迴向給: a name (private, optional) and the wish; see Closing.dedOf
    autoNotes: true, sideNotes: false, strokeTap: true, strokeSpeed: 'mid',
    layoutMode: 'auto', inputMode: 'auto', phoneAuto: true, lowLat: 'auto',
    uiLang: '',               // interface language (docs/SPEC.md revision 22): 'trad' | 'simp' | 'en'; device-level (kept out of a backup like inputMode); '' = not chosen yet (first start detects it)
    textSize: 's',          // 介面字大小: 's' | 'l' | 'xl' (MX.textScale); this device's own, like screenType (backup.js ownScreen)
    cfgDefault: null          // 新字帖預設: the copy choices (CFG_KEYS) a text that was never started begins with; null = the built-in DEF_CFG
  };
  var DEF_CFG = {
    script: 'trad', mode: 'trace', grid: 'mi', box: true, guide: true, size: 'M', dir: 'v', punct: 'hide',
    title: true, closing: false, sign: true
  };
  var CFG_KEYS = ['script', 'mode', 'grid', 'box', 'guide', 'size', 'dir', 'punct', 'title', 'sign'];       // the choices of the setup screen (what 新字帖預設 and a text's remembered choices hold)
  var CONTENT_KEYS = ['script'];       // title / 落款 can be switched any time: their ink has its own keys (t<i> / s<i>), the body's never shift

  // Older records used grid: mi | tian | fang | none. Now: grid = guide style (mi | tian), box = outer cell border, guide = inner lines.
  function normCfg(c) {
    if (!c) return c;
    if (c.grid === 'fang') { c.grid = 'mi'; if (c.guide === undefined) c.guide = false; }
    else if (c.grid === 'none') { c.grid = 'mi'; if (c.box === undefined) c.box = false; if (c.guide === undefined) c.guide = false; }
    return c;
  }

  // the withdrawn 觸控板書寫 (laptop trackpad writing, SPEC revision 15): its settings and its one-time banner flag are removed
  var PAD_KEYS = ['padMode', 'padFine', 'padGain'];
  // 書寫工具 from the two switches it replaced: 手指書寫 on -> 手指; else 手機手指書寫 off -> 觸控筆; else 自動 (the old defaults)
  function legacyInput(s) { return s.acceptTouch === true ? 'touch' : (s.phoneTouch === false ? 'pen' : 'auto'); }

  function pickCfg(c) {
    var o = {};
    CFG_KEYS.forEach(function (k) { if (c && c[k] !== undefined) o[k] = c[k]; });
    return o;
  }

  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      if (s) Object.keys(s).forEach(function (k) { t[k] = s[k]; });
    }
    return t;
  }
  // ---- what a copy freezes of the pen (copy.pen; Model.penOf) and, on finishing / archiving, of the learned pressure (copy.pen.cal)
  var PEN_KEYS = ['brush', 'custom', 'inkWidth', 'pressRange', 'stab', 'pressure'];
  var CAL_KEYS = ['pressFloor', 'pressLo', 'pressHi', 'pressNm', 'pressCal', 'pressKnots'];
  function clone(v) { return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; }
  function penSnap(st) {
    var o = {};
    PEN_KEYS.forEach(function (k) { if (k !== 'custom' || st.brush === 'custom') o[k] = clone(st[k]); });
    return o;
  }
  function calSnap(st) {
    var o = {};
    CAL_KEYS.forEach(function (k) { o[k] = clone(st[k]); });
    return o;
  }
  function finished(c) { return !!c.completedAt || c.status === 'archived'; }
  // ink keys of a copy -> {sig: ink in a 落款 cell (s0..s499), ded: ink in a 迴向給 cell (s500..)}. A copy of before keyv 2 numbered every cell in one row: its 落款 is the tail.
  function signKeys(c, keys) {
    var D = MX.Closing.DED_KEY, out = { sig: false, ded: false }, tail = Infinity, n;
    if (!(c.keyv >= 2) && c.signStr && (!c.cfg || c.cfg.sign !== false)) {
      n = Array.from(c.signStr).filter(function (ch) { return !/\s/.test(ch); }).length;
      if (n) tail = Math.max(0, (c.total || 0) - n);
    }
    keys.forEach(function (k) {
      if (k.charAt(0) === 's') { if (+k.slice(1) < D) out.sig = true; else out.ded = true; }
      else if (!(c.keyv >= 2) && +k >= tail) out.sig = true;
    });
    return out;
  }
  // the cells of copy `id` that hold strokes in the store
  function storedInk(id) {
    var pre = 'ink:' + id + ':';
    return Store.keys(pre).filter(function (k) { var v = Store.get(k); return v && v.length; }).map(function (k) { return k.slice(pre.length); });
  }
  function inkKeys(c) {
    return c.ink ? Object.keys(c.ink).filter(function (k) { return c.ink[k] && c.ink[k].length; }) : storedInk(c.id);
  }

  // ---- the signature cells: 'sig' = 落款 (s0..s499), 'ded' = 迴向給 (s500..), null = any other cell. Their characters follow copy.sig / copy.ded.
  function signGroup(k) { return k.charAt(0) === 's' ? (+k.slice(1) < MX.Closing.DED_KEY ? 'sig' : 'ded') : null; }
  // do two values of copy.sig / copy.ded write the same characters? (undefined = not recorded: compatible)
  function sameSign(g, a, b) {
    if (a === undefined || b === undefined) return true;
    if (g === 'ded') return JSON.stringify(MX.Closing.dedOf(a)) === JSON.stringify(MX.Closing.dedOf(b));
    var x = MX.Closing.sigOf(a), y = MX.Closing.sigOf(b);
    return [x.name, x.date, x.word, x.dizi, x.hui].join() === [y.name, y.date, y.word, y.dizi, y.hui].join();
  }
  // ---- what 清除 took out of a copy (sys:cleared:<copyId>): {at, cells: {<ink key>: [stored strokes]}, sig?, ded?, prev?}. sig / ded = what the signature cells of this layer were
  // written under. A newer clear goes on top; an older entry it cannot take in (the same cell with other writing, or written under another signature) stays in prev: nothing is dropped.
  function clearedLayers(rec) { var a = []; for (; rec; rec = rec.prev) a.push(rec); return a; }
  function chainLayers(list) {
    var top = null;
    for (var i = list.length - 1; i >= 0; i--) if (Object.keys(list[i].cells).length) { var l = assign({}, list[i]); l.prev = top || undefined; top = l; }
    return top;
  }
  function stackCleared(layer, rec) {
    var top = { at: Date.now(), cells: assign({}, layer.cells), sig: layer.sig, ded: layer.ded }, out = [top];
    function has(g) { return Object.keys(top.cells).some(function (k) { return signGroup(k) === g; }); }
    clearedLayers(rec).forEach(function (old) {
      var rest = {};
      Object.keys(old.cells).forEach(function (k) {
        var g = signGroup(k), fits = !g || !has(g) || sameSign(g, top[g], old[g]);
        if (fits && top.cells[k] === undefined) {
          if (g && !has(g)) top[g] = old[g];
          top.cells[k] = old.cells[k];
        } else if (!fits || JSON.stringify(top.cells[k]) !== JSON.stringify(old.cells[k])) rest[k] = old.cells[k];
      });
      out.push({ at: old.at, cells: rest, sig: old.sig, ded: old.ded });
    });
    return chainLayers(out);
  }

  var META = ['id', 'textId', 'sectionId', 'status', 'createdAt', 'updatedAt', 'cfg', 'signStr', 'pos', 'activeMs',
    'filled', 'total', 'completedAt', 'archivedAt', 'bodyN', 'nTitle', 'nSign', 'keyv', 'fp', 'fpAck', 'libv', 'ded', 'nDed', 'dedOwn', 'sig', 'pen'];
  // fields a tab may not know about (set by another tab): never erased by writing a record without them. A 迴向給 removed on purpose is null, not undefined.
  var KEEP_META = ['sig', 'pen', 'ded', 'dedOwn'];       // ded = 迴向給 of this copy {to, wish} (Closing.dedOf), taken from the settings when the copy is made
  // per copy, those fields (as JSON) as this tab last read or wrote them: it writes one only when it changed it itself, else the stored value stays (saveMeta)
  var seenOf = new WeakMap();
  function seen(c) { var s = seenOf.get(c); if (!s) seenOf.set(c, s = {}); return s; }
  // a session without IndexedDB (mode 'ls' | 'mem'): the settings it started from, to tell what the user changed in it (Store lays only that over the stored settings later)
  var base = null, earlier = [];
  // learned from the pen, not chosen: never laid over what the device had learned
  var LEARNED = ['pressFloor', 'pressN', 'pressLo', 'pressHi', 'pressCal', 'pressMx', 'pressMd', 'pressNm', 'pressKnots', 'upgrading'];
  function noteBlind() {
    var changed = earlier.slice();
    Object.keys(M.settings).forEach(function (k) {
      if (LEARNED.indexOf(k) < 0 && changed.indexOf(k) < 0 && JSON.stringify(M.settings[k]) !== base[k]) changed.push(k);
    });
    Store.set('sys:blind', { changed: changed });
  }

  var M = MX.Model = {
    CONTENT_KEYS: CONTENT_KEYS, CFG_KEYS: CFG_KEYS, normCfg: normCfg, DEF_CFG: DEF_CFG, DEF_SETTINGS: DEF_SETTINGS,
    copies: {},

    // Library sections: a copy / completion record without sectionId (everything stored before the multi-text library) belongs to section 'main'.
    sid: function (c) { return (c && c.sectionId) || 'main'; },
    SCHEMA: 9,
    PEN_KEYS: PEN_KEYS,
    signGroup: signGroup, sameSign: sameSign, clearedLayers: clearedLayers, chainLayers: chainLayers, stackCleared: stackCleared,

    init: function () {
      // Stored-data schema marker. Records only ever gain optional fields (defaults are merged below).
      //   1 -> 2: copy:* and done:* records get sectionId 'main' (the heart sutra's only section; nothing else existed before); the template glyph size
      //           default moved from 中 0.70 (key 'm') to 中 0.75 (key 'md'), so a stored 'm' (the old default) becomes 'md'. Ink, cfg and tallies are untouched.
      //   2 -> 3: new pen defaults 秀麗筆 / 筆粗 中細. settings.picked = {brush, inkWidth} marks a value the user chose explicitly. Settings stored by older builds hold the old
      //           defaults (毛筆, 中) whether chosen or not, so those become the new defaults; any other stored value was a deliberate choice and is kept (picked).
      //           Ink is raw samples, so old strokes simply re-render with the current style.
      //   3 -> 4: title (標題) and 落款 are on by default; the per-text config template of older builds stored the old defaults (off) whether chosen or not, so a stored
      //           title / sign of false becomes true there (copies keep their own config). Ink keys: copies get keyv 2 when first opened (Model.upgradeKeys).
      //   4 -> 5: new pen defaults 毛筆 / 筆粗 細 (user feedback on 0.5.2). Every stored settings object holds the defaults of the build that wrote it (brush 'xiu' / 'mao', inkWidth 'mthin' / 'mid' ...)
      //           whether chosen or not; settings.picked marks what the user chose explicitly in the UI. Anything not picked is dropped, so it follows the current default.
      //   5 -> 6: copy choices have one rule (docs/SPEC.md "Choices and memory"): the text's own remembered choices (textcfg:<id>), else 新字帖預設 (settings.cfgDefault, new, starts empty),
      //           else the built-in DEF_CFG. Stored text templates are normalised once (legacy grid values 方格 / 無) so a text's sections compare exactly; nothing else is rewritten.
      //   6 -> 7: one 書寫工具 setting (settings.inputMode: auto | pen | touch on a touch device; docs/SPEC.md "Input type") replaces the two overlapping switches 手指書寫 (acceptTouch,
      //           default off, tablet layout) and 手機手指書寫 (phoneTouch, default on, phone layout): acceptTouch true -> 'touch'; else phoneTouch false -> 'pen'; else 'auto' (= what both defaults did).
      //           Both old keys are removed, and so are the settings of the withdrawn 觸控板書寫 (padMode / padFine / padGain) and its banner flag sys:padTip. Nothing else is touched; the choice is device-level (a backup neither carries nor overwrites it).
      //   7 -> 8: every copy remembers a text fingerprint (copy.fp, Library.fingerprint: the CJK characters of the body it was written against + the cell layout version) and the library
      //           version it was made with (copy.libv). The library is not loaded yet when this runs, so nothing is rewritten here: Model.backfillFp() (called by main.js once the library
      //           is loaded, and again after an import) gives each copy without one the fingerprint of the CURRENT library text, the best that can be done for writings made before
      //           (a copy opened before that happens adopts it too, Model.checkFp). Copies, ink and tallies are otherwise untouched; the new device-local keys sys:lastBackup /
      //           sys:backupSnooze / sys:lastPartial are not part of a backup. A wrapper of version 1 (older backups) is still read.
      //   8 -> 9: written is written. Each copy keeps its own signature (copy.sig, Closing.sigOf) and pen (copy.pen). Every finished, archived or 落款-inked copy gets the signature of the
      //           stored settings and every copy with ink their pen (finished / archived: the learned pressure too) = exactly what they show now. The export screen's date / 敬語 /
      //           迴向偈 (settings.exp) move into copy.sig.x of every copy with ink. A device with settings keeps its script choice (picked.libScript). No date of a copy changes.
      var sv = Store.get('schema'), idb = Store.mode() === 'idb';
      // without IndexedDB and with nothing stored (perhaps only because it was slow to open) there is nothing to migrate and no mark to leave
      if (!(sv >= M.SCHEMA) && (idb || Store.get('settings') !== undefined || Store.keys('copy:').length)) M.migrate(sv || 0);
      M.settings = assign({}, DEF_SETTINGS, Store.get('settings'));
      var raw = Store.get('settings');
      if (raw && typeof raw === 'object' && raw.inputMode === undefined) M.settings.inputMode = legacyInput(raw);       // settings written before 書寫工具 (also a backup of an older build)
      if (['auto', 'pen', 'touch'].indexOf(M.settings.inputMode) < 0) M.settings.inputMode = 'auto';       // 書寫工具
      PAD_KEYS.concat(['acceptTouch', 'phoneTouch']).forEach(function (k) { delete M.settings[k]; });
      // 介面語言 (繁 / 简 / EN): a device with data keeps 繁 as before, a new device follows the browser language
      var lang = (raw && typeof raw === 'object' && raw.uiLang) || Store.get('sys:uiLang');
      M.settings.uiLang = MX.I18n.start(lang, !!raw || Store.keys('copy:').length > 0);
      // IndexedDB did not open and nothing stored says a size: the mirror of index.html. It goes into `base` below, so it is no change of this session
      if (!idb && !(raw && raw.textSize)) { try { var ts = localStorage.getItem('mx:textSize'); if (ts === 'l' || ts === 'xl') M.settings.textSize = ts; } catch (e) { /* no storage */ } }
      MX.applyTextSize(M.settings.textSize);
      M.settings.picked = assign({}, M.settings.picked);      // own copy (never the DEF_SETTINGS object)
      if (M.settings.tplStyle === 'dotted') M.settings.tplStyle = 'dots';   // older builds: dotted outline -> halftone dots
      if (MX.Device) MX.Device.apply(); else M.applyEdge();
      // 經文繁簡 follows 介面語言 until it is chosen: here only for settings that do not hold it yet (a new device); afterwards on a language change (followScript)
      if (!(raw && raw.libScript !== undefined) && !M.settings.picked.libScript) M.settings.libScript = MX.I18n.lang === 'simp' ? 'simp' : 'trad';
      if (M.settings.screenType !== 'eink' && M.settings.screenType !== 'normal') {      // 螢幕類型: first start on this device
        M.settings.screenType = MX.Device ? MX.Device.defaultScreen() : 'eink';
        if (M.settings.screenType === 'normal' && !(M.settings.picked && M.settings.picked.gridLook)) M.settings.gridLook = 'light';
      }                  // layout mode (版面) + edge margins
      M.copies = {};
      Store.keys('copy:').forEach(function (k) {
        var c = Store.get(k);
        if (c && c.id) {
          c.cfg = assign({}, DEF_CFG, normCfg(c.cfg)); if (!c.sectionId) c.sectionId = 'main'; M.copies[c.id] = c;
          KEEP_META.forEach(function (f) { seen(c)[f] = JSON.stringify(c[f]); });
        }
      });
      // a brand-new device: keep the detected language at once. Once there is a copy, a device with nothing stored counts as an old one and turns 繁
      // (without IndexedDB it goes beside the settings, so that it can never replace the stored ones)
      if (!raw && !Object.keys(M.copies).length) { if (idb) Store.set('settings', { uiLang: M.settings.uiLang }); else Store.set('sys:uiLang', M.settings.uiLang); }
      base = null;
      if (!idb) {
        base = {};
        Object.keys(M.settings).forEach(function (k) { base[k] = JSON.stringify(M.settings[k]); });
        earlier = ((Store.get('sys:blind') || {}).changed || []).slice();
        noteBlind();
      }
    },
    // At every start of the app (main.js boot): a written copy without its signature or pen gets them again, as at migration (a tab of an older build left open over an update writes the record without them).
    // One pass over the keys, and only when some copy lacks something.
    backfillWritten: function () {
      var raw = Store.get('settings');
      // no settings stored: a signature made now would be an empty one, frozen for good. It is left to the start that has them.
      if (!raw || !Object.keys(raw).some(function (k) { return k !== 'uiLang'; })) return;
      var need = Object.keys(M.copies).filter(function (id) { var c = M.copies[id]; return !c.pen || !MX.Closing.sigFrozen(c.sig) || (finished(c) && !c.pen.cal); });
      if (!need.length) return;
      var ink = {};
      Store.keys('ink:').forEach(function (k) {
        var v = Store.get(k), at = k.lastIndexOf(':'), id = k.slice(4, at);
        if (v && v.length) (ink[id] || (ink[id] = [])).push(k.slice(at + 1));
      });
      need.forEach(function (id) { var c = M.copies[id]; if (M.backfill(c, M.settings, ink[id] || [])) M.saveMeta(c); });
    },
    migrate: function (from) {
      if (from < 2) {
        var st = Store.get('settings');
        if (st && st.tplSize === 'm') { st.tplSize = 'md'; Store.set('settings', st); }
        Store.keys('copy:').forEach(function (k) {
          var c = Store.get(k);
          if (c && !c.sectionId) { c.sectionId = 'main'; Store.set(k, c); }
        });
        Store.keys('done:').forEach(function (k) {
          var d = Store.get(k);
          if (d && !d.sectionId) { d.sectionId = 'main'; Store.set(k, d); }
        });
      }
      if (from < 3) {
        var s3 = Store.get('settings');
        if (s3 && typeof s3 === 'object') {
          s3.picked = s3.picked && typeof s3.picked === 'object' ? s3.picked : {};
          if (s3.brush === undefined || s3.brush === 'mao') delete s3.brush; else s3.picked.brush = true;
          if (s3.inkWidth === undefined || s3.inkWidth === 'mid') delete s3.inkWidth; else s3.picked.inkWidth = true;
          Store.set('settings', s3);
        }
      }
      if (from < 4) {
        Store.keys('textcfg:').forEach(function (k) {
          var t = Store.get(k);
          if (t && typeof t === 'object') { if (t.title === false) t.title = true; if (t.sign === false) t.sign = true; Store.set(k, t); }
        });
      }
      if (from < 5) {
        var s5 = Store.get('settings');
        if (s5 && typeof s5 === 'object') {
          var pk = s5.picked && typeof s5.picked === 'object' ? s5.picked : {};
          if (!pk.brush) delete s5.brush;
          if (!pk.inkWidth) delete s5.inkWidth;
          // the pressure model changed (one clear model: 粗細 = size at normal pressure, 校準 = 輕 / 平常 / 重 map): an old two-stroke calibration saturated normal writing, so it is dropped
          // (the adaptive range is learned again); 筆壓 輕 / 中 / 重 (curve) is gone
          if (s5.pressCal && !s5.pressKnots) { s5.pressCal = false; s5.pressLo = 0; s5.pressHi = 0; }
          s5.pressMx = []; s5.pressMd = []; s5.pressNm = 0;
          delete s5.curve;
          Store.set('settings', s5);
        }
      }
      if (from < 6) {
        Store.keys('textcfg:').forEach(function (k) {
          var t = Store.get(k);
          if (t && typeof t === 'object') Store.set(k, normCfg(assign({}, t)));
        });
        var s6 = Store.get('settings');
        if (s6 && typeof s6 === 'object' && s6.cfgDefault === undefined) { s6.cfgDefault = null; Store.set('settings', s6); }
      }
      if (from < 7) {
        var s7 = Store.get('settings');
        if (s7 && typeof s7 === 'object') {
          if (s7.inputMode !== 'auto' && s7.inputMode !== 'pen' && s7.inputMode !== 'touch') s7.inputMode = legacyInput(s7);
          PAD_KEYS.concat(['acceptTouch', 'phoneTouch']).forEach(function (k) { delete s7[k]; });
          Store.set('settings', s7);
        }
      }
      if (from < 7) Store.del('sys:padTip');
      if (from < 8) Store.set('schema', 8);
      var errs = Store.writeErrors();
      M.migrateCopies();
      // Done only once it is all stored: until then the next start migrates again, from the settings the copies were shown with (settings.upgrading, M.beforeUpgrade)
      Store.idle().then(function () {
        if (Store.writeErrors() !== errs) return;
        var s = Store.get('settings');
        if (s && s.upgrading) { s = assign({}, s); delete s.upgrading; Store.set('settings', s); if (M.settings) delete M.settings.upgrading; }
        Store.set('schema', M.SCHEMA);
      });
    },
    // a stored settings object (this device's or a backup file's) -> {st: the settings its older copies were shown with, x: expOverrides, at: when they were replaced (undefined = they were not)}
    beforeUpgrade: function (raw) {
      var u = raw && raw.upgrading, st = u && u.st && typeof u.st === 'object' ? u.st : raw;
      return { st: st, x: M.expOverrides(st && st.exp), at: st === raw ? undefined : u.at };
    },
    migrateCopies: function () {
      var raw = Store.get('settings'), has = !!raw && typeof raw === 'object', was = M.beforeUpgrade(has ? raw : null), st = assign({}, DEF_SETTINGS, was.st), x = was.x;
      // the settings first, holding what they were: a write that fails or a restart half way loses nothing
      if (has && was.at === undefined) {
        var s9 = assign({}, raw, { upgrading: { at: Date.now(), st: raw } });
        s9.picked = assign({}, raw.picked, { libScript: true });
        if (x) { M.expDefaults(s9, x); s9.exp = assign({}, raw.exp); delete s9.exp.dateStyle; delete s9.exp.suffix; delete s9.exp.hui; }
        if (s9.dedTo && !s9.chantDed) s9.chantDed = { to: s9.dedTo, wish: s9.dedWish };       // chanting keeps the name it showed
        Store.set('settings', s9);
      }
      Store.keys('copy:').forEach(function (k) {
        var c = Store.get(k);
        if (!c || !c.id || c.createdAt > was.at) return;       // (made after the first try: under the new settings)
        var m = assign({}, c);
        if (M.backfill(m, st, storedInk(c.id), x)) Store.set(k, m);
      });
    },
    // the date style / 敬語 / 迴向偈 an older export screen remembered for every work (settings.exp) as copy.sig.x; undefined when there are none
    expOverrides: function (exp) {
      if (!exp || typeof exp !== 'object') return undefined;
      return MX.Closing.sigOf({ x: { date: exp.dateStyle, word: exp.suffix, hui: exp.hui === undefined ? undefined : !!exp.hui } }).x;
    },
    // ... and as the defaults of new copies, into the settings object `st` (they applied to every later work)
    expDefaults: function (st, x) {
      if (x.date !== undefined) st.sigDate = x.date;
      if (x.word !== undefined) st.sigWord = x.word;
      if (x.hui !== undefined) st.sigHui = x.hui;
    },
    // Fill what a copy of an older build lacks, from the settings `st` it was shown with; cells = its inked cell keys, x = expOverrides. Never replaces what the copy holds.
    // -> true when `c` (changed in place, its sig / pen objects are not) got something
    backfill: function (c, st, cells, x) {
      var changed = false, open = !MX.Closing.sigFrozen(c.sig);       // (a signature the copy already holds gets no override of another device)
      if (open && (finished(c) || signKeys(c, cells).sig)) {
        c.sig = assign(MX.Closing.sigSetting(st), c.sig && c.sig.x ? { x: c.sig.x } : null);
        changed = true;
      }
      if (open && x && !(c.sig && c.sig.x)) { c.sig = assign({}, c.sig, { x: clone(x) }); changed = true; }
      // the export choices become the defaults (expDefaults): a copy not yet signed keeps the 落款 it showed before that (Closing.sigFor)
      if (open && x && !MX.Closing.sigFrozen(c.sig)) { c.sig = assign({}, c.sig, { scr: { date: st.sigDate, word: st.sigWord, hui: !!st.sigHui } }); changed = true; }
      if (!c.pen && cells.length) { c.pen = penSnap(st); changed = true; }
      if (c.pen && !c.pen.cal && finished(c)) { c.pen = assign({}, c.pen, { cal: calSnap(st) }); changed = true; }
      return changed;
    },

    // ---- written is written: a copy's own signature and pen
    // {sig: ink in a 落款 cell, ded: ink in a 迴向給 cell}: while there is, that part of the signature cannot change
    signInk: function (c) { return signKeys(c, inkKeys(c)); },
    // freezeSig / freezePen only set the field: the record is stored by the flush that stores the ink that fixes it, after that ink (a record written first, at pen-up,
    // could hold the ink writes back and lose them when the page closes at once)
    freezeSig: function (c) {
      if (!MX.Closing.sigFrozen(c.sig)) {
        var none = !c.sig;
        c.sig = MX.Closing.sigFor(c);
        if (none) seen(c).sig = JSON.stringify(c.sig);       // a first freezing fills only an empty place: what another tab stored stays
      }
      return c.sig;
    },
    freezePen: function (c) {
      if (!c.pen) { c.pen = penSnap(M.settings); seen(c).pen = JSON.stringify(c.pen); }
      return c.pen;
    },
    // finishing / archiving: everything about how the work looks
    freezeWork: function (c) {
      M.freezeSig(c);
      M.freezePen(c);
      if (!c.pen.cal) c.pen = assign({}, c.pen, { cal: calSnap(M.settings) });
      M.saveMeta(c);
    },
    // the settings object the copy's ink is drawn with: the app settings overlaid with copy.pen (a new object; its `picked` is the app's)
    penOf: function (c) {
      var o = assign({}, M.settings), p = c && c.pen;
      if (p && typeof p === 'object') {
        PEN_KEYS.forEach(function (k) { if (p[k] !== undefined) o[k] = p[k]; });
        if (p.cal) CAL_KEYS.forEach(function (k) { if (p.cal[k] !== undefined) o[k] = p.cal[k]; });
      }
      return o;
    },
    // edit this copy's signature {name, date, word, dizi, hui}. false (nothing changed) while the 落款 has ink. A first name also becomes the default for new copies.
    // The default follows the field letter by letter (nothing is lost if the app is killed); emptied again, it goes back to what it was before this edit. `edit` = one object per field
    // the writer types in (Form keeps it with the input).
    setSig: function (c, patch, edit) {
      if (M.signInk(c).sig) return false;
      edit = edit || c._edit || (c._edit = {});
      var cur = assign({}, MX.Closing.sigFor(c), patch), x = cur.x && assign({}, cur.x), st = M.settings, v;
      if (x) ['date', 'word', 'hui'].forEach(function (k) { if (patch[k] !== undefined) delete x[k]; });       // what the writer sets now replaces the old export override
      cur.x = x;
      c.sig = MX.Closing.sigOf(cur);
      M.saveMeta(c);
      if (patch.name !== undefined) {
        v = c.sig.name;
        if (edit.name === undefined) edit.name = st.name || '';
        if (!st.name || st.name === c._defName) { st.name = v || edit.name; c._defName = st.name; M.saveSettings(); }      // (_defName: the letters typed after the first keep going to the default; not stored)
      }
      return true;
    },
    // edit the pen of this copy (c may be null) and the default for new copies
    setPen: function (c, patch) {
      var st = M.settings;
      PEN_KEYS.forEach(function (k) { if (patch[k] !== undefined) st[k] = clone(patch[k]); });
      ['brush', 'inkWidth'].forEach(function (k) { if (patch[k] !== undefined) { st.picked = assign({}, st.picked); st.picked[k] = true; } });
      if (c) {
        var p = assign({}, c.pen || penSnap(st));
        PEN_KEYS.forEach(function (k) { if (patch[k] !== undefined) p[k] = clone(patch[k]); });
        if (p.brush === 'custom' && p.custom === undefined) p.custom = clone(st.custom);
        c.pen = p;
        M.saveMeta(c);
      }
      M.saveSettings();
    },
    // 迴向給 of this copy ({to, wish} or anything Closing.dedOf refuses = none). false while its cells have ink. A first name also becomes the default for new copies.
    // dedOwn: the writer chose this copy's own, so starting it never puts the default back. _dedWish: the wish last chosen here, kept while the name is empty.
    setDed: function (c, v, edit) {
      if (M.signInk(c).ded) return false;
      var d = MX.Closing.dedOf(v), st = M.settings;
      edit = edit || c._edit || (c._edit = {});
      if (!edit.ded) edit.ded = { to: st.dedTo, wish: st.dedWish };
      if (!d && c.ded) c._dedWish = c.ded.wish;
      c.ded = d || null;
      c.dedOwn = 1;
      M.saveMeta(c);
      if (d && (!MX.Closing.dedSetting() || st.dedTo === c._defDed)) { st.dedTo = d.to; st.dedWish = d.wish; c._defDed = d.to; M.saveSettings(); }
      else if (!d && c._defDed && st.dedTo === c._defDed) { st.dedTo = edit.ded.to; st.dedWish = edit.ded.wish; c._defDed = st.dedTo; M.saveSettings(); }
      return true;
    },
    // did this copy get a 迴向給 of its own? (a record without the mark, from before it was kept: whatever it holds is its own)
    ownDed: function (c) { return c.dedOwn === undefined ? !!c.ded : !!c.dedOwn; },
    // 經文繁簡 chosen by the writer: the library's script and the script of new copies
    setScriptAll: function (v) {
      var st = M.settings;
      v = v === 'simp' ? 'simp' : 'trad';
      st.libScript = v;
      st.picked = assign({}, st.picked, { libScript: true });
      if (st.cfgDefault) st.cfgDefault = assign({}, st.cfgDefault, { script: v });
      else if (v !== DEF_CFG.script) st.cfgDefault = { script: v };
      M.saveSettings();
    },
    // the interface language changed and no script was chosen: it follows (copies are never touched)
    followScript: function (lang) {
      if (!M.settings || (M.settings.picked && M.settings.picked.libScript)) return;
      M.settings.libScript = lang === 'simp' ? 'simp' : 'trad';
      M.saveSettings();
    },
    saveSettings: function () { Store.set('settings', M.settings); if (base) noteBlind(); if (MX.Device) MX.Device.refresh(); else M.applyEdge(); },
    // Edge safe margins as CSS variables so toolbars, dialogs and scrolling screens keep clear of the screen edge too (see Layout.insets).
    applyEdge: function () {
      try {
        var e = MX.Layout.edgePct(M.settings), st = document.documentElement.style;
        if (MX.Device && MX.Device.isPhone()) {
          // phone layout: the notch / home indicator / rounded corners (env safe-area insets, 0 elsewhere) plus a small margin; no pen dead zone to avoid
          st.setProperty('--edge-b', 'calc(env(safe-area-inset-bottom, 0px) + 6px)'); st.setProperty('--edge-t', 'calc(env(safe-area-inset-top, 0px) + 4px)');
          st.setProperty('--edge-l', 'calc(env(safe-area-inset-left, 0px) + 6px)'); st.setProperty('--edge-r', 'calc(env(safe-area-inset-right, 0px) + 6px)');
          return;
        }
        st.setProperty('--edge-b', e.b + 'vh'); st.setProperty('--edge-t', e.s + 'vh');
        st.setProperty('--edge-l', e.s + 'vw'); st.setProperty('--edge-r', e.s + 'vw');
      } catch (e) { MX.err(e); }
    },
    // 螢幕類型 preset: 電子紙 = black dotted guides (survive the fast refresh mode); 一般螢幕 = light grey solid guides. 格線樣式 can still be changed afterwards.
    applyScreenType: function (st, v) {
      st.screenType = v === 'normal' ? 'normal' : 'eink';
      st.gridLook = st.screenType === 'normal' ? 'light' : 'dots';
      return st;
    },
    // ---- copy choices (字體 模式 格線 方向 格大小 標點 標題 落款), one rule for every screen:
    //   1. a copy that has ink keeps its own choices (cfg);
    //   2. otherwise the text's remembered choices (textcfg:<textId>: saved when a section is started and when they are changed while writing; every section of the text shares them);
    //   3. a text that was never started begins with 新字帖預設 (settings.cfgDefault, set in 設定 or by 設為預設 in the setup screen);
    //   4. without that, the built-in DEF_CFG.
    // The app settings (筆觸, 螢幕類型, 署名 ...) are global and never part of a copy's choices.
    defaultCfg: function () {
      var st = M.settings, d = st && st.cfgDefault, c = assign({}, DEF_CFG, d && typeof d === 'object' ? normCfg(pickCfg(d)) : null);
      if (st && !(st.picked && st.picked.libScript) && st.libScript) c.script = st.libScript;
      return c;
    },
    setDefaultCfg: function (cfg) {
      var st = M.settings;
      if (cfg && cfg.script && cfg.script !== M.defaultCfg().script) { st.libScript = cfg.script; st.picked = assign({}, st.picked, { libScript: true }); }       // a chosen script
      st.cfgDefault = cfg ? pickCfg(cfg) : null;
      M.saveSettings();
    },
    hasTextCfg: function (textId) { return !!Store.get('textcfg:' + textId); },
    textCfg: function (textId) {
      var s = Store.get('textcfg:' + textId), c = assign(M.defaultCfg(), s ? normCfg(assign({}, s)) : null);
      // one's own characters: the title is written only when its row was set for this text (titleOpt; older remembered choices held a title nobody chose).
      // titleAuto = off by that rule, so the saved picture leaves the typeset title out too
      if (MX.Library.isCustom(textId) && !c.titleOpt) { c.title = false; c.titleAuto = true; }
      return c;
    },
    saveTextCfg: function (textId, cfg) { Store.set('textcfg:' + textId, assign({}, cfg)); },
    // where the choices a text starts with come from: 'text' | 'default' | 'builtin'
    cfgSource: function (textId) { return M.hasTextCfg(textId) ? 'text' : (M.settings.cfgDefault ? 'default' : 'builtin'); },

    // ---- sections of one text: 'doing' = an active copy with ink that is not complete, 'done' = written to the end at least once, 'todo' = nothing written yet
    sectionState: function (textId, sectionId) {
      var c = M.activeCopy(textId, sectionId);
      if (c && c.completedAt) return 'done';
      if (c && c.filled > 0) return 'doing';
      return M.doneCount(textId, sectionId) > 0 ? 'done' : 'todo';
    },
    // the section to offer next: the one written most recently and not finished (繼續), else the first one with nothing written (開始), else the first one again (all 'done'); ids = the text's section ids in order
    nextSection: function (textId, ids) {
      var doing = null, i;
      M.recent().forEach(function (c) { if (!doing && c.textId === textId && ids.indexOf(M.sid(c)) >= 0) doing = M.sid(c); });
      if (doing) return { id: doing, state: 'doing' };
      for (i = 0; i < ids.length; i++) if (M.sectionState(textId, ids[i]) === 'todo') return { id: ids[i], state: 'todo' };
      return { id: ids[0], state: 'done' };
    },

    // The copy a 開始 / 繼續 button continues: the active copy of the section unless it is finished. A finished copy is never reopened by starting again: a new writing begins
    // and the finished one is archived (beginCopy in screens.js), so it stays in 我的作品 whole.
    resumable: function (textId, sectionId) {
      var c = M.activeCopy(textId, sectionId);
      return c && !c.completedAt ? c : null;
    },
    // Copies are keyed by text + section (+ script, which lives in cfg.script): at most one active copy per section is shown in the UI.
    // sectionId defaults to 'main'; script is optional (any script).
    activeCopy: function (textId, sectionId, script) {
      var best = null, sec = sectionId || 'main';
      Object.keys(M.copies).forEach(function (id) {
        var c = M.copies[id];
        if (c.textId === textId && M.sid(c) === sec && c.status === 'active' && (!script || c.cfg.script === script) && (!best || c.createdAt > best.createdAt)) best = c;
      });
      return best;
    },
    // sectionId undefined = all sections of the text
    archived: function (textId, sectionId) {
      return Object.keys(M.copies).map(function (id) { return M.copies[id]; })
        .filter(function (c) { return c.textId === textId && c.status === 'archived' && (!sectionId || M.sid(c) === sectionId); })
        .sort(function (a, b) { return (b.archivedAt || 0) - (a.archivedAt || 0); });
    },
    doneCount: function (textId, sectionId, script) {
      return Store.keys('done:').filter(function (k) {
        var d = Store.get(k);
        return d && d.textId === textId && (!sectionId || (d.sectionId || 'main') === sectionId) && (!script || d.script === script);
      }).length;
    },
    doneList: function () { return Store.keys('done:').map(function (k) { return Store.get(k); }); },
    // active copies, most recently written first (the home screen's 繼續 rows)
    recent: function () {
      return Object.keys(M.copies).map(function (id) { return M.copies[id]; })
        .filter(function (c) { return c.status === 'active' && c.filled > 0 && !c.completedAt; })
        .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    },

    // ---- favourites (收藏): text level (fav:<textId>) and section level (fav:<textId>:<sectionId>); part of the JSON backup like every other key
    favKey: function (textId, sectionId) { return 'fav:' + textId + (sectionId ? ':' + sectionId : ''); },
    isFav: function (textId, sectionId) { return !!Store.get(M.favKey(textId, sectionId)); },
    setFav: function (textId, sectionId, on) {
      var k = M.favKey(textId, sectionId);
      if (on) Store.set(k, { textId: textId, sectionId: sectionId || null, ts: Date.now() }); else Store.del(k);
      return !!on;
    },
    toggleFav: function (textId, sectionId) { return M.setFav(textId, sectionId, !M.isFav(textId, sectionId)); },
    // newest first: [{textId, sectionId|null, ts}]
    favs: function () {
      return Store.keys('fav:').map(function (k) { return Store.get(k); }).filter(function (f) { return f && f.textId; })
        .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    },
    // share (0..1) of an active copy that is written; a completed copy counts as 1
    copyFrac: function (c) { return !c ? 0 : (c.completedAt ? 1 : (c.total ? Math.min(1, c.filled / c.total) : 0)); },
    // progress of a whole text (0..1): the mean of its sections' active copies (sections without a copy count 0); nSec = number of sections
    textProgress: function (textId, nSec) {
      var seen = {}, sum = 0;
      Object.keys(M.copies).forEach(function (id) { var c = M.copies[id]; if (c.textId === textId && c.status === 'active') seen[M.sid(c)] = 1; });
      Object.keys(seen).forEach(function (sid) { sum += M.copyFrac(M.activeCopy(textId, sid)); });
      return nSec > 0 ? Math.min(1, sum / nSec) : 0;
    },
    // number of different sections of the text that have been completed at least once
    sectionsDone: function (textId) {
      var seen = {};
      Store.keys('done:').forEach(function (k) { var d = Store.get(k); if (d && d.textId === textId) seen[d.sectionId || 'main'] = 1; });
      return Object.keys(seen).length;
    },
    // newest write time (ms) among the text's copies
    lastWritten: function (textId) {
      var t = 0;
      Object.keys(M.copies).forEach(function (id) { var c = M.copies[id]; if (c.textId === textId && c.filled > 0 && (c.updatedAt || 0) > t) t = c.updatedAt; });
      return t;
    },

    // ---- text fingerprint (SPEC revision 21): does the library text still match the one this copy was written against?
    //   'ok' same text; 'adopted' the copy had no fingerprint yet (it takes the current text's); 'unknown' fp '?': can't tell (see Backup.markFp); 'changed' the text differs (the ink may sit under other characters);
    //   'acked' it differs but the user has seen the notice for this very version of the text (copy.fpAck)
    FP_STR: { title: '字帖內容已更新', note: '這篇字帖的內容已更新，你的筆跡可能與新文字對不齊', keep: '你的筆跡完整保留，沒有被移動或刪除。', ok: '知道了' },
    checkFp: function (c, view) {
      if (!c || !view) return 'ok';
      var now = MX.Library.fingerprint(view, c.cfg && c.cfg.script);
      if (c.fp === '?') return 'unknown';       // imported from a backup of another library version that carried no fingerprint: we cannot tell, so no notice (never adopted)
      if (!c.fp) { c.fp = now; c.libv = MX.Library.version(); M.saveMeta(c); return 'adopted'; }
      if (c.fp === now) return 'ok';
      return c.fpAck === now ? 'acked' : 'changed';
    },
    ackFp: function (c, view) { c.fpAck = MX.Library.fingerprint(view, c.cfg && c.cfg.script); M.saveMeta(c); },
    // true when the library text differs from the one the copy was written against (also after the notice was acknowledged)
    fpChanged: function (c, view) { var r = M.checkFp(c, view); return r === 'changed' || r === 'acked'; },
    // copies without a fingerprint (made before schema 8, or in a backup of an older build) get the current library text's; resolves when done. Never rewrites a text that cannot be loaded.
    backfillFp: function () {
      var todo = Object.keys(M.copies).map(function (id) { return M.copies[id]; }).filter(function (c) { return !c.fp; });
      M.fpReady = Promise.all(todo.map(function (c) {
        return MX.Library.getView(c.textId, M.sid(c)).then(function (v) {
          if (!c.fp) { c.fp = MX.Library.fingerprint(v, c.cfg && c.cfg.script); c.libv = MX.Library.version(); M.saveMeta(c); }
        }).catch(function () { /* the text is gone or cannot be loaded now: tried again at the next start */ });
      })).then(function () { return todo.length; });
      return M.fpReady;
    },
    fpReady: Promise.resolve(0),
    // the writings (copies that hold something), newest activity first: what 我的作品 lists. status: 'doing' (active, not finished) | 'done' (finished, still the section's active copy) | 'archived'
    works: function () {
      return Object.keys(M.copies).map(function (id) { return M.copies[id]; }).filter(function (c) { return c.filled > 0 || c.completedAt; })
        .sort(function (a, b) { return M.stamp(b) - M.stamp(a); });
    },
    workStatus: function (c) { return c.status === 'archived' ? 'archived' : (c.completedAt ? 'done' : 'doing'); },
    // when a copy last changed in any way (ink, finished, archived): what a merge compares
    stamp: function (c) { return Math.max(c.updatedAt || 0, c.completedAt || 0, c.archivedAt || 0, c.createdAt || 0); },

    create: function (textId, cfg, signStr, total, sectionId, fp) {
      var now = Date.now();
      var c = {
        id: MX.uid(), textId: textId, sectionId: sectionId || 'main', status: 'active', createdAt: now, updatedAt: now,
        cfg: assign({}, DEF_CFG, cfg), signStr: signStr || '', pos: 0, activeMs: 0,
        filled: 0, total: total || 0, completedAt: null, archivedAt: null, keyv: 2, fp: fp || undefined, libv: fp ? MX.Library.version() : undefined
      };
      c.ink = {};
      M.copies[c.id] = c;
      M.saveMeta(c);
      return c;
    },
    // ink is kept per cell under "ink:<copyId>:<cell>"; loaded lazily
    loadInk: function (c) {
      if (c.ink) return c;
      c.ink = {};
      var pre = 'ink:' + c.id + ':';
      Store.keys(pre).forEach(function (k) {
        var v = Store.get(k), a = [];
        if (v && v.length) v.forEach(function (st) { var d = MX.Ink.decode(st); if (d) a.push(d); });   // v1 flat [x,y,p] and v2 {v:2,d} strokes -> in-memory stride-6
        if (a.length) c.ink[k.slice(pre.length)] = a;
      });
      return c;
    },
    saveMeta: function (c) {
      var o = {};
      META.forEach(function (k) { o[k] = c[k]; });
      var was = seen(c), theirs = [], mine = {};
      KEEP_META.forEach(function (k) {
        var j = JSON.stringify(o[k]);
        if (j === was[k]) theirs.push(k); else { mine[k] = was[k]; was[k] = j; }
      });
      Store.set('copy:' + c.id, o, { keep: theirs, done: function (ok) {
        if (!ok) { Object.keys(mine).forEach(function (k) { was[k] = mine[k]; }); return; }       // not stored: still to be written
        KEEP_META.forEach(function (k) {       // take what is stored, unless it was changed here meanwhile
          if (o[k] !== undefined && JSON.stringify(c[k]) === was[k]) { c[k] = o[k]; was[k] = JSON.stringify(o[k]); }
        });
      } });
    },
    markDirty: function (c, idx) {
      if (!c._dirty) c._dirty = {};
      c._dirty[idx] = 1;
      c.updatedAt = Date.now();
    },
    // Cells that hold ink, among the cells the copy has now (body 0..bodyN-1, title t0.. when enabled, 落款 s0.. when enabled). With `cells` (the current cell list)
    // the sizes are refreshed first: total = body + title + 落款 cells that exist, so a switched-off title / 落款 does not count toward completion.
    recount: function (c, cells) {
      var n = 0, nb = c.total, nt = 0, ns = 0, nd = 0, D = MX.Closing.DED_KEY;
      if (cells) {
        nb = 0;
        cells.forEach(function (x) { if (x.sec === 'title') nt++; else if (x.ded) nd++; else if (x.sec === 'sign') ns++; else nb++; });
        c.bodyN = nb; c.nTitle = nt; c.nSign = ns; c.nDed = nd || undefined; c.total = cells.length;
      } else if (c.bodyN !== undefined) { nb = c.bodyN; nt = c.nTitle || 0; ns = c.nSign || 0; nd = c.nDed || 0; }
      Object.keys(c.ink || {}).forEach(function (k) {
        if (!c.ink[k].length) return;
        var t = k.charAt(0), i = +k.slice(1);
        if (t === 't') { if (i < nt) n++; } else if (t === 's') { if (i >= D ? i - D < nd : i < ns) n++; } else if (+k < nb) n++;
      });
      c.filled = n;
      return n;
    },
    // Ink keys v2 (copies made before the title / 落款 had cells of their own): the old key was the position in the cell list, which counted the title cells in front of
    // the body. Needs the text (title length). Title ink -> t<i>, 落款 ink -> s<i>, body ink -> its index in the body. Stored under the new keys, old ones removed.
    upgradeKeys: function (c, text) {
      if (c.keyv >= 2) return c;
      M.loadInk(c);
      var cfg = c.cfg || {}, script = cfg.script === 'simp' ? 'simp' : 'trad', nT = 0, nS = 0, nB, old = c.ink, out = {}, pre = 'ink:' + c.id + ':', cnt = function (str) { return Array.from(str || '').filter(function (ch) { return !/\s/.test(ch); }).length; };
      if (cfg.title && text && text.title) nT = cnt(text.title[script]);
      if (cfg.sign && c.signStr) nS = cnt(c.signStr);
      nB = Math.max(0, (c.total || 0) - nT - nS);
      if (nT || nS) {
        Object.keys(old).forEach(function (k) {
          var i = +k, nk = i < nT ? 't' + i : (i >= nT + nB ? 's' + (i - nT - nB) : String(i - nT));
          out[nk] = old[k];
        });
        Object.keys(old).forEach(function (k) { Store.del(pre + k); });
        c.ink = out;
        Object.keys(out).forEach(function (k) { Store.set(pre + k, out[k].map(MX.Ink.encode)); });
      }
      c.keyv = 2; c.bodyN = nB; c.nTitle = nT; c.nSign = nS;
      M.saveMeta(c);
      return c;
    },
    flush: function (c) {
      if (!c) return;
      if (c._dirty) {
        Object.keys(c._dirty).forEach(function (idx) {
          var key = 'ink:' + c.id + ':' + idx, v = c.ink[idx];
          if (v && v.length) Store.set(key, v.map(MX.Ink.encode)); else Store.del(key);   // stored as v2 {v:2,d} strokes
        });
        c._dirty = null;
      }
      M.saveMeta(c);
    },
    archive: function (c) {
      M.flush(c);
      M.freezeWork(c);
      c.status = 'archived'; c.archivedAt = Date.now();
      M.saveMeta(c);
    },
    remove: function (c) {
      Store.keys('ink:' + c.id + ':').forEach(function (k) { Store.del(k); });
      Store.del('copy:' + c.id);
      Store.del('sys:cleared:' + c.id);       // the writing kept for 還原清除的字 (js/practice.js)
      Store.del('sys:put:' + c.id);
      delete M.copies[c.id];
    },
    addDone: function (c) {
      M.freezeWork(c);
      var d = {
        id: MX.uid(), copyId: c.id, textId: c.textId, sectionId: M.sid(c), script: c.cfg.script, mode: c.cfg.mode,
        date: new Date().toISOString(), ts: Date.now(), duration: c.activeMs
      };
      Store.set('done:' + d.id, d);
      return d;
    },
    pending: function () { return Object.keys(M.copies).map(function (k) { return M.copies[k]; }); },
    flushAll: function () {
      Object.keys(M.copies).forEach(function (id) { if (M.copies[id]._dirty) M.flush(M.copies[id]); });
    }
  };
  MX.I18n.onChange(M.followScript);       // registered before main.js draws the screen again
  MX.I18n.live(M.FP_STR);       // module-level sentences are read through MX.t each time
})();
