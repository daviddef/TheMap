/* A STORY TOLD THE WAY A POST TELLS IT. David's own words:
     «my father mirko comes from senj, croatia. he married my mother in 1980. he was born in 1951 to mirko and milica. milca was from senj, but mirko was from crikvenica.
      my grandfather mirko was born in 1925.»
   The page read «to mirko» as a village, made the writer's mother "Mirko (Poreč)", lost both grandparents and gave the father his grandfather's birth year.
   story-kin.js says who is whose parent in the explicit words the reader already handles; these hold the rewrite, and the reader's answer on it. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const K = (() => { const m = { exports: {} }; new Function("module", src("story-kin.js"))(m); return m.exports; })();
const A = (() => { const m = { exports: {} }; new Function("module", src("atlas-summary.js"))(m); return m.exports; })();
const F = (() => { const m = { exports: {}, deps: { summary: A } }; new Function("module", src("story-engine.js"))(m); return m.exports; })();

const GIVEN = /^(?:mirko|milica|maria|josip|anna|marija)$/i;
const isGiven = (w) => GIVEN.test(w);
const POST = "my father mirko comes from senj, croatia. he married my mother in 1980. he was born in 1951 to mirko and milica. milca was from senj, but mirko was from crikvenica. my grandfather mirko was born in 1925.";

test("the post: parents named in «born to», what is said of each joined to them, the grandfather not a third Mirko", () => {
  const r = K.rewrite(POST, isGiven);
  assert.equal(r.changed, true);
  assert.match(r.text, /he was born in 1951\./);
  assert.match(r.text, /his father Mirko was from crikvenica and was born in 1925\./);
  assert.match(r.text, /his mother Milica was from senj\./);
  assert.doesNotMatch(r.text, /to mirko and milica/i);
  assert.equal((r.text.match(/his father Mirko/g) || []).length, 1, "one grandfather Mirko, not two");
  assert.ok(r.notes.length >= 3, "the page says what it understood");
});

test("«he married my mother», said of my father, is «his wife» (the reader took «my mother» as the teller's own line and dropped the father's journey)", () => {
  assert.match(K.rewrite("my father mirko comes from senj. he married my mother in 1980.", isGiven).text, /he married his wife in 1980/);
  assert.match(K.rewrite("my mother maria was born in Senj. she married my father in 1950.", isGiven).text, /she married her husband in 1950/);
});

test("the writer's own parents: «I was born in 1980 to mirko and marija» -> my father, my mother", () => {
  const r = K.rewrite("I was born in 1980 to Mirko and Marija.", isGiven);
  assert.match(r.text, /my father is Mirko/);
  assert.match(r.text, /my mother is Marija/);
});

test("a mother's parents are hers: «my mother Maria was born in 1955 to Josip and Anna»", () => {
  const r = K.rewrite("My mother Maria was born in 1955 to Josip and Anna. Anna was from Zagreb.", isGiven);
  assert.match(r.text, /her father is Josip/);
  assert.match(r.text, /her mother Anna was from zagreb/i);
});

test("one slipped letter in a name is typing, not a spelling", () => {
  assert.equal(K.same("milca", "Milica"), true);
  assert.equal(K.same("Mirko", "Ivo"), false);
  assert.equal(K.same("Marko", "Marka"), false, "short names must match exactly");
});

test("a sentence that is not about parents is left exactly as written", () => {
  for (const t of ["I want to go to mirko and see him.", "He was born to go places.", "my grandfather came from Senj in 1905 and married Anna."]) {
    const r = K.rewrite(t, isGiven);
    assert.equal(r.changed, false, t);
    assert.equal(r.text, t);
  }
});

test("the reader, on the rewritten post: father from Senj born 1951, grandparents with their towns, nobody from a village called Mirko", () => {
  let n = 0;
  const P = (nm, cc, x, y) => ({ i: nm.toLowerCase() + "-" + cc.toLowerCase() + "-" + (++n), n: nm, cc, c: 5, x, y });
  const rows = [P("Senj", "HR", 14.9, 45), P("Crikvenica", "HR", 14.69, 45.17), P("Poreč", "HR", 13.6, 45.23), P("Mirko", "HR", 15.5, 45.3)];
  const given = ["Mirko", "Milica"].map((n) => ({ canon: n, id: n.toLowerCase(), langs: { english: [{ form: n, status: "same" }] } }));
  const ctx = { map: A.buildMap(rows), given: A.buildGiven(given), skip: {}, countries: { HR: "Croatia" } };
  const t = K.rewrite(POST, isGiven).text;
  const p = F.parseStory(t, ctx, null);
  assert.equal(p.rel, "father");
  assert.equal(p.born, 1951, "the father's year, not his father's 1925 and not a guess");
  assert.deepEqual(p.stops.map((s) => s.row.n), ["Senj"]);
  const kin = Object.fromEntries((p.kin || []).map((k) => [k.key, k]));
  assert.equal(kin.FF && kin.FF.name, "Mirko");
  assert.equal(kin.FF.stops[0].row.n, "Crikvenica");
  assert.equal(kin.FM && kin.FM.name, "Milica");
  assert.equal(kin.FM.stops[0].row.n, "Senj");
  const all = [].concat(p.stops.map((s) => s.row.n), (p.kin || []).flatMap((k) => k.stops.map((s) => s.row.n)), (p.people || []).map((x) => x.place && x.place.row.n));
  assert.ok(!all.includes("Poreč") && !all.includes("Mirko"), "no invented place");
  assert.ok(!(p.people || []).some((x) => /wife|spouse/.test(x.role) && /^his$/i.test(x.name || "")), "the wife is not called «His»");
});

test("a married sentence does not hide a year the story told: «he married in 1980» before «born in 1951»", () => {
  const rows = [{ i: "senj-hr-1", n: "Senj", cc: "HR", c: 5, x: 14.9, y: 45 }];
  const given = [{ canon: "Mirko", id: "mirko", langs: { english: [{ form: "Mirko", status: "same" }] } }];
  const ctx = { map: A.buildMap(rows), given: A.buildGiven(given), skip: {}, countries: { HR: "Croatia" } };
  const p = F.parseStory(K.rewrite("my father mirko comes from senj, croatia. he married my mother in 1980. he was born in 1951.", isGiven).text, ctx, null);
  assert.equal(p.born, 1951);
  assert.deepEqual(p.stops.map((s) => s.row.n), ["Senj"]);
});

/* A GENEALOGY POST (17 Dec 2026): a couple, then each of them with «His parents were A (son of B) and C», «His siblings were X (…), Y (…) and Z», a letters section and
   a list of the descendants the writer wants. Invented names throughout: the real post named real people. */
