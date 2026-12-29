/* ROADMAP 2.2, Spanish: the reader had no Spanish gloss at all, so «Mi abuelo ... naci\u00f3 en Udine» was read as nothing. Each Spanish story below is read and compared with its English twin:
   the same people, the same events and years, the same places. Invented people only. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory, _gloss } from "./story-fuzz/score.mjs";

const view = (r) => JSON.stringify([(r.g.people || []).map((p) => [p.name, (p.events || []).map((e) => e.type + ":" + (e.year || "") + ":" + (e.place ? e.place.name || JSON.stringify(e.place) : ""))]), (r.cards || []).map((c) => c.name).sort()]);
const PAIRS = [
  ["Mi abuelo Marco Lindqvist nació en Udine en 1890. Emigró de Udine a Buenos Aires en 1925. Murió en Rosario en 1960.",
   "My grandfather Marco Lindqvist was born in Udine in 1890. He left Udine for Buenos Aires in 1925. He died in Rosario in 1960."],
  ["Carlos Alvarez, mi padre, nació en Rosario en 1940. Mi madre Elena nació en Salta en 1942.",
   "My father Carlos Alvarez was born in Rosario in 1940. My mother Elena was born in Salta in 1942."],
  ["Mi abuela Ana Moreau llegó a Buenos Aires desde Udine en 1930. Se casó con Pedro Alvarez en 1932.",
   "My grandmother Ana Moreau left Udine for Buenos Aires in 1930. She married Pedro Alvarez in 1932."],
];

test("a Spanish story is read as its English twin is: same people, events, years and places", async () => {
  for (const [es, en] of PAIRS) assert.equal(view(await readStory(es, { plan: false })), view(await readStory(en, { plan: false })), es);
});

test("the gloss: born, died, married, the journey in both directions, children, countries", () => {
  assert.match(_gloss("Nació en Salta en 1900."), /was born in Salta in 1900/);
  assert.match(_gloss("Mi abuelo murió en Rosario."), /died in Rosario/);
  assert.match(_gloss("Llegó a Buenos Aires desde Udine en 1925."), /left Udine for Buenos Aires in 1925/);
  assert.match(_gloss("Emigró de Vigo a La Habana."), /left Vigo for La Habana/);
  assert.match(_gloss("Se mudó a Brasil en 1950."), /moved to Brazil in 1950/);
  assert.match(_gloss("Tuvieron tres hijos, Luis, Rosa y Carlos."), /they had three children, Luis, Rosa and Carlos/);
  assert.match(_gloss("Mi abuelo vivió en Mendoza. Murió allí."), /lived in Mendoza\. He died/);
});

test("a sentence with no subject takes the person before it, and the right pronoun", () => {
  assert.match(_gloss("Mi abuela Ana nació en Lima. Murió en Quito."), /She died in Quito/);
  assert.match(_gloss("Mi abuelo Juan nació en Lima. Murió en Quito."), /He died in Quito/);
});

test("Italian, German and Croatian are not touched by the Spanish branch", () => {
  assert.equal(_gloss("My grandfather was born in Salta."), "My grandfather was born in Salta.");
  assert.match(_gloss("Mio nonno è nato a Verona."), /born in Verona/);
  assert.match(_gloss("Mein Gro\u00dfvater starb in Posen."), /died in Posen/);
});
