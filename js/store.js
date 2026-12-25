(function () {
  'use strict';
  var MX = window.MX;
  var DBN = 'moxie', ST = 'kv', LSP = 'moxie:';
  var mem = {};
  var mode = 'mem';
  var db = null;
  var pending = 0, waiters = [];
  var idbBad = false;       // an IndexedDB write failed: further writes also go to localStorage (merged back on next start)
  var warned = false;
  var errCount = 0;         // writes that could not be stored anywhere (IndexedDB and localStorage both failed): the import reports them
  var LOCAL_ONLY = /^(ota|sys|introSeen|setupAdv|notesLang|baiSide|chant|homeIntro):/;       // homeIntro:v1 = the home card is folded to one line, introSeen:v1 = the first-visit intro was closed, setupAdv:v2 = 進階選項 of the setup screen is open, notesLang:v1 = 中文 / English notes, baiSide:v1 = 白話 beside the text while copying, chant:* = 誦經 options, positions and tallies (device-local: not in a backup, survive an import)

  function open() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; rej(new Error('idb timeout')); } }, 4000);
      var r;
      try { r = indexedDB.open(DBN, 1); } catch (e) { clearTimeout(t); return rej(e); }
      r.onupgradeneeded = function () { r.result.createObjectStore(ST); };
      r.onsuccess = function () { if (done) return; done = true; clearTimeout(t); res(r.result); };
      r.onerror = function () { if (done) return; done = true; clearTimeout(t); rej(r.error || new Error('idb error')); };
      r.onblocked = function () { if (done) return; done = true; clearTimeout(t); rej(new Error('idb blocked')); };
    });
  }
  function loadAllIdb() {
    return new Promise(function (res, rej) {
      var tx = db.transaction(ST, 'readonly'), out = {};
      var c = tx.objectStore(ST).openCursor();
      c.onsuccess = function () {
        var cur = c.result;
        if (cur) { out[cur.key] = cur.value; cur.continue(); }
      };
      tx.oncomplete = function () { res(out); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error || new Error('abort')); };
    });
  }
  function lsAvailable() {
    try { var k = LSP + '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; }
  }
  function loadAllLs() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k.indexOf(LSP) === 0 && k !== LSP + '__t') {
        try { out[k.slice(LSP.length)] = JSON.parse(localStorage.getItem(k)); } catch (e) {}
      }
    }
    return out;
  }
  function begin() { pending++; }
  function end() {
    pending--;
    if (pending <= 0) { pending = 0; var w = waiters; waiters = []; w.forEach(function (f) { f(); }); }
  }
  function lsWrite(k, v, del) {
    try {
      if (del) localStorage.removeItem(LSP + k); else localStorage.setItem(LSP + k, JSON.stringify(v));
      return true;
    } catch (e) { MX.err(e); return false; }
  }
  function warn() {
    errCount++;
    if (warned) return;
    warned = true;
    if (MX.toast) MX.toast(MX.t('儲存失敗（空間不足？）請盡快備份'), 6000);
  }
  function idbFailed(k, v, del) {
    idbBad = true;
    markSighted(k, del);
    var ok = lsWrite(k, v, del);
    if (!ok) warn();
    return ok;
  }
  // sys:sighted = {key: mark}: entries parked by a session that had read IndexedDB (mergeLsIntoIdb takes them as they are, even while an earlier blind session's sys:blind is
  // still there). The mark is written first and remembers what was parked under the key before (0 = nothing): if the page dies between the two writes, the old entry is not taken for a sighted one.
  function sum(s) { var n = 5381; for (var i = 0; i < s.length; i++) n = (n * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + ':' + n; }
  function markSighted(k, del) {
    var m, old;
    try { m = JSON.parse(localStorage.getItem(LSP + 'sys:sighted')) || {}; old = localStorage.getItem(LSP + k); } catch (e) { m = {}; old = null; }
    if (del ? m[k] === undefined : m[k] !== undefined) return;
    if (del) delete m[k]; else m[k] = old === null ? 0 : sum(old);
    lsWrite('sys:sighted', m);
  }
  function sighted(k, ls) {
    var m = ls['sys:sighted'];
    if (!m || m[k] === undefined) return false;
    return m[k] === 0 || sum(localStorage.getItem(LSP + k) || '') !== m[k];
  }
  // the fields `keep` (the ones the writer did not change) hold what is stored: another tab may have set, changed or removed them since this one read the record
  function keepFields(v, old, keep) {
    if (old) keep.forEach(function (f) { if (old[f] !== undefined) v[f] = old[f]; });
  }
  // done(ok): whether the write is stored (IndexedDB, or the localStorage fallback)
  function persist(k, v, del, keep, done) {
    var fin = function (ok) { if (done) { var d = done; done = null; d(ok); } };
    if (mode === 'idb' && !idbBad) {
      begin();
      try {
        var tx = db.transaction(ST, 'readwrite'), s = tx.objectStore(ST), over = false;
        var failed = function () { if (over) return; over = true; MX.err(tx.error); fin(idbFailed(k, v, del)); end(); };
        if (del) s.delete(k);
        else if (keep) {       // read and write in one transaction: what is stored now, not what this tab last read
          var g = s.get(k);
          g.onsuccess = function () { try { keepFields(v, g.result, keep); s.put(v, k); } catch (e) { MX.err(e); tx.abort(); } };
        } else s.put(v, k);
        tx.oncomplete = function () { over = true; fin(true); end(); };
        tx.onerror = failed;
        tx.onabort = failed;
      } catch (e) { MX.err(e); fin(idbFailed(k, v, del)); end(); }
    } else if (mode === 'idb' || mode === 'ls') {
      if (keep) { try { keepFields(v, JSON.parse(localStorage.getItem(LSP + k)), keep); } catch (e) { MX.err(e); } }
      if (mode === 'idb') markSighted(k, del);
      var ok = lsWrite(k, v, del);
      if (!ok) warn();
      fin(ok);
    } else fin(false);
  }
  // ---- entries parked in localStorage (IndexedDB timed out or failed earlier). Two kinds of session park: one that had read IndexedDB and then lost it (sighted: its entries are what
  // is stored next, as they are), and one that never opened it (sys:blind, Model.init): that one saw nothing of what is stored, so what it wrote is laid over it with care.
  function obj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function stamp(c) { return Math.max(c.updatedAt || 0, c.completedAt || 0, c.archivedAt || 0, c.createdAt || 0); }
  function copyOf(o, o2, o3) { var t = {}; [o, o2, o3].forEach(function (s) { if (s) Object.keys(s).forEach(function (k) { t[k] = s[k]; }); }); return t; }
  // what to store for parked entry k (undefined = keep what IndexedDB holds); `db` = IndexedDB's entries, `ls` = the parked ones
  function parked(k, ls, db) {
    var p = ls[k], s = db[k], blind = sighted(k, ls) ? undefined : ls['sys:blind'];
    if (k === 'sys:blind' || k === 'sys:sighted') return undefined;
    // nothing of the user's is stored (a new device whose first start was slow): everything parked is all there is
    if (db.settings === undefined && db.schema === undefined && !Object.keys(db).some(function (x) { return x.indexOf('copy:') === 0; })) return p;
    if (k === 'schema' || k === 'sys:uiLang') return undefined;       // the schema mark and the detected language never replace the real data's
    if (k === 'settings' && blind) {       // only the fields the user changed in that session
      var changed = blind.changed || [], out = copyOf(s);
      if (!obj(p) || !changed.length) return undefined;
      changed.forEach(function (f) { out[f] = f === 'picked' && obj(p[f]) ? copyOf(out[f], p[f]) : p[f]; });
      return out;
    }
    if (s === undefined || !blind) return p;
    if (k.indexOf('textcfg:') === 0 && obj(s) && obj(p)) return copyOf(s, p);
    if (k.indexOf('copy:') === 0 && obj(s) && obj(p)) {       // never over a newer or a fuller copy
      if (stamp(s) > stamp(p) || (s.filled || 0) > (p.filled || 0)) return undefined;
      ['sig', 'pen', 'ded', 'dedOwn'].forEach(function (f) { if (p[f] === undefined && s[f] !== undefined) p[f] = s[f]; });
      return p;
    }
    if (k.indexOf('ink:') === 0) {
      var ck = 'copy:' + k.slice(4, k.lastIndexOf(':'));
      if ((s.length || 0) > (p && p.length || 0) || (obj(db[ck]) && obj(ls[ck]) && stamp(db[ck]) > stamp(ls[ck]))) return undefined;
    }
    if (k.indexOf('sys:cleared:') === 0 && obj(s) && obj(p) && s.at > p.at) return undefined;
    return p;
  }
  function mergeLsIntoIdb() {
    if (!lsAvailable()) return;
    var ls = loadAllLs(), keys = Object.keys(ls), was = {};
    if (!keys.length) return;
    Object.keys(mem).forEach(function (k) { was[k] = mem[k]; });
    keys.forEach(function (k) { var v = parked(k, ls, was); if (v !== undefined) { mem[k] = v; persist(k, v, false); } });
    Store.idle().then(function () {
      if (idbBad) return;
      keys.sort(function (a, b) { return /^sys:(blind|sighted)$/.test(a) - /^sys:(blind|sighted)$/.test(b); });       // the two marks go last
      keys.forEach(function (k) { try { localStorage.removeItem(LSP + k); } catch (e) { /* ignore */ } });
    });
  }

  var Store = MX.Store = {
    init: async function () {
      try {
        db = await open();
        mem = await loadAllIdb();
        mode = 'idb';
        try { db.onclose = function () { idbBad = true; }; db.onversionchange = function () { idbBad = true; db.close(); }; } catch (x) { /* ignore */ }
        try { mergeLsIntoIdb(); } catch (x) { MX.err(x); }
      } catch (e) {
        MX.err(e);
        db = null;
        if (lsAvailable()) { mode = 'ls'; mem = loadAllLs(); } else { mode = 'mem'; mem = {}; }
      }
      return mode;
    },
    mode: function () { return mode; },
    writeErrors: function () { return errCount; },
    get: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : undefined; },
    // o = {keep: [fields of the stored record to hold on to when v has none], done: function (ok)}
    set: function (k, v, o) { mem[k] = v; persist(k, v, false, o && o.keep, o && o.done); },
    del: function (k) { delete mem[k]; persist(k, null, true); },
    keys: function (prefix) { return Object.keys(mem).filter(function (k) { return k.indexOf(prefix || '') === 0; }); },
    idle: function () { return new Promise(function (res) { if (pending === 0) res(); else waiters.push(res); }); },
    // Keys under LOCAL_ONLY (downloaded library data, update bookkeeping) are not part of a backup and survive an import.
    exportAll: function () { var o = {}; Object.keys(mem).forEach(function (k) { if (!LOCAL_ONLY.test(k)) o[k] = mem[k]; }); return o; },
    // about how many bytes the user's data takes (the JSON of every backed-up entry; what a backup holds before compression)
    sizeEstimate: function () {
      var n = 0;
      Object.keys(mem).forEach(function (k) { if (LOCAL_ONLY.test(k)) return; try { n += k.length + JSON.stringify(mem[k]).length; } catch (e) { /* ignore */ } });
      return n;
    },
    clearAll: function () { Object.keys(mem).slice().forEach(function (k) { if (!LOCAL_ONLY.test(k)) Store.del(k); }); },
    importAll: function (entries) {
      Store.clearAll();
      Object.keys(entries).forEach(function (k) { Store.set(k, entries[k]); });
    }
  };
})();
