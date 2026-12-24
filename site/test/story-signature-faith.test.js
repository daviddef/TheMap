/* A STORY EDITED ONLY IN ITS FAITH WORDS MUST BE READ AGAIN.
   story-page.js skips a run when `signature(parsed)` equals the last one. The signature left out `parsed.faith`, so typing «We are Lutheran.» after a finished
   sentence (or changing Lutheran to Catholic) changed nothing the page compared: the plan kept the old faith note, or never showed the new one, until some other word moved.
   The faith is now the first thing in the signature. Everything here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = fs.readFileSync(path.join(SITE, "public/js/story-page.js"), "utf8");

test("the plan's change check includes the faith the story tells", () => {
  const at = src.indexOf("function signature(p)");
  assert.ok(at > 0, "signature() is still there");
  const body = src.slice(at, src.indexOf("\n  }\n", at));
  assert.match(body, /p\.faith/, "a change of faith alone must change the signature");
});

test("the signature is built from the parsed story, so the faith the engine reads is the one compared", () => {
  const F = { exports: {} };
  new Function("module", fs.readFileSync(path.join(SITE, "public/js/story-engine.js"), "utf8"))(Object.assign(F, { deps: { summary: {} } }));
  const a = F.exports.faithOf("My grandmother Wilhelmina was born in Zadar in 1900. We are Lutheran.");
  const b = F.exports.faithOf("My grandmother Wilhelmina was born in Zadar in 1900. We are Catholic.");
  const c = F.exports.faithOf("My grandmother Wilhelmina was born in Zadar in 1900.");
  assert.equal(a, "protestant");
  assert.equal(b, "", "a Catholic told alone returns no class, the chip stays");
  assert.equal(c, "");
  assert.notEqual(JSON.stringify([a]), JSON.stringify([c]));
});
