/* ONE BOX, EVERY KIND OF ANSWER — the matcher behind the header search (sources-pop.js). Countries with their flags, places, surnames and given names, flag histories,
 * eras and hubs. Sources are matched by sources-search.js, as before.
 *
 * Ranked in tiers, as the find box on /places/ is: the name exactly, then names that begin with it, then names with a word beginning with it, then names merely containing
 * it. A row found through something beside its own name (another spelling, a form in another language, the country it belongs to) comes after all of those.
 *
 * Classic script with a module.exports fallback, so the header and the tests share one file. Nothing is fetched here: the caller hands in the data. */
(function (root) {
  "use strict";

  var XL = { "đ": "d", "ł": "l", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i" };
  function fold(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/[đłøßæœı]/g, function (c) { return XL[c]; })
      .normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  }
  function tier(name, k) {
    var f = fold(name);
    if (!k) return 99;
    if (f === k) return 0;
    if (f.indexOf(k) === 0) return 1;
    if ((" " + f.replace(/[-–—(),.\/]+/g, " ")).indexOf(" " + k) > -1) return 2;
    return f.indexOf(k) > -1 ? 3 : 99;
  }
  function order(a, b) {
    if (a.t !== b.t) return a.t - b.t;
    if (b.w !== a.w) return (b.w || 0) - (a.w || 0);
    if (a.n.length !== b.n.length) return a.n.length - b.n.length;
    return a.n.localeCompare(b.n);
  }
  function many(n, one, more) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " " + (n === 1 ? one : more || one + "s"); }

  /* Words people type for a country the atlas files under another name. */
  var SAYS = { usa: "US", america: "US", "united states": "US", uk: "GB", britain: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB",
    holland: "NL", czechia: "CZ", "czech republic": "CZ", burma: "MM", "ivory coast": "CI", "bosnia and herzegovina": "BA", bosnia: "BA" };

  /* data: the built search-atlas.json */
  function prepare(data) {
    var flags = (data.flags || []).map(function (f) { return { n: f[0], href: f[1], svg: f[2] }; });
    return {
      flags: flags,
      countries: (data.countries || []).map(function (c) { return { cc: c[0], n: c[1], places: c[2], volumes: c[3], page: !!c[4], flag: c[5] >= 0 ? flags[c[5]] : null, top: c[6] || [] }; }),
      hubs: (data.hubs || []).map(function (h) { return { n: h[0], href: h[1], what: h[2], ccs: h[3] || [] }; }),
      eras: (data.eras || []).map(function (e) { return { n: e[0], at: e[1] }; })
    };
  }
  /* the countries the words name outright or begin: what lets «croatia» find Croatia's eras and the hub it belongs to */
  function named(ix, k) {
    return ix.countries.filter(function (c) { return k.length >= 3 && (tier(c.n, k) <= 1 || SAYS[k] === c.cc); });
  }
  function rel(base, path) { return base + String(path || "").replace(/^\//, ""); }

  function countries(ix, k, base) {
    return ix.countries.map(function (c) {
      var t = SAYS[k] === c.cc ? 0 : tier(c.n, k);
      if (t === 99) return null;
      var links = [];
      if (c.flag) links.push(["Flags", rel(base, c.flag.href)]);
      if (c.page) links.push(["Sources", base + "country/" + c.cc.toLowerCase() + "/sources/"]);
      return { kind: "country", t: t, w: c.volumes + c.places, n: c.n, svg: c.flag ? c.flag.svg : "",
        meta: c.places ? many(c.places, "place") + (c.volumes ? " · " + many(c.volumes, "volume") : "") : "no places drawn yet",
        href: c.page ? base + "country/" + c.cc.toLowerCase() + "/" : base + "?q=" + encodeURIComponent(c.n), links: links };
    }).filter(Boolean).sort(order);
  }
  function flags(ix, k, base) {
    /* «usa» names the United States, whose flag page is not spelt that way */
    var mine = named(ix, k).map(function (c) { return c.flag; });
    return ix.flags.map(function (f) {
      var t = tier(f.n, k);
      if (t === 99 && mine.indexOf(f) > -1) t = 4;
      return t === 99 ? null : { kind: "flags", t: t, n: f.n, svg: f.svg, meta: "the flags flown there, in order", href: rel(base, f.href) };
    }).filter(Boolean).sort(order);
  }
  function hubs(ix, k, base) {
    var cc = named(ix, k).map(function (c) { return c.cc; });
    return ix.hubs.map(function (h) {
      var t = tier(h.n, k);
      if (t === 99 && h.ccs.some(function (c) { return cc.indexOf(c) > -1; })) t = 4;
      return t === 99 ? null : { kind: "hub", t: t, n: h.n, meta: h.what, href: rel(base, h.href) };
    }).filter(Boolean).sort(order);
  }
  function eras(ix, k, base) {
    var mine = named(ix, k).map(function (c) { return c.flag; }).filter(Boolean);
    var out = [];
    ix.eras.forEach(function (e) {
      var t = tier(e.n, k), here = e.at.filter(function (a) { return mine.indexOf(ix.flags[a[2]]) > -1; });
      /* the named country's own eras are one list, newest first, whether or not their names carry its name; only a polity typed in full goes above them */
      if (here.length && t !== 0) t = 0.5;
      if (t === 99) return;
      var a = here[0] || e.at[0], f = ix.flags[a[2]], others = {};
      e.at.forEach(function (x) { if (x[2] !== a[2]) others[x[2]] = 1; });
      var n = Object.keys(others).length;
      /* newest first puts the state that still flies its flag above anything that only began later */
      var from = /present/i.test(a[0]) ? 1e9 : a[1] == null ? -1e9 : a[1];
      out.push({ kind: "era", t: t, n: e.n, from: from, meta: (a[0] ? a[0] + " · " : "") + f.n + (n ? " and " + n + " more" : ""), href: rel(base, f.href) });
    });
    /* a country's own eras read newest first; a polity typed by name reads best match first */
    return out.sort(function (a, b) { return a.t !== b.t ? a.t - b.t : a.t === 0.5 ? b.from - a.from : order(a, b); });
  }
  /* the places with the most volumes in a country typed by name, as rows like index.json's */
  function countryPlaces(ix, k) {
    var out = [];
    named(ix, k).forEach(function (c) { c.top.forEach(function (p) { out.push({ i: p[0], n: p[1], v: p[2], cc: c.cc }); }); });
    return out;
  }
  /* top: index.json places [{i,n,cc,v,q}]; gaz: gazetteer shard rows [name, lat, lon, cc, aliases, folded forms]; names: {cc: country}; mine: countryPlaces(),
     which follow anything called by the words */
  function places(top, gaz, k, base, names, mine) {
    var out = [], seen = {};
    function add(p, t) {
      var id = fold(p.n) + "|" + p.cc;
      if (seen[id]) return;
      seen[id] = 1;
      out.push({ kind: "place", t: t, w: p.v || 0, n: p.n, meta: ((names || {})[p.cc] || p.cc || "") + (p.v ? " · " + many(p.v, "volume") : ""), href: base + "?at=" + encodeURIComponent(p.i) });
    }
    (top || []).forEach(function (p) {
      var t = tier(p.n, k);
      if (t === 99 && (p.q || "").indexOf(k) > -1) t = 4;
      if (t !== 99) add(p, t);
    });
    (mine || []).forEach(function (p) { add(p, 5); });
    (gaz || []).forEach(function (r) {
      var t = tier(r[0], k), via = "";
      if (t === 99 && (r[5] || "").indexOf(k) > -1) { t = 4; via = (r[4] || []).filter(function (a) { return fold(a).indexOf(k) > -1; })[0] || ""; }
      if (t === 99) return;
      var id = fold(r[0]) + "|" + r[3];
      if (seen[id]) return;
      seen[id] = 1;
      out.push({ kind: "place", t: t, w: 0, n: r[0], meta: ((names || {})[r[3]] || r[3] || "") + (via ? " · also written " + via : ""), href: base + "?q=" + encodeURIComponent(r[0]) });
    });
    return out.sort(order);
  }
  /* surnames: a surname shard [{n, pg, countries}]; given: given-names.json rows [{canon, id, forms, langs}] */
  function names(surnames, given, k, base) {
    var out = [];
    (given || []).forEach(function (g) {
      var t = tier(g.canon, k), via = "";
      if (t === 99) {
        Object.keys(g.langs || {}).some(function (l) {
          return (g.langs[l] || []).some(function (f) {
            if (f.status === "slip" || f.status === "not-same" || tier(f.form, k) > 1) return false;
            via = f.form; return true;
          });
        });
        if (via) t = fold(via) === k ? 1 : 4;
      }
      if (t === 99) return;
      out.push({ kind: "given name", t: t, w: g.forms || 0, n: g.canon, meta: (via ? "also written " + via + " · " : "") + many(g.forms || 0, "form"), href: base + "name/" + encodeURIComponent(g.id) + "/" });
    });
    (surnames || []).forEach(function (r) {
      var t = tier(r.n, k);
      if (t === 99) return;
      var c = (r.countries || []).length;
      var slug = fold(r.n).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      out.push({ kind: "surname", t: t, w: c, n: r.n, meta: c ? many(c, "country", "countries") : "", href: r.pg && slug ? base + "surname/" + slug + "/" : base + "?q=" + encodeURIComponent(r.n) });
    });
    return out.sort(order);
  }

  var api = { fold: fold, tier: tier, prepare: prepare, countries: countries, flags: flags, hubs: hubs, eras: eras, places: places, countryPlaces: countryPlaces, names: names };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AtlasSearch = api;
})(typeof window !== "undefined" ? window : this);
