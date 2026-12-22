/* WHERE TO START when the Atlas holds no book for the place: the desk names the country's own sources that hold what a family search needs first
   (civil registration, the censuses, parish registers), not a source about a war. Invented family. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const T = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/story-todo.js"), "utf8"))(m); return m.exports; })();
const DEPS = { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] };

async function desk(text) {
  const { g } = await h.read(text);
  const plan = T.build(g, DEPS), d = (plan.sections || []).filter((s) => s.key === "desk")[0];
  return { plan, items: d ? d.items : [] };
}

test("born in Ireland in 1901: civil registration and the censuses come first for Ireland's card, and the first stop is marked", async () => {
  const { plan, items } = await desk("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982.");
  const ie = (plan.starts || [])[0];
  assert.equal(ie && ie.cc, "IE", "the story's first place comes first");
  const titles = ie.items.map((i) => i.title);
  assert.equal(titles[0], "IrishGenealogy.ie", JSON.stringify(titles));
  assert.ok(titles.some((t) => /Census of Ireland 1901|National Archives of Ireland/.test(t)), JSON.stringify(titles));
  assert.ok(!titles.some((t) => /Bureau of Military History/.test(t)), "a story with no war in it is not sent to a war archive");
  assert.equal(ie.items[0].first, true);
  assert.ok(/civil registration/i.test(ie.items[0].say), "it says what the source holds, in its own words");
  assert.ok(!items.some((i) => /IrishGenealogy|Archives of/.test(i.title)), "the desk keeps the Atlas's own facts; the sources are in the card");
});

test("the district-and-court-seats line is not offered for a country where kotar, Bezirk and contea cannot apply", async () => {
  const { plan } = await desk("My grandfather was from Ireland, born in 1901. He died in 1982.");
  const near = (plan.sections || []).filter((s) => s.key === "near")[0];
  assert.ok(!near || !near.items.some((i) => /district and court seats/.test(i.title)));
});

test("the country the family moved to gets its own first stops for its own card, not on the desk", async () => {
  const { plan, items } = await desk("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982.");
  assert.ok(!items.some((i) => /Queensland|Australia/.test(i.title)));
  const au = (plan.starts || []).find((x) => x.cc === "AU");
  assert.ok(au, JSON.stringify(plan.starts));
  assert.equal(au.country, "Australia");
  const titles = au.items.map((i) => i.title);
  assert.ok(titles.some((t) => /Queensland Historical BDM/.test(t)) && titles.some((t) => /National Archives of Australia/.test(t)), JSON.stringify(titles));
  assert.equal(au.items[0].first, true);
  assert.ok(au.items.every((i) => i.href && i.say), "each has a link and its own first sentence");
  assert.ok(!titles.some((t) => /Convict|Electoral|Frontier/i.test(t)), JSON.stringify(titles));
});

test("a one-country story gets no first stops for a second country", async () => {
  const { plan } = await desk("My grandfather was from Ireland, born in 1901. He died in 1982.");
  assert.deepEqual((plan.starts || []).map((x) => x.cc), ["IE"]);
});

test("the page draws them inside the place's own card, above its fold, and marks each card with its country", () => {
  const fam = fs.readFileSync(path.join(here, "../public/js/story-family.js"), "utf8"), eng = fs.readFileSync(path.join(here, "../public/js/story-engine.js"), "utf8");
  assert.match(eng, /sec\.setAttribute\("data-cc", info\.cc \|\| ""\)/);
  assert.match(eng, /sec\.setAttribute\("data-nobooks", "1"\)/);
  assert.match(fam, /card\.getAttribute\("data-nobooks"\) !== "1"/);
  assert.match(eng, /sec\.setAttribute\("data-place", info\.name \|\| ""\)/);
  assert.match(fam, /The other first stops for " \+ st\.country \+ " are under "/);
  assert.match(fam, /card\.insertBefore\(box, fold\)/);
});

test("a state's own index is offered for a place in that state, not for a place in another one", async () => {
  const { plan } = await desk("My great grandfather was born in 1880 in Cork, Ireland. He sailed to Sydney in 1905, then moved to Melbourne in 1910 and later to Brisbane. He died in 1951.");
  const at = (n) => ((plan.starts || []).find((x) => x.place === n) || { items: [] }).items.map((i) => i.title);
  assert.ok(at("Brisbane").some((t) => /Queensland Historical BDM/.test(t)), JSON.stringify(at("Brisbane")));
  assert.ok(!at("Sydney").some((t) => /Queensland/.test(t)) && !at("Melbourne").some((t) => /Queensland/.test(t)), JSON.stringify([at("Sydney"), at("Melbourne")]));
  assert.ok(at("Sydney").some((t) => /National Archives of Australia/.test(t)), "a national source serves every place");
});

test("a province's own library is not offered for a place in another province", async () => {
  const { plan } = await desk("My father was born in Hamburg, Germany in 1950. We moved to Toronto, Canada in 1962.");
  const to = (plan.starts || []).find((x) => x.place === "Toronto");
  assert.ok(to && to.items.some((i) => /Library and Archives Canada/.test(i.title)) && !to.items.some((i) => /BAnQ/.test(i.title)), JSON.stringify(to));
});
