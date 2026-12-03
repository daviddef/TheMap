/* The read API and the remote MCP server (workers/api), tested on small invented files: no network, no account. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTools, shardKey } from "../../workers/api/src/tools.js";
import { makeHandler } from "../../workers/api/src/handler.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const mod = { exports: {} };
new Function("module", fs.readFileSync(path.join(here, "../public/js/record-reader.js"), "utf8"))(mod);
const R = mod.exports;
const terms = JSON.parse(fs.readFileSync(path.join(here, "../../data/record-terms.json"), "utf8"));

const FILES = {
  "given-names.json": { built: "2026-11-06", rows: [
    { canon: "John", id: "john", forms: 4, langs: { latin: [{ form: "Joannes", status: "seen", seen: 3 }, { form: "Joannem", status: "rule", notNominative: "accusative" }], italian: [{ form: "Giovanni", status: "seen", seen: 5 }], croatian: [{ form: "Ivan", status: "seen", seen: 2 }] } },
    { canon: "Ivan", id: "ivan-x", forms: 1, langs: { russian: [{ form: "Иван", status: "lead" }, { form: "Ivan", status: "lead" }] } },
  ] },
  "providers.json": { access: { free: "Free to search" }, providers: [
    { id: "a-hr", name: "State Archive Rijeka", url: "https://x.example/", kind: "regional-archive", access: "free", countries: ["HR"], what: "Registers." },
    { id: "b-it", name: "Archivio Trieste", url: "https://y.example/", kind: "national-archive", access: "catalogue", countries: ["IT"], what: "Civil acts." },
  ] },
  "shards.json": { g: { deep: [], fat: ["san"], byword: true } },
  "timezones.json": { built: "2026-12-02", zones: ["Africa/Harare", "America/Chicago", "America/New_York", "Europe/London", "Europe/Zagreb"], country: { HR: 4, ZW: 0, GB: 3, US: 2, CI: 4 } },
  // Rows are [name, lat, lon, country, other names, folded forms, "isl"|"", population digits, zone index when not the country default].
  "g/paz.json": [["Pazin", 45.2397, 13.9358, "HR", ["Mitterburg", "Pisino"], "pazin mitterburg pisino", "", 4]],
  "g/pis.json": [["Pazin", 45.2397, 13.9358, "HR", ["Mitterburg", "Pisino"], "pazin mitterburg pisino", "", 4]],
  "g/sal.json": [
    ["Salisbury", 51.07, -1.79, "GB", [], "salisbury", "", 5],
    ["Salisbury", 35.67, -80.47, "US", [], "salisbury", "", 5],
    ["Harare", -17.83, 31.05, "ZW", ["Salisbury"], "harare salisbury", "", 7],
    ["Salisbury Island", 51.4, -1.1, "GB", [], "salisbury island", "isl", 0],
  ],
  "g/nor.json": [["Northwestern Hawaiian Islands", 26.39, -169.32, "US", [], "northwestern hawaiian islands", "isl", 0, -1], ["Norwich", 52.63, 1.3, "GB", [], "norwich", "", 6]],
  "g/abi.json": [["Abidjan", 5.34, -4.03, "CI", [], "abidjan", "", 7, 0]],
  "g/chi.json": [["Chicago", 41.85, -87.65, "US", [], "chicago", "", 7, 1]],
  // The Atlas's own places: /place-ids.json rows are [id, name, country, adm1, adm2, other names]; /p/<id>.json is one place's record.
  "place-ids.json": { places: [
    ["cape-town", "Cape Town", "ZA", "Western Cape", "City of Cape Town", ["Kaapstad"]],
    ["g-uniondale-za", "Uniondale", "ZA", "Western Cape", "", []],
    ["g-uniondale-us", "Uniondale", "US", "New York", "Nassau", []],
    ["g-bathurst-za", "Bathurst", "ZA", "Eastern Cape", "", []],
    ["w-sandar-no-0724", "Sandar", "NO", "Vestfold", "", []],
    ["senj", "Senj (Senj)", "HR", "", "", ["Zengg"]],
  ] },
  "p/cape-town.json": { id: "cape-town", name: "Cape Town", country: "ZA", lat: -33.9, lon: 18.4, admin: { adm1: "Western Cape", adm2: "City of Cape Town" }, aka: ["Kaapstad"],
    volumesTotal: 1547, volumesAt: "pv/cape-town.json", volumes: [{ t: "Baptisms 1695-1712", from: 1695, to: 1712, url: "https://fs.example/1" }],
    nfs: 2, fs: [{ t: "Western Cape Church Registers", from: 1660, to: 1994, rank: 1, where: "Western Cape", url: "https://fs.example/c1" }, { t: "South Africa Births", from: 1800, to: 1900, rank: 4, where: null, url: "https://fs.example/c2" }],
    local: [{ name: "eGGSA: Cape Town burials", url: "https://eggsa.example/b", kinds: ["burials"], from: 1800, to: 1900, access: "index", provider: "eggsa", seen: "2026-12-03", evidence: "https://eggsa.example/b", what: "Burial transcriptions." }] },
  "p/g-uniondale-za.json": { id: "g-uniondale-za", name: "Uniondale", country: "ZA", lat: -33.6, lon: 23.1, volumes: [], nfs: 1, fs: [{ t: "Country-wide", from: 1660, to: 1994, rank: 4, url: "https://fs.example/c1" }],
    local: [{ name: "eGGSA: Uniondale baptisms", url: "https://eggsa.example/u", kinds: ["baptisms"], from: 1866, to: 1920, access: "index", seen: "2026-12-03" }] },
  "p/g-uniondale-us.json": { id: "g-uniondale-us", name: "Uniondale", country: "US", volumes: [], fs: [], local: [] },
  "p/g-bathurst-za.json": { id: "g-bathurst-za", name: "Bathurst", country: "ZA", volumes: [], fs: [], local: [{ name: "Albany district sources", url: "https://x.example/a", kinds: ["wills"], area: true, access: "index" }] },
  "p/w-sandar-no-0724.json": { id: "w-sandar-no-0724", name: "Sandar", country: "NO", volumes: [], fs: [], local: [], official: { kind: "municipality", number: "0724", wikidata: "Q1" } },
  "place-names.json": { places: [{ id: "harare", name: "Harare", country: "ZW", names: [
    { name: "Salisbury", lang: "en", kind: "colonial", from: 1890, to: 1982, status: "attested", sources: ["https://en.wikipedia.org/wiki/Harare"] },
    { name: "Fort Salisbury", lang: "en", kind: "colonial", from: null, to: null, status: "lead" },
    { name: "Harare", lang: "sn", kind: "current", from: 1982, to: null, status: "attested", sources: [] } ] }] },
  "surname-families.json": { built: "2026-12-02", rows: [{ id: "lerena", name: "Lerena", forms: [["Lerena", "same"], ["Llerena", "attested"]], notSame: [["Herencia", "The Spanish word for inheritance."]] }] },
  "context.json": { generated: "2026-11-06", contract: { version: 1 }, rule: "from <= year < to", counts: { regions: 60 } },
};
const load = async name => { if (!FILES[name]) throw new Error("no such file"); return FILES[name]; };
const handle = makeHandler(makeTools({ load, R, terms }));
const get = (p, h) => handle(new Request("https://api.test" + p, { headers: h }), { APP_KEYS: JSON.stringify([{ name: "test-app", sha256: "" }]) });
const rpc = (body, h) => handle(new Request("https://api.test/mcp", { method: "POST", body: JSON.stringify(body), headers: h }), {});

test("a given name returns every spelling, and a name in two families is ambiguous, never a guess", async () => {
  const j = await (await get("/v1/given-name/Joannes")).json();
  assert.equal(j.ambiguous, false); assert.equal(j.matches[0].canonical, "John"); assert.equal(j.asOf, "2026-11-06");
  assert.deepEqual(j.matches[0].languages.italian.map(f => f.form), ["Giovanni"]);
  assert.equal(j.matches[0].languages.latin[1].case, "accusative");
  const amb = await (await get("/v1/given-name/Ivan")).json();
  assert.equal(amb.ambiguous, true); assert.equal(amb.matches.length, 2);
  const none = await (await get("/v1/given-name/Zzyzx")).json();
  assert.equal(none.found, false); assert.match(none.note2, /not a finding/);
  const fold = await (await get("/v1/given-name/joannes")).json(); assert.equal(fold.matches.length, 1, "case does not matter");
});

test("a register word, with another ending and an abbreviation, finds its card with its sources", async () => {
  const j = await (await get("/v1/term?q=uxoris")).json();
  assert.equal(j.terms[0].id, "uxor"); assert.ok(j.terms[0].sources.every(s => /^https:/.test(s)));
  const m = await (await get("/v1/term?q=7bris")).json(); assert.ok(m.terms.some(t => t.id === "september"));
  const none = await (await get("/v1/term?q=zzqx")).json(); assert.equal(none.found, false);
  const narrowed = await (await get("/v1/term?q=obstetrix&record=burial")).json(); assert.equal(narrowed.count, 0);
});

test("a date decodes with its working, and refuses to invent", async () => {
  const j = await (await get("/v1/date?text=" + encodeURIComponent("die 30 7bris 1671"))).json();
  assert.equal(j.text, "30 September 1671"); assert.equal(j.ok, true);
  const bad = await (await get("/v1/date?text=" + encodeURIComponent("31 aprilis 1700"))).json(); assert.equal(bad.ok, false);
});

test("providers filter by country and keep the access legend", async () => {
  const j = await (await get("/v1/providers?country=hr")).json();
  assert.equal(j.total, 1); assert.equal(j.providers[0].id, "a-hr"); assert.ok(j.accessLegend.free);
  assert.equal((await (await get("/v1/providers?q=trieste")).json()).providers[0].id, "b-it");
});

test("health, tool list, a missing route and a wrong method", async () => {
  const h = await (await get("/v1/health")).json(); assert.equal(h.ok, true); assert.equal(h.tools.length, 11);
  assert.equal((await (await get("/v1/tools")).json()).tools.length, 11);
  const nf = await get("/v1/nope"); assert.equal(nf.status, 404);
  const post = await handle(new Request("https://api.test/v1/health", { method: "POST" }), {}); assert.equal(post.status, 405);
  assert.equal((await handle(new Request("https://api.test/v1/health", { method: "OPTIONS" }), {})).status, 204);
  assert.equal((await get("/v1/health")).headers.get("Access-Control-Allow-Origin"), "*");
});

test("an app key that is sent and wrong is refused; no key is fine", async () => {
  assert.equal((await get("/v1/health", { "X-Atlas-Key": "not-a-key" })).status, 401);
  assert.equal((await get("/v1/health")).status, 200);
  const key = "my-secret-key", hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)))].map(b => b.toString(16).padStart(2, "0")).join("");
  const r = await handle(new Request("https://api.test/v1/health", { headers: { "X-Atlas-Key": key } }), { APP_KEYS: JSON.stringify([{ name: "my-app", sha256: hash }]) });
  assert.equal((await r.json()).app, "my-app");
});

test("MCP: initialize, list the tools, call one, and say what it does not know", async () => {
  const init = await (await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).json();
  assert.equal(init.result.serverInfo.name, "record-atlas"); assert.ok(init.result.capabilities.tools);
  const list = await (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.deepEqual(list.result.tools.map(t => t.name).sort(), ["atlas_context", "atlas_date", "atlas_find_place", "atlas_gap_check", "atlas_given_name", "atlas_place", "atlas_place_name_at", "atlas_place_record", "atlas_providers", "atlas_surname", "atlas_term"]);
  assert.ok(list.result.tools.every(t => t.inputSchema && t.description));
  const call = await (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "atlas_term", arguments: { word: "uxoris" } } })).json();
  assert.equal(call.result.isError, false); assert.match(call.result.content[0].text, /uxor/);
  const unknown = await (await rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "delete_everything" } })).json();
  assert.equal(unknown.error.code, -32602);
  assert.equal((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  assert.equal((await rpc({ jsonrpc: "2.0", id: 5, method: "ping" }).then(r => r.json())).result !== undefined, true);
  const bad = await handle(new Request("https://api.test/mcp", { method: "POST", body: "{not json" }), {}); assert.equal(bad.status, 400);
  assert.equal((await handle(new Request("https://api.test/mcp"), {})).status, 405);
});

test("there is no write tool, and a failing data file never leaks its cause", async () => {
  const tools = makeTools({ load, R, terms });
  assert.ok(Object.keys(tools).every(n => /^atlas_(given_name|term|date|place|providers|context|find_place|place_record|gap_check|place_name_at|surname)$/.test(n)));
  const broken = makeHandler(makeTools({ load: async () => { throw new Error("secret path /x/y"); }, R, terms }));
  const r = await broken(new Request("https://api.test/v1/context"), {});
  assert.equal(r.status, 500); assert.doesNotMatch(await r.text(), /secret/);
});

test("the Worker source names no secret and keeps nothing", () => {
  for (const f of ["tools.js", "handler.js", "index.js", "news.js"]) {
    const s = fs.readFileSync(path.join(here, "../../workers/api/src", f), "utf8");
    assert.doesNotMatch(s, /localStorage|api[_-]?key\s*=\s*["'][A-Za-z0-9]{12,}|BEGIN (RSA|PRIVATE)/i, f);
  }
});

test("a place is found by an old name, carries its time zone, and a namesake is never guessed", async () => {
  const pisino = await (await get("/v1/place?q=Pisino")).json();
  assert.equal(pisino.ambiguous, false); assert.equal(pisino.places[0].name, "Pazin");
  assert.equal(pisino.places[0].match, "other name"); assert.equal(pisino.places[0].writtenAs, "Pisino");
  assert.equal(pisino.places[0].timeZone, "Europe/Zagreb", "a country with one zone reads the country default");
  const sal = await (await get("/v1/place?q=Salisbury")).json();
  assert.equal(sal.ambiguous, true, "three places are called Salisbury");
  assert.deepEqual(sal.places.slice(0, 3).map(p => p.country + ":" + p.timeZone).sort(), ["GB:Europe/London", "US:America/New_York", "ZW:Africa/Harare"]);
  assert.deepEqual(sal.places.map(p => p.country + ":" + p.match), ["GB:name", "US:name", "ZW:other name", "GB:prefix"], "a current name, then an other name, then a prefix; ties by size and then alphabetically, never by a guess about which was meant");
  assert.equal(sal.places[3].island, true); assert.equal(sal.places[2].name, "Harare"); assert.equal(sal.places[2].writtenAs, "Salisbury");
  const zw = await (await get("/v1/place?q=salisbury&country=zw")).json();
  assert.equal(zw.ambiguous, false); assert.equal(zw.places.length, 1); assert.equal(zw.places[0].name, "Harare");
  const sea = await (await get("/v1/place?q=Northwestern Hawaiian Islands")).json();
  assert.equal(sea.places[0].timeZone, null, "a place at sea has no zone; it never borrows the country's");
  assert.equal((await (await get("/v1/place?q=Abidjan")).json()).places[0].timeZone, "Africa/Harare", "an explicit zone index of 0 is a real zone, not «nothing»");
  const chi = await (await get("/v1/place?q=Chicago")).json();
  assert.equal(chi.places[0].timeZone, "America/Chicago", "a place off its country's default zone carries its own");
});

test("a place the gazetteer lacks, or a query too short, is said plainly and nothing is invented", async () => {
  const none = await (await get("/v1/place?q=Zagrb")).json();
  assert.equal(none.found, false); assert.deepEqual(none.places, []); assert.match(none.note2, /not a finding/);
  assert.ok((await (await get("/v1/place?q=ab")).json()).error);
  assert.ok((await (await get("/v1/place?q=")).json()).error);
});

test("the Worker's shard key is the build's, on the shards the build wrote", () => {
  const info = { deep: ["cha", "char"], fat: ["san"], byword: true };
  assert.equal(shardKey("pazin", info), "paz");
  assert.equal(shardKey("san giovanni", info), "gio", "a fat first word hands over to the longest other word");
  assert.equal(shardKey("o'brien", {}), "obr");
  assert.equal(shardKey("charles", info), "charl", "a split prefix descends while the key is still deep");
  assert.equal(shardKey("chapman", info), "chap");
  assert.equal(shardKey("ab", info), "");
  assert.equal(shardKey("тверь", info), "тве");
  const gdir = path.join(here, "../public/g");
  if (!fs.existsSync(gdir)) return;                                   // a checkout that has not run build.py: nothing to compare to
  const sh = JSON.parse(fs.readFileSync(path.join(here, "../public/shards.json"), "utf8")).g;
  for (const q of ["pazin", "pisino", "salisbury", "rijeka", "fiume", "san giovanni", "gracisce", "harare"]) {
    const k = shardKey(q, sh);
    assert.ok(k && fs.existsSync(path.join(gdir, k + ".json")), `no shard file for «${q}» (key «${k}»)`);
  }
});

test("a place is found by name or other name, a namesake is listed and never guessed, and a miss is not a finding", async () => {
  const j = await (await get("/v1/find-place?q=kaapstad")).json();
  assert.equal(j.places[0].id, "cape-town"); assert.equal(j.ambiguous, false); assert.equal(j.places[0].matchedOn, "other name");
  const amb = await (await get("/v1/find-place?q=Uniondale")).json();
  assert.equal(amb.ambiguous, true); assert.equal(amb.places.length, 2);
  const za = await (await get("/v1/find-place?q=Uniondale&country=za")).json();
  assert.equal(za.ambiguous, false); assert.equal(za.places[0].id, "g-uniondale-za");
  const br = await (await get("/v1/find-place?q=Senj")).json(); assert.equal(br.places[0].id, "senj", "a bracketed name is found without its bracket");
  const none = await (await get("/v1/find-place?q=Zzyzx")).json(); assert.equal(none.found, false); assert.match(none.note2, /Not a finding/);
});

test("a place record keeps district sources apart from the place's own, and lists only collections that reach it by name", async () => {
  const j = await (await get("/v1/place-record/cape-town")).json();
  assert.equal(j.books.total, 1547); assert.equal(j.books.allAt, "/pv/cape-town.json");
  assert.deepEqual(j.collections.reachingByName.map(c => c.rank), [1]);
  assert.equal(j.heldForThisPlace[0].district, false); assert.equal(j.heldForThisPlace[0].readOn, "2026-12-03");
  const b = await (await get("/v1/place-record/g-bathurst-za")).json(); assert.equal(b.heldForThisPlace[0].district, true);
  const o = await (await get("/v1/place-record/w-sandar-no-0724")).json(); assert.equal(o.officialUnit.number, "0724");
  assert.ok((await get("/v1/place-record/..%2Fsecret")).status === 200 && (await (await get("/v1/place-record/..%2Fsecret")).json()).error);
  assert.match((await (await get("/v1/place-record/nowhere")).json()).error, /no such place id/);
});

test("a gap check says held, district-only, gap, ambiguous or unmatched, and never calls a district source the place's own", async () => {
  const j = await (await get("/v1/gap-check?places=" + encodeURIComponent(JSON.stringify(["Cape Town", "Bathurst", "Sandar", "Uniondale", "Zzyzx"])))).json();
  const st = Object.fromEntries(j.places.map(r => [r.query, r.status]));
  assert.deepEqual(st, { "Cape Town": "held", Bathurst: "district-only", Sandar: "gap", Uniondale: "ambiguous", Zzyzx: "unmatched" });
  assert.equal(j.summary.asked, 5); assert.equal(j.summary.unmatched, 1);
  const r = await rpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "atlas_gap_check", arguments: { places: [{ q: "Uniondale", country: "ZA" }] } } });
  assert.match(JSON.stringify(await r.json()), /held/);
});

test("a name at a year returns the dated names, and undated ones only as leads; a surname returns forms and look-alikes", async () => {
  const j = await (await get("/v1/place-name-at?place=Harare&year=1954")).json();
  assert.deepEqual(j.places[0].calledInThatYear.map(n => n.name), ["Salisbury"]);
  assert.deepEqual(j.places[0].undatedLeads.map(n => n.name), ["Fort Salisbury"]);
  assert.deepEqual((await (await get("/v1/place-name-at?place=Salisbury&year=2000")).json()).places[0].calledInThatYear.map(n => n.name), ["Harare"]);
  assert.match((await (await get("/v1/place-name-at?place=Harare&year=x")).json()).error, /year/);
  const s = await (await get("/v1/surname/Llerena")).json();
  assert.equal(s.families[0].id, "lerena"); assert.deepEqual(s.families[0].notTheSameName, [{ name: "Herencia", why: "The Spanish word for inheritance." }]);
  const n = await (await get("/v1/surname/Zzyzx")).json(); assert.equal(n.found, false); assert.match(n.note2, /not a finding/);
});
