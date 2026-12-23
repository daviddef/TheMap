/* THE MAIN PAGE'S SEARCH, by use case (13 Dec 2026): thirteen searches typed into the real box found five that answered badly.
   «Croatia» framed one forest in Lika and said «No volumes recorded here yet»; «1905» and «zzzzqq» both said the map has a gap; the story «left Dalmatia for
   Chile» went TO Dalmatia, Pennsylvania; «Ivan» listed 68 places and nothing of the name; «Fiume» listed Castellafiume first and did not say it is Rijeka's old name.
   The decisions are pure and live in public/js/main-search-kit.js; the wiring (that the page asks them) is held by reading the source. Every name below is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), "utf8");
const K = (() => { const m = { exports: {} }; new Function("module", "window", read("../public/js/main-search-kit.js"))(m, undefined); return m.exports; })();
const MAP = read("../src/components/RecordMap.astro");
const DRAWER = read("../public/js/story-drawer.js");

/* ---- 1. a country typed is the country ---- */
const COUNTRIES = [{ n: "Valdoria", cc: "VD", y: 45, x: 15 }, { n: "Côte Lumière", cc: "CL", y: 5, x: -5 }, { n: "Marenza", cc: "MZ", y: 50, x: 9 }];
test("a country's whole name, in any case or accent, is that country", () => {
  assert.equal(K.countryNamed("Valdoria", COUNTRIES).cc, "VD");
  assert.equal(K.countryNamed("  valdoria ", COUNTRIES).cc, "VD");
  assert.equal(K.countryNamed("cote lumiere", COUNTRIES).cc, "CL");
});
test("a part of a country's name, a two-letter code and a place are not the country", () => {
  assert.equal(K.countryNamed("Valdor", COUNTRIES), null);
  assert.equal(K.countryNamed("vd", COUNTRIES), null, "«de» and «it» are words, not countries");
  assert.equal(K.countryNamed("Valdoria City", COUNTRIES), null);
  assert.equal(K.countryNamed("", COUNTRIES), null);
});
test("the map answers a country typed with the country, before it frames places or opens a lone match", () => {
  const at = MAP.indexOf("window.raMainSearch.countryNamed(t, cpts)");
  assert.ok(at > 0, "apply() asks whether the typed name is a country");
  const frame = MAP.indexOf("map.fitBounds(L.latLngBounds(frame.map", at);
  assert.ok(frame > at, "and does so before the places that match are framed");
  const block = MAP.slice(at, at + 700);
  assert.match(block, /elsewhere\(/, "the country answer is elsewhere()'s: its card, its outline");
  assert.match(MAP, /await showCountries\(\[\{ cc: hitCC\.cc[\s\S]{0,400}map\.setView\(\[hitCC\.y, hitCC\.x\], 5\)/, "a country whose outline did not arrive is still framed");
});
test("a place of the country's own name is offered as a line, only when it holds books", () => {
  assert.match(MAP, /function sameNameNote\(c, t\)/);
  assert.match(MAP, /sameNameNote\(ctryExact, t\)/);
  assert.match(MAP, /\(p\.v \|\| 0\) \|\| \(p\.c \|\| 0\)/);
});

/* ---- 2. a year and a word that is not a name ---- */
test("a lone year, or a range of years, is a year; nothing else is", () => {
  assert.deepEqual(K.yearQuery("1905"), [1905, 1905]);
  assert.deepEqual(K.yearQuery(" 1910 - 1905 "), [1905, 1910], "the handles may be given either way round");
  assert.equal(K.yearQuery("1200"), null, "before the Year control's first year");
  assert.equal(K.yearQuery("2099"), null);
  assert.equal(K.yearQuery("12345"), null);
  assert.equal(K.yearQuery("Valmora 1905"), null);
});
test("a mash of letters does not look like a place name; real names, short, long and vowelless, do", () => {
  for (const w of ["zzzzqq", "asdfghj", "qqqq", "xkcdqzwv", "Q"]) assert.equal(K.looksLikePlaceName(w), false, w);
  for (const w of ["Valmora", "Brno", "Krk", "Pszczyna", "Trst", "Gračišće", "Saint-Valoire", "St. Marenza", "Ōtorohanga"]) assert.equal(K.looksLikePlaceName(w), true, w);
});
test("the dead end is told apart: a year, a word that is not a name, a name that may be a real place", () => {
  assert.deepEqual(K.deadEnd("1905"), { kind: "year", years: [1905, 1905] });
  assert.equal(K.deadEnd("zzzzqq").kind, "nothing");
  assert.equal(K.deadEnd("Valmora").kind, "place");
});
test("the page words each dead end, and a year hands itself to the Year control", () => {
  assert.match(MAP, /function deadEndHtml\(de, term\)/);
  assert.match(MAP, /is a year, not a place\./);
  assert.match(MAP, /class="ra-year-to" data-a=/);
  assert.match(MAP, /Nothing on this map matches/);
  assert.match(MAP, /Check the spelling, or try it another way:/);
  assert.match(MAP, /As a surname:[\s\S]{0,300}your-name\/\?q=/);
  assert.match(MAP, /As a story:[\s\S]{0,200}"read\/"/);
  const yt = MAP.indexOf('closest(".ra-year-to")');
  assert.ok(yt > 0);
  const handler = MAP.slice(yt, yt + 700);
  assert.match(handler, /yon\.checked = true/);
  assert.match(handler, /qbox\.value = ""/, "the year leaves the box, or it would filter place names by it");
});
test("«a gap in this map» is said only of a name that looks like a place", () => {
  assert.match(MAP, /de\.kind !== "place" \? deadEndHtml\(de, term\)/);
  assert.match(MAP, /if \(de\.kind !== "place"\) cover = \[\]/);
  assert.match(MAP, /else if \(!ncard && de\.kind === "place"\)/);
});

/* ---- 3. a story's place and direction on the map's card ---- */
const REGIONS = [
  { id: "valmora", label: "Valmora", alt: ["Valmoria"], countries: ["BA", "HR"], ring: [[44, 15], [44, 17], [43, 17], [43, 15]] },
  { id: "tarn", label: "Tarn", countries: ["US"], ring: [[40, -76], [40, -75], [41, -75]] },
];
const VILLAGE = { i: "g-valmora-us-4065", n: "Valmora", y: 40.65, x: -76.9, cc: "US", c: 0, gaz: 1, alt: 3 };
const COUNTRY_NAMES = { US: "United States of America", HR: "Croatia", BA: "Bosnia and Herz." };
test("a tiny same-named village abroad becomes the historic region when the story gives no sign of that country", () => {
  const r = K.regionPick(VILLAGE, "my grandfather left Valmora for Chile", REGIONS, COUNTRY_NAMES);
  assert.equal(r.n, "Valmora");
  assert.equal(r.region, "valmora");
  assert.equal(r.gaz, 1);
  assert.ok(r.y > 43 && r.y < 44 && r.x > 15 && r.x < 17, "the region's middle");
  assert.equal(K.regionPick(VILLAGE, "left Valmoria for Chile", REGIONS, COUNTRY_NAMES).region, "valmora", "by an alternative name of the region too");
});
test("the village stays when the story says it is the village: the country, America, a state", () => {
  for (const t of ["my father left Valmora, United States, for Chile", "they settled in Valmora in America", "born in Valmora, Pennsylvania"])
    assert.equal(K.regionPick(VILLAGE, t, REGIONS, COUNTRY_NAMES), null, t);
});
test("a region that is the village's own country is not an answer, and a row with no region of its name is left to the engine", () => {
  assert.equal(K.regionPick({ ...VILLAGE, cc: "HR" }, "left Valmora for Chile", REGIONS, COUNTRY_NAMES), null);
  assert.equal(K.regionPick({ ...VILLAGE, n: "Tarnwick" }, "left Tarnwick for Chile", REGIONS, COUNTRY_NAMES), null);
  assert.equal(K.regionPick({ ...VILLAGE, gaz: 0 }, "left Valmora for Chile", REGIONS, COUNTRY_NAMES), null, "only gazetteer villages, never a place with volumes");
});
test("a region that spans two countries is filed under the country of its nearest place", () => {
  const rows = [{ y: 43.5, x: 16, cc: "HR" }, { y: 44.9, x: 17.1, cc: "BA" }];
  assert.equal(K.regionPick(VILLAGE, "left Valmora for Chile", REGIONS, COUNTRY_NAMES, rows).cc, "HR");
  assert.equal(K.regionPick(VILLAGE, "left Valmora for Chile", REGIONS, COUNTRY_NAMES).cc, "BA", "with no places to ask, the region's first");
});
test("«left X for Y» is from X to Y; «came from X to Y» likewise; «born in X» says nothing of direction", () => {
  assert.deepEqual(K.journeyWords("my grandfather left Valmora for Chile", ["Valmora", "Chile"]), { valmora: "from", chile: "to" });
  assert.deepEqual(K.journeyWords("she came from Tarnwick to Boston in 1900", ["Tarnwick", "Boston"]), { tarnwick: "from", boston: "to" });
  assert.deepEqual(K.journeyWords("he was born in Tarnwick", ["Tarnwick"]), {});
  assert.deepEqual(K.journeyWords("They sailed to Chile, leaving Valmora behind.", ["Chile", "Valmora"]).chile, "to");
});
test("the story card asks for both, before it draws its chips", () => {
  assert.match(DRAWER, /window\.raMainSearch\.regionPick\(st\.row, t, regs, d\.countries, d\.rows\)/);
  assert.match(DRAWER, /KT\.journeyWords\(text\.value/);
  assert.match(DRAWER, /rl = "origin"/);
  assert.match(DRAWER, /\["raMainSearch", "main-search-kit\.js", false\]/, "the card works on a page that did not load the kit: the drawer asks for it with the reader's other scripts, and goes on without it if it cannot");
  assert.ok(DRAWER.indexOf("regionPick") < DRAWER.indexOf("var o2 = !(p.near"), "a reader's own pick of the village (ov) is applied after, so it stands");
  assert.doesNotMatch(read("../public/js/story-engine.js"), /raMainSearch/, "the story engine is not touched by this");
});

/* ---- 4. a given name ---- */
const ZANTOR = { canon: "Zantor", langs: {
  latin: [{ form: "Zantorus", seen: 2, status: "attested" }], croatian: [{ form: "Zantar", seen: 5, status: "attested" }],
  german: [{ form: "Zanthor", seen: 1 }], italian: [{ form: "Zantore", seen: 0, shared: true }, { form: "Zantoro", seen: 3 }], venetian: [{ form: "Zuntor", seen: 1 }],
  english: [{ form: "Zantar", seen: 0 }] } };
test("a given name's other forms: one per language, the typed form and repeats left out, at most six", () => {
  const f = K.givenForms(ZANTOR, "Zantar", 6);
  assert.deepEqual(f, ["Zantor", "Zantorus", "Zanthor", "Zantoro", "Zuntor"]);
  assert.ok(!f.includes("Zantar"));
  assert.equal(K.givenForms(ZANTOR, "Zantar", 2).length, 2);
});
test("the catalogue is indexed by every form, accents and case aside, the canonical name first", () => {
  const gi = K.givenIndex({ rows: [ZANTOR, { canon: "Mirena", langs: { latin: [{ form: "Zantorus" }] } }] });
  assert.equal(gi["zantar"], 0);
  assert.equal(gi["zuntor"], 0);
  assert.equal(gi["zantorus"], 0, "the first row that holds a form keeps it");
  assert.equal(gi["mirena"], 1);
});
test("the given-name card goes above the places, links the Names page, and never shows a person", () => {
  assert.match(MAP, /async function givenCardFor\(raw\)/);
  assert.match(MAP, /"your-name\/\?q=" \+ encodeURIComponent\(w\)/);
  const list = MAP.indexOf('class="ra-gn-slot"');
  const places = MAP.indexOf('<details class="ra-area-g ra-area-near" open>', list);
  assert.ok(list > 0 && places > list && places - list < 400, "the slot is written before the list of places");
  assert.match(MAP, /enrichList\(vis, t, qbox\.value\.trim\(\)\)/);
  const fn = MAP.slice(MAP.indexOf("async function givenCardFor"), MAP.indexOf("async function enrichList"));
  assert.doesNotMatch(fn, /bearer|person|people|born|died/i, "a name and its forms, nothing about anybody");
});

/* ---- 5. an old name, and the exact match first ---- */
test("the place named exactly what was typed comes first; the rest keep their order", () => {
  const names = ["Castellamarenza", "Crni Marenz", "Marenza", "Marenza (Valdoria)", "Rijavik"].map((n) => ({ n }));
  assert.deepEqual(K.exactFirst(names, "marenza", (x) => x.n).map((x) => x.n), ["Marenza", "Marenza (Valdoria)", "Castellamarenza", "Crni Marenz", "Rijavik"]);
  assert.deepEqual(K.exactFirst(names, "MÀRENZA", (x) => x.n).slice(0, 2).map((x) => x.n), ["Marenza", "Marenza (Valdoria)"], "case and accent aside");
  assert.deepEqual(K.exactFirst(names, "nothing", (x) => x.n), names, "no exact match, no change");
});
test("an old name says what it was the name of, with the dates the catalogue holds", () => {
  const named = [{ n: "Marenza", f: null, t: null }, { n: "Marenza", f: 1779, t: 1945 }, { n: "Other", f: 1, t: 2 }];
  const l = K.oldNameLine("marenza", "Torvik", named);
  assert.equal(l.text, "Marenza was the name of Torvik (1779–1945)");
  assert.equal(l.dated, true);
  assert.equal(K.oldNameLine("Marenza", "Torvik", [{ n: "Marenza" }]).years, "", "no dates in the catalogue: none made up");
  assert.equal(K.oldNameLine("Marenza", "Torvik", [{ n: "Marenza" }]).dated, false);
  assert.equal(K.oldNameLine("Torvik", "Torvik", named), null, "a name it never had");
  assert.match(K.oldNameLine("Marenza", "Torvik", [{ n: "Marenza", to: 1982, t: 1982 }]).text, /\(…–1982\)$/, "a name known only to its end");
});
test("the list leads with the exact match, and the old-name sentence comes from the place's own dated names", () => {
  assert.match(MAP, /window\.raMainSearch\.exactFirst\(some, t, function \(m\) \{ return m\._p\.n; \}\)/);
  assert.match(MAP, /kit\.oldNameLine\(t, d\.name \|\| cand\[i\]\._p\.n, d\.named\)/);
  assert.match(MAP, /T\("was the name of"\)/);
  assert.match(MAP, /class="at-sub ra-old" hidden/);
});

/* ---- the kit is on the page, and does not touch the document ---- */
test("the kit is loaded by the map and reads no DOM", () => {
  assert.match(MAP, /"\/js\/main-search-kit\.js"\}><\/script>/);
  const src = read("../public/js/main-search-kit.js");
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ""), /document\.|fetch\(|XMLHttpRequest/);
});
