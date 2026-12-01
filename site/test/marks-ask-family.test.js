/* MARKS GO UNDER A FAMILY YOU ARE READING. A reader ticked a dozen families to read together while the pencil, the family marks go under, still sat on one
 * that was not among them, left there by an earlier visit, so every mark was filed under a family they were not looking at. The pencil now follows the
 * ticks, and with no pencil a mark asks, with the families being read first. Family names here are invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { fakeDom, fakeStore } from "./fakedom.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");
const KEY = "ra-progress-v1", SCOPE = "ra-synopsis-scope";

class Ev { constructor(type, init) { this.type = type; this.detail = init && init.detail; } }

function kit(stored, scope) {
  const store = { [KEY]: JSON.stringify(stored) };
  if (scope) store[SCOPE] = JSON.stringify(scope);
  const events = [], window = {};
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const document = { dispatchEvent: (e) => events.push(e), addEventListener() {}, readyState: "complete", documentElement: { getAttribute: () => "/" } };
  new Function("window", "localStorage", "document", "CustomEvent", "fetch", read("public/js/progress-kit.js"))(window, localStorage, document, Ev, () => new Promise(() => {}));
  return { P: window.raProgress, events, store };
}
const L = (n) => ({ name: n, where: "", made: "2026-01-01" });
const base = { v: 2, noDefault: 1, active: "zorva", marks: {}, lines: { aldrin: L("Aldrin"), brask: L("Brask"), corvet: L("Corvet"), zorva: L("Zorva") } };

test("the families being read are known to the kit, and none ticked means none", () => {
  assert.deepEqual(kit(base).P.reading(), []);
  assert.deepEqual(kit(base, { all: false, slugs: ["aldrin", "gone"] }).P.reading(), ["aldrin"], "a family that no longer exists is not listed");
  assert.deepEqual(kit(base, { all: true, slugs: [] }).P.reading().sort(), ["aldrin", "brask", "corvet", "zorva"]);
});

test("a family can be let go as the one marks go under, and nothing is deleted", () => {
  const { P } = kit({ ...base, marks: { "source:x": { by: { zorva: { state: "found" } } } } });
  assert.equal(P.active(), "zorva");
  P.clearActive();
  assert.equal(P.active(), "");
  assert.equal(P.lines().length, 4);
  assert.equal(P.raw("source:x").by.zorva.state, "found");
});

test("which families already have work on a book", () => {
  const { P } = kit({ ...base, marks: { "volume:AB": { by: { brask: { state: "found" }, corvet: { done: [[1, 4]] }, aldrin: {} } } } });
  assert.deepEqual(P.workedBy("volume:AB").sort(), ["brask", "corvet"]);
  assert.deepEqual(P.workedBy("volume:none"), []);
});

test("a mark with no family asks, and says which book it was for", () => {
  const { P, events } = kit({ ...base, active: "" });
  assert.equal(P.setState("volume:AB", "found"), null);
  const ask = events.filter((e) => e.type === "ra-need-family");
  assert.equal(ask.length, 1);
  assert.equal(ask[0].detail.id, "volume:AB");
});

/* ---- the header picker ---- */
function picker(active, scope, worked, allMarks) {
  const doc = fakeDom(), bar = doc.add("div", "bar"), sel = doc.createElement("select"); bar.append(sel);
  bar.offsetParent = {};
  const count = doc.createElement("span"); count.className = "ra-lines-n"; bar.append(count);
  const names = ["Aldrin", "Brask", "Corvet", "Zorva"];
  let current = active;
  const store = fakeStore(); if (scope) store.setItem(SCOPE, JSON.stringify(scope));
  const reading = () => { const x = JSON.parse(store.getItem(SCOPE) || "null"); return !x ? [] : x.all ? names.map((n) => n.toLowerCase()) : x.slugs || []; };
  const marks = { aldrin: 1, brask: 2, corvet: 3, zorva: 4 };
  const P = {
    lines: () => names.map((n) => ({ slug: n.toLowerCase(), name: n, where: "", marks: marks[n.toLowerCase()], active: current === n.toLowerCase(), archives: [], session: false })),
    active: () => current, setActive: (s) => { current = s; }, clearActive: () => { current = ""; }, reading, workedBy: () => worked || [],
  };
  if (allMarks) P.all = () => allMarks;
  doc.readyState = "complete";
  const window = { raProgress: P, __raLineUid: "bar", innerHeight: 600, addEventListener() {} };
  const events = [];
  const origDispatch = doc.dispatchEvent;
  doc.dispatchEvent = (e) => { events.push(e.type); return origDispatch(e); };
  vm.runInNewContext(read("public/js/line-switcher.js"), { window, document: doc, localStorage: store, CustomEvent: Ev, setTimeout: () => 0 });
  return { doc, bar, store, events, current: () => current, say: bar.querySelector(".ra-lines-n"), pop: bar.querySelector("div.ra-cb-pop"), list: bar.querySelector("ul.ra-cb-list") };
}

