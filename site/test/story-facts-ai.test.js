/* The story page's AI reading step: on by default, waits for a pause, sends the typed words once, keeps only what the words support, and falls back to the
   typed words whenever it is off, short, failed or stale. The call is faked; no network. All names invented. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const load = f => { const m = { exports: {} }; new Function("module", readFileSync(new URL("../public/js/" + f, import.meta.url), "utf8"))(m); return m.exports; };
const { make } = load("story-facts-ai.js");
const F = load("story-facts.js");

const STORY = "My grandfather Joseph was from Gologorica. He married my grandmother in 1923 in Senj. In 1955 they moved to Botswana.";
const ANSWER = { result: { people: [{ id: "s", name: null, rel: "self" }, { id: "g1", name: "Joseph", rel: "grandfather", side: "paternal", of: null }, { id: "g2", name: null, rel: "grandmother", side: "paternal", of: null }],
  events: [{ who: "g1", type: "from", place: "Gologorica", year: null }, { who: "g1", type: "married", place: "Senj", year: 1923, with: "g2" }, { who: "g2", type: "married", place: "Senj", year: 1923, with: "g1" },
    { who: "g1", type: "moved", place: "Botswana", year: 1955 }, { who: "g1", type: "lived", place: "Atlantis", year: 1999 }] }, left: 7 };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
function rig(over = {}) {
  const calls = []; let on = true;
  const ai = make({ enabled: () => on, facts: F, wait: 0, min: 20, call: async (path, body) => { calls.push({ path, body }); if (over.fail) throw new Error("Claude is busy."); return over.answer || ANSWER; }, ...over.opts });
  return { ai, calls, off: () => { on = false; }, on: () => { on = true; } };
}

test("after a pause the typed words are sent once, and the checked sentences are what the page reads", async () => {
  const r = rig(); let changed = 0; r.ai.state; const ai2 = make({ enabled: () => true, facts: F, wait: 0, min: 20, onchange: () => changed++, call: async (p, b) => { r.calls.push({ p, b }); return ANSWER; } });
  assert.equal(ai2.textFor(STORY), null, "nothing is read before Claude has answered");
  ai2.consider(STORY); await tick(20);
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].b.text, STORY, "the typed words, as typed");
  const t = ai2.textFor(STORY);
  assert.match(t, /My grandfather Joseph came from Gologorica\./);
  assert.match(t, /married in Senj in 1923/);
  assert.match(t, /moved to Botswana in 1955/);
  assert.ok(!/Atlantis|1999/.test(t), "a place and a year the words do not hold are left out: " + t);
  assert.equal(changed, 1);
  assert.equal(ai2.state.status, "done");
  assert.ok(ai2.state.dropped.some(d => /Atlantis/.test(d.what)), "what was left out is listed");
  assert.equal(ai2.state.left, 7);
});

test("the same words are not sent twice, and new words are", async () => {
  const r = rig(); r.ai.consider(STORY); await tick(20); r.ai.consider(STORY); r.ai.consider(STORY); await tick(20);
  assert.equal(r.calls.length, 1);
  r.ai.consider(STORY + " I was born in Brisbane in 1979."); await tick(20);
  assert.equal(r.calls.length, 2);
});

test("a short story, or one being typed, is not sent", async () => {
  const r = rig({ opts: { wait: 30 } });
  r.ai.consider("hi"); await tick(50); assert.equal(r.calls.length, 0); assert.equal(r.ai.state.status, "idle");
  r.ai.consider(STORY); r.ai.consider(STORY + " More."); r.ai.consider(STORY + " More words."); await tick(80);
  assert.equal(r.calls.length, 1, "three keystrokes inside the pause are one request");
  assert.match(r.calls[0].body.text, /More words\.$/);
});

test("switched off, nothing is sent and the typed words are read as they are", async () => {
  const r = rig(); r.off(); r.ai.consider(STORY); await tick(20);
  assert.equal(r.calls.length, 0); assert.equal(r.ai.state.status, "off"); assert.equal(r.ai.textFor(STORY), null);
  r.on(); r.ai.consider(STORY); await tick(20);
  assert.equal(r.calls.length, 1, "switching on reads it");
  r.off(); assert.equal(r.ai.textFor(STORY), null, "and switching off stops using the answer at once");
});

test("when Claude fails, the page falls back to the typed words and says so; trying again works", async () => {
  const r = rig({ fail: true }); r.ai.consider(STORY); await tick(20);
  assert.equal(r.ai.state.status, "failed"); assert.match(r.ai.state.err, /busy/); assert.equal(r.ai.textFor(STORY), null);
  r.ai.consider(STORY); await tick(20); assert.equal(r.calls.length, 1, "the same words are not retried on every keystroke-free reading");
  const r2 = rig(); r2.ai.consider(STORY, true); await tick(20); assert.equal(r2.ai.state.status, "done");
});

test("an answer that cannot be used, or that the words do not support at all, is a failure, not an empty story", async () => {
  const a = rig({ answer: { result: { unparsed: true } } }); a.ai.consider(STORY); await tick(20); assert.equal(a.ai.state.status, "failed"); assert.equal(a.ai.textFor(STORY), null);
  const b = rig({ answer: { result: { people: [{ id: "x", name: "Zorbo", rel: "father" }], events: [{ who: "x", type: "born", place: "Mars", year: 2001 }] } } });
  b.ai.consider(STORY); await tick(20); assert.equal(b.ai.state.status, "failed"); assert.equal(b.ai.textFor(STORY), null);
});

test("an answer for words that have since changed is thrown away", async () => {
  let release; const gate = new Promise(r => { release = r; });
  const ai = make({ enabled: () => true, facts: F, wait: 0, min: 20, call: async (p, b) => { if (b.text === STORY) await gate; return ANSWER; } });
  ai.consider(STORY); await tick(5);
  ai.consider(STORY + " I was born in 1979."); release(); await tick(30);
  assert.equal(ai.textFor(STORY), null, "the old words' answer was not kept");
});
