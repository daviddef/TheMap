/* The Tree Canvas's Fix list: the model (the reader's rows plus the Compare groups), the decisions kept under the existing store, last-write-wins across devices, the cap on
   what the six-word copy carries, and the shape of the page. Everything in these fixtures is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { create, hashKey, mergeRows, wOf, fileTextOf, rowsFrom, parseRows } from "../public/roots/js/decisions.js";
import { issuesByPerson, GROUPS } from "../public/roots/js/checklist.js";
import { buildModel, rrView, createState, tally, visible, personIndex, peopleOf, toOpen, copyActions, cmpKey, cmpSections, hay, MAX_CMP, PAGE, BATCH, PRIORITY, levelOf, arranged, rowSort, nameMatcher, catalogueChoices, foldWords } from "../public/tree-canvas/fixlist.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = p => fs.readFileSync(path.join(here, "..", p), "utf8");
const mod = { exports: {} };
new Function("module", read("public/js/research-file.js"))(mod);
const RF = mod.exports;
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };

/* a reader message like the worker's `checklist`: sections in group order, each row with its own key */
function fixture(n = 40) {
  const places = [], years = [], dates = [], dupes = [], names = [];
  for (let i = 0; i < n; i++) {
    places.push({ key: "p|Place " + i + ", Land", raw: "Place " + i + ", Land", to: "Plaace " + i + ", Land", count: 2, people: [{ id: "I" + i, name: "Ann Test" + i, ev: "Birth", date: "1800" }, { id: "I" + (i + 1), name: "Bo Test" + i, ev: "Death", date: "1850" }], next: "Paste it in." });
    years.push({ key: "y|I" + i, id: "I" + i, name: "Ann Test" + i, kind: "none", place: "", note: "No birth year" });
    dates.push({ key: "x|I" + i + "|Died before born", id: "I" + i, name: "Ann Test" + i, note: "Died (1700) before being born (1800)", born: 1800, died: 1700, with: "" });
    names.push({ key: "n|I" + i, id: "I" + i, name: "", kind: "none", note: "No name recorded", kin: "father Cy Test", born: 1801, place: "" });
  }
  dupes.push({ key: "m|I1|I2", a: "I1", b: "I2", an: "Ann Test1", bn: "Ann Test2", ay: 1800, by: 1801, ap: "", bp: "", strong: true, note: "Same name" });
  const sections = [
    { key: "places", title: "Fix these places", how: "x", items: places }, { key: "check", title: "Check these places", how: "x", items: [] }, { key: "decide", title: "Places to decide", how: "x", items: [] },
    { key: "years", title: "People without a birth year", how: "x", items: years }, { key: "names", title: "People without a full name", how: "x", items: names }, { key: "dates", title: "Dates that do not add up", how: "x", items: dates },
    { key: "dupes", title: "Maybe the same person", how: "x", items: dupes }, { key: "apart", title: "Groups not joined to the main tree", how: "x", items: [] },
  ];
  const groups = GROUPS.map(g => ({ key: g.key, title: g.title, how: g.how, sections: g.sections.filter(k => sections.some(s => s.key === k)) }));
  return { sections, groups, main: 100, counts: Object.fromEntries(sections.map(s => [s.key, s.items.length])) };
}

test("the model keeps the reader's sections, groups and counts exactly", () => {
  const m = fixture(), model = buildModel(m, null, "t");
  assert.deepEqual(model.sections.map(s => s.key), m.sections.map(s => s.key));
  assert.deepEqual(model.groups.map(g => g.key), GROUPS.map(g => g.key));
  const t = tally(model, createState(null));
  for (const s of m.sections) assert.equal(t.sec[s.key].total, m.counts[s.key], s.key);
  assert.equal(t.total, Object.values(m.counts).reduce((a, b) => a + b, 0));
  assert.equal(t.open, t.total, "nothing is done yet");
  assert.deepEqual(rrView(model).counts, m.counts, "the Roots & Routes functions see exactly its own sections");
  assert.equal(model.hasCmp, false);
  assert.equal(model.byKey.size, t.total, "every row has a key of its own");
});

test("a section a group does not name is kept under Other, and no reader message still gives an empty list", () => {
  const m = fixture(3); m.sections.push({ key: "newkind", title: "New", how: "", items: [{ key: "z|1", id: "I1", name: "X" }] });
  assert.equal(buildModel(m, null, "t").groups.at(-1).key, "other");
  assert.equal(buildModel(null, null, "").total, 0);
});

