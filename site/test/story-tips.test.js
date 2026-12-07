/* Hover text on every button of the Read page (David: «MAKE SURE WE HAVE HOVER TEXT OVER THE BUTTONS»), the save icon and the way to the saved stories at the top. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const page = fs.readFileSync(path.join(here, "../src/pages/read.astro"), "utf8");
const js = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");

test("every button in the story panel carries hover text (a title), and the icon-only ones also a visible label", () => {
  const panel = page.slice(page.indexOf('<section id="tool-story"'), page.indexOf('<section id="tool-read"'));
  const bare = [];
  for (const m of panel.matchAll(/<button\b[^>]*>/g)) if (!/\btitle="[^"]{12,}"/.test(m[0])) bare.push(m[0].slice(0, 90));
  assert.deepEqual(bare, [], "buttons with no title");
  for (const m of panel.matchAll(/<(?:button|a)\b[^>]*class="[^"]*sp-icon[^"]*"[^>]*>[\s\S]*?<\/(?:button|a)>/g)) assert.match(m[0], /class="sp-lbl"/, "an icon button says in words what it is: " + m[0].slice(0, 60));
  for (const t of ["sp-tab-books", "sp-tab-web", "sp-tab-archives", "sp-tab-names", "sp-tab-times", "sp-tab-plan"]) assert.match(panel, new RegExp('id="' + t + '" aria-controls="sp-[a-z]+" title="'));
});

test("the Save icon and the way to My stories are at the top, with the count of saved stories", () => {
  assert.match(page, /id="sp-headtools"[\s\S]*id="sp-save-top"[\s\S]*id="sp-saved" href=\{u\("\/my-research\/#story"\)\}/);
  assert.ok(page.indexOf('id="sp-headtools"') < page.indexOf('id="sp-title"'), "above the title");
  const p = js("story-page.js");
  assert.match(p, /\$\("sp-save-top"\)\.hidden = !t\.trim\(\) && !files\.length/, "shown once there is something to save");
  assert.match(p, /\$\("sp-save-top"\)\.addEventListener\("click"[\s\S]*save\(false\)/);
  assert.match(p, /window\.raStories\.list\(\)\.length/);
});

test("story-tips.js shows the title as a bubble on hover, focus and press-and-hold, as text only, and is loaded by the page", () => {
  const t = js("story-tips.js");
  assert.match(page, /story-tips\.js/);
  assert.match(t, /pointerover/); assert.match(t, /focusin/); assert.match(t, /pointerdown/);
  assert.match(t, /tip\.textContent = t/); assert.equal(/innerHTML|insertAdjacentHTML/.test(t), false);
  assert.match(t, /if \(held\) \{ held = false; e\.preventDefault\(\)/, "the release after a hold does not press the button");
});
