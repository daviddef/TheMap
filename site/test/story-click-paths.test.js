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
  test(`click path · ${name}: every record step on a person's card names one place to go, as a link that opens, and its words are not nonsense`, async () => {
    const { items } = await walk(text);
    /* (24 Dec 2026: the «do first» list is retired; the same steps stay on each person's card, and the roadmap above carries the order) */
    const list = Fam.stepsOf(items).filter((x) => x.step.go);
    assert.ok(list.length >= 1, "the person's cards offer something to open");
    for (const x of list) {
      const go = x.step.go;
      assert.ok(go && go.t && SOURCE_PATH.test(go.href || ""), `step «${x.step.title}» has a real link to go to: ${JSON.stringify(go)}`);
      assert.ok(String(go.say || "").length > 20, "and says in a sentence what it is");
      assert.doesNotMatch(stepText(x), /parish of (Ireland|Croatia|the United States|Australia|Italy|Argentina|Texas|Austin|Houston)/i, "a country or a US town is not a parish");
      assert.doesNotMatch(stepText(x), /\bWho to ask: the (?:civil|state|older)/, "no «who to ask» with nothing to click");
    }
  });

  test(`click path · ${name}: the heading and the left-hand list say the same thing, set in one place, and the old counted list is gone`, async () => {
    const { plan } = await walk(text);
    assert.ok(plan.roadmap && plan.roadmap.steps.length >= 2, "the story has a roadmap");
    assert.equal(Fam.threeView, undefined, "no «Do these three first» view is built any more");
    assert.equal(Fam.chooseThree, undefined);
    assert.match(page, /<h2 id="sp-three-h"[^>]*>Your research roadmap<\/h2>/);
    assert.match(page, /data-go="sp-three"[^>]*>Your research roadmap</, "the rail says what the heading says");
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
  const by = {}; for (const x of Fam.stepsOf(items)) if (x.step.ev && x.step.go && !by[x.step.ev.kind]) by[x.step.ev.kind] = x.step;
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

const stepsOf = (s) => s.by["sp-three-list"].children.filter((li) => /\bsp-rm-step\b/.test(li.className));
/* controls you can see: the links and buttons of a step, with the ones inside the closed «More places to look» fold not counted (the fold itself is one control: its summary) */
const ctl = (n) => n.querySelectorAll("a").length + n.querySelectorAll("button").length - n.querySelectorAll(".sp-rm-more").reduce((k, d) => k + d.querySelectorAll("a").length, 0) + n.querySelectorAll(".sp-rm-more").length;

test("click path · the page draws ONE roadmap: four steps, newest record first, each with real links, «Found it» and «Nothing there»; the rest one tap behind «More steps»", async () => {
  const { g, plan } = await walk(STORIES.ireland);
  const s = stage(g, plan), list = s.by["sp-three-list"];
  const lis = stepsOf(s), kids = list.children;
  assert.equal(s.by["sp-three-h"].textContent, "Your research roadmap");
  assert.equal(s.link.textContent, "Your research roadmap", "the left-hand list says what the heading says");
  assert.equal(lis.length, 4, "four steps show");
  assert.equal(kids.length, 5, "and one row holds the rest");
  const more = kids[4].querySelectorAll("details")[0];
  assert.ok(more && /More steps/.test(more.querySelectorAll("summary")[0].textContent), "«More steps» is a native fold");
  assert.equal(!!more.open, false, "shut until asked for");
  const whats = lis.map((li) => li.querySelectorAll("h3")[0].textContent);
  assert.deepEqual(whats.map((t) => t.replace(/,.*$/, "")), ["His death", "His arrival in Australia", "The marriage", "His birth"]);
  assert.match(whats[0], /1982/); assert.match(whats[3], /1901/);
  /* only the first says «do this now»; the others say after which */
  const badge = (li) => li.querySelectorAll("span").filter((x) => /sp-rm-badge/.test(x.className))[0].textContent;
  assert.deepEqual(lis.map(badge), ["Do this now", "After step 1", "After step 2", "After step 3"]);
  for (const li of lis) {
    const links = li.querySelectorAll("a");
    assert.ok(links.length >= 1, "no step without a link to open");
    for (const a of links) { if (/^\/place\//.test(a.href)) continue; /* the Atlas's own page for a place or a next-door parish (28 Dec 2026): opens in the same tab */ assert.match(a.href, /^https:\/\//); assert.equal(a.target, "_blank"); assert.match(a.rel, /noopener/); }
    assert.equal(buttonsOf(li, /^Found it$/).length, 1); assert.equal(buttonsOf(li, /^Nothing there$/).length, 1);
    assert.match(li.textContent, /You will learn:/); assert.match(li.textContent, /Write down:/); assert.match(li.textContent, /Next:|as far back/);
    assert.doesNotMatch(li.textContent, /parish of Ireland|Who to ask|The Atlas lists no/);
  }
  assert.ok(lis[0].querySelectorAll("a")[0].href.includes("familyhistory.bdm.qld.gov.au"), "the death in Brisbane: the Queensland index first");
  assert.match(lis[0].textContent, /first stop/i);
  assert.ok(lis[3].querySelectorAll("a").map((a) => a.href).some((u) => /nationalarchives\.ie\/collections\/search-the-census/.test(u)), "the 1901 birth: the free Irish census too");
  /* a place that is not told is said to be worked out, and from what */
  assert.match(lis[0].textContent, /The story has him in Brisbane by 1948/);
  assert.match(lis[2].textContent, /The story has him in Ireland before the move in 1948/);
  /* ticking keeps its behaviour: «Found it» marks the step, the count follows, and it survives the redraw */
  buttonsOf(lis[0], /^Found it$/)[0].click();
  assert.equal(s.by["sp-three-done"].textContent, "1 of 5 tried");
  assert.match(stepsOf(s)[0].className, /is-found/);
  buttonsOf(stepsOf(s)[1], /^Nothing there$/)[0].click();
  assert.match(stepsOf(s)[1].textContent, /Nothing there\? Try the other sources/);
  assert.equal(s.by["sp-three-done"].textContent, "2 of 5 tried");
  /* there is no dead-end button left: «Show me where» is gone, every route is a link */
  assert.equal(s.by["sp-three-list"].querySelectorAll("button").filter((b) => /Show me where/.test(b.textContent)).length, 0);
});

test("click path · the simplicity budget: the visible roadmap has few controls, no duplicate list of steps, and nothing hides behind hover", async () => {
  const { g, plan } = await walk(STORIES.ireland);
  const s = stage(g, plan), lis = stepsOf(s), visible = lis.reduce((n, li) => n + ctl(li), 0);
  assert.equal(visible, 19, "controls in the four visible steps (links + buttons, and each step\u2019s one «More places to look» fold): " + visible);
  assert.equal(ctl(lis[0]), 5, "the first step: two sources and two ticks, and the one fold of more places (the Atlas's own page is offered only when there is nothing better)");
  const keys = plan.roadmap.steps.map((r) => r.kind + "|" + r.year);
  assert.equal(new Set(keys).size, keys.length, "no step twice");
  assert.equal((page.match(/id="sp-three-list"/g) || []).length, 1, "one list of steps on the page");
  assert.doesNotMatch(page, /Do these (?:three|two|\w+) first/, "the page's own text no longer promises a count");
  assert.match(SRC("story-family.js"), /if \(plan\.roadmap && plan\.roadmap\.steps && plan\.roadmap\.steps\.length\) \{ drawRoadmap\(plan\.roadmap\); return; \}/, "once the roadmap exists it is what is drawn");
  assert.doesNotMatch(SRC("story-family.js"), /Do this first|Do these (?:two|three) first|What to do first/, "the old list's headings are gone from the page's script");
  assert.equal(stepsOf(s).length + 1, s.by["sp-three-list"].children.length, "and the list holds only roadmap steps and the one «More steps» row");
  const css = page.slice(page.indexOf("THE RESEARCH ROADMAP"), page.indexOf("the drawn family sits under"));
  assert.doesNotMatch(css, /:hover[^{]*\{[^}]*(?:display|visibility|opacity)/, "nothing appears only on hover");
  assert.match(css, /\.sp-rm-step \{[^}]*overflow-wrap: anywhere/, "long names wrap, so a phone does not scroll sideways");
  assert.match(css, /\.sp-rm-src \{[^}]*min-height: 48px/, "a source is a big target");
});

/* ---- the order of the roadmap: back from the most recent told fact ------------------------------------------------------------------------ */
test("click path · the order works backwards by the told dates, and a marriage after the move belongs to the new country", async () => {
  const kinds = async (text) => (await walk(text)).plan.roadmap.steps.map((r) => r.kind + ":" + r.year + ":" + r.cc);
  assert.deepEqual((await kinds(STORIES.ireland)).map((x) => x.split(":").slice(0, 2).join(":")), ["d:1982", "a:1948", "m:1935", "b:1901", "p:1876"]);
  const later = await walk("My great-grandfather Tom Brennan was born in Cork in 1900. He moved to Boston in 1920, married there in 1925 and died in 1970.");
  const st = later.plan.roadmap.steps;
  assert.deepEqual(st.map((r) => r.kind), ["d", "m", "a", "b", "p"], "the marriage of 1925 is after the arrival of 1920, so it comes first");
  assert.equal(st.filter((r) => r.kind === "m")[0].cc, "US", "and it is looked for in the United States");
  assert.equal(st.filter((r) => r.kind === "b")[0].cc, "IE", "the birth in Ireland");
  /* each of the others gives a roadmap with a named source on every step */
  for (const name of ["texas", "knin", "udine", "ireland"]) {
    const { plan } = await walk(STORIES[name]);
    assert.ok(plan.roadmap.steps.length >= 3, name);
    for (const r of plan.roadmap.steps) {
      assert.ok(r.sources.length >= 1 && r.sources.length <= 3, `${name} · ${r.what}: sources ${r.sources.length}`);
      assert.equal(r.sources.filter((x) => x.first).length, 1, "exactly one first stop");
      for (const x of r.sources) assert.match(x.href, SOURCE_PATH, `${name} · ${r.what}: ${x.t}`);
      assert.ok(r.learn && r.write && r.next && r.why);
    }
    assert.equal(plan.roadmap.steps[0].badge, "Do this now");
  }
});

test("click path · the sources come from the Atlas's lists: access and the years held are read from the provider rows, a search link is used only when every blank is filled", async () => {
  const { plan } = await walk(STORIES.ireland);
  const birth = plan.roadmap.steps.filter((r) => r.kind === "b")[0].sources[0];
  const row = provById.irishgenealogy, held = (row.holdings || []).filter((x) => /birth/i.test(x.what))[0];
  assert.ok(held && held.from, "the provider row holds the year");
  assert.ok(birth.meta.includes("from " + held.from) && /Free/.test(birth.meta), "so the card says it: " + birth.meta);
  /* no year of a register is written in the page's own source table (the one year left is a census's own name) */
  const says = [...SRC("story-todo.js").matchAll(/^\s+S\("[^"]+", "[^"]+", "[a-z]+", "([^"]*)"/gm)].map((m) => m[1]);
  assert.ok(says.length > 15);
  for (const t of says) assert.doesNotMatch(t.replace("in 1950", ""), /\b1[5-9]\d\d\b/, t);
  /* a provider's own search link, when it has one */
  const prov = { qldx: { id: "qldx", url: "https://www.familyhistory.bdm.qld.gov.au/", access: "index", what: "Queensland index.", searchLink: "https://www.familyhistory.bdm.qld.gov.au/search?s={surname}&g={given}&y={year}" } };
  const named = Todo.goFor("d", { cc: "AU", name: "Brisbane", info: null }, 1982, { prov, names: { surname: "Brennan", given: "Tom", year: 1982 } });
  assert.equal(named.href, "https://www.familyhistory.bdm.qld.gov.au/search?s=Brennan&g=Tom&y=1982");
  const nameless = Todo.goFor("d", { cc: "AU", name: "Brisbane", info: null }, 1982, { prov, names: {} });
  assert.equal(nameless.href, "https://www.familyhistory.bdm.qld.gov.au/", "an unfilled blank is never sent: the provider's page opens");
  /* and a person who may be alive is never put in a link */
  const alive = (await walk("My mother Mary Quinn was born in Cork in 1960. She moved to Boston in 1985.")).plan.roadmap;
  for (const r of alive.steps) for (const x of r.sources) assert.doesNotMatch(x.href, /Quinn|Mary/);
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

test("click path · where the Atlas holds a book for the place and year, the roadmap's first stop is that book, with the provider after it", () => {
  const info = { name: "Testville", cc: "HR", lat: 45, lon: 15, href: "/place/testville/", cols: [{ title: "Testville baptisms 1850-1900", from: 1850, to: 1900, kinds: ["b"], url: "/volume/testville-b/", access: "free" }], neigh: [] };
  const g = { people: [{ role: "self", name: "Ivo Test", events: [{ type: "born", year: 1880, place: "Testville", country: "Croatia" }, { type: "died", year: 1950 }] }], facts: { route: [{ info, year: 1880, role: "born" }], born: 1880 } };
  const rm = Todo.roadmapOf(g, { ...DEPS, countries: { HR: "Croatia" } }, { info });
  const birth = rm.steps.filter((r) => r.kind === "b")[0];
  assert.equal(birth.sources[0].href, "/volume/testville-b/");
  assert.ok(birth.sources[0].atlas && birth.sources[0].first);
  assert.ok(birth.sources.length >= 2 && !birth.sources[1].atlas, "and a named first-stop source after the Atlas's book");
  assert.equal(rm.steps[0].kind, "d", "the death is first, though no place is told for it");
});
