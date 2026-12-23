/* THE SCOREBOARD RUN.  node site/test/story-fuzz/run.mjs --n 2000 --seed 1 [--lang en|hr|it|de|all] [--noise 0-3] [--meta-every 5] [--shrink 12] [--json out.json] [--show N]
   Deterministic for a seed. Prints the per-category table, per language and per noise level, the metamorphic violation rates, and the largest failure clusters with ONE minimal story each.
   Measurement only: it changes nothing in the reader. See README.md. */
import fs from "node:fs";
import { makeFamily } from "./model.mjs";
import { plan, layout, makeStory } from "./render.mjs";
import { readStory, scoreStory, newCounts, placeSet, personSet } from "./score.mjs";

const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
const N = +arg("n", 200), SEED = +arg("seed", 1), LANG = arg("lang", "all"), NOISE = arg("noise", "all"), META = +arg("meta-every", 5), SHRINK = +arg("shrink", 10), JSONOUT = arg("json", null), SHOW = +arg("show", 10);
const LANGS = LANG === "all" ? ["en", "hr", "it", "de"] : LANG.split(",");
const RATES = [["personRecall", "person recall (told persons found)"], ["personPrecision", "person precision (no invented persons)"], ["roleBind", "named person bound to the right role"], ["placeRecall", "place recall (card or note)"], ["placePrecision", "place precision (no card for a place never told)"], ["country", "country right (plain or qualified place)"], ["direction", "summary line: direction, kind and year"], ["attribution", "born/died place in the right person's box"], ["hamletReported", "unknown hamlet reported, not dropped"], ["decoyClean", "navy/church/ship/firm left alone"], ["noDoubt", "no false “not sure I read this right”"]];
const EXTRA = [["fullyReadNoDoubt", "doubt-free when fully read"], ["adoptionPath", "adoption story gets the sealed-records path"], ["decreeRight", "no Catholic decree for a non-Catholic family"], ["ambigUnqualCountry", "unqualified ambiguous place: country as meant (info only)"]];

const merge = (a, b) => { for (const k of Object.keys(b)) { if (Array.isArray(b[k])) { a[k] ||= [0, 0]; a[k][0] += b[k][0]; a[k][1] += b[k][1]; } else a[k] = (a[k] || 0) + b[k]; } };
const pct = (x) => (x[1] ? (100 * x[0] / x[1]) : NaN);
const f1 = (v) => (Number.isNaN(v) ? "  n/a" : v.toFixed(1).padStart(5));
const overall = (c) => { const v = RATES.map(([k]) => pct(c[k])).filter((x) => !Number.isNaN(x)); return v.reduce((s, x) => s + x, 0) / v.length; };

const total = newCounts(), byLang = {}, byNoise = {}, clusters = new Map(), meta = {}, startAll = Date.now();
let slowest = 0, reads = 0;
const note = (sig, cat, ex) => {
  let c = clusters.get(sig); if (!c) clusters.set(sig, (c = { sig, cat, n: 0, stories: 0, langs: {}, noises: {}, ex: [] }));
  c.n++; c.langs[ex.lang] = (c.langs[ex.lang] || 0) + 1; c.noises[ex.noise] = (c.noises[ex.noise] || 0) + 1;
  if (!c.last || c.last !== ex.id) { c.stories++; c.last = ex.id; }
  if (c.ex.length < 6 || ex.text.length < Math.max(...c.ex.map((e) => e.text.length))) { c.ex.push(ex); c.ex.sort((a, b) => a.text.length - b.text.length); c.ex = c.ex.slice(0, 6); }
};

