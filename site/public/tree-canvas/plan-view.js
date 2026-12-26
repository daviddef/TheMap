/* The Plan tab: one plan of attack for the whole file (the reader's plan(), roots/js/plan.js). READ-ONLY: it never edits, picks, joins or draws anything on the canvas, and it keeps nothing.
   It is drawn from the plan the worker made, with textContent and attributes only (never HTML), so a place text or a name from the file cannot become markup. Nothing is sent anywhere: the
   plan is made on this device, and "Add the Atlas's full register lists" (off until asked) reads the Atlas's public place files, which shows the site which PLACES the plan needs, never a name.
   The page hands this module: root (the pane), ask(full) (posts to the worker), doc. */
import { mk, copyText } from './fixlist-rows.js';
import { planMarkdown, ACCESS } from '../roots/js/plan.js';

const span = c => (c.from === c.to ? String(c.from) : c.from + '–' + c.to);
const okHref = u => (/^https?:\/\//i.test(u || '') ? u : '');
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const MORE = 8;

export function createPlanView({ root, ask, doc = document, download }) {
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
    meta.append(el('b', null, c.count + ' ' + c.unit[c.count === 1 ? 0 : 1]));
    if (c.eras.length) meta.append(el('span', 'fxplan-chip', c.eras.map(e => e.label).join(', then ')));
    meta.append(el('span', 'fxplan-chip fxplan-acc-' + c.access, ACCESS[c.access] || c.access));
    if (c.estimated) meta.append(el('span', 'fxplan-chip', 'some years estimated'));
    a.append(meta);
    const line = (k, t) => { const p = el('p', 'fxplan-line'); p.append(el('b', null, k + ' '), t); return p; };
    const shown = c.people.slice(0, MORE).map(p => p.name).filter(Boolean);
    if (shown.length) a.append(line('Who', shown.join('; ') + (c.count > shown.length ? ' and ' + (c.count - shown.length) + ' more' : '')));
    if (c.surnames.length) a.append(line('Type', c.surnames.slice(0, MORE).map(x => x.forms.join(' / ')).join('; ') + (c.surnames.length > MORE ? '; and ' + (c.surnames.length - MORE) + ' more surnames' : '')));
    if (c.denoms.length) a.append(line('Kept by', c.denoms.join(', ') + (c.denoms.length > 1 ? ' (more than one church or office: check which the family used)' : '')));
    if (c.events.length) a.append(line('Also then', c.events.map(e => e.n + ' (' + e.f + '–' + e.t + ')').join('; ')));
    if (c.sources.length) {
      const ul = el('ul', 'fxplan-src');
      for (const s of c.sources.slice(0, 4)) {
        const li = el('li'), href = okHref(s.url);
        if (href) { const l = el('a', null, s.title); l.href = href; l.target = '_blank'; l.rel = 'noopener noreferrer'; li.append(l); } else li.append(el('span', null, s.title));
        li.append(el('span', 'fxplan-sub', ' · ' + (s.provider || '') + (s.from != null ? ', ' + s.from + '–' + (s.to == null ? 'on' : s.to) : '') + (s.fit === 'general' ? ' · a general register: check it holds this kind of record' : '')));
        ul.append(li);
      }
      if (c.sources.length > 4 || c.more) ul.append(el('li', 'fxplan-sub', '…and ' + (c.sources.length - 4 + c.more) + ' more'));
      a.append(ul);
    } else a.append(el('p', 'fxplan-none', 'Nothing listed in the Atlas for this place and these years. That does not mean none exist.'));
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
    head.append(el('p', 'fxplan-lead', 'One plan for the whole file: where to look, in what order, and what was going on there. It says where to look. It never says a record does not exist.'));
    root.append(head);
    if (noGedcom) { root.append(el('p', 'stsub', 'A tree.json has no GEDCOM places and years to plan from. Open a GEDCOM to get a plan.')); return; }
    if (failed) { root.append(el('p', 'stsub', 'The plan could not be made: ' + failed)); const b = btn('Try again', '', () => run(full)); root.append(b); return; }
    if (!plan) { root.append(el('p', 'stsub fxplan-wait', asked ? 'Making the plan…' : 'The plan is made on this device when you open this tab.')); return; }
    const s = plan.summary, bar = el('div', 'fxplan-bar');
    bar.append(
      btn('Copy as text', 'The plan as Markdown, with names', e => copyText(doc, planMarkdown(plan), e.currentTarget), 'fxplan-b'),
      btn('Copy without names', 'Counts instead of names, to share a plan without the people', e => copyText(doc, planMarkdown(plan, { names: false }), e.currentTarget), 'fxplan-b'));
    if (download) bar.append(btn('Download', 'research-plan.md', () => download('research-plan.md', planMarkdown(plan)), 'fxplan-b'));
    if (!full) bar.append(btn('Add the Atlas’s full register lists', 'Reads the Atlas’s public place files for the places in this plan (about 4 MB, then one small file per place). The site’s server log can then see which PLACES you looked up, never a name.', () => run(true), 'fxplan-b fxplan-full'));
    head.append(bar);
    if (full) head.append(el('p', 'fxplan-note', 'Using the Atlas’s full register lists for the places in this plan.'));
    else head.append(el('p', 'fxplan-note', 'This plan uses the register lists already on this page. “Add the Atlas’s full register lists” finds more books for each place; it reads public place files, so the site can see which places (never names) you looked up.'));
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
      const d = section('Nothing listed yet · ' + plan.gaps.length, 'The Atlas lists no register for these places and years. They are the ones to search by letter or in person, or to tell the Atlas about.', false), ul = el('ul', 'fxplan-list');
      for (const c of plan.gaps.slice(0, 40)) { const li = el('li'); li.append(el('b', null, c.label + ': ' + c.place.name + ', ' + span(c)), el('span', 'fxplan-sub', ' · ' + plural(c.count, c.unit[0], c.unit[1]))); ul.append(li); }
      if (plan.gaps.length > 40) ul.append(el('li', 'fxplan-sub', '…and ' + (plan.gaps.length - 40) + ' more, in the copied text'));
      d.append(ul); root.append(d);
    }
  }
  function run(f) { full = !!f; asked = true; failed = ''; plan = f ? plan : null; draw(); ask(full); }
  return {
    /* the Plan tab is opened: make the plan once per file (and again, with the full lists, on request) */
    present() { if (!asked && !noGedcom) run(false); else draw(); },
    setPlan(m) { plan = m.plan; full = !!m.full; failed = ''; draw(); },
    setFailed(msg) { failed = String(msg || 'unknown error').slice(0, 300); draw(); },
    /* a new file, or the living filter changed: forget the plan */
    reset(o) { plan = null; asked = false; failed = ''; full = false; noGedcom = !!(o && o.noGedcom); draw(); },
    get plan() { return plan; },
  };
}
