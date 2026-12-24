/* THE «NE TEMERE» CHIP IS FOR A CATHOLIC FAMILY (or one whose faith the story does not tell), NOT FOR EVERY FAMILY IN A CATHOLIC-DECREE COUNTRY.
   The fuzz scoreboard (`decreeRight`) found a Lutheran or Jewish family in Zadar, Graz or Hamburg getting the Catholic marriage-note decree beside its baptism book, because
   the reader knew one faith only («orthodox»). One word list in story-engine.js (`faithOf`) now names the faith class the story tells; story-todo.js shows the chip only when
   no other faith is told, and for a told faith says which kind of record to look for (a link only where the Atlas's providers hold one).
   Everything here is invented: the people, and the places (fake rows, so the file passes on any data set; no built data is read). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (f, deps) => { const m = { exports: {}, deps }; new Function("module", fs.readFileSync(path.join(SITE, "public/js", f), "utf8"))(m); return m.exports; };
const T = load("story-todo.js");
const F = load("story-engine.js", { summary: {} });
const faith = (s) => F.faithOf(s);

/* ---- what the reader takes as the faith the story tells ---------------------------------------------------------------------------------- */
test("the faith words: a family told Lutheran, Jewish, Muslim, Anglican, Orthodox is named by class, in four languages", () => {
  const cases = [
    ["en", "My grandmother Wilhelmina was born in Hamburg in 1900. We are Lutheran.", "protestant"],
    ["en", "The family were Evangelical Lutheran.", "protestant"],
    ["en", "They were Methodist.", "protestant"],
    ["en", "Her family were Presbyterian and lived on a farm.", "protestant"],
    ["en", "They belonged to the Reformed church.", "protestant"],
    ["en", "The family were Protestant.", "protestant"],
    ["en", "Osric and his family were Calvinist.", "protestant"],
    ["en", "They were Jewish and went to the synagogue.", "jewish"],
    ["en", "The family were Jews.", "jewish"],
    ["en", "Her family were of the Jewish faith.", "jewish"],
    ["en", "Bertrand's family were Muslim.", "muslim"],
    ["en", "They were Muslims from a village in Bosnia.", "muslim"],
    ["en", "The family followed Islam.", "muslim"],
    ["en", "Hedda's family were Anglican.", "anglican"],
    ["en", "They were Church of England.", "anglican"],
    ["en", "The family were C of E.", "anglican"],
    ["en", "Ottokar's people were Serbian Orthodox.", "orthodox"],
    ["en", "They were Orthodox.", "orthodox"],
    ["hr", "Obitelj je bila protestantska.", "protestant"],
    ["hr", "Bili su luterani.", "protestant"],
    ["hr", "Mi smo Židovi.", "jewish"],
    ["hr", "Obitelj je bila židovska.", "jewish"],
    ["hr", "Bili su muslimani.", "muslim"],
    ["hr", "Bili su pravoslavci.", "orthodox"],
    ["it", "Erano protestanti.", "protestant"],
    ["it", "La famiglia era luterana.", "protestant"],
    ["it", "Siamo ebrei.", "jewish"],
    ["it", "Erano musulmani.", "muslim"],
    ["it", "Erano ortodossi.", "orthodox"],
    ["de", "Die Familie war evangelisch.", "protestant"],
    ["de", "Wir sind lutherisch.", "protestant"],
    ["de", "Sie waren jüdisch.", "jewish"],
    ["de", "Sie waren Juden.", "jewish"],
    ["de", "Wir sind judisch.", "jewish"],   /* a typist without the umlaut */
    ["de", "Ihre Familie war muslimisch.", "muslim"],
    ["de", "Die Familie war anglikanisch.", "anglican"],
  ];
  for (const [lang, text, want] of cases) assert.equal(faith(text), want, lang + ": " + text);
});

test("a faith is not told where the story only mentions the word: a Jewish tailor, a Lutheran church seen from the road, a name", () => {
  const not = [
    "My grandfather Osric worked for a Jewish tailor in Leeds.",
    "She married a Muslim man she met at work.",
    "They hid a Jewish family during the war.",
    "My uncle Calvin was born in Hamburg in 1920.",
    "His name was Jude and he was born in Cork.",
    "The regiment was reformed in 1915.",
    "She went to school at St John the Baptist.",
    "They lived near the Lutheran church in the square.",
    "My grandmother was born in Islamabad in 1930.",
  ];
  for (const text of not) assert.equal(faith(text), "", text);
});

test("a faith the story does not tell is not made up; a mixed family, a Greek Catholic one and a Catholic one keep today's behaviour (no faith set)", () => {
  assert.equal(faith("My grandmother was born in Graz in 1900."), "");
  assert.equal(faith("The family were Catholic."), "");
  assert.equal(faith("The family were Roman Catholic and went to Mass every Sunday."), "");
  assert.equal(faith("The family were Greek Catholic."), "");
  assert.equal(faith("They were Uniate."), "");
  assert.equal(faith("My father was Catholic but my mother was Lutheran."), "", "mixed: the chip stays, as a guess");
  assert.equal(faith(""), "");
  assert.equal(faith(null), "");
});

test("Serb and Orthodox words read as before, with or without a frame", () => {
  assert.equal(faith("My Serbian Orthodox grandfather was born in Kistanje in 1898."), "orthodox");
  assert.equal(faith("Her father was Serbian."), "orthodox");
  assert.equal(faith("pravoslavna obitelj"), "orthodox");
});

