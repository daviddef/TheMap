/* orbit-data.js: turn the Tree Canvas's loaded tree (window.RR.tree, the same object Compass reads) into the small data object the Orbit page draws.
   Pure: no DOM, no network. A port of scripts/orbit_data.py, so a family archive's tree.json and a visitor's own GEDCOM give the same sky.
   Rules, all of them the archive's own:
   - living people (compass-model isLiving: a `living` flag, a redacted person, or no death and born within 110 years) are left out altogether;
   - nothing is invented: a marriage year worked out from the first child's birth is flagged yEst, a missing death is estimated and flagged eD, a cause of death is never guessed;
   - one person recorded twice (same parents, same name once spelling is folded, same birth year) is one star;
   - flags and region names are the Atlas's, matched on the place text and the year (placeTable / flagAt, as Compass does). */
import { isLiving, placeTable, flagAt } from '/tree-canvas/compass-model.js';

const PALETTE = [[94, 200, 216], [240, 168, 96], [224, 112, 176], [154, 140, 255], [120, 220, 140], [255, 210, 120], [200, 200, 215], [160, 170, 190]];
export const ORBIT_MAX_PEOPLE = 30000;   // beyond this the sky is cut to the biggest connected families (the page says so)
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/sch/g, 'sk').replace(/ch/g, 'k').replace(/ck/g, 'k').replace(/[^a-z0-9]/g, '');

/* flagEras: the Atlas's /flag-eras.json (optional): its `eras` list gives each flag file its polity and dates */
export function flagInfo(flagEras) {
  const m = new Map();
  for (const e of (flagEras && Array.isArray(flagEras.eras) ? flagEras.eras : [])) if (e && e.slug && e.id) m.set(e.slug + '--' + e.id, { pol: String(e.polity || ''), dates: String(e.dates || '') });
  return m;
}

/* idsDoc: the Atlas's /place-ids.json ({cols, places: [[id, name, country, adm1, adm2, other names]]}). Returns lookup(placeText, country) -> the Atlas place id, or null.
   A match is a place of that country whose name (the text before a district bracket, «Senj (Senj)» -> «Senj») or one of its other names folds to the first part of the place text,
   and it is used only when exactly one place matches: two Springfields in one country are never guessed between. */
export function placeLookup(idsDoc) {
  const idx = new Map();
  for (const r of (idsDoc && Array.isArray(idsDoc.places) ? idsDoc.places : [])) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || !/^[A-Za-z0-9._-]{1,120}$/.test(r[0])) continue;
    const names = new Set([String(r[1] || '').replace(/\s*\([^)]*\)\s*$/, ''), ...(Array.isArray(r[5]) ? r[5] : [])].map(fold).filter(Boolean));
    for (const n of names) { const k = String(r[2] || '') + '|' + n; const l = idx.get(k); if (l) { if (!l.includes(r[0])) l.push(r[0]); } else idx.set(k, [r[0]]); }
  }
  return (text, cc) => { const hit = idx.get(String(cc || '') + '|' + fold(String(text || '').split(',')[0])); return hit && hit.length === 1 ? hit[0] : null; };
}

