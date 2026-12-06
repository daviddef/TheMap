/* "I engaged someone to look up my family history in Croatia ... Is this in German? ... He was from Stupovaca." It once drew the grandfather from Look
   (a village in the Netherlands) and put "German" on the Isle of Man: the verb "look" and the name of a language are words of the question, not places. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const A = (() => { const m = { exports: {} }; new Function("module", src("atlas-summary.js"))(m); return m.exports; })();
const F = (() => { const m = { exports: {}, deps: { summary: A } }; new Function("module", src("story-engine.js"))(m); return m.exports; })();

const rows = [
  { i: "look-nl", n: "Look", cc: "NL", c: 2, x: 5.9, y: 51.4 },
  { i: "german-im", n: "German (area)", cc: "IM", c: 1, x: -4.6, y: 54.2 },
  { i: "stupovaca", n: "Stupovača", cc: "HR", c: 1, x: 16.5, y: 45.2 },
  { i: "croatia", n: "Croatia", cc: "HR", c: 0, a: 1, x: 15.5, y: 45.1 },
];
const countries = { HR: "Croatia", NL: "Netherlands", IM: "Isle of Man" };
const ctx = { map: A.buildMap(rows), given: A.buildGiven([{ canon: "Peter", id: "peter", langs: { english: [{ form: "Peter", status: "same" }] } }]), skip: {}, countries };
const ASK = "This was sent to me from someone I engaged to look up my family history in Croatia. I am not sure what this document is. My grandfather Peter Radojcic is listed here. Is this in German? Does anyone know what this is? He was from Stupovaca.";

test("a question about a document is not read as a journey through Look and the Isle of Man", () => {
  const p = F.parseStory(ASK, ctx);
  const ids = (p.stops || []).map((s) => s.row.i);
  assert.ok(ids.indexOf("look-nl") < 0, "the verb look is not the village of Look");
  assert.ok(ids.indexOf("german-im") < 0, "German is a language, not the Isle of Man");
  assert.ok(ids.indexOf("stupovaca") > -1, "Stupovaca, the place he was from, is kept");
});

test("a place really called Look, written with a capital after 'from', is still a place", () => {
  const p = F.parseStory("My grandfather Peter Radojcic came from Look in 1890.", ctx);
  assert.ok((p.stops || []).some((s) => s.row.i === "look-nl"), "Look after from, with a capital, stays");
});
