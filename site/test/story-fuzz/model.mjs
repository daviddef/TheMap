/* THE HIDDEN TRUTH. A seeded generator of invented families: who is whose relative, born when and where, moved, married, served, died. The renderer (render.mjs) tells a SUBSET of this in
   words and keeps a ledger of what it told; the scoreboard (score.mjs) marks the reader against the ledger, never against what was left unsaid. Every person is invented: given names
   from a plain list, surnames made up. Same seed, same family. */
import { PLACES, HAMLETS, DECOYS, PLACE_SURNAMES, PLACE_GIVEN } from "./places.mjs";

export function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export class Rng {
  constructor(seed) { this.f = mulberry32(seed >>> 0); }
  next() { return this.f(); }
  int(a, b) { return a + Math.floor(this.f() * (b - a + 1)); }
  chance(p) { return this.f() < p; }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  weighted(pairs) { let t = 0; for (const [, w] of pairs) t += w; let r = this.f() * t; for (const [v, w] of pairs) { if ((r -= w) < 0) return v; } return pairs[pairs.length - 1][0]; }
}

/* invented surnames (none is a family the Atlas's owner researches); given names from a plain list, by language */
export const SURNAMES = ["Valdorin", "Quennell", "Marrowby", "Zeland", "Tomasek", "Penhallow", "Karvelis", "Dellamare", "Hoxley", "Fennimore", "Oravec", "Brandvik", "Stellmacher", "Ruvolo", "Mirkovic", "Tessaro", "Ansgar", "Velkovsky", "Harrowgate", "Zurbach", "Colvane", "Dragonetti", "Lindqvist", "Peverell"];
export const GIVEN = {
  en: { m: ["Thomas", "Henry", "George", "Frank", "Peter", "William", "Edward", "Albert", "Walter", "Arthur"], f: ["Helen", "Clara", "Agnes", "Emma", "Martha", "Rosa", "Ruth", "Alice", "Elsie", "Dorothy"] },
  hr: { m: ["Ivan", "Marko", "Ante", "Josip", "Luka", "Mate", "Stjepan", "Petar"], f: ["Ana", "Marija", "Kata", "Mara", "Jelena", "Ivana", "Marta", "Rosa"] },
  it: { m: ["Giuseppe", "Luigi", "Carlo", "Pietro", "Antonio", "Marco", "Paolo", "Franco"], f: ["Maria", "Rosa", "Lucia", "Teresa", "Giulia", "Elena", "Anna", "Carla"] },
  de: { m: ["Hans", "Franz", "Karl", "Josef", "Anton", "Georg", "Friedrich", "Otto"], f: ["Anna", "Greta", "Hilde", "Marta", "Elsa", "Berta", "Clara", "Emma"] },
};
export const ROLES = { gm: "grandmother", gf: "grandfather" };

const byId = Object.fromEntries(PLACES.map((p) => [p.id, p]));
export const placeById = (id) => byId[id];
/* where people are from, and where they go, by the language the story is told in */
const OLD = {
  en: ["cork", "galway", "limerick", "dublin", "leeds", "bristol", "glasgow", "liverpool", "sheffield", "senj", "zadar", "split", "udine", "naples", "hamburg", "cologne", "graz", "krakow", "lviv", "bari", "genoa", "osijek", "dubrovnik", "munich", "vienna"],
  hr: ["senj", "zadar", "split", "osijek", "pula", "rijeka", "dubrovnik", "zagreb", "knin", "sibenik", "udine"],
  it: ["udine", "naples", "bari", "turin", "genoa", "verona", "senj", "zadar"],
  de: ["hamburg", "cologne", "munich", "dresden", "graz", "vienna", "linz", "krakow", "gdansk", "poznan", "lviv"],
};
const NEW = ["chicago", "pittsburgh", "boston", "cleveland", "detroit", "toronto", "winnipeg", "sydney", "brisbane", "melbourne", "buenosaires", "rosario", "valparaiso", "durban", "wellington", "america", "australia", "canada", "argentina", "chile", "leeds", "liverpool"];
const AMBIG = PLACES.filter((p) => p.ambig).map((p) => p.id);

