/* "What I found" (public/tree-canvas/found-view.js, roadmap 2.8): the card said after a GEDCOM is read. Drawn with textContent only; it keeps nothing; the plan it uses is asked for with only
   the lists already on the page. Everything here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFoundView } from "../public/tree-canvas/found-view.js";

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


function view() { const root = new Fake("aside"); root.hidden = true; const hits = []; const v = createFoundView({ root, doc, openPlan: () => hits.push("plan"), openFix: () => hits.push("fix") }); return { root, v, hits }; }

test("nothing is shown until a file has been read; then the people and the time are, before the plan is in", () => {
  const { root, v } = view(); assert.equal(root.hidden, true);
  v.show({ people: 1234, seconds: 8.26 });
  assert.equal(root.hidden, false);
  assert.match(root.textContent, /What I found in your file/); assert.match(root.textContent, /1,234 people read/); assert.match(root.textContent, /read in 8\.3 seconds, on this device/); assert.match(root.textContent, /Making the plan/);
});

test("a quick read says «under a second», and a single person is «1 person»", () => {
  const { root, v } = view(); v.show({ people: 1, seconds: 0.2 }); assert.match(root.textContent, /1 person read/); assert.match(root.textContent, /under a second/);
});

test("the plan fills it in: years, places, where to start, the gaps and the places to settle", () => {
  const { root, v } = view(); v.show({ people: 5, seconds: 2 }); v.setPlan(planOf());
  const t = root.textContent;
  assert.match(t, /5 people read, 1860–1866, in 2 places/); assert.match(t, /2 pieces of work planned · 1 with a register listed/);
  assert.match(t, /Start with: Baptisms and births, Northville, 1860–1866/); assert.match(t, /1 of them has no register listed yet: a gap in the Atlas, not proof that nothing was kept/);
  assert.match(t, /1 place text needs settling first/);
  assert.doesNotMatch(t, /Making the plan/);
});

test("a file with no place and year says so, and a plan that failed still leaves the Fix list", () => {
  const a = view(); a.v.show({ people: 3, seconds: 1 }); a.v.setPlan(planOf({ summary: { people: 3, skippedLiving: 0, questions: 0, campaigns: 0, withSources: 0, gaps: 0, decide: 0 }, start: [], later: [], gaps: [], decide: [] }));
  assert.match(a.root.textContent, /nothing to plan yet/);
  const b = view(); b.v.show({ people: 3, seconds: 1 }); b.v.setFailed(); assert.match(b.root.textContent, /The plan could not be made\. The Fix list still works/);
});

test("the buttons open the plan or the Fix list and close the card; the cross and «Search for a person» only close it", () => {
  const { root, v, hits } = view(); v.show({ people: 2, seconds: 1 }); v.setPlan(planOf());
  const by = t => root.all(e => e.tag === "button" && e.textContent === t)[0];
  by("Open the plan").onclick(); assert.deepEqual(hits, ["plan"]); assert.equal(root.hidden, true);
  v.show({ people: 2, seconds: 1 }); by("Fix list").onclick(); assert.deepEqual(hits, ["plan", "fix"]);
  v.show({ people: 2, seconds: 1 }); by("×").onclick(); assert.equal(root.hidden, true); assert.equal(v.shown, false);
  v.show({ people: 2, seconds: 1 }); by("Search for a person").onclick(); assert.equal(root.hidden, true);
  v.setPlan(planOf()); assert.equal(root.hidden, true, "a plan that arrives after the card was closed does not bring it back");
});

test("a name or a place from the file is only ever text; where the file came from is said on the card", () => {
  const { root, v } = view(); v.show({ people: 1, seconds: 1, via: "example.org" });
  v.setPlan(planOf({ start: [camp({ place: { name: "<img src=x onerror=1>", iso: "XX" } })] }));
  assert.match(root.textContent, /<img src=x onerror=1>/); assert.match(root.textContent, /Loaded from example\.org\. Nothing from it was sent anywhere/);
  assert.ok(!root.all(e => e.tag === "img").length, "no element was made from it");
});

test("the page is wired: the card, the local-only plan, the timing, no card on a deep link, and the toast is not said twice", () => {
  const app = read("public/tree-canvas/app.js"), html = read("src/pages/tree-canvas/index.astro"), css = read("public/tree-canvas/page.css");
  assert.match(html, /<aside id="found"[^>]*hidden/); assert.match(app, /from '\/tree-canvas\/found-view\.js'/);
  assert.match(app, /cmd: 'plan', full: false/, "the card's plan reads no place file");
  assert.match(app, /const deep = !!openTo/); assert.match(app, /m\.first && !deep/); assert.match(app, /readT0 = performance\.now\(\)/); assert.match(app, /if \(said && !card\)/);
  assert.match(app, /found\.setPlan\(m\.plan\)/); assert.match(app, /found\.setFailed\(\)/);
  assert.match(css, /\.found \{/); assert.match(css, /@media \(max-width: 860px\) \{\s*\.found/);
});
