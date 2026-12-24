/* RELATIONS: WHO IS WHOSE, SAID THE WAY PEOPLE SAY IT. The gold stories (story-gold/) showed the biggest cluster of misreadings was a relation bound wrong or lost:
   «my mother's father Osric» read as the mother, «my grandmother Gertrude from Sinj» with no name, «both my parents, Hedda and Ansel» with one of them lost, the teller's own birth
   read as the father's, an all-capitals story with no name. Every sentence here is one small construction with INVENTED people (Osric, Hedda, Lidwina ...), read by the real reader
   exactly as the page does (story-kin rewrite, then the parse) and folded into persons with a role and events by story-gold/view.mjs. Needs the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = ["public/index.json", "public/given-names.json"].every((f) => fs.existsSync(path.join(SITE, f)));
const opts = { skip: !BUILT && "needs the built public/ data" };
const K = (() => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(m); return m.exports; })();

async function read(text) {
  const { readView } = await import("./story-gold/view.mjs");
  const v = await readView(text);
  const named = (n) => v.persons.filter((p) => p.name && p.name.split(" ")[0].toLowerCase() === n.toLowerCase());
  const has = (n, role) => named(n).some((p) => p.role === role);
  const events = (n, role) => named(n).filter((p) => !role || p.role === role).flatMap((p) => p.events);
  const ev = (n, kind, place, year) => events(n).some((e) => e.kind === kind && (!place || e.place === place) && (year == null || e.year === year));
  return { v, named, has, events, ev, roles: (n) => named(n).map((p) => p.role) };
}
/* what the page's own rewrite (story-kin.js) makes of the words, with every first name a given name */
const rw = (text) => K.rewrite(text, () => true).text;

test("a possessive chain is read from its last noun: «my mother's father Osric» is a grandfather, never the mother", opts, async () => {
  const r = await read("My mother's father Osric came from Galway and my father's mother Philomena came from Lviv.");
  assert.deepEqual(r.roles("Osric"), ["grandfather"]);
  assert.deepEqual(r.roles("Philomena"), ["grandmother"]);
  assert.ok(r.ev("Osric", "origin", "Galway"));
  assert.ok(r.ev("Philomena", "origin", "Lviv"));
});

test("«on my father's side my grandfather Fabian ... and my grandmother Gertrude from Sinj»: each is named, and the second has the first's verb", opts, async () => {
  const r = await read("On my father's side my grandfather Fabian was from Zadar and my grandmother Gertrude from Sinj. On my mother's side my grandfather Lorcan was from Cork and my grandmother Eulalia from Kerry.");
  for (const [n, role, place] of [["Fabian", "grandfather", "Zadar"], ["Gertrude", "grandmother", "Sinj"], ["Lorcan", "grandfather", "Cork"], ["Eulalia", "grandmother", "Kerry"]]) {
    assert.ok(r.has(n, role), `${n} is the ${role}: ${JSON.stringify(r.roles(n))}`);
    assert.ok(r.ev(n, "origin", place), `${n} is from ${place}`);
  }
  assert.ok(!r.ev("Fabian", "origin", "Cork"));
});

test("a family word is one table: Opa, Oma, Opi, Omi, Nonno, Nonna, Nono, Nona, Baba, Deda, Pop, Nan, Gran, Grandad, Granny", () => {
  for (const [w, to] of [["Opa", "grandfather"], ["Opi", "grandfather"], ["Nonno", "grandfather"], ["Nono", "grandfather"], ["Deda", "grandfather"], ["Pop", "grandfather"], ["Grandad", "grandfather"], ["Granddad", "grandfather"],
    ["Oma", "grandmother"], ["Omi", "grandmother"], ["Nonna", "grandmother"], ["Nona", "grandmother"], ["Baba", "grandmother"], ["Nan", "grandmother"], ["Nana", "grandmother"], ["Gran", "grandmother"], ["Granny", "grandmother"]]) {
    assert.match(rw(`My ${w} Ottokar was born in Graz.`), new RegExp(`my ${to} Ottokar was born in Graz`, "i"), w);
  }
});

test("«my pop Barnaby was born in Bristol and my nan Clementine in Leeds»: the verb said once is said of both", opts, async () => {
  assert.match(rw("My pop Barnaby was born in Bristol and my nan Clementine in Leeds."), /My grandmother Clementine was born in Leeds/);
  const r = await read("My pop Barnaby was born in Bristol and my nan Clementine in Leeds.");
  assert.ok(r.has("Barnaby", "grandfather") && r.ev("Barnaby", "born", "Bristol"));
  assert.ok(r.has("Clementine", "grandmother") && r.ev("Clementine", "born", "Leeds"));
});

