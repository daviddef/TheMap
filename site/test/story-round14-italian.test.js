/* ROUND 14 (29 Dec 2026, roadmap 2.2): the Italian gloss. Invented people only. A sentence with no subject of its own («È morto a Napoli», «Ha lasciato Napoli per l'Australia») is about the
   person before it; «è venuto al mondo», «si è spento», «ha fatto il viaggio per Boston», «è entrata in Rifle Brigade», «Il padre di mia madre» and «X, mio nonno,» are read. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";
import * as h from "./plan/harness.mjs";

const gloss = (t) => h.F.glossForeign(t);
const read = (t) => readStory(t, { plan: false });
const route = async (t) => ((await read(t)).g.facts.route || []).map((s) => (s.info && s.info.name) + "/" + (s.info && s.info.cc) + " " + s.year);

test("a sentence with no subject takes the person before it: He or She, by the family word or the participle", () => {
  assert.match(gloss("Mio nonno è nato e cresciuto a Napoli. È morto a Napoli nel 1987."), /was born and grew up in Napoli\. He died in Napoli in 1987\./);
  assert.match(gloss("Mia nonna è nata a Zadar nel 1929. Si è trasferita da Zadar in America nel 1952. È morta nel 2017 in America."), /She left Zadar for America in 1952\. She died in 2017 in America\./);
  assert.match(gloss("Mio nonno era di Napoli. Ha lasciato Napoli per l'Australia nel 1945."), /was from Napoli\. He left Napoli for Australia in 1945\./);
});

test("born, died, travelled, joined: the other ways Italian says them", () => {
  assert.match(gloss("Mio zio è venuto al mondo a Bari nel 1895."), /was born in Bari in 1895/);
  assert.match(gloss("Mia nonna si è spenta a Torino."), /died in Torino/);
  assert.match(gloss("Luigi ha fatto il viaggio per Boston nel 1920."), /moved to Boston in 1920/);
  assert.match(gloss("Maria Colvane è entrata in Rifle Brigade. Mia zia è nata a Bari."), /joined the Rifle Brigade/);
});

test("«Il padre di mia madre» is my mother's father; «Name, mio nonno,» is turned round; the children are listed", () => {
  assert.match(gloss("Il padre di mia madre è nato a Napoli nel 1913."), /my mother's father was born in Napoli in 1913/);
  assert.match(gloss("Marco Lindqvist, mio nonno, è nato a Verona."), /^My grandfather Marco Lindqvist was born in Verona/);
  assert.match(gloss("Mia nonna è nata a Bari. Ebbero due figli, Giuseppe e Elena."), /they had two children, Giuseppe and Elena/);
});

test("the story is read: a person with a birth place and an emigration", async () => {
  const r = await route("Mio nonno era di Napoli. Ha lasciato Napoli per l'Australia nel 1945.");
  assert.ok(r.some((x) => /^Australia\/AU 1945$/.test(x)), JSON.stringify(r));
});

test("an English story is not touched by the Italian gloss", () => {
  const t = "My grandfather Marco was born in Cork. He died in Boston.";
  assert.equal(gloss(t), t);
});