const GEN = /^(?:ivan|filomena|josip|kata|matija|vicko|lucija|mare|ljudevit|mirko|rafael|tonka|marica|antun|davor)$/i;
const isGen = (w) => GEN.test(w);
const POST2 = [
  "🇭🇷🇲🇽 Looking for descendants of the Kovac and Horvat families of Stari Grad",
  "My great-great-grandparents, Ivan Kovac and Filomena Horvat, left Stari Grad and settled in Cusco, Peru.",
  "👤 Ivan Kovac was baptized in Stari on 12 May 1861. His parents were Josip Kovac (son of Antun) and Jela Babic. His siblings were Tomo (lived in Stari with his wife Mare), Stipe \"Viska\" (a professor at the Senj Gymnasium) and Sanja (married a Novak).",
  "👤 Filomena Horvat was born in 1866. Her parents were Tomo Horvat and Jela Marinic. Her siblings were Zvonko (a merchant in Stari), Branko (lived in Gospic, Lika), Ivan, Teo, Dora (married a Tomic) and Vesna (married a Peric).",
  "They married around 1884 in Stari and emigrated to Peru sometime after 1892. Filomena died around 1930–1931.",
  "✉️ The letters:",
  "• 1969: Pero Babic of Stari gathered the family and sent the names of relatives living in Stari, Zagreb, Opatija, Rijeka, Canada, as well as in France and Australia.",
  "🔎 I'm looking for descendants of:",
  "",
  "• Zvonko Horvat and Marija Bile: Vladimir, Eduard, Anton",
  "",
  "• Branko Horvat: Tomislav, Zeljko, Vesna",
].join("\n");

test("a post about a couple: the man is the subject, his wife is his wife, «They» is the two of them", () => {
  const r = K.rewrite(POST2, isGen);
  assert.match(r.text, /My great-great-grandfather Ivan Kovac left Stari Grad and settled in Cusco, Peru\. His wife was Filomena Horvat\./);
  assert.match(r.text, /He married Filomena Horvat around 1884/);
  assert.match(r.text, /His wife Filomena died around 1930/);
  assert.doesNotMatch(r.text, /great-great-grandparents/);
});

