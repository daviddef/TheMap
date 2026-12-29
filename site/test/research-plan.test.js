/* The printable research plan: which stops, in what order, with which books, spellings, rulers and neighbours. Every place, book, family and office here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");
const P = (() => { const m = { exports: {} }; new Function("module", read("public/js/research-plan.js"))(m); return m.exports; })();

const lines = [{ slug: "vantor", name: "Vantor" }, { slug: "ellwick", name: "Ellwick" }];
const books = (pid, defs) => defs.map(([wp, t, from, to, gap, findTitle]) => ({ pid, wp, t, from, to, gap, find: { title: findTitle || "Baptisms 1800-1850" } }));
const files = {
  alder: { name: "Alder Cross", country: "ZZ", region: "zz-north", lat: 45.0, lon: 14.0, admin: { adm2: "Grad Alder" }, parishes: [{ n: "St Wren", km: 0.6, y: 45.001, x: 14.001 }, { n: "St Ode", km: 2.2, y: 45.01, x: 14.01 }, { n: "St Far", km: 9, y: 45.1, x: 14.1 }], graves: [{ n: "Old Yard", km: 1, y: 45.002, x: 14.002 }], held_by: [{ office: "Register office of the north", what: "state registers" }] },
  birch: { name: "Birch Vale (Birch Vale)", country: "ZZ", region: "zz-north", lat: 45.1, lon: 14.0 },
  cedar: { name: "Cedar Mouth", country: "ZZ", region: "zz-north", lat: 45.0, lon: 14.05 },
  distant: { name: "Far Hollow", country: "ZZ", region: "zz-north", lat: 47.0, lon: 16.0 },
  noplace: { name: "Nowhere" }
};
const todo = {
  near: { big: [], books: [].concat(
    books("alder", [["w1", "Baptisms 1860-1880 Marriages 1860-1880 Deaths 1860-1880", 1860, 1880, 10], ["w2", "Baptisms 1800-1840", 1800, 1840, 0], ["w3", "Burials 1700-1750", 1700, 1750, 50], ["w4", "Marriages 1850-1900", 1850, 1900, 0], ["w5", "Deaths 1900-1950", 1900, 1950, 60], ["w6", "Baptisms 1750-1790", 1750, 1790, 10]]),
    books("birch", [["w7", "Baptisms 1810-1830", 1810, 1830, 0]]),
    books("cedar", [["w8", "Baptisms 1700-1720", 1700, 1720, 90]]),
    books("lost", [["w9", "Baptisms 1700-1720", 1700, 1720, 0]])) },
  send: Array.from({ length: 11 }, (_, i) => ({ inst: "Archive " + i, kinds: [] })), wait: [{ inst: "Old archive", sent: "2026-03-01", kinds: [] }], blocked: [{ id: "source:x" }]
};
const syn = { places: [{ pid: "alder", rows: [{ lines: { vantor: { state: "found" }, ellwick: { state: "searched" } } }] }, { pid: "birch", rows: [{ lines: { ellwick: { state: "exhausted" } } }] }] };
const regions = [{ id: "zz-north", eras: [{ from: 1700, to: 1800, polity: "Kingdom of Aster; a long note (disputed)", filedUnder: ["prov-a", "prov-b"] }, { from: 1800, to: 1900, polity: "Empire of Brin", filedUnder: ["prov-b"] }, { from: 1900, to: 2100, polity: "Republic of Cael" }] }];
const flagMap = { f: { ZZ: [[1700, 1850, "aster"], [1851, 1989, "brin"], [1990, 9999, "cael"]] } };
const famRows = [{ forms: [["Vantor", "same"], ["Vantorr", "attested"], ["Van Tor", "rule"], ["Vantour", "lead"], ["Wantor", "not-same"]] }];
const plan = P.build({ todo, syn, lines, slugs: ["vantor", "ellwick"], files, regions, flagMap, famRows });
const stop = (pid) => plan.stops.find((s) => s.pid === pid);

test("the families are named A to Z, and only the families read", () => {
  assert.deepEqual(plan.names, ["Ellwick", "Vantor"]);
  assert.deepEqual(P.build({ todo, syn, lines, slugs: ["vantor"], files, regions, flagMap, famRows }).names, ["Vantor"]);
});

test("a stop is a place with books to open and a file we hold; the rest are left out", () => {
  assert.deepEqual(plan.stops.map((s) => s.pid).sort(), ["alder", "birch", "cedar"]);   /* «lost» has no file, so it cannot be a stop */
});

test("stops run nearest-in-years first, then the place with more books, then by name", () => {
  assert.deepEqual(plan.stops.map((s) => s.pid), ["alder", "birch", "cedar"]);
  assert.deepEqual(plan.stops.map((s) => s.n), [1, 2, 3]);
});

test("a stop keeps its four nearest books in years, in order, and says how many more there are", () => {
  const a = stop("alder");
  assert.equal(a.books.length, 4);
  assert.deepEqual(a.books.map((b) => b.wp), ["w2", "w4", "w6", "w1"]);
  assert.equal(a.moreBooks, 2);
});

test("a book says why it is next, and a bundled title names its other kinds", () => {
  const a = stop("alder");
  assert.match(a.books[0].why, /^Same years as Baptisms 1800-1850, where you found something\.$/);
  assert.match(a.books[3].why, /^10 years from /);
  assert.equal(a.books[3].title, "Baptisms 1860-1880");
  assert.equal(a.books[3].also, "Also holds marriages, deaths");
  assert.equal(a.books[0].also, "");
});

