/* STORIES OF EVERY SHAPE. David asked for the story reader to be tried on made-up stories: odd ones, ones with gaps, with and without dates,
   trades, names, places. Each story below is one that went wrong, or one that must stay right; the fixture holds the places a story would
   name AND the look-alikes that once came back instead (Young County for "died young", Miner County for "a coal miner", South March for a
   month, Three Rivers for "three boys", Lincoln for a man called Abraham). The same stories were also run against the real gazetteer; the
   ones that still fail there are listed in docs/story-reading-gaps-2026-11-09.md, not hidden. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const A = (() => { const m = { exports: {} }; new Function("module", src("atlas-summary.js"))(m); return m.exports; })();
const F = (() => { const m = { exports: {}, deps: { summary: A } }; new Function("module", src("story-engine.js"))(m); return m.exports; })();

let k = 0;
const P = (n, cc, x, y, extra) => Object.assign({ i: n.toLowerCase().replace(/[^a-z]+/g, "-") + "-" + cc.toLowerCase() + "-" + (++k), n, cc, c: 5, x, y }, extra || {});
const rows = [
  P("Cork", "IE", -8.47, 51.9), P("Dublin", "IE", -6.26, 53.35, { c: 30 }), P("Dublin", "CA", -80.4, 43.6, { c: 0 }), P("Galway", "IE", -9.05, 53.27),
  P("Boston", "US", -71.06, 42.36, { c: 40 }), P("South Boston", "US", -71.04, 42.33, { c: 0 }), P("New York", "US", -74, 40.71, { c: 50 }), P("Brooklyn", "US", -73.95, 40.65),
  P("Chicago", "US", -87.6, 41.88), P("Pennsylvania", "US", -77.2, 40.9, { c: 0 }), P("Springfield", "US", -89.65, 39.8), P("Leeds", "GB", -1.55, 53.8), P("Hull", "GB", -0.34, 53.74),
  P("Liverpool", "GB", -2.99, 53.4), P("Dundee", "GB", -2.97, 56.46), P("Naples", "IT", 14.27, 40.85), P("Florence", "IT", 11.25, 43.77), P("Siena", "IT", 11.33, 43.32),
  P("Udine", "IT", 13.23, 46.06), P("Trieste", "IT", 13.77, 45.65), P("Verona", "IT", 10.99, 45.44), P("Zagreb", "HR", 15.98, 45.81), P("Senj", "HR", 14.9, 45), P("Karlovac", "HR", 15.55, 45.49),
  P("Riga", "LV", 24.1, 56.95), P("Berlin", "DE", 13.4, 52.52), P("Brisbane", "AU", 153.02, -27.47), P("Perth", "AU", 115.86, -31.95), P("Sydney", "AU", 151.2, -33.87),
  P("Buenos Aires", "AR", -58.38, -34.6), P("Johannesburg", "ZA", 28.04, -26.2), P("Harare", "ZW", 31.05, -17.83),
  /* the look-alikes */
  P("Young County", "US", -98.7, 33.2, { c: 0, v: 50 }), P("Miner County", "US", -97.6, 44, { c: 0, v: 50 }), P("Miller County", "US", -92.4, 38.2, { c: 0, v: 50 }), P("Mill", "NL", 5.8, 51.7, { c: 0 }),
  P("Fall River County", "US", -103.5, 43.2, { c: 0 }), P("Three Rivers", "US", -85.6, 41.9, { c: 0 }), P("South March", "CA", -75.9, 45.3, { c: 0 }), P("Small Isles", "GB", -6.3, 56.9, { c: 0 }),
  P("Lincoln", "US", -96.7, 40.8, { c: 0 }), P("Washington", "US", -77, 38.9, { c: 0 }), P("South Jordan", "US", -111.9, 40.5, { c: 0 }), P("Roden", "NL", 6.4, 53.1, { c: 0 }), P("Richmond County", "US", -77, 38, { c: 0 }),
  P("Ellis County", "US", -96.8, 32.4, { c: 0 }), P("Augusta", "US", -69.8, 44.3, { c: 0 }),
  /* the US villages that shadow a world city, and a state that is also a given name */
  P("Alexandria", "US", -77.05, 38.8, { c: 0, v: 139 }), P("Warsaw", "US", -85.85, 41.24, { c: 0, v: 3 }), P("Athens", "US", -83.4, 33.95, { c: 0, v: 112 }), P("Virginia", "US", -78.5, 37.5, { c: 0, v: 1800 }), P("Georgia", "US", -83.5, 32.7, { c: 0, v: 7000 }),
];
const given = [["Marco"], ["Lucia"], ["Ivan"], ["Anton"], ["Giovanni"], ["Maria"], ["Florence"], ["Victoria"], ["Sydney"], ["Charlotte"], ["Johan"], ["Abraham"], ["George"], ["Anna"], ["Cheryl"], ["Virginia"], ["Georgia"], ["Sean"], ["Nora"], ["Thomas"]]
  .map(([n]) => ({ canon: n, id: n.toLowerCase(), langs: { english: [{ form: n, status: "same" }] } }));
const countries = { IE: "Ireland", GB: "United Kingdom", US: "United States of America", IT: "Italy", HR: "Croatia", AU: "Australia", ZA: "South Africa", DE: "Germany", LV: "Latvia", AR: "Argentina", ZW: "Zimbabwe" };
const ctx = { map: A.buildMap(rows), given: A.buildGiven(given), skip: {}, countries };

const places = (p) => {
  if (p.stops && p.stops.length) return p.stops.map((s) => s.row.n);
  const o = [];
  (p.kin || []).forEach((kk) => kk.stops.forEach((x) => o.push(x.row.n)));
  (p.people || []).forEach((pe) => (pe.events || []).forEach((e) => { if (e.place && o.indexOf(e.place.row.n) < 0) o.push(e.place.row.n); }));
  return o;
};
const years = (p) => (p.stops || []).map((s) => s.year);

