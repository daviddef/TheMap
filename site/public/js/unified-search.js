/* ONE BOX: the search box on the map takes a place, a surname, or a whole story, and a photo or document. A place or a surname is searched as
   it always was. Words that read as a story ("my father is Ivan from Senj, he moved to …") are read AS YOU TYPE: after a short pause the story reader
   (story-drawer.js, window.raStoryBox) draws the people and places on the map, and what it understood forms as pills under the box, each
   one popping in as it is understood and each one tappable. No waiting and no "read this" step; Enter just does it at once. A chip says the
   map is showing a story, with a × that takes it, and the typing, away. The "+" in the box adds a photo or document to the same story.

   Nothing here reads the story itself: this file only decides what a typed line is, and carries it across. Classic script, no libraries. */
(function () {
  "use strict";
  var q = document.getElementById("ra-q"), find = q && q.parentNode;
  if (!q || !find) return;

  /* five words or more, and either a relation or a story verb or simply long: a place name or a surname is never that. */
  function looksLikeStory(v) {
    v = String(v || "").trim();
    var w = v.split(/\s+/).length;
    if (/^(my|our|his|her|their)\s/i.test(v)) return true;   /* nobody searches the map for "my …": it is a story from the first word */
    if (/\b(my|his|her|their|our)\s+(\w+\s+)?(father|mother|dad|mum|mom|grand\w+|uncle|aunt|brother|sister|husband|wife|family|ancestor|name)\b/i.test(v)) return true;
    if (w < 5) return false;
    if (w >= 6 && /\b(born|died|married|moved|emigrated|migrated|came|arrived|left|lived|settled)\b/i.test(v)) return true;
    return v.length >= 70;
  }

  window.raLooksLikeStory = looksLikeStory;   /* ask-search.js asks it, so a story is never taken for a question */

  var css = document.createElement("style");
  css.textContent =
    ".ra-q-add{position:absolute;right:34px;top:calc(var(--ra-ctl,38px) / 2);transform:translateY(-50%);width:28px;height:28px;border:0;border-radius:50%;background:none;color:var(--ink-3,#777);font-size:20px;line-height:1;cursor:pointer;display:grid;place-items:center}" +
    ".ra-q-add:hover,.ra-q-add:focus-visible{color:var(--accent,#1f5c6b);background:var(--accent-wash,rgba(31,92,107,.12));outline:none}" +
    ".ra-find #ra-q,.ra-bar #ra-q,.ra-bar-find #ra-q{padding-right:64px!important;text-overflow:ellipsis}" +
    /* the box: a Story badge and an accent edge say which of the three things the box is doing */
    ".ra-find.ra-story-on #ra-q{border-color:var(--accent,#1f5c6b)!important;box-shadow:0 0 0 3px var(--accent-wash,rgba(31,92,107,.14));padding-right:128px!important}" +
    ".ra-q-ged{position:absolute;left:0;right:0;top:100%;margin-top:6px;padding:8px 12px;border-radius:10px;background:var(--surface,#fff);border:1px solid var(--line,#d9d4c7);color:var(--ink,#1c2b2a);font:500 13px/1.35 var(--sans,system-ui,sans-serif);box-shadow:0 4px 14px rgba(0,0,0,.08);z-index:5}" +
    ".ra-q-badge{position:absolute;right:64px;top:calc(var(--ra-ctl,38px) / 2);transform:translateY(-50%);font:600 10.5px/1 var(--sans,system-ui,sans-serif);letter-spacing:.07em;text-transform:uppercase;color:var(--accent,#1f5c6b);background:var(--accent-wash,rgba(31,92,107,.12));border-radius:99px;padding:5px 9px;pointer-events:none}" +
    ".ra-q-badge[hidden]{display:none}" +
    /* the empty-box panel: three doors */
    "#ra-doors{position:absolute;top:calc(100% + 6px);left:0;right:0;z-index:41;background:var(--panel,#fff);border:1px solid var(--rule-strong,#bbb);border-radius:10px;box-shadow:0 10px 28px rgba(10,20,26,.22);padding:10px}" +
    "#ra-doors[hidden]{display:none}" +
    "#ra-doors .rd-h{font:600 10.5px/1 var(--sans,system-ui,sans-serif);letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3,#777);margin:2px 4px 8px}" +
    "#ra-doors .rd-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}" +
    "#ra-doors .rd-d{all:unset;box-sizing:border-box;cursor:pointer;display:grid;gap:3px;align-content:start;border:1px solid var(--rule,#ccc);border-radius:8px;padding:10px 11px;background:var(--panel-2,transparent)}" +
    "#ra-doors .rd-d:hover,#ra-doors .rd-d:focus-visible{border-color:var(--accent,#1f5c6b);background:var(--accent-wash,rgba(31,92,107,.1))}" +
    "#ra-doors .rd-d b{font:600 13.5px/1.2 var(--sans,system-ui,sans-serif);color:var(--ink,#111)}" +
    "#ra-doors .rd-d span{font:400 12px/1.35 var(--sans,system-ui,sans-serif);color:var(--ink-3,#666)}" +
    "#ra-doors .rd-d em{font:italic 400 12.5px/1.3 var(--serif,Georgia,serif);color:var(--ink-2,#444)}" +
    "@media (max-width:640px){#ra-doors .rd-g{grid-template-columns:1fr}}" +
    /* the story card, instead of a pile of pills */
    "#ra-pills{display:block;margin:-2px 0 12px;border:1px solid var(--accent,#1f5c6b);border-radius:16px;background:var(--panel,#fff);overflow:hidden}" +
    "#ra-pills[hidden]{display:none}" +
    "#ra-pills .rs-top{display:flex;align-items:center;gap:10px;padding:9px 10px 9px 14px;cursor:pointer}" +
    "#ra-pills .rs-dot{flex:none;width:9px;height:9px;border-radius:50%;background:var(--accent,#1f5c6b);box-shadow:0 0 0 4px var(--accent-wash,rgba(31,92,107,.14))}" +
    "#ra-pills .rs-sum{flex:1;min-width:0}" +
    "#ra-pills .rs-sum b{font:600 14.5px/1.25 var(--serif,Georgia,serif);color:var(--ink,#111)}" +
    "#ra-pills .rs-sum small{display:block;font:400 12px/1.3 var(--sans,system-ui,sans-serif);color:var(--ink-3,#666);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    "#ra-pills .rs-ib{flex:none;font:inherit;font-size:12.5px;border:0;background:none;color:var(--ink-3,#666);padding:6px 9px;border-radius:99px;cursor:pointer}" +
    "#ra-pills .rs-go{flex:none;font:inherit;font-size:12.5px;font-weight:600;border:0;background:var(--accent,#1f5c6b);color:#fff;padding:6px 11px;border-radius:99px;cursor:pointer;white-space:nowrap}" +
    ".ra-bar-filters.ra-has-open{display:flex;align-items:center;gap:8px}" +
    "#ra-open-story{flex:none;font:inherit;font-size:14px;font-weight:600;border:0;background:var(--accent,#1f5c6b);color:#fff;min-height:44px;padding:0 16px;border-radius:14px;cursor:pointer;white-space:nowrap}" +
    "#ra-pills.ra-go-moved .rs-go,html.ra-go-moved .sdk-more{display:none}#ra-open-story[hidden]{display:none}#ra-open-story:hover,#ra-open-story:focus-visible{filter:brightness(1.12);outline:2px solid var(--accent-wash,rgba(31,92,107,.25));outline-offset:1px}" +
    "#ra-pills .rs-go:hover,#ra-pills .rs-go:focus-visible{filter:brightness(1.12);outline:2px solid var(--accent-wash,rgba(31,92,107,.25));outline-offset:1px}" +
    "#ra-pills .rs-ib:hover,#ra-pills .rs-ib:focus-visible{background:var(--accent-wash,rgba(31,92,107,.12));color:var(--accent,#1f5c6b);outline:none}" +
    /* a phone: the name and its places get the whole width, and the three buttons go on a row of their own (one word a line before, 7 Dec 2026) */
    "@media (max-width:560px){#ra-pills .rs-top{flex-wrap:wrap;row-gap:4px;padding:10px 12px 8px 14px}#ra-pills .rs-sum{flex:1 1 calc(100% - 30px)}#ra-pills .rs-sum small{white-space:normal}" +
    "#ra-pills .rs-ib,#ra-pills .rs-go{min-height:40px;padding:8px 14px;font-size:14px}#ra-pills .rs-go{margin-left:auto}}" +
    /* the pictures that were added, in sight even when the card is folded: a thumbnail to tap (large) and a cross to take it off */
    "#ra-pills .rs-pics{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;padding:2px 14px 12px}" +
    "#ra-pills .rs-pic{position:relative;flex:none}" +
    "#ra-pills .rs-pic img{display:block;width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid var(--rule,#ccc);cursor:zoom-in;background:var(--panel-2,#eee)}" +
    "#ra-pills .rs-pic button.rs-x{position:absolute;top:-8px;right:-8px;width:26px;height:26px;padding:0;border:0;border-radius:50%;background:#1d2b30;color:#fff;font:inherit;font-size:16px;line-height:1;cursor:pointer}" +
    "#ra-pills .rs-picn{flex:1 1 140px;min-width:0;margin:0;font:400 12px/1.35 var(--sans,system-ui,sans-serif);color:var(--ink-3,#666)}" +
    "#ra-pills .rs-body{border-top:1px solid var(--rule,#ddd)}" +
    "#ra-pills .rs-body[hidden]{display:none}" +
    "#ra-pills .rs-sec{display:grid;grid-template-columns:84px minmax(0,1fr);gap:8px;padding:9px 14px;border-top:1px solid var(--rule,#ddd)}" +
    "#ra-pills .rs-sec h4{margin:3px 0 0;font:600 10.5px/1 var(--sans,system-ui,sans-serif);letter-spacing:.07em;text-transform:uppercase;color:var(--ink-3,#777)}" +
    "#ra-pills .rs-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}" +
    "#ra-pills .ra-pill{font:inherit;font-size:13px;line-height:1.2;padding:4px 10px;border-radius:999px;border:1px solid var(--rule,#ccc);background:var(--panel,#fff);color:var(--ink-2,#444)}" +
    "#ra-pills button.ra-pill{cursor:pointer} #ra-pills button.ra-pill:hover{border-color:var(--accent,#1f5c6b);color:var(--accent,#1f5c6b)}" +
    "#ra-pills .ra-pill.from{border-color:var(--brick,#b3452e);color:var(--brick,#b3452e)} #ra-pills .ra-pill.warn{border-style:dashed}" +
    "#ra-pills .rs-arrow{color:var(--ink-3,#888)}" +
    "#ra-pills .rs-note{font:400 12px/1.4 var(--sans,system-ui,sans-serif);color:var(--ink-3,#666);margin:0;padding:8px 14px 10px;border-top:1px solid var(--rule,#ddd)}" +
    "#ra-pills .rs-act{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid var(--rule,#ddd);background:var(--panel-2,rgba(127,127,127,.06))}" +
    "#ra-pills .rs-act .sp{flex:1}" +
    "#ra-pills .rs-b{font:inherit;font-size:13px;border:1px solid var(--rule,#ccc);background:var(--panel,#fff);color:var(--ink,#111);border-radius:8px;padding:7px 12px;cursor:pointer}" +
    "#ra-pills .rs-b:hover,#ra-pills .rs-b:focus-visible{border-color:var(--accent,#1f5c6b);outline:none}" +
    "#ra-pills .rs-b.p{background:var(--accent,#1f5c6b);border-color:var(--accent,#1f5c6b);color:#fff;font-weight:600}" +
    "#ra-pills .rs-b.g{border-color:transparent;background:none;color:var(--ink-3,#666)}" +
    /* what the reader has found so far, a line at a time: a tick for a result, a still dot for a lookup in hand, a bang for one that failed */
    "#ra-pills .rs-prog{list-style:none;margin:0;padding:0 14px 12px 36px;display:grid;gap:6px}" +
    "#ra-pills .rs-pl{position:relative;font:400 13.5px/1.4 var(--sans,system-ui,sans-serif);color:var(--ink-2,#444);overflow-wrap:anywhere}" +
    "#ra-pills .rs-pl:before{content:'\\2713';position:absolute;left:-19px;top:0;width:14px;text-align:center;color:var(--accent,#1f5c6b);font-weight:700}" +
    "#ra-pills .rs-pl.wait{color:var(--ink-3,#666)}" +
    "#ra-pills .rs-pl.wait:before{content:'';left:-16px;top:.5em;width:8px;height:8px;border-radius:50%;background:var(--accent,#1f5c6b);opacity:.6;animation:ra-rs-pulse 1.3s ease-in-out infinite}" +
    "#ra-pills .rs-pl.note:before{content:'\\2713'}" +
    "#ra-pills .rs-pl.fail{color:var(--brick,#b3452e)}" +
    "#ra-pills .rs-pl.fail:before{content:'!';color:var(--brick,#b3452e)}" +
    "#ra-pills .rs-pl.pop{animation:ra-pl-in .25s ease-out both}" +
    "@keyframes ra-pl-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}" +
    "@keyframes ra-rs-pulse{50%{opacity:.15}}" +
    ".ra-rs-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
    "@keyframes ra-pill-in{0%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:none}}" +
    "#ra-pills .ra-pill.pop{animation:ra-pill-in .3s ease-out both;animation-delay:var(--d,0ms)}" +
    "@media (max-width:560px){#ra-pills .rs-sec{grid-template-columns:1fr;gap:4px}}" +
    "@media (prefers-reduced-motion:reduce){#ra-pills .ra-pill.pop,#ra-pills .rs-pl.pop,#ra-pills .rs-pl.wait:before{animation:none}}";
  document.head.appendChild(css);

  /* the "+" for a photo or a document */
  var add = document.createElement("button"); add.type = "button"; add.className = "ra-q-add"; add.textContent = "+";
  add.setAttribute("aria-label", "Add a photo or document to a story, or a GEDCOM to get a research plan"); add.title = "Add a photo or document to a story, or a GEDCOM to get a research plan";
  var file = document.createElement("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp,.ged,.gedcom"; file.multiple = true; file.hidden = true;
  find.append(add, file);
  var badge = document.createElement("span"); badge.className = "ra-q-badge"; badge.textContent = "Story"; badge.hidden = true; find.append(badge);
  add.addEventListener("click", function () { file.click(); });
  file.addEventListener("change", function () { if (file.files && file.files.length) addFiles(file.files); file.value = ""; });
  /* The list is copied FIRST. input.files, a drop's dataTransfer.files and a paste's clipboardData.files are all emptied the moment their handler returns
     (the input's own "file.value = ''" does it on the very next line), and the story reader loads its scripts before it looks at them: an uncopied list
     arrived empty, so a picture added from the search box was silently dropped. */
  function addFiles(fl) {
    var snap = [].slice.call(fl || []);
    /* A GEDCOM is not a picture of a story: it goes to the Tree Canvas, which opens it on its Plan tab (handoff.js keeps it in this browser only, for the one hop). */
    var ged = snap.filter(function (f) { return /\.(?:ged|gedcom)$/i.test(f && f.name || ""); })[0];
    if (ged) { snap = snap.filter(function (f) { return !/\.(?:ged|gedcom)$/i.test(f && f.name || ""); }); sendGedcom(ged); }
    if (snap.length && window.raStoryBox) window.raStoryBox.addFiles(snap).then(show).catch(function () {});
  }
  function sendGedcom(f) {
    var t = document.createElement("div"); t.className = "ra-q-ged"; t.setAttribute("role", "status"); t.textContent = "Opening " + f.name + " in the Tree Canvas, on its research plan\u2026"; find.append(t);
    Promise.all([f.arrayBuffer(), import("/roots/js/handoff.js")]).then(function (r) { return r[1].putHandoff(f.name, r[0]); })
      .then(function () { location.href = "/tree-canvas/?handoff=1&to=plan"; })
      .catch(function () { t.textContent = "This browser would not hold the file for the hop. Open the Tree Canvas and choose it there."; setTimeout(function () { t.remove(); }, 8000); });
  }
  find.addEventListener("dragover", function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], "Files") > -1) e.preventDefault(); });
  find.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
  q.addEventListener("paste", function (e) { var fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length) { e.preventDefault(); addFiles(fs); } });

  /* typing: a story is taken out of the place search and read live; a place or a name goes on exactly as before */
  /* The box grows with what is written, to about six lines, and goes back to one when it is emptied. A newline is only for a story: in a place search Enter searches (and Shift+Enter does nothing), and a pasted line break becomes a space. */
  function grow() { q.style.height = "auto"; q.style.height = (q.scrollHeight + (q.offsetHeight - q.clientHeight)) + "px"; q.style.overflowY = q.scrollHeight > 156 ? "auto" : "hidden"; }
  q.addEventListener("input", function () {
    if (/\n/.test(q.value) && !looksLikeStory(q.value)) { var p = q.selectionStart; q.value = q.value.replace(/\s*\n\s*/g, " "); try { q.setSelectionRange(p, p); } catch (e) { /* no selection */ } }
    grow();
  }, true);
  q.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing && (!e.shiftKey || !looksLikeStory(q.value))) e.preventDefault(); }, true);
  window.addEventListener("resize", grow);
  var fromBox = false, tmr = null, thinking = false, storyMode = false, lastText = "", thinkTmr = null, lastLen = 0, prog = null, held = false, holdT = 0;
  /* THE MAP STEPS ASIDE WHILE THE STORY IS READ. The reader and the map's background tiles were asking for files at the same moment, and on a phone the tiles (an Esri picture
     each) won. From the first words of a story until its read has settled (and never for more than 8 s), the base map's tiles that have not arrived yet are put on hold, and the
     map's sweep of the rest of the world waits; then they go on. The tiles already on the screen stay, nothing is asked for twice that was not asked for before (a tile put on hold
     is asked for again once, where it was only half through), and a touch on the map lets everything go at once. Leaflet's own tile update is what is held; nothing of ours replaces it. */
  function holdMap(on) {
    var m = window.raHomeMap, L = window.L;
    window.raReaderBusy = !!on;
    clearTimeout(holdT);
    if (on) holdT = setTimeout(function () { holdMap(false); }, 8000);
    if (on === held) return; held = !!on;
    try {
      if (m && L && m.eachLayer) m.eachLayer(function (l) {
        if (!(l instanceof L.GridLayer) || !l._tiles) return;
        if (on && !l.__raHeld) {
          l.__raHeld = true; l._update = function () { /* held: no new tile is asked for */ };
          l.__raStash = [];
          Object.keys(l._tiles).forEach(function (k) { var im = l._tiles[k] && l._tiles[k].el; if (im && im.tagName === "IMG" && !im.complete && im.getAttribute("src")) { l.__raStash.push([im, im.getAttribute("src")]); im.removeAttribute("src"); } });
        } else if (!on && l.__raHeld) {
          l.__raHeld = false; delete l._update;
          (l.__raStash || []).forEach(function (x) { if (x[0].isConnected && !x[0].getAttribute("src")) x[0].setAttribute("src", x[1]); }); l.__raStash = null;
          try { l._update(); } catch (e) { /* the layer went with the map */ }
        }
      });
    } catch (e) { /* a map that is not Leaflet's: nothing held */ }
    if (!on && window.raDrainTail) window.raDrainTail();
  }
  document.addEventListener("pointerdown", function (e) { if (held && e.target && e.target.closest && e.target.closest("#ra-map .leaflet-container, .leaflet-container")) holdMap(false); }, true);
  /* what the reader tells as it goes (story-drawer.js): lines that fill in. A screen reader hears each line once, as it is finished, in one polite announcement. */
  var live = document.createElement("div"); live.className = "ra-rs-live"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); live.setAttribute("aria-atomic", "true");
  var said = Object.create(null), sayT = 0, sayQ = [];
  function announce(lines) {
    lines.forEach(function (l) { if (l.state === "wait") return; var k = l.key + "|" + l.text; if (!said[k]) { said[k] = 1; sayQ.push(l.text); } });
    if (!sayQ.length) return;
    clearTimeout(sayT); sayT = setTimeout(function () { live.textContent = sayQ.join(". "); sayQ = []; }, 700);
  }
  document.addEventListener("ra-story-progress", function (e) {
    prog = e.detail || null;
    if (prog && prog.lines) announce(prog.lines);
    if (thinking) mirror();
  });
  /* The place search runs on its own timers for whatever was typed before this turned into a story ("my n", "my na"). Empty the box for one
     beat so the map's own search clears itself, stop its pending timers, and put the story back. */
  var resetting = false;
  function resetSearch() {
    /* The empty value goes to the map's search only: our own listener below must not see it as the typing stopping being a story (it did, so every key
       press took the story off and put it back), and the caret and selection must come back where they were (they went to the end, so a click in the
       middle of the sentence and a new letter put the letter at the end). */
    var v = q.value, a = q.selectionStart, b = q.selectionEnd, d = q.selectionDirection;
    resetting = true;
    try {
      q.value = "";
      q.dispatchEvent(new Event("input", { bubbles: true }));
      q.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    } finally { resetting = false; }
    clearTimeout(q._t); clearTimeout(q._tf); clearTimeout(q._r);
    /* The map's search leaves its answer in the side panel when the box is emptied (a card headed "my — 156 places" stayed above the story). If the panel
       is still showing the answer to the words the story began with, close it; a place the reader opened for themselves is not headed by their typing. */
    try {
      var hd = document.querySelector("#ra-body .at-h h3"), pn = document.getElementById("ra-sheet-d");
      var fold = function (x) { return String(x || "").toLowerCase().replace(/\s+/g, " ").trim(); };
      if (hd && pn && fold(hd.textContent) && fold(v).indexOf(fold(hd.textContent)) === 0) pn.click();
    } catch (e) { /* the panel is not on this page */ }
    q.value = v; grow();
    try { if (a != null) q.setSelectionRange(a, b, d || "none"); } catch (e) { /* a type that has no selection */ }
  }
  /* "Reading what you wrote…" is for a read that is really taking time: it is shown only if the read is still going after 0.4 s, never on a key press.
     It used to appear on every key while no card was showing and vanish when the read found nothing, so the box below it jumped up and down. */
  function readDone() { clearTimeout(thinkTmr); thinking = false; holdMap(false); show(); }
  function read(force) {
    clearTimeout(tmr); var t = q.value.trim(); if (!t || !window.raStoryBox || !looksLikeStory(t)) return;
    if (t === lastText && !force) return;   /* the same words as the last read: nothing new to understand, so nothing to redraw */
    lastText = t; fromBox = true; prog = null; said = Object.create(null);
    /* the first read downloads the reader (600 KB), which can take seconds on a phone: say so at once. Once it is here a read is quick, and the card only shows if it drags past 0.4 s. */
    if (pills.hidden || !pills.children.length) { clearTimeout(thinkTmr); thinkTmr = setTimeout(function () { thinking = true; mirror(); }, window.raStory ? 400 : 0); }
    holdMap(true);
    window.raStoryBox.start(t).then(readDone).catch(readDone);
  }
  q.addEventListener("input", function (e) {
    if (resetting) return;   /* our own empty value for the map's search, not typing */
    if (window.raStoryBox && window.raStoryBox.warm) window.raStoryBox.warm();   /* the first key: the reader's scripts start on their way (focus did it already where there was a focus) */
    var grew = q.value.length - lastLen; lastLen = q.value.length;
    if (looksLikeStory(q.value)) {
      e.stopImmediatePropagation();
      if (!storyMode) { var ans = document.getElementById("ra-body"); if (ans && !ans.hidden) ans.hidden = true;   /* a surname answer typed a moment ago ("Mygran") is not the answer to a story */
        storyMode = true; resetSearch(); if (window.raStoryBox && window.raStoryBox.prime) { holdMap(true); window.raStoryBox.prime().catch(function () { /* the read tells it */ }); } }   /* a story: its files come in while it is typed */
      if (compact) compact = false;   /* typing opens the card again */
      doorsSync();
      clearTimeout(q._t); clearTimeout(q._tf); clearTimeout(q._r);
      var sug = document.getElementById("ra-sug"); if (sug) { sug.hidden = true; sug.innerHTML = ""; }
      var rc = document.getElementById("ra-recent"); if (rc) rc.hidden = true;
      /* THE STORY IS READ WHEN THE TYPING PAUSES, NOT WHILE IT GOES. It was read every 0.8 s mid-sentence plus after every third-of-a-second gap, and
         each read redraws the card, the tree and the map, so the box lagged behind the fingers. Now a pause of 0.9 s reads it; Enter reads it at once. */
      clearTimeout(tmr);
      /* A PASTE ARRIVES WHOLE: there is no pause to wait for, and waiting for one left the box looking dead for a second before it began. A paste (or a drop, or a
         jump of more than a line at once) is read straight away, after the browser has drawn the pasted words. */
      var whole = e.inputType === "insertFromPaste" || e.inputType === "insertFromDrop" || grew > 40;
      tmr = setTimeout(read, whole ? 0 : /[\s,.;!?]$/.test(q.value) ? 600 : 900);   /* a word, a comma or a sentence has just been finished: a little sooner */
    } else if (storyMode) {                                                       /* the typing stopped reading as a story: take the story off */
      storyMode = false; fromBox = false; clearTimeout(tmr); thinking = false; lastText = ""; clearTimeout(thinkTmr);
      if (window.raStoryBox) window.raStoryBox.clear().then(function () { mirror(); });
    }
  }, true);
  q.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && looksLikeStory(q.value)) { e.preventDefault(); e.stopImmediatePropagation(); compact = false; read(true); q.blur(); }
    else if (e.key === "Escape" && storyMode) { e.stopImmediatePropagation(); compact = true; userToggled = true; mirror(); q.blur(); }   /* Esc steps back: the card folds, the typing and the story stay */
  }, true);
  /* a button elsewhere (the Key places pins) asks for the story card to fold away so the map is clear */
  document.addEventListener("ra-story-fold", function () { if (!storyMode) return; compact = true; userToggled = true; mirror(); q.blur(); });

  /* the pills: what the reader understood, under the box, mirrored from the panel's own pills so each one still works */
  /* «OPEN STORY» BESIDE THE FILTER BUTTON (David, 27 Dec 2026): the card's own button sits far down the page on a phone, so the same step is one tap away next to the filter button for as long as a story card shows. */
  var openBtn = null;
  function openSync() {
    var show = !pills.hidden && !!pills.querySelector(".rs-go");
    if (!openBtn) {
      if (!show) return;
      var fb = document.getElementById("ra-layersw"), host = fb && fb.parentElement; if (!host) return; host.classList.add("ra-has-open");
      openBtn = mk("button", null, "Open story \u2192"); openBtn.type = "button"; openBtn.id = "ra-open-story"; openBtn.title = "Read it on its own page: the places, the family, what was going on and a research plan";
      openBtn.addEventListener("click", function () { if (window.raStoryBox) window.raStoryBox.handoff(); });
      host.append(openBtn);
    }
    openBtn.hidden = !show; pills.classList.toggle("ra-go-moved", show); document.documentElement.classList.toggle("ra-go-moved", show);   /* one button, not three: the card's own and the journey bar's step aside while the toolbar one shows */
  }
  var pills = document.createElement("div"); pills.id = "ra-pills"; pills.hidden = true; pills.setAttribute("aria-label", "What the story says");
  if (window.MutationObserver) new MutationObserver(openSync).observe(pills, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  var barRow = find.closest(".ra-bar-row") || find.parentNode;
  barRow.parentNode.insertBefore(pills, barRow.nextSibling); barRow.parentNode.insertBefore(live, pills);
  var src = null, mo = null, seenPills = Object.create(null);
  /* The card shows what the reader understood in sections (who, journey, also, work, heard) instead of one wrapped row of pills. Every chip is
     still the panel's own chip: pressing it presses that one, so it still opens the same place picker or the same "heard" list. */
  var compact = false, userToggled = false, blurT = 0;
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function chipOf(c, i) {
    var isBtn = c.tagName === "BUTTON", p = mk(isBtn ? "button" : "span", "ra-pill" + (/\bfrom\b/.test(c.className) ? " from" : "") + (/\bwarn\b/.test(c.className) ? " warn" : ""), c.textContent);
    if (!seenPills[c.textContent]) { seenPills[c.textContent] = 1; p.classList.add("pop"); p.style.setProperty("--d", (Math.min(i, 8) * 40) + "ms"); }
    if (isBtn) { p.type = "button"; p.addEventListener("click", function () { var o = src.children[i]; if (o) o.click(); }); }
    return p;
  }
  function section(title, nodes) {
    if (!nodes.length) return null;
    var sec = mk("div", "rs-sec"), row = mk("div", "rs-row"); sec.append(mk("h4", null, title)); nodes.forEach(function (n) { row.append(n); }); sec.append(row); return sec;
  }
  function mirror() {
    if (!src && !thinking) return;
    var st = src && window.raStoryBox && window.raStoryBox.state ? window.raStoryBox.state() : { has: false };
    pills.textContent = "";
    doorsSync();
    find.classList.toggle("ra-story-on", !!(st.has || st.files > 0 || thinking)); badge.hidden = !(st.has || st.files > 0 || thinking);
    if (!st.has && !(st.files > 0)) {
      seenPills = Object.create(null);
      if (thinking) {
        var tk = mk("div", "rs-top"); tk.append(mk("span", "rs-dot"), (function () { var d = mk("div", "rs-sum"); d.append(mk("b", null, "Reading what you wrote…")); return d; })());
        pills.append(tk);
        /* the lines the reader has found so far; before the reader itself is here, the one thing that is true: it is being fetched */
        var pl = prog && prog.lines && prog.lines.length ? prog.lines : (window.raStory ? [] : [{ key: "ready", state: "wait", text: "Getting the reader ready\u2026" }]);
        if (pl.length) {
          var ul = mk("ul", "rs-prog");
          pl.forEach(function (l) { var li = mk("li", "rs-pl " + l.state, l.text), k = "L|" + l.key + "|" + l.text; if (!seenPills[k]) { seenPills[k] = 1; li.classList.add("pop"); } ul.append(li); });
          pills.append(ul);
        }
        pills.hidden = false;
      } else if (storyMode && lastText && looksLikeStory(lastText)) {
        /* read, and nothing to draw yet (people named, no place): say it is taken as a story and where it goes on, instead of leaving the box silent */
        var nd = mk("div", "rs-top"), ob = mk("button", "rs-go", "Open your story \u2192"); ob.type = "button"; ob.addEventListener("click", function () { window.raStoryBox.handoff(); });
        nd.append(mk("span", "rs-dot"), (function () { var d = mk("div", "rs-sum"); d.append(mk("b", null, "That reads like a family story"), mk("small", null, "no place told yet")); return d; })(), ob);
        pills.append(nd, mk("p", "rs-note", "Add where they lived, were born or went, and the map and a research roadmap appear here. The story page draws the people even when no place is told."));
        pills.hidden = false;
      } else pills.hidden = true;
      return;
    }
    var who = [], trip = [], also = [], work = [], heard = [], check = [], any = false;
    [].forEach.call(src.children, function (c, i) {
      var tx = c.textContent;
      if (/^Where did they start/.test(tx)) return;   /* a nudge for the panel, noise while typing */
      var ch = chipOf(c, i); if (c.tagName === "BUTTON") any = true;
      if (/\bfrom\b/.test(c.className) || /^from /i.test(tx)) { ch.classList.add("from"); trip.unshift(ch); }
      else if (/^to /i.test(tx)) trip.push(ch);
      else if (/^in /i.test(tx)) also.push(ch);
      else if (/^work:/i.test(tx)) { ch.textContent = tx.replace(/^work:\s*/i, ""); work.push(ch); }
      else if (/^(?:heard |had |nearly died)/i.test(tx)) heard.push(ch);
      else if (/\bwarn\b/.test(c.className)) check.push(ch);
      else who.push(ch);
    });
    /* a lookup that did not come back is said on the card, not only while it was waited for */
    if (prog && prog.failed && prog.failed.length) prog.failed.forEach(function (m) { check.push(mk("span", "ra-pill warn", m)); });
    var name = st.name || "", places = trip.length + also.length;
    var summary = [trip.length ? trip.map(function (x) { return x.textContent.replace(/^(?:from|to)\s+/i, "").replace(/,.*$/, ""); }).join(" → ") : "", also.length ? "also " + also.map(function (x) { return x.textContent.replace(/^in\s+/i, "").replace(/,.*$/, ""); }).join(", ") : ""].filter(Boolean).join(" · ") || (places ? "" : "no places read yet");
    var top = mk("div", "rs-top"); top.setAttribute("role", "button"); top.tabIndex = 0; top.setAttribute("aria-expanded", String(!compact));
    var sum = mk("div", "rs-sum"); sum.append(mk("b", null, name ? name + "’s story" : "Story on the map"), mk("small", null, summary || "Reading…"));
    var ed = mk("button", "rs-go", "Open your story \u2192"); ed.type = "button"; ed.title = "Read it on its own page: the places, the family, what was going on and a research plan";
    var x = mk("button", "rs-ib", "×"); x.type = "button"; x.setAttribute("aria-label", "Take the story off the map"); x.title = "Take the story off the map"; x.style.fontSize = "18px";
    var tg = mk("button", "rs-ib", compact ? "Details" : "Hide"); tg.type = "button"; tg.title = compact ? "Show what was understood" : "Fold this away";
    top.append(mk("span", "rs-dot"), sum, tg, ed, x); pills.append(top);
    var pics = window.raStoryBox && window.raStoryBox.pictures ? window.raStoryBox.pictures() : [];
    if (pics.length) {
      var strip = mk("div", "rs-pics"); strip.setAttribute("aria-label", pics.length === 1 ? "The picture you added" : "The pictures you added");
      pics.forEach(function (pc, i) {
        var w = mk("span", "rs-pic"), im = document.createElement("img"); im.src = pc.url; im.alt = "Picture " + (i + 1) + " you added"; im.title = "Tap to see it large"; im.tabIndex = 0; im.setAttribute("role", "button");
        function big() { if (window.raStoryBox.viewPicture) window.raStoryBox.viewPicture(i); }
        im.addEventListener("click", big); im.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); big(); } });
        var rm = mk("button", "rs-x", "×"); rm.type = "button"; rm.setAttribute("aria-label", "Take picture " + (i + 1) + " off"); rm.title = "Take this picture off";
        rm.addEventListener("click", function () { if (window.raStoryBox.removePicture) { window.raStoryBox.removePicture(i); mirror(); } });
        w.append(im, rm); strip.append(w);
      });
      strip.append(mk("p", "rs-picn", (pics.length === 1 ? "Your picture is kept in this tab. " : pics.length + " pictures are kept in this tab. ") + "Open your story to have Claude read " + (pics.length === 1 ? "it" : "them") + " with your words."));
      pills.append(strip);
    }
    function flip() { compact = !compact; userToggled = true; mirror(); }
    tg.addEventListener("click", flip);
    top.addEventListener("click", function (e) { if (e.target === ed || e.target === x || e.target === tg) return; flip(); });
    top.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === top) { e.preventDefault(); flip(); } });
    ed.addEventListener("click", function () { if (window.raStoryBox) window.raStoryBox.handoff(); });
    x.addEventListener("click", function () { fromBox = false; storyMode = false; thinking = false; lastText = ""; clearTimeout(thinkTmr); compact = false; userToggled = false; q.value = ""; lastLen = 0; grow(); resetSearch(); if (window.raStoryBox) window.raStoryBox.clear().then(function () { mirror(); }); });
    if (!compact) {
      var body = mk("div", "rs-body");
      /* The words are not repeated here: the box above grows to show all of them. */
      [["Who", who], ["Journey", trip.reduce(function (a, n, i) { if (i) a.push(mk("span", "rs-arrow", "→")); a.push(n); return a; }, [])], ["Also", also], ["Work", work], ["Told", heard], ["Check", check]].forEach(function (g) { var sec = section(g[0], g[1]); if (sec) body.append(sec); });
      if (any) body.lastChild && body.append(mk("p", "rs-note", "Tap a place to choose a different one. Nothing here is checked: it is kept as you told it."));
      var act = mk("div", "rs-act"), pa = mk("button", "rs-b", "+ Photo or document"); pa.type = "button"; pa.addEventListener("click", function () { file.click(); });
      var go = mk("button", "rs-b g", "Start over"); go.type = "button"; go.addEventListener("click", function () { x.click(); });
      act.append(pa, mk("span", "sp"), go); body.append(act); pills.append(body);
    }
    pills.hidden = false;
  }
  function show() {
    if (!window.raStoryBox) return;
    window.raStoryBox.ready().then(function () {
      if (!src) {
        src = document.querySelector("#ra-story .sd-chips"); if (!src) return;
        mo = new MutationObserver(function () { mirror(); }); mo.observe(src, { childList: true });
      }
      mirror();
    }).catch(function () {});
  }
  /* the panel can also start a story: show its pills here too */
  document.addEventListener("ra-story-start", function () { setTimeout(show, 0); });
  var launch = document.getElementById("ra-story-open");
  if (launch) launch.addEventListener("click", function () { setTimeout(show, 400); });
  /* THREE DOORS, when the box is clicked and empty: so a story and a photo can be found without knowing the trick */
  var doors = document.createElement("div"); doors.id = "ra-doors"; doors.hidden = true; doors.setAttribute("role", "group"); doors.setAttribute("aria-label", "What you can do here");
  doors.innerHTML = '<p class="rd-h">What would you like to do?</p><div class="rd-g">' +
    '<button type="button" class="rd-d" data-d="find"><b>Find a place or surname</b><span>In any spelling it has ever had.</span><em>Gallignana · Žubrinić</em></button>' +
    '<button type="button" class="rd-d" data-d="story"><b>Tell a story</b><span>Write what you know, even a few words. The map fills in as you go.</span><em>“my father was from Senj…”</em></button>' +
    '<button type="button" class="rd-d" data-d="photo"><b>Add a photo or document</b><span>A certificate, a letter, a page of a register.</span><em>JPG, PNG or WebP</em></button></div>';
  find.append(doors);
  var qFoc = false;
  function doorsSync() {
    var st = window.raStoryBox && window.raStoryBox.state ? window.raStoryBox.state() : { has: false };
    var on = qFoc && !q.value.trim() && !st.has && !(st.files > 0) && !thinking;
    doors.hidden = !on;
    if (on) { var rc = document.getElementById("ra-recent"); doors.style.top = rc && !rc.hidden ? "calc(100% + " + (rc.offsetHeight + 12) + "px)" : ""; }
  }
  q.addEventListener("focus", function () { qFoc = true; setTimeout(doorsSync, 30); if (window.raStoryBox && window.raStoryBox.warm) window.raStoryBox.warm(); });   /* start the reader's download now, so a pasted story finds it here */
  q.addEventListener("blur", function () { qFoc = false; setTimeout(function () { if (!doors.contains(document.activeElement)) doorsSync(); }, 160); });
  q.addEventListener("input", function () { doorsSync(); });
  doors.addEventListener("mousedown", function (e) { e.preventDefault(); });   /* a press on a door must not take the focus off the box before it lands */
  doors.addEventListener("click", function (e) {
    var d = e.target.closest && e.target.closest(".rd-d"); if (!d) return; var w = d.getAttribute("data-d");
    qFoc = false; doorsSync();
    if (w === "story") { if (window.raStoryBox) window.raStoryBox.open(); }
    else if (w === "photo") file.click();
    else q.focus();
  });
  q.addEventListener("keydown", function (e) { if (e.key === "Escape" && !doors.hidden) { qFoc = false; doorsSync(); } });

  /* the one-box idea in a sentence, for the placeholder */
  var narrow = window.matchMedia && window.matchMedia("(max-width: 560px)");
  function holder() { q.setAttribute("placeholder", narrow && narrow.matches ? "Place, name or story" : "Find a place or a surname, or tell a story — Gallignana · Žubrinić · my father is Ivan from Senj…"); }
  holder(); if (narrow && narrow.addEventListener) narrow.addEventListener("change", holder);
})();