const T0 = Date.now();
for (let i = 0; i < N; i++) {
  const lang = LANGS[i % LANGS.length], noise = NOISE === "all" ? Math.floor(i / LANGS.length) % 4 : +NOISE;
  const storySeed = SEED * 1000003 + i, fam = makeFamily(storySeed, { lang }), story = makeStory(fam, { lang, noise });
  const r = await readStory(story.text); reads++; slowest = Math.max(slowest, r.ms);
  const c = newCounts(), { fails } = await scoreStory(story, r, c);
  merge(total, c); merge(byLang[lang] ||= newCounts(), c); merge(byNoise[noise] ||= newCounts(), c);
  const sigs = new Set();
  for (const f of fails) { if (sigs.has(f.sig)) continue; sigs.add(f.sig); note(f.sig, f.cat, { id: i, seed: storySeed, lang, noise, text: story.text, detail: f.detail, line: r.line }); }
  /* metamorphic: the same story told with every phrasing fixed and no pronouns, laid out another way */
  if (META > 0 && i % META === 0) {
    const P = plan(fam, { lang, noise, selfContained: true }), base = layout(P, {}), br = await readStory(base.text, { plan: false }); reads++;
    const V = { shuffle: { shuffleUnits: storySeed + 3 }, filler: { filler: 1 }, "capitalise sentences": { upperFirst: true }, "strip accents": { noMarks: true }, "reorder clauses": { swapClauses: true } };
    for (const [name, v] of Object.entries(V)) {
      if (name === "shuffle" && P.units.length < 2) continue;
      const out = layout(P, v); if (out.text === base.text) continue;
      const vr = await readStory(out.text, { plan: false }); reads++;
      const m = meta[name] ||= { trials: 0, places: 0, persons: 0, either: 0 };
      m.trials++;
      const dp = placeSet(br) !== placeSet(vr), dq = personSet(br) !== personSet(vr);
      if (dp) m.places++; if (dq) m.persons++; if (dp || dq) m.either++;
      if (dp || dq) note(`metamorphic: ${name} changes the ${dp && dq ? "places and persons" : dp ? "places" : "persons"} found`, "metamorphic", { id: i, seed: storySeed, lang, noise, text: base.text + "\n  ==> " + out.text, detail: `${placeSet(br)} vs ${placeSet(vr)}`, meta: true });
    }
  }
}
const elapsed = (Date.now() - T0) / 1000;

/* shrink: the top clusters' shortest examples lose segments while the same failure persists */
async function shrink(c) {
  const best = c.ex.filter((e) => !e.meta).slice(0, 3);
  let min = null;
  for (const e of best) {
    const fam = makeFamily(e.seed, { lang: e.lang }), P = plan(fam, { lang: e.lang, noise: e.noise });
    let drop = [], cur = layout(P, {}), n = cur.segs.length, progress = true, guard = 0;
    const holds = async (d) => { const o = layout(P, { dropSegs: d }); if (!o.text.trim()) return null; const rr = await readStory(o.text), { fails } = await scoreStory(o, rr, newCounts()); return fails.some((f) => f.sig === c.sig) ? o : null; };
    /* a candidate drop: one sentence, or a person's whole block when it is the one that names them */
    const groupOf = (k) => (cur.segs[k] && cur.segs[k].first ? cur.segs.map((s, j) => (s.unit === cur.segs[k].unit && !s.whole ? j : -1)).filter((j) => j >= 0) : [k]);
    const base0 = layout(P, {}).segs;
    while (progress && guard++ < 6) { progress = false; for (let k = 0; k < base0.length; k++) { if (drop.includes(k)) continue; const grp = (base0[k].first ? base0.map((s, j) => (s.unit === base0[k].unit && !s.whole ? j : -1)).filter((j) => j >= 0) : [k]).filter((j) => !drop.includes(j)); const o = await holds(drop.concat(grp)); if (o) { drop = drop.concat(grp); cur = o; progress = true; } } }
    const o = await holds(drop); if (o && (!min || o.text.length < min.text.length)) min = { text: o.text, lang: e.lang, noise: e.noise, seed: e.seed, line: null };
  }
  if (min) { const rr = await readStory(min.text, { plan: false }); min.line = rr.line; }
  return min;
}
const ranked = [...clusters.values()].filter((c) => c.cat !== "metamorphic").sort((a, b) => b.n - a.n);
const metaClusters = [...clusters.values()].filter((c) => c.cat === "metamorphic").sort((a, b) => b.n - a.n);
for (const c of ranked.slice(0, SHRINK)) c.minimal = await shrink(c);

