/* THE ACCURACY FLOOR FOR THE STORY READER (roadmap 2.1, 29 Dec 2026). The fuzz instrument invents stories from a hidden truth and scores the reader against it; the run is
   deterministic (same seed, same stories, same numbers), so a fixed run can be pinned. test/accuracy-floor.json holds the numbers of that run, rounded DOWN; the test
   (test/story-accuracy-floor.test.js) fails if any of them falls by more than a hair, so a fix that costs something elsewhere shows up before it ships.

       node test/story-fuzz/floor.mjs            # measure and compare with the floor (exit 1 if lower)
       node test/story-fuzz/floor.mjs --raise    # after an improvement: lift every number that rose (never lowers one)

   WHY NOT ON EVERY PULL REQUEST: the run reads the built data in public/ (index.json, pi/, g/), which only exists after `npm run data`; the pull-request check has no data. It runs
   in the deploy's first job with the rest of the suite, so a drop blocks the deploy, and locally with the command above before opening a pull request that touches the reader. */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const FLOOR_FILE = path.join(here, "..", "accuracy-floor.json");
export const RUN = { n: 400, seed: 1 };
export const LANGS = ["en", "hr", "it", "de"];

export function measure() {
  const dir = mkdtempSync(path.join(tmpdir(), "ra-floor-")), out = path.join(dir, "r.json");
  try {
    const r = spawnSync(process.execPath, [path.join(here, "run.mjs"), "--n", String(RUN.n), "--seed", String(RUN.seed), "--json", out], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error("the fuzz run failed: " + (r.stderr || r.stdout || "").slice(-400));
    const d = JSON.parse(readFileSync(out, "utf8")), m = { crashes: d.crashes, cleanPct: Math.round(d.cleanStories / d.stories * 1000) / 10, overall: d.overall, rates: {}, personRecallByLanguage: {} };
    for (const [k, v] of Object.entries(d.rates)) if (v && typeof v.pct === "number") m.rates[k] = v.pct;
    for (const l of LANGS) m.personRecallByLanguage[l] = d.byLanguage[l].rates.personRecall.pct;
    return m;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
/* every number the floor holds, flattened to "name" -> value, higher is better except `crashes` */
export function flat(m) {
  const o = { cleanPct: m.cleanPct, overall: m.overall };
  for (const [k, v] of Object.entries(m.rates)) o["rate." + k] = v;
  for (const [k, v] of Object.entries(m.personRecallByLanguage)) o["personRecall." + k] = v;
  return o;
}
const down = (x) => Math.floor(x * 10) / 10;
export function compare(measured, floor, tol = 0.3) {
  const a = flat(measured), b = floor.numbers, bad = [];
  for (const k of Object.keys(b)) if (!(k in a)) bad.push(k + ": no longer measured");
  for (const k of Object.keys(b)) if (k in a && a[k] < b[k] - tol) bad.push(`${k}: ${a[k]} is below the floor ${b[k]}`);
  if (measured.crashes > floor.crashes) bad.push(`crashes: ${measured.crashes} (floor ${floor.crashes})`);
  return bad;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = measure(), flo = JSON.parse(readFileSync(FLOOR_FILE, "utf8")), bad = compare(m, flo);
  if (process.argv.includes("--raise")) {
    const a = flat(m); let raised = 0;
    for (const k of Object.keys(a)) { const v = down(a[k]); if (!(k in flo.numbers) || v > flo.numbers[k]) { flo.numbers[k] = v; raised++; } }
    flo.crashes = Math.min(flo.crashes, m.crashes);
    writeFileSync(FLOOR_FILE, JSON.stringify(flo, null, 2) + "\n");
    console.log(raised + " number(s) raised; the floor is " + FLOOR_FILE);
  } else {
    for (const [k, v] of Object.entries(flat(m))) console.log(k.padEnd(34), String(v).padStart(6), "  floor", String(flo.numbers[k]).padStart(6));
    console.log(bad.length ? "\nBELOW THE FLOOR:\n  " + bad.join("\n  ") : "\nat or above the floor");
    process.exit(bad.length ? 1 : 0);
  }
}
