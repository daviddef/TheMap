/* BIG CITIES THAT SHARE A NAME (24 Dec 2026). Invented people only; reads as the page does (test/story-fuzz/score.mjs) against the built data in public/.
   1 · Bergen and Stavanger are Norwegian cities; the namesakes (Bergen County, a Dutch town, a hamlet in Illinois) are read only when the story says so.
   2 · «left Sofia for Minneapolis»: a city that is also a given name or a surname is the place left, not a person left behind; «left Mary for Minneapolis» stays a person. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const cards = async (t) => (await readStory(t, { plan: false })).cards.map((c) => c.name + "/" + c.cc);

test("Bergen and Stavanger are Norway's, beside a US destination or alone, and their namesakes when the story says so", async () => {
  assert.deepEqual(await cards("In 1923, my grandmother Sigrid left Bergen for Minneapolis."), ["Bergen/NO", "Minneapolis/US"]);
  assert.deepEqual(await cards("My grandmother Sigrid was born in Bergen."), ["Bergen/NO"]);
  assert.deepEqual(await cards("In 1923, my grandmother Sigrid left Stavanger for Minneapolis."), ["Stavanger/NO", "Minneapolis/US"]);
  assert.deepEqual(await cards("My grandmother Sigrid lived in Stavanger."), ["Stavanger/NO"]);
  assert.ok((await cards("My grandmother Sigrid was born in Bergen, New Jersey.")).some((c) => /\/US$/.test(c)), "Bergen, New Jersey is the American one");
  assert.deepEqual(await cards("My grandmother Sigrid was born in Bergen, Netherlands."), ["Bergen/NL"]);
  assert.deepEqual(await cards("My grandmother Sigrid lived in Bergen op Zoom."), ["Bergen op Zoom/NL"]);
});

test("«left Sofia for Minneapolis»: a city that is also a name is the place left; a plain name is still a person", async () => {
  assert.deepEqual(await cards("My grandfather Ottokar left Sofia for Minneapolis."), ["Sofia/BG", "Minneapolis/US"]);
  assert.deepEqual(await cards("My grandfather Ottokar left Bern for Minneapolis."), ["Bern/CH", "Minneapolis/US"]);
  assert.deepEqual(await cards("My grandfather Ottokar left Florence for Minneapolis in 1923."), ["Florence/IT", "Minneapolis/US"]);
  assert.deepEqual(await cards("My grandfather Ottokar left Mary for Minneapolis."), ["Minneapolis/US"], "Mary is no city: she is the one left behind");
});
