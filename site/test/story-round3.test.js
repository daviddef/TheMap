/* ROUND 3 OF INVENTED STORIES (25 Dec 2026). Invented people only; reads as the page does (test/story-fuzz/score.mjs) against the built data in public/.
   Each case below was a fault found by writing awkward stories, not by a user's paste. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });
const cards = async (t) => (await read(t)).cards.map((c) => c.name + "/" + c.cc);
const names = async (t) => (await read(t)).g.people.map((p) => p.name || "").filter(Boolean);

test("«Marion, Ohio» is the Ohio town, not the better documented Marion in North Carolina; a person called Marion is still a person", async () => {
  const at = async (t) => { const s = (await read(t)).g.facts.route[0]; return [Math.round(s.info.lat), Math.round(s.info.lon)]; };
  assert.deepEqual(await at("My grandmother Sigrid was born in Marion, Ohio."), [41, -83]);
  assert.deepEqual(await at("My grandmother Sigrid was born in Marion, Indiana."), [41, -86]);
  assert.deepEqual(await at("My grandmother Sigrid was born in Springfield, Illinois."), [40, -90]);
  assert.ok((await names("My grandfather Marion was born in Cork.")).includes("Marion"));
});

test("a region or event place is read the way a family story means it", async () => {
  assert.deepEqual(await cards("My great-grandmother Johanna came from Bohemia to Pittsburgh in 1893."), ["Bohemia/CZ", "Pittsburgh/US"]);
  assert.deepEqual(await cards("My grandfather Ottokar came from Goa."), ["Goa/IN"]);
  assert.deepEqual(await cards("My grandfather Ottokar was deported to Siberia in 1940."), ["Siberia (Russia)/RU"]);
  assert.deepEqual(await cards("My grandfather Ottokar fought at Gallipoli in 1915."), ["Gallipoli (Gelibolu)/TR"]);
  assert.deepEqual(await cards("My grandfather Ottokar came from Gallipoli."), ["Gallipoli/IT"], "no war in the story: the Italian town");
  assert.deepEqual(await cards("My grandfather Ottokar came from somewhere in Germany."), ["Germany/DE"], "«somewhere» is no place");
});

test("words that look like names but are not people", async () => {
  assert.deepEqual(await names("My grandfather came through Ellis Island in 1905."), [], "Ellis Island is no person");
  assert.deepEqual(await names("My grandparents were married at St Mary's church in Cork."), [], "St Mary is a saint");
  assert.deepEqual(await cards("My uncle Sean was baptised at St. Patrick's, Cork."), ["Cork/IE"], "the church is not a place");
  assert.deepEqual(await cards("My uncle Sean was born in St. Louis, Missouri."), ["St. Louis/US"], "a real St. town stays");
  assert.ok((await names("My grandmother Mary was married at St Mary's church in Cork.")).includes("Mary"), "the woman called Mary stays");
  assert.deepEqual(await names("My wife Maria's father was born in Palermo."), ["Maria"]);
  assert.deepEqual(await cards("My wife Maria's father was born in Palermo."), ["Palermo/IT"], "Maria's is no Santa Maria");
});

test("a town that is also a name is the town after in / at, and a two-word city in a list is one place", async () => {
  assert.deepEqual(await cards("My father worked in Crewe."), ["Crewe/GB"]);
  const list = await cards("My parents are from Durban and Cape Town.");
  assert.ok(list.includes("Cape Town/ZA") && !list.some((c) => /^Cape\//.test(c)), "Cape Town is one place, not a place called Cape: " + list.join(", "));
});

test("«Uncle Joe left Sligo…» at the start of a sentence is the teller's uncle", async () => {
  assert.deepEqual(await names("Uncle Joe left Sligo for Boston in 1925."), ["Joe"]);
  assert.deepEqual(await names("Grandma Rose lived in Leeds."), ["Rose"]);
  assert.deepEqual(await names("Uncle Sam wants you."), [], "no verb of a life follows: not read as a relative");
});
