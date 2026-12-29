/* The page around the standalone Tree Canvas. It owns the GEDCOM reader (the roots page's own worker, so the tree is read exactly as Roots & Routes
   reads it) and nothing else: the canvas, in the iframe, draws everything and tells this page when its owner opens a file or ticks "Hide living
   people". The tree goes to the canvas in memory (window.RR, which canvas.html reads from its parent); nothing is sent anywhere and the only thing kept on the device is, if the visitor pastes it, the tree's MyHeritage link (as on /roots/)
   but the static Atlas files the reader fetches for the places the tree names (the same files, and the same note about the server log, as /roots/). */
import { makeSample } from '/roots/js/sample.js';
import { issuesByPerson } from '/roots/js/checklist.js';
import { parseLink, profileUrl, treeUrl } from '/roots/js/myheritage.js';
import { personUrl } from '/roots/js/ancestry.js';
import { loadTrees, saveTreeLink, loadSite, saveSite } from '/roots/js/remember.js';
import { parseLink as parseFileLink, fetchBytes, fileNameOf } from '/roots/js/openlink.js';
import { takeHandoff } from '/roots/js/handoff.js';
import * as CS from '/tree-canvas/compare-set.js';   // reading several archives for the paired Compare view
import * as W from '/tree-canvas/work.js';   // (parseLink above is the MyHeritage one)
import { reportInto, el, n0 } from '/roots/js/report-view.js';   // the import report, drawn by the same code as /roots/
import { treeMetrics, metricTiles } from '/roots/js/metrics.js';   // the five counts of the tree views, worked out here
import * as ST from '/tree-canvas/settings.js';   // the Settings drawer's choices, kept on this device
import { store as dec, fixes } from '/roots/js/decisions.js';   // the Fix list's decisions: the same store, and the same keys, as Roots & Routes
import { createWorkspace } from '/tree-canvas/fixlist-view.js';   // the full Fix list page
import { rowEl, mk as fxMk } from '/tree-canvas/fixlist-rows.js';   // the Fix list's row, drawn here and, for one person, in the canvas's side panel
import { personIndex } from '/tree-canvas/fixlist.js';
import { createSwitcher } from '/tree-canvas/switcher.js';
import { createCompass } from '/tree-canvas/compass-view.js';   // Compass: your family on the map through time (a workspace over the canvas, like the Fix list)
import { buildOrphans } from '/roots/js/orphans.js';
import { createFoundView } from '/tree-canvas/found-view.js';   // the first screen after a GEDCOM: what was found and where to start
import { createPlanView } from '/tree-canvas/plan-view.js';   // the Plan tab: one plan of attack for the whole file (read-only; made in the reader's worker)   // the Orphans tab: who is in no tree, by birthplace, with the Atlas's collections

const $ = s => document.querySelector(s);
const base = new URL('/roots/', location.href).href;   // the reader fetches its place files relative to this, as it does on /roots/
const STAMP = Date.now();                              // a fresh canvas each time the page is opened, never an old cached copy
let worker = null, hide = ST.effective().living, example = false;   // hide: the living filter, from what this device chose (today's default, nothing chosen, is to show them as the file gives them)
let lastM = null;   // the reader's last 'done' message (its report and timings), for the "Your file" page; null for an archive, which is published already read

/* The Atlas's own name catalogues, for the canvas's search by any form of a name and its panel of name forms: two static files from this site, the same for
   everyone. Nothing about the tree is sent. Fetched once, when the canvas first asks. */
let namesP = null;
const loadNames = () => namesP || (namesP = Promise.all(['/given-names.json', '/surname-families.json'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); }))).then(([gn, sn]) => ({ gn, sn })).catch(e => { namesP = null; throw e; }));

/* Links back to the tree the file came from, for the canvas's \"Open on MyHeritage / Ancestry\" buttons and its Options box. The same rule as /roots/: the file's
   header names its tree, a link the visitor pasted for that tree before (kept on this device only) or one the Atlas already knows fills it in, otherwise ONE pasted
   profile or tree link gives the site code and tree number. An Ancestry export needs nothing pasted. Plain links; the page sends nothing. */
let mhc = null, mhFile = null, anc = null, mhText = '', mhNote = '', ancSite = loadSite();
const knownP = fetch(new URL('known-sites.json', base)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
const tellCanvas = () => { const f = $('#cv'); if (f && f.contentWindow) f.contentWindow.postMessage({ tcLinks: 1 }, location.origin); if (typeof fxw !== 'undefined' && !$('#fx').hidden) { fxw.draw(); pw.draw(); orw.draw(); } };
const links = {
  get: () => ({ mh: !!mhc, mhFile: !!mhFile, text: mhText, note: mhNote, anc: !!anc, ancTree: anc ? anc.tree : '', ancSite }),
  url: (id, name) => { const p = profileUrl(mhc, id, name), t = treeUrl(mhc, id), a = personUrl(anc, id, ancSite); return p || a ? { mh: p, tree: t, anc: a } : null; },
  set(text) {
    mhText = String(text || ''); const c = parseLink(mhText), t = mhText.trim();
    if (!c) { mhc = null; mhNote = t ? 'That does not look like a MyHeritage profile or tree link.' : ''; if (!t && mhFile) saveTreeLink(mhFile.guid, ''); }
    else { mhc = c; mhNote = 'Links are on (tree ' + c.tree + '). Open one or two people to check they are the right ones. The link is remembered for this tree on this device only; nothing is sent.'; if (mhFile) saveTreeLink(mhFile.guid, t); }
    tellCanvas(); return mhNote;
  },
  setSite(v) { ancSite = v; saveSite(v); tellCanvas(); askFix(); },   // the Atlas's help on an Ancestry export is worded for the site chosen
};
function applyTreeLink() {
  if (!mhFile) return; const guid = mhFile.guid, mine = loadTrees();
  knownP.then(K => {
    if (!mhFile || mhFile.guid !== guid) return;
    const own = guid in mine, kept = own ? mine[guid] : ((K[guid] && K[guid].link) || ''), c = kept && parseLink(kept);
    if (!c) return;
    mhText = kept; mhc = c; mhNote = own ? 'Remembered for this tree on this device, so you will not be asked again. Clear the box to forget it.' : 'This is a tree the Atlas already knows, so the link was filled in for you. Nothing to paste.';
    tellCanvas();
  });
}

/* a progress message goes to the tree-growing loading screen (public/js/load-tree.js) when it is there; an empty one lets that screen finish, and an error replaces it with the plain red line */
function say(text, isError) {
  const m = $('#msg'), L = window.RALoad;
  if (L && text && !isError && L.wants(text)) { m.hidden = true; L.say(text); return; }
  if (L) { if (isError) L.off(); else L.hide(); }
  m.textContent = text; m.hidden = !text; m.classList.toggle('err', !!isError);
}

/* ---- keeping the visitor's work. Per tree (the link it was opened from, the archive, or the file's name, size and people), the canvas's arrangement is kept in this
   browser (work.js says what, and why it holds no name) and, when the visitor has turned on the six words on the Connection & Backup page, the same records go into the
   encrypted copy that page keeps (public/js/research-file.js carries them; public/js/sync-auto.js saves them). The tree file itself is never in either. The canvas
   (in the iframe) hands its state to this page in memory; this page keeps it, and hands the saved arrangement back when the same tree is opened again. ---- */
const BACKUP = '/backup/#canvas';
let cur = null, wt = 0, pt = 0, noteT = 0, syncFailed = false;      // cur: {key, src, label, loadedUpd, plain, dirty, saw, paused, cmp}
const syncState = () => { let st = null; try { st = JSON.parse(localStorage.getItem('ra-sync-v1')); } catch (e) { /* none */ } let c = null; try { c = localStorage.getItem('ra-canvas-sync'); } catch (e) { /* none */ }
  return { on: !!(st && st.phrase), saved: st && st.saved || null, failed: syncFailed, canvas: c }; };
const keepStatus = () => W.keepStatus(syncState(), cur ? W.get(cur.key) : null);
function setCur(src, label) {
  flushWork();
  const key = W.treeKey(src);
  cur = key ? { key, src: W.cleanSrc(src), label: label || '', loadedUpd: (W.get(key) || {}).upd || '', plain: null, dirty: false, saw: false, paused: false, cmp: false } : null;
}
/* what the canvas is handed when it is drawn: this tree's saved arrangement (if any) and a few words for its menu. The Compare view is not kept. */
/* A view waiting for its tree to open: {tk, w, name, shared}. It comes from a saved view picked on the opening screen, or from a shared link (shared: true).
   When the tree that opens is the one it names, the canvas is handed this arrangement instead of the last autosave. A SHARED view is never written over
   the visitor's own canvas for that tree: editing it changes nothing that is kept until they choose "Save to my views" or "Keep working here". */
let pend = null;
const viewsApi = {
  list: () => cur ? W.listViews(undefined, cur.key).map(v => ({ id: W.viewId(v.k), name: v.name, n: v.n, upd: v.upd, ago: W.agoText(v.upd) })) : [],
  status: () => keepStatus().text,
  save(name, plain) {
    if (!cur || cur.cmp) return { err: 'Open a tree first.' };
    const nm = W.cleanName(name) || 'View ' + (W.listViews(undefined, cur.key).length + 1), v = W.makeView(cur.src, cur.label, plain, nm);
    if (!v) return { err: 'There is nothing on the canvas to save.' };
    const r = W.putView(v);
    if (r === 'full') return { err: 'A tree can keep ' + W.MAX_VIEWS_PER_TREE + ' views. Delete one to save another.' };
    if (!r) return { err: 'This browser would not keep the view (its storage is blocked or full).' };
    document.dispatchEvent(new CustomEvent('ra-progress-changed')); renderSaved();
    return { ok: true, id: W.viewId(v.k), name: v.name };
  },
  open(id, known, bridges) {
    const v = cur && W.listViews(undefined, cur.key).find(x => W.viewId(x.k) === id); if (!v) return null;
    return W.unpack(v.w, cur.key, known, bridges);
  },
  rename(id, name) { const ok = W.renameView('v:' + id, name); if (ok) { document.dispatchEvent(new CustomEvent('ra-progress-changed')); renderSaved(); } return ok; },
  remove(id) { W.remove('v:' + id); document.dispatchEvent(new CustomEvent('ra-progress-changed')); renderSaved(); },
  async share(id) {
    const v = W.get('v:' + id); if (!v) throw new Error('gone');
    return { url: location.origin + location.pathname + '#view=' + await W.shareEncode(v), kind: v.src.t };
  },
};
function attachKeep() {
  if (!window.RR) return;
  const c = cur && !cur.cmp ? cur : null, rec = c ? W.get(c.key) : null, key = c ? c.key : null;
  let w = rec ? rec.w : null, look = '';
  if (c) {
    if (pend && pend.tk === c.key) { w = pend.w; look = pend.w.look || ''; c.shared = pend.shared ? { name: pend.name, w: pend.w } : null; c.opened = pend.shared ? '' : pend.name; pend = null; }
    else { c.shared = null; c.opened = ''; }
  }
  window.RR.work = w;
  window.RR.keep = c ? { status: keepStatus, unpack: (known, bridges) => { const d = w ? W.unpack(w, key, known, bridges) : null; if (d && look) d.look = look; return d; }, href: BACKUP, views: viewsApi } : null;
  /* Compare in pairs: the visitor's saved pairing choices for this file (hashes), turned back into person keys by the canvas once it knows who is in the comparison */
  window.RR.pairKeep = cur ? { unpack: known => { const r = W.get(cur.key); return r && r.w.pr ? W.unpackPairing(r.w.pr, cur.key, known) : null; } } : null;
  if (c) { c.saw = false; c.dirty = false; }
}
function onWork(plain) {
  if (cur && cur.cmp && plain && plain.pairing !== undefined) { cur.pairing = plain.pairing; clearTimeout(pt); pt = setTimeout(flushPairing, 1000); return; }   // in Compare only the pairing choices are kept, never the comparison canvas
  if (!cur || cur.cmp || !plain || !Array.isArray(plain.cards)) return;
  cur.plain = plain; cur.dirty = true; if (plain.cards.length) cur.saw = true;
  if (cur.paused || cur.shared) return;
  clearTimeout(wt); wt = setTimeout(flushWork, 1000);
}
/* the visitor's pairing choices (Compare in pairs) go into this tree's record beside its canvas arrangement; the arrangement itself is left as it was */
function flushPairing() {
  clearTimeout(pt); const c = cur;
  if (!c || !c.pairing) return;
  const p = c.pairing; c.pairing = null;
  if (W.savePairing(c.src, c.label, p)) { document.dispatchEvent(new CustomEvent('ra-progress-changed')); renderKeep(); }
  else note('This browser would not keep your pairing choices (its storage is blocked or full).', []);
}
function flushWork() {
  flushPairing(); clearTimeout(wt); const c = cur;
  if (!c || !c.dirty || c.paused || c.shared || !c.plain) return;
  c.dirty = false;
  if (!c.plain.cards.length) { if (c.saw) { const old = W.get(c.key); if (old && old.w.pr) { const r2 = JSON.parse(JSON.stringify(old)); r2.w.c = []; r2.n = 0; r2.upd = new Date().toISOString(); W.put(r2); } else W.remove(c.key); c.loadedUpd = ''; c.saw = false; } }   // a saved pairing outlives a cleared canvas      // cleared on purpose: the saved one goes too (an empty canvas at start-up changes nothing)
  else {
    const rec = W.makeRecord(c.src, c.label, c.plain), old = rec && W.get(rec.k);
    if (rec && old && old.w.pr) rec.w.pr = old.w.pr;   // the canvas never carries the pairing choices; they stay as they were
    if (old && old.label === rec.label && JSON.stringify(old.w) === JSON.stringify(rec.w)) { c.loadedUpd = old.upd; return; }   // opening a tree and changing nothing is not a new save
    if (rec && W.put(rec)) c.loadedUpd = rec.upd; else { note('This browser would not keep your canvas (its storage is blocked or full).', []); return; }
  }
  document.dispatchEvent(new CustomEvent('ra-progress-changed'));   // sync-auto.js: save online about 15 seconds after the last change
  renderKeep();
}
/* the line at the bottom of the page: a sentence and up to two buttons */
function note(text, actions, ms) {
  const n = $('#keepNote'); if (!n) return; clearTimeout(noteT);
  $('#knText').textContent = text; const box = $('#knBtns'); box.textContent = '';
  for (const a of actions || []) { const b = document.createElement('button'); b.type = 'button'; b.textContent = a.label; b.onclick = () => { n.hidden = true; a.fn(); }; box.append(b); }
  n.hidden = !text; if (ms) noteT = setTimeout(() => { n.hidden = true; }, ms);
}
$('#knX').onclick = () => { $('#keepNote').hidden = true; };
function startFresh() {
  if (!cur) return;
  W.remove(cur.key); cur.loadedUpd = ''; cur.saw = false; cur.dirty = false; cur.plain = null; attachKeep();
  if ($('#cv') && !$('#cv').hidden) mount();
  note('Started fresh. The saved canvas for this tree was removed' + (syncState().on ? ', and from your six-word copy' : '') + '.', [], 9000);
  document.dispatchEvent(new CustomEvent('ra-progress-changed')); renderKeep();
}
function sharedNote() {
  const sh = cur && cur.shared; if (!sh) return;
  note('This is a shared view, \u201c' + sh.name + '\u201d. Nothing you change here is kept unless you choose.', [
    { label: 'Save to my views', fn: saveShared },
    { label: 'Keep working here', fn: () => { cur.shared = null; cur.dirty = !!cur.plain; flushWork(); note('This canvas is now yours: it is kept in this browser like any other.', [], 7000); } }], 60000);
}
function saveShared() {
  const sh = cur && cur.shared; if (!sh) return;
  /* what is on the canvas now if anything was changed, else the arrangement as it arrived */
  const rec = (cur.plain && cur.plain.cards.length ? W.makeView(cur.src, cur.label, cur.plain, sh.name) : null)
    || { k: 'v:' + W.newViewId(), tk: cur.key, name: W.cleanName(sh.name) || 'A shared view', label: cur.label || '', src: cur.src, upd: new Date().toISOString(), n: sh.w.c.length, w: sh.w };
  const r = W.putView(rec);
  note(r === true ? 'Saved \u201c' + rec.name + '\u201d to your views for this tree.' : r === 'full' ? 'A tree can keep ' + W.MAX_VIEWS_PER_TREE + ' views. Delete one to save another.' : 'This browser would not keep it (its storage is blocked or full).', [], 8000);
  if (r === true) { document.dispatchEvent(new CustomEvent('ra-progress-changed')); renderSaved(); }
}
function onRestored(r) {
  if (cur && cur.shared && r && r.n > 0) { cur.saw = true; sharedNote(); return; }
  if (cur && cur.opened && r && r.n > 0) { cur.saw = true; note('Opened your view \u201c' + cur.opened + '\u201d: ' + r.n.toLocaleString('en') + (r.n === 1 ? ' person' : ' people') + ', as you saved it.', [], 9000); cur.opened = ''; return; }
  if (!cur || cur.cmp || !r || !(r.of > 0)) return;
  if (r.n > 0) { cur.saw = true; note('Your saved canvas came back: ' + r.n.toLocaleString('en') + (r.n === 1 ? ' person' : ' people') + ', where you left them.', [{ label: 'Start fresh', fn: startFresh }], 20000); }
  else note('You have a saved canvas for this tree, but none of its people are in this file, so nothing was brought back. It is kept; nothing was changed.', [], 14000);
}
/* another device (or another tab) saved a newer canvas for this tree: never replace it with an older one without saying so */
function checkNewer() {
  if (!cur || cur.cmp || cur.paused) return;
  const rec = W.get(cur.key); if (!rec || !(rec.upd > (cur.loadedUpd || ''))) return;
  cur.paused = true;
  note('A newer canvas for this tree was saved elsewhere (' + W.agoText(rec.upd) + '). Your changes here are held until you choose.', [
    { label: 'Use the newer one', fn: () => { cur.paused = false; cur.loadedUpd = rec.upd; cur.dirty = false; attachKeep(); mount(); } },
    { label: 'Keep mine', fn: () => { cur.paused = false; cur.dirty = !!cur.plain; flushWork(); } }]);
}
function renderKeep() {
  const st = W.keepStatus(syncState(), null), t = $('#stKeepSt'); if (t) t.textContent = st.text;
  const b = $('#stKeepBtn'); if (b) b.classList.toggle('on', st.on && !syncFailed);
  const t2 = $('#yfKeepSt'); if (t2) t2.textContent = st.text;
  const b2 = $('#yfKeepBtn'); if (b2) b2.classList.toggle('on', st.on && !syncFailed);
  const f = $('#cv'); if (f && f.contentWindow && !f.hidden) f.contentWindow.postMessage({ tcKeep: 1 }, location.origin);
}
function savedWhere(r) { return r.src.t === 'link' ? 'from a link' : r.src.t === 'archive' ? 'an archive' : 'from a file on this device'; }
/* open the tree a saved canvas or view came from: an archive and a link by themselves (a link only fills the box until the visitor presses Open link, as for any link), a file from this device's recent files or by asking for it */
async function reopenSrc(src, kept, to) {   // to: 'compass' lands on Compass once the tree is open (the card's Compass button)
  if (src.t === 'archive') return openArchive(src.ref, to);
  if (src.t === 'link') { $('#stUrl').value = src.ref; return openLink(src.ref, false, to); }
  const k = (kept || []).find(x => x.name === src.ref);
  if (k) { try { const db = await rdb(), bytes = await rreq(db.transaction('b').objectStore('b').get(k.name)); db.close(); if (bytes) { example = false; start(bytes, k.name, undefined, undefined, to); return; } } catch (e) { /* fall through to the picker */ } }
  closeYF(true); if ($('#start').hidden) showStart();
  pickTo = to || null;
  linkMsg('Choose ' + src.ref + ' to bring this back' + (to === 'compass' ? ', and the Compass opens on it' : to === 'orbit' ? ', and Orbit opens on it' : '') + '. It is matched by its name, size and number of people.'); $('#stFile').click();
}
let pickTo = null;   // where the file chosen next should land (a card whose file is not kept asked for it): only ever 'compass' or null
function renderSaved() { return drawLists(); }   // one list on the opening screen and the file page: drawLists (below) draws the trees and what was saved of each
document.addEventListener('ra-canvas-changed', () => { checkNewer(); renderSaved(); renderKeep(); });
document.addEventListener('ra-sync-done', e => { syncFailed = !(e.detail && e.detail.ok); renderKeep(); });
addEventListener('storage', e => {
  if (e.key === 'ra-canvas-v1') { checkNewer(); renderSaved(); }
  if (e.key === ST.KEY) onSettingsChanged();   // another tab changed a setting
  if (e.key === 'ra-sync-v1') { document.dispatchEvent(new CustomEvent('ra-conn-refresh')); renderKeep(); }   // the six words were turned on (or off) in another tab: conn.js then loads the sync
});
addEventListener('pagehide', flushWork);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushWork(); });

