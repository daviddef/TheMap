/* THE ROADMAP SAYS WHOSE (David, 26 Dec 2026: «when we see things like "the marriage" tell me of who in the title?»), AND SHOWS WHERE ELSE TO LOOK, GROUPED AND CLOSED.
   Every step title that names an event names whose it is: the teller («Your»), a person the story names («Ljubo’s»), a relation («Your grandfather’s»), a couple («The marriage of Ivan and Cheryl»),
   and only when nothing is known «His» / «Her» / «Their». Every step also carries `more`: the sources and volumes the Atlas holds beyond the first stop, each in one of four groups
   (country, region, place, other), each a real link, none repeating the first stop. Every person here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", SRC(f))(m); return m.exports; };
const Kin = load("story-kin.js"), Todo = load("story-todo.js");
const PV = JSON.parse(fs.readFileSync(path.join(here, "../public/providers.json"), "utf8"));
const provById = Object.fromEntries((PV.providers || PV).map((p) => [p.id, p]));
const DEPS = { base: "/", spansOf: h.F.spansOf, archives: [], cemeteries: null, mort: null, pickVolumes: h.A.pickVolumes, serves: h.A.serves, provById };
const LINK = /^(https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[\/?#]\S*)?|\/\S*)$/i;
const GROUPS = ["country", "region", "place", "ground", "trees", "ask", "other"];

async function walk(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { g } = await h.read(t);
  const plan = Todo.build(g, { ...DEPS, text });
  return plan.roadmap ? plan.roadmap.steps : [];
}
const BARE = /^(?:The (?:marriage|birth|death|baptism|arrival)|(?:His|Her|Their) (?:marriage|birth|death|arrival))\b(?! of| to)/;

test("«I was born in 1960 in Senj, Croatia.»: the teller's steps say «Your»", async () => {
  const steps = await walk("I was born in 1960 in Senj, Croatia.");
  const whats = steps.map((s) => s.what);
  assert.ok(whats.some((w) => /^Your birth/.test(w)), whats.join(" / "));
  assert.ok(whats.every((w) => !BARE.test(w)), "no step title is bare: " + whats.join(" / "));
});

/* KNOWN, NOT FIXED HERE (it belongs to the story-reading task): when a story adds «we moved to Brisbane», the teller's own born year is lost and the plan is built on the spouse (Cheryl), so the titles stay «Their …». */

test("a named grandfather: «Ljubo’s birth», «Ljubo’s arrival»; never «His birth»", async () => {
  const steps = await walk("My grandfather Ljubo was born in 1901 in Senj, Croatia. He died in 1975 in Johannesburg.");
  const whats = steps.map((s) => s.what);
  assert.ok(whats.some((w) => /^Ljubo\u2019s birth/.test(w)), whats.join(" / "));
  assert.ok(whats.some((w) => /^Ljubo\u2019s death/.test(w)), whats.join(" / "));
  assert.ok(whats.every((w) => !BARE.test(w)), whats.join(" / "));
});

test("a couple's marriage names both: «The marriage of Ivan and Cheryl»", async () => {
  const steps = await walk("Ivan Kovac was born in 1950 in Pula, Croatia. He married Cheryl in 1978. They moved to Brisbane in 2006.");
  const m = steps.filter((s) => s.kind === "m").map((s) => s.what);
  assert.ok(m.length >= 1 && m.every((w) => /^The marriage of Ivan and Cheryl/.test(w)), m.join(" / "));
});

test("every roadmap step in a range of stories names whose it is", async () => {
  for (const story of [
    "My father Josip was born in 1930 in Pazin, Croatia. He died in 1999 in Sydney.",
    "My grandmother Rosa was born in 1920 in Udine, Italy. She married in 1945.",
    "I was born in 1975 in Cork, Ireland. My mother Mary was born in 1950 in Dublin.",
    "Anna Horvat was born in 1890 in Zagreb. She died in 1960 in Vienna.",
  ]) {
    const steps = await walk(story);
    assert.ok(steps.length, story);
    for (const s of steps) assert.ok(!BARE.test(s.what), `${story} => bare title «${s.what}»`);
  }
});

test("every step's «more» is grouped, linked, never repeats the first stop, and is only what the data holds", async () => {
  const steps = await walk("My grandfather Ljubo was born in 1901 in Senj, Croatia. He married Hedviga in 1925 in Crikvenica. He died in 1975 in Johannesburg.");
  let total = 0;
  for (const s of steps) {
    const first = new Set(s.sources.map((x) => x.href)), seen = new Set();
    assert.ok(Array.isArray(s.more), s.what + ": has a more list");
    for (const x of s.more) {
      total++;
      assert.ok(GROUPS.includes(x.group), `${s.what}: group «${x.group}»`);
      assert.match(x.href, LINK, `${s.what}: ${x.t}`);
      assert.ok(!first.has(x.href), `${s.what}: ${x.t} repeats the first stop`);
      assert.ok(!seen.has(x.href), `${s.what}: ${x.t} listed twice`);
      seen.add(x.href);
      assert.ok(x.t && x.t.length > 2, s.what + ": a name for each link");
    }
    const per = {}; for (const x of s.more) per[x.group] = (per[x.group] || 0) + 1;
    for (const g of GROUPS) assert.ok((per[g] || 0) <= 5, `${s.what}: at most 5 in ${g}`);
  }
  assert.ok(total > 0, "the Atlas holds more than one place to look for Senj and Johannesburg");
});

test("a regional archive is only «for the region» when it is near the place", async () => {
  const steps = await walk("My grandfather Ljubo was born in 1901 in Senj, Croatia.");
  const born = steps.filter((s) => s.kind === "b")[0];
  assert.ok(born, "a birth step");
  const far = born.more.filter((x) => /Vojvodina|Slavonskom Brodu/i.test(x.t));
  assert.deepEqual(far.map((x) => x.t), [], "a far archive is not listed for Senj: " + far.map((x) => x.t).join(", "));
});

test("the page draws the fold closed, with headings only for groups that have something", () => {
  const src = SRC("story-family.js");
  assert.match(src, /el\("details", null, "sp-rm-more"\)/, "a details element");
  assert.doesNotMatch(src, /sp-rm-more[^;]*\.open\s*=\s*true/, "closed by default");
  assert.match(src, /For the country/); assert.match(src, /For the region or district/); assert.match(src, /For the place/);
  assert.match(src, /if \(!items\.length\) return;/, "an empty group prints no heading");
});