test("ticking families that do not include the one marks go under lets that one go", () => {
  const t = picker("zorva", { all: false, slugs: [] });
  t.bar.querySelector("button.ra-cb-btn").fire("click");
  const boxes = t.list.querySelectorAll("input.ra-cb-tog");
  boxes.filter((b) => b.getAttribute("data-slug") === "aldrin")[0].fire("mousedown");
  assert.equal(t.current(), "", "the pencil is not left on a family that is not being read");
});

test("ticking a set that includes it changes nothing", () => {
  const t = picker("aldrin", { all: false, slugs: [] });
  t.bar.querySelector("button.ra-cb-btn").fire("click");
  const boxes = t.list.querySelectorAll("input.ra-cb-tog");
  boxes.filter((b) => b.getAttribute("data-slug") === "aldrin")[0].fire("mousedown");
  boxes.filter((b) => b.getAttribute("data-slug") === "brask")[0].fire("mousedown");
  assert.equal(t.current(), "aldrin");
});

test("a state left by an earlier visit is put right when the page opens", () => {
  const t = picker("zorva", { all: false, slugs: ["aldrin", "brask"] });
  assert.equal(t.current(), "");
});

test("nothing ticked keeps the family you are on", () => {
  assert.equal(picker("zorva", { all: false, slugs: [] }).current(), "zorva");
  assert.equal(picker("zorva", null).current(), "zorva");
});

test("the count is of everything being read", () => {
  const t = picker("", { all: false, slugs: ["aldrin", "corvet"] });
  assert.equal(t.say.textContent, "4 marks in 2 families");
  assert.equal(picker("aldrin", { all: false, slugs: [] }).say.textContent, "1 mark");
});

test("a book two of the families worked on counts once", () => {
  const all = { "volume:AB": { by: { aldrin: { state: "found" }, corvet: { done: [[1, 3]] } } }, "volume:CD": { by: { corvet: { note: "x" }, zorva: { state: "found" } } } };
  assert.equal(picker("", { all: false, slugs: ["aldrin", "corvet"] }, [], all).say.textContent, "2 marks in 2 families");
});

test("asked which family a mark is for, the families being read come first, then the ones that have worked on the book, then the rest", () => {
  const t = picker("", { all: false, slugs: ["brask", "corvet"] }, ["corvet", "zorva"]);
  t.doc.dispatchEvent(new Ev("ra-need-family", { detail: { id: "volume:AB" } }));
  const names = t.list.querySelectorAll("li.ra-cb-opt").map((li) => li.querySelector("b").textContent);
  assert.deepEqual(names, ["Corvet", "Brask", "Zorva", "Aldrin"], "read and worked on, read, worked on, others");
  const heads = t.list.querySelectorAll("li.ra-cb-grp").map((li) => li.textContent);
  assert.deepEqual(heads, ["The families you are reading", "Other families"]);
});

test("answering keeps what is being read, and a family from outside it joins the set", () => {
  const t = picker("", { all: false, slugs: ["brask", "corvet"] });
  t.doc.dispatchEvent(new Ev("ra-need-family", { detail: { id: "volume:AB" } }));
  const opts = t.list.querySelectorAll("li.ra-cb-opt");
  const pick = (n) => opts.filter((li) => li.querySelector("b").textContent === n)[0];
  pick("Brask").fire("mousedown");
  assert.equal(t.current(), "brask");
  assert.deepEqual(JSON.parse(t.store.getItem(SCOPE)).slugs.sort(), ["brask", "corvet"]);
  t.doc.dispatchEvent(new Ev("ra-need-family", { detail: { id: "volume:CD" } }));
  t.list.querySelectorAll("li.ra-cb-opt").filter((li) => li.querySelector("b").textContent === "Aldrin")[0].fire("mousedown");
  assert.equal(t.current(), "aldrin");
  assert.deepEqual(JSON.parse(t.store.getItem(SCOPE)).slugs.sort(), ["aldrin", "brask", "corvet"], "the pencil is never on a family that is not read");
});

test("the form on a book asks the same way: the families being read first, under a heading", () => {
  const src = read("public/js/volume-marks.js");
  assert.match(src, /P\.reading \? P\.reading\(\) : \[\]/);
  assert.match(src, /optgroup label="' \+ \(rd\.length \? "The families you are reading"/);
  assert.match(src, /<optgroup label="Other families">/);
});

/* ---- the importer: a given name is not a family ---- */
test("the importer does not file a given name as a family, and tells a browser that holds one where it went", () => {
  const src = fs.readFileSync(path.join(here, "../../scripts/import-research-sessions.py"), "utf8");
  assert.match(src, /GIVEN_NAMES_NOT_FAMILIES = \{"defranceschi": \{"maria", "francisca"\}\}/);
  assert.match(src, /skip = GIVEN_NAMES_NOT_FAMILIES\.get\(squash\(arch\), set\(\)\)/);
  assert.match(src, /doc\["alias"\] = alias/);
});
