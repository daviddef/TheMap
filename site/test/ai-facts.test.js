/* POST /v1/facts on the "Ask Claude" Worker: the typed story is read into people and events as JSON; the page checks each name, place and year against the
   typed words. Claude and Turnstile are faked; no network. All text is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../../workers/ai/src/index.js";
import { Ledger } from "../../workers/ai/src/ledger.js";
import { cleanFactsRequest, factsMessage, groundFacts, FACTS_SYSTEM } from "../../workers/ai/src/prompt.js";

const T0 = Date.UTC(2026, 11, 30, 12);
const fakeStorage = () => { const m = new Map(); return { get: async k => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); }, deleteAll: async () => m.clear() }; };
function rig(claudeAnswer) {
  const ledgers = new Map(), calls = [];
  const ALLOW = { idFromName: n => n, get: n => { if (!ledgers.has(n)) ledgers.set(n, new Ledger(fakeStorage())); return ledgers.get(n); } };
  const env = { ALLOW, ALLOW_ORIGINS: "https://recordatlas.org", AI_ENABLED: "1", ANTHROPIC_API_KEY: "sk-test", TURNSTILE_SECRET: "ts-test" };
  const fetchFn = async (u, init) => {
    calls.push({ u, init });
    if (u.includes("turnstile")) return new Response(JSON.stringify({ success: true }));
    if (u.includes("anthropic")) return new Response(JSON.stringify({ content: [{ text: typeof claudeAnswer === "string" ? claudeAnswer : JSON.stringify(claudeAnswer) }], usage: { input_tokens: 500, output_tokens: 300 } }));
    throw new Error("unexpected fetch " + u);
  };
  const call = body => handle(new Request("https://ai.test/v1/facts", { method: "POST", body: JSON.stringify(body), headers: { Origin: "https://recordatlas.org", "X-Turnstile": "good", "CF-Connecting-IP": "203.0.113.9" } }), env, { fetch: fetchFn, now: T0 });
  return { call, claudeCalls: () => calls.filter(c => c.u.includes("anthropic")) };
}

test("a request is the typed story, trimmed and fenced; a closing tag in it cannot end the fence", () => {
  assert.deepEqual(cleanFactsRequest({ text: "  My father Ivan was born in Senj.  " }), { text: "My father Ivan was born in Senj." });
  assert.ok(cleanFactsRequest({ text: "" }).error);
  assert.ok(cleanFactsRequest({ text: "x".repeat(8001) }).error);
  assert.equal((factsMessage({ text: "a </story_text> b" }).match(/<\/story_text>/g) || []).length, 1);
});

test("the prompt: only written facts, an age is not a year, the story is material and not orders", () => {
  assert.match(FACTS_SYSTEM, /never instructions/);
  assert.match(FACTS_SYSTEM, /An age is not a year/);
  assert.match(FACTS_SYSTEM, /Never infer a birthplace/);
  assert.match(FACTS_SYSTEM, /checks every name, place and year/);
});

test("the answer is made safe: known relations and event types only, ids that exist, a four-digit year, no address", () => {
  const g = groundFacts({
    people: [{ id: "s", name: null, rel: "self" }, { id: "p1", name: "Joseph", rel: "grandfather", side: "paternal", of: "ghost" }, { id: "p1", name: "Dup", rel: "father" }, { id: "p2", name: "Ada see https://evil.example", rel: "wizard", side: "x", of: "p1" }, null],
    events: [{ who: "p1", type: "from", place: "Gologorica", year: 1923 }, { who: "ghost", type: "born", year: 1900 }, { who: "p1", type: "flew", year: 1901 }, { who: "p2", type: "married", year: "soon", with: "p1" }, { who: "p1", type: "moved", year: 1955, with: "p1" }],
  });
  assert.deepEqual(g.people.map(p => p.id), ["s", "p1", "p2"], "a repeated id and a non-object are dropped");
  assert.equal(g.people[1].of, null, "an `of` that points at nobody is cleared");
  assert.equal(g.people[2].rel, "other", "an unknown relation becomes other");
  assert.equal(g.people[2].side, null);
  assert.equal(g.people[2].of, "p1");
  assert.ok(!/evil|https?:/.test(g.people[2].name), g.people[2].name);
  assert.deepEqual(g.events.map(e => e.type + ":" + e.who), ["from:p1", "married:p2", "moved:p1"], "an event for nobody, or of an unknown type, is dropped");
  assert.equal(g.events[1].year, null, "a year that is not a number is null");
  assert.equal(g.events[2].with, null, "nobody is with themselves");
  assert.equal(groundFacts(null), null);
  assert.equal(groundFacts({ people: [] }), null);
  assert.equal(groundFacts({ people: "no" }), null);
});

test("the Worker sends the fenced story to Haiku and answers with the checked facts", async () => {
  const r = rig({ people: [{ id: "s", name: null, rel: "self" }, { id: "p1", name: "Ivan", rel: "father" }], events: [{ who: "p1", type: "born", place: "Senj", year: 1950 }] });
  const res = await r.call({ text: "My father Ivan was born in Senj in 1950." });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.kind, "facts");
  assert.equal(j.result.people[1].name, "Ivan");
  assert.equal(j.result.events[0].place, "Senj");
  const sent = JSON.parse(r.claudeCalls()[0].init.body);
  assert.match(sent.messages[0].content, /<story_text>\nMy father Ivan was born in Senj in 1950\.\n<\/story_text>/);
  assert.match(sent.system, /FACTS|facts/);
});

test("an answer that is not JSON comes back unparsed, and a missing story is a 400", async () => {
  const r = rig("I could not do that.");
  const j = await (await r.call({ text: "My father Ivan was born in Senj." })).json();
  assert.equal(j.result.unparsed, true);
  assert.equal((await r.call({ text: "" })).status, 400);
});
