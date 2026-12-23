/* THE TELLING. A hidden family (model.mjs) becomes a story in English, Croatian, Italian or German, at a noise level 0-3, and the renderer keeps a LEDGER of exactly what it told:
   which persons (named or by role), which events (born, died, moved from X to Y, married...), which places (real, unknown hamlets), which words that are NOT places (a navy, a church,
   a ship, a firm). The scoreboard marks the reader against the ledger, never against what was left unsaid.

   Two stages, so a story can be re-laid-out without changing what it says (the metamorphic checks): plan() decides every phrasing, year style, typo and name once; layout() turns
   the plan into text, and a layout variant (shuffled sentences, an added filler sentence, clauses swapped, accents stripped, capitals) only moves words about.

   NOISE: 0 clean. 1 + year styles ("around 1910", "approx 1910", the 1910s), "my late grandmother", line breaks, a chatty opener, parentheses.
          2 + death told before birth, whole sentence blocks in another order, missing accents, some lower-casing.
          3 + typos in places and names, run-on text without full stops, more lower-casing and chatter. */
import { accepted } from "./places.mjs";
import { T, ROLEWORDS, POSS, SIDE, OCC, WARS, FAITH, WIDE } from "./templates.mjs";
import { Rng, placeById } from "./model.mjs";

const key = (r) => (r ? (r.hamlet ? "h:" + r.hamlet : r.id) : null);
export const placeKey = key;
const RARE = { en: /came into the world|first saw the light/, hr: /^$^/, it: /venut[oa] al mondo/, de: /erblickte/ };
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const lowFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
export const stripMarks = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/ß/g, "ss");

/* Croatian cases of a place: locative (u Senju), genitive (iz Senja), accusative (u Ameriku) */
function hrCases(pl, name) {
  if (pl.hrx) return pl.hrx;
  const last = name.slice(-1), stem = /o$/i.test(name) ? name.slice(0, -1) : name;
  if (/[aeiou]$/i.test(name) && !/o$/i.test(name)) return [name + "u", name + "a", name];
  return [stem + "u", stem + "a", name].map((x, i) => (i === 2 ? name : x));
}
const IT_MASC = new Set(["Cile", "Canada"]);
/* the surface of a place in a language: tok P (where), F (from), T (to), p/f/t (bare) */
function surface(pl, lang, tok) {
  const base = (lang === "en" ? pl.en : pl[lang] || pl.en);
  if (lang === "hr") { const c = hrCases(pl, base); return tok === "P" ? c[0] : tok === "F" ? c[1] : tok === "T" ? c[2] : c[2]; }
  if (lang === "it" && pl.kind === "hamlet") return tok === "P" || tok === "T" ? "a " + base : tok === "F" ? "da " + base : base;
  if (lang === "it") {
    const country = pl.kind === "country" || pl.kind === "region", vow = /^[AEIOU]/.test(base);
    if (tok === "P" || tok === "T") return (country ? "in " : "a ") + base;
    if (tok === "F") return (vow && country ? "dall'" : country ? (IT_MASC.has(base) ? "dal " : "da ") : "da ") + base;
    return country ? (vow ? "l'" : IT_MASC.has(base) ? "il " : "la ") + base : base;
  }
  return base;
}
const decoyText = (lang, d) => (lang === "en" ? d : d.replace(/^the /i, ""));
function typo(rng, w) {
  const i = rng.int(1, Math.max(1, w.length - 2));
  if (!/\p{L}/u.test(w.slice(i - 1, i + 2)) || w.length < 4) return w;
  const op = rng.int(0, 2);
  if (op === 0) return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
  if (op === 1) return w.slice(0, i) + w.slice(i + 1);
  return w.slice(0, i) + w[i] + w.slice(i);
}
function years(lang, y, style) {
  const r5 = Math.round(y / 5) * 5, dec = Math.floor(y / 10) * 10;
  const S = {
    en: { exact: [`in ${y}`, `${y}`], around: [`around ${r5}`, `around ${r5}`], approx: [`approx ${r5}`, `approx ${r5}`], decade: [`in the ${dec}s`, `the ${dec}s`] },
    hr: { exact: [`${y}. godine`, `${y}.`], around: [`oko ${r5}. godine`, `oko ${r5}.`], approx: [`oko ${r5}.`, `oko ${r5}.`], decade: [`${dec}-ih`, `${dec}-ih`] },
    it: { exact: [`nel ${y}`, `${y}`], around: [`intorno al ${r5}`, `circa ${r5}`], approx: [`verso il ${r5}`, `circa ${r5}`], decade: [`negli anni ${dec}`, `anni ${dec}`] },
    de: { exact: [`${y}`, `${y}`], around: [`um ${r5}`, `um ${r5}`], approx: [`etwa ${r5}`, `etwa ${r5}`], decade: [`in den ${dec}er Jahren`, `${dec}er`] },
  }[lang][style];
  return { Y: S[0], y: S[1], exact: style === "exact", value: style === "exact" ? y : style === "decade" ? dec : r5 };
}

