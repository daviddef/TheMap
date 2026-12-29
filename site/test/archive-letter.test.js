/* Roadmap 2.5, «Write to this archive»: the letter is built in the browser, in the archive's language, and claims nothing. Invented person only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const load = () => { const m = { exports: {} }; new Function("module", fs.readFileSync(path.join(here, "../public/js/archive-letter.js"), "utf8"))(m); return m.exports; };
const L = load();
const page = fs.readFileSync(path.join(here, "../src/pages/archive/[id].astro"), "utf8");
const F = { surname: "Kovač", given: "Ivan", place: "Senj", from: "1880", to: "1890", name: "A. Reader", kinds: { b: true, m: true, d: false } };

test("every language writes a complete letter with the surname, the place, the years and the writer's name", () => {
  assert.equal(L.LANGS.length, 11);
  for (const l of L.LANGS) {
    const x = L.compose({ ...F, lang: l });
    assert.equal(x.lang, l);
    for (const w of ["Kovač", "Senj", "1880", "1890", "A. Reader", "Ivan"]) assert.ok(x.body.includes(w), `${l}: ${w}`);
    assert.ok(x.body.split("\n").length >= 9, l + ": a greeting, a request, a question, an offer, thanks, a close");
    assert.match(x.subject, /Kovač/);
  }
});

test("an empty field is a bracketed prompt, never a guess; no date is invented", () => {
  const x = L.compose({ lang: "de" });
  assert.match(x.body, /\[surname\]/); assert.match(x.body, /\[village or town\]/); assert.match(x.body, /\[your name\]/);
  assert.doesNotMatch(x.body, /\b1[5-9]\d\d\b/);
  assert.equal(L.compose({}).lang, "en");
});

test("one year reads «around», two years read «between»; a reversed range is put right; letters and control characters are not years", () => {
  assert.match(L.compose({ lang: "en", from: "1880" }).body, /around 1880/);
  assert.match(L.compose({ lang: "en", from: "1890", to: "1880" }).body, /between 1880 and 1890/);
  assert.match(L.compose({ lang: "en", from: "18x8y0" }).body, /around 1880/);
  assert.doesNotMatch(L.compose({ lang: "en", surname: "A\nBcc: x@y.z" }).body, /\nBcc:/);
});

test("the archive's country picks the language; anywhere else is English", () => {
  assert.equal(L.langFor("HR"), "hr"); assert.equal(L.langFor("it"), "it"); assert.equal(L.langFor("AT"), "de");
  assert.equal(L.langFor("AR"), "es"); assert.equal(L.langFor("BR"), "pt"); assert.equal(L.langFor("ZA"), "en"); assert.equal(L.langFor(""), "en");
});

test("the email link carries the subject and the letter, and only for a real address", () => {
  const x = L.compose({ ...F, lang: "en" });
  const m = L.mailto("info@archive.example", x);
  assert.match(m, /^mailto:info@archive\.example\?subject=/); assert.ok(m.includes(encodeURIComponent("Senj")));
  assert.equal(L.mailto("", x), ""); assert.equal(L.mailto("not an address", x), ""); assert.equal(L.mailto("a@b.c d", x), "");
});

test("the archive page offers the form, loads the script, stores nothing and puts nothing in the address", () => {
  assert.match(page, /id="al-form"/); assert.match(page, /\/js\/archive-letter\.js/); assert.match(page, /contactFor\(prov\.id\)/);
  const js = fs.readFileSync(path.join(here, "../public/js/archive-letter.js"), "utf8");
  assert.doesNotMatch(js, /localStorage|sessionStorage|location\.(?:hash|search)|XMLHttpRequest|fetch\(/);
});
