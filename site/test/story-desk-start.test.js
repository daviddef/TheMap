/* WHERE TO START when the Atlas holds no book for the place: the desk names the country's own sources that hold what a family search needs first
   (civil registration, the censuses, parish registers), not a source about a war. Invented family. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const T = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/story-todo.js"), "utf8"))(m); return m.exports; })();
const DEPS = { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] };

async function desk(text) {
  const { g } = await h.read(text);
  const plan = T.build(g, DEPS), d = (plan.sections || []).filter((s) => s.key === "desk")[0];
  return { plan, items: d ? d.items : [] };
}

test("born in Ireland in 1901: civil registration and the censuses come first, and the first stop is marked", async () => {
  const { items } = await desk("My grandfather was from Ireland, born in 1901. He married my grandmother in 1935. They had 3 children, john, Susan and my mother Mary. They migrated to Brisbane Australia in 1948. He died of lung cancer in 1982.");
  const titles = items.map((i) => i.title);
  assert.ok(titles.indexOf("IrishGenealogy.ie") > -1 && titles.indexOf("IrishGenealogy.ie") < 4, JSON.stringify(titles));
  assert.ok(titles.some((t) => /Census of Ireland 1901|National Archives of Ireland/.test(t)), JSON.stringify(titles));
  assert.ok(!titles.some((t) => /Bureau of Military History/.test(t)), "a story with no war in it is not sent to a war archive");
  assert.equal(items.find((i) => i.title === "IrishGenealogy.ie").tag, "first stop");
  assert.ok(/civil registration/i.test(items.find((i) => i.title === "IrishGenealogy.ie").why), "it says what the source holds, in its own words");
});

test("the district-and-court-seats line is not offered for a country where kotar, Bezirk and contea cannot apply", async () => {
  const { plan } = await desk("My grandfather was from Ireland, born in 1901. He died in 1982.");
  const near = (plan.sections || []).filter((s) => s.key === "near")[0];
  assert.ok(!near || !near.items.some((i) => /district and court seats/.test(i.title)));
});
