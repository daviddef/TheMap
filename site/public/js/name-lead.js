/* COULD BE FROM: a lead for a name no register we hold lists, and where to look next (David, 4 Dec 2026: «loosen our floor and introduce a "could be … from …"
   so it really guides records finding»).

   THE FLOOR IS LOOSER, THE LABEL IS NOT. A surname's country is read from national registers, and the registers cut off rare names (INSEE keeps 20 or more births,
   Ireland 10 or more, Norway 200 or more) and exist for 13 countries only, so Selaj, which is Albanian, is in none of them. This file guesses from the SHAPE of the
   name (a language's usual ending) and says so: «could be», a lead, never a finding, never written into a data row. Each rule is computed from the word, nothing
   about a person, nothing stored. The same classic script is read by the map's name card and by Say your name, and by the tests.

   FIVE LEVELS, each shown by name wherever an answer is given (LEVELS): register, record, reference, reported, lead. Only a lead is made here.
   LINKS ONLY for MyHeritage, Forebears and Acta Croatica: their data is theirs; a link to the page for this name is a signpost and copies nothing. */
(function (root) {
  "use strict";
  var LEVELS = [
    { id: "register", label: "Register", gloss: "a national statistics office counted the name, place by place" },
    { id: "record", label: "Record", gloss: "met on a register or index one of the family archives has read" },
    { id: "reference", label: "Reference", gloss: "a published dictionary or directory says so, with the citation shown" },
    { id: "reported", label: "Reported", gloss: "a reader told us where they have seen the name; kept apart and never mixed into the levels above" },
    { id: "lead", label: "Lead", gloss: "guessed from the shape of the name or from a look-alike; a place to start, not a finding" }
  ];
  var CC = { AL: "Albania", XK: "Kosovo", ME: "Montenegro", MK: "North Macedonia", GR: "Greece", IT: "Italy", HR: "Croatia", BA: "Bosnia and Herzegovina", RS: "Serbia",
    SI: "Slovenia", PL: "Poland", UA: "Ukraine", BY: "Belarus", LT: "Lithuania", CZ: "Czechia", SK: "Slovakia", RU: "Russia", BG: "Bulgaria", DK: "Denmark", NO: "Norway",
    SE: "Sweden", IS: "Iceland", ES: "Spain", PT: "Portugal", CY: "Cyprus", AM: "Armenia", TR: "Turkey", AZ: "Azerbaijan", DE: "Germany", AT: "Austria", CH: "Switzerland",
    RO: "Romania", MD: "Moldova", HU: "Hungary", IE: "Ireland", GB: "the United Kingdom", GE: "Georgia", FI: "Finland", NL: "the Netherlands", BE: "Belgium", FR: "France" };
  /* The order is the order of the shape's own claim: the language's heartland first. `min` is the shortest whole word the rule will speak about. */
  var SHAPES = [
    { id: "albanian-aj", re: /aj$/, min: 5, end: "-aj", lang: "Albanian", cc: ["AL", "XK", "ME", "MK", "IT", "GR"],
      what: "Names ending -aj are usually Albanian: the homeland is Albania and Kosovo, with Albanian families also in Montenegro, North Macedonia, Greece and Italy. The same letters end a few Polish names, so check the spelling on the record." },
    { id: "south-slavic-ic", re: /(ić|ič|ovic|evic|ovich|evich|itch|itsch|vics)$/, min: 5, end: "-ić", lang: "South Slavic", cc: ["HR", "BA", "RS", "ME", "SI"],
      what: "-ić is Croatian, Bosnian, Serbian or Montenegrin, -ič is Slovene. A clerk or an immigration officer wrote it -ich, -itch, -ics or -itsch (the Atlas's respelling rules list these)." },
    { id: "polish-ski", re: /(ski|ska|cki|cka|dzki|wicz|owicz)$/, min: 5, end: "-ski", lang: "Polish", cc: ["PL", "UA", "BY", "LT"],
      what: "-ski, -cki and -wicz are the usual Polish endings; the same families turn up in Ukraine, Belarus and Lithuania, where the border moved over them." },
    { id: "czech-slovak", re: /(ský|ská|ová)$/, min: 5, end: "-ský", lang: "Czech or Slovak", cc: ["CZ", "SK"],
      what: "-ský, -ská and -ová are Czech or Slovak; -ová is the feminine form of a surname." },
    { id: "east-slavic-ov", re: /(ov|ova|ev|eva|enko|chuk)$/, min: 5, end: "-ov", lang: "East Slavic", cc: ["RU", "UA", "BG", "BY", "MK"],
      what: "-ov and -ev are Russian or Bulgarian, -enko and -chuk Ukrainian." },
    { id: "scandinavian", re: /(sen|ssen|sson|gaard|gård)$/, min: 5, end: "-sen", lang: "Scandinavian", cc: ["DK", "NO", "SE", "IS"],
      what: "-sen is Danish or Norwegian, -sson Swedish or Icelandic: «son of»." },
    { id: "iberian-ez", re: /ez$/, min: 5, end: "-ez", lang: "Spanish", cc: ["ES", "PT"],
      what: "-ez means «son of» in Spanish, and the name travelled to Latin America with the families." },
    { id: "italian-plural", re: /(ini|etti|elli|ucci)$/, min: 5, end: "-ini", lang: "Italian", cc: ["IT", "CH"],
      what: "-ini, -etti, -elli and -ucci are Italian plurals, common in Tuscany, Lombardy and the Veneto." },
    { id: "greek", re: /(opoulos|idis|ides|akis)$/, min: 6, end: "-opoulos", lang: "Greek", cc: ["GR", "CY"],
      what: "-opoulos, -idis and -akis are Greek, the last mostly Cretan." },
    { id: "armenian", re: /(yan|ian)$/, min: 6, end: "-yan", lang: "Armenian", cc: ["AM"],
      what: "-yan or -ian is the Armenian family ending, and the families spread worldwide after 1915." },
    { id: "turkic", re: /(oglu|oğlu)$/, min: 6, end: "-oğlu", lang: "Turkish", cc: ["TR", "AZ"],
      what: "-oğlu is Turkish or Azerbaijani: «son of»." },
    { id: "german", re: /(mann|stein|berg|baum|feld|thal|dorf|bauer|schmidt)$/, min: 6, end: "-mann", lang: "German", cc: ["DE", "AT", "CH"],
      what: "These endings are German, Austrian or Swiss, and many are also Ashkenazi Jewish names." },
    { id: "romanian", re: /(escu|eanu)$/, min: 6, end: "-escu", lang: "Romanian", cc: ["RO", "MD"],
      what: "-escu and -eanu are Romanian." },
    { id: "hungarian", re: /(ffy|ssy|nyi)$/, min: 5, end: "-nyi", lang: "Hungarian", cc: ["HU"],
      what: "-ffy, -ssy and -nyi are Hungarian noble or place-name endings." },
    { id: "finnish", re: /nen$/, min: 6, end: "-nen", lang: "Finnish", cc: ["FI"],
      what: "-nen is the Finnish family ending." },
    { id: "georgian", re: /(shvili|dze|adze)$/, min: 6, end: "-shvili", lang: "Georgian", cc: ["GE"],
      what: "-shvili and -dze are Georgian." },
    { id: "gaelic", re: /^(mc|mac|o')/, min: 5, end: "Mc-", lang: "Gaelic", cc: ["IE", "GB"],
      what: "Mc-, Mac- and O' begin Irish and Scottish names." }
  ];
  function fold(s) { return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[đ]/g, "d").replace(/[^a-z0-9']/g, ""); }
  function low(s) { return String(s || "").normalize("NFC").toLowerCase().replace(/[^\p{L}']/gu, ""); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* The shapes a name has, strongest first (the longest ending that matched). */
  function couldBe(name) {
    var w = low(name), f = fold(name), out = [];
    if (!w) return out;
    SHAPES.forEach(function (r) {
      if (w.length < r.min) return;
      if (r.re.test(w) || r.re.test(f)) out.push(r);
    });
    return out.slice(0, 3);
  }
  function countryName(cc) { return CC[cc] || cc; }

  /* Where else to look, as links only. Acta Croatica holds Croatian surnames only, so it is offered when the name could be South Slavic or is written with a Croatian letter. */
  function elsewhere(name, forms) {
    var w = low(name), f = fold(name); if (!f) return [];
    var croat = (forms || []).concat([name]).filter(function (x) { return /[šćčžđ]/i.test(x); })[0];
    var slav = couldBe(name).some(function (r) { return r.cc.indexOf("HR") > -1 || r.cc.indexOf("SI") > -1; });
    var out = [
      { id: "myheritage", label: "MyHeritage", url: "https://lastnames.myheritage.com/last-name/" + encodeURIComponent(f), note: "last-name pages, worldwide" },
      { id: "forebears", label: "Forebears", url: "https://forebears.io/surnames/" + encodeURIComponent(f), note: "how common, and in which countries" }
    ];
    if (slav || croat) out.push({ id: "acta", label: "Acta Croatica", url: "https://actacroatica.com/en/surname/" + encodeURIComponent(cap(croat || w)) + "/", note: "Croatian surnames, with places" });
    return out;
  }

  var coverage = null;
  function loadCoverage(base) {
    if (coverage) return coverage;
    coverage = fetch(String(base || "/").replace(/\/?$/, "/") + "coverage-by-country.json").then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return (d && d.countries) || {}; }).catch(function () { return {}; });
    return coverage;
  }

  function levelsHtml() {
    return '<ul class="ra-lvls">' + LEVELS.map(function (l) { return '<li><b class="ra-lvl ra-lvl-' + l.id + '">' + esc(l.label) + "</b> " + esc(l.gloss) + "</li>"; }).join("") + "</ul>";
  }
  function tag(id) {
    var l = LEVELS.filter(function (x) { return x.id === id; })[0];
    return l ? '<span class="ra-lvl ra-lvl-' + l.id + '" title="' + esc(l.gloss) + '">' + esc(l.label) + "</span>" : "";
  }

  /* ITS OWN STYLES, scoped to .ra-lead, so the same block looks right in the map's card and on the Say your name page. Colours come from the page's own
     variables with a plain fallback; the level tags carry their meaning in words, never in colour alone. */
  var CSS = ".ra-lead{margin:10px 0;padding:10px 12px;border:1px solid var(--rule,#d9d4c7);border-radius:12px;background:var(--ground,transparent);font-size:.92rem;line-height:1.45}" +
    ".ra-lead h4{margin:8px 0 2px;font-size:1rem;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}.ra-lead h4 span{font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;opacity:.7}" +
    ".ra-lead p{margin:4px 0}.ra-lead .ra-nc-k{font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;opacity:.8}" +
    ".ra-lead-cc{display:flex;flex-wrap:wrap;gap:4px 6px}.ra-lead-c{display:inline-block;padding:1px 10px;border:1px solid var(--rule,#d9d4c7);border-radius:999px;text-decoration:none;color:inherit}" +
    ".ra-lead a.ra-lead-c{color:var(--accent,#1f6f8b)}.ra-lead-c.is-none{opacity:.65;border-style:dashed}" +
    ".ra-lvl{display:inline-block;padding:0 7px;margin-right:4px;border:1px solid currentColor;border-radius:6px;font-size:.7rem;letter-spacing:.05em;text-transform:uppercase;font-weight:600;opacity:.85}" +
    ".ra-lvl-lead{border-style:dashed}.ra-lvls{margin:4px 0 0;padding-left:0;list-style:none}.ra-lvls li{margin:4px 0}.ra-lead .ra-how summary{cursor:pointer;font-size:.8rem;opacity:.8}";
  function ensureCss() {
    try {
      if (typeof document === "undefined" || document.getElementById("ra-lead-css")) return;
      var s = document.createElement("style"); s.id = "ra-lead-css"; s.textContent = CSS; document.head.appendChild(s);
    } catch (e) { /* the block still reads, just plainer */ }
  }

  /* The block: could be from, with where to look and how much of it this atlas holds; and the look-elsewhere links. */
  function build(name, opts) {
    opts = opts || {};
    var base = String(opts.base || "/").replace(/\/?$/, "/"), shapes = couldBe(name), links = elsewhere(name, opts.forms);
    ensureCss();
    return loadCoverage(base).then(function (cov) {
      var h = '<div class="ra-nc ra-lead">';
      if (shapes.length) {
        h += '<p class="ra-nc-k">' + tag("lead") + " Could be from</p>";
        shapes.forEach(function (r) {
          h += '<div class="ra-nc-u"><h4>' + esc(r.lang) + "<span>" + esc(r.end) + '</span></h4><p class="ra-nc-n">' + esc(r.what) + "</p>";
          h += '<p class="ra-nc-n">' + esc("Where to look in this atlas:") + "</p><p class=\"ra-nc-f ra-lead-cc\">";
          r.cc.forEach(function (cc) {
            var c = cov[cc];
            h += c && c.volumes ? '<a class="ra-lead-c" href="' + esc(base + "country/" + cc.toLowerCase() + "/") + '"><b>' + esc(countryName(cc)) + "</b> " + Number(c.volumes).toLocaleString("en-GB") + " volumes</a>"
              : '<span class="ra-lead-c is-none"><b>' + esc(countryName(cc)) + "</b> no register volumes here yet</span>";
          });
          h += "</p></div>";
        });
        h += '<p class="ra-nc-n">' + esc("A guess from the shape of the name, never a finding: no register we hold lists it, and families move. It tells you where to start looking, and a record is what settles it.") + "</p>";
      }
      if (links.length) {
        h += '<div class="ra-nc-u"><h4>Look elsewhere<span>link only</span></h4><p class="ra-nc-n">Not in this atlas\'s data. These sites may hold the name; nothing from them is copied here.</p><p class="ra-nc-f">' +
          links.map(function (l) { return '<a class="ra-lead-c" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(l.label) + "</b> " + esc(l.note) + "</a>"; }).join("") + "</p></div>";
      }
      h += '<details class="ra-how"><summary>How sure is each answer?</summary>' + levelsHtml() + "</details></div>";
      return h;
    });
  }
  /* For a page that writes its own HTML: put the block in an empty element once it is built. */
  function fill(el, name, opts) {
    if (!el) return Promise.resolve();
    return build(name, opts).then(function (h) { el.innerHTML = h; });
  }
  var api = { LEVELS: LEVELS, SHAPES: SHAPES, couldBe: couldBe, elsewhere: elsewhere, build: build, fill: fill, tag: tag, levelsHtml: levelsHtml, countryName: countryName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raNameLead = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