/* [text, places in order]: the look-alikes must NOT appear */
const PLACES = [
  ["My grandfather was born in Cork in 1900 and moved to Boston in 1923.", ["Cork", "Boston"]],
  ["My grandmother came from Naples and ended up in New York.", ["Naples", "New York"]],
  ["My great grandfather was called Anton Kovac and he died young.", []],
  ["I know nothing about my family.", []],
  ["", []],
  ["1923", []],
  ["My grandfather was a stonemason from Cork who moved to Boston in 1923.", ["Cork", "Boston"]],
  ["He worked as a coal miner in Pennsylvania.", ["Pennsylvania"]],
  ["My great-grandmother was a seamstress in Trieste.", ["Trieste"]],
  ["My grandfather had seven children, three boys and four girls.", []],
  ["My grandfather was a miller in a mill near the river on a hill by the church.", []],
  ["He was born in March and married in June, then went to Augusta.", ["Augusta"]],
  ["Born 12 March 1930 in Leeds.", ["Leeds"]],
  ["My grandfather Johan Berlin came from Riga.", ["Riga"]],
  ["Abraham Lincoln was my grandfather's friend in Springfield.", ["Springfield"]],
  ["My father George Washington Smith was born in Richmond County.", ["Richmond County"]],
  ["My grandmother Florence was born in Leeds in 1910.", ["Leeds"]],
  ["My mother Charlotte grew up in Dundee.", ["Dundee"]],
  ["My grandfather was not born in Cork, he was born in Galway.", ["Galway"]],
  ["He never went to Boston but his brother did.", []],
  ["Cork, Dublin, Liverpool, Boston.", ["Cork", "Dublin", "Liverpool", "Boston"]],
  ["He lived in Cork, Dublin, Liverpool and Boston.", ["Cork", "Dublin", "Liverpool", "Boston"]],
  ["He died in Boston. He had been born in Cork.", ["Cork", "Boston"]],
  ["MY GRANDFATHER CAME FROM UDINE TO BRISBANE IN 1950", ["Udine", "Brisbane"]],
  ["my grandfather came from udine to brisbane in 1950", ["Udine", "Brisbane"]],
  ["grandad born cork 1900 left 1923 boston never came back", ["Cork", "Boston"]],
  ["Mio nonno nacque a Udine nel 1900 e si trasferì a Buenos Aires nel 1925.", ["Udine", "Buenos Aires"]],
  ["Moj djed je rođen u Senj 1880. godine.", ["Senj"]],
  ["Moj djed je rođen u Senju 1880. godine.", ["Senj"]],
  ["Ivan \"Johnny\" Horvat was born in Senj.", ["Senj"]],
  ["The Horvat brothers, Ivan and Petar, left Senj in 1905.", ["Senj"]],
  ["He lived at 1923 Main Street in Cork.", ["Cork"]],
  ["He\u00a0was\u00a0born\u00a0in\u00a0Cork\u200b.", ["Cork"]],
  ["Born in Cork in 1900. He died in Boston.", ["Cork", "Boston"]],
  ["<script>alert(1)</script> My grandfather lived in <b>Cork</b>.", ["Cork"]],
  ["See https://www.example.com/cork for my grandfather from Perth.", ["Perth"]],
  ["\"My dad always said we came from Galway,\" she said, \"and then Boston.\"", ["Galway", "Boston"]],
  ["My father was from Cork. My mother was from Naples.", ["Cork", "Naples"]],
  /* Florence is also a first name: it must still be read as where he was born. Her Siena is on her own card, not on his journey (checked below). */
  ["My father Marco was born in Florence in 1930. My mother Lucia was born in Siena in 1934. They married in 1955.", ["Florence"]],
  ["My grandfather was born in Cork. My grandfather died in Boston.", ["Cork", "Boston"]],
  ["My grandfather lived in Cork. ".repeat(60), ["Cork"]],
];
PLACES.forEach(([text, want], i) => {
  test("story " + (i + 1) + ": " + (text.slice(0, 60).replace(/\n/g, " ") || "(empty)") + "  →  " + JSON.stringify(want), () => {
    const got = places(F.parseStory(text, ctx));
    const uniq = got.filter((n, j) => got.indexOf(n) === j);
    assert.deepEqual(uniq, want);
  });
});

test("years beside places, written as '45 or with c., are theirs", () => {
  assert.deepEqual(years(F.parseStory("He left Dublin in '45 for Liverpool.", ctx)), [1945, null]);
  assert.deepEqual(years(F.parseStory("Born 3/4/1951 in Leeds and died 2/2/2010 in Hull.", ctx)), [1951, 2010]);
  assert.deepEqual(years(F.parseStory("Lived in Leeds 1930-1950 and then Hull 1950-1970.", ctx)).slice(0, 2), [1930, 1950]);
});

test("a trade the story gives is kept as told, and is never a place", () => {
  assert.deepEqual(F.parseStory("My grandfather was a stonemason from Cork.", ctx).occupations, ["stonemason"]);
  assert.deepEqual(F.parseStory("Giovanni Bianchi, farmer, born Udine 1890.", ctx).occupations, ["farmer"]);
  assert.deepEqual(F.parseStory("My grandfather came from Cork.", ctx).occupations, []);
});

test("a name given after married is the wife, and the person the story is about is still there", () => {
  const p = F.parseStory("He married Anna Horvat in Karlovac in 1925.", ctx);
  const sp = p.people.find((x) => x.role === "spouse");
  assert.equal(sp.name, "Anna Horvat");
  assert.ok(p.people.some((x) => x.role === "self" && x.unnamed));
  assert.deepEqual(places(p), ["Karlovac"]);
});

