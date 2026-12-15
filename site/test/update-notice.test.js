/* THE "NEW VERSION AVAILABLE" NOTE: the build writes /version.json, a page that stays open compares it with the one it first saw.
   Nothing here needs the built site or the generated data, so a pull request can run it. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COUNTS, WATCH_DIRS, buildVersion, fingerprint, parseTree, versionIntegration } from "../build-version.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

test("the fingerprint is 12 hex characters, ignores order, and changes when one file changes", () => {
  const a = [["site/src/pages/a.astro", "1".repeat(40)], ["site/public/js/b.js", "2".repeat(40)]];
  const f = fingerprint(a);
  assert.match(f, /^[0-9a-f]{12}$/);
  assert.equal(fingerprint([...a].reverse()), f);
  assert.notEqual(fingerprint([a[0], ["site/public/js/b.js", "3".repeat(40)]]), f);
  assert.notEqual(fingerprint(a.slice(0, 1)), f);
});

test("only the files a browser runs count: data files and images do not", () => {
  const sha = "a".repeat(40);
  const tree = [
    `100644 blob ${sha}\tsite/public/js/theme.js`, `100644 blob ${sha}\tsite/src/pages/index.astro`, `100644 blob ${sha}\tsite/public/styles.css`,
    `100644 blob ${sha}\tsite/public/tree-canvas/index.html`, `100644 blob ${sha}\tsite/public/research-sessions.json`,
    `100644 blob ${sha}\tsite/public/favicon.ico`, `040000 tree ${sha}\tsite/public/js/sub`,
  ].join("\n");
  assert.deepEqual(parseTree(tree).map((x) => x[0]).sort(), ["site/public/js/theme.js", "site/public/styles.css", "site/public/tree-canvas/index.html", "site/src/pages/index.astro"]);
  assert.ok(COUNTS.test("a.mjs") && COUNTS.test("a.css") && !COUNTS.test("a.json") && !COUNTS.test("a.png"));
  assert.ok(WATCH_DIRS.includes("site/public/js") && WATCH_DIRS.includes("site/public/orbit") && !WATCH_DIRS.some((d) => /data/.test(d)), "data directories are never watched");
});

test("in this repository the version is a real fingerprint, and outside git it is 'dev' (never an error)", () => {
  assert.match(buildVersion(root), /^[0-9a-f]{12}$/);
  const bare = mkdtempSync(join(tmpdir(), "ra-nogit-"));
  try { assert.equal(buildVersion(bare), "dev"); } finally { rmSync(bare, { recursive: true, force: true }); }
});

test("the build hook writes version.json and does not throw when it cannot", () => {
  const out = mkdtempSync(join(tmpdir(), "ra-dist-"));
  try {
    const hook = versionIntegration().hooks["astro:build:done"];
    hook({ dir: pathToFileURL(out + "/") });
    const j = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
    assert.match(j.v, /^([0-9a-f]{12}|dev)$/);
    assert.deepEqual(Object.keys(j), ["v"], "nothing but the version: no date, so every slice of the build writes the same bytes");
    assert.doesNotThrow(() => hook({ dir: pathToFileURL("/nonexistent-dir-for-ra-test/") }));
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("the build is wired to it", () => {
  const cfg = read("astro.config.mjs");
  assert.match(cfg, /import \{ versionIntegration \} from '\.\/build-version\.mjs'/);
  assert.match(cfg, /integrations:\s*\[versionIntegration\(\)\]/);
});

/* the browser side, run with no document: it exports its two pure functions and does nothing else */
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read("public/js/update-notice.js"), ctx);
const U = ctx.RAUpdate;

test("it shows only for a real, different version that was not hidden", () => {
  assert.equal(U.decide("aaaaaaaaaaaa", "bbbbbbbbbbbb", ""), "show");
  assert.equal(U.decide("aaaaaaaaaaaa", "aaaaaaaaaaaa", ""), "none", "same version: nothing to say");
  assert.equal(U.decide("aaaaaaaaaaaa", "bbbbbbbbbbbb", "bbbbbbbbbbbb"), "none", "hidden for that version");
  assert.equal(U.decide("aaaaaaaaaaaa", "cccccccccccc", "bbbbbbbbbbbb"), "show", "a later version shows again");
  assert.equal(U.decide("", "bbbbbbbbbbbb", ""), "none", "never saw a first version: cannot tell");
  assert.equal(U.decide("aaaaaaaaaaaa", "", ""), "none", "the check failed: say nothing");
});

