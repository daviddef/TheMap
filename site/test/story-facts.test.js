import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const m = { exports: {} };
new Function("module", readFileSync(new URL("../public/js/story-facts.js", import.meta.url), "utf8"))(m);
const { verify, render } = m.exports;

const TEXT = "my grandmother Olga was from Brno. They married in 1931 in Zlin and had 2 children, Pavel and Eva. In 1950 they moved to Leeds.";
const facts = {
  people: [
    { id: "s", name: null, rel: "self" },
    { id: "g", name: "Olga", rel: "grandmother" },
    { id: "u", name: "Pavel", rel: "uncle", side: "paternal" },
    { id: "x", name: "Quentin", rel: "brother" },
  ],
  events: [
    { who: "g", type: "from", place: "Brno" },
    { who: "g", type: "married", place: "Zlin", year: 1931 },
    { who: "g", type: "moved", place: "Leeds", year: 1950 },
    { who: "g", type: "died", place: "Prague", year: 1977 },
  ],
};

test("verify keeps what the text says and drops what it does not", () => {
  const v = verify(facts, TEXT);
  assert.equal(v.people.find((p) => p.id === "x").name, null, "a name that is not in the text is not kept");
  assert.ok(v.dropped.some((d) => d.what === "Quentin"));
  assert.deepEqual(v.events.map((e) => e.type), ["from", "married", "moved"], "the death in Prague, 1977 is not in the text");
  assert.ok(v.dropped.some((d) => d.what === "Prague") && v.dropped.some((d) => d.what === "1977"));
});

test("a year is only kept when it is written in the text, whole", () => {
  const v = verify({ people: [{ id: "a", name: null, rel: "self" }], events: [{ who: "a", type: "born", year: 193 }, { who: "a", type: "born", year: 1931 }] }, "born in 1931");
  assert.equal(v.events.length, 1);
  assert.equal(v.events[0].year, 1931);
});

test("render writes one fact to a sentence, about one person, in the reader's own words", () => {
  const t = render({ people: facts.people.slice(0, 3), events: facts.events.slice(0, 3) });
  assert.match(t, /My grandmother is Olga\./);
  assert.match(t, /My uncle Pavel is my father's brother\./, "an uncle is introduced in the shape the reader labels as an uncle, not as the writer's brother");
  assert.match(t, /My grandmother Olga came from Brno\./);
  assert.match(t, /My grandmother Olga married in Zlin in 1931\./);
  assert.match(t, /My grandmother Olga moved to Leeds in 1950\./);
});

test("render and verify add nothing: every word of a name, place and year comes from the facts, and an unknown person is dropped", () => {
  const v = verify(facts, TEXT), t = render(v);
  assert.doesNotMatch(t, /Quentin|Prague|1977/);
});
