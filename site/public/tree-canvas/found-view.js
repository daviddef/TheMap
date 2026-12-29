/* "What I found": the first thing said after a GEDCOM is read (roadmap 2.8). The canvas under it asks "Who are you looking for?" and says nothing about the file; this card says what was read
   (people, the years, the places to look in), how long it took, where to start, and where the Atlas has no register listed yet, with two buttons: the plan and the Fix list.
   It is drawn from the same plan the Plan tab shows (made with only the lists already on the page, so reading the file asks the Atlas for nothing), with textContent only, so a name or a
   place from the file can never become markup. It keeps nothing, sends nothing, and goes away with the cross or with either button.
   The page hands this module: root (the card), doc, openPlan(), openFix(). */
import { mk } from './fixlist-rows.js';

const plural = (n, one, many) => n.toLocaleString('en') + ' ' + (n === 1 ? one : many);
const span = c => (c.from === c.to ? String(c.from) : c.from + '–' + c.to);

export function createFoundView({ root, doc = document, openPlan, openFix }) {
  let info = null, plan = null, failed = false;
  const el = (tag, cls, text) => mk(doc, tag, cls, text);
  const btn = (text, title, fn, cls) => { const b = el('button', 'stbtn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; if (title) b.title = title; b.onclick = fn; return b; };

  function lines() {
    const out = [], s = plan && plan.summary, cards = plan ? [...(plan.start || []), ...(plan.later || []), ...(plan.gaps || [])] : [];
    const people = (s && s.people) || (info && info.people) || 0;
    let l = plural(people, 'person', 'people') + ' read';
    if (cards.length) {
      const from = Math.min(...cards.map(c => c.from)), to = Math.max(...cards.map(c => c.to)), places = new Set(cards.map(c => c.place && c.place.name).filter(Boolean)).size;
      if (Number.isFinite(from) && Number.isFinite(to)) l += ', ' + span({ from, to });
      if (places) l += ', in ' + plural(places, 'place', 'places');
    }
    out.push(l + (info && info.seconds != null ? ' · read in ' + (info.seconds < 0.95 ? 'under a second' : Math.round(info.seconds * 10) / 10 + ' seconds') + ', on this device' : ''));
    if (failed) { out.push('The plan could not be made. The Fix list still works.'); return out; }
    if (!plan) { out.push('Making the plan…'); return out; }
    if (!s.campaigns && !s.decide) { out.push('No person here has both a place and a year, so there is nothing to plan yet. The Fix list shows what to add.'); return out; }
    out.push(plural(s.campaigns, 'piece of work', 'pieces of work') + ' planned · ' + (s.withSources ? s.withSources + ' with a register listed' : 'none with a register listed yet'));
    const c = (plan.start || [])[0];
    if (c) out.push('Start with: ' + c.label + ', ' + c.place.name + ', ' + span(c) + ' (' + c.count + ' ' + c.unit[c.count === 1 ? 0 : 1] + ')');
    if (s.gaps) out.push(s.gaps + ' of them ' + (s.gaps === 1 ? 'has' : 'have') + ' no register listed yet: a gap in the Atlas, not proof that nothing was kept.');
    if (s.decide) out.push(plural(s.decide, 'place text needs', 'place texts need') + ' settling first, on the Places tab.');
    return out;
  }

  function draw() {
    if (!info) { root.hidden = true; root.replaceChildren(); return; }
    root.hidden = false; root.replaceChildren();
    const top = el('div', 'fnd-top'), h = el('h2', 'fnd-h', 'What I found in your file');
    const x = btn('×', 'Close this', () => hide(), 'fnd-x'); x.setAttribute('aria-label', 'Close');
    top.append(h, x); root.append(top);
    const ul = el('ul', 'fnd-list'); for (const t of lines()) ul.append(el('li', null, t)); root.append(ul);
    if (info.via) root.append(el('p', 'fnd-note', 'Loaded from ' + info.via + '. Nothing from it was sent anywhere.'));
    const row = el('div', 'fnd-row');
    row.append(btn('Open the plan', 'One plan for the whole file: where to look, in what order', () => { hide(); openPlan(); }, 'fnd-go'),
      btn('Fix list', 'What to check or correct in the file first', () => { hide(); openFix(); }),
      btn('Search for a person', 'Close this and use the box on the canvas', () => hide(), 'fnd-quiet'));
    root.append(row);
  }
  function hide() { info = null; plan = null; failed = false; draw(); }
  return {
    /* a GEDCOM has been read: say what it held, then fill in the plan when the worker has made it */
    show(i) { info = { people: (i && i.people) | 0, seconds: i && Number.isFinite(i.seconds) ? i.seconds : null, via: i && i.via ? String(i.via).slice(0, 120) : '' }; plan = null; failed = false; draw(); },
    setPlan(p) { if (!info) return; plan = p; failed = false; draw(); },
    setFailed() { if (!info) return; failed = true; draw(); },
    hide,
    get shown() { return !!info; },
  };
}