test("a short place name is said in full once the post has named it, and a street is not a place", () => {
  const r = K.rewrite(POST2, isGen);
  assert.match(r.text, /baptized in Stari Grad on 12 May 1861/);
  assert.doesNotMatch(r.text, /\bNovi\b(?! Vinodolski)/);
  const st = K.rewrite("He was born in Cork in 1900. He lived in Cork Street.", isGen).text;
  assert.match(st, /born in Cork in 1900/, "Cork is not made into Cork Street");
});

test("«His parents were A (son of B) and C» is a father, a mother and a grandfather; of his wife, a father-in-law and a mother-in-law", () => {
  const r = K.rewrite(POST2, isGen);
  assert.match(r.text, /His father was Josip Kovac and his mother was Jela Babic\. His grandfather was Antun\./);
  assert.match(r.text, /His father-in-law was Tomo Horvat\. His mother-in-law was Jela Marinic\./);
});

test("«His siblings were X (…), Y (…) and Z» is one sentence for each, with what is said of each kept to that one", () => {
  const r = K.rewrite(POST2, isGen);
  assert.match(r.text, /His brother Tomo lived in Stari Grad with his wife Mare\./);
  assert.match(r.text, /His brother Stipe "Viska" was a professor at the Senj Gymnasium\./);
  assert.match(r.text, /His sister Sanja married a Novak\./);
  assert.match(r.text, /Her brother Zvonko was a merchant in Stari Grad\./);
  assert.match(r.text, /Her brothers were Ivan and Teo\./, "nothing said of them: the list wording the reader already handles");
  assert.match(r.text, /Her sister Dora married a Tomic\. Her sister Vesna married a Peric\./);
});

test("the descendants the writer is looking for, and where relatives live, are taken out of the reading, and the page says so", () => {
  const r = K.rewrite(POST2, isGen);
  assert.doesNotMatch(r.text, /Vladimir, Eduard|Tomislav/);
  assert.match(r.text, /looking for descendants of:/i, "the heading stays in the writer's words");
  assert.doesNotMatch(r.text, /relatives living in Stari/);
  assert.ok(r.notes.some((n) => /descendants the writer is looking for/.test(n)));
  assert.ok(r.notes.some((n) => /places\): where other people live/.test(n)));
});

test("an emoji opening a line is left out, so «👤 His wife…» still says whose wife", () => {
  const r = K.rewrite("👤 My father Josip was born in 1950.", isGen);
  assert.doesNotMatch(r.text, /👤/);
  assert.ok(r.notes.some((n) => /emoji/.test(n)));
});

test("the whole post, read: the man, his wife, his parents, his grandfather, nine siblings, and no village of relatives on his route", () => {
  const rows = ["Stari Grad", "Cusco", "Zagreb", "Opatija", "Rijeka", "Canada", "Senj", "Gospic", "Peru"].map((n, i) => ({ i: "p" + i, n, cc: "HR", c: 5, x: 14 + i, y: 45 }));
  const given = ["Ivan", "Filomena", "Josip", "Jela", "Tomo", "Stipe", "Sanja", "Mare", "Zvonko", "Branko", "Teo", "Dora", "Vesna", "Antun"].map((c) => ({ canon: c, id: c.toLowerCase(), langs: { english: [{ form: c, status: "same" }] } }));
  const ctx = { map: A.buildMap(rows), given: A.buildGiven(given), skip: {}, countries: { HR: "Croatia" } };
  const p = F.parseStory(K.rewrite(POST2, isGen).text, ctx, null);
  assert.equal(p.name, "Ivan Kovac");
  assert.match(p.rel, /great-great-grandfather/);
  const roles = (p.people || []).map((x) => x.role + ":" + x.name);
  assert.ok(roles.includes("father:Josip Kovac") && roles.includes("mother:Jela Babic") && roles.includes("spouse:Filomena Horvat"), roles.join(", "));
  const named = [].concat((p.siblings || []).map((x) => x.name), (p.others || []).filter((x) => /brother|sister/.test(x.kin)).map((x) => x.name));
  for (const n of ["Tomo", "Stipe", "Sanja", "Zvonko", "Branko", "Ivan", "Teo", "Dora", "Vesna"]) assert.ok(named.includes(n), n + " is named as a brother or sister");
  assert.ok(!(p.others || []).some((x) => /brother-in-law/.test(x.kin) && x.name === "Ivan"), "Ivan the brother is not made a brother-in-law");
  const route = p.stops.map((s) => s.row.n);
  for (const n of ["Zagreb", "Opatija", "Rijeka", "Canada"]) assert.ok(!route.includes(n), n + " is where a relative lives, not where he went");
  assert.ok(!p.occupation, "the brother's profession is not his");
});

