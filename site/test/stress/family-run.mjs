/* Marks the reader against families with a known answer (family-gen.mjs).
     node test/stress/family-run.mjs [how many per style, default 150] [--show N] [--seed S --style name]
   Needs the built public/ data. */
import fs from "node:fs"; import path from "node:path";
import { makeFamily, writeStory, STYLES, sexOf } from "./family-gen.mjs";
import { parse, ctx, A, F, SITE } from "../plan/harness.mjs";

const K = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(m); return m.exports; })();
const fold = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
export function readAsPage(text) { const rw = K.rewrite(text, (w) => !!ctx.given[A.fold(w)], (t) => F.takesFamily(t, ctx)); return parse(rw.changed ? rw.text : text); }

/* where a person on the reader's tree stands, counted from the teller: "F" dad, "MFM" mum's dad's mum. The page's keys count from the person the story leads with. */
export function pathOf(p, person) {
  const self = (p.people || []).find((x) => x.role === "self"); if (!self) return null;
  if (self.key === "ME") return person === self ? null : /^[FM]+$/.test(String(person.key || "")) ? person.key : null;
  const lead = self.key === "M" || self.rel === "mother" ? "M" : "F", other = lead === "F" ? "M" : "F", k = String(person.key || "");
  if (person === self) return lead;
  if (k === "S") return other;
  if (/^S[FM]+$/.test(k)) return other + k.slice(1);
  if (/^[FM]+$/.test(k)) return k;
  return null;
}

const placeName = (v) => (!v ? "" : typeof v === "string" ? v : [v.word, v.row && v.row.n].filter(Boolean).join(" "));

export function mark(fam, p) {
  const facts = [], add = (kind, who, ok, want, got) => facts.push({ kind, who, ok, want, got });
  const byPath = {}; (p.people || []).forEach((x) => { const at = pathOf(p, x); if (at && !byPath[at]) byPath[at] = x; });
  const stopsOf = (x) => (x.role === "self" && x.key !== "ME" ? p.route || [] : ((p.kin || []).find((k) => k.key === x.key) || {}).stops || []);
  for (const [at, want] of Object.entries(fam.people)) {
    const got = byPath[at];
    add("person", at, !!got, "on the tree", got ? "yes" : "missing");
    if (!got) continue;
    const full = [want.given, want.middle, want.surname].filter(Boolean).join(" "), name = fold(got.name);
    add("name", at, name === fold(full) || (at.length === 1 && name === fold(want.given + " " + want.surname)), full, got.name);
    const ev = got.events || [], born = ev.find((e) => e.type === "born"), diedEv = ev.find((e) => e.type === "died"), st = stopsOf(got);
    const bornYear = born ? born.year : (st.find((s) => s.role === "born") || {}).year;
    if (want.born) add("birth year", at, bornYear === want.born, want.born, bornYear ?? null);
    else add("no invented birth year", at, bornYear == null, null, bornYear);
    if (want.place) {
      const places = [placeName(born && born.place), placeName(got.place), ...st.map((s) => s.row.n)].filter(Boolean).map(fold);
      add("home town", at, places.some((x) => x.includes(fold(want.place))), want.place, places.join(", ") || null);
    }
    if (want.died) {
      add("death year", at, !!diedEv && diedEv.year === want.died, want.died, diedEv ? diedEv.year : null);
      if (want.diedPlace) add("death place", at, !!diedEv && fold(placeName(diedEv.place)).includes(fold(want.diedPlace)), want.diedPlace, diedEv ? placeName(diedEv.place) : null);
    } else add("no invented death", at, !diedEv, null, diedEv ? diedEv.year : null);
  }
  const extras = (p.people || []).filter((x) => { const at = pathOf(p, x); return !(x.role === "child" || x.key === "ME") && x.name && !(at && fam.people[at] && byPath[at] === x); });
  add("nobody extra or twice", "tree", !extras.length, "none", extras.map((x) => `${x.key} ${x.name}`).join("; "));
  for (const at of ["F", "M"]) {
    const x = byPath[at]; if (!x) continue; const ev = x.events || [], st = stopsOf(x);
    if (fam.couple.married) { const m = ev.find((e) => e.type === "married"); add("marriage year", at, !!m && m.year === fam.couple.married, fam.couple.married, m ? m.year : null); }
    if (fam.couple.moved) add("the couple's move", at, st.some((s) => fold(s.row.n).includes(fold(fam.couple.moved.place)) && s.year === fam.couple.moved.year), `${fam.couple.moved.place} ${fam.couple.moved.year}`, st.map((s) => `${s.row.n} ${s.year ?? ""}`).join(" > "));
  }
  return facts;
}

export function run(count, styles = Object.keys(STYLES), firstSeed = 1) {
  const totals = {}, failures = [], perStyle = {};
  for (const style of styles) {
    let whole = 0;
    for (let seed = firstSeed; seed < firstSeed + count; seed++) {
      const fam = makeFamily(seed), text = writeStory(fam, STYLES[style]);
      let facts; try { facts = mark(fam, readAsPage(text)); } catch (e) { facts = [{ kind: "crash", who: "", ok: false, got: e.message }]; }
      for (const f of facts) { const t = totals[f.kind] || (totals[f.kind] = [0, 0]); t[1]++; if (f.ok) t[0]++; }
      const bad = facts.filter((f) => !f.ok); if (!bad.length) whole++; else failures.push({ style, seed, text, bad });
    }
    perStyle[style] = [whole, count];
  }
  return { totals, failures, perStyle };
}

if (process.argv[1] && process.argv[1].endsWith("family-run.mjs")) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  if (arg("--seed")) {
    const fam = makeFamily(+arg("--seed")), text = writeStory(fam, STYLES[arg("--style") || "careful"]), p = readAsPage(text);
    console.log(text); console.log(mark(fam, p).filter((f) => !f.ok));
    console.log((p.people || []).map((x) => `${x.key} ${x.role} ${x.name}`).join("\n"));
  } else {
    const n = +(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : 150), { totals, failures, perStyle } = run(n);
    console.log("WHOLE STORIES READ WITH NOTHING WRONG"); for (const [s, [a, b]] of Object.entries(perStyle)) console.log(`  ${s.padEnd(10)} ${a}/${b}`);
    console.log("FACTS RIGHT"); let a = 0, b = 0; for (const [k, [x, y]] of Object.entries(totals)) { a += x; b += y; console.log(`  ${k.padEnd(24)} ${x}/${y}  ${(100 * x / y).toFixed(1)}%`); }
    console.log(`  ${"ALL".padEnd(24)} ${a}/${b}  ${(100 * a / b).toFixed(1)}%`);
    const show = +(arg("--show") || 0);
    for (const f of failures.sort((x, y) => x.text.length - y.text.length).slice(0, show)) { console.log(`\n✗ ${f.style} seed ${f.seed}: ${f.text}`); for (const x of f.bad.slice(0, 8)) console.log(`   ${x.kind} ${x.who}: want ${x.want} got ${x.got}`); }
  }
}
