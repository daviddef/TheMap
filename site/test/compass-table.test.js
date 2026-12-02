/* The Compass "Table" tab is the text alternative to the map. It threw on every tree ("Cannot read properties of undefined (reading 'firstChild')")
   because the header row was attached with `tb.append(h('thead')).firstChild.append(hd)`: Element.append returns nothing. Found on the live site on
   2 Dec 2026 with an invented family; the line dates from 29 Nov 2026. This runs the REAL tablePanel from compass-view.js against a tiny stand-in for the
   DOM (no browser here), whose append, like the browser's, returns undefined. Invented people only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "../public/tree-canvas/compass-view.js"), "utf8");
const start = src.indexOf("function tablePanel(B) {"), end = src.indexOf("function movePanel(B) {");
assert.ok(start > 0 && end > start, "tablePanel is still where this test looks for it");
const body = src.slice(start, end);

class El {
  constructor(tag, cls, txt) { this.tag = tag; this.cls = cls || ""; this.text = txt == null ? "" : String(txt); this.children = []; }
  append(...kids) { this.children.push(...kids); }        // returns undefined, like the DOM's
  find(tag) { return this.children.find(c => c.tag === tag); }
}
const h = (tag, cls, txt) => new El(tag, cls, txt);
const btn = (cls, txt) => new El("button", cls, txt);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function run(places) {
  const by = new Map(places.map(p => [p.key, { key: p.key, n: p.n, born: p.born, died: p.died, est: p.est }]));
  const st = { idx: { places: new Map(places.map(p => [p.key, { name: p.name }])) }, year: 1909, win: 10, more: {}, filter: null, ctx: null, colour: null };
  const M = { peopleAt: () => ({ total: places.reduce((a, p) => a + p.n, 0), by, est: 0 }), movesIn: () => [] };
  const make = new Function("h", "btn", "plural", "st", "M", "selectPlace", "renderBody", `${body}; return tablePanel;`);
  const B = new El("div");
  make(h, btn, plural, st, M, () => {}, () => {})(B);
  return B;
}

test("the Table tab builds: a header row inside a thead, then the body, then a row per place", () => {
  const B = run([{ key: "a", name: "Senj", n: 2, born: 0, died: 1, est: 1 }, { key: "b", name: "Pazin", n: 1, born: 1, died: 0, est: 0 }]);
  const tb = B.find("table"), thead = tb.find("thead"), tbody = tb.find("tbody");
  assert.ok(thead && tbody, "table has a thead and a tbody");
  assert.ok(tb.children.indexOf(thead) < tb.children.indexOf(tbody), "thead comes before tbody");
  assert.deepEqual(thead.find("tr").children.map(c => c.text), ["Place", "People", "Born", "Died", "Estimated"]);
  assert.equal(tbody.children.length, 2);
});

test("the Table tab builds with no places at all", () => {
  const tb = run([]).find("table");
  assert.ok(tb.find("thead").find("tr"));
  assert.equal(tb.find("tbody").children.length, 0);
});
