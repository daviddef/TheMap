/* WHAT A SAVED STORY KEEPS BESIDE THE WORDS (David, 7 Dec 2026: «the original text, the AI tidy'd text and the image reading, can it all be saved, read, shared?»).
   Three things used to be lost when the page was closed: the words as they were before «Tidy with AI», what Claude read from a picture (only a label of it was kept),
   and the story and pictures read together. Each is now a KEPT piece of the saved story (stories.js): `rec` marks it as a record of how the story was made, which the Atlas does
   not read again as the family's own words, `text` is the plain reading for the log and for a pack sent to someone, and `data` is the same thing as the page can draw it again
   (JSON text), so opening the story shows the cards without a new try.

   Nothing here sends anything. Every reading is Claude's draft; the label says so wherever it is shown. A classic script: window.raStoryKeep, and module.exports for the tests. */
(function (root) {
  "use strict";
  var DATA_MAX = 24000, TEXT_MAX = 5800;

  function clip(s, n) { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function one(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function when(d) { d = d || new Date(); return d.getDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()] + " " + d.getFullYear(); }

  var LABEL = {
    original: function (d) { return "Your words as you first wrote them, before Tidy with AI (" + when(d) + ")"; },
    together: function (d) { return "Story and pictures read together, a draft by Claude (" + when(d) + ")"; },
    picture: function (r, name) { return (r && r.label ? r.label + " (" + String(name || "picture").replace(/\.[a-z0-9]+$/i, "") + ")" : String(name || "Photo").replace(/\.[a-z0-9]+$/i, "")).slice(0, 80); }
  };
  function isOriginal(p) { return !!p && p.rec === true && p.kind === "note" && /^Your words as you first wrote them/.test(p.label || ""); }
  function isTogether(p) { return !!p && p.rec === true && p.kind === "note" && /^Story and pictures read together/.test(p.label || ""); }

  /* ---- a picture's reading ----------------------------------------------------------------------------------------------------------------------------- */
  /* the reading as the page holds it (x.r), without what is worked out again on opening (the kinds and the eras come from the tables), as JSON text; "" if it will not fit */
  function readingData(r) {
    if (!r || typeof r !== "object") return "";
    var o = Object.assign({}, r); delete o.kinds; delete o.eras;
    var s = JSON.stringify(o);
    if (s.length > DATA_MAX && o.doc) { delete o.doc; s = JSON.stringify(o); }
    return s.length > DATA_MAX ? "" : s;
  }
  function parseReading(s) {
    var o; try { o = JSON.parse(s); } catch (e) { return null; }
    return o && typeof o === "object" && !Array.isArray(o) && (o.doc || o.label || o.sentences) ? o : null;
  }
  /* what the page says it is, as plain lines: for the log in My research and for a pack */
  function readingText(r) {
    if (!r) return "";
    var d = r.doc, out = ["Read by Claude from a picture. A draft to check against the picture, never a finding."];
    if (!d) {
      if (r.label) out.push(one(r.label));
      (r.sentences || []).forEach(function (x) { out.push(one(x)); });
      return clip(out.join("\n"), TEXT_MAX);
    }
    out.push(one(d.doc_type || r.label || "A document") + (d.date_on_document ? ", " + one(d.date_on_document) : "") + (r.lang ? ", written in " + one(r.lang) : ""));
    if ((d.persons || []).length) {
      out.push("", "Named:");
      d.persons.forEach(function (p) {
        var x = p.details || {}, bits = [x.residence && "lives in " + one(x.residence), x.birthplace && "born in " + one(x.birthplace), x.born && "born " + one(x.born), x.age && "age " + one(x.age), x.occupation && one(x.occupation), x.other && one(x.other)].filter(Boolean);
        out.push("  " + one(p.name_as_written) + (bits.length ? " (" + bits.join("; ") + ")" : ""));
      });
    }
    if ((d.fields || []).length) { out.push("", "Fields:"); d.fields.forEach(function (f) { if (f && one(f.value)) out.push("  " + one(f.label) + ": " + one(f.value) + (f.doubt ? " [doubtful]" : "")); }); }
    if ((d.events || []).length) { out.push("", "Events:"); d.events.forEach(function (e) { out.push("  " + one(e.what) + (e.date ? ", " + one(e.date) : "") + (e.place ? ", " + one(e.place) : "")); }); }
    if ((d.not_legible || []).length) { out.push("", "Not legible:"); d.not_legible.forEach(function (x) { out.push("  " + one(typeof x === "string" ? x : JSON.stringify(x))); }); }
    return clip(out.join("\n"), TEXT_MAX);
  }

  /* ---- the story and the pictures, read together -------------------------------------------------------------------------------------------------- */
  function togetherData(cf, pics) {
    if (!cf || typeof cf !== "object") return "";
    var s = JSON.stringify({ v: 1, kind: "together", pics: pics || 0, cf: cf });
    return s.length > DATA_MAX ? "" : s;
  }
  function parseTogether(s) {
    var o; try { o = JSON.parse(s); } catch (e) { return null; }
    return o && o.kind === "together" && o.cf && typeof o.cf === "object" ? { cf: o.cf, pics: Number(o.pics) || 0 } : null;
  }

  /* what is already kept in a saved story, found again by what each piece is */
  function find(story) {
    var out = { original: null, together: null, pictures: [] };
    ((story && story.pieces) || []).forEach(function (p) {
      if (isOriginal(p)) out.original = p; else if (isTogether(p)) out.together = p;
      else if (p.kind === "document" || p.kind === "photo") out.pictures.push(p);
    });
    return out;
  }

  /* ---- a story sent to someone, as one file ------------------------------------------------------------------------------------------------------------ */
  /* The Backup page's pack lists volumes and pages, not stories, so a story has its own file: its words, every kept piece with the readings, and the pictures (shrunk
     as they are kept). Nothing here sends anything: the sender chooses to send the file. The family line and the research ticks stay behind: they are the sender's. */
  var FILE_KIND = "record-atlas-story", MAX_PICS = 4, MAX_PIC_CHARS = 2500000, MAX_PIECES = 60;
  function packStory(story, pictures) {
    var pieces = ((story && story.pieces) || []).slice(0, MAX_PIECES).map(function (p) {
      var o = { id: p.id, kind: p.kind, label: p.label || "", text: p.text || "", added: p.added || "" };
      if (p.rec) o.rec = true; if (p.data) o.data = p.data; if (p.kind === "voice") { o.about = p.about || ""; o.by = p.by || ""; } return o;
    });
    var out = { kind: FILE_KIND, v: 1, exported: new Date().toISOString().slice(0, 10),
      note: "A family story from Record Atlas. Open recordatlas.org/read/ and drop this file on the story box. Readings marked as Claude's are drafts to check, never findings.",
      story: { name: String((story && story.name) || "A story").slice(0, 80), pieces: pieces }, pictures: [] };
    if (story && story.born != null) out.story.born = story.born;
    (pictures || []).slice(0, MAX_PICS).forEach(function (x) { if (x && x.pid && x.data) out.pictures.push({ pid: x.pid, type: x.type || "image/jpeg", data: x.data }); });
    return out;
  }
  /* a file someone sent, checked and cut to size; null when it is not one of ours */
  function unpackStory(o) {
    if (!o || typeof o !== "object" || o.kind !== FILE_KIND || !o.story || !Array.isArray(o.story.pieces)) return null;
    var pieces = [], ids = {};
    o.story.pieces.slice(0, MAX_PIECES).forEach(function (p) {
      if (!p || typeof p !== "object" || !p.id) return;
      var id = String(p.id).slice(0, 40); if (ids[id]) return; ids[id] = 1;
      var k = ["story", "document", "photo", "note", "voice"].indexOf(p.kind) > -1 ? p.kind : "note", q = { id: id, kind: k, label: clip(p.label, 80), text: clip(p.text, 6000), added: clip(p.added, 30) };
      if (p.rec === true) q.rec = true; if (typeof p.data === "string" && p.data) q.data = clip(p.data, DATA_MAX); if (k === "voice") { q.about = clip(p.about, 80); q.by = clip(p.by, 80); }
      pieces.push(q);
    });
    var pics = [];
    (Array.isArray(o.pictures) ? o.pictures : []).slice(0, MAX_PICS).forEach(function (x) {
      if (x && ids[String(x.pid)] && /^image\/(jpeg|png|webp)$/.test(x.type) && typeof x.data === "string" && /^[A-Za-z0-9+\/=]+$/.test(x.data) && x.data.length <= MAX_PIC_CHARS) pics.push({ pid: String(x.pid), type: x.type, data: x.data });
    });
    if (!pieces.length) return null;
    var b = Math.round(Number(o.story.born));
    return { name: clip(o.story.name, 80) || "A story", born: b >= 1500 && b <= 2100 ? b : null, pieces: pieces, pictures: pics };
  }
  function fileName(name) { return "record-atlas-story-" + (String(name || "story").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "story") + ".json"; }

  var api = { packStory: packStory, unpackStory: unpackStory, fileName: fileName, FILE_KIND: FILE_KIND, LABEL: LABEL, when: when, isOriginal: isOriginal, isTogether: isTogether, readingData: readingData, parseReading: parseReading, readingText: readingText, togetherData: togetherData, parseTogether: parseTogether, find: find, DATA_MAX: DATA_MAX, TEXT_MAX: TEXT_MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryKeep = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
