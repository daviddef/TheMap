/* A grandparent who left for another country is looked for there at death, not in the parish they were born in. Invented people. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const T = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/story-todo.js"), "utf8"))(m); return m.exports; })();

const TEXT = "My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982.";

function deathSteps(plan) {
  const out = [];
  (function walk(o, seen) {
    if (!o || typeof o !== "object" || seen.has(o)) return; seen.add(o);
    if (Array.isArray(o.steps)) o.steps.forEach((s) => { if (s && /^Death or burial/.test(s.title || "")) out.push(s); });
    for (const k in o) walk(o[k], seen);
  })(plan, new Set());
  return out;
}

test("the grandfather who left for Brisbane is looked for at death in Brisbane, not in Ireland", async () => {
  const { g } = await h.read(TEXT);
  const plan = T.build(g, { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] });
  assert.ok(plan, "a plan");
  const d = deathSteps(plan).filter((s) => s.ev && s.ev.w && s.ev.w[0] === 1982);
  assert.ok(d.length, "a death step for 1982");
  assert.ok(d.every((s) => /Brisbane/.test(s.ev.place || (s.ev.info && s.ev.info.name) || "")), "placed in Brisbane: " + JSON.stringify(d.map((s) => s.ev.place || (s.ev.info && s.ev.info.name))));
});
