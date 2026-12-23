/* VOICES: EACH PERSON ON THE TREE, TOLD FROM MORE THAN ONE SIDE (David, 10 Dec 2026: «I can click on someone in that tree and they add to the story from their perspective and
   build something bigger»).

   A voice is what one relative says of ONE person on the tree, in their own words, labelled with who is telling it (a saved-story piece of kind "voice", stories.js). Nothing is
   merged into one account: two aunts who remember a grandfather differently are two voices, side by side. Three things are built on that:

     1. THE BOX UNDER EACH PERSON: the voices already told, and a small form to add one. Kept in this browser with the story (backup, sync, the story file all carry it).
     2. WHERE THE VOICES DIFFER: a plain rule, no AI. Two tellers who give a different year of birth, death or marriage, or a different home village, for the same person are shown
        side by side with what could settle it (a register). Agreement is never called proof: two relatives repeating one family tale are still family memory.
     3. THE STORYLINE AND THE ONE-PAGER: the voices go to Claude's case-file reader with the story and the pictures (story-together.js), and everything is put on one page to view,
        print as a PDF or keep as a file (story-onepager.js).

   Nothing here sends anything by itself. Reading the voices together is the one thing that goes to Claude, behind its own button, and says so. Pure parts (claims, differences,
   pageInput) are exported for the tests. Everything drawn goes in with textContent, never as markup. Classic script. */
