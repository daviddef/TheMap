/* A step's «More places to look» (28 Dec 2026, the owner: «why aren't we graveyards, churches, neighbours, or social sites, like myheritage ... seems bare?»): the ground, other people's trees and people to ask,
   each a link to a search or a page that exists, none of it saying a record is there. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../public/js/story-todo.js", import.meta.url), "utf8"), page = fs.readFileSync(new URL("../public/js/story-family.js", import.meta.url), "utf8");

test("moreGroups fills the ground, trees and ask groups", () => {
  assert.ok(src.includes('["findagrave", "ground"]') && src.includes('["myheritage", "trees"]') && src.includes('put("ask"') && src.includes('put("ground"'));
  assert.match(src, /Churches and graveyards near/);
  assert.match(src, /Next door: /);
  for (const id of ["findagrave", "billiongraves", "myheritage", "ancestry", "geni", "wikitree", "familysearch"]) assert.ok(src.includes('"' + id + '"'), id);
});

test("a Facebook link is said to be a search, never a recommendation; tree sites are said to be leads, never proof", () => {
  assert.match(src, /A search, not a listed group: the Atlas does not know of one/);
  assert.match(src, /a lead to a name, never proof, and living people are hidden/);
});

test("the page gives each new group a heading", () => {
  assert.match(page, /\["ground", "On the ground: churches, graveyards, next door"\], \["trees", "Family trees and other people\\u2019s research"\], \["ask", "Ask people"\]/);
});
