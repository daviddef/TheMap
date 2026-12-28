/* orbit-view.js: Orbit as a workspace over the Tree Canvas, beside Compass. It reads the SAME loaded file (window.RR.tree, window.RR.atlas) and shows the family as a sky.
   The page itself (/orbit/shell.html, shown through the stub /orbit/embed.html because the canvas's policy allows only same-origin frames) runs in a sandboxed iframe with no access to the canvas: it is handed the data as text and can only ask to open a link in a new tab. Nothing is uploaded;
   the only requests are the shell, the Atlas's flag list, the flag pictures and the Atlas's list of place ids (one public file, so a birthplace can link to its page; nothing about the tree is in any request). The data is built once per loaded file and kept, so a hop away and back draws nothing again. */
import { buildOrbitData, placeLookup } from '/orbit/orbit-data.js';

export function createOrbit(deps) {   // deps: { root, source() -> {tree, atlas} | null, close(), example() -> true while the canvas shows its invented family, own() -> back to the opening screen }
  const root = deps.root;
  let shellP = null, erasP = null, frame = null, keyTree = null, stats = null, loading = false;
  const shell = () => shellP || (shellP = fetch('/orbit/shell.html').then(r => { if (!r.ok) throw new Error('shell ' + r.status); return r.text(); }));
  const eras = () => erasP || (erasP = fetch('/flag-eras.json').then(r => (r.ok ? r.json() : null)).catch(() => null));   // flags still draw without it, just without the ruler's name
  let idsP = null;
  const ids = () => idsP || (idsP = fetch('/place-ids.json').then(r => (r.ok ? r.json() : null)).then(d => placeLookup(d)).catch(() => null));   // places still draw without it, just without a link to their page
  addEventListener('message', ev => { if (frame && ev.source === frame.contentWindow && ev.data && ev.data.orbitOwn === true && deps.own) deps.own(); });   // the page's "Use your own tree" button
  const note = (txt, busy) => { root.textContent = ''; const p = document.createElement('p'); p.className = 'or-note'; p.textContent = txt; p.setAttribute('role', busy ? 'status' : 'alert'); root.appendChild(p); };

  async function open(focusId) {
    const src = deps.source(); root.hidden = false;
    if (!src || !src.tree) { note('Open a family file first, and Orbit will draw it.'); return; }
    if (frame && keyTree === src.tree) { if (focusId) frame.contentWindow.postMessage({ orbitFocus: String(focusId) }, '*'); try { frame.focus(); } catch (e) { /* ok */ } return; }
    if (loading) return; loading = true; note('Drawing your family as a sky…', true);
    try {
      const [html, fe, lookup] = await Promise.all([shell(), eras(), ids()]);
      const { data, stats: st } = buildOrbitData(src.tree, src.atlas, { flagEras: fe, placeLookup: lookup, title: (src.tree.meta && src.tree.meta.title) || '', example: !!(deps.example && deps.example()) });
      stats = st;
      if (!data.persons.length) { note('Nobody in this file can be drawn: Orbit leaves out people who may be alive' + (st.undated ? ' and people with no birth year' : '') + '.'); loading = false; return; }
      const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ');
      const focus = focusId ? 'window.GT_FOCUS=' + JSON.stringify(String(focusId)).replace(/</g, '\\u003c') + ';' : '';
      const doc = html.replace('/*DATA*/', () => 'window.GT_DATA=' + json + ';' + focus);
      root.textContent = '';
      frame = document.createElement('iframe');
      frame.title = 'Orbit: your family as a sky. Drag to move, pinch or scroll to zoom, search for a person to focus on them.';
      frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');   // no same-origin: it cannot read the canvas, its storage or its file
      const me = frame, send = ev => { if (ev.source === me.contentWindow && ev.data && ev.data.orbitReady) { removeEventListener('message', send); me.contentWindow.postMessage({ orbitHtml: doc }, '*'); } };
      addEventListener('message', send);   // the stub says it is listening, and only then is the page sent
      frame.src = '/orbit/embed.html'; keyTree = src.tree; root.appendChild(frame);
      if (st.cut) { const n = document.createElement('p'); n.className = 'or-cut'; n.textContent = 'Your file is very large: Orbit shows the biggest families (' + st.shown.toLocaleString() + ' people) and leaves out ' + st.cut.toLocaleString() + ' more.'; root.appendChild(n); }
    } catch (e) {
      if (window.console) console.error('orbit', e);
      note('Orbit could not be drawn just now. The canvas is unchanged.'); frame = null; keyTree = null;
    }
    loading = false;
  }
  function close() { root.hidden = true; }
  return { open, close, isOpen: () => !root.hidden, forget: () => { frame = null; keyTree = null; root.textContent = ''; }, stats: () => stats };
}