test("text that is not a genealogy post is left exactly as it was", () => {
  const plain = "My father Josip was born in Senj in 1950. He had two brothers.";
  assert.equal(K.rewrite(plain, isGen).text, plain);
});

test("a post about a couple is two stories: his, and hers with her own parents, brothers and sisters and her husband", () => {
  const ps = K.people(POST2, isGen);
  assert.deepEqual(ps.map((x) => x.label), ["Ivan Kovac", "Filomena Horvat"]);
  assert.match(ps[0].text, /Ivan Kovac was baptized in Stari on 12 May 1861\. His parents were Josip Kovac/, "his story keeps his own paragraph");
  assert.doesNotMatch(ps[0].text, /Filomena Horvat was born|Her parents|Her siblings|Filomena died|a merchant/, "her paragraph and what is said of her by name are hers, not his");
  assert.match(ps[0].text, /My great-great-grandparents, Ivan Kovac and Filomena Horvat/, "the couple is still named");
  assert.match(ps[1].text, /^My great-great-grandmother Filomena Horvat left Stari Grad and settled in Cusco, Peru\. Her husband was Ivan Kovac\. She was born in 1866\./);
  assert.match(ps[1].text, /She married Ivan Kovac around 1884 in Stari and emigrated to Peru/);
  assert.match(ps[1].text, /She died around 1930/);
  assert.doesNotMatch(ps[1].text, /Josip|Antun/, "his parents are not hers");
});

test("a post without a paragraph for the wife, or without a couple, is one story", () => {
  assert.equal(K.people("My great-great-grandparents, Ivan Kovac and Filomena Horvat, left Senj and settled in Lima.", isGen), null);
  assert.equal(K.people("My father Josip was born in Senj in 1950. His siblings were Marko and Ana.", isGen), null);
});

test("her story, read: her parents are her father and mother, her husband is Ivan, her years are hers", () => {
  const rows = ["Stari Grad", "Cusco", "Zagreb", "Gospic"].map((n, i) => ({ i: "p" + i, n, cc: "HR", c: 5, x: 14 + i, y: 45 }));
  const given = ["Ivan", "Filomena", "Matija", "Jela", "Kata", "Zvonko", "Branko", "Dora", "Vesna", "Teo"].map((c) => ({ canon: c, id: c.toLowerCase(), langs: { english: [{ form: c, status: "same" }] } }));
  const ctx = { map: A.buildMap(rows), given: A.buildGiven(given), skip: {}, countries: { HR: "Croatia" } };
  const her = K.people(POST2, isGen)[1].text;
  const p = F.parseStory(K.rewrite(her, isGen).text, ctx, null);
  assert.equal(p.name, "Filomena Horvat");
  assert.match(p.rel, /great-great-grandmother/);
  assert.equal(p.born, 1866);
  const roles = (p.people || []).map((x) => x.role + ":" + x.name);
  assert.ok(roles.includes("father:Tomo Horvat") && roles.includes("mother:Jela Marinic") && roles.includes("spouse:Ivan Kovac"), roles.join(", "));
  const named = [].concat((p.siblings || []).map((x) => x.name), (p.others || []).filter((x) => /brother|sister/.test(x.kin)).map((x) => x.name));
  for (const n of ["Zvonko", "Branko", "Ivan", "Teo", "Dora", "Vesna"]) assert.ok(named.includes(n), n);
  assert.ok(!roles.some((r) => /in-law/.test(r)), "her parents are not in-laws in her own story");
});

test("the page reads the picked person's own story, the first one too (his story leaves out hers)", () => {
  const page = src("story-page.js");
  assert.match(page, /if \(ps && ps\[pickWho\]\) t = ps\[pickWho\]\.text;/);
  assert.doesNotMatch(page, /pickWho > 0 && ps\[pickWho\]/, "the first person was left on the whole post, so her family and her death showed under him");
});
