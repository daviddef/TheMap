/* MY STORIES: the stories a reader has told the Atlas, kept in this browser so they can come back and add to them.

   A story is a name, the family research (line) it belongs to, and PIECES: the family story as first told, then each document line, photo
   note or other note added later. The Atlas reads the pieces together, so every piece added lets the journey, the names and the plan
   say more. Only text is kept. A photo itself is never stored (size, and who is in it): the reader keeps their copy and types or pastes
   what it says as a piece.

   Stored under `ra-stories-v1` and carried in the research file (research-file.js) so it is backed up, shared between devices, and
   encrypted with the six words when the reader has sync on. Deletions are remembered (`gone`, and a story's `pgone` for pieces) so a
   merge from another device cannot bring back what was removed here.

   RECENT STORIES (26 Dec 2026, David: «add mini cards for our last used stories … I don't like that clicking "Tell a story" doesn't save it to research»): every story told
   in the tool is kept on its own, as a RECENT story (`auto: true`, with a one-line `gist`), the last ten only. They live in this same store, so the research file carries
   them (backup, devices, the six-word online copy). `list()` still means the stories you saved on purpose; `recent()` is the others; `keep(id)` makes a recent one permanent,
   and an explicit save of the same words takes its recent copy away.

   A classic script (loaded with one <script> tag, evaluated by the tests); this file reads and writes localStorage only when asked to. */
