/* handoff.js — carry a GEDCOM chosen on the home page's «+» to the Tree Canvas, which opens it straight on its Plan tab (28 Dec 2026).
 *
 * The file never leaves the visitor's browser: it is written to this browser's own storage (IndexedDB, a database of its own, one record), the page changes to /tree-canvas/, and the canvas takes the record out
 * and deletes it at once. It is not the «last files» list: that list is the visitor's choice (Keep the last files), and a hop from another page must not switch it on.
 * Pure apart from the indexedDB it is given, so node can test the parts that are not storage. */
export const GED_NAME = /\.(?:ged|gedcom)$/i;
export const isGedcomName = (name) => GED_NAME.test(String(name || '').trim());
/* a chosen list of files: the first GEDCOM, and the rest (pictures and documents, which stay with the story box) */
export function splitFiles(files) {
  const all = [].slice.call(files || []), ged = all.filter((f) => isGedcomName(f && f.name));
  return { ged: ged[0] || null, rest: all.filter((f) => ged.indexOf(f) < 0) };
}
const DB = 'raHandoff', STORE = 'f', KEY = 'gedcom';
const open = (idb) => new Promise((ok, no) => {
  if (!idb) return no(new Error('This browser has no storage for it.'));
  const r = idb.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finish = (tx) => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); });
export async function putHandoff(name, bytes, idb = globalThis.indexedDB) {
  const db = await open(idb);
  try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put({ name: String(name), bytes, when: Date.now() }, KEY); await finish(tx); } finally { db.close(); }
}
/* take it out: read and delete in one go, so a reload does not open the same file twice; a record more than an hour old is not trusted */
export async function takeHandoff(idb = globalThis.indexedDB, now = Date.now()) {
  let db; try { db = await open(idb); } catch (e) { return null; }
  try {
    const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE), rec = await req(st.get(KEY)); st.delete(KEY); await finish(tx);
    return rec && rec.bytes && now - (rec.when || 0) < 3600e3 ? { name: rec.name, bytes: rec.bytes } : null;
  } catch (e) { return null; } finally { db.close(); }
}
