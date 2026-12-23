/* A surname's panel leads with ONE answer, not a wall.

   David, on a search for a public surname with thirteen countries: a dense column (language chips, an origin line marked STRONG, country bars, «9 more countries»,
   «Where to read 35», «What to do, in order», thirteen chips, «Start here 30: try your name in each») beside a blank map. What a person needs is a sentence about
   the name, a chooser for where their family is from, three steps for that country that each name a place and open, and the rest folded after.
   The builders are cut out of RecordMap.astro and run for real against invented names and invented providers; the wiring is read from its source. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/components/RecordMap.astro"), "utf8");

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

const CNAME = { US: "United States of America", GB: "United Kingdom", IE: "Ireland", AU: "Australia", CA: "Canada", HR: "Croatia", RS: "Serbia", BA: "Bosnia and Herz.", IS: "Iceland", NZ: "New Zealand", ZA: "South Africa" };
const providers = [
  { id: "treeworld", name: "Treeworld", url: "https://treeworld.example/", kind: "aggregator", access: "account", countries: ["*"], family_tree: 1, deepLink: "https://treeworld.example/s?q={surname}" },
  { id: "us-index", name: "US Name Index", url: "https://index.example.us/", kind: "index", access: "free", countries: ["US"] },
  { id: "us-nat", name: "US National Archives", url: "https://nat.example.us/", kind: "national-archive", access: "free", countries: ["US"] },
  { id: "us-paper", name: "US County Paper Office", url: "http://paper.example.us/", kind: "regional-archive", access: "onsite", countries: ["US"] },
  { id: "ie-index", name: "Irish Name Index", url: "https://index.example.ie/", kind: "index", access: "free", countries: ["IE"] },
  { id: "hr-state", name: "State Archive of Zagor", url: "", kind: "national-archive", access: "catalogue", countries: ["HR"] },
  { id: "hr-matrike", name: "Matrike Search", url: "https://matrike.example.hr/", kind: "aggregator", access: "free", countries: ["HR", "RS"] },
];
const markers = [
  { _p: { i: "p1", n: "Eastport", cc: "US", v: 120 } }, { _p: { i: "p2", n: "Westvale", cc: "US", v: 90 } },
  { _p: { i: "p3", n: "Mounthill", cc: "US", v: 40 } }, { _p: { i: "p4", n: "Lowfield", cc: "US", v: 5 } },
  { _p: { i: "p5", n: "Zagor", cc: "HR", v: 12 } },
];
const ctx = {
  CNAME, markers, BASE: "/", provs: { providers }, RANK: ["free", "account", "index", "onsite", "catalogue"], provKm: () => null,
  T: (x) => x, esc: (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
  fold: (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(),
  nfl: (n) => n.toLocaleString(),
};
vm.createContext(ctx);
vm.runInContext(
  ["PLAN_IDX", "PLAN_KIND", "PLAN_SEARCH", "ACC_PLAIN", "THE_CC"].map(vr).join("\n") +
    ["natProviders", "wwProviders", "familyTreeSites", "planSteps", "planSearchUrl", "nameSlug", "nameUndated", "nameCountries", "theCC", "nameRank", "nameLead", "nameSentence", "booksFor", "nameSteps", "nameLine", "nameAnswer"].map(fn).join("\n"),
  ctx
);
const run = (code) => vm.runInContext(code, ctx);

// Invented records shaped like the surname shard's.
const many = {
  n: "Zelvanic", pg: 1, variants: [],
  or: { cc: "US", c: 3 }, ctx: { lang: ["Elvish"] }, wk: { langs: ["Elvish"], from: { Elvish: ["Old Elvish"] } },
  tl: { US: [1780, 1800, 1850, 1900], GB: [1840, 1890], IE: [1840], AU: [1950], CA: [1950, 1970], IN: [1920] },
  tla: {},
  countries: [{ cc: "US", how: "register", n: 5200 }, { cc: "DK", how: "register" }, { cc: "NZ", how: "archive" }, { cc: "ZA", how: "curated" }],
};
const rare = { n: "Qorvath", pg: 0, variants: [], tl: {}, tla: {}, countries: [{ cc: "IS", how: "archive" }] };
const diacritic = {
  n: "Đurić", pg: 1, variants: [], or: { cc: "RS", c: 2 }, ctx: { lang: ["Serbian"] }, wk: null,
  tl: { RS: [1900, 1950], HR: [1920], BA: [1930] }, tla: {}, countries: [],
};
const answer = (r) => { ctx.r = r; ctx.ccs = run("nameRank(r)"); return { ccs: [...ctx.ccs], html: run("nameAnswer(r, ccs, r.n)") }; };
const steps = (html, cc) => {
  const block = html.split('<div class="ra-ans-for"').find((b) => b.startsWith(` data-cc="${cc}"`)) || "";
  return [...block.matchAll(/<li class="ra-ans-st">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
};

test("the sentence comes first, then the one chooser, then the steps, and nothing else", () => {
  const { html } = answer(many);
  const s = html.indexOf('class="ra-ans-s"'), c = html.indexOf('class="ra-ans-chips"'), f = html.indexOf('class="ra-ans-for"');
  assert.ok(s > -1 && s < c && c < f, "sentence, chooser, steps");
  assert.match(html.slice(s, c), /Zelvanic<\/b> is an Elvish name, from Old Elvish\./);
  const lead = html.slice(s, c).replace(/<[^>]+>/g, "");
  assert.match(lead, /carry it most in the United States of America, Canada and the United Kingdom\./, "the three it is most recorded in, plainly");
  assert.match(lead, /recorded in 9 countries in all/, "and the count the heading, the chips and the fold share");
  assert.doesNotMatch(html, /<details/, "the answer holds no fold: the folds come after it");
});

test("a chip for every country, and the same count as the heading and the fold", () => {
  const { ccs, html } = answer(many);
  assert.equal(ccs.length, 9, "tl: US GB IE AU CA IN; undated: DK NZ ZA");
  assert.equal([...html.matchAll(/class="ra-plan-chip ra-ans-chip/g)].length, ccs.length);
  assert.equal(ccs.length, run("nameCountries(r)").length, "the heading's own count");
  assert.match(html, new RegExp(`${ccs.length} countries`));
  assert.equal(ccs[0], "US", "the strongest country (the origin, fair or better) is first and pressed");
  assert.match(html, /class="ra-plan-chip ra-ans-chip on"[^>]*data-cc="US"[^>]*aria-pressed="true"/);
});

test("every country has exactly three steps, each with a place named and a link that opens", () => {
  for (const r of [many, rare, diacritic]) {
    const { ccs, html } = answer(r);
    for (const cc of ccs.length ? ccs : [""]) {
      const st = steps(html, cc);
      assert.equal(st.length, 3, `${r.n} ${cc}: three steps`);
      st.forEach((li, k) => {
        const href = (li.match(/class="ra-ans-t"[^>]*href="([^"]+)"/) || [])[1];
        assert.ok(href && (/^https:\/\//.test(href) || /^\/(country|countries|surname|archive|place)\//.test(href)), `${r.n} ${cc} step ${k + 1} opens: ${href}`);
        const title = li.match(/class="ra-ans-t"[^>]*>([^<]+)</)[1];
        assert.ok(title.length > 12 && !/^try your name/i.test(title), `${r.n} ${cc} step ${k + 1} names a place: ${title}`);
      });
    }
    assert.doesNotMatch(html, /try your name in each/);
  }
});

test("step one searches the first free source by name; step two opens the country's books", () => {
  const { html } = answer(many);
  const us = steps(html, "US");
  assert.match(us[0], /href="https:\/\/treeworld\.example\/s\?q=Zelvanic"|href="https:\/\/index\.example\.us\//);
  assert.match(us[1], /href="\/country\/us\/"/);
  assert.match(us[1], /Eastport · 120 books/);
  assert.match(us[1], /href="\/place\/p1\/"/);
  assert.match(us[1], /does not say the name is in them/, "books are never claimed to hold the name");
  // a provider with no https address falls to this atlas's own page for it, never to a dead link
  const hr = steps(answer(diacritic).html, "HR");
  assert.ok(hr.every((li) => !/href="http:\/\//.test(li)));
});

test("choosing another country changes the steps and the sentence's emphasis, without a page load", () => {
  const { html } = answer(many);
  assert.match(html, /class="ra-ans-for" data-cc="IE" hidden/);
  assert.match(html, /class="ra-ans-pick" hidden/, "the sentence names a country outside its first three");
  assert.match(src, /document\.addEventListener\("click", function \(ev\) \{\s*var ac = ev\.target\.closest && ev\.target\.closest\("\.ra-ans-chip"\);/);
  assert.match(src, /aria-pressed/);
  assert.doesNotMatch(fn("nameAnswer"), /location\.|scrollTo|scrollIntoView|href="#"/, "no jump");
  assert.match(src, /panel\.querySelector\('\.ra-plan \.ra-plan-chip\[data-cc="'/, "the full plan in its fold follows the choice");
});

test("a name with one country, a rare name and a name with diacritics all answer", () => {
  const one = answer(rare);
  assert.deepEqual(one.ccs, ["IS"]);
  assert.match(one.html, /Qorvath<\/b> is a surname\./);
  assert.match(one.html, /Iceland/);
  assert.equal([...one.html.matchAll(/ra-ans-chip /g)].length, 1, "one country is one chip, still counted the same everywhere");
  assert.equal(steps(one.html, "IS").length, 3, "and its three steps still show");
  const dj = answer(diacritic);
  assert.equal(dj.ccs[0], "RS");
  assert.match(dj.html, /Đurić<\/b> is a Serbian name/);
  assert.equal(steps(dj.html, "BA").length, 3, "a country with no archive of its own still gets three steps");
});

test("every country the name is in is listed in the fold: bars are not capped at fourteen rows or folded under four", () => {
  assert.doesNotMatch(src, /rows\.slice\(0, 14\)\.forEach/);
  assert.doesNotMatch(src, /if \(ri === 4\) wh\.push/);
  assert.doesNotMatch(src, /vrows\.slice\(0, 12\)/);
});

test("the panel is the answer, then folds: the card, the volumes, all the steps, every country's sources", () => {
  const i = src.indexOf("THE ANSWER LEADS AND THE REST IS FOLDED");
  assert.ok(i > -1);
  const f = src.slice(i, i + 2200);
  assert.match(f, /h\.splice\(placeAt \+ \(placeLeads \? 1 : 0\), 0, nameAnswer\(names\[0\], ansCC, term\)\)/);
  assert.match(f, /class="ra-area-g ra-nm-fold ra-nm-about"/);
  assert.match(src, /class="ra-area-g ra-nm-fold ra-nm-vols"/);
  assert.match(src, /class="ra-area-g ra-nm-fold ra-nm-steps"/);
  assert.match(src, /class="ra-area-g ra-plan-all"/);
  // the answer goes in before the folds in document order, and every fold is closed by default
  assert.doesNotMatch(src, /ra-nm-fold[^"]*"[^>]*\bopen\b/);
});

test("the old jargon has a plain gloss, visible without hovering", () => {
  assert.match(src, /var CONF = \{ 3: T\("strong evidence"\), 2: T\("fair evidence"\), 1: T\("a lead, not proof"\) \};/);
  assert.match(src, /T\("family archives"\)/);
  assert.match(src, /T\("notable people"\)/);
});

test("a surname's map is never blank without a reason and a tap", () => {
  assert.match(src, /<div class="ra-mapnote" id="ra-mapnote" role="status" hidden><\/div>/);
  assert.match(src, /No place on this map is called/);
  assert.match(src, /T\("Show the places with books in"\)/);
  assert.match(src, /data-act="show"/);
  assert.match(src, /function mapNoteSync\(\)/);
  assert.match(src, /if \(showCC && p\.cc !== showCC\) return false;/, "the tap shows the country's places and ignores the typed name");
  assert.match(src, /var t = showCC \? "" : \(qPlace \|\| fold\(yearsIn\(qbox\.value\)\.text\)\);/);
  assert.match(src, /\.ra-mapnote \{[^}]*position: absolute/);
  assert.match(src, /:global\(\.ra-mapnote-go\)/, "the button is made in script, so its style is global");
  // and the map keeps the name's countries instead of flying to a same-named place with no books
  assert.match(src, /var surnLeads = /);
  assert.match(src, /&& !surnLeads\)\);/);
  assert.match(src, /var flyOff = /);
});

test("keyboard and touch: chips are buttons that say whether they are pressed; coarse pointers get bigger targets; no horizontal scroll", () => {
  const { html } = answer(many);
  assert.ok([...html.matchAll(/<button type="button" class="ra-plan-chip ra-ans-chip/g)].length > 1);
  assert.match(src, /@media \(pointer: coarse\) \{ :global\(\.ra-ans-chip\) \{ min-height: 40px/);
  assert.match(src, /\.ra-ans-b\) \{[^}]*overflow-wrap: anywhere/);
  assert.match(src, /\.ra-ans-chips\) \{ display: flex; flex-wrap: wrap/);
});
