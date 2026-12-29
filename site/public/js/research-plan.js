/* THE PRINTABLE RESEARCH PLAN, the arithmetic. David: «a real researcher wanting a checklist, a proper plan, printable, take with you on your journey ...
 * a clear and concise journey of records, pinpointing the exact actions to be taken for the families they are researching.»
 *
 * This file only works out WHAT the plan says, so it can be tested in Node; research-plan-view.js draws it. It takes what /my-research/ has already
 * worked out (the to-do list, the synopsis, the place files it fetched) plus three small Atlas files (the regions' rulers by year, the flag of each
 * country by year, the surname families), and returns:
 *
 *   names    the families being read, A to Z
 *   stops    one per place with books to open: nearest in years to a find first, then the place with more books, then by name. Each stop carries
 *            its books in the order to open them, who ruled the place over those years (with the flag of the day), the spellings to look for,
 *            neighbouring places held in this research, the churches and graveyards to visit and the register office that keeps the state books
 *   letters  what to send, what to chase, and what could not be reached
 *   totals   the figures on the cover
 *
 * ONLY WHAT WAS RECORDED. A spelling is offered only when the Atlas catalogue calls it same, attested or a rule; a lead is never offered as a spelling.
 * A neighbour is a place this research already holds a file for, never a guess. «Nothing found» is never said of a place: it says only what is kept
 * there and which books have no mark yet. No person is named: a family is a surname, a place is a place. */
