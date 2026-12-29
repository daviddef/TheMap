/* Roadmap 1.9 (28 Dec 2026): content text is never under 12px. Measured in a browser, 56% of the country page's text and 44% of a place page's was under 12px,
 * almost all of it these few classes (a source's «what», a year, a «who», an evidence note). They are pinned here so a later edit cannot shrink them again.
 * Uppercase labels and chips are a different thing and are not in this list. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const px = (src, sel) => {
  const m = src.match(new RegExp("^\\s*" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{[^}]*?font(?:-size)?:[^;}]*?(\\d+(?:\\.\\d+)?)px", "m"));
  assert.ok(m, "no font size found for " + sel);
  return parseFloat(m[1]);
};

test("the country page's text is at least 12px", () => {
  const s = read("src/pages/country/[cc].astro");
  for (const sel of [".what", ".y"]) assert.ok(px(s, sel) >= 12, sel);
});

test("the place page's years, who-lines and evidence notes are at least 12px", () => {
  const s = read("src/pages/place/[id].astro");
  for (const sel of [".y", ".who", ".enote"]) assert.ok(px(s, sel) >= 12, sel);
});

test("the history page's axis labels and list notes are at least 12px, with no opacity washing out the axis", () => {
  const s = read("src/pages/history.astro");
  const ticks = s.match(/\.hm-ticks \{[^}]*\}/)[0];
  assert.match(ticks, /font-size:\s*\.75rem/);
  assert.doesNotMatch(ticks, /opacity/);
  assert.match(s, /\.hm-hud \.hm-list li small \{ font-size:\.78rem; \}/);
});

/* Roadmap 1.10: the sources page drew its whole list into an empty block, so the credits and everything below jumped (layout shift 0.11). */
test("the sources list reserves its space while it is empty", () => {
  assert.match(read("src/pages/providers.astro"), /#pv-kinds:empty \{ min-height: 100vh; \}/);
});

test("on a touch screen every list link and list button is at least 40px tall (roadmap 1.9); a mouse keeps its density", () => {
  const css = read("public/styles.css");
  const i = css.indexOf("@media (pointer: coarse) {\n  .foot-links a");
  assert.ok(i > 0, "the coarse-pointer block is in styles.css");
  const block = css.slice(i, css.indexOf("\n}\n", i) + 3);
  assert.match(block, /min-height: 40px/);
  for (const sel of [".k-pill", ".pv-site", ".k-table td > a", ".src-open", ".vm-open", ".cchead", ".pn-place", ".vols > li > a", ".famforms a", ".dt-shape > summary"])
    assert.ok(block.includes(sel), sel + " is covered");
  assert.ok(!/@media \(pointer: coarse\)[\s\S]*?max-width/.test(block), "it depends on the pointer, not the width");
});

test("/my-research/ is not drawn until its scripts have stopped building it, and is shown anyway if one fails or there is no script (roadmap 1.10)", () => {
  const page = read("src/pages/my-research.astro"), css = read("public/styles.css");
  assert.match(page, /<div class="mr-full mr-pending">/);
  assert.match(page, /<noscript><style>\.mr-pending \{ content-visibility: visible !important; \}<\/style><\/noscript>/, "no script: shown");
  assert.match(page, /setTimeout\(function \(\) \{ var m = document\.querySelector\("\.mr-pending"\);[^}]*\}, 3000\)/, "a timer shows it whatever happens");
  assert.match(page, /new MutationObserver[\s\S]*setTimeout\(done, 500\)/, "or half a second after the last change");
  assert.match(css, /\.mr-pending \{ content-visibility: hidden; contain-intrinsic-size: 1px 100vh; \}/);
});

test("the + on a volume stays a circle on a touch screen: its hit area grows, its height does not (it was stretched into an oval)", () => {
  const css = read("public/styles.css");
  const block = css.slice(css.indexOf("@media (pointer: coarse) {\n  .foot-links a"));
  assert.match(block, /\.vm-open:not\(\.vm-pill\)/, "the pill is not given a min-height");
  assert.match(block, /\.vm-pill::after \{ content: ""; position: absolute; inset: -8px; \}/);
});
