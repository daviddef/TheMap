/* A text that names a realm means the land that realm held: "Fiume, Hungary" is Rijeka and "Maribor, Austria" is Maribor in Slovenia, not strangers in another country. A place whose best-known
   namesake is somewhere the realm never held stays a review item. Runs the real reader on the Atlas files the build writes (skipped, not failed, without them). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const R = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/roots/");
const has = fs.existsSync(R + "data/atlas.json") && fs.existsSync(R + "data/adm.json") && fs.existsSync(R + "data/floor.json") && fs.existsSync(R + "data/g/HR.json");
const gedFor = ps => "0 HEAD\n1 CHAR UTF-8\n" + ps.map((p, i) => `0 @I${i + 1}@ INDI\n1 NAME Test /Person${i}/\n1 BIRT\n2 DATE 1880\n2 PLAC ${p}\n1 DEAT\n2 DATE 1950\n`).join("") + "0 TRLR\n";

test("a place in a land the named realm held resolves; a namesake the realm never held does not", { skip: has ? false : "run python3 scripts/build-roots-data.py first" }, async () => {
  const { Session } = await import("../public/roots/js/pipeline.js");
  const io = { json: async p => JSON.parse(fs.readFileSync(R + p, "utf8")), flag: async id => fs.readFileSync(path.join(R, "../fl/", id + ".svg"), "utf8") };
  const texts = ["Fiume, Hungary", "Fiume, Austria", "Rijeka, Hungary", "Maribor, Austria", "Bratislava, Hungary", "Vienna, Hungary", "Paris, Austria", "London, Hungary"];
  const s = new Session(io, () => {}); await s.load(new TextEncoder().encode(gedFor(texts)));
  const got = t => s.res.get(t);
  for (const [t, cc] of [["Fiume, Hungary", "HR"], ["Fiume, Austria", "HR"], ["Rijeka, Hungary", "HR"], ["Maribor, Austria", "SI"], ["Bratislava, Hungary", "SK"]]) {
    assert.equal(got(t).tier, "confident", t + " is settled");
    assert.equal(got(t).place.k, cc, t + " is in " + cc);
  }
  for (const t of ["Vienna, Hungary", "Paris, Austria", "London, Hungary"]) assert.equal(got(t).tier, "review-other-country", t + " stays a review item");
});
