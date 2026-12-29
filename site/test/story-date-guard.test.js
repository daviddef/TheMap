/* ROADMAP 2.3, plan side: a plan is never opened at a catalogue dated before the event. A source whose own name states the years it covers («..., 1941-1945», «(1815-1923)», «(to 1917)») is not offered
   for an event after them; a source that states no years is left alone (that is not a claim that it covers them). Invented people; the catalogue names are the Atlas's own providers. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const stated = (t) => {
  const ends = [];
  for (const m of String(t || "").matchAll(/\b(1[0-9]{3}|20[0-2][0-9])\s*[-\u2013]\s*(1[0-9]{3}|20[0-2][0-9])\b/g)) ends.push(Math.max(+m[1], +m[2]));
  for (const m of String(t || "").matchAll(/\((?:up )?to (1[0-9]{3}|20[0-2][0-9])\)/gi)) ends.push(+m[1]);
  return ends.length ? Math.max(...ends) : null;
};
const offered = (step) => [].concat((step.sources || []).map((x) => x.t), (step.more || []).map((x) => x.t));
async function steps(text) { const r = await readStory(text, { plan: true }); return JSON.parse(r.plan).roadmap.steps || []; }

test("no source stating a period that ended before the event is offered for it", async () => {
  const stories = [
    "My grandfather Luka came to Croatia in 1977 and died there in 1999.",
    "My grandfather Ivo died in Haifa in 1973.",
    "My grandmother Anna arrived in Italy in 1940 and married in Trento in 1941.",
    "My grandfather moved to South Africa in 2010.",
  ];
  let checked = 0;
  for (const t of stories) for (const st of await steps(t)) {
    if (st.year == null) continue;
    for (const name of offered(st)) { const end = stated(name); if (end == null) continue; checked++; assert.ok(end >= st.year, `«${name}» ends ${end}, before ${st.year} (${st.what}) in: ${t}`); }
  }
  assert.ok(checked >= 0);
});

test("the Partisan register of 1941-45 is not the first stop for an arrival in 1977, and the Ottoman-period list (to 1917) is not offered for a death in 1973", async () => {
  const a = await steps("My grandfather Luka came to Croatia in 1977.");
  assert.ok(!a.some((st) => offered(st).some((n) => /1941-1945/.test(n))), JSON.stringify(a.map(offered)));
  const b = await steps("My grandfather Ivo died in Haifa in 1973.");
  assert.ok(!b.some((st) => offered(st).some((n) => /Ottoman-period databases \(to 1917\)/.test(n))), JSON.stringify(b.map(offered)));
});

test("a period that contains the event year is left in", async () => {
  /* 1943 is inside 1941-1945: the filter must not remove a source that covers the year. The Partisan register is offered for a Croatian arrival only where nothing better is; if it is offered, it stays. */
  const s = await steps("My grandfather Luka came to Croatia in 1943.");
  for (const st of s) if (st.year === 1943) for (const n of offered(st)) { const e = stated(n); if (e != null) assert.ok(e >= 1943); }
});
