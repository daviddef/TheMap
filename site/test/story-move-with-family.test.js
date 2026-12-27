/* «my grandfather ivan was from senj, he moved to chicago in 1938 with his wife hedviga, and his 3 children, ivan, robert and ada. ivan was my father ...» (the owner, 28 Dec 2026: «why is there
   still only Ivan, and why no volumes/books referenced»). The wife and the children named in the breath of a move came too; the roadmap names who moved together by how they are related to the teller
   (never the teller's mother, who was not there); a grandparent the story sends from a town has a birth step in that town's books; and two people called Ivan are told apart. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parse, F, A, ctx } from "./stress/ctx.mjs";
import { readStory } from "./story-fuzz/score.mjs";

const STORY = "my grandfather ivan was from senj, he moved to chicago in 1938 with his wife hedviga, and his 3 children, ivan, robert and ada. ivan was my father, and i have a brother called anton. my mother is cheryl and my parents married in 1978.";

test("the wife and the father are said to have moved to Chicago in 1938 with the grandfather, and the mother is not", () => {
  const w = {}; new Function("window", fs.readFileSync(new URL("../public/js/story-kin.js", import.meta.url), "utf8"))(w);
  const rw = w.raStoryKin.rewrite(STORY, (x) => !!ctx.given[A.fold(x)], (plain) => !!(F.takesFamily && F.takesFamily(plain, ctx)));
  const p = parse(rw.changed ? rw.text : STORY), by = (role) => (p.people || []).find((x) => x.role === role);
  const at = (x) => (x.events || []).filter((e) => e.type === "lived" && e.year === 1938).map((e) => e.place && e.place.row && e.place.row.n);
  assert.deepEqual(at(by("grandfather")), ["Chicago"]);
  assert.deepEqual(at(by("grandmother")), ["Chicago"]);
  assert.deepEqual(at(by("father")), ["Chicago"], "the father (one of the three children) moved too");
  assert.deepEqual(at(by("mother")), [], "the teller's mother was not there");
});

test("the roadmap: the 1938 arrival names who moved together, the grandfather's birth is a step in Senj, and the two Ivans are told apart", async () => {
  const r = await readStory(STORY, { plan: true }), rm = JSON.parse(r.plan).roadmap, steps = rm.steps;
  const arrival = steps.find((s) => /arrival in the United States/.test(s.what));
  assert.ok(arrival, "an arrival step: " + steps.map((s) => s.what).join(" | "));
  assert.match(arrival.what, /^The family’s arrival/);
  assert.match(arrival.note, /your father Ivan, your grandfather Ivan and your grandmother Hedviga: the story has them moving together/);
  assert.doesNotMatch(arrival.note, /Cheryl/, "the mother did not move with them");
  const born = steps.find((s) => /^Your grandfather Ivan’s birth$/.test(s.what));
  assert.ok(born, "the grandfather's birth is a step: " + steps.map((s) => s.what).join(" | "));
  assert.match(born.place, /^Senj/);
  assert.match(born.note, /adult by 1938/);
  assert.ok(steps.some((s) => /^Your father Ivan’s birth$/.test(s.what)), "the father's birth says which Ivan");
  assert.ok(!steps.some((s) => /^Ivan’s birth$/.test(s.what)), "no step says only «Ivan’s birth»");
});

test("a birth with no year opens the book of the place that covers the years the story's own dates allow", () => {
  const src = fs.readFileSync(new URL("../public/js/story-todo.js", import.meta.url), "utf8");
  assert.match(src, /the years it could fall in \(/, "the book source says the years are a window, not a told year");
  assert.match(src, /anchorY - 85, anchorY - 16/, "an undated birth is looked for in the 85 to 16 years before the earliest told year");
});
