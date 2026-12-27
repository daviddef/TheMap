/* THE RESEARCH PLAN: one plan of attack for a whole GEDCOM. No DOM, no network, no storage. It reads the people the reader made and what the Atlas holds, and changes nothing.

   WHY. The fix list and the consistency checks speak one person at a time. A plan has to see the file whole: ten people who all need Senj births between 1858 and 1900 are ONE
   piece of work (one book, one visit), not ten rows. So the steps are:
     1. QUESTIONS   each gap in a life becomes a question with a place and a window of years: who are the parents (a baptism), when was this person born, when did the couple marry,
                    when and where did this person die. A person with no recorded year gets a question only if a year can be worked out from relatives; nothing is guessed without saying so.
     2. CAMPAIGNS   questions at the same place, of the same kind of record, with windows that run into each other, are one campaign.
     3. SOURCES     what the Atlas lists for that place in those years (collections, with their provider and years), kept only if it covers the kind of record the campaign needs.
     4. CONTEXT     which power held the place in those years and what else was happening there (epidemics, wars), because both change which register to open and what it is written in.
     5. ORDER       by how many people a campaign answers and how open its sources are. "Start here" is the top few; places the file leaves unresolved are "decide first"; campaigns for
                    which the Atlas lists nothing are gaps (said as «none listed in the Atlas», never «none exist»); a source that serves several campaigns is an overlap.

   RULES THAT HOLD EVERYWHERE. Whether living people are planned is the caller's choice (env.keep decides, as in the fix list); the Tree Canvas plans them, because the plan is made on the visitor's own device and keeps nothing. Only places the reader is SURE of (env.locate) give a campaign a place; an unsure
   one is listed under "decide first" with its candidates. An estimated year widens the window and says so. Absence is never evidence: a plan says where to look, and never that a record does
   not exist. Everything it returns is plain data; the caller writes names into the page with textContent.

   env: { P: Map id -> person, est, dest: Sets of ids whose birth or death year is only estimated, keep(p), shown(p), locate(raw) -> {name, iso, lat, lon, today}|null,
          unsure(raw) -> {tier, cands:[{n, region, k}]}|null, period(t, y) -> {label, iso}|null, colsIn(t, from, to) -> [{title, url, from, to, provider}],
          eventsIn(t, from, to) -> [{n, ty, f, t}], families: [[spellings]], year } */

