/* THE FIGURES, THE FAMILY CHOOSER AND THE OVERLAPS OF THE RESEARCH VIEW ON /my-research/. This was the «All families» tab; it is now the top
 * and the middle of the one research view, for one family or several (the map and the place-by-place list are the dossier's, in the same panel).
 * What it draws: which families are read (and the chooser), the figures, Copy / Download / Print, where the families overlap (only when there are two
 * or more) and a line pointing at the list «by what to do». The old text follows.
 *
 * CHOOSE WHICH FAMILY LINES TO LOOK AT TOGETHER, AND READ THEM AS ONE SYNOPSIS.
 *
 * The arithmetic is research-synopsis.js (tested in Node); this file is only the page: the family chooser, the figures, the overlaps,
 * and Copy / Download / Print of the same thing as plain text. Everything is drawn from the marks already in this browser, with textContent, because
 * a family name and a place text are the reader's own words and are never trusted as markup. Nothing leaves the browser.
 *
 * WHAT IT WILL NOT DO is call a family «absent» from a place: a family with no mark at a place has not been recorded there. The text says so.
 */
(function () {
  "use strict";
  var P = window.raProgress, S = window.raSynopsis, host = document.getElementById("mr-all"), mid = document.getElementById("mr-mid"), panel = document.getElementById("mr-p-families");
  if (!P || !S || !host || !mid || !panel) return;
  var BASE = host.getAttribute("data-base") || "/";
  var SKEY = "ra-synopsis-scope", PLACES = {}, asked = {};

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  /* NOTHING CHOSEN YET MEANS THE FAMILY YOU ARE ON. «All» is a choice, never the default. */
  function readScope() { try { var s = JSON.parse(localStorage.getItem(SKEY) || "null"); if (s && typeof s === "object") return s; } catch (e) { /* none */ } var a = P.active(); return { all: false, slugs: a ? [a] : [] }; }
  function writeScope(s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* storage blocked: the choice lasts until the page closes */ } document.dispatchEvent(new CustomEvent("ra-scope-changed")); }
  var scope = readScope(), openState = false, foldOpen = false;
  function syn0(lines, slugs) {
    var names = lines.filter(function (l) { return slugs.indexOf(l.slug) > -1; }).map(function (l) { return l.name === "My research so far" ? "Research Names" : l.name; });
    return names.length > 8 ? "Reading " + names.length + " families together, from " + names[0] + " to " + names[names.length - 1] + "." : "Reading " + (names.join(", ") || "no families") + ".";
  }

  /* ONE DECISION, SHARED WITH THE DOSSIER: research-synopsis.js scopeOf (ticked, or all, or the family you mark under when nothing is ticked). */
  function chosenSlugs(lines) {
    var r = S.scopeOf(lines, P.active(), scope);
    /* NOTHING CHOSEN READS AS EVERYTHING: the arithmetic (research-synopsis.js build) already read an empty choice as all families, so the page said «Reading no families» over a view of all of them */
    return r.length ? r : lines.map(function (l) { return l.slug; });
  }

  /* NAMES, NOT SLUGS. The place file holds the atlas's name for a place; fetch it once for each place in the chosen families, a few at a time. */
  function wantNames(syn) {
    var todo = syn.places.map(function (p) { return p.pid; }).filter(function (p) { return !(p in PLACES) && !asked[p]; });
    if (!todo.length) return;
    todo.forEach(function (p) { asked[p] = 1; });
    var i = 0, running = 0, changed = false;
    function next() {
      while (running < 6 && i < todo.length) {
        (function (pid) {
          running++;
          fetch(BASE + "p/" + pid + ".json").then(function (r) { return r.json(); })
            .then(function (d) { PLACES[pid] = { name: String(d.name || "").replace(/\s*\([^)]*\)\s*$/, "") || pid, volumes: d.volumes, moreBooks: d.moreBooks }; changed = true; })
            .catch(function () { PLACES[pid] = { name: pid }; })
            .then(function () { running--; if (i >= todo.length && !running) { if (changed) draw(); } else next(); });
        })(todo[i++]);
      }
    }
    next();
  }

  function badge(name, cls) { return el("span", "mra-b " + (cls || ""), name); }
  /* A named book opens the book on FamilySearch when the town's file lists it (research-synopsis.js bookUrl), else the town page the mark carries. */
  function bookEl(r, pid, text) {
    var fs = S.bookUrl(r.id, r.href, PLACES[pid]), to = fs || (r.kind === "volume" && /^(https?:\/\/|\/(?!\/))/i.test(r.href || "") ? r.href : "");
    if (!to) return el("span", "", text || r.title);
    var a = el("a", "mra-book", (text || r.title) + (fs ? " \u2197" : "")); a.href = to;
    if (fs) { a.target = "_blank"; a.rel = "noopener"; a.title = "Open this book on FamilySearch"; }
    return a;
  }

  function draw() {
    scope = readScope();
    var lines = P.lines();
    host.textContent = ""; mid.textContent = "";
    if (!lines.length) {
      host.append(el("p", "cap", "No families yet. Add one from the Research menu in the header, then mark books on a place page, and they will be drawn together here."));
      return;
    }
    var slugs = chosenSlugs(lines);
    var syn = S.build({ lines: lines, marks: P.all(), scope: slugs, places: PLACES });
    var nameOf = {}; lines.forEach(function (l) { nameOf[l.slug] = l.name; });

    // ---- the chooser
    var box = el("section", "mra-pick");
    box.append(el("h2", "mr-h", "Families read here"));
    box.append(el("p", "cap", "This view reads the families ticked in the Research menu in the header (with none ticked, the one you mark under). Choose one or several: the map, the plan and the places below all follow. Marks you make still go under the one you are marking as."));
    /* EIGHTY FAMILIES IS NOT A ROW OF BUTTONS. Once the research sessions have published their families the list is long, so the chooser folds
       away behind its own summary («86 of 86 chosen»), can be searched, and has the four cuts a reader actually wants. */
    var det = el("details", "mra-choose"); if (lines.length <= 12) det.open = true;
    if (openState) det.open = true;
    det.append(el("summary", "", "Families: " + slugs.length + " of " + lines.length + " chosen"));
    det.addEventListener("toggle", function () { openState = det.open; });
    var find = el("input", "mra-find"); find.type = "search"; find.placeholder = "Find a family"; find.setAttribute("aria-label", "Find a family to include"); find.autocomplete = "off";
    var acts = el("div", "mra-acts");
    function setScope(fn) { var cur = fn(P.lines()); scope = { all: cur.length === P.lines().length, slugs: cur }; writeScope(scope); openState = true; draw(); }
    [["All families", function (ls) { return ls.map(function (l) { return l.slug; }); }],
     ["Just the one I mark under", function () { return []; }],
     ["Only those with work marked", function (ls) { return ls.filter(function (l) { return l.marks > 0; }).map(function (l) { return l.slug; }); }],
     ["Only the ones I made", function (ls) { return ls.filter(function (l) { return !l.session; }).map(function (l) { return l.slug; }); }]].forEach(function (a2) {
      var bt = el("button", "mra-link", a2[0]); bt.type = "button"; bt.addEventListener("click", function () { setScope(a2[1]); }); acts.append(bt);
    });
    var chips = el("div", "mra-chips"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Families to include");
    lines.forEach(function (l) {
      var label = (l.name === "My research so far" ? "Research Names" : l.name) + (l.where ? " of " + l.where : "");
      var lab = el("label", "mra-chip" + (slugs.indexOf(l.slug) > -1 ? " is-on" : "")); lab.setAttribute("data-f", label.toLowerCase());
      var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = slugs.indexOf(l.slug) > -1;
      cb.addEventListener("change", function () {
        var cur = chosenSlugs(P.lines()), i = cur.indexOf(l.slug);
        if (cb.checked && i < 0) cur.push(l.slug); else if (!cb.checked && i > -1) cur.splice(i, 1);
        scope = { all: cur.length === P.lines().length, slugs: cur }; writeScope(scope); openState = true; draw();
      });
      lab.append(cb, el("span", "mra-chip-n", label), el("small", "", plural(l.marks, "mark")));
      chips.append(lab);
    });
    find.addEventListener("input", function () {
      var f = find.value.trim().toLowerCase();
      [].forEach.call(chips.children, function (c) { c.hidden = !!f && c.getAttribute("data-f").indexOf(f) < 0; });
    });
    det.append(find, acts, chips);
    box.append(det);
    if (!det.open) {
      var sel = syn0(lines, slugs);
      box.append(el("p", "cap mra-who", sel));
    }
    host.append(box);

    if (!syn.scope.length) { host.append(el("p", "cap", "Choose at least one family above.")); return; }
    wantNames(syn);

    /* THE FIGURES NOW LEAD THE PAGE: the research brief (research-brief-view.js) says the same numbers first, in a story, so the row of tiles that stood here is gone. */

    var tools = el("div", "mra-tools");
    function tbtn(txt, fn) { var b = el("button", "mra-btn", txt); b.type = "button"; b.addEventListener("click", fn); tools.append(b); return b; }
    function text() { return S.story(S.build({ lines: P.lines(), marks: P.all(), scope: chosenSlugs(P.lines()), places: PLACES }), { date: new Date().toISOString().slice(0, 10) }); }
    var copy = tbtn("Copy the plan as text", function () {
      var tx = text();
      function done(ok) { copy.textContent = ok ? "Copied" : "Select and copy from the box below"; setTimeout(function () { copy.textContent = "Copy the plan as text"; }, 2500); if (!ok) { pre.hidden = false; pre.value = tx; pre.focus(); pre.select(); } }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tx).then(function () { done(true); }, function () { done(false); }); else done(false);
    });
    tbtn("Download as a note (.md)", function () {
      try {
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text()], { type: "text/markdown" })); a.download = "research-across-families.md";
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      } catch (e) { pre.hidden = false; pre.value = text(); }
    });
    tbtn("Print", function () { window.print(); });
    var pre = el("textarea", "mra-pre"); pre.hidden = true; pre.readOnly = true; pre.rows = 12; pre.setAttribute("aria-label", "The plan as text");
    host.append(tools, pre);

    // ---- where they overlap: only when two or more families are read
    var several = syn.scope.length > 1;
    if (several) {
      /* THE LONG LIST FOLDS. With dozens of families it ran to thousands of pixels; the brief above names the shared places and the shared books in a few lines,
         and this fold holds the full place-by-place account, shut until asked for (the brief's «Open every shared place» button opens it). */
      var fold = el("details", "mrb-fold mr-overlaps-fold"); fold.id = "mr-overlaps-fold"; fold.open = foldOpen;
      fold.addEventListener("toggle", function () { foldOpen = fold.open; });
      fold.append(el("summary", "", "Where the families overlap, place by place (" + syn.sharedPlaces.length + ")"));
      mid.append(fold);
      if (!syn.sharedPlaces.length) fold.append(el("p", "cap", "No place is worked by more than one of the chosen families yet."));
      syn.sharedPlaces.forEach(function (p) {
        var s = el("section", "mra-place"), h = el("h4"), a = el("a", "", p.name); a.href = BASE + "place/" + p.pid + "/"; h.append(a);
        p.slugs.forEach(function (sl) { h.append(" ", badge(nameOf[sl])); });
        s.append(h);
        if (p.sharedBooks.length) {
          var ul = el("ul", "mra-l");
          p.sharedBooks.forEach(function (r) {
            var li = el("li"); li.append(bookEl(r, p.pid)); if (r.total) li.append(" (" + plural(r.total, "image") + ")");
            Object.keys(r.lines).sort(function (x, y) { return nameOf[x].localeCompare(nameOf[y]); }).forEach(function (sl) {
              var x = r.lines[sl]; li.append(" ", badge(nameOf[sl] + ": " + (x.state || "searched") + (x.ownPages ? ", " + plural(x.ownPages, "page") : ""), x.state ? "st-" + x.state : ""));
            });
            if (r.open.length > 1) li.append(" ", badge("one reading serves " + r.open.length, "mra-once"));
            ul.append(li);
          });
          s.append(ul);
        }
        if (p.note) s.append(el("p", "cap", p.note));
        if (p.showHas) {
          var each = el("ul", "mra-l mra-has");
          p.slugs.forEach(function (sl) { if (!p.has[sl].length) return; var li = el("li"); li.append(el("b", "", nameOf[sl]), ": " + p.has[sl].join(" \u00b7 ")); each.append(li); });
          s.append(each);
        }
        fold.append(s);
      });
    }

    // ---- where to start: the list below can be read by what to do (research-todo.js), which took the place of the short plan that stood here
    if (syn.places.length || Object.keys(syn.other).some(function (k) { return syn.other[k].length; })) {
      var jump = el("p", "mrtd-jump", "Where to start, and what comes after: ");
      var go = el("button", "mra-link", "see your list by what to do \u2193"); go.type = "button";
      go.addEventListener("click", function () { document.dispatchEvent(new CustomEvent("ra-show-todo")); });
      jump.append(go); mid.append(jump);
    }
    /* The letters out and the blocked sources, and the place-by-place list, are in the dossier below, for the same families. */
  }

  function visible() { return !panel.hidden; }
  function maybe() { if (visible()) draw(); }
  document.addEventListener("ra-progress-changed", maybe);
  document.addEventListener("ra-scope-changed", function () { scope = readScope(); maybe(); });
  window.addEventListener("storage", function () { scope = readScope(); maybe(); });
  window.addEventListener("hashchange", function () { setTimeout(maybe, 0); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(maybe, 0); }); else setTimeout(maybe, 0);
})();
