/* THE REQUEST BOX ("Something you'd like to see, or a problem? Tell me and I'll get it done"): when it may show, what it may send, and that the rest of the
   site is wired to it. The decisions are pure (window.RARequest), so they run here without a browser; the look is checked by hand in the browser pane.
   Nothing here needs the built site or the generated data, so a pull request can run it. */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const SRC = read("public/js/request-box.js");

/* run the script with a window that has no document: it exports its decisions and stops */
const R = (() => { const w = {}; vm.runInNewContext(SRC, { window: w }); return w.RARequest; })();
const DAY = 86400000, NOW = Date.UTC(2026, 11, 18, 12);
const three = { d: ["2026-12-10", "2026-12-14", "2026-12-18"], until: 0, sent: 0 };
const page = (path, extra = {}) => ({ now: NOW, path, framed: false, saveData: false, ...extra });

test("it never shows on a first visit, or a second: three different days are needed", () => {
  assert.equal(R.eligible({ d: [], until: 0, sent: 0 }, page("/read/")), "new");
  assert.equal(R.eligible({ d: ["2026-12-18"], until: 0, sent: 0 }, page("/read/")), "new");
  assert.equal(R.eligible({ d: ["2026-12-17", "2026-12-18"], until: 0, sent: 0 }, page("/read/")), "new");
  assert.equal(R.eligible(three, page("/read/")), "yes");
});

test("visits count days, not page loads, and only the last eight dates are kept", () => {
  let s = { d: [], until: 0, sent: 0 };
  for (let i = 0; i < 5; i++) s = R.visit(s, "2026-12-18");
  assert.equal(JSON.stringify(s.d), JSON.stringify(["2026-12-18"]), "the same day is one visit");
  for (let i = 1; i <= 12; i++) s = R.visit(s, `2026-11-${String(i).padStart(2, "0")}`);
  assert.equal(s.d.length, 8);
  assert.equal(s.d[s.d.length - 1], "2026-11-12");
});

test("full-screen tools never get the box: the map, the Tree Canvas, Orbit, the old tree views, the history theatre", () => {
  for (const p of ["/", "/tree-canvas/", "/tree-canvas/publish/", "/orbit/", "/roots/", "/roots/index.html", "/history/", "/tree-canvas"]) assert.equal(R.eligible(three, page(p)), "tool", p);
  for (const p of ["/read/", "/whats-new/", "/surname/defranceschi/", "/start/", "/privacy/", "/place/senj/", "/search/"]) assert.equal(R.eligible(three, page(p)), "yes", p);
});

test("it stays away while hidden, framed or on a saved-data connection, and after No thanks or a sent request", () => {
  assert.equal(R.eligible(three, page("/read/", { framed: true })), "frame");
  assert.equal(R.eligible(three, page("/read/", { saveData: true })), "save-data");
  assert.equal(R.eligible({ ...three, until: R.later(NOW, R.HIDE_DAYS) }, page("/read/")), "later");
  assert.equal(R.eligible({ ...three, until: NOW - 1 }, page("/read/")), "yes", "the pause is over");
  assert.equal(R.HIDE_DAYS, 60);
  assert.equal(R.later(NOW, 60), NOW + 60 * DAY);
});

test("what is stored on the device is read defensively: junk, a wrong shape or an old format never breaks the page", () => {
  const j = (x) => JSON.stringify(x);   /* the script runs in its own context, so compare by value */
  assert.equal(j(R.normalise(null)), j({ d: [], until: 0, sent: 0 }));
  assert.equal(j(R.normalise("not json")), j({ d: [], until: 0, sent: 0 }));
  assert.equal(j(R.normalise('{"d":"2026-12-18","until":"x"}')), j({ d: [], until: 0, sent: 0 }));
  assert.equal(j(R.normalise('{"d":["2026-12-18","<b>x</b>",5],"until":99,"sent":2}')), j({ d: ["2026-12-18"], until: 99, sent: 2 }));
});

