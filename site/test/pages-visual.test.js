/* The pages that share the backup page's look (David, 26 Dec 2026: "other pages could benefit from similar simplification"): Privacy,
 * How to search, How it's kept, Start here, Support. Three things can rot: a picture that claims something the code does not do, a page that
 * slips back to a narrow strip with a blank band beside it, and the shared parts (kv-*) being copied back into a page instead of used from the kit. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const privacy = read("src/pages/privacy.astro");
const kit = read("src/styles/kit.css");
const body = (s) => s.split(/^---$/m).slice(2).join("---");

test("privacy: every cell of the picture is a sentence the full account also says, and the code does it", () => {
  const prose = body(privacy).replace(/<style[\s\S]*?<\/style>/, "");
  // the six places it names are all in the written account
  for (const host of ["ai.recordatlas.org", "feedback.recordatlas.org", "tiles.openfreemap.org", "server.arcgisonline.com", "ra-sync-v1", "ra-canvas-v1"]) {
    assert.ok(prose.includes(host), `the account no longer names ${host}`);
  }
  // ...and the code does what the picture says
  assert.match(read("public/js/request-box.js"), /600 characters/, "the request box's own limit");
  assert.match(read("public/js/ask-search.js"), /ai\.recordatlas\.org/);
  assert.match(read("public/js/research-file.js"), /roots-recent/, "the last three family files stay on the device");
});

test("how many family files are kept on the device: the code, the Tree Canvas label, the backup grid and the privacy grid all say the same number", () => {
  const KEEP = +/KEEP\s*=\s*(\d+)/.exec(read("public/roots/js/recent.js"))[1];
  const says = [
    ["tree-canvas label", /Keep the last (\d+) files on this device/.exec(read("src/pages/tree-canvas/index.astro"))],
    ["backup grid", /the last (\d+), on this device only/.exec(read("src/pages/backup.astro"))],
    ["privacy grid", /the last (\d+), on this device only/.exec(read("src/pages/privacy.astro"))],
  ];
  for (const [where, m] of says) { assert.ok(m, `${where}: no number found`); assert.equal(+m[1], KEEP, `${where} says ${m[1]}, the code keeps ${KEEP}`); }
});

test("privacy: the family file is a red 'never' row that spans every place but the browser, and nothing else is red", () => {
  const rows = [...privacy.matchAll(/<tr class="kv-never">([\s\S]*?)<\/tr>/g)];
  assert.equal(rows.length, 1);
  assert.match(rows[0][1], /colspan="3"/);
  assert.match(rows[0][1], /Never leaves your device/);
  assert.equal((privacy.match(/href="#kv-no"/g) || []).length, 2, "the cross is for the family file row and the key; a second one would claim a second 'never'");
});

test("privacy: the picture opens with the browser and has the four places anything can go", () => {
  const lanes = [...privacy.matchAll(/<li class="kv-lane">/g)].length;
  assert.equal(lanes, 4);
  for (const w of ["Online copy", "Ask Claude", "A request", "Loading the page"]) assert.ok(privacy.includes(`<b>${w}</b>`), w);
  assert.match(privacy, /<KvIcons \/>/);
});

test("the shared parts live in the kit: defined once, used by the pages, never copied back into a page", () => {
  for (const c of ["kv-flow", "kv-home", "kv-lane", "kv-grid", "kv-chip", "kv-mrg", "kv-steps", "kv-sec-h", "kv-never"]) {
    assert.match(kit, new RegExp(`\\.${c}\\b`), `kit.css lost .${c}`);
  }
  for (const f of ["backup", "privacy", "how-to-search", "how-its-kept"]) {
    const css = (read(`src/pages/${f}.astro`).match(/<style>([\s\S]*?)<\/style>/) || [])[1] || "";
    assert.doesNotMatch(css, /^\s*\.kv-(flow|home|lane|grid|chip|mrg)\b/m, `${f}.astro redefines a kit part`);
  }
  const icons = read("src/components/KvIcons.astro");
  for (const id of ["kv-yes", "kv-no", "kv-part", "kv-arrow", "kv-both"]) assert.ok(icons.includes(`id="${id}"`), id);
  // every icon a page points at is drawn by the component
  for (const f of ["backup", "privacy"]) {
    for (const m of read(`src/pages/${f}.astro`).matchAll(/href="#(kv-[a-z]+)"/g)) assert.ok(icons.includes(`id="${m[1]}"`), `${f}: #${m[1]} is not drawn`);
  }
});

test("how to search: every step in 'the order to work in' links to a section the guide has", () => {
  const page = read("src/pages/how-to-search.astro");
  const ids = new Set([...page.matchAll(/<section id="([a-z-]+)"/g)].map((m) => m[1]));
  const strip = page.slice(page.indexOf('<ol class="kv-steps">'), page.indexOf("</ol>", page.indexOf('<ol class="kv-steps">')));
  const links = [...strip.matchAll(/href="#([a-z-]+)"/g)].map((m) => m[1]);
  assert.equal(links.length, 6);
  for (const l of links) assert.ok(ids.has(l), `#${l} is not a section`);
});

test("no blank band: the page-level wrappers are not held to a narrow strip", () => {
  // [file, selectors that wrap the whole page]
  const PAGES = [
    ["backup", ["bk"]], ["privacy", ["pv-list"]], ["how-its-kept", ["how", "hk-cards"]], ["support", ["sp-hero", "sp-stats", "sp-words", "sp-cols"]],
  ];
  const px = (v) => { const m = /^([\d.]+)(rem|ch|px)$/.exec(v.trim()); if (!m) return Infinity; return +m[1] * (m[2] === "rem" ? 16 : m[2] === "ch" ? 8 : 1); };
  for (const [f, sels] of PAGES) {
    const css = (read(`src/pages/${f}.astro`).match(/<style>([\s\S]*?)<\/style>/) || [])[1] || "";
    for (const sel of sels) {
      for (const m of css.matchAll(new RegExp(`(?:^|\\n)\\s*\\.${sel}\\s*\\{([^}]*)\\}`, "g"))) {
        const mw = /max-width:\s*([^;]+);/.exec(m[1]);
        if (mw && !/min\(|none/.test(mw[1])) assert.ok(px(mw[1]) >= 880, `${f}.astro: .${sel} is held to ${mw[1].trim()}, a strip with a blank band beside it`);
      }
    }
  }
  // the support page sets its two columns, so the words are not a strip down the left
  assert.match(read("src/pages/support.astro"), /\.sp-cols \{ display: grid/);
});

test("start here: the card rows fill the width (auto-fit, not auto-fill, so empty tracks collapse)", () => {
  const css = read("src/pages/start.astro");
  assert.match(css, /\.st-ways, \.st-doors \{ grid-template-columns: repeat\(auto-fit/);
});
