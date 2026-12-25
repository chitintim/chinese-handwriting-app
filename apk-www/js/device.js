(function () {
  'use strict';
  // Layout mode: tablet (the original layout) or phone (one character at a time, compact single-column screens). docs/SPEC.md "Phone layout".
  //   setting 版面 (settings.layoutMode): 'auto' (default) | 'tablet' | 'phone'.
  //   auto = phone when min(innerWidth, innerHeight) < 520 CSS px, re-evaluated on resize / orientation change.
  // apply() puts the result on <html> (class `phone`, data-layout) and publishes the viewport size in CSS variables (--app-h / --app-w, from innerHeight / innerWidth:
  // 100vh is the *largest* viewport on iOS Safari and Android Chrome, so a screen sized with it hides its bottom behind the browser bar).
  var MX = window.MX = window.MX || {};
  var LIMIT = 520;
  var last = null, listeners = [], timer = null;

  function pref() {
    var s = MX.Model && MX.Model.settings, m = s && s.layoutMode;
    return m === 'phone' || m === 'tablet' ? m : 'auto';
  }
  // The platform: ios = iPhone / iPad / iPod (an iPad in desktop-site mode reports itself as a Mac with a touch screen), standalone = launched from the Home Screen (no browser UI).
  // android = an Android browser or WebView (the APK card of 首頁 is for the browser there). D.force (tests) overrides single fields.
  function detect() {
    var ua = navigator.userAgent || '', mt = navigator.maxTouchPoints || 0, st = false;
    try { st = navigator.standalone === true || !!(window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches)); } catch (e) { st = false; }
    // desktop = no touch screen and a precise pointer (mouse / trackpad): the mouse writes by default there (a pen-only app would be unusable)
    var fine = false;
    try { fine = !!(window.matchMedia && matchMedia('(any-pointer: fine)').matches); } catch (e) { fine = false; }
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && mt > 1);
    return { ios: ios, standalone: st, desktop: !ios && mt === 0 && fine, android: /Android/i.test(ua) };
  }
  var D = MX.Device = {
    LIMIT: LIMIT,
    pref: pref,
    force: null,
    env: function () {
      var e = detect(), f = D.force;
      if (f) Object.keys(f).forEach(function (k) { e[k] = f[k]; });
      return e;
    },
    // 螢幕類型 default of a NEW device (a stored choice stays): an e-ink tablet is what the app was made for; iPhones / iPads / phone-sized screens and laptops are ordinary LCD / OLED
    // screens. window.__MX_SCREEN (tests): what a desktop test browser counts as, since most tests stand in for the e-ink tablet.
    defaultScreen: function () {
      var e = D.env();
      if (e.desktop) return window.__MX_SCREEN || 'normal';
      return e.ios || D.isPhone() ? 'normal' : 'eink';
    },
    // iOS Safari (not installed to the Home Screen): the browser may delete site data after about 7 days without a visit; a Home Screen web app is exempt
    needsInstallTip: function () {
      var e = D.env();
      if (!e.ios || e.standalone) return false;
      try { return !(MX.Store && MX.Store.get('sys:iosTip')); } catch (x) { return true; }
    },
    dismissInstallTip: function () { try { MX.Store.set('sys:iosTip', Date.now()); } catch (x) { /* ignore */ } },
    mode: function () {
      var p = pref();
      if (p !== 'auto') return p;
      return Math.min(window.innerWidth, window.innerHeight) < LIMIT ? 'phone' : 'tablet';
    },
    isPhone: function () { return D.mode() === 'phone'; },
    // Low-latency (desynchronized) ink canvas: setting 低延遲筆跡 auto = only on the iReader e-ink tablet (tested there); many other Android GPUs composite the transparent ink layer as solid black.
    lowLatency: function () {
      var v = MX.Model && MX.Model.settings && MX.Model.settings.lowLat;
      if (v === 'on') return true;
      if (v === 'off') return false;
      return /iReader|Smart 6c|SmartOS/i.test(navigator.userAgent || '');
    },
    // ---- 書寫工具 (settings.inputMode; docs/SPEC.md "Input type"): what writes on this touch device, so the app knows which hand touch to turn off.
    //   'auto' | 'pen' (觸控筆: only a pen inks, finger / palm never) | 'touch' (手指: the finger inks too, a pen still inks).
    //   auto = today's behaviour: the phone layout lets the finger write, the tablet layout (e-ink tablet, iPad) is pen-only.
    // Device-level: it describes the hardware, so a backup neither carries it nor overwrites it (Export.json / importText).
    // A laptop / desktop (no touch screen, fine pointer: env().desktop) has no choice to make: the mouse writes by click-and-drag, whatever is stored.
    hasInputChoice: function () { return !D.env().desktop; },
    // the effective choice for a settings object: {mode: 'pen' | 'touch', auto: the stored choice is 自動, stored: 'auto' | 'pen' | 'touch'}
    input: function (st) {
      var v = st && st.inputMode;
      if (v === 'pen' || v === 'touch') return { mode: v, auto: false, stored: v };
      return { mode: D.isPhone() ? 'touch' : 'pen', auto: true, stored: 'auto' };
    },
    INPUT_NAMES: { pen: '觸控筆', touch: '手指' },      // keys of the string table: read through MX.t
    // [[value, label], ...]: 自動 shows what it resolves to right now (自動（觸控筆） on the tablet layout, 自動（手指） on the phone layout)
    inputOpts: function () {
      return [['auto', MX.t('自動（{tool}）', { tool: MX.t(D.INPUT_NAMES[D.input({ inputMode: 'auto' }).mode]) })], ['pen', MX.t(D.INPUT_NAMES.pen)], ['touch', MX.t(D.INPUT_NAMES.touch)]];
    },
    inputValue: function (st) { return D.input(st).stored; },
    setInput: function (st, v) { st.inputMode = v === 'pen' || v === 'touch' ? v : 'auto'; return st; },
    // the wide (laptop / desktop) layout: a landscape window of at least 1100 px at 3:2 or wider, never the phone layout. Class `wide` on <html>; docs/SPEC.md "Wide layout".
    isWide: function () { return !D.isPhone() && window.innerWidth >= 1100 && window.innerWidth >= 1.5 * window.innerHeight; },
    // class + CSS variables; true when the mode changed since the last call
    apply: function () {
      var ph = D.isPhone(), wd = D.isWide(), de = document.documentElement, key = (ph ? 'p' : 't') + (wd ? 'w' : ''), changed = last !== null && last !== key;
      last = key;
      if (ph) de.classList.add('phone'); else de.classList.remove('phone');
      if (wd) de.classList.add('wide'); else de.classList.remove('wide');
      de.setAttribute('data-layout', ph ? 'phone' : 'tablet');
      de.style.setProperty('--app-h', window.innerHeight + 'px');
      de.style.setProperty('--app-w', window.innerWidth + 'px');
      if (MX.Model && MX.Model.applyEdge) MX.Model.applyEdge();
      if (!ph) D.safeEdges();
      return changed;
    },
    // tablet and laptop: the edge margins (a percentage of the screen, set by Model.applyEdge) are never smaller than the safe area (notch, home indicator). The phone's carry it already.
    safeInsets: function () {
      var d = document.createElement('div');
      d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
      document.documentElement.appendChild(d);
      var s = getComputedStyle(d), r = { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
      d.remove();
      return r;
    },
    safeEdges: function () {
      var st = document.documentElement.style, inset = D.safeInsets();
      [['--edge-b', 'bottom'], ['--edge-t', 'top'], ['--edge-l', 'left'], ['--edge-r', 'right']].forEach(function (k) {
        var v = st.getPropertyValue(k[0]).trim();
        if (v && inset[k[1]] > 0 && v.indexOf('env(') < 0) st.setProperty(k[0], 'max(' + v + ', env(safe-area-inset-' + k[1] + ', 0px))');
      });
    },
    // fn(isPhone) is called (debounced) when a resize / rotation / setting change flips the mode
    onChange: function (fn) { listeners.push(fn); },
    // call after the setting changed
    refresh: function () {
      if (D.apply()) listeners.forEach(function (fn) { try { fn(D.isPhone()); } catch (e) { if (MX.err) MX.err(e); } });
    }
  };
  function onResize() {
    // the CSS variables follow every resize at once (the browser bar sliding in / out on a phone); the mode flip is debounced
    document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px');
    document.documentElement.style.setProperty('--app-w', window.innerWidth + 'px');
    clearTimeout(timer);
    timer = setTimeout(D.refresh, 120);
  }
  // Safari (iOS): no pinch zoom, no text-selection loupe / callout / context menu on the app screens (inputs keep theirs); double-tap zoom is off by CSS (touch-action)
  function inField(t) { return !!(t && t.closest && t.closest('input,textarea,[contenteditable]')); }
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('contextmenu', function (e) { if (!inField(e.target) && !(e.target.closest && e.target.closest('.saveimg'))) e.preventDefault(); });       // the exported picture keeps its long-press menu (Save image)
  document.addEventListener('selectstart', function (e) { if (!inField(e.target)) e.preventDefault(); });
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  D.apply();
})();
