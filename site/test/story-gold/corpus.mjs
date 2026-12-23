/* THE GOLD CORPUS, loaded and normalised: every corpus/*.mjs file is an array of stories; the tuple shortcuts become the plain objects check.mjs reads.
     people  [id, name|null, rel, count?]            -> { id, name, rel, count? }      (an object is kept as written: anyRole: true = the role is open)
     events  [who, kind, year|null, place|null, cause?] -> { who, kind, year, place, cause }
   Names (bold: never a person from the owner's research): the guard in story-gold.test.js refuses the owner's family surnames anywhere in a story. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, "corpus");
const person = (p) => (Array.isArray(p) ? { id: p[0], name: p[1], rel: p[2], ...(p[3] ? { count: p[3] } : {}) } : p);
const event = (e) => (Array.isArray(e) ? { who: e[0], kind: e[1], year: e[2] ?? null, place: e[3] ?? null, ...(e[4] ? { cause: e[4] } : {}) } : e);

/* the stories the reader fails today: { id: "why" } in known-fail.json. The list only shrinks: run.mjs --prune-known-fail removes the ones that now pass (--write-known-fail makes the first list) */
export const KNOWN_FAIL_FILE = path.join(here, "known-fail.json");
export const readKnownFail = () => (fs.existsSync(KNOWN_FAIL_FILE) ? JSON.parse(fs.readFileSync(KNOWN_FAIL_FILE, "utf8")) : {});

export async function loadCorpus() {
  const out = [], known = readKnownFail();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".mjs")).sort()) {
    const mod = await import(path.join(dir, f));
    for (const s of mod.default) out.push({ ...s, knownFail: s.knownFail || known[s.id] || null, file: f, people: (s.people || []).map(person), events: (s.events || []).map(event), places: s.places || [], mustNot: s.mustNot || [], tags: s.tags || [] });
  }
  return out;
}
