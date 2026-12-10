/* READING THE PICTURES IN A STORY. A census sheet, a petition, a certificate: each picture is sent, once the reader presses the button, to
   ai.recordatlas.org (which passes it to Claude and keeps nothing but counts), read as a whole document, and turned into plain sentences about
   the people on it who share a surname with the story. Those sentences are added to the story's own words, where the reader can see and edit
   them, and the Atlas reads the story again. Nothing leaves the browser before the press, and only on recordatlas.org (the Worker answers
   no other address). The bot check (Turnstile) is loaded at the first press. Everything from the server is text; nothing is put in as markup.

   The pure half (docText and the helpers) is exported for the tests. Classic script. */
(function (root) {
  "use strict";
  var BASE = "https://ai.recordatlas.org", SITEKEY = "0x4AAAAAAF2I0BQDrTvBa0pm";
  /* where this script was loaded from, so its sisters (doc-clean.js, ../doc-kinds.json) are found on any base path */
  var SELF = ""; try { SELF = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) || ""; } catch (e) { SELF = ""; }
  var DC = root.raDocClean || null;
  if (!DC && typeof require === "function") { try { DC = require("./doc-clean.js"); } catch (e) { DC = null; } }

  function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
  /* two surnames are the same name written differently when their first five letters differ by at most one ("Slavic", "Slavich") */
  function near(a, b) {
    a = fold(a).slice(0, 5); b = fold(b).slice(0, 5); if (a.length < 4 || b.length < 4) return false;
    var d = 0; for (var i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d++; return d <= 1;
  }
  /* "SLAVICH: JOZEF" and "Slavic, Giovanni" are the surname first; the story reads a given name first */
  function cleanName(n) {
    n = String(n || "").replace(/\s+/g, " ").trim();
    var m = /^([^:,]+)\s*[:,]\s*(.+)$/.exec(n); if (m) n = m[2] + " " + m[1];
    return n.split(" ").map(function (w) { return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w; }).join(" ");
  }
  /* A place as a form wrote it ("R.D. No. 2, Box 73, Worthington, Penna.", "452 W. 40 St., New York City", "New York, N.Y.") as a place name the Atlas can
     find: the street and box lines are dropped, and a US state at the end becomes "United States", which is what tells the place finder which
     Worthington or which New York is meant. Anything else is left as written. */
  var STATES = /^(?:alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|penna|penn|pa|n y|ny|nyc|ill|calif|mass|conn|mich|wash|minn|wis|ind|fla|ga|va|md|nj|n j|oh|tex)$/;
  function cleanPlace(v) {
    var parts = String(v || "").split(",").map(function (x) { return x.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    parts = parts.filter(function (x) { return !/\d/.test(x) && !/\b(?:st|street|ave|avenue|rd|road|box|r\.?\s?d\.?|no)\b\.?$/i.test(x) && !/^(?:r\.?\s?d\.?|box)\b/i.test(x); });
    if (parts.length > 1 && STATES.test(fold(parts[parts.length - 1]))) parts[parts.length - 1] = "United States";
    else if (parts.length === 1 && STATES.test(fold(parts[0])) && /^(?:ny|n y|nyc)$/.test(fold(parts[0]))) parts[0] = "New York, United States";
    parts = parts.map(function (x) { return /^new york city$/i.test(x) ? "New York" : x; });
    return parts.join(", ");
  }
  function yearOf(s) { var m = /(1[5-9]\d\d|20[0-2]\d)/.exec(String(s || "")); return m ? m[1] : ""; }
  function surnameOf(n) { var w = cleanName(n).split(" ").filter(Boolean); return w.length ? w[w.length - 1] : ""; }
  function relevant(p, keys, i) {
    var sn = surnameOf(p.name_as_written);
    if (keys && keys.length) return keys.some(function (k) { return near(sn, k); });
    return i === 0 || /petition|applicant|declarant|head|subject|passenger/i.test(String(p.role || ""));
  }

  /* One picture as read: the sentences about the people on it that the story is about, a label, and who else is on it. */
  function docText(doc, keys) {
    doc = doc || {}; if (DC) doc = DC.resolveDitto(doc);          /* «ditto» under a village is that village, not a place called ditto */
    var persons = doc.persons || [], yr = yearOf(doc.date_on_document), sents = [], names = [], others = [];
    var mine = persons.filter(function (p, i) { return relevant(p, keys, i); });
    persons.forEach(function (p) { if (mine.indexOf(p) < 0 && p.name_as_written) others.push(cleanName(p.name_as_written)); });
    mine.forEach(function (p) {
      var d = p.details || {}, nm = cleanName(p.name_as_written); if (!nm) return; names.push(nm);
      var born = [cleanPlace(d.birthplace) && "in " + cleanPlace(d.birthplace), d.born && "on " + d.born].filter(Boolean).join(" ");
      if (born) sents.push(nm + " was born " + born + ".");
      if (cleanPlace(d.residence)) sents.push(nm + " lived in " + cleanPlace(d.residence) + (yr ? " in " + yr : "") + ".");
    });
    if (mine.length) {
      (doc.fields || []).forEach(function (f) {
        var l = String(f.label || ""), v = String(f.value || "").trim(); if (!v || f.doubt) return;
        if (/emigrat/i.test(l + " " + v) && v.length < 60) sents.push(names[0] + " emigrated from " + cleanPlace(v.replace(/^.*emigrated (?:to the united states of america )?from\s*/i, "")) + ".");
        else if (/last\s+(?:foreign\s+)?residence/i.test(l)) sents.push(names[0] + " lived in " + cleanPlace(v) + ".");
      });
      if (mine.length === 1 && persons.length <= 3) (doc.events || []).forEach(function (e) {
        var w = String(e.what || ""), pl = cleanPlace(e.place), y = yearOf(e.date) || yr; if (!pl) return;
        if (/arriv|entry|entered|landed|admit/i.test(w)) sents.push(names[0] + " arrived in " + pl + (y ? " in " + y : "") + ".");
        else if (/emigrat|depart|left|sail|embark/i.test(w)) sents.push(names[0] + " emigrated from " + pl + (y ? " in " + y : "") + ".");
        else if (/naturali|petition|declar|resid|census|enumerat|regist/i.test(w)) sents.push(names[0] + " lived in " + pl + (y ? " in " + y : "") + ".");
      });
    }
    var seen = {}; sents = sents.filter(function (s) { var k = fold(s); if (seen[k]) return false; seen[k] = 1; return true; });
    var label = String(doc.doc_type || "").trim() + (yr ? ", " + yr : "");
    /* every row, as the page has it, for the card: who, and what the page says of them (the match is the one the story is about) */
    var rows = persons.map(function (p) {
      var d = p.details || {}, nm = cleanName(p.name_as_written); if (!nm) return null;
      var bits = [d.other, cleanPlace(d.residence) && "lives in " + cleanPlace(d.residence), d.occupation].map(function (x) { return String(x || "").trim(); }).filter(Boolean);
      return { name: nm, written: String(p.name_as_written || "").trim(), line: bits.join("; "), mine: mine.indexOf(p) > -1, given: DC ? DC.givenNameSaid(p) : true };
    }).filter(Boolean);
    return { label: label.replace(/^,\s*/, ""), sentences: sents, names: names, others: others.slice(0, 12), found: mine.length > 0,
      what: String(doc.what_it_is || "").trim(), lang: DC ? DC.languageOf(doc) : "", rows: rows, marks: (doc.marks || []).slice(0, 8).map(String), unread: (doc.not_legible || []).slice(0, 6).map(String), dated: !!yr };
  }
  /* the block that goes into the story for one picture */
  function block(n, file, d) {
    var head = "— Picture " + n + " (" + (d.label || file) + ") —";
    return head + "\n" + (d.sentences.length ? d.sentences.join(" ") : "Nobody with a matching surname was found on this picture.");
  }
  var BLOCK_RE = /(?:^|\n\n)— Picture \d+ \([^\n]*\) —\n[^\n]*/g;
  function stripBlocks(t) { return String(t || "").replace(BLOCK_RE, "").replace(/\s+$/, ""); }

  /* A phone that drops the full-size picture (420 KB sent, cut off at once, while a small request gets through) is sent smaller copies, one after the other, until one is
     answered. The full-size copy stays the one that is kept; the reading says it came from a smaller one, because small print is read less well. o = {file, kb, shrink(file, step),
     send(data, quick), say(msg)}; resolves to the reading with `reduced: {edge, kb}`, or rejects with the last error saying how small it went. */
  var STEPS = [{ edge: 1100, q: 0.7 }, { edge: 800, q: 0.6 }];
  function retrySmaller(e, o) {
    var lastKB = o.kb;
    return STEPS.reduce(function (p, st) {
      return p.catch(function (err) {
        if (!err || !err.network) throw err;
        o.say("Your phone dropped the full-size picture. Trying a smaller copy (" + st.edge + " px)…");
        return o.shrink(o.file, st).then(function (s) {
          lastKB = Math.max(1, Math.round(String(s.data).length / 1024));
          return o.send(s.data, true).then(function (j) { j.reduced = { edge: st.edge, kb: lastKB }; return j; });
        });
      });
    }, Promise.reject(e)).catch(function (err) {
      if (!err || !err.network) throw err;
      err.message += " Smaller copies, down to " + lastKB + " KB, were dropped too.";
      if (!o.probe) throw err;
      return o.probe().then(function (p) { err.message += probeNote(p); err.probe = p; throw err; }, function () { throw err; });
    });
  }
  /* What the phone's own checks said, in a line. p = {get, small, big}: each true (an answer came back, of any kind), false (the request was cut off) or null (no answer in 6 s).
     The three tell the causes apart: get false = the address is not reachable; get true and small false = this phone drops a request that carries the reader's headers
     (a blocker or a filter on the POST, not the size); small true and big false = the size; all true = the failure is in the picture's own request. */
  function word(v) { return v === true ? "got through" : v === false ? "was cut off" : "had no answer in 6 s"; }
  function probeNote(p) {
    p = p || {};
    return " Checks from this phone: a plain request to the address " + word(p.get) + "; a tiny request with the same headers " + word(p.small) + "; a 150 KB request " + word(p.big) + ".";
  }

  var api = { cleanPlace: cleanPlace, fold: fold, near: near, cleanName: cleanName, docText: docText, block: block, stripBlocks: stripBlocks, netError: netError, retrySmaller: retrySmaller, probeNote: probeNote, STEPS: STEPS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryRead = api;
  if (typeof document === "undefined") return;

  /* ---- the call to the Worker ---------------------------------------------------------------------------------------------- */
  var token = null, wid = null, tsLoading = null, host = null, aiId = null, tsErr = null;
  function tsMessage(code) {
    var h = location.hostname || "";
    return "The bot check could not connect" + (code && code !== "x" ? " (Cloudflare error " + code + ")" : "") + ". " + (h && !/(^|\.)recordatlas\.org$/.test(h) ? "It only works on recordatlas.org, and this is " + h + ". " : "") + "Reload the page; if it happens again, turn off a VPN, ad blocker or privacy extension for challenges.cloudflare.com and try once more.";
  }
  function loadTurnstile() {
    if (tsLoading) return tsLoading;
    tsLoading = new Promise(function (ok, fail) {
      host = document.createElement("div"); host.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:3000"; document.body.appendChild(host);
      window.__raTsReady2 = function () {
        try { wid = window.turnstile.render(host, { sitekey: SITEKEY, theme: "auto", callback: function (t) { token = t; }, "expired-callback": function () { token = null; }, "error-callback": function (c) { token = null; tsErr = String(c || "x"); } }); ok(); } catch (e) { fail(e); }
      };
      if (window.turnstile) { window.__raTsReady2(); return; }
      var s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__raTsReady2"; s.async = true;
      s.onerror = function () { fail(new Error("The bot check did not load.")); }; document.head.appendChild(s);
    });
    return tsLoading;
  }
  function takeToken() {
    return loadTurnstile().then(function () { return new Promise(function (ok, fail) {
      var n = 0, t = setInterval(function () { if (token) { clearInterval(t); var v = token; token = null; tsErr = null; ok(v); } else if (tsErr) { clearInterval(t); var em = tsErr; tsErr = null; fail(new Error(tsMessage(em))); } else if (++n > 80) { clearInterval(t); fail(new Error("The bot check is taking too long. Reload the page and try again.")); } }, 250);
    }); });
  }
  function identity() {
    if (aiId !== null) return Promise.resolve(aiId);
    var raw = null; try { raw = JSON.parse(localStorage.getItem("ra-sync-v1") || "null"); } catch (e) { /* none */ }
    if (!raw || !raw.phrase || !window.raResearchSync) { aiId = false; return Promise.resolve(aiId); }
    return window.raResearchSync.deriveKeys(raw.phrase).then(function (k) { aiId = { id: k.aiId, token: k.aiToken }; return aiId; }).catch(function () { aiId = false; return aiId; });
  }
  function call(path, body, quick) {
    if (typeof root.__raAiStub === "function") return Promise.resolve(root.__raAiStub(path, body));       /* the tests stand in for the Worker */
    if (!root.__raAiAnyHost && !/(^|\.)recordatlas\.org$/.test(location.hostname)) return Promise.reject(new Error("Claude can only read pictures on recordatlas.org. This is a test copy of the site, so that button cannot work here."));
    return Promise.all([takeToken(), identity()]).then(function (v) {
      var payload = JSON.stringify(body), t0 = 0, tries = 0;
      function send(tok) {
        var h = { "Content-Type": "application/json", "X-Turnstile": tok };
        if (v[1]) { h["X-AI-Id"] = v[1].id; h["Authorization"] = "Bearer " + v[1].token; }
        t0 = Date.now();
        return fetch(BASE + "/v1/" + path, { method: "POST", headers: h, body: payload });
      }
      /* A phone's request that dies at once (Safari: «Load failed» after 0 s, with the bot check passed) is often a connection the phone had gone off: try it once more
         with a new token (the first one went with the request), and only then give up and say whether even a small request to the same address gets through. */
      function attempt(tok) {
        return send(tok).catch(function (e) {
          var ms = Date.now() - t0;
          if (tries++ === 0 && ms < 10000) { nextToken(); return takeToken().then(attempt); }
          if (quick) throw netError(e, payload.length, ms, null);
          return reach().then(function (reached) { throw netError(e, payload.length, ms, reached); });
        });
      }
      return attempt(v[0]);
    }).then(function (r) {
      nextToken();
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j.error || "Something went wrong. Try again in a minute.") + (j.reason ? " (reason: " + j.reason + ")" : "")); return j; });
    }, function (e) { nextToken(); throw e; });      /* a request that never got an answer used its bot-check token all the same: ask for a new one, or the next press waits for ever */
  }
  /* The browser's own words for «the request did not get an answer» are «Load failed» (Safari) or «Failed to fetch» (Chrome): true, and no help. Say what happened and
     what is safe to do, with the size and the time so that a report of it is worth something. */
  function reach() {
    var small = typeof fetch === "function" ? fetch(BASE + "/", { method: "GET", mode: "no-cors", cache: "no-store" }).then(function () { return true; }, function () { return false; }) : Promise.resolve(null);
    return Promise.race([small, new Promise(function (ok) { setTimeout(function () { ok(null); }, 6000); })]);
  }
  function netError(e, bytes, ms, reached) {
    var m = new Error("Your phone or browser could not reach Claude: the request was cut off before an answer came back (" + Math.max(1, Math.round((bytes || 0) / 1024)) + " KB sent, " + Math.round((ms || 0) / 1000) + " s" +
      (typeof navigator !== "undefined" && navigator.onLine === false ? ", and the device says it is offline" : "") + "; tried twice" +
      (reached === true ? "; a small request to the same address did get through, so it is the picture's size that was dropped" : reached === false ? "; a small request to the same address failed too, so this network or a blocker is stopping the address" : "") +
      "). Press the button again. If it keeps happening, try Wi-Fi, or switch off a content blocker for recordatlas.org.");
    m.network = true; m.cause = e; return m;
  }
  /* the three checks: a plain GET, then a tiny POST with the reader's own headers (so the browser's preflight is part of it), then the same with 150 KB. The server answers a bad one
     with a 400, which is an answer: all that is asked is whether the request came back at all. No bot-check token is used, so nothing is spent. */
  function probeOne(opts) {
    var p = typeof fetch === "function" ? fetch(BASE + (opts.path || "/"), opts.init).then(function () { return true; }, function () { return false; }) : Promise.resolve(null);
    return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok(null); }, 6000); })]);
  }
  function probe() {
    var hd = { "Content-Type": "application/json", "X-Turnstile": "probe" }, out = {};
    return probeOne({ init: { method: "GET", mode: "no-cors", cache: "no-store" } }).then(function (v) { out.get = v; })
      .then(function () { return probeOne({ path: "/v1/document", init: { method: "POST", headers: hd, body: "{}" } }); }).then(function (v) { out.small = v; })
      .then(function () { return probeOne({ path: "/v1/document", init: { method: "POST", headers: hd, body: JSON.stringify({ pad: new Array(150 * 1024).join("x") }) } }); }).then(function (v) { out.big = v; return out; });
  }
  function nextToken() { try { if (wid != null && window.turnstile) window.turnstile.reset(wid); } catch (e) { /* next press asks again */ } }

  /* Read the pictures one after another. `items` are {f (the File), shot?}; each gets .r = {label, sentences, names, others, found, doc} and .shot (the
     shrunk picture, to be kept). Stops at the first failure and says how far it got. */
  /* the cleaner and the kinds table: loaded beside this script, once. Without either the reading is still shown, only without the extra notes. */
  var TABLE = null;
  function siteBase() { return SELF ? SELF.replace(/js\/[^\/]*$/, "") : ""; }
  function loadClean() {
    if (DC || typeof document === "undefined" || !SELF) return Promise.resolve();
    return new Promise(function (ok) { var s = document.createElement("script"); s.src = siteBase() + "js/doc-clean.js"; s.onload = function () { DC = root.raDocClean || null; ok(); }; s.onerror = function () { ok(); }; document.head.appendChild(s); });
  }
  function loadKinds() {
    if (TABLE || typeof fetch !== "function" || !SELF) return Promise.resolve(TABLE);
    return fetch(siteBase() + "doc-kinds.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (t) { TABLE = t; return t; });
  }
  function read(items, keys, say) {
    var pics = root.raStoryPics, left = null, failed = null, got = 0;
    var prep = Promise.all([loadClean(), loadKinds()]);
    return items.reduce(function (chain, it, i) {
      return chain.then(function () { return prep; }).then(function () {
        if (failed || it.r) return;
        var tag = items.length > 1 ? "picture " + (i + 1) + " of " + items.length : "the picture";
        say("Shrinking " + tag + "…");
        return (it.shot ? Promise.resolve(it.shot) : pics.shrink(it.f || it.file)).then(function (shot) {
          it.shot = shot; say("Reading " + tag + " field by field… this takes up to half a minute.");
          function send(data, quick) { return call("document", { image: { media_type: "image/jpeg", data: data }, context: { place: "" } }, quick); }
          return send(shot.data).catch(function (e) {
            if (!e || !e.network || !pics.shrink) throw e;
            return retrySmaller(e, { file: it.f || it.file, kb: Math.round(String(shot.data).length / 1024), shrink: function (f, st) { return pics.shrink(f, st); }, send: send, say: say, probe: probe });
          });
        }).then(function (j) {
          if (typeof j.left === "number") left = j.left;
          var d = docText(j.result || {}, keys); d.doc = j.result || {}; d.reduced = j.reduced || null; d.kinds = DC ? DC.kindsFor(d.doc, TABLE) : []; d.eras = DC ? DC.erasFor(d.doc, TABLE) : []; it.r = d; got++;
        }).then(null, function (e) { failed = e; });
      });
    }, Promise.resolve()).then(function () { return { failed: failed, left: left, got: got }; });
  }
  api.read = read; api.call = call;

  /* ---- THE CARD: what this picture is, in plain words, under the story -----------------------------------------------------
     The story gets the sentences about the people it is about. The person also asked a question of the picture (what is it? is it German?), and
     that answer is not a sentence about a person, so it is shown here, beside the story, never inside it (a word like "German" in the story's
     own words would be read as a place). Everything is put in as text. Nothing here is a finding: the reader's words are a draft to check against
     the page, and the era and the archives come from doc-kinds.json, where each says where it is from.
     ctx = { given: "Peter", countries: ["HR"] }: the story's given name for the person it is about, and the countries of its places. */
  function css() {
    if (typeof document === "undefined" || document.getElementById("dc-style")) return;
    var st = document.createElement("style"); st.id = "dc-style";
    st.textContent = ".dc{margin:12px 0 0;padding:12px 14px;border:1px solid var(--rule,#d9d4c7);border-radius:10px;background:var(--panel,#fff);color:var(--ink,inherit);font-size:14px;line-height:1.5;text-align:left}" +
      ".dc h4{margin:0 0 2px;font-size:15px}.dc .dc-sub{margin:0 0 8px;color:var(--ink-2,#555);font-size:13px}.dc p{margin:6px 0}.dc ul{margin:4px 0 6px 18px;padding:0}.dc li{margin:2px 0}" +
      ".dc .dc-k{display:block;margin-top:10px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3,#777)}.dc .dc-mine{font-weight:600}.dc .dc-fine{font-size:12.5px;color:var(--ink-3,#777)}.dc a{color:var(--accent,#1d5f6e)}";
    document.head.appendChild(st);
  }
  function card(r, ctx) {
    if (typeof document === "undefined" || !r) return null;
    css(); ctx = ctx || {};
    function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = String(text); if (cls) e.className = cls; return e; }
    var box = el("section", null, "dc"); box.setAttribute("aria-label", "About this picture");
    box.append(el("h4", "About this picture"));
    box.append(el("p", [r.label || "A document", r.lang ? "written in " + r.lang : "", r.dated ? "" : "no date on it"].filter(Boolean).join(" \u00b7 "), "dc-sub"));
    if (r.what) box.append(el("p", r.what));
    (r.kinds || []).forEach(function (k) {
      box.append(el("span", k.title || "This kind of page", "dc-k")); if (k.what) box.append(el("p", k.what));
      var ul = el("ul"); (k.look || []).forEach(function (x) { ul.append(el("li", x.text)); }); if (ul.children.length) box.append(ul);
    });
    var cc = (ctx.countries || []).map(function (c) { return String(c).toUpperCase(); });
    (r.eras || []).forEach(function (e) {
      box.append(el("span", "When it may be from (a reading of the page, not a date)", "dc-k")); box.append(el("p", e.text));
      var unknown = !cc.length, here = (e.countries || []).some(function (c) { return cc.indexOf(c) > -1; });
      if ((here || unknown) && (e.where || []).length) {
        box.append(el("span", unknown ? "Where to look next, if the village is in " + (e.countryNames || e.countries || []).join(" / ") : "Where to look next", "dc-k")); var ul = el("ul");
        e.where.forEach(function (w) { var li = el("li"), a = el("a", w.name); a.href = w.url; a.target = "_blank"; a.rel = "noopener"; li.append(a, document.createTextNode(": " + w.why)); ul.append(li); });
        box.append(ul);
      }
    });
    if ((r.rows || []).length) {
      box.append(el("span", "Who is on it, as the page writes them", "dc-k")); var ul2 = el("ul");
      r.rows.slice(0, 14).forEach(function (x) { var li = el("li", x.written || x.name + (x.line ? ": " + x.line : ""), x.mine ? "dc-mine" : ""); if (x.written && x.line) li.textContent = x.written + ": " + x.line; ul2.append(li); });
      box.append(ul2);
      var who = ctx.given ? ctx.given : "your relative", gl = r.rows.filter(function (x) { return x.mine && !x.given; });
      var sn = ctx.surname ? fold(ctx.surname) : "", sp = r.rows.filter(function (x) { return x.mine && sn && fold(surnameOf(x.written)) !== sn; })[0];
      if (sp) box.append(el("p", "The page writes the name " + surnameOf(sp.written) + "; your story says " + ctx.surname + ". Clerks spelt Slavic names by ear, and a j is often an i in a German or Italian hand, so it may be the same name. The page does not prove it.", "dc-fine"));
      if (gl.length) box.append(el("p", "The page gives " + (gl.length === 1 ? "this name" : "these names") + " without a first name, so it cannot say that " + gl[0].written + " is " + who + ". It shows that a family of that name was there; the parish registers and the censuses say which person.", "dc-fine"));
    }
    if ((r.marks || []).length || (r.unread || []).length) {
      box.append(el("span", "Left out or marked on the page", "dc-k")); var ul3 = el("ul");
      (r.marks || []).concat(r.unread || []).forEach(function (x) { ul3.append(el("li", x)); }); box.append(ul3);
    }
    box.append(el("p", "Claude read this from the picture, and can be wrong: check it against the page. It is a lead, never a finding.", "dc-fine"));
    return box;
  }
  api.card = card;
  /* a reading kept in a saved story, given back as the page holds it: the kinds and the eras are worked out again from the tables, so nothing about them is stored */
  api.revive = function (saved) {
    return Promise.all([loadClean(), loadKinds()]).then(function () {
      var d = Object.assign({}, saved || {});
      d.kinds = DC && d.doc ? DC.kindsFor(d.doc, TABLE) : []; d.eras = DC && d.doc ? DC.erasFor(d.doc, TABLE) : [];
      return d;
    });
  };
  /* a document already read (the Interpret tab's) described the way a story picture is: ditto resolved, language, kind, era, who is on it */
  api.describe = function (doc, keys) {
    return Promise.all([loadClean(), loadKinds()]).then(function () {
      var d = docText(doc || {}, keys || []); d.doc = doc || {}; d.kinds = DC ? DC.kindsFor(d.doc, TABLE) : []; d.eras = DC ? DC.erasFor(d.doc, TABLE) : []; return d;
    });
  };
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
