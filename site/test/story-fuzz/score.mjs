/* THE SCOREBOARD. Reads a story the way the page does (story-kin rewrite, the reader, the gather, the check with the page's options, unplacedNote, the plan) and marks the result against
   the ledger the renderer kept. It changes nothing in the reader. Every failure carries a short SIGNATURE ("death place read as arrival") so failures cluster; run.mjs counts the
   clusters and shrinks one story per cluster. What is measured is stated in README.md; in short: what the story TOLD, nothing it left out. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "../plan/harness.mjs";
import { PLACES, HAMLETS, accepted } from "./places.mjs";
import { placeById } from "./model.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f, deps) => { const m = { exports: {}, deps }; new Function("module", fs.readFileSync(path.join(here, "../../public/js", f), "utf8"))(m); return m.exports; };
const Kin = load("story-kin.js"), Check = load("story-check.js"), Todo = load("story-todo.js");
const TODO_DEPS = { base: "/", spansOf: () => [], providers: [], archives: [], cemeteries: null, mort: null, pickVolumes: () => [] };
const fold = (s) => h.A.fold(String(s == null ? "" : s));
const isGiven = (w) => !!h.ctx.given[h.A.fold(w)];
const CHECK_OPTS = { gloss: (t) => h.F.glossForeign(t), countries: h.ctx.countries, isPlace: (k) => !!(h.ctx.map[k] && h.ctx.map[k].length), isGiven: (k) => !!h.ctx.given[k] };

/* ---------- reading, exactly as test/story-usecases.test.js does ---------- */
export async function readStory(text, { plan = true } = {}) {
  const t0 = Date.now(), out = { ms: 0, error: null };
  try {
    const rw = Kin.rewrite(text, isGiven, () => false), t = rw.changed ? rw.text : text;
    const { p, g } = await h.read(t);
    out.t = t; out.p = p; out.g = g;
    /* the page's own gate (story-page.js tellable): a story with no place and no named person draws nothing, shows the generic hint instead of the line, and runs no check */
    const placed = !!(p.from || (p.kin && p.kin.length) || (p.people || []).some((x) => x.sought));
    out.tellable = placed || (p.people || []).some((x) => x.name && !x.me);
    out.untold = out.tellable ? "" : h.F.untold(t, h.ctx);
    out.line = out.tellable ? h.F.lede(g.facts, g.people) : "";
    out.cards = [].concat((g.facts.route || []).map((x) => x.info), ...(g.facts.kin || []).map((k) => (k.stops || []).map((s) => s.info))).filter(Boolean);
    try { out.check = out.tellable ? Check.check(t, p, CHECK_OPTS) : null; } catch (e) { out.checkError = String(e && e.message || e); out.check = null; }
    try { out.unplaced = h.F.unplacedNote(t, out.check); } catch (e) { out.unplaced = ""; out.noteError = String(e && e.message || e); }
    out.doubt = out.check && out.check.confidence === "low" ? (out.check.problems || []).filter((x) => x.severity !== "info")[0] || null : null;
    if (plan) { try { out.plan = JSON.stringify(Todo.build(g, { ...TODO_DEPS, text: t })); } catch (e) { out.planError = String(e && e.message || e); } }
  } catch (e) { out.error = String(e && e.stack || e).split("\n").slice(0, 3).join(" | "); }
  out.ms = Date.now() - t0;
  return out;
}

