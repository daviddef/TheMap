/* RECENT STORIES (David, 26 Dec 2026: «mini cards for our last used stories … saved to the research and to our online save»). Every story told is kept on its own, the last ten; they
   are in the same store as saved stories, so the research file (backup, devices, the six-word online copy) carries them. Every name here is invented. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { webcrypto } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(here, "../public/js", f), "utf8");
const load = (f) => { const m = { exports: {} }; new Function("module", SRC(f))(m); return m.exports; };
const RC = load("story-recent.js"), RF = load("research-file.js"), Pure = load("stories.js");

/* the store with its browser half: a fake window with a localStorage held in memory */
function browserStore() {
  const mem = new Map();
  const win = { document: { dispatchEvent() {} }, CustomEvent: function () {}, crypto: webcrypto, localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } };
  const m = { exports: {} }; new Function("window", "module", SRC("stories.js"))(win, m);
  return { S: m.exports, mem };
}
const WORDS = (n) => `My grandfather Ljubo number ${n} was born in Senj in 1901 and moved to Johannesburg.`;

test("a story told is kept as a recent story, and list() still means the saved ones", () => {
  const { S } = browserStore();
  const id = S.keepRecent({ text: WORDS(1), name: "Ljubo’s story", gist: "2 people · 2 places" });
  assert.ok(id);
  assert.equal(S.list().length, 0, "not among the saved stories");
  const r = S.recent(); assert.equal(r.length, 1);
  assert.equal(r[0].name, "Ljubo’s story"); assert.equal(r[0].gist, "2 people · 2 places"); assert.equal(r[0].auto, true);
  assert.equal(S.textOf(r[0]), WORDS(1));
});

test("the same story is edited in place while it is being told: no copy per keystroke", () => {
  const { S } = browserStore();
  const id = S.keepRecent({ text: WORDS(1), name: "Ljubo’s story" });
  const id2 = S.keepRecent({ id, text: WORDS(1) + " He died in 1975.", name: "Ljubo’s story", gist: "3 places" });
  assert.equal(id2, id); assert.equal(S.recent().length, 1);
  assert.match(S.textOf(S.get(id)), /died in 1975/);
  assert.equal(S.get(id).pieces.length, 1, "one piece, replaced");
});

test("the same words are never kept twice, and a very short text is not a story", () => {
  const { S } = browserStore();
  const a = S.keepRecent({ text: WORDS(1), name: "A" }), b = S.keepRecent({ text: WORDS(1), name: "A" });
  assert.equal(a, b); assert.equal(S.recent().length, 1);
  assert.equal(S.keepRecent({ text: "My father" }), null);
  assert.equal(S.recent().length, 1);
});

test("only the last ten are kept; the oldest roll off and are remembered as removed", () => {
  const { S } = browserStore();
  for (let i = 1; i <= 13; i++) S.keepRecent({ text: WORDS(i), name: "Story " + i });
  const r = S.recent();
  assert.equal(r.length, 10);
  assert.equal(r[0].name, "Story 13", "newest first");
  assert.ok(!r.some((s) => s.name === "Story 1" || s.name === "Story 3"), "the oldest are gone");
  assert.equal(Object.keys(S.load().gone).length, 3, "and remembered, so a merge cannot bring them back");
});

test("Keep makes a recent story a saved one, and it no longer rolls off", () => {
  const { S } = browserStore();
  const id = S.keepRecent({ text: WORDS(1), name: "Keep me" });
  assert.ok(S.keep(id));
  assert.equal(S.recent().length, 0); assert.equal(S.list().length, 1); assert.equal(S.list()[0].name, "Keep me"); assert.equal(S.get(id).auto, undefined);
  for (let i = 2; i <= 15; i++) S.keepRecent({ text: WORDS(i), name: "Later " + i });
  assert.equal(S.list().length, 1, "still there after fifteen more");
});

test("saving the same words on purpose takes the recent copy away", () => {
  const { S } = browserStore();
  S.keepRecent({ text: WORDS(1), name: "A" }); S.keepRecent({ text: WORDS(2), name: "B" });
  assert.equal(S.dropRecentLike(WORDS(1)), 1);
  assert.deepEqual(S.recent().map((s) => s.name), ["B"]);
  assert.equal(S.dropRecentLike("something else entirely"), 0);
});