test("my father Marco / my mother Lucia are named, and 'was from' is not a name", () => {
  const a = F.parseStory("My father Marco was born in Florence in 1930. My mother Lucia was born in Siena in 1934.", ctx);
  assert.equal(a.name, "Marco");
  assert.equal(a.people.find((x) => x.role === "spouse").name, "Lucia");
  const b = F.parseStory("My father was from Cork. My mother was from Naples.", ctx);
  assert.ok(!b.people.some((x) => /from/i.test(x.name)), "nobody is called From");
  assert.equal(b.people.filter((x) => x.role === "father" || x.role === "mother").length, 2);
});

test("a long story is read in a moment, not seconds", () => {
  const t = "My grandfather Giovanni was born in Udine in 1890. He worked as a farmer. In 1912 he emigrated to Buenos Aires with his wife Maria. ".repeat(150);
  const t0 = Date.now(); F.parseStory(t, ctx);
  /* A guard against a runaway (quadratic) read, not a benchmark: ~0.4 s on a laptop, and it measured 2 s on a busy shared CI runner,
     which failed a whole deploy. 6 s still catches a read that has gone quadratic. */
  assert.ok(Date.now() - t0 < 6000, "took " + (Date.now() - t0) + " ms");
});

/* ---- the person, as told: looks, loves, character, marriages, hard times, weather, and how they died, kept in the story's words ---- */
const life = (t) => F.parseStory(t, ctx).life;
const groupOf = (lf, k) => (lf.groups.find((g) => g.key === k) || { items: [] }).items;

test("the grandfather from Senj who loved ice cream: every kind of detail is kept, as told, under its own heading", () => {
  const lf = life("My grandfather from Senj loved ice cream and had dark hair and was always a world class runner that loved his family but got married twice, and the second wife divorced him and took his money and he got angry and went to jail. One day he met his third wife in a huge snow storm after she slipped and it was love at first sight.");
  assert.deepEqual(groupOf(lf, "looks"), ["Had dark hair"]);
  assert.deepEqual(groupOf(lf, "loves"), ["Loved ice cream", "Loved his family"]);
  assert.ok(groupOf(lf, "character").some((x) => /world class runner/.test(x)));
  assert.ok(groupOf(lf, "character").some((x) => /angry/.test(x)));
  assert.ok(groupOf(lf, "romance").some((x) => /second wife divorced him/.test(x)));
  assert.ok(groupOf(lf, "romance").some((x) => /love at first sight/.test(x)));
  assert.ok(groupOf(lf, "hard").some((x) => /jail/i.test(x)) && groupOf(lf, "hard").some((x) => /took his money/i.test(x)));
  assert.ok(groupOf(lf, "world").some((x) => /snow storm/.test(x)));
  assert.equal(lf.married, 3, "married twice, then a third wife");
});

test("how they died: the cause, the year and the age are read as told, and a death is never invented", () => {
  const cases = [
    ["My grandfather died of tuberculosis in Trieste in 1921.", "tuberculosis", 1921, null],
    ["My grandmother died in childbirth in Senj in 1932, aged 29.", "childbirth", 1932, 29],
    ["She died from the Spanish flu in Brisbane in 1919.", "spanish flu", 1919, null],
    ["He died of a heart attack in Perth in 1975, aged 62.", "heart attack", 1975, 62],
    ["He was killed in the war at Tobruk in 1942.", "killed in the war", 1942, null],
    ["My father was murdered in Johannesburg in 1988.", "murdered", 1988, null],
    ["Grandad died in 1950 after a long illness.", "a long illness", 1950, null],
  ];
  cases.forEach(([t, cause, year, age]) => {
    const d = life(t).died;
    assert.ok(d, t);
    assert.equal(d.cause, cause, t); assert.equal(d.year, year, t); assert.equal(d.age, age, t);
  });
  assert.equal(life("My grandfather was born in Cork in 1900 and moved to Boston in 1923.").died, null);
  assert.equal(life("").n, 0);
});

test("a person called From or Murdered is never made of 'my father was from Cork' or 'my father was murdered'", () => {
  const p = F.parseStory("My father was murdered in Johannesburg in 1988.", ctx);
  assert.ok(!p.people.some((x) => /murdered/i.test(x.name)));
});

test("words that only look like details are not details: a street called Warwick, a name called Firestone", () => {
  assert.deepEqual(life("My grandfather lived on Warwick Street and worked in a campsite near Boston.").groups.filter((g) => g.key === "hard"), []);
  assert.deepEqual(life("Their family name was Firestone and he came from Saint Paul.").groups.filter((g) => g.key === "world"), []);
});

/* ---- the gaps that were fixed on 9 Nov (docs/story-reading-gaps-2026-11-09.md) ---- */
test("a near miss is offered, never used: Brisban, Melborne in a list; a Croatian case ending is read (Senju is Senj)", () => {
  const p = F.parseStory("My grandfather came from Brisban and Melborne.", { ...ctx, map: A.buildMap(rows.concat([P("Melbourne", "AU", 144.96, -37.81)])) });
  assert.deepEqual(places(p), []);
  assert.deepEqual(p.suggest.map((x) => x.typed), ["Brisban", "Melborne"]);
  assert.deepEqual(p.suggest[0].options.map((o) => o.n), ["Brisbane"]);
  /* «u Senju» is the case Croatian puts Senj in, not a near miss: the ending is read, nothing is guessed that the index does not hold */
  const sj = F.parseStory("Moj djed je rođen u Senju 1880.", ctx);
  assert.deepEqual(places(sj), ["Senj"]);
  assert.deepEqual(sj.suggest, []);
  assert.deepEqual(F.parseStory("He came from Cork.", ctx).suggest, []);
});

test("a word that sits inside the names of several places is not a place (Friuli)", () => {
  const map = A.buildMap(rows.concat([P("Pozzuolo del Friuli", "IT", 13.2, 45.97, { c: 0, q: "Friuli Venezia" }), P("Cividale del Friuli", "IT", 13.43, 46.09, { c: 0, q: "Friuli Venezia" })]));
  const p = F.parseStory("My family are from Friuli, in the north of Italy.", { ...ctx, map });
  assert.ok(!places(p).some((n) => /friuli/i.test(n)));
  assert.equal(p.suggest[0].kind, "partial");
});

