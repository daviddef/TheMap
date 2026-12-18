/* WHAT PEOPLE HAVE ASKED FOR (/requests/): the anonymous requests sent through the request box (js/request-box.js), shown to everyone.

   One GET of https://feedback.recordatlas.org/v1/requests (no key: David chose that everyone may read them, 18 Dec 2026). The service keeps no name, email,
   address or browser, so there is nothing of that kind to show. Every word goes into the page as TEXT, never as markup, so nothing a visitor typed can
   run as code; the page path becomes a link only when it is a plain site path. If the service does not answer, the page says so and shows nothing.
   The decisions are pure and exported as window.RARequests so a test can run them. */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : null;
  if (!W || W.RARequests) return;
  var API = "https://feedback.recordatlas.org/v1/requests";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /* "2026-12-18T12:35:23Z" -> "18 Dec 2026" ("" for anything else) */
  function when(t) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T/.exec(String(t || ""));
    return m && +m[2] >= 1 && +m[2] <= 12 ? (+m[3]) + " " + MON[+m[2] - 1] + " " + m[1] : "";
  }
  /* whatever came back -> at most 100 plain items; anything malformed is dropped, never repaired */
  function shape(raw) {
    var out = [];
    (Array.isArray(raw) ? raw : []).forEach(function (x) {
      if (out.length >= 100 || !x || typeof x.text !== "string" || !x.text.trim()) return;
      out.push({
        date: when(x.t),
        text: x.text.slice(0, 600),
        page: typeof x.page === "string" && /^\/[A-Za-z0-9\-_\/]{0,78}$/.test(x.page) ? x.page : "",
        status: x.status === "planned" || x.status === "done" ? x.status : "open"
      });
    });
    return out;
  }
  W.RARequests = { API: API, when: when, shape: shape };

  var D = W.document;
  if (!D || !W.fetch) return;
  var list = D.getElementById("rq-list"), say = D.getElementById("rq-status");
  if (!list || !say) return;
  var LABEL = { planned: "Planned", done: "Done" };

  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function draw(items) {
    items.forEach(function (it) {
      var li = el("li", "k-card rq-item");
      li.appendChild(el("p", "rq-text", it.text));
      var meta = el("p", "rq-meta");
      if (it.date) meta.appendChild(el("span", "rq-date", it.date));
      if (LABEL[it.status]) meta.appendChild(el("span", "rq-chip " + it.status, LABEL[it.status]));
      if (it.page) { var a = el("a", "rq-page", "from " + it.page); a.href = it.page; meta.appendChild(a); }
      li.appendChild(meta); list.appendChild(li);
    });
  }
  W.fetch(API, { credentials: "omit" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j) { say.textContent = "The list could not be loaded just now. Please try again in a little while."; return; }
      var items = shape(j.requests);
      if (!items.length) { say.textContent = "Nothing has been asked yet. Yours could be the first: the box appears after a few visits."; return; }
      say.textContent = items.length + (items.length === 1 ? " request" : " requests") + ", newest first.";
      draw(items); list.hidden = false;
    }, function () { say.textContent = "The list could not be loaded just now. Please try again in a little while."; });
})();
