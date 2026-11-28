/* TWO FAULTS A STORY COULD SHOW. «His mother was Anna and her father was Marko», told of «my father», drew Marko as the father's father; the same story told of a
   gran, an uncle or an ancestor drew their parents as the teller's own. And «born in Hamilton, New Zealand» was read as the Hamilton in the United States, because
   the town's name is also a person's. Every name of a person here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = ["public/index.json", "public/given-names.json"].every((f) => fs.existsSync(path.join(SITE, f)));
const opts = { skip: !BUILT && "needs the built public/ data" };
const K = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(m); return m.exports; })();

/* as the page reads it: reworded first (story-kin.js), then parsed */
async function read(text) {
  const h = await import("./plan/harness.mjs");
  const rw = K.rewrite(text, (w) => !!h.ctx.given[h.A.fold(w)]), p = h.parse(rw.changed ? rw.text : text);
  const boxes = (p.people || []).map((x) => `${x.role}=${x.name || "?"}`);
  const also = (p.others || []).map((o) => `${o.poss} ${o.kin} ${o.name}`);
  const stops = (p.stops || []).map((s) => `${s.row.n.replace(/ \(.*/, "")} ${s.row.cc}`);
  return { p, boxes, also, stops };
}

for (const text of [
  "My father Peter was born in Senj. His mother was Anna and her father was Marko. His father was Luka.",
  "My father Peter was born in Senj. His mother Anna and her father Marko lived there. His father Luka was a sailor.",
  "My father was Peter. His mother's name was Anna, her father's name was Marko and his father's name was Luka.",
]) {
  test("«her father» belongs to her: " + text, opts, async () => {
    const r = await read(text);
    assert.deepEqual(r.boxes, ["self=Peter", "father=Luka", "mother=Anna"]);
    assert.deepEqual(r.also, ["her father Marko"], "he is still listed, as hers");
  });
}

test("with no father of his own told, her father does not take the empty box", opts, async () => {
  const r = await read("My father Peter was born in Senj. His mother was Anna and her father was Marko.");
  assert.deepEqual(r.boxes, ["self=Peter", "mother=Anna"]);
  assert.deepEqual(r.also, ["her father Marko"]);
});

test("the same the other way round, in a story about a mother", opts, async () => {
  const r = await read("My mother Anna was born in Senj. Her father was Luka and his mother was Kata. Her mother was Mara.");
  assert.deepEqual(r.boxes, ["self=Anna", "father=Luka", "mother=Mara"]);
  assert.deepEqual(r.also, ["his mother Kata"]);
});

for (const [text, boxes] of [
  ["My gran Anna was born in Senj. Her mother was Mara.", ["self=Anna", "mother=Mara"]],
  ["My uncle Peter was born in Senj. His mother was Anna.", ["self=Peter", "mother=Anna"]],
  ["My great aunt Rosa was born in Senj. Her mother was Mara and her father was Luka.", ["self=Rosa", "father=Luka", "mother=Mara"]],
  ["My ancestor Peter Kovac was born in Senj. His mother was Anna.", ["self=Peter Kovac", "mother=Anna"]],
]) {
  test("the parents of a relative are not drawn as the teller's: " + text, opts, async () => {
    const r = await read(text);
    assert.deepEqual(r.boxes, boxes);
    assert.deepEqual(r.also, [], "the relative the story is about is not listed again");
  });
}

test("a grandfather named only as «his father» does not name the teller's own, unnamed, parent", opts, async () => {
  const r = await read("My father was born in Senj. His father was Luka.");
  assert.deepEqual(r.boxes, ["self=?", "father=Luka"]);
});

test("someone to be found is still read as someone to be found", opts, async () => {
  const r = await read("My uncle asked me to find this man. Father: Andreas Slavic, b 1874 in Gornji Rukavac; mother Teresia Laginja.");
  assert.ok((r.p.people || []).some((x) => x.sought));
});

for (const [text, stops] of [
  ["i was born in hamilton new zealand in 1950.", ["Hamilton NZ"]],
  ["I was born in Hamilton, New Zealand in 1950.", ["Hamilton NZ"]],
  ["i was born in hamilton bermuda in 1950.", ["Hamilton BM"]],
  ["i was born in hamilton scotland in 1950.", ["Hamilton GB"]],
  ["i was born in cambridge new zealand in 1950.", ["Cambridge NZ"]],
  ["i was born in georgetown british guiana in 1950.", ["Georgetown GY"]],
  ["He moved from cork ireland to hamilton new zealand in 1920.", ["Cork IE", "Hamilton NZ"]],
]) {
  test("the country written after a town says which town: " + text, opts, async () => assert.deepEqual((await read(text)).stops, stops));
}

for (const [text, stops] of [
  ["I moved to New South Wales in 1950.", ["New South Wales AU"]],
  ["I moved to Western Australia in 1950.", ["Western Australia AU"]],
  ["I moved to South Africa in 1950.", ["South Africa ZA"]],
]) {
  test("a longer name that ends in a country's is not split: " + text, opts, async () => assert.deepEqual((await read(text)).stops, stops));
}
