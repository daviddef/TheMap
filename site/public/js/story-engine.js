/* THE STORY ENGINE: what the Atlas can say about "my great-grandfather Mirko came from Gallignana to Hamilton around 1905".

   One engine, three front doors: the guided start in the home page's drawer (story-drawer.js), the guided Ask on /read/ (story-guide.js)
   and the story page (story-page.js). It reads a story out of free text, finds the places and years in it, says who held the
   ground in each year, builds a short plan of the registers and sources to look at first, and can turn the plan into a research family.

   It is DRAWN FROM THE ATLAS'S OWN FILES, in the browser. There is no model, no account and nothing is sent or saved: the place index,
   the place's own file, the region's era table, the mortality events and the provider catalogue are fetched from this site and read
   here. So every line of the plan names a register the Atlas holds, a year the Atlas dates, or a source in its catalogue, and a gap
   says "the Atlas lists none", never "there is none".

   Classic script (no module) so the tests can evaluate it; the helpers are pure and exported through module.exports. They lean on
   atlas-summary.js (fold, eraAt, flagAt, volumesCovering, aroundYear, eventsAt, buildGiven, givenIn), which must load first. The DOM
   is built with textContent only: nothing typed here, and no text in a data file, is parsed as markup. */
(function () {
  "use strict";

  /* In the browser the helpers are on window; the tests hand them in as module.deps.summary. */
  var S = (typeof module !== "undefined" && module.exports) ? module.deps.summary : window.raAtlasSummary;

  /* ---- pure helpers ------------------------------------------------------------------------------------------------ */

  var YEAR_MIN = 1400, YEAR_MAX = 2026;

  /* A year typed in a box: a whole number in range, else null. */
  function toYear(v) {
    var m = /^\s*([0-9]{4})\s*$/.exec(String(v == null ? "" : v));
    if (!m) return null;
    var n = Number(m[1]);
    return n >= YEAR_MIN && n <= YEAR_MAX ? n : null;
  }

  /* Places to offer for what has been typed so far. A row answers to its name and to its older names (`q`, folded, space-joined).
     Prefix first, then a word that starts the text; within each, the places the Atlas holds most for, then by name, so the order
     does not jump about as letters are added. At most `max`. */
  function suggest(rows, text, max) {
    var t = S.fold(text);
    if (t.length < 2) return [];
    var a = [], b = [];
    rows.forEach(function (r) {
      var n = S.fold(r.n), q = r.q ? S.fold(r.q) : "";
      if (n.indexOf(t) === 0) a.push({ r: r, via: null });
      else if (q && (q.indexOf(t) === 0 || (" " + q).indexOf(" " + t) > -1)) a.push({ r: r, via: q });
      else if ((" " + n).indexOf(" " + t) > -1) b.push({ r: r, via: null });
    });
    function rank(x, y) { return (y.r.c || 0) - (x.r.c || 0) || (y.r.v || 0) - (x.r.v || 0) || String(x.r.n).localeCompare(String(y.r.n)) || String(x.r.cc).localeCompare(String(y.r.cc)); }
    return a.sort(rank).concat(b.sort(rank)).slice(0, max || 8);
  }

  /* The years to look in, as {birth:[a,b], marriage:[a,b]|null, death:[a,b]|null, guessed:bool}, or null when nothing is known. With a
     birth year the window is that year give or take one. Without one, a person who left in `left` was most likely 15 to 45 years old
     (said so on the page, never presented as known). */
  function windows(left, born) {
    if (born != null) {
      return { guessed: false, birth: [born - 1, born + 1], marriage: [born + 16, Math.min(born + 50, YEAR_MAX)], death: [born, Math.min(born + 100, YEAR_MAX)] };
    }
    if (left != null) {
      return { guessed: true, birth: [left - 45, left - 15], marriage: [left - 35, Math.min(left + 5, YEAR_MAX)], death: [left - 45, Math.min(left + 60, YEAR_MAX)] };
    }
    return null;
  }

  /* Volumes of a kind ("b" births and baptisms, "m" marriages, "d" burials and deaths) that hold THAT KIND in years overlapping a window, in date order. A bundle is
     read by the years written after each kind in its title (spansOf), so a book whose marriages reach a window is not offered for births that do not. */
  function volumesFor(cols, kind, w) {
    return (cols || []).filter(function (c) { return (c.kinds || []).indexOf(kind) > -1 && (!w || spansOf(c, kind).some(function (x) { return x[0] <= w[1] && x[1] >= w[0]; })); })
      .sort(function (x, y) { return x.from - y.from || x.to - y.to || String(x.title).localeCompare(String(y.title)); });
  }

  /* WHICH BOOKS TO OPEN FIRST. David: «this whole "every volume the atlas lists"… cant we suggest some key ones for the periods were looking at». */
  var BOOK_WORD = { b: "Births", m: "Marriages", d: "Deaths" };
  /* The years a book holds records of one kind. A bundle («Births (Rođeni) 1887-1890 Marriages (Vjenčani) 1878-1907») is filed under one span, which would
     claim its births back to 1878, so the years written after the kind in its title are read first; only a title without them falls back to the span. */
  function spansOf(c, kind) {
    var out = [], one = "\\d{4}(?:\\s*[-\u2013]\\s*\\d{4})?", re = new RegExp(BOOK_WORD[kind] + "(?:\\s*\\([^)]*\\))?\\s+(" + one + "(?:\\s*[,;]\\s*" + one + ")*)", "g"), m, t = String(c.title || "");
    while ((m = re.exec(t))) m[1].split(/\s*[,;]\s*/).forEach(function (p) { var y = p.match(/\d{4}/g); out.push([+y[0], +(y[1] || y[0])]); });
    if (out.length) return out;
    return (c.kinds || []).indexOf(kind) > -1 && typeof c.from === "number" ? [[c.from, c.to || c.from]] : [];
  }
  /* A bundle is filed under one span for all its kinds: where its title writes years after each kind and none of them meets the window, that is said. */
  function titleMisses(title, w) {
    var spans = ["b", "m", "d"].reduce(function (a, k) { return a.concat(spansOf({ title: title }, k)); }, []);
    return spans.length && !spans.some(function (x) { return x[0] <= w[1] && x[1] >= w[0]; }) ? "(by its title, nothing in " + w[0] + "\u2013" + w[1] + ")" : "";
  }
  /* the years of one kind a book has inside a window, from the years written after that kind in its title */
  function inYears(c, kind, w) {
    var lo = null, hi = null;
    spansOf(c, kind).forEach(function (x) { var a = Math.max(w[0], x[0]), b = Math.min(w[1], x[1]); if (b >= a) { lo = lo == null ? a : Math.min(lo, a); hi = hi == null ? b : Math.max(hi, b); } });
    return lo == null ? null : [lo, hi];
  }
  /* what a book has of one generation's years, and what it has not: a book listed for marriages is never read as having the births */
  function coverSay(c, gen) {
    function say(a) { return a[0] === a[1] ? String(a[0]) : a[0] + "\u2013" + a[1]; }
    var b = inYears(c, "b", gen.born), m = inYears(c, "m", gen.married);
    return (b ? "Births in these years: " + say(b) : "No births " + say(gen.born)) + " \u00b7 " + (m ? "marriages: " + say(m) : "no marriages " + say(gen.married));
  }
  /* What the story needs a book for: each date it tells, or else the kinds and years of this stop. */
  function bookNeeds(dated, kinds, win) {
    function years(a, b) { return a === b ? String(a) : a + "\u2013" + b; }
    if (dated && dated.length) return dated.map(function (d) {
      return { kind: d.kind === "c" ? "b" : d.kind, from: d.from, to: d.to, back: d.kind === "b", say: d.kind === "c" ? "the child\u2019s birth in " + years(d.from, d.to) : (d.kind === "m" ? "marriages " : "births ") + years(d.from, d.to) };
    });
    if (!win) return [];
    var end = Math.max(win[0], Math.min(win[1], new Date().getFullYear()));   /* a stay told from 2015 is not asked for books of 2030 */
    return (kinds && kinds.length ? kinds : ["b", "m", "d"]).map(function (k) { return { kind: k, from: win[0], to: end, back: k === "b" && win[1] - win[0] <= 12, say: BOOK_WORD[k].toLowerCase() + " " + years(win[0], end) }; });
  }
  /* For each need the book that covers most of it (then the narrowest); the needs nothing reaches; and for a birth nothing reaches, the generation before. */
  function keyBooks(cols, needs) {
    var picks = [], gaps = [], latest = {};
    cols = (cols || []).filter(Boolean);
    ["b", "m", "d"].forEach(function (k) { cols.forEach(function (c) { spansOf(c, k).forEach(function (s) { if (!(latest[k] >= s[1])) latest[k] = s[1]; }); }); });
    function best(kind, a, b) {
      return cols.map(function (c) {
        var over = 0, size = 0, lo = null, hi = null;
        spansOf(c, kind).forEach(function (s) { size += s[1] - s[0] + 1; var x = Math.max(a, s[0]), y = Math.min(b, s[1]); if (y >= x) { over += y - x + 1; lo = lo == null ? x : Math.min(lo, x); hi = hi == null ? y : Math.max(hi, y); } });
        return { c: c, over: over, size: size, lo: lo, hi: hi };
      }).filter(function (x) { return x.over > 0; }).sort(function (x, y) { return y.over - x.over || x.size - y.size || x.c.from - y.c.from; })[0];
    }
    function add(x, why) { var p = picks.filter(function (q) { return q.c === x.c; })[0]; if (!p) picks.push(p = { c: x.c, why: [] }); if (p.why.indexOf(why) < 0) p.why.push(why); }
    needs.forEach(function (n) {
      var x = best(n.kind, n.from, n.to);
      if (!x) gaps.push(n); else add(x, n.say + (x.lo > n.from || x.hi < n.to ? " (it has " + (x.lo === x.hi ? x.lo : x.lo + "\u2013" + x.hi) + ")" : ""));
    });
    gaps.forEach(function (n) {
      if (!n.back) return;
      var p = best("b", n.from - 45, n.to - 18), m = best("m", n.from - 25, n.to);
      var why = "a generation back: their parents\u2019 births, about " + (n.from - 45) + "\u2013" + (n.to - 18), rest = p && p.hi < n.to - 18 ? best("b", p.hi + 1, n.to - 18) : null;
      if (p) add(p, why); if (rest) add(rest, why);   /* one book rarely holds a whole generation: the one that carries on from it comes too */
      if (m) add(m, "a generation back: their parents\u2019 marriage, about " + (n.from - 25) + "\u2013" + n.to);
    });
    return { picks: picks.slice(0, 5), gaps: gaps, latest: latest };
  }

  /* EVERY BOOK OF THE PLACE, BY GENERATION. David: the books outside the told years are earlier generations of the same family, so they stay on the page, folded.
     From the birth year of the person told (0): their own birth and marriage; each generation back widens by the usual ages (a parent born 18 to 45 years before the
     child, married up to 25 years before it). The windows are estimates and say so. A book may serve several generations; one that serves none is listed apart. */
  var GEN_NAME = ["The person in the story", "Parents", "Grandparents", "Great-grandparents", "Great-great-grandparents", "Great-great-great-grandparents"];
  function generationGroups(cols, born) {
    cols = (cols || []).filter(Boolean);
    if (!born) return null;
    var earliest = null;
    ["b", "m"].forEach(function (k) { cols.forEach(function (c) { spansOf(c, k).forEach(function (x) { if (earliest == null || x[0] < earliest) earliest = x[0]; }); }); });
    var groups = [], used = [], b = [born - 1, born + 1], m = [born + 17, born + 45];
    for (var g = 0; g < GEN_NAME.length; g++) {
      if (g > 0) { m = [b[0] - 25, b[1]]; b = [b[0] - 45, b[1] - 18]; if (g === 1) { b = [born - 45, born - 18]; m = [born - 25, born]; } }
      if (g > 2 && (earliest == null || b[1] < earliest)) break;
      var books = cols.filter(function (c) {
        return [["b", b], ["m", m]].some(function (w) { return spansOf(c, w[0]).some(function (x) { return x[0] <= w[1][1] && x[1] >= w[1][0]; }); });
      }).sort(function (x, y) { return x.from - y.from || x.to - y.to; });
      books.forEach(function (c) { if (used.indexOf(c) < 0) used.push(c); });
      groups.push({ gen: g, name: GEN_NAME[g], born: b.slice(), married: m.slice(), books: books });
    }
    return { groups: groups, others: cols.filter(function (c) { return used.indexOf(c) < 0; }).sort(function (x, y) { return x.from - y.from; }) };
  }

  /* Who held a place in a year, from an info object {name, countryName, eras, regimes}: {polity, regime, filedUnder, note, tracked}.
     `tracked` is false when the Atlas has no era table for the area, so the line says the country as it is today and nothing more. */
  function captionAt(info, year) {
    var i = info && info.eras ? S.eraAt(info.eras, year) : -1;
    if (i < 0) {
      var before = info && info.eras && info.eras.length && year < info.eras[0].from;
      return { tracked: false, polity: info && info.countryName ? info.countryName : "", regime: "", filedUnder: [], note: before ? "Before the Atlas's table for this area begins." : "The Atlas has no era table for this area, so this is today's country, not necessarily the state of the year." };
    }
    var e = info.eras[i], rg = info.regimes && info.regimes[e.regime];
    return { tracked: true, polity: e.polity, regime: rg ? rg.label : "", filedUnder: (e.filedUnder || []).map(function (x) { return info.pname && info.pname[x] ? info.pname[x] : x; }), note: e.note || "", from: e.from, to: e.to };
  }

  /* How far along the line the traveller is in a year: still at the start until the year before `left`, arrived the year after.
     The date of leaving is always approximate, so the move is spread over those two years instead of jumping. */
  function progress(left, year) {
    if (left == null) return 0;
    var t = (year - (left - 1)) / 2;
    return t < 0 ? 0 : t > 1 ? 1 : t;
  }

  function between(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

  /* Every spelling of the first given name in the text that the catalogue holds with positive evidence (same, attested, rule). */
  function givenForms(row) {
    var out = [], seen = Object.create(null);
    Object.keys(row.langs || {}).forEach(function (l) {
      (row.langs[l] || []).forEach(function (f) {
        if (["same", "attested", "rule"].indexOf(f.status) < 0 || seen[f.form]) return;
        seen[f.form] = 1; out.push(f.form);
      });
    });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }

  /* A volume's title with its years, unless the title already carries them ("Births 1841-1899" is not shown as "(1841–1899)" again). */
  function volLabel(c) { return c.title + (String(c.title).indexOf(String(c.from)) > -1 ? "" : " (" + c.from + "–" + c.to + ")"); }
  /* A BOOK'S NAME IN A FEW WORDS, for a list that has to be taken in at a glance: «Marriages (Vjenčani) 1734-1819 Marriages (Vjenčani) 1820-1858 Deaths (Umrli) 1820-1848»
     is «Marriages, deaths 1734–1858». What it holds comes from the words of its title, the years from the title and the book's own. A title that names no kind of record
     keeps its own words. The full title stays one hover away, and says which years each kind has. */
  var SHORT_KINDS = [["Births", /birth|baptis|ro[dđ]jen|rođen|kr[sš]ten|\bnati\b|nascit|battezz|geburt|geboren|tauf|keresztelt|sz[uü]let/i], ["marriages", /marriage|vjen[cč]an|matrimon|trauung|heirat|h[aá]zass/i], ["deaths", /death|burial|umrli|\bmorti\b|decess|sterbe|tote|halott/i]];
  function shortBook(title, from, to) {
    var t = String(title == null ? "" : title).replace(/\s+/g, " ").trim(), kinds = SHORT_KINDS.filter(function (k) { return k[1].test(t); }).map(function (k) { return k[0]; });
    var ys = (t.match(/\b(?:1[4-9]\d\d|20[0-2]\d)\b/g) || []).map(Number).concat([from, to].filter(function (y) { return typeof y === "number"; }));
    var span = ys.length ? Math.min.apply(null, ys) + (Math.max.apply(null, ys) !== Math.min.apply(null, ys) ? "\u2013" + Math.max.apply(null, ys) : "") : "";
    var name = kinds.length ? kinds.join(", ") : t.replace(/[,(]?\s*\b\d{4}\b(?:\s*[-\u2013]\s*\d{4})?\)?/g, "").trim() || "Register";
    if (name.length > 48) name = name.slice(0, 47) + "\u2026";
    return name.charAt(0).toUpperCase() + name.slice(1) + (span ? " " + span : "");
  }
  var HOLDS = {
    photo: { t: "a photograph", step: "Look at the whole photograph before anything else: the front, the back, the card's edge and any studio name or town printed on it. A studio's town and a date on the mount are leads about where and when it was taken, not about where they were from.", not: "A photograph shows a person on a day. Do not read a birthplace or a name off it." },
    document: { t: "a document", step: "Copy out everything on it exactly as written, with the spellings and the dates, before you interpret any of it. Names and places on an old document are spelt by the clerk, not by the family.", not: "A date on a document may be the date it was written, stamped or copied, not the date of the event." },
    letter: { t: "a letter", step: "Note the place and date it was written from, the names it uses for people and places, and who it was sent to. A letter's own name for a place is the best clue to the name in the registers.", not: "A letter says what its writer believed or chose to say; treat its dates and relationships as leads." },
    story: { t: "only the family story", step: "Write the story down exactly as you heard it, who told you and when, and underline the three things that are most specific: a place, a year and a name.", not: "A family story is a lead. Places are often the nearest big town, and years drift by a decade." }
  };

  /* The plan: an ordered list of steps from the facts the page has gathered. Each step is
     {id, title, why, items:[{text, href?}], ask, not}. `facts` is
       { rel, name, holds, left, born,
         from: {name, countryName, older[], cols[], href, eras, regimes, region} | null,
         to:   {name, countryName, href, eras, regimes} | null  (countryName only when the place did not resolve),
         providers: [{id, name, url, kind, access}], given: [row], base }
     Nothing here is invented: every item is a volume, a source or a page the data holds, and an empty list says so. */
  function buildPlan(f) {
    var base = f.base || "/", steps = [], w = windows(f.left, f.born);
    var kinds = (f.holdsAll && f.holdsAll.length ? f.holdsAll : [f.holds]).filter(function (k) { return HOLDS[k]; });
    if (!kinds.length) kinds = ["story"];
    var many = kinds.length > 1, names = kinds.map(function (k) { return k === "story" ? (many ? "the family story" : HOLDS.story.t) : HOLDS[k].t; });
    function joined(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
    steps.push({ id: "hold", title: many ? "Write down exactly what you hold, one thing at a time" : "Write down exactly what you hold",
      why: "You hold " + joined(names) + "." + (many ? " Each one tells you something the others do not, and where they disagree is itself a clue. " : " ") + "Everything else is searched from " + (many ? "these" : "this") + ", so it comes first.",
      items: kinds.map(function (k) { return { text: (many ? "On " + (k === "story" ? "the family story" : HOLDS[k].t) + ": " : "") + HOLDS[k].step }; }),
      ask: many ? "Which of these was made first, and where do two of them name a different place or year?" : "Who else in the family has the same thing, or a copy, or a different one?",
      not: kinds.map(function (k) { return HOLDS[k].not; }).join(" "),
      links: kinds.some(function (k) { return k !== "story"; }) ? [{ text: "Turn a line you can read on it into places and terms", href: base + "read/" }] : [] });

    var nameItems = [];
    if (f.given && f.given.length) {
      f.given.forEach(function (g) {
        var forms = givenForms(g.row);
        nameItems.push({ text: "The " + g.row.canon + " name family, which includes " + g.word.charAt(0).toUpperCase() + g.word.slice(1) + ", is also written: " + (forms.length ? forms.slice(0, 12).join(", ") : "no other forms with positive evidence in the catalogue") + (forms.length > 12 ? " (and " + (forms.length - 12) + " more)" : ""), href: base + "your-name/?n=" + encodeURIComponent(g.row.canon) });
      });
    }
    var parts = String(f.name || "").trim().split(/\s+/).filter(Boolean);
    var sur = parts.length > 1 ? parts[parts.length - 1] : "";
    if (sur) nameItems.push({ text: "Look up the surname " + sur + " in the Atlas's name finder", href: base + "your-name/?kind=surname&s=" + encodeURIComponent(sur) });
    if (!nameItems.length) nameItems.push({ text: f.name ? "The Atlas catalogue holds no given-name family for \"" + f.name + "\" as typed. Try the Say your name page with the spelling on your document." : "No name yet is fine: the steps below work from the place and the years.", href: base + "your-name/" });
    steps.push({ id: "name", title: "Pin down the name and how it was written",
      why: "A register is indexed under the clerk's spelling and the clerk's language, so a search typed from the family tree misses most of it.",
      items: nameItems,
      ask: "Which spellings appear on your own papers? Add them to the search.",
      not: "A different spelling is a lead until a record connects it to the same family." });

    if (f.from) {
      var o = f.from, items = [];
      var older = (o.older || []).filter(Boolean);
      if (older.length) items.push({ text: o.name + " is also found as " + older.join(", ") + ". Search all of them." });
      if (w) {
        var mid = Math.round((w.birth[0] + w.birth[1]) / 2), cap = captionAt(o, mid);
        if (cap.tracked) items.push({ text: "In " + mid + " " + o.name + " was under " + cap.polity + (cap.regime ? " (" + cap.regime + ")" : "") + "." });
        if (cap.tracked && cap.filedUnder.length) items.push({ text: "Records of those years are filed under: " + cap.filedUnder.join(", ") + ". Look in those archives, which may not be in today's country." });
        if (cap.tracked && cap.note) items.push({ text: cap.note });
      } else if (f.from.eras && f.from.eras.length) {
        items.push({ text: "Give a year (even a rough one) and the plan will say who held " + o.name + " then and where its records are filed." });
      }
      items.push({ text: "The place's own page, with every volume the Atlas lists for it", href: o.href });
      steps.push({ id: "place", title: "Fix " + o.name + " in the year, not on today's map",
        why: "The same village has changed country and name; the records follow the state of the year.",
        items: items,
        ask: "What name for the place appears on your papers? Is that a village or the nearest town?",
        not: "A place named in a family story may be the parish, the nearest town or the region, not the house." });

      var bw = w ? w.birth : null, bv = volumesFor(o.cols, "b", bw);
      var items2 = bv.slice(0, 6).map(function (c) { return { text: volLabel(c) + (c.held ? ", held by " + c.held : "") + (c.access ? ", access: " + c.access : ""), href: o.href, vol: c }; });
      if (bv.length > 6) items2.push({ text: "and " + (bv.length - 6) + " more on the place page", href: o.href });
      if (!items2.length) items2.push({ text: "The Atlas lists no birth or baptism volume for " + o.name + (bw ? " in " + bw[0] + "–" + bw[1] : "") + ". That is a gap in the Atlas, not proof the records do not exist: the place page names the region's archive.", href: o.href });
      steps.push({ id: "births", title: "Find the birth or baptism",
        why: "It gives the parents' names, which open the generation before them. Work backwards from the newest record.",
        items: items2,
        ask: w && w.guessed ? "Do you know their age, or a year they were born? One year narrows this a great deal." : "",
        not: w && w.guessed ? "The years above are a guess from the year they left (most people who emigrated were 15 to 45). They are where to start, not what happened." : "Baptism is a few days after birth; the two dates differ.",
        links: [] });

      var mv = volumesFor(o.cols, "m", w ? w.marriage : null), dv = volumesFor(o.cols, "d", w ? w.death : null);
      var items3 = [];
      mv.slice(0, 4).forEach(function (c) { items3.push({ text: volLabel(c), href: o.href, vol: c }); });
      dv.slice(0, 4).forEach(function (c) { items3.push({ text: volLabel(c), href: o.href, vol: c }); });
      if (!items3.length) items3.push({ text: "The Atlas lists no marriage or burial volume for " + o.name + (w ? " in those years" : "") + ".", href: o.href });
      steps.push({ id: "family", title: "Then marriages and burials in the place they left",
        why: "A brother's marriage or a parent's burial names them, or says they were away. Siblings, godparents and witnesses are how you confirm it is the right family.",
        items: items3,
        ask: "Are there relatives still in " + o.name + ", or a surname still common there?",
        not: "Two people of the same name in one parish are common. Do not join them without a date or a parent's name." });
    } else {
      steps.push({ id: "place", title: "Pin down where they started",
        why: "Without a place of origin there is no register to open. Everything on the arrival side usually names it.",
        items: [{ text: "Choose a place from the list when you fill in the sentence; old names such as Gallignana for Gračišće are accepted." }, { text: "Naturalisation papers, ship passenger lists and death certificates usually record the town or the country he said he came from." }],
        ask: "Which record in the new country is most likely to name their birthplace?",
        not: "A place named on arrival papers is what they told an official, sometimes the port they sailed from." });
    }

    var arr = [];
    if (f.to) {
      arr.push({ text: "Arrival, naturalisation or citizenship, and census records in " + (f.to.countryName || f.to.name) + " usually name a birthplace and a year of arrival, which are the two facts the origin side needs." });
      if (f.left != null) {
        var c2 = captionAt(f.to, f.left);
        if (c2.tracked) arr.push({ text: "In " + f.left + " " + f.to.name + " was under " + c2.polity + (c2.regime ? " (" + c2.regime + ")" : "") + "." });
      }
    } else arr.push({ text: "Choose where they arrived in the sentence above to get the sources for that country." });
    var ps = (f.providers || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    ps.slice(0, 6).forEach(function (p) { arr.push({ text: p.name + " (" + p.kind + "; access: " + p.access + ")", href: p.url, src: p }); });
    if (f.to && ps.length > 6) arr.push({ text: "and " + (ps.length - 6) + " more for " + (f.to.countryName || f.to.name) + " in the source catalogue", href: base + "providers/" });
    if (f.to && !ps.length) arr.push({ text: "The Atlas catalogue lists no source for " + (f.to.countryName || f.to.name) + " yet. Look for the national archive and the state or county records directly; the catalogue is thin here and the gap report says so." });
    steps.push({ id: "arrival", title: "The arrival side",
      why: "The records made when they arrived are in the language you read, often indexed, and usually name where they came from.",
      items: arr,
      ask: "Do you know the port, the year or the first address? Any of these narrows the search.",
      not: "Arrival and naturalisation dates differ by years. The spelling on an arrival list is the clerk's, not theirs." });

    steps.push({ id: "neighbours", title: "People from the same place",
      why: "People from one village often went to the same town in the new country, so neighbours, godparents and witnesses on both sides may be the same names.",
      items: [{ text: "Surnames attested in " + (f.from ? f.from.name : "the place") + " and the places they are found in", href: base + "surnames/" }, { text: "The map, with the shelf layer and the years set to his", href: base }],
      ask: "Who else from " + (f.from ? f.from.name : "the village") + " lived near them?",
      not: "A shared surname in one place is a lead for a family, not a proof of kinship." });

    steps.push({ id: "keep", title: "Keep what you find",
      why: "A trail is only useful if you can pick it up next week.",
      items: [{ text: "Start a family line in My research and tick off the volumes above as you look at them. Marks stay in this browser.", href: base + "my-research/" }],
      ask: "",
      not: "A search that finds nothing is a result to write down, with the spellings you tried, not a dead end." });

    steps.forEach(function (s, i) { s.n = i + 1; });
    return steps;
  }

  /* ---- reading a story out of free text ---------------------------------------------------------------------------------- */

  var REL = /\b(great[- ]great[- ]grand(?:father|mother|parent)|great[- ]grand(?:father|mother|parent)|grand(?:father|mother|parent)|great[- ](?:uncle|aunt)|father|mother|uncle|aunt|brother|sister|ancestor|relative|nonno|nonna|granny|grandad|granddad|grandma|grandpa|gramps|gran|nan|nana|nanna|nanny|oma|opa|djed|baka|abuelo|abuela|babcia|dziadek|bubbe|zayde|farfar|morfar|farmor|mormor|bunica|dad|mum|mom|mam|mama|mamma|papa)\b/i;
  /* THE WORDS THAT MAKE A YEAR THE YEAR THEY LEFT: «until 1951», «till 1947», «up to 1991», «up until 1950», «before leaving in 1951». The moves and the delays that follow it: «when they moved», «then went», «and later to» (later is not said to be that year). */
  var UNTIL_YEAR = /(?:\b(?:until|till|til|untill|up to|up until|through|before (?:(?:they|we|he|she|i) )?(?:leaving|left|moving|moved|emigrating|emigrated|departing|departed)(?: in| by)?) )$/;
  var UNTIL_MOVES = /^(?:when|then|moved|went|left|fled|emigrated|migrated|relocated|sailed|travelled|traveled|came|escaped|departed|headed|go|goes|move|leave|leaves|leaving|moving|moves|returned)$/, UNTIL_LATER = /^(?:later|eventually|after|afterwards|years|months|decades|some|many|several|another)$/;
  var YEAR_CUE = /^(?:died|d|dies|death|buried|burial|married|m|left|moved|emigrated|migrated|arrived|returned|settled|sailed|baptised|baptized|christened|widowed|divorced|deported|enlisted|retired|came)$/;
  var REL_ALIAS = { nonno: "grandfather", grandad: "grandfather", granddad: "grandfather", grandpa: "grandfather", gramps: "grandfather", opa: "grandfather", djed: "grandfather", abuelo: "grandfather", dziadek: "grandfather", zayde: "grandfather", farfar: "grandfather", morfar: "grandfather", nonna: "grandmother", granny: "grandmother", grandma: "grandmother", gran: "grandmother", nan: "grandmother", nana: "grandmother", nanna: "grandmother", nanny: "grandmother", oma: "grandmother", baka: "grandmother", abuela: "grandmother", babcia: "grandmother", bubbe: "grandmother", farmor: "grandmother", mormor: "grandmother", bunica: "grandmother", dad: "father", papa: "father", mum: "mother", mom: "mother", mam: "mother", mama: "mother", mamma: "mother" };
  /* WHO THE PERSON IS TO THE TELLER, when a word alone does not say: «my mother's father» is a grandfather, «my dad's dad» too, «my great-great-grandmother's sister» a great-great-great-aunt, «my 3x great-grandfather»
     is three greats, «my father-in-law», «my step-father» and «my half-brother» are not the teller's father or brother. Returns "" when nothing here applies, and the plain word is used. */
  var KINC = { mum: "mother", mom: "mother", mother: "mother", mama: "mother", mamma: "mother", mam: "mother", dad: "father", da: "father", papa: "father", father: "father", grandfather: "grandfather", grandad: "grandfather", granddad: "grandfather", grandpa: "grandfather", gramps: "grandfather", nonno: "grandfather", opa: "grandfather", abuelo: "grandfather", grandmother: "grandmother", grandma: "grandmother", granny: "grandmother", gran: "grandmother", nan: "grandmother", nana: "grandmother", nanna: "grandmother", nanny: "grandmother", nonna: "grandmother", oma: "grandmother", abuela: "grandmother", brother: "brother", sister: "sister", uncle: "uncle", aunt: "aunt", auntie: "aunt", aunty: "aunt" };
  function greatsOf(n) { return n <= 0 ? "" : n <= 2 ? new Array(n + 1).join("great-") : n + "x-great-"; }
  function composeRel(t) {
    var m = /\b(?:my|our)\s+(?:(?:paternal|maternal)\s+)?((?:great[- ]|\d+x?[- ]great[- ])*)([a-z]+)['\u2019]s\s+((?:great[- ])*)([a-z]+)\b/i.exec(t);
    if (m) {
      var n1 = /^\d/.test(m[1]) ? Number(/^\d+/.exec(m[1])[0]) : (m[1].match(/great/gi) || []).length, x = KINC[m[2].toLowerCase()], n2 = (m[3].match(/great/gi) || []).length, y = KINC[m[4].toLowerCase()];
      if (x && y && !n2) {
        var gx = ({ mother: 1, father: 1, grandmother: 2, grandfather: 2 }[x] || 0) + n1;
        if (gx && /^(?:mother|father|grandmother|grandfather)$/.test(y)) { var tot = gx + { mother: 1, father: 1, grandmother: 2, grandfather: 2 }[y]; return tot <= 1 ? y : greatsOf(tot - 2) + "grand" + (/mother$/.test(y) ? "mother" : "father"); }
        if (gx && (y === "brother" || y === "sister")) { var au = y === "brother" ? "uncle" : "aunt"; return gx === 1 ? au : greatsOf(gx - 1) + au; }
      }
    }
    var g = /\b(?:my|our)\s+((?:great[- ]){3,}|\d+(?:x|th|st|nd|rd)?[- ]+great[- ])grand(father|mother|parent)\b/i.exec(t);
    if (g) { var gn = /^\d/.test(g[1]) ? Number(/^\d+/.exec(g[1])[0]) : (g[1].match(/great/gi) || []).length; return greatsOf(gn) + "grand" + g[2].toLowerCase(); }
    /* «my dad's stepfather», «my mum's half-sister», «my father's godmother»: their own relation, said through whom; never the parent himself */
    var ch = /\b(?:my|our)\s+((?:(?:late\s+)?(?:mum|mom|mother|dad|father|grandmother|grandfather|grandma|grandpa|nan|nana|nonna|nonno)['\u2019]s\s+)+)((?:step|half)[- ]?(?:grand)?(?:father|mother|brother|sister|dad|mum|mom|son|daughter)|(?:father|mother|brother|sister|son|daughter)[- ]in[- ]law|god[- ]?(?:father|mother|son|daughter))\b/i.exec(t);
    if (ch) {
      var via = ch[1].match(/[a-z]+(?=['\u2019]s)/gi).map(function (w) { return KINC[w.toLowerCase()] || w.toLowerCase(); }), term = ch[2].toLowerCase().replace(/^(step|half)[- ]?/, "$1-").replace(/[- ]in[- ]law$/, "-in-law").replace(/^god[- ]?/, "god").replace(/(dad)$/, "father").replace(/(mum|mom)$/, "mother");
      var up = 0; via.forEach(function (v) { up += { mother: 1, father: 1, grandmother: 2, grandfather: 2 }[v] || 0; });
      var sp = /^(step|half)-(grand)?(father|mother|brother|sister)$/.exec(term);
      if (sp && up) {
        var tot2 = up + (sp[2] ? 2 : 1);
        if (/ther$/.test(sp[3]) && sp[3] !== "brother") return tot2 === 1 ? term : sp[1] + "-" + greatsOf(tot2 - 2) + "grand" + sp[3];   /* «my dad's stepfather» is a step-grandfather */
        if (!sp[2]) { var au2 = sp[3] === "brother" ? "uncle" : "aunt"; return sp[1] + "-" + (up === 1 ? au2 : greatsOf(up - 1) + au2); }
      }
      return via.join("'s ") + "'s " + term;
    }
    var gd = /\b(?:my|our)\s+(?:(?:late)\s+)?(god[- ]?(?:father|mother|son|daughter))\b/i.exec(t);
    if (gd) return gd[1].toLowerCase().replace(/[- ]/, "");
    var st = /\b(?:my|our)\s+(?:(?:late|ex|former)\s+)?(step|half)[- ]?(father|mother|brother|sister|dad|mum|mom)\b/i.exec(t);
    if (st) return st[1].toLowerCase() + "-" + (KINC[st[2].toLowerCase()] || st[2].toLowerCase());
    var il = /\b(?:my|our)\s+(?:(?:late|ex|former)\s+)?(father|mother|brother|sister|son|daughter)[- ]in[- ]law\b/i.exec(t);
    if (il) return il[1].toLowerCase() + "-in-law";
    return "";
  }
  var STOP = Object.create(null);
  "my a an the and who from came come to into in of at was were is are born about around circa abt all have this that his her their with for on by after before left arrived emigrated moved settled lived he she they i me our we it".split(" ").forEach(function (w) { STOP[w] = 1; });
  "somewhere anywhere everywhere nowhere someplace elsewhere somehow".split(" ").forEach(function (w) { STOP[w] = 1; });
  /* «her father was Irish, from Galway»: a nationality or a faith is an adjective, never the name of the father */
  "irish italian german polish scottish english welsh french dutch croatian serbian hungarian austrian jewish spanish portuguese greek russian ukrainian czech slovak swiss swedish norwegian danish finnish american canadian australian chinese japanese indian lebanese turkish slovenian bosnian romanian bulgarian belgian british catholic protestant orthodox muslim lutheran".split(" ").forEach(function (w) { STOP[w] = 1; });   /* «came from somewhere in Germany» is no place called Wickes */
  var COMMON = Object.create(null);
  "then also still later soon when while where which what how why not no yes but or so as if than too very just only even again once twice died dead married wed lived live living went go goes gone come comes coming moved move moving travelled traveled returned return born birth age old years year aged name named called said told great county city town village province state parish district region island borough township shire mama mamma papa mum dad nonno nonna nana granny grandma grandpa grandad gran oma opa djed baka auntie dear sincerely regards story stories family passport photo photograph picture letter diary document papers certificate record register mother father parents grand son daughter wife husband".split(" ").forEach(function (w) { COMMON[w] = 1; });
  /* Words that are not places however the gazetteer spells a village: the trades a story gives (a "miner" is not Miner County), the months,
     the counting words, and the words of a register in the languages the clerks wrote (rođen is "born", not the Dutch village of Roden). */
  var OCC = Object.create(null);
  ("stonemason mason bricklayer carpenter joiner blacksmith smith farmer farmhand fisherman fishermen sailor seaman mariner captain soldier officer policeman constable miner collier coalminer quarryman labourer laborer docker dockworker shipbuilder shipwright baker butcher grocer merchant trader shopkeeper tailor seamstress dressmaker weaver spinner cobbler shoemaker miller brewer publican innkeeper barman cook chef waiter servant maid housemaid nurse midwife doctor surgeon teacher schoolteacher professor lecturer clerk secretary accountant banker lawyer solicitor barrister judge priest minister preacher vicar clergyman monk nun engineer mechanic driver chauffeur conductor porter railwayman signalman plumber electrician painter plasterer glazier tiler roofer cooper wheelwright saddler potter printer typesetter journalist editor writer author artist musician singer actor dancer photographer watchmaker jeweller jeweler goldsmith gardener gamekeeper shepherd herdsman drover cowman dairyman fruiterer greengrocer undertaker barber hairdresser tinsmith tanner chandler ropemaker sailmaker stevedore welder fitter turner machinist foreman manager clerks farmers miners fishermen sailors soldiers workers worker labourers").split(" ").forEach(function (w) { OCC[w] = 1; });
  var MONTHS = Object.create(null);
  "january february march april june july august september october november december sept".split(" ").forEach(function (w) { MONTHS[w] = 1; });
  var NUMW = Object.create(null);
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand first second third fourth fifth half both several many some few".split(" ").forEach(function (w) { NUMW[w] = 1; });
  "roden rodena rodjen rodjena geboren geborene nacque nacido nacida godine godina gestorben morto morta nato nacque nel nella della sono".split(" ").forEach(function (w) { STOP[w] = 1; });
  var PREP_PLACE = /^(?:in|at|from|to|near|into|via|outside|around|towards|toward|nach|von|aus|iz|u|en|nel|nella)$/;
  /* ordinary nouns that name a kind of place or a thing, never one place: a "mill" or a "hill" is a place only when written Mill after in/at/from */
  var LC = Object.create(null);
  "river hill hills church chapel farm mill house home school college factory shop store market street road lane field fields forest wood woods lake sea ocean bridge hospital station harbour harbor port quay dock docks mine mines pit quarry castle abbey cathedral village cottage barn yard square park garden valley mountain mountains island coast shore beach cliff bay cave tower".split(" ").forEach(function (w) { LC[w] = 1; });
  "young small little big large tiny poor rich quiet busy lonely early late long short".split(" ").forEach(function (w) { COMMON[w] = 1; });
  /* "look up my family history" is no place (Look, Netherlands) and "Is this in German?" names a language, not a place (German, Isle of Man): the
     names of languages and of those who speak them are never one place, and the verb look is one only when it is written with a capital after in, at or from. */
  "german french italian croatian serbian hungarian latin english spanish dutch polish czech slovene slovak greek russian austrian".split(" ").forEach(function (w) { COMMON[w] = 1; });
  "look looks looked looking".split(" ").forEach(function (w) { LC[w] = 1; });   /* a verb, so a place only when written Look after in / at / from */
  /* WHICH WORDS WERE TYPED WITH A CAPITAL. A story with capitals is told in sentences: a place in it is written with one, so "a coal miner" and
     "a small town" are not places. A story typed all in lower case or all in capitals has no such tell, and every word stays a candidate. */
  function capInfo(raw, tokens) {
    var capAt = [], sentStart = true, comma = false;
    String(raw || "").split(/\s+/).filter(Boolean).forEach(function (w) {
      var cap = /^[("'\u201c\u2018]*\p{Lu}/u.test(w), pieces = S.fold(w).split(" ").filter(Boolean);
      pieces.forEach(function (_, pi) { capAt.push({ cap: cap, init: sentStart, cm: comma && pi === 0 }); });
      sentStart = /[.!?:]["')]*$/.test(w); comma = /[,;]$/.test(w);
    });
    if (capAt.length !== tokens.length) return { capAt: [], mixed: false };
    return { capAt: capAt, mixed: capAt.some(function (x) { return x.cap && !x.init; }) };
  }
  var HYPO = /(?:^| )(?:planned|plan|plans|wanted|want|wants|hoped|hope|dreamed|dreamt|dream|intended|meant|wished|wish|longed|yearned|thought about|thinking of|thinking about|tried|threatened|promised|always said)(?: \S+){0,3}? (?:to|of|about) (?:go|going|move|moving|emigrate|emigrating|get|getting|travel|travelling|traveling|sail|sailing|return|returning|visit|visiting|live|living|settle|settling|see|seeing|reach|reaching)(?: \S+){0,2}$/;
  var NEG = /(?:^| )(?:not|never|neither|nor|didn t|wasn t|weren t|hadn t|hasn t|haven t)(?: \S+){0,3}$/;
  /* «Americanized to Dover», «also spelled Zorich»: how the family's name was written, which is no place however many towns answer to it */
  var SPELT_VERB = /^(?:americani[sz]ed|anglici[sz]ed|germani[sz]ed|italiani[sz]ed|magyari[sz]ed|shortened|respelt|respelled|spelt|spelled|written)$/;
  var LEAD_QUANT = /^(?:most|many|much|more|some|such|each|every|all|both|few|several|other|another|none|any)$/;
  var UNKNOWN_ASKED = /(?:^| )(?:would like|like|want|wants|wanted|wish|wishes|hope|hoping|trying|try|tries|need|needs|looking|keen|eager|aim|aiming|planning|plan)(?: \S+){0,3}? to (?:identify|find out|find|know|learn|discover|work out|determine|establish|trace|understand|figure out)(?: exactly)? (?:when|where|why|how|whether|if|who|what)(?: |$)/;
  /* Is this candidate not a place, from how the story wrote it? Months and counting words; trades and kinds of ground written small; a word
     written small in a story that capitalises its places; a surname straight after a given name; a place the story says nobody went to. */
  /* «left Senj in 1954 for Sydney», «set off for Perth», «bound for Boston»: "for" stands before a place only after a word of travelling */
  var TRAVEL = /(?:^| )(?:left|leaving|leave|departed|departing|sailed|sailing|set off|set out|headed|heading|bound|embarked|emigrated|emigrating|moved|moving|flew|flying|travelled|traveled|travelling|traveling|ship|steamer|train|boarded|setting off)(?: |$)/;
  /* «Grazie per aver letto la mia storia», «Gracias», «Danke», «Hvala»: thanks, in the language of the story, is no village (Grazie, a hamlet in Mantua; Gracias, a town in Honduras) unless a place word leads it in */
  var THANKS = Object.create(null);
  "grazie gracias danke merci obrigado obrigada hvala dziekuje dekuji dakujem kiitos spasibo takk".split(" ").forEach(function (w) { THANKS[w] = 1; });
  var CHURCH_NOUN = /^(?:church|churches|cathedral|chapel|abbey|priory|basilica|minster|kirk|monastery|convent|parish)$/;
  function forPlace(tokens, i) { return tokens[i - 1] === "for" && TRAVEL.test(tokens.slice(Math.max(0, i - 8), i - 1).join(" ")); }
  function notPlace(c, tokens, ci, ctx) {
    var person = false;
    var p1 = tokens[c.at - 1] || "", single = c.word.indexOf(" ") < 0, ca = ci.capAt[c.at], pa = ci.capAt[c.at - 1], marked = PREP_PLACE.test(p1);
    if (single && /^(?:flu|influenza|fever|plague|pox|cholera|war|famine|epidemic|pandemic|virus|disease|measles|typhus|typhoid|civil|inquisition|armada)$/.test(tokens[c.at + 1] || "")) return true;   /* "Spanish flu" is not Spanish Wells */
    if (single && (MONTHS[c.word] || NUMW[c.word])) return true;
    /* «lived in Senj until 1951»: a word that joins the sentence is never a stop of the journey, whatever the map says of it and however it is cased («Senj Until 1951» as a clause is cut out). Only a capitalised
       word straight after in / at / from, where a place stands, may still be one. */
    if (single && S.CONNECTIVE && S.CONNECTIVE[c.word] && !(ca && ca.cap && !ca.init && marked)) return true;
    if (single && (OCC[c.word] || LC[c.word]) && !(ca && ca.cap && !ca.init && marked)) return true;
    if (single && ci.mixed && ca && !ca.cap && !marked) return true;
    if (single && ca && ca.cap && !ca.cm && pa && pa.cap && !marked && !PLACE_BEFORE[p1] && ctx && ctx.given && ctx.given[p1]) return true;   /* «Sydney, Perth»: a comma between them makes two places, not a first name and a surname */
    /* «Peg Murphy», «Johan Berlin»: a capital word straight after another capital word that is no place and no common word, with no «in / from / to» before it, is the
       second half of a person's name, even when it is also a village (Murphy, North Carolina). The words that begin a place's name (Lake, Mount, New, San) are not names. */
    var p2 = tokens[c.at - 2] || "", first = pa && (pa.init || KINW.test(p2) || /^(?:was|named|called|married|and|mr|mrs|miss|dr|fr|sir|grandad|granddad|grandpa|grandma|gran|nan|nana|nonno|nonna|opa|oma)$/.test(p2));   /* p1 stands where a first name stands; «Anton Kovac Zagreb» is a name and then a town */
    if (single && ca && ca.cap && !ca.cm && !ca.init && pa && pa.cap && first && !marked && !PLACE_BEFORE[p1] && p1 && !(ctx && ctx.map && ctx.map[p1] && ctx.map[p1].length && !(ctx.given && ctx.given[p1])) && !STOP[p1] && !COMMON[p1] && !MONTHS[p1] && !OCC[p1] && !KINW.test(p1) && !PLACE_HEAD.test(p1) && !/^(?:in|at|to|from|of|near|born|died|lived|married|and|the)$/.test(p1)) return true;
    if (single && /^(?:street|st|road|rd|avenue|ave|lane|ln|square|sq|court|drive|terrace|crescent|gardens|close|boulevard|blvd|highway|bridge|quay|wharf|market|station|hotel|inn|pub|church|cathedral|hospital|cemetery|cinema|theatre|theater|bank|hall|college|university|school|brewery|distillery|examiner|times|herald|gazette|chronicle|courier|journal|tribune|observer|mail|post|navy|army|airforce|marines|regiment|battalion)$/.test(tokens[c.at + c.word.split(" ").length] || "") && ca && ca.cap) return true;   /* Dublin Street, the Cork Examiner, the Royal Navy */
    if (single && c.word === "royal") return true;
    if (single && THANKS[c.word] && !marked) return true;
    /* «St Mary's Church», «St Nicholas church», «Holy Trinity Cathedral»: a church named for a saint, not the village of St Marys or the town the saint's name is an older name of */
    if (/^(?:st|saint|sainte|holy|all saints|christ)(?: |$)/.test(c.word) && CHURCH_NOUN.test(tokens[c.at + c.word.split(" ").length] || "")) return true;
    if (single && p1 === "to" && /^(?:married|wed|wedded|engaged|betrothed)$/.test(tokens[c.at - 2] || "") && ctx && ctx.given && ctx.given[c.word]) return true;   /* «married to Rosa»: the wife, not the village of Rosa */
    /* «Most who emigrated went to Chicago», «Many left in 1900»: a word that opens a sentence and is also a quantity is that word, not the town of Most or Many */
    if (single && ca && ca.cap && ca.init && !marked && LEAD_QUANT.test(c.word)) return true;
    if (single && ((/^(?:to|as|into)$/.test(p1) && SPELT_VERB.test(tokens[c.at - 2] || "")) || SPELT_VERB.test(p1))) return true;
    /* «we would like to identify when our family emigrated into the hinterlands of Senj from Serbia»: what the teller wants to find out is a question, and the places
       in it say where the answer is wanted, not where the family went. Only a wish to find out opens it; «I don't know when he left Cork» still tells of Cork. */
    if (ci.capAt.length) { var sk = c.at; while (sk > 0 && !(ci.capAt[sk] && ci.capAt[sk].init)) sk--; if (UNKNOWN_ASKED.test(tokens.slice(sk, c.at).join(" "))) return true; }
    if (single && p1 === "o" && ca && ca.cap) return true;   /* «O'Connor» is a name, not Connor */
    /* A SURNAME WITH A PARTICLE after a first name («Maria de la Cruz», «Jan van der Berg») is a person; its last word is not a village */
    (function () {
      var PART = /^(?:de|del|della|degli|dei|di|da|dos|das|do|du|des|la|las|los|le|el|al|van|von|der|den|ter|ten|mac|bin|ibn)$/, k = c.at - 1, n = 0;
      var first = c.word.split(" ")[0]; if (PART.test(first)) n++;
      while (k >= 0 && PART.test(tokens[k] || "")) { n++; k--; }
      if (n > 0 && k >= 0 && !marked && !PREP_PLACE.test(tokens[k] || "") && ((ctx && ctx.given && ctx.given[tokens[k] || ""]) || (n >= 2 && ci.capAt[k] && ci.capAt[k].cap))) person = true;   /* a name before a double particle (van der, de la) is a person even if it is also a month or a village */
    })();
    if (person) return true;
    if (single && /^(?:brothers|sisters|cousins|twins|children|sons|daughters|siblings|uncles|aunts|friends|boys|girls|named|called)$/.test(p1) && ctx && ctx.given && ctx.given[c.word] && !(ca && ca.cap && marked)) return true;   /* «the brothers Mirko and Petar»: people */
    if (single && !marked && /^(?:born|died|wed|lived|buried|baptised|baptized|christened|married)$/.test(c.word)) return true;   /* "Born in Krakow in 1880": the verb, not Born in the Netherlands */
    if (single && /^(?:navy|army|airforce|marines|regiment|battalion|infantry|artillery|cavalry|brigade|legion)$/.test(c.word)) return true;
    var win7 = tokens.slice(Math.max(0, c.at - 7), c.at).join(" "), aft = tokens.slice(c.at + c.word.split(" ").length, c.at + c.word.split(" ").length + 4).join(" ");
    if (HYPO.test(win7) && !/(?:^| )(?:and (?:did|went|moved|left|sailed)|did so|eventually|finally|in (?:1[5-9]\d\d|20[0-2]\d))(?: |$)/.test(aft)) return true;   /* «planned to go to Boston but stayed in Cork» */
    return NEG.test(tokens.slice(Math.max(0, c.at - 4), c.at).join(" "));
  }
  /* A name that is also a given name, standing last in a plain list of places ("Senj, Rijeka, Trieste, Sydney"), is a place: it follows
     two places written straight on from one another, with a comma before it. */
  function listTail(c, cands, text) {
    if (c.word.indexOf(" ") > -1 || !new RegExp(",\\s*(?:and\\s+)?" + c.word + "\\b", "i").test(String(text))) return false;
    var byEnd = Object.create(null); cands.forEach(function (x) { byEnd[x.at + x.word.split(" ").length] = x; });
    var p1 = byEnd[c.at], p2 = p1 && byEnd[p1.at];
    return !!(p1 && p2);
  }
  /* A US state that is also a given name (Georgia, Virginia, Carolina), written straight after a place and a comma ("Athens, Georgia", "born in
     Alexandria, Virginia"), is the state, which says which of the same-named places was meant. A name the index holds as a state of this size and
     nothing else follows a place and a comma only as that. */
  /* A NAME THAT IS ALSO A GIVEN NAME (Sydney, Paris, Florence, Lincoln) BESIDE PLACES IN A LIST is a place: «Perth, Sydney and Melbourne», «Lyon, Paris and Marseille», «visited Sydney, Perth and Melbourne». Its neighbour in the list, joined by a comma, «and», «or» or «then», is a place that is not a given name. */
  function placeList(c, cands, tokens, isGivenWord, starts) {
    if (c.word.indexOf(" ") > -1 || REL.test(tokens[c.at - 1] || "") || /^(?:named|called|mr|mrs|miss|ms|dr|uncle|aunt|auntie|cousin|brother|sister|saint|st|sir|lady|lord|nurse|captain|father|mother)$/.test(tokens[c.at - 1] || "")) return false;
    var JOIN = /^(?:and|or|then|to|via|also|&)$/;
    function placeLike(x) { return x === c || (!x.country && x.rows.length > 0 && !STOP[x.word] && !COMMON[x.word]); }
    function anchor(x) { return x.word.indexOf(" ") > 0 || !isGivenWord(x.word); }   /* a name that is only a place (Melbourne, Lyon) holds the list together; a list of nothing but given names (Thomas, Paris and Maria) is people */
    var seq = cands.filter(placeLike).sort(function (a, b) { return a.at - b.at; }), k = seq.indexOf(c); if (k < 0) return false;
    /* the chain of places this one belongs to: each next place straight after the last, or after one «and»/«or»/«then» */
    var lo = k, hi = k, joined = false;
    function link(a, b) { var end = a.at + a.word.split(" ").length, gap = b.at - end; if ((starts || []).indexOf(b.at) > -1 && b.at > 0) return 0; if (gap === 0) return 1;   /* a new sentence ends the list: «then Gary Indiana. Anna was born» */ if (gap === 1 && JOIN.test(tokens[end] || "")) return 2; return 0; }
    while (lo > 0 && link(seq[lo - 1], seq[lo])) { if (link(seq[lo - 1], seq[lo]) === 2) joined = true; lo--; }
    while (hi < seq.length - 1 && link(seq[hi], seq[hi + 1])) { if (link(seq[hi], seq[hi + 1]) === 2) joined = true; hi++; }
    if (!(hi > lo && (joined || hi - lo >= 2))) return false;
    if (/^(?:cousins|sisters|brothers|children|kids|friends|siblings|daughters|sons|aunts|uncles|twins|names|are|were|named|called|namely|including|boys|girls|grandchildren|nephews|nieces|parents|godparents|witnesses|sponsors)$/.test(tokens[seq[lo].at - 1] || "")) return false;   /* «my cousins Paris and Florence», «the children were Sydney, Florence and Lincoln» are people */
    for (var q = lo; q <= hi; q++) if (seq[q] !== c && anchor(seq[q])) return true;
    return false;
  }
  function stateTail(c, cands, text) {
    if (c.word.indexOf(" ") > -1 || !new RegExp("\\p{L}\\s*,\\s*" + c.word + "\\b", "iu").test(String(text))) return false;
    if (!c.rows.some(function (r) { return r.cc === "US" && S.fold(r.n) === c.word && (r.v || 0) >= 500; })) return false;
    return cands.some(function (x) { return x !== c && x.at + x.word.split(" ").length === c.at && x.rows.some(function (r) { return r.cc === "US"; }); });
  }
  var MOVE = /\b(moved|move|went|followed|go|came|come|travelled|traveled|emigrated|migrated|sailed|settled|relocated|then|to|into|arrived|returned|left)\b/;
  var ANC = /\b(?:his|her|their|a|the)\s+(grandfather|grandmother|father|mother|dad|mum|mom)\b/g;
  var PLACE_HEAD = /^(?:lake|mount|mt|saint|st|san|santa|sao|new|old|north|south|east|west|upper|lower|great|little|port|fort|cape|isle|bad|bois|el|la|los|las|le|les|das|der|die|de|del|du|des|al|bir|tel|ras|gora|veliki|mali|nova|novi|nuevo|nueva|villa|monte|mont|puerto|ciudad|ville|city|town|village|county|district|province|region|state|republic|kingdom|republika|costa|punta|rio|ponte|borgo|castel|castelo|sant|sankt|bad)$/;
  var PLACE_BEFORE = { from: "from", of: "from", to: "to", into: "to", at: "to" };
  /* the small words that sit between a first name and a surname: «Maria de la Cruz», «Jan van der Berg», «Mary Di Marco» */
  var PARTICLES = "de|del|della|degli|dei|di|da|dos|das|do|du|des|la|las|los|le|el|al|van|von|der|den|ter|ten|bin|ibn|st|saint|mac";
  var ADVERBISH = /^(?:nearly|almost|barely|never|always|also|later|soon|then|once|finally|sadly|suddenly|really|still|only|just|already|often|sometimes|probably|maybe|perhaps|quietly|unfortunately|apparently|eventually|slowly|quickly|simply|even|ever)$/;

  /* Every plausible year in the text, in order, each with a few words before it. */
  function yearsIn(text) {
    var out = [], re = /(^|[^0-9])(1[4-9][0-9]{2}|20[0-2][0-9])(?![0-9])/g, m, t = String(text || "");
    while ((m = re.exec(t))) { var at = m.index + m[1].length; out.push({ y: Number(m[2]), before: S.fold(t.slice(Math.max(0, at - 18), at)) }); }
    return out;
  }

  /* What a free-text story names, from the Atlas's own lists, with no model: {rel, given, surname, name, holds, left, born,
     from:{row, alts, word}, to:{row, alts, word}}. `ctx` is {map (buildMap rows), given (buildGiven rows), skip}.
     A word that is a catalogued given name is not taken for a place unless a place marker ("from", "to") stands before it, so "Ivan"
     is the man and "from Ivan" is the village. A story that gives one place is read as the place he started. */
  /* "mirko" and "BLAZEVIC" are shown as names: an all-lower or all-upper word gets a capital, a word typed with its own capitals is left. */
  /* a surname with its particles: «de la Cruz», «van der Berg», «Di Marco»: a particle before the last word is written small, except Di/Mac-style forms the teller capitalised */
  function surnameCase(sn) { var ws = String(sn).split(/\s+/); return ws.map(function (w, i) { return i < ws.length - 1 && new RegExp("^(?:" + PARTICLES + ")$", "i").test(w) && w === w.toLowerCase() ? w : cased(w); }).join(" "); }
  /* THE SURNAME RIGHT AFTER A GIVEN NAME: "my grandfather Antonio Rossi", "my mum Peg Murphy", "Jan van der Berg". Written straight after the name, with no
     "from" or comma between, a capitalised word is the surname even when a town bears it too (Berlin, Murphy). Particles are kept as written. */
  var PART_ANY = "(?:" + PARTICLES.split("|").map(function (w) { return "[" + w.charAt(0).toUpperCase() + w.charAt(0) + "]" + w.slice(1); }).join("|") + ")";
  var SUR_AFTER = new RegExp("^[ \\t]+((?:" + PART_ANY + "[ \\t]+){0,3}\\p{Lu}[\\p{L}'\u2019-]+)(?![\\p{L}'\u2019-])", "u");
  function surnameAfter(rest) {
    var m = SUR_AFTER.exec(String(rest || "")); if (!m) return null;
    var ws = m[1].split(/\s+/), w = ws[ws.length - 1], f = S.fold(w);
    if (STOP[f] || COMMON[f] || MONTHS[f] || OCC[f] || KINW.test(f) || REL.test(w) || ADVERBISH.test(f) || CONNECT.test(w) || EV_BORN.test(f) || EV_DIED.test(f) || EV_WED.test(f) || EV_MOVE.test(f)) return null;
    return { sur: surnameCase(m[1]), len: m[0].length };
  }
  /* «JULIA ANNE LOUISE MEYER», typed with or without capitals: two or more words after the first name that run to the end of the clause, where every one before the
     last is a given name the Atlas knows. Those are middle names and the last word is the surname. Anything else is left to the one-surname rule. */
  function namesAfter(rest, ctx) {
    var m = /^((?:[ \t]+[\p{L}'’-]{2,}){2,4})(?=\s*(?:[,;()]|$)|\s+(?:and|who|whose|but)\b)/u.exec(String(rest || "")); if (!m || !ctx.given) return null;
    var ws = m[1].trim().split(/\s+/);
    for (var i = 0; i < ws.length; i++) {
      var f = S.fold(ws[i]);
      if (STOP[f] || COMMON[f] || MONTHS[f] || OCC[f] || KINW.test(f) || REL.test(ws[i]) || ADVERBISH.test(f) || CONNECT.test(f) || EV_BORN.test(f) || EV_DIED.test(f) || EV_WED.test(f) || EV_MOVE.test(f) || /^(?:senior|junior|snr|jnr|sr|jr|nee|née|born)$/.test(f)) return null;
      if (i < ws.length - 1 && !ctx.given[f]) return null;
    }
    var mid = ws.slice(0, -1).map(cased).join(" "), sur = surnameCase(cased(ws[ws.length - 1]));
    return { names: mid + " " + sur, middle: mid, surname: sur, len: m[0].length };
  }
  /* the optional surname after a husband's or wife's given name, particles and all: «Giovanni de la Cruz», «Rosa van Dyk» */
  var SUR_OPT = "(?:[ \\t]+((?:" + PART_ANY + "[ \\t]+){0,3}\\p{Lu}[\\p{L}'\u2019-]+))?";
  function lastWord(sn) { var w = String(sn || "").split(/\s+/); return S.fold(w[w.length - 1]); }
  /* WHAT THE WORDS SAY OF A PLACE. A box may only say «Born in», «From», «Lived in», «Died in» or «Married in» when the story's own words say it of that place:
     «near X» only places the village, and «They lived in Drežnik» is never a birth. For each sentence that names the place, the last such word before it decides. */
  function sentencesOf(text) { return String(text || "").replace(/\b(b|d|m|c|ca|st|mt|dr|fr|sr|jr|mr|mrs|ms)\./gi, "$1 ").split(/(?<=[.!?;])\s+|\n+/); }
  var CUES = [["born", /^(?:born|b|birth|birthplace|nee)$/], ["died", /^(?:died|d|dies|dying|death|buried|killed|murdered|executed|drowned|perished)$/], ["married", /^(?:married|marry|wed|wedded|wedding)$/],
    ["lived", /^(?:lived|lives|live|living|grew|raised|resided|settled|stayed|home|dwelt|remained|remaining|remains|remain)$/], ["from", /^(?:from|native|hails|hailed|originally|originated)$/],
    ["moved", /^(?:moved|move|went|came|come|emigrated|migrated|sailed|arrived|travelled|traveled|left|returned|relocated|to|into|fled|followed)$/]];
  function cueOf(w) { for (var i = 0; i < CUES.length; i++) if (CUES[i][1].test(w)) return CUES[i][0]; return ""; }
  /* THE WAYS OF SAYING A DEATH THAT ARE NOT THE WORD «died». «Passed away in Cork», «laid to rest in Cork», «lost his life in Cork» say where a person died as plainly as «died in Cork»;
     read as no cue at all, the place was kept as a residence («In Cork.») or dropped from the person's box. Each is read as «died» for the place that follows (not «passed on the farm
     to his son», not «passed through Cork», not «my deceased grandfather lived in Cork»: the phrase must lead to «in», «at» or «near», or end the clause). */
  var DYING = /\b(?:passed\s+away|passed\s+on(?=\s+(?:\p{L}+ly\s+)?(?:in|at|near)\b|\s*(?:[,.;!?]|$))|passed(?=\s+(?:\p{L}+ly\s+)?(?:in|at|near)\b)|laid\s+to\s+rest|lost\s+(?:his|her|their)\s+life|decease[ds]?(?=\s+(?:\p{L}+ly\s+)?(?:in|at|near)\b))/giu;
  function dyingAsDied(text) { return String(text || "").replace(DYING, "died"); }
  function placeCues(sents, word) {
    var out = Object.create(null), ws = S.fold(String(word || "")).split(" ").filter(Boolean);
    if (!ws.length) return out;
    sents.forEach(function (tk) {
      for (var i = 0; i + ws.length <= tk.length; i++) {
        var j = 0; while (j < ws.length && (tk[i + j] === ws[j] || tk[i + j] === ws[j] + " s")) j++;
        if (j < ws.length) continue;
        out.seen = true;
        var found = "";
        for (var k = i - 1; k >= 0 && !found; k--) {
          var c = cueOf(tk[k]);
          if (c === "moved" && /^(?:to|into)$/.test(tk[k]) && tk[k - 1] === "born") continue;
          if (tk[k] === "for" && k === i - 1 && tk.slice(Math.max(0, k - 6), k).some(function (w) { return /^(?:left|leaving|departed|departing|emigrated|migrated|sailed|sailing|moved|relocated|fled|escaped|set)$/.test(w); })) { found = "moved"; break; }   /* «set out from Zadar for Perth»: Perth is where they went */
          if (c === "moved" && k === i - 1 && /^(?:left|leaving|quit|departed)$/.test(tk[k])) { found = "from"; break; }   /* «left Dalmatia for Chile»: Dalmatia is where they set out from, Chile where they went */
          if (c) { found = c; if (c === "lived" && /\bborn (?:and )?(?:bred )?$/.test(tk.slice(Math.max(0, k - 3), k).join(" ") + " ")) out.born = true; }
        }
        for (var q = i + ws.length; q < tk.length && !found; q++) { var c2 = cueOf(tk[q]); if (c2 && c2 !== "moved" && c2 !== "from") found = c2; }
        if (found) out[found] = true;
      }
    });
    return out;
  }
  function saidOf(role, cues) {
    if (cues.born && (!role || role === "born" || role === "origin")) return "born";   /* «his father was born in Clifden» */
    if (/origin|-from$/.test(role || "") && cues.from) return "from";
    return cues.lived ? "lived" : cues.from ? "from" : cues.died ? "died" : cues.married ? "married" : cues.moved ? "moved" : "";
  }
  /* every place on the reading is given its word */
  function markSaid(out, typed) {
    var sents = sentencesOf(dyingAsDied(typed)).map(function (x) { return S.fold(x).split(" ").filter(Boolean); });
    /* a person's place takes its word from what was said of THEM: «my mother was from Cork» is not «born in» because someone else was born there */
    function mark(st) {
      if (!st || !st.word) return;
      if (st.met) { st.said = ""; return; }   /* where they met is not where they were born, lived or married */
      var own = st.heard ? placeCues(sentencesOf(dyingAsDied(st.heard)).map(function (x) { return S.fold(x).split(" ").filter(Boolean); }), st.word) : null;
      st.said = saidOf(st.role, own && own.seen ? own : placeCues(sents, st.word));
      if (!st.said && st.until != null) st.said = "lived";   /* «was in Zadar until 1950»: a stay, whatever the verb */
    }
    (out.stops || []).forEach(mark); (out.route || []).forEach(mark);
    (out.kin || []).forEach(function (k) { (k.stops || []).forEach(mark); });
    (out.people || []).forEach(function (pe) { mark(pe.place); (pe.events || []).forEach(function (e) {
      if (!e.place || !e.place.word || e.type === "told") return;
      var c = placeCues(sents, e.place.word);
      if (e.type === "lived") e.said = c.lived ? "lived" : c.moved ? "moved" : "";
      else if (c.seen && !c[e.type]) { e.place = null; e.emptied = true; }   /* a birth, death or wedding is not put in a place its own sentence does not give it */
    });
    if (pe.events) pe.events = pe.events.filter(function (e) { return !(e.emptied && e.year == null && !e.cause); }); });
  }
  var SAID_TAG = { born: "Born in ", from: "From ", lived: "Lived in ", died: "Died in ", married: "Married in " };
  function cased(w) { w = String(w || ""); return w && (w === w.toLowerCase() || w === w.toUpperCase()) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w; }

  /* A NEAR MISS IS OFFERED, NEVER USED. "Brisban", "Melborne", "Senju" (Senj, in the case Croatian puts it in): a capitalised word after in / from / to
     that is no place, one letter off one that is. The story keeps what was written; the reader is asked "did you mean". */
  function oneOff(a, b) {
    if (a === b) return false;
    var la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
    var i = 0; while (i < la && i < lb && a.charAt(i) === b.charAt(i)) i++;
    if (la === lb) { if (a.slice(i + 1) === b.slice(i + 1)) return true; return a.charAt(i) === b.charAt(i + 1) && a.charAt(i + 1) === b.charAt(i) && a.slice(i + 2) === b.slice(i + 2); }
    return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
  }
  function didYouMean(text, ctx) {
    var map = ctx && ctx.map; if (!map) return [];
    var idx = map["#bk"];
    if (!idx) { idx = Object.create(null); Object.keys(map).forEach(function (k) { if (k.indexOf(" ") > -1 || k.length < 4 || k.charAt(0) === "#") return; var b = k.charAt(0) + k.length; (idx[b] = idx[b] || []).push(k); }); try { Object.defineProperty(map, "#bk", { value: idx, enumerable: false }); } catch (e) { /* not cached */ } }
    var out = [], tx = String(text || ""), m, seen = Object.create(null), words = [], said = Object.create(null), ftx = " " + S.fold(tx) + " ";
    Object.keys(ctx.countries || {}).forEach(function (cc) { var nm = S.fold(ctx.countries[cc]); if (nm && ftx.indexOf(" " + nm + " ") > -1) said[cc] = 1; });
    Object.keys(FORMER).forEach(function (nm) { if (ftx.indexOf(" " + nm + " ") > -1) (FORMER[nm].cc || []).forEach(function (cc) { said[cc] = 1; }); });
    /* a story typed all in lower case has no capitals to tell a place by, so any word after "to" or in a list of places is looked at ("then salisburg, rhodesia") */
    var lower = tx === tx.toLowerCase(), W = lower ? "\\p{L}" : "\\p{Lu}";
    var re = new RegExp("\\b(?:in|at|from|near|to|into|en|nach|iz|u)\\s+(" + W + "[\\p{L}'\u2019-]{3,})((?:\\s*(?:,|and|then|&)\\s+(?:(?:and|then)\\s+)*" + W + "[\\p{L}'\u2019-]{3,})*)", "gu"), wre = new RegExp(W + "[\\p{L}'\u2019-]{3,}", "gu");
    while ((m = re.exec(tx))) {
      /* the first word of a two-word place the Atlas holds («Nova Gradiška») is not a misspelt place of its own */
      var endOne = m.index + m[0].indexOf(m[1]) + m[1].length, nxw = /^\s+(\p{L}[\p{L}'\u2019-]*)/u.exec(tx.slice(endOne));
      if (nxw && map[S.fold(m[1]) + " " + S.fold(nxw[1])]) continue;
      words.push(m[1]);
      (m[2] || "").replace(wre, function (x) { if (!/^(?:and|then)$/i.test(x)) words.push(x); return x; });
    }
    for (var wi = 0; wi < words.length; wi++) {
      m = [null, words[wi]];
      var w = S.fold(m[1]); if (!w || seen[w] || map[w] || STOP[w] || COMMON[w] || MONTHS[w] || (ctx.given && ctx.given[w]) || (ctx.skip && ctx.skip[w])) continue;
      seen[w] = 1;
      var keys = [], L = w.length;
      [L - 1, L, L + 1].forEach(function (l) { (idx[w.charAt(0) + l] || []).forEach(function (k) { if (oneOff(w, k)) keys.push(k); }); });
      ["om", "em", "ju", "u", "a", "i", "e"].forEach(function (suf) { if (L > suf.length + 3 && w.slice(-suf.length) === suf && map[w.slice(0, -suf.length)] && keys.indexOf(w.slice(0, -suf.length)) < 0) keys.push(w.slice(0, -suf.length)); });
      if (!keys.length) continue;
      keys.sort(function (a, b) { var ra = map[a][0], rb = map[b][0]; return ((rb.c || 0) - (ra.c || 0)) || ((rb.v || 0) - (ra.v || 0)); });
      out.push({ typed: m[1], kind: "typo", options: keys.slice(0, 3).map(function (k) {
        /* of the places that go by the name, the one in a country the story itself names ("Salisburg, Rhodesia" is Salisbury in Zimbabwe, not North Carolina) */
        var rows = map[k], r = rows.filter(function (x) { return said[x.cc]; })[0] || rows[0], nm = String(r.n).replace(/\s*\([^)]*\)/g, "");
        if (S.fold(nm) !== k) nm = k.charAt(0).toUpperCase() + k.slice(1);   /* the old name the typed word was close to, not the name the Atlas files it under now */
        return { n: nm, cc: r.cc, cn: ctx.countries && ctx.countries[r.cc] || r.cc };
      }) });
    }
    return out.slice(0, 4);
  }
  /* WHAT TO ASK THE WORLDWIDE GAZETTEER FOR. A name after in / at / from / near / to the Atlas does not hold; and a town that has the name only in
     other countries when the story says where it is ("Dublin, Ohio": the Atlas holds a Dublin in Ireland and one in Canada, not the one in Ohio).
     Pure, so the page and the tests use the same rule; the loader fetches the shards and calls gazMerge. */
  /* WEAK: books on the shelf for the name are a handful in all and nothing counts it (Perth: six books in Scotland, one in Ontario, and no Perth in Western Australia, which is the Perth of most stories). */
  function hasOwn(rows, ph) { return (rows || []).some(function (r) { return S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "").split(",")[0]) === ph; }); }   /* a row that is called exactly that, not one that merely has it inside a longer name (Friuli in Pozzuolo del Friuli) */
  function weak(rows) { var n = 0; (rows || []).forEach(function (r) { n += (r.v || 0); if (r.c > 0 || r.al || r.exo) n += 1e6; }); return (rows || []).length > 0 && n < 50; }
  function thin(rows) { return !(rows || []).some(function (r) { return r.c > 0 || r.al || r.exo || (r.v || 0) > 0; }) || usualLacks(rows); }
  /* the word's usual meaning (the USUAL table) is in a country none of the Atlas's rows for it are in («Subotica» is held only as a village in Croatia): the gazetteer is asked too */
  function usualLacks(rows) {
    var r0 = rows && rows[0], u = r0 && USUAL[S.fold(String(r0.n).split(",")[0].replace(/\s*\([^)]*\)/g, ""))];
    return !!(u && !rows.some(function (r) { return r.cc === u[0]; }));
  }
  /* a name the index holds only as its own county, district or the like ("Peoria" as Peoria County): no row is the place itself, so the gazetteer is asked
     for it. A name that sits inside other names ("Friuli" in Pozzuolo del Friuli) is a region, not this, and is left to the "did you mean" rule. */
  function partialOnly(rows, ph) {
    var ADMIN = /\b(?:county|province|parish|district|municipality|area|region|borough|shire|prefecture|department|oblast|canton)\b/g;
    /* «Malmö Karoli församling» is a parish of Malmö, not Malmö: the Atlas holds the Swedish and Nordic parishes of a city under their own names, so a city whose only Atlas rows are its parishes (a church-book place, not a town) is asked of the gazetteer too */
    var PARISH = /^[^,]+\s(?:forsamling|socken|sogn|sokn|seurakunta|pfarre|pfarrei|kirchspiel)$/;
    return (rows || []).length > 0 && rows.every(function (r) { var n = S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "").split(",")[0]); return n !== ph && (n.replace(ADMIN, " ").replace(/\s+/g, " ").trim() === ph || (n.indexOf(ph + " ") === 0 && PARISH.test(n))); });
  }
  /* the nominative a Slavic ending may hide: Senju > Senj, Rijeci > Rijeka, Zagrebu > Zagreb, Krakowie > Krakow, Ljubljani > Ljubljana, Warszawie > Warszawa (folded forms) */
  function stemsOf(f) {
    var c = [];
    if (/ci$/.test(f)) c.push(f.slice(0, -2) + "ka");
    if (/ie$/.test(f)) c.push(f.slice(0, -2) + "a", f.slice(0, -2));
    if (/ju$/.test(f)) c.push(f.slice(0, -1));   /* Rovinju > Rovinj first: the locative of a name ending in j keeps the j, so it comes before the shorter Rovin (a place in Ukraine) */
    if (/(?:om|em|im|ju|mu|iu)$/.test(f)) c.push(f.slice(0, -2));
    var fl = /^(.*[^aeiou])([^aeiou])a$/.exec(f); if (fl) c.push(fl[1] + "a" + fl[2]);   /* the vowel a name drops in the genitive: Zadra > Zadar, Karlovca > Karlovac */
    if (/[ei]$/.test(f)) c.push(f.slice(0, -1) + "a");
    if (/[uaeio]$/.test(f)) c.push(f.slice(0, -1));
    return c.filter(function (x, i) { return x.length >= 4 && c.indexOf(x) === i; });
  }
  var SLAV_PREP = /(^|[\s(,;])((?:[Uu]|[Ii]z|[Oo]d|[Dd]o|[Kk]od|[Bb]lizu|[Ww]e?|[Vv]|[Zz]e?))\s+(\p{Lu}[\p{L}'\u2019-]{3,})(?![\p{L}])/gu;
  /* The two ways of telling «X near Y» backwards, put the right way round. Used by the reader and by the gazetteer lookup, so both see the same words. */
  function nearFirst(t) {
    /* «born near Udine in a village called Ovaro»: the same, told the other way round */
    t = t.replace(/\bnear\s+(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)?)\s*,?\s+(?:in|at)\s+(?:an?|the)\s+(?:(?:small|little|tiny|mountain|nearby|poor|farming|fishing)\s+){0,2}(?:village|town|hamlet|place|parish)\s+(?:(?:called|named)\s+|of\s+)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)?)/gu, "in $2 near $1");
    /* «a small village near Udine called Ovaro»: Ovaro is the place, Udine is where it is */
    t = t.replace(/\b(?:an?\s+|the\s+)?(?:(?:small|little|tiny|mountain|farming|fishing)\s+){0,2}(?:village|town|hamlet|place|suburb|parish)\s+(?:just\s+)?(?:near|outside(?:\s+of)?|close\s+to)\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s*,?\s+(?:called|named)\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)/gu, "$2 near $1");
    return t;
  }
  /* A WORD THE GAZETTEER AND THE SURNAME FILES ARE NEVER ASKED FOR: «grandfather», «my», «was», «1905». The one list is in shard-key.js (window.raNeverLookup), shared with the
     search box's own suggestions; here a phrase is turned away only when EVERY word of it is on the list, so «Mother Lode» and «Father Island» are still looked up. */
  function neverAsked(ph) {
    var f = typeof window !== "undefined" && window.raNeverLookup;
    return !!f && String(ph || "").split(" ").filter(Boolean).every(function (w) { return f(w); });
  }
  function gazWants(text, map, given, countries) {
    var fold = S.fold, want = [], t = cleanInput(String(text).replace(/\b(St|Ste|Mt|Ft)\.(?=\s+\p{Lu})/gu, "$1 "));   /* the same text the reader will read: normalised, no zero-width marks, no address numbers */
    var lf = leftFor(t, { map: map, given: given }), leftAsk = [];   /* the same departure reading the parse gives («left Lyon for Minneapolis»: the city, not a person): the gazetteer is asked for the word the reader will call a place, though it is also a given name */
    if (lf !== t) { var lm0, lre0 = /\b(?:left|leaving|leave|leaves) from (\p{Lu}[\p{L}'\u2019-]+) (?:for|to) /gu; while ((lm0 = lre0.exec(lf))) if (USUAL_HAS(lm0[1]) && !(map[fold(lm0[1])] || []).length) leftAsk.push({ ph: fold(lm0[1]), ccs: null, town: true }); }
    t = lf;
    t = repairCase(t, { map: map, given: given, countries: countries });   /* typed without capitals («moved to perth australia») it is looked up as if it had them, or the gazetteer is never asked */
    /* «left Ennis for Geelong»: a place after left, and after "for" when the sentence is one of travel */
    t = t.replace(/\b(left|leaving|sailed|departed|bound|headed|emigrated|moved)\b([^.!?]{0,40}?)\bfor\s+(?=\p{Lu})/gu, "$1$2to ");
    var re = /\b(?:in|at|from|near|to|before|after|until|toward|towards|via|en|nach|aus|von|iz|nel|nella|left|leaving|departed|(?:(?:bombing|bombings|siege|battle|fall|destruction|sack|capture|liberation|occupation|evacuation|shelling|massacre|burning|city|town|village|port|capital|streets|outskirts|suburbs)\s+of))\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+){0,2})/gu, m;
    while ((m = re.exec(t))) {
      if (/\b(?:americani[sz]ed|anglici[sz]ed|germani[sz]ed|italiani[sz]ed|magyari[sz]ed|shortened|respelt|respelled|spelt|spelled|written)\s+$/i.test(t.slice(Math.max(0, m.index - 20), m.index))) continue;   /* «Americanized to Zorich» is a spelling, not somewhere to look up */
      var ws = m[1].split(/\s+/);
      /* a name the index holds only as bare gazetteer rows (Alexandria, Warsaw: a village in Virginia, a town in Indiana) is looked up in the worldwide gazetteer too, so the city is one of the readings */
      var inAt = /^(?:in|at)\s/i.test(m[0]); for (var n = ws.length; n >= 1; n--) { var ph = fold(ws.slice(0, n).join(" ")); if (map[ph] && (thin(map[ph]) || partialOnly(map[ph], ph) || (weak(map[ph]) && hasOwn(map[ph], ph)))) { want.push({ ph: ph, ccs: null, more: true }); break; } if (map[ph]) break; want.push(inAt && n === 1 && ws.length === 1 ? { ph: ph, ccs: null, town: true } : { ph: ph, ccs: null }); }   /* «worked in Crewe»: after in / at a capitalised word is a place, even when it is also a name */
      /* the rest of a list that name begins («in Lyon, Paris and Marseille»): each capitalised member is looked up as well */
      var after = t.slice(m.index + m[0].length), rest = (map[fold(ws[0])] || /^\s*,/.test(after)) ? after : "", lm, lre = /^(?:\s*,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+)(\p{Lu}[\p{L}'\u2019-]+(?:\s\p{Lu}[\p{L}'\u2019-]+)?)/u;
      var members = []; while ((lm = lre.exec(rest))) { var two = fold(lm[1]), one = two.split(" ")[0], useTwo = two !== one && map[two] && map[two].length; members.push({ w: useTwo ? two : one, and: /\b(?:and|or)\b/.test(lm[0]) }); rest = rest.slice(useTwo ? lm[0].length : lm[0].length - (lm[1].length - lm[1].split(" ")[0].length)); }   /* «Durban and Cape Town»: a two-word name the index holds is one member */
      if (members.length >= 2 || (members.length === 1 && members[0].and)) members.forEach(function (mm) { var lph = mm.w; if (!map[lph]) want.push({ ph: lph, ccs: null }); else if (thin(map[lph]) || partialOnly(map[lph], lph) || (weak(map[lph]) && hasOwn(map[lph], lph))) want.push({ ph: lph, ccs: null, more: true }); });
    }
    var low = /\b(?:born\s+in|died\s+(?:\p{L}+ly\s+)?in|passed\s+away\s+(?:\p{L}+ly\s+)?in|lived\s+in|moved\s+to|came\s+from|comes\s+from|was\s+from|is\s+from|(?:born|died|married|met|moved|buried)\s+in\s+(?:1[5-9]|20)\d\d\s+(?:in|at))\s+(\p{Ll}[\p{L}'\u2019-]{3,})/gu;
    while ((m = low.exec(t))) { var lw = fold(m[1]); if (!map[lw] && !STOP[lw] && !COMMON[lw] && !OCC[lw] && !MONTHS[lw] && !(given && given[lw])) want.push({ ph: lw, ccs: null }); }
    var sl = new RegExp(SLAV_PREP.source, "gu");
    while ((m = sl.exec(t))) { var sf = fold(m[3]); if ((map[sf] && map[sf].length) || (given && given[sf])) continue; stemsOf(sf).slice(0, 3).forEach(function (c) { if (!map[c]) want.push({ ph: c, ccs: null }); }); }
    var pr = /(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)(\s*,?\s*)(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)/gu;
    var paired = [];
    pairsOf(t, countries, map).forEach(function (pc) { if (!(map[pc.town] || []).some(function (r) { return r.cc === pc.cc && fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === pc.town; })) paired.push({ ph: pc.town, ccs: [pc.cc], town: true }); });
    while ((m = pr.exec(t))) {
      var comma = m[2].indexOf(",") > -1, fx = fold(m[1]), fy = fold(m[3]), rx = map[fx], ry = map[fy];
      /* «then Gary Indiana», «worked in Gary, Indiana»: a name after a place word and before a US state is that state's town, though it is also a given name and the index holds no town of it */
      if (!rx && ry && fx.indexOf(" ") < 0 && ry.every(function (r) { return r.cc === "US"; }) && ry.some(function (r) { return S.fold(r.n) === fy && (r.v || 0) >= 500; }) && /\b(?:in|at|to|from|near|then|and|via)\s*,?\s*$/i.test(t.slice(Math.max(0, m.index - 14), m.index))) { want.push({ ph: fx, ccs: ["US"], town: true }); continue; }
      if (!rx || !ry) continue;
      var ccs = []; ry.forEach(function (r) { if (r.cc && ccs.indexOf(r.cc) < 0) ccs.push(r.cc); });
      if (comma && ccs.length && !rx.some(function (r) { return ccs.indexOf(r.cc) > -1; })) want.push({ ph: fx, ccs: ccs });
      /* "Springfield, Illinois" / "Springfield Illinois": the index holds one Springfield in the US and not necessarily that one; a US state after a town asks for
         the town's namesakes in the US, and the nearest to the state is chosen */
      else if (ry.every(function (r) { return r.cc === "US"; }) && ry.some(function (r) { return S.fold(r.n) === fy && (r.v || 0) >= 500; }) && (comma || !rx.some(function (r) { return r.c > 0; })) && !rx.some(function (r) { return S.fold(String(r.n)).slice(-fy.length - 1) === " " + fy; })) want.push(comma ? { ph: fx, ccs: ["US"], town: true } : { ph: fx, ccs: ["US"] });   /* written with a comma («Marion, Ohio») it is that state's town even when the Atlas documents another Marion */
    }
    /* «born in Dreznik near Nova Gradiska»: the Drežnik the Atlas holds may not be that one. The name before «near» is looked up in the worldwide gazetteer
       whatever the Atlas holds, and its namesakes are kept apart (map["#near"]) for the choice by distance, so no other reading changes. */
    var nre = /(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+){0,2})\s*,?\s+near\s+(?=\p{Lu})/gu, nt = nearFirst(t), asked = [];
    while ((m = nre.exec(nt))) { var nws = m[1].split(/\s+/); for (var k2 = 1; k2 <= nws.length; k2++) asked.push({ ph: fold(nws.slice(-k2).join(" ")), ccs: null, more: true, near: true }); }
    var seen = Object.create(null);
    var listed = readSheet(t, { given: given });
    if (listed) [listed.from && listed.from.believed, listed.from && listed.from.parishWritten, listed.area, listed.birthplace].forEach(function (x) { var f = x ? fold(x) : ""; if (f && !map[f]) paired.push({ ph: f, ccs: null }); });
    return asked.concat(paired, leftAsk, want).filter(function (w) { var k = w.ph + "|" + (w.ccs || []).join() + (w.near ? "|near" : ""); if (w.ph.length < 4 || neverAsked(w.ph) || seen[k] || (given && given[w.ph] && !w.town)) return false;   /* «Hamilton, New Zealand»: a name that is also a person's is the place when a country follows it */ if (!w.near && !w.ccs && !w.more && map[w.ph]) return false; seen[k] = 1; return true; }).slice(0, 16);
  }
  /* one gazetteer row as a place row; `alt` is how many other names the gazetteer lists for it: a city has many, a village few, and among namesakes that is the importance */
  function gazRow(ph, r) { var row = { i: "g-" + ph.replace(/ /g, "-") + "-" + String(r[3]).toLowerCase() + "-" + Math.round(r[1] * 100), n: r[0], y: r[1], x: r[2], cc: r[3], c: 0, gaz: 1, alt: (r[4] || []).length }; if (r[7] > 0) row.pop = r[7]; return row; }   /* pop: how many digits the place's population has (the shard's slot 7), when the shard says */
  /* rows from a gazetteer shard are [name, lat, lon, cc, otherNames]; the ones that are this name are added to the map */
  function gazMerge(map, w, shardRows) {
    var fold = S.fold, hit = (shardRows || []).filter(function (r) { return fold(r[0]) === w.ph || (r[4] || []).some(function (a) { return fold(a) === w.ph; }); });
    if (w.near) {   /* every namesake, none preferred and none dropped: which is meant is decided by distance (nearResolve) */
      var box = map["#near"] || (map["#near"] = Object.create(null));
      box[w.ph] = hit.slice(0, 80).map(function (r) { return gazRow(w.ph, r); });
      return box[w.ph].length;
    }
    /* THE LIVE SHARD SAYS HOW BIG EACH NAMESAKE IS (slot 7: the digits of its population) and how many other names it has: the larger, better-named place first, and the shard's own
       order among equals (Verdun in France has 6 other names and a town of that size; the shard lists the borough of Montreal before it). A shard without slot 7 sorts as before. */
    hit = hit.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (b.r[7] || 0) - (a.r[7] || 0) || Math.min(6, (b.r[4] || []).length) - Math.min(6, (a.r[4] || []).length) || a.i - b.i; }).map(function (x) { return x.r; });
    if (w.ccs) hit = hit.filter(function (r) { return w.ccs.indexOf(r[3]) > -1; });
    /* a place that has the name as its OWN name comes before, and instead of, a place that only lists it among its other names
       (Clifden in Galway, not Rathgarvan in Kilkenny, whose list of names happens to include "Clifden") */
    var own = hit.filter(function (r) { return fold(r[0]) === w.ph; }); if (own.length) hit = own;
    /* a REGION row put in front of the word before the gazetteer answered (withRegions) gives way: the shard's own places are the better evidence, and the next reading decides afresh */
    if ((map[w.ph] || []).some(function (r) { return r.region; })) map[w.ph] = map[w.ph].filter(function (r) { return !r.region; });
    var have = map[w.ph] || [], part = partialOnly(have, w.ph);
    if (part) hit = own;   /* the index has the name only inside others (Peoria County, Pozzuolo del Friuli): only a place of that very name counts, and the county's own middle is no duplicate of it */
    /* a town asked for by «Town, Country» is not a duplicate of the department or county around it that only carries its name */
    var twin = function (r) { return part ? null : have.filter(function (h) { return h.cc === r[3] && h.y != null && Math.abs(h.y - r[1]) < 0.25 && Math.abs(h.x - r[2]) < 0.25 && (!w.town || fold(String(h.n).replace(/\s*\([^)]*\)/g, "")) === w.ph); })[0] || null; };
    var order = hit.map(function (r) { return { r: r, t: twin(r) }; });   /* the gazetteer's own order, each row with the Atlas row that is the same place, if any */
    hit = order.filter(function (x) { return !x.t; }).map(function (x) { return x.r; });
    hit = hit.slice(0, w.ccs || part ? 20 : 8); if (!hit.length) return 0;
    var rows = hit.map(function (r) { return gazRow(w.ph, r); });
    /* THE GAZETTEER'S ORDER IS ITS IMPORTANCE (Dresden in Germany before the Dresdens of Ohio and Ontario), and an index that holds the name only as bare rows (no
       volumes, no count) has no evidence to put one of its own first. David, on Dresden: «isnt dresden in germany?». Where the index has a row with books or a count,
       it still comes first, as before. */
    var bare = !w.ccs && !part && have.length && (thin(have) || weak(have));
    if (bare && order.some(function (x) { return x.t; })) {
      /* THE ATLAS ROW KEEPS THE PLACE THE GAZETTEER GAVE IT. The gazetteer's first Prague is the one in Czechia; the Atlas holds that very place, so the gazetteer's row was dropped as a duplicate and the
         Pragues of Oklahoma, Nebraska and Arkansas came first (Prague, and Johannesburg, read in the US). The dropped twin hands its rank, and its count of other names, to the Atlas row. */
      var used = [], seq = [];
      order.forEach(function (x) {
        if (x.t) { if (used.indexOf(x.t) < 0) { used.push(x.t); seq.push(Object.assign({}, x.t, { alt: Math.max(x.t.alt || 0, (x.r[4] || []).length) }, x.r[7] > 0 ? { pop: x.r[7] } : null)); } }
        else { var gr = rows[hit.indexOf(x.r)]; if (gr) seq.push(gr); }
      });
      map[w.ph] = seq.concat(have.filter(function (h) { return used.indexOf(h) < 0; }));
      return rows.length;
    }
    map[w.ph] = part ? rows.concat(have.map(function (h) { return Object.assign({}, h, { partial: 1 }); })) : bare ? rows.concat(have) : (map[w.ph] || []).concat(rows);   /* the place itself comes before the counties and villages that only carry its name */
    return rows.length;
  }

  /* WHAT A PLACE WAS CALLED. place-aliases.json (built from the places' own older names and the dated-names catalogue) maps a whole folded name
     to the Atlas places that answer to it: Fiume to Rijeka, Pola to Pula, Gallignana to Gracisce. The index row only carries these as one long
     string, so a place with several older names lost them; here each name is its own key. A name that is also an ordinary word, a month, a trade
     or a given name is left out, as the index's own words are. Rows are copies marked `al`, so the place is the same place. */
  function aliasMerge(map, rows, al, given) {
    var byId = Object.create(null), added = 0;
    rows.forEach(function (r) { if (r && r.i != null && !byId[r.i]) byId[r.i] = r; });
    Object.keys(al || {}).forEach(function (k) {
      if (k.length < 4 || STOP[k] || COMMON[k] || OCC[k] || MONTHS[k] || (given && given[k])) return;
      (al[k] || []).forEach(function (id) {
        var r = byId[id]; if (!r) return;
        var list = map[k] || (map[k] = []);
        if (list.some(function (x) { return x.i === r.i; })) return;
        list.push(Object.assign({}, r, { al: 1 })); added++;
      });
    });
    return added;
  }

  /* A COUNTRY THE ATLAS HOLDS NO PLACE IN is still a country: Israel, in a story, is not a village in Mexico. The middle of each country from
     country-points.json is added for the ones the index has no rows for, so a country named in a story is a stop at its middle. */
  function countryPoints(map, list) {
    var cen = map && map["#country"], n = 0; if (!cen) return 0;
    (list || []).forEach(function (c) { if (c && c.cc && !cen[c.cc] && typeof c.x === "number" && typeof c.y === "number") { cen[c.cc] = { x: c.x, y: c.y }; n++; } });
    return n;
  }

  /* ---- THE LIFE AS TOLD ---------------------------------------------------------------------------------------------------
     People tell more than where and when: "he loved ice cream and had dark hair and was a world class runner, married twice, the second wife
     divorced him and took his money and he went to jail, then met his third wife in a snow storm, it was love at first sight". None of that is
     a place or a year, and none of it may be dropped, guessed at or turned into a fact. This reads a story clause by clause and keeps each
     clause that says how they looked, what they loved, what they were like, how a marriage went, what went wrong, what they gave up or wanted,
     the weather and the world around them, and how they died, in the words the story used, under a plain heading. Nothing is looked up from it:
     a clause is "as told", never "found". A clause can sit under more than one heading. */
  var LIFE_GROUPS = [
    { key: "looks", title: "How they looked", re: /\b(hair|eyes|beard|mou?stache|freckle\w*|complexion|handsome|beautiful|pretty|good[- ]looking|bald|tall|slim|stout|scar\w*|limp\w*|tattoo\w*|looked like|resembl\w+|wore|dressed|blond\w*|brunette|red[- ]?head\w*|grey[- ]haired|gray[- ]haired)\b/i },
    { key: "loves", title: "What they loved", re: /\b(lov(?:ed|es)(?! at first)|loving (?:to|the|his|her|their|every)|enjoyed|adored|fond of|favou?rite|passion(?:ate)? (?:for|about)|hobb(?:y|ies)|obsessed|couldn'?t resist|never without)\b/i },
    { key: "character", title: "What they were like", need: /\b(he|she|they|i|we|man|woman|boy|girl|father|mother|grandfather|grandmother|grandad|grandma|nonno|nonna|uncle|aunt|his|her|their|was|were|became|got|grew|always)\b/i, re: /\b(loving|devoted|caring|brave|kind|generous|gentle|stubborn|hard[- ]?working|strict|funny|funn(?:ier|iest)|kindest|bravest|strongest|strong|weak|honest|selfish|greedy|hot[- ]tempered|quiet|shy|proud|angry|furious|jealous|bitter|clever|wise|religious|devout|musical|gifted|talented|brilliant|famous|respected|feared|loyal|cheerful|stern|warm|cold|humble|ambitious|lazy|lucky|unlucky|wild|charming|serious|heartbroken|ashamed|lonely|temper|world[- ]class|champion|runner|swimmer|dancer|singer|storyteller|boxer|wrestler|footballer|athlete|fighter|leader|hero)\b/i },
    { key: "romance", title: "Love and marriage", re: /(divorc\w+|separated|remarried|widow\w*|annul\w+|bigam\w+|eloped?|\b(?:first|second|third|fourth|fifth|1st|2nd|3rd) (?:wife|husband|marriage)\b|\b(?:twice|three times|four times)\b.*\bmarried|\bmarried\b.*\b(?:twice|three times|four times)\b|love at first|fell in love|sweetheart|courted|courtship|proposed|engaged|affair|cheated|left (?:him|her)|true love|\bmet (?:his|her|a|the|their)\b)/i },
    { key: "family", title: "The family around them", re: /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|no|many|several) (children|kids|sons|daughters|boys|girls|grandchildren|brothers|sisters|siblings)\b|\b(childless|adopted|stepchild\w*|twins|orphan\w*|raised by|brought up by|foster\w*)\b/i },
    { key: "hard", title: "Hard times", not: /\b(?:never|not|didn'?t|hadn'?t) lost\b|\blost (?:his|her|their) (?:faith|temper|mind|way)\b/i, re: /\b(beat(?:ing|s)? (?:his|her|the|their)|hit (?:his|her|the)|jail|prison|imprison\w+|arrest\w+|convict\w+|sentenced|trial|fined|executed|hanged|deport\w+|intern(?:ed|ment)|camp|prisoner|fled|escaped|refugee|exile\w*|bankrupt\w*|lost (?:his|her|their|everything|the|a)\b|los(?:ing|s of) (?:the|his|her|their|everything|a)\b|took (?:his|her|their|the) (?:money|house|land|farm|home|children|everything)|everything in it|stole|robbed|poverty|poor|starv\w+|hunger|evict\w+|homeless|stillborn|miscarriage|lost a child|illness|sick|disease|injur\w+|accident|crippled|disabled|blind|drank|drunk|alcohol\w*|gambl\w+|debt|fired|unemployed|strike|lockout|war|battle|conscript\w+|drafted|enlisted|fought|wounded|shot|beaten|abus\w+|violen\w+)\b/i },
    { key: "health", title: "Illness and injury", re: /\b(diph?th?e?r(?:ia|a)|tuberculosis|\bTB\b|consumption|cholera|typhoid|typhus|smallpox|measles|polio|scarlet fever|rheumatic fever|whooping cough|influenza|\bflu\b|pneumonia|malaria|dysentery|tetanus|cancer|leuk(?:a)?emia|epilepsy|paralys\w+|sickly|illness|disease|fever|infection|ill(?= (?:for|with|from|as a|when|in))|sick(?= (?:for|with|from|as a|when|in))|(?:nearly|almost) died|(?:close|near) to death|injur\w+|wounded|broke (?:his|her|their) \w+|lost (?:his|her|their) (?:leg|arm|eye|sight|hearing|hand|foot|voice)|went (?:blind|deaf)|had (?:an? )?(?:operation|surgery)|in (?:the )?hospital)\b/i },
    { key: "gave", title: "What they gave up", re: /\b(sacrific\w+|gave up|went without|worked (?:two|three|\w+ )?jobs|sent money|sending money|saved (?:every|up)|never went back|never saw (?:his|her|them|their)|left (?:his|her|their) (?:family|children|home|village|country)|left behind|put (?:his|her) children)\b/i },
    { key: "wanted", title: "What they wanted", re: /\b(wanted|dreamed|dreamt|hoped|longed|wished|ambition|aspired|planned to|always wanted|yearned|promised)\b/i },
    { key: "world", title: "The weather and the world around them", re: /\b(snow\w*|blizzard|storm\w*|flood\w*|drought|famine|frost\w*|freezing|heat ?wave|earthquake|volcano|eruption|hurricane|cyclone|typhoon|monsoon|tornado|landslide|avalanche|shipwreck\w*|bushfire|fire|epidemic|plague|cholera|locusts|hard winter|bitter winter|voyage|crossing|steamer)\b/i }
  ];
  /* the causes a story may give for a death, as told; "of / from / after / due to" or the verb itself carries it */
  var CAUSE_RE = /\b(tuberculosis|consumption|\bTB\b|cholera|typhoid|typhus|smallpox|measles|diphtheria|scarlet fever|whooping cough|spanish (?:flu|influenza)|influenza|the flu|\bflu\b|pneumonia|malaria|dysentery|the plague|\bplague\b|(?:(?:lung|breast|bowel|colon|prostate|stomach|liver|skin|brain|bone|throat|pancreatic|ovarian|cervical|bladder|kidney|blood)\s+)?cancer|leuk(?:a)?emia|heart attack|heart failure|heart disease|stroke|childbirth|giving birth|old age|natural causes|accident|mining accident|mine collapse|fire|drowning|starvation|famine|exposure|frostbite|suicide|his own life|her own life|the war|war|battle|combat|bombing|air raid|execution|murder|stabbed|poison(?:ed|ing)?|infection|fever|a long illness|illness|kidney failure|diabetes|covid(?:-19)?|coronavirus|polio|sepsis|gangrene|wounds)\b/i;
  var DEATH_RE = /\b(died|dies|passed away|killed|drowned|murdered|executed|hanged|shot dead|perished|lost (?:his|her) life|took (?:his|her) own life|succumbed|was lost at sea|was lost)\b([^.;!?\n]*)/i;
  var LIFE_ITEM = "(?:\\p{Lu}[\\p{L}'\u2019-]+|(?:one|a|an)\\s+\\p{L}+(?:\\s+\\p{L}+)?)";
  var LIFE_LIST = new RegExp("\\b(?:are|were|named|called|include[sd]?|including|namely)\\s+" + LIFE_ITEM + "(?:\\s*,\\s*(?:and\\s+)?" + LIFE_ITEM + ")+(?:\\s+and\\s+" + LIFE_ITEM + ")?", "gu");
  function readLife(t, ctx, out) {
    var text = String(t || "").replace(/\s+/g, " "), groups = Object.create(null), any = 0, seen = Object.create(null);
    function add(key, clause) {
      if (clause === clause.toUpperCase() && /\p{L}{3}/u.test(clause)) clause = clause.toLowerCase().replace(/\bi\b/g, "I");   /* typed in capitals: told in sentence case, so the kin prefix below still reads */
      clause = clause.replace(/\u0001/g, ",").replace(/ \u0002 /g, " and ");
      var c = clause.replace(/^[\s,;:-]+|[\s,;:.!?-]+$/g, "").replace(/^(?:and|but|then|so|yet|because|until|after|when|while|before|that|who|which)\s+/i, "")
        .replace(/^(?:[Mm]y|[Oo]ur|[Hh]is|[Hh]er|[Tt]heir)\s+(?:great[- ])*(?:grand\w+|father|mother|dad|mum|mom|uncle|aunt|brother|sister|husband|wife)(?:\s+(?:from|of|in)\s+\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)?\s+(?=\p{L})/u, "");
      if (c.length < 6 || c.length > 160 || c.split(" ").length < 2) return;
      var k = key + "|" + c.toLowerCase(); if (seen[k]) return; seen[k] = 1;
      (groups[key] = groups[key] || []); if (groups[key].length < 6) { groups[key].push(c.charAt(0).toUpperCase() + c.slice(1)); any++; }
    }
    text.split(/(?<=[.!?])\s+/).forEach(function (sent) {
      /* «Their 5 kids are Katica, Zora, Anica, Stjepan, and one unknown brother» is one thing told, not five clauses: the commas in a list of names stay with it */
      sent = sent.replace(LIFE_LIST, function (m) { return m.replace(/,/g, "\u0001").replace(/\s+and\s+/g, " \u0002 "); });
      sent.split(/\s*[,;]\s*|\s+(?:and|but|then|so|yet|because|until|after|when|while|before|though|although|that|who|which)\s+/i).forEach(function (cl) {
        if (!cl || !cl.trim()) return;
        LIFE_GROUPS.forEach(function (g) { if (g.re.test(cl) && (!g.need || g.need.test(cl)) && !(g.not && g.not.test(cl))) add(g.key, cl); });
      });
    });
    /* how many times married: "married twice", "his third wife", "remarried" */
    var ord = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 }, times = { twice: 2, "three times": 3, "four times": 4, "five times": 5 }, n = 0, mt;
    (text.match(/\b(first|second|third|fourth|fifth) (?:wife|husband)\b/gi) || []).forEach(function (m) { n = Math.max(n, ord[m.split(" ")[0].toLowerCase()]); });
    if ((mt = /\bmarried (twice|three times|four times|five times)\b/i.exec(text))) n = Math.max(n, times[mt[1].toLowerCase()]);
    if (/\bremarried\b/i.test(text)) n = Math.max(n, 2);
    /* how they died: the cause, the year, the age, the place named in that stretch, all as told */
    var died = null, dm = null, dre = new RegExp(DEATH_RE.source, "gi"), dx;
    while ((dx = dre.exec(text))) { if (!/\b(?:nearly|almost|barely|just about|could have|might have|may have|would have|should have|didn'?t|did not|never|not)\s+$/i.test(text.slice(Math.max(0, dx.index - 18), dx.index))) { dm = dx; break; } dre.lastIndex = dx.index + dx[1].length; }   /* "nearly died" is a life that went on; the words after it may hold a real death */
    if (dm) {
      var whole = dm[0], cm = CAUSE_RE.exec(whole), ym = /\b(1[4-9][0-9]{2}|20[0-2][0-9])\b/.exec(whole), am = /\b(?:aged?|at the age of|at)\s+(\d{1,3})\b/i.exec(whole);
      var verbCause = /^(drowned|murdered|executed|hanged|shot dead|killed|perished|succumbed|took)/i.test(dm[1]) ? dm[1].toLowerCase().replace(/^took .*/, "took their own life") : "";
      died = { clause: whole.replace(/[\s,;]+$/, ""), cause: cm ? cm[1].replace(/^the /i, "").toLowerCase() : "", verb: verbCause, year: ym ? Number(ym[1]) : null, age: am ? Number(am[1]) : null };
      var after = /\b(?:after|following)\s+(?:a|an|the|his|her)\s+([^.;,]+)/i.exec(whole);
      if (!died.cause && after) died.cause = after[1].trim().toLowerCase();
      if (!died.cause && verbCause) died.cause = verbCause;
      if (!died.cause && /\b(?:in|at) the war\b/i.test(whole)) died.cause = "the war";
      if (/own life|suicide/i.test(died.cause + " " + whole)) died.cause = "taking their own life";
      else if (died.verb === "killed" && died.cause && /^(war|battle|combat|bombing|air raid)$/.test(died.cause)) died.cause = "killed in the " + died.cause;
      else if (died.verb === "killed" && died.cause && /^(accident|mining accident|mine collapse|fire)$/.test(died.cause)) died.cause = "killed in " + (/^accident|^a/.test(died.cause) ? "an " : "a ") + died.cause;
      any++;
    }
    /* "5 children and 12 grandchildren": counts only, nobody is named */
    var NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20 }, counts = {}, cre = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty)\s+(children|kids|grandchildren|grandkids|sons|daughters)\b/gi, cm2;
    while ((cm2 = cre.exec(text))) { if (/\b(?:one|(?:the\s+)?(?:eldest|oldest|youngest)(?:\s+child)?)\s+of\s+(?:the\s+)?$/i.test(text.slice(Math.max(0, cm2.index - 26), cm2.index))) continue;   /* «the youngest of six children»: his brothers and sisters, not his children */ var kk = /grand/i.test(cm2[2]) ? "grandchildren" : /^(children|kids)$/i.test(cm2[2]) ? "children" : cm2[2].toLowerCase(), nn = /^\d/.test(cm2[1]) ? Number(cm2[1]) : NUMS[cm2[1].toLowerCase()]; if (nn && counts[kk] == null) counts[kk] = nn; }
    /* what they were ill with, as told ("had diphtheria"), spelt properly; and whether they came close to dying of it */
    var ILLS = [[/\bdiph?th?e?r(?:ia|a)\b/i, "diphtheria"], [/\b(?:tuberculosis|TB|consumption)\b/i, "tuberculosis"], [/\bcholera\b/i, "cholera"], [/\btyphoid\b/i, "typhoid"], [/\btyphus\b/i, "typhus"], [/\bsmallpox\b/i, "smallpox"], [/\bmeasles\b/i, "measles"], [/\bpolio\b/i, "polio"], [/\bscarlet fever\b/i, "scarlet fever"], [/\bwhooping cough\b/i, "whooping cough"], [/\b(?:influenza|flu)\b/i, "influenza"], [/\bpneumonia\b/i, "pneumonia"], [/\bmalaria\b/i, "malaria"], [/\bdysentery\b/i, "dysentery"], [/\btetanus\b/i, "tetanus"], [/\bcancer\b/i, "cancer"]], illness = [];
    ((groups.health) || []).forEach(function (x) { ILLS.forEach(function (il) { if (il[0].test(x) && illness.indexOf(il[1]) < 0 && !(died && died.cause === il[1])) illness.push(il[1]); }); });
    var nearDeath = /\b(?:nearly|almost) (?:died|dying|lost (?:his|her|their) life)\b|\b(?:close|near) to death\b/i.test(text);
    /* the death is told once, under its own heading, not again as a hard time */
    if (died) Object.keys(groups).forEach(function (k) { groups[k] = groups[k].filter(function (x) { var a = x.toLowerCase(), b = died.clause.toLowerCase(); return b.indexOf(a) < 0 && a.indexOf(b) < 0 && !(died.cause && a.replace(/^(?:he|she|they) (?:was |were )?/, "") === died.cause); }); });
    var occ = (out && out.occupations) || [];
    var gl = LIFE_GROUPS.map(function (g) { return { key: g.key, title: g.title, items: groups[g.key] || [] }; }).filter(function (g) { return g.items.length; });
    return { groups: gl, illness: illness, nearDeath: nearDeath,
      married: n, died: died, occupations: occ, counts: counts, n: gl.reduce(function (a, g) { return a + g.items.length; }, 0) + (n > 1 ? 1 : 0) + (died ? 1 : 0) + occ.length };
  }
  /* The events the Atlas holds for the years of a death that the cause may mean: an influenza death in 1919 and the 1918 pandemic; a famine; a world war
     for "killed in the war". Said as "may be what is meant", never as the cause. `mort` is mortality.json. */
  function lifeEvents(life, mort) {
    var out = [];
    if (!life || !life.died || !mort || !mort.events || life.died.year == null) return out;
    var y = life.died.year, c = (life.died.cause || "") + " " + (life.died.clause || ""), tests = [];
    if (/influenza|\bflu\b/i.test(c)) tests.push(function (e) { return /influenza/i.test(e.n); });
    if (/cholera/i.test(c)) tests.push(function (e) { return /cholera/i.test(e.n); });
    if (/plague/i.test(c)) tests.push(function (e) { return /plague/i.test(e.n); });
    if (/typhus|smallpox|typhoid/i.test(c)) tests.push(function (e) { return e.ty === "epidemic"; });
    if (/famine|starv/i.test(c)) tests.push(function (e) { return e.ty === "famine"; });
    if (/\bwar\b|battle|combat|bombing|air raid/i.test(c)) tests.push(function (e) { return e.ty === "war" && e.g; });
    if (!tests.length) return out;
    mort.events.forEach(function (e) { if (e.f <= y && (e.t == null || e.t >= y) && tests.some(function (f) { return f(e); })) out.push({ n: e.n, f: e.f, t: e.t }); });
    return out.slice(0, 3);
  }
  /* The block for the report: each group under its plain heading, then what usually leaves a record, in words. Never a finding. */
  function lifeBlock(life, mort) {
    if (!life || !life.n) return null;
    var box = el("div", null, "lf-life");
    box.append(el("p", "What the story said about the person, in its own words. It is kept as told: none of it is looked up or checked, and none of it is a record.", "cap"));
    function group(title, items, cls) { if (!items.length) return; var d = el("div", null, "lf-life-g" + (cls ? " " + cls : "")); d.append(el("h4", title, "lf-life-h")); var ul = el("ul", null, "lf-life-l"); items.forEach(function (x) { ul.append(el("li", x)); }); d.append(ul); box.append(d); }
    if (life.occupations.length) group("Work", [life.occupations.join(", ")]);
    if (life.died) {
      var dd = life.died, bits = [];
      if (dd.cause) bits.push("Cause: " + dd.cause.replace(/^(?:of|from) /, ""));
      if (dd.year != null) bits.push("Year: " + dd.year);
      if (dd.age != null) bits.push("Age: " + dd.age);
      bits.push("As told: \u201c" + dd.clause.charAt(0).toUpperCase() + dd.clause.slice(1) + "\u201d");
      var evs = lifeEvents(life, mort);
      if (evs.length) bits.push("The Atlas holds, for those years: " + evs.map(function (e) { return e.n + " (" + e.f + (e.t != null && e.t !== e.f ? "\u2013" + e.t : "") + ")"; }).join("; ") + ". That may be what is meant; it is not the cause.");
      group("How they died", bits);
    }
    if (life.married > 1) group("Marriages", ["Married " + (life.married === 2 ? "twice" : life.married + " times") + ", as told. Each marriage leaves its own record."]);
    life.groups.forEach(function (g) { group(g.title, g.items); });
    var hints = [];
    if (life.groups.some(function (g) { return g.key === "health"; })) hints.push("a hospital, dispensary or school health register, and letters or a diary from those years");
    if (life.died) hints.push("a death record, a burial entry or a newspaper notice, which often name the cause");
    if (life.married > 1 || life.groups.some(function (g) { return g.key === "romance" && g.items.some(function (x) { return /divorc|separat|annul/i.test(x); }); })) hints.push("one marriage record for each marriage, and a divorce or court file where it ended in one");
    if (life.groups.some(function (g) { return g.key === "hard" && g.items.some(function (x) { return /jail|prison|arrest|convict|sentenc|trial|fined|deport|intern/i.test(x); }); })) hints.push("court, police or prison registers and the local newspaper");
    if (life.groups.some(function (g) { return g.key === "hard" && g.items.some(function (x) { return /war|battle|conscript|draft|enlist|fought|wounded|prisoner/i.test(x); }); })) hints.push("military service and prisoner-of-war records");
    if (hints.length) box.append(el("p", "Where such things usually leave a record: " + hints.join("; ") + ". These are places to look, not findings.", "cap"));
    return box;
  }

  /* A country written in the story ("Worthington, United States") says which of the same-named places is meant: places in the countries the
     story names come first, and the words of a country's long name ("United States of America") are not themselves places. */
  /* A NAME SEVERAL PLACES BEAR is read as the one it nearly always means (Glasgow in Scotland, Montevideo in Uruguay, York in England), unless the story's own
     words say another: «Glasgow» in a story of Nova Scotia is New Glasgow. The others stay behind it, offered as «did you mean». [the usual country, [words that say
     otherwise, that country] ...] */
  var USUAL = {
    glasgow: ["GB", [/\b(?:nova scotia|new glasgow|pictou)\b/, "CA"]], york: ["GB", [/\b(?:ontario|toronto)\b/, "CA"]], perth: ["AU", [/\b(?:scotland|scottish|perthshire|dundee)\b/, "GB"], [/\bontario\b/, "CA"]],
    naples: ["IT", [/\bflorida\b/, "US"]], montevideo: ["UY", [/\b(?:italy|italian)\b[^.]{0,30}\bmontevideo\b|\bmontevideo,? italy\b/, "IT"]], bavaria: ["DE", [/\b(?:veneto|treviso)\b/, "IT"]],
    sydney: ["AU", [/\b(?:nova scotia|cape breton)\b/, "CA"]], melbourne: ["AU", [/\b(?:florida)\b/, "US"], [/\bquebec\b/, "CA"]], adelaide: ["AU"], brisbane: ["AU"], hobart: ["AU"], fremantle: ["AU"], wellington: ["NZ", [/\b(?:somerset|shropshire)\b/, "GB"]], auckland: ["NZ"],
    bergen: ["NO", [/\b(?:new jersey|hackensack|paterson|bergenfield)\b/, "US"], [/\b(?:netherlands|holland|dutch|alkmaar|noord-holland)\b/, "NL"], [/\b(?:germany|german|r[uü]gen|celle)\b/, "DE"]], stavanger: ["NO"],
    siberia: ["RU", [/\b(?:mexico|sonora|chihuahua)\b/, "MX"]], gallipoli: ["TR", [/\b(?:italy|italian|puglia|apulia|lecce|taranto)\b/, "IT"]],
    hull: ["GB", [/\b(?:quebec|gatineau|ottawa|ontario)\b/, "CA"], [/\b(?:massachusetts|iowa|georgia|illinois|texas)\b/, "US"]], portsmouth: ["GB", [/\b(?:new hampshire|virginia|ohio|maine|rhode island|maryland|iowa)\b/, "US"]],
    subotica: ["RS", [/\b(?:croatia|croatian|hrvatska|slavonia|podravina|virovitica|podravska|pitomaca|kontovac)\b/, "HR"]],
    bohemia: ["CZ", [/\b(?:new york|long island|suffolk|ronkonkoma)\b/, "US"]], moravia: ["CZ", [/\b(?:new york|iowa|cayuga)\b/, "US"]], goa: ["IN"],
    lyon: ["FR"], krakow: ["PL"], warsaw: ["PL", [/\bindiana\b/, "US"]], dublin: ["IE", [/\b(?:ohio|georgia|california)\b/, "US"]], cork: ["IE"], milan: ["IT", [/\b(?:michigan|ohio|tennessee)\b/, "US"]], florence: ["IT", [/\b(?:alabama|carolina|arizona)\b/, "US"]], birmingham: ["GB", [/\balabama\b/, "US"]], manchester: ["GB", [/\bnew hampshire\b/, "US"]],
    ennis: ["IE", [/\btexas\b/, "US"]], manila: ["PH", [/\b(?:utah|arkansas)\b/, "US"]], paris: ["FR", [/\b(?:texas|kentucky|ontario)\b/, "US"]], cambridge: ["GB", [/\b(?:massachusetts|harvard|boston)\b/, "US"]], hamburg: ["DE"], windsor: ["GB", [/\b(?:ontario|detroit)\b/, "CA"]]
  };
  /* Two names the index has no row for in the sense a family story usually means: a region of central Europe, and the mining town of Montana */
  var SPANISH = /\b(?:spain|spanish|espana|lugo|coruna|vigo|ourense|orense|pontevedra|santiago de compostela|galego|gallego)\b/;
  function usualPlaces(cands, tokens, ctx) {
    var src = (ctx && ctx.hintTokens) || tokens, all;
    if (ctx && ctx.__joined && ctx.__joined.of === src) all = ctx.__joined.s; else { all = " " + src.join(" ") + " "; if (ctx) ctx.__joined = { of: src, s: all }; }
    cands.forEach(function (c) {
      if (!c.rows || !c.rows.length) return;
      if (c.word === "galicia" && !SPANISH.test(all) && !(c.rows[0] && c.rows[0].i === "n-galicia-central"))
        c.rows = [{ i: "n-galicia-central", n: "Galicia (central Europe, now Poland and Ukraine)", cc: "PL", x: 22.77, y: 49.78, a: 1, c: 0, w: 1, country: true, gaz: true, usual: 1 }].concat(c.rows.filter(function (r) { return r.cc === "ES" && r.i !== "n-galicia-central"; }));
      if (c.word === "butte" && /\b(?:montana|copper|anaconda)\b/.test(all) && !(c.rows[0] && c.rows[0].i === "n-butte-montana"))
        c.rows = [{ i: "n-butte-montana", n: "Butte (Montana)", cc: "US", x: -112.53, y: 46.0, a: 1, c: 0, w: 1, gaz: true, usual: 1 }].concat(c.rows.filter(function (r) { return r.i !== "n-butte-montana"; }));
      if (c.word === "bohemia" && !/\b(?:new york|long island|suffolk|ronkonkoma)\b/.test(all) && !c.rows.some(function (r) { return r.cc === "CZ" && S.fold(String(r.n)) === "bohemia"; }))
        c.rows = [{ i: "n-bohemia-cz", n: "Bohemia", cc: "CZ", x: 14.4, y: 49.9, a: 1, c: 0, w: 1, country: true, gaz: true, usual: 1 }].concat(c.rows.filter(function (r) { return r.cc !== "US"; }), c.rows.filter(function (r) { return r.cc === "US"; }));   /* «from Bohemia»: the kingdom, not a village on Long Island */
      if (c.word === "siberia" && !/\b(?:mexico|sonora|chihuahua|greece|naxos)\b/.test(all) && !(c.rows[0] && c.rows[0].i === "n-siberia-ru"))
        c.rows = [{ i: "n-siberia-ru", n: "Siberia (Russia)", cc: "RU", x: 90, y: 62, a: 1, c: 0, w: 1, country: true, gaz: true, usual: 1 }].concat(c.rows);   /* «deported to Siberia»: the region, not a hamlet in Mexico */
      if (c.word === "gallipoli" && /\b(?:fought|fighting|battle|campaign|landing|landings|anzac|anzacs|wounded|army|soldier|troops|regiment|battalion|war|1915|1916)\b/.test(all) && !/\b(?:italy|italian|puglia|apulia|lecce|taranto|salento)\b/.test(all) && !(c.rows[0] && c.rows[0].i === "n-gallipoli-tr"))
        c.rows = [{ i: "n-gallipoli-tr", n: "Gallipoli (Gelibolu)", cc: "TR", x: 26.67, y: 40.41, a: 1, c: 0, w: 1, gaz: true, usual: 1 }].concat(c.rows);   /* «fought at Gallipoli in 1915»: the Turkish peninsula, not the town in Puglia */
      if (c.word === "hull" && ctx && ctx.map && !/\b(?:quebec|gatineau|ottawa|ontario|massachusetts|iowa|georgia|illinois|texas|canada|canadian|america|american|united states)\b/.test(all) && !c.rows.some(function (r) { return r.cc === "GB"; })) {
        var kh = (ctx.map["kingston upon hull"] || []).filter(function (r) { return r.cc === "GB"; })[0];
        if (kh) c.rows = [Object.assign({}, kh, { usual: 1 })].concat(c.rows);   /* «born in Hull»: the English city, which the index holds as Kingston upon Hull, not the small towns in Quebec and Iowa */
      }
      var u = USUAL[c.word]; if (!u) return;
      var want = u[0]; for (var k = 1; k < u.length; k++) if (u[k][0].test(all)) want = u[k][1];
      var exact = function (r) { return S.fold(String(r.n)) === c.word; };
      var best = c.rows.filter(function (r) { return r.cc === want && exact(r); })[0] || c.rows.filter(function (r) { return r.cc === want; })[0];
      if (best && !(best === c.rows[0] && best.usual)) { var kept = best.usual ? best : Object.assign({}, best, { usual: 1 }); c.rows = [kept].concat(c.rows.filter(function (r) { return r !== best; })); }   /* "usual": not moved again by its neighbours */
    });
    return cands;
  }
  function withCountryHints(cands, tokens, ctx) { return usualPlaces(countryHints(cands, tokens, ctx), tokens, ctx); }
  function countryHints(cands, tokens, ctx) {
    if (!ctx || !ctx.countries) return cands;
    var cov = Object.create(null), hint = Object.create(null);
    /* every run of up to six words in the story, by the words joined: a country name is then one lookup, not a scan of the story per country */
    function grams(list) {
      var g = Object.create(null);
      for (var i = 0; i < list.length; i++) { var k = ""; for (var n = 0; n < 6 && i + n < list.length; n++) { k += (n ? " " : "") + list[i + n]; (g[k] = g[k] || []).push(i); } }
      return g;
    }
    var allToks = ctx.hintTokens || tokens;
    if (!ctx.__grams || ctx.__grams.of !== allToks) ctx.__grams = { of: allToks, g: grams(allToks) };   /* the whole story's runs are worked out once, not once for each stretch */
    var gAll = ctx.__grams.g, gTok = allToks === tokens ? gAll : grams(tokens);
    Object.keys(ctx.countries).forEach(function (cc) {
      [ctx.countries[cc]].concat(cc === "US" ? ["united states", "usa"] : cc === "GB" ? ["united kingdom", "uk"] : []).forEach(function (nm) {
        var w = S.fold(nm).split(" ").filter(Boolean); if (!w.length || w.length > 6) return;
        var key = w.join(" ");                                    /* countries are looked for in the whole story, the long names covered in this stretch */
        if (gAll[key]) hint[cc] = 1;
        if (gTok[key] && (w.length > 1 || nm === "usa" || nm === "uk")) gTok[key].forEach(function (i) { for (var j = i; j < i + w.length; j++) cov[j] = 1; });
      });
    });
    /* A COUNTRY THAT NO LONGER EXISTS still says where: "Salisbury, Rhodesia" is Zimbabwe's. It chooses among places of the same name and is no
       stop itself (it is a name for a time, which the era tables already hold). The few one-word ones that are also real places elsewhere
       (Persia, Iowa) only choose and are never dropped. */
    Object.keys(FORMER).forEach(function (nm) {
      var f = FORMER[nm], w = nm.split(" ");
      if (gAll[nm]) f.cc.forEach(function (cc) { hint[cc] = 1; });
      if (gTok[nm] && (w.length > 1 || f.drop)) gTok[nm].forEach(function (i) { for (var j = i; j < i + w.length; j++) cov[j] = 1; });
    });
    ctx.__hint = hint;
    if (!Object.keys(hint).length) return cands;
    cands = cands.filter(function (c) { return !cov[c.at]; });
    cands.forEach(function (c) { c.rows = c.rows.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (hint[b.r.cc] ? 1 : 0) - (hint[a.r.cc] ? 1 : 0) || a.i - b.i; }).map(function (x) { return x.r; }); });
    return cands;
  }


  /* OLD AND FOREIGN NAMES the worldwide gazetteer does not index by the name a family used ("Bombay" is a village in New Zealand and four in the US,
     never Mumbai; "Danzig" is nowhere). Each is the name people wrote for a place that is still there: [old name, modern name, country, longitude, latitude].
     The modern place is taken from the Atlas's own rows when it has them (so the card links its page), else it is a point of its own. Read from the
     Wikipedia list of exonyms and the places' own pages; only names that were THE name of one place in the period, never an ambiguous one (no "Canton",
     no "Queenstown"). Further names are added here, or to data/place-names.json (the dated catalogue) when the place is one the Atlas holds. */
  var EXO = [
    ["bombay", "Mumbai", "IN", 72.878, 19.076], ["calcutta", "Kolkata", "IN", 88.364, 22.573], ["madras", "Chennai", "IN", 80.27, 13.083], ["rangoon", "Yangon", "MM", 96.2, 16.867],
    ["moulmein", "Mawlamyine", "MM", 97.63, 16.49], ["tanjore", "Thanjavur", "IN", 79.139, 10.787], ["poona", "Pune", "IN", 73.857, 18.52], ["benares", "Varanasi", "IN", 83.0, 25.317],
    ["cawnpore", "Kanpur", "IN", 80.331, 26.449], ["simla", "Shimla", "IN", 77.173, 31.105], ["trivandrum", "Thiruvananthapuram", "IN", 76.936, 8.524], ["peking", "Beijing", "CN", 116.407, 39.904],
    ["nanking", "Nanjing", "CN", 118.797, 32.06], ["tientsin", "Tianjin", "CN", 117.362, 39.343], ["amoy", "Xiamen", "CN", 118.09, 24.48], ["saigon", "Ho Chi Minh City", "VN", 106.63, 10.823],
    ["soerabaja", "Surabaya", "ID", 112.75, -7.25], ["salonica", "Thessaloniki", "GR", 22.944, 40.64], ["salonika", "Thessaloniki", "GR", 22.944, 40.64], ["adrianople", "Edirne", "TR", 26.556, 41.677],
    ["angora", "Ankara", "TR", 32.86, 39.93], ["danzig", "Gdańsk", "PL", 18.646, 54.352], ["konigsberg", "Kaliningrad", "RU", 20.451, 54.71], ["memel", "Klaipėda", "LT", 21.144, 55.703],
    ["breslau", "Wrocław", "PL", 17.039, 51.107], ["pressburg", "Bratislava", "SK", 17.107, 48.149], ["pozsony", "Bratislava", "SK", 17.107, 48.149], ["cracow", "Kraków", "PL", 19.945, 50.065],
    ["stettin", "Szczecin", "PL", 14.553, 53.428], ["posen", "Poznań", "PL", 16.931, 52.409], ["reval", "Tallinn", "EE", 24.754, 59.437], ["libau", "Liepāja", "LV", 21.01, 56.51],
    ["dunaburg", "Daugavpils", "LV", 26.536, 55.875], ["kovno", "Kaunas", "LT", 23.904, 54.898], ["vilna", "Vilnius", "LT", 25.28, 54.687], ["telz", "Telšiai", "LT", 22.247, 55.982],
    ["kolomea", "Kolomyia", "UA", 25.04, 48.531], ["czernowitz", "Chernivtsi", "UA", 25.935, 48.292], ["agram", "Zagreb", "HR", 15.982, 45.815], ["laibach", "Ljubljana", "SI", 14.506, 46.057],
    ["spalato", "Split", "HR", 16.44, 43.508], ["ragusa", "Dubrovnik", "HR", 18.094, 42.65], ["cattaro", "Kotor", "ME", 18.771, 42.424], ["albona", "Labin", "HR", 14.123, 45.093],
    ["parenzo", "Poreč", "HR", 13.595, 45.227], ["rovigno", "Rovinj", "HR", 13.64, 45.081], ["helsingfors", "Helsinki", "FI", 24.94, 60.17], ["fredrikshald", "Halden", "NO", 11.39, 59.12],
    ["kingstown", "Dún Laoghaire", "IE", -6.135, 53.29], ["leopoldville", "Kinshasa", "CD", 15.322, -4.325], ["elisabethville", "Lubumbashi", "CD", 27.48, -11.66], ["lourenco marques", "Maputo", "MZ", 32.573, -25.966],
    ["umtali", "Mutare", "ZW", 32.67, -18.97], ["gwelo", "Gweru", "ZW", 29.82, -19.45], ["que que", "Kwekwe", "ZW", 29.82, -18.92], ["hobart town", "Hobart", "AU", 147.33, -42.88],
    ["van diemens land", "Tasmania", "AU", 146.6, -42.0], ["berlin ontario", "Kitchener", "CA", -80.49, 43.45], ["pernambuco", "Recife", "BR", -34.88, -8.05], ["batavia", "Jakarta", "ID", 106.845, -6.2],
    ["constantinople", "Istanbul", "TR", 28.978, 41.009], ["smyrna", "Izmir", "TR", 27.14, 38.42], ["trebizond", "Trabzon", "TR", 39.72, 41.0], ["christiania", "Oslo", "NO", 10.75, 59.91],
    ["lemberg", "Lviv", "UA", 24.03, 49.84], ["lwow", "Lviv", "UA", 24.03, 49.84], ["fiume", "Rijeka", "HR", 14.44, 45.33], ["pola", "Pula", "HR", 13.85, 44.87], ["esseg", "Osijek", "HR", 18.69, 45.55],
    ["zara", "Zadar", "HR", 15.23, 44.12], ["aintab", "Gaziantep", "TR", 37.38, 37.07],
    /* German names for towns of the Habsburg and Prussian lands that a family wrote on a certificate, each the one place of that name in the period (the sixth slot, where there is one, is what
       the story must show: «Brünn» with its umlaut is Brno, while «Brunn» is also a village near Vienna) */
    ["krakau", "Kraków", "PL", 19.945, 50.065], ["brunn", "Brno", "CZ", 16.608, 49.195, /br(?:\u00fc|u\u0308)nn/i], ["bruenn", "Brno", "CZ", 16.608, 49.195], ["olmutz", "Olomouc", "CZ", 17.251, 49.594], ["troppau", "Opava", "CZ", 17.906, 49.938],
    ["temeswar", "Timișoara", "RO", 21.226, 45.76], ["hermannstadt", "Sibiu", "RO", 24.15, 45.793], ["klausenburg", "Cluj-Napoca", "RO", 23.59, 46.77], ["neusatz", "Novi Sad", "RS", 19.835, 45.267],
    ["zengg", "Senj", "HR", 14.9, 44.99], ["pettau", "Ptuj", "SI", 15.87, 46.42], ["cilli", "Celje", "SI", 15.27, 46.23], ["gleiwitz", "Gliwice", "PL", 18.667, 50.294], ["kattowitz", "Katowice", "PL", 19.02, 50.26],
    ["oppeln", "Opole", "PL", 17.92, 50.667], ["liegnitz", "Legnica", "PL", 16.16, 51.21]
  ];
  var EXO_BY = (function () { var m = Object.create(null); EXO.forEach(function (e) { m[e[0]] = e; }); return m; })();
  /* THE CITY THE WORLD MEANS. "Athens", "Cairo", "Warsaw" and "Alexandria" are, in the gazetteer, mostly villages in the US (Athens, Georgia; Cairo,
     Illinois), and the city itself is often not in the index under that name. A story that names only one of them, with nothing pointing to the US,
     means the city. Each is [name as told, modern name, country, longitude, latitude]; the city is added as a reading (taken from the Atlas's own
     row when it has one, else a point) with a small lead, so a country the story names, or a state ("Athens, Georgia"), still wins. Never a stop on
     its own; only the order of the readings changes and the other is still one tap away. */
  var WORLD = [
    ["alexandria", "Alexandria", "EG", 29.92, 31.2], ["warsaw", "Warsaw", "PL", 21.01, 52.23], ["athens", "Athens", "GR", 23.73, 37.98], ["cairo", "Cairo", "EG", 31.24, 30.04],
    ["rome", "Rome", "IT", 12.5, 41.9], ["oxford", "Oxford", "GB", -1.26, 51.75], ["cambridge", "Cambridge", "GB", 0.12, 52.2], ["damascus", "Damascus", "SY", 36.3, 33.51],
    ["bethlehem", "Bethlehem", "PS", 35.2, 31.7], ["berlin", "Berlin", "DE", 13.4, 52.52], ["sparta", "Sparta", "GR", 22.43, 37.07], ["jerusalem", "Jerusalem", "IL", 35.22, 31.77],
    ["valencia", "Valencia", "ES", -0.38, 39.47], ["seville", "Sevilla", "ES", -5.98, 37.39], ["zurich", "Zürich", "CH", 8.54, 47.37], ["belfast", "Belfast", "GB", -5.93, 54.6], ["newcastle", "Newcastle upon Tyne", "GB", -1.61, 54.98],
    ["york", "York", "GB", -1.08, 53.96], ["belgrade", "Beograd", "RS", 20.46, 44.8], ["leipzig", "Leipzig", "DE", 12.37, 51.34], ["casablanca", "Casablanca", "MA", -7.59, 33.57], ["lagos", "Lagos", "NG", 3.39, 6.52],
    ["durban", "Durban", "ZA", 31.02, -29.86], ["wellington", "Wellington", "NZ", 174.78, -41.29], ["toronto", "Toronto", "CA", -79.38, 43.65], ["cologne", "Köln", "DE", 6.96, 50.94], ["hanover", "Hannover", "DE", 9.73, 52.37],
    ["nicosia", "Nicosia", "CY", 33.38, 35.17], ["lisbon", "Lisboa", "PT", -9.14, 38.72], ["geneva", "Genève", "CH", 6.14, 46.2], ["cardiff", "Cardiff", "GB", -3.18, 51.48], ["copenhagen", "København", "DK", 12.57, 55.68],
    ["moscow", "Moskva", "RU", 37.62, 55.75], ["sofia", "Sofia", "BG", 23.32, 42.7], ["strasbourg", "Strasbourg", "FR", 7.75, 48.57], ["frankfurt", "Frankfurt am Main", "DE", 8.68, 50.11], ["bratislava", "Bratislava", "SK", 17.11, 48.15],
    ["skopje", "Skopje", "MK", 21.43, 42.0], ["padua", "Padova", "IT", 11.88, 45.41], ["brunswick", "Braunschweig", "DE", 10.52, 52.27], ["valletta", "Valletta", "MT", 14.51, 35.9]
  ];
  var WORLD_BY = (function () { var m = Object.create(null); WORLD.forEach(function (e) { m[e[0]] = e; }); return m; })();
  function withWorldCities(text, ctx) {
    if (!ctx || !ctx.map) return;
    var f = " " + S.fold(text).replace(/\s+/g, " ") + " ";
    WORLD.forEach(function (e) {
      if (f.indexOf(" " + e[0] + " ") < 0) return;
      var rows = ctx.map[e[0]] || (ctx.map[e[0]] = []);
      if (rows.some(function (r) { return r.fam; })) return;
      var mine = rows.filter(function (r) { return r.cc === e[2] && S.fold(r.n) === e[0]; })[0];
      if (mine) { mine.fam = 1; return; }
      rows.push({ i: "w-" + e[0], n: e[1], cc: e[2], x: e[3], y: e[4], a: 1, c: 0, w: 1, gaz: true, fam: 1 });
    });
  }
  /* THE REGIONS A STORY NAMES. «Dalmatia», «Slavonia», «Lika» and «the Banat» are regions, and the worldwide gazetteer holds a Dalmatia in Pennsylvania, a Slavonia in Colorado and
     three Likas in the Philippines. region-words.json (built from the Atlas's own regions: each one's name, its other names and the names in its sub line) is put in the map as
     map["#region"] = {r: the regions, k: folded name -> [region, tier, name as written]}. A word of the story that is one of those names is read as the REGION, a card at
     the middle of its outline in the country that holds most of it, unless (1) a place of that name lies in the region's own countries (Bavaria, Istria: the Atlas has them;
     Zadar in Dalmatia), (2) a well-documented place of that name exists elsewhere (Aurora, Illinois: a city, not the Philippine province), or (3) the story says which: «Lika,
     Philippines». Nothing here is a finding: the card is the region the Atlas lists the name under. */
  function regionBox(map, rw) {
    if (!map || !rw || !rw.r || map["#region"]) return 0;
    var k = Object.create(null), n = 0;
    rw.r.forEach(function (x, ri) {
      [x[6] || [], x[7] || []].forEach(function (list, t) { list.forEach(function (nm) {
        var f = S.fold(nm); if (f.length < 4 || k[f] || STOP[f] || COMMON[f] || OCC[f] || MONTHS[f]) return;
        k[f] = [ri, t + 1, nm]; n++;
      }); });
    });
    Object.defineProperty(map, "#region", { value: { r: rw.r, k: k }, enumerable: false, configurable: true });   /* hidden from the word list, like "#country" */
    return n;
  }
  var REGION_BEFORE = /^(?:in|at|from|to|near|of|into|around|outside|out)$/;
  function withRegions(text, ctx) {
    var box = ctx && ctx.map && ctx.map["#region"]; if (!box) return;
    var raw = String(text || ""), re = /\p{L}[\p{L}'\u2019-]*/gu, w = [], m;
    while ((m = re.exec(raw))) w.push({ s: m[0], f: S.fold(m[0]), at: m.index });
    var done = Object.create(null);
    for (var i = 0; i < w.length; i++) for (var len = 1; len <= 3 && i + len <= w.length; len++) {
      var key = w.slice(i, i + len).map(function (x) { return x.f; }).join(" "), hit = box.k[key];
      if (!hit || done[key]) continue;
      var prev = i ? w[i - 1].s.toLowerCase() : "";
      if (!/^\p{Lu}/u.test(w[i].s) && !REGION_BEFORE.test(prev)) continue;   /* «an acre of land» is no region; «born in lika» is */
      var R = box.r[hit[0]], ccs = R[5].split(","), rows = ctx.map[key] || [];
      done[key] = 1;
      if (Object.keys(ctx.countries || {}).some(function (cc) { return S.fold(ctx.countries[cc]) === key; })) continue;   /* a country is a country (New Zealand), not the region the Atlas lists under that name */
      if (rows.some(function (r) { return !r.country && ccs.indexOf(r.cc) > -1; })) continue;   /* the Atlas, or the gazetteer, holds a place of that name in the region's own country */
      var major = rows.some(function (r) { return !r.country && (r.exo || r.fam || r.al || r.c > 0 || ((r.v || 0) >= 50 && S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === key) || (r.gaz && (r.pop || 0) >= 6) || (r.gaz && (r.alt || 0) >= 6)); });
      if (major) continue;   /* a city of that name elsewhere (Aurora, Illinois) is not the region */
      var after = []; for (var j = i + len; j < w.length && after.length < 3; j++) { if (/[.!?;]/.test(raw.slice(w[j - 1].at + w[j - 1].s.length, w[j].at))) break; after.push(w[j].f); }
      var told = ctx.countries || {}, said = false;
      Object.keys(told).forEach(function (cc) { if (ccs.indexOf(cc) > -1 || !rows.some(function (r) { return r.cc === cc; })) return; var cn = S.fold(told[cc]).split(" "); if (after.slice(0, cn.length).join(" ") === cn.join(" ") || (after[0] === "in" && after.slice(1, 1 + cn.length).join(" ") === cn.join(" "))) said = true; });
      if (said) continue;   /* «Lika, Philippines»: the story says which */
      var row = { i: "x-region-" + R[0] + "-" + key.replace(/ /g, "-"), n: hit[2], cc: R[2], x: R[3], y: R[4], a: 1, c: 0, w: 1, gaz: true, exo: key, region: R[0], regionName: R[1] };
      var list = ctx.map[key] || (ctx.map[key] = []);
      if (!list.some(function (r) { return r.i === row.i; })) { list.unshift(row); (box.put || (box.put = [])).push(key); }
    }
  }
  /* A region row lives only while one story is read: the next reading, and the gazetteer's question for the words the Atlas lacks (gazWants), must see the map as the Atlas and the shards gave it */
  function dropRegionRows(ctx) {
    var box = ctx && ctx.map && ctx.map["#region"]; if (!box || !box.put || !box.put.length) return;
    box.put.forEach(function (k) { var rows = (ctx.map[k] || []).filter(function (r) { return !r.region; }); if (rows.length) ctx.map[k] = rows; else delete ctx.map[k]; });
    box.put = [];
  }
  /* put the rows for any old name the story uses at the FRONT of its word, so "Bombay" is the city before it is a village */
  function withExonyms(text, ctx) {
    if (!ctx || !ctx.map) return;
    var f = " " + S.fold(text).replace(/\s+/g, " ") + " ";
    EXO.forEach(function (e) {
      if (f.indexOf(" " + e[0] + " ") < 0 || (e[5] && !e[5].test(String(text)))) return;
      var rows = ctx.map[e[0]] || (ctx.map[e[0]] = []);
      if (rows.some(function (r) { return r.exo === e[0]; })) return;
      var own = function (r) { return r.cc === e[2] && S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === S.fold(e[1]); };   /* the place itself, not a village whose name carries it (Zverinac (Zadar)) */
      var modern = (ctx.map[S.fold(e[1])] || []).filter(function (r) { return own(r) && r.c > 0; })[0] || (ctx.map[S.fold(e[1])] || []).filter(own)[0] || (ctx.map[S.fold(e[1])] || []).filter(function (r) { return r.cc === e[2] && r.c > 0; })[0];
      var row = modern ? Object.assign({}, modern, { exo: e[0] }) : { i: "x-" + e[0].replace(/ /g, "-"), n: e[1], cc: e[2], x: e[3], y: e[4], a: 1, c: 0, w: 1, gaz: true, exo: e[0] };
      rows.unshift(row);
    });
  }


  /* WHICH OF SEVERAL SAME-NAMED PLACES, from the rest of the story. "Brooklyn" is a village in Nova Scotia and a borough of New York; "Liverpool" is in
     Australia, Canada and England; "Perth" in Scotland and Western Australia. A story about a family names places that belong together, so each place
     is read in the country the others point to: a country named in the story counts most, a place that has only one reading counts a lot, a place with
     several counts a little in each. A place the Atlas holds records for counts a little more, and an old name's own place always wins. Only the order
     of the readings changes: nothing is dropped, and the next reading is still one tap away. */
  /* how well documented a reading is: the volumes the Atlas holds, the other names the gazetteer lists, and a place with records counts most */
  /* a city's size counts as documentation too (the shard's population digits: 6 digits is worth a thousand volumes), so a million-name city is not out-weighed by a namesake hamlet that has a few dozen volumes (Stavanger in Norway, 6 digits, against Stavanger in Illinois, none) */
  function rowWeight(r) { return r.fam || r.exo ? 9 : Math.log10(1 + (r.v || 0) + (r.alt || 0) + 100 * (r.c || 0) + (r.pop > 3 ? Math.pow(10, Math.min(7, r.pop) - 3) : 0)); }
  function withContext(cands, ctx, isNot, where) {
    var votes = Object.create(null), hint = ctx.__hint || {};
    /* a word that is no place here (the "born" of "was born in", which is also Born in the Netherlands) neither votes for a country nor pulls a reading toward itself */
    var live = isNot ? cands.filter(function (c) { return !isNot(c); }) : cands;
    Object.keys(hint).forEach(function (cc) { votes[cc] = (votes[cc] || 0) + 4; });
    function ccs(c) { var seen = Object.create(null), out = []; c.rows.forEach(function (r) { if (r.cc && !seen[r.cc]) { seen[r.cc] = 1; out.push(r.cc); } }); return out; }
    live.forEach(function (c) { if (c.country) { if (!LOOSE_US[c.word]) votes[c.country] = (votes[c.country] || 0) + 4; return; }   /* "went to America" is where they ended up, not a hint where the rest of the places are */ var l = ccs(c); if (l.length === 1) votes[l[0]] = (votes[l[0]] || 0) + 3; });   /* only a place with one reading votes: a namesake-rich country (every name has a village in the US) would win them all */
    /* and a reading near the other places of the story counts: Tanta in Egypt sits beside Alexandria and Cairo, Tanta in Bolivia beside nothing */
    function km(a, b) { var r = Math.PI / 180, dl = (b.x - a.x) * r, dn = (b.y - a.y) * r, h = Math.sin(dn / 2) * Math.sin(dn / 2) + Math.cos(a.y * r) * Math.cos(b.y * r) * Math.sin(dl / 2) * Math.sin(dl / 2); return 12742 * Math.asin(Math.sqrt(h)); }
    var located = live.filter(function (c) { return !c.country && c.rows.some(function (r) { return r.x != null && r.y != null; }); });
    function prox(self, r) {
      if (r.x == null || r.y == null) return 0;
      var sum = 0;
      located.forEach(function (c) {
        if (c === self) return;
        var best = 0; c.rows.forEach(function (o) { if (o.x == null || o.y == null) return; var d = km(r, o), k = d < 1500 ? Math.exp(-d / 1000) : 0; if (k > best) best = k;   /* beyond about 1,500 km nothing is "beside": a family's places are far apart, and distance must not tip Sydney to Nova Scotia because it is nearer Croatia */ });
        sum += best / Math.max(1, ccs(c).length);
      });
      return sum;
    }
    var typed = ctx.__typed || {};
    /* THE BEST-DOCUMENTED PLACE OF THE NAME, UNLESS THE STORY QUALIFIES IT. A word that names a city (Leeds, Sheffield, Munich, Winnipeg) is also a village in
       several other countries, and the neighbours' votes (a death in Detroit, a move to Australia, a given name that is also a US town) said little about which
       was meant: they sent Leeds to Ontario and Munich to Pennsylvania. A reading with far less behind it than a namesake in another country (volumes in the
       Atlas, or the other names the gazetteer lists) is read only when the story says so: the next word is a place that names the country («Leeds, Canada»,
       «Hamilton, Ontario», «London in Ontario»), or the row is the Atlas's own place for an old name (Salisbury is Harare) or a world name picked it. Otherwise the votes and the nearness of the other
       places are left out for it, and the reading is still one tap away. */
    var weight = rowWeight;
    function qualified(c) {   /* any one of the times the story writes the name */
      if (!where) return true;
      var tk = where.tokens, len = c.word.split(" ").length;
      for (var i = 0; i + len <= tk.length; i++) {
        if (tk.slice(i, i + len).join(" ") !== c.word) continue;
        var n = i + len;
        if (tk[n] === "in" || tk[n] === "of") n++;
        else if (!(where.ci.capAt[n] && where.ci.capAt[n].cm)) continue;
        if (cands.some(function (x) { return x !== c && x.at === n; })) return true;
      }
      return false;
    }
    cands.forEach(function (c) {
      if (c.country || (ccs(c).length < 2 && !c.rows.some(function (r) { return r.gaz && !r.exo && !r.fam; }))) return;   /* a name with several readings in one country, from the gazetteer (Peoria), is chosen by what it sits beside */
      var ws = c.rows.map(weight), asked = qualified(c);
      c.rows = c.rows.map(function (r, i) { var less = !asked && !r.al && c.rows.some(function (q, k) { return q.cc !== r.cc && ws[k] - ws[i] > 0.6 && (q.fam || q.exo || q.al || q.pop >= 5 || S.fold(String(q.n).replace(/\s*\([^)]*\)/g, "")) === c.word); });   /* the one it is weighed against is a place of that very name, or a city of 100,000+ that lists it among its names (Stavanger, which the gazetteer files under Rogaland), not a village that only carries it (Jardim América) */   /* far less documented than a namesake in another country, and not asked for */
        return { r: r, i: i, s: (less ? -3 : (votes[r.cc] || 0)) + (r.c > 0 ? 2 : 0) + (r.v > 0 ? 0.5 + Math.min(0.5, 0.2 * Math.log10(r.v)) : 0) + (r.exo ? 100 : 0) + (S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === c.word ? 1 : 0) + (r.fam ? 4 : 0) + (r.pop ? 0.25 * Math.min(7, r.pop) + 0.15 * Math.min(6, r.alt || 0) : 0) - (r.partial ? 5 : 0) + (less ? 0 : 2 * prox(c, r)) + (typed[c.word] && String(r.n).normalize("NFC").toLowerCase() === typed[c.word] ? 3 : 0) - i * 0.01 }; })
        .sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.r; });
    });
    return usualPlaces(cands, ctx.hintTokens || [], ctx);
  }


  /* «X NEAR Y». David (26 Nov 2026): «the story said Drežnik near Nova Gradiska. why arent we picking up the right one on that basis?» … «show this deduction on the
     map and in words, and if any ambiguity highlight it». Among the places called X (the Atlas's own and the gazetteer's), the Atlas's usual reading stays when it is within
     NEAR_KM of Y; when it is not, the nearest one that is takes its place; when none is, nothing moves and the page says so. The reader's own tap (ctx.pick) wins.
     Distances are straight lines between the points the Atlas holds. The record of the choice is returned with the reading, so the page can show it. */
  var NEAR_KM = 40, NEAR_FIRM_KM = 25;
  function kmBetween(a, b) { var r = Math.PI / 180, dl = (b.y - a.y) * r, dn = (b.x - a.x) * r, h = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a.y * r) * Math.cos(b.y * r) * Math.sin(dn / 2) * Math.sin(dn / 2); return 12742 * Math.asin(Math.sqrt(h)); }
  function compass(from, to) {
    var r = Math.PI / 180, dn = (to.x - from.x) * r, y = Math.sin(dn) * Math.cos(to.y * r), x = Math.cos(from.y * r) * Math.sin(to.y * r) - Math.sin(from.y * r) * Math.cos(to.y * r) * Math.cos(dn);
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(((Math.atan2(y, x) / r + 360) % 360) / 45) % 8];
  }
  function nearResolve(cands, tokens, ctx) {
    var made = [];
    cands.forEach(function (b) {
      if (b.country || tokens[b.at - 1] !== "near") return;
      var a = cands.filter(function (c) { return c !== b && !c.country && c.at + c.word.split(" ").length === b.at - 1; })[0], y = b.rows[0];
      if (!a || !y || y.x == null || y.y == null) return;
      var box = ctx.map && ctx.map["#near"], pool = [], first = null;
      a.rows.concat(box && box[a.word] || []).forEach(function (r, i) {
        if (r.x == null || r.y == null || r.i === y.i) return;
        if (pool.some(function (o) { return o.row.i === r.i || (o.row.cc === r.cc && kmBetween(o.row, r) < 3); })) return;   /* the same village from two sources: the Atlas's own row is kept */
        var o = { row: r, km: kmBetween(r, y), dir: compass(y, r) }; pool.push(o); if (i === 0) first = o;
      });
      if (!pool.length) return;
      var byKm = pool.slice().sort(function (p, q) { return p.km - q.km; }), close = byKm.filter(function (o) { return o.km <= NEAR_KM; });
      var auto = first && first.km <= NEAR_KM ? first : close.length ? byKm[0] : first || byKm[0];
      var asked = ctx.pick && ctx.pick[a.word], mine = asked ? pool.filter(function (o) { return o.row.i === asked; })[0] : null, pick = mine || auto;
      var level = !close.length ? "far" : close.length > 1 ? "two" : close[0].km > NEAR_FIRM_KM || (byKm[1] && byKm[1].km <= 2 * NEAR_KM) ? "weak" : "clear";
      if (pool.length < 2 && level !== "far") return;   /* one place of that name, and it is near: there was no choice to explain */
      var row = Object.assign({}, pick.row, { nearPick: 1 });
      a.rows = [row].concat(byKm.filter(function (o) { return o !== pick; }).map(function (o) { return o.row; }));
      made.push({ word: a.word, anchor: y, pick: row.i, auto: auto.row.i, level: level, byReader: !!mine && mine !== auto, searched: !!(box && box[a.word]),
        options: byKm.map(function (o) { return { row: o === pick ? row : o.row, km: o.km, dir: o.dir }; }) });
    });
    return made;
  }
  /* The choice in plain words. `n` is the gathered record: {word, anchor: info, pick, auto, level, byReader, searched, options: [{info, km, dir}]}. */
  function kmText(km) { return km < 1 ? "under 1 km" : Math.round(km) + " km"; }
  function nearWords(n, countries) {
    var at = n.anchor.name, chosen = n.options.filter(function (o) { return o.info.row.i === n.pick; })[0] || n.options[0], rest = n.options.filter(function (o) { return o !== chosen; });
    var bare = function (o) { return String(o.info.name).replace(/\s*\([^)]*\)/g, ""); };
    var plain = n.options.filter(function (o) { return S.fold(bare(o)) === n.word; })[0], word = plain ? bare(plain) : n.word.replace(/(^|[ -])(\p{Ll})/gu, function (m, a, c) { return a + c.toUpperCase(); });
    function label(o) { var c = countries && countries[o.info.cc] || o.info.countryName || "", nm = String(o.info.name).replace(" (" + at + ")", "");   /* «Drežnik (Nova Gradiška), … of Nova Gradiška» says it twice */
      return nm + (c ? ", " + c : ""); }
    function where(o) { return kmText(o.km) + (o.km < 1 ? " from " : " " + o.dir + " of ") + at; }
    function held(o) { var v = (o.info.cols || []).length; return v ? v + " volume" + (v === 1 ? "" : "s") + " in the Atlas" : "no records listed in the Atlas"; }
    var close = n.options.filter(function (o) { return o.km <= NEAR_KM; }).length, unsure = n.byReader ? chosen.km > NEAR_KM : n.level !== "clear", head, say;
    if (n.byReader) { head = "Your choice of " + word; say = "You chose " + label(chosen) + ", " + where(chosen) + "."; }
    else if (n.level === "far") {
      head = "Check this: no " + word + " close to " + at;
      say = (n.options.length > 1 ? "None of the " + n.options.length + " places called " + word + " that were found is within " + NEAR_KM + " km of " + at + ". The one shown is " : "The one " + word + " found is ") + where(chosen) + ", further than “near” usually means. The research plan starts from " + at + ".";
    } else if (n.level === "two") {
      head = "Not certain: more than one " + word + " fits";
      say = close + " places called " + word + " are within " + NEAR_KM + " km of " + at + ". We show " + label(chosen) + ", " + where(chosen) + (chosen === n.options[0] ? ", the nearest" : ", the Atlas's usual reading of the name") + ". Tap another to switch.";
    } else if (n.level === "weak") {
      head = "Check this choice of " + word;
      say = "We took " + label(chosen) + ", " + where(chosen) + ". Only the word “near” points to it" + (rest.length ? ", and another is not much farther off" : "") + ".";
    } else { head = "Which " + word + "? The one near " + at; say = "We took " + label(chosen) + ", " + where(chosen) + ", because the story says it is near " + at + "."; }
    if (!n.searched) say += " The worldwide gazetteer could not be read, so only the Atlas's own list was compared.";
    return { word: word, head: head, say: say, unsure: unsure, chosen: chosen, others: rest.map(function (o) { return { id: o.info.row.i, name: label(o), where: where(o), held: held(o), close: o.km <= NEAR_KM, o: o }; }) };
  }

  /* people named right after the word for what they are to someone, with the birth and death years the same sentence gives them */
  function apposed(t, ctx) {
    var out = [], seen = Object.create(null), text = String(t || "");
    var re = /\b([Mm]y|[Oo]ur|[Hh]is|[Hh]er|[Tt]heir)\s+((?:(?:older|elder|younger|little|big|eldest|youngest|late|first|second|step)\s+)?(?:grand(?:father|mother)|father|mother|dad|mum|mom|brother|sister|uncle|aunt|cousin|relative|wife|husband|son|daughter|nephew|niece))\s+(\p{Lu}[\p{L}'\u2019-]+)(?:\s+(\p{Lu}[\p{L}'\u2019-]+))?/gu, m;
    while ((m = re.exec(text))) {
      var nm = m[3].replace(/['\u2019]s$/i, ""), f = S.fold(nm);
      if (nm.length < 2 || STOP[f] || COMMON[f] || MONTHS[f] || KINW.test(f) || REL.test(nm) || (ctx.map && ctx.map[f] && !(ctx.given && ctx.given[f])) || seen[f]) continue;
      var sn = m[4] && !/['\u2019]s$/i.test(m[3]) ? m[4] : "", fs = sn ? S.fold(sn) : "";
      if (sn && (STOP[fs] || COMMON[fs] || MONTHS[fs])) sn = "";
      seen[f] = 1;
      var kin = m[2].toLowerCase().replace(/^(?:older|elder|younger|little|big|eldest|youngest|late|first|second|step)\s+/, "");
      var o = { poss: m[1].toLowerCase(), kin: /^(?:dad)$/.test(kin) ? "father" : /^(?:mum|mom)$/.test(kin) ? "mother" : kin, name: cased(nm) + (sn ? " " + cased(sn) : ""), born: null, died: null };
      var after = text.slice(m.index + m[0].length - (sn ? 0 : 0), m.index + m[0].length + 140).split(/[.!?;]/)[0];
      var nextName = /,\s*(?:while|and)?\s*\p{Lu}[\p{L}'\u2019-]+,/u.exec(after); if (nextName) after = after.slice(0, nextName.index);
      var by = /\b(?:born|b\.)\s*(?:in|about|around|c\.)?\s*(\d{4})/i.exec(after) || /\((?:b\.?\s*)?(\d{4})\s*[\u2013-]/.exec(after); if (by) o.born = +by[1];
      var dy = /\b(?:died|passed away|d\.)[^.]{0,50}?(\d{4})/i.exec(after) || /[\u2013-]\s*(\d{4})\)/.exec(after); if (dy) o.died = +dy[1];
      out.push(o);
    }
    /* "married Rosa Calabrese", "a son, Tommaso, was born", "their daughter Lucia": the wife, husband or child named in passing */
    function add(kin, poss, nm0, sn0, from) {
      var nm = String(nm0).replace(/['\u2019]s$/i, ""), f = S.fold(nm);
      if (nm.length < 2 || STOP[f] || COMMON[f] || MONTHS[f] || KINW.test(f) || REL.test(nm) || /^(?:him|her|them|me|us|you|again|someone)$/.test(f) || (ctx.map && ctx.map[f] && !(ctx.given && ctx.given[f])) || seen[f]) return;
      var sn = sn0 && !/['\u2019]s$/i.test(nm0) ? sn0 : "", fs = sn ? lastWord(sn) : ""; if (sn && (STOP[fs] || COMMON[fs] || MONTHS[fs])) sn = "";
      seen[f] = 1;
      var o = { poss: poss, kin: kin, name: cased(nm) + (sn ? " " + surnameCase(sn) : ""), born: null, died: null }, after = text.slice(from, from + 140).split(/[.!?;]/)[0];
      var by = /\b(?:born|b\.)\s*(?:in|about|around|c\.)?\s*(\d{4})/i.exec(after); if (by) o.born = +by[1];
      out.push(o);
    }
    var mre = new RegExp("\\bmarried\\s+(?:an?\\s+[\\p{L}' -]{0,25}?\\s+named\\s+)?(\\p{Lu}[\\p{L}'\u2019-]+)" + SUR_OPT, "gu"), mm;
    while ((mm = mre.exec(text))) add("spouse", "", mm[1], mm[2], mm.index + mm[0].length);
    var cre = /\b(?:a|an|the|their|his|her|my|our)\s+(?:(?:elder|older|younger|eldest|youngest|first|second|little|baby|only)\s+)*(son|daughter|child|brother|sister)(?:,|\s+named)?\s+(\p{Lu}[\p{L}'\u2019-]+)(?:\s+(\p{Lu}[\p{L}'\u2019-]+))?/gu, cm;
    while ((cm = cre.exec(text))) add(cm[1].toLowerCase(), "", cm[2], "", cm.index + cm[0].length);
    return out.slice(0, 16);
  }

  var FORMER = {
    "rhodesia": { cc: ["ZW", "ZM"], stop: "ZW", drop: 1 }, "southern rhodesia": { cc: ["ZW"], stop: "ZW" }, "northern rhodesia": { cc: ["ZM"], stop: "ZM" }, "yugoslavia": { cc: ["HR", "RS", "SI", "BA", "MK", "ME", "XK"], drop: 1 },
    "czechoslovakia": { cc: ["CZ", "SK"], drop: 1 }, "ussr": { cc: ["RU", "UA", "BY", "LT", "LV", "EE", "MD", "GE", "AM", "AZ", "KZ"], drop: 1 }, "soviet union": { cc: ["RU", "UA", "BY", "LT", "LV", "EE", "MD", "GE", "AM", "AZ", "KZ"] },
    "east germany": { cc: ["DE"] }, "west germany": { cc: ["DE"] }, "zaire": { cc: ["CD"], stop: "CD", drop: 1 }, "belgian congo": { cc: ["CD"], stop: "CD" }, "ceylon": { cc: ["LK"], stop: "LK", drop: 1 },
    "south west africa": { cc: ["NA"], stop: "NA" }, "british honduras": { cc: ["BZ"], stop: "BZ" }, "gold coast": { cc: ["GH"], stop: "GH" }, "dutch east indies": { cc: ["ID"], stop: "ID" }, "east pakistan": { cc: ["BD"] },
    "burma": { cc: ["MM"], stop: "MM" }, "british guiana": { cc: ["GY"], stop: "GY" }, "persia": { cc: ["IR"] }, "siam": { cc: ["TH"], stop: "TH" }, "prussia": { cc: ["DE", "PL", "RU"] }
  };
  /* "a woman named Elena", "married a man called Mirko Kosina", "his daughter named Anna": the person named is not the one the story is about */
  var KIN_NAMED = /\b(married(?:\s+an?\s+\p{L}+)?|woman|lady|wife|husband|spouse|partner|bride|groom|man|girl|daughter|son|boy|child)\s+(?:named|called)\s+([\p{L}'\u2019-]+)(?:\s+((?:(?:[Dd]e|[Dd]el|[Dd]ella|[Dd]i|[Dd]a|[Vv]an|[Vv]on|[Dd]er|[Dd]en|[Ll]a|[Ll]e)\s+){0,3}[\p{Lu}][\p{L}'\u2019-]+))?/giu;
  /* "moved to America" is the United States (see withCountries: only straight after to / in / from, so "South America" and "Captain America" are not) */
  var COUNTRY_ALIAS = { "macedonia": "MK", "dominican republic": "DO", "bosnia": "BA", "bosnia herzegovina": "BA", "usa": "US", "united states": "US", "united states of america": "US", "america": "US", "the states": "US", "the us": "US", "the usa": "US", "kanada": "CA", "kanadi": "CA", "kanadu": "CA", "amerika": "US", "americi": "US", "ameriku": "US", "uk": "GB", "united kingdom": "GB", "holland": "NL" };
  var ALIAS_TOWN = { macedonia: 1, holland: 1 }, ALIAS_TOWN_NEXT = /^(?:ohio|iowa|illinois|indiana|nebraska|kentucky|georgia|alabama|tennessee|oklahoma|virginia|michigan|wisconsin|missouri|pennsylvania|ontario|connecticut|carolina|new|north|south|west|oh|ia|il|ky|ga|tn|va|mi|wi|mo|ct|nc|sc|nj|ny)$/;
  var NATIONS = { "scotland": ["Scotland", -4.2, 56.8], "wales": ["Wales", -3.7, 52.3], "northern ireland": ["Northern Ireland", -6.7, 54.7] };
  var PLACE_MARK = /^(?:from|to|in|of|at|into|near|towards|toward)$/;
  var LOOSE_US = { "america": 1, "the states": 1, "the us": 1, "the usa": 1, "amerika": 1, "americi": 1, "ameriku": 1 }, LOOSE_MARK = /^(?:from|to|in|of|at|into|near|towards|toward|nach|aus|u|iz|na|en|nel|nella|negli|a)$/;
  /* A COUNTRY NAMED IN A STORY IS A COUNTRY. "from County Cork in Ireland" is not a village called Ireland in Canada. A country the gazetteer holds a
     place of that name for (South Africa) is that place; one it does not (Ireland) is a stop at the middle of the places the Atlas holds in it,
     named for the country and plainly one. A single word that is also a given name ("Jordan", "Israel") counts only after a place word. */
  function withCountries(cands, tokens, ctx, gset) {
    var cen = ctx.map && ctx.map["#country"]; if (!cen || !ctx.countries) return cands;
    var byName = Object.create(null);
    Object.keys(ctx.countries).forEach(function (cc) { var n = S.fold(ctx.countries[cc]); if (n) byName[n] = cc; });
    Object.keys(COUNTRY_ALIAS).forEach(function (a) { byName[a] = COUNTRY_ALIAS[a]; });
    var used = [], hits = [];
    for (var len = 5; len >= 1; len--) for (var i = 0; i + len <= tokens.length; i++) {
      var free = true; for (var j = i; j < i + len; j++) if (used[j]) free = false;
      if (!free) continue;
      var w = tokens.slice(i, i + len).join(" "), cc = byName[w];
      if (!cc || !cen[cc]) continue;
      if (LOOSE_US[w] && !LOOSE_MARK.test(tokens[i - 1] || "") && !forPlace(tokens, i)) continue;   /* «left Senj for America» is the country; «South America» and «Captain America» are not */
      if (ALIAS_TOWN[w] && ALIAS_TOWN_NEXT.test(tokens[i + len] || "")) continue;   /* «Macedonia, Ohio» is a town, not the country */
      if (len === 1 && ((gset[w] && !PLACE_MARK.test(tokens[i - 1] || "")) || STOP[w] || COMMON[w])) continue;
      if (cands.some(function (c) { var cl = c.word.split(" ").length; return cl > len && c.at <= i && i < c.at + cl; })) continue;   /* "Jersey City" is not the island of Jersey */
      for (j = i; j < i + len; j++) used[j] = 1;
      hits.push({ at: i, len: len, cc: cc, word: w });
    }
    /* A COUNTRY THAT NO LONGER EXISTS, NAMED AS A PLACE TO GO: "moved to Rhodesia" is a stop, at Zimbabwe, called what the family called it. Only straight
       after a place word (so "Salisbury, Rhodesia" stays Salisbury), only where one country took over the name, and never where a place already covers it. */
    Object.keys(FORMER).forEach(function (nm) {
      var f = FORMER[nm]; if (!f.stop) return;
      var w = nm.split(" "), cc = f.stop;
      for (var i = 1; i + w.length <= tokens.length; i++) {
        if (tokens.slice(i, i + w.length).join(" ") !== nm || !PLACE_MARK.test(tokens[i - 1] || "") || !cen[cc]) continue;
        if (hits.some(function (h) { return h.at < i + w.length && i < h.at + h.len; })) continue;
        if (cands.some(function (c) { var cl = c.word.split(" ").length; return c.at < i + w.length && i < c.at + cl; })) continue;
        hits.push({ at: i, len: w.length, cc: cc, word: nm, former: nm });
      }
    });
    /* THE NATIONS OF THE UNITED KINGDOM that are not countries to the Atlas: «from Wales to Australia» is Wales, not New South Wales; «from Scotland» is not Scotland County in Missouri. A stop at the middle of the nation. */
    Object.keys(NATIONS).forEach(function (nm) {
      var w = nm.split(" "), N = NATIONS[nm];
      for (var i = 0; i + w.length <= tokens.length; i++) {
        if (tokens.slice(i, i + w.length).join(" ") !== nm) continue;
        var pv = tokens[i - 1] || "", pv2 = tokens[i - 2] || "";
        if (/^(?:new|south|north|east|west|prince|princess|university|bank|bank of|of)$/.test(pv) && !(pv === "of" && !/^(?:prince|princess|university|bank)$/.test(pv2))) continue;
        if (tokens[i + w.length] === "county" || tokens[i + w.length] === "road" || tokens[i + w.length] === "street") continue;
        if (hits.some(function (h) { return h.at < i + w.length && i < h.at + h.len; })) continue;
        if (cands.some(function (c) { var cl = c.word.split(" ").length; return cl > w.length && c.at <= i && i < c.at + cl; })) continue;
        hits.push({ at: i, len: w.length, cc: "GB", word: nm, nation: N });
      }
    });
    if (!hits.length) return cands;
    var keep = cands.filter(function (c) { var cl = c.word.split(" ").length; return !hits.some(function (h) { return c.at < h.at + h.len && h.at < c.at + cl; }); });
    hits.forEach(function (h) {
      if (h.nation) {
        keep.push({ word: h.word, at: h.at, rows: [{ i: "n-" + h.word.replace(/ /g, "-"), n: h.nation[0], cc: "GB", x: h.nation[1], y: h.nation[2], a: 1, c: 0, w: 1, country: true, gaz: true }], country: "GB" });
        return;
      }
      if (h.former) {   /* a stop named as the family named it, standing at the country that has the name now */
        var fn = h.former.replace(/\b\p{L}/gu, function (m) { return m.toUpperCase(); });
        keep.push({ word: h.word, at: h.at, rows: [{ i: "f-" + h.former.replace(/ /g, "-"), n: fn, cc: h.cc, x: cen[h.cc].x, y: cen[h.cc].y, a: 1, c: 0, w: 1, country: true, gaz: true, former: ctx.countries[h.cc] }], country: h.cc });
        return;
      }
      var nm = ctx.countries[h.cc], f = S.fold(nm);
      var exact = (ctx.map[f] || []).filter(function (r) { return r.cc === h.cc && S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === f; })[0];
      var row = exact || { i: "c-" + h.cc.toLowerCase(), n: nm, cc: h.cc, x: cen[h.cc].x, y: cen[h.cc].y, a: 1, c: 0, w: 1, country: true, gaz: true };
      keep.push({ word: h.word, at: h.at, rows: [row], country: h.cc });
    });
    return keep.sort(function (a, b) { return a.at - b.at; });
  }

  /* A STORY TYPED IN A HURRY: "once my dad Mirko defranceski travelled to his home town of senj croatia. His father mIrko was born in israel and was
     married to milica in south africa. she was from cape town." The reader looks for capitals to tell a name or a place from an ordinary word, so
     a name or place written small is first given its capital, and only where the sentence marks it: a place after in / at / from / to / near (not
     "married to"), after "town of", or straight after a place already found; a given name after a kin word or "married to"; a surname after that
     name when a verb follows. Letters are never changed, only the case, and an ordinary word is never touched. The story as typed is kept for
     everything that shows it back. */
  var KINW = /^(?:dad|father|mother|mum|mom|grandfather|grandmother|grandpa|grandma|uncle|aunt|aunty|auntie|brother|sister|son|daughter|wife|husband|cousin|nephew|niece|partner|fiance|fiancee)$/;
  var VERBW = /^(?:was|is|were|travelled|traveled|went|moved|came|lived|born|died|married|left|emigrated|migrated|returned|sailed|had|then|who|arrived|settled|worked|grew|got|came|always|never)$/;
  var PLACE_KIND = /^(?:town|city|village|hometown|island|region|province|county|state|port|capital|district|area|parish|country)$/;
  /* "an Argentinian grandfather": the people of a country, written as an adjective, for the countries the stories name most. The country is then read as if the
     story had said "from Argentina", so it goes through the same place finder. */
  var DEMONYM = (function () {
    var m = Object.create(null);
    [["argentinian argentine argentinean", "Argentina"], ["croatian", "Croatia"], ["italian", "Italy"], ["german", "Germany"], ["irish", "Ireland"], ["scottish scots", "Scotland"], ["english", "England"], ["welsh", "Wales"],
     ["french", "France"], ["spanish", "Spain"], ["portuguese", "Portugal"], ["greek", "Greece"], ["polish", "Poland"], ["czech", "Czechia"], ["slovenian slovene", "Slovenia"], ["serbian", "Serbia"], ["bosnian", "Bosnia and Herzegovina"],
     ["hungarian", "Hungary"], ["austrian", "Austria"], ["swiss", "Switzerland"], ["dutch", "Netherlands"], ["belgian", "Belgium"], ["swedish", "Sweden"], ["norwegian", "Norway"], ["danish", "Denmark"], ["finnish", "Finland"],
     ["russian", "Russia"], ["ukrainian", "Ukraine"], ["lithuanian", "Lithuania"], ["latvian", "Latvia"], ["estonian", "Estonia"], ["romanian", "Romania"], ["bulgarian", "Bulgaria"], ["turkish", "Turkey"], ["lebanese", "Lebanon"],
     ["brazilian", "Brazil"], ["chilean", "Chile"], ["uruguayan", "Uruguay"], ["paraguayan", "Paraguay"], ["peruvian", "Peru"], ["colombian", "Colombia"], ["mexican", "Mexico"], ["cuban", "Cuba"], ["canadian", "Canada"], ["american", "United States"],
     ["australian", "Australia"], ["zealand", "New Zealand"], ["indian", "India"], ["chinese", "China"], ["japanese", "Japan"], ["filipino", "Philippines"], ["egyptian", "Egypt"], ["rhodesian", "Rhodesia"], ["zimbabwean", "Zimbabwe"],
     ["botswanan batswana", "Botswana"], ["zambian", "Zambia"], ["mozambican", "Mozambique"], ["namibian", "Namibia"], ["kenyan", "Kenya"], ["nigerian", "Nigeria"]].forEach(function (r) { r[0].split(" ").forEach(function (d) { m[d] = r[1]; }); });
    return m;
  })();
  /* «Giorgio was Chilean» says what he was, not what he was called, and not where he was born. It is put as «of Chilean nationality» before the family is
     read, so no reader takes the word for a name; the person's box then says «Chilean» and the country is where the searches for them look. */
  var NAT_SAID = new RegExp("(?<!name\\s)\\b(was|is|am|were|are)\\s+((?:also|actually|originally|both)\\s+)?(?:an?\\s+)?(" + Object.keys(DEMONYM).join("|") + ")(?=\\s*(?:[.,;!?)]|$)|\\s+(?:and|but|from|born|too|as\\s+well|by\\s+birth|who|so)(?![\\p{L}]))", "giu");
  var NAT_APPOS = new RegExp("(,\\s*)an?\\s+(" + Object.keys(DEMONYM).join("|") + ")(?=\\s*(?:[.,;]|$))", "giu");
  var NAT_READ = /(?:^\s*(?:,\s*)?(?:(?:and|but|who|he|she|i|also)\s+)*|\band\s+(?:(?:he|she)\s+)?)(?:(?:was|is|am|were|are)\s+(?:(?:also|actually|originally|both)\s+)?)?of\s+(\p{L}+)\s+nationality(?![\p{L}])/iu;
  function statedNation(t) { return String(t || "").replace(NAT_SAID, "$1 $2of $3 nationality").replace(NAT_APPOS, "$1of $2 nationality"); }
  /* nothing says where they were born or came from: the country of the nationality is the one to look in. It is marked, so no box says «From». */
  function natOrigin(ev, ctx) {
    if (!ev || !ev.nat || ev.origin || (ev.born && ev.born.place)) return;
    var pl = readEvents("from " + ev.nat.country, ctx).origin;
    if (pl) ev.origin = Object.assign({}, pl, { nat: ev.nat.word });
  }
  var CHAIN_WORD = /^(?:and|then|next|later|finally|eventually|afterwards|afterward|after|that|also|but|so|now)$/, CHAIN_THEN = /^(?:then|next|later|finally|eventually|afterwards|afterward)$/;
  function repairCase(text, ctx) {
    if (!ctx || !ctx.map) return text;
    /* texting and shorthand: "moved 2 Manchester", "NYC" */
    text = String(text).replace(/\b(moved|move|went|followed|go|came|come|travelled|traveled|emigrated|sailed|relocated|returned|back|off)\s+2\b/gi, "$1 to").replace(/\bNYC\b/g, "New York").replace(/\bfrm\b/gi, "from");
    var parts = String(text).split(/(\s+)/), W = [];
    parts.forEach(function (x, i) { if (i % 2 === 0 && x) W.push(i); });
    var info = W.map(function (i) { var raw = parts[i], core = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""), lead = raw.slice(0, raw.indexOf(core)); return { i: i, raw: raw, core: core, lead: lead, trail: raw.slice(lead.length + core.length), f: S.fold(core), cap: /^\p{Lu}/u.test(core) }; });
    function set(k, v) { var w = info[k]; if (v !== w.core) { w.core = v; w.f = S.fold(v); w.cap = /^\p{Lu}/u.test(v); parts[w.i] = w.lead + v + w.trail; } }
    function capw(c) { return c.charAt(0).toUpperCase() + c.slice(1); }
    /* an adverb between a kin word and a verb is not a name: "my grandfather nearly died" was becoming "my grandfather was Nearly, died" */
    var ADV = /^(?:nearly|almost|barely|never|always|also|later|soon|then|once|finally|sadly|suddenly|really|still|only|just|already|often|sometimes|probably|maybe|perhaps|quietly|unfortunately|apparently|reportedly|eventually|tragically|slowly|quickly|simply|even|ever|later)$/;
    function plain(f) { return !f || f.length < 3 || STOP[f] || COMMON[f] || LC[f] || OCC[f] || MONTHS[f] || NUMW[f] || REL.test(f) || ADV.test(f); }
    var given = ctx.given || {}, lastPlaceEnd = -9, lastName = -9, sentStart = 0, cn = Object.create(null);
    Object.keys(ctx.countries || {}).forEach(function (cc) { cn[S.fold(ctx.countries[cc])] = 1; });
    cn["usa"] = cn["united states"] = cn["uk"] = cn["united kingdom"] = cn["america"] = 1;
    Object.keys(FORMER).concat(Object.keys(NATIONS), "england", "dominican republic").forEach(function (nm) { cn[nm] = 1; });   /* «georgetown british guiana», «hamilton scotland» */
    function known(ph) { return !!(ctx.map[ph] || cn[ph]); }
    for (var k = 0; k < info.length; k++) {
      var w = info[k], p1 = k ? info[k - 1].f : "", p2 = k > 1 ? info[k - 2].f : "";
      if (!w.core) continue;
      /* odd capitals inside a word ("mIrko") are the person's name typed fast */
      if (/^\p{Ll}\p{Lu}/u.test(w.core) && given[w.f]) { set(k, capw(w.core.toLowerCase())); }
      /* a name after a kin word, or after "married to" / "named" / "called" */
      var afterKin = KINW.test(p1), afterWed = (p1 === "to" && /^(?:married|wed|engaged|betrothed)$/.test(p2)) || /^(?:named|called)$/.test(p1) || /^(?:married|marry|wed)$/.test(p1);
      if (!w.cap && (afterKin || afterWed) && !plain(w.f) && !(info[k - 1] && info[k - 1].trail.indexOf(",") > -1)) {
        if (given[w.f] || (afterWed && !(ctx.map[w.f] && ctx.map[w.f].length)) || (afterKin && !ctx.map[w.f])) { if (given[w.f] || afterWed || /^(?:was|is|had|and|lived|lives|live|works|stayed|moved|came|died|married|born|left|emigrated|worked|travelled|traveled|went)$/.test(k + 1 < info.length ? info[k + 1].f : "")) { set(k, capw(w.core)); lastName = k; continue; } }
      }
      /* a surname after that name, when a verb follows: "my dad Mirko defranceski travelled" */
      if (!w.cap && lastName === k - 1 && info[k - 1].cap && !plain(w.f) && !ctx.map[w.f] && !given[w.f] && k + 1 < info.length && VERBW.test(info[k + 1].f) && /^[\p{L}'\u2019-]{4,}$/u.test(w.core)) { set(k, capw(w.core)); continue; }
      if (w.cap && afterKin && given[w.f]) lastName = k;
      /* a place: longest run first, three words down to one, where the sentence marks it */
      if (w.cap && !plain(w.f)) { /* already written right */ }
      if (k && /[.!?]$/.test(info[k - 1].raw)) sentStart = k;
      /* "moved to Botswana, then Salisbury, and then Johannesburg and then Brisbane": a run of "and" / "then" / "next" is still the same list of places. David wrote his
         father's journey in lower case and the last two places were lost, because only one connecting word was allowed between them. */
      var chain = (function () {
        var j = k - 1, n = 0, then = false;
        while (j >= sentStart && n < 4 && CHAIN_WORD.test(info[j].f)) { if (CHAIN_THEN.test(info[j].f)) then = true; j--; n++; }
        return then && lastPlaceEnd >= sentStart;
      })();
      var marked = PREP_PLACE.test(p1) && !(p1 === "to" && /^(?:married|wed|engaged|betrothed|related|devoted|attached)$/.test(p2)) || (p1 === "of" && PLACE_KIND.test(p2)) || k - 1 === lastPlaceEnd || (k - 2 === lastPlaceEnd && /^(?:and|then|,)$/.test(p1)) || chain || (/^(?:left|leaving)$/.test(p1) && !given[w.f]);
      if (!marked) { if (w.cap && known(w.f)) lastPlaceEnd = k; continue; }
      var done = false;
      for (var n = 3; n >= 1 && !done; n--) {
        if (k + n > info.length) continue;
        var ph = info.slice(k, k + n).map(function (x) { return x.f; }).join(" ");
        if (!known(ph)) continue;
        if (n === 1 && (plain(ph) || ph.length < 4)) continue;
        if (n > 1 && info.slice(k, k + n).some(function (x, j) { return j < n - 1 && /[.,;:!?]$/.test(x.raw); })) continue;
        for (var j = 0; j < n; j++) if (!info[k + j].cap && !(j > 0 && /^(?:de|del|della|di|of|the|am|an|im|la|le|el|on|upon|and)$/.test(info[k + j].f))) set(k + j, capw(info[k + j].core));
        lastPlaceEnd = k + n - 1; k += n - 1; done = true;
      }
    }
    return parts.join("");
  }

  /* A SURNAME TYPED IN LOWER CASE, «i am peter horvat, my father was mirko horvat»: both lost it, because a surname was read only with a capital. The word straight after a
     given name, said of the teller, a parent or a partner, is their surname when the story writes it more than once (or the teller gives it as their own); it gets its
     capital everywhere, and the rest of the reading goes on as if it had been typed that way. */
  /* a word the Atlas holds as a real place (a shelf of books, a known population), not one of the thousands of tiny namesakes: never taken for somebody's name beside a relation */
  function strongPlace(ctx, f) { var rows = ctx && ctx.map && ctx.map[f]; return !!rows && rows.some(function (r) { return r.c > 0 || r.al || r.exo || (r.v || 0) >= 500; }); }
  function plainWord(f) { return !f || STOP[f] || COMMON[f] || MONTHS[f] || OCC[f] || KINW.test(f) || REL.test(f) || ADVERBISH.test(f) || CONNECT.test(f) || EV_BORN.test(f) || EV_DIED.test(f) || EV_WED.test(f) || EV_MOVE.test(f) || EV_CAUSE.test(f) || !!DEMONYM[f]; }
  function caseSurnames(t, ctx) {
    if (!ctx || !ctx.given) return t;
    var re = /(?:(^|[.!?]\s+|\n\s*)(?:i\s+am|i['\u2019]m)\s+|\bmy\s+name\s+is\s+|\b(?:father|mother|dad|mum|mom|wife|husband|partner)\s+(?:(?:was|is|named|called)\s+)?)([\p{L}'\u2019-]{2,})[ \t]+(\p{Ll}[\p{L}'\u2019-]{2,})(?=\s*(?:[.,;!?\n]|$)|\s+(?:and|from|born|who|in|was)(?![\p{L}]))/giu, m, found = [];
    while ((m = re.exec(t))) {
      var g = m[2], sn = m[3], f = S.fold(sn), own = /(?:i\s+am|i['\u2019]m|my\s+name\s+is)\s+$/i.test(m[0].slice(0, m[0].indexOf(g)));
      if (plainWord(f) || ctx.given[f] || !S.givenIn(g, ctx.given, ctx.skip).length) continue;
      var uses = (t.match(new RegExp("(?<![\\p{L}])" + sn + "(?![\\p{L}])", "giu")) || []).length;
      /* told once, it is still a surname where the words name the person with «was», «is» or «called», and it is no place or plain English ending */
      var named = /(?:was|is|named|called)\s+$/i.test(m[0].slice(0, m[0].indexOf(g))) && sn.length > 3 && !/(?:ed|ing|ly)$/.test(sn) && !(ctx.map && ctx.map[f]);
      if ((own || uses > 1 || named) && found.indexOf(sn) < 0) found.push(sn);
    }
    found.forEach(function (sn) { t = t.replace(new RegExp("(?<![\\p{L}])" + sn + "(?![\\p{L}])", "gu"), cased(sn)); });
    return t;
  }
  /* «I am Peter Horvat, my father was ...» says who is telling, as «my name is» does. Only a given name the Atlas knows, opening a sentence and followed by at most a surname:
     «I am trying», «I am Croatian» and «I am not sure» name nobody. */
  function tellerSaid(t, ctx) {
    var teller = "";
    if (!ctx || !ctx.given) return { text: t, teller: teller };
    t = t.replace(/(^|[.!?]\s+|\n\s*)(?:(?:hi|hello|hey)(?:\s+all|\s+everyone)?[,!]?\s+)?(?:i\s+am|i['\u2019]m)\s+([\p{L}'\u2019-]{2,})(?:[ \t]+(?!(?:and|from|born)(?![\p{L}]))([\p{L}'\u2019-]{2,}))?(?=\s*(?:[.,;!?\n]|$)|\s+and\s+(?:my|i)(?![\p{L}]))/iu, function (m, lead, g, sn) {
      var f = S.fold(g), fs = sn ? S.fold(sn) : "";
      if (teller || plainWord(f) || !S.givenIn(g, ctx.given, ctx.skip).length || (sn && (plainWord(fs) || !/^\p{Lu}/u.test(sn)))) return m;
      teller = cased(g) + (sn ? " " + surnameCase(sn) : ""); return lead;
    });
    return { text: t, teller: teller };
  }
  /* THE PARTNER'S PARENTS, «my wife is Maria ... Maria's mum is Rosa and her dad is Ian»: they were hung on the teller's own parents («her dad» became the mother's father).
     Read only when the story names the teller's partner or says «-in-law». The clause is taken out of the words before the family is read, and the two stand beside the
     teller's parents as the partner's. */
  var OWN_PARTNER = /\bmy\s+(wife|husband|partner)(?:\s+(?:(?:is|was|named|called)\s+)?|\s*,\s*)([\p{L}'\u2019-]{2,})/giu;
  var LAW_PARENT = "(mum|mom|mother|mam|dad|father)";
  function readInLaws(t, ctx) {
    var list = [], names = [], word = "", m, re = new RegExp(OWN_PARTNER.source, "giu");
    while ((m = re.exec(t))) { var f = S.fold(m[2]); if (!plainWord(f)) { names.push(m[2]); word = word || m[1].toLowerCase(); } }
    var safe = names.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    var owners = ["my\\s+(?:wife|husband|partner)['\u2019]?s"].concat(safe.map(function (n) { return n + "['\u2019]?s"; }));
    /* «my wife is Maria and her mum ...»: straight after the partner's name, «her» is the partner */
    if (safe.length) owners.push("(?<=(?<![\\p{L}])my\\s+(?:wife|husband|partner)\\s+(?:(?:is|was|named|called)\\s+)?(?:" + safe.join("|") + ")\\s*,?\\s*and\\s+)(?:her|his)");
    var start = new RegExp("(?<![\\p{L}])(?:(?:" + owners.join("|") + ")\\s+" + LAW_PARENT + "(?![\\p{L}])|my\\s+" + LAW_PARENT + "[- ]in[- ]law(?![\\p{L}]))", "iu");
    var again = new RegExp("^\\s*,?\\s*(?:and|&)\\s+(?:(?:her|his)\\s+)?" + LAW_PARENT + "(?![\\p{L}])", "iu"), hit, guard = 0;
    while ((hit = start.exec(t)) && guard++ < 6) {
      var at = hit.index, pos = at + hit[0].length, kw = (hit[1] || hit[2]).toLowerCase();
      while (kw) {
        var sex = /^(?:dad|father)$/.test(kw) ? "F" : "M", rest = t.slice(pos), end = rest.search(/[.!?;\n]/), clause = end < 0 ? rest : rest.slice(0, end), nxt = null;
        var cut = new RegExp("\\s*,?\\s*(?:and|&)\\s+(?:(?:her|his)\\s+)?" + LAW_PARENT + "(?![\\p{L}])", "iu").exec(clause);
        if (cut) clause = clause.slice(0, cut.index);
        var used = clause.length, nm = /^\s*(?:name\s+)?(?:(?:is|was|named|called)\s+)?(?:(?:named|called)\s+)?([\p{L}'\u2019-]{2,})/iu.exec(clause), name = "", sur = "", tail = clause;
        if (nm && !plainWord(S.fold(nm[1])) && (/^\p{Lu}/u.test(nm[1]) || (ctx.given && S.givenIn(nm[1], ctx.given, ctx.skip).length))) {
          name = cased(nm[1]); tail = clause.slice(nm[0].length);
          var sa = surnameAfter(tail); if (sa) { sur = sa.sur; tail = tail.slice(sa.len); }
        }
        var key = "S" + sex; if (!list.some(function (x) { return x.key === key; })) list.push({ key: key, name: name, surname: sur, rest: tail, whose: word || "partner" });
        pos += used;
        nxt = again.exec(t.slice(pos)); kw = nxt ? nxt[1].toLowerCase() : ""; if (nxt) pos += nxt[0].length;
      }
      t = t.slice(0, at) + " " + t.slice(pos);
    }
    return { text: t, list: list };
  }
  /* A PARENT CALLED BY NAME, «elenas father was Andrej», after «my mother is Elena»: that is the mother's father. Read as «my mother's father», or he became the father's.
     A name the partner also bears is left alone (that is the partner's parent). */
  function byParentName(t) {
    var m, re = /(?<![\p{L}])my\s+(mother|mum|mom|mam|father|dad)\s+(?:(?:is|was|named|called)\s+)?([\p{L}'\u2019-]{2,})/giu, names = Object.create(null), partners = Object.create(null), pr = new RegExp(OWN_PARTNER.source, "giu"), p;
    while ((p = pr.exec(t))) partners[S.fold(p[2])] = 1;
    while ((m = re.exec(t))) { var f = S.fold(m[2]); if (!plainWord(f) && !partners[f] && !/['\u2019]s?$/.test(m[2])) names[m[2].toLowerCase()] = /^(?:father|dad)$/i.test(m[1]) ? "father" : "mother"; }
    Object.keys(names).forEach(function (n) {
      t = t.replace(new RegExp("(?<![\\p{L}])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "['\u2019]?s(?=\\s+(?:father|dad|mother|mum|mom)(?![\\p{L}]))", "giu"), "my " + names[n] + "'s");
    });
    /* «my mother's father was Andrej and her mother was …»: «her» cannot be Andrej, so it is the mother again, and it is said in full (or it was read as another woman's mother). */
    [["mother", "father|dad", "her", "mother|mum|mom|mam"], ["father", "mother|mum|mom|mam", "his", "father|dad"]].forEach(function (w) {
      t = t.replace(new RegExp("((?<![\\p{L}])my\\s+" + w[0] + "['\u2019]?s\\s+(?:" + w[1] + ")(?![\\p{L}])(?:(?!(?<![\\p{L}])my(?![\\p{L}]))[^.;!?\\n])*?),?\\s+and\\s+" + w[2] + "\\s+(" + w[3] + ")(?![\\p{L}])", "giu"), "$1. my " + w[0] + "'s $2");
    });
    return t;
  }
  /* The teller tells of their own household: a partner by name, or their own children. */
  function ownHousehold(t) {
    var m, re = new RegExp(OWN_PARTNER.source, "giu");
    while ((m = re.exec(t))) if (!plainWord(S.fold(m[2]))) return true;
    return String(t).split(/[.!?]+(?:\s+|$)|\n+/).some(function (s) { return CHILD_LIST.test(s) || CHILD_LIST2.test(s); });
  }

  /* THE YEARS OF THE MAIN PERSON ONLY. «he married my mother in 1980», «his father mirko was born in 1925», «my grandfather mirko was born in 1925»: the story's born and left years were
     taken from every year in the text, so a marriage became a departure, a grandfather's birth year became the father's, and a father born in 1951 was drawn as born in 1955.
     The sentences that start with another relation (his father, her mother, my grandmother ...) are about someone else (the family reader reads those into the family tree), and a
     year that comes after married, died, buried or divorced is that event's, not the journey's. Words are not changed anywhere else; this only decides which years count here. */
  /* «born in the 1890s», «married in the late 1920s»: a decade said of a birth or a wedding */
  var BORN_DEC = /\bborn\s+(?:(likely|probably|about|around|maybe|perhaps)\s+)?(?:in\s+)?(?:the\s+)?(?:(early|mid|late)[\s-]+)?(1[5-9]\d0|20[0-2]0)s\b/i, WED_DEC = /\bmarried\s+(?:(likely|probably|about|around|maybe|perhaps)\s+)?(?:in\s+)?(?:the\s+)?(?:(early|mid|late)[\s-]+)?(1[5-9]\d0|20[0-2]0)s\b/i;
  function mainSentences(t) {
    t = String(t || "");
    var first = /\bmy\s+(?:great[- ])*(father|mother|grandfather|grandmother|uncle|aunt|brother|sister|husband|wife|son|daughter)\b/i.exec(t), main = first ? first[1].toLowerCase() : "";
    var other = /^\s*(?:(?:and|but|so|also)\s+)?(?:(?:his|her|their)\s+(?:great[- ])*(?:father|mother|parents?|grandfather|grandmother|uncle|aunt|brother|sister|wife|husband|son|daughter)\b|my\s+(?:great[- ])*(father|mother|grandfather|grandmother|uncle|aunt|brother|sister|husband|wife|son|daughter)\b)/i;
    var parts = t.match(/[^.!?\n]+[.!?\n]*/g) || [t];
    return parts.filter(function (p) {
      var m = other.exec(p); if (!m) return true;
      if (m[1]) return main && m[1].toLowerCase() === main;           /* «my father ...» is the main person, «my grandfather ...» is not */
      return false;                                                  /* «his father ...», «her mother ...» */
    }).join("");
  }
  function mainYearsText(t) {
    return mainSentences(t).replace(/\b(?:born|birth|married|marry|marrying|wed|died|buried)\b[^.!?;]{0,30}?\b(?:1[5-9]\d0|20[0-2]0)s\b/gi, function (x) { return x.replace(/\b\d{3}0s\b/g, ""); }).replace(/\b(?:married|marry|marrying|wed|divorced|divorce|died|dies|passed away|buried|death|funeral|engaged)\b[^.!?;]*?\b(?:1[5-9]\d\d|20[0-2]\d)\b/gi, function (x) { return x.replace(/\b(?:1[5-9]\d\d|20[0-2]\d)\b/g, ""); });
  }
  /* THE DATES OF THE ONE PERSON A STORY IS ABOUT, ON THEIR CARD. «My dad Marko was born in Split in 1950 ... He died in Perth in 2001» showed «Born in Split» and no year
     at all: the one-person reading took a year as a birth only straight after the word «born», and put no birth, death or wedding on the card. Each sentence that is about the
     person is read as the family reader reads one; a sentence that opens with somebody else (a relation, another name, the other «he» or «she») is left out. */
  function namedOthers(out, t, ctx) {
    var has = function (n) { var f = S.fold(n.split(" ")[0]); return [].concat(out.people || [], out.others || [], out.siblings || [], out.side || []).some(function (x) { return String(x.name || "").split(" ").some(function (w) { return S.fold(w) === f; }); }); };
    function add(poss, kin, n) { var f = S.fold(n); if (n && !has(n) && !STOP[f] && !COMMON[f] && !MONTHS[f]) (out.others || (out.others = [])).push({ poss: poss, kin: kin, name: n, born: null, died: null }); }
    var m;
    var ad = /\badopted\s+by\s+(\p{Lu}[\p{Ll}'\u2019-]+)(?:\s+(?:and|&)\s+(\p{Lu}[\p{Ll}'\u2019-]+))?(?:\s+(\p{Lu}[\p{Ll}'\u2019-]+))?/gu;
    while ((m = ad.exec(t))) { var sur = m[3] ? " " + m[3] : ""; add("", "adoptive parent", m[1] + sur); if (m[2]) add("", "adoptive parent", m[2] + sur); }
  }
  function namedSpouses(out, t, ctx) {
    var re = /(?<![\p{L}])(?:(\p{Lu}[\p{Ll}'\u2019-]+)\s+(?:(?:later|then|also)\s+)?(?:married|remarried)|([Ss]he|[Hh]e)\s+(?:(?:later|then)\s+)?remarried)\s+(?:to\s+)?(\p{Lu}[\p{Ll}'\u2019-]+)/gu, m;
    var has = function (n) { var f = S.fold(n); return [].concat(out.people || [], out.others || [], out.siblings || [], out.side || []).some(function (x) { return String(x.name || "").split(" ").some(function (w) { return S.fold(w) === f; }); }); };
    while ((m = re.exec(t))) {
      var w = m[3], f = S.fold(w), pro = m[2] ? m[2].toLowerCase() : /^(?:She|He)$/.test(m[1] || "") ? m[1].toLowerCase() : ""; if (has(w) || STOP[f] || COMMON[f] || MONTHS[f] || (ctx.map && ctx.map[f] && !(ctx.given && S.givenIn(w, ctx.given, ctx.skip).length))) continue;   /* a name, or at least not a town */
      (out.others || (out.others = [])).push({ poss: pro ? (pro === "she" ? "her" : "his") : m[1] && has(m[1]) ? m[1] + "'s" : "your family's", kin: pro ? (pro === "she" ? "later husband" : "later wife") : "spouse", name: w, born: null, died: null });
    }
  }
  /* A GROUP FOR A SUBJECT: «Ivan and Robert who all remained in Senj until 1951 when they moved to Johannesburg and later to Brisbane», «They lived in Senj until 1951, then moved to Johannesburg», «The whole family stayed in
     Osijek», «We stayed in Zadar», «The children stayed», «His wife and children moved». The places told in such a clause are the group's, not the one person's the story is about. Who is in it is read from the words:
     «who all» is the children and the wife; «who» and «the children» the children; «his wife and children» them; «they», «we», «the family» everyone the story has named. A person who was already dead when
     the clause begins is not in it. Where nobody named can carry it, the family or the children carry it, unnamed: it is never given to nobody, and never to the dead. First the words are found (findGroups, with the
     places read), then who they are is settled (applyGroups, once the persons and their deaths are known). */
  var G_VERB = /^(?:lived|live|living|remained|remain|remaining|stayed|stay|staying|settled|moved|move|moving|went|go|fled|flee|emigrated|migrated|relocated|left|leave|sailed|travelled|traveled|came|escaped|returned|resided|headed|departed|arrived|ended)$/;
  var G_NOT = /^(?:met|married|wed|born|died|buried|baptised|baptized|divorced)$/;
  var G_LEAD = /^(?:and|then|but|so|later|when|where|until|after|before|while|because|as|once|soon|eventually)$/;
  var G_SUBJECTS = [[/^(?:the|their|our|his|her)\s+(?:whole\s+|entire\s+)?family\b/, "all"], [/^(?:everyone|everybody|all of them|the rest of the (?:family|household)|the whole household)\b/, "all"],
    [/^(?:the|their|his|her)\s+(?:children|kids|sons|daughters)\b/, "kids"], [/^(?:(?:his|her|the)\s+)?(?:wife|widow)\s+and\s+(?:the\s+|their\s+|her\s+|his\s+)?(?:children|kids)\b/, "wifekids"]];
  function findGroups(tokens, starts, stops, kidWords, kidNames) {
    var out = [], covered = 0;
    function sentOf(i) { var r = 0; for (var k = 0; k < starts.length && starts[k] <= i; k++) r = k; return r; }
    function sentEnd(si) { return si + 1 < starts.length ? starts[si + 1] : tokens.length; }
    function hasVerb(a, b) { for (var k = a; k < b; k++) if (G_VERB.test(tokens[k])) return true; return false; }
    function hasNot(a, b) { for (var k = a; k < b; k++) if (G_NOT.test(tokens[k])) return true; return false; }
    for (var i = 0; i < tokens.length; i++) {
      if (i < covered) continue;
      var tk = tokens[i], kind = "", si = sentOf(i), lead = starts.indexOf(i) > -1 || G_LEAD.test(tokens[i - 1] || ""), after = 0, named = null;
      if (tk === "who" && kidWords[tokens[i - 1]]) { var vi = i + 1 + (/^(?:all|both|then|later|also)$/.test(tokens[i + 1] || "") ? 1 : 0); if (G_VERB.test(tokens[vi] || "")) kind = tokens[i + 1] === "all" ? "allkids" : "kids"; }
      else if ((tk === "they" || tk === "we") && lead) kind = "all";
      else if (lead && kidNames && kidNames[tk]) {   /* «Fenwick went to Boston in 1903», «Fenwick and Dermot went to Sydney»: the named children, and only they, went */
        var who = [tk], wj = i; while ((tokens[wj + 1] === "and" || tokens[wj + 1] === "&") && kidNames[tokens[wj + 2]]) { who.push(tokens[wj + 2]); wj += 2; }
        if (G_VERB.test(tokens[wj + 1] || "")) { kind = "named"; named = who; }
      }
      else if (lead) {
        var win = tokens.slice(i, i + 7).join(" ");
        for (var gi = 0; gi < G_SUBJECTS.length && !kind; gi++) { var gm = G_SUBJECTS[gi][0].exec(win); if (gm) { after = i + gm[0].split(" ").length; if (hasVerb(after, Math.min(after + 3, sentEnd(si)))) kind = G_SUBJECTS[gi][1]; } }
      }
      if (!kind) continue;
      var end = sentEnd(si);
      while (end < tokens.length && /^(?:they|we|then they|then we|later they|later we|and they|and we)\b/.test(tokens.slice(end, end + 2).join(" "))) end = sentEnd(sentOf(end));   /* a sentence that goes on with «they» is the same group */
      if (!hasVerb(i, end) || hasNot(i, end)) continue;
      /* «a son, Evander, who remained in Knin until 1948 when they left for Vancouver»: the son alone remained, but «they» who left are the son and the mother he stayed with */
      if (kind === "kids" && tokens[i] === "who") for (var ti = i + 1; ti < end; ti++) if (tokens[ti] === "they" && /^(?:when|then|and|until|before|after)$/.test(tokens[ti - 1] || "")) { kind = "allkids"; break; }
      var mine = stops.filter(function (st) { return st.at >= i && st.at < end && !st.isCountry && !/^(?:born|father-from|mother-from)$/.test(st.role); });
      if (!mine.length) continue;
      out.push({ kind: kind, from: i, to: end, stops: mine, who: named }); covered = end;
    }
    return out;
  }
  function applyGroups(out, groups, viaFam) {
    var people = out.people || [], self = people.filter(function (x) { return x.role === "self"; })[0]; if (!self || self.me || !groups.length) return;
    var spouse = people.filter(function (x) { return x.role === "spouse"; })[0], kids = people.filter(function (x) { return x.role === "child" && x.ofSubject; });
    if (spouse && !spouse.key && !viaFam) spouse.key = "SP";
    function diedIn(pe) { var d = (pe.events || []).filter(function (e) { return e.type === "died" && e.year != null; })[0]; return d ? d.year : null; }
    var moved = false, drop = [];
    groups.forEach(function (g, gi) {
      var yrs = []; g.stops.forEach(function (st) { if (st.until != null) yrs.push(st.until); if (st.year != null) yrs.push(st.year); });
      var y0 = yrs.length ? Math.min.apply(null, yrs) : null, cand = g.kind === "named" ? kids.filter(function (pe) { return (g.who || []).indexOf(S.fold(String(pe.given || pe.name).split(" ")[0])) > -1; }) : g.kind === "kids" ? kids : g.kind === "allkids" || g.kind === "wifekids" ? kids.concat(spouse ? [spouse] : []) : [self].concat(spouse ? [spouse] : [], kids);
      if (viaFam) cand = cand.filter(function (pe) { return pe !== spouse || !(out.kin || []).some(function (k) { return k.key === "S" && (k.stops || []).length; }); });   /* the family reader gave the wife her own line */
      var members = cand.filter(function (pe) { var d = diedIn(pe); return d == null || y0 == null || d >= y0; });
      var selfIn = members.indexOf(self) > -1, others = members.filter(function (pe) { return pe !== self; });
      if (viaFam) (out.kin || []).forEach(function (k) { if (k.key !== "S") return; (k.stops || []).forEach(function (x) { g.stops.forEach(function (st) { if (x.row && st.row && x.row.i === st.row.i) { if (x.until == null && st.until != null) x.until = st.until; if (x.year == null && st.year != null && !st.fromUntil) x.year = st.year; } }); }); });   /* the wife's own line, from the family reader, takes the years the clause gave */
      if (selfIn && !others.length) return;   /* the person the story is about, alone: their own route says it */
      var named = others.filter(function (pe) { return pe.name; }).map(function (pe) { return String(pe.name).split(" ")[0]; });
      var label = named.length ? named.length > 1 ? named.slice(0, -1).join(", ") + " and " + named[named.length - 1] : named[0] : g.kind === "kids" || g.kind === "wifekids" ? "the children" : "the family";
      if (!selfIn) { g.stops.forEach(function (st) { st.of = "group"; drop.push(st); }); moved = true; }
      (out.kin || (out.kin = [])).push({ key: "G" + (gi + 1), name: "", label: label, keys: others.map(function (pe) { return pe.key; }).filter(Boolean), stops: g.stops.map(function (st) { return Object.assign({}, st, { of: undefined }); }) });
    });
    if (moved) {
      /* the places the group's clause told are taken off the one person's route: the same stops, or, where the family reader made its own, the same places that are not a birth or an origin */
      var ids = Object.create(null); drop.forEach(function (st) { if (st.row) ids[st.row.i] = 1; });
      var keep = function (x) { return drop.indexOf(x) < 0 && !(viaFam && x.row && ids[x.row.i] && !/^(?:born|origin)$/.test(x.role)); };
      out.route = (out.route || []).filter(keep); out.stops = (out.stops || []).filter(keep);
      if (out.route.length) { out.from = { row: out.route[0].row, alts: out.route[0].alts, word: out.route[0].word }; out.to = out.route.length > 1 ? { row: out.route[out.route.length - 1].row, alts: out.route[out.route.length - 1].alts, word: out.route[out.route.length - 1].word } : null; }
      else { out.from = null; out.to = null; }
      if (self.place && !keep(self.place)) self.place = out.route[0] || null;
    }
  }
  /* A DEATH BY VIOLENCE OR IN A WAR, AS PEOPLE TELL IT, WITH NO PLACE: «was in the war in 1946 and was shot by the partisans», «was killed in action in 1917», «was lost at sea», «perished in the camp», «fell in the
     war». The words are in this one list; the cause is the words themselves («shot by the partisans»), never worked out, and no place is made up for it. Where the sentence has one year and gives it to no other event
     (born, married, went, joined), it is the year of the death. «Disappeared» and «went missing» are NOT a death: they are kept as a line told, with their year. */
  var VIOLENT_VERB = "shot|executed|hanged|hung|murdered|killed|slain|massacred|gassed|bombed|stabbed|lynched|drowned|beheaded|tortured|starved";
  var VIOLENT_RES = [
    new RegExp("\\b(?:was|were|got|is|been)\\s+(?:(?:\\p{L}+ly|also|later|then|finally)\\s+)?((?:" + VIOLENT_VERB + ")\\b(?!\\s+in\\s+(?:the\\s+)?(?:leg|arm|foot|hand|shoulder|back|knee|hip|stomach|chest|head|face|eye|side)\\b)(?!\\s+(?:but|and\\s+(?:survived|recovered|escaped|lived))))", "iu"),
    /\b(died\s+(?:in\s+action|in\s+battle|in\s+(?:the\s+)?(?:war|fighting|camps?|uprising)|fighting|at\s+the\s+front))\b/i,
    /\b(fell\s+in\s+(?:the\s+)?(?:war|battle|fighting|action))\b/i,
    /\b((?:was\s+)?lost\s+at\s+sea)\b/i,
    /\b(perished)\b/i
  ];
  var VIOLENT_TAIL = /^(?:\s+dead)?(?:\s+by\s+(?:the\s+|a\s+|an\s+)?[\p{L}'\u2019-]+(?:\s+[\p{L}'\u2019-]+)?(?=\s+(?:in|at|on|near|during|and|but|then|when|while|after|before)\b|\s*[,.;!?]|$)|\s+(?:in|during)\s+(?:the\s+)?(?:war|wars|battle|action|camps?|fighting|uprising|revolt|massacre|bombing|fire|flood|earthquake|accident|siege)\b|\s+at\s+(?:sea|the\s+front)\b)?/iu;
  var DISAPPEARED = /\b(?:disappeared|vanished|went\s+missing|was\s+missing|missing\s+in\s+action)\b/i;
  var NOT_DEATH_YEAR = /\b(?:born|birth|married|wed|joined|enlisted|conscripted|drafted|went|left|emigrated|moved|arrived|came|since|from|until|till)\s+(?:\p{L}+\s+){0,5}$/iu;
  function violentDeath(sent) {
    sent = String(sent || ""); var hit = null, i;
    for (i = 0; i < VIOLENT_RES.length && !hit; i++) {
      var m = VIOLENT_RES[i].exec(sent); if (!m) continue;
      var from = m.index + m[0].indexOf(m[1]), tail = VIOLENT_TAIL.exec(sent.slice(from + m[1].length));
      hit = { at: from, end: from + m[1].length + (tail ? tail[0].length : 0), cause: (m[1] + (tail ? tail[0] : "")).replace(/^was\s+/i, "").replace(/\s+/g, " ").replace(/\b(Action|War|Wars|Battle|Camps?|Fighting|Uprising|Revolt|Massacre|Bombing|Fire|Flood|Earthquake|Accident|Siege|Sea|Front)\b/g, function (w) { return w.toLowerCase(); }).trim() };   /* a word the place finder capitalised («in Action») is a word, not a town */
    }
    if (!hit) return null;
    var yrs = [], re = /\b(1[4-9]\d\d|20[0-2]\d)\b/g, y; while ((y = re.exec(sent))) yrs.push({ y: Number(y[1]), at: y.index });
    var after = yrs.filter(function (q) { return q.at >= hit.at; })[0], before = yrs.filter(function (q) { return q.at < hit.at && !NOT_DEATH_YEAR.test(sent.slice(Math.max(0, q.at - 40), q.at)); }).pop();
    hit.year = after ? after.y : before ? before.y : null;
    return hit;
  }
  function ownEvents(out, t, ctx) {
    var self = (out.people || []).filter(function (x) { return x.role === "self"; })[0]; if (!self || !ctx.map) return;
    var rel = String(self.rel || ""), first = S.fold(String(self.given || self.name || "").split(" ")[0]);
    var male = /(?:father|uncle|brother|husband|dad|son|pa|pop|nonno|dida|opa|grandad)$/.test(rel), female = /(?:mother|aunt|sister|wife|mum|daughter|nan|gran|nonna|baka|oma)$/.test(rel);
    var got = { born: null, died: null, married: null }, about = true, gone = "";
    mainSentences(t).split(/[.!?]+(?:\s+|$)|\n+/).forEach(function (sent) {
      sent = cutRelative(sent).own;
      if (!sent.trim()) return;
      if (self.me && !/^\W*(?:(?:and|so|but|also)\s+)?i\b/i.test(sent)) return;
      if (!self.me && /^\W*(?:(?:and|so|but|also|then|later)\s+)?(?:I|we)\s+(?:was|am|were|are|had|have|moved|came|left|grew|lived|married|got|went|met|never|also|still|then|later)\b/.test(sent)) return;   /* «I was born in Zadar in 1960»: the teller's own life, not the relation's */
      var pro = /^\W*(?:(?:and|then|later|so|but|also)\s+)?(he|she)\b/i.exec(sent), kin = /^\W*(?:(?:and|then|later|so|but|also)\s+)?(dad|father|mum|mom|mother)\b/i.exec(sent), op = NAMED_FIRST.exec(sent);
      if (pro) { if ((male && /^she$/i.test(pro[1])) || (female && /^he$/i.test(pro[1])) || !about) return; }
      else if (kin) about = /^(?:dad|father)$/i.test(kin[1]) ? rel === "father" : rel === "mother";
      else if (op && ctx.given && S.givenIn(op[1], ctx.given, ctx.skip).length) about = S.fold(op[1]) === first;
      else about = true;
      if (!about) return;
      sent = sent.split(/\b(?:who\s+|and\s+)?had\s+(?:a|an|one|two|three|\d+)\s+(?:sons?|daughters?|child|children)\b|,?\s+who\s+(?=(?:died|was|had|married)\b)/i)[0];
      var own = sent.split(/(?:,|;|\band\b|\bbut\b)\s*(?=(?:my|his|her|their)\s+(?:great[- ]*)*(?:grand)?(?:father|mother|dad|mum|mom|wife|husband|partner|brother|sister|son|daughter|uncle|aunt)\b)/i)[0];
      var e = readEvents(own, ctx), vd = violentDeath(own);
      if (vd) {   /* a death by violence or in a war: the year and the cause as told, and the place only if the words gave one */
        if (!e.died) { var dp = readEvents(own.slice(0, vd.at) + "died" + own.slice(vd.end), ctx).died; e.died = { year: vd.year, place: dp && dp.place && vd.cause.toLowerCase().indexOf(String(dp.place.word || "\u0000").toLowerCase()) < 0 ? dp.place : null, cause: vd.cause }; }   /* «executed in 1943 in Zagreb»: the place the words give, read as «died in 1943 in Zagreb» */
        else { if (e.died.year == null) e.died.year = vd.year; if (!e.died.cause) e.died.cause = vd.cause; if (e.died.place && vd.cause.toLowerCase().indexOf(String(e.died.place.word || "").toLowerCase()) > -1) e.died.place = null; }   /* «died in action»: action is no place */
      } else if (DISAPPEARED.test(own) && !e.died && !gone) { var dy = /\b(1[4-9]\d\d|20[0-2]\d)\b/.exec(own); gone = "Disappeared" + (dy ? " in " + dy[1] : ""); }
      ["born", "died", "married"].forEach(function (k) { if (e[k] && (e[k].year != null || (k === "died" && e[k].cause)) && !got[k]) got[k] = e[k]; });
    });
    var ev = self.events || (self.events = []);
    ["born", "married", "died"].forEach(function (k) {
      var g = got[k]; if (!g) return;
      if (k === "born" && self.bornText) return;
      var had = ev.filter(function (x) { return x.type === k; })[0];
      if (had) { if (had.year == null) had.year = g.year; return; }
      ev.push({ type: k, year: g.year, place: g.place || null, cause: g.cause || "" });
    });
    if (gone && !ev.some(function (x) { return x.type === "told" && x.text === gone; })) ev.push({ type: "told", text: gone });   /* disappeared is not a death */
    if (!self.name && !self.me) {
      var nm = /\b[Mm]y\s+(?:(?:great|step)[- ]*)*(?:uncle|aunt|aunty|grandfather|grandmother|father|mother|dad|mum)(?:['\u2019]s\s+(?:(?:older|elder|younger|half|step)[- ]*)?(?:brother|sister|father|mother))?\s+(\p{Lu}[\p{Ll}'\u2019-]+)(?=\s+(?:married|was|born|moved|came|left|lived|died|went|served|worked|emigrated)\b)/u.exec(t);   /* «my grandfather's brother Osric emigrated» is Osric */
      if (nm && !STOP[S.fold(nm[1])] && !COMMON[S.fold(nm[1])] && !MONTHS[S.fold(nm[1])]) { self.name = self.given = self.givenWord = nm[1]; delete self.unnamed; if (!out.name) out.name = out.givenWord = nm[1]; }
    }
    var told = !got.born && self.bornText ? /\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(self.bornText) : null;
    if (told) got.born = { year: Number(told[1]) };
    if (got.born) {
      if (out.born == null && !/doubtful/.test(self.bornText || "")) out.born = got.born.year;
      /* the year they were born is not the year they left */
      if (out.left === got.born.year) { var nx = (out.route || []).filter(function (x) { return x.role !== "born" && x.year != null && x.year > got.born.year; })[0]; out.left = nx ? nx.year : null; }
    }
    if (got.died && out.endYear == null) out.endYear = got.died.year;
  }
  /* «MIRKO'S FATHER MATE WAS BORN IN SENJ», said of the person the story is about by his first name instead of «his father». David: «father still not showing». Once the story has
     named its person, «Mirko's father» / «Mirko's mother» is read as «his father» / «his mother» when no parent of that kind has been found yet, and the story is read again. */
  /* WHAT PEOPLE PASTE IS NOT WHAT THEY MEANT. Invisible characters inside a word (a soft hyphen, a zero-width space), full-width letters and digits (Ｃｏｒｋ １９００), decomposed accents, a non-breaking space,
     «m.» for married, a ship's name after SS/RMS/HMS (which is neither a person nor a place), and a sentence that opens with Grandad, Nan, Mum or Dad (the teller's own, though it does not say «my»). */
  function cleanInput(text) {
    var t = String(text == null ? "" : text);
    t = t.replace(/[\u00AD\u200B-\u200F\u2060\uFEFF\u202A-\u202E]/g, "").replace(/[\u00A0\u2007\u202F\u3000]/g, " ");
    t = t.replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
    try { t = t.normalize("NFC"); } catch (e) { /* old engines */ }
    t = t.replace(/(\p{Lu}[\p{L}'\u2019-]+)\s+(?:"[\p{L} .'\u2019-]{1,25}"|\u201c[\p{L} .'\u2019-]{1,25}\u201d|\([\p{L} .'\u2019-]{1,25}\))\s+(\p{Lu}[\p{L}'\u2019-]+)/gu, "$1 $2");   /* Mirko "Johnny" Horvat, Mirko (Johnny) Horvat: the nickname between the names is not the surname */
    t = t.replace(/\b\d{1,5}(?=\s+(?:\p{Lu}[\p{L}'\u2019-]*\s+){1,2}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Court|Terrace|Place|Way|Crescent|Gardens|Close|Boulevard|Blvd|Square)\b)/gu, "");   /* «1923 Main Street» is an address, not a year */
    t = t.replace(/\bAustria[-\u2013\u2014 ]Hungary\b/gi, "the Habsburg Empire").replace(/\bBosnia(?: and |[-\u2013\u2014 ])Herzegovina\b/gi, "Bosnia");
    t = t.replace(/(^|[;,(]\s*|\n\s*)m\.\s+(?=\p{Lu})/gu, "$1married ");
    t = t.replace(/\b(?:S\.?S\.?|R\.?M\.?S\.?|H\.?M\.?S\.?|H\.?M\.?A\.?S\.?|U\.?S\.?S\.?|M\.?V\.?|S\.?V\.?)\s+(?:(?:the|of)\s+)?\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?/gu, function (m) { return /^(?:US|MV|SS|SV)\b/.test(m) && !/^(?:SS|S\.S\.|RMS|HMS|HMAS|USS|MV|SV)\s/.test(m) ? m : "the ship"; });
    t = t.replace(/(^|[.!?]\s+|\n\s*)(Grandad|Granddad|Grandpa|Gramps|Granny|Grandma|Nan|Nana|Nanna|Nanny|Nonno|Nonna|Opa|Oma|Mum|Mom|Mam|Dad|Papa|Mamma|Mama)(?=\s+(?:was|is|were|had|lived|moved|came|died|married|born|grew|left|emigrated|migrated|worked|travelled|traveled|went|sailed|returned|settled|arrived|always|never|used|loved|hated)\b)/g, "$1My $2");
    t = t.replace(/\b(?:South|North|Central|Latin)[ -]Americ(?:a|an)\b/g, "the continent");   /* a continent is no one place: «South America» was read as South Dakota */
    return t;
  }
  /* THE COMMON WORDS OF A LIFE IN CROATIAN AND ITALIAN, put into the words the reader already reads. «Moj djed je rođen u Senju 1890. i otišao u Ameriku 1912.» and «Mio nonno è nato a Udine nel 1920 ed
     emigrato a Buenos Aires nel 1948» are read as «my grandfather was born in Senj 1890 and moved to America 1912». Only the small closed set of words for born, went to, died, married, lived, the
     family words and the countries named most is changed, and only when the text carries one of the telling words, so an English story is never touched. Names and places are left exactly as written. */
  var GLOSS_HR = /(?:^|[^\p{L}])(?:ro[dđ]en[a]?|ro[dđ]ena|ro[dđ]eni|otišao|otišla|otišli|umro|umrla|preminuo|preminula|odselio|odselila|iselio|iselila|doselio|doselila|emigrirao|emigrirala|oženio|udala)(?![\p{L}])/iu;
  var GLOSS_IT = /(?:^|[^\p{L}])(?:nato|nata|nacque|nacquero|morto|morta|mor[ìi]|emigrato|emigrata|emigr[oò]|sposato|sposata|vissuto|vissuta|visse|trasferito|trasferita|partito|partita|spento|spenta|scomparso|scomparsa|deceduto|deceduta|lasciato|arrivato|arrivata|entrato|entrata|servito|lavorato|cresciuto|cresciuta|viaggio|viaggiato)(?![\p{L}])|venut[oa]\s+al\s+mondo(?![\p{L}])/u;
  /* SPANISH (roadmap 2.2, 29 Dec 2026): verbs and family words a Spanish teller uses, written without the case flag so that «\p{Lu}» below still means a capital */
  var GLOSS_ES = /(?:^|[^\p{L}])(?:[Nn]aci[\u00f3o]|[Nn]acid[oa]|[Mm]uri[\u00f3o]|[Ff]alleci[\u00f3o]|[Ff]allecid[oa]|[Ee]migr[\u00f3o]|[Vv]ivi[\u00f3o]|[Ll]leg[\u00f3o]|[Tt]rabaj[\u00f3o]|[Aa]buel[oa]s?|[Bb]isabuel[oa]s?|[Tt]uvieron|[Ss]e\s+cas[\u00f3o]|[Ss]e\s+casaron|[Ss]e\s+mud[\u00f3o]|[Ss]e\s+fue|[Nn]atural\s+de)(?![\p{L}])/u;
  var ES_COUNTRY = { "Argentina": "Argentina", "Brasil": "Brazil", "Alemania": "Germany", "Francia": "France", "Espa\u00f1a": "Spain", "Italia": "Italy", "Estados Unidos": "United States", "M\u00e9xico": "Mexico", "Per\u00fa": "Peru", "Uruguay": "Uruguay", "Chile": "Chile", "Canad\u00e1": "Canada", "Australia": "Australia", "Suiza": "Switzerland", "B\u00e9lgica": "Belgium", "Inglaterra": "England", "Croacia": "Croatia", "Polonia": "Poland", "Sud\u00e1frica": "South Africa", "Cuba": "Cuba", "Venezuela": "Venezuela", "Colombia": "Colombia", "Paraguay": "Paraguay", "Bolivia": "Bolivia", "Austria": "Austria", "Portugal": "Portugal", "Irlanda": "Ireland", "Escocia": "Scotland", "Gales": "Wales", "Rusia": "Russia", "Ucrania": "Ukraine", "Grecia": "Greece", "L\u00edbano": "Lebanon", "Siria": "Syria", "Israel": "Israel", "Nueva Zelanda": "New Zealand" };
  var GLOSS_DE = /(?:^|[^\p{L}])(?:geboren|gestorben|starb|ausgewandert|wanderte|lebte|heiratete|verheiratet|geheiratet)(?![\p{L}])|zur\s+Welt(?![\p{L}])|von\s+Beruf(?![\p{L}])/u;
  var HR_COUNTRY = { "ameriku": "America", "americi": "America", "amerika": "America", "australiju": "Australia", "australiji": "Australia", "australija": "Australia", "kanadu": "Canada", "kanadi": "Canada", "njemačku": "Germany", "njemačkoj": "Germany", "italiju": "Italy", "italiji": "Italy",
    "francusku": "France", "francuskoj": "France", "argentinu": "Argentina", "argentini": "Argentina", "čile": "Chile", "čileu": "Chile", "švedsku": "Sweden", "švicarsku": "Switzerland", "novi zeland": "New Zealand", "novom zelandu": "New Zealand", "brazil": "Brazil", "brazilu": "Brazil", "venecuelu": "Venezuela", "peru": "Peru", "urugvaj": "Uruguay", "južnu afriku": "South Africa" };
  var DE_COUNTRY = { "Australien": "Australia", "Amerika": "America", "Kanada": "Canada", "Deutschland": "Germany", "Österreich": "Austria", "Frankreich": "France", "Italien": "Italy", "Schweiz": "Switzerland", "Brasilien": "Brazil", "Argentinien": "Argentina", "Neuseeland": "New Zealand", "Südafrika": "South Africa", "Schweden": "Sweden", "Ungarn": "Hungary", "Polen": "Poland", "Kroatien": "Croatia" };
  var IT_COUNTRY = { "america": "America", "australia": "Australia", "canada": "Canada", "argentina": "Argentina", "brasile": "Brazil", "germania": "Germany", "francia": "France", "svizzera": "Switzerland", "belgio": "Belgium", "venezuela": "Venezuela", "uruguay": "Uruguay", "cile": "Chile", "stati uniti": "United States" };
  function glossForeign(text) {
    var t = String(text || ""), hr = GLOSS_HR.test(t), it = !hr && GLOSS_IT.test(t), de = !hr && !it && GLOSS_DE.test(t) && /\b(?:mein|meine|meinen|meiner|meinem|Gro(?:ss|ß)vater|Gro(?:ss|ß)mutter|Urgro(?:ss|ß)(?:vater|mutter)|Stief(?:vater|mutter)|Halb(?:bruder|schwester)|Vater|Mutter|Oma|Opa|Onkel|Tante)\b/i.test(t);
    var es = !hr && !it && !de && GLOSS_ES.test(t);
    if (!hr && !it && !de && !es) return t;
    var U = "\\p{Lu}", W = "[\\p{L}'\u2019-]";
    function put(re, to) { t = t.replace(re, to); }
    if (hr) {
      put(/(\b(?:1[5-9]\d\d|20[0-2]\d))\.?(?:\s+godine)?\.?(?=\s+(?:i|te|pa|a|ali|pa)\s)/giu, "$1");   /* «1890. i otišao»: the dot is a Croatian ordinal, not a full stop */
      put(/\b(?:moj|moja|moje|mojeg|mojega)\s+/giu, "my ");
      /* «došao je iz Buzeta»: came from. Left alone when the same sentence also has them leaving («došao iz Zadra i otišao iz Zadra u Toronto»): that is one journey, and the reader already has it */
      put(/(?<![\p{L}])(?:je\s+)?(?:do[šs]ao|do[šs]la|do[šs]li)(?:\s+je)?\s+iz\s+(?=[^.!?]*$|[^.!?]*[.!?])/giu, function (m, off, all) {
        var tail = all.slice(off + m.length).split(/[.!?]/)[0];
        return /(?:^|[^\p{L}])(?:oti[šs]ao|oti[šs]la|oti[šs]li|preselio|preselila|iselio|iselila|odselio|odselila|emigrirao|emigrirala)(?![\p{L}])/iu.test(tail) ? m : "came from ";
      });
      put(/(?<![\p{L}])(?:bio|bila|bili)\s+je\s+iz\s+/giu, "was from ");   /* «bila je iz Poreča»: was from (bila is not a surname) */
      [["pradjed|pradjeda|prađed|prađeda", "great-grandfather"], ["prabaka|prabake", "great-grandmother"], ["djed|djeda|didi|dida", "grandfather"], ["baka|bake|nona", "grandmother"], ["otac|oca|tata|tate", "father"], ["majka|majke|mama|mame", "mother"], ["brat|brata", "brother"], ["sestra|sestre", "sister"], ["stric|strica|ujak|ujaka", "uncle"], ["teta|tete", "aunt"]].forEach(function (k) { put(new RegExp("(?<![\\p{L}])(?:" + k[0] + ")(?![\\p{L}])", "giu"), k[1]); });
      put(/\b(?:je\s+)?ro[dđ]en[ai]?\b/giu, "was born"); put(/\bro[dđ]ena\b/giu, "was born");
      put(/\b(?:je\s+)?(?:otišao|otišla|otišli|odselio|odselila|iselio|iselila|emigrirao|emigrirala)\s+iz\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+(?:u|na|za)\s+(?=\p{Lu})/gu, "left $1 for ");   /* «otišao iz Rijeke u Toronto»: left Rijeka for Toronto */
      put(/\b(?:je\s+)?(?:otišao|otišla|otišli|odselio|odselila|iselio|iselila|doselio|doselila|preselio|preselila|emigrirao|emigrirala|došao|došla)\s+(?:se\s+)?(?:u|na|za)\s+(?=\p{Lu})/giu, "moved to ");
      put(/\b(?:je\s+)?(?:umro|umrla|preminuo|preminula)\b/giu, "died");
      put(/\b(?:je\s+)?(?:oženio|oženila)\s+se\b/giu, "married"); put(/\budala\s+se\b/giu, "married");
      put(/\b(?:je\s+)?(?:živio|živjela|živjeli)\b/giu, "lived");
      put(/\b(?:iz|Iz)\s+(?=\p{Lu})/gu, "from "); put(/(?<![\p{L}])[uU]\s+(?=\p{Lu})/gu, "in ");
      put(/(?<![\p{L}])godine\b/giu, "");
      Object.keys(HR_COUNTRY).forEach(function (k) { put(new RegExp("(?<![\\p{L}])" + k + "(?![\\p{L}])", "giu"), HR_COUNTRY[k]); });
    } else if (de) {
      var DN = "\\p{Lu}[\\p{L}'\u2019-]+(?:\\s\\p{Lu}[\\p{L}'\u2019-]+)?";
      put(/\b(?:mein|meine|meinen|meiner|meinem)\s+/giu, "my ");
      [["Ur(?:gro(?:ss|ß))vater|Urgro(?:ss|ß)vater", "great-grandfather"], ["Urgro(?:ss|ß)mutter", "great-grandmother"], ["Gro(?:ss|ß)vater|Opa", "grandfather"], ["Gro(?:ss|ß)mutter|Oma", "grandmother"], ["Vater", "father"], ["Mutter", "mother"], ["Bruder", "brother"], ["Schwester", "sister"], ["Onkel", "uncle"], ["Tante", "aunt"], ["Stiefvater", "stepfather"], ["Stiefmutter", "stepmother"], ["Halbbruder", "half-brother"], ["Halbschwester", "half-sister"], ["Mann|Ehemann", "husband"], ["Frau|Ehefrau", "wife"]].forEach(function (k) { put(new RegExp("(?<![\\p{L}])(?:" + k[0] + ")(?![\\p{L}])", "gu"), k[1]); });
      /* «Franz Dragonetti, mein Großvater, wurde in Dresden geboren»: the name first, the relation after it, between commas. The reader binds «My grandfather Franz Dragonetti», so the
         sentence is turned round (only at the start of a sentence: mid-sentence the name may belong to somebody else) */
      put(new RegExp("(^|[.!?]\\s+)(" + DN + "),\\s+my\\s+((?:great-)?(?:grandfather|grandmother|father|mother|brother|sister|uncle|aunt|stepfather|stepmother|half-brother|half-sister|husband|wife)),\\s+", "gu"), "$1My $3 $2 ");
      /* «war von Beruf Lehrer», «arbeitete als Lehrer»: the trade is kept, the German words around it are not left as names */
      put(/\b(?:war|ist)\s+von\s+Beruf\s+(?=\p{Lu})/gu, "worked as a "); put(/\barbeitete\s+als\s+(?=\p{Lu})/gu, "worked as a ");
      /* «Er starb in Posen», «Sie heiratete»: a sentence that begins with the pronoun and a verb the gloss knows is about the person of the sentence before */
      put(/(^|[.!?]\s+)Er\s+(?=(?:starb|wanderte|heiratete|lebte|zog|kam|ist|hat|wurde|diente)\b)/gu, "$1He ");
      put(/(^|[.!?]\s+)Sie\s+(?=(?:starb|wanderte|heiratete|lebte|zog|kam|ist|hat|wurde|diente)\b)/gu, "$1She ");
      put(/\b(?:wurde|ist)\s+((?:\d{4}\s+)?(?:in|bei)\s+[^.;,]*?)\s+geboren\b/gu, function (m, rest) { return "was born " + (/^\d/.test(rest) ? "in " : "") + rest; });
      put(/\bgeboren\s+(?=in\b)/gu, "born ");
      put(/\bkam\s+((?:\d{4}\s+)?in\s+[^.;,]*?)\s+zur\s+Welt\b/gu, function (m, rest) { return "was born " + (/^\d/.test(rest) ? "in " : "") + rest; });   /* «kam 1975 in Lemberg zur Welt» */
      put(/\b(?:hat\s+)?((?:\d{4}\s+)?in\s+[^.;,]*?)\s+geheiratet\b/gu, function (m, rest) { return "married " + rest; });   /* «hat in Graz geheiratet» */
      /* «ist 1945 von Köln nach Australien ausgewandert», «wanderte 1950 von Wien nach Kanada aus»: left Köln for Australia in 1945 */
      put(new RegExp("\\b(?:ist|wanderte)\\s+(?:(\\d{4})\\s+)?von\\s+(" + DN + ")\\s+nach\\s+(" + DN + ")\\s+(?:aus|ausgewandert)\\b", "gu"), function (m, y, from, to) { return "left " + from + " for " + to + (y ? " in " + y : ""); });
      put(new RegExp("\\b(?:ist|wanderte)\\s+(?:(\\d{4})\\s+)?nach\\s+(" + DN + ")\\s+ausgewandert\\b", "gu"), function (m, y, to) { return "emigrated to " + to + (y ? " in " + y : ""); });
      Object.keys(DE_COUNTRY).forEach(function (k) { put(new RegExp("(?<![\\p{L}])" + k + "(?![\\p{L}])", "gu"), DE_COUNTRY[k]); });
      put(new RegExp("\\b(?:wanderte|ist)\\s+(?:(\\d{4})\\s+)?nach\\s+(" + DN + ")\\s+aus\\b", "gu"), function (m, y, to) { return "emigrated to " + to + (y ? " in " + y : ""); });
      put(new RegExp("\\bzog\\s+(?:(\\d{4})\\s+)?nach\\s+(" + DN + ")", "gu"), function (m, y, to) { return "moved to " + to + (y ? " in " + y : ""); });
      put(/\b(?:starb|ist\s+gestorben)\b/gu, "died"); put(/\bdort\b/gu, "there"); put(/\blebte\b/gu, "lived"); put(/\bheiratete\b/gu, "married");
    } else if (es) {
      var PN = "\\p{Lu}[\\p{L}'\u2019-]+(?:\\s(?:(?:de\\s+(?:la\\s+|los\\s+|las\\s+)?|del\\s+)?\\p{Lu}[\\p{L}'\u2019-]+))*", YR = "(?:(\\d{4})\\s+)?";
      /* «Murió en Rosario», «Se casó con Ana»: a sentence with no subject of its own is about the one before it. The family word or the participle (abuelo / abuela, nacido / nacida) says
         whether it is a man or a woman, and the sentence is given «He» or «She» so the reader has a person to bind it to */
      (function () {
        var MAN = /(?:^|[^\p{L}])(?:abuelo|bisabuelo|padre|pap\u00e1|t\u00edo|hermano|esposo|marido|hijo|nacido|casado|fallecido|emigrado|padrastro)(?![\p{L}])/u;
        var WOMAN = /(?:^|[^\p{L}])(?:abuela|bisabuela|madre|mam\u00e1|t\u00eda|hermana|esposa|mujer|hija|nacida|casada|fallecida|emigrada|madrastra)(?![\p{L}])/u;
        var g = "";
        t = t.split(/(?<=[.!?])\s+/).map(function (sn) {
          var own = /^(?:Naci\u00f3|Muri\u00f3|Falleci\u00f3|Emigr\u00f3|Vivi\u00f3|Lleg\u00f3|Trabaj\u00f3|Se\s+(?:cas\u00f3|mud\u00f3|fue|traslad\u00f3)|Sali\u00f3|Regres\u00f3|Volvi\u00f3|Tuvo|Estudi\u00f3|Sirvi\u00f3|Fue|Era|Hizo)(?![\p{L}])/u.test(sn), m = MAN.exec(sn), w = WOMAN.exec(sn);
          var mine = m && w ? (m.index < w.index ? "m" : "f") : m ? "m" : w ? "f" : "";
          if (own && !mine && g) return (g === "m" ? "He " : "She ") + sn;
          if (own && mine) return (mine === "m" ? "He " : "She ") + sn;
          if (!own && mine) g = mine;
          return sn;
        }).join(" ");
      })();
      put(/\b[Mm]i(?:s)?\s+/gu, "my ");
      /* «el padre de mi madre»: my mother's father */
      put(/\b[Ee]l\s+(padre|abuelo)\s+de\s+my\s+(madre|mam\u00e1)/gu, "my mother's father"); put(/\b[Ee]l\s+(padre|abuelo)\s+de\s+my\s+(padre|pap\u00e1)/gu, "my father's father");
      put(/\b[Ll]a\s+(madre|abuela)\s+de\s+my\s+(madre|mam\u00e1)/gu, "my mother's mother"); put(/\b[Ll]a\s+(madre|abuela)\s+de\s+my\s+(padre|pap\u00e1)/gu, "my father's mother");
      [["bisabuelo", "great-grandfather"], ["bisabuela", "great-grandmother"], ["abuelos", "grandparents"], ["abuelo", "grandfather"], ["abuela", "grandmother"], ["padrastro", "stepfather"], ["madrastra", "stepmother"], ["padre|pap\u00e1", "father"], ["madre|mam\u00e1", "mother"], ["hermano", "brother"], ["hermana", "sister"], ["t\u00edo", "uncle"], ["t\u00eda", "aunt"], ["esposo|marido", "husband"], ["esposa|mujer", "wife"]].forEach(function (r) { put(new RegExp("(?<![\\p{L}])(?:" + r[0] + ")(?![\\p{L}])", "gu"), r[1]); });
      /* «Juan P\u00e9rez, mi abuelo, naci\u00f3 en Salta»: turned round so the reader binds the relation (only at the start of a sentence) */
      put(new RegExp("(^|[.!?]\\s+)(" + PN + "),\\s+my\\s+((?:great-)?(?:grandfather|grandmother|father|mother|brother|sister|uncle|aunt|stepmother|stepfather)),\\s+", "gu"), "$1My $3 $2 ");
      /* a journey: «lleg\u00f3 a Buenos Aires desde Udine en 1925», «emigr\u00f3 de Udine a Buenos Aires», «sali\u00f3 de Napoles rumbo a Santos», «se fue de Vigo a La Habana» */
      put(new RegExp("(?<![\\p{L}])(?:[Ll]leg\u00f3|[Aa]rrib\u00f3|[Ee]migr\u00f3|[Ss]e\\s+mud\u00f3|[Ss]e\\s+traslad\u00f3|[Ss]e\\s+instal\u00f3)\\s+(?:a|en)\\s+(" + PN + ")\\s+desde\\s+(" + PN + ")(?:\\s+en\\s+(\\d{4}))?", "gu"), function (m, to, from, y) { return "left " + from + " for " + to + (y ? " in " + y : ""); });
      put(new RegExp("(?<![\\p{L}])(?:[Ee]migr\u00f3|[Ss]ali\u00f3|[Ss]e\\s+fue|[Pp]arti\u00f3|[Ss]e\\s+mud\u00f3|[Ss]e\\s+traslad\u00f3)\\s+de\\s+(" + PN + ")\\s+(?:a|para|rumbo\\s+a|hacia)\\s+(" + PN + ")", "gu"), function (m, from, to) { return "left " + from + " for " + to; });
      put(new RegExp("(?<![\\p{L}])(?:[Ee]migr\u00f3|[Ss]e\\s+mud\u00f3|[Ss]e\\s+traslad\u00f3|[Ss]e\\s+instal\u00f3|[Ss]e\\s+fue|[Ll]leg\u00f3|[Aa]rrib\u00f3|[Vv]ol(?:vi\u00f3|vieron)|[Rr]egres\u00f3)\\s+(?:a|al|para)\\s+(?=\\p{Lu})", "gu"), "moved to ");
      put(/(?<![\p{L}])(?:[Ee]migr\u00f3|[Ss]e\s+mud\u00f3|[Ll]leg\u00f3)\s+en\s+(?=\d{4}\b)/gu, "moved in ");
      put(/(?<![\p{L}])(?:[Nn]aci\u00f3|[Nn]acieron)\s+/gu, "was born "); put(/(?<![\p{L}])(?:[Ff]ue|[Ee]ra)\s+(?:nacid[oa])\s+/gu, "was born "); put(/(?<![\p{L}])nacid[oa]\s+/gu, "born ");
      put(/(?<![\p{L}])(?:[Ff]ue|[Ee]ra)\s+natural\s+de\s+(?=\p{Lu})/gu, "was from "); put(/(?<![\p{L}])[Nn]atural\s+de\s+(?=\p{Lu})/gu, "from "); put(/(?<![\p{L}])(?:[Ee]ra|[Ff]ue)\s+de\s+(?=\p{Lu})/gu, "was from ");
      put(/(?<![\p{L}])(?:[Mm]uri\u00f3|[Mm]urieron|[Ff]alleci\u00f3|[Ff]ue\s+fallecid[oa])(?![\p{L}])/gu, "died");
      put(/(?<![\p{L}])(?:[Ss]e\s+cas\u00f3|[Ss]e\s+casaron|[Cc]ontrajo\s+matrimonio)\s+(?:con\s+)?/gu, "married ");
      put(/(?<![\p{L}])(?:[Vv]ivi\u00f3|[Vv]ivieron)(?![\p{L}])/gu, "lived"); put(/(?<![\p{L}])[Tt]rabaj\u00f3\s+como\s+(?=\p{L})/gu, "worked as a "); put(/(?<![\p{L}])[Dd]e\s+oficio\s+(?=\p{L})/gu, "worked as a "); put(/(?<![\p{L}])[Tt]rabaj\u00f3(?![\p{L}])/gu, "worked");
      put(/(?<![\p{L}])[Ss]irvi\u00f3\s+en\s+(?:el\s+)?/gu, "served in the ");
      put(/(?<![\p{L}])(?:[Tt]uvieron|[Tt]uvo)\s+/gu, "they had "); put(/\b(?:dos|tres|cuatro|cinco|seis)\s+hijos\b/gu, function (m) { return ({ dos: "two", tres: "three", cuatro: "four", cinco: "five", seis: "six" })[m.split(" ")[0]] + " children"; });
      put(/(?<![\p{L}])hijos(?![\p{L}])/gu, "children"); put(/(?<![\p{L}])hijo(?![\p{L}])/gu, "son"); put(/(?<![\p{L}])hija(?![\p{L}])/gu, "daughter");
      put(/(\p{Lu}[\p{L}'\u2019-]+)\s+y\s+(?=\p{Lu})/gu, "$1 and ");
      put(/(?<![\p{L}])[Ee]n\s+(?=\d{4}\b)/gu, "in "); put(/(?<![\p{L}])[Ee]n\s+(?=\p{Lu})/gu, "in "); put(/(?<![\p{L}])desde\s+(?=\p{Lu})/gu, "from ");
      put(/\b(He|She)\s+(?=(?:moved|left|was|died|married|lived|worked|served|they))/g, "$1 ");
      Object.keys(ES_COUNTRY).forEach(function (k) { put(new RegExp("(?<![\\p{L}])" + k + "(?![\\p{L}])", "gu"), ES_COUNTRY[k]); });
    } else {
      /* «È morto a Napoli», «Ha lavorato a Sydney»: a sentence with no subject of its own is about the one before it. The man or the woman is told by the family word or the
         participle (nato / nata, morto / morta), and the sentence is given «He» or «She», so the reader has a person to bind it to */
      (function () {
        var MAN = /(?:^|[^\p{L}])(?:nonno|bisnonno|padre|pap\u00e0|babbo|zio|fratello|marito|figlio|nato|morto|emigrato|partito|trasferito|cresciuto|entrato|sposato|arrivato|andato|assunto|venuto|spento)(?![\p{L}])/iu;
        var WOMAN = /(?:^|[^\p{L}])(?:nonna|bisnonna|madre|mamma|zia|sorella|moglie|figlia|nata|morta|emigrata|partita|trasferita|cresciuta|entrata|sposata|arrivata|andata|assunta|venuta|spenta)(?![\p{L}])/iu;
        var g = "";
        t = t.split(/(?<=[.!?])\s+/).map(function (sn) {
          var own = /^(?:\u00c8|E'|Si|Ha|Hanno|Era|Faceva|Ebbe)(?![\p{L}])/u.test(sn), m = MAN.exec(sn), w = WOMAN.exec(sn);
          var mine = m && w ? (m.index < w.index ? "m" : "f") : m ? "m" : w ? "f" : "";
          if (own && !mine && g) return (g === "m" ? "He " : "She ") + sn;
          if (own && mine) return (mine === "m" ? "He " : "She ") + sn;
          if (!own && mine) g = mine;
          return sn;
        }).join(" ");
      })();
      /* «Il padre di mia madre»: my mother's father */
      put(/\b[Ii]l\s+(padre|nonno)\s+di\s+(?:mia\s+(madre|mamma)|mio\s+(padre|pap\u00e0|babbo))/gu, function (m, rel, mo, fa) { return "my " + (mo ? "mother" : "father") + "'s " + (rel === "padre" ? "father" : "father"); });
      put(/\b[Ll]a\s+(madre|nonna)\s+di\s+(?:mia\s+(madre|mamma)|mio\s+(padre|pap\u00e0|babbo))/gu, function (m, rel, mo, fa) { return "my " + (mo ? "mother" : "father") + "'s mother"; });
      put(/\b(?:mio|mia|miei)\s+/giu, "my ");
      [["bisnonno", "great-grandfather"], ["bisnonna", "great-grandmother"], ["nonno", "grandfather"], ["nonna", "grandmother"], ["padre|papà|papa|babbo", "father"], ["madre|mamma", "mother"], ["fratello", "brother"], ["sorella", "sister"], ["zio", "uncle"], ["zia", "aunt"], ["matrigna", "stepmother"], ["patrigno", "stepfather"], ["marito", "husband"], ["moglie", "wife"]].forEach(function (k) { put(new RegExp("(?<![\\p{L}])(?:" + k[0] + ")(?![\\p{L}])", "giu"), k[1]); });
      /* «Marco Lindqvist, mio nonno, è nato a Verona»: turned round so the reader binds the relation (only at the start of a sentence) */
      put(new RegExp("(^|[.!?]\\s+)(\\p{Lu}[\\p{L}'\u2019-]+(?:\\s\\p{Lu}[\\p{L}'\u2019-]+)?),\\s+my\\s+((?:great-)?(?:grandfather|grandmother|father|mother|brother|sister|uncle|aunt|stepmother|stepfather)),\\s+", "gu"), "$1My $3 $2 ");
      /* «È partita da Bari ed è arrivata a Buenos Aires», «È andato via da Napoli in Argentina», «È stato assunto da Singer»: one journey, one job */
      put(/(?<![\p{L}])(?:[Ss]i\s+)?(?:[\u00e8\u00c8]\s+)?(?:[Pp]artit[oa])\s+da\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+(?:[Ee]d?\s+)?(?:[\u00e8\u00c8]\s+)?(?:arrivat[oa]|andat[oa]|giunt[oa])\s+(?:a|in|per)\s+(?:l['\u2019]|la\s+|il\s+)?(?=\p{Lu})/gu, "left $1 for ");
      put(/(?<![\p{L}])(?:[\u00e8\u00c8]\s+)?(?:andat[oa])\s+via\s+da\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+(?:a|in|per|verso)\s+(?:l['\u2019]|la\s+|il\s+)?(?=\p{Lu})/gu, "left $1 for ");
      put(/(?<![\p{L}])(?:è\s+)?stat[oa]\s+assunt[oa]\s+(?:da|presso)\s+/giu, "worked for "); put(/(?<![\p{L}])(?:si\s+sposò|si\s+è\s+sposat[oa])\s+(?=a\s+|in\s+|nel\s+)/giu, "married ");
      put(/(?<![\p{L}])(?:è|e'|era)\s+venut[oa]\s+al\s+mondo\s+/giu, "was born ");   /* «è venuto al mondo a Bari» */
      put(/\b(?:era|è)\s+(?:di|da)\s+(?=\p{Lu})/giu, "was from ");   /* «Mio nonno era di Napoli» */
      put(/\b[Hh]a\s+lasciato\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+per\s+(?:l['\u2019]|la\s+|il\s+)?(?=\p{Lu})/gu, "left $1 for ");   /* «ha lasciato Napoli per l'Australia» */
      put(/\b(?:ha\s+fatto\s+il\s+viaggio|ha\s+viaggiato)\s+(?:per|a|in|verso)\s+(?:l['\u2019]|la\s+|il\s+)?(?=\p{Lu})/giu, "moved to ");   /* «ha fatto il viaggio per Boston» */
      put(/(?<![\p{L}])(?:è\s+)?(?:arrivato|arrivata|andato|andata|giunto|giunta)\s+(?:a|in)\s+(?:l['\u2019]|la\s+|il\s+)?(?=\p{Lu})/giu, "moved to ");
      put(/(?<![\p{L}])(?:è\s+)?(?:entrato|entrata)\s+(?:in|nel|nella)\s+/giu, "joined the "); put(/\b(?:ha\s+servito|servì)\s+(?:in|nel|nella)\s+/giu, "served in the ");
      put(/\b(?:ha\s+)?lavorato\b/giu, "worked"); put(/(?<![\p{L}])(?:è\s+)?(?:cresciuto|cresciuta)\b/giu, "grew up"); put(/\b(?:e|ed)\s+(?=grew up)/giu, "and ");
      put(/(?<![\p{L}])(?:si\s+è\s+spent[oa]|è\s+scompars[oa]|è\s+decedut[oa])\b/giu, "died");
      put(/\bebbero\s+/giu, "they had "); put(/\b(?:due|tre|quattro|cinque|sei)\s+figli\b/giu, function (m) { return ({ due: "two", tre: "three", quattro: "four", cinque: "five", sei: "six" })[m.split(/\s+/)[0].toLowerCase()] + " children"; });
      put(/\bfiglio\b/giu, "son"); put(/\bfiglia\b/giu, "daughter"); put(/(\p{Lu}[\p{L}'\u2019-]+)\s+e\s+(?=\p{Lu})/gu, "$1 and ");
      put(/(?<![\p{L}])(?:è|e'|era)\s+(?:nato|nata)\s+/giu, "was born "); put(/\b(?:nato|nata)\s+/giu, "born "); put(/\b(?:nacque|nacquero)\s+/giu, "was born ");
      put(/(\b[Ee]d?\s+)?(?:[Ss]i\s+)?(?:è\s+)?(?:partito|partita|emigrato|emigrata|trasferito|trasferita)\s+da\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+(?:per|a|in|verso)\s+(?=\p{Lu})/gu, function (m, e, from) { return (e ? "and " : "") + "left " + from + " for "; });   /* «partito da Udine per Buenos Aires»: left Udine for Buenos Aires */
      put(/(?<![\p{L}])(?:ed?\s+)?(?:[Ss]i\s+)?(?:è\s+)?(?:emigrato|emigrata|trasferito|trasferita|partito|partita)\s+(?:a|in|per)\s+(?=\p{Lu})/giu, "and moved to ");
      put(/(?<![\p{L}])(?:ed?\s+)?(?:è\s+)?(?:emigr[oò]|si\s+trasfer[ìi]|part[ìi])\s+(?:a|in|per)\s+(?=\p{Lu})/giu, "and moved to ");
      put(/(?<![\p{L}])(?:è\s+)?(?:morto|morta|mor[ìi])\b/giu, "died"); put(/\b(?:si\s+sposò|si\s+è\s+sposato|si\s+è\s+sposata)\b/giu, "married");
      put(/\b(?:ha\s+)?(?:vissuto|vissuta|visse)\b/giu, "lived");
      put(/(?<![\p{L}])(?:a|in|ad)\s+(?=\p{Lu})/gu, "in "); put(/(?<![\p{L}])(?:da|di)\s+(?=\p{Lu})/gu, "from "); put(/(?<![\p{L}])nel(?:l[ao'])?\s+(?=\d{4}\b)/giu, "in ");
      put(/\b(He|She)\s+and\s+(?=moved to)/g, "$1 "); put(/\b(He|She)\s+(?:\u00c8|E')\s+/gu, "$1 "); put(/\b(He|She)\s+Si\s+/g, "$1 ");   /* a pronoun given to a sentence whose verb already carries its own «and» or «Si» */
      Object.keys(IT_COUNTRY).forEach(function (k) { put(new RegExp("(?<![\\p{L}])in\\s+" + k + "(?![\\p{L}])", "giu"), "in " + IT_COUNTRY[k]); });
    }
    return t.replace(/\s{2,}/g, " ");
  }
  /* CROATIAN, SLOVENE AND POLISH PLACES IN THE CASE A SENTENCE PUTS THEM IN: «u Senju» (in Senj), «iz Rijeke» (from Rijeka), «u Zagrebu», «w Krakowie», «v Ljubljani». The word after u / iz / od / do / kod / w / v / z that the
     index does not hold, but holds once the ending is taken off or changed, is read as that place. Only the ending is changed: nothing is guessed that the index does not already hold. */
  /* «LEFT LYON FOR MINNEAPOLIS»: a capitalised word straight after «left» is read as a person left behind (Mary, Sofia, Lyon the surname), so a city that is also a name lost its departure. When the word is a city the index holds (100,000+, or the Atlas's own place with books) and what follows «for» or «to» is a place too, it is the place left: «left from Lyon for ...». A person's name (Mary) is no such city and stays a person. */
  function USUAL_HAS(w) { return !!USUAL[S.fold(w)]; }
  function leftFor(text, ctx) {
    if (!ctx || !ctx.map) return text;
    var big = function (w) { return (ctx.map[S.fold(w)] || []).some(function (r) { return r.pop >= 5 || (r.v || 0) >= 50 || r.c > 0 || r.al; }); };
    var any = function (w) { return (ctx.map[S.fold(w)] || []).length > 0; };
    return String(text).replace(/\b(left|leaving|leave|leaves)\s+(\p{Lu}[\p{L}'\u2019-]+)(,\s*\p{Lu}[\p{L}'\u2019-]+(?:\s\p{Lu}[\p{L}'\u2019-]+)?)?\s+((?:for|to)\s+(\p{Lu}[\p{L}'\u2019-]+))/gu, function (m, v, w, region, rest, dest) { return (big(w) || USUAL_HAS(w) || (!any(w) && !(ctx.given && ctx.given[S.fold(w)]))) && any(dest) ? v + " from " + w + (region || "") + " " + rest : m; });
  }
  function nominative(text, ctx) { return leftFor(nominativeCase(text, ctx), ctx); }
  /* The same three-letter-or-longer place after an English preposition: a Croatian story is turned into English words BEFORE the place is read («došao iz Buzeta» > «came from Buzeta»), so the ending is mended once more on that English. */
  var SLAV_PREP_EN = /(^|[\s(,;])((?:from|in|to|at|near))\s+(\p{Lu}[\p{L}'\u2019-]{3,})(?![\p{L}])/gu;
  function nominativeCase(text, ctx, re) {
    if (!ctx || !ctx.map) return text;
    return String(text).replace(new RegExp((re || SLAV_PREP).source, "gu"), function (m, a, prep, w) {
      var f = S.fold(w), have = ctx.map[f];
            var exactRows = (have || []).filter(function (r) { return S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "").split(",")[0]) === f; });
      /* a place of exactly that name: leave it (Senj); a name the index only holds inside others (Dol pri Ljubljani for Ljubljani) is still a case ending.
         Unless the only places of exactly that name are tiny (no population, at most a few other names: a hamlet called Rijeke in Bosnia) and the name with its ending changed is a city (Rijeka, six digits): after u / iz / od a Slavic writer means the city. */
      var tiny = exactRows.length > 0 && exactRows.every(function (r) { return r.gaz && (!r.pop || r.pop <= 2) && (r.alt || 0) <= 1; });   /* a hamlet of a few households (Buzeta, size 2) is as small as one with no count */
      var cityBeside = tiny && stemsOf(f).some(function (c) { return (ctx.map[c] || []).some(function (r) { return (!r.gaz || r.pop >= 5) && S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "").split(",")[0]) === c; }); });
      if (exactRows.length && !cityBeside) return m;
      if (ctx.given && ctx.given[f]) return m;
      var cands = stemsOf(f);
      var pick = null, first = null;
      cands.forEach(function (c) { var rows = ctx.map[c]; if (!rows || !rows.length) return; if (!first) first = rows[0]; if (!pick) { var ex = rows.filter(function (r) { return S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "").split(",")[0]) === c; })[0]; if (ex) pick = ex; } });   /* a place of that very name beats one that only lists it among its other names */
      pick = pick || first;
      return pick ? a + prep + " " + String(pick.n).replace(/\s*\([^)]*\)/, "") : m;
    });
  }
  /* A WOMAN'S BIRTH NAME, WHEN THE STORY SAYS IT. David: «can you show the wives maiden names as their last name? currently hidden amongst the text.» Registers file her under it,
     so it is the surname her box shows and her spellings are looked up under, marked as the maiden name; a married name the story also gave is kept beside it. Read only
     from words that say so: «née X», «Barbara, born X» (a comma or bracket, and X not a place or a month), «her maiden name was X», «her name before marriage was X». */
  var MD_CAP = "\\p{Lu}[\\p{L}'\u2019-]+", MD_NAME = "((?:(?:van|von|de|del|della|di|da|dos|das|den|der|le|la)\\s+)*" + MD_CAP + ")(?![\\p{L}'\u2019-])", MD_MALE = /(?:father|grandpa|grandad|husband|son|brother|uncle|nephew)$/i, MD_FEMALE = /(?:mother|grandma|grandmother|wife|daughter|sister|aunt|niece)$/i;
  var MD_SAYS = "(?:[Mm]aiden\\s+(?:sur)?name|[Nn]ame\\s+before\\s+(?:her\\s+|the\\s+)?marr(?:iage|ying|ied)|[Bb]irth\\s+(?:sur)?name)\\s*(?:was|is|:)?\\s*";
  function markMaidens(out, text, ctx) {
    var people = (out && out.people) || [], t = String(text || ""), self = people.filter(function (x) { return x.role === "self"; })[0], selfRel = String((self && self.rel) || "");
    function sexOf(pe) {
      if (pe.sex) return pe.sex;
      var word = pe.role === "self" ? selfRel : pe.role === "spouse" ? "" : String(pe.label || pe.role || "");
      if (pe.role === "spouse") return MD_MALE.test(selfRel) ? "F" : MD_FEMALE.test(selfRel) ? "M" : /\bwife\b/i.test(String(pe.label || "")) || /\b[Hh]e\s+(?:later\s+)?married\b/.test(t) ? "F" : "";
      return MD_FEMALE.test(word) ? "F" : MD_MALE.test(word) ? "M" : "";
    }
    /* A place by `onlyWithin`'s rule, or a longer place name written out («born Pozzuolo del Friuli»). */
    function placeCalled(name, after) {
      var map = (ctx && ctx.map) || {}, f = S.fold(name);
      return writtenOut(map, name, after) || (!!(map[f] && map[f].length) && !onlyWithin(map[f], f));
    }
    function fine(name, born, after) {
      var f = S.fold(name); if (STOP[f] || MONTHS[f]) return false;
      return !born || !(COMMON[f] || (name !== name.toUpperCase() && placeCalled(name, after)));   /* «born Hobart» is where; «born LONČAR», written as a family name, is who */
    }
    function first(re, born) { var m = new RegExp(re, "u").exec(t); return m && fine(m[1], born, t.slice(m.index + m[0].length)) ? m[1] : ""; }
    people.forEach(function (pe) {
      var sex = sexOf(pe), given = String(pe.given || "").trim(); if (sex === "M" || !given) return;
      var g = "(?<![\\p{L}])" + given.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), mid = "(?:\\s+" + MD_CAP + "){0,2}", found = "";
      var told = (pe.events || []).map(function (e) { var m = e.type === "told" && /^Born (\p{Lu}[\p{L}'\u2019-]+)$/u.exec(e.text); return m ? m[1] : ""; }).filter(Boolean)[0];
      found = told || first(g + mid + "\\s*[,(]?\\s*[Nn][\u00e9e]e\\s+" + MD_NAME, false)
        || first(g + "(?:['\u2019]s)?" + mid + "\\s*[,(]?\\s*(?:(?:[Hh]er|with\\s+the)\\s+)?" + MD_SAYS + MD_NAME, false)
        || (sex === "F" ? first(g + mid + "\\s*[,(]\\s*born\\s+" + MD_NAME + "(?!\\s*\\d)", true) : "");
      /* «Her name before marriage was X», with only one woman in the story it can be about */
      if (!found && sex === "F" && people.filter(function (x) { return sexOf(x) === "F"; }).length === 1) found = first("\\b[Hh]er\\s+" + MD_SAYS + MD_NAME, false);
      if (!found) return;
      found = surnameCase(found);
      if (pe.surname && S.fold(pe.surname) !== S.fold(found)) pe.married = pe.surname;
      pe.maiden = found; pe.surname = found;
    });
    return out;
  }
  function toldDecades(out, text) {
    var self = ((out && out.people) || []).filter(function (x) { return x.role === "self"; })[0]; if (!self || out.lineage) return out;
    var main = mainSentences(text);
    [[BORN_DEC, "Born "], [WED_DEC, "Married "]].forEach(function (d) {
      var m = d[0].exec(main); if (!m || (self.events || []).some(function (e) { return e.type === "told" && e.text.indexOf(d[1]) === 0; })) return;
      (self.events || (self.events = [])).push({ type: "told", text: d[1] + (m[1] ? m[1].toLowerCase() + " " : "") + "in the " + (m[2] ? m[2].toLowerCase() + " " : "") + m[3] + "s" });
    });
    return out;
  }
  /* A WORD THE ATLAS HOLDS ONLY AS PART OF A LONGER PLACE NAME («Bianchi» in Monte dei Bianchi, «Brown» in Brown County) is not that place when a story writes it alone after
     «born»: «Anna Rossi, born Brown» is her birth name. David, 26 Nov 2026: «birth name». After a comma or bracket the word is also set aside for the whole reading, so no
     birthplace is made of it. A place called exactly that, another name of a place, a country, and the longer name written out («born Pozzuolo del Friuli») are the place. */
  function onlyWithin(rows, f) {
    function plain(s) { return S.fold(String(s || "").replace(/\s*\([^)]*\)/g, "").split(",")[0]); }
    return !!(rows && rows.length) && rows.every(function (r) { var n = plain(r.n); return !r.al && !r.exo && !r.country && n !== f && S.fold(String(r.q || "")) !== f; });
  }
  /* Whether the words after `name` carry on into a longer name the Atlas holds, small words between them included. */
  function writtenOut(map, name, after) {
    var more = (/^(?:[ \t]+(?:(?:de|del|della|dei|di|da|das|do|dos|van|von|den|der|le|la|les|sur|am|an|im|nad|pod|na|u|on|upon)(?![\p{L}'\u2019-])|\p{Lu}[\p{L}'\u2019-]*)){1,3}/u.exec(after) || [""])[0], s = name;
    return more.split(/\s+/).filter(Boolean).some(function (w) { s += " " + w; return !!map[S.fold(s)]; });
  }
  /* WHICH READER A FAMILY GOES TO. The older two read a story told about one parent (readFamily) or about the teller's own household (readMe). The whole-family
     reader (readTree) takes it over only when it finds more of the family: more people by name, or the same people with more said of them. A story the teller tells
     about themselves («I am ..., my wife ...») stays with readMe. A family with both parents in it is drawn as the teller's own, each side above its parent. */
  var SPEAKS_OF_SELF = /\b(?:i\s+(?:(?:then|also|now)\s+)?(?:am|was|have|had|has|got|married)|i['\u2019]m|my\s+name|my\s+(?:wife|husband|partner|sons?|daughters?|child|children|kids))\b/i;
  function named(f) { var o = Object.create(null); if (f) { Object.keys(f.people).forEach(function (k) { var pe = f.people[k]; if (pe.given) o[S.fold(pe.given)] = 1; }); (f.loose || []).forEach(function (g) { o[S.fold(g.name.split(" ")[0])] = 1; }); } return o; }
  function readSides(t, ctx, laws, mayMe) {
    t = statedNation(t);
    var one = readFamily(t, ctx), me = one || !mayMe ? null : readMe(t, ctx, laws), tree = SPEAKS_OF_SELF.test(t) ? null : readTree(t, ctx);
    if (tree && tree.order.some(function (k) { return k !== "S" && k.length > 1 && tree.people[k].name; })) {
      var have = named(me);
      if (!me || Object.keys(named(tree)).some(function (n) { return !have[n]; })) { return { fam: tree, me: null, tree: true }; }
    }
    return { fam: one, me: me, tree: false };
  }
  /* THE SAME FOR A STORY ABOUT ONE PERSON («my father was Marko Horvat. He was Croatian»), which no family reader takes: said of «he» or «she», of the word for who
     they are, or of their name. */
  function selfNation(out, t, ctx) {
    var self = out && (out.people || []).filter(function (x) { return x.role === "self" && !x.key; })[0]; if (!self || self.me) return out;
    var rel = String(out.rel || self.rel || "").toLowerCase(), man = /(?:father|dad|uncle|brother|husband|son|grandpa|grandad)$/.test(rel), woman = /(?:mother|mum|mom|aunt|sister|wife|daughter|grandma|nan)$/.test(rel);
    var who = ["my\\s+(?:late\\s+)?(?:(?:great[- ])*grand)?(?:" + (woman ? "mother|mum|mom|ma|aunt|aunty" : "father|dad|pa|uncle") + ")"];
    if (man || woman) who.push(man ? "he" : "she");
    if (self.given) who.push(trEsc(self.given));
    var name = self.name ? "(?:\\s*,?\\s+(?:(?:was|is|named|called)\\s+)?" + self.name.split(" ").map(trEsc).join("(?:\\s+") + new Array(self.name.split(" ").length).join(")?") + ")?" : "";
    var re = new RegExp("^\\W*(?:(?:and|but|also|so)\\s+)?(?:" + who.join("|") + ")(?![\\p{L}])" + name, "iu"), found = null;
    sentencesOf(statedNation(t)).forEach(function (sn) {
      var m = !found && re.exec(sn), nat = m && NAT_READ.exec(sn.slice(m[0].length)), cn = nat && DEMONYM[S.fold(nat[1])];
      if (cn) found = { word: cased(nat[1].toLowerCase()), country: cn };
    });
    if (!found) return out;
    /* it is where to look, never a stop on their journey: with no place told of them the box says «Croatian», otherwise it is a note beside the places */
    var ev = { nat: found, origin: null, born: null };
    if (!self.place && !(out.route || []).length) natOrigin(ev, ctx);
    if (ev.origin) self.place = ev.origin; else (self.events || (self.events = [])).unshift({ type: "told", text: found.word });
    return out;
  }
  function takesFamily(text, ctx) { return !!(ctx && ctx.map) && readSides(nominative(cleanInput(text), ctx), ctx, [], true).tree; }
  /* THE FAITH THE STORY NAMES, IF IT NAMES ONE: the ONE faith table (the plan reads the class it returns, never the words). Each confession keeps its own register books, apart
     from the Catholic parish's, and the 1907 marriage decree «Ne temere» is a Catholic one, so a told faith changes which books to look for and whether that chip is shown.
     Classes: orthodox | protestant (Lutheran, Evangelical, Reformed, Calvinist, Methodist, Baptist, Presbyterian, Quaker...) | jewish | muslim | anglican. It is read only where the
     story TELLS it: «Orthodox», a Serb family or Cyrillic is read as it always was (any mention); every other class needs the word in a telling frame («were Lutheran», «we are
     Jewish», «of the Jewish faith», «war evangelisch», «Erano ebrei»), so «worked for a Jewish tailor», «my uncle Calvin» and «near the Lutheran church» tell nothing. A Catholic told
     beside another faith, or a Greek Catholic (Uniate) family, returns no class: the chip then stays as a guess, as it was. Words in en, hr, it and de. */
  var ORTHODOX_RE = /(?<![\p{L}])(?:orthodox|pravoslav\p{L}*|ortodoss\p{L}*|serb(?:s|ian|ians)?|serbian[- ]orthodox)(?![\p{L}])/iu;
  var FAITH_WORDS = {
    protestant: "protestant\\p{L}*|lutheran\\p{L}*|luteran\\p{L}*|lutherisch\\p{L}*|evangelical|evangelic\\p{L}*|evangelisch\\p{L}*|evangelik\\p{L}*|calvinist\\p{L}*|kalvinist\\p{L}*|(?:dutch |swiss |hungarian |french |german )?reformed(?= (?:church|faith|congregation|protestant|christian|tradition))|reformiert\\p{L}*|reformiran\\p{L}*|riformat\\p{L}*|methodist\\p{L}*|metodist\\p{L}*|(?<!the )baptist\\p{L}*|battist\\p{L}*|presbyterian\\p{L}*|quakers?|mennonit\\p{L}*|huguenots?|valdes\\p{L}*",
    jewish: "jewish|jews?|j[uü]disch\\p{L}*|j[uü]din|juden|židov\\p{L}*|zidov\\p{L}*|ebre\\p{L}*|ebrai\\p{L}*|israelit\\p{L}*",
    muslim: "muslim\\p{L}*|moslem\\p{L}*|islam(?:ic|ski|ist\\p{L}*|ic\\p{L}*)?|islamisch\\p{L}*|musulman\\p{L}*",
    anglican: "anglican\\p{L}*|anglikan\\p{L}*|church of england|church of ireland|c\\.? ?of ?e|cofe|episcopal(?:ian)?"
  };
  var FAITH_LEAD = "follow|followed|follows|following|practise|practised|practice|practiced|was|were|are|is|am|be|been|being|became|become|becoming|as|raised|baptised|baptized|christened|converted to|belonged to|belong to|belong|members? of|of the|of|with|faith|religion|fede|religione|vjere|vjera|vjeri|glaubens|konfession|je|su|smo|sam|bila|bio|bili|bile|bilo|era|erano|siamo|sono|ero|fu|furono|war|waren|sind|ist|bin|wurde|wurden|und|i|e|and|or|ili|oder|o",
    FAITH_FILL = "a|an|the|also|all|both|mostly|mainly|devout|devoutly|practising|practicing|strict|strictly|observant|committed|deeply|very|born|their|our|his|her|my|german|hungarian|dutch|swiss|di|della|der|die|das|ein|eine|una|un|zu|po|u|i",
    FAITH_AFTER = "faith|religion|congregation|community|vjer\\p{L}*|religi\\p{L}*|zajednic\\p{L}*|fede|comunit\\p{L}*|glaube\\p{L}*|konfession|gemeinde",
    FAITH_FRAME = "(?<![\\p{L}])(?:" + FAITH_LEAD + ")[\\s,]+(?:(?:" + FAITH_FILL + ")[\\s,]+){0,3}";
  var FAITH_RE = {}, FAITH_CATH, FAITH_PLACE = /(?<![\p{L}])(?:married|wed|wedded|buried|worshipped|worshiped|prayed|attended|members? of|went to|going to)\s+(?:in |at |to )?(?:the |a |their |our |his |her )?(?:local |old |main |great )?(synagogue|mosque)(?![\p{L}])/iu;
  Object.keys(FAITH_WORDS).forEach(function (k) { FAITH_RE[k] = new RegExp("(?:" + FAITH_FRAME + "|(?<![\\p{L}])of the )(?:" + FAITH_WORDS[k] + ")(?![\\p{L}])|(?<![\\p{L}])(?:" + FAITH_WORDS[k] + ")\\s+(?:by )?(?:" + FAITH_AFTER + ")(?![\\p{L}])", "iu"); });
  FAITH_RE.anglican = new RegExp(FAITH_RE.anglican.source + "|(?<![\\p{L}])(?:church of england|church of ireland)(?![\\p{L}])", "iu");
  FAITH_CATH = new RegExp("(?:" + FAITH_FRAME + ")(?<!(?:greek|greco|grko|griechisch|uniate|unierte|old)[- ])(?:(?:roman |rimo)?catholic\\p{L}*|katol\\p{L}*|cattolic\\p{L}*|katholisch\\p{L}*)(?![\\p{L}])", "iu");
  function faithOf(text) {
    text = String(text == null ? "" : text);
    if (ORTHODOX_RE.test(text)) return "orthodox";
    var found = [], cath = FAITH_CATH.test(text);
    Object.keys(FAITH_RE).forEach(function (k) { var m = FAITH_RE[k].exec(text); if (m) found.push({ k: k, at: m.index }); });
    if (FAITH_PLACE.test(text)) { var sm = FAITH_PLACE.exec(text); found.push({ k: /synagogue/i.test(sm[1]) ? "jewish" : "muslim", at: sm.index }); }
    if (!found.length || cath) return "";
    found.sort(function (a, b) { return a.at - b.at; });
    return found[0].k;
  }
  function parseStory(text, ctx, attached) {
    var raw = text, out; try { out = parseStory0(text, ctx, attached); } finally { dropRegionRows(ctx); }
    if (out && typeof out === "object") { var fa = faithOf(raw); if (fa) out.faith = fa; }
    return out;
  }
  /* «Uncle Joe left Sligo in 1925», «Aunt Mary was born in Cork»: a family title and a capitalised name that open a sentence are the teller's own relative, as if «my» stood before them */
  function titleKin(text) {
    return String(text).replace(/(^|[.!?]\s+|\n\s*)(Uncle|Aunt|Auntie|Aunty|Grandma|Grandpa|Grandad|Granddad|Grandmother|Grandfather|Great-uncle|Great-aunt)\s+(\p{Lu}[\p{L}'\u2019-]+)(?=\s+(?:was|had|left|came|moved|lived|died|married|emigrated|went|sailed|settled|born|arrived|worked|ran|joined|served|got|did|met|and|who|,))/gu, function (m, lead, kin, name) { return lead + "My " + kin.toLowerCase() + " " + name; });
  }
  /* «My grandfather Jozsef was born in Szeged. His father was born in Subotica.»: an unnamed «his / her father» (or mother) that opens a sentence, or follows «and» in one, is the teller's relative one generation further back,
     as if «my great-grandfather» had been written. Only after a sentence about «my <kin>», the pronoun agreeing with that kin's sex, and only before a verb (a named «His father Karoly» is read elsewhere). */
  var PARENT_VERB = "was born (?:in|at|near)|was from|is from|came (?:from|to)|came out (?:from|to)|lived (?:in|at|near)|worked (?:in|at|on|as)|died (?:in|at)|moved (?:to|from)|emigrated|migrated|immigrated|settled (?:in|at)|left|arrived|sailed|hailed from|grew up in|farmed";
  function theirParent(text) {
    var KIN = /^(?:my|our)\s+(?:late\s+)?((?:great[- ])*)(grandfather|grandmother|father|mother|dad|mum|mom)\b/i, MALE = /^(?:grandfather|father|dad)$/, last = null;
    var verbRe = new RegExp("^(?:" + PARENT_VERB + ")\\b", "i");
    function gen(prefix, kind) { var up = kind === "grandfather" || kind === "grandmother" ? (prefix || "") + "great-" : ""; return up + (/^(?:grandfather|grandmother)$/.test(kind) ? kind : (MALE.test(kind) ? "grandfather" : "grandmother")); }
    var parts = String(text).split(/(?<=[.!?])(\s+)/), out = [];
    for (var i = 0; i < parts.length; i += 2) {
      var sent = parts[i], sep = parts[i + 1] || "";
      var k = KIN.exec(sent); if (k) last = { prefix: (k[1] || "").toLowerCase().replace(/ /g, "-"), kind: k[2].toLowerCase(), male: MALE.test(k[2].toLowerCase()) };
      else if (last && /^(?:his|her)\s/i.test(sent) === false && !/\b(?:and|but)\s+(?:his|her)\s+(?:father|mother|dad|mum|mom)\s/i.test(sent)) { if (/^[A-Z]/.test(sent) && !/^(?:he|she|they|his|her|their)\b/i.test(sent)) last = null; }
      if (last) {
        var re = /(^|[,;]?\s+and\s+|[,;]\s+|^)(his|her)\s+(father|mother|dad|mum|mom)\s+(?=(\p{L}+))/giu;
        sent = sent.replace(re, function (m, lead, pro, par, nxt, off, all) {
          if ((pro.toLowerCase() === "his") !== last.male) return m;
          if (!verbRe.test(all.slice(off + m.length))) return m;
          var parent = gen(last.prefix, last.kind), plus = last.prefix ? last.prefix : "";
          var great = /^(?:grandfather|grandmother)$/.test(last.kind) ? (last.prefix ? last.prefix + "great-" : "great-") : (last.prefix ? last.prefix : "");
          var word = /^(?:father|dad)$/i.test(par) ? "father" : "mother";
          var kind = /^(?:grandfather|grandmother)$/.test(last.kind) ? great + "grand" + word : "grand" + word;
          var cut = /\band\s+$/i.test(lead) || /[,;]/.test(lead) ? ". " : lead;
          return cut + "My " + kind + " ";
        });
      }
      out.push(sent, sep);
    }
    return out.join("");
  }
  function parseStory0(text, ctx, attached) {
    text = String(text).replace(/\b(St|Ste|Mt|Ft)\.(?=\s+\p{Lu})/gu, "$1 ");   /* «St. Paul, Minnesota»: the period of an abbreviation is a space, so the town is found as «St Paul» and a state or country after it still pairs with it (same length: every position in the story stays where it was) */
    var heard = nominative(cleanInput(titleKin(theirParent(text))), ctx);
    text = glossForeign(heard);
    if (text !== heard && /\b(?:moj[aeu]?|rođen[aoi]?|rodjen[aoi]?|došao|došla|došli|dosao|dosla|dosli|živio|živjela|zivio|zivjela)\b/i.test(heard)) text = nominativeCase(text, ctx, SLAV_PREP_EN);   /* only a story that was Croatian: an English «in Marina», or a German or Italian story, is left alone */
    var sheet = readSheet(text, ctx), looked = searchedOf(sheet ? sheet.text : text);
    text = sheet ? sheet.narrative : looked.text;
    var map = ctx && ctx.map, held = [], re = new RegExp("[,(]\\s*born\\s+" + MD_NAME + "(?!\\s*\\d|\\s+\\p{Lu})", "gu"), m;
    while (map && (m = re.exec(text))) { var f = S.fold(m[1]); if (onlyWithin(map[f], f) && !writtenOut(map, m[1], text.slice(m.index + m[0].length))) { held.push([f, map[f]]); delete map[f]; } }
    try {
      var out = selfNation(markMaidens(toldDecades(readStory(text, ctx, attached), text), text, ctx), text, ctx);
      if (sheet) out = applySheet(out, sheet, ctx);
      if (out && looked.list.length) out.searched = looked.list;
      return out;
    }
    finally { held.forEach(function (h) { map[h[0]] = h[1]; }); }
  }
  function readStory(text, ctx, attached) {
    var lin = ancestorTold(text) ? splitLineage(text) : null;
    if (lin) { var lo = parseStory1(lin.subject, ctx, attached); if (lo) { applyLineage(lo, readLineage(lin.rest, ctx), lin, ctx); lo.life = readLife(lin.subject + " " + lin.rest.join(" "), ctx, lo); } return lo; }
    var out = parseStory1(text, ctx, attached), g = out && out.givenWord;
    if (g && /['\u2019]s\s+(?:father|dad|mother|mum|mom)\b/i.test(text)) {
      var have = {}; (out.people || []).forEach(function (p) { have[p.role] = 1; });
      var changed = false, re = /(\p{Lu}[\p{L}-]+?)(?:'s|\u2019s)\s+(father|dad|mother|mum|mom)\b/gu;
      var t2 = String(text).replace(re, function (m, nm, kin) {
        var role = /^(?:mother|mum|mom)$/i.test(kin) ? "mother" : "father";
        if (S.fold(nm) !== S.fold(g) || have[role]) return m;
        changed = true; return "his " + kin;
      });
      if (changed) return parseStory1(t2, ctx, attached);
    }
    return out;
  }
  /* THE ANCESTOR'S LINE, TOLD IN PIECES. «My great grandfather is Josip and his wife, my great grandmother, is Barbara ... They had 5 children and one of them is my grandma born 1944.
     I think one of their sons, Stjepan, moved away to Austria while my grandma went to Austria too, then Bosnia ... Their 5 kids are Katica, Zora, Anica, Stjepan and one unknown
     brother.» One reading of it all put the grandmother's year and every place on the great-grandfather. So the story is cut in two before it is read: the sentences about the
     ancestors themselves (read as the one-person story), and the sentences about their children and the grandmother (read here, a person at a time). Nothing is guessed: which child
     is the grandmother is not said, so she is a line of her own beside the five. */
  var LN_KID = /\b(?:kids?|children|sons?|daughters?|brothers?|sisters?|grand(?:ma|mother|pa|father|dad|mum|mom)|gran|granny|nan|nana|nonna|nonno)\b/i, LN_GREAT = /\bmy\s+(?:great|step)[- ]?(?:great[- ]?)*grand/i;
  var LN_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  function splitLineage(text) {
    var subj = [], rest = [];
    String(text || "").split(/(?<=[.!?])\s+|\n+/).forEach(function (sn) {
      if (!sn.trim()) return;
      if (LN_KID.test(sn) && !LN_GREAT.test(sn)) rest.push(sn);
      else if (/^\s*(?:(?:and|so|but)\s+)?(?:i|i['’]m|i['’]ve|if|please|thanks?|thank)\b/i.test(sn)) return;   /* the teller about themselves: nothing about the family */
      else subj.push(sn);
    });
    return { subject: subj.join(" "), rest: rest };
  }
  function lnNum(w) { return /^\d/.test(w) ? Number(w) : LN_NUM[String(w).toLowerCase()] || null; }
  function lnSex(w) { w = String(w || "").toLowerCase(); return /^(?:daughters?|sisters?|girls?)$/.test(w) ? "F" : /^(?:sons?|brothers?|boys?)$/.test(w) ? "M" : ""; }
  function readLineage(sents, ctx) {
    var kids = [], listed = [], count = null, stayed = null, grandma = null;
    function okGiven(w) { var f = S.fold(w); return /^\p{Lu}[\p{L}'’-]+$/u.test(w) && w.length > 1 && !STOP[f] && !COMMON[f] && !MONTHS[f] && !KINW.test(f) && !NOT_NAME.test(w); }
    function kid(name, sex) {
      var f = S.fold(name || ""), k = f ? kids.filter(function (x) { return S.fold(x.name) === f; })[0] : null;
      if (!k) { k = { name: name || "", sex: sex || "", notes: [], ev: null }; kids.push(k); } else if (sex && !k.sex) k.sex = sex;
      return k;
    }
    function names(list, sex, note) { String(list || "").split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*/i).forEach(function (pc) { pc = pc.trim(); if (okGiven(pc)) { var k = kid(pc, sex); if (note && k.notes.indexOf(note) < 0) k.notes.push(note); } }); }
    sents.forEach(function (sn) {
      var m;
      if ((m = /\b(?:had|have|has)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:kids?|children)\b/i.exec(sn))) count = count || lnNum(m[1]);
      /* «Their 5 kids are Katica, Zora, Anica, Stjepan, and one unknown brother» */
      if ((m = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:kids?|children)\s+(?:are|were|named|called)\s*:?\s*([^.;!?]+)/i.exec(sn))) {
        count = count || lnNum(m[1]);
        m[2].split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*/i).forEach(function (pc) {
          pc = pc.trim().replace(/^and\s+/i, ""); var un = /^(?:one|a|an)\s+(?:(?:unknown|unnamed|other|more)\s+)?(brother|sister|son|daughter|child)\b/i.exec(pc);
          if (un) { var uk = { name: "", sex: lnSex(un[1]), notes: [], ev: null }; kids.push(uk); listed.push(uk); } else if (okGiven(pc)) listed.push(kid(pc, ""));
        });
      }
      /* «a picture of Barbara with two of her daughters beside her, Katica and Anica» */
      if ((m = /\b(?:picture|photo|photograph)\s+of\s+(\p{Lu}[\p{L}'’-]+)\s+with\s+(?:\w+\s+of\s+)?(?:her|his|their)\s+(daughters|sons|children)\b[^,.]*,\s*([^.]*?)(?:\s+(?:if|that|so)\b[^.]*)?[.!?]*\s*$/iu.exec(sn))) names(m[3], lnSex(m[2]), "In the photo with " + m[1]);
      /* «one of their sons, Stjepan, moved away to Austria» */
      if ((m = /\b(?:one|two)\s+of\s+(?:their|her|his)\s+(sons|daughters),\s*(\p{Lu}[\p{L}'’-]+)\s*,/iu.exec(sn)) && okGiven(m[2])) kid(m[2], lnSex(m[1]));
      /* «one of them is my grandma born 1944» */
      if ((m = /\b(?:grandma|grandmother|nan|nana|nonna|granny|gran)\b[^.]*?\bborn\s+(?:in\s+)?(\d{4})\b/i.exec(sn)) || (m = /\bborn\s+(?:in\s+)?(\d{4})\b[^.]*?\bmy\s+(?:grandma|grandmother|nan|nana|nonna|granny|gran)\b/i.exec(sn))) { grandma = grandma || { born: Number(m[1]), ev: null }; }
      else if (/\bmy\s+(?:grandma|grandmother|nan|nana|nonna|granny|gran)\b/i.test(sn)) grandma = grandma || { born: null, ev: null };
      /* the 3 who stayed */
      if ((m = /\b(?:the\s+)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:kids?|children|of them)\s+(?:stayed|remained|still\s+live[sd]?|live[sd]?)\s+(?:in|at)\b/i.exec(sn))) {
        var se = readEvents(sn.slice(m.index), ctx), pl = se.origin || (se.moves[0] && se.moves[0].place);
        if (pl) stayed = { n: lnNum(m[1]), place: pl };
      }
      /* who went where: one clause per person («Stjepan moved away to Austria while my grandma went to Austria too, then Bosnia ...») */
      if (/\b(?:moved|went|left|settled|settling|emigrated|migrated|came|travelled|traveled|relocated)\b/i.test(sn)) sn.split(/\s+(?:while|whereas|but)\s+|;\s*/i).forEach(function (cl) {
        if (!/\b(?:moved|went|left|settled|settling|emigrated|migrated|came|travelled|traveled|relocated)\b/i.test(cl)) return;
        var ev = null, who = null;
        if (/\bmy\s+(?:grandma|grandmother|nan|nana|nonna|granny|gran)\b/i.test(cl)) { grandma = grandma || { born: null, ev: null }; who = grandma; }
        else kids.forEach(function (k) { if (!who && k.name && new RegExp("\\b" + k.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(cl)) who = k; });
        if (!who) { var nm = /\bone\s+of\s+(?:their|her|his)\s+(?:sons|daughters),\s*(\p{Lu}[\p{L}'’-]+)\s*,/iu.exec(cl); if (nm && okGiven(nm[1])) who = kid(nm[1], ""); }
        if (!who) return;
        ev = readEvents(cl.replace(/^[^]*?\b(?:moved|went|left|settled|settling|emigrated|migrated|came|travelled|traveled|relocated)\b/i, "moved"), ctx);
        who.ev = ev;
      });
    });
    if (listed.length) kids = listed.concat(kids.filter(function (k) { return listed.indexOf(k) < 0; }));   /* the order the list gives them */
    return { kids: kids, count: count, stayed: stayed, grandma: grandma };
  }
  /* Fold the line into the one-person reading: the wife, the children, the grandmother, and what was told of the couple in decades. */
  function applyLineage(out, L, lin, ctx) {
    var people = out.people || (out.people = []), kin = out.kin || (out.kin = []), self = people.filter(function (x) { return x.role === "self"; })[0], T = lin.subject;
    function stop(pl, role) { return { row: pl.row, alts: pl.alts, word: pl.word, role: role || "move", year: null, approx: false }; }
    var male = /father$/.test(out.rel || ""), told = function (pe, text) { (pe.events || (pe.events = [])).push({ type: "told", text: text }); };
    /* the wife: «his wife, my great grandmother is Barbara, born LONČAR» */
    var sp = people.filter(function (x) { return x.role === "spouse"; })[0], gre = /\bmy\s+(?:great|step)[- ]?(?:great[- ]?)*grand(mother|father)\s+(?:name\s+)?(?:is|was|named|called)\s+(\p{Lu}[\p{L}'’-]+)(?:\s*,?\s*(?:born|n[eé]e)\s+(\p{Lu}[\p{L}'’-]+))?/giu, gm, mate = null;
    while ((gm = gre.exec(T))) if ((gm[1].toLowerCase() === "mother") === male) { mate = gm; break; }
    if (!sp && mate) { sp = { role: "spouse", key: "S", name: cased(mate[2]), given: cased(mate[2]), surname: mate[3] ? cased(mate[3]) : "", place: self && self.place && self.place.role === "lived" ? self.place : null, events: [] }; people.push(sp); }
    else if (sp && mate && mate[3] && !sp.surname) { sp.surname = cased(mate[3]); }
    if (sp && mate && mate[3]) told(sp, "Born " + cased(mate[3]));
    /* «They're born likely 1900s and Married late 1920s»: decades, kept as told */
    var bm = /\bborn\s+(?:(likely|probably|about|around|maybe|perhaps)\s+)?(?:in\s+)?(?:the\s+)?(\d{3}0)s\b/i.exec(T), mm = /\bmarried\s+(?:(early|mid|late)\s+)?(?:in\s+)?(?:the\s+)?(\d{3}0)s\b/i.exec(T);
    [self, sp].forEach(function (pe) {
      if (!pe) return;
      if (bm) told(pe, "Born " + (bm[1] ? bm[1].toLowerCase() + " " : "") + "in the " + bm[2] + "s");
      if (mm) told(pe, "Married " + (mm[1] ? mm[1].toLowerCase() + " " : "in the ") + mm[2] + "s");
    });
    if (mm && out.left != null && Number(mm[2]) === out.left) out.left = null;   /* «married late 1920s» is not a year they left */
    if (bm && out.born != null && String(out.born).slice(0, 3) === bm[2].slice(0, 3)) out.born = null;
    /* the children, each with what was told of them */
    L.kids.forEach(function (k, i) {
      var key = "K" + (i + 1), pe = { role: "child", ofSubject: true, key: key, name: k.name, given: k.name, surname: "", unnamed: !k.name, sex: k.sex, label: k.sex === "F" ? "daughter" : k.sex === "M" ? "son" : "child", place: null, events: [] };
      if (!k.name) pe.nameNote = (k.sex === "M" ? "A son" : k.sex === "F" ? "A daughter" : "A child") + ", not named";
      k.notes.forEach(function (n) { told(pe, n); });
      people.push(pe);
      if (k.ev) { var st = []; if (k.ev.origin) st.push(stop(k.ev.origin, "origin")); (k.ev.moves || []).forEach(function (mv) { st.push(stop(mv.place, "move")); }); if (st.length) kin.push({ key: key, name: "", label: (k.sex === "M" ? "son " : k.sex === "F" ? "daughter " : "child ") + (k.name || "(not named)"), stops: st }); }
    });
    /* the grandmother: one of the children, which one is not said */
    if (L.grandma) {
      var g = { role: "line", key: "GM", ofSubject: true, name: "", given: "", surname: "", unnamed: true, nameNote: L.count ? "One of the " + L.count + " children, not said which" : "One of the children, not said which", label: "your grandmother", place: null, events: [] };
      if (L.grandma.born != null) g.events.push({ type: "born", year: L.grandma.born, place: null });
      people.push(g);
      if (L.grandma.ev) { var gs = []; if (L.grandma.ev.origin) gs.push(stop(L.grandma.ev.origin, "origin")); (L.grandma.ev.moves || []).forEach(function (mv) { gs.push(stop(mv.place, "move")); }); if (gs.length) kin.push({ key: "GM", name: "", label: "your grandmother", stops: gs }); }
    }
    if (L.stayed && L.stayed.place) kin.push({ key: "KS", name: "", label: (L.stayed.n ? L.stayed.n + " of the children" : "Some of the children") + " stayed", stops: [stop(L.stayed.place, "lived")] });
    out.lineage = { children: L.count, grandmother: !!L.grandma };
    return out;
  }
  /* A STORY ABOUT A NAMED ANCESTOR ("my great grandfather is Josip Perković and his wife, my great grandmother, is Barbara"): readMe draws the teller's own
     parents, grandparents and children and cannot draw a great-grandparent, so "They married in the 1930s" in such a story became the TELLER's parents' wedding.
     The ancestor is the subject, as in the one-person story. */
  function ancestorTold(t) { return /\bmy\s+(?:great|step)[- ]?(?:great[- ]?)*grand(?:father|mother|parent|pa|ma)\s+(?:name\s+)?(?:is|was|named|called)\s+\p{Lu}/u.test(String(t || "")); }
  /* WHAT ONE SENTENCE OFTEN SAYS ALL AT ONCE: «our maternal grandmother, Katica, was born on 17 July 1928 in X, to A and B, née C», «daughter of A and B, born C», «her 2
     sisters», «A was alive in the photo taken around 1983». Read only for the person the story is about (the first sentence, or one that begins «she / he» or with that
     person's first name), and only where the words say it: a lower-case «to a farmer», a move («went to Perth and Sydney») or another relative's birth is left alone.
     The parents' words are taken out of the text before places and the person's own name are looked for, so a surname that is also a village is never a stop. */
  var TK_MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\\.?";
  var TK_DATE = "(\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+" + TK_MONTH + ",?\\s+\\d{4}|" + TK_MONTH + "\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}\\.\\s?\\d{1,2}\\.\\s?\\d{4})";
  var TK_NAME = "\\p{Lu}[\\p{L}'’-]+(?:[ \\t]+(?:(?:van|von|de|del|della|di|da|dos|das|den|der|le|la)[ \\t]+)*\\p{Lu}[\\p{L}'’-]+){0,2}";
  var TK_NEE = "(?:\\s*[,(]?\\s*(?:[Nn][ée]e|[Bb]orn)\\s+(?!(?:" + TK_MONTH + ")(?![\\p{L}]))((?:(?:van|von|de|del|della|di|da|dos|das|den|der|le|la)\\s+)*\\p{Lu}[\\p{L}'’-]+)\\s*\\)?)?";
  var TK_PAIR = "(" + TK_NAME + ")" + TK_NEE + "\\s*,?\\s+(?:and|&)\\s+(?:(?:his|her)\\s+wife\\s+)?(" + TK_NAME + ")" + TK_NEE;
  /* WHICH SIDE: «our maternal grandmother», «my gran on my mum's side», «my mother's mum, Rosa, …». Read from the words as typed, before any rewrite. The last two are
     put as «my grandmother», so the name that follows is hers and «mum» is not taken for a mother the story tells of. */
  function toldSide(t) {
    var out = { text: t, side: "" }, line = function (w) { return /^m/i.test(w) ? "mother" : "father"; };
    var sd = /\b(?:my|our)\s+(maternal|paternal)\s+(?:(?:great[- ])*grand(?:mother|father|ma|pa)|gran\b|nana?\b)/i.exec(t);
    var sd2 = /\b(?:my|our)\s+(?:(?:great[- ])*grand(?:mother|father|ma|pa)|gran\b|nana?\b)[^.!?;]{0,40}?\bon\s+(?:my|our)\s+(mother|mum|mom|father|dad)['\u2019]s\s+side\b/i.exec(t);
    if (sd) out.side = line(sd[1]);
    else if (sd2) { out.side = line(sd2[1]); out.text = out.text.replace(/\s*,?\s*\bon\s+(?:my|our)\s+(?:mother|mum|mom|father|dad)['\u2019]s\s+side\b/i, ""); }
    out.text = out.text.replace(/^(\s*(?:[Mm]y|[Oo]ur))\s+(mother|mum|mom|father|dad)['\u2019]s\s+(mother|mum|mom|ma|father|dad|pa)(?=\s*,\s*\p{Lu})/u, function (m, my, of, g) { out.side = line(of); return my + " grand" + (/^(?:father|dad|pa)$/i.test(g) ? "father" : "mother"); });
    return out;
  }
  /* «MY FATHER CEDRIC AND HIS BROTHER LORCAN CAME TO WINNIPEG IN 1951»: said of both, so it is said of each. The brother gets a sentence of his own (the side readers give him his journey), the father keeps his. */
  var PAIR_RE = new RegExp("(^|[.!?\\n]\\s*)((?:(?:and|but|so|then)\\s+)?(?:[Mm]y|[Oo]ur)\\s+(?:late\\s+)?(?:dad|father|mum|mom|mother|grandfather|grandmother|uncle|aunt|brother|sister)(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?)\\s+and\\s+(his|her)\\s+(?:(?:older|elder|younger|little|big|twin)\\s+)?(brother|sister)(?:\\s+(\\p{Lu}[\\p{L}'\u2019-]+))?\\s+((?:stayed|remained|settled|went|moved|left|emigrated|migrated|sailed|came|travelled|traveled|returned|relocated|fled|escaped)(?![\\p{L}])[^.!?\\n]*)", "gu");
  function pairShare(t) {
    return String(t || "").replace(PAIR_RE, function (m, start, who, pro, kin, nm, vp) { vp = vp.replace(/\s+$/, ""); return start + who + " " + vp + ". " + cased(pro.toLowerCase()) + " " + kin + (nm ? " " + nm : "") + " " + vp; });
  }
  function toldKin(t, ctx) {
    var out = { text: t, parents: [], born: "" };
    var sents = String(t).match(/(?:[^.!?\n]|\.(?=\s?\d))+[.!?\n]*/g) || [], first = "", firstName = "";
    var fm = /(\p{Lu}[\p{L}'’-]+)(?:\s+\p{Lu}[\p{L}'’-]+){0,2}\s*,?\s+(?:was\s+born|born\b)/u.exec(sents[0] || ""); if (fm) firstName = fm[1];
    if (!firstName) { var fm2 = /\b(?:grandmother|grandfather|mother|father|aunt|uncle|sister|brother)\s*,?\s+(\p{Lu}[\p{L}'’-]+)/u.exec(sents[0] || ""); if (fm2) firstName = fm2[1]; }
    function ofSubject(sn, i) {
      var h = sn.replace(/^\s*(?:(?:and|but|so)\s+)?/i, "");
      if (/^(?:She|He)\b/.test(h) && /^(?:She|He)(?:\s+(?:was|had\s+been))?\s+(?:born\b|(?:the\s+)?(?:\p{L}+\s+)?(?:daughter|son|child)\s+of\b)/u.test(h)) return true;
      if (i === 1 && /^(?:Her|His)\s+parents\s+(?:were|are)\b/.test(h)) return true;
      if (firstName && h.indexOf(firstName) === 0) return !/^[^,]*['’]s\s+(?:mother|father|brother|sister|son|daughter|wife|husband)\b/.test(h);
      return i === 0;
    }
    function okName(nm) {
      var ws = nm.split(/\s+/), f = S.fold(ws[0]);
      if (STOP[f] || MONTHS[f] || COMMON[f] || KINW.test(f) || /^(?:the|a|an|his|her|their|my|our)$/.test(f)) return false;
      if (ws.length === 1 && ctx.map && ctx.map[f] && !(ctx.given && ctx.given[f])) return false;
      return true;
    }
    function sexOfName(nm) { var r = ctx.given && ctx.given[S.fold(nm.split(/\s+/)[0])]; var x = r && String(r.sex || "").toLowerCase(); return x === "m" ? "M" : x === "f" ? "F" : ""; }
    var cut = [];
    sents.forEach(function (sn, i) {
      if (!ofSubject(sn, i)) return;
      var at = t.indexOf(sn);
      if (!out.born) {
        var d = new RegExp("\\bborn\\b(?:(?!\\b(?:married|died|moved|to)\\b)[^;!?]){0,60}?(?<![\\p{L}\\d])" + TK_DATE, "u").exec(sn);
        if (d) out.born = d[1].replace(/\s+/g, " ");
      }
      if (out.parents.length) return;
      var m = new RegExp("\\bborn\\b((?:(?!\\b(?:daughter|son|child)\\s+of\\b)[^;!?]){0,110}?)(\\s+to\\s+)" + TK_PAIR, "u").exec(sn);
      if (m && /\b(?:moved|move|went|emigrated|migrated|travelled|traveled|sailed|came|left|returned|married|died|daughter|son)\b/.test(m[1])) m = null;
      var lead = m ? m.index + m[0].indexOf(m[2], 4 + m[1].length) : 0, g = 3;
      if (!m) {
        m = new RegExp("\\b(?:(?:[Dd]aughter|[Ss]on|[Cc]hild)\\s+of|(?:[Hh]er|[Hh]is)\\s+parents\\s+(?:were|are))\\s+" + TK_PAIR, "u").exec(sn);
        if (!m) return;
        if (/\b(?:had|has|have)\s+(?:a|an|one)\b/.test(sn.slice(0, m.index))) return;
        lead = m.index; g = 1;
      }
      var a = { name: m[g], nee: m[g + 1] || "" }, b = { name: m[g + 2], nee: m[g + 3] || "" };
      if (!okName(a.name) || !okName(b.name)) return;
      [a, b].forEach(function (x) { var ws = x.name.split(/\s+/); x.given = cased(ws[0]); x.surname = ws.length > 1 ? surnameCase(ws.slice(1).join(" ")) : ""; x.sex = x.nee ? "F" : sexOfName(x.name); });
      var joint = m[0].match(/(?:and|&)\s+(his|her)\s+wife\s/); if (joint) { a.sex = "M"; b.sex = "F"; }
      if (a.sex && !b.sex) b.sex = a.sex === "F" ? "M" : "F"; else if (b.sex && !a.sex) a.sex = b.sex === "F" ? "M" : "F";
      if (a.sex && a.sex === b.sex) a.sex = b.sex = "";
      var shared = !a.surname && b.surname && !b.nee ? b.surname : "";
      [a, b].forEach(function (x) {
        var role = x.sex === "M" ? "father" : x.sex === "F" ? "mother" : "parent", sur = x.surname || (x === a ? shared : "");
        out.parents.push({ role: role, given: x.given, surname: sur, name: x.given + (sur ? " " + sur : ""), nee: x.nee, presumed: false });
      });
      cut.push([at + lead, at + m.index + m[0].length]);
    });
    cut.sort(function (x, y) { return y[0] - x[0]; }).forEach(function (c) { out.text = out.text.slice(0, c[0]) + " " + out.text.slice(c[1]); });
    return out;
  }
  /* «surrounded by her 2 sisters»: the sisters of the person the story is about, counted and not named. Only where «her» or «his» can be no one else: the pronoun fits
     the person, and no other woman (or man) is named or told of earlier in the same sentence. */
  function countedSiblings(out, t) {
    var self = (out.people || []).filter(function (x) { return x.role === "self"; })[0]; if (!self || self.me) return;
    var rel = String(self.rel || ""), female = /(?:mother|aunt|sister|wife|mum|mom|nonna|gran|nana)$/.test(rel), male = /(?:father|uncle|brother|husband|dad|nonno)$/.test(rel);
    if (!female && !male) return;
    var pro = female ? "[Hh]er" : "[Hh]is", re = new RegExp("\\b" + pro + "\\s+(two|three|four|five|six|seven|eight|nine|ten|[2-9]|1\\d)\\s+(?:(?:older|elder|younger|little|big|half|step)[ -])?(sister|brother)s\\b(?!\\s*(?:[,:(]\\s*|(?:named|called|were|are)\\s+)?\\p{Lu})", "gu"), m;
    while ((m = re.exec(t))) {
      var from = Math.max(t.lastIndexOf(".", m.index), t.lastIndexOf("!", m.index), t.lastIndexOf("?", m.index), t.lastIndexOf("\n", m.index)) + 1, head = t.slice(from, m.index);
      var others = (out.people || []).filter(function (x) { return x !== self && x.given && x.role === (female ? "mother" : "father"); });
      if (others.some(function (x) { return head.lastIndexOf(x.given) > (self.given ? head.lastIndexOf(self.given) : -1); })) continue;
      if (new RegExp("\\b(?:" + (female ? "mother|aunt|daughter|wife|mum|mom" : "father|uncle|son|husband|dad") + ")\\b", "i").test(head.replace(new RegExp("\\b(?:great[- ])*grand(?:mother|father)\\b", "gi"), " "))) continue;
      var n = KID_NUMV[m[1].toLowerCase()] || +m[1], kind = m[2], have = (out.siblings || []).filter(function (x) { return x.rel === kind; }).length;
      for (var k = have; k < n && (out.siblings || (out.siblings = [])).length < 14; k++) out.siblings.push({ rel: kind, name: "", label: (female ? "her " : "his ") + kind });
    }
    /* «MY DAD HAD THREE BROTHERS.»: counted and not named, so the plan can say who is missing, the same as «my grandparents had six children». Only the relation words, said of the person the story is
       about by name or by the word for them («my dad», «my grandfather Aldric» / «my grandfather was Aldric,»), never «three brothers\u2019 worth of luggage», «brothers-in-law» or «Sisters of Mercy». */
    var cls = function (w) { w = String(w || "").toLowerCase().replace(/^(?:great[- ]+)+/, ""); return /^(?:dad|father)$/.test(w) ? "father" : /^(?:mum|mom|mother)$/.test(w) ? "mother" : /^(?:grandfather|grandad|grandpa|granddad|nonno)$/.test(w) ? "grandfather" : /^(?:grandmother|grandma|gran|granny|nan|nana|nonna)$/.test(w) ? "grandmother" : w; };
    var hre = new RegExp("(?:^|[.!?\\n]\\s*)(?:(?:and|but|so|also|then)\\s+)?(?:[Mm]y|[Oo]ur)\\s+(?:late\\s+)?((?:great[- ]+)*(?:grandfather|grandmother|grandad|grandpa|granddad|grandma|granny|gran|nana?|nonn[ao]|father|mother|dad|mum|mom|uncle|aunt|aunty|auntie))(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?|\\s+(?:was|is)\\s+\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?\\s*)?\\s*,?\\s+(?:also\\s+)?(?:had|has)\\s+(two|three|four|five|six|seven|eight|nine|ten|[2-9]|1\\d)\\s+(?:(?:older|elder|younger|little|big)\\s+)?(brother|sister)s(?![\\p{L}'\u2019-])(?!\\s+of\\s+\\p{Lu})(?!\\s*(?:[,:(]\\s*|(?:named|called|were|are)\\s+)?\\p{Lu})(?:\\s*(?:,|\\band)\\s+(two|three|four|five|six|seven|eight|nine|ten|[2-9]|1\\d)\\s+(?:(?:older|elder|younger|little|big)\\s+)?(brother|sister)s(?![\\p{L}'\u2019-])(?!\\s+of\\s+\\p{Lu}))?", "gu"), hm;
    var selfCls = cls(String(self.rel || "")), hf = /(?:mother|aunt|sister|wife|mum|mom|nonna|gran|nana)$/.test(String(self.rel || "")), lead2 = hf ? "her " : "his ";
    function addCounted(pairs) {
      pairs.forEach(function (pr) {
        if (!pr[0]) return;
        var n2 = KID_NUMV[pr[0].toLowerCase()] || +pr[0], kind2 = pr[1], have2 = (out.siblings || []).filter(function (x) { return x.rel === kind2; }).length;
        for (var k2 = have2; k2 < n2 && (out.siblings || (out.siblings = [])).length < 14; k2++) out.siblings.push({ rel: kind2, name: "", label: lead2 + kind2 });
      });
    }
    while ((hm = hre.exec(t))) { if (cls(hm[1]) === selfCls) addCounted([[hm[2], hm[3]], [hm[4], hm[5]]]); }   /* the person this sentence is about is the person the story is about */
    /* «My grandfather Aldric was born in Cork in 1901. He had four brothers.»: «he» is the man the sentence before told of */
    var hs = String(t).split(/(?<=[.!?\n])\s+/), pre = new RegExp("^(" + (hf ? "She" : "He") + ")\\s+(?:also\\s+)?(?:had|has)\\s+(two|three|four|five|six|seven|eight|nine|ten|[2-9]|1\\d)\\s+(?:(?:older|elder|younger|little|big)\\s+)?(brother|sister)s(?![\\p{L}'\u2019-])(?!\\s+of\\s+\\p{Lu})(?!\\s*(?:[,:(]\\s*|(?:named|called|were|are)\\s+)?\\p{Lu})", "u");
    hs.forEach(function (sn, i) {
      var pm = i && pre.exec(sn.replace(/^\W+/, "")), sub = pm && /^\W*(?:(?:and|but|so)\s+)?(?:[Mm]y|[Oo]ur)\s+(?:late\s+)?((?:great[- ]+)*[a-z]+)/.exec(hs[i - 1]);
      if (pm && sub && cls(sub[1]) === selfCls) addCounted([[pm[2], pm[3]]]);
    });
  }
  /* «Josip was alive in the photo taken around 1983»: a year the person was still living, kept on their box, so the death is looked for after it. */
  function toldAlive(out, t) {
    (out.people || []).forEach(function (pe) {
      var given = String(pe.given || ""); if (!given) return;
      var m = new RegExp("(?<![\\p{L}])" + given.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:\\s+\\p{Lu}[\\p{L}'’-]+){0,2}\\s+(?:was|is)\\s+(?:still\\s+)?(?:alive|living)\\b((?:(?![.!?;]\\s)[^!?;\\n]){0,90}?)\\b(1[6-9]\\d\\d|20[0-2]\\d)\\b(?!s)", "u").exec(t);
      if (!m || /\b(?:born|died|married)\b/.test(m[1])) return;
      var approx = /\b(?:around|about|circa|c\.|ca\.|roughly|approximately)\s*$/i.test(m[1]);
      (pe.events || (pe.events = [])).push({ type: "alive", year: Number(m[2]), approx: approx, place: null });
    });
  }
  function parseStory1(text, ctx, attached) {
    withExonyms(text, ctx);
    withWorldCities(text, ctx);
    withRegions(text, ctx);
    var typed = String(text || ""), t = repairCase(typed.replace(/^\u2014 Picture \d+ \([^\n]*\) \u2014[ \t]*$/gm, " "), ctx), teller = "";   /* the line that names a picture read into the story is not story */
    t = t.replace(/\b((?:was|is)\s+one\s+of\s+(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve))(?=\s*:\s*\p{Lu}[\p{Ll}'\u2019-]+\s*(?:,|\band\b|&))/gu, "$1 children");   /* «one of six: …» is a list of the family's children, read as one */
    var lineOf = toldSide(t); t = lineOf.text;
    /* "my name is David" says who is telling, not who the story is about */
    t = t.replace(/(^|[.!?]\s+|\n\s*)(Mum|Mom|Mam|Dad)(?=['\u2019]s\s+(?:(?:real|own|biological|birth|natural|step)[- ]?)?(?:mum|mom|mam|mother|dad|father|parents?|stepfather|stepmother|brother|sister|side|family)\b)/g, function (m, a, w) { return a + "My " + w.toLowerCase(); });
    t = t.replace(/\b((?:mum|mom|mother|dad|father)['\u2019]s\s+)(?:real|own|biological|birth|natural)\s+(?=mum|mom|mother|dad|father|parents?\b)/gi, "$1");
    /* «My mum's side is from Slovenia. Her mother, Marija Kos, ...»: «her» is your mum, so her mother is your mum's mother, a grandparent, not your mum */
    { var side = /\b(?:my|our)\s+(mum|mom|mother|dad|father)['\u2019]s\s+(?:side|family)\b/i.exec(t);
      if (side) { var who = side[1].toLowerCase(), pro = /^m/.test(who) ? "[Hh]er" : "[Hh]is"; t = t.slice(0, side.index) + t.slice(side.index).replace(new RegExp("\\b" + pro + "\\s+(?=(?:mum|mom|mother|dad|father)\\b)", "g"), "my " + who + "'s "); } }
    /* «my father, Marija Kos, was born» and «her mother, Anna, who» name the person in passing: the commas are not a list */
    t = t.replace(/\b((?:mother|father|mum|mom|dad|grandmother|grandfather|grandma|grandpa|nan|nana|nonna|nonno),)\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s*,(?=\s+(?:was|is|who|came|had|moved|left|lived|died|married)\b)/gu, function (m, kin, nm) { var f = S.fold(nm.split(" ")[0]); return STOP[f] || MONTHS[f] ? m : kin.slice(0, -1) + " " + nm; });
    t = nearFirst(t);   /* «near Udine, in a village called Ovaro» and «a village near Udine called Ovaro» become «in Ovaro near Udine» */
    /* «married a man called Giovanni», «wed a woman named Rosa»: the name is the husband's or wife's */
    t = t.replace(/\b(?:married|wed)\s+(?:to\s+)?an?\s+(?:(?:young|local|nice|widowed|second)\s+)?(?:man|woman|girl|lady|boy|fellow|chap|widower|widow|local)\s+(?:(?:called|named)|by\s+the\s+name\s+of)\s+(?=\p{Lu})/gu, "married ").replace(/\bwed\s+(?=\p{Lu}\p{Ll})/gu, "married ");
    t = t.replace(/\b((?:[Hh]usband|[Ww]ife)\s+(?:was|is))\s+an?\s+(?:(?:young|local|nice)\s+)?(?:man|woman|girl|lady|fellow|chap|local)\s+(?:called|named)\s+(?=\p{Lu})/gu, "$1 ");
    /* «born in Pula when it was Italy»: who ruled it then is an aside, not a place anyone went */
    t = t.replace(/,?\s*\(?\b(?:back\s+)?(?:when|while)\s+(?:it|that|this|the\s+(?:town|city|area|region|place))\s+(?:was\s+|belonged\s+to\s+|still\s+belonged\s+to\s+)(?:still\s+)?(?:(?:a\s+)?part\s+of\s+|under\s+|in\s+)?(?:the\s+)?\p{Lu}[\p{L}'\u2019-]+(?:[ -](?:\p{Lu}[\p{L}'\u2019-]+|rule|empire|Empire))*\)?/gu, "");
    /* «my great grandad», «great-great nan»: the great- belongs to the word for a grandparent, whichever it is */
    t = t.replace(/\b((?:[Gg]reat[- ])+)(grandad|granddad|grandpa|gramps|grandma|granny|nana|nanna|nanny|nonno|nonna)\b/g, function (m, g, w) { return g + (/^(?:grandad|granddad|grandpa|gramps|nonno)$/.test(w) ? "grandfather" : "grandmother"); });
    t = t.replace(/\b([Mm]y|[Oo]ur)\s+((?:[Gg]reat[- ])+)(gran|nan)\b/g, "$1 $2grandmother");
    /* «twins Anna and Maria Novak»: both bear the surname written after the two names */
    t = t.replace(/\b([Tt]wins,?\s+)(\p{Lu}[\p{Ll}'\u2019-]+)(\s+(?:and|&)\s+\p{Lu}[\p{Ll}'\u2019-]+)\s+(\p{Lu}[\p{L}'\u2019-]+)/gu, function (m, a, n1, mid, sn) { var f = S.fold(sn); return STOP[f] || MONTHS[f] || COMMON[f] ? m : a + n1 + " " + sn + mid + " " + sn; });
    t = caseSurnames(t, ctx);
    t = t.replace(/\bmy name is\s+([\p{L}'’-]+)(?:\s+([\p{Lu}][\p{L}'’-]+))?/iu, function (m, g, sn) { teller = cased(g) + (sn && /^\p{Lu}/u.test(sn) && !CONNECT.test(sn) && !STOP[S.fold(sn)] && !(ctx.map && ctx.map[S.fold(sn)]) ? " " + cased(sn) : ""); return " "; });
    if (!teller) { var ts = tellerSaid(t, ctx); t = ts.text; teller = ts.teller; }
    t = t.replace(/\b[Ii] (?=(?:1[4-9][0-9]{2}|20[0-2][0-9])(?![0-9]))/g, "in ");   /* "moved to South Africa i 1942" */
    t = pairShare(t);
    /* «In 1951 my grandfather Osric left Senj for Winnipeg»: the year that opens the sentence goes on with what he did, after the name is told («my grandfather was Osric, in 1951 left Senj for Winnipeg») */
    t = t.replace(/((?:^|[.!?\n])\s*)((?:[Ii]n|[Bb]y|[Aa]round|[Aa]bout|[Cc]irca)\s+(?:1[4-9]\d\d|20[0-2]\d))\s*,?\s+(my|his|her|their)\s+(grandfather|grandmother|father|mother|dad|mum|mom)\s+(\p{Lu}[\p{L}'\u2019-]+)(\s+\p{Lu}[\p{L}'\u2019-]+)?(?=\s+(?:left|emigrated|migrated|moved|came|went|sailed|returned|settled|arrived)\b)/gu, function (m, start, yr, pos, kin, nm, sn) {
      return STOP[S.fold(nm)] || COMMON[S.fold(nm)] || MONTHS[S.fold(nm)] ? m : start + pos + " " + kin + " was " + nm + (sn || "") + ", " + yr.toLowerCase();
    });
    t = t.replace(/\b(my|his|her|their)\s+(grandfather|grandmother|father|mother|dad|mum|mom)\s+(\p{L}[\p{L}'\u2019-]+)((?:\s+(?:de|del|della|degli|dei|di|da|dos|das|van|von|der|den|ter|ten|la|le|Van|Von|De|Di|Da|La|Le))*\s+\p{Lu}[\p{L}'\u2019-]+)?(?=\s+(?:was|is|were|had|lived|moved|came|died|married|born|grew|left|emigrated|migrated|worked|travelled|traveled|went|sailed|returned|settled|arrived|and)\b|[,.;])/giu, function (m, pos, kin, nm, sn) {
      if (sn) { var lw = S.fold(sn.trim().split(/\s+/).pop()); if (STOP[lw] || COMMON[lw] || MONTHS[lw]) sn = ""; }   /* a surname that is also a village or a given name (Murphy, Berlin, Rossi) is still the surname */
      return !/^\p{Lu}/u.test(nm) || STOP[S.fold(nm)] || COMMON[S.fold(nm)] ? m : pos + " " + kin + " was " + nm + (sn || "") + ",";   /* "my father Marco was born in Florence" is "my father was Marco, was born in Florence" */
    });
    t = t.replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\b(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/gi, " ");                  /* a link or an address in a pasted story is not a place */
    { var modern = /\b(?:19[89]\d|20[0-2]\d)\b/.test(t);   /* «left in '23» in a family story is 1923, unless the story itself reaches the 1980s or later */
      t = t.replace(/(^|[\s(])['\u2019](\d\d)(?=$|[\s.,;:)])/g, function (m, a, yy) { return a + (Number(yy) > 26 || !modern ? "19" : "20") + yy; }); }   /* "left in '45" */
    var out = { rel: "", given: "", surname: "", name: "", holds: "story", left: null, born: null, from: null, to: null };
    Object.defineProperty(out, "typed", { value: typed, enumerable: false });   /* the story as typed, for the card labels */
    out.teller = teller;
    /* A LIFE TOLD IN THE THIRD PERSON ("Born in 1898 in a village near Split, Mirko Kovač inherited his father's hands..."): nobody says "my", so "his father"
       is the person's own father, not a relation of the reader; and the opening "Born in 1898 in X, Name verb" is the same as "Name was born in 1898 in X." */
    var firstPerson = /\b(?:my|our|me|mine|we)\b/i.test(t) || /\bI\b/.test(t);
    if (!firstPerson) t = t.replace(/^\s*Born in (\d{4})(?:,| in)?\s*([^]*?),\s*(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+(?=\p{Ll})/u, function (m, y, pl, nm) { return nm + " was born in " + y + (pl ? " in " + pl.replace(/^in\s+/i, "") : "") + ". " + nm + " "; });
    var told = toldKin(t, ctx); t = told.text;
    if (ownHousehold(t)) t = byParentName(t);
    var god = readGodparents(t, ctx); t = god.rest;
    t = ownSentences(t);
    var preSide = t, side = sideRelatives(t, ctx); t = side.rest; out.side = side.list;
    var bothTold = /\bmy\s+(?:mum|mom|mother)\b/i.test(t) && /\bmy\s+(?:dad|father)\b/i.test(t);
    if (bothTold) SIDE_HALF.lastIndex = 0;
    var rm = firstPerson ? REL.exec((bothTold ? t.replace(SIDE_HALF, " ") : t).replace(SIB_HAVE, " ")) : null;   /* «I have two brothers» tells of no relation the story is about */
    if (rm) { var masked = bothTold ? t.replace(SIDE_HALF, function (x) { return x.replace(/\S/g, "_"); }) : t; rm = REL.exec(masked.replace(SIB_HAVE, function (x) { return x.replace(/\S/g, "_"); })); }
    /* "my husband Tom was born in Galway. His father Sean was ...": the father is the HUSBAND's. The teller's own relation is the spouse (or child), who is
       not on the list of relations, so "his father" / "her mother" after it is not the teller's father */
    var viaSp = firstPerson && rm && /\b(?:my|our)\s+(?:(?:late|ex|first|second|third)[- ])?(husband|wife|partner|fianc[e\u00e9]e?|son|daughter|boyfriend|girlfriend)\b/i.exec(t);
    if (viaSp && viaSp.index < rm.index && /\b(?:his|her|their)\s+$/i.test(t.slice(0, rm.index).slice(-8))) { rm = null; out.via = viaSp[1].toLowerCase(); }
    if (rm) { out.rel = rm[1].toLowerCase().replace(/ /g, "-"); out.rel = REL_ALIAS[out.rel] || out.rel; }
    { var cr = firstPerson ? composeRel(bothTold ? t.replace(SIDE_HALF, " ") : t) : ""; if (cr) out.rel = cr; }
    /* «I was born in Zadar in 1960. My father Osric came from Split.»: the story is about the father, and the teller's own birth is not his (a year or a place of the teller's, drawn on the father) */
    var tAll = t;   /* the family readers below still see the teller's own birth: «I was born in 1975» is the box of «you» */
    if (out.rel && firstPerson) t = t.replace(/(^|[.!?]\s+|\n\s*)(?:(?:and|so|but)\s+)?(?:I|i)\s+was\s+born\b[^.!?\n]*(?:[.!?]+|(?=\n)|$)/g, "$1");
    var ft = S.fold(t), tokens = ft.split(" ").filter(Boolean);
    var starts = (function () { var at = [], n = 0; sentencesOf(t).forEach(function (x) { at.push(n); n += S.fold(x).split(" ").filter(Boolean).length; }); return n === tokens.length ? at : [0]; })();
    function sentStart(i) { var r = 0; for (var k = 0; k < starts.length && starts[k] <= i; k++) r = starts[k]; return r; }
    /* «born in 1920, later lived in X»: another verb after «born» takes X from the birth («born and raised in X» keeps it) */
    function notBirth(after) { return !/^born (?:and )?(?:bred|raised|brought up|grew up|lived|died)\b/.test(after) && /\b(?:lived|living|lives|grew|raised|resided|settled|stayed|worked|died|buried|married)\b/.test(after); }
    ctx = Object.assign({}, ctx, { hintTokens: tokens });
    /* "he married a woman named Elena": Elena is his wife, not him. Names so introduced are taken out before the story's own name is looked for. */
    var spouse = null, tg = t.replace(KIN_NAMED, function (m, who, g, sn) {
      var okSn = sn && /\p{Lu}/u.test(sn) && !STOP[lastWord(sn)] && !COMMON[lastWord(sn)] && !MONTHS[lastWord(sn)];
      if (!spouse && /^(?:married|woman|lady|wife|husband|spouse|partner|bride|groom|man|girl)/i.test(who)) spouse = { given: cased(g), surname: okSn ? surnameCase(sn) : "" };
      return " ";
    });
    /* "He married Anna Horvat in Karlovac": a capitalised name straight after married is the spouse, not the person the story is about */
    tg = tg.replace(new RegExp("\\b(?:married|marry|wed|wedded)\\s+(?!an?\\b|the\\b|my\\b|his\\b|her\\b|their\\b|in\\b|on\\b|at\\b|into\\b)(\\p{Lu}[\\p{L}'\u2019-]+)" + SUR_OPT, "gu"), function (m, g, sn) {
      var fg = S.fold(g), fs2 = sn ? lastWord(sn) : "";
      if (STOP[fg] || COMMON[fg] || MONTHS[fg] || /^(?:him|her|them|me|us)$/.test(fg) || (ctx.map && ctx.map[fg] && !(ctx.given && ctx.given[fg]))) return m;
      var okSn = sn && !STOP[fs2] && !COMMON[fs2] && !MONTHS[fs2];
      if (!spouse) spouse = { given: cased(g), surname: okSn ? surnameCase(sn) : "" };
      return " ";
    });
    /* "his third wife was Anna", "his wife Anna": the name belongs to the wife */
    tg = tg.replace(new RegExp("\\b(?:wife|husband|spouse|partner|fianc[e\u00e9]e?)\\s*,?\\s+(?:was\\s+|is\\s+|named\\s+|called\\s+)?(\\p{Lu}[\\p{L}'\u2019-]+)" + SUR_OPT, "gu"), function (m, g, sn) {
      var fg = S.fold(g); if (STOP[fg] || COMMON[fg] || MONTHS[fg] || (ctx.map && ctx.map[fg] && !(ctx.given && ctx.given[fg]))) return m;
      var fs3 = sn ? lastWord(sn) : "", okSn = sn && !STOP[fs3] && !COMMON[fs3] && !MONTHS[fs3];
      if (!spouse) spouse = { given: cased(g), surname: okSn ? surnameCase(sn) : "" };
      return " ";
    });
    var kidsR = listedKids(tg, ctx); tg = kidsR.rest; out.kidsListed = kidsR.list; out.kidsCount = kidsR.count; out.kidsUnnamed = kidsR.unnamed;
    var sibs = readSiblings(tg, ctx); tg = sibs.rest;
    var sibLead = function (mine) { return mine ? "your " : /(?:mother|aunt|sister|wife|mum|mom|nonna)$/.test(out.rel || "") ? "her " : /(?:father|uncle|brother|husband|dad|nonno)$/.test(out.rel || "") ? "his " : "their "; };
    out.siblings = sibs.list.map(function (x) { return { rel: x.rel, name: x.name, label: sibLead(x.mine) + x.rel }; });
    var namedSibs = [];
    unnamedSiblings(tg).forEach(function (u) {
      if (u.forName) { namedSibs.push(u); return; }   /* checked once the story's own name is settled */
      if (u.by && u.by !== String(out.rel || "")) return;   /* «my dad had two brothers» in a story about somebody else is the dad's, not the person drawn */
      var named = out.siblings.filter(function (x) { return String(x.rel).replace(/^(?:step|half)-?/, "") === u.rel; }).length;   /* «a step-brother called Ben» is the brother told of */
      for (var k = named; k < u.n && out.siblings.length < 14; k++) out.siblings.push({ rel: u.rel, name: "", label: sibLead(u.mine) + u.rel });   /* told of, not named: shown so, never given a name */
    });
    /* "Athens, Georgia" and "Alexandria, Virginia": the state after a place and a comma is not the person's given name */
    var stateW = [];
    tg = tg.replace(/(\p{Lu}[\p{L}'\u2019-]+)(\s*,\s*)(\p{Lu}[\p{L}'\u2019-]+)/gu, function (m, a, sep, w) {
      var rw = ctx.map && ctx.map[S.fold(w)];
      if (!(ctx.map && ctx.map[S.fold(a)] && ctx.map[S.fold(a)].some(function (r) { return r.cc === "US"; }) && rw && rw.some(function (r) { return r.cc === "US" && S.fold(r.n) === S.fold(w) && (r.v || 0) >= 500; }))) return m;
      stateW.push(S.fold(w)); return a + " ";
    });
    var gv = ctx.given ? S.givenIn(tg, ctx.given, ctx.skip) : [];
    /* «if it's even possible»: a word the story only ever writes small, and that is an ordinary word too (even, still, then), is that word, not a given name (Even is Norwegian) */
    gv = gv.filter(function (g) {
      if (!COMMON[g.word]) return true;
      var seen = false, cap = false;
      tg.split(/\s+/).forEach(function (w) { var c = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""); if (S.fold(c) !== g.word) return; seen = true; if (/^\p{Lu}/u.test(c)) cap = true; });
      return !seen || cap;
    });
    /* "his father Sean", "my mother Nora": a name straight after a word for a relation is that relation's, not the person the story is about, unless the
       story is told about that very relation ("my father Marco was born in ..."): the first such name is no longer taken for the subject's own */
    var kinOf = Object.create(null);
    (t.match(/(?:\b(?:[Hh]is|[Hh]er|[Tt]heir)\s+)?\b(?:[Mm]other|[Mm]um|[Mm]om|[Ff]ather|[Dd]ad|[Uu]ncle|[Aa]unt(?:ie|y)?|[Bb]rother|[Ss]ister|[Cc]ousin|[Nn]ephew|[Nn]iece|[Ss]on|[Dd]aughter|[Ww]ife|[Hh]usband|[Gg]rand(?:father|mother|pa|ma|ad))\s+(?:(?:was|is|named|called)\s+)?\p{Lu}[\p{L}'\u2019-]+/gu) || []).forEach(function (m) {
      var ws = m.split(/\s+/), nm = S.fold(ws.pop()), kw = ws.join(" ").toLowerCase().replace(/\s+(?:was|is|named|called)$/, "");
      /* «his father Luka» in a story about «my father» is the father's father: never the name of the story's own person */
      if (firstPerson && /^(?:mother|mum|mom|father|dad)$/.test(kw.replace(/^(?:his|her|their)\s+/, "")) && /^(?:his|her|their)\s/.test(kw)) kw = "their-parent"; else kw = kw.replace(/^(?:his|her|their)\s+/, "");
      (kinOf[nm] || (kinOf[nm] = [])).push(kw);
    });
    (t.match(/\bparents\s+(?:(?:were|are|named|called)\s+)?\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?\s+(?:and|&)\s+\p{Lu}[\p{L}'\u2019-]+/gu) || []).forEach(function (m) {
      m.split(/\s+/).filter(function (w) { return /^\p{Lu}/u.test(w); }).forEach(function (w) { (kinOf[S.fold(w)] || (kinOf[S.fold(w)] = [])).push("parents"); });
    });
    var gvAll = gv; gv = gv.filter(function (g) { return !told.parents.some(function (x) { return S.fold(x.given) === g.word; }); });
    gv = gv.filter(function (g) { var ks = kinOf[g.word]; if (!ks) return true; return ks.some(function (kw) { kw = kw.replace(/\s+/g, "-"); var k2 = REL_ALIAS[kw] || kw; return out.rel && (out.rel === k2 || out.rel.slice(-k2.length - 1) === "-" + k2); }) || tokens.some(function (tk, i) { return tk === g.word && !ks.length; }); });
    /* a given name written only straight after in / at / from / near / to, and that is also a place ("lived in Sydney", "his mother in Zara"), is the place,
       not a person: every time the story writes it, a place marker stands before it */
    function markedOnly(w) {
      if (!(ctx.map && ctx.map[w] && ctx.map[w].length)) return false;
      var seenAt = 0, bare = false;
      function usState(x) { var r = ctx.map[x]; return !!r && r.length > 0 && r.every(function (q) { return q.cc === "US"; }) && r.some(function (q) { return S.fold(q.n) === x && (q.v || 0) >= 500; }); }
      var isCountryName = Object.keys(ctx.countries || {}).some(function (cc) { return S.fold(ctx.countries[cc]) === w; });
      tokens.forEach(function (tk, i) { if (tk !== w) return; seenAt++; if (!/^(?:in|at|from|near|to|into|through|across|past|aboard|en|nach|aus|von|iz|u|nel|nella)$/.test(tokens[i - 1] || "") && !forPlace(tokens, i) && !(/^(?:then|and|via)$/.test(tokens[i - 1] || "") && usState(tokens[i + 1] || "")) && !(isCountryName && ctx.map[tokens[i - 1] || ""] && ctx.map[tokens[i - 1]].length)) bare = true; });   /* «then Gary Indiana»: a town and its state. «Paris, France», «Tbilisi, Georgia»: a country written after a place is the country, not a person called France or Georgia */
      return seenAt > 0 && !bare;
    }
    gv = gv.filter(function (g) { return !markedOnly(g.word); });
    /* «married at St Mary's church»: a name straight after St / Saint / San / Santa is the saint a church or a parish is called for, not the person (every time the story writes it) */
    gv = gv.filter(function (g) { var seenAt = 0, bare = false; tokens.forEach(function (tk, i) { if (tk !== g.word && tk !== g.word + "s") return; seenAt++; if (!/^(?:st|saint|ste|san|santa|sant|sveti|sv)$/.test(tokens[i - 1] || "")) bare = true; }); return !(seenAt > 0 && !bare); });
    /* «My dad had 3 brothers: Tomas, Barnaby and Casimir. Tomas stayed in Cork.»: a name the story lists as a sibling or a child of the one it is about is theirs each time it is written, never the story's own name */
    { var listedN = Object.create(null); (out.siblings || []).forEach(function (x) { if (x.name) listedN[S.fold(x.name.split(" ")[0])] = 1; }); (out.kidsListed || []).forEach(function (x) { if (x.name) listedN[S.fold(x.name.split(" ")[0])] = 1; });
      var subjM = /^\W*(?:(?:and|so|but)\s+)?[Mm]y\s+(?:(?:great|step|half|older|younger|elder|twin)[- ]*)*(?:brother|sister|uncle|aunt|aunty|cousin|father|mother|dad|mum|mom|grand[a-z]+|wife|husband|son|daughter)\s+(\p{Lu}[\p{L}'\u2019-]+)/u.exec(t);
      if (subjM) delete listedN[S.fold(subjM[1])];   /* «My brother William was born in Cork»: William is who the story is about, listed or not */
      if (Object.keys(listedN).length) gv = gv.filter(function (g) { return !listedN[g.word]; }); }
    /* a given name that is a month beside a day or a year (the 3rd of June, in May 1923), or the last word of a two-word place (Los Angeles, not Angeles), is not the person */
    gv = gv.filter(function (g) {
      var w = g.word, any = false, allMonth = !!MONTHS[w], allPlace = true;
      tokens.forEach(function (tk, i) {
        if (tk !== w) return; any = true;
        var p = tokens[i - 1] || "", n = tokens[i + 1] || "";
        if (!(/^\d{1,4}(?:st|nd|rd|th)?$/.test(p) || /^\d{1,4}(?:st|nd|rd|th)?$/.test(n) || /^(?:in|of|on|since|until|till|by|during|early|late|mid|this|last|next|every|each)$/.test(p))) allMonth = false;
        if (!(p && ctx.map && ctx.map[p + " " + w] && ctx.map[p + " " + w].length)) allPlace = false;
      });
      return !(any && (allMonth || allPlace));
    });
    var gset = Object.create(null); gvAll.forEach(function (g) { gset[g.word] = 1; }); stateW.forEach(function (w) { if (ctx.given && ctx.given[w]) gset[w] = 1; });
    if (gv.length) {
      out.given = gv[0].row.canon;
      var raw = tg.split(/\s+/), gi = -1;
      for (var i = 0; i < raw.length; i++) { var rf = S.fold(raw[i]); if (rf === gv[0].word || (/\p{L}-\p{L}/u.test(raw[i]) && rf.indexOf(gv[0].word + " ") === 0)) { gi = i; break; } }   /* «Mary-Jane» is one name, kept as written */
      if (gi > -1 && raw[gi + 1] && !/[.!?;]["')\u201d\u2019]*$/.test(raw[gi])) {
        var pj = gi + 1, pts = [], PRE = new RegExp("^(?:" + PARTICLES + ")$", "i");
        while (raw[pj + 1] && PRE.test(raw[pj].replace(/[,.;:]+$/, "")) && !/[,.;:]$/.test(raw[pj]) && (/^[A-ZÀ-ÖØ-ÝČĆŽŠĐ]/.test(raw[pj + 1]) || PRE.test(raw[pj + 1]))) { pts.push(raw[pj]); pj++; }
        var nx = raw[pj].replace(/^[("']+|[,.;:)"']+$/g, ""), partPre = pts.length ? pts.join(" ") + " " : "";
        var fx = S.fold(nx), cap = /^[A-ZÀ-ÖØ-ÝČĆŽŠĐ][\p{L}'’-]+$/u.test(nx);
        if (/^[\p{L}'’-]{3,}$/u.test(nx) && !STOP[fx] && !REL.test(nx) && (cap || (!/[A-ZÀ-ÖØ-Þ]/.test(t) && !COMMON[fx] && !OCC[fx] && !(ctx.map && ctx.map[fx] && ctx.map[fx].length > 2)))) out.surname = partPre + nx;
      }
      if (gi > 0 && !out.surname) {   /* «Horvat, Mirko b. Senj 1880», «HORVAT Mirko»: a capitalised word before the first name, with a comma or in capitals, and not a place or a common word, is the surname */
        var pv = raw[gi - 1].replace(/^[("']+/, ""), pvf = S.fold(pv.replace(/[,.;:]+$/, ""));
        if (/^\p{Lu}[\p{L}'\u2019-]{2,},$/u.test(pv) || /^\p{Lu}{3,}$/u.test(pv)) if (!STOP[pvf] && !COMMON[pvf] && !MONTHS[pvf] && !REL.test(pv) && !(ctx.map && ctx.map[pvf] && ctx.map[pvf].length) && !(ctx.given && ctx.given[pvf])) out.surname = pv.replace(/[,.;:]+$/, "");
      }
      out.givenWord = raw[gi] ? raw[gi].replace(/[,.;:]+$/, "") : gv[0].word;   /* the name as the story has it, never the family's other form */
      out.givenWord = cased(out.givenWord); if (out.surname) out.surname = surnameCase(out.surname);
      out.name = out.givenWord + (out.surname ? " " + out.surname : "");
    }
    /* "Jan van der Berg was born in Utrecht", "Seán Mac Carthy left Cork": a sentence that opens with a name and says what the person did. A short or accented first
       name is not in the list the page loads, so the shape of the sentence is what says it is a name: capitalised first word (no place, no common word), surname, a verb of a life. */
    if (!out.name || (out.given && /\s(?:Mac|Mc)$/.test(out.name))) {
      var om = /(?:^|[.!?]\s+|\n\s*)(\p{Lu}[\p{Ll}'\u2019-]+)(?=[ \t]+\p{L})/gu, o1;
      while ((o1 = om.exec(tg))) {
        var of1 = S.fold(o1[1]); if (STOP[of1] || COMMON[of1] || MONTHS[of1] || KINW.test(of1) || REL.test(o1[1]) || OCC[of1] || ADVERBISH.test(of1) || CONNECT.test(o1[1]) || (ctx.map && ctx.map[of1] && ctx.map[of1].length)) continue;
        var osa = surnameAfter(tg.slice(o1.index + o1[0].length));
        if (!osa || !/^\s*,?\s*(?:was born|born|left|emigrated|migrated|came|moved|married|died|sailed|arrived|lived|settled|went)\b/.test(tg.slice(o1.index + o1[0].length + osa.len))) continue;
        out.givenWord = o1[1]; out.surname = osa.sur; out.name = o1[1] + " " + osa.sur; break;
      }
    }
    /* A SURNAME THE STORY SAYS IS ONE: «the surname was Kosina», «family name: Kosina». The answer to the page's own «What was the surname?» is that sentence, and it was not read. */
    if (!out.surname) {
      var sm = /\b(?:sur|family|last)\s?names?(?:\s+(?:was|is|were))?\s*:?\s+(\p{L}[\p{L}'\u2019-]{2,})/iu.exec(tg);
      if (sm) {
        var sx = S.fold(sm[1]), scap = /^\p{Lu}/u.test(sm[1]);
        if (!STOP[sx] && !REL.test(sm[1]) && !MONTHS[sx] && (scap || (/^\s*(?:[.!?;,]|$)/.test(tg.slice(sm.index + sm[0].length)) && !COMMON[sx] && !/(?:ed|ing)$/.test(sx) && !(ctx.map && ctx.map[sx] && ctx.map[sx].length > 2)))) { out.surname = cased(sm[1]); out.name = (out.givenWord ? out.givenWord + " " : "") + out.surname; }
      }
    }
    var all = [];
    if (/\b(photo|photograph|picture|snapshot|portrait)\b/i.test(t)) all.push("photo");
    if (/\b(document|certificate|passport|papers|record|register|manifest|visa)\b/i.test(t)) all.push("document");
    if (/\b(letter|postcard|diary)\b/i.test(t)) all.push("letter");
    (Array.isArray(attached) ? attached : attached ? [attached] : []).forEach(function (k) { if (HOLDS[k] && all.indexOf(k) < 0) all.push(k); });
    out.holdsAll = all.length ? all : ["story"];
    out.holds = (Array.isArray(attached) ? attached[0] : attached) || (all.indexOf("photo") > -1 ? "photo" : all.indexOf("letter") > -1 ? "letter" : all.indexOf("document") > -1 ? "document" : "story");

    /* WHAT THEY DID FOR A LIVING, as the story says it ("a stonemason", "worked as a coal miner", "farmer"): kept as told, never looked up */
    out.occupations = [];
    (t.match(/[\p{L}]+/gu) || []).forEach(function (w) { var f = S.fold(w); if (OCC[f] && f.length > 3 && out.occupations.indexOf(f) < 0 && out.occupations.length < 4 && !(ctx.given && ctx.given[f] && /^[A-ZÀ-ÖØ-Þ]/.test(w))) out.occupations.push(f); });
    out.occupation = out.occupations[0] || "";
    var ys = yearsIn(mainYearsText(t)), born = null, left = null, rest = [];
    ys.forEach(function (y) { if (/(born|birth|b|b\.)(?:\s+in)?\s*$/.test(y.before) && born == null) born = y.y; else rest.push(y); });
    if (rest.length) {
      var lab = rest.filter(function (y) { return /(came|arriv|left|emigrat|sail|around|about|circa|c\.|abt|in|by|moved)\s*$/.test(y.before); })[0] || rest[rest.length - 1];
      left = lab.y;
      var rngStart = Object.create(null); String(t).replace(/\b(?:from|between|during)\s+(1[4-9]\d\d|20[0-2]\d)\s+(?:to|until|till|through|and|-)\s+(?:1[4-9]\d\d|20[0-2]\d)\b/gi, function (m0, a0) { rngStart[a0] = 1; return m0; });   /* «from 1950 to 1960» is a stay, not a birth */
      if (born == null && rest.length > 1) { var e = rest.map(function (y) { return y.y; }).sort(function (a, b) { return a - b; })[0]; if (e < left && !rngStart[e]) born = e; }
    }
    out.left = left; out.born = born;

    var cands = ctx.map ? S.candidates(t, ctx.map, ctx.skip) : [];
    cands = withCountryHints(cands, tokens, ctx);
    cands = withCountries(cands, tokens, ctx, gset);
    ctx.__typed = Object.create(null); String(t).normalize("NFC").split(/[\s,;.!?()"]+/).forEach(function (w) { var lw = w.toLowerCase(); if (/[^\u0000-\u007f]/.test(lw)) ctx.__typed[S.fold(lw)] = lw; });   /* a place typed with its own accents (Kraków) is that place, not its accentless namesakes */
    var ci0 = capInfo(t, tokens);
    cands = withContext(cands, ctx, function (c) { return notPlace(c, tokens, ci0, ctx) || (!c.country && c.word.indexOf(" ") < 0 && gset[c.word] && !PREP_PLACE.test(tokens[c.at - 1] || "") && !forPlace(tokens, c.at)); }, { tokens: tokens, ci: ci0 });   /* a given name beside no place word (Henry, a US town) is a person: it votes for nothing */
    cands = stateRank(pairCountry(cands, t, ctx), t, ctx);
    /* «baptised at St. Patrick's, Cork»: a saint's church written with its apostrophe-s before the town is the church, not a place called St. Patrick's; the town after it is the place */
    /* «my wife Maria's father»: a given name straight before 's is the possessive of a person, not a place (Santa Maria), unless a place word stands before it */
    cands = cands.filter(function (c) { return !(c.word.indexOf(" ") < 0 && ctx.given && ctx.given[c.word] && tokens[c.at + 1] === "s" && !PREP_PLACE.test(tokens[c.at - 1] || "")); });
    var possSaint = Object.create(null), psm, psre = /\b(?:St\.?|Saint)\s+(\p{Lu}[\p{L}-]*)['\u2019]s\b/gu;
    while ((psm = psre.exec(t))) possSaint[S.fold(psm[0])] = 1;
    var PROVINCE = /^(?:newfoundland|labrador|nova scotia|new brunswick|prince edward island|quebec|ontario|manitoba|saskatchewan|alberta|british columbia|yukon|tasmania|victoria|queensland|new south wales|western australia|south australia)$/;
    /* «born in St. John's, Newfoundland»: a province, a state or a country straight after it makes it the town (a saint's church is followed by the town it stands in) */
    cands = cands.filter(function (c) { return !(possSaint[c.word] && cands.some(function (d) { return d !== c && d.at === c.at + c.word.split(" ").length && !(PROVINCE.test(d.word) || usStateWord(ctx, d.word) || d.country); })); });
    out.near = nearResolve(cands, tokens, ctx);   /* «X near Y»: which X, before any person or stop takes the first reading */
    ctx.__rank = Object.create(null); cands.forEach(function (c) { ctx.__rank[c.word] = c.rows; });   /* the readings, in the story's own order, for the readings of each person */
    /* a word that is no place's own name but sits inside the names of several ("Friuli" in Pozzuolo del Friuli) is not a place: it is offered, not used */
    var suggest = [];
    cands = cands.filter(function (c) {
      if (c.word.indexOf(" ") > -1 || c.country || !c.rows.length) return true;
      var exact = c.rows.some(function (r) { return S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === c.word || S.fold(String(r.n).split(",")[0]) === c.word; });
      if (exact || !c.rows.every(function (r) { return (" " + S.fold(r.n) + " ").indexOf(" " + c.word + " ") > -1; })) return true;
      if (gset && gset[c.word]) return false;   /* "mother Catherine" is a person: not offered as Saint Catherine Parish */
      if (!PREP_PLACE.test(tokens[c.at - 1] || "")) return false;   /* "the Church of St Anne", "the family name Schmidt": only a word the story puts after in / at / from / to is offered as a place */
      suggest.push({ typed: c.word.charAt(0).toUpperCase() + c.word.slice(1), kind: "partial", options: c.rows.slice(0, 3).map(function (r) { return { n: String(r.n).replace(/\s*\([^)]*\)/g, ""), cc: r.cc, cn: ctx.countries && ctx.countries[r.cc] || r.cc }; }) });
      return false;
    });
    /* a name the story gives a person ("my dad is Mirko", "his dad is Giovanni") is a person, never a place, unless a "from"/"in" comes before it */
    /* the partner's parents are found in the words as typed (the side relatives, «my mother-in-law», are lifted out of them above) and taken out of what the family readers see */
    var theirs = ctx.map && ownHousehold(preSide), lawsAll = theirs ? readInLaws(preSide, ctx).list : [], lawText = theirs ? readInLaws(tAll, ctx).text : tAll;
    var sides = ctx.map ? readSides(lawText, ctx, lawsAll, !ancestorTold(lawText)) : null, fam = sides && sides.fam, me = sides && sides.me, sought = ctx.map && !fam && !me ? readSought(t, ctx) : null, nameW = Object.create(null);
    [fam, me, sought].forEach(function (f) { if (f) Object.keys(f.people).forEach(function (k) { var pe = f.people[k]; [pe.given, pe.surname].forEach(function (n) { if (n) nameW[S.fold(n)] = 1; }); }); });
    if (spouse && spouse.given) nameW[S.fold(spouse.given)] = 1;
    (out.kidsListed || []).forEach(function (k) { nameW[S.fold(k.name)] = 1; });
    var kinName = "";
    (t.match(/(?:\b(?:[Hh]is|[Hh]er|[Tt]heir)\s+)?\b(?:[Gg]reat[- ]){0,3}(?:[Mm]other|[Mm]um|[Mm]om|[Ff]ather|[Dd]ad|[Uu]ncle|[Aa]unt(?:ie|y)?|[Bb]rother|[Ss]ister|[Cc]ousin|[Nn]ephew|[Nn]iece|[Ff]riend|[Nn]eighbou?r|[Ss]on|[Dd]aughter|[Ww]ife|[Hh]usband|[Gg]rand(?:father|mother|pa|ma|ad))(?:\s*,)?\s+(?:(?:was|is|named|called)\s+)?\p{Lu}[\p{L}'\u2019-]+/gu) || []).forEach(function (m) {
      var comma = /,/.test(m), ws = m.replace(/\s*,/, "").replace(/\s+(?:was|is|named|called)\s+/, " ").split(/\s+/), nm = ws.pop(), kw = ws.join(" ").toLowerCase();
      if (comma && ctx.map && ctx.map[S.fold(nm)] && !(ctx.given && ctx.given[S.fold(nm)])) return;   /* «my mother, Cork» is not a name */
      nameW[S.fold(nm)] = 1;                                                    /* "my uncle Jordan" is a man, not South Jordan */
      if (firstPerson && /^(?:his|her|their) (?:mother|mum|mom|father|dad)$/.test(kw)) return;   /* «his father Luka», in a story about «my father», is the father's father */
      kw = kw.replace(/^(?:his|her|their) /, "").replace(/great /g, "great-");
      if (!kinName && out.rel && (out.rel === kw || REL_ALIAS[kw] === out.rel || KINC[kw] === out.rel) && !STOP[S.fold(nm)] && !MONTHS[S.fold(nm)] && !ADVERBISH.test(S.fold(nm))) kinName = nm;   /* a capital right after «my mum» is a name, even «Peg» or «Will» */
    });
    /* «Lidwina, my grandmother, lived in Zadar»: a name written straight before «, my grandmother» is hers, the same as «my grandmother Lidwina». Not a place, not an ordinary word. */
    if (!kinName && firstPerson && out.rel) {
      var apr = /(?:^|[.!?;]\s+|\n\s*|\band\s+)(\p{Lu}[\p{L}'\u2019-]+)\s*,\s*(?:my|our)\s+(?:late\s+)?(\p{L}[\p{L}-]*(?:\s+\p{L}[\p{L}-]*)?)(?=\s*[,.;]|\s+(?:was|is|had|who|lived|moved|came|died|born|left|married|went)\b)/gu, apm;
      while (!kinName && (apm = apr.exec(t))) {
        var apf = S.fold(apm[1]), apk = apm[2].toLowerCase().replace(/\s+/g, "-");
        if ((out.rel === apk || REL_ALIAS[apk] === out.rel || KINC[apk] === out.rel) && !plainWord(apf) && !strongPlace(ctx, apf)) { kinName = apm[1]; nameW[apf] = 1; }
      }
    }
    var theirDad = /\b[Mm]y\s+(?:dad|father|mum|mom|mother)['\u2019]s\s+(father|dad|mother|mum|mom)\s*,?\s+(?:(?:was|is|named|called)\s+)?(\p{Lu}[\p{Ll}'\u2019-]+)/u.exec(t);
    if (!kinName && theirDad && out.rel === (/^(?:father|dad)$/.test(theirDad[1]) ? "grandfather" : "grandmother")) {
      var tf = S.fold(theirDad[2]); if (!STOP[tf] && !COMMON[tf] && !MONTHS[tf] && !ADVERBISH.test(tf) && !(ctx.map && ctx.map[tf] && !(ctx.given && ctx.given[tf]))) { kinName = theirDad[2]; nameW[tf] = 1; } }
    /* «my mum Peg Murphy»: the word after the name, written with a capital, is the surname, with its particles (de la Cruz, van der Berg) */
    var kinSur = "";
    if (kinName) { var ksm = new RegExp("\\b" + kinName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s+((?:(?:" + PARTICLES + ")\\s+)*\\p{Lu}[\\p{L}'\u2019-]+)", "u").exec(t);
      if (ksm) { var kw0 = ksm[1].split(/\s+/), kl = kw0[kw0.length - 1], kf = S.fold(kl); if (!STOP[kf] && !MONTHS[kf] && !REL.test(kl) && !KINW.test(kf) && !ADVERBISH.test(kf) && !EV_BORN.test(kf) && !EV_DIED.test(kf) && !EV_WED.test(kf) && !EV_MOVE.test(kf)) kinSur = ksm[1]; } }
    var ci = capInfo(t, tokens);
    /* A NAME THE CATALOGUE DOES NOT HOLD STILL BELONGS TO THE RELATION IT WAS WRITTEN BESIDE. «My father Osric was shot in 1946. He left behind two children, Ivan and Robert» named the
       father Ivan, the first name the catalogue knew, and lost Osric. The word right after «my father» (or before «, my father,») is his name; a known name later in the text does not take the role. */
    if (kinName && out.name && S.fold(String(out.givenWord || "").split(" ")[0]) !== S.fold(String(kinName).split(" ")[0]) && !(ctx.given && S.givenIn(kinName, ctx.given, ctx.skip).length)) {
      out.given = ""; out.givenWord = ""; out.name = "";
      if (!/\b(?:sur|family|last)\s?names?\b/i.test(tg)) out.surname = "";
    }
    if (!out.name && kinName) { out.givenWord = kinName; out.name = kinName; if (kinSur && !out.surname) { out.surname = kinSur; out.name = kinName + " " + kinSur; } }
    namedSibs.forEach(function (u) {   /* «Ana had a sister»: counted, for the person the story is about by that name */
      if (S.fold(String(out.givenWord || out.name || "").split(/\s+/)[0]) !== u.forName) return;
      var named = out.siblings.filter(function (x) { return String(x.rel).replace(/^(?:step|half)-?/, "") === u.rel; }).length;
      for (var k = named; k < u.n && out.siblings.length < 14; k++) out.siblings.push({ rel: u.rel, name: "", label: sibLead(false) + u.rel });
    });
    /* the place finder gives a word once, at its first place in the text; for a name that is also a person's ("My father Sydney lived in Sydney") the
       place is the occurrence a place marker stands before */
    cands.forEach(function (c) {
      if (c.country || c.word.indexOf(" ") > -1 || !(gset[c.word] || nameW[c.word])) return;
      var MK = /^(?:in|at|from|near|to|into|nach|aus|von|iz|u|nel|nella)$/;
      if (MK.test(tokens[c.at - 1] || "") || forPlace(tokens, c.at)) return;
      for (var i = c.at + 1; i < tokens.length; i++) if (tokens[i] === c.word && (MK.test(tokens[i - 1] || "") || forPlace(tokens, i))) { c.at = i; return; }
    });
    var rolesFor = cands.map(function (c) {
      var p1 = tokens[c.at - 1] || "", p2 = tokens[c.at - 2] || "", isGiven = !!gset[c.word] || !!nameW[c.word];
      var role = PLACE_BEFORE[p1] || ((p1 === "in" && p2 === "born") ? "from" : (p1 === "in" && /^(settled|arrived|lived|living|came|went|emigrated|moved)$/.test(p2)) ? "to" : "");
      var drop = (isGiven && !role && !listTail(c, cands, t) && !stateTail(c, cands, t) && !(c.word.indexOf(" ") < 0 && /^(?:then|and|via)$/.test(p1) && usStateWord(ctx, tokens[c.at + 1])) && !placeList(c, cands, tokens, function (w) { return !!gset[w] || !!nameW[w]; }, starts) && !(c.word.indexOf(" ") < 0 && (/^(?:in|at|near|from|to|into|nach|aus|von|iz|u|nel|nella)$/.test(p1) || forPlace(tokens, c.at)) && ctx.map && ctx.map[c.word] && ctx.map[c.word].length)) || (c.word.indexOf(" ") < 0 && (STOP[c.word] || COMMON[c.word] || REL.test(c.word))) || notPlace(c, tokens, ci, ctx);
      return { c: c, role: role, drop: drop };
    }).filter(function (x) { return !x.drop; });
    function pick(x) { return x ? { row: x.c.rows[0], alts: x.c.rows.slice(1, 6), word: x.c.word } : null; }
    var fromX = rolesFor.filter(function (x) { return x.role === "from"; })[0];
    var toX = rolesFor.filter(function (x) { return x.role === "to"; })[0];
    var free = rolesFor.filter(function (x) { return !x.role && x !== fromX && x !== toX; });
    if (!fromX && free.length) fromX = free.shift();
    if (!toX && free.length) toX = free.shift();
    out.from = pick(fromX); out.to = pick(toX);

    /* Every place, in the order told, with what it was to them: born, moved to, lived in, or where a parent came from. */
    var stops = [];
    rolesFor.forEach(function (x, xi) {
      var c = x.c, prev = stops[stops.length - 1], len = c.word.split(" ").length;
      var nx2 = rolesFor[xi + 1], nextAdj = !!nx2 && (nx2.c.at === c.at + len || (nx2.c.at === c.at + len + 1 && tokens[c.at + len] === "and"));
      /* "New York, United States": a country (or place) written right after a stop says which of the same-named places was meant */
      if (prev && prev.row && prev.row.i === "n-galicia-central" && c.country && c.at === prev.at + prev.len) return;   /* «Galicia, Austria»: the country says which Galicia, it is not a second place */
      if (prev && (c.at === prev.at + prev.len || (c.at === prev.at + prev.len + 1 && tokens[c.at - 1] === "in")) && !prev.country) {
        /* a place written right after another says which one was meant ("Paris, Texas", "Lerwick in Scotland") unless they are two in a list
           ("Cork, Dublin, Liverpool and Boston"), where each is a stop of its own */
        var pool = prev.pool || [prev.row].concat(prev.alts || []), tail = " " + c.word, listy = !c.country && (prev.adjPrev || nextAdj), q0 = c.rows[0];
        function nearest(list) { if (list.length < 2 || !q0 || q0.x == null) return list[0]; var best = list[0], bd = 1e18; list.forEach(function (r) { if (r.x == null) return; var dx = (r.x - q0.x) * Math.cos(r.y * Math.PI / 180), dy = r.y - q0.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = r; } }); return best; }
        var pick = listy ? null : pool.filter(function (r) { var fn = S.fold(String(r.n)); return fn.slice(-tail.length) === tail && fn.indexOf(prev.word) === 0; })[0]
          || (listy ? null : (c.country ? pool.filter(function (r) { return c.rows.some(function (cr) { return cr.cc === r.cc; }); })[0] : nearest(pool.filter(function (r) { return c.rows.some(function (cr) { return cr.cc === r.cc; }); }))));   /* a COUNTRY after the place (Zagreb, Croatia) keeps the place's own ranking among that country's: the nearest to the country's middle was a county */
        if (pick) { prev.alts = pool.filter(function (r) { return r !== pick; }).slice(0, 5); prev.row = pick; prev.country = c.word; return; }
      }
      var lo = Math.max(prev ? prev.at + prev.len : 0, c.at - 6), win = tokens.slice(lo, c.at).join(" ").replace(/(?: (?:county|co|province|state|city|town|village|parish|district|region|island))+$/, "");
      var anc = null, am, are = new RegExp(ANC.source, "g");
      while ((am = are.exec(win))) anc = am[1];
      var own = tokens.slice(Math.max(lo, sentStart(c.at)), c.at).join(" ");   /* «born» is only read inside the place's own sentence */
      var role = anc ? (/mother|mum|mom|grandmother/.test(anc) ? "mother" : "father") + "-from"
        : /\bborn\b/.test(own) && !MOVE.test(own.slice(own.lastIndexOf("born"))) && !notBirth(own.slice(own.lastIndexOf("born"))) ? "born"   /* "born in 1951 and moved to Botswana": Botswana is where he moved, not where he was born */
        : /(^| )(from|of)$/.test(win) ? "origin"
        : MOVE.test(win) ? "move" : "lived";
      stops.push({ row: c.rows[0], alts: c.rows.slice(1, 6), pool: c.rows, word: c.word, at: c.at, len: len, role: role, age: null, year: null, approx: false, isCountry: !!c.country, before: /(?:^| )(?:before that|previously|earlier|prior to that|originally|beforehand)(?: |$)/.test(win),
        beforeMove: /(?:^| )before (?:moving|going|coming|leaving|travelling|traveling|emigrating|settling|relocating|returning|heading|sailing|migrating)(?: (?:to|in|into|back to))?$/.test(tokens.slice(Math.max(0, c.at - 4), c.at).join(" ")),
        adjPrev: !!prev && (c.at === prev.at + prev.len || (c.at === prev.at + prev.len + 1 && tokens[c.at - 1] === "and")) });
    });
    /* a place told again after a return ("left for Boston, and returned to Cork") is a stop again, which the place finder (a word once per text) does not give */
    stops.slice().forEach(function (st) {
      if (st.isCountry) return;
      var ws = st.word.split(" ");
      for (var i = st.at + st.len; i + ws.length <= tokens.length; i++) {
        if (tokens.slice(i, i + ws.length).join(" ") !== st.word) continue;
        if (!(/^(returned|back|again|home)$/.test(tokens[i - 1] || "") || /^(returned|back|again|home)$/.test(tokens[i - 2] || "") || /^(returned|back)$/.test(tokens[i - 3] || ""))) continue;
        if (stops.some(function (x) { return x.at === i; })) continue;
        stops.push({ row: st.row, alts: st.alts, pool: st.pool, word: st.word, at: i, len: ws.length, role: "move", age: null, year: null, approx: false, isCountry: false, again: true });
      }
    });
    stops.sort(function (a, b) { return a.at - b.at; });
    /* «they lived in Dreznik near Nova Gradiska»: a place after «near» that stands right after another place says where THAT place is; it is not a stop on the way */
    for (var ni = stops.length - 1; ni > 0; ni--) {
      var ns = stops[ni], np = stops[ni - 1];
      if (tokens[ns.at - 1] === "near" && !ns.isCountry && !np.isCountry && ns.at - (np.at + np.len) <= 1) { np.nearTo = ns; stops.splice(ni, 1); }   /* kept as np.nearTo: the plan anchors on the place the story pins the first one to */
    }
    /* a place told backwards ("He ended up in Perth. Before that he lived in Cork.") goes before the one told just ahead of it */
    for (var bi = 1; bi < stops.length; bi++) if (stops[bi].before && !stops[bi - 1].before) { var tmp = stops[bi]; stops[bi] = stops[bi - 1]; stops[bi - 1] = tmp; }
    /* «from Genoa to Buenos Aires via Marseille»: the place after "via" is between the two before it. «Before moving to Boston he lived in Cork»: Cork came first. */
    for (var vi = 1; vi < stops.length; vi++) if (tokens[stops[vi].at - 1] === "via" && tokens[stops[vi - 1].at - 1] !== "via") { var tv = stops[vi]; stops[vi] = stops[vi - 1]; stops[vi - 1] = tv; }
    for (var mi = 0; mi < stops.length - 1; mi++) if (stops[mi].beforeMove && !stops[mi + 1].beforeMove && !stops[mi + 1].before) { var tm = stops[mi]; stops[mi] = stops[mi + 1]; stops[mi + 1] = tm; mi++; }
    /* a place the words say they LEFT («left Senj», «emigrated from Cork», «sailed from Genoa», «set out from Zadar»), and the place it goes to («for», «to», «into») straight after */
    function leavingFrom(st) {
      var p1 = tokens[st.at - 1] || "";
      if (/^(?:left|leaving|quit|departed|departing)$/.test(p1)) return true;
      if (p1 !== "from") return false;
      for (var k = st.at - 2; k >= Math.max(sentStart(st.at), st.at - 5); k--) {
        if (/^(?:left|leaving|departed|departing|emigrated|emigrating|migrated|migrating|sailed|sailing|moved|relocated|fled|escaped|took|brought|travelled|traveled|journeyed|went|headed)$/.test(tokens[k])) return true;
        if (/^(?:out|off)$/.test(tokens[k]) && tokens[k - 1] === "set") return true;
      }
      return false;
    }
    function toNext(a, b) { var gap = tokens.slice(a.at + a.len, b.at); return gap.length <= 4 && gap.some(function (x) { return /^(?:to|for|into|towards?)$/.test(x); }) && !gap.some(function (x) { return /^(?:and|then|but|where|when|while|until|till)$/.test(x); }); }
    function cue0(st) { return /^(?:born|died|married|buried)$/.test(tokens[st.at - 1] || "") || (tokens[st.at - 1] === "in" && /^(?:born|died|married|buried)$/.test(tokens[st.at - 2] || "")); }
    /* THE YEAR A STORY GIVES BESIDE A PLACE belongs to that place: "from County Cork in Ireland in 1928", "moved to South Africa in 1942". A year
       after a place and close to it is its year; a year just before a place ("in 1942 he moved to Perth") is the next place's. A birth year is not. */
    tokens.forEach(function (w, i) {
      if (!/^(?:1[4-9][0-9]{2}|20[0-2][0-9])$/.test(w) || /^(?:born|birth|b)$/.test(tokens[i - 1] || "") || (tokens[i - 1] === "in" && tokens[i - 2] === "born")) return;
      var before = null, after = null;
      var ys0 = sentStart(i);   /* a year belongs to a place of its own sentence: «joined the Union Army in 1862. He was born in Boston in 1840.» is not Boston in 1862 */
      /* «my grandmother Ana, who died in 1990, was born in Cork»: 1990 is the death's, and Cork is where she was BORN, so a death or burial year never goes to a place that the words «born in» come between the year and */
      var deathYear = /^(?:died|dies|buried|passed|death)$/.test(tokens[i - 1] || "") || (tokens[i - 1] === "in" && /^(?:died|dies|buried|passed|death)$/.test(tokens[i - 2] || ""));
      stops.forEach(function (st) { if (sentStart(st.at) !== ys0) return; var end = st.at + st.len; if (end <= i && i - end <= 4 && (st.year == null || st.fromUntil)) before = st; if (!after && st.at > i && st.at - i <= 5 && st.year == null && !(deathYear && tokens.slice(i + 1, st.at).indexOf("born") > -1)) after = st; });
      /* «Born 1880 in Senj, died 1950 in Rijeka», «Born: 1880, Senj  Died: 1950, Rijeka»: a year right after an event word ("died 1950", "married in 1950") belongs to the place told AFTER it,
         not to the place told before the event word. «Senj 1880 - Rijeka 1950» (the year right after its place) is unchanged. */
      /* «born in Cork and died in 1990»: the death word stands AFTER the place, so 1990 is the death's and is not a year Cork was lived in. «died in Cork in 1990» (the death word before the place) is unchanged. */
      if (before && deathYear) { var dw = /^(?:died|dies|buried|passed|death)$/.test(tokens[i - 1] || "") ? i - 1 : i - 2; if (dw >= before.at + before.len) before = null; }
      /* «married Marija, who was born in Lussino, in 1905»: the comma after the birthplace closes the relative clause, so the year is the marriage's; it is not Lussino's (and not the next place's).
         «born in Lussino in 1885», with no comma, is a birth year and is not touched. */
      if (before && before.word && !before.isCountry) {
        var sTok = tokens.slice(ys0, before.at);
        if (sTok.some(function (x) { return /^(?:married|wed|wedded)$/.test(x); }) && sTok.slice(-5).indexOf("born") > -1
          && new RegExp(String(before.word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[,;)]\\s*in\\s+" + w + "(?![\\p{L}\\d])", "iu").test(typeof t === "string" ? t : "")) return;
      }
      var cue = YEAR_CUE.test(tokens[i - 1] || "") || (tokens[i - 1] === "in" && YEAR_CUE.test(tokens[i - 2] || ""));
      /* «remained in Senj until 1951 when they moved to Johannesburg»: the year is when they LEFT Senj, which is when they reached Johannesburg; it is not a year they were in Senj, nor the year they came */
      if (UNTIL_YEAR.test(tokens.slice(Math.max(0, i - 6), i).join(" ") + " ")) {
        var gone = null; stops.forEach(function (st) { if (sentStart(st.at) === ys0 && st.at + st.len <= i && i - (st.at + st.len) <= 6 && !st.isCountry) gone = st; });
        if (gone) {
          if (gone.until == null) { gone.until = Number(w); gone.untilTold = true; }
          var nxt = null; stops.forEach(function (st) { if (!nxt && st.at > i && st.at - i <= 12 && !st.isCountry && (sentStart(st.at) === ys0 || /^(?:then|afterwards)$/.test(tokens[sentStart(st.at)] || ""))) nxt = st; });   /* in the same sentence, or the next one when it opens with «Then» */
          var between = nxt ? tokens.slice(i + 1, nxt.at) : [];
          var ownYear = nxt && tokens.slice(nxt.at + nxt.len, nxt.at + nxt.len + 5).some(function (x, k) { return /^(?:1[4-9][0-9]{2}|20[0-2][0-9])$/.test(x) && sentStart(nxt.at + nxt.len + k) === ys0; });
          if (nxt && nxt.year == null && !ownYear && between.some(function (x) { return UNTIL_MOVES.test(x); }) && !between.some(function (x) { return UNTIL_LATER.test(x); })) { nxt.year = Number(w); nxt.yearTold = true; nxt.fromUntil = true; }
        }
        return;
      }
      /* «married in 1900 and left for Chicago in 1905»: the year after a marriage (or a death, a birth) is the event's, not the next place's, when a new clause (and / then / left / moved ...) stands between them; the next place keeps the year it is given */
      if ((cue || tokens.slice(Math.max(0, i - 4), i).some(function (x) { return /^(?:married|wed|wedded|born|died|buried|passed|widowed|divorced|engaged)$/.test(x); })) && !before && after && after.at - i > 3 && tokens.slice(i + 1, after.at).some(function (x) { return /^(?:and|then|but|left|moved|emigrated|migrated|went|sailed|came|settled|travelled|traveled|returned|where|when|until|till)$/.test(x); })) after = null;
      var own = (cue && after && after.at - i <= 3) ? after : (before || after);
      /* «He arrived in 1945, arriving in Brisbane»: the place the sentence repeats is not a stop of its own (it was told already), so the year goes to the stop it names. */
      if (!own) {
        var rep = null, repD = 99;
        for (var rk = ys0; rk < tokens.length && sentStart(rk) === ys0; rk++) {
          if (Math.abs(rk - i) > 5 || Math.abs(rk - i) >= repD) continue;
          stops.forEach(function (st) { if (!st.isCountry && st.year == null && String(st.word || "").split(" ")[0] === tokens[rk] && (rk < st.at || rk > st.at + st.len - 1)) { rep = st; repD = Math.abs(rk - i); } });
        }
        if (rep && (function () { var win = tokens.slice(Math.max(ys0, i - 6), i); return win.some(function (x) { return /^(?:arrived|came|reached|landed|immigrated|emigrated|settled|moved)$/.test(x); }) && !win.some(function (x) { return /^(?:born|married|wed|died|buried|baptised|baptized)$/.test(x); }); })()) own = rep;   /* only after an arrival word: «married in 1905, living in Lussino» is no arrival */
      }
      /* «came to Brisbane from Senj in 1945», «arrived in Brisbane from Senj in 1945»: the year is the arrival, in Brisbane; Senj is where he came from */
      if (own && own.at > ys0 && tokens[own.at - 1] === "from" && /^(?:arrived|came|reached|landed|immigrated|emigrated|settled|moved)$/.test(tokens.slice(ys0, own.at).filter(function (x) { return /^(?:arrived|came|reached|landed|immigrated|emigrated|settled|moved)$/.test(x); })[0] || "")) {
        var dest = null; stops.forEach(function (st) { if (st !== own && !st.isCountry && st.at < own.at && own.at - st.at <= 8 && sentStart(st.at) === ys0 && /^(?:to|in|at|into)$/.test(tokens[st.at - 1] || "")) dest = st; });
        if (dest && dest.year == null) own = dest;
      }
      /* THE DEPARTURE YEAR. «Left Senj for Winnipeg in 1951», «in 1951 he left Senj for Winnipeg», «emigrated from Cork to Boston in 1912», «left Cork in 1948 and arrived in Boston in 1951»: a year that goes with
         leaving a place is the year they left it, said as «until» that year, and (unless the next place has a year of its own) the year of the move to the next place too. The year stays on the place it was
         written beside; it is never dropped for the departure. */
      if (own && !own.isCountry && !cue0(own)) {
        var depA = leavingFrom(own) ? own : null, depB = null;
        if (!depA) { stops.forEach(function (st) { if (!depA && st !== own && st.at < own.at && sentStart(st.at) === sentStart(own.at) && !st.isCountry && leavingFrom(st) && toNext(st, own)) depA = st; }); depB = depA ? own : null; }
        else stops.forEach(function (st) { if (!depB && st.at > own.at && sentStart(st.at) === sentStart(own.at) && !st.isCountry && toNext(own, st)) depB = st; });
        if (depA) {
          if (depA.until == null) { depA.until = Number(w); depA.untilTold = true; }
          /* «In 1951 he left Senj for Winnipeg»: the year frames the whole trip, so Winnipeg has it unless it is given its own. «Left Senj in 1951 for Winnipeg»: the year is the leaving; the arrival is not told. */
          if (depB && depB !== own && i < depA.at && (depB.year == null || depB.fromUntil)) { depB.year = Number(w); depB.yearTold = true; depB.fromUntil = true; }
          if (depB === own) { own.year = Number(w); own.yearTold = true; own.fromUntil = false; return; }   /* «left Senj for Winnipeg in 1951»: the year of the move, and of leaving Senj */
          depA.year = Number(w); depA.yearTold = true;   /* the year stays on the place it was written beside, as it always did */
          return;
        }
      }
      if (own) { own.year = Number(w); own.yearTold = true; }
    });
    /* THE SUBJECTS OF THE STORY («my wife», «my mother's father»), by where they stand in the words: two people's stops are never one stop, however alike the places */
    var SUBJ, subjKey, subs = [];
    if (firstPerson && out.rel) {
      SUBJ = /\b(?:my|our)\s+(?:late\s+)?((?:(?:mother|father|mum|mom|dad)['\u2019]s\s+)?(?:(?:great|step|half)[- ])*(?:grand(?:father|mother|parent)s?|grandad|granddad|grandma|grandpa|gran|nan|nana|nonno|nonna|mother|father|mum|mom|dad|parents|brother|sister|uncle|aunt|cousin|son|daughter)|(?:(?:late|ex|first|second|third)[- ])?(?:husband|wife|partner|fianc[e\u00e9]e?|boyfriend|girlfriend))\b(?!['\u2019]s)/gi;
      subjKey = function (w) {
        w = String(w || "").toLowerCase().replace(/^(?:late|ex|first|second|third)[- ]/, "");
        if (/^(?:husband|wife|partner|fianc|boyfriend|girlfriend)/.test(w)) return "spouse";
        var gr = (/(?:great|step|half)[- ]/.exec(w) || [""])[0].replace(/ /g, "-"), side = /^(?:mother|father|mum|mom|dad)['\u2019]s\s+(mother|father|mum|mom|dad)$/.exec(w.replace(/(?:great|step|half)[- ]/g, ""));
        w = side ? "grand" + (/^(?:mother|mum|mom)$/.test(side[1]) ? "mother" : "father") : w.replace(/(?:great|step|half)[- ]/g, "");
        return gr + (/^(?:mother|mum|mom)$/.test(w) ? "mother" : /^(?:father|dad)$/.test(w) ? "father" : /^(?:grandmother|grandma|gran|nan|nana|nonna)$/.test(w) ? "grandmother" : /^(?:grandfather|grandad|granddad|grandpa|nonno)$/.test(w) ? "grandfather" : /^grandparents?$/.test(w) ? "grandparents" : w);
      };
      var sj;
      while ((sj = SUBJ.exec(t))) subs.push({ at: sj.index, key: subjKey(sj[1]), word: sj[1].toLowerCase() });
      subs.forEach(function (sb) { sb.tok = S.fold(t.slice(0, sb.at)).split(" ").filter(Boolean).length; });
    }
    /* the same place twice running is one stop: "Fiume (now Rijeka)" names it by its two names, and the year told of either is the place's */
    for (var di = stops.length - 1; di > 0; di--) {
      var d1 = stops[di], d0 = stops[di - 1];
      if (d1.row.i === d0.row.i && !d1.again && !subs.some(function (sb) { return sb.tok > d0.at && sb.tok <= d1.at; })) { if (d0.year == null && d1.year != null) { d0.year = d1.year; d0.yearTold = d1.yearTold; } stops.splice(di, 1); }
    }
    /* a country named on its way to a place in it ("to South Africa ... then to Johannesburg") is that place's country, not a stop of its own; its year goes on */
    for (var ci = stops.length - 1; ci >= 0; ci--) {
      var cs = stops[ci], nx = stops[ci + 1];
      if (cs.isCountry && nx && !nx.isCountry && nx.row.cc === cs.row.cc) { if (cs.year != null && nx.year == null) { nx.year = cs.year; nx.yearTold = true; } stops.splice(ci, 1); }
    }
    /* TWO PEOPLE IN ONE STORY: "my grandfather was born in Cork. My wife was born in Sydney." or "my husband Tom was born in Galway and my father was
       born in Cork". The story is about the teller's relation; a place told of the teller's own husband, wife or partner is theirs, kept off that
       relation's journey and given to the spouse. Only where the story has a relation to be about. */
    var spStops = [];
    function subjectClause(s, nm) {
      var re = /[.!?;\n]|,?\s(?:and|but|while)\s+(?:my|our)\b|,\s*(?:and\s+)?they\b/gi, m, more = nm ? new RegExp("^\\s*(?:he|she|" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")\\s", "i") : /^\s*(?:he|she)\s/i;   /* «…, they met in Chicago»: «they» is two people, not the one subject */
      while ((m = re.exec(s))) {
        if (!/^[.!?;\n]$/.test(m[0]) || !more.test(s.slice(m.index + 1))) return s.slice(0, m.index);
      }
      return s;
    }
    /* the first name written beside a «my …» subject: «Helen Tomasek, my father's mother, …» or «my grandmother Helen Tomasek …» */
    function subjectName(at, word) {
      var before = /(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s*,\s*$/u.exec(t.slice(Math.max(0, at - 60), at)), after = new RegExp("^(?:my|our)\\s+(?:late\\s+)?" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + "\\s*,?\\s+(\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?)", "iu").exec(t.slice(at, at + 80)), nmx = (before && before[1]) || (after && after[1]) || "", f0 = S.fold(nmx.split(" ")[0]);
      return nmx && ctx.given && ctx.given[f0] && !STOP[f0] && !MONTHS[f0] ? nmx : "";
    }
    if (firstPerson && out.rel) {
      var spre = /\b(?:my|our)\s+(?:(?:late|ex|first|second|third)[- ])?(?:husband|wife|partner|fianc[e\u00e9]e?|boyfriend|girlfriend)\b(?!['\u2019]s)(?!\s+(?:and|or)\s+(?:i|me)\b)/gi, sm0;
      while ((sm0 = spre.exec(t))) {
        var clause = subjectClause(t.slice(sm0.index));   /* «My wife was born in Cologne. She grew up there.»: a sentence that opens with a pronoun goes on about the same subject */
        var c0 = S.fold(t.slice(0, sm0.index)).split(" ").filter(Boolean).length, c1 = c0 + S.fold(clause).split(" ").filter(Boolean).length;
        stops.forEach(function (st) { if (st.at >= c0 && st.at < c1 && !st.isCountry && /^(?:born|lived|move|origin)$/.test(st.role) && spStops.indexOf(st) < 0) spStops.push(st); });
      }
      spStops.forEach(function (st) { st.of = "spouse"; });
    }
    /* THE SAME RULE FOR EVERY OTHER RELATION. The story is about the first relation it names; a place told in a clause whose subject is a different relation ("My grandfather was born in Cork. My grandmother
       was born in Leeds." or "...My parents met in Brisbane.") is that relation's, kept off the first one's journey. A clause runs to the next «my …» subject or the end of its sentence, and on over a
       sentence that opens with he, she or they. A place no clause owns stays where it was. */
    var otherStops = [], otherKin = [];
    if (firstPerson && out.rel) {
      if (subs.length > 1 && subs[0].key !== "spouse") {
        var firstKey = subs[0].key;
        subs.forEach(function (sb, si) {
          if (sb.key === firstKey || sb.key === "spouse") return;
          var nm2 = subjectName(sb.at, sb.word), seg = t.slice(sb.at, subs[si + 1] ? subs[si + 1].at : t.length), cl2 = subjectClause(seg, nm2.split(" ")[0]);
          var d0 = S.fold(t.slice(0, sb.at)).split(" ").filter(Boolean).length, d1 = d0 + S.fold(cl2).split(" ").filter(Boolean).length;
          stops.forEach(function (st) {
            if (st.at >= d0 && st.at < d1 && st.of !== "spouse" && /^(?:born|lived|move)$/.test(st.role) && otherStops.indexOf(st) < 0) {
              st.of = "other"; otherStops.push(st);
              var ok = otherKin.filter(function (k) { return k.key === sb.key; })[0] || (otherKin.push({ key: sb.key, word: sb.word, name: nm2, stops: [] }), otherKin[otherKin.length - 1]);
              ok.stops.push(st);
            }
          });
        });
        /* a name written beside another subject («Helen Tomasek, my father's mother») is that person's, not the one the story is about */
        var ownNm = subjectName(subs[0].at, subs[0].word), theirNm = subs.filter(function (x) { return x.key !== firstKey && x.key !== "spouse"; }).map(function (x) { return subjectName(x.at, x.word); }).filter(Boolean);
        if (out.givenWord && theirNm.some(function (n) { return S.fold(n.split(" ")[0]) === S.fold(String(out.givenWord).split(" ")[0]); }) && S.fold(ownNm.split(" ")[0]) !== S.fold(String(out.givenWord).split(" ")[0])) {
          var gw = ownNm.split(" ")[0], grow = gw && ctx.given && ctx.given[S.fold(gw)];
          out.givenWord = gw; out.given = grow && grow.canon ? grow.canon : gw; out.surname = ownNm.split(" ").slice(1).join(" "); out.name = ownNm;
        }
      }
    }
    /* THE SAME-NAMED PLACES, SETTLED BY THE COMPANY THEY KEEP. «Perth, Sydney and Melbourne» are Australian whichever Perth the index ranks first; a place named bare is the place itself, not the county that
       shares its name (Austin, not Austin County). A place the story qualified ("Paris, Texas") is left as the story said. */
    (function () {
      var cnt = Object.create(null), sumV = Object.create(null), own = new Map();
      stops.forEach(function (st) {
        if (st.isCountry) return; var best = Object.create(null), mine = Object.create(null), mineV = Object.create(null);
        var first = (st.pool && st.pool[0] && st.pool[0].cc) || (st.row && st.row.cc);
        (st.pool || [st.row]).forEach(function (r) { if (r && r.cc) best[r.cc] = Math.max(best[r.cc] || 0, r.v || 0); });
        Object.keys(best).forEach(function (cc) { var w = (cc === first ? 1 : 0.4) + (cc === first ? Math.min(1, Math.log10(1 + best[cc]) / 2) : 0); mine[cc] = w; mineV[cc] = best[cc]; cnt[cc] = (cnt[cc] || 0) + w; sumV[cc] = (sumV[cc] || 0) + best[cc]; });   /* the first reading counts in full, a namesake in the pool a little, and the books the Atlas holds there (Sydney, Perth and Melbourne have far more in Australia than in Canada) */
        own.set(st, { w: mine, v: mineV });
      });
      var cur0 = null;   /* what the OTHER stops say: a place is moved by its company, never by its own namesakes (Lisbon is not moved to Ohio by the Lisbon in Ohio) */
      var others = function (cc) { var o = own.get(cur0) || { w: {}, v: {} }; return (cnt[cc] || 0) - (o.w[cc] || 0); };
      var beats = function (a, b) { var o = own.get(cur0) || { w: {}, v: {} }, d = others(a) - others(b); return d > 0.01 || (Math.abs(d) <= 0.01 && ((sumV[a] || 0) - (o.v[a] || 0)) > ((sumV[b] || 0) - (o.v[b] || 0))); };
      stops.forEach(function (st) {
        if (st.isCountry || typeof st.country === "string" || !st.pool || st.pool.length < 2) return;
        cur0 = st;
        var cur = st.row, best = cur;
        var withSuffix = !cur.usual && !cur.nearPick && S.fold(String(cur.n)).indexOf(st.word + " ") === 0;   /* "Austin County" for the word "austin" */
        var exact = withSuffix ? st.pool.filter(function (r) { return r.cc === cur.cc && S.fold(String(r.n)) === st.word; })[0] : null;
        if (exact) best = exact;
        var tw = (ctx.__typed || {})[st.word], strong = (cur.v || 0) >= 50 || cur.c > 0 || cur.al || cur.exo || cur.fam || cur.usual || cur.nearPick || (tw && String(cur.n).normalize("NFC").toLowerCase() === tw);   /* a place the shelf holds well, or that came by an older name (Fiume), is not moved by its neighbours */
        if (!strong) st.pool.forEach(function (r) {
          if (r.cc !== best.cc && others(r.cc) >= 1 && beats(r.cc, best.cc) && !(rowWeight(best) - rowWeight(r) > 0.6)) {   /* a namesake far less documented than the reading is not preferred for its company (Kenmare in Kerry, not the one in Victoria, beside a Sydney) */ var ex2 = st.pool.filter(function (q) { return q.cc === r.cc && S.fold(String(q.n)) === st.word; })[0]; best = ex2 || r; }
        });
        if (best !== cur) { st.alts = st.pool.filter(function (r) { return r !== best; }).slice(0, 5); st.row = best; }
      });
    })();
    /* the story itself says which namesake («near»): no «did you mean» for the others, which the place card lists with their distances */
    stops.forEach(function (st) { if (st.nearTo && st.row && st.row.nearPick) st.alts = []; });
    var kidWords = { children: 1, kids: 1, sons: 1, daughters: 1, boys: 1, girls: 1, twins: 1 };
    (out.kidsListed || []).forEach(function (k) { if (!k.of && k.name) kidWords[S.fold(k.name)] = 1; });
    var kidNames = Object.create(null); (out.kidsListed || []).forEach(function (k) { if (!k.of && k.name) kidNames[S.fold(k.name.split(" ")[0])] = 1; }); (out.siblings || []).forEach(function (k) { if (k.name) kidNames[S.fold(k.name.split(" ")[0])] = 1; });
    { var subjK = /^\W*(?:(?:and|so|but)\s+)?[Mm]y\s+(?:(?:great|step|half|older|younger|elder|twin)[- ]*)*(?:brother|sister|uncle|aunt|aunty|cousin|father|mother|dad|mum|mom|grand[a-z]+|wife|husband|son|daughter)\s+(\p{Lu}[\p{L}'\u2019-]+)/u.exec(text); if (subjK) delete kidNames[S.fold(subjK[1])]; }   /* the one the story is about is not one of the listed */
    var groups = !me && !sought ? findGroups(tokens, starts, stops, kidWords, kidNames) : [];   /* «Ivan and Robert who all remained in Senj», «they moved»: settled once the persons are known */
    var route = stops.filter(function (x) { return x.role !== "father-from" && x.role !== "mother-from" && x.of !== "spouse" && x.of !== "other"; });
    /* ages: "when he was 3 years old he moved to Harare" gives Harare age 3; a stop with no age sits between its neighbours */
    var AGE = /(?:(?:when|by the time) (?:he|she|they|i|we) (?:was|were|turned)|aged?|at the age of|at age|by the age of|at) (\d{1,2})(?: years?(?: old)?)?(?= |$)/g, am2, ages = [];
    while ((am2 = AGE.exec(ft))) { if (/^at \d/.test(am2[0]) && /^ (?:\S+ )?(?:street|st|road|rd|avenue|ave|lane|ln|square|drive|court|terrace|place|way|park|row|hill|crescent|gardens|close)\b/.test(ft.slice(am2.index + am2[0].length))) continue; ages.push({ age: Number(am2[1]), tok: ft.slice(0, am2.index).split(" ").length - 1, end: ft.slice(0, am2.index).split(" ").length - 1 + am2[0].split(" ").length }); }
    /* AN AGE TOLD AFTER THE PLACE BELONGS TO THAT PLACE. «My dad moved to Botswana when he was 3 years old, then he moved to Salisbury»: the 3 is the age at Botswana, and the old
       rule (an age belongs to the next place after it) gave it to Salisbury, so Botswana had no age and no years, and showed every era. An age that starts within two words of a place and is
       followed by «then», «and», «but» or nothing is that place's; one followed by «he moved…», «they went…» (the «when he was 3 he moved to Harare» order) stays with the next place. */
    var AGE_AFTER_OK = /^(?:then|and|but|later|so|until|before|after|where|there|whereupon)$/, AGE_NEXT_MOVES = /^(?:he|she|they|i|we|his|her|their|moved|went|came|left|emigrated|travelled|traveled|sailed|arrived|settled|returned)$/, agesTaken = Object.create(null);
    route.forEach(function (st) {
      if (st.role === "born" || st.at == null) return;
      var endTok = st.at + String(st.word || "").split(" ").length;
      for (var k = 0; k < ages.length; k++) {
        if (agesTaken[k]) continue;
        var d = ages[k].tok - endTok; if (d < 0 || d > 2) continue;
        var nxt = tokens[ages[k].end] || "";
        if (nxt && !AGE_AFTER_OK.test(nxt) && AGE_NEXT_MOVES.test(nxt)) continue;
        if (route.some(function (o) { return o !== st && o.at >= endTok && o.at <= ages[k].tok; })) continue;
        st.age = ages[k].age; st.ageTold = true; agesTaken[k] = true; break;
      }
    });
    var au = 0, lastAt = -1;
    route.forEach(function (st) {
      if (st.role === "born") st.age = 0;
      else if (st.ageTold) { /* already read from the words just after it */ }
      else for (var k = au; k < ages.length; k++) if (!agesTaken[k] && ages[k].tok >= lastAt && ages[k].tok < st.at) { st.age = ages[k].age; au = k + 1; break; }
      lastAt = st.at;
    });
    for (var i0 = 0; i0 < route.length; i0++) {
      if (route[i0].age != null) continue;
      var a0 = i0 - 1, b0 = i0 + 1; while (b0 < route.length && route[b0].age == null) b0++;
      var from0 = a0 >= 0 && route[a0].age != null ? route[a0].age : null, to0 = b0 < route.length ? route[b0].age : null;
      if (from0 != null && to0 != null) { route[i0].age = Math.round(from0 + (to0 - from0) * (i0 - a0) / (b0 - a0)); route[i0].approx = true; }
      else if (from0 != null) { route[i0].age = from0; route[i0].approx = true; }
    }
    if (out.born != null) route.forEach(function (st) { if (st.age != null && !st.yearTold) st.year = out.born + st.age; });
    /* the place a person was born is where the journey starts, however the story came to it ("He died in Boston. He had been born in Cork.") */
    var borns = route.filter(function (x) { return x.role === "born"; });
    if (borns.length === 1 && route[0] !== borns[0]) { route.splice(route.indexOf(borns[0]), 1); route.unshift(borns[0]); stops.splice(stops.indexOf(borns[0]), 1); stops.unshift(borns[0]); }
    out.stops = stops.filter(function (x) { return x.of !== "spouse" && x.of !== "other"; }); out.route = route;
    if (route.length) {
      out.from = { row: route[0].row, alts: route[0].alts, word: route[0].word };
      out.to = route.length > 1 ? { row: route[route.length - 1].row, alts: route[route.length - 1].alts, word: route[route.length - 1].word } : null;
    } else if (spStops.length || otherStops.length) { out.from = null; out.to = null; }   /* every place told was the spouse's: the relation the story is about has none, so "from X" is not theirs */

    /* the people: the one the story is about, and the parents it names */
    var people = [];
    if (out.name || out.rel) people.push({ role: "self", rel: out.rel, name: out.name, given: out.givenWord || "", surname: out.surname || "", place: route[0] || null, unnamed: !out.name, occupation: out.occupation });
    /* «HIS MOTHER WAS ANNA AND HER FATHER WAS MARKO» in a story about a man: «her» is not him, so Marko is not his father (he is hers, and is listed as that). The sex is
       the one the story's own relation says («my father», «my gran»), else the one their given name has; where neither says, either word may be the person's. */
    var gsx = String(((ctx.given && ctx.given[S.fold(String(out.givenWord || "").split(" ")[0])]) || {}).sex || "").toLowerCase();
    var SELF_PRO = /(?:father|uncle|brother|husband|son|dad|nonno)$/.test(out.rel || "") ? "his" : /(?:mother|aunt|sister|wife|daughter|mum|mom|nonna|gran|nana)$/.test(out.rel || "") ? "her" : gsx === "m" ? "his" : gsx === "f" ? "her" : "";
    function notOwn(pro) { pro = String(pro || "").toLowerCase(); return !!SELF_PRO && (pro === "his" || pro === "her") && pro !== SELF_PRO; }
    var theirParents = [];
    function kin(which, re) {
      var all = new RegExp(re.source, re.flags + "g"), m, own = null;
      while (!own && (m = all.exec(t))) {
        var pro = m[0].split(/\s+/)[0], got = named(which, m);
        if (notOwn(pro)) { if (got) theirParents.push({ poss: pro.toLowerCase(), kin: which, name: got.name, born: null, died: null }); all.lastIndex = m.index + pro.length; }
        else if (got) own = got; else break;
      }
      return own;
    }
    function named(which, m) {
      var g = m[1] || "", sn = m[2] || "", fg = S.fold(g), fs = S.fold(sn);
      if (!g || fg === "one" || STOP[fg] || COMMON[fg] || EV_BORN.test(fg) || EV_DIED.test(fg) || EV_WED.test(fg) || EV_MOVE.test(fg) || /^(?:killed|drowned|executed|hanged|shot|lost|ill|sick|buried|single|widowed|divorced|alive|old|young|tall|short|poor|rich)$/.test(fg)) return null;
      var ok = sn && /^[\p{L}'’-]{3,}$/u.test(sn) && !STOP[fs] && !COMMON[fs] && !(ctx.given && ctx.given[fs]);
      var full = surnameAfter(t.slice(m.index + (m[2] ? m[0].lastIndexOf(g, m[0].length - m[2].length - 1) : m[0].lastIndexOf(g)) + g.length));   /* "van der Berg", "Rossi": a capitalised surname right after the name */
      var sur = full ? full.sur : ok ? cased(sn) : "";
      return { role: which, name: cased(g) + (sur ? " " + sur : ""), given: cased(g), surname: sur, presumed: false };
    }
    /* "my father was Mirko Defranceski ... his father was Mirko": when the story is about the teller's own father, "his father" is HIS father, not the teller's */
    var ABOUT_PARENT = /^(?:father|mother|grandfather|grandmother)$/.test(out.rel || ""), POSS = ABOUT_PARENT ? "his|her|their" : "his|her|their|my";
    var fa = kin("father", new RegExp("\\b(?:" + POSS + ")\\s+(?:father|dad)(?:'?s)?(?:\\s+name)?\\s+(?:was|is|named|called)\\s+([\\p{L}'\u2019-]+)(?:\\s+([\\p{L}'\u2019-]+))?", "iu"));
    var mo = kin("mother", new RegExp("\\b(?:" + POSS + ")\\s+(?:mother|mum|mom)(?:'?s)?(?:\\s+name)?\\s+(?:was|is|named|called)\\s+([\\p{L}'\u2019-]+)(?:\\s+([\\p{L}'\u2019-]+))?", "iu"));
    var fromP = stops.filter(function (x) { return x.role === "father-from"; })[0], fromM = stops.filter(function (x) { return x.role === "mother-from"; })[0];
    if (!fa && fromP) fa = { role: "father", name: "", given: "", surname: "", presumed: false };
    if (!mo && fromM) mo = { role: "mother", name: "", given: "", surname: "", presumed: false };
    var self = people[0];
    if (fa) { fa.place = fromP || null; if (!fa.surname && self && self.surname && (!self.rel || /father|mother|grand|uncle|aunt|brother|sister|ancestor|relative/.test(self.rel))) { fa.surname = self.surname; fa.presumed = true; fa.name = (fa.given ? fa.given + " " : "") + fa.surname; } people.push(fa); }
    if (mo) { mo.place = fromM || null; people.push(mo); }
    if (spouse && !people.length) people.push({ role: "self", rel: out.rel, name: "", given: "", surname: "", place: route[0] || null, unnamed: true, occupation: out.occupation });
    if (spouse) spouse.given = String(spouse.given || "").replace(/['\u2019]s$/i, "");   /* «my wife Maria's father»: the wife is Maria */
    if (spouse && people.length) people.push({ role: "spouse", name: spouse.given + (spouse.surname ? " " + spouse.surname : ""), given: spouse.given, surname: spouse.surname, place: spStops[0] || null });
    else if (spStops.length && people.length) people.push({ role: "spouse", name: "", given: "", surname: "", place: spStops[0], unnamed: true });
    out.people = people;
    /* a parent-in-law drawn as a box beside the teller's parents is not said a second time under the tree */
    if (me) lawsAll.forEach(function (l) { if (l.name) out.side = (out.side || []).filter(function (x) { return !(/(?:mother|father|mum|mom|mam|dad)[- ]in[- ]law/i.test(x.kin) && S.fold(x.name) === S.fold(l.name + (l.surname ? " " + l.surname : ""))); }); });
    if (fam) applyFamily(out, fam, ctx); else if (me) applyMe(out, me, ctx, teller); else if (sought) applyMe(out, sought, ctx, "");
    /* the parents, the birth date and «maternal / paternal», as the one sentence told them */
    (function () {
      var pl = out.people || (out.people = []), s0 = pl.filter(function (x) { return x.role === "self"; })[0];
      if (!s0 && (told.parents.length || told.born)) pl.unshift(s0 = { role: "self", rel: out.rel, name: "", given: "", surname: "", place: route[0] || null, unnamed: true });
      if (!s0) return;
      told.parents.forEach(function (x) {
        if (x.role !== "parent" && pl.some(function (q) { return q.role === x.role; })) return;
        if (!x.surname && x.role === "father" && s0.surname) { x.surname = s0.surname; x.presumed = true; x.name = x.given + " " + x.surname; }
        pl.push({ role: x.role, name: x.name, given: x.given, surname: x.surname, presumed: x.presumed, place: null, events: [] });
      });
      if (told.born) {
        s0.bornText = told.born;
        /* «was born 12 March 1880 in Zadar»: the full date is taken out of the sentence as text, and the person was left with no birth at all (28 Dec 2026). The year in it is the year of the birth, and the place the
           story put the birth in (the first stop, said «born») is its place, exactly as for «was born in 1880 in Zadar». */
        var by0 = /\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(told.born);
        if (by0 && !(s0.events || []).some(function (e) { return e.type === "born"; })) {
          var r0 = route[0], bp = r0 && r0.role === "born" && r0.row ? { row: r0.row, alts: r0.alts, word: r0.word } : null;
          (s0.events || (s0.events = [])).push({ type: "born", year: Number(by0[1]), approx: /\b(?:about|around|circa|abt|approx|c\.|ca\.)/i.test(told.born), place: bp });
        }
      }
      /* «his father Marko and mother Ana, née Babić»: the second parent, where the first is already the father on the tree */
      var both = new RegExp("\\b(?:[Hh]is|[Hh]er)\\s+father,?\\s+(\\p{Lu}[\\p{L}'\u2019-]+)(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?\\s*,?\\s+and\\s+(?:(?:his|her)\\s+)?mother,?\\s+(\\p{Lu}[\\p{L}'\u2019-]+)(?:\\s+(\\p{Lu}(?!\\p{Ll}*e\\s)[\\p{L}'\u2019-]+))??" + TK_NEE, "u").exec(typed);
      if (both && !pl.some(function (q) { return q.role === "mother"; }) && pl.some(function (q) { return q.role === "father" && q.given === both[1]; })) {
        var ms = both[3] && !/^(?:[Nn][\u00e9e]e|[Bb]orn)$/.test(both[3]) ? both[3] : "";
        pl.push({ role: "mother", name: both[2] + (ms ? " " + ms : ""), given: both[2], surname: ms, place: null, events: [] });
      }
      if (lineOf.side && /grand(?:father|mother|parent)$/.test(String(s0.rel || ""))) s0.parentSide = lineOf.side;
    })();
    if (spStops.length && !fam && !me && !sought) out.kin = (out.kin || []).concat([{ key: "S", name: spouse ? spouse.given : "", label: "your " + (/\b(?:my|our)\s+(?:(?:late|ex|first|second|third)[- ])?(wife|husband|partner)\b/i.exec(t) || [0, "partner"])[1].toLowerCase(), stops: spStops.map(function (x) { return { row: x.row, alts: x.alts, word: x.word, role: x.role, year: x.year, approx: false }; }) }]);
    if (otherKin.length && !fam && !me && !sought) out.kin = (out.kin || []).concat(otherKin.map(function (k, i) { return { key: "O" + i, name: k.name || "", label: "your " + k.key, stops: k.stops.map(function (x) { return { row: x.row, alts: x.alts, word: x.word, role: x.role, year: x.year, approx: false }; }) }; }));
    out.suggest = suggest.concat(didYouMean(typed, ctx));
    out.life = readLife(t, ctx, out);
    /* married three times and only one wife named: the others are on the tree, unnamed and said to be told; "5 children, 12 grandchildren" is a line on the card */
    if (!fam && !me && !sought) {
      var lf = out.life, pl = out.people || (out.people = []), cnt = lf.counts && Object.keys(lf.counts).length;
      if ((lf.married > 1 || cnt) && !pl.some(function (x) { return x.role === "self"; })) pl.unshift({ role: "self", rel: out.rel, name: "", given: "", surname: "", place: null, unnamed: true, occupation: out.occupation });
      var me0 = pl.filter(function (x) { return x.role === "self"; })[0];
      if (me0 && cnt) me0.counts = lf.counts;
      /* «MY GRANDPARENTS HAD SIX CHILDREN»: a couple told by the word for them and by nothing else is two boxes, not one nameless «person in the story». The first stands as the story's person, the other
         beside them as the partner not named; the six children are told and not named, which the card says. Only a story with no relation of its own and no name written after the word. */
      var pairM = me0 && !out.rel && !me0.rel && !me0.name && !me0.me && !out.name && cnt && /\b(?:[Mm]y|[Oo]ur)\s+(?:late\s+)?((?:great[- ]+)*)(grandparents|parents)\b(?!\s*,?\s+(?:were\s+|are\s+|and\s+)?\p{Lu})/u.exec(t);
      if (pairM && !/\b(?:my|our)\s+(?:great[- ]+)*(?:grand)?(?:father|mother|dad|mum|mom)\b/i.test(t) && !pl.some(function (x) { return x.role === "spouse"; })) {
        var gg = (pairM[1] || "").toLowerCase().replace(/[\s-]+/g, "-"), one = /^grand/.test(pairM[2]) ? "grandfather" : "father", two = /^grand/.test(pairM[2]) ? "grandmother" : "mother";
        me0.rel = gg + one;
        pl.push({ role: "spouse", name: "", given: "", surname: "", place: null, unnamed: true, told: true, label: "your " + gg.replace(/-/g, " ") + two + " (not named)" });
      }
      if (lf.married > 1) {
        var word = /\b(?:wife|wives)\b/i.test(t) ? "wife" : /\bhusbands?\b/i.test(t) ? "husband" : "spouse", have = pl.filter(function (x) { return x.role === "spouse"; }).length, ORD = ["", "first", "second", "third", "fourth", "fifth"];
        for (var mk = have + 1; mk <= lf.married; mk++) pl.push({ role: "spouse", name: "", given: "", surname: "", place: null, unnamed: true, told: true, label: (have ? "another " : (ORD[mk] || mk + "th") + " ") + word + " (not named)" });
      }
    }
    /* EVERYONE NAMED BY WHAT THEY ARE TO SOMEONE: "his father Mate, born in 1872", "her mother Kari", "my brother Jirjis", "Ana's prayer book" is not one.
       Told by the words of the story ("her father"), never worked out into a tree: the person the pronoun means can be anyone. The one exception is a
       story with no "my" at all (a life told in the third person), where the first "his/her father" and "mother" are the person's own parents. */
    out.others = apposed(t, ctx);
    theirParents.forEach(function (o) {
      var first = S.fold(o.name.split(" ")[0]), same = function (q) { return S.fold(String(q.name || "").split(" ")[0]) === first; };
      if (!out.others.some(same) && !(out.people || []).some(same)) out.others.push(o);
    });
    if (side.list.length) {
      /* the story's own person is the parent the step-relative was told through («my dad's stepfather»), when the family reading is about that parent */
      var vp = side.list.map(function (o) { return /(?:dad|father)['\u2019]s$/.test(o.poss) ? "father" : /(?:mum|mom|mother)['\u2019]s$/.test(o.poss) ? "mother" : ""; }).filter(Boolean)[0];
      var sf = (out.people || []).filter(function (x) { return x.role === "self"; })[0];
      if (vp && fam && fam.subject === (vp === "father" ? "F" : "M")) { out.rel = vp; if (sf) sf.rel = vp; }
      applySide(out, side.list, ctx);
    }
    namedGrandparents(out, typed, ctx);
    ((fam && fam.also) || []).forEach(function (o) {
      var at = out.others.filter(function (x) { return o.name && x.kin === o.kin && S.fold(String(x.name).split(" ")[0]) === S.fold(o.name); })[0];
      if (at) { if (at.born == null) at.born = o.born; if (at.died == null) at.died = o.died; } else out.others.push(o);
    });
    /* «my dad met my mum Rosa»: in a story about the one parent, the other stands beside them as the wife or husband, and is not listed again */
    (function () {
      var me = (out.people || []).filter(function (x) { return x.role === "self"; })[0], other = me && me.rel === "father" ? "mother" : me && me.rel === "mother" ? "father" : "";
      if (!other) return;
      out.others = (out.others || []).filter(function (o) {
        if (!o.name || o.kin !== other || !/^(?:my|our)$/.test(o.poss)) return true;
        var first = S.fold(o.name.split(" ")[0]);
        return !(out.people || []).some(function (pe) { return pe.role === "spouse" && S.fold(String(pe.name || "").split(" ")[0]) === first; });
      });
    })();
    /* the children the story lists: "also named in the story", as somebody's child */
    /* «they had 3 children, Robert, Ada and Ivan. Ivan was my father»: the other two are the father's brother and sister (sex is not guessed from a name), not "their child" only */
    var parentListed = (out.people || []).filter(function (pe) { return (pe.role === "father" || pe.role === "mother") && pe.name && (out.kidsListed || []).some(function (k) { return !k.of && S.fold(k.name) === S.fold(pe.name.split(" ")[0]); }); })[0];
    if (parentListed) (out.kidsListed || []).forEach(function (k) { if (!k.of && S.fold(k.name) !== S.fold(parentListed.name.split(" ")[0])) { k.poss = "your " + parentListed.role + "'s"; k.kin = "brother or sister"; } });
    (out.kidsListed || []).forEach(function (k) { if (!k.of && !out.others.some(function (o) { return S.fold(o.name) === S.fold(k.name); }) && !(out.people || []).some(function (pe) { return S.fold(pe.name || "").split(" ")[0] === S.fold(k.name); })) out.others.push({ poss: k.poss, kin: k.kin, name: k.name, born: null, died: null }); });
    var own = (out.kidsListed || []).filter(function (k) { return !k.of; }), allOne = own.length && own.every(function (k) { return k.kin === own[0].kin; }) ? own[0].kin : "child";
    for (var un = 0; un < (out.kidsUnnamed || 0) && un < 12; un++) out.others.push({ poss: own[0] && own[0].poss || "", kin: allOne, name: "", born: null, died: null });
    oneOfFamily(out, t);
    unnamedChildren(out, t);
    childrenUnder(out, t);
    countedSiblings(out, t);
    toldAlive(out, t);
    if (!fam && !me && !sought) ownEvents(out, t, ctx);
    if (groups.length) applyGroups(out, groups, !!fam);
    namedSpouses(out, typed, ctx);
    namedOthers(out, typed, ctx);
    /* nor is the teller's own mother or father, once drawn: «married my mother Rosa» put her in her box and under «also named» too */
    out.others = out.others.filter(function (o) {
      if (!o.name || !/^(?:my|our)$/.test(o.poss)) return true;
      var first = S.fold(o.name.split(" ")[0]);
      return !(out.people || []).some(function (pe) { return (/^(?:mother|father)$/.test(o.kin) ? pe.role === o.kin : pe.role === "self" && pe.rel === o.kin) && S.fold(String(pe.name || "").split(" ")[0]) === first; });
    });
    /* a wife or husband already in a box is not listed a second time under «also named» */
    out.others = out.others.filter(function (o) {
      if (!o.name || !/^(?:spouse|wife|husband)$/.test(o.kin)) return true;
      var on = S.fold(o.name);
      return !(out.people || []).some(function (pe) { var pn = S.fold(pe.name || ""); return (pe.role === "spouse" || /^(?:great[- ])*grand(?:father|mother)$/.test(pe.role)) && pn && (pn === on || pn.indexOf(on + " ") === 0 || on.indexOf(pn + " ") === 0); });
    });
    /* «twins Anna Novak and Maria Novak»: the second twin is named too */
    var tw = /\btwins?,?\s+(\p{Lu}[\p{Ll}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)\s+(?:and|&)\s+(\p{Lu}[\p{Ll}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)/u.exec(t);
    if (tw) [tw[1], tw[2]].forEach(function (nm) { var f = S.fold(nm.split(" ")[0]); if (!STOP[f] && !MONTHS[f] && !out.others.some(function (o) { return S.fold(o.name.split(" ")[0]) === f; }) && !(out.people || []).some(function (pe) { return S.fold(String(pe.name || "").split(" ")[0]) === f; })) out.others.push({ poss: "", kin: "twin", name: nm, born: null, died: null }); });
    if (!firstPerson && out.others.length) {
      var selfP = (out.people || []).filter(function (x) { return x.role === "self"; })[0];
      if (selfP) ["father", "mother"].forEach(function (k) {
        var o = out.others.filter(function (x) { return x.kin === k && /^(?:his|her|their)$/.test(x.poss) && !notOwn(x.poss); })[0];
        if (!o || (out.people || []).some(function (x) { return x.role === k; })) return;
        var evs = []; if (o.born != null) evs.push({ type: "born", year: o.born, place: null }); if (o.died != null) evs.push({ type: "died", year: o.died, place: null });
        out.people.push({ role: k, name: o.name, given: o.name.split(" ")[0], surname: o.name.split(" ").slice(1).join(" "), place: null, events: evs, presumed: false });
        o.inTree = true;
      });
    }
    /* EVERY PLACE THE STORY NAMES. A long story names places in sentences the reading of who-went-where does not follow ("the family went down to
       Christiania and sailed to New York, then west by rail to Duluth"). None of them is thrown away: what no person's route took is kept as "also named
       in the story", for the map and the records, attributed to nobody. A place in a "whose grandfather came from X" clause is somebody else's, so it is left out. */
    (function () {
      var usedW = Object.create(null), usedI = Object.create(null), usedLand = Object.create(null), extra = [];
      function use(st) { if (!st) return; if (st.row && st.row.cc && !st.isCountry && !st.row.country) usedLand[st.row.cc] = 1; if (st.word) usedW[st.word] = 1; if (typeof st.country === "string") usedW[st.country] = 1; if (st.row && st.row.i != null) usedI[st.row.i] = 1; }
      (out.stops || []).forEach(use); (out.route || []).forEach(use); (out.people || []).forEach(function (pe) { use(pe.place); });
      (out.kin || []).forEach(function (k) { (k.stops || []).forEach(use); });
      var nameSet = Object.create(null);   /* a word that is part of someone's name, or the story's own surname, is not a place named in passing */
      [out.name, out.surname, out.given, out.givenWord, teller].concat((out.people || []).map(function (pe) { return pe.name; }), (out.kin || []).map(function (k) { return k.name; })).forEach(function (n) { String(n || "").split(/\s+/).forEach(function (w) { if (w) nameSet[S.fold(w)] = 1; }); });
      Object.keys(nameW || {}).forEach(function (w) { nameSet[w] = 1; });
      rolesFor.forEach(function (x) {
        if (nameSet[x.c.word] || Object.keys(usedW).some(function (k) { return k !== x.c.word && (" " + k + " ").indexOf(" " + x.c.word + " ") > -1; })) return;   /* the short name of a place already told ("Rukavac" in "Gornji Rukavac") */
        var c = x.c, r0 = c.rows && c.rows[0]; if (!r0 || usedW[c.word] || usedI[r0.i]) return;
        if (c.country && usedLand[c.country]) return;   /* «born in Split, Croatia»: the country of a town already told is that town\u2019s, not another place named */
        var win = tokens.slice(Math.max(0, c.at - 9), c.at).join(" ");
        if (/(?:^| )(?:whose|whos|who s)(?: |$)/.test(win)) return;
        usedI[r0.i] = 1;
        extra.push({ row: r0, alts: c.rows.slice(1, 6), word: c.word, role: "mention", year: null, approx: false });
      });
      if (extra.length) (out.kin || (out.kin = [])).push({ key: "X", name: "", label: "also named in the story", stops: extra });
    })();
    bindNamed(out, typed);
    markSaid(out, typed);
    sibSaid(out);
    if (god.list.length) out.godparents = godLabels(out, god.list);
    return out;
  }

  /* A NAME TOLD BESIDE WHAT THE PERSON IS ("His daughter, Anna Petrov, my grandmother, was born in 1921") IS THAT PERSON. The name was kept under "also named in the story" while the
     grandmother's own box said "Name not given". The two are one person when the name is written next to the same relation as the unnamed box ("Anna Petrov, my grandmother"), or
     when exactly one unnamed box shares the year of birth the name was told with. Nothing is bound on a guess: two candidates, or none, leave the name where it was. */
  function bindNamed(out, typed) {
    if (!out || !out.others || !out.others.length || !out.people) return;
    var KINW2 = /^(?:great[- ])*grand(?:father|mother)$|^(?:father|mother|uncle|aunt|brother|sister|son|daughter|wife|husband)$/;
    function kinOf(pe) { var r = String(pe.rel || "").replace(/^your\s+/, ""); if (r) return S.fold(r); var k = String(pe.role || ""); return /^(?:grandfather|grandmother|father|mother)$/.test(k) ? k : ""; }
    function unnamed(pe) { return !pe.name && pe.role !== "spouse" && !pe.me; }
    out.others = out.others.filter(function (o) {
      if (!o.name || o.inTree) return true;
      var esc = String(o.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), at = new RegExp(esc + "\\s*,?\\s*(?:my|our)\\s+((?:great[- ])*grand(?:father|mother)|father|mother|uncle|aunt|brother|sister|wife|husband)\\b", "i").exec(typed || "");
      var cands = (out.people || []).filter(unnamed);
      var pick = null;
      if (at) { var want = S.fold(at[1]); var w = cands.filter(function (pe) { return kinOf(pe) === want; }); if (w.length === 1) pick = w[0]; }
      if (!pick && o.born != null) { var by = cands.filter(function (pe) { return (pe.events || []).some(function (e) { return e.type === "born" && e.year === o.born; }); }); if (by.length === 1) pick = by[0]; }
      if (!pick) return true;
      var parts = String(o.name).split(/\s+/);
      pick.name = o.name; pick.given = parts[0]; pick.surname = parts.slice(1).join(" "); pick.unnamed = false;
      return false;
    });
  }
  /* ---- THE FAMILY AS TOLD ----------------------------------------------------------------------------------------------
     "my father is Mirko from Senj, he moved to Crikvenica then Harare ... he married my mother Elena in 1975 in Johannesburg and died in 2026
     in Brisbane. His mother was Milica born in London in 1928 and father was Mirko born in Beijing in 1914. His father's father was Stipe."
     is a family, not one journey. This reads it sentence by sentence: who each person is (by their path from the teller: "FM" is the father's
     mother), and for each the events told of them: born, died, married, where they started and where they moved, each with the year and place
     it was given with. "his" is the person the story is about; "my" is the teller. Nothing is read that was not said. It stands down (returns
     null) unless two or more people are named, so a one-person story is still read by parseStory alone. */
  var CONNECT = /^(and|or|but|then|so|is|was|are|were|my|his|her|their|our|the|a|an|of|in|to|from|who|that|we|i)$/i;
  /* "my mother Elena who's grandfather was from Argentina": the words after "who's grandfather" are about HER grandfather, not about her.
     Returns the text about the person themselves, and what is told of the relative (with the word that names them), if any. */
  var OF_RELATIVE = /\b(?:who(?:['\u2019]?s|se)|whose)\s+((?:(?:great|step)[- ]?)*(?:grand)?(?:father|mother|dad|mum|mom|parents?|ancestors?|family|people))\b/i;
  function cutRelative(rest) {
    var m = OF_RELATIVE.exec(String(rest || ""));
    if (!m) return { own: rest, rel: null, word: "" };
    return { own: rest.slice(0, m.index), rel: rest.slice(m.index + m[0].length), word: m[1].toLowerCase() };
  }
  /* «his grandfather was Luka and his grandmother was Barbara»: the naming clause, up to the next parent told of */
  var GRAND_CLAUSE = /(?:(?:,|\band\b|\bbut\b)\s*)?\b(?:my|our|his|her|their)\s+(?:great[- ]+)*grand(?:father|mother|pa|ma|dad)\s+(?:was|is|named|called)\b[\s\S]*?(?=(?:,|\band\b|\bbut\b)\s*(?:my|our|his|her|their)\s+(?:father|dad|mother|mum|mom)\b|$)/gi;
  /* THE GRANDPARENTS A STORY NAMES. In a story about «my father», «his grandfather» stands above his parents (which side is not said, so none is chosen). Any other
     grandparent named and not on the tree is kept under «also named»: a person the story names is never dropped. */
  function namedGrandparents(out, typed, ctx) {
    var re = /\b(my|our|his|her|their)\s+((?:great[- ]+)*)(grand(?:father|mother|pa|ma|dad))\s+(?:(?:was|is)\s+(?:(?:named|called)\s+)?|(?:named|called)\s+)([\p{L}'\u2019-]{2,})(?:(\s+)([\p{L}'\u2019-]{2,}))?/giu, m, n = 0;
    function isName(w, first) {
      var f = S.fold(w);
      if (!w || STOP[f] || COMMON[f] || OCC[f] || MONTHS[f] || EV_BORN.test(f) || EV_DIED.test(f) || EV_WED.test(f) || EV_MOVE.test(f) || KINW.test(f)) return false;
      return !first || /^\p{Lu}/u.test(w) || !!(ctx.given && S.givenIn(w, ctx.given, ctx.skip).length);
    }
    while ((m = re.exec(typed))) {
      var given = m[4]; if (!isName(given, true)) continue;
      var end = m.index + m[0].length, sur = m[6] || "";
      if (sur && !(isName(sur) && (/^\p{Lu}/u.test(sur) || /^\s*(?:[,.;!?]|$|(?:and|but)\b)/i.test(typed.slice(end))))) { end -= sur.length; sur = ""; }
      var poss = m[1].toLowerCase(), word = (m[2] ? m[2].toLowerCase().replace(/ +/g, "-") : "") + (/ma|mother/i.test(m[3]) ? "grandmother" : "grandfather"), role = word.slice(word.lastIndexOf("grand"));
      var name = cased(given) + (sur ? " " + cased(sur) : ""), first = S.fold(given);
      var same = function (q) { return S.fold(String(q.name || "").split(" ")[0]) === first; };
      var people = out.people || (out.people = []), me = people.filter(function (x) { return x.role === "self"; })[0];
      if (people.some(function (q) { return same(q) && (q.role === role || (q.role === "self" && q.rel === word)); })) continue;
      var clause = typed.slice(end).split(/[.!?;\n]|(?:,\s*)?\b(?:and|but)\s+(?:my|our|his|her|their)\b/i)[0], e = clause.trim() ? readEvents(clause, ctx) : null;
      var evs = []; if (e) ["born", "married", "died"].forEach(function (k) { if (e[k] && (e[k].year != null || e[k].place)) evs.push({ type: k, year: e[k].year, place: e[k].place }); });
      var above = !!me && !me.me && !me.sought && word === role && ((poss === "his" && me.rel === "father") || (poss === "her" && me.rel === "mother"));
      if (above) {
        people.push({ role: role, rel: "", name: name, given: cased(given), surname: sur ? cased(sur) : "", presumed: false, place: e ? (e.born && e.born.place) || e.origin : null, events: evs, label: "your " + me.rel + "\u2019s " + word, key: "G" + (++n) });
        out.others = (out.others || []).filter(function (o) { return !(same(o) && /grand/.test(o.kin)); });
      } else if (!(out.others || (out.others = [])).some(function (o) { return same(o) && o.kin === word; })) {
        out.others.push({ poss: poss === "our" ? "my" : poss, kin: word, name: name, born: e && e.born ? e.born.year : null, died: e && e.died ? e.died.year : null });
      }
    }
  }
  var KIN_STEP = { father: "F", dad: "F", mother: "M", mum: "M", mom: "M" };
  /* WHAT IS SAID OF A GRANDPARENT, OR OF SOMEONE BY NAME. A year of birth said in a plain sentence must show. «My grandfather Pavo was born in 1924» and «Pavo was
     born in 1924» were not read at all, or went to whoever was told of last. */
  var GRAND_SAID = /^\W*(?:(?:and|also|but|so|now|then)\s+)?my\s+(grand[- ]?(?:father|mother|dad|ma|pa|mum|mom)|grand?dad|grandma|granny)(?![\p{L}'’])(?:\s*,)?/iu;
  var FACT_VERB = /\b(?:born|died|passed|was|came|comes|moved|lived|married|worked|from|went|arrived|left|emigrated)\b/i;
  var NAMED_FIRST = /^\W*(?:(?:and|also|but|so|then)\s+)?([\p{L}'’-]{2,})(?:\s+[\p{L}'’-]{2,})?\s*,?\s+(?:(?:was|is|came|comes|moved|lived|married|worked|went|arrived|left|emigrated)\b|born\b|died\b|passed\b)/iu;
  /* «my grandfather pavo was born in 1924» -> { sex (the tree's F or M), name: "pavo", fact: "was born in 1924", tail: what follows about someone else }; null when it only names them */
  var GREAT_SAID = /^\W*(?:(?:and|also|but|so|then)\s+)?my\s+((?:great[- ]*)+)grand[- ]?(father|mother|dad|pa|ma)(?![\p{L}'\u2019])(?:\s*,)?/iu;
  /* «my great great grandfather Lovro was born in 1870» -> { depth: 4, sex: "F", name: "Lovro", fact: "was born in 1870" } */
  function greatSaid(sent, isName) {
    var m = GREAT_SAID.exec(sent); if (!m) return null;
    var rest = sent.slice(m[0].length), name = "", nm = /^\s*(?:(?:(?:was|is)\s+)?(?:named|called)\s+|(?:was|is)\s+)?([\p{L}'\u2019-]{2,})/iu.exec(rest);
    if (nm && !FACT_VERB.test(nm[1]) && isName(nm[1])) {
      name = nm[1]; rest = rest.slice(nm[0].length);
      var sur = /^\s+(\p{Lu}[\p{L}'\u2019-]+)/u.exec(rest);
      if (sur && !FACT_VERB.test(sur[1])) { name += " " + sur[1]; rest = rest.slice(sur[0].length); }
    }
    var cut = /(?:,|;|\band\b|\bbut\b)\s*(?=(?:my|their)\s+)/i.exec(rest);
    return { depth: 2 + (m[1].match(/great/gi) || []).length, sex: /^(?:mother|ma)$/i.test(m[2]) ? "M" : "F", name: name, fact: (cut ? rest.slice(0, cut.index) : rest).replace(/^\s*,\s*/, " ") };
  }
  /* the card's own words for how far up: «great-great-grandfather» */
  function ancestorWord(depth, male) { return (depth > 2 ? depth - 2 > 2 ? (depth - 2) + "x-great-" : new Array(depth - 1).join("great-") : "") + (male ? "grandfather" : "grandmother"); }
  function grandSaid(sent, isName) {
    var m = GRAND_SAID.exec(sent); if (!m) return null;
    var rest = sent.slice(m[0].length), name = "", nm = /^\s*(?:(?:(?:was|is)\s+)?(?:named|called)\s+|(?:was|is)\s+)?([\p{L}'’-]{2,})/iu.exec(rest);
    if (nm && !FACT_VERB.test(nm[1]) && isName(nm[1])) {
      name = nm[1]; rest = rest.slice(nm[0].length);
      var sur = /^\s+([\p{L}'’-]{2,})(?=\s*,?\s+(?:was|is|born|died|came|moved|lived)\b)/iu.exec(rest);
      if (sur && !FACT_VERB.test(sur[1])) rest = rest.slice(sur[0].length);
    }
    var cut = /(?:,|;|\band\b|\bbut\b)\s*(?=(?:my|his|her|their)\s+)/i.exec(rest), fact = (cut ? rest.slice(0, cut.index) : rest).replace(/^\s*,\s*/, " ");
    if (!FACT_VERB.test(fact)) return null;
    return { sex: /(?:mother|ma|mum|mom|granny)$/i.test(m[1]) ? "M" : "F", name: name, fact: fact, tail: cut ? rest.slice(cut.index + cut[0].length) : "" };
  }
  /* «... and married my mum in 1971»: an event named once with nothing and again with its year keeps the year */
  function fillEvent(a, b) { if (!a) return b; if (!b) return a; if (a.year == null && b.year != null) a.year = b.year; if (!a.place && b.place) a.place = b.place; if (!a.spouse && b.spouse) a.spouse = b.spouse; if (!a.cause && b.cause) a.cause = b.cause; return a; }
  /* Of the people with one first name, the one a sentence can mean: for a birth or a death, the only one with none told yet (the father's year is known, so «Pavo was born in
     1924» is the other Pavo); else the one told of last. Nobody, when each already has one. */
  function whichNamed(keys, fact, has, hist) {
    var what = /\bborn\b/i.test(fact) ? "born" : /\b(?:died|passed\s+away)\b/i.test(fact) ? "died" : "";
    if (what) keys = keys.filter(function (k) { return !has(k, what); });
    if (keys.length < 2) return keys[0] || null;
    for (var i = hist.length - 1; i >= 0; i--) if (keys.indexOf(hist[i]) > -1) return hist[i];
    return keys[0];
  }
  var KIN_NOUN = { F: "father", M: "mother" };
  var INTRO = /(?:\b(my|his|her|their)\s+)?\b((?:(?:father|dad|mother|mum|mom)(?:'?s)?\s+)*(?:father|dad|mother|mum|mom))(?:'?s)?\s+(?:name\s+)?(?:was|is|named|called)\s+(?:(?:also|too)\s+)?(?:(?:named|called)\s+)?([\p{L}'’-]+)/giu;
  var EV_BORN = /^(born|birth)$/, EV_DIED = /^(died|dies|passed|deceased|buried|murdered|killed)$/, EV_WED = /^(married|wed|wedded|weds)$/;
  var EV_MOVE = /^(moved|move|went|followed|emigrated|migrated|relocated|settled|came|arrived|lived|living|returned|then|travelled|traveled|sailed|left)$/;
  var EV_CAUSE = /^(frmo|fro|from|due|after|of|with|because)$/;

  function stepsOf(words) {
    return words.split(/\s+/).map(function (w) { w = w.toLowerCase(); if (!KIN_STEP[w]) w = w.replace(/'?s$/, ""); return KIN_STEP[w] || ""; }).join("");
  }
  function chainLabel(rel) { return rel.split("").map(function (c) { return KIN_NOUN[c]; }).join("'s "); }

  var LINE_OF = /\b(?:long\s+line\s+of|line\s+of\s+\p{L}+|originally\s+(?:came|cam|from)|family\s+(?:line|were|was)\s+from)\b/iu;
  /* What one person's stretch of the story says of them. Returns {origin, born:{year,place}, died:{year,place,cause}, married:{year,place,spouse}, moves:[{place,year}]}. */
  /* a word the index holds as a US state (indiana, ohio): «then Gary Indiana» is a town and its state, though Gary is also a given name */
  function usStateWord(ctx, w) { var r = ctx && ctx.map && w ? ctx.map[w] : null; return !!r && r.length > 0 && r.every(function (q) { return q.cc === "US"; }) && r.some(function (q) { return S.fold(q.n) === w && (q.v || 0) >= 500; }); }
  function readEvents(text, ctx, opt) {
    var out = { origin: null, born: null, died: null, married: null, met: null, moves: [] };
    text = dyingAsDied(String(text || "").replace(/\b(left|leaving|sailed|departed|emigrated)\b([^.!?]{0,40}?)\bfor\s+(?=\p{Lu})/gu, "$1$2to "));
    var ft = S.fold(text).split(" ").filter(Boolean); if (!ft.length) return out;
    /* a sentence kept whole opens with the person's own name («ann was ...»), which is set aside first */
    var own = opt && opt.who ? text.replace(new RegExp("^\\W*(?:(?:and|but|also)\\s+)?" + trEsc(opt.who) + "(?:\\s+[\\p{L}'\u2019-]+)??(?=\\s*,?\\s+(?:was|is|of)(?![\\p{L}]))", "iu"), "") : text;
    var nat = NAT_READ.exec(own), natIn = nat && DEMONYM[S.fold(nat[1])];
    if (natIn) out.nat = { word: cased(nat[1].toLowerCase()), country: natIn };
    var gv = ctx.given ? S.givenIn(text, ctx.given, ctx.skip) : [], gset = Object.create(null); gv.forEach(function (g) { gset[g.word] = 1; });
    var cands = withCountryHints(S.candidates(text, ctx.map, ctx.skip), ft, ctx), atMap = Object.create(null), ci = capInfo(text, ft);
    if (ctx.__rank) cands.forEach(function (c) { var rk = ctx.__rank[c.word]; if (rk && rk.length === c.rows.length && c.rows.every(function (r) { return rk.indexOf(r) > -1; })) c.rows = rk.slice(); });
    cands = withCountries(cands, ft, ctx, gset);   /* "born in Israel": a country is a place a person was born in */
    cands.forEach(function (c) {
      var p1 = ft[c.at - 1] || "", role = PLACE_BEFORE[p1] || "";
      if (notPlace(c, ft, ci, ctx)) return;
      if (/^(?:married|wed|wedded|marry)$/.test(p1) || (p1 === "to" && /^(?:married|wed|wedded|engaged)$/.test(ft[c.at - 2] || ""))) return;   /* "married to Milica": a person */
      if (KINW.test(p1) && c.word.indexOf(" ") < 0 && ci.capAt[c.at] && ci.capAt[c.at].cap) return;                                              /* "his mother Nora": a person */
      var one = c.word.indexOf(" ") < 0;
      var bornThere = /^(?:in|at|near)$/.test(p1) && (/^(?:born|died|lived|lives|live|living|buried|settled|baptised|baptized)$/.test(ft[c.at - 2] || "") || (/^(?:1[5-9]|20)\d\d$/.test(ft[c.at - 2] || "") && /\b(?:born|died|passed|moved|married|met)\b/.test(ft.slice(Math.max(0, c.at - 6), c.at - 2).join(" "))));
      if ((gset[c.word] && !role && !bornThere && !(one && /^(?:then|and|via)$/.test(p1) && usStateWord(ctx, ft[c.at + 1]))) || (one && (STOP[c.word] || COMMON[c.word] || REL.test(c.word) || EV_BORN.test(c.word) || EV_DIED.test(c.word) || EV_WED.test(c.word) || EV_MOVE.test(c.word) || EV_CAUSE.test(c.word)))) return;
      atMap[c.at] = c;
    });
    /* "Senj Croatia", "Cork, Ireland": a country written right after a place says which place was meant; it is not a second place */
    var ats = Object.keys(atMap).map(Number).sort(function (a, b) { return a - b; });
    ats.forEach(function (at, j) {
      var c = atMap[at], pv = j ? atMap[ats[j - 1]] : null;
      if (!c || !c.country || !pv || pv.country) return;
      var pl = pv.word.split(" ").length;
      if (ats[j - 1] + pl !== at && !(ats[j - 1] + pl + 1 === at && /^(?:in|of)$/.test(ft[at - 1] || ""))) return;
      var cc = c.rows[0] && c.rows[0].cc, hit = pv.rows.filter(function (r) { return r.cc === cc; });
      if (!hit.length) return;
      pv.rows = hit.concat(pv.rows.filter(function (r) { return r.cc !== cc; }));
      delete atMap[at];
    });
    var mode = "origin", pending = null, preYear = null, pendAge = null, untilNext = null, untilLater = false;
    function place(c) { return { row: c.rows[0], alts: c.rows.slice(1, 6), word: c.word }; }
    /* a place the words say they LEFT: «left Senj», «emigrated from Cork», «set out from Zadar». The year told with it is the year of leaving, kept as «until» (and as the year of the next place unless that has its own). */
    function departs(at) {
      var p1 = ft[at - 1] || "";
      if (/^(?:left|leaving|quit|departed|departing)$/.test(p1)) return true;
      if (p1 !== "from") return false;
      for (var k = at - 2; k >= Math.max(0, at - 5); k--) {
        if (/^(?:left|leaving|departed|departing|emigrated|emigrating|migrated|migrating|sailed|sailing|moved|relocated|fled|escaped|took|brought|travelled|traveled|journeyed|went|headed)$/.test(ft[k])) return true;
        if (/^(?:out|off)$/.test(ft[k]) && ft[k - 1] === "set") return true;
      }
      return false;
    }
    for (var i = 0; i < ft.length; i++) {
      var tk = ft[i], c = atMap[i];
      if (!c && (tk === "hometown" || (tk === "home" && ft[i + 1] === "town") || (tk === "birthplace"))) { mode = "origin"; continue; }
      if (EV_BORN.test(tk)) { mode = "born"; out.born = out.born || { year: null, place: null }; continue; }
      if (EV_DIED.test(tk)) { mode = "died"; out.died = out.died || { year: null, place: null, cause: "" }; continue; }
      if (EV_WED.test(tk)) { mode = "married"; out.married = out.married || { year: null, place: null, spouse: "" }; continue; }
      /* «he met my mother in Cork in 1936»: where and when they met, which is not where he is from */
      if (opt && opt.met && tk === "met" && !c) { mode = "met"; if (!out.met) { out.met = { year: preYear, place: null }; preYear = null; } continue; }
      if (mode === "met" && tk === "from") { mode = "origin"; continue; }
      if (tk === "from" && mode === "died" && out.died.year != null && /^(?:was|is|were)$/.test(ft[i - 1] || "")) { mode = "origin"; continue; }
      if (untilNext != null && UNTIL_LATER.test(tk)) untilLater = true;
      if (EV_MOVE.test(tk) && !c) { if (mode !== "move") { mode = "move"; pending = preYear; preYear = null; } continue; }   /* "by 1955 they were living in Salisbury": the year came before the verb */
      if (mode === "died" && EV_CAUSE.test(tk) && (out.died.place || out.died.year != null)) { out.died.cause = ft.slice(i + 1).join(" "); break; }
      if (/^(1[4-9][0-9]{2}|20[0-2][0-9])$/.test(tk)) {
        var y = Number(tk);
        /* «lived in Senj until 1951 when they moved to Johannesburg»: the year they left Senj, and the year they reached the next place unless that has a year of its own or is «later» */
        if (mode === "move" && out.moves.length && UNTIL_YEAR.test(ft.slice(Math.max(0, i - 6), i).join(" ") + " ")) {
          var lastMove = out.moves[out.moves.length - 1]; if (lastMove.until == null) lastMove.until = y;
          untilNext = y; untilLater = false; continue;
        }
        /* «was in Rijeka till 1964 when he emigrated to Toronto»: the place they began in is the one they left that year; a person told this way carries the same «until» as one told in a group */
        if (mode !== "move" && mode !== "born" && mode !== "died" && mode !== "married" && mode !== "met" && out.origin && out.origin.until == null && UNTIL_YEAR.test(ft.slice(Math.max(0, i - 6), i).join(" ") + " ")) out.origin.until = y;
        if (mode === "move" && out.moves.length && out.moves[out.moves.length - 1].fromUntil) { out.moves[out.moves.length - 1].year = y; out.moves[out.moves.length - 1].fromUntil = false; continue; }   /* the next place's own year wins over the year they left */
        if (mode === "born") { if (out.born.year == null) out.born.year = y; } else if (mode === "died") { if (out.died.year == null) out.died.year = y; } else if (mode === "married") out.married.year = y;
        else if (mode === "met") { if (out.met.year == null) out.met.year = y; }
        else if (mode === "move") {
          var lm = out.moves[out.moves.length - 1], pm0 = out.moves[out.moves.length - 2];
          if (lm && lm.dep && lm.year == null && lm.until == null) { lm.until = y; lm.year = y; }   /* «left Senj in 1948»: the year they left (the arrival, if there is one, has its own) */
          else if (lm && lm.year == null) { lm.year = y; if (pm0 && pm0.dep && pm0.until == null) pm0.until = y; }   /* «left Senj to Winnipeg in 1951»: they left in 1951 too, unless told otherwise */
          else pending = y;
        }
        else preYear = y;
        continue;
      }
      /* "by the time he was 18 he moved to Johannesburg", "at 14 she left": an age before a move belongs to that move */
      if (/^\d{1,2}$/.test(tk) && /^(?:was|were|aged?|at|turned)$/.test(ft[i - 1] || "") && mode !== "born" && mode !== "died") { pendAge = Number(tk); continue; }
      if (!c) continue;
      var pl = place(c); i += c.word.split(" ").length - 1;
      if (mode === "born") { if (!out.born.place) out.born.place = pl; }
      else if (mode === "died") { if (!out.died.place) out.died.place = pl; }
      else if (mode === "married") { if (!out.married.place) out.married.place = pl; }
      else if (mode === "move") {
        var dp = departs(c.at), depUntil = null; if (dp && pending != null) { depUntil = pending; pending = null; }   /* «in 1951 he left Senj for Winnipeg»: 1951 is the year he left Senj */
        var mvYear = pending, fromUntil = false; if (mvYear == null && untilNext != null && !untilLater) { mvYear = untilNext; fromUntil = true; }
        untilNext = depUntil != null ? depUntil : null; if (depUntil != null) untilLater = false;
        out.moves.push({ place: pl, year: depUntil != null ? depUntil : mvYear, until: depUntil != null ? depUntil : undefined, age: pendAge, fromUntil: fromUntil, dep: dp }); pending = null; pendAge = null;
      }
      else if (mode === "met" && !out.met.place) out.met.place = pl;
      else if (!out.origin) out.origin = pl;
    }
    if (out.married) {
      var sm = /\bmarried\s+(?:to\s+)?(?:my\s+)?(?:(?:other|mother|mum|mom|wife)\s+)?([\p{L}'’-]{2,})(?:\s+([\p{Lu}][\p{L}'’-]+))?/iu.exec(text);
      if (sm && !/^(in|on|at|a|the|her|his|him|their|and)$/i.test(sm[1])) { var ssa = surnameAfter(text.slice(text.indexOf(sm[1], sm.index) + sm[1].length)); out.married.spouse = cased(sm[1]) + (ssa ? " " + ssa.sur : ""); }
    }
    return out;
  }

  /* BOXES FOR THE ONES COUNTED AND NOT NAMED. «They had three daughters»: three daughters stand there with no name, as unnamed sisters and brothers do. Only the
     count the words give, only when no child is named anywhere (a list is counted where it is read), and never a count told of a brother, sister, aunt or cousin. */
  function unnamedChildren(out, t) {
    if ((out.kidsListed || []).length) return;
    var others = out.others || (out.others = []), people = out.people || [];
    if (others.some(function (o) { return /^(?:child|son|daughter|twin)$/.test(o.kin); }) || people.some(function (x) { return x.role === "child"; })) return;
    var pe = people.filter(function (x) { return x.counts; })[0]; if (!pe) return;
    var c = pe.counts, so = c.sons || 0, da = c.daughters || 0, total = Math.max(c.children || 0, so + da); if (!total) return;
    var sent = (String(t).match(/[^.!?\n]*\b(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:children|kids|sons|daughters)\b/i) || [""])[0];
    var other = /\b(brother|sister|uncle|aunt|cousin|son|daughter)\b(?=[^]*\b(?:had|has|have|with)\b)/i.exec(sent);
    if (other && String(out.rel || "").indexOf(other[1].toLowerCase()) < 0) return;
    var amongMum = /\b(?:including|among them)\s+(?:was\s+)?my\s+(?:mum|mom|mother)\b|\bmy\s+(?:mum|mom|mother)\s+(?:was|being|is)\s+(?:the\s+(?:eldest|oldest|youngest|middle)|one\s+of\s+them)/i.test(t);
    var amongDad = /\b(?:including|among them)\s+(?:was\s+)?my\s+(?:dad|father)\b|\bmy\s+(?:dad|father)\s+(?:was|being|is)\s+(?:the\s+(?:eldest|oldest|youngest|middle)|one\s+of\s+them)/i.test(t);
    if (amongMum || amongDad) { total--; if (amongMum && da) da--; if (amongDad && so) so--; }
    var rl = String(out.rel || ""), poss = people.some(function (x) { return x.role === "spouse"; }) ? "their" : pe.me ? "your" : /(?:mother|aunt|sister|wife|mum|nonna)$/.test(rl) ? "her" : /(?:father|uncle|brother|husband|dad|nonno)$/.test(rl) ? "his" : "their";
    for (var i = 0; i < total && i < 14; i++) others.push({ poss: poss, kin: i < da ? "daughter" : i < da + so ? "son" : "child", name: "", born: null, died: null });
  }
  /* the children a story lists are the parent's own when the sentence that lists them speaks of the parent (or of «he», «she», «they»), not of somebody else's relation: «his brother Tomas had two sons, Ivan and Robert» is Tomas's */
  function ownKids(out, t, self) {
    var own = (out.kidsListed || []).filter(function (k) { return !k.of && k.name; }); if (!own.length) return false;
    var rel = String(self.rel || "").replace(/^(?:great[- ])+/, ""), at = String(t).indexOf(own[0].name); if (at < 0) return true;
    var from = Math.max(String(t).lastIndexOf(".", at), String(t).lastIndexOf("!", at), String(t).lastIndexOf("?", at), String(t).lastIndexOf("\n", at)) + 1, pre = String(t).slice(from, at).toLowerCase();
    pre = pre.slice(0, Math.max(0, pre.search(/\b(?:children|kids|sons|daughters|boys|girls)\b[^]*$/)));   /* who is told of is what stands before the word for the children */
    pre = pre.replace(/\b(?:my|our)\s+/g, "");
    var foreign = pre.match(/\b(?:brother|sister|uncle|aunt|aunty|cousin|nephew|niece|sibling|friend|neighbou?r|son|daughter|step(?:mother|father)|(?:mother|father)[- ]in[- ]law|grand(?:father|mother|parent|ma|pa))s?\b/g) || [];
    return foreign.every(function (w) { return w === rel || (rel.indexOf("grand") === 0 && /^grand/.test(w)); });
  }
  /* AN ANCESTOR'S CHILDREN STAND UNDER THE ANCESTOR. For a grandparent (or further back) the row under the couple is the generation between them and the teller, so the
     children the words give go there, named or not. For anyone else a child row would read as the teller's own line, so they stay under «also named». */
  function childrenUnder(out, t) {
    var people = out.people || [], self = people.filter(function (x) { return x.role === "self"; })[0];
    /* «They had 3 children, john, Susan and my mother Mary»: the teller's own parent is one of the children listed, so the others are that parent's brothers and sisters and
       stand beside them, in the parents' row. Only where the very sentence that lists the children says «my mother» or «my father»; the engine does not guess which side. */
    var asked = people.some(function (x) { return /^grand(?:father|mother)$/.test(x.role) || (x.role === "self" && !x.me && /grand(?:father|mother|parent)$/.test(String(x.rel || ""))); }) ? /\b(?:children|kids|sons|daughters)\b[^.!?\n]*?\b(?:and|,)\s+(?:also\s+)?my\s+(mother|mum|mom|father|dad)\b/i.exec(String(t || "")) : null;
    var parentRole = asked ? (/^(?:mother|mum|mom)$/i.test(asked[1]) ? "mother" : "father") : "";
    if (parentRole && people.some(function (x) { return x.role === parentRole; }) && !people.some(function (x) { return /^(?:child|psib)$/.test(x.role) && x.side === parentRole; })) {
      var q = people.filter(function (x) { return x.role === "psib"; }).length;
      out.others = (out.others || []).filter(function (o) {
        if (!/^(?:child|son|daughter)$/.test(o.kin) || !/^(?:|their|his|her)$/.test(o.poss || "")) return true;
        var kin = o.kin === "son" ? "brother" : o.kin === "daughter" ? "sister" : "sibling";
        people.push({ role: "psib", side: parentRole, kin: kin, rel: "", name: o.name, given: String(o.name).split(" ")[0], surname: String(o.name).split(" ").slice(1).join(" "), place: null, events: [], label: "your " + parentRole + "'s " + (kin === "sibling" ? "brother or sister" : kin), key: "Q" + (++q), unnamed: !o.name });
        return false;
      });
      return;
    }
    /* A PARENT'S CHILDREN, WHEN THE STORY NAMES THEM. «My father Osric left behind two sons, Ivan and Robert» (or «my mother Anna had three children: Ivan, Robert and Maria»): the children the story lists are the parent's,
       and stand in a row under them, named. Only a list told in a sentence that is about the parent (not «his brother Tomas had two sons, ...»), and only where the teller is not the one telling of their own. The teller
       is not placed among them: the story does not say which of them, if any, the teller is. */
    var parentCase = !!self && !self.me && /^(?:father|mother)$/.test(String(self.rel || "")) && ownKids(out, t, self);
    if (!self || self.me || !(parentCase || /grand(?:father|mother|parent)$/.test(String(self.rel || ""))) || people.some(function (x) { return parentCase ? x.role === "child" : /^(?:father|mother|child|psib)$/.test(x.role); })) return;
    var n = 0;
    out.others = (out.others || []).filter(function (o) {
      if (!/^(?:child|son|daughter)$/.test(o.kin) || !/^(?:|their|his|her)$/.test(o.poss || "")) return true;
      var sex = o.kin === "son" ? "M" : o.kin === "daughter" ? "F" : "";
      var pe = { role: "child", ofSubject: true, key: "C" + (++n), name: o.name, given: String(o.name).split(" ")[0], surname: String(o.name).split(" ").slice(1).join(" "), unnamed: !o.name, sex: sex, label: o.kin, place: null, events: [] };
      if (!o.name) pe.nameNote = (sex === "M" ? "A son" : sex === "F" ? "A daughter" : "A child") + ", not named";
      if (o.born != null) pe.events.push({ type: "born", year: o.born, place: null }); if (o.died != null) pe.events.push({ type: "died", year: o.died, place: null });
      people.push(pe); return false;
    });
  }
  /* «ONE OF FOUR CHILDREN: Tom, Peg, Mary and Paddy», «she was one of 6, with brothers Pat and Joe»: the others are that person's brothers and sisters. They stand
     beside that person: in the person's own row, or in the parents' row when it is the teller's mum or dad. A brother or sister only where the words say which. */
  function oneOfFamily(out, t) {
    var re = /(?:\b(?:was|is|am|as|being|born)\s+(?:(?:only|also|just|the\s+\p{L}+est(?:\s+and)?)\s+)?|,\s*(?:and\s+)?|\b(?:and|she|he)\s+)(?:one|(?:the\s+)?(?:eldest|oldest|youngest)(?:\s+child)?)\s+of\s+(?:the\s+)?(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(children|kids|siblings|sons|daughters|brothers|sisters|boys|girls))?(?=\s*(?:[.,:;!?)\n\u2013-]|$)|\s+(?:with|born)\b|(?<=(?:children|kids|siblings|sons|daughters|brothers|sisters|boys|girls))\b)/iu;
    var m = re.exec(t); if (!m) return;
    var n = KID_NUMV[m[1].toLowerCase()] || +m[1]; if (!(n > 1 && n <= 20)) return;
    var before = t.slice(0, m.index), from = Math.max(before.lastIndexOf("."), before.lastIndexOf("!"), before.lastIndexOf("?"), before.lastIndexOf("\n")) + 1, head = before.slice(from);
    var KINRE = /\b(my|our|his|her|their)\s+(?:late\s+)?((?:great[- ])*grand(?:mother|father|ma|pa|dad)|mother|mum|mom|mam|father|dad|nana?|gran|granny|nonna|nonno|(?:great[- ])*(?:aunt|uncle))\b(['\u2019]s\s+\p{L}+)?/giu;
    function lastKin(x) { var k, r = null, g = new RegExp(KINRE.source, KINRE.flags); while ((k = g.exec(x))) r = k; return r; }
    var k = lastKin(head), mine = !k && /(?:^|\s)I\s*$|(?:^|\s)I\s/.test(head);
    if (!k && !mine && /\b(?:he|she)\b/i.test(head)) k = lastKin(before.slice(0, from));
    if (k && k[3]) return;
    function norm(w) { w = String(w || "").toLowerCase().replace(/ /g, "-"); return /^(?:mum|mom|mam)$/.test(w) ? "mother" : w === "dad" ? "father" : /^(?:nana?|gran|granny|nonna|grandma)$/.test(w) ? "grandmother" : /^(?:nonno|grandpa|granddad)$/.test(w) ? "grandfather" : w.replace(/grand(?:ma)$/, "grandmother").replace(/grand(?:pa|dad)$/, "grandfather"); }
    var people = out.people || (out.people = []), self = people.filter(function (x) { return x.role === "self"; })[0], who = k ? norm(k[2]) : "", teller = !k || /^(?:my|our)$/i.test(k[1]);   /* «her mother» is not the teller's mum */
    var isSelf = !!self && (mine ? !!self.me : !who || (teller && norm(self.rel) === who));
    var parent = !isSelf && teller && /^(?:mother|father)$/.test(who) && self && (self.me || !self.rel) ? people.filter(function (x) { return x.role === who; })[0] : null;
    if (!isSelf && !who) return;
    var owner = isSelf ? self : parent, ownFirst = S.fold(String(owner && owner.name || "").split(" ")[0]);
    var noun = String(m[2] || "").toLowerCase(), rest = /^(?:brothers|sons|boys)$/.test(noun) ? "brother" : /^(?:sisters|daughters|girls)$/.test(noun) ? "sister" : "sibling";
    var group = [], seen = Object.create(null);
    function add(kin, name) { var f = S.fold(String(name).split(" ")[0]); if (!f || f === ownFirst || seen[f]) return; seen[f] = 1; group.push({ kin: kin, name: name }); }
    (out.kidsListed || []).forEach(function (x) { if (x.of) add(x.kin, x.name); });
    /* the brothers and sisters named in the same breath («with brothers Pat and Joe», «Her sisters were …») belong to the same person */
    var tail = t.slice(m.index).split(/(?<=[.!?])\s+/), span = tail[0] + (tail[1] && /^\W*(?:her|his|their)\s+(?:brothers?|sisters?|siblings?)\b/i.test(tail[1]) ? " " + tail[1] : "");
    var kept = [];
    (out.siblings || []).forEach(function (x) { if (isSelf) { if (x.name) add(x.rel, x.name); else kept.push(x); } else if (x.name && span.indexOf(x.name) > -1) add(x.rel, x.name); else kept.push(x); });
    /* a brother or sister the words add after the list («and a brother Tom») */
    var sre = /\b(brother|sister)\s+(\p{Lu}[\p{L}'\u2019-]+)/gu, sm; while ((sm = sre.exec(span))) add(sm[1], sm[2]);
    var have = group.length + (isSelf ? kept.length : 0);
    for (var i = have; i < n - 1 && group.length < 14; i++) group.push({ kin: rest, name: "" });
    var firsts = group.map(function (g) { return S.fold(g.name.split(" ")[0]); }).filter(Boolean);
    out.others = (out.others || []).filter(function (o) { return !(o.name && /^(?:child|son|daughter|brother|sister|sibling)$/.test(o.kin) && firsts.indexOf(S.fold(o.name.split(" ")[0])) > -1); });
    var whose = who ? (teller ? "your " : k[1].toLowerCase() + " ") + who.replace(/-/g, " ") + "'s " : "";
    function word(kin) { return kin === "sibling" ? "brother or sister" : kin; }
    if (isSelf) {
      var lead = self.me ? "your " : /(?:mother|aunt|sister|wife)$/.test(self.rel || "") ? "her " : /(?:father|uncle|brother|husband)$/.test(self.rel || "") ? "his " : "their ";
      out.siblings = group.map(function (g) { return { rel: g.kin, name: g.name, label: lead + word(g.kin) }; }).concat(kept);
      return;
    }
    out.siblings = kept;
    group.forEach(function (g, i) {
      if (parent) people.push({ role: "psib", side: who, kin: g.kin, rel: "", name: g.name, given: g.name.split(" ")[0], surname: g.name.split(" ").slice(1).join(" "), place: null, events: [], label: whose + word(g.kin), key: "Q" + (i + 1), unnamed: !g.name });
      else out.others.push({ poss: whose.trim(), kin: word(g.kin), name: g.name, born: null, died: null });
    });
  }

  /* BROTHERS AND SISTERS, as told: "he had a brother and sister, Robert and Ada", "his brother Robert and sister Ada", "two brothers, Tom and Ned". Their names are
     the siblings' own: they are taken out of the text before the story's person is named (a story about a man whose brother is Robert was naming the man Robert), and
     kept as { rel, name }. "your" for the teller's own ("my brother Tom"), "his" or "her" for the person the story is about. Written in capitals or not. */
  var SIB_NAME = "\\p{Lu}[\\p{L}'\u2019-]+", SIB_NOUN = "(?:(?:[Hh]alf|[Ss]tep)[- ]?)?(?:[Bb]rothers?|[Ss]isters?|[Ss]iblings?|BROTHERS?|SISTERS?|SIBLINGS?)", SIB_AND = "(?:,|(?<![\\p{L}])(?:[Aa]nd|AND)(?![\\p{L}])|&)";   /* a name that ends in «and» (Brand, Roland) is not «Br» and a list */
  var SIB_RE = new RegExp("((?:(?:[Aa]n?|[Oo]ne|[Tt]wo|[Tt]hree|[Ff]our|[Ff]ive|A|AN|ONE|TWO|THREE|FOUR|FIVE|\\d+)\\s+)?" + SIB_NOUN + "(?:\\s*" + SIB_AND + "\\s*(?:(?:[Aa]n?|[Oo]ne|A|AN|ONE)\\s+)?" + SIB_NOUN + ")*)\\s*(?:,|:|\\s(?:[Nn]amed|[Cc]alled|[Ww]ere|[Aa]re|[Ww]as|[Ii]s|NAMED|CALLED|WERE|ARE|WAS|IS))?\\s*(" + SIB_NAME + "(?:\\s*" + SIB_AND + "\\s*(?:" + SIB_AND + "\\s*)?" + SIB_NAME + ")*)", "gu");
  function readSiblings(text, ctx) {
    var out = [], rest = String(text || ""), seen = Object.create(null);
    function ok(w) { var f = S.fold(w); return w.length > 1 && !/['\u2019]s$/.test(w) && !STOP[f] && !COMMON[f] && !MONTHS[f] && !REL.test(w) && !KINW.test(f) && !OCC[f] && !(ctx && ctx.map && ctx.map[f] && !(ctx.given && ctx.given[f])); }
    rest = rest.replace(SIB_RE, function (m, nouns, names, at) {
      var ns = (nouns.match(/(?:(?:half|step)[- ]?)?(?:brothers?|sisters?|siblings?)/gi) || []).map(function (x) { return x.toLowerCase().replace(/s$/, "").replace(/^(half|step)[- ]?/, "$1-"); });
      var nm = names.split(new RegExp("\\s*" + SIB_AND + "\\s*(?:" + SIB_AND + "\\s*)?", "u")).map(function (x) { return x.trim(); }).filter(function (x) { return x && ok(x); });
      if (!nm.length) return m;
      var mine = /\b(?:my|our|MY|OUR|[Ii] (?:have|had)|[Ww]e (?:have|had)|I (?:HAVE|HAD))\s*$/.test(rest.slice(Math.max(0, at - 14), at));
      nm.forEach(function (n, i) { var rel = ns.length === nm.length ? ns[i] : ns.length === 1 ? ns[0] : "sibling", k = rel + "|" + S.fold(n); if (seen[k]) return; seen[k] = 1; out.push({ rel: rel, name: cased(n), mine: mine }); });
      return m.slice(0, m.length - names.length) + " ";
    });
    return { list: out, rest: rest };
  }
  /* STEP-, GOD- AND IN-LAW RELATIVES ARE THEIR OWN PEOPLE. «My dad's stepfather Franz Huber came from Graz» is not about the dad: what is told of Franz stays with
     Franz, and he is never drawn as the parent. A sentence that opens with such a relative (and the «he / she» sentences that follow it) is taken out of the story of
     whoever it is about, when the story is about somebody else too; one named in passing only loses the name. A story ONLY about them is left as it is. */
  var SIDE_KIN = "(?:step[- ]?(?:grand)?(?:father|mother|dad|mum|mom|parents?)|(?:father|mother|brother|sister|son|daughter|parents)[- ]in[- ]law|god[- ]?(?:father|mother|parents?|son|daughter)|(?:half|step)[- ]?(?:brother|sister|son|daughter))";
  var SIDE_RE = new RegExp("\\b((?:[Mm]y\\s+|[Oo]ur\\s+)?(?:(?:[Mm]um|[Mm]om|[Mm]am|[Mm]other|[Dd]ad|[Ff]ather|(?:[Gg]reat[- ])*[Gg]rand(?:father|mother|pa|ma|ad)|[Nn]ana?|[Nn]onn[ao])['\u2019]s\\s+)|(?:[Mm]y|[Oo]ur|[Hh]is|[Hh]er|[Tt]heir)\\s+)((?:(?:late|first|second)\\s+)?" + SIDE_KIN + ")(?![\\p{L}-])(?:\\s*,)?(?:\\s+(?:(?:was|is|named|called)\\s+)?(\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+(?:(?:de|del|della|di|da|van|von|der|den|la|le)\\s+)*\\p{Lu}[\\p{L}'\u2019-]+)?))?(?:\\s*,)?", "u");
  var OWN_SIB = /^\s*(?:(?:and|but|so)\s+)?(His|Her|Their|My|Our|his|her|their|my|our)\s+((?:(?:older|elder|younger|little|big|eldest|youngest|twin|late)\s+)?(?:brother|sister|Brother|Sister))\b(?:\s*,)?(\s+(?:(?:Father|Fr\.?|Sister|Brother)\s+)?["'\u2018\u201c]?\p{Lu}[\p{L}'\u2019-]+["'\u2019\u201d]?(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)?(?:\s*,)?/u;
  var OWN_GRAND = /^\s*(?:(?:and|but|so)\s+)?(My|Our|my|our)\s+(grandmother|grandfather|grandma|grandpa|gran|nan|nana)\b(?:\s*,)?(\s+(?!(?:was|is)\b)\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)?(?:\s*,)?/u;
  var OWN_AUNT = /^\s*(?:(?:and|but|so)\s+)?(My|Our|my|our)\s+((?:(?:great[- ])*(?:uncle|aunt|aunty|auntie))|cousin)\b(?:\s*,)?(\s+(?!(?:was|is)\b)\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)?(?:\s*,)?/u;
  /* A SENTENCE ABOUT AN UNCLE, AN AUNT, A COUSIN, A NIECE OR A NEPHEW, OR SOMEBODY'S BROTHER OR SISTER, IS THEIRS. «My uncle Petar moved to Germany» put Germany on the
     father's journey and «her cousin Tomo was born in 1955» gave the mother his year. Such a sentence (never the first: a story may be about an aunt) is lifted out: the
     people stay named, and what is said of them goes with them. */
  var COLL = /^\W*(?:(?:and|but|so|also|then)\s+)?(?:(?:my|our)\s+(?:(?:dad|father|mum|mom|mother|grand\p{L}+|wife|husband)['\u2019]?s\s+)?(?:(?:first|second|third|great|grand|half|step)[- ]*)*(?:uncle|aunt|aunty|auntie|cousin|niece|nephew)(?:['\u2019]s\s+(?:wife|husband|son|daughter|children))?|(?:his|her|their)\s+(?:(?:older|elder|younger|little|big|eldest|youngest)\s+)?(?:(?:first|second|great|half|step)[- ]*)*(?:brother|sister|uncle|aunt|cousin|niece|nephew)|\p{Lu}[\p{L}'\u2019-]+['\u2019]s\s+(?:brother|sister|uncle|aunt|cousin|grandson|granddaughter|son|daughter))(?![\p{L}])/iu;
  var COLL_VERB = /\b(?:was|is|were|are|moved|went|lives?|lived|married|marries|born|emigrated|came|left|had|has|sailed|served|works?|worked|died|settled|became|joined|returned|stayed|remained)\b/i;
  /* «Pavo had three brothers: Jure, Frane and Niko», «a brother Dario and a sister Nives»: the names, and the word for each */
  function namedSiblings(t) {
    var out = Object.create(null), re = /\b(brothers?|sisters?|uncles?|aunts?|cousins?|wife|husband)\b\s*[,:\u2013-]?\s*(?:(?:named|called)\s+)?(\p{Lu}[\p{Ll}'\u2019-]+(?:\s*(?:,|\band\b|&)\s*\p{Lu}[\p{Ll}'\u2019-]+)*)/gu, m;
    while ((m = re.exec(t))) (m[2].match(/\p{Lu}[\p{Ll}'\u2019-]+/gu) || []).forEach(function (n) {
      if (!new RegExp("\\b(?:dad|father|mum|mom|mother|grand\\p{L}+)\\s+(?:(?:is|was)\\s+)?" + n + "(?![\\p{L}])", "iu").test(t)) out[n] = m[1].toLowerCase().replace(/s$/, "");
    });
    return out;
  }
  /* «... has two sons, Alen and Boris», «... married Hamish»: told inside a relative's sentence, they are that relative's */
  function theirs(o) {
    var more = [], who = o.name ? o.name + "'s" : o.poss + " " + o.kin + "'s", m = /\b(?:has|had|have)\s+(?:a|an|one|two|three|four|five|\d+)\s+(sons?|daughters?|children)\b\s*[,:]?\s*(\p{Lu}[\p{Ll}'\u2019-]+(?:\s*(?:,|\band\b|&)\s*\p{Lu}[\p{Ll}'\u2019-]+)*)/u.exec(o.text);
    if (m) (m[2].match(/\p{Lu}[\p{Ll}'\u2019-]+/gu) || []).forEach(function (n) { more.push({ poss: who, kin: m[1].toLowerCase().replace(/s$/, "").replace(/children|childr?en/, "child"), name: n, text: "", own: false }); });
    var w = /\b(?:married|marries)\s+(?:to\s+)?(\p{Lu}[\p{Ll}'\u2019-]+)/u.exec(o.text);
    if (w) more.push({ poss: who, kin: o.male === true ? "wife" : o.male === false ? "husband" : "spouse", name: w[1], text: "", own: false });
    return more;
  }
  var SIDE_HALF = /\bmy\s+(?:half|step)[- ]?(?:brother|sister)\b/gi;
  function liftCollateral(t) {
    var sents = String(t || "").match(/[^.!?\n]+(?:[.!?]+|\n|$)\s*/g) || [], list = [], keep = [], cur = null, plural = 0, sibs = namedSiblings(String(t || ""));
    /* the direct line: «Pavo's son» of a man who is the teller's own father or grandfather is the story's line, not a side branch */
    function direct(n) { return new RegExp("\\b(?:dad|father|mum|mom|mother|grand\\p{L}+)['\\u2019]?s?\\s*,?\\s+(?:(?:is|was|called|named)\\s+)?" + n + "(?![\\p{L}])", "iu").test(String(t || "")); }
    sents.forEach(function (x, i) {
      if (i && /^\W*They\b/.test(x) && plural > 1 && cur) { cur.text += " " + x; return; }
      var many = i ? /^\W*(?:His|Her|Their|My)\s+(brothers|sisters|uncles|aunts|cousins)\s+(?:were|are)\s+(\p{Lu}[\p{Ll}'\u2019-]+(?:\s*(?:,|\band\b|&)\s*\p{Lu}[\p{Ll}'\u2019-]+)+)\s*[.!?]*\s*$/u.exec(x) : null;
      if (many) { (many[2].match(/\p{Lu}[\p{Ll}'\u2019-]+/gu) || []).forEach(function (n) { list.push({ poss: /^\W*(\S+)/.exec(x)[1].toLowerCase().replace(/^my$/, "your"), kin: many[1].toLowerCase().replace(/s$/, ""), name: n, text: "", own: false }); }); cur = null; return; }
      var wed = i ? /^\W*(\p{Lu}[\p{Ll}'\u2019-]+)['\u2019]s\s+((?:(?:great[- ]*)*grand)?(?:father|mother))\s+(\p{Lu}[\p{Ll}'\u2019-]+)\b/u.exec(x) : null;
      if (wed && new RegExp("\\b[Mm]y\\s+(?:husband|wife|partner)\\s+" + wed[1] + "(?![\\p{L}])", "u").test(String(t || ""))) { list.push({ poss: wed[1] + "'s", kin: wed[2].toLowerCase(), name: wed[3], text: x.slice(wed[0].length), own: false }); cur = null; return; }
      var par = i ? /^\W*(?:His|Her)\s+(father|mother)\s+(?:was\s+)?(\p{Lu}[\p{Ll}'\u2019-]+)\b([^.!?]*?)\s+(who\s+(?:went|moved|worked|came|left|sailed|served|lived|emigrated)\b[^]*)$/u.exec(x) : null;
      if (par) { list.push({ poss: /^\W*his/i.test(x) ? "his" : "her", kin: par[1], name: par[2], text: par[4].replace(/^who\s+/, ""), own: false, onTree: true }); keep.push(x.slice(0, x.length - par[4].length).replace(/[\s,]+$/, "") + ". "); cur = null; return; }
      var own = i ? /^\W*(?:His|Her)\s+(brother|sister)\s*,\s*my\s+(?:dad|father|mum|mom|mother)(?:\s+(?:was|is))?\s+(\p{Lu}[\p{Ll}'\u2019-]+)\s*,*\s*/u.exec(x) : null;
      if (own) { cur = null; list.push({ poss: /^\W*his/i.test(x) ? "his" : "her", kin: own[1].toLowerCase(), name: own[2], text: x.slice(own[0].length), own: true, male: /brother/i.test(own[1]) }); keep.push(x.slice(0, own[0].length).replace(/[\s,]+$/, "") + ". "); return; }
      /* «Her son Vinko, my cousin, moved to …», and «Her son …» straight after an aunt's sentence: the cousin's own */
      var kid = i ? /^\W*(His|Her|Their)\s+(son|daughter)(?:\s+(\p{Lu}[\p{Ll}'\u2019-]+))?(\s*,\s*my\s+(?:(?:first|second)[- ]*)?cousin\s*,?)?/u.exec(x) : null;
      if (kid && (kid[4] || (cur && (kid[1] === "Their" || cur.male == null || (kid[1] === "His") === cur.male)))) {
        var kv = COLL_VERB.exec(x.slice(kid[0].length));
        if (kv) { var kat = kid[0].length + kv.index; cur = { poss: kid[1].toLowerCase(), kin: kid[4] ? "cousin" : kid[2], name: kid[3] || "", text: x.slice(kat), own: true, male: kid[2] === "son" }; list.push(cur); keep.push(x.slice(0, kat).replace(/[\s,]+$/, "") + ". "); return; }
      }
      var m = i ? COLL.exec(x) : null, bare = null;
      if (i && !m) { var b = /^\W*(?:(?:and|but|so|also|then)\s+)?(\p{Lu}[\p{Ll}'\u2019-]+)(?![\p{L}'\u2019])/u.exec(x); if (b && sibs[b[1]]) { m = b; bare = b[1]; } }
      var through = m && !bare ? /^\W*(?:(?:and|but|so|also|then)\s+)?(\p{Lu}[\p{L}'\u2019-]+)['\u2019]s\s+(?:grandson|granddaughter|son|daughter)/u.exec(x) : null;
      if (through && direct(through[1])) m = null;
      var v = m ? COLL_VERB.exec(x.slice(m[0].length)) : null;
      if (m && v) {
        var at = m[0].length + v.index, head = x.slice(0, at).replace(/[\s,]+$/, ""), kin = bare ? sibs[bare] : (/(uncle|aunt|aunty|auntie|cousin|niece|nephew|brother|sister|wife|husband|son|daughter|children)(?![^]*(?:uncle|aunt|cousin|niece|nephew|brother|sister|wife|husband))/i.exec(m[0]) || [0, "relative"])[1].toLowerCase();
        var nm = bare ? [0, bare] : (head.slice(m[0].length).match(/\p{Lu}[\p{Ll}'\u2019-]+/gu) || []).filter(function (w) { return !/^(?:My|Our|His|Her|Their)$/.test(w); });
        var poss = bare ? "your relative" : /^\W*(?:(?:and|but|so|also|then)\s+)?(\S+(?:\s+(?:dad|father|mum|mother)['\u2019]?s)?)/i.exec(x)[1].toLowerCase().replace(/^(?:my|our)(?=\s|$)/, "your");
        cur = { poss: poss, kin: kin, name: bare || nm[0] || "", text: x.slice(at), own: true, male: /uncle|nephew|brother|husband|son$/.test(kin) ? true : /aunt|niece|sister|wife|daughter/.test(kin) ? false : null };
        if (bare) cur.poss = /^(?:wife|husband)$/.test(kin) ? "your relative's" : "your family's";
        plural++;
        /* whoever is named here, and whoever they married or had, keep their own later sentences */
        (x.match(/\p{Lu}[\p{Ll}'\u2019-]+/gu) || []).forEach(function (n, j) { if (j && !sibs[n] && !direct(n) && !/^(?:My|Our|His|Her|Their|The|He|She|They|In|And)$/.test(n) && new RegExp("(?:married|wed|" + kin + ",?)\\s+(?:to\\s+)?" + n).test(x)) sibs[n] = /married|wed/.test(x) && n !== cur.name ? "spouse" : kin; });
        list.push(cur); keep.push(head + ". "); return;
      }
      var pro = cur && /^\W*(he|she)\b/i.exec(x);
      if (pro && (cur.male == null || /^he$/i.test(pro[1]) === cur.male)) { cur.text += " " + x; return; }
      if (!/^\W*They\b/.test(x)) { cur = null; plural = 0; }
      keep.push(x);
    });
    list.slice().forEach(function (o) { theirs(o).forEach(function (more) { list.push(more); }); });
    return { list: list, rest: list.length ? keep.join("") : t };
  }
  function sideRelatives(t, ctx) {
    var sg = siblingGroups(t, ctx); t = sg.rest;
    var coll = liftCollateral(t); t = coll.rest;
    var inner = sideRelatives1(t); return { list: sg.list.concat(coll.list, inner.list), rest: inner.rest };
  }
  /* BROTHERS AND SISTERS HAVE JOURNEYS OF THEIR OWN. «My dad and his three brothers grew up in Cork. Two of the brothers went to Liverpool, the others to Boston.»: the father's story is
     Cork; Liverpool is two brothers' and Boston the third's. Once a story says how many brothers or sisters (or names them), a clause that opens with a count («two of the brothers», «one»),
     «the others / the rest / the other», or one of the names («Aldric and Torvald») is that group's, whatever the sentence: each group is lifted out as a relative of its own, with the
     place the whole set shared (the Cork they grew up in) as the start of its journey. A clause with no verb of its own («the others to Boston») goes on with the verb before it. «Stayed»
     and «remained» are a place they lived in, never a move. What stands in the sentence before the first such clause («Aldric stayed in Galway,») is left with the story's person. */
  var SG_NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1, both: 2 };
  var SG_NUM = "(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)";
  var SG_VERB = "(?:stayed|stays|remained|remains|lived|lives|settled|went|goes|moved|moves|left|leaves|emigrated|emigrates|migrated|sailed|came|comes|travelled|traveled|returned|headed|relocated|crossed|fled|escaped|ended\\s+up|was|were|died|married|worked|works|became|grew|got)";
  var SG_STAY = /^\s*(?:(?:also|then|later|still|just|both)\s+)*(?:stayed|stays|remained|remains|stay|remain)\b/i;
  function sgCount(w) { w = String(w || "").toLowerCase(); return SG_NUMW[w] || +w || 0; }
  /* «MY FATHER WAS ONE OF FOUR BROTHERS. TWO WENT TO BOSTON, TWO STAYED IN SENJ.»: the relative the story is about is among the counted group. The words do not say which of the groups he is in, so he gets
     no move: the places are the brothers' together (a line for «two of the four brothers»), and a note says his own path is not told. «The youngest of six; the older ones went to Chicago» is certain: the
     older ones are the others, never him. */
  var SG_ONEOF = new RegExp("(?:^|[^\\p{L}])(?:[Mm]y|[Oo]ur)\\s+(?:late\\s+)?((?:great[- ])*(?:grand(?:father|mother|dad|pa|ma|ad)|father|mother|dad|mum|mom)|grandad|gran|granny|nan|nana|nonno|nonna)(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?|\\s+(?:was|is)\\s+\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+)?\\s*,)?\\s*,?\\s+(?:was|is)\\s+(?:(?:the\\s+)?(eldest|oldest|youngest)(?:\\s+child)?\\s+of|one\\s+of)\\s+(" + SG_NUM + ")(?:\\s+(?:(?:older|elder|younger|little|big)\\s+)?(brothers|sisters|siblings|boys|girls|children|kids|sons|daughters))?(?![\\p{L}])", "u");
  function sgPlural(noun) { return noun === "sibling" ? "siblings" : noun + "s"; }
  function siblingGroups(t, ctx) {
    t = String(t || "");
    var sents = t.match(/[^.!?\n]+(?:[.!?]+|\n|$)\s*/g) || [];
    var kidNames = ctx && ctx.map ? listedKids(t, ctx).list.filter(function (k) { return !k.of && k.name; }).map(function (k) { return k.name; }) : [];   /* «…I only know two of them, Hedda and Ansel. Hedda moved to Perth.»: the children are a set too */
    if (sents.length < 1 || !(/\b(?:brothers?|sisters?|siblings?)\b/i.test(t) || kidNames.length || SG_ONEOF.test(t))) return { list: [], rest: t };
    var set = null, list = [], keep = [], named = namedSiblings(t), lastVerb = "went", changed = false;
    kidNames.forEach(function (n) { if (!named[n]) named[n] = "child"; });
    if (kidNames.length) set = { noun: "child", n: kidNames.length, names: kidNames.slice(), poss: "their", prefix: "", assigned: 0, done: Object.create(null), kids: true };
    var REL_NOUN = "(brothers?|sisters?|siblings?)";
    var ANCH_AND = new RegExp("\\s*,?\\s+(?:and|with)\\s+(his|her|their)\\s+(" + SG_NUM + ")\\s+(?:(?:older|elder|younger|little|big)\\s+)?" + REL_NOUN + "(?![\\p{L}])", "iu");
    var ANCH_HAD = new RegExp("(?:^|[^\\p{L}])(?:i|we|he|she|they|dad|father|mum|mom|mother|grandfather|grandmother|grandad|grandpa|grandma|gran|nan|nana|nonno|nonna|[\\p{L}][\\p{L}'\u2019-]+)\\s*,?\\s+(?:also\\s+)?(?:had|has|have)\\s+(?:(" + SG_NUM + "|an?)\\s+)?(?:(?:older|elder|younger|little|big)\\s+)?" + REL_NOUN + "(?![\\p{L}])", "iu");
    var NAMED_AFTER = /^\s*[,:]?\s*(?:(?:named|called)\s+)?(\p{Lu}[\p{Ll}'\u2019-]+(?:\s*(?:,|\band\b|&)\s*\p{Lu}[\p{Ll}'\u2019-]+)*)/u;
    var SUBJ = new RegExp("^(?:(?:and|but|then|so|while)\\s+)?(?:" +
      "(" + SG_NUM + "|both|all|some|most|half|an?|another)\\s+of\\s+(?:the|his|her|their|my|our)\\s+(?:(?:older|elder|younger|little|big|other)\\s+)?(?:brothers|sisters|siblings)" +
      "|(" + SG_NUM + "|both|all)\\s+of\\s+them" +
      "|(?:the\\s+)?(others?|rest|remaining(?:\\s+(?:brothers|sisters|siblings|ones))?|other\\s+(?:brothers|sisters|siblings|ones?)|other\\s+" + SG_NUM + "|another(?:\\s+one)?)" +
      "|(" + SG_NUM + ")" +
      "|(\\p{Lu}[\\p{Ll}'\u2019-]+(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*&\\s*)\\p{Lu}[\\p{Ll}'\u2019-]+)*)" +
      "|(?:all\\s+(?:of\\s+)?)?(?:the\\s+)?((?:older|elder|younger)(?:\\s+(?:ones|brothers|sisters|siblings|children|kids))?)" +   /* «the older ones went to Chicago»: told of a youngest or eldest, the others */
      ")(?=\\s+(?:" + SG_VERB + "|to|for|in|at)(?![\\p{L}]))", "iu");
    var BOUND = /(?:^|\s*;\s*|\s*,\s*(?:(?:and|but)\s+)?|\s+(?:and|but)\s+)/g;
    function nameList(str) { return (str.match(/\p{Lu}[\p{Ll}'\u2019-]+/gu) || []).filter(function (n) { return !/^(?:And)$/.test(n); }); }
    sents.forEach(function (x) {
      var mAnd = ANCH_AND.exec(x), mHad = !mAnd && ANCH_HAD.exec(x), mAft = mHad && NAMED_AFTER.exec(x.slice(mHad.index + mHad[0].length));
      if (mAnd && !NAMED_AFTER.test(x.slice(mAnd.index + mAnd[0].length)) && /\b(?:my|our)\s+(?!(?:two|three|four|five|six|seven|eight|nine|ten|\d)\b)[\p{L}' \u2019-]{2,40}?$/iu.test(x.slice(0, mAnd.index))) {
        /* «My dad and his three brothers grew up in Cork.»: the father's own story is told as before; the brothers are counted and kept for their own journeys */
        var after = x.slice(mAnd.index + mAnd[0].length), pro = /^his$/i.test(mAnd[1]) ? "he" : /^her$/i.test(mAnd[1]) ? "she" : "they";
        var vp = /^\s*,?\s*((?:grew|lived|were|was|worked|stayed|remained|settled|born)\b[^.!?;\n]*?)\s*[.!?]*\s*$/i.exec(after);
        set = { noun: mAnd[3].toLowerCase().replace(/s$/, ""), n: sgCount(mAnd[2]), names: [], poss: mAnd[1].toLowerCase(), prefix: vp ? vp[1].replace(/^were\b/i, "was").replace(/^was\s+born\b/i, "born") : "", assigned: 0, done: Object.create(null) };
        if (set.prefix && !/\b(?:in|at|near|to)\s+\p{Lu}/iu.test(set.prefix)) set.prefix = "";
        keep.push(x.slice(0, mAnd.index) + after.replace(/^\s*,?\s*/, " ").replace(/[.!?\s]*$/, "") + ". " + cased(pro) + " had " + mAnd[2] + " " + mAnd[3].toLowerCase() + ". ");
        changed = true; return;
      }
      var mOne = !set && !mAnd && !mHad && SG_ONEOF.exec(x);
      if (mOne && sgCount(mOne[3]) > 1 && sgCount(mOne[3]) <= 20) {
        /* «My father was one of four brothers; two went to Boston»: he is among the four (the groups' counts add up to four, with him in one of them); «the youngest of six; the older ones...»: he is none of them */
        var nOne = sgCount(mOne[3]), nm1 = String(mOne[4] || "").toLowerCase(), whoW = mOne[1].toLowerCase().replace(/[- ]+/g, "-");
        var female = /^(?:(?:great-)*grandmother|(?:great-)*grandma|mother|mum|mom|gran|granny|nan|nana|nonna)$/.test(whoW);
        set = { noun: /^(?:brothers|boys|sons)$/.test(nm1) ? "brother" : /^(?:sisters|girls|daughters)$/.test(nm1) ? "sister" : "sibling", n: mOne[2] ? nOne - 1 : nOne, total: nOne, among: !mOne[2], who: whoW.replace(/^(?:dad)$/, "father").replace(/^(?:mum|mom)$/, "mother").replace(/^(?:grandad|grandpa|nonno)$/, "grandfather").replace(/^(?:gran|granny|nan|nana|nonna|grandma)$/, "grandmother"), names: [], poss: female ? "her" : "his", prefix: "", assigned: 0, done: Object.create(null) };
      }
      if (mHad && !set) {
        var hv = mHad[0].replace(/^[^\p{L}]+/u, ""), hw = hv.split(/\s/)[0], nms = mAft ? nameList(mAft[1]).filter(function (n) { return named[n]; }) : [];
        var whose = /^(?:i|we)$/i.test(hw) ? "your" : /^(?:she|mum|mom|mother|grandmother|grandma|gran|nan|nana|nonna)$/i.test(hw) ? "her" : /^they$/i.test(hw) ? "their" : /^(?:he|dad|father|grandfather|grandad|grandpa|nonno)$/i.test(hw) ? "his" : "";   /* the owner is known from the story's relation once it is read: «{p}» */
        if (nms.length) { var allN = Object.keys(named).filter(function (n) { return /^(?:brother|sister|sibling)$/.test(named[n]); }); nms = allN.length ? allN : nms; set = { noun: named[nms[0]], n: Math.max(sgCount(mHad[1]), nms.length), names: nms, poss: whose, prefix: "", assigned: 0, done: Object.create(null) }; }
        else if (!mAft && mHad[1] && /s$/i.test(mHad[2])) set = { noun: mHad[2].toLowerCase().replace(/s$/, ""), n: sgCount(mHad[1]), names: [], poss: whose, prefix: "", assigned: 0, done: Object.create(null) };
        keep.push(x); return;
      }
      if (!set) { keep.push(x); return; }
      /* a sentence of clauses about the set: find the boundaries at which a group subject begins */
      var cl = [], b, scan = x;
      BOUND.lastIndex = 0;
      while ((b = BOUND.exec(scan))) {
        if (b[0] === "" ) { BOUND.lastIndex++; if (b.index > 0) continue; }
        var from = b.index + b[0].length, m = SUBJ.exec(scan.slice(from));
        if (!m) continue;
        var nmList = m[5] ? nameList(m[5]) : null;
        if (nmList && m[5].replace(/\p{Lu}[\p{Ll}'\u2019-]+/gu, "").replace(/[\s,&]|\band\b/gi, "")) continue;   /* the flag is case-blind: «Evander, who» is a name and a word */
        if (nmList && !(nmList.length && nmList.every(function (n) { return set.names.indexOf(n) > -1; }))) continue;   /* a name that is not one of the set: the story's own person, or somebody else */
        if (m[4] && !/^(?:one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})$/i.test(m[4])) continue;
        if (m[6] && set.among) continue;   /* «the older ones» of a group he may be in is nobody the words fix */
        cl.push({ delim: b.index, at: from, len: m[0].length, m: m, names: nmList });
        BOUND.lastIndex = from + m[0].length;
      }
      if (!cl.length) { keep.push(x); return; }
      var before = scan.slice(0, cl[0].delim).replace(/[\s,;]+$/, "");
      var items = cl.map(function (c, i) { var end = i + 1 < cl.length ? cl[i + 1].delim : scan.length; return { c: c, tail: scan.slice(c.at + c.len, end).replace(/^\s+/, "").replace(/[\s,;.!?]+$/, "") }; });
      var ok = items.every(function (it) { return it.tail; });
      if (!ok) { keep.push(x); return; }
      items.forEach(function (it) {
        var m = it.c.m, tail = it.tail, vm = new RegExp("^(" + SG_VERB + ")(?![\\p{L}])", "iu").exec(tail);
        if (vm) lastVerb = /^(?:stayed|stays|remained|remains)$/i.test(vm[1]) ? "stayed" : /^(?:lived|lives)$/i.test(vm[1]) ? "lived" : "went"; else tail = lastVerb + " " + tail;
        var text = (set.prefix ? set.prefix + ", then " : "") + tail, left = Math.max(0, (set.n || 0) - set.assigned), pl = set.poss;
        var amongLabel = function (nn, rest) { return (rest ? (nn === 1 ? "one" : "the other " + cnum(nn)) : cnum(nn)) + " of the " + cnum(set.total) + " " + sgPlural(set.noun); };
        if (it.c.names) {
          it.c.names.forEach(function (n) { if (set.done[n]) return; set.done[n] = 1; set.assigned++; list.push({ poss: pl, kin: named[n] || set.noun, name: n, text: text, own: true, stay: SG_STAY.test(tail) }); });
        } else if (m[6]) {
          var nn6 = left; if (nn6 > 0) { set.assigned += nn6; list.push({ poss: pl, kin: set.noun, name: "", n: nn6, label: pl + " " + m[6].toLowerCase().replace(/\s*\b(?:ones|children|kids)$/, "").replace(/^(older|elder|younger)$/, "$1 " + sgPlural(set.noun)), text: text, own: true, stay: SG_STAY.test(tail) }); }
        } else if (m[3]) {
          var rest = set.names.filter(function (n) { return !set.done[n]; });
          if (rest.length) rest.forEach(function (n) { set.done[n] = 1; set.assigned++; list.push({ poss: pl, kin: named[n] || set.noun, name: n, text: text, own: true, stay: SG_STAY.test(tail) }); });
          else { var nn = /^other\s+(\S+)/i.test(m[3]) && sgCount(/^other\s+(\S+)/i.exec(m[3])[1]) || (/^another/i.test(m[3]) || /^other$/i.test(m[3]) && left === 1 ? 1 : left); if (nn > 0) { set.assigned += nn; list.push({ poss: pl, kin: set.noun, name: "", n: nn, label: set.among ? amongLabel(nn, true) : (nn === 1 ? "one of " : "the other ") + (nn > 1 && nn !== left ? cnum(nn) + " " : "") + (pl === "your" ? "your " : (pl || "{p}") + " ") + set.noun + "s", text: text, own: true, stay: SG_STAY.test(tail), among: !!set.among, setWho: set.who, setTotal: set.total, setNoun: set.noun }); } }
        } else {
          var cw = m[1] || m[2] || m[4], nn2 = /^(?:some|most|half)$/i.test(cw) ? 0 : /^all$/i.test(cw) ? (set.n || 0) - set.assigned : sgCount(cw);
          if (nn2 > 0 || /^(?:some|most|half)$/i.test(cw)) { set.assigned += nn2; list.push({ poss: pl, kin: set.noun, name: "", n: nn2, label: set.among ? amongLabel(nn2, false) : (nn2 === 1 ? "one of " : cnum(nn2) + " of ") + (pl === "your" ? "your " : (pl || "{p}") + " ") + set.noun + "s", text: text, own: true, stay: SG_STAY.test(tail), among: !!set.among, setWho: set.who, setTotal: set.total, setNoun: set.noun }); }
        }
        changed = true;
      });
      if (before && /[\p{L}\d]/u.test(before)) keep.push(before + ". ");
    });
    if (!changed) return { list: [], rest: t };
    return { list: list, rest: keep.join("") };
  }
  function cnum(n) { return ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] || String(n); }
  function sideRelatives1(t) {
    var sents = String(t || "").match(/[^.!?\n]+(?:[.!?]+|\n|$)\s*/g) || [], list = [], keep = [], other = false;
    var parsed = sents.map(function (x) {
      var m = SIDE_RE.exec(x);
      if (m && /^(?:(?:late|first|second)\s+)?(?:half|step)[- ]?(?:brother|sister|son|daughter)$/i.test(m[2]) && !/['\u2019]s\s*$/.test(m[1])) m = null;   /* «my half-brother Tom»: a brother, told with the others */
      var lead = m && /^\W*(?:(?:and|but|so|also|then)\s+)?$/i.test(x.slice(0, m.index));
      if (!m || !lead) { if (/\b(?:my|our|i|mum|mom|dad|mother|father|grand\w+|nan\w*|nonn[ao])\b/i.test(m ? x.replace(m[0], " ") : x) && !/^\W*(?:he|she|they)\b/i.test(x)) other = true; }
      return { s: x, m: m, lead: !!lead };
    });
    if (!other && parsed.length < 2) return { list: [], rest: t };
    var cur = null;
    parsed.forEach(function (q) {
      var m = q.m, nm = m && m[3] ? m[3] : "", word = m ? S.fold(nm.split(/\s+/)[0]) : "";
      if (nm && (STOP[word] || COMMON[word] || MONTHS[word] || DEMONYM[word] || EV_BORN.test(word) || EV_MOVE.test(word) || EV_DIED.test(word))) { nm = ""; }
      if (m && other) {
        var poss = m[1].trim().toLowerCase().replace(/^(?:my|our)(?=\s|$)/, "your"); if (/^(?:mum|mom|mam|mother|dad|father)['\u2019]s$/.test(poss)) poss = "your " + poss;
        var o = { poss: poss, kin: m[2].toLowerCase().replace(/^(?:late|first|second)\s+/, ""), name: nm ? nm.split(/\s+/).map(cased).join(" ") : "", text: "" };
        list.push(o);
        var cut = m[0].slice(0, m[0].length - (m[3] && !nm ? m[3].length : 0));
        if (q.lead) { o.text = q.s.slice(m.index + cut.length); cur = o; return; }
        cur = null; keep.push(q.s.slice(0, m.index) + " " + q.s.slice(m.index + cut.length)); return;
      }
      if (cur) { var male = /(?:father|dad|brother|son)(?:[- ]in[- ]law)?$/.test(cur.kin), pr = /^\W*(he|she)\b/i.exec(q.s); if (pr && /^he$/i.test(pr[1]) === male) { cur.text += " " + q.s; return; } }
      cur = null; keep.push(q.s);
    });
    /* «His brother Mario moved to Rome»: Rome is Mario's. The brother or sister stays named in the story; what is said of them goes to them. In a story told of an
       aunt, uncle or cousin, a grandparent's sentence is the grandparent's the same way. */
    var first = parsed[0] && parsed[0].s || "", aunty = /\b(?:my|our)\s+(?:great[- ])*(?:aunt|uncle|cousin|aunty|auntie)\b/i.test(first);
    keep = keep.map(function (k, i) {
      if (!i || first === k) return k;
      var m = OWN_SIB.exec(k) || (aunty ? OWN_GRAND.exec(k) : OWN_AUNT.exec(k)); if (!m) return k;
      var rest = k.slice(m[0].length); if (!/^\s*,?\s*(?:(?:also|then|later|who|never|always)\s+)*(?:was|went|moved|came|lived|left|emigrated|migrated|died|married|became|stayed|sailed|settled|worked|served|joined|returned|remained)\b/i.test(rest)) return k;
      var nm = (m[3] || "").trim().replace(/^(?:Father|Fr\.?|Sister|Brother)\s+/, "").replace(/["'\u2018\u2019\u201c\u201d]/g, "");
      var bn = /^\s*(?:was\s+)?born\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)/u.exec(rest); if (!nm && bn && !MONTHS[S.fold(bn[1])]) { nm = bn[1]; rest = rest.replace(bn[1], ""); }
      var kin = m[2].toLowerCase(); list.push({ poss: m[1].toLowerCase().replace(/^(?:my|our)$/, "your"), kin: kin, name: nm, text: rest, own: true });
      return /brother|sister|uncle|aunt|cousin/i.test(kin) ? m[1] + " " + m[2] + (nm ? " " + nm : "") + ". " : "";
    });
    if (!list.length) return { list: [], rest: t };
    /* the parent the step-relative was told through is still in the story: said plainly, with nothing told of them */
    var stub = ""; list.forEach(function (o) { var w = /^your (dad|father|mum|mom|mam|mother|(?:great[- ])*grand(?:father|mother|pa|ma|ad)|nana?|nonn[ao])['\u2019]s$/.exec(o.poss); if (w && !stub) stub = "My " + w[1] + ". "; });
    return { list: list, rest: stub + keep.join("") };
  }
  function applySide(out, side, ctx) {
    if (!side.length) return;
    var self = (out.people || []).filter(function (x) { return x.role === "self"; })[0];
    side.forEach(function (o, i) {
      var key = "X" + (i + 1), e = readEvents(o.text, ctx), st = []; o.key = key;
      function push(pl, role, yr) { if (pl && !st.some(function (x) { return x.row.i === pl.row.i; })) st.push({ row: pl.row, alts: pl.alts, word: pl.word, role: role, year: yr == null ? null : yr, approx: false }); }
      if (e.born && e.born.place) push(e.born.place, "born", e.born.year);
      /* «From» only where the words say from: «was a priest in Senj» is a place of their life, not where they came from */
      if (e.origin) push(e.origin, new RegExp("\\bfrom\\s+(?:\\p{L}+\\s+){0,2}?" + e.origin.word.split(" ")[0], "iu").test(S.fold(o.text)) ? "origin" : o.stay || /^\s*(?:(?:also|then|later|still|just)\s+)*(?:stayed|remained|grew up)\b/i.test(o.text) ? "lived" : "move");   /* «stayed in Cork» is where they lived, never a move */ e.moves.forEach(function (mv) { var from = !st.length && mv.place.word && new RegExp("\\bfrom\\s+(?:\\p{L}+\\s+){0,2}?" + mv.place.word.split(" ")[0], "iu").test(S.fold(o.text)); push(mv.place, from ? "origin" : "move", mv.year); }); if (e.died && e.died.place) push(e.died.place, "move", e.died.year);
      if (!o.poss) o.poss = /(?:mother|aunt|sister|wife|mum|mom|nonna|nana|nan|gran|grandma)$/.test(out.rel || "") ? "her" : /(?:father|uncle|brother|husband|dad|nonno|grandad|grandpa)$/.test(out.rel || "") ? "his" : "their";
      var label = (o.label || o.poss + " " + o.kin).replace("{p}", o.poss), evs = [];
      ["born", "married", "died"].forEach(function (k) { var v = e[k]; if (v && v.year != null) evs.push({ type: k, year: v.year, place: null }); });
      if (st.length) (out.kin || (out.kin = [])).push({ key: key, name: o.name, label: label, stops: st });
      /* a step-parent of the person the tree is about stands in their parents' row, beside the parent, never as the parent */
      var of = /(?:dad|father)['\u2019]s$/.test(o.poss) ? "father" : /(?:mum|mom|mam|mother)['\u2019]s$/.test(o.poss) ? "mother" : "";
      if (o.own) {
        /* the brother already in the row takes the whole name the story gave («Her brother, Father Josip Horvat, …»), so he is one box, not two */
        if (o.name) (out.siblings || []).forEach(function (x) { if (x.rel === o.kin && x.name && o.name.indexOf(x.name + " ") === 0) x.name = o.name; });
        var g = /^(?:grand(?:mother|ma)|gran|nan|nana)$/.test(o.kin) ? "grandmother" : /^grand/.test(o.kin) ? "grandfather" : "";
        if (g) {
          (out.people || (out.people = [])).push({ role: g, rel: "", name: o.name, given: o.name.split(" ")[0], surname: o.name.split(" ").slice(1).join(" "), place: st[0] || null, events: evs, label: "your " + g, key: key });
          var wed = /\bmarried\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+)?)/u.exec(o.text);
          if (wed) (out.others || (out.others = [])).push({ poss: "your " + g + "'s", kin: g === "grandmother" ? "husband" : "wife", name: wed[1], born: null, died: null });
        }
        return;
      }
      /* «my dad's stepfather», told by the teller: he stands in the row above the dad, never as the dad or the teller's parent */
      var up = !!(self && self.me && of && (out.people || []).some(function (x) { return x.role === of; }));
      var tree = !!self && /^step[- ]?(?:father|mother|dad|mum|mom)$/.test(o.kin) && (of ? self.rel === of || up : /^(?:his|her|their)$/.test(o.poss) || (o.poss === "your" && !!self.me));
      if (tree) out.people.push({ role: "inlaw", up: up, side: of, rel: "", name: o.name, given: o.name.split(" ")[0], surname: o.name.split(" ").slice(1).join(" "), place: st[0] || null, events: evs, label: label, key: key });
      if (o.name && !(out.others || (out.others = [])).some(function (x) { return S.fold(x.name) === S.fold(o.name); })) out.others.push({ poss: o.poss, kin: o.kin, name: o.name, born: e.born ? e.born.year : null, died: e.died ? e.died.year : null, inTree: tree || !!o.onTree });
    });
    /* «MY FATHER WAS ONE OF FOUR BROTHERS; TWO WENT TO BOSTON, TWO STAYED IN SENJ»: said once, plainly, as a research note and not as a doubt about the person */
    var am = side.filter(function (o) { return o.among && o.key; });
    if (am.length) {
      var seenP = Object.create(null), pn = [];
      am.forEach(function (o) { ((out.kin || []).filter(function (k) { return k.key === o.key; })[0] || { stops: [] }).stops.forEach(function (st) { var n = String(st.row && st.row.n || "").replace(/\s*\([^)]*\)/g, "").split(",")[0].trim(); if (n && !seenP[n]) { seenP[n] = 1; pn.push(n); } }); });
      var a0 = am[0], who = String(a0.setWho || "relative"), her = a0.poss === "her";
      if (pn.length) (out.sideNotes || (out.sideNotes = [])).push("The story does not say which of the " + cnum(a0.setTotal) + " " + sgPlural(a0.setNoun) + " is your " + who.replace(/-/g, " ") + ", so " + (pn.length === 1 ? pn[0] + " is" : pn.slice(0, -1).join(", ") + " and " + pn[pn.length - 1] + " are") + " shown as the " + sgPlural(a0.setNoun) + "\u2019 places together, not as " + (her ? "hers" : "his") + ". Ask which path was " + (her ? "hers" : "his") + ".");
    }
  }
  /* TWO RELATIVES IN ONE BREATH. «My father had a step-brother called Ben and his sister Tess lives in Perth» lost Tess, and «... Ben who lives in Cork» put
     Perth on the father. Each gets a sentence of their own, where the readers of brothers and sisters look: «his» after a brother is that brother's. */
  var SIB_NAMED = "((?:(?:[Ss]tep|[Hh]alf)[- ]?)?(?:[Bb]rother|[Ss]ister))\\s+(?:(?:called|named)\\s+)?(\\p{Lu}[\\p{L}'\u2019-]+)";
  var SIB_DOES = "(?:(?:also|now|still|then|later)\\s+)?(?:lives?|lived|living|moved|moves|went|came|was\\s+born|born|died|emigrated|migrated|stayed|settled|works?|worked|married|left|returned)(?![\\p{L}])";
  var SIB_TWO = new RegExp("(?<![\\p{L}-])" + SIB_NAMED + "\\s*,?\\s+and\\s+(his|her)\\s+" + SIB_NAMED + "(?=\\s*,?\\s+" + SIB_DOES + ")", "gu");
  var SIB_WHO = new RegExp("(?<![\\p{L}-])" + SIB_NAMED + "\\s*,?\\s+who\\s+(?=" + SIB_DOES + ")", "gu");
  /* «... moved to London, and her brother Ben lives in Perth»: Perth is Ben's */
  var SIB_NEXT = new RegExp("\\s*,?\\s+(?:and|but|while|whereas)\\s+(his|her|their)\\s+" + SIB_NAMED + "(?=\\s*,?\\s+" + SIB_DOES + ")", "gu");
  function ownSentences(t) {
    return String(t || "").replace(SIB_TWO, function (m, rel, name, pro, rel2, name2) {
      return /brother/i.test(rel) === /^his$/i.test(pro) ? rel + " called " + name + ". " + name + "\u2019s " + rel2.toLowerCase() + " " + name2 : m;
    }).replace(SIB_WHO, function (m, rel, name) { return rel + " called " + name + ". " + (/brother/i.test(rel) ? "His " : "Her ") + rel.toLowerCase() + " " + name + " "; })
      .replace(SIB_NEXT, function (m, pro, rel, name) { return ". " + cased(pro.toLowerCase()) + " " + rel.toLowerCase() + " " + name; });
  }
  /* what was said of a brother or sister goes on their own box: «Ben\u2019s sister», «Lives in Perth» */
  function sibSaid(out) {
    /* «Two of the brothers went to Liverpool»: the brothers told only by number carry what is said of their group, one card each */
    (out.side || []).forEach(function (o) {
      if (!o.n || o.name || !o.key || o.among) return;   /* a group the speaker's own relative may be in is not put on the counted cards */
      var line = (out.kin || []).filter(function (k) { return k.key === o.key; })[0], st = line && line.stops[line.stops.length - 1]; if (!st) return;
      var say = String(o.text || ""), tag = o.stay ? "Lived in " : /\b(?:born)\b/i.test(say) && line.stops.length < 2 ? "Born in " : "Moved to ", n = o.n;
      (out.siblings || []).forEach(function (sb) { if (n > 0 && !sb.name && sb.rel === o.kin && !sb.said) { sb.said = tag + String(st.row.n).replace(/\s*\([^)]*\)/g, ""); n--; } });
    });
    (out.siblings || []).forEach(function (sb) {
      var first = S.fold(String(sb.name || "").split(" ")[0]); if (!first) return;
      var o = (out.side || []).filter(function (x) { return /brother|sister/.test(x.kin) && S.fold(String(x.name || "").split(" ")[0]) === first; })[0]; if (!o) return;
      var of = /^(\p{L}[\p{L}-]*)['\u2019]s$/u.exec(o.poss);
      if (of && !/^(?:dad|father|mum|mom|mother|family|wife|husband|grand\p{L}+)$/iu.test(of[1])) sb.label = cased(of[1]) + "\u2019s " + sb.rel;
      var line = (out.kin || []).filter(function (k) { return /^X\d/.test(k.key) && S.fold(String(k.name || "").split(" ")[0]) === first; })[0], st = line && line.stops[0]; if (!st) return;
      var say = String(o.text || ""), tag = /\bborn\b/i.test(say) ? "Born in " : /\bfrom\b/i.test(say) ? "From " : /\b(?:lives?|living)\b/i.test(say) ? "Lives in " : /\blived\b/i.test(say) ? "Lived in " : /\b(?:moved|moves|went|came|emigrated|migrated|settled|returned)\b/i.test(say) ? "Moved to " : /\bdied\b/i.test(say) ? "Died in " : "Places: ";
      sb.said = tag + String(st.row.n).replace(/\s*\([^)]*\)/g, "");
    });
  }
  /* GODPARENTS. «My dads godfather was Peter Brown and god mother was Agnes» put neither of them anywhere. They are not family, so they are never drawn as parents
     or put on anyone's journey: each gets a box that says whose godparent they were, and the words about them are taken out of what the family readers see. */
  var GOD_OWNER = "((?:(?:my|our)\\s+)?(?:late\\s+)?(?:(?:great[- ]*)*grand(?:father|mother|pa|ma|dad)|dad|father|mum|mom|mother|wife|husband)(?:['\u2019]?s)?|[\\p{L}-]+['\u2019]s|my|our|his|her|their)";
  var GOD_WORD = "god[- ]?(fathers?|mothers?|parents)";
  var GOD_STOP = "(?:and|who|whose|was|is|were|are|from|in|of|at|born|lived|lives|died|moved|came|the|a|an|he|she|they|his|her|their|my|our|but|so|god|godfather|godmother|also)";
  var GOD_NAME = "((?!" + GOD_STOP + "(?![\\p{L}]))\\p{L}[\\p{L}'\u2019-]*(?:[ \\t]+(?!" + GOD_STOP + "(?![\\p{L}]))\\p{L}[\\p{L}'\u2019-]*){0,3})";
  var GOD_IS = "\\s*,?\\s+(?:(?:was|is|were|are)\\s+)?(?:(?:named|called)\\s+)?";
  var GOD_TAIL = "(\\s*,?\\s+(?:who\\s+)?(?:was\\s+born|born|from|lived|lives|moved|came|died)(?![\\p{L}])(?:(?!\\s*(?:,\\s*)?(?:and\\s+)?(?:(?:the|a|his|her)\\s+)?god)[^.;!?\\n])*)?";
  function readGodparents(t, ctx) {
    var list = [], sents = String(t || "").match(/[^.!?\n]+(?:[.!?]+|\n|$)\s*/g) || [], keep = [], any = false;
    function add(owner, word, name, tail) {
      var w = name.trim().split(/\s+/).map(cased), said = "";
      if (tail && ctx && ctx.map) {
        var e = readEvents(tail, ctx), pl = (e.born && e.born.place) || e.origin || (e.moves[0] && e.moves[0].place) || (e.died && e.died.place);
        if (pl) said = (/\bborn\b/i.test(tail) ? "Born in " : /\bfrom\b/i.test(tail) ? "From " : /\blives\b/i.test(tail) ? "Lives in " : /\blived\b/i.test(tail) ? "Lived in " : /\bdied\b/i.test(tail) ? "Died in " : "Moved to ") + String(pl.row.n).replace(/\s*\([^)]*\)/g, "");
      }
      list.push({ owner: owner, word: word, name: w.join(" "), said: said });
    }
    sents.forEach(function (sn) {
      if (!/\bgod[- ]?(?:father|mother|parent)/i.test(sn)) { keep.push(sn); return; }
      var rest = sn, owner = "";
      /* «my dad's godparents were Peter and Agnes» */
      rest = rest.replace(new RegExp("(?<![\\p{L}])" + GOD_OWNER + "\\s+god[- ]?parents" + GOD_IS + GOD_NAME + "\\s*(?:,|and|&)\\s*" + GOD_NAME, "giu"), function (m, o, a, b) { owner = o; add(o, "godparent", a); add(o, "godparent", b); return " "; });
      /* «Peter Brown was my father's godfather» */
      rest = rest.replace(new RegExp("(?<![\\p{L}])" + GOD_NAME + "\\s+(?:was|is)\\s+" + GOD_OWNER + "\\s+god[- ]?(father|mother)(?![\\p{L}])", "giu"), function (m, name, o, word) { owner = o; add(o, "god" + word.toLowerCase(), name); return " "; });
      /* «my dad's godfather was Peter», and «... and godmother was Agnes» for the same person */
      rest = rest.replace(new RegExp("(?:(?<![\\p{L}])" + GOD_OWNER + "\\s+|(?:,|\\band\\b)\\s*(?:(?:the|a|his|her)\\s+)?)" + "god[- ]?(father|mother)" + GOD_IS + GOD_NAME + GOD_TAIL, "giu"), function (m, o, word, name, tail) {
        if (o) owner = o; if (!owner) return m; add(owner, "god" + word.toLowerCase(), name, tail); return " ";
      });
      if (rest === sn) { keep.push(sn); return; }
      any = true;
      if (!/^(?:\W|and|also|but|so|then)*$/i.test(rest.trim())) keep.push(rest);
    });
    /* a story about the teller's own godfather and nobody else («My godfather came from Malta in 1952») is his story, and is read as before */
    var rest = keep.join("");
    if (!any || (!/\S/.test(rest.replace(/\W+/g, " ")) && list.every(function (g) { return /^(?:my|our)$/i.test(g.owner); }))) return { list: [], rest: t };
    return { list: list, rest: rest };
  }
  /* whose godparent, said from the person the page follows */
  function godLabels(out, list) {
    var rel = String(out.rel || "").toLowerCase(), man = /(?:father|dad)$/.test(rel) && !/grand/.test(rel), woman = /(?:mother|mum|mom)$/.test(rel) && !/grand/.test(rel);
    return list.map(function (g) {
      var o = g.owner.toLowerCase().replace(/\s+/g, " ").replace(/^(?:my|our) (?=\S)/, "").replace(/^late /, ""), kin = /^((?:great[- ]*)*grand(?:father|mother|pa|ma|dad)|dad|father|mum|mom|mother|wife|husband)(?:['\u2019]?s)?$/.exec(o), who;
      if (/^(?:my|our)$/.test(o)) who = "Your";
      else if (/^(?:his|her|their)$/.test(o)) who = cased(o);
      else if (kin && man && /^(?:dad|father)$/.test(kin[1])) who = "His";
      else if (kin && woman && /^(?:mum|mom|mother)$/.test(kin[1])) who = "Her";
      else if (kin) who = "Your " + kin[1] + "\u2019s";
      else who = o.replace(/['\u2019]s$/, "").split(" ").map(cased).join(" ") + "\u2019s";
      return { label: who + " " + g.word, name: g.name, said: g.said };
    });
  }
  /* «He had a brother who stayed behind and three sisters»: how many, when no names are given */
  var SIB_HAVE = /\b(he|she|they|i|we|who)\s+(?:also\s+)?(?:had|has|have)\s+((?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+(?:(?:older|elder|younger|little|big|half|step)[ -])?(?:brother|sister)s?\b[^.;!?]*)/gi;
  /* «My father Peter has one brother», «my nan had two sisters»: the relative the words are about, counted but not named. Its own pattern, because SIB_HAVE also masks the
     «I have two brothers» text out of the story's relation, and must not mask «my father». Only taken up where the story is about that relative (see the caller). */
  var SIB_HAVE_REL = new RegExp("(?:^|[^\\p{L}])((?:my|our)\\s+(dad|father|mum|mom|mother|grandfather|grandmother|grandad|grandpa|grandma|nan|nana|uncle|aunt|aunty|auntie)(?:\\s+(?:was\\s+)?\\p{Lu}[\\p{L}'\\u2019-]+)?)\\s*,?\\s+(?:also\\s+)?(?:had|has|have)\\s+((?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d{1,2})\\s+(?:(?:older|elder|younger|little|big|half|step)[ -])?(?:brother|sister)s?(?![\\p{L}'\\u2019-])(?!\\s+of\\s+(?!(?:mine|hers|his|theirs|ours)\\b))[^.;!?]*)", "giu");
  /* «Ana had a sister», «Peter has two brothers»: a named person's own brothers and sisters, counted. Taken up only where that name is the one the story is about (see the caller), so «Mary had a brother» in a story about Sean is not drawn. */
  var SIB_HAVE_NAME = new RegExp("(?:^|[.!?]\\s+)(\\p{Lu}[\\p{L}'\\u2019-]+)\\s+(?:also\\s+)?(?:had|has|have)\\s+((?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d{1,2})\\s+(?:(?:older|elder|younger|little|big|half|step)[ -])?(?:brother|sister)s?(?![\\p{L}'\\u2019-])(?!\\s+of\\s+(?!(?:mine|hers|his|theirs|ours)\\b))[^.;!?]*)", "gu");
  function relWord(w) { w = String(w || "").toLowerCase(); return /^(?:dad)$/.test(w) ? "father" : /^(?:mum|mom)$/.test(w) ? "mother" : /^(?:grandad|grandpa)$/.test(w) ? "grandfather" : /^(?:grandma|nan|nana)$/.test(w) ? "grandmother" : /^(?:aunty|auntie)$/.test(w) ? "aunt" : w; }
  function unnamedSiblings(text) {
    var out = [], re = new RegExp(SIB_HAVE.source + "|" + SIB_HAVE_REL.source, "giu"), m;
    while ((m = re.exec(String(text || "")))) {
      var part = m[2] || m[5], mine = /^(?:i|we)$/i.test(m[1] || ""), by = m[2] ? "" : relWord(m[4]), p, pr = /(?:^|\band\s+|,\s*)(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+(?:(?:older|elder|younger|little|big|half|step)[ -])?(brother|sister)s?\b(?!\s*,?\s*(?:named|called|:)?\s*\p{Lu})/gu;
      while ((p = pr.exec(part))) { var n = /^(a|an)$/i.test(p[1]) ? 1 : KID_NUMV[p[1].toLowerCase()] || +p[1] || 0; if (n) out.push({ rel: p[2].toLowerCase(), n: n, mine: mine, by: by }); }
    }
    var rn = new RegExp(SIB_HAVE_NAME.source, "gu"), q;
    while ((q = rn.exec(String(text || "")))) {
      var pn = /(?:^|\band\s+|,\s*)(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+(?:(?:older|elder|younger|little|big|half|step)[ -])?(brother|sister)s?\b(?!\s*,?\s*(?:named|called|:)?\s*\p{Lu})/gu, pm;
      while ((pm = pn.exec(q[2]))) { var nn = /^(a|an)$/i.test(pm[1]) ? 1 : KID_NUMV[pm[1].toLowerCase()] || +pm[1] || 0; if (nn) out.push({ rel: pm[2].toLowerCase(), n: nn, mine: false, by: "", forName: S.fold(q[1]) }); }
    }
    return out;
  }
  /* CHILDREN, AS LISTED: "they had four children: Giovanni, Luisa, Paolo and my mother Anna", "Their kids were Tom, Peg and Mary", "my mum was one of four children:
     Tom, Peg, Mary and Paddy". Each name is a child of the couple the story is telling of; they are taken out of the text before the story's person is named (it was
     naming the person Mary, or "Mary Peg"), and kept as { kin, poss, name }. "my mother Anna" in the list is the teller's own parent (read elsewhere), so she is
     counted but not listed again. The count the story gives ("four") is kept, so that what the list does not name can be said to be unnamed. */
  var KID_NUM = "(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
  /* THE WORDS A WRITER USES FOR «THEY HAD CHILDREN»: one list, here. The verb (had, has, raised, left behind, leaves, survived by), an optional count, the noun, and then the names: after a colon or a comma, after
     «named» or «called», or straight on («sons Ivan and Robert»). */
  var KID_HAD = "(?:had|have|has|having|with|raised|raising|raises|left(?:\\s+behind)?|leaves?|leaving|survived\\s+by)";
  var KID_RES = [
    { re: new RegExp("\\b" + KID_HAD + "\\s+(?:(" + KID_NUM + ")\\s+)?(children|kids|sons|daughters|boys|girls|twins)(?:\\s*,?\\s*(?:(?:but|and|though)\\s+)?(?:i|we)\\s+(?:only\\s+|just\\s+|really\\s+)?know\\s+(?:of\\s+)?(?:" + KID_NUM + "\\s+)?(?:of\\s+them\\s*)?[:,]\\s*|\\s*[:,]\\s*|\\s+(?:named|called|were)\\s+|\\s+(?=\\p{Lu}[\\p{L}'\u2019-]+\\s*(?:,|and\\b|&)))", "giu"), poss: "their" },   /* «had 6 children but I only know 3 of them, Ezekiel, Clementine and Ansel» */
    { re: new RegExp("\\b(their|his|her|our|my|the|these|those)\\s+(?:(" + KID_NUM + ")\\s+)?(children|kids|sons|daughters)\\s*(?:were|are|named|called|:|,)\\s*", "giu"), poss: "" },
    { re: new RegExp("\\b(their|his|her|our)\\s+(?:(" + KID_NUM + ")\\s+)?(children|kids|sons|daughters)\\s+(?=\\p{Lu}[\\p{L}'\u2019-]+\\s*(?:,|and\\b|&))", "giu"), poss: "" },
    { re: new RegExp("\\bone of\\s+(?:the\\s+)?(" + KID_NUM + ")\\s+(children|kids|siblings|sons|daughters)\\s*[:,]\\s*", "giu"), poss: "" },
    { re: new RegExp("\\b(?:(" + KID_NUM + ")\\s+)?(children|kids|sons|daughters)\\s+(?:named|called)\\s+", "giu"), poss: "their" },
    { re: new RegExp("\\b(?:and|plus|including)\\s+(?:(" + KID_NUM + ")\\s+)?(children|kids|sons|daughters)\\s*[:,]\\s*", "giu"), poss: "their" },   /* «leaving his wife Brunhilde and two daughters, Hedda and Gisela» */
    /* one child, named, after a verb of leaving in the same sentence: «left a wife, Philomena, and a son, Evander, who remained in Knin». The empty group keeps the count and the noun where the others have them. */
    { re: new RegExp("(?<=\\b(?:left|leaving|leaves?|survived\\s+by)\\b[^.;!?]*)\\b(?:and\\s+)?(?:an?|one)\\s+()(son|daughter|child)\\s*,\\s*", "giu"), poss: "their" }
  ];
  var KID_NUMV = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  function listedKids(text, ctx) {
    var out = [], rest = String(text || ""), count = 0, told = 0, seen = Object.create(null);
    function ok(w) { var f = S.fold(w); return w.length > 1 && (/^\p{Lu}/u.test(w) || lowerGiven(w)) && !STOP[f] && !MONTHS[f] && !REL.test(w) && !KINW.test(f) && !ADVERBISH.test(f) && !(strongPlace(ctx, f) && !(ctx && ctx.given && ctx.given[f])); }   /* inside a list of children, a capitalised word is a child's name unless the Atlas holds it as a real place: Eulalia, Fenwick and Mihael are tiny namesakes of villages */
    /* «john, Susan and my mother Mary»: a first name typed in lower case is still a child's name when the Atlas lists it as a given name (never a place or an ordinary word) */
    function lowerGiven(w) { return !!(ctx && ctx.given) && /^\p{Ll}[\p{L}'\u2019-]+$/u.test(w) && S.givenIn(w, ctx.given, ctx.skip).length > 0 && !(ctx.map && ctx.map[S.fold(w)] && ctx.map[S.fold(w)].length && !ctx.given[S.fold(w)]); }
    KID_RES.forEach(function (R, ri) {
      var re = new RegExp(R.re.source, R.re.flags), m, cuts = [];
      while ((m = re.exec(rest))) {
        var start = m.index + m[0].length, tail = rest.slice(start), end = tail.search(/[.;!?\n]/); if (end < 0) end = tail.length; tail = tail.slice(0, end);
        var items = tail.split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*/i), used = 0, listed = 0, got = [], nameEnd = -1;
        for (var i = 0; i < items.length; i++) {
          var it = items[i].trim(); if (!it) { used += 0; continue; }
          var pm = /^(?:my|our)\s+(?:mother|mum|mom|father|dad|aunt|uncle)\s+(?:was\s+)?(\p{Lu}[\p{L}'’-]+)(?:\s+\p{Lu}[\p{L}'’-]+)?$/u.exec(it);
          var nm = pm ? null : /^(\p{L}[\p{L}'’-]+)(?:\s+(?:(?:de|del|della|di|da|van|von|der|den|la|le)\s+)*\p{Lu}[\p{L}'’-]+)?(?=$|\s+(?:were|are|was|all|both|born|who|aged|age|and)\b)/u.exec(it);
          if (!pm && !(nm && ok(nm[1]))) break;
          listed++; if (nm) got.push(nm[1]);
          if (nm && nm[0].length < it.length) { nameEnd = nm[0].length; break; }   /* «Robert who all remained in Senj»: the list ends at the name; what follows is told of them and is left in the text */
        }
        if (!listed) continue;
        if (ri !== 3) told = told || listed;
        /* the span the list took, up to the end of its last name, is removed */
        var cutEnd = start, pos = 0; for (var k2 = 0; k2 < listed; k2++) { var ix = tail.indexOf(items.filter(Boolean)[k2], pos); if (ix < 0) break; pos = ix + items.filter(Boolean)[k2].length - (k2 === listed - 1 && nameEnd > -1 ? items.filter(Boolean)[k2].trim().length - nameEnd : 0); cutEnd = start + pos; }
        var n = KID_NUMV[String(m[1] || m[2] || "").toLowerCase()] || (/^\d+$/.test(m[1] || "") ? +m[1] : 0); if (!n && m[2] && /^\d+$/.test(m[2])) n = +m[2];
        if (ri === 1 || ri === 2) { n = KID_NUMV[String(m[2] || "").toLowerCase()] || (/^\d+$/.test(m[2] || "") ? +m[2] : 0); }
        if (ri === 3) { var sk = /^(?:sons|brothers)$/i.test(m[2]) ? "brother" : /^(?:daughters|sisters)$/i.test(m[2]) ? "sister" : "sibling"; got.forEach(function (g) { var k = S.fold(g); if (seen[k]) return; seen[k] = 1; out.push({ kin: sk, poss: "", name: cased(g), of: true }); }); }
        else count = count || n;
        got.forEach(function (g) { var k = S.fold(g); if (seen[k]) return; seen[k] = 1; out.push({ kin: /^(?:sons|boys)$/i.test(m[ri === 1 || ri === 2 ? 3 : 2] || "") ? "son" : /^(?:daughters|girls)$/i.test(m[ri === 1 || ri === 2 ? 3 : 2] || "") ? "daughter" : "child", poss: R.poss || ((ri === 1 || ri === 2) && m[1] && !/^(?:the|these|those)$/i.test(m[1]) ? m[1].toLowerCase() : "") , name: cased(g) }); });
        cuts.push([m.index + m[0].length - m[0].replace(/^[^]*?(?=\b(?:children|kids|sons|daughters|boys|girls|siblings)\b)/i, "").length, cutEnd]);
      }
      cuts.sort(function (x, y) { return y[0] - x[0]; }).forEach(function (c) { rest = rest.slice(0, c[0]) + " " + rest.slice(c[1]); });
    });
    return { list: out, count: count, unnamed: count > told && told ? count - told : 0, rest: rest };   /* «four children: Tom and Peg»: two are told of and not named */
  }
  /* ---- THE FAMILY, BOTH SIDES -----------------------------------------------------------------------------------------------
     A story that tells of both parents, or of anyone above the second of them, is a family and not one person's life. Every person is placed by the way up from the
     teller («F» my father, «MFM» my mother's father's mother), whoever the words start from: «my mum's dad», «his mother», «Rosa's father», «her mother», «Pietro's dad».
     What follows a person's name, up to the next person, is told of them. Read first; a story that is not of this shape goes to the readers below, unchanged. */
  var TR_REL = "(?:great[- ]+)*(?:grand[- ]?(?:father|mother|dad|mum|mom|pa|ma)|grand?dad|grandma|granny|grandpa|father|mother|daddy|dad|mum|mom|mam)";
  var TR_OTHER = "(?:step[- ]?(?:father|mother|dad|mum|mom)|parents|brothers?|sisters?|siblings?|uncles?|aunts?|aunty|auntie|cousins?|sons?|daughters?|children|kids?|wife|husband|partner)";
  var TR_NOTNAME = /^(?:a|an|the|and|or|nor|but|who|whom|whose|which|was|is|are|were|be|been|born|died|dies|from|in|on|at|of|to|then|than|they|them|he|she|him|it|we|us|i|me|my|his|her|hers|their|our|your|married|marries|marry|wed|met|meet|moved|move|came|come|comes|went|go|lived|living|lives|with|without|for|near|about|around|circa|before|after|when|where|had|has|have|also|too|named|called|name|there|here|later|now|not|never|still|just|only|left|arrived|emigrated|migrated|settled|relocated|returned|worked|works|passed|buried|did|does|as|by|that|this|these|those|so|because|while|until|since|both|all|each|one|two|three|first|second|last|originally|grew|ran|joined|served|studied|became|remarried|travelled|traveled|sailed|fought|owned|opened|built|loved|liked|got|gave|took|made|kept|said|told|going|gone|would|could|will|can|no|yes|if|up|down|out|over|under|again|once|soon|ago|year|years|age|aged|side|family|nee|née|maiden|surname|called|known|came|is|am)$/i;
  var TR_LEADIN = /^\W*(?:(?:and|but|so|then|later|also|sadly|finally)\s*,?\s+)*(?:(?:in|by|around|about|after|before|from|during)\s+(?:the\s+)?(?:\d{1,2}(?:st|nd|rd|th)?\s+)?(?:\p{L}+\s+)?(?:1[5-9]|20)\d\ds?\s*,?\s*)?(?:(?:and|then|later|also)\s+)*$/iu;
  function trEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function readTree(t, ctx) {
    var text = String(t || "").replace(/[\[(]\s*(?:born|b\.?)\s*((?:1[5-9]|20)\d\d)\s*[\])]/gi, ", born $1,").replace(/[\[(]\s*(?:died|d\.)\s*((?:1[5-9]|20)\d\d)\s*[\])]/gi, ", died $1,");
    if (!/\bmy\s+(?:late\s+)?(?:father|dad|mother|mum|mom)\b/i.test(text)) return null;
    var P = Object.create(null), order = [], hist = [], loose = [], also = [], lead = "", lastKin = null, sentNo = 0, named = 0, byName = 0, cur = "";
    function sexOf(path) { return path ? path.charAt(path.length - 1) : ""; }   /* «F» a man, «M» a woman */
    function person(path) { if (!P[path]) { P[path] = { path: path, name: "", given: "", surname: "", chunks: [] }; order.push(path); } return P[path]; }
    function focus(path) { if (!path) return; var i = hist.indexOf(path); if (i > -1) hist.splice(i, 1); hist.push(path); cur = path; }
    function byPronoun(pro) { var want = /^(?:he|his)$/i.test(pro) ? "F" : "M"; for (var i = hist.length - 1; i >= 0; i--) if (sexOf(hist[i]) === want) return hist[i]; return ""; }
    function coupleNow() {
      for (var i = hist.length - 1; i > 0; i--) for (var j = i - 1; j >= Math.max(0, i - 3); j--) {
        var a = hist[i], b = hist[j]; if (a.length === b.length && a.slice(0, -1) === b.slice(0, -1) && sexOf(a) !== sexOf(b)) return [a, b];
      }
      return P.F && P.M ? ["F", "M"] : [];
    }
    function isWord(w) { var f = S.fold(w); return !!w && w.length > 1 && !TR_NOTNAME.test(w) && !MONTHS[f] && !KINW.test(f) && !new RegExp("^" + TR_REL + "$", "i").test(w) && !new RegExp("^" + TR_OTHER + "$", "i").test(w); }
    /* a first name typed in lower case that the Atlas does not list («his mother was ana horvat»): taken only straight after «was» or «is», with a second word that
       reads as a surname and nothing after the two but a pause or what is said of a person, so «his father was strict» or «was working class» names nobody */
    function unlisted(word, after) {
      var f = S.fold(word), n = /^((?:[\p{L}][\p{L}'’-]+\s*){1,3}?)(?=\s*(?:$|[,;.\[(]|(?:who|whose|from|born|and|died|in|was)(?![\p{L}])))/u.exec(after);
      function plain(x) { return plainWord(x) || LC[x] || NUMW[x] || DEMONYM[x] || /(?:ing|ed|ly|ful|ous|ive|less|able|ish)$/.test(x); }
      return !!n && !!n[1].trim() && f.length > 2 && !plain(f) && !(ctx.map && ctx.map[f]) && n[1].trim().split(/\s+/).every(function (w) { return isWord(w) && !plain(S.fold(w)); });
    }
    /* the name straight after the word for who they are: up to four words, the first a name the page can tell (a capital, a given name it knows, or after «named») */
    function nameAt(rest, met) {
      var m = /^(\s*,)?(\s*(?:'s\s+)?(?:(?:name\s+)?(?:was|is)\s+(?:(?:also|actually)\s+)?(?:(?:named|called)\s+)?|(?:named|called)\s+|name\s+)?)\s*/i.exec(rest), at = m ? m[0].length : 0;
      var intro = !!(m && /named|called|name/i.test(m[2])), words = [], re = /^([\p{L}][\p{L}'’-]*)(\s*)/u, w;
      while (words.length < 4 && (w = re.exec(rest.slice(at)))) {
        var word = w[1]; if (!isWord(word)) break;
        if (!words.length) { var f = S.fold(word); if (!(intro || /^\p{Lu}/u.test(word) || (ctx.given && ctx.given[f]) || ((met || (m && /\b(?:was|is)\b/i.test(m[2]))) && unlisted(word, rest.slice(at + w[0].length))))) break; if (!intro && !(ctx.given && ctx.given[f]) && ctx.map && ctx.map[f]) break; if (!intro && (OCC[f] || ADVERBISH.test(f))) break; }
        else if (ADVERBISH.test(S.fold(word))) break;
        words.push(word); at += w[0].length; if (!w[2]) break;
      }
      if (!words.length) return { name: "", len: 0 };
      var tail = /\s+$/.exec(rest.slice(0, at)); return { name: words.join(" "), len: at - (tail ? tail[0].length : 0) };
    }
    function setName(pe, name) {
      if (!name) return true;
      var w = name.split(/\s+/), given = cased(w[0]);
      if (pe.name) {
        if (S.fold(pe.given) !== S.fold(given)) return false;
        if (pe.surname || w.length < 2) return true;
      } else named++;
      pe.given = given; pe.surname = w.length > 1 ? surnameCase(w.slice(1).map(cased).join(" ")) : "";
      pe.name = given + (pe.surname ? " " + pe.surname : ""); return true;
    }
    function knownNames() { return order.filter(function (k) { return P[k].given; }).map(function (k) { return trEsc(P[k].given); }); }
    function bearer(first, full) {
      var hit = order.filter(function (k) { return P[k].given && S.fold(P[k].given) === S.fold(first); });
      if (full && hit.length > 1) { var f2 = hit.filter(function (k) { return S.fold(P[k].name) === S.fold(full); }); if (f2.length) hit = f2; }
      if (hit.length < 2) return hit[0] || "";
      for (var i = hist.length - 1; i >= 0; i--) if (hit.indexOf(hist[i]) > -1) return hist[i];
      return hit[0];
    }
    function steps(chain) {
      var out = [], re = new RegExp(TR_REL, "giu"), m;
      while ((m = re.exec(chain))) {
        var w = m[0].toLowerCase(), male = /(?:father|dad|daddy|pa|grandad|granddad)$/.test(w), greats = (w.match(/great/g) || []).length;
        if (/grand|granny/.test(w)) for (var i = 0; i <= greats; i++) out.push("?");
        out.push(male ? "F" : "M");
      }
      return out;
    }
    var sents = text.split(/(?:[!?]+|\.+(?!\d))(?:\s+|$)|\n+/);
    for (var si = 0; si < sents.length; si++) {
      var sent = sents[si]; if (!sent.trim()) continue; sentNo++;
      var ms = [], m;
      /* «my dad», «his mother», «Rosa's father», «my parents», «her sister» */
      var names = knownNames(), owner = "(my|our|his|her|their" + (names.length ? "|(?:" + names.join("|") + ")(?:\\s+[\\p{L}'’-]+){0,2}?(?:['’]s?|s)" : "") + ")";
      var kre = new RegExp("(?<![\\p{L}'’-])" + owner + "\\s+(?:(?:late|dear|own|other)\\s+)?(" + TR_REL + "(?:(?:['’]s|s['’]?)?\\s+" + TR_REL + ")*|" + TR_OTHER + ")(?![\\p{L}-])", "giu");
      while ((m = kre.exec(sent))) ms.push({ at: m.index, end: m.index + m[0].length, kind: "kin", own: m[1], chain: m[2] });
      /* a person already named, by name */
      if (names.length) {
        var nre = new RegExp("(?<![\\p{L}'’-])(" + names.join("|") + ")(?![\\p{L}'’-])", "giu");
        while ((m = nre.exec(sent))) {
          var s0 = m.index; if (ms.some(function (o) { return s0 >= o.at && s0 < o.end; })) continue;
          /* «his father, marko, was from ...»: a name straight after the word for who they are is that person's own, even when someone above bears it too */
          if (ms.some(function (o) { return o.kind === "kin" && s0 >= o.end && /^\s*,?\s*(?:(?:name\s+)?(?:was|is)\s+(?:(?:also|actually)\s+)?(?:(?:named|called)\s+)?|(?:named|called)\s+|name\s+)?$/i.test(sent.slice(o.end, s0)); })) continue;
          var before = sent.slice(0, s0), obj = /\b(?:married|marries|marry|wed|met|meet)\s*$/i.test(before);
          if (!(obj || TR_LEADIN.test(before) || /(?:,|;|\b(?:and|but|so|then|while|whereas)\b)\s*$/i.test(before))) continue;
          var tailW = /^(?:\s+[\p{L}'’-]+){0,3}/u.exec(sent.slice(s0 + m[0].length))[0], full = m[1], used = 0;
          tailW.split(/(?=\s)/).forEach(function (piece) { var w = piece.trim(); if (w && used >= 0 && isWord(w)) { full += " " + w; used += piece.length; } else if (w) used = used < 0 ? used : -used - 1; });
          var k = bearer(m[1], full); if (!k) continue;
          var surLen = 0, sn = P[k].surname;
          if (sn) { var sm = new RegExp("^\\s+" + trEsc(sn) + "(?![\\p{L}-])", "iu").exec(sent.slice(s0 + m[0].length)); if (sm) surLen = sm[0].length; }
          ms.push({ at: s0, end: s0 + m[0].length + surLen, kind: "name", path: k, obj: obj });
        }
      }
      var pre = /(?<![\p{L}'’-])(he|she|they)(?![\p{L}'’-])/giu;
      while ((m = pre.exec(sent))) {
        var p0 = m.index, bf = sent.slice(0, p0);
        if (ms.some(function (o) { return p0 >= o.at && p0 < o.end; })) continue;
        if (TR_LEADIN.test(bf) || /(?:,|;|\b(?:and|but|so|then|when|where|while)\b)\s*(?:(?:in|by)\s+(?:1[5-9]|20)\d\d\s*,?\s*)?$/i.test(bf)) ms.push({ at: p0, end: p0 + m[0].length, kind: "pro", pro: m[1].toLowerCase() });
      }
      var me = /(?<![\p{L}'’-])i(?=\s+(?:was|am|have|had|moved|live|grew|got|married))/giu;
      while ((m = me.exec(sent))) ms.push({ at: m.index, end: m.index + 1, kind: "me" });
      ms.sort(function (a, b) { return a.at - b.at; });
      if (!ms.length) { if (cur && P[cur]) P[cur].chunks.push(sent); continue; }
      var prevTargets = null, lastEnd = 0;
      for (var i = 0; i < ms.length; i++) {
        var x = ms[i], nextAt = i + 1 < ms.length ? ms[i + 1].at : sent.length;
        if (x.at < lastEnd) continue;
        var targets = [], after = x.end, objVerb = /\b(married|marries|marry|wed|met|meet)\s*$/i.exec(sent.slice(0, x.at));
        if (x.kind === "me") targets = [];
        else if (x.kind === "pro") { if (x.pro === "they") targets = coupleNow(); else { var bp = byPronoun(x.pro); if (bp) targets = [bp]; } }
        else if (x.kind === "name") targets = [x.path];
        else if (/^(?:parents)$/i.test(x.chain)) { if (/^(?:my|our)$/i.test(x.own)) targets = ["F", "M"].filter(function (k) { return P[k]; }); }
        else if (new RegExp("^" + TR_OTHER + "$", "i").test(x.chain)) {
          /* a husband or wife of someone on the line: of a parent, the other parent; anyone else's is left to the readers of spouses and relatives */
          var oo = /^(?:his|her)$/i.test(x.own) ? byPronoun(x.own) : "";
          if (/^(?:wife|husband)$/i.test(x.chain) && oo.length === 1) targets = [oo === "F" ? "M" : "F"];
          if (targets.length) { var na = nameAt(sent.slice(x.end, nextAt)); if (!setName(person(targets[0]), na.name)) targets = []; else after = x.end + na.len; }
        } else {
          var own = x.own.toLowerCase(), base = null, sp = steps(x.chain), viaRef = false;
          if (own === "my" || own === "our") base = "";
          else if (own === "his" || own === "her") {
            viaRef = true;
            var want = own === "his" ? "F" : "M", lk = lastKin;
            /* «Rosa's mother was Julia and her father was Anton», «his father was Luka. His mother was Ana»: the second parent of the same person */
            if (lk && sp.length === 1 && lk.owner && sexOf(lk.owner) === want && lk.step !== sp[0] && !(P[lk.owner + sp[0]] && P[lk.owner + sp[0]].name) && (lk.sent === sentNo || (lk.viaRef && lk.sent === sentNo - 1))) base = lk.owner;
            else base = byPronoun(own) || null;
          } else if (own === "their") base = null;
          else { viaRef = true; byName++; var first = x.own.replace(/(?:['’]s?|s)$/i, ""); base = bearer(first.split(/\s+/)[0], first) || bearer(x.own.split(/[\s'’]/)[0]) || null; }
          if (base != null) {
            var nm = nameAt(sent.slice(x.end, nextAt), !!objVerb), unsure = sp.indexOf("?") > -1;
            after = x.end + nm.len;
            if (unsure) {
              var depth = base.length + sp.length, sex = sp[sp.length - 1];
              var found = nm.name ? order.filter(function (k) { return k.length === depth && k.indexOf(base) === 0 && sexOf(k) === sex && P[k].given && S.fold(P[k].given) === S.fold(nm.name.split(" ")[0]); }) : [];
              if (found.length === 1) targets = found;
              else if (nm.name) { loose.push({ depth: depth, sex: sex, name: nm.name, fact: sent.slice(after, nextAt), ofLead: base === lead }); }   /* side not said */
              lastKin = null;
            } else {
              var path = base + sp.join("");
              if (path) {
                var pe = person(path);
                if (setName(pe, nm.name)) targets = [path]; else also.push({ poss: "my", kin: path.length === 1 ? (path === "F" ? "father" : "mother") : sexOf(path) === "F" ? "grandfather" : "grandmother", name: nm.name.split(" ").map(cased).join(" "), born: null, died: null });
                if (!lead && path.length === 1 && base === "") lead = path;
                lastKin = { owner: path.slice(0, -1), step: sexOf(path), sent: sentNo, viaRef: viaRef };
              }
            }
          }
        }
        var chunk = sent.slice(after, nextAt); lastEnd = after;
        if (i === 0 || !ms.slice(0, i).some(function (o) { return o.at < x.at; })) { var lead0 = sent.slice(0, x.at); if (lead0.trim() && TR_LEADIN.test(lead0)) chunk = chunk.replace(/\s*$/, "") + " " + lead0.replace(/^\W*(?:(?:and|but|so|then|later|also)\s*,?\s+)+/i, "").trim(); }
        if (objVerb && prevTargets && prevTargets.length === 1 && targets.length === 1 && prevTargets[0] !== targets[0]) {
          /* «my dad met my mum Rosa in Perth in 1971»: where and when is told of them both */
          var verb = /^m[ae]r/i.test(objVerb[1]) || /^wed/i.test(objVerb[1]) ? "married" : "met", shared = verb + " " + chunk.replace(/\s*\b(?:and|but)\s*$/i, "");
          P[prevTargets[0]].chunks.push(shared); P[targets[0]].chunks.push(shared);
          if (new RegExp("^\\s*(?:who|whose)\\b", "i").test(chunk)) P[targets[0]].chunks.push(chunk);
          focus(targets[0]); focus(prevTargets[0]); continue;
        }
        targets.forEach(function (k) { person(k); if (chunk.trim() && !LINE_OF.test(chunk)) P[k].chunks.push(chunk); });
        if (targets.length) { for (var q = targets.length - 1; q >= 0; q--) focus(targets[q]); prevTargets = targets; } else { cur = ""; prevTargets = null; }
      }
    }
    if (lead !== "F" && lead !== "M") return null;
    var other = lead === "F" ? "M" : "F";
    /* this reader is for a family with two sides to it, or one that names someone through another's name; a single line goes on as before */
    var twoSides = order.some(function (k) { return k.charAt(0) === other && k.length > 1 && P[k].name; }) || (P[lead] && P[lead].name && P[other] && P[other].name);
    if (named < 2 || !(twoSides || byName)) return null;
    var people = Object.create(null), keys = [];
    order.forEach(function (path) {
      var pe = P[path], k = path.charAt(0) === lead ? path : "S" + path.slice(1);
      pe.key = k; pe.sex = sexOf(path) === "F" ? "M" : "F"; pe.text = ""; people[k] = pe; keys.push(k);
    });
    keys.forEach(function (k) {
      var all = { origin: null, born: null, died: null, married: null, met: null, moves: [] };
      people[k].chunks.forEach(function (c) {
        var e = readEvents(c, ctx, { met: true, who: people[k].given });
        all.origin = all.origin || e.origin; all.born = fillEvent(all.born, e.born); all.died = fillEvent(all.died, e.died); all.married = fillEvent(all.married, e.married); all.moves = all.moves.concat(e.moves);
        if (e.met && e.met.place && !all.met) all.met = e.met;
        if (e.nat && !all.nat) all.nat = e.nat;
      });
      /* «born 1932, from Zadar» says where they are from; a birth place is one told with «born in» */
      var bp = all.born && all.born.place && all.born.place.word, said = " " + S.fold(people[k].chunks.join(" . ")) + " ";
      if (bp && new RegExp(" from (?:the )?" + trEsc(S.fold(bp)) + " ").test(said) && !new RegExp(" born (?:(?:in )?\\d{4} )?(?:in|at|near) (?:the )?" + trEsc(S.fold(bp)) + " | (?:in|at|near) " + trEsc(S.fold(bp)) + " (?:in )?\\d{4} ").test(said)) {
        all.origin = all.origin || all.born.place; all.born = Object.assign({}, all.born, { place: null }); if (all.born.year == null) all.born = null;
      }
      people[k].ev = all; people[k].occ = occIn(people[k].chunks.join(" "));
    });
    return { people: people, order: keys, subject: lead, kids: readKids(t, ctx), also: also, loose: loose.map(function (g) { return Object.assign({ ev: readEvents(g.fact, ctx) }, g); }), both: true };
  }

  function readFamily(t, ctx) {
    { var byKin = Object.create(null), gk = /\b[Mm]y\s+(?:(?:other)\s+)?grand(mother|father)\s*,?\s+(?:(?:was|is)\s+)?(\p{Lu}[\p{Ll}'\u2019-]+)/gu, gx;
      while ((gx = gk.exec(String(t || "")))) { var gf = S.fold(gx[2]); if (STOP[gf] || COMMON[gf] || MONTHS[gf]) continue; var seen2 = byKin[gx[1]] || (byKin[gx[1]] = []); if (seen2.indexOf(gf) < 0) seen2.push(gf); }
      if (Object.keys(byKin).some(function (k) { return byKin[k].length > 1; })) return null; }
    var people = Object.create(null), order = [], subject = null, cur = null;
    function person(key, name) {
      var p = people[key];
      if (!p) { p = people[key] = { key: key, name: "", given: "", surname: "", text: "", chunks: [] }; order.push(key); }
      if (name && !p.name) {
        var parts = name.split(/\s+/); p.name = cased(parts[0]); p.given = p.name; if (parts[1]) { p.surname = surnameCase(parts.slice(1).join(" ")); p.name += " " + p.surname; }
      }
      return p;
    }
    var hist = [], myParents = Object.create(null), mySides = Object.create(null), tellerBorn = false, chain = null, sentNo = 0;
    function mention(k) { var i = hist.indexOf(k); if (i > -1) hist.splice(i, 1); hist.push(k); }
    function sexOf(k) { var q = people[k]; if (q && q.sex) return q.sex; return /F$/.test(k) ? "M" : /M$/.test(k) ? "F" : null; }
    /* "THEY" is the couple just told of: the last two people mentioned, when one is a man and one a woman ("his mother ... his father ... They moved to Harare") */
    var THEY = /^\W*(?:(?:and|then|later|(?:in|by|around)\s+(?:1[5-9]\d\d|20[0-2]\d)\s*,?)\s+)*they\b/i;
    function couple() { var a = hist[hist.length - 1], b = hist[hist.length - 2], sa = a && sexOf(a), sb = b && sexOf(b); return sa && sb && sa !== sb ? [a, b] : null; }
    /* a word that can be a person's given name after "my dad" / "his mother": written with a capital, or a given name the Atlas knows when typed in lower case */
    function nameWord(w) {
      var f = S.fold(w);
      if (!w || /^one$/.test(f) || STOP[f] || COMMON[f] || OCC[f] || MONTHS[f] || EV_BORN.test(f) || EV_DIED.test(f) || EV_WED.test(f) || EV_MOVE.test(f) || EV_CAUSE.test(f) || KINW.test(f) || REL.test(f) || (ctx.map && ctx.map[f] && !(ctx.given && ctx.given[f]))) return false;
      return /^\p{Lu}/u.test(w) || !!(ctx.given && S.givenIn(w, ctx.given, ctx.skip).length);
    }
    /* WHO "SHE" IS: the last person mentioned who can be a woman; a man's sentence is never given to her */
    function heFor(pro) { var want = /^he$/i.test(pro) ? "M" : "F"; for (var i = hist.length - 1; i >= 0; i--) { var sx = sexOf(hist[i]); if (!sx || sx === want) return hist[i]; } return null; }
    /* "was married to Milica": a wife (or husband) of that person, a person of her own. The subject's is S, anyone else's is their key and S. */
    function spouseOf(key, chunk) {
      var sm = /\bmarried\s+(?:to\s+)?(\p{Lu}[\p{L}'’-]{2,})(?:\s+(\p{Lu}[\p{L}'’-]{2,}))?/u.exec(chunk) || /\b(?:[Hh]is|[Hh]er|[Tt]heir)\s+(?:wife|husband|spouse|partner)\s+(?:(?:was|is|named|called)\s+)?(\p{Lu}[\p{L}'’-]{2,})(?:\s+(\p{Lu}[\p{L}'’-]{2,}))?/u.exec(chunk);
      if (!sm || STOP[S.fold(sm[1])] || COMMON[S.fold(sm[1])] || MONTHS[S.fold(sm[1])] || /^(?:In|On|At|My|His|Her|Their|The|And)$/.test(sm[1])) return;
      var sk2 = key === subject ? "S" : key + "S"; if (people[sk2] && people[sk2].name) return;
      var after = surnameAfter(chunk.slice(chunk.indexOf(sm[1], sm.index) + sm[1].length)), sn = after ? " " + after.sur : "";
      var sp = person(sk2, sm[1] + sn), own = sexOf(key); sp.sex = own === "M" ? "F" : own === "F" ? "M" : null; mention(sk2);
    }
    function isFirst(w, k) { return !!people[k].given && S.fold(people[k].given) === S.fold(w); }
    function hasTold(k, what) { return people[k].chunks.some(function (c) { return !!readEvents(c, ctx)[what]; }); }
    /* «my grandfather» is one of the two men above the teller's parents: found by first name. Which side is not said, so without a name that fits just one, nobody is guessed. */
    var waiting = [], also = [], loose = [];
    function giveGrand(g) {
      var hit = g.name ? order.filter(function (k) { return /^[FM][FM]$/.test(k) && k.charAt(1) === g.sex && isFirst(g.name, k); }) : [];
      if (hit.length !== 1) return false;
      people[hit[0]].chunks.push(" " + g.fact.replace(/^\s+/, "")); mention(hit[0]); chain = { key: hit[0], at: sentNo }; cur = hit[0]; return true;
    }
    String(t || "").split(/[.!?]+(?:\s+|$)|\n+/).forEach(function (sent) {
      var great = greatSaid(sent, nameWord);
      if (great && great.name) { sentNo++; loose.push(great); return; }
      var gs = grandSaid(sent, nameWord);
      if (gs) {
        sentNo++;
        if (!giveGrand(gs)) waiting.push(gs);
        if (!gs.tail) return;
        sent = gs.tail;
      }
      /* «his grandfather was Luka ...» is about a grandparent (read on its own, below the family), never more about the parent told of last */
      sent = sent.replace(GRAND_CLAUSE, "");
      if (!sent.trim()) return;
      sentNo++;
      var re = new RegExp(INTRO.source, "giu"), ms = [], m;
      while ((m = re.exec(sent))) ms.push({ at: m.index, end: m.index + m[0].length, poss: (m[1] || "").toLowerCase(), steps: stepsOf(m[2]), name: m[3] });
      /* "his mother ... met his father there", "my dad moved to Johannesburg": a parent named without a verb after the word. The first one is only the subject when it is "my dad Mirko". */
      { var bre = /\b(my|his|her|their)\s+((?:(?:father|dad|mother|mum|mom)(?:'?s)?\s+)*(?:father|dad|mother|mum|mom))\b(?!(?:'?s)?\s+(?:name\s+)?(?:was|is|named|called)\b)/giu, bm;
        while ((bm = bre.exec(sent))) {
          var bs = bm.index, be = bm.index + bm[0].length;
          if (ms.some(function (o) { return bs < o.end && be > o.at; })) continue;
          if (/'s\s*$/i.test(sent.slice(0, bs))) continue;
          ms.push({ at: bs, end: be, poss: bm[1].toLowerCase(), steps: stepsOf(bm[2]), name: "", bare: true });
        }
        ms.sort(function (x, y) { return x.at - y.at; }); }
      /* "HIS FATHER MIRKO AND MOTHER MILICA": the second parent shares the "his" of the first, so it has no word of its own to be found by. It is
         read as "his mother Milica" (and "her father X and mother Y" the same), or Milica was lost and her places went to the father. */
      { var sre = /^\s*,?\s*(?:and|&)\s+(mother|mum|mom|father|dad)\s+(?:named\s+|called\s+)?([\p{L}'’-]+)/iu, extra = [];
        ms.slice().forEach(function (o) {
          if (!o.poss || o.poss === "has" || o.bare || !o.steps || o.steps.length !== 1) return;
          var sm = sre.exec(sent.slice(o.end)); if (!sm) return;
          var nf = S.fold(sm[2]);
          if (/^(?:a|an|the|my|his|her|their|not|also|now|and|who|was|is|were|are)$/i.test(sm[2]) || STOP[nf] || COMMON[nf] || OCC[nf] || MONTHS[nf]) return;
          var k0 = o.end + sm[0].toLowerCase().indexOf(sm[1].toLowerCase()), k1 = o.end + sm[0].length;
          if (ms.concat(extra).some(function (q) { return k0 < q.end && k1 > q.at; })) return;
          extra.push({ at: k0, end: k1, poss: o.poss, steps: KIN_STEP[sm[1].toLowerCase()], name: sm[2], grp: true });
        });
        if (extra.length) { ms = ms.concat(extra); ms.sort(function (x, y) { return x.at - y.at; }); } }
      /* "HAS A MOTHER MILICA AND A FATHER MIRKO": the parents of the person just named, told as a list instead of "his mother was ... his father was ...".
         The person they belong to is the one named just before "has" (the entry before them), so each is a parent of THAT person. */
      { var hre = /\b(?:has|had|have)\s+(?:a|an)\s+(mother|mum|mom|father|dad)\s+(?:named\s+|called\s+)?([\p{L}'’-]+)/giu, hm, hasAt = -1;
        while ((hm = hre.exec(sent))) {
          if (hasAt < 0) hasAt = hm.index;
          ms.push({ at: hm.index, end: hm.index + hm[0].length, poss: "has", steps: KIN_STEP[hm[1].toLowerCase()], name: hm[2] });
        }
        if (hasAt > -1) {
          var lre = /(?:,|\band)\s+(?:a|an)\s+(mother|mum|mom|father|dad)\s+(?:named\s+|called\s+)?([\p{L}'’-]+)/giu, lm;
          while ((lm = lre.exec(sent))) if (lm.index > hasAt && !ms.some(function (o) { return lm.index < o.end && lm.index + lm[0].length > o.at; }))
            ms.push({ at: lm.index, end: lm.index + lm[0].length, poss: "has", steps: KIN_STEP[lm[1].toLowerCase()], name: lm[2] });
          ms.sort(function (x, y) { return x.at - y.at; });
        } }
      /* "MIRKO SENIOR'S FATHER'S NAME WAS STIPE": the father (or mother) of a man already named, told by his name and "senior" rather than by "his father".
         The elder of the people with that first name is the one meant (a namesake son is the younger), and the new person is one step above him. */
      { var sn1 = /([\p{L}'’-]+)\s+(?:senior|snr|sr)\.?(?:'?s)?\s+(father|dad|mother|mum|mom)(?:'?s)?\s+(?:name\s+)?(?:was|is|named|called)\s+([\p{L}'’-]+)/iu.exec(sent);
        if (sn1) {
          var hk = null; order.forEach(function (k) { if (people[k].given && S.fold(people[k].given) === S.fold(sn1[1]) && (!hk || k.length > hk.length)) hk = k; });
          if (hk && nameWord(sn1[3])) { var nk = hk + KIN_STEP[sn1[2].toLowerCase()]; person(nk, sn1[3]); return; }   /* not "mentioned": the couple that "they" means is still the parents */
        } }
      /* "MIRKO'S FATHER MATE WAS BORN IN SENJ IN 1920", "Mirko's father was Mate": the father (or mother) of a person already NAMED, told with his name rather than "his father".
         David: «Mirko's father Mate was born in Senj in 1920 ... father still not showing». The person is the one step up from whoever has that first name; what is said of the new
         one after his name is kept for him. A name no one in the story bears is left to the rules below. */
      { var np1 = /(\p{Lu}[\p{L}'\u2019-]+?)(?:'s|\u2019s)\s+(father|dad|mother|mum|mom)\s+(?:name\s+)?(?:(?:was|is|named|called)\s+)?(\p{Lu}[\p{L}'\u2019-]+)/u.exec(sent);
        if (np1) {
          var hk2 = null; order.forEach(function (k) { if (people[k].given && S.fold(people[k].given) === S.fold(np1[1]) && (!hk2 || k.length > hk2.length)) hk2 = k; });
          if (hk2 && nameWord(np1[3]) && KIN_STEP[np1[2].toLowerCase()]) {
            var nk2 = hk2 + KIN_STEP[np1[2].toLowerCase()], pp2 = person(nk2, np1[3]);
            var after = sent.slice(np1.index + np1[0].length).replace(/^\s*,?\s*/, ""); if (after) pp2.chunks.push(" " + after);
            mention(nk2); return;
          }
        } }
      /* "WHEN MY FATHER WAS AROUND 3 THEY MOVED TO BOTSWANA": the move is the couple's (his parents), and the child went with them, so it is told of him too */
      { var wm = /^\W*(?:when|while|once|after)\s+(my|his|her)\s+(father|dad|mother|mum|mom)\s+was\s+(?:(?:only|just|about|around|aged?|nearly|almost)\s+)*\d{1,2}(?:\s+years?(?:\s+old)?)?\s*,?\s+(?=they\b)(.*)$/i.exec(sent);
        if (wm && subject && couple()) {
          var ck = (/^my$/i.test(wm[1]) ? "" : subject) + KIN_STEP[wm[2].toLowerCase()];
          /* "..., and when he was around 18 he moved to Johannesburg": from there it is the child's own move, not his parents' */
          var sp2 = /,?\s+and\s+(?:when|then|later|after|once)\b[^,]*?\b(?:he|she)\b/i.exec(wm[3]), famPart = sp2 ? wm[3].slice(0, sp2.index) : wm[3], ownPart = sp2 ? wm[3].slice(sp2.index) : "";
          couple().forEach(function (k) { people[k].chunks.push(famPart); });
          if (people[ck]) { if (couple().indexOf(ck) < 0) people[ck].chunks.push(famPart); if (ownPart) people[ck].chunks.push(ownPart); mention(ck); cur = ck; }
          return;
        } }
      if (!ms.length) {
        if (!cur) return;
        /* «my great grandfather was born in 1890» is not more about the parent told of last */
        if (/^\W*(?:(?:and|also|but|so|then)\s+)?my\s+(?:great[- ]*)+(?:grand|gran(?:ny|dad|dma)?\b)/i.test(sent)) return;
        /* a sentence that opens with a first name is about the person who bears it */
        var op = NAMED_FIRST.exec(sent);
        if (op && nameWord(op[1]) && !/^(?:he|she|they|we|it)$/i.test(op[1])) {
          var bearers = order.filter(function (k) { return isFirst(op[1], k); });
          if (bearers.length) {
            var bk = whichNamed(bearers, sent, hasTold, hist); if (!bk) return;
            var said2 = sent.slice(sent.indexOf(op[1]) + op[1].length);
            people[bk].chunks.push(said2); spouseOf(bk, said2); mention(bk); return;
          }
          /* a name nobody on the tree bears: their birth or death is not the last person's */
          if (ctx.given && S.givenIn(op[1], ctx.given, ctx.skip).length && !(ctx.map && ctx.map[S.fold(op[1])])) return;
        }
        /* «my wife is Maria», «I have 2 children»: the teller's own household, not more about the parent told of last */
        if (/^\W*(?:(?:and|also|now|then)\s+)?(?:my\s+(?:wife|husband|partner|children|kids|sons?|daughters?)\b|i\s+(?:also\s+|now\s+|then\s+)?(?:have|has|had|am\s+married|got\s+married|married)\b)/i.test(sent)) return;
        if (/^\W*(?:(?:and|also|now|then)\s+)?i\s+(?:was|am)\s+born\b/i.test(sent)) { tellerBorn = true; return; }
        if (THEY.test(sent) && couple()) { couple().forEach(function (k) { people[k].chunks.push(sent); }); return; }
        var hp = /^\W*(?:(?:also|after|before|then|later|in|by|when|until|once|now)\b[^,.]{0,40},?\s+)?(he|she)\b/i.exec(sent), who = hp ? heFor(hp[1]) : null, to = who || cur;
        /* "His father came from a long line of Defranceschi who were from X and originally came from Y": where the LINE came from. The man did not
           move to X or Y, so it is not put on his route (that gave him Crikvenica, then Carnia). */
        if (LINE_OF.test(sent)) { mention(to); return; }
        people[to].chunks.push(sent); spouseOf(to, sent); mention(to); return;
      }
      /* "BY 1955 HIM AND HIS FATHER MIRKO AND MOTHER MILICA WERE LIVING IN SALISBURY, AND BY THE TIME HE WAS 18 HE MOVED TO JOHANNESBURG": the person told
         of so far and the people named after "and" are one party. What they did together is told of each of them, and the clause that starts again with
         "he" is the first of them (the one the page is about) alone, not whoever was named last. */
      var coll = null, gk = [];
      if (cur && ms.length) { var pre0 = sent.slice(0, ms[0].at);
        if (/\b(?:him|me|he|she|her|us|i|them)\s+and\s*$/i.test(pre0)) coll = { head: cur, lead: pre0.replace(/\b(?:him|me|he|she|her|us|i|them)\s+and\s*$/i, "") }; }
      if (coll) gk.push(coll.head);
      if (!coll && cur && ms[0].at > 0) { var pre = sent.slice(0, ms[0].at), cp = THEY.test(pre) ? couple() : null; if (cp) cp.forEach(function (k) { people[k].chunks.push(pre); }); else people[cur].chunks.push(pre); }
      var prevKey = null;
      ms.forEach(function (x, i) {
        /* «My mum was born in 1955», «my dad was from Cork»: the word after "was" is what happened, not a name, so the sentence is still told of that parent */
        if (!x.bare && x.steps && x.poss !== "has" && !x.grp && subject) { var xf = S.fold(x.name); if (xf === "from" || EV_BORN.test(xf) || EV_DIED.test(xf) || EV_MOVE.test(xf) || EV_WED.test(xf)) { x.end -= x.name.length; x.name = ""; x.bare = true; } }
        var unnamed = !!subject && !x.bare && x.steps && /^(?:a|an|the)$/i.test(x.name);   /* "his mother was a singer": a person with no name, and the words after "a" are about her */
        if (x.bare && !x.steps) return;
        if (x.bare && !subject && !(x.poss === "my" && x.steps.length === 1)) return;
        if (!unnamed && !x.bare && (!x.steps || /^(a|the|an|my|his|her|their|not|also|now)$/i.test(x.name) || STOP[S.fold(x.name)] || COMMON[S.fold(x.name)] || OCC[S.fold(x.name)] || MONTHS[S.fold(x.name)] || EV_BORN.test(S.fold(x.name)) || EV_DIED.test(S.fold(x.name)) || EV_WED.test(S.fold(x.name)) || EV_MOVE.test(S.fold(x.name)) || /^(?:murdered|killed|drowned|executed|hanged|shot|lost|ill|sick|dead|buried|married|single|widowed|divorced|alive|old|young|tall|short|poor|rich)$/.test(S.fold(x.name)))) return;   /* "my father was from Cork": from is not his name */
        var base = x.poss === "my" || !subject ? "" : subject, key;
        /* "her father was Andrej" after a man's story: her is the woman last told of, not him */
        if ((x.poss === "her" && sexOf(subject) === "M") || (x.poss === "his" && sexOf(subject) === "F")) { var ow = heFor(x.poss === "his" ? "he" : "she"); if (ow && ow !== subject) base = ow; }
        /* «MY FATHER'S MOTHER WAS BARBARA, AND HIS FATHER WAS LUKA ... MY MOTHER'S FATHER WAS ANTON AND HER MOTHER WAS JULIA»: after a parent's parent, «his» and «her» are
           the nearest one in that line who can be a man or a woman: the one just named, else the parent they were reached through. Only just after it. */
        if ((x.poss === "his" || x.poss === "her") && chain && sentNo - chain.at <= 1) {
          for (var cl = chain.key.length; cl > 0; cl--) if (sexOf(chain.key.slice(0, cl)) === (x.poss === "his" ? "M" : "F")) { base = chain.key.slice(0, cl); break; }
        }
        if (x.poss === "has") { if (!prevKey) return; base = prevKey; }   /* prevKey stays the person the list belongs to: "has a mother X and a father Y" are both HIS */
        key = base + x.steps;
        if (x.poss === "my" && x.steps.length === 1 && (key === "F" || key === "M")) myParents[key] = true;
        if (x.poss === "my" && x.steps.length > 1) mySides[x.steps.charAt(0)] = true;
        if (!subject) { if (x.poss !== "my" || x.steps.length !== 1) return; subject = key; }
        var rest = sent.slice(x.end, i + 1 < ms.length ? ms[i + 1].at : sent.length), nm = unnamed ? "" : x.name;
        if (x.bare) { var nx = /^\s+([\p{L}'’-]{2,})(?=\s|,|$)/u.exec(rest); if (nx && nameWord(nx[1])) { nm = nx[1]; rest = rest.slice(nx[0].length); } }
        var full = nm ? namesAfter(rest, ctx) : null, sx = nm && !full ? surnameAfter(rest) : null;
        if (full) { nm += " " + full.names; rest = rest.slice(full.len); }
        if (sx) { nm += " " + sx.sur; rest = rest.slice(sx.len); }
        if (!x.bare && nm && (x.poss === "his" || x.poss === "her")) {
          var bornOf = function (txt) { var e = readEvents(txt, ctx).born; return e ? e.year : null; }, mine = bornOf(rest);
          while (mine != null && people[key] && people[key].chunks.some(function (c) { var y = bornOf(c); return y != null && y !== mine; })) key += x.steps;
        }
        if (!x.bare && nm && (x.poss === "his" || x.poss === "her") && people[key] && people[key].given && S.fold(people[key].given) !== S.fold(nm.split(" ")[0]) && hist[hist.length - 1] === key) key += x.steps;
        var pk = (subject === "F" && key === "M") || (subject === "M" && key === "F") ? "S" : key;
        var p = person(pk, nm);
        if (pk === "S" && !p.sex) p.sex = /M$/.test(key) ? "F" : /F$/.test(key) ? "M" : null;   /* «my mum» is a woman, so «they» is the two of them */
        if (full && p.name.split(" ")[0] === cased(nm.split(" ")[0])) { p.surname = full.surname; p.name = p.given + (full.middle ? " " + full.middle : "") + " " + full.surname; }
        if (x.poss === "my" && x.steps.length > 1) chain = { key: pk, at: sentNo };
        else if (chain && (x.poss === "his" || x.poss === "her") && pk.indexOf(chain.key.charAt(0)) === 0 && pk.length > 1) chain = { key: pk, at: sentNo };
        else chain = null;
        if (x.poss !== "has") prevKey = pk;
        /* "met his father there who was born in X" / "married my mother Elena in 1975": a person met, not the one the next words are about, unless "who" says so */
        var objOf = x.bare && cur && cur !== pk && /\b(?:married|marry|wed|met|meet|to|with)\s*$/i.test(sent.slice(0, x.at)) && !/^\s*(?:there\s*)?,?\s*(?:who|that)\b/i.test(rest);
        if (objOf) {
          /* «he married my mother Rosa in 1971 in Cape Town and they moved to Perth»: the year and the place are the marriage's, and «they» are the two of them */
          var wed = /\b(married|marry|wed)\s*$/i.exec(sent.slice(0, x.at)), both = wed ? /\band\s+(?:(?:then|later)\s+)?they\b/i.exec(rest) : null;
          var met = /\b(met|meet)\s*$/i.test(sent.slice(0, x.at));
          rest = cutRelative(rest).own; people[cur].chunks.push((wed ? wed[1] + " " : met ? "met " : "") + rest); spouseOf(cur, rest);
          if (both) p.chunks.push(rest.slice(both.index));
          else if (met) p.chunks.push("met " + rest.split(/,|;|\band\b/i)[0]);   /* where and when they met is told of them both */
          mention(pk); return;
        }
        rest = cutRelative(rest).own;   /* "my mother Elena who's grandfather was from X": X is her grandfather's, not hers */
        if (coll) {
          if (gk.indexOf(pk) < 0) gk.push(pk);
          if (i === ms.length - 1) {
            var fam = rest, own = "", sp3 = /,?\s+and\s+(?:by|when|then|later|after|once)\b[^,]*?\b(?:he|she)\b/i.exec(rest);
            if (sp3) { fam = rest.slice(0, sp3.index); own = rest.slice(sp3.index).replace(/^,?\s+and\s+/i, ""); }
            var party = (coll.lead + " " + fam).trim();
            gk.forEach(function (gkey) { if (people[gkey]) people[gkey].chunks.push(party); });
            if (own) people[coll.head].chunks.push(own);
            gk.forEach(function (gkey) { if (gkey !== coll.head) mention(gkey); }); mention(coll.head); cur = coll.head;
          } else mention(pk);
          return;
        }
        if (!LINE_OF.test(rest)) p.chunks.push(rest);   /* "came from a long line of Defranceschi who were from X": the line's places, not his */
        cur = pk; mention(pk); spouseOf(pk, rest);
      });
    });
    /* a grandparent told of before the story had them on the tree; one who fits nobody is still named, with the years, and never given to somebody else */
    waiting.forEach(function (g) {
      if (giveGrand(g)) return;
      var e = readEvents(g.fact, ctx); if (!e.born && !e.died) return;
      /* named, and neither of the two on the tree: a box at the grandparents' height, side not said */
      if (g.name && !order.some(function (k) { return people[k].given && S.fold(people[k].given) === S.fold(g.name); })) { loose.push({ depth: 2, sex: g.sex, name: g.name, fact: g.fact }); return; }
      also.push({ poss: "my", kin: g.sex === "M" ? "grandmother" : "grandfather", name: g.name ? cased(g.name) : "", born: e.born ? e.born.year : null, died: e.died ? e.died.year : null });
    });
    if (!subject || order.length < 2) return null;
    /* «MY FATHER IS ... HE MARRIED MY MOTHER ... I WAS BORN IN 1975. MY FATHER'S MOTHER WAS ... MY MOTHER'S FATHER WAS ...»: the teller's own tree, with the teller at the foot
       of it, not the father's life with the others beside him. It is that when both parents are the teller's («my») and the teller either tells their own birth or names
       a grandparent on each side. */
    if ((subject === "F" || subject === "M") && myParents.F && myParents.M && (tellerBorn || /(?:^|[.!?\n]\s*|,\s*|\band\s+)i\s+(?:was|am)\s+born\b/i.test(t) || (mySides.F && mySides.M) || /\b(?:i\s+(?:have|got)|i['\u2019]ve\s+got)\s+(?:a|an|one|two|three|four|\d+)\s+(?:(?:older|younger|elder|little|big|twin)\s+)?(?:brothers?|sisters?)\b|\bmy\s+(?:(?:older|younger|elder|little|big|twin)\s+)?(?:brother|sister)\b/i.test(t))) return null;
    /* "My mother Ana was born in Split. My father died in 1999 in Brisbane.": the teller's OWN two parents, each told with "my", and nobody's parents
       above them. The story is the teller's family, told from the middle, not the mother's with her husband beside her: the first parent told is
       not "the subject" just because they came first, and adding a sentence about the other one must not change who the page is about.
       (Only for a short telling, one or two sentences about each parent: a life told at length, "My father ... went to Cracow ... married ... moved to Danzig", is the parent's own story. When BOTH are named, "My father Marco ... My mother Lucia ...", the first named is the person the page follows: that is the reading the tests fix.) */
    if ((subject === "F" || subject === "M") && myParents.F && myParents.M && people[subject].chunks.length <= 2 && !(people[subject].name && (people.S || people[subject === "F" ? "M" : "F"] || {}).name) && !order.some(function (k) { return k.length > 1 && k !== "S"; })) return null;
    /* «my father was Mirko ... my wife is Maria and I have 2 children»: a short word about the parents inside the teller's own household is the family told from the middle */
    if ((subject === "F" || subject === "M") && ownHousehold(t) && ["F", "M", "S"].every(function (k) { return !people[k] || people[k].chunks.length <= 2; }) && !order.some(function (k) { return k.length > 2; })) return null;
    /* each stretch is read on its own: the place finder names a word once per text, and a town may be told twice ("then Johannesburg ... married in Johannesburg") */
    order.forEach(function (k) {
      var all = { origin: null, born: null, died: null, married: null, met: null, moves: [] };
      people[k].chunks.forEach(function (c) {
        var e = readEvents(c, ctx, { met: true, who: people[k].given });
        all.origin = all.origin || e.origin; all.born = fillEvent(all.born, e.born); all.died = fillEvent(all.died, e.died); all.married = fillEvent(all.married, e.married); all.moves = all.moves.concat(e.moves);
        if (e.met && e.met.place && !all.met) all.met = e.met;
        if (e.nat && !all.nat) all.nat = e.nat;
      });
      people[k].ev = all; people[k].occ = occIn(people[k].chunks.join(" "));
    });
    /* nobody but the subject has anything told of them: the one-person reading (ages, "father from Senj") says it better */
    var told = function (e) { return !!(e.born || e.origin || e.died || e.married || e.nat || (e.moves && e.moves.length)); };
    if (!order.some(function (k) { return k !== subject && told(people[k].ev); })) return null;
    /* the subject's own married clause names the spouse when no sentence did ("he married my mother Elena") */
    var sp = people[subject].ev.married;
    if (sp && sp.spouse && !people.S) { var s2 = person("S", sp.spouse); s2.ev = readEvents("", ctx); s2.ev.married = { year: sp.year, place: sp.place, spouse: "" }; }
    else if (sp && people.S && !people.S.ev.married) people.S.ev.married = { year: sp.year, place: sp.place, spouse: "" };
    return { people: people, order: order, subject: subject, kids: readKids(t, ctx), also: also, loose: loose.map(function (g) { return Object.assign({ ev: readEvents(g.fact, ctx) }, g); }) };
  }

  /* ---- THE TELLER'S OWN FAMILY ---------------------------------------------------------------------------------------------
     "I have two children, Tomas and Danica, both born in Brisbane. My mum is from Argentina and my dad from Senj, Croatia. They were
     married in Johannesburg." is a family told from the middle: the teller, the children, and two parents who need no name to be on the
     tree. Keys: ME is the teller, F and M the parents, S a partner, C1, C2 ... the children. Only what was said is read. */
  var CHILD_LIST = /\b(?:i|we)\s+(?:then\s+|later\s+|now\s+)?(?:have|has|had)\s+(?:(?:two|three|four|five|six|\d)\s+)?(?:children|kids|sons|daughters|boys|girls)\b\s*[,:]?\s*(?:named|called)?\s*([^.;]*)/i;
  var CHILD_LIST2 = /\bmy\s+(?:children|kids|sons|daughters)\s+(?:are|were)\s+(?:named\s+|called\s+)?([^.;]*)/i;
  var NOT_NAME = /^(one|both|all|born|from|in|who|they|are|were|is|was|aged|each|and|also|then|now|the|a|an|of|to|my|his|her|their|our)$/i;
  /* THE TELLER'S OWN CHILDREN, read from a family told through the teller's father: "i then has 2 children, tomas and danica." Names only; the teller is not
     otherwise on the tree, so they are drawn under "You". */
  function readKids(t, ctx) {
    var kids = [];
    String(t || "").split(/[.!?]+(?:\s+|$)|\n+/).forEach(function (sent) {
      var cm = CHILD_LIST.exec(sent) || CHILD_LIST2.exec(sent); if (!cm) return;
      cm[1].replace(/,\s*(?:both|all|who|and they|they|each)\b.*$/i, "").split(/\s*,\s*|\s+and\s+|\s*&\s*/i).forEach(function (piece) {
        var w = piece.trim().split(/\s+/)[0], f = S.fold(w || "");
        if (w && /^[\p{L}'’-]{2,}$/u.test(w) && !NOT_NAME.test(w) && !STOP[f] && !COMMON[f] && !CONNECT.test(w) && !EV_BORN.test(f) && !EV_MOVE.test(f) && !EV_DIED.test(f) && !EV_WED.test(f) && kids.length < 8 && kids.indexOf(cased(w)) < 0) kids.push(cased(w));
      });
    });
    return kids;
  }
  function readMe(t, ctx, laws) {
    var P = Object.create(null), order = [], nKids = 0, nGrand = 0, partner = "";
    function person(key, name) {
      var p = P[key];
      if (!p) { p = P[key] = { key: key, name: "", given: "", surname: "", ev: { origin: null, born: null, died: null, married: null, moves: [] } }; order.push(key); }
      if (name && !p.name) { var np = String(name).split(/\s+/); p.given = cased(np[0]); if (np.length > 1) p.surname = surnameCase(np.slice(1).join(" ")); p.name = p.given + (p.surname ? " " + p.surname : ""); }
      return p;
    }
    function okName(w) { var f = S.fold(w); return w && /^[\p{L}'’-]{2,}$/u.test(w) && !NOT_NAME.test(w) && !STOP[f] && !COMMON[f] && !CONNECT.test(w) && !EV_BORN.test(f) && !EV_MOVE.test(f) && !EV_DIED.test(f) && !EV_WED.test(f) && !/^(?:killed|drowned|executed|hanged|shot|lost|ill|sick|buried|single|widowed|divorced|alive|old|young|tall|short|poor|rich)$/.test(f); }
    function merge(p, e) { var o = p.ev; o.origin = o.origin || e.origin; o.born = fillEvent(o.born, e.born); o.died = fillEvent(o.died, e.died); o.married = fillEvent(o.married, e.married); o.moves = o.moves.concat(e.moves); if (e.nat && !o.nat) o.nat = e.nat; }
    var sents = String(t || "").split(/[.!?]+(?:\s+|$)|\n+/), parentsWed = null, hist = [], said = null, sentNo = 0;
    /* WHO "HE" IS. "My mother told me he was born in Naples ... He sent money home to his mother Concetta. After the war he moved to Brooklyn." The
       mother is the teller of it, not the man; a pronoun goes to the last person mentioned whose sex it can be (a mother is never "he"). */
    function sexOf(k) { var q = P[k]; return !q ? null : k === "F" ? "M" : k === "M" ? "F" : q.sex || null; }
    function heFor(pro) { var want = /^he$/i.test(pro) ? "M" : "F"; for (var i = hist.length - 1; i >= 0; i--) { var sx = sexOf(hist[i]); if (hist[i] !== "ME" && (!sx || sx === want)) return hist[i]; } return null; }
    function mention(k) { var i = hist.indexOf(k); if (i > -1) hist.splice(i, 1); hist.push(k); }
    var TELLS = /^\s+(?:always\s+|often\s+|once\s+)?(?:told|tells|said|says|remember\w*|mentioned|wrote|reckon\w*)\b(?:\s+(?:me|us))?(?:\s+that)?/i;
    function isFirst(w, k) { return !!P[k].given && S.fold(P[k].given) === S.fold(w); }
    sents.forEach(function (sent) {
      if (!sent.trim()) return;
      sentNo++;
      var cm = CHILD_LIST.exec(sent) || CHILD_LIST2.exec(sent), kids = [];
      if (cm) {
        cm[1].replace(/,\s*(?:both|all|who|and they|they|each)\b.*$/i, "").split(/\s*,\s*|\s+and\s+|\s*&\s*/i).forEach(function (piece) {
          var w = piece.trim().split(/\s+/)[0]; if (okName(w) && kids.length < 8) kids.push(person("C" + (++nKids), w));
        });
        if (kids.length) {
          var lastAt = sent.toLowerCase().lastIndexOf(kids[kids.length - 1].name.toLowerCase()), tail = sent.slice(lastAt + kids[kids.length - 1].name.length);
          var ke = readEvents(tail, ctx); kids.forEach(function (k) { merge(k, ke); });
        }
      }
      /* "my son Tomas", "my daughter Danica" */
      var sre = /\bmy\s+(?:son|daughter|child)\s+(?:is\s+|named\s+|called\s+)?([\p{L}'’-]+)([^.;]*)/giu, sm;
      while ((sm = sre.exec(sent))) if (okName(sm[1])) { var k1 = person("C" + (++nKids), sm[1]); merge(k1, readEvents(sm[2], ctx)); kids.push(k1); }
      /* "Tomas was born in Brisbane in 2010" about a child already named */
      if (!cm) order.filter(function (k) { return /^C/.test(k); }).forEach(function (k) {
        var nm = P[k].name, at = nm ? S.fold(sent).split(" ").indexOf(S.fold(nm)) : -1;
        if (at > -1) { var after = sent.split(/\s+/).slice(at + 1).join(" "); merge(P[k], readEvents(after, ctx)); }
      });
      /* the parents, named or not */
      var re = /\bmy\s+(mother|mum|mom|father|dad)\b/gi, ms = [], m;
      while ((m = re.exec(sent))) { if (/^['\u2019]?s\s+(?:father|dad|mother|mum|mom)\b/i.test(sent.slice(m.index + m[0].length))) continue; ms.push({ at: m.index, end: m.index + m[0].length, key: KIN_STEP[m[1].toLowerCase()] }); }   /* "my father's father" is a grandparent, read below */
      /* «He married Maria in 1946 and they had ... my mother Anna»: the words before the parent are still about «he» */
      var lead = ms.length && /^\W*(?:(?:and|then|later)\s+)?(he|she)\b/i.exec(sent.slice(0, ms[0].at));
      if (lead) { var lw = heFor(lead[1]); if (lw && P[lw]) merge(P[lw], readEvents(sent.slice(0, ms[0].at), ctx)); }
      ms.forEach(function (x, i) {
        var rest = sent.slice(x.end, i + 1 < ms.length ? ms[i + 1].at : sent.length), nm = /^\s+(?:name\s+)?(?:is|was|named|called)\s+(?:(?:named|called)\s+)?([\p{L}'’-]+)/iu.exec(rest), p = person(x.key, "");
        var tm = TELLS.exec(rest);
        if (tm) {
          /* what a parent TELLS is about someone else: the person named in the same breath ("told me he"), else the last one mentioned */
          var said = rest.slice(tm[0].length), pr = /^\s*(he|she)\b/i.exec(said), tgt = pr ? heFor(pr[1]) : null;
          if (tgt) { merge(P[tgt], readEvents(said, ctx)); P[tgt].occ = P[tgt].occ || occIn(said); mention(tgt); }
          mention(x.key); return;
        }
        if (nm && okName(nm[1])) {
          var full = nm[1];   /* "my father was named Mirko Kovač": the surname that follows */
          rest = rest.slice(nm[0].length);
          var sn2 = surnameAfter(rest); if (sn2) { full += " " + sn2.sur; rest = rest.slice(sn2.len); }
          person(x.key, full);
        }
        else if (nm) rest = rest.slice(nm[0].length - nm[1].length);
        else {
          /* "my mother Elena who's grandfather...", "my mother elena": the name follows with no "is/was", capitalised or typed in lower case but a given name the Atlas knows */
          var bn = /^\s+([\p{L}'\u2019-]{2,})(?=\s|,|$)/u.exec(rest);
          if (bn && okName(bn[1]) && !KINW.test(bn[1]) && !REL.test(bn[1]) && (/^\p{Lu}/u.test(bn[1]) || (ctx.given && S.givenIn(bn[1], ctx.given, ctx.skip).length))) {
            var bfull = bn[1].charAt(0).toUpperCase() + bn[1].slice(1); rest = rest.slice(bn[0].length);
            var bsur = surnameAfter(rest); if (bsur) { bfull += " " + bsur.sur; rest = rest.slice(bsur.len); }
            person(x.key, bfull);
          }
        }
        /* «He met my mother Cheryl in 1977 and i was born in 1979»: from «and i ...» the words are the teller's own, not the mother's (she was not born in 1979) */
        var mine = /(?:,\s*|\s+)(?:(?:and|but|then|while|when)\s+)*\b(?:i|we)\s+(?:was|am|were|had|have|moved|went|came|left|met|married|got|lived|live|now|then|later|grew|settled|emigrated|migrated|relocated|returned)\b/i.exec(rest);
        if (mine) { var wasMet = /\bmet\b/i.test(sent.slice(0, x.at)) && /\b(\d{4})\b/.exec(rest.slice(0, mine.index)); if (wasMet && (x.key === "F" || x.key === "M")) { var tellMet = person(x.key, ""); tellMet.metYear = Number(wasMet[1]); } rest = rest.slice(0, mine.index); }
        rest = cutRelative(rest).own;   /* "my mother Elena who's grandfather was from X": that is HER grandfather, your great-grandfather, who the tree does not draw yet, so X is not put on her */
        /* «he married my mother Rosa in 1971 in Cape Town and they moved to Perth»: said of the other parent, so the wedding and what «they» did are both parents' */
        var wed = /\b(married|marry|wed)\s*$/i.exec(sent.slice(0, x.at)), other = x.key === "F" ? "M" : "F", by = wed && (lead ? heFor(lead[1]) === other : i > 0 && ms[i - 1].key === other);
        if (by) {
          var we = readEvents(wed[1] + " " + rest.split(/\band\s+(?:(?:then|later)\s+)?they\b/i)[0], ctx), th = /\band\s+(?:(?:then|later)\s+)?they\b/i.exec(rest);
          parentsWed = we.married || parentsWed; mention(x.key);
          if (th) { var te = rest.slice(th.index); merge(person(other, ""), readEvents(te, ctx)); merge(p, readEvents(te, ctx)); }
          return;
        }
        merge(p, readEvents(rest, ctx)); p.occ = p.occ || occIn(rest); mention(x.key);
      });
      /* THE PARENTS' PARENTS: "my father's father was Mirko and his mother was Milica", "her father was Andrej and mother Clara". The owner is the parent
         named ("my father's ..."), or the parent a "his" / "her" can be: the one just told of when it is the right sex, else the last mentioned. They are
         told by name here, so the tree can draw them even when no place is said of them yet. */
      { var DEEPLY = /\b[Mm]y\s+((?:(?:father|dad|mother|mum|mom)['\u2019]s?\s+){2,})(father|dad|mother|mum|mom)\s+(?:(?:was|is|named|called)\s+)?([\p{L}'\u2019-]+)/u.exec(sent);
        if (DEEPLY && okName(DEEPLY[3])) {
          var dkey = stepsOf(DEEPLY[1].trim()) + KIN_STEP[DEEPLY[2].toLowerCase()], drest = sent.slice(DEEPLY.index + DEEPLY[0].length), dsur = surnameAfter(drest);
          if (dsur) drest = drest.slice(dsur.len);
          var dper = person(dkey, DEEPLY[3] + (dsur ? " " + dsur.sur : "")); merge(dper, readEvents(drest, ctx)); dper.occ = dper.occ || occIn(drest); mention(dkey);
        } }
      { var GR = /\b(?:[Mm]y\s+(father|dad|mother|mum|mom)['\u2019]?s?|([Hh]is|[Hh]er))\s+(father|dad|mother|mum|mom)(?:\s+(?:name\s+)?(?:was|is|named|called)\s+(?:(?:also|too)\s+)?(?:(?:named|called)\s+)?|\s+(?=\p{Lu}))([\p{L}'\u2019-]+)/gu, gm2, gl = [];
        while ((gm2 = GR.exec(sent))) gl.push({ at: gm2.index, end: gm2.index + gm2[0].length, own: gm2[1] ? KIN_STEP[gm2[1].toLowerCase()] : "", pro: (gm2[2] || "").toLowerCase(), step: KIN_STEP[gm2[3].toLowerCase()], name: gm2[4] });
        /* «My mother's father was Anton. Her mother was ...»: whose was just named still holds for the sentence straight after */
        var lastOwn = said && said.at === sentNo - 1 && gl.length && !gl[0].own && !ms.length ? said.own : null;
        gl.forEach(function (g, i) {
          var own = g.own;
          if (!own) { if (!(P.F && P.M) && !lastOwn) return;   /* a bare "his mother" in a story about one parent is that parent's own, read as the one-person story; it is the PARENTS' parent only when both of the teller's parents are told, or the sentence has just named whose («my father's mother was ..., and his father ...») */
            var want = g.pro === "his" ? "M" : "F"; own = lastOwn && lastOwn === (want === "M" ? "F" : "M") ? lastOwn : !(P.F && P.M) ? null : (function () { for (var q = hist.length - 1; q >= 0; q--) if ((hist[q] === "F" || hist[q] === "M") && sexOf(hist[q]) === want) return hist[q]; return null; })(); }
          if (!own || !okName(g.name)) return;
          var gnext = i + 1 < gl.length ? gl[i + 1].at : sent.length, grest = sent.slice(g.end, gnext), gfull = namesAfter(grest.replace(/\s+and\s*$/i, ""), ctx), gsur = gfull ? null : surnameAfter(grest);
          if (gfull) grest = grest.slice(gfull.len);
          if (gsur) grest = grest.slice(gsur.len);
          lastOwn = own; if (g.own) said = { own: own, at: sentNo }; var gkey = own + g.step, gper = person(gkey, g.name + (gfull ? " " + gfull.names : gsur ? " " + gsur.sur : ""));
          if (gfull && gper.given === cased(g.name)) { gper.surname = gfull.surname; gper.name = gper.given + " " + gfull.middle + " " + gfull.surname; }
          /* "... was Andrej and mother Clara": the other parent of the same person, with no "his" or "her" of its own */
          var oth = /^\s*,?\s*(?:and|&)\s+(?:(?:his|her)\s+)?(mother|mum|mom|father|dad)\s+(?:was\s+|is\s+|named\s+|called\s+)?([\p{L}'\u2019-]+)/iu.exec(grest);
          if (oth && KIN_STEP[oth[1].toLowerCase()] !== g.step && okName(oth[2])) { grest = grest.slice(oth[0].length); var osur = surnameAfter(grest); if (osur) grest = grest.slice(osur.len); person(own + KIN_STEP[oth[1].toLowerCase()], oth[2] + (osur ? " " + osur.sur : "")); }
          merge(gper, readEvents(cutRelative(grest).own, ctx)); gper.occ = gper.occ || occIn(grest); mention(gkey);
        }); }
      /* "my mother Elena who had an Argentinian grandfather", "whose grandfather was from Argentina": a line the tree does not draw yet, kept as a note on her
         and as a place on the map, so it is not lost. Which of her grandparents is not said, so none is guessed. */
      { var HR = /\b(?:my\s+(mother|mum|mom|father|dad)\b[^.;]*?)?(?:had|has|have|with)\s+(?:an?|their)\s+(\p{L}+)\s+(grand(?:father|mother|parent)|great[- ]grand(?:father|mother|parent))\b/iu, hr = HR.exec(sent), dem = hr && DEMONYM[S.fold(hr[2])];
        var WH = /\bmy\s+(mother|mum|mom|father|dad)\b[^.;]*?\bwho(?:['\u2019]?s|se)\s+(grand(?:father|mother|parent))\s+(?:was|is)\s+([^.;]*)/iu, wh = WH.exec(sent);
        var hKey = hr && hr[1] ? KIN_STEP[hr[1].toLowerCase()] : wh ? KIN_STEP[wh[1].toLowerCase()] : null, hWho = hr ? hr[3].toLowerCase() : wh ? wh[2].toLowerCase() : "";
        if (hKey && P[hKey]) {
          var hev = dem ? readEvents("from " + dem, ctx) : wh ? readEvents(wh[3].replace(/^(?:from\s+)?/i, "from "), ctx) : null, hpl = hev && (hev.origin || (hev.moves && hev.moves[0] && hev.moves[0].place));
          if (hpl) (P[hKey].heritage = P[hKey].heritage || []).push({ who: hWho, place: hpl });
        } }
      /* "my grandfather lived in Crikvenica in 1990" (which side is not said, so none is guessed) */
      var gre = /\bmy\s+(gran\w*\s*(?:f[ae]\w*|dad|pa|pop\w*)|gran\w*\s*(?:mo\w*|ma|mum|nan\w*)|grand\w*)\b((?:(?!\bmy\s+gran)[^.;])*)/gi, gm;   /* each stops where the next «my grand...» begins: «My grandfather moved to London, met my grandmother Hedviga» is two people */
      while ((gm = gre.exec(sent))) {
        var gmale = /^gran\w*\s*(?:f[ae]|dad|pa|pop)/i.test(gm[1]), grest = gm[2], gnm = /^\s+(?:is|was|named|called)\s+([\p{L}'’-]+)/iu.exec(grest);
        /* "my grandfather was born in Cork. My grandfather died in Boston." is one grandfather unless a different name is given to the second */
        var gb = gnm ? null : /^(?:\s*,)?\s+([\p{L}'\u2019-]{2,})((?:\s+(?!(?:Was|Is|Born|Died|In)\b)\p{Lu}[\p{L}'\u2019-]+)?)(?:\s*,\s*n[\u00e9e]e\s+\p{Lu}[\p{L}'\u2019-]+\s*,?)?(?=\s*,?\s+(?:was|is|born|died|came|moved|lived)\b|\s+in\s+\d{4}\b|\s+and\s+(?:they|he|she)\b|\s*(?:[,;]|$))/iu.exec(grest);
        if (gb && !(okName(gb[1]) && (/^\p{Lu}/u.test(gb[1]) || (ctx.given && S.givenIn(gb[1], ctx.given, ctx.skip).length)))) gb = null;
        var gfirst = gnm && okName(gnm[1]) ? gnm[1] : gb ? gb[1] : "";
        var gsame = order.map(function (k) { return P[k]; }).filter(function (q) { return /^G/.test(q.key) && q.sex === (gmale ? "M" : "F") && (!gfirst || !q.given || S.fold(q.given) === S.fold(gfirst)); })[0];
        var gp = gsame || person("G" + (++nGrand), "");
        gp.sex = gmale ? "M" : "F";
        /* «my grandfather pavo was born in 1924»: the name with no «was called» before it */
        if (gb) { person(gp.key, gb[1] + (gb[2] || "")); grest = grest.slice(gb[0].length); }
        if (gnm && okName(gnm[1])) { grest = grest.slice(gnm[0].length); var gsa = surnameAfter(grest); if (gsa) grest = grest.slice(gsa.len); person(gp.key, gnm[1] + (gsa ? " " + gsa.sur : "")); } else if (gnm) grest = grest.slice(gnm[0].length - gnm[1].length);
        merge(gp, readEvents(grest, ctx)); gp.occ = gp.occ || occIn(grest); mention(gp.key);
      }
      /* «They left for Australia in 1952»: the one just told of (or both parents), who went together */
      if (!ms.length && !cm && /^\W*(?:(?:and|then|later)\s+)?they\b(?!\s+(?:were\s+|got\s+)?(?:married|wed))/i.test(sent)) {
        var gs = hist.filter(function (k) { return /^G/.test(k); }), couple = gs.length > 1 && P[gs[gs.length - 1]].sex && P[gs[gs.length - 2]].sex && P[gs[gs.length - 1]].sex !== P[gs[gs.length - 2]].sex;   /* «He married my grandmother. They left for Australia»: the two of them went, not only the one told of last */
        var they = P.F && P.M && hist.indexOf("F") > -1 && hist.indexOf("M") > -1 ? ["F", "M"] : couple ? gs.slice(-2) : gs.slice(-1);
        they.forEach(function (k) { if (P[k]) merge(P[k], readEvents(sent, ctx)); });
      }
      var great = greatSaid(sent, okName);
      if (great && (great.name || great.fact.trim())) {
        var had = order.filter(function (k) { return P[k].depth === great.depth && P[k].sex === (great.sex === "F" ? "M" : "F") && (!great.name || !P[k].given || isFirst(great.name.split(" ")[0], k)); })[0];
        var gg = had ? P[had] : person("G" + (++nGrand), ""); gg.depth = great.depth; gg.sex = great.sex === "F" ? "M" : "F"; person(gg.key, great.name);
        merge(gg, readEvents(great.fact, ctx)); gg.occ = gg.occ || occIn(great.fact); mention(gg.key);
        return;
      }
      /* «Pavo's father was Anton»: the father of the man named, one step above him */
      var of = /(?:^|[,;]\s*|\band\s+)(\p{Lu}[\p{L}'\u2019-]+?)(?:'s|\u2019s)\s+(father|dad|mother|mum|mom)\s+(?:(?:was|is|named|called)\s+)?(\p{Lu}[\p{L}'\u2019-]+)(?:\s+(\p{Lu}[\p{L}'\u2019-]+))?/u.exec(sent);
      if (of && !ms.length) {
        var whose = order.filter(function (k) { return /^[FM]+$/.test(k) && isFirst(of[1], k); }).sort(function (a, b) { return b.length - a.length; })[0];
        if (whose && okName(of[3])) {
          var up = whose + KIN_STEP[of[2].toLowerCase()], upP = person(up, of[3] + (of[4] && okName(of[4]) ? " " + of[4] : ""));
          merge(upP, readEvents(sent.slice(of.index + of[0].length), ctx)); mention(up); return;
        }
      }
      /* «Pavo was born in 1924»: the person who bears the name (a child named so is read above) */
      if (!ms.length && !cm) {
        var op = NAMED_FIRST.exec(sent), bearers = op ? order.filter(function (k) { return !/^C/.test(k) && isFirst(op[1], k); }) : [];
        var bk = bearers.length ? whichNamed(bearers, sent, function (k, what) { return !!P[k].ev[what]; }, hist) : null;
        if (bk) { merge(P[bk], readEvents(sent.slice(sent.indexOf(op[1]) + op[1].length), ctx)); mention(bk); }
      }
      /* a sentence that is only about "he" or "she" goes to the person it can be */
      if (!ms.length && !cm) {
        var hp = /^\W*(?:(?:after|before|then|later|in|by|when|until|once)\b[^,.]{0,40},?\s+)?(he|she)\b/i.exec(sent), who = hp ? heFor(hp[1]) : null;
        if (who) { merge(P[who], readEvents(sent, ctx)); P[who].occ = P[who].occ || occIn(sent); }
      }
      if (/\b(?:they|my\s+parents|my\s+(?:mum|mom|mother)\s+and\s+(?:dad|father))\b[^.]*\b(?:married|wed|wedded)\b/i.test(sent) && !/\b(?:i|we)\s+(?:got\s+)?married\b/i.test(sent)) parentsWed = readEvents(sent, ctx).married || null;
      var pm = /\bmy\s+(wife|husband|partner)(?:\s+(?:(?:is|was|named|called)\s+)?|\s*,\s*)([\p{L}'\u2019-]+)/iu.exec(sent);
      if (pm && okName(pm[2])) { var wsur = surnameAfter(sent.slice(pm.index + pm[0].length)); partner = partner || pm[1].toLowerCase(); person("S", pm[2] + (wsur ? " " + wsur.sur : "")); }
      var bm = /\b(?:i|I)\s+(?:was|am)\s+born\b(.*)$/i.exec(sent);
      if (bm) merge(person("ME", ""), readEvents("born " + bm[1], ctx));
      /* THE TELLER'S OWN MOVES: «We moved, when i was 2, to Johannesburg and in 2006 i moved to Brisbane, where i met my wife». Each «i/we moved ...» clause is the teller's, up to the next first-person clause or «, where». */
      { var TMV = /(?:\b(?:in|by|after|around|during)\s+\d{4}\s*,?\s*)?\b(?:i|we)\s+(?:then\s+|later\s+|all\s+|both\s+|finally\s+)?(?:moved|went|emigrated|migrated|relocated|came|travell?ed|left|returned|settled|flew|sailed)\b/gi, tm2, tcl = [];
        while ((tm2 = TMV.exec(sent))) tcl.push(tm2.index);
        tcl.forEach(function (at, i) {
          var end = i + 1 < tcl.length ? tcl[i + 1] : sent.length, clause = sent.slice(at, end).replace(/\s*,?\s*\band\s*$/i, "").replace(/,\s*where\b.*$/i, "");
          var ce = readEvents(clause, ctx); if (ce.moves && ce.moves.length) { var me0 = person("ME", ""); ce.moves.forEach(function (mv) { me0.ev.moves.push(mv); }); }
        }); }
    });
    /* «my grandfather Pavo was born in 1924», where Pavo is also named as «my dad's father»: one man, one box */
    order.filter(function (k) { return /^G/.test(k); }).forEach(function (k) {
      var g = P[k]; if (!g.given) return;
      var hit = order.filter(function (q) { return /^[FM][FM]$/.test(q) && q.charAt(1) === (g.sex === "M" ? "F" : "M") && isFirst(g.given, q); });
      if (hit.length !== 1) return;
      merge(P[hit[0]], g.ev); P[hit[0]].occ = P[hit[0]].occ || g.occ; delete P[k]; order.splice(order.indexOf(k), 1);
    });
    if (parentsWed) ["F", "M"].forEach(function (k) { var p = person(k, ""), had = p.ev.married; if (!had || (had.year == null && !had.place)) p.ev.married = { year: parentsWed.year, place: parentsWed.place, spouse: "" }; });
    (laws || []).forEach(function (l) {
      var q = person(l.key, l.name ? l.name + (l.surname ? " " + l.surname : "") : ""); q.whose = l.whose; merge(q, readEvents(l.rest, ctx)); q.occ = q.occ || occIn(l.rest);
    });
    if (P.ME && P.ME.ev.moves.length) { var mb = P.ME.ev.born && P.ME.ev.born.year; P.ME.ev.moves.forEach(function (mv) { if (mv.year == null && mv.age != null && mb != null) mv.year = mb + mv.age; }); }
    var kinCount = order.filter(function (k) { return k !== "ME" && k !== "S"; }).length;
    if (kinCount < 2 && !(kinCount === 1 && order.length > 2)) return null;
    person("ME", "");
    return { people: P, order: order, subject: "ME", partner: partner };
  }

  /* ---- A MAN (OR WOMAN) SOMEONE IS LOOKING FOR ---------------------------------------------------------------------------------
     "Can you help me find this man. Father, Andreas Slavic, b 1874 in Gornji Rukavac; mother Teresia Laginja, b 1877 in Gornji Rukavac."
     The person asked about has no name; the parents are given as labelled lines. They are the parents OF HIM, not of the teller, and the
     teller is not on the tree unless the story says they are related. Only read when no "my father"-style sentence is there to say otherwise. */
  function readSought(t, ctx) {
    if (/\b(?:my|our)\s+(?:(?:great|step)[- ]?)*(?:grand)?(?:father|mother|dad|mum|mom|parents?)\b/i.test(t)) return null;
    /* «my gran Anna was born in Senj. Her mother was Mara»: the story is about the gran, so the parents are hers (the one-person reading), not those of a person to be found */
    if (!/\bthis\s+(?:man|woman|person|gentleman|lady|guy|fellow)\b|\bfind\s+(?:him|her)\b/i.test(t) && /\b(?:[Mm]y|[Oo]ur)\s+(?:(?:[Gg]reat|[Ss]tep)[- ]?)*(?:[Gg]ran(?:ny|dma|dpa|dad|ddad)?|[Nn]ana?|[Nn]onn[ao]|[Uu]ncle|[Aa]unt(?:ie|y)?|[Aa]ncestor)\s+(?:\p{Lu}|(?:was|is|came|had|born)\b)/u.test(t)) return null;
    var P = Object.create(null), order = [], own = [];
    String(t || "").split(/;|\n|,\s+(?=[Ff]ather\b|[Mm]other\b)|[.!?]+(?:\s+(?=\p{Lu})|$)/u).forEach(function (cl) {
      var m = /^\s*(?:and\s+)?(?:(?:his|her)\s+)?(father|dad|mother|mum|mom)\b\s*(?:[,:\u2013-]|\s+(?:is|was|named|called)\b|(?=\s))\s*(.*)$/i.exec(cl);
      if (!m) { own.push(cl); return; }
      var key = KIN_STEP[m[1].toLowerCase()], nm = /^(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){0,2})/u.exec(m[2]);
      if (!nm || P[key]) return;
      var words = nm[1].split(/\s+/).filter(function (w) { return !STOP[S.fold(w)] && !CONNECT.test(w); });
      if (!words.length) return;
      var rest = m[2].slice(nm[1].length).replace(/\bb\.?(?=\s*\d{4})/gi, "born").replace(/\bd\.?(?=\s*\d{4})/gi, "died");
      var ev = readEvents(rest, ctx);
      /* a place the Atlas does not hold is still the place they wrote: keep the words so the card can say it, and say it is not placed */
      if (ev.born && !ev.born.place) { var tx = /\b(?:in|at)\s+(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){0,2})/u.exec(rest); if (tx) ev.born.text = tx[1]; }
      P[key] = { key: key, name: cased(words.join(" ")), given: cased(words[0]), surname: words.length > 1 ? cased(words.slice(1).join(" ")) : "", ev: ev };
      order.push(key);
    });
    if (!order.length) return null;
    var sex = /\bthis\s+(?:man|gentleman|guy|fellow)\b|\bfind\s+him\b/i.test(t) ? "man" : /\bthis\s+(?:woman|lady)\b|\bfind\s+her\b/i.test(t) ? "woman" : "";
    /* the man's own life: what the rest of the story says of him, read like any one person's stretch of a family story */
    /* each sentence is read on its own (the place finder names a phrase once per text, and a town is told in several pictures) */
    var ownText = own.join(". "), life = { origin: null, born: null, died: null, married: null, moves: [] };
    own.forEach(function (cl) {
      var e = readEvents(cl.replace(/\bb\.?(?=\s*\d{4})/gi, "born").replace(/\bd\.?(?=\s*\d{4})/gi, "died"), ctx);
      life.origin = life.origin || e.origin; life.born = life.born || e.born; life.died = life.died || e.died; life.married = life.married || e.married; life.moves = life.moves.concat(e.moves);
    });
    var seenAt = Object.create(null), mv = [];
    life.moves.forEach(function (x) { var k = x.place.row.i, e = seenAt[k]; if (e) { if (e.year == null && x.year != null) e.year = x.year; return; } seenAt[k] = x; mv.push(x); });
    var prev = 0, keyed = mv.map(function (x, i) { if (x.year != null) prev = x.year; return { x: x, k: prev, i: i }; });
    life.moves = keyed.sort(function (a, b) { return a.k - b.k || a.i - b.i; }).map(function (z) { return z.x; });
    var pk = Object.keys(P).map(function (k) { return S.fold(P[k].surname); }).filter(Boolean), nm = null;
    var cands = [], nre = /(?:\bnames?\b[^.;:]{0,40}?\b(?:is|was|are|:)\s*|\bfind\s+|\bthis\s+(?:man|woman|person)\s+(?:is|was)\s+|^|[.;]\s+)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){1,2})(?=\s+(?:was|is|born|b\.?\b|aged|\(|,|:)|[.;,]|$)/gmu, nmm;
    while ((nmm = nre.exec(ownText))) { var ws = nmm[1].split(/\s+/).filter(function (w) { return !STOP[S.fold(w)] && !CONNECT.test(w) && !COMMON[S.fold(w)]; }); if (ws.length >= 2 && !(ctx.map && ctx.map[S.fold(ws.join(" "))])) cands.push(ws); }
    function near(a, b) { a = a.slice(0, 5); b = b.slice(0, 5); var d = 0; for (var i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d++; return d <= 1; }
    cands.forEach(function (ws) { if (!nm && pk.some(function (k) { return near(S.fold(ws[ws.length - 1]), k); })) nm = ws; });
    var hasLife = !!(life.born || life.origin || life.moves.length || life.died);
    P.ME = { key: "ME", name: nm ? cased(nm.join(" ")) : "", given: nm ? cased(nm[0]) : "", surname: nm ? cased(nm.slice(1).join(" ")) : "", ev: hasLife ? life : { origin: null, born: null, died: null, married: null, moves: [] } };
    order.push("ME");
    return { people: P, order: order, subject: "ME", sought: { label: "The " + (sex || "person") + " you're looking for", poss: sex === "man" ? "his " : sex === "woman" ? "her " : "", life: hasLife } };
  }

  /* Fold readMe into the parse: the people (named or not), and the lines each of them travels. The teller's own route is not told, so none is
     drawn for them; the parents and children each get their pins. */
  function occIn(text) { var m = String(text || "").match(/[\p{L}]+/gu) || []; for (var i = 0; i < m.length; i++) { var f = S.fold(m[i]); if (OCC[f] && f.length > 3) return f; } return ""; }
  function applyMe(out, me, ctx, teller) {
    var P = me.people, SO = !!me.sought;
    Object.keys(P).forEach(function (k) { natOrigin(P[k].ev, ctx); });
    function evOf(pe) {
      var e = pe.ev, list = [];
      if (e.nat && !(e.origin && e.origin.nat)) list.push({ type: "told", text: e.nat.word });
      if (e.born && (e.born.year != null || e.born.place)) list.push({ type: "born", year: e.born.year, place: e.born.place, text: e.born.text || "" });
      /* «He met my mother Cheryl in 1977»: the year, with no place, is kept on each parent so the plan can start the marriage no earlier than it */
      if (pe.metYear != null && !(e.met && e.met.place)) list.push({ type: "told", text: "Met your " + (pe.key === "M" ? "father" : pe.key === "F" ? "mother" : "partner") + " in " + pe.metYear });
      if (e.met && e.met.place) list.push({ type: "told", text: "Met in " + String(e.met.place.row.n).replace(/\s*\([^)]*\)/g, "") + (e.met.year != null ? ", " + e.met.year : "") });
      if (e.married && (e.married.year != null || e.married.place)) list.push({ type: "married", year: e.married.year, place: e.married.place });
      if (e.died && (e.died.year != null || e.died.place)) list.push({ type: "died", year: e.died.year, place: e.died.place, cause: e.died.cause });
      /* "lived in Crikvenica in 1990" is where they were, not where they were from: it is said that way on the card */
      /* A relative who was born or came from one place and later moved («he was from Ireland ... they migrated to Brisbane in 1948») keeps the move on their card too: it was dropped whenever a birthplace or origin was told, so only the grandparent with nothing else told got it. */
      /* the teller's own moves are told too («we moved to Johannesburg when i was 2»): they stay on the teller's card whatever birth was told */
      (e.moves || []).forEach(function (mv) { list.push({ type: "lived", year: mv.year, place: mv.place }); });
      return list;
    }
    var gname = teller ? teller.split(" ")[0] : "";
    var people = [], kin = [];
    function put(key, role, label) {
      var pe = P[key]; if (!pe) return;
      var place = pe.ev.born && pe.ev.born.place ? pe.ev.born.place : pe.ev.origin;
      var isMe = key === "ME" && !SO, told = key === "S" && !!me.partner;
      people.push({ role: role, rel: "", name: isMe ? teller : pe.name, given: isMe ? gname : pe.given, surname: isMe ? teller.split(" ").slice(1).join(" ") : pe.surname,
        givenWord: isMe ? gname : pe.given, place: place || null, presumed: false, occupation: pe.occ || "", label: key === "ME" && me.sought ? me.sought.label : label, events: evOf(pe), key: key, me: isMe, sought: key === "ME" && SO, unnamed: !(pe.name || (isMe && teller)), told: told });
      if (key === "ME" && SO) return;
      var st = [], e = pe.ev;
      /* the teller's own birthplace and moves are places of the story too: one line, «you», with them in the order told */
      if (key === "ME") {
        if (e.born && e.born.place) st.push({ row: e.born.place.row, alts: e.born.place.alts, word: e.born.place.word, role: "born", year: e.born.year, approx: false });
        var seenMe = Object.create(null); (e.moves || []).forEach(function (mv) { if (!mv.place || seenMe[mv.place.row.i]) return; seenMe[mv.place.row.i] = 1; st.push({ row: mv.place.row, alts: mv.place.alts, word: mv.place.word, role: "move", year: mv.year, until: mv.until != null ? mv.until : undefined, approx: false }); });
        if (st.length) kin.push({ key: key, name: "", label: "you", stops: st });
        return;
      }
      if (e.born && e.born.place) st.push({ row: e.born.place.row, alts: e.born.place.alts, word: e.born.place.word, role: "born", year: e.born.year, approx: false });
      else if (e.origin) st.push({ row: e.origin.row, alts: e.origin.alts, word: e.origin.word, role: "origin", year: null, until: e.origin.until != null ? e.origin.until : undefined, approx: false, nat: e.origin.nat });
      if (e.met && e.met.place && !st.some(function (x) { return x.row.i === e.met.place.row.i; })) st.push({ row: e.met.place.row, alts: e.met.place.alts, word: e.met.place.word, role: "lived", met: true, year: e.met.year, approx: false });
      if (e.married && e.married.place && (key === "F" || key === "M")) st.push({ row: e.married.place.row, alts: e.married.place.alts, word: e.married.place.word, role: "married", year: e.married.year, approx: false });
      e.moves.forEach(function (mv) { st.push({ row: mv.place.row, alts: mv.place.alts, word: mv.place.word, role: "move", year: mv.year, until: mv.until != null ? mv.until : undefined, approx: false }); });
      /* where they died is a place on their line, with the year they died told for it: "my father died in 1999 in Brisbane" */
      if (e.died && e.died.place) { var dsame = st.filter(function (x) { return x.row.i === e.died.place.row.i; })[0]; if (dsame) (dsame.ev = dsame.ev || []).push({ type: "died", year: e.died.year }); else st.push({ row: e.died.place.row, alts: e.died.place.alts, word: e.died.place.word, role: "move", year: e.died.year, approx: false, ev: [{ type: "died", year: e.died.year }] }); }
      if (st.length) kin.push({ key: key, name: pe.name, label: label, stops: st });
    }
    put("ME", "self", "");
    var pq = me.sought ? me.sought.poss : "your ";
    put("F", "father", pq + "father"); put("M", "mother", pq + "mother"); put("S", "spouse", "your " + (me.partner || "partner"));
    [["SM", "mother"], ["SF", "father"]].forEach(function (x) { if (P[x[0]]) put(x[0], "inlaw", "your " + (P[x[0]].whose || "partner") + "'s " + x[1]); });
    ["FF", "FM", "MF", "MM"].forEach(function (k) { if (P[k]) put(k, /F$/.test(k) ? "grandfather" : "grandmother", "your " + (k.charAt(0) === "F" ? "father" : "mother") + "'s " + (/F$/.test(k) ? "father" : "mother")); });
    me.order.filter(function (k) { return /^[FM]{3,}$/.test(k); }).sort(function (a, b) { return a.length - b.length; }).forEach(function (k) { put(k, /F$/.test(k) ? "grandfather" : "grandmother", "your " + chainLabel(k)); var pp = people[people.length - 1]; if (pp && pp.key === k) pp.depth = k.length; });
    me.order.filter(function (k) { return /^G/.test(k); }).forEach(function (k) { var male = P[k].sex === "M", d = P[k].depth || 2; put(k, male ? "grandfather" : "grandmother", "your " + ancestorWord(d, male)); var pp = people[people.length - 1]; if (pp && pp.key === k) pp.depth = d; });
    me.order.filter(function (k) { return /^C/.test(k); }).forEach(function (k) { put(k, "child", "your child"); });
    /* the grandparent a parent's line came from, told without a name: a place on the map and a line on the parent's card */
    ["F", "M"].forEach(function (k) {
      var pe = P[k]; if (!pe || !pe.heritage) return;
      pe.heritage.forEach(function (h, i) {
        var who = (k === "F" ? "your father's " : "your mother's ") + h.who.replace(/^great[- ]/, "great-");
        kin.push({ key: k + "H" + (i + 1), name: "", label: who, stops: [{ row: h.place.row, alts: h.place.alts, word: h.place.word, role: "origin", year: null, approx: false }] });
        var card = people.filter(function (x) { return x.key === k; })[0];
        if (card) card.events.push({ type: "told", text: (k === "F" ? "His " : "Her ") + h.who.replace(/^great[- ]/, "great-") + " was from " + (h.place.row.cc && ctx.countries && ctx.countries[h.place.row.cc] && /^(?:area|country)$/i.test(h.place.row.kind || "country") ? ctx.countries[h.place.row.cc] : h.place.word) });
      });
    });
    out.people = people; out.kin = kin;
    out.name = teller || ""; out.givenWord = gname; out.surname = ""; out.given = ""; out.rel = "";
    out.stops = []; out.route = []; out.from = null; out.to = null; out.noRoute = true; out.born = null; out.left = null;
    /* the one being looked for has a life of their own in the story: draw it as a journey, with the years that were told */
    if (SO && me.sought.life) {
      var ev = P.ME.ev, rs = [];
      function add(pl, role, yr) { if (pl) rs.push({ row: pl.row, alts: pl.alts, word: pl.word, role: role, age: null, year: yr == null ? null : yr, approx: false, told: yr != null }); }
      if (ev.born && ev.born.place) add(ev.born.place, "born", ev.born.year); else if (ev.origin && !ev.origin.nat) add(ev.origin, "origin");
      (ev.moves || []).forEach(function (mv) { if (rs.length && rs[rs.length - 1].row.i === mv.place.row.i) return; add(mv.place, "move", mv.year); });
      out.sought = true; out.name = P.ME.name || ""; out.given = P.ME.given || ""; out.givenWord = P.ME.given || ""; out.surname = P.ME.surname || "";
      out.born = ev.born && ev.born.year != null ? ev.born.year : null; out.endYear = ev.died && ev.died.year != null ? ev.died.year : null;
      if (rs.length) {
        out.noRoute = false; out.route = rs; out.stops = rs;
        out.from = { row: rs[0].row, alts: rs[0].alts, word: rs[0].word }; out.to = rs.length > 1 ? { row: rs[rs.length - 1].row, alts: rs[rs.length - 1].alts, word: rs[rs.length - 1].word } : null;
      }
    } else if (SO) out.sought = true;
    return out;
  }

  /* Fold what readFamily found into the parse: the subject's route with years (told ones kept, the rest worked out and marked "about"),
     the people with their dated events, and the lines the ancestors travel, so the journey can play them. */
  function applyFamily(out, fam, ctx) {
    var P = fam.people, sk = fam.subject, me = P[sk], ev = me.ev;
    function year(pe) { return pe && pe.ev && pe.ev.born && pe.ev.born.year != null ? pe.ev.born.year : null; }
    Object.keys(P).forEach(function (k) { natOrigin(P[k].ev, ctx); });
    (fam.loose || []).forEach(function (g) { natOrigin(g.ev, ctx); });
    var rs = [];
    function add(pl, role, yr, until) { if (pl) rs.push({ row: pl.row, alts: pl.alts, word: pl.word, role: role, age: null, year: yr == null ? null : yr, until: until != null ? until : undefined, approx: false, told: yr != null, nat: pl.nat }); }
    if (ev.born && ev.born.place) add(ev.born.place, "born", ev.born.year);
    if (ev.origin && !ev.origin.nat && !(rs[0] && rs[0].row.i === ev.origin.row.i)) add(ev.origin, "origin", null, ev.origin.until);   /* where they are from is not a move */
    ev.moves.forEach(function (mv) { if (rs.length && rs[rs.length - 1].row.i === mv.place.row.i) return; add(mv.place, "move", mv.year, mv.until); rs[rs.length - 1].mvAge = mv.age == null ? null : mv.age; });
    /* the meeting goes where its year puts it: after where they began, before any later move */
    function putMet(list, met, stop) {
      if (list.some(function (x) { return x.row.i === met.place.row.i; })) return;
      var at = list.length; for (var i = 0; i < list.length; i++) if (met.year != null && list[i].role === "move" && list[i].year != null && list[i].year > met.year) { at = i; break; }
      list.splice(at, 0, stop);
    }
    if (ev.met && ev.met.place) putMet(rs, ev.met, { row: ev.met.place.row, alts: ev.met.place.alts, word: ev.met.place.word, role: "lived", met: true, age: null, year: ev.met.year, approx: false, told: ev.met.year != null });
    var endYear = ev.died && ev.died.year != null ? ev.died.year : null;
    function stopFor(pl) { for (var i = 0; i < rs.length; i++) if (pl && rs[i].row.i === pl.row.i) return rs[i]; return null; }
    var stopEv = [];
    if (ev.married) { var ms = stopFor(ev.married.place); if (ms) { if (ev.married.year != null && ms.year == null) { ms.year = ev.married.year; ms.told = true; } (ms.ev = ms.ev || []).push({ type: "married", year: ev.married.year }); } }
    if (ev.died) { var dsx = stopFor(ev.died.place); if (!dsx && ev.died.place) { add(ev.died.place, "move", ev.died.year); dsx = rs[rs.length - 1]; } if (dsx) (dsx.ev = dsx.ev || []).push({ type: "died", year: ev.died.year, cause: ev.died.cause || "" }); }
    var kids = rs.length;
    /* when was he born: told, else worked out from the mother, the father, or the marriage, and said to be about */
    var born = ev.born && ev.born.year != null ? ev.born.year : null, bornApprox = false;
    if (born == null) {
      var my = year(P[sk + "M"]), fy = year(P[sk + "F"]);
      born = my != null ? my + 26 : fy != null ? fy + 30 : ev.married && ev.married.year != null ? ev.married.year - 26 : null; bornApprox = born != null;
    }
    /* "by the time he was 18 he moved to Johannesburg": the year is the birth year and the age, said to be about when the birth is itself worked out */
    if (born != null) rs.forEach(function (x) { if (x.year == null && x.mvAge != null) { x.year = born + x.mvAge; x.told = !bornApprox; x.approx = bornApprox; } });
    if (born != null && rs.length) {
      if (rs[0].year == null && !bornApprox) { rs[0].year = born; rs[0].approx = bornApprox; }
      /* a stop the story gave no year gets none (nothing carries a year the words do not): only a rough AGE, between its neighbours', said to be about */
      if (rs[0].year == null) rs[0].est = born;
      var known = [];
      rs.forEach(function (x, i) { if (x.year != null || x.est != null) known.push(i); });
      var yv = function (x) { return x.year != null ? x.year : x.est; };
      for (var a = 0; a < known.length - 1; a++) {
        var i0 = known[a], i1 = known[a + 1];
        for (var k = i0 + 1; k < i1; k++) { rs[k].est = Math.round(yv(rs[i0]) + (yv(rs[i1]) - yv(rs[i0])) * (k - i0) / (i1 - i0)); rs[k].approx = true; }
      }
      var last = known[known.length - 1], tail = rs.length - 1 - last;
      for (var j = 1; j <= tail; j++) { rs[last + j].est = endYear != null && endYear > yv(rs[last]) ? Math.round(yv(rs[last]) + (endYear - yv(rs[last])) * j / (tail + 1)) : yv(rs[last]) + 5 * j; rs[last + j].approx = true; }
      rs.forEach(function (x) { x.yearTold = !!x.told; x.age = yv(x) - born; delete x.est; if (bornApprox || x.approx) x.approx = true; if (x.told && !(bornApprox && x.age != null)) x.approx = false; x.age = Math.max(0, x.age); });
      rs[0].age = 0;
    }
    if (rs.length) {
      out.stops = rs; out.route = rs;
      out.from = { row: rs[0].row, alts: rs[0].alts, word: rs[0].word };
      out.to = rs.length > 1 ? { row: rs[rs.length - 1].row, alts: rs[rs.length - 1].alts, word: rs[rs.length - 1].word } : null;
      out.born = bornApprox ? null : born; out.bornApprox = bornApprox; out.left = rs.length > 1 && rs[1].year != null ? rs[1].year : out.left; out.endYear = endYear;
    }
    else if (fam.both) {   /* a two-sided family that tells no place of the one it leads with: the places and years in the words are other people's, and none is theirs */
      out.stops = []; out.route = []; out.from = null; out.to = null; out.left = null;
      out.born = ev.born && ev.born.year != null ? ev.born.year : null; out.bornApprox = false; out.endYear = endYear;
    }
    /* the people */
    function lab(key) { var rel = key.slice(sk.length); if (/^S[FM]+$/.test(key)) return "your " + chainLabel((sk === "F" ? "M" : "F") + key.slice(1)); return key === "S" ? (sk === "F" ? "wife" : "husband") : key.indexOf(sk) === 0 && rel ? chainLabel(rel) : ""; }
    function evOf(pe) {
      var e = pe.ev, list = [];
      if (e.nat && !(e.origin && e.origin.nat)) list.push({ type: "told", text: e.nat.word });
      if (e.born && (e.born.year != null || e.born.place)) list.push({ type: "born", year: e.born.year, place: e.born.place });
      if (e.met && e.met.place) list.push({ type: "told", text: "Met in " + String(e.met.place.row.n).replace(/\s*\([^)]*\)/g, "") + (e.met.year != null ? ", " + e.met.year : "") });
      if (e.married && (e.married.year != null || e.married.place)) list.push({ type: "married", year: e.married.year, place: e.married.place });
      if (e.died && (e.died.year != null || e.died.place)) list.push({ type: "died", year: e.died.year, place: e.died.place, cause: e.died.cause });
      return list;
    }
    var people = [], seen = Object.create(null);
    function put(key, role, rel) {
      var pe = P[key]; if (!pe || seen[key]) return; seen[key] = 1;
      var place = key === sk && rs.length ? rs[0] : pe.ev.born && pe.ev.born.place ? pe.ev.born.place : pe.ev.origin;
      if (place && key !== sk) place = Object.assign({}, place, { heard: pe.chunks.join(". ") });   /* the word for it («from», «born in») is read from their own sentences */
      people.push({ role: role, rel: rel || "", name: pe.name, given: pe.given, surname: pe.surname, givenWord: pe.given, place: place || null, presumed: false, occupation: pe.occ || "", label: key === sk ? "" : lab(key), events: (key === sk && rs.length && pe.ev.origin && pe.ev.origin.nat ? [{ type: "told", text: pe.ev.nat.word }] : []).concat(evOf(pe)), key: key });
    }
    put(sk, "self", out.rel || KIN_NOUN[sk]);
    put(sk + "F", "father"); put(sk + "M", "mother");
    var beside = P.S && P.S.given && (sk === "M" || sk === "F") ? new RegExp("\\bmy\\s+(" + (sk === "M" ? "dad|father" : "mum|mom|mother") + ")\\s*,?\\s+(?:(?:is|was|named|called)\\s+)?" + P.S.given + "(?![\\p{L}])", "iu").exec((P.S.chunks || []).join(". ") + ". " + (out.typed || "")) : null;
    Object.keys(P).sort(function (x, y) { return x.length - y.length || (x < y ? -1 : 1); }).forEach(function (k) {
      if (k === "S") put(k, "spouse"); else if (/^S[FM]+$/.test(k)) put(k, KIN_NOUN[k.slice(-1)] === "father" ? "grandfather" : "grandmother"); else if (/S$/.test(k) && k.length > 1) put(k, "inlaw");
      else if (k.indexOf(sk) === 0 && k.length - sk.length >= 2) put(k, KIN_NOUN[k.slice(-1)] === "father" ? "grandfather" : "grandmother");
    });
    if (beside) people.forEach(function (pp) { if (pp.key === "S") pp.label = "your " + beside[1].toLowerCase(); });
    people.forEach(function (pp) { if (pp.role === "inlaw") { var ow = P[pp.key.slice(0, -1)], sx = P[pp.key].sex; pp.label = (sx === "F" ? "wife" : sx === "M" ? "husband" : "spouse") + " of " + (ow && ow.name ? ow.name : lab(pp.key.slice(0, -1)) || "the one before"); } });
    (fam.loose || []).forEach(function (g, i) {
      var parts = String(g.name).split(/\s+/), male = g.sex === "F", up = g.ofLead ? g.depth - 1 : g.depth;   /* «his grandfather», of the parent the page is about: counted from that parent */
      people.push({ role: male ? "grandfather" : "grandmother", rel: "", key: "GL" + (i + 1), depth: up, name: parts.map(cased).join(" "), given: cased(parts[0]), surname: parts.slice(1).map(cased).join(" "), givenWord: cased(parts[0]), place: g.ev.born && g.ev.born.place || g.ev.origin || null, presumed: false, occupation: "", label: g.ofLead ? "your " + (sk === "F" ? "father" : "mother") + "\u2019s " + ancestorWord(up, male) : "your " + ancestorWord(g.depth, male), events: evOf({ ev: g.ev }) });
    });
    (fam.kids || []).forEach(function (kn, i) { people.push({ role: "child", rel: "your child", name: kn, given: kn, surname: "", givenWord: kn, place: null, presumed: false, occupation: "", label: "", events: [], key: "C" + (i + 1) }); });
    out.people = people;
    if (me.name) { out.name = me.name; out.givenWord = me.given; out.surname = me.surname; var gg = ctx.given ? S.givenIn(me.given, ctx.given, ctx.skip) : []; out.given = gg.length ? gg[0].row.canon : me.given; }
    else if (out.givenWord && Object.keys(P).some(function (k) { return k !== sk && P[k].given && S.fold(P[k].given) === S.fold(out.givenWord); })) { out.name = ""; out.givenWord = ""; out.given = ""; out.surname = ""; if (people.length) { var sf = people.filter(function (x) { return x.key === sk; })[0]; if (sf) { sf.name = ""; sf.given = ""; sf.givenWord = ""; sf.surname = ""; } } }
    out.rel = out.rel || KIN_NOUN[sk];
    /* the lines the others travel: where they were born, then where they moved, each at its year when it was given */
    var kin = [];
    Object.keys(P).forEach(function (k) {
      if (k === sk) return;
      var pe = P[k], e = pe.ev, st = [];
      if (e.born && e.born.place) st.push({ row: e.born.place.row, alts: e.born.place.alts, word: e.born.place.word, role: "born", year: e.born.year, approx: false });
      else if (e.origin) st.push({ row: e.origin.row, alts: e.origin.alts, word: e.origin.word, role: "origin", year: null, until: e.origin.until != null ? e.origin.until : undefined, approx: false, nat: e.origin.nat });
      e.moves.forEach(function (mv) { st.push({ row: mv.place.row, alts: mv.place.alts, word: mv.place.word, role: "move", year: mv.year, approx: false }); });
      if (e.met && e.met.place) putMet(st, e.met, { row: e.met.place.row, alts: e.met.place.alts, word: e.met.place.word, role: "lived", met: true, year: e.met.year, approx: false });
      if (e.died && e.died.place) { var dsame2 = st.filter(function (x) { return x.row.i === e.died.place.row.i; })[0]; if (dsame2) (dsame2.ev = dsame2.ev || []).push({ type: "died", year: e.died.year }); else st.push({ row: e.died.place.row, alts: e.died.place.alts, word: e.died.place.word, role: "move", year: e.died.year, approx: false, ev: [{ type: "died", year: e.died.year }] }); }
      if (k !== "S" && e.married && e.married.place && !st.some(function (x) { return x.row.i === e.married.place.row.i; })) st.push({ row: e.married.place.row, alts: e.married.place.alts, word: e.married.place.word, role: "married", year: e.married.year, approx: false });
      st.forEach(function (x) { x.heard = pe.chunks.join(". "); });
      if (st.length) kin.push({ key: k, name: pe.name, label: !lab(k) ? "" : /^your /.test(lab(k)) ? lab(k) : P[sk].given ? cased(P[sk].given) + "'s " + lab(k) : /^[FM]+$/.test(k) ? "your " + chainLabel(k) : "", stops: st });
    });
    out.kin = kin;
    return out;
  }

  /* The line a research family is kept under: the surname when the story gave one, else the place they started. */
  function familyName(f) {
    var parts = String(f.name || "").trim().split(/\s+/).filter(Boolean);
    return parts.length > 1 ? parts[parts.length - 1] : (f.from ? f.from.name : "Research");
  }

  /* Turn a plan into a research family: a line named for the surname (or the place), with the volumes and sources the plan lists marked
     as planned. P is window.raProgress. Returns {slug, name, added}; nothing is sent anywhere, the marks stay in this browser. */
  function startFamily(P, facts, plan, opts) {
    opts = opts || {};
    var name = String(opts.name || "").trim().slice(0, 60) || familyName(facts);
    var where = facts.from ? facts.from.name : "";
    /* opts.line: add to a research family that already exists instead of starting one */
    var have = opts.line ? P.lines().filter(function (l) { return l.slug === opts.line; })[0] : null;
    var slug = have ? have.slug : P.addLine(name, where), added = 0;
    if (have) { name = have.name; P.setActive(slug); }
    var base = facts.base || "/";
    plan.forEach(function (s) {
      s.items.forEach(function (it) {
        var id = null, what = null;
        if (it.vol) { id = S.volumeId(it.vol); what = { t: it.vol.title, where: where, href: it.href || base }; }
        else if (it.src) { id = "source:" + it.src.id; what = { t: it.src.name, where: (facts.to && facts.to.name) || where, href: it.href || base }; }
        if (!id) return;
        var cur = P.get(id) || {};
        if (cur.state) return;
        P.setWhat(id, what); P.setState(id, "planned"); added++;
      });
    });
    try { document.dispatchEvent(new CustomEvent("ra-progress-changed")); } catch (e) { /* not in a page */ }
    return { slug: slug, name: name, added: added };
  }

  /* ---- flags, leaders, what was going on, and how the name was written -------------------------------------------------- */

  /* The flag in use in a year, as an image name under /fl/, from the country's flag eras (flag-map.json `f`), or null. */
  function flagFor(info, year) { return info && info.flagRows ? S.flagAt(info.flagRows, year) : null; }

  /* The head of state of today's country in a year, from leaders.json rows [name, wikidata, from, to|null, start, end|null]: the term
     that covers the year, the latest start winning. Null when Wikidata names none, which is silence, not "nobody ruled". */
  function leaderAt(rows, year) {
    var pick = null;
    (rows || []).forEach(function (r) { if (r[2] <= year && year <= (r[3] == null ? 9999 : r[3]) && (!pick || r[2] >= pick[2])) pick = r; });
    return pick;
  }
  /* Every holder whose term touches [y0, y1], in date order. */
  function leadersBetween(rows, y0, y1) {
    return (rows || []).filter(function (r) { return r[2] <= y1 && (r[3] == null ? 9999 : r[3]) >= y0; }).sort(function (a, b) { return a[2] - b[2]; });
  }
  function short(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; }

  /* The forms of a given name that the catalogue holds, by language: the positive ones (same, attested, rule) and, kept apart, the leads
     (correct in that language, never seen on a record). `labels` maps a language key to its name. */
  function givenGroups(row, labels) {
    var out = [];
    Object.keys(row.langs || {}).forEach(function (l) {
      var pos = [], lead = [];
      (row.langs[l] || []).forEach(function (f) { if (["same", "attested", "rule"].indexOf(f.status) > -1) pos.push(f.form); else if (f.status === "lead") lead.push(f.form); });
      if (pos.length || lead.length) out.push({ lang: l, label: (labels && labels[l]) || (l.charAt(0).toUpperCase() + l.slice(1)), forms: pos.sort(), leads: lead.sort() });
    });
    return out.sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  /* ---- A RECORD COPIED OUT AS A LIST ------------------------------------------------------------------------------------------
     «Name: ...», «Father: ...», «From: ...», «Born: ...», one to a line, often with the writer's own reading of the names in brackets. Read as a list, not as
     prose: what the record says is kept as the record says it, what the writer or an archive thinks it means is kept beside it as a SUGGESTION, and a search already
     made with nothing found is a search, never a birth year. Only a list about one person is read this way; anything else is read as a story, as before. */
  var SH_LABEL = /^\s*(?:(?:[•·▪●◦‣*–—-]|\d{1,2}[.)])\s*)?(full name|given name|first name|family name|last name|surname|name|father['’]?s name|mother['’]?s name|father|mother|place of origin|place of birth|birthplace|origin|from|date of birth|birth|born|marriage|married|spouse|wife|husband|date of death|death|died|occupation|profession)\s*:\s*(\S.*)$/i;
  var SH_KEY = { "full name": "name", "name": "name", "given name": "given", "first name": "given", "family name": "surname", "last name": "surname", "surname": "surname", "fathers name": "father", "father": "father", "mothers name": "mother", "mother": "mother",
    "place of origin": "from", "origin": "from", "from": "from", "place of birth": "birthplace", "birthplace": "birthplace", "date of birth": "born", "birth": "born", "born": "born", "marriage": "married", "married": "married", "spouse": "spouse", "wife": "spouse", "husband": "spouse", "date of death": "died", "death": "died", "died": "died", "occupation": "occupation", "profession": "occupation" };
  var SH_P = "\\p{Lu}[\\p{L}'’]+(?:[ -](?:(?:de|del|do|da|dos|das|di)[ -])?\\p{Lu}[\\p{L}'’]+){0,3}", SH_PC = SH_P + "(?:\\s*,\\s*" + SH_P + ")?";
  var SH_NAME = "\\p{Lu}[\\p{L}'’-]+(?:\\s+(?:(?:van|von|de|del|della|di|da|do|dos|das|den|der|le|la|y)\\s+)*\\p{Lu}[\\p{L}'’-]+){0,3}";
  var SH_HEDGE = /\b(?:probably|perhaps|possibly|maybe|likely|presumably|apparently|i\.e\.|a\.k\.a\.|aka|also written|also|that is|or)(?![\p{L}])|[?=≈]/giu;
  var NIL_SAYS = /\b(?:not|never|nowhere)\b[^.!?]{0,60}?\b(?:found|traced|located)\b|\b(?:could\s*n[o']t|couldn’t|did\s*n[o']t|didn’t|cannot|can['’]t|have\s*n[o']t|haven’t|failed to|unable to)\s+(?:\w+\s+){0,2}?(?:find|found|trace[d]?|locate[d]?)\b|\bno\s+(?:\w+\s+){0,2}?(?:baptism|record|entry|certificate)\b[^.!?]{0,40}?\bfound\b/i;
  var NIL_WHAT = /\b(baptism|christening|birth|marriage|wedding|death|burial|record|entry|register|certificate)s?\b/i;
  var NIL_RANGE = /(?:\b(?:between|from|for(?:\s+the\s+years)?|in(?:\s+the\s+years)?)\s+)?\b(1[5-9]\d\d|20[0-2]\d)\s*(?:–|—|-|\bto\b|\band\b|\buntil\b|\bthrough\b)\s*((?:1[5-9]\d\d|20[0-2]\d|\d\d))\b/i;
  function shSentences(s) { return String(s).split(/(?<=[.!?])\s+(?=[\p{Lu}"“(])/u).filter(function (x) { return x.trim(); }); }
  /* A SEARCH ALREADY MADE: «no marriage entry found at X, 1761–1766». The years are taken out of the text, so they date nothing, and the search is kept as told. */
  function searchedOf(text) {
    var list = [], t = String(text || "");
    t.split(/\n+/).forEach(function (ln) { shSentences(ln).forEach(function (sn) {
      if (!NIL_SAYS.test(sn) || !NIL_WHAT.test(sn)) return;
      var r = NIL_RANGE.exec(sn); if (!r) return;
      var a = Number(r[1]), b = Number(r[2].length === 2 ? r[1].slice(0, 2) + r[2] : r[2]); if (b < a || b - a > 150) return;
      var pl = new RegExp("\\b(?:in|at)\\s+(?:the\\s+(?:parish|registers?|books)\\s+(?:of|at)\\s+)?(?!(?:" + TK_MONTH + ")(?![\\p{L}]))(" + SH_P + ")", "u").exec(sn);
      var w = NIL_WHAT.exec(sn)[1].toLowerCase();
      list.push({ what: w === "christening" ? "baptism" : w === "wedding" ? "marriage" : w === "burial" ? "death" : /^(?:record|entry|register|certificate)$/.test(w) ? "record" : w, place: pl ? pl[1] : "", from: a, to: b });
      t = t.replace(sn, sn.replace(r[0], " "));
    }); });
    return { text: t, list: list };
  }
  function shSplitName(s) {
    var w = String(s || "").trim().split(/\s+/).filter(Boolean); if (w.length < 2) return { given: w[0] || "", surname: "" };
    var k = w.length - 1; while (k > 1 && /^(?:van|von|de|del|della|di|da|do|dos|das|den|der|le|la|y)$/i.test(w[k - 1])) k--;
    return { given: w.slice(0, k).join(" "), surname: w.slice(k).join(" ") };
  }
  /* A name as the record gives it, and the readings offered beside it: «Bartolomeu Ferri (probably Bartul / Bartolomeo Ferić)». In the brackets, a two-word item is a first name and a
     surname; single words before it are other first names and single words after it other surnames. With no two-word item, a word the given-name catalogue holds is a first name. */
  function shName(value, ctx, surnameKnown) {
    var main = String(value || ""), notes = [];
    main = main.replace(/\s*[(\[]([^()\[\]]*)[)\]]/g, function (m, n) { notes.push(n); return " "; });
    var h = /[,;]?\s*\b(?:probably|perhaps|possibly|maybe|likely|presumably|a\.k\.a\.|aka|or)(?![\p{L}])/iu.exec(main);
    if (h) { notes.push(main.slice(h.index)); main = main.slice(0, h.index); }
    main = main.replace(/\s+/g, " ").replace(/^[\s"“«]+|[\s.,;:"”»]+$/g, "");
    var m0 = new RegExp("^" + SH_NAME, "u").exec(main); if (!m0) return null;
    var n = shSplitName(m0[0]), out = { recorded: m0[0], given: n.given, surname: n.surname, sugGiven: [], sugSurname: [] };
    var segs = notes.join(" / ").replace(SH_HEDGE, "/").split(/\s*[\/,;|]\s*/).map(function (x) { return x.trim().replace(/^[."']+|[."']+$/g, ""); })
      .filter(function (x) { return new RegExp("^" + SH_NAME + "$", "u").test(x) && !STOP[S.fold(x)] && !MONTHS[S.fold(x)]; });
    var multi = -1; segs.forEach(function (x, i) { if (multi < 0 && /\s/.test(x)) multi = i; });
    function put(list, v) { if (v && S.fold(v) !== S.fold(list === out.sugGiven ? out.given : out.surname) && list.indexOf(v) < 0 && list.length < 4) list.push(v); }
    segs.forEach(function (x, i) {
      if (/\s/.test(x)) { var p = shSplitName(x); put(out.sugGiven, p.given); put(out.sugSurname, p.surname); }
      else if (multi >= 0) put(i < multi ? out.sugGiven : out.sugSurname, x);
      else put((surnameKnown || n.surname) && !(ctx && ctx.given && ctx.given[S.fold(x)]) ? out.sugSurname : out.sugGiven, x);
    });
    return out;
  }
  function shFrom(value, whole) {
    var out = { said: String(value).trim().replace(/[.;]+$/, ""), written: "", parishWritten: "", province: "", believed: "", by: "" };
    var q = /["“«]([^"“”«»]{3,200})["”»]/.exec(value);
    if (q) out.written = q[1].trim();
    var par = /\b(?:Par+o[cq][\p{L}]*\.?|Parish|Župa)\s+(?:(?:de|di|of|d['’])\s*)?(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)?)/u.exec(out.written || value);
    if (par) out.parishWritten = par[1];
    var pv = /\b[Pp]rovinc\p{L}*\.?\s+(?:(?:de|di|of)\s+)?(\p{Lu}[\p{L}'’-]+)/u.exec(out.written || value);
    if (pv) out.province = pv[1];
    var rest = q ? String(value).slice(q.index + q[0].length) : String(value), P = "(" + SH_P + ")";
    var bm = new RegExp("(?:^|[.;,(]\\s*)((?:[Tt]he\\s+|[Aa]n?\\s+)?[^.;:,()\"”]{0,60}?(?:[Aa]rchives?|[Aa]rchivist|[Mm]useum|[Oo]ffice|[Pp]arish|[Pp]riest|[Rr]esearcher|[Hh]istorian|[Dd]iocese|[Ee]xpert|\\bI|[Ww]e))\\s+(?:believes?|thinks?|says?|suggests?|reckons?|identif(?:y|ies)|reads?)\\s+(?:that\\s+)?(?:(?:this|it|the\\s+place)\\s+(?:(?:is|means|refers\\s+to|may\\s+be|might\\s+be|could\\s+be|as|to\\s+be)\\s+))?(?:(?:the\\s+)?(?:village|parish|town)\\s+of\\s+)?" + P, "u").exec(rest);
    if (bm) { out.believed = bm[2]; out.by = bm[1].trim().replace(/^The\b/, "the").replace(/^An?\b/, function (a) { return a.toLowerCase(); }); if (/^(?:I|[Ww]e)$/.test(out.by)) out.by = ""; /* «I think it is …» is the writer's own suggestion */ }
    else { var hm = new RegExp("(?:\\b(?:probably|possibly|perhaps|likely|maybe|now|today|i\\.e\\.|which\\s+(?:is|may\\s+be))\\b|=)\\s+" + P, "u").exec(rest); if (hm) out.believed = hm[1]; }
    var plain = q ? "" : rest.split(/[.;(]|\b(?:probably|possibly|perhaps|likely|maybe)\b/i)[0].trim();
    out.main = !q && new RegExp("^" + SH_PC, "u").test(plain) ? new RegExp("^" + SH_PC, "u").exec(plain)[0] : "";
    if (!out.written && out.parishWritten) out.written = out.said;
    return out;
  }
  function shDate(value) {
    var doubt = "", main = String(value).replace(/\s*\(([^()]*)\)/g, function (m, n) { doubt += (doubt ? "; " : "") + n.trim(); return " "; });
    var tail = /[,;]\s*(?:but\s+)?((?:date\s+)?(?:taken|from|according|may|might|not\s+certain|uncertain|unsure)\b.*)$/i.exec(main); if (tail) { doubt += (doubt ? "; " : "") + tail[1].trim(); main = main.slice(0, tail.index); }
    var y = /\b(1[5-9]\d\d|20[0-2]\d)\b/.exec(main), via = /\b(?:his|her|their|a|an|the)\s+(son|daughter|child|wife|husband)['’]s?\s+(?:own\s+)?(?:(?:birth|baptism(?:al)?|marriage|death)\s+)?(?:record|certificate|register|entry)/i.exec(value);
    var pl = new RegExp("\\b(?:in|at)\\s+(?!(?:" + TK_MONTH + ")(?![\\p{L}]))(" + SH_PC + ")", "u").exec(main);
    var text = main.replace(pl ? pl[0] : "\u0000", "").replace(/\s+/g, " ").replace(/^[\s,]+|[\s.,;]+$/g, "");
    return { year: y ? Number(y[1]) : null, text: text, approx: /\b(?:about|around|abt|circa|approx\p{L}*|roughly)\b|\bca?\.|~|\?/iu.test(main), doubt: doubt.replace(/[.\s]+$/, ""), via: via ? via[1].toLowerCase() : "", place: pl ? pl[1] : "" };
  }
  /* The places and years of a life told in the lines under the list: «In X by 1790, married A in 1794 in Y, and died in 1821 in Z». */
  function shEvents(sh, s) {
    var m, year = "(1[5-9]\\d\\d|20[0-2]\\d)", pre = new RegExp("\\b(?:[Ii]n|[Aa]rrived\\s+in|[Ll]iving\\s+in|[Ss]een\\s+in)\\s+(" + SH_PC + ")\\s+by\\s+(?:about\\s+)?" + year, "gu");
    while ((m = pre.exec(s))) if (!sh.presence.some(function (x) { return x.place === m[1]; })) sh.presence.push({ place: m[1], year: Number(m[2]) });
    var by2 = new RegExp("\\b[Bb]y\\s+(?:about\\s+)?" + year + "\\s*,?\\s+(?:(?:he|she)\\s+was\\s+)?(?:living\\s+)?in\\s+(" + SH_PC + ")", "u").exec(s);
    if (by2 && !sh.presence.some(function (x) { return x.place === by2[2]; })) sh.presence.push({ place: by2[2], year: Number(by2[1]) });
    function part(verb) {
      var r = new RegExp("\\b" + verb + "\\b((?:(?!(?:,?\\s+(?:and\\s+)?(?:married|died|moved|had|was|returned|buried|is\\s+buried)\\b)|[;]|\\.(?:\\s|$))[^])*)", "iu").exec(s); if (!r) return null;
      var seg = r[1], y = new RegExp("\\b" + year + "\\b").exec(seg), pr = new RegExp("\\b(?:in|at)\\s+(?!(?:" + TK_MONTH + ")(?![\\p{L}]))(" + SH_PC + ")", "u").exec(seg);
      return { seg: seg, year: y ? Number(y[1]) : null, place: pr ? pr[1] : "" };
    }
    var w = part("married"), d = part("died");
    if (w && !sh.married) { var sm = new RegExp("^\\s*(?:to\\s+)?(?!(?:In|At|On|About|Around|The)\\b)(" + SH_NAME + ")", "u").exec(w.seg); sh.married = { year: w.year, place: w.place, spouse: sm ? sm[1] : "" }; }
    if (d && !sh.died && (d.year || d.place)) sh.died = { year: d.year, place: d.place };
  }
  function readSheet(text, ctx) {
    var t = String(text || "").replace(/[ \t]*([•▪●◦‣])[ \t]*/g, "\n$1 "), lines = t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var got = Object.create(null), keys = 0, again = false;
    var read = lines.map(function (ln) {
      var m = SH_LABEL.exec(ln); if (!m) return { line: ln };
      var k = SH_KEY[m[1].toLowerCase().replace(/['’]/g, "")];
      if (got[k] != null) { if (k === "name") again = true; } else { got[k] = m[2].trim(); keys++; }
      return { line: ln, key: k };
    });
    if (again || got.name == null || keys < 2) return null;
    var sh = { text: t, narrative: "", presence: [], married: null, died: null, father: null, mother: null, spouse: null, born: null, from: null, birthplace: "", occupation: got.occupation || "", literacy: false, errors: false, recordsFrom: "", area: "", asked: null, rel: "", sex: "" };
    var nm = shName(got.surname ? got.name + " " + got.surname : got.name, ctx); if (!nm) return null;
    if (got.given && !nm.surname && S.fold(got.given) !== S.fold(nm.given)) nm = shName(got.given + " " + got.name, ctx) || nm;
    sh.name = nm;
    if (got.father) sh.father = shName(got.father, ctx);
    if (got.mother) sh.mother = shName(got.mother, ctx);
    if (got.spouse) sh.spouse = shName(got.spouse, ctx);
    if (got.from) sh.from = shFrom(got.from, t);
    if (got.birthplace) sh.birthplace = ((new RegExp(SH_PC, "u")).exec(got.birthplace) || [""])[0];
    if (got.born) sh.born = shDate(got.born);
    if (got.married) shEvents(sh, "married " + got.married);
    if (got.died) { var dd = shDate(got.died), rest = dd.text.replace(/\b\d{1,2}(?:st|nd|rd|th)?\b|\b(?:1[5-9]\d\d|20[0-2]\d)\b/g, " ").replace(new RegExp("\\b(?:" + TK_MONTH + ")(?![\\p{L}])", "g"), " "), rp = new RegExp(SH_PC, "u").exec(rest); sh.died = { year: dd.year, place: dd.place || (rp ? rp[0] : "") }; }
    var keep = [];
    read.forEach(function (x) {
      if (x.key) return;
      var bullet = /^(?:[•·▪●◦‣*–—-])\s+/.test(x.line), body = x.line.replace(/^(?:[•·▪●◦‣*–—-])\s+/, "");
      shSentences(body).forEach(function (sn) {
        var used = false, m;
        if ((m = /\b(?:[Ww]hat\s+(?:the\s+)?|[Aa]ccording\s+to\s+(?:the\s+)?)(\p{Lu}\p{L}+)\s+records?\b/u.exec(sn) || /\b(\p{Lu}\p{L}+)\s+records?\s+(?:say|state|show|give)s?\b/u.exec(sn)) && DEMONYM[S.fold(m[1])]) { sh.recordsFrom = DEMONYM[S.fold(m[1])]; used = true; }
        if (/\b(?:could\s*(?:not|n't|n’t)|couldn['’]t|unable\s+to|did\s*not\s+know\s+how\s+to)\s+(?:(?:read|write|sign)\b)|\billiterate\b|\bsigned\s+with\s+(?:an?\s+)?(?:x|cross|mark)\b/i.test(sn)) { sh.literacy = true; used = true; }
        if (/\bmay\s+(?:well\s+)?(?:contain|be|have|include)\s+(?:some\s+)?(?:errors|mistakes|wrong)/i.test(sn)) { sh.errors = true; used = true; }
        if ((m = new RegExp("\\b(?:from|left|leaving|came\\s+out\\s+of)\\s+(?:the\\s+)?(" + SH_P + ")\\s+(?:area|region|district|surroundings|countryside|hinterland)\\b", "u").exec(sn))) { sh.area = sh.area || m[1]; used = true; }
        if ((m = /\bmy\s+((?:(?:great|step)[- ])*(?:grand(?:father|mother|pa|ma|dad|mum)|father|mother|ancestor|forefather|forebear|relative))\b/i.exec(sn))) { sh.rel = sh.rel || m[1].toLowerCase().replace(/ /g, "-"); used = true; }
        if ((m = new RegExp("\\b(?:researching|stud(?:y|ies|ying)|looking\\s+into|working\\s+on|knows?\\s+(?:of\\s+)?)\\s+(?:the\\s+)?(" + SH_P + ")(?:\\s*\\(([^()]*)\\))?\\s+family(?:\\s+(?:of|from|in)\\s+(" + SH_P + "))?", "u").exec(sn))) { sh.asked = { surname: m[1], forms: m[2] ? m[2].split(/\s*[\/,;]\s*|\s+or\s+/).filter(Boolean) : [], place: m[3] || "" }; used = true; }
        if (NIL_SAYS.test(sn) && NIL_WHAT.test(sn)) return;
        var before = sh.presence.length + (sh.married ? 1 : 0) + (sh.died ? 1 : 0);
        if (!/\?\s*$/.test(sn)) shEvents(sh, sn);
        if (sh.presence.length + (sh.married ? 1 : 0) + (sh.died ? 1 : 0) > before || (bullet && /\b(?:married|died)\b|\bby\s+\d{4}\b/i.test(sn))) used = true;
        if (used || /\?\s*$/.test(sn) || /^(?:(?:hello|hi|dear|good\s+(?:morning|evening|day|afternoon)|greetings)\b|thank|any\s+(?:tip|help|information|advice)|(?:i\s+am|i['’]m)\s+(?:searching|looking|researching|trying))/i.test(sn)) return;
        keep.push(sn);
      });
    });
    var he = (t.match(/\b(?:he|his|him)\b/gi) || []).length, she = (t.match(/\b(?:she|her|hers)\b/gi) || []).length;
    sh.sex = she > he ? "F" : he > she ? "M" : "";
    if (sh.asked) { var a = sh.asked; [a.surname].concat(a.forms).forEach(function (f) { if (new RegExp("^" + SH_NAME + "$", "u").test(f) && S.fold(f) !== S.fold(nm.surname) && nm.sugSurname.indexOf(f) < 0 && nm.sugSurname.length < 4) nm.sugSurname.push(f); }); }
    sh.narrative = keep.join("\n");
    return sh;
  }
  /* «Salto, Uruguay», «Concordia, Argentina»: a country written straight after a town says which town of that name is meant. «Scotland», and a country's old name
     where it stood for one country, say it as well. */
  function countryCode(name, countries) {
    var f = S.fold(name); if (COUNTRY_ALIAS[f]) return COUNTRY_ALIAS[f];
    var cc = ""; Object.keys(countries || {}).forEach(function (k) { if (!cc && S.fold(countries[k]) === f) cc = k; });
    if (!cc && (NATIONS[f] || f === "england")) cc = "GB";
    if (!cc && FORMER[f] && FORMER[f].cc.length === 1) cc = FORMER[f].cc[0];
    return cc;
  }
  /* «born in Hamilton New Zealand», with no comma: the same, where a place word stands before the two and the first is a place the Atlas knows by that name. Words
     that are only half of a longer name («New South Wales», «Western Samoa», «Mount Lebanon») are not a town. */
  var NOT_TOWN_END = /(?:^|\s)(?:north|south|east|west|northern|southern|eastern|western|central|new|british|french|dutch|portuguese|german|spanish|italian|belgian|american|upper|lower|equatorial|latin|inner|outer|little|great|old|mount|mt|saint|st|fort|port|lake|cape|republic|county|colonial|the|of)$/;
  function barePairs(text, countries, map) {
    var out = [], re = /\b(?:in|at|from|near|to|left)\s+(\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019-]+){1,5})/gu, m;
    while ((m = re.exec(String(text)))) {
      var w = m[1].split(/\s+/); if (countryCode(m[1], countries)) continue;
      for (var i = 1; i < w.length; i++) {
        var cc = "", n = w.length - i; for (; n >= 1 && !cc; n--) cc = countryCode(w.slice(i, i + n).join(" "), countries);
        if (!cc) continue;
        var town = S.fold(w.slice(0, i).join(" "));
        if (map[town] && !NOT_TOWN_END.test(town) && !countryCode(town, countries)) out.push({ town: town, cc: cc, bare: true });
        break;
      }
    }
    return out;
  }
  function pairsOf(text, countries, map) {
    var out = [], re = new RegExp("(" + SH_P + ")\\s*,\\s*(?=(" + SH_P + "))", "gu"), m;
    if (!countries) return out;
    while ((m = re.exec(String(text)))) {
      var w = m[2].split(" "), cc = "";
      for (var n = w.length; n >= 1 && !cc; n--) cc = countryCode(w.slice(0, n).join(" "), countries);
      if (cc && !countryCode(m[1], countries)) out.push({ town: S.fold(m[1]), cc: cc });
    }
    return map ? out.concat(barePairs(text, countries, map)) : out;
  }
  /* «Marion, Ohio», «Springfield, Illinois»: a town written before a US state is the namesake nearest that state, not the best documented one (Marion, North Carolina) */
  function stateRank(cands, text, ctx) {
    if (!ctx || !ctx.map) return cands;
    var tk = S.fold(String(text)).split(" ");
    cands.forEach(function (c) {
      if (c.country || !c.rows || c.rows.length < 2) return;
      var comma = new RegExp("(?:^|[^\\p{L}])" + c.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*,\\s*(\\p{Lu}[\\p{L}'\\u2019-]+(?:\\s\\p{Lu}[\\p{L}'\\u2019-]+)?)", "iu").exec(String(text));
      var st = comma ? S.fold(comma[1]) : ""; if (!st || !usStateWord(ctx, st)) return;
      var sr = ctx.map[st].filter(function (q) { return S.fold(q.n) === st && typeof q.y === "number" && typeof q.x === "number"; })[0]; if (!sr) return;
      var d = function (r) { return r.cc === "US" && typeof r.y === "number" ? Math.hypot(r.y - sr.y, (r.x - sr.x) * Math.cos(sr.y * Math.PI / 180)) : 1e9; };
      var bare = function (r) { return S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "").split(",")[0]); };
      if (c.rows.some(function (r) { return r.cc === "US" && S.fold(String(r.n)).slice(-st.length - 2) === ", " + st; })) return;   /* the Atlas already holds the town with its state in its name: that row stands */
      var us = c.rows.filter(function (r) { return r.cc === "US" && bare(r) === c.word; }); if (us.length < 2) return;   /* only places of exactly that name: «New Cleveland» is not a Cleveland */
      var best = us.slice().sort(function (a, b) { return d(a) - d(b); })[0];
      if (best !== c.rows[0] && d(best) < 3.5) c.rows = [best].concat(c.rows.filter(function (r) { return r !== best; }));
    });
    return cands;
  }
  function pairCountry(cands, text, ctx) {
    var pairs = pairsOf(text, ctx && ctx.countries, ctx && ctx.map); if (!pairs.length) return cands;
    cands.forEach(function (c) {
      var p = pairs.filter(function (x) { return x.town === c.word || x.town.slice(-c.word.length - 1) === " " + c.word; })[0]; if (!p || c.country) return;
      function rank(r) { return r.cc !== p.cc ? 2 : S.fold(String(r.n).replace(/\s*\([^)]*\)/g, "")) === c.word ? 0 : 1; }
      c.rows = c.rows.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return rank(a.r) - rank(b.r) || a.i - b.i; }).map(function (x) { return x.r; });
    });
    return cands;
  }
  /* A place written in the list, as a stop: the town if the Atlas or the gazetteer holds it (in the country written after it, if one is), else that country. */
  function shPlace(s, ctx) {
    if (!s || !ctx || !ctx.map) return null;
    var toks = S.fold(s).split(" ").filter(Boolean); if (!toks.length) return null;
    var own = Object.assign({}, ctx, { hintTokens: toks }), c = S.candidates(s, ctx.map, ctx.skip);
    c = pairCountry(withCountries(withCountryHints(c, toks, own), toks, own, {}), s, own);
    var want = pairsOf(s, ctx.countries)[0], town = S.fold(String(s).split(",")[0]);
    var hit = c.filter(function (x) { return !x.country && x.rows.length && (x.word === town) && (!want || x.rows[0].cc === want.cc); })[0] || (!want ? c.filter(function (x) { return x.rows.length; })[0] : null);
    var land = !hit && want ? c.filter(function (x) { return x.country && x.country === want.cc; })[0] : null;
    var x = hit || land; if (!x) return null;
    return { row: x.rows[0], alts: x.rows.slice(1, 6), word: x.word, country: !!x.country };
  }
  /* Fold the list into the reading: the person and the family as the record names them, the route in the order of the years, and everything doubtful marked so. */
  function applySheet(out, sh, ctx) {
    var n = sh.name, F0 = sh.from || {}, rel = sh.rel || out.rel || "ancestor";
    rel = REL_ALIAS[rel] || rel;
    var B = sh.born || {}, bornY = B.year != null ? B.year : null;
    var tries = [["believed", F0.believed], ["written", F0.parishWritten], ["birthplace", sh.birthplace || B.place], ["from", F0.main], ["area", sh.area]], origin = null, via = "";
    tries.forEach(function (x) { if (!origin && x[1]) { origin = shPlace(x[1], ctx); if (origin) via = x[0]; } });
    var route = [], self = { role: "self", rel: rel, name: n.recorded, given: n.given, surname: n.surname, events: [] };
    function stop(pl, role, said, year, died) {
      if (!pl) return;
      var last = route[route.length - 1];
      if (last && last.row.i === pl.row.i) { if (died) (last.ev = last.ev || []).push({ type: "died", year: year }); return; }
      route.push({ row: pl.row, alts: pl.alts, word: pl.word, role: role, said: said, age: bornY != null && year != null ? year - bornY : null, year: year, approx: false, yearTold: year != null, ev: died ? [{ type: "died", year: year }] : undefined });
    }
    if (origin) stop(origin, "origin", via === "birthplace" ? "born" : "from", via === "birthplace" ? bornY : null);
    function event(type, year, place, extra) { var pl = shPlace(place, ctx), e = Object.assign({ type: type, year: year, place: pl ? { row: pl.row, alts: pl.alts, word: pl.word } : null, text: pl ? "" : place || "" }, extra || {}); return { pl: pl, e: e }; }
    var later = [];
    sh.presence.forEach(function (x) { var v = event("lived", x.year, x.place, { said: "by", approx: true }); v.e.type = "told"; v.e.text = "In " + x.place + " by " + x.year; later.push({ y: x.year, o: 0, pl: v.pl, role: "lived", e: v.e }); });
    var wed = null; if (sh.married) { var w = event("married", sh.married.year, sh.married.place); wed = w.e; later.push({ y: sh.married.year, o: 1, pl: w.pl, role: "lived", said: "married", e: w.e }); }
    if (sh.died) { var d = event("died", sh.died.year, sh.died.place); later.push({ y: sh.died.year, o: 2, pl: d.pl, role: "move", said: "died", e: d.e, died: true }); }
    later.sort(function (a, b) { return a.y != null && b.y != null && a.y !== b.y ? a.y - b.y : a.o - b.o; });
    if (bornY != null) self.events.push({ type: "born", year: bornY, approx: !!B.approx || !!B.doubt, place: via === "birthplace" && origin ? { row: origin.row, alts: origin.alts, word: origin.word } : null });
    if (F0.said) {
      if (F0.written) self.events.push({ type: "told", text: "Origin as the record writes it: «" + F0.written + "»" });
      else self.events.push({ type: "told", text: "Origin as told: " + F0.said });
      if (F0.believed) self.events.push({ type: "told", text: (F0.by ? F0.by.charAt(0).toUpperCase() + F0.by.slice(1) + " believes" : "Suggested") + (F0.by ? " this is " : ": ") + F0.believed + " (not confirmed by a record)" });
    }
    if (sh.area && via !== "area") self.events.push({ type: "told", text: "The family places the origin in the " + sh.area + " area" });
    later.forEach(function (x) { self.events.push(x.e); stop(x.pl, x.role, x.said || "lived", x.y, x.died); });
    if (sh.literacy) self.events.push({ type: "told", text: "Told as unable to read or write: the spellings in the records are a clerk’s" });
    function person(role, nameO, label) {
      return { role: role, name: nameO.recorded, given: nameO.given, surname: nameO.surname, label: label || "", events: [], sheet: { recorded: nameO.recorded, sugGiven: nameO.sugGiven, sugSurname: nameO.sugSurname } };
    }
    self.sheet = { recorded: n.recorded, sugGiven: n.sugGiven, sugSurname: n.sugSurname, bornText: B.text || "", bornDoubt: B.doubt || "" };
    if (B.text) self.bornText = (B.text.replace(/^(?:born\s+)?/i, "")) + (B.doubt ? " (doubtful: " + B.doubt + ")" : "");
    var people = [self];
    [["father", sh.father], ["mother", sh.mother]].forEach(function (x) {
      if (!x[1]) return; var pe = person(x[0], x[1]);
      if (x[0] === "father" && !pe.surname && n.surname) { pe.surname = n.surname; pe.presumed = true; pe.sheet.sugSurname = pe.sheet.sugSurname.length ? pe.sheet.sugSurname : n.sugSurname.slice(); }
      people.push(pe);
    });
    var spName = sh.married && sh.married.spouse ? shName(sh.married.spouse, ctx) : null, spO = sh.spouse || spName;
    if (spO) { var sp = person("spouse", spO, sh.sex === "M" ? "wife" : sh.sex === "F" ? "husband" : ""); if (wed) sp.events.push(Object.assign({}, wed)); people.push(sp); }
    if (B.via && /son|daughter|child/.test(B.via)) people.push({ role: "child", ofSubject: true, unnamed: true, key: "K1", name: "", given: "", surname: "", sex: B.via === "son" ? "M" : B.via === "daughter" ? "F" : "", label: B.via, nameNote: "Not named. The birth date above comes from this " + B.via + "’s record", events: [] });
    (out.people || []).forEach(function (pe) { if (!/^(?:self|father|mother|spouse)$/.test(pe.role) && pe.name && !people.some(function (q) { return S.fold(q.name || "") === S.fold(pe.name); })) people.push(pe); });
    out.rel = rel; out.name = n.recorded; out.givenWord = n.given; out.surname = n.surname;
    var gv = null; [n.given].concat(n.sugGiven).forEach(function (g) { if (!gv && g && ctx.given) { var f = S.givenIn(g, ctx.given, null)[0]; if (f) gv = f; } });
    out.given = gv ? gv.row.canon : "";
    out.born = bornY; out.bornApprox = !!B.approx || !!B.doubt; out.left = null; out.endYear = sh.died && sh.died.year != null ? sh.died.year : null;
    out.route = route; out.stops = route; out.noRoute = !route.length; out.near = []; out.people = people;
    out.from = route[0] ? { row: route[0].row, alts: route[0].alts, word: route[0].word } : null;
    var end = route.length > 1 ? route[route.length - 1] : null; out.to = end ? { row: end.row, alts: end.alts, word: end.word } : null;
    var area = sh.area ? shPlace(sh.area, ctx) : null;
    var wp = F0.province || "";
    out.sheet = { recorded: n.recorded, given: n.given, surname: n.surname, sugGiven: n.sugGiven, sugSurname: n.sugSurname, father: sh.father, mother: sh.mother, spouse: spO ? spO.recorded : "",
      origin: { said: F0.said || "", written: F0.written || "", parishWritten: F0.parishWritten || "", province: wp, believed: F0.believed || "", by: F0.by || "", via: via }, area: sh.area || "", areaStop: area ? { row: area.row } : null,
      born: sh.born, presence: sh.presence, married: sh.married, died: sh.died, literacy: sh.literacy, errors: sh.errors, recordsFrom: sh.recordsFrom, asked: sh.asked, sex: sh.sex };
    return out;
  }

  /* The first of these first names that the catalogue holds: the record's own form first, then the writer's suggestions. */
  function givenOfAny(names, given) { for (var i = 0; i < names.length; i++) { var g = names[i] ? S.givenIn(names[i], given, null) : []; if (g.length) { g[0].used = names[i]; return g; } } return []; }
  /* The surnames the writer suggests, each once, never the one the record gives. */
  function suggestedSurnames(people) {
    var out = [];
    (people || []).forEach(function (pe) { ((pe.sheet && pe.sheet.sugSurname) || []).forEach(function (n) { if (out.length < 4 && out.indexOf(n) < 0 && S.fold(n) !== S.fold(pe.surname || "")) out.push(n); }); });
    return out;
  }
  /* A surname's spellings from the catalogue's published face (`fams` = surname-families.json rows) and the corpus row for the name (`row` from
     the /s/ shard: computed close spellings and the countries it is attested in). Nothing is invented: no family, no computed forms, says so. */
  function surnameBlock(name, fams, row) {
    var key = function (x) { return S.fold(x).replace(/ /g, ""); }, k = key(name), fam = null;
    (fams || []).forEach(function (f) { if (!fam && (key(f.name) === k || f.forms.some(function (m) { return key(m[0]) === k; }))) fam = f; });
    var by = { same: [], attested: [], rule: [], lead: [], "case-by-case": [] };
    if (fam) fam.forms.forEach(function (m) { if (by[m[1]]) by[m[1]].push(m[0]); });
    var comp = row && row.variants ? row.variants : [];
    return { name: name, family: fam ? { headline: fam.name, by: by, notSame: fam.notSame || [] } : null,
      spelling: comp.filter(function (v) { return v.how === "spelling"; }).map(function (v) { return v.n; }).slice(0, 8),
      sounds: comp.filter(function (v) { return v.how === "sounds"; }).map(function (v) { return v.n; }).slice(0, 8),
      countries: row && row.countries ? row.countries.map(function (c) { return c.cc; }).slice(0, 8) : [] };
  }

  /* SITES THAT KEEP A PAGE FOR EACH SURNAME, asked for by David («maybe we add a link to acta on last names?»): any directory row whose address takes the
     name ({surname}, or {SURNAME} where the site wants capitals) and whose countries touch `ccs` (on the story page, the countries of the story's places).
     A link only: the atlas reads nothing from them, and the name goes to that site when the reader clicks. lib/name-links.js is the surname page's copy of this rule and a test holds the two together. */
  function nameLinks(providers, name, ccs) {
    if (!name) return [];
    return (providers || []).filter(function (p) { return /\{(surname|SURNAME)\}/.test(p.deepLink || "") && (p.countries || []).some(function (c) { return (ccs || []).indexOf(c) > -1; }); })
      .map(function (p) { return { id: p.id, name: String(p.name).split(" \u2014 ")[0], url: p.deepLink.replace("{surname}", encodeURIComponent(name)).replace("{SURNAME}", encodeURIComponent(name.toUpperCase().replace(/\s+/g, "_"))) }; });
  }

  /* WHERE THE FAMILY'S NAMES ARE MOST COMMON, IN CROATIA. David: «in our plans/stories, show where these names feature most». `table` is /hr-surname-towns.json:
     the ten most common surnames of each town, municipality and county in the 2021 census, in rank order, with no numbers. So a rank is all that is said, and a name
     in no list is «in no top ten», never «not there». lib/hr-surname-towns.js is the built pages' copy of this lookup and a test holds the two together. */
  function censusKm(a, b, c, d) { var r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r, x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) * Math.sin(dn / 2); return 12742 * Math.asin(Math.sqrt(x)); }
  function censusLow(x) { return String(x || "").normalize("NFC").toLocaleLowerCase("hr"); }
  /* One name. The spelling typed is looked up first (accents count); only when no list holds it, and exactly one listed name differs from it by accents alone, is
     that one shown, and `as` says so. `home` = {lat, lon} to measure from, or null. */
  function censusWhere(table, name, home) {
    if (!table || !table.areas || !name) return null;
    var want = censusLow(name), listed = Object.create(null);
    table.areas.forEach(function (a) { a.s.forEach(function (n) { listed[censusLow(n)] = n; }); });
    var key = listed[want] ? want : "", as = "";
    if (!key) { var f = S.fold(name), same = Object.keys(listed).filter(function (k) { return S.fold(listed[k]) === f; }); if (same.length === 1) { key = same[0]; as = listed[key]; } }
    var out = { name: name, as: as, areas: [], counties: [], country: null, counted: null, below: false };
    if (key) table.areas.forEach(function (a) {
      var i = a.s.map(censusLow).indexOf(key); if (i < 0) return;
      if (a.k === "country") out.country = i + 1;
      else if (a.k === "county") out.counties.push({ n: a.n, rank: i + 1 });
      else out.areas.push({ n: a.n, county: a.c, kind: a.k, place: a.p || "", rank: i + 1, km: home && home.lat != null && a.y != null ? Math.max(1, Math.round(censusKm(home.lat, home.lon, a.y, a.x))) : null });
    });
    out.areas.sort(function (a, b) { return a.rank - b.rank || (a.km == null ? 1e9 : a.km) - (b.km == null ? 1e9 : b.km) || a.n.localeCompare(b.n, "hr"); });
    out.counties.sort(function (a, b) { return a.rank - b.rank || a.n.localeCompare(b.n, "hr"); });
    var spelt = censusLow(as || name), c = table.counted2011 || {}, hit = Object.keys(c).filter(function (k) { return censusLow(k) === spelt; })[0];
    if (hit) out.counted = c[hit]; else out.below = (table.below2011 || []).some(function (n) { return censusLow(n) === spelt; });
    return out;
  }
  /* The story's family surnames, each once, as typed: everyone's surname, and a wife's birth name. */
  function storySurnames(people) {
    var out = [], seen = Object.create(null);
    (people || []).forEach(function (pe) {
      [pe.surnameTyped, pe.maiden].forEach(function (n) { var k = censusLow(n); if (n && !seen[k]) { seen[k] = 1; out.push(n); } });
    });
    return out.slice(0, 6);
  }
  /* The place distances are measured from: where the story says the family was from (or the town it pins a far namesake to), if that is in Croatia; else the first
     Croatian place of the story; else none. */
  function censusHome(route, infos) {
    var stops = (route || []).filter(function (x) { return x && x.info; }), from = stops.filter(function (x) { return /^(born|origin|lived|father-from|mother-from|family)$/.test(x.role || ""); })[0] || stops[0];
    var pick = null;
    if (from) { var i = from.info, n = from.nearInfo; pick = n && n.lat != null && i.lat != null && censusKm(i.lat, i.lon, n.lat, n.lon) > 40 ? n : i; }
    if (!pick || pick.cc !== "HR" || pick.isCountry) pick = stops.map(function (x) { return x.info; }).concat(infos || []).filter(function (i) { return i.cc === "HR" && !i.isCountry && i.lat != null; })[0] || null;
    return pick && pick.lat != null ? { name: pick.name, lat: pick.lat, lon: pick.lon } : null;
  }
  /* Everything the story says about the table: each family name, and the ten commonest surnames of the towns and municipalities nearest the family's place. */
  function censusFor(table, people, route, infos) {
    if (!table || !(infos || []).some(function (i) { return i && i.cc === "HR"; })) return null;
    var home = censusHome(route, infos), rows = storySurnames(people).map(function (n) { return censusWhere(table, n, home); }).filter(Boolean);
    if (!rows.length) return null;
    var fam = rows.map(function (r) { return censusLow(r.as || r.name); });
    var around = !home ? [] : table.areas.filter(function (a) { return (a.k === "town" || a.k === "municipality") && a.y != null; })
      .map(function (a) { return { n: a.n, county: a.c, place: a.p || "", km: censusKm(home.lat, home.lon, a.y, a.x), names: a.s, family: a.s.filter(function (n) { return fam.indexOf(censusLow(n)) > -1; }) }; })
      .filter(function (a) { return a.km <= 30; }).sort(function (a, b) { return a.km - b.km; }).slice(0, 3).map(function (a) { a.km = Math.max(1, Math.round(a.km)); return a; });
    return { home: home, rows: rows, around: around, url: table.url, source: table.source, year: table.year };
  }
  function ordinal(n) { return n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || "th"); }
  function censusElsewhere(r) {
    if (r.counted != null) return "The 2011 census counted " + r.counted.toLocaleString("en-GB") + " people with it in all of Croatia.";
    return r.below ? "The 2011 census lookup answered that fewer than ten people had it, or none." : "";
  }

  /* WHICH LANGUAGES A CLERK WOULD HAVE USED, from where a person lived and when. David: «we can deduce which alternate spellings he would have based on who held the ground / the country
     of the time of his life, rather than throwing all languages up». A person born in Senj in 1951 was written in Croatian (Yugoslavia) and, in Sydney, in English; not in Latin, Italian or
     Hungarian, which Senj's registers used under other rulers. The language of the country as it is now is always included; the polity of each era the person was there adds the language its
     administration wrote (Austria-Hungary: German, and Hungarian for the Hungarian half); Latin is the language of Catholic registers until the 1940s. Everything not expected is kept, folded
     away, never dropped: a clerk can surprise. `stays` = [{info, from, to}] with from/to the years they were there (null when not told). Returns null when nothing can be said. */
  var NATIVE_LANG = { HR: ["croatian"], SI: ["slovene"], RS: ["serbian"], BA: ["croatian", "serbian"], ME: ["serbian"], MK: ["macedonian"], XK: ["albanian", "serbian"], BG: ["bulgarian"], GR: ["greek"], AL: ["albanian"], IT: ["italian"], SM: ["italian"], VA: ["italian", "latin"],
    AT: ["german"], DE: ["german"], LI: ["german"], HU: ["hungarian"], SK: ["slovak"], CZ: ["czech"], PL: ["polish"], RO: ["romanian"], MD: ["romanian", "russian"], UA: ["ukrainian"], BY: ["belarusian"], RU: ["russian"], LT: ["lithuanian"], LV: ["latvian"], EE: ["estonian"],
    FI: ["finnish", "swedish"], SE: ["swedish"], NO: ["norwegian"], DK: ["danish"], IS: ["icelandic"], FO: ["faroese"], NL: ["dutch"], BE: ["dutch", "french"], FR: ["french"], LU: ["french", "german"], CH: ["german", "french", "italian"], ES: ["spanish"], PT: ["portuguese"],
    MT: ["maltese"], TR: ["turkish"], IL: ["hebrew", "english"], GB: ["english"], IE: ["english", "irish"], US: ["english"], CA: ["english", "french"], AU: ["english"], NZ: ["english"], ZA: ["english", "afrikaans"], MX: ["spanish"], AR: ["spanish"], UY: ["spanish"],
    CL: ["spanish"], PE: ["spanish"], CO: ["spanish"], VE: ["spanish"], BO: ["spanish"], PY: ["spanish"], EC: ["spanish"], CU: ["spanish"], DO: ["spanish"], BR: ["portuguese"] };
  var POLITY_LANG = [[/austria|habsburg|austrian|k\.u\.k|imperial and royal/i, ["german"]], [/hungar/i, ["hungarian"]], [/ital|venice|venetian|veneto|fiume|dalmatia|fascis|savoy|piedmont/i, ["italian"]], [/venice|venetian/i, ["venetian"]],
    [/napoleon|illyria|french|france/i, ["french"]], [/german|prussia|reich|bavaria|saxony|wurttemberg|baden/i, ["german"]], [/russia|soviet|ussr|tsar/i, ["russian"]], [/ottoman|turk/i, ["turkish"]], [/polish|poland/i, ["polish"]], [/spanish|spain/i, ["spanish"]],
    [/portug/i, ["portuguese"]], [/british|england|english|united kingdom|dominion|crown colony|empire of india/i, ["english"]], [/dutch|netherlands/i, ["dutch"]], [/danish|denmark/i, ["danish"]], [/swedish|sweden/i, ["swedish"]]];
  function clerkLanguages(stays) {
    var keys = {}, notes = [], any = false;
    (stays || []).forEach(function (st) {
      var info = st && st.info; if (!info) return;
      var got = {}, from = st.from, to = st.to != null ? st.to : st.from;
      (NATIVE_LANG[info.cc] || []).forEach(function (l) { got[l] = 1; });
      var eras = info.eras || [];
      if (from != null) eras.forEach(function (e) { if (e.to > from && e.from <= to) POLITY_LANG.forEach(function (r) { if (r[0].test((e.polity || "") + " " + ((info.regimes && info.regimes[e.regime] && info.regimes[e.regime].label) || ""))) r[1].forEach(function (l) { got[l] = 1; }); }); });
      if (from == null || from < 1946) got.latin = 1;
      var ls = Object.keys(got); if (!ls.length) return;
      any = true; ls.forEach(function (l) { keys[l] = 1; });
      notes.push({ place: info.name, from: from, to: to, langs: ls });
    });
    return any ? { keys: keys, notes: notes } : null;
  }

  var api = { faithOf: faithOf, toYear: toYear, suggest: suggest, windows: windows, volumesFor: volumesFor, spansOf: spansOf, titleMisses: titleMisses, inYears: inYears, coverSay: coverSay, bookNeeds: bookNeeds, keyBooks: keyBooks, generationGroups: generationGroups, captionAt: captionAt, progress: progress, between: between,
              glossForeign: glossForeign, readFamily: readFamily, readTree: readTree, takesFamily: takesFamily, readMe: readMe, readEvents: readEvents, repairCase: repairCase, givenForms: givenForms, volLabel: volLabel, buildPlan: buildPlan, parseStory: parseStory, startFamily: startFamily, familyName: familyName, flagFor: flagFor, leaderAt: leaderAt, leadersBetween: leadersBetween, givenGroups: givenGroups, otherForms: otherForms, numberPeople: numberPeople, surnameBlock: surnameBlock, nameLinks: nameLinks, censusWhere: censusWhere, censusFor: censusFor, storySurnames: storySurnames, short: short, yearsIn: yearsIn,
              HOLDS: HOLDS, YEAR_MIN: YEAR_MIN, YEAR_MAX: YEAR_MAX, readLife: readLife, gazWants: gazWants, gazMerge: gazMerge, regionBox: regionBox, nearWords: nearWords, NEAR_KM: NEAR_KM, didYouMean: didYouMean, aliasMerge: aliasMerge, countryPoints: countryPoints, repairCase: repairCase, clerkLanguages: clerkLanguages };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.raStory = api;

  /* ---- loading, and the journey drawing (browser only) ------------------------------------------------------------------ */

  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }

  /* The Atlas's own files, fetched once: the place rows (as the search box loads them), the given-name catalogue, and per place its own
     file and region. `BASE` is the site root. */
  /* the reader's tap on another «X near Y»: the page that holds the card or the map hears it, remembers it and reads the story again */
  function nearPick(from, word, id) { if (from && from.dispatchEvent) from.dispatchEvent(new CustomEvent("ra-near-pick", { bubbles: true, detail: { word: word, id: id } })); }

  function createLoader(BASE, opts) {
    var data = null, loading = null, cache = Object.create(null);
    function getJSON(path) { if (cache[path]) return cache[path]; return (cache[path] = fetch(BASE + path).then(function (r) { if (!r.ok) throw new Error(path); return r.json(); }).catch(function (e) { delete cache[path]; throw e; })); }
    /* EVERY FILE THE READER NEEDS IS ASKED FOR AT ONCE. They were asked for one after another (the index, then its cells, then the quiet places, then the doubts,
       then the given names, then the aliases): six round trips in a row, which on a slow line is most of the wait. Only the cells have to follow the index, because
       the index names them. The same files, the same bytes and the same rows in the same order; only the waiting is shared. */
    var loadSay = null, filesIn = 0, filesAll = 0;
    function counted(p) { filesAll++; return p.then(function (v) { filesIn++; if (loadSay) loadSay(filesIn, filesAll); return v; }, function (e) { filesIn++; if (loadSay) loadSay(filesIn, filesAll); throw e; }); }
    function load() {
      if (data) return Promise.resolve(data);
      if (loading) return loading;
      var quietP = counted(getJSON("index-quiet.json")).catch(function () { return null; }), doubtP = counted(getJSON("place-doubt.json")).catch(function () { return {}; }),
        givenP = counted(getJSON("given-names.json")).catch(function () { return { rows: [] }; }), aliasP = counted(getJSON("place-aliases.json")).catch(function () { return null; }),
        pointsP = counted(getJSON("country-points.json")).catch(function () { return null; });
      loading = counted(getJSON("index.json")).then(function (d) {
        var rows = d.places.slice(), tail = d.tail && d.tail.cells ? Object.keys(d.tail.cells) : [];
        return Promise.all([Promise.all(tail.map(function (k) { return counted(getJSON(d.tail.dir + k + ".json")).then(function (c) { return c.places || []; }).catch(function () { return []; }); })), quietP, doubtP, givenP, aliasP, pointsP]).then(function (x) {
          x[0].forEach(function (cell) { rows = rows.concat(cell); });
          rows = rows.concat((x[1] && x[1].places) || []);
          var dq = x[2] || {}, g = x[3] || { rows: [] }, al = x[4], cp = x[5];
          rows.forEach(function (r) { if (dq[r.i]) r.dq = dq[r.i]; });
          var givenRows = g.rows || [], given = S.buildGiven(givenRows), map = S.buildMap(rows);
          if (al && al.aliases) aliasMerge(map, rows, al.aliases, given);
          if (cp && cp.countries) countryPoints(map, cp.countries);
          data = { rows: rows, countries: d.countries || {}, givenRows: givenRows, languages: g.languages || [], given: given, map: map, skip: Object.create(null) };
          return data;
        });
      }).catch(function (e) { loading = null; throw e; });
      return loading;
    }
    /* A place the story names that the Atlas's own list does not hold ("Gornji Rukavac", a village) may still be in the worldwide gazetteer, which
       the search box already reads. Only a name that follows in / at / from / near / to is looked up, so a surname is never taken for a village,
       and only an exact name (or one of its other names) counts. The rows found are added to the map the reader parses with. */
    var gazDone = Object.create(null), LOOKUP_MS = (opts && opts.lookupMs) || 8000;
    /* a lookup that does not come back in LOOKUP_MS (8 s) is given up on, and said so, instead of the reader waiting for it */
    function within(p, ms) {
      return new Promise(function (ok, fail) {
        var t = setTimeout(function () { fail({ timeout: true }); }, ms);
        p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); fail(e); });
      });
    }
    /* `onWord`, if given, is told as each name is looked up: {type: "look" | "found" | "fail", ph, n, timeout}. Each is told as soon as ITS file is in, so the page can show the
       first place while the slowest is still on its way. */
    function resolveMissing(text, onWord) {
      var say = typeof onWord === "function" ? onWord : function () {};
      return load().then(function (d) {
        var want = gazWants(text, d.map, d.given, d.countries).filter(function (w) { var k = w.ph + "|" + (w.ccs || []).join() + (w.near ? "|near" : ""); if (gazDone[k]) return false; gazDone[k] = 1; return true; });
        if (!want.length) return d;
        /* a name the Atlas does not hold may be a region (Dalmatia, Lika, the Banat): its names are asked for alongside the shards, only when there is such a name */
        var regionP = d.map["#region"] ? Promise.resolve(null) : within(getJSON("region-words.json"), LOOKUP_MS).then(function (rw) { regionBox(d.map, rw); }).catch(function () { return null; });
        if (!window.raShardKey) return regionP.then(function () { return d; });
        want.forEach(function (w) { say({ type: "look", ph: w.ph, near: !!w.near }); });
        var forget = function (w) { delete gazDone[w.ph + "|" + (w.ccs || []).join() + (w.near ? "|near" : "")]; };
        return within(getJSON("shards.json"), LOOKUP_MS).catch(function () { return {}; }).then(function (info) {
          return Promise.all(want.map(function (w) {
            var key = window.raShardKey(w.ph, info.g || {});
            if (!key) { say({ type: "found", ph: w.ph, n: 0 }); return null; }
            return within(getJSON("g/" + encodeURIComponent(key) + ".json"), LOOKUP_MS).then(function (rows) { say({ type: "found", ph: w.ph, n: gazMerge(d.map, w, rows) }); }).catch(function (e) { forget(w); say({ type: "fail", ph: w.ph, timeout: !!(e && e.timeout) }); return null; });
          }));
        }).then(function () { return regionP; }).then(function () { return d; });
      });
    }
    /* the first region whose outline holds the point and whose countries include the place's own: an outline is rough, so a neighbour's region is never taken */
    function regionAt(regions, lat, lon, cc) {
      if (lat == null || lon == null) return null;
      return (regions || []).filter(function (x) {
        var ring = x.ring, inside = false; if (!ring || (x.countries || []).indexOf(cc) < 0) return false;
        for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > lon) !== (ring[j][1] > lon) && lat < (ring[j][0] - ring[i][0]) * (lon - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside;
        return inside;
      })[0] || null;
    }
    function placeInfo(row) {
      var regionsP = getJSON("regions.json").catch(function () { return null; });
      return Promise.all([row.country || row.gaz ? Promise.resolve(null) : getJSON("p/" + encodeURIComponent(row.i) + ".json").catch(function () { return null; }), regionsP]).then(function (r) {
        var p = r[0], regs = r[1], region = p && regs ? regs.regions.filter(function (x) { return x.id === p.region; })[0] : null;
        if (!region && row.gaz && regs) region = regionAt(regs.regions, row.y, row.x, row.cc);
        return { row: row, p: p, name: row.n.replace(/\s*\(([^)]*)\)/, function (m, x) { return S.fold(x) === S.fold(row.n.replace(/\s*\([^)]*\)/, "")) ? "" : m; }), lat: p ? p.lat : row.y, lon: p ? p.lon : row.x, cc: row.cc, countryName: (data.countries[row.cc] || row.cc || ""),
          older: p ? (p.names || []).map(function (n) { return n.n; }) : [], named: p && p.named ? p.named : [], cols: p ? p.collections || [] : [],
          eras: region ? region.eras : null, regimes: regs ? regs.regimes : null, region: region, href: row.gaz ? BASE + "?q=" + encodeURIComponent(row.n) : BASE + "place/" + encodeURIComponent(row.i) + "/" };
      });
    }
    /* Everything a plan needs for one parsed story: both places with their files, the sources of the arrival country, the events. */
    /* NO SURNAME FILE FOR A WORD THAT CANNOT BE ONE (the list is shard-key.js's): a role, a pronoun, a preposition, a number, a verb of the story; and a word typed in
       lower case that is an ordinary English word (then, born, county, a month) unless it is written with a capital or follows a name. «my» asked for /s/myg. */
    function notSurname(name, f) {
      var lower = String(name) === String(name).toLowerCase(), words = String(f).split(" ").filter(Boolean), nl = typeof window !== "undefined" && window.raNeverLookup;
      if (!words.length) return true;
      if (nl && words.every(function (w) { return nl(w, !lower); })) return true;   /* written with a capital, only a pronoun, an article or a number is turned away */
      return lower && words.every(function (w) { return !!(STOP[w] || COMMON[w] || NUMW[w] || MONTHS[w]); });
    }
    function surname(name) {
      if (!name) return Promise.resolve(null);
      var fold = window.raFold || S.fold, f = fold(name);
      var shard = notSurname(name, f) ? Promise.resolve(null) : getJSON("shards.json").catch(function () { return {}; }).then(function (info) {
        if (!window.raShardKey) return null;
        var key = window.raShardKey(f, info.s || {});
        return key ? getJSON("s/" + encodeURIComponent(key) + ".json").then(function (rows) { return rows.filter(function (r) { return fold(r.n) === f; })[0] || null; }).catch(function () { return null; }) : null;
      });
      return Promise.all([getJSON("surname-families.json").catch(function () { return { rows: [] }; }), shard]).then(function (r) { return surnameBlock(name, r[0].rows, r[1]); });
    }
    function gather(parsed) {
      var route = parsed.noRoute ? [] : parsed.route && parsed.route.length ? parsed.route : [parsed.from, parsed.to].filter(Boolean).map(function (x, i) { return { row: x.row, alts: x.alts || [], word: x.word, role: i ? "move" : "origin", age: null, year: null, approx: false }; });
      if (!parsed.people && (parsed.name || parsed.given)) parsed = Object.assign({}, parsed, { people: [{ role: "self", rel: parsed.rel, name: parsed.name, given: parsed.givenWord || parsed.given, surname: parsed.surname }] });
      var anc = (parsed.stops || []).filter(function (x) { return /-from$/.test(x.role); });
      var rowsNeeded = [], seenRow = Object.create(null);
      function need(row) { if (row && !seenRow[row.i]) { seenRow[row.i] = 1; rowsNeeded.push(row); } }
      if (parsed.from) need(parsed.from.row); if (parsed.to) need(parsed.to.row);
      route.forEach(function (x) { need(x.row); }); anc.forEach(function (x) { need(x.row); });
      (parsed.kin || []).forEach(function (k) { k.stops.forEach(function (x) { need(x.row); }); });
      if (parsed.sheet && parsed.sheet.areaStop) need(parsed.sheet.areaStop.row);
      (parsed.people || []).forEach(function (pe) { (pe.events || []).forEach(function (e) { if (e.place) need(e.place.row); }); });
      /* the places an «X near Y» choice was made between, and Y itself: only for a choice the reading actually uses */
      var near = (parsed.near || []).filter(function (n) { return seenRow[n.pick]; });
      var cardRows = rowsNeeded.slice();   /* the places a card may be drawn for: each gets its neighbours */
      near.forEach(function (n) { need(n.anchor); cardRows.push(n.anchor); n.options.forEach(function (o) { need(o.row); }); });
      return load().then(function () {
        var people = (parsed.people || []).filter(function (x) { return x.given || x.surname || x.me || x.unnamed; });
        return Promise.all([Promise.all(rowsNeeded.map(function (r) { return placeInfo(r); })),
          getJSON("providers.json").catch(function () { return { providers: [] }; }), getJSON("mortality.json").catch(function () { return null; }),
          getJSON("flag-map.json").catch(function () { return null; }), getJSON("leaders.json").catch(function () { return null; }),
          Promise.all(people.map(function (pe) { return pe.surname ? surname(pe.surname).catch(function () { return null; }) : Promise.resolve(null); })), Promise.resolve(people),
          rowsNeeded.some(function (x) { return x.cc === "HR"; }) ? getJSON("hr-surname-towns.json").catch(function () { return null; }) : Promise.resolve(null),
          Promise.all(suggestedSurnames(people).map(function (n) { return surname(n).catch(function () { return null; }); }))]);
      }).then(function (r) {
        var carded = Object.create(null); cardRows.forEach(function (row) { carded[row.i] = 1; });
        return Promise.all(r[0].filter(function (i) { return carded[i.row.i]; }).map(function (i) {
          var keep = Object.create(null); near.forEach(function (n) { if (n.pick === i.row.i) keep[n.anchor.i] = 1; });
          return Promise.all(S.neighbours(data.rows, i, keep).map(function (x) { return placeInfo(x.row).then(function (ni) { return { info: ni, km: x.km, books: x.books, doubt: x.doubt }; }); })).then(function (list) { i.neigh = list; });
        })).then(function () { return r; });
      }).then(function (r) {
        var infos = Object.create(null); r[0].forEach(function (i) { infos[i.row.i] = i; });
        var provs = r[1].providers || [], pname = Object.create(null), fm = r[3] && r[3].f, lead = r[4] && r[4].countries;
        provs.forEach(function (x) { pname[x.id] = x.name; });
        var slugOf = Object.create(null); if (r[3] && r[3].slug) Object.keys(r[3].slug).forEach(function (sl) { slugOf[r[3].slug[sl]] = sl; });
        r[0].forEach(function (i) { i.flagSlug = slugOf[i.cc] || ""; });
        r[0].forEach(function (i) { i.provs = provs.filter(function (x) { return (x.countries || []).indexOf(i.cc) > -1 && (!x.serves || !!S.serves && S.serves(x, i)); }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }); i.pname = pname; i.world = provs.filter(function (x) { return (x.countries || []).indexOf("*") > -1; }); i.flagRows = fm ? S.nationFlags(fm[String(i.cc || "").toUpperCase()], i.cc, i.region && i.region.id, i.name) : null; i.leaders = lead ? lead[String(i.cc || "").toUpperCase()] : null; });
        r[0].forEach(function (i) {
          i.isCountry = !!i.row.country || (!!i.countryName && S.fold(i.name) === S.fold(i.countryName));
          /* a country has no neighbourhood: what is near its middle says nothing. It carries the places in it that hold books, with their years. */
          if (i.isCountry) { i.neigh = []; i.holds = data.rows.filter(function (x) { return x.cc === i.cc && !x.country && x.c > 0 && x.s; }); }
        });
        var from = parsed.from ? infos[parsed.from.row.i] : null, to = parsed.to ? infos[parsed.to.row.i] : null;
        var facts = { faith: parsed.faith || "", told: toldYears(parsed), dated: datedFacts(parsed), rel: parsed.rel, name: parsed.name, siblings: parsed.siblings || [], groupNotes: parsed.sideNotes || [], godparents: parsed.godparents || [], teller: parsed.teller || "", holds: parsed.holds, holdsAll: parsed.holdsAll, left: parsed.left, born: parsed.born, from: from, to: to, base: BASE,
          providers: to ? provs.filter(function (p) { return (p.countries || []).indexOf(to.cc) > -1; }) : (from ? provs.filter(function (p) { return (p.countries || []).indexOf(from.cc) > -1; }) : []),
          given: parsed.given && data.given ? (parsed.sheet ? givenOfAny([parsed.givenWord].concat(parsed.sheet.sugGiven), data.given) : S.givenIn(parsed.givenWord || parsed.given, data.given, null)) : [],
          searched: parsed.searched || [], sheet: parsed.sheet ? Object.assign({}, parsed.sheet, { areaStop: undefined, areaInfo: parsed.sheet.areaStop ? infos[parsed.sheet.areaStop.row.i] : null }) : null,
          route: route.map(function (x) { return { info: infos[x.row.i], age: x.age, year: x.year, until: x.until != null ? x.until : null, approx: x.approx, yearTold: x.yearTold, role: x.role, said: x.said, nat: x.nat, country: x.country, ev: x.ev, nearInfo: x.nearTo && x.nearTo.row ? infos[x.nearTo.row.i] : undefined, alts: (x.alts || []).slice(0, 3).map(function (r) { return { n: r.n, cc: r.cc }; }) }; }),
          bornApprox: !!parsed.bornApprox, endYear: parsed.endYear != null ? parsed.endYear : null,
          kin: (parsed.kin || []).map(function (k) { return { key: k.key, keys: k.keys || null, name: k.name, label: k.label, stops: k.stops.filter(function (x) { return infos[x.row.i]; }).map(function (x) { return { info: infos[x.row.i], year: x.year, until: x.until != null ? x.until : null, role: x.role, said: x.said, nat: x.nat, ev: x.ev }; }) }; }).filter(function (k) { return k.stops.length; }),
          ancestors: anc.map(function (x) { return { info: infos[x.row.i], who: x.role === "mother-from" ? "mother" : "father" }; }),
          near: near.map(function (n) { return { word: n.word, anchor: infos[n.anchor.i], pick: n.pick, auto: n.auto, level: n.level, byReader: n.byReader, searched: n.searched, options: n.options.map(function (o) { return { info: infos[o.row.i], km: o.km, dir: o.dir }; }) }; }) };
        var labels = {}; (data.languages || []).forEach(function (l) { labels[l.key] = l.label; });
        /* where, and when, each person lived: the story's own route for the person asked about; the family's place (or the start of the route) around that person's birth for the rest */
        var bornY = parsed.born != null ? parsed.born : null;
        function yr(x) { return x.year != null ? x.year : (bornY != null && x.age != null ? bornY + x.age : null); }
        var routeStays = route.map(function (x, k) { var y = yr(x), nx = route[k + 1], ny = nx ? yr(nx) : null, to = ny != null ? ny : (k === 0 && parsed.left != null ? parsed.left : (k === route.length - 1 && parsed.endYear != null ? parsed.endYear : y)); return { info: infos[x.row.i], from: y, to: to }; }).filter(function (z) { return z.info; });
        function staysOf(pe) {
          if (pe.role === "self") return routeStays;
          var inf = pe.place && infos[pe.place.row.i], around = bornY != null ? [bornY - 40, bornY + 10] : [null, null];
          if (inf) return [{ info: inf, from: around[0], to: around[1] }];
          return routeStays.length ? [{ info: routeStays[0].info, from: around[0], to: around[1] }] : [];
        }
        var out = r[6].map(function (pe, i) {
          var gr = pe.given && data.given ? (pe.sheet ? givenOfAny([pe.given].concat(pe.sheet.sugGiven), data.given) : S.givenIn(pe.given, data.given, null)) : [];
          return { role: pe.role, rel: pe.rel, name: pe.name, given: gr.length ? { canon: gr[0].row.canon, typed: gr[0].used || pe.given, groups: givenGroups(gr[0].row, labels) } : (pe.given ? { canon: "", typed: pe.given, groups: [] } : null),
            langs: clerkLanguages(staysOf(pe)), surname: r[5][i] && Object.assign(r[5][i], { links: nameLinks(provs, pe.surname, r[0].map(function (x) { return x.cc; })) }), surnameTyped: pe.surname, maiden: pe.maiden || "", married: pe.married || "", occupation: pe.occupation || "", counts: pe.counts || null, told: !!pe.told, presumed: !!pe.presumed, bornText: pe.bornText || "", parentSide: pe.parentSide || "", me: !!pe.me, sought: !!pe.sought, key: pe.key, ofSubject: !!pe.ofSubject, nameNote: pe.nameNote || "", place: pe.place && infos[pe.place.row.i] ? infos[pe.place.row.i].name : "", placeNat: pe.place && pe.place.nat || "", placeSaid: pe.place && pe.place.said || "", placeNear: pe.place && pe.place.nearTo && pe.place.nearTo.row && infos[pe.place.nearTo.row.i] ? infos[pe.place.nearTo.row.i].name.replace(/\s*\(area\)$/, "") : "", sheet: pe.sheet || null, label: pe.label || "", side: pe.side || "", up: !!pe.up,
            events: (pe.events || []).map(function (e) { var inf = e.place && infos[e.place.row.i]; if (e.type === "told") return { type: "told", text: e.text }; return { type: e.type, said: e.said || "", year: e.year, approx: !!e.approx, place: inf ? inf.name : (e.place ? e.place.word : e.text ? e.text + " (not among the Atlas's places)" : ""), country: inf ? inf.countryName : "", cause: e.cause || "" }; }) };
        });
        var sug = suggestedSurnames(r[6]), links = r[0].map(function (x) { return x.cc; });
        var suggested = sug.map(function (n, i) { return r[8][i] && Object.assign(r[8][i], { links: nameLinks(provs, n, links) }); }).filter(Boolean);
        facts.suggestedSurnames = sug;
        var censused = out.concat(sug.map(function (n) { return { surnameTyped: n }; }));
        return { facts: facts, plan: buildPlan(facts), mort: r[2], names: { people: out, suggested: suggested, census: censusFor(r[7], censused, facts.route, r[0]) }, people: out, others: parsed.others || [], life: parsed.life || null };
      });
    }
    return { getJSON: getJSON, load: load, loaded: function () { return data; }, watchLoad: function (fn) { loadSay = fn; if (fn && filesAll) fn(filesIn, filesAll); }, resolveMissing: resolveMissing, placeInfo: placeInfo, gather: gather, surname: surname };
  }

  /* The journey: a year slider, play button and captions for who held each place in each year, a still list of what changed, and a
     dashed line with a moving dot on a map. `o.els` = {cap, slider, yearOut, play, moments, time, mapBox}; `o.getMap()` resolves to
     {L, map}, so the page's own map or the home map can host it; `o.pad` is the room to leave round the places (the drawer). */
  /* THE EVENTS ON THE JOURNEY MAP, AS SMALL, SLOW ANIMATIONS. David: «could it show some of the events like war, genocide, pandemic as little animations on the map?». The area of
     each event that covers a place in the story is drawn in a colour for its kind and moves in a way that suits it: a war's edge marches, an epidemic breathes and drifts in
     dots, a famine slowly fades, a genocide or massacre glows slowly and does not move its edge. A war or epidemic with a small area also sends out a soft ring from its centre.
     These are mass deaths, so nothing flashes, shakes or counts: slow, low, and a legend names what is on the map in the year shown. A button hides them all. Under
     «reduce motion» they are still, not gone. Only the events whose area covers a place in the story's years are drawn, as before; nothing is placed that the Atlas does not hold. */
  var EVC = { war: "#b3452e", genocide: "#7b1f1f", epidemic: "#8e3f78", famine: "#a8741a", massacre: "#8a2a2a", atrocity: "#6b2d3a", displacement: "#4f6b7a" };
  var EV_CSS = ".ev-t-war{--c:#b3452e}.ev-t-genocide{--c:#7b1f1f}.ev-t-epidemic{--c:#8e3f78}.ev-t-famine{--c:#a8741a}.ev-t-massacre{--c:#8a2a2a}.ev-t-atrocity{--c:#6b2d3a}.ev-t-displacement{--c:#4f6b7a}" +
    ".ev-pg{transition:fill-opacity .6s ease,stroke-opacity .6s ease}" +
    ".ev-pg.ev-on{animation:evBreath 3.4s ease-in-out infinite}" +
    ".ev-pg.ev-t-war.ev-on{stroke-dasharray:7 6;animation:evBreath 2.6s ease-in-out infinite,evMarch 1.6s linear infinite}" +
    ".ev-pg.ev-t-epidemic.ev-on{stroke-dasharray:1 8;stroke-linecap:round;stroke-width:3;animation:evBreath 3.8s ease-in-out infinite,evMarch 6s linear infinite}" +
    ".ev-pg.ev-t-famine.ev-on{animation:evWilt 6s ease-in-out infinite}" +
    ".ev-pg.ev-t-genocide.ev-on,.ev-pg.ev-t-massacre.ev-on,.ev-pg.ev-t-atrocity.ev-on{animation:evBreath 6s ease-in-out infinite}" +
    ".ev-pg.ev-t-displacement.ev-on{stroke-dasharray:2 9;stroke-linecap:round;animation:evBreath 4s ease-in-out infinite,evMarch 5s linear infinite}" +
    "@keyframes evBreath{0%,100%{fill-opacity:.05}50%{fill-opacity:.24}}@keyframes evWilt{0%{fill-opacity:.26}100%{fill-opacity:.03}}@keyframes evMarch{to{stroke-dashoffset:-28}}" +
    ".ev-rip{display:block;width:0;height:0}.ev-rip b{position:absolute;left:-34px;top:-34px;width:68px;height:68px;border-radius:50%;border:2px solid var(--c);opacity:0;pointer-events:none}" +
    ".ev-rip.ev-halo b:nth-child(2){display:none}.ev-rip.ev-halo.ev-on b{border-width:3px;animation:evHalo 5.5s ease-in-out infinite}@keyframes evHalo{0%,100%{transform:scale(.5);opacity:.3}50%{transform:scale(.85);opacity:.6}}" +
    ".ev-rip.ev-on b{animation:evRip 3.2s ease-out infinite}.ev-rip.ev-on b:nth-child(2){animation-delay:1.6s}@keyframes evRip{0%{transform:scale(.15);opacity:.6}100%{transform:scale(1.7);opacity:0}}" +
    ".ev-leg{position:absolute;left:10px;bottom:24px;z-index:800;max-width:min(80%,440px);display:flex;flex-direction:column;gap:5px;align-items:flex-start;pointer-events:none;font:13px/1.35 system-ui,sans-serif}" +
    ".ev-leg .ev-row{background:rgba(255,255,255,.93);color:#1c2630;border:1px solid rgba(0,0,0,.12);border-left:4px solid var(--c);border-radius:6px;padding:4px 9px;box-shadow:0 1px 4px rgba(0,0,0,.12);animation:evIn .6s ease both}" +
    ".ev-leg .ev-row b{font-weight:700}.ev-leg .ev-row i{font-style:normal;opacity:.75}" +
    ".ev-leg .ev-btn{pointer-events:auto;font:inherit;font-size:12px;padding:2px 9px;border-radius:999px;border:1px solid rgba(0,0,0,.25);background:rgba(255,255,255,.93);color:#1c2630;cursor:pointer}" +
    "@keyframes evIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}" +
    "@media (prefers-reduced-motion:reduce){.ev-pg.ev-on{animation:none!important;fill-opacity:.14}.ev-rip.ev-on b,.ev-leg .ev-row{animation:none!important}.ev-rip.ev-on b{opacity:.35;transform:scale(.8)}}";
  function ensureEvStyle() {
    if (typeof document === "undefined" || document.getElementById("ev-style")) return;
    var st = document.createElement("style"); st.id = "ev-style"; st.textContent = EV_CSS; document.head.appendChild(st);
  }
  function createJourney(o) {
    var E = o.els, layers = null, stopPlay = null, askEl = null, told = null;
    var reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    var BASE = (o.base || document.documentElement.getAttribute("data-base") || "/").replace(/\/?$/, "/");
    var TYPE = {}; /* event type -> label, from mortality.json `types` */
    function typeLabel(t) { return (TYPE[t] || t).replace(/ \(as the cited.*$/, "").replace(/^./, function (c) { return c.toUpperCase(); }); }
    function evHere(mort, info, y0, y1) {
      if (!mort || !info || info.lat == null || y0 == null) return [];
      return S.eventsAt(mort.events, info.lat, info.lon, Math.round((y0 + y1) / 2), Math.ceil((y1 - y0) / 2) + 1);
    }
    /* One place at one time: who held it, its flag, the head of state of today's country, anything terrible nearby. `year` is null when
       the story gave no way to date it; `evs` are the events near the place across the whole life. */
    function line(info, year, evs, prefix, ageText) {
      var d = el("div", null, "lf-capline");
      if (year == null) {
        d.append(el("div", (prefix || "") + info.name + (ageText ? ", " + ageText : "") + (told ? ": no year is told for living here. The place card shows who held the ground in your story's years." : ": add a birth year to see who held the ground, the flag and what was going on."), "lf-caphead"));
        return d;
      }
      var c = captionAt(info, year), fl = flagFor(info, year), slim = !!o.slim;   /* slim: leaders and events are told on the page's «Their times» shelf */
      if (fl) { var im = el("img", null, "lf-flag"); im.src = BASE + "fl/" + encodeURIComponent(fl) + ".svg"; im.alt = "Flag from the Atlas's flag history of today's " + info.countryName + ", " + year; im.title = "From the flag history of today's " + info.countryName + " in " + year + ". The place may have been under another state: see the line beside it."; im.width = 36; im.height = 24; im.loading = "lazy"; d.append(im); }
      var head = el("div", null, "lf-caphead");
      head.append(el("b", (prefix || "") + info.name + ", " + year + (ageText ? " (" + ageText + ")" : "") + ": "), document.createTextNode(c.polity ? "under " + c.polity : "no era table"));
      if (c.regime) head.append(el("span", " (" + c.regime + ")", "lf-regime"));
      d.append(head);
      if (c.tracked && c.filedUnder.length) d.append(el("div", "Records of this period: " + c.filedUnder.join(", "), "lf-filed"));
      if (!c.tracked && c.note) d.append(el("div", c.note, "lf-filed"));
      if (slim) return d;
      var ld = leaderAt(info.leaders, year);
      if (ld) d.append(el("div", "Head of state of today's " + info.countryName + ": " + ld[0] + " (" + ld[2] + (ld[3] == null ? " on" : "–" + ld[3]) + ")", "lf-filed lf-leader"));
      else if (info.leaders) d.append(el("div", "The Atlas names no head of state of today's " + info.countryName + " for " + year + "; look at who held the ground, above.", "lf-filed lf-leader"));
      (evs || []).filter(function (e) { return e.f - 1 <= year && year <= e.t + 1; }).slice(0, 3).forEach(function (e) {
        var n = el("div", null, "lf-now lf-now-" + e.ty); n.append(el("b", typeLabel(e.ty) + " in the area, " + e.f + (e.t !== e.f ? "–" + e.t : "") + ": "), document.createTextNode(e.n));
        d.append(n);
      });
      return d;
    }
    function clear() { if (stopPlay) stopPlay(); if (layers) { if (layers.map && layers.tidy) layers.map.off("moveend zoomend", layers.tidy); layers.group.remove(); if (layers.legend) layers.legend.remove(); layers = null; } if (askEl) askEl.hidden = true; }

    /* The stops with a time each: years when the story gives a birth year or dates, else ages, else none. */
    function timeline(f) {
      var route = (f.route && f.route.length ? f.route : [f.from && { info: f.from }, f.to && { info: f.to }].filter(Boolean)).filter(function (x) { return x.info; });
      if (!route.length) return { mode: "none", stops: [] };
      var withYear = route.some(function (x) { return x.year != null; }), withAge = route.some(function (x) { return x.age != null; });
      if (withYear) {
        /* the years the story gave stand; a place with none sits between its neighbours', before the first at the birth (or a generation earlier), after the last a year apiece, and is marked as a guess */
        var ts = route.map(function (x) { return x.year != null ? x.year : null; }), guess = ts.map(function (t) { return t == null; });
        for (var i2 = 0; i2 < ts.length; i2++) {
          if (ts[i2] != null) continue;
          var a2 = i2 - 1; while (a2 >= 0 && ts[a2] == null) a2--;
          var b2 = i2 + 1; while (b2 < ts.length && ts[b2] == null) b2++;
          if (a2 >= 0 && b2 < ts.length) ts[i2] = Math.round(ts[a2] + (ts[b2] - ts[a2]) * (i2 - a2) / (b2 - a2));
          else if (a2 >= 0) ts[i2] = ts[a2] + (i2 - a2);
          else ts[i2] = f.born != null ? f.born : ts[b2] - 25;
        }
        return { mode: "year", stops: route.map(function (x, i) { return { info: x.info, t: ts[i], age: x.age, approx: x.approx || guess[i], guess: guess[i], role: x.role, nat: x.nat }; }) };
      }
      if (withAge && f.born == null && f.left == null) return { mode: "age", stops: route.filter(function (x) { return x.age != null; }).map(function (x) { return { info: x.info, t: x.age, age: x.age, approx: x.approx, role: x.role, nat: x.nat }; }) };
      if (f.left != null && route.length) {
        var y0 = f.born != null ? f.born : f.left - 25;
        return { mode: "year", stops: route.length === 1 ? [{ info: route[0].info, t: y0 }] : route.map(function (x, i) { return { info: x.info, t: i === 0 ? y0 : (i === route.length - 1 ? f.left : Math.round(y0 + (f.left - y0) * i / (route.length - 1))), age: x.age, approx: x.approx, role: x.role, nat: x.nat }; }), left: f.left };
      }
      /* no year and no age told: the places still play, one after another in the order the story gave them, with no year claimed */
      if (route.length > 1) return { mode: "order", stops: route.map(function (x, i) { return { info: x.info, t: i * 6, age: null, role: x.role, nat: x.nat }; }) };
      return { mode: "none", stops: route.map(function (x) { return { info: x.info, t: null, age: x.age, role: x.role, nat: x.nat }; }) };
    }
    /* Where they are at time t: the stop they have reached, and the point between stops when they are on the way. */
    function along(stops, t) {
      var idx = 0;
      for (var i = 0; i < stops.length; i++) if (t >= stops[i].t) idx = i;
      var a = stops[idx], b = stops[idx + 1], pt = a.info.lat != null ? [a.info.lat, a.info.lon] : null, moving = false;
      if (b && a.info.lat != null && b.info.lat != null) {
        var tr = Math.min(2, Math.max(.6, (b.t - a.t) / 4)), k = (t - (b.t - tr)) / tr;
        if (k > 0 && k < 1) { pt = between([a.info.lat, a.info.lon], [b.info.lat, b.info.lon], k); moving = true; }
      }
      return { idx: idx, pt: pt, moving: moving };
    }
    function ageWord(st) { return st.age == null ? "" : (st.approx ? "sometime near age " : "age ") + st.age; }

    /* A story about the family told through one relative (\"my father was from Senj. He moved to Botswana...\") has no route of its own: the person it follows
       is a relative, and the relative's places are what should play. The one with the longest journey becomes the route; the others stay as they were. */
    function asTraveller(f) {
      if ((f.route && f.route.length) || f.from || f.to) return f;
      var ks = (f.kin || []).filter(function (k) { return k.stops && k.stops.filter(function (x) { return x.info; }).length > 1; });
      if (!ks.length) return f;
      ks.sort(function (a, b) { return b.stops.length - a.stops.length; });
      var k = ks[0], route = k.stops.filter(function (x) { return x.info; }).map(function (x) { return { info: x.info, age: null, year: x.year != null ? x.year : null, approx: !!x.approx, role: x.role, nat: x.nat }; });
      return Object.assign({}, f, { route: route, kin: f.kin.filter(function (x) { return x !== k; }) });
    }

    function draw(f, mort, names) {
      clear();
      told = f.told || null;
      f = asTraveller(f);
      var tl = timeline(f), stops = tl.stops, anc = (f.ancestors || []).filter(function (x) { return x.info; });
      /* the others in the family who travel too: each pin appears at its year, so the story plays the ancestry first, then the person's own journey */
      var kin = (f.kin || []).map(function (k) { return { name: k.name, label: k.label, stops: k.stops.filter(function (x) { return x.info; }) }; }).filter(function (k) { return k.stops.length; }), kinMarks = [];
      var legs = [], stopMarks = [], mortPgs = [], curT = null, legKey = "", evShow = true;
      try { evShow = sessionStorage.getItem("ra-journey-events") !== "0"; } catch (e) { evShow = true; }
      function kinTag(k) { return ((k.label ? k.label + " " : "") + (k.name || "")).trim() || "Family"; }
      var can = stops.length > 0 && tl.mode !== "none" && (stops.length > 1 || tl.mode === "year");
      if (E.time) E.time.hidden = !can;
      if (E.mapBox) E.mapBox.hidden = !(stops.length || anc.length || kin.length);
      E.moments.textContent = ""; E.cap.textContent = "";
      TYPE = (mort && mort.types) || {};
      if (!askEl && (o.askBox || E.cap.parentNode)) { askEl = el("form", null, "lf-askyear"); askEl.hidden = true; if (o.askBox) o.askBox.append(askEl); else E.cap.parentNode.insertBefore(askEl, E.cap); }
      if (askEl) {
        askEl.textContent = ""; askEl.hidden = tl.mode !== "age";
        if (tl.mode === "age") {
          var inp = el("input"); inp.type = "text"; inp.inputMode = "numeric"; inp.maxLength = 4; inp.placeholder = "e.g. 1920"; inp.setAttribute("aria-label", "The year they were born, about");
          var go = el("button", "Show the years"); go.type = "submit";
          askEl.append(el("label", "Do you know about what year they were born? "), inp, go, el("span", " Their ages are used until you do.", "lf-filed"));
          askEl.onsubmit = function (ev) { ev.preventDefault(); var y = toYear(inp.value); if (y != null && o.onBorn) o.onBorn(y); else inp.setCustomValidity && inp.focus(); };
        }
      }
      if (!stops.length && !anc.length && !kin.length) { E.cap.textContent = "Say where they started and where they arrived to see the journey."; return Promise.resolve(); }
      var t0 = null, t1 = null;
      if (can) {
        t0 = stops[0].t; t1 = stops[stops.length - 1].t + (tl.mode === "age" ? 4 : tl.mode === "order" ? 3 : 10);
        if (tl.mode === "year") {
          t1 = Math.min(t1, YEAR_MAX); if (tl.left != null) t1 = Math.min(tl.left + 12, YEAR_MAX);
          var ky = []; kin.forEach(function (k) { k.stops.forEach(function (x) { if (x.year != null) ky.push(x.year); }); });
          if (ky.length) t0 = Math.min(t0, Math.min.apply(null, ky));
          if (f.endYear != null) t1 = Math.min(f.endYear + 1, YEAR_MAX);
        }
      }
      var evFor = [];
      stops.concat(anc).forEach(function (st) { var inf = st.info; if (!inf.__ev) inf.__ev = null; });
      kin.forEach(function (k) { k.stops.forEach(function (st) { st.info.__ev = st.info.__ev || null; }); });
      function evs(info) { return tl.mode === "year" && t0 != null ? evHere(mort, info, t0, t1) : []; }
      var evMap = new Map(); stops.concat(anc).forEach(function (st) { if (!evMap.has(st.info)) evMap.set(st.info, evs(st.info)); });
      kin.forEach(function (k) { k.stops.forEach(function (st) { if (!evMap.has(st.info)) evMap.set(st.info, evs(st.info)); }); });

      /* each event's area moves while the year shown is inside its years; the legend names those, at most three, newest to oldest as the years run */
      function paintEvents(t) {
        var act = [];
        mortPgs.forEach(function (m) {
          var on = t != null && t >= m.f && t <= m.t, show = on && evShow;
          var p = m.pg.getElement && m.pg.getElement(), r = m.rip && m.rip.getElement && m.rip.getElement();
          if (p && p.classList) p.classList.toggle("ev-on", show);
          if (r && r.classList) r.classList.toggle("ev-on", show);
          m.pg.setStyle({ opacity: show ? .8 : (evShow ? .2 : 0), fillOpacity: show ? .08 : 0 });
          if (show) act.push(m);
        });
        if (!layers || !layers.legend) return;
        var key = evShow + "|" + act.map(function (m) { return m.ev.id || m.ev.n; }).join(",");
        if (key === legKey) return; legKey = key;
        var lg = layers.legend; lg.textContent = "";
        if (!mortPgs.length) return;
        act.slice(0, 3).forEach(function (m) {
          var row = el("div", null, "ev-row ev-t-" + m.ev.ty);
          row.append(el("b", m.ev.f + (m.ev.t !== m.ev.f ? "\u2013" + m.ev.t : "") + " "), document.createTextNode(typeLabel(m.ev.ty) + " \u00b7 "), el("i", m.ev.n));
          lg.append(row);
        });
        var btn = el("button", evShow ? "Hide events" : "Show events", "ev-btn"); btn.type = "button";
        btn.setAttribute("aria-pressed", evShow ? "true" : "false");
        btn.addEventListener("click", function () { evShow = !evShow; try { sessionStorage.setItem("ra-journey-events", evShow ? "1" : "0"); } catch (e) { /* the choice lasts this page */ } legKey = ""; paintEvents(curT); });
        lg.append(btn);
      }

      function setT(t) {
        E.cap.textContent = "";
        var at = stops.length ? along(stops, t) : { idx: 0, pt: null, moving: false }, cur = stops[at.idx];
        var begun = !stops.length || tl.mode !== "year" || t >= stops[0].t;   /* before the person's own first place, only the family before them is on the map */
        legs.forEach(function (lg) {
          if (tl.mode === "year" && t >= lg.t0 && t < lg.t1) E.cap.append(line(lg.k.stops[0].info, t, evMap.get(lg.k.stops[0].info), kinTag(lg.k) + ", on the way to " + lg.to.name + " (the route was not told; this is a straight line), ", ""));
        });
        kin.forEach(function (k) {
          var cs = null; k.stops.forEach(function (x) { if (x.year == null || x.year <= t) cs = x; });
          if (legs.some(function (lg) { return lg.k === k && t >= lg.t0 && t < lg.t1; })) return;
          if (cs && tl.mode === "year") E.cap.append(line(cs.info, t, evMap.get(cs.info), kinTag(k) + ", ", cs.role === "born" && cs.year != null ? "born here in " + cs.year : cs.role === "origin" ? "from here" : ""));
        });
        if (cur && begun) {
          var ye = tl.mode === "year" ? t : null;
          E.cap.append(line(cur.info, ye, evMap.get(cur.info), at.moving ? "On the way from " : "", tl.mode === "age" ? "age " + t : (cur.guess ? "year not told, placed between the years that were" : f.born != null ? "age " + (t - f.born) : "")));
          if (at.moving && stops[at.idx + 1]) E.cap.append(el("div", "…to " + stops[at.idx + 1].info.name + (stops[at.idx + 1].age != null ? " (" + ageWord(stops[at.idx + 1]) + ")" : ""), "lf-filed"));
        }
        anc.forEach(function (x) { E.cap.append(line(x.info, tl.mode === "year" ? t : null, evMap.get(x.info), "His " + x.who + "'s family, ", "")); });
        if (E.slider) E.slider.value = String(t);
        if (E.yearOut) E.yearOut.textContent = tl.mode === "age" ? "age " + t : tl.mode === "order" ? (stops.length ? "Stop " + (at.idx + 1) + " of " + stops.length : "") : String(t);
        if (E.slider) E.slider.setAttribute("aria-valuetext", (tl.mode === "age" ? "age " : "") + (tl.mode === "order" ? "stop " + (at.idx + 1) + " of " + stops.length : t) + (cur ? ". " + (at.moving ? "On the way" : "At " + cur.info.name) : ""));
        legs.forEach(function (lg) {
          var kk = Math.min(1, Math.max(0, (t - lg.t0) / Math.max(1, lg.t1 - lg.t0))), pt = between(lg.a, lg.b, kk), on = t >= lg.t0;
          lg.dot.setLatLng(pt); lg.dot.setStyle({ opacity: on ? 1 : 0, fillOpacity: on ? 1 : 0 }); lg.line.setStyle({ opacity: on ? .55 : .12 });
        });
        stopMarks.forEach(function (m) { var on = m.t == null || t >= m.t, tp = m.ly.getTooltip(); m.ly.setStyle({ opacity: on ? 1 : .3, fillOpacity: on ? 1 : .3 }); if (tp && tp.setOpacity) tp.setOpacity(on ? 1 : .35); });
        curT = t; paintEvents(t);
        kinMarks.forEach(function (m) { var on = m.t == null || t >= m.t, tp = m.ly.getTooltip(); m.ly.setStyle({ opacity: on ? 1 : .3, fillOpacity: on ? 1 : .3 }); if (tp && tp.setOpacity) tp.setOpacity(on ? 1 : .35); });
        if (layers && layers.dot) layers.dot.setStyle({ opacity: begun ? 1 : 0, fillOpacity: begun ? 1 : 0 });
        if (layers && layers.dot && at.pt) {
          layers.dot.setLatLng(at.pt);
          var pts = []; for (var i = 0; i <= at.idx; i++) if (stops[i].info.lat != null) pts.push([stops[i].info.lat, stops[i].info.lon]);
          pts.push(at.pt); layers.line.setLatLngs(pts);
        }
      }
      if (can) {
        E.slider.min = String(t0); E.slider.max = String(t1); setT(t0);
        E.slider.oninput = function () { if (stopPlay) stopPlay(); setT(Number(E.slider.value)); };
        var raf = null;
        stopPlay = function () { if (raf) cancelAnimationFrame(raf); raf = null; if (E.play) E.play.textContent = "▶ Play"; if (typeof document !== "undefined") document.body.classList.remove("fd2-playing"); };
        if (!E.hearsOthers && typeof document !== "undefined") { E.hearsOthers = true; document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("fd2-playing") && stopPlay) stopPlay(); }); document.addEventListener("ra-playback", function (e) { if (e.detail && e.detail.who !== "story" && stopPlay) stopPlay(); }); }
        if (E.play) {
          E.play.hidden = reduce;
          E.play.onclick = function () {
            if (raf) { stopPlay(); return; }
            try { document.dispatchEvent(new CustomEvent("ra-playback", { detail: { who: "story" } })); } catch (e) { /* not in a page */ }
            E.play.textContent = "❚❚ Pause";
            /* PLAY CLEARS THE MAP (David, 26 Dec 2026: «when pushing play all should hide until stopped»): the panels, the places pane, the shelf and the map's buttons fade out, the bar with Pause stays; Esc or Pause brings them back */
            if (typeof document !== "undefined") document.body.classList.add("fd2-playing");
            var from = Number(E.slider.value) >= t1 ? t0 : Number(E.slider.value), ts0 = null, span = (t1 - from) * (tl.mode === "age" ? 260 : tl.mode === "order" ? 280 : 450);
            function tick(ts) { if (ts0 == null) ts0 = ts; var k = Math.min(1, (ts - ts0) / span); setT(Math.round(from + (t1 - from) * k)); if (k < 1) raf = requestAnimationFrame(tick); else stopPlay(); }
            raf = requestAnimationFrame(tick);
          };
        }
      } else {
        var ty = tl.mode === "year" && stops.length ? stops[0].t : null;
        stops.slice(0, 4).forEach(function (st) { E.cap.append(line(st.info, ty, evMap.get(st.info), "", ageWord(st))); });
        anc.forEach(function (x) { E.cap.append(line(x.info, ty, evMap.get(x.info), "His " + x.who + "'s family, ", "")); });
      }

      /* the setting: who held the ground and when it changed, what was going on, who led. The story page draws its map and its setting apart (o.setting "map" and
         "shelf"): the map follows one person, the shelf stays with the whole family, and the shelf leaves the lists each place already gives. */
      if (tl.mode === "year" && t0 != null && o.setting !== "map") {
        var mid = Math.round((t0 + t1) / 2), half = Math.ceil((t1 - t0) / 2) + 1, items = [], seenInfo = new Set();
        stops.concat(anc).forEach(function (st) {
          var info = st.info; if (seenInfo.has(info)) return; seenInfo.add(info);
          S.aroundYear(info.eras || [], [], mid, half).forEach(function (x) { if (x.y >= t0 - 1 && x.y <= t1 + 1) items.push({ y: x.y, t: info.name + ": " + x.title }); });
        });
        items.sort(function (p, q) { return p.y - q.y; });
        if (items.length && o.setting !== "shelf") {
          E.moments.append(el("h4", "Who held the ground, and when it changed"));
          var ul = el("ul"); items.slice(0, 8).forEach(function (x) { var li = el("li"); li.append(el("b", x.y + " "), x.t); ul.append(li); });
          E.moments.append(ul);
        }
        var seen = Object.create(null), evl = [];
        stops.concat(anc).forEach(function (st) { (evMap.get(st.info) || []).forEach(function (e) { if (seen[e.id]) return; seen[e.id] = 1; evl.push({ e: e, where: st.info.name }); }); });
        /* «nearby» and «in the wider world» read side by side, two columns, and stack on a phone */
        var duo = el("div", null, "lf-duo"), colA = el("div", null, "lf-col"), colB = el("div", null, "lf-col");
        if (evl.length && o.setting !== "shelf") {
          colA.append(el("h4", "What was going on: epidemics, famines, wars and mass deaths nearby"));
          var ue = el("ul", null, "lf-events");
          evl.slice(0, 8).forEach(function (x) {
            var li = el("li", null, "lf-ev lf-ev-" + x.e.ty), t = x.e.toll && x.e.toll.text ? " " + short(x.e.toll.text, 160) : "";
            li.append(el("b", x.e.f + (x.e.t !== x.e.f ? "–" + x.e.t : "") + " "), el("span", typeLabel(x.e.ty), "lf-tag"), document.createTextNode(" " + x.e.n + " (near " + x.where + "). " + short(x.e.says, 200) + t));
            if (x.e.open) li.append(el("div", "Disputed: " + short(x.e.open, 160), "lf-filed"));
            ue.append(li);
          });
          colA.append(ue);
        }
        /* An event that has no area (the Second World War, a pandemic) belongs to every place and so to none on a map: it is said once, for the years of the story. */
        var wide = ((mort && mort.events) || []).filter(function (e) { return e.g && e.f <= t1 && e.t >= t0 && !seen[e.id]; });
        if (wide.length) {
          colB.append(el("h4", "In the wider world in those years"));
          var uw = el("ul", null, "lf-events");
          wide.slice(0, 4).forEach(function (e) {
            var li = el("li", null, "lf-ev lf-ev-" + e.ty);
            li.append(el("b", e.f + (e.t !== e.f ? "\u2013" + e.t : "") + " "), el("span", typeLabel(e.ty), "lf-tag"), document.createTextNode(" " + e.n + ". " + short(e.says, 200) + (e.toll && e.toll.text ? " " + short(e.toll.text, 160) : "")));
            uw.append(li);
          });
          colB.append(uw);
        }
        if (colA.childNodes.length) duo.append(colA); if (colB.childNodes.length) duo.append(colB);
        if (duo.childNodes.length) { if (duo.childNodes.length === 1) duo.className = "lf-duo lf-duo-one"; E.moments.append(duo); }
        var seenCc = Object.create(null);
        stops.concat(anc).forEach(function (st) {
          var info = st.info; if (!info.leaders || seenCc[info.cc]) return; seenCc[info.cc] = 1;
          var ls = leadersBetween(info.leaders, t0, t1);
          if (o.setting !== "shelf") ls = ls.slice(0, 8);   /* the shelf names them all: the map's caption no longer says who led in the year shown */
          if (!ls.length) { E.moments.append(el("p", "The Atlas names no head of state of today's " + info.countryName + " for those years: that is silence in Wikidata, not a country without one.", "lf-filed")); return; }
          E.moments.append(el("h4", "Leaders of today's " + info.countryName + " in those years"));
          var ul2 = el("ul"); ls.forEach(function (r) { var li = el("li"); li.append(el("b", r[2] + (r[3] == null ? " on " : "–" + r[3] + " ")), r[0]); ul2.append(li); });
          E.moments.append(ul2);
        });
        if (items.length || evl.length || wide.length) E.moments.append(el("p", "This is the setting, not a fact about them: the events are those whose area covers the place in those years, and the leaders are those of the country as it is drawn today.", "cap"));
      }

      return o.getMap().then(function (m) {
        var L = m.L, map = m.map, pts = [];
        function tipOf(label, name) { var n = el("span", null, "lf-tipin"); n.append(el("b", label), el("span", name)); return n; }
        try { map.getCenter(); } catch (e) { map.setView([30, 0], 2, { animate: false }); } /* a new map has no view yet: flyTo needs one, and drawn pins are projected from it */
        map.invalidateSize({ animate: false });
        var g = L.layerGroup().addTo(map);
        stops.forEach(function (st, i) {
          var info = st.info; if (info.lat == null) return;
          var first = i === 0, last = i === stops.length - 1 && stops.length > 1;
          var label = first ? (st.role === "born" ? "Born" : st.nat ? "Nationality" : "Started") : (st.age != null ? (st.approx ? "About age " : "Age ") + st.age : last ? "Arrived" : "Then");
          var sly = L.circleMarker([info.lat, info.lon], { radius: 8, weight: 3, color: "#fff", fillColor: first ? "#b3452e" : "#1f5c6b", fillOpacity: 1 })
            .bindTooltip(tipOf(label, info.name), { permanent: true, direction: "right", offset: [6, 0], className: "lf-tip" }).addTo(g);
          if (tl.mode === "year" && kin.length) stopMarks.push({ ly: sly, t: st.t });
          pts.push([info.lat, info.lon]);
        });
        anc.forEach(function (x) {
          var info = x.info; if (info.lat == null) return;
          L.circleMarker([info.lat, info.lon], { radius: 6, weight: 2, color: "#7a7a7a", fillColor: "#fff", fillOpacity: 1, dashArray: "2 3" })
            .bindTooltip(tipOf("His " + x.who + "'s family", info.name), { permanent: true, direction: "right", offset: [4, 0], className: "lf-tip lf-tip-anc" }).addTo(g);
          pts.push([info.lat, info.lon]);
        });
        kin.forEach(function (k) {
          var kp = [];
          k.stops.forEach(function (st) {
            var info = st.info; if (info.lat == null) return;
            var ly = L.circleMarker([info.lat, info.lon], { radius: 6, weight: 2, color: "#7a7a7a", fillColor: "#fff", fillOpacity: 1, dashArray: "2 3" })
              .bindTooltip(tipOf(kinTag(k) + (st.role === "born" ? ", born" : st.role === "origin" ? ", from" : ""), info.name + (st.year != null ? " " + st.year : "")), { permanent: true, direction: "right", offset: [4, 0], className: "lf-tip lf-tip-anc" }).addTo(g);
            kinMarks.push({ ly: ly, t: st.year }); kp.push([info.lat, info.lon]); pts.push([info.lat, info.lon]);
          });
          if (kp.length > 1) L.polyline(kp, { color: "#7a7a7a", weight: 1.5, dashArray: "2 5", opacity: .6, className: "lf-way" }).addTo(g);
        });
        /* A parent whose only place is where they were born: draw them to where the person starts, between their coming of age and the
           person's own first year, as a dotted straight line, and say in the caption that the route was not told. */
        if (tl.mode === "year" && stops.length && stops[0].info.lat != null) {
          var dest = stops[0], arrive = dest.t;
          kin.forEach(function (k) {
            var st0 = k.stops[0];
            if (k.stops.length !== 1 || st0.role !== "born" || st0.year == null || st0.info === dest.info || st0.info.lat == null || arrive == null || arrive <= st0.year + 1) return;
            var t0 = Math.max(st0.year + 18, arrive - 8), a = [st0.info.lat, st0.info.lon], b = [dest.info.lat, dest.info.lon];
            var ln = L.polyline([a, b], { color: "#7a7a7a", weight: 1.5, dashArray: "1 6", opacity: .12, className: "lf-way" }).addTo(g);
            var dt = L.circleMarker(a, { radius: 5, weight: 2, color: "#7a7a7a", fillColor: "#fff", fillOpacity: 0, opacity: 0 }).addTo(g);
            legs.push({ k: k, a: a, b: b, t0: t0, t1: arrive, to: dest.info, line: ln, dot: dt });
          });
        }
        layers = { group: g };
        ensureEvStyle();
        if (E.mapBox && E.mapBox.appendChild) { var lgEl = el("div", null, "ev-leg"); lgEl.setAttribute("aria-hidden", "true"); layers.legend = lgEl; E.mapBox.appendChild(lgEl); if (L.DomEvent) L.DomEvent.disableClickPropagation(lgEl); }
        /* the mass-mortality events (epidemics, famines, wars, genocides) of the countries in the story, as black outlines, and only those of the
           years the story gives: a story with no year draws none, and says so */
        var yrs = [];
        stops.forEach(function (st) { if (tl.mode === "year" && st.t != null) yrs.push(st.t); });
        kin.forEach(function (k) { k.stops.forEach(function (st) { if (st.year != null) yrs.push(st.year); }); });
        if (f.born != null) yrs.push(f.born); if (f.endYear != null) yrs.push(f.endYear);
        if (mort && mort.events && yrs.length) {
          var y0 = Math.min.apply(null, yrs), y1 = Math.max.apply(null, yrs), pts = [], seenEv = Object.create(null);
          /* the years the map PLAYS, not only the years the story names: the list under the map («What was going on») already reads from the start of the timeline to its end, and the map must show the same events */
          if (can && t0 != null && t1 != null && tl.mode === "year") { y0 = Math.min(y0, t0); y1 = Math.max(y1, t1); }
          function addPt(i) { if (i && i.lat != null) pts.push(i); }
          stops.concat(anc).forEach(function (st) { addPt(st.info); });
          kin.forEach(function (k) { k.stops.forEach(function (st) { addPt(st.info); }); });
          /* an event is shown when its area covers one of the story's places, in the story's years: not every event of the country */
          pts.forEach(function (i) {
            S.eventsAt(mort.events, i.lat, i.lon, (y0 + y1) / 2, (y1 - y0) / 2).forEach(function (ev) {
              if (seenEv[ev.id || ev.n] || !ev.poly || !ev.poly.length) return; seenEv[ev.id || ev.n] = 1;
              var evc = EVC[ev.ty] || "#444444";
              var pg = L.polygon(ev.poly, { className: "ev-pg ev-t-" + ev.ty, color: evc, weight: 1.6, opacity: .2, fillColor: evc, fillOpacity: 0, dashArray: "3 5" }).addTo(g);
              pg.bindTooltip(ev.f + (ev.t !== ev.f ? "\u2013" + ev.t : "") + " " + typeLabel(ev.ty) + ": " + ev.n + " (covers " + i.name + ")", { sticky: true, className: "lf-mort-tip" });
              if (pg.bringToBack) pg.bringToBack();
              /* a marker at the centre only where the area is small enough for a centre to mean a place (a siege, a bombing, a camp), never for a country or a continent: a ring that spreads for a war or an epidemic, one slow halo that does not spread for a genocide, massacre or atrocity. It keeps its size at any zoom, so a small area is still seen on a map framed on a whole journey. */
              var rip = null, bb = pg.getBounds && pg.getBounds();
              if (ev.at && ev.at.length === 2 && (ev.ty === "war" || ev.ty === "epidemic" || ev.ty === "genocide" || ev.ty === "massacre" || ev.ty === "atrocity") && bb && (bb.getNorth() - bb.getSouth()) < 12 && (bb.getEast() - bb.getWest()) < 20)
                rip = L.marker(ev.at, { interactive: false, keyboard: false, icon: L.divIcon({ className: "ev-rip ev-t-" + ev.ty + (ev.ty === "war" || ev.ty === "epidemic" ? "" : " ev-halo"), iconSize: [0, 0], html: "<b></b><b></b>" }) }).addTo(g);
              mortPgs.push({ pg: pg, f: ev.f, t: ev.t, ev: ev, rip: rip });
            });
          });
          if (can) setT(Number(E.slider.value)); else paintEvents(null);
        } else if (mort && mort.events) E.moments.append(el("p", f.told ? "No year is told for living at these places, so no mass-mortality outlines are drawn on this map. Each place card lists the events of the story's years." : "Give a year, even a rough one, and the mass-mortality events of those years in these countries are drawn here as black outlines.", "lf-filed"));
        var rp = stops.filter(function (st) { return st.info.lat != null; }).map(function (st) { return [st.info.lat, st.info.lon]; });
        if (rp.length > 1) {
          L.polyline(rp, { color: "#7a7a7a", weight: 2, dashArray: "4 6", opacity: .7, className: "lf-way" }).addTo(g);
          layers.line = L.polyline([rp[0], rp[0]], { color: "#b3452e", weight: 3, className: "lf-walked" }).addTo(g);
          layers.dot = L.circleMarker(rp[0], { radius: 6, weight: 2, color: "#fff", fillColor: "#16222a", fillOpacity: 1 }).addTo(g);
          if (can) setT(Number(E.slider.value));
        }
        /* «X near Y» on the map: a dashed line from the X taken to Y with its length, and each X set aside as a ring that one tap takes instead */
        var nearOn = false;
        (f.near || []).forEach(function (n) {
          var a = n.anchor, w = nearWords(n), c = w.chosen.info; if (!a || a.lat == null || c.lat == null) return;
          var col = w.unsure ? "#a8741a" : "#1f5c6b"; nearOn = true;
          L.polyline([[c.lat, c.lon], [a.lat, a.lon]], { color: col, weight: 2.5, dashArray: "7 5", interactive: false, className: w.unsure ? "lf-nearline lf-unsure" : "lf-nearline" }).addTo(g);
          L.circleMarker([(c.lat + a.lat) / 2, (c.lon + a.lon) / 2], { radius: 0, weight: 0, opacity: 0, fillOpacity: 0, interactive: false })
            .bindTooltip(tipOf(kmText(w.chosen.km), (w.unsure ? "check: " : "") + "from " + a.name), { permanent: true, direction: "right", offset: [4, 0], className: "lf-tip lf-tip-anc lf-tip-near" }).addTo(g);
          pts.push([c.lat, c.lon], [a.lat, a.lon]);
          w.others.forEach(function (x) {
            var i = x.o.info; if (i.lat == null) return;
            var loud = w.unsure && x.close, m = L.circleMarker([i.lat, i.lon], { radius: 8, weight: loud ? 3 : 2, color: loud ? "#a8741a" : "#6b7780", fillColor: "#fff", fillOpacity: .85, dashArray: "3 3", bubblingMouseEvents: false })
              .bindTooltip(tipOf((loud ? "Or this one? " : "Set aside: ") + i.name, x.where + " \u00b7 tap to use"), { permanent: loud, interactive: true, direction: "right", offset: [6, 0], className: "lf-tip lf-tip-anc lf-tip-near" }).addTo(g);
            m.on("click", function () { nearPick(E.mapBox, n.word, x.id); });
            if (x.o.km <= 150) pts.push([i.lat, i.lon]);
          });
        });
        var pad = o.pad || {};
        /* Tidy the labels: every one sits to the right of its pin (to the left where the pin is near the right edge), then any that
           land on another are moved down a little, and all are kept inside the map and above whatever the page puts along its bottom. */
        var tips = [];
        g.eachLayer(function (ly) { if (ly.getTooltip && ly.getTooltip()) tips.push(ly); });
        function tidy() {
          var box = map.getContainer(), W = box.clientWidth, H = box.clientHeight, floor = H - Math.max(10, ((pad.br && pad.br[1]) || 60) - 30), items = [];
          tips.forEach(function (ly) {
            var tp = ly.getTooltip(), elx = tp && tp.getElement(); if (!elx) return;
            var pt = map.latLngToContainerPoint(ly.getLatLng()), left = pt.x > W * 0.62, dir = left ? "left" : "right";
            if (tp.options.direction !== dir) { tp.options.direction = dir; tp.options.offset = L.point(left ? -6 : 6, 0); tp.update && tp.update(); }
            elx.style.marginTop = "0px";
            items.push({ e: elx, ly: ly });
          });
          items.forEach(function (it) { var r = it.e.getBoundingClientRect(), b = box.getBoundingClientRect(); it.top = r.top - b.top; it.h = r.height; it.l = r.left - b.left; it.r = r.right - b.left; it.dy = 0; });
          items.sort(function (a, b) { return a.top - b.top; });
          for (var i = 0; i < items.length; i++) {
            for (var j = 0; j < i; j++) {
              var a = items[j], c = items[i];
              if (c.l < a.r + 4 && a.l < c.r + 4 && c.top + c.dy < a.top + a.dy + a.h + 4 && a.top + a.dy < c.top + c.dy + c.h + 4) c.dy = a.top + a.dy + a.h + 4 - c.top;
            }
            var over = items[i].top + items[i].dy + items[i].h - floor; if (over > 0) items[i].dy = Math.max(-items[i].top + 4, items[i].dy - over);
          }
          items.forEach(function (it) { it.e.style.marginTop = Math.round(it.dy) + "px"; });
        }
        layers.tidy = tidy; layers.map = map; map.on("moveend zoomend", tidy);
        if (pts.length > 1) map.flyToBounds ? map.flyToBounds(L.latLngBounds(pts), { paddingTopLeft: pad.tl || [70, 50], paddingBottomRight: pad.br || [110, 60], duration: reduce ? 0 : 1.6, maxZoom: nearOn ? 9 : 7 }) : map.fitBounds(L.latLngBounds(pts));
        else if (pts.length) map.setView(pts[0], 8);
        /* the page may have been sliding or hidden when the map was made: measure again, and make the drawn pins project from the final view */
        setTimeout(function () { map.invalidateSize({ animate: false }); }, 60);
        setTimeout(function () { map.invalidateSize({ animate: false }); map.fire("moveend"); tidy(); }, reduce ? 150 : 1900);
      }).catch(function (e) { if (window.console) console.warn("The journey map did not draw:", e); if (E.mapBox) E.mapBox.setAttribute("data-failed", "1"); });
    }

    /* The report, place by place: for every place in the story, who held the ground in the year they were there, and where to search
       for what happened there (birth, leaving, living, arriving). Everything named is in the Atlas's own data for that place and
       country; where it holds nothing the card says so. `node.items` is what "Start the research family" may mark as planned. */
    var KINDS = [["b", "Births and baptisms"], ["m", "Marriages"], ["d", "Burials and deaths"]];
    /* `opts.shelves` (the story page): the page takes the cards apart and files each sub-block on a shelf (data-shelf), so every list is given whole (no «and N more»)
       and each event says what happened. Other pages draw the cards as they are. */
    function stopsBlock(f, mort, people, opts) {
      var shelves = !!(opts && opts.shelves);
      function onShelf(node, shelf) { if (node) node.setAttribute("data-shelf", shelf); return node; }
      TYPE = (mort && mort.types) || {};
      var route = (f.route && f.route.length ? f.route : [f.from && { info: f.from, role: "origin" }, f.to && { info: f.to, role: "move" }].filter(Boolean)).filter(function (x) { return x.info; });
      var anc = (f.ancestors || []).filter(function (x) { return x.info; }), box = el("div", null, "lf-stops"), items = [], n = 0, base = f.base || "/";
      box.items = items;
      function yearOf(x) { return x.year != null ? x.year : (f.born != null && x.age != null ? f.born + x.age : null); }
      function when(x, y) { return (x.age != null ? (x.approx ? "about age " : "age ") + x.age : "") + (x.age != null && y != null ? ", " : "") + (y != null ? (x.approx && !x.yearTold ? "about " : "") + y : ""); }
      /* one plain line per source: the name, then «kind · access» in small grey, then (if we know one) an envelope to write to it. David: «reduce space waste, align
         font sizes/colours, add the email add here if we know them». */
      function mailSvg() {
        var NS = "http://www.w3.org/2000/svg", v = document.createElementNS(NS, "svg"), r = document.createElementNS(NS, "rect"), pa = document.createElementNS(NS, "path");
        [["viewBox", "0 0 20 20"], ["width", "15"], ["height", "15"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.5"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"]].forEach(function (x) { v.setAttribute(x[0], x[1]); });
        [["x", "2.5"], ["y", "4.5"], ["width", "15"], ["height", "11"], ["rx", "1.8"]].forEach(function (x) { r.setAttribute(x[0], x[1]); }); pa.setAttribute("d", "M3.2 6.2L10 11l6.8-4.8");
        v.append(r, pa); return v;
      }
      var MAIL_WHY = { answered: "It has answered a letter from our research.", delivered: "A letter was delivered here; no reply is recorded.", listed: "Listed by the institution itself.", unverified: "Found in a third-party listing: confirm it on the institution's own page first.", wikidata: "From the institution's Wikidata entry." };
      function mailLink(p) {
        var em = p && p.em; if (!em || !em.length) return null;
        var a = el("a", null, "lf-mail lf-mail-" + em[0][1]), tip = "Write to " + p.name + ": " + em.map(function (x) { return x[0] + (x[2] ? " (" + x[2] + ")" : ""); }).join(" \u00b7 ") + ". " + (MAIL_WHY[em[0][1]] || "");
        a.href = "mailto:" + em[0][0]; a.title = tip; a.setAttribute("aria-label", tip); a.append(mailSvg()); return a;
      }
      /* the pencil beside the envelope: a letter to this institution, drafted on My research from a plain template, kept there, never sent from here */
      function penLink(p) {
        if (!p || !p.id || !p.em || !p.em.length) return null;
        var NS = "http://www.w3.org/2000/svg", v = document.createElementNS(NS, "svg"), a = el("a", null, "lf-mail lf-pen"), tip = "Draft a letter to " + p.name + ". It is kept in My research; nothing is sent from the Atlas.";
        [["viewBox", "0 0 20 20"], ["width", "15"], ["height", "15"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.5"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"]].forEach(function (x) { v.setAttribute(x[0], x[1]); });
        ["M13.5 3.8l2.7 2.7L7 15.7l-3.6.9.9-3.6z", "M12 5.3l2.7 2.7"].forEach(function (d) { var pa = document.createElementNS(NS, "path"); pa.setAttribute("d", d); v.append(pa); });
        a.href = (document.documentElement.getAttribute("data-base") || "/").replace(/\/?$/, "/") + "my-research/?errand=" + encodeURIComponent(p.id) + "#mr-errands";
        a.title = tip; a.setAttribute("aria-label", tip); a.append(v); return a;
      }
      function srcLine(p, extra) {
        var li = el("li", null, "lf-src"), a = el("a", p.name); a.href = p.url; a.rel = "noopener"; li.append(a);
        li.setAttribute("data-kind", p.kind || ""); li.setAttribute("data-access", p.access || "");
        var meta = [String(p.kind || "").replace(/-/g, " "), p.access && p.access !== "unsurveyed" ? p.access : ""].filter(Boolean).join(" \u00b7 ");
        if (extra || meta) li.append(el("span", extra || meta, "lf-filed"));
        var m = mailLink(p); if (m) li.append(m); var pn = penLink(p); if (pn) li.append(pn);
        return li;
      }
      function volumeList(info, kinds, win, cap) {
        var any = false, wrap = el("div");
        KINDS.forEach(function (k) {
          if (kinds.indexOf(k[0]) < 0) return;
          var vs = volumesFor(info.cols, k[0], win); if (!vs.length) return;
          any = true; wrap.append(el("h5", k[1]));
          var ul = el("ul", null, "lf-vols lf-srcs");
          vs.slice(0, cap || 4).forEach(function (c) {
            var li = el("li", null, "lf-src"), a = el("a", volLabel(c)); a.href = info.href; li.append(a); if (c.held || c.access) li.append(el("span", [c.held ? "held by " + c.held : "", c.access || ""].filter(Boolean).join(" \u00b7 "), "lf-filed")); ul.append(li);
            items.push({ vol: c, href: info.href });
          });
          if (vs.length > (cap || 4)) { var more = el("li"), am = el("a", "and " + (vs.length - (cap || 4)) + " more on the place page"); am.href = info.href; more.append(am); ul.append(more); }
          wrap.append(ul);
        });
        return any ? wrap : null;
      }
      function upper(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
      function orList(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]; }
      /* the few books to open first for the story's dates, each with the reason; what none of them reaches is said, never padded */
      function keyList(info, needs) {
        var k = keyBooks(info.cols, needs), wrap = el("div", null, "lf-key");
        if (k.picks.length) wrap.append(el("h5", "Books to open first"));
        if (k.gaps.length) {
          var ends = []; ["b", "m", "d"].forEach(function (x) { if (k.latest[x] != null && k.gaps.some(function (n) { return n.kind === x && n.from > k.latest[x]; })) ends.push(BOOK_WORD[x].toLowerCase() + " in " + k.latest[x]); });
          var late = k.gaps.some(function (n) { return n.from >= 1895; });
          /* three kinds over the same years are said with the years once, and one stop year once */
          var g0 = k.gaps[0], together = k.gaps.length > 1 && k.gaps.every(function (n) { return n.from === g0.from && n.to === g0.to && n.say.indexOf(BOOK_WORD[n.kind].toLowerCase()) === 0; });
          var wanted = together ? orList(k.gaps.map(function (n) { return BOOK_WORD[n.kind].toLowerCase(); })) + " " + (g0.from === g0.to ? g0.from : g0.from + "\u2013" + g0.to) : orList(k.gaps.map(function (n) { return n.say; }));
          var stops = ends.map(function (x) { return x.replace(/^.* in /, ""); }), oneStop = stops.length > 1 && stops.every(function (y) { return y === stops[0]; });
          wrap.append(el("p", "No " + info.name + " book listed here has " + wanted + (ends.length ? oneStop ? " (they stop in " + stops[0] + ")" : " (they stop: " + ends.join(", ") + ")" : "") + "." + (late ? " Records that late are usually still at the civil registry office." : ""), "lf-miss"));
        }
        if (k.picks.length) {
          var ul = el("ul", null, "lf-vols lf-srcs");
          k.picks.forEach(function (x) {
            var li = el("li", null, "lf-src lf-keyrow"), a = el("a", volLabel(x.c)); a.href = x.c.url || info.href; if (x.c.url) a.rel = "noopener";
            li.append(a, el("span", upper(x.why.join("; ")) + (x.c.access ? " \u00b7 " + (x.c.access === "account" ? "free with an account" : x.c.access) : ""), "lf-filed")); ul.append(li); items.push({ vol: x.c, href: a.href });
          });
          wrap.append(ul);
        } else wrap.append(heldList(info));   /* no book of the kinds asked reaches: what IS held, of any kind and year */
        return wrap;
      }
      /* the lines whose names to look for: the father's, and the mother's where her birth name is told */
      function familyLines() {
        var self = (people || []).filter(function (x) { return x.role === "self"; })[0], mo = (people || []).filter(function (x) { return x.role === "mother"; })[0];
        var fa = (people || []).filter(function (x) { return x.role === "father"; })[0], last = function (n) { var w = String(n || "").trim().split(/\s+/); return w.length > 1 ? w.slice(1).join(" ") : ""; };
        return { father: (fa && fa.surnameTyped) || (self && !self.married && self.surnameTyped) || last(f.name), mother: (mo && mo.maiden) || "" };
      }
      function bornYear() {
        if (f.born) return f.born;
        var r = f.route && f.route[0]; return r && r.role === "born" && r.year != null ? r.year : null;
      }
      function bookRows(cols, href, gen) {
        var ul = el("ul", null, "lf-vols lf-srcs");
        cols.forEach(function (c) { var li = el("li", null, "lf-src lf-keyrow"), a = el("a", volLabel(c)); a.href = c.url || href; if (c.url) a.rel = "noopener"; li.append(a); if (c.access) li.append(el("span", c.access === "account" ? "free with an account" : c.access, "lf-filed")); if (gen) li.append(el("span", coverSay(c, gen), "lf-filed lf-covers" + (inYears(c, "b", gen.born) ? "" : " lf-covers-no-b"))); ul.append(li); });
        return ul;
      }
      function nBooks(n, what) { return n + " " + what + " book" + (n === 1 ? "" : "s"); }
      function fold(title, open) { var d = el("details", null, "lf-gen"); if (open) d.open = true; d.append(el("summary", title)); return d; }
      function years(a) { return a[0] + "\u2013" + a[1]; }
      /* `near` gives the neighbours to point to where this place has no book for a generation (not given when the list drawn IS a neighbour's) */
      function generationFolds(info, born, near) {
        var G = generationGroups(info.cols, born); if (!G || !(info.cols || []).length) return null;
        var wrap = el("div", null, "lf-gens"), lines = familyLines(), opened = false;
        if (near) {
          wrap.append(el("h5", "Every book for " + info.name + ", by generation"));
          wrap.append(el("p", "Years are estimates worked from " + born + ". " + [lines.father ? "Look for " + lines.father + " (the father\u2019s line)" : "", lines.mother ? (lines.father ? "and " : "Look for ") + lines.mother + " (the mother\u2019s line)" : ""].filter(Boolean).join(" ") + (lines.father || lines.mother ? ": a shared surname is a lead, not proof of descent. " : "") + "The mother may come from another parish.", "lf-filed"));
        }
        G.groups.forEach(function (x) {
          var names = [lines.father, x.gen > 0 ? lines.mother : ""].filter(Boolean).join(", ");
          var nb = x.books.filter(function (c) { return inYears(c, "b", x.born); }).length, nm = x.books.filter(function (c) { return inYears(c, "m", x.married); }).length;
          var head = x.name + " \u00b7 born " + (x.gen ? "about " + years(x.born) : (f.bornApprox ? "about " : "") + born) + ", married about " + years(x.married) + (names ? " \u00b7 " + names : "") + " \u00b7 " + (x.books.length ? (nb ? nBooks(nb, "birth") : "no birth book") + ", " + (nm ? nBooks(nm, "marriage") : "no marriage book") : "no book listed");
          if (!near && !x.books.length) return;
          var open = !!near && !opened && x.books.length > 0; if (open) opened = true;
          var d = fold(head, open);
          if (x.books.length) d.append(bookRows(x.books, info.href, x));
          /* no book here has the births of these years: say so, and show the neighbours whose books do */
          if (!nb) {
            var borrowed = false;
            d.append(el("p", x.books.length ? "No book the Atlas lists for " + info.name + " has births " + years(x.born) + ": the books above reach these years only for marriages." : "The Atlas lists no birth or marriage book of " + info.name + " for these years.", "lf-filed"));
            (info.neigh || []).forEach(function (n) {
              var ng = generationGroups(n.info.cols, born), hit = ng && ng.groups.filter(function (y) { return y.gen === x.gen; })[0]; if (!hit) return;
              var books = x.books.length ? hit.books.filter(function (c) { return inYears(c, "b", x.born); }) : hit.books; if (!books.length) return;
              var nd = fold(n.info.name + ", " + Math.max(1, Math.round(n.km)) + " km \u00b7 " + books.length + (x.books.length ? " birth" : "") + " book" + (books.length === 1 ? "" : "s"), false); nd.append(bookRows(books, n.info.href, x)); d.append(nd); borrowed = true;
            });
            if (borrowed || near) d.append(el("p", borrowed ? "A neighbour\u2019s book is a lead, not proof the family used it." : "The Atlas lists none for the neighbouring places either.", "lf-filed"));
          }
          wrap.append(d);
        });
        if (G.others.length) { var o = fold("Other books \u00b7 deaths and other years \u00b7 " + G.others.length, false); o.append(bookRows(G.others, info.href)); wrap.append(o); }
        return wrap;
      }
      /* for a country: which of its places have books reaching the years, or that none does; and who to ask */
      function countryList(info, w) {
        if (!w) return null;
        var all = info.holds || [], hit = all.filter(function (r) { return r.s[0] <= w[1] && r.s[1] >= w[0]; }), wrap = el("div", null, "lf-key");
        var span = w[0] === w[1] ? String(w[0]) : w[0] + "\u2013" + w[1];
        wrap.append(el("h5", "For " + span + " in " + info.name));
        if (!all.length) wrap.append(el("p", "The Atlas lists no register book for any place in " + info.name + ".", "lf-filed"));
        else if (!hit.length) wrap.append(el("p", (all.length === 1 ? "The one place in " + info.name + " with books does not reach " : "None of the " + all.length + " places in " + info.name + " with books reaches ") + span + ": the latest stops in " + Math.max.apply(null, all.map(function (r) { return r.s[1]; })) + ".", "lf-filed"));
        else if (hit.length > 5) wrap.append(el("p", hit.length + " places in " + info.name + " have books reaching those years. They help once you know the town, so ask the family which one.", "lf-filed"));
        else {
          var ul = el("ul", null, "lf-vols lf-srcs");
          hit.forEach(function (r) { var li = el("li", null, "lf-src"), a = el("a", r.n); a.href = base + "place/" + encodeURIComponent(r.i) + "/"; li.append(a, el("span", "books " + r.s[0] + "\u2013" + r.s[1], "lf-filed")); ul.append(li); items.push({ href: a.href }); });
          wrap.append(ul);
        }
        var na = (info.provs || []).filter(function (p) { return p.kind === "national-archive" && p.url && p.access !== "dead"; })
          .sort(function (a, b) { return (a.countries || []).length - (b.countries || []).length; })[0];
        if (na) { var q = el("p", "Ask first: ", "lf-filed"), l = el("a", na.name); l.href = na.url; l.rel = "noopener"; q.append(l); wrap.append(q); items.push({ src: na, href: na.url }); }
        if (w[0] >= 1920) wrap.append(el("p", "Births, marriages and deaths that recent are usually still at the civil registry office of the town where they happened.", "lf-filed"));
        return wrap;
      }
      /* FamilySearch for this place and these years: its collections, and the register images the Atlas has the address of */
      var KIND_RE = { b: /birth|baptis/i, m: /marri/i, d: /death|burial|buri/i };
      function fsList(info, kinds, win, keyed) {
        var p = info.p || {}, wrap = el("div"), any = false;
        var vols = (p.volumes || []).filter(function (v) { return v.url && (!win || (v.from <= win[1] && v.to >= win[0])) && (!kinds.length || kinds.some(function (k) { return KIND_RE[k] && KIND_RE[k].test((v.kinds || []).join(" ") + " " + v.t); })); }).slice(0, 3);
        var cols = (p.fs || []).filter(function (c) { return c.url && (!win || (c.from <= win[1] && c.to >= win[0])); }).sort(function (a, b) { return (b.rank || 0) - (a.rank || 0); }).slice(0, 3);
        if (vols.length && !keyed) {   /* where the books to open first are listed, the same images are not listed again */
          any = true; wrap.append(el("h5", "Register images on FamilySearch"));
          var ul = el("ul", null, "lf-vols lf-srcs"); vols.forEach(function (v) { var li = el("li", null, "lf-src"), a = el("a", v.t); a.href = v.url; a.rel = "noopener"; li.append(a); ul.append(li); items.push({ vol: v, href: v.url }); }); wrap.append(ul);
        }
        if (cols.length) {
          any = true; wrap.append(el("h5", "FamilySearch collections that cover " + info.name));
          var u2 = el("ul", null, "lf-vols lf-srcs"); u2.setAttribute("data-collections", "1"); cols.forEach(function (c) { var li = el("li"), a = el("a", c.t); a.href = c.url; a.rel = "noopener"; li.className = "lf-src"; li.setAttribute("data-access", "account"); li.append(a, el("span", c.from + "–" + c.to + (c.n ? " \u00b7 " + c.n.toLocaleString("en") + " records" : ""), "lf-filed")); u2.append(li); }); wrap.append(u2);
        }
        return any ? wrap : null;
      }
      /* The whole place panel, as a place search draws it (volumes with their + and ticks, regions, who held the ground, mass mortality, flags),
         lent to this card by the map page (RecordMap's window.raPlacePanel). Only one card holds it at a time. */
      var lent = null;
      function fullPanel(info) {
        var P = typeof window !== "undefined" && window.raPlacePanel; if (!P || !info.row) return null;
        var wrap = el("div", null, "lf-full"), b = el("button", null, "lf-full-btn"), slot = el("div", null, "lf-full-slot"); slot.hidden = true;
        b.type = "button"; b.setAttribute("aria-expanded", "false"); b.append(el("b", "Everything the Atlas has for " + info.name), el("span", "volumes laid out as a place search shows them, the regions and flags, who held the ground, mass-mortality events, and + or ✓ to mark each source in your research"));
        function collapse(x) { x.slot.hidden = true; x.b.setAttribute("aria-expanded", "false"); }
        b.addEventListener("click", function () {
          var was = b.getAttribute("aria-expanded") === "true";
          if (lent) { collapse(lent); P.restore(); lent = null; }
          if (was) return;
          slot.hidden = false; b.setAttribute("aria-expanded", "true"); lent = { b: b, slot: slot };
          P.moveInto(slot); P.open(info.row.i, info.row.n);
          try { slot.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) { /* old browser */ }
        });
        wrap.append(b, slot); return wrap;
      }
      var worldDone = false;
      function worldList(info) {
        var ws = (info.world || []).filter(function (x) { return /^(familysearch|ancestry|myheritage|findagrave|geneanet|geni|wikitree|billiongraves)$/.test(x.id); });
        if (!ws.length || worldDone) return null; worldDone = true;
        var wrap = el("div"); wrap.append(el("h5", "Worldwide sites, for any place in the story"));
        var ul = el("ul", null, "lf-vols lf-srcs"); ws.forEach(function (x) { ul.append(srcLine(x)); items.push({ src: x, href: x.url }); }); wrap.append(ul);
        return wrap;
      }
      var srcSeen = Object.create(null);
      function sources(info) {
        var ps = info.provs || [], wrap = el("div");
        if (ps.length && srcSeen[info.cc]) { wrap.append(el("p", "The archives and sources for " + (info.countryName || info.name) + " are listed under " + srcSeen[info.cc] + ".", "lf-filed")); return wrap; }
        if (ps.length) srcSeen[info.cc] = info.name;
        if (!ps.length) { wrap.append(el("p", "The source catalogue lists nothing yet for " + (info.countryName || info.name) + ". Look for its national archive and the state or county records directly: that is a gap in the Atlas, not proof nothing exists.", "lf-filed")); return wrap; }
        wrap.append(el("h5", "Archives and sources for " + (info.countryName || info.name)));
        var ul = el("ul", null, "lf-vols lf-srcs");
        ps.slice(0, shelves ? ps.length : 6).forEach(function (p, i) { ul.append(srcLine(p)); if (i < 6) items.push({ src: p, href: p.url }); });
        if (ps.length > 6) { var li2 = el("li", null, "lf-cat"), a2 = el("a", shelves ? "The whole source catalogue" : "and " + (ps.length - 6) + " more in the source catalogue"); a2.href = base + "providers/"; li2.append(a2); ul.append(li2); }
        wrap.append(ul); return wrap;
      }
      /* The place over the whole of its history, as a place search shows it: every era with its flag and who held the ground, the one they were
         there in marked, then the epidemics, famines, wars and mass deaths whose area covers the place. Shown on every card, dated or not. */
      function spanText(w) { return w[0] === w[1] ? String(w[0]) : w[0] + "\u2013" + w[1]; }
      function ground(info, years, span, ends, dated) {
        var wrap = el("div", null, "lf-ground"), eras = info.eras || [];
        /* A STOP WITH NO YEAR OF ITS OWN IS READ OVER THE STORY'S YEARS. David: «why am i still seeing all eras expanded, e.g. croatia? when were talking about early 1900's? collapse
           the ones not relevant». From the first year told to a generation after the last (never under 40 years); the other eras stay one tap away. */
        var story = !years.length && (dated ? datedSpan(dated) : storyYears()) || null, inStory = story && eras.some(function (e) { return e.to > story[0] && e.from <= story[1]; });
        if (story && !span) span = story;
        if (eras.length) {
          wrap.append(el("h5", years.length ? "Who held this ground while they were there" : inStory ? (dated ? "Who held this ground in those years, " : "Who held this ground in your story's years, ") + story[0] + "\u2013" + story[1] : "Who held this ground, era by era"));
          var ul = el("ul", null, "lf-eras"), now = new Date().getFullYear(), hiddenN = 0;
          /* ONLY THE ERAS THEY WERE THERE FOR. David: «he was born 1951 and left in 1954, no need to show a 1200-1469 era». The stay runs from the first year told here to the year
             the next place begins (the year they left); with no year told, every era is shown, as before, and the rest can always be opened. */
          var lo = null, hi = null;
          if (years.length) {
            lo = Math.min.apply(null, years); hi = Math.max.apply(null, years);
            if (f.left != null && f.left >= lo && f.left - lo < 80 && f.route && f.route[0] && f.route[0].info && f.route[0].info.name === info.name && f.route[0].info.cc === info.cc) hi = Math.max(hi, f.left);
            if (ends && ends.length) hi = Math.max(hi, Math.max.apply(null, ends));   /* a stay with its own end year (the place they came from) ends there, not at the next place in the order told */
            else (f.route || []).forEach(function (r, i, all) { if (r.info === info || (r.info && r.info.name === info.name && r.info.cc === info.cc)) { var nx = all.slice(i + 1).filter(function (z) { return yearOf(z) != null; })[0], ny = nx ? yearOf(nx) : null; if (ny != null && ny > hi && ny - hi < 80) hi = ny; } });
          } else if (inStory) { lo = story[0]; hi = story[1]; }
          eras.forEach(function (e) {
            var li = el("li", null, years.some(function (y) { return y >= e.from && y < e.to; }) || (dated && dated.some(function (d) { return e.to > d.from && e.from <= d.to; })) ? "on" : ""), fl = flagFor(info, e.from);
            if (lo != null && !(e.to > lo && e.from <= hi)) { li.hidden = true; li.setAttribute("data-extra", "1"); hiddenN++; }
            /* the flag and the name of the era go to that era on the country's flag page (its entries are anchored by the year their flag begins); the years open the History theatre at that year */
            var fr = info.flagRows ? info.flagRows.filter(function (r) { return e.from >= r[0] && (r[1] == null || e.from < r[1]); }).sort(function (a, b) { return b[0] - a[0]; })[0] : null;
            var fhref = info.flagSlug ? base + "flags/" + info.flagSlug + "/" + (fr ? "#era-" + fr[0] : "") : "";
            if (fl) {
              var im = el("img", null, "lf-flag"); im.src = base + "fl/" + encodeURIComponent(fl) + ".svg"; im.alt = ""; im.title = "From the flag history of today's " + info.countryName + " in " + e.from;
              if (fhref) { var fa = el("a", null, "lf-flag-link"); fa.href = fhref; fa.title = "This flag, and who held the ground under it, on the flags page of " + info.countryName; fa.setAttribute("aria-label", "The flag of " + e.polity + " on the flags page"); fa.append(im); li.append(fa); }
              else li.append(im);
            }
            var rg = info.regimes && info.regimes[e.regime];
            var yb = el("b", null), ya = el(e.from >= 600 ? "a" : "span", e.from + "\u2013" + (e.to >= now ? "now" : e.to)); if (e.from >= 600) { ya.href = base + "history/?y=" + e.from; ya.title = "See what was happening in " + e.from + ", in the History theatre"; } yb.append(ya, " ");   /* the History theatre starts in 600 */
            var pn = e.polity + (rg && rg.label && rg.label !== e.polity ? " (" + rg.label + ")" : "");
            li.append(yb);
            if (fhref) { var pa = el("a", pn, "lf-era-link"); pa.href = fhref; pa.title = "More about this era and its flag, on the flags page of " + info.countryName; li.append(pa); } else li.append(document.createTextNode(pn));
            ul.append(li);
          });
          wrap.append(ul);
          if (hiddenN) {
            var back = years.length ? "Show only the years they were there" : dated ? "Show only those years" : "Show only your story's years";
            var more = el("button", "Show the other " + hiddenN + " era" + (hiddenN === 1 ? "" : "s") + " of " + info.name, "lf-eras-more"); more.type = "button"; more.setAttribute("aria-expanded", "false");
            more.addEventListener("click", function () { var open = more.getAttribute("aria-expanded") === "true"; [].forEach.call(ul.querySelectorAll("li[data-extra]"), function (x) { x.hidden = open; }); more.setAttribute("aria-expanded", open ? "false" : "true"); more.textContent = open ? "Show the other " + hiddenN + " era" + (hiddenN === 1 ? "" : "s") + " of " + info.name : back; });
            wrap.append(more);
          }
        } else wrap.append(el("p", "The Atlas has no era table for this area, so there is no era-by-era list here: it is " + (info.countryName || "today's country") + " as it is now.", "lf-filed"));
        /* only the years the people there could have lived through (a war of 306 is no part of a life that began in 1874); with no year for this place, the story's own years.
           The events outside them are folded away, still openable. */
        var win = span || null, all = mort && info.lat != null ? S.eventsAt(mort.events, info.lat, info.lon, 1500, 1500) : [];
        var evs = mort && info.lat != null && win ? S.eventsAt(mort.events, info.lat, info.lon, (win[0] + win[1]) / 2, (win[1] - win[0]) / 2) : all;
        var inside = new Set(evs), outside = all.filter(function (e) { return !inside.has(e); });
        function evItem(e) { var li = el("li", null, "lf-now-" + e.ty), yb = el("b", null), hist = e.f >= 600, ya = el(hist ? "a" : "span", e.f + (e.t !== e.f ? "\u2013" + e.t : "")); yb.append(ya, " "); li.append(yb);
          if (hist) { ya.href = base + "history/?y=" + e.f; ya.title = "See it on the map, from " + e.f + ", in the History theatre"; var ea = el("a", typeLabel(e.ty) + ": " + e.n, "lf-era-link"); ea.href = base + "history/?y=" + e.f; ea.title = "See where and when it happened, in the History theatre"; li.append(ea); }
          else li.append(document.createTextNode(typeLabel(e.ty) + ": " + e.n));
          if (shelves) {
            var what = [e.says ? short(e.says, 200) : "", e.toll && e.toll.text ? short(e.toll.text, 160) : ""].filter(Boolean).join(" ");
            if (what) li.append(el("div", what, "lf-filed lf-evsay"));
            if (e.open) li.append(el("div", "Disputed: " + short(e.open, 160), "lf-filed lf-evsay"));
          }
          return li; }
        if (!evs.length && win && mort && info.lat != null) wrap.append(el("p", "The Atlas lists no mass-mortality event covering this area in " + spanText(win) + ".", "lf-filed"));
        if (evs.length) {
          wrap.append(el("h5", "Mass mortality whose area covers " + info.name + (win ? ", " + spanText(win) : "")));
          var ue = el("ul", null, "lf-eras lf-mort");
          evs.slice(0, shelves ? evs.length : 8).forEach(function (e) { ue.append(evItem(e)); });
          if (!shelves && evs.length > 8) ue.append(el("li", "and " + (evs.length - 8) + " more on the place page", "lf-filed"));
          wrap.append(ue);
        }
        if (outside.length) {
          var old = el("details", null, "lf-mort-other"), u3 = el("ul", null, "lf-eras lf-mort");
          old.append(el("summary", outside.length + " mass-mortality event" + (outside.length === 1 ? "" : "s") + " outside those years"));
          outside.forEach(function (e) { u3.append(evItem(e)); }); old.append(u3); wrap.append(old);
        }
        return wrap;
      }
      /* One card per place. A father and a mother born in the same village, or three relatives from one town, are one place with several people
         in it: the card names each of them, and the sources, the ground and the nearby books are told once. A place the person's own route
         comes back to stays a card of its own for each visit. */
      var groups = [], byKey = Object.create(null);
      function put(info, e, own) {
        var key = info.row ? info.row.i : info.name + "|" + info.cc, g = byKey[key];
        if (g && !own) { g.es.push(e); return; }
        g = { info: info, es: [e] }; groups.push(g); if (!byKey[key]) byKey[key] = g;
      }
      function storyYears() { var t = f.told; return t ? [t[0], Math.min(Math.max(t[1] + 20, t[0] + 40), new Date().getFullYear())] : null; }
      function datedSpan(ds) { return [Math.min.apply(null, ds.map(function (d) { return d.from; })), Math.max.apply(null, ds.map(function (d) { return d.to; }))]; }
      /* one row for each date the story gives, with who held the ground then */
      function datedRows(info, ds) {
        var wrap = el("div"), filed = [];
        wrap.append(el("p", "Your story gives no year for living here, but it does date the family:", "lf-filed"));
        ds.forEach(function (d) {
          var pols = [], fl = flagFor(info, d.from);
          (info.eras || []).forEach(function (e) { if (e.to > d.from && e.from <= d.to) { pols.push(e.polity); (e.filedUnder || []).forEach(function (x) { var n = info.pname && info.pname[x] ? info.pname[x] : x; if (filed.indexOf(n) < 0) filed.push(n); }); } });
          var row = el("div", null, "lf-capline"), head = el("div", null, "lf-caphead");
          if (fl) { var im = el("img", null, "lf-flag"); im.src = base + "fl/" + encodeURIComponent(fl) + ".svg"; im.alt = ""; im.width = 36; im.height = 24; im.title = "From the flag history of today's " + info.countryName + " in " + d.from; row.append(im); }
          head.append(el("b", d.label + ": "), document.createTextNode(pols.length ? "under " + pols.join(" \u2192 ") : "the Atlas has no era table for this area")); row.append(head); wrap.append(row);
        });
        if (filed.length) wrap.append(el("p", "Records of those years are filed under: " + filed.join(", "), "lf-filed"));
        return wrap;
      }
      /* The years a person there could have lived through: a birth year opens a life (their parents' time before it, 70 years after), anything
         else a few years either side. Not told: their own life from the birth year in the story, or no limit at all. */
      function spanOf(y, role, wide) {
        if (y == null) return f.born != null ? [f.born, f.born + 80] : null;
        if (wide) return [y - 40, y + 40];
        return role === "born" ? [y - 10, y + 70] : [y - 5, y + 15];
      }
      /* The towns round a place, each with a few of its FamilySearch registers, the ones that meet the story's years first (David, 26 Nov 2026). Folded, and short: one
         line says whether any of them reaches those years, each town is a name and its books in a few words, and the fold is open only when one of them does. */
      function neighbourList(info, win) {
        var list = info.neigh || []; if (!list.length) return null;
        var rows = list.map(function (x) { var vs = S.pickVolumes(x.info, win, 3); return { x: x, vs: vs, fits: !!(win && vs.length && vs[0].fits) }; });
        var n = rows.filter(function (r) { return r.fits; }).length, span = win ? (win[0] === win[1] ? String(win[0]) : win[0] + "\u2013" + win[1]) : "";
        var wrap = el("details", null, "lf-neigh lf-fold"), sum = el("summary"); wrap.open = !win || n > 0;
        sum.append(el("b", list.length === 1 ? "One place nearby" : list.length + " places nearby"));
        if (win) sum.append(el("span", n ? n + " with a book for " + span : "no book listed here reaches " + span));
        wrap.append(sum, el("p", "Within 25 km. A lead, not a finding: open a book to see which villages it covers.", "lf-filed"));
        var ul = el("ul", null, "lf-neigh-l");
        rows.forEach(function (r) {
          var x = r.x, li = el("li"), head = el("p"), a = el("a", x.info.name); a.href = x.info.href;
          head.append(a, el("span", " " + Math.max(1, Math.round(x.km)) + " km \u00b7 " + (x.books ? x.books.toLocaleString("en") + " volume" + (x.books === 1 ? "" : "s") : "no volumes listed"), "lf-filed")); li.append(head); items.push({ href: a.href });
          if (x.doubt) li.append(el("p", "Position doubtful: the name says " + x.doubt.of + ", which is " + x.doubt.km + " km from this point. It may be a different village of the same name.", "lf-doubt"));
          /* a neighbour whose registers miss the told years may still hold the generations before: all its books, folded by generation */
          var older = r.vs.length && win && !r.fits && bornYear() ? generationFolds(x.info, bornYear(), false) : null;
          if (older) { li.append(el("p", "Its books by generation (estimates):", "lf-filed"), older); }
          else if (r.vs.length) {
            var u2 = el("ul", null, "lf-chips");
            r.vs.forEach(function (v) {
              var l2 = el("li", null, win && v.fits ? "is-fit" : ""), l = el("a", shortBook(v.t, v.from, v.to)); l.href = v.url; l.rel = "noopener"; l.target = "_blank"; l.title = volLabel({ title: v.t, from: v.from, to: v.to }); l2.append(l);
              var miss = win && r.fits && v.fits !== false ? titleMisses(v.t, win) : ""; if (miss) l2.append(el("span", " " + miss, "lf-filed lf-covers"));
              u2.append(l2);
            });
            li.append(u2);
          }
          ul.append(li);
        });
        wrap.append(ul); return wrap;
      }
      /* What the place page holds, in one strip under the name: the other names it was filed under (with their years where the catalogue has them),
         and plain links to the place page, the country, its flags and the region. Nothing here is a finding: names are search terms. */
      function placeStrip(info) {
        var box = el("div", null, "lf-strip"), seen = Object.create(null), names = [];
        seen[S.fold(info.name)] = 1;
        (info.named || []).forEach(function (n) {
          var k = S.fold(n.n); if (!k || seen[k]) return; seen[k] = 1;
          var yrs = n.f != null || n.t != null ? (n.f != null ? n.f : "") + "\u2013" + (n.t != null ? n.t : "") : "";
          names.push({ n: n.n, note: [yrs, n.k === "exonym" ? "another language" : n.k === "official" ? "official" : n.k === "colonial" ? "colonial" : n.k === "historic" ? "historic" : ""].filter(Boolean).join(", "), s: n.s });
        });
        var older = Object.create(null); ((info.p && info.p.names) || []).forEach(function (n) { if (n.kind === "older") older[S.fold(n.n)] = 1; });
        (info.older || []).forEach(function (n) { var k = S.fold(n); if (!k || seen[k]) return; seen[k] = 1; names.push({ n: n, note: older[k] ? "older name" : "" }); });
        if (names.length) {
          var p = el("p", null, "lf-also"); p.append(el("b", "Also known as "));
          names.slice(0, 8).forEach(function (x, i) {
            if (i) p.append(document.createTextNode(" \u00b7 "));
            if (x.s) { var a = el("a", x.n); a.href = x.s; a.rel = "noopener"; p.append(a); } else p.append(el("em", x.n));
            if (x.note) p.append(document.createTextNode(" (" + x.note + ")"));
          });
          if (names.length > 8) p.append(document.createTextNode(" and " + (names.length - 8) + " more on the place page"));
          p.append(el("span", " A record is filed under the name of its year: search each.", "lf-filed"));
          box.append(p);
        }
        var links = el("p", null, "lf-links");
        function link(text, href) { var a = el("a", text); a.href = href; links.append(a); }
        link(info.row && info.row.gaz ? "Find " + info.name + " on the map" : "The place page", info.href);
        if (info.cc && !(info.row && info.row.gaz)) link(info.countryName || info.cc, base + "country/" + String(info.cc).toLowerCase() + "/");
        if (info.flagSlug) link("Flags of " + (info.countryName || info.cc), base + "flags/" + info.flagSlug + "/");
        if (info.region && info.region.id) link(String(info.region.label || "The region").split(" \u2014 ")[0], base + "region/" + encodeURIComponent(info.region.id) + "/");
        if (info.named && info.named.length) link("Names by date", base + "your-name/#places");
        box.append(links);
        return box;
      }
      /* How «X near Y» was decided: which X, how far from Y, and the ones set aside, each one tap away. Marked when the choice is doubtful. */
      function nearBox(n) {
        var w = nearWords(n), box = el("div", null, "lf-near" + (w.unsure ? " is-unsure" : ""));
        box.setAttribute("data-near", n.word);
        box.append(el("h4", w.head), el("p", w.say));
        if (!w.others.length) return box;
        function item(x) {
          var li = el("li"), b = el("button", "Use this one"); b.type = "button"; b.setAttribute("aria-label", "Use " + x.name + ", " + x.where);
          b.addEventListener("click", function () { nearPick(b, n.word, x.id); });
          var t = el("span"); t.append(el("b", x.name), document.createTextNode(" \u00b7 " + x.where), el("small", x.held));
          li.append(t, b); return li;
        }
        box.append(el("p", "Set aside (straight-line distance):", "lf-filed"));
        var show = Math.max(3, w.others.filter(function (x) { return x.close; }).length), ul = el("ul");
        w.others.slice(0, show).forEach(function (x) { ul.append(item(x)); }); box.append(ul);
        if (w.others.length > show) { var d = el("details"), u2 = el("ul"); d.append(el("summary", (w.others.length - show) + " more, farther away")); w.others.slice(show).forEach(function (x) { u2.append(item(x)); }); d.append(u2); box.append(d); }
        return box;
      }
      /* When nothing listed is of the kind or years asked for, say what IS held for the place, so the card never reads as if there were nothing. */
      function heldList(info) {
        var cols = (info.cols || []).slice().sort(function (a, b) { return (a.from || 0) - (b.from || 0); });
        if (!cols.length) { var none = el("div", null, "lf-held"); none.append(el("p", "It lists no volume of any kind for " + info.name + ".", "lf-filed")); return none; }
        var from = cols.map(function (c) { return c.from; }).filter(function (y) { return typeof y === "number"; }), to = cols.map(function (c) { return c.to || c.from; }).filter(function (y) { return typeof y === "number"; });
        var wrap = el("details", null, "lf-held lf-fold"), sum = el("summary");
        sum.append(el("b", cols.length === 1 ? "The one book listed for " + info.name : cols.length + " books listed for " + info.name));
        if (from.length) sum.append(el("span", Math.min.apply(null, from) + "\u2013" + Math.max.apply(null, to)));
        var ul = el("ul", null, "lf-chips");
        cols.slice(0, 12).forEach(function (c) {
          var li = el("li"), a = el("a", shortBook(c.title, c.from, c.to)); a.href = info.href; a.title = volLabel(c) + [c.held ? " \u00b7 held by " + c.held : "", c.access ? " \u00b7 " + (c.access === "account" ? "free with an account" : c.access) : ""].join("");
          li.append(a); ul.append(li); items.push({ vol: c, href: info.href });
        });
        var all = el("p", null, "lf-all"), pa = el("a", (cols.length > 12 ? "All " + cols.length + ", with" : "Full titles and") + " who holds each \u2192"); pa.href = info.href; all.append(pa);
        wrap.append(sum, ul, all); return wrap;
      }
      /* two people at one place («married here», «lived here») are one line with both names, not the same sentence twice */
      function oneForBoth(lines) {
        var SAME = [/^(Look for the marriage entry of )(.+?)(: it names both families.*)$/, /^(Look for where )(.+?)( lived here: a census.*)$/], out = [], at = [];
        lines.forEach(function (x) {
          for (var i = 0; i < SAME.length; i++) {
            var m = SAME[i].exec(x); if (!m) continue;
            if (!at[i]) { at[i] = { n: out.length, names: [m[2]], m: m }; out.push(x); } else if (at[i].names.indexOf(m[2]) < 0) at[i].names.push(m[2]);
            return;
          }
          out.push(x);
        });
        at.forEach(function (a) { if (a && a.names.length > 1) out[a.n] = a.m[1] + a.names.slice(0, -1).join(", ") + " and " + a.names[a.names.length - 1] + a.m[3]; });
        return out;
      }
      function renderGroup(g) {
        var info = g.info, es = g.es, kicks = [], whens = [], years = [], ends = [], look = [], kinds = [], win = null, span = null, unbounded = false, withSources = false;
        n++;
        es.forEach(function (e) {
          if (kicks.indexOf(e.kicker) < 0) kicks.push(e.kicker);
          if (e.whenText && whens.indexOf(e.whenText) < 0) whens.push(e.whenText);
          if (e.year != null) years.push(e.year);
          if (e.end != null) ends.push(e.end);
          e.look.forEach(function (x) { if (look.indexOf(x) < 0) look.push(x); });
          e.kinds.forEach(function (k) { if (kinds.indexOf(k) < 0) kinds.push(k); });
          if (e.win) win = win ? [Math.min(win[0], e.win[0]), Math.max(win[1], e.win[1])] : e.win.slice();
          if (e.span) span = span ? [Math.min(span[0], e.span[0]), Math.max(span[1], e.span[1])] : e.span.slice(); else unbounded = true;
          if (e.withSources) withSources = true;
        });
        if (unbounded) span = null;
        look = oneForBoth(look);
        var dated = null;
        es.forEach(function (e) { if (e.dated) dated = e.dated; });
        if (years.length) dated = null;
        if (dated) {
          var ds = datedSpan(dated); span = ds; if (!kinds.length) kinds.push("b", "m"); if (!win) win = ds;   /* the books listed are the ones for those years */
          look.push("Dates to search, from your story: " + dated.map(function (d) { return d.label.charAt(0).toLowerCase() + d.label.slice(1) + (d.from !== d.to ? " (" + d.from + "\u2013" + d.to + ")" : ""); }).join("; ") + ".");
        }
        var sec = el("section", null, "lf-stop"), hd = el("header", null, "lf-stop-h"); sec.setAttribute("data-cc", info.cc || ""); sec.setAttribute("data-place", info.name || "");
        /* «no book of the Atlas's reaches the years told here»: no volume listed for the place, or none that overlaps them (a volume with no years given is not ruled out) */
        (function () { var cols = info.cols || [], rg = win || span; if (!cols.length || (rg && !cols.some(function (c) { return typeof c.from !== "number" || Math.min(c.to || c.from, rg[1]) - Math.max(c.from, rg[0]) >= 0; }))) sec.setAttribute("data-nobooks", "1"); })();
        hd.append(el("span", String(n), "lf-stop-n"));
        var tt = el("div"); tt.append(el("div", kicks.join("; "), "lf-stop-k"), el("h3", info.name)); var sub = [info.countryName, whens.join(", ")].filter(Boolean).join(" \u00b7 "); if (sub) tt.append(el("div", sub, "lf-stop-s"));
        hd.append(tt); sec.append(hd);
        sec.append(onShelf(placeStrip(info), "times"));
        (f.near || []).forEach(function (nd) { if (info.row && nd.pick === info.row.i) sec.append(onShelf(nearBox(nd), "near")); });
        if (info.p && info.p.question) { var oq = el("div", null, "lf-near is-unsure lf-question"); oq.append(el("h4", "Open question"), el("p", info.p.question)); sec.append(onShelf(oq, "question")); }
        var grid = el("div", null, "lf-stop-grid"), then = onShelf(el("div", null, "lf-stop-then"), "times"), where = el("div", null, "lf-stop-where");
        then.append(el("h4", "Who held the ground"));
        if (dated) then.append(datedRows(info, dated));
        else if (!years.length) {
          var nowFlag = flagFor(info, new Date().getFullYear());
          if (nowFlag) { var fr = el("div", null, "lf-capline"), fi = el("img", null, "lf-flag"); fi.src = base + "fl/" + encodeURIComponent(nowFlag) + ".svg"; fi.alt = ""; fi.width = 36; fi.height = 24; fi.loading = "lazy"; fr.append(fi, el("div", "Today's flag of " + info.countryName + "." + (f.told ? "" : " Give a year, even a rough one, and the flag and ruler of that time are shown."), "lf-caphead")); then.append(fr); }
          else then.append(el("p", storyYears() ? "No year is told for this stop. Add one, even a rough one, and the era that applies is marked below." : "Give a year, even a rough one, and the one that applies is marked below.", "lf-filed"));
        }
        else es.forEach(function (e) { if (e.year != null) then.append(line(info, e.year, evHere(mort, info, e.year - 5, e.year + 5), e.prefix || "", e.ageText || "")); });
        then.append(ground(info, years, span, ends, dated));
        var ul = el("ul", null, "lf-look"); look.forEach(function (x) { ul.append(el("li", x)); }); where.append(ul);
        var needs = !info.isCountry && (info.cols || []).length ? bookNeeds(dated, kinds, win || span || storyYears()) : [], keyed = needs.length > 0;
        if (keyed) where.append(keyList(info, needs));
        if (!info.isCountry && bornYear()) { var gf = generationFolds(info, bornYear(), true); if (gf) where.append(gf); }
        if (info.isCountry) { var told = storyYears(), cl = countryList(info, win || span || (told ? [f.told[1], told[1]] : null)); if (cl) where.append(onShelf(cl, "archives")); }
        var fl = fsList(info, kinds, win, keyed); if (fl) where.append(fl);
        var vl = keyed || info.isCountry ? null : volumeList(info, kinds, win); if (vl) where.append(vl); else if (!keyed && !info.isCountry && kinds.length) { where.append(el("p", "The Atlas lists no " + (kinds.length > 1 ? "birth, baptism or marriage" : kinds[0] === "b" ? "birth or baptism" : kinds[0] === "m" ? "marriage" : "burial") + " volume for " + info.name + (win ? " in those years" : "") + ". That is a gap in the Atlas, not proof the records do not exist.", "lf-filed")); where.append(heldList(info)); }
        if (withSources) where.append(onShelf(sources(info), "archives"));
        var wl = worldList(info); if (wl) where.append(onShelf(wl, "web"));
        /* the rest, only where there is a rest: how many, and where */
        var nb = info.isCountry ? (info.holds || []).length : (info.cols || []).length;
        if (nb && !where.querySelector(".lf-held")) {   /* the fold of every book ends with the same way to the place page */
          var pl = el("p", null, "lf-all"), pa = el("a", (info.isCountry ? (nb === 1 ? "The one place in " + info.name + " with books" : "All " + nb + " places in " + info.name + " with books") : (nb === 1 ? "The one book listed for " + info.name : "All " + nb + " books listed for " + info.name)) + " \u2192");
          pa.href = info.isCountry ? base + "country/" + String(info.cc).toLowerCase() + "/" : info.href; pl.append(pa); where.append(pl);
        }
        grid.append(then, where); sec.append(grid);
        var nbl = neighbourList(info, f.told || win); if (nbl) sec.append(nbl);
        var fp = fullPanel(info); if (fp) sec.append(fp);
        box.append(sec);
      }
      var w = windows(f.left, f.born);
      /* the years they were at this stop, when both ends are told: arrival (or birth) to the year the next place begins. A little either side, never the whole life. */
      function stay(y, i) {
        if (y == null) return null;
        if (!route[i + 1]) return i === 0 && f.left != null && f.left >= y && f.left - y < 80 ? [y - 1, f.left + 1] : null;
        var ny = yearOf(route[i + 1]); if (ny == null || ny < y || ny - y > 80) return null;
        return [y - 1, ny + 1];
      }
      route.forEach(function (x, i) {
        var info = x.info, first = i === 0, last = i === route.length - 1 && route.length > 1, y = yearOf(x), look = [], kinds = [], win = null;
        /* THE PLACE THEY CAME FROM, FROM THE BIRTH YEAR TO THE YEAR THEY LEFT. David: «croatia he left when he was 3, but we don't see who held the ground at the time he was born until
           the time he leaves.» A place the story says they came from, with a birth year told, is held from that year until the earliest year they are known to be somewhere else. The
           story does not say they were born there, so the card says «from birth» only as the years it is read over, never as a birthplace. */
        var fromBirth = false, endYear = null;
        if (x.role === "origin" && y == null && f.born != null) {
          route.forEach(function (o, j) { if (j === i) return; var oy = yearOf(o); if (oy != null && oy >= f.born && oy - f.born < 80 && (endYear == null || oy < endYear)) endYear = oy; });
          y = f.born; fromBirth = true;
        }
        var kicker = first ? (x.role === "born" ? "Born here" : "Where it starts") : x.role === "origin" ? "Where it starts" : last ? "Where they arrived" : "On the way";
        if (first) {
          look.push("Look for the baptism or birth entry: it names the parents, and the godparents are often relatives.");
          kinds = ["b", "m"]; win = y != null && x.role === "born" ? [y - 1, y + 1] : (w ? w.birth : null);
        } else if (last) {
          look.push("Look for the arrival and settlement: immigration or passenger lists, naturalisation or citizenship papers, a census, electoral rolls, and in time a death record.");
          kinds = []; win = null;
        } else {
          look.push("Look for where they lived here: a census or population register, the parish or congregation's records, school and employment records.");
        }
        if (!last && route[i + 1]) look.push("Look for the leaving: exit permits or passports, emigration or passenger lists, and the last census that names the household. They went next to " + route[i + 1].info.name + (route[i + 1].age != null ? " at " + (route[i + 1].approx ? "about " : "") + "age " + route[i + 1].age : "") + ".");
        (x.ev || []).forEach(function (e) {
          var win2 = e.year != null ? [e.year - 1, e.year + 1] : null;
          if (e.type === "married") { look.push("He married here" + (e.year != null ? " in " + e.year : "") + ": look for the marriage register or civil marriage certificate. It names both families, and the witnesses are often relatives."); if (kinds.indexOf("m") < 0) kinds.push("m"); if (!win) win = win2; }
          if (e.type === "died") { look.push("He died here" + (e.year != null ? " in " + e.year : "") + (e.cause ? " (" + e.cause + ")" : "") + ": look for the death notice, the death certificate, probate, the burial or cremation record and an obituary. The certificate names the parents."); if (kinds.indexOf("d") < 0) kinds.push("d"); if (!win) win = win2; }
        });
        /* THE ONLY PLACE THEY LIVED, WITH NO YEAR OF ITS OWN, IS DATED BY WHAT THE STORY SAYS OF THEM. David: «surely we have a good enough date?» */
        var home = route.length === 1 && y == null && f.dated && f.dated.length ? f.dated : null;
        var tags = (x.ev || []).map(function (e) { return e.type === "married" ? "married here" + (e.year != null ? " in " + e.year : "") : "died here" + (e.year != null ? " in " + e.year : ""); }).join(", ");
        put(info, { kicker: kicker + (tags ? " · " + tags : ""), whenText: fromBirth ? "from birth, " + y + (endYear != null ? ", until " + endYear : "") : when(x, y), year: y, end: endYear, ageText: x.age != null ? (x.approx ? "about age " : "age ") + x.age : "", look: look, kinds: kinds, win: win, withSources: true, prefix: "", span: (fromBirth && endYear != null ? [y - 1, endYear + 1] : null) || stay(y, i) || spanOf(y, x.role), dated: home }, true);
      });
      (f.kin || []).forEach(function (k) {
        var who = ((k.label ? k.label + " " : "") + (k.name || "")).trim() || "Family";
        k.stops.forEach(function (st) {
          if (!st.info) return;
          var y = st.year, born = st.role === "born", look = [born ? "Look for the baptism or birth entry of " + (k.name || "this person") + ": it names the parents, and the godparents are often relatives." : st.role === "married" ? "Look for the marriage entry of " + (k.name || "this person") + ": it names both families, and the witnesses are often relatives." : "Look for where " + (k.name || "this person") + " lived here: a census or population register and the parish records."];
          var by = route.length === 1 && y == null && st.role === "mention" && route[0].nearInfo === st.info && yearOf(route[0]) == null && f.dated && f.dated.length ? f.dated : null;   /* «Drežnik near Nova Gradiška» */
          put(st.info, { dated: by, kicker: who + (born ? " · born here" : st.role === "origin" ? " · from here" : st.role === "married" ? " · married here" : st.role === "mention" ? "" : " · lived here"), whenText: y != null ? String(y) : "", year: y, ageText: "", look: look, kinds: born ? ["b"] : [], win: born && y != null ? [y - 1, y + 1] : null, withSources: true, prefix: who + ", ", span: spanOf(y, st.role) });
        });
      });
      anc.forEach(function (x) {
        var info = x.info, y = f.born != null ? f.born : null;
        put(info, { kicker: "His " + x.who + "'s family", whenText: "", year: y, ageText: "", look: ["Look for the generation before: the parents' marriage and the " + x.who + "'s baptism in the parish registers of " + info.name + ", and the same surname written other ways."], kinds: ["b", "m"], win: f.born != null ? [f.born - 70, f.born - 10] : null, withSources: false, prefix: "His " + x.who + "'s family, ", span: spanOf(y, "", true) });
      });
      groups.forEach(renderGroup);
      return box;
    }
    return { draw: draw, clear: clear, stops: stopsBlock };
  }

  /* How one person's first name and surname were written: the catalogue's forms, with leads kept apart. Null when it holds nothing. */
  /* the name as typed is not a lead for itself («Worth trying: Zora», for Zora): taken out of the leads, and a language left with nothing goes with it. An accent
     makes a different spelling, so only the case is set aside. */
  function otherForms(groups, typed) {
    var t = String(typed || "").toLowerCase();
    return (groups || []).map(function (x) { return { lang: x.lang, label: x.label, forms: x.forms, leads: x.leads.filter(function (f) { return f.toLowerCase() !== t; }) }; })
      .filter(function (x) { return x.forms.length || x.leads.length; });
  }

  function personNames(g, sn, base, langs) {
    var box = el("div", null, "lf-pnames"), any = false;
    var others = g && g.groups ? otherForms(g.groups, g.typed) : [];
    if (g && g.groups && g.groups.length && !others.length) { any = true; box.append(el("h4", "First name: " + g.typed), el("p", "The Atlas has no other form of " + g.typed + " yet.", "lf-filed")); }
    if (others.length) {
      any = true;
      box.append(el("h4", "First name: " + g.typed + " is also written"));
      /* the languages a clerk would have used where and when this person lived come first; the rest are kept, folded away, because a clerk can surprise */
      var want = langs && langs.keys, main = others, rest = [];
      if (want) { main = others.filter(function (x) { return want[x.lang]; }); rest = others.filter(function (x) { return !want[x.lang]; }); if (!main.length) { main = others; rest = []; } }
      if (want && rest.length) {
        var lab = {}; g.groups.forEach(function (x) { lab[x.lang] = x.label; });
        var parts = langs.notes.map(function (n) { return n.langs.map(function (l) { return lab[l] || l.charAt(0).toUpperCase() + l.slice(1); }).join(", ") + " (" + n.place + (n.from != null ? ", " + (n.to != null && n.to !== n.from ? n.from + "\u2013" + n.to : n.from) : "") + ")"; });
        box.append(el("p", "What the clerks wrote where and when they lived: " + parts.join(" \u00b7 "), "lf-filed lf-lang-why"));
      }
      function listFor(groups, withLeads) {
        var ul = el("ul", null, "lf-forms lf-forms-cols"), shown = Object.create(null), leads = [];
        groups.forEach(function (x) {
          x.forms.forEach(function (f) { shown[S.fold(f)] = 1; });
          if (x.forms.length) { var li = el("li"); li.append(el("b", x.label + ": "), document.createTextNode(x.forms.slice(0, 8).join(", ") + (x.forms.length > 8 ? " and " + (x.forms.length - 8) + " more case endings and spellings" : ""))); ul.append(li); }
        });
        groups.forEach(function (x) { x.leads.forEach(function (f) { var k = S.fold(f); if (!shown[k]) { shown[k] = 1; leads.push(f); } }); });
        if (leads.length && withLeads !== false) { var ll = el("li", null, "lf-leads"); ll.append(el("b", "Worth trying (never yet seen on a record): "), document.createTextNode(leads.slice(0, 14).join(", ") + (leads.length > 14 ? " and " + (leads.length - 14) + " more" : ""))); ul.append(ll); }
        return ul;
      }
      box.append(listFor(main));
      if (rest.length) {
        var n = rest.reduce(function (a, x) { return a + x.forms.length + x.leads.length; }, 0), dt = el("details", null, "lf-otherlangs"), sm = el("summary", "Show the other " + rest.length + " language" + (rest.length === 1 ? "" : "s") + ": not expected where they lived, kept in case a clerk used one");
        dt.append(sm, listFor(rest)); box.append(dt);
      }
    }
    if (sn) {
      var f = sn.family, pos = (f ? f.by.same.concat(f.by.attested, f.by.rule) : []).filter(function (x) { return x.toLowerCase() !== String(sn.name).toLowerCase(); });   /* the name itself is not another spelling of it */
      var links = sn.links || [], spelt = pos.length || (f && (f.by.lead.length || f.by["case-by-case"].length || f.notSame.length)) || sn.spelling.length || sn.sounds.length;
      if (spelt || links.length) {
        any = true;
        box.append(el("h4", "Surname: " + sn.name + (spelt ? " may be written" : "")));
        var u2 = el("ul", null, "lf-forms");
        function row(b, t) { var l = el("li"); l.append(el("b", b), document.createTextNode(t)); u2.append(l); }
        if (pos.length) row("Recorded spellings of the same name: ", pos.join(", "));
        if (f && f.by.lead.length) row("Worth trying, never yet seen on a record: ", f.by.lead.slice(0, 10).join(", ") + (f.by.lead.length > 10 ? " and " + (f.by.lead.length - 10) + " more" : ""));
        if (f && f.by["case-by-case"].length) row("Sometimes this family, sometimes another: ", f.by["case-by-case"].join(", "));
        if (sn.spelling.length) row("Close spellings in the Atlas's name lists (leads): ", sn.spelling.join(", "));
        if (sn.sounds.length) row("Names that sound alike (leads): ", sn.sounds.join(", "));
        if (f && f.notSame.length) row("Look alike, but a different name: ", f.notSame.slice(0, 6).map(function (x) { return x[0]; }).join(", "));
        if (u2.firstChild) box.append(u2);
        links.forEach(function (x) {
          var p = el("p", null, "lf-namelink"), a = el("a", "Look up " + sn.name + " on " + x.name + " \u2197");
          a.href = x.url; a.target = "_blank"; a.rel = "noopener"; a.title = "Your browser sends the name to " + x.name + " when you click.";
          p.append(a); box.append(p);
        });
      }
    }
    return any ? box : null;
  }
  function roleLabel(pe, people) {
    if (pe.role === "self") return pe.rel ? "Your " + pe.rel.replace(/-/g, " ") : "The person you asked about";
    var self = (people || []).filter(function (x) { return x.role === "self"; })[0], sg = self && (self.given && typeof self.given === "object" ? self.given.typed : self.given), who = sg ? sg + "'s " : "Their ";
    if (/^your /.test(pe.label || "")) return "Y" + pe.label.slice(1);
    return who + (pe.label || pe.role);
  }

  /* the name a box is headed by: with a birth name told, her first names and that name; a married name told as well is said under it */
  function shownName(pe) {
    if (!pe.maiden) return pe.name;
    var base = String(pe.name || ""), last = function (s) { return s && S.fold(base).slice(-S.fold(s).length - 1) === " " + S.fold(s); };
    if (last(pe.maiden)) return base;
    if (pe.married && last(pe.married)) base = base.slice(0, -pe.married.length).trim();
    return base ? base + " " + pe.maiden : pe.name;
  }

  /* [first, last] year the story tells of anyone, a decade told in words («born likely in the 1900s») included; null when it tells none */
  function toldYears(p) {
    var ys = [];
    function add(y) { if (typeof y === "number" && y > 1000 && y < 2100) ys.push(y); }
    add(p.born); add(p.left); add(p.endYear);
    (p.route || []).forEach(function (r) { add(r.year); });
    (p.kin || []).forEach(function (k) { (k.stops || []).forEach(function (x) { add(x.year); }); });
    (p.people || []).forEach(function (pe) { add(pe.born); (pe.events || []).forEach(function (e) { add(e.year); var d = e.type === "told" && /\b(\d{3}0)s\b/.exec(e.text); if (d) add(Number(d[1])); }); });
    return ys.length ? [Math.min.apply(null, ys), Math.max.apply(null, ys)] : null;
  }

  /* WHEN THE STORY DATES THE PERSON, for the place they lived with no year of its own: their birth and wedding (a year, or a decade told in words), and a child's birth.
     Each is {kind, label, from, to}; nothing is worked out that the words do not say. */
  function datedFacts(p) {
    var out = [], people = p.people || [], self = people.filter(function (x) { return x.role === "self"; })[0];
    function put(kind, label, from, to) { if (from > 1000 && from < 2100 && !out.some(function (d) { return d.kind === kind && d.from === from && d.to === to; })) out.push({ kind: kind, label: label, from: from, to: to }); }
    ((self && self.events) || []).forEach(function (e) {
      if (e.type === "told") {
        var m = /^(Born|Married)\b.*?\b(?:(early|mid|late) )?(\d{3}0)s$/.exec(e.text); if (!m) return;
        var d = Number(m[3]), part = { early: [0, 3], mid: [3, 6], late: [6, 9] }[m[2]] || [0, 9];
        put(m[1] === "Born" ? "b" : "m", e.text, d + part[0], d + part[1]);
      } else if ((e.type === "born" || e.type === "married") && e.year != null) put(e.type === "born" ? "b" : "m", (e.type === "born" ? "Born " : "Married ") + e.year, e.year, e.year);
    });
    if (typeof p.born === "number" && !out.some(function (d) { return d.kind === "b"; })) put("b", "Born " + p.born, p.born, p.born);
    people.forEach(function (x) {
      if (!(x.role === "child" || x.role === "line")) return;
      (x.events || []).forEach(function (e) { if (e.type === "born" && e.year != null) put("c", "A child born " + e.year, e.year, e.year); });
    });
    return out.sort(function (a, b) { return a.from - b.from; });
  }

  /* The names panel: how each person's names were written, in the languages of the clerks. A node for the page to place.
     `names` = {people: [{role, rel, name, given, surname, presumed}]}; nothing about a person is in it but the names the visitor typed. */
  function namesBlock(names, base) {
    var box = el("div", null, "lf-names"), any = false, seen = [];
    base = (base || "/").replace(/\/?$/, "/");
    /* two people who share a first name and a surname (the person asked about and his father, both Mirko) read the same: one card says both */
    var people = ((names && names.people) || []), cards = [];
    people.forEach(function (pe, i) {
      var inner = personNames(pe.given, pe.surname, base, pe.langs);
      if (!inner) return;
      var key = (pe.given ? pe.given.canon + "|" + pe.given.typed : "") + "|" + (pe.surname ? pe.surnameTyped || pe.surname.name : "") + "|" + inner.textContent;
      var hit = cards.filter(function (c) { return c.key === key; })[0];
      if (hit) { hit.pes.push(pe); hit.labels.push(roleLabel(pe, people) + (pe.presumed ? " (surname assumed the same)" : "")); return; }
      cards.push({ key: key, pe: pe, pes: [pe], inner: inner, labels: [roleLabel(pe, people) + (pe.presumed ? " (surname assumed the same)" : "")] });
    });
    var sg = (names && names.suggested) || [];
    if (sg.length) {
      var who = people.filter(function (x) { return x.role === "self"; })[0], sd = el("details", null, "lf-person lf-suggested"), ssm = el("summary"); sd.open = true; sd.raPeople = [];
      ssm.append(el("b", sg.map(function (x) { return x.name; }).join(", ")), el("span", " \u00b7 suggested spellings, not yet seen in a record of this person", "lf-filed")); sd.append(ssm);
      sg.forEach(function (x) { var inner = personNames(null, x, base, who && who.langs); sd.append(inner || el("p", x.name + ": the Atlas holds no other spelling of it yet. Search it as written, and note every spelling a register uses.", "lf-filed")); });
      cards.push({ node: sd });
    }
    cards.forEach(function (c, i) {
      any = true; if (c.node) { box.append(c.node); return; }
      var d = el("details", null, "lf-person"); if (i === 0) d.open = true;
      var sm = el("summary"); sm.append(el("b", shownName(c.pe) || roleLabel(c.pe, people)), el("span", " \u00b7 " + c.labels.join(", and "), "lf-filed"));
      d.append(sm, c.inner); d.raPeople = c.pes; box.append(d);
    });
    var cen = censusBlock(names && names.census, base); if (cen) { any = true; box.append(cen); }
    if (any) {
      var p = el("p", null, "cap"); p.append("Leads are where to look, not findings. ");
      var a = el("a", "Every spelling in the Atlas →"); a.href = base + "your-name/"; p.append(a); box.append(p);
    }
    return any ? box : null;
  }

  /* «Where the family names are most common»: once for the whole family, under the people's spellings. */
  function censusBlock(c, base) {
    if (!c || !c.rows || !c.rows.length) return null;
    var box = el("div", null, "lf-census"), SHOWN = 8;
    box.append(el("h4", "Where the family names are most common in Croatia, " + c.year),
      el("p", "From the census lists of the ten most common surnames in each town and municipality. They give the order only, no numbers, and a name missing from a list may still be borne there.", "lf-filed"));
    function placed(a) { if (!a.place) return el("b", a.n); var l = el("a", null); l.href = base + "place/" + encodeURIComponent(a.place) + "/"; l.append(el("b", a.n)); return l; }
    c.rows.forEach(function (r) {
      var d = el("section", null, "lf-cn"); d.append(el("h5", r.name));
      if (r.as) d.append(el("p", "The lists spell it " + r.as + ", with different accents from the story.", "lf-filed"));
      if (r.areas.length) {
        var ul = el("ol", null, "lf-cn-list");
        function item(a) {
          var li = el("li"); li.append(el("span", ordinal(a.rank), "lf-cn-rank"), " ");
          var where = el("span", null, "lf-cn-where"); where.append(placed(a), document.createTextNode(", " + (a.kind === "district" ? "a district of Zagreb" : a.county + (/county/i.test(a.county) ? "" : " County")) + (a.km != null && c.home ? " \u00b7 " + a.km + " km from " + c.home.name : "")));
          li.append(where); return li;
        }
        r.areas.slice(0, SHOWN).forEach(function (a) { ul.append(item(a)); }); d.append(ul);
        if (r.areas.length > SHOWN) { var more = el("details", null, "lf-cn-more"), rest = el("ol", null, "lf-cn-list"); r.areas.slice(SHOWN).forEach(function (a) { rest.append(item(a)); }); more.append(el("summary", "And " + (r.areas.length - SHOWN) + " more places"), rest); d.append(more); }
      } else d.append(el("p", "In no town\u2019s or municipality\u2019s ten most common surnames. " + censusElsewhere(r), "lf-cn-none"));
      if (r.counties.length) d.append(el("p", "Among the ten most common in a whole county: " + r.counties.slice(0, 6).map(function (x) { return x.n + " (" + ordinal(x.rank) + ")"; }).join(", ") + (r.counties.length > 6 ? " and " + (r.counties.length - 6) + " more" : "") + ".", "lf-filed"));
      if (r.country) d.append(el("p", "The " + (r.country === 1 ? "" : ordinal(r.country) + " ") + "most common surname in Croatia.", "lf-filed"));
      box.append(d);
    });
    if (c.around.length && c.home) {
      var det = el("details", null, "lf-cn-around"), held = c.around.some(function (a) { return a.family.length; });
      det.append(el("summary", "The ten most common surnames around " + c.home.name + " today"));
      var u = el("ul", null, "lf-forms");
      c.around.forEach(function (a) { var li = el("li"); li.append(placed(a), document.createTextNode(", " + a.km + " km: " + a.names.join(", "))); u.append(li); });
      det.append(u, el("p", held ? "Your family\u2019s " + c.around.reduce(function (s, a) { a.family.forEach(function (n) { if (s.indexOf(n) < 0) s.push(n); }); return s; }, []).join(", ") + " is among them." : "None of your family names is among them.", "lf-filed"));
      box.append(det);
    }
    var src = el("p", null, "lf-cn-src"), a = el("a", "Croatian Bureau of Statistics, Census " + c.year + " \u2197"); a.href = c.url; a.target = "_blank"; a.rel = "noopener";
    src.append("Source: ", a); box.append(src);
    return box;
  }

  /* The family as told: the parents named above the person, and the visitor below. Each card carries the place and the few forms of the name
     the catalogue holds. Nothing is drawn that the story did not say, and a missing parent is left out, not guessed. */
  function treeBlock(people, rel, opts) {
    var self = (people || []).filter(function (x) { return x.role === "self"; })[0];
    /* EDITING THE BOXES (the story page passes opts.onEdit). A box can be filled in by hand: the page turns what is typed into plain sentences in the
       story, so the story stays the one source and everything else re-reads from it. Only where the words exist to say it: "my father's mother ...". */
    var onEdit = opts && opts.onEdit, relS = self && self.rel ? String(self.rel).replace(/-/g, " ") : "";
    var canEdit = !!(onEdit && self && (self.me || /^(?:father|mother)$/.test(relS)) && !self.sought);
    var selfRef = self ? (self.me ? "I" : "my " + relS) : "";
    function slotOf(kind) { return { kind: kind, me: !!(self && self.me), ref: kind === "self" ? selfRef : kind === "spouse" ? selfRef : (self && self.me ? "my " : selfRef + "'s ") + kind }; }
    var fa = (people || []).filter(function (x) { return x.role === "father"; })[0], mo = (people || []).filter(function (x) { return x.role === "mother"; })[0];
    var eithers = (people || []).filter(function (x) { return x.role === "parent"; });   /* a parent the words do not say is the father or the mother */
    if (!self) return null;
    function forms(pe) {
      var out = [];
      if (pe.given && pe.given.groups) pe.given.groups.forEach(function (g) { g.forms.forEach(function (f) { if (out.length < 5 && out.indexOf(f) < 0 && S.fold(f) !== S.fold(pe.given.typed)) out.push(f); }); });
      var sn = pe.surname;
      if (sn && sn.family) sn.family.by.same.concat(sn.family.by.attested, sn.family.by.rule).forEach(function (f) { if (out.length < 8 && out.indexOf(f) < 0 && S.fold(f) !== S.fold(pe.surnameTyped)) out.push(f); });
      return out;
    }
    function card(pe, label, kind) {
      var c = el("div", null, "lf-card lf-card-" + pe.role + (pe.empty ? " lf-card-empty" : ""));
      c.raPerson = pe;
      c.append(el("div", label, "lf-card-role"), el("div", shownName(pe) || pe.nameNote || (pe.empty ? "Not in the story yet" : pe.me ? "The one telling the story" : "Name not given"), "lf-card-name"));
      if (pe.maiden) c.append(el("div", "maiden name" + (pe.married ? " · married name " + pe.married : ""), "lf-card-maiden"));
      var sg = pe.sheet ? [(pe.sheet.sugGiven || []).join(", "), (pe.sheet.sugSurname || []).join(", ")].filter(Boolean) : [];
      if (sg.length) c.append(el("div", "The name above is the record’s. Suggested, not yet seen in a record: " + sg.join(" · "), "lf-card-forms lf-card-suggested"));
      var hasBorn = (pe.events || []).some(function (e) { return e.type === "born" && e.place; });
      /* the places told of this person, in order, from the reading of the family (what used to be a row of pills under the story box) */
      var kinRoute = (opts && opts.kin || []).filter(function (k) { return (k.key && pe.key && k.key === pe.key) || (k.keys && pe.key && k.keys.indexOf(pe.key) > -1) || (!pe.key && k.label && new RegExp("\\b" + pe.role + "\\b", "i").test(k.label)); })[0], rs = kinRoute ? (kinRoute.stops || []).filter(function (x) { return x.info; }) : [];
      if (pe.name) c.setAttribute("data-person", shownName(pe));
      var jline = pe.empty ? "" : personLine(pe, rs); if (jline) c.setAttribute("data-journey", jline);
      /* THE FLAG OF THE TIME, AT BIRTH AND AT DEATH. David: «could we add the flag of the country in here, the flag at the time of that persons birth and death.» The
         flag is the Atlas's flag history of the country the place is in today (flagAt on its era rows), picked for the year told. With no year told it is today's flag,
         drawn faint and said so, because a flag of "now" must not read as a flag of "then". */
      var FB = ((opts && opts.base) || document.documentElement.getAttribute("data-base") || "/").replace(/\/?$/, "/"), marks = [];
      (function () {
        var b = rs.filter(function (x) { return x.role === "born" || x.role === "origin"; })[0];
        var by0 = (pe.events || []).filter(function (e) { return e.type === "born" && e.year != null; })[0];
        if (b && rs.indexOf(b) === 0) marks.push({ word: b.said === "born" ? "Born" : b.said === "from" ? "From" : "In", st: b, year: b.year != null ? b.year : by0 ? by0.year : null });
        var d = rs.filter(function (x) { return (x.ev || []).some(function (v) { return v.type === "died"; }); })[0];
        if (d) marks.push({ word: "Died", st: d, year: (d.ev.filter(function (v) { return v.type === "died"; })[0] || {}).year });
      })();
      /* the flag sits NEXT TO the birth or the death it belongs to, inside the line that already says it: «From Senj [flag] → Botswana 1954 → …», «Died 1999, Brisbane [flag]» */
      function flagImg(m) {
        var yr = m.year != null ? m.year : null, fl = flagFor(m.st.info, yr); if (!fl) return null;
        var cap = yr != null ? captionAt(m.st.info, yr) : null, im = el("img", null, "lf-cflag" + (yr == null ? " lf-cflag-now" : ""));
        var at = (m.word === "From" ? "From " : m.word === "In" ? "In " : m.word + " in ") + m.st.info.name;
        im.src = FB + "fl/" + encodeURIComponent(fl) + ".svg"; im.alt = "";
        im.title = yr != null ? at + ", " + yr + ": the flag of the time" + (cap && cap.polity ? ", under " + cap.polity : "") + " (from the Atlas's flag history of today's " + m.st.info.countryName + ")"
                              : at + ", year not told: this is today's flag of " + m.st.info.countryName + ". Add a year to see the flag of the time.";
        return im;
      }
      var flagOf = { start: null, died: null };
      marks.forEach(function (m) { var im = flagImg(m); if (im) flagOf[m.word === "Died" ? "died" : "start"] = im; });
      if (rs.length) {
        /* «From Zadar», born 1932: the year is the birth's, said on its own line, and not a year they came from there */
        var byr = (pe.events || []).filter(function (e) { return e.type === "born" && e.year != null; })[0];
        var rt = (rs[0].nat ? "" : SAID_TAG[rs[0].said] || "Places: ") + rs.map(function (x, i) { var own = !i && rs[0].said !== "born" && byr && x.year === byr.year; return (x.nat || x.info.name) + (x.year != null && !own ? " " + x.year : ""); }).join(" \u2192 ");
        /* a death told with a year and no place («who died in 2021») has no stop to sit on, so it ends the line */
        var dyr = (pe.events || []).filter(function (e) { return e.type === "died" && e.year != null && !e.place; })[0];
        if (dyr && !marks.some(function (m) { return m.word === "Died"; })) rt += " \u00b7 Died " + dyr.year;
        var rd = el("div", null, "lf-card-place lf-card-route"), rb = rt.indexOf(" \u2192 "), r1 = rb < 0 ? rt : rt.slice(0, rb);
        rd.append(document.createTextNode(r1)); if (flagOf.start) rd.append(flagOf.start); if (rb >= 0) rd.append(document.createTextNode(rt.slice(rb)));
        c.append(rd);
      }
      var bornSaid = false, yearSaid = false;
      if (!rs.length && pe.place && !hasBorn) {   /* "Born in" only for a place the story gives as the birth place: a nun «in Zagreb» was not born there for all we are told */
        var pw = String(typeof pe.place === "string" ? pe.place : pe.place.word).replace(/(^|[\s-])(\p{Ll})/gu, function (m0, a, b) { return a + b.toUpperCase(); }), pr = typeof pe.place === "string" ? pe.placeSaid || "" : pe.place.said || "";
        var near = pe.placeNear || (pe.place.nearTo && pe.place.nearTo.row ? String(pe.place.nearTo.row.n).replace(/\s*\(area\)$/, "") : "");
        var tag = SAID_TAG[pr] || "Places: ";
        if (pe.bornText && pr === "born") { tag = "Born " + pe.bornText + " in "; bornSaid = true; }
        var by = (pe.events || []).filter(function (e) { return e.type === "born" && e.year != null; })[0];
        if (!pe.bornText && by && pr === "born") { tag = "Born " + by.year + " in "; yearSaid = true; }
        var nat = pe.placeNat || pe.place.nat;
        c.append(el("div", nat || tag + pw + (near ? ", near " + near : ""), "lf-card-place"));
      }
      if (pe.bornText && !bornSaid) c.append(el("div", "Born " + pe.bornText, "lf-card-place lf-card-born"));
      (pe.events || []).forEach(function (e) {
        var t = e.type === "told" ? e.text : e.type === "alive" ? "Alive " + (e.approx ? "about " : "in ") + e.year : (e.type === "born" ? "Born" : e.type === "married" ? "Married" : e.type === "lived" ? (e.said === "lived" ? "Lived" : e.said === "moved" ? "Moved" : "In") : "Died") + (e.year != null ? " " + e.year : "") + (e.place ? (e.year != null ? ", " : e.type === "lived" && !/^(?:lived|moved)$/.test(e.said || "") ? " " : " in ") + e.place : "") + (e.cause ? " (" + e.cause + ")" : "");
        if (pe.maiden && e.type === "told" && S.fold(e.text) === S.fold("Born " + pe.maiden)) return;   /* it heads the box now */
        if (e.type === "born" && pe.bornText && !e.place) return;
        if (e.type === "born" && yearSaid) return;
        if (e.type === "born" && rs.length && rs[0].said === "born") return;   /* the route line already begins with where they were born */
        var ev = el("div", t, "lf-card-place lf-card-ev"); if (e.type === "died" && flagOf.died) { ev.append(flagOf.died); flagOf.died = null; } else if (e.type === "born" && flagOf.start && !rs.length) { ev.append(flagOf.start); flagOf.start = null; }
        c.append(ev);
      });
      if (pe.occupation) c.append(el("div", "Work: " + pe.occupation, "lf-card-forms"));
      if (pe.counts) { var cb = []; ["children", "grandchildren", "sons", "daughters"].forEach(function (k2) { if (pe.counts[k2] != null) cb.push(pe.counts[k2] + " " + k2); }); if (cb.length) c.append(el("div", "Told: " + cb.join(", "), "lf-card-forms")); }
      var f = forms(pe); if (f.length) c.append(el("div", "Also written: " + f.join(", "), "lf-card-forms"));
      if (pe.presumed) c.append(el("div", "Surname assumed the same", "lf-card-forms"));
      if (canEdit && kind) editor(c, pe, slotOf(kind), label);
      return c;
    }
    /* the small form inside a box: what is typed becomes sentences, the page re-reads, the tree is drawn again with it */
    function editor(c, pe, slot, label) {
      var btn = el("button", pe.empty || (!pe.name && !(pe.events || []).length && !pe.place) ? "+ Add details" : "Add or change details", "lf-edit"); btn.type = "button";
      var form = null;
      btn.addEventListener("click", function () {
        var host = btn.parentNode || c;   /* the box, or wherever the page has put the box's button (the story page puts it in the selected person's panel) */
        if (form) { form.remove(); form = null; host.classList.remove("editing"); btn.setAttribute("aria-expanded", "false"); return; }
        form = el("form", null, "lf-form"); host.classList.add("editing"); btn.setAttribute("aria-expanded", "true");
        var spouse = slot.kind === "spouse", me = slot.kind === "self" && slot.me, f = {};
        function field(key, text, ph, small) { var l = el("label", null, small ? "sm" : ""), i = el("input"); i.type = "text"; i.placeholder = ph || ""; i.autocomplete = "off"; l.append(el("span", text), i); form.append(l); f[key] = i; }
        if (!me) field("name", spouse ? "Their name" : "Name", pe.name ? "now: " + pe.name : "first name and surname");
        if (spouse) { field("married", "Married in (year)", "1975", true); field("marriedAt", "Married at (place)", "a town", true); }
        else {
          field("born", "Born in (year)", "1898", true); field("bornAt", "Born at (place)", "a town", true);
          if (!me) { field("died", "Died in (year)", "1984", true); field("diedAt", "Died at (place)", "a town", true); }
          field("lived", me ? "Live in" : "Lived in", "a town or country");
          field("work", "Work", "stonemason, nurse, …");
        }
        field("note", "Anything else", "a sentence about them");
        var row = el("div", null, "lf-form-row"), go = el("button", "Add to the story"), no = el("button", "Cancel"); go.type = "submit"; no.type = "button"; row.append(go, no); form.append(row);
        form.append(el("p", "This is written into your story as plain sentences, so you can read and change it there.", "lf-form-note"));
        no.addEventListener("click", function () { btn.click(); });
        form.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var v = {}; Object.keys(f).forEach(function (k) { v[k] = f[k].value.replace(/\s+/g, " ").trim(); });
          if (!Object.keys(v).some(function (k) { return v[k]; })) { btn.click(); return; }
          onEdit(slot, v);
        });
        host.append(form); var first = form.querySelector("input"); if (first) first.focus();
      });
      c.append(btn);
    }
    var tree = el("div", null, "lf-tree"), others = (people || []).slice();
    function gen(cls) { var g = el("div", null, "lf-gen " + (cls || "")); tree.append(g); return g; }
    var gps = (people || []).filter(function (x) { return x.role === "grandfather" || x.role === "grandmother"; }), sp = (people || []).filter(function (x) { return x.role === "spouse"; })[0];
    /* A STORY ABOUT ONE PARENT THAT ALSO TELLS THE OTHER'S PARENTS: each generation is a row, with the page person's side on the left (they stand on the left of the
       couple) and the other parent's on the right, so the two sides are never run together in one line of boxes */
    var twoSides = !self.me && !self.sought && /^(?:father|mother)$/.test(String(self.rel || "")) && /^[FM]$/.test(self.key || "") && gps.some(function (x) { return /^S[FM]+$/.test(x.key || ""); });
    var ups = (people || []).filter(function (x) { return x.role === "inlaw" && x.up; });
    /* HOW FAR UP: counted from the person the tree is about. Parents are 1, grandparents 2; every generation above that has a row of its own. */
    var base = self.me || !/^[FM]+$/.test(self.key || "") ? 0 : self.key.length;
    function upBy(x) { return x.depth ? x.depth : /^[FM]+$/.test(x.key || "") ? x.key.length - base : 2; }
    var high = twoSides ? [] : gps.filter(function (x) { return upBy(x) > 2; }); gps = twoSides ? [] : gps.filter(function (x) { return upBy(x) <= 2; });
    var otherUp = [];
    if (twoSides) {
      var all2 = (people || []).filter(function (x) { return x.role === "grandfather" || x.role === "grandmother"; });
      /* how many steps above the couple: the page person's grandparents are 1 (their parents are the father and mother boxes), the other parent's own parents are 1 */
      var level = function (x) { var k = String(x.key || ""); return /^S[FM]+$/.test(k) ? k.length - 1 : x.depth ? x.depth : /^[FM]+$/.test(k) ? k.length - 1 : 2; };
      var cap2 = function (x) { var lb = x.label || x.role; if (/^(?:mother|father)'s /.test(lb)) lb = "your " + self.rel + "'s " + lb; return lb.charAt(0).toUpperCase() + lb.slice(1); };
      var sideBox = function (row, mine) { var box = el("div", null, "lf-side"), r = el("div", null, "lf-side-row"); box.append(el("div", "Your " + (mine ? self.rel : self.rel === "father" ? "mother" : "father") + "'s side", "lf-side-h"), r); row.append(box); return r; };
      var theirs = function (x) { return /^S[FM]+$/.test(x.key || ""); };
      all2.map(level).filter(function (d, i, a) { return d > 1 && a.indexOf(d) === i; }).sort(function (a, b) { return b - a; }).forEach(function (d) {
        var row = gen("lf-grand lf-sides");
        [true, false].forEach(function (mine) { var mem = all2.filter(function (x) { return level(x) === d && theirs(x) !== mine; }).sort(function (a, b) { return String(a.key).localeCompare(String(b.key)); }); var r = sideBox(row, mine); mem.forEach(function (x) { r.append(card(x, cap2(x))); }); if (!mem.length) r.parentNode.classList.add("lf-side-none"); });
        tree.append(el("div", null, "lf-tie"));
      });
      otherUp = all2.filter(function (x) { return theirs(x) && level(x) === 1; }).sort(function (a, b) { return String(a.key).localeCompare(String(b.key)); }).map(function (x) { return { pe: x, label: cap2(x) }; });
    }
    high.map(upBy).filter(function (d, i, all) { return all.indexOf(d) === i; }).sort(function (a, b) { return b - a; }).forEach(function (d) {
      var row = gen("lf-grand lf-great");
      high.filter(function (x) { return upBy(x) === d; }).sort(function (a, b) { return String(a.key).localeCompare(String(b.key)); }).forEach(function (x) { var lb = x.label || x.role; row.append(card(x, lb.charAt(0).toUpperCase() + lb.slice(1))); });
      tree.append(el("div", null, "lf-tie"));
    });
    if (gps.length || ups.length) {
      var g0 = gen("lf-grand"), sided = gps.every(function (x) { return /^[FM][FM]$/.test(x.key || ""); });
      /* in a story about «my father», the row above his parents is «your father's mother's father»: «mother's father» alone reads as the teller's own mother's */
      var upOf = self.rel && !self.me && !self.sought ? "Your " + String(self.rel).replace(/-/g, " ") + "'s " : "";
      var upLabel = function (x) { var lb = x.label || x.role; return upOf && /^(?:mother|father)'s /.test(lb) ? upOf + lb : lb.charAt(0).toUpperCase() + lb.slice(1); };
      /* the parents' parents sit in two groups, the father's side and the mother's, so four boxes do not wrap into a pile */
      if (sided) [["F", "Father's side"], ["M", "Mother's side"]].forEach(function (sd) {
        var mem = gps.filter(function (x) { return x.key.charAt(0) === sd[0]; }); if (!mem.length) return;
        var box = el("div", null, "lf-side"), row = el("div", null, "lf-side-row"); box.append(el("div", sd[1], "lf-side-h"));
        mem.forEach(function (x) { row.append(card(x, upLabel(x))); });
        box.append(row); g0.append(box);
      });
      else gps.forEach(function (x) { g0.append(card(x, upLabel(x))); });
      ups.forEach(function (x) { var lb = String(x.label || "step-parent"); g0.append(card(x, lb.charAt(0).toUpperCase() + lb.slice(1))); });
      tree.append(el("div", null, "lf-tie"));
    }
    var besides = (people || []).filter(function (x) { return x.role === "psib" || (x.role === "inlaw" && !x.up); });
    if (fa || mo || canEdit || besides.length || eithers.length || otherUp.length) { var g1 = gen("lf-parents" + (twoSides ? " lf-sides" : "")), rowEl = g1; if (twoSides) g1 = sideBox(rowEl, true); var cap = function (x) { return x.charAt(0).toUpperCase() + x.slice(1); };
      var kinOf = self.rel && !self.me && !self.sought ? "Your " + String(self.rel).replace(/-/g, " ") + "'s " : "";
      /* with editing on, both parents are drawn even when the story names neither: an empty box, to be filled in */
      if (!fa && canEdit && !eithers.length) fa = { role: "father", name: "", empty: true }; if (!mo && canEdit && !eithers.length) mo = { role: "mother", name: "", empty: true };
      var putBeside = function (x) { g1.append(card(x, cap(x.label || "Spouse"))); };
      /* a parent's brothers and sisters stand beside that parent: the father's to his left, the mother's to her right */
      besides.filter(function (x) { return x.role === "psib" && x.side === "father"; }).forEach(putBeside);
      if (fa) g1.append(card(fa, self.sought && fa.label ? cap(fa.label) : kinOf ? cap(kinOf) + "father" : "Father", "father")); if (mo) g1.append(card(mo, self.sought && mo.label ? cap(mo.label) : kinOf ? cap(kinOf) + "mother" : "Mother", "mother"));
      eithers.forEach(function (x) { g1.append(card(x, kinOf ? cap(kinOf) + "parent" : "Parent")); });
      besides.filter(function (x) { return !(x.role === "psib" && x.side === "father"); }).forEach(putBeside);
      if (twoSides) { var r2 = sideBox(rowEl, false); otherUp.forEach(function (o) { r2.append(card(o.pe, o.label)); }); if (!otherUp.length) r2.parentNode.classList.add("lf-side-none"); }
      tree.append(el("div", null, "lf-tie")); }
    /* the people between are drawn even when the story names nobody there: "my grandfather was Mirko" has a parent between him and you */
    function gap(n, above) { for (var i = 0; i < n; i++) { if (!above) tree.append(el("div", null, "lf-tie")); var gg = gen("lf-gap"), ph = el("div", null, "lf-card lf-card-you"); ph.append(el("div", n > 1 && i === 0 ? "Parent of yours, not named" : i === n - 1 && self.parentSide ? "Your " + self.parentSide + ", not named" : "Your parent, not named", "lf-card-role"), el("div", "Not in the story yet: name them to add them here", "lf-card-place")); gg.append(ph); if (above) tree.append(el("div", null, "lf-tie")); } }
    if (self.me && !fa && !mo && gps.length) gap(1, true);
    /* BROTHERS AND SISTERS HAVE PARENTS. David: «if he has siblings, surely we should show unknown parents». When the story names the person's brothers or sisters but not their parents,
       the parents are drawn above the row as boxes waiting to be told, the way a father's parents already are. */
    if (((opts && opts.siblings) || []).length && !fa && !mo && !eithers.length && !self.me && !self.sought) {
      var gsb = gen("lf-parents"), whoS = String(self.name || "").split(/\s+/)[0];
      gsb.append(card({ role: "father", name: "", empty: true }, whoS ? whoS + "'s father" : "Their father"), card({ role: "mother", name: "", empty: true }, whoS ? whoS + "'s mother" : "Their mother"));
      tree.append(el("div", null, "lf-tie"));
    }
    var g2 = gen(); g2.append(card(self, self.sought ? self.label : self.me ? "You" : self.rel ? "Your " + (self.parentSide ? (self.parentSide === "mother" ? "maternal " : "paternal ") : "") + self.rel.replace(/-/g, " ") : "The person you asked about", "self"));
    var sps = (people || []).filter(function (x) { return x.role === "spouse"; });
    var rl0 = String(self.rel || "");
    sps.forEach(function (x, i) { g2.append(card(x, x.label && (i || x.told) ? x.label.charAt(0).toUpperCase() + x.label.slice(1) : self.me ? "Your partner" : self.rel === "father" ? "Wife, your mother" : self.rel === "mother" ? "Husband, your father" : /(?:father|uncle|brother)$/.test(rl0) ? "His wife" : /(?:mother|aunt|sister)$/.test(rl0) ? "Her husband" : "Spouse", i ? "" : "spouse")); });
    /* godparents are close to the family and not of it: a row of their own at the foot, under their own word, never between a parent and a child */
    var told = function (role, x) { return { role: role, name: x.name, events: x.said ? [{ type: "told", text: x.said }] : [] }; };
    var cap1 = function (x) { var v = String(x || "sibling"); return v.charAt(0).toUpperCase() + v.slice(1); };
    /* «Ben\u2019s sister» is told through someone else: in the couple\u2019s row she wrapped under them and read as their child */
    var through = function (sb) { return /^(?!your\b)\S+\u2019s\s/i.test(String(sb.label || "")); };
    var done = function () {
      [["Also in the story", ((opts && opts.siblings) || []).filter(through), "sibling"], ["Godparents", (opts && opts.godparents) || [], "godparent"]].forEach(function (part) {
        if (!part[1].length) return;
        tree.append(el("div", part[0], "lf-side-h lf-god-h")); var row = gen("lf-godparents");
        part[1].forEach(function (x) { row.append(card(told(part[2], x), cap1(x.label || x.rel))); });
      });
      return tree;
    };
    /* THE SIBLINGS THE STORY NAMES ("he had a brother Robert and a sister Ada") stand beside the person they are siblings of, on the same row, as told */
    ((opts && opts.siblings) || []).filter(function (sb) { return !through(sb); }).forEach(function (sb) { g2.append(card(told("sibling", sb), cap1(sb.label || sb.rel))); });
    if (!sps.length && canEdit) g2.append(card({ role: "spouse", name: "", empty: true }, self.me ? "Your partner" : self.rel === "father" ? "Wife, your mother" : "Husband, your father", "spouse"));
    var kids = (people || []).filter(function (x) { return x.role === "child" && !x.ofSubject; });
    var rl = String(self.rel || ""), between = /grand/.test(rl) && !self.me ? (rl.match(/great/g) || []).length + 1 : 0;
    /* THE ANCESTOR'S OWN CHILDREN, as told: a row under the couple. They are the generation between the ancestor and you, so they take the place of one «parent, not named»;
       the grandmother is one of them but which one is not said, so she is a card of her own beneath, never placed on a name. */
    var lk = (people || []).filter(function (x) { return x.role === "child" && x.ofSubject; }), lg = (people || []).filter(function (x) { return x.role === "line"; })[0];
    if (!self.me && (lk.length || lg)) {
      g2.classList.add("lf-couple");
      tree.append(el("div", null, "lf-tie"));
      if (lk.length) { var gk = gen("lf-kids"); lk.forEach(function (x) { var lb = String(x.label || "child"); gk.append(card(x, lb.charAt(0).toUpperCase() + lb.slice(1))); }); }
      if (lk.length && !lg && /grandparent$|grand(?:father|mother)$/.test(String(self.rel || ""))) tree.append(el("div", "The story does not say which of these, if any, is your parent.", "lf-line-note"));
      if (lg) {
        var gl = gen("lf-line"), lc = card(lg, "Your grandmother"); lc.classList.add("lf-card-line");
        if (lk.length) gl.append(el("div", "One of the " + (lk.length > 1 ? lk.length + " children above" : "children above") + ". The story does not say which.", "lf-line-note"));
        gl.append(lc);
      }
      between = Math.max(0, between - 1);
    }
    if (between) gap(between);
    if (self.me) { if (kids.length) { tree.append(el("div", null, "lf-tie")); var g4 = gen(); kids.forEach(function (x) { g4.append(card(x, "Your child")); }); } return done(); }
    if (self.sought || !self.rel) return done();   /* "you" are on the tree only when the story says they are related */
    tree.append(el("div", null, "lf-tie"));
    /* «my ancestor»: related, but how far back is not said, so nobody is drawn as their child */
    if (/^(?:ancestor|forefather|forebear)$/.test(rl)) {
      var gu = gen("lf-gap"), un = el("div", null, "lf-card lf-card-you"); un.append(el("div", "Generations between", "lf-card-role"), el("div", "The story does not say how many there are, or through which child the line runs", "lf-card-place")); gu.append(un);
      tree.append(el("div", null, "lf-tie"));
    }
    var g3 = gen(), you = el("div", null, "lf-card lf-card-you"); you.append(el("div", "You", "lf-card-role"), opts && opts.teller ? el("div", opts.teller, "lf-card-name") : el("div", "who is asking", "lf-card-place")); g3.append(you);
    if (kids.length) { tree.append(el("div", null, "lf-tie")); var g5 = gen(); kids.forEach(function (x) { g5.append(card(x, "Your child")); }); }
    return done();
  }

  /* ONE NUMBER PER PERSON, ON THEIR BOX IN THE FAMILY AND ON THEIR NAMES. David: «could we number the people so e.g. names and spellings can easily be correlated?»
     Numbered in the order the family is drawn, for the people who have a names box (an unnamed son has none, and gets no number). The names boxes are put in the
     same order, and each end taps through to the other. `tree` and `names` are the nodes treeBlock and namesBlock made from the same people. */
  function numberPeople(cardPeople, boxPeople) {
    var n = 0;
    return cardPeople.map(function (pe) {
      for (var b = 0; b < boxPeople.length; b++) if (pe && (boxPeople[b] || []).indexOf(pe) > -1) return { no: ++n, box: b };
      return null;
    });
  }
  function numberBadge(no) { var b = el("span", String(no), "lf-no"); b.title = "Person " + no + " in this story"; return b; }
  function linkPeople(tree, names) {
    if (!tree || !names) return;
    var cards = [].slice.call(tree.querySelectorAll(".lf-card")), boxes = [].slice.call(names.querySelectorAll("details.lf-person")), last = null;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function show(t, where) { t.scrollIntoView({ behavior: still ? "auto" : "smooth", block: where }); t.classList.add("lf-card-hit"); setTimeout(function () { t.classList.remove("lf-card-hit"); }, 1600); }
    function button(text, go) { var b = el("button", text, "lf-jump"); b.type = "button"; b.addEventListener("click", go); return b; }
    var foot = names.querySelector(":scope > .lf-census, :scope > .cap");
    numberPeople(cards.map(function (c) { return c.raPerson; }), boxes.map(function (d) { return d.raPeople; })).forEach(function (hit, i) {
      if (!hit) return;
      var c = cards[i], d = boxes[hit.box], role = c.querySelector(".lf-card-role"), sum = d.querySelector("summary");
      c.setAttribute("data-no", hit.no); if (role) role.prepend(numberBadge(hit.no));
      var down = button("Spellings \u2193", function () { d.open = true; show(d, "start"); }), edit = c.querySelector(".lf-edit");
      down.setAttribute("aria-label", "How person " + hit.no + "\u2019s name is written"); if (edit) c.insertBefore(down, edit); else c.append(down);
      var b = numberBadge(hit.no), first = sum.querySelector("b"); sum.insertBefore(b, first);
      d.append(button("\u2191 " + hit.no + " in the family", function () { show(c, "center"); }));
      if (d !== last) { names.insertBefore(d, foot); last = d; }
    });
  }

  /* The others the story names by what they are to someone ("her father Ola, born 1868"): small cards under the tree, as told. */
  function othersBlock(others, siblings) {
    var sibs = Object.create(null); (siblings || []).forEach(function (x) { sibs[x.rel + "|" + S.fold(x.name)] = 1; });
    var list = (others || []).filter(function (o) { return !o.inTree && !sibs[o.kin + "|" + S.fold(o.name)]; }); if (!list.length) return null;
    var box = el("div", null, "lf-others"); box.append(el("div", "Also named in the story", "lf-others-h"));
    var row = el("div", null, "lf-others-row");
    list.forEach(function (o) {
      var c = el("div", null, "lf-other"); c.append(el("div", o.name || "Name not given", "lf-other-name"), el("div", (o.poss ? o.poss + " " : "") + o.kin + (o.born != null ? " \u00b7 born " + o.born : "") + (o.died != null ? " \u00b7 died " + o.died : ""), "lf-other-rel")); row.append(c);
    });
    box.append(row); return box;
  }
  /* A FOLDED ROW REMEMBERS WHETHER IT WAS OPEN, FOR THIS TAB'S SESSION: a native <details> whose open state is kept under a key in sessionStorage, restored when the row is drawn again. Nothing leaves the browser. */
  var FOLD_KEY = "ra-story-fold";
  function foldState() { try { return JSON.parse(sessionStorage.getItem(FOLD_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function foldMemory(d, key) {
    if (!d || !key) return d;
    if (foldState()[key]) d.open = true;
    d.addEventListener("toggle", function () { var st = foldState(); st[key] = d.open ? 1 : 0; try { sessionStorage.setItem(FOLD_KEY, JSON.stringify(st)); } catch (e) { /* a private window: it is just not remembered */ } });
    return d;
  }
  /* THE ONE LINE UNDER THE TITLE: what the story tells of the person, in the direction it was told. Each place keeps the word the story gave it (born in, from, lived in, died in, moved to),
     so a death is never an "arrival" and an origin is never a destination. Two or more places of origin are two family lines (my mother's father came from Cork and my father's mother from
     Lviv), not one journey, and are said as that. When the story names no route for the person, each family member's own stops are said under their own label. Invented: no fact is added. */
  function ledeStops(stops, born) {
    var list = (stops || []).filter(function (x) { return x && x.info && x.role !== "mention"; });
    if (!list.length) return "";
    var prevUntil = null;   /* «lived in Senj until 1951, then moved to Johannesburg»: the year they left is the year they came, said once */
    function yr(x) {
      var y = x.year != null && !(born != null && x.year === born && x.said !== "born" && x.role !== "born") && x.year !== prevUntil ? " in " + x.year : "", u = x.until != null ? " until " + x.until : "";
      return y && u ? y + "," + u : y || u;   /* the year of a birth is not the year of a death or a move */
    }
    function age(x) { return x.age > 0 ? (x.approx ? " at about age " : " at age ") + x.age : ""; }
    var origins = list.filter(function (x) { return !x.fam && (x.said === "from" || x.role === "origin"); }), seenO = Object.create(null);
    origins = origins.filter(function (x) { var k = x.info.name; if (seenO[k]) return false; seenO[k] = 1; return true; });
    if (origins.length >= 2) {
      var rest = list.filter(function (x) { return origins.indexOf(x) < 0 && !seenO[x.info.name]; }).map(function (x) { return (x.said === "died" ? "died in " : x.said === "born" ? "born in " : x.said === "lived" ? "lived in " : "in ") + x.info.name + yr(x); });
      var names = origins.map(function (x) { return x.info.name; }), lst = names.length === 2 ? names.join(" and ") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
      return "places of origin told: " + lst + " (two family lines, not one journey)" + (rest.length ? "; " + rest.join(", ") : "");
    }
    var out = "", prev = "", famFrom = false, also = [];
    list.forEach(function (x, xi) {
      var n = x.info.name, kind = x.said === "born" || (x.role === "born" && !x.said) ? "born" : x.said === "died" ? "died" : x.said === "from" || x.role === "origin" ? "from" : x.said === "lived" ? "lived" : x.said === "married" ? "married" : x.said === "moved" ? "moved" : "none", seg;
      if (famFrom && (kind === "moved" || kind === "none")) { also.push(n + yr(x)); return; }   /* after «born in X, family from Y», a further place is not told to be this person's move */
      if (kind === "born") seg = "born in " + n + yr(x);
      else if (kind === "died") seg = "died in " + n + yr(x);
      else if (kind === "from") { famFrom = !!(x.fam || prev === "born"); seg = (famFrom ? "family from " : "from ") + n + (x.until != null && !(list[xi + 1] && list[xi + 1].year === x.until) ? " (left in " + x.until + ")" : ""); }   /* the year they left, said once: with the place they went to when that has the same year */
      else if (kind === "lived") seg = "lived in " + n + yr(x);
      else if (kind === "married") seg = "married in " + n + yr(x);
      else if (kind === "none") seg = "in " + n + yr(x) + age(x);
      else seg = !prev ? "moved to " + n + yr(x) + age(x) : prev === "from" ? "to " + n + yr(x) + age(x) : "then moved to " + n + yr(x) + age(x);
      out += !out ? seg : prev === "from" && kind === "moved" ? " " + seg : ", " + seg;
      prev = kind; prevUntil = x.until != null && kind !== "from" ? x.until : null;   /* «from Senj» does not say «until»: the year is said with the place they went to */
    });
    if (also.length) out += "; also told: " + also.join(", ");
    return out;
  }
  /* ONE SHORT JOURNEY LINE FOR A PERSON'S CARD: where they started and where they went, then when they were born and died, each with the word the story gave it («from Ireland to Brisbane in 1948 · born 1901 ·
     died 1982»). It replaces the separate route, birth and death lines the box used to stack; those stay in the person's own panel. Nothing is added to what the person's events and places already say. */
  function personLine(pe, rs) {
    if (!pe) return "";
    var evs = pe.events || [], b = evs.filter(function (e) { return e.type === "born"; })[0], d = evs.filter(function (e) { return e.type === "died"; })[0];
    var stops = (rs || []).filter(function (x) { return x && x.info && x.role !== "mention"; });
    var route = stops.length ? ledeStops(stops, b && b.year != null ? b.year : null) : "";
    var parts = [];
    if (!route && pe.place) {
      var w = typeof pe.place === "string" ? pe.place : pe.place.word, nm = String(w || "").replace(/(^|[\s-])(\p{Ll})/gu, function (m0, a, c) { return a + c.toUpperCase(); }), said = typeof pe.place === "string" ? pe.placeSaid || "" : pe.place.said || "";
      if (nm && !(b && b.place)) parts.push((said === "born" ? "born in " : said === "from" ? "from " : said === "lived" ? "lived in " : said === "died" ? "died in " : "in ") + nm);
    } else if (route) parts.push(route);
    var hasBorn = /(?:^|, )born in /.test(route), hasDied = /(?:^|, )died in /.test(route);
    if (b && !hasBorn) parts.push("born " + [b.year != null ? (b.approx ? "about " : "") + b.year : "", b.place ? "in " + b.place : ""].filter(Boolean).join(" ").replace(/^(\d{3,4}) in /, "$1 in ") || "born");
    else if (!b && pe.bornText) parts.push("born " + pe.bornText);
    if (d && !hasDied) parts.push("died" + (d.year != null ? " " + d.year : "") + (d.place ? " in " + d.place : "") + (d.cause ? " (" + d.cause + ")" : ""));
    var out = parts.filter(Boolean).join(" \u00b7 ");
    return out ? cap1(out) : "";
  }
  function ledeOf(f, people, text) {
    f = f || {};
    if (/\badopt(?:ed|ion|ive)\b|\b(?:birth|biological|natural)\s+(?:mother|father|parents?)\b/i.test(String(text || ""))) { var a0 = (f.route || []).filter(function (x) { return x.info; })[0]; return "An adoption story" + (a0 ? ": " + a0.info.name + (a0.year != null ? ", " + a0.year : "") : "") + ". Adoption records are usually sealed or restricted; the first step below says who to ask."; }
    /* a birth the story puts in a place comes first, and a "came from" somewhere else is then the family's, not a place the person set out from */
    var route = f.route || [], self = (people || []).filter(function (x) { return x.role === "self"; })[0], be = self && (self.events || []).filter(function (e) { return e.type === "born" && e.place; })[0];
    if (be && route.length && !route.some(function (x) { return x.said === "born" || x.role === "born"; })) {
      var bn = String(be.place).split(",")[0];
      route = [{ info: { name: bn }, said: "born", year: be.year != null ? be.year : null }].concat(route.filter(function (x) { return x.info && x.info.name !== bn; }).map(function (x) { return x.said === "from" || x.role === "origin" ? Object.assign({}, x, { fam: true }) : x; }));
    }
    var line = ledeStops(route, f.born), who = f.name ? "" : f.rel ? "Your " + String(f.rel) + ": " : "";
    if (line) return (who && !/^places of origin/.test(line) ? who + line : cap1(line)) + ".";
    var bits = [];
    (f.kin || []).forEach(function (k) { var l = ledeStops(k.stops, null); if (!l || bits.length >= 3) return; var lb = k.label || "family"; bits.push((bits.length && /^(?:your|the|their|his|her|family)\b/i.test(lb) ? lb.charAt(0).toLowerCase() + lb.slice(1) : cap1(lb)) + ": " + l); });   /* «your father» goes small after «;», a name (Dermot) keeps its capital */
    return bits.length ? bits.join("; ") + "." : "";
  }
  function cap1(x) { return String(x).charAt(0).toUpperCase() + String(x).slice(1); }
  /* WORDS THAT TELL NOTHING YET: a lone surname, a lone first name, a word the Atlas does not know. Say what the page saw and what to add, instead of nothing. */
  function untold(t, d) {
    t = String(t || "").trim(); if (!t) return "";
    var ws = t.split(/\s+/);
    if (ws.length <= 3) {
      var w = ws[ws.length - 1].replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""), f = S.fold(w);
      if (/^\p{Lu}\p{L}{2,}$/u.test(w) && ws.length === 1) {
        if (d && d.given && d.given[f]) return "\u201c" + w + "\u201d reads as a first name. Add where and when they lived, for example \u201c" + w + " was born in Senj in 1890\u201d.";
        return "\u201c" + w + "\u201d looks like a surname. Add a place and a year, for example \u201c" + w + " from Senj, born 1890\u201d, or look the name up on the Surnames page.";
      }
      if (ws.length === 1) return "I could not read \u201c" + w + "\u201d as a name or a place. Check the spelling, or add where someone was born or lived.";
    }
    return "I could not find a place or a person to follow in these words yet. Add where someone was born or lived, for example \u201cborn in Senj, Croatia\u201d.";
  }
  /* PLACES AND NAMES THE ATLAS DID NOT RECOGNISE, said in the status line: «Xyzzyville» after «born in» is left off the map and the plan, and a reader should be told so and what to do. */
  function unplacedNote(t, r) {
    var list = [];
    ((r && r.problems) || []).forEach(function (x) {
      if (!/^unread-(?:name|place)$/.test(x.code) || !x.span || !x.words || !x.words[0]) return;
      var before = String(t || "").slice(Math.max(0, x.span[0] - 12), x.span[0]);
      if (/\b(?:married|wed|wedded|engaged|betrothed)\s+to\s+$/i.test(String(t || "").slice(Math.max(0, x.span[0] - 22), x.span[0]))) return;   /* «married to Rosa» names the wife, who is no place left off the map */
      if ((x.code === "unread-place" || /\b(?:in|at|from|to|near|into)\s+$/i.test(before)) && list.indexOf(x.words[0]) < 0) list.push(x.words[0]);
    });
    if (!list.length) return "";
    var q = list.slice(0, 3).map(function (w) { return "\u201c" + w + "\u201d"; }), nm = q.length === 1 ? q[0] : q.slice(0, -1).join(", ") + " and " + q[q.length - 1];
    return "I did not recognise " + nm + " as a place, so " + (q.length === 1 ? "it is" : "they are") + " left off the map and the plan. Check the spelling, or add the country or region (for example \u201c" + list[0] + ", Ohio\u201d); the rest is read as written.";
  }
  /* ---- WHAT THE READER HAS FOUND SO FAR, A LINE AT A TIME ------------------------------------------------------------------------
     David: «is there a way to show "thinking" better?». The box said one line, «Reading what you wrote…», for as long as the read took. This is the list that replaces it. Every line is a
     real result the moment it is known, never an animation: who the story is about (read from the words alone, nothing downloaded), the file of names and places while it is coming in, each
     given name with the other ways it is written, and each place as it is looked up, one by one. A lookup that does not come back is a line that says so, and the read goes on with what it
     has. People come before places whatever the order they arrive in. Pure: the page draws `lines()`, the tests read it. */
  var PROG_RANK = { who: 0, data: 1, name: 2, place: 3 };
  function createReadProgress(onChange) {
    var items = [], seq = 0, over = false;
    function find(key) { for (var i = 0; i < items.length; i++) if (items[i].key === key) return items[i]; return null; }
    function tell() { if (typeof onChange === "function") onChange(self); }
    var self = {
      /* state: "wait" (being looked up), "done", "note" (done, with something to choose), "fail" (could not be done: the page says so) */
      set: function (key, kind, text, state, order) {
        var it = find(key);
        if (!it) { it = { key: key, kind: kind, seq: seq++, order: order == null ? 0 : order }; items.push(it); }
        else if (order != null) it.order = order;
        if (it.text === text && it.state === (state || "done")) return self;
        it.text = text; it.state = state || "done"; tell(); return self;
      },
      drop: function (key) { var n = items.length; items = items.filter(function (x) { return x.key !== key; }); if (items.length !== n) tell(); return self; },
      has: function (key) { return !!find(key); },
      lines: function () {
        return items.slice().sort(function (a, b) { return (PROG_RANK[a.kind] - PROG_RANK[b.kind]) || (a.order - b.order) || (a.seq - b.seq); })
          .map(function (x) { return { key: x.key, kind: x.kind, text: x.text, state: x.state }; });
      },
      failed: function () { return items.filter(function (x) { return x.state === "fail"; }).map(function (x) { return x.text; }); },
      /* the read is over: a line still waiting is told as not looked up, never left spinning */
      finish: function () { over = true; items.forEach(function (x) { if (x.state === "wait") { x.state = "fail"; x.text = x.text.replace(/^Looking up (.*?)…$/, "Did not finish looking up $1"); } }); tell(); return self; },
      over: function () { return over; }
    };
    return self;
  }
  /* «Reading: your grandfather», from the words alone: the relation to the teller, read the way the reader reads it, with no file downloaded */
  function quickRelation(text) {
    var t = String(text || "");
    if (!/\b(?:my|our|me|mine|we)\b/i.test(t) && !/\bI\b/.test(t)) return "";
    var cr = composeRel(t); if (cr) return cr;
    var m = REL.exec(t); if (!m) return "";
    var r = m[1].toLowerCase().replace(/ /g, "-"); return REL_ALIAS[r] || r;
  }
  function progressWho(rel) { return rel ? "Reading: your " + String(rel).replace(/^your\s+/, "") : ""; }
  /* «Josip: a given name (also written Joseph, Giuseppe, Josef)», from the catalogue the reader holds; a name it does not hold is said so, and kept as written */
  function progressName(word, given, labels) {
    var w = String(word || "").trim(); if (!w) return "";
    var hit = given ? S.givenIn(w, given, null) : [];
    if (!hit.length) return w + ": not in the Atlas\u2019s given names; kept as you wrote it";
    var row = hit[0].row, seen = Object.create(null), forms = [], me = S.fold(w); seen[me] = 1;
    function add(f) { var k = S.fold(f); if (k && !seen[k]) { seen[k] = 1; forms.push(f); } }
    /* the forms a family researcher meets first: English, Italian and German, then the register languages, then the rest as the catalogue lists them */
    var ORDER = ["english", "italian", "german", "latin", "croatian", "hungarian", "venetian", "french", "spanish", "polish"];
    function rank(g) { var k = ORDER.indexOf(g.lang); return k < 0 ? 99 : k; }
    var groups = givenGroups(row, labels).sort(function (a, b) { return rank(a) - rank(b); });
    groups.forEach(function (g) { g.forms.forEach(add); });
    add(row.canon);
    return w + ": a given name" + (forms.length ? " (also written " + forms.slice(0, 3).join(", ") + (forms.length > 3 ? ", \u2026" : "") + ")" : "");
  }
  /* a place the reader has settled on, and the other places of that name it did not take */
  function progressPlace(word, row, alts, countries) {
    var lab = function (r) { var c = countries && countries[r.cc], n = String(r.n).replace(/\s*\([^)]*\)\s*$/, ""); return n + (c && S.fold(c) !== S.fold(n) ? ", " + c : ""); };   /* a country is not said twice */
    var out = lab(row), others = [], seenL = Object.create(null); seenL[out] = 1;
    /* a place told by an older name («Gallignana») is said with the name the Atlas files it under */
    var typed = String(word || "").trim(), nm = String(row.n).replace(/\s*\([^)]*\)\s*$/, "");
    if (typed && S.fold(typed) !== S.fold(nm)) out = typed + " \u2192 " + out;
    (alts || []).forEach(function (r) { var l = lab(r); if (!seenL[l]) { seenL[l] = 1; others.push(l); } });
    if (!others.length) return out;
    var more = others.slice(0, 3).join("; ");
    return out + " (also " + more + (others.length > 3 ? "; \u2026" : "") + ": tap to choose)";
  }
  function progressUnknown(word) { return "\u201c" + word + "\u201d: not a place the Atlas knows; left off the map"; }
  function progressFailed(word, timeout) { return "Could not look up " + word + " just now" + (timeout ? " (it took too long)" : "") + ": showing what is read so far"; }
  api.readProgress = createReadProgress; api.quickRelation = quickRelation; api.progressWho = progressWho; api.progressName = progressName; api.progressPlace = progressPlace; api.progressUnknown = progressUnknown; api.progressFailed = progressFailed; api.neverAsked = neverAsked;
  api.untold = untold; api.unplacedNote = unplacedNote;
  api.shortBook = shortBook; api.lede = ledeOf; api.fold = foldMemory; api.personLine = personLine; api.namesBlock = namesBlock; api.linkPeople = linkPeople; api.othersBlock = othersBlock; api.treeBlock = treeBlock; api.lifeBlock = lifeBlock; api.lifeEvents = lifeEvents; api.aliasMerge = aliasMerge; api.countryPoints = countryPoints; api.gazWants = gazWants; api.gazMerge = gazMerge; api.regionBox = regionBox; api.didYouMean = didYouMean;
  api.createLoader = createLoader; api.createJourney = createJourney; api.el = el;
})();
