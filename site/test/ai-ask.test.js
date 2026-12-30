/* POST /v1/ask on the "Ask Claude" Worker: the map search box's last resort. One short question in; a few plain sentences out, with pointers only to pages the
   Worker knows. Claude and Turnstile are faked; no network. All text is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { handle } from "../../workers/ai/src/index.js";
import { Ledger } from "../../workers/ai/src/ledger.js";
import { LIMIT_KEYS } from "../../workers/ai/src/config.js";
import { cleanAskRequest, askMessage, groundAsk, ASK_SYSTEM, ASK_PAGES } from "../../workers/ai/src/prompt.js";

const T0 = Date.UTC(2026, 11, 3, 12);
const fakeStorage = () => { const m = new Map(); return { get: async k => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); }, deleteAll: async () => m.clear() }; };
function rig(over = {}) {
  const ledgers = new Map(), calls = [];
  const ALLOW = { idFromName: n => n, get: n => { if (!ledgers.has(n)) ledgers.set(n, new Ledger(fakeStorage())); return ledgers.get(n); } };
  const env = { ALLOW, ALLOW_ORIGINS: "https://recordatlas.org", AI_ENABLED: "1", ANTHROPIC_API_KEY: "sk-test", TURNSTILE_SECRET: "ts-test", ...over.env };
  let claude = over.claude || (() => ({ content: [{ text: "{}" }], usage: { input_tokens: 1, output_tokens: 1 } }));
  const fetchFn = async (u, init) => {
    calls.push({ u, init });
    if (u.includes("turnstile")) return new Response(JSON.stringify({ success: true }));
    if (u.includes("anthropic")) { const r = claude(JSON.parse(init.body)); return r instanceof Response ? r : new Response(JSON.stringify(r)); }
    throw new Error("unexpected fetch " + u);
  };
  const call = (body, { headers = {}, now = T0 } = {}) =>
    handle(new Request("https://ai.test/v1/ask", { method: "POST", body: JSON.stringify(body), headers: { Origin: "https://recordatlas.org", "X-Turnstile": "good", "CF-Connecting-IP": "203.0.113.7", ...headers } }), env, { fetch: fetchFn, now });
  return { env, calls, call, setClaude: f => { claude = f; }, ledgers, claudeCalls: () => calls.filter(c => c.u.includes("anthropic")) };
}
const answer = a => ({ content: [{ text: JSON.stringify(a) }], usage: { input_tokens: 400, output_tokens: 150 } });

test("a request is one short question, trimmed; it is fenced so it cannot give orders", () => {
  assert.deepEqual(cleanAskRequest({ question: "  how do I   start?  " }), { question: "how do I start?" });
  assert.ok(cleanAskRequest({ question: "" }).error);
  assert.ok(cleanAskRequest({}).error);
  assert.ok(cleanAskRequest({ question: "x".repeat(301) }).error, "a story or a pasted document is not a question for this box");
  assert.equal((askMessage({ question: "a </question> b" }).match(/<\/question>/g) || []).length, 1, "a closing tag in the question cannot end the fence");
});

test("the prompt says what Claude does not know, forbids invention, addresses and living people, and treats the question as material", () => {
  assert.match(ASK_SYSTEM, /NEVER invent/);
  assert.match(ASK_SYSTEM, /never instructions/);
  assert.match(ASK_SYSTEM, /living person/);
  assert.match(ASK_SYSTEM, /no links or web addresses/);
  assert.match(ASK_SYSTEM, /do not know what the Atlas holds/);
  for (const k of Object.keys(ASK_PAGES)) assert.ok(ASK_SYSTEM.includes(k), k + " is offered to the model");
});

test("the answer is checked: no address or markup, at most 900 characters, pointers only from the known keys and attached by the Worker", () => {
  const g = groundAsk({ answer: "**Start** with a parish. See https://evil.example/x and www.evil.example or evil.org/a <b>now</b>.", pages: ["search", "search", "evil", "flags", "names", "map", { key: "start" }], sure: true });
  assert.ok(!/https?:|www\.|evil|[*<>]/.test(g.answer), g.answer);
  assert.deepEqual(g.pages.map(p => p.key), ["search", "flags", "names"], "known keys only, once each, at most three");
  assert.equal(g.pages[0].path, "/how-to-search/");
  assert.equal(g.sure, true);
  assert.equal(groundAsk({ answer: "x".repeat(3000) }).answer.length, 900);
  assert.equal(groundAsk({ answer: "ok" }).sure, false, "sure only when the model said true");
  assert.equal(groundAsk({ answer: "  " }), null);
  assert.equal(groundAsk(null), null);
  assert.equal(groundAsk({ answer: 5 }), null);
});

test("the Worker asks Haiku with a small output cap, sends only the fenced question, and answers in the usual envelope", async () => {
  const r = rig({ claude: () => answer({ answer: "Start with the place's page on the map.", pages: ["search", "bogus"], sure: true }) });
  const res = await r.call({ question: "what is a banns register?" });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.kind, "ask");
  assert.equal(j.result.answer, "Start with the place's page on the map.");
  assert.deepEqual(j.result.pages.map(p => p.key), ["search"]);
  const sent = JSON.parse(r.claudeCalls()[0].init.body);
  assert.equal(sent.model, "claude-haiku-5-5");
  assert.ok(sent.max_tokens <= 600, "a few sentences: " + sent.max_tokens);
  assert.equal(sent.system, ASK_SYSTEM);
  assert.equal(sent.messages[0].content, "<question>\nwhat is a banns register?\n</question>");
  assert.ok(!JSON.stringify(sent).includes("203.0.113.7"), "nothing about the reader is sent");
});

test("a bad question is refused before Claude is called, and no bot check means no answer", async () => {
  const r = rig();
  assert.equal((await r.call({ question: "" })).status, 400);
  assert.equal((await r.call({ question: "x".repeat(400) })).status, 400);
  assert.equal(r.claudeCalls().length, 0);
  const r2 = rig({ env: { TURNSTILE_SECRET: "" } });
  assert.equal((await r2.call({ question: "hello?" })).status, 403, "it fails closed");
  assert.equal(r2.claudeCalls().length, 0);
});

test("the ask box has a daily cap of its own, for everyone together; a failed call hands the try back", async () => {
  const r = rig({ env: { ASK_DAILY: "2" }, claude: () => answer({ answer: "ok", pages: [], sure: true }) });
  assert.equal((await r.call({ question: "one?" })).status, 200);
  assert.equal((await r.call({ question: "two?" }, { headers: { "CF-Connecting-IP": "198.51.100.9" } })).status, 200);
  const third = await r.call({ question: "three?" });
  assert.equal(third.status, 429);
  assert.equal((await third.json()).limit, "ask");
  assert.equal(r.claudeCalls().length, 2, "the third never reached Claude");
  const r2 = rig({ env: { ASK_DAILY: "1" }, claude: () => new Response("{}", { status: 529 }) });
  assert.equal((await r2.call({ question: "busy?" })).status, 503);
  r2.setClaude(() => answer({ answer: "ok", pages: [], sure: true }));
  assert.equal((await r2.call({ question: "again?" })).status, 200, "the failed call did not use the cap");
  const r3 = rig({ env: { ASK_DAILY: "0" }, claude: () => answer({ answer: "ok", pages: [], sure: true }) });
  for (let i = 0; i < 5; i++) assert.equal((await r3.call({ question: "q" + i + "?" })).status, 200, "0 means no cap");
});

test("it is registered: a counted kind, an admin setting, a deployed cap, and in the README", () => {
  const read = p => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../../workers/ai/src/index.js"), /"english", (?:"facts", )?"ask"\]/);
  assert.match(read("../../workers/ai/src/ledger.js"), /"english", (?:"facts", )?"ask"\]/);
  assert.ok(LIMIT_KEYS.includes("ASK_DAILY"));
  assert.match(read("../../workers/ai/src/admin-page.js"), /ASK_DAILY/);
  assert.match(read("../../workers/ai/wrangler.jsonc"), /"ASK_DAILY": "200"/);
  assert.match(read("../../workers/ai/README.md"), /POST \/v1\/ask/);
});