function mount() {
  const old = $('#cv'), f = document.createElement('iframe');
  f.id = 'cv'; f.title = old.title;
  f.src = '/roots/canvas.html?sa=1&v=' + STAMP + (hide ? '&liv=1' : '') + (example ? '&ex=1' : '');
  f.hidden = false; old.replaceWith(f); if (!$('#yf').hidden || !$('#sg').hidden || !$('#fx').hidden || !$('#cp').hidden) f.inert = true;
  if (typeof swSync === 'function' && typeof sw !== 'undefined') swSync();
}

let readT0 = 0;   // when the file started to be read, for the "read in N seconds" line
let curName = null, curHead = null, curVia = null;   // curVia: the site a file was fetched from, when it came from a link
/* A Roots & Routes tree.json is JSON; a GEDCOM never starts with a brace. Told apart by the first character, not the name, so a renamed file still opens. */
const isTreeJson = bytes => { try { return /^\uFEFF?\s*\{/.test(new TextDecoder('utf-8').decode(new Uint8Array(bytes, 0, Math.min(64, bytes.byteLength)))); } catch (e) { return false; } };
let curLink = null, curSize = 0;   // the address a file was fetched from (if it was), and the file's size
let openTo = null;   // the page to land on once the file is read: 'fix' is the "Fix list" button on a kept file (as on /roots/); it opens the Fix list as soon as the reader has made it. 'compass' is a card's Compass button: Compass opens as soon as the canvas is mounted
function start(bytes, name, via, link, to) {
  closeYF(true); closeFX(true); closeCP(true); closeOR(); lastM = null; fixMsg = null; cmpFix = null; placesMsg = null; pw.setData(null, null, ''); orw.setData(null, null, ''); openTo = to || null;
  const json = isTreeJson(bytes);
  curName = name || null; curVia = via || null; curLink = link || null; curSize = bytes.byteLength; curHead = name && !json ? headInfo(bytes) : (json ? { from: 'tree.json', tree: '' } : null);
  if (curVia && curHead) curHead = { ...curHead, from: curVia };   // the last-used list says where a file came from
  found.hide(); readT0 = performance.now();
  $('#start').hidden = true; say('Reading your file…');
  if (worker) worker.terminate();
  worker = new Worker('/roots/js/worker.js', { type: 'module' });
  worker.onmessage = e => {
    const m = e.data;
    if (m.type === 'progress') say(m.msg + '…');
    else if (m.type === 'checklist') {
      if (!window.RR) return;
      fixMsg = m; try { window.RR.fix = issuesByPerson(m); } catch (e) { window.RR.fix = null; }
      fixRefresh(true);
      if (openTo === 'fix') { openTo = null; openFX(null); }
    }
    else if (m.type === 'places') { if (window.RR) { placesMsg = m; pw.setData(m, null, ''); } }
    else if (m.type === 'places-failed') { if (window.console) console.error('places', m.msg, m.stack); }
    else if (m.type === 'plan') { plv.setPlan(m); found.setPlan(m.plan); }
    else if (m.type === 'plan-failed') { if (window.console) console.error('plan', m.msg, m.stack); plv.setFailed(m.msg); found.setFailed(); }
    else if (m.type === 'suggested') pw.suggested(m);
    else if (m.type === 'exported') exported(m);
    else if (m.type === 'error') {
      if (exporting) { exporting = false; $('#yfBusy').hidden = true; $('#yfGo').disabled = false; $('#yfSum').textContent = 'The file could not be made: ' + m.msg; $('#yfOut').hidden = false; $('#yfFile').hidden = $('#yfLog').hidden = true; return; }
      say((json ? 'That file could not be opened as a tree.json. ' : 'Sorry, that file could not be read: ') + m.msg, true); if (!window.RR) showStart();
    }
    else if (m.type === 'done') {
      const deep = !!openTo;   // opened straight onto a page (a card's Plan or Orbit button, the sample): that page says what is there, so no card
      if (m.first && hide && m.kind !== 'tree') { say('Hiding living people…'); worker.postMessage({ cmd: 'living', hide: true }); return; }   // keep the choice for the next file (a tree.json already shows its living people by name and family only)
      const prevMh = mhFile; mhFile = m.mh || null; anc = m.anc || null;
      if (!prevMh || !mhFile || prevMh.guid !== mhFile.guid) { mhc = null; mhText = ''; mhNote = ''; applyTreeLink(); }   // a different tree: start from what is remembered or known for it
      window.RR = { tree: m.tree, atlas: m.atlas, loadNames, links, fixApi };
      orphansRefresh(); if (m.first) plv.reset({ noGedcom: m.kind === 'tree' });
      lastM = m; if (!$('#yf').hidden) drawYF(); if (!$('#sg').hidden) drawSG(true);
      if (m.first || !cur) { const ppl = m.report && m.report.people && m.report.people.individuals | 0; setCur(example ? null : curLink ? { t: 'link', ref: curLink } : curName ? { t: 'file', ref: curName, size: curSize, people: ppl } : null, curLink ? W.linkLabel(curLink) : curName); }
      else flushWork();
      attachKeep();
      if (m.kind === 'tree' && openTo === 'fix') openTo = null;   // a tree.json has no GEDCOM to check, so no Fix list to land on
      if (curName && m.report && m.report.people) recentMeta(curName, { people: m.report.people.individuals, from: curHead ? curHead.from : '', tree: curHead ? curHead.tree : '' });
      say('');
      { const pw = m.first ? pairsWanted() : null; if (pw) compareWith(pw.ar, null, { resume: true }).then(ok => { if (!ok) mount(); }); else mount(); }
      if (openTo === 'plan') { openTo = null; fxTab = 'plan'; openFX(null); }   // a card's Plan button: the Fix list, on its Plan tab (a tree.json has no GEDCOM, and the tab says so)
      if (openTo === 'orbit') { openTo = null; openOR(null); }   // a card's Orbit button, or "Watch a family in orbit"
      if (openTo === 'compass') { openTo = null; openCP(null); }   // a card's Compass button, or "Watch a family move across the map": the canvas is mounted underneath, Compass over it
      /* where it came from (a link) and what was left out of a tree.json, in the visitor's words; it clears itself, the canvas keeps the screen */
      const said = [curVia ? 'Loaded from ' + curVia + '. Read in this browser; nothing from it was sent anywhere.' : '', m.kind === 'tree' && m.say && m.say.length ? 'Opened as a tree.json: ' + m.say.join('; ') + '.' : ''].filter(Boolean).join(' ');
      const card = m.kind !== 'tree' && m.first && !deep;   // the card carries the «loaded from» line itself, so it is not said twice
      if (said && !card) { say(said); setTimeout(() => say(''), curVia ? 14000 : 9000); }
      if (m.kind !== 'tree') {
        if (m.first && !deep) { const ppl = m.report && m.report.people && m.report.people.individuals | 0; found.show({ people: ppl, seconds: (performance.now() - readT0) / 1000, via: curVia }); worker.postMessage({ cmd: 'plan', full: false }); }
        askFix();
      }   // the fix list, for the "!" marks and the Fix list page; it follows a moment after the canvas is drawn (a tree.json has no GEDCOM to check)
    }
  };
  worker.onerror = e => { say('The reader crashed: ' + (e.message || 'unknown error'), true); if (!window.RR) showStart(); };
  worker.postMessage({ cmd: json ? 'loadTree' : 'load', bytes, base }, [bytes]);
}

/* ---- an archive's own tree. Coming from an archive (its header icon, which carries ?archive=<key>, or the page it came from), or choosing one below, the canvas draws
   THAT archive's published tree directly: the same roots page the archive serves, whose tree and Atlas extract are read in this browser. Nothing is sent but a plain
   request for that public page; the archive already leaves its living people out, and the canvas applies its own second lock as well. ---- */
const ARCH = {
  defranceski: { name: 'Defranceski', host: 'archive.defranceski.com', color: '#D2493A', graded: true, lines: true },
  booyzen: { name: 'Booyzen', host: 'booyzen.defranceski.com', color: '#4E9A3E', graded: true },
  luwinski: { name: 'Luwinski', host: 'luwinski.defranceski.com', color: '#3A74C9', graded: false },
  lerena: { name: 'Lerena', host: 'lerena.defranceski.com', color: '#8A5CC2', graded: false },
  falco: { name: 'Falco', host: 'falco.defranceski.com', color: '#D39A12', graded: true },
  blazevic: { name: 'Blažević', host: 'blazevic.defranceski.com', color: '#1E9C97', graded: false },
  darcy: { name: "D'Arcy", host: 'darcy.defranceski.com', color: '#C9508F', graded: false },
  mazza: { name: 'Mazza', host: 'mazza.defranceski.com', color: '#8E7B5E', graded: false },
};
/* the JSON value that follows `marker` in the page's script: scan to its matching brace, minding strings */
function jsonAfter(html, marker) {
  const i = html.indexOf(marker); if (i < 0) throw new Error('not found');
  const s = i + marker.length; let depth = 0, str = false, esc = false;
  for (let j = s; j < html.length; j++) {
    const c = html[j];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === '{' || c === '[') depth++; else if (c === '}' || c === ']') { depth--; if (depth === 0) return JSON.parse(html.slice(s, j + 1)); }
  }
  throw new Error('unterminated');
}
/* an archive's published tree and Atlas extract, read here from the viewer file its person pages frame (a plain request for a public page; no credentials, no referrer) */
async function fetchArchive(key, signal, o) {
  const a = ARCH[key];
  const html = await CS.readArchiveHtml(a.host, (u, sig) => fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: sig }), signal);   // /roots/view.html, then the old /roots/ page
  return { tree: jsonAfter(html, 'const TREE='), atlas: jsonAfter(html, 'const ATLAS='), archive: { key, name: a.name, host: a.host, color: a.color, graded: a.graded }, lines: a.lines && !(o && o.lines === false) ? await fetchLines(a) : null };
}
/* an archive's drawing of its research lines (/roots/lines.json), if it publishes one: read here and handed to the canvas in memory, where it is cleaned before use. It is optional,
   so a missing or malformed file is simply no Lines view, never an error. */
