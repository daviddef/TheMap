/* FAMILIES WITH A KNOWN ANSWER. Hand-written test stories only ever held the sentences somebody had already thought of, so the reader passed them and failed the next
   story typed. This makes the family FIRST (who is whose parent, born when and where, died, met, married, moved), then writes it out the way people type it: both sides,
   up to great-grandparents, «his», «her», «Rosa's mother», «my mums dad», lower case, a bracketed birth year, a slipped word. The reader is then marked against the family
   it was written from, fact by fact. Every name is invented. Same seed, same story. */

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

const MEN = ["Marko", "Luka", "Ante", "Mate", "Josip", "Samuel", "Patrick", "Giuseppe", "Pietro", "George", "Frank", "Peter", "Thomas", "William", "Carlo", "Henry", "Stjepan", "Daniel", "Robert", "Albert", "Francis", "Edward", "Martin", "Victor"];
const WOMEN = ["Ana", "Marija", "Kata", "Rosa", "Julia", "Eleanor", "Bridget", "Lucia", "Teresa", "Margaret", "Helen", "Elsie", "Dorothy", "Barbara", "Agnes", "Clara", "Louise", "Martha", "Veronica", "Alice", "Emma", "Nora", "Hannah", "Ruth"];
const SURNAMES = ["Horvat", "Kovacic", "Meyer", "Walsh", "Doyle", "Rossi", "Greco", "Silva", "Barker", "Hughes", "Novak", "Babic", "Klein", "Moreau", "Foster", "Brennan", "Marino", "Costa", "Fletcher", "Weber", "Lombardi", "Pereira", "Dawson", "Jurić"];
/* towns with one plain meaning, so a wrong place is the reader's fault and not the story's */
const OLD_TOWNS = ["Split", "Zadar", "Pula", "Osijek", "Cork", "Galway", "Naples", "Bari", "Porto", "Leeds", "Bristol", "Graz", "Turin", "Valencia", "Lyon", "Dubrovnik"];
const NEW_TOWNS = ["Adelaide", "Hobart", "Auckland", "Durban", "Toronto", "Wellington", "Winnipeg", "Geelong"];
const REL = { F: "father", M: "mother" };
export const sexOf = (path) => (path.endsWith("F") ? "M" : "F");

/* `namesake`: a son carries his father's or grandfather's first name, as families do */
export function makeFamily(seed, { namesake = false } = {}) {
  const r = rng(seed * 7919 + 13), pick = (a) => a[Math.floor(r() * a.length)], chance = (p) => r() < p;
  const used = new Set(), name = (list) => { let n; do n = pick(list); while (used.has(n)); used.add(n); return n; };
  const people = {};
  const add = (path, born) => {
    const male = sexOf(path) === "M", given = name(male ? MEN : WOMEN);
    const p = people[path] = { path, given, surname: pick(SURNAMES), middle: !male && chance(0.2) ? pick(WOMEN.filter((w) => w !== given)) : "", born: chance(0.6) ? born : null, place: chance(0.55) ? pick(OLD_TOWNS) : null, placeKind: chance(0.5) ? "from" : "born", died: null, diedPlace: null };
    if (!p.born && !p.place) p.placeKind = "born";
    if (chance(0.25)) { p.died = born + 55 + Math.floor(r() * 30); p.diedPlace = chance(0.6) ? pick(OLD_TOWNS) : null; }
    return p;
  };
  const dadBorn = 1940 + Math.floor(r() * 25), mumBorn = dadBorn + Math.floor(r() * 5);
  add("F", dadBorn); add("M", mumBorn);
  if (people.F.died) { people.F.died = 2000 + Math.floor(r() * 24); people.F.diedPlace = chance(0.6) ? pick(NEW_TOWNS) : null; }
  if (people.M.died) { people.M.died = 2000 + Math.floor(r() * 24); people.M.diedPlace = chance(0.6) ? pick(NEW_TOWNS) : null; }
  const grow = (path, born, p) => { for (const s of ["F", "M"]) if (chance(p)) { add(path + s, born - 24 - Math.floor(r() * 10)); if (path.length < 2) grow(path + s, born - 28, 0.4); } };
  grow("F", dadBorn, 0.75); grow("M", mumBorn, 0.7);
  if (namesake || seed % 5 === 0) for (const [kid, elder] of [["F", "FF"], ["F", "MF"], ["FF", "FFF"]]) if (people[kid] && people[elder]) {
    people[elder].given = people[kid].given;
    while (people[elder].surname === people[kid].surname) people[elder].surname = pick(SURNAMES);   /* told apart by surname, or nothing could tell them apart */
    break;
  }
  const couple = {};
  if (chance(0.5)) couple.met = { place: pick(NEW_TOWNS), year: dadBorn + 20 + Math.floor(r() * 6) };
  if (chance(0.55)) couple.married = dadBorn + 27 + Math.floor(r() * 5);
  if (chance(0.45)) couple.moved = { place: pick(NEW_TOWNS), year: dadBorn + 36 + Math.floor(r() * 12) };
  if (couple.met && couple.moved && couple.met.place === couple.moved.place) couple.moved.place = NEW_TOWNS[(NEW_TOWNS.indexOf(couple.met.place) + 1) % NEW_TOWNS.length];
  return { seed, people, couple, lead: chance(0.75) ? "F" : "M" };
}

