/* THE STORY DRAWER ON THE HOME PAGE: say who you are looking for (type it, paste it, drop a photo) and the home map draws the journey
   while a short plan builds beside it, ending in a button that starts the research family.

   Light on purpose: this file is small and loads at once; the Atlas place files and the engine load only when the drawer is first opened,
   and the map gets one line, two pins and a dot, never a layer. Everything is read in the browser from the Atlas's own files; a
   picture stays in this tab, nothing is sent, and the only thing saved is a research family, when the button is pressed. */
(function () {
  "use strict";
  var root = document.getElementById("ra-story");
  if (!root) return;
  var BASE = (document.documentElement.getAttribute("data-base") || "/").replace(/\/?$/, "/");
  var dock = document.getElementById("ra-journey");
  var report = document.getElementById("ra-report");
  function $(s) { return root.querySelector(s) || (dock && dock.querySelector(s)) || (report && report.querySelector(s)); }
  var launch = document.getElementById("ra-story-open");
  /* Live inside the map's frame, so it sits on the map and goes full screen with it. */
  var host = document.getElementById("ra-map");
  if (host) { host.appendChild(root); if (dock) host.appendChild(dock); if (launch) host.appendChild(launch); }
  /* the story itself goes under the map, in the page */
  if (host && report && host.parentNode) host.parentNode.insertAdjacentElement("afterend", report);
  var SEEN = "ra-story-seen";
  function remember() { try { localStorage.setItem(SEEN, "1"); } catch (e) { /* a private window: the drawer simply opens again next time */ } }
  function seen() { try { return localStorage.getItem(SEEN) === "1"; } catch (e) { return false; } }

  /* The map hands out its keys, wheel and drags to the place it is dragged over: keep ours to ourselves. */
  [root, dock].forEach(function (box) { if (box) ["keydown", "keyup", "keypress", "mousedown", "dblclick", "wheel", "touchstart", "contextmenu", "pointerdown", "click"].forEach(function (t) { box.addEventListener(t, function (e) { e.stopPropagation(); }); }); });
  if (launch) ["mousedown", "dblclick", "wheel", "touchstart", "pointerdown", "click"].forEach(function (t) { launch.addEventListener(t, function (e) { e.stopPropagation(); }); });

  if (launch) launch.hidden = false;
  var started = null, api = null;
  function loadScript(src) { return new Promise(function (ok, fail) { var s = document.createElement("script"); s.src = BASE + "js/" + src; s.onload = ok; s.onerror = function () { fail(new Error(src)); }; document.head.appendChild(s); }); }
  /* The first read waits for three scripts one after another, and the engine alone is 600 KB: on a phone that is seconds of a box that seems to do nothing.
     So they are put on their way the moment the search box is clicked, and are already here when a story is pasted. Only the download starts early:
     they still run in the same order, and nothing runs until a story is read. */
  var warmed = false, SCRIPTS = [["raAtlasSummary", "atlas-summary.js", true], ["raShardKey", "shard-key.js", false], ["raStory", "story-engine.js", true], ["raMainSearch", "main-search-kit.js", false], ["raPlaceCard", "place-card.js", false], ["raStoryKin", "story-kin.js", false]];
  function warm() {
    if (warmed) return; warmed = true;
    /* SCRIPTS: atlas-summary.js, shard-key.js, story-engine.js, main-search-kit.js */
    SCRIPTS.forEach(function (x) {
      if (window[x[0]]) return;
      var l = document.createElement("link"); l.rel = "preload"; l.as = "script"; l.href = BASE + "js/" + x[1]; document.head.appendChild(l);
    });
  }
  /* The four scripts are asked for AT ONCE and still run in this order (a script put in the page by hand with async off runs in the order it was put there, however the downloads
     finish). They were fetched one after another, each waiting for the one before it to arrive and run: four round trips for what is one. The shard-key and search-kit scripts are
     helps, not needs: a read goes on without them. */
  function loadAll() {
    return Promise.all(SCRIPTS.map(function (x) {
      if (window[x[0]]) return null;
      return new Promise(function (ok, fail) { var s = document.createElement("script"); s.src = BASE + "js/" + x[1]; s.async = false; s.onload = ok; s.onerror = function () { x[2] ? fail(new Error(x[1])) : ok(); }; document.head.appendChild(s); });
    }));
  }
  function ensure() {
    if (started) return started;
    started = loadAll().then(function () { api = init(); return api; }).catch(function (e) { started = null; throw e; });
    return started;
  }
  /* The one box: the search box on the map (unified-search.js) hands a typed story, pictures or a clear to the same reader the panel uses. */
  window.raStoryBox = {
    /* resolves when the read has settled what it found (the chips are drawn), not when the text is handed over: the search box shows its progress until then */
    start: function (t) { return ensure().then(function (a) { return a.setText(t); }); },
    /* the reader's files, asked for now (a story is being typed) so the first read finds them here: the scripts, then the file of names and places */
    prime: function () { return ensure().then(function (a) { return a.prime(); }); },
    addFiles: function (fl) { var snap = [].slice.call(fl || []); return ensure().then(function (a) { a.addFiles(snap); }); },   /* copied now: the live list is empty by the time ensure() resolves */
    clear: function () { return started ? started.then(function (a) { a.clear(); }) : Promise.resolve(); },
    open: function () { open(); },
    handoff: function () { handoff(); },
    ready: function () { return ensure(); },
    warm: warm,
    state: function () { return api && api.state ? api.state() : { has: false, name: "" }; },
    /* the pictures added so far, so the search box can show them (unified-search.js); none before the drawer has started */
    pictures: function () { return api && api.pictures ? api.pictures() : []; },
    viewPicture: function (i) { if (api && api.viewPicture) api.viewPicture(i); },
    removePicture: function (i) { if (api && api.removePicture) api.removePicture(i); }
  };

  /* Take the words AND THE PICTURES to the story page, which reads the words again and draws everything there. The pictures cannot ride in the address,
     so each is shrunk and put in this browser's picture store (story-pics.js) under "handoff/N", and the page that opens takes them out again and
     deletes them. A picture the reader had already read goes with its reading, so it is not read (or paid for) twice. If the store will not take them, the
     words go alone and the story page says how many pictures were left behind. */
  function handoff() {
    var qb = document.getElementById("ra-q"), t = $(".sd-text"), tv = ((t && t.value) || "").trim(), qv = ((qb && qb.value) || "").trim();
    /* the drawer's words hold the pictures' readings; the search box's do not. A story with a reading in it goes as the drawer has it. */
    var txt = /\u2014 Picture \d+ \(/.test(tv) ? tv : (qv || tv);
    var fl = api && api.pictures ? api.pictures() : [];
    function go(meta) {
      try { if (txt) localStorage.setItem("ra-story-handoff", JSON.stringify({ text: txt.slice(0, 8000), t: Date.now(), pics: fl.length, pictures: meta || [] })); } catch (e) { /* no storage: the page opens empty */ }
      location.href = BASE + "read/#story";
    }
    if (!fl.length || !txt) { go([]); return; }
    (window.raStoryPics ? Promise.resolve() : loadScript("story-pics.js")).then(function () {
      return fl.reduce(function (chain, x, i) {
        return chain.then(function (meta) {
          return Promise.resolve(x.shot || window.raStoryPics.shrink(x.f)).then(function (shot) { return window.raStoryPics.put("handoff/" + i, shot.blob); })
            .then(function () { var r = x.r ? Object.assign({}, x.r) : null; if (r) delete r.doc; meta.push({ k: "handoff/" + i, name: (x.f && x.f.name) || "picture", r: r }); return meta; }, function () { return meta; });
        });
      }, Promise.resolve([]));
    }).then(go, function () { go([]); });
  }

  function open() {
    root.hidden = false; if (launch) launch.hidden = true;
    requestAnimationFrame(function () { root.classList.add("is-open"); });
    setTimeout(function () { if (refit) refit(); }, 350);
    remember();
    ensure().then(function () { var t = $(".sd-text"); if (t && !t.value) t.focus({ preventScroll: true }); }).catch(function () { $(".sd-status").textContent = "The Atlas files did not load. Check your connection and open this again."; });
  }
  /* Something to draw: a starting place, a family's places, or a person being looked for whose parents are named (they may have no place yet). */
  function tellable(p) { return !!(p && (p.from || (p.kin && p.kin.length) || (p.people || []).some(function (x) { return x.sought; }))); }
  var refit = null; /* set once the engine is loaded: draw the journey again so the pins fit the map that is left uncovered */
  /* Closing only hides the panel: the map stays where the reader left it (no refit), and the button now says Edit your story. */
  function close() { root.classList.remove("is-open"); setTimeout(function () { root.hidden = true; if (launch) launch.hidden = false; }, 300); }
  function launchLabel(editing) {
    if (!launch) return;
    var t = editing ? "Edit your story" : "Start with your story", n = launch.lastChild;
    if (n && n.nodeType === 3) n.nodeValue = "\n  " + t + "\n"; else launch.append(t);
    launch.setAttribute("aria-label", t);
  }
  if (launch) launch.addEventListener("click", open);
  $(".sd-x").addEventListener("click", close);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !root.hidden && root.contains(document.activeElement)) close(); });

  /* The first visit, on the plain home page, with nobody's search or view in the address: open once, then only on request. Never in an automated browser, so a test of the map is not met by a panel on top of it. */
  /* the new front door (/v2/) has its own card as the way in, so the panel does not open over it on a first visit */
  if (!seen() && !document.getElementById("fd2-stage") && !navigator.webdriver && !location.search && (!location.hash || location.hash === "#") && window.innerWidth >= 900) setTimeout(open, 900);

  function init() {
    var S = window.raAtlasSummary, E = window.raStory, el = E.el;
    var LD = E.createLoader(BASE), data = null;
    var text = $(".sd-text"), chips = $(".sd-chips"), status = $(".sd-status"), shots = $(".sd-shots"), file = $(".sd-file"), drop = $(".sd-drop");
    var planBox = $(".sd-plan"), fam = $(".sd-family"), addBar = $(".sd-fa"), addOut = $(".sd-fa-out");
    /* the dock: shown when a journey is drawn, tabs for what sits in it, the map gives it room */
    function dockSize() { if (host) host.style.setProperty("--sdk-h", (dock.hidden ? 0 : dock.offsetHeight) + "px"); }
    function showDock(on) {
      launchLabel(on);
      if (host) host.classList.toggle("has-dock", on);
      root.classList.toggle("is-compact", on);
      if (on) { dock.hidden = false; requestAnimationFrame(function () { dock.classList.add("is-open"); dockSize(); }); }
      else { dock.classList.remove("is-open"); dock.hidden = true; dockSize(); }
    }
    /* a section of the story and the button that jumps to it appear only when they hold something */
    function secShow(id, on) {
      var sec = report.querySelector("#" + id), b = report.querySelector('[data-go="' + id + '"]');
      if (sec) sec.hidden = !on; if (b) b.hidden = !on;
    }
    [].forEach.call(report.querySelectorAll("[data-go]"), function (b) {
      b.addEventListener("click", function () { var t = report.querySelector("#" + b.getAttribute("data-go")); if (t) t.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }); });
    });
    var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    dock.querySelector(".sdk-more").addEventListener("click", function () { handoff(); });
    dock.querySelector(".sdk-x").addEventListener("click", function () { showDock(false); });
    window.addEventListener("resize", dockSize);
    refit = function () { if (last && !dock.hidden) paint(last); };
    var regs = null, regAsk = null;
    var files = [], ov = Object.create(null), lastSig = "", parsedNow = null, token = 0, shown = Object.create(null), last = null;

    /* PINS THE WRITER ASKED FOR STAY WHERE THEY ARE SHOWN (David, 27 Dec 2026: «they disappear almost right away»). A late lookup redraws the journey, and the journey flies the map to the story's
       own places, so the graveyards were still there but the map had gone elsewhere. While pins are showing, the journey's own moves of the view (flyToBounds, fitBounds, setView) do nothing. */
    function heldView(m) {
      if (!m || !m.map || typeof Proxy !== "function") return m;
      var map = m.map, MOVES = { flyToBounds: 1, fitBounds: 1, setView: 1 };
      return { L: m.L, map: new Proxy(map, { get: function (t, k) { if (pins && MOVES[k]) return function () { return t; }; var v = t[k]; return typeof v === "function" ? v.bind(t) : v; } }) };
    }
    function getMap() {
      return new Promise(function (ok, fail) {
        var n = 0; (function w() { if (window.raHomeMap && window.L) ok({ L: window.L, map: window.raHomeMap }); else if (n++ > 100) fail(new Error("map")); else setTimeout(w, 100); })();
      });
    }
    var J = E.createJourney({ els: { cap: $(".sd-cap"), slider: $(".sd-year"), yearOut: $(".sd-yearout"), play: $(".sd-play"), moments: $(".sd-moments"), time: $(".sd-time"), mapBox: null },
      getMap: function () { return getMap().then(heldView); }, askBox: report.querySelector(".rep-ask"), onBorn: function (y) { setBorn(y); }, pad: { get tl() { var W = host ? host.clientWidth : window.innerWidth; return [root.classList.contains("is-open") && W >= 800 ? 430 : 30, 50]; }, get br() { return [60, 150]; } } });

    /* The flag cards under the map follow the story: only the countries its places are in, and all of them again when the story goes. */
    (function () {
      var draw0 = J.draw, clear0 = J.clear;
      function flagsFor(f) {
        if (!window.raFlagsFor) return;
        if (!f) { window.raFlagsFor(null); return; }
        var seen = Object.create(null), out = [];
        function add(i) { var c = i && i.cc && String(i.cc).toUpperCase(); if (c && !seen[c]) { seen[c] = 1; out.push(c); } }
        (f.route || []).forEach(function (x) { add(x.info); }); add(f.from); add(f.to);
        (f.kin || []).forEach(function (k) { (k.stops || []).forEach(function (x) { add(x.info); }); });
        (f.ancestors || []).forEach(function (x) { add(x.info); });
        window.raFlagsFor(out);
      }
      J.draw = function (f, m, n) { var r = draw0.call(J, f, m, n); flagsFor(f); return r; };
      J.clear = function () { var r = clear0.apply(J, arguments); flagsFor(null); return r; };
    })();

    function chip(label, cls, key, onclick) {
      var c = el(onclick ? "button" : "span", label, "sd-chip" + (cls ? " " + cls : "")); if (onclick) { c.type = "button"; c.addEventListener("click", onclick); }
      if (!shown[key]) { shown[key] = 1; c.classList.add("pop"); }
      return c;
    }
    function placeLabel(r) { var n = r.n.replace(/\s*\(([^)]*)\)/, function (m, x) { return S.fold(x) === S.fold(r.n.replace(/\s*\([^)]*\)/, "")) ? "" : m; }), c = data.countries[r.cc]; return n + (c && S.fold(c) !== S.fold(n) ? ", " + c : ""); }
    /* "Brisban" is no place the Atlas holds, "Friuli" sits inside the names of several: offered, never used. A tap changes the word in the box, which is the reader's own edit. */
    function drawDid(p) {
      var box = $(".sd-did"); if (!box) return; box.textContent = "";
      var sg = p.suggest || []; box.hidden = !sg.length; if (!sg.length) return;
      sg.forEach(function (x, i) {
        var d = el("span", null, "sd-did-i");
        d.append(document.createTextNode((i ? " " : "") + "\u201c" + x.typed + "\u201d " + (x.kind === "partial" ? "is part of several place names, and was not used. Did you mean " : "is not a place the Atlas knows, and was not used. Did you mean ")));
        x.options.forEach(function (o) {
          var b = el("button", o.n + (o.cn ? ", " + o.cn : "")); b.type = "button";
          b.addEventListener("click", function () { text.value = text.value.split(x.typed).join(o.n); text.dispatchEvent(new Event("input", { bubbles: true })); });
          d.append(b);
        });
        d.append(document.createTextNode("?"));
        box.append(d);
      });
    }
    function drawChips(p) {
      drawDid(p);
      chips.textContent = "";
      if (p.teller) chips.append(chip("you: " + p.teller, "", "teller:" + p.teller));
      if (p.rel) chips.append(chip(p.rel.replace(/-/g, " "), "", "rel:" + p.rel));
      if (p.name) chips.append(chip(p.name, "", "nm:" + p.name));
      if (p.occupations && p.occupations.length) chips.append(chip("work: " + p.occupations.join(", "), "", "oc:" + p.occupations.join()));
      if (p.life && p.life.died) chips.append(chip("died" + (p.life.died.cause ? (/^(?:murdered|drowned|killed|executed|hanged|shot|perished|taking|succumbed)/.test(p.life.died.cause) ? " " + p.life.died.cause : " of " + p.life.died.cause.replace(/^(?:of|from) /, "")) : "") + (p.life.died.year != null ? ", " + p.life.died.year : ""), "", "dd:" + p.life.died.clause));
      if (p.life && ((p.life.illness && p.life.illness.length) || p.life.nearDeath)) chips.append(chip((p.life.illness && p.life.illness.length ? "had " + p.life.illness.join(", ") + (p.life.nearDeath ? ", nearly died" : "") : "nearly died"), "", "il:" + (p.life.illness || []).join() + (p.life.nearDeath ? "!" : "")));
      if (p.life && p.life.married > 1) chips.append(chip("married " + (p.life.married === 2 ? "twice" : p.life.married + " times"), "", "mm:" + p.life.married));
      if (p.life && p.life.groups.length) chips.append(chip("heard " + p.life.groups.reduce(function (a, g) { return a + g.items.length; }, 0) + " things about them, kept as told", "", "lf:" + p.life.groups.length));
      if (p.people) p.people.forEach(function (pe) {
        if (p.noRoute || p.sought) { if (pe.role !== "self") chips.append(chip((pe.label || pe.role) + (pe.name ? " " + pe.name : ""), "", "pe:" + pe.key + pe.name)); }
        else if (pe.role !== "self" && pe.name) chips.append(chip("his " + (pe.label || pe.role) + " " + pe.name, "", "pe:" + pe.role + pe.name));
      });
      (p.siblings || []).forEach(function (sb) { chips.append(chip(sb.label + " " + sb.name, "", "sb:" + sb.rel + sb.name)); });
      var stopsShown = p.stops && p.stops.length ? p.stops : [p.from && Object.assign({ role: "origin" }, p.from), p.to && Object.assign({ role: "move" }, p.to)].filter(Boolean);
      /* «left Dalmatia for Chile» is FROM Dalmatia, TO Chile: the engine reads the first place after «left» as a move and the second as where they lived (13 Dec 2026).
         The words before each place say which way it goes; a place the engine already knows as born or origin is left alone. */
      var KT = window.raMainSearch, dir = KT && stopsShown.length > 1 ? KT.journeyWords(text.value, stopsShown.map(function (x) { return x.word; })) : {};
      if (!stopsShown.length && !tellable(p) && text.value.trim().length > 12) chips.append(chip("Where did they start? Name the place", "warn", "nof"));
      stopsShown.forEach(function (st) {
        var nearly = (p.near || []).some(function (n) { return n.word === st.word; }), more = !nearly && st.alts && st.alts.length, lab = placeLabel(st.row);
        var rl = st.role, wd = KT && dir[KT.fold(st.word)];
        if (wd === "from" && (rl === "move" || rl === "lived") && st.age == null) rl = "origin"; else if (wd === "to" && rl === "lived" && st.age == null) rl = "move";
        var pre = rl === "born" ? "born in " : rl === "origin" ? "from " : rl === "father-from" ? "his father from " : rl === "mother-from" ? "his mother from " : st.age != null ? (st.approx ? "about age " : "age ") + st.age + ": " : rl === "lived" ? "in " : "to ";
        chips.append(chip(pre + lab + (st.yearTold ? ", " + st.year : "") + (more ? "  ▾" : ""), rl === "born" || rl === "origin" ? "from" : "to", "s:" + st.row.i + rl, more ? function () {
          ov[st.word] = { row: st.alts[0], alts: st.alts.slice(1).concat([st.row]) }; lastSig = ""; run();
        } : null));
      });
      (p.kin || []).forEach(function (k) {
        if (!p.noRoute && !p.sought) return;
        k.stops.forEach(function (st) {
          chips.append(chip((k.label || "family") + (k.name ? " " + k.name : "") + ": " + (st.role === "born" ? "born in " : st.role === "origin" ? "from " : st.role === "married" ? "married in " : "to ") + placeLabel(st.row), st.role === "born" || st.role === "origin" ? "from" : "to", "k:" + k.key + st.row.i + st.role));
        });
      });
      if (p.born) chips.append(chip("born about " + p.born, "", "b:" + p.born));
      if (p.left && !stopsShown.some(function (st) { return st.yearTold; })) chips.append(chip("about " + p.left, "", "l:" + p.left));
      if (p.holds !== "story" || files.length) chips.append(chip((E.HOLDS[p.holds] || E.HOLDS.story).t.replace(/^a /, "") + (files.length ? ", kept here" : ""), "warn", "h:" + p.holds));
      var unread = files.filter(function (x) { return !x.r; }).length;
      if (unread) chips.append(chip("Read " + (unread === 1 ? "the picture" : unread + " pictures") + " with Claude", "warn", "readpics", function () { readPics(); }));
    }

    function drawPlan(g) {
      planBox.textContent = ""; planBox.hidden = false;
      g.plan.forEach(function (s, i) {
        var d = el("details", null, "sd-step"); d.open = true; d.style.animationDelay = (i * 140) + "ms";
        var sm = el("summary"); sm.append(el("span", String(s.n), "sd-num"), el("span", s.title)); d.append(sm);
        d.append(el("p", s.why, "sd-why"));
        var ul = el("ul"); s.items.forEach(function (it) { var li = el("li"); if (it.href) { var a = el("a", it.text); a.href = it.href; li.append(a); } else li.textContent = it.text; ul.append(li); });
        d.append(ul);
        (s.links || []).forEach(function (l) { var p = el("p"), a = el("a", l.text + " →"); a.href = l.href; p.append(a); d.append(p); });
        if (s.ask) { var q = el("p", null, "sd-ask"); q.append(el("b", "Ask: "), s.ask); d.append(q); }
        if (s.not) { var n = el("p", null, "sd-not"); n.append(el("b", "Do not conclude: "), s.not); d.append(n); }
        planBox.append(d);
      });
      fam.hidden = false; addBar.hidden = false; addOut.textContent = "";
      var P0 = window.raProgress, selL = $(".sd-fa-line"), nameIn = $(".sd-fa-name"), btn = $(".sd-fa-btn"), want = selL.value;
      /* the families that already exist, then a new one named from the story; the choice is kept while the story is edited */
      selL.textContent = "";
      var surn = String(g.facts.name || "").trim().split(/\s+/).filter(Boolean).length > 1;   /* a surname is known only when the story gave a full name; the place is no family's name */
      var o0 = el("option", "A new family" + (surn ? ": " + E.familyName(g.facts) : " (name it)")); o0.value = ""; selL.append(o0);
      (P0 ? P0.lines() : []).slice().sort(function (x, y) { return x.name.localeCompare(y.name); }).forEach(function (l) { var o = el("option", "Add to " + l.name + (l.where ? " of " + l.where : "")); o.value = l.slug; selL.append(o); });
      if (want && [].some.call(selL.options, function (o) { return o.value === want; })) selL.value = want;
      if (document.activeElement !== nameIn && (!nameIn.value || nameIn.getAttribute("data-auto") === "1")) { nameIn.value = surn ? E.familyName(g.facts) : ""; nameIn.placeholder = surn ? "Name it" : "A surname" + (g.facts.from ? ", or leave blank for " + g.facts.from.name : ""); nameIn.setAttribute("data-auto", "1"); }
      function sync() { var ex = !!selL.value; nameIn.hidden = ex; btn.textContent = ex ? "Add this story to " + (selL.options[selL.selectedIndex].text.replace(/^Add to /, "")) : "Add this family to your research"; }
      if (!selL.__wired) { selL.__wired = true; selL.addEventListener("change", sync); nameIn.addEventListener("input", function () { nameIn.setAttribute("data-auto", "0"); }); }
      sync();
      btn.onclick = function () {
        var P = window.raProgress;
        if (!P) { addOut.textContent = "Your research list did not load on this page. Reload and try again."; return; }
        var r = E.startFamily(P, g.facts, g.plan.concat([{ items: stopItems }]), { name: nameIn.value, line: selL.value || null });
        addOut.textContent = "";
        addOut.append((selL.value ? "Added to " : "Started ") + r.name + ": " + r.added + " registers and sources planned, for every place. It is now your active family. ");
        var a = el("a", "Open My research"); a.href = BASE + "my-research/"; addOut.append(a);
        try { if (window.raPaintProgress) window.raPaintProgress(); } catch (e) { /* the map repaints on its own next time */ }
      };
    }

    /* «X near Y»: the X the reader tapped on the card or the map, by the word typed; the story is read again with it */
    var nearPicks = {};
    document.addEventListener("ra-near-pick", function (e) { if (!e.detail) return; nearPicks[e.detail.word] = e.detail.id; lastSig = ""; run(); });
    /* WHAT THE READER HAS FOUND, AS IT FINDS IT. One list per read (E.readProgress): who it is about, the given names, each place as it is looked up. The search box draws it
       (unified-search.js listens for «ra-story-progress»), so the wait is a list that fills in, each line a real result the moment it is known. */
    var runTok = 0, RP = null;
    function publish(P) {
      if (P !== RP) return;   /* a newer read has begun: this one's lines are no longer the page's */
      window.raStoryProgress = P;
      try { document.dispatchEvent(new CustomEvent("ra-story-progress", { detail: { lines: P.lines(), over: P.over(), failed: P.failed() } })); } catch (e) { /* no document */ }
    }
    function shownWord(t, ph) { var m = new RegExp("(?:^|[^\\p{L}])(" + ph.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + ")(?![\\p{L}])", "iu").exec(t); return m ? m[1].replace(/\s+/g, " ") : ph.replace(/(^| )(\p{L})/gu, function (x, a, b) { return a + b.toUpperCase(); }); }
    function labelsOf(d) { var l = {}; (d.languages || []).forEach(function (x) { l[x.key] = x.label; }); return l; }
    /* the people and places a read has so far (the same parse the page does at the end, on what the Atlas already holds), put on the list. `pend` is the names still being looked up. */
    function showSoFar(P, d, t, pend, failed) {
      var p;
      try { p = E.parseStory(t, { map: d.map, given: d.given, skip: d.skip, countries: d.countries, pick: nearPicks }, files.length ? "photo" : null); } catch (e) { return null; }
      var rel = p.rel || (p.people && p.people[0] && p.people[0].rel) || "";
      if (rel) P.set("who", "who", E.progressWho(rel), "done");
      var seenG = Object.create(null);
      (p.people || []).forEach(function (pe, i) { var g = pe.givenWord || pe.given; if (!g || seenG[S.fold(g)]) return; seenG[S.fold(g)] = 1; P.set("name:" + S.fold(g), "name", E.progressName(g, d.given, labelsOf(d)), "done", i); });
      var stops = (p.stops && p.stops.length ? p.stops : (p.route || [])).filter(function (x) { return x && x.row && x.word; }), mine = Object.create(null);
      stops.forEach(function (st, i) {
        var k = "place:" + S.fold(st.word); if (mine[k]) return; mine[k] = 1;
        var order = t.toLowerCase().indexOf(String(st.word).toLowerCase()); if (order < 0) order = 1e5 + i;
        if (pend[S.fold(st.word)] === "look") P.set(k, "place", "Looking up " + shownWord(t, S.fold(st.word)) + "\u2026", "wait", order);
        else P.set(k, "place", E.progressPlace(shownWord(t, S.fold(st.word)), st.row, st.alts, d.countries), (st.alts && st.alts.length) ? "note" : "done", order);
      });
      Object.keys(pend).forEach(function (ph) {
        var k = "place:" + ph; if (mine[k]) return;
        var order = t.toLowerCase().indexOf(ph); if (order < 0) order = 1e5;
        if (pend[ph] === "look") P.set(k, "place", "Looking up " + shownWord(t, ph) + "\u2026", "wait", order);
        else if (pend[ph] === "none") P.set(k, "place", E.progressUnknown(shownWord(t, ph)), "note", order);
        else if (pend[ph] === "fail" || pend[ph] === "slow") P.set(k, "place", E.progressFailed(shownWord(t, ph), pend[ph] === "slow"), "fail", order);
      });
      return p;
    }
    /* `through` is called when the read has settled and the chips are drawn; the box's progress lines are finished there, so none is left saying «Looking up…» */
    function run() {
      var t = text.value;
      var clr = $(".sd-clear"); if (clr) clr.hidden = !t.trim() && !files.length;
      if (t.trim().length > 12) status.textContent = "Reading your story\u2026";
      var my0 = ++runTok, P = RP = E.readProgress(function (x) { publish(x); }), pend = Object.create(null);
      if (E.progressWho) { var w0 = E.progressWho(E.quickRelation(t)); if (w0) P.set("who", "who", w0, "done"); }
      if (!LD.loaded()) {
        P.set("data", "data", "Loading the Atlas\u2019s names and places\u2026", "wait");
        /* a real count: the files of the Atlas's places and names that have arrived, of those asked for (the cells are counted once the index says how many) */
        var cntT = 0; LD.watchLoad(function (n, all) { var now = Date.now(); if (now - cntT < 120 && n < all) return; cntT = now; if (my0 === runTok && P.has("data")) P.set("data", "data", n >= all && all > 6 ? "Setting up the places and names for reading\u2026" : "Loading the Atlas\u2019s names and places\u2026 (" + n + " of " + all + " files)", "wait"); });
      }
      function finish() { P.finish(); }
      return LD.load().then(function (d0) {
        P.drop("data");
        /* WHO IS WHOSE PARENT is made explicit first, as the page at /read/ does (story-kin.js): «ivan was my father» in lower case, a grandfather's list of children one of whom is the
           writer's father, what is said of «his wife hedviga who was born in crikvenica». The map's box read the raw words, so it drew the family the page had already got right. */
        var K = window.raStoryKin; if (K && K.rewrite) { try { var isG = function (w) { return !!(d0 && d0.given && d0.given[S.fold(w)]); }, rw = K.rewrite(t, isG, function (plain) { return !!(d0 && E.takesFamily && E.takesFamily(plain, { map: d0.map, given: d0.given, skip: d0.skip, countries: d0.countries })); }); if (rw && rw.changed) t = rw.text; } catch (e) { /* the words are read as typed */ } }
        var told = false;
        /* the lookups are begun first and tell what they are looking up before anything is drawn, so a name is never shown as settled and then taken back */
        return LD.resolveMissing(t, function (ev) {
          if (my0 !== runTok) return;
          pend[ev.ph] = ev.type === "look" ? "look" : ev.type === "found" ? (ev.n ? "found" : "none") : (ev.timeout ? "slow" : "fail");
          if (ev.type === "found" && ev.n) delete pend[ev.ph];
          told = true; showSoFar(P, d0, t, pend);
        }).then(function (d) { if (!told && my0 === runTok) showSoFar(P, d0, t, pend); return d; });
      }).catch(function () { return LD.load(); }).then(function (d) {
        data = d;
        var attached = files.length ? "photo" : null;
        var p = E.parseStory(t, { map: d.map, given: d.given, skip: d.skip, countries: d.countries, pick: nearPicks }, attached);
        /* A TINY VILLAGE OF THE SAME NAME IS NOT THE HISTORIC REGION (13 Dec 2026: «Dalmatia» came out as Dalmatia, Pennsylvania). Where the engine took a gazetteer
           village and the story gives no sign of that village's country, a region of the same name elsewhere is the better reading; the village stays one tap away. */
        if (window.raMainSearch && [].concat(p.stops || [], p.route || []).some(function (st) { return st && st.row && st.row.gaz; })) {
          if (!regs) {
            /* the regions file is needed before the card can be drawn: the read waits for it (and reads again) instead of ending with nothing on the card */
            var first = !regAsk;
            if (first) regAsk = fetch(BASE + "regions.json").then(function (r) { return r.json(); }).then(function (j) { regs = j.regions || []; }).catch(function () { regs = []; });
            P.set("regions", "place", "Checking which of these places is the one you mean\u2026", "wait", 1e6);
            return regAsk.then(function () { if (first) { lastSig = ""; return run(); } });
          }
          var made = Object.create(null);
          [].concat(p.stops || [], p.route || []).forEach(function (st) {
            if (!st || !st.row || ov[st.word] || (p.near || []).some(function (n) { return n.word === st.word; })) return;
            var k = st.word + "|" + st.row.i, rp = made[k] || (made[k] = window.raMainSearch.regionPick(st.row, t, regs, d.countries, d.rows));
            if (rp) { st.alts = [st.row].concat(st.alts || []).slice(0, 5); st.row = rp; }
          });
        }
        (p.stops || []).forEach(function (st) { var o2 = !(p.near || []).some(function (n) { return n.word === st.word; }) && ov[st.word]; if (o2) { st.row = o2.row; st.alts = o2.alts; } });
        if (p.route && p.route.length) {
          var r0 = p.route[0], rl = p.route[p.route.length - 1];
          p.from = { row: r0.row, alts: r0.alts, word: r0.word }; p.to = p.route.length > 1 ? { row: rl.row, alts: rl.alts, word: rl.word } : null;
        }
        parsedNow = p;
        drawChips(p);
        finish();
        var sig = [(p.near || []).map(function (n) { return n.word + n.pick + n.level + n.options.length; }).join(","), (p.route || []).map(function (x) { return x.row.i + ":" + x.age; }).join(","), p.left, p.born, p.name, (p.people || []).map(function (x) { return x.name; }).join(","), p.holds].join("|");
        if (sig === lastSig || !tellable(p)) { if (status.textContent === "Reading your story\u2026") status.textContent = ""; if (!tellable(p) && sig !== lastSig) { lastSig = ""; J.clear(); showDock(false); dropKeyPlaces(); report.hidden = true; planBox.hidden = true; fam.hidden = true; addBar.hidden = true; } return; }
        lastSig = sig; dropPins();   /* the pins belong to the story as it was read: a different story drops them, a redraw of the same one does not */
        var my = ++token; status.textContent = "Reading the Atlas\u2026";
        LD.gather(p).then(function (g) {
          if (my !== token) return;
          status.textContent = ""; last = g;
          showDock(true); drawAll(g); setTimeout(dockSize, 60);
        }).catch(function (e) { if (window.console) console.error("story draw", e); status.textContent = "Some Atlas files did not load. Check your connection."; });
      }).catch(function (e) { finish(); if (window.console) console.error("story read", e); status.textContent = "The Atlas files did not load. Check your connection."; });
    }
    var stopItems = [];
    /* The map's right-hand pane ("Visiting") is for one place at a time. While a story is on the map it lists the story's own places in
       order instead, each with the nearest archive the Atlas knows, so it answers "where do I go for each step", not "what is near Senj". */
    function hav(a, b, c, d) { var r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r, x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) * Math.sin(dn / 2); return 12742 * Math.asin(Math.sqrt(x)); }
    /* A CHURCH OR GRAVEYARD IN THE KEY PLACES CARD SHOWS ON THE MAP when clicked (David, 26 Dec 2026): one small pin layer of the drawer's own, with the name and distance,
       cleared with the story. Positions come from the place file (Wikidata churches, OpenStreetMap graveyards); the pin says where they came from. */
    var pins = null, pinsKey = "";
    function dropPins() { if (pins) { try { pins.remove(); } catch (e) { /* the map is gone */ } pins = null; } pinsKey = ""; document.documentElement.classList.remove("ra-pins-on"); }
    /* the room the pins can use: the map less the Key places pane on the right, the journey bar at the foot and the card at the top, as they are drawn now */
    function freeRoom(box) {
      var mb = box.getBoundingClientRect(), tl = [24, 24], br = [24, 24];
      function rect(sel) { var e = document.querySelector(sel); if (!e || e.hidden) return null; var r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20 ? r : null; }
      var pane = rect("#ra-check.on"), dk = rect("#ra-journey"), top = rect("#ra-pills"), bar = document.getElementById("ra-q") ? document.getElementById("ra-q").getBoundingClientRect() : null;
      if (pane && pane.left > mb.left + mb.width * 0.35) br[0] = Math.max(br[0], mb.right - pane.left + 16);
      if (dk && dk.top > mb.top + mb.height * 0.5) br[1] = Math.max(br[1], mb.bottom - dk.top + 16);
      var topEdge = Math.max(top ? top.bottom : 0, bar ? bar.bottom : 0); if (topEdge > mb.top) tl[1] = Math.max(tl[1], Math.min(topEdge - mb.top + 16, mb.height * 0.45));
      return { tl: tl, br: br };
    }
    function showOnMap(items, forName, key) {
      var pts = items.filter(function (x) { return x && typeof x.lat === "number" && typeof x.lon === "number"; });
      if (!pts.length) return Promise.resolve();
      if (key && pins && pinsKey === key) { dropPins(); return Promise.resolve(); }   /* the same button again takes them off */
      try { document.dispatchEvent(new CustomEvent("ra-story-fold")); } catch (e) { /* the story card stays as it was */ }
      return getMap().then(function (m) {
        dropPins(); pinsKey = key || ""; document.documentElement.classList.add("ra-pins-on");
        if (!m.map.getPane("raPins")) { var pn = m.map.createPane("raPins"); pn.style.zIndex = 650; }
        pins = m.L.layerGroup().addTo(m.map);
        var lls = pts.map(function (x) {
          var ll = m.L.latLng(x.lat, x.lon), box = document.createElement("div"), t = document.createElement("strong");
          t.textContent = x.name || "Graveyard (no name listed)"; box.append(t);
          var d = document.createElement("div"); d.textContent = (x.km != null ? x.km + " km from " + forName + ". " : "") + "Position from " + x.refName + "."; box.append(d);
          if (x.ref) { var a = document.createElement("a"); a.href = x.ref; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Check it on " + x.refName; box.append(a); }
          var mk = m.L.circleMarker(ll, { pane: "raPins", radius: 9, color: "#fff", weight: 2.5, fillColor: x.kind === "grave" ? "#E3A21A" : "#A6342B", fillOpacity: 1 }).addTo(pins);
          mk.bindPopup(box, { className: "ra-pc-pop", autoPanPadding: [30, 30] });
          mk._ra = pts.length === 1; return ll;
        });
        var room = freeRoom(m.map.getContainer());
        m.map.invalidateSize({ animate: false });
        m.map.fitBounds(m.L.latLngBounds(lls), { maxZoom: pts.length === 1 ? 17 : 16, paddingTopLeft: room.tl, paddingBottomRight: room.br, animate: true });
        if (pts.length === 1) pins.eachLayer(function (l) { l.openPopup(); });
      }, function () { /* no map yet: the button does nothing */ });
    }
    function keyPlaces(f) { 
      var pane = document.getElementById("ra-check"), body = document.getElementById("ra-check-b"), cnt = document.getElementById("ra-check-n");
      if (!pane || !body) return;
      var route = (f.route || []).filter(function (x) { return x.info; }), anc = (f.ancestors || []).filter(function (x) { return x.info; }), n = 0;
      var ul = el("ul", null, "ra-pcs ra-story-list"), PC = window.raPlaceCard;
      function plural(k, one, many) { return k.toLocaleString("en-GB") + " " + (k === 1 ? one : many); }
      function link(text, href, cls) { var a = el("a", text, cls); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; }
      function kmSay(km) { return km <= 0.5 ? "in the town" : km + " km"; }
      /* THE PLACE CARD (David, 26 Dec 2026): a place used to be a name with one bare source under it («Župni ured…, Senj 0.1 km»). It is a small card now:
         the records the Atlas lists for it, the churches and graveyards near it, where to ask and why, and the country's sources. place-card.js works the facts out. */
      function line(label, nodes) {
        var r = el("div", null, "ra-pc-r"); r.append(el("span", label, "ra-pc-k")); var v = el("div", null, "ra-pc-v"); nodes.forEach(function (x) { v.append(x); }); r.append(v); return r;
      }
      /* COLLAPSING (David, 26 Dec 2026): a card, or a person's section, folds to its heading when the heading is clicked (a link in it still goes where it says);
         one icon in the header pill folds or opens them all. */
      var collapsedAll = false, allBtn = null;
      function chev() {
        var NS = "http://www.w3.org/2000/svg", sv = document.createElementNS(NS, "svg"); sv.setAttribute("viewBox", "0 0 16 16"); sv.setAttribute("width", "14"); sv.setAttribute("height", "14"); sv.setAttribute("aria-hidden", "true"); sv.setAttribute("class", "ra-pc-chev");
        var pt = document.createElementNS(NS, "path"); pt.setAttribute("d", "M4 6l4 4 4-4"); pt.setAttribute("fill", "none"); pt.setAttribute("stroke", "currentColor"); pt.setAttribute("stroke-width", "1.7"); pt.setAttribute("stroke-linecap", "round"); pt.setAttribute("stroke-linejoin", "round"); sv.append(pt); return sv;
      }
      function foldable(head, li) {
        head.setAttribute("role", "button"); head.tabIndex = 0; head.setAttribute("aria-expanded", "true"); head.title = "Fold or open";
        head.append(chev());
        function flip() { var shut = li.classList.toggle("ra-collapsed"); head.setAttribute("aria-expanded", String(!shut)); syncAll(); }
        head.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) return; flip(); });
        head.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === head) { e.preventDefault(); flip(); } });
      }
      function foldAll(shut) {
        collapsedAll = shut;
        Array.prototype.forEach.call(ul.querySelectorAll("li.ra-pc, li.ra-pp"), function (x) { x.classList.toggle("ra-collapsed", shut); var h = x.querySelector(":scope > .ra-pc-h, :scope > .ra-pp-h"); if (h) h.setAttribute("aria-expanded", String(!shut)); });
        syncAll();
      }
      function syncAll() {
        if (!allBtn) return;
        var anyOpen = !!ul.querySelector("li.ra-pc:not(.ra-collapsed), li.ra-pp:not(.ra-collapsed)");
        allBtn.setAttribute("data-open", anyOpen ? "1" : "0"); var t = anyOpen ? "Fold all" : "Open all"; allBtn.setAttribute("aria-label", t); allBtn.title = t;
        allBtn.textContent = ""; allBtn.append(icon(anyOpen ? "fold" : "unfold"), el("span", t, "ra-pc-allt"));
      }
      function card(info, num, label, who, into, dated) {
        var li = el("li", null, "ra-pc"), head = el("div", null, "ra-pc-h"), ttl = el("div", null, "ra-pc-t");
        head.append(el("span", String(num), "ra-ck-i"));
        var nm = link(info.name, info.href); ttl.append(nm); if (label) ttl.append(el("span", label, "ra-pc-role"));
        if (info.countryName) ttl.append(el("small", ", " + info.countryName, "ra-pc-where"));
        head.append(ttl); foldable(head, li); li.append(head);
        if (who && who.length) {
          var wl = el("ul", null, "ra-pc-who");
          who.forEach(function (w) { var wi = el("li"); wi.append(el("strong", w.name, "ra-pc-wn")); if (w.rel) wi.append(el("span", " (" + w.rel + ")", "ra-pc-wr")); if (w.role) wi.append(el("span", " \u00b7 " + w.role, "ra-pc-wo")); wl.append(wi); });
          var wr = line("Who", [wl]); wr.classList.add("ra-pc-rw"); li.append(wr);
        }
        /* THE FLAGS: today's, then one for each era that held this place on somebody's date (place-card.js `flags`); each links to that era on the country's flags page */
        var FL = PC && PC.flags ? PC.flags(info, dated || (who || []).map(function (w) { return { name: w.name, year: w.year }; }), S) : [];
        if (FL.length) {
          var fl = el("ul", null, "ra-fl-list");
          FL.forEach(function (x) {
            var it = el("li", null, "ra-fl"), im = el("img", null, "ra-fl-i"); im.src = BASE + "fl/" + encodeURIComponent(x.flag) + ".svg"; im.alt = ""; im.width = 26; im.height = 17; im.loading = "lazy";
            var tx = el("span", null, "ra-fl-t"), nm = info.flagSlug ? el("a", x.label, "ra-fl-n") : el("span", x.label, "ra-fl-n");
            if (info.flagSlug) { nm.href = BASE + "flags/" + info.flagSlug + "/" + (x.from != null ? "#era-" + x.from : ""); nm.target = "_blank"; nm.rel = "noopener"; nm.title = "This flag, and who held the ground under it, on the flags page of " + (info.countryName || info.cc); }
            tx.append(nm); if (x.span) tx.append(el("span", x.span, "ra-fl-s")); if (x.who.length) tx.append(el("span", x.who.join("; "), "ra-fl-w"));
            it.append(im, tx); fl.append(it);
          });
          li.append(line(FL.length > 1 ? "Flags" : "Flag", [fl]));
        }
        var F = PC && info.lat != null ? PC.facts(info, hav) : null;
        if (F) {
          var R = F.records, rec = [];
          if (R.books || R.others) {
            var bits = [];
            if (R.books) bits.push(plural(R.books, "FamilySearch book", "FamilySearch books"));
            if (R.others) bits.push(plural(R.others, "other collection", "other collections") + (R.sources ? " from " + plural(R.sources, "source", "sources") : ""));
            rec.push(el("span", bits.join(", ") + (R.from != null ? ", " + (R.from === R.to ? R.from : R.from + "\u2013" + R.to) : "") + (R.kinds.length ? ": " + R.kinds.join(", ") : "") + ". "));
            rec.push(link("See the books", info.href));
          } else { rec.push(el("span", "None listed for this place yet. ")); rec.push(link("Open the place", info.href)); }
          li.append(line("Records", rec));
          /* a church or graveyard is a button: it shows on the map, with a pin that says where its position came from */
          function pin(x, kind) {
            var nm = x.name || "Graveyard (no name listed)", label = nm + (x.km != null ? " \u00b7 " + x.km + " km" : "");
            if (typeof x.lat !== "number" || typeof x.lon !== "number") return el("span", label, "ra-pc-pl");
            var b = el("button", null, "ra-pc-pin"); b.type = "button"; b.title = label + ". Show it on the map.";
            b.append(el("span", nm, "ra-pc-pn")); if (x.km != null) b.append(el("span", x.km + " km", "ra-pc-pk"));
            b.addEventListener("click", function () { x.kind = kind; showOnMap([x], info.name, "one:" + kind + ":" + nm + ":" + x.lat); }); return b;
          }
          var ch = [];
          if (F.churches.n) {
            F.churches.shown.forEach(function (c) { ch.push(pin(c, "church")); });
            if (F.churches.rest.length) {
              var more = el("button", "and " + F.churches.rest.length + " more", "ra-pc-pin ra-pc-morebtn"); more.type = "button";
              more.addEventListener("click", function () { var host2 = more.parentNode; F.churches.rest.forEach(function (c) { host2.insertBefore(pin(c, "church"), more); }); more.remove(); });
              ch.push(more);
            }
          } else ch.push(el("span", "none listed", "ra-pc-more"));
          li.append(line("Churches", ch));
          if (F.graveyards.n) {
            var gv = [el("span", plural(F.graveyards.n, "graveyard", "graveyards") + " mapped within " + Math.ceil(F.graveyards.within) + " km" + (F.graveyards.named.length ? "" : " (none has a name listed)"), "ra-pc-more")];
            F.graveyards.named.forEach(function (g) { gv.push(pin(g, "grave")); });
            if (F.graveyards.n > F.graveyards.named.length) {
              var all = el("button", "Show all " + F.graveyards.n + " on the map", "ra-pc-pin ra-pc-morebtn"); all.type = "button";
              var gkey = "graves:" + (info.href || info.name), glabel = all.textContent; if (pins && pinsKey === gkey) all.textContent = "Take these off the map"; all.addEventListener("click", function () { showOnMap(F.graveyards.all.map(function (g) { g.kind = "grave"; return g; }), info.name, gkey).then(function () { all.textContent = pinsKey === gkey ? "Take these off the map" : glabel; }); }); gv.push(all);
            }
            li.append(line("Graveyards", gv));
          }
          F.ask.forEach(function (a) {
            var v = [link(a.name, a.url || info.href), el("span", " \u00b7 " + kmSay(a.km), "ra-pc-more")];
            if (a.note) v.push(el("p", a.note, "ra-pc-note")); else if (a.what) v.push(el("p", a.what, "ra-pc-note"));
            li.append(line(a.role, v));
          });
          if (info.cc && F.sources) li.append(line("Country", [el("span", F.sources.toLocaleString("en-GB") + " sources listed for " + (info.countryName || info.cc) + ". "), link("Sources for " + (info.countryName || info.cc), BASE + "country/" + String(info.cc).toLowerCase() + "/sources/")]));
        }
        into.append(li);
      }
      /* WHOSE PLACE IS IT (David, 26 Dec 2026): «show the name of the person it applies to; group by place (Senj: Ivan and Josip) or by name (one for Ivan, one for Josip,
         with their own dates and places)». Every stop knows its person; two ways to lay them out, and the choice is kept in this browser. */
      var subj = f.name || "The person", people = [], pk = Object.create(null), stops = [];
      function who(key, name, rel) { if (!pk[key]) { pk[key] = { key: key, name: name, rel: rel, stops: [] }; people.push(pk[key]); } return pk[key]; }
      function add(person, info, role, year) { var st = { info: info, role: role, person: person, year: year }; person.stops.push(st); stops.push(st); }
      var me = who("self", subj, "");
      route.forEach(function (x, i) {
        var first = i === 0, last = i === route.length - 1 && route.length > 1;
        var role = first ? (x.role === "born" ? "Born" : "Starts") : last ? "Arrives" : "Lives";
        add(me, x.info, role + (x.age > 0 ? ", " + (x.approx ? "about " : "") + "age " + x.age : ""), x.year);   /* «Born» needs no age: it is always 0 */
      });
      anc.forEach(function (x) { add(who("anc:" + x.who, subj + "'s " + x.who, ""), x.info, "Family comes from here"); });
      (f.kin || []).forEach(function (k, ki) { var rl = k.name && k.label ? String(k.label) : "", pn = who("kin:" + ki, k.name || k.label || "Family", rl ? rl.charAt(0).toUpperCase() + rl.slice(1) : ""); k.stops.forEach(function (st) { if (st.info) add(pn, st.info, (st.role === "born" ? "Born" : "Lives") + (st.year != null ? " " + st.year : ""), st.year); }); });
      people = people.filter(function (x) { return x.stops.length; });
      var mode = "place"; try { mode = localStorage.getItem("ra-kp-group") === "person" ? "person" : "place"; } catch (e) { /* storage blocked */ }
      function icon(kind) {
        var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("width", "14"); s.setAttribute("height", "14"); s.setAttribute("aria-hidden", "true");
        var pth = document.createElementNS(NS, "path"); pth.setAttribute("fill", "currentColor");
        if (kind === "fold" || kind === "unfold") {            /* two chevrons toward each other (fold all) or away from each other (open all) */
          pth.setAttribute("fill", "none"); pth.setAttribute("stroke", "currentColor"); pth.setAttribute("stroke-width", "1.6"); pth.setAttribute("stroke-linecap", "round"); pth.setAttribute("stroke-linejoin", "round");
          pth.setAttribute("d", kind === "fold" ? "M3 8h10M5 3.5l3 2.5 3-2.5M5 12.5L8 10l3 2.5" : "M3 8h10M5 6L8 3.5 11 6M5 10l3 2.5L11 10"); s.append(pth); return s;
        }
        pth.setAttribute("d", kind === "place" ? "M8 1a5 5 0 0 0-5 5c0 3.6 5 9 5 9s5-5.4 5-9a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" : "M8 1.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.5 14c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5z");
        s.append(pth); return s;
      }
      function paint() {
        ul.textContent = ""; n = 0;
        if (people.length < 2 || mode === "person") {              /* one section per person, headed with their name: their own places, dates and ages */
          people.forEach(function (pp) {
            var sec = el("li", null, "ra-pp"), h = el("div", null, "ra-pp-h"); h.append(el("strong", pp.name, "ra-pp-n")); if (pp.rel) h.append(el("span", pp.rel, "ra-pp-r")); foldable(h, sec); sec.append(h);
            var inner = el("ul", null, "ra-pcs ra-pcs-in"); pp.stops.forEach(function (st, i) { card(st.info, i + 1, st.role, null, inner, [{ name: pp.name, year: st.year }]); }); sec.append(inner); ul.append(sec);
          });
          n = stops.length;
        } else {                                                     /* one card per place, with everyone it matters to */
          var by = Object.create(null), order = [];
          stops.forEach(function (st) { var k = st.info.href || st.info.name; if (!by[k]) { by[k] = { info: st.info, who: [] }; order.push(by[k]); } by[k].who.push({ name: st.person.name, rel: st.person.rel, role: st.role, year: st.year }); });
          order.forEach(function (g, i) { card(g.info, i + 1, "", g.who, ul); });
          n = order.length;
        }
        if (cnt) cnt.textContent = String(n);
        Array.prototype.forEach.call(tog.querySelectorAll("button[data-m]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-m") === mode)); });
        if (collapsedAll) Array.prototype.forEach.call(ul.querySelectorAll("li.ra-pc, li.ra-pp"), function (x) { x.classList.add("ra-collapsed"); var h = x.querySelector(":scope > .ra-pc-h, :scope > .ra-pp-h"); if (h) h.setAttribute("aria-expanded", "false"); });
        syncAll();
      }
      var tog = el("div", null, "ra-pc-tog"); tog.setAttribute("role", "group"); tog.setAttribute("aria-label", "Group the places");
      if (people.length > 1) [["place", "Group by place"], ["person", "Group by person"]].forEach(function (m) {
        var b = el("button", null, "ra-pc-tb"); b.type = "button"; b.setAttribute("data-m", m[0]); b.setAttribute("aria-label", m[1]); b.title = m[1]; b.append(icon(m[0]));
        b.addEventListener("click", function () { mode = m[0]; try { localStorage.setItem("ra-kp-group", mode); } catch (e) { /* storage blocked */ } paint(); }); tog.append(b);
      });
      if (people.length > 1) tog.append(el("span", null, "ra-pc-sep"));
      allBtn = el("button", null, "ra-pc-tb ra-pc-all"); allBtn.type = "button"; allBtn.addEventListener("click", function () { foldAll(allBtn.getAttribute("data-open") === "1"); }); tog.append(allBtn);
      paint();
      /* the shelf follows the story: its places in order, each with the first year somebody was there (the map component's shelf, scope «story») */
      if (window.raShelfStory) {
        var sids = [], sseen = Object.create(null);
        stops.forEach(function (st) { var m = /place\/([^\/]+)\//.exec(st.info.href || ""); if (!m) return; var o = sseen[m[1]]; if (!o) { o = sseen[m[1]] = { i: decodeURIComponent(m[1]), y: null }; sids.push(o); } if (st.year != null && (o.y == null || st.year < o.y)) o.y = st.year; });
        window.raShelfStory({ name: f.name || "", ids: sids });
      }
      body.textContent = ""; body.append(ul);
      /* the switch sits in the pane's header row, to the right of «Key places» (it cannot go inside the header button), and only while this card is showing */
      var old = pane.querySelector(".ra-pc-tog"); if (old) old.remove(); pane.append(tog);
      var w = pane.querySelector(".ra-check-w"); if (w) w.textContent = "Key places";
      pane.hidden = false;
      var tg = document.getElementById("ra-check-t"), opened = false; if (tg && !pane.classList.contains("on")) { tg.click(); opened = true; }
      return opened;
    }
    function dropKeyPlaces() { dropPins(); if (window.raShelfStory) window.raShelfStory(null); var pane = document.getElementById("ra-check"); if (pane && pane.querySelector(".ra-story-list")) { pane.hidden = true; var t = pane.querySelector(".ra-pc-tog"); if (t) t.remove(); } }
    function lede(f) {
      var l = E.lede ? E.lede(f) : "";
      return l ? (f.name ? f.name + ": " : "") + l : "";
    }
    function drawReport(g) {
      var f = g.facts;
      /* The long report lives on its own page now (read/#story). Here only the map and the dock are drawn; the report stays hidden. */
      report.hidden = true;
      dock.querySelector(".sdk-title").textContent = f.name ? f.name : "Their journey";
      var sb = J.stops(f, g.mort); stopItems = sb.items;
      return keyPlaces(f);
    }
    /* the right-hand pane may have just opened and narrowed the map: draw the journey once the map has its final size */
    function paint(g) { J.draw(g.facts, g.mort); settingNote(g); }
    function drawAll(g) {
      var wait = drawReport(g);
      if (wait) setTimeout(function () { if (last === g) paint(g); }, 400); else paint(g);
    }
    /* "What was going on" is matched to years. With ages only there is nothing to match yet: say so, and say what fills it. */
    function settingNote(g) {
      var m = report.querySelector(".sd-moments"); if (!m || m.children.length) return;
      var f = g.facts, haveYear = f.born != null || f.left != null || (f.route || []).some(function (x) { return x.year != null; });
      if (haveYear) { m.append(el("p", "The Atlas holds no epidemic, famine, war or mass-death event whose area covers these places in the years they were there. That is what the Atlas holds, not proof that nothing happened.", "rep-intro")); return; }
      m.append(el("p", "This fills in once the Atlas knows the years. The story gave ages but no dates. Add the year they were born and it shows the epidemics, famines, wars and leaders of the years they were at each place, and who held the ground.", "rep-intro"));
      var b = el("button", "Add a birth year"); b.type = "button"; b.className = "sd-fam-btn rep-yearbtn";
      b.addEventListener("click", function () { var box = report.querySelector(".rep-ask"); box.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); var i = box.querySelector("input"); if (i) i.focus({ preventScroll: true }); });
      m.append(b);
    }
    function drawFamily(g) {
      var box = $(".sd-tree"), tr = E.treeBlock(g.people, g.facts.rel);
      box.textContent = ""; secShow("rep-family", !!tr); if (tr) box.append(tr);
    }
    /* The story gave ages, not dates: with a birth year the same journey is drawn again with the years. */
    function setBorn(y) {
      if (!parsedNow) return;
      parsedNow.born = y; (parsedNow.route || []).forEach(function (st) { if (st.age != null) st.year = y + st.age; });
      status.textContent = "Reading the Atlas…";
      LD.gather(parsedNow).then(function (g) { status.textContent = ""; last = g; drawAll(g); }).catch(function () { status.textContent = "Some Atlas files did not load. Check your connection."; });
    }
    function drawLife(g) {
      var box = $(".sd-life"), lb = E.lifeBlock(g.life, g.mort);
      box.textContent = ""; secShow("rep-life", !!lb); if (lb) box.append(lb);
    }
    function drawNames(g) {
      var box = $(".sd-names"), nb = E.namesBlock(g.names, BASE);
      box.textContent = ""; secShow("rep-names", !!nb); if (nb) { box.append(nb); [].forEach.call(nb.querySelectorAll("details"), function (d) { d.open = true; }); }
    }
    var tm = null;
    text.addEventListener("input", function () { clearTimeout(tm); tm = setTimeout(run, 650); });

    /* pictures: dropped, pasted or chosen; kept in this tab only */
    function addFiles(list) {
      [].slice.call(list || []).filter(function (f) { return /^image\/(jpeg|png|webp)$/.test(f.type); }).slice(0, 4 - files.length).forEach(function (f) { files.push({ f: f, url: URL.createObjectURL(f) }); });
      drawShots(); lastSig = ""; run();
    }
    function drawShots() {
      shots.textContent = "";
      files.forEach(function (x, i) {
        var w = el("span", null, "sd-shot"), im = el("img"); im.src = x.url; im.alt = "Picture " + (i + 1) + " you added";
        im.tabIndex = 0; im.setAttribute("role", "button"); im.title = "Tap to see it large";
        var big = function () { (window.raStoryPics ? Promise.resolve() : loadScript("story-pics.js")).then(function () { window.raStoryPics.view(x.url, im.alt); }, function () { /* no viewer: the thumbnail stays */ }); };
        im.addEventListener("click", big); im.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); big(); } });
        var rm = el("button", "×"); rm.type = "button"; rm.setAttribute("aria-label", "Remove picture " + (i + 1)); rm.addEventListener("click", function () { URL.revokeObjectURL(x.url); files.splice(i, 1); drawShots(); lastSig = ""; run(); });
        w.append(im, rm); shots.append(w);
      });
      shots.hidden = !files.length; var rd = $(".sd-read"); if (rd) rd.hidden = !files.length || files.every(function (x) { return x.r; });
      drawCards();
    }
    /* what each read picture is (kind, language, who is on it, where to look), under the words and never inside them */
    function drawCards() {
      var box = $(".sd-doccards"), R = window.raStoryRead; if (!box) return; box.textContent = "";
      if (!R || !R.card) return;
      var seen = Object.create(null), cc = [];
      function add(i) { var c = i && i.cc && String(i.cc).toUpperCase(); if (c && !seen[c]) { seen[c] = 1; cc.push(c); } }
      if (last) { (last.route || []).forEach(function (x) { add(x.info); }); add(last.from); add(last.to); (last.kin || []).forEach(function (k) { (k.stops || []).forEach(function (x) { add(x.info); }); }); }
      var given = parsedNow && parsedNow.name ? String(parsedNow.name).split(" ")[0] : "";
      files.forEach(function (x) { if (x.r) { var c = R.card(x.r, { given: given, surname: parsedNow && parsedNow.name ? String(parsedNow.name).split(" ").slice(-1)[0] : "", countries: cc }); if (c) box.append(c); } });
    }
    /* READ THE PICTURES: on the press, each is read as a document by Claude, and what it says about the people with the story's surnames is
       added to the story's own words (a block per picture, replaced if read again). The pictures are shrunk here and kept for Save. */
    function readPics() {
      var btn = $(".sd-read-btn"); if (!files.length) return;
      btn.disabled = true;
      var keys = []; ((parsedNow && parsedNow.people) || []).forEach(function (pe) { if (pe.surname && keys.indexOf(pe.surname) < 0) keys.push(pe.surname); }); if (parsedNow && parsedNow.surname && keys.indexOf(parsedNow.surname) < 0) keys.push(parsedNow.surname);
      Promise.all([window.raStoryPics ? null : loadScript("story-pics.js"), window.raStoryRead && window.raStoryRead.read ? null : loadScript("story-read.js")]).then(function () {
        return window.raStoryRead.read(files, keys, function (m) { status.textContent = m; });
      }).then(function (res) {
        var R = window.raStoryRead, base = R.stripBlocks(text.value), blocks = [];
        files.forEach(function (x, i) { if (x.r) blocks.push(R.block(i + 1, x.f.name || "picture", x.r)); });
        text.value = (base + (blocks.length ? "\n\n" + blocks.join("\n\n") : "")).slice(0, 8000);
        var nf = files.filter(function (x) { return x.r && !x.r.found; }).length;
        status.textContent = res.failed ? "Read " + res.got + " of " + files.length + ", then it stopped: " + (res.failed.message || "something went wrong.") + (typeof res.left === "number" ? " Reads left today: " + res.left + "." : "")
          : "Read " + res.got + " picture" + (res.got === 1 ? "" : "s") + ". What they say about your family is now in your story below; what the picture is, and where to look, is in the card under it." + (nf ? " " + nf + " had nobody with a matching surname on it." : "") + (typeof res.left === "number" ? " Reads left today: " + res.left + "." : "");
        drawShots(); lastSig = ""; run(); setTimeout(drawCards, 1500);
      }).catch(function (e) { status.textContent = (e && e.message) || "The pictures could not be read."; }).then(function () { btn.disabled = false; });
    }
    $(".sd-read-btn").addEventListener("click", readPics);
    file.addEventListener("change", function () { addFiles(file.files); file.value = ""; });
    ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("hot"); }); });
    ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove("hot"); }); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); });
    text.addEventListener("paste", function (e) { var fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length) { e.preventDefault(); addFiles(fs); } });
    /* keep the story: the words (and the names of any photos) go to My research, where more can be added */
    $(".sd-save-btn").addEventListener("click", function () {
      var out = $(".sd-save-out"), t = text.value.trim();
      if (!t && !files.length) { out.textContent = "Tell the story first, then save it."; return; }
      (window.raStories ? Promise.resolve() : loadScript("stories.js")).then(function () { return files.length && !window.raStoryPics ? loadScript("story-pics.js") : null; }).then(function () {
        var ST = window.raStories, f = last && last.facts;
        var id = ST.create({ name: f && f.name ? f.name + "'s story" : "", text: t.slice(0, 5800) });
        if (!id) { out.textContent = "This browser would not keep it. Storage may be full or blocked."; return; }
        if (t.length > 5800) ST.addPiece(id, { kind: "story", label: "The family story (continued)", text: t.slice(5800, 11600) });
        /* each picture is a piece of its own, labelled with what it was read as, and its picture is kept in this browser beside it. Its words
           are already in the story piece above, so the piece itself holds none. */
        var kept = 0, lost = 0;
        var keeps = files.map(function (x) {
          var label = (x.r && x.r.label ? x.r.label + " (" + String(x.f.name || "").replace(/\.[a-z0-9]+$/i, "") + ")" : String(x.f.name || "Photo").replace(/\.[a-z0-9]+$/i, "")).slice(0, 80);
          var pid = ST.addPiece(id, { kind: x.r ? "document" : "photo", label: label, text: "" });
          return Promise.resolve(x.shot || window.raStoryPics.shrink(x.f)).then(function (shot) { return window.raStoryPics.put(id + "/" + pid, shot.blob); }).then(function () { kept++; }, function () { lost++; });
        });
        if (parsedNow && parsedNow.born != null) ST.setBorn(id, parsedNow.born);
        var pick = $(".sd-fa-line"); if (pick && pick.value && ST.setLine) ST.setLine(id, pick.value);
        try { localStorage.setItem("ra-story-current", id); } catch (e) { /* the page still opens it by address */ }
        Promise.all(keeps).then(function () {
          out.textContent = "Saved" + (kept ? " with " + kept + " picture" + (kept === 1 ? "" : "s") + ", kept in this browser only (the words travel with the story, the pictures do not)" : "") + (lost ? ". " + lost + " picture" + (lost === 1 ? " was" : "s were") + " not kept: this browser would not store them" : "") + ". ";
          var a = el("a", "See it in My research, and add more there"); a.href = BASE + "my-research/#story"; out.append(a, document.createTextNode("."));
        });
        $(".sd-save-btn").disabled = true; setTimeout(function () { $(".sd-save-btn").disabled = false; }, 4000);
      }).catch(function () { out.textContent = "Could not save here. Open My research and start the story there."; });
    });
    var announced = false;
    $(".sd-clear").addEventListener("click", function () {
      announced = false;
      files.forEach(function (x) { URL.revokeObjectURL(x.url); }); files = []; drawShots(); text.value = ""; chips.textContent = ""; ov = Object.create(null); parsedNow = null; lastSig = ""; shown = Object.create(null);
      J.clear(); showDock(false); dropKeyPlaces(); report.hidden = true; planBox.hidden = true; fam.hidden = true; addBar.hidden = true; status.textContent = ""; text.focus();
    });
    $(".sd-eg").addEventListener("click", function () { text.value = "My great-grandfather Ivan Kosina came from Gallignana to Hamilton around 1905. All I have is this photo."; run(); });
    window.addEventListener("beforeunload", function () { files.forEach(function (x) { URL.revokeObjectURL(x.url); }); });
    if (text.value) run();
    return {
      run: run,
      prime: function () { return LD.load().catch(function () { return null; }); },
      setText: function (t) { text.value = String(t || "").slice(0, 2000); if (!announced) { announced = true; try { document.dispatchEvent(new CustomEvent("ra-story-start")); } catch (e) { /* no document */ } } return run(); },
      addFiles: function (fl) { try { document.dispatchEvent(new CustomEvent("ra-story-start")); } catch (e) { /* no document */ } addFiles(fl); },
      clear: function () { $(".sd-clear").click(); },
      pictures: function () { return files; },
      /* the search box shows the pictures too (unified-search.js): it asks the drawer, which holds them, to enlarge or drop one */
      viewPicture: function (i) { var x = files[i]; if (!x) return; (window.raStoryPics ? Promise.resolve() : loadScript("story-pics.js")).then(function () { window.raStoryPics.view(x.url, "Picture " + (i + 1) + " you added"); }, function () { /* no viewer */ }); },
      removePicture: function (i) { var x = files[i]; if (!x) return; try { URL.revokeObjectURL(x.url); } catch (e) { /* gone already */ } files.splice(i, 1); drawShots(); lastSig = ""; run(); },
      state: function () { return { has: !!(parsedNow && ((parsedNow.route && parsedNow.route.length) || parsedNow.from || parsedNow.name || parsedNow.teller || tellable(parsedNow))), name: parsedNow && parsedNow.name || "", files: files.length }; }
    };
  }
})();
