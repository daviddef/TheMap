/* The map's one search box (public/js/unified-search.js): a story reads into a card of sections, the empty box offers three doors, and Esc steps back. The behaviour was
   also run in a real browser against a stand-in reader; these lines keep the parts that must not be lost. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../public/js/unified-search.js", import.meta.url), "utf8");

test("a story is a card of sections (who, journey, also, work, told), each chip still presses the panel's own chip", () => {
  for (const h of ["Who", "Journey", "Also", "Work", "Told"]) assert.ok(src.includes('["' + h + '"'), h + " is a section");
  assert.match(src, /var o = src\.children\[i\]; if \(o\) o\.click\(\)/, "a chip presses the panel's chip");
  assert.match(src, /raStoryBox\.clear\(\)/, "the × takes the story off the map");
  assert.doesNotMatch(src, /ra-pill-mode|ra-pill-add|ra-pill-edit/, "the old pile of pills is gone");
});

test("the empty box offers three doors, and the story one opens the story panel", () => {
  assert.match(src, /id = "ra-doors"/);
  for (const d of ['data-d="find"', 'data-d="story"', 'data-d="photo"']) assert.ok(src.includes(d), d);
  assert.match(src, /w === "story"\)\s*\{ if \(window\.raStoryBox\) window\.raStoryBox\.open\(\)/);
  assert.match(src, /doors\.addEventListener\("mousedown", function \(e\) \{ e\.preventDefault\(\); \}\)/, "pressing a door does not take the focus off the box first");
});

test("Esc steps back one level: the card folds, the typing and the story stay", () => {
  assert.match(src, /e\.key === "Escape" && storyMode\) \{ e\.stopImmediatePropagation\(\); compact = true/);
  assert.match(src, /if \(compact\) compact = false;\s+\/\* typing opens the card again/);
});

test("a story is read when the typing pauses, not every 0.8 s while it goes", () => {
  assert.match(src, /tmr = setTimeout\(read, whole \? 0 : \/\[\\s,\.;!\?\]\$\/\.test\(q\.value\) \? 600 : 900\)/, "a pause of 0.9 s reads typing, 0.6 s after a finished word or sentence, and a paste at once");
  assert.doesNotMatch(src, /now - lastRead > 800/, "no read in the middle of a sentence");
  assert.match(src, /e\.key === "Enter" && looksLikeStory\(q\.value\)\) \{[^}]*read\(true\)/, "Enter reads it at once");
});

test("typing does not flash the Reading card or redraw the map for words already read", () => {
  const input = src.slice(src.indexOf('q.addEventListener("input"'), src.indexOf('q.addEventListener("keydown"'));
  assert.doesNotMatch(input, /thinking = true/, "no Reading card on a key press");
  assert.match(src, /if \(t === lastText && !force\) return;/, "the same words are not read twice");
  assert.match(src, /setTimeout\(function \(\) \{ thinking = true; mirror\(\); \}, window\.raStory \? 400 : 0\)/, "Reading shows only if a read is still going after 0.4 s, or at once while the reader is still being fetched");
  const drawer = readFileSync(new URL("../public/js/story-drawer.js", import.meta.url), "utf8");
  assert.doesNotMatch(drawer, /setText: function \(t\) \{[^\n]*lastSig = ""/, "setText keeps the signature, so an unchanged story is not drawn again");
});

test("resetSearch is not mistaken for typing and gives the caret back", () => {
  const fn = src.slice(src.indexOf("function resetSearch()"), src.indexOf("function readDone()") > -1 ? src.indexOf("/* \"Reading what you wrote") : undefined);
  assert.match(fn, /resetting = true/, "the empty value sent to the map's search is marked");
  assert.match(fn, /setSelectionRange\(a, b/, "the caret and selection go back where they were");
  assert.match(src, /q\.addEventListener\("input", function \(e\) \{\s+if \(resetting\) return;/, "our own listener ignores the marked event, so the story is not cleared on every key");
});

test("starting a story closes the place card the first words opened, and the save panel is plain", () => {
  const fn = src.slice(src.indexOf("function resetSearch()"), src.indexOf("function read()"));
  assert.match(fn, /#ra-body \.at-h h3/, "the place card heading is compared with what was typed");
  assert.match(fn, /ra-sheet-d/, "the map's own close button (the cross, not the put-down bar) closes it");
  const sd = readFileSync(new URL("../src/components/StoryDrawer.astro", import.meta.url), "utf8");
  assert.match(sd, /<a href=\{u\("\/my-research\/#story"\)\}>My research<\/a>/, "the saved stories are a link");
  assert.doesNotMatch(sd, /Roots &amp; Routes/, "the tree page is called the Tree Canvas");
});

test("a story on the map stands alone, and the card does not repeat the words", () => {
  assert.doesNotMatch(src, /mk\("p", "rs-words"/, "the box grows to show the words, so the card does not echo them");
  const map = readFileSync(new URL("../src/components/RecordMap.astro", import.meta.url), "utf8");
  assert.match(map, /storyQuiet = !!storyCcs/, "the map goes quiet when the story reports its countries");
  assert.match(map, /if \(storyQuiet\) want = false;/, "the shelf and clusters are not drawn while it is quiet");
  assert.match(map, /if \(storyQuiet\) \{\s+LAYERS\.concat/, "the other layers step off the map");
});

test("the one box is a growing text box in the mock-up's shape: 50px, 16px radius, Fraunces 17px", () => {
  const map = readFileSync(new URL("../src/components/RecordMap.astro", import.meta.url), "utf8");
  assert.match(map, /<textarea id="ra-q" rows="1"/, "a text box that can grow, not a one-line input");
  assert.doesNotMatch(map, /<input id="ra-q"/);
  assert.match(map, /\.ra-bar-find \{ --ra-ctl: 50px; align-items: flex-start; \}/, "one height for the box and the buttons, level with the first line");
  assert.match(map, /\.ra-bar-find #ra-q \{[^}]*font: 400 17px\/1\.45 var\(--serif\)[^}]*border-radius: 16px/);
  assert.match(src, /function grow\(\) \{ q\.style\.height = "auto"/, "it grows with what is written");
  assert.match(src, /e\.key === "Enter" && !e\.isComposing && \(!e\.shiftKey \|\| !looksLikeStory\(q\.value\)\)\) e\.preventDefault\(\)/, "Enter searches; it never adds a line to a place search");
  assert.match(src, /top:calc\(var\(--ra-ctl,38px\) \/ 2\)/, "the + and the Story badge stay on the first line");
});

test("a picture added in the box is shown in the card, even folded: a thumbnail to tap large and a cross to take it off", () => {
  assert.match(src, /raStoryBox\.pictures\(\)/, "the card asks the drawer, which holds them, for the pictures");
  assert.match(src, /mk\("div", "rs-pics"\)/);
  assert.match(src, /im\.setAttribute\("role", "button"\)/, "the thumbnail is a control");
  assert.match(src, /raStoryBox\.viewPicture\(i\)/); assert.match(src, /raStoryBox\.removePicture\(i\)/);
  const at = src.indexOf('var pics = window.raStoryBox'), body = src.indexOf("if (!compact) {", at);
  assert.ok(at > 0 && body > at, "the strip is drawn before, and outside, the part that folds away");
  assert.doesNotMatch(src, /innerHTML = [^;]*pc\.url/, "no markup is built from a picture's address");
  const drawer = readFileSync(new URL("../public/js/story-drawer.js", import.meta.url), "utf8");
  assert.match(drawer, /window\.raStoryBox = \{[\s\S]*pictures: function \(\) \{ return api && api\.pictures/, "the public box hands the pictures out, not only the drawer inside it"); assert.match(drawer, /viewPicture: function \(i\)/); assert.match(drawer, /removePicture: function \(i\)[^\n]*files\.splice\(i, 1\); drawShots\(\)/);
});

test("a pasted story is read at once, with the Reading card up straight away, and the reader is fetched when the box is clicked", () => {
  const input = src.slice(src.indexOf('q.addEventListener("input", function (e) {\n    if (resetting) return;'), src.indexOf('q.addEventListener("keydown", function (e) {\n    if (e.key === "Enter" && looksLikeStory'));
  assert.match(input, /e\.inputType === "insertFromPaste" \|\| e\.inputType === "insertFromDrop" \|\| grew > 40/, "a paste, a drop or a jump of more than a line arrives whole");
  assert.match(input, /read, whole \? 0 :/, "and is read without waiting for a typing pause");
  assert.doesNotMatch(input, /thinking = true/, "typing still never flashes the Reading card");
  assert.match(src, /lastLen = 0; grow\(\)/, "taking the story away forgets the length it had");
  assert.match(src, /q\.addEventListener\("focus", function \(\) \{[^}]*raStoryBox\.warm\(\)/, "clicking into the box starts the reader's download");
  const drawer = readFileSync(new URL("../public/js/story-drawer.js", import.meta.url), "utf8");
  const warm = drawer.slice(drawer.indexOf("function warm()"), drawer.indexOf("function ensure()"));
  for (const f of ["atlas-summary.js", "shard-key.js", "story-engine.js"]) assert.ok(warm.includes(f), f + " is preloaded");
  assert.match(warm, /rel = "preload"; l\.as = "script"/, "a preload, so nothing runs before a story is read");
  assert.match(drawer, /warm: warm,/, "the box can ask for it");
});

test("a story with people and no place is not met with silence, and a surname answer typed a moment before does not stay under it", () => {
  /* David (24 Dec 2026, iPad): «My grandfather was mark, my father was peter. I have 1 brother.» left the answer for «Mygran» on the screen and said nothing about a story */
  const input = src.slice(src.indexOf('q.addEventListener("input", function (e) {\n    if (resetting) return;'), src.indexOf('q.addEventListener("keydown", function (e) {\n    if (e.key === "Enter" &&'));
  assert.match(input, /if \(!storyMode\) \{ var ans = document\.getElementById\("ra-body"\); if \(ans && !ans\.hidden\) ans\.hidden = true;[^\n]*\n\s*storyMode = true; resetSearch\(\);/, "the story takes the surname answer off");
  assert.match(src, /else if \(storyMode && lastText && looksLikeStory\(lastText\)\) \{/, "a read story with nothing to draw is said to be taken as a story");
  assert.match(src, /That reads like a family story/);
  assert.match(src, /mk\("button", "rs-go", "Open your story \\u2192"\); ob\.type = "button"; ob\.addEventListener\("click", function \(\) \{ window\.raStoryBox\.handoff\(\); \}\)/, "and offers the story page, which draws the people with no place");
});
