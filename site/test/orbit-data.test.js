/* Orbit's data builder (public/orbit/orbit-data.js): the Tree Canvas's loaded tree in, the sky's data out. Every person here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = p => path.join(here, "..", "public", p);
// the module imports the model by the page's absolute path; point it at the file for the test
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-data-"));
const src = fs.readFileSync(pub("orbit/orbit-data.js"), "utf8").replace("'/tree-canvas/compass-model.js'", JSON.stringify(pathToFileURL(pub("tree-canvas/compass-model.js")).href));
fs.writeFileSync(path.join(tmp, "orbit-data.mjs"), src);
const orbitMod = await import(pathToFileURL(path.join(tmp, "orbit-data.mjs")).href);
const { buildOrbitData, ORBIT_MAX_PEOPLE } = orbitMod;

const P = (id, given, sur, by, dy, o = {}) => ({ id, given, sur, by, dy, sex: "m", ...o });
const tree = () => ({ meta: { title: "Quillon family", site: "https://family.example.org" }, people: [
  P("a", "Marko", "Quillon", 1800, 1870, { spouse: ["b"], page: "/p/a/" }),
  P("b", "Ana", "Quillon", 1805, 1880, { sex: "f", spouse: ["a"] }),
  P("c", "Ivan", "Defranceschi", 1830, 1900, { father: "a", mother: "b", bp: "Rijeka" }),
  P("c2", "Ivan", "De Franceski", 1830, 1900, { father: "a", mother: "b", bp: "Rijeka" }),     // the same man recorded twice (De Franceski / Defranceschi), same parents and year
  P("d", "Iva", "Quillon", 1832, 1901, { sex: "f", father: "a" }),                     // a child known by her father alone
  P("e", "Petar", "Quillon", 1960, null),                                              // may be alive: left out
  P("f", "Nobody", "Quillon", null, 1900),                                             // no birth year: left out
  P("g", "Lone", "Star", 1700, 1760),
] });

test("living people and people with no birth year are left out", () => {
  const { data, stats } = buildOrbitData(tree(), null, { now: 2026 });
  assert.ok(!data.persons.some(p => p.id === "e" || p.id === "f"));
  assert.equal(stats.living, 1); assert.equal(stats.undated, 1);
});

test("one person recorded twice is one star, and says so", () => {
  const { data, stats } = buildOrbitData(tree(), null, { now: 2026 });
  const ivans = data.persons.filter(p => p.name.startsWith("Ivan"));
  assert.equal(ivans.length, 1); assert.equal(ivans[0].rec, 2); assert.equal(stats.merged, 1);
});

test("a household's year is worked out from the first child and is flagged as an estimate", () => {
  const { data } = buildOrbitData(tree(), null, { now: 2026 });
  const m = data.marriages.find(x => x.a === "a");
  assert.equal(m.year, 1829); assert.equal(m.yEst, true); assert.equal(m.b, "b");
  assert.equal(data.persons.find(p => p.id === "d").pm, m.id, "a child with only her father recorded joins his one full household");
});

test("every link points at someone who is in the sky", () => {
  const { data } = buildOrbitData(tree(), null, { now: 2026 });
  const ids = new Set(data.persons.map(p => p.id)), ms = new Set(data.marriages.map(m => m.id));
  for (const m of data.marriages) { assert.ok(ids.has(m.a)); assert.ok(!m.b || ids.has(m.b)); }
  for (const p of data.persons) assert.ok(!p.pm || ms.has(p.pm));
});

test("a missing death is estimated and flagged, never invented as fact", () => {
  const t = tree(); t.people.push(P("h", "Old", "Quillon", 1850, null, { father: "a", mother: "b" }));
  const { data } = buildOrbitData(t, null, { now: 2026 });
  const h = data.persons.find(p => p.id === "h"); assert.equal(h.d, 1930); assert.equal(h.eD, true);
});

test("a page link is kept only when the file says which https site it is on", () => {
  assert.equal(buildOrbitData(tree(), null, { now: 2026 }).data.host, "https://family.example.org");
  assert.equal(buildOrbitData(tree(), null, { now: 2026 }).data.persons.find(p => p.id === "a").href, "/p/a/");
  const t = tree(); t.meta.site = "http://insecure.example"; const d = buildOrbitData(t, null, { now: 2026 }).data;
  assert.equal(d.host, ""); assert.equal(d.persons.find(p => p.id === "a").href, "");
});

test("flags come from the Atlas by the place text and the year", () => {
  const atlas = { fid: ["old-flags--era-1", "new-flags--era-2"], places: [{ n: "Rijeka", lat: 45.3, lon: 14.4, cn: "HR", fl: [[1700, 0], [1850, 1]] }] };
  const fe = { eras: [{ slug: "old-flags", id: "era-1", polity: "Old realm", dates: "1700 – 1850" }, { slug: "new-flags", id: "era-2", polity: "New realm", dates: "1850 – present" }] };
  const { data } = buildOrbitData(tree(), atlas, { now: 2026, flagEras: fe });
  const c = data.persons.find(p => p.id === "c");
  assert.equal(c.fb, "old-flags--era-1"); assert.equal(c.fd, "new-flags--era-2");
  assert.equal(data.flags["old-flags--era-1"].pol, "Old realm");
  assert.equal(data.persons.find(p => p.id === "g").fb, undefined, "a place the Atlas cannot place gets no flag");
});

test("a star whose birthplace is an Atlas place carries that place's id, so the card can link to its page", () => {
  const atlas = { fid: [], places: [{ id: "rijeka", n: "Rijeka", lat: 45.3, lon: 14.4, cn: "HR", fl: [] }, { id: "bad id/..", n: "Elsewhere", lat: 1, lon: 1, cn: "HR", fl: [] }] };
  const t = tree(); t.people.find(p => p.id === "g").bp = "Elsewhere";
  const { data } = buildOrbitData(t, atlas, { now: 2026 });
  assert.equal(data.persons.find(p => p.id === "c").pid, "rijeka");
  assert.equal(data.persons.find(p => p.id === "g").pid, undefined, "an id that is not a plain slug is never put in a link");
  assert.equal(data.persons.find(p => p.id === "a").pid, undefined, "no birthplace, no link");
});

test("placeLookup finds an Atlas place by its name or another name, within the country, and only when one place fits", () => {
  const { placeLookup } = orbitMod;
  const look = placeLookup({ places: [["senj", "Senj (Senj)", "HR", "", "", ["Segna", "Zengg"]], ["w-senja-no-5421", "Senja", "NO", "", "", []], ["a-1", "Springfield", "US", "", "", []], ["b-2", "Springfield", "US", "", "", []], ["bad id", "Nowhere", "HR", "", "", []]] });
  assert.equal(look("Senj, Croatia", "HR"), "senj");
  assert.equal(look("Segna", "HR"), "senj", "another name of the place");
  assert.equal(look("Senj", "NO"), null, "the same name in another country is another place");
  assert.equal(look("Springfield, Illinois", "US"), null, "two places fit: never a guess");
  assert.equal(look("Nowhere", "HR"), null, "an id that is not a plain slug is never used");
  assert.equal(placeLookup(null)("Senj", "HR"), null);
});

/* David, 28 Dec 2026, on his own file: «I search Ivan defran 1951, it finds my grandfather but I cannot find a link to their person page, to the archive, to the flag
   page or the place page. Also an up-tree male and female icon which takes me to the parent.» */
