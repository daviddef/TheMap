/* THE RESEARCH BRIEF ON /my-research/: the arithmetic is research-brief.js (tested in Node); this file only draws it, into #mr-brief, above the map and the
 * detailed lists. Seven short sections in the order a person asks: the story, how the families group, how it is going, the gaps, the overlaps, what
 * to do next, and then «the detail» (the map, the by-town list and the rest, which are the page's own).
 *
 * It reads the same families as the rest of the page (research-synopsis.js scopeOf: ticked in the header picker, else the one you mark under), so
 * ticking families narrows the story too. Everything is drawn with textContent: a family name and a place name are the reader's own words and are never
 * trusted as markup. Nothing here is sent anywhere.
 *
 * ONLY WHAT WAS RECORDED. «Searched» is not «found nothing», and no section calls a place or a book empty.
 */
(function () {
  "use strict";
  var P = window.raProgress, S = window.raSynopsis, T = window.raTodo, B = window.raBrief, host = document.getElementById("mr-brief");
  if (!P || !S || !T || !B || !host) return;
  var BASE = host.getAttribute("data-base") || "/", CC = {};
  try { CC = JSON.parse(document.getElementById("mr-cn").textContent) || {}; } catch (e) { /* names stay as codes */ }
  var FILES = {}, META = {}, asked = {}, ARCH = null, archAsked = false, PROV = null, provAsked = false, FAMS = null, famAsked = false, SKEY = "ra-synopsis-scope", MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function plural(n, one, many) { return n.toLocaleString("en-GB") + " " + (n === 1 ? one : (many || one + "s")); }
  function link(text, href, cls) { var a = el("a", cls || "", text); a.href = href; return a; }
  function btn(text, fn, cls) { var b = el("button", cls || "mrb-btn", text); b.type = "button"; b.addEventListener("click", fn); return b; }
  function readScope() { try { var s = JSON.parse(localStorage.getItem(SKEY) || "null"); if (s && typeof s === "object") return s; } catch (e) { /* none */ } var a = P.active(); return { all: false, slugs: a ? [a] : [] }; }
  function monthName(k) { var m = /^(\d{4})-(\d{2})/.exec(k); return m ? MONTH[+m[2] - 1].slice(0, 3) + " " + m[1] : k; }
  function dayName(k) { return B.longDate(k); }
  /* the first few names, then «and N more» */
  function chipsOf(names, n, cls) {
    var box = el("span", "mrb-chips " + (cls || ""));
    names.slice(0, n).forEach(function (x) { box.append(el("span", "mrb-chip", x)); });
    if (names.length > n) {
      /* «and N more» is a button: it shows the rest in place, and «show fewer» puts them back (David, 29 Dec 2026: «why when i click "2 more" it doesnt show them?») */
      var more = el("button", "mrb-more", "and " + (names.length - n).toLocaleString("en-GB") + " more"), rest = names.slice(n).map(function (x) { return el("span", "mrb-chip", x); }), open = false;
      more.type = "button"; more.setAttribute("aria-expanded", "false");
      more.addEventListener("click", function () {
        open = !open; more.setAttribute("aria-expanded", String(open));
        if (open) { rest.forEach(function (c) { box.insertBefore(c, more); }); more.textContent = "show fewer"; } else { rest.forEach(function (c) { c.remove(); }); more.textContent = "and " + rest.length.toLocaleString("en-GB") + " more"; }
      });
      box.append(more);
    }
    return box;
  }

  /* ---- WHERE TO VISIT, ON A MAP (David, 29 Dec 2026: «can't you show the place map and the markers of the physical places to visit for each?»). One small map for a town, made when its card is first
     opened: the town in the middle, its churches and graveyards as markers (the same coordinates as the «map» links), each with its name and distance. Nothing is drawn that the list does not hold. ---- */
  function townMap(t, box) {
    if (typeof L === "undefined") { setTimeout(function () { if (box.isConnected) townMap(t, box); }, 400); return; }
    var pts = [], m = L.map(box, { scrollWheelZoom: false, zoomSnap: .25, attributionControl: true });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { attribution: "Esri, HERE, Garmin &middot; &copy; OpenStreetMap contributors", maxNativeZoom: 16, maxZoom: 18 }).addTo(m);
    function pin(y, x, color, label, r, fill) {
      if (typeof y !== "number" || typeof x !== "number") return;
      pts.push([y, x]);
      var c = L.circleMarker([y, x], { radius: r, color: "#ffffff", weight: 1.5, fillColor: color, fillOpacity: fill == null ? .95 : fill }).addTo(m);
      c.bindTooltip(label, { direction: "top", offset: [0, -4] });
    }
    pin(t.y, t.x, "#b8860b", t.name + " (the town)", 9, .9);
    t.churches.forEach(function (c) { pin(c.y, c.x, "#2a6f97", c.name + (c.km != null ? " \u00b7 " + c.km + " km" : ""), 7); });
    t.graveyards.forEach(function (g) { pin(g.y, g.x, "#6b6f76", g.name + (g.km != null ? " \u00b7 " + g.km + " km" : ""), 6); });
    if (pts.length > 1) m.fitBounds(L.latLngBounds(pts).pad(.2), { maxZoom: 15 }); else if (pts.length) m.setView(pts[0], 14); else m.setView([30, 10], 2);
    setTimeout(function () { m.invalidateSize(); }, 60);
    return m;
  }

  /* ---- the place files: names, countries and the books each holds. A few at a time; each answer redraws once the batch is in. ---- */
  /* «Senj (Senj)» is Senj; «Bribir (Skradin)» stays, or two different places called Bribir read as one */
  function shortName(n) {
    n = String(n || "").trim(); var m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(n);
    return m && m[1].toLowerCase() === m[2].trim().toLowerCase() ? m[1] : n;
  }
  function wantPlaces(pids) {
    var todo = pids.filter(function (p) { return p && !(p in FILES) && !asked[p]; });
    if (!todo.length) return;
    todo.forEach(function (p) { asked[p] = 1; });
    var i = 0, running = 0;
    function next() {
      while (running < 6 && i < todo.length) {
        (function (pid) {
          running++;
          fetch(BASE + "p/" + pid + ".json").then(function (r) { return r.json(); })
            .then(function (d) { FILES[pid] = d; META[pid] = { name: shortName(d.name) || pid, country: d.country, volumes: d.volumes, moreBooks: d.moreBooks, lat: d.lat, lon: d.lon, parishes: d.parishes, graves: d.graves }; })
            .catch(function () { FILES[pid] = { name: pid }; META[pid] = { name: pid }; })
            .then(function () { running--; if (i >= todo.length && !running) draw(); else next(); });
        })(todo[i++]);
      }
    }
    next();
  }
  function wantArchive() {
    if (archAsked) return; archAsked = true;
    fetch(BASE + "archive-errands.json").then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) { ARCH = d; draw(); }).catch(function () { ARCH = { archives: [] }; });
  }
  /* the Atlas's list of sources (3,000 of them) is fetched once, only to name the national archives and libraries of the countries the research is in */
  function wantProviders() {
    if (provAsked) return; provAsked = true;
    fetch(BASE + "providers.json").then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) { PROV = (d && d.providers) || []; draw(); }).catch(function () { PROV = []; draw(); });
  }
  /* the Atlas's catalogue of surname families (33 KB), fetched once: spellings of one family are counted together, so a spelling is not "little recorded" when its family has plenty */
  function wantFamilies() {
    if (famAsked) return; famAsked = true;
    fetch(BASE + "surname-families.json").then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) { FAMS = (d && d.rows) || []; draw(); }).catch(function () { FAMS = []; });
  }
  function archivesFor(slugs, lines) {
    var ids = {}; lines.forEach(function (l) { if (slugs.indexOf(l.slug) > -1) (l.archives || []).forEach(function (a) { ids[a.id] = 1; }); });
    return ((ARCH && ARCH.archives) || []).filter(function (a) { return ids[a.archive]; });
  }

  /* ---- small drawings ---- */
  function segBar(parts, label) {
    var total = parts.reduce(function (n, p) { return n + p.n; }, 0), bar = el("span", "mrb-seg"); bar.setAttribute("role", "img"); bar.setAttribute("aria-label", label);
    parts.forEach(function (p) { if (!p.n) return; var s = el("span", "mrb-seg-" + p.cls); s.style.flexGrow = String(p.n); s.title = p.n.toLocaleString("en-GB") + " " + p.say; bar.append(s); });
    if (!total) bar.classList.add("is-empty");
    return bar;
  }
  function legend(parts) {
    var ul = el("ul", "mrb-key");
    parts.forEach(function (p) { if (!p.n) return; var li = el("li"); li.append(el("i", "mrb-dot mrb-seg-" + p.cls), el("b", "", p.n.toLocaleString("en-GB")), " " + p.say); ul.append(li); });
    return ul;
  }
  function section(id, title, sub) {
    var s = el("section", "mrb-sec"); s.id = id; s.setAttribute("aria-labelledby", id + "-h");
    var h = el("h2", "mrb-h"); h.id = id + "-h"; h.append(title); if (sub) h.append(el("small", "", sub));
    s.append(h); return s;
  }
  function stat(n, label, note) { var li = el("li", "k-card mrb-stat"); li.append(el("b", "", n), el("span", "", label)); if (note) li.append(el("small", "", note)); return li; }

  /* ---- THE BREADTH MAP: every place the chosen families touch, one dot each, coloured by the best thing recorded there. Drawn with Leaflet in the same looks
     as the Atlas map (js/basemaps.js), so the look a reader picked on the home map holds here. Far out, dots that would sit on one another gather into one
     disc with a count (research-map.js, the rules the older map uses); a press zooms in until they come apart. ---- */
  var MAP = null, MLAYER = null, MDATA = [], RANKS = { exhausted: 6, found: 5, searched: 4, written: 3, blocked: 2, planned: 1, "": 0 };
  function stateClass(st) { return st === "found" || st === "exhausted" ? "found" : st === "searched" ? "searched" : st === "blocked" ? "blocked" : "other"; }
  function placeStates(syn, slugs) {
    return syn.places.map(function (p) {
      var best = "", fams = {};
      p.rows.forEach(function (r) {
        slugs.forEach(function (sl) { var x = r.lines && r.lines[sl]; if (x) { fams[sl] = 1; if ((RANKS[x.state || ""] || 0) > (RANKS[best] || 0)) best = x.state || ""; } });
      });
      var m = META[p.pid] || {};
      return { pid: p.pid, name: p.name, y: m.lat, x: m.lon, cls: stateClass(best), marks: p.rows.length, fams: Object.keys(fams).length, cc: m.country };
    });
  }
  var MOVES = null, MSLUGS = [];
  function paintMoves() {
    var RMV = window.raResearchMoves; if (!MAP || !RMV) return;
    if (MOVES) { MAP.removeLayer(MOVES); MOVES = null; }
    var hops = RMV.read(MSLUGS); if (hops.length && RMV.on()) MOVES = RMV.draw(L, MAP, hops);
  }
  function dropMap() { if (MAP) { try { MAP.remove(); } catch (e) { /* already gone */ } MAP = null; MLAYER = null; MOVES = null; } }
  function paintMap() {
    if (!MAP || !MLAYER) return;
    var RM = window.raResearchMap; MLAYER.clearLayers();
    var pts = MDATA.filter(function (p) { return typeof p.y === "number" && typeof p.x === "number"; }), z = MAP.getZoom();
    var groups = RM && z < RM.CLUSTER_TO ? RM.cluster(pts, function (p) { var q = MAP.project([p.y, p.x], z); return [q.x, q.y]; }, 26) : pts.map(function (p) { return { places: [p] }; });
    var top = groups.reduce(function (m, g) { return Math.max(m, g.places.length); }, 1);
    groups.forEach(function (g) {
      if (g.places.length === 1) {
        var p = g.places[0], r = Math.max(5, Math.min(13, 4 + Math.round(Math.sqrt(p.marks) * 1.6)));
        var c = L.circleMarker([p.y, p.x], { radius: r, color: "#ffffff", weight: 1.5, fillColor: "var(--mrb-" + p.cls + ")", fillOpacity: .9 });
        c.on("add", function () { var e = c.getElement && c.getElement(); if (e) e.style.fill = "var(--mrb-" + p.cls + ")"; });
        var pop = el("div", "mrb-pop"), a = link(p.name, BASE + "place/" + p.pid + "/"); pop.append(a, el("br"),
          document.createTextNode(plural(p.marks, "book, register or source") + " marked \u00b7 " + plural(p.fams, "family", "families")));
        c.bindPopup(pop); c.bindTooltip(p.name, { direction: "top" }); c.addTo(MLAYER);
      } else {
        var n = g.places.length, size = RM ? RM.radius(n, top) * 2 : 30, found = g.places.filter(function (q) { return q.cls === "found"; }).length;
        var at = MAP.unproject([g.x, g.y], z), disc = L.marker(at, { icon: L.divIcon({ className: "mrb-disc" + (found ? " mrb-disc-found" : ""), html: "<span>" + n + "</span>", iconSize: [size, size] }) });
        var say = plural(n, "place") + (found ? ", found something at " + found : "");
        disc.bindTooltip(say, { sticky: true });
        disc.on("click", function () { var b = L.latLngBounds(g.places.map(function (q) { return [q.y, q.x]; })); MAP.fitBounds(b.pad(.4), { maxZoom: 9 }); });
        disc.addTo(MLAYER);
      }
    });
  }
  function drawMapNow(box) {
    if (typeof L === "undefined") { setTimeout(function () { if (box.isConnected) drawMapNow(box); }, 400); return; }
    dropMap();
    var RM = window.raResearchMap;
    MAP = L.map(box, { scrollWheelZoom: false, preferCanvas: false, zoomSnap: .25, worldCopyJump: false, maxBounds: [[-85.05, -180], [85.05, 180]], maxBoundsViscosity: 1 });
    var hold = function () { if (RM) MAP.setMinZoom(RM.minZoom(box.clientWidth, box.clientHeight)); }; hold(); MAP.on("resize", hold);
    MAP.createPane("baseLabels"); MAP.getPane("baseLabels").style.zIndex = 250; MAP.getPane("baseLabels").style.pointerEvents = "none";
    var light = [
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { attribution: "Esri, HERE, Garmin &middot; &copy; OpenStreetMap contributors", maxNativeZoom: 16, maxZoom: 18 }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { pane: "baseLabels", maxNativeZoom: 16, maxZoom: 18 })
    ];
    var terrain = L.tileLayer("https://tile.opentopomap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap contributors, SRTM \u00b7 OpenTopoMap (CC-BY-SA)", maxZoom: 17 });
    if (window.raBasemaps) window.raBasemaps.attach(L, MAP, { light: light, labelsPane: "baseLabels", followHome: true, terrain: terrain }); else light.forEach(function (l) { l.addTo(MAP); });
    MLAYER = L.layerGroup().addTo(MAP);
    var pts = MDATA.filter(function (p) { return typeof p.y === "number" && typeof p.x === "number"; }), ends = pts.map(function (p) { return [p.y, p.x]; });
    /* with movements on, the view takes in where the families came from and went to, not only the places worked */
    if (window.raResearchMoves && window.raResearchMoves.on()) window.raResearchMoves.read(MSLUGS).forEach(function (h) { ends.push([h.a.la, h.a.lo], [h.b.la, h.b.lo]); });
    if (ends.length) MAP.fitBounds(L.latLngBounds(ends).pad(.12), { maxZoom: 8 }); else MAP.setView([30, 10], 2);
    MAP.on("zoomend", paintMap); paintMap(); paintMoves();
    /* a map inside a page that scrolls must not trap the wheel: it zooms by the buttons and by a deliberate gesture, as the older map does */
    box.addEventListener("click", function () { MAP.scrollWheelZoom.enable(); }, { once: true });
  }

  function setScope(slugs) {
    var cur = { all: slugs.length === P.lines().length, slugs: slugs };
    try { localStorage.setItem(SKEY, JSON.stringify(cur)); } catch (e) { /* the choice lasts until the page closes */ }
    document.dispatchEvent(new CustomEvent("ra-scope-changed"));
  }

  function draw() {
    var lines = P.lines(); dropMap(); host.textContent = "";
    if (!lines.length) {
      var e = section("mrb-story", "Your research"); e.append(el("p", "mrb-lead", "No families yet. Add one from the Research menu in the header, then mark the books you look at on a place page, and this page will tell the story of them."));
      host.append(e); return;
    }
    var slugs = S.scopeOf(lines, P.active(), readScope()), marks = P.all();
    /* nothing chosen reads as everything, the way research-synopsis.js build does; the to-do arithmetic wants the names of the families, not an empty list */
    if (!slugs.length) slugs = lines.map(function (l) { return l.slug; });
    wantFamilies();
    var syn0 = S.build({ lines: lines, marks: marks, scope: slugs, places: META });
    var pids = syn0.places.map(function (p) { return p.pid; });
    Object.keys(marks).forEach(function (id) { var m = marks[id], x = /\/place\/([^/]+)/.exec((m && m.href) || ""); if (x) pids.push(x[1]); });
    wantPlaces(pids); wantArchive();
    var syn = S.build({ lines: lines, marks: marks, scope: slugs, places: META });
    var own = window.raErrands && window.raErrands.list ? window.raErrands.list() : [];
    var todo = T.build({ marks: marks, slugs: slugs, places: FILES, archives: archivesFor(slugs, lines), errands: own });
    var b = B.build({ lines: lines, marks: marks, syn: syn, todo: todo, places: META, slugs: slugs, families: FAMS }), n = b.numbers;

    /* the plan to take with you, kept in the jump bar so it stays in view: one printable sheet for each place with books to open (research-plan.js works it out, research-plan-view.js draws it) */
    var planBtn = btn("Print my plan", function () {
      if (!window.raPlanView) return;
      /* the place files may still be arriving: the plan waits for them, then works out its lists again from everything that came in */
      window.raPlanView.open({
        base: BASE, lines: lines, slugs: slugs, marks: marks, files: FILES, famRows: FAMS,
        pending: function () { return pids.filter(function (p) { return p && !(p in FILES); }).length; }, total: pids.length,
        fresh: function () {
          return { syn: S.build({ lines: lines, marks: marks, scope: slugs, places: META }), todo: T.build({ marks: marks, slugs: slugs, places: FILES, archives: archivesFor(slugs, lines), errands: own }) };
        }
      });
    }, "mrb-btn mrb-plan");

    /* ---- the jump bar ---- */
    var nav = el("nav", "mrb-nav"); nav.setAttribute("aria-label", "On this page");
    [["mrb-story", "The story"], ["mrb-map", "Map"], ["mrb-groups", "Families"], ["mrb-progress", "Progress"], ["mrb-gaps", "Gaps"], ["mrb-overlaps", "Overlaps"], ["mrb-next", "Next"], ["mrb-visit", "Visit"], ["mrb-sources", "Sources"], ["mrb-detail", "The detail"]].forEach(function (x) { nav.append(link(x[1], "#" + x[0], "mrb-jump")); });
    nav.append(planBtn);
    host.append(nav);

    /* ---- 1. the story and the numbers ---- */
    var st = section("mrb-story", "The story so far", b.numbers.families === 1 ? "one family" : "read from " + plural(b.numbers.families, "family", "families"));
    var box = el("div", "mrb-storybox"), txt = el("div", "mrb-text");
    b.story.forEach(function (t, i) { txt.append(el("p", i === 0 ? "mrb-lead" : "mrb-p", t)); });
    var rd = el("p", "mrb-reading");
    rd.append(slugs.length === lines.length ? "Reading all " + plural(lines.length, "family", "families") + "." : "Reading " + slugs.length.toLocaleString("en-GB") + " of " + plural(lines.length, "family", "families") + ".");
    rd.append(btn("Choose which families", function () { var d = document.querySelector(".mra-choose"); if (d) d.open = true; var t = document.getElementById("mr-all"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, "mrb-btn mrb-btn-quiet"));
    txt.append(rd);
    var nums = el("ul", "k-grid mrb-stats"); nums.setAttribute("aria-label", "The figures");
    nums.append(stat(n.families.toLocaleString("en-GB"), n.families === 1 ? "family" : "families"));
    nums.append(stat(n.places.toLocaleString("en-GB"), "places", plural(n.countries, "country", "countries")));
    nums.append(stat(n.marks.toLocaleString("en-GB"), "books, registers and sources", "with work recorded"));
    nums.append(stat(n.pages.toLocaleString("en-GB"), "pages read", "for a named family"));
    nums.append(stat(n.letters.toLocaleString("en-GB"), "letters", "with no reply yet"));
    box.append(txt, nums); st.append(box);
    if (b.countries.length) {
      var cw = el("p", "mrb-where"); cw.append(el("b", "", "Where in the world: "));
      b.countries.map(function (c) { return { name: CC[c.cc] || c.cc, n: c.places }; }).sort(function (x, y) { return x.name.localeCompare(y.name); })
        .forEach(function (c, i) { cw.append((i ? " \u00b7 " : ""), c.name + " ", el("small", "", "(" + plural(c.n, "place") + ")")); });
      st.append(cw);
    }
    host.append(st);

    /* ---- 1b. the breadth map ---- */
    MSLUGS = slugs;
    MDATA = placeStates(syn, slugs);
    var onMap = MDATA.filter(function (p) { return typeof p.y === "number" && typeof p.x === "number"; }).length;
    var mp = section("mrb-map", "The breadth of it", onMap ? plural(onMap, "place") + " on the map" : "the map fills in as the places load");
    var mbox = el("div", "mrb-map"); mbox.setAttribute("role", "region"); mbox.setAttribute("aria-label", "Map of every place the chosen families research");
    mp.append(mbox);
    var mk = el("ul", "mrb-key mrb-mapkey");
    [["found", "found something here"], ["searched", "searched, no find recorded"], ["blocked", "cannot get access"], ["other", "to do, written or noted"]].forEach(function (x) { var li = el("li"); li.append(el("i", "mrb-dot mrb-seg-" + x[0]), x[1]); mk.append(li); });
    var dk = el("li"); dk.append(el("i", "mrb-dot mrb-dot-disc"), "a disc is several places close together; press it to zoom in"); mk.append(dk);
    /* MOVEMENTS: an arrow for each move the kept stories make, with a switch (remembered). Only offered when a kept story under the chosen families has one. */
    var RMV = window.raResearchMoves, mvHops = RMV ? RMV.read(slugs) : [];
    var mvLi = el("li", "mrb-moves");
    if (RMV && mvHops.length) {
      var mvLab = el("label"), mvBox = el("input"); mvBox.type = "checkbox"; mvBox.checked = RMV.on();
      mvBox.addEventListener("change", function () { RMV.set(mvBox.checked); paintMoves(); });
      mvLab.append(mvBox, " ", el("b", "", "Show movements"), " \u2014 " + RMV.say(mvHops)); mvLi.append(mvLab); mk.append(mvLi);
    }
    mp.append(mk);
    if (MDATA.length > onMap) mp.append(el("p", "mrb-note", plural(MDATA.length - onMap, "place") + " " + (MDATA.length - onMap === 1 ? "has" : "have") + " no position on the map yet" + (Object.keys(FILES).length < pids.length ? " (some are still loading)" : "") + ". The bigger the dot, the more books, registers and sources marked there."));
    else mp.append(el("p", "mrb-note", "The bigger the dot, the more books, registers and sources marked there. Press a dot for the place and the families working it."));
    host.append(mp);
    drawMapNow(mbox);

    /* ---- 2. how the families group ---- */
    var gr = section("mrb-groups", "How the families group", "by the family archive each one came from");
    var grid = el("ul", "mrb-groups");
    b.groups.forEach(function (g) {
      if (g.id === "own" && !g.marks) return;   /* a family you started with nothing marked yet is not a group worth a card */
      var li = el("li", "k-card mrb-group"), h = el("h3");
      if (g.url) { var a = link(g.name + " \u2197", g.url); a.target = "_blank"; a.rel = "noopener"; h.append(a); } else h.append(g.name);
      li.append(h, el("p", "mrb-sub", plural(g.families.length, "family", "families") + " \u00b7 " + plural(g.marks, "mark")));
      var parts = [{ n: g.found, cls: "found", say: "found something" }, { n: g.searched, cls: "searched", say: "searched, no find recorded" }, { n: g.blocked, cls: "blocked", say: "cannot get access" }, { n: g.other, cls: "other", say: "to do, written or noted" }];
      li.append(segBar(parts, g.name + ": " + g.found + " found something, " + g.searched + " searched, " + g.blocked + " cannot get access"), legend(parts));
      li.append(chipsOf(g.families, 6));
      if (g.places.length) { var pw = el("p", "mrb-places"); pw.append(el("b", "", "Places: "), g.places.slice(0, 4).join(", ") + (g.places.length > 4 ? " and " + (g.places.length - 4) + " more" : "")); li.append(pw); }
      if (b.groups.length > 1 && g.slugs.length) li.append(btn("Read just these " + plural(g.slugs.length, "family", "families"), function () { setScope(g.slugs); }, "mrb-btn mrb-btn-quiet"));
      grid.append(li);
    });
    gr.append(grid);
    if (b.groups.length > 1) gr.append(el("p", "mrb-note", "A family that came from two archives is counted in both. The families this page reads are chosen in the Research menu in the header; the buttons above choose a whole archive at once."));
    host.append(gr);

    /* ---- 3. how it is going ---- */
    var pg = section("mrb-progress", "How it is going", b.progress.from ? "since " + dayName(b.progress.from) : "");
    var oparts = b.progress.outcome.map(function (o) { return { n: o.n, cls: o.state === "exhausted" ? "found" : o.state === "found" ? "found" : o.state === "searched" ? "searched" : o.state === "blocked" ? "blocked" : "other", say: o.label }; });
    var merged = []; oparts.forEach(function (p) { var l = merged[merged.length - 1]; if (l && l.cls === p.cls && p.cls === "found") { l.n += p.n; } else merged.push(p); });
    pg.append(segBar(merged, "What each mark came to"), legend(b.progress.outcome.map(function (o) { return { n: o.n, cls: o.state === "exhausted" || o.state === "found" ? "found" : o.state === "searched" ? "searched" : o.state === "blocked" ? "blocked" : "other", say: o.label }; })));
    var pgrid = el("div", "mrb-pgrid"); pg.append(pgrid);
    if (b.progress.months.length) {
      var top = Math.max.apply(null, b.progress.months.map(function (m) { return m.n; })), mo = el("ol", "mrb-months"); mo.setAttribute("aria-label", "Marks recorded in each month");
      b.progress.months.forEach(function (m) { var li = el("li"), bar = el("span", "mrb-mbar"); bar.style.height = Math.max(6, Math.round(m.n / top * 100)) + "%"; li.append(el("b", "", m.n.toLocaleString("en-GB")), bar, el("span", "", monthName(m.month))); mo.append(li); });
      var mb = el("div", "mrb-monthbox"); mb.append(el("p", "mrb-sub", "Marks recorded each month"), mo); pgrid.append(mb);
    }
    if (b.progress.latest.length) {
      var lt = el("div", "mrb-latest"); lt.append(el("p", "mrb-sub", "The latest finds"));
      var ul = el("ul", "mrb-list");
      b.progress.latest.forEach(function (x) {
        var li = el("li"), tt = x.title.length > 90 ? x.title.slice(0, 88) + "\u2026" : x.title; li.append(x.href && /^(\/|https?:)/.test(x.href) ? link(tt, x.href) : el("span", "", tt));
        li.append(" ", el("small", "", [x.where, x.families.slice(0, 2).join(", ") + (x.families.length > 2 ? " +" + (x.families.length - 2) : ""), dayName(x.since)].filter(Boolean).join(" \u00b7 ")));
        ul.append(li);
      });
      lt.append(ul); pgrid.append(lt);
    }
    host.append(pg);

    /* ---- 4. the gaps ---- */
    var gp = section("mrb-gaps", "Where the gaps are", "what has no find recorded, and what is still unopened");
    var gg = el("div", "mrb-cards");
    function card(title, count, say, items, act) {
      var c = el("div", "k-card mrb-card"); c.append(el("b", "mrb-n", count.toLocaleString("en-GB")), el("h3", "", title), el("p", "mrb-sub", say));
      if (items && items.length) c.append(chipsOf(items, 6));
      if (act) c.append(act);
      return c;
    }
    var G = b.gaps;
    gg.append(card("Places searched, no find recorded", G.quiet.length, "A search is recorded and nothing found yet. A name written another way, or the next parish along, is the usual reason.", G.quiet.map(function (q) { return q.name; }), link("Look up other spellings", BASE + "your-name/", "mrb-btn mrb-btn-quiet")));
    gg.append(card("Books not yet marked", G.unmarkedBooks, "Books the Atlas lists in the " + plural(G.unmarked.length, "town") + " where something was found, with no mark from these families.", G.unmarked.map(function (u) { return u.town; }), btn("See them, nearest years first", function () { document.dispatchEvent(new CustomEvent("ra-show-todo", { detail: { section: "near" } })); }, "mrb-btn mrb-btn-quiet")));
    gg.append(card("Sources that cannot be reached", G.blocked.length, "Marked «cannot get access»: a sign-in, a fee or a restriction. Another route, or a letter, may open them.", G.blocked.map(function (r) { return r.title; }), null));
    gg.append(card("Families with little recorded", G.thin.length, "Three marks or fewer. These are the families with the most still to find out.", G.thin.map(function (f) { return f.name; }), null));
    gp.append(gg);
    gp.append(el("p", "mrb-note", "Only what was recorded is counted. A family with nothing at a place has not been recorded there, which is not the same as having been looked and found nothing."));
    host.append(gp);

    /* ---- 5. the overlaps ---- */
    var ov = section("mrb-overlaps", "Where the families overlap", "the same place or the same book, worked by more than one family");
    if (!b.overlaps.placeCount) ov.append(el("p", "mrb-p", b.numbers.families < 2 ? "Choose two or more families to see where they meet." : "No place is worked by more than one of these families yet."));
    else {
      ov.append(el("p", "mrb-p", plural(b.overlaps.placeCount, "place") + " " + (b.overlaps.placeCount === 1 ? "is" : "are") + " worked by two or more families. A book marked by several of them need only be read once."));
      var pl = el("ul", "mrb-pills");
      b.overlaps.places.forEach(function (p) { var li = el("li"), a = link(p.name, BASE + "place/" + p.pid + "/", "mrb-pill"); a.title = p.families.join(", "); a.append(" ", el("small", "", String(p.families.length))); li.append(a); pl.append(li); });
      ov.append(pl, el("p", "mrb-note", "The number is how many families work the place; hover or press and hold for their names."));
      if (b.overlaps.books.length) {
        var d = el("details", "mrb-fold"); d.append(el("summary", "", plural(b.overlaps.bookCount, "book") + " touched by more than one family"));
        var bl = el("ul", "mrb-list"); b.overlaps.books.forEach(function (x) { var li = el("li"); li.append(x.href && /^(\/|https?:)/.test(x.href) ? link(x.title, x.href) : el("span", "", x.title)); li.append(" ", el("small", "", x.town + " \u00b7 " + x.families.join(", "))); bl.append(li); });
        d.append(bl); ov.append(d);
      }
      ov.append(btn("Open every shared place, with the books", function () { var f = document.getElementById("mr-overlaps-fold"); if (f) { f.open = true; f.scrollIntoView({ behavior: "smooth", block: "start" }); } }, "mrb-btn mrb-btn-quiet"));
    }
    host.append(ov);

    /* ---- 6. what to do next ---- */
    var nx = section("mrb-next", "Where to focus next", "ranked, from what is recorded");
    if (!b.next.length) nx.append(el("p", "mrb-p", "Nothing is waiting: no to-do marks, unsent letters, unreached sources or unopened books in towns with a find. Mark more books on a place page and this list will fill."));
    else {
      var ol = el("ol", "mrb-next");
      b.next.slice(0, 5).forEach(function (x) {
        var li = el("li", "k-card"), h = el("h3"); h.append(x.title); li.append(h, el("p", "mrb-why", x.why));
        if (x.examples.length) { var ex = el("ul", "mrb-ex"); x.examples.forEach(function (t) { ex.append(el("li", "", t)); }); li.append(ex); }
        if (x.go === "todo") li.append(btn("Open this in my list", function () { document.dispatchEvent(new CustomEvent("ra-show-todo")); }, "mrb-btn"));
        else if (x.go === "errands") li.append(btn("Go to the letters", function () {
          /* the letters drafted by the family archives sit in their own folded list, not in the box of your own errands; open that one when it is there */
          var a = document.getElementById("mr-archive-errands"), own = document.getElementById("mr-errands"), t = a && !a.hidden ? a : own;
          if (a && !a.hidden) a.querySelectorAll("details").forEach(function (d) { d.open = true; });
          if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
        }, "mrb-btn"));
        else if (x.go === "names") li.append(link("Look up other spellings", BASE + x.href, "mrb-btn"));
        ol.append(li);
      });
      nx.append(ol);
    }
    host.append(nx);

    /* ---- 7. where to visit ---- */
    var V = B.visit({ places: MDATA.map(function (p) { var m = META[p.pid] || {}; return { pid: p.pid, name: p.name, cc: p.cc, y: m.lat, x: m.lon, found: p.cls === "found", parishes: m.parishes, graves: m.graves }; }) });
    var loadingPlaces = Object.keys(FILES).length < pids.length;
    var vs = section("mrb-visit", "Where to visit", V.towns.length ? plural(V.towns.length, "town") + " with churches or graveyards listed" : "churches and graveyards near each town");
    if (!V.towns.length) vs.append(el("p", "mrb-p", loadingPlaces ? "Looking up the churches and graveyards near your towns\u2026" : "None of these places has a church or graveyard listed yet."));
    else {
      vs.append(el("p", "mrb-p", plural(V.churches, "church", "churches") + " and " + plural(V.graveyards, "graveyard") + " near the towns you research, nearest first. Towns where you found something come first; each group is in name order."));
      var tools = el("div", "mrb-tools"), fi = el("input", "mrb-find"); fi.type = "search"; fi.placeholder = "Find a town"; fi.setAttribute("aria-label", "Find a town in this list");
      tools.append(fi); vs.append(tools);
      var tl = el("ul", "mrb-towns"), shown = 8, all = V.found.concat(V.others), items = [];
      function plist(title, xs, total, kind) {
        var c = el("div", "mrb-tcol"); c.append(el("h4", "", title));
        if (!xs.length) { c.append(el("p", "mrb-note", "none listed")); return c; }
        var u = el("ul", "mrb-tl");
        xs.forEach(function (x) {
          var li = el("li"), nm = kind === "church" && x.wikidata ? link(x.name, x.wikidata) : (kind === "grave" && x.osm ? link(x.name, x.osm) : el("span", "", x.name));
          if (nm.tagName === "A") { nm.target = "_blank"; nm.rel = "noopener"; }
          li.append(nm); if (x.km != null) li.append(" ", el("small", "", x.km + " km")); if (x.map) { var m = link("map", x.map, "mrb-maplink"); m.target = "_blank"; m.rel = "noopener"; li.append(" ", m); }
          u.append(li);
        });
        c.append(u); if (total > xs.length) c.append(el("p", "mrb-note", "and " + (total - xs.length) + " more on the town's page")); return c;
      }
      all.forEach(function (t) {
        var li = el("li"), d = el("details", "mrb-town"), sm = el("summary");
        sm.append(el("b", "", t.name), el("span", "mrb-tc", plural(t.nChurches, "church", "churches") + ", " + plural(t.nGraveyards, "graveyard")));
        if (t.found) sm.append(el("span", "mrb-tag", "found something"));
        var body = el("div", "mrb-tbody"), tm = el("div", "mrb-tmap"), lg = el("p", "mrb-tleg"); tm.setAttribute("role", "img"); tm.setAttribute("aria-label", "Map of " + t.name + " with its churches and graveyards");
        lg.append(el("span", "mrb-dot mrb-dot-town"), " the town ", el("span", "mrb-dot mrb-dot-church"), " churches ", el("span", "mrb-dot mrb-dot-grave"), " graveyards");
        body.append(tm, lg, plist("Churches", t.churches, t.nChurches, "church"), plist("Graveyards", t.graveyards, t.nGraveyards, "grave"));
        var mapped = false; d.addEventListener("toggle", function () { if (d.open && !mapped) { mapped = true; townMap(t, tm); } });
        var all2 = link("Open " + t.name + " for its books and the villages within a day's walk", BASE + "place/" + t.pid + "/", "mrb-tall"); body.append(all2);
        d.append(sm, body); li.append(d); li.dataset.name = t.name.toLowerCase(); tl.append(li); items.push(li);
      });
      var more = btn("Show all " + all.length.toLocaleString("en-GB") + " towns", function () { shown = shown >= all.length ? 8 : all.length; apply(); }, "mrb-btn mrb-btn-quiet");
      function apply() {
        var q = fi.value.trim().toLowerCase(), n = 0;
        items.forEach(function (li) { var hit = !q || li.dataset.name.indexOf(q) > -1; var show = hit && (q || n < shown); if (hit) n++; li.hidden = !show; });
        more.hidden = !!q || all.length <= 8; more.textContent = shown >= all.length ? "Show fewer" : "Show all " + all.length.toLocaleString("en-GB") + " towns";
      }
      fi.addEventListener("input", apply); apply();
      vs.append(tl, more, el("p", "mrb-note", "From Wikidata and OpenStreetMap, measured from the middle of the town, and not checked on the ground. A church standing today may not be the parish of the year in a register, and many graveyards have no name listed. Look the place up before you travel."));
    }
    host.append(vs);

    /* ---- 8. sources by country ---- */
    var CS = B.sourcesByCountry({ places: MDATA.map(function (p) { return { pid: p.pid, cc: p.cc, marks: p.marks }; }), providers: PROV || [], marks: marks, slugs: slugs });
    CS.forEach(function (c) { c.name = CC[c.cc] || c.cc; }); CS.sort(function (a, b) { return a.name.localeCompare(b.name); });
    var ss = section("mrb-sources", "Sources by country", "national archives and libraries, and what you have marked at each");
    if (!PROV) { wantProviders(); ss.append(el("p", "mrb-p", "Loading the list of sources\u2026")); }
    else if (!CS.length) ss.append(el("p", "mrb-p", "The countries appear once the places have loaded."));
    else {
      var cg = el("div", "mrb-cards mrb-countries");
      CS.forEach(function (c) {
        var cd = el("div", "k-card mrb-card mrb-country"); cd.append(el("h3", "", c.name), el("p", "mrb-sub", plural(c.places, "place") + " \u00b7 " + plural(c.marks, "mark") + " \u00b7 " + c.marked + " of " + plural(c.national.length, "national source") + " marked"));
        if (c.national.length) {
          var u = el("ul", "mrb-srcs");
          c.national.forEach(function (x, i) {
            var li = el("li"); if (i >= 6) li.className = "mrb-extra";
            li.append(/^https?:/.test(x.url) ? (function () { var a = link(x.name, x.url); a.target = "_blank"; a.rel = "noopener"; return a; })() : el("span", "", x.name));
            li.append(" ", el("span", "mrb-st mrb-st-" + (x.state ? stateClass(x.state) : "none"), x.state ? B.LABEL[x.state] || x.state : "not yet marked")); u.append(li);
          });
          cd.append(u);
          if (c.national.length > 6) { var tg = btn("Show all " + c.national.length, function () { u.classList.toggle("is-all"); tg.textContent = u.classList.contains("is-all") ? "Show fewer" : "Show all " + c.national.length; }, "mrb-btn mrb-btn-quiet"); cd.append(tg); }
        } else cd.append(el("p", "mrb-note", "No national archive or library is listed for this country yet."));
        if (c.regional) cd.append(el("p", "mrb-note", plural(c.regional, "regional archive") + " are also listed."));
        cd.append(link("All sources for " + c.name, BASE + "country/" + c.cc.toLowerCase() + "/sources/", "mrb-btn mrb-btn-quiet"));
        cg.append(cd);
      });
      ss.append(cg, el("p", "mrb-note", "\u201cNot yet marked\u201d means you have no mark at that source, which is not the same as having looked there."));
    }
    host.append(ss);

    var dt = section("mrb-detail", "The detail", "the map, every shared place, the list by town and by what to do, your stories and letters");
    host.append(dt);
  }

  function again() { if (host && !host.closest("[hidden]")) draw(); }
  document.addEventListener("ra-progress-changed", again);
  document.addEventListener("ra-scope-changed", again);
  window.addEventListener("storage", again);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(draw, 0); }); else setTimeout(draw, 0);
})();
