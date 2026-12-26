/* THE PLACE CARD: what the story's "Key places" pane says about ONE place, worked out from what the Atlas already holds, so a reader can act on it.
 *
 * David (26 Dec 2026), looking at «Župni ured Uznesenja Blažene Djevice Marije, Senj 0.1 km» under Senj: «why would we show that? Would it not be worth
 * showing mini cards for the place: the churches, the graveyards, the records for the place, the records for the country, etc? Something user excellence,
 * and simple, but thorough and complete. With the feel of full immersion in helping me solve my problem.»
 *
 * The pane used to print the place and, under it, the one listed source nearest its middle, bare: a name and a distance, with no word on what it is or why to
 * go. This is the arithmetic for a card instead (the drawing is in story-drawer.js), kept free of the page so it is tested in Node (test/place-card.test.js):
 *   records   the FamilySearch books and the other collections the Atlas lists for the place, with the years and the kinds of act,
 *   churches  the churches the Atlas knows near it, nearest first,
 *   graveyards the graveyards mapped near it,
 *   ask       where to ask: the church office in the town (it keeps the parish's own registers) and the nearest archive that serves the place,
 *   country   how many sources the Atlas lists for the country, and its page.
 * ONLY WHAT THE ATLAS HOLDS: «none listed» is the Atlas's list, not a statement about the ground. Nothing about a person is read or written.
 */