/* ---- the Compare groups ---- */
const CMP = {
  missing: [{ ak: "booyzen:P1", name: "Anna Example", yrs: "1790–1850", place: "Senj", archive: "Booyzen", url: "https://booyzen.defranceski.com/people/anna/", rel: "father", relName: "Ann Test1", relId: "I1", text: "Name: Anna Example" },
    { ak: "", name: "no key: dropped" }, null, "junk"],
  differs: [{ fid: "I1", fkey: "you:I1", fname: "Ann Test1", ak: "booyzen:P2", aname: "Ann Test1", archive: "Booyzen", url: "javascript:alert(1)", reason: "died 1859 against 1854" }, { fid: "", ak: "x", reason: "no file person: dropped" }],
};
test("Compare rows are cleaned, keyed, and put in a group of their own", () => {
  const model = buildModel(fixture(3), CMP, "tree-key");
  assert.equal(model.hasCmp, true); assert.equal(model.groups.at(-1).key, "compare");
  const [miss, diff] = [model.bySec.get("cmpmiss"), model.bySec.get("cmpdiff")];
  assert.equal(miss.items.length, 1); assert.equal(diff.items.length, 1);
  assert.equal(diff.items[0].url, "", "an address that is not https is dropped");
  assert.match(miss.items[0].key, /^cmp\|m\|[0-9a-z]+$/); assert.match(diff.items[0].key, /^cmp\|d\|[0-9a-z]+$/);
  assert.deepEqual(rrView(model).sections.map(s => s.key).filter(k => k.startsWith("cmp")), [], "the Roots & Routes exports never carry them");
  assert.deepEqual(peopleOf(diff, diff.items[0]), [{ id: "I1", name: "Ann Test1" }]);
  assert.equal(peopleOf(miss, miss.items[0])[0].via, true, "the file person a missing person hangs from is marked as the relation, not a row's own person");
});
test("a Compare key names no one and nothing, and is stable for the same tree and different for another", () => {
  const a = cmpKey("f:my-file.ged|1000|50", "m", "booyzen:P1"), b = cmpKey("f:my-file.ged|1000|50", "m", "booyzen:P1"), c = cmpKey("f:other.ged|1000|50", "m", "booyzen:P1");
  assert.equal(a, b); assert.notEqual(a, c);
  assert.doesNotMatch(a, /booyzen|P1|my-file/);
  const s = mem(), d = create(s); d.setOn(true); d.put(a, "d", true);
  assert.doesNotMatch(s.getItem("ra-fix-decisions-v1"), /booyzen|my-file|Anna|Ann Test|1859/, "the store holds a hash of a hash");
  assert.notEqual(cmpKey("t", "d", "I1", "a:1", "died 1859 against 1854"), cmpKey("t", "d", "I1", "a:1", "born 1700 against 1701"), "a different disagreement is a different row");
});
test("Compare rows are capped", () => {
  const many = { missing: Array.from({ length: MAX_CMP + 50 }, (_, i) => ({ ak: "a:" + i, name: "N" + i })), differs: [] };
  assert.equal(cmpSections(many, "t")[0].items.length, MAX_CMP);
});

/* ---- decisions: the same store, the same keys as Roots & Routes ---- */
test("a tick is kept under the Roots & Routes row's own key, so the two pages agree", () => {
  const s = mem(), store = create(s); store.setOn(true);
  const model = buildModel(fixture(5), null, "t"), key = model.sections[0].items[2].key;
  store.put(key, "d", true);                       // what /roots/ does when its checkbox is ticked
  const st = createState(store); st.load(model);
  assert.equal(st.isDone(key), true); assert.equal(st.ticked.size, 1);
  const k2 = model.sections[3].items[1].key; st.set(k2, "a", true); st.flush();   // what the canvas does
  assert.equal(create(s).get(k2).a, 1, "and /roots/ finds it");
});
test("decisions round trip: tick, leave as is, take back, reload", () => {
  const s = mem(), store = create(s); store.setOn(true);
  const model = buildModel(fixture(5), null, "t"), st = createState(store), items = model.sections[0].items;
  st.set(items[0].key, "d", true); st.set(items[1].key, "a", true); st.setMany([items[2].key, items[3].key], "d", true); st.flush();
  st.set(items[2].key, "d", false); st.flush();
  const again = createState(create(s)); assert.equal(again.load(model), 3);
  assert.deepEqual([...again.ticked].sort(), [items[0].key, items[3].key].sort()); assert.deepEqual([...again.asIs], [items[1].key]);
  assert.equal(again.isOpen(items[2].key), true, "a taken-back tick is open again");
  const t = tally(model, again); assert.equal(t.done, 2); assert.equal(t.asis, 1); assert.equal(t.handled, 3); assert.equal(t.open, t.total - 3);
});
test("while keeping is off nothing is written, and the page says so by returning false", () => {
  const s = mem(), store = create(s), st = createState(store), model = buildModel(fixture(2), null, "t");
  st.set(model.sections[0].items[0].key, "d", true); assert.equal(st.flush(), false); assert.equal(s._m.size, 0);
  assert.equal(st.isDone(model.sections[0].items[0].key), true, "it still counts on this page");
});
test("a decisions file from before this change still applies, and rows from a file apply without being kept", () => {
  const model = buildModel(fixture(3), null, "t"), key = model.sections[0].items[0].key;
  const old = { [hashKey(key)]: { d: 1, t: "2026-11-01" } };          // no `w`: made by Roots & Routes before
  const st = createState(create(mem())); assert.equal(st.load(model, old), 1); assert.equal(st.isDone(key), true);
  assert.deepEqual(parseRows(fileTextOf(rowsFrom(new Set(), new Set([key])))), rowsFrom(new Set(), new Set([key])));
});
test("a store from before Compare was added reads: rows without `w`, and an extra tombstone, are fine to old code", () => {
  const s = mem(), a = create(s); a.setOn(true); a.put("k", "d", true, "2026-11-01"); assert.deepEqual(a.get("k"), { d: 1, t: "2026-11-01" });
  const rows = JSON.parse(s.getItem("ra-fix-decisions-v1")).rows; assert.equal("w" in Object.values(rows)[0], false, "a row written with an explicit day carries no stamp");
});

