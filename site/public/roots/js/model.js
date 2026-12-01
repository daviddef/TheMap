/* From a parsed GEDCOM to people, and from people plus resolved places to the TREE the Roots & Routes template draws.
   A port of the converter in the family-tree-page skill (gedcom_to_tree.py), with the same rules:
     - living = no death, burial or cremation recorded AND (no birth year OR born within 110 years). Unknown birth + no death = living.
     - living people are REDACTED by default: kept as nodes so the tree stays connected, with no given name, occupation, sources or death
       place, and a birth year rounded to the decade. `living: 'omit'` removes them from the data altogether.
     - missing birth years are estimated from relatives and flagged (bye); missing death years likewise (dye). Nothing is hidden.
     - a place of death is stated only where the file records one (DEAT, never a burial or cremation) and the resolver can place it. Otherwise dp is null, dpu is set
       and dpt carries the file's words. It is never the birth place or a residence.
     - a year is exact only when it is a plain date on the birth or death itself: an ABT, BEF, range or the like, or a year taken from a christening or burial, is
       marked bye / dya.
     - a place is only ever the resolver's answer. A person whose own place did not resolve may borrow a relative's, flagged (bpe), else
       they are listed under "Not drawn yet". Nothing is guessed. */
import { get, all, text } from './gedcom.js';

const NOW = new Date().getFullYear();
const YEAR = /(?<!\d)(1[0-9]{3}|20[0-9]{2})(?!\d)/;
const APPROX = /\b(ABT|ABOUT|CAL|EST|BEF|AFT|BET|FROM|TO|C\.?|CIRCA)\b/i;

import { BUILD } from './build.js';
export const MODEL_BUILD = BUILD;
export function yearOf(s) {
  const m = YEAR.exec(s || ''); if (!m) return null;
  return { y: +m[1], approx: APPROX.test(s) };
}
/* A date is exact only when it is a plain calendar date: day and month if given, ONE year, and nothing else (the skill's exact_date). Anything more (ABT, EST, CAL, BEF, AFT,
   BET, FROM, TO, INT, "about", "c.", "?", "1850s", "1774 or 1779", a phrase) leaves words or a second year behind. */