test("a place called the same as its district reads as the place alone", () => {
  assert.equal(stop("birch").name, "Birch Vale");
  assert.equal(P.cleanName("Bribir (Skradin)"), "Bribir (Skradin)");
});

test("the strip says who ruled the place over the years of the books, with the flag of the day", () => {
  const a = stop("alder"), e = a.eras;
  assert.equal(e.from, 1750); assert.equal(e.to, 1900);
  assert.deepEqual(e.rows.map((r) => r.polity), ["Kingdom of Aster", "Empire of Brin"]);
  assert.deepEqual(e.rows.map((r) => [r.from, r.to]), [[1750, 1800], [1800, 1900]]);
  assert.deepEqual(e.rows.map((r) => r.img), ["aster", "aster"]);   /* the flag at the middle year of each stretch: 1775 and 1850 */
  assert.equal(e.today, "cael");
});

test("a flag range that ends in null runs to today, so the flag of today is found", () => {
  const e = P.eraStrip({ country: "ZZ", region: "zz-north" }, 1800, 1900, regions, { f: { ZZ: [[1700, 1989, "old"], [1990, null, "now"]] } });
  assert.equal(e.today, "now");
  assert.equal(e.rows[0].img, "old");
});

test("a place whose region has no table still gets a strip with no rows, and no error", () => {
  const e = P.eraStrip({ country: "ZZ", region: "unknown" }, 1800, 1900, regions, flagMap);
  assert.deepEqual(e.rows, []);
  assert.equal(e.today, "cael");
  assert.equal(P.eraStrip({ country: "QQ", region: "x" }, 1800, 1900, [], { f: {} }).today, null);
});

test("spellings are the family's own and the catalogue's same, attested and rule forms; never a lead or a not-same", () => {
  const a = stop("alder");
  assert.deepEqual(a.spellings, ["Vantor", "Vantorr"]);   /* «Van Tor» is Vantor: spacing is typography, never a spelling */
  assert.ok(!a.spellings.includes("Vantour") && !a.spellings.includes("Wantor"));
  assert.deepEqual(P.spellings(["Nobody"], famRows), ["Nobody"]);   /* a name the catalogue lacks is offered as it is, with no invented forms */
});

test("only families with something found there are named at a stop", () => {
  assert.deepEqual(stop("alder").found, ["Vantor"]);       /* Ellwick only searched there */
  assert.deepEqual(stop("birch").found, ["Ellwick"]);      /* exhausted counts as found */
  assert.deepEqual(stop("cedar").found, []);
});

test("neighbours are places this research holds a file for, within 30 km, nearest first, and never the place itself", () => {
  const a = stop("alder");
  assert.deepEqual(a.neighbours.map((n) => n.pid), ["cedar", "birch"]);
  assert.ok(a.neighbours.every((n) => n.km >= 1 && n.km <= 30));
  assert.ok(!a.neighbours.some((n) => n.pid === "alder" || n.pid === "distant"));
});

test("churches and graveyards come nearest first, capped, and the close ones are kept for the map", () => {
  const a = stop("alder");
  assert.deepEqual(a.churches.map((c) => c.name), ["St Wren", "St Ode", "St Far"]);
  assert.deepEqual(a.graves.map((c) => c.name), ["Old Yard"]);
  assert.deepEqual(a.nearbyChurches.map((c) => c.n), ["St Wren", "St Ode"]);   /* St Far is 9 km out */
});

test("the register office is the one the place file names, and a place without one has none", () => {
  assert.deepEqual(stop("alder").held, { office: "Register office of the north", what: "state registers" });
  assert.equal(stop("birch").held, null);
});

test("letters: the first eight to send, how many more, and the chase and blocked lists as they are", () => {
  assert.equal(plan.letters.send.length, 8);
  assert.equal(plan.letters.moreSend, 3);
  assert.equal(plan.letters.wait.length, 1);
  assert.equal(plan.letters.blocked.length, 1);
  assert.deepEqual(plan.totals, { stops: 3, books: 9, send: 11, wait: 1, blocked: 1, big: [] });
});

test("a stop carries its district and the archives that kept its region's books, for the view to match a town hall and a state archive", () => {
  assert.equal(stop("alder").district, "Grad Alder");
  assert.deepEqual(stop("alder").providers, ["prov-a", "prov-b"]);
  assert.equal(stop("birch").district, "");
});

test("an empty research gives an empty plan, not an error", () => {
  const e = P.build({});
  assert.deepEqual(e.stops, []); assert.deepEqual(e.names, []); assert.equal(e.totals.send, 0);
});

test("the small map holds the town and what is close, inside the frame, with a scale bar", () => {
  const m = P.miniMap(stop("alder"), 300, 150);
  assert.equal(m.points.filter((p) => p.k === "t").length, 1);
  assert.equal(m.points.filter((p) => p.k === "c").length, 2);
  assert.equal(m.points.filter((p) => p.k === "g").length, 1);
  assert.ok(m.points.every((p) => p.x >= 0 && p.x <= 300 && p.y >= 0 && p.y <= 150));
  assert.ok(m.bar > 0 && m.barPx > 0);
});

test("a place with nothing around it still makes a map: just the town", () => {
  const m = P.miniMap(stop("cedar"), 300, 150);
  assert.equal(m.points.length, 1);
  assert.ok(Number.isFinite(m.points[0].x) && Number.isFinite(m.points[0].y));
});

test("the plan names a family and a place, never a person: no field carries a given name or a date of birth", () => {
  const text = JSON.stringify(plan);
  assert.ok(!/born|birth date|dob|given name/i.test(text.replace(/Births|Baptisms/g, "")));
});