test("a town the Atlas holds only in other countries is found through the gazetteer when the story names its state (Dublin, Ohio)", () => {
  const map = A.buildMap(rows.concat([P("Ohio", "US", -82.9, 40.4, { c: 0 })]));
  const want = F.gazWants("They settled in Dublin, Ohio.", map, ctx.given);
  assert.deepEqual(want, [{ ph: "dublin", ccs: ["US"] }]);
  assert.equal(F.gazMerge(map, want[0], [["Dublin", 40.1, -83.1, "US", []], ["Dublin", 53.3, -6.2, "IE", []]]), 1);
  const p = F.parseStory("They settled in Dublin, Ohio.", { ...ctx, map });
  assert.equal(p.stops[0].row.cc, "US");
  assert.deepEqual(F.gazWants("They settled in Cork.", map, ctx.given), []);
});

test("'he' goes to the person it can be: what a mother tells is about the man, and a mother is never 'he'", () => {
  const p = F.parseStory("I never met my grandfather. My mother told me he was born near Naples in 1898 and left for New York in 1921. After the war he moved to Brooklyn. He died in 1974.", ctx);
  const mo = p.people.find((x) => x.role === "mother");
  assert.deepEqual((mo.events || []).filter((e) => e.place), []);
  assert.deepEqual(places(p), ["Naples", "New York", "Brooklyn"]);
});

test("the spouse's name, three marriages, per-person trades and counts", () => {
  const p = F.parseStory("My grandfather from Senj got married twice and then a third time, and his third wife was Anna.", ctx);
  assert.ok(p.people.some((x) => /anna/i.test(x.name)));
  const q = F.parseStory("My dad was a fisherman in Cork and my mum was a nurse in Boston.", ctx);
  assert.deepEqual(q.people.filter((x) => x.occupation).map((x) => x.role + ":" + x.occupation).sort(), ["father:fisherman", "mother:nurse"]);
});

test("a place told twice is two stops, and a story told backwards keeps its order of telling", () => {
  assert.deepEqual(places(F.parseStory("He lived in Cork, left for Boston, and returned to Cork.", ctx)), ["Cork", "Boston", "Cork"]);
  assert.deepEqual(places(F.parseStory("He ended up in Perth. Before that he lived in Cork.", ctx)), ["Cork", "Perth"]);
});

test("a place is found by a name it was filed under (Fiume, Pola), the one with records first; a name that is only a word is left out", () => {
  const base = rows.concat([P("Fiume", "IT", 12.7, 45.9, { c: 0 }), P("Rijeka", "HR", 14.44, 45.33, { c: 69, i: "rijeka" }), P("Pola", "PH", 121.5, 14.2, { c: 0 }), P("Pula", "HR", 13.85, 44.87, { c: 40, i: "pula" })]);
  const map = A.buildMap(base);
  const n = F.aliasMerge(map, base, { fiume: ["rijeka"], pola: ["pula"], young: ["pula"], mill: ["pula"], missing: ["no-such-id"] }, ctx.given);
  assert.ok(n >= 2);
  const c = { ...ctx, map };
  assert.deepEqual(places(F.parseStory("My grandfather was born in Fiume in 1910 and his wife in Pola.", c)), ["Rijeka", "Pula"]);
  assert.equal(map.young, undefined);
  assert.equal(map.missing, undefined);
});

test("a country that no longer exists chooses among places of one name, and is no stop (Salisbury, Rhodesia)", () => {
  const base = rows.concat([P("Salisbury", "US", -80.5, 35.7, { c: 20 }), P("Harare", "ZW", 31.05, -17.83, { c: 0, i: "harare-zw" })]);
  const map = A.buildMap(base); F.aliasMerge(map, base, { salisbury: ["harare-zw"] }, ctx.given);
  const p = F.parseStory("He lived in Salisbury, Rhodesia until 1975.", { ...ctx, map, countries: { ...countries } });
  assert.deepEqual(places(p), ["Harare"]);
});

test("texting shorthand: 'frm', 'moved 2' and NYC read as from, to and New York", () => {
  assert.deepEqual(places(F.parseStory("gran frm leeds, moved 2 hull in 1950", ctx)), ["Leeds", "Hull"]);
  assert.deepEqual(places(F.parseStory("my grandad was born in Cork, emigrated to NYC 1912", ctx)), ["Cork", "New York"]);
});

test("a name that is also a given name, last in a plain list of places, is a place", () => {
  assert.deepEqual(places(F.parseStory("Places: Cork, Galway, Dublin, Sydney", ctx)), ["Cork", "Galway", "Dublin", "Sydney"]);
});

test("a wife who is from somewhere else keeps her own place, on her own card", () => {
  const p = F.parseStory("My mother Maria was born in Cork. She married Joe in Dublin. He was from Leeds.", ctx);
  const joe = (p.kin || []).filter((k) => k.key === "S")[0];
  assert.ok(joe && joe.stops.some((s) => s.row.n === "Leeds"), "Leeds is on the husband's card");
});

/* THE FAMILY TOLD WITH UNNAMED GRANDPARENTS. David's story: his father's parents have no name ("his mother was a singer ... his father"), and "they" is that couple. */
const kinStory = "my father ivan defranceski was from senj, croatia and move to johannesburg. his mother was a singer at a hotel in crikvenica, croatia and met his father there who was born in crikvenica. they moved to harare in rhodesia and then my dad moved to johannesburg and met my mum cheryl.";
const kinCtx = () => { const base = rows.concat([P("Crikvenica", "HR", 14.69, 45.18)]); return { ...ctx, map: A.buildMap(base), countries: { ...countries, ZW: "Zimbabwe" } }; };
const stopsOf = (p, key) => ((p.kin || []).filter((k) => k.key === key)[0] || { stops: [] }).stops.map((s) => s.row.n);

