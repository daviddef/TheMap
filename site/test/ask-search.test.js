/* A question typed in the map's search box is read as a question, and answered from the Atlas's own files (public/js/ask-search.js). */
import test from "node:test";
import assert from "node:assert/strict";
import "../public/js/ask-search.js";               /* a classic script: it leaves its helpers on globalThis.raAsk */

const A = globalThis.raAsk;
const story = (v) => /^(my|our)\s/i.test(v);

test("a question is recognised; a place, a surname and a story are not", () => {
  assert.equal(A.looksLikeQuestion("what sources can i use to find details for senj in the 1950s?", story), true);
  assert.equal(A.looksLikeQuestion("where are the baptisms for gracisce kept", story), true);
  assert.equal(A.looksLikeQuestion("Senj 1950s", story), false);
  assert.equal(A.looksLikeQuestion("Gračišće", story), false);
  assert.equal(A.looksLikeQuestion("Žubrinić Senj", story), false);
  assert.equal(A.looksLikeQuestion("my father is Ivan from Senj, what records are there?", story), false, "a story is not a question");
  assert.equal(A.looksLikeQuestion("how old", story), false, "three words or fewer is a search");
});

test("the years of a question: a decade, a range, a year, or none", () => {
  assert.deepEqual(A.parseYears("senj in the 1950s?"), [1950, 1959]);
  assert.deepEqual(A.parseYears("records between 1850 and 1900"), [1850, 1900]);
  assert.deepEqual(A.parseYears("born 1863 in Senj"), [1863, 1863]);
  assert.equal(A.parseYears("what sources are there"), null);
});

const FILE = { places: [
  ["senj", "Senj (Senj)", "HR", "", "", ["Segna", "Zengg"]],
  ["cape-town", "Cape Town", "ZA", "Western Cape", "City of Cape Town", ["Kaapstad"]],
  ["g-uniondale-za", "Uniondale", "ZA", "Western Cape", "", []],
  ["g-uniondale-us", "Uniondale", "US", "New York", "Nassau", []],
] };

test("the place in the question is found, by an old name too, and a shared name is never settled for the reader", () => {
  const by = A.indexPlaces(FILE);
  assert.equal(A.findPlace(by, "what sources can i use to find details for senj in the 1950s?").rows[0][0], "senj");
  assert.equal(A.findPlace(by, "what is held for zengg in 1900?").rows[0][0], "senj", "an old name finds it");
  assert.equal(A.shortName("Senj (Senj)"), "Senj");
  assert.equal(A.shortName("Gora (Petrinja)"), "Gora (Petrinja)", "a bracket that names a district stays");
  assert.equal(A.findPlace(by, "what is held for kaapstad?").rows[0][0], "cape-town");
  assert.equal(A.findPlace(by, "what is held for Cape Town in 1900?").rows[0][0], "cape-town");
  assert.equal(A.findPlace(by, "which books exist for uniondale?").rows.length, 2);
  assert.equal(A.findPlace(by, "what sources can i use for the 1950s?"), null);
});

const SENJ = { name: "Senj", country: "HR", volumes: [
  { t: "Births 1734-1756", from: 1734, to: 1756 }, { t: "Marriages 1859-1920", from: 1859, to: 1920 } ], fs: [], local: [] };

test("books that do not reach the years asked are said so, with the years the Atlas does hold", () => {
  const a = A.answerFor(SENJ, [1950, 1959]);
  assert.match(a.lead, /holds no books for Senj that cover the 1950s/);
  assert.match(a.lead, /run from 1734 to 1920/);
  assert.equal(a.gap, true);
  assert.match(A.answerFor(SENJ, [1860, 1870]).lead, /holds 1 book for Senj that cover 1860 to 1870/);
});

