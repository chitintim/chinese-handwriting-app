(function () {
  'use strict';
  var MX = window.MX = window.MX || {};

  MX.h = function (tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style') el.style.cssText = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    if (kids) {
      (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return el;
  };
  var h = MX.h;

  MX.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  MX.uid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };
  MX.debounce = function (fn, ms) {
    var t = null;
    var d = function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(self, a); }, ms);
    };
    d.cancel = function () { clearTimeout(t); t = null; };
    return d;
  };
  MX.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  MX.fmtDate = function (ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + MX.pad2(d.getMonth() + 1) + '-' + MX.pad2(d.getDate());
  };
  MX.fmtDuration = function (ms) {
    var m = Math.round(ms / 60000);
    if (m < 1) return MX.t('不足1分鐘');
    var hh = Math.floor(m / 60), mm = m % 60;
    return [hh ? MX.t('{n}小時', { n: hh }) : '', mm ? MX.t('{n}分鐘', { n: mm }) : ''].filter(Boolean).join(MX.I18n.sep());
  };
  MX.layer = function () { return document.getElementById('layer'); };
  // UI sentences with {name} slots (no string pieces glued together: a sentence is translated as a whole later): MX.fmt('已完成 {n} 份', {n: 3})
  MX.fmt = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] !== undefined ? String(v[k]) : m; }); };
  // 53-bit string hash (cyrb53) as base 36: a short fingerprint, not a security hash
  MX.hash53 = function (str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57, i, c;
    str = String(str);
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  // 12.3 MB / 840 KB / 120 B
  MX.fmtBytes = function (n) {
    n = +n || 0;
    if (n < 1024) return Math.round(n) + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
    return (n / 1073741824).toFixed(1) + ' GB';
  };

  // Inline SVG icons (pure black, no font dependency): star / star-o (收藏), tri-l / tri-r / tri-u / tri-d (page arrows). The UI font has ☆★ but not ◀▶, and an icon is the same on every device.
  var SVGNS = 'http://www.w3.org/2000/svg';
  MX.icon = function (name, size) {
    var sz = size || 24, svg = document.createElementNS(SVGNS, 'svg'), el, pts = [], i, r, a;
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', String(sz)); svg.setAttribute('height', String(sz));
    svg.setAttribute('class', 'ico ico-' + name); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    if (name === 'star' || name === 'star-o') {
      for (i = 0; i < 10; i++) { r = i % 2 ? 4.8 : 11; a = -Math.PI / 2 + i * Math.PI / 5; pts.push((12 + r * Math.cos(a)).toFixed(2) + ',' + (12.8 + r * Math.sin(a)).toFixed(2)); }
      el = document.createElementNS(SVGNS, 'polygon');
      el.setAttribute('points', pts.join(' '));
      el.setAttribute('fill', name === 'star' ? 'currentColor' : 'none');
      el.setAttribute('stroke', 'currentColor'); el.setAttribute('stroke-width', '2'); el.setAttribute('stroke-linejoin', 'round');
    } else if (name === 'x') {
      el = document.createElementNS(SVGNS, 'path');
      el.setAttribute('d', 'M5 5 L19 19 M19 5 L5 19'); el.setAttribute('fill', 'none');
      el.setAttribute('stroke', 'currentColor'); el.setAttribute('stroke-width', '3'); el.setAttribute('stroke-linecap', 'square');
    } else if (name === 'dl') {
      el = document.createElementNS(SVGNS, 'path');
      el.setAttribute('d', 'M12 3 V15 M6 10 L12 16 L18 10 M4 21 H20'); el.setAttribute('fill', 'none');
      el.setAttribute('stroke', 'currentColor'); el.setAttribute('stroke-width', '3'); el.setAttribute('stroke-linecap', 'square');
    } else {
      var P = { 'tri-l': '17,3 5,12 17,21', 'tri-r': '7,3 19,12 7,21', 'tri-u': '3,17 12,5 21,17', 'tri-d': '3,7 12,19 21,7' };
      el = document.createElementNS(SVGNS, 'polygon');
      el.setAttribute('points', P[name] || P['tri-r']); el.setAttribute('fill', 'currentColor');
    }
    svg.appendChild(el);
    return svg;
  };
  // The interface-language toggle (繁 / 简 / EN) of the top bar: three buttons, or (compact) one button that shows the current language and goes to the next one on each tap.
  // The names of the languages are never translated: each is written in its own language (the aria-label / title carry it).
  MX.langToggle = function (compact) {
    var I = MX.I18n, cur = I.lang;
    if (compact) {
      var next = I.LANGS[(I.LANGS.indexOf(cur) + 1) % I.LANGS.length];
      return h('button', { type: 'button', class: 'lang langcycle', 'data-act': 'lang', 'data-role': 'lang-cycle', 'data-lang': cur, 'aria-label': I.name(cur) + ' → ' + I.name(next), title: I.name(cur) + ' → ' + I.name(next),
        text: I.SHORT[cur], onclick: function () { I.set(next); } });
    }
    var box = h('div', { class: 'lang', role: 'group', 'data-role': 'lang-toggle', 'aria-label': MX.t('介面語言') });
    I.LANGS.forEach(function (v) {
      box.appendChild(h('button', { type: 'button', 'data-lang': v, class: v === cur ? 'on' : '', 'aria-pressed': v === cur ? 'true' : 'false', 'aria-label': I.name(v), title: I.name(v), text: I.SHORT[v],
        onclick: function () { I.set(v); } }));
    });
    return box;
  };
  // A button with an icon and/or label: MX.btn({label, icon, iconRight, act, cls, onclick})
  MX.btn = function (o) {
    var kids = [], attrs = { type: 'button', class: o.cls || '', 'data-act': o.act || null, onclick: o.onclick || null, disabled: o.disabled ? true : null, title: o.title || null, 'aria-label': o.aria || null };
    if (o.icon && !o.iconRight) kids.push(MX.icon(o.icon, o.iconSize));
    if (o.label) kids.push(o.label);
    if (o.icon && o.iconRight) kids.push(MX.icon(o.icon, o.iconSize));
    if (o.icon) attrs.class = (attrs.class + ' withico').trim();
    return MX.h('button', attrs, kids);
  };
  // 收藏 toggle button for a text (sectionId null) or a section. onToggle(on) after the change.
  MX.favButton = function (textId, sectionId, onToggle, withLabel) {
    var on = MX.Model.isFav(textId, sectionId), b;
    function paint() {
      on = MX.Model.isFav(textId, sectionId);
      b.setAttribute('data-on', on ? '1' : '0'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.title = on ? MX.t('取消收藏') : MX.t('加入收藏');
      b.innerHTML = '';
      b.appendChild(MX.icon(on ? 'star' : 'star-o', 28));
      if (withLabel) b.appendChild(document.createTextNode(on ? MX.t('已收藏') : MX.t('收藏')));
    }
    b = MX.h('button', { type: 'button', class: 'fav' + (withLabel ? ' withico' : ''), 'data-act': 'fav', onclick: function () {
      var v = MX.Model.toggleFav(textId, sectionId); paint(); if (onToggle) onToggle(v);
    } });
    paint();
    return b;
  };

  // ---- MX.nav (design 5.7): the app's own view of the browser history. history.state.mx = index of the entry inside the app (0 = where the app was opened).
  //   go(hash)        a new entry                       replace(hash)   the same entry gets another screen (調整選項 -> 書寫, 書寫 -> 圓滿完成)
  //   back(fallback)  what every 返回 does: history.back() when the app has an entry behind this one, else replace(fallback)
  //   backTo(hash)    back() when the entry behind shows this route (a form that saves and leaves), else replace(hash)
  //   amend(hash)     rewrite this entry's address without drawing anything again (list page, search words)
  //   index()         the current index
  //   restore()       scroll the .screen back to where this entry was left; a screen that fills itself later calls it again after filling. A new entry starts at 0.
  //   start(fn) / leave() / enter(key) are the router's (main.js).
  // Layers (dialogs, sheets, full-screen pages, the 使用說明 the user opened): each open one has an entry of its own on top of the screen's (same address, state.mxl = 1, 2 ...), so
  // that the browser's Back / iOS swipe back closes the top one and stays on the screen. sync() makes the entries match what is open: it is called when a layer opens (at once, while the
  // tap still counts), and after one was closed in any other way (on a timer, so that "close this sheet, open that one" keeps the same entry). go / replace / back / backTo first
  // take the layer entries away, so none is ever left behind a new screen. The APK needs none of this (Android Back is __moHandleBack).
  MX.nav = (function () {
    // The browser keeps only about 50 entries and drops the oldest, after which back() from the oldest one left does nothing: `floor` is the index of that oldest entry.
    var floor = 0;
    function setFloor(f) { floor = f; try { sessionStorage.setItem('mx:navFloor', String(f)); } catch (e) { /* ignore */ } }
    var cur = 0, curHash = null, hashes = [], scroll = {}, shown = null, pending = null, arrived = null;
    function idxOf(st) { return st && typeof st.mx === 'number' ? st.mx : null; }
    function stamp(i) { try { history.replaceState(Object.assign({}, history.state, { mx: i }), ''); } catch (e) { /* ignore */ } }
    function note() { curHash = location.hash; hashes[cur] = curHash; }
    var leaving = null;       // a history.back() of 返回 is under way: a second press before it lands must not step twice (out of the app)
    function arrived_() { clearTimeout(leaving); leaving = null; }
    function stepBack() { if (leaving) return; leaving = setTimeout(arrived_, 1000); history.back(); }
    function arrive() {
      arrived_();
      var i = idxOf(history.state);
      if (i === null) {       // a new entry: whatever was ahead of it is gone
        i = cur + 1;
        Object.keys(scroll).forEach(function (k) { if (+k >= i) delete scroll[k]; });
        hashes.length = i;
        stamp(i);
        if (i - (history.length - 1) > floor) setFloor(i - (history.length - 1));
      } else if (i === cur && location.hash === curHash) return;
      cur = i; note();
      if (arrived) arrived();
    }
    var busy = null, queued = null;       // busy: a history.go of our own is under way; queued: a navigation waiting for it
    function depth() { var st = history.state; return (st && st.mxl) || 0; }
    function settled() { clearTimeout(busy); busy = null; sync(); }
    // no popstate after all: let go of the lock and do what waits, but never step back a second time (a late popstate and a second step would leave the screen)
    function gaveUp() { busy = null; var q = queued; queued = null; if (q) q(); }
    function sync() {
      if (busy || window.MoBridge) return;
      var have = depth(), want = queued ? 0 : layerCount();
      if (have > want) {
        busy = setTimeout(gaveUp, 3000);
        history.go(want - have);
        return;
      }
      if (queued) { var q = queued; queued = null; q(); return; }
      while (have < want) {
        try { history.pushState(Object.assign({}, history.state, { mxl: have + 1 }), ''); } catch (e) { return; }       // WebKit limits how often: the layer then works without an entry
        have++;
        if (cur - (history.length - 1 - have) > floor) setFloor(cur - (history.length - 1 - have));
      }
    }
    function when(fn) { if (window.MoBridge || (!busy && !depth())) fn(); else { queued = fn; sync(); } }
    // the history moved between a screen's own entry and its layer entries, not by us: Back closes what is above the entry; Forward onto a layer that is gone goes straight back
    function moved() {
      var have = depth(), open = layerCount();
      while (have < open && backLayer()) open--;
      sync();
    }
    function screenEl() { return document.querySelector('#app > .screen'); }
    function path(hash) { return String(hash || '').split('?')[0].replace(/\/+$/, ''); }
    ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (t) { window.addEventListener(t, function () { pending = null; }, { capture: true, passive: true }); });      // the user's own scrolling wins
    var N = {
      start: function (fn) {
        arrived = fn;
        var i = idxOf(history.state);
        cur = i === null ? 0 : i; stamp(cur); note();
        try { setFloor(i === null ? 0 : Math.min(cur, +sessionStorage.getItem('mx:navFloor') || 0)); } catch (e) { /* ignore */ }
        window.addEventListener('hashchange', arrive);
        // two neighbouring entries with the same address fire no hashchange
        window.addEventListener('popstate', function () {
          arrived_();
          if (busy) { settled(); return; }       // our own step
          var k = idxOf(history.state);
          if (k === null || location.hash !== curHash) return;       // another address: hashchange does it
          if (k !== cur) arrive(); else moved();
        });
      },
      index: function () { return Math.max(0, cur - floor); },           // how many entries back() can still go
      sync: sync,
      go: function (hash) { when(function () { location.hash = hash; }); },
      replace: function (hash) { when(function () { N.replaceNow(hash); }); },
      replaceNow: function (hash) {
        try { history.replaceState({ mx: cur }, '', location.pathname + location.search + hash); } catch (e) { location.replace(hash); return; }
        curHash = null;
        setTimeout(function () { window.dispatchEvent(new HashChangeEvent('hashchange')); }, 0);       // like location.replace: asynchronous, and heard by every hashchange listener
      },
      back: function (fallback) { when(function () { if (N.index() > 0) stepBack(); else N.replaceNow(fallback || '#/'); }); },
      backTo: function (hash) { when(function () { if (N.index() > 0 && path(hashes[cur - 1]) === path(hash)) stepBack(); else N.replaceNow(hash); }); },
      amend: function (hash) { try { history.replaceState(history.state, '', hash); note(); } catch (e) { /* ignore */ } },
      leave: function () { var el = screenEl(); if (el && shown) scroll[shown.idx] = { key: shown.key, top: el.scrollTop }; pending = null; },
      enter: function (key) { shown = { idx: cur, key: key }; var s = scroll[cur]; pending = s && s.key === key && s.top > 0 ? s.top : null; },
      restore: function () {
        var el = screenEl();
        if (pending === null || !el) return;
        el.scrollTop = pending;
        if (Math.abs(el.scrollTop - pending) < 2) pending = null;
      }
    };
    return N;
  })();

  var toastEl = null, toastTimer = null, toastLater = null;
  // a toast for the NEXT screen (a route change clears the layer, so a message about what happened just before it is shown after the route is drawn): main.js calls MX.toastShowPending()
  MX.toastNext = function (msg, ms) { toastLater = [msg, ms]; };
  MX.toastShowPending = function () { var t = toastLater; toastLater = null; if (t) MX.toast(t[0], t[1]); };
  MX.toast = function (msg, ms) {
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    clearTimeout(toastTimer);
    toastEl = h('div', { class: 'toast', text: msg, role: 'status' });
    MX.layer().appendChild(toastEl);
    toastTimer = setTimeout(function () {
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      toastEl = null;
    }, ms || 2600);
  };

  // ---- dialogs. MX.modal({title, body: Node|string|Array, buttons: [{label, primary, keep, cls, act, onClick(api)}], label, onClose}) -> {el, bg, close}
  // MX.overlay(el, onClose) -> {el, bg, close}: a full-screen page (儲存作品, 列印練習紙, the edge test).
  // MX.sheet({title, body, role, onClose}) -> {el, body, close}: a modal with a sticky head (title left, 完成 right); body = the node the contents are in; role = its data-role.
  // All three are dialogs: named (the title or first heading), focus goes into them and stays there, Esc and Android Back close the top one, and focus returns to where it was.
  var modalStack = [], dlgSeq = 0;
  function topModal() {       // a route change empties #layer: what went with it is forgotten
    while (modalStack.length) { var m = modalStack[modalStack.length - 1]; if (m.bg.parentNode) return m; modalStack.pop(); }
    return null;
  }
  // The layers Back can close: the open dialogs, and the 使用說明 when the user opened it (one that opened by itself takes no history entry)
  function layerCount() {
    topModal();
    return modalStack.filter(function (m) { return m.bg.parentNode; }).length + (MX.Intro && MX.Intro.byUser && MX.Intro.byUser() ? 1 : 0);
  }
  function backLayer() {
    if (introOpen()) return MX.Intro.close('back');
    return MX.closeTopModal();
  }
  // ---- focus. WebKit does not focus a button that is tapped, so the last control pressed is remembered; a control that was rebuilt since is found again by its data- attributes.
  var pressed = null;
  window.addEventListener('click', function (e) { var c = e.target.closest && e.target.closest('button, a[href], input, summary'); pressed = c ? { el: c, at: Date.now() } : null; }, true);
  function describe(el) {
    if (!el || el === document.body || !el.getAttribute) return null;
    var sel = el.tagName.toLowerCase(), own = '', up = '';
    ['data-act', 'data-k', 'data-v', 'data-text', 'data-cat', 'data-section', 'data-copy', 'data-lang', 'data-name', 'data-role', 'id'].forEach(function (a) {
      var v = el.getAttribute(a), p;
      if (v !== null) own += '[' + a + '="' + v.replace(/["\\]/g, '\\$&') + '"]';
      else if (a === 'data-k' || a === 'data-copy' || a === 'data-text') { p = el.parentElement && el.parentElement.closest('[' + a + ']'); if (p) up += '[' + a + '="' + p.getAttribute(a).replace(/["\\]/g, '\\$&') + '"] '; }
    });
    return own || up ? up + sel + own : null;
  }
  function focusOn(el) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } return document.activeElement === el; }
  // the screen's heading (or the screen itself): where focus goes on a new screen
  MX.focusScreen = function () {
    var sc = document.querySelector('#app > .screen, #app > .practice');
    if (!sc) return;
    var el = sc.querySelector('h1, [data-role="phone-title"]');
    if (!el || !el.getClientRects().length) el = sc;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.setAttribute('data-routefocus', '');
    focusOn(el);
  };
  MX.focusInfo = function () {
    var a = document.activeElement;
    if (!a || !document.getElementById('app').contains(a)) return null;
    return a.hasAttribute('data-routefocus') ? ':screen' : describe(a);
  };
  // focus back to `el`, else to the control that replaced it, else to the screen; only while nothing else has the focus
  MX.focusBack = function (el, desc) {
    var a = document.activeElement;
    if (a && a !== document.body) return;
    if (el && el.isConnected && focusOn(el)) return;
    var again = desc && desc !== ':screen' && document.querySelector('#app ' + desc);
    if (again && focusOn(again)) return;
    MX.focusScreen();
  };
  function focusables(el) {
    return Array.prototype.filter.call(el.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (e) { return !e.disabled && e.getClientRects().length > 0; });
  }
  function introOpen() { return !!(MX.Intro && MX.Intro.isOpen()); }        // the intro dialog (above everything) keeps its own focus and keys
  function nameDialog(box, label) {
    var head = box.querySelector('h1, h2');
    if (head && !label) { if (!head.id) head.id = 'dlg-title-' + (++dlgSeq); box.setAttribute('aria-labelledby', head.id); box.removeAttribute('aria-label'); }
    else { box.removeAttribute('aria-labelledby'); box.setAttribute('aria-label', label || MX.t('對話框')); }
  }
  function openDialog(api, box, label) {
    var opener = document.activeElement;
    // (WebKit leaves the focus on the focusable ancestor of a tapped button, or on nothing)
    if (pressed && Date.now() - pressed.at < 1000 && (!opener || opener.contains(pressed.el))) opener = pressed.el;
    var desc = describe(opener);
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('tabindex', '-1');
    api.close = function () {
      var at = modalStack.indexOf(api);
      if (at >= 0) modalStack.splice(at, 1);
      var a = document.activeElement, mine = !a || a === document.body || api.bg.contains(a);
      if (api.bg.parentNode) api.bg.parentNode.removeChild(api.bg);
      var back = mine && at >= 0 && opener && opener !== document.body;
      if (back && opener.isConnected) focusOn(opener);
      if (api.onClose) api.onClose();
      if (back) {       // the page behind may have been rebuilt by what was changed in the sheet (now, or shortly after: a name being typed)
        var again = function () { if (!topModal() && !introOpen()) MX.focusBack(opener, desc); };
        setTimeout(again, 0); setTimeout(again, 450);
      }
      setTimeout(MX.nav.sync, 0);
    };
    modalStack.push(api);
    MX.layer().appendChild(api.bg);
    MX.nav.sync();
    nameDialog(box, label);
    setTimeout(function () { if (api.bg.parentNode) nameDialog(box, label); }, 0);       // an overlay is filled after it is made
    try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    return api;
  }
  window.addEventListener('keydown', function (e) {
    var m = introOpen() ? null : topModal();
    if (!m) return;
    if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopImmediatePropagation(); m.close(); return; }
    if (e.key === 'Tab') {       // the focus order is made here (browsers differ on which controls Tab reaches)
      var f = focusables(m.el), at = f.indexOf(document.activeElement), n;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!f.length) { m.el.focus(); return; }
      if (at < 0) n = e.shiftKey ? f.length - 1 : 0; else n = (at + (e.shiftKey ? -1 : 1) + f.length) % f.length;
      f[n].focus();
    }
  }, true);
  document.addEventListener('focusin', function (e) {
    var m = introOpen() ? null : topModal();
    if (m && !m.bg.contains(e.target)) { try { m.el.focus({ preventScroll: true }); } catch (x) { /* ignore */ } }
  });
  MX.modal = function (o) {
    var bg = h('div', { class: 'modal-bg' });
    var box = h('div', { class: 'modal' });
    var api = { el: box, bg: bg, onClose: o.onClose }, row = null;
    if (o.title) box.appendChild(h('h2', { text: o.title }));
    if (o.body) {
      (Array.isArray(o.body) ? o.body : [o.body]).forEach(function (n) {
        box.appendChild(typeof n === 'string' ? h('p', { text: n }) : n);
      });
    }
    if (o.buttons && o.buttons.length) {
      row = h('div', { class: 'btnrow' });
      o.buttons.forEach(function (b) {
        row.appendChild(h('button', {
          class: (b.primary ? 'on ' : '') + (b.cls || ''), text: b.label,
          'data-act': b.act || null,
          onclick: function () {
            if (b.onClick) b.onClick(api);
            if (!b.keep) api.close();
          }
        }));
      });
      box.appendChild(row);
    }
    bg.appendChild(box);
    openDialog(api, box, o.label);
    // the buttons stay in view while the content scrolls, unless they would take over 40 % of the box
    if (row && row.offsetHeight <= box.clientHeight * 0.4) { box.className += ' stuck'; box.style.scrollPaddingBottom = row.offsetHeight + 'px'; }
    return api;
  };
  MX.overlay = function (el, onClose) {
    return openDialog({ el: el, bg: el, onClose: onClose }, el);
  };
  // 介面字大小 (settings.textSize): <html data-ts="l"|"xl"> sets --ts (css). index.html reads the mirror in localStorage before the first paint.
  var TEXT_SCALE = { l: 1.15, xl: 1.3 };
  MX.textScale = function () { return TEXT_SCALE[document.documentElement.getAttribute('data-ts')] || 1; };
  MX.applyTextSize = function (v) {
    var de = document.documentElement;
    if (TEXT_SCALE[v]) de.setAttribute('data-ts', v); else de.removeAttribute('data-ts');
    try { if (TEXT_SCALE[v]) localStorage.setItem('mx:textSize', v); else localStorage.removeItem('mx:textSize'); } catch (e) { /* no storage */ }
  };
  MX.sheet = function (o) {
    var body = h('div', { class: 'sheetbody' }), m;
    (Array.isArray(o.body) ? o.body : [o.body]).forEach(function (n) { if (n) body.appendChild(typeof n === 'string' ? h('p', { text: n }) : n); });
    var head = h('div', { class: 'sheethead' }, [h('h2', { class: 'grow', text: o.title }), h('button', { type: 'button', class: 'on', 'data-act': 'done', text: MX.t('完成'), onclick: function () { m.close(); } })]);
    m = MX.modal({ body: [head, body], onClose: o.onClose });
    m.el.className += ' sheet mxsheet';
    if (o.role) m.el.setAttribute('data-role', o.role);
    return { el: m.el, body: body, close: m.close };
  };
  // is a dialog, sheet or full-screen overlay (the intro too) over the page? The writing shortcuts do nothing then.
  MX.dialogOpen = function () { return !!topModal() || introOpen(); };
  // Close the top-most open modal (Android Back button). Returns true if one was closed.
  MX.closeTopModal = function () {
    var m = topModal();
    if (!m) return false;
    m.close();
    return true;
  };
  MX.confirm = function (msg, okLabel, title) {
    return new Promise(function (resolve) {
      var done = false;
      function fin(v) { if (!done) { done = true; resolve(v); } }
      MX.modal({
        title: title || MX.t('確認'), body: msg, onClose: function () { fin(false); },
        buttons: [
          { label: MX.t('取消'), act: 'cancel', onClick: function () { fin(false); } },
          { label: okLabel || MX.t('確定'), act: 'ok', primary: true, onClick: function () { fin(true); } }
        ]
      });
    });
  };

  var BRIDGE_CHUNK = 1572864;       // raw bytes per bridge call: a multiple of 3, so every chunk's base64 stands alone
  MX.BRIDGE_CHUNK = BRIDGE_CHUNK;
  function blobToBase64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); res(s.slice(s.indexOf(',') + 1)); };
      fr.onerror = function () { rej(fr.error); };
      fr.readAsDataURL(blob);
    });
  }
  function dataUrlToBlob(u) {
    var i = u.indexOf(','), meta = u.slice(5, i), isB64 = /;base64/.test(meta);
    var mime = meta.split(';')[0] || 'application/octet-stream';
    var raw = isB64 ? atob(u.slice(i + 1)) : decodeURIComponent(u.slice(i + 1));
    var arr = new Uint8Array(raw.length);
    for (var k = 0; k < raw.length; k++) arr[k] = raw.charCodeAt(k);
    return new Blob([arr], { type: mime });
  }
  MX.dataUrlToBlob = dataUrlToBlob;

  // A phone or tablet (share sheets exist there; on a desktop browser an anchor download is the right thing)
  MX.isMobileBrowser = function () {
    var ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || !!(MX.Device && MX.Device.env().ios);
  };
  // Save a file. Call it straight from a tap (user activation expires a few seconds after it: never after long async work).
  //   1. native bridge (APK): MoBridge.saveFile
  //   2. a mobile browser with navigator.canShare({files}): the share sheet (Save to Files / Photos); a cancelled share is not an error
  //   3. an anchor download with a blob URL (kept alive for a minute: some browsers read it late)
  // src = Blob | data: URL string.
  MX.saveFile = async function (filename, src, mime) {
    var blob = typeof src === 'string' ? dataUrlToBlob(src) : src;
    mime = mime || blob.type || 'application/octet-stream';
    if (window.MoBridge && typeof window.MoBridge.saveFile === 'function') {
      var B = window.MoBridge;
      // big files (the export can be 100 MB+) go over in pieces: one base64 string of the whole file would need 2-3 copies in the WebView and the JavascriptInterface
      if (blob.size > BRIDGE_CHUNK && typeof B.beginFile === 'function' && typeof B.writeChunk === 'function' && typeof B.endFile === 'function') {
        var id = String(B.beginFile(filename, mime));
        if (id.indexOf('id:') !== 0) return id;      // not an id: the final status (an error, or the storage permission is missing)
        try {
          for (var at = 0; at < blob.size; at += BRIDGE_CHUNK) {
            var r = String(B.writeChunk(id, await blobToBase64(blob.slice(at, at + BRIDGE_CHUNK))));
            if (r !== 'ok') { try { B.abortFile(id); } catch (e2) { /* ignore */ } return r; }
          }
          return String(B.endFile(id));
        } catch (e) { try { B.abortFile(id); } catch (e3) { /* ignore */ } throw e; }
      }
      var b64 = await blobToBase64(blob);
      var st = B.saveFile(filename, b64, mime);
      return String(st === undefined || st === null ? MX.t('已儲存') : st);
    }
    if (MX.isMobileBrowser() && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      var file = null;
      try { file = new File([blob], filename, { type: mime }); } catch (e) { file = null; }
      var ok = false;
      try { ok = !!file && navigator.canShare({ files: [file] }); } catch (e) { ok = false; }
      if (ok) {
        try { await navigator.share({ files: [file], title: filename }); return MX.t('已分享 {name}', { name: filename }); }
        catch (e) { if (e && e.name === 'AbortError') return MX.t('已取消'); MX.err(e); /* anything else: fall back to the anchor */ }
      }
    }
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: filename, style: 'display:none' });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, blob.size > 20000000 ? 600000 : 60000);       // a big file is read late
    return MX.t('已下載 {name}', { name: filename });
  };

  MX.log = [];
  MX.err = function (e) { MX.log.push(String(e && e.stack || e)); try { console.warn('[MX]', e); } catch (x) {} };
})();
