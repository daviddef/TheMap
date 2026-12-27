/* The place card of the story's «Key places» pane (public/js/place-card.js): what the Atlas holds for a place, said so a reader can act on it. Invented places only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/" + f), "utf8"))(m); return m.exports; };
const C = load("place-card.js");
const hav = (a, b, c, d) => { const r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r, x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

const info = {
  name: "Northton", href: "/place/northton/", cc: "XX", countryName: "Exampleland", lat: 45, lon: 15,
  cols: [
    { provider: "familysearch", kinds: ["b"], from: 1734, to: 1756 }, { provider: "familysearch", kinds: ["m", "d"], from: 1759, to: 1858 },
    { provider: "familysearch", kinds: [], from: 1695, to: 1868 }, { provider: "sample-index", kinds: ["i"], from: 1850, to: 1900 }, { provider: "sample-index", kinds: ["b"], from: 1901, to: 1910 },
  ],
  p: {
    parishes: [{ n: "Far Church", km: 6.5 }, { n: "St Example", km: 0.2 }, { n: "Near Chapel", km: 0.3 }, { n: null, km: 0.1 }],
    graves: [{ n: null, km: 2 }, { n: "Example Cemetery", km: 1.7 }, { n: null, km: 4.9 }],
  },
  provs: [
    { name: "Example Parish Office, Northton", kind: "diocesan", url: "https://parish.example", at: { lat: 45.001, lon: 15.0 }, what: "The Catholic parish office of the Assumption, Example Street 1. It holds the parish registers." },
    { name: "Example State Archive", kind: "regional-archive", url: "https://archive.example", at: { lat: 45.5, lon: 15.4 }, what: "The state archive for the county." },
    { name: "Nowhere Library", kind: "library", url: "https://lib.example", at: { lat: 45.1, lon: 15.1 }, what: "A library." },
    { name: "Far Archive", kind: "national-archive", url: "https://far.example", at: { lat: 52, lon: 15 }, what: "Too far." },
    { name: "No Position Archive", kind: "regional-archive", url: "https://nopos.example" },
  ],
};

test("records: FamilySearch books and other collections counted apart, with the years and the kinds of act", () => {
  const r = C.facts(info, hav).records;
  assert.equal(r.books, 3); assert.equal(r.others, 2); assert.equal(r.sources, 1);
  assert.equal(r.from, 1695); assert.equal(r.to, 1910);
  assert.deepEqual(r.kinds, ["births", "marriages", "deaths", "an index"]);
});

test("churches nearest first, unnamed ones left out; graveyards counted, named ones listed", () => {
  const f = C.facts(info, hav);
  assert.equal(f.churches.n, 3); assert.deepEqual(f.churches.shown.map((c) => c.name), ["St Example", "Near Chapel"]);
  assert.equal(f.graveyards.n, 3); assert.deepEqual(f.graveyards.named.map((g) => g.name), ["Example Cemetery"]); assert.equal(f.graveyards.unnamed, 2);
});

test("where to ask: the church office in the town says what it is, and the nearest archive that serves it; a library or a far or unplaced source is not offered", () => {
  const a = C.facts(info, hav).ask;
  assert.deepEqual(a.map((x) => x.role), ["Parish office", "Archive"]);
  assert.match(a[0].note, /parish's own registers/);
  assert.equal(a[0].name, "Example Parish Office, Northton"); assert.ok(a[0].km <= 0.5);
  assert.equal(a[1].name, "Example State Archive"); assert.ok(a[1].km > 40 && a[1].km < 80);
  assert.match(a[0].what, /parish office of the Assumption/); assert.ok(a[0].what.length <= 111);
});

test("a place with nothing listed gives empty parts, not an error, and says nothing about the ground", () => {
  const f = C.facts({ name: "Emptyham", cc: "XX", lat: 1, lon: 1 }, hav);
  assert.equal(f.records.books, 0); assert.equal(f.records.from, null); assert.equal(f.churches.n, 0); assert.equal(f.graveyards.n, 0); assert.deepEqual(f.ask, []); assert.equal(f.sources, 0);
  assert.doesNotThrow(() => C.facts(null, hav)); assert.doesNotThrow(() => C.facts(info));
  assert.deepEqual(C.facts(info).ask, [], "with no distance function nothing can be said to be near");
});

test("a church office farther than the town is not «in the town»", () => {
  const far = { ...info, provs: [{ name: "Distant Parish Office", kind: "diocesan", url: "u", at: { lat: 45.2, lon: 15 }, what: "x" }] };
  assert.deepEqual(C.facts(far, hav).ask, []);
});

test("gist: the first sentence, cut at a word, with an ellipsis only when cut", () => {
  assert.equal(C.gist("One. Two.", 50), "One.");
  const g = C.gist("A very long first sentence with many words that keeps going and going well past the limit we set here", 40);
  assert.ok(g.length <= 40 && g.endsWith("\u2026") && !/\s\u2026$/.test(g));
  assert.equal(C.gist("", 10), "");
});

test("the story drawer draws a card per place from these facts, loads this file with its scripts, and no longer prints one bare source under a place", () => {
  const d = fs.readFileSync(path.join(here, "../public/js/story-drawer.js"), "utf8");
  assert.match(d, /\["raPlaceCard", "place-card\.js", false\]/, "loaded with the drawer's other scripts, and a failed load is not fatal");
  assert.match(d, /PC\.facts\(info, hav\)/); assert.match(d, /li\.append\(line\("Records"/); assert.match(d, /"country\/" \+ String\(info\.cc\)\.toLowerCase\(\) \+ "\/sources\/"/);
  assert.doesNotMatch(d, /slice\(0, 1\)\.forEach\(function \(x\) \{\s*var l2/, "the single bare nearest source row is gone");
  assert.doesNotMatch(d.slice(d.indexOf("function row(info, label)"), d.indexOf("route.forEach(function (x, i)")), /innerHTML/);
});

test("churches and graveyards carry a position and a way to check it, so a click can show them on the map", () => {
  const f = C.facts({ ...info, p: { parishes: [{ n: "St Example", km: 0.2, y: 45.001, x: 15.002, q: "Q123" }, { n: "No Place Church", km: 1 }], graves: [{ n: "Example Cemetery", km: 1.7, y: 45.01, x: 15.01, id: "w42" }, { n: null, km: 2, y: 45.02, x: 15.02, id: "n7" }, { n: null, km: 3, y: 45.03, x: 15.03, id: "bad id" }] } }, hav);
  const c = f.churches.shown[0]; assert.equal(c.lat, 45.001); assert.equal(c.lon, 15.002); assert.equal(c.ref, "https://www.wikidata.org/wiki/Q123"); assert.equal(c.refName, "Wikidata");
  assert.equal(f.churches.shown[1].lat, null, "a church with no position is not pinned");
  assert.equal(f.graveyards.all.length, 3); assert.equal(f.graveyards.all[0].ref, "https://www.openstreetmap.org/way/42"); assert.equal(f.graveyards.all[1].ref, "https://www.openstreetmap.org/node/7");
  assert.equal(f.graveyards.all[2].ref, "", "an id that is not an OpenStreetMap object is never linked");
  assert.equal(f.churches.rest.length, 0);
});

test("the Key places card: a church or graveyard is one line with the full name on hover, and a click shows it on the map", () => {
  const d = fs.readFileSync(path.join(here, "../public/js/story-drawer.js"), "utf8"), a = d.slice(d.indexOf("function showOnMap"), d.indexOf("function keyPlaces"));
  assert.match(a, /fitBounds/); assert.match(a, /\.textContent = /); assert.doesNotMatch(a, /innerHTML/);
  assert.match(d, /b\.title = label \+ "\. Show it on the map\./, "the full name and distance are on hover");
  assert.match(d, /"ra-pc-pn"/); assert.match(d, /function dropKeyPlaces\(\) \{ dropPins\(\);/, "the pins go when the story is cleared (Start over, or the words no longer tell a story)"); assert.match(d, /lastSig = sig; dropPins\(\)/, "and when a different story is read, but not on a redraw of the same one");
  const css = fs.readFileSync(path.join(here, "../src/components/StoryDrawer.astro"), "utf8");
  assert.match(css, /\.ra-pc-pn \{[^}]*text-overflow: ellipsis/); assert.match(css, /ra-pc-pin \{[^}]*font: 400 /, "no heavier than the rows around it");
  assert.match(css, /ul\.ra-pcs \{[^}]*minmax\(0, 1fr\)/, "the grid cannot be pushed wider than the pane by a long name");
});

test("the Key places card can group by place or by person, one person needs no switch, and the choice is kept", () => {
  const d = fs.readFileSync(path.join(here, "../public/js/story-drawer.js"), "utf8"), k = d.slice(d.indexOf("function keyPlaces"), d.indexOf("function dropKeyPlaces"));
  assert.match(k, /\["place", "Group by place"\], \["person", "Group by person"\]/); assert.match(k, /ra-kp-group/);
  assert.match(k, /if \(people\.length > 1\) \[\["place", "Group by place"\]/, "the grouping icons show only when more than one person has a place"); assert.match(k, /pane\.append\(tog\)/, "the pill is in the pane header");
  assert.match(k, /setAttribute\("aria-label", m\[1\]\); b\.title = m\[1\]; b\.append\(icon\(m\[0\]\)\)/, "icon only, with a name for a screen reader and a hover");
  assert.doesNotMatch(k, /places\. For each:/, "no explanatory paragraph above the cards"); assert.match(k, /people\.length < 2 \|\| mode === "person"/, "one person is headed with their name too");
  assert.match(k, /by\[k\]\.who\.push\(\{ name: st\.person\.name/, "by place, every card lists the people it matters to");
  assert.match(k, /ra-pp-h/, "by person, one section per person with their own places and ages");
  assert.doesNotMatch(k, /"His "|"Her "/, "no pronoun is guessed");
  assert.doesNotMatch(k, /innerHTML/);
});

test("«Born» carries no age, and the place and its country share one line", () => {
  const d = fs.readFileSync(path.join(here, "../public/js/story-drawer.js"), "utf8"), css = fs.readFileSync(path.join(here, "../src/components/StoryDrawer.astro"), "utf8");
  assert.match(d, /x\.age > 0 \? ", "/, "an age of 0 is not written"); assert.match(d, /el\("small", ", " \+ info\.countryName, "ra-pc-where"\)/);
  assert.match(css, /\.ra-pc-t \{ display: flex; flex-wrap: wrap; align-items: baseline;/); assert.match(css, /\.ra-pc-role \{ flex-basis: 100%/);
});

test("a card and a person's section fold by their heading, and one icon in the header folds or opens all", () => {
  const d = fs.readFileSync(path.join(here, "../public/js/story-drawer.js"), "utf8"), k = d.slice(d.indexOf("function keyPlaces"), d.indexOf("function dropKeyPlaces")), css = fs.readFileSync(path.join(here, "../src/components/StoryDrawer.astro"), "utf8");
  assert.match(k, /head\.append\(ttl\); foldable\(head, li\)/); assert.match(k, /foldable\(h, sec\)/);
  assert.match(k, /e\.target\.closest\("a"\)\) return/, "a link in a heading still goes where it says");
  assert.match(k, /aria-expanded/); assert.match(k, /"Fold all" : "Open all"/); assert.match(k, /foldAll\(allBtn\.getAttribute\("data-open"\) === "1"\)/);
  assert.match(k, /if \(collapsedAll\)/, "folding all survives a change of grouping");
  assert.match(css, /li\.ra-pc\.ra-collapsed > \.ra-pc-r:not\(\.ra-pc-rw\) \{ display: none/, "who stays visible on a folded card");
  assert.match(css, /li\.ra-pp\.ra-collapsed > ul\.ra-pcs-in \{ display: none/);
});

/* THE FLAGS ON A PLACE'S CARD (26 Dec 2026): today's flag first, then one per era that holds somebody's date. Invented place and country. */
const fakeS = {
  flagAt: (rows, y) => { const r = rows.filter((x) => y == null ? x[1] == null : y >= x[0] && (x[1] == null || y < x[1]))[0]; return r ? r[2] : null; },
  eraAt: (eras, y) => eras.findIndex((e) => y >= e.from && y < e.to),
};
const flagInfo = {
  countryName: "Exampleland", flagRows: [[1900, 1945, "old-realm"], [1945, 1990, "union"], [1990, null, "republic"]],
  eras: [{ from: 1900, to: 1945, polity: "Old Realm" }, { from: 1945, to: 1990, polity: "The Union" }, { from: 1990, to: 2026, polity: "Republic" }],
};
test("flags: today's flag first, then one per era that holds a date, oldest first", () => {
  const f = C.flags(flagInfo, [{ name: "Ivan", year: 1960 }, { name: "Ana", year: 1926 }, { name: "Marko", year: 1930 }], fakeS);
  assert.deepEqual(f.map((x) => x.flag), ["republic", "old-realm", "union"]);
  assert.equal(f[0].kind, "now"); assert.equal(f[0].span, "Exampleland");
  assert.deepEqual(f[1].who, ["Ana, 1926", "Marko, 1930"]);
  assert.equal(f[1].span, "1900\u20131945"); assert.equal(f[1].label, "Old Realm");
});
test("flags: a date under today's flag, or no date at all, adds nothing", () => {
  const f = C.flags(flagInfo, [{ name: "Eva", year: 2001 }, { name: "Nobody", year: null }, { name: "Nan" }], fakeS);
  assert.equal(f.length, 1); assert.equal(f[0].kind, "now");
});
test("flags: a place with no flag rows has none, and the same year twice is told once", () => {
  assert.deepEqual(C.flags({ flagRows: [] }, [{ name: "A", year: 1930 }], fakeS), []);
  assert.deepEqual(C.flags(flagInfo, [{ name: "A", year: 1930 }, { name: "A", year: 1930 }], fakeS)[1].who, ["A, 1930"]);
});
