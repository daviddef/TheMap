/* ROADMAP 2.6: the short answer on a place page. It says only what the page's own data says, and leaves a line out when nothing is behind it. Invented places. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { answer, erasFor, onlineCounts, startHere, say, shortName } from "../src/lib/place-answer.js";

const prov = { dapa: { name: "Državni arhiv u Pazinu" }, fs: { name: "FamilySearch" }, anno: { name: "ANNO — Austrian Newspapers Online" } };
const regimes = { habsburg: { label: "Austria–Hungary" }, napo: { label: "Napoleonic" } };
const region = { eras: [
  { from: 1374, to: 1805, regime: "habsburg", polity: "Habsburg — County", filedUnder: ["dapa", "fs"] },
  { from: 1805, to: 1815, regime: "napo", polity: "Napoleonic", filedUnder: ["dapa"] },
  { from: 1815, to: 1918, regime: "habsburg", polity: "Austria–Hungary", filedUnder: ["dapa", "fs", "anno"] },
  { from: 1918, to: 1945, regime: "habsburg", polity: "Italy", filedUnder: [] },
  { from: 1200, to: 1374, regime: "habsburg", polity: "Feudal", filedUnder: [], noRegisters: true },
] };
const cs = [
  { title: "Births 1830-1850", url: "https://x.test/a", access: "account", from: 1830, to: 1850, provider: "fs" },
  { title: "Marriages 1820-1860", url: "https://x.test/b", access: "free", from: 1820, to: 1860, provider: "fs" },
  { title: "Deaths 1700", url: "https://x.test/c", access: "onsite", from: 1700, to: 1700, provider: "dapa" },
  { title: "An index", access: "index", from: 1800, to: 1900, provider: "fs" },
];

test("the eras are the ones the books reach, only those the Atlas has worked out, oldest first", () => {
  assert.deepEqual(erasFor(region, [1820, 1860]).map((e) => e.from), [1815]);
  assert.deepEqual(erasFor(region, [1700, 1850]).map((e) => e.from), [1374, 1805, 1815], "three at most, in order");
  assert.deepEqual(erasFor(region, [1250, 1300]).map((e) => e.from), [1200], "an era with no registers is an answer");
  assert.deepEqual(erasFor(region, [1920, 1930]), [], "an era not worked out is left out, not turned into «nobody»");
  assert.deepEqual(erasFor(null, [1800, 1900]), []);
});

test("online counts: free and account-only are online, on paper is not, and the rest is neither", () => {
  assert.deepEqual(onlineCounts(cs), { total: 4, free: 1, account: 1, online: 2, paper: 1, other: 1 });
  assert.equal(onlineCounts([]).total, 0);
});

test("start with the earliest free volume, else the earliest one that needs an account, else nothing", () => {
  assert.equal(startHere(cs).title, "Marriages 1820-1860");
  assert.equal(startHere([cs[0], cs[2]]).title, "Births 1830-1850");
  assert.equal(startHere([cs[2], cs[3]]), null);
});

test("the answer is built only from what is given, and a place with nothing is not an answer", () => {
  const a = answer({ place: { name: "Testville" }, region, regimes, prov, span: [1820, 1860], cs, heldBy: [{ office: "Registry Testville", what: "keeps the registers", source: "Act 1", read: "11 December 2026", url: "https://x.test/act" }], volTotal: 4 });
  assert.equal(a.any, true);
  assert.equal(a.held.office, "Registry Testville");
  assert.equal(a.eras.length, 1);
  assert.deepEqual(a.eras[0].archives.map((x) => x.name), ["Državni arhiv u Pazinu", "FamilySearch", "ANNO"], "the short name of each archive");
  assert.equal(a.online.online, 2);
  assert.match(say(a), /Registry Testville keeps the registers\./);
  assert.match(say(a), /2 of 4 listed volumes can be opened online, 1 only on paper\./);
  const none = answer({ place: { name: "Nowhere" }, region: null, regimes, prov, span: null, cs: [], heldBy: [], volTotal: 0 });
  assert.equal(none.any, false);
  assert.equal(none.online, null, "no listed volume is not «nothing online»; the line is simply absent");
});

test("a short name is the part before the dash", () => {
  assert.equal(shortName("ARHiNET — Croatian State Archives"), "ARHiNET");
  assert.equal(shortName("FamilySearch"), "FamilySearch");
  assert.equal(shortName("A — B"), "A — B", "a one-letter name is not cut");
});

test("the place page prints the block under the summary, and the block links to the held-by section that exists", () => {
  const page = fs.readFileSync(new URL("../src/pages/place/[id].astro", import.meta.url), "utf8");
  assert.match(page, /<PlaceAnswer [^>]*cs=\{cs\}[^>]*heldBy=\{heldBy\}/);
  assert.ok(page.indexOf("<PlaceGlance") < page.indexOf("<PlaceAnswer"), "after the summary");
  assert.ok(page.indexOf("<PlaceAnswer") < page.indexOf('id="ra-vols"'), "before the registers");
  const comp = fs.readFileSync(new URL("../src/components/PlaceAnswer.astro", import.meta.url), "utf8");
  assert.match(comp, /href="#held-by"/);
  assert.match(page, /<section id="held-by">/);
});
