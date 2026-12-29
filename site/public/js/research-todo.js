/* THE RESEARCH LIST «BY WHAT TO DO», on /my-research/. David: «instead of a "what to do first" could you think about how we could show our list of
 * sources/volumes like we do by town, but then "show by what to do"? e.g. in order of where to start and where to end?»
 *
 * Six steps, in the order a person would work them:
 *   1. the to-do list (marked «to do»), as added;
 *   2. letters written or planned and not yet sent: drafted first, then to do, each by institution name;
 *   3. books with no mark yet in towns where something was found, closest in years to a find first, then by town name;
 *   4. letters sent with no reply yet, oldest first, the undated after;
 *   5. what is marked «cannot get access», by name;
 *   6. books read in full, by town.
 *
 * This file is the arithmetic only, so it can be tested in Node; the page draws it. It reads the same marks as the by-town list (progress-kit),
 * the town files the page has already fetched (p/<id>.json), the archives' open errands (archive-errands.json) and the reader's own (errands.js).
 *
 * ONLY WHAT WAS RECORDED. «No mark yet» means none of the chosen families recorded anything against the book and nobody has read it in full; it
 * does not say the book holds anything. The years are the years in the catalogue or the title.
 */
(function (root) {
  "use strict";

  var HUGE = 100;   /* a town with more unmarked books than this gets one line, not a list that swamps the others */

  function own(b) { return !!(b && ((b.done && b.done.length) || b.state || b.note)); }
  function kindOf(id) { var i = id.indexOf(":"); return i > 0 ? id.slice(0, i) : "other"; }
  function wpOf(v) { return String((v && v.waypoint) || "").split(":")[0]; }
  function walked(m) { return !!(m && m.walked && m.walked.length); }
  function placeIdOf(id, m) {
    if (m && m.place) return m.place;
    var x = String((m && m.href) || "").match(/\/place\/([^/]+)\/?/);
    if (x) return x[1];
    return id.indexOf("place:") === 0 ? id.slice(6) : "";
  }
  function yearsOf(t) {
    var ys = (String(t || "").match(/\b(1[4-9]\d\d|20[0-2]\d)\b/g) || []).map(Number);
    return ys.length ? [Math.min.apply(null, ys), Math.max.apply(null, ys)] : null;
  }
  function bookYears(v, title) {
    if (v && v.from) return [+v.from, +(v.to || v.from)];
    return yearsOf((v && v.t) || title);
  }
  function gapBetween(a, b) { return a[0] > b[1] ? a[0] - b[1] : a[1] < b[0] ? b[0] - a[1] : 0; }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function by(f) { return function (a, b) { var x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; }; }
  function words(a, b) { return String(a).localeCompare(String(b)); }

  function townName(pid, places, fallback) {
    var n = places && places[pid] && places[pid].name;
    if (n) return String(n).replace(/\s*\([^)]*\)\s*$/, "");
    return fallback && fallback !== pid ? fallback : pid;
  }

  /* input: { marks, slugs, places: {pid: town file}, archives: [{archive, name, page, errands}] for the chosen families only,
     errands: the reader's own (errands.js list), huge } */
  function build(input) {
    var marks = input.marks || {}, slugs = input.slugs || [], places = input.places || {}, huge = input.huge || HUGE;
    var mine = [];
    Object.keys(marks).forEach(function (id, order) {
      var m = marks[id] || {}, fams = slugs.filter(function (s) { return own(m.by && m.by[s]); });
      if (!fams.length) return;
      var states = {}, since = {}, note = {};
      fams.forEach(function (s) {
        var b = m.by[s]; if (!b.state) return;
        states[b.state] = true;
        /* the date and the note that belong to THIS state, so a to-do shows when it was added and a blocked source says why */
        if (b.since && (!since[b.state] || b.since < since[b.state])) since[b.state] = b.since;
        if (b.note && !note[b.state]) note[b.state] = b.note;
      });
      var pid = placeIdOf(id, m);
      mine.push({ id: id, kind: kindOf(id), m: m, title: m.t || id, pid: pid, fams: fams, states: states, since: since, note: note, order: order });
    });
    var isBook = function (r) { return r.kind === "volume" || r.kind === "film"; };
    var nameFor = function (r) { return r.pid ? townName(r.pid, places, r.m.where) : ""; };

    /* 1. the to-do list, as added */
    var todo = mine.filter(function (r) { return r.states.planned; })
      .sort(function (a, b) { return words(a.since.planned || "", b.since.planned || "") || a.order - b.order; });

    /* 2 and 4. letters */
    var send = [], wait = [], sentNames = {};
    (input.archives || []).forEach(function (a) {
      (a.errands || []).forEach(function (e) {
        var row = { inst: e.institution, kinds: e.kinds || [], sent: e.sent || "", from: "archive", archive: a.name, page: a.page };
        if (e.status === "drafted" || e.status === "to do") { row.status = e.status; send.push(row); }
        else if (e.status === "sent") { wait.push(row); sentNames[fold(e.institution)] = 1; }
      });
    });
    var sentPids = {};
    (input.errands || []).forEach(function (e) {
      if (e.line && slugs.indexOf(e.line) < 0) return;
      var row = { inst: e.name || e.pid, kinds: [], sent: String(e.sent || "").slice(0, 10), from: "own", id: e.id, pid: e.pid };
      if (e.status === "todo" || e.status === "drafted") { row.status = e.status === "todo" ? "to do" : "drafted"; send.push(row); }
      else if (e.status === "sent") { wait.push(row); sentNames[fold(row.inst)] = 1; if (e.pid) sentPids[e.pid] = 1; }
    });
    /* a source marked «written, no reply» that no letter above already stands for */
    mine.forEach(function (r) {
      if (!r.states.written) return;
      if (sentNames[fold(r.title)] || (r.kind === "source" && sentPids[r.id.slice(7)])) return;
      wait.push({ inst: r.title, kinds: [], sent: r.since.written || "", from: "mark", row: r });
    });
    send.sort(function (a, b) { return (a.status === "drafted" ? 0 : 1) - (b.status === "drafted" ? 0 : 1) || words(a.inst, b.inst); });
    wait.sort(function (a, b) { return (a.sent ? 0 : 1) - (b.sent ? 0 : 1) || words(a.sent, b.sent) || words(a.inst, b.inst); });

    /* 3. open next: unmarked books in towns with a find */
    var finds = {};
    mine.forEach(function (r) {
      if (r.pid && r.states.found && (isBook(r) || r.kind === "antenati")) (finds[r.pid] = finds[r.pid] || []).push(r);
    });
    var marked = function (wp) {
      var m = marks["volume:" + wp];
      return !!m && (walked(m) || slugs.some(function (s) { return own(m.by && m.by[s]); }));
    };
    var books = [], big = [], unlisted = [], waiting = [];
    Object.keys(finds).forEach(function (pid) {
      var file = places[pid];
      if (!file) { waiting.push(pid); return; }
      var listed = (file.volumes || []).filter(function (v) { return wpOf(v); });
      var open = listed.filter(function (v) { return !marked(wpOf(v)); });
      var held = Math.max(file.volumesTotal || 0, listed.length);
      var beyond = (file.moreBooks || []).filter(function (v) { return wpOf(v) && marked(wpOf(v)); }).length;
      var count = held - (listed.length - open.length) - beyond;
      var town = townName(pid, places, finds[pid][0].m.where);
      if (count > huge) { big.push({ pid: pid, town: town, count: count }); return; }
      if (count > open.length) unlisted.push({ pid: pid, town: town, count: count - open.length });
      var dated = finds[pid].map(function (r) {
        var wp = r.kind === "volume" ? r.id.slice(7) : "";
        var v = wp ? listed.filter(function (x) { return wpOf(x) === wp; })[0] : null;
        return { r: r, y: bookYears(v, r.title) };
      }).sort(function (a, b) { return ((a.y && a.y[0]) || 9999) - ((b.y && b.y[0]) || 9999) || words(a.r.title, b.r.title); });
      open.forEach(function (v) {
        /* the nearest find; among equally near ones the one in the shortest span of years, which says the most (a book of 1739-1857 is «the same
           years» as nearly everything in its town) */
        var y = bookYears(v), best = null, gap = null, span = 0;
        dated.forEach(function (f) {
          if (!y || !f.y) return;
          var g = gapBetween(y, f.y), n = f.y[1] - f.y[0];
          if (gap === null || g < gap || (g === gap && n < span)) { gap = g; span = n; best = f.r; }
        });
        var find = best || dated[0].r;
        books.push({ pid: pid, town: town, wp: wpOf(v), t: v.t || wpOf(v), url: v.url || "", from: y ? y[0] : null, to: y ? y[1] : null, gap: gap,
                     find: { id: find.id, title: find.title, pid: pid, m: find.m, fams: find.fams } });
      });
    });
    var far = function (g) { return g === null ? 1e9 : g; };
    books.sort(function (a, b) { return far(a.gap) - far(b.gap) || words(a.town, b.town) || (a.from || 9999) - (b.from || 9999) || words(a.t, b.t); });
    big.sort(by(function (x) { return x.town; })); unlisted.sort(by(function (x) { return x.town; }));
    var towns = {}; books.forEach(function (b) { towns[b.pid] = 1; });
    /* THE WHOLE COUNT (David, 29 Dec 2026: the gap card said 877 and the list said 121): the listed books, plus the big towns' counts, plus the books a town
       holds beyond the list's cap. One number, so the card and the list cannot disagree, and the line under it says what it is made of. */
    var allTowns = {}; Object.keys(towns).forEach(function (k) { allTowns[k] = 1; });
    big.forEach(function (x) { allTowns[x.pid] = 1; }); unlisted.forEach(function (x) { allTowns[x.pid] = 1; });
    var allBooks = books.length + big.reduce(function (n, x) { return n + x.count; }, 0) + unlisted.reduce(function (n, x) { return n + x.count; }, 0);

    /* 5. cannot get at yet */
    var blocked = mine.filter(function (r) { return r.states.blocked; }).sort(function (a, b) { return words(a.title, b.title); });

    /* 6. read in full, by town */
    var done = mine.filter(function (r) { return isBook(r) && (walked(r.m) || r.states.exhausted); });
    var groups = {};
    done.forEach(function (r) { (groups[r.pid] = groups[r.pid] || { pid: r.pid, town: nameFor(r), rows: [] }).rows.push(r); });
    var doneTowns = Object.keys(groups).map(function (k) { return groups[k]; })
      .sort(function (a, b) { return (a.pid ? 0 : 1) - (b.pid ? 0 : 1) || words(a.town, b.town); });
    doneTowns.forEach(function (g) {
      g.rows.sort(function (a, b) { var x = yearsOf(a.title), y = yearsOf(b.title); return ((x && x[0]) || 9999) - ((y && y[0]) || 9999) || words(a.title, b.title); });
    });

    return {
      todo: todo.map(function (r) { r.town = nameFor(r); return r; }),
      send: send,
      near: { books: books, towns: Object.keys(towns).length, big: big, unlisted: unlisted, waiting: waiting.sort(), all: allBooks, allTowns: Object.keys(allTowns).length },
      wait: wait,
      blocked: blocked,
      done: { total: done.length, towns: doneTowns }
    };
  }

  var api = { build: build, yearsOf: yearsOf, HUGE: HUGE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.raTodo = api;
})(typeof window !== "undefined" ? window : globalThis);
