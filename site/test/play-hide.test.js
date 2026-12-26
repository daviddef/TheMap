/* PLAY CLEARS THE MAP (David, 26 Dec 2026: «when pushing play all should hide until stopped»): the story's Play fades the panels, the places pane, the shelf and the
   map's buttons, and keeps the bar with Pause; Pause, the end of the journey and Esc bring them back. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), read = (f) => fs.readFileSync(path.join(here, f), "utf8");

test("Play adds fd2-playing to the page, and every way of stopping takes it off", () => {
  const e = read("../public/js/story-engine.js");
  assert.match(e, /E\.play\.textContent = "❚❚ Pause";[\s\S]{0,400}document\.body\.classList\.add\("fd2-playing"\)/);
  assert.match(e, /stopPlay = function \(\) \{[^}]*document\.body\.classList\.remove\("fd2-playing"\)/, "Pause, the last year and a new story all go through stopPlay");
  assert.match(e, /e\.key === "Escape" && document\.body\.classList\.contains\("fd2-playing"\)/);
  assert.match(e, /function clear\(\) \{ if \(stopPlay\) stopPlay\(\)/, "clearing a story stops it, so the page is never left hidden");
});

test("while playing, the panels, the places pane, the shelf and the map buttons are hidden, and the bar with Pause is not", () => {
  const c = read("../public/front-door-v2.css"), i = c.indexOf("body.fd2-playing .fd2-stage .ra-bar"), blk = c.slice(i, c.indexOf("}", i));
  for (const s of [".ra-bar", "#ra-check", "#ra-shelf", "#ra-count", ".leaflet-top", ".leaflet-right"]) assert.ok(blk.includes("body.fd2-playing .fd2-stage " + (s.startsWith(".leaflet") ? ".leaflet-control-container " : "") + s), s);
  assert.match(blk, /opacity: 0; visibility: hidden; pointer-events: none/);
  assert.ok(!/#ra-journey|\.sd-journey/.test(blk), "the bar with Pause stays");
  assert.match(c, /\.fd2-stage \.ra-bar[^{]*\{ transition: opacity/, "faded, so nothing jumps when it comes back");
});
