/* «COULD BE FROM»: a lead for a name no register we hold lists, with where to look next. Never a finding. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const w = {};
new Function("window", fs.readFileSync(path.join(here, "../public/js/name-lead.js"), "utf8"))(w);
const L = w.raNameLead;
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");

test("Selaj could be Albanian, from Albania and Kosovo", () => {
  const s = L.couldBe("Selaj");
  assert.equal(s[0].id, "albanian-aj");
  assert.deepEqual(s[0].cc.slice(0, 2), ["AL", "XK"]);
});

test("the usual endings point to their language, and a name with no known ending gets nothing", () => {
  const id = (n) => L.couldBe(n).map((r) => r.id);
  assert.ok(id("Kowalski").includes("polish-ski"));
  assert.ok(id("Petrović").includes("south-slavic-ic"));
  assert.ok(id("Svensson").includes("scandinavian"));
  assert.ok(id("Hernandez").includes("iberian-ez"));
  assert.ok(id("Mccarthy").includes("gaelic"));
  assert.deepEqual(L.couldBe("Smith"), []);
  assert.deepEqual(L.couldBe(""), []);
});

test("a short word is left alone, and a German -ich is not taken for a Slavic one", () => {
  assert.deepEqual(L.couldBe("Aj"), []);
  assert.ok(!L.couldBe("Heinrich").some((r) => r.id === "south-slavic-ic"));
});

test("links to other sites are offered, as links only, and Acta Croatica only for a name that could be Croatian", () => {
  const e = L.elsewhere("Selaj", ["Šelaj"]);
  assert.deepEqual(e.map((x) => x.id), ["myheritage", "forebears", "acta"]);
  assert.equal(e[0].url, "https://lastnames.myheritage.com/last-name/selaj");
  assert.equal(e[1].url, "https://forebears.io/surnames/selaj");
  assert.equal(e[2].url, "https://actacroatica.com/en/surname/%C5%A0elaj/");
  assert.deepEqual(L.elsewhere("Smith", []).map((x) => x.id), ["myheritage", "forebears"]);
});

test("the block says it is a lead, says what the atlas holds, and names the five levels", async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ countries: { XK: { volumes: 0 }, IT: { volumes: 1234 } } }) });
  const h = await L.build("Selaj", { base: "/", forms: ["Šelaj"] });
  assert.match(h, /Could be from/);
  assert.match(h, /A guess from the shape of the name, never a finding/);
  assert.match(h, /Albania<\/b> no register volumes here yet/);
  assert.match(h, /href="\/country\/it\/"/);
  assert.match(h, /nothing from them is copied here/);
  for (const l of ["Register", "Record", "Reference", "Reported", "Lead"]) assert.match(h, new RegExp(">" + l + "<"));
  assert.match(h, /target="_blank" rel="noopener noreferrer"/);
});

test("the map and Say your name load the module and use it where a surname is not held", () => {
  const map = read("src/components/RecordMap.astro");
  assert.match(map, /js\/name-lead\.js/);
  assert.match(map, /raNameLead\.build\(P\.sur/);
  assert.match(read("src/pages/your-name.astro"), /js\/name-lead\.js/);
  for (const f of ["src/components/SayYourFullName.astro", "src/components/SayYourSurname.astro"]) assert.match(read(f), /raNameLead/);
});
