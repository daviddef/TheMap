/* WHO TO CONTACT, ROUND A PLACE OR FOR ONE DOT ON THE MAP. Reads the one-degree squares (cut into quarters where dense) scripts/contacts/build.py writes under contacts/,
   only those the ground touches, and only when the reader gets that far down the page. Rows from different sources are joined where they
   share an exact identifier and never on a name or on nearness; every value says which source gave it. A classic script: pages load it with
   a plain tag (data-base on the section), the tests load it as a module. */
(function (root) {
  "use strict";
  var REACH = ["email", "tel", "post", "form"];
  var KINDS = [["town-hall", "Town halls (where civil registers are usually kept or asked for)"], ["church", "Parishes and places of worship"],
    ["diocese", "Dioceses and church archives"], ["cemetery", "Burial grounds"], ["cemetery-manager", "Cemetery managers"], ["archive", "Archives"],
    ["library", "Libraries"], ["museum", "Museums and memorials"], ["society", "Societies and volunteers"], ["university", "Universities"], ["other", "Others"]];
  var SHOWN = 5, RADIUS = 20;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function km(a, b, c, d) {
    var p = Math.PI / 180, x = Math.pow(Math.sin((c - a) * p / 2), 2) + Math.cos(a * p) * Math.cos(c * p) * Math.pow(Math.sin((d - b) * p / 2), 2);
    return 2 * 6371 * Math.asin(Math.sqrt(x));
  }

  /* The files to fetch: every square the circle's bounding box touches that the index lists, with all its parts. A square the build cut into
     quarters (index.splits) is walked down: only the quarters the box touches are read. A quarter is named by its square, a dot and a digit
     (0 south-west, 1 south-east, 2 north-west, 3 north-east), as scripts/contacts/build.py writes them. */
  function filesFor(lat, lon, radius, index) {
    var dy = radius / 111, dx = radius / (111 * Math.max(0.1, Math.cos(lat * Math.PI / 180))), out = [];
    var south = lat - dy, north = lat + dy, west = lon - dx, east = lon + dx;
    Object.keys(index.groups).forEach(function (g) {
      var cut = {};
      ((index.splits || {})[g] || []).forEach(function (s) { cut[s] = 1; });
      function visit(stem, s, w, size) {
        if (s > north || s + size <= south || w > east || w + size <= west) return;
        if (cut[stem]) {
          var h = size / 2;
          for (var q = 0; q < 4; q++) visit(stem + "." + q, s + h * (q >> 1), w + h * (q & 1), h);
          return;
        }
        for (var i = 0, n = index.groups[g][stem] || 0; i < n; i++) out.push(g + "/" + stem + (i ? "-" + i : "") + ".json");
      }
      for (var y = Math.floor(south); y <= Math.floor(north); y++)
        for (var x = Math.floor(west); x <= Math.floor(east); x++) visit(y + "_" + x, y, x, 1);
    });
    return out;
  }

  /* Rows to institutions: joined where they share any identifier. Values keep their source, best source first. */
  function entities(rows, sources) {
    var rank = function (s) { return (sources[s] || {}).rank || 9; };
    var parent = {}, find = function (a) { if (parent[a] === undefined) parent[a] = a; while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
    var idsOf = function (r) { return r.ids && r.ids.length ? r.ids : [r.id]; };
    rows.forEach(function (r) { var ids = idsOf(r); ids.slice(1).forEach(function (i) { parent[find(i)] = find(ids[0]); }); });
    var by = {};
    rows.slice().sort(function (a, b) { return rank(a.src) - rank(b.src) || (a.id < b.id ? -1 : 1); }).forEach(function (r) {
      var k = find(idsOf(r)[0]);
      var e = by[k] || (by[k] = { kind: r.kind, name: "", y: r.y, x: r.x, ids: [], srcs: [], url: r.url || "", email: [], tel: [], web: [], post: [], form: [], operator: [], hours: [] });
      if (!e.name && r.name) e.name = r.name;
      idsOf(r).forEach(function (i) { if (e.ids.indexOf(i) < 0) e.ids.push(i); });
      if (e.srcs.indexOf(r.src) < 0) e.srcs.push(r.src);
      ["email", "tel", "web", "post", "form", "operator", "hours"].forEach(function (f) {
        [].concat(r[f] || []).forEach(function (v) {
          if (!e[f].some(function (h) { return same(f, h.v, v); })) e[f].push({ v: v, src: r.src });
        });
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; });
  }
  function same(field, a, b) {
    var f = field === "tel" ? function (s) { return s.replace(/\D/g, ""); }
      : field === "web" ? function (s) { return s.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""); }
        : function (s) { return s.toLowerCase(); };
    return f(a) === f(b);
  }

  function near(list, lat, lon, radius) {
    return list.map(function (e) { e.km = km(lat, lon, e.y, e.x); return e; }).filter(function (e) { return e.km <= radius; })
      /* what can be written to or rung first, then by distance */
      .sort(function (a, b) { return (reach(b) ? 1 : 0) - (reach(a) ? 1 : 0) || a.km - b.km; });
  }
  function reach(e) { return REACH.some(function (f) { return e[f].length; }); }

  function link(href, text) { return '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(text) + "</a>"; }
  function host(u) { return u.replace(/^https?:\/\/(www\.)?/, "").replace(/[\/?#].*$/, ""); }
  /* The ways to reach one institution, as HTML. Only http(s) addresses become links, whatever a source says. */
  function ways(e) {
    var out = [];
    e.email.slice(0, 2).forEach(function (h) { out.push('<a href="mailto:' + esc(encodeURI(h.v)) + '">' + esc(h.v) + "</a>"); });
    e.tel.slice(0, 2).forEach(function (h) { out.push('<a href="tel:' + esc(h.v.replace(/ext\..*$/, "").replace(/[^+0-9]/g, "")) + '">' + esc(h.v) + "</a>"); });
    e.form.slice(0, 1).forEach(function (h) { if (/^https:\/\//.test(h.v)) out.push(link(h.v, "contact form")); });
    e.web.slice(0, 1).forEach(function (h) { if (/^https?:\/\//.test(h.v)) out.push(link(h.v, host(h.v))); });
    if (e.post.length) out.push(esc(e.post[0].v));
    if (e.operator.length) out.push("Run by " + esc(e.operator[0].v));
    return out.join(" · ");
  }
  /* OPENING HOURS where a source gives them (a reading room, a search room), word for word as that source writes them, under the ways to reach
     the place. Plain text, escaped like every other value. «By appointment» is said only where the source says so and gives no times: where
     it gives times and an appointment for one day, the line says that itself and a chip would overstate it. The words are few on purpose. */
  var APPOINTMENT = /rendez-vous|appointment|\btermin(?:vereinbarung)?\b|nach vereinbarung|su appuntamento|per appuntamento|previo appuntamento|cita previa/i;
  var CLOCK = /\d{1,2}\s*(?::|h)\s*\d{0,2}|\d{1,2}\s*(?:am|pm)\b/i;
  function byAppointment(text) { return APPOINTMENT.test(text) && !CLOCK.test(text); }
  /* `inline`: inside a paragraph (the map's panel), where a block would close it. */
  function hours(e, inline) {
    if (!e.hours || !e.hours.length) return "";
    var t = e.hours[0].v, tag = inline ? "span" : "div";
    return (inline ? "<br>" : "") + "<" + tag + ' class="ra-hours"><span class="k">Opening hours (as the source states them):</span> ' + esc(t) +
      (byAppointment(t) ? ' <span class="ra-appt">By appointment</span>' : "") + "</" + tag + ">";
  }
  function credit(ids, sources) { return ids.map(function (s) { return (sources[s] || {}).title || s; }).join(", "); }

  function item(e, sources) {
    var name = e.name || (e.kind === "cemetery" ? "A burial ground" : "Unnamed");
    return "<li>" + (/^https?:\/\//.test(e.url) ? link(e.url, name) : esc(name)) + ' <span class="y">' + (Math.round(e.km * 10) / 10) + " km</span>" +
      '<div>' + ways(e) + "</div>" + hours(e) + '<span class="who">Source: ' + esc(credit(e.srcs, sources)) + "</span></li>";
  }

  /* WHERE THERE IS NO CONTACT, WHO MIGHT KNOW. Only an office whose own area, as a source draws it, holds the spot; never the nearest one,
     and never written as though the address were the burial ground's or the parish's. */
  var ASK = { "town-hall": ["burial ground", "The town hall of the municipality may know who looks after one.", "Town hall"],
    diocese: ["parish", "The diocese may know which parish serves it and where its registers are.", "Diocese office"] };
  var FOR_KIND = { cemetery: "town-hall", church: "diocese" };

  function inside(rings, x, y) {
    var hit = false;
    rings.forEach(function (r) {
      for (var i = 0; i + 1 < r.length; i++) {
        var a = r[i], b = r[i + 1];
        if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) hit = !hit;
      }
    });
    return hit;
  }

  /* The areas holding a spot: the square's list, then only the outlines whose box holds it. */
  function covering(base, lat, lon, getter) {
    var g = getter || get, key = Math.floor(lat) + "_" + Math.floor(lon);
    return g(base + "contacts/index.json").then(function (index) {
      var groups = Object.keys(index.areas || {}).filter(function (k) { return index.areas[k].indexOf(key) >= 0; });
      return Promise.all(groups.map(function (group) {
        return g(base + "contacts/" + group + "/areas/" + key + ".json").then(function (list) {
          var near = list.filter(function (a) { return lon >= a[1] && lat >= a[2] && lon <= a[3] && lat <= a[4]; });
          return Promise.all(near.map(function (a) { return g(base + "contacts/" + group + "/area/" + a[0] + ".json"); }));
        });
      })).then(function (found) {
        return { areas: [].concat.apply([], found).filter(function (a) { return inside(a.rings, lon, lat); }), sources: index.sources };
      });
    });
  }

  /* The suggestions of one kind, as HTML, or "". `what` is what has no contact: «burial ground», «parish». */
  function suggest(areas, kind, sources) {
    return areas.filter(function (a) { return a.kind === kind; }).map(function (a) {
      var offices = entities(a.rows, sources).filter(function (e) { return ways(e); });
      if (!offices.length) return "";
      return '<div class="ra-suggest"><p><b>Suggestion for a ' + ASK[kind][0] + " with no contact.</b> This spot lies in " + esc(a.name) + ", as " +
        esc(credit(offices[0].srcs, sources)) + " draws its boundary. " + ASK[kind][1] + " These are the office's details, not the " + ASK[kind][0] +
        "'s own.</p><ul class=\"vols\">" + offices.map(function (e) {
          return "<li>" + (/^https?:\/\//.test(e.url) ? link(e.url, e.name || ASK[kind][2]) : esc(e.name || ASK[kind][2])) + "<div>" + ways(e) +
            "</div>" + hours(e) + '<span class="who">Source: ' + esc(credit(e.srcs, sources)) + "</span></li>";
        }).join("") + "</ul></div>";
    }).join("");
  }

  /* The whole section for a place, or "" where the Atlas holds nothing near it and no office covers it: an empty heading would read as
     «there is nobody to ask». `areas`: those holding the place. */
  function section(list, sources, areas) {
    /* suggested only for the kind nothing near can be written to or rung about */
    var asks = ["cemetery", "church"].filter(function (k) { return !list.some(function (e) { return e.kind === k && reach(e); }); })
      .map(function (k) { return suggest(areas || [], FOR_KIND[k], sources); }).join("");
    if (!list.length && !asks) return "";
    var used = {}, h = '<h2 id="who-to-contact">Who to contact near here</h2><p class="cap">Within ' + RADIUS + " km, as each source states it. <b>Unchecked</b> unless the " +
      "source is Record Atlas: confirm on the institution's own page before sending anything personal. A place missing here is one the Atlas has no contact for yet, " +
      "not one with nobody to ask.</p>";
    KINDS.forEach(function (K) {
      var of = list.filter(function (e) { return e.kind === K[0]; });
      if (!of.length) return;
      of.forEach(function (e) { e.srcs.forEach(function (s) { used[s] = 1; }); });
      h += "<h3>" + esc(K[1]) + '</h3><ul class="vols">' + of.slice(0, SHOWN).map(function (e) { return item(e, sources); }).join("") + "</ul>";
      if (of.length > SHOWN) h += "<details><summary>" + (of.length - SHOWN) + ' more</summary><ul class="vols">' + of.slice(SHOWN, 60).map(function (e) { return item(e, sources); }).join("") + "</ul></details>";
    });
    /* after what is held, so a suggestion is never read first as though it were a contact */
    if (asks) {
      (areas || []).forEach(function (a) { a.rows.forEach(function (r) { used[r.src] = 1; }); });
      h += "<h3>Who might know</h3>" + asks;
    }
    return h + '<p class="cap">Sources: ' + Object.keys(used).map(function (s) { var m = sources[s] || {}; return link(m.url || "#", m.attribution || s) + " (" + esc(m.licence || "") + ")"; }).join(" · ") + ".</p>";
  }

  /* The index once per page, then only the squares needed. A square the index lists and cannot be read is a failure, said as one. */
  var cache = {};
  function get(url) {
    return cache[url] || (cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); })
      .catch(function (e) { delete cache[url]; throw e; }));
  }
  function load(base, lat, lon, radius, getter) {
    var g = getter || get;
    return g(base + "contacts/index.json").then(function (index) {
      return Promise.all(filesFor(lat, lon, radius, index).map(function (f) { return g(base + "contacts/" + f); })).then(function (parts) {
        var rows = [].concat.apply([], parts.map(function (p) { return p.rows; }));
        return { list: near(entities(rows, index.sources), lat, lon, radius), sources: index.sources };
      });
    });
  }

  /* The suggestion is an extra: if the boundaries cannot be read, the contacts that were read are still shown. */
  function coveringOrNone(base, lat, lon, getter) { return covering(base, lat, lon, getter).catch(function () { return { areas: [] }; }); }

  /* One dot on the map: the institution holding `id` («wd:Q1», «osm:n2») at that spot. `kind` («cemetery», «church») says what to suggest
     where it cannot be written to or rung. */
  function fill(box, base, lat, lon, id, getter, kind) {
    box.innerHTML = '<p class="at-sub">Looking for contacts…</p>';
    return load(base, lat, lon, 2, getter).then(function (r) {
      var e = r.list.filter(function (x) { return x.ids.indexOf(id) >= 0; })[0];
      var own = e && ways(e) ? '<p class="at-sub"><b>Contact</b><br>' + ways(e) + hours(e, true) + "<br><small>Source: " + esc(credit(e.srcs, r.sources)) + ", unchecked unless Record Atlas</small></p>"
        : '<p class="at-sub">No contact held for this one yet.</p>';
      box.innerHTML = own;
      if (!FOR_KIND[kind] || (e && reach(e))) return;
      return coveringOrNone(base, lat, lon, getter).then(function (c) { box.innerHTML = own + suggest(c.areas, FOR_KIND[kind], r.sources); });
    }).catch(function () { box.innerHTML = '<p class="at-sub">The contacts did not load.</p>'; });
  }

  function mount(el) {
    var lat = parseFloat(el.getAttribute("data-lat")), lon = parseFloat(el.getAttribute("data-lon")), base = el.getAttribute("data-base") || "/";
    if (!isFinite(lat) || !isFinite(lon)) return;
    var hashed = !!root.location && root.location.hash === "#who-to-contact";
    var started = false, go = function () {
      if (started) return;
      started = true;
      Promise.all([load(base, lat, lon, RADIUS), coveringOrNone(base, lat, lon)]).then(function (both) {
        var r = both[0];
        el.innerHTML = section(r.list, r.sources, both[1].areas);
        /* a link straight to the section arrives before the section exists */
        if (hashed && el.firstChild) el.scrollIntoView();
      }).catch(function () { el.innerHTML = '<p class="cap">The contacts near here did not load. Reload the page to try again.</p>'; });
    };
    if (hashed || !("IntersectionObserver" in root)) return go();
    var io = new IntersectionObserver(function (seen) { if (seen.some(function (s) { return s.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: "800px" });
    io.observe(el);
  }

  var api = { filesFor: filesFor, entities: entities, near: near, ways: ways, hours: hours, byAppointment: byAppointment, section: section, load: load, covering: covering, suggest: suggest,
    fill: fill, mount: mount };
  if (typeof module !== "undefined" && module && module.exports !== undefined) module.exports = api;
  else {
    root.RAContacts = api;
    var el = root.document && root.document.getElementById("contacts-near");
    if (el) mount(el);
  }
})(typeof window !== "undefined" ? window : this);