test("unnamed grandparents: 'his mother was a singer ... met his father there who was born in X' makes both, unnamed, with their places", () => {
  const p = F.parseStory(kinStory, kinCtx());
  const by = (r) => (p.people || []).filter((x) => x.key === r)[0];
  assert.ok(by("FM") && by("FF"), "Ivan's mother and father are on the tree: " + (p.people || []).map((x) => x.key).join());
  assert.equal(by("FM").name, "", "not named, and not given a name");
  assert.equal(by("FM").occupation, "singer", "kept as told");
  assert.equal(by("FM").role, "mother", "the subject's mother, as the card for any subject's parents says"); assert.equal(by("FF").role, "father");
  const ff = by("FF"); assert.ok(ff.events.some((e) => e.type === "born" && e.place && e.place.row.n === "Crikvenica"), "the father was born in Crikvenica");
  assert.equal(stopsOf(p, "FM")[0], "Crikvenica");
});

test("'they moved to Harare in Rhodesia' is the couple just introduced, not the teller's father", () => {
  const p = F.parseStory(kinStory, kinCtx());
  assert.deepEqual(stopsOf(p, "FM"), ["Crikvenica", "Harare"]);
  assert.deepEqual(stopsOf(p, "FF"), ["Crikvenica", "Harare"]);
  assert.ok(!places({ stops: p.stops }).includes("Harare"), "Ivan's own route does not borrow his parents' move");
  assert.deepEqual(places({ stops: p.stops }), ["Senj", "Johannesburg"], "and Johannesburg is said once");
});

test("'my dad ... met my mum Cheryl' still gives the father a wife named Cheryl, and the earlier readings hold", () => {
  const p = F.parseStory(kinStory, kinCtx());
  assert.ok((p.people || []).some((x) => x.role === "spouse" && x.name === "Cheryl"), "Cheryl is Ivan's wife");
  assert.equal(p.people.filter((x) => x.key === "F").length, 1, "Ivan is one person, not two");
});

test("grandparents who are named, or 'his parents moved', are read the same way", () => {
  const a = F.parseStory("My father is Ivan from Senj. His mother was Hedviga born in Zagreb and his father was Anton born in Zagreb. They moved to Harare.", kinCtx());
  assert.deepEqual(stopsOf(a, "FM"), ["Zagreb", "Harare"]); assert.deepEqual(stopsOf(a, "FF"), ["Zagreb", "Harare"]);
});

/* "has a mother X and a father Y", and "when my father was 3 they moved": David's own sentence, which drew a chart with a grandfather and no grandmother. */
const hasStory = "my father Ivan Defranceski has a mother Hedviga and a father Ivan . from Senj Croatia. when my father was around 3 they moved to Botswana, and later settled in Salisbury, Rhodesia.";
const hasCtx = () => { const base = rows.concat([P("Botswana", "BW", 24.7, -22.3), P("Salisbury", "ZW", 31.05, -17.83)]); return { ...ctx, map: A.buildMap(base), countries: { ...countries, BW: "Botswana", ZW: "Zimbabwe" } }; };

test("'has a mother Hedviga and a father Ivan' makes both parents of the man just named, with their own first names", () => {
  const p = F.parseStory(hasStory, hasCtx());
  const by = (r) => (p.people || []).filter((x) => x.key === r)[0];
  assert.ok(by("FM") && by("FF"), "his mother and his father: " + (p.people || []).map((x) => x.key).join());
  assert.equal(by("FM").name, "Hedviga"); assert.equal(by("FF").name, "Ivan");
  assert.equal(by("F").name, "Ivan Defranceski", "the man they belong to is one person, not three");
  assert.equal((p.people || []).length, 3, "nobody else is invented");
});

test("a stray ' .' before 'from Senj' still puts Senj on the grandfather just named", () => {
  const p = F.parseStory(hasStory, hasCtx());
  assert.equal(stopsOf(p, "FF")[0], "Senj");
});

test("'when my father was around 3 they moved to Botswana, and later settled in Salisbury' is the parents' move, and the child's too", () => {
  const p = F.parseStory(hasStory, hasCtx());
  assert.deepEqual(stopsOf(p, "FM"), ["Botswana", "Salisbury"]);
  assert.deepEqual(stopsOf(p, "FF"), ["Senj", "Botswana", "Salisbury"]);
  assert.deepEqual(places({ stops: p.stops }), ["Botswana", "Salisbury"], "the boy went with them");
});

test("'his mother was Hedviga and his father was Anton' still reads as before", () => {
  const p = F.parseStory("My father is Ivan from Senj. His mother was Hedviga born in Zagreb and his father was Anton born in Zagreb.", kinCtx());
  assert.deepEqual(stopsOf(p, "FM"), ["Zagreb"]); assert.deepEqual(stopsOf(p, "FF"), ["Zagreb"]);
});

/* David's longer family, 22 Nov 2026: a great-grandfather told by "Ivan seniors fathers name was anton", a family line that is not anybody's route, a child's own move
   after the family's, and the teller's own two children. */
const longStory = "my father Ivan Defranceski has a mother Hedviga from senj, croatia and a father Ivan who was from crikvenica, Croatia. His father came from a long line of defranceschi family who were from gologoriga croatia and originally cam from carnia, in northern italy. Ivan seniors fathers name was anton. when my father was around 3 they moved to Botswana, and later settled in Salisbury, Rhodesia, and when he was around 18 he moved to johannesburg, south africa. He met my mother cheryl there and they has 1 son. i then has 2 children, alessio and mateo. My fathers dad ivan died in senj croatia, and was a mechanic his whole life. his mother hedviga was a singer in a hotel.";
const longCtx = () => { const base = rows.concat([P("Crikvenica", "HR", 14.69, 45.18), P("Botswana", "BW", 24.7, -22.3), P("Salisbury", "ZW", 31.05, -17.83), P("Carnia", "IT", 12.95, 46.4), P("Northern Cape", "ZA", 21, -29, { c: 0 })]); return { ...ctx, map: A.buildMap(base), countries: { ...countries, BW: "Botswana", ZW: "Zimbabwe" } }; };

