/* THE GOLD CHECK: one story's TRUTH against what the reader holds (view.mjs). The truth is written by hand from the words of the story, as a careful human reader would say it, never
   from what the reader currently does. Nothing here scores: an assertion holds or it does not, and the first one that does not hold is named.

   A story entry:
     id, text, tags[]            the constructions it contains (see README.md)
     ambiguous?: "why"           the words genuinely allow two readings: assert only what is certain
     knownFail?: "reason"        the reader fails this today; the runner FAILS the story if it starts to pass
     people:  [ { id, name|null, rel, count?, anyRole? } ]  who is in the story and how they are related (rel: father, mother, grandfather, grandmother, great-grandfather, great-grandmother,
                                                          child (of the person the story is about), sibling, spouse, uncle, aunt, step, half ...). count: N unnamed people of this kind.
                                                          anyRole: the named person must be on the page, whatever role the page gives them (when the words do not settle the role)
     events:  [ { who, kind, year|null, place|null, cause? } ]   kind: born | married | died | lived | from | moved-to | moved-from | disappeared. place "A|B" = either name (old and new).
                                                          moved-to: the year is the ARRIVAL year, place the destination. moved-from: the year is the DEPARTURE year, place the origin.
                                                          cause: a regex source tested on the reader's cause words (died: "shot|kill")
     places:  [ "Senj" | { n, cc?, card? } ]             every place the page must show a card for (or say it did not recognise)
     mustNot: [ { person:{name?,rel?} } | { event:{who?,kind?|kinds?,place?,year?} } | { card:"X", cc? } ]    things that must not be on the page
     line:    { has:[regex], not:[regex] }               required and forbidden content of the one-line summary
     plan:    { has:[regex], not:[regex] }               the same for the research plan the page builds (JSON text), e.g. the adoption path */
import { fold, truthRole } from "./view.mjs";

const COMPAT = {
  born: ["born"], died: ["died"], married: ["married"], lived: ["lived", "born", "origin"], from: ["origin", "born", "lived"],
  "moved-to": ["moved-to"], "moved-from": ["origin", "lived"], disappeared: ["disappeared"],
};
const STOPNAME = new Set(["and", "or", "the", "a", "an", "of", "in", "to", "but", "with", "who", "was", "were", "my", "his", "her", "their", "they", "he", "she", "we"]);

/* a step- or half-relative is found by name alone (the page has no better word for them); everything else must be bound to the right role */
export const roleOk = (truth, got) => truth === got || truth === "step" || truth === "half" || (truth === "psib" && (got === "sibling" || got === "psib"));
const alts = (s) => String(s || "").split("|").map((x) => fold(x.trim())).filter(Boolean);
const placeIs = (read, want) => { const f = fold(read); if (!f) return false; return alts(want).some((n) => f === n || f.startsWith(n + " ") || f.startsWith(n + ",") || f.startsWith(n + "(")); };
const wordIn = (text, w) => new RegExp("(^|[^\\p{L}])" + fold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^\\p{L}])", "u").test(fold(text));
const evText = (e) => `${e.kind}${e.place ? " " + e.place : ""}${e.year ? " " + e.year : ""}${e.cause ? " (" + e.cause + ")" : ""}`;

function candidates(tp, v) {
  const want = truthRole(tp.rel);
  if (tp.name) {
    const g = fold(tp.name).split(" ")[0], named = v.persons.filter((p) => p.given === g);
    return { named, right: named.filter((p) => roleOk(want, p.role)) };
  }
  const unnamed = v.persons.filter((p) => roleOk(want, p.role));
  return { named: unnamed, right: unnamed };
}