(function (root) {
  "use strict";
  var KIND_WORD = { b: "births", m: "marriages", d: "deaths", i: "an index" };
  var KIND_ORDER = ["b", "m", "d", "i"];
  var ARCHIVE = { "regional-archive": "Archive", "national-archive": "Archive" };

  function num(v) { return typeof v === "number" && isFinite(v); }
  function round1(km) { return Math.round(km * 10) / 10; }
  /* the first sentence, cut at a word, so «what the source is» fits a card */
  function gist(text, max) {
    var t = String(text || "").replace(/\s+/g, " ").trim(), m = /^(.*?[.!?])(\s|$)/.exec(t), s = m ? m[1] : t;
    if (s.length <= max) return s;
    var cut = s.slice(0, max - 1), sp = cut.lastIndexOf(" ");
    return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:\s]+$/, "") + "\u2026";
  }
  function nearest(a, b) { return (a.km == null ? 1e9 : a.km) - (b.km == null ? 1e9 : b.km) || String(a.name).localeCompare(String(b.name)); }

  /* info: the story's place object (info.p is the place file, info.cols its collections, info.provs the sources listed for its country); hav(lat1, lon1, lat2, lon2) is km */
  function facts(info, hav) {
    info = info || {};
    var p = info.p || {}, cols = info.cols || [], out = { name: info.name || "", href: info.href || "", cc: info.cc || "", country: info.countryName || "" };

    /* ---- records ---- */
    var fs = cols.filter(function (c) { return c.provider === "familysearch"; }), other = cols.filter(function (c) { return c.provider !== "familysearch"; });
    var years = [], kinds = {};
    cols.forEach(function (c) { if (num(c.from)) years.push(c.from); if (num(c.to)) years.push(c.to); (c.kinds || []).forEach(function (k) { kinds[k] = 1; }); });
    var srcs = {}; other.forEach(function (c) { if (c.provider) srcs[c.provider] = 1; });
    out.records = {
      books: fs.length, others: other.length, sources: Object.keys(srcs).length,
      from: years.length ? Math.min.apply(null, years) : null, to: years.length ? Math.max.apply(null, years) : null,
      kinds: KIND_ORDER.filter(function (k) { return kinds[k]; }).map(function (k) { return KIND_WORD[k]; }),
    };

    /* ---- churches and graveyards (the place file's own lists: Wikidata churches with distance, OpenStreetMap graveyards) ---- */
    /* each carries its position (y = latitude, x = longitude in the place file) so a click can show it on the map; the Wikidata id or the OpenStreetMap object lets the reader check it */
    var ch = (p.parishes || []).filter(function (c) { return c && c.n; }).map(function (c) { return { name: String(c.n), km: num(c.km) ? c.km : null, lat: num(c.y) ? c.y : null, lon: num(c.x) ? c.x : null, ref: /^Q\d+$/.test(c.q || "") ? "https://www.wikidata.org/wiki/" + c.q : "", refName: "Wikidata" }; }).sort(nearest);
    out.churches = { n: ch.length, shown: ch.slice(0, 2), rest: ch.slice(2) };
    var gr = (p.graves || []).filter(Boolean).map(function (g) { return { name: g.n ? String(g.n) : "", km: num(g.km) ? g.km : null, lat: num(g.y) ? g.y : null, lon: num(g.x) ? g.x : null, ref: /^[wnr]\d+$/.test(g.id || "") ? "https://www.openstreetmap.org/" + ({ w: "way", n: "node", r: "relation" })[String(g.id).charAt(0)] + "/" + String(g.id).slice(1) : "", refName: "OpenStreetMap" }; });
    var named = gr.filter(function (g) { return g.name; }).sort(nearest);
    out.graveyards = { n: gr.length, named: named.slice(0, 2), unnamed: gr.length - named.length, within: gr.reduce(function (m, g) { return g.km != null && g.km > m ? g.km : m; }, 0), all: gr.slice().sort(nearest) };

    /* ---- where to ask: the sources with a position, nearest first (the story already limited them to ones that serve the country and the place) ---- */
    var near = [];
    if (num(info.lat) && num(info.lon) && typeof hav === "function") {
      (info.provs || []).forEach(function (s) {
        if (!s || !s.at || !num(s.at.lat) || !num(s.at.lon)) return;
        var km = hav(info.lat, info.lon, s.at.lat, s.at.lon);
        if (km <= 150) near.push({ name: s.name, url: s.url || "", kind: s.kind, km: round1(km), what: gist(s.what, 110) });
      });
      near.sort(nearest);
    }
    var office = near.filter(function (s) { return s.kind === "diocesan" && s.km <= 3; })[0] || null;
    var archive = near.filter(function (s) { return ARCHIVE[s.kind] && s !== office; })[0] || null;
    out.ask = [];
    if (office) out.ask.push({ role: "Parish office", note: "It keeps the parish's own registers: write to it, or ask at the door.", name: office.name, url: office.url, km: office.km, what: office.what });
    if (archive) out.ask.push({ role: ARCHIVE[archive.kind], note: "", name: archive.name, url: archive.url, km: archive.km, what: archive.what });

    /* ---- the country ---- */
    out.sources = (info.provs || []).length;
    return out;
  }

  /* THE FLAGS ON A PLACE'S CARD (David, 26 Dec 2026: «show a flag of the now flag and then flag for each relevant group and date from the atlas»). First the flag the country flies today;
     then one for each era of the place that holds somebody's date (born 1926 in Senj: the Kingdom of Serbs, Croats and Slovenes), with the era's name, its years and who it is
     for. A date whose flag is today's flag adds nothing (today's already says it), and a person with no date adds nothing: nobody is put under a flag nobody told. `S` is the atlas
     summary (flagAt, eraAt); `dated` is [{name, year}], year may be null. */
  function flags(info, dated, S) {
    if (!info || !info.flagRows || !info.flagRows.length || !S) return [];
    var now = S.flagAt(info.flagRows, null);
    if (!now) return [];
    var out = [{ kind: "now", flag: now, label: "Now", span: info.countryName || "", who: [], from: null }], by = Object.create(null), rows = info.flagRows;
    (dated || []).forEach(function (d) {
      if (!d || d.year == null || !isFinite(d.year)) return;
      var fl = S.flagAt(rows, d.year); if (!fl || fl === now) return;
      var ix = S.eraAt(info.eras || [], d.year), e = ix > -1 ? info.eras[ix] : null, key = fl + "|" + ix, g = by[key];
      if (!g) {
        var fr = rows.filter(function (r) { return d.year >= r[0] && (r[1] == null || d.year < r[1]); }).sort(function (a, b) { return b[0] - a[0]; })[0];
        g = by[key] = { kind: "then", flag: fl, label: e && e.polity ? e.polity : "Flag of the time", span: e ? e.from + "\u2013" + (e.to >= 2026 ? "now" : e.to) : "", who: [], from: fr ? fr[0] : d.year };
        out.push(g);
      }
      var w = (d.name ? d.name + ", " : "") + d.year; if (g.who.indexOf(w) < 0) g.who.push(w);
    });
    var then = out.slice(1).sort(function (a, b) { return a.from - b.from; });
    return [out[0]].concat(then);
  }

  var api = { facts: facts, gist: gist, flags: flags, KIND_WORD: KIND_WORD };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.raPlaceCard = api;
})(typeof window !== "undefined" ? window : globalThis);
