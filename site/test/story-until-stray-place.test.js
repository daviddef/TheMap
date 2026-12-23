/* «THEY LIVED IN SENJ UNTIL 1951» MUST NOT BECOME A SECOND PLACE NAMED «UNTIL». The gazetteer holds villages whose English name note is written into a Cyrillic name, «Городківка (Халаїмгородок until 1946)»:
   folded to Latin letters the row is «until 1946» and its older-names line is «(халаімгородок 1946) until городківка», so the index map gave the single word «until» to that Ukrainian village
   and the reader drew it as a stop between Senj and Johannesburg, with the year 1951 hung on it. Two guards, each tested on its own, with fake rows so the test does not depend on
   the real gazetteer: the index map never keys a row on a connective word, and the reader never takes a lower-case connective for a place even if some map does. Every person here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import * as h from "./plan/harness.mjs";

const STRAY = { i: "p-until-1946-ua", n: "Городківка (Халаїмгородок until 1946)", y: 49.9097, x: 28.9942, c: 0, w: 1, cc: "UA", q: "(халаімгородок 1946) until городківка", a: 6 };
const STORY = "My father Peter and his wife Hedviga had two children, Ivan and Robert. They lived in Senj until 1951, then moved to Johannesburg.";
const SHORT = "They lived in Senj until 1951, then moved to Johannesburg.";
const stopsOf = (f) => (f.kin || []).map((k) => (k.stops || []).map((s) => (s.info ? s.info.name : "") + (s.year != null ? " " + s.year : "") + (s.until != null ? " until " + s.until : "")));
const routeOf = (f) => (f.route || []).map((s) => (s.info ? s.info.name : "") + (s.year != null ? " " + s.year : "") + (s.until != null ? " until " + s.until : ""));
/* the row is put in the live map the way the page's index puts it (every key buildMap would give it, plus the bare word as an older build did), and taken out again */
async function withStray(keys, fn) {
  const m = h.ctx.map, was = keys.map((k) => [k, m[k]]);
  keys.forEach((k) => { m[k] = (m[k] || []).concat([STRAY]); });
  try { return await fn(); } finally { was.forEach(([k, b]) => { if (b) m[k] = b; else delete m[k]; }); }
}
const oneSenjThenJohannesburg = (names) => {
  assert.equal(names.length, 2, "one stop for Senj and one for Johannesburg, no third: " + JSON.stringify(names));
  assert.match(names[0], /^Senj(?: [^ ]+)? until 1951$/, "the year they left belongs to Senj: " + names[0]);
  assert.match(names[1], /^Johannesburg 1951$/);
};

test("1 · the index map never keys a row on a connective word taken from its older names", () => {
  const map = h.A.buildMap([STRAY]);
  assert.ok(!map["until"], "«until» is no name of any place: " + Object.keys(map).join(" | "));
  assert.ok(!map["until 1946"] && !map["1946 until"], "nor is the note «until 1946»");
  const g = h.A.buildMap([{ i: "p-x", n: "Brno", cc: "CZ", c: 1, q: "bruenn brünn" }, { i: "p-y", n: "Stadt Land", cc: "DE", c: 1, q: "until stadtland" }]);
  assert.ok(g["brno"] && g["bruenn"] && g["stadtland"], "a real older name still keys the row");
  assert.ok(!g["until"]);
});

test("2 · even if a map keys a village on «until», the reader takes the word for the clause, not for a place (couple and children)", async () => {
  await withStray(["until"], async () => {
    const { g } = await h.read(STORY), f = g.facts;
    assert.ok(stopsOf(f).length >= 2, "the couple and the children each carry the route");
    stopsOf(f).forEach(oneSenjThenJohannesburg);
    oneSenjThenJohannesburg(routeOf(f));
  });
});

test("3 · typed all in lower case, where no capital tells a place from a word: «they lived in senj until 1951, then moved to johannesburg.»", async () => {
  await withStray(["until", "until 1946", "1946 until"], async () => {
    for (const s of [SHORT, SHORT.toLowerCase()]) {
      const { g } = await h.read(s);
      oneSenjThenJohannesburg(routeOf(g.facts));
    }
  });
});

test("4 · a capitalised place after «in» that is also a connective word is still a place (Till)", async () => {
  const till = { i: "p-till-de", n: "Till", y: 51.7, x: 6.2, c: 0, w: 1, cc: "DE", a: 6 };
  const m = h.ctx.map, was = m["till"];
  m["till"] = [till];
  try {
    const { g } = await h.read("My grandmother Maria was born in Till in 1920.");
    assert.ok(JSON.stringify(g.facts.route || []).includes("Till") || JSON.stringify(g.facts).includes("Till"), "Till is read as a place");
  } finally { if (was) m["till"] = was; else delete m["till"]; }
});
