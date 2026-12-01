/* A person whose sex the file does not hold is 'u', and is nowhere drawn or described as male: not by the reader, the tree views, the fix list or the Tree Canvas.
   Every person here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const R = "../public/roots/";
const read = p => fs.readFileSync(path.join(here, p), "utf8");
const { parseGedcom } = await import(R + "js/gedcom.js");
const { readPeople, prepare, buildTree } = await import(R + "js/model.js");
const J = x => JSON.parse(JSON.stringify(x));                     // objects from a VM are another realm's: compare their JSON
const MALE = /\b(male|man|he|his|him|husband|father|son|brother|uncle|nephew|grandfather|grandson)\b/i;

/* NOSEX, U and X record no sex; M and F do. Everyone has a year and a place unless said. */
function invented() {
  const L = ["0 HEAD", "1 CHAR UTF-8"];
  const indi = (id, sex, born, sur = "Quillfeather", place = "Alpha") => {
    L.push(`0 @${id}@ INDI`, `1 NAME ${id} /${sur}/`, ...(sex === null ? [] : [`1 SEX ${sex}`]));
    if (born) L.push("1 BIRT", `2 DATE ${born}`, ...(place ? [`2 PLAC ${place}`] : []), "1 DEAT", `2 DATE ${born + 60}`);
  };
  indi("NOSEX", null, 1850); indi("UU", "U", 1852); indi("XX", "X", 1854); indi("MM", "M", 1820); indi("FF", "F", 1822); indi("LOW", "female", 1856);
  indi("NOYEAR", null, null); indi("NOPLACE", null, 1870, "Nowhere", null);
  L.push("0 @F1@ FAM", "1 HUSB @MM@", "1 WIFE @FF@", "1 CHIL @NOSEX@", "1 CHIL @UU@", "0 TRLR");
  return new TextEncoder().encode(L.join("\n") + "\n");
}

test("the reader: no SEX line, U and X are 'u', for the people drawn and the people not drawn", () => {
  const { people: P } = readPeople(parseGedcom(invented()));
  const sex = Object.fromEntries([...P.values()].map(p => [p.id, p.sex]));
  assert.deepEqual(sex, { NOSEX: "u", UU: "u", XX: "u", MM: "m", FF: "f", LOW: "f", NOYEAR: "u", NOPLACE: "u" });
  const { est, dest } = prepare(P), { tree } = buildTree(P, raw => ({ name: raw }), est, dest, { living: "show" });
  const drawn = Object.fromEntries(tree.people.map(p => [p.id, p.sex]));
  assert.deepEqual([drawn.NOSEX, drawn.UU, drawn.XX, drawn.MM, drawn.FF], ["u", "u", "u", "m", "f"]);
  const und = tree.undrawn.filter(u => /^NO/.test(u.id));
  assert.ok(und.length, "somebody invented here is not drawn");
  assert.ok(und.every(u => u.sex === "u"), "an undrawn row keeps 'u'");
});

/* ---- the tree views, cut out of the vendored template ---- */
const VIEW = read("../../scripts/roots/tree-views.template.html");
const cut = (from, to) => { const a = VIEW.indexOf(from), b = VIEW.indexOf(to, a); assert.ok(a >= 0 && b > a, "the template moved: " + from); return VIEW.slice(a, b); };
function views() {
  const ctx = vm.createContext({});
  vm.runInContext([cut("function loadTree(T){", "function makeSample(){"), cut("/* A person whose sex the record does not hold", "// every view's filters live"),
    cut("const ord=n=>", "const ancDepths="), cut("function marriagePath(a,b){", "function defaultKin(a){"), "var P={};", "this.api={loadTree,rel,kinName,marriagePath,setP:x=>{P=x}}"].join("\n"), ctx);
  return ctx.api;
}

