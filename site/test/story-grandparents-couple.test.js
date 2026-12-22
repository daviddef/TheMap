/* A FAMILY TOLD THROUGH THE GRANDPARENTS: «He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane in 1948.»
   Three things went wrong with it: «They migrated» was given to the grandmother alone (the grandfather kept only his birthplace), a first name typed in lower case («john») ended
   the list of children so neither John nor Susan was read, and «died of lung cancer» was kept as «cancer». Every name here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = ["public/index.json", "public/given-names.json"].every((f) => fs.existsSync(path.join(SITE, f)));
const opts = { skip: !BUILT && "needs the built public/ data" };
async function read(text) { const h = await import("./plan/harness.mjs"); return h.parse(text); }
const STORY = "My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982,";
const lived = (p, role) => ((p.people || []).find((x) => x.role === role) || { events: [] }).events.filter((e) => e.type === "lived").map((e) => e.place && e.place.row && e.place.row.n + " " + e.year);

test("«They migrated» is both grandparents: the grandfather who was from Ireland goes to Brisbane too", opts, async () => {
  const p = await read(STORY);
  assert.deepEqual(lived(p, "grandmother"), ["Brisbane 1948"]);
  assert.deepEqual(lived(p, "grandfather"), ["Brisbane 1948"]);
  const g = p.people.find((x) => x.role === "grandfather");
  assert.equal(g.place && g.place.row.n, "Ireland", "and he is still from Ireland");
  assert.ok(g.events.some((e) => e.type === "died" && e.year === 1982) && g.events.some((e) => e.type === "married" && e.year === 1935));
});

test("a child's first name typed in lower case is read: john and Susan are both told of", opts, async () => {
  const p = await read(STORY);
  /* the sentence lists «my mother Mary» among the children, so John and Susan are the mother's brother or sister: they stand beside her, not under «also named» */
  assert.deepEqual(p.people.filter((x) => x.role === "psib").map((x) => [x.name, x.side, x.label]), [["John", "mother", "your mother's brother or sister"], ["Susan", "mother", "your mother's brother or sister"]]);
  assert.deepEqual((p.others || []).filter((o) => o.kin === "child").map((o) => o.name), [], "and are not listed twice");
  assert.equal(p.people.find((x) => x.role === "mother").name, "Mary", "my mother Mary is the teller's own parent, not a third entry");
});

test("a lower-case word that is not a given name does not join the list of children", opts, async () => {
  const p = await read("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 2 children, dover and my mother Mary.");
  assert.deepEqual((p.others || []).filter((o) => o.kin === "child").map((o) => o.name), []);
});

test("children told of without «my mother» among them stay the grandparents' children, not the mother's brothers and sisters", opts, async () => {
  const p = await read("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 2 children, John and Susan. My mother Mary was their niece.");
  assert.deepEqual(p.people.filter((x) => x.role === "psib").map((x) => x.name), []);
});

test("the cause of death keeps where in the body: lung cancer, not cancer", opts, async () => {
  const p = await read(STORY);
  assert.equal(p.life.died.cause, "lung cancer");
  const q = await read("My grandmother died of cancer in 1975.");
  assert.equal(q.life.died.cause, "cancer");
});

test("a couple told of one after the other still leave together, and one told alone leaves alone", opts, async () => {
  const solo = await read("My grandfather was from Ireland, born in 1901. They migrated to Brisbane in 1948.");
  assert.ok(!(solo.people || []).some((x) => x.role === "grandmother"), "no grandmother was named, none is invented");
  const two = await read("My grandmother was from Cork, born in 1905. My grandfather was from Derry, born in 1901. They left for Boston in 1930.");
  assert.deepEqual(lived(two, "grandfather"), ["Boston 1930"]);
  assert.deepEqual(lived(two, "grandmother"), ["Boston 1930"]);
});
