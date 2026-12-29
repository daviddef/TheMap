/* ROUND 13 (29 Dec 2026, roadmap 2.2): the German gloss. Invented people only. «Er starb in Posen», «ist 1945 von Köln nach Australien ausgewandert», «kam in Lemberg zur Welt»,
   «Franz Dragonetti, mein Großvater, …» and «mein Urgroßvater» no longer cost the person, the place or the doubt. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";
import * as h from "./plan/harness.mjs";

const read = (t) => readStory(t, { plan: false });
const gloss = (t) => h.F.glossForeign(t);
const route = async (t) => ((await read(t)).g.facts.route || []).map((s) => (s.info && s.info.name) + "/" + (s.info && s.info.cc) + " " + s.year);

test("the gloss: pronoun, step relations, born, married and emigrated", () => {
  assert.match(gloss("Mein Großvater wurde 1935 in Posen geboren. Er starb in Posen 2023."), /\. He died in Posen 2023\./);
  assert.match(gloss("Mein Stiefvater, Karl Peverell, ist in Krakau geboren."), /my stepfather, Karl Peverell, was born in Krakau/i);
  assert.match(gloss("Mein Onkel kam 1975 in Lemberg zur Welt."), /was born in 1975 in Lemberg|was born in Lemberg|was born 1975 in Lemberg/);
  assert.match(gloss("Mein Vater hat in Graz geheiratet."), /married in Graz/);
  assert.match(gloss("Mein Großvater ist 1945 von Köln nach Australien ausgewandert."), /left Köln for Australia in 1945/);
  assert.match(gloss("Sie war von Beruf Lehrerin und meine Mutter."), /worked as a Lehrerin/);
});

test("«Name, mein Großvater, …» is turned round so the reader binds the relation", () => {
  assert.match(gloss("Franz Dragonetti, mein Großvater, wurde in Dresden 1926 geboren."), /^My grandfather Franz Dragonetti was born in Dresden 1926\./);
  assert.doesNotMatch(gloss("Ich sprach mit Franz, mein Großvater, gestern."), /^My grandfather/);
});

test("the emigration is read: Köln, then Australia, with the year", async () => {
  const r = await route("Mein Großvater ist in Köln geboren und ist 1945 von Köln nach Australien ausgewandert.");
  assert.ok(r.some((x) => /^Köln\/DE/.test(x)) && r.some((x) => /^Australia\/AU 1945$/.test(x)), JSON.stringify(r));
});

test("no false «not sure»: a great-grandfather, a country and a trade written in German", async () => {
  const r = await read("Franz Ruvolo, mein Urgroßvater, wurde 1882 in Köln geboren und wanderte 1912 von Köln nach Argentinien aus.");
  assert.equal(r.doubt, null, JSON.stringify(r.doubt));
  assert.equal((await read("Meine Großmutter wurde in Wien 1915 geboren. Sie war von Beruf Lehrerin.")).doubt, null);
});

test("an English story is not touched by the German gloss", () => {
  const t = "My grandfather Franz was born in Cork. He died in Boston.";
  assert.equal(gloss(t), t);
});
