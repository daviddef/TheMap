/* THE OWNER'S CLICK PATH ON THE STORY PAGE. David (23 Dec 2026), on a live test of an invented story: «Do these two first» said «In the parish of Ireland», «Who to ask: the civil registration
   office» with nothing to click, «Show me where» scrolled to a person who said nothing of where to look, «More about this step» added nothing, the left-hand list said three where the card said two,
   and the family tree was not drawn at all (it had been folded shut with everything else). This file walks that path the way a person does, in node: the story is read, the plan is built, the
   «do first» cards are chosen and drawn by the page's own script on a small stand-in page, and each link and button is followed. Every family, person and place here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";
import { fakeDom } from "./fakedom.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f, deps) => { const m = { exports: {}, deps }; new Function("module", SRC(f))(m); return m.exports; };
const Kin = load("story-kin.js"), Todo = load("story-todo.js"), Fam = load("story-family.js");
const page = fs.readFileSync(path.join(here, "../src/pages/read.astro"), "utf8");
const PV = JSON.parse(fs.readFileSync(path.join(here, "../public/providers.json"), "utf8"));
const provById = Object.fromEntries((PV.providers || PV).map((p) => [p.id, p]));
const DEPS = { base: "/", spansOf: h.F.spansOf, archives: [], cemeteries: null, mort: null, pickVolumes: h.A.pickVolumes, serves: h.A.serves, provById };

const STORIES = {
  ireland: "My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982",
  texas: "My grandmother Ruth Ellery was born in Austin, Texas in 1920. She married in 1941 and had two children, Dale and Wanda. She died in Houston in 1988.",
  knin: "My great-grandfather Mile Vucic was born in Knin in 1895. His family were Serbian Orthodox. He left for Pittsburgh in 1921 and died there in 1962. His son Nikola was my grandfather.",
  udine: "My great-grandmother Teresa Zanier was born in Udine in 1890. She married Pietro Zanier in 1912 and they emigrated to Buenos Aires in 1926. She died in Buenos Aires in 1971."
};

/* the page's own steps: the kin rewrite, the reader, the gather, then the plan */
async function walk(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { g } = await h.read(t);
  const plan = Todo.build(g, { ...DEPS, text });
  const items = ((plan.sections || []).filter((s) => s.key === "people")[0] || { items: [] }).items;
  return { g, plan, items, text };
}
const SOURCE_PATH = /^(https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[\/?#]\S*)?|\/\S*)$/i;
const stepText = (x) => [x.step.title, x.step.why, x.step.detail].join(" ");

for (const [name, text] of Object.entries(STORIES)) {
  test(`click path · ${name}: every «do first» step names one place to go, as a link that opens, and its words are not nonsense`, async () => {
    const { items } = await walk(text);
    const view = Fam.threeView(items, null), list = view.list;
    assert.ok(list.length >= 1, "the page offers something to do first");
    for (const x of list) {
      const go = x.step.go;
      assert.ok(go && go.t && SOURCE_PATH.test(go.href || ""), `step «${x.step.title}» has a real link to go to: ${JSON.stringify(go)}`);
      assert.ok(String(go.say || "").length > 20, "and says in a sentence what it is");
      assert.doesNotMatch(stepText(x), /parish of (Ireland|Croatia|the United States|Australia|Italy|Argentina|Texas|Austin|Houston)/i, "a country or a US town is not a parish");
      assert.doesNotMatch(stepText(x), /\bWho to ask: the (?:civil|state|older)/, "no «who to ask» with nothing to click");
    }
  });

  test(`click path · ${name}: the heading, the left-hand list and the cards count the same`, async () => {
    const { items } = await walk(text);
    const view = Fam.threeView(items, null), n = view.list.length;
    const word = n === 1 ? "Do this first" : n === 2 ? "Do these two first" : n === 3 ? "Do these three first" : "What to do first";
    assert.equal(view.title, word);
    assert.match(view.fine, n === 1 ? /^The search /i : n === 2 ? /^The two searches /i : /^The three searches /i, "the small print counts the same");
    /* and the page sets the rail's text from that one title, in the same place as the heading */
    assert.match(SRC("story-family.js"), /function threeTitle\(text\) \{[^}]*sp-three-h[^}]*#sp-rail \[data-go="sp-three"\][^}]*textContent = text/s);
    assert.doesNotMatch(page, /data-go="sp-three"[^>]*>Do these three first</, "the rail does not promise three before it knows");
  });
}

test("click path · every step the owner's story offers, anywhere on the page, has its words from one place: no country is a parish", async () => {
  for (const text of Object.values(STORIES)) {
    const { plan } = await walk(text);
    const all = JSON.stringify(plan);
    assert.doesNotMatch(all, /parish of (Ireland|Croatia|the United States|Australia|Italy|Argentina)\b/i);
  }
  assert.equal(Todo.inParish({ name: "Ireland", cc: "IE", isCountry: true }), "Ireland");
  assert.equal(Todo.inParish({ name: "Austin", cc: "US" }), "Austin");
  assert.equal(Todo.inParish({ name: "Brisbane", cc: "AU" }), "Brisbane");
  assert.equal(Todo.inParish({ name: "Knin", cc: "HR" }), "the parish of Knin", "where parish books are what the place has, it stays a parish");
});

test("click path · the Ireland and Brisbane cards go to IrishGenealogy.ie, the Irish census and the Queensland index, chosen by the event and the year", async () => {
  const { items } = await walk(STORIES.ireland);
  const view = Fam.threeView(items, null), by = Object.fromEntries(view.list.map((x) => [x.step.ev.kind, x.step]));
  assert.equal(by.b.go.href, "https://www.irishgenealogy.ie/");
  assert.ok(by.b.go.more.some((m) => /nationalarchives\.ie\/collections\/search-the-census/.test(m.href)), "the free 1901 census is the second place to look");
  assert.equal(by.d.go.href, "https://www.familyhistory.bdm.qld.gov.au/");
  assert.match(by.d.go.t, /Queensland/);
  /* a year the source does not hold is never offered: an Irish birth of 1850 is before civil registration */
  const early = Todo.goFor("b", { cc: "IE", name: "Ireland", info: null }, 1850, {});
  assert.match(early.href, /registers\.nli\.ie/);
  const late = Todo.goFor("m", { cc: "IE", name: "Ireland", info: null }, 1960, {});
  assert.equal(late.href, "https://www.irishgenealogy.ie/");
  assert.ok(!late.more.some((m) => /census/.test(m.href)), "no census for a 1960 wedding");
  /* the Atlas's own book comes first where it holds one */
  const book = Todo.goFor("b", { cc: "HR", name: "Knin", info: null }, 1895, { book: { href: "/volume/x/", title: "Knin baptisms 1850-1910" } });
  assert.equal(book.href, "/volume/x/"); assert.ok(book.atlas); assert.ok(book.more.length >= 1, "and a first-stop source after it");
});

test("click path · the Texas birth goes to the Texas state office, not a national archive; other places go to a named source, never to nothing", async () => {
  const { items } = await walk(STORIES.texas);
  const steps = items.flatMap((i) => i.steps || []).filter((s) => s.ev && /^[bmd]$/.test(s.ev.kind));
  const birth = steps.filter((s) => s.ev.kind === "b")[0];
  assert.match(birth.go.href, /dshs\.texas\.gov\/vital-statistics/);
  for (const s of steps) assert.ok(s.go && SOURCE_PATH.test(s.go.href), `${s.title}: ${JSON.stringify(s.go)}`);
  /* the Atlas page is the last resort, and exists for a place with no source of its own */
  const rare = Todo.goFor("b", { cc: "ZZ", name: "Nowhere", info: { name: "Nowhere", isCountry: true, cc: "ZZ", provs: [] } }, 1900, { base: "/" });
  assert.equal(rare.href, "/country/zz/");
  assert.equal(Todo.goFor("b", { cc: "ZZ", name: "Nowhere", info: null }, 1900, {}), null, "no place at all: nothing is made up");
});

test("click path · a place the Atlas lists no first stop for still gets one: the plan's «where to start» is never a bare heading", async () => {
  for (const text of Object.values(STORIES)) {
    const { plan } = await walk(text);
    assert.ok(plan.starts.length >= 1);
    for (const st of plan.starts) {
      assert.ok(st.items.length >= 1, `${st.place}: something under the heading`);
      for (const it of st.items) assert.match(it.href, SOURCE_PATH, `${st.place}: ${it.title}`);
    }
  }
});

/* ---- the page itself, drawn by its own script on a small stand-in ------------------------------------------------------------------------- */
const PLACES = [["Ireland", "IE"], ["Brisbane", "AU"], ["Austin", "US"], ["Houston", "US"], ["Knin", "HR"], ["Pittsburgh", "US"], ["Udine", "IT"], ["Buenos Aires", "AR"]];
function stage(g, plan, o) {
  o = o || {};
  const doc = fakeDom(), by = {};
  /* the stand-in knows only the selectors its own tests use; a selector it does not know finds nothing, as on a page without that part */
  const safe = (n) => {
    const q = n.querySelectorAll; n.querySelectorAll = (sel) => { try { return q.call(n, sel); } catch (e) { return []; } };
    const txt = (v) => { const t = doc.createTextNode(v); t.nodeType = 3; t.nodeValue = v; return t; };
    Object.defineProperty(n, "childNodes", { get: () => [].concat(n._text ? [txt(n._text)] : [], n.children.map((c) => { if (c.tagName === "#TEXT") { c.nodeType = 3; c.nodeValue = c._text; } return c; })) });
    Object.defineProperty(n, "firstChild", { get: () => { if (n._text) { const t = txt(n._text); n._text = ""; t.parentNode = n; n.children.unshift(t); } return n.children[0] || null; } });
    return n;
  };
  const mk = doc.createElement; doc.createElement = (t) => safe(mk(t));
  const add = (tag, id) => safe(doc.add(tag, id));
  for (const id of ["sp-three", "sp-three-list", "sp-three-h", "sp-three-fine", "sp-three-done", "sp-three-for", "sp-who", "sp-event", "sp-line", "sp-who-head", "sp-who-facts", "sp-life", "sp-stops", "sp-fam-more", "sp-tree"]) by[id] = add("div", id);
  const link = add("a", "rail-three"); link.setAttribute("data-go", "sp-three"); link.textContent = "Do these first"; by["sp-three-h"].textContent = "Do these first";
  const cards = {};
  if (!o.noCards) for (const pl of PLACES) {
    const c = doc.createElement("section"); c.className = "lf-stop"; c.setAttribute("data-place", pl[0]); c.setAttribute("data-cc", pl[1]);
    const fold = doc.createElement("details"); fold.className = "sp-place-fold"; c.append(fold); by["sp-stops"].append(c); cards[pl[0]] = { c, fold };
  }
  const origQS = doc.querySelector;
  doc.querySelector = (sel) => (/^#sp-rail /.test(sel) ? (sel.includes("sp-three") ? link : null) : origQS.call(doc, sel));
  const shown = [];
  const F = Fam.create({ doc, spansOf: h.F.spansOf, onPerson() {}, onEvent() {} });
  /* the family tree, as the reader draws it on a page of this kind */
  const win = { raFold: h.A.fold, raAtlasSummary: h.A };
  new Function("window", "document", "CustomEvent", SRC("story-engine.js"))(win, doc, function () {});
  const tree = win.raStory.treeBlock(g.people, g.facts.rel, { siblings: g.facts.siblings, kin: g.facts.kin, base: "/" });
  by["sp-tree"].append(tree);
  F.draw(g, { tree, here: true });
  F.plan(plan, doc.createElement("div"));
  return { doc, by, link, cards, F, tree, shown };
}
const buttonsOf = (n, re) => n.querySelectorAll("button").filter((b) => re.test(b.textContent));

test("click path · the cards the page draws carry the link, the place button goes to the place card (opened, in view), and the rail says what the heading says", async () => {
  const { g, plan } = await walk(STORIES.ireland);
  const s = stage(g, plan);
  const lis = s.by["sp-three-list"].children;
  assert.equal(lis.length, 2, "two cards");
  assert.equal(s.by["sp-three-h"].textContent, "Do these two first");
  assert.equal(s.link.textContent, "Do these two first", "the left-hand list says the same");
  const links = (li) => li.querySelectorAll("a");
  const a1 = links(lis[0])[0], a2 = links(lis[1])[0];
  for (const a of [a1, a2]) { assert.match(a.href, /^https:\/\//); assert.equal(a.target, "_blank"); assert.match(a.rel, /noopener/); }
  assert.match(a1.href, /irishgenealogy\.ie/); assert.match(a2.href, /bdm\.qld\.gov\.au/);
  assert.doesNotMatch(s.by["sp-three-list"].textContent, /parish of Ireland/);
  /* «Show me where» goes to the place card, opened and scrolled to; the person's panel is not the answer */
  const btn = buttonsOf(lis[0], /^Show me where$/)[0];
  assert.ok(btn, "the button is there because there is a place to go to");
  btn.click();
  assert.equal(s.cards.Ireland.c.scrolled, 1, "the place card is scrolled to");
  assert.equal(s.cards.Ireland.fold.open, true, "and opened");
  assert.equal(s.by["sp-who"].scrolled, 0, "and the person's panel was not the answer");
  buttonsOf(lis[1], /^Show me where$/)[0].click();
  assert.equal(s.cards.Brisbane.c.scrolled, 1);
  /* with no card to go to, there is no button left to be a dead end */
  const bare = stage(g, plan, { noCards: true });
  assert.equal(bare.by["sp-three-list"].children.length, 2);
  assert.equal(bare.by["sp-three-list"].children.every((li) => !buttonsOf(li, /Show me where/).length), true, "no place card, no «Show me where»");
});

test("click path · the step card under the timeline names where to go, and «More about this step» holds links and a plan B, not the nil statement", async () => {
  const { g, plan, items } = await walk(STORIES.ireland);
  const s = stage(g, plan), ev = s.by["sp-event"];
  assert.ok(ev.children.length, "the chosen person's step card is drawn");
  const txt = ev.textContent;
  assert.match(txt, /Birth or baptism entry · 1901/);
  assert.match(txt, /Go to: IrishGenealogy\.ie: civil records/);
  assert.doesNotMatch(txt, /Who to ask|parish of Ireland/);
  const hrefs = ev.querySelectorAll("a").map((a) => a.href);
  assert.ok(hrefs.includes("https://www.irishgenealogy.ie/"), "the link opens the source");
  const more = ev.querySelectorAll("details")[0];
  assert.ok(more && /More about this step/.test(more.querySelectorAll("summary")[0].textContent));
  assert.ok(more.querySelectorAll("a").some((a) => /search-the-census/.test(a.href)), "and it adds the census, which is something real");
  assert.doesNotMatch(more.textContent, /The Atlas lists no birth or baptism book|neighbouring places either/);
  for (const it of items) for (const st of it.steps) {
    const d = Fam.usefulDetail(st);
    assert.doesNotMatch(d, /^The Atlas lists no (?:birth|marriage|death|burial)/);
    assert.doesNotMatch(d, /neighbouring places either/);
  }
});

test("click path · the family tree is drawn, open, with no click, when two or more people are named", async () => {
  /* the markup: nothing shut between the family's heading and its tree, and no fold of its own */
  const fam = page.slice(page.indexOf('id="sp-family"'), page.indexOf('id="sp-else"'));
  const before = fam.slice(0, fam.indexOf('id="sp-tree"'));
  assert.doesNotMatch(before, /<details/, "the tree is not inside, or behind, a fold");
  assert.doesNotMatch(page, /id="sp-fold-family"/);
  /* and the tree the reader draws for the Ireland family holds a card for each person named */
  const win = {}; const doc = fakeDom(); win.raFold = h.A.fold; win.raAtlasSummary = h.A;
  const eng = new Function("window", "document", "CustomEvent", SRC("story-engine.js")); eng(win, doc, function () {});
  const { g } = await walk(STORIES.ireland);
  const E = win.raStory, tree = E.treeBlock(g.people, g.facts.rel, { siblings: g.facts.siblings, kin: g.facts.kin, base: "/" });
  assert.ok(tree && /\blf-tree\b/.test(tree.className), "a tree element is made");
  const named = tree.querySelectorAll(".lf-card").filter((c) => c.getAttribute("data-person"));
  assert.ok(named.length >= 2, "with a card for each of the two or more named: " + named.length);
  for (let n = tree; n; n = n.parentNode) assert.notEqual(n.tagName, "DETAILS");
  /* put on a stand-in of the page the way the page does, it is under no <details> */
  const host = doc.add("div", "sp-tree"); host.append(tree);
  for (let n = tree; n; n = n.parentNode) assert.notEqual(n.tagName, "DETAILS");
});