async function fetchLines(a) {
  try {
    const r = await fetch('https://' + a.host + '/roots/lines.json', { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return null;
    const j = await r.json();
    return j && j.kind === 'lines' && j.v === 1 && Array.isArray(j.lanes) ? j : null;
  } catch (e) { return null; }
}
async function openArchive(key, to) {
  const a = ARCH[key]; if (!a) return;
  closeYF(true); closeFX(true); closeCP(true); closeOR(); lastM = null;
  curName = null; curHead = null; example = false;
  $('#start').hidden = true; say('Opening the ' + a.name + ' archive…');
  try {
    const f = await fetchArchive(key);
    mhFile = null; mhc = null; anc = null;
    window.RR = { tree: f.tree, atlas: f.atlas, loadNames, links, archive: f.archive, fixApi };
    fixMsg = null; cmpFix = null; placesMsg = null; pw.setData(null, null, ''); fixRefresh(false);
    setCur({ t: 'archive', ref: key }, a.name + ' archive'); attachKeep();
    if (rememberOn()) { try { localStorage.setItem('tcLastArchive', JSON.stringify({ key, when: Date.now() })); } catch (e) { /* not kept */ } }   // only the archive's public key, so the Atlas's Canvas button can bring it back
    if (f.lines) { window.RR.lines = f.lines; window.RR.linesArch = key; }
    /* ?p=<slug>: an archive's link to one person's page; the canvas puts that person on and selects them (only a plain slug is passed on) */
    { const pp = new URLSearchParams(location.search).get('p'); if (pp && /^[a-z0-9-]{1,120}$/.test(pp)) window.RR.carryPerson = pp; }
    say(''); mount();
    if (to === 'compass') openCP(null);
    if (to === 'orbit') openOR(null);
  } catch (err) { say('The ' + a.name + ' archive could not be opened just now (' + (err && err.message || 'error') + '). You can open a GEDCOM instead.', true); showStart(); }
}

/* Compare: the visitor's file beside one archive, several, or all eight, in pairs. The canvas asks (tcCompare: {keys, mark}); the archives are read here, a few at a time, each with its own
   time limit (compare-set.js), and the canvas is drawn again with the file and every archive that answered, keeping the marked person. One archive failing never stops the others: the
   canvas is told which could not be read, and says so. keys empty or null stops comparing. The file never leaves the browser; each archive is a plain request for its own public page. */
const archCache = new Map();     // archive key -> what was read, for this visit only (never stored)
async function compareWith(keys, mark, opt) {
  if (!window.RR) return false;
  opt = opt || {};
  const list = CS.cleanKeys(keys, Object.keys(ARCH));
  flushWork();
  if (!list.length) {
    if (cur && cur.cmp) { cur.cmp = false; if (cur.pairing) { cur.pairing.on = false; flushPairing(); } }
    cmpFix = null; fixRefresh(false);
    delete window.RR.compare; delete window.RR.compares; delete window.RR.compareFailed; window.RR.carryMark = mark || null; window.RR.carryTab = 'compare'; attachKeep(); mount(); return true;
  }
  say('Reading the ' + (list.length === 1 ? ARCH[list[0]].name + ' archive' : list.length + ' archives') + '…');
  const res = await CS.loadSet(list, (k, signal) => fetchArchive(k, signal, { lines: false }), { cache: archCache, concurrency: 3, allowed: Object.keys(ARCH), onProgress: (d, n) => { if (n > 1) say('Reading the archives… ' + d + ' of ' + n); } });
  if (!res.ok.length) {
    say((list.length === 1 ? 'The ' + ARCH[list[0]].name + ' archive' : 'None of the archives') + ' could not be read just now (' + (res.failed[0] ? res.failed[0].why : 'error') + '). Your canvas is unchanged.', true); setTimeout(() => say(''), 7000); return false;
  }
  if (cur) cur.cmp = true;   // the comparison canvas is not kept; the file's own canvas comes back when it stops
  window.RR.compares = res.ok.map(r => r.value); delete window.RR.compare;
  window.RR.compareFailed = res.failed.map(f => ({ key: f.key, name: ARCH[f.key].name, why: f.why }));
  window.RR.carryMark = mark || null; window.RR.carryTab = 'compare';
  attachKeep(); say(''); mount();
  if (res.failed.length) note(res.failed.map(f => ARCH[f.key].name).join(', ') + (res.failed.length === 1 ? ' could not be read' : ' could not be read') + ' just now, so ' + (res.ok.length === 1 ? 'only ' + ARCH[res.ok[0].key].name + ' is' : 'the other ' + res.ok.length + ' are') + ' compared. Nothing is assumed about the ones that failed.', [], 16000);
  else if (opt.resume) note('Your comparison with ' + (res.ok.length === 1 ? ARCH[res.ok[0].key].name : res.ok.length + ' archives') + ' came back, with the choices you made.', [{ label: 'Stop comparing', fn: () => compareWith(null) }], 14000);
  window.__cmpTiming = { ms: res.ms, ok: res.ok.map(r => [r.key, r.ms, !!r.cached]), failed: res.failed.map(f => [f.key, f.why]) };
  return true;
}
/* a file opened again that was being compared: put the comparison back (the choices are the visitor's own, in this tree's record) */
function pairsWanted() { const r = cur ? W.get(cur.key) : null, p = r && r.w.pr; return p && p.on && p.ar && p.ar.length ? p : null; }
addEventListener('message', e => {
  if (e.origin !== location.origin) return;   // only the canvas, which is this site's own page
  const d = e.data || {};
  if (d.tcWork) { onWork(d.tcWork); return; }
  if (d.tcYourFile) { openYF(); return; }   // the canvas menu's "Your file"
  if (d.tcFixList !== undefined) { const q = d.tcFixList && typeof d.tcFixList === 'object' ? d.tcFixList : {}; openFX(q.person != null ? { id: String(q.person).slice(0, 120), name: String(q.name || '').slice(0, 200) } : null); return; }   // the Fix button, or "Open the full Fix list"
  if (d.tcFixCompare !== undefined) { cmpFix = d.tcFixCompare && typeof d.tcFixCompare === 'object' ? d.tcFixCompare : null; fixRefresh(false); return; }   // what the Compare view found, in memory only
  if (d.tcCompass !== undefined) { clearTimeout(askT); askT = 0; const quiet = swQuiet, to = swTo; swQuiet = false; swTo = null; const q = d.tcCompass && typeof d.tcCompass === 'object' ? d.tcCompass : {}; if (to === 'orbit') { openOR(q.person != null ? String(q.person).slice(0, 120) : null); return; } openCP(q.person != null ? { person: String(q.person).slice(0, 120), a: Number.isInteger(q.a) && q.a >= 0 && q.a < 20 ? q.a : undefined } : null, { quiet }); return; }   // the switcher's Compass (it asked the canvas for the selected person first), or the canvas's own button; the selected person, if one, is where it starts
  if (d.tcSettings) { openSG(); return; }   // the canvas menu's "Settings"
  if (d.tcRestored) { onRestored(d.tcRestored); return; }
  if (d.tcHome) { flushWork(); $('#cv').hidden = true; showStart(); return; }   // the canvas's TREE CANVAS title: back to the opening screen (the canvas keeps its own state)
  if (d.tcCompare !== undefined && !d.tcOpen) { const q = d.tcCompare || {}; compareWith(Array.isArray(q.keys) ? q.keys : q.key ? [q.key] : null, q.mark); return; }
  if (typeof d.tcLookSet === 'string' && ST.LOOKS.includes(d.tcLookSet)) { lookSet(d.tcLookSet); return; }   // the Look chips in the canvas's Appearance menu
  if (d.tcOpen && d.tcOpen.bytes instanceof ArrayBuffer) { example = false; start(d.tcOpen.bytes, d.tcOpen.name); }
  else if (typeof d.tcLiving === 'boolean') setLiving(d.tcLiving);   // the canvas's eye button: the same setting as in Settings
});

/* ---- "Your file": what was read, the numbers, what is kept on this device, and the export, in one place. It is a page over the canvas (the canvas stays loaded underneath, with its
   state), reached from the canvas menu and from the opening screen once a file is open. Nothing here is a second copy: the report is drawn by /roots/'s own report code, the five
   counts by metrics.js (tested against the tree views' own code), the two lists by the functions the opening screen uses, and the export is the reader's own. ---- */
let exporting = false, xurls = [];
const REVIEW_TIERS = ['ambiguous', 'review-skipped-part', 'review-other-country', 'not-found'];
function fileWhat() {
  const a = window.RR && window.RR.archive;
  if (a) return 'The ' + a.name + ' archive’s published tree, read in this browser from ' + a.host + '. The archive left its living people out.';
  if (example) return 'An invented family, drawn so you can see how the canvas works. Nobody in it is real.';
  return [curName || 'Your file', curLink ? 'opened from a link' + (curVia ? ' (' + curVia + ')' : '') : 'from a file on this device', curSize ? fmtBytes(curSize) : ''].filter(Boolean).join(' · ');
}
function drawYF() {
  const RR = window.RR; if (!RR) return;
  $('#yfWhat').textContent = fileWhat();
  /* the five counts */
  const M = treeMetrics(RR.tree, RR.atlas), box = $('#yfMetrics'); box.textContent = '';
  for (const [n, l, sm] of metricTiles(M)) { const d = el('div', 'yfm'); d.append(el('b', null, n0(n)), el('span', null, l), el('small', null, sm)); box.append(d); }
  const q = lastM && lastM.report && lastM.report.people;
  $('#yfMetNote').textContent = 'The same counts as the top of Tree views, counted from the people in this file.' + (q && (q.birthYearEstimated || q.deathYearEstimated) ? ' ' + n0(q.birthYearEstimated || 0) + ' birth years and ' + n0(q.deathYearEstimated || 0) + ' death years in it are the reader’s estimates (shown as “c.” in the views); nothing on this page treats an estimate as recorded.' : '');
  /* what was read */
  const rep = $('#yfReport'); rep.textContent = '';
  if (lastM && lastM.report) {
    reportInto(lastM, rep, { h: 'h3' });
    const need = (lastM.review || []).filter(i => REVIEW_TIERS.includes(i.tier)).length;
    if (need) { const p = el('p', 'small', n0(need) + ' place texts need a look: the Atlas could not settle them. They are listed on the Places tab of Check and plan, each with the Atlas’s suggestions to copy; the correction is made in your own tree program. '); rep.append(p); }
  } else rep.append(el('p', 'small', RR.archive ? 'An archive publishes its tree already read, so there is no import report for it: its own site holds the sources and the method.' : 'There is no report for this file.'));
  /* the export: a GEDCOM read here has one; a tree.json and an archive's tree do not */
  const on = !!(lastM && lastM.kind !== 'tree' && worker), off = $('#yfExpOff');
  $('#yfExpOn').hidden = !on; off.hidden = on;
  if (!on) off.textContent = RR.archive ? 'Nothing to export: this is the archive’s published tree, and its own site holds the data.' : lastM && lastM.kind === 'tree' ? 'A tree.json is our own format and is not made again here: your file is unchanged, and the copy you opened is the one to keep.' : 'There is nothing to export for this file.';
  $('#yfOut').hidden = true; $('#yfBusy').hidden = true; $('#yfGo').disabled = false;
  renderKeep(); renderSaved(); drawLists();
}
function openYF() {
  if (!window.RR) return;
  drawYF();
  $('#yf').hidden = false; $('#cv').inert = true; $('#start').inert = true;
  $('#yfBack').textContent = $('#cv').hidden ? '← Back' : '← Back to the canvas';
  $('#yf').scrollTop = 0; $('#yfTitle').focus();
}
function closeYF(quiet) {
  const y = $('#yf'); if (!y || y.hidden) return;
  y.hidden = true; $('#cv').inert = false; $('#start').inert = false;
  if (!quiet) { const f = $('#cv'); if (f && !f.hidden) { try { f.focus(); } catch (e) { /* no focus to give */ } } else { const b = $('#stCurFile'); if (b && !b.closest('[hidden]')) b.focus(); } }
}
$('#yfBack').onclick = () => closeYF();
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#yf').hidden) closeYF(); });
$('#yfGo').onclick = () => {
  if (!worker) return; exporting = true; $('#yfBusy').hidden = false; $('#yfGo').disabled = true; $('#yfOut').hidden = true; $('#yfFile').hidden = $('#yfLog').hidden = false;
  worker.postMessage({ cmd: 'export', mode: document.querySelector('input[name=yfxm]:checked').value });
};
function exported(m) {
  exporting = false;
  for (const u of xurls) URL.revokeObjectURL(u); xurls = [];
  const f = URL.createObjectURL(new Blob([m.text], { type: 'text/plain;charset=utf-8' })), l = URL.createObjectURL(new Blob([m.logText], { type: 'text/plain;charset=utf-8' }));
  xurls.push(f, l);
  const a = $('#yfFile'), b = $('#yfLog'); a.href = f; a.download = 'tree-' + m.mode + '.ged'; b.href = l; b.download = 'tree-' + m.mode + '-change-log.txt'; a.hidden = b.hidden = false;
  const s = m.stats, bits = [];
  if (s.coords) bits.push(n0(s.coords) + ' places given coordinates'); if (s.applied) bits.push(n0(s.applied) + ' place texts replaced');
  if (s.redacted) bits.push(n0(s.redacted) + ' living people reduced to a bare record');
  if (s.textRedacted) bits.push(n0(s.textRedacted) + ' lines with a living name changed'); if (s.recoded) bits.push(n0(s.recoded) + ' lines re-read from Windows-1252 to UTF-8');
  $('#yfSum').textContent = m.changed ? 'Made: ' + n0(m.from) + ' lines became ' + n0(m.lines) + '. ' + bits.join('; ') + '.' : 'No changes: the file is the same as the one you gave us.';
  $('#yfOut').hidden = false; $('#yfBusy').hidden = true; $('#yfGo').disabled = false;
}
/* the opening screen, once a file is open: the way back to the canvas, and to this page */
function renderCurrent() {
  const c = $('#stCur'); if (!c) return; c.hidden = !window.RR;
  if (window.RR) $('#stCurWhat').textContent = fileWhat();
  /* the four tool cards: "Try it" on an invented family, or "Open" on the tree that is open */
  document.querySelectorAll('#stArch .sttool[data-v]:not(a)').forEach(b => {
    const em = b.querySelector('em'), name = b.querySelector('b').textContent;
    if (em) em.textContent = window.RR ? 'Open' : 'Try it';
    b.title = window.RR ? name + ', on your open tree' : name + ', tried on an invented family';
  });
  const at = $('#stAtlas'); if (at) { if (window.RR) { at.target = '_blank'; at.rel = 'noopener'; } else { at.removeAttribute('target'); at.removeAttribute('rel'); } }   // like the switcher's Atlas: a new tab while a tree is open
  const n = $('#stToolNote'); if (n) n.textContent = window.RR ? 'These open on the tree you have open. Your file stays in this browser.' : 'Try each on an invented family: nobody in it is real. Open your own tree and the same five are one tap apart.';
}
$('#stCurBack').onclick = () => { $('#start').hidden = true; const f = $('#cv'); if (f) { f.hidden = false; try { f.focus(); } catch (e) { /* ok */ } } };
$('#stCurFile').onclick = () => openYF();

/* ---- Settings: one drawer for what is chosen about the page and the device. Living people, the two links back to MyHeritage and Ancestry, the look of the canvas, and whether the last files are
   kept. Each is changed here and nowhere else (the canvas's own menu and Options only point here; its eye button is the same living setting, a quick switch). The choices are kept on this device
   (settings.js) and, when the six words are on, go into the same encrypted copy (research-file.js carries them: three short choices, no names, and a choice made on another device only fills
   one this device has not made). The two links are kept as before (remember.js) and were already in that copy. Nothing here is sent anywhere. ---- */
let sgFrom = null, sgWas = null, sgWriteFailed = false;
function storageOk() { try { localStorage.setItem('ra-probe', '1'); localStorage.removeItem('ra-probe'); return true; } catch (e) { return false; } }
/* the living filter, as one function for the eye button and the drawer: remember the choice, and apply it to the file that is open */
function setLiving(on) {
  hide = !!on; sgWriteFailed = !ST.write({ living: hide ? 1 : 0 }).ok;
  if (worker) { say(hide ? 'Hiding living people…' : 'Showing everyone…'); worker.postMessage({ cmd: 'living', hide }); }
  if (!$('#sg').hidden) drawSG();
}
function livingNote() {
  const a = window.RR && window.RR.archive;
  if (a) return 'The ' + a.name + ' archive’s tree is published with its living people already left out, so this changes nothing for it. It applies to the next GEDCOM you open.';
  if (!window.RR || !lastM) return 'It applies when you open a GEDCOM.';
  if (lastM.kind === 'tree') return 'This file is a tree.json, which already shows its living people by family and relationship only, so this changes nothing for it. It applies to the next GEDCOM you open.';
  const n = lastM.report && lastM.report.people && lastM.report.people.living | 0;
  return n ? n.toLocaleString('en') + (n === 1 ? ' person in this file is' : ' people in this file are') + ' possibly living (an estimate: see What “living” means here). ' + (hide ? 'They are drawn without a name.' : 'They are shown as the file gives them.') : 'Nobody in this file is possibly living.';
}
function drawSG(open) {
  const e = ST.effective(), L = links.get();
  $('#sgLiv').checked = hide; $('#sgLivNote').textContent = livingNote();
  const mh = $('#sgMh'), can = !!(window.RR && window.RR.links);
  mh.disabled = !can;
  if (open || mh !== document.activeElement) mh.value = can ? L.text : '';
  $('#sgMhSt').textContent = !can ? 'Open a file first: the link belongs to one tree, and is kept for it on this device.' : (L.note || (L.mh ? 'Links are on.' : 'Off: no link yet.'));
  const sel = $('#sgAnc'); if (open || sel !== document.activeElement) sel.value = L.ancSite;
  $('#sgAncSt').textContent = L.anc ? 'This file is an Ancestry export (tree ' + L.ancTree + '), so every person already links into it on ancestry.' + L.ancSite + '. Nothing is sent.' : 'Used for the “Open on Ancestry” links of an Ancestry export; not needed for other files.';
  const lk = $('#sgLook'); if (open || lk !== document.activeElement) lk.value = e.look;
  drawLayoutTiles(e.look);
  $('#sgRem').checked = e.remember;
  const ok = storageOk() && !sgWriteFailed;
  $('#sgStore').textContent = ok ? '' : 'This browser is not letting the page keep settings, so your choices last until you close the page.';
  $('#sgSync').textContent = syncState().on ? 'The six words are on, so these choices go into your encrypted copy: three short choices, no names and nothing from your tree. A choice already made on another device is never replaced.' : 'These choices stay in this browser. If you turn on the six words (Connection & Backup), they travel with your copy as three short choices, with no names and nothing from your tree.';
}
function openSG() {
  sgFrom = document.activeElement; sgWriteFailed = false;
  drawSG(true);
  sgWas = { cv: $('#cv').inert, yf: $('#yf').inert, start: $('#start').inert, fx: $('#fx').inert };
  $('#sg').hidden = false; $('#cv').inert = $('#yf').inert = $('#start').inert = $('#fx').inert = true;
  $('#sgTitle').focus();
}
function closeSG() {
  const g = $('#sg'); if (g.hidden) return;
  g.hidden = true; const w = sgWas || {}; $('#cv').inert = !!w.cv; $('#yf').inert = !!w.yf; $('#start').inert = !!w.start; $('#fx').inert = !!w.fx;
  const back = sgFrom && sgFrom !== document.body && sgFrom.isConnected && !sgFrom.closest('[hidden]') ? sgFrom : null;
  if (back) { try { back.focus(); } catch (e) { /* nothing to give focus back to */ } }
  else { const f = $('#cv'); if (f && !f.hidden) { try { f.focus(); } catch (e) { /* ok */ } } }
  sgFrom = null;
}
$('#sgClose').onclick = $('#sgBack').onclick = () => closeSG();
$('#stSettings').onclick = $('#yfSettings').onclick = () => openSG();
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sg').hidden) { e.preventDefault(); e.stopPropagation(); closeSG(); } }, true);   // before the Your file page's own Escape
$('#sgLiv').onchange = e => setLiving(e.target.checked);
$('#sgMh').oninput = e => { $('#sgMhSt').textContent = links.set(e.target.value) || (e.target.value.trim() ? '' : 'Off: no link yet.'); };
$('#sgAnc').onchange = e => { links.setSite(e.target.value); drawSG(); };
/* the look, worn by the page around the canvas (Ground is dark, the other looks light, Automatic follows the device) and handed to the canvas. One function for the drawer, a setting that
   arrived from another device, and the canvas's own Look chips (Appearance menu), so the three cannot disagree. */
function wearLook(look) {
  const s = ST.shellScheme(look), r = document.documentElement;
  if (s) r.setAttribute('data-theme', s); else r.removeAttribute('data-theme');
  if (look === 'sticker' || look === 'paper' || look === 'ground') r.setAttribute('data-look', look); else r.removeAttribute('data-look');   // the Fix list wears the canvas's palette, not just light or dark
  const f = $('#cv'); if (f && f.contentWindow && !f.hidden) f.contentWindow.postMessage({ tcLook: look }, location.origin);
}
/* the canvas's Appearance menu asked for a look: keep it like the drawer does, wear it, and say so if this browser would not keep it */
function lookSet(look) {
  sgWriteFailed = !ST.write({ look }).ok; wearLook(look);
  if (sgWriteFailed) { say('This browser is not letting the page keep the look, so it lasts until you close the page.'); setTimeout(() => say(''), 5000); }
  if (!$('#sg').hidden) drawSG();
}
/* the Layout tiles: Lanes, Countries and Names are looks of their own; Tree goes back to the last colour look worn (or Automatic) */
const LAYOUTS = ['lanes', 'countries', 'names'];
let lastColour = 'auto';
function drawLayoutTiles(look) {
  if (!LAYOUTS.includes(look)) lastColour = look;
  document.querySelectorAll('#sg .sglk').forEach(b => {
    const want = b.dataset.sglook, on = want === 'tree' ? !LAYOUTS.includes(look) : want === look;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
document.querySelectorAll('#sg .sglk').forEach(b => {
  b.onclick = () => {
    const want = b.dataset.sglook;
    const look = want === 'tree' ? (LAYOUTS.includes(ST.effective().look) ? lastColour : ST.effective().look) : want;
    lookSet(look);
  };
});
$('#sgLook').onchange = e => {
  sgWriteFailed = !ST.write({ look: e.target.value }).ok;
  wearLook(e.target.value);
  drawSG();
};
$('#sgRem').onchange = async e => {
  sgWriteFailed = !ST.write({ remember: e.target.checked ? 1 : 0 }).ok;
  if (!e.target.checked) await forgetFiles('You turned this off. ');   // as before: turning it off forgets the files kept now, and now says so
  drawLists(); drawSG();
};
/* a setting arrived from the six-word copy, or was changed in another tab: take it up. The living filter only ever goes towards hiding here, because a copy only fills a choice not made on this device. */
function onSettingsChanged() {
  const e = ST.effective();
  if (e.living !== hide) { if (worker && window.RR) setLiving(e.living); else hide = e.living; }
  wearLook(e.look);
  drawLists(); renderSaved(); if (!$('#sg').hidden) drawSG();
}
document.addEventListener('ra-settings-changed', onSettingsChanged);

/* ---- the page it opens on: nothing is read until the visitor chooses. Two buttons, and the files used before (kept in this browser's own storage by the canvas
   too: the same database, so "Last used" in the canvas menu and here are one list). Nothing is sent anywhere. ---- */
const RKEEP = 3;
const rdb = () => new Promise((ok, no) => { try { const r = indexedDB.open('tcRecent', 1); r.onupgradeneeded = () => { r.result.createObjectStore('m', { keyPath: 'name' }); r.result.createObjectStore('b'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
const rreq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const rememberOn = () => { try { return localStorage.getItem('tcRemember') !== '0'; } catch (e) { return true; } };
/* THE "NEW VERSION" NOTE (js/update-notice.js) asks this before it shows: updating reloads the page, which closes a tree that was not kept. */
window.raUpdateNote = () => (window.RR && !rememberOn() ? 'Your open tree is not kept in this browser, so it will close when you update.' : '');
const done = tx => new Promise(ok => { tx.oncomplete = ok; tx.onerror = ok; tx.onabort = ok; });
async function recentList() { try { const db = await rdb(), a = await rreq(db.transaction('m').objectStore('m').getAll()); db.close(); return a.sort((x, y) => y.when - x.when); } catch (e) { return []; } }
async function recentSave(name, bytes) {
  if (!rememberOn()) return;
  try {
    const db = await rdb(), tx = db.transaction(['m', 'b'], 'readwrite'), mm = tx.objectStore('m'), bb = tx.objectStore('b');
    const old = await rreq(mm.get(name)); mm.put({ ...(old || {}), name, size: bytes.byteLength, when: Date.now() }); bb.put(bytes, name);
    const all = (await rreq(mm.getAll())).sort((x, y) => y.when - x.when); all.slice(RKEEP).forEach(o => { mm.delete(o.name); bb.delete(o.name); });
    await done(tx); db.close();
  } catch (e) { /* storage full or blocked: the file still opens, it just is not kept */ }
}
/* what the page learns about a kept file once it has read it: how many people, where it came from (the header's software and tree name) and the visitor's own note */
async function recentMeta(name, patch) {
  if (!name || !rememberOn()) return;
  try { const db = await rdb(), tx = db.transaction('m', 'readwrite'), mm = tx.objectStore('m'), old = await rreq(mm.get(name)); if (old) mm.put({ ...old, ...patch }); await done(tx); db.close(); } catch (e) { /* ignore */ }
}
/* the file's header, read from its first bytes: the program that wrote it (MyHeritage, Ancestry ...) and, where the header names it, the tree */
function headInfo(bytes) {
  try {
    const t = new TextDecoder('utf-8').decode(new Uint8Array(bytes, 0, Math.min(8192, bytes.byteLength))).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
    let inHead = false, from = '', tree = '', lastSour = false;
    for (const ln of t) {
      const m = /^(\d+)\s+(\S+)\s*(.*)$/.exec(ln); if (!m) continue;
      if (m[1] === '0') { if (m[2] === 'HEAD') { inHead = true; continue; } if (inHead) break; }
      if (!inHead) continue;
      if (m[1] === '1') lastSour = m[2] === 'SOUR';
      if (m[1] === '1' && m[2] === 'SOUR') from = m[3].trim();
      else if (lastSour && m[1] === '2' && m[2] === 'NAME' && m[3].trim()) from = m[3].trim();
      else if (m[2] === '_TREE' && m[3].trim()) tree = m[3].trim();
    }
    from = from.replace(/\b(family tree builder|family trees?|member trees?|online)\b/ig, '').replace(/\s{2,}/g, ' ').replace(/[.\s]+$/, '').trim();
    return { from: from.slice(0, 40), tree: tree.slice(0, 60) };
  } catch (e) { return { from: '', tree: '' }; }
}
/* forget the kept copy of one file (by name) or of every file; how many were forgotten. The visitor's own file on their device is never touched; this is only the copy this browser kept. */
async function recentForget(name) {
  try {
    const n = name ? 1 : (await recentList()).length, db = await rdb(), tx = db.transaction(['m', 'b'], 'readwrite');
    if (name) { tx.objectStore('m').delete(name); tx.objectStore('b').delete(name); } else { tx.objectStore('m').clear(); tx.objectStore('b').clear(); }
    await done(tx); db.close(); return n;
  } catch (e) { return 0; }
}
const fmtBytes = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
const fmtWhen = t => { const d = new Date(t), same = d.toDateString() === new Date().toDateString(); return same ? 'today ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); };
async function showStart() {
  say(''); $('#start').hidden = false; renderKeep(); renderSaved(); renderCurrent(); savedFix(); await drawLists();
}
/* THE SAVED FIX LIST, WITHOUT OPENING A FILE (the same line /roots/ shows). The summary the Fix list keeps for My research (fixes: counts per kind of fix, never a name) says what is left to do;
   nothing new is stored. It follows the "Keep the last files" switch like the kept files beside it, so with that off nothing here is read. */
function savedFix() {
  const box = $('#stFixSaved'); if (!box) return;
  const trees = rememberOn() ? (fixes.all() || {}) : {}, names = Object.keys(trees); box.hidden = !names.length; if (!names.length) return;
  let left = 0; for (const n of names) for (const s of trees[n].sections || []) left += Math.max(0, s.total - s.done - s.asis);
  $('#stFixTxt').textContent = names.length === 1 ? names[0] + ': ' + n0(left) + ' left to fix.' : names.length + ' family trees kept, ' + n0(left) + ' left to fix in all.';
}
/* THE LIST OF TREES, on the opening screen and on the "Your file" page: one card per tree (a file kept on this device, an archive, or a link), and under each card
   what was saved of that tree: where the visitor left off, and the named views, each of which can be renamed and given a note. The kept files are this browser's own
   tcRecent (the same database as "Last used" in the canvas menu); the arrangements are work.js's records. W.groupTrees says which belongs to which.
   WHAT EACH REMOVAL TAKES (nothing is taken without it being said first, and nothing quietly):
     "Forget the kept files" (under the list): only the kept copies of the files. Where you left off and the saved views stay, so those cards stay, and a message says so.
     a card's "Remove...": asks, saying what goes (its kept file, where you left off, its saved views), and offers "Only forget the file" when that is not all there is.
     "Clear this whole list...": asks, saying how many of each, then takes every card off.
     a view's ×: asks once ("Delete?"), and takes that one view. */
let lastGroups = [], lastKept = [];
async function drawLists() {
  const kept = rememberOn() ? await recentList() : [], groups = W.groupTrees(kept, W.list(), W.listViews());
  lastGroups = groups; lastKept = kept;
  { const w = document.querySelector('.stwrap'); if (w) w.classList.toggle('haskept', !!groups.length); }   // someone with a tree kept is offered it first
  for (const [boxId, ulId] of [['stRecent', 'stList'], ['yfRecent', 'yfList']]) drawTrees($('#' + boxId), $('#' + ulId), groups, kept);
  for (const id of ['stForget', 'yfForget']) { const b = $('#' + id); if (b) b.hidden = !kept.length; }   // nothing kept: nothing to forget, so no button that would seem to do nothing
  savedFix(); noFiles();
}
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, title, fn) => { const b = mk('button', cls, text); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } if (fn) b.onclick = fn; return b; };
const ppl = n => n.toLocaleString('en') + (n === 1 ? ' person' : ' people');
function treeTitle(g) {
  if (g.kept) return g.kept.name;
  if (g.kind === 'archive') return g.label || 'Archive: ' + g.ref;
  if (g.kind === 'link') { try { return new URL(g.ref).host; } catch (e) { return String(g.ref).slice(0, 60); } }
  return g.ref;
}
/* open a kept file again, on the canvas or (to === 'fix') straight on its Fix list or (to === 'compass') straight on Compass */
async function openKept(r, to) {
  try { const db = await rdb(), bytes = await rreq(db.transaction('b').objectStore('b').get(r.name)); db.close(); if (!bytes) throw 0; example = false; recentSave(r.name, bytes.slice(0)); start(bytes, r.name, undefined, r.url, to); }
  catch (e) { say('That file is no longer kept here. Open it again from your device.', true); await recentForget(r.name); drawLists(); }
}
function drawTrees(box, ul, groups, kept) {
  if (!box || !ul) return; ul.textContent = ''; box.hidden = !groups.length;
  const reopen = (g, to) => g.kept ? openKept(g.kept, to) : reopenSrc(g.src, kept, to);
  for (const g of groups) {
    const r = g.kept, card = mk('li', 'trcard'), head = mk('div', 'trhead'), title = treeTitle(g);
    card.dataset.kind = g.kind; if (g.kind === 'archive' && ARCH[g.ref]) card.dataset.k = g.ref;
    const main = btn('tropen', '', r ? 'Open ' + r.name + ' again' : 'Open ' + title, () => { pend = null; reopen(g, null); });
    const bits = r ? [r.people ? ppl(r.people) : '', r.tree || (r.from ? 'from ' + r.from : ''), fmtBytes(r.size || 0), fmtWhen(r.when)]
      : [savedWhere({ src: g.src }), g.kind === 'file' ? 'file not kept here: you will be asked for it' : ''];
    main.append(mk('b', null, title), mk('small', null, bits.filter(Boolean).join(' · ')));
    if (r && r.note) main.append(mk('em', 'trnote', r.note));
    main.append(mk('span', 'trgo', 'Open'));
    head.append(main);
    card.append(head);
    const acts = mk('div', 'tracts');
    acts.append(btn('trbtn', 'Compass', 'Open ' + title + ' on the Compass, your family on the map through time', () => { pend = null; reopen(g, 'compass'); }));
    acts.append(btn('trbtn', 'Orbit', 'Open ' + title + ' in Orbit, your family as a sky', () => { pend = null; reopen(g, 'orbit'); }));
    if (r) { if (r.from !== 'tree.json') { acts.append(btn('trbtn', 'Check', 'Open ' + r.name + ' straight on its checks: people, places and orphans', () => openKept(r, 'fix'))); acts.append(btn('trbtn', 'Plan', 'Open ' + r.name + ' straight on its research plan: which registers to open first', () => openKept(r, 'plan'))); }   // a tree.json has no GEDCOM to check or plan
    acts.append(btn('trbtn trico', '✎', (r.note ? 'Edit the note' : 'Add a note') + ' for ' + r.name, () => {
      const inp = mk('input', 'trin'); inp.type = 'text'; inp.maxLength = 80; inp.value = r.note || ''; inp.placeholder = 'A note, e.g. Mum\'s side, from MyHeritage'; inp.setAttribute('aria-label', 'Note for ' + r.name);
      let fin = false; const save = async keep => { if (fin) return; fin = true; if (keep) await recentMeta(r.name, { note: inp.value.trim() }); drawLists(); };
      inp.onkeydown = e => { if (e.key === 'Enter') save(true); else if (e.key === 'Escape') save(false); };
      inp.onblur = () => save(true);
      main.replaceWith(inp); inp.focus(); inp.select();
    })); }
    const ask = mk('div', 'trask'); ask.hidden = true; ask.setAttribute('role', 'group'); ask.setAttribute('aria-label', 'Remove ' + title);
    acts.append(btn('trbtn trdel', 'Remove…', 'Remove ' + title + ' from this list: it asks what goes first', () => askRemove(g, title, ask, acts.lastChild)));
    card.append(acts, ask);
    if (g.canvas || g.views.length) {
      const fold = mk('details', 'trmore'), vl = mk('ul', 'trviews'), gone = g.kind === 'file' && !r ? 'open the same file to bring it back' : '';
      fold.append(mk('summary', null, [g.canvas ? 'Where you left off' : '', g.views.length ? (g.views.length === 1 ? '1 saved view' : g.views.length + ' saved views') : ''].filter(Boolean).join(' · ')));
      if (g.canvas) {
        const c = g.canvas, row = mk('li', 'trview trlast'), o = btn('tropen', '', 'Open this tree where you left off', () => { pend = null; reopen(g, null); });
        o.append(mk('b', null, 'Where you left off'), mk('small', null, [c.n ? ppl(c.n) + ' on the canvas' : 'your pairing choices (no canvas)', 'saved ' + W.agoText(c.upd), gone].filter(Boolean).join(' · ')));
        row.append(o); vl.append(row);
      }
      for (const v of g.views) vl.append(viewRow(v, g, reopen, gone));
      fold.append(vl); card.append(fold);
    }
    ul.append(card);
  }
}
/* a named view: open it, rename it and add a note (one small form), or delete it (asks once) */
function viewRow(v, g, reopen, gone) {
  const row = mk('li', 'trview'), o = btn('tropen', '', 'Open the view ' + v.name, () => { pend = { tk: v.tk, w: v.w, name: v.name, shared: false }; reopen(g, null); });
  o.append(mk('b', null, '★ ' + v.name), mk('small', null, [ppl(v.n) + ' on the canvas', 'saved ' + W.agoText(v.upd), gone].filter(Boolean).join(' · ')));
  if (v.note) o.append(mk('em', 'trnote', v.note));
  const side = mk('div', 'trside');
  side.append(btn('trbtn trico', '✎', 'Rename the view ' + v.name + ' or add a note', () => {
    const f = mk('form', 'trform'), nm = mk('input', 'trin'), nt = mk('input', 'trin');
    nm.type = nt.type = 'text'; nm.maxLength = 60; nt.maxLength = 120; nm.value = v.name; nt.value = v.note || '';
    nm.setAttribute('aria-label', 'Name of the view'); nt.setAttribute('aria-label', 'Note for the view'); nt.placeholder = 'A note, e.g. the Tennessee branch only';
    const ok = btn('trbtn', 'Save', null), no = btn('trbtn', 'Cancel', null, () => drawLists()); ok.type = 'submit';
    f.append(nm, nt, ok, no); f.onsubmit = e => { e.preventDefault(); if (W.editView(v.k, { name: nm.value, note: nt.value })) document.dispatchEvent(new CustomEvent('ra-progress-changed')); drawLists(); };
    f.onkeydown = e => { if (e.key === 'Escape') drawLists(); };
    row.textContent = ''; row.append(f); nm.focus(); nm.select();
  }));
  let sure = 0; const del = btn('trbtn trico', '×', 'Delete the view ' + v.name + ' (asks once more)', () => {
    if (!sure) { sure = 1; del.textContent = 'Delete?'; del.classList.add('trsure'); setTimeout(() => { sure = 0; del.textContent = '×'; del.classList.remove('trsure'); }, 3000); return; }
    W.remove(v.k); document.dispatchEvent(new CustomEvent('ra-progress-changed')); note('Deleted the view “' + v.name + '”.', [], 6000); drawLists();
  });
  side.append(del); row.append(o, side); return row;
}

/* ---- taking things off the list. Each one says what goes before it goes (work.js removalWords), and says afterwards what went. ---- */
const sixWords = () => syncState().on ? ' and from your six-word copy' : '';
/* "Forget the kept files": only the kept copies. The saved views and where-you-left-off are in other stores and stay; say so, so the cards that remain are not a puzzle. */
async function forgetFiles(why) {
  const n = lastKept.length || (await recentList()).length;
  if (!n) { note('No files are kept on this device, so there is nothing to forget.', [], 6000); return; }
  await recentForget(); await drawLists();
  const left = lastGroups.length;
  note((why || '') + 'Forgot ' + (n === 1 ? '1 kept file' : n + ' kept files') + '. ' + (left ? 'Your saved views and where you left off are still here, so ' + (left === 1 ? 'that tree stays' : 'those trees stay') + ' on the list: remove a tree with its Remove button.' : 'Nothing else had been saved, so the list is empty.') + ' Your own files on this device were not touched.', [], 12000);
}
/* a card's Remove: the panel under the card says what goes and offers the choices */
function askRemove(g, title, box, opener) {
  if (!box.hidden) { box.hidden = true; box.textContent = ''; return; }
  const all = W.removalPlan(g, 'all'), onlyFile = W.removalPlan(g, 'files'), words = W.removalWords(all.n), more = all.n.canvases || all.n.views;
  box.textContent = ''; box.hidden = false;
  box.append(mk('p', null, (all.n.files && !more ? 'Forget the kept copy of ' + title + '?' : 'Remove ' + title + ' from this list?') + ' This takes ' + words + ' from this browser' + sixWords() + '. '
    + (all.n.files ? 'Your own file on this device is not touched. ' : '') + (more ? 'It cannot be undone.' : 'You can open the file again any time.')));
  const row = mk('div', 'traskbtns');
  const go = btn('trbtn trdanger', all.n.files && !more ? 'Forget the file' : more ? 'Remove it all' : 'Remove', null, () => doRemove(all, title));
  row.append(go);
  if (all.n.files && more) row.append(btn('trbtn', 'Only forget the file', 'Only forget the kept file of ' + title + ', and keep where you left off and the saved views', () => doRemove(onlyFile, title)));
  const no = btn('trbtn', 'Keep it', null, () => { box.hidden = true; box.textContent = ''; if (opener && opener.isConnected) opener.focus(); });
  row.append(no); box.append(row); no.focus();
  box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); no.click(); } };
}
/* the whole list, after asking: how many of each go */
function askClear(pfx) {
  const box = $('#' + pfx + 'Ask'); if (!box) return;
  if (!box.hidden) { box.hidden = true; box.textContent = ''; return; }
  const plan = W.removalPlanAll(lastGroups, 'all'), more = plan.n.canvases || plan.n.views;
  box.textContent = ''; box.hidden = false;
  box.append(mk('p', null, 'Clear this whole list? This takes ' + (W.removalWords(plan.n) || 'every tree') + ' (' + (plan.trees === 1 ? '1 tree' : plan.trees + ' trees') + ') from this browser' + sixWords() + '. Your own files on this device are not touched. ' + (more ? 'It cannot be undone.' : '')));
  const row = mk('div', 'traskbtns'), no = btn('trbtn', 'Keep the list', null, () => { box.hidden = true; box.textContent = ''; $('#' + pfx + 'Clear').focus(); });
  row.append(btn('trbtn trdanger', 'Clear everything', null, () => doRemove({ ...plan, all: true }, null)), no); box.append(row); no.focus();
  box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); no.click(); } };
}
/* do a removal plan (work.js removalPlan): the kept files, then the records, then say what went. The open tree, if it is one of them, is not closed; moving anything on its canvas keeps it again. */
async function doRemove(plan, title) {
  let ok = true;
  if (plan.all) await recentForget(); else for (const name of plan.files) await recentForget(name);
  if (plan.all) plan.keys = [...new Set([...plan.keys, ...W.allKeys()])];
  if (plan.keys.length) {
    clearTimeout(wt);
    ok = W.removeKeys(plan.keys) >= 0;
    if (cur && plan.keys.includes(cur.key)) { cur.loadedUpd = ''; cur.saw = false; cur.dirty = false; cur.plain = null; cur.pairing = null; attachKeep(); }
    document.dispatchEvent(new CustomEvent('ra-progress-changed'));   // sync-auto.js: the six-word copy is saved again, with these deletions dated so another device does not bring them back
  }
  renderKeep(); await drawLists();
  const open = cur && plan.keys.includes(cur.key) ? ' This tree is open right now: it stays on the canvas, and is kept again if you change it.' : '';
  if (!ok) note('This browser would not let the page remove the saved canvas (its storage is blocked). Any kept file was forgotten.', [], 12000);
  else if (plan.scope === 'files') note('Forgot the kept file of ' + title + '. Where you left off and the saved views stay, so the card stays. Your own file on this device was not touched.', [], 10000);
  else note((plan.all ? 'Cleared the list: ' : 'Removed ' + title + ': ') + (W.removalWords(plan.n) || 'nothing was kept') + ' taken away.' + open, [], 12000);
}
/* the file page says so when nothing at all is kept, rather than showing an empty heading */
function noFiles() { const n = $('#yfNoFiles'); if (n) n.hidden = !$('#yfRecent').hidden; }
/* ---- a file from a link. The visitor's own browser asks the other site for the file (nothing goes through this site), after the address has been checked
   (openlink.js: https only, a public name, no sign-in details). The site it came from is shown while the canvas opens. A link on the page's own address
   (/tree-canvas/?url=…) only fills the box: nothing is fetched until the visitor presses Open link. ---- */
const linkMsg = (t, err) => { const m = $('#stLinkMsg'); m.textContent = t || ''; m.hidden = !t; m.classList.toggle('err', !!err); if (t) $('#stLink').open = true; };   // the link box is folded away; anything said about a link unfolds it
async function openLink(text, own, to) {   // own: the page's own example files, allowed by origin; to: 'compass' lands on Compass (a card's Compass button)
  const opt = own ? { origin: location.origin } : {}, p = parseFileLink(text, opt);
  if (!p.ok) return linkMsg(p.error, true);
  const go = $('#stGo'); go.disabled = true; go.textContent = 'Opening…'; linkMsg('Asking ' + p.host + ' for the file…');
  try {
    const r = await fetchBytes(p.url, opt);
    if (!r.ok) return linkMsg(r.error, true);
    example = false; linkMsg('');
    const name = fileNameOf(p.url, p.host), via = r.finalHost && r.finalHost !== r.host ? r.host + ' (via ' + r.finalHost + ')' : r.host;
    recentSave(name, r.bytes.slice(0)).then(() => recentMeta(name, { url: p.url })); start(r.bytes, name, via, p.url, to);
  } catch (e) { linkMsg('That link could not be opened: ' + String(e && e.message || e).slice(0, 160), true); }
  finally { go.disabled = false; go.textContent = 'Open link'; }
}
$('#stGo').onclick = () => openLink($('#stUrl').value);
document.querySelectorAll('#start [data-ex]').forEach(b => {   // (this said '#stArch [data-ex]' until 16 Dec 2026: the buttons are in the fold beside it, not inside it, so GEDCOM and tree.json did nothing)
  b.onclick = () => openLink(new URL(b.dataset.ex, location.origin).href, true); });
$('#stUrl').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); openLink($('#stUrl').value); } };
$('#stUrl').oninput = () => { const p = $('#stUrl').value.trim() ? parseFileLink($('#stUrl').value) : null; linkMsg(p && p.ok && p.note ? p.note : '', false); };
$('#stOpen').onclick = () => { pickTo = null; $('#stFile').click(); };
$('#stFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const to = pickTo; pickTo = null;
  try { const bytes = await f.arrayBuffer(); example = false; recentSave(f.name, bytes.slice(0)); start(bytes, f.name, undefined, undefined, to); } catch (err) { say('That file could not be read.', true); }
};
/* THE FOUR TOOL CARDS on the opening screen. With nothing open, a card tries the invented family in that tool (it is only built when asked for). With a tree already open, the same card
   goes to THAT tool on the open tree: it never swaps the visitor's own tree for the invented one. The switcher's own button does the hop, so it behaves exactly as it does from the canvas. */