function name(rng, lang, sex, tags) {
  let given = rng.pick(GIVEN[lang][sex]), surname = rng.pick(SURNAMES);
  if (tags.includes("placeSurname") && rng.chance(0.7)) surname = rng.pick(PLACE_SURNAMES);
  if (tags.includes("placeGiven") && rng.chance(0.6)) given = rng.pick(PLACE_GIVEN[sex]);
  return { given, surname };
}
const ref = (id) => ({ id });
const hamletRef = (rng) => ({ hamlet: rng.pick(HAMLETS) });

function life(rng, lang, tags, role, sex, birthYear, o = {}) {
  const old = o.home || ref(rng.pick(OLD[lang]));
  const emigrant = o.stay ? false : rng.chance(0.72);
  const p = { role, sex, side: o.side || null, birth: { year: birthYear, place: old }, moves: [], death: null, marriage: null, occ: null, service: null, faith: o.faith || null, origin: old };
  let at = old;
  if (emigrant) {
    const dest = ref(rng.pick(NEW)), y = birthYear + rng.int(18, 40);
    p.moves.push({ from: at, to: dest, year: y }); at = dest;
    if (rng.chance(0.3)) { const d2 = ref(rng.pick(NEW)); if (d2.id !== dest.id) { p.moves.push({ from: at, to: d2, year: y + rng.int(4, 18) }); at = d2; } }
  }
  const dy = birthYear + rng.int(52, 92);
  if (dy <= 2023 && (o.dies !== false)) p.death = { year: dy, place: rng.chance(0.85) ? at : old };
  if (o.marries !== false && rng.chance(0.8)) p.marriage = { year: birthYear + rng.int(19, 32), place: rng.chance(0.7) ? old : at };
  if (rng.chance(0.4)) p.occ = { text: rng.pick(lang === "en" ? ["baker", "fisherman", "carpenter", "teacher", "miner", "tailor", "farmer", "dockworker"] : ["baker", "fisherman", "carpenter", "teacher", "miner", "tailor", "farmer", "dockworker"]) };
  if (rng.chance(0.3) || tags.includes("decoy")) { const k = rng.pick(["org", "org", "regiment", "church", "ship", "firm", "hospital"]); p.decoy = { kind: k, text: rng.pick(DECOYS[k]) }; }
  if (rng.chance(0.25)) p.service = { org: rng.pick(["the Royal Navy", "the Union Army", "the Royal Air Force", "the Merchant Navy"]), war: rng.pick(["World War I", "the Second World War", "the Civil War"]) };
  return p;
}

