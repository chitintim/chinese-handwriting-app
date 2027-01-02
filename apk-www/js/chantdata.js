(function () {
  'use strict';
  // What is chanted (docs/CHANT.md 1): a library sutra, a chant-only text (library/chant/texts/), a piece of rites.json or a 法會 (services.json), turned into one list of
  // segments the reader lays out. `ref` blocks are resolved here, from where the text and its readings already are.
  // A segment: {h: {trad, simp}, sec, page, step, times} a heading | {role: 'all'|'lead'|'cue', body, rd, x, para, step} | {plain: item, x, para, step} (the name comes from 迴向給)
  // | {ded: true, step} (the 迴向給 line after a 迴向偈) | {name, minutes, sec, step} (念佛 by the clock).
  var MX = window.MX, Lib = MX.Library;
  var D = MX.ChantData = {};

  function cjkLen(s) { return Array.from(s || '').filter(MX.Closing.isCJK).length; }
  function copy(o, patch) {
    var r = {};
    Object.keys(o).forEach(function (k) { r[k] = o[k]; });
    Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
    return r;
  }
  function itemSeg(it, times) {
    if (it.noname) return { plain: it, x: times, para: true };
    return { role: 'all', body: it.body, rd: { py: it.py, jy: it.jy, hard: it.hard }, x: times, para: true };
  }
  // {kind: 'item'|'own'|'lib', id, sec}
  D.parseRef = function (ref) {
    var s = String(ref || ''), m;
    if (s.indexOf('item:') === 0) return { kind: 'item', id: s.slice(5), sec: '' };
    m = /^(?:text:)?([^/]+)(?:\/(.+))?$/.exec(s);
    if (!m) return null;
    return { kind: Lib.chantOwn[m[1]] ? 'own' : 'lib', id: m[1], sec: m[2] || '' };
  };
  // the readings of each all / lead block: the section's arrays cut in block order
  function blockReadings(sec) {
    var py = String(sec.py || '').split(/\s+/), jy = String(sec.jy || '').split(/\s+/), at = 0, hard = sec.hard || [];
    return function (n) {
      var from = at, r = {
        py: py.slice(from, from + n), jy: jy.slice(from, from + n),
        hard: hard.filter(function (i) { return i >= from && i < from + n; }).map(function (i) { return i - from; })
      };
      at += n;
      return r;
    };
  }
  // the segments of one section of a chant-only text
  function ownSection(sec, rites, stack) {
    var take = blockReadings(sec);
    var jobs = (sec.blocks || []).map(function (b) {
      if (b.ref) {
        var t = b.times || 0;
        return ref(b.ref, rites, stack).then(function (r) {
          var times = t || r.times;
          return [{ h: r.title, times: times, word: true }].concat(flatten(r, times));
        });
      }
      if (b.name) return Promise.resolve([nameSeg(rites, b.name, b.minutes)]);
      var role = b.role || 'all', times = b.times || 1;
      if (role === 'cue') return Promise.resolve([{ role: 'cue', body: b.body }]);
      var seg = { role: role, body: b.body, rd: take(cjkLen(b.body.trad)), x: times, para: true };
      return Promise.resolve(times > 1 ? [{ h: { trad: '', simp: '' }, times: times, word: true, cue: true }, seg] : [seg]);
    });
    return Promise.all(jobs).then(function (lists) { return [].concat.apply([], lists.map(function (l) { return l.filter(Boolean); })); });
  }
  function nameSeg(rites, id, minutes) {
    var n = rites && (rites.names || []).filter(function (x) { return x.id === id; })[0];
    return n ? { name: n, minutes: minutes } : null;
  }
  // -> Promise of {title, times, sections: [{id, title, segs}]}; a missing or circular ref rejects (the build fails on both already)
  function ref(spec, rites, stack) {
    var p = D.parseRef(spec);
    if (!p) return Promise.reject(new Error('bad ref ' + spec));
    var key = p.kind + ':' + p.id + (p.sec ? '/' + p.sec : '');
    if (stack.indexOf(key) >= 0 || stack.indexOf(p.kind + ':' + p.id) >= 0) return Promise.reject(new Error('circular ref ' + spec));
    var next = stack.concat([key]);
    function pick(list) {
      if (!p.sec) return list;
      var one = list.filter(function (s) { return s.id === p.sec; });
      if (!one.length) throw new Error('no section ' + spec);
      return one;
    }
    if (p.kind === 'item') {
      var it = rites && rites.items && rites.items[p.id];
      if (!it) return Promise.reject(new Error('no item ' + spec));
      return Promise.resolve({ title: it.title, times: it.times || 1, sections: [{ id: 'main', title: it.title, segs: [itemSeg(it, it.times || 1)] }] });
    }
    if (p.kind === 'own') {
      return Lib.getChantText(p.id).then(function (t) {
        var secs = pick(t.sections);
        return Promise.all(secs.map(function (s) {
          return ownSection(s, rites, next).then(function (segs) { return { id: s.id, title: s.title, segs: segs }; });
        })).then(function (sections) { return { title: p.sec ? sections[0].title : t.title, times: 1, kind: t.kind, sections: sections }; });
      });
    }
    return Promise.all([Lib.getText(p.id), Lib.getChant(p.id).catch(function (e) { MX.err(e); return null; })]).then(function (r) {
      var sections = pick(r[0].sections).map(function (s) {
        var c = r[1] && r[1].sections && r[1].sections[s.id];
        return { id: s.id, title: s.title, segs: [{ role: 'all', body: s.body, rd: c || null, x: 1, para: true }] };
      });
      return { title: p.sec ? sections[0].title : r[0].title, times: 1, lib: r[0], sections: sections };
    });
  }
  // the segments of a resolved ref as one list, each section under its heading when there are several; `times` multiplies
  function flatten(r, times, secPrefix) {
    var out = [], multi = r.sections.length > 1, single = r.sections.length === 1 && r.times > 1;
    r.sections.forEach(function (s) {
      if (multi) out.push({ h: s.title, sec: secPrefix ? secPrefix + s.id : undefined, sub: true });
      s.segs.forEach(function (g) {
        out.push(times > 1 && g.x && !single ? copy(g, { x: g.x * times }) : (single && g.x ? copy(g, { x: times }) : g));
      });
    });
    return out;
  }

  // ------------------------------------------------------------------ documents
  // {id, kind, title, lib (the library text, else null), sections: [{id, title, depth}] (目錄), segs, withTitle, def (前後加誦 by default, 迴向給 at the end), steps: null | [{title, times, tally}]}
  function library(id, rites) {
    return Promise.all([Lib.getText(id), Lib.getChant(id).catch(function (e) { MX.err(e); return null; })]).then(function (r) {
      var text = r[0], chant = r[1], multi = text.sections.length > 1, segs = [], toc = [];
      text.sections.forEach(function (s) {
        if (multi) segs.push({ h: s.title, sec: s.id });
        toc.push({ id: s.id, title: s.title, depth: 0 });
        segs.push({ role: 'all', body: s.body, rd: (chant && chant.sections && chant.sections[s.id]) || null, x: 1, sec: multi ? undefined : s.id });
      });
      return { id: id, kind: 'sutra', title: text.title, lib: text, sections: toc, segs: segs, withTitle: !multi, def: true, steps: null, rites: rites };
    });
  }
  function own(id, rites) {
    return Lib.getChantText(id).then(function (t) {
      return ref('text:' + id, rites, []).then(function (r) {
        var multi = r.sections.length > 1, segs = [], toc = [];
        r.sections.forEach(function (s) {
          if (multi) segs.push({ h: s.title, sec: s.id });
          else segs.push({ sec: s.id, mark: true });
          toc.push({ id: s.id, title: s.title, depth: 0 });
          segs = segs.concat(s.segs);
        });
        return { id: id, kind: t.kind, title: t.title, lib: null, sections: toc, segs: segs, withTitle: !multi, def: t.kind === 'sutra', steps: null, rites: rites };
      });
    });
  }
  function item(id, rites) {
    return ref('item:' + id, rites, []).then(function (r) {
      var segs = (r.times > 1 ? [{ h: r.title, times: r.times, word: true }] : []).concat(r.sections[0].segs);
      return { id: 'item:' + id, kind: 'item', title: r.title, lib: null, sections: [{ id: 'main', title: r.title, depth: 0 }], segs: segs, withTitle: false, def: false, steps: null, rites: rites };
    });
  }
  function service(id, rites) {
    return Lib.getServices().then(function (list) {
      var sv = list.filter(function (s) { return s.id === id; })[0];
      if (!sv) throw new Error('unknown service ' + id);
      return Promise.all(sv.steps.map(function (st) {
        return st.name ? Promise.resolve(null) : ref(st.ref, rites, []);
      })).then(function (res) {
        var segs = [], toc = [], steps = [];
        sv.steps.forEach(function (st, k) {
          var sid = 's' + (k + 1), r = res[k], times = st.times || (r ? r.times : 1), part = [], p = r ? D.parseRef(st.ref) : null;
          toc.push({ id: sid, title: st.title, depth: 0 });
          part.push({ h: st.title, times: times, word: true, page: true, sec: sid });
          if (!r) {
            var n = nameSeg(rites, st.name, st.minutes);
            if (n) part.push(n);
          } else {
            if (r.sections.length > 1) r.sections.forEach(function (s) { toc.push({ id: sid + ':' + s.id, title: s.title, depth: 1 }); });
            part = part.concat(flatten(r, times, sid + ':'));
            if (st.ref === 'item:huixiang') part.push({ ded: true });
          }
          part.forEach(function (g) { segs.push(copy(g, { step: k })); });
          steps.push({ title: st.title, times: times, tally: p && p.kind !== 'item' && !p.sec ? p.id : null });
        });
        return { id: 'service:' + id, kind: 'service', title: sv.title, lib: null, sections: toc, segs: segs, withTitle: false, def: false, steps: steps, rites: rites };
      });
    });
  }
  D.exists = function (id) {
    if (id.indexOf('item:') === 0) return Lib.chantRites;
    if (id.indexOf('service:') === 0) return Lib.chantServices;
    return !!(Lib.entry(id) || Lib.chantOwn[id]);
  };
  // A library text opens without what only adds to it (the readings, 前後加誦), marked `partial`; everything else needs rites.json.
  D.load = function (id) {
    var lib = id.indexOf('item:') !== 0 && id.indexOf('service:') !== 0 && !Lib.chantOwn[id], partial = false;
    function lack(e) { MX.err(e); partial = true; return null; }
    return (lib ? Lib.getRites().catch(lack) : Lib.getRites()).then(function (rites) {
      if (id.indexOf('item:') === 0) return item(id.slice(5), rites);
      if (id.indexOf('service:') === 0) return service(id.slice(8), rites);
      if (Lib.chantOwn[id]) return own(id, rites);
      return Lib.getChant(id).catch(lack).then(function () { return library(id, rites); }).then(function (doc) { doc.partial = partial; return doc; });
    });
  };
})();