/* ---- last write wins ---- */
test("an untick on one device is an untick on the other", () => {
  const a = create(mem()), b = create(mem()); a.setOn(true); b.setOn(true);
  a.put("x", "d", true); const w1 = wOf(JSON.parse(a.fileText()).rows[hashKey("x")]);
  b.load(a.fileText()); assert.equal(b.get("x").d, 1);
  const later = Date.now() + 5; const realNow = Date.now; Date.now = () => later;
  try { b.put("x", "d", false); } finally { Date.now = realNow; }
  assert.equal(b.get("x"), null, "b took it back");
  a.load(b.fileText()); assert.equal(a.get("x"), null, "and a follows");
  assert.equal(a.count(), 0); assert.ok(wOf(JSON.parse(a.fileText()).rows[hashKey("x")]) > w1);
});
test("an older copy never undoes a newer decision, and an old client's rows still merge the old way", () => {
  assert.deepEqual(mergeRows({ h: { d: 1, t: "2026-11-05", w: 2000 } }, { h: { d: 1, a: 1, t: "2026-11-01", w: 1000 } }), { h: { d: 1, t: "2026-11-05", w: 2000 } });
  assert.deepEqual(mergeRows({ h: { t: "2026-11-05", w: 2000 } }, { h: { d: 1, t: "2026-11-05", w: 1000 } }), { h: { t: "2026-11-05", w: 2000 } }, "the later tombstone beats the older tick");
  assert.deepEqual(mergeRows({ h: { a: 1, t: "2026-01-01" } }, { h: { d: 1, t: "2026-02-02" } }), { h: { a: 1, d: 1, t: "2026-02-02" } }, "neither has a stamp: both stay, as before");
  assert.deepEqual(mergeRows({ h: { d: 1, w: 1000, t: "2026-11-05" } }, { h: { a: 1, w: 1000, t: "2026-11-05" } }).h.a, 1, "the same moment keeps both");
  assert.equal(wOf({ t: "2026-11-05" }), Date.parse("2026-11-05")); assert.equal(wOf(null), 0);
});
test("the six-word file merges the same way, and caps what it carries", () => {
  assert.deepEqual(RF.mergeDecisions({ h: { d: 1, t: "2026-11-05", w: 2000 } }, { h: { t: "2026-11-06", w: 3000 } }), { h: { t: "2026-11-06", w: 3000 } });
  assert.deepEqual(RF.mergeDecisions({ h: { a: 1, t: "2026-01-01" } }, { h: { d: 1, t: "2026-02-02" } }), { h: { a: 1, d: 1, t: "2026-02-02" } });
  const prog = { v: 1, active: null, lines: {}, marks: {} }, few = { h1: { a: 1, t: "2026-11-01" } };
  assert.deepEqual(RF.buildBackup(prog, few).decisions, few, "under the cap the file is exactly what it was");
  const big = {}; for (let i = 0; i < RF.MAX_DECISIONS + 500; i++) big["h" + i] = i < 100 ? { t: "2026-11-01", w: 1e12 + i } : { d: 1, t: "2026-11-01", w: 1e12 + i };
  const out = RF.buildBackup(prog, big).decisions;
  assert.equal(Object.keys(out).length, RF.MAX_DECISIONS); assert.equal(Object.keys(big).length, RF.MAX_DECISIONS + 500, "the device keeps them all");
  assert.equal(Object.keys(out).filter(k => !out[k].d && !out[k].a).length, 0, "tombstones go first");
  assert.ok(JSON.stringify(out).length < 1.2e6, "well under the server's 2 MB");
});

