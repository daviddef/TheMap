/* MOVEMENTS ON THE RESEARCH MAPS (29 Dec 2026, David: "is there a way on the research page to show an arrow of the movement? ... with maybe a toggle").
   The places the stories kept in this browser walk through, in order, drawn as arrows between them. Each story keeps its own route (js/stories.js, `moves`,
   put there by the story page whenever it is the current story); this file reads them for the families being read and draws them on a Leaflet map.
   Nothing here leaves the browser, and a story with no family under it is never drawn, because it cannot be said whose it is. The same hop made by several
   stories is one arrow, counted. The toggle is remembered in `ra-mr-moves`. A classic script: window.raResearchMoves. */
(function (root) {
  "use strict";
  var KEY = "ra-mr-moves", PANE = "moves";
  function esc(t) { return String(t == null ? "" : t).replace(/[<>&"]/g, ""); }

  /* hops for these family slugs: [{a:{n,la,lo,y}, b:{...}, n: stories, ys: {year:1}}] */
  function read(slugs) {
    var ST = root.raStories; if (!ST || !ST.load) return [];
    var want = {}; (slugs || []).forEach(function (s) { want[s] = 1; });
    var d = ST.load(), hops = {}, order = [];
    Object.keys(d.stories).forEach(function (id) {
      var st = d.stories[id]; if (!st.moves || !want[st.line]) return;
      st.moves.forEach(function (path) {
        for (var i = 1; i < path.length; i++) {
          var a = path[i - 1], b = path[i]; if (a.la === b.la && a.lo === b.lo) continue;
          var k = a.la + "," + a.lo + ">" + b.la + "," + b.lo;
          if (!hops[k]) { hops[k] = { a: a, b: b, n: 0, ys: {}, by: {} }; order.push(k); }
          hops[k].by[id] = 1; var y = b.y != null ? b.y : a.y; if (y != null) hops[k].ys[y] = 1;
        }
      });
    });
    return order.map(function (k) { var h = hops[k]; h.n = Object.keys(h.by).length; return h; });
  }
  function on() { try { return root.localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } }
  function set(v) { try { root.localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) { /* kept until the page closes */ } }
  function places(hops) { var p = {}; hops.forEach(function (h) { p[h.a.la + "," + h.a.lo] = 1; p[h.b.la + "," + h.b.lo] = 1; }); return Object.keys(p).length; }
  function say(hops) {
    return hops.length
      ? hops.length + (hops.length === 1 ? " move" : " moves") + " between " + places(hops) + " places, from the stories you have kept."
      : "No movements yet: tell a family story that says where they moved from and to, and keep it under that family, and the arrows appear here.";
  }
  /* the layer for a map: a white-edged line per hop, with a head 60% along it pointing the way it goes. The angle on screen does not change with zoom (Mercator
     scales both axes alike), so the heads are placed once. Returns the group (already on the map). */
  function draw(L, map, hops) {
    if (!map.getPane(PANE)) { map.createPane(PANE); map.getPane(PANE).style.zIndex = 395; }
    var g = L.layerGroup(), z = map.getZoom();
    hops.forEach(function (h) {
      var A = [h.a.la, h.a.lo], B = [h.b.la, h.b.lo], yrs = Object.keys(h.ys).sort();
      var tip = esc(h.a.n) + " \u2192 " + esc(h.b.n) + (yrs.length ? " (" + yrs.join(", ") + ")" : "") + (h.n > 1 ? " \u00b7 in " + h.n + " stories" : "");
      L.polyline([A, B], { pane: PANE, color: "#ffffff", weight: 5.5, opacity: .75, interactive: false }).addTo(g);
      L.polyline([A, B], { pane: PANE, color: "#B3541E", weight: 2.5, opacity: .95 }).bindTooltip(tip, { sticky: true }).addTo(g);
      var pa = map.project(A, z), pb = map.project(B, z), ang = Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI;
      var mid = [A[0] + (B[0] - A[0]) * 0.6, A[1] + (B[1] - A[1]) * 0.6];
      L.marker(mid, { pane: PANE, interactive: false, keyboard: false, icon: L.divIcon({ className: "mr-arrowhead", iconSize: [18, 18], iconAnchor: [9, 9],
        html: '<svg viewBox="0 0 18 18" width="18" height="18" style="transform:rotate(' + ang.toFixed(1) + 'deg)" aria-hidden="true"><path d="M2 3 L16 9 L2 15 L5.5 9 Z" fill="#B3541E" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>' }) }).addTo(g);
    });
    g.addTo(map); return g;
  }
  root.raResearchMoves = { read: read, on: on, set: set, say: say, draw: draw, places: places };
})(typeof window !== "undefined" ? window : this);
