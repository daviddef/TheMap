/* The story page's button row is icons only on a phone, on one line, with every name still there for screen readers and as a hover/long-press title. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/pages/read.astro"), "utf8");
const row = src.slice(src.indexOf('<p class="sp-row">'), src.indexOf("</p>", src.indexOf('<p class="sp-row">')));

test("each action in the row has an icon, a text name kept for screen readers, and a title", () => {
  for (const [id, name] of [["sp-tidy", "Tidy with AI"], ["sp-postbtn", "Draft a reply"], ["sp-eg", "Try an example"]]) {
    const b = row.slice(row.indexOf('id="' + id + '"'), row.indexOf("</button>", row.indexOf('id="' + id + '"')));
    assert.match(b, /<svg[^>]*aria-hidden="true"/, id + " has an icon that is hidden from screen readers");
    assert.match(b, new RegExp('<span class="sp-lbl">' + name + "</span>"), id + " keeps its words");
    assert.match(b, /title="[^"]{10,}"/, id + " says what it does on hover");
  }
  assert.match(row, /<label class="sp-add" title="[^"]{10,}"><svg[^>]*aria-hidden="true"[\s\S]*<span class="sp-lbl">Photo or document<\/span>/);
  for (const id of ["sp-link", "sp-clear"]) assert.match(row.slice(row.indexOf('id="' + id + '"')), /aria-label="[^"]+"/, id + " keeps its aria-label");
});

test("on a phone the row is one line of icon buttons; the words are clipped, never removed", () => {
  const css = src.slice(src.indexOf("@media (max-width: 640px)", src.indexOf("On a phone the row is icons only")));
  assert.match(css, /\.sp-row > \.sp-add, \.sp-row > \.sp-ghost:not\(\.sp-primary\) \{[^}]*height: 44px/, "a 44 px touch target");
  assert.match(css, /\.sp-row \.sp-lbl \{[^}]*clip: rect\(0 0 0 0\)/, "clipped, not display:none, so the name is still read out");
  assert.doesNotMatch(css.slice(0, css.indexOf("}\n  }")), /\.sp-lbl \{[^}]*display: none/);
  assert.match(css, /\.sp-primary \{[^}]*flex: 1 1 100%/, "the one text button (Read it with Claude) has its own full-width line");
});

test("the order is: photo, tidy, draft a reply, example, then the read button, share, new story", () => {
  const order = [...row.matchAll(/id="(sp-[a-z]+)"|class="(sp-add)"/g)].map((m) => m[1] || m[2]).filter((x) => x !== "sp-file");
  assert.deepEqual(order, ["sp-add", "sp-tidy", "sp-postbtn", "sp-eg", "sp-read", "sp-link", "sp-clear"]);
});