/* ---- filters, people, open all, paste-ready ---- */
test("filters: still to do, done, left as is, search, one person", () => {
  const model = buildModel(fixture(10), null, "t"), st = createState(null), s = model.bySec.get("years");
  st.ticked.add(s.items[0].key); st.asIs.add(s.items[1].key);
  assert.equal(visible(s, st, {}).length, 8); assert.equal(visible(s, st, { mode: "done" }).length, 1); assert.equal(visible(s, st, { mode: "asis" }).length, 1); assert.equal(visible(s, st, { mode: "all" }).length, 10);
  assert.equal(visible(s, st, { mode: "all", q: "ann test3" }).length, 1);
  assert.equal(visible(model.bySec.get("places"), st, { mode: "all", personId: "I3" }).length, 2, "a place row names its people: I3 is on rows 2 and 3");
  assert.equal(hay(s, s.items[0]).includes("ann test0"), true);
  const idx = personIndex(model); assert.ok(idx.get("I3").some(x => x.s.key === "years") && idx.get("I3").some(x => x.s.key === "dates"));
});
test("Open all: ten people at a time, each person once, rows ticked or left as is skipped", () => {
  const model = buildModel(fixture(30), null, "t"), st = createState(null), secs = [model.bySec.get("years"), model.bySec.get("dates")];
  const all = toOpen(secs, st); assert.equal(all.length, 30, "a person on two rows is one tab");
  st.ticked.add(secs[0].items[0].key); assert.equal(toOpen(secs, st).length, 30, "still on the other row");
  st.ticked.add(secs[1].items[0].key); assert.equal(toOpen(secs, st).length, 29);
  assert.equal(BATCH, 10); assert.equal(PAGE, 100);
  const cm = buildModel(null, CMP, "t"); assert.equal(toOpen([cm.bySec.get("cmpmiss")], st).length, 0, "the relation of a missing person is not opened for them");
});
test("paste-ready lines: new and old text, and each candidate", () => {
  const model = buildModel(fixture(2), null, "t"), p = model.bySec.get("places").items[0];
  assert.deepEqual(copyActions({ key: "places" }, p).map(a => a.text), [p.to, p.raw]);
  assert.deepEqual(copyActions({ key: "decide" }, { cands: ["A, X", "B, Y"] }).map(a => a.text), ["A, X", "B, Y"]);
  assert.deepEqual(copyActions({ key: "years" }, {}), []);
});

/* ---- the per-person list and the "!" marks ---- */
test("issuesByPerson carries each row's key and section, so a mark can follow the decision", () => {
  const m = fixture(4), F = issuesByPerson({ ...m, groups: m.groups }), one = F.byId.I1;
  assert.ok(one.length >= 3 && one.every(x => typeof x.key === "string" && x.key && x.sk && x.k === x.sk));
  const st = createState(null); st.ticked.add(one[0].key);
  assert.equal(one.filter(x => st.isOpen(x.key)).length, one.length - 1);
});

/* ---- big lists ---- */
test("a very large list is counted, filtered and indexed in well under a second", () => {
  const t0 = Date.now(), m = fixture(2500), model = buildModel(m, null, "t"), st = createState(null);
  for (const s of model.sections) s.items.forEach((i, k) => { if (k % 3 === 0) st.ticked.add(i.key); });
  const t = tally(model, st), v = visible(model.bySec.get("years"), st, { q: "ann test12" }), idx = personIndex(model);
  assert.ok(t.total > 9000 && t.done > 3000 && v.length > 0 && idx.size > 2000);
  assert.ok(Date.now() - t0 < 1500, "took " + (Date.now() - t0) + " ms");
});

