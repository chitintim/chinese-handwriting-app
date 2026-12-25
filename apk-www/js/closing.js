(function () {
  'use strict';
  var MX = window.MX;
  var CJK_RE = /[㐀-䶿一-鿿豈-﫿]|[\ud840-\ud87f][\udc00-\udfff]/;

  var STEMS = '甲乙丙丁戊己庚辛壬癸';
  var BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
  var NUM = '一二三四五六七八九十';
  // chars that differ between scripts in the date line: 歲/岁 閏/闰 臘/腊
  var TO_SIMP = { '歲': '岁', '閏': '闰', '臘': '腊' };
  var TO_TRAD = { '岁': '歲', '闰': '閏', '腊': '臘' };

  function conv(s, map) {
    return Array.from(s).map(function (c) { return map[c] || c; }).join('');
  }
  function gz(year) {
    var i = year - 4;
    return STEMS.charAt(((i % 10) + 10) % 10) + BRANCHES.charAt(((i % 12) + 12) % 12);
  }
  function cnMonth(m) {
    if (m <= 10) return (m === 1 ? '正' : NUM.charAt(m - 1)) + '月';
    return '十' + NUM.charAt(m - 11) + '月';
  }

  var DIG = '〇一二三四五六七八九';
  // 1..99 in Chinese numerals (日 / 月 / page numbers): 一 ... 十 十一 二十 二十一 三十一
  function cnNum(n) {
    n = Math.floor(n);
    if (n <= 0) return DIG.charAt(0);
    if (n < 10) return NUM.charAt(n - 1);
    if (n === 10) return '十';
    if (n < 20) return '十' + NUM.charAt(n - 11);
    var t = Math.floor(n / 10) % 10, o = n % 10;
    return NUM.charAt(t - 1) + '十' + (o ? NUM.charAt(o - 1) : '');
  }
  var SUFFIX = { jing: ['敬書', '敬书'], lu: ['恭錄', '恭录'], mu: ['沐手敬書', '沐手敬书'] };

  var SIG_DATE = ['gz', 'ce', 'none'], SIG_WORD = ['jing', 'lu', 'mu', 'shu', 'lin'];
  // the typed-signature overrides an old device kept for exports (copy.sig.x), cleaned; undefined when there is none
  function cleanX(x) {
    var o = {}, any = false;
    if (!x || typeof x !== 'object') return undefined;
    if (SIG_DATE.indexOf(x.date) >= 0) { o.date = x.date; any = true; }
    if (SIG_WORD.indexOf(x.word) >= 0) { o.word = x.word; any = true; }
    if (typeof x.hui === 'boolean') { o.hui = x.hui; any = true; }
    return any ? o : undefined;
  }

  MX.Closing = {
    CJK_RE: CJK_RE,
    cnNum: cnNum,
    // 干支 of a (Gregorian) year: stem = (y - 4) mod 10, branch = (y - 4) mod 12; 1984 甲子, 2026 丙午. No lunar-new-year / 立春 adjustment.
    ganzhi: gz,
    yearDigits: function (y) { return String(Math.floor(y)).split('').map(function (d) { return DIG.charAt(+d); }).join(''); },
    // Date line of a 作品: style 'gz' -> 丙午年十月三十日, 'ce' -> 公元二〇二六年十月三十日 (Gregorian month/day in numerals, no lunar calendar)
    exportDate: function (script, ts, style) {
      var d = new Date(ts), y = d.getFullYear();
      var head = style === 'ce' ? '公元' + MX.Closing.yearDigits(y) + '年' : gz(y) + '年';
      return head + cnNum(d.getMonth() + 1) + '月' + cnNum(d.getDate()) + '日';
    },
    SUFFIX_KEYS: ['jing', 'lu', 'mu'],
    suffix: function (script, key) { var s = SUFFIX[key] || SUFFIX.jing; return script === 'simp' ? s[1] : s[0]; },
    nameLine: function (script, name, key) {
      name = (name || '').replace(/\s+/g, '');
      return name ? name + MX.Closing.suffix(script, key) : '';
    },
    // the 迴向 verse as two lines of ten characters, punctuation removed
    verseLines: function (script) {
      var s = Array.from(MX.Closing.verse[script === 'simp' ? 'simp' : 'trad']).filter(function (c) { return CJK_RE.test(c); });
      return [s.slice(0, 10).join(''), s.slice(10).join('')];
    },
    isCJK: function (ch) { return CJK_RE.test(ch); },
    verse: {
      trad: '願以此功德，普及於一切，我等與眾生，皆共成佛道。',
      simp: '愿以此功德，普及于一切，我等与众生，皆共成佛道。'
    },
    // 迴向給 (private, optional): {to: name as typed, wish: 'pure' 往生淨土 | 'well' 福慧增長 | 'none'}. The name lives in the settings (dedTo / dedWish) and in the copies made with it (copy.ded),
    // never leaves the device by itself. dedOf = a clean value or null; dedLine = the line in the 落款 (no punctuation) or, with punct, as it is chanted.
    DED_KEY: 500,          // the ink keys of its cells: s500, s501 ... (js/layout.js)
    DED_WISH: ['pure', 'well', 'none'],
    dedOf: function (v) {
      if (!v || typeof v !== 'object') return null;
      var to = Array.from(String(v.to || '').replace(/\s+/g, '')).slice(0, 20).join('');
      return to ? { to: to, wish: MX.Closing.DED_WISH.indexOf(v.wish) >= 0 ? v.wish : 'pure' } : null;
    },
    dedSetting: function () { var st = (MX.Model && MX.Model.settings) || {}; return MX.Closing.dedOf({ to: st.dedTo, wish: st.dedWish }); },
    // 誦經 · 念佛 has its own (settings.chantDed, set in the reader's 選項); until it is set there, the one of 設定
    chantDed: function () { var st = (MX.Model && MX.Model.settings) || {}; return st.chantDed || { to: st.dedTo, wish: st.dedWish }; },
    dedWord: function (script) { return script === 'simp' ? '回向' : '迴向'; },
    dedLine: function (script, ded, punct) {
      var d = MX.Closing.dedOf(ded), sc = script === 'simp' ? 1 : 0;
      if (!d) return '';
      var w = d.wish === 'pure' ? ['往生淨土', '往生净土'][sc] : (d.wish === 'well' ? ['福慧增長', '福慧增长'][sc] : '');
      return MX.Closing.dedWord(script) + d.to + (w ? (punct ? '，' : '') + w : '') + (punct ? '。' : '');
    },
    // 落款 lines of a copy, in reading order: [迴向 line 1, line 2 (buddhist, if 迴向偈 on)], date, name line. o = {script, name, date (ms), buddhist, style ('gz' | 'ce' | 'none'),
    // word ('jing' 敬書 / 'lu' 恭錄 / 'mu' 沐手敬書 for buddhist texts, 'shu' 書 / 'lin' 臨 otherwise), dizi (弟子 prefix, buddhist, default on), hui, ded (迴向給, buddhist: its line follows the verse; the
    // index of that line is the array's `ded`)}. No name -> no lines but the 迴向給 one.
    signLines: function (o) {
      var name = String(o.name || '').replace(/\s+/g, ''), sc = o.script === 'simp' ? 'simp' : 'trad', out = [], k, dl = o.buddhist ? MX.Closing.dedLine(sc, o.ded) : '';
      if (!name) { if (dl) { out.push(dl); out.ded = 0; } return out; }
      if (o.buddhist && o.hui) out = out.concat(MX.Closing.verseLines(sc));
      if (dl) { out.ded = out.length; out.push(dl); }
      if (o.style !== 'none') out.push(MX.Closing.exportDate(sc, o.date || Date.now(), o.style === 'ce' ? 'ce' : 'gz'));
      if (o.buddhist) {
        k = SUFFIX[o.word] ? o.word : 'jing';
        out.push((o.dizi === false ? '' : '弟子') + name + MX.Closing.suffix(sc, k));
      } else out.push(name + (o.word === 'lin' ? (sc === 'simp' ? '临' : '臨') : (sc === 'simp' ? '书' : '書')));
      return out;
    },
    // ---- a copy's signature (docs/SPEC.md "Written is written"): {name, date: 'gz' | 'ce' | 'none', word, dizi, hui, x?}. A copy follows the settings until it is frozen
    // (Model.freezeSig: first stroke in a 落款 cell, finishing, archiving, an edit of the copy's own signature). x = {date?, word?, hui?} applies to exports only.
    sigOf: function (v) {
      v = v && typeof v === 'object' ? v : {};
      var o = {
        name: Array.from(String(v.name || '').replace(/\s+/g, '')).slice(0, 20).join(''),
        date: SIG_DATE.indexOf(v.date) >= 0 ? v.date : 'gz', word: SIG_WORD.indexOf(v.word) >= 0 ? v.word : '',
        dizi: v.dizi !== false, hui: !!v.hui
      }, x = cleanX(v.x);
      if (x) o.x = x;
      return o;
    },
    // the signature the settings give (st = a settings object; default: the app's)
    sigSetting: function (st) {
      st = st || (MX.Model && MX.Model.settings) || {};
      return MX.Closing.sigOf({ name: st.name, date: st.sigDate, word: st.sigWord, dizi: st.sigDizi, hui: st.sigHui });
    },
    sigFrozen: function (sig) { return !!sig && typeof sig === 'object' && typeof sig.name === 'string'; },
    // what a copy is signed with now: its own frozen signature, else the settings (keeping the copy's export overrides)
    sigFor: function (copy) {
      var s = copy && copy.sig;
      if (MX.Closing.sigFrozen(s)) return MX.Closing.sigOf(s);
      var o = MX.Closing.sigSetting(), x = cleanX(s && s.x), scr = s && s.scr;
      if (scr) o = MX.Closing.sigOf({ name: o.name, date: scr.date, word: scr.word, dizi: o.dizi, hui: scr.hui });       // from before an upgrade (Model.backfill)
      if (x) o.x = x;
      return o;
    },
    // the 落款 lines for a copy of `text`: its signature (sigFor) and the copy (script, start date, 落款 on/off, 迴向)
    signFor: function (copy, text) {
      var cfg = copy.cfg || {};
      if (!cfg.sign) return [];
      var s = MX.Closing.sigFor(copy);
      return MX.Closing.signLines({ script: cfg.script, name: s.name, date: copy.createdAt, buddhist: !!text && text.category === 'buddhist',
        style: s.date, word: s.word, dizi: s.dizi, hui: s.hui, ded: copy.ded });
    },
    // Lunar-calendar date line such as 歲次丙午年九月 (falls back to Gregorian month).
    dateLine: function (script, d) {
      d = d || new Date();
      var year = null, month = null;
      try {
        var parts = new Intl.DateTimeFormat('zh-Hant-u-ca-chinese', { year: 'numeric', month: 'long', day: 'numeric' }).formatToParts(d);
        parts.forEach(function (p) {
          if (p.type === 'yearName' && /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(p.value)) year = p.value;
          if (p.type === 'month' && /月$/.test(p.value)) month = p.value;
        });
      } catch (e) { /* Intl chinese calendar unavailable */ }
      if (!year) year = gz(d.getFullYear());
      if (!month || !/^[閏闰]?[正二三四五六七八九十冬臘腊]{1,2}月$/.test(month)) month = cnMonth(d.getMonth() + 1);
      var s = '歲次' + year + '年' + month;
      s = conv(s, TO_TRAD);
      return script === 'simp' ? conv(s, TO_SIMP) : s;
    },
    signLine: function (script, name, d) {
      var s = MX.Closing.dateLine(script, d);
      name = (name || '').replace(/\s+/g, '');
      if (name) s += name + '敬抄';
      return s;
    }
  };
})();
