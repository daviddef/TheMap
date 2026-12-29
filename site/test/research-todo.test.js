/* The research list «by what to do»: what goes in each of the six steps and in what order. Every place, book, institution and family here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");
const T = (() => { const m = { exports: {} }; new Function("module", read("public/js/research-todo.js"))(m); return m.exports; })();

const S = "kovac";
const book = (wp, title, from, to) => ({ waypoint: wp + ":1", t: title, from, to });
const mark = (title, pid, by, extra) => Object.assign({ t: title, where: pid, href: "/place/" + pid + "/", by }, extra || {});
const run = (marks, more) => T.build(Object.assign({ marks, slugs: [S], places: {} }, more || {}));

test("the to-do list is in the order things were added, and only the chosen families'", () => {
  const d = run({
    "volume:B": mark("Second", "alpha", { [S]: { state: "planned", since: "2026-03-02" } }),
    "volume:A": mark("First", "alpha", { [S]: { state: "planned", since: "2026-01-05" } }),
    "volume:C": mark("Not mine", "alpha", { other: { state: "planned", since: "2025-01-01" } }),
    "place:beta": { t: "Beta", by: { [S]: { state: "planned", since: "2026-04-01" } } },
  }, { places: { alpha: { name: "Alpha (district)" } } });
  assert.deepEqual(d.todo.map((r) => r.title), ["First", "Second", "Beta"]);
  assert.equal(d.todo[0].town, "Alpha");
  assert.equal(d.todo[2].pid, "beta");
});

test("letters not yet sent: drafted before to do, each by institution; listed ones are left out", () => {
  const d = run({}, {
    archives: [{ name: "Kovač", page: "https://example.test/errands/", errands: [
      { institution: "Zeta Archive", status: "drafted", kinds: ["marriages"] },
      { institution: "Alpha Index", status: "to do" },
      { institution: "Beta Archive", status: "drafted" },
      { institution: "Gamma", status: "listed" },
      { institution: "Delta", status: "sent", sent: "2026-09" },
    ] }],
    errands: [
      { id: "e1", name: "My Library", line: S, status: "drafted" },
      { id: "e2", name: "Another family's", line: "other", status: "todo" },
    ],
  });
  assert.deepEqual(d.send.map((x) => x.inst + "/" + x.status), ["Beta Archive/drafted", "My Library/drafted", "Zeta Archive/drafted", "Alpha Index/to do"]);
  assert.deepEqual(d.wait.map((x) => x.inst), ["Delta"]);
});

test("waiting: oldest first, undated last, and a «written» mark is not counted twice", () => {
  const d = run({
    "source:dari": { t: "Archive of Rijeka-like", by: { [S]: { state: "written", since: "2026-11-09" } } },
    "source:old": { t: "Old Museum", by: { [S]: { state: "written", since: "2026-08-01" } } },
    "source:mine": { t: "My Library, as the directory names it", by: { [S]: { state: "written", since: "2026-10-01" } } },
  }, {
    archives: [{ name: "Kovač", errands: [
      { institution: "Archive of Rijéka-like", status: "sent" },
      { institution: "Dated Office", status: "sent", sent: "2026-09" },
    ] }],
    errands: [{ id: "e1", pid: "mine", name: "My Library", line: S, status: "sent", sent: "2026-10-01T08:00:00Z" }],
  });
  assert.deepEqual(d.wait.map((x) => x.inst), ["Old Museum", "Dated Office", "My Library", "Archive of Rijéka-like"]);
});

const places = {
  alpha: { name: "Alpha", volumes: [
    book("F1", "Baptisms 1860-1870", 1860, 1870),
    book("U1", "Deaths 1865-1900", 1865, 1900),
    book("U2", "Births 1700-1750", 1700, 1750),
    book("U3", "Marriages 1873-1880", 1873, 1880),
    book("W1", "Read by someone else", 1860, 1870),
    book("M1", "Looked at already", 1860, 1870),
    { waypoint: "U4:1", t: "An index with no years" },
  ] },
  beta: { name: "Beta", volumes: [book("F2", "Births 1600-1650", 1600, 1650), book("U5", "Deaths 1640-1660", 1640, 1660)] },
  gamma: { name: "Gamma", volumes: [book("U6", "Births 1800-1810", 1800, 1810)] },
  huge: { name: "Hugeton", volumesTotal: 757, volumes: [book("H1", "Births 1900", 1900), book("H2", "Births 1901", 1901)] },
  capped: { name: "Capped", volumesTotal: 70, volumes: [book("C1", "Births 1810", 1810), book("C2", "Births 1811", 1811)], moreBooks: [{ waypoint: "C3:1" }] },
};
const found = (title, pid) => mark(title, pid, { [S]: { state: "found" } });
const near = {
  "volume:F1": found("Baptisms 1860-1870", "alpha"),
  "volume:M1": mark("Looked at already", "alpha", { [S]: { state: "searched" } }),
  "volume:W1": mark("Read by someone else", "alpha", { other: { state: "searched" } }, { walked: [[1, 90]] }),
  "volume:F2": found("Births 1600-1650", "beta"),
  "volume:S1": mark("Births 1790", "gamma", { [S]: { state: "searched" } }),
  "volume:H1": found("Births 1900", "huge"),
  "volume:C3": found("Births 1812", "capped"),
};

test("open next: unmarked books in towns with a find, closest in years first, then by town", () => {
  const d = run(near, { places });
  const alphaBeta = d.near.books.filter((b) => b.pid !== "capped");
  assert.deepEqual(alphaBeta.map((b) => b.town + " " + b.wp + " " + b.gap), ["Alpha U1 0", "Beta U5 0", "Alpha U3 3", "Alpha U2 110", "Alpha U4 null"]);
  assert.equal(alphaBeta[0].find.title, "Baptisms 1860-1870");
  assert.ok(!d.near.books.some((b) => b.pid === "gamma"), "no find there");
  assert.ok(!d.near.books.some((b) => b.wp === "W1" || b.wp === "M1"), "read in full by anyone, or already marked");
});

test("the find named is the nearest one with the shortest span of years", () => {
  const d = run({ "volume:W": found("Marriages 1739-1857", "delta"), "volume:N": found("Births 1800-1810", "delta") },
    { places: { delta: { name: "Delta", volumes: [book("W", "Marriages 1739-1857", 1739, 1857), book("N", "Births 1800-1810", 1800, 1810), book("U", "Deaths 1805-1820", 1805, 1820)] } } });
  assert.equal(d.near.books[0].find.title, "Births 1800-1810");
});

test("a very large town gets one line instead of swamping the list, and a capped one says how many it cannot list", () => {
  const d = run(near, { places });
  assert.deepEqual(d.near.big, [{ pid: "huge", town: "Hugeton", count: 756 }]);
  assert.ok(!d.near.books.some((b) => b.pid === "huge"));
  assert.deepEqual(d.near.unlisted, [{ pid: "capped", town: "Capped", count: 67 }]);
  assert.equal(d.near.books.filter((b) => b.pid === "capped").length, 2);
});

test("a town whose book list has not arrived is named as waiting, not as having nothing", () => {
  const d = run({ "volume:F1": found("Baptisms 1860-1870", "alpha") }, { places: {} });
  assert.deepEqual(d.near.waiting, ["alpha"]);
  assert.equal(d.near.books.length, 0);
});

test("cannot get at yet is by name; done is books read in full, by town", () => {
  const d = run({
    "source:z": { t: "Zed site", by: { [S]: { state: "blocked", note: "A bot check." } } },
    "source:a": { t: "Aye site", by: { [S]: { state: "blocked" } } },
    "volume:D2": mark("Deaths 1900", "beta", { [S]: { state: "searched" } }, { walked: [[1, 5]] }),
    "volume:D1": mark("Births 1800", "beta", { [S]: { state: "exhausted" } }),
    "volume:D3": mark("Births 1810", "alpha", { [S]: { state: "found" } }, { walked: [[1, 5]] }),
    "source:w": { t: "Walked source", by: { [S]: { state: "exhausted" } } },
    "volume:X": mark("Part read", "alpha", { [S]: { state: "searched", done: [[42, 47]] } }),
  }, { places });
  assert.deepEqual(d.blocked.map((r) => r.title), ["Aye site", "Zed site"]);
  assert.equal(d.blocked[1].note.blocked, "A bot check.");
  assert.equal(d.done.total, 3);
  assert.deepEqual(d.done.towns.map((g) => g.town + ": " + g.rows.map((r) => r.title).join(", ")), ["Alpha: Births 1810", "Beta: Births 1800, Deaths 1900"]);
});

test("with several families, what any one of them marked counts", () => {
  const d = T.build({ slugs: ["a", "b"], places: {}, marks: { "volume:V": mark("Both", "alpha", { a: { state: "found" }, b: { state: "planned", since: "2026-02-01" } }) } });
  assert.equal(d.todo.length, 1);
  assert.deepEqual(d.todo[0].fams, ["a", "b"]);
});

test("the page offers both orders and loads the arithmetic before it draws", () => {
  const page = read("src/pages/my-research.astro"), over = read("public/js/research-overview.js");
  assert.ok(page.indexOf("/js/research-todo.js") > 0 && page.indexOf("/js/research-todo.js") < page.indexOf("define:vars={{ BASE"));
  assert.match(page, /\["town", "By town"\], \["todo", "By what to do"\]/);
  for (const title of ["Your to-do list", "Send what is already written", "Open next, near your finds", "Waiting for a reply", "Cannot get at yet", '"Done"']) assert.ok(page.includes(title), title);
  assert.doesNotMatch(over, /What to do first/);
  assert.match(over, /ra-show-todo/);
});

test("one total for the books near your finds: the listed ones, the big town's count and the capped town's rest, so the gap card and the list agree", () => {
  const d = run(near, { places });
  const listed = d.near.books.length;
  assert.equal(d.near.all, listed + 756 + 67);
  assert.equal(d.near.allTowns, new Set(d.near.books.map((b) => b.pid).concat(["huge", "capped"])).size);
});

test("the gap card's button names the section it counts and the page scrolls there", () => {
  assert.match(read("public/js/research-brief-view.js"), /ra-show-todo", \{ detail: \{ section: "near" \} \}/);
  const page = read("src/pages/my-research.astro");
  assert.match(page, /id="mrtd-' \+ n \+ '"/);
  assert.match(page, /getElementById\("mrtd-3"\)/);
  assert.match(page, /in all\.<\/b>/);
});
