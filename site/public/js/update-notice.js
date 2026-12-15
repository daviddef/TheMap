/* "A NEW VERSION IS AVAILABLE": a small note, top centre, when the Atlas has been updated while this page was open.

   A page left open (the Tree Canvas with a tree on it, Orbit, the map) goes on running the code it was loaded with. The build writes
   /version.json ({"v": "<12 hex>"}, a fingerprint of the pages, scripts and styles, see site/build-version.mjs; data changes do not count). This
   remembers the version it first sees, asks again every ten minutes while the page is on screen and whenever the tab comes back, and when the
   answer is different it offers "Update", which reloads. "×" hides it until the next version. It is read-only and sends nothing: one GET of a
   file this site serves, no cookie, no query worth the name.

   - Top level only (not inside the canvas's own frames), http(s) only, and silent when /version.json is missing or says "dev".
   - A page that holds work can add a line: set window.raUpdateNote = function () { return "Your open tree will close."; } and it is shown
     under the headline. The canvas does this when "Keep the last files" is off.
   - The look is /js/update-notice.css, fetched only when the note first shows (the canvas page allows only same-origin styles). */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : null;
  if (!W || W.RAUpdate) return;

  /* the one decision, kept pure so it can be tested: "show" only for a real, different, not-dismissed version */
  function decide(loaded, current, dismissed) {
    if (!loaded || !current || loaded === current || dismissed === current) return "none";
    return "show";
  }
  /* version.json -> a version, or "" for anything that is not one ("dev", a 404 page, junk) */
  function clean(j) { var v = j && typeof j.v === "string" ? j.v : ""; return /^[0-9a-f]{8,40}$/.test(v) ? v : ""; }
  W.RAUpdate = { decide: decide, clean: clean };

  var D = W.document;
  if (!D || !W.fetch) return;
  try { if (W.top !== W.self) return; } catch (e) { return; }
  if (!/^https?:$/.test(W.location.protocol)) return;

  var EVERY = 10 * 60 * 1000, GAP = 45 * 1000, KEY = "ra-update-dismissed";
  var loaded = "", last = 0, box = null, busy = false;

  function dismissed() { try { return W.sessionStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  function dismiss(v) { try { W.sessionStorage.setItem(KEY, v); } catch (e) { /* until the page closes */ } }
  function latest(cb) {
    W.fetch("/version.json?_=" + Date.now(), { cache: "no-store", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { cb(clean(j)); }, function () { cb(""); });
  }

  function show(v) {
    if (box || busy) return;
    busy = true;
    var css = D.createElement("link");
    css.rel = "stylesheet"; css.href = "/js/update-notice.css";
    css.onerror = function () { busy = false; };      /* no style, no note: never show it unstyled */
    css.onload = function () {
      busy = false;
      var note = ""; try { note = typeof W.raUpdateNote === "function" ? String(W.raUpdateNote() || "") : ""; } catch (e) { note = ""; }
      box = D.createElement("div");
      box.className = "ra-upd"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite");
      var text = D.createElement("span"); text.className = "t"; text.textContent = "A new version is available.";
      if (note) { var s = D.createElement("small"); s.textContent = note; text.appendChild(s); }
      var go = D.createElement("button"); go.type = "button"; go.className = "go"; go.textContent = "Update";
      go.onclick = function () { W.location.reload(); };
      var x = D.createElement("button"); x.type = "button"; x.className = "x"; x.textContent = "×";
      x.setAttribute("aria-label", "Hide this until the next version"); x.title = "Hide this until the next version";
      x.onclick = function () { dismiss(v); box.classList.remove("on"); var b = box; box = null; setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 300); };
      box.appendChild(text); box.appendChild(go); box.appendChild(x);
      D.body.appendChild(box);
      W.requestAnimationFrame(function () { W.requestAnimationFrame(function () { if (box) box.classList.add("on"); }); });
    };
    D.head.appendChild(css);
  }

  function check() {
    if (D.visibilityState === "hidden") return;
    last = Date.now();
    latest(function (v) {
      if (!v) return;
      if (!loaded) { loaded = v; return; }
      if (decide(loaded, v, dismissed()) === "show") show(v);
    });
  }
  W.RAUpdate.show = show;
  W.RAUpdate.check = check;

  function start() {
    latest(function (v) { if (v) loaded = v; });
    W.setInterval(check, EVERY);
    D.addEventListener("visibilitychange", function () { if (D.visibilityState === "visible" && Date.now() - last > GAP) check(); });
    W.addEventListener("pageshow", function (e) { if (e.persisted) check(); });
    W.addEventListener("online", check);
  }
  /* after the page has settled, so it never competes with the page's own first load */
  if (D.readyState === "complete") W.setTimeout(start, 2500);
  else W.addEventListener("load", function () { W.setTimeout(start, 2500); });
})();
