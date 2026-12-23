/* WHAT MOVED BETWEEN TWO RUNS.  node site/test/story-fuzz/run.mjs --compare before.json after.json
   Reads two --json files from run.mjs (same seed and n, or the numbers mean little) and prints every category and every construction that moved by more than 0.3 point, the clusters that
   grew or shrank, and every story that went from clean to not clean (so a fix cannot hide a regression inside an average). Exit code 1 when any story lost its clean state or any category fell. */
import fs from "node:fs";

const MOVE = 0.3;
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const sign = (d) => (d > 0 ? "+" : "") + d.toFixed(1);

export function compareRuns(fa, fb, out = console.log) {
  const a = read(fa), b = read(fb);
  let bad = 0;
  out(`COMPARE  before ${fa}  (${a.stories} stories, overall ${a.overall}, clean ${(100 * a.cleanStories / a.stories).toFixed(1)}%)\n         after  ${fb}  (${b.stories} stories, overall ${b.overall}, clean ${(100 * b.cleanStories / b.stories).toFixed(1)}%)`);
  if (JSON.stringify([a.args.n, a.args.seed, a.args.lang, a.args.noise, a.args.wide || 0]) !== JSON.stringify([b.args.n, b.args.seed, b.args.lang, b.args.noise, b.args.wide || 0])) out(`NOTE  the two runs used different arguments (${JSON.stringify(a.args)} vs ${JSON.stringify(b.args)}): the stories differ, so the comparison is only roughly meaningful`);
  const moved = [];
  const cat = (label, ra, rb) => { for (const k of Object.keys(Object.assign({}, ra, rb))) { const x = ra && ra[k] && ra[k].told ? ra[k].pct : null, y = rb && rb[k] && rb[k].told ? rb[k].pct : null; if (x == null || y == null) { if ((x == null) !== (y == null)) moved.push({ label, k, x, y, d: null }); continue; } if (Math.abs(y - x) > MOVE) moved.push({ label, k, x, y, d: y - x }); } };
  out("\nCATEGORIES that moved by more than " + MOVE + " point");
  cat("all", a.rates, b.rates);
  for (const g of ["byLanguage", "byNoise"]) for (const k of Object.keys(Object.assign({}, a[g], b[g]))) if (a[g] && b[g] && a[g][k] && b[g][k]) cat(g === "byLanguage" ? "lang " + k : "noise " + k, a[g][k].rates, b[g][k].rates);
  if (a.wide && b.wide) cat("new constructions", a.wide.rates, b.wide.rates);
  if (!moved.length) out("  (none)");
  for (const m of moved) { out(`  ${m.label.padEnd(18)} ${m.k.padEnd(20)} ${m.x == null ? "  n/a" : m.x.toFixed(1).padStart(5)} -> ${m.y == null ? "  n/a" : m.y.toFixed(1).padStart(5)}  ${m.d == null ? "(appeared or vanished)" : sign(m.d)}`); if (m.d != null && m.d < 0) bad++; }
  out("\nCONSTRUCTIONS (clean stories / stories with it) that moved by more than " + MOVE + " point");
  const ca = a.byConstruction || {}, cb = b.byConstruction || {}, cm = [];
  for (const t of Object.keys(Object.assign({}, ca, cb)).sort()) { const x = ca[t] ? ca[t].pct : null, y = cb[t] ? cb[t].pct : null; if (x == null || y == null) { cm.push({ t, x, y, d: null }); continue; } if (Math.abs(y - x) > MOVE) cm.push({ t, x, y, d: y - x }); }
  if (!cm.length) out("  (none)");
  for (const m of cm.sort((p, q) => (p.d || 0) - (q.d || 0))) { out(`  ${m.t.padEnd(24)} ${m.x == null ? "  n/a" : m.x.toFixed(1).padStart(5)} -> ${m.y == null ? "  n/a" : m.y.toFixed(1).padStart(5)}  ${m.d == null ? "(new or gone)" : sign(m.d)}${m.d != null && m.d < 0 ? "   REGRESSED" : ""}`); if (m.d != null && m.d < 0) bad++; }
  out("\nSTORIES that went from clean to not clean");
  const la = new Map((a.storyLog || []).map((s) => [s.key, s])), regress = [], fixed = [];
  for (const s of b.storyLog || []) { const o = la.get(s.key); if (!o) continue; if (o.clean && !s.clean) regress.push({ s, o }); else if (!o.clean && s.clean) fixed.push(s); }
  if (!(a.storyLog && b.storyLog)) out("  (a run without a story log: re-run both with this version to compare stories)");
  else if (!regress.length) out("  (none)");
  for (const { s } of regress.slice(0, 25)) out(`  ${s.key}   now fails: ${s.sigs.join("; ")}`);
  if (regress.length > 25) out(`  ... and ${regress.length - 25} more`);
  bad += regress.length;
  out(`\nSTORIES that went from not clean to clean: ${fixed.length}`);
  /* clusters */
  const cl = (r) => new Map((r.clusters || []).map((c) => [c.sig, c.count])), xa = cl(a), xb = cl(b), cc = [];
  for (const sg of new Set([...xa.keys(), ...xb.keys()])) { const x = xa.get(sg) || 0, y = xb.get(sg) || 0; if (x !== y) cc.push({ sg, x, y }); }
  out("\nFAILURE CLUSTERS whose count changed (largest change first)");
  if (!cc.length) out("  (none)");
  for (const c of cc.sort((p, q) => Math.abs(q.y - q.x) - Math.abs(p.y - p.x)).slice(0, 20)) out(`  ${String(c.x).padStart(5)} -> ${String(c.y).padEnd(5)} ${c.sg}${c.x === 0 ? "   NEW" : ""}`);
  out(`\nVERDICT  ${bad ? bad + " thing(s) got worse: a category or construction fell, or a story stopped being clean" : "nothing got worse"}`);
  return bad ? 1 : 0;
}