(function (root) {
  "use strict";

  var KINDS = /\s(?=(?:Births|Baptisms|Marriages|Deaths|Burials)\b)/;
  var NEIGHBOUR_KM = 30, MAX_BOOKS = 4, MAX_NEIGHBOURS = 4, MAX_CHURCHES = 3, MAX_GRAVES = 2, CLOSE_KM = 4, TOP_LETTERS = 8, TODAY = 2026;

  function fold(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ""); }
  function hav(lat1, lat2, lon1, lon2) {
    var R = 6371, r = Math.PI / 180, dl = (lon2 - lon1) * r, dp = (lat2 - lat1) * r;
    var x = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function short(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1).replace(/[,;(\s]+\S*$/, "") + "\u2026" : s; }
  /* «Senj (Senj)» is Senj; «Bribir (Skradin)» stays, or two different places called Bribir read as one */
  function cleanName(n) { n = String(n || ""); return n.replace(/\s*\(([^)]+)\)\s*$/, function (m, x) { return fold(x) === fold(n.replace(/\s*\([^)]+\)\s*$/, "")) ? "" : m; }); }
  /* one catalogue title can bundle several kinds («Baptisms 1850-1900 Marriages 1850-1900»): the first is the book, the rest are what else it holds */
  function titleOf(t) {
    var parts = String(t || "").split(KINDS), own = parts[0].split(" ")[0].toLowerCase();
    var also = parts.slice(1).map(function (x) { return x.split(" ")[0].toLowerCase(); }).filter(function (k) { return k !== own; });
    var seen = {}, uniq = also.filter(function (k) { return seen[k] ? false : (seen[k] = 1); });
    return { main: parts[0], also: uniq.length ? "Also holds " + uniq.join(", ") : "" };
  }

  /* who ruled the place over the years of its books, each with the flag of its day; «today» is the flag now */
  function eraStrip(file, y0, y1, regions, flagMap) {
    var cc = file.country, reg = null, i;
    for (i = 0; i < (regions || []).length; i++) if (regions[i].id === file.region) { reg = regions[i]; break; }
    var fl = (flagMap && flagMap.f && flagMap.f[cc]) || [];
    function flagAt(y) { var c = fl.filter(function (r) { return r[0] <= y && y <= (r[1] == null ? 9999 : r[1]); }).sort(function (a, b) { return b[0] - a[0]; }); return c.length ? c[0][2] : null; }
    var eras = reg ? (reg.eras || []).filter(function (e) { return e.to > y0 && e.from < y1; }) : [];
    var rows = eras.map(function (e) {
      var from = Math.max(e.from, y0), to = Math.min(e.to, y1);
      return { from: from, to: to, polity: short(String(e.polity || "").split(";")[0].replace(/\s*\([^)]*\)/g, ""), 44), img: flagAt(Math.floor((from + to) / 2)) };
    });
    return { from: y0, to: y1, rows: rows, today: flagAt(TODAY) };
  }

  /* the family's own spellings, from the Atlas catalogue: only same, attested and rule forms, never a lead */
  function spellings(foundNames, famRows) {
    var out = {}, order = [];
    function put(f) { var k = fold(f); if (k && !out[k]) { out[k] = f; order.push(k); } }
    (foundNames || []).forEach(function (nm) {
      put(nm);
      (famRows || []).forEach(function (r) {
        var forms = r.forms || [];
        if (!forms.some(function (f) { return /^(same|attested|rule)$/.test(f[1]) && fold(f[0]) === fold(nm); })) return;
        forms.filter(function (f) { return /^(same|attested|rule)$/.test(f[1]); }).slice(0, 8).forEach(function (f) { put(f[0]); });
      });
    });
    return order.map(function (k) { return out[k]; }).slice(0, 6);
  }

  function build(ctx) {
    ctx = ctx || {};
    var todo = ctx.todo || { near: { books: [], big: [] }, send: [], wait: [], blocked: [] }, syn = ctx.syn || { places: [] };
    var files = ctx.files || {}, lines = ctx.lines || [], regions = ctx.regions || [], flagMap = ctx.flagMap || { f: {} }, famRows = ctx.famRows || [];
    var nameOf = {}; lines.forEach(function (l) { nameOf[l.slug] = l.name; });
    var names = (ctx.slugs && ctx.slugs.length ? ctx.slugs : lines.map(function (l) { return l.slug; })).map(function (s) { return nameOf[s] || s; })
      .sort(function (a, b) { return a.localeCompare(b); });

    var byPid = {};
    ((todo.near && todo.near.books) || []).forEach(function (b) { if (files[b.pid]) (byPid[b.pid] = byPid[b.pid] || []).push(b); });
    var stops = Object.keys(byPid).map(function (pid) {
      var f = files[pid], books = byPid[pid].slice().sort(function (a, b) { return (a.gap - b.gap) || (a.from - b.from); });
      var sp = null; (syn.places || []).forEach(function (p) { if (p.pid === pid) sp = p; });
      var found = {}; ((sp && sp.rows) || []).forEach(function (r) { Object.keys(r.lines || {}).forEach(function (s) { var st = r.lines[s].state; if (st === "found" || st === "exhausted") found[s] = 1; }); });
      var foundSlugs = Object.keys(found), foundNames = foundSlugs.map(function (s) { return nameOf[s] || s; });
      /* the strip covers the years of the books SHOWN on the sheet, not every book the place holds */
      var shown = books.slice(0, MAX_BOOKS);
      var y0 = Math.min.apply(null, shown.map(function (b) { return b.from; })), y1 = Math.max.apply(null, shown.map(function (b) { return b.to; }));
      var held = (f.held_by || [])[0] || null;
      /* the archives that kept this region's books, by the Atlas's provider ids: how the view picks the one state archive that serves the place */
      var prov = {}, reg = null; regions.forEach(function (r) { if (r.id === f.region) reg = r; });
      ((reg && reg.eras) || []).forEach(function (e) { (e.filedUnder || []).forEach(function (x) { prov[String(x)] = 1; }); });
      return {
        pid: pid, name: cleanName(f.name) || f.name || pid, country: f.country || "", lat: f.lat, lon: f.lon, gap: books[0].gap,
        district: (f.admin && f.admin.adm2) || "", providers: Object.keys(prov).sort(),
        found: foundNames.sort(function (a, b) { return a.localeCompare(b); }),
        books: shown.map(function (b) {
          var t = titleOf(b.t), ft = b.find ? titleOf(b.find.title).main : "";
          return { wp: b.wp, title: t.main, also: t.also, from: b.from, to: b.to, gap: b.gap,
            why: !ft ? "" : b.gap === 0 ? "Same years as " + ft + ", where you found something." : b.gap + " years from " + ft + ", where you found something." };
        }),
        moreBooks: Math.max(0, books.length - MAX_BOOKS),
        eras: eraStrip(f, y0, y1, regions, flagMap),
        spellings: spellings(foundNames, famRows),
        churches: (f.parishes || []).slice().sort(function (a, b) { return a.km - b.km; }).slice(0, MAX_CHURCHES).map(function (c) { return { name: c.n, km: c.km, y: c.y, x: c.x }; }),
        graves: (f.graves || []).slice().sort(function (a, b) { return a.km - b.km; }).slice(0, MAX_GRAVES).map(function (g) { return { name: g.n, km: g.km, y: g.y, x: g.x }; }),
        nearbyChurches: (f.parishes || []).filter(function (c) { return c.km <= CLOSE_KM; }).slice(0, 8),
        nearbyGraves: (f.graves || []).filter(function (c) { return c.km <= CLOSE_KM; }).slice(0, 8),
        held: held ? { office: held.office, what: held.what || "" } : null
      };
    }).sort(function (a, b) { return (a.gap - b.gap) || (b.books.length - a.books.length) || a.name.localeCompare(b.name); });
    stops.forEach(function (s, i) { s.n = i + 1; });

    /* neighbours: places this research already holds a file for, within reach; never a guess */
    var pool = Object.keys(files).filter(function (p) { return typeof files[p].lat === "number"; });
    stops.forEach(function (s) {
      s.neighbours = pool.filter(function (p) { return p !== s.pid; }).map(function (p) { return { pid: p, name: cleanName(files[p].name) || p, km: hav(s.lat, files[p].lat, s.lon, files[p].lon) }; })
        .filter(function (o) { return o.km <= NEIGHBOUR_KM; }).sort(function (a, b) { return a.km - b.km; }).slice(0, MAX_NEIGHBOURS)
        .map(function (o) { return { pid: o.pid, name: o.name, km: Math.max(1, Math.round(o.km)) }; });
    });

    var send = todo.send || [];
    return {
      names: names, stops: stops,
      letters: { send: send.slice(0, TOP_LETTERS), moreSend: Math.max(0, send.length - TOP_LETTERS), wait: todo.wait || [], blocked: todo.blocked || [] },
      totals: { stops: stops.length, books: ((todo.near && todo.near.books) || []).length, send: send.length, wait: (todo.wait || []).length,
        blocked: (todo.blocked || []).length, big: (todo.near && todo.near.big) || [] }
    };
  }

  /* a small map of a stop: the town, its churches and graveyards, as plain numbers the view turns into drawing (no map tiles: it must print) */
  function miniMap(stop, w, h) {
    var pts = [{ y: stop.lat, x: stop.lon, k: "t" }].concat(stop.nearbyChurches.map(function (c) { return { y: c.y, x: c.x, k: "c", n: c.n }; }))
      .concat(stop.nearbyGraves.map(function (c) { return { y: c.y, x: c.x, k: "g", n: c.n }; })).filter(function (p) { return typeof p.y === "number" && typeof p.x === "number"; });
    var cl = Math.cos(stop.lat * Math.PI / 180), pad = 0.0035;
    var ys = pts.map(function (p) { return p.y; }), xs = pts.map(function (p) { return p.x * cl; });
    var y0 = Math.min.apply(null, ys) - pad, y1 = Math.max.apply(null, ys) + pad, x0 = Math.min.apply(null, xs) - pad, x1 = Math.max.apply(null, xs) + pad;
    var sc = Math.min((w - 20) / (x1 - x0), (h - 20) / (y1 - y0)), kmPerPx = 111.2 / sc, bar = Math.max(0.5, Math.round(kmPerPx * 60 * 2) / 2);
    return {
      w: w, h: h, bar: bar, barPx: bar / kmPerPx,
      points: pts.map(function (p) {
        return { k: p.k, n: p.n || "", x: 10 + ((p.x * cl - x0) * sc) + (((w - 20) - (x1 - x0) * sc) / 2), y: h - 10 - ((p.y - y0) * sc) - (((h - 20) - (y1 - y0) * sc) / 2) };
      })
    };
  }

  var api = { build: build, miniMap: miniMap, eraStrip: eraStrip, spellings: spellings, titleOf: titleOf, cleanName: cleanName, fold: fold, hav: hav };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.raPlan = api;
})(typeof window !== "undefined" ? window : globalThis);
