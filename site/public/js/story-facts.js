/* STORY FACTS: a family story written as a short list of facts, and the plain one-fact sentences the story reader reads reliably.

   WHY. The reader (story-engine.js) is a set of rules for how people write, and it keeps one lead person's life well but loses most of what is said of
   anyone else: "In 1955 they moved to Botswana" for a grandparent, "Ivan married in 1978" for a parent, a cousin's child three generations down. A story
   told in everyday words ("they", "he", "my father, Ivan,", "while John has three sons") is where it fails. So the story can be put into FACTS first, by the
   reader's own helper (Claude, at the reader's say-so: story-ai.js) and then CHECKED here against the words the reader actually typed, and written back
   out as sentences of one shape, each about one person: «My father's father Joseph moved to Botswana in 1955.» The reader reads those sentences.

   FACTS are {people:[{id, name|null, rel, side|null, of|null}], events:[{who, type, place|null, year|null, with|null}]}. rel is the relation TO THE TELLER
   (self, father, mother, grandfather, grandmother, great-grandfather, great-grandmother, brother, sister, spouse, son, daughter, grandson, granddaughter, uncle,
   aunt, cousin, nephew, niece, other); side is paternal/maternal for a grandparent, uncle or aunt; `of` is the id of the person a cousin, nephew or other is the
   child of. type is from, born, married, moved, lived, arrived, died.

   verify(facts, text) keeps only what the text supports: a name must be a word in the text, a place must be written in the text, a year must be written in the text.
   Whatever is dropped is returned with the reason, so the page can say "I did not use ..." and nothing is invented.  render(facts) writes the sentences.
   Pure functions, no DOM; exported for the tests. */
(function (root) {
  "use strict";
  function fold(s) { return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }
  var HAS = function (hay, needle) { var h = " " + fold(hay) + " ", n = fold(needle); return !!n && h.indexOf(" " + n + " ") > -1; };

  /* WHAT IS KEPT. Returns {people, events, dropped:[{what, why}]}. A person with a name keeps it only if the name is a word of the text; a person with no
     name stays (they are known by their relation). An event keeps its place only if the place is written in the text, its year only if the year is. */
  function verify(facts, text) {
    var out = { people: [], events: [], dropped: [] }, ok = {}, seen = {};
    (facts && facts.people || []).forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return; seen[p.id] = 1;
      var q = { id: String(p.id), name: p.name || null, rel: p.rel || "other", side: p.side || null, of: p.of || null };
      if (q.name && !HAS(text, String(q.name).split(/\s+/)[0])) { out.dropped.push({ what: q.name, why: "the name is not in what you wrote" }); q.name = null; if (q.rel === "other" || q.rel === "cousin" || q.rel === "nephew" || q.rel === "niece") return; }
      ok[q.id] = 1; out.people.push(q);
    });
    (facts && facts.events || []).forEach(function (e) {
      if (!e || !ok[e.who]) return;
      var q = { who: e.who, type: e.type || "lived", place: e.place || null, year: e.year == null ? null : Number(e.year) || null, with: e.with && ok[e.with] ? e.with : null };
      if (q.place && !HAS(text, q.place)) { out.dropped.push({ what: q.place, why: "the place is not in what you wrote" }); q.place = null; }
      if (q.year != null && !new RegExp("(?:^|[^0-9])" + q.year + "(?:[^0-9]|$)").test(String(text))) { out.dropped.push({ what: String(q.year), why: "the year is not in what you wrote" }); q.year = null; }
      if (!q.place && q.year == null) return;
      out.events.push(q);
    });
    return out;
  }

  /* HOW EACH PERSON IS SAID, in words the reader takes as that relation. */
  function phrase(p, byId, bare) {
    var r = p.rel, s = p.side, n = p.name && !bare ? " " + p.name : "";
    var par = s === "maternal" ? "my mother's " : s === "paternal" ? "my father's " : "my ";
    if (r === "self") return "I";
    if (r === "father" || r === "mother" || r === "brother" || r === "sister" || r === "son" || r === "daughter") return "my " + r + n;
    if (r === "spouse") return "my spouse" + n;
    if (r === "grandfather") return "my grandfather" + n;
    if (r === "grandmother") return "my grandmother" + n;
    if (r === "uncle") return (s ? par + "brother" : "my uncle") + n;
    if (r === "aunt") return (s ? par + "sister" : "my aunt") + n;
    if (r === "great-grandfather") return "my great-grandfather" + n;
    if (r === "great-grandmother") return "my great-grandmother" + n;
    if (r === "grandson" || r === "granddaughter") return "my " + r + n;
    var of = p.of && byId[p.of];
    if (of && (r === "cousin" || r === "nephew" || r === "niece" || r === "other")) return phrase(of, byId).replace(/^I$/, "my") + "'s child" + n;
    return "my " + (r === "other" ? "relative" : r) + n;
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* THE SENTENCES. One per fact, about one person; a couple's marriage is said once for each of them so each card has it. */
  function render(facts) {
    var byId = {}, lines = [];
    (facts.people || []).forEach(function (p) { byId[p.id] = p; });
    (facts.people || []).forEach(function (p) {
      if (!p.name || p.rel === "self") return;
      /* an aunt or uncle is introduced as "My aunt Ada is my father's sister." because the reader takes "My father's sister is Ada." as a sister of the writer */
      if ((p.rel === "aunt" || p.rel === "uncle") && p.side) { lines.push("My " + p.rel + " " + p.name + " is my " + (p.side === "maternal" ? "mother" : "father") + "'s " + (p.rel === "aunt" ? "sister" : "brother") + "."); return; }
      lines.push(cap(phrase(p, byId, true)) + " is " + p.name + ".");
    });
    (facts.events || []).forEach(function (e) {
      var p = byId[e.who]; if (!p) return;
      var who = cap(phrase(p, byId)), self = p.rel === "self", pl = e.place ? " in " + e.place : "", yr = e.year != null ? " in " + e.year : "";
      var was = self ? "was" : "was";
      switch (e.type) {
        case "born": lines.push(who + " " + was + " born" + pl + yr + "."); break;
        case "from": lines.push(who + " " + (self ? "come" : "came") + " from " + (e.place || "there") + "."); break;
        case "married": lines.push(who + " married" + pl + yr + "."); break;
        case "died": lines.push(who + " died" + pl + yr + "."); break;
        case "arrived": lines.push(who + " arrived in " + (e.place || "the new country") + yr + "."); break;
        case "moved": lines.push(who + " moved to " + (e.place || "a new home") + yr + "."); break;
        default: lines.push(who + " lived" + pl + yr + ".");
      }
    });
    return lines.join(" ");
  }

  var api = { verify: verify, render: render, phrase: phrase };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.raStoryFacts = api;
})(typeof window !== "undefined" ? window : this);
