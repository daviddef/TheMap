/* THE HEADER BOX'S LOADING CHAIN (public/js/sources-pop.js), run as it is on a bare page. A word that arrives all at once, pasted or typed quickly, must
   still fetch the files of places and names: they depend on shards.json, which is itself still on its way when the word lands. Live, such a search said
   «Nothing matches» for every smaller place and every surname, until another letter was typed. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");

const files = {
  "search-atlas.json": { flags: [], countries: [], hubs: [], eras: [] },
  "providers.json": { providers: [] },
  "index.json": { countries: { AU: "Australia" }, places: [] },
  "given-names.json": { rows: [] },
  "shards.json": { g: [], s: [] },
  "g/mad.json": [["Madeupton", 0, 0, "AU", [], ""]],
  "s/mad.json": [{ n: "Madeupson", countries: [{}] }],
};

/* just enough of a page for the box to build itself on: every element answers querySelector with a stand-in that keeps what is set on it */
function page(missing = []) {
  const made = new Map(), asked = [];
  function el(name) {
    const on = {}, kids = new Map();
    return {
      name, on, innerHTML: "", value: "", hidden: false, scrollTop: 0, href: "", style: {}, classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {}, getAttribute: () => null, appendChild() {}, insertBefore() {}, focus() {}, select() {}, contains: () => false,
      addEventListener(type, fn) { (on[type] ||= []).push(fn); },
      querySelector(q) { if (!kids.has(q)) { kids.set(q, el(q)); made.set(q, kids.get(q)); } return kids.get(q); },
      querySelectorAll: () => [],
    };
  }
  const nav = el("nav");
  let button = null;
  nav.querySelector = () => null;
  nav.appendChild = nav.insertBefore = (b) => { button = b; };
  const later = (fn) => setImmediate(fn);
  const ctx = vm.createContext({ console, encodeURIComponent, setTimeout: later, setImmediate });
  ctx.window = ctx;
  const document = {
    documentElement: el("html"), activeElement: null, currentScript: null, readyState: "complete",
    addEventListener() {},
    querySelector: (q) => (q === "header.site nav.topnav" ? nav : null),
    querySelectorAll: () => [],
    getElementById: () => null,
    createElement: (tag) => el(tag),
    body: Object.assign(el("body"), { appendChild() {} }),
    head: Object.assign(el("head"), {
      appendChild(s) { later(() => { vm.runInContext(read(s.src.split("/").pop()), ctx); s.onload(); }); },
    }),
  };
  ctx.document = document;
  ctx.location = { href: "" };
  ctx.fetch = (url) => {
    const f = Object.keys(files).find((k) => url.endsWith(k));
    asked.push(f || url);
    const ok = !!f && !missing.includes(f);
    return new Promise((done) => later(() => done({ ok, status: ok ? 200 : 404, json: async () => files[f] })));
  };
  vm.runInContext(read("sources-pop.js"), ctx);
  return { asked, made, button: () => button };
}
const settle = async () => { for (let i = 0; i < 60; i++) await new Promise((r) => setImmediate(r)); };
async function search(word, missing) {
  const p = page(missing);
  await settle();
  p.button().on.click[0]({ preventDefault() {} });
  await settle();
  const input = p.made.get(".sp-in");
  input.value = word;
  input.on.input[0]();
  await settle();
  return { ...p, shown: p.made.get(".sp-list").innerHTML };
}

test("a word that arrives all at once fetches its places and names, and shows them", async () => {
  const r = await search("madeup");
  assert.ok(r.asked.includes("g/mad.json") && r.asked.includes("s/mad.json"), r.asked.join(", "));
  assert.match(r.shown, /Madeupton/);
  assert.match(r.shown, /Madeupson/);
  assert.doesNotMatch(r.shown, /Loading|Nothing matches/);
});

test("a file of names that does not arrive is said to be missing, never «nothing matches»", async () => {
  const r = await search("madeup", ["s/mad.json"]);
  assert.match(r.shown, /Madeupton/);
  assert.match(r.shown, /Could not load names/);
  assert.doesNotMatch(r.shown, /Nothing matches/);
});