const az = (a, b) => String(a).localeCompare(String(b), 'en');
const sfold = t => (t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

export const KIND = {
  births:    { label: 'Baptisms and births', words: /bapti|christen|birth|nativ|born|parish|church|civil|vital|register|records/i, other: /census|cemeter|burial|death|marri|probate|immigra|military|newspaper|passenger/i, want: /bapti|christen|birth|nativ|born/i },
  marriages: { label: 'Marriages', words: /marri|banns|wedding|parish|church|civil|vital|register|records/i, other: /census|cemeter|burial|death|bapti|christen|birth|probate|immigra|military|newspaper|passenger/i, want: /marri|banns|wedding/i },
  deaths:    { label: 'Deaths and burials', words: /death|burial|buried|cemeter|obituar|parish|church|civil|vital|register|records|probate/i, other: /census|marri|bapti|christen|birth|immigra|military|passenger/i, want: /death|burial|buried|cemeter|obituar|probate/i },
};
const WEIGHT = { parents: 3, birth: 2, marriage: 2, death: 1 };
const KIND_OF = { parents: 'births', birth: 'births', marriage: 'marriages', death: 'deaths' };
export const ACCESS = { free: 'images, free, no account', account: 'images, free, account needed', index: 'an index only, no images', mixed: 'partly free, partly paid', paid: 'images, behind a paywall',
  catalogue: 'a catalogue entry only, not photographed', onsite: 'on paper, in the building', unsurveyed: 'not yet surveyed', none: 'nothing listed' };
const PAID = /ancestry|findmypast|myheritage|geneanet|newspapers\.com|genealogybank/i, FREE = /familysearch|archive\.org|wikitree|find a grave|billiongraves/i;
/* Why a place text could not be pinned, in the words a reader needs (the resolver's tiers are not). */
export const WHY = { 'country-only': 'names only a country: a town or parish is needed', region: 'names only a region: a town or parish is needed', district: 'names only a district: a town or parish is needed',
  'parent-level': 'names a church or building inside a place, and the Atlas has the place, not the building', ambiguous: 'could be more than one place of that name', 'review-other-country': 'fits a place in another country than the one written',
  'review-skipped-part': 'has a part the Atlas could not match, so the rest may be wrong', 'not-found': 'is not a place the Atlas knows under that name' };
export const accessOf = h => (h && ACCESS[h.access] && h.access !== 'none' ? h.access : PAID.test((h && h.provider) || '') ? 'paid' : FREE.test((h && h.provider) || '') ? 'account' : 'unsurveyed');
const ACCESS_W = { free: 1, account: .9, mixed: .7, index: .6, paid: .5, unsurveyed: .5, catalogue: .3, onsite: .3, none: .15 };
export const DENOM = { rc: 'Roman Catholic', civil: 'civil registration', orth: 'Orthodox', mil: 'military', gc: 'Greek Catholic', ref: 'Reformed', jew: 'Jewish' };
const CLUSTER_GAP = 12, MAX_SPAN = 60;

/* Does a collection's title fit the kind of record a campaign needs? exact (it says so), general (a parish or civil register without a stated kind), or no (it is another kind). */
const KCODE = { births: 'b', marriages: 'm', deaths: 'd' };
export function fit(h, kind) {
  const k = KIND[kind], title = typeof h === 'string' ? h : (h && h.title) || ''; if (!k) return 'no';
  if (h && Array.isArray(h.kinds)) {
    if (h.kinds.includes(KCODE[kind])) return 'exact';
    if (h.kinds.some(c => c === 'b' || c === 'm' || c === 'd')) return 'no';        // another kind of register
    if (h.kinds.includes('i')) return 'general';                                    // an index of some kind of record
    if (!h.kinds.length && k.want.test(title)) return 'exact';                      // no kind stated, but the title says it (Baptisms 1688-1732)
    return k.other.test(title) || !k.words.test(title) ? 'no' : 'general';          // does not say: only a title that names a register counts (a history of the town is not one)
  }
  if (k.want.test(title)) return 'exact';
  if (k.other.test(title)) return 'no';
  return k.words.test(title) ? 'general' : 'no';
}

export function buildPlan(env) {
  const { P, est, dest, keep, shown, locate, unsure, period, colsIn, eventsIn, sourcesFor, flagAt, nameForms, aroundFor, extrasFor } = env, year = env.year || new Date().getFullYear();
  const fam = new Map(); (env.families || []).forEach((f, n) => f.forEach(s => fam.set(sfold(s), n)));
  const placeKey = t => t.name + '|' + t.iso + '|' + Math.round(t.lat * 20) + ',' + Math.round(t.lon * 20);
  const Qs = [], decide = new Map(), noAnchor = { births: 0, deaths: 0, marriages: 0 };
  let people = 0, skippedLiving = 0;

  const addQ = (kind, p, raw, lo, hi, estimated, who) => {
    const t = raw ? locate(raw) : null;
    if (!t) { if (raw) noteUnresolved(raw, p); return; }
    Qs.push({ kind, k: KIND_OF[kind], p, t, lo, hi, estimated, who: who || shown(p) });
  };
  const noteUnresolved = (raw, p) => {
    if (decide.has(raw)) { decide.get(raw).people.add(p.id); return; }
    const u = unsure ? unsure(raw) : null, tier = u ? u.tier : 'not-found';
    decide.set(raw, { raw, tier, why: WHY[tier] || 'could not be pinned to one place', cands: u && u.cands ? u.cands.filter(c => c && c.n).slice(0, 4) : [], people: new Set([p.id]) });
  };

  const done = new Set();
  for (const p of P.values()) {
    if (!keep(p)) { skippedLiving++; continue; }
    people++;
    const birthEst = est && est.has(p.id), deathEst = dest && dest.has(p.id);
    const by = p.by, dy = p.dy;
    /* the parents: someone with neither parent recorded, born in a year we hold, at a place we are sure of */
    if (!p.father && !p.mother && by != null && p.bpRaw) addQ('parents', p, p.bpRaw, by - 1, by + 2, birthEst || !!p.byApprox);
    /* the birth itself: no year, or only an estimate, but a place */
    else if ((by == null || birthEst) && p.bpRaw) {
      if (by != null) addQ('birth', p, p.bpRaw, by - 6, by + 6, true);
      else noAnchor.births++;
    }
    /* the marriage of a couple, once: where the file gives no marriage year, an estimate from the children's births */
    for (const sid of p.spouse || []) {
      const s = P.get(sid); if (!s || !keep(s)) continue;
      const key = [p.id, sid].sort().join('+'); if (done.has(key)) continue; done.add(key);
      if (p.my != null && !p.mye) continue;
      const kids = (p.kids || []).map(k => P.get(k)).filter(k => k && k.by != null).map(k => k.by);
      const mine = p.my != null ? [p.my - 1, p.my + 1, true] : kids.length ? [Math.min(...kids) - 8, Math.min(...kids), true] : null;
      if (!mine) { noAnchor.marriages++; continue; }
      const bride = p.sex === 'f' ? p : s.sex === 'f' ? s : p, groom = bride === p ? s : p;
      const raw = bride.bpRaw || groom.bpRaw || p.dpRaw;
      addQ('marriage', bride, raw, mine[0], mine[1], mine[2], shown(p) + ' and ' + shown(s));
    }
    /* the death: no year, or only an estimate */
    if (dy == null || deathEst) {
      const lo = dy != null ? dy - 3 : by != null ? by + 45 : null, hi = dy != null ? dy + 3 : by != null ? Math.min(by + 95, year - 60) : null;
      if (lo == null || hi == null || hi < lo) noAnchor.deaths++;
      else addQ('death', p, p.dpRaw || p.bpRaw, lo, hi, true);
    }
  }

  /* campaigns: same place, same kind of record, windows that run into each other (and no longer than MAX_SPAN) */
  const groups = new Map();
  for (const q of Qs) { const k = placeKey(q.t) + '#' + q.k; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  const campaigns = [];
  for (const [, qs] of groups) {
    qs.sort((a, b) => a.lo - b.lo || a.hi - b.hi);
    let cur = null;
    for (const q of qs) {
      if (cur && q.lo <= cur.hi + CLUSTER_GAP && Math.max(cur.hi, q.hi) - cur.lo <= MAX_SPAN) { cur.qs.push(q); cur.hi = Math.max(cur.hi, q.hi); }
      else { cur = { t: q.t, k: q.k, lo: q.lo, hi: q.hi, qs: [q] }; campaigns.push(cur); }
    }
  }

  /* ALSO LOOK: what sits around the pieces of work, so the plan is more than a list of registers: the names the place went by then, neighbouring places to try, who keeps the books, churches and cemeteries near, local transcriptions, and the country's own sources. Every part is optional: a part the page could not fill is left out. */
  const alsoOf = c => {
    const a = {}, ar = aroundFor ? aroundFor(c.t, c.lo, c.hi) : null, ex = extrasFor ? extrasFor(c.t) : null;
    const older = [...new Set([...(ar ? ar.names : []), ...(ex ? ex.older : [])])].filter(n => n && n !== c.t.name).slice(0, 8);
    if (older.length) a.names = older;
    if (ar && ar.near.length) a.near = ar.near;
    if (ex) for (const k of ['keptBy', 'churches', 'graves', 'local']) if (ex[k] && ex[k].length) a[k] = ex[k];
    const cs = sourcesFor && c.t.iso ? sourcesFor(c.t.iso).slice(0, 4) : [];
    if (cs.length) a.country = { iso: c.t.iso, name: c.t.today || c.t.iso, sources: cs };
    return a;
  };

  const finish = c => {
    const ppl = new Map(); for (const q of c.qs) { const o = ppl.get(q.p.id) || { id: q.p.id, name: q.who, years: [], why: new Set(), estimated: false }; o.years.push(q.lo + (q.hi - q.lo) / 2); o.why.add(q.kind); o.estimated = o.estimated || q.estimated; ppl.set(q.p.id, o); }
    const weight = c.qs.reduce((a, q) => a + WEIGHT[q.kind], 0);
    const surs = new Set(); for (const q of c.qs) if (q.p.sur) surs.add(q.p.sur);
    /* the names to type: the surname as written and every spelling the Atlas catalogue knows (forms), then ones worth a try that have not been met on a record (tries); and the same for each first name */
    const nf = (kind, n) => (nameForms ? nameForms(kind, n) : { forms: [], tries: [] });
    const forms = [...surs].sort(az).map(s => { const f = fam.get(sfold(s)); const all = f === undefined ? [] : (env.families[f] || []); const x = nf('sur', s); return { sur: s, forms: [...new Set([s, ...all, ...x.forms])].sort(az), tries: x.tries.filter(t => ![s, ...all, ...x.forms].includes(t)) }; });
    const gvs = new Set(); for (const q of c.qs) { const g = String(q.p.given || '').trim().split(/\s+/)[0]; if (g) gvs.add(g); }
    const givens = [...gvs].sort(az).map(g => ({ given: g, ...nf('given', g) })).filter(x => x.forms.length || x.tries.length);
    const hold = (colsIn ? colsIn(c.t, c.lo, c.hi) : []).map(h => ({ ...h, fit: fit(h, c.k), access: accessOf(h) })).filter(h => h.fit !== 'no')
      .map(h => { const a = Math.max(h.from == null ? c.lo : h.from, c.lo), b = Math.min(h.to == null ? c.hi : h.to, c.hi), cover = Math.max(0, (b - a + 1) / (c.hi - c.lo + 1)); return { ...h, cover: Math.round(cover * 100) / 100 }; })
      .sort((a, b) => (b.fit === 'exact') - (a.fit === 'exact') || b.cover - a.cover || ACCESS_W[b.access] - ACCESS_W[a.access] || az(a.title, b.title));
    const best = hold[0], access = best ? best.access : 'none', denoms = [...new Set(hold.slice(0, 8).map(h => DENOM[h.denom] || h.denom).filter(Boolean))].sort(az);
    const eras = []; for (const y of [c.lo, Math.round((c.lo + c.hi) / 2), c.hi]) { const r = period ? period(c.t, y) : null; if (r && !eras.some(e => e.label === r.label)) eras.push({ label: r.label, iso: r.iso, at: y, flag: flagAt ? flagAt(c.t, y) : null }); }
    const ev = (eventsIn ? eventsIn(c.t, c.lo, c.hi) : []).slice(0, 4);
    const score = Math.round(weight * (best ? ACCESS_W[access] * (0.5 + 0.5 * best.cover) : ACCESS_W.none) * 100) / 100;
    return {
      id: c.k[0] + '-' + placeKey(c.t).replace(/[^a-z0-9]+/gi, '').toLowerCase().slice(0, 24) + '-' + c.lo,
      kind: c.k, label: KIND[c.k].label, place: { name: c.t.name, iso: c.t.iso, today: c.t.today || null }, from: c.lo, to: c.hi,
      people: [...ppl.values()].map(o => ({ id: o.id, name: o.name, why: [...o.why].sort(), estimated: o.estimated })).sort((a, b) => az(a.name, b.name)),
      count: ppl.size, unit: c.k === 'marriages' ? ['couple', 'couples'] : ['person', 'people'], also: alsoOf(c), surnames: forms, givens, eras, flagToday: flagAt ? flagAt(c.t, year) : null, events: ev, denoms, sources: hold.slice(0, 40), more: Math.max(0, hold.length - 40), access, score, at: { lat: c.t.lat, lon: c.t.lon },
      estimated: c.qs.some(q => q.estimated),
    };
  };
  const all = campaigns.map(finish).sort((a, b) => b.score - a.score || b.count - a.count || az(a.place.name, b.place.name) || a.from - b.from);
  const withSrc = all.filter(c => c.sources.length), gaps = all.filter(c => !c.sources.length);

  /* Where the Atlas lists no register for a place and years there are still places to start: the country's own sources, and the two every country shares. The plan says which. */
  const gapSources = {};
  if (sourcesFor) for (const c of gaps) { const k = c.place.iso; if (k && !gapSources[k]) gapSources[k] = { name: c.place.today || k, sources: sourcesFor(k) }; }
  const everywhere = sourcesFor && gaps.length ? sourcesFor('*') : [];

  /* overlaps: one source that serves several campaigns is one trip */
  const by = new Map();
  for (const c of withSrc) for (const s of c.sources.slice(0, 3)) { const k = s.url || s.title; if (!by.has(k)) by.set(k, { title: s.title, url: s.url || null, provider: s.provider, access: s.access, campaigns: [], people: new Set() }); const o = by.get(k); if (!o.campaigns.includes(c.id)) { o.campaigns.push(c.id); c.people.forEach(p => o.people.add(p.id)); } }
  const overlaps = [...by.values()].filter(o => o.campaigns.length > 1).map(o => ({ ...o, people: o.people.size })).sort((a, b) => b.campaigns.length - a.campaigns.length || b.people - a.people || az(a.title, b.title));

  return {
    places: [...new Map(all.map(c => [c.place.name + '|' + c.place.iso + '|' + c.at.lat + ',' + c.at.lon, { name: c.place.name, iso: c.place.iso, lat: c.at.lat, lon: c.at.lon }])).values()],
    summary: { people, skippedLiving, questions: Qs.length, campaigns: all.length, withSources: withSrc.length, gaps: gaps.length, decide: decide.size, noAnchor },
    start: withSrc.slice(0, 5), later: withSrc.slice(5),
    decide: [...decide.values()].map(d => ({ raw: d.raw, tier: d.tier, why: d.why, cands: d.cands, people: d.people.size })).sort((a, b) => b.people - a.people || az(a.raw, b.raw)),
    gaps, gapSources, everywhere, overlaps,
  };
}

/* The plan as Markdown, for a person to read, print or paste. Names are those of the people the caller chose to keep; the text is a plan, so it only ever says where to look. */
export function planMarkdown(plan, opt = {}) {
  const o = [], s = plan.summary, span = c => (c.from === c.to ? c.from : c.from + '–' + c.to);
  const who = c => c.people.slice(0, opt.names === false ? 0 : 8).map(p => p.name + (p.estimated ? ' (year estimated)' : '')).join('; ') + (opt.names === false ? c.count + ' ' + c.unit[1] : c.count > 8 ? ' and ' + (c.count - 8) + ' more' : '');
  const camp = (c, n) => {
    o.push('### ' + (n ? n + '. ' : '') + c.label + ': ' + c.place.name + (c.place.today && c.place.today !== c.place.name ? ', ' + c.place.today : '') + ', ' + span(c) + ' (' + c.count + ' ' + c.unit[c.count === 1 ? 0 : 1] + ')');
    o.push('- **Who:** ' + who(c));
    if (c.denoms.length) o.push('- **Registers kept by:** ' + c.denoms.join(', ') + (c.denoms.length > 1 ? ' (more than one church or office: check which one the family used)' : ''));
    if (c.surnames.length) o.push('- **Surname, as written and as a register may have it:** ' + c.surnames.slice(0, 8).map(x => x.forms.join(' / ')).join('; ') + (c.surnames.length > 8 ? '; and ' + (c.surnames.length - 8) + ' more surnames' : ''));
    const tr = [...new Set(c.surnames.flatMap(x => x.tries || []))]; if (tr.length) o.push('- **Also try (not yet seen on a record):** ' + tr.slice(0, 12).join(', ') + (tr.length > 12 ? ', and ' + (tr.length - 12) + ' more' : ''));
    if (opt.names !== false && c.givens && c.givens.length) o.push('- **First names, as a register may write them:** ' + c.givens.slice(0, 8).map(x => x.given + ' = ' + [...x.forms, ...x.tries.map(t => t + ' (try)')].slice(0, 10).join(', ')).join('; '));
    const al = c.also || {}, list = (xs, f, n) => xs.slice(0, n).map(f).join('; ');
    if (al.names && al.names.length) o.push('- **The place was also written as:** ' + al.names.join(', ') + ' (search the registers under these too)');
    if (al.near && al.near.length) o.push('- **Neighbouring places to check too:** ' + list(al.near, x => x.name + ' (' + x.km + ' km' + (x.regs ? ', ' + x.regs + ' register list' + (x.regs === 1 ? '' : 's') : '') + ')', 6));
    if (al.keptBy) o.push('- **Where the books are kept now:** ' + list(al.keptBy, x => x.office + (x.kind ? ' (' + x.kind + ')' : ''), 3));
    if (al.churches) o.push('- **Churches near (to write to or visit):** ' + list(al.churches, x => x.n + (x.km != null ? ' (' + x.km + ' km)' : ''), 6));
    if (al.graves) o.push('- **Cemeteries near:** ' + list(al.graves, x => x.n + (x.km != null ? ' (' + x.km + ' km)' : ''), 6));
    if (al.local) o.push('- **Local and offline sources:** ' + list(al.local, x => x.name + (x.from != null ? ' (' + x.from + '–' + (x.to == null ? 'on' : x.to) + ')' : '') + (x.url ? ' ' + x.url : ''), 6));
    if (al.country) o.push('- **Country sources, ' + al.country.name + ':** ' + list(al.country.sources, x => x.title + (x.url ? ' ' + x.url : ''), 4));
    if (c.eras.length) o.push('- **Then:** ' + c.eras.map(e => e.label).join(', then ') + (c.events.length ? '. Also: ' + c.events.map(e => e.n + ' (' + e.f + '–' + e.t + ')').join('; ') : ''));
    if (c.sources.length) { o.push('- **Open:**'); for (const x of c.sources.slice(0, 3)) o.push('  - ' + x.title + ' — ' + x.provider + ', ' + (ACCESS[x.access] || x.access) + (x.from != null ? ', ' + x.from + '–' + (x.to == null ? 'on' : x.to) : '') + (x.fit === 'general' ? ' (a general register: check it holds this kind of record)' : '')); if (c.more) o.push('  - …and ' + c.more + ' more'); }
    else o.push('- **Open:** nothing listed in the Atlas for this place and these years (that does not mean none exist).');
    o.push('');
  };
  o.push('# Research plan', '', s.people + ' people planned (' + s.skippedLiving + ' living people left out). ' + s.questions + ' open questions become ' + s.campaigns + ' pieces of work: ' + s.withSources + ' with a source listed, ' + s.gaps + ' with none listed, ' + s.decide + ' places to decide first.', '');
  if (plan.decide.length) { o.push('## Decide first', 'These place texts could not be pinned to one place, so no piece of work below depends on them. Settling one (in the Tree Canvas fix list) can add more pieces of work here.', ''); for (const d of plan.decide.slice(0, 20)) o.push('- ' + d.raw + ' (' + d.people + (d.people === 1 ? ' person' : ' people') + ')' + ': ' + d.why + (d.cands.length ? '. Could be ' + d.cands.map(c => [c.n, c.region, c.k].filter(Boolean).join(', ')).join(' or ') : '')); o.push(''); }
  if (plan.start.length) { o.push('## Start here', ''); plan.start.forEach((c, i) => camp(c, i + 1)); }
  if (plan.overlaps.length) { o.push('## One source, several pieces of work', ''); for (const x of plan.overlaps.slice(0, 10)) o.push('- ' + x.title + ' (' + x.provider + ', ' + (ACCESS[x.access] || x.access) + '): ' + x.campaigns.length + ' pieces, ' + x.people + ' people'); o.push(''); }
  if (plan.later.length) { o.push('## Then', ''); plan.later.slice(0, 30).forEach(c => camp(c)); }
  if (plan.gaps.length) {
    o.push('## No register listed yet', 'The Atlas has no register volume for these exact places and years yet. That is a gap in the Atlas, not a sign that nothing was kept. Start from the sources for each country, then search by letter or in person, and tell the Atlas what you find.', '');
    const link = x => (x.url ? '[' + x.title + '](' + x.url + ')' : x.title) + ' (' + x.kind.replace(/-/g, ' ') + ', ' + (ACCESS[x.access] || x.access) + ')';
    const groups = new Map(); for (const c of plan.gaps) { const k = c.place.iso || '?'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
    const named = [...groups.entries()].map(([k, cs]) => [(plan.gapSources && plan.gapSources[k] && plan.gapSources[k].name) || k, k, cs]).sort((a, b) => az(a[0], b[0]));
    for (const [nm, k, cs] of named) {
      o.push('### ' + nm + ' · ' + cs.length + (cs.length === 1 ? ' piece of work' : ' pieces of work'));
      const src = (plan.gapSources && plan.gapSources[k] && plan.gapSources[k].sources) || [];
      if (src.length) o.push('Start with: ' + src.slice(0, 5).map(link).join('; ') + '.');
      for (const c of cs.slice(0, 12)) o.push('- ' + c.label + ': ' + c.place.name + ', ' + span(c) + ' (' + c.count + ')');
      if (cs.length > 12) o.push('- …and ' + (cs.length - 12) + ' more');
      o.push('');
    }
    if ((plan.everywhere || []).length) o.push('For every country: ' + plan.everywhere.map(link).join('; ') + '.', '');
  }
  const na = s.noAnchor; if (na.births + na.deaths + na.marriages) o.push('_Left out for want of any year to anchor on: ' + [na.births && na.births + ' births', na.marriages && na.marriages + ' marriages', na.deaths && na.deaths + ' deaths'].filter(Boolean).join(', ') + '._', '');
  return o.join('\n');
}
