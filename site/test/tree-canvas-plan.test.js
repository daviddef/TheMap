/* The Plan tab on the Tree Canvas (public/tree-canvas/plan-view.js): a read-only view of the plan the reader's worker makes. Drawn with textContent only, so a name or a place text from a file can
   never become markup; a source link that is not http(s) is dropped; the tab, the worker command and the page's wiring are all there. Everything here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPlanView } from "../public/tree-canvas/plan-view.js";

const here = path.dirname(fileURLToPath(import.meta.url)), read = f => fs.readFileSync(path.join(here, "..", f), "utf8");

class Fake {
  constructor(tag) { this.tag = tag; this.kids = []; this.className = ""; this.attrs = {}; this._t = ""; this.hidden = false; this.open = false; }
  set textContent(v) { this._t = String(v); this.kids = []; } get textContent() { return this._t + this.kids.map(k => (k instanceof Fake ? k.textContent : k)).join(""); }
  append(...c) { for (const x of c) this.kids.push(x); } replaceChildren(...c) { this.kids = c; this._t = ""; }
  setAttribute(k, v) { this.attrs[k] = v; }
  set innerHTML(v) { if (!/^<svg viewBox="0 0 24 24" aria-hidden="true">[^<>]*(<(circle|path|rect|ellipse)[^<>]*\/>)+<\/svg>$/.test(String(v))) throw new Error("innerHTML may only hold the fixed icon markup, never a name or place: " + String(v).slice(0, 60)); this._t = ""; this.kids = []; this.icon = true; }
  get classList() { const f = this; return { contains: c => new RegExp("(^|\\s)" + c + "(\\s|$)").test(f.className), add: c => { f.className += " " + c; }, remove: c => { f.className = f.className.split(/\s+/).filter(x => x !== c).join(" "); } }; }
  all(f, out = []) { for (const k of this.kids) if (k instanceof Fake) { if (f(k)) out.push(k); k.all(f, out); } return out; }
}
const doc = { createElement: t => new Fake(t) };
const find = (root, cls) => root.all(e => new RegExp("(^|\\s)" + cls + "(\\s|$)").test(e.className));

const camp = (o = {}) => ({ id: "b-1", kind: "births", label: "Baptisms and births", place: { name: "Northville", iso: "XX", today: null }, from: 1860, to: 1866, people: [{ id: "I1", name: "Ada Verdan", why: ["parents"], estimated: false }], count: 1, unit: ["person", "people"],
  surnames: [{ sur: "Verdan", forms: ["Verdan", "Verdin"] }], eras: [{ label: "The Old Kingdom", iso: "XX", at: 1860 }], events: [], denoms: [], sources: [{ title: "Births 1840-1880", url: "https://example.org/b", from: 1840, to: 1880, provider: "FamilySearch", access: "account", fit: "exact", cover: 1 }], more: 0, access: "account", score: 6, estimated: false, at: { lat: 1, lon: 2 }, ...o });
const planOf = (o = {}) => ({ summary: { people: 5, skippedLiving: 1, questions: 3, campaigns: 2, withSources: 1, gaps: 1, decide: 1, noAnchor: { births: 0, deaths: 0, marriages: 0 } }, start: [camp()], later: [], decide: [{ raw: "Springfield", tier: "ambiguous", why: "could be more than one place of that name", cands: [{ n: "Springfield", region: "North", k: "XX" }], people: 2 }],
  gaps: [camp({ id: "b-2", place: { name: "Southport", iso: "XX" }, sources: [], access: "none" })], overlaps: [], places: [], ...o });

function view(extra = {}) { const root = new Fake("div"), asked = []; const v = createPlanView({ root, doc, ask: f => asked.push(f), ...extra }); return { root, v, asked }; }

test("opening the tab asks the worker once, and shows a waiting line until the plan arrives", () => {
  const { root, v, asked } = view(); v.present(); v.present();
  assert.deepEqual(asked, [true], "made once per file, by default with the Atlas's full register lists");
  assert.match(root.textContent, /Making the plan/);
});

test("the plan is drawn: summary, start here, decide first, nothing listed, and a link to each register", () => {
  const { root, v } = view(); v.present(); v.setPlan({ plan: planOf(), full: false });
  const t = root.textContent;
  assert.match(t, /5 people planned \(1 living person left out\)/);
  assert.match(t, /Start here · 1/); assert.match(t, /Decide first · 1/); assert.match(t, /No register listed yet · 1/);
  assert.match(t, /Baptisms and births: Northville, 1860–1866/);
  assert.match(t, /Verdan \/ Verdin/);
  const a = root.all(e => e.tag === "a")[0];
  assert.equal(a.href, "https://example.org/b"); assert.equal(a.target, "_blank"); assert.match(a.rel, /noopener/);
  assert.match(t, /The Atlas has no register volume for these exact places and years yet/, "a gap is said as none listed");
  assert.match(t, /That is a gap in the Atlas, not a sign that nothing was kept/, "and says it is the Atlas's gap");
  assert.doesNotMatch(t.replace(/It never says[^.]*\./, ""), /no records exist|does not exist|do not exist|were destroyed/i, "and never as none existing (the lead line, which says it never will, is set aside)");
  assert.match(t, /Baptisms and births: Southport, 1860–1866/, "the gap is listed by place and years");
});

test("a gap is grouped by country with the sources to start from, as links; the plan's action buttons are icons with words as tooltips", () => {
  const gs = { XX: { name: "Xland", sources: [{ title: "National Archive of Xland", url: "https://example.org/na", kind: "national-archive", access: "free" }, { title: "Bad link", url: "javascript:alert(1)", kind: "index", access: "index" }] } };
  const { root, v } = view(); v.present(); v.setPlan({ plan: planOf({ gapSources: gs, everywhere: [{ title: "FamilySearch Library Catalog", url: "https://example.org/fs", kind: "catalogue", access: "account" }] }), full: false });
  const t = root.textContent;
  assert.match(t, /Xland · 1 piece of work/); assert.match(t, /Start with:/); assert.match(t, /National Archive of Xland/); assert.match(t, /For every country/);
  const hrefs = root.all(e => e.tag === "a").map(a => a.href);
  assert.ok(hrefs.includes("https://example.org/na") && hrefs.includes("https://example.org/fs"), "each source is a link");
  assert.equal(root.all(e => e.tag === "a" && /^javascript:/i.test(e.href || "")).length, 0, "a javascript: link is not drawn");
  const ib = root.all(e => e.tag === "button" && /(^|\s)fxplan-b(\s|$)/.test(e.className));
  assert.ok(ib.length >= 3, "copy, copy without names, add the full lists");
  for (const b of ib) { assert.ok(b.icon, "an icon, not words"); assert.ok(b.title && b.title.length > 6, "its words are its tooltip"); assert.ok(b.attrs["aria-label"], "and its screen-reader name"); assert.equal(b.textContent, "", "no visible label"); }
});

test("a name or place from the file is text, never markup, and a non-http link is dropped", () => {
  const evil = camp({ people: [{ id: "I9", name: "<img src=x onerror=alert(1)>", why: ["parents"], estimated: false }], sources: [{ title: "Bad link", url: "javascript:alert(1)", from: null, to: null, provider: "X", access: "unsurveyed", fit: "exact" }] });
  const { root, v } = view(); v.present(); v.setPlan({ plan: planOf({ start: [evil], decide: [{ raw: "<script>x</script>", tier: "not-found", why: "is not a place the Atlas knows", cands: [], people: 1 }] }), full: false });
  assert.ok(root.textContent.includes("<img src=x onerror=alert(1)>") && root.textContent.includes("<script>x</script>"), "shown as text");
  assert.equal(root.all(e => e.tag === "img" || e.tag === "script").length, 0, "no element was made from it");
  assert.equal(root.all(e => e.tag === "a" && /^javascript:/i.test(e.href || "")).length, 0, "a javascript: link is not drawn as a link");
  assert.match(root.textContent, /Bad link/, "the title is still shown");
});

test("the full register lists are on by default; an icon turns them off, another puts them back, and the choice is kept", () => {
  const mem = new Map(); globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  try {
    const { root, v, asked } = view(); v.present(); assert.deepEqual(asked, [true], "asked with the full lists");
    v.setPlan({ plan: planOf(), full: true });
    assert.equal(find(root, "fxplan-full").length, 0, "no add button while they are on");
    assert.match(root.textContent, /Using the Atlas’s full register lists/);
    const off = find(root, "fxplan-local")[0]; assert.ok(off, "the turn-off icon is there"); assert.match(off.title, /no place files|reads no place/i, "it says what it stops");
    off.onclick(); assert.deepEqual(asked, [true, false]); assert.equal(mem.get("ra-plan-local-only"), "1", "the choice is kept");
    v.setPlan({ plan: planOf(), full: false });
    assert.match(root.textContent, /only the register lists already on this page/);
    const on = find(root, "fxplan-full")[0]; assert.ok(on && /place|server/i.test(on.title), "the add icon says what it reads");
    on.onclick(); assert.deepEqual(asked, [true, false, true]); assert.equal(mem.has("ra-plan-local-only"), false, "turning them back on forgets the choice");
    mem.set("ra-plan-local-only", "1");
    const again = view(); again.v.present(); assert.deepEqual(again.asked, [false], "a visitor who turned them off is not asked again with them on");
  } finally { delete globalThis.localStorage; }
});

test("a failed plan says so and offers to try again; a tree.json has no GEDCOM to plan from", () => {
  const a = view(); a.v.present(); a.v.setFailed("boom");
  assert.match(a.root.textContent, /could not be made: boom/); assert.ok(a.root.all(e => e.tag === "button" && /Try again/.test(e.textContent)).length);
  const b = view(); b.v.reset({ noGedcom: true }); b.v.present();
  assert.match(b.root.textContent, /tree\.json has no GEDCOM/); assert.deepEqual(b.asked, [], "nothing is asked of the worker");
});

test("a file with nothing to plan says so", () => {
  const { root, v } = view(); v.present(); v.setPlan({ plan: planOf({ summary: { people: 0, skippedLiving: 3, questions: 0, campaigns: 0, withSources: 0, gaps: 0, decide: 0, noAnchor: { births: 0, deaths: 0, marriages: 0 } }, start: [], decide: [], gaps: [] }), full: false });
  assert.match(root.textContent, /Nothing to plan/);
});

test("the page has the tab and the pane, the worker has the command, and app.js routes the answer", () => {
  const html = read("src/pages/tree-canvas/index.astro"), app = read("public/tree-canvas/app.js"), worker = read("public/roots/js/worker.js"), css = read("public/tree-canvas/page.css");
  assert.match(html, /id="fxt-plan"[^>]*aria-controls="fxpane-plan"/); assert.match(html, /id="fxpane-plan"[^>]*role="tabpanel"/);
  assert.match(app, /createPlanView/); assert.match(app, /m\.type === 'plan'/); assert.match(app, /m\.type === 'plan-failed'/); assert.match(app, /cmd: 'plan'/);
  assert.match(app, /TABS = \['people', 'places', 'orphans', 'plan'\]/);
  assert.match(worker, /m\.cmd === 'plan'/); assert.match(worker, /living: true/, "living people are planned: the plan is made on the visitor's device and keeps nothing");
  assert.match(css, /\.fxplan-card/);
});

test("without 'full' the worker reads no place file: only the opt-in path gets a fetcher", () => {
  const worker = read("public/roots/js/worker.js");
  assert.match(worker, /const get = m\.full \? async/, "the fetcher exists only when m.full is set");
});

test("«and N more» is a button that opens the rest of the registers and the rest of the names; the count is a pill; flags show only with the full lists on", () => {
  const srcs = Array.from({ length: 7 }, (_, n) => ({ title: "Register " + n, url: "https://example.org/r" + n, from: 1840, to: 1880, provider: "FamilySearch", fit: "exact", access: "free" }));
  const people = Array.from({ length: 11 }, (_, n) => ({ id: "I" + n, name: "Person " + n, why: ["births"], estimated: false }));
  const c = camp({ sources: srcs, more: 0, people, count: 11, eras: [{ label: "The Old Kingdom", iso: "XX", at: 1860, flag: "xx-1" }], flagToday: "xx-2", place: { name: "Northville", iso: "XX", today: "Xland" } });
  const links = root => root.all(e => e.tag === "a").length;
  const on = view(); on.v.present(); on.v.setPlan({ plan: planOf({ start: [c] }), full: true });
  assert.equal(links(on.root), 4, "four registers show first");
  const more = find(on.root, "fxplan-more");
  assert.equal(more.length, 2, "one for the registers, one for the names");
  const reg = more.find(b => /3 more/.test(b.textContent) && /…/.test(b.textContent)); reg.onclick();
  assert.equal(links(on.root), 7, "the rest of the registers open in place");
  find(on.root, "fxplan-more").find(b => /3 more/.test(b.textContent)).onclick();
  assert.match(on.root.textContent, /Person 10/, "the rest of the names open too");
  assert.ok(find(on.root, "fxplan-count").length === 1 && /11 people/.test(find(on.root, "fxplan-count")[0].textContent), "the people count is a pill");
  const imgs = on.root.all(e => e.tag === "img"); assert.deepEqual(imgs.map(i => i.src).sort(), ["/fl/xx-1.svg", "/fl/xx-2.svg"], "then and today");
  assert.match(on.root.textContent, /Then The Old Kingdom/); assert.match(on.root.textContent, /Today Xland/);
  const off = view(); off.v.present(); off.v.setPlan({ plan: planOf({ start: [c] }), full: false });
  assert.equal(off.root.all(e => e.tag === "img").length, 0, "no flag is asked for when the full lists are off");
  assert.match(off.root.textContent, /Today Xland/);
});

test("«Also look» is one folded block on a card, with links only for http addresses", () => {
  const also = { names: ["Nordstadt"], near: [{ id: "e", name: "Eastbury", iso: "XX", km: 9, regs: 2 }], keptBy: [{ office: "Register office", kind: "register office", url: "https://example.org/ro" }], churches: [{ n: "St Anne", km: 1 }], graves: [{ n: "Old cemetery", km: 2 }], local: [{ name: "Bad", url: "javascript:alert(1)", from: 1800, to: 1880 }], country: { iso: "XX", name: "Xland", sources: [{ title: "Archive of Xland", url: "https://example.org/xa" }] } };
  const { root, v } = view(); v.present(); v.setPlan({ plan: planOf({ start: [camp({ also })] }), full: true });
  const d = find(root, "fxplan-also"); assert.equal(d.length, 1);
  assert.match(d[0].textContent, /Also look: neighbours, old names, who keeps the books, churches, cemeteries, local sources, country sources/);
  for (const re of [/Nordstadt/, /Eastbury · 9 km · 2 register lists/, /Register office \(register office\)/, /St Anne · 1 km/, /Old cemetery/, /Archive of Xland/]) assert.match(d[0].textContent, re);
  const hrefs = d[0].all(e => e.tag === "a").map(a => a.href); assert.deepEqual(hrefs.sort(), ["https://example.org/ro", "https://example.org/xa"], "the javascript: address is not a link");
});