function toolCard(v, to) {
  return () => {
    if (!window.RR) { example = true; start(new TextEncoder().encode(makeSample()).buffer, undefined, undefined, undefined, to); return; }
    $('#start').hidden = true; const f = $('#cv'); if (f) f.hidden = false;
    const b = document.querySelector('#sw [data-v="' + v + '"]'); if (b) b.click();   // Canvas too: it closes a Compass or Orbit that was open when the visitor came back here
  };
}
$('#stDemo').onclick = toolCard('canvas');
$('#stDemoOrbit').onclick = toolCard('orbit', 'orbit');   // the same invented family, opened straight in Orbit
$('#stDemoMap').onclick = toolCard('compass', 'compass');   // the same family, opened straight on Compass
/* THE PLAN CARD: the same, but Plan is a tab of the Fix list, not a page of the switcher. With nothing open it tries the invented family and lands on the Plan tab; with a tree open it goes
   to the Plan tab of THAT tree, and never swaps the visitor's own tree for the invented one. */
$('#stDemoPlan').onclick = () => {
  if (!window.RR) { example = true; start(new TextEncoder().encode(makeSample()).buffer, undefined, undefined, undefined, 'plan'); return; }
  $('#start').hidden = true; const f = $('#cv'); if (f) f.hidden = false; fxTab = 'plan'; openFX(null);
};
document.querySelectorAll('#stArchBtns button').forEach(b => { b.onclick = () => openArchive(b.dataset.k); });
$('#stForget').onclick = $('#yfForget').onclick = () => forgetFiles();
$('#stClear').onclick = () => askClear('st');
$('#yfClear').onclick = () => askClear('yf');
/* the drop zone lights up while a file is dragged over the page (a class only; the drop itself is handled below) */
const dragging = on => $('#stDrop').classList.toggle('over', on);
for (const ev of ['dragenter', 'dragover']) addEventListener(ev, e => { if ($('#start').hidden) return; e.preventDefault(); dragging(!!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')); });
addEventListener('dragleave', e => { if (!e.relatedTarget) dragging(false); });
addEventListener('drop', e => { dragging(false); if ($('#start').hidden) return; e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) f.arrayBuffer().then(b => { example = false; recentSave(f.name, b.slice(0)); start(b, f.name); }); });

/* ---- the Fix list: everything to fix, as a checklist, over the canvas ("Your file" and Settings are pages over it the same way). The rows are Roots & Routes' own (the worker's `checklist`),
   plus, while Compare is on, what the Compare view found between the file and the archives (the canvas hands that over in memory: tcFixCompare). A tick or a "left as is" is kept under the
   same keys, in the same store, as /roots/ keeps them (decisions.js), so the two pages agree and, with the six words on, so do the devices. The canvas's side panel draws one person's own
   rows with the same row (fixApi.personRows). Nothing here is sent anywhere. ---- */
const TABS = ['people', 'places', 'orphans', 'plan'];
let fixMsg = null, cmpFix = null, placesMsg = null, fxTab = 'people', fxFrom = null, fxWas = null, pIdx = null, pIdxFor = null;
dec.autoOn();   // keeping starts on, on this device only, unless the visitor has switched it off (decisions.js says why)
const toCanvas = msg => { const f = $('#cv'); if (f && f.contentWindow && !f.hidden) f.contentWindow.postMessage(msg, location.origin); };
/* The Places and Orphans tabs are the same pane again: their markup is the People pane's, copied once, with every id prefixed (fxp-, fxo-) so the three can sit in one document */
for (const [to, pfx] of [['places', 'fxp'], ['orphans', 'fxo']]) {
  const src = $('#fxpane-people'), dst = $('#fxpane-' + to), c = src.cloneNode(true);
  for (const e of [c, ...c.querySelectorAll('[id]')]) e.id = e.id.replace(/^fx-/, pfx + '-').replace(/^fxpane-people$/, 'fxpane-' + to + '-in');
  c.querySelectorAll('[aria-describedby]').forEach(e => e.setAttribute('aria-describedby', e.getAttribute('aria-describedby').replace(/^fx-/, pfx + '-')));
  dst.append(...c.childNodes);
}
const setTabN = (k, n) => { const b = $('#fxt-' + k + '-n'); if (!b) return; b.textContent = n > 99999 ? '99999+' : String(n); b.hidden = !n; b.parentElement.title = b.parentElement.getAttribute('aria-label') + ': ' + n + (n === 1 ? ' row' : ' rows') + ' still to do'; };
const fxw = createWorkspace({
  root: $('#fxpane-people'), keepRoot: $('#fx-keep'), dec, fixes, links: () => links, fileName: () => curName || '', syncOn: () => syncState().on, livingHidden: () => hide,
  capInfo: rows => (window.raResearchFile && window.raResearchFile.capInfo ? window.raResearchFile.capInfo(rows) : null),   // the six-word code is only on the page when the six words are on
  show: keys => { closeFX(); toCanvas({ tcShow: keys }); }, openSettings: () => openSG(),
  onCount: open => { setTabN('people', open); toCanvas({ tcFixCount: open }); },
  catalogue: () => fetch(new URL('data/surname-catalogue.json', base)).then(r => r.ok ? r.json() : null).catch(() => null),   // the Atlas's spelling families, with their archives
});
/* The Places tab: the places the Atlas could not settle exactly, as a second list of the same kind (placereview.js). Its ticks and "left as is" go to the same store; it never edits, picks or draws anything. */
const pw = createWorkspace({
  root: $('#fxpane-places'), kind: 'places', pfx: 'fxp', dec, fixes, links: () => links, fileName: () => curName || '', syncOn: () => syncState().on, livingHidden: () => hide,
  capInfo: rows => (window.raResearchFile && window.raResearchFile.capInfo ? window.raResearchFile.capInfo(rows) : null),
  show: keys => { closeFX(); toCanvas({ tcShow: keys }); }, openSettings: () => openSG(),
  onCount: open => setTabN('places', open), drawKeep: () => fxw.drawKeep(),
  suggest: raw => { if (worker) worker.postMessage({ cmd: 'suggest', raw }); },
});
/* The Orphans tab: the people in no tree, grouped by where they were born, each group with the record collections the Atlas knows for that place and those years (orphans.js). Same store, same
   filters, the same rows; it never joins, edits or draws anything. A row that is exactly one of the People list's "Groups not joined" shares its key, so one tick is one decision. */
const orw = createWorkspace({
  root: $('#fxpane-orphans'), kind: 'orphans', pfx: 'fxo', dec, fixes, links: () => links, fileName: () => curName || '', syncOn: () => syncState().on, livingHidden: () => hide,
  capInfo: rows => (window.raResearchFile && window.raResearchFile.capInfo ? window.raResearchFile.capInfo(rows) : null),
  show: keys => { closeFX(); toCanvas({ tcShow: keys }); }, openSettings: () => openSG(),
  onCount: open => setTabN('orphans', open), drawKeep: () => fxw.drawKeep(),
  catalogue: () => fetch(new URL('data/surname-catalogue.json', base)).then(r => r.ok ? r.json() : null).catch(() => null),
});
fxw.addPeer(pw); fxw.addPeer(orw);
/* The Plan tab is not a list of decisions: it reads the plan the worker makes (plan.js) and draws it, so it has no store, no filters and no ticks. Made once per file, when the tab is first opened. */
const plv = createPlanView({
  root: $('#fxpane-plan'), doc: document,
  ask: full => { if (worker && lastM && lastM.kind !== 'tree') worker.postMessage({ cmd: 'plan', full: !!full }); },
  download: (name, text) => { const u = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); },
});
/* The card that says what was found, over the empty canvas. Its plan is asked for with only the lists already on the page (no place file is read), so opening a file asks the Atlas for nothing. */
const found = createFoundView({ root: $('#found'), doc: document,
  openPlan: () => { fxTab = 'plan'; openFX(null); }, openFix: () => { fxTab = 'people'; openFX(null); } });
/* from the tree the reader made (and, once it has come, the People list's "Groups not joined", whose keys a matching row takes); people whose names the reader withheld are counted, not listed */
function orphansRefresh() {
  const R = window.RR;
  if (!R || !R.tree) { orw.setData(null, null, ''); return; }
  let apart = []; try { const a = fixMsg && fixMsg.sections && fixMsg.sections.find(x => x.key === 'apart'); apart = a ? a.items : []; } catch (e) { apart = []; }
  try { orw.setData(buildOrphans(R.tree, R.atlas, { apart, omitLiving: true }), null, ''); } catch (e) { if (window.console) console.error('orphans', e); orw.setData(null, null, ''); }
}
function askFix() { if (worker && lastM && lastM.kind !== 'tree') { worker.postMessage({ cmd: 'checklist', living: !hide, ancestry: ancSite }); worker.postMessage({ cmd: 'places', living: !hide, ancestry: ancSite }); } }
/* People, Places or Orphans: one pane shows at a time. The tab strip is a WAI-ARIA tablist (arrow keys move, Home and End jump). */
const WS = { people: fxw, places: pw, orphans: orw };
function showTab(k, focus) {
  fxTab = k;
  for (const t of TABS) { const b = $('#fxt-' + t), on = t === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('#fxpane-' + t).hidden = !on; }
  for (const e of document.querySelectorAll('#fx .fxpeople-only')) e.hidden = k !== 'people';
  $('#fx-keep').hidden = k === 'plan';   // the plan keeps no decisions, so the keeping section is not for it
  if (k === 'plan') { plv.present(); if (focus) $('#fxt-' + k).focus(); return; }   // the plan has no decisions to share
  const to = WS[k]; for (const o of TABS.filter(t => t !== k && WS[t])) to.adopt(WS[o]);   // a row more than one list has (a place in "Choose a place" and in Places, a group in "Groups not joined" and in Orphans) is one decision
  to.present(null);
  if (focus) $('#fxt-' + k).focus();
}
for (const t of TABS) $('#fxt-' + t).onclick = () => showTab(t, false);
$('#fxt-people').parentElement.addEventListener('keydown', e => {
  const at = TABS.indexOf(fxTab), k = e.key === 'ArrowRight' ? TABS[(at + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(at + TABS.length - 1) % TABS.length] : e.key === 'Home' ? TABS[0] : e.key === 'End' ? TABS[TABS.length - 1] : null;
  if (k) { e.preventDefault(); showTab(k, true); }
});
/* the list changed (a new fix list from the reader, or Compare found something): rebuild the model, and tell the canvas (a full refresh when the rows themselves changed) */
function fixRefresh(rows) { fxw.setData(fixMsg, cmpFix, cur ? cur.key : ''); orphansRefresh(); pIdx = null; toCanvas(rows ? { tcFix: 1 } : { tcFixCount: fxw.tally().open }); }
/* what the canvas's side panel asks: counts for a person and their rows, drawn into the canvas's own document with the same row component */
const fixApi = {
  ready: () => !!(fixMsg || cmpFix),
  open: () => fxw.tally().open,
  isOpen: key => fxw.st.isOpen(key),
  forPerson(id) {
    if (!pIdx || pIdxFor !== fxw.model()) { pIdx = personIndex(fxw.model()); pIdxFor = fxw.model(); }
    let open = 0, done = 0, asis = 0; const l = pIdx.get(String(id)) || [];
    for (const x of l) { if (fxw.st.isDone(x.i.key)) done++; else if (fxw.st.isAsIs(x.i.key)) asis++; else open++; }
    return { open, done, asis, total: l.length, rows: l };
  },
  /* rows for one person: the ones still to do, or all of them */
  personRows(doc, id, o) {
    o = o || {}; const f = fixApi.forPerson(id), box = fxMk(doc, 'div', 'fx-person');
    const ctx = Object.create(fxw.ctx, {
      compact: { value: true }, collapseNotes: { value: () => true },
      show: { value: keys => toCanvas({ tcShow: keys }) },
      onChange: { value: (s, i, row, kind) => { fxw.st.flush(); fxw.changed(); if (kind === 'a' && row && row.isConnected) { if (o.all) row.replaceWith(rowEl(doc, ctx, s, i)); else row.remove(); } if (o.onChange) o.onChange(s, i, row, kind); } },
    });
    for (const x of f.rows) if (o.all || fxw.st.isOpen(x.i.key)) box.append(rowEl(doc, ctx, x.s, x.i));
    return box;
  },
};
function openFX(person) {
  if (!window.RR) return;
  const f = $('#fx'); fxFrom = document.activeElement;
  if (person) showTab('people', false); else showTab(fxTab, false);
  if (person) fxw.present(person);
  fxWas = { cv: $('#cv').inert, yf: $('#yf').inert, start: $('#start').inert };
  f.hidden = false; $('#cv').inert = $('#yf').inert = $('#start').inert = true;
  $('#fx-back').textContent = $('#cv').hidden ? '← Back' : '← Back to the canvas';
  f.scrollTop = 0; $('#fxTitle').focus();
}
function closeFX(quiet) {
  const f = $('#fx'); if (!f || f.hidden) return;
  f.hidden = true; fxw.st.flush(); pw.st.flush(); orw.st.flush(); const w = fxWas || {}; $('#cv').inert = !!w.cv; $('#yf').inert = !!w.yf; $('#start').inert = !!w.start;
  if (!quiet) { const c = $('#cv'); if (c && !c.hidden) { try { c.focus(); } catch (e) { /* no focus to give */ } } else if (fxFrom && fxFrom.isConnected) { try { fxFrom.focus(); } catch (e) { /* ok */ } } }
}
$('#fx-back').onclick = () => closeFX();
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#fx').hidden && $('#sg').hidden) { e.preventDefault(); closeFX(); } });
addEventListener('pagehide', () => { fxw.st.flush(); pw.st.flush(); orw.st.flush(); });

/* ---- Compass: your family on the map through time. A page over the canvas, like the Fix list: it reads the SAME loaded file (window.RR) and the SAME archive selection as Compare (the archives the
   canvas holds in window.RR.compares, and any more read here through the same archCache, so an archive is never read twice). Nothing is uploaded; the map's tiles and the Atlas's own files are the
   only requests. The drawing is compass-view.js, every rule in compass-model.js (tested). ---- */
const cpSources = () => {
  const R = window.RR; if (!R || !R.tree) return [];
  const main = { key: R.archive ? R.archive.key : 'file', name: R.archive ? R.archive.name + ' archive' : (curName ? 'Your file' : 'Your file'), ck: 'you', tree: R.tree, atlas: R.atlas };
  return [main, ...(R.compares || []).filter(c => c && c.tree && c.archive).map(c => ({ key: c.archive.key, name: c.archive.name, ck: c.archive.key, tree: c.tree, atlas: c.atlas }))];
};
const cpw = createCompass({
  root: $('#cp'), sources: cpSources, archives: ARCH,
  chosen: () => ((window.RR && window.RR.compares) || []).filter(c => c && c.archive).map(c => c.archive.key),
  loadArchive: async key => {
    const res = await CS.loadSet([key], (k, signal) => fetchArchive(k, signal, { lines: false }), { cache: archCache, concurrency: 1, allowed: Object.keys(ARCH) });
    if (!res.ok.length) throw new Error(res.failed[0] ? res.failed[0].why : 'error');
    const v = res.ok[0].value; return { tree: v.tree, atlas: v.atlas };
  },
  showOnCanvas: key => { closeCP(); toCanvas({ tcShow: [key] }); },
  close: () => closeCP(),
});
let cpFrom = null, cpWas = null;
function openCP(want, opts) {
  if (!window.RR) return;
  if (!$('#or').hidden) closeOR();   // Orbit and Compass are never open together
  if (!$('#cp').hidden) { cpw.open(want || null, opts); return; }   // already open: there is nothing to put away or draw again
  const f = $('#cp'); cpFrom = document.activeElement;
  cpWas = { cv: $('#cv').inert, yf: $('#yf').inert, start: $('#start').inert, fx: $('#fx').inert };
  $('#cv').inert = $('#yf').inert = $('#start').inert = $('#fx').inert = true;
  cpw.open(want || null, opts);
}
function closeCP(quiet) {
  const f = $('#cp'); if (!f || f.hidden) return;
  cpw.close(); const w = cpWas || {}; $('#cv').inert = !!w.cv; $('#yf').inert = !!w.yf; $('#start').inert = !!w.start; $('#fx').inert = !!w.fx;
  if (!quiet) { const c = $('#cv'); if (c && !c.hidden) { try { c.focus(); } catch (e) { /* no focus to give */ } } else if (cpFrom && cpFrom.isConnected) { try { cpFrom.focus(); } catch (e) { /* ok */ } } }
}
/* ---- Orbit: your family as a sky. A page over the canvas like Compass: it reads the SAME loaded file, builds its sky once per file (orbit-data.js) and shows it in a sandboxed frame (orbit-view.js). ---- */
/* Orbit's code is fetched only when someone opens Orbit (a dynamic import, never a static one): a fault in it can only ever stop Orbit, never the canvas page. */
let orb = null;
async function orbit() {
  if (orb) return orb;
  const m = await import('/orbit/orbit-view.js');   // createOrbit: your family as a sky, a workspace over the canvas beside Compass
  return (orb = m.createOrbit({ root: $('#or'), source: () => (window.RR && window.RR.tree ? { tree: window.RR.tree, atlas: window.RR.atlas } : null), close: () => closeOR(),
    example: () => example,
    own: () => { closeOR(); flushWork(); $('#cv').hidden = true; showStart(); swSync(); } }));   // Orbit's "Use your own tree": the opening screen, where a file or an archive is chosen
}
let orWas = null;
async function openOR(focusId) {
  if (!window.RR) return;
  if (!$('#cp').hidden) closeCP(true);
  if ($('#or').hidden) { orWas = { cv: $('#cv').inert, yf: $('#yf').inert, start: $('#start').inert, fx: $('#fx').inert }; $('#cv').inert = $('#yf').inert = $('#start').inert = $('#fx').inert = true; }
  try { (await orbit()).open(focusId || null); } catch (e) { if (window.console) console.error('orbit', e); const r = $('#or'); r.textContent = ''; const n = document.createElement('p'); n.className = 'or-note'; n.setAttribute('role', 'alert'); n.textContent = 'Orbit could not be loaded just now. Your tree is unchanged: use Canvas or Compass.'; r.appendChild(n); }
  swSync();
}
function closeOR() {
  if ($('#or').hidden) return;
  if (orb) orb.close(); else $('#or').hidden = true;
  const w = orWas || {}; $('#cv').inert = !!w.cv; $('#yf').inert = !!w.yf; $('#start').inert = !!w.start; $('#fx').inert = !!w.fx;
  if (typeof swSync === 'function') swSync();
}
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#or').hidden && $('#sg').hidden) { e.preventDefault(); closeOR(); return; }
  if (e.key === 'Escape' && !$('#cp').hidden && $('#sg').hidden) { e.preventDefault(); closeCP(); return; }
  if (!$('#cp').hidden) cpw.onKey(e);
});
$('#yfCompass').onclick = () => { closeYF(true); openCP(null); };