test("a place with no books is 'none yet', never 'none exist'; a capped list is not read as a miss", () => {
  const none = A.answerFor({ name: "Bathurst", volumes: [], fs: [], local: [] }, null);
  assert.match(none.lead, /holds no books for Bathurst yet/);
  assert.doesNotMatch(none.lead, /exist/);
  const big = A.answerFor({ name: "Cape Town", volumesTotal: 1547, volumesAt: "pv/cape-town.json", volumes: [{ t: "x", from: 1695, to: 1712 }], fs: [], local: [] }, [1950, 1959]);
  assert.match(big.lead, /lists only the oldest/);
  assert.equal(big.gap, false);
});

test("sources held for the place, or its district, are listed with their kind", () => {
  const a = A.answerFor({ name: "Cape Town", volumes: [], fs: [{ t: "Western Cape registers", from: 1660, to: 1994, rank: 1, url: "https://fs.example/1" }],
    local: [{ name: "eGGSA burials", url: "https://eggsa.example/b", from: 1800, to: 1900, access: "index" }, { name: "Albany district", url: "https://x.example/a", area: true }] }, null);
  assert.deepEqual(a.items.map((i) => i.tag), ["index", "for its district", "FamilySearch"]);
  assert.equal(a.gap, false);
});

test("a flag question is recognised, and the flag is chosen by year or as today's", () => {
  const A = globalThis.raAsk;
  assert.equal(A.isFlagQuestion("what flag does senj have?"), true);
  assert.equal(A.isFlagQuestion("what sources can i use to find details for senj in the 1950s?"), false);
  assert.deepEqual(A.placeCandidates("what flag does senj have?").includes("flag"), false);
  const rows = [["a--e1", "Habsburg", "1374–1805"], ["a--e2", "Austria–Hungary", "1815–1918"], ["a--e3", "Italy", "1918–1943"], ["a--e4", "Croatia", "1991–present"]];
  assert.equal(A.pickFlags(rows, null, 2026).chosen[0].polity, "Croatia");
  assert.deepEqual(A.pickFlags(rows, [1900, 1900], 2026).chosen.map((r) => r.polity), ["Austria–Hungary"]);
  assert.deepEqual(A.pickFlags(rows, [1850, 1950], 2026).chosen.map((r) => r.polity), ["Austria–Hungary", "Italy"]);
  assert.deepEqual(A.pickFlags(rows, [1960, 1970], 2026).chosen, []);
  assert.deepEqual(A.rowYears("17 July 1973 – 27 April 1978", 2026), [1973, 1978]);
  assert.deepEqual(A.rowYears("15 August 2021 – present", 2026), [2021, 2026]);
});

test("a surname question finds the catalogue family and answers with spellings, not an origin", () => {
  const A = globalThis.raAsk;
  const rows = [{ id: "defranceschi", name: "Defranceschi", forms: [["Defranceschi", "same"], ["Defranceski", "same"], ["Defrančeski", "same"], ["Deffranceschi", "attested"], ["De Francesco", "lead"]], notSame: [["Franceschini", "a different name"]] }];
  assert.equal(A.isNameQuestion("where does the defranceski name come from ?"), true);
  assert.equal(A.isNameQuestion("what flag does senj have?"), false);
  const hit = A.findSurname(rows, "where does the defranceski name come from ?");
  assert.equal(hit.family.id, "defranceschi");
  assert.equal(A.findSurname(rows, "where does the francesco name come from?"), null);   // a lead is never a match
  const a = A.surnameAnswer(hit.family);
  assert.deepEqual(a.same, ["Defranceschi", "Defranceski", "Defrančeski"]);
  assert.deepEqual(a.met, ["Deffranceschi"]);
  assert.deepEqual(a.notSame, ["Franceschini"]);
});

