/* SCORES THE STORY READER AGAINST A KEYED CORPUS. Not part of npm test (needs the built data, like the rest of this folder).
   node test/stress/score-corpus.mjs DIR_OR_FILE [json] [canon] [v]   ("canon" reads the KEY written back out as one-fact sentences by public/js/story-facts.js: the ceiling for an AI step that is perfect)      each story is {id,style,traps,text,teller,people[],events[]}; see the key shape below.
   For every story it reads the text the way the page does (story-kin rewording, then the parser), and checks the key against what came out:
     person   every person the key names (by first name) or identifies by relation must be among the reading's people
     event    every {who, place, year} must be on that person: the place on one of their events (or, for the lead, on the route) and the year with it
     wrong    a place the reading hangs on a person whom the key does not give that place to (a fact on the wrong card)
   It asserts nothing; it is the measuring stick the "story reader is lossy" work is steered by. Key shape:
     people [{id,name|null,rel,side,note}], events [{who,type,place|null,year|null,age|null,with|null}] (rel is to the teller; "self-subject" = a story told of one ancestor) */
import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { F, A, ctx, parse } from "./ctx.mjs";
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const kin = (() => { const w = {}; new Function("window", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(w); return w.raStoryKin; })();
const fold = (s) => A.fold(String(s == null ? "" : s));
const placeKey = (n) => fold(String(n || "").replace(/\s*\(.*$/, ""));
const target = process.argv[2], asJson = process.argv.includes("json"), canon = process.argv.includes("canon");
const factsDir = (process.argv.find((a) => a.startsWith("facts=")) || "").slice(6);
const FACTS = canon || factsDir ? (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(SITE, "public/js/story-facts.js"), "utf8"))(m); return m.exports; })() : null;
const files = fs.statSync(target).isDirectory() ? fs.readdirSync(target).filter((f) => f.endsWith(".json")).map((f) => path.join(target, f)) : [target];
let stories = files.flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")));
const dropped = { people: 0, places: 0, years: 0 }, noFacts = [];
/* facts=DIR: each story's facts (DIR/<id>.json, written by the AI step) are CHECKED against the typed text (story-facts.verify), written as one-fact sentences, then read */
const factsText = (s) => { const f = path.join(factsDir, s.id + ".json"); if (!fs.existsSync(f)) return null; let j; try { j = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } const v = FACTS.verify(j, s.text); for (const d of v.dropped) { if (/name/.test(d.why)) dropped.people++; else if (/place/.test(d.why)) dropped.places++; else dropped.years++; } return FACTS.render(v); };
if (factsDir) { stories = stories.filter((s) => { const ok = fs.existsSync(path.join(factsDir, s.id + ".json")); if (!ok) noFacts.push(s.id); return ok; }); }

const ROLE = { father: ["father"], mother: ["mother"], grandfather: ["grandfather"], grandmother: ["grandmother"], spouse: ["spouse", "partner"], son: ["child"], daughter: ["child"], brother: ["sibling", "brother"], sister: ["sibling", "sister"], uncle: ["psib"], aunt: ["psib"], self: ["self"], "self-subject": ["self"] };
function read(text) {
  const rw = kin.rewrite(text, (w) => !!ctx.given[A.fold(w)], (plain) => !!(F.takesFamily && F.takesFamily(plain, ctx)));
  return parse(rw.changed ? rw.text : text);
}
function evPlaces(p) { return (p.events || []).filter((e) => e.place && e.place.row).map((e) => ({ k: placeKey(e.place.row.n), y: e.year || null })); }

