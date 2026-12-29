/* PHASE 0 OF THE 28 DECEMBER 2026 ROADMAP: the Atlas must say only what is true of itself.
 * Each test pins one statement that was false on the live site that morning, so it cannot quietly become false again:
 *   1. «no registers survive» was printed for every era without a filing body, 31.8% of them never researched
 *   2. «a person last checked» was printed about rows an AI agent read
 *   3. the weekly link checker crashed on its 14th source in every run and could never open an issue
 *   4. feed.xml carried one entry from September, with links to the old github.io address
 *   5. the privacy page said Leaflet came from a CDN, and left out a request /read/ makes on load
 *   6. the canvas document that parses a GEDCOM may connect to nowhere but itself */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(SITE, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

/* ---------- 1. three states on every era ---------- */

test("an era with no filing body either says why no registers exist, or claims nothing", () => {
  const regions = JSON.parse(read("data/regions.json")).regions;
  let none = 0, unmapped = 0;
  for (const r of regions) {
    for (const e of r.eras) {
      if (e.noRegisters) {
        none++;
        assert.deepEqual(e.filedUnder, [], `${r.id} ${e.from}: noRegisters on an era that names an archive`);
        assert.ok(String(e.note || "").trim(), `${r.id} ${e.from}: noRegisters needs a note saying why`);
      } else if (!e.filedUnder.length) {
        unmapped++;
      }
    }
  }
  assert.ok(none > 300, `the eras the notes say predate registers are marked (${none})`);
  assert.ok(unmapped > 100, `the rest stay unmapped, not «none exist» (${unmapped})`);
});

test("every era marked noRegisters has a note that actually says registers did not exist", () => {
  const regions = JSON.parse(read("data/regions.json")).regions;
  const says = /(^|[.!?]\s+)Before (parish )?registers\b|^No parish registers exist/i;
  for (const r of regions) for (const e of r.eras) if (e.noRegisters) assert.match(e.note, says, `${r.id} ${e.from}`);
});

test("no page or script prints «no registers survive» any more", () => {
  for (const f of ["site/src/pages/place/[id].astro", "site/src/pages/region/[id].astro", "site/public/js/providers-page.js", "site/src/components/RecordMap.astro"]) {
    const s = read(f);
    assert.ok(!/no registers survive/i.test(s), `${f} still says it`);
    assert.match(s, /noRegisters/, `${f} does not read the flag`);
    assert.match(s, /not yet mapped/i, `${f} has no unmapped state`);
  }
});

test("the data gate refuses noRegisters on an era with an archive or no note", () => {
  const s = read("scripts/check-data.py");
  assert.match(s, /noRegisters is set but the era names an archive/);
  assert.match(s, /noRegisters needs a note saying why/);
});

/* ---------- 2. who read a source ---------- */

const { readerOf, checkedLine, evidenceOf } = await import(pathToFileURL(path.join(SITE, "src/lib/who-checked.js")).href);

test("the checked line names the reader the record names, and never says «a person» for an AI agent", () => {
  const ai = { checked: "2026-10-09", surveyedBy: "an AI agent (Cursor), not a person" };
  assert.equal(readerOf(ai).kind, "ai");
  assert.match(checkedLine(ai), /Last checked 2026-10-09 by an AI agent, not yet reviewed by a person\./);
  assert.equal(readerOf({ surveyedBy: "an AI agent (Claude Code), not a person" }).kind, "ai");
  assert.equal(readerOf({ surveyedBy: "claude" }).kind, "ai");
  assert.equal(readerOf({ surveyedBy: "read by a person" }).kind, "person");
  assert.match(checkedLine({ checked: "2026-11-02", surveyedBy: "read by a person" }), /by a person\.$/);
  assert.equal(readerOf({}).kind, "unknown");
  assert.match(checkedLine({ checked: "2026-11-02" }), /by a reader the record does not name\./);
});

test("evidence shows only a web page it can link and a sentence it was given", () => {
  assert.equal(evidenceOf({}), null);
  assert.equal(evidenceOf({ surveySource: "javascript:alert(1)" }), null);
  const e = evidenceOf({ surveySource: "https://x.example/p", surveyQuote: "Open Tuesday." });
  assert.deepEqual(e, { source: "https://x.example/p", quote: "Open Tuesday." });
  assert.ok(evidenceOf({ surveyQuote: "x".repeat(900) }).quote.length <= 400);
});

test("no page still says a person checked every row", () => {
  for (const f of ["site/src/pages/providers.astro", "site/src/pages/how-its-kept.astro", "site/src/pages/archive/[id].astro"]) {
    assert.ok(!/a person last checked/i.test(read(f)), f);
  }
  assert.match(read("site/src/pages/archive/[id].astro"), /checkedLine\(prov\)/);
});

/* ---------- 3. the link checker ---------- */

function withFakeCurl(body, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ra-curl-"));
  fs.writeFileSync(path.join(dir, "curl"), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  try { return fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const py = (code, env) => spawnSync("python3", ["-I", "-c", code], { cwd: ROOT, env: { ...process.env, ...env }, encoding: "utf8", timeout: 120000 });
const LOAD = `import importlib.util,sys;sp=importlib.util.spec_from_file_location("cl","scripts/check-links.py");m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)`;

test("a page that is not UTF-8 is still a page: probe does not crash on it", () => {
  withFakeCurl(`printf '\\377\\376 not utf8 \\200\\201\\n__STATUS__200'`, (dir) => {
    const r = py(`${LOAD}\nprint(m.probe("http://x.invalid/"))`, { PATH: dir + path.delimiter + process.env.PATH });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^\(200, /);
  });
});

test("one source that makes the probe raise does not end the run", () => {
  const r = py(`${LOAD}
import time
n={"i":0}
def fake(url, timeout=25):
    n["i"]+=1
    if n["i"]==14: raise UnicodeDecodeError("utf-8", b"\\xff", 0, 1, "invalid start byte")
    return 200, "", None
m.probe=fake; time.sleep=lambda *_: None
sys.argv=["check-links.py","--skip-collections","--quiet"]
try: m.main()
except SystemExit as e: print("EXIT", e.code)
print("PROBED", n["i"])`, {});
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /EXIT 0/);
  const probed = Number(/PROBED (\d+)/.exec(r.stdout)[1]);
  assert.ok(probed > 1000, `the run went past the failing source (${probed} probed)`);
});

test("a crash of the checker itself exits 2 and says so, instead of looking like a clean run", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ra-lc-"));
  try {
    fs.mkdirSync(path.join(dir, "scripts")); fs.mkdirSync(path.join(dir, "data"));
    fs.copyFileSync(path.join(ROOT, "scripts/check-links.py"), path.join(dir, "scripts/check-links.py"));
    fs.writeFileSync(path.join(dir, "data/providers.json"), "{ not json");
    const r = spawnSync("python3", ["-I", path.join(dir, "scripts/check-links.py"), "--skip-collections", "--quiet"], { encoding: "utf8", timeout: 60000 });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /LINK CHECKER ITSELF CRASHED/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the workflow keeps the checker's own exit status and goes red when the checker crashes", () => {
  const w = read(".github/workflows/linkcheck.yml");
  assert.ok(!/\|\s*tee[^\n]*\n[^\n]*failed=\$\?/.test(w), "failed=$? must not follow a pipe into tee");
  assert.match(w, /check-links\.py --json linkcheck\.json > report\.txt 2>&1\n\s+code=\$\?/);
  assert.match(w, /echo "failed=\$code"/);
  assert.match(w, /steps\.check\.outputs\.failed == '2'/);
});

test("the issue the link check opens fits GitHub's 65,536-character limit however many sources there are (the first repaired sweep failed here, 28 Dec 2026)", async () => {
  const { issueBody, LIMIT } = (await import("node:module")).createRequire(import.meta.url)(path.join(ROOT, "scripts/linkcheck-issue-body.js"));
  /* what the real sweep printed: 3,030 sources, most of them ok, a few that need a person */
  const lines = [];
  for (let i = 0; i < 2460; i++) lines.push(`  ok            source-${i} HTTP 200`);
  for (let i = 0; i < 200; i++) lines.push(`  unverified    quiet-${i} curl: (28) Connection timed out after 25002 milliseconds`);
  for (let i = 0; i < 12; i++) lines.push(`  dead          gone-${i} HTTP 404`);
  for (let i = 0; i < 19; i++) lines.push(`  server-error  flaky-${i} HTTP 503`);
  for (let i = 0; i < 6; i++) lines.push(`  GONE  20292${i}  Some collection, 1815-2012`);
  const report = lines.join("\n");
  assert.ok(report.length > 100000, "the report alone is far over the limit");
  const body = issueBody(report, "https://github.com/o/r/actions/runs/1");
  assert.ok(body.length < 65536, "body is " + body.length);
  assert.match(body, /dead 12 · unreachable 0 · server-error 19 · odd 0 · GONE 6/);
  assert.match(body, /dead          gone-11 HTTP 404/, "every dead source is named");
  assert.match(body, /GONE  202920/, "a collection that has gone is named");
  assert.ok(!/source-1 HTTP 200|quiet-1 curl/.test(body), "ok and unverified lines are not pasted in");
  /* a flood of real failures is cut to the limit, and says so */
  const flood = issueBody(Array.from({ length: 5000 }, (_, i) => `  dead          d-${i} HTTP 404`).join("\n"), "");
  assert.ok(flood.length < 65536 && flood.length <= LIMIT + 1000, "flood body is " + flood.length);
  assert.match(flood, /shortened: 5000 lines in all/);
  assert.match(read(".github/workflows/linkcheck.yml"), /require\('\.\/scripts\/linkcheck-issue-body\.js'\)/, "the workflow uses it");
});

test("the privacy page names every outside host the live pages were seen contacting (re-read against the network list, 29 Dec 2026)", () => {
  const priv = read("site/src/pages/privacy.astro");
  /* measured on 14 live pages: fonts, the counter, the map tiles, and the Atlas's own two services */
  for (const host of ["fonts.googleapis.com", "fonts.gstatic.com", "gc.zgo.at", "recordatlas.goatcounter.com", "server.arcgisonline.com", "tiles.openfreemap.org", "tile.opentopomap.org", "ai.recordatlas.org", "api.recordatlas.org"])
    assert.ok(priv.includes(host), "privacy page does not name " + host);
});

/* ---------- 4. the change feed ---------- */

const { atomFeed } = await import(pathToFileURL(path.join(SITE, "src/lib/atom-feed.js")).href);
const OPTS = { site: "https://recordatlas.org", name: "Record Atlas", tagline: "t" };

test("the feed is one entry per day, newest first, every link on recordatlas.org", () => {
  const x = atomFeed([
    { date: "2026-12-26", kind: "new", headline: "A", href: "/read/" },
    { date: "2026-12-27", kind: "new", headline: "B", href: "/" },
    { date: "2026-12-27", kind: "fixed", headline: "C & <D>", href: "/place/senj/" },
    { date: "not a date", headline: "bad" }, { date: "2026-12-25" }, null,
  ], OPTS);
  assert.equal((x.match(/<entry>/g) || []).length, 2, "two days, bad rows skipped");
  assert.ok(x.indexOf("#2026-12-27") < x.indexOf("#2026-12-26"));
  assert.match(x, /<updated>2026-12-27T12:00:00Z<\/updated>\n  <entry>/);
  assert.ok(!/github\.io|daviddef/.test(x));
  assert.match(x, /https:\/\/recordatlas\.org\/place\/senj\//);
  assert.match(x, /C &amp;amp; &amp;lt;D&amp;gt;/, "escaped once for XML, once as the HTML inside it");
  assert.ok(!/<rights>/.test(x), "no licence is guessed in the feed");
});

test("the real What's new list makes a feed with weeks of entries, not one", () => {
  const news = JSON.parse(fs.readFileSync(path.join(SITE, "src/data/whats-new.json"), "utf8"));
  const x = atomFeed(news.entries, OPTS);
  assert.ok((x.match(/<entry>/g) || []).length >= 20);
  assert.ok(!/github\.io/.test(x));
  assert.match(fs.readFileSync(path.join(SITE, "src/pages/feed.xml.js"), "utf8"), /whats-new\.json/);
});

/* ---------- 5. the privacy page tells the truth ---------- */

test("the privacy page says where Leaflet comes from, and discloses the allowance request /read/ makes on load", () => {
  const p = read("site/src/pages/privacy.astro");
  assert.ok(!/Leaflet<\/b>, the mapping library, from the Cloudflare CDN/.test(p));
  assert.match(p, /served from this site, not from a CDN/);
  assert.match(p, /how many\s+reads you have left as soon as it opens/);
  assert.ok(fs.existsSync(path.join(SITE, "public/vendor/leaflet/leaflet.min.js")), "Leaflet really is served from this site");
});

test("the footer says the counter sets no cookies, not that the site has none", () => {
  const b = read("site/src/layouts/Base.astro");
  assert.match(b, /visits counted without cookies/);
  assert.ok(!/visits, no cookies/.test(b));
});

/* ---------- 6. where a GEDCOM may connect ---------- */

test("the canvas document that parses a GEDCOM can connect only to itself", () => {
  const canvas = read("site/public/roots/canvas.html");
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(canvas)[1];
  const connect = /connect-src ([^;]+)/.exec(csp)[1].trim();
  assert.equal(connect, "'self'", "canvas.html connect-src");
  const roots = /Content-Security-Policy" content="([^"]+)"/.exec(read("site/src/pages/roots/index.astro"))[1];
  assert.equal(/connect-src ([^;]+)/.exec(roots)[1].trim(), "'self'", "the Roots page connect-src");
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /form-action 'none'/);
});

test("only the Tree Canvas shell may open a link, and it says that is why", () => {
  const shell = read("site/src/pages/tree-canvas/index.astro");
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(shell)[1];
  const hasScheme = /connect-src[^;]*\shttps:(\s|;|$)/.test(csp);
  if (hasScheme) {
    assert.ok(fs.existsSync(path.join(SITE, "public/roots/js/openlink.js")), "https: is there for the open-a-link feature, which must exist");
    assert.match(shell, /open a file from a link|Open a file from a link|Open link/i);
  }
  assert.match(csp, /frame-src 'self'/, "the canvas is framed from this site only");
});
