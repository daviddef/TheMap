/* THE STORY AND ITS PICTURES, READ TOGETHER. David: «Add a second one next to the top button for read attachment and story together. I want Claude
   to be able to interpret the story and the attachments as a united storyline».

   Until now the pictures were read on their own (story-read.js) and the story was read on its own (the page); each said its own piece. This puts them
   side by side and asks Claude's case-file reader (the same one the Interpret tab uses, POST /v1/casefile, two to six documents) to say what they show
   TOGETHER: who on the picture is who in the story, what the picture confirms, where the two disagree, and what to look for next.

   The story goes in as document 1, labelled for what it is: the writer's own account from family memory, which is NOT a record. The pictures follow as
   documents 2 to 6, already read. Nothing here is a finding: the answer is a draft to check against the pictures, and every line says which of them it
   rests on. No Worker change was needed: the Worker takes any JSON for a document and numbers them itself.

   The pure half (buildDocs, question, relabel, tries) is exported for the tests. Everything drawn is put in as text, never as markup. Classic script. */
(function (root) {
  "use strict";
  var MAX_PICS = 5, MAX_STORY = 6000;

  function clip(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  /* a document as read, without its empty fields, so the request is small and the model is not shown blanks (the same rule as the Interpret tab's) */
  function compact(o) {
    if (Array.isArray(o)) { var a = o.map(compact).filter(function (x) { return x !== undefined; }); return a.length ? a : undefined; }
    if (o && typeof o === "object") {
      var r = {}, any = false;
      Object.keys(o).forEach(function (k) { var v = compact(o[k]); if (v !== undefined && v !== false) { r[k] = v; any = true; } });
      return any ? r : undefined;
    }
    if (o == null || (typeof o === "string" && !o.trim())) return undefined;
    return o;
  }

  /* document 1 is the writer's words; documents 2.. are the pictures, in the order they were added */
  var MAX_VOICE_DOCS = 3, LABELS = null;
  function buildDocs(story, pictures, voices) {
    var docs = [{
      doc: 1,
      doc_type: "The writer's own account of their family",
      what_it_is: "Written by the person asking, from family memory and what they were told. It is NOT a record: nothing in it is documented until a picture or a register says so. Treat what only this account says as told, not proven.",
      text: clip(story, MAX_STORY)
    }];
    var vd = (voices || []).slice(0, MAX_VOICE_DOCS);
    (pictures || []).slice(0, MAX_PICS - vd.length).forEach(function (d, i) { docs.push(compact(Object.assign({ doc: i + 2 }, d || {}))); });
    /* VOICES (story-voices.js): one document for each person, every teller's own words under their name. Family memory, said so, never a record. */
    vd.forEach(function (v) {
      var names = []; (v.lines || []).forEach(function (l) { if (names.indexOf(l.by) < 0) names.push(l.by); });
      docs.push({ doc: docs.length + 1, doc_type: "A relative's memory of " + v.about,
        what_it_is: "Told by " + names.join(" and ") + " about " + v.about + ", from family memory. It is NOT a record. Where two tellers differ, say so; do not settle it: only a register can.",
        text: (v.lines || []).map(function (l) { return l.by + ": " + clip(l.text, 1500); }).join("\n") });
    });
    return docs;
  }
  /* «doc 4» for a voice reads as the memory of that person and who told it, not as a number */
  function labelsOf(docs) { var m = {}; (docs || []).forEach(function (d) { if (/^A relative's memory of /.test(d.doc_type || "")) m[d.doc] = "the memory of " + String(d.doc_type).replace(/^A relative's memory of /, "") + " (" + String(d.what_it_is).replace(/^Told by (.*?) about .*$/, "$1") + ")"; }); return m; }
  function titleOf(meta) {
    var parts = ["your story"]; if (meta && meta.voices) parts.push("the voices"); if (meta && meta.pics) parts.push(meta.pics === 1 ? "the picture" : "the pictures");
    var t = parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function question(nPics, nVoices) {
    if (nVoices) return "Read document 1 (the writer's own account)" + (nPics ? ", the " + (nPics === 1 ? "picture" : nPics + " pictures") : "") + " and the relatives' memories (documents that begin \"A relative's memory of\") as one storyline. Keep every teller's version under their name. Say where the tellers agree, where they differ (a year, a place, a name), and what only one of them says. Say who on a picture is who in a memory. Do not settle a difference: say which register could.";
    return "Read document 1 (the writer's own account) and the " + (nPics === 1 ? "picture" : nPics + " pictures") + " (the other documents) as one storyline. Who on the " + (nPics === 1 ? "picture" : "pictures") + " is who in the account; what the " + (nPics === 1 ? "picture confirms" : "pictures confirm") + "; where they disagree or leave a gap; what to search next.";
  }
  /* the tries it uses: two for each picture not yet read, two for putting them together */
  function tries(unread) { return (unread || 0) * 2 + 2; }

  /* «doc 1» is the story and «doc 3» is the second picture: say that, so nobody has to count */
  function nameOf(n) { return n === 1 ? "your story" : (LABELS && LABELS[n]) || "picture " + (n - 1); }
  function relabel(s) {
    return String(s == null ? "" : s).replace(/\bdoc(?:ument)?s?\s+(\d+(?:\s*(?:,|and|&|\+)\s*\d+)*)/gi, function (m, list) {
      var ns = list.match(/\d+/g).map(function (x) { return nameOf(Number(x)); });
      return ns.length > 1 ? ns.slice(0, -1).join(", ") + " and " + ns[ns.length - 1] : ns[0];
    });
  }

  /* a sentence that began «Doc 1 …» now begins «your story …»: put the capital back */
  function sentence(s) { s = relabel(s); return s.charAt(0).toUpperCase() + s.slice(1); }

  var VERDICT = { likely: "Probably the same person", possible: "Possibly the same person", unlikely: "Probably different people", "not enough": "Not enough to say if it is one person" };

  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = String(text); if (cls) e.className = cls; return e; }
  function list(items, cls) { var ul = el("ul", null, cls || "st-list"); items.forEach(function (x) { if (x) ul.append(x instanceof Node ? x : el("li", x)); }); return ul; }
  function section(box, title, node) { if (!node) return; box.append(el("h4", title, "st-h"), node); }
  function tag(text, cls) { return el("span", text, "st-tag " + (cls || "")); }

  /* draw the finished reading into `box` (cleared first). cf is the case file the Worker returned (or {unparsed, draft}). */
  function draw(box, cf, meta) {
    if (!box || typeof document === "undefined") return;
    box.textContent = ""; meta = meta || {}; LABELS = meta.labels || null;
    if (!cf) { box.hidden = true; return; }
    box.hidden = false;
    var card = el("section", null, "st"); card.setAttribute("aria-label", titleOf(meta) + ", read together");
    card.append(el("h3", titleOf(meta) + ", read together", "st-title"),
      el("p", "A draft by Claude, to check against " + (meta.pics ? "the pictures" : "the registers") + ". It is a lead, never a finding.", "st-sub"));
    if (cf.unparsed) { card.append(el("p", sentence(cf.draft || ""))); box.append(card); return; }
    if (cf.headline) card.append(el("p", sentence(cf.headline), "st-head"));

    (cf.groups || []).forEach(function (g) {
      var v = el("div", null, "st-verdict is-" + String(g.verdict || "").replace(/\s+/g, "-"));
      v.append(el("b", VERDICT[g.verdict] || g.verdict || ""), el("span", relabel("doc " + (g.docs || []).join(", ")), "st-on"));
      var why = (g.because || []).length || (g.against || []).length;
      if (why) {
        var d = el("details", null, "st-why"); d.append(el("summary", "Why"));
        if ((g.because || []).length) { d.append(el("span", "Points the same way", "st-k"), list(g.because.map(sentence))); }
        if ((g.against || []).length) { d.append(el("span", "Does not fit", "st-k"), list(g.against.map(sentence))); }
        v.append(d);
      }
      card.append(v);
    });

    if ((cf.timeline || []).length) {
      var ol = el("ol", null, "st-time");
      cf.timeline.forEach(function (t) {
        var li = el("li"); li.append(el("b", t.date || "?"), document.createTextNode(" " + (t.event || "") + (t.place ? " · " + t.place : "")));
        if (t.who) li.append(el("span", t.who, "st-on"));
        if (t.status === "inferred") li.append(tag("inferred", "is-model"));
        if (t.source) li.append(el("span", relabel(t.source), "st-on"));
        ol.append(li);
      });
      section(card, "The storyline, in order", ol);
    }

    section(card, "What they show about the family", (cf.profile || []).length ? list(cf.profile.map(function (f) {
      var li = el("li", sentence(f.fact || "")); if (f.status === "inferred") li.append(tag("inferred", "is-model")); if (f.evidence) li.append(el("span", relabel(f.evidence), "st-on")); return li;
    })) : null);

    var gaps = (cf.conflicts || []).map(function (x) {
      var li = el("li"); li.append(el("b", sentence(x.issue || "").replace(/([^.:;!?])$/, "$1:")), document.createTextNode(" " + sentence(x.detail || "") + (x.how_to_settle ? " To settle it: " + relabel(x.how_to_settle) : ""))); return li;
    });
    section(card, gaps.length ? "Where the " + (meta.voices ? "story, the voices" + (meta.pics ? " and the pictures" : "") : "story and the pictures") + " do not agree, or leave a gap" : "", gaps.length ? list(gaps) : null);

    var names = (cf.names_and_places || []).map(function (x) {
      var li = el("li"); li.append(el("b", (x.as_written || []).map(relabel).join(" · ")), document.createTextNode(x.reading ? ": " + relabel(x.reading) : "")); if (x.why_it_varies) li.append(el("span", relabel(x.why_it_varies), "st-on")); return li;
    });
    section(card, "Names and places, as each one writes them", names.length ? list(names) : null);

    var next = (cf.next_steps || []).map(function (s) {
      var li = el("li"); li.append(el("b", relabel(s.look_for || "")));
      if (s.where) li.append(document.createTextNode(" — " + relabel(s.where)));
      if (s.search_with) li.append(el("span", "Search with: " + relabel(s.search_with), "st-on"));
      if (s.could_settle) li.append(el("span", "Could settle: " + relabel(s.could_settle), "st-on"));
      return li;
    });
    section(card, "What to look for next", next.length ? list(next, "st-list st-next") : null);

    var notes = (cf.adds || []).concat(cf.cautions || []).map(sentence);
    if (notes.length) { var dn = el("details", null, "st-why"); dn.append(el("summary", "Notes and cautions"), list(notes)); card.append(dn); }
    card.append(el("p", "Claude was given your words" + (meta.voices ? ", the voices as they were written" : "") + (meta.pics ? " and the readings of the pictures, not the pictures themselves" : "") + ", and can be wrong. Nothing here is a finding.", "st-fine"));
    box.append(card);
  }

  /* the same reading as plain text, for a saved story's log and for a pack that is sent to someone: «doc 1» said as «your story», nothing left out that the card shows */
  function asText(cf, meta) {
    if (!cf) return "";
    meta = meta || {}; LABELS = meta.labels || null;
    var out = [titleOf(meta) + ", read together. A draft by Claude, to check against " + (meta.pics || !meta.voices ? "the pictures" : "the registers") + ". It is a lead, never a finding."];
    if (cf.unparsed) { out.push(sentence(cf.draft || "")); return out.join("\n").trim(); }
    if (cf.headline) out.push("", sentence(cf.headline));
    (cf.groups || []).forEach(function (g) {
      out.push("", (VERDICT[g.verdict] || g.verdict || "") + ": " + relabel("doc " + (g.docs || []).join(", ")));
      (g.because || []).forEach(function (x) { out.push("  + " + sentence(x)); });
      (g.against || []).forEach(function (x) { out.push("  - " + sentence(x)); });
    });
    if ((cf.timeline || []).length) { out.push("", "The storyline, in order:"); cf.timeline.forEach(function (t) { out.push("  " + (t.date || "?") + " " + (t.event || "") + (t.place ? " (" + t.place + ")" : "") + (t.who ? ", " + t.who : "") + (t.status === "inferred" ? " [inferred]" : "") + (t.source ? " (" + relabel(t.source) + ")" : "")); }); }
    if ((cf.profile || []).length) { out.push("", "What they show about the family:"); cf.profile.forEach(function (f) { out.push("  " + sentence(f.fact || "") + (f.status === "inferred" ? " [inferred]" : "") + (f.evidence ? " (" + relabel(f.evidence) + ")" : "")); }); }
    if ((cf.conflicts || []).length) { out.push("", "Where the " + (meta.voices ? "story, the voices" + (meta.pics ? " and the pictures" : "") : "story and the pictures") + " do not agree, or leave a gap:"); cf.conflicts.forEach(function (x) { out.push("  " + sentence(x.issue || "") + ": " + sentence(x.detail || "") + (x.how_to_settle ? " To settle it: " + relabel(x.how_to_settle) : "")); }); }
    if ((cf.next_steps || []).length) { out.push("", "What to look for next:"); cf.next_steps.forEach(function (x) { out.push("  " + relabel(x.look_for || "") + (x.where ? ", " + relabel(x.where) : "") + (x.search_with ? ". Search with: " + relabel(x.search_with) : "") + (x.could_settle ? ". Could settle: " + relabel(x.could_settle) : "")); }); }
    var notes = (cf.adds || []).concat(cf.cautions || []).map(sentence); if (notes.length) { out.push("", "Notes and cautions:"); notes.forEach(function (x) { out.push("  " + x); }); }
    return out.join("\n").trim();
  }

  /* the request, as the page makes it: documents = the pictures' readings (already read). Resolves to {cf, left}. */
  function run(opts) {
    var SR = root.raStoryRead; if (!SR || !SR.call) return Promise.reject(new Error("The reader did not load. Reload the page and try again."));
    var docs = buildDocs(opts.story, opts.pictures, opts.voices);
    if (docs.length < 2) return Promise.reject(new Error("There is no picture reading or voice to put beside the story."));
    var labels = labelsOf(docs), nv = Object.keys(labels).length, np = docs.length - 1 - nv;
    return SR.call("casefile", { docs: docs, atlas: opts.atlas || "", question: nv ? question(np, nv) : question(np) }).then(function (j) { return { cf: j.result || null, left: j.left, labels: labels, voices: nv, pics: np }; });
  }

  var api = { buildDocs: buildDocs, question: question, tries: tries, relabel: relabel, sentence: sentence, labelsOf: labelsOf, useLabels: function (m) { LABELS = m || null; }, titleOf: titleOf, draw: draw, asText: asText, run: run, MAX_PICS: MAX_PICS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryTogether = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
