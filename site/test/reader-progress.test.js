/* THE STORY READER'S PROGRESS, AND THE FILES IT NO LONGER ASKS FOR.
   David, on an iPad: the box said «Reading what you wrote…» for a long time and nothing else. Measured on the live page: the sentence «my grandfather was josip from paris.» also made two downloads
   for words that are no place and no name (/g/grand.json for «grandfather», /s/myg.json for «my grandfather …»), and the reader's six data files were asked for one after another. This holds:
     1. the one list of words never looked up (shard-key.js), and that a place word or a capitalised unknown word is still looked up;
     2. the reader's own lookups (gazetteer and surname) leave those words alone, and give up on a slow lookup instead of waiting;
     3. the progress list: people before places, each line a real result, a failed lookup said plainly, nothing left spinning;
     4. the wiring: the reader's files start on the first key, the map's tiles and sweep step aside while it reads, and a sentence in the box is not handed to the search suggestions.
   Invented people and places only. The reader runs against the built data in public/, as story-usecases.test.js does. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as h from "./plan/harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (rel) => fs.readFileSync(path.join(here, rel), "utf8");
const W = globalThis.window;   /* the harness's window: shard-key.js and the engine are loaded into it, as the page does */
const F = h.F;

/* every file the reader asks for while `fn` runs */
async function requests(fn) {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = (u, o) => { seen.push(String(u)); return real(u, o); };
  try { await fn(); } finally { globalThis.fetch = real; }
  return seen;
}
const shards = (list) => list.filter((u) => /^\/(?:g|s)\//.test(u));

/* ---- 1. the one list ------------------------------------------------------------------------------------------------------------------ */

test("1a · the words of a story are never looked up: roles, pronouns, articles, prepositions, numbers, verbs of what happened", () => {
  const never = ["grandfather", "grandmother", "mother", "father", "uncle", "aunt", "sister", "brother", "wife", "husband", "cousin", "nephew", "niece", "son", "daughter", "child", "children", "parents", "family",
    "my", "his", "her", "their", "i", "we", "it", "the", "a", "an", "in", "from", "to", "near", "with", "was", "were", "born", "died", "married", "emigrated", "1905", "1912", "ten", "first"];
  for (const w of never) assert.ok(W.raNeverLookup(w), w + " is never looked up");
});

test("1b · a place, a surname and a capitalised unknown word are not on the list", () => {
  for (const w of ["paris", "cork", "knin", "senj", "boston", "hamilton", "gallignana", "josip", "ivan", "zubrinic", "petrov", "zzyzx", "mylle"]) assert.ok(!W.raNeverLookup(w), w + " is still looked up");
  assert.ok(!W.raNeverLookup("born", true) && !W.raNeverLookup("son", true) && !W.raNeverLookup("county", true), "written with a capital, a word like born, son or county may be a name");
  assert.ok(W.raNeverLookup("my", true) && W.raNeverLookup("the", true) && W.raNeverLookup("1905", true), "a pronoun, an article or a number is none even with a capital");
});

test("1c · the shard key: a sentence is no surname and no gazetteer word, one word typed alone is untouched", () => {
  const sentence = W.raFold("my grandfather was josip from paris.");
  assert.equal(W.raShardKey(sentence, {}), "", "a sentence led by «my» asks no surname file (it asked for /s/myg)");
  assert.equal(W.raShardKey(W.raFold("my grandfather"), { byword: true }), "", "no word of «my grandfather» can lead to a gazetteer file (it asked for /g/gra…)");
  const k = W.raShardKey(sentence, { byword: true });
  assert.ok(k && !/^gra/.test(k), "where a sentence still has a place in it the key is that word's, never «grandfather»'s: " + k);
  assert.equal(W.raShardKey("son", { byword: true }), "son", "«Son», a town, typed alone is looked up as before");
  assert.equal(W.raShardKey("grandfather", { byword: true }).slice(0, 3), "gra", "and so is any single word the reader types");
  assert.equal(W.raShardKey("le roy", {}), "ler", "a surname that starts with a particle is untouched");
  assert.equal(W.raShardKey("the hague", { byword: true }), "hag", "«The Hague» is still found by Hague");
  assert.equal(W.raShardKey("san giovanni", { byword: true }), "gio");
});

/* ---- 2. the reader's own lookups --------------------------------------------------------------------------------------------------------- */

test("2a · the gazetteer is not asked about a role, a number or a verb, and is asked about a capitalised unknown word", () => {
  const ph = (text) => F.gazWants(text, h.ctx.map, h.ctx.given, h.ctx.countries).map((w) => w.ph);
  assert.ok(!ph("He was born in uncle and died in family.").length, "role words after «in»: " + ph("He was born in uncle and died in family."));
  assert.ok(!ph("My father came from grandfather.").includes("grandfather"));
  assert.ok(!ph("She lived in Children for 1905 years.").includes("children"));
  assert.ok(ph("He was born in Zzyzx.").includes("zzyzx"), "an unknown capitalised word still goes to the gazetteer");
  assert.ok(ph("They left Ennis for Zzyzx in 1912.").includes("zzyzx"));
});

test("2b · the sentence from the box makes no gazetteer or surname request at all", async () => {
  const L = F.createLoader("/");
  const list = await requests(async () => { await L.resolveMissing("my grandfather was josip from paris."); await L.surname("my"); await L.surname("grandfather"); });
  assert.deepEqual(shards(list), [], "no /g/ or /s/ file: " + list.join(" "));
});

test("2c · it still asks for the shard of a place the Atlas lacks and of a surname that is one", async () => {
  const L = F.createLoader("/");
  const list = await requests(async () => { await L.resolveMissing("He came from the old home and died in Zzyzx."); await L.surname("Zubrinic"); await L.surname("Born"); });
  const s = shards(list);
  assert.ok(s.some((u) => /^\/g\/zzy/.test(u)), "Zzyzx is looked up: " + s.join(" "));
  assert.ok(s.some((u) => /^\/s\/zub/.test(u)), "a surname is looked up");
  assert.ok(s.some((u) => /^\/s\/bor/.test(u)), "written with a capital, «Born» may be a surname and is looked up");
  assert.ok(!s.some((u) => /^\/g\/(?:gra|old|hom|fro|she)/.test(u)), "and nothing for the small words round it: " + s.join(" "));
});

test("2d · a lowercase ordinary word is no surname, but the same word with a capital, or a name, is", async () => {
  const L = F.createLoader("/");
  const list = await requests(async () => { await L.surname("then"); await L.surname("county"); await L.surname("april"); await L.surname("Petrov"); });
  assert.deepEqual(shards(list).map((u) => u.slice(0, 6)), ["/s/pet"], "only Petrov: " + shards(list).join(" "));
});

test("2e · a lookup that takes too long is given up on, said so, and the read goes on", async () => {
  const L = F.createLoader("/", { lookupMs: 60 }), real = globalThis.fetch, told = [];
  globalThis.fetch = (u, o) => (/^\/g\//.test(String(u)) ? new Promise(() => {}) : real(u, o));   /* a gazetteer file that never arrives */
  try {
    const t0 = Date.now(), d = await L.resolveMissing("He died in Zzyzx.", (e) => told.push(e));
    assert.ok(d && d.map, "the read gets its data back");
    assert.ok(Date.now() - t0 < 3000, "and does not wait for the file");
  } finally { globalThis.fetch = real; }
  assert.deepEqual(told.map((e) => e.type + ":" + e.ph), ["look:zzyzx", "fail:zzyzx"]);
  assert.equal(told[1].timeout, true);
});

test("2f · each name is told the moment ITS file is in, not when the slowest is", async () => {
  const L = F.createLoader("/"), real = globalThis.fetch, order = [];
  const slow = new Promise((ok) => setTimeout(ok, 150));
  globalThis.fetch = (u, o) => (/^\/g\/qux/.test(String(u)) ? slow.then(() => real(u, o)) : real(u, o));
  try { await L.resolveMissing("They lived in Quxville and in Zzyzx.", (e) => { if (e.type !== "look") order.push(e.ph); }); } finally { globalThis.fetch = real; }
  assert.equal(order[0], "zzyzx", "the quick one is told first: " + order.join(","));
  assert.ok(order.includes("quxville"));
});

test("2g · the reader's files are asked for together, and the loader counts them for the page", async () => {
  const L = F.createLoader("/"), counts = [];
  L.watchLoad((n, all) => counts.push([n, all]));
  const order = [];
  await requests(async () => { const p = L.load(); await p; }).then((l) => order.push(...l));
  const first6 = order.slice(0, 6).map((u) => u.replace(/^\//, ""));
  for (const f of ["index.json", "index-quiet.json", "place-doubt.json", "given-names.json", "place-aliases.json", "country-points.json"]) assert.ok(first6.includes(f), f + " is asked for in the first round, not after the one before it: " + first6.join(" "));
  const last = counts[counts.length - 1];
  assert.equal(last[0], last[1], "the count ends complete: " + JSON.stringify(last));
  assert.ok(last[1] >= 6);
});

/* ---- 3. the list ---------------------------------------------------------------------------------------------------------------------- */

test("3a · the relation is read from the words alone, with nothing downloaded", () => {
  assert.equal(F.quickRelation("my grandfather was josip from paris."), "grandfather");
  assert.equal(F.quickRelation("My great-grandfather Ivan came from Gallignana to Hamilton around 1905"), "great-grandfather");
  assert.equal(F.quickRelation("my nana was born in Cork and died in Boston"), "grandmother");
  assert.equal(F.quickRelation("Josip from Paris"), "", "a story that tells no relation says none");
  assert.equal(F.progressWho("grandfather"), "Reading: your grandfather");
  assert.equal(F.progressWho(""), "");
});

test("3b · a given name is shown with the other ways it is written, or said to be unknown", () => {
  const labels = {}; (h.ctx.languages || []).forEach((l) => { labels[l.key] = l.label; });
  const line = F.progressName("Josip", h.ctx.given, labels);
  assert.match(line, /^Josip: a given name \(also written [^)]+\)$/, line);
  assert.match(F.progressName("Zzyzxo", h.ctx.given, labels), /^Zzyzxo: not in the Atlas.s given names; kept as you wrote it$/);
});

test("3c · a place is said with the one the reader took and the others of that name, and with the name the Atlas files it under", () => {
  const row = (n, cc) => ({ n, cc, i: n + cc }), countries = { FR: "France", US: "United States of America", HR: "Croatia" };
  assert.equal(F.progressPlace("Paris", row("Paris", "FR"), [], countries), "Paris, France");
  assert.equal(F.progressPlace("Paris", row("Paris", "FR"), [row("Paris", "US")], countries), "Paris, France (also Paris, United States of America: tap to choose)");
  assert.equal(F.progressPlace("Gallignana", row("Gračišće", "HR"), [], countries), "Gallignana \u2192 Gračišće, Croatia");
  assert.match(F.progressFailed("Paris", false), /^Could not look up Paris just now: showing what is read so far$/);
  assert.match(F.progressFailed("Paris", true), /it took too long/);
  assert.match(F.progressUnknown("Xyzzyville"), /not a place the Atlas knows/);
});

test("3d · the list puts people before places however the lines arrive, and every line is kept as it was told", () => {
  const seen = [], P = F.readProgress((p) => seen.push(p.lines().length));
  P.set("place:paris", "place", "Looking up Paris\u2026", "wait", 20);
  P.set("who", "who", "Reading: your grandfather", "done");
  P.set("name:josip", "name", "Josip: a given name", "done", 0);
  P.set("data", "data", "Loading the Atlas\u2019s names and places\u2026", "wait");
  assert.deepEqual(P.lines().map((l) => l.key), ["who", "data", "name:josip", "place:paris"], "who, the file in hand, the names, then the places");
  P.drop("data");
  P.set("place:paris", "place", "Paris, France", "done", 20);
  assert.deepEqual(P.lines().map((l) => l.text), ["Reading: your grandfather", "Josip: a given name", "Paris, France"]);
  assert.ok(seen.length >= 5, "a change is told each time it happens");
  const n = seen.length; P.set("who", "who", "Reading: your grandfather", "done"); assert.equal(seen.length, n, "the same line again says nothing new");
});

test("3e · places keep the order of the story among themselves", () => {
  const P = F.readProgress();
  P.set("place:boston", "place", "Boston", "done", 30); P.set("place:cork", "place", "Cork", "done", 12);
  assert.deepEqual(P.lines().map((l) => l.text), ["Cork", "Boston"]);
});

test("3f · a failed lookup is a line that says so; finishing leaves nothing waiting, and the failures are kept for the card", () => {
  const P = F.readProgress();
  P.set("place:paris", "place", F.progressFailed("Paris", true), "fail", 5);
  P.set("place:cork", "place", "Looking up Cork\u2026", "wait", 9);
  assert.equal(P.over(), false);
  P.finish();
  assert.equal(P.over(), true);
  const l = P.lines();
  assert.ok(l.every((x) => x.state !== "wait"), "no line is left looking up: " + JSON.stringify(l));
  assert.match(l[1].text, /^Did not finish looking up Cork$/);
  assert.equal(P.failed().length, 2);
  assert.match(P.failed()[0], /Could not look up Paris just now/);
});

/* ---- 4. the wiring -------------------------------------------------------------------------------------------------------------------- */

const US = src("../public/js/unified-search.js"), DR = src("../public/js/story-drawer.js"), MAP = src("../src/components/RecordMap.astro");

test("4a · the reader's files start on the first key and on focus; a story primes the data; all four scripts are asked for at once", () => {
  assert.match(US, /if \(resetting\) return;[^\n]*\n\s*if \(window\.raStoryBox && window\.raStoryBox\.warm\) window\.raStoryBox\.warm\(\);/, "the first key warms the reader");
  assert.match(US, /q\.addEventListener\("focus", function \(\) \{[^}]*raStoryBox\.warm\(\)/, "and so does focus");
  assert.match(US, /storyMode = true; resetSearch\(\); if \(window\.raStoryBox && window\.raStoryBox\.prime\)/, "a story primes the reader's data while it is typed");
  assert.match(DR, /prime: function \(\) \{ return ensure\(\)\.then\(function \(a\) \{ return a\.prime\(\); \}\); \}/);
  assert.match(DR, /prime: function \(\) \{ return LD\.load\(\)/);
  assert.match(DR, /s\.async = false/, "the scripts are put in the page with async off, so they download together and still run in order");
  assert.doesNotMatch(DR, /loadScript\("atlas-summary\.js"\)\)\.then/, "no longer one after another");
});

test("4b · the map steps aside while a story is read, and lets go when it has settled, after 8 s, or on a touch", () => {
  const fn = US.slice(US.indexOf("function holdMap(on)"), US.indexOf("document.addEventListener(\"pointerdown\""));
  assert.match(fn, /window\.raReaderBusy = !!on;/);
  assert.match(fn, /setTimeout\(function \(\) \{ holdMap\(false\); \}, 8000\)/);
  assert.match(fn, /instanceof L\.GridLayer/);
  assert.match(fn, /l\._update = function \(\)/, "no new tile is asked for while held");
  assert.match(fn, /delete l\._update/, "and the layer's own update comes back");
  assert.match(fn, /removeAttribute\("src"\)[\s\S]*setAttribute\("src", x\[1\]\)/, "a half-loaded tile is put aside and asked for once more, not twice");
  assert.match(fn, /window\.raDrainTail/, "the sweep of the rest of the world goes on");
  assert.match(US, /function readDone\(\) \{ clearTimeout\(thinkTmr\); thinking = false; holdMap\(false\); show\(\); \}/);
  assert.match(US, /holdMap\(true\);\s*\n\s*window\.raStoryBox\.start\(t\)/);
  assert.match(US, /document\.addEventListener\("pointerdown", function \(e\) \{ if \(held/, "a touch on the map lets everything go");
  assert.match(MAP, /!bgTail \|\| window\.raReaderBusy\) return;/, "the sweep waits while a story is read");
  assert.match(MAP, /window\.raDrainTail = function \(\) \{ drainTail\(\); \};/);
});

test("4c · a sentence in the box is not handed to the search suggestions (the cause of the two needless downloads)", () => {
  const sug = MAP.slice(MAP.indexOf("function sugFor(raw)"), MAP.indexOf("function sugFor(raw)") + 1500);
  assert.match(sug, /window\.raLooksLikeStory && window\.raLooksLikeStory\(term\)\) \{ sugTerm = null; sugHide\(\); return; \}/);
  assert.ok(sug.indexOf("raLooksLikeStory") < sug.indexOf("var f = fold(term)"), "before anything is asked for");
});

test("4d · the card draws the lines, announces each once and politely, and respects reduced motion; no endless bar is left", () => {
  assert.match(US, /document\.addEventListener\("ra-story-progress"/);
  assert.match(US, /live\.setAttribute\("aria-live", "polite"\)/);
  assert.match(US, /if \(l\.state === "wait"\) return;/, "a line still being looked up is not announced, only its result");
  assert.match(US, /mk\("ul", "rs-prog"\)/);
  assert.match(US, /Getting the reader ready/, "before the reader is here, the one true thing: it is being fetched");
  assert.match(US, /prefers-reduced-motion:reduce\)\{#ra-pills \.ra-pill\.pop,#ra-pills \.rs-pl\.pop,#ra-pills \.rs-pl\.wait:before\{animation:none\}/);
  assert.doesNotMatch(US, /ra-rs-slide|rs-read/, "the sliding bar, which moved whether or not anything was happening, is gone");
  assert.match(US, /prog\.failed\.forEach\(function \(m\) \{ check\.push\(mk\("span", "ra-pill warn", m\)\); \}\)/, "a lookup that failed stays said on the finished card");
  assert.match(US, /@media \(max-width:560px\)/, "the card keeps its phone layout");
});

test("4e · the drawer tells the list as each result is known and ends it when the chips are drawn", () => {
  assert.match(DR, /E\.readProgress\(/);
  assert.match(DR, /document\.dispatchEvent\(new CustomEvent\("ra-story-progress"/);
  assert.match(DR, /LD\.resolveMissing\(t, function \(ev\)/, "each name's lookup reports as it lands");
  assert.match(DR, /setText: function \(t\) \{[^\n]*return run\(\); \}/, "the box's read resolves when the read has settled");
  assert.match(DR, /drawChips\(p\);\s*\n\s*finish\(\);/);
});