test("the card links to the Atlas place, its registers and its flag page, and has a father and a mother icon", () => {
  for (const f of ["public/orbit/shell.html", "public/orbit/index.html"]) {
    const page = fs.readFileSync(path.join(here, "..", f), "utf8");
    assert.match(page, /atlasLink\('\/place\/'\+p\.pid\+'\/'/, f + ": no link to the place page");
    assert.match(page, /\/place\/'\+p\.pid\+'\/#ra-vols/, f + ": no link to the registers at the place");
    assert.match(page, /'\/flags\/'\+fm\[1\]\+'\.html#'\+fm\[2\]/, f + ": the flag rows do not open the Atlas flag page");
    assert.match(page, /function parentsOf\(p\)/);
    assert.match(page, /\\u2642/); assert.match(page, /\\u2640/);
    assert.match(page, /goPerson\(q\)/, "the icons go to the parent");
  }
});

test("a very large file is cut to its biggest families and says how many were left out", () => {
  const t = { meta: {}, people: [] };
  for (let g = 0; g < 4; g++) { // four families of ORBIT_MAX_PEOPLE / 3 each
    const n = Math.floor(ORBIT_MAX_PEOPLE / 3);
    t.people.push(P("r" + g, "Root", "F" + g, 1700, 1760));
    for (let i = 0; i < n; i++) t.people.push(P("k" + g + "_" + i, "Kid" + i, "F" + g, 1730 + (i % 20), 1800, { father: "r" + g }));
  }
  const { data, stats } = buildOrbitData(t, null, { now: 2026 });
  assert.ok(data.persons.length <= ORBIT_MAX_PEOPLE); assert.ok(stats.cut > 0); assert.equal(data.persons.length + stats.cut, 4 * (Math.floor(ORBIT_MAX_PEOPLE / 3) + 1));
  const ids = new Set(data.persons.map(p => p.id)); assert.ok(data.marriages.every(m => ids.has(m.a)));
});

/* THE INVENTED FAMILY SAYS SO. Opened from the Atlas's Orbit button with no tree kept, the canvas shows its sample; a tablet has no tooltip to say so. */
test("the invented family is labelled as one, and a real tree is not", () => {
  const sample = buildOrbitData(tree(), null, { example: true }).data;
  assert.equal(sample.example, true);
  assert.match(sample.sub, /invented family/);
  assert.match(sample.sub, /nobody in it is real/);
  assert.doesNotMatch(sample.sub, /Quillon/, "the subtitle is not the sample's file title");
  const real = buildOrbitData(tree(), null, {}).data;
  assert.equal(real.example, false);
  assert.match(real.sub, /^your family, in orbit · Quillon family$/);
});

test("the sample is wired to a 'Use your own tree' button that asks the canvas for its opening screen", () => {
  const read = p => fs.readFileSync(path.join(here, "..", p), "utf8");
  const view = read("public/orbit/orbit-view.js"), app = read("public/tree-canvas/app.js"), shell = read("public/orbit/shell.html"), sample = read("public/orbit/index.html");
  assert.match(view, /example: !!\(deps\.example && deps\.example\(\)\)/, "the view passes the canvas's flag to the builder");
  assert.match(view, /ev\.source === frame\.contentWindow && ev\.data && ev\.data\.orbitOwn === true && deps\.own/, "and listens only to its own frame, for exactly this message");
  assert.match(app, /example: \(\) => example,\s*\n\s*own: \(\) => \{ closeOR\(\); flushWork\(\); \$\('#cv'\)\.hidden = true; showStart\(\); swSync\(\); \}/);
  for (const page of [shell, sample]) {
    assert.match(page, /<button id="own" class="glass" hidden>Use your own tree<\/button>/);
    assert.match(page, /<button class="go" id="own2" hidden [^>]*>Use your own tree instead<\/button>/, "also in the intro, which covers the header until it is closed");
    assert.match(page, /if\(DATA\.example\|\|!REAL\)/, "shown for the invented family and for the standalone sample, never for real data");
    assert.match(page, /parent\.postMessage\(\{orbitOwn:true\},'\*'\)/);
    assert.match(page, /location\.href='\/tree-canvas\/'/, "on the sample page itself it opens the canvas");
  }
});

/* THE GALAXIES PANEL WAS DRAWN BELOW THE SCREEN (live, 15 Dec 2026, the Defranceski archive: 136 galaxies). #glist and #intro centre a box whose height is a percentage; in an auto-sized
   grid row that is circular, the row grew to the content (3,414px) and the 760px panel was centred far below the fold. Local tests had 57 galaxies and missed it. */
test("the full-screen panels sit in one row the height of the screen, so a long list cannot push the panel off it", () => {
  const read = p => fs.readFileSync(path.join(here, "..", p), "utf8");
  for (const f of ["public/orbit/shell.html", "public/orbit/index.html"]) {
    const page = read(f);
    for (const id of ["intro", "glist"]) {
      const rule = new RegExp("#" + id + "\\{[^}]*\\}").exec(page);
      assert.ok(rule, f + " #" + id);
      assert.match(rule[0], /display:grid;grid-template-rows:minmax\(0,1fr\);place-items:center/, f + " #" + id + ": " + rule[0].slice(0, 120));
    }
  }
});

/* THE SKY OPENS WHOLE (David, 27 Dec 2026: «it should open to the whole sky by default with a play button inside orbit if I want the play»; the page used to open on a long
   card of text that had to be scrolled before "Begin in 1412"). The card is the ? button's legend now; one button plays the history from its first year and, while it plays, opens the sky again. */
test("Orbit opens on the whole sky, with no intro card, and one button plays the history or opens the sky", () => {
  const read = p => fs.readFileSync(path.join(here, "..", p), "utf8");
  for (const f of ["public/orbit/shell.html", "public/orbit/index.html"]) {
    const page = read(f);
    assert.match(page, /resize\(\); select\(null\); intro=false; setMode\('explore'\);/, f + ": starts in the whole sky, not on the intro card");
    assert.doesNotMatch(page, /resize\(\); \$\('intro'\)\.hidden=false/, f + ": the card is not opened at start");
    assert.match(page, /<button id="modebtn" class="chip playit">\u25B6 Play the history<\/button>/, f);
    assert.match(page, /\$\('modebtn'\)\.textContent=ex\?'\\u25B6 Play the history':'Open the sky'/, f + ": the button says what it will do");
    assert.match(page, /if\(isEx\(\)\)\{ setMode\('story'\); Y=YMIN; lastYear=-1; setPlaying\(true\); \} else setMode\('explore'\);/, f + ": from the sky it plays from the first year");
    assert.match(page, /<button class="go" id="goex" hidden /, f + ": the old second way in is gone from the legend");
    assert.match(page, /\$\('help'\)\.onclick=\(\)=>\{ \$\('intro'\)\.hidden=false;/, f + ": the ? still opens the legend");
  }
});