/* ---------- the plan ---------- */
export function plan(fam, opts = {}) {
  if (fam.wide) return planWide(fam, opts);      /* the new constructions: see planWide below; the old shapes take the code that follows, unchanged */
  const lang = opts.lang || fam.lang, noise = opts.noise ?? 0, selfContained = !!opts.selfContained;
  const rng = new Rng((fam.seed * 2654435761 + noise * 977 + lang.charCodeAt(0) * 31 + (selfContained ? 5 : 0)) >>> 0);
  const tpl = T[lang], ctx = tpl.ctx;
  const P = { lang, noise, selfContained, fam, units: [], loose: [], rng, tail: [], head: [] };
  const yearStyle = () => (noise === 0 ? "exact" : rng.weighted([["exact", 62 - noise * 4], ["around", 14], ["approx", 12], ["decade", 12]]));
  const typoP = noise >= 3 ? 0.1 : 0;
  /* a place told: surface, qualifier, typo, and the fact */
  function say(ref, tok, factBase) {
    const pl = ref.hamlet ? { en: ref.hamlet, kind: "hamlet" } : placeById(ref.id);
    let base = ref.hamlet ? surface({ en: ref.hamlet, kind: "hamlet" }, lang, tok) : surface(pl, lang, tok);
    let corrupt = false, qual = false;
    if (pl.q && rng.chance(0.65)) { const q = rng.pick(pl.q); if (!(q === "Croatia" && lang !== "en" && false)) { base += ", " + q; qual = true; } }
    if (typoP && rng.chance(typoP) && !/^(a|in|da|dall'|dal) /.test(base)) { const t = typo(rng, base); if (t !== base) { base = t; corrupt = true; } }
    else if (typoP && rng.chance(typoP) && /^(a|in|da|dall'|dal) /.test(base)) { const sp = base.indexOf(" "), t = typo(rng, base.slice(sp + 1)); if (t !== base.slice(sp + 1)) { base = base.slice(0, sp + 1) + t; corrupt = true; } }
    return { text: base, key: key(ref), qual, corrupt };
  }
  const bare = (ref, said, tok) => { if (lang !== "hr" && lang !== "it") return said.text; const o = ref.hamlet ? { en: ref.hamlet, kind: "hamlet" } : placeById(ref.id); const tail = said.qual ? said.text.slice(said.text.indexOf(",")) : ""; return (said.corrupt ? said.text.replace(/^(a|in|da|dall'|dal) /, "").replace(/,.*$/, "") : surface(o, lang, tok)) + tail; };
  function fill(template, sex, vals) {
    let out = template.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (m, a, b) => (sex === "f" ? b : a));
    let ok = true;
    out = out.replace(/\{(\w+)\}/g, (m, k) => { if (vals[k] == null) { ok = false; return m; } return vals[k]; });
    return ok ? out : null;
  }
  const need = (tp) => (tp.match(/\{(\w+)\}/g) || []).map((x) => x.slice(1, -1));
  /* choose a template that can be filled; prefer one with every year token when a year is told */
  function choose(list, vals, sex, wantYear) {
    const ok = list.filter((tp) => need(tp).every((k) => vals[k] != null));
    /* literary phrasings ("came into the world", "first saw the light of day") are real but rare: kept at about one in ten */
    const okPlain = ok.filter((tp) => !RARE[lang].test(tp));
    if (okPlain.length && okPlain.length < ok.length && !rng.chance(0.1)) { ok.length = 0; ok.push(...okPlain); }
    const hasY = ok.filter((tp) => need(tp).some((k) => k === "Y" || k === "y"));
    const noY = ok.filter((tp) => !need(tp).some((k) => k === "Y" || k === "y"));
    const placeTok = (tp) => need(tp).some((k) => /^[PFTpft]$/.test(k)), hasPlaceVal = ["P", "F", "T"].some((k) => vals[k] != null);
    let pool = wantYear && hasY.length ? hasY : noY.length ? noY : ok;
    if (hasPlaceVal && !rng.chance(0.08)) { const withPlace = pool.filter(placeTok); if (withPlace.length) pool = withPlace; }
    if (!pool.length) return null;
    const tp = rng.pick(pool), t = fill(tp, sex, vals);
    return t == null ? null : { t, tp, y: need(tp).some((k) => k === "Y" || k === "y"), has: (k) => need(tp).includes(k) };
  }
  const yearVals = (y, told) => { if (y == null || !told) return { v: {}, f: { year: null, exact: false } }; const yy = years(lang, y, yearStyle()); return { v: { Y: yy.Y, y: yy.y }, f: { year: yy.value, exact: yy.exact, style: yy.exact ? "exact" : "approx" } }; };
  const roleOf = (p) => p.role;

  /* ----- persons ----- */
  fam.persons.forEach((p) => {
    const unit = { pid: p.id, atoms: [], person: p, intro: null };
    const sex = p.sex, ev = [];
    const add = (kind, text, facts, tail) => ev.push({ kind, text, facts, tail });
    const told = (pr) => rng.chance(pr);
    const wantYear = () => rng.chance(0.8);
    /* born */
    let bornTold = told(0.8);
    if (bornTold) {
      const y = yearVals(p.birth.year, wantYear()), pp = say(p.birth.place, "P");
      const vals = Object.assign({ P: pp.text, p: pp.text }, y.v), c = choose(tpl.born, vals, sex, y.v.Y != null);
      if (c) add("born", c.t, [{ k: "ev", pid: p.id, kind: "born", pl: c.has("P") ? pp.key : null, year: c.y ? y.f.year : null, exact: c.y && y.f.exact, qual: c.has("P") && pp.qual, corrupt: c.has("P") && pp.corrupt }]);
      else bornTold = false;
    }
    /* where from, if not told as a birth */
    if (!bornTold && told(0.55)) {
      const o = say(p.origin, "F"), c = choose(tpl.origin, { F: o.text, f: bare(p.origin, o, "f"), P: o.text }, sex, false), t = c && c.t;
      if (t) add("origin", t, [{ k: "ev", pid: p.id, kind: "origin", pl: o.key, qual: o.qual, corrupt: o.corrupt }]);
    }
    /* moves */
    p.moves.forEach((m) => {
      if (!told(0.72)) return;
      const y = yearVals(m.year, wantYear()), form = rng.weighted([["both", 62], ["to", 33], ["from", 5]]);
      const f = say(m.from, "F"), tt = say(m.to, "T"), vv = { F: f.text, f: say(m.from, "F").text, T: tt.text, t: tt.text };
      vv.f = bare(m.from, f, "f"); vv.t = bare(m.to, tt, "t");
      Object.assign(vv, y.v);
      const kindList = form === "both" ? tpl.moved : form === "to" ? tpl.movedTo : tpl.movedFrom;
      const c = choose(kindList, vv, sex, y.v.Y != null), t = c && c.t;
      if (t) add("moved", t, [{ k: "ev", pid: p.id, kind: "moved", from: form === "to" ? null : f.key, to: form === "from" ? null : tt.key, year: c.y ? y.f.year : null, exact: c.y && y.f.exact, qual: f.qual || tt.qual, corrupt: (form !== "to" && f.corrupt) || (form !== "from" && tt.corrupt) }]);
    });
    /* lived somewhere (a place the person is known to have been) */
    if (told(0.14)) {
      const at = p.moves.length ? p.moves[p.moves.length - 1].to : p.birth.place, pp = say(at, "P"), c = choose(tpl.lived, { P: pp.text, p: pp.text }, sex, false), t = c && c.t;
      if (t) add("lived", t, [{ k: "ev", pid: p.id, kind: "lived", pl: pp.key, qual: pp.qual, corrupt: pp.corrupt }]);
    }
    /* married */
    if (p.marriage && told(0.35)) {
      const y = yearVals(p.marriage.year, wantYear()), pp = say(p.marriage.place, "P"), c = choose(tpl.married, Object.assign({ P: pp.text, p: pp.text }, y.v), sex, y.v.Y != null);
      if (c) add("married", c.t, [{ k: "ev", pid: p.id, kind: "married", pl: c.has("P") ? pp.key : null, year: c.y ? y.f.year : null, exact: c.y && y.f.exact, qual: c.has("P") && pp.qual, corrupt: c.has("P") && pp.corrupt }]);
    }
    /* occupation, service, organisations that are not places */
    if (p.occ && told(0.3)) { const o = OCC[lang][rng.int(0, 7)], c = choose(tpl.occupation, { O: o }, sex, false), t = c && c.t; if (t) add("occupation", t, []); }
    if (p.service && told(0.45)) { const w = WARS[lang][rng.int(0, 2)], c = choose(tpl.service, { D: decoyText(lang, p.service.org), W: w }, sex, false), t = c && c.t; if (t) add("service", t, [{ k: "decoy", text: p.service.org, kind: "org" }]); }
    if (p.decoy && told(0.7)) { const c = choose(/^(org|regiment)$/.test(p.decoy.kind) ? tpl.service : tpl[p.decoy.kind] || tpl.firm, { D: decoyText(lang, p.decoy.text), W: WARS[lang][rng.int(0, 2)] }, sex, false), t = c && c.t; if (t) add("decoy", t, [{ k: "decoy", text: p.decoy.text, kind: p.decoy.kind }]); }
    /* died */
    if (p.death && told(0.62)) {
      const y = yearVals(p.death.year, wantYear()), withPlace = rng.chance(0.82), pp = say(p.death.place, "P");
      const vals = Object.assign({ C: rng.pick(ctx.causes) }, y.v); if (withPlace) { vals.P = pp.text; vals.p = pp.text; }
      const c = choose(tpl.died, vals, sex, y.v.Y != null);
      if (c) add("died", c.t, [{ k: "ev", pid: p.id, kind: "died", pl: c.has("P") ? pp.key : null, year: c.y ? y.f.year : null, exact: c.y && y.f.exact, qual: c.has("P") && pp.qual, corrupt: c.has("P") && pp.corrupt }]);
    }
    if (!ev.length) {      /* nothing yet: say where they were born or from, so the person is told with a place */
      const o = say(p.birth.place, "P"), c = choose(tpl.born, { P: o.text, p: o.text }, sex, false), t = c && c.t;
      if (t) add("born", t, [{ k: "ev", pid: p.id, kind: "born", pl: o.key, year: null, exact: false, qual: o.qual, corrupt: o.corrupt }]);
    }
    unit.atoms = ev;
    /* the way this person is introduced and named */
    const named = !!p.name && told(0.92);
    unit.named = named;
    unit.nameCorrupt = false;
    unit.given = p.name ? p.name.given : null; unit.surname = p.name ? p.name.surname : null;
    unit.shown = { given: unit.given, surname: unit.surname };
    if (named && typoP && rng.chance(0.06)) { unit.shown = { given: typo(rng, unit.given), surname: unit.surname }; unit.nameCorrupt = true; }
    unit.late = noise >= 1 && !!p.death && rng.chance(0.25);
    unit.rw = rng.chance(0.72) ? 0 : rng.int(1, 3);
    unit.form = rng.int(0, 3);
    P.units.push(unit);
  });

  /* ----- family-level sentences ----- */
  const L = tpl.full;
  if (fam.kids) {
    const k = fam.kids, n = rng.chance(0.5) ? String(k.count) : (ctx.num[k.count - 2] || String(k.count));
    const others = k.others.slice(), names = others.length > 1 ? others.slice(0, -1).join(", ") + ctx.and.replace(/ $/, "") + " " + others[others.length - 1] : others[0];
    const facts = [{ k: "person", pid: "kp", role: k.parent, given: k.parentName, named: true }].concat(others.map((g, i) => ({ k: "person", pid: "k" + i, role: "psib", given: g, named: true, kid: true })));
    const parentWord = ROLEWORDS[lang][k.parent][0];
    const tp = rng.pick(L.kids), t = fill(tp, k.parent === "mother" ? "f" : "m", { n, names: others.length > 1 ? others.slice(0, -1).join(", ") + (lang === "en" ? " and " : ctx.and) + others[others.length - 1] : others[0], pname: k.parentName, parent: parentWord });
    P.loose.push({ text: t, facts, after: P.units.length ? P.units[P.units.length - 1].pid : null, kind: "kids" });
  }
  if (fam.meet) {
    const y = yearVals(fam.meet.year, true), pp = say(fam.meet.place, "P"), c = choose(L.meet, Object.assign({ P: pp.text }, y.v), "m", true), t = c && c.t;
    if (t) P.loose.push({ text: t, facts: [{ k: "ev", pid: null, kind: "meet", pl: pp.key, year: c.y ? y.f.year : null, exact: y.f.exact, qual: pp.qual, corrupt: pp.corrupt }], kind: "meet" });
  }
  if (fam.adoption) {
    const y = yearVals(fam.adoption.year, true), pp = say(fam.adoption.place, "P"), c = choose(L.adopt, Object.assign({ P: pp.text }, y.v), "m", true), t = c.t;
    P.loose.push({ text: t, facts: [{ k: "adoption", pl: pp.key, year: y.f.year }, { k: "ev", pid: "ME", kind: "adopted", pl: pp.key, year: c.y ? y.f.year : null, exact: y.f.exact, qual: pp.qual, corrupt: pp.corrupt }], kind: "adopt" });
  }
  if (fam.faith && rng.chance(0.3) && P.units.length) {
    const f = FAITH[lang][fam.faith], t = fill(rng.pick(L.faith), "f", { faith: f });
    P.loose.push({ text: t, facts: [{ k: "faith", faith: fam.faith }], after: P.units[0].pid, kind: "faith" });
  }
  /* chatter */
  if (noise >= 1 && rng.chance(noise >= 3 ? 0.6 : 0.4)) P.head.push(rng.pick(tpl.fillerOpen));
  if (noise >= 1 && rng.chance(noise >= 3 ? 0.55 : 0.3)) P.tail.push(rng.pick(tpl.fillerClose));
  /* layout decisions made once, so a re-layout of the same plan keeps them */
  P.lay = {
    lowerAll: noise >= 2 && rng.chance(noise === 2 ? 0.22 : 0.4),
    noMarks: noise >= 2 && rng.chance(noise === 2 ? 0.2 : 0.4),
    shuffle: noise >= 2 && rng.chance(0.35),
    deathFirst: noise >= 2 && rng.chance(0.22),
    runOn: noise >= 3 && rng.chance(0.4),
    lines: noise >= 1 && rng.chance(0.3),
    compound: rng.chance(noise === 0 ? 0.3 : 0.5),
    pronouns: !selfContained && rng.chance(0.65),
    seed: rng.int(1, 1 << 30),
  };
  return P;
}
/* whether a death template used the place (the place token was filled) */
function fillCheck(tp, text, place) { return /\{P\}|\{p\}/.test(tp) && text.includes(place); }

/* ---------- the layout ---------- */
function subjectNP(P, u, form) {
  const lang = P.lang, p = u.person, sex = p.sex, rw = ROLEWORDS[lang][p.role] || [p.role];
  let word = rw[Math.min(u.rw, rw.length - 1)];
  if (lang === "hr" && p.role === "uncle") word = p.side === "mother" || u.rw % 2 ? "ujak" : "stric";
  const pos = POSS[lang];
  const side = p.side && SIDE[lang][p.side] ? SIDE[lang][p.side](sex) : null;
  const late = u.late ? (typeof pos.late === "string" ? pos.late : pos.late[sex]) : null;
  const my = pos[sex];
  const fullName = u.named ? (u.shown.surname ? u.shown.given + " " + u.shown.surname : u.shown.given) : null;
  let np;
  if (side) np = lang === "en" ? cap(side) : cap(side).replace(/^(.)/, (c) => c);
  else if (lang === "en") np = my + " " + (late ? late + " " : "") + word;
  else if (lang === "de") np = my + (late ? " " + late : "") + " " + word;
  else if (lang === "it") np = (late ? (sex === "m" ? "Il mio " : "La mia ") + late + " " : my + " ") + word;
  else np = my + " " + (late ? late + " " : "") + word;
  if (!fullName) return np;
  if (form === 0 || form === 3) return np + " " + fullName;
  if (form === 1) return fullName + ", " + lowFirst(np) + ",";
  return np + ", " + fullName + ",";
}

export function layout(P, variant = {}) {
  const lang = P.lang, tpl = T[lang], ctx = tpl.ctx, lay = P.lay, rng = new Rng(lay.seed);
  const segs = [];
  const sexOf = (u) => u.person.sex;
  const pronounOf = (u) => POSS[lang].pron ? POSS[lang].pron[sexOf(u)] : null;
  const orderUnits = lay.shuffle ? rng.shuffle(P.units.map((_, i) => i)) : P.units.map((_, i) => i);
  const order = variant.shuffleUnits ? new Rng(variant.shuffleUnits).shuffle(P.units.map((_, i) => i)) : orderUnits;
  const finish = (s) => cap(s.replace(/\s+/g, " ").trim()) + ".";
  const personFact = (u) => ({ k: "person", pid: u.pid, role: u.person.role, side: u.person.side, named: u.named, given: u.given, surname: u.surname, nameCorrupt: u.nameCorrupt });
  const joinerFor = (next) => (lang === "it" && /^(è|ed|a|e|i|o|u)/i.test(next) ? " ed " : ctx.and);
  for (const idx of order) {
    const u = P.units[idx];
    let atoms = u.atoms.slice();
    if (lay.deathFirst || variant.deathFirst) { const di = atoms.findIndex((a) => a.kind === "died"), bi = atoms.findIndex((a) => a.kind === "born"); if (di > 0 && bi >= 0 && di > bi) { const [d] = atoms.splice(di, 1); atoms.unshift(d); } }
    /* group into sentences */
    const groups = []; let i = 0;
    while (i < atoms.length) { if ((lay.compound || variant.compound) && i + 1 < atoms.length && rng.chance(0.55)) { groups.push([atoms[i], atoms[i + 1]]); i += 2; } else { groups.push([atoms[i]]); i++; } }
    if (variant.swapClauses) groups.forEach((g) => g.reverse());
    groups.forEach((g, gi) => {
      let subj, subjDrop = false;
      if (gi === 0 || P.selfContained) subj = subjectNP(P, u, u.form);
      else if (lay.pronouns && pronounOf(u)) subj = pronounOf(u);
      else if (lay.pronouns && !pronounOf(u)) { subj = ""; subjDrop = true; }
      else subj = u.named ? (u.shown.given + (u.shown.surname && rng.chance(0.5) ? " " + u.shown.surname : "")) : subjectNP(P, u, 0);
      if (!subj && !subjDrop) subj = subjectNP(P, u, 0);
      let preds = g.map((a, j) => (j > 0 && /^je /.test(a.text) ? a.text.slice(3) : a.text));
      let first = preds[0];
      if (subjDrop && lang === "hr" && /^(je|se) /.test(first)) { const w = first.split(" "); first = w[1] + " " + w[0] + " " + w.slice(2).join(" "); preds[0] = first; }
      const body = preds.reduce((acc, x, j) => (j === 0 ? x : acc + joinerFor(x) + x), "");
      const text = (subj ? subj + " " : "") + body;
      const facts = g.flatMap((a) => a.facts).concat([personFact(u)]);
      segs.push({ text, facts, unit: u.pid, first: gi === 0 });
    });
    const loose = P.loose.filter((l) => l.after === u.pid);
    loose.forEach((l) => segs.push({ text: l.text, facts: l.facts, unit: u.pid, full: true }));
  }
  P.loose.filter((l) => !l.after).forEach((l) => segs.push({ text: l.text, facts: l.facts, unit: null, full: true }));
  /* chatter */
  const head = P.head.map((t) => ({ text: t, facts: [], unit: null, chat: true, whole: true })), tail = P.tail.map((t) => ({ text: t, facts: [], unit: null, chat: true, whole: true }));
  if (variant.filler) tail.push({ text: tpl.fillerNeutral[variant.filler % tpl.fillerNeutral.length], facts: [], unit: null, chat: true, whole: true });
  let all = head.concat(segs, tail);
  if (variant.dropSegs && variant.dropSegs.length) all = all.filter((s, i) => !variant.dropSegs.includes(i));
  return compose(P, all, variant);
}

const LEAD = /^(He|She|My|Moj|Moja|Mio|Mia|Il mio|La mia|Er|Sie|Mein|Meine|Imali|Hanno|Sie hatten|They)\b/;
function compose(P, all, variant) {
  const lay = P.lay, rng = new Rng(lay.seed ^ 0x9e37);
  const runOn = lay.runOn || variant.runOn;
  const body = all.map((s) => { const t = s.text.replace(/\s+/g, " ").trim(); return s.whole || s.full ? t : cap(t) + (/[.!?]$/.test(t) ? "" : "."); });
  let text = "";
  body.forEach((s, i) => {
    const canJoin = runOn && i > 0 && !all[i].whole && !all[i - 1].whole && !all[i].full && !all[i - 1].full;
    let sep = i === 0 ? "" : canJoin ? (rng.chance(0.5) ? ", and " : " and ") : lay.lines && rng.chance(0.5) ? "\n" : " ";
    if (sep.includes("and") && P.lang !== "en") sep = P.lang === "hr" ? " i " : P.lang === "de" ? " und " : " e ";
    if (canJoin) { text = text.replace(/\.$/, ""); s = LEAD.test(s) ? lowFirst(s) : s; }
    text += sep + s;
  });
  if (lay.noPeriods) text = text.replace(/\.(\s|$)/g, "$1");
  if (lay.lowerAll || variant.lowerAll) text = text.toLowerCase();
  if (variant.upperFirst) text = text.replace(/(^|[.!?]\s+|\n)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
  if (lay.noMarks || variant.noMarks) text = stripMarks(text);
  return { text, segs: all, told: ledger(P, all), lang: P.lang, noise: P.noise, famSeed: P.fam.seed, shape: P.fam.shape, tags: P.fam.tags };
}

/* ---------- the ledger ---------- */
export function ledger(P, segs) {
  const persons = {}, events = [], decoys = [], hamlets = new Set(), faith = new Set(); let adoption = null;
  const fam = P.fam;
  for (const s of segs) for (const f of s.facts) {
    if (f.k === "person") { const o = persons[f.pid] || (persons[f.pid] = { pid: f.pid, role: f.role, side: f.side || null, given: null, surname: null, named: false, nameCorrupt: false, kid: !!f.kid }); if (f.named && f.given) { o.named = true; o.given = f.given; o.surname = f.surname || o.surname; o.nameCorrupt = o.nameCorrupt || !!f.nameCorrupt; if (f.unknown !== undefined) o.unknown = f.unknown; } }
    else if (f.k === "ev") { events.push(f); if (f.pl && f.pl.startsWith("h:")) hamlets.add(f.pl.slice(2)); if (f.from && f.from.startsWith("h:")) hamlets.add(f.from.slice(2)); if (f.to && f.to.startsWith("h:")) hamlets.add(f.to.slice(2)); }
    else if (f.k === "decoy") decoys.push(f);
    else if (f.k === "faith") faith.add(f.faith);
    else if (f.k === "adoption") adoption = f;
  }
  /* a person is told only if some kept sentence names or mentions them */
  return { persons: Object.values(persons), events, decoys, hamlets: [...hamlets], faith: [...faith], adoption, shape: fam.shape, tags: fam.tags, lang: P.lang, noise: P.noise };
}

/* ---------- the one entry point ---------- */
export function makeStory(fam, opts = {}) { const P = plan(fam, opts); const out = layout(P, {}); out.plan = P; return out; }
export { accepted };


/* ======================= THE WIDE TELLING (new constructions) =======================
   A wide family (model.mjs makeWideFamily) is told in whole sentences with their own subject, each carrying its facts; the same layout, compose and ledger as the old stories read them.
   New ledger kinds: «stayed» (pl, until = the year they left: the year is a DEPARTURE, never an arrival), «died» with a cause and no place, «disappeared», «intended» (a place named as
   where someone said they were going, never reached). Persons carry unknown = true when their given name is one the catalogue does not hold. */
const COUNTRY = { HR: "Croatia", IE: "Ireland", IT: "Italy", DE: "Germany", AT: "Austria", PL: "Poland", AU: "Australia", CA: "Canada", AR: "Argentina", ZA: "South Africa", NZ: "New Zealand" };
const WORDN = ["", "", "two", "three", "four", "five"];
function planWide(fam, opts = {}) {
  const noise = opts.noise ?? 0, W = fam.W, rng = new Rng((fam.seed * 2654435761 + noise * 977 + 55) >>> 0);
  const P = { lang: "en", noise, selfContained: !!opts.selfContained, fam, units: [], loose: [], rng, tail: [], head: [] };
  const tpl = T.en, head = W.head, sp = W.spouse, kids = W.kids, he = head.sex === "m" ? "he" : "she", His = head.sex === "m" ? "His" : "Her", Heu = head.sex === "m" ? "He" : "She";
  const pl = (ref, qual) => { const o = placeById(ref.id), q = qual && COUNTRY[o.cc] && W.qualify ? ", " + COUNTRY[o.cc] : ""; return { text: o.en + q, key: ref.id, qual: !!q }; };
  const list = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0]);
  let mentioned = false;
  /* the first mention is «My father Osric»; later sentences may say «He» (a template that puts the subject in the middle takes the lower-case «my father Osric») */
  const NP = (mid) => { const full = "My " + ROLEWORDS.en[head.role][0] + (head.name && W.nameHead ? " " + head.name.given : ""); if (mid) { mentioned = true; return full.replace(/^My /, "my "); } if (mentioned && rng.chance(0.6)) return Heu; mentioned = true; return full; };
  const pfact = (pid, role, nm) => ({ k: "person", pid, role, side: null, named: !!nm, given: nm ? nm.given : null, surname: null, nameCorrupt: false, unknown: !!(nm && nm.unknown) });
  const headF = () => pfact("h", head.role, W.nameHead ? head.name : null), spF = () => pfact("sp", "spouse", sp.name), kidF = (k, i) => pfact("k" + i, "child", k.name);
  const ev = (pid, kind, o = {}) => Object.assign({ k: "ev", pid, kind, pl: null, from: null, to: null, year: null, exact: false, qual: false, corrupt: false }, o);
  const push = (text, facts, kind) => P.loose.push({ text, facts, after: null, kind });
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? m : v[k]));
  const pick = (a) => rng.pick(a);
  const yearOf = (y) => ({ text: String(y), year: y, exact: true });
  const X = pl(W.origin, true), Z = pl(W.dest1, true), Wd = pl(W.dest2, true), Y = W.untilYear, ns = kids.map((k) => k.name.given);
  const count = kids.length, nTok = W.count ? String(count) : WORDN[count] || String(count);
  const kidsTxt = () => `${nTok} children, ${list(ns)}`;
  const laterTxt = (withLater) => (withLater ? fill(pick(WIDE.later), { W: Wd.text }) : "");
  /* the stay-then-move facts for a set of members */
  const stayFacts = (pids, withLater) => pids.flatMap((pid) => [ev(pid, "stayed", { pl: X.key, year: null, until: Y, qual: X.qual }), ev(pid, "moved", { from: X.key, to: Z.key, year: Y, exact: true, qual: Z.qual })].concat(withLater ? [ev(pid, "moved", { from: Z.key, to: Wd.key, year: null, exact: false, qual: Wd.qual })] : []));
  const kidIds = kids.map((k, i) => "k" + i), kidFacts = () => kids.map(kidF);
  const bornSentence = () => { const b = pl(W.origin, false); push(`${NP()} was born in ${b.text} in ${W.early}.`, [headF(), ev("h", "born", { pl: b.key, year: W.early, exact: true })], "born"); };

  switch (fam.shape) {
    case "kidslist": {
      if (W.withBorn) bornSentence();
      if (W.withMarried) push(`${NP()} married ${sp.name.given} in ${W.early + 24}.`, [headF(), spF(), ev("h", "married", { year: W.early + 24, exact: true })], "married");
      const sexes = new Set(kids.map((k) => k.sex)), ky = sexes.size === 1 ? (kids[0].sex === "m" ? "sons" : "daughters") : null;
      const kt = ky && rng.chance(0.4) ? pick(WIDE.kidsKind) : pick(WIDE.kids), t = fill(kt, { S: NP(/^The children of/.test(kt)), n: nTok, ky, names: list(ns) });
      push(t, [headF()].concat(kidFacts()), "kids");
      if (W.kidMove) { const Zk = pl(W.dest1, false); push(`${ns[0]} moved to ${Zk.text} in ${W.early + 45}.`, [kidF(kids[0], 0), ev("k0", "moved", { to: Zk.key, year: W.early + 45, exact: true })], "kidmove"); }
      break;
    }
    case "untilmove": {
      if (W.withBorn) bornSentence();
      const later = W.later, g = W.group;
      if (g === "he") push(`${NP()} ${pick(WIDE.stay)} ${X.text} ${pick(WIDE.until)} ${Y} when ${he} ${pick(WIDE.move)} ${Z.text}${laterTxt(later)}.`, [headF()].concat(stayFacts(["h"], later)), "until");
      else if (g === "whoall") push(fill(pick(WIDE.kidsRel), { S: NP(), kids: kidsTxt(), who: pick(WIDE.who), stay: pick(WIDE.stay), X: X.text, until: pick(WIDE.until), Y, move: pick(WIDE.move), Z: Z.text, later: laterTxt(later) }).replace(" and they all", ", and they all").replace(" and they ", ", and they ").replace(",, ", ", "), [headF()].concat(kidFacts(), stayFacts(kidIds, later)), "untilkids");
      else {
        const kt = pick(WIDE.kids);
        push(fill(kt, { S: NP(/^The children of/.test(kt)), n: nTok, names: list(ns) }), [headF()].concat(kidFacts()), "kids");
        const subj = g === "family" ? "The family" : "They all";
        push(`${subj} ${pick(WIDE.stay).replace(/^were in$/, "lived in")} ${X.text} ${pick(WIDE.until)} ${Y} when ${g === "family" ? "they" : "they"} ${pick(WIDE.move)} ${Z.text}${laterTxt(later)}.`, stayFacts(["h"].concat(kidIds), later), "until");
      }
      break;
    }
    case "owner": {
      const d = W.death % 3, dthF = (cause, decoy) => [headF(), ev("h", "died", { cause })].concat(decoy ? [{ k: "decoy", text: decoy, kind: "org" }] : []);
      let t1, f1;
      if (d === 0) { t1 = fill(pick(WIDE.warThenShot), { S: NP(), Y: W.early + 20 }); f1 = dthF("shot", /partisans/.test(t1) ? "the partisans" : null); }
      else { const o = pick(WIDE.deathNoPlace); t1 = fill(o.t, { S: NP() }); f1 = dthF(o.cause, o.decoy); }
      push(t1, f1, "death");
      const tw = fill(pick(WIDE.wife), { His, he, He: Heu, sp: sp.name.given, kids: kidsTxt() }), rest = ` ${pick(WIDE.who)} ${pick(WIDE.stay)} ${X.text} ${pick(WIDE.until)} ${Y} when they ${pick(WIDE.move)} ${Z.text}${laterTxt(W.later)}.`;
      push(tw + rest.replace(/^ and they all/, " and they all").replace(/^ and they /, " and they "), [spF()].concat(kidFacts(), stayFacts(kidIds, W.later)), "wifekids");
      break;
    }
    case "violent": {
      bornSentence();      /* a person told only by a violent death has no place to hang on: the story says where they were born first */
      const dy = W.early + 35 + (W.death % 5) * 3, kind = W.death % 4, S = NP();
      if (kind === 0) { const o = pick(WIDE.deathNoPlace); push(fill(o.t, { S }), [headF(), ev("h", "died", { cause: o.cause })].concat(o.decoy ? [{ k: "decoy", text: o.decoy, kind: "org" }] : []), "death"); }
      else if (kind === 1 || kind === 2) { const o = pick(WIDE.deathYear); push(fill(o.t, { S, Y: dy }), [headF(), ev("h", "died", { year: dy, exact: true, cause: o.cause })].concat(o.decoy ? [{ k: "decoy", text: o.decoy, kind: "org" }] : []), "death"); }
      else { const o = pick(WIDE.deathPlace), pp = pl(W.origin, false); push(fill(o.t, { S, Y: dy, P: pp.text }), [headF(), ev("h", "died", { pl: o.t.includes("{P}") ? pp.key : null, year: o.t.includes("{Y}") ? dy : null, exact: o.t.includes("{Y}"), cause: o.cause })], "death"); }
      break;
    }
    case "disappear": {
      bornSentence();
      const dy = W.early + 35, o = pick(WIDE.disappear), S = NP(), hasY = o.t.includes("{Y}");
      push(fill(o.t, { S, Y: dy }), [headF(), ev("h", "disappeared", { year: hasY ? dy : null, exact: hasY })], "disappear");
      if (W.withMarried) { const pp = pl(W.dest1, false); push(`${Heu} told my ${head.sex === "m" ? "mum" : "dad"} ${he} was going to ${pp.text} and never came back.`, [ev("h", "intended", { pl: pp.key })], "intended"); }
      break;
    }
    case "latermoves": {
      const a = pl(W.dest1, false), b = pl(W.origin, false), c = pl(W.dest2, false), y1 = W.early + 20, y2 = y1 + 8, y3 = y2 + 3;
      const t = W.later ? `${NP()} went to ${a.text} in ${y1}, came back to ${b.text} in ${y2} and later went to ${c.text} in ${y3}.` : `${NP()} went to ${a.text} in ${y1} and came back to ${b.text} in ${y2}.`;
      push(t, [headF(), ev("h", "moved", { to: a.key, year: y1, exact: true }), ev("h", "moved", { to: b.key, year: y2, exact: true })].concat(W.later ? [ev("h", "moved", { to: c.key, year: y3, exact: true })] : []), "moves");
      break;
    }
    case "groupwe": {
      const A = head.sex === "m" ? head.name : sp.name, B = head.sex === "m" ? sp.name : head.name;
      const later = W.later, fatherF = pfact("pa", "father", A), motherF = pfact("ma", "mother", B);
      push(`My parents ${A.given} and ${B.given} and I ${pick(["lived in", "stayed in", "remained in"])} ${X.text} ${pick(WIDE.until)} ${Y} when we ${pick(WIDE.move)} ${Z.text}${laterTxt(later)}.`, [fatherF, motherF].concat(stayFacts(["pa", "ma"], later)), "until");
      break;
    }
  }
  /* chatter and layout decisions, as the old plan makes them */
  if (noise >= 1 && rng.chance(noise >= 3 ? 0.6 : 0.4)) P.head.push(rng.pick(tpl.fillerOpen));
  if (noise >= 1 && rng.chance(noise >= 3 ? 0.55 : 0.3)) P.tail.push(rng.pick(tpl.fillerClose));
  P.lay = { lowerAll: noise >= 2 && rng.chance(noise === 2 ? 0.22 : 0.4), noMarks: noise >= 2 && rng.chance(noise === 2 ? 0.2 : 0.4), shuffle: false, deathFirst: false, runOn: false, lines: noise >= 1 && rng.chance(0.3), compound: false, pronouns: false, noPeriods: noise >= 3 && rng.chance(0.4), seed: rng.int(1, 1 << 30) };
  return P;
}
