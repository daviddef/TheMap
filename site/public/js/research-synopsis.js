/* ONE SYNOPSIS OF SEVERAL FAMILY LINES, built from what is already in the browser's progress store and nothing else.
 *
 * David: «something that allows me to see certain family lines and join my research page to be a complete synopsis of all research and show where
 * I have overlaps in volumes and destinations that cover multiple research paths… a multi family research story so I know the places and research
 * to do to cover them all.»
 *
 * This file is the arithmetic, kept free of the page so it can be tested in Node. It reads the same marks the Families & places tab reads
 * (progress-kit's `marks`: id -> { t, where, href, place, total, walked, by: { line: { done, state, note, since } } }) and answers four questions:
 *   1. where the chosen families have worked, place by place;
 *   2. where they OVERLAP: a place two or more of them work, and a book two or more of them touched or plan to;
 *   3. what is still OPEN, and which open work is the same trip or the same book for several families;
 *   4. the plan, in the order that covers the most families first, and the same thing as plain text to copy.
 *
 * ONLY WHAT WAS RECORDED. A family with no mark at a place is not «absent» there: it has not been recorded, and nothing here says otherwise.
 * Pages a book was WALKED in full are shared by every family (the kit's rule: reading a page is a fact about the page), so they count as covered
 * for each line but are never called one family's work.
 */