/* ---- the switcher: Canvas, Compass, Atlas. Canvas and Compass are both kept alive (the canvas's iframe is only made inert under Compass, and Compass's map is only hidden), so a hop draws nothing again; the
   Atlas is another page, opened in a new tab by default so this one, with the tree in memory, stays as it is. ---- */
let askT = 0, swQuiet = false, swTo = null;   // swTo: 'orbit' when the switcher's Orbit asked the canvas for the selected person
const sw = createSwitcher({
  root: $('#sw'),
  canvas: () => { if (!$('#cp').hidden) closeCP(true); closeOR(); },   // focus stays on the button that was pressed
  orbit: () => {
    if (!$('#or').hidden || !window.RR) return;
    swQuiet = true; swTo = 'orbit'; clearTimeout(askT);
    askT = setTimeout(() => { askT = 0; swQuiet = false; swTo = null; openOR(null); }, 450);   // the canvas answers at once with the selected person; an older canvas does not, and Orbit opens without one
    toCanvas({ tcAskCompass: true });
  },
  compass: () => {
    if (!$('#cp').hidden || !window.RR) return;
    swTo = null; swQuiet = true; clearTimeout(askT);
    askT = setTimeout(() => { askT = 0; swQuiet = false; openCP(null, { quiet: true }); }, 450);   // the canvas answers at once with the selected person; an older canvas does not, and Compass opens without one
    toCanvas({ tcAskCompass: true });
  },
});
function swSync() {
  const open = id => { const n = $(id); return !!n && !n.hidden; }, cv = $('#cv');
  sw.show(!!window.RR && !!cv && !cv.hidden && !open('#start') && !open('#yf') && !open('#sg') && !open('#fx'));
  sw.mark(open('#or') ? 'orbit' : open('#cp') ? 'compass' : 'canvas');
  atlasTarget(); homeLink();
}
/* THE ATLAS LINK OPENS IN THIS TAB WHEN THE TREE IS KEPT (so Back, and the Atlas's own Canvas button, bring it straight back), and in a new tab when it is not (the invented family, "Keep the last
   files" off, or a file too big to keep), so the open tree is never lost by leaving. */