test("the tree views: an unrecorded sex is loaded as 'u' and gets the neutral word everywhere", () => {
  const V = views();
  const t = V.loadTree({ people: [{ id: "a", sex: "u" }, { id: "b" }, { id: "c", sex: "x" }, { id: "d", sex: "m" }, { id: "e", sex: "f" }] });
  assert.deepEqual(J(t.list.map(p => p.sex)), ["u", "u", "u", "m", "f"]);
  assert.deepEqual(J([-4, -3, -2, -1, 1, 2].map(g => V.rel(g, "u"))), ["2× great-grandparent", "Great-grandparent", "Grandparent", "Parent", "Child", "Grandchild"]);
  assert.deepEqual([V.rel(-1, "m"), V.rel(1, "f")], ["Father", "Daughter"]);
  const kin = [[0, 1], [0, 2], [0, 3], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1], [1, 2], [3, 1], [1, 3]].map(([a, b]) => V.kinName(a, b, "u", false));
  assert.deepEqual(J(kin), ["child", "grandchild", "great-grandchild", "parent", "grandparent", "great-grandparent", "sibling", "uncle or aunt", "nephew or niece", "great-uncle or aunt", "great-nephew or niece"]);
  assert.equal(V.kinName(1, 1, "u", true), "half-sibling");
  for (const w of kin) assert.doesNotMatch(w.replace(/uncle or aunt|nephew or niece/g, ""), MALE);
  const per = (id, o) => ({ id, sex: "u", father: null, mother: null, spouse: [], kids: [], ...o });
  const P = { a: per("a", { spouse: ["b"] }), b: per("b", { spouse: ["a"], kids: ["c"] }), c: per("c", { father: "b" }) };
  V.setP(P);
  assert.deepEqual(J(V.marriagePath(P.a, P.c).map(s => s.how)), [null, "spouse", "child"]);
  assert.deepEqual(J(V.marriagePath(P.c, P.a).map(s => s.how)), [null, "parent", "spouse"]);
  assert.doesNotMatch(cut("function showUndrawn(id){", "function renderOrphans(){"), /\['Father',u\.father/, "the not-drawn panel names a parent by their recorded sex");
});

/* ---- the fix list ---- */
test("duplicates: an unrecorded sex rules nothing out, two different recorded sexes still do", async () => {
  const { suggestMerges, Overlay } = await import(R + "js/workbench.js");
  const mk = (id, sex, given) => [id, { id, sex, given, sur: "Quillfeather", by: 1850, bpRaw: "Alpha", spouse: [], kids: [], liv: false }];
  const pairs = P => suggestMerges(new Map(P), new Set(), new Overlay()).map(m => [m.a, m.b].sort().join("+"));
  assert.deepEqual(pairs([mk("a", "u", "Robin"), mk("b", "m", "Robin"), mk("c", "m", "Ash"), mk("d", "f", "Ash")]), ["a+b"]);
});

test("things to check never call a person of unrecorded sex a husband, a father or his", async () => {
  const { buildConsistency } = await import(R + "js/consistency.js");
  const L = ["0 HEAD", "1 CHAR UTF-8"];
  const indi = (id, sur, born) => L.push(`0 @${id}@ INDI`, `1 NAME ${id} /${sur}/`, "1 BIRT", `2 DATE ${born}`);
  indi("DAD", "Quillfeather", 1820); indi("ONE", "Thistledown", 1850); indi("TWO", "Thistledown", 1848); indi("KID", "Marlstone", 1851); indi("WED", "Marlstone", 1852);
  L.push("0 @F1@ FAM", "1 HUSB @DAD@", "1 CHIL @ONE@", "1 CHIL @KID@", "1 CHIL @WED@", "0 @F2@ FAM", "1 HUSB @TWO@", "1 WIFE @ONE@", "1 MARR", "2 DATE 1875",
    "0 @F3@ FAM", "1 HUSB @TWO@", "1 WIFE @WED@", "0 TRLR");
  const parsed = parseGedcom(new TextEncoder().encode(L.join("\n") + "\n")), { people: P } = readPeople(parsed), { est, dest } = prepare(P);
  const out = buildConsistency({ parsed, P, est, dest, keep: () => true, shown: p => p.id, locate: () => null, period: () => null, cols: () => [], families: [] });
  const of = id => (out.suspect.find(r => r.id === id)?.reasons || []).map(r => r.text);
  const maiden = of("ONE").find(t => /married name/.test(t));
  assert.match(maiden, /their spouse’s surname, but their parent is Quillfeather/);
  assert.match(of("KID").join(" "), /differs from their parent’s \(Quillfeather\)/, "with no spouse the surname is still compared");
  assert.ok(!of("WED").some(t => /differs from/.test(t)), "an unrecorded sex with a spouse may carry a married name");
  for (const r of out.suspect) for (const x of r.reasons) assert.doesNotMatch(x.text, MALE);
});

