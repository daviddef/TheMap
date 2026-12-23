/* THE FAMILY FIRST (the story page, /read/#story). The page had grown long, with no order and too much at once, and it is about a whole family, not one person; the map and
   the sources must not disappear. So it leads with the family, each box a way in; then the three searches to do first; then the one person chosen, with
   their life as a line, the map following them and the books drawn against the years; and everything else on shelves.

   This file arranges. It finds nothing and says nothing about a person: every record, book, source and letter comes from story-engine.js and story-todo.js, and is put in
   one place. The only words of its own are the chart's (which years a book has) and what to try when a search finds nothing. Ticks live in this page only. */
(function (root) {
  "use strict";

  var KIND = { b: { one: "birth", many: "births", cap: "Births" }, m: { one: "marriage", many: "marriages", cap: "Marriages" }, d: { one: "death", many: "deaths", cap: "Deaths" }, a: { one: "arrival", many: "arrivals", cap: "Arrivals" } };
  var SHELVES = [["books", "sp-books"], ["web", "sp-web"], ["archives", "sp-arch"], ["names", "sp-names"], ["times", "sp-setting"], ["plan", "sp-plan"]];
  var WEB_KINDS = /^(index|aggregator|volunteer|commercial|memorial)$/;
  var FREE = /^(free|account)$/;

  function fold(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function cap(t) { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); }
  function yrs(a, b) { return a === b ? String(a) : a + "–" + b; }

  /* ---- who a line of the plan is about ------------------------------------------------------------------------------------------------------- */
  /* a brother or sister is drawn from the story's list of them, so they are matched by name */
  function isAbout(ref, person) {
    if (!ref || !person) return false;
    if (ref === person) return true;
    return person.role === "sibling" && /^(brother|sister)$/.test(ref.rel || "") && (ref.name || "") === (person.name || "");
  }
  function assign(people, items) {
    var by = (people || []).map(function (p) { return (items || []).filter(function (it) { return (it.who || []).some(function (r) { return isAbout(r, p); }); }); });
    var loose = (items || []).filter(function (it) { return !(people || []).some(function (p) { return (it.who || []).some(function (r) { return isAbout(r, p); }); }); });
    return { by: by, loose: loose };
  }
  function nameOf(p) { if (!p) return ""; if (p.me) return "You"; return p.name || (p.label ? cap(p.label) : cap(p.rel || p.role || "")); }
  function helpsOf(item) { var out = []; (item.who || []).forEach(function (r) { var n = nameOf(r); if (n && out.indexOf(n) < 0) out.push(n); }); return out; }
  function idOf(item, step) { return item.title + "|" + step.title; }
  function stepsOf(items) {
    var out = [], seen = Object.create(null);
    (items || []).forEach(function (it) { (it.steps || []).forEach(function (s) { var id = idOf(it, s); if (!seen[id]) { seen[id] = 1; out.push({ id: id, item: it, step: s }); } }); });
    return out;
  }
  /* the life as a line: in the order of the years; what has no year comes after, as the plan gave it */
  function yearOf(s) { return s.ev && s.ev.w ? s.ev.w[0] : null; }
  function lifeLine(steps) {
    return steps.map(function (x, i) { return { x: x, i: i, y: yearOf(x.step) }; })
      .sort(function (a, b) { return (a.y == null ? 1 : 0) - (b.y == null ? 1 : 0) || (a.y || 0) - (b.y || 0) || a.i - b.i; }).map(function (o) { return o.x; });
  }
  function yearLabel(s) { var e = s.ev; if (!e || !e.w) return ""; return (e.by ? "by " : e.est ? "about " : "") + yrs(e.w[0], e.w[1]); }
  function shortTitle(s) { return String(s.title || "").split(" · ")[0]; }
  function placeOf(s) { var e = s.ev; return !e ? "" : e.place || (e.info && e.info.name) || ""; }

  /* ---- the three to do first, for the family as a whole -------------------------------------------------------------------------------------- */
  function chooseThree(items, n) {
    var all = [];
    (items || []).forEach(function (it, ci) {
      (it.steps || []).forEach(function (s, si) {
        if (/^(Whether they are alive|Their descendants)/.test(s.title) || (!s.ev && !s.href)) return;
        var e = s.ev, score = (s.href ? 3 : e && !e.abroad ? 1.5 : e ? 1 : 0.5) + Math.max(0, (it.who || []).length - 1) * 2 - ci * 0.5 - si * 1.5;
        if (/may be alive/i.test(s.why || "")) score -= 3;
        if (e && e.neighbours) score -= 1;
        all.push({ id: idOf(it, s), item: it, step: s, helps: helpsOf(it), score: score, at: all.length });
      });
    });
    all.sort(function (a, b) { return b.score - a.score || a.at - b.at; });
    var out = [], used = [];
    all.forEach(function (c) { if (out.length < (n || 3) && used.indexOf(c.item) < 0) { out.push(c); used.push(c.item); } });
    all.forEach(function (c) { if (out.length < (n || 3) && out.indexOf(c) < 0 && !out.some(function (o) { return o.step.title === c.step.title; })) out.push(c); });
    return out;
  }

  /* the same choice for one person, chosen on the family: only the cards about them. The heading counts what there is, so it never promises three and shows one */
  var THREE_FINE = "A tick stays on this page only: it is gone if you reload or close it.";
  function threeView(family, one) {
    var list = chooseThree(one ? one.items : family, 3), n = list.length;
    return {
      list: list,
      title: n === 1 ? "Do this first" : n === 2 ? "Do these two first" : n === 3 ? "Do these three first" : "What to do first",
      fine: (one ? "The searches most likely to fill in this person. " : (n === 1 ? "The search" : n === 2 ? "The two searches" : "The three searches") + " most likely to move the family on. ") + THREE_FINE,
      none: !one || n ? "" : stepsOf(one.items).length ? "There is no record search to put first for them yet. What the plan does suggest is under their name below."
        : "The plan suggests nothing for them yet. Add where they were born or lived, and a rough year."
    };
  }

  /* ---- which book covers these years -------------------------------------------------------------------------------------------------------- */
  function overlap(a, b) { var lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]); return hi >= lo ? [lo, hi] : null; }
  function merge(spans) {
    var out = [];
    spans.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (s) {
      var l = out[out.length - 1]; if (l && s[0] <= l[1] + 1) l[1] = Math.max(l[1], s[1]); else out.push([s[0], s[1]]);
    });
    return out;
  }
  /* books that share years go one above another, never end to end */
  function stack(bars) {
    var ends = [];
    bars.sort(function (a, b) { return a.from - b.from || a.to - b.to; }).forEach(function (b) {
      var l = 0; while (l < ends.length && b.from <= ends[l]) l++;
      b.lane = l; ends[l] = b.to;
    });
    return ends.length;
  }
  function barsOf(info, kind, w, spansOf) {
    var out = [];
    ((info && info.cols) || []).filter(Boolean).forEach(function (c) {
      spansOf(c, kind).forEach(function (s) {
        var o = overlap(s, w);
        out.push({ from: s[0], to: s[1], covers: !!o, has: o, title: String(c.title || "Register").replace(/\s+/g, " ").trim(), href: c.url || info.href || "", own: !!c.url, access: c.access || "" });
      });
    });
    return out;
  }
  /* what the story says was already searched, with nothing found, for this kind of record at this place */
  function searchedFor(kind, place, searched) {
    var what = { b: /^(baptism|birth|record)$/, m: /^(marriage|record)$/, d: /^(death|burial|record)$/ }[kind];
    if (!what) return [];
    return (searched || []).filter(function (x) { return what.test(x.what || "") && x.from != null && (!x.place || fold(x.place) === fold(String(place || "").replace(/\s*\([^)]*\)/, ""))); })
      .map(function (x) { return [x.from, x.to != null ? x.to : x.from]; });
  }
  var NEAR_ROWS = 5;
  function chart(step, spansOf, searched) {
    var e = step && step.ev;
    if (!e || !e.w || !e.info || e.info.isCountry || !spansOf || !/^[bmd]$/.test(e.kind)) return null;
    var w = e.w, kind = e.kind, home = { name: e.info.name, km: 0, home: true, href: e.info.href, lat: e.info.lat, lon: e.info.lon, bars: barsOf(e.info, kind, w, spansOf) };
    var others = (e.near || e.info.neigh || []).filter(function (n) { return n && n.info; }).map(function (n) { return { name: n.info.name, km: Math.max(1, Math.round(n.km)), href: n.info.href, lat: n.info.lat, lon: n.info.lon, bars: barsOf(n.info, kind, w, spansOf) }; })
      .filter(function (r) { return r.bars.length; });
    if (!home.bars.length && !others.length) return null;
    function covers(r) { return r.bars.some(function (b) { return b.covers; }); }
    var near = others.filter(covers).sort(function (a, b) { return a.km - b.km; });
    /* the map shows every neighbour with a book of this kind, filled where one has some of the years */
    var onMap = [home].concat(others).filter(function (r) { return r.lat != null && r.lon != null; }).map(function (r) { return { name: r.name, km: r.km, home: !!r.home, lat: r.lat, lon: r.lon, covers: r.bars.some(function (b) { return b.covers; }) }; });
    var more = Math.max(0, near.length - NEAR_ROWS); near = near.slice(0, NEAR_ROWS);
    if (!near.length) near = others.slice().sort(function (a, b) { return a.km - b.km; }).slice(0, 2);
    var rows = [home].concat(near), all = [].concat.apply([], rows.map(function (r) { return r.bars; }));
    /* the stretch drawn: the wanted years, and the books within two generations of them */
    var lo = Math.min(w[0] - 10, Math.max(w[0] - 60, Math.min.apply(null, [w[0]].concat(all.map(function (b) { return b.from; })))));
    var hi = Math.max(w[1] + 10, Math.min(w[1] + 60, Math.max.apply(null, [w[1]].concat(all.map(function (b) { return b.to; })))));
    lo = Math.floor(lo / 10) * 10; hi = Math.ceil(hi / 10) * 10;
    rows.forEach(function (r) {
      var shown = r.bars.filter(function (b) { return b.to >= lo && b.from <= hi; });
      r.outside = r.bars.length - shown.length; r.bars = shown; r.lanes = Math.max(1, stack(r.bars));
    });
    var homeHas = merge(home.bars.filter(function (b) { return b.covers; }).map(function (b) { return b.has; }));
    var whole = homeHas.length === 1 && homeHas[0][0] <= w[0] && homeHas[0][1] >= w[1];
    var hit = rows.slice(1).filter(covers), say, K = KIND[kind], want = yrs(w[0], w[1]);
    if (whole) say = "The Atlas lists " + K.many + " for " + want + " at " + home.name + ".";
    else if (homeHas.length) say = "At " + home.name + " the Atlas lists " + K.many + " for only " + homeHas.map(function (s) { return yrs(s[0], s[1]); }).join(" and ") + " of " + want + ".";
    else say = "No book the Atlas lists for " + home.name + " has " + K.many + " for " + want + ".";
    if (!whole) say += hit.length ? " " + (hit.length + more) + " neighbouring place" + (hit.length + more === 1 ? " has" : "s have") + " some of those years: a neighbour’s book is a lead, not proof the family used it." : " It lists none for the neighbouring places either.";
    var step2 = hi - lo > 150 ? 50 : hi - lo > 80 ? 20 : 10, ticks = [];
    for (var y = Math.ceil(lo / step2) * step2; y <= hi; y += step2) ticks.push(y);
    return { kind: kind, want: [w[0], w[1]], lo: lo, hi: hi, rows: rows, map: onMap, more: more, say: say, ticks: ticks, covered: !!(homeHas.length || hit.length), searched: searchedFor(kind, home.name, searched).filter(function (s) { return overlap(s, w); }), near: hit.map(function (r) { return r.name + " (" + r.km + " km)"; }) };
  }
  /* the map's words for the same thing */
  function mapSay(c) {
    var K = KIND[c.kind], want = yrs(c.want[0], c.want[1]);
    return "Filled dots: places where the Atlas lists " + K.many + " for some of " + want + ". Hollow dots: places with " + K.one + " books, none for those years.";
  }
  function barSay(bar, row, c) {
    var K = KIND[c.kind], want = yrs(c.want[0], c.want[1]);
    var cov = bar.covers ? "covers " + yrs(bar.has[0], bar.has[1]) + " of the years wanted, " + want : "does not cover the years wanted, " + want + (bar.to < c.want[0] ? ": it ends in " + bar.to : ": it begins in " + bar.from);
    return K.cap + " " + yrs(bar.from, bar.to) + ", " + row.name + ": " + cov;
  }
  function pct(c, y) { return Math.max(0, Math.min(100, (y - c.lo) / (c.hi - c.lo) * 100)); }

  /* ---- when there is nothing --------------------------------------------------------------------------------------------------------------- */
  var TELLS = { b: "The parents’ names, when and where, and often the godparents, who may be relatives.", m: "Both families, ages, birthplaces and the witnesses.", d: "Age, birthplace, parents, a husband or wife.", a: "Age, nationality, the ship or port, and who travelled with them." };
  function tells(step) { return (step.ev && TELLS[step.ev.kind]) || step.why || "What it records is not known until it is read."; }
  function fallback(step, near) {
    var told = /If nothing turns up: (.+?\.)(?=\s|$)/.exec(step.detail || "");
    if (told) return cap(told[1]);
    var k = step.ev && step.ev.kind, n = near && near.length ? "the books of " + near.slice(0, 3).join(", ") : "the neighbouring parishes";
    if (k === "b") return "Try the years either side, " + n + ", the marriage or death entry (it may name the parents and the birthplace) and every spelling.";
    if (k === "m") return "Try the other partner’s parish, " + n + ", the years either side, both the church and the civil register, and every spelling.";
    if (k === "d") return "Try the gravestones, " + n + ", the years either side and every spelling.";
    return "Ask the older relatives, then the archive under « Write to », and try every spelling.";
  }

  /* ---- the map follows the person -------------------------------------------------------------------------------------------------------------- */
  function kinOf(f, p) {
    return ((f && f.kin) || []).filter(function (k) {
      return (k.key && p.key && k.key === p.key) || (k.keys && p.key && k.keys.indexOf(p.key) > -1) || (k.name && p.name && fold(k.name) === fold(p.name)) || (!p.key && k.label && p.role && new RegExp("\\b" + p.role + "\\b", "i").test(k.label));
    })[0] || null;
  }
  /* the person's own places as the journey reads them; null where the story's own route is theirs, or where it gives them no place */
  function mapFacts(f, p) {
    if (!f || !p || p.role === "self") return null;
    var k = kinOf(f, p), stops = k ? (k.stops || []).filter(function (s) { return s.info; }) : [];
    if (!stops.length) return null;
    var born = stops.filter(function (s) { return s.role === "born" && s.year != null; })[0];
    return Object.assign({}, f, { route: stops.map(function (s) { return { info: s.info, year: s.year != null ? s.year : null, until: s.until != null ? s.until : null, approx: !!s.approx, age: null, role: s.role, ev: s.ev, said: s.said, nat: s.nat }; }), kin: [], ancestors: [], from: null, to: null,
      born: born ? born.year : null, left: null, endYear: null, name: p.name, near: [] });
  }

  /* The detail line of a step minus what only said the Atlas holds nothing (the card now names where to go instead) and minus the «If nothing turns up» tail (it is shown under its own head). */
  function usefulDetail(step) {
    var d = String(step.detail || "").replace(/\s*If nothing turns up:.*$/, "");
    return d.split(/(?<=[.!?])\s+/).filter(function (t) {
      return t && !/^The Atlas lists no (?:birth|marriage|death|burial|baptism)/.test(t) && !/^It lists none for the neighbouring places either/.test(t) && !/^Ask for both the civil entry and the parish register of the place: the Atlas has not checked/.test(t)
        && !/^The Atlas lists no neighbouring birth book/.test(t);
    }).join(" ").trim();
  }
  var pure = { usefulDetail: usefulDetail, isAbout: isAbout, assign: assign, nameOf: nameOf, helpsOf: helpsOf, stepsOf: stepsOf, lifeLine: lifeLine, yearLabel: yearLabel, chooseThree: chooseThree, threeView: threeView, chart: chart, barSay: barSay, mapSay: mapSay, stack: stack, searchedFor: searchedFor, fallback: fallback, tells: tells, mapFacts: mapFacts, WEB_KINDS: WEB_KINDS };

  /* ==== the page ============================================================================================================================== */
  /* o: { doc, spansOf, onPerson(person|null, mode), sections: id -> element } */
  function create(o) {
    var D = o.doc || document;
    function $(id) { return D.getElementById(id); }
    function el(tag, text, cls) { var e = D.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
    function link(text, href, cls) { var a = el("a", text, cls); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; }
    function button(text, cls, go) { var b = el("button", text, cls); b.type = "button"; if (go) b.addEventListener("click", go); return b; }
    function all(node, sel) { return node ? [].slice.call(node.querySelectorAll(sel)) : []; }
    function empty(id) { var n = $(id); if (n) n.textContent = ""; return n; }
    var still = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    function openUp(node) { for (var d = node && node.closest && node.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) d.open = true; }
    function show(node, where) { openUp(node); if (node && node.scrollIntoView) node.scrollIntoView({ behavior: still ? "auto" : "smooth", block: where || "start" }); }

    /* what is chosen survives a redraw (typing redraws the page); a new story clears it */
    /* `three` is the person whose first searches are showing, by key; empty is the whole family's */
    var S = { sel: "", picked: false, three: "", ev: "", shelf: "books", marks: Object.create(null), free: false, mode: "person" };
    var entries = [], plan = null, items = [], g = null, lifeNode = null, have = Object.create(null), places = false, neighHeld = [];

    /* ---- the family: every box is a way in ---------------------------------------------------------------------------------------------- */
    function keyOf(p, role) { return [p.role, p.key || "", p.name || "", role].join("|"); }
    function takeTree(tree) {
      entries = [];
      all(tree, ".lf-card").forEach(function (c) {
        var p = c.raPerson;
        if (!p) { c.classList.add("sp-fam-gap"); return; }
        var roleEl = c.querySelector(".lf-card-role"), nameEl = c.querySelector(".lf-card-name");
        var role = roleEl ? [].filter.call(roleEl.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.nodeValue; }).join("").trim() : "";
        /* the box keeps the role, the name and one line about them; the rest of what the story says moves to the person's own panel */
        /* with the line about them, the box always says when they were born, married and died, if the story does: a date is not tucked away */
        var facts = el("div", null, "sp-who-more"), line = null, born = null, wed = null, died = null;
        [].slice.call(c.children).forEach(function (n) {
          if (n === roleEl || n === nameEl) return;
          var ev = n.classList && n.classList.contains("lf-card-ev");
          if (ev && !born && /^Born\b/.test(n.textContent)) { born = n; return; }
          if (ev && !wed && /^Married\b/.test(n.textContent)) { wed = n; return; }
          if (ev && !died && /^Died\b/.test(n.textContent)) { died = n; return; }
          if (!line && n.classList && n.classList.contains("lf-card-place")) { line = n; return; }
          facts.append(n);
        });
        /* ONE JOURNEY LINE for the box (from → to, born, died): the separate route, birth and death lines move to the person's own panel, flags and all */
        var jt = c.getAttribute("data-journey"), journey = null;
        if (jt) { journey = el("div", jt, "sp-fam-journey"); if (line) { c.insertBefore(journey, line); facts.append(line); line = null; } else c.insertBefore(journey, facts.parentNode === c ? facts : null); if (born) { facts.append(born); born = null; } if (died) { facts.append(died); died = null; } }
        if (born) c.insertBefore(born, line);
        if (wed) c.append(wed);
        if (died && line && /\bDied\b/.test(line.textContent)) facts.append(died); else if (died) c.append(died);
        /* where the story gives no line about them the box says nothing: the family reading can know less than the words do, so it must not claim nothing was told */
        if (!line && !journey && p.empty) c.append(el("div", "Add what you know about them", "sp-fam-line"));
        var pick = button(null, "sp-fam-pick"); pick.setAttribute("aria-pressed", "false");
        while (nameEl && nameEl.firstChild) pick.append(nameEl.firstChild);
        if (nameEl) nameEl.append(pick);
        var count = el("div", "", "sp-fam-todo"); c.append(count); c.classList.add("sp-fam-card");
        var e = { key: keyOf(p, role), card: c, person: p, role: role, name: pick.textContent, facts: facts, items: [], pick: pick, count: count };
        pick.addEventListener("click", function () { select(e, true); });
        entries.push(e);
      });
    }
    function looseEntry(it, host) {
      var c = el("div", null, "lf-card sp-fam-card sp-fam-loose"), pick = button(it.title, "sp-fam-pick"), count = el("div", "", "sp-fam-todo");
      var nameEl = el("div", null, "lf-card-name"); nameEl.append(pick);
      c.append(el("div", "Also in the plan", "lf-card-role"), nameEl, count); pick.setAttribute("aria-pressed", "false");
      var e = { key: "plan|" + it.title, card: c, person: null, role: "Also in the plan", name: it.title, facts: el("div", null, "sp-who-more"), items: [it], pick: pick, count: count, loose: true };
      pick.addEventListener("click", function () { select(e, true); });
      host.append(c); return e;
    }
    function counts() {
      entries.forEach(function (e) {
        var st = stepsOf(e.items), left = st.filter(function (x) { return !S.marks[x.id]; }).length;
        e.count.textContent = !plan ? "" : !st.length ? "Nothing suggested yet" : left ? left + " still to find" : "All " + st.length + " tried";
      });
    }
    function subject() {
      var withSteps = entries.filter(function (e) { return e.items.length; });
      var self = entries.filter(function (e) { return e.person && e.person.role === "self"; })[0];
      return self && (!plan || self.items.length) ? self : withSteps[0] || self || entries[0] || null;
    }
    /* WHOSE «AS TOLD» BOX IT IS. It is the whole story's: in a story about one person, theirs. In the teller's own tree it is of whoever the story says that death of
       («my father died in 2021» is not told of the grandfather who shares his name, nor of whoever happens to be listed first), and with no death, the teller's. */
    function lifeBelongs(e) {
      var p = e.person;
      if (!p) return true;
      if (!entries.some(function (x) { return x.person && x.person.me; })) return p.role === "self" || e === subject();
      var died = g && g.life && g.life.died, mine = function (q) { return !!died && (q.events || []).some(function (v) { return v.type === "died" && v.year === died.year; }); };
      return died && entries.some(function (x) { return x.person && mine(x.person); }) ? mine(p) : p.role === "self";
    }
    function current() { return entries.filter(function (e) { return e.key === S.sel; })[0] || null; }
    /* a person chosen by hand takes «Do these three first» with them; `keep` is for its own «Show me where», which moves down the page without changing the list */
    function select(e, byHand, ev, keep) {
      if (!e) return;
      if (byHand) { S.picked = true; S.hand = true; if (!keep) { S.three = e.key; drawThree(); } }
      var changed = S.sel !== e.key; S.sel = e.key; if (changed) { S.ev = ""; S.mode = "person"; } if (ev) S.ev = ev;
      entries.forEach(function (x) { var on = x === e; x.pick.setAttribute("aria-pressed", on ? "true" : "false"); x.card.classList.toggle("is-on", on); });
      drawWho(e, changed || byHand);
    }

    /* ---- the chosen person ---------------------------------------------------------------------------------------------------------------- */
    function drawWho(e, redrawMap) {
      var head = empty("sp-who-head"), facts = $("sp-who-facts");
      if (!head || !facts) return;
      while (facts.firstChild) facts.removeChild(facts.firstChild);
      if (!e) { head.append(el("h2", "The places in your story", "sp-who-h")); drawLine(null); if (lifeNode) $("sp-life").hidden = false; person(null, redrawMap); return; }
      var no = e.card.getAttribute("data-no"), h = el("h2", null, "sp-who-h");
      if (no) h.append(el("span", no, "lf-no"));
      h.append(D.createTextNode(e.name));
      head.append(el("p", e.role, "sp-who-role"), h);
      e.items.forEach(function (it) {
        var box = el("div", null, "sp-who-about");
        if (e.items.length > 1 || it.title.indexOf(e.name) !== 0) box.append(el("b", it.title, "sp-who-card"));
        if (it.why) box.append(el("p", it.why, "sp-who-why"));
        [["What is known", it.known], ["Still open", it.unknown]].forEach(function (x) { if (!x[1] || !x[1].length) return; var u = el("ul", null, "sp-todo-known"); x[1].forEach(function (k) { u.append(el("li", k)); }); box.append(el("b", x[0], "sp-who-card"), u); });
        facts.append(box);
      });
      if (e.facts.firstChild) facts.append(e.facts);
      var life = $("sp-life"); if (life) life.hidden = !(lifeNode && lifeBelongs(e));
      drawLine(e);
      person(e.person, redrawMap);
    }
    var shownPerson;
    function person(p, redraw) { if (!redraw && shownPerson === p) return; shownPerson = p; if (o.onPerson) o.onPerson(p, S.mode); }

    function mark(id) { return S.marks[id] || ""; }
    /* the marriage and the moves the story gives a year for, for the person shown, from the engine's own reading of them; a step already stands for a birth or a death */
    function toldOf(e) {
      var key = e && e.person && e.person.key, who = key && g && (g.people || []).filter(function (x) { return x && x.key === key; })[0];
      if (!who || !Array.isArray(who.events)) return [];
      var out = [];
      who.events.forEach(function (ev) {
        if (!ev || ev.year == null) return;
        var pl = ev.place && (ev.place.row ? ev.place.row.n : typeof ev.place === "string" ? ev.place : "");
        if (ev.type === "married") out.push({ kind: "wed", year: ev.year, label: "Married", place: pl || "" });
        else if (ev.type === "lived") out.push({ kind: "move", year: ev.year, label: pl ? "Moved to " + pl : "Moved", place: "" });
      });
      return out;
    }
    function drawLine(e) {
      var host = empty("sp-line"); if (!host) return;
      empty("sp-event");
      if (!e || !plan) { event(null); return; }
      var line = lifeLine(stepsOf(e.items));
      if (!line.length) { event(null); host.append(el("p", "The plan suggests nothing for them yet. Add where they were born or lived, and a rough year.", "sp-fine")); return; }
      var cur = line.filter(function (x) { return x.id === S.ev; })[0] || line.filter(function (x) { return x.step.ev && x.step.ev.w; })[0] || line[0];
      S.ev = cur.id;
      host.append(el("h3", "What to look for, in the order it happened", "sp-sub-h"));
      /* a band like the Atlas place panel's: one segment a step, wider where more years lie between it and the next */
      var ol = el("ol", null, "sp-life-line sp-band");
      /* what the story tells of them that no register is looked for (a marriage, a move) stands in the band too, fainter and not tappable, so the band is the whole life as told */
      var cells = line.map(function (x) { return { x: x, y: yearOf(x.step) }; }).concat(toldOf(e).map(function (t) { return { told: t, y: t.year }; }));
      cells = cells.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) { return (a.c.y == null ? 1 : 0) - (b.c.y == null ? 1 : 0) || (a.c.y || 0) - (b.c.y || 0) || a.i - b.i; }).map(function (o) { return o.c; });
      cells.forEach(function (cell, i) {
        var gap = cell.y != null && cells[i + 1] && cells[i + 1].y != null ? cells[i + 1].y - cell.y : 12, grow = String(Math.max(1.4, Math.min(5, Math.sqrt(Math.max(gap, 0)) * 0.9)).toFixed(2));
        if (cell.told) {
          var tl = el("li"), tb = el("span", null, "sp-life-ev sp-told k-" + cell.told.kind);
          tl.style.flexGrow = grow;
          tb.append(el("span", String(cell.told.year), "sp-life-y"), el("span", cell.told.label, "sp-life-t")); if (cell.told.place) tb.append(el("span", cell.told.place, "sp-life-p"));
          tl.append(tb); ol.append(tl); return;
        }
        var x = cell.x, li = el("li"), b = button(null, "sp-life-ev", function () { S.ev = x.id; S.hand = true; all(ol, ".sp-life-ev").forEach(function (n) { n.setAttribute("aria-pressed", n === b ? "true" : "false"); }); drawEvent(x); });
        li.style.flexGrow = grow;
        var m = mark(x.id), k = x.step.ev && x.step.ev.kind;
        b.classList.add("k-" + (k === "b" ? "birth" : k === "m" ? "wed" : k === "d" ? "death" : x.step.ev && x.step.ev.abroad ? "move" : "other"));
        b.setAttribute("aria-pressed", x === cur ? "true" : "false"); if (m) b.classList.add("is-" + m);
        b.append(el("span", yearLabel(x.step) || "year not told", "sp-life-y"), el("span", shortTitle(x.step), "sp-life-t"));
        var where = placeOf(x.step); if (where) b.append(el("span", where, "sp-life-p"));
        if (m) b.append(el("span", m === "found" ? "Found" : "Nothing there", "sp-life-m"));
        li.append(b); ol.append(li);
      });
      host.append(ol);
      drawEvent(cur);
    }
    /* the event shown: the map is told which books lie around it. `hand` is a tap just made, which the map may answer by showing them */
    function event(c) { var hand = !!S.hand; S.hand = false; if (o.onEvent) o.onEvent(c, hand); }
    function tickRow(id) {
      var row = el("div", null, "sp-tick");
      [["found", "Found it"], ["nil", "Nothing there"]].forEach(function (x) {
        var b = button(x[1], "sp-tick-b sp-tick-" + x[0], function () {
          if (S.marks[id] === x[0]) delete S.marks[id]; else S.marks[id] = x[0];
          var at = D.activeElement === b ? [b.parentNode.getAttribute("data-where"), id, x[0]] : null;
          counts(); drawThree(); var e = current(); if (e) drawLine(e);
          if (at) { var host = $(at[0] === "three" ? "sp-three-list" : "sp-event"); all(host, ".sp-tick").forEach(function (r) { if (r.getAttribute("data-id") === at[1]) { var n = r.querySelector(".sp-tick-" + at[2]); if (n) n.focus(); } }); }
        });
        b.setAttribute("aria-pressed", S.marks[id] === x[0] ? "true" : "false"); row.append(b);
      });
      row.setAttribute("data-id", id);
      return row;
    }
    function writeTo() {
      var s = plan && plan.sections.filter(function (x) { return x.key === "write"; })[0];
      return s ? s.items.filter(function (i) { return i.draft; })[0] || s.items.filter(function (i) { return !i.gap; })[0] || null : null;
    }
    function openLetter() {
      openShelf("plan");
      var d = $("sp-plan-write") && $("sp-plan-write").querySelector("details.sp-todo-draft");
      if (d) { d.open = true; show(d, "center"); var sm = d.querySelector("summary"); if (sm) sm.focus({ preventScroll: true }); }
    }
    function drawEvent(x) {
      var host = empty("sp-event"); if (!host) return;
      var s = x.step, box = el("article", null, "sp-ev"), h = el("h3", null, "sp-ev-h");
      if (s.href && /^(https?:\/\/|\/)/.test(s.href)) h.append(link(s.title, s.href)); else h.textContent = s.title;
      box.append(h);
      var helps = helpsOf(x.item); if (helps.length > 1) box.append(el("p", "Helps " + helps.join(", "), "sp-ev-helps"));
      if (s.why) box.append(el("p", firstSentence(s.why), "sp-ev-why"));
      var t = tickRow(x.id); t.setAttribute("data-where", "event"); box.append(t);
      if (s.links && s.links.length) { var row = el("p", null, "sp-todo-links"); s.links.forEach(function (l) { row.append(link(l.t, l.href, "k-pill sp-todo-link")); }); box.append(row); }
      if (mark(x.id) === "nil") box.append(next(s));
      var c = chart(s, o.spansOf, g && g.facts && g.facts.searched);
      if (c) box.append(chartBlock(c));
      if (!c || !c.covered) box.append(noBook(s, c, x));
      host.append(box);
      event(c);
    }
    /* the first sentence of a longer reason: the rest is one tap away, under «More about this step» */
    function firstSentence(t) { t = String(t || ""); var m = /^(.+?[.!?])(?=\s|$)/.exec(t); var one = m ? m[1] : t; return one.length > 170 ? one.slice(0, 169).replace(/\s+\S*$/, "") + "…" : one; }
    function next(s) { var c = chart(s, o.spansOf, g && g.facts && g.facts.searched), p = el("p", null, "sp-next"); p.append(el("b", "Next: "), D.createTextNode(fallback(s, c && c.near))); return p; }
    function noBook(s, c, x) {
      var box = el("div", null, "sp-nobook"), w = writeTo(), gb = goBlock(s.go, true);
      if (gb) {
        box.append(gb);
        if (w && !(s.ev && s.ev.abroad) && w.draft) box.append(button("Open the request letter", "sp-ghost", openLetter));
      } else {
        /* a step that is not a record search (whether they are alive, a descendants' list): the relatives, and the archive the plan names, if it names one */
        var ask = el("p", null, "sp-ask-line"); ask.append(el("b", "Who to ask: "));
        if (w) { if (w.href && /^(https?:\/\/|\/)/.test(w.href)) ask.append(link(w.title, w.href)); else ask.append(D.createTextNode(w.title)); }
        else ask.append(D.createTextNode("the older relatives first; the plan names no archive for this yet."));
        box.append(ask);
        if (w) box.append(w.draft ? button("Open the request letter", "sp-ghost", openLetter) : button("See who to write to", "sp-ghost", function () { openShelf("plan"); show($("sp-plan-write")); }));
      }
      var parts = [], more = el("details", null, "sp-more"), sm = el("summary", "More about this step");
      function part(head, text, links) { var d = el("div", null, "sp-more-c"); d.append(el("h4", head)); if (text) d.append(el("p", text)); (links || []).forEach(function (l) { var p = el("p"); p.append(link(l.t + (/^https?:/.test(l.href) ? " \u2197" : ""), l.href), D.createTextNode(l.say ? ": " + firstSentence(l.say) : "")); d.append(p); }); parts.push(d); }
      part("What it may tell you", tells(s));
      var first = firstSentence(s.why), rest = s.why ? String(s.why).slice(first.length).replace(/^…?\s+/, "").trim() : "";
      if (rest && !/…$/.test(first)) part("Why this step", rest); else if (rest) part("Why this step", s.why);
      var near = c && c.near && c.near.length ? "The Atlas lists no book of its own here for these years. Neighbouring places with one: " + c.near.slice(0, 3).join(", ") + ". A neighbour\u2019s book is a lead, not proof the family used it." : "";
      var det = usefulDetail(s), more2 = ((s.go && s.go.more) || []).filter(function (l) { return l && l.href; });
      if (near || det || more2.length) part("Where else to look", [det, near].filter(Boolean).join(" "), more2);
      part("If there is nothing", fallback(s, c && c.near));
      more.append(sm); parts.forEach(function (d) { more.append(d); });
      box.append(more);
      return box;
    }
    function chartBlock(c) {
      var box = el("div", null, "sp-chart"), K = KIND[c.kind], note = el("div", null, "sp-chart-book"); note.setAttribute("aria-live", "polite");
      box.append(el("h4", "Which book covers these years?"), el("p", c.say, "sp-chart-say"));
      /* no book anywhere near these years: the sentence says it, and an empty grid would add nothing */
      if (!c.rows.some(function (r) { return r.bars.length; })) {
        var far = c.rows.reduce(function (n, r) { return n + (r.outside || 0); }, 0);
        if (far) box.append(el("p", far + (far === 1 ? " book is" : " books are") + " listed for other years: see Church books below.", "sp-fine"));
        return box;
      }
      var grid = el("div", null, "sp-chart-grid"); grid.setAttribute("role", "group"); grid.setAttribute("aria-label", K.cap + " books against the years " + yrs(c.want[0], c.want[1]));
      var axis = el("div", null, "sp-chart-row sp-chart-axis"), track0 = el("div", null, "sp-chart-track"); axis.append(el("div", K.cap, "sp-chart-lab"), track0);
      c.ticks.forEach(function (y) { var t = el("span", String(y), "sp-chart-tick"); t.style.left = pct(c, y) + "%"; if (pct(c, y) > 90) t.classList.add("is-end"); track0.append(t); });
      grid.append(axis);
      var first = null;
      c.rows.forEach(function (r) {
        var row = el("div", null, "sp-chart-row" + (r.home ? " is-home" : "")), lab = el("div", null, "sp-chart-lab"), track = el("div", null, "sp-chart-track");
        var nm = el("span", null, "sp-chart-place"); nm.append(r.href ? link(r.name, r.href) : D.createTextNode(r.name)); lab.append(nm, el("span", r.home ? "the place" : r.km + " km", "sp-chart-km"));
        track.style.height = (r.lanes * 26 + 4) + "px";
        var band = el("span", null, "sp-chart-want"); band.style.left = pct(c, c.want[0]) + "%"; band.style.width = Math.max(0.8, pct(c, c.want[1] + 1) - pct(c, c.want[0])) + "%"; band.setAttribute("aria-hidden", "true"); track.append(band);
        r.bars.forEach(function (b) {
          var n = button(yrs(b.from, b.to), "sp-chart-bar " + (b.covers ? "is-covers" : "is-not"), function () { pickBar(); });
          n.style.left = pct(c, b.from) + "%"; n.style.width = Math.max(2.2, pct(c, b.to + 1) - pct(c, b.from)) + "%"; n.style.top = (b.lane * 26 + 3) + "px";
          n.setAttribute("aria-label", barSay(b, r, c)); n.title = barSay(b, r, c); n.setAttribute("aria-pressed", "false");
          function pickBar() {
            all(grid, ".sp-chart-bar").forEach(function (m) { m.setAttribute("aria-pressed", m === n ? "true" : "false"); });
            note.textContent = "";
            note.append(el("b", b.title), el("span", barSay(b, r, c) + "." + (b.access ? " " + (b.access === "account" ? "Free with an account." : cap(b.access) + ".") : "")));
            if (b.href) note.append(link(b.own ? "Open the book" : "Open the place page that lists it", b.href, "sp-ghost sp-chart-open"));
          }
          if (b.covers && !first) first = pickBar;
          track.append(n);
        });
        if (r.home) c.searched.forEach(function (s) {
          if (s[1] < c.lo || s[0] > c.hi) return;
          var h = el("span", null, "sp-chart-searched"); h.style.left = pct(c, s[0]) + "%"; h.style.width = Math.max(1, pct(c, s[1] + 1) - pct(c, s[0])) + "%"; h.title = "Already searched, as your story says: " + yrs(s[0], s[1]) + ", nothing found"; track.append(h);
        });
        if (!r.bars.length) track.append(el("span", r.outside ? "none near these years" : "no " + K.one + " book listed", "sp-chart-none"));
        row.append(lab, track); grid.append(row);
      });
      var scroll = el("div", null, "sp-chart-scroll"); scroll.append(grid); box.append(scroll);
      var key = el("p", null, "sp-chart-key");
      function swatch(cls, text) { var s = el("span"); s.append(el("i", null, cls), D.createTextNode(text)); key.append(s); }
      swatch("sp-key-want", "The years you need: " + yrs(c.want[0], c.want[1])); swatch("sp-key-covers", "A book that has some of them");
      swatch("sp-key-not", "A book that does not");
      if (c.searched.length) swatch("sp-key-searched", "Already searched, as your story says, nothing found: " + c.searched.map(function (s) { return yrs(s[0], s[1]); }).join(", "));
      box.append(key);
      var rest = c.rows.reduce(function (n, r) { return n + (r.outside || 0); }, 0);
      if (rest || c.more) box.append(el("p", [rest ? rest + " more " + (rest === 1 ? "book lies" : "books lie") + " outside these years" : "", c.more ? c.more + " more neighbouring place" + (c.more === 1 ? "" : "s") + " with books for them" : ""].filter(Boolean).join("; ") + ": see Church books below.", "sp-fine"));
      box.append(note); if (first) first(); else note.append(el("span", "No bar here has the years wanted. Tap one to see what it does hold."));
      return box;
    }

    /* «Do these three first» in the page and in the left-hand list go together: a link to a section that is not there moves nothing (David, 7 Dec 2026) */
    function threeShow(on) {
      var sec = $("sp-three"); if (sec) sec.hidden = !on;
      var a = D.querySelector('#sp-rail [data-go="sp-three"]'); if (a) a.hidden = !on;
    }
    /* the left-hand list, the heading and the cards say the same number: one text, set in one place */
    function threeTitle(text) {
      var head = $("sp-three-h"); if (head) head.textContent = text;
      var a = D.querySelector('#sp-rail [data-go="sp-three"]'); if (a) a.textContent = text;
    }
    /* WHERE TO GO, as a link that opens: the step's first stop (a named source or the Atlas's own book), drawn the same in the card and under the timeline. `full` adds the whole sentence about it. */
    function goBlock(go, full) {
      if (!go || !go.href || !/^(https?:\/\/|\/)/.test(go.href)) return null;
      var box = el("div", null, "sp-go"), lead = el("p", null, "sp-go-l"), ext = /^https?:/.test(go.href);
      lead.append(el("b", go.atlas ? "Open: " : "Go to: "), link(go.t + (ext ? " \u2197" : ""), go.href, "sp-go-a"));
      box.append(lead);
      if (go.say) box.append(el("p", full ? go.say : firstSentence(go.say), "sp-go-say"));
      return box;
    }
    /* the card of the place a step is about, on the Church books shelf (its sources and books are there) */
    function placeCard(s) {
      var e = s && s.ev; if (!e) return null;
      var nm = (e.info && e.info.name) || e.name || "", cc = (e.info && e.info.cc) || e.cc || "", cards = all($("sp-stops"), ".lf-stop");
      return cards.filter(function (c) { return nm && c.getAttribute("data-place") === nm; })[0] || cards.filter(function (c) { return cc && c.getAttribute("data-cc") === cc; })[0] || null;
    }
    function showPlace(card) {
      if (!card) return;
      openShelf("books"); var fold = card.querySelector(".sp-place-fold"); if (fold) fold.open = true;
      card.classList.add("is-look"); setTimeout(function () { card.classList.remove("is-look"); }, 2600);
      show(card, "start"); card.setAttribute("tabindex", "-1"); if (card.focus) card.focus({ preventScroll: true });
    }

    /* ---- the research roadmap ------------------------------------------------------------------------------------------------------------------
       One ordered list, the most recent record first (the plan builds it: `plan.roadmap`). Each step is one record in plain words with its year, one line on why it comes here, one to three
       named sources as links (the first marked), what it will give and what to carry on, «Found it» / «Nothing there», and what comes next. Only the first says «Do this now». Four show; the rest
       are one tap behind «More steps». */
    var RM_FINE = "Most recent first, because each record names the people and places the next one needs. A tick stays on this page only: it is gone if you reload or close it.";
    function rmSource(x, atlas) {
      var a = el("a", null, "sp-rm-src" + (x.first ? " is-first" : "")); a.href = x.href; if (/^https?:/.test(x.href)) { a.target = "_blank"; a.rel = "noopener"; }
      var b = el("span", null, "sp-rm-src-b"), t = el("span", null, "sp-rm-src-t"); t.append(D.createTextNode(x.t));
      if (x.first) t.append(el("span", "first stop", "sp-rm-first"));
      b.append(t);
      var say = String(x.say || ""), low = say.toLowerCase(), meta = String(x.meta || "").split(" \u00B7 ").filter(function (m) { return low.indexOf(m.toLowerCase().replace(/^index: /, "")) < 0; }).join(" \u00B7 "), d = [meta, say.length > 190 ? say.slice(0, 189).replace(/\s+\S*$/, "") + "\u2026" : say].filter(Boolean).join(" \u00B7 "); if (d) b.append(el("span", d, "sp-rm-src-d"));
      a.append(b, el("span", /^https?:/.test(x.href) ? "\u2197" : "\u203A", "sp-rm-arrow")); return a;
    }
    function rmStep(r, i) {
      var m = mark(r.id), li = el("li", null, "sp-rm-step" + (i === 0 ? " is-now" : " is-later") + (m ? " is-" + m : "")), head = el("div", null, "sp-rm-head");
      head.append(el("span", m === "found" ? "\u2713" : m === "nil" ? "\u2715" : String(r.n), "sp-rm-n"));
      var what = el("div", null, "sp-rm-whatbox"), h = el("h3", null, "sp-rm-what"); h.append(D.createTextNode(r.what), el("span", ", " + r.yearText, "sp-rm-year")); what.append(h);
      var when = r.place + (r.note ? " \u00B7 " + r.note : ""); what.append(el("p", when, "sp-rm-when"));
      head.append(what, el("span", r.badge, "sp-rm-badge")); li.append(head);
      li.append(el("p", r.why, "sp-rm-why"));
      var go = el("div", null, "sp-rm-go"); r.sources.forEach(function (x) { go.append(rmSource(x)); }); li.append(go);
      var learn = el("p", null, "sp-rm-learn"); learn.append(el("b", "You will learn: "), D.createTextNode(r.learn + ". "), el("b", "Write down: "), D.createTextNode(r.write + "."));
      li.append(learn);
      if (m === "nil") li.append(el("p", "Nothing there? Try the other sources here, every spelling of the name, and the years either side. A different register may hold it.", "sp-rm-nil"));
      var tk = tickRow(r.id); tk.setAttribute("data-where", "three"); li.append(tk);
      li.append(el("p", r.next, "sp-rm-then"));
      return li;
    }
    function drawRoadmap(rm) {
      var list = empty("sp-three-list"), done = $("sp-three-done"); if (!list) return;
      threeShow(true);
      var steps = rm.steps, tried = steps.filter(function (r) { return mark(r.id); }).length;
      if (done) done.textContent = tried + " of " + steps.length + " tried";
      threeTitle("Your research roadmap");
      var fine = $("sp-three-fine"); if (fine) fine.textContent = RM_FINE;
      var who = $("sp-three-for"); if (who) { who.textContent = ""; who.hidden = true; }
      var vis = rm.visible || 4;
      steps.slice(0, vis).forEach(function (r, i) { list.append(rmStep(r, i)); });
      if (steps.length > vis) {
        var li = el("li", null, "sp-rm-moreli"), d = el("details", null, "sp-rm-more"), sm = el("summary", null, "sp-rm-more-s"), n = steps.length - vis;
        sm.append(D.createTextNode("More steps"), el("small", " " + n + (n === 1 ? " step further back" : " steps further back"), "sp-rm-more-n")); d.append(sm);
        var ol = el("ol", null, "sp-rm-more-l"); steps.slice(vis).forEach(function (r, i) { ol.append(rmStep(r, vis + i)); }); d.append(ol); li.append(d); list.append(li);
        if (steps.slice(vis).some(function (r) { return mark(r.id); })) d.open = true;
      }
    }

    /* ---- the three to do first ------------------------------------------------------------------------------------------------------------- */
    function drawThree() {
      if (!plan) return;
      if (plan.roadmap && plan.roadmap.steps && plan.roadmap.steps.length) { drawRoadmap(plan.roadmap); return; }
      var list = empty("sp-three-list"), done = $("sp-three-done"); if (!list) return;
      var one = entries.filter(function (e) { return e.key === S.three; })[0] || null;
      var view = threeView(items, one), three = view.list;
      threeShow(!!(three.length || one));
      var tried = three.filter(function (t) { return mark(t.id); }).length;
      if (done) done.textContent = three.length ? tried + " of " + three.length + " tried" : "";
      var head = $("sp-three-h"); threeTitle(view.title);
      var fine = $("sp-three-fine"); if (fine) fine.textContent = view.fine;
      var who = empty("sp-three-for");
      if (who) {
        who.hidden = !one;
        if (one) {
          var say = el("span"); say.append(D.createTextNode("For "), el("b", one.name), D.createTextNode(one.role && one.role !== one.name ? " · " + one.role : ""));
          who.append(say, button("Show the whole family’s", "sp-ghost sp-three-all", function () { S.three = ""; drawThree(); if (head && head.focus) head.focus({ preventScroll: true }); }));
        }
      }
      if (view.none) list.append(el("li", view.none, "sp-fine"));
      three.forEach(function (t, i) {
        var m = mark(t.id), li = el("li", null, "sp-three-item" + (m ? " is-" + m : "")), s = t.step;
        var top = el("div", null, "sp-three-h"); top.append(el("span", m === "found" ? "✓" : m === "nil" ? "✕" : String(i + 1), "sp-three-n"));
        var h = el("h3"); if (s.href && /^(https?:\/\/|\/)/.test(s.href)) h.append(link(s.title, s.href)); else h.textContent = s.title; top.append(h); li.append(top);
        if (t.helps.length) { var p = el("p", null, "sp-three-helps"); p.append(el("span", "Helps")); t.helps.forEach(function (n) { p.append(el("b", n)); }); li.append(p); }
        else li.append(el("p", t.item.title, "sp-three-helps"));
        var why = String(s.why || ""); li.append(el("p", why.length > 150 ? why.slice(0, 149).replace(/\s+\S*$/, "") + "…" : why, "sp-three-why"));
        var gb = goBlock(s.go, false); if (gb) li.append(gb);
        if (m === "nil") li.append(next(s));
        var pc = placeCard(s);
        if (pc) li.append(button("Show me where", "sp-three-show", function () { showPlace(placeCard(s)); }));
        var tk = tickRow(t.id); tk.setAttribute("data-where", "three"); li.append(tk);
        list.append(li);
      });
    }

    /* ---- the shelves ---------------------------------------------------------------------------------------------------------------------- */
    function tabOf(name) { return $("sp-tab-" + name); }
    function panelOf(name) { return $(SHELVES.filter(function (s) { return s[0] === name; })[0][1]); }
    function shelfOf(node) {
      for (var i = 0; i < SHELVES.length; i++) { var p = $(SHELVES[i][1]); if (p && (p === node || (p.contains && p.contains(node)))) return SHELVES[i][0]; }
      return "";
    }
    function paintShelves() {
      var names = SHELVES.map(function (s) { return s[0]; }).filter(function (n) { return have[n]; });
      var on = names.indexOf(S.shelf) > -1 ? S.shelf : names[0] || "";
      SHELVES.forEach(function (s) {
        var t = tabOf(s[0]), p = $(s[1]), yes = !!have[s[0]];
        if (t) { t.hidden = !yes; t.setAttribute("aria-selected", s[0] === on ? "true" : "false"); t.tabIndex = s[0] === on ? 0 : -1; }
        if (p) p.hidden = s[0] !== on;
        var a = D.querySelector('#sp-rail [data-go="' + s[1] + '"]'); if (a) a.hidden = !yes;
      });
      /* each shelf says how much is on it, as the Atlas panel's rows do */
      SHELVES.forEach(function (s) {
        var t = tabOf(s[0]), p = $(s[1]); if (!t || !p || !have[s[0]]) return;
        var n = shelfCount(s[0], p), tag = t.querySelector(".sp-tab-n"), unit = SHELF_UNIT[s[0]];
        if (!n) { if (tag) tag.remove(); return; }
        if (!tag) { tag = el("span", null, "sp-tab-n"); tag.setAttribute("aria-hidden", "true"); t.append(tag); }
        tag.textContent = unit ? n + " " + (n === 1 ? unit[0] : unit[1]) : String(n); t.setAttribute("data-n", String(n));
      });
      var sec = $("sp-else"); if (sec) sec.hidden = !names.length;
      var grp = $("sp-grp-research"); if (grp) grp.hidden = !names.length;
      all(D.getElementById("sp-rail"), "a.sub:not(.psub)").forEach(function (a) { a.hidden = !have.books; });
    }
    /* what a shelf holds, counted from what is drawn on it (never a figure kept apart from the page) */
    var SHELF_UNIT = { books: ["place", "places"], web: ["site", "sites"], archives: ["archive", "archives"], times: ["moment", "moments"] };
    function shelfCount(name, p) {
      if (name === "books") return all(p, ".lf-stop").length;
      if (name === "web") return all(p, "li[data-access]").length;
      if (name === "archives") return all(p, "li").length;
      if (name === "times") return all(p, "#sp-moments li").length;
      return 0;
    }
    function openShelf(name) { if (!have[name]) return; var f = $("sp-else"); if (f && f.tagName === "DETAILS") f.open = true; S.shelf = name; paintShelves(); }
    function wireTabs() {
      var bar = $("sp-tabs"); if (!bar || bar.raWired) return; bar.raWired = true;
      SHELVES.forEach(function (s) { var t = tabOf(s[0]); if (t) t.addEventListener("click", function () { openShelf(s[0]); }); });
      bar.addEventListener("keydown", function (ev) {
        var names = SHELVES.map(function (s) { return s[0]; }).filter(function (n) { return have[n]; }), i = names.indexOf(S.shelf);
        var to = ev.key === "ArrowRight" ? i + 1 : ev.key === "ArrowLeft" ? i - 1 : ev.key === "Home" ? 0 : ev.key === "End" ? names.length - 1 : null;
        if (to == null || !names.length) return;
        ev.preventDefault(); openShelf(names[(to + names.length) % names.length]); var t = tabOf(S.shelf); if (t) t.focus();
      });
      var free = $("sp-free"); if (free) free.addEventListener("click", function () { S.free = !S.free; paintFree(); });
    }
    function paintFree() {
      var b = $("sp-free"), web = $("sp-web"); if (!b || !web) return;
      b.setAttribute("aria-pressed", S.free ? "true" : "false");
      var hidden = 0;
      all(web, "li[data-access]").forEach(function (li) { var no = S.free && !FREE.test(li.getAttribute("data-access")); li.hidden = no; if (no) hidden++; });
      var say = $("sp-free-say"); if (say) say.textContent = S.free ? (hidden ? hidden + " that may cost money, need a visit or are not checked are hidden." : "Everything here is free or free with an account.") : "";
    }
    function placeBlock(sec, host, cls) {
      var h = sec.querySelector("h3"), k = sec.querySelector(".lf-stop-k"), box = el("section", null, "lf-stop sp-part " + (cls || ""));
      var head = el("div", null, "sp-part-h"); head.append(el("h3", h ? h.textContent : "")); if (k) head.append(el("div", k.textContent, "lf-stop-k"));
      box.append(head); host.append(box); return box;
    }
    /* each place's card is taken apart: the books stay, the rest goes to its own shelf under the place's name */
    function shelveStops(stops) {
      var web = empty("sp-web-places"), arch = empty("sp-arch-places"), times = empty("sp-times-places"), near = empty("sp-near"), q = empty("sp-plan-questions");
      all(stops, ".lf-stop").forEach(function (sec) {
        var name = (sec.querySelector("h3") || {}).textContent || "";
        all(sec, '[data-shelf="near"]').forEach(function (n) { near.append(n); });
        all(sec, '[data-shelf="question"]').forEach(function (n) { var h = n.querySelector("h4"); if (h) h.textContent = "Open question: " + name; q.append(n); });
        var t = all(sec, '[data-shelf="times"]');
        if (t.length) { var tb = placeBlock(sec, times, "sp-part-times"); t.forEach(function (n) { tb.append(n); }); }
        var w = all(sec, '[data-shelf="web"]'), a = all(sec, '[data-shelf="archives"]'), webItems = [];
        a.forEach(function (n) { all(n, "li[data-kind]").forEach(function (li) { if (WEB_KINDS.test(li.getAttribute("data-kind"))) webItems.push(li); }); });
        all(sec, "ul[data-collections]").forEach(function (u) { var h = u.previousElementSibling, d = el("div"); if (h && h.tagName === "H5") d.append(h); d.append(u); w.unshift(d); });
        if (w.length || webItems.length) {
          var wb = placeBlock(sec, web, "sp-part-web");
          if (webItems.length) { var u = el("ul", null, "lf-vols lf-srcs"); webItems.forEach(function (li) { u.append(li); }); wb.append(el("h5", "Family websites and indexes"), u); }
          w.forEach(function (n) { wb.append(n); });
        }
        if (a.length) {
          var ab = placeBlock(sec, arch, "sp-part-arch");
          a.forEach(function (n) {
            all(n, "ul.lf-srcs").forEach(function (u) {
              var lis = [].slice.call(u.children).filter(function (li) { return !li.classList.contains("lf-cat"); }); if (lis.length <= 8) return;
              var d = el("details", null, "sp-more"), rest = el("ul", null, u.className); d.append(el("summary", "And " + (lis.length - 6) + " more"), rest);
              lis.slice(6).forEach(function (li) { rest.append(li); }); u.after(d);
            });
            all(n, "ul.lf-srcs").forEach(function (u) { if (!u.children.length) { var h = u.previousElementSibling; u.remove(); if (h && h.tagName === "H5" && /^Archives and sources/.test(h.textContent)) h.textContent = h.textContent.replace("Archives and sources", "Sources") + ": see Family websites"; } });
            ab.append(n);
          });
        }
      });
    }
    /* the books shelf: every place folds under its own name, so the shelf opens short and is read a place at a time */
    function foldStops(stops) {
      all(stops, ".lf-stop").forEach(function (sec, i) {
        var head = sec.querySelector(".lf-stop-h"), name = (sec.querySelector("h3") || {}).textContent || "";
        if (!head) return;
        var d = el("details", null, "sp-place-fold"); d.open = i === 0;   /* the books are what the reader came for: the first place is open, the others open from their name or the list on the left */
        d.append(el("summary", "Books and where to search: " + name));
        [].slice.call(sec.children).forEach(function (n) { if (n !== head) d.append(n); });
        sec.append(d);
      });
    }
    function drop(node) { if (node && node.parentNode) node.parentNode.removeChild(node); }
    /* the plan's own cards, each to its shelf. `drawn` is what story-todo.js rendered. */
    function shelvePlan(drawn) {
      var where = { desk: "sp-books-desk", near: "sp-books-near", ground: "sp-books-ground", era: "sp-times-era", home: "sp-plan-home", open: "sp-plan-open", write: "sp-plan-write", village: "sp-plan-village", moves: "sp-plan-moves" };
      Object.keys(where).forEach(function (k) { empty(where[k]); });
      /* the plan can be drawn again (the burial grounds arrive later): what the last drawing added to the places' own lists comes off first */
      /* the towns round each place leave its card for «Look nearby» (David, 7 Dec 2026: «they should be under the Look Nearby section»). They are kept in `neighHeld`, so a second drawing finds them */
      all($("sp-stops"), ".lf-stop").forEach(function (st) {
        var nb = st.querySelector(".lf-neigh"); if (!nb) return;
        var h = st.querySelector("h3"), name = h ? h.textContent : "", b = nb.querySelector("summary b");
        if (b && name) b.textContent = b.textContent.replace(/ nearby$/, " near " + name);
        neighHeld.push(nb);
      });
      [$("sp-stops"), $("sp-web-places")].concat(neighHeld).forEach(function (n) { all(n, ".sp-from-plan").forEach(drop); });
      var notes = empty("sp-plan-notes"), today = empty("sp-plan-today"), fine = empty("sp-plan-fine"), caveats = empty("sp-times-note"), namesNote = empty("sp-names-note");
      /* the Orthodox note is read where the books are, not only on the plan shelf: a copy stands at the top of the church books */
      var deskTop = $("sp-books-desk"); if (deskTop) all(drawn, ".sp-todo-note").filter(function (n) { return /^The story says Orthodox/.test(n.textContent); }).forEach(function (n) { deskTop.insertBefore(n.cloneNode(true), deskTop.firstChild); });
      all(drawn, ".sp-todo-note").forEach(function (n) { notes.append(n); });
      /* today's other moves: the first line is «Do these three first», the rest (write, ask, visit) stay as they were */
      var ol = drawn.querySelector(".sp-today");
      if (ol) { var lis = [].slice.call(ol.children); drop(lis[0]); all(ol, ".sp-today-n").forEach(drop); if (ol.children.length) today.append(el("h3", "Write, ask, visit", "sp-todo-h"), ol); }
      all(drawn, ".sp-todo-card").forEach(function (card) { var to = where[card.getAttribute("data-key")]; if (to) $(to).append(card); });
      all(drawn, ".sp-fine").forEach(function (n) { fine.append(n); });
      /* a neighbour the place's own list already shows is not listed twice: what only the plan says of it (a doubtful position, the nearest books in time) goes to that line */
      var listed = Object.create(null); neighHeld.forEach(function (nb) { all(nb, ".lf-neigh-l > li").forEach(function (li) { var a = li.querySelector("a"); if (a && !listed[a.getAttribute("href")]) listed[a.getAttribute("href")] = li; }); });
      all($("sp-books-near"), ".sp-todo-card > ul > li").forEach(function (li) {
        var a = li.querySelector(".sp-todo-t a"), there = a && listed[a.getAttribute("href")]; if (!there) return;
        var why = li.querySelector(".sp-todo-why"), doubt = why && /Position doubtful.*$/.exec(why.textContent || ""), det = li.querySelector(".sp-todo-det"), regs = li.querySelector(".sp-todo-regs");
        if (doubt && !there.querySelector(".lf-doubt")) there.append(el("p", doubt[0], "lf-filed sp-from-plan"));
        /* the books too, only where the place's own line shows none: it had them already, and both were printed */
        if (!there.querySelector(".lf-chips, .lf-gens")) { if (det) there.append(el("p", det.textContent, "lf-filed sp-from-plan")); if (det && regs) { regs.classList.add("sp-from-plan"); there.append(regs); } }
        drop(li);
      });
      all($("sp-books-near"), ".sp-todo-card").forEach(function (c) { if (!c.querySelector("li")) drop(c); });
      /* the nearby places go in the «Look nearby» card, straight under its heading; if the plan drew none, the card is made for them */
      if (neighHeld.length) {
        var nearHost = $("sp-books-near"), card = nearHost && nearHost.querySelector('.sp-todo-card[data-key="near"]');
        if (nearHost && !card) { card = el("section", null, "sp-todo-card k-card"); card.setAttribute("data-key", "near"); card.append(el("h3", "Look nearby")); nearHost.prepend(card); }
        if (card) { var after = card.querySelector("h3"); neighHeld.slice().reverse().forEach(function (nb) { if (after) after.after(nb); else card.prepend(nb); }); }
      }
      /* WHERE TO START in a country the story goes to where the Atlas holds no book: the plan's first stops stand in that place's own card, above its fold, so a place that opens
         closed still says where to begin. The plan can be drawn again: the last drawing's blocks come off first. */
      all($("sp-stops"), ".sp-start").forEach(drop);
      var shown = Object.create(null), shownAt = Object.create(null);
      all($("sp-stops"), ".lf-stop").forEach(function (card) {
        var cc = card.getAttribute("data-cc"), pl = card.getAttribute("data-place"), all0 = ((plan && plan.starts) || []), st = all0.filter(function (x) { return x.cc === cc && x.place === pl; })[0] || all0.filter(function (x) { return x.cc === cc; })[0];   /* a place the plan did not list (a neighbour named in passing) takes its country's list */
        if (!st || !st.items || !st.items.length || card.getAttribute("data-nobooks") !== "1") return;
        /* a source already shown in an earlier card of the same country is not shown again: the card says where it is */
        shown[cc] = shown[cc] || Object.create(null);
        var fresh = st.items.filter(function (it) { return !shown[cc][it.href]; }), box = el("div", null, "sp-start");
        if (fresh.length) {
          var ul = el("ul", null, "sp-start-l");
          box.append(el("h4", "Where to start in " + st.country, "sp-start-h"));
          fresh.forEach(function (it, i) {
            shown[cc][it.href] = 1; shownAt[cc] = shownAt[cc] || pl;
            var li = el("li"), a = el("a", it.title); a.href = it.href; a.rel = "noopener"; a.target = "_blank";
            li.append(a); if (it.first && i === 0) li.append(el("span", "first stop", "sp-todo-tag"));
            if (it.say) li.append(el("div", it.say, "sp-start-why")); if (it.access) li.append(el("div", it.access, "sp-start-acc"));
            ul.append(li);
          });
          box.append(ul);
        }
        if (fresh.length < st.items.length) box.append(el("p", "The other first stops for " + st.country + " are under " + shownAt[cc] + ".", "sp-start-why"));
        var fold = card.querySelector(".sp-place-fold"); if (fold) card.insertBefore(box, fold); else card.append(box);
      });
      /* «the Atlas’s page for the town» and «none of the listed volumes cover your years» are what the place's own card below says: where that card is there, they go */
      var home = plan.anchor && plan.anchor.href;
      if (home && all($("sp-stops"), ".lf-stop a").some(function (a) { return a.getAttribute("href") === home; })) {
        all($("sp-books-desk"), ".sp-todo-card > ul > li").forEach(function (li) {
          var a = li.querySelector(".sp-todo-t a"), tag = li.querySelector(".sp-todo-tag");
          if (a && a.getAttribute("href") === home && ((tag && tag.textContent === "start here") || (li.classList.contains("is-gap") && /^None of the listed volumes/.test(a.textContent)))) drop(li);
        });
      }
      /* an index the websites shelf already lists is listed there, with the plan's words about it */
      var onWeb = Object.create(null); all($("sp-web-places"), "a").forEach(function (a) { if (!onWeb[a.getAttribute("href")]) onWeb[a.getAttribute("href")] = a; });
      all($("sp-books-desk"), ".sp-todo-card > ul > li").forEach(function (li) {
        var a = li.querySelector(".sp-todo-t a"), there = a && onWeb[a.getAttribute("href")], row = there && there.closest && there.closest("li"); if (!row) return;
        all(li, ".sp-todo-why, .sp-todo-det").forEach(function (n) { row.append(el("span", n.textContent, "lf-filed lf-evsay sp-from-plan")); });
        drop(li);
      });
      all($("sp-books-desk"), ".sp-todo-card").forEach(function (c) { if (!c.querySelector("li")) drop(c); });
      var sec = function (k) { return plan.sections.filter(function (s) { return s.key === k; })[0]; };
      /* «no mapped event covers the place» is said nowhere else, so that card stays; a card of events is the places' own lists over again */
      var happening = sec("happening"), quiet = happening && happening.items.length && happening.items.every(function (i) { return i.gap; });
      if (quiet) all(drawn, '.sp-todo-card[data-key="happening"]').forEach(function (c) { $("sp-times-era").append(c); });
      if (happening && !quiet) caveats.append(el("p", "Events are listed under each place whose mapped area they cover. The Atlas can say a place was in the area; it cannot say anyone in your family was harmed.", "sp-fine"));
      /* the names themselves are the census block's, on the same shelf; what the plan adds to them is its advice, said once each */
      var names = sec("names");
      if (names) {
        namesNote.append(el("p", "Where a name is common is a good place to ask about it and to read the parish. It does not show that anyone there is your family.", "sp-fine"));
        var said = Object.create(null);
        names.items.forEach(function (i) { if (i.advice && !said[i.advice]) { said[i.advice] = true; namesNote.append(el("p", i.advice, "sp-fine")); } });
      }
    }
    function planIndex() {
      var host = empty("sp-plan-people"); if (!host || !plan) return;
      var withSteps = entries.filter(function (e) { return e.items.length; });
      if (!withSteps.length) return;
      host.append(el("h3", "Person by person", "sp-todo-h"));
      var ul = el("ul", null, "sp-index");
      withSteps.forEach(function (e) {
        var li = el("li"), b = button("Show on the family", "sp-ghost", function () { select(e, true); show($("sp-who")); e.pick.focus({ preventScroll: true }); });
        b.setAttribute("aria-label", "Show " + e.name + " on the family");
        var n = stepsOf(e.items).length, t = el("span"); t.append(el("b", e.name), D.createTextNode(" · " + n + (n === 1 ? " thing to find" : " things to find")));
        li.append(t, b); ul.append(li);
      });
      host.append(ul);
    }
    function haveShelves() {
      function has(id) { var n = $(id); return !!(n && (n.children.length || (n.textContent || "").trim())); }
      have = Object.create(null);
      if (!places) { have.names = has("sp-namesbox"); return; }
      have.books = has("sp-stops") || has("sp-books-desk");
      have.web = has("sp-web-places"); have.archives = has("sp-arch-places"); have.names = has("sp-namesbox");
      have.times = has("sp-times-places") || has("sp-moments") || has("sp-times-era"); have.plan = true;
    }

    /* a jump between a name and its person opens the shelf first, or chooses the person */
    var wired = false;
    function wire() {
      if (wired) return; wired = true; wireTabs();
      var who = $("sp-who"), names = $("sp-names");
      if (who) who.addEventListener("click", function (ev) { var j = ev.target.closest && ev.target.closest(".lf-jump"); if (j) openShelf("names"); }, true);
      if (names) names.addEventListener("click", function (ev) {
        var j = ev.target.closest && ev.target.closest(".lf-jump"); if (!j) return;
        var no = /\d+/.exec(j.textContent), e = no && entries.filter(function (x) { return x.card.getAttribute("data-no") === no[0]; })[0];
        if (e) select(e, true);
      }, true);
    }

    return {
      /* the page has drawn the story: the tree (already numbered), the place cards, the names and the life block */
      draw: function (graph, parts) {
        wire(); neighHeld = []; g = graph; places = !!parts.here; lifeNode = parts.life || null; plan = null; items = []; shownPerson = undefined;
        if (parts.tree) takeTree(parts.tree); else entries = [];
        empty("sp-fam-more"); empty("sp-three-list");
        ["sp-books-desk", "sp-books-near", "sp-books-ground", "sp-times-era", "sp-times-note", "sp-names-note", "sp-plan-notes", "sp-plan-home", "sp-plan-open", "sp-plan-write", "sp-plan-village", "sp-plan-moves", "sp-plan-today", "sp-plan-people", "sp-plan-fine"].forEach(empty);
        shelveStops(parts.stops); foldStops(parts.stops);
        threeShow(!!places);
        var whose = $("sp-three-for"); if (whose) whose.hidden = true;
        if (places) { var l = $("sp-three-list"); if (l) l.append(el("li", "Working out where to start…", "sp-fine")); var d = $("sp-three-done"); if (d) d.textContent = ""; }
        var who = $("sp-who"); if (who) who.hidden = !(entries.length || places);
        haveShelves(); paintShelves(); paintFree();
        counts();
        var again = current(); if (!S.picked || !again) { S.sel = ""; S.picked = false; S.three = ""; again = subject(); }
        if (again) { S.sel = again.key; entries.forEach(function (x) { var on = x === again; x.pick.setAttribute("aria-pressed", on ? "true" : "false"); x.card.classList.toggle("is-on", on); }); }
        drawWho(again, true);
      },
      /* the plan is worked out (and again when the burial grounds arrive) */
      plan: function (p, drawn) {
        plan = p; var sec = p && p.sections && p.sections.filter(function (s) { return s.key === "people"; })[0]; items = sec ? sec.items : [];
        var more = empty("sp-fam-more"), tree = entries.filter(function (e) { return !e.loose; });
        var hand = assign(tree.map(function (e) { return e.person; }), items);
        tree.forEach(function (e, i) { e.items = hand.by[i]; });
        entries = tree.concat(more ? hand.loose.map(function (it) { return looseEntry(it, more); }) : []);
        shelvePlan(drawn); planIndex(); haveShelves(); paintShelves(); paintFree(); counts(); drawThree();
        if (!p || !p.sections || !p.sections.length) { var l = empty("sp-three-list"); if (l) l.append(el("li", (p && p.notes && p.notes[0]) || "Add a place to the story and the plan fills in.", "sp-fine")); threeShow(!!places); }
        var e = current(); if (!e || (!S.picked && e !== subject())) e = subject();
        if (e) { var same = S.sel === e.key; S.sel = e.key; entries.forEach(function (x) { var on = x === e; x.pick.setAttribute("aria-pressed", on ? "true" : "false"); x.card.classList.toggle("is-on", on); }); drawWho(e, !same); }
      },
      failed: function (msg) { var l = empty("sp-three-list"); if (l) l.append(el("li", msg, "sp-fine")); var n = empty("sp-plan-notes"); if (n) n.append(el("p", msg, "sp-fine")); },
      clear: function () { entries = []; plan = null; items = []; g = null; lifeNode = null; S.sel = ""; S.picked = false; S.three = ""; S.ev = ""; S.marks = Object.create(null); S.mode = "person"; shownPerson = undefined; have = Object.create(null); },
      /* the rail and the numbered boxes lead here */
      reveal: function (node) {
        if (!node) return;
        var e = entries.filter(function (x) { return x.card === node; })[0];
        if (e) { select(e, true); return; }
        var shelf = shelfOf(node); if (shelf) openShelf(shelf);
        var fold = node.querySelector && node.classList && node.classList.contains("lf-stop") ? node.querySelector(".sp-place-fold") : null; if (fold) fold.open = true;
      },
      mode: function (m) { if (m) { S.mode = m; if (o.onPerson) o.onPerson(shownPerson || null, m); } return S.mode; },
      openShelf: openShelf,
      state: S
    };
  }

  var api = Object.assign({ create: create }, pure);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryFamily = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