/* the families: each builds persons and fixes who tells what */
const sexOf = (role) => (/(mother|sister|aunt|wife)$/.test(role) ? "f" : "m");
export function makeFamily(seed, opts = {}) {
  const rng = new Rng(seed * 7919 + 13);
  const lang = opts.lang || "en";
  const tags = [];
  if (rng.chance(0.12)) tags.push("hamlet");
  if (rng.chance(0.14)) tags.push("ambiguous");
  if (rng.chance(0.08)) tags.push("placeSurname");
  if (rng.chance(0.06)) tags.push("placeGiven");
  if (rng.chance(0.3)) tags.push("decoy");
  const shape = rng.weighted([["single", 26], ["couple", 18], ["lineage", 14], ["twosided", 10], ["kids", 12], ["great", 8], ["siblings", 6], ["adoption", 3], ["stephalf", 3]]);
  const tellerYear = rng.int(1952, 1990), tellerSex = rng.pick(["m", "f"]);
  const faith = rng.weighted([[null, 55], ["Catholic", 22], ["Orthodox", 10], ["Jewish", 5], ["Protestant", 8]]);
  const persons = [];
  let n = 0;
  const add = (role, year, o = {}) => {
    const sex = sexOf(role), p = life(rng, lang, tags, role, sex, year, Object.assign({ faith }, o));
    p.id = "p" + (n++); p.name = rng.chance(0.62) ? name(rng, lang, sex, tags) : null; persons.push(p); return p;
  };
  const par = tellerYear - rng.int(22, 36), gp = par - rng.int(22, 36), ggp = gp - rng.int(22, 36);
  const fam = { seed, lang, shape, tags, faith, teller: { sex: tellerSex, year: tellerYear }, persons, kids: null, adoption: null, meet: null };
  const shareSurname = (a, b) => { if (a.name && b.name) b.name.surname = a.name.surname; };
  switch (shape) {
    case "single": { const role = rng.pick(["grandfather", "grandmother", "father", "mother", "grandfather", "grandmother", "great-grandfather"]); add(role, role === "father" || role === "mother" ? par : role.startsWith("great") ? ggp : gp); break; }
    case "couple": { const a = add("grandfather", gp), b = add("grandmother", gp + rng.int(-4, 5), { home: a.origin }); shareSurname(a, b); const m = a.marriage || { year: gp + 24, place: a.origin }; a.marriage = m; b.marriage = { year: m.year, place: m.place }; break; }
    case "lineage": { add(rng.pick(["grandfather", "grandmother"]), gp); add(rng.pick(["father", "mother"]), par); if (rng.chance(0.6)) add(rng.pick(["uncle", "aunt"]), par + rng.int(-3, 4)); break; }
    case "twosided": { const a = add("grandfather", gp, { side: "mother" }); add("grandmother", gp, { side: "father", home: ref(rng.pick(OLD[lang].filter((x) => x !== a.origin.id))) }); fam.meet = { place: ref(rng.pick(NEW)), year: tellerYear - rng.int(24, 33) }; break; }
    case "kids": { const a = add("grandfather", gp), b = add("grandmother", gp, { home: a.origin }); shareSurname(a, b); const k = rng.int(2, 5), others = []; for (let i = 0; i < k - 1; i++) others.push(rng.pick(GIVEN[lang][rng.pick(["m", "f"])])); const parent = rng.pick(["mother", "father"]); fam.kids = { count: k, others, parent, parentName: rng.pick(GIVEN[lang][parent === "mother" ? "f" : "m"]) }; break; }
    case "great": { const a = add("great-grandfather", ggp), b = add("grandfather", gp, { home: a.origin }); if (a.name && b.name) b.name.surname = a.name.surname; if (rng.chance(0.7)) add("father", par); break; }
    case "siblings": { const a = add(rng.pick(["sister", "brother"]), tellerYear + rng.int(-5, 5), { stay: rng.chance(0.4), dies: false }), b = add(rng.pick(["wife", "husband"]), tellerYear + rng.int(-4, 4), { stay: rng.chance(0.4), dies: false }); a.marriage = null; b.marriage = null; break; }
    case "adoption": { fam.adoption = { place: ref(rng.pick(NEW)), year: tellerYear }; break; }
    case "stephalf": { const a = add(rng.pick(["stepfather", "stepmother", "half-sister", "half-brother"]), par + rng.int(-4, 6), { stay: rng.chance(0.5), dies: false }); a.name = name(rng, lang, a.sex, tags); break; }
  }
  /* specials: an unknown hamlet takes one place; an ambiguous name takes another (told with its qualifier) */
  if (tags.includes("hamlet") && persons.length) { const p = rng.pick(persons), h = hamletRef(rng); if (rng.chance(0.6) || !p.moves.length) { p.birth.place = h; p.origin = h; if (p.moves.length) p.moves[0].from = h; } else { p.moves[0].to = h; if (p.death) p.death.place = h; } }
  if (tags.includes("ambiguous") && persons.length) { const p = rng.pick(persons), a = ref(rng.pick(AMBIG)), q = rng.pick(["birth", "move", "death"]); if (q === "birth" || !p.moves.length) { p.birth.place = a; p.origin = a; if (p.moves.length) p.moves[0].from = a; } else if (q === "move") { p.moves[p.moves.length - 1].to = a; if (p.death) p.death.place = a; } else if (p.death) p.death.place = a; }
  return fam;
}
