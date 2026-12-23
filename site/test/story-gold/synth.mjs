/* A view that says EXACTLY what a story's truth says (no more), built without the reader: the corpus checks itself with it (every story must pass against its own truth, and none of its
   mustNot lines may hit it), so a contradictory story is caught before it ever blames the reader. Not a reader; just the truth, written in the page's vocabulary. */
import { fold, truthRole } from "./view.mjs";

const KIND = { born: "born", died: "died", married: "married", lived: "lived", from: "origin", "moved-to": "moved-to", "moved-from": "origin", disappeared: "disappeared" };
export function faithfulView(story) {
  const persons = [], cards = [], seen = new Set();
  for (const tp of story.people) {
    const n = tp.count || 1;
    for (let i = 0; i < n; i++) {
      const name = tp.name || "";
      persons.push({ name, given: fold(name).split(" ")[0] || "", role: truthRole(tp.rel), src: "box", id: tp.id, events: story.events.filter((e) => e.who === tp.id).map((e) => ({ kind: KIND[e.kind], year: e.year || null, place: e.place ? e.place.split("|")[0] : "", cause: e.cause ? e.cause.split("|")[0] : "" })) });
    }
  }
  for (const pl of story.places) { const o = typeof pl === "string" ? { n: pl } : pl, k = o.n.split("|")[0]; if (!seen.has(k)) { seen.add(k); cards.push({ name: k, cc: o.cc || "" }); } }
  return { persons, cards, line: "", unplaced: "", doubt: "", tellable: true, untold: "", causes: story.events.map((e) => e.cause || "").join(" | ").replace(/\|/g, " "), plan: "" };
}