/* ---- what the plan says -------------------------------------------------------------------------------------------------------------------- */
const book = (title, kinds, from, to) => ({ title, kinds, from, to, url: "https://example.org/" + from + "-" + to });
const OLD = [book("Births 1858-1889", ["b"], 1858, 1889), book("Births 1890-1930", ["b"], 1890, 1930)];
const city = (cc, name) => ({ name, cc, countryName: cc, lat: 48.2, lon: 14.3, href: "/place/" + name + "/", row: { i: name }, region: null, provs: [], cols: OLD, neigh: [] });
const person = (role, name, extra) => Object.assign({ role, name, events: [] }, extra || {});
const family = (fa) => ({ facts: { born: 1912, faith: fa || "", route: [], siblings: [] }, people: [person("self", "Wilhelmina Grumbach", { bornText: "3 May 1912", place: "Neustadtbach" })] });
const recs = (cc, fa) => T.recommend(family(fa), { text: "", year: 2026 }, { info: city(cc, "Neustadtbach") });
const said = (r) => JSON.stringify(r);
const COUNTRIES = { DE: "Germany", AT: "Austria", HU: "Hungary", HR: "Croatia", US: "United States" };
const PROV = { jewishgen: { id: "jewishgen", name: "JewishGen", url: "https://www.jewishgen.org/" }, archion: { id: "archion", name: "Archion", url: "https://www.archion.de/de/" } };
const sprawl = (cc, fa, extra) => {
  const info = city(cc, "Neustadtbach");
  return T.build({ facts: Object.assign({ name: "Wilhelmina Grumbach", born: 1912, faith: fa || "", route: [{ info, role: "lived" }], kin: [] }, extra || {}),
    people: [person("self", "Wilhelmina Grumbach", { bornText: "3 May 1912", place: "Neustadtbach", events: [{ type: "born", year: 1912, place: "Neustadtbach" }] })], mort: { events: [] } },
  { base: "/", countries: COUNTRIES, regions: { regions: [] }, archives: [], rows: [], provById: PROV, mort: { events: [] }, cemeteries: { osm: [], wd: [] }, spansOf: () => [], pickVolumes: () => [], text: "" });
};

test("a Catholic-decree country: no faith told keeps the chip (as today); a Lutheran, Jewish, Muslim or Anglican family does not get it", () => {
  for (const cc of ["DE", "AT", "HU", "HR"]) {
    assert.match(said(recs(cc, "")), /Ne temere/, cc + " no faith told: the chip stays");
    for (const fa of ["protestant", "jewish", "muslim", "anglican", "orthodox"]) assert.doesNotMatch(said(recs(cc, fa)), /Ne temere/, cc + " " + fa);
  }
});

test("a family told Catholic keeps the chip in the same city", () => {
  assert.match(said(recs("DE", "catholic")), /Ne temere/);
});

test("the plan says the told faith plainly, once, and the Orthodox note is as before", () => {
  const note = (cc, fa) => sprawl(cc, fa).notes.filter((n) => /^The story says /.test(n));
  assert.equal(note("DE", "").length, 0, "nothing is said of a faith the story does not tell");
  assert.equal(note("DE", "catholic").length, 0);
  const orth = note("HR", "orthodox");
  assert.equal(orth.length, 1);
  assert.match(orth[0], /^The story says Orthodox\. Orthodox parishes kept their own register books/);
  const lu = note("DE", "protestant"); assert.equal(lu.length, 1);
  assert.match(lu[0], /^The story says Protestant \(Lutheran or Reformed\)\./);
  assert.match(lu[0], /church book|congregation/i);
  const jw = note("DE", "jewish"); assert.equal(jw.length, 1);
  assert.match(jw[0], /^The story says Jewish\./);
  assert.match(jw[0], /community|kehilla|communal/i);
  const mu = note("HR", "muslim"); assert.equal(mu.length, 1);
  assert.match(mu[0], /^The story says Muslim\./);
  assert.match(mu[0], /community|Islamic|mosque|mahalla/i);
  const an = note("US", "anglican"); assert.equal(an.length, 1);
  assert.match(an[0], /^The story says Anglican\./);
  assert.match(an[0], /parish register/i);
});

test("a link appears only where the Atlas's providers hold one for that faith and place; otherwise no link and no invented one", () => {
  const links = (cc, fa) => { const p = sprawl(cc, fa); return p.faithLinks || []; };
  assert.deepEqual(links("DE", "jewish"), [{ t: "JewishGen", href: "https://www.jewishgen.org/" }]);
  assert.deepEqual(links("DE", "protestant"), [{ t: "Archion", href: "https://www.archion.de/de/" }]);
  assert.deepEqual(links("HR", "protestant"), [], "Archion is the German Protestant archives' portal: not offered for Croatia");
  assert.deepEqual(links("DE", "muslim"), []);
  assert.deepEqual(links("US", "anglican"), []);
  assert.deepEqual(links("DE", ""), []);
  /* a provider list without the row: no link */
  const none = T.build({ facts: { name: "Wilhelmina Grumbach", born: 1912, faith: "jewish", route: [{ info: city("DE", "Neustadtbach"), role: "lived" }], kin: [] }, people: [person("self", "W", { events: [{ type: "born", year: 1912 }] })], mort: { events: [] } },
    { base: "/", countries: COUNTRIES, regions: { regions: [] }, archives: [], rows: [], provById: {}, mort: { events: [] }, cemeteries: { osm: [], wd: [] }, spansOf: () => [], pickVolumes: () => [], text: "" });
  assert.deepEqual(none.faithLinks || [], []);
  assert.equal(none.notes.filter((n) => /^The story says Jewish/.test(n)).length, 1, "the plain line stays");
});

test("every link the plan gives is https and has a name", () => {
  for (const [cc, fa] of [["DE", "jewish"], ["DE", "protestant"]]) for (const l of sprawl(cc, fa).faithLinks) { assert.match(l.href, /^https:\/\//); assert.ok(l.t); }
});
