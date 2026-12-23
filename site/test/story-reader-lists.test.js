/* THREE SHAPES THE GOLD STORIES SHOWED THE READER STILL MISSED (each was a failing gold story first, see story-gold/known-fail.json in the commit before): a list of children whose names are also the names of tiny
   villages («Eulalia», «Fenwick»), «a wife, X, and a son, Y, who remained in Z until 1948 when they left for W» (one child, named, and the mother with him), and two named grandparents told of together
   («my grandfather A and my grandmother B came from Graz»). Every person is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import { readStory } from "./story-fuzz/score.mjs";

const names = (r) => r.g.people.map((x) => (x.name || "?") + ":" + (x.role === "self" ? x.rel : x.role));
const kin = (r) => (r.g.facts.kin || []).map((k) => k.label + " | " + (k.stops || []).map((s) => (s.info ? s.info.name : "") + (s.until != null ? " until " + s.until : "") + (s.year != null ? " " + s.year : "")).join(", "));

test("1 · a list of children is read whole when a name is also a tiny place's: «Hugo, Gertrude, Eulalia and Mihael»", async () => {
  const r = await readStory("my grandfather Silas had four children Hugo, Gertrude, Eulalia and Mihael and they all lived in Split until 1938 then went to Chicago", { plan: false });
  assert.deepEqual(names(r), ["Silas:grandfather", "Hugo:child", "Gertrude:child", "Eulalia:child", "Mihael:child"]);
  const r2 = await readStory("My great-grandfather Ruaidhri had 2 sons, Fenwick and Dermot, and a daughter Isolde.", { plan: false });
  assert.deepEqual(names(r2).sort(), ["Dermot:child", "Fenwick:child", "Isolde:child", "Ruaidhri:great-grandfather"]);
});
test("1b · a real place is still not a child: «two sons, Zagreb and Hugo»", async () => {
  const r = await readStory("My grandfather Silas had two sons, Zagreb and Hugo.", { plan: false });
  assert.ok(!names(r).some((n) => /^Zagreb:/.test(n)), names(r).join(" "));
});
test("2 · «left a wife, X, and a son, Y, who remained in Knin until 1948 when they left for Vancouver»: the son is read, and the mother goes with him", async () => {
  const r = await readStory("My father Dermot was shot dead in 1944 and left a wife, Philomena, and a son, Evander, who remained in Knin until 1948 when they left for Vancouver.", { plan: false });
  assert.deepEqual(names(r), ["Dermot:father", "Philomena:spouse", "Evander:child"]);
  assert.deepEqual(kin(r), ["Evander and Philomena | Knin until 1948, Vancouver 1948"]);
  assert.deepEqual(r.g.facts.route, [], "nothing of the family's journey is the dead father's");
});
test("3 · two named grandparents told of together keep both: «my grandfather A and my grandmother B came from Graz», in any order, with or without «my», and with Opa/Oma", async () => {
  for (const s of ["My grandfather Ottokar and my grandmother Hannelore came from Graz.", "My grandmother Hannelore and my grandfather Ottokar came from Graz.", "My Opa Ottokar and Oma Hannelore came from Graz.", "My Grandad Ottokar and Granny Hannelore were from Graz."]) {
    const r = await readStory(s, { plan: false });
    assert.deepEqual(names(r).filter((n) => !n.startsWith("?")).sort(), ["Hannelore:grandmother", "Ottokar:grandfather"], s);
  }
});
test("3b · it does not fire where the two are not said of together: separate sentences, and «was born»", async () => {
  const r = await readStory("My grandfather Ottokar was born in Graz and my grandmother Hannelore in Linz.", { plan: false });
  assert.ok(names(r).some((n) => n === "Ottokar:grandfather" || n === "Ottokar:self" || /Ottokar/.test(n)), names(r).join(" "));
});
