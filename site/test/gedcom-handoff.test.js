/* A GEDCOM chosen on the home page's «+» opens in the Tree Canvas on its Plan tab (the owner, 28 Dec 2026: «select a gedcom and directly run the plan generator»). The file stays in this browser:
   it is kept for the one hop in a database of its own, taken out and deleted on arrival. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isGedcomName, splitFiles, putHandoff, takeHandoff } from "../public/roots/js/handoff.js";

/* the smallest indexedDB that holds what handoff.js asks of it */
function fakeIdb() {
  const stores = {}; let made = false;
  const reqOf = (fn) => { const r = {}; queueMicrotask(() => { try { r.result = fn(); r.onsuccess && r.onsuccess(); } catch (e) { r.error = e; r.onerror && r.onerror(); } }); return r; };
  return { open() { const r = {}; queueMicrotask(() => { r.result = {
      createObjectStore(n) { stores[n] = new Map(); },
      close() {},
      transaction(n) { const tx = { objectStore() { return { put(v, k) { stores[n].set(k, v); return reqOf(() => k); }, get(k) { return reqOf(() => stores[n].get(k)); }, delete(k) { stores[n].delete(k); return reqOf(() => undefined); } }; } }; queueMicrotask(() => queueMicrotask(() => queueMicrotask(() => tx.oncomplete && tx.oncomplete()))); return tx; } };
      if (!made) { made = true; r.onupgradeneeded && r.onupgradeneeded(); }
      r.onsuccess && r.onsuccess(); }); return r; } };
}

test("a GEDCOM is told by its name: .ged or .gedcom, any case, and nothing else", () => {
  for (const n of ["tree.ged", "Family Tree.GED", "x.gedcom", " y.Gedcom "]) assert.equal(isGedcomName(n), true, n);
  for (const n of ["photo.jpg", "tree.ged.jpg", "gedcom.txt", "", null, undefined, "ged"]) assert.equal(isGedcomName(n), false, String(n));
});

test("a chosen list is split: the first GEDCOM goes to the canvas, the pictures stay with the story", () => {
  const a = { name: "a.jpg" }, g1 = { name: "t.ged" }, g2 = { name: "u.gedcom" }, b = { name: "b.png" };
  const s = splitFiles([a, g1, b, g2]);
  assert.equal(s.ged, g1);
  assert.deepEqual(s.rest, [a, b], "a second GEDCOM is not a picture either: it is left out, not given to the story box");
  assert.equal(splitFiles([a, b]).ged, null);
  assert.equal(splitFiles(null).ged, null);
});

test("the file is put in, taken out once, and is gone after: a reload opens nothing twice", async () => {
  const idb = fakeIdb(), bytes = new TextEncoder().encode("0 HEAD\n0 TRLR\n").buffer;
  await putHandoff("tree.ged", bytes, idb);
  const got = await takeHandoff(idb);
  assert.equal(got.name, "tree.ged"); assert.equal(got.bytes.byteLength, bytes.byteLength);
  assert.equal(await takeHandoff(idb), null, "the second look finds nothing");
});

test("a record more than an hour old is not trusted, and no storage at all is a plain nothing", async () => {
  const idb = fakeIdb();
  await putHandoff("old.ged", new ArrayBuffer(4), idb);
  assert.equal(await takeHandoff(idb, Date.now() + 2 * 3600e3), null);
  assert.equal(await takeHandoff(null), null);
});

test("the pages are wired: «+» takes .ged and .gedcom and hops to the Plan tab; the canvas takes the file out and opens it on Plan", () => {
  const us = fs.readFileSync(new URL("../public/js/unified-search.js", import.meta.url), "utf8"), app = fs.readFileSync(new URL("../public/tree-canvas/app.js", import.meta.url), "utf8");
  assert.match(us, /file\.accept = "image\/jpeg,image\/png,image\/webp,\.ged,\.gedcom"/);
  assert.match(us, /\/tree-canvas\/\?handoff=1&to=plan/);
  assert.match(us, /import\("\/roots\/js\/handoff\.js"\)/);
  assert.match(app, /import \{ takeHandoff \} from '\/roots\/js\/handoff\.js'/);
  assert.match(app, /get\('handoff'\)/);
  assert.match(app, /start\(h\.bytes, h\.name, undefined, undefined, 'plan'\)/);
  assert.match(app, /history\.replaceState\(null, '', location\.pathname\)/);
});