/* the pill that takes the visitor back to the archive they came from: only when an archive opened the canvas; its colour is the archive's own */
function homeLink() {
  const h = document.getElementById('swHome'); if (!h) return;
  const a = window.RR && window.RR.archive;
  if (!a || !ARCH[a.key]) { h.hidden = true; return; }
  h.hidden = false; h.href = 'https://' + ARCH[a.key].host + '/'; h.style.setProperty('--c', ARCH[a.key].color);
  document.getElementById('swHomeL').textContent = ARCH[a.key].name; h.title = 'Back to the ' + ARCH[a.key].name + ' archive'; h.setAttribute('aria-label', 'Back to the ' + ARCH[a.key].name + ' archive');
}
async function atlasTarget() {
  const a = document.querySelector('#sw [data-v="atlas"]'); if (!a) return;
  let kept = false; try { kept = !example && rememberOn() && (!!(window.RR && window.RR.archive) || (!!curName && (await recentList()).some(r => r.name === curName))); } catch (e) { /* not kept */ }
  if (kept) { a.removeAttribute('target'); a.removeAttribute('rel'); a.title = 'Record Atlas. Your tree is kept in this browser: the Atlas has a Canvas button that brings it straight back'; }
  else { a.target = '_blank'; a.rel = 'noopener'; a.title = 'Record Atlas, in a new tab so your tree stays open here (Alt-click to leave this page instead)'; }
}