test("old-name, ruler and same-name questions are told apart, and answered from data", () => {
  const A = globalThis.raAsk;
  assert.equal(A.isOldNameQuestion("what was senj called in 1900?"), true);
  assert.equal(A.isOldNameQuestion("what is the old name of pazin?"), true);
  assert.equal(A.isOldNameQuestion("what flag does senj have?"), false);
  assert.equal(A.isRulerQuestion("who ruled senj in 1850?"), true);
  assert.equal(A.isRulerQuestion("what sources can i use for senj?"), false);
  assert.equal(A.isSameQuestion("is ivan the same as giovanni?"), true);
  assert.equal(A.placeCandidates("who ruled senj in 1850?").includes("senj"), true);
  assert.equal(A.placeCandidates("what was senj called in 1900?").includes("called"), false);
  const det = { name: "Senj (Senj)", names: [{ n: "Zengg", kind: "older" }, { n: "Segna", kind: "older" }] };
  const dated = { names: [{ name: "Zengg", lang: "de", to: 1918, status: "attested", sources: [{ url: "https://example.org/z" }] }, { name: "Segna", lang: "it", status: "lead" }] };
  const a = A.nameAnswer(det, dated, null);
  assert.equal(a.name, "Senj");
  assert.deepEqual(a.plain, ["Zengg", "Segna"]);
  assert.equal(a.dated[0].years, "–1918");
  assert.equal(A.nameAnswer(det, dated, [1950, 1950]).dated.length, 1);   // only the undated lead still fits a year after Zengg ended
  const file = { rows: [
    { canon: "Giovanni", id: "giovanni", langs: { latin: [{ form: "Joannes", status: "rule" }], croatian: [{ form: "Ivan", status: "attested" }], venetian: [{ form: "Zuane", status: "lead" }] } },
    { canon: "Pietro", id: "pietro", langs: { croatian: [{ form: "Petar", status: "attested" }] } }] };
  const idx = A.indexGiven(file);
  let r = A.sameNames(idx, [], "is ivan the same as joannes?");
  assert.equal(r.kind, "given"); assert.equal(r.same, true); assert.equal(r.canon, "Giovanni");
  r = A.sameNames(idx, [], "is ivan the same as petar?");
  assert.equal(r.same, false);
  r = A.sameNames(idx, [], "is ivan the same as zuane?");
  assert.deepEqual(r.statuses, ["attested", "lead"]);
  assert.equal(A.sameNames(idx, [], "is blorp the same as florp?"), null);
});

test("a flag question about a country finds the country by its name or its adjective", () => {
  const keys = ["croatia-flags", "united-states-flags", "uk-flags", "germany-flags", "india-flags", "indonesia-flags", "romania-flags", "roman-empire-flags", "guinea-flags", "guinea-bissau-flags", "new-zealand-flags", "south-africa-flags", "slovenia-flags", "slovakia-flags", "netherlands-flags"];
  const f = (q) => A.countryFor(q, keys);
  assert.equal(f("what is the croatian flag?"), "croatia");
  assert.equal(f("what is the flag of Croatia"), "croatia");
  assert.equal(f("american flag in 1850"), "united-states");
  assert.equal(f("what is the british flag"), "uk");
  assert.equal(f("german flag 1936"), "germany");
  assert.equal(f("indian flag"), "india");
  assert.equal(f("romanian flag"), "romania");
  assert.equal(f("guinean flag"), "guinea");
  assert.equal(f("the new zealand flag"), "new-zealand");
  assert.equal(f("south african flag"), "south-africa");
  assert.equal(f("dutch flag"), "netherlands");
  assert.equal(f("slovene flag"), "slovenia");
  assert.equal(f("what is the flag of Atlantis"), null);
  assert.equal(f("what colour is a flag"), null);
  assert.equal(A.countryName("croatia"), "Croatia");
  assert.equal(A.countryName("new-zealand"), "New Zealand");
  assert.equal(A.countryName("uk"), "the United Kingdom");
});

test("the sources answer lists the books it counts, and says so for a country with collections only", () => {
  const answerFor = A.answerFor;
  const det = { name: "Senj (Senj)", country: "HR", volumes: [
    { t: "Births 1756-1858", from: 1756, to: 1858, url: "https://x/2", conf: "Roman Catholic" },
    { t: "Births 1734-1756", from: 1734, to: 1756, url: "https://x/1", conf: "Roman Catholic" } ] };
  const a = answerFor(det, null);
  assert.deepEqual(a.items.map((i) => i.text), ["Births 1734-1756", "Births 1756-1858"]);
  const c = answerFor({ name: "Croatia", volumes: [], fs: [{ t: "Croatia, Church Books", from: 1515, to: 1994, rank: 0, url: "https://x/c" }] }, null);
  assert.match(c.lead, /no single book for Croatia/);
  assert.equal(c.items.length, 1);
});