test("'Ivan seniors fathers name was anton' is the great-grandfather, one step above the elder Ivan", () => {
  const p = F.parseStory(longStory, longCtx());
  const by = (r) => (p.people || []).filter((x) => x.key === r)[0];
  assert.equal(by("FFF") && by("FFF").name, "Anton", "Ivan senior's father");
  assert.equal(by("FF").name, "Ivan", "Anton did not take the grandfather's place");
  assert.equal(by("FF").occupation, "mechanic"); assert.ok(by("FF").events.some((e) => e.type === "died" && e.place.row.n === "Senj"));
});

test("a move told 'and when he was around 18 he moved to Johannesburg' is the son's alone, not his parents'", () => {
  const p = F.parseStory(longStory, longCtx());
  assert.deepEqual(places({ stops: p.stops }), ["Botswana", "Salisbury", "Johannesburg"]);
  assert.deepEqual(stopsOf(p, "FM"), ["Senj", "Botswana", "Salisbury"]);
  assert.deepEqual(stopsOf(p, "FF"), ["Crikvenica", "Botswana", "Salisbury", "Senj"], "a long line from Carnia is not a route he took; Senj is where he died, told as such");
});

test("'i then has 2 children, alessio and mateo' puts the teller's two children on the tree", () => {
  const p = F.parseStory(longStory, longCtx());
  assert.deepEqual((p.people || []).filter((x) => x.role === "child").map((x) => x.name), ["Alessio", "Mateo"]);
  assert.ok((p.people || []).some((x) => x.role === "spouse" && x.name === "Cheryl"), "Cheryl is still his wife");
});

/* "MY FATHER WAS A STRONG MAN, WITH BLUE EYES AND DARK HAIR. HE WAS BORN IN CROATIA. WHEN HE WAS YOUNGER HE HAD DIPTHERIA AND NEARLY DIED. he had a brother and sister , Robert and Ada."
   came back as Robert's story (his brother's name taken for his), with "As told: DIED" under How they died (he nearly died, and did not), no brother, no sister, and the
   illness nowhere. Siblings are people of their own; "nearly died" is a life that went on; an illness is kept, spelt properly, as told. */
const named = { ...ctx, given: A.buildGiven([["Ivan"], ["Robert"], ["Ada"], ["Anton"]].map(([n]) => ({ canon: n, id: n.toLowerCase(), langs: { english: [{ form: n, status: "same" }] } }))) };
const SHOUT = "MY FATHER WAS A STRONG MAN, WITH BLUE EYES AND DARK HAIR. HE WAS BORN IN CROATIA. WHEN HE WAS YOUNGER HE HAD DIPTHERIA AND NEARLY DIED.   he had a brother and sister , Robert and Ada. ";

test("brothers and sisters are kept, and their names are not the person's", () => {
  const p = F.parseStory(SHOUT, named, null);
  assert.equal(p.name, "", "the father is not called Robert");
  assert.deepEqual(p.siblings.map((x) => [x.rel, x.name, x.label]), [["brother", "Robert", "his brother"], ["sister", "Ada", "his sister"]]);
  const q = F.parseStory("My father Ivan was born in Senj. His brother Robert and sister Ada were born there too.", named, null);
  assert.equal(q.name, "Ivan");
  assert.deepEqual(q.siblings.map((x) => x.rel + " " + x.name), ["brother Robert", "sister Ada"]);
  const r = F.parseStory("I have a brother Robert. My father Ivan was born in Senj.", named, null);
  assert.equal(r.siblings[0].label, "your brother", "the teller's own brother is not the father's");
});

test("nearly died is not a death; an illness is kept, spelt properly, as told", () => {
  const p = F.parseStory(SHOUT, named, null);
  assert.equal(p.life.died, null, "nobody died in this story");
  assert.deepEqual(p.life.illness, ["diphtheria"], "DIPTHERIA is diphtheria");
  assert.equal(p.life.nearDeath, true);
  const health = p.life.groups.find((g) => g.key === "health");
  assert.ok(health && health.items.some((x) => /diptheria/i.test(x)), "the clause is kept in the words told, in sentence case, not in capitals");
  assert.ok(p.life.groups.every((g) => g.items.every((x) => x !== x.toUpperCase())), "capitals are told in sentence case");
  const d = F.parseStory("My grandfather nearly died of cholera in 1892, and died in 1930.", named, null);
  assert.equal(d.life.died && d.life.died.year, 1930, "a later real death is still read");
});

test("'then to rhodesia' is a stop, at Zimbabwe, named as the family named it; 'Salisbury, Rhodesia' stays Salisbury", () => {
  const bw = { ...ctx, countries: { ...countries, BW: "Botswana" }, map: A.buildMap(rows.concat([P("Gaborone", "BW", 25.9, -24.65)])) };
  const p = F.parseStory("my dad moved from croatia to botswana and then to rhodesia and then later to johannesburg and then to brisbane.", bw);
  assert.deepEqual(places({ stops: p.stops }), ["Croatia", "Botswana", "Rhodesia", "Johannesburg", "Brisbane"]);
  const q = F.parseStory("He lived in Salisbury, Rhodesia until 1975.", ctx);
  assert.ok(!places({ stops: q.stops }).includes("Rhodesia"), "the country name only chooses the place");
});

test("'my mother Cheryl who's grandfather was from Argentina' does not make the mother Argentine", () => {
  const p = F.parseStory("My dad was born in 1951 and moved from Senj, Croatia to Brisbane and then to Johannesburg. He married my mother Cheryl who's grandfather was from Argentina.", ctx);
  const mother = (p.people || []).filter((x) => x.role === "mother")[0];
  assert.ok(!mother || !mother.place, "the mother has no place from her grandfather's");
  assert.deepEqual((p.kin || []).filter((x) => /^(?:your |his )?mother$/.test(x.label || "")).map((x) => x.stops.length), [], "her own line has no stops; her grandfather's is a line of its own");
  /* and the plain form still reads: she is from there */
  const q = F.parseStory("My dad was born in Senj and moved to Brisbane. He married my mother Cheryl who was from Argentina.", ctx);
  const m2 = (q.people || []).filter((x) => x.role === "mother")[0];
  assert.ok(m2 && m2.place && m2.place.row.n === "Argentina" || (q.kin || []).some((x) => /mother/.test(x.label || "") && x.stops.some((s) => s.row.n === "Argentina")));
});

