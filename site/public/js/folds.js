/* FOLDS THAT HOLD SOMETHING A READER NEEDS ON PAPER OR AT AN ADDRESS (roadmap 1.3, 29 Dec 2026).
   A <details class="print-open"> is closed on screen so a long page leads with its answer; this opens it when the page is printed (and closes it again afterwards),
   and opens whatever closed fold holds the element a #hash points at, on load and when the hash changes. A static file, so no page carries a copy. */
(function () {
  "use strict";
  var was = [];
  addEventListener("beforeprint", function () {
    was = [];
    document.querySelectorAll("details.print-open").forEach(function (d) { if (!d.open) { was.push(d); d.open = true; } });
  });
  addEventListener("afterprint", function () { was.forEach(function (d) { d.open = false; }); was = []; });
  function openFor() {
    var id = decodeURIComponent((location.hash || "").slice(1)), t = id && document.getElementById(id), n;
    if (!t) return;
    for (n = t.parentElement; n; n = n.parentElement) if (n.tagName === "DETAILS" && !n.open) n.open = true;
    t.scrollIntoView();
  }
  openFor();
  addEventListener("load", openFor);
  addEventListener("hashchange", openFor);
})();
