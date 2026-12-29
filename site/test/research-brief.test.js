/* The research brief (public/js/research-brief.js): the first screen of /my-research/, told as a story. The arithmetic is tested here with a
 * small invented set of families (Example, Sample, Trial: no real family), against the real synopsis and to-do scripts it sits on. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/" + f), "utf8"))(m); return m.exports; };
const S = load("research-synopsis.js"), T = load("research-todo.js"), B = load("research-brief.js");

const A1 = { id: "ex", name: "The Example Archive", url: "https://example.org/ex" }, A2 = { id: "sm", name: "The Sample Archive", url: "https://example.org/sm" };
const lines = [
  { slug: "alpha", name: "Alpha", where: "", archives: [A1] },
  { slug: "beta", name: "Beta", where: "", archives: [A1, A2] },
  { slug: "gamma", name: "Gamma", where: "", archives: [] },
  { slug: "delta", name: "Delta", where: "", archives: [A2] },
];
const vol = (wp, t, pid, by, extra) => ["volume:" + wp, Object.assign({ t, where: pid, place: pid, total: 100, href: "/place/" + pid + "/", by }, extra || {})];
const marks = Object.fromEntries([
  vol("AAAA-111", "Births 1800-1850", "northton", { alpha: { state: "found", since: "2026-09-10", done: [[1, 20]] }, beta: { state: "searched", since: "2026-10-02", done: [[1, 5]] } }),
  vol("AAAA-222", "Marriages 1800-1850", "northton", { alpha: { state: "searched", since: "2026-10-05", done: [[1, 9]] } }),
  vol("BBBB-111", "Births 1700-1760", "southby", { gamma: { state: "searched", since: "2026-11-01", done: [[1, 4]] } }),
  vol("CCCC-111", "Deaths 1850-1900", "eastlea", { beta: { state: "searched", since: "2026-11-03", done: [[1, 4]] }, delta: { state: "found", since: "2026-12-01", done: [[1, 8]] } }),
  ["source:archivehub", { t: "Archive Hub", where: "", by: { alpha: { state: "blocked", since: "2026-11-20", note: "needs a sign-in" } } }],
  ["source:countyoffice", { t: "County Record Office", where: "", by: { beta: { state: "written", since: "2026-10-20" } } }],
]);
const placeFile = (name, country, vols) => ({ name, country, volumes: vols.map((wp) => ({ t: "Births 1860-1890", from: 1860, to: 1890, waypoint: wp, url: "https://example.org/" + wp })) });
const files = { northton: placeFile("Northton", "XA", ["AAAA-111", "AAAA-222", "AAAA-333", "AAAA-444"]), southby: placeFile("Southby", "XA", ["BBBB-111"]), eastlea: placeFile("Eastlea", "XB", ["CCCC-111"]) };
const meta = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, { name: f.name, country: f.country, volumes: f.volumes }]));
const slugs = lines.map((l) => l.slug);
function run(sl) {
  const syn = S.build({ lines, marks, scope: sl, places: meta });
  const todo = T.build({ marks, slugs: sl, places: files, archives: [], errands: [] });
  return B.build({ lines, marks, syn, todo, places: meta, slugs: sl });
}

test("the numbers count each mark once, by what it came to for the best of the chosen families", () => {
  const b = run(slugs);
  assert.equal(b.numbers.families, 4);
  assert.equal(b.numbers.marks, 6);
  assert.equal(b.numbers.found, 2);        // Births 1800-1850 (alpha found) and Deaths 1850-1900 (delta found)
  assert.equal(b.numbers.searched, 2);     // Marriages 1800-1850 and Births 1700-1760
  assert.equal(b.numbers.blocked, 1);
  assert.equal(b.numbers.places, 3);
  assert.equal(b.numbers.countries, 2);
  assert.equal(b.numbers.found + b.numbers.searched + b.numbers.blocked + b.numbers.written + b.numbers.planned + b.numbers.noted, b.numbers.marks, "every mark is counted exactly once");
});

test("the families group by the archive they came from, in name order, and a family with none is 'started here'", () => {
  const b = run(slugs);
  assert.deepEqual(b.groups.map((g) => g.name), ["The Example Archive", "The Sample Archive", "Started in this browser"]);
  const ex = b.groups[0], sm = b.groups[1];
  assert.deepEqual(ex.families, ["Alpha", "Beta"]);
  assert.deepEqual(sm.families, ["Beta", "Delta"], "a family from two archives is counted in both");
  assert.equal(b.groups[2].id, "own");
  assert.ok(ex.found + ex.searched + ex.blocked + ex.other === ex.marks);
  assert.deepEqual(ex.places, ["Eastlea", "Northton"].filter((p) => ex.places.includes(p)).sort());
});

test("overlaps: a place worked by two families, and a book touched by two, are named; lists are in name order", () => {
  const b = run(slugs);
  assert.deepEqual(b.overlaps.places.map((p) => p.name), ["Eastlea", "Northton"]);
  assert.deepEqual(b.overlaps.places[1].families, ["Alpha", "Beta"]);
  assert.equal(b.overlaps.bookCount, 2);
  assert.ok(b.overlaps.books.every((x) => x.families.length > 1));
});

test("gaps: searched with no find, the unreachable, unopened books in towns with a find, and thin families", () => {
  const b = run(slugs);
  assert.deepEqual(b.gaps.quiet.map((q) => q.name), ["Southby"], "Southby has a search and no find; Northton and Eastlea have finds");
  assert.deepEqual(b.gaps.blocked.map((r) => r.title), ["Archive Hub"]);
  assert.equal(b.gaps.blocked[0].note, "needs a sign-in");
  assert.deepEqual(b.gaps.unmarked.map((u) => u.town), ["Northton"]);
  assert.equal(b.gaps.unmarked[0].n, 2, "AAAA-333 and AAAA-444 have no mark");
  assert.ok(b.gaps.thin.every((f) => f.marks <= 3));
  assert.ok(b.gaps.findless.some((f) => f.name === "Gamma"), "Gamma has marks and no find");
});

test("next is ranked, only what applies, with real examples", () => {
  const b = run(slugs);
  const ids = b.next.map((x) => x.id);
  assert.deepEqual(ids, ["open", "wait", "blocked", "quiet"], "no to-do list and no unsent letters here, so those do not appear");
  assert.deepEqual(b.next.map((x) => x.rank), [1, 2, 3, 4]);
  assert.match(b.next[0].examples.join(" "), /Northton/);
  assert.equal(b.next[1].examples[0].startsWith("County Record Office"), true);
});

test("the story says only what was recorded: counted, grammatical, and never calls a place empty", () => {
  const b = run(slugs), s = b.story.join(" ");
  assert.match(s, /^You are following 4 families, from 2 family archives, across 3 places in 2 countries\./);
  assert.match(s, /Since 10 September 2026 you have recorded work on 6 books, registers and sources: 2 found something, 2 were searched with no find recorded, 1 cannot be reached/);
  assert.match(s, /2 places are worked by more than one family/);
  assert.match(s, /The gaps: 1 place with searches and no find recorded/);
  assert.match(s, /Start with: open the next books/);
  assert.doesNotMatch(s, /\bempty\b|nothing there|no records|not there/i);
  assert.doesNotMatch(s, /\d{4}-\d{2}-\d{2}/, "dates are spelled out");
});

test("one family reads as one family, and nothing marked says how to begin", () => {
  const one = run(["alpha"]);
  assert.match(one.story[0], /^You are following Alpha, across 1 place in 1 country\./);
  assert.equal(one.groups.length, 1);
  const none = B.build({ lines: [{ slug: "z", name: "Zed", archives: [] }], marks: {}, syn: S.build({ lines: [{ slug: "z", name: "Zed" }], marks: {}, scope: ["z"], places: {} }), todo: null, places: {}, slugs: ["z"] });
  assert.equal(none.numbers.marks, 0);
  assert.match(none.story[1], /^Nothing has been marked yet\./);
  assert.deepEqual(none.next, []);
});

test("scope: choosing one family narrows every figure to that family", () => {
  const all = run(slugs), g = run(["gamma"]);
  assert.equal(g.numbers.marks, 1);
  assert.equal(g.numbers.places, 1);
  assert.equal(g.overlaps.placeCount, 0);
  assert.ok(g.numbers.marks < all.numbers.marks);
});

test("on the real published research the brief builds, its parts add up and it is quick", { skip: !fs.existsSync(path.join(here, "../public/research-sessions.json")) }, () => {
  const d = JSON.parse(fs.readFileSync(path.join(here, "../public/research-sessions.json"), "utf8"));
  const ls = Object.entries(d.lines).map(([slug, l]) => ({ slug, name: l.name, where: l.where, archives: (l.archive || []).filter((i) => d.archives[i]).map((i) => ({ id: i, name: d.archives[i].name, url: d.archives[i].url })) }));
  const sl = ls.map((l) => l.slug), syn = S.build({ lines: ls, marks: d.marks, scope: sl, places: {} });
  const t0 = Date.now(), b = B.build({ lines: ls, marks: d.marks, syn, todo: T.build({ marks: d.marks, slugs: sl, places: {}, archives: [], errands: [] }), places: {}, slugs: sl });
  assert.ok(Date.now() - t0 < 2000, "the brief is arithmetic, not a wait");
  assert.equal(b.numbers.found + b.numbers.searched + b.numbers.blocked + b.numbers.written + b.numbers.planned + b.numbers.noted, b.numbers.marks);
  assert.equal(b.groups.reduce((n, g) => n + g.families.length, 0) >= b.numbers.families, true);
  const names = b.groups.map((g) => g.name.replace(/^The\s+/i, ""));
  assert.deepEqual(names.filter((n) => n !== "Started in this browser"), names.filter((n) => n !== "Started in this browser").slice().sort((x, y) => x.localeCompare(y)));
});

/* ---- the page wiring ---- */
const read = (f) => fs.readFileSync(path.join(here, "../" + f), "utf8");
const page = read("src/pages/my-research.astro"), view = read("public/js/research-brief-view.js"), overview = read("public/js/research-overview.js");