/* ---- the page ---- */
const app = read("public/tree-canvas/app.js"), html = read("src/pages/tree-canvas/index.astro"), rows = read("public/tree-canvas/fixlist-rows.js"), css = read("public/tree-canvas/fixrows.css");
test("the page: a workspace like Your file, with ARIA, Esc, inert, a progress bar, and the Settings hint", () => {
  assert.match(html, /<main id="fx" hidden aria-labelledby="fxTitle">/); assert.match(html, /role="progressbar"/); assert.match(html, /id="fx-q"/); assert.match(html, /id="fx-keepon"/);
  assert.match(html, /href="\/tree-canvas\/fixrows\.css"/); assert.doesNotMatch(html, /<style/, "the page's CSP allows no inline style");
  assert.match(app, /key === 'Escape' && !\$\('#fx'\)\.hidden && \$\('#sg'\)\.hidden/, "Esc closes the Fix list unless Settings is over it");
  assert.match(app, /\$\('#fx'\)\.inert = true/, "Settings makes the Fix list inert while it is over it");
  assert.match(app, /tcFixList/); assert.match(app, /tcFixCompare/); assert.match(app, /tcShow/); assert.match(app, /dec\.autoOn\(\)/);
});
test("the Compare status is a ❓ with its meaning in a tooltip and label, never the word check, and never a button", () => {
  assert.match(rows, /'❓'/); assert.match(rows, /setAttribute\('aria-label', t\)/); assert.match(rows, /e\.title = t/);
  assert.doesNotMatch(rows.slice(rows.indexOf("export function qMark"), rows.indexOf("export function rowEl")), /'button'|>check</i);
});
test("the row CSS in the canvas build is the page's, and the canvas has the Fix button and the messages", () => {
  const tpl = read("../scripts/roots/tree-canvas.template.html");
  assert.ok(tpl.includes(css.trim()), "fixrows.css is inside the vendored canvas (rebuild the canvas if this fails)");
  assert.match(tpl, /id="bFix"/); assert.match(tpl, /tcFixList/); assert.match(tpl, /tcFixCompare/); assert.match(tpl, /Open the full Fix list/); assert.match(tpl, /Nothing to fix for /);
  assert.doesNotMatch(tpl, /FIX_SHOW|fixAllHTML/, "the right pane no longer holds the whole list");
});
test("the Roots & Routes page no longer has a Fix tab (removed 19 Nov 2026); the shared modules the canvas Fix list reads are still there", () => {
  const rr = read("public/roots/js/app.js"); assert.doesNotMatch(rr, /function fixRow\(s, i\)|function drawFix\(\)|openAllBar/);
  assert.match(read("public/roots/js/decisions.js"), /export const store/); assert.match(read("public/roots/js/checklist.js"), /export function issuesByPerson/);
});

