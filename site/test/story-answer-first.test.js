/* THE STORY PAGE, ANSWER FIRST. The page was fifteen phone screens long with the three first steps buried below the family tree. Now «Start here» sits straight under the words, the chosen
   person and the step card follow, and the family, the voices, the one page and Keep it are one-line native <details> rows that remember, for the session, whether they were open.
   Each person's box carries one short journey line. Every control has a name; the main actions are at least 32 px high on a phone; the skip link and the focus ring stay. Invented families only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, p), "utf8");
const page = read("../src/pages/read.astro"), pg = read("../public/js/story-page.js"), voices = read("../public/js/story-voices.js"), fam = read("../public/js/story-family.js");

test("the roadmap comes straight after the words, then the family; the timeline and the shelves are folded rows below them", () => {
  const order = [...page.matchAll(/<(section|details) class="sp-sec[^"]*" id="(sp-[a-z]+)"/g)].map((m) => m[2]);
  assert.deepEqual(order.slice(0, 4), ["sp-three", "sp-family", "sp-who", "sp-else"]);
  assert.ok(page.indexOf('id="sp-chips"') < page.indexOf('id="sp-three"'), "under the box and its chips");
  assert.match(page, /class="sp-kicker"[^>]*>Start here</);
  assert.match(page, /<details class="sp-sec sp-who sp-fold" id="sp-who" hidden>/, "the timeline, the map and each person are one folded row");
  assert.match(page, /<details class="sp-sec sp-else sp-fold" id="sp-else" hidden>/, "so is everything else");
  assert.match(page, /<section class="sp-sec sp-fam" id="sp-family"/, "the family is a plain section, never a fold");
  const rail = [...page.matchAll(/data-go="(sp-[a-z]+)"/g)].map((m) => m[1]);
  assert.ok(rail.indexOf("sp-three") < rail.indexOf("sp-family") && rail.indexOf("sp-family") < rail.indexOf("sp-who"), "the rail follows the page");
});

test("the voices, the one page and Keep it are native details rows, shut until asked for; the family is NOT one: its tree is drawn, open, the moment two people are named", () => {
  /* David, 23 Dec 2026: «why don't I see a family tree drawn in our story any more?» The family had been folded shut with the rest. It is the one row that is never folded. */
  assert.doesNotMatch(page, /id="sp-fold-family"/, "no fold around the family");
  assert.match(page, /<section class="sp-sec sp-fam" id="sp-family"[^>]*>\s*<h2 id="sp-family-h">/);
  assert.doesNotMatch(page.slice(page.indexOf('id="sp-family"'), page.indexOf('id="sp-tree"')), /<details/, "nothing shut between the heading and the tree");
  assert.match(page, /<details class="sp-fold" id="sp-fold-keep" data-fold="keep">/);
  assert.match(voices, /foldRow\("voices", "Where the voices differ, and your page to keep"/);
  assert.match(voices, /foldRow\("onepage", "One page of this family, to view or send"/);
  assert.match(voices, /View as a web page/); assert.match(voices, /Download as PDF/); assert.match(voices, /Download the page \(\.html\)/);
  assert.match(page, /Save the story only/); assert.match(page, /Send everything as a file/); assert.match(page, /Add this family to your research/);
});

test("a folded row remembers whether it was open, for this session only", () => {
  const eng = read("../public/js/story-engine.js");
  assert.match(eng, /sessionStorage\.setItem\(FOLD_KEY/);
  assert.doesNotMatch(eng, /localStorage\.setItem\(FOLD_KEY/);
  assert.match(pg, /querySelectorAll\("details\.sp-fold\[data-fold\]"\)/, "the page's own rows are wired at start");
  assert.match(voices, /root\.raStory\.fold\(d, key\)/, "so are the rows the voices panel draws");
});

test("a jump to a person or a place inside a folded row opens the row first", () => {
  assert.match(pg, /closest\("details:not\(\[open\]\)"\)[\s\S]{0,200}dd\.open = true/);
  assert.ok(pg.indexOf("dd.open = true") < pg.indexOf("F.reveal(t)"), "opened before the page moves");
});

test("each person gets one journey line: from, to, born, died, in the person's own words", async () => {
  const { g } = await h.read("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982.");
  const self = g.people.filter((p) => !p.empty && (p.events || []).length)[0];
  const rs = ((g.facts.kin || [])[0] || {}).stops || [];
  const line = h.F.personLine(self, rs.filter((x) => x.info));
  assert.match(line, /^From Ireland to Brisbane/);
  assert.match(line, /born 1901/);
  assert.match(line, /died 1982/);
  assert.doesNotMatch(line, /arriving/);
  assert.equal(h.F.personLine({ empty: true, events: [] }, []), "", "a person the story does not give has no line");
  const d = h.F.personLine({ events: [{ type: "born", year: 1920, place: "Glasgow" }, { type: "died", year: 1990, place: "Perth" }] }, []);
  assert.equal(d, "Born 1920 in Glasgow · died 1990 in Perth");
  assert.match(fam, /sp-fam-journey/);
});

test("the main actions are 32 px or more on a phone, every control is named, the skip link and focus ring stay", () => {
  assert.match(page, /@media \(max-width: 640px\) \{\s*\.sp \.sp-ghost[^}]*min-height: 36px/);
  assert.match(page, /\.sp-fold-s \{ min-height: 48px; \}/);
  assert.match(page, /\.sp a:focus-visible[^{]*\{ outline: 3px solid/);
  assert.match(read("../src/layouts/Base.astro"), /<a class="skip" href="#main"/, "the skip link is the layout's, untouched");
  for (const m of page.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
    if (/type="(hidden|file)"/.test(m[0])) continue;
    const id = (m[0].match(/\sid="([^"]+)"/) || [])[1];
    assert.ok(/aria-label|aria-labelledby|title=/.test(m[0]) || (id && new RegExp(`for="${id}"`).test(page)) || /<label[^>]*>[^<]*(?:<span[^>]*>[^<]*<\/span>)?\s*$/.test(page.slice(Math.max(0, page.indexOf(m[0]) - 200), page.indexOf(m[0]))), "unnamed control: " + m[0].slice(0, 90));
  }
});
