/* THE HEADER SEARCH'S MATCHER (public/js/atlas-search.js). David typed a country and was shown sources alone: no flag, no country, no era, no hub. These
   hold the answers a country's name has to bring, on a small made-up atlas, so they do not move when the data does. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(path.join(here, "..", f), "utf8");
const A = (() => { const m = { exports: {} }; new Function("module", read("public/js/atlas-search.js"))(m); return m.exports; })();

const ix = A.prepare({
  flags: [["Croatia", "/flags/croatia-flags/", "<rect/>"], ["United States", "/flags/united-states-flags/", "<rect/>"], ["Bosnia", "/flags/bosnia-flags/", ""]],
  countries: [
    ["HR", "Croatia", 12, 40, 1, 0, [["port", "Port Made-Up", 9], ["hill", "Hilltown", 4]]],
    ["US", "United States of America", 5, 2, 1, 1, [["ford", "Ford", 2]]],
  ],
  hubs: [["Former Yugoslavia", "/flags/yugoslavia-hub/", "several countries", ["HR", "BA"]]],
  eras: [
    ["Republic of Croatia", [["1990 – present", 1990, 0]]],
    ["A breakaway state", [["1991 – 1995", 1991, 0]]],
    ["Kingdom of Hungary", [["1102 – 1918", 1102, 0]]],
    ["Wartime Croatia", [["1941 – 1945", 1941, 2]]],
  ],
});
const names = (rows) => rows.map((r) => r.n);

test("accents and the letters that do not decompose are ignored", () => {
  assert.equal(A.fold("  Đakovo  Žminj "), "dakovo zminj");
});

test("a country brings its flag, its pages, its hub and its busiest places", () => {
  const k = A.fold("croatia");
  const c = A.countries(ix, k, "/")[0];
  assert.equal(c.href, "/country/hr/");
  assert.equal(c.svg, "<rect/>");
  assert.deepEqual(c.links.map((l) => l[0]), ["Flags", "Sources"]);
  assert.deepEqual(names(A.flags(ix, k, "/")), ["Croatia"]);
  assert.deepEqual(names(A.hubs(ix, k, "/")), ["Former Yugoslavia"]);
  const p = A.places([], [], k, "/", { HR: "Croatia" }, A.countryPlaces(ix, k));
  assert.deepEqual(names(p), ["Port Made-Up", "Hilltown"]);
  assert.equal(p[0].href, "/?at=port");
});

test("a country's eras start with the state that is still there, and take in names that do not say the country", () => {
  assert.deepEqual(names(A.eras(ix, "croatia", "/")), ["Republic of Croatia", "A breakaway state", "Kingdom of Hungary", "Wartime Croatia"]);
});

test("a country is found by the name people type for it", () => {
  assert.deepEqual(names(A.countries(ix, "usa", "/")), ["United States of America"]);
  assert.deepEqual(names(A.flags(ix, "usa", "/")), ["United States"]);
});

test("a polity typed by name is found without naming a country", () => {
  assert.deepEqual(names(A.eras(ix, "hungary", "/")), ["Kingdom of Hungary"]);
  assert.deepEqual(A.countries(ix, "hungary", "/"), []);
});

test("places are listed once, whatever they were found in, and by another spelling too", () => {
  const top = [{ i: "port", n: "Port Made-Up", cc: "HR", v: 9, q: "porto inventato" }];
  const gaz = [["Port Made-Up", 0, 0, "HR", [], ""], ["Elsewhere", 0, 0, "HR", ["Porto Inventato"], "porto inventato"]];
  const p = A.places(top, gaz, "porto inv", "/", { HR: "Croatia" });
  assert.deepEqual(names(p), ["Port Made-Up", "Elsewhere"]);
  assert.match(p[1].meta, /also written Porto Inventato/);
});

test("a surname with a page goes to it, one without goes to the map; a given name is found by another language's form", () => {
  const rows = A.names([{ n: "Madeupić", pg: 1, countries: [{}, {}] }, { n: "Madeupson", countries: [{}] }],
    [{ canon: "Joseph", id: "joseph", forms: 3, langs: { italian: [{ form: "Giuseppe", status: "same" }, { form: "Giusepe", status: "slip" }] } }], "madeup", "/");
  assert.deepEqual(rows.map((r) => r.href), ["/surname/madeupic/", "/?q=Madeupson"]);
  const g = A.names([], [{ canon: "Joseph", id: "joseph", forms: 3, langs: { italian: [{ form: "Giuseppe", status: "same" }] } }], "giuseppe", "/");
  assert.equal(g[0].href, "/name/joseph/");
  assert.match(g[0].meta, /also written Giuseppe/);
  assert.deepEqual(A.names([], [{ canon: "Joseph", id: "joseph", forms: 1, langs: { italian: [{ form: "Jozefv", status: "slip" }] } }], "jozefv", "/"), []);
});

test("the header box offers every kind as a filter and loads nothing until it is opened", () => {
  const pop = read("public/js/sources-pop.js");
  for (const kind of ["all", "country", "place", "name", "flags", "era", "hub", "source"]) assert.ok(pop.includes(`["${kind}", `), kind);
  assert.match(pop, /atlas-search\.js/);
  /* each kind of row has its own colour: places and surnames looked alike */
  const css = read("public/styles.css");
  const colours = ["country", "place", "surname", "given", "flags", "era", "hub"].map((k) => css.match(new RegExp(`\\.sp-k-${k} \\{ --k: var\\((--sk-[a-z]+)\\)`))?.[1]);
  assert.equal(new Set(colours.filter(Boolean)).size, 7);
  assert.doesNotMatch(read("src/layouts/Base.astro"), /atlas-search\.js|search-atlas\.json/);
});