const MONTHS = 'jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?';
const NOT_WORDS = new RegExp('(?<![a-z])(' + MONTHS + '|julian|gregorian|quarter|q[1-4])(?![a-z])', 'gi');
export function exactDate(s) {
  let t = String(s || '').replace(/@#D[^@]*@/g, ' ').replace(/(?<!\d)(1\d{3}|20\d{2})\/\d{1,2}(?!\d)/g, '$1');     // dual dating (1750/51) is one year
  if ((t.match(/(?<!\d)(?:1\d{3}|20\d{2})(?!\d)/g) || []).length !== 1) return false;
  t = t.replace(NOT_WORDS, ' ').replace(/(?<=\d)(st|nd|rd|th)(?![a-z])/gi, ' ');
  return !t.replace(/[\d\s./,-]/g, '');
}
/* words in a place field that say there is no place: nothing to quote as a recorded place of death */
const saysNothing = s => ['', '?', 'unknown', 'not known', 'not recorded', 'n/a', 'na']
  .includes(String(s || '').normalize('NFKD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/^[\s.()[\]]+|[\s.()[\]]+$/g, ''));
const clean = s => (s || '').replace(/\s+/g, ' ').trim();

function nameOf(n) {
  if (!n) return ['', ''];
  let given = '', sur = '';
  const m = /^(.*?)\s*\/(.*?)\//.exec(n.val);
  if (m) { given = m[1].trim(); sur = m[2].trim(); } else given = n.val.trim();
  const g = get(n, 'GIVN'), s = get(n, 'SURN');
  if (g && g.val) given = g.val.trim(); if (s && s.val) sur = s.val.trim();
  return [clean(given), clean(sur)];
}

/* 'm' or 'f' only where the file says so; no SEX line, "U", "X" or anything else is 'u'. Nothing guesses it, from a name or from a husband or wife slot. */
function sexOf(n) {
  const s = n && n.val ? n.val.trim().charAt(0).toLowerCase() : '';
  return s === 'm' || s === 'f' ? s : 'u';
}

/* an event's year and place, each from the first of `tags` that has one (so a christening fills in a birth with no date). The first tag is the event itself: a year from
   any other tag, or from a date that is not exact, comes back with circa set */
function evOf(node, tags) {
  let year = null, place = null, approx = false, circa = false;
  for (const t of tags) {
    for (const e of all(node, t)) {
      if (year === null) { const d = get(e, 'DATE'), y = d && yearOf(d.val); if (y) { year = y.y; approx = y.approx; circa = t !== tags[0] || !exactDate(d.val); } }
      if (place === null) { const p = get(e, 'PLAC'); if (p && p.val.trim()) place = p.val.trim(); }
    }
  }
  return { year, place, approx, circa };
}

/* People as the file states them, plus every place string with how often it is mentioned (any PLAC at any depth). */
export function readPeople(parsed) {
  const recs = parsed.nodes, srcrec = new Map(), P = new Map(), fams = [], mentions = new Map();
  const note = k => mentions.set(k, (mentions.get(k) || 0) + 1);
  const walk = n => { for (const k of n.kids) { if (k.tag === 'PLAC' && k.val.trim()) note(k.val.trim()); if (k.kids.length) walk(k); } };
  for (const r of recs) {
    if (r.tag === 'SOUR' && r.xref) srcrec.set(r.xref, r);
    if (r.tag === 'FAM') fams.push(r);
    if (r.kids.length) walk(r);
  }
  for (const r of recs) {
    if (r.tag !== 'INDI' || !r.xref) continue;
    const [given, sur] = nameOf(get(r, 'NAME'));
    const b = evOf(r, ['BIRT', 'CHR', 'BAPM']), d = evOf(r, ['DEAT', 'BURI', 'CREM']);
    const bpc = b.place !== null && evOf(r, ['BIRT']).place === null;      // the only place is where they were christened or baptised, which is not a birthplace
    const diedAt = evOf(r, ['DEAT']).place;                       // a burial or cremation place is not a place of death
    const resi = [];
    for (const e of all(r, 'RESI')) { const dd = get(e, 'DATE'), pp = get(e, 'PLAC'), y = dd && yearOf(dd.val); if (pp && pp.val.trim()) resi.push([y ? y.y : null, pp.val.trim(), y && !exactDate(dd.val) ? 1 : 0]); }
    const occ = get(r, 'OCCU'), sx = get(r, 'SEX');
    const srcs = [];
    for (const node of [r, ...r.kids.filter(k => ['BIRT', 'DEAT', 'MARR', 'CHR', 'BURI', 'RESI'].includes(k.tag))]) {
      for (const s of all(node, 'SOUR')) {
        let t = null, u = null;
        if (s.val.startsWith('@') && srcrec.has(s.val)) {
          const sr = srcrec.get(s.val), tt = get(sr, 'TITL') || get(sr, 'ABBR'); t = tt ? text(tt) : s.val;
          const m = /https?:\/\/\S+/.exec(sr.kids.map(text).join(' ')); u = m ? m[0] : null;
        } else t = text(s);
        if (t && !srcs.some(x => x.t === t)) srcs.push(u ? { t: t.slice(0, 140), u } : { t: t.slice(0, 140) });
      }
    }
    const id = r.xref.replace(/@/g, '');
    P.set(id, { id, sex: sexOf(sx), given, sur, by: b.year, byApprox: b.approx, bya: b.circa, bpRaw: b.place, chr: bpc, dy: d.year, dya: d.circa, dpRaw: diedAt,
      resi, occ: occ ? occ.val : null, srcs: srcs.slice(0, 6), deathKnown: !!(get(r, 'DEAT') || get(r, 'BURI') || get(r, 'CREM')), father: null, mother: null, spouse: [], kids: [], gone: 0 });
  }
  for (const f of fams) {
    const h0 = get(f, 'HUSB'), w0 = get(f, 'WIFE');
    let h = h0 && h0.val ? h0.val.replace(/@/g, '') : null, w = w0 && w0.val ? w0.val.replace(/@/g, '') : null;
    /* relatives the file names but does not contain (a partial export): counted on the people who are here, so the fix list can say why a group looks cut off */
    const kidIds = all(f, 'CHIL').map(c => c.val.replace(/@/g, ''));
    const lost = (h0 && h0.val && !P.has(h) ? 1 : 0) + (w0 && w0.val && !P.has(w) ? 1 : 0) + kidIds.filter(c => !P.has(c)).length;
    if (lost) for (const x of [h, w, ...kidIds]) if (x && P.has(x)) P.get(x).gone += lost;
    if (!P.has(h)) h = null; if (!P.has(w)) w = null;
    if (h && w) { P.get(h).spouse.push(w); P.get(w).spouse.push(h); }
    for (const c of all(f, 'CHIL')) {
      const cid = c.val.replace(/@/g, ''); if (!P.has(cid)) continue;
      if (h) { P.get(cid).father = h; P.get(h).kids.push(cid); }
      if (w) { P.get(cid).mother = w; P.get(w).kids.push(cid); }
    }
  }
  for (const p of P.values()) { p.spouse = [...new Set(p.spouse)]; p.kids = [...new Set(p.kids)]; }
  return { people: P, mentions };
}

const slugify = s => s.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60);

/* Fill the years the file leaves out, decide who is living. Mutates the people; returns the sets of estimated ids. */
export function prepare(P) {
  const est = new Set(), dest = new Set();
  for (let round = 0; round < 4; round++) {
    for (const p of P.values()) {
      if (p.by !== null) continue;
      let c = null;
      const f = p.father && P.get(p.father), m = p.mother && P.get(p.mother);
      if (f && f.by) c = f.by + 30; else if (m && m.by) c = m.by + 28;
      else if (p.kids.length) { const ks = p.kids.map(k => P.get(k).by).filter(Boolean); if (ks.length) c = Math.min(...ks) - 28; }
      if (c === null && p.spouse.length) { const ss = p.spouse.map(s => P.get(s).by).filter(Boolean); if (ss.length) c = ss[0]; }
      if (c) { p.by = c; est.add(p.id); }
    }
  }
  for (const p of P.values()) {
    p.liv = !p.deathKnown && (p.by === null || p.by > NOW - 110);
    if (!p.liv && p.dy === null && p.by !== null) { p.dy = Math.min(p.by + 75, NOW - 1); dest.add(p.id); }
  }
  return { est, dest };
}

/* The key a surname is grouped under. Typography is never a spelling (case, spaces, hyphens, apostrophes: "de Franceschi" is "Defranceschi"), an accent is
   ("Lereña" is not "Lerena"), and the spellings the Atlas surname catalogue lists as one family (same / attested) share one key. families: [[form, ...], ...]. */
export const surnameKey = s => (s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export function famKeyer(families) {
  const m = new Map(); (families || []).forEach((f, i) => f.forEach(x => m.set(surnameKey(x), 'f' + i)));
  return s => { const k = surnameKey(s); return m.get(k) || k; };
}

/* placeFor(raw) -> {name} | null.  Returns {tree, report}. */
export function buildTree(P, placeFor, est, dest, opts = {}) {
  const living = opts.living || 'redact', sk = famKeyer(opts.families), maxLines = 8, hide = p => p.liv && living !== 'show';
  const keep = new Map(), undrawn = [];
  /* the people who are not drawn on the Roots & Routes maps (no year, or no place) still have a name, dates and relatives. They are listed with all of that so the Tree
     canvas, which needs no place, can search and draw them too; the viewer here only reads id, name, why, place and b, so the extra fields change nothing for it. A living
     person who is hidden carries nothing but "Living person". */
  const bye = p => est.has(p.id) || !!p.bya, dya = p => !!p.dya && !dest.has(p.id), words = p => (!p.liv && !saysNothing(p.dpRaw) ? p.dpRaw : null);
  const und = (p, why, extra) => ({ id: p.id, name: hide(p) ? 'Living person' : clean(p.given + ' ' + p.sur), why, ...extra, ...(p.chr && extra.place && !hide(p) ? { bpc: true } : {}),
    ...(hide(p) ? {} : { given: p.given, sur: p.sur, sex: p.sex, by: p.by, dy: p.dy, occ: p.occ || null, father: p.father || null, mother: p.mother || null,
      spouse: p.spouse.slice(), kids: p.kids.slice(), bye: bye(p), dye: dest.has(p.id), ...(dya(p) ? { dya: true } : {}), ...(words(p) ? { dpt: words(p) } : {}) }) });
  const ok = raw => (raw ? placeFor(raw) : null);
  for (const p of P.values()) {
    if (p.liv && living === 'omit') continue;
    if (p.by === null) { undrawn.push(und(p, 'year', p.bpRaw && !hide(p) ? { place: p.bpRaw } : {})); continue; }
    keep.set(p.id, p);
  }
  /* bpe: this is not a recorded birthplace; bpc: ...because it is the place of a christening or baptism (otherwise it is a relative's) */
  for (const p of keep.values()) { const r = ok(p.bpRaw); p.bp = r ? r.name : null; p.bpc = !!(p.bp && p.chr); p.bpe = p.bpc; }
  let borrowed = 0;
  for (let round = 0; round < 3; round++) {
    for (const p of keep.values()) {
      if (p.bp) continue;
      for (const rid of [p.father, p.mother, ...p.spouse, ...p.kids]) {
        const q = rid && keep.get(rid);
        if (q && q.bp && (!q.bpe || q.bpc)) { p.bp = q.bp; p.bpe = true; borrowed++; break; }     // only a place the file itself states is borrowed, never a borrowed one
      }
    }
  }
  const dropped = [];
  for (const [id, p] of keep) if (!p.bp) { dropped.push(id); undrawn.push(und(p, 'place', { b: hide(p) ? null : p.by, ...(p.bpRaw && !hide(p) ? { place: p.bpRaw } : {}) })); }
  for (const id of dropped) keep.delete(id);
  for (const p of keep.values()) {
    /* A PLACE OF DEATH IS STATED ONLY WHERE THE FILE HAS ONE AND THE ATLAS CAN PLACE IT. Never the birth place or a residence in its stead. dpu: no place of death is drawn;
       dpt: ...but the file names one, in these words */
    const dr = p.liv ? null : ok(p.dpRaw), died = dr ? dr.name : null;
    p.dp = died; p.dpu = !p.liv && !died; p.dpt = p.dpu ? words(p) : null;
    /* my is the year a person MOVED to dp (never a marriage year), so there is none without dp; mye says it is an estimate. A residence that is not the recorded place of death
       is carried as a route (birth, residence, death place if there is one) with my null; a stop's 4th value 1 means a record puts them there that year */
    p.my = null; p.mye = false; p.route = null;
    if (!p.liv) {
      const res = [...p.resi].sort((a, b) => (a[0] === null) - (b[0] === null) || (a[0] || 0) - (b[0] || 0));
      for (const [y, rp, circa] of res) {
        const r = ok(rp);
        if (r && r.name !== p.bp && y && y > p.by + 14) {
          if (died === r.name) { p.my = y; p.mye = !!circa; }
          else {
            p.route = [[p.bp, null, 0], [r.name, y, circa, 1 - circa]];       // an approximate residence date is "about", not "arrived by"
            if (died) {
              const back = res.find(([z, q]) => z && z > y && ok(q)?.name === died);      // a later residence there, if one is dated
              p.route.push(back ? [died, back[0], back[2], 1 - back[2]] : [died, null, 0, 0]);
            }
          }
          break;
        }
      }
      if (p.route === null && p.my === null && died && died !== p.bp && p.dy && p.dy - p.by > 24) { p.my = p.by + Math.floor((p.dy - p.by) * .6); p.mye = true; }
      if (died === p.bp) p.my = null;
    }
  }
  /* THE GROUPS ARE COUNTED ON THE WHOLE FILE, BEFORE ANYONE IS DROPPED. Everyone with no year or no place is not drawn, and the links to them are cleared just below,
     so a family that hangs off an «Unknown» placeholder (which has neither) looks cut off from its own tree on the Orphans tab: a detached family, its members dead ends.
     Counted here, on every person and every link the file holds, a group is the size it really is. gi is the group's id, cg its size, and up is 1 where a parent is in
     the file but not drawn, so that person is not called a dead end. */
  const grp = new Map(), gsize = [];
  for (const id of P.keys()) {
    if (grp.has(id)) continue;
    const g = gsize.length, q = [id]; grp.set(id, g); let n = 0;
    while (q.length) { const x = P.get(q.pop()); n++; for (const y of [x.father, x.mother, ...x.spouse, ...x.kids]) if (y && P.has(y) && !grp.has(y)) { grp.set(y, g); q.push(y); } }
    gsize.push(n);
  }
  for (const p of keep.values()) {
    p.gi = grp.get(p.id); p.cg = gsize[p.gi];
    p.up = (p.father && !keep.has(p.father)) || (p.mother && !keep.has(p.mother)) ? 1 : 0;
    if (p.father && !keep.has(p.father)) p.father = null; if (p.mother && !keep.has(p.mother)) p.mother = null;
    p.spouseK = p.spouse.filter(s => keep.has(s)); p.kidsK = p.kids.filter(k => keep.has(k));
  }
  // lines: the seven most common surnames get a colour of their own, everyone else shares the last
  const counts = new Map();
  for (const p of keep.values()) if (p.sur) { const k = sk(p.sur), c = counts.get(k); if (c) c[0]++; else counts.set(k, [1, p.sur]); }
  const order = [...counts].sort((a, b) => b[1][0] - a[1][0]).slice(0, maxLines - 1).map(e => e[0]);
  const lines = order.map(k => ({ sur: counts.get(k)[1], host: '' }));
  // focus: the deceased person with the most ancestors and descendants (each counted to 30)
  const reach = (start, nexts) => { const seen = new Set([start]), q = [start]; while (q.length && seen.size < 31) { const i = q.shift(); for (const k of nexts(keep.get(i))) if (!seen.has(k)) { seen.add(k); q.push(k); } } return seen.size - 1; };
  let focus = null, best = -1;
  for (const [i, p] of keep) {
    if (p.liv) continue;
    const sc = Math.min(reach(i, q => q.kidsK), 30) + Math.min(reach(i, q => [q.father, q.mother].filter(Boolean)), 30);
    if (sc > best) { best = sc; focus = i; }
  }
  if (focus === null) focus = keep.keys().next().value || null;
  const people = [];
  for (const [i, p] of keep) {
    const li = order.indexOf(sk(p.sur));
    people.push({ id: i, sex: p.sex, given: hide(p) ? '' : p.given, sur: p.sur, line: li < 0 ? maxLines - 1 : li,
      by: hide(p) ? Math.floor(p.by / 10) * 10 : p.by, hid: hide(p) ? 1 : 0, sk: sk(p.sur) || null, bp: p.bp, bpr: hide(p) ? null : p.bpRaw || null, dpr: hide(p) ? null : p.dpRaw || null, dy: hide(p) ? null : p.dy, dp: hide(p) ? null : p.dp, my: p.my, mye: p.mye,
      occ: hide(p) ? null : p.occ, father: p.father, mother: p.mother, spouse: p.spouseK, kids: p.kidsK, gi: p.gi, cg: p.cg, up: p.up, srcs: hide(p) ? [] : p.srcs,
      bye: bye(p) || hide(p), dye: dest.has(p.id), bpe: p.bpe, ...(p.bpc && !hide(p) ? { bpc: true } : {}), ...(p.dpu ? { dpu: true } : {}), ...(p.dpt && !hide(p) ? { dpt: p.dpt } : {}), ...(dya(p) && !hide(p) ? { dya: true } : {}), slug: hide(p) ? null : slugify(p.given + ' ' + p.sur), ...(p.route && !hide(p) ? { route: p.route } : {}) });
  }
  const tree = { meta: { title: 'Roots & Routes', sub: 'Your tree, drawn in this browser. Click anyone and every view follows.', living, generated: new Date().toISOString().slice(0, 10), source: 'your GEDCOM' },
    lines, focus, people, undrawn };
  let nliv = 0, ndrawnLiv = 0; for (const p of P.values()) if (p.liv) nliv++; for (const p of keep.values()) if (p.liv) ndrawnLiv++;
  const report = { individuals: P.size, drawn: people.length, living: nliv, livingRedacted: living === 'redact' ? ndrawnLiv : 0, livingShown: living === 'show' ? ndrawnLiv : 0, livingOmitted: living === 'omit' ? nliv : 0,
    undatedNotDrawn: undrawn.filter(u => u.why === 'year').length, noPlaceNotDrawn: dropped.length, birthYearEstimated: est.size, deathYearEstimated: dest.size, placeBorrowedFromRelative: borrowed, focus };
  return { tree, report, keep };
}
