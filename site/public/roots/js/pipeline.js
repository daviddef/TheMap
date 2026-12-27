/* The whole import, with no DOM and no network of its own: bytes in, tree + Atlas slice + report + review list out.
   `io` supplies the Atlas's static files (json(path), flag(id)); in the page that is fetch of same-origin files, in the tests it reads disk.
   Nothing here sends the GEDCOM, or anything derived from it, anywhere. */
import { parseGedcom } from './gedcom.js';
import * as model from './model.js';
import { readPeople, prepare, buildTree, exactDate } from './model.js';
import { BUILD } from './build.js';
import { Gazetteer, resolveAll, REAL, COARSE, REVIEW, addCountryNames, parseParts, isoOfCountry, norm } from './resolver.js';
import { buildExport, logText } from './export.js';
import { offerable } from './contribute.js';
import { Overlay, suggestMerges, cleanDate, yearOf } from './workbench.js';
import { buildChecklist, arrange, eventsByPlace } from './checklist.js';
import { buildPlaceReview } from './placereview.js';
import { makeLikely } from './likely.js';
import { makeEnricher } from './enrich.js';
import { detectAncestry } from './ancestry.js';
import { detectMyHeritage } from './myheritage.js';
import { buildConsistency } from './consistency.js';
import { AtlasCore, targetOf, nameTargets, buildAtlas, inside } from './atlas.js';
import { buildPlan } from './plan.js';
import { readTreeJson, placeMentions, describe as describeTree } from './treejson.js';

/* The loading screen's two steps after the tree is built (public/js/load-tree.js): how many places are on the map, and how many people moved (a route of more than one stop, or a
   birth place that is not the death place). Counts only: no name, place or date from the file is ever in the message. */
