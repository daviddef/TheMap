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
  const call = src.slice(src.indexOf("function call(path, body)"), src.indexOf("function netError"));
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
