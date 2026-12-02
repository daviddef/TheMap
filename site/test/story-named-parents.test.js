/* David: «still no milica? and if he has siblings, surely we should show unknown parents? ... father still not showing? "My father's name was Mirko. He was born in Senj in 1951 ...
   His wife was Elena. Mirko's father Mate was born in Senj in 1920."» */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const { parse } = await import("./stress/ctx.mjs");
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, p), "utf8");
const m = { exports: {} }; new Function("module", read("../public/js/story-gaps.js"))(m); const G = m.exports;
const roles = (p) => (p.people || []).map((x) => x.role + ":" + x.name).join(",");

test("«Mirko's father Mate was born in Senj in 1920» makes Mate Mirko's father, and keeps Mirko's wife", () => {
  const p = parse("My father's name was Mirko. He was born in Senj in 1951 and left in 1954. His wife was Elena. Mirko's father Mate was born in Senj in 1920.");
  assert.match(roles(p), /self:Mirko/); assert.match(roles(p), /father:Mate/); assert.match(roles(p), /spouse:Elena/);
});

test("«Mirko's father was Mate» and «Mirko's mother Milica» are read when Mirko is the person told of", () => {
  assert.match(roles(parse("My father's name was Mirko. Mirko's father was Mate.")), /self:Mirko,father:Mate/);
  assert.match(roles(parse("My grandfather Mirko came from Senj. Mirko's mother Milica was born in Senj.")), /mother:Milica/);
});

test("a sentence-initial «His cousin Milica» is a person named in passing, and the place pill writes it that way", () => {
  const p = parse("My grandfather Mirko came from Senj to Sydney. His cousin Milica lived in Senj.");
  assert.deepEqual((p.others || []).map((o) => o.kin + ":" + o.name), ["cousin:Milica"]);
  assert.equal(G.sentence("place", "Senj", "who", "Milica, cousin"), "His cousin Milica lived in Senj.");
  assert.equal(G.sentence("place", "Senj", "who", "Milica"), "His relative Milica lived in Senj.");
  const toks = G.tokens("My grandfather Mirko came from Senj. His cousin Milica lived in Senj.", parse("My grandfather Mirko came from Senj. His cousin Milica lived in Senj.")).map((t) => t.word);
  assert.ok(toks.includes("Milica"), "Milica is highlighted as a person");
});

test("a person's father pill is said by the person's own name, so the reader attaches it to him", () => {
  assert.equal(G.sentence("person", "Mirko", "father", "Mate"), "Mirko's father was Mate.");
  assert.match(read("../public/js/story-page.js"), /oo\.id === "father" \|\| oo\.id === "mother"\) && tk\.name/);
});

test("a story that names siblings draws the parents above them, waiting to be told", () => {
  assert.match(read("../public/js/story-engine.js"), /BROTHERS AND SISTERS HAVE PARENTS/);
  assert.match(read("../public/js/story-engine.js"), /whoS \+ "'s father"/);
});
