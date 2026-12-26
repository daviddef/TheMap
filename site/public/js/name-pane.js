/* THE RIGHT-HAND PANE FOR A NAME (David, 26 Dec 2026: «When i search for a name, the right size overlay doesnt show. Shouldn't it show the same as for a place or a
   story, similar grouping options, etc?», and «if i searched for Farley it would take me to the most likely places to start online research»).

   A search for a surname draws the left panel (the sentence, the country chips, three steps) and nothing on the right. This puts the same three things the story's
   Key places pane has on the right: a CARD PER COUNTRY, strongest first (where the name was, and the dates the records give it there; the first three steps to take,
   each a link; the places in that country with the most catalogued books, which you click to see on the map), an icon switch that groups them BY COUNTRY or BY KIND OF
   SOURCE (search by name, books held, then the next source), and a fold for each card and for all of them.

   Everything it shows is worked out by the map's own name code (nameRank, nameLine, nameSteps, booksFor) and handed in; this file only draws it. DOM is built with
   textContent only, no markup strings. It uses the story pane's styles (.ra-pc, .ra-pc-h, .ra-pp, .ra-pc-tog ...), so a card here looks like a card there. */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, text, cls) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function svg(paths, w) {
    var s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("width", String(w || 15)); s.setAttribute("height", String(w || 15)); s.setAttribute("aria-hidden", "true");
    paths.forEach(function (d) { var p = document.createElementNS(NS, d.charAt(0) === "c" ? "circle" : "path"); if (d.charAt(0) === "c") { var q = d.slice(1).split(","); p.setAttribute("cx", q[0]); p.setAttribute("cy", q[1]); p.setAttribute("r", q[2]); } else p.setAttribute("d", d); p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor"); p.setAttribute("stroke-width", "1.5"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); s.append(p); });
    return s;
  }
  var ICON = {
    country: function () { return svg(["c8,8,5.8", "M2.2 8h11.6", "M8 2.2c2.2 1.9 2.2 9.7 0 11.6M8 2.2c-2.2 1.9-2.2 9.7 0 11.6"], 16); },
    source: function () { return svg(["M3 4.2h10", "M3 8h10", "M3 11.8h6.5"], 16); },
    fold: function () { return svg(["M4 3.5l4 3.5 4-3.5", "M4 12.5L8 9l4 3.5"], 16); },
    unfold: function () { return svg(["M4 7l4-3.5L12 7", "M4 9l4 3.5L12 9"], 16); },
    chev: function () { var s = svg(["M4 6l4 4 4-4"], 14); s.setAttribute("class", "ra-pc-chev"); return s; }
  };
  var state = { mode: "country", collapsedAll: false, data: null, ul: null, allBtn: null, tog: null, tok: 0 };

  function foldable(head, li) {
    head.setAttribute("role", "button"); head.tabIndex = 0; head.setAttribute("aria-expanded", "true"); head.title = state.data.L.fold;
    head.append(ICON.chev());
    function flip() { var shut = li.classList.toggle("ra-collapsed"); head.setAttribute("aria-expanded", String(!shut)); sync(); }
    head.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) return; flip(); });
    head.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === head) { e.preventDefault(); flip(); } });
  }
  function row(label, node, cls) { var r = el("div", null, "ra-pc-r" + (cls ? " " + cls : "")); r.append(el("span", label, "ra-pc-k")); var v = el("div", null, "ra-pc-v"); v.append(node); r.append(v); return r; }
  function link(text, href, why, ext) {
    var a = el("a", null, "ra-pc-pin"); a.href = href; a.target = "_blank"; a.rel = "noopener"; a.title = (why ? why + " " : "") + (ext ? "" : "");
    a.append(el("span", text + (ext ? " \u2197" : ""), "ra-pc-pn")); return a;
  }
  function pin(b, label) {
    var w = el("div", null, "ra-np-book"), p = el("button", null, "ra-pc-pin"); p.type = "button";
    p.title = b.n + " \u00b7 " + b.v.toLocaleString() + " " + (b.v === 1 ? state.data.L.book : state.data.L.books) + ". " + state.data.L.onMap;
    p.append(el("span", b.n, "ra-pc-pn"), el("span", b.v.toLocaleString() + " " + (b.v === 1 ? state.data.L.book : state.data.L.books), "ra-pc-pk"));
    p.addEventListener("click", function () { if (state.data.onBook) state.data.onBook(b); });
    w.append(p);
    var pg = el("a", "\u2197", "ra-np-pg"); pg.href = b.href; pg.target = "_blank"; pg.rel = "noopener"; pg.title = state.data.L.page + " " + b.n; pg.setAttribute("aria-label", pg.title); w.append(pg);
    return w;
  }

  function countryCard(c, i) {
    var L = state.data.L, li = el("li", null, "ra-pc"), head = el("div", null, "ra-pc-h"), ttl = el("div", null, "ra-pc-t");
    head.append(el("span", String(i + 1), "ra-ck-i"));
    var a = el("a", c.country); a.href = c.href; a.target = "_blank"; a.rel = "noopener"; a.title = L.countryPage; ttl.append(a);
    head.append(ttl); foldable(head, li);
    head.addEventListener("dblclick", function () { if (state.data.onCountry) state.data.onCountry(c.cc); });
    li.append(head);
    var show = el("button", null, "ra-np-show"); show.type = "button"; show.setAttribute("data-cc", c.cc);
    show.addEventListener("click", function () { if (state.data.onCountry) state.data.onCountry(c.cc); paintShow(); });
    if (c.line) { var ln = el("p", c.line, "ra-np-line"); li.append(row(L.name, ln, "ra-pc-rw")); }
    var steps = el("div", null, "ra-np-steps");
    c.steps.slice(0, 3).forEach(function (s) { steps.append(link(s.title, s.href, s.why, s.ext)); });
    li.append(row(L.start, steps));
    if (c.books.length) { var bk = el("div", null, "ra-np-books"); c.books.forEach(function (b) { bk.append(pin(b)); }); li.append(row(L.books2, bk)); }
    li.append(show);
    return li;
  }

  /* by kind of source: three sections, one line per country in each */
  function kindSection(title, items) {
    var sec = el("li", null, "ra-pp"), h = el("div", null, "ra-pp-h"); h.append(el("strong", title, "ra-pp-n")); foldable(h, sec); sec.append(h);
    var ul = el("ul", null, "ra-pcs ra-pcs-in"); items.forEach(function (x) { var li = el("li", null, "ra-pc ra-np-flat"); li.append(x); ul.append(li); }); sec.append(ul); return sec;
  }
  function flat(country, node) { var w = el("div", null, "ra-np-fl"); w.append(el("span", country, "ra-np-fc"), node); return w; }

  function paint() {
    var D = state.data, ul = state.ul, L = D.L; ul.textContent = "";
    if (state.mode === "country") {
      D.countries.slice(0, D.shown).forEach(function (c, i) { ul.append(countryCard(c, i)); });
    } else {
      var a = [], b = [], c3 = [];
      D.countries.slice(0, D.shown).forEach(function (c) {
        if (c.steps[0]) a.push(flat(c.country, link(c.steps[0].title, c.steps[0].href, c.steps[0].why, c.steps[0].ext)));
        c.books.forEach(function (bk) { b.push(flat(c.country, pin(bk))); });
        if (c.steps[2]) c3.push(flat(c.country, link(c.steps[2].title, c.steps[2].href, c.steps[2].why, c.steps[2].ext)));
      });
      if (a.length) ul.append(kindSection(L.kSearch, a)); if (b.length) ul.append(kindSection(L.kBooks, b)); if (c3.length) ul.append(kindSection(L.kThen, c3));
    }
    if (D.countries.length > D.shown) {
      var more = el("li", null, "ra-np-more"), mb = el("button", L.more.replace("{n}", String(D.countries.length - D.shown)), "ra-pc-morebtn"); mb.type = "button";
      mb.addEventListener("click", function () { D.shown = D.countries.length; paint(); }); more.append(mb); ul.append(more);
    }
    Array.prototype.forEach.call(state.tog.querySelectorAll("button[data-m]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-m") === state.mode)); });
    if (state.collapsedAll) Array.prototype.forEach.call(ul.querySelectorAll("li.ra-pc:not(.ra-np-flat), li.ra-pp"), function (x) { x.classList.add("ra-collapsed"); var h = x.querySelector(":scope > .ra-pc-h, :scope > .ra-pp-h"); if (h) h.setAttribute("aria-expanded", "false"); });
    paintShow(); sync();
  }
  /* the button on a card says which of the two it will do: show this country's places with books, or go back to the shaded countries */
  function paintShow() {
    var D = state.data; if (!D || !state.ul) return;
    Array.prototype.forEach.call(state.ul.querySelectorAll(".ra-np-show"), function (b) {
      var cc = b.getAttribute("data-cc"), c = D.countries.filter(function (x) { return x.cc === cc; })[0], on = D.isOn && D.isOn(cc);
      b.textContent = on ? D.L.backAll : D.L.showCountry.replace("{country}", c ? c.country : cc); b.setAttribute("aria-pressed", String(!!on));
    });
  }
  function sync() {
    if (!state.allBtn) return;
    var anyOpen = !!state.ul.querySelector("li.ra-pc:not(.ra-np-flat):not(.ra-collapsed), li.ra-pp:not(.ra-collapsed)"), L = state.data.L, t = anyOpen ? L.foldAll : L.openAll;
    state.allBtn.setAttribute("data-open", anyOpen ? "1" : "0"); state.allBtn.setAttribute("aria-label", t); state.allBtn.title = t; state.allBtn.textContent = ""; state.allBtn.append(ICON[anyOpen ? "fold" : "unfold"]());
  }
  function foldAll(shut) {
    state.collapsedAll = shut;
    Array.prototype.forEach.call(state.ul.querySelectorAll("li.ra-pc:not(.ra-np-flat), li.ra-pp"), function (x) { x.classList.toggle("ra-collapsed", shut); var h = x.querySelector(":scope > .ra-pc-h, :scope > .ra-pp-h"); if (h) h.setAttribute("aria-expanded", String(!shut)); });
    sync();
  }

  function show(data) {
    var pane = document.getElementById("ra-check"), body = document.getElementById("ra-check-b"), cnt = document.getElementById("ra-check-n");
    if (!pane || !body || !data || !data.countries || !data.countries.length) return false;
    var L = data.L; data.shown = Math.min(data.countries.length, 6);
    try { var m = localStorage.getItem("ra-np-group"); if (m === "country" || m === "source") state.mode = m; } catch (e) { /* storage blocked */ }
    state.data = data; state.collapsedAll = false;
    var hood = el("p", L.intro.replace("{name}", data.name), "ra-hood ra-story-list ra-name-list");
    var ul = el("ul", null, "ra-pcs ra-story-list"); state.ul = ul;
    var tog = el("div", null, "ra-pc-tog"); tog.setAttribute("role", "group"); tog.setAttribute("aria-label", L.group); state.tog = tog;
    [["country", L.byCountry], ["source", L.bySource]].forEach(function (m) {
      var b = el("button", null, "ra-pc-tb"); b.type = "button"; b.setAttribute("data-m", m[0]); b.setAttribute("aria-label", m[1]); b.title = m[1]; b.append(ICON[m[0]]());
      b.addEventListener("click", function () { state.mode = m[0]; try { localStorage.setItem("ra-np-group", state.mode); } catch (e) { /* storage blocked */ } paint(); }); tog.append(b);
    });
    tog.append(el("span", null, "ra-pc-sep"));
    var all = el("button", null, "ra-pc-tb ra-pc-all"); all.type = "button"; all.addEventListener("click", function () { foldAll(all.getAttribute("data-open") === "1"); }); tog.append(all); state.allBtn = all;
    paint();
    body.textContent = ""; body.append(hood, ul);
    var old = pane.querySelector(".ra-pc-tog"); if (old) old.remove(); pane.append(tog);
    var w = pane.querySelector(".ra-check-w"); if (w) w.textContent = L.title;
    pane.classList.add("ra-check-name");
    if (cnt) cnt.textContent = String(data.countries.length);
    pane.hidden = false;
    var tg = document.getElementById("ra-check-t"); if (tg && !pane.classList.contains("on")) tg.click();
    return true;
  }
  function hide() {
    var pane = document.getElementById("ra-check"); if (!pane) return;
    pane.classList.remove("ra-check-name");
    if (pane.querySelector(".ra-name-list")) { pane.hidden = true; var t = pane.querySelector(".ra-pc-tog"); if (t) t.remove(); var b = document.getElementById("ra-check-b"); if (b) b.textContent = ""; }
    state.data = null;
  }
  root.raNamePane = { show: show, hide: hide };
})(typeof window !== "undefined" ? window : this);
