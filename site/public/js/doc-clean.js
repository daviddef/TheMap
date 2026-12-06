/* WHAT A READ DOCUMENT NEEDS BEFORE IT IS SHOWN. The reader (ai.recordatlas.org, "document") returns the page as Claude saw it. Three things in
   that answer are true to the page and wrong for the Atlas, and are put right here, in the browser, before anything is drawn:

   1. DITTO MARKS. A column of names with « " » or «ditto» under the first row means the first row's value. The reader copies the mark, so a page
      of one village came out as a place called "ditto". resolveDitto gives each row the value above it.
   2. THE LANGUAGE the writing is in, which the person asked about («is this in German?»). languageOf takes it from what the reader said about the
      page, or from the printed words, and says nothing if neither tells.
   3. WHAT KIND OF PAGE IT IS and what that means for the search: kindsFor and erasFor read doc-kinds.json, a small hand-written table in which
      every row carries its source. A kind that is not in the table says nothing; it is never guessed.

   Pure and small; classic script, also loaded by the tests. Nothing here sends anything anywhere. */
(function (root) {
  "use strict";
  var FIELDS = ["residence", "occupation", "birthplace", "born", "age"];
  /* a mark that stands for «the same as above»: the word, a quotation mark, two commas, or the mark with what it stands for in brackets */
  var DITTO = /^\s*(?:ditto|dito|do\.?|dto\.?|idem|id\.|isto|"+|″+|„+|“+|”+|〃|,,+|''+|’’+)\s*(?:\(\s*([^)]*?)\s*\))?\s*$/i;
  /* a mark followed by what it stands for, in words: «ditto, i.e. Stupovača», «ditto: Stupovača», «do. = Stupovača». The part after the mark is the value. */
  var DITTO_SAYS = /^\s*(?:ditto|dito|idem|dto\.?)\s*[,;:=]\s*(?:i\.\s?e\.?,?|that is,?|namely|=)?\s*(\S.*?)\s*$/i;

  function isDitto(v) { return typeof v === "string" && (DITTO.test(v) || /^\s*ditto\s*[,;:=]/i.test(v)); }
  /* the value a ditto cell stands for when the cell says it itself; "" when it only points up */
  function saidValue(v) { var m = DITTO.exec(v); if (m) return (m[1] || "").trim(); m = DITTO_SAYS.exec(v); return m ? m[1].trim() : null; }
  /* «ditto (Stupovaca)» inside a longer line: keep what the mark stands for, drop the word */
  function inner(v) { return String(v || "").replace(/\bditto\s*\(\s*([^)]*?)\s*\)/gi, "$1").replace(/\bditto\s*[,;:]\s*(?:i\.\s?e\.?,?\s*)?/gi, "").replace(/\s{2,}/g, " ").trim(); }

  function resolveDitto(doc) {
    doc = doc || {}; var last = Object.create(null), n = 0;
    (doc.persons || []).forEach(function (p) {
      var d = p && p.details; if (!d) return;
      FIELDS.forEach(function (k) {
        var v = d[k]; if (typeof v !== "string" || !v.trim()) return;
        var said = saidValue(v);
        if (said !== null) { var r = said || last[k] || ""; d[k] = r; n++; if (r) last[k] = r; }
        else last[k] = inner(v), d[k] = last[k];
      });
      if (typeof d.other === "string") d.other = inner(d.other);
    });
    (doc.fields || []).forEach(function (f) { if (f && typeof f.value === "string") f.value = inner(f.value); });
    if (doc.places_named) doc.places_named = doc.places_named.filter(function (x) { return !isDitto(String(x || "")); });
    doc._sameAbove = n;
    return doc;
  }

  var LANGS = "German|Latin|Italian|Hungarian|Croatian|Serbian|Czech|Polish|Slovene|Slovenian|Slovak|Romanian|Greek|Hebrew|Yiddish|French|Spanish|Portuguese|Dutch|Swedish|Norwegian|Danish|Russian|Ukrainian|English|Irish|Welsh|Turkish|Albanian|Bulgarian|Church Slavonic";
  var SAYS = new RegExp("\\b(" + LANGS + ")(?:-|\\s)language\\b|\\b(?:written|printed|worded|headed)\\s+in\\s+(?:old\\s+|Gothic\\s+|Kurrent\\s+)?(" + LANGS + ")\\b|\\b(" + LANGS + ")\\s+(?:script|handwriting|Kurrent|Gothic)\\b", "i");
  /* printed words that only one language prints, for a page whose reading does not name it */
  var PRINTED = [
    [/\b(Parzelle|Eigenth[uü]mer|Wohnort|Zuname|Hausnummer|Grundst[uü]ck|Geburts|Taufe|Trauung|Sterbe)\w*/i, "German"],
    [/\b(natus|baptizatus|baptizata|matrimonio|copulati|defunctus|sepultus|patrinus)\b/i, "Latin"]
  ];
  function words(doc) { return [doc.doc_type, doc.title_as_printed, doc.issuer, doc.what_it_is, doc.legibility].filter(Boolean).join(" \n "); }
  function languageOf(doc) {
    doc = doc || {}; var t = words(doc), m = SAYS.exec(t);
    if (m) { var w = m[1] || m[2] || m[3]; return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
    var all = t + " " + (doc.fields || []).map(function (f) { return (f.label || "") + " " + (f.value || ""); }).join(" ");
    for (var i = 0; i < PRINTED.length; i++) if (PRINTED[i][0].test(all)) return PRINTED[i][1];
    return "";
  }

  /* doc-kinds.json: {kinds:[{id, match, title, what, look[], where[{provider, why}], source{label,url}}], eras:[{id, match, before, text, source}]} */
  function haystack(doc) { return words(doc) + " " + (doc.places_named || []).join(" ") + " " + (doc.persons || []).map(function (p) { return (p.role || "") + " " + ((p.details || {}).occupation || ""); }).join(" ") + " " + (doc.fields || []).map(function (f) { return (f.label || "") + " " + (f.value || ""); }).join(" "); }
  function kindsFor(doc, table) {
    var h = haystack(doc || {});
    return ((table && table.kinds) || []).filter(function (k) { try { return new RegExp(k.match, "i").test(h); } catch (e) { return false; } });
  }
  function erasFor(doc, table) {
    var h = haystack(doc || {});
    return ((table && table.eras) || []).filter(function (k) { try { return new RegExp(k.match, "i").test(h); } catch (e) { return false; } });
  }
  /* what the page itself says about a person when only a surname is on it: the question «is this my grandfather?» cannot be answered from it */
  function givenNameSaid(p) { var w = String((p && p.name_as_written) || "").trim().split(/\s+/).filter(Boolean); return w.length > 1; }

  var api = { isDitto: isDitto, resolveDitto: resolveDitto, languageOf: languageOf, kindsFor: kindsFor, erasFor: erasFor, givenNameSaid: givenNameSaid };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raDocClean = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
