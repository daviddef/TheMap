/* The roadmap goes back as far as the story tells: the parents' marriage in the year the story gives, then the grandparents' move and marriage. Invented people. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const T = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/story-todo.js"), "utf8"))(m); return m.exports; })();
const steps = async (text) => {
  const { g } = await h.read(text);
  const plan = T.build(g, { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] });
  return (plan && plan.roadmap && plan.roadmap.steps) || [];
};
const SENTENCES = "My grandfather is Anton. My grandfather Anton came from Karlovac. My grandfather Anton married in Senj in 1923. My grandmother married in Senj in 1923. My grandfather Anton moved to Botswana in 1955. My grandmother moved to Botswana in 1955. My father is Pero. My mother is Dana. My father Pero married in 1979. My mother Dana married in 1979. I was born in 1979. I moved to Brisbane in 2006.";

test("the parents' marriage is the year the story tells, not a guess round the teller's birth", async () => {
  const s = await steps(SENTENCES), p = s.find((x) => /parents’ marriage/.test(x.what));
  assert.ok(p, "a parents' marriage step: " + s.map((x) => x.what));
  assert.equal(p.yearText, "1979");
  assert.ok(!/about/.test(p.yearText));
});

test("the grandparents' marriage and move are steps, in the order a researcher works back: parents, then their move, then their marriage", async () => {
  const s = await steps(SENTENCES), t = s.map((x) => x.what);
  const i = (re) => t.findIndex((x) => re.test(x));
  assert.ok(i(/grandparents’ marriage/) > -1, t.join(" | "));
  assert.ok(i(/grandparents’ move to Botswana/) > -1, t.join(" | "));
  assert.ok(i(/parents’ marriage/) < i(/grandparents’ move/) && i(/grandparents’ move/) < i(/grandparents’ marriage/), t.join(" | "));
  const gm = s.find((x) => /grandparents’ marriage/.test(x.what));
  assert.equal(gm.yearText, "1923");
  assert.match(gm.place || "", /Senj/, "placed where the story says: " + gm.place);
});

test("a story that tells no grandparents' marriage gets no such step", async () => {
  const s = await steps("My father is Pero. My mother is Dana. My father Pero married in 1979. I was born in 1979. I moved to Brisbane in 2006.");
  assert.ok(!s.some((x) => /grandparents/.test(x.what)), s.map((x) => x.what).join(" | "));
});