/* ---- priority and order ---- */
test("every section the reader or Compare can make has a rank, and the ranks are 1..N once each", () => {
  const keys = ["places", "check", "decide", "years", "names", "leads", "dates", "suspect", "ages", "dupes", "apart", "viaph", "cmpmiss", "cmpdiff"];
  for (const k of keys) assert.ok(PRIORITY[k] && PRIORITY[k].why.length > 20, k + " has a rank and a reason");
  assert.deepEqual(Object.values(PRIORITY).map(p => p.rank).sort((a, b) => a - b), keys.map((_, i) => i + 1));
});
test("the rule: orphans and duplicates first, a birth year above today's country on an older date, High / Medium / Low from the rank", () => {
  const r = k => PRIORITY[k].rank;
  assert.ok(r("apart") < r("dupes") && r("dupes") < r("years"));
  assert.ok(r("years") < r("ages") && r("years") < r("places") && r("years") < r("decide"));
  assert.ok(r("ages") === Math.max(...Object.values(PRIORITY).map(p => p.rank)), "country on an older date is last");
  assert.equal(levelOf(r("apart")), "High"); assert.equal(levelOf(r("years")), "High"); assert.equal(levelOf(r("viaph")), "Medium"); assert.equal(levelOf(r("dates")), "Medium"); assert.equal(levelOf(r("cmpmiss")), "Medium"); assert.equal(levelOf(r("ages")), "Low");
  const m = buildModel(fixture(3), null, "t"); for (const s of m.sections) assert.ok(s.rank && s.level && s.why, s.key + " carries its priority");
});
test("order: priority puts the groups by their best section and keeps each group together; list order is Roots & Routes'; most-to-do follows the counts", () => {
  const m = buildModel(fixture(5), null, "t"), st = createState(null), tl = tally(m, st);
  const keysOf = o => arranged(m, tl, o).map(x => x.g.key);
  assert.deepEqual(keysOf("list"), m.groups.filter(g => g.sections.length).map(g => g.key), "list order is the reader's");
  const pr = arranged(m, tl, "priority");
  assert.equal(pr[0].g.key, "join", "orphans and duplicates (Merge or connect people) come first");
  assert.ok(keysOf("priority").indexOf("find") < keysOf("priority").indexOf("place"), "a missing birth year before a place correction");
  for (const x of pr) assert.deepEqual(x.secs.map(s => s.rank), [...x.secs.map(s => s.rank)].sort((a, b) => a - b), x.g.key + " sections run by rank");
  assert.equal(pr.flatMap(x => x.secs).length, m.sections.filter(s => m.groups.some(g => g.sections.includes(s.key))).length, "no section is lost or repeated");
  const most = arranged(m, tl, "most"); assert.equal(most[0].g.key, "find", "birth years and names: 10 rows, the most"); assert.deepEqual(most[0].secs.map(x => x.key), ["years", "names"]);
  const a = m.sections.find(s => s.key === "dupes"); st.setMany(a.items.map(i => i.key), "d", true);
  assert.equal(arranged(m, tally(m, st), "priority")[0].g.key, "join", "ticking rows does not move a section: the rank is fixed");
});
test("the order inside a section: most events first, oldest birth first, branch size, name, or as listed; rows without the value go last", () => {
  const items = [{ key: "a", raw: "B", count: 1 }, { key: "b", raw: "A", count: 7 }, { key: "c", raw: "C", count: 3 }];
  assert.deepEqual(rowSort({ key: "places", items }, "useful").map(i => i.key), ["b", "c", "a"]);
  assert.deepEqual(rowSort({ key: "places", items }, "name").map(i => i.raw), ["A", "B", "C"]);
  assert.deepEqual(rowSort({ key: "places", items }, "list").map(i => i.key), ["a", "b", "c"]);
  const ppl = [{ key: "1", name: "X", born: null }, { key: "2", name: "Y", born: 1850 }, { key: "3", name: "Z", born: 1700 }];
  assert.deepEqual(rowSort({ key: "names", items: ppl }, "useful").map(i => i.key), ["3", "2", "1"]);
  const apart = [{ key: "s", size: 2, first: "S" }, { key: "t", size: 9, first: "T" }];
  assert.deepEqual(rowSort({ key: "apart", items: apart }, "useful").map(i => i.key), ["t", "s"]);
  assert.deepEqual(rowSort({ key: "dupes", items: [{ key: "q", ay: 1900, by: 1899 }, { key: "r", ay: 1800, by: null }] }, "useful").map(i => i.key), ["r", "q"]);
  const m = buildModel(fixture(150), null, "t"), s = m.bySec.get("years"), st = createState(null);
  assert.equal(visible(s, st, { mode: "all", rows: "name" }).length, 150, "sorting never drops a row");
  assert.equal(visible(s, st, { mode: "open" }).length, 150);
});
test("the page: the Order and Rows controls, remembered in localStorage inside a try, and one aligned line per section", () => {
  assert.match(html, /id="fx-order"/); assert.match(html, /id="fx-rows"/);
  const v = read("public/tree-canvas/fixlist-view.js"); assert.match(v, /try \{[^}]*localStorage/); assert.match(v, /ra-fix-order/); assert.match(v, /ra-fix-rows/);
  assert.match(v, /fx-gact[^']*'[^]*head\.append\(h\); if \(x\.total && g\.key !== 'compare'\) head\.append\(openAllBar/, "the Open next control sits in the group's own header line");
  const css = read("public/tree-canvas/page.css"); assert.match(css, /\.fx-sec > summary \{[^}]*grid-template-columns/); assert.doesNotMatch(css, /\.fx-sec \{[^}]*border: 2px/);
});

/* ---- the four blockers from the comparison with Roots & Routes: the kept-file door, Atlas links kept, the living line, the cap message ---- */
class Fake {
  constructor(tag) { this.tag = tag; this.childNodes = []; this.attrs = {}; this.classList = { add() {}, remove() {}, contains: () => false, toggle() {} }; this.className = ""; this.textContent = ""; }
  append(...c) { for (const x of c) this.childNodes.push(typeof x === "string" ? { text: x } : x); }
  setAttribute(k, v) { this.attrs[k] = v; }
  all(f, out = []) { for (const c of this.childNodes) if (c instanceof Fake) { if (f(c)) out.push(c); c.all(f, out); } return out; }
}
const fakeDoc = { createElement: t => new Fake(t) };
const person = { id: "I1", name: "Ann Test", nl: { given: { t: "Ann", u: "/your-name/?n=Ann" }, sur: { t: "Test", u: "/surname/test/" } } };
test("blocker 2: with a MyHeritage link set the name links to MyHeritage AND the Atlas's name pages stay as their own links; without one the name's words are the Atlas links", async () => {
  const { personLine } = await import("../public/tree-canvas/fixlist-rows.js");
  const withMh = personLine(fakeDoc, { links: { url: () => ({ mh: "https://www.myheritage.com/x", tree: "https://www.myheritage.com/t", anc: "" }) } }, person);
  const hrefs = withMh.all(e => e.tag === "a").map(a => a.href);
  assert.ok(hrefs.includes("https://www.myheritage.com/x"), "the name is the MyHeritage profile link");
  assert.ok(hrefs.includes("https://recordatlas.org/surname/test/") && hrefs.includes("https://recordatlas.org/your-name/?n=Ann"), "the surname and given-name pages are still linked: " + hrefs.join(" "));
  assert.equal(withMh.all(e => e.tag === "a" && e.className === "fx-name").length, 1, "one name link");
  const none = personLine(fakeDoc, { links: { url: () => null } }, person);
  assert.deepEqual(none.all(e => e.tag === "a").map(a => a.href), ["https://recordatlas.org/your-name/?n=Ann", "https://recordatlas.org/surname/test/"], "no tree link: the name's own words are the Atlas links, as before");
  const arch = personLine(fakeDoc, { links: { url: () => ({ mh: "https://www.myheritage.com/x" }) } }, { name: "A B", nl: person.nl }, { archive: "Falco", href: "https://falco.defranceski.com/p/1/" });
  assert.deepEqual(arch.all(e => e.tag === "a").map(a => a.href), ["https://falco.defranceski.com/p/1/"], "an archive row is the archive's page, unchanged");
});
test("blocker 3: one plain line says whether living people are included, from the canvas's living lock, with a way to Settings", () => {
  assert.match(html, /id="fx-living" hidden><span><\/span> <button type="button" class="stlink" id="fx-living-set">/);
  const v = read("public/tree-canvas/fixlist-view.js");
  assert.match(v, /Living people are left out of this list\./); assert.match(v, /Living people are included in this list\./);
  assert.match(v, /cfg\.livingHidden && cfg\.livingHidden\(\)/); assert.match(v, /#fx-living-set/);
  assert.match(app, /livingHidden: \(\) => hide/, "the lock is the page's own `hide`, the one that asked the reader for the list (askFix: living: !hide)");
  assert.match(app, /cmd: 'checklist', living: !hide/);
});
test("blocker 4: the cap says how many decisions it leaves out of the six-word copy, and changes nothing else", () => {
  const rowsOf = (live, undone) => { const o = {}; for (let i = 0; i < live; i++) o["d" + i] = { d: 1, t: "2026-11-01", w: 1e12 + i }; for (let i = 0; i < undone; i++) o["u" + i] = { t: "2026-11-01", w: 1e12 + i }; return o; };
  assert.deepEqual(RF.capInfo(rowsOf(5, 2), 10), { kept: 7, decisions: 0, undone: 0 }, "under the cap: nothing left out");
  assert.deepEqual(RF.capInfo(rowsOf(12, 3), 10), { kept: 10, decisions: 2, undone: 3 }, "tombstones go first, then the oldest decisions");
  assert.deepEqual(RF.capInfo(rowsOf(4, 9), 10), { kept: 10, decisions: 0, undone: 3 }, "only undone ticks left out: no decision is dropped");
  const out = RF.capDecisions(rowsOf(12, 3), 10); assert.equal(Object.keys(out).length, 10);
  assert.ok(!("d0" in out) && !("d1" in out) && "d2" in out && "d11" in out, "the two oldest decisions are the ones left out");
  assert.deepEqual(Object.keys(RF.capDecisions(rowsOf(3, 0))).length, 3);
  const big = rowsOf(RF.MAX_DECISIONS + 300, 0); assert.equal(RF.MAX_DECISIONS, 15000);
  assert.deepEqual(RF.capInfo(big), { kept: 15000, decisions: 300, undone: 0 });
  assert.equal(Object.keys(RF.buildBackup({ v: 1, active: null, lines: {}, marks: {} }, big).decisions).length, 15000, "the cap itself is unchanged");
  const v = read("public/tree-canvas/fixlist-view.js");
  assert.match(v, /beyond the ' \+ n0\(cap\.kept\) \+ ' the six words can carry/); assert.match(v, /stay' : 'stays|they stay/); assert.match(app, /capInfo: rows =>/);
  assert.match(read("public/js/research-file.js"), /WHAT IS DROPPED, AND WHAT THAT MEANS/, "what is dropped is written down where the cap is");
});
test("blocker 1: a kept file has a Fix list button that opens it on the Fix list, and the start screen shows the saved fix line", () => {
  assert.match(html, /id="stFixSaved"[^>]*hidden/); assert.match(html, /id="stFixTxt"/); assert.match(html, /\/my-research\/#fixes/);
  assert.match(app, /btn\('trbtn', 'Check'[^]*openKept\(r, 'fix'\)/); assert.match(app, /reopen\(g, null\)/); assert.match(app, /g\.kept \? openKept\(g\.kept, to\)/, "the card opens its kept file; the Check button opens it on the people, places and orphans checks");
  assert.match(app, /function start\(bytes, name, via, link, to\)[^]*openTo = to \|\| null/);
  assert.match(app, /fixRefresh\(true\);\n\s*if \(openTo === 'fix'\) \{ openTo = null; openFX\(null\); \}/, "the Fix list opens when the reader's list arrives");
  assert.match(app, /if \(r\.from !== 'tree\.json'\)/, "a tree.json has no Fix list");
  assert.match(app, /const trees = rememberOn\(\) \? \(fixes\.all\(\) \|\| \{\}\) : \{\}/, "follows the keep-files switch, reads the summary the Fix list already keeps");
  assert.match(app, /s\.total - s\.done - s\.asis/, "left to fix: the same sum /roots/ makes");
  assert.doesNotMatch(app.slice(app.indexOf("function savedFix")), /setItem\(/, "the line stores nothing");
});

/* ---- research names ---- */
const CAT = [
  { id: "defranceschi", name: "Defranceschi", a: ["Defranceschi"], m: [["Defranceschi", "same"], ["Defranceski", "same"], ["Defrančeski", "same"], ["di Franceschi", "attested"], ["Dafranceschi", "lead"], ["Franceschi", "case-by-case"]] },
  { id: "adamic", name: "Adamich", a: ["blazevic"], m: [["Adamic", "same"]] },
  { id: "grah", name: "Grah", a: ["Blažević"], m: [["Grah", "same"], ["Grach", "lead"]] },
  { id: "darcy", name: "D'Arcy", a: ["darcy"], m: [["Darcy", "same"], ["D'Arcy", "same"]] },
];
test("a research name stands for every spelling the Atlas lists as that name, and for the unconfirmed leads, but not for a form that is sometimes someone else's", () => {
  const c = catalogueChoices(CAT), n = c.names.find(x => x.id === "defranceschi");
  assert.deepEqual(n.forms.slice().sort(), ["Dafranceschi", "Defranceschi", "Defranceski", "Defrančeski", "di Franceschi"].sort());
  assert.ok(!n.forms.includes("Franceschi"), "case-by-case is left out: it would pull in every other family");
});
test("an archive is one choice however its name is spelled in the catalogue, and holds all of its names", () => {
  const c = catalogueChoices(CAT), b = c.archives.find(x => x.key === "blazevic");
  assert.equal(b.label, "Blažević", "the spelling with its accent is the label");
  assert.deepEqual(b.names, ["Adamich", "Grah"]); assert.ok(b.forms.includes("Adamic") && b.forms.includes("Grach"));
  assert.deepEqual(c.archives.map(a => a.label), ["Blažević", "darcy", "Defranceschi"], "A to Z");
  assert.deepEqual(c.names.map(x => x.name), ["Adamich", "D'Arcy", "Defranceschi", "Grah"], "names A to Z");
});
test("the name match is whole words, any typography, accents folded: Defranceschi is found in De Franceschi and Defrančeski, never inside another word", () => {
  const f = nameMatcher(catalogueChoices(CAT).names.find(x => x.id === "defranceschi").forms), hit = name => f({ key: "years" }, { id: "I1", name });
  for (const n of ["Anne De Franceschi", "Josephus de-Franceschi", "Mi di Franceschi", "Ante Defrančeski", "DEFRANCESKI", "Defranceschi, Ante"]) assert.ok(hit(n), n);
  for (const n of ["Amadifranceschi", "Anne Defranceschino", "Franceschi", "Maria Krosnjak"]) assert.ok(!hit(n), n);
  assert.deepEqual(foldWords("D\u2019Arcy"), ["d", "arcy"]); assert.ok(nameMatcher(["D'Arcy"])({ key: "x" }, { id: 1, name: "Darcy Jones" }), "D'Arcy and Darcy are one name");
  assert.equal(nameMatcher([]), null); assert.equal(nameMatcher(["", "  "]), null);
});
test("the Fix list shows only the rows that name the pick, and a group is found by anyone in it, not only the few it lists", () => {
  const s = { key: "apart", items: [
    { key: "a|1", size: 40, people: [{ id: "I1", name: "Anna Smith" }], sur: ["Smith", "Defranceski"] },   // the surname is not among the people the row lists
    { key: "a|2", size: 2, people: [{ id: "I2", name: "Bob Jones" }], sur: ["Jones"] },
  ] }, st = createState(null);
  const names = nameMatcher(["Defranceschi", "Defranceski"]);
  assert.deepEqual(visible(s, st, { mode: "open", names }).map(i => i.key), ["a|1"]);
  assert.equal(visible(s, st, { mode: "open" }).length, 2, "no pick: every row");
  const sec2 = { key: "years", items: [{ key: "y|1", id: "I3", name: "Ante Defranceski", kind: "none" }, { key: "y|2", id: "I4", name: "Zed Other", kind: "none" }] };
  assert.deepEqual(toOpen([sec2], st, { names }).map(p => p.id), ["I3"], "Open next 10 people follows the pick too");
});

test("the (i) on a Fix list section opens the section, because its explanation sits inside the closed <details>", () => {
  const v = read("public/tree-canvas/fixlist-view.js");
  const m = /info\.onclick = e => \{([^\n]*)\};/.exec(v);
  assert.ok(m, "the (i) has a click handler");
  assert.match(m[1], /d\.open = true/, "a closed section is opened, or the explanation stays hidden and the click does nothing");
  assert.match(m[1], /how\.hidden = !show/);
});
