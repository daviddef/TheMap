/* RECENT STORIES, AS MINI CARDS (David, 26 Dec 2026: «add mini cards for our last used stories … I don't like the workflow: clicking "Tell a story" doesn't save that story to research in any
   intuitive way»). Every story told in the story tool is kept on its own, without a Save press: the last ten, newest first, each a small card (its title, its first words, what the reader
   found in it, how long ago). Tap a card and its words come back in the box. «Keep» makes one permanent (it moves to My stories); «×» takes one off. They are kept in the same store as
   saved stories (stories.js, `auto: true`), so the research file carries them: they are in My research, in the backup, between devices and in the six-word online copy.

   A classic script. `attach` is given the page's own pieces (the words box, the host, how to read what the page found, how to open a story), so this file knows nothing of the reader. Every
   name and word on a card is the reader's own and is put in with textContent, never as markup. */
(function (root) {
  "use strict";
  var DAY = 86400000;

  function el(tag, cls, text) { var e = root.document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function snippet(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + "\u2026" : t; }
  /* «today», «yesterday», «3 days ago», then the month and day; never a clock time, which says nothing on a card */
  function age(iso, now) {
    var t = Date.parse(iso); if (isNaN(t)) return "";
    var d = Math.floor((new Date(now == null ? Date.now() : now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY);
    if (d <= 0) return "today"; if (d === 1) return "yesterday"; if (d < 14) return d + " days ago";
    return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }
  /* «3 people · 4 places»; nothing when the reading found neither */
  function gist(people, places) {
    var a = [];
    if (people > 0) a.push(people + (people === 1 ? " person" : " people"));
    if (places > 0) a.push(places + (places === 1 ? " place" : " places"));
    return a.join(" \u00B7 ");
  }

  var api = { age: age, gist: gist, snippet: snippet };

  if (root.document) {
    var ST = null, o = null, AUTO = null, tm = null, note = "", lastText = "";
    var wordsOf = function (st) { return ST.textOf(st); };

    var draw = function () {
      if (!o || !o.host || !ST) return;
      var list = ST.recent(), host = o.host; host.textContent = "";
      if (!list.length) { host.hidden = true; return; }
      host.hidden = false;
      var head = el("div", "sp-rc-head"), h = el("h3", "sp-rc-h", "Your recent stories");
      head.append(h, el("span", "sp-rc-n", "kept here as you tell them \u00B7 the last " + 10));
      var all = el("a", "sp-rc-all", "In My research"); all.href = (o.base || "/") + "my-research/#story"; head.append(all);
      host.append(head);
      var ul = el("ul", "sp-rc-row");
      list.forEach(function (st) {
        var li = el("li", "sp-rc-card" + (st.id === AUTO ? " is-now" : ""));
        var open = el("button", "sp-rc-open"); open.type = "button";
        open.title = "Open this story in the box";
        open.append(el("b", "sp-rc-t", st.name), el("span", "sp-rc-s", snippet(wordsOf(st), 90)));
        var foot = el("span", "sp-rc-f"); if (st.gist) foot.append(el("span", "sp-rc-g", st.gist)); foot.append(el("span", "sp-rc-a", st.id === AUTO ? "open now" : age(st.updated)));
        open.append(foot);
        open.addEventListener("click", function () { AUTO = st.id; lastText = wordsOf(st).trim(); if (o.open) o.open(wordsOf(st)); draw(); });
        var acts = el("div", "sp-rc-acts");
        var keep = el("button", "sp-rc-keep", "Keep"); keep.type = "button"; keep.title = "Keep this story for good: it moves to My stories";
        keep.addEventListener("click", function () {
          if (!ST.keep(st.id)) return;
          var open = AUTO === st.id; if (open) AUTO = null;
          note = "Kept. \u201C" + st.name + "\u201D is under My stories, with the ones you saved.";
          if (open && o.kept) o.kept(st.id);   /* the box now belongs to the saved story, so a Save updates it instead of making a second */
          draw();
        });
        var del = el("button", "sp-rc-x", "\u00D7"); del.type = "button"; del.setAttribute("aria-label", "Take \u201C" + st.name + "\u201D off the recent stories"); del.title = "Take it off";
        del.addEventListener("click", function () { ST.remove(st.id); if (AUTO === st.id) AUTO = null; draw(); });
        acts.append(keep, del); li.append(open, acts); ul.append(li);
      });
      host.append(ul);
      var say = el("p", "sp-rc-say", note); say.setAttribute("role", "status"); host.append(say); note = "";
    };

    /* the words have settled and the page has read them: keep them (once; an unchanged story is not written again) */
    var keepNow = function () {
      if (!o || !ST) return;
      var info = o.info ? o.info() : null; if (!info || info.skip) return;
      var words = String(o.words ? o.words() : "").trim(); if (words.length < 25 || words === lastText) return;
      var id = ST.keepRecent({ id: AUTO, text: words, name: info.name, gist: info.gist, line: info.line });
      if (id) { AUTO = id; lastText = words; draw(); }
    };

    api.attach = function (opts) {
      o = opts; ST = root.raStories; if (!ST || !ST.keepRecent) return false;
      draw();
      /* another tab, a sync from another device, or the research page changed the stories */
      root.document.addEventListener("ra-progress-changed", function () { draw(); });
      root.addEventListener("storage", function (e) { if (!e || !e.key || e.key === ST.KEY) draw(); });
      return true;
    };
    /* the page read what was told: keep it a few seconds after the last change, so half a sentence is not a story */
    api.soon = function () { if (!ST) return; clearTimeout(tm); tm = setTimeout(keepNow, 3000); };
    api.flush = keepNow;
    /* a new story, a cleared box, a saved story opened: the next words are a different story */
    api.reset = function () { clearTimeout(tm); AUTO = null; lastText = ""; draw(); };
    /* a recent story opened from My research: it is the one being edited, so changes go to it and no second copy is made */
    api.adopt = function (id) { var st = ST && ST.get(id); if (st && st.auto) { AUTO = id; lastText = wordsOf(st).trim(); draw(); } };
    api.redraw = draw;
    /* an explicit save of these words: their recent copy goes, so the story is not listed twice */
    api.saved = function (words) { if (ST && ST.dropRecentLike) { ST.dropRecentLike(words); if (AUTO && !ST.get(AUTO)) AUTO = null; draw(); } };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryRecent = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
