/* THE MAIN PAGE'S SEARCH: the small pure decisions behind what a typed word is, kept apart from the map so a test can hold them.
   A country typed is the country; a year typed is a year; a word nothing matches is said to match nothing (and a real-looking place name is
   told it is a gap in the map, which is a different sentence); a given name gets its other forms; an old name says what it was the name of;
   a name that is both a tiny village abroad and a historic region is read as the region unless the story says otherwise.

   Classic script (the page loads it, and the tests evaluate it): window.raMainSearch.* . It touches no DOM and fetches nothing. */
(function (root) {
  "use strict";
  function fold(s) { return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đ]/g, "d").replace(/[łŁ]/g, "l").toLowerCase().trim(); }
  /* a place's name without its bracket: «Drežnik (Nova Gradiška)» is Drežnik */
  function bare(s) { return fold(s).replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim(); }

  /* «1905» or «1905-1910»: a year (or years) and nothing else. Only 1500 to 2026, the span the Year control covers. */
  function yearQuery(s) {
    var m = /^\s*(\d{4})\s*(?:[-\u2013\u2014]\s*(\d{4}))?\s*$/.exec(String(s || ""));
    if (!m) return null;
    var a = +m[1], b = m[2] ? +m[2] : a;
    if (b < a) { var x = a; a = b; b = x; }
    if (a < 1500 || b > 2026) return null;
    return [a, b];
  }

  /* The country a typed name IS: its whole name, case and accents aside. (A two-letter code is not taken: «de» and «it» are words.) */
  function countryNamed(term, list) {
    var t = fold(term);
    if (!t || !list) return null;
    for (var i = 0; i < list.length; i++) if (fold(list[i].n) === t) return list[i];
    return null;
  }

  /* The places named exactly what was typed come first; the rest keep the order they came in. */
  function exactFirst(items, term, nameOf) {
    var t = bare(term), hit = [], rest = [];
    (items || []).forEach(function (x) { (bare(nameOf ? nameOf(x) : x) === t ? hit : rest).push(x); });
    return hit.concat(rest);
  }

  /* the items whose name is exactly the typed one */
  function exactOnly(items, term, nameOf) {
    var t = bare(term);
    return (items || []).filter(function (x) { return bare(nameOf ? nameOf(x) : x) === t; });
  }

  /* Does a word that matched nothing LOOK like somebody's place name? Mashes of the keyboard and strings of one letter do not: four of one
     letter in a row, no vowel in a word of five letters or more, a run of six consonants, or a run along a keyboard row. Short vowelless names
     (Brno, Krk, Trst) and the long Polish ones (Pszczyna) pass. */
  function looksLikePlaceName(s) {
    var t = fold(s).replace(/[^a-z0-9 ]/g, "");
    if (!t || /\d/.test(t) && !/[a-z]/.test(t)) return false;
    var words = t.split(/\s+/).filter(Boolean);
    if (!words.length) return false;
    return words.every(function (w) {
      if (w.length < 2) return false;
      if (/(.)\1{3,}/.test(w)) return false;
      if (w.length >= 5 && !/[aeiouy]/.test(w)) return false;
      if (/[^aeiouy]{6,}/.test(w)) return false;
      if (/qwer|wert|asdf|sdfg|dfgh|zxcv|xcvb|hjkl|uiop/.test(w)) return false;
      return true;
    });
  }

  /* What a search that found nothing is: a year, a word that is not a name, or a name that may be a real place the map lacks. */
  function deadEnd(term) {
    var y = yearQuery(term);
    if (y) return { kind: "year", years: y };
    if (!looksLikePlaceName(term)) return { kind: "nothing" };
    return { kind: "place" };
  }

  /* A given name's other forms, a few of them, one per language in the order a researcher would try them. `row` is a row of given-names.json
     ({canon, langs:{key:[{form, shared, seen}]}}); the typed form and any repeats are left out. */
  var LANG_ORDER = ["latin", "croatian", "german", "italian", "venetian", "hungarian", "english"];
  function givenForms(row, typed, max) {
    var seen = {}, out = [], t = fold(typed);
    seen[t] = 1;
    var langs = (row && row.langs) || {};
    function take(L) {
      var fs = langs[L] || [];
      var own = fs.filter(function (x) { return !x.shared; });
      var pick = own.filter(function (x) { return x.seen > 0; })[0] || own[0] || fs[0];
      if (!pick) return;
      var k = fold(pick.form);
      if (seen[k]) {
        var alt = fs.filter(function (x) { return !seen[fold(x.form)] && x.status !== "lead"; })[0];
        if (!alt) return;
        pick = alt; k = fold(alt.form);
      }
      seen[k] = 1; out.push(pick.form);
    }
    LANG_ORDER.forEach(function (L) { if (out.length < (max || 6)) take(L); });
    if (row && row.canon && !seen[fold(row.canon)] && out.length < (max || 6)) { out.unshift(row.canon); }
    return out;
  }
  /* The index of a given-name catalogue: folded form -> row index, the canonical name first and the language forms after. */
  function givenIndex(cat) {
    var gi = {};
    if (!cat || !cat.rows) return gi;
    cat.rows.forEach(function (r, i) { var k = fold(r.canon); if (!(k in gi)) gi[k] = i; });
    cat.rows.forEach(function (r, i) {
      Object.keys(r.langs || {}).forEach(function (L) { (r.langs[L] || []).forEach(function (x) { var k = fold(x.form); if (!(k in gi)) gi[k] = i; }); });
    });
    return gi;
  }

  /* «Fiume was the name of Rijeka (1779–1945)»: from the dated names the place's own file carries ([{n, f, t}]). A name with dates is preferred
     to a lead that has none; with no dates at all the sentence says so rather than guess. */
  function oldNameLine(typed, placeName, named) {
    var t = bare(typed), hit = (named || []).filter(function (n) { return bare(n.n) === t; });
    if (!hit.length) return null;
    var dated = hit.filter(function (n) { return n.f != null || n.t != null; });
    var n = dated[0] || hit[0], from = n.f != null ? n.f : null, to = n.t != null ? n.t : null;
    var yrs = from != null || to != null ? " (" + (from != null ? from : "\u2026") + "\u2013" + (to != null ? to : "\u2026") + ")" : "";
    return { name: n.n, place: placeName, from: from, to: to, dated: !!dated.length, years: yrs.trim(), text: n.n + " was the name of " + placeName + yrs };
  }

  /* ---- a story's place choice and direction (the «Story on the map» card) ---- */
  var US_CUES = /\b(?:usa|u\.s\.a?\.?|united states|america|american|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/i;
  /* Does the story give any sign that the place of this name is the one in the row's own country? */
  function countryCued(text, cc, countries) {
    var t = String(text || "");
    if (String(cc).toUpperCase() === "US") return US_CUES.test(t);
    var nm = countries && countries[cc];
    return !!(nm && fold(t).indexOf(fold(nm)) > -1);
  }
  function centroid(ring) {
    var y = 0, x = 0;
    ring.forEach(function (p) { y += p[0]; x += p[1]; });
    return [y / ring.length, x / ring.length];
  }
  /* A gazetteer village that shares its name with a historic region (Dalmatia, Pennsylvania; Bohemia, New York) is the region when the story has
     no cue for the village's country. Returns a row shaped like a gazetteer row, or null to keep the engine's. */
  function regionPick(row, text, regions, countries, rows) {
    if (!row || !row.gaz || !regions) return null;
    var n = bare(row.n), cc = String(row.cc || "").toUpperCase();
    var reg = regions.filter(function (r) {
      if (!r.ring || !r.ring.length) return false;
      var names = [r.label].concat(r.alt || []).map(bare);
      if (names.indexOf(n) < 0) return false;
      return !(r.countries || []).some(function (c) { return String(c).toUpperCase() === cc; });
    })[0];
    if (!reg || countryCued(text, cc, countries)) return null;
    var c = centroid(reg.ring), ccs = (reg.countries || []).map(function (x) { return String(x).toUpperCase(); });
    /* a region that spans countries (Dalmatia: BA, HR) is filed under the country whose nearest place to its middle it is */
    var cc0 = ccs[0] || "", best = Infinity;
    if (ccs.length > 1 && rows) rows.forEach(function (r) {
      if (!r || r.y == null || ccs.indexOf(String(r.cc).toUpperCase()) < 0) return;
      var d = (r.y - c[0]) * (r.y - c[0]) + (r.x - c[1]) * (r.x - c[1]);
      if (d < best) { best = d; cc0 = String(r.cc).toUpperCase(); }
    });
    return { i: "g-region-" + reg.id, n: reg.label, y: Math.round(c[0] * 1e4) / 1e4, x: Math.round(c[1] * 1e4) / 1e4, cc: cc0, c: 0, gaz: 1, alt: 99, region: reg.id };
  }

  /* «left Dalmatia for Chile», «came from Senj to Boston»: the place after left/from/out of is where they started, the one after for/to/into is
     where they went. Returns {word: "from" | "to"} for the stops the sentence says it of; the rest are not mentioned. */
  var FROM_CUE = /(?:^|\s)(?:left|leaving|leave|departed|departing|fled|fleeing|escaped|emigrated from|migrated from|moved from|came from|come from|comes from|from|out of|originally from)\s+(?:the\s+)?(?:\S+\s+){0,2}?$/;
  var TO_CUE = /(?:^|\s)(?:for|to|into|towards?|arriving in|arrived in|arrived at|reached|settled in|settling in|moved to|went to|sailed to|bound for|headed for|emigrated to|migrated to)\s+(?:the\s+)?(?:\S+\s+){0,1}?$/;
  function journeyWords(text, words) {
    var t = fold(text).replace(/[,.;!?]/g, " ").replace(/\s+/g, " "), out = {};
    (words || []).forEach(function (w) {
      var k = fold(w); if (!k) return;
      var m = new RegExp("(?:^|\\s)" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=\\s|$)").exec(t);
      if (!m) return;
      var before = t.slice(0, m.index + (m[0].charAt(0) === " " ? 1 : 0));
      /* the nearer cue wins: «left Dalmatia for Chile» reads Chile after «for», where «left» is also behind it */
      var f = FROM_CUE.exec(before), g = TO_CUE.exec(before);
      if (f && g) out[k] = f[0].length < g[0].length ? "from" : "to";
      else if (f) out[k] = "from";
      else if (g) out[k] = "to";
    });
    return out;
  }

  var api = { fold: fold, yearQuery: yearQuery, countryNamed: countryNamed, exactFirst: exactFirst, exactOnly: exactOnly, looksLikePlaceName: looksLikePlaceName, deadEnd: deadEnd,
              givenForms: givenForms, givenIndex: givenIndex, oldNameLine: oldNameLine, regionPick: regionPick, countryCued: countryCued, journeyWords: journeyWords };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raMainSearch = api;
})(typeof window !== "undefined" ? window : null);
