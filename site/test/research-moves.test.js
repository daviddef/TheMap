/* Movements on the research maps (29 Dec 2026, David: "an arrow of the movement ... with a toggle"): a story keeps the places it walks through, the helper reads them
   for the families being read, one arrow per hop, counted. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
function load() {
  const root = {}; const store = {};
  root.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  root.document = { dispatchEvent() {} }; root.CustomEvent = function () {};
  let n = 0; root.crypto = { getRandomValues: (a) => { n++; for (let i = 0; i < a.length; i++) a[i] = (n * 7 + i) % 256; return a; } };
  const ctx = vm.createContext(Object.assign(root, { window: root }));
  vm.runInContext(read("public/js/stories.js"), ctx);
  vm.runInContext(read("public/js/research-moves.js"), ctx);
  return root;
}
const A = { n: "Gologorica", la: 45.2, lo: 13.9, y: 1890 }, B = { n: "Crikvenica", la: 45.17, lo: 14.69, y: 1912 }, C = { n: "Chicago", la: 41.88, lo: -87.63, y: 1938 };

test("a story keeps its places in order, cleaned and capped, and keeping them is not an edit", () => {
  const r = load(), S = r.raStories;
  const id = S.create({ name: "Moves", line: "fam" });
  const before = S.get(id).updated;
  assert.ok(S.setMoves(id, [[A, B, C], [A], [{ n: "x", la: 999, lo: 0, y: 1 }, B]]));
  const m = S.get(id).moves;
  assert.equal(m.length, 1, "a path of one place, and one with an impossible coordinate, are not moves");
  assert.equal(m[0].map((q) => q.n).join(">"), "Gologorica>Crikvenica>Chicago");
  assert.equal(S.get(id).updated, before, "the lists that sort by updated must not move");
  assert.ok(S.setMoves(id, []));
  assert.equal(S.get(id).moves, undefined, "no moves, no key");
});

test("the helper reads the moves of the families being read, one arrow per hop, counted, and says so", () => {
  const r = load(), S = r.raStories, M = r.raResearchMoves;
  const a = S.create({ name: "One", line: "fam" }), b = S.create({ name: "Two", line: "fam" }), c = S.create({ name: "Other", line: "elsewhere" }), d = S.create({ name: "None", line: "" });
  [a, b].forEach((x) => S.setMoves(x, [[A, B, C]]));
  S.setMoves(c, [[C, A]]); S.setMoves(d, [[A, C]]);
  const hops = M.read(["fam"]);
  assert.equal(hops.length, 2, "Gologorica to Crikvenica and Crikvenica to Chicago; the other family's hop and the one with no family are not drawn");
  assert.equal(hops[0].n, 2, "two stories make the same hop: one arrow, counted");
  assert.equal(Object.keys(hops[0].ys).join(), "1912");
  assert.match(M.say(hops), /^2 moves between 3 places/);
  assert.match(M.say([]), /^No movements yet/);
  assert.equal(M.on(), true, "on until switched off");
  M.set(false); assert.equal(M.on(), false);
});

test("the story page keeps the route with the story, and both research maps carry the switch", () => {
  const page = read("public/js/story-page.js");
  assert.match(page, /function movesOf\(f\)/);
  assert.match(page, /keepMoves\(f\);\s*\n/);
  assert.match(page, /window\.raStories\.setMoves\(CUR\.id, movesOf\(f\)\)/);
  assert.match(read("public/js/research-brief-view.js"), /Show movements/);
  assert.match(read("src/pages/my-research.astro"), /id="mr-moves"/);
  assert.match(read("src/pages/my-research.astro"), /\/js\/research-moves\.js/);
});