(function (root) {
  "use strict";
  var MAX_TEXT = 1500, MAX_BY = 60;

  function fold(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function clip(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

  /* ---- the voices of a story ----------------------------------------------------------------------------------------------------- */
  function voicesOf(story) { return ((story && story.pieces) || []).filter(function (p) { return p && p.kind === "voice" && p.text; }); }
  function forPerson(story, name) { var f = fold(name); return voicesOf(story).filter(function (v) { return fold(v.about) === f; }); }
  function tellers(vs) { var seen = {}, out = []; vs.forEach(function (v) { var k = fold(v.by) || "unnamed"; if (!seen[k]) { seen[k] = 1; out.push(v.by || "Someone"); } }); return out; }

  /* ---- what a voice claims: years and a home place, read by rule ------------------------------------------------------------------ */
  var YEAR = /\b(1[5-9]\d\d|20[0-2]\d)\b/;
  var CAP = "[A-ZČĆŽŠĐ][\\p{L}'’.-]+";
  var PLACE = new RegExp("\\b(?:came from|comes from|was from|were from|born in|grew up in|lived in|from)\\s+(" + CAP + "(?:\\s+" + CAP + ")?)", "u");
  var NOT_PLACE = /^(?:The|A|An|My|His|Her|Their|Our|Him|Her|Them|Us|It|That|This|There|Home|Work|Years|Family|God|Father|Mother|Mom|Dad|Uncle|Aunt|Grandfather|Grandmother|Grandpa|Grandma|Mama|Papa)$/;
  /* the claims one text makes about ONE person: {born:[y], died:[y], married:[y], from:[place]} */
  function claims(text) {
    var out = { born: [], died: [], married: [], from: [] };
    String(text || "").split(/[.!?]+\s+|\n+/).forEach(function (sent) {
      var y = sent.match(YEAR);
      if (y) {
        var yr = +y[1];
        if (/\b(?:born|b\.)\b/i.test(sent)) out.born.push(yr);
        else if (/\b(?:died|death|passed away|passed on|buried|d\.)\b/i.test(sent)) out.died.push(yr);
        else if (/\b(?:married|wed|wedding|marriage)\b/i.test(sent)) out.married.push(yr);
      }
      var m = sent.match(PLACE);
      if (m) { var w = m[1].replace(/[.,;:]+$/, ""); if (!NOT_PLACE.test(w.split(" ")[0])) out.from.push(w); }
    });
    return out;
  }

  var WHAT = { born: "year of birth", died: "year of death", married: "year of marriage", from: "home place" };
  var SETTLE = { born: "the baptism or birth register", died: "the death register or the grave", married: "the marriage register", from: "the register of the parish they say it was" };
  function same(kind, a, b) { return kind === "from" ? (fold(a) === fold(b) || fold(a).indexOf(fold(b) + " ") === 0 || fold(b).indexOf(fold(a) + " ") === 0) : a === b; }

  /* where two tellers of the same person disagree: [{about, what, values:[{value, by:[names]}], settle}]. Voices that agree are not listed: agreement is not proof. */
  function differences(story) {
    var byPerson = {}, order = [];
    voicesOf(story).forEach(function (v) { var k = fold(v.about); if (!k) return; if (!byPerson[k]) { byPerson[k] = { name: v.about, voices: [] }; order.push(k); } byPerson[k].voices.push(v); });
    var out = [];
    order.forEach(function (k) {
      var P = byPerson[k]; if (tellers(P.voices).length < 2) return;
      ["born", "died", "married", "from"].forEach(function (kind) {
        var vals = [];
        P.voices.forEach(function (v) {
          (claims(v.text)[kind] || []).forEach(function (x) {
            var hit = vals.filter(function (e) { return same(kind, e.value, x); })[0];
            if (!hit) { hit = { value: x, by: [] }; vals.push(hit); }
            var who = v.by || "Someone"; if (hit.by.indexOf(who) < 0) hit.by.push(who);
          });
        });
        if (vals.length > 1) out.push({ about: P.name, what: WHAT[kind], values: vals, settle: SETTLE[kind] });
      });
    });
    return out;
  }
  function sayDiff(d) { return d.about + ", " + d.what + ": " + d.values.map(function (v) { return v.value + " (" + v.by.join(", ") + ")"; }).join(" · "); }

  /* ---- the voices as documents for Claude's case-file reader (story-together.js builds them) -------------------------------------- */
  function forReader(story) {
    var by = {}, order = [];
    voicesOf(story).forEach(function (v) { var k = fold(v.about); if (!k) return; if (!by[k]) { by[k] = { about: v.about, lines: [] }; order.push(k); } by[k].lines.push({ by: v.by || "Someone", text: clip(v.text, MAX_TEXT) }); });
    return order.map(function (k) { return by[k]; });
  }

  /* ---- the one-pager's input, from what the page holds ---------------------------------------------------------------------------- */
  /* ctx = { story (the saved story or null), title, told, cards:[{name, role, lines:[text]}], places:[text], pictures:[{text, source}], gaps:[text], plan:[{title, where, why}], cf (a storyline or null),
     labels (relabel function of story-together), made (date text) } */
  function pageInput(ctx) {
    ctx = ctx || {}; var story = ctx.story || null, cf = ctx.cf || null, R = ctx.relabel || function (s) { return s; };
    var people = (ctx.cards || []).map(function (c) {
      var vs = story ? forPerson(story, c.name) : [], lines = c.lines || [];
      return { name: c.name, role: c.role || "", years: lines.filter(function (l) { return /^Born |^Died |\d{4}/.test(l); }).slice(0, 2).join(" · "), place: lines.filter(function (l) { return !/^Born |^Died /.test(l) && !/^Work:/.test(l); })[0] || "",
        voices: vs.map(function (v) { return { by: v.by || "Someone", text: clip(v.text, 600) }; }) };
    });
    var conflicts = differences(story).map(function (d) { return { issue: d.about + ": " + d.what, detail: d.values.map(function (v) { return v.by.join(" and ") + " say " + v.value; }).join("; ") + ".", how_to_settle: d.settle }; });
    if (cf && !cf.unparsed) (cf.conflicts || []).forEach(function (x) { conflicts.push({ issue: R(x.issue || ""), detail: R(x.detail || ""), how_to_settle: R(x.how_to_settle || "") }); });
    var next = [];
    if (cf && !cf.unparsed) (cf.next_steps || []).forEach(function (s) { next.push({ look_for: R(s.look_for || ""), where: R(s.where || ""), search_with: R(s.search_with || ""), could_settle: R(s.could_settle || "") }); });
    if (!next.length) (ctx.plan || []).slice(0, 3).forEach(function (s) { next.push({ look_for: s.title || "", where: s.where || "", could_settle: s.why || "" }); });
    var out = { title: ctx.title || "", made: ctx.made || "", told: ctx.told || "", people: people, places: ctx.places || [], confirmed: ctx.pictures || [], conflicts: conflicts, missing: ctx.gaps || [], next: next, told_unchecked: [] };
    if (cf && !cf.unparsed) {
      if (cf.headline || (cf.groups || []).length) out.storyline = { headline: R(cf.headline || ""), groups: (cf.groups || []).map(function (g) { return { people: R("doc " + (g.docs || []).join(", ")), verdict: g.verdict || "", because: (g.because || []).map(R) }; }) };
      (cf.profile || []).forEach(function (f) { if (f && f.fact) out.told_unchecked.push({ text: R(f.fact), by: "Claude's draft from the story, the voices and the pictures" + (f.status === "inferred" ? " (inferred)" : "") }); });
    }
    return out;
  }

  var api = { voicesOf: voicesOf, forPerson: forPerson, tellers: tellers, claims: claims, differences: differences, sayDiff: sayDiff, forReader: forReader, pageInput: pageInput, fold: fold, MAX_TEXT: MAX_TEXT, MAX_BY: MAX_BY };

  /* ---- the page half ------------------------------------------------------------------------------------------------------------- */
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = String(text); if (cls) e.className = cls; return e; }
  var drafts = Object.create(null);       /* what was half typed for a person, kept while the tree is redrawn */

  /* ctx = { root, ST (raStories), story: function → saved story or null, ensure: function → Promise<id|null>, say: function(msg, bad) } */
  function mount(ctx) {
    if (typeof document === "undefined" || !ctx || !ctx.root) return;
    [].forEach.call(ctx.root.querySelectorAll(".lf-card[data-person]"), function (card) {
      var name = card.getAttribute("data-person"); if (!name || card.querySelector(".sp-voices")) return;
      var box = el("div", null, "sp-voices"); box.addEventListener("click", function (e) { e.stopPropagation(); }); card.append(box); paint(box, name, ctx);
    });
  }
  function paint(box, name, ctx) {
    box.textContent = "";
    var story = ctx.story(), vs = story ? forPerson(story, name) : [];
    vs.forEach(function (v) {
      var row = el("div", null, "sp-voice");
      row.append(el("b", (v.by || "Someone") + " says:"), document.createTextNode(" " + v.text + " "));
      var rm = el("button", "Remove", "sp-linkbtn"); rm.type = "button"; rm.setAttribute("aria-label", "Remove " + (v.by || "this") + "’s memory of " + name);
      rm.addEventListener("click", function () { if (story && ctx.ST.removePiece(story.id, v.id)) { paint(box, name, ctx); ctx.changed && ctx.changed(); } });
      row.append(rm); box.append(row);
    });
    var open = el("button", vs.length ? "Add another voice about " + name : "Tell it from your side, or someone else’s", "sp-voice-add"); open.type = "button";
    var form = el("div", null, "sp-voice-form"); form.hidden = true;
    var by = el("input"); by.type = "text"; by.maxLength = MAX_BY; by.placeholder = "Who is telling this? e.g. Aunt Marija, or Me"; by.setAttribute("aria-label", "Who is telling this");
    var tx = el("textarea"); tx.rows = 3; tx.maxLength = MAX_TEXT; tx.placeholder = "What " + name + " was like, where they were from, what you were told, in your own words."; tx.setAttribute("aria-label", "Their memory of " + name);
    var d = drafts[fold(name)]; if (d) { by.value = d.by || ""; tx.value = d.text || ""; form.hidden = !(d.by || d.text); }
    function keep() { drafts[fold(name)] = { by: by.value, text: tx.value }; }
    by.addEventListener("input", keep); tx.addEventListener("input", keep);
    var save = el("button", "Keep this voice", "sp-voice-save"); save.type = "button";
    var cancel = el("button", "Cancel", "sp-linkbtn"); cancel.type = "button";
    var fine = el("p", "Kept in this browser with the story, as family memory and not a record. Nothing is sent. Leave out details of anyone who may be alive.", "sp-voice-fine");
    open.addEventListener("click", function () { form.hidden = !form.hidden; if (!form.hidden) by.focus(); });
    cancel.addEventListener("click", function () { delete drafts[fold(name)]; by.value = ""; tx.value = ""; form.hidden = true; });
    save.addEventListener("click", function () {
      var t = tx.value.trim(), b = by.value.trim();
      if (t.length < 8) { ctx.say && ctx.say("Write a sentence or two of what they remember about " + name + ".", true); tx.focus(); return; }
      if (!b) { ctx.say && ctx.say("Say who is telling it, so the page can show whose memory this is.", true); by.focus(); return; }
      save.disabled = true;
      ctx.ensure().then(function (id) {
        if (!id) { ctx.say && ctx.say("The story could not be saved in this browser, so the voice has nowhere to go.", true); return; }
        var pid = ctx.ST.addPiece(id, { kind: "voice", about: name, by: b, label: b + " on " + name, text: t });
        if (!pid) { ctx.say && ctx.say("This browser would not keep the voice. Storage may be full or blocked.", true); return; }
        delete drafts[fold(name)]; paint(box, name, ctx); ctx.changed && ctx.changed();
      }).then(null, function () { ctx.say && ctx.say("The voice could not be kept.", true); }).then(function () { save.disabled = false; });
    });
    form.append(by, tx, fine, save, cancel); box.append(open, form);
  }

  /* the panel under the family: where voices differ, the storyline, the one page. ctx adds: input: function → the pageInput ctx, T (story-together), P (story-onepager), read: function(box)→Promise */
  function panel(box, ctx) {
    if (typeof document === "undefined" || !box) return;
    box.textContent = "";
    var story = ctx.story(), vs = story ? voicesOf(story) : [], diffs = story ? differences(story) : [];
    /* two one-line rows, shut until asked for; each remembers whether it was open this session */
    function foldRow(key, title, hint) {
      var d = el("details", null, "sp-fold sp-vp-fold"), sm = el("summary", null, "sp-fold-s"); d.setAttribute("data-fold", key);
      sm.append(el("h3", title, "sp-vp-h"), el("span", hint || "", "sp-fold-n")); d.append(sm);
      if (root.raStory && root.raStory.fold) root.raStory.fold(d, key);
      return d;
    }
    var vrow = foldRow("voices", "Where the voices differ, and your page to keep", vs.length ? vs.length + " voice" + (vs.length === 1 ? "" : "s") + (diffs.length ? ", " + diffs.length + " difference" + (diffs.length === 1 ? "" : "s") : "") : "none added yet");
    var host = vrow;
    if (!vs.length) host.append(el("p", "Tap a person above to add what a relative remembers of them. Two tellers of one person are shown side by side, never merged.", "sp-vp-note"));
    else host.append(el("p", vs.length + " voice" + (vs.length === 1 ? "" : "s") + " from " + tellers(vs).length + " teller" + (tellers(vs).length === 1 ? "" : "s") + ". Family memory, not records.", "sp-vp-note"));
    if (diffs.length) {
      var ul = el("ul", null, "sp-vp-diff");
      diffs.forEach(function (d) { var li = el("li"); li.append(el("b", d.about + ", " + d.what + ": "), document.createTextNode(d.values.map(function (v) { return v.value + " (" + v.by.join(", ") + ")"; }).join(" · ") + ". To settle it: " + d.settle + ".")); ul.append(li); });
      host.append(ul);
    } else if (vs.length > 1) host.append(el("p", "No two tellers give a different year or place for the same person. That is not proof: relatives often repeat the same tale.", "sp-vp-note"));

    var row = el("div", null, "sp-vp-row");
    var rd = el("button", "Read the voices together with Claude", "sp-doubt-b"); rd.type = "button"; rd.disabled = vs.length < 1;
    rd.title = "Sends the story and the voices (not pictures) to Claude. A draft, never a finding.";
    var out = el("div", null, "sp-vp-out"); out.hidden = true;
    rd.addEventListener("click", function () { rd.disabled = true; var was = rd.textContent; rd.textContent = "Reading together…"; ctx.read(out).then(null, function (e) { ctx.say && ctx.say("The voices could not be read together: " + ((e && e.message) || "something went wrong."), true); }).then(function () { rd.disabled = false; rd.textContent = was; }); });
    row.append(rd); host.append(row, out); box.append(vrow);

    var pg = foldRow("onepage", "One page of this family, to view or send", "web page, PDF or file");
    pg.classList.add("sp-vp-page");
    pg.append(el("p", "Made here from your words, the voices and what the page found. Told lines are marked as told, never as proven. Nothing is sent anywhere to make it.", "sp-vp-note"));
    var b1 = el("button", "View as a web page", "sp-doubt-b"), b2 = el("button", "Download as PDF", "sp-doubt-b"), b3 = el("button", "Download the page (.html)", "sp-linkbtn");
    [b1, b2, b3].forEach(function (b) { b.type = "button"; });
    function go(fn, okMsg) { var P = ctx.P; if (!P) { ctx.say && ctx.say("The page maker did not load. Reload and try again.", true); return; } var r = fn(P, ctx.input()); if (r === false || r === "") ctx.say && ctx.say("The browser blocked it. Allow pop-ups for this site and try again.", true); else if (okMsg) ctx.say && ctx.say(okMsg); }
    /* a tab that opens is best; where the browser will not open one (a pop-up blocker, an app's own browser) the page is shown here, in a frame with no scripts, with a way to close it */
    b1.addEventListener("click", function () {
      var P = ctx.P; if (!P) { ctx.say && ctx.say("The page maker did not load. Reload and try again.", true); return; }
      var input = ctx.input(); if (P.view(input) === false) overlay(P.build(input), ctx);
    });
    b2.addEventListener("click", function () { go(function (P, i) { return P.printPdf(i); }, "In the print window choose Save as PDF."); });
    b3.addEventListener("click", function () { go(function (P, i) { return P.downloadHtml(i); }, "The page is in your downloads. It is one file: open it in any browser or send it to a relative."); });
    pg.append(b1, b2, b3); box.append(pg);
  }

  function overlay(built, ctx) {
    var old = document.getElementById("sp-page-view"); if (old) old.remove();
    var wrap = el("div", null, "sp-page-view"); wrap.id = "sp-page-view"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-label", "Your family page");
    var bar = el("div", null, "sp-page-bar"), close = el("button", "Close", "sp-doubt-b"); close.type = "button";
    function shut() { wrap.remove(); document.removeEventListener("keydown", onkey); }
    function onkey(e) { if (e.key === "Escape") shut(); }
    close.addEventListener("click", shut); document.addEventListener("keydown", onkey);
    bar.append(el("span", built.title || "Your family page", "sp-page-t"), close);
    var fr = el("iframe", null, "sp-page-frame"); fr.setAttribute("sandbox", ""); fr.setAttribute("title", built.title || "Your family page"); fr.srcdoc = built.html;
    wrap.append(bar, fr); document.body.append(wrap); close.focus();
  }

  api.mount = mount; api.panel = panel;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryVoices = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
