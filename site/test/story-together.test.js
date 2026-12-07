/* The story and its pictures, read together (story-together.js). The story goes to Claude's case-file reader as document 1, labelled as the writer's own
   account and not a record; the pictures follow as documents 2 and up. What comes back says «doc 1» and «doc 3»; the page says «your story» and «picture 2». */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const page = (f) => fs.readFileSync(path.join(here, "../src/pages", f), "utf8");
const load = () => { const m = { exports: {} }; new Function("module", src("story-together.js"))(m); return m.exports; };

const pic = (name) => ({ doc_type: "land register", persons: [{ name_as_written: name, details: { residence: "Stupovača", age: "", other: "" } }], fields: [], not_legible: [] });

test("the story is document 1, said to be the writer's own account and not a record; the pictures are 2 and up, without their empty fields", () => {
  const T = load(), docs = T.buildDocs("My grandfather Peter Radojcic was from Stupovaca.", [pic("Radoicic"), pic("Radojcic")]);
  assert.equal(docs.length, 3);
  assert.equal(docs[0].doc, 1);
  assert.match(docs[0].what_it_is, /NOT a record/);
  assert.match(docs[0].text, /Stupovaca/);
  assert.deepEqual(docs.map((d) => d.doc), [1, 2, 3]);
  assert.equal(JSON.stringify(docs[1]).includes('"age"'), false, "empty fields are not sent");
  assert.equal(JSON.stringify(docs[1]).includes('"fields"'), false);
});

test("at most five pictures go with the story (the case file takes six documents), and a long story is cut", () => {
  const T = load();
  assert.equal(T.buildDocs("x".repeat(9000), Array.from({ length: 9 }, () => pic("A"))).length, 6);
  assert.ok(T.buildDocs("x".repeat(9000), [pic("A")])[0].text.length <= 6000);
});

test("the question names the story and the picture, and the tries are two for each picture not yet read, plus two", () => {
  const T = load();
  assert.match(T.question(1), /document 1.*one storyline/s);
  assert.match(T.question(3), /3 pictures/);
  assert.equal(T.tries(0), 2); assert.equal(T.tries(1), 4); assert.equal(T.tries(3), 8);
});

test("«doc 1» becomes your story and «doc 3» the second picture, including lists", () => {
  const T = load();
  assert.equal(T.relabel("Peter is named in doc 1 and doc 2."), "Peter is named in your story and picture 1.");
  assert.equal(T.relabel("docs 1, 2, 3"), "your story, picture 1 and picture 2");
  assert.equal(T.relabel("see Document 3"), "see picture 2");
  assert.equal(T.relabel("nothing to change"), "nothing to change");
  assert.equal(T.relabel(null), "");
  assert.equal(T.sentence("Doc 1 and doc 2 may name one man."), "Your story and picture 1 may name one man.", "a sentence keeps its capital");
});

test("run() sends the story and the readings to casefile and gives back the answer; with no picture reading it refuses before sending anything", async () => {
  const sent = [];
  globalThis.raStoryRead = { call: (p, b) => { sent.push([p, b]); return Promise.resolve({ result: { headline: "h" }, left: 7 }); } };
  try {
    const T = load();
    const res = await T.run({ story: "My grandfather Peter was from Stupovaca.", pictures: [pic("Radoicic")], atlas: "Countries of the places the story names: HR" });
    assert.equal(sent.length, 1); assert.equal(sent[0][0], "casefile");
    assert.equal(sent[0][1].docs.length, 2); assert.equal(sent[0][1].atlas, "Countries of the places the story names: HR");
    assert.match(sent[0][1].question, /one storyline/);
    assert.equal(res.left, 7); assert.equal(res.cf.headline, "h");
    await assert.rejects(T.run({ story: "x", pictures: [] }), /no picture reading/);
    assert.equal(sent.length, 1, "nothing was sent for the refused one");
  } finally { delete globalThis.raStoryRead; }
});

test("draw() puts everything in as text, relabels the documents, and says it is a draft", () => {
  class N { constructor(t) { this.tag = t; this.kids = []; this.text = ""; this.className = ""; this.hidden = false; }
    append(...a) { a.forEach((x) => this.kids.push(x)); } setAttribute() {} set textContent(v) { this.text = v; this.kids = []; } get textContent() { return this.text + this.kids.map((k) => k.textContent).join(""); } }
  globalThis.Node = N; globalThis.document = { createElement: (t) => new N(t), createTextNode: (t) => { const n = new N("#"); n.text = t; return n; } };
  try {
    const T = load(), box = new N("div");
    T.draw(box, { headline: "Doc 1 and doc 2 may name one man.", groups: [{ docs: [1, 2], verdict: "possible", because: ["same village in doc 1 and doc 2"], against: [] }],
      conflicts: [{ issue: "A spelling", detail: "doc 1 says Radojcic, doc 2 says Radoicic.", how_to_settle: "the parish register" }],
      next_steps: [{ look_for: "<img src=x onerror=alert(1)>", where: "the register", search_with: "Radoicic", could_settle: "which man" }] }, { pics: 1 });
    const all = box.textContent;
    assert.equal(box.hidden, false);
    assert.match(all, /read together/); assert.match(all, /never a finding/);
    assert.match(all, /Possibly the same person/); assert.match(all, /Your story and picture 1 may name one man/); assert.match(all, /Same village in your story and picture 1/);
    assert.doesNotMatch(all, /\bdoc 1\b/i);
    assert.match(all, /<img src=x onerror=alert\(1\)>/, "shown as the text it is");
    T.draw(box, null); assert.equal(box.hidden, true);
  } finally { delete globalThis.Node; delete globalThis.document; }
  assert.equal(/innerHTML|insertAdjacentHTML/.test(src("story-together.js")), false, "no markup is ever built from the answer");
});

test("the page has the button beside Tidy and a place for the answer, and the button needs a story and a picture", () => {
  const s = src("story-page.js");
  assert.match(s, /b2\.id = "sp-together-go"/); assert.match(s, /Read story \+ picture together/);
  assert.match(s, /if \(!first && !withPics\)/, "the box shows when there is a picture even if the reading is confident");
  assert.match(s, /story\.length < 20/, "no story, nothing to join");
  assert.match(s, /return \$\("sp-together"\)|T\.draw\(\$\("sp-together"\)/);
  assert.match(page("read.astro"), /id="sp-together"/);
  assert.match(s, /stripBlocks\(text\.value\)/, "the story goes without the picture blocks the page added");
});