(function (root) {
  "use strict";
  var KEY = "ra-stories-v1", KINDS = ["story", "document", "photo", "note", "voice"];
  var NAME_MAX = 80, LABEL_MAX = 80, TEXT_MAX = 6000, PIECES_MAX = 60, STORIES_MAX = 60, DATA_MAX = 24000, RECENT_MAX = 10, GONE_MAX = 400, GIST_MAX = 120;

  function now() { return new Date().toISOString(); }
  function rid(prefix) { var a = new Uint8Array(6); (root.crypto || { getRandomValues: function (x) { for (var i = 0; i < x.length; i++) x[i] = Math.floor(Math.random() * 256); } }).getRandomValues(a); return prefix + Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function str(x, max) { return String(x == null ? "" : x).replace(/\s+$/g, "").slice(0, max); }
  function empty() { return { v: 1, stories: {}, gone: {} }; }

  /* What a stored or received document is allowed to hold. Anything else is dropped, so a hand-edited file cannot put markup or a huge string in. */
  function clean(d) {
    var out = empty();
    if (!d || typeof d !== "object") return out;
    Object.keys(d.gone || {}).forEach(function (i) { if (typeof d.gone[i] === "string") out.gone[String(i).slice(0, 40)] = d.gone[i].slice(0, 30); });
    var n = 0, na = 0;
    Object.keys(d.stories || {}).forEach(function (id) {
      var s = d.stories[id]; if (!s || typeof s !== "object" || (s.auto === true ? na >= RECENT_MAX : n >= STORIES_MAX)) return;
      var st = { id: String(s.id || id).slice(0, 40), name: str(s.name, NAME_MAX).trim() || "Untitled story", line: str(s.line, 80), created: str(s.created, 30), updated: str(s.updated, 30), pieces: [], pgone: {} };
      if (s.auto === true) { st.auto = true; st.gist = str(s.gist, GIST_MAX).trim(); }
      var b = Math.round(Number(s.born)); if (b >= 1500 && b <= 2100) st.born = b;
      /* MOVES (29 Dec 2026): the places the story walks through, in order, one path per person it follows (the teller first). Place names and coordinates and a year,
         nothing about who: it is what /my-research/ draws as arrows when "Show movements" is on. Capped so a hand-edited file cannot grow it. */
      if (Array.isArray(s.moves)) {
        st.moves = s.moves.slice(0, 8).map(function (path) {
          return (Array.isArray(path) ? path : []).slice(0, 14).map(function (q) {
            var la = Number(q && q.la), lo = Number(q && q.lo), y = Math.round(Number(q && q.y));
            return (isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) ? { n: str(q.n, 60), la: Math.round(la * 1e4) / 1e4, lo: Math.round(lo * 1e4) / 1e4, y: y >= 500 && y <= 2100 ? y : null } : null;
          }).filter(Boolean);
        }).filter(function (path) { return path.length >= 2; });
        if (!st.moves.length) delete st.moves;
      }
      if (s.pick && typeof s.pick === "object") { st.pick = {}; Object.keys(s.pick).slice(0, 40).forEach(function (w) { if (typeof s.pick[w] === "string") st.pick[str(w, 60)] = s.pick[w].slice(0, 80); }); }
      Object.keys(s.pgone || {}).forEach(function (p) { if (typeof s.pgone[p] === "string") st.pgone[String(p).slice(0, 40)] = s.pgone[p].slice(0, 30); });
      (Array.isArray(s.pieces) ? s.pieces : []).slice(0, PIECES_MAX).forEach(function (p) {
        if (!p || typeof p !== "object" || st.pgone[p.id]) return;
        st.pieces.push({ id: String(p.id || rid("p")).slice(0, 40), kind: KINDS.indexOf(p.kind) > -1 ? p.kind : "note", label: str(p.label, LABEL_MAX), text: str(p.text, TEXT_MAX), added: str(p.added, 30) });
        if (typeof p.route === "boolean") st.pieces[st.pieces.length - 1].route = p.route;
        /* A VOICE (story-voices.js): what a relative says of ONE person on the tree, in their own words, labelled with who says it. `about` is the person as the tree
           names them, `by` the teller. It is family memory, never a record, and the Atlas does not read it as the family story (textOf leaves it out). */
        if (st.pieces[st.pieces.length - 1].kind === "voice") { var vp = st.pieces[st.pieces.length - 1]; vp.about = str(p.about, LABEL_MAX).trim(); vp.by = str(p.by, LABEL_MAX).trim(); }
        /* a KEPT piece (David, 7 Dec 2026): what Claude read, or the words as they were before a tidy. `rec` means it is a record of how the story was made, not a
           second telling of it, so the Atlas does not read it again as the family's words; `data` is the same thing as the page can draw it again (JSON text). */
        if (p.rec === true) st.pieces[st.pieces.length - 1].rec = true;
        if (typeof p.data === "string" && p.data) st.pieces[st.pieces.length - 1].data = str(p.data, DATA_MAX);
      });
      if (out.gone[st.id] && out.gone[st.id] >= st.updated) return;
      out.stories[st.id] = st; if (st.auto) na++; else n++;
    });
    /* the memory of removals is bounded: the latest GONE_MAX, so ten recent stories rolling off each day cannot grow the file for ever */
    var gk = Object.keys(out.gone); if (gk.length > GONE_MAX) { gk.sort(function (a, b) { return String(out.gone[b]).localeCompare(String(out.gone[a])); }); gk.slice(GONE_MAX).forEach(function (i) { delete out.gone[i]; }); }
    return out;
  }

  /* Two copies of the stories (this device and another): a story by id, the later `updated` taking the fields; pieces from both by id unless
     removed (`pgone`) after they were added; a story removed (`gone`) after it was last changed stays removed. Only adds, so nothing is lost. */
  function merge(mine, theirs) {
    mine = clean(mine); theirs = clean(theirs);
    var out = empty();
    [mine.gone, theirs.gone].forEach(function (g) { Object.keys(g).forEach(function (i) { if (!out.gone[i] || g[i] > out.gone[i]) out.gone[i] = g[i]; }); });
    var ids = {}; Object.keys(mine.stories).concat(Object.keys(theirs.stories)).forEach(function (i) { ids[i] = 1; });
    Object.keys(ids).forEach(function (id) {
      var a = mine.stories[id], b = theirs.stories[id], win = !a ? b : !b ? a : ((b.updated || "") > (a.updated || "") ? b : a), other = win === a ? b : a;
      var s = clone(win);
      if (other) {
        Object.keys(other.pgone || {}).forEach(function (p) { if (!s.pgone[p] || other.pgone[p] > s.pgone[p]) s.pgone[p] = other.pgone[p]; });
        var have = {}; s.pieces.forEach(function (p) { have[p.id] = 1; });
        other.pieces.forEach(function (p) { if (!have[p.id] && !s.pgone[p.id]) s.pieces.push(clone(p)); });
        s.pieces = s.pieces.filter(function (p) { return !s.pgone[p.id]; }).sort(function (x, y) { return String(x.added).localeCompare(String(y.added)); }).slice(0, PIECES_MAX);
        if (s.auto && !other.auto) { delete s.auto; delete s.gist; }   /* kept on one device: kept */
        if (!s.line && other.line) s.line = other.line;
        if (s.born == null && other.born != null) s.born = other.born;
        if (other.pick) s.pick = Object.assign({}, other.pick, s.pick || {});
      }
      if (out.gone[id] && out.gone[id] >= (s.updated || "")) return;
      out.stories[id] = s;
    });
    return clean(out);
  }

  /* Everything the Atlas reads, in the order it was added: the story as told, then each later piece. */
  /* Does this piece draw the journey? The family story does; an article, a photo's caption or a note adds years, people and "also mentioned"
     places but does not add stops to the route unless the reader says so (an obituary names a street, a mill and a brother's town). */
  function routeOn(p) { return typeof p.route === "boolean" ? p.route : p.kind === "story"; }
  function textOf(story, routeOnly) {
    var ps = story && story.pieces || [];
    ps = ps.filter(function (p) { return !p.rec && p.kind !== "voice"; });     /* a kept record (the words before a tidy, a reading) is not read again as the family's own words */
    if (routeOnly && ps.some(function (p) { return p.text && routeOn(p); })) ps = ps.filter(routeOn);
    return ps.map(function (p) { return p.text; }).filter(Boolean).join("\n\n");
  }
  /* What the reader holds, for the plan: the family story always, plus a document, a photo or a letter when a piece of that kind was added. */
  function holdsOf(story) {
    var k = {}; (story && story.pieces || []).forEach(function (p) { k[p.kind] = 1; });
    var out = []; if (k.document) out.push("document"); if (k.photo) out.push("photo");
    return out.length ? out : null;
  }
  function summary(story) {
    var c = { story: 0, document: 0, photo: 0, note: 0 }; (story && story.pieces || []).forEach(function (p) { c[p.kind] = (c[p.kind] || 0) + 1; });
    return c;
  }

  var api = { routeOn: routeOn, KEY: KEY, KINDS: KINDS, clean: clean, merge: merge, textOf: textOf, holdsOf: holdsOf, summary: summary, empty: empty };

  /* ---- the store, in the browser ------------------------------------------------------------------------------------------------ */
  if (root.document) {
    var ls = function () { try { return root.localStorage; } catch (e) { return null; } };
    var read = function () { var s = ls(); try { return clean(JSON.parse(s.getItem(KEY) || "null")); } catch (e) { return empty(); } };
    var write = function (d) {
      var s = ls(); if (!s) return false;
      try { s.setItem(KEY, JSON.stringify(clean(d))); } catch (e) { return false; }
      try { if (root.document) root.document.dispatchEvent(new root.CustomEvent("ra-progress-changed")); } catch (e) { /* not in a page */ }
      return true;
    };
    var touch = function (s) { s.updated = now(); };
    api.load = read;
    /* the stories saved on purpose, by name; the recent ones (told, not yet kept) are `recent()` */
    api.list = function () { var d = read(); return Object.keys(d.stories).map(function (i) { return d.stories[i]; }).filter(function (s) { return !s.auto; }).sort(function (a, b) { return a.name.localeCompare(b.name); }); };
    /* newest first; two told in the same instant keep the order they were added in (the later one first) */
    var newest = function (d) { var at = {}; Object.keys(d.stories).forEach(function (i, n) { at[i] = n; }); return Object.keys(d.stories).filter(function (i) { return d.stories[i].auto; }).sort(function (x, y) { return String(d.stories[y].updated).localeCompare(String(d.stories[x].updated)) || at[y] - at[x]; }); };
    api.recent = function () { var d = read(); return newest(d).map(function (i) { return d.stories[i]; }); };
    /* keep a story that was just told. `o.id` is the recent story being edited (its words change as the reader types); the same words already kept, saved or recent, are not kept twice. */
    api.keepRecent = function (o) {
      o = o || {}; var text = str(o.text, TEXT_MAX); if (text.trim().length < 20) return null;
      var d = read(), t = now(), id = o.id && d.stories[o.id] && d.stories[o.id].auto ? o.id : null;
      if (!id) {
        var same = Object.keys(d.stories).filter(function (i) { return textOf(d.stories[i]).trim() === text.trim(); })[0];
        if (same) { if (d.stories[same].auto) { d.stories[same].updated = t; write(d); } return same; }
        id = rid("s"); d.stories[id] = { id: id, name: "Untitled story", line: "", created: t, updated: t, pieces: [], pgone: {}, auto: true, gist: "" };
      }
      var s = d.stories[id], first = s.pieces[0];
      s.name = str(o.name, NAME_MAX).trim() || s.name; s.gist = str(o.gist, GIST_MAX).trim(); s.updated = t;
      s.pieces = [{ id: first ? first.id : rid("p"), kind: "story", label: "The family story", text: text, added: first ? first.added : t }];
      if (o.line) s.line = str(o.line, 80);
      newest(d).slice(RECENT_MAX).forEach(function (i) { delete d.stories[i]; d.gone[i] = t; });
      return write(d) ? id : null;
    };
    api.keep = function (id) { return api.update(id, function (s) { delete s.auto; delete s.gist; }); };
    /* the words were saved on purpose: their recent copy goes */
    api.dropRecentLike = function (text) {
      var d = read(), t = now(), n = 0; text = String(text || "").trim(); if (!text) return 0;
      Object.keys(d.stories).forEach(function (i) { var s = d.stories[i]; if (s.auto && textOf(s).trim() === text) { delete d.stories[i]; d.gone[i] = t; n++; } });
      if (n) write(d); return n;
    };
    api.get = function (id) { return read().stories[id] || null; };
    api.create = function (o) {
      o = o || {}; var d = read(), id = rid("s"), t = now();
      var s = { id: id, name: str(o.name, NAME_MAX).trim() || "Untitled story", line: str(o.line, 80), created: t, updated: t, pieces: [], pgone: {} };
      if (o.text && String(o.text).trim()) s.pieces.push({ id: rid("p"), kind: KINDS.indexOf(o.kind) > -1 ? o.kind : "story", label: str(o.label, LABEL_MAX) || "The family story", text: str(o.text, TEXT_MAX), added: t });
      if (o.born != null) s.born = o.born;
      d.stories[id] = s; return write(d) ? id : null;
    };
    api.update = function (id, fn) { var d = read(), s = d.stories[id]; if (!s) return false; fn(s); touch(s); d.stories[id] = s; return write(d); };
    api.addPiece = function (id, p) {
      var pid = rid("p");
      return api.update(id, function (s) { var np = { id: pid, kind: KINDS.indexOf(p.kind) > -1 ? p.kind : "note", label: str(p.label, LABEL_MAX), text: str(p.text, TEXT_MAX), added: now() }; if (np.kind === "voice") { np.about = str(p.about, LABEL_MAX).trim(); np.by = str(p.by, LABEL_MAX).trim(); } if (p.rec === true) np.rec = true; if (typeof p.data === "string" && p.data) np.data = str(p.data, DATA_MAX); s.pieces.push(np); }) ? pid : null;
    };
    api.editPiece = function (id, pid, p) { return api.update(id, function (s) { s.pieces.forEach(function (x) { if (x.id === pid) { if (p.label != null) x.label = str(p.label, LABEL_MAX); if (p.text != null) x.text = str(p.text, TEXT_MAX); if (typeof p.data === "string") { if (p.data) x.data = str(p.data, DATA_MAX); else delete x.data; } if (p.rec === true) x.rec = true; if (p.kind && KINDS.indexOf(p.kind) > -1) x.kind = p.kind; } }); }); };
    api.removePiece = function (id, pid) { return api.update(id, function (s) { s.pieces = s.pieces.filter(function (x) { return x.id !== pid; }); s.pgone[pid] = now(); }); };
    api.setRoute = function (id, pid, on) { return api.update(id, function (s) { s.pieces.forEach(function (x) { if (x.id === pid) x.route = !!on; }); }); };
    api.rename = function (id, name) { return api.update(id, function (s) { s.name = str(name, NAME_MAX).trim() || s.name; }); };
    api.setLine = function (id, slug) { return api.update(id, function (s) { s.line = str(slug, 80); }); };
    /* quiet: the places a story passes through are worked out from its words, so storing them is not an edit, and the lists that sort by "updated" must not move. */
    api.setMoves = function (id, paths) {
      var d = read(), s = d.stories[id]; if (!s) return false;
      var before = JSON.stringify(s.moves || null); s.moves = paths; d.stories[id] = s; var c = clean(d); var after = JSON.stringify((c.stories[id] || {}).moves || null);
      if (before === after) return true;
      var keep = c.stories[id]; if (!keep) return false; d.stories[id] = Object.assign({}, s, { moves: keep.moves }); if (!keep.moves) delete d.stories[id].moves; return write(d);
    };
    api.setBorn = function (id, y) { return api.update(id, function (s) { if (y == null) delete s.born; else s.born = y; }); };
    api.setPick = function (id, word, rowId) { return api.update(id, function (s) { s.pick = s.pick || {}; if (rowId) s.pick[str(word, 60)] = String(rowId).slice(0, 80); else delete s.pick[word]; }); };
    api.remove = function (id) { var d = read(); if (!d.stories[id]) return false; delete d.stories[id]; d.gone[id] = now(); return write(d); };
    api.mergeIn = function (theirs) { var d = merge(read(), theirs); return write(d) ? Object.keys(d.stories).length : 0; };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStories = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