test("it sends nothing until Send is pressed, and then only the words and the page path", () => {
  const posts = SRC.match(/W\.fetch\(API \+ "feedback"/g) || [];
  assert.equal(posts.length, 1, "exactly one place sends");
  const before = SRC.slice(0, SRC.indexOf('send.onclick'));
  assert.ok(!before.includes('API + "feedback"'), "the one POST sits inside the Send button's handler");
  assert.ok(/W\.fetch\(API \+ "health"/.test(SRC), "the only other request is the health check (a GET)");
  const body = SRC.match(/JSON\.stringify\(\{ kind: "request"[^)]*\)/)[0];
  assert.match(body, /text: text/); assert.match(body, /page: W\.location\.pathname/);
  assert.ok(!/location\.(search|hash|href)/.test(SRC), "never the query or the #fragment: a story typed into a link must not go");
  assert.ok(!/credentials: "include"|cookie/i.test(SRC.replace(/\/\*[\s\S]*?\*\//g, "")), "no cookie, no credentials");
});

test("it asks the service first: no box that goes nowhere, and no box without its stylesheet", () => {
  assert.ok(SRC.indexOf("healthy(") < SRC.indexOf("if (ok) show()"), "health, then show");
  assert.match(SRC, /css\.onerror = function \(\) \{ busy = false; \}/, "no style, no box");
  assert.match(SRC, /css\.rel = "stylesheet"; css\.href = "\/js\/request-box\.css"/);
  assert.match(SRC, /API = "https:\/\/feedback\.recordatlas\.org\/v1\/"/);
});

test("the box is for a person at rest: touched the page, 25 seconds, nobody typing, the tab visible", () => {
  assert.match(SRC, /WAIT = 25000/);
  assert.match(SRC, /D\.visibilityState !== "visible" \|\| typing\(\) \|\| !touched/);
  assert.match(SRC, /\["pointerdown", "touchstart", "keydown", "scroll"\]/);
});

test("the wording is David's, the page is anonymous and says so, and it can be closed from the keyboard", () => {
  assert.match(SRC, /Something you’d like to see, or a problem\?/);
  assert.match(SRC, /Tell me and I’ll get it done\./);
  assert.match(SRC, /Anonymous, and shown to everyone on the requests page/, "it says before sending that requests are public");
  assert.match(SRC, /anyone who may be alive/);
  assert.match(SRC, /see\.href = "\/requests\/"/, "and links to the list");
  assert.match(SRC, /e\.key === "Escape"/);
  assert.match(SRC, /<label|el\("label"/, "the field has a label");
  assert.match(SRC, /setAttribute\("role", "status"\)/, "the result is announced");
});

test("the stylesheet keeps the field at 16px (so iOS does not zoom) and follows both themes", () => {
  const css = read("public/js/request-box.css");
  assert.match(css, /\.ra-req textarea \{[^}]*font-size: 16px/);
  assert.match(css, /html\[data-theme="light"\] \.ra-req/);
  assert.match(css, /prefers-color-scheme: light/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /safe-area-inset-bottom/);
});

test("every page with the menu loads it, and it is told on the privacy page and in the Worker's notes", () => {
  const theme = read("public/js/theme.js");
  assert.match(theme, /s\.src = "\/js\/request-box\.js"; s\.defer = true/);
  assert.match(theme, /window\.RARequest \|\| window\.top !== window\.self/);
  const privacy = read("src/pages/privacy.astro");
  assert.match(privacy, /If you send a request/);
  assert.match(privacy, /no name, email address, IP address, browser details, cookie or account/i);
  assert.match(privacy, /What you send is shown to everyone/, "the privacy page says requests are public");
  assert.match(privacy, /u\("\/requests\/"\)/);
  assert.match(privacy, /ra-request/);
  assert.match(read("../workers/feedback/README.md"), /the box stays hidden until you\s+deploy this Worker/);
});

test("What's new has a Request kind, in the page, its filter, the data check and the entry test", () => {
  const page = read("src/pages/whats-new.astro");
  assert.match(page, /request: \{ label: "Request", plural: "requests"/);
  assert.match(page, /\["new", "better", "fixed", "research", "request"\]\.map/);
  assert.match(page, /\.chip\.new, \.chip\.request/);
  assert.match(read("../scripts/check-data.py"), /"fixed", "research", "request"\)/);
  assert.match(read("test/whats-new.test.js"), /"research", "request"\]\.includes\(e\.kind\)/);
});

/* THE PUBLIC LIST (/requests/): David chose that everyone may read the anonymous requests (18 Dec 2026). */
const LIST = read("public/js/requests-list.js");
const L = (() => { const w = {}; vm.runInNewContext(LIST, { window: w }); return w.RARequests; })();

test("the list shapes what the service returns: plain items, at most 100, junk dropped, never repaired", () => {
  const items = L.shape([
    { id: "a/1", t: "2026-12-18T12:35:23Z", text: "an idea", page: "/read/", status: "done" },
    { t: "2026-12-17T01:00:00Z", text: "  ", page: "/x/" },
    { t: "nope", text: "no date", page: "https://evil.example/x", status: "weird" },
    { t: "2026-13-01T00:00:00Z", text: "bad month", page: "/a b/" },
    null, 5, { text: 7 },
  ]);
  assert.equal(items.length, 3);
  assert.equal(JSON.stringify(items[0]), JSON.stringify({ date: "18 Dec 2026", text: "an idea", page: "/read/", status: "done" }));
  assert.equal(items[1].date, ""); assert.equal(items[1].page, ""); assert.equal(items[1].status, "open", "an odd status is just open");
  assert.equal(items[2].date, ""); assert.equal(items[2].page, "");
  assert.equal(L.shape("not a list").length, 0); assert.equal(L.shape(null).length, 0);
  assert.equal(L.shape(Array.from({ length: 250 }, (_, i) => ({ t: "2026-12-18T00:00:00Z", text: "n" + i }))).length, 100);
  assert.equal(L.shape([{ text: "x".repeat(2000) }])[0].text.length, 600);
});

test("a visitor's words are only ever text on the page: never markup, never a link they chose", () => {
  const code = LIST.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/.test(code), "no way to turn text into markup or code");
  assert.match(code, /el\("p", "rq-text", it\.text\)/, "the words go in with textContent");
  assert.match(code, /\^\\\/\[A-Za-z0-9\\-_\\\/\]\{0,78\}\$/, "a page path becomes a link only when it is a plain site path");
  assert.match(code, /credentials: "omit"/);
  assert.equal(L.API, "https://feedback.recordatlas.org/v1/requests");
  const xss = L.shape([{ text: '<img src=x onerror=alert(1)>', page: 'javascript:alert(1)', t: "2026-12-18T00:00:00Z" }])[0];
  assert.equal(xss.text, '<img src=x onerror=alert(1)>', "kept as the characters typed (shown as text)");
  assert.equal(xss.page, "", "a javascript: link never survives");
});

test("the page is wired: noindex, the list script, the lead that says what appears, and a link from What's new's kind", () => {
  const page = read("src/pages/requests.astro");
  assert.match(page, /<Base\s+noindex/);
  assert.match(page, /id="rq-status"[^>]*role="status"/);
  assert.match(page, /id="rq-list"/);
  assert.match(page, /u\("\/js\/requests-list\.js"\)/);
  assert.match(page, /appears here without a name/);
});
