/* ONE SHAPE FOR EVERY ROADMAP STEP (roadmap 2.4, 29 Dec 2026).
   The story reader, the Tree Canvas plan, the Roots checklist and the research brief each drew their own idea of «what to do next», and they drifted: one said
   what a record would teach and not whether it could be seen, another listed sources and not what to try when they fail. A step, wherever it comes from, is now
   the same six things, in this order:

     question  what am I looking for                      («Your father's marriage»)
     register  which kind of record holds it             («Marriage record»)
     where     the place, and the years                  («Senj, Croatia», «1858–1884»)
     visible   can I see it, and what does it cost       { state: free|account|index|paid|paper|none|unknown, say, href }
     next      what to open first (up to three)          [{ t, href, say }]
     ifFails   what to try if it is not there            [{ say, href? }]

   An adapter reads a renderer's own step and returns this shape; it adds nothing that the step does not hold (no invented source, no guessed access class):
   a part with nothing behind it is empty («state: "unknown"», an empty list), and `complete` says whether the six parts are all there. A renderer draws the shape;
   it does not need to know where the step came from. Plain functions with no DOM, so the test runs them without a build. */
(function () {
  var KIND_STORY = { d: "Death record", a: "Arrival or immigration record", m: "Marriage record", b: "Birth or baptism record", p: "Marriage record of the parents", l: "Census or residence list", o: "Adoption file" };
  var ACCESS_SAY = { free: "Images free, no account", account: "Images free with an account", index: "An index only, no images", paid: "Behind a paywall", paper: "On paper, in the building", none: "No register is listed for it yet", unknown: "How to open it has not been checked" };

  function clip(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "\u2026" : s; }
  function link(x) { return x && /^(https?:\/\/|\/)/.test(String(x)) ? String(x) : ""; }
  function range(a, b) { return a != null && b != null && a !== b ? a + "\u2013" + b : a != null ? String(a) : ""; }

  /* the access class a story source states in its own `meta` («Free», «Free with an account»); never read from anything else */
  function stateOfMeta(meta) {
    var m = String(meta || "");
    if (/account/i.test(m)) return "account";
    if (/^free/i.test(m)) return "free";
    if (/index/i.test(m)) return "index";
    if (/paid|fee|subscription/i.test(m)) return "paid";
    return "unknown";
  }

  /* A STEP OF THE STORY ROADMAP (story-todo.js roadmapOf rows) */
  function fromStory(row) {
    row = row || {};
    var src = (row.sources || []).filter(function (s) { return s && link(s.href); }), first = src[0] || null;
    var next = src.slice(0, 3).map(function (s) { return { t: clip(s.t, 90), href: link(s.href), say: clip(s.say, 160) }; });
    var fails = (row.more || []).filter(function (m) { return m && link(m.href); }).slice(0, 3).map(function (m) { return { say: clip(m.t + (m.say ? ": " + m.say : ""), 160), href: link(m.href) }; });
    if (row.note && !row.told) fails.unshift({ say: clip(row.note, 200) });
    var st = first ? stateOfMeta(first.meta) : "unknown";
    return finish({
      from: "story", question: clip(row.what, 120), register: KIND_STORY[row.kind] || "",
      where: clip(row.place, 80), years: row.yearText || (row.year != null ? (row.approx ? "about " : "") + row.year : ""),
      visible: { state: st, say: first && first.meta ? clip(first.meta, 80) : ACCESS_SAY[st], href: first ? link(first.href) : "" },
      next: next, ifFails: fails,
    });
  }

  /* A PIECE OF WORK OF THE GEDCOM PLAN (roots/js/plan.js campaigns) */
  var PLAN_STATE = { free: "free", account: "account", index: "index", paid: "paid", onsite: "paper", none: "none" };
  function fromPlan(c) {
    c = c || {}; var place = c.place || {}, srcs = (c.sources || []).filter(function (s) { return s && (s.url || s.title); });
    var unit = (c.unit && (c.count === 1 ? c.unit[0] : c.unit[1])) || "people";
    var st = PLAN_STATE[c.access] || (srcs.length ? "unknown" : "none");
    /* the other spellings the plan holds for each surname (its catalogue forms, then the forms worth trying), never the name itself */
    var tries = []; (c.surnames || []).forEach(function (s) { (s.forms || []).concat(s.tries || []).forEach(function (t) { if (t && t !== s.sur && tries.indexOf(t) < 0) tries.push(t); }); });
    var fails = [];
    if (tries.length) fails.push({ say: "Try other spellings: " + tries.slice(0, 6).join(", ") + "." });
    if (!srcs.length) fails.push({ say: "No register is listed for this place and these years. That is a gap in the Atlas, not a finding: start with the country's own sources." });
    return finish({
      from: "plan", question: c.label ? "Find " + (c.count || 0) + " " + unit + " in the " + String(c.label).toLowerCase() + " of " + (place.name || "this place") : "",
      register: c.label || "", where: place.name ? place.name + (place.today && place.today !== place.name ? " (now " + place.today + ")" : "") : "", years: range(c.from, c.to),
      visible: { state: st, say: ACCESS_SAY[st], href: srcs[0] ? link(srcs[0].url) : "" },
      next: srcs.slice(0, 3).map(function (s) { return { t: clip(s.title, 90), href: link(s.url), say: clip(s.provider || "", 80) }; }), ifFails: fails,
    });
  }

  /* `complete`: all six parts hold something a reader can use. An incomplete step is still drawn (a part that is empty says so); it is never padded. */
  function finish(s) {
    s.complete = !!(s.question && s.register && s.where && s.visible && s.visible.state !== "unknown" && s.next.length && s.ifFails.length);
    return s;
  }

  /* the six parts as plain text, for a test, a copy button or a printed sheet */
  function say(s) {
    var t = [s.question + (s.years ? " (" + s.years + ")" : ""), s.register + ", " + s.where, "Can you see it? " + s.visible.say];
    if (s.next.length) t.push("Open first: " + s.next.map(function (x) { return x.t; }).join("; "));
    if (s.ifFails.length) t.push("If it is not there: " + s.ifFails.map(function (x) { return x.say; }).join(" "));
    return t.join(". ");
  }

  var api = { fromStory: fromStory, fromPlan: fromPlan, say: say, PARTS: ["question", "register", "where", "visible", "next", "ifFails"], ACCESS_SAY: ACCESS_SAY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else if (typeof window !== "undefined") window.RaShape = api;
})();