/* the story. `style` says which habits of typing to use; with none it is careful English */
export function writeStory(fam, style = {}) {
  const r = rng(fam.seed * 31 + 5), pick = (a) => a[Math.floor(r() * a.length)], chance = (p) => r() < p;
  const { people, couple, lead } = fam, other = lead === "F" ? "M" : "F";
  const full = (p) => [p.given, p.middle, p.surname].filter(Boolean).join(" ");
  const poss = (path) => (sexOf(path) === "M" ? "his" : "her"), pro = (path) => (sexOf(path) === "M" ? "he" : "she");
  const parentWord = (s) => (s === "F" ? pick(["father", "father", "dad"]) : pick(["mother", "mother", "mum"]));
  const apo = () => (style.noApostrophe && chance(0.6) ? "s" : "'s");
  /* what is said of a person straight after their name */
  const tail = (p) => {
    const bits = [], b = p.born, pl = p.place;
    if (b && style.brackets && chance(0.4)) return { head: ` [born ${b}]`, rest: pl ? ` from ${pl}` : "" };
    if (pl && b) bits.push(p.placeKind === "born" ? pick([` who was born in ${b} in ${pl}`, ` who was born in ${pl} in ${b}`]) : ` who was from ${pl} and born in ${b}`);
    else if (b) bits.push(pick([` who was born in ${b}`, `, born ${b}`]));
    else if (pl) bits.push(p.placeKind === "born" ? ` who was born in ${pl}` : ` from ${pl}`);
    return { head: "", rest: bits.join("") };
  };
  const named = (p) => { const t = tail(p); return `${full(p)}${t.head}${t.rest}`; };
  /* two of one first name are told apart as a person would: by the whole name */
  const called = (p) => (Object.values(people).filter((q) => q.given === p.given).length > 1 ? full(p) : p.given);
  const out = [], told = new Set([lead]);
  out.push(pick([`my ${REL[lead] === "father" ? "father" : "mother"} is ${full(people[lead])}.`, `my ${lead === "F" ? "dad" : "mum"} was ${full(people[lead])}.`, `My ${REL[lead]} was ${full(people[lead])}.`]));
  const self = people[lead];
  if (self.born || self.place) {
    const w = `my ${lead === "F" ? "dad" : "mum"}`;
    if (self.born && self.place) out.push(self.placeKind === "born" ? `${w} was born in ${self.born} in ${self.place}.` : `${w} was from ${self.place} and born in ${self.born}.`);
    else out.push(self.born ? `${w} was born in ${self.born}.` : self.placeKind === "born" ? `${w} was born in ${self.place}.` : `${w} was from ${self.place}.`);
  }
  /* the parents of one person, told by «his»/«her» just after that person, or by their name, or from «my» */
  const parents = (path, how) => {
    const kids = ["F", "M"].map((s) => path + s).filter((k) => people[k]);
    if (!kids.length) return;
    if (chance(0.5)) kids.reverse();
    const p = people[path];
    const owner = how === "pro" ? poss(path)
      : how === "name" ? `${called(p)}${apo()}`
      : `my ${path.split("").map((s) => (s === "F" ? "dad" : "mum")).join(`${apo()} `)}${apo()}`;
    if (kids.length === 2 && chance(0.55)) {
      const [a, b] = kids, w1 = parentWord(a.slice(-1)), w2 = parentWord(b.slice(-1));
      out.push(`${owner} ${w1} was ${named(people[a])}${pick([" and ", ", and "])}${poss(path)} ${w2} was ${named(people[b])}.`);
    } else kids.forEach((k, i) => {
      const who = `${i && how !== "my" ? poss(path) : owner} ${parentWord(k.slice(-1))}`, q = people[k];
      /* «his father, Marko, was from Zadar and born in 1929.» */
      if (q.place && q.born && chance(0.25)) out.push(`${who}, ${full(q)}, was from ${q.place} and born in ${q.born}.`);
      else out.push(`${who} was ${named(q)}.`);
    });
    kids.forEach((k) => told.add(k));
  };
  const wedding = () => {
    const w = other === "F" ? "dad" : "mum", mate = people[other], w0 = `my ${lead === "F" ? "dad" : "mum"}`;
    const wed = couple.married ? pick([` and they married in ${couple.married}`, ` and they ${style.slips ? "marries" : "married"} in ${couple.married}`]) : "";
    if (couple.met) out.push(`${w0} met my ${w} ${full(mate)} in ${couple.met.place} in ${couple.met.year}${wed}.`);
    else if (couple.married) out.push(`${w0} married my ${w} ${full(mate)} in ${couple.married}.`);
    else out.push(`my ${w} was ${full(mate)}.`);
    told.add(other);
    const m = []; if (mate.born && mate.place) m.push(mate.placeKind === "born" ? `${mate.given} was born in ${mate.born} in ${mate.place}.` : `${mate.given} was from ${mate.place} and born in ${mate.born}.`);
    else if (mate.born) m.push(`${mate.given} was born in ${mate.born}.`); else if (mate.place) m.push(mate.placeKind === "born" ? `${mate.given} was born in ${mate.place}.` : `${mate.given} was from ${mate.place}.`);
    out.push(...m);
  };
  const died = (path) => {
    const p = people[path]; if (!p.died) return;
    const who = path.length === 1 && path === lead ? `my ${lead === "F" ? "dad" : "mum"}` : called(p);
    out.push(`${who} died in ${p.died}${p.diedPlace ? ` in ${p.diedPlace}` : ""}.`);
  };
  /* the lead's parents first (by «his»/«her»), then the other parent, then grandparents by name or from «my» */
  parents(lead, chance(0.7) ? "pro" : "my");
  wedding();
  if (couple.moved) out.push(`in ${couple.moved.year} they moved to ${couple.moved.place}.`);
  died(lead);
  parents(other, chance(0.65) ? "name" : "my");
  died(other);
  const upper = Object.keys(people).filter((k) => k.length === 2).sort(() => r() - 0.5);
  upper.forEach((k) => { parents(k, chance(0.6) ? "name" : "my"); });
  Object.keys(people).filter((k) => k.length > 1).forEach((k) => { if (chance(0.5)) died(k); else if (people[k].died) { people[k].died = null; people[k].diedPlace = null; } });
  let text = out.join(" ");
  if (style.lower) text = text.toLowerCase();
  return text;
}

export const STYLES = {
  careful: {},
  lower: { lower: true },
  typed: { lower: true, brackets: true, slips: true },
  rushed: { lower: true, brackets: true, slips: true, noApostrophe: true },
};
