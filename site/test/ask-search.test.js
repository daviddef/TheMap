/* A question typed in the map's search box is read as a question, and answered from the Atlas's own files (public/js/ask-search.js). */
import test from "node:test";
import assert from "node:assert/strict";
import "../public/js/ask-search.js";               /* a classic script: it leaves its helpers on globalThis.raAsk */

const A = globalThis.raAsk;
const story = (v) => /^(my|our)\s/i.test(v);

test("a question is recognised; a place, a surname and a story are not", () => {
  assert.equal(A.looksLikeQuestion("what sources can i use to find details for senj in the 1950s?", story), true);
  assert.equal(A.looksLikeQuestion("where are the baptisms for gracisce kept", story), true);
  assert.equal(A.looksLikeQuestion("Senj 1950s", story), false);
  assert.equal(A.looksLikeQuestion("Gračišće", story), false);
  assert.equal(A.looksLikeQuestion("Žubrinić Senj", story), false);
  assert.equal(A.looksLikeQuestion("my father is Ivan from Senj, what records are there?", story), false, "a story is not a question");
  assert.equal(A.looksLikeQuestion("how old", story), false, "three words or fewer is a search");
});

test("the years of a question: a decade, a range, a year, or none", () => {
  assert.deepEqual(A.parseYears("senj in the 1950s?"), [1950, 1959]);
  assert.deepEqual(A.parseYears("records between 1850 and 1900"), [1850, 1900]);
  assert.deepEqual(A.parseYears("born 1863 in Senj"), [1863, 1863]);
  assert.equal(A.parseYears("what sources are there"), null);
});

const FILE = { places: [
  ["senj", "Senj (Senj)", "HR", "", "", ["Segna", "Zengg"]],
  ["cape-town", "Cape Town", "ZA", "Western Cape", "City of Cape Town", ["Kaapstad"]],
  ["g-uniondale-za", "Uniondale", "ZA", "Western Cape", "", []],
  ["g-uniondale-us", "Uniondale", "US", "New York", "Nassau", []],
] };

test("the place in the question is found, by an old name too, and a shared name is never settled for the reader", () => {
  const by = A.indexPlaces(FILE);
  assert.equal(A.findPlace(by, "what sources can i use to find details for senj in the 1950s?").rows[0][0], "senj");
  assert.equal(A.findPlace(by, "what is held for zengg in 1900?").rows[0][0], "senj", "an old name finds it");
  assert.equal(A.shortName("Senj (Senj)"), "Senj");
  assert.equal(A.shortName("Gora (Petrinja)"), "Gora (Petrinja)", "a bracket that names a district stays");
  assert.equal(A.findPlace(by, "what is held for kaapstad?").rows[0][0], "cape-town");
  assert.equal(A.findPlace(by, "what is held for Cape Town in 1900?").rows[0][0], "cape-town");
  assert.equal(A.findPlace(by, "which books exist for uniondale?").rows.length, 2);
  assert.equal(A.findPlace(by, "what sources can i use for the 1950s?"), null);
});

const SENJ = { name: "Senj", country: "HR", volumes: [
  { t: "Births 1734-1756", from: 1734, to: 1756 }, { t: "Marriages 1859-1920", from: 1859, to: 1920 } ], fs: [], local: [] };

test("books that do not reach the years asked are said so, with the years the Atlas does hold", () => {
  const a = A.answerFor(SENJ, [1950, 1959]);
  assert.match(a.lead, /holds no books for Senj that cover the 1950s/);
  assert.match(a.lead, /run from 1734 to 1920/);
  assert.equal(a.gap, true);
  assert.match(A.answerFor(SENJ, [1860, 1870]).lead, /holds 1 book for Senj that cover 1860 to 1870/);
});

test("a place with no books is 'none yet', never 'none exist'; a capped list is not read as a miss", () => {
  const none = A.answerFor({ name: "Bathurst", volumes: [], fs: [], local: [] }, null);
  assert.match(none.lead, /holds no books for Bathurst yet/);
  assert.doesNotMatch(none.lead, /exist/);
  const big = A.answerFor({ name: "Cape Town", volumesTotal: 1547, volumesAt: "pv/cape-town.json", volumes: [{ t: "x", from: 1695, to: 1712 }], fs: [], local: [] }, [1950, 1959]);
  assert.match(big.lead, /lists only the oldest/);
  assert.equal(big.gap, false);
});

test("sources held for the place, or its district, are listed with their kind", () => {
  const a = A.answerFor({ name: "Cape Town", volumes: [], fs: [{ t: "Western Cape registers", from: 1660, to: 1994, rank: 1, url: "https://fs.example/1" }],
    local: [{ name: "eGGSA burials", url: "https://eggsa.example/b", from: 1800, to: 1900, access: "index" }, { name: "Albany district", url: "https://x.example/a", area: true }] }, null);
  assert.deepEqual(a.items.map((i) => i.tag), ["index", "for its district", "FamilySearch"]);
  assert.equal(a.gap, false);
});
