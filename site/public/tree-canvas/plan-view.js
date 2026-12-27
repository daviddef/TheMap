/* The Plan tab: one plan of attack for the whole file (the reader's plan(), roots/js/plan.js). READ-ONLY: it never edits, picks, joins or draws anything on the canvas, and it keeps nothing.
   It is drawn from the plan the worker made, with textContent and attributes only (never HTML), so a place text or a name from the file cannot become markup. Nothing is sent anywhere: the
   plan is made on this device. By default it also reads the Atlas's public place files for the places in the plan (the full register lists), which shows the site which PLACES the plan needs, never a name;
   the "use only the lists on this page" icon turns that off, and the choice is kept in this browser.
   The page hands this module: root (the pane), ask(full) (posts to the worker), doc. */
import { mk, copyText, ibtn } from './fixlist-rows.js';
import { planMarkdown, ACCESS } from '../roots/js/plan.js';

const span = c => (c.from === c.to ? String(c.from) : c.from + '–' + c.to);
const okHref = u => (/^https?:\/\//i.test(u || '') ? u : '');
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const MORE = 8;

export function createPlanView({ root, ask, doc = document, download }) {
  const KEY = 'ra-plan-local-only';   // set when the visitor chose to read no place files
  const localOnly = () => { try { return globalThis.localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const keepLocal = on => { try { if (on) globalThis.localStorage.setItem(KEY, '1'); else globalThis.localStorage.removeItem(KEY); } catch (e) { /* the choice lasts this page only */ } };
  let plan = null, full = false, asked = false, failed = '', noGedcom = false;
  const el = (tag, cls, text) => mk(doc, tag, cls, text);
  const btn = (text, title, fn, cls) => { const b = el('button', 'stbtn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (title) b.title = title; b.onclick = fn; return b; };

  /* one piece of work, as a card */
  function card(c, n) {
    const a = el('article', 'fxplan-card'), h = el('h3', 'fxplan-h');
    if (n) h.append(el('span', 'fxplan-n', String(n)));
    h.append(el('span', null, c.label + ': ' + c.place.name + (c.place.today && c.place.today !== c.place.name ? ', ' + c.place.today : '') + ', ' + span(c)));
    a.append(h);
    const meta = el('p', 'fxplan-meta');
    meta.append(el('span', 'fxplan-chip fxplan-count', c.count + ' ' + c.unit[c.count === 1 ? 0 : 1]));   // the count is a little pill, first in the row
    /* the flags are the Atlas's own (/fl/<id>.svg), shown only while the full lists are on, so the offline icon still means no request leaves the page */
    const flagImg = id => { if (!full || id == null || !/^[\w.-]+$/.test(String(id))) return null; const i = el('img', 'fxplan-flag'); i.alt = ''; i.src = '/fl/' + id + '.svg'; i.loading = 'lazy'; return i; };
    if (c.eras.length) {
      const chip = el('span', 'fxplan-chip fxplan-then'); chip.append(el('i', null, 'Then '));
      c.eras.forEach((e, n) => { const f = flagImg(e.flag); if (n) chip.append(', then '); if (f) chip.append(f); chip.append(e.label); });
      meta.append(chip);
    }
    if (c.place.today) { const chip = el('span', 'fxplan-chip fxplan-today'); chip.append(el('i', null, 'Today ')); const f = flagImg(c.flagToday); if (f) chip.append(f); chip.append(c.place.today); meta.append(chip); }
    meta.append(el('span', 'fxplan-chip fxplan-acc-' + c.access, ACCESS[c.access] || c.access));
    if (c.estimated) meta.append(el('span', 'fxplan-chip', 'some years estimated'));
    a.append(meta);
    const line = (k, t) => { const p = el('p', 'fxplan-line'); p.append(el('b', null, k + ' '), t); return p; };
    /* a short list with «and N more» that opens the rest where it stands (the plan carries every name, so there is nothing to fetch) */
    const listLine = (k, items, sep, tail) => {
      const p = el('p', 'fxplan-line'), head = () => el('b', null, k + ' ');
      if (items.length <= MORE) { p.append(head(), items.join(sep)); return p; }
      const m = btn('and ' + (items.length - MORE) + ' more' + tail, 'Show all ' + items.length, () => p.replaceChildren(head(), items.join(sep)), 'fxplan-more');
      p.append(head(), items.slice(0, MORE).join(sep) + ' ', m);
      return p;
    };
    const names = c.people.map(p => p.name).filter(Boolean);
    if (names.length) a.append(listLine('Who', names, '; ', ''));
    if (c.surnames.length) a.append(listLine('Surname', c.surnames.map(x => x.forms.join(' / ')), '; ', ' surnames'));
    const tries = [...new Set(c.surnames.flatMap(x => x.tries || []))];
    if (tries.length) a.append(listLine('Also try', tries, ', ', ' spellings'));
    /* a first name can have dozens of forms (Latin cases, other languages): the first ten on the card, the count of the rest, every one in the copied text */
    const gv = (c.givens || []).map(x => x.given + ': ' + (x.forms.slice(0, 10).join(', ') || 'no form met on a record') + (x.forms.length > 10 ? ' and ' + (x.forms.length - 10) + ' more' : '') + (x.tries && x.tries.length ? ' (+' + x.tries.length + ' leads, in the copied text)' : ''));
    if (gv.length) a.append(listLine('First names', gv, '; ', ' names'));
    /* ALSO LOOK: one folded block, so the card stays short: neighbours, old names, who keeps the books, churches, cemeteries, local sources, the country's own */
    const al = c.also || {}, bits = [];
    const link = (t, u) => { const h = okHref(u); if (!h) return el('span', null, t); const l = el('a', null, t); l.href = h; l.target = '_blank'; l.rel = 'noopener noreferrer'; return l; };
    const row = (k, nodes) => { const p = el('p', 'fxplan-line'); p.append(el('b', null, k + ' ')); nodes.forEach((n, i) => { if (i) p.append('; '); p.append(n); }); return p; };
    if (al.names && al.names.length) bits.push(row('Also written as', [el('span', null, al.names.join(', ') + ' (search the registers under these too)')]));
    if (al.near && al.near.length) bits.push(row('Neighbours', al.near.map(x => el('span', null, x.name + ' · ' + x.km + ' km' + (x.regs ? ' · ' + x.regs + (x.regs === 1 ? ' register list' : ' register lists') : '')))));
    if (al.keptBy) bits.push(row('Books kept now by', al.keptBy.map(x => link(x.office + (x.kind ? ' (' + x.kind + ')' : ''), x.url))));
    if (al.churches) bits.push(row('Churches near', al.churches.map(x => el('span', null, x.n + (x.km != null ? ' · ' + x.km + ' km' : '')))));
    if (al.graves) bits.push(row('Cemeteries near', al.graves.map(x => el('span', null, x.n + (x.km != null ? ' · ' + x.km + ' km' : '')))));
    if (al.local) bits.push(row('Local sources', al.local.map(x => link(x.name + (x.from != null ? ' · ' + x.from + '–' + (x.to == null ? 'on' : x.to) : ''), x.url))));
    if (al.country) bits.push(row('Country sources, ' + al.country.name, al.country.sources.map(x => link(x.title, x.url))));
    if (bits.length) { const d = el('details', 'fxplan-also'), sm = el('summary', null, 'Also look: ' + [al.near && 'neighbours', al.names && 'old names', al.keptBy && 'who keeps the books', al.churches && 'churches', al.graves && 'cemeteries', al.local && 'local sources', al.country && 'country sources'].filter(Boolean).join(', ')); d.append(sm, ...bits); a.append(d); }
    if (c.denoms.length) a.append(line('Kept by', c.denoms.join(', ') + (c.denoms.length > 1 ? ' (more than one church or office: check which the family used)' : '')));
    if (c.events.length) a.append(line('Also then', c.events.map(e => e.n + ' (' + e.f + '–' + e.t + ')').join('; ')));
    if (c.sources.length) {
      const ul = el('ul', 'fxplan-src');
      const item = s => {
        const li = el('li'), href = okHref(s.url);
        if (href) { const l = el('a', null, s.title); l.href = href; l.target = '_blank'; l.rel = 'noopener noreferrer'; li.append(l); } else li.append(el('span', null, s.title));
        li.append(el('span', 'fxplan-sub', ' · ' + (s.provider || '') + (s.from != null ? ', ' + s.from + '–' + (s.to == null ? 'on' : s.to) : '') + (s.fit === 'general' ? ' · a general register: check it holds this kind of record' : '')));
        return li;
      };
      for (const s of c.sources.slice(0, 4)) ul.append(item(s));
      /* «and N more» is a button: it opens the rest of the list in place */
      if (c.sources.length > 4 || c.more) {
        const left = c.sources.length - 4, tail = () => el('li', 'fxplan-sub', '…and ' + c.more + ' more on this place’s page in the Atlas');
        if (left > 0) {
          const li = el('li');
          li.append(btn('…and ' + (left + c.more) + ' more', 'Show the other registers', () => ul.replaceChildren(...c.sources.map(item), ...(c.more ? [tail()] : [])), 'fxplan-more'));
          ul.append(li);
        } else ul.append(tail());
      }
      a.append(ul);
    } else a.append(el('p', 'fxplan-none', 'No register is listed in the Atlas for this place and these years. That does not mean none exist: see the country sources under “No register listed yet”.'));
    return a;
  }
  function section(title, note, open) {
    const d = el('details', 'fxplan-sec'); if (open) d.open = true;
    const s = el('summary', null, title); d.append(s); if (note) d.append(el('p', 'fxplan-note', note));
    return d;
  }

  function draw() {
    root.replaceChildren();
    const head = el('div', 'fxplan-top');
    head.append(el('p', 'fxplan-lead', 'One plan for the whole file: where to look, in what order, and what was going on there. It says where to look. It never says a record does not exist. Living people are planned too: the plan is made on this device and keeps nothing.'));
    root.append(head);
    if (noGedcom) { root.append(el('p', 'stsub', 'A tree.json has no GEDCOM places and years to plan from. Open a GEDCOM to get a plan.')); return; }
    if (failed) { root.append(el('p', 'stsub', 'The plan could not be made: ' + failed)); const b = btn('Try again', '', () => run(full)); root.append(b); return; }
    if (!plan) { root.append(el('p', 'stsub fxplan-wait', asked ? 'Making the plan…' : 'The plan is made on this device when you open this tab.')); return; }
    const s = plan.summary, bar = el('div', 'fxplan-bar');
    const ib = (icon, title, fn, cls, short) => { const b = ibtn(doc, icon, title, fn, 'fxplan-b' + (cls ? ' ' + cls : '')); b.setAttribute('aria-label', short || title); return b; };   // an icon only: the words are its tooltip and its screen-reader name
    bar.append(
      ib('copy', 'Copy as text: the plan as Markdown, with names', e => copyText(doc, planMarkdown(plan), e.currentTarget), '', 'Copy as text'),
      ib('anon', 'Copy without names: counts instead of names, to share a plan without the people', e => copyText(doc, planMarkdown(plan, { names: false }), e.currentTarget), '', 'Copy without names'));
    if (download) bar.append(ib('download', 'Download the plan as a Markdown file (research-plan.md)', () => download('research-plan.md', planMarkdown(plan)), '', 'Download'));
    if (!full) bar.append(ib('lists', 'Add the Atlas’s full register lists: '+'Reads the Atlas’s public place files for the places in this plan (about 4 MB, then one small file per place). The site’s server log can then see which PLACES you looked up, never a name.', () => run(true), 'fxplan-full', 'Add the Atlas’s full register lists'));
    else bar.append(ib('offline', 'Use only the lists already on this page: reads no place files, so the site sees nothing. The plan may list fewer registers.', () => run(false), 'fxplan-local', 'Use only the lists already on this page'));
    head.append(bar);
    if (full) head.append(el('p', 'fxplan-note', 'Using the Atlas’s full register lists for the places in this plan. That reads public place and flag files, so the site can see which places (never names) you looked up; the cloud icon turns it off.'));
    else head.append(el('p', 'fxplan-note', 'This plan uses only the register lists already on this page, and reads no place files. The database icon adds the Atlas’s full register lists, which finds more books for each place.'));
    head.append(el('p', 'fxplan-sum', plural(s.people, 'person', 'people') + ' planned' + (s.skippedLiving ? ' (' + plural(s.skippedLiving, 'living person', 'living people') + ' left out)' : '') + '. ' + plural(s.questions, 'open question', 'open questions') + ' become ' + plural(s.campaigns, 'piece of work', 'pieces of work') + ': ' + s.withSources + ' with a register listed, ' + s.gaps + ' with none listed, ' + plural(s.decide, 'place', 'places') + ' to decide first.'));
    if (!s.campaigns && !s.decide) { root.append(el('p', 'stsub', 'Nothing to plan: no person here has a place and a year to look for.')); return; }

    if (plan.decide.length) {
      const d = section('Decide first · ' + plan.decide.length, 'These place texts could not be pinned to one place, so no piece of work below depends on them. Settling one on the Places tab can add more pieces of work here.', false), ul = el('ul', 'fxplan-list');
      for (const x of plan.decide.slice(0, 40)) { const li = el('li'); li.append(el('b', null, x.raw), el('span', 'fxplan-sub', ' · ' + plural(x.people, 'person', 'people') + ' · ' + x.why + (x.cands.length ? '. Could be ' + x.cands.map(c => [c.n, c.region, c.k].filter(Boolean).join(', ')).join(' or ') : ''))); ul.append(li); }
      if (plan.decide.length > 40) ul.append(el('li', 'fxplan-sub', '…and ' + (plan.decide.length - 40) + ' more, in the copied text'));
      d.append(ul); root.append(d);
    }
    if (plan.start.length) { const d = section('Start here · ' + plan.start.length, 'The pieces of work that answer the most people with a register you can open.', true); plan.start.forEach((c, i) => d.append(card(c, i + 1))); root.append(d); }
    if (plan.later.length) { const d = section('Then · ' + plan.later.length, null, false); plan.later.slice(0, 30).forEach(c => d.append(card(c))); if (plan.later.length > 30) d.append(el('p', 'fxplan-note', plan.later.length - 30 + ' more are in the copied text.')); root.append(d); }
    if (plan.overlaps.length) {
      const d = section('One source, several pieces of work · ' + plan.overlaps.length, 'Open it once and work through every piece it serves.', false), ul = el('ul', 'fxplan-list');
      for (const o of plan.overlaps.slice(0, 12)) { const li = el('li'), href = okHref(o.url); if (href) { const a = el('a', null, o.title); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a); } else li.append(el('b', null, o.title)); li.append(el('span', 'fxplan-sub', ' · ' + (o.provider || '') + ' · ' + plural(o.campaigns.length, 'piece', 'pieces') + ', ' + plural(o.people, 'person', 'people'))); ul.append(li); }
      d.append(ul); root.append(d);
    }
    if (plan.gaps.length) {
      const d = section('No register listed yet · ' + plan.gaps.length, 'The Atlas has no register volume for these exact places and years yet. That is a gap in the Atlas, not a sign that nothing was kept. Start from the sources for each country, then search by letter or in person, and tell the Atlas what you find.', false);
      const srcLine = (x, li) => { const href = okHref(x.url); if (href) { const a = el('a', null, x.title); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a); } else li.append(el('b', null, x.title)); li.append(el('span', 'fxplan-sub', ' · ' + String(x.kind || '').replace(/-/g, ' ') + ' · ' + (ACCESS[x.access] || x.access || ''))); };
      const groups = new Map(); for (const c of plan.gaps) { const k = c.place.iso || '?'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
      const gs = plan.gapSources || {}, named = [...groups.entries()].map(([k, cs]) => [(gs[k] && gs[k].name) || k, k, cs]).sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'en'));
      for (const [nm, k, cs] of named) {
        d.append(el('h4', 'fxplan-cty', nm + ' · ' + plural(cs.length, 'piece of work', 'pieces of work')));
        const src = (gs[k] && gs[k].sources) || [];
        if (src.length) { d.append(el('p', 'fxplan-sub', 'Start with:')); const sl = el('ul', 'fxplan-list'); for (const x of src.slice(0, 5)) { const li = el('li'); srcLine(x, li); sl.append(li); } d.append(sl); }
        const ul = el('ul', 'fxplan-list');
        for (const c of cs.slice(0, 12)) { const li = el('li'); li.append(el('b', null, c.label + ': ' + c.place.name + ', ' + span(c)), el('span', 'fxplan-sub', ' · ' + plural(c.count, c.unit[0], c.unit[1]))); ul.append(li); }
        if (cs.length > 12) ul.append(el('li', 'fxplan-sub', '…and ' + (cs.length - 12) + ' more, in the copied text'));
        d.append(ul);
      }
      if ((plan.everywhere || []).length) { d.append(el('h4', 'fxplan-cty', 'For every country')); const el2 = el('ul', 'fxplan-list'); for (const x of plan.everywhere) { const li = el('li'); srcLine(x, li); el2.append(li); } d.append(el2); }
      root.append(d);
    }
  }
  function run(f) { full = !!f; keepLocal(!f); asked = true; failed = ''; plan = f ? plan : null; draw(); ask(full); }
  return {
    /* the Plan tab is opened: make the plan once per file, with the full register lists unless the visitor turned them off (and again whenever they switch) */
    present() { if (!asked && !noGedcom) run(!localOnly()); else draw(); },
    setPlan(m) { plan = m.plan; full = !!m.full; failed = ''; draw(); },
    setFailed(msg) { failed = String(msg || 'unknown error').slice(0, 300); draw(); },
    /* a new file, or the living filter changed: forget the plan */
    reset(o) { plan = null; asked = false; failed = ''; full = false; noGedcom = !!(o && o.noGedcom); draw(); },
    get plan() { return plan; },
  };
}
