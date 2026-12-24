/* A step of the surname panel that has a provider with a `searchLink` opens THAT source's search for the typed surname, and says so.

   David: «direct record links for the main sources». The panel's three steps used to send a visitor to a source's front page (the NARA step went
   to the catalogue's front page) even where data/providers.json already held a URL template that takes a surname (`searchLink`, PR 548). Now:
   - a step whose provider has a searchLink opens the template filled with the typed SURNAME only (never a given name, a year or a person), encoded;
   - its label says what it opens: «Search <source> for <surname>»;
   - a step whose provider has none is unchanged: «Open <source>», the source's own address, no pretence of a search.
   The builders are cut out of RecordMap.astro and run for real, against invented providers and against every real row that carries a searchLink. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "../src/components/RecordMap.astro"), "utf8");
const REAL = JSON.parse(fs.readFileSync(path.join(here, "../../data/providers.json"), "utf8")).providers;

function fn(name) {
  const i = src.indexOf(`  function ${name}(`);
  assert.ok(i > -1, `${name} is in RecordMap.astro`);
  return src.slice(i, src.indexOf("\n  }\n", i) + 5);
}
function vr(name) {
  const i = src.indexOf(`  var ${name} = `);
  assert.ok(i > -1, `${name} is in RecordMap.astro`);
  return src.slice(i, src.indexOf(";\n", i) + 2);
}

const CNAME = { US: "United States of America", GB: "United Kingdom", AU: "Australia", PL: "Poland" };
const providers = [
  // searched by name, template with a given-name hole in front of the surname
  { id: "usindex", name: "US Name Index", url: "https://index.example.us/", kind: "index", access: "free", countries: ["US"],
    searchLink: "https://index.example.us/find?q={given}%20{surname}&page=1", searchKind: "name-index" },
  // the surname-only syntax with an underscore for the missing given name
  { id: "usnat", name: "US National Catalogue", url: "https://nat.example.us/", kind: "national-archive", access: "free", countries: ["US"],
    searchLink: "https://nat.example.us/search?name={given}_{surname}", searchKind: "catalogue" },
  // a provider with no searchLink at all
  { id: "uspaper", name: "US County Paper Office", url: "https://paper.example.us/", kind: "regional-archive", access: "onsite", countries: ["US"] },
  { id: "plgene", name: "Polish Name Index", url: "https://gene.example.pl/", kind: "index", access: "free", countries: ["PL"],
    searchLink: "https://gene.example.pl/index.php?op=se&search_lastname={surname}", searchKind: "name-index" },
  { id: "plnone", name: "Polish Parish Books", url: "https://books.example.pl/", kind: "aggregator", access: "free", countries: ["PL"] },
  { id: "aucat", name: "AU Library Catalogue", url: "https://lib.example.au/", kind: "index", access: "free", countries: ["AU"],
    searchLink: "https://lib.example.au/discovery/search?query=any,contains,{given}%20{surname}&year={year}&vid=X", searchKind: "catalogue" },
];
const markers = [{ _p: { i: "p1", n: "Eastport", cc: "US", v: 120 } }];
const ctx = {
  CNAME, markers, BASE: "/", provs: { providers }, RANK: ["free", "account", "index", "onsite", "catalogue"], provKm: () => null,
  T: (x) => x, esc: (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
  fold: (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(),
  nfl: (n) => n.toLocaleString(),
};
vm.createContext(ctx);
vm.runInContext(
  ["PLAN_IDX", "PLAN_KIND", "PLAN_SEARCH", "ACC_PLAIN", "THE_CC"].map(vr).join("\n") +
    ["natProviders", "wwProviders", "familyTreeSites", "planSteps", "planSearchUrl", "nameSlug", "theCC", "booksFor", "nameSteps"].map(fn).join("\n"),
  ctx
);
const run = (code) => vm.runInContext(code, ctx);
const stepsFor = (cc, nm) => { ctx.cc = cc; ctx.nm = nm; return run("nameSteps(cc, nm, null)"); };
const urlFor = (p, nm) => { ctx.p = p; ctx.nm = nm; return run("planSearchUrl(p, nm)"); };

test("a provider with a searchLink gets its search for the typed surname, encoded, and nothing else", () => {
  for (const nm of ["Zelvanic", "Đurić", "O'Rourke Vane", "Müller & Sohn"]) {
    const enc = encodeURIComponent(nm);
    const a = urlFor(providers[0], nm), b = urlFor(providers[1], nm), c = urlFor(providers[3], nm);
    assert.equal(a, `https://index.example.us/find?q=${enc}&page=1`, `a given-name hole in front of the surname leaves just the surname: ${nm}`);
    assert.equal(b, `https://nat.example.us/search?name=_${enc}`, `the underscore syntax for a missing given name is kept: ${nm}`);
    assert.equal(c, `https://gene.example.pl/index.php?op=se&search_lastname=${enc}`, nm);
    for (const u of [a, b, c]) assert.doesNotMatch(u, /[{}]|%7B|undefined|null/, `no placeholder left in ${u}`);
  }
});

test("a given name and a year are never put in: their holes are emptied", () => {
  const u = urlFor(providers[5], "Zelvanic");
  assert.equal(u, "https://lib.example.au/discovery/search?query=any,contains,Zelvanic&year=&vid=X");
});

test("the step that opens such a provider says what it opens and links to the search", () => {
  const us = stepsFor("US", "Zelvanic");
  const first = us[0];
  assert.match(first.href, /^https:\/\/(index\.example\.us\/find\?q=Zelvanic|nat\.example\.us\/search\?name=_Zelvanic)/);
  assert.equal(first.ext, true);
  assert.match(first.title, /^Search .+ for Zelvanic$/, `the label names the source and the surname: ${first.title}`);
  assert.doesNotMatch(first.title, /^Open /);
  // and the Atlas's own page for the source still sits beside it
  assert.match(first.about, /^\/archive\/(usindex|usnat)\/$/);
});

test("every step whose provider has a searchLink carries the typed surname in its address; a step without one is unchanged", () => {
  const withLink = new Set(providers.filter((p) => p.searchLink).map((p) => p.id));
  const seenSearch = [], seenPlain = [];
  for (const cc of ["US", "PL", "AU"]) {
    for (const nm of ["Zelvanic", "Đurić"]) {
      for (const s of stepsFor(cc, nm)) {
        const id = (s.about.match(/^\/archive\/([^/]+)\/$/) || [])[1];
        if (!id) continue; // this atlas's own steps (books, the name's own page) are not a provider
        if (withLink.has(id)) {
          seenSearch.push(id);
          assert.ok(s.href.includes(encodeURIComponent(nm)), `${cc} ${nm} ${id}: ${s.href}`);
          assert.match(s.title, new RegExp("^Search .+ for " + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), s.title);
        } else {
          seenPlain.push(id);
          const p = providers.find((x) => x.id === id);
          assert.equal(s.href, p.url, `${id}: no searchLink, so today's link and no pretence`);
          assert.match(s.title, /^Open /, s.title);
          assert.ok(!s.href.includes(encodeURIComponent(nm)), `${id}: a front page does not carry the name`);
        }
      }
    }
  }
  assert.ok(seenSearch.length >= 3, `steps with a searchLink were met: ${seenSearch}`);
  assert.ok(seenPlain.length >= 1, `steps without one were met: ${seenPlain}`);
});

test("a provider with neither searchLink nor deepLink returns no search address", () => {
  assert.equal(urlFor(providers[2], "Zelvanic"), "");
  assert.equal(urlFor(providers[4], "Zelvanic"), "");
  assert.equal(urlFor(providers[0], ""), "", "no name, no search");
});

test("every real row with a searchLink, given a surname, yields a search on its own host that holds the surname and no given name", () => {
  const rows = REAL.filter((p) => p.searchLink);
  assert.ok(rows.length >= 17, `${rows.length} real rows carry a searchLink`);
  for (const p of rows) {
    for (const nm of ["Zelvanic", "Đurić"]) {
      const u = urlFor(p, nm);
      assert.ok(u, `${p.id}: a link`);
      assert.ok(u.includes(encodeURIComponent(nm)), `${p.id}: the surname is in ${u}`);
      assert.doesNotMatch(u, /[{}]|%7B|undefined|null/, `${p.id}: ${u}`);
      assert.doesNotMatch(u, /[?&=,#/](?:\+|%20)[A-Za-z%]/, `${p.id}: no dangling separator in front of the surname: ${u}`);
      const own = new URL(p.url).hostname.replace(/^www\./, ""), h = new URL(u).hostname;
      assert.ok(h === own || h.endsWith("." + own) || h.replace(/^www\./, "") === own, `${p.id}: ${h} is not ${own}`);
    }
  }
});

test("the label and the link are built from the provider's own fields, not from a list in the panel", () => {
  const f = fn("planSearchUrl") + fn("nameSteps");
  assert.match(f, /\.searchLink/);
  assert.doesNotMatch(f, /nara|geni|ancestry|gedbas|awm\b/i, "no source is named in the code: the data says which have a search");
});
