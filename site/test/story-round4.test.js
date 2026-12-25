/* ROUND 4 OF INVENTED STORIES (25 Dec 2026). Invented people only; read as the page does (test/story-fuzz/score.mjs) against the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const read = (t) => readStory(t, { plan: false });
const cards = async (t) => (await read(t)).cards.map((c) => c.name + "/" + c.cc);
const people = async (t) => (await read(t)).g.people.map((p) => (p.name || "?") + "=" + (p.rel || p.role));

test("«St. Paul, Minnesota»: the period after St does not hide the town from the gazetteer or from its state or country", async () => {
  assert.deepEqual(await cards("My father was born in St. Paul, Minnesota."), ["St. Paul/US"]);
  assert.deepEqual(await cards("My father was born in St. Albans, England."), ["St Albans/GB"]);
  assert.deepEqual(await cards("My father was born in St. Ives, Cornwall."), ["St Ives/GB"]);
  assert.deepEqual(await cards("My father was born in St. Helens, England."), ["St. Helens/GB"]);
  assert.deepEqual(await cards("My father was born in St. Louis, Missouri."), ["St. Louis/US"]);
});

test("«St. John's, Newfoundland» is the town; «baptised at St. Patrick's, Cork» is a church in Cork", async () => {
  assert.deepEqual(await cards("My grandmother was born in St. John's, Newfoundland."), ["St. John's/CA"]);
  assert.deepEqual(await cards("My uncle Sean was baptised at St. Patrick's, Cork."), ["Cork/IE"]);
});

test("an unnamed «his / her father» after a told relative is that relative's parent, a generation further back", async () => {
  const a = await people("My grandfather Jozsef was born in Szeged. His father was born in Subotica.");
  assert.equal(a.length, 3, a.join("; ") + ": the teller, Jozsef, and one more");
  assert.ok(a.includes("Jozsef=grandfather"));
  assert.ok((await cards("My grandfather Jozsef was born in Szeged. His father was born in Subotica.")).includes("Subotica/RS"));
  assert.ok((await cards("My mother Ilona was born in Cork. Her father worked in Crewe.")).includes("Crewe/GB"));
  assert.ok((await cards("My father Jozsef was born in Szeged. His father came from Subotica.")).includes("Subotica/RS"));
});

test("«his father» after «my mother» (the wrong sex) is not taken for her father; a named father is read as before", async () => {
  assert.deepEqual(await people("My mother Ilona was born in Cork. His father was born in Rome."), ["Ilona=mother"]);
  assert.deepEqual(await people("My grandfather Jozsef was born in Szeged. His father Karoly was born in Subotica."), ["Jozsef=grandfather", "Karoly=father"]);
});

test("Subotica is the Serbian city unless the story says Croatia", async () => {
  assert.deepEqual(await cards("My grandfather was born in Subotica."), ["Subotica/RS"]);
  assert.deepEqual(await cards("My grandfather was born in Subotica, Croatia."), ["Subotica/HR"]);
});

test("the page's own check does not call the parent «his father» told of a relative an invented person", async () => {
  for (const t of ["My grandfather Jozsef was born in Szeged. His father was born in Subotica.", "My father Jozsef was born in Szeged. His father came from Subotica."]) {
    const r = await read(t);
    assert.ok(!r.doubt || r.doubt.code !== "invented-person", t + " -> " + JSON.stringify(r.doubt));
  }
});