export function buildOrbitData(tree, atlas, o = {}) {
  const now = o.now || new Date().getFullYear();
  const all = (tree && Array.isArray(tree.people) ? tree.people : []);
  const P = new Map();
  let living = 0, undated = 0;
  for (const p of all) {
    if (!p || p.id == null) continue;
    if (isLiving(p, now)) { living++; continue; }
    if (num(p.by) == null) { undated++; continue; }
    P.set(String(p.id), { ...p, id: String(p.id), father: p.father != null ? String(p.father) : null, mother: p.mother != null ? String(p.mother) : null, spouse: (p.spouse || []).map(String) });
  }

  /* one person recorded twice -> one star */
  const canon = new Map([...P.keys()].map(i => [i, i]));
  const root = i => { while (canon.get(i) !== i) i = canon.get(i); return i; };
  for (let pass = 0; pass < 6; pass++) {
    const groups = new Map();
    for (const [i, p] of P) {
      const f = p.father && P.has(p.father) ? root(p.father) : null, m = p.mother && P.has(p.mother) ? root(p.mother) : null;
      if (f || m) { const k = [f, m, fold((p.given || '') + (p.sur || '')), p.by].join('|'); (groups.get(k) || groups.set(k, []).get(k)).push(i); }
    }
    let changed = false;
    for (const ids of groups.values()) if (ids.length > 1) {
      const keep = ids.reduce((a, b) => ((P.get(b).srcs || []).length > (P.get(a).srcs || []).length || ((P.get(b).srcs || []).length === (P.get(a).srcs || []).length && b.length < a.length) ? b : a));
      for (const i of ids) if (root(i) !== keep) { canon.set(root(i), keep); changed = true; }
    }
    if (!changed) break;
  }
  const rec = new Map();
  for (const i of P.keys()) { const r = root(i); rec.set(r, (rec.get(r) || 0) + 1); }
  for (const i of [...P.keys()]) {
    const r = root(i);
    if (r !== i) { const k = P.get(r), d = P.get(i); k.srcs = [].concat(k.srcs || [], d.srcs || []); P.delete(i); }
  }
  for (const p of P.values()) {
    p.father = p.father && canon.has(p.father) ? root(p.father) : null; p.mother = p.mother && canon.has(p.mother) ? root(p.mother) : null;
    p.spouse = [...new Set(p.spouse.filter(x => canon.has(x)).map(root))].filter(x => x !== p.id).sort();
    p._rec = rec.get(p.id) || 1;
  }

  /* households: the pair a child has, or a parent known alone (merged into that parent's one full pair), or spouses with no child recorded */
  const pairs = new Map(), key = (f, m) => (f || '') + '\u0001' + (m || '');
  for (const p of P.values()) {
    const f = p.father && P.has(p.father) ? p.father : null, m = p.mother && P.has(p.mother) ? p.mother : null;
    if (f || m) { const k = key(f, m); if (!pairs.has(k)) pairs.set(k, { f, m, kids: [] }); pairs.get(k).kids.push(p.id); }
  }
  const fullBy = new Map();
  for (const x of pairs.values()) if (x.f && x.m) { for (const k of ['f' + x.f, 'm' + x.m]) { if (!fullBy.has(k)) fullBy.set(k, []); fullBy.get(k).push(x); } }
  for (const [k, x] of [...pairs]) {
    const tgt = x.f && !x.m ? fullBy.get('f' + x.f) : x.m && !x.f ? fullBy.get('m' + x.m) : null;
    if (tgt && tgt.length === 1) { tgt[0].kids.push(...x.kids); pairs.delete(k); }
  }
  const have = new Set([...pairs.values()].map(x => [x.f, x.m].filter(Boolean).sort().join('|')));
  for (const p of P.values()) for (const s of p.spouse) {
    const k = [p.id, s].sort().join('|');
    if (P.has(s) && !have.has(k)) { have.add(k); pairs.set(key(p.id, s), { f: p.id, m: s, kids: [] }); }
  }
  const marriages = [], pm = new Map(); let n = 0;
  for (const x of pairs.values()) {
    const A = x.f || x.m, B = x.f ? x.m : null, mid = 'm' + n++;
    let year;
    if (x.kids.length) year = Math.min(...x.kids.map(k => P.get(k).by)) - 1;
    else { year = Math.max(...[A, B].filter(Boolean).map(i => P.get(i).by)) + 22; const dd = [A, B].filter(Boolean).map(i => num(P.get(i).dy)).filter(v => v); if (dd.length) year = Math.min(year, Math.min(...dd) - 1); }
    const cnt = new Map(); for (const k of x.kids) { const bp = P.get(k).bp; if (bp) cnt.set(bp, (cnt.get(bp) || 0) + 1); }
    if (!cnt.size && P.get(A).bp) cnt.set(P.get(A).bp, 1);
    const place = [...cnt].sort((a, b) => b[1] - a[1])[0];
    marriages.push({ id: mid, a: A, b: B, year, yEst: true, place: place ? place[0] : '', hue: PALETTE[(Number.isInteger(P.get(A).line) ? P.get(A).line : 0) % PALETTE.length] });
    for (const k of x.kids) pm.set(k, mid);
  }

  /* flags and regions, from the Atlas by place text and year */
  const table = placeTable(tree, atlas), info = flagInfo(o.flagEras), flags = {};
  const flagFor = (text, y) => { const pl = text && table.get(text); const fid = pl ? flagAt(pl.fl, y) : null; if (fid) flags[fid] = info.get(fid) || { pol: '', dates: '' }; return fid; };
  const host = tree && tree.meta && typeof tree.meta.site === 'string' && /^https:\/\//.test(tree.meta.site) ? tree.meta.site.replace(/\/+$/, '') : '';
  let persons = [...P.values()].map(p => {
    const dEst = num(p.dy) == null, d = dEst ? p.by + 80 : p.dy;
    const q = { id: p.id, name: ((p.given || '') + ' ' + (p.sur || '')).trim() || 'Unnamed', sex: p.sex || '', b: p.by, d, ev: Math.min(7, 1 + (Array.isArray(p.srcs) ? p.srcs.length : 0)), pm: pm.get(p.id) || null,
      eB: !!p.bye, eD: dEst || !!p.dye, place: p.bp || '', line: Number.isInteger(p.line) ? p.line : 0, rec: p._rec, href: host && typeof p.page === 'string' ? p.page : '', note: typeof p.note === 'string' ? p.note : '', occ: p.occ || '' };
    /* the Atlas's own page for the place, when the place text matched an Atlas place: the card links to it and to the registers there */
    const pidOf = t => { const pl = t && table.get(t); if (!pl) return null; if (typeof pl.id === 'string' && /^[A-Za-z0-9._-]{1,120}$/.test(pl.id)) return pl.id; return o.placeLookup && pl.cn ? o.placeLookup(t, pl.cn) : null; };
    const pid = pidOf(p.bp); if (pid) q.pid = pid;
    const fb = flagFor(p.bp, p.by); if (fb) q.fb = fb;
    const fd = flagFor(p.dp || p.bp, d); if (fd && fd !== fb) q.fd = fd;
    return q;
  });

  /* a very large file is cut to its biggest connected families, and the page says so */
  let cut = 0;
  if (persons.length > ORBIT_MAX_PEOPLE) {
    const par = new Map(persons.map(p => [p.id, p.id])), f = i => { while (par.get(i) !== i) { par.set(i, par.get(par.get(i))); i = par.get(i); } return i; };
    for (const m of marriages) { if (m.b) par.set(f(m.b), f(m.a)); }
    const mOf = new Map(marriages.map(m => [m.id, m]));
    for (const p of persons) if (p.pm) par.set(f(p.id), f(mOf.get(p.pm).a));
    const comp = new Map(); for (const p of persons) { const r = f(p.id); (comp.get(r) || comp.set(r, []).get(r)).push(p); }
    const keep = new Set(); let c = 0;
    for (const g of [...comp.values()].sort((a, b) => b.length - a.length)) { if (c + g.length > ORBIT_MAX_PEOPLE) continue; g.forEach(p => keep.add(p.id)); c += g.length; }
    cut = persons.length - keep.size; persons = persons.filter(p => keep.has(p.id));
    const ids = new Set(persons.map(p => p.id)); const ms = marriages.filter(m => ids.has(m.a)); marriages.length = 0; marriages.push(...ms);
  }
  const lines = tree && Array.isArray(tree.lines) && tree.lines.length ? tree.lines.map((l, i) => ({ name: String(l.sur || l.name || ''), rgb: PALETTE[i % PALETTE.length] })) : null;
  const title = o.title || (tree && tree.meta && tree.meta.title) || 'Your family';
  /* o.example: the canvas is showing its invented family. The page says so, in its own header, and offers to switch to the reader's own tree. */
  const sub = o.example ? 'an invented family · nobody in it is real' : 'your family, in orbit · ' + String(title).slice(0, 80);
  return { data: { flags, title: 'Orbit', sub, example: !!o.example, host, persons, marriages, lines },
    stats: { shown: persons.length, living, undated, cut, merged: [...rec.values()].reduce((a, v) => a + (v > 1 ? v - 1 : 0), 0) } };
}