{ const mo = new MutationObserver(swSync); for (const id of ['#start', '#yf', '#sg', '#fx', '#cp']) { const n = $(id); if (n) mo.observe(n, { attributes: true, attributeFilter: ['hidden'] }); } }

{
  /* from an archive: its icon sends ?archive=<key>; failing that, the page the visitor came from (some browsers send only its origin, which is enough) */
  let want = new URLSearchParams(location.search).get('archive');
  if (!ARCH[want]) { want = null; try { const h = new URL(document.referrer).hostname; want = Object.keys(ARCH).find(k => ARCH[k].host === h) || null; } catch (e) { /* no referrer */ } }
  const asked = new URLSearchParams(location.search).get('url');
  const sharedCode = (location.hash.match(/^#view=([A-Za-z0-9_-]{3,400000})$/) || [])[1];
  if (sharedCode) {
    /* a shared view: its fragment never reached a server. Read it, take it out of the address bar, and ask for the tree it was made from */
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    W.shareDecode(sharedCode).then(sv => {
      if (!sv) { showStart(); return linkMsg('That shared link could not be read. It may be cut short: ask for it again.', true); }
      pend = { tk: sv.tk, w: sv.w, name: sv.name, shared: true };
      if (sv.src.t === 'archive') return openArchive(sv.src.ref);
      showStart();
      if (sv.src.t === 'link') {
        $('#stUrl').value = sv.src.ref; const p = parseFileLink(sv.src.ref);
        linkMsg('A shared view, \u201c' + sv.name + '\u201d, is waiting. It was made from the tree at ' + (p.ok ? p.host : 'a link') + '. Nothing has been fetched: press Open link to see it.', !p.ok);
        $('#stGo').focus();
      } else linkMsg('A shared view, \u201c' + sv.name + '\u201d, was made on a file called ' + sv.src.ref + ' (' + (sv.src.people || 0).toLocaleString('en') + ' people). Choose that same file to see it. It is matched by name, size and number of people.');
    });
  } else if (asked) {
    showStart(); const box = $('#stUrl'); box.value = asked.slice(0, 2000); const p = parseFileLink(box.value);
    linkMsg(p.ok ? 'This page was opened with a link to a file on ' + p.host + '. Nothing has been fetched yet: press Open link if you want it.' : p.error, !p.ok);
    $('#stGo').focus();
  } else if (new URLSearchParams(location.search).get('handoff')) {
    /* A GEDCOM CHOSEN ON THE HOME PAGE'S «+» (handoff.js): it was put in this browser's own storage for this one hop, is taken out and deleted here, and opens straight on the Plan tab. The parameter is dropped so a reload
       does not look for it again. «Keep the last files» still decides whether the file is kept afterwards (start() saves it only then). */
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    (async () => {
      const h = await takeHandoff();
      if (!h) { await showStart(); say('The file you chose on the home page did not arrive. Choose it here instead.', true); return; }
      example = false; recentSave(h.name, h.bytes.slice(0)); start(h.bytes, h.name, undefined, undefined, 'plan');
    })();
  } else if (new URLSearchParams(location.search).get('resume')) {
    /* THE WAY BACK FROM THE ATLAS (and the Atlas's own Canvas and Compass buttons): the tree you were last on is kept in this browser (the same tcRecent), so a hop from another page
       opens it again, on the canvas or, with to=compass, on Compass, or, with to=fix, on its Fix list. Nothing is kept when "Keep the last files" is off, and then this says so and shows the front page. */
    const to = ['compass', 'orbit', 'fix'].includes(new URLSearchParams(location.search).get('to')) ? new URLSearchParams(location.search).get('to') : null;   // fix: My research's one line about saved tree fixes
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    (async () => {
      const kept = rememberOn() ? await recentList() : [];
      let la = null; try { la = rememberOn() ? JSON.parse(localStorage.getItem('tcLastArchive') || 'null') : null; } catch (e) { /* none */ }
      if (la && ARCH[la.key] && (!kept[0] || la.when > kept[0].when)) { openArchive(la.key, to === 'compass' || to === 'orbit' ? to : null); return; }   // the archive was the last tree: the way back from the Atlas
      if (kept[0]) openKept(kept[0], to); else { await showStart(); say('No tree is kept in this browser yet. Choose your file, or try the invented family.'); } })();
  } else if (['compass', 'orbit'].includes(new URLSearchParams(location.search).get('demo'))) {
    const demo = new URLSearchParams(location.search).get('demo');
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    example = true; start(new TextEncoder().encode(makeSample()).buffer, undefined, undefined, undefined, demo);
  } else if (want) {
    /* an archive's own Orbit or Compass link: ?archive=<key>&to=orbit opens that archive's tree straight there (only these two words are read; the parameter is dropped so a reload does not reopen it) */
    const qto = new URLSearchParams(location.search).get('to'), to = qto === 'orbit' || qto === 'compass' ? qto : null;
    if (qto) { try { const u = new URL(location.href); u.searchParams.delete('to'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* ignore */ } }
    openArchive(want, to);
  } else showStart();
}