test("'dev', a missing file and junk are not versions", () => {
  assert.equal(U.clean({ v: "dev" }), "");
  assert.equal(U.clean(null), "");
  assert.equal(U.clean({}), "");
  assert.equal(U.clean({ v: 12 }), "");
  assert.equal(U.clean({ v: "<html>" }), "");
  assert.equal(U.clean({ v: "e208972e70cd" }), "e208972e70cd");
});

test("it reads one file from this site and writes no markup of its own", () => {
  const js = read("public/js/update-notice.js");
  assert.match(js, /fetch\("\/version\.json\?_="/);
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/, "text is set with textContent only");
  assert.doesNotMatch(js, /fetch\("https?:/, "no other host");
  assert.match(js, /credentials: "omit"/);
  assert.match(js, /cache: "no-store"/);
});

test("it is loaded where people leave pages open", () => {
  assert.match(read("public/js/theme.js"), /\/js\/update-notice\.js/, "every page with the menu");
  const page = read("src/pages/tree-canvas/index.astro");
  assert.match(page, /<script is:inline src="\/js\/update-notice\.js" defer><\/script>/, "the Tree Canvas page, which has no menu");
  /* its CSP allows exactly what the note needs: a script and a stylesheet from this origin, and a fetch of this origin */
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(page)[1];
  assert.match(csp, /script-src 'self'/); assert.match(csp, /style-src 'self'/); assert.match(csp, /connect-src 'self'/);
});

test("the canvas warns when updating would close a tree that is not kept", () => {
  const app = read("public/tree-canvas/app.js");
  assert.match(app, /window\.raUpdateNote = \(\) => \(window\.RR && !rememberOn\(\) \?/);
});

test("the stylesheet exists, floats, and has a light and a dark look", () => {
  const css = read("public/js/update-notice.css");
  assert.match(css, /\.ra-upd \{[^}]*position: fixed/);
  assert.match(css, /safe-area-inset-top/);
  assert.match(css, /html\[data-theme="light"\] \.ra-upd/);
  assert.match(css, /prefers-color-scheme: light/);
  assert.match(css, /prefers-reduced-motion/);
  assert.ok(readdirSync(join(root, "public/js")).includes("update-notice.css"));
});

/* THE WHOLE FLOW, against a fake page: first version remembered, a different one shows the note, "Update" reloads, "x" hides it for that version only */
function fakePage({ top = true, protocol = "https:", state = "visible" } = {}) {
  const timers = [], listeners = {}, appended = [], store = {}, log = { reloads: 0, fetches: [] };
  const el = (tag) => {
    const e = { tag, children: [], attrs: {}, classes: new Set(), textContent: "", parentNode: null, type: "", className: "" };
    e.classList = { add: (c) => e.classes.add(c), remove: (c) => e.classes.delete(c) };
    e.setAttribute = (k, v) => { e.attrs[k] = v; };
    e.appendChild = (c) => { c.parentNode = e; e.children.push(c); return c; };
    e.removeChild = (c) => { e.children = e.children.filter((x) => x !== c); c.parentNode = null; };
    return e;
  };
  const doc = { readyState: "complete", visibilityState: state, head: el("head"), body: el("body"), createElement: el, addEventListener: (t, f) => { (listeners["doc:" + t] ||= []).push(f); } };
  doc.head.appendChild = (c) => { appended.push(c); c.parentNode = doc.head; if (c.tag === "link") queueMicrotask(() => c.onload && c.onload()); return c; };
  const win = {
    document: doc, location: { protocol, reload: () => { log.reloads++; } },
    sessionStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    setTimeout: (f, ms) => { timers.push({ f, ms, kind: "t" }); return timers.length; }, setInterval: (f, ms) => { timers.push({ f, ms, kind: "i" }); return timers.length; },
    requestAnimationFrame: (f) => f(), addEventListener: (t, f) => { (listeners["win:" + t] ||= []).push(f); },
    fetch: (url, opts) => { log.fetches.push([url, opts]); return win.__next(); },
  };
  win.window = win; win.self = win; win.top = top ? win : {};
  const version = (v) => { win.__next = () => Promise.resolve(v === null ? { ok: false } : { ok: true, json: () => Promise.resolve({ v }) }); };
  const tick = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
  return { win, doc, timers, listeners, appended, store, log, version, tick, box: () => doc.body.children.find((c) => c.className === "ra-upd") };
}
const load = (page) => { vm.createContext(page.win); vm.runInContext(read("public/js/update-notice.js"), page.win); };
const start = async (page) => { page.timers.find((t) => t.kind === "t" && t.ms === 2500).f(); await page.tick(); };

test("flow: remembers the first version, stays quiet while it is unchanged, shows on a new one", async () => {
  const p = fakePage(); p.version("aaaaaaaaaaaa"); load(p); await start(p);
  assert.ok(p.timers.some((t) => t.kind === "i" && t.ms === 10 * 60 * 1000), "asks again every ten minutes");
  p.win.RAUpdate.check(); await p.tick();
  assert.equal(p.box(), undefined, "same version: no note");
  p.version("bbbbbbbbbbbb"); p.win.RAUpdate.check(); await p.tick();
  const b = p.box(); assert.ok(b, "a different version shows the note");
  assert.equal(b.attrs.role, "status"); assert.ok(b.classes.has("on"));
  const [text, go, x] = b.children;
  assert.equal(text.children.length, 0, "no extra line when the page has nothing to add");
  assert.equal(go.textContent, "Update"); assert.equal(x.attrs["aria-label"], "Hide this until the next version");
  assert.equal(p.appended.filter((c) => c.tag === "link" && c.href === "/js/update-notice.css").length, 1);
  assert.ok(p.log.fetches.every(([u, o]) => /^\/version\.json\?_=\d+$/.test(u) && o.cache === "no-store" && o.credentials === "omit"));
  go.onclick(); assert.equal(p.log.reloads, 1, "Update reloads the page");
});

test("flow: x hides it for that version only, and a page can add a line", async () => {
  const p = fakePage(); p.win.raUpdateNote = () => "Your open tree will close."; p.version("aaaaaaaaaaaa"); load(p); await start(p);
  p.version("bbbbbbbbbbbb"); p.win.RAUpdate.check(); await p.tick();
  const b = p.box(); assert.equal(b.children[0].children[0].textContent, "Your open tree will close.");
  b.children[2].onclick(); assert.equal(p.store["ra-update-dismissed"], "bbbbbbbbbbbb"); assert.ok(!b.classes.has("on"));
  p.timers.filter((t) => t.kind === "t" && t.ms === 300).forEach((t) => t.f());
  assert.equal(p.box(), undefined, "removed");
  p.win.RAUpdate.check(); await p.tick(); assert.equal(p.box(), undefined, "not again for the same version");
  p.version("cccccccccccc"); p.win.RAUpdate.check(); await p.tick(); assert.ok(p.box(), "but a later version shows it again");
});

test("flow: silent when there is nothing to compare, nowhere to show, or the tab is hidden", async () => {
  for (const [name, page] of [["no version file", fakePage()], ["dev build", fakePage()]]) {
    page.version(name === "dev build" ? "dev" : null); load(page); await start(page);
    page.version("bbbbbbbbbbbb"); page.win.RAUpdate.check(); await page.tick();
    /* the first real answer after a failed start is remembered, not announced */
    assert.equal(page.box(), undefined, name);
    page.version("cccccccccccc"); page.win.RAUpdate.check(); await page.tick();
    assert.ok(page.box(), name + ": a second, different answer does show it");
  }
  const framed = fakePage({ top: false }); framed.version("aaaaaaaaaaaa"); load(framed);
  assert.equal(framed.timers.length, 0, "inside a frame it does nothing");
  const file = fakePage({ protocol: "file:" }); file.version("aaaaaaaaaaaa"); load(file);
  assert.equal(file.timers.length, 0, "a local file does nothing");
  const hidden = fakePage({ state: "hidden" }); hidden.version("aaaaaaaaaaaa"); load(hidden); await start(hidden);
  hidden.version("bbbbbbbbbbbb"); hidden.win.RAUpdate.check(); await hidden.tick();
  assert.equal(hidden.log.fetches.length, 1, "a hidden tab is not asked (only the start-up read)");
});

test("flow: the note is never shown unstyled", async () => {
  const p = fakePage(); p.version("aaaaaaaaaaaa"); load(p); await start(p);
  const head = p.doc.head, add = head.appendChild;
  head.appendChild = (c) => { c.parentNode = head; if (c.tag === "link") queueMicrotask(() => c.onerror && c.onerror()); return c; };
  p.version("bbbbbbbbbbbb"); p.win.RAUpdate.check(); await p.tick();
  assert.equal(p.box(), undefined, "stylesheet failed: no note");
  head.appendChild = add; p.win.RAUpdate.check(); await p.tick();
  assert.ok(p.box(), "and it shows once the stylesheet loads");
});
