/* ROADMAP 2.9: every provider row says when it was last checked in words («4 weeks ago»), with the date itself in the tooltip, so a stale row is seen at a glance. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../public/js/providers-page.js", import.meta.url), "utf8");
const body = /function ago\(iso, now\) \{[\s\S]*?\n  \}/.exec(src);
assert.ok(body, "ago() is in providers-page.js");
const ago = new Function(body[0] + "; return ago;")();
const NOW = Date.UTC(2026, 11, 29);
const days = (n) => new Date(NOW - n * 86400000).toISOString().slice(0, 10);

test("the age reads in days, weeks, months and years, and a bad or future date says nothing", () => {
  assert.equal(ago(days(0), NOW), "today");
  assert.equal(ago(days(1), NOW), "today");
  assert.equal(ago(days(5), NOW), "5 days ago");
  assert.equal(ago(days(21), NOW), "3 weeks ago");
  assert.equal(ago(days(90), NOW), "2 months ago");
  assert.equal(ago(days(400), NOW), "13 months ago");
  assert.equal(ago(days(800), NOW), "2 years ago");
  assert.equal(ago("", NOW), ""); assert.equal(ago("soon", NOW), ""); assert.equal(ago(days(-30), NOW), "");
});

test("the row prints the words and keeps the date in its tooltip", () => {
  assert.match(src, /title="Last checked ' \+ esc\(p\.checked\) \+ '">' \+ esc\(ago\(p\.checked\) \|\| p\.checked\)/);
});
