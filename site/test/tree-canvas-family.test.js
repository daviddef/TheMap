/* ROADMAP 2.7: the Tree Canvas front page is the second front door of Record Atlas: it can be found and shared (canonical, Open Graph), it links back into the site, and it
   still lets nothing out: the security policy and the self-hosted fonts are the page's own and are not widened to make it look like the rest. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const page = fs.readFileSync(new URL("../src/pages/tree-canvas/index.astro", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../public/tree-canvas/page.css", import.meta.url), "utf8");
const head = page.slice(page.indexOf("<head>"), page.indexOf("</head>"));

test("the page can be found and shared: indexable, one canonical address, the Open Graph set and a card", () => {
  assert.ok(!/name="robots"/.test(head), "no noindex: it is a front door");
  assert.match(head, /<link rel="canonical" href=\{here\}>/);
  for (const k of ["og:title", "og:description", "og:type", "og:url", "og:site_name", "og:image\"", "twitter:card"]) assert.ok(head.includes(k), k);
  assert.match(page, /const here = new URL\(u\("\/tree-canvas\/"\), Astro\.site/);
  assert.match(page, /\/og\/default\.png/);
});

test("it links back into the site, in this tab, from the top and from the foot", () => {
  assert.match(page, /<nav class="stsite" aria-label="Record Atlas">/);
  for (const h of ['u("/")', 'u("/your-name/")', 'u("/read/")', 'u("/my-research/")', 'u("/start/#who")']) assert.ok(page.includes(`href={${h}}`), h);
  assert.match(page, /<footer class="stsitefoot">[\s\S]*footLinks\.map/);
  const bar = page.slice(page.indexOf('<nav class="stsite"'), page.indexOf("</nav>", page.indexOf('<nav class="stsite"')));
  const foot = page.slice(page.indexOf('<footer class="stsitefoot">'), page.indexOf("</footer>", page.indexOf('<footer class="stsitefoot">')));
  assert.ok(!/target=/.test(bar + foot), "plain links in the same tab: no file is open on the front page");
  assert.match(css, /\.stsite \{ order: -5;/);
  assert.match(css, /\.stsitefoot \{ order: 9;/);
});

test("the front page has one title and one main; the other views are hidden until opened", () => {
  const start = page.slice(page.indexOf('<main id="start"'), page.indexOf("</main>", page.indexOf('<main id="start"')));
  assert.equal((start.match(/<h1\b/g) || []).length, 1);
  const mains = [...page.matchAll(/<main\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(mains.length > 1 && mains.filter((m) => !/\bhidden\b/.test(m)).length === 1, "exactly one main is visible at load: " + mains.join(" "));
});

test("the page's own security policy is not widened, and no web font or script from elsewhere is added", () => {
  const csp = /Content-Security-Policy" content="([^"]*)"/.exec(head)[1];
  assert.match(csp, /^default-src 'none'; script-src 'self'; style-src 'self';/);
  assert.match(csp, /font-src 'self'/);
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp));
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|adsbygoogle|googletagmanager/.test(page + css));
  assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*is:inline)[^>]*>/.test(head), "no inline script is added to the head");
});