(function (root) {
  "use strict";

  var OPEN_STATES = { planned: 1 };

  function mergeRanges(list) {
    var r = (list || []).filter(function (x) { return x && x.length === 2 && x[0] <= x[1]; })
      .map(function (x) { return [x[0], x[1]]; }).sort(function (a, b) { return a[0] - b[0]; });
    var out = [];
    r.forEach(function (x) {
      var last = out[out.length - 1];
      if (last && x[0] <= last[1] + 1) { if (x[1] > last[1]) last[1] = x[1]; } else out.push(x);
    });
    return out;
  }
  function pagesIn(ranges) { return (ranges || []).reduce(function (n, x) { return n + (x[1] - x[0] + 1); }, 0); }

  function placeIdOf(id, m) {
    if (m && m.place) return m.place;
    var x = String((m && m.href) || "").match(/\/place\/([^/]+)\/?/);
    if (x) return x[1];
    if (id.indexOf("place:") === 0) return id.slice(6);
    return null;
  }
  function kindOf(id) { var i = id.indexOf(":"); return i > 0 ? id.slice(0, i) : "other"; }
  function own(b) { return !!(b && ((b.done && b.done.length) || b.state || b.note)); }

  /* THE BOOK ITSELF, NOT THE TOWN. A volume mark carries the town page as its address (the family sessions' marks and the ones made on this
     site), so every book title on My research opened the town. The town's own file (p/<id>.json) holds each book's FamilySearch viewer address
     beside its waypoint (`volumes`, the oldest 60 and the later browser-walked ones, and `moreBooks`, the others a family session has marked). The address is looked up by
     waypoint and never built from it: a book the file does not list has none here, and the page links the town instead. A mark that already
     holds a FamilySearch address keeps it. */
  var FS = /^https:\/\/(www\.)?familysearch\.org\//i;
  function bookUrl(id, href, place) {
    if (String(id || "").indexOf("volume:") !== 0) return "";
    var wp = String(id).slice(7).split(":")[0], lists = place ? [place.volumes, place.moreBooks] : [];
    for (var i = 0; i < lists.length; i++) {
      var l = lists[i] || [];
      for (var j = 0; j < l.length; j++) if (l[j] && l[j].waypoint && String(l[j].waypoint).split(":")[0] === wp && FS.test(l[j].url || "")) return l[j].url;
    }
    return FS.test(href || "") ? href : "";
  }

  /* WHAT EACH FAMILY REALLY HAS AT A PLACE. Only a volume mark is a «book», so a place two families share, each with an Antenati register or a
     film marked there, said «no book is marked yet» and nothing else. `holdings` is one family's marks at one place in words: how many of each
     kind, with the state of each (found something, searched, to do…), and what is recorded against the place itself. */
  var KINDS = [["volume", "book", "books"], ["antenati", "Antenati register", "Antenati registers"], ["film", "film", "films"], ["other", "other mark", "other marks"]];
  var SAY = { planned: "to do", written: "written, no reply", searched: "searched", found: "found something", exhausted: "read everything", blocked: "cannot get access", "": "noted" };
  var SAY_ORDER = ["found", "exhausted", "searched", "written", "blocked", "planned", ""];
  function kindWord(k) { return k === "volume" || k === "antenati" || k === "film" || k === "place" ? k : "other"; }
  function holdings(rows, slug) {
    var by = {};
    rows.forEach(function (r) { var x = r.lines[slug]; if (!x) return; var k = kindWord(r.kind); (by[k] = by[k] || []).push(x.state || ""); });
    var out = [];
    KINDS.forEach(function (k) {
      var st = by[k[0]]; if (!st) return;
      var parts = SAY_ORDER.filter(function (s) { return st.indexOf(s) > -1; }).map(function (s) {
        var n = st.filter(function (x) { return x === s; }).length;
        return (st.length > 1 && n < st.length ? n + " " : "") + SAY[s];
      });
      out.push(st.length + " " + (st.length === 1 ? k[1] : k[2]) + " (" + parts.join(", ") + ")");
    });
    if (by.place) out.push("the place itself: " + by.place.map(function (s) { return SAY[s] || s; }).join(", "));
    return out;
  }
  /* The one sentence about a shared place with no shared book, said only when it is true. */
  function overlapNote(pl) {
    if (pl.sharedBooks.length) return "";
    if (pl.rows.every(function (r) { return r.kind === "place" && Object.keys(r.lines).every(function (s) { var st = r.lines[s].state; return !st || st === "planned"; }); }))
      return "Each family has the place on its list; no book is marked yet.";
    if (pl.slugs.every(function (s) { return pl.books.some(function (r) { return r.lines[s]; }); })) return "No single book is shared; the families have marked different books here.";
    return "";
  }

  function build(input) {
    var lines = input.lines || [], marks = input.marks || {}, placeMeta = input.places || {};
    var scope = (input.scope && input.scope.length) ? input.scope : lines.map(function (l) { return l.slug; });
    var inScope = {}; scope.forEach(function (s) { inScope[s] = 1; });
    var chosen = lines.filter(function (l) { return inScope[l.slug]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var nameOf = {}; chosen.forEach(function (l) { nameOf[l.slug] = l.name; });

    var places = {}, otherRows = { letters: [], films: [], registers: [], blocked: [], loose: [] };
    var pagesByLine = {}, booksByLine = {};
    chosen.forEach(function (l) { pagesByLine[l.slug] = 0; booksByLine[l.slug] = 0; });

    Object.keys(marks).forEach(function (id) {
      var m = marks[id] || {}, kind = kindOf(id), pid = placeIdOf(id, m);
      var mine = chosen.filter(function (l) { return own(m.by && m.by[l.slug]); });
      if (!mine.length) return;
      var perLine = {};
      mine.forEach(function (l) {
        var b = m.by[l.slug] || {};
        var cov = mergeRanges((m.walked || []).concat(b.done || []));
        var ownPages = pagesIn(mergeRanges(b.done || []));
        perLine[l.slug] = { state: b.state || (ownPages ? "searched" : ""), since: b.since || "", note: b.note || "", pages: pagesIn(cov), ownPages: ownPages };
        if (kind === "volume" && ownPages) { pagesByLine[l.slug] += ownPages; booksByLine[l.slug]++; }
      });
      var row = { id: id, kind: kind, title: m.t || id, total: m.total || 0, where: m.where || "", lines: perLine,
                  walkedPages: pagesIn(mergeRanges(m.walked || [])), href: m.href || "" };
      if (!pid || kind === "source" || kind === "collection" || kind === "archive") {
        var anyBlocked = mine.some(function (l) { return perLine[l.slug].state === "blocked"; });
        if (anyBlocked) otherRows.blocked.push(row);
        else if (mine.some(function (l) { return perLine[l.slug].state === "written"; })) otherRows.letters.push(row);
        else if (kind === "film") otherRows.films.push(row);
        else if (kind === "antenati") otherRows.registers.push(row);
        else otherRows.loose.push(row);
        return;
      }
      var pl = places[pid] || (places[pid] = { pid: pid, name: "", rows: [], lines: {} });
      pl.rows.push(row);
      mine.forEach(function (l) { pl.lines[l.slug] = 1; });
    });

    var list = Object.keys(places).map(function (pid) {
      var pl = places[pid], meta = placeMeta[pid] || {};
      var fallback = pl.rows.map(function (r) { return r.where; }).filter(function (w) { return w && w !== pid && w.toLowerCase().replace(/[^a-z0-9]/g, "") !== pid.replace(/[^a-z0-9]/g, ""); })[0];
      pl.name = meta.name || fallback || pid;
      pl.slugs = Object.keys(pl.lines).sort(function (a, b) { return nameOf[a].localeCompare(nameOf[b]); });
      pl.shared = pl.slugs.length > 1;
      // a BOOK touched by two or more families, and the OPEN work, by family
      pl.books = pl.rows.filter(function (r) { return r.kind === "volume"; }).map(function (r) {
        var ls = Object.keys(r.lines);
        r.sharedBook = ls.length > 1;
        r.open = ls.filter(function (s) {
          var x = r.lines[s];
          return OPEN_STATES[x.state] || (x.ownPages > 0 && r.total && x.pages < r.total && x.state !== "exhausted" && x.state !== "found");
        });
        return r;
      });
      pl.openBy = {};   // family -> open items at this place (books planned or part-read, and a place-level plan)
      pl.books.forEach(function (r) { r.open.forEach(function (s) { (pl.openBy[s] = pl.openBy[s] || []).push(r); }); });
      pl.rows.filter(function (r) { return r.kind !== "volume"; }).forEach(function (r) {
        Object.keys(r.lines).forEach(function (s) {
          if (OPEN_STATES[r.lines[s].state]) (pl.openBy[s] = pl.openBy[s] || []).push(r);
        });
      });
      pl.openFamilies = Object.keys(pl.openBy).sort(function (a, b) { return nameOf[a].localeCompare(nameOf[b]); });
      pl.sharedBooks = pl.books.filter(function (r) { return r.sharedBook; });
      pl.sameBookOpen = pl.books.filter(function (r) { return r.open.length > 1; });
      pl.pages = pl.books.reduce(function (n, r) { return n + Object.keys(r.lines).reduce(function (k, s) { return k + r.lines[s].ownPages; }, 0); }, 0);
      pl.has = {}; pl.slugs.forEach(function (s) { pl.has[s] = holdings(pl.rows, s); });
      pl.note = overlapNote(pl);
      /* each family's own list is shown unless the shared books above, or the «on its list» sentence, already say everything there is */
      pl.showHas = pl.note.indexOf("on its list") < 0 && pl.rows.some(function (r) { return !r.sharedBook; });
      return pl;
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });

    var sharedPlaces = list.filter(function (p) { return p.shared; });
    // THE ORDER THAT COVERS THE MOST FAMILIES FIRST: how many families have open work here, then how many books are open in more than one
    // family's name, then the open books, then the name. The place-by-place list below stays alphabetical.
    var order = list.filter(function (p) { return p.openFamilies.length; }).slice().sort(function (a, b) {
      return (b.openFamilies.length - a.openFamilies.length) || (b.sameBookOpen.length - a.sameBookOpen.length) ||
             (Object.keys(b.openBy).reduce(function (n, s) { return n + b.openBy[s].length; }, 0) - Object.keys(a.openBy).reduce(function (n, s) { return n + a.openBy[s].length; }, 0)) ||
             a.name.localeCompare(b.name);
    });

    return {
      scope: chosen.map(function (l) { return { slug: l.slug, name: l.name, where: l.where || "", books: booksByLine[l.slug], pages: pagesByLine[l.slug] }; }),
      places: list, sharedPlaces: sharedPlaces, order: order, other: otherRows,
      totals: {
        families: chosen.length, places: list.length, sharedPlaces: sharedPlaces.length,
        books: list.reduce(function (n, p) { return n + p.books.length; }, 0),
        sharedBooks: list.reduce(function (n, p) { return n + p.sharedBooks.length; }, 0),
        pages: chosen.reduce(function (n, l) { return n + pagesByLine[l.slug]; }, 0),
        openPlaces: order.length,
        sameBookOpen: list.reduce(function (n, p) { return n + p.sameBookOpen.length; }, 0)
      }
    };
  }

  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function and(names) { return names.length < 3 ? names.join(" and ") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]; }
  function bookLine(r, nameOf, linked) {
    var bits = Object.keys(r.lines).sort(function (a, b) { return nameOf[a].localeCompare(nameOf[b]); }).map(function (s) {
      var x = r.lines[s], say = x.state || (x.ownPages ? "searched" : "marked");
      return nameOf[s] + ": " + say + (x.ownPages ? ", " + plural(x.ownPages, "page") + (r.total ? " of " + r.total : "") : "");
    });
    return (linked && /^https?:\/\//i.test(r.href || "") ? "[" + r.title + "](" + r.href + ")" : r.title) + " (" + bits.join("; ") + ")" + (r.walkedPages ? " [" + plural(r.walkedPages, "page") + " read in full for everyone]" : "");
  }

  /* THE STORY, AS PLAIN TEXT TO COPY OR PRINT: the same facts as the tab, in the order a person would walk them. Markdown, so it pastes into a note. */
  function story(syn, opts) {
    opts = opts || {};
    var nameOf = {}; syn.scope.forEach(function (l) { nameOf[l.slug] = l.name; });
    var names = syn.scope.map(function (l) { return l.name; });
    var t = syn.totals, L = [];
    L.push("# Research across " + (!names.length ? "no families yet" : names.length > 5 ? plural(names.length, "family", "families") + " (" + names.slice(0, 3).join(", ") + " and " + (names.length - 3) + " more)" : and(names)));
    if (opts.date) L.push("", "Built " + opts.date + " from the marks in this browser. Only what was recorded is here: a family with nothing at a place has not been recorded there, which is not the same as having been looked and found nothing.");
    L.push("", "## At a glance", "",
      "- " + plural(t.families, "family", "families") + ", " + plural(t.places, "place") + ", " + plural(t.books, "book") + " marked, " + plural(t.pages, "page") + " read for a named family.",
      "- " + plural(t.sharedPlaces, "place") + " worked by two or more families; " + plural(t.sharedBooks, "book") + " touched by two or more.",
      "- " + plural(t.openPlaces, "place") + " with open work (planned, or part-read); " + plural(t.sameBookOpen, "book") + " open for more than one family at once, which is one reading for all of them.");
    var idle = 0;
    syn.scope.forEach(function (l) { if (!l.books && !l.pages) { idle++; return; } L.push("- " + l.name + (l.where ? " of " + l.where : "") + ": " + plural(l.books, "book") + ", " + plural(l.pages, "page") + "."); });
    if (idle) L.push("- " + plural(idle, "chosen family", "chosen families") + " with no pages recorded in any book (their marks are places, letters or plans).");

    if (syn.sharedPlaces.length) {
      L.push("", "## Where the families overlap", "");
      syn.sharedPlaces.forEach(function (p) {
        L.push("### " + p.name + " (" + and(p.slugs.map(function (s) { return nameOf[s]; })) + ")");
        p.sharedBooks.forEach(function (r) { L.push("- " + bookLine(r, nameOf)); });
        if (p.note) L.push("- " + p.note);
        if (p.showHas) p.slugs.forEach(function (s) { if (p.has[s].length) L.push("- " + nameOf[s] + ": " + p.has[s].join("; ") + "."); });
        L.push("");
      });
    }

    L.push("## What to do, covering the most families first", "");
    if (!syn.order.length) L.push("Nothing is marked as planned or part-read for these families.");
    syn.order.forEach(function (p, i) {
      L.push((i + 1) + ". **" + p.name + "**: open for " + and(p.openFamilies.map(function (s) { return nameOf[s]; })) + ".");
      if (p.sameBookOpen.length) p.sameBookOpen.forEach(function (r) { L.push("   - One reading serves " + and(r.open.map(function (s) { return nameOf[s]; })) + ": " + r.title + (r.total ? " (" + plural(r.total, "image") + ")" : "") + "."); });
      p.openFamilies.forEach(function (s) {
        var mine = p.openBy[s].filter(function (r) { return !(r.open && r.open.length > 1); });
        mine.forEach(function (r) { L.push("   - " + nameOf[s] + ": " + r.title + (r.kind === "volume" ? "" : " (" + r.kind + ")") + "."); });
      });
    });

    var oth = syn.other;
    if (oth.letters.length || oth.blocked.length) {
      L.push("", "## Waiting or blocked", "");
      oth.letters.forEach(function (r) { L.push("- Letter or request out: " + bookLine(r, nameOf, true)); });
      oth.blocked.forEach(function (r) { L.push("- Blocked: " + bookLine(r, nameOf, true)); });
    }
    L.push("", "## Place by place", "");
    syn.places.forEach(function (p) {
      L.push("- **" + p.name + "**: " + and(p.slugs.map(function (s) { return nameOf[s]; })) + (p.books.length ? "; " + plural(p.books.length, "book") + " marked" : ""));
    });
    return L.join("\n") + "\n";
  }

  /* WHICH FAMILIES THE PAGE READS. The ones ticked in the header picker; «All» means every family; nothing ticked (or none that still exists)
     means the family the reader marks under. The one place this is decided, so the figures, the map, the plan and the place-by-place list can
     never read different sets. `stored` is the saved choice ({all, slugs}) or null. */
  function scopeOf(lines, active, stored) {
    var all = (lines || []).map(function (l) { return l.slug; });
    var out = [];
    if (stored && stored.all) out = all.slice();
    else if (stored && Array.isArray(stored.slugs)) out = all.filter(function (s) { return stored.slugs.indexOf(s) > -1; });
    if (!out.length && active && all.indexOf(active) > -1) out = [active];
    return out;
  }

  /* WHAT THE CHOSEN FAMILIES DID AT ONE MARK, AS ONE ROW. With one family this is exactly that family's entry; with several, the pages are
     unioned, the further-along state wins, the notes are joined with the family named, and the later date stands. `fams` lists who did
     something here, so the row can say so. Walked pages are shared and are added in by coverage(), not counted as anyone's own. */
  var RANK = { planned: 1, written: 2, blocked: 3, searched: 4, found: 5, exhausted: 6 };
  function rowBy(m, slugs, nameOf) {
    var by = (m && m.by) || {}, mine = (slugs || []).filter(function (s) { return own(by[s]); });
    if (slugs && slugs.length === 1) return { b: by[slugs[0]] || {}, fams: mine };
    var b = {}, notes = [];
    mine.forEach(function (s) {
      var x = by[s];
      if (x.done && x.done.length) b.done = mergeRanges((b.done || []).concat(x.done));
      if (x.state && (!b.state || (RANK[x.state] || 0) > (RANK[b.state] || 0))) b.state = x.state;
      if (x.note) notes.push((mine.length > 1 && nameOf && nameOf[s] ? nameOf[s] + ": " : "") + x.note);
      if (x.since && (!b.since || x.since > b.since)) b.since = x.since;
    });
    if (notes.length) b.note = notes.join(" \u00b7 ");
    return { b: b, fams: mine };
  }
  function rowCov(m, slugs) {
    var list = (m && m.walked || []).slice();
    (slugs || []).forEach(function (s) { var x = m && m.by && m.by[s]; if (x && x.done) list = list.concat(x.done); });
    return mergeRanges(list);
  }

  var api = { build: build, story: story, bookUrl: bookUrl, mergeRanges: mergeRanges, pagesIn: pagesIn, scopeOf: scopeOf, rowBy: rowBy, rowCov: rowCov, own: own };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.raSynopsis = api;
})(typeof window !== "undefined" ? window : globalThis);