const count = (n, one, many) => n.toLocaleString('en') + ' ' + (n === 1 ? one : many);
const movers = people => people.filter(p => !p.living && !p.hid && !p.unplaced && ((p.route && p.route.length > 1) || (p.bp && p.dp && p.bp !== p.dp))).length;
const tellMap = (progress, places) => progress('Putting ' + count(places, 'place', 'places') + ' on the map');
const tellMoves = (progress, people) => { const n = movers(people); progress('Tracing journeys (' + (n ? count(n, 'person', 'people') + ' moved' : 'no moves found') + ')'); };

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Session {
  constructor(io, progress) { this.io = io; this.progress = progress || (() => {}); this.gz = new Gazetteer(); this.overrides = new Map(); this.t = {}; this.overlay = new Overlay(); this.liveMode = 'show'; }

  async load(bytes) {
    const T = this.t, tick = (k, t0) => { T[k] = Math.round(now() - t0); };
    let t0 = now(); this.progress('Reading the file');
    this.parsed = parseGedcom(bytes); tick('parse', t0);
    t0 = now(); this.progress('Finding people and places');
    const { people, mentions } = readPeople(this.parsed); this.P = people; this.mentions = mentions;
    this.snap = new Map([...people].map(([id, p]) => [id, { by: p.by, byApprox: p.byApprox, bya: p.bya, dy: p.dy, dya: p.dya, deathKnown: p.deathKnown, srcs: p.srcs.slice() }]));
    const y = prepare(people); this.est = y.est; this.dest = y.dest; tick('model', t0);
    this.mh = detectMyHeritage(this.parsed);         // which MyHeritage tree the file is, so its link is remembered per tree
    this.anc = detectAncestry(this.parsed);           // an Ancestry export carries its tree number in the header, and each person's Ancestry number is the record number
    t0 = now(); this.progress('Reading the Atlas');
    this.core = new AtlasCore(await this.io.json('data/atlas.json')); tick('atlasLoad', t0);
    try { this.families = await this.io.json('data/surname-families.json'); } catch (e) { this.families = []; }       // spellings the Atlas catalogue treats as one name
    /* what the fix list uses to help whoever resolves it: the catalogues of surnames and first names, and which Atlas pages exist to link to (all static files next to the page) */
    this.help = { pages: {}, given: [], sur: [] };
    for (const [k, f] of [['pages', 'data/pages.json'], ['given', 'data/given-names.json'], ['sur', 'data/surname-catalogue.json']]) { try { this.help[k] = await this.io.json(f); } catch (e) { /* the list still works without it */ } }
    t0 = now(); this.progress('Placing ' + mentions.size.toLocaleString('en') + ' different places');
    addCountryNames(this.core.c.countries);
    const r = await resolveAll(mentions, this.gz, this.io, (kind, i, n, cc) => this.progress('Loading the ' + cc + ' places (' + i + ' of ' + n + ')'));
    this.nb = r.byNeighbours; this.res = r.res; this.prior = r.prior; this.countries = r.countries; tick('resolve', t0);
    return this.draw();
  }


  /* A tree.json built elsewhere (see treejson.js): the same Atlas files place it, then the same canvas draws it. No GEDCOM is involved, so nothing here is the fix list's. */
  async loadTree(bytes) {
    this.progress('Reading the file');
    const out = readTreeJson(new TextDecoder('utf-8').decode(bytes));
    if (!out.ok) throw new Error(out.error);
    this.src = out; this.parsed = null; this.mentions = placeMentions(out.tree);
    this.progress('Reading the Atlas');
    this.core = new AtlasCore(await this.io.json('data/atlas.json'));
    addCountryNames(this.core.c.countries);
    /* a place the file already placed (name, coordinates, country) is used as given; the rest are looked up by their text */
    /* the file's own table is read once the country names are known: a name it gives with a country the Atlas does not know is looked up by its text instead */
    const given = out.tree.places; for (const [k, g] of [...given]) { const iso = isoOfCountry(g.cn); if (iso && this.core.c.countries[iso]) g.cn = iso; else given.delete(k); }
    const rest = new Map([...this.mentions].filter(([k]) => !given.has(k)));
    this.progress('Placing ' + rest.size.toLocaleString('en') + ' different places');
    const r = rest.size ? await resolveAll(rest, this.gz, this.io, (kind, i, n, cc) => this.progress('Loading the ' + cc + ' places (' + i + ' of ' + n + ')')) : { res: new Map(), byNeighbours: 0, prior: new Set(), countries: [] };
    this.nb = r.byNeighbours; this.res = r.res; this.prior = r.prior; this.countries = r.countries;
    return this.drawTree();
  }
  async drawTree() {
    const { tree: t0, notes } = this.src, targets = new Map(), of = new Map();
    const given = this.src.tree.places;
    for (const raw of this.mentions.keys()) {
      const g = given.get(raw), tg = g ? { id: 'p|' + g.cn + '|' + raw + '|' + g.lat + '|' + g.lon, name: raw, lat: g.lat, lon: g.lon, iso: g.cn, region: null, kind: 'place' } : targetOf(this.res.get(raw), this.core.c);
      if (!tg) continue; if (!targets.has(tg.id)) targets.set(tg.id, tg); of.set(raw, tg.id); }
    nameTargets(targets);
    const nameOf = raw => { const id = of.get(raw); return id ? targets.get(id).n : null; };
    /* a place the Atlas cannot place stays as the text the file gives (no flag, no country) and the person is marked as one the maps cannot draw */
    const people = t0.people.map(p => {
      if (p.living) return { ...p };
      const bp = nameOf(p.bp);
      return { ...p, bp: bp || p.bp, dp: nameOf(p.dp) || p.dp, bpe: !!p.bpe, unplaced: !bp || undefined,
        route: p.route.map(s => [nameOf(s[0]) || s[0], ...s.slice(1)]), sk: null };
    });
    const used = new Set(); for (const p of people) { if (p.living) continue; if (p.bp) used.add(p.bp); if (p.dp) used.add(p.dp); for (const s of p.route) used.add(s[0]); }
    const keep = new Map([...targets].filter(([, tg]) => used.has(tg.n)));
    tellMap(this.progress, keep.size); tellMoves(this.progress, people);
    this.progress('Drawing flags and regimes');
    const atlas = await buildAtlas(keep, this.core, id => this.io.flag(id));
    const tree = { ...t0, people };
    this.tree = tree; this.atlas = atlas;
    const placed = people.filter(p => !p.living && !p.unplaced).length;
    return { tree, atlas, anc: null, mh: null, kind: 'tree', say: describeTree(notes), report: { people: { individuals: people.length, drawn: placed, living: notes.living }, file: {} }, review: [], timings: { ...this.t }, build: { pipeline: BUILD, model: model.MODEL_BUILD } };
  }

  /* (Re)draw from the current resolutions plus the user's picks. Cheap enough to run after every pick. */
  async draw(living = this.liveMode) {
    if (this.src) return this.drawTree();   // a tree.json: the living rule was applied when it was read and does not depend on the page's toggle
    const T = this.t; let t0 = now(); this.progress('Building the tree');
    const targets = new Map(), of = new Map();
    for (const raw of this.mentions.keys()) {
      const r = this.overrides.has(raw) ? { tier: 'user', place: this.overrides.get(raw) } : this.res.get(raw);
      const t = targetOf(r, this.core.c); if (!t) continue;
      if (!targets.has(t.id)) targets.set(t.id, t); of.set(raw, t.id);
    }
    nameTargets(targets);
    const placeFor = raw => { const id = of.get(raw); return id ? { name: targets.get(id).n } : null; };
    const { tree, report } = buildTree(this.P, placeFor, this.est, this.dest, { living, families: this.families });
    T.tree = Math.round(now() - t0);
    const used = new Set(); for (const p of tree.people) { if (p.bp) used.add(p.bp); if (p.dp) used.add(p.dp); for (const s of p.route || []) used.add(s[0]); }
    const keep = new Map([...targets].filter(([, t]) => used.has(t.n)));
    tellMap(this.progress, keep.size); tellMoves(this.progress, tree.people);
    t0 = now(); this.progress('Drawing flags and regimes');
    const atlas = await buildAtlas(keep, this.core, id => this.io.flag(id)); T.atlas = Math.round(now() - t0);
    this.tree = tree; this.atlas = atlas;
    return { tree, atlas, anc: this.anc, mh: this.mh, report: this.report(report), review: this.review(), timings: { ...T }, build: { pipeline: BUILD, model: model.MODEL_BUILD } };
  }

  /* spellings near the place part of a text, in the country the text names (or, with none, the countries the tree uses most) */
  suggest(raw) {
    const r = this.res.get(raw); if (!r) return [];
    const ccs = r.said ? [r.said] : r.iso ? [r.iso] : [...this.prior].slice(0, 3), first = parseParts(raw, this.gz).map(x => x.trim()).filter(Boolean)[0] || raw;
    return ccs.flatMap(cc => this.gz.suggest(first, cc)).slice(0, 6);
  }
  contributions() { return offerable(this); }

  /* ---- the workbench ---- */
  shown(p) { return p.liv && this.liveMode !== 'show' ? 'Living person' : ((p.given + ' ' + p.sur).trim() || p.id); }
  /* Put every person back as the file states them, apply the user's date edits, re-estimate. Cheap enough to run after each edit. */
  refresh() {
    for (const [id, p] of this.P) { const s = this.snap.get(id); p.by = s.by; p.byApprox = s.byApprox; p.bya = s.bya; p.dy = s.dy; p.dya = s.dya; p.deathKnown = s.deathKnown; p.srcs = s.srcs.slice(); }
    for (const e of this.overlay.edits) {
      const p = this.P.get(e.who); if (!p) continue;
      if (e.op === 'date') { const y = yearOf(e.value); if (!y) continue; if (e.field === 'birth') { p.by = y.y; p.byApprox = y.approx; p.bya = !exactDate(e.value); } else { p.dy = y.y; p.dya = !exactDate(e.value); p.deathKnown = true; } }
      else if (e.op === 'source') p.srcs.push(e.url ? { t: e.title.slice(0, 140), u: e.url } : { t: e.title.slice(0, 140) });
    }
    const y = prepare(this.P); this.est = y.est; this.dest = y.dest;
  }
  workbench() {
    const undrawn = [];
    for (const p of this.P.values()) if (p.by === null) undrawn.push({ id: p.id, name: this.shown(p), place: p.liv && this.liveMode !== 'show' ? null : p.bpRaw });
    undrawn.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
    const merges = suggestMerges(this.P, this.est, this.overlay).slice(0, 300).map(m => ({ ...m, an: this.shown(this.P.get(m.a)), bn: this.shown(this.P.get(m.b)), ay: this.P.get(m.a).by, by: this.P.get(m.b).by, ap: this.P.get(m.a).bpRaw, bp: this.P.get(m.b).bpRaw }));
    return { undrawn: undrawn.slice(0, 500), undrawnTotal: undrawn.length, merges, edits: this.overlay.edits.map(e => ({ ...e, name: this.shown(this.P.get(e.who) || { id: e.who }) })) };
  }
  find(q) {
    const fold = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const t = fold(q || '').trim(); if (t.length < 2) return [];
    const words = t.split(/\s+/).filter(Boolean);                                          // every word typed, in any order: "ivan defranceski" finds Ivan Anton Defranceski
    const out = []; for (const p of this.P.values()) { const n = fold(p.given + ' ' + p.sur); if (words.every(w => n.includes(w)) || p.id.toLowerCase() === t.replace(/^@|@$/g, '')) out.push(p); if (out.length >= 25) break; }
    return out.map(p => ({ id: p.id, name: (p.given + ' ' + p.sur).trim() || p.id, living: !!p.liv, by: p.by, bp: p.bpRaw, est: this.est.has(p.id) }));
  }
  /* One edit from the page. Returns an error string for something the user can fix, or null. */
  edit(e) {
    if (e.op === 'undo') { this.overlay.remove(e.n); this.refresh(); return null; }
    const p = this.P.get(e.who); if (!p) return 'That person is not in the file.';
    if (e.op === 'date') {
      if (e.field !== 'birth' && e.field !== 'death') return 'Which date?';
      const v = cleanDate(e.value); if (!v) return 'Write the date the way GEDCOM does: 1850, ABT 1850, MAR 1850, 12 MAR 1850, BEF 1850 or BET 1840 AND 1845.';
      this.overlay.add({ op: 'date', who: e.who, field: e.field, value: v });
    } else if (e.op === 'note') { const t = String(e.text || '').trim(); if (!t) return 'The note is empty.'; this.overlay.add({ op: 'note', who: e.who, text: t.slice(0, 5000) }); }
    else if (e.op === 'source') {
      const title = String(e.title || '').trim(); if (!title) return 'A source needs a title.';
      const url = String(e.url || '').trim(); if (url && !/^https?:\/\/\S+$/.test(url)) return 'The link must start with http:// or https://.';
      this.overlay.add({ op: 'source', who: e.who, title, url: url || null, page: String(e.page || '').trim() || null });
    } else if (e.op === 'merge') { if (!this.P.get(e.other) || e.other === e.who) return 'Pick two different people.'; this.overlay.add({ op: 'merge', who: e.who, other: e.other }); }
    else if (e.op === 'notsame') { this.overlay.dismiss(e.who, e.other); }
    else if (e.op === 'undo') this.overlay.remove(e.n);
    else return 'Unknown edit.';
    this.refresh(); return null;
  }
  personInfo(id) {
    const p = this.P.get(id); if (!p) return null;
    const rec = this.parsed.nodes.find(n => n.xref === '@' + id + '@'), dt = tag => { const ev = rec && rec.kids.find(k => k.tag === tag), d = ev && ev.kids.find(k => k.tag === 'DATE'); return d ? d.val : null; };
    return { id, name: this.shown(p), birth: dt('BIRT'), death: dt('DEAT'), by: p.by, living: !!p.liv, estimated: this.est.has(id), edits: this.overlay.of(id),
      look: { first: p.given, last: p.sur, by: p.by, dy: p.dy, bp: p.bpRaw || '', dp: p.dpRaw || '', living: !!p.liv },
      help: this.enricher(q => this.shown(q)).personLines(p), nl: this.enricher(q => this.shown(q)).nameLinks(p) };
  }

  /* The file with the chosen edits applied to its own lines, and the change log. mode: 'faithful' | 'enriched' | 'cleaned' | 'shareable'. */
  export(mode = 'enriched', date = new Date().toISOString().slice(0, 10)) {
    const opt = { faithful: {}, enriched: { coords: true }, cleaned: { coords: true, apply: true }, shareable: { coords: true, apply: true, share: true } }[mode];
    if (!opt) throw new Error('unknown export mode ' + mode);
    const ctx = {
      P: this.P, picked: raw => this.overrides.has(raw),
      resolve: raw => (this.overrides.has(raw) ? { tier: 'user', place: this.overrides.get(raw) } : this.res.get(raw)),
      label: p => { const c = this.core.c.countries[p.k]; return [p.n, p.region, c ? c[0] : p.k].filter(Boolean).join(', '); },
      atlasId: p => { const a = this.core.match(p.n, p.k, p.y, p.x); return a ? String(a[0]) : null; },
    };
    const r = buildExport(this.parsed, ctx, { ...opt, date, overlay: this.overlay });
    return { ...r, logText: logText(r, mode) };
  }

  /* THE RESEARCH PLAN for the whole file (see plan.js). Same inputs as the fix list: only places the resolver is sure of give a campaign its place; the rest are «decide first».
     opt.living false (the default here) leaves living people out altogether. */
  async plan(opt = {}) {
    const core = this.core, living = opt.living === true;
    const resolve = raw => (this.overrides.has(raw) ? { tier: 'user', place: this.overrides.get(raw) } : this.res.get(raw));
    const SURE = new Set([...REAL, 'user']);
    const locate = raw => { const r = resolve(raw); if (!r || !SURE.has(r.tier)) return null; const t = targetOf(r, core.c); if (!t || t.kind !== 'place') return null; const c = core.c.countries[t.iso]; return { ...t, today: c ? c[0] : null }; };
    const unsure = raw => { const r = resolve(raw); return r ? { tier: r.tier, cands: (r.cands || []).map(c => ({ n: c.n, region: c.region || null, k: c.k })) } : null; };
    const period = (t, y) => { const rg = core.eraRegime(core.regionOf(t.lat, t.lon), y); if (!rg) return null; const iso = core.c.riso[rg]; return iso ? { label: (core.c.regimes[rg] || {}).label || rg, iso } : null; };
    const colsIn = (t, from, to) => { const a = core.match(t.name, t.iso, t.lat, t.lon); if (!a) return []; return a[6].filter(c => (c[2] === null || c[2] <= to) && (c[3] === null || from <= c[3])).map(c => ({ title: c[0], url: c[1], from: c[2], to: c[3], provider: core.c.prov[c[4]] || '' })); };
    const eventsIn = (t, from, to) => core.c.events.filter(e => e.f <= to && e.t >= from && (e.g || (e.poly && e.poly.some(r => inside(t.lat, t.lon, r))))).sort((a, b) => (b.t - b.f) - (a.t - a.f)).map(e => ({ n: e.n, ty: e.ty, f: e.f, t: e.t }));
    /* the spellings to look for, from the Atlas's catalogues of surnames and first names (the same ones the fix list's help reads). forms = one name met on records, or a plain rule (an index folding the
       accents, a Latin case ending); tries = a lead, never met on a record. A name no catalogue holds still gets its accent-free form, which an index may use. */
    const h = this.help || { given: [], sur: [] }, fold = x => String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (!this.nmaps) { this.nmaps = { sur: new Map(), given: new Map() }; for (const [k, list] of [['sur', h.sur], ['given', h.given]]) for (const f of list || []) for (const [x] of f.m) this.nmaps[k].set(fold(x), f); }
    const nameForms = (kind, name) => {
      const base = fold(name), f = this.nmaps[kind].get(base), seen = new Set([base]), forms = [], tries = [];
      const add = (to, x) => { const k = fold(x); if (k && !seen.has(k)) { seen.add(k); to.push(x); } };
      if (f) { for (const [x, st] of f.m) if (st === 'same' || st === 'attested' || st === 'rule') add(forms, x); for (const [x, st] of f.m) if (st === 'lead') add(tries, x); }
      const plain = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, ''); if (plain !== name && !forms.some(x => x.toLowerCase() === plain.toLowerCase())) forms.push(plain);   // the accent-free form an index may use
      return { forms: forms.slice(0, 24), tries: tries.slice(0, 12) };
    };
    /* the id of the flag over a place in a year (the Atlas's own flag files, /fl/<id>.svg): the regime's flag where the era table names one, else the country's, as the canvas's flags do */
    const flagAt = (t, y) => { const rg = core.eraRegime(core.regionOf(t.lat, t.lon), y), iso0 = core.c.territory[t.iso] || t.iso; let iso = rg ? core.c.riso[rg] : null; if (!iso || !core.c.flagMap[iso]) iso = iso0; return core.flagAtYear(iso, y) || core.flagAtYear(iso0, y) || null; };
    const shown = p => (p.liv && !living ? 'Living person' : ((p.given || '') + ' ' + (p.sur || '')).trim() || p.id);
    let csrc = null; try { csrc = await this.io.json('data/country-sources.json'); } catch (e) { csrc = null; }   // a few sources to start from for each country: one file, the same for everyone, so reading it says nothing about a tree
    const sourcesFor = iso => ((csrc && csrc[iso]) || []).map(([title, url, kind, access]) => ({ title, url, kind, access }));
    /* AROUND A PLACE, from the Atlas file already on the page (nothing is asked for): the names it went by in these years, and the places within 25 km that have register lists of their own */
    const kmB = (la, lo, lb, ob) => { const x = (ob - lo) * Math.cos(((la + lb) / 2) * Math.PI / 180), y = lb - la; return Math.hypot(x, y) * 111.2; };
    const aroundFor = (t, from, to) => {
      const ap = core.match(t.name, t.iso, t.lat, t.lon), names = [];
      if (ap) for (const [f, u, n] of ap[8] || []) if ((f == null || f <= to) && (u == null || from < u) && n && n !== t.name && !names.includes(n)) names.push(n);
      const near = [];
      for (const p of core.c.places) {
        if (Math.abs(p[3] - t.lat) > 0.25 || ap && p[0] === ap[0]) continue;
        const km = kmB(t.lat, t.lon, p[3], p[4]); if (km > 25 || (km < 1.5 && p[1] === t.name)) continue;
        near.push({ id: p[0], name: p[1], iso: p[2], km: Math.round(km), regs: (p[6] || []).length });
      }
      near.sort((a, b) => (b.regs > 0) - (a.regs > 0) || a.km - b.km || (a.name < b.name ? -1 : 1));
      return { names, near: near.slice(0, 6) };
    };
    const extrasFor = t => (this.pextra && this.pextra.get(t.name + '|' + t.iso + '|' + t.lat + ',' + t.lon)) || null;
    const env = { P: this.P, est: this.est, dest: this.dest, keep: p => living || !p.liv, shown, locate, unsure, period, colsIn, eventsIn, sourcesFor, flagAt, nameForms, aroundFor, extrasFor, families: this.families || [], year: opt.year };
    /* The Roots data slice lists few collections per place. When the page can reach the Atlas's published place files (io.published), the plan reads those instead: they carry each
       collection's kind of record, its years and how open it is. One pass finds the places the plan needs, one fetch per place, then the plan is made again with them. */
    const get = opt.published || this.io.published;
    if (get) {
      const first = buildPlan({ ...env, colsIn: () => [] }), pub = new Map();
      await this.loadPublished(first.places, pub, get);
      env.colsIn = (t, from, to) => { const cs = pub.get(t.name + '|' + t.iso + '|' + t.lat + ',' + t.lon); return cs ? cs.filter(c => (c.from == null || c.from <= to) && (c.to == null || from <= c.to)) : colsIn(t, from, to); };
    }
    return buildPlan(env);
  }

  /* Which published file is this place? The id index lists names and other names by country; a name that fits more than one place is settled by distance (the files carry coordinates). */
  async loadPublished(places, into, get) {
    if (!this.pids) { const d = await get('place-ids.json'); const m = new Map(); for (const r of (d && d.places) || []) for (const n of [r[1], ...(r[5] || [])]) { const k = norm(n) + '|' + r[2]; if (!m.has(k)) m.set(k, []); m.get(k).push(r[0]); } this.pids = m; this.pfiles = new Map(); }
    for (const t of places) {
      const ids = [...new Set(this.pids.get(norm(t.name) + '|' + t.iso) || [])].slice(0, 5); let best = null, bd = 25;
      for (const id of ids) {
        let f = this.pfiles.get(id); if (f === undefined) { try { f = await get('p/' + id + '.json'); } catch (e) { f = null; } this.pfiles.set(id, f || null); }
        if (!f) continue; const d = Math.hypot((f.lat - t.lat) * 111, (f.lon - t.lon) * 111 * Math.cos(t.lat * Math.PI / 180));
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        /* collections (a FamilySearch collection, ranked by how near it is to the place) and volumes (the books themselves, with their waypoints) say much the same; each book is listed once */
        const out = new Map(), K = { Births: 'b', Marriages: 'm', Deaths: 'd' }, key = h => h.title + '|' + h.from + '|' + h.to;
        for (const c of best.collections || []) { const h = { title: c.title, url: c.url, from: c.from == null ? null : c.from, to: c.to == null ? null : c.to, provider: c.provider === 'familysearch' ? 'FamilySearch' : c.provider, access: c.access, kinds: c.kinds || [], denom: c.denom || null }; out.set(key(h), h); }
        for (const v of best.volumes || []) { const h = { title: v.t, url: v.url, from: v.from == null ? null : v.from, to: v.to == null ? null : v.to, provider: 'FamilySearch', access: 'account', kinds: (v.kinds || []).map(k => K[k]).filter(Boolean), denom: v.conf || null }; if (!out.has(key(h))) out.set(key(h), h); }
        into.set(t.name + '|' + t.iso + '|' + t.lat + ',' + t.lon, [...out.values()]);
        /* the rest of what the place file says, for the plan's «Also look»: older names, who keeps the books, churches and cemeteries near, local transcriptions (all public, all about the place) */
        const keep = (list, n, f) => (Array.isArray(list) ? list.slice(0, n).map(f) : []);
        (this.pextra = this.pextra || new Map()).set(t.name + '|' + t.iso + '|' + t.lat + ',' + t.lon, {
          older: keep((best.names || []).filter(x => x && x.kind === 'older'), 8, x => x.n),
          keptBy: keep(best.held_by, 3, h => ({ office: h.office, kind: h.kind, what: h.what, url: h.url || null })),
          churches: keep(best.parishes, 6, x => ({ n: x.n, km: x.km })), graves: keep(best.graves, 6, x => ({ n: x.n, km: x.km })),
          local: keep(best.local, 6, l => ({ name: l.name, url: l.url || null, kinds: l.kinds || [], from: l.from == null ? null : l.from, to: l.to == null ? null : l.to, access: l.access || null })) });
      }
    }
  }

  /* The fix list for the tree they keep elsewhere. opt.living false names living people as 'Living person' and leaves their places out. */
  checklist(opt = {}) {
    const core = this.core, living = opt.living !== false;
    const label = p => { const c = core.c.countries[p.k]; return [p.n, p.region, c ? c[0] : p.k].filter(Boolean).join(', '); };
    const resolve = raw => (this.overrides.has(raw) ? { tier: 'user', place: this.overrides.get(raw) } : this.res.get(raw));
    const out = buildChecklist({ parsed: this.parsed, P: this.P, est: this.est, dest: this.dest, living, label,
      merges: suggestMerges(this.P, this.est, this.overlay), resolve, byRaw: this.eventsFor(living), likely: this.likelyFor(living) });
    /* checks that need the whole life or the Atlas: only places the resolver is sure of are used, so a guess never raises a flag */
    const SURE = new Set([...REAL, 'user']);
    const locate = raw => { const r = resolve(raw); if (!r || !SURE.has(r.tier)) return null; const t = targetOf(r, core.c); if (!t || t.kind !== 'place') return null; const c = core.c.countries[t.iso]; return { ...t, today: c ? c[0] : null }; };
    const period = (t, y) => { const rg = core.eraRegime(core.regionOf(t.lat, t.lon), y); if (!rg) return null; const iso = core.c.riso[rg]; return iso ? { label: (core.c.regimes[rg] || {}).label || rg, iso } : null; };
    const cols = (t, y) => { const a = core.match(t.name, t.iso, t.lat, t.lon); if (!a) return []; return a[6].filter(c => (c[2] === null || c[2] <= y) && (c[3] === null || y <= c[3])).map(c => ({ title: c[0], url: c[1], from: c[2], to: c[3], provider: core.c.prov[c[4]] || '' })); };
    const shown = p => (p.liv && !living ? 'Living person' : ((p.given || '') + ' ' + (p.sur || '')).trim() || p.id);
    const { suspect, leads, ages } = buildConsistency({ parsed: this.parsed, P: this.P, est: this.est, dest: this.dest, keep: p => living || !p.liv, shown, locate, period, cols, families: this.families || [] });
    const at = out.sections.findIndex(s => s.key === 'dates') + 1;
    out.sections.splice(at, 0,
      { key: 'suspect', title: 'People whose life does not add up', how: 'Several kinds of check on a whole life: events after a death or before a birth, a marriage too young or after a spouse died, two different birth or death years, places too far apart for the years between them, and a surname that changes between father and child. Recorded years only, and only places the Atlas is sure of. Each is a place to look, not a verdict: “Leave as is” hides one you know is right.', items: suspect },
      { key: 'ages', title: 'Today’s country on an older date', how: 'Places written with today’s country for a date when the Atlas shows another power ruling it (for example South Africa under Dutch or British rule). Often fine: it is how people name a place today. Your tree may want the name used at the time, and the maps already draw the flag of the day.', items: ages },
      { key: 'leads', title: 'Where to look next', how: 'People with no parents in your file, born where the Atlas lists a record collection for those years. The links open the collection’s own site; nothing from your file is sent.', items: leads });
    arrange(out);
    this.enricher(shown, opt.ancestry).enrich(out);
    out.counts = Object.fromEntries(out.sections.map(s => [s.key, s.items.length]));
    return out;
  }

  /* The Atlas's help for a row or a person (enrich.js), asked of this session's own resolutions. `shown` names people the way the page is showing them. */
  enricher(shown, ancestry) {
    const resolve = raw => (this.overrides.has(raw) ? { tier: 'user', place: this.overrides.get(raw) } : this.res.get(raw));
    const target = raw => { const t = targetOf(resolve(raw), this.core.c); return t && t.kind === 'place' ? { name: t.name, lat: t.lat, lon: t.lon, iso: t.iso, region: t.region } : null; };
    const h = this.help || { pages: {}, given: [], sur: [] };
    return makeEnricher({ core: this.core, pages: h.pages, given: h.given, sur: h.sur, target, P: this.P, shown, est: this.est, dest: this.dest, ancestry });
  }

  pick(raw, cand) { if (cand) this.overrides.set(raw, cand); else this.overrides.delete(raw); this.lkMemo = null; }

  /* the walk of the file's events by place text, once per living setting, and the neighbour scorer built over it (likely.js); a pick changes what is firm, so it clears the scorer */
  eventsFor(living) {
    const shown = p => (p.liv && !living ? 'Living person' : ((p.given || '') + ' ' + (p.sur || '')).trim() || p.id), ck = living ? 'l' : 'h';
    return (this.evMemo = this.evMemo || {})[ck] || (this.evMemo[ck] = eventsByPlace(this.parsed, this.P, shown, p => living || !p.liv));
  }
  likelyFor(living) {
    const ck = living ? 'l' : 'h', SURE = ['confident', 'confident-by-region', 'user'], core = this.core, rmemo = new Map();
    const firm = raw => { const r = this.overrides.has(raw) ? { tier: 'user', place: this.overrides.get(raw) } : this.res.get(raw); const p = r && r.place; return p && SURE.includes(r.tier) ? { y: p.y, x: p.x, k: p.k, region: p.region || null } : null; };
    const regime = (y, x, yr) => { const k = Math.round(y * 20) + '|' + Math.round(x * 20) + '|' + yr; if (rmemo.has(k)) return rmemo.get(k); const rg = core.eraRegime(core.regionOf(y, x), yr) || null; rmemo.set(k, rg); return rg; };
    return (this.lkMemo = this.lkMemo || {})[ck] || (this.lkMemo[ck] = makeLikely({ P: this.P, byRaw: this.eventsFor(living), firm, regime }));
  }

  /* a place the way the fix list writes it, to paste into a tree: name, region, country */
  placeLabel(p) { const c = this.core.c.countries[p.k]; return [p.n, p.region, c ? c[0] : p.k].filter(Boolean).join(', '); }

  /* The Tree Canvas's Places tab (placereview.js): every place text the Atlas could not settle exactly, with who uses it and the Atlas's help, as a checklist. It reads, and
     changes nothing. opt.living false leaves out living people and any text only they use. */
  places(opt = {}) {
    const living = opt.living !== false, shown = p => (p.liv && !living ? 'Living person' : ((p.given || '') + ' ' + (p.sur || '')).trim() || p.id);
    const label = p => this.placeLabel(p);
    const events = this.eventsFor(living), en = this.enricher(shown, opt.ancestry);
    return buildPlaceReview({ mentions: this.mentions, res: this.res, overrides: this.overrides, events, living, label, likely: this.likelyFor(living), enrich: o => en.enrich(o) });
  }

  report(treeReport) {
    const by = {}, w = {}; let total = 0, real = 0, drawable = 0, named = 0, claims = 0, claimsDrawable = 0;
    for (const [k, c] of this.mentions) {
      const r = this.overrides.has(k) ? { tier: 'user', place: this.overrides.get(k) } : this.res.get(k), t = r.tier;
      by[t] = (by[t] || 0) + 1; w[t] = (w[t] || 0) + c; total += c;
      if (REAL.has(t) || t === 'user') { real += c; named += c; } else if (t === 'district') named += c;
      const drawn = !!targetOf(r, this.core.c); if (drawn) drawable += c;               // counted only if there is something to draw
      if (t !== 'region' && t !== 'country-only') { claims += c; if (drawn) claimsDrawable += c; }   // a text that names a place, not just a region or a country
    }
    return { file: { ...this.parsed.report }, people: treeReport,
      places: { distinct: this.mentions.size, mentions: total, byTier: by, mentionsByTier: w, atRealPlace: real, atNamedPlace: named, drawableAtSomeLevel: drawable,
        placeNameMentions: claims, realOfNamedPct: claims ? real / claims : 0, drawableOfNamedPct: claims ? claimsDrawable / claims : 0, realPct: total ? real / total : 0, namedPct: total ? named / total : 0, drawablePct: total ? drawable / total : 0, countriesLoaded: this.countries.length, priorCountries: [...this.prior], byNeighbours: this.nb } };
  }

  /* Everything that is not an exact place, A to Z (a list people can scan), with the candidates the resolver found. Picks are applied. */
  review() {
    const out = [];
    for (const [raw, count] of this.mentions) {
      const r = this.res.get(raw), picked = this.overrides.has(raw);
      if (REAL.has(r.tier) && !picked) continue;
      out.push({ raw, count, tier: picked ? 'user' : r.tier, iso: r.iso, cands: r.cands, picked: picked ? this.overrides.get(raw) : null });
    }
    return out.sort((a, b) => a.raw.localeCompare(b.raw, 'en'));
  }
}

export { REAL, COARSE, REVIEW };