test("a story kept on one device is kept after a merge, and a removal on one stays removed", () => {
  const a = { v: 1, stories: { s1: { id: "s1", name: "N", created: "2026-12-26T00:00:00Z", updated: "2026-12-26T01:00:00Z", pieces: [{ id: "p", kind: "story", text: WORDS(1), added: "2026-12-26T00:00:00Z" }], pgone: {}, auto: true, gist: "x" } }, gone: {} };
  const b = JSON.parse(JSON.stringify(a)); delete b.stories.s1.auto; delete b.stories.s1.gist; b.stories.s1.updated = "2026-12-26T00:30:00Z";
  const m = Pure.merge(a, b);
  assert.equal(m.stories.s1.auto, undefined, "kept on the other device: kept");
  const gone = { v: 1, stories: {}, gone: { s1: "2026-12-26T02:00:00Z" } };
  assert.equal(Object.keys(Pure.merge(a, gone).stories).length, 0, "removed later: stays removed");
});

test("the store cleaner keeps the recent flag, caps recent stories at ten, and bounds the removal memory", () => {
  const many = {}; for (let i = 0; i < 14; i++) many["a" + i] = { id: "a" + i, name: "N" + i, updated: "2026-12-26T00:00:" + String(10 + i), pieces: [], pgone: {}, auto: true, gist: "g" };
  const d = Pure.clean({ stories: many, gone: Object.fromEntries(Array.from({ length: 500 }, (_, i) => ["g" + i, "2026-12-" + String(1 + (i % 25)).padStart(2, "0")])) });
  assert.equal(Object.values(d.stories).filter((s) => s.auto).length, 10);
  assert.ok(Object.keys(d.gone).length <= 400, "removal memory is bounded: " + Object.keys(d.gone).length);
});

test("the research file carries recent stories: the backup, the online copy and a restore", () => {
  const { S } = browserStore();
  S.keepRecent({ text: WORDS(1), name: "In the backup", gist: "1 person" });
  const doc = S.load();
  const file = RF.buildBackup({}, {}, 0, { stories: doc });
  const back = RF.parseAny(JSON.stringify(file));
  const ids = Object.keys(back.stories.stories);
  assert.equal(ids.length, 1);
  assert.equal(back.stories.stories[ids[0]].auto, true, "still a recent story after the round trip");
  const other = browserStore().S;
  assert.equal(other.recent().length, 0);
  other.mergeIn(back.stories);
  assert.equal(other.recent().length, 1, "restored on another device");
  assert.equal(other.recent()[0].name, "In the backup");
});

test("the card's helpers: how long ago, what was found, the first words", () => {
  const now = Date.parse("2026-12-26T12:00:00");
  assert.equal(RC.age("2026-12-26T08:00:00", now), "today");
  assert.equal(RC.age("2026-12-25T23:00:00", now), "yesterday");
  assert.equal(RC.age("2026-12-23T10:00:00", now), "3 days ago");
  assert.equal(RC.gist(3, 4), "3 people · 4 places"); assert.equal(RC.gist(1, 1), "1 person · 1 place"); assert.equal(RC.gist(0, 2), "2 places"); assert.equal(RC.gist(0, 0), "");
  assert.equal(RC.snippet("a  b\n c", 20), "a b c");
  assert.ok(RC.snippet("x".repeat(200), 50).length <= 50);
});

test("the page keeps the story a few seconds after the reading settles, never while a saved story is open, and the cards are text, not markup", () => {
  const page = SRC("story-page.js"), rc = SRC("story-recent.js"), res = SRC("research-stories.js");
  assert.match(page, /window\.raStoryRecent\.soon\(\)/, "kept after the reading");
  assert.match(page, /if \(CUR \|\| !parsed \|\| !last\) return \{ skip: true \}/, "not while a saved story is open");
  assert.doesNotMatch(rc + res, /innerHTML/, "the reader's words are never put in as markup");
  assert.match(rc, /setTimeout\(keepNow, 3000\)/);
  assert.match(res, /Recent stories/, "and they are on the research page");
});
