/* EXTRACTED FROM ProgressKit.astro, AND THE REASON IS ARITHMETIC.
   This ran as an `is:inline` script, which Astro copies into the HTML of
   every page that uses it. 21,991 bytes multiplied by 54,043 place pages is
   gigabytes of the same text, and site/dist reached 10 GB — the exact
   ceiling GitHub Pages refuses to deploy. Every deploy was failing with
   «Artifact could not be deployed … total size is less than 10GB», and the
   build's own audit had been printing «this will not deploy» above it.

   LOADED AS A CLASSIC SCRIPT, NOT A MODULE, ON PURPOSE. Dropping `is:inline`
   would let Astro bundle this — and bundled scripts are modules, which are
   deferred. Other scripts on these pages read window.raProgress while the parser is still going — place/[id].astro, my-research.astro, VolumeMarks and LineSwitcher all do — and deferring this one would have them find nothing. So the tag stays a plain
   parser-blocking <script src>: same execution order as the inline version
   it replaces, same globals, one file the browser caches once.
*/
(function () {
    /* THE KEY DID NOT CHANGE. A reader's v1 record is read, migrated in
       place and written back under the same key — a new key would have left
       months of work sitting in storage that nothing reads any more, which
       is the loss this whole file exists to prevent. */
    var KEY = "ra-progress-v1";
    var mem = null;
    var folding = false;   // true while the published sessions are folded in: that is not the reader's own change

    /* The line every pre-line mark lands in. Renameable, and named as a
       statement of fact rather than as a family, because it is not one. */
    var FIRST_LINE = "my-research-so-far";

    function slugify(s) {
      return String(s || "").toLowerCase()
        .normalize ? String(s || "").toLowerCase().normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "").slice(0, 48)
        : String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    }

    /* NOTES ARE A SET OF SENTENCES, NOT A STRING TO APPEND TO. Merging used to compare the whole note, so once a mark held
       «A · B» an incoming «A» (or «A · B») was "different" and was appended again, every time the published sessions were
       folded in: one Crikvenica book grew a note of several thousand words. A note is now joined from its parts and a part
       already there is never added twice; load() also collapses repeats that earlier versions already wrote. */
    var NSEP = " \u00b7 ";
    function noteParts(n) { return String(n || "").split(NSEP).map(function (x) { return x.trim(); }).filter(Boolean); }
    function joinNotes() {
      var seen = {}, out = [];
      for (var i = 0; i < arguments.length; i++) noteParts(arguments[i]).forEach(function (x) {
        if (!seen[x]) { seen[x] = 1; out.push(x); }
      });
      /* the publisher cuts a note at a fixed length, so one sentence can arrive whole and again cut short: keep the whole one */
      out = out.filter(function (x, i) {
        return !out.some(function (y, j) { return j !== i && y.length > x.length && y.indexOf(x) === 0; });
      });
      return out.join(NSEP);
    }
    /* The site left its /TheMap/ address when it moved to its own domain, but 177 published book marks still point at /TheMap/place/...,
       which is a 404 now. A link inside the site is never prefixed, so the prefix is simply dropped, wherever a href arrives from. */
    function fixHref(h) { return typeof h === "string" ? h.replace(/^\/TheMap\//, "/") : h; }
    function healNotes(d) {
      var changed = false;
      function fix(o) {
        if (o && o.note) { var j = joinNotes(o.note); if (j !== o.note) { o.note = j; changed = true; } }
        if (o && o.href) { var h = fixHref(o.href); if (h !== o.href) { o.href = h; changed = true; } }
      }
      Object.keys(d.marks || {}).forEach(function (k) {
        var m = d.marks[k]; fix(m);
        Object.keys(m.by || {}).forEach(function (sl) { fix(m.by[sl]); });
      });
      return changed;
    }

    function load() {
      if (mem) return mem;
      mem = { v: 1, marks: {} };
      try {
        var raw = localStorage.getItem(KEY);
        if (raw) {
          var d = JSON.parse(raw);
          if (d && d.marks) mem = d;
        }
      } catch (e) { /* private window, blocked storage — carry on empty */ }
      /* MARKS MADE BEFORE THE KEYS AGREED ARE MOVED, NOT DROPPED. The place
         page shipped keying volumes by their image URL; the map panel keys
         them by waypoint. Anyone who marked a volume in that window has it
         under the old key, and canonical() would simply stop finding it —
         which is exactly the silent loss of somebody's work this whole file
         is written to avoid. Migrated once, on read, and the result is saved
         so it happens once rather than every load. */
      var moved = 0;
      Object.keys(mem.marks).forEach(function (k) {
        var c = canonical(k);
        if (c === k) return;
        var from = mem.marks[k];
        var into = mem.marks[c];
        if (!into) { mem.marks[c] = from; }
        else {
          /* Both keys used: union the ranges rather than pick a winner. */
          into.done = merge((into.done || []).concat(from.done || []));
          if (from.total && !into.total) into.total = from.total;
          if (from.note) into.note = joinNotes(into.note, from.note);
          if (from.t && !into.t) into.t = from.t;
          if (from.where && !into.where) into.where = from.where;
          if (from.href && !into.href) into.href = fixHref(from.href);
        }
        delete mem.marks[k];
        moved++;
      });
      if (moved) { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
      if (healNotes(mem)) { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
      if (toLines()) { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
      /* ONCE: the family that the old default had selected is not a choice the reader made, and cannot be told apart from one. It is cleared
         here a single time; from then on only a family the reader picks or adds is selected. */
      if (!mem.noDefault) { mem.noDefault = 1; mem.active = ""; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* blocked */ } }
      return mem;
    }

    /* v1 -> v2, ONCE, ON READ. A v1 mark carried `done`, `state`, `note` and
       `since` at its top level and no idea which family they were for. They
       move wholesale into one line rather than into `walked`: see the header.
       Idempotent, because a record that has already been through this has a
       `lines` map and is left alone. */
    function toLines() {
      if (mem.lines && mem.v >= 2) return false;
      mem.lines = mem.lines || {};
      mem.v = 2;
      var any = false;
      Object.keys(mem.marks).forEach(function (k) {
        var m = mem.marks[k];
        if (m.by) return;
        var mine = {};
        ["done", "state", "note", "since"].forEach(function (f) {
          if (m[f] !== undefined) { mine[f] = m[f]; delete m[f]; }
        });
        m.by = {};
        if (Object.keys(mine).length) { m.by[FIRST_LINE] = mine; any = true; }
      });
      if (any && !mem.lines[FIRST_LINE]) {
        mem.lines[FIRST_LINE] = { name: "Research Names", where: "",
                                  made: today() };
      }
      if (!Object.keys(mem.lines).length) {
        mem.lines[FIRST_LINE] = { name: "Research Names", where: "",
                                  made: today() };
      }
      /* NO FAMILY IS CHOSEN FOR THE READER. The first one in the list used to be selected when nothing was, so a mark or a story's
         planned volumes landed in whichever family sorted first. Now nothing is selected until the reader picks or adds one. */
      if (mem.active && !mem.lines[mem.active]) mem.active = "";
      return true;
    }

    function activeSlug() {
      var d = load();
      return d.active && d.lines[d.active] ? d.active : "";
    }
    /* A write needs a family. With none chosen nothing is written; the page is told, and the family picker opens. */
    function needLine(id) {
      var s = activeSlug();
      if (!s) { try { document.dispatchEvent(new CustomEvent("ra-need-family", { detail: { id: id || "" } })); } catch (e) { /* not in a page */ } }
      return s;
    }
    /* THE FAMILIES THE READER HAS TICKED TO READ TOGETHER (the header picker's boxes, kept under one key in this browser). Empty means none
       ticked, which means "the family you are on". Only families that still exist are returned. */
    function readingSlugs() {
      var d = load(), all = Object.keys(d.lines), x = null;
      try { x = JSON.parse(localStorage.getItem("ra-synopsis-scope") || "null"); } catch (e) { x = null; }
      if (!x || typeof x !== "object") return [];
      if (x.all) return all;
      return (x.slugs || []).filter(function (sl) { return d.lines[sl]; });
    }

    /* WHAT A LINE CAN SEE: everything walked, plus what was scanned for it.
       Walked pages are shared because reading every entry on a page is a
       fact about the page, not about who was being looked for. */
    function coverage(m, slug) {
      if (!m) return [];
      var mine = (m.by && m.by[slug] && m.by[slug].done) || [];
      return merge((m.walked || []).concat(mine));
    }

    /* The shape every existing caller already expects — `done`, `state`,
       `note`, `since` at the top — assembled for one line. Keeping this the
       return type of get() is why the map panel, the place pages and the
       rings did not each need teaching about lines. */
    function view(m, slug) {
      if (!m) return null;
      var mine = (m.by && m.by[slug]) || {};
      var cov = coverage(m, slug);
      var out = { t: m.t, where: m.where, href: m.href, total: m.total,
                  walked: m.walked || null,
                  state: mine.state, note: mine.note, since: mine.since };
      if (cov.length) out.done = cov;
      return out;
    }

    function markFor(id) {
      var m = load().marks;
      m[id] = m[id] || {};
      m[id].by = m[id].by || {};
      return m[id];
    }
    function mineFor(id, slug) {
      var m = markFor(id);
      m.by[slug] = m.by[slug] || {};
      return m.by[slug];
    }
    /* A mark nothing holds up any more is removed rather than left as an
       empty husk that still counts in «12 volumes marked». */
    function tidy(id) {
      var m = load().marks[id];
      if (!m) return;
      var lines = Object.keys(m.by || {});
      lines.forEach(function (s) {
        var b = m.by[s];
        if (!(b.done && b.done.length) && !b.state && !b.note) delete m.by[s];
      });
      if (!Object.keys(m.by || {}).length && !(m.walked || []).length) {
        delete load().marks[id];
      }
    }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(mem)); }
      catch (e) { /* quota or blocked; the page must not break over it */ }
      /* WHEN THE READER LAST CHANGED SOMETHING, for the backup nudge (research-file.js, line-switcher.js). The fold-in of the
         family archives' published sessions goes through save() too and must not count, or every visitor would be told to
         back up work they never did. */
      if (!folding) {
        try {
          var now = new Date().toISOString();
          if (!localStorage.getItem("ra-own-first")) localStorage.setItem("ra-own-first", now);
          localStorage.setItem("ra-own-last", now);
        } catch (e) { /* stamps are a convenience */ }
      }
    }
    function today() { return new Date().toISOString().slice(0, 10); }

    /* ONE BOOK, ONE KEY, WHEREVER IT IS PRINTED.
       The same register is listed on three surfaces and each had a different
       idea of its id: the map panel had a FamilySearch waypoint («9RK1-T3F»),
       the place page had none and fell back to the whole image URL, and the
       «Start here» list fell back to the title. Marking Births 1734-1756 on
       the map and opening the place page showed it unmarked — I had claimed
       these were the same id and the overlap was literally zero.
       The URL carries the waypoint inside it as `wc=`, so every form can be
       reduced to the same thing. Taken before the first colon because the
       source data disagrees with itself even there: some rows carry
       «9RK1-T3F» and others «3JXZ-K68:172062901,172062902», and the leading
       code is what they share.
       Normalised HERE rather than in the markup, so a list added later cannot
       start a fourth tally by guessing differently. */
    function canonical(id) {
      var raw = String(id || "");
      var kind = raw.indexOf(":") > -1 ? raw.slice(0, raw.indexOf(":")) : "";
      var rest = kind ? raw.slice(kind.length + 1) : raw;
      if (kind !== "volume") return raw;
      var wp = null;
      /* `owc=` AS WELL AS `wc=`. FamilySearch writes the waypoint as `wc=`
         on an ark URL and as `owc=` on a search/image one, and
         data/fs-volumes-world.json — 1,576 places — is entirely the second
         form. Matching only `wc=` meant every one of those volumes fell
         through to «a title, nothing better» and kept its own tally, which
         is the same silent split this function was written to close. */
      var m = rest.match(/[?&]o?wc=([^&]+)/);
      if (m) {
        try { wp = decodeURIComponent(m[1]); } catch (e) { wp = m[1]; }
      } else if (!/^https?:/.test(rest)) {
        wp = rest;
      }
      if (!wp) return raw;                       // a title, nothing better
      wp = wp.split(":")[0].trim();
      return wp ? "volume:" + wp : raw;
    }

    /* «1-47, 60-72» · «1–47» · «5» · «12 to 30» — whatever a person writes.
       Returns merged, sorted, non-overlapping ranges, or null if nothing in
       the string was a number. Silence beats a wrong guess: a string this
       cannot read leaves the stored ranges alone. */
    function parseRanges(text) {
      var s = String(text == null ? "" : text);
      var out = [], any = false;
      s.split(/[,;]+/).forEach(function (part) {
        var m = part.match(/(\d+)\s*(?:[-–—]|to)\s*(\d+)/);
        if (m) { any = true; out.push([+m[1], +m[2]]); return; }
        var one = part.match(/(\d+)/);
        if (one) { any = true; out.push([+one[1], +one[1]]); }
      });
      if (!any) return null;
      return merge(out);
    }
    function merge(list) {
      var r = list.map(function (p) {
        return p[0] <= p[1] ? [p[0], p[1]] : [p[1], p[0]];
      }).filter(function (p) { return p[0] >= 0; })
        .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var out = [];
      r.forEach(function (p) {
        var last = out[out.length - 1];
        /* Adjacent ranges join: 1-47 and 48-60 is 1-60, because a reader who
           typed them separately did not mean to leave a gap of nothing. */
        if (last && p[0] <= last[1] + 1) last[1] = Math.max(last[1], p[1]);
        else out.push([p[0], p[1]]);
      });
      return out;
    }
    /* TWO FAMILIES BECOMING ONE. The work of `b` is folded into `a` the way two machines' work is: pages are unioned, never lost, a note is
       joined, the state that is further along wins, and the later date stands. Nothing is attributed to a family that did not do it, because
       the reader asked for the two to be one. */
    var STATE_RANK = { planned: 1, written: 2, blocked: 3, searched: 4, found: 5, exhausted: 6 };
    function foldBy(a, b) {
      a.done = merge((a.done || []).concat(b.done || []));
      if (!a.done.length) delete a.done;
      if (b.state && (!a.state || (STATE_RANK[b.state] || 0) > (STATE_RANK[a.state] || 0))) a.state = b.state;
      if (b.note) a.note = joinNotes(a.note, b.note);
      if (b.since && (!a.since || b.since > a.since)) a.since = b.since;
      return a;
    }
    /* Move every mark of line `from` under line `into` and drop `from`. Used by mergeLines and, quietly, when a merge made on another
       machine arrives. Returns how many marks moved. */
    function moveLine(d, from, into) {
      var moved = 0;
      Object.keys(d.marks).forEach(function (k) {
        var m = d.marks[k]; if (!m.by || !m.by[from]) return;
        m.by[into] = m.by[into] ? foldBy(m.by[into], m.by[from]) : m.by[from];
        delete m.by[from]; moved++;
      });
      d.alias = d.alias || {};
      d.alias[from] = into;
      Object.keys(d.alias).forEach(function (k) { if (d.alias[k] === from) d.alias[k] = into; });
      delete d.lines[from];
      if (d.active === from) d.active = into;
      return moved;
    }
    /* A family the reader merged or removed, followed to where its work now lives: a slug, "" for removed, or the slug itself. */
    function resolveLine(al, sl) {
      for (var i = 0; sl && al && al[sl] !== undefined && i < 10; i++) sl = al[sl];
      return sl;
    }
    function fmt(ranges) {
      return (ranges || []).map(function (p) {
        return p[0] === p[1] ? String(p[0]) : p[0] + "–" + p[1];
      }).join(", ");
    }
    /* WHERE TO START AGAIN, ONLY WHERE READING STOPPED PART-WAY: the book was being read from its start (the pages begin at 1, 2 or 3),
       or it is back on the to-do list. The answer is the first page not read after reading began, the first gap and not the highest page:
       after 1-47 and 60-72 it is 48. Pages that begin further in are a look inside the book (42-47, for one wedding), and «start again at
       48» sent the reader nowhere; the row says «pages 42-47 read» instead. It also used to answer 1 whenever reading began after page 1.
       NULL when there is nothing to say: nothing recorded, a book read in full (`walked`) or marked «read everything», a look inside, or
       no unread page after what was read. `about` is the mark, or {total, walked, state}. */
    function resume(ranges, about) {
      if (!ranges || !ranges.length) return null;
      var o = about || {};
      if (o.state === "exhausted" || (o.walked && o.walked.length)) return null;
      var first = merge(ranges)[0];
      if (o.state !== "planned" && first[0] > 3) return null;
      var next = first[1] + 1;
      var total = parseInt(o.total, 10) || 0;
      return total && next > total ? null : next;
    }
    function covered(ranges) {
      return (ranges || []).reduce(function (a, p) { return a + (p[1] - p[0] + 1); }, 0);
    }

    /* ---- THE FAMILY SESSIONS' OWN WORK, FOLDED IN ON LOAD ---------------
       David: «is there any way the my research area can just include these
       sessions in the dropdown rather, so I can add to their work and see it
       clearer?» It can, and the only reason it did not was that the file
       existed in the repository and not on the site. build.py publishes it now
       and this reads it, so the Blažević, Defranceski, Falco, Lerena, Booyzen,
       D'Arcy, Mazza and Luwinski sessions' families appear in the switcher
       without anybody running a script or importing anything.

       MERGED, NEVER IMPOSED. It goes through the same fromJSON("merge") path a
       hand import uses, which is additive by design: it adds a family that is
       not there, unions page ranges per line, and never overwrites a value
       this browser already holds. Your own marks always win.

       ONCE PER VERSION, NOT ONCE PER VISIT. The file's `exported` stamp is
       remembered; while it is unchanged nothing is merged again. Without that,
       a family deleted here would reappear on the next page load, which is the
       kind of small betrayal that makes somebody stop trusting a tool. */
    function foldInSessions() {
      var base = (document.documentElement.getAttribute("data-base") || "/");
      var url = base.replace(/\/?$/, "/") + "research-sessions.json";
      fetch(url).then(function (r) { return r.ok ? r.text() : null; })
        .then(function (txt) {
          var doc = null; try { doc = txt && JSON.parse(txt); } catch (e) { doc = null; }
          if (!doc || !doc.marks) return;
          /* WHICH FAMILIES THE SESSIONS PUBLISH, remembered every visit (not once per version): the family picker groups them apart from the
             ones made by hand. A family you made yourself under the same name stays one family; it is simply listed with the sessions'. */
          var slugs = Object.keys(doc.lines || {}).sort().join(","), known = null, knownA = null;
          /* and which archive each came from, with the address of that archive's own site, so the picker can link to it */
          var arch = {};
          Object.keys(doc.lines || {}).forEach(function (sl) {
            var ids = doc.lines[sl] && doc.lines[sl].archive; if (!Array.isArray(ids)) return;
            var list = ids.map(function (i) { var a = doc.archives && doc.archives[i]; return a && /^https:\/\//.test(a.url || "") ? { id: i, name: String(a.name || i).slice(0, 60), url: a.url } : null; }).filter(Boolean);
            if (list.length) arch[sl] = list;
          });
          var archText = JSON.stringify(arch);
          try { known = localStorage.getItem("ra-sessions-lines"); knownA = localStorage.getItem("ra-sessions-arch"); localStorage.setItem("ra-sessions-lines", slugs); localStorage.setItem("ra-sessions-arch", archText); } catch (e) { /* storage blocked: no grouping */ }
          var changed = known !== slugs || knownA !== archText;
          var stamp = "ra-sessions-seen";
          var seen = null;
          try { seen = localStorage.getItem(stamp); } catch (e) { return; }
          /* THE VERSION IS THE FILE'S CONTENT, NOT ITS DATE. `exported` is only a day, and the file is published several times a day: on
             8 Nov 2026 four publishes carried the same "2026-11-08", so a browser that had folded the first never took the other three and
             the family sessions' newer work never showed. FNV-1a over the text changes whenever anything in the file does. */
          var h = 2166136261; for (var i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
          var v = String(doc.exported || doc.built || "") + "." + h.toString(36);
          if (seen === v) { if (changed) document.dispatchEvent(new CustomEvent("ra-progress-changed")); return; }
          folding = true;
          try { window.raProgress.fromJSON(JSON.stringify(doc), "merge"); } finally { folding = false; }
          try { localStorage.setItem(stamp, v); } catch (e) {}
          document.dispatchEvent(new CustomEvent("ra-progress-changed"));
        })
        .catch(function () {});
    }

    function sessionArchives() { try { return JSON.parse(localStorage.getItem("ra-sessions-arch") || "{}") || {}; } catch (e) { return {}; } }
    function sessionLines() {
      try { var o = {}; (localStorage.getItem("ra-sessions-lines") || "").split(",").forEach(function (x) { if (x) o[x] = 1; }); return o; } catch (e) { return {}; }
    }

    window.raProgress = {
      get: function (id) { return view(load().marks[canonical(id)], activeSlug()); },
      /* The whole mark, every line, for the pages that show the breakdown. */
      raw: function (id) { return load().marks[canonical(id)] || null; },

      /* ---- LINES ------------------------------------------------------ */
      lines: function () {
        var d = load();
        return Object.keys(d.lines).map(function (slug) {
          var n = 0;
          Object.keys(d.marks).forEach(function (k) {
            var b = d.marks[k].by && d.marks[k].by[slug];
            if (b && ((b.done && b.done.length) || b.state || b.note)) n++;
          });
          return { slug: slug, name: d.lines[slug].name,
                   where: d.lines[slug].where || "", marks: n,
                   session: !!sessionLines()[slug], archives: sessionArchives()[slug] || [], active: slug === d.active };
        }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      },
      active: activeSlug,
      /* WHICH FAMILIES ARE BEING READ TOGETHER, and which have already worked on a given book: what lets a question about whose mark it is
         put the likely answers first. A reading never changes the family marks go under. */
      reading: readingSlugs,
      workedBy: function (id) {
        var m = load().marks[canonical(id)], by = (m && m.by) || {};
        return Object.keys(by).filter(function (sl) { var b = by[sl]; return b && ((b.done && b.done.length) || b.state || b.note); });
      },
      /* NO FAMILY TO MARK UNDER. Used when the families being read no longer include the one marks went under, so that the next mark asks
         instead of filing it under a family the reader is not looking at. Nothing is deleted. */
      clearActive: function () {
        var d = load();
        if (d.active) { d.active = ""; save(); }
        return "";
      },
      setActive: function (slug) {
        var d = load();
        if (d.lines[slug]) { d.active = slug; save(); }
        return d.active;
      },
      addLine: function (name, where) {
        var d = load();
        var base = slugify(name + (where ? "-" + where : "")) || "line";
        var slug = base, n = 2;
        while (d.lines[slug]) { slug = base + "-" + (n++); }
        if (d.alias) delete d.alias[slug];
        d.lines[slug] = { name: String(name || "Untitled").trim(),
                          where: String(where || "").trim(), made: today() };
        d.active = slug;
        save();
        return slug;
      },
      renameLine: function (slug, name, where) {
        var d = load();
        if (!d.lines[slug]) return null;
        if (name !== undefined) d.lines[slug].name = String(name).trim() || d.lines[slug].name;
        if (where !== undefined) d.lines[slug].where = String(where).trim();
        save();
        return d.lines[slug];
      },
      /* REMOVING A LINE REMOVES ITS WORK, and nothing else's. Pages walked
         stay, because they were never this line's to begin with. The caller
         is expected to have asked first — this does not ask. */
      removeLine: function (slug) {
        var d = load();
        if (!d.lines[slug] || Object.keys(d.lines).length < 2) return false;
        delete d.lines[slug];
        Object.keys(d.marks).forEach(function (k) {
          if (d.marks[k].by) delete d.marks[k].by[slug];
          tidy(k);
        });
        /* REMEMBERED, so the next publish of the family sessions does not bring it back: a family the reader removed stays removed. */
        d.alias = d.alias || {}; d.alias[slug] = "";
        Object.keys(d.alias).forEach(function (k) { if (d.alias[k] === slug) d.alias[k] = ""; });
        if (d.active === slug) d.active = "";
        save();
        return true;
      },
      /* TWO FAMILIES ARE ONE. David: «some of these are the same, e.g. defranceski and defranceschi … how do we combine?» Everything `from`
         holds (pages, states, notes) moves under `into`, `from` is removed, and the choice is remembered, so the published sessions' copy of
         `from` is folded into `into` from then on instead of coming back as a second family. Returns {moved} or null. */
      mergeLines: function (from, into) {
        var d = load();
        if (!from || !into || from === into || !d.lines[from] || !d.lines[into]) return null;
        var moved = moveLine(d, from, into);
        save();
        return { moved: moved, into: into };
      },

      /* ---- MARKS ------------------------------------------------------ */
      /* `walked` is the one flag that changes whose work this is: pages read
         entry by entry belong to every line, so they are stored once at the
         top of the mark instead of under the line that happened to be open. */
      setRanges: function (id, text, opts) {
        id = canonical(id);
        var r = parseRanges(text);
        var walked = !!(opts && opts.walked);
        var slug = needLine(id);
        if (!slug) return null;
        var d = load();
        if (r === null) {
          if (String(text || "").trim() === "") {
            if (walked) { if (d.marks[id]) delete d.marks[id].walked; }
            else if (d.marks[id] && d.marks[id].by) delete d.marks[id].by[slug];
            tidy(id);
          }
        } else if (walked) {
          var m = markFor(id);
          m.walked = r;
          /* Pages now known to have been read in full are no longer this
             line's private business; leaving a duplicate copy under the line
             would double-count in any per-line total. */
          if (m.by[slug] && m.by[slug].done) {
            m.by[slug].done = m.by[slug].done.filter(function (p) {
              return !r.some(function (w) { return p[0] >= w[0] && p[1] <= w[1]; });
            });
            if (!m.by[slug].done.length) delete m.by[slug].done;
          }
          m.by[slug] = m.by[slug] || {};
          m.by[slug].since = today();
        } else {
          var b = mineFor(id, slug);
          b.done = r;
          b.since = today();
        }
        save();
        return view(d.marks[id], slug);
      },
      setTotal: function (id, n) {
        id = canonical(id);
        if (!activeSlug()) { needLine(id); return null; }
        var m = markFor(id);
        n = parseInt(n, 10);
        var slug = needLine(id); if (!slug) return null;
        if (n > 0) m.total = n; else delete m.total;
        mineFor(id, slug).since = today();
        save();
        return view(m, slug);
      },
      setNote: function (id, s) {
        id = canonical(id);
        var slug = needLine(id); if (!slug) return null;
        var b = mineFor(canonical(id), slug);
        if (String(s || "").trim()) b.note = String(s).trim();
        else delete b.note;
        b.since = today();
        tidy(id);
        save();
        return view(load().marks[id], slug);
      },
      /* The label is the BOOK's, not the line's, so it stays at the top of
         the mark where every line reads the same one. */
      setWhat: function (id, what) {
        id = canonical(id);
        if (!activeSlug()) { needLine(id); return null; }
        var m = markFor(id);
        if (what && what.t) m.t = what.t;
        if (what && what.where) m.where = what.where;
        if (what && what.href) m.href = fixHref(what.href);
        save();
        return view(m, activeSlug());
      },
      setState: function (id, v) {
        id = canonical(id);
        var slug = needLine(id); if (!slug) return null;
        var b = mineFor(id, slug);
        if (v) { b.state = v; b.since = today(); }
        else { delete b.state; }
        tidy(id);
        save();
        return view(load().marks[id], slug);
      },
      /* Clearing clears THIS LINE. A shared walk survives it, because one
         family's researcher deciding they are done is not a statement that
         the pages were never read. */
      clear: function (id) {
        id = canonical(id);
        var d = load();
        if (d.marks[id] && d.marks[id].by) delete d.marks[id].by[activeSlug()];
        tidy(id);
        save();
      },
      all: function () { return load().marks; },
      count: function () {
        var d = load(), slug = activeSlug(), n = 0;
        Object.keys(d.marks).forEach(function (k) {
          var b = d.marks[k].by && d.marks[k].by[slug];
          if ((b && ((b.done && b.done.length) || b.state || b.note)) ||
              (d.marks[k].walked || []).length) n++;
        });
        return n;
      },
      toJSON: function () {
        var d = load();
        var out = { v: 2, exported: today(), lines: d.lines, active: d.active, marks: d.marks };
        if (d.alias && Object.keys(d.alias).length) out.alias = d.alias;
        return JSON.stringify(out, null, 1);
      },
      /* READ THE STORED RESEARCH AGAIN. The kit holds one copy in memory; the live tour swaps what is stored for a throwaway copy and back, and needs the kit to follow. */
      reload: function () { mem = null; load(); },
      fromJSON: function (text, mode) {
        var inc = JSON.parse(text);
        if (!inc || !inc.marks) throw new Error("not a Record Atlas progress file");
        var d = load();
        /* A v1 FILE STILL IMPORTS. It has no lines, so its marks land in one
           named after the file's own date — not merged into whatever line
           happens to be open, which would attribute somebody else's work to
           this family. */
        if (!inc.lines) {
          var slug = "imported-" + (inc.exported || today());
          if (!d.lines[slug]) {
            d.lines[slug] = { name: "Imported " + (inc.exported || today()),
                              where: "", made: today() };
          }
          var lifted = {};
          Object.keys(inc.marks).forEach(function (k) {
            var m = inc.marks[k], mine = {};
            ["done", "state", "note", "since"].forEach(function (f) {
              if (m[f] !== undefined) { mine[f] = m[f]; delete m[f]; }
            });
            m.by = {}; m.by[slug] = mine;
            lifted[k] = m;
          });
          inc.marks = lifted;
        } else {
          /* A FAMILY THE READER MERGED OR REMOVED IS NOT BROUGHT BACK. The choices made here (and on another machine, which sends its own) are
             followed: an incoming family that was merged lands in the one it was merged into, one that was removed is left out. A "replace"
             import is a restore and keeps what the file says. */
          var al = d.alias = d.alias || {};
          if (mode !== "replace") {
            Object.keys(inc.alias || {}).forEach(function (k) { if (typeof inc.alias[k] === "string" && !(k in al)) al[k] = inc.alias[k]; });
            Object.keys(al).forEach(function (k) {
              var t = al[k];
              if (t && d.lines[k] && (d.lines[t] || (inc.lines && inc.lines[t]))) {
                if (!d.lines[t]) d.lines[t] = inc.lines[t];
                moveLine(d, k, t);
              }
            });
          }
          Object.keys(inc.lines).forEach(function (sl) {
            if (mode !== "replace" && al[sl] !== undefined) return;
            if (!d.lines[sl]) d.lines[sl] = inc.lines[sl];
          });
          if (mode !== "replace") {
            Object.keys(inc.marks).forEach(function (k) {
              var by = inc.marks[k].by; if (!by) return;
              Object.keys(by).forEach(function (sl) {
                if (al[sl] === undefined) return;
                var t = resolveLine(al, sl);
                if (t && t !== sl && d.lines[t]) by[t] = by[t] ? foldBy(by[t], by[sl]) : by[sl];
                delete by[sl];
              });
              /* a mark whose only work was a removed family's is not carried in as an empty husk */
              if (!Object.keys(by).length && !(inc.marks[k].walked || []).length) delete inc.marks[k];
            });
          }
        }
        Object.keys(inc.marks).forEach(function (k) {
          var incoming = inc.marks[k];
          if (mode === "replace" || !d.marks[k]) { d.marks[k] = incoming; return; }
          var mine = d.marks[k];
          mine.t = mine.t || incoming.t;
          mine.where = mine.where || incoming.where;
          mine.href = fixHref(mine.href || incoming.href);
          /* WHERE THE SESSIONS PLACED IT. A mark this browser already holds was made before the importer could file it under a place
             (a film's waypoint, an Antenati register's comune), and "never overwrites" left it floating in "not yet tied to a place"
             for good. Missing place facts are filled in; one this browser already has is never replaced. */
          ["place", "placedBy", "waypoint", "opensAt"].forEach(function (f) { if (incoming[f] && !mine[f]) mine[f] = incoming[f]; });
          if (incoming.total && !mine.total) mine.total = incoming.total;
          if (incoming.walked) mine.walked = merge((mine.walked || []).concat(incoming.walked));
          mine.by = mine.by || {};
          Object.keys(incoming.by || {}).forEach(function (sl) {
            var a = mine.by[sl], b = incoming.by[sl];
            if (!a) { mine.by[sl] = b; return; }
            /* MERGING TWO MACHINES MUST NOT LOSE A PAGE — per line, now,
               because a union across lines would hand one family credit for
               another's reading. */
            a.done = merge((a.done || []).concat(b.done || []));
            if (!a.done.length) delete a.done;
            if (b.state && !a.state) a.state = b.state;
            if (b.note) a.note = joinNotes(a.note, b.note);
            if (b.since && (!a.since || b.since > a.since)) a.since = b.since;
          });
        });
        save();
        return Object.keys(inc.marks).length;
      },
      coverage: function (id, slug) {
        return coverage(load().marks[canonical(id)], slug || activeSlug());
      },
      canonical: canonical,
      parseRanges: parseRanges,
      fmt: fmt,
      resume: resume,
      covered: covered,
      /* THE FAMILY SESSIONS' PUBLISHED WORK IS AN OPT-IN (roadmap 0.5, 28 Dec 2026). A visitor used to open My research and find the
         owner's eight family archives already in the switcher, on the home card and in the Tree Canvas list: someone else's research as the
         first impression. Now a browser starts empty. Turn it on once with the button on My research, or with ?family-sessions=on on any
         page (the owner does this once per browser); ?family-sessions=off stops further updates (what was merged stays, it is yours now). */
      familySessions: function (on) {
        if (arguments.length) { try { localStorage.setItem("ra-family-sessions", on ? "1" : "0"); } catch (e) {} }
        var now = false; try { now = localStorage.getItem("ra-family-sessions") === "1"; } catch (e) {}
        if (now && arguments.length) foldInSessions();
        return now;
      }
    };
    (function () {
      var q = /[?&]family-sessions=(on|off)\b/.exec(typeof location !== "undefined" ? location.search : "");
      if (q) { try { localStorage.setItem("ra-family-sessions", q[1] === "on" ? "1" : "0"); } catch (e) {} }
      var on = false; try { on = localStorage.getItem("ra-family-sessions") === "1"; } catch (e) {}
      if (on) foldInSessions();
    })();
  })();
