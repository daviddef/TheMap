/* A QUESTION TYPED IN THE MAP'S ONE SEARCH BOX IS NOT A PLACE NAME. David typed «what sources can i use to find details for senj in the 1950s?» and the box
   answered «No places of that name here yet», because the place search took the whole sentence for a name. Now the box notices a question, takes it out of the
   place search, and offers an Ask button (in the box and in the card under it). Ask answers from the Atlas's own published files, with no AI: it finds the place
   in the question (place-ids.json), reads that place's file (p/<id>.json), compares its books and sources with the years in the question, and says what the
   Atlas holds and what it does not. It never says a place has no records, only that the Atlas holds none yet. Nothing typed leaves the browser: the two files
   are fetched, the question is read here.
   The pure helpers (looksLikeQuestion, parseYears, placeCandidates, answerFor) are exported for the tests (site/test/ask-search.test.js). Classic script. */
(function (root) {
  "use strict";

  var STOP = {};
  ("what which where when who whom whose why how is are was were do does did can could should will would i me my we you your the a an of in on at to for from by with " +
   "and or any all some there here this that these those it its be been tell show find get see use using sources source records record details detail information " +
   "info about around during between after before into than then if so as not no yes please might may also still just only really very much many more most other " +
   "flag flags banner banners same equivalent equal version short form forms called named former formerly old rule ruled governed controlled owned ruler name names surname surnames spelled spelling spellings variant variants origin come comes came have has had having look looking search searching start begin begins researching research hold holds held know known").split(" ").forEach(function (w) { STOP[w] = 1; });

  /* a question: four words or more, not a story, and either it ends in a question mark or it opens with a question word or a request */
  function looksLikeQuestion(v, looksLikeStory) {
    v = String(v || "").trim();
    if (!v || (looksLikeStory && looksLikeStory(v))) return false;
    /* «senj cemetry» (David, 4 Dec 2026): a burial-ground word, spelt however, beside anything else is a request for the burial grounds of a place; no preposition needed */
    if (GRAVE_WORD.test(v) && v.split(/\s+/).length >= 2) return true;
    /* «zagreb death» (David, 4 Dec 2026) flew the map to Death Valley: a place, then the kind of record, last. «Death Valley» (the kind word first) is left to the map. */
    if (/^(?:\S+\s+){1,4}(?:births?|marriages?|deaths?|baptisms?|burials?)(?:\s+(?:records?|books?|registers?))?$/i.test(v)) return true;
    /* «marriage books for senj», «church records in zadar»: no question word, but plainly a request for what the Atlas holds for a place (David, 4 Dec 2026) */
    if (/^(?:[a-z'’-]+\s+){0,2}(?:books?|registers?|records?|sources?|archives?|volumes?|collections?)\s+(?:for|in|near|at|around|from)\s+\S/i.test(v) && v.split(/\s+/).length >= 3) return true;
    if (v.split(/\s+/).length < 4) return false;
    if (/\?\s*$/.test(v)) return true;
    return /^(what|which|where|when|who|whom|whose|why|how|is|are|was|were|do|does|did|can|could|should|will|would|tell me|show me|find me|help me)\b/i.test(v);
  }
  /* «burial grounds near senj» (David, 3 Dec 2026): read as a name and a place, it answered nothing. The Atlas holds the burial grounds around each place. */
  var GRAVE_WORD = /\b(burial grounds?|cemet\w*|cemit\w*|semet\w*|graveyards?|churchyards?|groblj[ea])\b/i;
  function isGraveQuestion(v) { return GRAVE_WORD.test(String(v || "")) || /\bgraves?\b/i.test(String(v || "")); }

  /* the years a question asks about: «1950s» is 1950 to 1959; «1850 to 1900» is that range; one year is that year */
  function parseYears(v) {
    v = String(v || "");
    var dec = /\b(1[0-9]|20)(\d)0s\b/.exec(v);
    if (dec) { var d = Number(dec[1] + dec[2] + "0"); return [d, d + 9]; }
    var ys = (v.match(/\b(1\d{3}|20[0-2]\d)\b/g) || []).map(Number);
    if (!ys.length) return null;
    return [Math.min.apply(null, ys), Math.max.apply(null, ys)];
  }

  function fold(s) {
    return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đ]/g, "d").replace(/[ł]/g, "l").replace(/[ø]/g, "o")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }

  /* the words of the question that could be a place: stop words, years and one-letter words are not. Runs of them are tried longest first, up to four words. */
  function placeCandidates(v) {
    var toks = fold(String(v || "").replace(/\b\d{3,4}s?\b/g, " ")).split(" ").filter(Boolean);
    var out = [], seen = {};
    for (var i = 0; i < toks.length; i++) {
      if (STOP[toks[i]] || toks[i].length < 2) continue;
      var run = [];
      for (var j = i; j < toks.length && !STOP[toks[j]] && run.length < 4; j++) run.push(toks[j]);
      for (var n = run.length; n >= 1; n--) {
        var k = run.slice(0, n).join(" ");
        if (!seen[k]) { seen[k] = 1; out.push(k); }
      }
    }
    return out;
  }

  /* an index of place-ids.json rows [id, name, country, adm1, adm2, other names]: folded name -> rows */
  function indexPlaces(file) {
    var by = Object.create(null);
    ((file && file.places) || []).forEach(function (r) {
      /* «Senj (Senj)» is the place Senj in the district Senj: 981 names carry that bracket, and nobody types it. Index the name with and without it. */
      var names = [r[1], String(r[1] || "").replace(/\s*\([^)]*\)\s*$/, "")].concat(r[5] || []);
      names.forEach(function (nm) {
        var k = fold(nm); if (!k) return;
        (by[k] = by[k] || []);
        if (by[k].indexOf(r) < 0) by[k].push(r);
      });
    });
    return by;
  }

  /* the place the question is about: the longest candidate the index knows. Several places of one name come back together, never one chosen for you. */
  function findPlace(by, question) {
    var cands = placeCandidates(question);
    cands.sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < cands.length; i++) if (by[cands[i]]) return { name: cands[i], rows: by[cands[i]] };
    return null;
  }

  /* «Senj (Senj)» reads «Senj» when the bracket only repeats the name */
  function shortName(n) { var m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(String(n || "")); return m && fold(m[1]) === fold(m[2]) ? m[1] : String(n || ""); }
  function span(a) { return a && a.from ? (a.to && a.to !== a.from ? a.from + "–" + a.to : String(a.from)) : ""; }
  function overlaps(a, yrs) { if (!yrs) return true; var f = a.from == null ? -1e9 : a.from, t = a.to == null ? (a.from == null ? 1e9 : a.from) : a.to; return f <= yrs[1] && t >= yrs[0]; }
  function plural(n, w) { return n.toLocaleString("en-GB") + " " + w + (n === 1 ? "" : "s"); }
  function yearsText(yrs) { return !yrs ? "" : yrs[0] === yrs[1] ? String(yrs[0]) : (yrs[1] - yrs[0] === 9 && yrs[0] % 10 === 0 ? "the " + yrs[0] + "s" : yrs[0] + " to " + yrs[1]); }

  /* WHAT THE ATLAS HOLDS FOR ONE PLACE, AS A FEW PLAIN FACTS. det is the place's file (p/<id>.json). Returns {lead, gap, items[], total, more}. */
  /* THE KIND OF BOOK ASKED FOR (David, 3 Dec 2026: «what marriage books can i use for senj?» listed all seven). Exactly one kind named, or none. */
  var KINDS = [["Births", "birth", /\b(births?|baptisms?|baptisms|christenings?)\b/i], ["Marriages", "marriage", /\b(marriages?|weddings?|banns)\b/i], ["Deaths", "death", /\b(deaths?|burials?|funerals?)\b/i]];
  function kindOf(v) {
    var hit = KINDS.filter(function (k) { return k[2].test(String(v || "")); });
    return hit.length === 1 ? { kind: hit[0][0], word: hit[0][1] } : null;
  }
  function answerFor(det, yrs, kind) {
    var name = shortName(det.name) || "this place";
    var all = det.volumes || [], books = kind ? all.filter(function (b) { return (b.kinds || []).indexOf(kind.kind) >= 0; }) : all;
    var kw = kind ? kind.word + " " : "";
    var total = kind ? books.length : det.volumesTotal != null ? det.volumesTotal : books.length;
    var capped = !!det.volumesAt || (!kind && total > books.length);
    var inYears = books.filter(function (b) { return overlaps(b, yrs); });
    var fsNear = (det.fs || []).filter(function (c) { return c.rank != null && c.rank <= 2 && overlaps(c, yrs); });
    var local = (det.local || []).filter(function (r) { return overlaps(r, yrs); });
    var latest = books.reduce(function (m, b) { return Math.max(m, b.to || b.from || 0); }, 0);
    var earliest = books.reduce(function (m, b) { return b.from ? Math.min(m, b.from) : m; }, 1e9);
    var lead, gap = false;
    if (yrs) {
      var ytxt = yearsText(yrs);
      if (inYears.length) lead = "The Atlas holds " + (capped ? "at least " : "") + plural(inYears.length, kw + "book") + " for " + name + " that cover " + ytxt + ".";
      else if (total === 0) { lead = "The Atlas holds no " + kw + "books for " + name + " yet."; gap = true; }
      else if (capped) lead = "The Atlas holds " + plural(total, kw + "book") + " for " + name + ". Its place file lists only the oldest, so open the full list to see whether any cover " + ytxt + ".";
      else { lead = "The Atlas holds no " + kw + "books for " + name + " that cover " + ytxt + ". Its " + plural(total, kw + "book") + " run from " + earliest + " to " + latest + "."; gap = true; }
    } else if (total) lead = "The Atlas holds " + (capped && kind ? "at least " : "") + plural(total, kw + "book") + " for " + name + (earliest < 1e9 ? ", from " + earliest + " to " + latest : "") + ".";
    else { lead = "The Atlas holds no " + kw + "books for " + name + " yet." + (kind && all.length ? " It holds " + plural(all.length, "other book") + ", on the place page." : ""); gap = true; }
    var items = [];
    local.slice(0, 3).forEach(function (r) { items.push({ text: r.name + (span(r) ? " (" + span(r) + ")" : ""), url: r.url, tag: r.area ? "for its district" : (r.access || "") }); });
    fsNear.slice(0, 3).forEach(function (c) { items.push({ text: c.t + (span(c) ? " (" + span(c) + ")" : ""), url: c.url, tag: "FamilySearch" }); });
    /* THE BOOKS THEMSELVES (David, 3 Dec 2026: «isnt it supposed to show me something?» after «The Atlas holds 7 books for Senj» and no book). Up to ten, oldest first, the ones that cover the years asked for when years were asked. */
    var shown = (yrs ? inYears : books).slice().sort(function (x, y) { return (x.from || 0) - (y.from || 0); }).slice(0, 10);
    shown.forEach(function (b) { if (b.t) items.push({ text: b.t, url: b.url || "", tag: b.conf || "FamilySearch" }); });
    var nBooks = shown.length;
    if (!books.length && items.length) lead = "The Atlas lists no single " + kw + "book for " + name + ", but these collections cover it:";
    return { lead: lead, gap: gap && !items.length, items: items, nBooks: nBooks, total: total, capped: capped, name: name, country: det.country || "" };
  }


  /* A FLAG QUESTION IS ANSWERED WITH THE FLAG, NOT WITH SENTENCES ABOUT IT (David, 3 Dec 2026: «what flag does senj have? ... can it just show it?»).
     Rows are the ones the place page's flag strip holds: [«slug--era-id», polity, dates]. */
  function isFlagQuestion(v) { return /\b(flags?|banners?)\b/i.test(String(v || "")); }
  function rowYears(dates, now) {
    var n = String(dates || "").match(/\b\d{3,4}\b/g) || [], present = /present|today|now/i.test(dates);
    if (!n.length) return null;
    var from = +n[0], to = present ? now : +n[n.length - 1];
    return [from, Math.max(from, to)];
  }
  function pickFlags(rows, yrs, now) {
    var list = (rows || []).map(function (r) { return { key: r[0], polity: r[1], dates: r[2], y: rowYears(r[2], now) }; }).filter(function (r) { return r.y; });
    list.sort(function (a, b) { return a.y[0] - b.y[0]; });
    var chosen;
    if (yrs) chosen = list.filter(function (r) { return r.y[0] <= yrs[1] && r.y[1] >= yrs[0]; });
    else { var cur = list.filter(function (r) { return r.y[1] >= now; }); chosen = cur.length ? [cur[cur.length - 1]] : list.slice(-1); }
    return { chosen: chosen, all: list };
  }

  /* A FLAG QUESTION ABOUT A COUNTRY («what is the croatian flag?») has no place to open, so the country is found by its name or its adjective from the
     slugs country-flags.json holds. A name in the question wins; then a few adjectives that are not the name with a suffix; then the adjective
     as a stem («croatian» → «croat» → Croatia) when exactly one country starts with it. Empires are named only in full. */
  var DEMONYM = { american: "united-states", america: "united-states", usa: "united-states", british: "uk", britain: "uk", dutch: "netherlands", holland: "netherlands", swiss: "switzerland", danish: "denmark", french: "france", spanish: "spain", irish: "ireland", greek: "greece", turkish: "turkey", swedish: "sweden", finnish: "finland", polish: "poland", scottish: "scotland", welsh: "wales", czech: "czechia", slovene: "slovenia", slovak: "slovakia", burma: "myanmar", emirati: "united-arab-emirates", filipino: "philippines", bosnian: "bosnia", kiwi: "new-zealand" };
  function countryFor(question, keys) {
    var slugs = (keys || []).map(function (k) { return String(k).replace(/-flags$/, ""); }), set = {};
    slugs.forEach(function (sl) { set[sl] = 1; });
    var text = " " + fold(question).replace(/[^a-z0-9]+/g, " ").trim() + " ", words = text.trim().split(" "), best = null;
    slugs.forEach(function (sl) { var nm = " " + sl.replace(/-/g, " ") + " "; if (text.indexOf(nm) >= 0 && (!best || nm.length > best.len)) best = { slug: sl, len: nm.length }; });
    if (best) return best.slug;
    for (var i = 0; i < words.length; i++) if (DEMONYM[words[i]] && set[DEMONYM[words[i]]]) return DEMONYM[words[i]];
    for (var j = 0; j < words.length; j++) {
      var w = words[j]; if (w.length < 5) continue;
      var stems = [w]; ["ian", "ean", "ese", "ish", "an", "ic", "i"].forEach(function (suf) { if (w.length - suf.length >= 4 && w.slice(-suf.length) === suf) stems.push(w.slice(0, -suf.length)); });
      for (var k = 0; k < stems.length; k++) {
        var hits = slugs.filter(function (sl) { return !/-empire$/.test(sl) && sl.replace(/-/g, " ").indexOf(stems[k]) === 0; });
        if (hits.length > 1) { hits.sort(function (a, b) { return a.length - b.length; }); if (hits[0].length < hits[1].length && hits[1].indexOf(hits[0] + "-") === 0) hits = [hits[0]]; }
        if (hits.length === 1) return hits[0];
      }
    }
    return null;
  }
  var COUNTRY_NAME = { uk: "the United Kingdom", "united-states": "the United States", "united-arab-emirates": "the United Arab Emirates", netherlands: "the Netherlands", "dr-congo": "the Democratic Republic of the Congo", "congo-brazzaville": "the Republic of the Congo", "cote-divoire": "Côte d’Ivoire", bahamas: "the Bahamas", gambia: "the Gambia", philippines: "the Philippines", "sao-tome-principe": "São Tomé and Príncipe" };
  function countryName(slug) { return COUNTRY_NAME[slug] || slug.split("-").map(function (w) { return /^(and|of|the)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(" "); }

  /* A SURNAME QUESTION («where does the defranceski name come from?») GETS THE CATALOGUE'S FAMILY, never an invented origin. The Atlas holds
     spellings, each with its evidence; it holds no etymologies, and says so. */
  var NAME_WORDS = /\b(surnames?|names?|spell(?:ed|ing|ings)|variants?|origin|come from|comes from)\b/i;
  function isNameQuestion(v) { return NAME_WORDS.test(String(v || "")); }
  function findSurname(rows, question) {
    var by = {};
    (rows || []).forEach(function (f) { (f.forms || []).forEach(function (fm) { if (fm[1] === "lead" || fm[1] === "slip" || fm[1] === "not-same") return; var k = fold(fm[0]); (by[k] = by[k] || []).push(f); }); });
    var cands = placeCandidates(question);
    cands.sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < cands.length; i++) { var k = cands[i].replace(/ /g, ""), k2 = cands[i]; var hit = by[k2] || by[k]; if (hit) return { family: hit[0], typed: cands[i] }; }
    return null;
  }
  function surnameAnswer(fam) {
    var pick = function (st) { return (fam.forms || []).filter(function (f) { return st.indexOf(f[1]) >= 0; }).map(function (f) { return f[0]; }); };
    return { id: fam.id, name: fam.name, same: pick(["same", "rule"]), met: pick(["attested", "case-by-case"]), notSame: (fam.notSame || []).map(function (x) { return Array.isArray(x) ? x[0] : x.name; }) };
  }

  /* MORE EXACT ANSWERS, EACH READ FROM A FILE THE ATLAS ALREADY PUBLISHES (3 Dec 2026). Every rule below answers from data or says it has none. */
  function isOldNameQuestion(v) { return /\b(called|named|old names?|former(?:ly)?|previous(?:ly)? (?:name|called)|used to be|renamed|other names?|also known|aka|alias|spelled|spelt|in (?:italian|german|latin|hungarian|croatian))\b/i.test(String(v || "")); }
  function isRulerQuestion(v) { return /\b(who (?:ruled|governed|controlled|owned|held|was in charge)|which (?:country|empire|state|kingdom|government)|under whose|belonged to|part of (?:which|what))\b/i.test(String(v || "")); }
  function isSameQuestion(v) { return /\b(same (?:name )?as|same name|equivalent|variant of|short for|form of|version of|another (?:form|spelling)|=)\b/i.test(String(v || "")); }
  function nameAnswer(det, dated, yrs) {
    var plain = [], seen = {};
    (det.names || []).forEach(function (n) { var k = fold(n.n); if (n.n && !seen[k]) { seen[k] = 1; plain.push(n.n); } });
    var dd = [];
    ((dated && dated.names) || []).forEach(function (n) {
      var k = fold(n.name); if (seen[k] && !n.from && !n.to) return; seen[k] = 1;
      var y = n.from || n.to ? (n.from ? n.from : "") + "–" + (n.to ? n.to : "") : "";
      dd.push({ name: n.name, years: y, lang: n.lang || "", status: n.status || "", kind: n.kind || "", from: n.from == null ? null : n.from, to: n.to == null ? null : n.to, url: ((n.sources || [])[0] || {}).url || "" });
    });
    if (yrs) { var inY = dd.filter(function (n) { return (n.from == null || n.from <= yrs[1]) && (n.to == null || n.to >= yrs[0]); }); if (inY.length) dd = inY; }
    return { name: shortName(det.name), plain: plain, dated: dd };
  }
  /* an index of forms: folded form -> [{row, form, lang, status}] */
  function indexGiven(file) {
    var by = {};
    ((file && file.rows) || []).forEach(function (row) {
      Object.keys(row.langs || {}).forEach(function (lang) {
        (row.langs[lang] || []).forEach(function (f) {
          if (f.status === "slip") return;
          var k = fold(f.form); (by[k] = by[k] || []).push({ row: row, form: f.form, lang: lang, status: f.status });
        });
      });
      var k2 = fold(row.canon); (by[k2] = by[k2] || []).push({ row: row, form: row.canon, lang: "", status: "same" });
    });
    return by;
  }
  function sameNames(byGiven, surRows, question) {
    var c = placeCandidates(question).filter(function (x) { return x.indexOf(" ") < 0 && x.length > 1; });
    var out = [];
    c.forEach(function (x) { if (byGiven[x] && out.indexOf(x) < 0) out.push(x); });
    if (out.length >= 1) {
      var fams = out.map(function (x) { return byGiven[x]; });
      var first = fams[0][0].row, both = out.length >= 2 && fams[1].some(function (h) { return h.row === first; });
      var RANKS = { same: 0, attested: 1, rule: 2, "case-by-case": 3, lead: 4 };
      var all = [], seen = {};
      Object.keys(first.langs || {}).forEach(function (l) { first.langs[l].forEach(function (f) { if (f.status === "lead" || f.status === "slip" || seen[fold(f.form)]) return; seen[fold(f.form)] = 1; all.push({ t: f.form + (l ? " (" + l + ")" : ""), r: RANKS[f.status] == null ? 5 : RANKS[f.status], seen: f.seen || 0 }); }); });
      all.sort(function (a, b) { return a.r - b.r || b.seen - a.seen; });
      var forms = all.map(function (f) { return f.t; });
      var status = function (x) { var best = null; byGiven[x].forEach(function (z) { if (z.row === first && (best === null || (RANKS[z.status] == null ? 5 : RANKS[z.status]) < (RANKS[best] == null ? 5 : RANKS[best]))) best = z.status; }); return best || ""; };
      var shown = out.slice(0, 2).map(function (x) { var h = byGiven[x].filter(function (z) { return z.row === first; })[0] || byGiven[x][0]; return h.form; });
      return { kind: "given", canon: first.canon, id: first.id, asked: shown, same: both, statuses: out.slice(0, 2).map(status), forms: forms.slice(0, 16), moreForms: Math.max(0, forms.length - 16) };
    }
    var sh = findSurname(surRows, question);
    if (sh) return { kind: "surname", family: sh.family };
    return null;
  }

  var api = { isOldNameQuestion: isOldNameQuestion, isRulerQuestion: isRulerQuestion, isSameQuestion: isSameQuestion, nameAnswer: nameAnswer, indexGiven: indexGiven, sameNames: sameNames, isNameQuestion: isNameQuestion, findSurname: findSurname, surnameAnswer: surnameAnswer, isFlagQuestion: isFlagQuestion, isGraveQuestion: isGraveQuestion, countryFor: countryFor, countryName: countryName, rowYears: rowYears, pickFlags: pickFlags, shortName: shortName, looksLikeQuestion: looksLikeQuestion, parseYears: parseYears, placeCandidates: placeCandidates, indexPlaces: indexPlaces, findPlace: findPlace, answerFor: answerFor, kindOf: kindOf, fold: fold };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.raAsk = api;
  if (typeof document === "undefined") return;

  /* ---------------------------------------------------------------- the box */
  var q = document.getElementById("ra-q"), find = q && q.parentNode;
  if (!q || !find) return;
  var BASE = (document.documentElement.getAttribute("data-base") || "/").replace(/\/?$/, "/");

  var css = document.createElement("style");
  css.textContent =
    ".ra-q-ask{position:absolute;right:64px;top:50%;transform:translateY(-50%);height:26px;padding:0 11px;border:1px solid var(--accent,#1f5c6b);border-radius:999px;background:var(--accent-wash,rgba(31,92,107,.12));color:var(--accent,#1f5c6b);font:600 12.5px/1 var(--sans,system-ui,sans-serif);cursor:pointer}" +
    ".ra-q-ask:hover,.ra-q-ask:focus-visible{background:var(--accent,#1f5c6b);color:#fff;outline:none}" +
    ".ra-find.ra-ask-on #ra-q{padding-right:118px!important}" +
    "body:has(#ra-ask:not([hidden])) .at-panel{display:none!important}" +
    "#ra-ask{margin:8px 0 0;max-width:30rem;font-size:13px;background:var(--panel,#fff);border:1px solid var(--rule,#ddd);border-radius:14px;padding:12px 16px 10px;box-shadow:0 8px 24px -14px rgba(0,0,0,.35)}" +
    "#ra-ask h3{font:600 15px/1.3 var(--serif,Georgia,serif);margin:0 0 8px;color:var(--ink,#111)}" +
    "#ra-ask p{margin:0 0 6px;font:400 13px/1.5 var(--sans,system-ui,sans-serif);color:var(--ink,#111)}" +
    "#ra-ask .ra-ask-mono{font:400 11.5px/1.5 var(--mono,ui-monospace,monospace);color:var(--ink-3,#666)}" +
    "#ra-ask ul{list-style:none;margin:6px 0 4px;padding:0;font:400 13px/1.4 var(--sans,system-ui,sans-serif)}" +
    "#ra-ask li{display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-top:1px solid var(--rule,#ddd)}" +
    "#ra-ask li a,#ra-ask .ra-ask-link{color:var(--accent,#1f5c6b)}" +
    "#ra-ask li span{color:var(--ink-3,#666);font-size:12px;white-space:nowrap}" +
    "#ra-ask .ra-ask-b{font:600 13px/1 var(--sans,system-ui,sans-serif);border:1px solid var(--accent,#1f5c6b);background:var(--accent,#1f5c6b);color:#fff;border-radius:8px;padding:8px 14px;cursor:pointer}" +
    "#ra-ask .ra-ask-b.g{background:none;color:var(--accent,#1f5c6b)}" +
    "#ra-ask .ra-ask-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}" +
    "#ra-ask .ra-ask-flag{display:flex;align-items:center;gap:12px;margin:8px 0}#ra-ask .ra-ask-flag img{border:1px solid var(--line,#d8d4c8);border-radius:3px;background:#fff;flex:0 0 auto}" +
    "#ra-ask .ra-ask-flag b{font:600 13px/1.3 var(--sans,system-ui,sans-serif)}#ra-ask .ra-ask-flag small{display:block;color:var(--ink-3,#666);font-size:11.5px}#ra-ask .ra-ask-flag.big b{font-size:14px}" +
    "#ra-ask .ra-ask-fb{margin-top:14px;padding-top:10px;border-top:1px solid var(--line,#e2ded2);font:400 13px/1.4 var(--sans,system-ui,sans-serif);color:var(--ink-3,#666)}" +
    "#ra-ask .ra-ask-fbl{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#ra-ask .ra-ask-fbb{font:600 12.5px/1 var(--sans,system-ui,sans-serif);border:1px solid var(--line,#c9c4b6);background:none;color:var(--ink,#222);border-radius:999px;padding:6px 12px;cursor:pointer}" +
    "#ra-ask .ra-ask-fbf textarea{width:100%;box-sizing:border-box;font:400 14px/1.4 var(--sans,system-ui,sans-serif);padding:8px 10px;border:1px solid var(--line,#c9c4b6);border-radius:8px;background:var(--paper,#fff);color:inherit;resize:vertical}" +
    "#ra-ask .ra-ask-strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:0 12px}";
  document.head.appendChild(css);

  var ask = document.createElement("button"); ask.type = "button"; ask.className = "ra-q-ask"; ask.textContent = "Ask"; ask.hidden = true;
  ask.setAttribute("aria-label", "Ask the Atlas this question"); ask.title = "Ask the Atlas this question";
  find.append(ask);
  var card = document.createElement("div"); card.id = "ra-ask"; card.hidden = true; card.setAttribute("role", "region"); card.setAttribute("aria-label", "Your question");
  var barRow = find.closest(".ra-bar-row") || find.parentNode;
  barRow.parentNode.insertBefore(card, barRow.nextSibling);

  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(text, href, cls) { var a = mk("a", cls || null, text); a.href = href; return a; }
  function fetchJson(path) { return fetch(BASE + path).then(function (r) { if (!r.ok) throw new Error(path + " " + r.status); return r.json(); }); }
  var placeIndexP = null;
  function placeIndex() { return placeIndexP || (placeIndexP = fetchJson("place-ids.json").then(indexPlaces).catch(function (e) { placeIndexP = null; throw e; })); }

  var qMode = false, resetting = false, token = 0, shownFor = "";
  function head(text) { return mk("h3", null, text); }
  var curIntent = "other";
  var FB_URL = (q && q.getAttribute("data-feedback")) || "https://feedback.recordatlas.org/v1/feedback";
  function sendFeedback(body) {
    return fetch(FB_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, error: j.error }; }); });
  }
  /* «WAS THIS WHAT YOU WANTED?» Yes sends the kind of question and nothing else. No asks for an optional note and sends the question only when the
     visitor presses Send, under a line that says exactly what goes (the Worker keeps no address, browser or account: workers/feedback). */
  function feedbackRow(question, intent) {
    var box = mk("div", "ra-ask-fb"), line = mk("div", "ra-ask-fbl"), done = false;
    var yes = mk("button", "ra-ask-fbb", "Yes"), no = mk("button", "ra-ask-fbb", "No");
    yes.type = no.type = "button";
    line.append(mk("span", null, "Was this what you wanted?"), yes, no); box.append(line);
    function thanks(t) { done = true; box.textContent = ""; box.append(mk("p", "ra-ask-mono", t)); }
    yes.addEventListener("click", function () { if (done) return; thanks("Thank you."); sendFeedback({ ok: true, intent: intent }).catch(function () {}); });
    no.addEventListener("click", function () {
      if (done) return;
      line.hidden = true;
      var ta = mk("textarea"); ta.maxLength = 300; ta.rows = 2; ta.placeholder = "What were you hoping to see? (optional)"; ta.setAttribute("aria-label", "What were you hoping to see");
      var send = mk("button", "ra-ask-b", "Send"), cancel = mk("button", "ra-ask-b g", "Cancel"), fine = mk("p", "ra-ask-mono", "Pressing Send shares this question and your note with the Atlas’s maker, nothing else: no name, address or account. Please leave out the names of living people.");
      send.type = cancel.type = "button";
      cancel.addEventListener("click", function () { line.hidden = false; form.remove(); });
      send.addEventListener("click", function () {
        if (done) return; send.disabled = true;
        sendFeedback({ ok: false, intent: intent, q: question, note: ta.value }).then(function (r) {
          if (r.ok) thanks("Sent. Thank you: this is how the next answer gets written.");
          else { send.disabled = false; fine.textContent = r.error ? "Not sent: " + r.error + "." : "Could not send just now. Try again in a moment."; }
        }).catch(function () { send.disabled = false; fine.textContent = "Could not send just now. Try again in a moment."; });
      });
      var rowb = mk("div", "ra-ask-row"); rowb.append(send, cancel);
      var form = mk("div", "ra-ask-fbf"); form.append(ta, rowb, fine); box.append(form); ta.focus();
    });
    return box;
  }
  function render(nodes) {
    card.textContent = ""; nodes.forEach(function (n) { card.append(n); });
    var first = nodes[0], loading = nodes.length <= 3 && /^(Looking in the Atlas|Asking Claude)/.test((nodes[1] && nodes[1].textContent) || ""), failed = nodes.length === 2 && /could not be reached/.test(nodes[1].textContent || "");
    if (nodes.length > 2 && !loading && !failed && curIntent !== "pick" && first && first.tagName === "H3") card.append(feedbackRow(first.textContent, curIntent));
    card.hidden = false;
  }
  function askButton() { var b = mk("button", "ra-ask-b", "Ask the Atlas"); b.type = "button"; b.addEventListener("click", doAsk); return b; }

  function showIntro() {
    var t = q.value.trim(); shownFor = t;
    render([head(t), mk("p", null, "That reads like a question, not a place name. Press Ask and the Atlas answers from its own files, or keep typing a place or a name to search the map."),
            (function () { var r = mk("div", "ra-ask-row"); r.append(askButton()); return r; })()]);
  }
  function note(t) { return mk("p", "ra-ask-mono", t); }
  function flagRows(id) {
    /* the page's own strip is the source, so the answer can never differ from the page: its era table where the atlas has one, else the country's flags */
    return fetch(BASE + "place/" + encodeURIComponent(id) + "/").then(function (r) { if (!r.ok) throw new Error("page " + r.status); return r.text(); }).then(function (html) {
      var box = new DOMParser().parseFromString(html, "text/html").querySelector(".pg-flags");
      if (!box) return { rows: [], own: false, name: "", href: "" };
      var own = box.getAttribute("data-own"), name = box.getAttribute("data-name") || "", href = box.getAttribute("data-flags") || "";
      if (own) return { rows: JSON.parse(own), own: true, name: name, href: href };
      var slug = box.getAttribute("data-slug");
      if (!slug) return { rows: [], own: false, name: name, href: href };
      return fetchJson("country-flags.json").then(function (d) { return { rows: (d[slug] || []).map(function (r) { return [slug + "--" + r[0], r[1], r[2]]; }), own: false, name: name, href: href }; });
    });
  }
  function flagFig(r, big) {
    var f = mk("div", "ra-ask-flag" + (big ? " big" : "")), im = document.createElement("img"), cap = mk("div", null);
    im.src = BASE + "fl/" + r.key + ".svg"; im.alt = "Flag: " + r.polity; im.width = big ? 132 : 44; im.height = big ? 88 : 29; im.loading = "lazy";
    cap.append(mk("b", null, r.polity), mk("small", null, r.dates)); f.append(im, cap); return f;
  }
  function flagAnswer(row, question) {
    curIntent = "flag";
    var mine = ++token, nm = shortName(row[1]);
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    return flagRows(row[0]).then(function (fl) { if (mine === token) showFlags(question, nm, fl, false, link("Open the page for " + nm, BASE + "place/" + row[0] + "/", "ra-ask-b")); })
      .catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }
  /* «what is the croatian flag?»: no place, so the country's own flags, from the same file the place pages read */
  function countryFlagAnswer(slug, question) {
    curIntent = "flag";
    var mine = ++token, nm = countryName(slug);
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    return fetchJson("country-flags.json").then(function (d) {
      if (mine !== token) return;
      var key = slug + "-flags", rows = (d[key] || []).map(function (r) { return [key + "--" + r[0], r[1], r[2]]; });
      showFlags(question, nm, { rows: rows, own: true, country: true, name: nm, href: BASE + "flags/" + key + "/" }, true, null);
    }).catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }
  function showFlags(question, nm, fl, isCountry, openLink) {
    var yrs = parseYears(question), pick = pickFlags(fl.rows, yrs, new Date().getFullYear()), nodes = [head(question)];
    if (!pick.chosen.length) {
      var p0 = mk("p"); p0.append(mk("b", null, "The Atlas has no flag for " + nm + (yrs ? " in " + yearsText(yrs) : "") + "."));
      nodes.push(p0, note("That is a gap in this map, not a statement about the flags."));
    } else {
      var p = mk("p"); p.append(mk("b", null, (isCountry ? "The flag of " + nm : "The flag over " + nm) + (yrs ? " in " + yearsText(yrs) : " today") + (pick.chosen.length > 1 ? ", in turn:" : ":")));
      nodes.push(p);
      pick.chosen.slice(0, 4).forEach(function (r) { nodes.push(flagFig(r, true)); });
      if (!fl.own) nodes.push(note("The Atlas has not yet mapped who ruled this exact place by date, so " + (pick.chosen.length > 1 ? "these are the country’s flags" : "this is the country’s flag") + ", not a claim about " + nm + "."));
      var rest = pick.all.filter(function (r) { return pick.chosen.indexOf(r) < 0; });
      if (rest.length) { nodes.push(head("Other flags " + (fl.own && !isCountry ? "that flew over this ground" : "of " + (fl.name || "the country")))); var st = mk("div", "ra-ask-strip"); rest.slice(0, 8).forEach(function (r) { st.append(flagFig(r, false)); }); nodes.push(st); }
    }
    var row2 = mk("div", "ra-ask-row"); if (openLink) row2.append(openLink);
    if (fl.href) row2.append(link("All the flags of " + (fl.name || "the country"), fl.href, "ra-ask-b" + (openLink ? " g" : "")));
    if (row2.childNodes.length) nodes.push(row2);
    render(nodes);
  }
  function placeAnswer(row, question) {
    curIntent = "sources";
    if (isFlagQuestion(question)) return flagAnswer(row, question);
    if (isGraveQuestion(question)) return graveAnswer(row, question);
    if (isRulerQuestion(question)) return rulerAnswer(row, question);
    if (isOldNameQuestion(question) || isSameQuestion(question)) return oldNamesAnswer(row, question);
    var mine = ++token;
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    return fetchJson("p/" + encodeURIComponent(row[0]) + ".json").then(function (det) {
      if (mine !== token) return;
      var a = answerFor(det, parseYears(question), kindOf(question)), nodes = [head(question)], p = mk("p"); p.append(mk("b", null, a.lead)); nodes.push(p);
      if (a.gap) nodes.push(note("That is a gap in this map, not a gap in the record."));
      if (a.items.length) {
        var ul = mk("ul");
        a.items.forEach(function (it) { var li = mk("li"), l = it.url ? link(it.text, it.url) : mk("span", null, it.text); if (it.url) { l.target = "_blank"; l.rel = "noopener"; } li.append(l, mk("span", null, it.tag || "")); ul.append(li); });
        nodes.push(ul);
      }
      var row2 = mk("div", "ra-ask-row");
      row2.append(link("Open the page for " + a.name, BASE + "place/" + row[0] + "/", "ra-ask-b"));
      if (a.capped && det.volumesAt && !kindOf(question)) row2.append(link("All " + a.total.toLocaleString("en-GB") + " books (data file)", BASE + det.volumesAt, "ra-ask-b g"));
      if (a.country) row2.append(link("Sources for the country", BASE + "country/" + String(a.country).toLowerCase() + "/", "ra-ask-b g"));
      nodes.push(row2);
      render(nodes);
    }).catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }
  /* THE BURIAL GROUNDS AROUND A PLACE, from its place file (graves: name, km, OpenStreetMap or Wikidata id). Where they are, never whose graves. */
  function graveAnswer(row, question) {
    curIntent = "graves";
    var mine = ++token, nm = shortName(row[1]);
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    return fetchJson("p/" + encodeURIComponent(row[0]) + ".json").then(function (det) {
      if (mine !== token) return;
      var gs = (det.graves || []).slice().sort(function (a, b) { return a.km - b.km; }), nodes = [head(question)], p = mk("p");
      if (!gs.length) {
        p.append(mk("b", null, "The Atlas holds no burial grounds near " + nm + " yet.")); nodes.push(p, note("That is a gap in this map, not a statement that there are none."));
      } else {
        var far = gs[gs.length - 1].km, r1 = function (n) { return Math.round(n * 10) / 10; };
        p.append(mk("b", null, "The Atlas holds " + plural(gs.length, "burial ground") + " within " + Math.ceil(far) + " km of " + nm + ", the nearest " + r1(gs[0].km) + " km away.")); nodes.push(p);
        var ul = mk("ul");
        gs.slice(0, 8).forEach(function (g) {
          var li = mk("li"), href = g.src === "wikidata" ? "https://www.wikidata.org/wiki/" + g.id : g.id ? "https://www.openstreetmap.org/" + ({ w: "way", n: "node", r: "relation" }[g.id[0]] || "way") + "/" + g.id.slice(1) : "";
          var label = g.n || "A burial ground, unnamed on the map", l = href ? link(label, href) : mk("span", null, label);
          if (href) { l.target = "_blank"; l.rel = "noopener"; }
          li.append(l, mk("span", null, r1(g.km) + " km")); ul.append(li);
        });
        nodes.push(ul, note("This says where the ground is, not whose graves are in it."));
      }
      var row2 = mk("div", "ra-ask-row"); row2.append(link("Open the page for " + nm, BASE + "place/" + row[0] + "/", "ra-ask-b")); nodes.push(row2);
      render(nodes);
    }).catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }
  var givenP = null, dated = null;
  function givenIndex() { return givenP || (givenP = fetchJson("given-names.json").then(indexGiven).catch(function (e) { givenP = null; throw e; })); }
  function datedNames() { return dated || (dated = fetchJson("place-names.json").catch(function () { return { places: [] }; })); }
  function rulerAnswer(row, question) {
    curIntent = "ruler";
    var mine = ++token, yrs = parseYears(question), nm = shortName(row[1]);
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    return flagRows(row[0]).then(function (fl) {
      if (mine !== token) return;
      var pick = pickFlags(fl.rows, yrs, new Date().getFullYear()), nodes = [head(question)];
      if (!pick.chosen.length) {
        var p0 = mk("p"); p0.append(mk("b", null, "The Atlas does not say who ruled " + nm + (yrs ? " in " + yearsText(yrs) : "") + "."));
        nodes.push(p0, note("That is a gap in this map, not a statement about the past."));
      } else {
        var p = mk("p"); p.append(mk("b", null, (yrs ? nm + " in " + yearsText(yrs) + (pick.chosen.length > 1 ? " was under, in turn:" : " was under:") : nm + " is under:")));
        nodes.push(p);
        var ul = mk("ul"); pick.chosen.slice(0, 5).forEach(function (r) { var li = mk("li"); li.append(r.polity, mk("span", null, r.dates)); ul.append(li); }); nodes.push(ul);
        if (!fl.own) nodes.push(note("The Atlas has not yet mapped who ruled this exact place by date, so this is the country’s history, not a claim about " + nm + "."));
      }
      var row2 = mk("div", "ra-ask-row"); row2.append(link("Open the page for " + nm, BASE + "place/" + row[0] + "/", "ra-ask-b"));
      if (fl.href) row2.append(link("The flags of " + (fl.name || "the country"), fl.href, "ra-ask-b g"));
      nodes.push(row2); render(nodes);
    }).catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }
  function oldNamesAnswer(row, question) {
    curIntent = "oldname";
    var mine = ++token, yrs = parseYears(question);
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    return Promise.all([fetchJson("p/" + encodeURIComponent(row[0]) + ".json"), datedNames()]).then(function (res) {
      if (mine !== token) return;
      var d = (res[1].places || []).filter(function (x) { return x.id === row[0]; })[0], a = nameAnswer(res[0], d, yrs), nodes = [head(question)];
      if (!a.plain.length && !a.dated.length) {
        var p0 = mk("p"); p0.append(mk("b", null, "The Atlas holds no other names for " + a.name + " yet."));
        nodes.push(p0, note("That is a gap in this map. A place can have been written other ways in its registers."));
      } else {
        if (a.dated.length) {
          var p1 = mk("p"); p1.append(mk("b", null, a.name + (yrs ? " in " + yearsText(yrs) + " was called:" : " has also been called:"))); nodes.push(p1);
          var ul = mk("ul"); a.dated.slice(0, 10).forEach(function (n) { var li = mk("li"); if (n.url) { var l = link(n.name, n.url); l.target = "_blank"; l.rel = "noopener"; li.append(l); } else li.append(n.name); li.append(mk("span", null, [n.years, n.lang, n.status === "lead" ? "named by a source, undated" : ""].filter(Boolean).join(" · "))); ul.append(li); }); nodes.push(ul);
        }
        if (a.plain.length) { var p2 = mk("p"); p2.append(mk("b", null, "Also written: "), a.plain.slice(0, 12).join(", ") + "."); nodes.push(p2); }
      }
      var row2 = mk("div", "ra-ask-row"); row2.append(link("Open the page for " + a.name, BASE + "place/" + row[0] + "/", "ra-ask-b")); nodes.push(row2); render(nodes);
    }).catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }
  function sameCard(question, r) {
    curIntent = r.kind === "surname" ? "surname" : "same";
    var nodes = [head(question)], p = mk("p");
    if (r.kind === "surname") return surnameCard(question, { family: r.family });
    if (r.asked.length >= 2 && r.same) {
      var weak = r.statuses.indexOf("lead") >= 0;
      p.append(mk("b", null, weak ? "The Atlas lists " + r.asked[0] + " and " + r.asked[1] + " as forms of one name, " + r.canon + ", but as a lead, not seen on a record." : "Yes: the Atlas lists " + r.asked[0] + " and " + r.asked[1] + " as forms of one name, " + r.canon + "."));
    } else if (r.asked.length >= 2) {
      p.append(mk("b", null, "The Atlas does not list " + r.asked[0] + " and " + r.asked[1] + " as one name."));
      nodes.push(p, note("That is not the same as saying they are different: it holds no evidence either way. Ask about each on its own to see its forms."));
      p = null;
    } else p.append(mk("b", null, r.asked[0] + " is listed under the name " + r.canon + "."));
    if (p) nodes.push(p);
    if (r.same || r.asked.length < 2) {
      nodes.push(mk("p", null, "Its forms: " + r.forms.join(", ") + (r.moreForms ? " and " + r.moreForms + " more" : "") + "."));
      nodes.push(note("Each form is marked on the name page as seen on a record, a rule or a lead."));
    }
    var row2 = mk("div", "ra-ask-row"); row2.append(link("Every way to spell it", BASE + "your-name/?name=" + encodeURIComponent(r.asked[0]), "ra-ask-b")); nodes.push(row2);
    return nodes;
  }
  function surnameCard(question, hit) {
    curIntent = "surname";
    var a = surnameAnswer(hit.family), nodes = [head(question)], p = mk("p");
    p.append(mk("b", null, "The Atlas does not say where the name " + a.name + " comes from: it holds no name origins."));
    nodes.push(p, note("What it does hold is how the name has been written, each spelling with the record or the family's word behind it."));
    if (a.same.length) nodes.push(mk("p", null, "Written as one family: " + a.same.join(", ") + "."));
    if (a.met.length) nodes.push(mk("p", null, "Also met on records of this family: " + a.met.slice(0, 14).join(", ") + (a.met.length > 14 ? " and " + (a.met.length - 14) + " more" : "") + "."));
    if (a.notSame.length) nodes.push(mk("p", null, "Not the same name: " + a.notSame.slice(0, 6).join(", ") + "."));
    var r = mk("div", "ra-ask-row");
    r.append(link("Every spelling and where " + a.name + " is found", BASE + "surname/" + a.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-") + "/", "ra-ask-b"),
             link("All the name families", BASE + "surname-families/#" + a.id, "ra-ask-b g"));
    nodes.push(r); return nodes;
  }
  /* THE LAST RESORT (3 Dec 2026): when no exact rule fits, the reader may press «Ask Claude». That sends THIS ONE QUESTION, and nothing else, through
     ai.recordatlas.org (which keeps counts, never text) to Claude. It is a button and a sentence of consent, never automatic, and it works only on
     recordatlas.org (the Worker answers no other origin). The answer says it is an AI's and may be wrong; its pointers are pages the Worker checked. */
  var AI_BASE = "https://ai.recordatlas.org", AI_SITEKEY = "0x4AAAAAAF2I0BQDrTvBa0pm";
  function aiReachable() { return !!window.__raAiAnyHost || /(^|\.)recordatlas\.org$/.test(location.hostname); }
  function botToken(host) {
    return new Promise(function (ok, fail) {
      var tok = null, err = null, n = 0;
      function draw() {
        try { window.turnstile.render(host, { sitekey: AI_SITEKEY, theme: "auto", callback: function (t) { tok = t; }, "error-callback": function (c) { err = String(c || "x"); } }); }
        catch (e) { err = "x"; }
      }
      window.__raAskTs = draw;
      if (window.turnstile) draw();
      else { var sc = document.createElement("script"); sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__raAskTs"; sc.async = true; sc.onerror = function () { err = "x"; }; document.head.appendChild(sc); }
      var t = setInterval(function () {
        if (tok) { clearInterval(t); ok(tok); }
        else if (err) { clearInterval(t); fail(new Error("The bot check could not connect. Reload the page and try again.")); }
        else if (++n > 120) { clearInterval(t); fail(new Error("The bot check is taking too long. Reload the page and try again.")); }
      }, 250);
    });
  }
  function claudeAnswer(question) {
    curIntent = "claude";
    var mine = ++token, host = mk("div", "ra-ask-ts");
    render([head(question), mk("p", null, "Asking Claude…"), host]);
    botToken(host).then(function (tok) {
      return fetch(AI_BASE + "/v1/ask", { method: "POST", headers: { "Content-Type": "application/json", "X-Turnstile": tok }, body: JSON.stringify({ question: question }) });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (mine !== token) return;
        if (!r.ok || !j.result || !j.result.answer) { curIntent = "none"; render([head(question), mk("p", null, (j && j.error) || "Claude could not answer just now. Try again in a minute."), (function () { var rw = mk("div", "ra-ask-row"); rw.append(link("How to search", BASE + "how-to-search/", "ra-ask-b g")); return rw; })()]); return; }
        var a = j.result, nodes = [head(question)], p = mk("p"); p.append(mk("b", null, a.answer)); nodes.push(p);
        nodes.push(note((a.sure ? "" : "Claude was not sure. ") + "This was written by an AI, Claude, from your question alone. It has not looked anything up in the Atlas and it can be wrong."));
        if (a.pages && a.pages.length) { var rw = mk("div", "ra-ask-row"); a.pages.forEach(function (pg) { rw.append(link(pg.title, BASE + String(pg.path).replace(/^\//, ""), "ra-ask-b g")); }); nodes.push(rw); }
        render(nodes);
      });
    }).catch(function (e) { if (mine === token) { curIntent = "none"; render([head(question), mk("p", null, (e && e.message) || "Claude could not be reached just now. Try again in a minute."), mk("p", "ra-ask-mono", "Nothing was sent.")]); } });
  }
  function noPlace(question) {
    curIntent = "none";
    var rw = mk("div", "ra-ask-row");
    if (aiReachable()) { var b = mk("button", "ra-ask-b", "Ask Claude"); b.type = "button"; b.addEventListener("click", function () { claudeAnswer(question); }); rw.append(b); }
    rw.append(link("How to search", BASE + "how-to-search/", "ra-ask-b g"));
    var nodes = [head(question), (function () { var p = mk("p"); p.append(mk("b", null, "I could not find a place in that question.")); return p; })(),
                 note("Try the place on its own in the box, such as Senj, or name the place and the years: Senj 1950s."), rw];
    if (aiReachable()) nodes.push(note("Or ask Claude, an AI. Pressing the button sends this question, and nothing else, to Claude through ai.recordatlas.org, which keeps no text. Please leave out the names of living people."));
    render(nodes);
  }
  function doAsk() {
    var question = q.value.trim(); if (!question) return;
    var mine = ++token;
    render([head(question), mk("p", null, "Looking in the Atlas…")]);
    var surnames = function () { return fetchJson("surname-families.json").then(function (d) { return findSurname(d.rows || [], question); }).catch(function () { return null; }); };
    var placeFirst = isFlagQuestion(question) || isGraveQuestion(question) || isRulerQuestion(question) || isOldNameQuestion(question);
    var nameFirst = !placeFirst && (isNameQuestion(question) || isSameQuestion(question));
    var early = function () {
      if (!nameFirst) return Promise.resolve(null);
      if (isSameQuestion(question)) {
        return Promise.all([givenIndex().catch(function () { return {}; }), fetchJson("surname-families.json").then(function (d) { return d.rows || []; }).catch(function () { return []; })]).then(function (r) { return sameNames(r[0], r[1], question); });
      }
      return surnames().then(function (h) { return h ? { kind: "surname", family: h.family } : null; });
    };
    early().then(function (sHit) {
      if (mine !== token) return;
      if (sHit) { render(sHit.kind === "surname" && !isSameQuestion(question) ? surnameCard(question, { family: sHit.family }) : sameCard(question, sHit)); return null; }
      return placeIndex().then(function (by) { return { by: by }; });
    }).then(function (st) {
      if (!st || mine !== token) return;
      var by = st.by, hit = findPlace(by, question);
      if (!hit) {
        return (nameFirst ? Promise.resolve(null) : surnames()).then(function (sHit) {
          if (mine !== token) return;
          if (sHit) { render(surnameCard(question, sHit)); return; }
          if (isFlagQuestion(question)) {
            return fetchJson("country-flags.json").then(function (d) { return countryFor(question, Object.keys(d)); }).catch(function () { return null; }).then(function (slug) {
              if (mine !== token) return;
              if (slug) { countryFlagAnswer(slug, question); return; }
              noPlace(question);
            });
          }
          noPlace(question);
        });
      }
      if (hit.rows.length === 1) { placeAnswer(hit.rows[0], question); return; }
      curIntent = "pick";
      var ul = mk("ul"), nodes = [head(question), (function () { var p = mk("p"); p.append(mk("b", null, "More than one place is called " + shortName(hit.rows[0][1]) + ". Which do you mean?")); return p; })()];
      hit.rows.slice(0, 8).forEach(function (r) {
        var li = mk("li"), b = mk("button", "ra-ask-link", shortName(r[1]) + (r[4] || r[3] ? ", " + (r[4] || r[3]) : "") + ", " + r[2]); b.type = "button";
        b.style.cssText = "background:none;border:0;padding:0;font:inherit;cursor:pointer;text-align:left;text-decoration:underline";
        b.addEventListener("click", function () { placeAnswer(r, question); }); li.append(b); ul.append(li);
      });
      nodes.push(ul); render(nodes);
    }).catch(function () { if (mine === token) render([head(question), mk("p", null, "The Atlas could not be reached just now. Try again in a moment.")]); });
  }

  function leave() { qMode = false; token++; ask.hidden = true; card.hidden = true; card.textContent = ""; find.classList.remove("ra-ask-on"); shownFor = ""; }
  ask.addEventListener("click", doAsk);

  /* A question is taken out of the place search, the way a story is: the map's own answer card would say "No places of that name here yet". */
  q.addEventListener("input", function (e) {
    if (resetting) return;   /* our own empty value for the map's search, not typing */
    var v = q.value;
    if (looksLikeQuestion(v, window.raLooksLikeStory)) {
      e.stopImmediatePropagation();
      if (!qMode) {
        qMode = true; ask.hidden = false; find.classList.add("ra-ask-on");
        var a = q.selectionStart, b = q.selectionEnd; var held = v;
        resetting = true;
        try {
          q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true }));
          q.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
        } finally { resetting = false; q.value = held; }
        try { q.setSelectionRange(a, b); } catch (err) { /* no selection on this type */ }
        var sug = document.getElementById("ra-sug"); if (sug) { sug.hidden = true; sug.innerHTML = ""; }
        var rc = document.getElementById("ra-recent"); if (rc) rc.hidden = true;
      }
      clearTimeout(q._t); clearTimeout(q._tf); clearTimeout(q._r);
      if (v.trim() !== shownFor) showIntro();
    } else if (qMode) leave();
  }, true);
  q.addEventListener("keydown", function (e) {
    if (resetting) return;
    if (qMode && e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.stopImmediatePropagation(); doAsk(); }
    else if (qMode && e.key === "Escape") { leave(); }
  }, true);
})(typeof window !== "undefined" ? window : globalThis);