test("a new person after «and my ...» with a verb of their own is a sentence of their own; a list of people is not cut", () => {
  assert.equal(rw("I was born in Zadar in 1960 and my father Osric came from Split."), "I was born in Zadar in 1960. My father Osric came from Split.");
  assert.equal(rw("My father and my mother moved to Perth."), "My father moved to Perth. My mother moved to Perth.");   /* said of both, as it always was: not cut by the new rule */
  assert.doesNotMatch(rw("My father Osric, who was born in Senj, and my mother Hedda lived in Zadar."), /\. My mother Hedda/);
});

test("«both my parents, Hedda and Ansel, were in Rijeka till 1964 when they emigrated to Toronto»: the mother and the father, each with the journey", opts, async () => {
  const r = await read("Both my parents, Hedda and Ansel, were in Rijeka till 1964 when they emigrated to Toronto.");
  assert.deepEqual(r.roles("Hedda"), ["mother"]);
  assert.deepEqual(r.roles("Ansel"), ["father"]);
  assert.ok(r.ev("Hedda", "moved-to", "Toronto", 1964) && r.ev("Ansel", "moved-to", "Toronto", 1964));
});

test("«my parents Isolde and Osric took us children from Split to Chicago in 1955»: both parents moved, and the one who took them is not lost", opts, async () => {
  const r = await read("My parents Isolde and Osric took us children from Split to Chicago in 1955. Osric worked at a steel mill and Isolde cleaned offices.");
  assert.deepEqual(r.roles("Isolde").slice(0, 1), ["mother"]);
  assert.deepEqual(r.roles("Osric").slice(0, 1), ["father"]);
  assert.ok(r.ev("Isolde", "moved-to", "Chicago", 1955) && r.ev("Osric", "moved-to", "Chicago", 1955));
  assert.match(rw("My mother Lidwina took us to Graz."), /My mother Lidwina moved to Graz/);
});

test("grandparents named together, with anything said of them: «my grandparents Ezekiel and Isolde died in Cork»", () => {
  assert.equal(rw("My grandparents Ezekiel and Isolde died in Cork."), "My grandfather Ezekiel died in Cork. My grandmother Isolde died in Cork.");
});

test("a story typed in capitals is read like the same words in lower case: the name and the places are kept", opts, async () => {
  const r = await read("MY GRANDFATHER OSRIC WAS BORN IN LEEDS IN 1899 AND DIED IN LEEDS IN 1971");
  assert.deepEqual(r.roles("Osric"), ["grandfather"]);
  assert.ok(r.ev("Osric", "born", "Leeds", 1899));
  assert.ok(r.events("Osric").some((e) => e.kind === "died" && e.year === 1971));
  assert.match(rw("MY FATHER WAS BORN IN SENJ. I WAS BORN IN ZADAR."), /^My father was born in senj\. I was born in zadar\.$/);
});

test("the teller's own birth is the teller's, never the father's: «I was born in Zadar in 1960 and my father Osric came from Split»", opts, async () => {
  for (const text of ["I was born in Zadar in 1960 and my father Osric came from Split. He died in 1999.", "I was born in Zadar in 1960. My father Osric came from Split. He died in 1999."]) {
    const r = await read(text);
    assert.deepEqual(r.roles("Osric"), ["father"], text);
    assert.ok(r.ev("Osric", "origin", "Split") && r.events("Osric").some((e) => e.kind === "died" && e.year === 1999), text);
    assert.ok(!r.events("Osric").some((e) => e.kind === "born"), "Osric is not born in Zadar in 1960: " + JSON.stringify(r.events("Osric")));
  }
  const two = await read("My father Thomas was born in Leeds in 1930. I was born in Sydney in 1962 and my mother Helen was born in Cork.");
  assert.ok(two.ev("Thomas", "born", "Leeds", 1930) && two.ev("Helen", "born", "Cork"));
  assert.ok(!two.ev("Thomas", "born", "Sydney") && !two.ev("Helen", "born", "Sydney"));
  assert.ok(two.v.cards.some((c) => c.name === "Sydney"), "the teller's birthplace has a card: " + JSON.stringify(two.v.cards));
});