const out = [], sum = { stories: 0, persons: 0, personsFound: 0, events: 0, eventsFound: 0, wrong: 0, crashed: 0 }, byTrap = {}, byStyle = {};
for (const s of stories) {
  let p; try { p = read(factsDir ? (factsText(s) || s.text) : canon ? FACTS.render({ people: s.people, events: s.events }) : s.text); } catch (e) { sum.crashed++; out.push({ id: s.id, crashed: String(e).slice(0, 100) }); continue; }
  /* the reading keeps relatives in four lists: people (the line up and down), siblings, others (named kin off the line: brother, uncle, a nephew) and kin (relatives with a route) */
  const asPerson = (x, role, evs) => ({ x: { name: x.name, events: evs || [] }, name: fold(String(x.name || "").split(/\s+/)[0]), role });
  const parsed = (p.people || []).map((x) => ({ x, name: fold((x.name || "").split(/\s+/)[0]), role: x.role }))
    .concat((p.siblings || []).filter((x) => x.name).map((x) => asPerson(x, x.rel)))
    .concat((p.others || []).filter((x) => x.name).map((x) => asPerson(x, x.kin)))
    .concat((p.kin || []).filter((x) => x.name).map((x) => asPerson(x, x.label && /uncle|aunt/.test(x.label) ? "psib" : "kin", (x.stops || []).filter((st) => st.row).map((st) => ({ type: "lived", year: st.year || null, place: { row: st.row } })))))
    .concat((p.kidsListed || []).filter((x) => x.name).map((x) => asPerson(x, "child")));
  const route = (p.stops || []).map((st) => ({ k: placeKey(st.row && st.row.n), y: st.year || null }));
  const used = new Set(), match = {};
  const keyPeople = s.people.slice().sort((a, b) => (b.name ? 1 : 0) - (a.name ? 1 : 0));
  for (const kp of keyPeople) {
    let hit = null;
    if (kp.name) hit = parsed.find((q) => !used.has(q) && q.name && q.name === fold(kp.name.split(/\s+/)[0]));
    if (!hit) { const roles = ROLE[kp.rel] || []; hit = parsed.find((q) => !used.has(q) && !q.name && roles.includes(q.role)) || (kp.name ? null : parsed.find((q) => !used.has(q) && roles.includes(q.role))); }
    if (!hit && (kp.rel === "self" || kp.rel === "self-subject")) hit = parsed.find((q) => !used.has(q) && q.role === "self");
    if (hit) { used.add(hit); match[kp.id] = hit; }
  }
  const missing = [], missedEv = [], wrong = [];
  for (const kp of s.people) { if (kp.rel === "other" && !kp.name) continue; sum.persons++; if (match[kp.id]) sum.personsFound++; else missing.push((kp.name || "(" + kp.rel + ")")); }
  const keyPlaceBy = {};
  for (const e of s.events) if (e.place) (keyPlaceBy[e.who] ||= new Set()).add(placeKey(e.place));
  for (const e of s.events) {
    if (!e.place && !e.year) continue;
    if (e.type === "met" && !e.place) continue;   /* a meeting is not an event the reading keeps (no card has "met"); the year it names is still read into the marriage */
    sum.events++; const m = match[e.who];
    if (!m) { missedEv.push(e.who + " " + (e.place || "") + " " + (e.year || "") + " (no person)"); continue; }
    const have = evPlaces(m.x).concat(m.role === "self" ? route : []);
    const ok = e.place ? have.some((h) => h.k && (h.k === placeKey(e.place) || h.k.startsWith(placeKey(e.place)) || placeKey(e.place).startsWith(h.k)) && (!e.year || !h.y || h.y === e.year)) : (m.x.events || []).some((h) => h.year === e.year);
    if (ok) sum.eventsFound++; else missedEv.push((s.people.find((q) => q.id === e.who) || {}).name + "/" + e.who + " " + e.type + " " + (e.place || "") + " " + (e.year || ""));
  }
  for (const kp of s.people) {
    const m = match[kp.id]; if (!m) continue;
    for (const h of evPlaces(m.x)) if (h.k && ![...(keyPlaceBy[kp.id] || [])].some((k) => h.k === k || h.k.startsWith(k) || k.startsWith(h.k))) { wrong.push((kp.name || kp.rel) + " has " + h.k); sum.wrong++; }
  }
  sum.stories++;
  const r = { id: s.id, style: s.style, traps: s.traps || [], missing, missedEv, wrong };
  r.full = !missing.length && !missedEv.length && !wrong.length; out.push(r);
  for (const t of [...(s.traps || [])]) { const b = (byTrap[t] ||= { n: 0, full: 0 }); b.n++; if (r.full) b.full++; }
  const b2 = (byStyle[s.style] ||= { n: 0, full: 0 }); b2.n++; if (r.full) b2.full++;
}
const pc = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "-");
if (asJson) { console.log(JSON.stringify({ sum, byTrap, byStyle, out })); process.exit(0); }
console.log("stories " + sum.stories + " (crashed " + sum.crashed + ") | people found " + sum.personsFound + "/" + sum.persons + " " + pc(sum.personsFound, sum.persons) + " | key events found " + sum.eventsFound + "/" + sum.events + " " + pc(sum.eventsFound, sum.events) + " | facts on the wrong card " + sum.wrong + " | stories read completely right " + out.filter((r) => r.full).length + "/" + sum.stories);
console.log("by style:", Object.entries(byStyle).map(([k, v]) => k + " " + v.full + "/" + v.n).join(", "));
console.log("by trap:", Object.entries(byTrap).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => k + " " + v.full + "/" + v.n).join(", "));
if (factsDir) console.log("the check dropped what the text did not support: " + dropped.people + " names, " + dropped.places + " places, " + dropped.years + " years" + (noFacts.length ? " | stories with no facts file: " + noFacts.length : ""));
if (process.argv.includes("v")) for (const r of out.filter((r) => !r.full).slice(0, 60)) console.log(r.id, "| missing:", (r.missing || []).join(","), "| lost:", (r.missedEv || []).slice(0, 4).join("; "), "| wrong:", (r.wrong || []).slice(0, 3).join("; "));
