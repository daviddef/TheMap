/* THE ONE-PAGER: a family story, its people and what is still to find, made into one honest page a person can read, keep and send (David, 10 Dec 2026: a «curated 1 pager»,
   two sides: view it as a web page, or save it as a PDF; the same pattern as the one-pager family sites).

   The page is a COMPLETE standalone HTML document built as one string, with no script in it: its own style, system-font fallbacks (the Google Fonts link is a nicety, the page reads
   fine without it), a dark-mode token set, and print rules so it prints to one or at most two pages. EVERY word that comes from the input is escaped; nothing is ever built as markup
   from it, and a link is only ever an http(s) address. It says only what the input says: an empty section is left out, never filled in, and every line says what it rests on
   (what a document or picture shows; what the family told; what is still not checked).

   No PDF library: «Save as PDF» is the browser's own print window, the same way the handover on /read/ does it (handover.js). Nothing is sent anywhere to make the page.

   Input (everything optional):
     { title, subtitle, made, told,
       people:         [{ name, role, years, place, voices: [{ by, text }] }],
       places:         [string],
       confirmed:      [{ text, source }],                 // read from a document or a picture
       told_unchecked: [{ text, by }],                     // family memory, not yet checked against a record
       conflicts:      [{ issue, detail, how_to_settle }],
       missing:        [string],
       next:           [{ look_for, where, search_with, could_settle, link }],
       storyline:      { headline, groups: [{ people, verdict, because: [string] }] },
       note }

   A classic script: window.raStoryOnePager, and module.exports for the tests. */