test("a mother's given name is read in lower case, and before a 'who's grandfather' clause", () => {
  for (const t of ["he married my mother cheryl who's grandfather was from Argentina.", "He married my mother Cheryl whose grandfather was from Argentina.", "he married my mother cheryl who was from Argentina.", "he married my mother cheryl."]) {
    const p = F.parseStory("My dad was born in 1951 and moved from Senj, Croatia to Brisbane. " + t, ctx);
    const mother = (p.people || []).filter((x) => x.role === "mother")[0];
    assert.equal(mother && mother.name, "Cheryl", t);
  }
  /* a lower-case word that is not a given name is not taken for one */
  const q = F.parseStory("My dad was born in Senj and moved to Brisbane. He married my mother worked in Perth.", ctx);
  assert.ok(!(q.people || []).some((x) => x.name === "Worked"));
});

test("'my father was named Ivan Kovač' gives the father his name and surname (not the word 'named')", () => {
  const p = F.parseStory("My dad was born in 1951 in Senj. He married my mother Cheryl. My father was named Ivan Kovač. He worked as a stonemason.", ctx);
  const fa = (p.people || []).filter((x) => x.role === "father")[0];
  assert.ok(fa && fa.name === "Ivan Kovač", fa && fa.name);
});

/* "My mother Ana was born in Split. My father died in 1999 in Brisbane.": the teller's own two parents, each told with "my". The page is the teller's family; the
   first parent told is not "the subject" because they came first, and a sentence about the other one does not change who it is about. Both named is the one
   reading that follows the first (story 33). */
