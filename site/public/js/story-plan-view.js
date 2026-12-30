/* THE PRINTABLE PLAN FOR A STORY (the story page, /read/, «Print my plan»). David, 30 Dec 2026: «OUR RESEARCH - PRINT OUR PLAN - DO YOU THINK WE CAN DO THE SAME FOR THE
 * STORY, USING SIMILAR LOGIC ON NAMES AND PLACES?». The same sheets as the research page's plan (research-plan-view.js supplies the shell, the ticks, the maps and
 * the print rules), fed from what the story page has already worked out: the people as told, the roadmap, the plan's cards and its letter drafts.
 *
 *   1  cover       who the story is about, the figures, the map of the places in it
 *   2  family      each person as told, and what is still open about them (the questions to ask first)
 *   3  names       the spellings to look for, the other forms of each given name, and what each place was called in the year of the record
 *   4  roadmap     one record at a time, working back: the year, the place, why it matters, what to ask for, where to open it
 *   5  write/visit the plan's cards (at home, at the desk, near the place) and each letter drafted, on its own sheet
 *   6  notes
 *
 * ONLY WHAT WAS RECORDED. A spelling or a form is offered only when its catalogue calls it same, attested or a rule; a «lead» is printed apart and called one.
 * The people are the reader's own words, drawn here on this device and sent nowhere; nothing about them is stored by the Atlas. Everything is drawn with
 * textContent: a name, a place and a draft are text, never markup. */