/* ---- the Tree Canvas, cut out of the vendored build ---- */
const TPL = read("../../scripts/roots/tree-canvas.template.html");
const code = /<script>(\/\* logic\.js[\s\S]*?)<\/script>/.exec(TPL);
assert.ok(code, "the canvas template's logic block moved");
const ctx = vm.createContext({ console }); ctx.window = ctx; vm.runInContext(code[1], ctx);
const { TC, TCF, TCV, TCH } = ctx;

test("the canvas: a parent of unrecorded sex is a parent, in words, in the Fan, in the Household and in the app's labels", () => {
  assert.deepEqual([TC.parentWord("u", "f"), TC.parentWord(undefined, "m"), TC.parentWord("m", "f"), TC.parentWord("f", "m")], ["parent", "parent", "father", "mother"]);
  assert.deepEqual([TCV.kinWord(1, 2, "u"), TCV.kinWord(2, 4, "u"), TCV.kinWord(3, 8, "u"), TCV.kinWord(1, 2, "m"), TCV.kinWord(1, 2)], ["parent", "grandparent", "great-grandparent", "father", "father"]);
  const per = (id, sex, f, x) => ({ id, sex, given: id, sur: "Invented", by: 1900, bp: "Alpha", dy: 1960, dp: "Alpha", father: f || null, spouse: [], kids: [], ...(x || {}) });
  const people = [per("me", "u", "p"), per("p", "u", "g", { kids: ["me"] }), per("g", "m", null, { kids: ["p"] })];
  const M = TC.build(TCF.mergeAll([TCF.corpus({ meta: { title: "x" }, people }, { places: [] }, "you", { key: "you", name: "Your file", host: "", color: "#000" })]));
  const i = id => M.byKey.get("you:" + id).i;
  assert.equal(TCV.routeWords(4, M, i("me")), "parent’s father");
  assert.equal(TC.evidenceSummary(M, M.P[i("me")]), "parent recorded");
  const hh = TCH.members(M, i("me"), {});
  assert.equal(hh.members.find(m => m.group === "parents").kin, "parent");
  for (const src of [/'and all his ancestors'/, /' and all his ancestors'/, /gradeRow\(p\.f, 'Father'/, /plinkHTML\(p\.f, 'father'\)/, /title="Father link: /]) assert.doesNotMatch(TPL, src);
});

test("the canvas: a spouse an archive only names is given no sex from the partner's", () => {
  assert.doesNotMatch(TPL, /\{ m: 'f', f: 'm' \}\[p\.sex\]/);
  const T = { meta: { title: "x" }, people: [{ id: "a", sex: "f", given: "Ash", sur: "Invented", by: 1850, dy: 1900, spouse: [], kids: [], spn: [{ n: "Robin Placeholder" }] }] };
  const M = TC.build(TCF.mergeAll([TCF.corpus(T, { places: [] }, "k", { key: "k", name: "k", host: "k.example.org", color: "#000" })]));
  const sp = M.P.find(p => /Robin/.test(p.name));
  assert.ok(sp, "the named spouse has a row"); assert.equal(sp.sex, "u");
});

test("the fix list can say 'parent of'", async () => {
  const F = await import("../public/tree-canvas/fixlist.js");
  assert.equal(F.REL_WORD.parent, "parent");
});
