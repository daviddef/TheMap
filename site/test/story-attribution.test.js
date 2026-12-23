/* A PLACE OR A YEAR BELONGS TO THE SUBJECT OF ITS OWN CLAUSE. «My sister was a carpenter. My wife was born in Cologne.» is no place of the sister's; a pronoun that opens the next
   sentence goes on about the subject just named; and a year told of one event («joined the Union Army in 1862») is not the year of the birth told in the next sentence.
   Invented people only. Reads as the page does (test/story-fuzz/score.mjs), against the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = async (t) => { const r = await readStory(t, { plan: false }); assert.equal(r.error, null, r.error); return r; };
const cardNames = (r) => r.cards.map((c) => c.name);

test("a place told of «my wife» after «my sister» is the wife's, and the sister has no place", async () => {
  const r = await read("My sister was a carpenter. My wife was born around 1965 in Cologne.");
  assert.ok(!/sister/i.test(r.line), "the summary line is not about the sister: " + r.line);
  assert.match(r.line, /wife/i);
  assert.match(r.line, /K[öo]ln|Cologne/);
});

test("an occupation clause does not take the place of the next person's clause", async () => {
  const r = await read("My sister worked for the Cunard Line. My husband, Henry Stellmacher, was born around 1970 in Sydney.");
  assert.ok(!/sister/i.test(r.line), r.line);
  assert.match(r.line, /husband/i);
  assert.equal(cardNames(r).filter((n) => /Sydney/.test(n)).length, 1, "one card for Sydney: " + cardNames(r));
});

test("a pronoun that opens the next sentence goes on about the new subject", async () => {
  const r = await read("My sister was a carpenter. My wife was born in Cologne. She grew up in Cologne.");
  assert.ok(!/sister/i.test(r.line), r.line);
  assert.match(r.line, /wife/i);
});

test("the sister's own place stays with her when a wife is told too", async () => {
  const r = await read("My sister was born in Cork. My wife was born in Cologne.");
  assert.match(r.line, /sister: born in Cork/i, r.line);
  assert.ok(!/sister[^;]*K[öo]ln/i.test(r.line), r.line);
});

test("the year of one event is not the year of the birth told in the next sentence", async () => {
  const r = await read("My grandfather joined the Union Army in 1862. He was born in Boston in 1840.");
  assert.match(r.line, /born in Boston in 1840/, r.line);
  assert.ok(!/1862/.test(r.line), r.line);
});

test("a year told after a place in the sentence before is not that place's year", async () => {
  const r = await read("My grandfather was born in Cork. He sailed on the ship in 1880. He died in Boston in 1920.");
  assert.ok(!/Cork in 1880/.test(r.line), r.line);
});

test("two grandparents told on two sides: the grandmother's birthplace is not the grandfather's", async () => {
  const r = await read("My mother's father was born in Bristol in 1896. My father's mother was born in Cork in 1900.");
  assert.match(r.line, /born in Bristol in 1896/, r.line);
  assert.ok(!/Bristol in 1900|born in Cork in 1896/.test(r.line), r.line);
  assert.ok(cardNames(r).includes("Cork") && cardNames(r).includes("Bristol"), "both places stay on the page: " + cardNames(r));
});

test("a name written beside the second subject belongs to that person, and its later sentences stay with her", async () => {
  const r = await read("My mother's father was born in Genoa in 1900. Dorothy Tessaro, my father's mother, was born in Glasgow. Dorothy went to Cleveland in 1928.");
  const kin = (r.g.facts.kin || []).filter((k) => /Dorothy/.test(k.name || ""));
  assert.equal(kin.length, 1, "Dorothy has a card of her own");
  assert.deepEqual(kin[0].stops.map((s) => s.info && s.info.name), ["Glasgow", "Cleveland"]);
  assert.ok(!/Cleveland|Glasgow|Dorothy/.test(r.line), "the grandfather's line is his own: " + r.line);
  assert.ok(!(r.g.people || []).some((x) => x.role === "self" && /Dorothy/.test(x.name || "")), "Dorothy is not the grandfather");
});

test("a parents' meeting place is theirs, not the first grandparent's journey", async () => {
  const r = await read("My mother's father was born in Bristol in 1896. My father's mother was born in Cork in 1900. My parents met in Chicago in 1934.");
  assert.ok(!/Chicago/.test(r.line), r.line);
});

test("two years in two sentences of the same person stay with their own events", async () => {
  const r = await read("My grandfather was born in Cork in 1900. He moved to Boston in 1920. He died in Dublin in 1970.");
  assert.match(r.line, /born in Cork in 1900/, r.line);
  assert.match(r.line, /Boston in 1920/, r.line);
});

/* controls: these read as they did */
test("control: «He» after the grandfather's birth sentence continues the grandfather", async () => {
  const r = await read("My grandfather was born in Cork. He moved to Boston in 1920.");
  assert.match(r.line, /grandfather: born in Cork, then moved to Boston in 1920/, r.line);
});

test("control: «my mother and father were born in Cork» is one shared subject", async () => {
  const r = await read("My mother and father were born in Cork.");
  assert.match(r.line, /Cork/, r.line);
  assert.deepEqual(cardNames(r), ["Cork"]);
});

test("control: «my father was a farmer in Knin» keeps the place with him", async () => {
  const r = await read("My father was a farmer in Knin.");
  assert.match(r.line, /Knin/, r.line);
});

test("control: «my sister, who lives in Sydney, was born in Cork» keeps both with her", async () => {
  const r = await read("My sister, who lives in Sydney, was born in Cork");
  assert.match(r.line, /sister: born in Cork, lived in Sydney/, r.line);
});

test("control: «my husband's» birthplace is his, and a year in the same sentence stays beside its place", async () => {
  const r = await read("My husband Tom was born in Galway in 1950 and moved to Perth in 1975.");
  assert.match(r.line, /1950/, r.line);
  assert.match(r.line, /Perth in 1975/, r.line);
});

test("control: two parents each keep their own place", async () => {
  const r = await read("My mother was born in Cork. My father was born in Zagreb.");
  assert.match(r.line, /father: born in Zagreb/, r.line);
  assert.match(r.line, /mother: born in Cork/, r.line);
});