test("the teller's two parents, one named, are a family told from the middle, and a sentence about the other changes nothing", () => {
  const base = "My mother Ana was born in Split in 1925. My father was born in Senj in 1920.";
  const a = F.parseStory(base, named, null), b = F.parseStory(base + " My father died in 1999 in Brisbane.", named, null);
  assert.equal(a.rel, ""); assert.equal(b.rel, "", "adding the father's death does not make the page his, or hers");
  assert.deepEqual((b.people || []).map((x) => x.role), (a.people || []).map((x) => x.role));
  const f = (b.kin || []).find((k) => /father/.test(k.label));
  assert.deepEqual(f.stops.map((x) => [x.row.n.replace(/ \(.*/, ""), x.year]), [["Senj", 1920], ["Brisbane", 1999]], "his death place is on his line, at the year told");
  const c = F.parseStory("My father Ivan was born in Senj in 1920. My mother Ana was born in Split in 1925.", named, null);
  assert.equal(c.name, "Ivan", "both parents named: the first is the one the page follows");
});

const parse = (t) => F.parseStory(t, ctx);

/* 23 Nov 2026: the reader's weaknesses that the stress harness (node site/test/stress/run.mjs) found against the real gazetteer */
test("Alexandria, Warsaw and Athens, with nothing pointing to the US, are the cities; a state after a town keeps the US reading", () => {
  const p = parse("my great grandmother was born in Alexandria in 1890 and died in Warsaw");
  assert.deepEqual(p.stops.map((s) => s.row.n + "/" + s.row.cc), ["Alexandria/EG", "Warsaw/PL"]);
  assert.ok(p.stops[0].alts.some((r) => r.cc === "US"), "the US village stays one tap away");
  assert.equal(parse("my grandfather was born in Athens").stops[0].row.cc, "GR");
  const ga = parse("my grandfather lived in Athens, Georgia");
  assert.deepEqual([ga.stops.map((s) => s.row.n + "/" + s.row.cc), ga.name], [["Athens/US"], ""]);
  const va = parse("she was born in Alexandria, Virginia");
  assert.deepEqual([va.stops.map((s) => s.row.n + "/" + s.row.cc), va.name], [["Alexandria/US"], ""]);
});

test("a given name that is also a place, written only after in / at / from, is the place and not the person", () => {
  const p = parse("My father lived in Sydney.");
  assert.deepEqual([p.stops.map((s) => s.row.n), p.name, p.rel], [["Sydney"], "", "father"]);
  assert.equal(parse("My great aunt Victoria lived in Sydney.").name, "Victoria");
});

test("'my husband Tom ... his father Sean' is the husband's father: the teller's own relation is not 'father', and Sean is not the subject", () => {
  const p = parse("my husband Thomas was born in Galway. his father Sean was born in Cork and his mother Nora came from Dublin");
  assert.equal(p.rel, "");
  assert.notEqual(p.name, "Sean");
  assert.deepEqual(p.stops.map((s) => s.row.n), ["Galway", "Cork", "Dublin"]);
  const q = parse("My father Marco was born in Florence. His father Ivan was born in Siena.");
  assert.deepEqual([q.rel, q.name], ["father", "Marco"]);
});

test("a name straight after 'his father' is not the story's own person unless the story is about that father", () => {
  assert.equal(parse("Thomas was born in Galway. his father Sean was born in Cork").name, "Thomas");
  assert.equal(parse("My great grandfather Ivan was born in Senj in 1880.").name, "Ivan");
});

test("gazMerge: a place that has the name as its own name comes before, and instead of, one that only lists it among its other names", () => {
  const map = Object.create(null), rows = [["Clifden", 53.49, -10.02, "IE", ["An Clochan"]], ["Rathgarvan", 52.64, -7.15, "IE", ["Clifden"]], ["Clifden", -29.5, 152.9, "AU", []]];
  assert.equal(F.gazMerge(map, { ph: "clifden", ccs: null }, rows), 2);
  assert.deepEqual(map.clifden.map((r) => r.n + "/" + r.cc), ["Clifden/IE", "Clifden/AU"]);
  const only = Object.create(null);
  assert.equal(F.gazMerge(only, { ph: "clifden", ccs: null }, [["Rathgarvan", 52.64, -7.15, "IE", ["Clifden"]]]), 1);
});

test("a name that is both a person and a place: 'My father Sydney lived in Sydney' is the man and the city", () => {
  const p = parse("My father Sydney lived in Sydney.");
  assert.deepEqual([p.stops.map((s) => s.row.n), p.name, p.rel], [["Sydney"], "Sydney", "father"]);
});

test("a place told of the teller's husband or wife is theirs, not the relation's journey", () => {
  const p = parse("my grandfather was born in Cork and moved to Boston. My wife Anna was born in Zagreb.");
  assert.deepEqual(p.route.map((s) => s.row.n), ["Cork", "Boston"]);
  assert.deepEqual(p.stops.map((s) => s.row.n), ["Cork", "Boston"]);
  const k = (p.kin || []).filter((x) => x.label === "your wife")[0];
  assert.deepEqual(k && k.stops.map((s) => s.row.n), ["Zagreb"]);
  assert.equal(p.people.filter((x) => x.role === "spouse")[0].name, "Anna");
  const q = parse("my father was born in Cork. My husband Tom was born in Galway and his mother in Dublin.");
  assert.deepEqual(q.route.map((s) => s.row.n), ["Cork"]);
  assert.deepEqual(q.kin.filter((x) => x.label === "your husband")[0].stops.map((s) => s.row.n), ["Galway"]);
});

test("'my wife's grandmother ...' and 'my wife and I ...' are not a spouse's own places", () => {
  assert.deepEqual(parse("My wife's grandmother was from Berlin. Her parents moved to Chicago.").stops.map((s) => s.row.n), ["Berlin", "Chicago"]);
  assert.deepEqual(parse("my grandfather was born in Cork. My wife and I moved to Perth.").stops.map((s) => s.row.n), ["Cork", "Perth"]);
});

test("gazWants: a town known only as its county (Peoria County) is asked for in the gazetteer; a region (Friuli) is not", () => {
  const map = A.buildMap(rows.concat([P("Peoria County", "US", -89.7, 40.8, { c: 0, v: 19, q: "Peoria County" }), P("Pozzuolo del Friuli", "IT", 13.2, 45.9, { c: 0, v: 3, q: "Pozzuolo del Friuli" })]));
  assert.ok(F.gazWants("he lived in Springfield before moving to Peoria", map, {}).some((w) => w.ph === "peoria" && w.more));
  assert.ok(!F.gazWants("from Friuli, in the north", map, {}).some((w) => w.ph === "friuli"));
  const shard = [["Peoria", 33.58, -112.24, "US", []], ["Peoria", 40.69, -89.59, "US", []]];
  assert.equal(F.gazMerge(map, { ph: "peoria", ccs: null, more: true }, shard), 2);
  assert.deepEqual(map.peoria.map((r) => r.n + (r.partial ? "*" : "")), ["Peoria", "Peoria", "Peoria County*"]);
});


/* David's own story, typed in lower case: the journey stopped at Botswana and nobody above his parents was drawn. */
test("a lower-case journey with 'and then' keeps every place, and the parents' parents are drawn by name", () => {
  const w = { ...ctx, countries: { ...countries, BW: "Botswana" }, map: A.buildMap(rows.concat([P("Gaborone", "BW", 25.9, -24.65)])) };
  const g = ctx.given; ["Nuno", "Catherine", "Hedviga"].forEach((n) => { w.given = w.given === g ? A.buildGiven(given.concat(["Nuno", "Catherine", "Hedviga"].map((x) => ({ canon: x, id: x.toLowerCase(), langs: { english: [{ form: x, status: "same" }] } })))) : w.given; });
  const t = "my father ivan was from senj and moved to botswana, then salisbury, rhodesia, and then johannesburg and then brisbane. my mother was cheryl who had an argentinian grandfather. her father was nuno and mother catherine. my fathers father was ivan and his mother was hedviga.";
  const p = F.parseStory(t, w);
  const father = (p.kin || []).filter((x) => x.label === "your father")[0];
  const route = father.stops.map((x) => x.row.n);
  assert.deepEqual([route[0], route[1], route[route.length - 2], route[route.length - 1]], ["Senj", "Botswana", "Johannesburg", "Brisbane"], "the journey runs to the end");
  const by = {}; (p.people || []).forEach((x) => { by[x.key] = x.name; });
  assert.deepEqual([by.FF, by.FM, by.MF, by.MM], ["Ivan", "Hedviga", "Nuno", "Catherine"], "her father is her father, not his");
  const aj = (p.kin || []).filter((x) => /mother's grandfather/.test(x.label))[0];
  assert.deepEqual(aj && aj.stops.map((x) => x.row.n), ["Argentina"], "the Argentinian grandfather is a line of his own");
});

test("a lower-case story still offers a near miss ('brisban'), and a given name is never offered as a place", () => {
  const p = F.parseStory("my father ivan was from senj and moved to johannesburg and then brisban.", ctx);
  assert.ok((p.suggest || []).some((x) => x.typed === "brisban" && x.options[0].n === "Brisbane"), "the near miss is offered, not used");
  assert.ok(!places(p).includes("Brisbane"), "and not used until the reader says so");
});

test("a town that is also a first name is the birthplace, and the other parent keeps their own town", () => {
  const p = F.parseStory("My father Marco was born in Florence in 1930. My mother Lucia was born in Siena in 1934.", ctx);
  const at = (n) => { const x = p.people.find((q) => q.given === n); return x && x.place && x.place.row.n; };
  assert.equal(at("Marco"), "Florence");
  assert.equal(at("Lucia"), "Siena");
});