(function () {
  "use strict";
  var G = typeof window !== "undefined" ? window : globalThis;
  function fold(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ""); }
  function hash(s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function short(h) { try { var u = new URL(h, location.href); return u.host.replace(/^www\./, "") + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, "") : ""); } catch (e) { return String(h || ""); } }
  function safeHref(h) { return /^(https?:\/\/|\/)/.test(String(h || "")); }
  var TYPE = { born: "born", married: "married", moved: "moved", arrived: "arrived", lived: "lived", died: "died", from: "from" };

  function uniq(list) { var seen = {}, out = []; list.forEach(function (x) { var k = fold(x); if (k && !seen[k]) { seen[k] = 1; out.push(x); } }); return out; }
  function nameOf(p) { return String(p.name || "").trim(); }
  function who(p) { return p.me ? "You" : nameOf(p) || (p.label || p.role || "Someone"); }
  function roleOf(p) { return p.me ? "the teller" : String(p.label || p.role || "").replace(/-/g, " "); }
  function evText(e) {
    var w = TYPE[e.type] || e.type || "", y = e.year != null ? (e.approx ? "about " : "") + e.year : "", pl = e.place ? String(e.place).replace(/,.*$/, "") : "";
    return [w, pl ? "in " + pl : "", y].filter(Boolean).join(" ");
  }

  /* the forms of a given name worth searching, as the story reader already resolved them for the person (story-engine: given = { canon, typed, groups: [{ lang, forms, leads }] }):
     what a record or a rule gives first, then (printed apart, and called leads) a few forms never yet seen on a record */
  var PREF = { latin: 0, croatian: 1, italian: 1, german: 1, venetian: 1, hungarian: 1, english: 2 };
  function givenForms(given) {
    if (!given || !given.groups) return null;
    var groups = given.groups.filter(function (x) { return x && x.forms && x.forms.length; }).sort(function (a, b) { return (PREF[a.lang] != null ? PREF[a.lang] : 9) - (PREF[b.lang] != null ? PREF[b.lang] : 9) || String(a.lang).localeCompare(b.lang); });
    var leads = []; given.groups.forEach(function (x) { if (PREF[x.lang] != null && PREF[x.lang] < 2) (x.leads || []).forEach(function (f) { leads.push(f); }); });
    var seen = {}; given.groups.forEach(function (x) { (x.forms || []).forEach(function (f) { seen[fold(f)] = 1; }); });
    leads = uniq(leads).filter(function (f) { return !seen[fold(f)]; }).slice(0, 5);
    return groups.length ? { canon: given.canon, typed: given.typed, groups: groups.slice(0, 7), leads: leads } : null;
  }

  /* what a place was called, with the years: the dated names the Atlas holds, in the order of their years */
  function datedNames(file, name, id, win) {
    var k = fold(name), p = null, i;
    for (i = 0; i < (file.places || []).length; i++) { var q = file.places[i]; if ((id && q.id === id) || fold(q.name) === k) { p = q; break; } }
    if (!p) return [];
    return (p.names || []).filter(function (n) { return /^(attested)$/.test(n.status || "attested") && fold(n.name) !== k; })
      .map(function (n) { var inside = win && (n.from == null || n.from <= win.hi) && (n.to == null || n.to >= win.lo); return { name: n.name, from: n.from, to: n.to, lang: n.lang, inside: !!inside }; })
      .sort(function (a, b) { return (b.inside ? 1 : 0) - (a.inside ? 1 : 0) || (a.from || 0) - (b.from || 0); }).slice(0, 5);
  }
  function span(n) { return n.from != null && n.to != null ? n.from + "\u2013" + n.to : n.from != null ? "from " + n.from : n.to != null ? "until " + n.to : "undated"; }

  /* THE TREE (David, 30 Dec 2026: «Can the plan show a tree?»): the people the story names, in the rows a researcher thinks in: grandparents, parents, you with your brothers,
     sisters and spouse, your children. Drawn as plain SVG so it prints; a parent the story does not name is a dashed box that says so, because that is the first question to ask.
     Only what the reader worked out: g.people (father, mother, grandparents, spouse), the siblings and the others it lists. Which grandparent belongs to which parent is drawn
     only when the story says (parentSide); otherwise the row is just labelled, never guessed. */
  function treeModel(g) {
    var P = g.people || [], f = g.facts || {}, me = P.filter(function (p) { return p.role === "self"; })[0];
    if (!me) return null;
    function box(p, role) {
      var yrs = []; (p.events || []).forEach(function (e) { if (e.year != null && (e.type === "born" || e.type === "died")) yrs.push((e.type === "born" ? "b. " : "d. ") + (e.approx ? "c. " : "") + e.year); });
      return { name: p.me ? "You" : nameOf(p), role: role || roleOf(p), years: uniq(yrs).join(" \u00b7 "), me: !!p.me, side: p.parentSide || p.side || "" };
    }
    var fa = P.filter(function (p) { return p.role === "father"; })[0], mo = P.filter(function (p) { return p.role === "mother"; })[0];
    var rows = { gp: [], par: [], me: [], kids: [] };
    P.filter(function (p) { return /^grand/.test(p.role) && nameOf(p); }).forEach(function (p) { rows.gp.push(box(p)); });
    rows.gp.sort(function (a, b) { return String(a.side).localeCompare(String(b.side)); });
    rows.par.push(fa && nameOf(fa) ? box(fa, me.me ? "your father" : "father") : { name: "Name not given", role: me.me ? "your father" : "father", empty: true });
    rows.par.push(mo && nameOf(mo) ? box(mo, me.me ? "your mother" : "mother") : { name: "Name not given", role: me.me ? "your mother" : "mother", empty: true });
    rows.me.push(box(me));
    var seenN = {}; seenN[fold(who(me))] = 1;
    (f.siblings || []).filter(function (x) { return x && x.name && !/^(his|her|their)\b/i.test(x.label || ""); }).forEach(function (x) { if (seenN[fold(x.name)]) return; seenN[fold(x.name)] = 1; rows.me.push({ name: x.name, role: x.rel || "sibling", years: "" }); });
    var sp = P.filter(function (p) { return p.role === "spouse" && nameOf(p); })[0], spo = null;
    if (sp) { spo = box(sp, "spouse"); }
    (g.others || f.others || []).forEach(function (o) {
      if (!o || !o.name || seenN[fold(o.name)] || o.poss === "his" || o.poss === "her") return;
      if (/^(wife|husband|spouse|partner)$/.test(o.kin) && !spo) { spo = { name: o.name, role: o.kin, years: "" }; seenN[fold(o.name)] = 1; }
      else if (/^(son|daughter|child)$/.test(o.kin)) { seenN[fold(o.name)] = 1; rows.kids.push({ name: o.name, role: o.kin, years: [o.born != null ? "b. " + o.born : "", o.died != null ? "d. " + o.died : ""].filter(Boolean).join(" \u00b7 ") }); }
    });
    if (spo) rows.spouse = spo;
    var named = rows.gp.length + rows.par.filter(function (x) { return !x.empty; }).length + rows.me.length - 1 + rows.kids.length + (spo ? 1 : 0);
    return named >= 1 ? rows : null;
  }
  function treeSvg(kit, rows) {
    var W = 640, BW = 124, BH = 46, GAP = 40, svg = kit.svg;
    var order = [["gp", "Grandparents"], ["par", "Parents"], ["me", "You, and your brothers and sisters"], ["kids", "Children"]].filter(function (r) { return rows[r[0]] && rows[r[0]].length; });
    var H = 22 + order.length * (BH + GAP), s = svg("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img", "aria-label": "The family tree as told" }); s.setAttribute("class", "rp-map");
    s.append(svg("rect", { width: W, height: H, fill: "#fff" }));
    var pos = {};
    function drawBox(b, x, y) {
      var r = svg("rect", { x: x, y: y, width: BW, height: BH, rx: 6, fill: b.empty ? "#fff" : b.me ? "#fbf3dc" : "#fffdf8", stroke: b.me ? "#b8860b" : "#26231e", "stroke-width": b.me ? 2.2 : 1.2 });
      if (b.empty) r.setAttribute("stroke-dasharray", "4 3"); s.append(r);
      var nm = String(b.name || ""), t1 = svg("text", { x: x + BW / 2, y: y + 17, "text-anchor": "middle", "font-size": nm.length > 18 ? 10.5 : 12, "font-weight": 700, fill: b.empty ? "#8a8578" : "#26231e" }); t1.textContent = nm.length > 24 ? nm.slice(0, 23) + "\u2026" : nm; s.append(t1);
      var t2 = svg("text", { x: x + BW / 2, y: y + 30, "text-anchor": "middle", "font-size": 9.5, fill: "#6a655b" }); t2.textContent = [b.role, b.side].filter(Boolean).join(" \u00b7 ").slice(0, 28); s.append(t2);
      if (b.years) { var t3 = svg("text", { x: x + BW / 2, y: y + 41, "text-anchor": "middle", "font-size": 9, fill: "#6a655b" }); t3.textContent = b.years; s.append(t3); }
    }
    order.forEach(function (r, ri) {
      var list = rows[r[0]].slice(), y = 22 + ri * (BH + GAP), cap = svg("text", { x: 4, y: y - 6, "font-size": 8.5, "font-weight": 700, fill: "#8a8578", "letter-spacing": ".08em" }); cap.textContent = r[1].toUpperCase(); s.append(cap);
      if (r[0] === "me" && rows.spouse) list.push(rows.spouse);
      var n = list.length, step = Math.min(BW + 14, (W - 20) / n), x0 = (W - (n - 1) * step - BW) / 2;
      pos[r[0]] = list.map(function (b, i) { var x = x0 + i * step; drawBox(b, x, y); return { x: x, y: y, cx: x + BW / 2 }; });
    });
    function line(x1, y1, x2, y2) { s.append(svg("line", { x1: x1, y1: y1, x2: x2, y2: y2, stroke: "#8a8578", "stroke-width": 1.3 })); }
    function down(from, to) {   /* a bracket from the middle of one row's boxes (the couple) to the box below */
      if (!from || !from.length || !to) return; var a = from[0], b = from[from.length - 1], mx = (a.cx + b.cx) / 2, y1 = a.y + BH, y2 = to.y, ym = y1 + GAP / 2;
      if (from.length > 1) { line(a.cx, y1, a.cx, ym); line(b.cx, y1, b.cx, ym); line(a.cx, ym, b.cx, ym); } else line(a.cx, y1, a.cx, ym);
      line(mx, ym, mx, ym); line(mx, ym, to.cx, ym); line(to.cx, ym, to.cx, y2);
    }
    if (pos.par && pos.me) down(pos.par, pos.me[0]);
    if (pos.me && pos.kids) { var cp = [pos.me[0]]; if (rows.spouse) cp.push(pos.me[pos.me.length - 1]); var mid = (cp[0].cx + cp[cp.length - 1].cx) / 2, ym2 = cp[0].y + BH + GAP / 2; line(cp[0].cx, cp[0].y + BH, cp[0].cx, ym2); if (cp.length > 1) { line(cp[1].cx, cp[1].y + BH, cp[1].cx, ym2); line(cp[0].cx, ym2, cp[1].cx, ym2); } pos.kids.forEach(function (k) { line(Math.min(mid, k.cx), ym2, Math.max(mid, k.cx), ym2); line(k.cx, ym2, k.cx, k.y); }); }
    if (pos.me && rows.spouse) { var sx = pos.me[pos.me.length - 1]; line(pos.me[0].cx + BW / 2, pos.me[0].y + BH / 2, sx.x, sx.y + BH / 2); }
    return s;
  }

  function build(kit, ctx, data) {
    var el = kit.el, g = ctx.g, plan = ctx.plan, rm = plan.roadmap || { steps: [], who: "" }, sid = hash(JSON.stringify(rm.steps.map(function (s) { return s.what + s.year; }))), wrap = el("div");
    function tk(k) { return kit.tick("st:" + sid + ":" + k); }
    var people = (g.people || []).filter(function (p) { return p.me || nameOf(p); });
    var places = []; function place(n, lat, lon, cc) { if (!n || typeof lat !== "number") return; if (!places.some(function (x) { return fold(x.name) === fold(n); })) places.push({ n: places.length + 1, pid: "s" + places.length, name: n, lat: lat, lon: lon, cc: cc }); }
    if (plan.anchor) place(plan.anchor.name, plan.anchor.lat, plan.anchor.lon, plan.anchor.cc);
    rm.steps.forEach(function (s) { place(String(s.name || ""), s.lat, s.lon, s.cc); });
    var letters = []; (plan.sections || []).forEach(function (s) { (s.items || []).forEach(function (i) { if (i.draft) letters.push(i); }); });
    var finds = 0; (plan.sections || []).forEach(function (s) { (s.items || []).forEach(function (i) { if (i.steps) finds += i.steps.length; }); });
    var title = (plan.anchor && plan.anchor.where) || (rm.who ? "the story of " + rm.who : "your story");
    var date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

    /* 1 cover */
    var cover = kit.sheet("sr-cover"); cover.append(el("h1", "", "Research plan"), el("p", "rp-lead", (plan.anchor ? "Starting from " + title : "For " + title) + " \u00b7 " + date + " \u00b7 kept on this device, sent nowhere"));
    var chips = el("div", "rp-chips"); uniq(people.map(function (p) { return who(p); })).slice(0, 18).forEach(function (n) { chips.append(el("span", "rp-chip", n)); }); cover.append(chips);
    var st = el("ul", "rp-stats");
    [[rm.steps.length, rm.steps.length === 1 ? "record on the roadmap" : "records on the roadmap"], [places.length, places.length === 1 ? "place in the story" : "places in the story"], [finds, "things to find, person by person"], [letters.length, letters.length === 1 ? "letter drafted" : "letters drafted"]]
      .forEach(function (x) { var li = el("li", "rp-stat"); li.append(el("b", "", x[0].toLocaleString("en-GB")), el("span", "", x[1])); st.append(li); });
    cover.append(st);
    var how = el("div", "rp-how"); [["1 At home.", " Ask the family the open questions and look for the papers, before you write to anyone."], ["2 The roadmap.", " Work back one record at a time, newest first. Tick each when you have it."], ["3 Write and visit.", " Send the letters, then open the books near the place."]]
      .forEach(function (x) { var d = el("div"); d.append(el("b", "", x[0]), x[1]); how.append(d); });
    cover.append(how);
    if (places.length) { cover.append(el("h3", "", "Where the story goes"), kit.routeMap(places, 640, 330)); var rl = el("ol", "rp-rmlist"); places.forEach(function (q) { var li = el("li"); li.append(el("b", "", q.n + "."), " " + q.name); rl.append(li); }); cover.append(rl); }
    (plan.notes || []).slice(0, 2).forEach(function (n) { cover.append(el("p", "rp-leg", n)); });
    cover.append(kit.footer("Record Atlas \u00b7 recordatlas.org \u00b7 worked out on this device from the Atlas\u2019s own files")); wrap.append(cover);

    /* 2 family as told, and what is still open */
    var fam = kit.sheet("sr-family"); fam.append(kit.head("Part 1", "The family as you told it", "Who the story names, and what it says about each"));
    var tb = el("table"), hr = el("tr"); ["Who", "As told", "What the story says"].forEach(function (x) { hr.append(el("th", "", x)); }); tb.append(hr);
    people.slice(0, 24).forEach(function (p) { var r = el("tr"), evs = (p.events || []).filter(function (e) { return e.year != null || e.place; }).map(evText); r.append(el("td", "", who(p)), el("td", "", roleOf(p)), el("td", "", evs.join("; ") || "nothing yet")); tb.append(r); });
    fam.append(tb);
    var open = []; (plan.sections || []).forEach(function (s) { if (s.key === "people") s.items.forEach(function (i) { (i.unknown || []).forEach(function (u) { open.push([i.title, u]); }); }); });
    if (open.length) { fam.append(el("h3", "", "Ask the family first: what is still open")); var ul = el("ul", "rp-tasks"); open.slice(0, 14).forEach(function (o, i) { ul.append(kit.task("st:" + sid + ":q" + i, [el("b", "", o[0] + ": "), el("span", "", o[1])])); }); fam.append(ul); }
    var home = (plan.sections || []).filter(function (s) { return s.key === "home"; })[0];
    if (home) { fam.append(el("h3", "", "Check at home before you write")); var hu = el("ul", "rp-tasks"); home.items.slice(0, 8).forEach(function (i, n) { hu.append(kit.task("st:" + sid + ":h" + n, [el("b", "", i.title), i.why ? kit.why(" " + i.why) : document.createTextNode("")])); }); fam.append(hu); }
    fam.append(kit.footer("Part 1 \u00b7 the family")); wrap.append(fam);
    var trows = treeModel(g);
    if (trows) { var tr = kit.sheet("sr-tree"); tr.append(kit.head("Part 1", "The family tree", "As the story tells it: a dashed box is someone the story does not name yet")); tr.append(treeSvg(kit, trows)); tr.append(kit.why("Which grandparent belongs to which parent is drawn only where the story says so. Add a name to the story and the box fills in.")); tr.append(kit.footer("Part 1 \u00b7 the tree")); wrap.append(tr); }

    /* 3 names: surnames, given names, places by date */
    var names = kit.sheet("sr-names"); names.append(kit.head("Part 2", "Names to search for", "Every form a clerk might have written"));
    var surs = [], seenS = {}; people.forEach(function (p) { var q = p.surname && typeof p.surname === "object" ? p.surname : null; if (q && q.name && !seenS[fold(q.name)]) { seenS[fold(q.name)] = 1; surs.push(q); } });
    var sshown = 0;
    if (surs.length) {
      names.append(el("h3", "", "Surnames"));
      surs.slice(0, 5).forEach(function (q) {
        var row = el("div", "rp-band"); row.append(el("b", "", q.name + ": "));
        var sp = uniq([q.name].concat(q.spelling || [])); sp.forEach(function (x) { row.append(el("span", "rp-form", x)); });
        if ((q.sounds || []).length) row.append(kit.why(" also worth a try, by sound (not yet seen on a record): " + q.sounds.slice(0, 6).join(", ")));
        names.append(row); sshown++;
      });
      names.append(kit.why("Spellings are those the Atlas holds on a record or by a rule. Case, spaces, hyphens and apostrophes are never a spelling."));
    }
    var gshown = 0, gseen = {};
    var gp = people.map(function (p) { return givenForms(p.given); }).filter(function (f) { if (!f || gseen[fold(f.canon)]) return false; gseen[fold(f.canon)] = 1; return true; });
    if (gp.length) {
      names.append(el("h3", "", "Given names: the same name in the clerk\u2019s language"));
      gp.slice(0, 8).forEach(function (f) {
        var row = el("div", "rp-band"); row.append(el("b", "", (f.typed && fold(f.typed) !== fold(f.canon) ? f.typed + " (as " + f.canon + ")" : f.canon) + ": "));
        f.groups.forEach(function (x) { x.forms.slice(0, 4).forEach(function (form) { var c = el("span", "rp-form", form); c.title = x.lang; row.append(c); }); });
        if (f.leads.length) row.append(kit.why(" also worth a try (not yet seen on a record): " + f.leads.join(", ")));
        names.append(row); gshown++;
      });
    }
    var dn = []; if (data.pnames) { var seenP = {}; places.forEach(function (q) { if (seenP[fold(q.name)]) return; seenP[fold(q.name)] = 1; var win = plan.anchor && plan.anchor.years ? plan.anchor.years : null, ds = datedNames(data.pnames, q.name, plan.anchor && q.name === plan.anchor.name ? String(plan.anchor.href || "").replace(/^.*\/place\/([^/]+)\/?$/, "$1") : "", win); if (ds.length) dn.push([q.name, ds]); }); }
    if (dn.length) { names.append(el("h3", "", "Places: what they were called in the year of the record")); dn.forEach(function (d) { var row = el("div", "rp-band"); row.append(el("b", "", d[0] + ": ")); d[1].forEach(function (n) { var c = el("span", "rp-form", n.name + " (" + span(n) + ")"); if (n.inside) c.style.borderColor = "#b8860b"; row.append(c); }); names.append(row); }); names.append(kit.why("Outlined in gold: in use during the years the story covers. Type the name of the year, not today\u2019s.")); }
    if (!sshown && !gshown && !dn.length) names.append(el("p", "rp-why", "The story gives no surname, no given name the Atlas can match and no place with an older name yet. Add them to the story and this page fills in."));
    names.append(kit.footer("Part 2 \u00b7 names")); wrap.append(names);

    /* 4 roadmap, four records to a sheet */
    for (var c0 = 0; c0 < rm.steps.length; c0 += 4) {
      var rs = kit.sheet("sr-road" + c0), chunk = rm.steps.slice(c0, c0 + 4);
      rs.append(kit.head("Part 3", "The roadmap", rm.who ? "For " + rm.who : "Record by record, newest first", c0 ? "continued" : ""));
      chunk.forEach(function (s, i) {
        var box = el("div", "rp-band"), t = el("div"); t.append(tk("r" + (c0 + i)), document.createTextNode(" "), el("b", "", (s.year != null ? (s.approx ? "about " : "") + s.year + " \u00b7 " : "") + s.what), el("span", "rp-why", "  " + (s.place || ""))); box.append(t);
        if (s.note) box.append(el("p", "rp-why", s.note));
        if (s.learn) box.append(el("p", "", "You will learn: " + s.learn + "."));
        if (s.write) box.append(el("p", "", "Ask for: " + s.write + "."));
        (s.sources || []).slice(0, 2).forEach(function (x, j) { var d = el("div"); d.append(tk("r" + (c0 + i) + "s" + j), document.createTextNode(" "), el("b", "", x.t)); if (safeHref(x.href)) { d.append(document.createTextNode(" "), el("span", "rp-why", short(x.href))); } box.append(d); });
        rs.append(box);
      });
      rs.append(kit.footer("Part 3 \u00b7 the roadmap")); wrap.append(rs);
    }

    /* 5 write, ask, visit: the cards, then each letter */
    var cards = (plan.sections || []).filter(function (s) { return /^(desk|era|village|near|ground|moves|open)$/.test(s.key) && s.items && s.items.length; });
    if (plan.today && plan.today.length || cards.length) {
      var wv = kit.sheet("sr-write"); wv.append(kit.head("Part 4", "Write, ask, visit", "From the place the story starts in"));
      if (plan.today && plan.today.length) { var tu = el("ul", "rp-tasks"); plan.today.forEach(function (t) { tu.append(kit.task("st:" + sid + ":t" + t.n, [el("b", "", t.title + ": "), el("span", "", t.text), safeHref(t.href) ? kit.why("  " + short(t.href)) : document.createTextNode("")])); }); wv.append(tu); }
      cards.slice(0, 4).forEach(function (s) { wv.append(el("h3", "", s.title)); var u = el("ul", "rp-tasks"); s.items.slice(0, 5).forEach(function (i, n) { var kids = [el("b", "", i.title)]; if (i.why) kids.push(kit.why(" " + i.why)); if (i.detail) kids.push(kit.why(" " + i.detail)); var href = i.href || (i.links && i.links[0] && i.links[0].href); if (safeHref(href)) kids.push(kit.why("  " + short(href))); u.append(kit.task("st:" + sid + ":c" + s.key + n, kids)); }); wv.append(u); });
      wv.append(kit.footer("Part 4 \u00b7 write, ask, visit")); wrap.append(wv);
    }
    letters.slice(0, 3).forEach(function (l, i) {
      var ls = kit.sheet("sr-letter" + i); ls.append(kit.head("Letter " + (i + 1), l.title, "A draft in " + ((l.draft && l.draft.language) || "the local language") + ": check the wording before you send"));
      var pre = el("p", "rp-letter", (l.draft && l.draft.text) || ""); pre.style.whiteSpace = "pre-wrap"; pre.style.fontFamily = "Georgia, serif"; pre.style.fontSize = "13.5px"; ls.append(pre);
      var mail = (l.links || []).filter(function (x) { return /^mailto:/.test(x.href); })[0]; if (mail) ls.append(el("p", "rp-why", "Send to: " + mail.href.replace(/^mailto:/, "").split("?")[0]));
      ls.append(kit.footer("Sent on ____ / ____ / ______  \u00b7  Reply due by ____ / ____ / ______")); wrap.append(ls);
    });

    var notes = kit.sheet("sr-notes"); notes.append(kit.head("Part 5", "Notes", "What you found, and who told you"), el("div", "rp-lines"), kit.footer("Part 5 \u00b7 notes")); wrap.append(notes);
    return wrap;
  }

  function open(ctx) {
    var V = G.raPlanView && G.raPlanView.kit; if (!V) return;
    var base = ctx.base || "/", kit = V, root = kit.shell("Research plan for your story", base);
    root.append(kit.el("p", "rp-wait", "Building your plan\u2026"));
    function j(p) { return kit.getJ(p).catch(function () { return null; }); }
    j("place-names.json").then(function (pn) {
      if (!document.getElementById("ra-plan")) return;
      var w = root.querySelector(".rp-wait"); if (w) w.remove();
      root.append(build(kit, ctx, { pnames: pn })); kit.progress();
    }).then(null, function (e) { var w = root.querySelector(".rp-wait"); if (w) w.textContent = "The plan could not be drawn just now."; if (G.console) console.error("story plan view", e); });
  }
  G.raStoryPlanView = { open: open, build: build, hash: hash, givenForms: givenForms, datedNames: datedNames, treeModel: treeModel };
  if (typeof module !== "undefined" && module.exports) module.exports = G.raStoryPlanView;
})();
