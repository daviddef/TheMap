/* CLAUDE READS THE STORY, THE ATLAS CHECKS IT (the story page, /read/#story). An ordinary person writes a story in ordinary words: "they" for two
   people, a grandmother with no name, a move told in the middle of a marriage. A program that reads such words by rules loses most of the places and
   years (measured on 163 invented stories: 27% kept). So, after a pause in typing, the typed words go to Claude (Haiku, through the Worker at
   ai.recordatlas.org, which keeps counts and nothing else) and come back as FACTS: who is in the story and what is said of each. Then the page, not the model,
   decides what stays: story-facts.js keeps only the names, places and years that are written in the typed words, and writes what is left as one plain sentence
   per fact. THOSE sentences are what the page reads. Claude can mislay a fact; it cannot add one.

   THIS IS ON BY DEFAULT, WITH A NOTICE THAT IS ALWAYS IN VIEW AND A SWITCH (David, 30 Dec 2026: "always on with notice"). The notice says what is sent and
   to whom; the switch ("Read it without Claude") turns it off for good in this browser, and the page then reads the typed words by rules, as it always did.
   When Claude is not reachable, or its answer cannot be used, the page does the same: the typed words are never held back by the AI step.

   The pure core (make) takes the call and the checker as arguments, so the tests run it without a network. Classic script; module.exports for the tests. */
