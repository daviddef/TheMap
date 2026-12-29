/* THE RESEARCH BRIEF: the first screen of /my-research/, told as a story instead of a dump.
 *
 * David (26 Dec 2026): «my-research needs a total revamp, neatening up, more user friendly, simpler to understand our research. A real story of what
 * we're researching, how the families group, where we're progressing, what's in our list, where our gaps are, where the overlaps are, where we
 * should focus next.»
 *
 * This file is the ARITHMETIC ONLY, kept free of the page so it can be tested in Node (test/research-brief.test.js). It adds no new reading of the
 * marks: it takes what the page already computes (research-synopsis.js `build`, research-todo.js `build`) plus the marks and families, and arranges
 * it into the seven things a person asks, in the order they ask them:
 *   1. the story   (one short paragraph, every sentence a counted fact),
 *   2. the numbers,
 *   3. how the families GROUP (by the family archive each came from),
 *   4. the PROGRESS (what each mark came to, and how much was recorded in each month),
 *   5. the GAPS (searched with no find recorded; books not yet opened in towns with a find; sources that cannot be reached; families with little),
 *   6. the OVERLAPS (places and books more than one family works),
 *   7. what to do NEXT (a ranked short list, each with the first few real examples).
 *
 * ONLY WHAT WAS RECORDED. «Searched» is not «found nothing»; a family with no mark at a place has not been recorded there, which is not the same
 * as having looked. Every sentence below says «recorded» or counts marks, and none says a place or a book is empty.
 *
 * LISTS ARE IN NAME ORDER, not count order (families, places, groups, countries): David reads a count-ordered list as «not sorted». The one ranked
 * list is `next`, and it says it is ranked.
 */