/* ---------- roles ---------- */
const norm = (r) => {
  r = String(r || "").toLowerCase().replace(/^your\s+/, "");
  /* a possessive chain is read from its last noun and its depth: "mother's father" is a grandfather, "father's mother's mother" a great-grandmother, "father's brother" an uncle (the page's label was right; the scoreboard read the first noun) */
  const chain = r.split(/['\u2019]s\s+/);
  if (chain.length > 1 && chain.slice(0, -1).every((x) => /^(?:father|mother|dad|mum|mom|parent)$/.test(x))) {
    const last = chain[chain.length - 1], f = /^(?:father|dad)$/.test(last);
    if (/^(?:father|dad|mother|mum|mom)$/.test(last)) return chain.length === 2 ? (f ? "grandfather" : "grandmother") : (f ? "great-grandfather" : "great-grandmother");
    if (/^(?:brother|sister)$/.test(last) && chain.length === 2) return "psib";
  }
  if (/great/.test(r) && /grand/.test(r)) return /mother/.test(r) ? "great-grandmother" : "great-grandfather";
  if (/step/.test(r)) return "step";
  if (/half/.test(r)) return "half";
  if (/brother or sister|aunt|uncle|psib/.test(r)) return "psib";
  if (/grandmother|grandma/.test(r)) return "grandmother";
  if (/grandfather|grandpa/.test(r)) return "grandfather";
  if (/mother|mum|mom/.test(r)) return "mother";
  if (/father|dad/.test(r)) return "father";
  if (/sister|brother|sibling/.test(r)) return "sibling";
  if (/wife|husband|spouse|partner/.test(r)) return "spouse";
  if (/child|son|daughter/.test(r)) return "child";
  return r || "?";
};
const truthRole = (r) => norm(r === "uncle" || r === "aunt" ? "psib" : r);
const roleMatches = (truth, got) => truth === got || (truth === "psib" && (got === "sibling" || got === "child")) || truth === "step" || truth === "half";

/* ---------- what the reader found ---------- */
function readerPersons(r) {
  const g = r.g, p = r.p, out = [];
  const seen = new Set();
  const push = (name, role, events, src) => { const n = String(name || "").trim(), k = fold(n) + "|" + role + "|" + src; if (seen.has(k)) return; seen.add(k); out.push({ name: n, given: fold(n).split(" ")[0] || "", role, events: events || [], src }); };
  /* a story about ONE person: the page draws it as a route, and the person is the story's subject (facts.name, facts.rel) */
  const stopType = (s) => (s.said === "born" || s.role === "born" ? "born" : s.said === "died" ? "died" : s.said === "married" ? "married" : "lived");
  const stopEv = (s) => ({ type: stopType(s), year: s.year || null, place: s.info ? s.info.name : "" });
  if ((g.facts.route || []).length) push(g.facts.name || "", norm(g.facts.rel), g.facts.route.map(stopEv), "box");
  (g.people || []).forEach((b) => { if (b.me || b.key === "ME") return; const role = norm(b.label || (b.role === "self" ? b.rel : b.role)); push(b.name, role, b.events || [], "box"); });
  (g.others || p.others || []).forEach((o) => push(o.name, norm(o.kin), [], "other"));
  ((g.facts && g.facts.siblings) || []).forEach((o) => push(o.name, norm(o.rel || o.label), [], "sib"));
  (p.kidsListed || []).forEach((o) => push(o.name, "child", [], "kid"));
  ((g.facts && g.facts.kin) || []).forEach((k) => push(k.name, norm(k.label), (k.stops || []).map(stopEv), "kin"));
  return out;
}
const evPlace = (e) => { const pl = e.place; if (!pl) return ""; return typeof pl === "string" ? pl : pl.row ? pl.row.n : pl.n || pl.name || ""; };
const evType = (e) => (e.type === "lived" && /born/.test(e.said || "") ? "born" : e.type);

/* ---------- what was told ---------- */
function toldPlaces(L) {
  const tp = new Map();
  const add = (key, ev, role) => {
    if (!key) return;
    let o = tp.get(key);
    if (!o) {
      const hamlet = key.startsWith("h:"), pl = hamlet ? null : placeById(key);
      o = { key, hamlet, word: hamlet ? key.slice(2) : null, names: hamlet ? [fold(key.slice(2))] : accepted(pl).map(fold), cc: pl ? pl.cc : null, ambig: !!(pl && pl.ambig), kind: pl && pl.kind, qual: false, corrupt: true, roles: new Set(), quals: pl && pl.q ? pl.q.map(fold) : [] };
      tp.set(key, o);
    }
    o.qual = o.qual || !!ev.qual; o.corrupt = o.corrupt && !!ev.corrupt; o.roles.add(role);
  };
  for (const e of L.events) { add(e.pl, e, e.kind); add(e.from, e, "from"); add(e.to, e, "to"); }
  return tp;
}
const nameRe = (n) => new RegExp("(^|[^\\p{L}])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=$|[^\\p{L}])", "u");
const cardMatches = (card, names) => { const f = fold(card.name || ""); return names.some((n) => f === n || f.startsWith(n + " ") || f.startsWith(n + ",") || f.startsWith(n + "(")); };
const words = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(the|and|of|saint|army)$/.test(w));
const lev = (a, b) => { const m = a.length, n = b.length; if (Math.abs(m - n) > 3) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };

/* ---------- the score of one story ---------- */
export function newCounts() {
  const c = {}; for (const k of ["personRecall", "personPrecision", "roleBind", "placeRecall", "placePrecision", "country", "direction", "attribution", "hamletReported", "decoyClean", "noDoubt", "fullyReadNoDoubt", "adoptionPath", "decreeRight", "ambigUnqualCountry", "personRecallUnknown", "personRecallKnown", "deathKept", "disappearanceKept", "stayNotArrival"]) c[k] = [0, 0]; c.stories = 0; c.crash = 0; c.slow = 0; c.cleanStories = 0; return c;
}
const tally = (c, k, ok) => { c[k][1]++; if (ok) c[k][0]++; };

export async function scoreStory(story, r, counts) {
  const L = story.told, fails = [], C = counts || newCounts();
  const fail = (cat, sig, detail) => fails.push({ cat, sig, detail: detail || "" });
  C.stories++;
  if (r.error) { C.crash++; fail("robustness", "reader threw an exception", r.error); return { fails, r }; }
  if (r.ms > 3000) { C.slow++; fail("robustness", "read took over 3 seconds", r.ms + " ms"); }
  if (r.checkError) fail("robustness", "story-check threw", r.checkError);
  if (r.noteError) fail("robustness", "unplacedNote threw", r.noteError);
  if (r.planError) fail("robustness", "plan build threw", r.planError);
  const TP = toldPlaces(L), RP = readerPersons(r);
  const flagged = [];   /* words the page says it did not recognise */
  const unq = r.unplaced ? [...r.unplaced.split(/ as (?:a )?places?\b/)[0].matchAll(/\u201c([^\u201d]+)\u201d/g)].map((m) => m[1]).filter((w, i, a) => a.indexOf(w) === i) : [];
  unq.forEach((w) => flagged.push({ w, via: "note" }));
  const doubtWords = r.doubt && r.doubt.words ? r.doubt.words : [];
  const flaggedFold = flagged.map((x) => fold(x.w));      /* what the page SAYS it did not recognise: the status note's words */

  /* -- places -- */
  let allPlacesRight = true;
  const matchedCards = new Set();
  for (const o of TP.values()) {
    const cs = r.cards.filter((cd) => cardMatches(cd, o.names));
    cs.forEach((cd) => matchedCards.add(cd));
    if (o.hamlet) {
      const hw = fold(o.word).split(" "), said = flaggedFold.some((f) => f === fold(o.word) || hw.includes(f));      /* the whole name, or one word of it */
      if (!o.corrupt) tally(C, "hamletReported", said);
      if (cs.length) { fail("places", "unknown hamlet given a card on the map", o.word + " -> " + cs.map((x) => x.name + "/" + x.cc)); allPlacesRight = false; }
      else if (!o.corrupt && !said) { fail("places", r.tellable ? "unknown hamlet dropped without a word" : "story with only an unknown hamlet: the generic hint, the hamlet not named", o.word); allPlacesRight = false; }
      continue;
    }
    if (o.corrupt) continue;      /* every mention was typed with a typo: not asked for */
    const noted = flaggedFold.some((f) => o.names.some((n) => f === n));
    tally(C, "placeRecall", cs.length > 0 || noted);
    if (!cs.length && !noted) {
      const role = [...o.roles].map((x) => (x === "to" ? "move-to" : x === "from" ? "move-from" : x)).sort().join("+");
      fail("places", `told place has no card and no note (${[...o.roles].includes("to") ? "move destination" : [...o.roles].includes("from") ? "move origin" : role})`, o.names[0]); allPlacesRight = false;
    }
    if (cs.length) {
      const okCc = cs.some((cd) => cd.cc === o.cc);
      if (!o.ambig || o.qual) { tally(C, "country", okCc); if (!okCc) { fail("places", o.ambig ? "ambiguous place given the wrong country though the story qualified it" : "place read in the wrong country", `${o.names[0]}: told ${o.cc}, read ${cs.map((x) => x.cc).join("/")}`); allPlacesRight = false; } }
      else tally(C, "ambigUnqualCountry", okCc);
    }
  }
  /* cards that match nothing told */
  const qualNames = [...TP.values()].flatMap((o) => o.quals || []);
  const toldNames = [...TP.values()].flatMap((o) => o.names).concat(qualNames);
  const decoyWords = new Map(); L.decoys.forEach((d) => words(d.text).forEach((w) => decoyWords.set(w, d.kind)));
  const personWords = new Map(); L.persons.forEach((p) => { if (p.given) personWords.set(fold(p.given), p); if (p.surname) personWords.set(fold(p.surname), p); });
  /* a real place the story names, but spelt as a typo, may still match something close: allow within 2 edits */
  const cardOk = (cd) => matchedCards.has(cd) || cardMatches(cd, toldNames) || [...TP.values()].some((o) => o.corrupt && o.names.some((n) => lev(fold(cd.name).split(",")[0], n) <= 2));
  const seenCard = new Set();
  for (const cd of r.cards) {
    const f = fold(cd.name); if (seenCard.has(f + cd.cc)) continue; seenCard.add(f + cd.cc);
    const ok = cardOk(cd); tally(C, "placePrecision", ok);
    if (!ok) {
      const ws = words(cd.name), dk = ws.map((w) => decoyWords.get(w)).find(Boolean), pn = ws.some((w) => personWords.has(w)) || [...personWords.keys()].some((k) => f.startsWith(k));
      const sig = dk ? `${dk === "org" || dk === "regiment" ? "army or navy" : dk} read as a place and put on the map` : pn ? "a person's name read as a place and put on the map" : "a place never told was put on the map";
      fail("places", sig, `${cd.name}/${cd.cc}`); allPlacesRight = false;
    }
  }

  /* -- persons -- */
  let personsOk = true;
  const toldNamed = L.persons.filter((p) => p.named && p.given);
  const toldGiven = new Set(toldNamed.map((p) => fold(p.given)));
  for (const p of L.persons) {
    if (p.pid === "ME" || p.kid && !p.named) continue;
    const wants = truthRole(p.role);
    if (p.named && p.given && !p.nameCorrupt) {
      const gi = fold(p.given), hit = RP.filter((x) => x.given === gi || fold(x.name).startsWith(gi + " ") || fold(x.name) === gi);
      tally(C, "personRecall", hit.length > 0);
      if (p.unknown !== undefined) tally(C, p.unknown ? "personRecallUnknown" : "personRecallKnown", hit.length > 0);      /* the new shapes mark a given name the catalogue does not hold */
      if (!hit.length) { personsOk = false; fail("persons", `named person not found (${p.role}${p.unknown ? ", a name the catalogue does not hold" : ""})`, p.given + (p.surname ? " " + p.surname : "")); continue; }
      const bound = hit.some((x) => roleMatches(wants, x.role));
      if (wants !== "step" && wants !== "half") { tally(C, "roleBind", bound); if (!bound) { personsOk = false; fail("persons", `named person bound to the wrong role (told ${p.role}, read ${[...new Set(hit.map((x) => x.role))].join("/")})`, `${p.given} ${p.surname || ""}`.trim()); } }
    } else if (!p.named) {
      /* an unnamed person told with a place or a year: found when the reader holds a box of that role with events */
      const real = (k) => k && !k.startsWith("h:");
      const told = L.events.some((e) => e.pid === p.pid && ((!e.corrupt && (real(e.pl) || real(e.from) || real(e.to))) || (e.year && e.exact)));
      if (!told) continue;
      const hit = RP.some((x) => roleMatches(wants, x.role) && (x.events || []).length > 0);
      tally(C, "personRecall", hit);
      if (!hit) { personsOk = false; fail("persons", `unnamed ${p.role} told with a place has no box with events`, p.role); }
    }
  }
  const toldRoles = new Set(L.persons.map((p) => truthRole(p.role)));
  const fakeNames = new Set();
  for (const x of RP) {
    if (!x.name) continue;
    const w = fold(x.name).split(" "), isTold = w.some((t) => toldGiven.has(t)) || L.persons.some((p) => p.surname && fold(x.name).includes(fold(p.surname)) && p.nameCorrupt) || L.persons.some((p) => p.nameCorrupt && p.given && lev(w[0], fold(p.given)) <= 2);
    const k = fold(x.name); if (fakeNames.has(k)) continue; fakeNames.add(k);
    tally(C, "personPrecision", isTold);
    if (!isTold) {
      personsOk = false;
      const placeWord = [...TP.values()].some((o) => o.names.some((n) => w.includes(n) || k.includes(n))), dk = w.map((t) => decoyWords.get(t)).find(Boolean);
      fail("persons", dk ? `${dk === "org" || dk === "regiment" ? "army or navy" : dk} read as a person` : placeWord ? "a place read as a person's name" : "a person never told appears in the family", x.name + " (" + x.role + ")");
    }
  }

  /* -- attribution: born and died places in the right person's box -- */
  for (const p of L.persons) {
    if (p.pid === "ME" || p.kid) continue;
    const wants = truthRole(p.role), gi = p.named && p.given ? fold(p.given) : null;
    const boxes = RP.filter((x) => x.src === "box" && (gi ? x.given === gi : roleMatches(wants, x.role) && x.events.length));
    if (!boxes.length) continue;
    for (const kind of ["born", "died"]) {
      const ev = L.events.find((e) => e.pid === p.pid && e.kind === kind && e.pl && !e.corrupt && !e.pl.startsWith("h:"));
      if (!ev) continue;
      const names = TP.get(ev.pl).names, hasPlace = (x) => x.events.some((e) => evType(e) === kind && names.some((n) => fold(evPlace(e)) === n || fold(evPlace(e)).startsWith(n + " ")));
      const right = boxes.some(hasPlace);
      tally(C, "attribution", right);
      if (!right) {
        const other = RP.some((x) => x.src === "box" && !boxes.includes(x) && hasPlace(x)), wrongPlace = boxes.some((x) => x.events.some((e) => evType(e) === kind && evPlace(e))), otherKind = boxes.some((x) => x.events.some((e) => evType(e) !== kind && names.some((n) => fold(evPlace(e)) === n)));
        fail("attribution", other ? `${kind} place given to another person` : wrongPlace ? `${kind} place read as a different place` : otherKind ? `${kind} place kept under another kind of event` : `${kind} place missing from the person's box`, `${p.role} ${p.given || ""}`.trim());
        personsOk = false;
      }
      const yr = ev.exact && ev.year ? boxes.some((x) => x.events.some((e) => evType(e) === kind && e.year === ev.year)) : null;
      if (right && yr === false && boxes.some((x) => x.events.some((e) => evType(e) === kind && e.year && e.year !== ev.year))) fail("attribution", `${kind} year read as another year`, `${ev.year}`);
    }
  }

  /* -- the new shapes: a death with no place is kept as a death; a disappearance is not read as a death -- */
  for (const e of L.events.filter((x) => x.kind === "died" && x.cause !== undefined && x.pid && x.pid !== "ME")) {
    const p = L.persons.find((x) => x.pid === e.pid); if (!p) continue;
    const gi = p.named && p.given ? fold(p.given) : null, boxes = RP.filter((x) => (gi ? x.given === gi : roleMatches(truthRole(p.role), x.role) && x.src === "box"));
    const kept = boxes.some((x) => x.events.some((v) => evType(v) === "died")); tally(C, "deathKept", kept);
    if (!kept) { personsOk = false; fail("attribution", e.pl ? "violent death with a place not kept as a death" : "death by violence with no place dropped (not kept as a death)", `${p.role} ${p.given || ""} ${e.cause}`.trim()); }
  }
  for (const e of L.events.filter((x) => x.kind === "disappeared")) {
    const p = L.persons.find((x) => x.pid === e.pid); if (!p) continue;
    const gi = p.named && p.given ? fold(p.given) : null, boxes = RP.filter((x) => (gi ? x.given === gi : roleMatches(truthRole(p.role), x.role) && x.src === "box"));
    const asDeath = boxes.some((x) => x.events.some((v) => evType(v) === "died")); tally(C, "disappearanceKept", !asDeath);
    if (asDeath) { personsOk = false; fail("attribution", "disappearance read as a death", `${p.role} ${p.given || ""}`.trim()); }
  }

  /* -- direction and attribution in the summary line -- */
  const line = r.line || "";
  const isMove = (e) => e.kind === "moved";
  const claims = [];
  /* the line may hold several people: "Your grandfather: ...; your grandmother: ..." — each part is judged against its own role */
  const parts = line.split(/;\s+(?=your )/i).map((seg) => { const m = seg.match(/^(?:Your ([^:]+)|An adoption story|Places of origin told):\s*/i); return { body: seg.replace(/^(?:Your [^:]+|An adoption story|Places of origin told):\s*/i, ""), prefixRole: m && m[1] ? norm(m[1]) : null }; });
  const lineEventsOf = (pr) => { const restrict = pr ? L.persons.filter((p) => truthRole(p.role) === pr).map((p) => p.pid) : []; return { restrict, evs: L.events.filter((e) => !restrict.length || restrict.includes(e.pid) || e.pid == null) }; };
  let offset = 0;
  const partClaims = parts.map((part) => {
    const out = [], foldBody = fold(part.body);
    for (const o of TP.values()) {
      for (const n of o.names) {
        const re = nameRe(n); let m; const g2 = new RegExp(re.source, "gu");
        while ((m = g2.exec(foldBody))) {
          const at = m.index + m[1].length, ctx = foldBody.slice(Math.max(0, at - 30), at), after = foldBody.slice(at + n.length, at + n.length + 14);
          const yr = (after.match(/^[^,;.]{0,6}?(\d{4})/) || [])[1];
          let role = "lived";
          if (/\bborn in $/.test(ctx)) role = "born"; else if (/(died|passed away) in $/.test(ctx)) role = "died"; else if (/married in $/.test(ctx)) role = "married";
          else if (/(arriving in|moved to|moved on to|then to|emigrated to|went to|, then|\bthen|\bto) $/.test(ctx) && !/from $/.test(ctx)) role = "arrival"; else if (/\bfrom $/.test(ctx)) role = "from";
          out.push({ key: o.key, role, year: yr ? +yr : null, at: offset + at, name: n, pr: part.prefixRole });
          break;
        }
      }
    }
    offset += foldBody.length + 10;
    return out;
  });
  partClaims.forEach((pc) => claims.push(...pc));
  for (const c of claims) {
    const { restrict, evs: lineEvents } = lineEventsOf(c.pr);
    const evs = lineEvents.filter((e) => e.pl === c.key || e.from === c.key || e.to === c.key);
    const has = (f) => evs.some(f);
    let ok = true, sig = "";
    if (c.role === "arrival") { ok = has((e) => (isMove(e) && e.to === c.key) || e.kind === "lived" || e.kind === "meet"); const stayedHere = has((e) => e.kind === "stayed"); if (stayedHere) tally(C, "stayNotArrival", ok); if (!ok) sig = stayedHere ? "place stayed in until a year read as an arrival there" : has((e) => e.kind === "died") ? "death place read as arrival" : has((e) => e.kind === "born") ? "birth place read as arrival" : has((e) => e.kind === "origin" || (isMove(e) && e.from === c.key)) ? "place of origin read as arrival" : has((e) => e.kind === "married") ? "marriage place read as arrival" : "arrival claimed for a place nobody was said to move to"; }
    else if (c.role === "died") { ok = has((e) => e.kind === "died"); if (!ok) sig = has((e) => e.kind === "born") ? "birth place read as death place" : has((e) => isMove(e) && e.to === c.key) ? "arrival read as death place" : "death claimed at a place not told as a death"; }
    else if (c.role === "born") { ok = has((e) => e.kind === "born" || e.kind === "origin"); if (!ok) sig = has((e) => e.kind === "died") ? "death place read as birth place" : "birth claimed at a place not told as a birth"; }
    else if (c.role === "married") { ok = has((e) => e.kind === "married" || e.kind === "meet"); if (!ok) sig = "marriage claimed at a place not told as a marriage"; }
    else if (c.role === "from") { ok = has((e) => e.kind === "born" || e.kind === "origin" || (isMove(e) && e.from === c.key) || e.kind === "lived" || e.kind === "stayed" || e.kind === "died"); if (!ok) sig = has((e) => isMove(e) && e.to === c.key) ? "destination read as origin" : "origin claimed for a place not told as an origin"; }
    if (restrict.length && !ok && L.events.some((e) => (e.pl === c.key || e.from === c.key || e.to === c.key) && !restrict.includes(e.pid) && e.pid != null)) sig = "place told of another person attributed to this one";
    if (restrict.length && ok === true && !has((e) => true)) ok = true;
    if (c.role === "lived" && restrict.length && !evs.length && L.events.some((e) => (e.pl === c.key || e.from === c.key || e.to === c.key) && !restrict.includes(e.pid) && e.pid != null)) { ok = false; sig = "place told of another person attributed to this one"; }
    tally(C, "direction", ok);
    if (!ok) fail("direction", sig, `${line}`);
    /* the year said beside a birth or a death */
    if (ok && c.year && (c.role === "died" || c.role === "born")) {
      const ev = evs.find((e) => e.kind === c.role && e.exact && e.year);
      if (ev) { const yok = ev.year === c.year; tally(C, "direction", yok); if (!yok) { const other = lineEvents.find((e) => e.year === c.year && e.kind !== c.role); fail("direction", other ? `year of a ${other.kind === "moved" ? "move" : other.kind} given as the year of the ${c.role === "died" ? "death" : "birth"}` : `wrong year beside a ${c.role === "died" ? "death" : "birth"}`, line); } }
    }
  }
  for (const e of L.events.filter((x) => isMove(x) && x.from && x.to)) {
    const a = claims.filter((c) => c.key === e.from).map((c) => c.at), b = claims.filter((c) => c.key === e.to).map((c) => c.at);
    if (a.length && b.length) { const ok = Math.min(...a) < Math.min(...b); tally(C, "direction", ok); if (!ok) fail("direction", "journey told in the reverse order (to before from)", line); }
  }
  if (/arriving/i.test(line)) fail("direction", "summary line says arriving", line);

  /* -- false alarms -- */
  const qualWords = new Set(qualNames.flatMap((q) => q.split(/[^\p{L}\p{N}]+/u)).filter((x) => x.length > 2));
  const classify = (w) => {
    const f = fold(w), ws = words(w);
    if ([...TP.values()].some((o) => o.hamlet && (fold(o.word) === f || fold(o.word).split(" ").includes(f) || (lev(f, fold(o.word)) <= 2)))) return "hamlet";
    if ([...TP.values()].some((o) => o.corrupt && o.names.some((n) => lev(f, n) <= 2))) return "typo";
    if (L.persons.some((p) => p.nameCorrupt && p.given && lev(f.split(" ")[0], fold(p.given)) <= 2)) return "typo";
    const dk = ws.map((x) => decoyWords.get(x)).find(Boolean); if (dk) return "decoy:" + dk;
    if (ws.some((x) => personWords.has(x)) || personWords.has(f)) return "person";
    if ([...TP.values()].some((o) => o.names.includes(f))) return "known";
    if (ws.length && ws.every((x) => qualWords.has(x))) return "known";
    return "other";
  };
  const decoyFlag = new Set();
  for (const x of flagged) {
    const k = classify(x.w);
    if (k.startsWith("decoy:")) { decoyFlag.add(fold(x.w)); fail("false alarm", `${/org|regiment/.test(k) ? "army or navy" : k.slice(6)} flagged as an unknown place`, x.w); }
    else if (k === "person") fail("false alarm", "a person's name flagged as an unknown place", x.w);
    else if (k === "known") fail("false alarm", "a place the Atlas holds reported as unknown", x.w);
    else if (k === "other") fail("false alarm", "an ordinary word flagged as an unknown place", x.w);
  }
  L.decoys.forEach((d) => tally(C, "decoyClean", !words(d.text).some((w) => flaggedFold.some((f) => f.split(" ").includes(w)))));
  let doubtBad = false;
  const fullyRead = allPlacesRight && personsOk && !L.persons.some((p) => /^(step|half)/.test(p.role));
  if (r.doubt) {
    const k = doubtWords.length ? classify(doubtWords[0]) : "none";
    const legit = k === "hamlet" || k === "typo" || (!fullyRead && !/^decoy:/.test(k));
    if (!legit) { doubtBad = true; fail("false alarm", `“not sure I read this right” about ${k.startsWith("decoy:") ? (/org|regiment/.test(k) ? "an army or navy" : "a " + k.slice(6)) : k === "person" ? "a person's name" : k === "known" ? "a place the Atlas holds" : k === "none" ? "nothing named" : "an ordinary word"}${fullyRead ? " (story fully read)" : ""} (${r.doubt.code})`, r.doubt.what || ""); }
  }
  tally(C, "noDoubt", !doubtBad);
  const fully = fullyRead;
  const noHamlet = ![...TP.values()].some((o) => o.hamlet || o.corrupt) && !L.persons.some((p) => p.nameCorrupt);
  if (fully && noHamlet && TP.size) { tally(C, "fullyReadNoDoubt", !r.doubt); if (r.doubt) fail("false alarm", "doubt shown on a story that was fully read", r.doubt.what || ""); }

  /* -- the plan -- */
  if (r.plan) {
    if (L.adoption) { const ok = /adoption/i.test(r.plan) && /sealed|restricted/i.test(r.plan); tally(C, "adoptionPath", ok); if (!ok) fail("plan", "adoption story without the sealed-records path", ""); }
    else if (/usually sealed or restricted/i.test(r.plan)) fail("plan", "adoption path shown for a story that is not about adoption", "");
    if (L.faith.length && L.faith.every((f) => f !== "Catholic")) { const bad = /Ne temere/.test(r.plan); tally(C, "decreeRight", !bad); if (bad) fail("plan", "Catholic decree chip for a family told as " + L.faith[0], ""); }
  }
  if (!fails.length) C.cleanStories++;
  return { fails, r };
}

/* ---------- the metamorphic signature: the set of places and persons found ---------- */
export function signature(r) {
  if (r.error) return "ERROR";
  const places = [...new Set(r.cards.map((c) => fold(c.name).split(",")[0] + "/" + c.cc))].sort();
  const persons = [...new Set(readerPersons(r).filter((x) => x.name || x.events.length).map((x) => (x.name ? fold(x.name).split(" ")[0] : "") + ":" + x.role + (x.name ? "" : ":" + x.events.length)))].sort();
  return JSON.stringify({ places, persons });
}
export const placeSet = (r) => (r.error ? "ERROR" : JSON.stringify([...new Set(r.cards.map((c) => fold(c.name).split(",")[0] + "/" + c.cc))].sort()));
export const personSet = (r) => (r.error ? "ERROR" : JSON.stringify([...new Set(readerPersons(r).filter((x) => x.name).map((x) => fold(x.name).split(" ")[0]))].sort()));
export const _gloss = (t) => h.F.glossForeign(t);
