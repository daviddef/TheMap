/* A DEATH SAID IN OTHER WORDS IS STILL A DEATH. «My nana passed away in Cork» was read as «In Cork.» (a residence), and «passed away peacefully in munich around 1935» left the
   person's box with no place at all: the reader knew the words «died», «buried» and «killed» and no other way of saying it. The scoreboard (test/story-fuzz) found it in about a
   fifth of its stories. Each case is a family that never existed; the test reads it the way the page does and asserts which KIND of event the place belongs to. Run against the
   built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js", f), "utf8"))(m); return m.exports; };
const Kin = load("story-kin.js");

async function page(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { g } = await h.read(t);
  const stops = (g.facts.route || []).map((s) => ({ place: s.info && s.info.name, said: s.said }));
  const kin = (g.facts.kin || []).map((k) => ({ label: k.label, stops: (k.stops || []).map((s) => ({ place: s.info && s.info.name, said: s.said })) }));
  return { line: h.F.lede(g.facts, g.people), stops, kin };
}

/* one person, one place, told only as the place of the death */
const DEATHS = [
  ["My nana Agnes Oravec passed away in Cork.", "passed away"],
  ["My nana Agnes Oravec passed on in Cork.", "passed on"],
  ["My nana Agnes Oravec passed in Cork.", "passed"],
  ["My nana Agnes Oravec passed away peacefully in Cork.", "passed away peacefully"],
  ["My nana Agnes Oravec was laid to rest in Cork.", "laid to rest"],
  ["My nana Agnes Oravec was buried in Cork.", "was buried in"],
  ["My nana Agnes Oravec deceased in Cork.", "deceased in"],
  ["My nana Agnes Oravec lost her life in Cork.", "lost her life"],
  ["My nana Agnes Oravec was killed in Cork.", "was killed in"],
  ["My nana Agnes Oravec died peacefully in Cork.", "died peacefully"],
  ["My nana Agnes Oravec died suddenly in Cork.", "died suddenly"],
  ["My nana Agnes Oravec died in Cork.", "died"],
];
for (const [text, what] of DEATHS) {
  test(`«${what}» in Cork is where she died, not where she lived`, async () => {
    const r = await page(text);
    assert.equal(r.line, "Died in Cork.", text);
    assert.deepEqual(r.stops.map((s) => [s.place, s.said]), [["Cork", "died"]], text);
  });
}

test("a lower-case place after «passed away peacefully in» is still the death place, with the year beside it", async () => {
  const r = await page("my great-grandfather passed away peacefully in munich around 1935.");
  assert.match(r.line, /died in Munich in 1935/i);
  assert.deepEqual(r.stops.map((s) => [s.place, s.said]), [["Munich", "died"]]);
});

test("in a family told in several lives the death place goes under the right person, as «died»", async () => {
  const r = await page("My grandmother Agnes Oravec was born in Lviv in 1900 and passed away in Cork in 1980. My grandfather Tomas was born in Senj.");
  assert.match(r.line, /^Your grandmother: born in Lviv in 1900, died in Cork in 1980; your grandfather: born in Senj\.$/);
  const agnes = r.kin.find((k) => /grandmother/.test(k.label));
  assert.deepEqual(agnes.stops.map((s) => [s.place, s.said]), [["Lviv", "born"], ["Cork", "died"]]);
  const tomas = r.kin.find((k) => /grandfather/.test(k.label));
  assert.deepEqual(tomas.stops.map((s) => [s.place, s.said]), [["Senj", "born"]]);
});

/* controls: what must not change */
test("control: lived in one place, passed away in another: two places, two kinds", async () => {
  const r = await page("My nana Agnes Oravec lived in Cork until she passed away in Boston.");
  assert.equal(r.line, "Lived in Cork, died in Boston.");
  assert.deepEqual(r.stops.map((s) => [s.place, s.said]), [["Cork", "lived"], ["Boston", "died"]]);
  const same = await page("My nana Agnes Oravec lived in Cork until she died in Boston.");
  assert.equal(same.line, r.line);
});

test("control: born in Cork and passed away in Cork reads exactly as born in Cork and died in Cork", async () => {
  const a = await page("My nana Agnes Oravec was born in Cork and passed away in Cork.");
  const b = await page("My nana Agnes Oravec was born in Cork and died in Cork.");
  assert.equal(a.line, b.line);
  assert.deepEqual(a.stops, b.stops);
  assert.equal(a.stops[0].said, "born");
});

test("control: a death YEAR and a residence told separately stay separate", async () => {
  for (const verb of ["died", "passed away"]) {
    const r = await page(`My nana Agnes Oravec ${verb} in 1984; they lived in Cork.`);
    assert.deepEqual(r.stops.map((s) => [s.place, s.said]), [["Cork", "lived"]], verb);
    assert.doesNotMatch(r.line, /died in Cork/i, verb);
  }
});

test("control: buried in one place is a death place, born in another is a birth", async () => {
  const r = await page("My nana Agnes Oravec was buried in Cork. She was born in Lviv.");
  assert.equal(r.line, "Born in Lviv, died in Cork.");
});

test("control: «passed» and «deceased» that are not a death in a place are not read as one", async () => {
  const a = await page("My grandfather Tomas passed through Cork on his way to Boston.");
  assert.ok(!a.stops.some((s) => s.said === "died"), JSON.stringify(a.stops));
  const b = await page("My deceased grandfather Tomas lived in Cork.");
  assert.deepEqual(b.stops.map((s) => [s.place, s.said]), [["Cork", "lived"]]);
});