/* ---------- the report ---------- */
const line = (s = "") => console.log(s);
line(`STORY FUZZ  seed ${SEED}  stories ${N}  languages ${LANGS.join("/")}  noise ${NOISE}  metamorphic every ${META}`);
line(`reads ${reads} in ${elapsed.toFixed(1)} s (${(1000 * elapsed / Math.max(1, N)).toFixed(0)} ms per story incl. variants)  slowest read ${slowest} ms  crashes ${total.crash}  slow(>3s) ${total.slow}`);
line(`clean stories (no failure of any kind): ${(100 * total.cleanStories / total.stories).toFixed(1)}%   overall score (mean of the 11 rates): ${overall(total).toFixed(1)}`);
line("\nPER CATEGORY (hits / told = rate)");
for (const [k, d] of RATES.concat(EXTRA)) line(`  ${d.padEnd(58)} ${f1(pct(total[k]))}%  (${total[k][0]}/${total[k][1]})`);
line("\nBY LANGUAGE            " + RATES.map(([k]) => k.slice(0, 7).padStart(8)).join("") + "  overall  clean%");
for (const l of LANGS) { const c = byLang[l]; if (c) line(`  ${l.padEnd(20)}` + RATES.map(([k]) => f1(pct(c[k])).padStart(8)).join("") + f1(overall(c)).padStart(9) + f1(100 * c.cleanStories / c.stories).padStart(8)); }
line("\nBY NOISE LEVEL         " + RATES.map(([k]) => k.slice(0, 7).padStart(8)).join("") + "  overall  clean%");
for (const n of Object.keys(byNoise).sort()) { const c = byNoise[n]; line(`  noise ${n}`.padEnd(23) + RATES.map(([k]) => f1(pct(c[k])).padStart(8)).join("") + f1(overall(c)).padStart(9) + f1(100 * c.cleanStories / c.stories).padStart(8)); }
line("\nMETAMORPHIC (same story, same facts, laid out another way: places or persons found must not change)");
for (const [k, m] of Object.entries(meta)) line(`  ${k.padEnd(22)} violations ${String(m.either).padStart(4)}/${String(m.trials).padEnd(4)} = ${f1(100 * m.either / Math.max(1, m.trials))}%   (places changed ${m.places}, persons changed ${m.persons})`);
line(`\nTOP ${SHOW} FAILURE CLUSTERS (by count; ${ranked.length} clusters in all)`);
ranked.slice(0, SHOW).forEach((c, i) => {
  line(`\n${i + 1}. [${c.cat}] ${c.sig}   count ${c.n} in ${c.stories} stories   by language ${JSON.stringify(c.langs)}`);
  const m = c.minimal || c.ex.find((e) => !e.meta) || c.ex[0];
  line(`   what was flagged / read: ${[...new Set(c.ex.map((e) => String(e.detail).slice(0, 90)))].slice(0, 4).join("  |  ")}`);
  if (m) line(`   minimal story (${m.lang}, noise ${m.noise}): ${JSON.stringify(m.text)}\n   reader's line: ${JSON.stringify(m.line || "")}`);
});
if (metaClusters.length) { line("\nMETAMORPHIC CLUSTERS"); metaClusters.slice(0, 5).forEach((c) => line(`  ${c.n} × ${c.sig}\n     e.g. ${JSON.stringify(c.ex[0].text)}`)); }
if (JSONOUT) {
  const rates = (c) => Object.fromEntries(RATES.concat(EXTRA).map(([k]) => [k, { hits: c[k][0], told: c[k][1], pct: +pct(c[k]).toFixed(2) }]));
  fs.writeFileSync(JSONOUT, JSON.stringify({ args: { n: N, seed: SEED, lang: LANG, noise: NOISE, metaEvery: META }, elapsedSeconds: +elapsed.toFixed(1), reads, slowestMs: slowest, crashes: total.crash, slow: total.slow, stories: total.stories, cleanStories: total.cleanStories, overall: +overall(total).toFixed(2), rates: rates(total), byLanguage: Object.fromEntries(Object.entries(byLang).map(([k, c]) => [k, { overall: +overall(c).toFixed(2), clean: c.cleanStories, stories: c.stories, rates: rates(c) }])), byNoise: Object.fromEntries(Object.entries(byNoise).map(([k, c]) => [k, { overall: +overall(c).toFixed(2), clean: c.cleanStories, stories: c.stories, rates: rates(c) }])), metamorphic: meta, clusters: [...clusters.values()].sort((a, b) => b.n - a.n).map((c) => ({ sig: c.sig, cat: c.cat, count: c.n, stories: c.stories, langs: c.langs, noises: c.noises, minimal: c.minimal || null, examples: c.ex.slice(0, 3).map((e) => ({ seed: e.seed, lang: e.lang, noise: e.noise, text: e.text, detail: e.detail })) })) }, null, 1));
  line(`\nJSON written to ${JSONOUT}`);
}