export function checkStory(story, v) {
  const fails = [], fail = (kind, msg) => fails.push({ kind, msg });
  if (v.error) { fail("robustness", "the reader threw: " + v.error); return fails; }
  const byId = {};
  /* people */
  for (const tp of story.people || []) {
    const { named, right: rightRole } = candidates(tp, v), want = truthRole(tp.rel);
    const right = tp.anyRole && tp.name ? named : rightRole;
    byId[tp.id] = right;
    if (tp.anyRole && !tp.name) continue;      /* nobody to look for: the role is open and so is the name */
    if (tp.count) {
      const all = v.persons.filter((p) => roleOk(want, p.role)).length;
      if (all < tp.count) fail("people", `${tp.count} unnamed ${tp.rel}${tp.count > 1 ? "s" : ""} expected, the page holds ${all}`);
      continue;
    }
    if (!right.length) {
      if (tp.name) fail("people", named.length ? `${tp.name} should be the ${tp.rel}; the page binds ${tp.name} as ${[...new Set(named.map((p) => p.role))].join("/")}` : `${tp.name} (${tp.rel}) is not on the page`);
      else fail("people", `no box for the ${tp.rel}; the page holds ${[...new Set(v.persons.map((p) => p.role))].join("/") || "nobody"}`);
    }
  }
  /* events */
  for (const te of story.events || []) {
    const who = (story.people || []).find((x) => x.id === te.who);
    if (!who) { fail("corpus", `event names an unknown person «${te.who}»`); continue; }
    const pool = (byId[te.who] || []).flatMap((p) => p.events), label = `${who.name || "the " + who.rel}`;
    if (!(byId[te.who] || []).length) continue;     /* the person assertion already failed */
    const compat = COMPAT[te.kind] || [te.kind];
    let cands = pool.filter((e) => compat.includes(e.kind) && (!te.place || placeIs(e.place, te.place)));
    if (!cands.length) { fail("events", `${label}: ${te.kind}${te.place ? " " + te.place.split("|")[0] : ""}${te.year ? " " + te.year : ""} is not on the page (it holds: ${pool.map(evText).join("; ") || "no events"})`); continue; }
    /* «lived in Senj until 1951» is a departure in 1951: the page keeps the year as `until` on the stop, which is the year of leaving */
    if (te.year && !cands.some((e) => e.year === te.year || (te.kind === "moved-from" && e.until === te.year))) { fail("events", `${label}: ${te.kind}${te.place ? " " + te.place.split("|")[0] : ""} should be ${te.year}; the page says ${cands.map((e) => e.year || "no year").join("/")}`); continue; }
    if (te.cause && !cands.some((e) => new RegExp(te.cause, "i").test(e.cause || "")) && !new RegExp(te.cause, "i").test(v.causes || "")) fail("events", `${label}: ${te.kind} should carry the cause «${te.cause}»; the page says ${cands.map((e) => e.cause).filter(Boolean).join("/") || v.causes || "none"}`);
  }
  /* places */
  for (const pl of story.places || []) {
    const o = typeof pl === "string" ? { n: pl } : pl, cards = v.cards.filter((c) => placeIs(c.name, o.n));
    const noted = fold(v.unplaced).includes(fold(alts(o.n)[0] || ""));
    if (!cards.length && (!noted || o.card)) { fail("places", `${o.n.split("|")[0]} has no card${noted ? " (only a note)" : " and no note"}; the page draws ${v.cards.map((c) => c.name + "/" + c.cc).join(", ") || "no cards"}`); continue; }
    if (o.cc && cards.length && !cards.some((c) => c.cc === o.cc)) fail("places", `${o.n.split("|")[0]} is read in ${cards.map((c) => c.cc).join("/")}, not ${o.cc}`);
  }
  /* must not */
  for (const m of story.mustNot || []) {
    if (m.person) {
      const g = m.person.name ? fold(m.person.name).split(" ")[0] : null, want = m.person.rel ? truthRole(m.person.rel) : null;
      const hit = v.persons.find((p) => (!g || p.given === g) && (!want || roleOk(want, p.role)));
      if (hit) fail("mustNot", `must not hold ${m.person.name || ""}${m.person.rel ? " as " + m.person.rel : ""}; the page has ${hit.name || "an unnamed"} ${hit.role}`);
    } else if (m.event) {
      const me = m.event, who = me.who ? (story.people || []).find((x) => x.id === me.who) : null;
      let pool = v.persons;
      if (who) { const g = who.name ? fold(who.name).split(" ")[0] : null; pool = v.persons.filter((p) => (g ? p.given === g : roleOk(truthRole(who.rel), p.role))); }
      const kinds = me.kinds || (me.kind ? [].concat(COMPAT[me.kind] || me.kind) : null);
      const hit = pool.flatMap((p) => p.events.map((e) => ({ p, e }))).find(({ e }) => (!kinds || kinds.includes(e.kind)) && (!me.place || placeIs(e.place, me.place)) && (!me.year || e.year === me.year) && (!me.hasYear || e.year));
      if (hit) fail("mustNot", `must not hold ${who ? (who.name || who.rel) + ": " : ""}${evText(hit.e)}; it is on ${hit.p.name || "the " + hit.p.role}`);
    } else if (m.card) {
      const hit = v.cards.find((c) => placeIs(c.name, m.card) && (!m.cc || c.cc === m.cc));
      if (hit) fail("mustNot", `must not draw a card for ${m.card}${m.cc ? "/" + m.cc : ""}; the page draws ${hit.name}/${hit.cc}`);
    }
  }
  /* the one-line summary */
  const ln = story.line || {};
  for (const re of ln.has || []) if (!new RegExp(re, "i").test(v.line)) fail("line", `the summary should match /${re}/; it says «${v.line}»`);
  for (const re of ln.not || []) if (new RegExp(re, "i").test(v.line)) fail("line", `the summary must not match /${re}/; it says «${v.line}»`);
  const pl = story.plan || {};
  for (const re of pl.has || []) if (!new RegExp(re, "i").test(v.plan)) fail("plan", `the research plan should match /${re}/`);
  for (const re of pl.not || []) if (new RegExp(re, "i").test(v.plan)) fail("plan", `the research plan must not match /${re}/`);
  /* implicit: the page never invents a person or keeps a junk word as a name */
  for (const p of v.persons) {
    if (!p.name) continue;
    const toks = fold(p.name).split(" ");
    if (toks.some((t) => STOPNAME.has(t))) fail("implicit", `the page keeps «${p.name}» as a person's name (${p.role})`);
    else if (!toks.every((t) => wordIn(story.text, t))) fail("implicit", `the page invents a person «${p.name}» (${p.role}) who is not in the story`);
  }
  return fails;
}