test("children named in a list each have their own journey: «Fenwick went to Boston in 1903 and Dermot to Sydney in 1909» is not the great-grandfather's", opts, async () => {
  const text = "My great-grandfather Ruaidhri had 2 sons, Fenwick and Dermot, and a daughter Isolde. Fenwick went to Boston in 1903 and Dermot to Sydney in 1909.";
  assert.match(rw(text), /Fenwick went to Boston in 1903\. Dermot went to Sydney in 1909/);
  const r = await read(text);
  assert.ok(r.has("Ruaidhri", "great-grandfather") && r.has("Fenwick", "child") && r.has("Dermot", "child") && r.has("Isolde", "child"));
  assert.ok(r.ev("Fenwick", "moved-to", "Boston", 1903) && r.ev("Dermot", "moved-to", "Sydney", 1909));
  assert.ok(!r.ev("Fenwick", "moved-to", "Sydney") && !r.ev("Dermot", "moved-to", "Boston"));
  assert.deepEqual(r.events("Ruaidhri", "great-grandfather").filter((e) => e.kind === "moved-to"), [], "none of their journeys is his");
  assert.doesNotMatch(r.v.line, /dermot:/, "a name in the one-line summary keeps its capital");
});

test("a sibling named in a list is that sibling every time the name is written, never the story's own person", opts, async () => {
  const r = await read("My dad had 3 brothers: Tomas, Barnaby and Casimir. Tomas stayed in Cork.");
  assert.ok(!r.has("Tomas", "father"), "Tomas is not the father: " + JSON.stringify(r.roles("Tomas")));
  assert.ok(r.roles("Tomas").every((x) => x === "sibling"));
});

test("«and his brother went to Chile», «and his sister Clementine to Cleveland»: a relative of the person told of has a sentence of their own", opts, async () => {
  assert.equal(rw("My grandfather came from a small village near Knin and his brother went to Chile."), "My grandfather came from a small village near Knin. His brother went to Chile.");
  const a = await read("My grandfather came from a small village near Knin and his brother went to Chile. His sister stayed.");
  assert.ok(a.events("", "grandfather").length === 0 || a.v.persons.filter((p) => p.role === "grandfather").every((p) => !p.events.some((e) => e.kind === "moved-to" && e.place === "Chile")));
  assert.ok(a.v.persons.some((p) => p.role === "grandfather" && p.events.some((e) => e.kind === "origin" && e.place === "Knin")));
  const b = await read("My grandfather's brother Osric emigrated to Pittsburgh in 1910 and his sister Clementine to Cleveland in 1912.");
  assert.ok(b.ev("Osric", "moved-to", "Pittsburgh", 1910) && b.ev("Clementine", "moved-to", "Cleveland", 1912));
  assert.ok(!b.ev("Osric", "moved-to", "Cleveland") && !b.ev("Clementine", "moved-to", "Pittsburgh"));
});

test("«my uncle Barnaby's wife Hannelore came from Dresden»: Hannelore came from Dresden, Barnaby did not", opts, async () => {
  assert.match(rw("My uncle Barnaby's wife Hannelore came from Dresden."), /^My uncle Barnaby had a wife Hannelore\. Hannelore came from Dresden\.$/);
  const r = await read("My uncle Barnaby's wife Hannelore came from Dresden.");
  assert.ok(r.ev("Hannelore", "origin", "Dresden") && !r.ev("Barnaby", "origin", "Dresden"));
  assert.ok(!r.roles("Barnaby").includes("father") && r.roles("Barnaby").length > 0);
  assert.deepEqual(r.v.persons.filter((p) => /'s$/.test(p.name)), [], "no name ends in 's");
});

test("a possessive chain with parents in it is a chain, never «my mother had a father»", () => {
  assert.doesNotMatch(rw("My mother's father Osric was born in Galway."), /had a father/);
});

test("«until his mother died in 1949, then sailed to Brisbane»: the year ends the stay, the mother's death is not Hugo's, and the voyage is Hugo's", opts, async () => {
  const text = "My father Hugo remained in Cork until his mother died in 1949, then sailed to Brisbane.";
  assert.equal(rw(text), "My father Hugo remained in Cork until 1949. Hugo then sailed to Brisbane.");
  const r = await read(text);
  assert.ok(r.ev("Hugo", "moved-to", "Brisbane"), "Hugo sailed");
  assert.ok(!r.events("Hugo", "father").some((e) => e.kind === "died"), "no death on Hugo");
  assert.ok(!r.v.persons.some((p) => p.role === "mother" && p.events.some((e) => e.place === "Brisbane")), "the mother did not sail");
});

test("the one the story is about stays the story's person even when a sibling list also holds the name: «My brother William Valdorin ... William Valdorin moved ... Frank, my husband»", opts, async () => {
  const r = await read("My brother William Valdorin was born and raised in Cork. William Valdorin moved from Cork to Melbourne in 2002. Frank Oravec, my husband, was born in Galway.");
  assert.ok(r.ev("William Valdorin", "born", "Cork") && r.ev("William Valdorin", "moved-to", "Melbourne", 2002));
  assert.ok(r.roles("Frank Oravec").every((x) => x === "spouse"), "Frank is the husband: " + JSON.stringify(r.roles("Frank Oravec")));
});
