/* THE PRINTABLE RESEARCH PLAN, drawn. research-plan.js works out what it says (tested in Node); this file only draws it: a column of A4 sheets over the page,
 * one cover, one «before you go», one sheet for each place with books to open, and a page of notes. Press Print and only the sheets print.
 *
 * Everything is drawn with textContent or a DOM property: a family name, a place name and an office are text from the Atlas and from the reader, never
 * markup. The ticks and the appointment boxes are kept in this browser (localStorage) and sent nowhere. The big files (the rulers by year, the flags,
 * the surname families, the contact squares) are fetched only when the plan is opened, so a page that never opens it pays nothing for it. */
(function () {
  "use strict";
  var K = "ra-plan-ticks", state = {}, root = null, base = "/", cache = {};

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function svg(tag, attrs) { var e = document.createElementNS("http://www.w3.org/2000/svg", tag); Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function plural(n, one, many) { return n.toLocaleString("en-GB") + " " + (n === 1 ? one : (many || one + "s")); }
  function save() { try { localStorage.setItem(K, JSON.stringify(state)); } catch (e) { /* the ticks last until the page closes */ } }
  function tick(id) {
    var i = el("input", "rp-tick"); i.type = "checkbox"; i.setAttribute("aria-label", "done"); i.checked = !!state[id];
    i.addEventListener("change", function () { state[id] = i.checked; save(); progress(); }); i.setAttribute("data-t", "1"); return i;
  }
  function field(id, label, wide) {
    var i = el("input", "rp-fld"); i.type = "text"; i.placeholder = label; i.setAttribute("aria-label", label); i.value = state[id] || ""; if (wide) i.style.width = wide;
    i.addEventListener("input", function () { state[id] = i.value; save(); }); return i;
  }
  function task(id, children) { var li = el("li"); li.append(tick(id)); var d = el("div"); d.append.apply(d, children); li.append(d); return li; }
  function why(text) { return el("span", "rp-why", text); }
  function getJ(path) { return cache[path] || (cache[path] = fetch(base + path).then(function (r) { if (!r.ok) throw new Error(path + " " + r.status); return r.json(); })); }
  function needScript(src) {
    return new Promise(function (res) {
      if (document.querySelector('script[data-rp="' + src + '"]')) return res();
      var s = document.createElement("script"); s.src = base + src; s.setAttribute("data-rp", src); s.onload = res; s.onerror = res; document.head.append(s);
    });
  }
  function progress() {
    var all = root ? root.querySelectorAll("input[data-t]") : [], n = 0, i;
    for (i = 0; i < all.length; i++) if (all[i].checked) n++;
    var p = root && root.querySelector(".rp-prog"); if (p) p.textContent = n + " of " + all.length + " ticked";
  }
  function footer(text) { return el("footer", "rp-fn", text); }
  function sheet(id) { var s = el("section", "rp-sheet"); if (id) s.id = id; return s; }
  function head(num, title, sub, small) {
    var h = el("header", "rp-sh"), d = el("div"), t = el("h2", "", title);
    if (small) t.append(el("small", "", small));
    d.append(el("span", "rp-num", num), t); h.append(d, el("div", "rp-fam", sub)); return h;
  }

  /* THE MAP UNDER THE DOTS (David, 30 Dec 2026: «the map isn't showing on Print my plan»): the dots were drawn on a plain rectangle, so there was no land, no coast, no town.
     Now the cover map and each stop's small map sit on the same light-grey Esri street map the Atlas's own map uses, as ordinary picture tiles in the drawing, so they
     print. The tiles are fetched when the plan opens; if they cannot be (offline), the dots and the numbers are still there on the plain rectangle, as before. The
     projection is Web Mercator, the one the tiles are in. Returns P(lon, lat) -> [x, y] in the drawing and mPerPx(lat), for a scale bar. */
  var TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/", MAXZ_COVER = 10, MAXZ_STOP = 15;
  function unit(lon, lat) { var sn = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180); return [(lon + 180) / 360, 0.5 - Math.log((1 + sn) / (1 - sn)) / (4 * Math.PI)]; }
  function basemap(s, pts, w, h, pad, maxZ, labels) {
    var U = pts.map(function (p) { return unit(p[0], p[1]); }), xs = U.map(function (u) { return u[0]; }), ys = U.map(function (u) { return u[1]; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var kMax = 256 * Math.pow(2, maxZ), k = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-9), (h - 2 * pad) / Math.max(y1 - y0, 1e-9), kMax);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, z = Math.max(0, Math.min(maxZ, Math.ceil(Math.log(k / 256) / Math.LN2 - 1e-9))), n = Math.pow(2, z);
    function XY(u) { return [w / 2 + (u[0] - cx) * k, h / 2 + (u[1] - cy) * k]; }
    var tx0 = Math.max(0, Math.floor((cx - w / 2 / k) * n)), tx1 = Math.min(n - 1, Math.floor((cx + w / 2 / k) * n)), ty0 = Math.max(0, Math.floor((cy - h / 2 / k) * n)), ty1 = Math.min(n - 1, Math.floor((cy + h / 2 / k) * n));
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= 36) ["World_Light_Gray_Base"].concat(labels ? ["World_Light_Gray_Reference"] : []).forEach(function (layer) {
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
        var o = XY([tx / n, ty / n]), im = svg("image", { x: o[0].toFixed(1), y: o[1].toFixed(1), width: (k / n + 0.6).toFixed(1), height: (k / n + 0.6).toFixed(1), preserveAspectRatio: "none", "class": "rp-tile" });
        im.setAttribute("href", TILES + layer + "/MapServer/tile/" + z + "/" + ty + "/" + tx); s.append(im);
      }
    });
    var cr = svg("text", { x: w - 4, y: h - 4, "text-anchor": "end", "font-size": 7.5, fill: "#555", "class": "rp-credit" }); cr.textContent = "Map: Esri, HERE, Garmin, \u00a9 OpenStreetMap contributors"; s.append(cr);
    return { P: function (lon, lat) { return XY(unit(lon, lat)); }, mPerPx: function (lat) { return 40075016.686 * Math.cos(lat * Math.PI / 180) / k; } };
  }

  /* the route map on the cover: numbered dots (the names are in the list beneath), nudged apart so none hides another */
  function routeMap(stops, w, h) {
    var s = svg("svg", { viewBox: "0 0 " + w + " " + h, width: "100%", role: "img", "aria-label": "Where the stops are, numbered" }); s.setAttribute("class", "rp-map");
    s.append(svg("rect", { width: w, height: h, fill: "#f3f1ea" }));
    if (!stops.length) return s;
    var R = 11, B = basemap(s, stops.map(function (q) { return [q.lon, q.lat]; }), w, h, 38, MAXZ_COVER, true);
    var pos = stops.map(function (q) { var p = B.P(q.lon, q.lat); return { p: { q: q }, X: p[0], Y: p[1] }; });
    for (var it = 0; it < 40; it++) for (var i = 0; i < pos.length; i++) for (var j = i + 1; j < pos.length; j++) {
      var dx = pos[j].X - pos[i].X, dy = pos[j].Y - pos[i].Y, dd = Math.hypot(dx, dy) || 0.01;
      if (dd < R * 2.3) { var push = (R * 2.3 - dd) / 2, ux = dx / dd, uy = dy / dd; pos[i].X -= ux * push; pos[i].Y -= uy * push; pos[j].X += ux * push; pos[j].Y += uy * push; }
    }
    pos.forEach(function (o) {
      var g = svg("g", { "class": "rp-stop" }); g.setAttribute("data-pid", o.p.q.pid);
      var t = svg("title"); t.textContent = o.p.q.name; g.append(t, svg("circle", { cx: o.X.toFixed(1), cy: o.Y.toFixed(1), r: R, fill: "#b8860b", stroke: "#fff", "stroke-width": 2 }));
      var n = svg("text", { x: o.X.toFixed(1), y: (o.Y + 4).toFixed(1), "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#fff", "class": "rp-n" }); n.textContent = o.p.q.n; g.append(n);
      g.addEventListener("click", function () { var t2 = root.querySelector("#rp-stop-" + o.p.q.pid); if (t2) t2.scrollIntoView({ behavior: "smooth" }); });
      s.append(g);
    });
    return s;
  }

  /* a stop's own small map: the town, its churches, its graveyards, on the street map */
  function stopMap(stop) {
    var ch = (stop.nearbyChurches || []).filter(function (c) { return typeof c.y === "number" && typeof c.x === "number"; }), gr = (stop.nearbyGraves || []).filter(function (c) { return typeof c.y === "number" && typeof c.x === "number"; });
    var s = svg("svg", { viewBox: "0 0 300 150", role: "img", "aria-label": "Map of " + stop.name + " with its churches and graveyards" });
    s.setAttribute("class", "rp-map"); s.append(svg("rect", { width: 300, height: 150, fill: "#f3f1ea" }));
    var all = [[stop.lon, stop.lat]].concat(ch.map(function (c) { return [c.x, c.y]; }), gr.map(function (c) { return [c.x, c.y]; }));
    var B = basemap(s, all, 300, 150, 22, MAXZ_STOP, false);
    ch.forEach(function (c) { var p = B.P(c.x, c.y); s.append(svg("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 5, fill: "#2a6f97", stroke: "#fff", "stroke-width": 1.5 })); });
    gr.forEach(function (c) { var p = B.P(c.x, c.y); s.append(svg("rect", { x: (p[0] - 4.5).toFixed(1), y: (p[1] - 4.5).toFixed(1), width: 9, height: 9, fill: "#6b6f76", stroke: "#fff", "stroke-width": 1.5 })); });
    var t = B.P(stop.lon, stop.lat);
    s.append(svg("circle", { cx: t[0].toFixed(1), cy: t[1].toFixed(1), r: 7.5, fill: "#b8860b", stroke: "#fff", "stroke-width": 2 })); var tx = svg("text", { x: (t[0] + 11).toFixed(1), y: (t[1] + 4).toFixed(1), "font-size": 11, "font-weight": 700, fill: "#26231e", stroke: "#fff", "stroke-width": 3, "paint-order": "stroke" }); tx.textContent = stop.name; s.append(tx);
    var mpp = B.mPerPx(stop.lat), bar = 0.1, steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]; steps.forEach(function (b) { if (b * 1000 / mpp <= 80) bar = b; });
    var bp = bar * 1000 / mpp; s.append(svg("rect", { x: 8, y: 119, width: 74, height: 22, fill: "#fff", opacity: 0.8 }), svg("line", { x1: 12, y1: 136, x2: (12 + bp).toFixed(1), y2: 136, stroke: "#26231e", "stroke-width": 2 }));
    var sb = svg("text", { x: 12, y: 130, "font-size": 10, fill: "#26231e" }); sb.textContent = (bar < 1 ? Math.round(bar * 1000) + " m" : bar + " km"); s.append(sb);
    return s;
  }

  /* one contact: the ways to reach it, each said to come from the source that gave it. Only organisations; a missing value stays missing. */
  function contactBox(label, name, e, sources) {
    var b = el("div", "rp-box"), strong = el("b", "", label + ": " + name); b.append(strong);
    var dl = el("dl"), rows = [["Address", e.post], ["Telephone", e.tel], ["Email", e.email], ["Web", e.web]];
    function vals(list) { return [].concat(list == null ? [] : list).map(function (x) { return typeof x === "string" ? x : x.v; }).filter(Boolean); }
    rows.forEach(function (r) { var v = vals(r[1]).slice(0, r[0] === "Address" ? 1 : 2); if (v.length) { dl.append(el("dt", "", r[0]), el("dd", "", v.join(" or "))); } });
    var srcs = {}; ["post", "tel", "email", "web"].forEach(function (f) { [].concat(e[f] == null ? [] : e[f]).forEach(function (x) { if (x && x.src) srcs[x.src] = 1; }); if (e.src) srcs[e.src] = 1; });
    var credit = Object.keys(srcs).map(function (k) { return (sources && sources[k] && sources[k].title) || k; });
    if (!dl.children.length) b.append(why(" No contact details are held for it yet."));
    else { b.append(dl); if (credit.length) b.append(why("Source: " + credit.join(", "))); }
    return b;
  }
  function appt(id, who) {
    var b = el("div", "rp-box"), a = el("div", "rp-arow"), c = el("div", "rp-arow");
    b.append(el("b", "", who));
    [["ap1:" + id, " asked for"], ["ap2:" + id, " confirmed"]].forEach(function (x) { var l = el("label"); l.append(tick(x[0]), x[1]); a.append(l); });
    [["apd:" + id, "Date"], ["apt:" + id, "Time"], ["apr:" + id, "Reference"]].forEach(function (x) { var l = el("label"); l.append(x[1] + " ", field(x[0], x[1], x[1] === "Reference" ? "9em" : "6em")); c.append(l); });
    b.append(a, c); return b;
  }
  /* «Registers today»: the office the Atlas names, then the town hall and the one state archive that serve the place, as far as the contact squares know them */
  function fillReach(stop, band) {
    var C = window.RAContacts, c3 = el("div", "rp-c3"), c2 = el("div", "rp-c2");
    band.append(el("h3", "", "Registers today"), c3, c2);
    var held = stop.held;
    if (held) { var h = el("div", "rp-box"); h.append(el("b", "", held.office), el("br"), why("Keeps the state registers of births, marriages and deaths for this area.")); c3.append(h); }
    c2.append(appt(stop.pid, held ? held.office : "the register office"));
    if (!C || typeof stop.lat !== "number") { c2.append(el("div", "rp-box", "Ask whether visitors are seen without an appointment.")); return; }
    function strip(x) { return window.raPlan.fold(String(x).replace(/^(Grad|Op\u0107ina|Opcina)\s+/i, "")); }
    var want = stop.district ? strip(stop.district) : window.raPlan.fold(stop.name);
    Promise.all([C.covering(base, stop.lat, stop.lon).catch(function () { return { areas: [], sources: {} }; }), C.load(base, stop.lat, stop.lon, 25).catch(function () { return { list: [], sources: {} }; })]).then(function (r) {
      var hall = (r[0].areas || []).filter(function (a) { return a.kind === "town-hall" && window.raPlan.fold(a.name).indexOf(want) >= 0; })[0];
      if (hall) { var row = (hall.rows || []).filter(function (x) { return x.email || x.tel || x.post || (x.web || []).length; })[0] || (hall.rows || [])[0] || {}; c3.append(contactBox("Town hall", hall.name, row, r[0].sources)); }
      var prov = {}; stop.providers.forEach(function (p) { prov[p] = 1; });
      var arch = (r[1].list || []).filter(function (e) { return e.kind === "archive" && (e.ids || []).some(function (i) { return prov[String(i).replace(/^provider:/, "")]; }); });
      if (arch.length === 1) { c3.append(contactBox("State archive", arch[0].name, arch[0], r[1].sources)); c2.append(appt(stop.pid + ":arch", arch[0].name)); }
      else c2.append(el("div", "rp-box", "Ask whether visitors are seen without an appointment, and what proof of who you are they want."));
    }).catch(function () { c2.append(el("div", "rp-box", "The contact details could not be read. Ask whether visitors are seen without an appointment.")); });
  }

  function stopSheet(stop, total, famNames) {
    var s = sheet("rp-stop-" + stop.pid); s.setAttribute("data-pid", stop.pid); s.setAttribute("data-n0", stop.n); s.setAttribute("data-gap", stop.gap); s.setAttribute("data-lat", stop.lat); s.setAttribute("data-lon", stop.lon);
    var hd = el("header", "rp-sh"), d = el("div"), num = el("span", "rp-num"), h2 = el("h2", "", stop.name);
    num.append("Stop ", el("b", "rp-sn", String(stop.n)), " of " + total); if (stop.country) h2.append(el("small", "", stop.country)); d.append(num, h2);
    hd.append(d, el("div", "rp-fam", stop.found.length ? "Found something here: " + stop.found.join(", ") : "")); s.append(hd);
    var er = el("div", "rp-eras"); er.append(el("span", "rp-lab", "Who ruled it, over the years of these books"));
    stop.eras.rows.forEach(function (r) {
      var e = el("span", "rp-era"), im = el("img", "rp-flag"); im.alt = ""; if (r.img) im.src = base + "fl/" + r.img + ".svg"; else im.style.visibility = "hidden";
      var t = el("span"); t.append(el("b", "", r.polity || "Unnamed"), el("br"), why(r.from + "\u2013" + r.to)); e.append(im, t); er.append(e);
    });
    if (stop.eras.today) { var n = el("span", "rp-era"), ni = el("img", "rp-flag"); ni.alt = ""; ni.src = base + "fl/" + stop.eras.today + ".svg"; var nt = el("span"); nt.append(el("b", "", "Today"), el("br"), why("the flag now")); n.append(ni, nt); er.append(n); }
    s.append(er);
    var cols = el("div", "rp-cols"), L = el("div"), R = el("div");
    L.append(el("h3", "", "Open these books, in this order"));
    var ul = el("ul", "rp-tasks");
    stop.books.forEach(function (b) { var kids = [el("b", "", b.title), why(" " + b.from + "\u2013" + b.to + ". " + b.why + (b.also ? " " + b.also + "." : ""))]; ul.append(task("book:" + b.wp, kids)); });
    L.append(ul);
    if (stop.moreBooks) L.append(el("p", "rp-more", "and " + plural(stop.moreBooks, "more book") + ": they are on the place's page, recordatlas.org/place/" + stop.pid + "/"));
    L.append(el("h3", "", "Look for these spellings"));
    var sp = el("p"); sp.style.margin = "0"; (stop.spellings.length ? stop.spellings : famNames).forEach(function (x) { sp.append(el("span", "rp-form", x), " "); });
    sp.append(why(" Also godparents, witnesses and the mother's maiden name.")); L.append(sp);
    L.append(el("h3", "", "If nothing turns up"));
    L.append(el("p", "rp-why", stop.neighbours.length ? "Try the neighbouring parishes this research holds: " + stop.neighbours.map(function (x) { return x.name + " (" + x.km + " km)"; }).join(", ") + ". A neighbour's book is a lead, not a find."
      : "Try the neighbouring parishes: the place's page lists the ones near it."));
    R.append(stopMap(stop));
    var lg = el("p", "rp-leg"); lg.textContent = "Gold: the town. Blue: churches. Grey: graveyards."; R.append(lg);
    R.append(el("h3", "", "Visit"));
    var vu = el("ul", "rp-tasks");
    stop.churches.forEach(function (c) { vu.append(task("ch:" + stop.pid + ":" + c.name, [document.createTextNode(c.name + " "), why("church, " + c.km + " km")])); });
    stop.graves.forEach(function (g) { vu.append(task("gr:" + stop.pid + ":" + g.name, [document.createTextNode(g.name + " "), why("graveyard, " + g.km + " km")])); });
    if (!vu.children.length) vu.append(el("li", "", "No church or graveyard is mapped near it yet."));
    R.append(vu); cols.append(L, R); s.append(cols);
    var band = el("div", "rp-band"); s.append(band); fillReach(stop, band);
    s.append(el("footer", "rp-fn", "Found it? Write the reference here: ______________________________________"));
    return s;
  }

  function render(plan, today) {
    var wrap = el("div"), stops = plan.stops;
    var cover = sheet("rp-cover"); cover.append(el("h1", "", "Research plan"), el("p", "rp-lead", plural(plan.names.length, "family", "families") + " \u00b7 " + today + " \u00b7 kept in this browser, sent nowhere"));
    var chips = el("div", "rp-chips"); plan.names.forEach(function (n) { chips.append(el("span", "rp-chip", n)); }); cover.append(chips);
    var st = el("ul", "rp-stats");
    [[stops.length, "places with books to open"], [plan.totals.books, "books, in your order"], [plan.totals.send, "letters to send"], [plan.totals.wait, "letters to chase"]].forEach(function (x) {
      var li = el("li", "rp-stat"); li.append(el("b", "", x[0].toLocaleString("en-GB")), el("span", "", x[1])); st.append(li);
    });
    cover.append(st);
    var how = el("div", "rp-how"); [["1 Before you go.", " Send and chase the letters, and open the books you can read online."], ["2 The stops.", " One page for each place, nearest to your last find first. Tick as you go."], ["3 Back home.", " Mark what you found on the site, so the next plan is shorter."]]
      .forEach(function (x) { var d = el("div"); d.append(el("b", "", x[0]), x[1]); how.append(d); });
    cover.append(how, el("h3", "", "Where the stops are"), routeMap(stops, 640, 330));
    var rl = el("ol", "rp-rmlist"); rl.id = "rp-rmlist"; stops.forEach(function (q) { var li = el("li"); li.append(el("b", "", q.n + "."), " " + q.name); rl.append(li); }); cover.append(rl);
    if (plan.totals.big.length) cover.append(el("p", "rp-leg", "Large collections not listed as stops: " + plan.totals.big.map(function (b) { return b.town + " (" + b.count + " books)"; }).join(", ") + "."));
    cover.append(footer("Record Atlas \u00b7 recordatlas.org \u00b7 the sources, and the date each was last checked, are on each page of the site"));
    wrap.append(cover);

    var before = sheet("rp-before"); before.append(head("Part 1", "Before you go", "Do these at home, on paper or online."));
    before.append(el("h3", "", "Letters to send (" + plan.totals.send + " drafted: the first " + plan.letters.send.length + ")"));
    var lu = el("ul", "rp-tasks");
    plan.letters.send.forEach(function (l) { lu.append(task("send:" + l.inst, [el("b", "", l.inst), why(" " + (l.kinds && l.kinds.length ? "Ask for: " + l.kinds.join(", ") + "." : "Say what you hold and ask what they have.") + " The draft is on the site.")])); });
    before.append(lu); if (plan.letters.moreSend) before.append(el("p", "rp-more", "and " + plural(plan.letters.moreSend, "more drafted letter") + ": the full list is on the site."));
    before.append(el("h3", "", "Sources you could not reach (" + plan.letters.blocked.length + "): find another way in"));
    var bu = el("ul", "rp-tasks"); plan.letters.blocked.slice(0, 10).forEach(function (b) { bu.append(task("blk:" + b.id, [el("b", "", b.title || b.id), why(" A sign-in, a fee or a restriction stopped this. Try a letter, or a society that can look for you.")])); });
    before.append(bu);
    if (plan.letters.blocked.length > 10) before.append(el("p", "rp-more", "and " + (plan.letters.blocked.length - 10) + " more: they are on the site."));
    before.append(footer("Part 1 of 3")); wrap.append(before);
    if (plan.letters.wait.length) {
      var chase = sheet("rp-chase"); chase.append(head("Part 1, continued", "Letters to chase", "Sent, with no reply recorded."));
      var tb = el("table"), hr = el("tr"); ["", "Archive", "Sent", "Asked for"].forEach(function (x) { hr.append(el("th", "", x)); }); tb.append(hr);
      plan.letters.wait.slice(0, 22).forEach(function (w) { var r = el("tr"), c = el("td"); c.append(tick("wait:" + w.inst)); r.append(c, el("td", "", w.inst), el("td", "", w.sent || ""), el("td", "", (w.kinds || []).join(", "))); tb.append(r); });
      chase.append(tb);
      if (plan.letters.wait.length > 22) chase.append(el("p", "rp-more", "and " + (plan.letters.wait.length - 22) + " more: the full list is on the site."));
      chase.append(footer("Part 1 of 3")); wrap.append(chase);
    }

    var host = el("div"); host.id = "rp-stops"; stops.forEach(function (q) { host.append(stopSheet(q, stops.length, plan.names)); }); wrap.append(host);
    var notes = sheet("rp-notes"); notes.append(head("Part 3", "Notes", "Mark what you find on the site when you are home."), el("div", "rp-lines"), footer("Part 3 of 3")); wrap.append(notes);
    return wrap;
  }

  function order(by) {
    var host = root.querySelector("#rp-stops"), items = [].slice.call(host.children);
    if (by === "area") items.sort(function (p, q) { var gp = Math.round(+p.dataset.lon * 2), gq = Math.round(+q.dataset.lon * 2); return gp - gq || (+q.dataset.lat) - (+p.dataset.lat); });
    else items.sort(function (p, q) { return (+p.dataset.n0) - (+q.dataset.n0); });   /* the order the plan worked out */
    items.forEach(function (e, i) { host.append(e); e.querySelector(".rp-sn").textContent = i + 1; var m = root.querySelector('.rp-stop[data-pid="' + e.dataset.pid + '"] .rp-n'); if (m) m.textContent = i + 1; });
    root.querySelector(".rp-near").className = "rp-near" + (by === "area" ? "" : " on"); root.querySelector(".rp-area").className = "rp-area" + (by === "area" ? " on" : "");
  }
  function close() { if (root) { root.remove(); root = null; } document.body.classList.remove("ra-plan-open"); document.removeEventListener("keydown", onKey); }
  function onKey(e) { if (e.key === "Escape") close(); }

  /* the place files arrive a few at a time after the page opens; a plan built before they are in would have no stops. Wait for them (at most 90 s), saying how far it has got. */
  function waitForPlaces(ctx) {
    return new Promise(function (done) {
      var t0 = Date.now();
      (function poll() {
        var left = ctx.pending ? ctx.pending() : 0, w = root && root.querySelector(".rp-wait");
        if (!root || left <= 0 || Date.now() - t0 > 90000) return done();
        if (w) w.textContent = "Reading the places\u2026 " + (ctx.total - left) + " of " + ctx.total;
        setTimeout(poll, 300);
      })();
    });
  }

  function open(ctx) {
    close(); base = ctx.base || "/"; try { state = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) { state = {}; }
    root = el("div"); root.id = "ra-plan"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Printable research plan");
    var bar = el("div", "rp-bar"); bar.append(el("b", "", "Research plan"), el("span", "rp-prog"), el("span", "rp-sp"), el("span", "", "Order the stops:"));
    var n = el("button", "rp-near on", "Nearest first"), a = el("button", "rp-area", "By area"), p = el("button", "go", "Print"), c = el("button", "", "Close");
    [n, a, p, c].forEach(function (b) { b.type = "button"; }); n.onclick = function () { order("near"); }; a.onclick = function () { order("area"); }; p.onclick = function () { window.print(); }; c.onclick = close;
    bar.append(n, a, p, c); root.append(bar); root.append(el("p", "rp-wait", "Building your plan\u2026"));
    document.body.append(root); document.body.classList.add("ra-plan-open"); document.addEventListener("keydown", onKey);
    if (!document.querySelector('link[data-rp="css"]')) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "research-plan.css"; l.setAttribute("data-rp", "css"); document.head.append(l); }
    Promise.all([getJ("regions.json").catch(function () { return { regions: [] }; }), getJ("flag-map.json").catch(function () { return { f: {} }; }), ctx.famRows ? Promise.resolve({ rows: ctx.famRows }) : getJ("surname-families.json").catch(function () { return { rows: [] }; }), needScript("js/contacts-near.js")])
      .then(function (r) { return waitForPlaces(ctx).then(function () { return r; }); })
      .then(function (r) {
        if (!root) return;
        var fresh = ctx.fresh ? ctx.fresh() : { todo: ctx.todo, syn: ctx.syn };
        var plan = window.raPlan.build({ todo: fresh.todo, syn: fresh.syn, lines: ctx.lines, slugs: ctx.slugs, files: ctx.files, regions: r[0].regions || [], flagMap: r[1], famRows: r[2].rows || [] });
        plan.letters.blocked = plan.letters.blocked.map(function (b) { var m = ctx.marks && ctx.marks[b.id]; return { id: b.id, title: (m && m.t) || b.id }; });
        var w = root.querySelector(".rp-wait"); if (w) w.remove();
        root.append(render(plan, new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))); progress();
      });
  }
  /* THE SAME SHEETS FOR THE STORY PAGE (story-plan-view.js): its own title, its own sheets, the same bar, ticks, maps and print rules. */
  function shell(title, b) {
    close(); base = b || "/"; try { state = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) { state = {}; }
    root = el("div"); root.id = "ra-plan"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Printable research plan");
    var bar = el("div", "rp-bar"), p = el("button", "go", "Print"), c = el("button", "", "Close");
    [p, c].forEach(function (x) { x.type = "button"; }); p.onclick = function () { window.print(); }; c.onclick = close;
    bar.append(el("b", "", title), el("span", "rp-prog"), el("span", "rp-sp"), p, c); root.append(bar);
    document.body.append(root); document.body.classList.add("ra-plan-open"); document.addEventListener("keydown", onKey);
    if (!document.querySelector('link[data-rp="css"]')) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "research-plan.css"; l.setAttribute("data-rp", "css"); document.head.append(l); }
    return root;
  }
  var kit = { shell: shell, el: el, svg: svg, plural: plural, tick: tick, field: field, task: task, why: why, footer: footer, sheet: sheet, head: head, routeMap: routeMap, stopMap: stopMap, needScript: needScript, getJ: getJ, progress: progress, close: close };
  window.raPlanView = { open: open, close: close, kit: kit };
})();
