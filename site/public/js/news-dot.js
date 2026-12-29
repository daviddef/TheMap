/* THE ORANGE "SOMETHING NEW" DOT. Loaded by the Base layout on every page.
   The newest What's new date used to be printed into the nav of every page (data-latest), so each new line in What's new changed the HTML of
   every place, surname and name page and forced the full build. It is now one small file, /whats-new-latest.json, fetched here; the nav
   still gets data-latest (set below) because the menu button and the volumes pill read it, and the pill is told by the "ra-news-latest" event.
   If the file cannot be fetched there is no dot on that visit, nothing else. */
(function () {
  var nav = document.querySelector("nav.topnav"); if (!nav) return;
  var me = document.currentScript, root = (me && me.src) ? me.src.replace(/js\/news-dot\.js(\?.*)?$/, "") : "/";
  function dot(latest) {
    var seen = "";
    try { seen = localStorage.getItem("ra-news-seen") || ""; } catch (e) { /* storage blocked */ }
    if (/\/whats-new\/?$/.test(location.pathname)) {
      try { localStorage.setItem("ra-news-seen", latest); } catch (e) { /* storage blocked */ }
      return;
    }
    var d = Date.parse(latest + "T23:59:59");
    if (!d || latest <= seen || Date.now() - d > 14 * 86400000) return;
    var sums = nav.querySelectorAll("details.menu > summary"), about = null;
    for (var i = 0; i < sums.length; i++) if (sums[i].textContent.trim() === "About") about = sums[i];
    if (about) { about.classList.add("fresh"); about.title = (window.RA_T || function (x) { return x; })("Something new: open About, then What's new"); }
    var bg = document.querySelector(".burger"); if (bg) bg.classList.add("fresh");
    var ni = nav.querySelector(".ra-news"); if (ni) ni.classList.add("fresh");
    var dn = document.querySelector(".dq-news"); if (dn) dn.classList.add("fresh");
    var dr = document.querySelectorAll('.drawer a[href$="/whats-new/"]');
    for (var k = 0; k < dr.length; k++) dr[k].classList.add("fresh");
    var tp = nav.querySelectorAll('.panel a[href$="/whats-new/"]');
    for (var m = 0; m < tp.length; m++) tp[m].classList.add("fresh");
  }
  if (!window.fetch) return;
  fetch(root + "whats-new-latest.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    var latest = (d && d.latest) || ""; if (!latest) return;
    nav.setAttribute("data-latest", latest);
    document.dispatchEvent(new Event("ra-news-latest"));
    dot(latest);
  }).catch(function () { /* no dot this visit */ });
})();