(function (root) {
  "use strict";

  var TOLD_MAX = 1500, URL_MAX = 300;

  function str(x) { return x == null ? "" : String(x).replace(/\s+/g, " ").trim(); }
  function esc(x) {
    return String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function clip(s, n) { s = String(s == null ? "" : s).replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  /* a link is an http(s) address, or a path inside recordatlas.org; anything else (javascript:, data:, a bare word) is not a link */
  function safeUrl(u) {
    u = String(u == null ? "" : u).trim();
    if (!u || u.length > URL_MAX || /[\s"'<>`\\]/.test(u)) return "";
    if (/^https?:\/\/[^\s/]+/i.test(u)) return u;
    if (/^\/(?!\/)[^\s]*$/.test(u)) return "https://recordatlas.org" + u;
    return "";
  }
  function slug(title) {
    var s = str(title).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
    return s || "family-story";
  }

  /* The style. Tokens on :root, redefined for dark; the print block sets the page and keeps each block whole. */
  var CSS = [
    ":root{--ground:#EDEBE5;--panel:#F7F6F2;--ink:#16222A;--ink-2:#4C5D66;--ink-3:#6C7A81;--rule:#D3D0C7;--accent:#8E2456;--accent-wash:#F3E3EB;--ochre:#9A6B18;--terra:#A8442B;",
    "--serif:\"EB Garamond\",Georgia,\"Times New Roman\",serif;--sans:\"Libre Franklin\",-apple-system,\"Helvetica Neue\",Arial,sans-serif;--mono:\"IBM Plex Mono\",ui-monospace,Menlo,Consolas,monospace}",
    "@media (prefers-color-scheme:dark){:root{--ground:#101820;--panel:#17212A;--ink:#E8E6DF;--ink-2:#A6B4BC;--ink-3:#8696A0;--rule:#2A3841;--accent:#E886B0;--accent-wash:#331A26;--ochre:#D2A24A;--terra:#D97A5F}}",
    "*{box-sizing:border-box}",
    "body{margin:0;background:var(--ground);color:var(--ink);font-family:var(--serif);font-size:18px;line-height:1.55;-webkit-font-smoothing:antialiased}",
    "h1,h2,h3{text-wrap:balance;margin:0;font-weight:500;letter-spacing:-.01em}p{margin:0}",
    "a{color:var(--accent);text-underline-offset:3px}",
    ".wrap{max-width:860px;margin:0 auto;padding:28px 20px 40px}",
    ".lab{font-family:var(--sans);font-size:10.5px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}",
    "header{border-bottom:2px solid var(--accent);padding-bottom:14px;margin-bottom:6px}",
    "h1{font-size:34px;line-height:1.15;margin-top:6px}",
    ".sub{font-family:var(--sans);font-size:15px;color:var(--ink-2);margin-top:6px}",
    ".blk{padding:16px 0 4px;border-top:1px solid var(--rule);margin-top:14px}",
    "header+.blk{border-top:0;margin-top:0}",
    "h2{font-size:22px;margin:4px 0 8px}",
    ".told{white-space:pre-line;color:var(--ink);background:var(--panel);border-left:3px solid var(--accent);padding:10px 14px;border-radius:0 6px 6px 0}",
    ".dek{font-family:var(--sans);font-size:13.5px;color:var(--ink-2)}",
    ".people{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin:8px 0}",
    ".person{background:var(--panel);border:1px solid var(--rule);border-radius:6px;padding:9px 12px}",
    ".person h3{font-size:19px}.meta{font-family:var(--sans);font-size:12.5px;color:var(--ink-2)}",
    ".voice{margin:6px 0 0;font-size:16px;border-top:1px dashed var(--rule);padding-top:5px}.voice b{font-family:var(--sans);font-size:11.5px;letter-spacing:.04em;color:var(--accent);font-weight:600}",
    "ul{margin:6px 0 8px;padding-left:20px}li{margin:3px 0}",
    ".tag{font-family:var(--sans);font-size:11.5px;color:var(--ink-3)}.tag::before{content:\" · \"}",
    ".ok li::marker{color:var(--ochre)}.ask li::marker{color:var(--accent)}",
    ".card{background:var(--panel);border:1px solid var(--rule);border-radius:6px;padding:9px 12px;margin:8px 0}",
    ".card h3{font-size:18px}.card p{font-size:16px}.k{font-family:var(--mono);font-size:12.5px;color:var(--ink-2)}",
    ".verdict{display:inline-block;font-family:var(--sans);font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--terra);margin-right:6px}",
    ".note{font-family:var(--sans);font-size:13.5px;color:var(--ink-2);background:var(--accent-wash);border-radius:6px;padding:8px 12px;margin:10px 0}",
    "footer{margin-top:22px;border-top:2px solid var(--rule);padding-top:10px;font-family:var(--sans);font-size:12px;line-height:1.5;color:var(--ink-3)}",
    "@page{size:A4;margin:14mm 14mm 16mm}",
    "@media print{body{background:#fff;color:#111;font-size:11pt;line-height:1.4}.wrap{max-width:none;padding:0}",
    ":root{--ground:#fff;--panel:#fff;--ink:#111;--ink-2:#333;--ink-3:#555;--rule:#bbb;--accent:#7a1c48;--accent-wash:#f3e6ed;--ochre:#7a5410;--terra:#8a3520}",
    "h1{font-size:24pt}h2{font-size:14pt;break-after:avoid;page-break-after:avoid}",
    ".blk,.person,.card,.voice,li{break-inside:avoid;page-break-inside:avoid}.blk{padding-top:8px;margin-top:8px}",
    ".told,.person,.card{background:#fff}a{color:#111;text-decoration:none}.people{grid-template-columns:repeat(2,1fr)}footer{break-inside:avoid;page-break-inside:avoid}}"
  ].join("\n");

  function list(items, cls) {
    if (!items.length) return "";
    return "<ul" + (cls ? " class=\"" + cls + "\"" : "") + ">" + items.join("") + "</ul>";
  }
  function section(id, title, lede, body) {
    if (!body) return "";
    return "<section class=\"blk\" id=\"" + id + "\"><h2>" + esc(title) + "</h2>" + (lede ? "<p class=\"dek\">" + esc(lede) + "</p>" : "") + body + "</section>";
  }
  function tag(t) { t = str(t); return t ? "<span class=\"tag\">" + esc(t) + "</span>" : ""; }

  function personHtml(p) {
    var name = str(p && p.name) || str(p && p.role); if (!name) return "";
    var meta = [p.role && str(p.role) !== name ? str(p.role) : "", str(p.years), str(p.place)].filter(Boolean).join(" · ");
    var voices = arr(p.voices).filter(function (v) { return v && str(v.text); }).map(function (v) {
      return "<p class=\"voice\"><b>" + esc(str(v.by) ? "Told by " + str(v.by) : "Told") + "</b> " + esc(clip(v.text, 600)) + "</p>";
    }).join("");
    return "<div class=\"person\"><h3>" + esc(name) + "</h3>" + (meta ? "<p class=\"meta\">" + esc(meta) + "</p>" : "") + voices + "</div>";
  }

  /* build(input) -> { title, html } */
  function build(input) {
    var d = input && typeof input === "object" ? input : {};
    var title = str(d.title) || "A family story";
    var out = [];

    out.push("<header><div class=\"lab\">A family story, one page</div><h1>" + esc(title) + "</h1>" + (str(d.subtitle) ? "<p class=\"sub\">" + esc(d.subtitle) + "</p>" : "") + "</header>");

    var told = clip(d.told, TOLD_MAX);
    if (told) out.push(section("told", "What you told us", "In your words. This is family memory, not a record.", "<p class=\"told\">" + esc(told) + "</p>"));

    var sl = d.storyline && typeof d.storyline === "object" ? d.storyline : null;
    var groups = sl ? arr(sl.groups).filter(function (g) { return g && (str(g.people) || str(g.verdict) || arr(g.because).length); }) : [];
    if (sl && (str(sl.headline) || groups.length)) {
      out.push(section("storyline", "How it reads together", "A draft to check, never a finding. Each line says what it rests on.",
        (str(sl.headline) ? "<p>" + esc(sl.headline) + "</p>" : "") +
        groups.map(function (g) {
          return "<div class=\"card\">" + (str(g.people) ? "<h3>" + esc(g.people) + "</h3>" : "") + "<p>" + (str(g.verdict) ? "<span class=\"verdict\">" + esc(g.verdict) + "</span>" : "") + "</p>" +
            list(arr(g.because).filter(function (b) { return str(b); }).map(function (b) { return "<li>" + esc(b) + "</li>"; })) + "</div>";
        }).join("")));
    }

    var people = arr(d.people).map(personHtml).filter(Boolean);
    var places = arr(d.places).map(str).filter(Boolean);
    if (people.length || places.length) {
      out.push(section("family", "The family, as told", "Named in the story. Each voice is labelled with who said it.",
        (people.length ? "<div class=\"people\">" + people.join("") + "</div>" : "") +
        (places.length ? "<p class=\"dek\"><b>Places named:</b> " + esc(places.join(", ")) + "</p>" : "")));
    }

    var confirmed = arr(d.confirmed).filter(function (c) { return c && str(c.text); });
    out.push(section("confirmed", "Confirmed", "Read from a document or picture the family holds. Check the picture itself: a reading can be wrong.",
      list(confirmed.map(function (c) { return "<li>" + esc(str(c.text)) + tag(c.source ? "from " + str(c.source) : "") + "</li>"; }), "ok")));

    var tu = arr(d.told_unchecked).filter(function (c) { return c && str(c.text); });
    out.push(section("told-unchecked", "Told, not yet checked", "Family memory. Not a record, and not yet found in one.",
      list(tu.map(function (c) { return "<li>" + esc(str(c.text)) + tag(c.by ? "told by " + str(c.by) : "told") + "</li>"; }), "ask")));

    var conflicts = arr(d.conflicts).filter(function (c) { return c && (str(c.issue) || str(c.detail)); });
    out.push(section("differ", "Where voices differ", "Both are kept. Neither is the answer until a record says so.",
      conflicts.map(function (c) {
        return "<div class=\"card\">" + (str(c.issue) ? "<h3>" + esc(c.issue) + "</h3>" : "") + (str(c.detail) ? "<p>" + esc(c.detail) + "</p>" : "") +
          (str(c.how_to_settle) ? "<p class=\"dek\">To settle it: " + esc(c.how_to_settle) + "</p>" : "") + "</div>";
      }).join("")));

    var missing = arr(d.missing).map(str).filter(Boolean);
    out.push(section("missing", "Still missing", "What the story does not say yet.", list(missing.map(function (m) { return "<li>" + esc(m) + "</li>"; }), "ask")));

    var next = arr(d.next).filter(function (n) { return n && (str(n.look_for) || str(n.where)); });
    out.push(section("next", "Where to look next", "",
      next.map(function (n) {
        var u = safeUrl(n.link), bits = [];
        if (str(n.where)) bits.push("<p><span class=\"lab\">Where</span> " + esc(n.where) + "</p>");
        if (str(n.search_with)) bits.push("<p><span class=\"lab\">Search with</span> <span class=\"k\">" + esc(n.search_with) + "</span></p>");
        if (str(n.could_settle)) bits.push("<p class=\"dek\">Could settle: " + esc(n.could_settle) + "</p>");
        if (u) bits.push("<p><a href=\"" + esc(u) + "\" rel=\"noopener\">" + esc(u.replace(/^https?:\/\//, "").replace(/\/$/, "")) + "</a></p>");
        return "<div class=\"card\"><h3>" + esc(str(n.look_for) || str(n.where)) + "</h3>" + bits.join("") + "</div>";
      }).join("")));

    if (str(d.note)) out.push("<p class=\"note\">" + esc(d.note) + "</p>");

    out.push("<footer>Made at recordatlas.org from the family's own words" + (str(d.made) ? ", " + esc(d.made) : "") + ". Lines marked «told» are family memory and are NOT records; a line is marked confirmed only where a document or picture shows it. " +
      "Nothing was sent anywhere to make this page. <span class=\"lab\">Made with Record Atlas</span> https://recordatlas.org/</footer>");

    var html = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n" +
      "<title>" + esc(title) + "</title>\n<meta name=\"robots\" content=\"noindex\">\n" +
      "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Libre+Franklin:wght@400;600&family=IBM+Plex+Mono:wght@400&display=swap\">\n" +
      "<style>\n" + CSS + "\n</style>\n</head>\n<body><div class=\"wrap\">\n" + out.filter(Boolean).join("\n") + "\n</div></body>\n</html>\n";
    return { title: title, html: html };
  }

  /* ---- the browser half: nothing here sends anything ------------------------------------------------------------------------------ */
  function blobUrl(html) { return URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" })); }

  /* opens the page in a new tab; false if the browser would not (a pop-up blocker), so the caller can say to use the download instead */
  function view(input) {
    try {
      var b = build(input), url = blobUrl(b.html), w = root.open(url, "_blank");
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* gone */ } }, 120000);
      return !!w;
    } catch (e) { return false; }
  }
  function downloadHtml(input) {
    try {
      var b = build(input), a = root.document.createElement("a");
      a.href = blobUrl(b.html); a.download = slug(b.title) + ".html";
      root.document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) { /* gone */ } }, 4000);
      return a.download;
    } catch (e) { return ""; }
  }
  /* the browser's own print window in a hidden frame, same as the handover: the reader chooses «Save as PDF» */
  function printPdf(input) {
    try {
      var b = build(input), f = root.document.createElement("iframe");
      f.setAttribute("aria-hidden", "true"); f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      root.document.body.appendChild(f);
      var d = f.contentDocument; d.open(); d.write(b.html); d.close();
      setTimeout(function () {
        try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { /* the browser would not open it: the caller offers the download */ }
        setTimeout(function () { f.remove(); }, 60000);
      }, 400);
      return true;
    } catch (e) { return false; }
  }

  var api = { build: build, slug: slug, esc: esc, safeUrl: safeUrl, view: view, downloadHtml: downloadHtml, printPdf: printPdf, TOLD_MAX: TOLD_MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryOnePager = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this);