test("the page leads with the brief, loads its scripts in dependency order, and links its stylesheet", () => {
  assert.match(page, /<div class="rs-panel mr-panel" id="mr-p-families">[\s\S]*?<div id="mr-brief" data-base=\{u\("\/"\)\}><\/div>[\s\S]*?<div id="mr-map" hidden>/, "the brief sits above the map in the one research panel");
  const order = ["research-synopsis.js", "research-todo.js", "research-brief.js", "research-overview.js", "research-brief-view.js"].map((f) => page.indexOf(`<script is:inline src={u("/js/${f}")}`));
  assert.ok(order.every((i) => i > 0), "a script is missing");
  assert.deepEqual(order, order.slice().sort((a, b) => a - b), "the arithmetic loads before the page that draws it");
  assert.match(page, /research-brief\.css/);
  assert.match(page, /dek="Your research as a story/);
});

test("the brief is drawn with textContent only: a family or place name is the reader's own words", () => {
  assert.doesNotMatch(view, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.match(view, /textContent/);
});

test("the section ids the jump bar points at are all drawn", () => {
  const targets = [...view.matchAll(/\["(mrb-[a-z]+)", "/g)].map((m) => m[1]);
  assert.deepEqual(targets, ["mrb-story", "mrb-map", "mrb-groups", "mrb-progress", "mrb-gaps", "mrb-overlaps", "mrb-next", "mrb-visit", "mrb-sources", "mrb-detail"]);
  for (const id of targets) assert.ok(view.includes(`section("${id}"`), `${id} is not drawn`);
});

test("the older overview no longer repeats the figures, and its long overlap list is a fold the brief can open", () => {
  assert.doesNotMatch(overview, /mra-fig/);
  assert.match(overview, /fold\.id = "mr-overlaps-fold"/);
  assert.match(view, /getElementById\("mr-overlaps-fold"\)/);
  assert.match(overview, /return r\.length \? r : lines\.map/, "nothing chosen reads as all families, as the arithmetic does");
});

test("the breadth map is drawn with Leaflet from the place files' own coordinates, in the Atlas map's looks, and is torn down before every redraw", () => {
  assert.match(view, /section\("mrb-map"/);
  assert.match(view, /lat: d\.lat, lon: d\.lon/, "the place file's coordinates are kept");
  assert.match(view, /raBasemaps\.attach\(L, MAP/, "the same looks as the Atlas map");
  assert.match(view, /dropMap\(\); host\.textContent = ""/, "a redraw removes the old map first, or Leaflet refuses the box");
  assert.match(page, /leaflet\.min\.js/);
  assert.match(page, /research-map\.js/);
});

test("«Go to the letters» opens the family archives' own letters, and a place keeps its district bracket unless it only repeats the name", () => {
  assert.match(view, /getElementById\("mr-archive-errands"\)/);
  assert.doesNotMatch(view, /link\("Go to the letters", "#mr-errands"/, "that anchor landed on «No letters of your own yet»");
  const fn = view.match(/function shortName\(n\) \{[\s\S]*?\n  \}/)[0];
  const shortName = new Function(fn + "; return shortName;")();
  assert.equal(shortName("Senj (Senj)"), "Senj");
  assert.equal(shortName("Bribir (Skradin)"), "Bribir (Skradin)");
  assert.equal(shortName("Bakar"), "Bakar");
});

/* ---- where to visit, and the sources of each country ---- */
test("visit: towns in name order, each town's churches and graveyards nearest first, unnamed graveyards said so, nothing about a person", () => {
  const v = B.visit({ places: [
    { pid: "southby", name: "Southby", cc: "XX", found: false, parishes: [{ n: "St Example", q: "Q1", km: 0.9, y: 1, x: 2 }, { n: "Old Chapel", q: "Q2", km: 0.2, y: 1.1, x: 2.1 }], graves: [{ n: null, km: 2, id: "w5", y: 1, x: 2 }, { n: "Example Cemetery", km: 1, id: "n7" }] },
    { pid: "northton", name: "Northton", cc: "XX", found: true, parishes: [], graves: [{ n: null, km: 3.1, id: "r9" }] },
    { pid: "emptyham", name: "Emptyham", cc: "XX", found: true, parishes: [], graves: [] },
  ] });
  assert.deepEqual(v.towns.map((t) => t.name), ["Northton", "Southby"], "a town with neither is left out; the rest in name order");
  assert.deepEqual(v.towns[1].churches.map((c) => c.name), ["Old Chapel", "St Example"], "nearest first");
  assert.deepEqual(v.towns[1].graveyards.map((g) => g.name), ["Example Cemetery", "Graveyard (no name listed)"]);
  assert.equal(v.towns[1].churches[0].wikidata, "https://www.wikidata.org/wiki/Q2");
  assert.match(v.towns[1].graveyards[0].osm, /openstreetmap\.org\/node\/7$/);
  assert.match(v.towns[1].churches[0].map, /mlat=1\.1&mlon=2\.1/);
  assert.deepEqual(v.found.map((t) => t.pid), ["northton"]); assert.deepEqual(v.others.map((t) => t.pid), ["southby"]);
  assert.equal(v.churches, 2); assert.equal(v.graveyards, 3);
  const many = B.visit({ places: [{ pid: "a", name: "A", parishes: Array.from({ length: 9 }, (_, i) => ({ n: "Church " + i, km: i })), graves: [] }] }).towns[0];
  assert.equal(many.nChurches, 9); assert.equal(many.churches.length, 6, "the first six are shown, all nine are counted");
  assert.deepEqual(B.visit({ places: [{ pid: "z", name: "Z", parishes: [{ n: "Bad", q: "javascript:1" }] }] }).towns[0].churches[0].wikidata, "", "only a real Wikidata id becomes a link");
});

test("sourcesByCountry: national archives and libraries for each country in the research, with the best state you marked, alphabetical, regional ones counted", () => {
  const providers = [
    { id: "nat-ex", name: "Example National Archives", url: "https://nat.example", kind: "national-archive", countries: ["XX"] },
    { id: "lib-ex", name: "Alpha National Library", url: "https://lib.example", kind: "national-library", countries: ["XX", "YY"] },
    { id: "reg-ex", name: "Example Regional Archive", kind: "regional-archive", countries: ["XX"] },
    { id: "far", name: "Far Away Archive", kind: "national-archive", countries: ["ZZ"] },
  ];
  const marks = { "source:nat-ex": { by: { "alpha-family": { state: "blocked" }, "beta-family": { state: "found" } } }, "source:far": { by: { "alpha-family": { state: "found" } } } };
  const r = B.sourcesByCountry({ places: [{ pid: "a", cc: "XX", marks: 3 }, { pid: "b", cc: "XX", marks: 2 }, { pid: "c", cc: "YY", marks: 1 }], providers, marks, slugs: ["alpha-family", "beta-family"] });
  assert.deepEqual(r.map((c) => c.cc), ["XX", "YY"], "only countries the research is in, in order");
  assert.equal(r[0].places, 2); assert.equal(r[0].marks, 5); assert.equal(r[0].regional, 1);
  assert.deepEqual(r[0].national.map((x) => x.name), ["Alpha National Library", "Example National Archives"]);
  assert.deepEqual(r[0].national.map((x) => x.state), ["", "found"], "a find beats «cannot get access»; an unmarked source has no state");
  assert.equal(r[0].marked, 1); assert.equal(r[1].national.length, 1);
});

test("the page draws where to visit and the sources by country from the arithmetic, with only a real map or Wikidata link", () => {
  assert.match(view, /B\.visit\(/); assert.match(view, /B\.sourcesByCountry\(/);
  assert.match(view, /fetch\(BASE \+ "providers\.json"\)/, "the list of sources is fetched once, lazily");
  assert.match(view, /"country\/" \+ c\.cc\.toLowerCase\(\) \+ "\/sources\/"/);
  assert.match(view, /\^https\?:/, "a source's own site is linked only if it is http(s)");
  assert.doesNotMatch(view, /innerHTML/);
});

test("the visit section says churches, not churchs", () => { assert.doesNotMatch(view, /plural\([^)]*"church"\)/); assert.match(view, /"church", "churches"/); });

test("the «Books not yet marked» card counts the same books as the list it opens: listed, a big town's, and a capped town's rest", () => {
  const bk = (wp) => ({ t: "Births 1860-1890", from: 1860, to: 1890, waypoint: wp + ":1" });
  const fl = {
    ...files,
    hugeton: { name: "Hugeton", country: "XA", volumesTotal: 757, volumes: [bk("H1"), bk("H2")] },
    capped: { name: "Capped", country: "XA", volumesTotal: 70, volumes: [bk("C1"), bk("C2")] },
  };
  const mk = Object.fromEntries([...Object.entries(marks), vol("H1", "Births 1860-1890", "hugeton", { alpha: { state: "found", since: "2026-11-01" } }), vol("C1", "Births 1860-1890", "capped", { alpha: { state: "found", since: "2026-11-02" } })]);
  const mt = Object.fromEntries(Object.entries(fl).map(([k, f]) => [k, { name: f.name, country: f.country, volumes: f.volumes }]));
  const syn = S.build({ lines, marks: mk, scope: slugs, places: mt });
  const todo = T.build({ marks: mk, slugs, places: fl, archives: [], errands: [] });
  assert.ok(todo.near.big.length >= 1 && todo.near.unlisted.length >= 1, "the fixture has a big town and a capped one");
  const b = B.build({ lines, marks: mk, syn, todo, places: mt, slugs });
  assert.equal(b.gaps.unmarkedBooks, todo.near.all);
  assert.ok(todo.near.all > todo.near.books.length, "the whole is more than the books listed");
});

test("a spelling of a family that has plenty recorded is not «little recorded»: spellings of one family are counted together", () => {
  /* Alpha has 3 marks (two books and a source), and a second line written «Alfa» has 1. Apart, Alfa is thin. With the catalogue saying they are one family there are 4 marks, so neither is. */
  const fam = [{ id: "alpha", name: "Alpha", forms: [["Alpha", "same"], ["Alfa", "same"], ["Alpha-x", "lead"]], notSame: [] }];
  const two = lines.concat([{ slug: "alfa", name: "Alfa", where: "", archives: [] }]);
  const mk = Object.assign({}, marks, Object.fromEntries([vol("DDDD-111", "Births 1900-1910", "northton", { alfa: { state: "searched", since: "2026-11-05", done: [[1, 3]] } })]));
  const go = (families) => { const sl = two.map((l) => l.slug), syn = S.build({ lines: two, marks: mk, scope: sl, places: meta }), todo = T.build({ marks: mk, slugs: sl, places: files, archives: [], errands: [] }); return B.build({ lines: two, marks: mk, syn, todo, places: meta, slugs: sl, families }); };
  assert.ok(go(undefined).gaps.thin.some((f) => f.name === "Alfa"), "without the catalogue the spelling stands alone");
  const names = go(fam).gaps.thin.map((f) => f.name);
  assert.ok(!names.includes("Alfa") && !names.includes("Alpha"), "one family of 4 marks is not thin: " + names);
  assert.ok(names.includes("Gamma"), "an unrelated family with 1 mark still is");
});

test("a family is listed once at its combined marks; a lead is never merged; typography and accents are one name", () => {
  const fam = [{ id: "gamma", name: "Gamma", forms: [["Gamma", "same"], ["G\u00e4mma", "same"], ["Gamba", "lead"]], notSame: [] }];
  const three = lines.concat([{ slug: "gaemma", name: "G\u00e4mma", where: "", archives: [] }, { slug: "gamba", name: "Gamba", where: "", archives: [] }]);
  const mk = Object.assign({}, marks, Object.fromEntries([vol("EEEE-111", "Births 1900-1910", "southby", { gaemma: { state: "searched", since: "2026-11-05", done: [[1, 3]] }, gamba: { state: "searched", since: "2026-11-06", done: [[1, 2]] } })]));
  const sl = three.map((l) => l.slug), syn = S.build({ lines: three, marks: mk, scope: sl, places: meta }), todo = T.build({ marks: mk, slugs: sl, places: files, archives: [], errands: [] });
  const b = B.build({ lines: three, marks: mk, syn, todo, places: meta, slugs: sl, families: fam });
  const g = b.gaps.thin.filter((f) => /^g/i.test(f.name));
  assert.equal(g.filter((f) => f.name === "Gamma" || f.name === "G\u00e4mma").length, 1, "Gamma and Gämma are one family, listed once: " + JSON.stringify(g));
  assert.equal(g.find((f) => f.name === "Gamma" || f.name === "G\u00e4mma").marks, 2, "their marks are added");
  assert.ok(g.some((f) => f.name === "Gamba"), "a lead is not the same name");
});

test("where to visit keeps the coordinates of every church and graveyard and of the town, for the map", () => {
  const v = B.visit({ places: [{ pid: "northton", name: "Northton", cc: "XA", y: 45.1, x: 13.9, found: true,
    parishes: [{ n: "St Example", q: "Q1", km: 0.4, y: 45.11, x: 13.91 }], graves: [{ n: "", km: 1.2, id: "way/1", y: 45.12, x: 13.92 }] }] });
  const t = v.towns[0];
  assert.deepEqual([t.y, t.x], [45.1, 13.9]);
  assert.deepEqual([t.churches[0].y, t.churches[0].x], [45.11, 13.91]);
  assert.deepEqual([t.graveyards[0].y, t.graveyards[0].x], [45.12, 13.92]);
  assert.equal(t.graveyards[0].name, "Graveyard (no name listed)");
});
