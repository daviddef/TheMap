/* A phone said «Read 0 of 1, then it stopped: Load failed», and then every button failed. «Load failed» is Safari's word for a request that got no answer; the picture
   reader did not renew its one-use bot-check token after such a failure, so the next press had nothing to send. It now renews the token and says what happened. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "../public/js/story-read.js"), "utf8");
const load = () => { const m = { exports: {} }; new Function("module", src)(m); return m.exports; };

test("a request with no answer is explained, with its size and time, and is not the browser's bare «Load failed»", () => {
  const R = load(), e = R.netError(new TypeError("Load failed"), 640 * 1024, 12400);
  assert.match(e.message, /could not reach Claude/); assert.match(e.message, /640 KB sent, 12 s/); assert.match(e.message, /Press the button again/);
  assert.doesNotMatch(e.message, /^Load failed/);
  assert.equal(e.network, true); assert.equal(e.cause.message, "Load failed");
  assert.match(R.netError(new Error("x"), 0, 0).message, /1 KB sent, 0 s/, "never «0 KB»");
});

test("when the request fails, the bot-check token is renewed, so the next press can go", () => {
  const call = src.slice(src.indexOf("function call(path, body"), src.indexOf("function netError"));
  assert.match(call, /throw netError\(e, payload\.length, ms, reached\)/, "the fetch's own rejection is turned into the explained one, after a second try and a small test request");
  assert.match(call, /tries\+\+ === 0 && ms < 10000\) \{ nextToken\(\); return takeToken\(\)\.then\(attempt\)/, "a request that died at once is tried once more with a new token");
  assert.match(call, /function \(e\) \{ nextToken\(\); throw e; \}/, "and the failure path asks Turnstile for a new token");
  assert.match(call, /\.then\(function \(r\) \{\s*nextToken\(\);/, "as the success path does");
});

test("the explained error says whether a small request to the same address got through", () => {
  const R = load();
  assert.match(R.netError(new Error("x"), 420 * 1024, 0, true).message, /420 KB sent, 0 s; tried twice; a small request.*did get through/);
  assert.match(R.netError(new Error("x"), 1024, 0, false).message, /failed too/);
  assert.doesNotMatch(R.netError(new Error("x"), 1024, 0, null).message, /small request/);
});

/* The phone's second message said a small request got through and the 420 KB picture did not. The reader now sends smaller copies (1100 px, then 800 px) until one is answered. */
const net = (R, kb) => R.netError(new TypeError("Load failed"), kb * 1024, 0, true);

test("a dropped full-size picture is retried at 1100 px, then 800 px, and the reading says it came from a smaller copy", async () => {
  const R = load(), steps = [], said = [];
  const j = await R.retrySmaller(net(R, 420), { file: "f", kb: 420, say: (m) => said.push(m),
    shrink: (f, st) => { steps.push(st.edge); return Promise.resolve({ data: "x".repeat(st.edge === 1100 ? 150 * 1024 : 60 * 1024) }); },
    send: (data, quick) => quick === true && data.length < 100 * 1024 ? Promise.resolve({ result: { doc_type: "land register" } }) : Promise.reject(net(R, Math.round(data.length / 1024))) });
  assert.deepEqual(steps, [1100, 800]);
  assert.deepEqual(j.reduced, { edge: 800, kb: 60 });
  assert.equal(said.length, 2); assert.match(said[0], /smaller copy \(1100 px\)/);
});

test("when every smaller copy is dropped too, the error says how small it went", async () => {
  const R = load();
  await assert.rejects(R.retrySmaller(net(R, 420), { file: "f", kb: 420, say() {}, shrink: () => Promise.resolve({ data: "x".repeat(40 * 1024) }), send: () => Promise.reject(net(R, 40)) }),
    /Smaller copies, down to 40 KB, were dropped too/);
});

test("an answer that is an error (not a dropped request) is never retried with a smaller picture", async () => {
  const R = load(); let shrunk = 0;
  await assert.rejects(R.retrySmaller(new Error("Too many tries today."), { file: "f", kb: 420, say() {}, shrink: () => { shrunk++; return Promise.resolve({ data: "x" }); }, send: () => Promise.resolve({}) }), /Too many tries/);
  assert.equal(shrunk, 0);
});

test("the pictures module can make a smaller copy, and the kept copy stays 1600 px at 0.85", () => {
  const P = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/story-pics.js"), "utf8"))(m); return m.exports; })();
  assert.deepEqual(P.dims(4000, 3000), { w: 1600, h: 1200 });
  assert.deepEqual(P.dims(4000, 3000, 800), { w: 800, h: 600 });
  const pics = fs.readFileSync(path.join(here, "../public/js/story-pics.js"), "utf8");
  assert.match(pics, /opts\.q \|\| 0\.85/);
  assert.match(fs.readFileSync(path.join(here, "../public/js/story-read.js"), "utf8"), /pics\.shrink\(f, st\)/);
});

/* The 124 KB copy was dropped too, so the size is not the cause. When every copy is dropped the phone now tests the path itself and the error says what it found. */
test("when every smaller copy is dropped, the error carries the phone's own three checks", async () => {
  const R = load();
  const e = await R.retrySmaller(net(R, 420), { file: "f", kb: 420, say() {}, shrink: () => Promise.resolve({ data: "x".repeat(40 * 1024) }), send: () => Promise.reject(net(R, 40)),
    probe: () => Promise.resolve({ get: true, small: false, big: false }) }).then(() => null, (x) => x);
  assert.match(e.message, /dropped too\. Checks from this phone: a plain request to the address got through; a tiny request with the same headers was cut off; a 150 KB request was cut off\./);
  assert.deepEqual(e.probe, { get: true, small: false, big: false });
});

test("the checks say 'no answer' for a timeout, and a failing probe never hides the real error", async () => {
  const R = load();
  assert.match(R.probeNote({ get: null, small: true, big: false }), /had no answer in 6 s; a tiny request.*got through; a 150 KB request was cut off/);
  const e = await R.retrySmaller(net(R, 420), { file: "f", kb: 420, say() {}, shrink: () => Promise.resolve({ data: "x" }), send: () => Promise.reject(net(R, 1)), probe: () => Promise.reject(new Error("boom")) }).then(() => null, (x) => x);
  assert.match(e.message, /dropped too\.$/);
});

test("the probe sends no bot-check token and posts only to the reading route", () => {
  const p = src.slice(src.indexOf("function probeOne"), src.indexOf("function nextToken"));
  assert.match(p, /"X-Turnstile": "probe"/); assert.doesNotMatch(p, /takeToken|token/); assert.match(p, /\/v1\/document/);
});
