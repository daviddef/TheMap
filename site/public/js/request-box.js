/* "SOMETHING YOU'D LIKE TO SEE, OR A PROBLEM? TELL ME AND I'LL GET IT DONE": a small box, once in a while, for someone who has really used the site.

   WHEN. Never on a first visit and never in the middle of a task. It needs all of these: three different days of visits on this device (counted
   here, in localStorage "ra-request", dates only); a visitor who has touched the page (scrolled, tapped or typed) and stayed 25 seconds; nobody typing
   in a field; the tab on screen; a page that is not a full-screen tool (the map, the Tree Canvas, Orbit, the old tree views and the history theatre
   have their own bars along the bottom); and the feedback service answering (it asks /v1/health first, so a box that goes nowhere never shows).
   "No thanks" or a sent request hides it for 60 days, Escape for a week.

   WHAT IT SENDS. Only when "Send" is pressed: what was typed (600 characters at most) and the path of the page ("/read/", never a query or a #fragment,
   so a story typed into a link never goes). One POST to feedback.recordatlas.org (workers/feedback), which keeps it anonymously: no address, browser,
   cookie or account, and it refuses an email address, a link or a long run of digits. There is no reply address on purpose. What the Worker keeps is
   listed on /privacy/. Requests are PUBLIC, by David's choice (18 Dec 2026): anyone can read them, still anonymously, at /requests/ (js/requests-list.js),
   and the box says so before anyone sends.

   The look is /js/request-box.css, fetched only when the box first shows. The decisions are pure and exported as window.RARequest so a test can run them. */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : null;
  if (!W || W.RARequest) return;

  var KEY = "ra-request", DAY = 86400000, NEED_DAYS = 3, HIDE_DAYS = 60, ESC_DAYS = 7, WAIT = 25000;
  var API = "https://feedback.recordatlas.org/v1/";
  /* full-screen tools: their own bars sit where this box would */
  var SKIP = ["/", "/tree-canvas/", "/orbit/", "/roots/", "/history/"];

  function normalise(raw) {
    var o = null; try { o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    var d = o && Array.isArray(o.d) ? o.d.filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }) : [];
    return { d: d.slice(-8), until: o && Number(o.until) > 0 ? Number(o.until) : 0, sent: o && Number(o.sent) > 0 ? Number(o.sent) : 0 };
  }
  function visit(state, today) {
    var d = state.d.slice(); if (d.indexOf(today) < 0) d.push(today);
    return { d: d.slice(-8), until: state.until, sent: state.sent };
  }
  function skipped(path) {
    var p = String(path || "/"); if (p.charAt(p.length - 1) !== "/") p += "/";
    return SKIP.some(function (s) { return s === "/" ? p === "/" : p.indexOf(s) === 0; });
  }
  /* the one decision, in the order a reader would give the reasons */
  function eligible(state, ctx) {
    if (ctx.framed) return "frame";
    if (skipped(ctx.path)) return "tool";
    if (ctx.saveData) return "save-data";
    if (state.until > ctx.now) return "later";
    if (state.d.length < NEED_DAYS) return "new";
    return "yes";
  }
  function later(now, days) { return now + days * DAY; }
  W.RARequest = { normalise: normalise, visit: visit, eligible: eligible, skipped: skipped, later: later, NEED_DAYS: NEED_DAYS, HIDE_DAYS: HIDE_DAYS, API: API, SKIP: SKIP };

  var D = W.document;
  if (!D || !W.fetch) return;
  try { if (W.top !== W.self) return; } catch (e) { return; }
  if (!/^https?:$/.test(W.location.protocol)) return;

  function load() { try { return normalise(W.localStorage.getItem(KEY)); } catch (e) { return normalise(null); } }
  function save(s) { try { W.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* no memory, no box: it simply asks again next time */ } }

  var state = visit(load(), new Date().toISOString().slice(0, 10));
  save(state);
  var ctx = function () {
    var c = W.navigator && W.navigator.connection;
    return { now: Date.now(), path: W.location.pathname, framed: false, saveData: !!(c && c.saveData) };
  };
  if (eligible(state, ctx()) !== "yes") return;

  var touched = false, tries = 0, box = null, busy = false;
  ["pointerdown", "touchstart", "keydown", "scroll"].forEach(function (ev) { D.addEventListener(ev, function () { touched = true; }, { passive: true, capture: true, once: true }); });

  function typing() { var a = D.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); }
  function healthy(cb) {
    var ac = W.AbortController ? new W.AbortController() : null, t = ac ? W.setTimeout(function () { ac.abort(); }, 4000) : 0;
    W.fetch(API + "health", { cache: "no-store", credentials: "omit", signal: ac ? ac.signal : undefined })
      .then(function (r) { if (t) W.clearTimeout(t); return r.ok ? r.json() : null; })
      .then(function (j) { cb(!!(j && j.ok)); }, function () { cb(false); });
  }
  function hide(days) {
    state = { d: state.d, until: later(Date.now(), days), sent: state.sent }; save(state);
    var b = box; box = null; if (!b) return;
    b.classList.remove("on"); W.setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 300);
  }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  function build() {
    var b = el("aside", "ra-req"); b.setAttribute("aria-label", "Tell me what you would like");
    b.appendChild(el("p", "h", "Something you’d like to see, or a problem?"));
    b.appendChild(el("p", "s", "Tell me and I’ll get it done."));
    var lab = el("label", "sr", "What would you like?"); lab.setAttribute("for", "ra-req-t");
    var ta = el("textarea"); ta.id = "ra-req-t"; ta.rows = 3; ta.maxLength = 500;
    ta.placeholder = "A tool, a fix, a place or a record that is missing…";
    b.appendChild(lab); b.appendChild(ta);
    var note = el("p", "n", "Anonymous, and shown to everyone on the requests page. Please leave out emails, links, phone numbers and anyone who may be alive. ");
    var see = el("a", "see", "See what people have asked"); see.href = "/requests/"; note.appendChild(see); b.appendChild(note);
    var row = el("div", "r");
    var send = el("button", "go", "Send"); send.type = "button";
    var no = el("button", "no", "No thanks"); no.type = "button";
    row.appendChild(send); row.appendChild(no); b.appendChild(row);
    var st = el("p", "st"); st.setAttribute("role", "status"); st.setAttribute("aria-live", "polite"); b.appendChild(st);

    no.onclick = function () { hide(HIDE_DAYS); };
    b.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(ESC_DAYS); });
    send.onclick = function () {
      var text = ta.value.replace(/\s+/g, " ").trim();
      if (text.length < 3) { st.textContent = "Please write a few words first."; ta.focus(); return; }
      send.disabled = true; st.textContent = "Sending…";
      W.fetch(API + "feedback", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit",
        body: JSON.stringify({ kind: "request", text: text, page: W.location.pathname }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (x) {
          if (x.s === 200) { st.textContent = "Thank you. It has gone to me, and will appear on the requests page."; ta.disabled = true; state = { d: state.d, until: state.until, sent: state.sent + 1 }; save(state); W.setTimeout(function () { hide(HIDE_DAYS); }, 3500); return; }
          send.disabled = false;
          st.textContent = x.s === 429 ? "A moment, please, then press Send again." : (x.j && x.j.error ? x.j.error.charAt(0).toUpperCase() + x.j.error.slice(1) + "." : "That did not send. Try again in a moment.");
        }, function () { send.disabled = false; st.textContent = "That did not send. Try again in a moment."; });
    };
    /* the phone's keyboard shrinks the visible part of the screen: keep the box above it */
    var vv = W.visualViewport;
    if (vv) {
      var fit = function () { if (box) box.style.bottom = "calc(env(safe-area-inset-bottom, 0px) + " + Math.max(0, Math.round(W.innerHeight - vv.height - vv.offsetTop)) + "px + 12px)"; };
      vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
    }
    return b;
  }

  function show() {
    if (box || busy) return;
    busy = true;
    var css = D.createElement("link"); css.rel = "stylesheet"; css.href = "/js/request-box.css";
    css.onerror = function () { busy = false; };         /* no style, no box: never show it unstyled */
    css.onload = function () {
      busy = false; box = build(); D.body.appendChild(box);
      W.requestAnimationFrame(function () { W.requestAnimationFrame(function () { if (box) box.classList.add("on"); }); });
    };
    D.head.appendChild(css);
  }

  function ready() {
    if (D.visibilityState !== "visible" || typing() || !touched) { if (++tries < 8) W.setTimeout(ready, 10000); return; }
    healthy(function (ok) { if (ok) show(); });
  }
  W.RARequest.show = show;
  function start() { W.setTimeout(ready, WAIT); }
  if (D.readyState === "complete") start(); else W.addEventListener("load", start);
})();
