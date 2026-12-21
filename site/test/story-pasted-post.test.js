/* A POST PASTED FROM A FAMILY GROUP, READ AS PROSE. Three ordinary words were read as a person or a place: «if it's even possible» gave the story a first name (Even is a
   Norwegian given name), «Most who emigrated went to Chicago» put the Czech town of Most on the journey, and «we would like to identify when our family emigrated … from
   Serbia» put Serbia on the journey as though it had happened to the teller. Every name here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILT = ["public/index.json", "public/given-names.json"].every((f) => fs.existsSync(path.join(SITE, f)));
const opts = { skip: !BUILT && "needs the built public/ data" };
async function read(text) { const h = await import("./plan/harness.mjs"); return h.parse(text); }
const stops = (p) => (p.stops || []).map((s) => String(s.row && s.row.n));

const POST = "Hello everyone! I am looking for records for the little hamlet of Zorici, part of Gospic near Otocac (Lika area). Family name is ZORIC, Zorici, Zoric. "
  + "Americanized to Zorich. They are ethnic Serbs. Most who emigrated initially went to Chicago. They are a branch of my family and we would like to build an in depth family tree "
  + "to connect all of us who have relocated around the world. We also would like to identify when our family emigrated into the hinterlands of Senj from Serbia, "
  + "and from where, if it's even possible. They were Greek Orthodox. Thank you!";

test("«if it's even possible» is not a first name: the person has the family name alone", opts, async () => {
  const p = await read(POST);
  assert.notEqual(p.given, "Even");
  assert.ok(!/^Even\b/.test(p.name || ""), "the name is " + p.name);
});

test("«Most who emigrated» opens a sentence: it is not the town of Most", opts, async () => {
  const p = await read(POST);
  assert.ok(!stops(p).includes("Most"), "stops: " + stops(p).join(", "));
  assert.ok(stops(p).some((n) => /Chicago/.test(n)), "Chicago is still a stop: " + stops(p).join(", "));
});

test("what the teller wants to find out is a question, not a stop on the journey", opts, async () => {
  const p = await read(POST);
  assert.ok(!stops(p).includes("Serbia"), "stops: " + stops(p).join(", "));
  assert.ok(!stops(p).some((n) => /^Senj$/.test(n)), "Senj is only where the question points: " + stops(p).join(", "));
});

test("the same words still read as a person and a place when they are one", opts, async () => {
  const man = await read("My grandfather Even Haugen was born in Oslo in 1901 and moved to Chicago in 1923.");
  assert.equal(man.given, "Even", "a capitalised Even is a name");
  const town = await read("My grandfather was born in Most in 1901 and moved to Prague in 1923.");
  assert.ok(stops(town).includes("Most"), "stops: " + stops(town).join(", "));
  const told = await read("I would like to find my grandfather Marko Horvat, who was born in Split in 1901 and moved to Perth in 1923.");
  assert.ok(stops(told).includes("Split") && stops(told).includes("Perth"), "stops: " + stops(told).join(", "));
});

test("«Americanized to Dover» is how the name was written: not a town on the journey, and not looked up in the gazetteer", opts, async () => {
  const h = await import("./plan/harness.mjs");
  const p = h.parse("My great grandfather came from Gospic. The family name was Americanized to Dover.");
  assert.equal(stops(p).length, 1, "a spelling is not a stop: " + stops(p).join(", "));
  const q = h.parse("My great grandfather came from Gospic. The name is also spelled Dover.");
  assert.equal(stops(q).length, 1, "a spelling is not a stop: " + stops(q).join(", "));
  const ask = (t) => h.ctx && h.F.gazWants(t, h.ctx.map, h.ctx.given, h.ctx.countries).map((w) => w.ph);
  assert.ok(!ask("The family name was Americanized to Zorich.").includes("zorich"), "the worldwide gazetteer is not asked for a spelling");
  assert.ok(ask("My family went to Zorich in 1900.").includes("zorich"), "but it is still asked for a place the family went to");
});
