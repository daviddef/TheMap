/* A phone showed a broken-image mark where the picture the home page handed over should have been: iPhone Safari gives back a blob that is a window on a file
   it keeps, and the story page deleted the record straight after taking it out. The picture is now copied into memory when it is read, and a tap shows it large. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = () => { const m = { exports: {} }; new Function("module", src("story-pics.js"))(m); return m.exports; };

test("own() copies the bytes out of a blob and keeps its type", async () => {
  globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onload(); }); } };
  try {
    const P = load(), b = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" });
    const c = await P.own(b);
    assert.notEqual(c, b, "a new blob, not the one the store handed out");
    assert.equal(c.type, "image/jpeg");
    assert.deepEqual([...new Uint8Array(await c.arrayBuffer())], [1, 2, 3, 4]);
    assert.equal(await P.own(null), null);
  } finally { delete globalThis.FileReader; }
});

test("what comes out of the store is a copy, and both pages show a picture large on a tap", () => {
  assert.match(src("story-pics.js"), /get: function \(key\)[^\n]*own\(b\)/, "get() hands out an in-memory copy");
  for (const f of ["story-page.js", "story-drawer.js"]) {
    const s = src(f);
    assert.match(s, /raStoryPics\.view\(x\.url/, f + ": the thumbnail opens the big view");
    assert.match(s, /im\.setAttribute\("role", "button"\)/, f + ": and is a control, reachable from the keyboard");
  }
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(src("story-pics.js")), "the viewer is built from text and one image");
});