(function (root) {
  "use strict";
  var KEY = "ra-story-ai-read", MIN = 60, WAIT = 1800, KEEP = 6;

  /* make({call, facts, enabled, wait, min}): the state machine. call(path, body) is Promise<{result}>; facts is story-facts.js. */
  function make(o) {
    var cache = {}, order = [], tm = null, tok = 0, listeners = [];
    var S = { src: "", status: "idle", err: "", text: "", dropped: [], people: 0, events: 0, left: null };
    var wait = o.wait == null ? WAIT : o.wait, min = o.min == null ? MIN : o.min;
    function emit() { listeners.forEach(function (f) { try { f(S); } catch (e) { /* a listener must not stop the reading */ } }); }
    function set(patch) { for (var k in patch) S[k] = patch[k]; emit(); }
    function remember(src, v) { if (!cache[src]) { order.push(src); if (order.length > KEEP) delete cache[order.shift()]; } cache[src] = v; }
    function use(src, v) { set({ src: src, status: "done", err: "", text: v.text, dropped: v.dropped, people: v.people, events: v.events, left: v.left }); }

    /* the sentences the page should read for these typed words, or null (not read, switched off, failed, or still waiting) */
    function textFor(src) { return o.enabled() && cache[src] ? cache[src].text : null; }

    function build(src, j) {
      var r = j && j.result;
      if (!r || r.unparsed || !Array.isArray(r.people)) throw new Error("Claude's answer could not be laid out.");
      var v = o.facts.verify(r, src), text = o.facts.render(v);
      if (!text.trim()) throw new Error("Claude found nothing in it that your words support.");
      return { text: text, dropped: v.dropped, people: v.people.length, events: v.events.length, left: j && typeof j.left === "number" ? j.left : null };
    }
    function go(src) {
      var my = ++tok; set({ src: src, status: "reading", err: "" });
      Promise.resolve().then(function () { return o.call("facts", { text: src.slice(0, 8000) }); }).then(function (j) {
        if (my !== tok) return;                                           /* the words changed while Claude was reading: that answer is for old words */
        var v = build(src, j); remember(src, v); use(src, v); if (o.onchange) o.onchange();
      }).then(null, function (e) {
        if (my !== tok) return;
        set({ src: src, status: "failed", err: (e && e.message) || "Claude could not read it just now.", text: "", dropped: [] });
      });
    }
    /* called on every reading of the page, with the words as the page reads them (after any translation). Cheap: it only starts a timer. */
    function consider(src, force) {
      src = String(src || "");
      if (!o.enabled()) { clearTimeout(tm); tok++; if (S.status !== "off") set({ src: src, status: "off", err: "", text: "", dropped: [] }); return; }
      if (src.trim().length < min) { clearTimeout(tm); tok++; if (S.status !== "idle") set({ src: src, status: "idle", err: "", text: "", dropped: [] }); return; }
      if (cache[src]) { if (S.src !== src || S.status !== "done") use(src, cache[src]); return; }
      if (!force && S.src === src && (S.status === "waiting" || S.status === "reading" || S.status === "failed")) return;
      clearTimeout(tm); tok++;
      set({ src: src, status: "waiting", err: "", text: "", dropped: [] });
      tm = setTimeout(function () { go(src); }, force ? 0 : wait);
    }
    return { state: S, consider: consider, textFor: textFor, subscribe: function (f) { listeners.push(f); }, cache: cache };
  }

  var api = { make: make, KEY: KEY, MIN: MIN, WAIT: WAIT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryFactsAiCore = api;
  if (typeof document === "undefined") return;

  /* ---- the page ---------------------------------------------------------------------------------------------------------------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  var box = $("sp-airead"), text = $("sp-text");
  if (!box || !text) return;
  var BASE = (document.documentElement.getAttribute("data-base") || "/").replace(/\/?$/, "/");
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = BASE + "js/" + src; s.onload = res; s.onerror = function () { rej(new Error(src)); }; document.head.appendChild(s); }); }
  function isOn() { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } }
  function setOn(on) { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch (e) { /* a private window: it lasts until the page closes */ } }

  var api2 = { isOn: isOn, onchange: null };
  var live = make({ enabled: isOn, facts: root.raStoryFacts, onchange: function () { if (api2.onchange) api2.onchange(); },
    call: function (path, body) { return (root.raStoryRead && root.raStoryRead.call ? Promise.resolve() : loadScript("story-read.js")).then(function () { return root.raStoryRead.call(path, body); }); } });
  api2.textFor = live.textFor; api2.consider = live.consider; api2.state = live.state;
  root.raStoryFactsAi = api2;

  function draw(S) {
    box.textContent = "";
    var head = el("p", null, "sp-airead-h");
    head.append(el("b", "Claude reads your story"), document.createTextNode(" to work out who is who. "),
      el("span", "What you type is sent to Claude (Haiku) through ai.recordatlas.org once you pause. It keeps no text and no names, only counts. Please leave out anyone who may be alive.", "sp-airead-n"));
    box.append(head);
    var row = el("p", null, "sp-airead-row"), msg = null;
    if (S.status === "off") msg = "Reading your words without Claude: nothing is sent.";
    else if (S.status === "waiting") msg = "Claude will read it when you pause.";
    else if (S.status === "reading") msg = "Claude is reading it…";
    else if (S.status === "done") msg = "Claude read it: " + S.people + " " + (S.people === 1 ? "person" : "people") + ", " + S.events + " place" + (S.events === 1 ? "" : "s") + " or year" + (S.events === 1 ? "" : "s") + " kept." + (typeof S.left === "number" ? " " + S.left + " tries left today." : "");
    else if (S.status === "failed") msg = "Claude could not read it just now (" + S.err.replace(/\.$/, "") + "), so the page is reading your words as typed.";
    if (msg) row.append(el("span", msg, "sp-airead-s" + (S.status === "failed" ? " bad" : "")));
    var sw = el("button", S.status === "off" ? "Read it with Claude" : "Read it without Claude", "sp-airead-sw"); sw.type = "button";
    sw.addEventListener("click", function () { var on = !isOn(); setOn(on); live.consider(S.src || text.value, false); draw(live.state); if (api2.onchange) api2.onchange(); });
    row.append(sw);
    if (S.status === "failed") { var again = el("button", "Try again", "sp-airead-sw"); again.type = "button"; again.addEventListener("click", function () { live.consider(S.src, true); }); row.append(again); }
    box.append(row);
    if (S.status === "done") {
      var det = el("details", null, "sp-airead-d"); det.append(el("summary", "How Claude read it"));
      det.append(el("p", S.text, "sp-airead-t"));
      if (S.dropped.length) det.append(el("p", "Left out, because your words do not say it: " + S.dropped.slice(0, 12).map(function (d) { return d.what; }).join(", ") + ".", "sp-airead-x"));
      box.append(det);
    }
  }
  live.subscribe(draw); draw(live.state);
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
