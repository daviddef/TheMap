/* Which of the generator's places does the Atlas (and the reader) resolve alone? Prints the ones that fail, so they can be removed from places.mjs: a failure here is the data's, not the reader's story-reading. Run: node test/story-fuzz/calibrate.mjs */
import * as h from "../plan/harness.mjs";
import { PLACES, HAMLETS, DECOYS, accepted } from "./places.mjs";
const fold = h.A.fold;
const cardsOf = (g) => [].concat((g.facts.route || []).map((x) => x.info), ...(g.facts.kin || []).map((k) => (k.stops || []).map((s) => s.info)));
let bad = 0;
for (const pl of PLACES) {
  const q = pl.q ? pl.q[0] : null;
  const name = pl.en + (q ? ", " + q : "");
  const { g } = await h.read(`My grandfather was born in ${name} in 1901.`);
  const c = cardsOf(g).filter((x) => accepted(pl).some((n) => fold(x.name).startsWith(fold(n))));
  const ok = c.length && c.some((x) => x.cc === pl.cc);
  if (!ok && pl.ambig) { console.log("AMBIGUOUS, kept as a measured case:", pl.id, name, "->", cardsOf(g).map((x) => x.name + "/" + x.cc).join("|") || "(none)"); continue; }
  if (!ok) { bad++; console.log("FAIL", pl.id, name, "->", cardsOf(g).map((x) => x.name + "/" + x.cc).join("|") || "(none)"); }
}
for (const w of HAMLETS) { const { g } = await h.read(`My grandfather was born in ${w} in 1901.`); const c = cardsOf(g); if (c.length) { bad++; console.log("HAMLET HAS CARD", w, c.map((x) => x.name)); } }
for (const k of Object.keys(DECOYS)) for (const d of DECOYS[k]) { const { g } = await h.read(`My grandfather served in ${d}.`); const c = cardsOf(g); if (c.length) console.log("decoy card (reader's, kept as a measured failure):", d, "->", c.map((x) => x.name + "/" + x.cc).join("|")); }
console.log(bad ? bad + " place(s) fail" : "all places resolve");
