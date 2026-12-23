/* THE GOLD RUNNER.  node site/test/story-gold/run.mjs [--json out.json] [--only id,id] [--tag children-list] [--verbose]
   Reads every gold story with the real reader exactly as story-fuzz/score.mjs readStory does, compares it to the hand-written truth, and prints: one line per story (PASS, FAIL, KNOWN FAIL, or
   «NOW PASSES: remove knownFail»), the pass rate per CONSTRUCTION tag, and the overall count. A story marked knownFail that now passes is an error, so the list only shrinks honestly.
   --write-known-fail writes known-fail.json from today's failures (the first baseline only); --prune-known-fail removes the entries that now pass. A new failure is never added by a tool: a story
   that fails and is not listed fails the test, and whoever sees it decides whether it is a reader bug (fix it) or a wrong truth (fix the story).
   Exit code 1 when a story fails that is not marked knownFail, or when a knownFail story now passes. Measurement only: it changes nothing in the reader. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { loadCorpus, readKnownFail, KNOWN_FAIL_FILE } from "./corpus.mjs";
import { readView } from "./view.mjs";
import { checkStory } from "./check.mjs";

export async function runGold({ only = null, tag = null } = {}) {
  let corpus = await loadCorpus();
  if (only) corpus = corpus.filter((s) => only.includes(s.id));
  if (tag) corpus = corpus.filter((s) => s.tags.includes(tag));
  const results = [];
  for (const s of corpus) {
    const v = await readView(s.text), fails = checkStory(s, v), pass = fails.length === 0;
    const status = pass ? (s.knownFail ? "now-passes" : "pass") : (s.knownFail ? "known-fail" : "fail");
    results.push({ id: s.id, file: s.file, tags: s.tags, ambiguous: !!s.ambiguous, knownFail: s.knownFail || null, pass, status, fails, first: fails[0] ? `${fails[0].kind}: ${fails[0].msg}` : "", line: v.line });
  }
  return results;
}
export function byTag(results) {
  const m = {};
  for (const r of results) for (const t of r.tags) { const o = (m[t] ||= { tag: t, total: 0, pass: 0 }); o.total++; if (r.pass) o.pass++; }
  return Object.values(m).sort((a, b) => a.pass / a.total - b.pass / b.total || b.total - a.total || a.tag.localeCompare(b.tag));
}
export function summary(results) {
  const c = { total: results.length, pass: 0, fail: 0, knownFail: 0, nowPasses: 0 };
  for (const r of results) { if (r.status === "pass") c.pass++; else if (r.status === "fail") c.fail++; else if (r.status === "known-fail") c.knownFail++; else c.nowPasses++; }
  c.passing = c.pass + c.nowPasses;
  return c;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), arg = (k) => { const i = argv.indexOf("--" + k); return i < 0 ? null : argv[i + 1]; };
  const results = await runGold({ only: arg("only") ? arg("only").split(",") : null, tag: arg("tag") }), S = summary(results), verbose = argv.includes("--verbose");
  console.log(`GOLD STORIES  ${S.total} stories read with the real reader\n`);
  const label = { pass: "PASS      ", fail: "FAIL      ", "known-fail": "known fail", "now-passes": "NOW PASSES" };
  for (const r of results) {
    console.log(`${label[r.status]}  ${r.id.padEnd(58)} ${r.status === "pass" ? "" : r.status === "now-passes" ? "now passes: remove knownFail" : r.first.slice(0, 150)}`);
    if (verbose && r.fails.length > 1) r.fails.slice(1).forEach((f) => console.log(`${" ".repeat(13)}${f.kind}: ${f.msg.slice(0, 150)}`));
    if (verbose && r.knownFail) console.log(`${" ".repeat(13)}(knownFail: ${r.knownFail})`);
  }
  console.log("\nBY CONSTRUCTION (stories that pass today / stories with the construction; worst first)");
  for (const t of byTag(results)) console.log(`  ${t.tag.padEnd(22)} ${String(t.pass).padStart(3)}/${String(t.total).padEnd(3)} ${(100 * t.pass / t.total).toFixed(0).padStart(4)}%`);
  console.log(`\nOVERALL  pass ${S.passing}/${S.total} (${(100 * S.passing / S.total).toFixed(0)}%)   known fail ${S.knownFail}   unexpected FAIL ${S.fail}   knownFail that now passes ${S.nowPasses}`);
  if (argv.includes("--write-known-fail") || argv.includes("--prune-known-fail")) {
    const known = readKnownFail(), next = {};
    if (argv.includes("--write-known-fail")) { for (const r of results) if (!r.pass) next[r.id] = r.first.replace(/\s+/g, " ").slice(0, 200); }
    else for (const r of results) if (r.knownFail && !r.pass) next[r.id] = known[r.id] || r.knownFail;
    fs.writeFileSync(KNOWN_FAIL_FILE, JSON.stringify(next, null, 1) + "\n");
    console.log(`known-fail.json: ${Object.keys(next).length} stories (was ${Object.keys(known).length})`);
    process.exit(0);
  }
  if (arg("json")) { fs.writeFileSync(arg("json"), JSON.stringify({ summary: S, byTag: byTag(results), stories: results }, null, 1)); console.log(`JSON written to ${arg("json")}`); }
  process.exit(S.fail || S.nowPasses ? 1 : 0);
}
