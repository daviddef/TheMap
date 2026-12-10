/* The one-pager (story-onepager.js): a family story as one standalone page, viewed or saved as PDF. Everything from the input is escaped, no script is ever in the page,
   an empty section is left out, and a link is only ever an http(s) address. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, "../public/js/story-onepager.js"), "utf8");
const load = () => { const m = { exports: {} }; new Function("module", src)(m); return m.exports; };

const FULL = {
  title: "The Radojcic family of Stupovaca", subtitle: "Told by a granddaughter", made: "10 December 2026",
  told: "My grandfather Peter Radojcic was from Stupovaca.",
  people: [{ name: "Peter Radojcic", role: "grandfather", years: "1925–", place: "Stupovaca", voices: [{ by: "Marija", text: "He was born in 1925." }, { by: "Ivo", text: "He was born in 1926, I think." }] }],
  places: ["Stupovaca", "Senj"],
  confirmed: [{ text: "A land register names Radoicic at Stupovaca.", source: "picture 1" }],
  told_unchecked: [{ text: "He came over in 1951.", by: "Marija" }],
  conflicts: [{ issue: "Birth year", detail: "Marija says 1925, Ivo says 1926.", how_to_settle: "the parish register" }],
  missing: ["His mother's maiden name"],
  next: [{ look_for: "A baptism", where: "the Senj register", search_with: "Radojcic, Radoicic", could_settle: "which year", link: "https://www.familysearch.org/ark:/61903/x" }],
  storyline: { headline: "Your story and picture 1 may name one man.", groups: [{ people: "Peter", verdict: "possible", because: ["same village in your story and picture 1"] }] },
  note: "A draft.",
};
const HEADS = ["What you told us", "The family, as told", "Confirmed", "Told, not yet checked", "Where voices differ", "Still missing", "Where to look next"];

test("hostile input is escaped and the page has no script", () => {
  const P = load();
  const bad = '<img src=x onerror=alert(1)> "quoted" \'single\' <script>alert(2)</script>';
  const { html } = P.build({ title: bad, subtitle: bad, told: bad, people: [{ name: bad, voices: [{ by: bad, text: bad }] }], confirmed: [{ text: bad, source: bad }], missing: [bad],
    conflicts: [{ issue: bad, detail: bad, how_to_settle: bad }], next: [{ look_for: bad, where: bad, search_with: bad }], note: bad });
  assert.equal(/<script/i.test(html), false, "no script tag");
  assert.equal(/<img/i.test(html), false, "no markup from the input");
  assert.equal(/onerror=alert/.test(html.replace(/&lt;img[^&]*&gt;/g, "")), false);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("a complete standalone document with a title, language and viewport", () => {
  const { title, html } = load().build(FULL);
  assert.equal(title, "The Radojcic family of Stupovaca");
  assert.match(html, /^<!doctype html>/i); assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>The Radojcic family of Stupovaca<\/title>/);
  assert.match(html, /<meta name="viewport" content="width=device-width,initial-scale=1">/);
  assert.match(html, /prefers-color-scheme:dark/);
  assert.match(html, /Made with Record Atlas/); assert.match(html, /https:\/\/recordatlas\.org\//);
  assert.match(html, /NOT records/); assert.match(html, /Nothing was sent anywhere/);
});

test("empty sections are left out; an empty input is still a page", () => {
  const P = load();
  const { html } = P.build({ title: "Only a story", told: "Short." });
  assert.match(html, /What you told us/);
  for (const h of HEADS.slice(1)) assert.equal(html.includes(h), false, h);
  const e = P.build(null); assert.match(e.html, /<h1>A family story<\/h1>/); assert.equal(e.html.includes("What you told us"), false);
  assert.equal(P.build({ people: [{ voices: [{ by: "x", text: "" }] }] }).html.includes("class=\"person\""), false, "a person with no name is not drawn");
});

test("a full input gives every heading, in order", () => {
  const { html } = load().build(FULL);
  let at = -1;
  for (const h of HEADS) { const i = html.indexOf("<h2>" + h + "</h2>"); assert.ok(i > at, h + " comes after the one before"); at = i; }
  assert.match(html, /How it reads together/); assert.match(html, /Your story and picture 1 may name one man\./);
});

test("two voices about one person both appear, each with who told it", () => {
  const { html } = load().build(FULL);
  assert.match(html, /Told by Marija<\/b> He was born in 1925\./);
  assert.match(html, /Told by Ivo<\/b> He was born in 1926, I think\./);
  assert.match(html, /told by Marija/);
});

test("the told text is clipped with an ellipsis", () => {
  const P = load();
  const long = ("word ").repeat(1000);
  const { html } = P.build({ told: long });
  const m = html.match(/<p class="told">([\s\S]*?)<\/p>/)[1];
  assert.ok(m.length <= P.TOLD_MAX + 2, "clipped to about " + P.TOLD_MAX);
  assert.ok(m.endsWith("…"));
});

test("a link is only ever an http(s) address, or a path inside recordatlas.org", () => {
  const P = load();
  assert.equal(P.safeUrl("javascript:alert(1)"), ""); assert.equal(P.safeUrl("data:text/html,x"), ""); assert.equal(P.safeUrl("ftp://x.org/a"), "");
  assert.equal(P.safeUrl("//evil.example/x"), ""); assert.equal(P.safeUrl("https://a.org/x\"onclick=1"), "");
  assert.equal(P.safeUrl("https://a.org/x"), "https://a.org/x"); assert.equal(P.safeUrl("/read/#story"), "https://recordatlas.org/read/#story");
  const bad = P.build({ next: [{ look_for: "A thing", link: "javascript:alert(1)" }] }).html;
  assert.equal(/href="javascript/i.test(bad), false); assert.equal(/<a /.test(bad), false);
  assert.match(P.build({ next: [{ look_for: "A thing", link: "https://a.org/x" }] }).html, /<a href="https:\/\/a\.org\/x" rel="noopener">a\.org\/x<\/a>/);
});

test("the print rules set the page and keep blocks whole", () => {
  const { html } = load().build(FULL);
  assert.match(html, /@page\{[^}]*margin/); assert.match(html, /@media print/);
  assert.match(html, /break-inside:avoid/); assert.match(html, /page-break-inside:avoid/);
});

test("slug() is a safe file name", () => {
  const P = load();
  assert.equal(P.slug("The Radojčić family of Stupovača!"), "the-radojcic-family-of-stupovaca");
  assert.equal(P.slug("../../etc/passwd"), "etc-passwd");
  assert.equal(P.slug(""), "family-story"); assert.equal(P.slug(null), "family-story");
  assert.ok(P.slug("x".repeat(200)).length <= 60);
});
