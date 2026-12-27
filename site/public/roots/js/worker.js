/* The import runs here, off the page's main thread. It can read the static Atlas files next to the page and nothing else: the only
   fetches in this file are to those files, and what is fetched never includes anything from the GEDCOM beyond which country files and flag
   images the tree needs (the site's server log can see that much, as it can for any page). */
import { Session } from './pipeline.js';

let session = null, base = '';
const io = {
  json: async p => { const r = await fetch(base + p); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); },
  flag: async id => { const r = await fetch(base + '../fl/' + id + '.svg'); if (!r.ok) throw new Error('flag ' + id); return r.text(); },
};
const say = msg => self.postMessage({ type: 'progress', msg });

self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.cmd === 'load') {
      base = m.base; session = new Session(io, say);
      const out = await session.load(new Uint8Array(m.bytes));
      self.postMessage({ type: 'done', first: true, ...out });
    } else if (m.cmd === 'loadTree') {
      base = m.base; session = new Session(io, say);
      const out = await session.loadTree(new Uint8Array(m.bytes));
      self.postMessage({ type: 'done', first: true, ...out });
    } else if (m.cmd === 'export' && session) {
      const r = session.export(m.mode);
      self.postMessage({ type: 'exported', mode: m.mode, text: r.text, logText: r.logText, changed: r.changed, stats: r.stats, lines: r.lines, from: r.from });
    } else if (m.cmd === 'who' && session) {
      const info = session.personInfo(m.id); self.postMessage({ type: 'who', id: m.id, name: info ? info.name : null });
    } else if (m.cmd === 'living' && session) {
      session.liveMode = m.hide ? 'redact' : 'show';
      self.postMessage({ type: 'done', first: false, ...(await session.draw()) });
    } else if (m.cmd === 'checklist' && session) {
      /* asked for in the background as soon as a file loads, so a problem in it must not take the whole page down */
      try { self.postMessage({ type: 'checklist', ...session.checklist({ living: m.living, ancestry: m.ancestry }) }); }
      catch (err) { self.postMessage({ type: 'checklist-failed', msg: String(err && err.message || err), stack: String(err && err.stack || '') }); }
    } else if (m.cmd === 'suggest' && session) {
      { const rows = session.suggest(m.raw); self.postMessage({ type: 'suggested', raw: m.raw, rows, labels: rows.map(r => session.placeLabel(r)) }); }
    } else if (m.cmd === 'places' && session) {
      /* the Tree Canvas's Places tab (placereview.js); asked for in the background like the checklist, so a problem in it must not take the page down */
      try { self.postMessage({ type: 'places', ...session.places({ living: m.living, ancestry: m.ancestry }) }); }
      catch (err) { self.postMessage({ type: 'places-failed', msg: String(err && err.message || err), stack: String(err && err.stack || '') }); }
    } else if (m.cmd === 'plan' && session) {
      /* THE RESEARCH PLAN (plan.js). Living people are planned too (David, 27 Dec 2026: the plan is made here and keeps nothing). With m.full (the page's default; the visitor can turn it off) it reads the Atlas's published place files
         (/p/<id>.json and /place-ids.json), which tells the site's server log WHICH PLACES the plan needs (never a name); without it, only what the page already has. */
      try {
        const get = m.full ? async p => { const r = await fetch(new URL('../' + p, base).href); return r.ok ? r.json() : null; } : null;
        self.postMessage({ type: 'plan', full: !!m.full, plan: await session.plan({ living: true, published: get }) });
      } catch (err) { self.postMessage({ type: 'plan-failed', msg: String(err && err.message || err), stack: String(err && err.stack || '') }); }
    } else if (m.cmd === 'pick' && session) {
      session.pick(m.raw, m.cand);
      self.postMessage({ type: 'done', first: false, ...(await session.draw()) });
    }
  } catch (err) { self.postMessage({ type: 'error', msg: String(err && err.message || err) }); }
};