(function (root) {
  "use strict";

  /* what a mark came to, best first: a find beats a search beats «cannot get access», because one family getting in means the book can be read */
  var BEST = ["exhausted", "found", "searched", "written", "blocked", "planned", "noted"];
  var LABEL = { exhausted: "read in full", found: "found something", searched: "searched", written: "written, no reply", blocked: "cannot get access", planned: "to do", noted: "noted" };

  function own(b) { return !!(b && ((b.done && b.done.length) || b.state || b.note)); }
  function stateOf(b) { return (b && b.state) || (b && b.done && b.done.length ? "searched" : "noted"); }
  function kindOf(id) { var i = String(id).indexOf(":"); return i > 0 ? String(id).slice(0, i) : "other"; }
  function words(a, b) { return String(a).localeCompare(String(b)); }
  function byName(f) { return function (a, b) { return words(f(a), f(b)); }; }
  /* a name's family: the catalogue's id when the name (folded: case, accents, spaces, hyphens, apostrophes) is a same / attested / rule form of one, otherwise the folded name itself */
  function familyKeys(rows) {
    var fold = function (t) { return String(t == null ? "" : t).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ""); }, map = {};
    (rows || []).forEach(function (r) { (r.forms || []).forEach(function (f) { if (/^(?:same|attested|rule)$/.test(f[1]) && !map[fold(f[0])]) map[fold(f[0])] = "f:" + r.id; }); if (!map[fold(r.name)]) map[fold(r.name)] = "f:" + r.id; });
    return function (name) { var k = fold(name); return map[k] || "n:" + k; };
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function andList(xs) { return xs.length < 3 ? xs.join(" and ") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]; }
  function fmt(n) { return Number(n).toLocaleString("en-GB"); }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /* a date as far as it is known: «14 September 2026», or «September 2026» when only the month was written */
  function dateSay(iso) { var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(iso || ""); return m ? (m[3] ? (+m[3]) + " " : "") + MONTHS[+m[2] - 1] + " " + m[1] : iso || ""; }
  function longDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? (+m[3]) + " " + MONTHS[+m[2] - 1] + " " + m[1] : iso || ""; }
  function best(states) { for (var i = 0; i < BEST.length; i++) if (states.indexOf(BEST[i]) > -1) return BEST[i]; return "noted"; }

  /* the first few names, then «and N more» */
  function few(names, n) { return names.length <= n ? names.slice() : names.slice(0, n); }

  function build(input) {
    var lines = input.lines || [], marks = input.marks || {}, syn = input.syn || { places: [], sharedPlaces: [], totals: {}, other: {} }, todo = input.todo || null;
    var meta = input.places || {}, slugs = (input.slugs && input.slugs.length) ? input.slugs : lines.map(function (l) { return l.slug; });
    var inScope = {}; slugs.forEach(function (s) { inScope[s] = 1; });
    var fams = lines.filter(function (l) { return inScope[l.slug]; });
    var nameOf = {}; fams.forEach(function (l) { nameOf[l.slug] = l.name === "My research so far" ? "Research Names" : l.name; });

    /* ---- every mark with work by a chosen family: its best state, who touched it, and when ---- */
    var rows = [], famMarks = {}, famStates = {}, months = {}, firstDay = "", lastDay = "";
    fams.forEach(function (l) { famMarks[l.slug] = 0; famStates[l.slug] = {}; });
    Object.keys(marks).forEach(function (id) {
      var m = marks[id] || {}, mine = fams.filter(function (l) { return own(m.by && m.by[l.slug]); });
      if (!mine.length) return;
      var st = mine.map(function (l) { return stateOf(m.by[l.slug]); });
      var row = { id: id, kind: kindOf(id), title: m.t || id, where: m.where || "", slugs: mine.map(function (l) { return l.slug; }), state: best(st), since: "", note: "", href: m.href || "" };
      mine.forEach(function (l) {
        var b = m.by[l.slug]; famMarks[l.slug]++;
        famStates[l.slug][stateOf(b)] = (famStates[l.slug][stateOf(b)] || 0) + 1;
        if (b.since) {
          var mo = b.since.slice(0, 7); months[mo] = (months[mo] || 0) + 1;
          if (!firstDay || b.since < firstDay) firstDay = b.since;
          if (!lastDay || b.since > lastDay) lastDay = b.since;
          if (stateOf(b) === row.state && b.since > row.since) { row.since = b.since; row.note = b.note || ""; }
        }
      });
      rows.push(row);
    });

    /* ---- 2. the numbers and 4. the outcome of every mark ---- */
    var outcome = {}; BEST.forEach(function (s) { outcome[s] = 0; });
    rows.forEach(function (r) { outcome[r.state]++; });
    var ccs = {}, ccPlaces = {};
    syn.places.forEach(function (p) { var c = (meta[p.pid] || {}).country; if (c) { ccs[c] = 1; (ccPlaces[c] = ccPlaces[c] || []).push(p.pid); } });
    var numbers = {
      families: fams.length, places: syn.places.length, countries: Object.keys(ccs).length, marks: rows.length,
      books: (syn.totals && syn.totals.books) || 0, pages: (syn.totals && syn.totals.pages) || 0,
      found: outcome.found + outcome.exhausted, searched: outcome.searched, blocked: outcome.blocked, written: outcome.written, planned: outcome.planned, noted: outcome.noted,
      /* LETTERS WITH NO REPLY, counted once, the way the list «by what to do» counts them (a mark set to «written» by any chosen family, and the archives' and your own sent letters) */
      letters: todo ? todo.wait.length : outcome.written
    };
    var progress = {
      outcome: BEST.filter(function (s) { return outcome[s]; }).map(function (s) { return { state: s, label: LABEL[s], n: outcome[s] }; }),
      months: Object.keys(months).sort().map(function (k) { return { month: k, n: months[k] }; }),
      from: firstDay, to: lastDay,
      /* the newest finds: a mark whose best state is a find, newest first, with the family and the note it was recorded with */
      latest: rows.filter(function (r) { return (r.state === "found" || r.state === "exhausted") && r.since; })
        .sort(function (a, b) { return words(b.since, a.since) || words(a.title, b.title); }).slice(0, 5)
        .map(function (r) { return { id: r.id, title: r.title, where: r.where, since: r.since, note: r.note, href: r.href, families: r.slugs.map(function (s) { return nameOf[s]; }).sort(words) }; })
    };

    /* ---- 3. how the families group: by the family archive each came from; a family with none is «started here» ---- */
    var groupsBy = {};
    fams.forEach(function (l) {
      var as = (l.archives && l.archives.length) ? l.archives : [{ id: "own", name: "Started in this browser", url: "" }];
      as.forEach(function (a) { var g = groupsBy[a.id] || (groupsBy[a.id] = { id: a.id, name: a.name || a.id, url: a.url || "", slugs: [] }); g.slugs.push(l.slug); });
    });
    var groups = Object.keys(groupsBy).map(function (k) {
      var g = groupsBy[k], set = {}; g.slugs.forEach(function (s) { set[s] = 1; });
      var mine = rows.filter(function (r) { return r.slugs.some(function (s) { return set[s]; }); });
      var per = {}; mine.forEach(function (r) {
        var st = []; var mk = marks[r.id].by; g.slugs.forEach(function (s) { if (own(mk && mk[s])) st.push(stateOf(mk[s])); });
        var b = best(st); per[b] = (per[b] || 0) + 1;
      });
      var pls = syn.places.filter(function (p) { return p.slugs.some(function (s) { return set[s]; }); }).map(function (p) { return p.name; }).sort(words);
      return {
        id: g.id, name: g.name, url: g.url,
        families: g.slugs.map(function (s) { return nameOf[s]; }).sort(words), slugs: g.slugs.slice(),
        marks: mine.length, found: (per.found || 0) + (per.exhausted || 0), searched: per.searched || 0, blocked: per.blocked || 0, other: (per.written || 0) + (per.planned || 0) + (per.noted || 0),
        places: pls
      };
    }).sort(function (a, b) { return (a.id === "own" ? 1 : 0) - (b.id === "own" ? 1 : 0) || words(a.name.replace(/^The\s+/i, ""), b.name.replace(/^The\s+/i, "")); });

    /* ---- where in the world: places by country, in country-code order for the page to name ---- */
    var countries = Object.keys(ccPlaces).sort().map(function (c) { return { cc: c, places: ccPlaces[c].length }; });

    /* ---- 6. the overlaps ---- */
    var shared = (syn.sharedPlaces || []).map(function (p) { return { pid: p.pid, name: p.name, families: p.slugs.map(function (s) { return nameOf[s]; }).sort(words), books: p.sharedBooks.length }; }).sort(byName(function (p) { return p.name; }));
    var sharedBooks = [];
    (syn.places || []).forEach(function (p) {
      p.sharedBooks.forEach(function (r) { sharedBooks.push({ id: r.id, title: r.title, pid: p.pid, town: p.name, href: r.href, families: Object.keys(r.lines).map(function (s) { return nameOf[s]; }).sort(words) }); });
    });
    sharedBooks.sort(byName(function (b) { return b.town + " " + b.title; }));
    var overlaps = { places: shared, books: sharedBooks, placeCount: shared.length, bookCount: sharedBooks.length };

    /* ---- 5. the gaps ---- */
    var quiet = [];
    (syn.places || []).forEach(function (p) {
      var any = 0, found = 0;
      p.rows.forEach(function (r) { Object.keys(r.lines).forEach(function (s) { var st = r.lines[s].state; if (st === "found" || st === "exhausted") found++; else if (st === "searched" || (!st && r.lines[s].ownPages)) any++; }); });
      if (any && !found) quiet.push({ pid: p.pid, name: p.name, searched: any });
    });
    quiet.sort(byName(function (q) { return q.name; }));
    var blocked = rows.filter(function (r) { return r.state === "blocked"; }).map(function (r) { return { id: r.id, title: r.title, since: r.since, note: r.note, href: r.href, families: r.slugs.map(function (s) { return nameOf[s]; }).sort(words) }; }).sort(byName(function (r) { return r.title; }));
    var unmarked = [];
    if (todo && todo.near) {
      var by = {};
      todo.near.books.forEach(function (b) { var x = by[b.pid] || (by[b.pid] = { pid: b.pid, town: b.town, n: 0, first: null }); x.n++; if (!x.first) x.first = b; });
      Object.keys(by).forEach(function (k) { unmarked.push(by[k]); });
      (todo.near.big || []).forEach(function (b) { unmarked.push({ pid: b.pid, town: b.town, n: b.count, first: null, big: true }); });
      (todo.near.unlisted || []).forEach(function (b) { var x = by[b.pid]; if (x) x.n += b.count; else unmarked.push({ pid: b.pid, town: b.town, n: b.count, first: null, unlisted: true }); });
      unmarked.sort(byName(function (u) { return u.town; }));
    }
    /* ONE FAMILY, NOT ONE SPELLING (David, 29 Dec 2026: «why would Defranceski show in that list, when there is plenty on the name, only maybe the spelling is different?»). Lines whose names are the
       same family in the Atlas's own catalogue (surname-families.json: forms marked same, attested or a rule; a typography or accent difference is never a spelling) are counted together, so a spelling
       with two marks is not "little recorded" when its family has forty. The family is listed once, under the line with the most marks. */
    var famKey = familyKeys(input.families);
    function oneFamily(keep) {
      var g = {}, order = [];
      fams.forEach(function (l) { var k = famKey(nameOf[l.slug]); if (!g[k]) { g[k] = { marks: 0, found: false, best: l, lines: 0 }; order.push(k); } var o = g[k]; o.marks += famMarks[l.slug]; o.lines++; if (famStates[l.slug].found || famStates[l.slug].exhausted) o.found = true; if (famMarks[l.slug] > famMarks[o.best.slug]) o.best = l; });
      return order.map(function (k) { return g[k]; }).filter(keep).map(function (o) { return { slug: o.best.slug, name: nameOf[o.best.slug], marks: o.marks }; }).sort(byName(function (f) { return f.name; }));
    }
    var thin = oneFamily(function (o) { return o.marks > 0 && o.marks <= 3; });
    var findless = oneFamily(function (o) { return o.marks > 0 && !o.found; });
    var unmarkedBooks = unmarked.reduce(function (n, u) { return n + u.n; }, 0);
    var gaps = { quiet: quiet, blocked: blocked, unmarked: unmarked, unmarkedBooks: unmarkedBooks, thin: thin, findless: findless };

    /* ---- 7. what to do next: ranked, only what applies, each with the first few real examples ---- */
    var next = [];
    var sendN = todo ? todo.send.length : 0, listN = todo ? todo.todo.length : 0, waitN = todo ? todo.wait.length : 0;
    if (listN) next.push({ id: "list", n: listN, title: "Work through your to-do list", why: plural(listN, "mark is") + " set to «to do», in the order you added " + (listN === 1 ? "it" : "them") + ".", examples: few(todo.todo.map(function (r) { return r.title + (r.town ? " (" + r.town + ")" : ""); }), 3), go: "todo" });
    if (sendN) next.push({ id: "send", n: sendN, title: "Send the letters you have drafted or planned", why: plural(sendN, "letter") + " to an archive " + (sendN === 1 ? "is" : "are") + " drafted or on the list and not yet sent.", examples: few(todo.send.map(function (e) { return e.inst; }), 3), go: "errands" });
    if (todo && todo.near.books.length) {
      var towns = {}; todo.near.books.forEach(function (b) { towns[b.pid] = b.town; });
      next.push({ id: "open", n: todo.near.books.length, title: "Open the next books in towns where you have already found something", why: plural(todo.near.books.length, "book") + " in " + plural(Object.keys(towns).length, "town") + " " + (todo.near.books.length === 1 ? "has" : "have") + " no mark yet. The ones nearest in years to a find come first.",
        examples: few(todo.near.books.map(function (b) { return b.t + " (" + b.town + ")"; }), 3), go: "todo", href: todo.near.books[0].pid ? "place/" + todo.near.books[0].pid + "/" : "" });
    }
    if (waitN) next.push({ id: "wait", n: waitN, title: "Follow up the letters with no reply", why: plural(waitN, "letter") + " " + (waitN === 1 ? "has" : "have") + " been sent or marked «written» and nothing is recorded back. The oldest come first.", examples: few(todo.wait.map(function (e) { return e.inst + (e.sent ? " (" + dateSay(e.sent) + ")" : ""); }), 3), go: "todo" });
    if (blocked.length) next.push({ id: "blocked", n: blocked.length, title: "Find another way in to the sources you cannot reach", why: plural(blocked.length, "source") + " " + (blocked.length === 1 ? "is" : "are") + " marked «cannot get access»: a sign-in, a fee or a restriction. Another route, or a letter, may open " + (blocked.length === 1 ? "it" : "them") + ".", examples: few(blocked.map(function (r) { return r.title; }), 3), go: "todo" });
    if (quiet.length) next.push({ id: "quiet", n: quiet.length, title: "Try other spellings where a search recorded no find", why: plural(quiet.length, "place") + " " + (quiet.length === 1 ? "has" : "have") + " searches recorded and no find. A name written another way, or a neighbouring parish, is the usual reason.", examples: few(quiet.map(function (q) { return q.name; }), 3), go: "names", href: "your-name/" });
    next.forEach(function (x, i) { x.rank = i + 1; });

    /* ---- 1. the story: every sentence a counted fact ---- */
    var story = [];
    var fw = plural(numbers.families, "family", "families");
    var arch = groups.filter(function (g) { return g.id !== "own"; }).length;
    var topCc = countries.slice().sort(function (a, b) { return b.places - a.places || words(a.cc, b.cc); })[0];
    var s1 = numbers.families === 1 ? "You are following " + nameOf[fams[0].slug] : "You are following " + fw + (arch ? ", from " + plural(arch, "family archive") : "");
    if (numbers.places) s1 += ", across " + plural(numbers.places, "place") + (numbers.countries ? " in " + plural(numbers.countries, "country", "countries") : "");
    story.push(s1 + ".");
    if (numbers.marks) {
      var s2 = (progress.from ? "Since " + longDate(progress.from) + " " : "So far ") + "you have recorded work on " + fmt(numbers.marks) + (numbers.marks === 1 ? " book, register or source" : " books, registers and sources") + ": " + fmt(numbers.found) + " found something, " + fmt(numbers.searched) + " " + (numbers.searched === 1 ? "was" : "were") + " searched with no find recorded";
      if (numbers.blocked) s2 += ", " + fmt(numbers.blocked) + " cannot be reached";
      if (numbers.letters) s2 += ", and " + plural(numbers.letters, "letter") + " " + (numbers.letters === 1 ? "has" : "have") + " no reply yet";
      story.push(s2 + ".");
    } else story.push("Nothing has been marked yet. Open a place, mark the books you looked at, and this page will tell the story of them.");
    if (numbers.pages) story.push(fmt(numbers.pages) + " pages have been read for a named family.");
    if (overlaps.placeCount) {
      var multi = shared.slice().sort(function (a, b) { return b.families.length - a.families.length || words(a.name, b.name); }).slice(0, 3).map(function (p) { return p.name; });
      story.push(plural(overlaps.placeCount, "place") + " " + (overlaps.placeCount === 1 ? "is" : "are") + " worked by more than one family (the busiest: " + andList(multi) + ")" + (overlaps.bookCount ? ", and " + plural(overlaps.bookCount, "book") + " " + (overlaps.bookCount === 1 ? "has" : "have") + " been touched by more than one, so reading " + (overlaps.bookCount === 1 ? "it" : "them") + " once can serve several" : "") + ".");
    }
    var gapBits = [];
    if (quiet.length) gapBits.push(plural(quiet.length, "place") + " with searches and no find recorded");
    if (unmarkedBooks) gapBits.push(fmt(unmarkedBooks) + (unmarkedBooks === 1 ? " book" : " books") + " not yet marked in " + plural(unmarked.length, "town") + " where you found something");
    if (thin.length) gapBits.push(plural(thin.length, "family", "families") + " with three marks or fewer");
    if (blocked.length) gapBits.push(plural(blocked.length, "source") + " that cannot be reached");
    if (gapBits.length) story.push("The gaps: " + andList(gapBits) + ".");
    if (next.length) story.push("Start with: " + next[0].title.charAt(0).toLowerCase() + next[0].title.slice(1) + (next[0].examples.length ? ", first " + next[0].examples[0] : "") + ".");

    return { scope: fams.map(function (l) { return { slug: l.slug, name: nameOf[l.slug] }; }), numbers: numbers, story: story, groups: groups, countries: countries, progress: progress, gaps: gaps, overlaps: overlaps, next: next, topCountry: topCc ? topCc.cc : "", longDate: longDate };
  }

  /* ---- WHERE TO VISIT (David, 26 Dec 2026: «showing where to visit, including churches, graveyards, etc»). The place files already carry the churches the Atlas
     knows near a town (from Wikidata, with the distance from the town centre) and the graveyards OpenStreetMap maps (many unnamed). This arranges them, town by
     town, nearest first; it adds nothing to either list and says nothing about who is buried or baptised where. ---- */
  var KEEP = 6;
  function osmObject(id) { var m = /^([nwr])(\d+)$/.exec(String(id || "")); return m ? "https://www.openstreetmap.org/" + ({ n: "node", w: "way", r: "relation" })[m[1]] + "/" + m[2] : ""; }
  function mapLink(y, x) { return typeof y === "number" && typeof x === "number" ? "https://www.openstreetmap.org/?mlat=" + y + "&mlon=" + x + "#map=17/" + y + "/" + x : ""; }
  function wikidata(q) { return /^Q\d+$/.test(String(q || "")) ? "https://www.wikidata.org/wiki/" + q : ""; }
  function nearest(a, b) { return (a.km == null ? 1e9 : a.km) - (b.km == null ? 1e9 : b.km) || words(a.name, b.name); }
  function visit(input) {
    var towns = (input.places || []).map(function (p) {
      var ch = (p.parishes || []).filter(function (c) { return c && c.n; }).map(function (c) { return { name: String(c.n), km: c.km, wikidata: wikidata(c.q), map: mapLink(c.y, c.x), y: c.y, x: c.x }; }).sort(nearest);
      var gr = (p.graves || []).filter(function (g) { return g; }).map(function (g) { return { name: g.n ? String(g.n) : "Graveyard (no name listed)", named: !!g.n, km: g.km, osm: osmObject(g.id), map: mapLink(g.y, g.x), y: g.y, x: g.x }; }).sort(nearest);
      return { pid: p.pid, name: p.name, cc: p.cc, y: p.y, x: p.x, found: !!p.found, nChurches: ch.length, nGraveyards: gr.length, churches: ch.slice(0, KEEP), graveyards: gr.slice(0, KEEP) };
    }).filter(function (t) { return t.nChurches || t.nGraveyards; });
    towns.sort(byName(function (t) { return t.name; }));
    return { towns: towns, found: towns.filter(function (t) { return t.found; }), others: towns.filter(function (t) { return !t.found; }), churches: towns.reduce(function (n, t) { return n + t.nChurches; }, 0), graveyards: towns.reduce(function (n, t) { return n + t.nGraveyards; }, 0) };
  }

  /* ---- SOURCES BY COUNTRY: the national archives and libraries the Atlas lists for each country the research is in, and what you have marked at each. A
     source you have not marked is «not yet marked», never «nothing there». The regional archives are counted, not listed (hundreds), and the country's own page holds them. ---- */
  var NATIONAL = { "national-archive": 1, "national-library": 1 };
  function sourcesByCountry(input) {
    var marks = input.marks || {}, slugs = input.slugs || [], byCc = {};
    (input.places || []).forEach(function (p) { if (!p.cc) return; var c = byCc[p.cc] || (byCc[p.cc] = { cc: p.cc, places: 0, marks: 0, national: [], regional: 0, listed: 0 }); c.places++; c.marks += p.marks || 0; });
    (input.providers || []).forEach(function (pr) {
      (pr.countries || []).forEach(function (cc) {
        var c = byCc[cc]; if (!c) return; c.listed++;
        if (pr.kind === "regional-archive") c.regional++;
        if (!NATIONAL[pr.kind]) return;
        var m = marks["source:" + pr.id], st = [];
        if (m && m.by) slugs.forEach(function (sl) { if (own(m.by[sl])) st.push(stateOf(m.by[sl])); });
        c.national.push({ id: pr.id, name: pr.name, url: pr.url || "", kind: pr.kind, state: st.length ? best(st) : "" });
      });
    });
    var out = Object.keys(byCc).map(function (k) { var c = byCc[k]; c.national.sort(byName(function (x) { return x.name; })); c.marked = c.national.filter(function (x) { return x.state; }).length; return c; });
    return out.sort(byName(function (c) { return c.cc; }));
  }

  var api = { build: build, visit: visit, sourcesByCountry: sourcesByCountry, LABEL: LABEL, BEST: BEST, longDate: longDate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.raBrief = api;
})(typeof window !== "undefined" ? window : globalThis);