test("a named kind of book narrows the sources answer", () => {
  assert.deepEqual(A.kindOf("what marriage books can i use for senj?"), { kind: "Marriages", word: "marriage" });
  assert.equal(A.kindOf("births and deaths for senj"), null);
  assert.equal(A.kindOf("which books for senj"), null);
  const det = { name: "Senj", country: "HR", volumes: [
    { t: "Births 1734-1756", kinds: ["Births"], from: 1734, to: 1756, url: "u1" },
    { t: "Marriages 1734-1819", kinds: ["Marriages"], from: 1734, to: 1819, url: "u2" },
    { t: "Marriages 1859-1920", kinds: ["Marriages"], from: 1859, to: 1920, url: "u3" } ] };
  const m = A.answerFor(det, null, A.kindOf("marriage books for senj"));
  assert.match(m.lead, /2 marriage books for Senj/);
  assert.deepEqual(m.items.map((i) => i.text), ["Marriages 1734-1819", "Marriages 1859-1920"]);
  const d = A.answerFor({ name: "Senj", volumes: det.volumes.slice(0, 2).filter((v) => v.kinds[0] !== "Deaths") }, null, A.kindOf("death books for senj"));
  assert.match(d.lead, /no death books for Senj yet\. It holds 2 other books/);
  const c = A.answerFor({ name: "Croatia", volumes: [], fs: [{ t: "Croatia, Church Books", from: 1515, to: 1994, rank: 0, url: "c" }] }, null, A.kindOf("marriage books for croatia"));
  assert.match(c.lead, /no single marriage book for Croatia/);
});

test("a burial-ground phrase is a question the Ask box takes", () => {
  assert.equal(A.looksLikeQuestion("burial grounds near senj", story), true);
  assert.equal(A.looksLikeQuestion("cemeteries in zadar", story), true);
  assert.equal(A.looksLikeQuestion("grave", story), false);
  assert.equal(A.isGraveQuestion("where are the cemeteries around Senj?"), true);
  assert.equal(A.isGraveQuestion("what marriage books for senj?"), false);
});

test("a surname Graves is not taken for a burial-ground question", () => {
  assert.equal(A.looksLikeQuestion("graves family in texas", story), false);
  assert.equal(A.looksLikeQuestion("where are the graves near senj", story), true);
});

test("a books-for-a-place phrase is a question the Ask box takes", () => {
  for (const v of ["marriage books for senj", "church records in zadar", "sources near pula", "books for senj", "parish registers around lika"])
    assert.equal(A.looksLikeQuestion(v, story), true, v);
  for (const v of ["records of my grandfather", "books", "smith records", "marriage books"])
    assert.equal(A.looksLikeQuestion(v, story), false, v);
});

test("a burial-ground word, misspelt or without a preposition, is taken as a question", () => {
  for (const v of ["senj cemetry", "senj cemetery", "cemeteries zadar", "pula groblje", "burial grounds senj"])
    assert.equal(A.looksLikeQuestion(v, story), true, v);
  assert.equal(A.looksLikeQuestion("cemetery", story), false);
  assert.equal(A.looksLikeQuestion("graves family", story), false);
});

test("a place followed by a kind of record is a question; the kind word first is left to the map", () => {
  for (const v of ["zagreb death", "senj marriages", "pula birth records", "otocac baptisms"])
    assert.equal(A.looksLikeQuestion(v, story), true, v);
  for (const v of ["death valley", "birth", "death", "marriage"])
    assert.equal(A.looksLikeQuestion(v, story), false, v);
});
