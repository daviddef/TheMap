/* THE SEARCH BUTTON, top right of every page: a round icon beside Read and the light/dark toggle that opens one search box over the atlas. David first asked for «a source
 * button to the top right that pops up the smart search box», and later: «when using search, and typing, e.g. croatia, i dont see flags, or countries, names, era's,
 * hubs, etc? can we incluce? and perhaps a filter in the search?» So it answers with countries and their flags, places, surnames and given names, flag histories, eras,
 * hubs and sources, with a row of filters to show one kind alone.
 *
 * Nothing is fetched on page load, so 46,000 pages do not each pay for it. Opening the box fetches the small file of countries, flags, hubs and eras; the larger files
 * (the directory of sources, the places, the name shards) are fetched when the words and the filter need them. Matching is atlas-search.js and sources-search.js.
 * The address of the full directory (/providers/?q=…) is still at the foot of the list, where the country and cost filters are. In the burger drawer it is a text row. */
(function () {
  "use strict";
  var root = document.documentElement;
  var base = (root.getAttribute("data-base") || "/").replace(/\/?$/, "/");
  var ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M14.6 14.6 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  var TIP = "Search: countries, places, names, flags, eras, hubs and sources";
  var box = null, input, list, more, foot, chips, opener = null, S = null, A = null, kind = "all";
  /* the filters, in the order they are offered: [key, label, how many rows when everything is shown] */
  var KINDS = [["all", "All", 0], ["country", "Countries", 3], ["place", "Places", 4], ["name", "Names", 4], ["flags", "Flags", 3], ["era", "Eras", 4], ["hub", "Hubs", 2], ["source", "Sources", 4]];
  /* every file is asked for once: undefined = not asked, null = on its way, false = it did not load */
  var got = {};

  function esc(t) { return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }

  function script(name, ready, done) {
    if (window[ready]) return done();
    var s = document.createElement("script"); s.src = base + "js/" + name;
    s.onload = function () { done(); }; s.onerror = function () { done(true); };
    document.head.appendChild(s);
  }
  /* A FILE THAT ARRIVES MAY BE WHAT ANOTHER WAS WAITING FOR: the files of places and names are chosen by shards.json. So ask again as well as redraw, or a
     word pasted whole stops after shards.json and says «Nothing matches» for every smaller place and surname until another letter is typed. */
  function arrived() { load(); render(); }
  function want(key, path, make) {
    if (got[key] !== undefined) return;
    got[key] = null;
    fetch(base + path).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { got[key] = make ? make(j) : j; arrived(); })
      .catch(function () { got[key] = false; arrived(); });
  }
  /* what the words and the filter need, and no more */
  function load() {
    var k = A ? A.fold(input.value) : "", on = function (x) { return kind === "all" || kind === x; };
    if (!S) { if (got.libS !== undefined) return; got.libS = null; script("sources-search.js", "SourcesSearch", function () { S = window.SourcesSearch || null; if (!S) got.libS = false; render(); load(); }); }
    if (!A) { if (got.libA !== undefined) return; got.libA = null; script("atlas-search.js", "AtlasSearch", function () { A = window.AtlasSearch || null; if (!A) got.libA = false; render(); load(); }); return; }
    want("atlas", "search-atlas.json", A.prepare);
    if (k.length < 2) return;
    if (S && on("source")) want("sources", "providers.json", function (j) { return S.build(j.providers); });
    if (on("place")) want("places", "index.json");
    if (on("name")) want("given", "given-names.json", function (j) { return j.rows; });
    if (k.length < 3 || !(on("place") || on("name"))) return;
    if (!window.raShardKey) { if (got.libK === undefined) { got.libK = null; script("shard-key.js", "raShardKey", function (bad) { if (bad) got.libK = false; render(); load(); }); } return; }
    want("shards", "shards.json");
    if (got.shards === null) return;
    var deep = got.shards || {};
    [["place", "g"], ["name", "s"]].forEach(function (x) {
      if (!on(x[0])) return;
      var key = window.raShardKey(k, deep[x[1]]);
      /* no shard for these letters is an empty answer, not a failure */
      if (key) want(x[1] + ":" + key, x[1] + "/" + encodeURIComponent(key) + ".json");
    });
  }
  /* the rows of the shard these letters fall in: still on their way (wait), lost (failed), or here */
  function shard(dir, k) {
    var none = { rows: [], wait: false, failed: false };
    if (k.length < 3) return none;
    if (!window.raShardKey || got.shards === undefined || got.shards === null) return { rows: [], wait: got.libK !== false, failed: got.libK === false };
    var key = window.raShardKey(k, (got.shards || {})[dir]), v = key ? got[dir + ":" + key] : [];
    if (v === undefined || v === null) return { rows: [], wait: true, failed: false };
    return { rows: v || [], wait: false, failed: v === false };
  }
  function say(t, bad) { if (list) list.innerHTML = '<li class="sp-msg' + (bad ? " bad" : "") + '">' + esc(t) + "</li>"; }

  function atlasRow(r, i) {
    var flag = r.svg ? '<span class="sp-fl" aria-hidden="true"><svg viewBox="0 0 300 200" preserveAspectRatio="none">' + r.svg + "</svg></span>" : "";
    var links = (r.links || []).map(function (l) { return '<a class="sp-site" href="' + esc(l[1]) + '">' + esc(l[0]) + "</a>"; }).join("");
    return '<li class="sp-it"><a role="option" class="sp-main' + (flag ? " sp-hasfl" : "") + '" href="' + esc(r.href) + '" data-i="' + i + '">' + flag + '<span class="sp-n">' + esc(r.n) + "</span>" +
      '<span class="sp-m"><span class="chip sp-k sp-k-' + esc(String(r.kind).split(" ")[0]) + '">' + esc(r.kind) + "</span>" + (r.meta ? "<span>" + esc(r.meta) + "</span>" : "") + "</span></a>" + links + "</li>";
  }
  function sourceRow(p, i) {
    var where = (p.countries || []).indexOf("*") >= 0 && p.countries.length === 1 ? "worldwide" : (p.countries || []).map(function (c) { return c === "*" ? "worldwide" : S.countryName(c); }).slice(0, 3).join(", ");
    return '<li class="sp-it"><a role="option" class="sp-main" href="' + base + "archive/" + esc(p.id) + '/" data-i="' + i + '"><span class="sp-n">' + esc(p.name) + '</span><span class="sp-m"><span class="chip acc-' + esc(p.access || "unsurveyed") + '">' + esc(p.access || "unsurveyed") + "</span><span>" + esc(where) + "</span></span></a>" +
      (p.url ? '<a class="sp-site" href="' + esc(p.url) + '" target="_blank" rel="noopener" title="Open ' + esc(p.name) + ' itself (its own website)">Site ↗</a>' : "") + "</li>";
  }
  /* the rows of one kind, or null while the file they come from is still on its way */
  function rowsOf(x, q, k) {
    if (x === "source") return got.sources ? S.search(got.sources, q) : got.sources === false ? [] : null;
    var ix = got.atlas;
    if (x === "place") {
      if (got.places === undefined || got.places === null) return null;
      var cc = (got.places && got.places.countries) || {};
      return A.places(got.places ? got.places.places : [], shard("g", k).rows, k, base, cc, got.atlas ? A.countryPlaces(got.atlas, k) : []);
    }
    if (x === "name") { if (got.given === undefined || got.given === null) return null; return A.names(shard("s", k).rows, got.given || [], k, base); }
    if (!ix) return ix === false ? [] : null;
    return (x === "country" ? A.countries : x === "flags" ? A.flags : x === "era" ? A.eras : A.hubs)(ix, k, base);
  }

  function render() {
    if (!box) return;
    var q = input.value.trim(), k = A ? A.fold(q) : "";
    more.href = base + "providers/" + (q ? "?q=" + encodeURIComponent(q) : "");
    foot.hidden = !(kind === "all" || kind === "source");
    if (got.libA === false) { say("The search could not load. The full list of sources works without it.", true); foot.hidden = false; return; }
    if (k.length < 2) {
      list.innerHTML = '<li class="sp-msg">Type a country, a place, a name, a flag or an era, or the name of a source: <i>Croatia</i>, <i>Gallignana</i>, <i>Kovačić</i>, <i>Ottoman</i>, <i>Antenati</i>.</li>';
      return;
    }
    if (!A) { say("Loading…"); return; }
    var n = 0, h = [], waiting = [], failed = [];
    KINDS.slice(1).forEach(function (K) {
      if (kind !== "all" && kind !== K[0]) return;
      var rows = rowsOf(K[0], q, k);
      if (rows === null) { waiting.push(K[1].toLowerCase()); return; }
      var part = K[0] === "place" ? shard("g", k) : K[0] === "name" ? shard("s", k) : null;
      if (part && part.wait) waiting.push("more " + K[1].toLowerCase());
      if ((part && part.failed) || (K[0] === "source" && got.sources === false) || (K[0] === "place" && got.places === false) || (K[0] === "name" && got.given === false) || (K[0] !== "source" && K[0] !== "place" && K[0] !== "name" && got.atlas === false)) failed.push(K[1].toLowerCase());
      if (!rows.length) return;
      var cap = kind === "all" ? K[2] : 40, top = rows.slice(0, cap);
      if (kind === "all") h.push('<li class="sp-h" role="presentation"><span>' + K[1] + "</span>" + (rows.length > cap ? '<button type="button" data-kind="' + K[0] + '">More ' + K[1].toLowerCase() + " →</button>" : "") + "</li>");
      top.forEach(function (r) { h.push(K[0] === "source" ? sourceRow(r, n++) : atlasRow(r, n++)); });
      if (kind !== "all" && rows.length > cap) h.push('<li class="sp-msg">The first ' + cap + " are shown. Type more of the name to narrow them." + (K[0] === "source" ? ' <a href="' + more.href + '">See all ' + rows.length + " on the sources page →</a>" : "") + "</li>");
    });
    if (waiting.length) h.push('<li class="sp-msg">Loading ' + esc(waiting.join(", ")) + "…</li>");
    if (failed.length) h.push('<li class="sp-msg bad">Could not load ' + esc(failed.join(", ")) + " just now.</li>");
    if (!n && !waiting.length && !failed.length) h.push('<li class="sp-msg">Nothing matches that' + (kind === "all" ? "" : " here. Try “All”, or") + ". Try fewer letters" + (k.length < 3 ? ", or three or more for places and surnames" : "") + ".</li>");
    list.innerHTML = h.join("");
  }
  function pick(x) {
    kind = x;
    [].forEach.call(chips.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-kind") === x)); });
    list.scrollTop = 0; load(); render();
  }

  function build() {
    box = document.createElement("div");
    box.className = "sp-ov"; box.hidden = true;
    box.innerHTML = '<div class="sp-card" role="dialog" aria-modal="true" aria-label="Search the atlas">' +
      '<form class="sp-f" role="search"><input type="search" class="sp-in" placeholder="A country, a place, a name, an era, a source…" autocomplete="off" enterkeyhint="search" aria-label="Search the atlas">' +
      '<button type="button" class="sp-x" aria-label="Close">×</button></form>' +
      '<div class="sp-kinds" role="group" aria-label="Show only">' + KINDS.map(function (K) { return '<button type="button" data-kind="' + K[0] + '" aria-pressed="' + (K[0] === kind) + '">' + K[1] + "</button>"; }).join("") + "</div>" +
      '<ul class="sp-list" role="listbox"></ul>' +
      '<p class="sp-foot"><a class="sp-all" href="' + base + 'providers/">The whole list of sources, with country and cost filters →</a></p></div>';
    document.body.appendChild(box);
    input = box.querySelector(".sp-in"); list = box.querySelector(".sp-list"); more = box.querySelector(".sp-all"); foot = box.querySelector(".sp-foot"); chips = box.querySelector(".sp-kinds");
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-kind]"); if (!b) return;
      pick(b.getAttribute("data-kind")); input.focus();
    });
    box.addEventListener("mousedown", function (e) { if (e.target === box) close(); });
    box.querySelector(".sp-x").addEventListener("click", close);
    box.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      /* Enter opens the first answer shown. With only sources shown and several matching, it goes to the sources page, as it always has. */
      var q = input.value.trim(), first = list.querySelector("a[data-i]");
      if (!q) return;
      if (kind === "source" && !(S && got.sources && S.search(got.sources, q).length === 1)) { location.href = more.href; return; }
      if (first) location.href = first.href;
    });
    input.addEventListener("input", function () { load(); render(); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        var as = [].slice.call(box.querySelectorAll("a[data-i]")); if (!as.length) return;
        var at = as.indexOf(document.activeElement), n = e.key === "ArrowDown" ? at + 1 : at - 1;
        e.preventDefault();
        if (n < 0) input.focus(); else as[Math.min(n, as.length - 1)].focus();
      }
    });
  }
  function open(from) {
    if (!box) build();
    opener = from || document.activeElement;
    box.hidden = false; document.documentElement.classList.add("sp-open");
    input.focus(); load(); render();
  }
  function close() {
    if (!box) return;
    box.hidden = true; document.documentElement.classList.remove("sp-open");
    if (opener && opener.focus) try { opener.focus(); } catch (e) { /* element gone */ }
  }

  function mount() {
    var nav = document.querySelector("header.site nav.topnav"), wrap = document.querySelector("header.site .drawer .wrap");
    if (!nav && !wrap) return false;
    if (nav && !nav.querySelector(".ra-sources")) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ra-sources"; b.innerHTML = ICON;
      b.title = TIP; b.setAttribute("aria-label", TIP); b.setAttribute("aria-haspopup", "dialog");
      b.addEventListener("click", function () { open(b); });
      /* before the Record Reader icon when it is already there, so the order is: save, sources, read, light/dark */
      var reader = nav.querySelector(".ra-reader");
      if (reader) nav.insertBefore(b, reader); else nav.appendChild(b);
    }
    if (wrap && !wrap.querySelector(".ra-sources-row")) {
      var g = document.createElement("div"); g.className = "dgrp";
      var r = document.createElement("button"); r.type = "button"; r.className = "ra-sources-row"; r.innerHTML = ICON + "<span>Search the atlas</span>";
      r.addEventListener("click", function () {
        var burger = document.querySelector("header.site .burger"); if (burger && burger.getAttribute("aria-expanded") === "true") burger.click();
        open(r);
      });
      g.appendChild(r); wrap.appendChild(g);
    }
    /* the drawer's quick row (Base.astro #ra-quick) has a Sources button in the page already, hidden until it can work */
    var qs = document.querySelector("#ra-quick .dq-sources");
    if (qs && !qs.__ra) {
      qs.__ra = 1; qs.hidden = false; qs.title = TIP; qs.setAttribute("aria-label", TIP); qs.setAttribute("aria-haspopup", "dialog");
      qs.addEventListener("click", function () {
        var burger = document.querySelector("header.site .burger"); if (burger && burger.getAttribute("aria-expanded") === "true") burger.click();
        open(qs);
      });
    }
    return true;
  }
  var tries = 0; (function look() { if (!mount() && ++tries < 20) setTimeout(look, 150); })();
  /* the Record Reader icon is added by theme.js a moment later: keep the order whichever arrives first */
  var late = 0; (function order() {
    var nav = document.querySelector("header.site nav.topnav"), b = nav && nav.querySelector(".ra-sources"), rd = nav && nav.querySelector(".ra-reader");
    if (b && rd && b.compareDocumentPosition(rd) & Node.DOCUMENT_POSITION_PRECEDING) nav.insertBefore(b, rd);
    else if (++late < 20) setTimeout(order, 200);
  })();
})();
