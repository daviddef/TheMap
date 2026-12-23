/* «He served in the Royal Navy» is a body of people, not a place the Atlas failed to find. A live check of the unknown-place note (#538) showed the status line saying
   «I did not recognise “Royal” and “Navy” as a place» for an invented story about a sailor. A place that really is unknown must still be said. Invented stories only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js", f), "utf8"))(m); return m.exports; };
const Check = load("story-check.js"), Kin = load("story-kin.js");

async function note(text) {
  const isG = (w) => !!h.ctx.given[h.A.fold(w)];
  const rw = Kin.rewrite(text, isG, () => false), t = rw.changed ? rw.text : text;
  const { p } = await h.read(t), d = h.ctx, cn = {};
  Object.keys(d.countries || {}).forEach((k) => { cn[h.A.fold(d.countries[k])] = 1; });
  const r = Check.check(t, p, { countries: d.countries, isPlace: (k) => !!(d.map && d.map[k] && d.map[k].length) || !!cn[k], isGiven: (k) => !!(d.given && d.given[k]) });
  return h.F.unplacedNote(t, r);
}

test("a navy, an army or a church named after «in the» is not an unrecognised place", async () => {
  assert.equal(await note("My father served in the Royal Navy in the Second World War. He was born in Glasgow in 1920 and died in Perth in 1990."), "");
  assert.equal(await note("My grandfather joined the Union Army in 1862. He was born in Boston in 1840."), "");
  assert.equal(await note("My great-grandmother sang in the Methodist Church in Hobart. She was born in Hobart in 1890."), "");
});

test("a place that really is unknown is still said", async () => {
  assert.match(await note("My grandfather was born in Xyzzyville in 1900 and died in Boston."), /Xyzzyville/);
  assert.match(await note("My father served in the Royal Navy and was born in Zorblatt in 1920."), /Zorblatt/);
});
