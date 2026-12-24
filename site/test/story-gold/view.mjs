/* WHAT THE READER SAYS, AS ONE PLAIN SHAPE. The page keeps a person in several places (the boxes in g.people, the single-subject route in facts.route, the kin stops in facts.kin, the
   "also named" list, the children listed, the siblings). This folds them into one list of persons, each with events of one small vocabulary, so a gold story's truth can be compared to
   what the reader holds without knowing where the reader keeps it.

   person  { name, given (first word, folded), role, src, events: [ { kind, year, place, cause } ] }
   kinds   born | died | married | lived | moved-to (arrived there) | origin (from there / left there) | other
   cards   the place cards the page would draw (names with country)
   It reads nothing the page does not show; it changes nothing in the reader. */
import { readStory } from "../story-fuzz/score.mjs";
import * as h from "../plan/harness.mjs";

export const fold = (s) => h.A.fold(String(s == null ? "" : s));

/* the page's role words, folded to the truth's vocabulary */
export function normRole(r) {
  r = String(r || "").toLowerCase().replace(/^your\s+/, "").replace(/^(?:their|his|her)\s+/, "");
  /* a possessive chain is read from its LAST noun and its depth: "mother's father" is a grandfather, "father's mother's mother" a great-grandmother, "father's brother" an uncle */
  const chain = r.split(/['\u2019]s\s+/);
  if (chain.length > 1 && chain.slice(0, -1).every((x) => /^(?:father|mother|dad|mum|mom|parent)$/.test(x))) {
    const last = chain[chain.length - 1], depth = chain.length;
    if (/^(?:father|dad|mother|mum|mom)$/.test(last)) { const f = /^(?:father|dad)$/.test(last); return depth === 2 ? (f ? "grandfather" : "grandmother") : depth === 3 ? (f ? "great-grandfather" : "great-grandmother") : (f ? "great-grandfather" : "great-grandmother"); }
    if (/^(?:brother|sister)$/.test(last) && depth === 2) return "psib";
  }
  if (/great/.test(r) && /grand/.test(r)) return /mother|ma\b/.test(r) ? "great-grandmother" : "great-grandfather";
  if (/step/.test(r)) return /mother|mum|mom/.test(r) ? "stepmother" : /father|dad/.test(r) ? "stepfather" : "step";
  if (/half/.test(r)) return "half";
  if (/adopt/.test(r)) return "adoptive";
  if (/brother or sister|aunt|uncle|psib/.test(r)) return "psib";
  if (/grandmother|grandma/.test(r)) return "grandmother";
  if (/grandfather|grandpa/.test(r)) return "grandfather";
  if (/mother|mum|mom/.test(r)) return "mother";
  if (/father|dad/.test(r)) return "father";
  if (/sister|brother|sibling/.test(r)) return "sibling";
  if (/wife|husband|spouse|partner/.test(r)) return "spouse";
  if (/child|son|daughter|kid/.test(r)) return "child";
  if (/^self$|^me$|^you$/.test(r)) return "self";
  return r || "?";
}
/* the truth's relation words, folded the same way (uncle/aunt are "psib": the page cannot tell them from a sibling's line) */
export const truthRole = (r) => normRole(r === "uncle" || r === "aunt" || r === "great-uncle" || r === "great-aunt" ? "psib" : r === "brother" || r === "sister" ? "sibling" : r === "son" || r === "daughter" ? "child" : r === "wife" || r === "husband" ? "spouse" : r);

const placeName = (pl) => { if (!pl) return ""; if (typeof pl === "string") return pl; return pl.row ? pl.row.n : pl.n || pl.name || ""; };
const cleanPlace = (s) => String(s || "").replace(/\s*\([^)]*\)/g, "").trim();

function boxKind(e) {
  const said = e.said || "";
  if (/disappear|vanish|missing/.test((e.type || "") + " " + (e.cause || "") + " " + said)) return "disappeared";
  if (e.type === "born" || (e.type === "lived" && /born/.test(said))) return "born";
  if (e.type === "died") return "died";
  if (e.type === "married") return "married";
  if (e.type === "lived") return /moved/.test(said) ? "moved-to" : /^from$/.test(said) ? "origin" : "lived";
  return "other";
}
function stopKind(s) {
  const said = s.said || "", role = s.role || "";
  if (said === "born" || role === "born") return "born";
  if (said === "died") return "died";
  if (said === "married") return "married";
  if (said === "from" || role === "origin") return "origin";
  if (role === "move" || said === "moved") return "moved-to";
  if (said === "lived" || role === "lived") return "lived";
  return "other";
}

export function view(r) {
  const g = r.g, p = r.p, persons = [];
  const mk = (name, role, src) => { const n = String(name || "").trim(); const o = { name: n, given: fold(n).split(" ")[0] || "", role, src, events: [] }; persons.push(o); return o; };
  const addEv = (o, ev) => { if (!o.events.some((x) => x.kind === ev.kind && fold(x.place) === fold(ev.place) && x.year === ev.year)) o.events.push(ev); };
  const byKey = new Map();
  (g.people || []).forEach((b) => {
    if (b.me || b.key === "ME") return;
    const o = mk(b.name, normRole(b.label || (b.role === "self" ? b.rel : b.role)), "box"); byKey.set(b.key, o);
    (b.events || []).forEach((e) => addEv(o, { kind: boxKind(e), year: e.year || null, place: cleanPlace(placeName(e.place)), cause: e.cause || "" }));
  });
  /* a story about ONE person is drawn as a route; the person is facts.name / facts.rel */
  const f = g.facts || {};
  if ((f.route || []).length) {
    let o = persons.find((x) => x.src === "box" && ((f.name && x.given === fold(f.name).split(" ")[0]) || (!f.name && x.role === normRole(f.rel))));
    if (!o) o = mk(f.name || "", normRole(f.rel), "route");
    f.route.forEach((s) => addEv(o, { kind: stopKind(s), year: s.year || null, until: s.until == null ? null : s.until, place: cleanPlace(s.info ? s.info.name : ""), cause: "" }));
  }
  /* A KIN LINE BELONGS TO A PERSON the way the page's own person card (story-engine.js treeBlock, story-family.js kinOf) decides it: the line's key is the person's, or the person's key is in the
     line's `keys` (a GROUP's line: «Ivan, Robert and Hedviga lived in Senj until 1951, then moved to Johannesburg»: each of them has that journey), or the person has no key and the line's
     label names their role. Reading kin lines by `key` alone lost every group journey, which the page draws on each member's card. */
  const stopEv = (s) => ({ kind: stopKind(s), year: s.year || null, until: s.until == null ? null : s.until, place: cleanPlace(s.info ? s.info.name : ""), cause: "" });
  const cardMatch = (k, b) => (k.key && b.key && k.key === b.key) || (Array.isArray(k.keys) && b.key && k.keys.indexOf(b.key) > -1) || (!b.key && k.label && new RegExp("\\b" + b.role + "\\b", "i").test(k.label));
  (f.kin || []).forEach((k) => {
    const owners = (g.people || []).filter((b) => !(b.me || b.key === "ME") && cardMatch(k, b)).map((b) => persons.find((x) => x.src === "box" && x.name === String(b.name || "").trim()));
    const named = owners.filter(Boolean);
    if (Array.isArray(k.keys) && (named.length || !k.keys.length)) { named.forEach((o) => (k.stops || []).forEach((s) => addEv(o, stopEv(s)))); if (named.length) return; }
    let o = byKey.get(k.key) || persons.find((x) => x.src === "box" && ((k.name && x.given === fold(k.name).split(" ")[0]) || (!k.name && !x.name && x.role === normRole(k.label))));
    if (!o) o = mk(k.name || "", normRole(k.label), "kin");
    (k.stops || []).forEach((s) => addEv(o, stopEv(s)));
  });
  (g.others || p.others || []).forEach((x) => mk(x.name, normRole(x.kin), "other"));
  (f.siblings || []).forEach((x) => mk(x.name, normRole(x.rel || x.label || "sibling"), "sib"));
  (p.kidsListed || []).forEach((x) => mk(x.name, "child", "kid"));
  const cards = r.cards.map((c) => ({ name: c.name, cc: c.cc }));
  /* the page keeps ONE death clause and the «hard times» items for the whole story, not one cause per person: the words of both, for a cause to be found in */
  const life = (p && p.life) || {}, causes = [life.died && life.died.cause, life.died && life.died.clause].concat(((life.groups || []).flatMap((x) => x.items || []))).filter(Boolean).join(" | ");
  return { persons, cards, line: r.line || "", unplaced: r.unplaced || "", doubt: r.doubt ? (r.doubt.what || "") : "", tellable: r.tellable, untold: r.untold || "", causes, plan: r.plan || "" };
}

export async function readView(text) {
  const r = await readStory(text, { plan: true });
  if (r.error) return { error: r.error, persons: [], cards: [], line: "", unplaced: "", doubt: "", causes: "", plan: "" };
  return view(r);
}
