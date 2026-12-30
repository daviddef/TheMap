/* THE STORY, AS A PLAN YOU CAN ACT ON. David (25 Nov 2026): «Dreznik near Nova Gradiska: where would she start as a desktop activity, who could she email, what are
   the neighbouring towns, which cemeteries… are we really narrating an actionable story, or just reading?» The numbered method on the story page (story-engine.js `plan`)
   says HOW to research. This says WHERE and WHO, for THIS story: the registers to open first with what each costs, the archives to write to with the address the Atlas holds
   (and a draft in their language), the places next door, the cemeteries on the ground, what the place went through while the people were alive, and what each move left behind.

   WHAT IT WILL NOT DO. Everything here is computed on the device from files the Atlas already holds; nothing is sent anywhere. A line appears only when a file says it: an
   address only if Wikidata states one (data/provider-contacts.json), a cemetery only if OpenStreetMap or Wikidata lists one within reach, an event only if the place lies inside
   its mapped area in the years the story's people were alive. Where the Atlas holds nothing it SAYS SO (a "gap" line), because a silence we left unmarked reads as a silence
   in the record. Every item carries a one-line "why this one".

   THE ANCHOR. «They lived in X near Y»: the story reader takes the X nearest Y (story-engine.js nearResolve), and the plan starts there and says how sure that is. Only when
   the X shown is still more than 40 km from Y does the plan start from Y instead, and say so, rather than build a plan on the wrong village.

   THE REGION. A place can sit inside several rough region rings (Nova Gradiška is inside both Bosnia's and the Military Frontier's). The ring that names ANOTHER country is passed
   over when one that fits exists, because its era table would file a Slavonian family under the Bosnian state archive.

   Pure helpers, exported for the tests (module.exports); the page draws the result with textContent only. */
(function (root) {
  "use strict";
  var ACC = { free: 0, account: 1, index: 2, mixed: 3, paid: 4, catalogue: 5, onsite: 6, unsurveyed: 7 };
  var ACC_SAY = { free: "images you can read now, free", account: "images, free, once you have an account", index: "an index: it shows a record exists, not the page", mixed: "partly free, partly paid",
    paid: "behind a paywall", catalogue: "a catalogue card: you write for the paper", onsite: "on paper, in the building", unsurveyed: "what it costs has not been checked" };
  var TRAP = /filed under|trap|another|not (in|the)|elsewhere|nothing |no (parish |civil )?regist|destroyed|lost|never |instead of|rather than|registry|matični|gathered/i;
  var VICTIMS = /zrtv|žrtv|genocid|yadvashem|arolsen|jewishgen|shoah|victim/i;
  var BIRTHISH = /^(born|origin|lived|father-from|mother-from|family)$/;

  function hav(a, b, c, d) { var r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r, x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) * Math.sin(dn / 2); return 12742 * Math.asin(Math.sqrt(x)); }
  /* A COUNTRY'S FIRST STOPS: the sources that hold what a family search needs first (the censuses, civil registration, parish registers) before the ones that hold something else
     (a war, a newspaper, a folk collection, a faith's own library), from what each source says it holds; free before paid. A story that mentions war or service keeps the war sources. */
  var START_GOOD = /census|civil registration|civil records|vital records|births?,? (?:and )?(?:marriages|deaths)|baptism|parish regist|church (?:records|registers)|registers? of (?:births|baptisms)/i;
  var START_OFF = /military|army|pension|war memorial|war dead|folklore|placenames?|newspaper|huguenot|quaker|friends historical|jewish|famine|orphan|regiment|recruit|convict|electoral|directories|gazette|massacre|first nations|aboriginal/i;
  /* A source is the place's to offer if it stands within 150 km of it, or it stands in the country's seat: the city most of the country's national archives and libraries are in (Canberra,
     Dublin, Ottawa), because a national source serves everywhere. A state's or province's own index (Queensland's, Quebec's) is not offered for a place in another one. With no place
     point or no clear seat, nothing is ruled out. */
  function km(a, b, c, d) { var R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r, h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function seatOf(provs, cn) {
    var n = {}, best = "", top = 0, tie = false, named = "", ofNation = "";
    (provs || []).forEach(function (p) {
      if (!p || !/^national-(?:archive|library)$/.test(p.kind || "") || !p.at || !p.at.place) return;
      var c = String(p.at.place).split(",")[0].trim(); n[c] = (n[c] || 0) + 1;
      if (/national archives|national library|library and archives|archives nationales?|archivo nacional|arquivo nacional|bundesarchiv|rigsarkivet|riksarkivet|dr\u017eavni arhiv|archivio centrale/i.test(p.name || "")) {
        if (!named) named = c;
        if (!ofNation && cn && String(p.name).toLowerCase().indexOf(String(cn).toLowerCase().split(/[ ,(]/)[0]) > -1) ofNation = c;   /* «of Australia», «Canada»: named for the nation, not for a state */
      }
    });
    if (ofNation || named) return ofNation || named;
    Object.keys(n).forEach(function (c) { if (n[c] > top) { top = n[c]; best = c; tie = false; } else if (n[c] === top) tie = true; });
    return tie ? "" : best;
  }
  /* NEVER OPEN A PLAN AT A CATALOGUE DATED BEFORE THE EVENT (roadmap 2.3, 29 Dec 2026). A source whose OWN NAME states the years it covers («Knjiga boraca ..., 1941-1945», «Nati in Trentino (1815-1923)») is not offered for an event after them: an arrival in 1977
     is not in a register of 1941-45. Only a period the name itself states counts; a source that says nothing of its years is left in (that is not the same as covering them), and the year of the event is the story's, never guessed. */
  function endsBefore(name, year) {
    if (year == null) return false;
    var ends = [], re = /\b(1[0-9]{3}|20[0-2][0-9])\s*[-\u2013]\s*(1[0-9]{3}|20[0-2][0-9])\b/g, m;
    while ((m = re.exec(String(name || "")))) ends.push(Math.max(+m[1], +m[2]));
    var to = /\((?:up )?to (1[0-9]{3}|20[0-2][0-9])\)/gi;   /* «(to 1917)» */
    while ((m = to.exec(String(name || "")))) ends.push(+m[1]);
    return ends.length > 0 && Math.max.apply(null, ends) < year;
  }
  function starters(provs, soldier, max, place, cn, year) {
    var seat = seatOf(provs, cn);
    return (provs || []).filter(function (p) { return p && !endsBefore(p.name, year) && /index|aggregator|catalogue|national-archive/.test(p.kind || "") && ACC[p.access] != null && ACC[p.access] <= 3 && p.url && !VICTIMS.test(p.id + " " + p.name); })
      .filter(function (p) {
        if (!place || place.lat == null || !seat || !p.at || p.at.lat == null) return true;
        return km(place.lat, place.lon, p.at.lat, p.at.lon) <= 150 || String(p.at.place || "").split(",")[0].trim() === seat;
      })
      .map(function (p) { var txt = (p.name || "") + " " + (p.what || ""); return { p: p, score: (START_GOOD.test(txt) ? 4 : 0) + (p.kind === "national-archive" ? 1 : 0) - (START_OFF.test(txt) && !soldier ? 5 : 0) }; })
      .sort(function (a, b) { return b.score - a.score || ACC[a.p.access] - ACC[b.p.access]; }).filter(function (x, i) { return x.score > 0 || i < 2; }).slice(0, max || 3);
  }
  function startSay(p, cname) { var parts = String(p.what || "").split(/(?<=[.!?])\s+/), say = parts[0]; if (say && say.length < 70 && parts[1]) say += " " + parts[1]; return say ? clip(say, 220) : "A searchable " + (p.kind === "catalogue" ? "catalogue" : "index") + " for " + (cname || "the country") + ": it can show a record exists before you write anywhere."; }
  function clip(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function has(v) { return v != null && v !== ""; }
  function inRing(pt, ring) { var c = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) { var yi = ring[i][0], xi = ring[i][1], yj = ring[j][0], xj = ring[j][1]; if ((yi > pt[0]) !== (yj > pt[0]) && pt[1] < (xj - xi) * (pt[0] - yi) / (yj - yi) + xi) c = !c; } return c; }

  /* ---- burial grounds: only the one-degree squares around a place --------------------------------------------------------------------------------
     scripts/build-cemetery-cells.py cuts every ground the Atlas holds into public/cem/{osm|wd}/{lat}_{lon}.json (rows [lat, lon, name|null, id]) and lists the squares in
     cem/index.json. A square the index does not list holds nothing; a listed square that does not arrive is MISSING, and the plan then never says «there is none». */
  var CEM_KM = 15, CEM_NAMED = 10;
  function cellsFor(lat, lon, index) {
    var dLat = CEM_KM / 110.5, dLon = CEM_KM / (111.2 * Math.max(0.01, Math.cos(Math.min(89.9, Math.abs(lat) + dLat) * Math.PI / 180))), out = [];
    Object.keys((index && index.sources) || {}).forEach(function (src) {
      var s = index.sources[src], seen = Object.create(null);
      for (var y = Math.floor(lat - dLat); y <= Math.floor(lat + dLat); y++) for (var x = Math.floor(lon - dLon); x <= Math.floor(lon + dLon); x++) {
        var key = y + "_" + (((x + 180) % 360 + 360) % 360 - 180);   /* across the date line */
        if (seen[key] || !(s.cells || {})[key]) continue;
        seen[key] = 1;
        for (var i = 0, n = (s.parts || {})[key] || 1; i < n; i++) out.push({ src: src, path: "cem/" + src + "/" + key + (i ? "-" + i : "") + ".json" });
      }
    });
    return out;
  }
  /* `get(path)` resolves to the parsed file, or null when it did not arrive. */
  function cemeteriesFrom(index, files, docs) {
    var o = { osm: [], wd: [], missing: 0, regions: (((index.sources || {}).osm) || {}).regions || 0 };
    files.forEach(function (f, i) {
      var d = docs[i];
      if (!d || !d.rows) { o.missing++; return; }
      d.rows.forEach(function (r) { var c = { y: r[0], x: r[1], n: r[2] || "" }; c[f.src === "wd" ? "q" : "id"] = r[3]; (o[f.src] || (o[f.src] = [])).push(c); });
    });
    return o;
  }
  function loadCemeteries(lat, lon, get) {
    return Promise.resolve(get("cem/index.json")).then(function (index) {
      if (!index || !index.sources) return { failed: true };
      var files = cellsFor(lat, lon, index);
      return Promise.all(files.map(function (f) { return get(f.path); })).then(function (docs) { return cemeteriesFrom(index, files, docs); });
    });
  }

  /* ---- the years the story's people were alive ----------------------------------------------------------------------------------------------- */
  function yearsOf(g) {
    var f = (g && g.facts) || {}, ys = [];
    function add(y) { if (typeof y === "number" && y > 1000 && y < 2100) ys.push(y); }
    add(f.born); add(f.endYear);
    (f.route || []).forEach(function (r) { add(r.year); });
    (f.kin || []).forEach(function (k) { (k.stops || []).forEach(function (s) { add(s.year); }); });
    ((g && g.people) || []).forEach(function (p) { (p.events || []).forEach(function (e) { add(e.year); }); add(p.born); });
    if (!ys.length) return null;
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
    if (hi - lo < 1 && typeof f.born === "number") hi = lo + 75;
    return { lo: lo, hi: hi, from: lo - 30 };   /* a generation before the earliest year: the parents' marriage, the grandparents' births */
  }

  /* ---- which place the plan starts from ------------------------------------------------------------------------------------------------------ */
  function anchorOf(g) {
    var f = (g && g.facts) || {}, route = (f.route || []).filter(function (x) { return x && x.info; }), home = null;
    for (var i = 0; i < route.length; i++) if (BIRTHISH.test(route[i].role || "")) { home = route[i]; break; }
    if (!home) home = route[0] || null;
    if (!home) { (f.kin || []).forEach(function (k) { if (!home) (k.stops || []).forEach(function (s) { if (!home && s.info && BIRTHISH.test(s.role || "")) home = s; }); }); }
    if (!home) { (f.kin || []).forEach(function (k) { if (!home) (k.stops || []).forEach(function (s) { if (!home && s.info) home = s; }); }); }
    if (!home) return null;
    var info = home.info, note = null, told = null, village = null;
    /* the engine's own record of an «X near Y» choice, when it made one (several places of the name, or none close) */
    var nd = (f.near || []).filter(function (n) { return info.row && n.pick === info.row.i; })[0], by = home.nearInfo || (nd && nd.anchor);
    if (by && by.lat != null && info.lat != null) {
      var d = hav(info.lat, info.lon, by.lat, by.lon), km = Math.max(1, Math.round(d)) + " km";
      var unsure = nd && nd.level !== "clear" ? " Not certain which " + bare(info.name) + " is meant: check the others on its place card before you write to anyone." : "";
      if (nd && nd.byReader) note = "You chose " + info.name + ", " + km + " from " + by.name + ", so the plan starts there.";
      else if (d > 40) { told = info; info = by; note = "The story puts " + told.name + " near " + info.name + ", but the " + told.name + " shown is " + km + " away, so the plan starts from " + info.name + ". Check the parish before you trust either."; }
      /* a village the Atlas places beside the town but holds no books for: the desk work starts from the town, the burial grounds from the village */
      else if (!(info.cols || []).length && (by.cols || []).length) { village = info; info = by; note = bare(village.name) + " is " + km + " from " + info.name + ". The Atlas lists no books for " + bare(village.name) + " itself, so the plan starts from " + info.name + ": ask which parish and which registry office served " + bare(village.name) + "." + unsure; }
      else if (nd) note = nd.level === "clear" ? "The plan starts from the " + bare(info.name) + " that is " + km + " from " + by.name + ", because the story says near. The others are set aside on its place card."
        : "The plan starts from the " + bare(info.name) + " " + km + " from " + by.name + "." + unsure;
    }
    /* the namesakes are of the place first told: once «near» has settled it, or the plan starts elsewhere, they say nothing about the starting place */
    return { info: info, stop: home, note: note, told: told, village: village, alts: told || village || home.nearInfo || nd ? [] : (home.alts || []).filter(function (a) { return a && a.n; }) };
  }

  /* «Drežnik (Nova Gradiška)» without the shelf's bracket, for a sentence that already names the town */
  function bare(n) { return String(n || "").replace(/\s*\([^)]*\)\s*$/, ""); }

  function pickRegion(info, regionsDoc, countries) {
    var cur = info && info.region || null;
    if (!info || info.lat == null || !regionsDoc || !regionsDoc.regions) return cur;
    var cn = String((countries || {})[info.cc] || info.countryName || "").toLowerCase(), others = Object.keys(countries || {}).filter(function (k) { return k !== info.cc; })
      .map(function (k) { return String(countries[k]).toLowerCase().replace(/\./g, ""); }).filter(function (n) { return n.length > 3 && n !== cn; });
    function score(r) { var l = (r.label + " " + (r.sub || "")).toLowerCase(); return cn && l.indexOf(cn) > -1 ? 2 : others.some(function (o) { return l.indexOf(o) > -1; }) ? -3 : 0; }
    var cands = regionsDoc.regions.filter(function (r) { return r.ring && inRing([info.lat, info.lon], r.ring); });
    if (cur && cands.every(function (r) { return r.id !== cur.id; })) cands.push(regionsDoc.regions.filter(function (r) { return r.id === cur.id; })[0] || cur);
    if (!cands.length) return cur;
    var best = cands.slice().sort(function (a, b) { return score(b) - score(a) || (cur && b.id === cur.id ? 1 : 0) - (cur && a.id === cur.id ? 1 : 0); })[0];
    return cur && score(cur) >= score(best) ? cur : best;
  }

  /* ---- who held the paper, in the year ------------------------------------------------------------------------------------------------------- */
  function erasFor(region, win) {
    if (!region || !region.eras) return [];
    return region.eras.filter(function (e) { return win ? (e.to > win.from && e.from <= win.hi) : false; });
  }

  var LANG = { HR: "hr", BA: "hr", SI: "sl", IT: "it", AT: "de", DE: "de", CH: "de", ES: "es", AR: "es", UY: "es", CL: "es", MX: "es", PL: "pl", CZ: "cs", HU: "hu", FR: "fr", PT: "pt", BR: "pt" };
  var LNAME = { en: "English", hr: "Croatian", sl: "Slovenian", it: "Italian", de: "German", es: "Spanish", pl: "Polish", cs: "Czech", hu: "Hungarian", fr: "French", pt: "Portuguese" };
  /* One plain request, in the archive's language: what the writer is looking for, the place and the years, and the two questions an archive can answer in a line. */
  var DRAFT = {
    en: function (p, s, y) { return "Dear Sir or Madam, I am researching my family from " + p + ". I am looking for records of the " + (s || "family") + " family" + (y ? " around " + y : "") + ". Could you tell me whether you hold the parish or civil registers for " + p + " for those years, and how I can consult them or ask for a search? Thank you."; },
    hr: function (p, s, y) { return "Poštovani, istražujem svoju obitelj iz mjesta " + p + ". Tražim zapise o obitelji " + (s || "") + (y ? " oko " + y + ". godine" : "") + ". Možete li mi reći čuvate li matične knjige za " + p + " za te godine i kako ih mogu pregledati ili zatražiti pretragu? Hvala unaprijed."; },
    sl: function (p, s, y) { return "Spoštovani, raziskujem svojo družino iz kraja " + p + ". Iščem zapise o družini " + (s || "") + (y ? " okoli leta " + y : "") + ". Ali hranite matične knjige za " + p + " za ta leta in kako jih lahko pregledam ali naročim iskanje? Hvala."; },
    it: function (p, s, y) { return "Gentili Signori, sto ricostruendo la storia della mia famiglia di " + p + ". Cerco atti della famiglia " + (s || "") + (y ? " intorno al " + y : "") + ". Potete dirmi se conservate i registri parrocchiali o di stato civile di " + p + " per quegli anni e come posso consultarli o richiedere una ricerca? Grazie."; },
    de: function (p, s, y) { return "Sehr geehrte Damen und Herren, ich erforsche meine Familie aus " + p + ". Ich suche Einträge zur Familie " + (s || "") + (y ? " um das Jahr " + y : "") + ". Können Sie mir mitteilen, ob Sie die Kirchenbücher oder Standesregister für " + p + " aus diesen Jahren verwahren und wie ich sie einsehen oder eine Recherche beauftragen kann? Vielen Dank."; },
    es: function (p, s, y) { return "Estimados señores: estoy investigando a mi familia de " + p + ". Busco registros de la familia " + (s || "") + (y ? " hacia el año " + y : "") + ". ¿Podrían decirme si conservan los registros parroquiales o civiles de " + p + " de esos años y cómo puedo consultarlos o solicitar una búsqueda? Muchas gracias."; },
    pl: function (p, s, y) { return "Szanowni Państwo, badam historię mojej rodziny z miejscowości " + p + ". Szukam zapisów dotyczących rodziny " + (s || "") + (y ? " około roku " + y : "") + ". Czy przechowują Państwo księgi metrykalne dla " + p + " z tych lat i jak mogę je przejrzeć lub zlecić kwerendę? Dziękuję."; },
    cs: function (p, s, y) { return "Vážení, zkoumám historii své rodiny z obce " + p + ". Hledám zápisy o rodině " + (s || "") + (y ? " kolem roku " + y : "") + ". Uchováváte matriky obce " + p + " z těchto let a jak do nich mohu nahlédnout nebo požádat o rešerši? Děkuji."; },
    hu: function (p, s, y) { return "Tisztelt Hölgyem/Uram! A családom történetét kutatom, " + p + " településről. A " + (s || "") + " család bejegyzéseit keresem" + (y ? " " + y + " körül" : "") + ". Meg tudják mondani, őrzik-e " + p + " anyakönyveit ezekből az évekből, és hogyan tekinthetem meg őket, vagy kérhetek kutatást? Köszönöm."; },
    fr: function (p, s, y) { return "Madame, Monsieur, je recherche l'histoire de ma famille de " + p + ". Je cherche des actes de la famille " + (s || "") + (y ? " vers " + y : "") + ". Pourriez-vous m'indiquer si vous conservez les registres paroissiaux ou d'état civil de " + p + " pour ces années et comment les consulter ou demander une recherche ? Merci."; },
    pt: function (p, s, y) { return "Prezados senhores, estou pesquisando a história da minha família de " + p + ". Procuro registros da família " + (s || "") + (y ? " por volta de " + y : "") + ". Poderiam informar se guardam os registros paroquiais ou civis de " + p + " desses anos e como posso consultá-los ou solicitar uma busca? Obrigado(a)."; }
  };
  function draft(cc, place, surname, year) { var l = LANG[cc] || "en"; return { lang: l, language: LNAME[l], text: DRAFT[l](place, surname, year) }; }

  /* What each kind of move leaves on paper, by where it ends. General knowledge of the kinds of record, never a claim that one exists for this family. */
  var MOVE_RECORDS = {
    US: ["a ship or border arrival record", "naturalisation papers", "the US census (every ten years)"], CA: ["an arrival or border-crossing record", "naturalisation papers", "the Canadian census"],
    AU: ["an inward passenger list", "naturalisation papers (National Archives of Australia)"], NZ: ["an inward passenger list", "naturalisation papers"],
    AR: ["an arrival register at the port (Buenos Aires)", "the civil registry where they settled"], UY: ["an arrival register at the port", "the civil registry where they settled"],
    BR: ["an immigrant hostel or arrival register", "the civil registry where they settled"], CL: ["an arrival record", "the civil registry where they settled"],
    GB: ["an alien registration or naturalisation file", "the census"], IE: ["the census", "civil registration"], ZA: ["an arrival record", "the civil registry"]
  };
  var MOVE_DEFAULT = ["a marriage or birth record in the new place, which usually names birthplace and parents", "residence registration, where the country kept one"];

  /* the archive or index to open first for a country: a national archive before a catalogue before an index; never a memorial or a victims' database */
  var KINDRANK = { "national-archive": 0, catalogue: 1, index: 2, "regional-archive": 3 };
  function destSource(info) {
    return (info.provs || []).filter(function (p) { return p && p.url && KINDRANK[p.kind] != null && !VICTIMS.test(p.id + " " + p.name); })
      .sort(function (a, b) { return KINDRANK[a.kind] - KINDRANK[b.kind] || (ACC[a.access] != null ? ACC[a.access] : 8) - (ACC[b.access] != null ? ACC[b.access] : 8); })[0] || null;
  }

  /* the burial grounds within reach: the named ones nearest first, then one line for those with no name. `cem` is {osm, wd, missing, regions}, {pending} or {failed}. */
  function ground(cem, info, item) {
    var graves = "Graves are found through the parish and the municipality that runs the ground; volunteer indexes such as Find a Grave and BillionGraves may list names.", find = "https://www.findagrave.com/cemetery";
    if (!cem || cem.pending) return [item("Looking for burial grounds near " + info.name, "The cemetery lists for this part of the map are still loading.", { gap: true })];
    if (cem.failed || info.lat == null) return [item("The cemetery lists were not loaded", "So the plan cannot say what lies near " + info.name + ". Reload the page to try again.", { gap: true, detail: graves, href: find })];
    var all = (cem.osm || []).map(function (c) { return { n: c.n, y: c.y, x: c.x, src: "OpenStreetMap", href: "https://www.openstreetmap.org/" + (String(c.id).charAt(0) === "w" ? "way/" : String(c.id).charAt(0) === "r" ? "relation/" : "node/") + String(c.id).slice(1) }; })
      .concat((cem.wd || []).map(function (c) { return { n: c.n, y: c.y, x: c.x, src: "Wikidata", href: "https://www.wikidata.org/wiki/" + c.q }; }))
      .map(function (c) { c.km = hav(info.lat, info.lon, c.y, c.x); return c; }).filter(function (c) { return c.km <= CEM_KM; }).sort(function (a, b) { return a.km - b.km; });
    function far(km) { return km < 1 ? "less than 1 km" : Math.round(km) + " km"; }
    var named = [], bare = [];
    all.forEach(function (c) { if (c.n && !named.some(function (s) { return s.n.toLowerCase() === c.n.toLowerCase() && hav(s.y, s.x, c.y, c.x) < 1; })) named.push(c); });
    /* every unnamed ground the map holds is counted; only the other source's point on the same spot is the same ground */
    all.forEach(function (c) { if (!c.n && !all.some(function (o) { return o.src === "OpenStreetMap" && c.src !== o.src && hav(o.y, o.x, c.y, c.x) < 0.15; })) bare.push(c); });
    var gr = named.slice(0, CEM_NAMED).map(function (c) {
      return item(c.n, "A named burial ground " + far(c.km) + " from " + info.name + ", listed by " + c.src + ".", { href: c.href, tag: (c.km < 1 ? "<1" : Math.round(c.km)) + " km" });
    });
    var map = "https://www.openstreetmap.org/#map=12/" + info.lat.toFixed(4) + "/" + info.lon.toFixed(4);
    if (named.length > CEM_NAMED) gr.push(item((named.length - CEM_NAMED) + " more named burial grounds within " + CEM_KM + " km", "Only the " + CEM_NAMED + " nearest are listed here; the map shows the ground around " + info.name + ".", { href: map }));
    if (bare.length) gr.push(item(bare.length + (named.length ? " more" : "") + " burial ground" + (bare.length === 1 ? "" : "s") + " with no name on the map, nearest " + far(bare[0].km),
      "Within " + CEM_KM + " km of " + info.name + ". A small village ground is often mapped without a name; the link opens the nearest one.", { href: bare[0].href }));
    var covers = "The Atlas gathered burial grounds only inside " + (cem.regions ? cem.regions + " of its record regions" : "some of its record regions");
    if (cem.missing) gr.push(item("Some of the cemetery lists did not load", gr.length ? "This list may be short. Reload the page to try again." : "So the plan cannot say what lies near " + info.name + ". Reload the page to try again.", { gap: true, detail: graves, href: find }));
    else if (!gr.length) gr.push(item("The Atlas lists no burial ground within " + CEM_KM + " km of " + info.name, covers + ", from OpenStreetMap and Wikidata, so this is not proof there is none.", { gap: true, detail: graves, href: find }));
    if (all.length) gr.push(item("What these lists cannot tell you", covers + "; positions are unchecked, and nothing here says who is buried where.", { gap: true, detail: graves }));
    return gr;
  }

  /* How far an address is checked, said beside it. */
  var STATE_SAY = { answered: "has replied before", delivered: "a letter has reached it", listed: "published by the institution", unverified: "unconfirmed: check its own page first", wikidata: "from Wikidata: check it is current" };
  function contactLinks(a) {
    var l = [];
    if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(a.email || "")) l.push({ t: "Email", href: "mailto:" + a.email });
    if (/^https?:\/\//.test(a.form || "")) l.push({ t: "Contact form", href: a.form });
    var tel = String(a.tel || "").replace(/\(0\)/, "").replace(/[^\d+]/g, "");
    if (/^\+\d{7,}$/.test(tel)) l.push({ t: "Call", href: "tel:" + tel });
    return l;
  }
  function fold(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }

  /* ---- what to look for next, person by person ------------------------------------------------------------------------------------------------
     David: the page should draw complete recommendations by itself. For each person the story names: the record to look for, the years (estimated from what is told),
     the place, the book the Atlas lists for it or a plain «none», ordered by what is most likely to answer the question. Nothing about access or holdings is said
     beyond what is cited: Croatia's church registers (State Archives in Varaždin), the marriage note in a baptism register (decree Ne temere, 1907, IX), the later
     notes in Croatia's birth registers (State Registers Act, art. 9) and who may inspect them (art. 44, as amended). */
  var HR_ACT_NOW = "https://www.zakon.hr/z/603/zakon-o-drzavnim-maticama";   /* the consolidated text: art. 44 was amended in 2013 */
  /* WHAT A TOLD FAITH CHANGES (the classes come from story-engine.js `faithOf`; the words live only there). One plain line each, and a provider id only where the Atlas's list holds
     a source for that faith that fits the place; no provider, no link. The 1907 decree «Ne temere» is shown only when no faith is told, or a Catholic one (see `margin`). */
  var FAITH_GUIDE = {
    protestant: { name: "Protestant (Lutheran or Reformed)", say: "Protestant congregations kept their own church books of baptisms, marriages and burials, apart from the Catholic parish’s, so look for the congregation’s own register and check which confession each book listed here is for.", prov: function (cc) { return cc === "DE" ? "archion" : ""; } },
    jewish: { name: "Jewish", say: "Jewish communities kept their own registers of births, marriages and deaths, usually apart from the church parish’s, so look for the community’s own book (and its burial register) rather than the parish book.", prov: function () { return "jewishgen"; } },
    muslim: { name: "Muslim", say: "Muslim communities kept their own records, usually not in the Catholic or Orthodox parish books, so look for the community’s own register (the mosque or the Islamic community) and, from the years the state registered births, the civil register.", prov: null },
    anglican: { name: "Anglican", say: "Anglican (Church of England) parishes kept their own parish registers of baptisms, marriages and burials: look for the Anglican parish register, not a Catholic one.", prov: null }
  };
  var NE_TEMERE = "https://www.ewtn.com/catholicism/library/decree-on-betrothal-and-marriage-29493", HR_ACT = "https://narodne-novine.nn.hr/clanci/sluzbeni/1993_10_96_1878.html", HR_CHURCH = "https://dav.hr/gradanske-maticne-knjige/";
  var KIND_WORD = { b: "birth or baptism", m: "marriage", d: "death or burial" };
  var NO_LIVING = "Do not post the names or details of anyone who may be alive.";

  function spansPlain(c, kind) { return (c.kinds || []).indexOf(kind) > -1 && typeof c.from === "number" ? [[c.from, c.to || c.from]] : []; }
  function covering(info, kind, w, spansOf) {
    return ((info && info.cols) || []).filter(Boolean).map(function (c) {
      var lo = null, hi = null, over = 0;
      (spansOf || spansPlain)(c, kind).forEach(function (x) { var a = Math.max(w[0], x[0]), b = Math.min(w[1], x[1]); if (b >= a) { over += b - a + 1; lo = lo == null ? a : Math.min(lo, a); hi = hi == null ? b : Math.max(hi, b); } });
      return { c: c, over: over, lo: lo, hi: hi };
    }).filter(function (x) { return x.over > 0; }).sort(function (a, b) { return b.over - a.over || a.lo - b.lo; });
  }
  function yrs(w) { return w[0] === w[1] ? String(w[0]) : w[0] + "–" + w[1]; }
  /* «Covers births 1850–1854 and marriages 1850–1860, inside the years of your story», read kind by kind; null where the book states no kind. */
  function insideSay(c, win, spansOf) {
    var kinds = (c.kinds || []).filter(function (k) { return KIND_PLURAL[k]; });
    if (!kinds.length) return null;
    var has = [], not = [];
    kinds.forEach(function (k) {
      var h = covering({ cols: [c] }, k, [win.from, win.hi], spansOf)[0];
      if (h) has.push([yrs([h.lo, h.hi]), KIND_PLURAL[k]]); else not.push(KIND_PLURAL[k]);
    });
    if (!has.length) return "Its title shows no " + not.join(" or ") + " in the years of your story.";
    var same = has.every(function (x) { return x[0] === has[0][0]; });
    return "Covers " + (same ? has[0][0] + (has.length > 1 || not.length ? " for " + has.map(function (x) { return x[1]; }).join(" and ") : "") : has.map(function (x) { return x[0] + " for " + x[1]; }).join(", ")) + ", inside the years of your story." + (not.length ? " It has no " + not.join(" or ") + " of those years." : "");
  }
  var KIND_PLURAL = { b: "births", m: "marriages", d: "deaths" };
  /* The book for one kind and window at the place, else the plain «none», where its books stop, and the neighbouring places that have one. */
  function bookSay(info, kind, w, spansOf, neighbours) {
    var hit = covering(info, kind, w, spansOf);
    if (hit.length) {
      var h = hit[0];
      return { found: true, href: h.c.url || info.href, title: h.c.title ? String(h.c.title).replace(/\s+/g, " ").trim() : "", text: "The Atlas lists " + (h.c.title ? "the book “" + String(h.c.title).replace(/\s+/g, " ").trim() + "”" : "a register") + (h.lo > w[0] || h.hi < w[1] ? " (it has only " + yrs([h.lo, h.hi]) + " of those years)" : "") + (hit.length > 1 ? ", and " + (hit.length - 1) + " more" : "") + "." };
    }
    var all = covering(info, kind, [0, 2100], spansOf), last = all.length ? Math.max.apply(null, all.map(function (x) { return x.hi; })) : null, first = all.length ? Math.min.apply(null, all.map(function (x) { return x.lo; })) : null;
    var near = (neighbours || (info && info.neigh) || []).filter(function (n) { return covering(n.info, kind, w, spansOf).length; }).slice(0, 3).map(function (n) { return n.info.name + " (" + Math.max(1, Math.round(n.km)) + " km)"; });
    return { found: false, href: "", near: near, text: "The Atlas lists no " + KIND_WORD[kind] + " book of " + info.name + " for " + yrs(w) + (last != null && last < w[0] ? " (they stop in " + last + ")" : first != null && first > w[1] ? " (they begin in " + first + ")" : "") + ". " +
      (near.length ? "Neighbouring places with one for those years: " + near.join(", ") + ". A neighbour’s book is a lead, not proof the family used it." : "It lists none for the neighbouring places either.") };
  }

  /* When a birth or a wedding is TOLD: a year, or a decade in words («born likely in the 1900s», «Married late 1920s»). {w:[from,to], say, exact} or null. */
  var DECADE = /^(Born|Married)\b.*?\b(?:(early|mid|late) )?(\d{3}0)s$/;
  function toldWhen(p, type) {
    var word = type === "born" ? "Born" : "Married", ev = (p && p.events) || [], i, e, m;
    for (i = 0; i < ev.length; i++) { e = ev[i]; if (e.type === type && e.year != null) return { w: e.approx ? [e.year - 2, e.year + 2] : [e.year, e.year], say: type + (e.approx ? " about " : " in ") + e.year, exact: !e.approx }; }
    for (i = 0; i < ev.length; i++) {
      m = ev[i].type === "told" ? DECADE.exec(ev[i].text) : null;
      if (m && m[1] === word) { var part = { early: [0, 3], mid: [3, 6], late: [6, 9] }[m[2]] || [0, 9]; return { w: [Number(m[3]) + part[0], Number(m[3]) + part[1]], say: ev[i].text.charAt(0).toLowerCase() + ev[i].text.slice(1), exact: false, decade: true }; }
    }
    return null;
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  /* ---- a life told abroad: which record answers, and who holds it -------------------------------------------------------------------------------
     Every sentence here about a law, a diocese or an archive's holdings was read on the page it links (26 Nov 2026). Where nothing was read, the line is a
     QUESTION to put to the holder, and says the Atlas has not confirmed it. General rules by country and year only: never a claim that an entry exists. */
  var SRC = {
    brReg: { t: "Source: Brazil, Decree 9886 of 1888 (civil registration)", href: "https://www2.camara.leg.br/legin/fed/decret/1824-1899/decreto-9886-7-marco-1888-542304-publicacaooriginal-50566-pe.html" },
    brStart: { t: "Source: Decree 10044 (in force 1 January 1889)", href: "https://www2.camara.leg.br/legin/fed/decret/1824-1899/decreto-10044-22-setembro-1888-542833-publicacaooriginal-52347-pe.html" },
    brMar: { t: "Source: Decree 181 of 1890 (civil marriage)", href: "https://www2.camara.leg.br/legin/fed/decret/1824-1899/decreto-181-24-janeiro-1890-507282-publicacaooriginal-1-pe.html" },
    cuiaba: { t: "Source: Diocese of Cuiabá (Catholic Encyclopedia)", href: "https://www.newadvent.org/cathen/04580b.htm" },
    corumba: { t: "Source: Diocese of Corumbá, 1910", href: "https://catholic-hierarchy.org/diocese/dcoru.html" },
    trent: { t: "Source: Council of Trent, session 24, chapter 7", href: "https://history.hanover.edu/texts/trent/ct24.html" },
    uyReg: { t: "Source: gub.uy, civil entries from 1879 (Maldonado)", href: "https://www.gub.uy/tramites/partidas-nacimiento-defuncion-matrimonio-solicitud-testimonios-registro-civil-maldonado" },
    uyArr: { t: "Ask Uruguay’s national archive for an arrival search", href: "https://www.gub.uy/tramites/informacion-ingreso-inmigrantes" },
    arArr: { t: "Argentina’s national archive: arrivals search", href: "https://www.argentina.gob.ar/interior/archivo-general-de-la-nacion/consulta-de-antecedentes-migratorios" },
    pyHist: { t: "Paraguay’s national archive, historical section", href: "https://historia.archivonacional.gov.py/index.php/?sf_culture=es" },
    pyPass: { t: "Example: port captain’s passports, 1862–1864", href: "https://historia.archivonacional.gov.py/index.php/pasaportes-expedidos-por-el-capitan-del-puerto-de-asuncion" },
    navy: { t: "Source: Austrian State Archives, navy personnel", href: "https://www.statearchives.gv.at/tasks-and-organisation/kriegsarchiv-information-in-brief/tips-for-researchers1/Researching-in-the-Kriegsarchiv/I-am-looking-for-a-naval-officer-or-a-sailor-of-the-Imperial-Royal-or-Imperial-and-Royal-Austro-Hungarian-Navy.html" }
  };
  var OVERSEAS = /^(US|CA|MX|CU|AR|UY|PY|BR|BO|CL|PE|EC|CO|VE|AU|NZ|ZA)$/;
  var READ_FOR = { b: "Read it for the parents’ names, ages and birthplaces.", m: "Read it for birthplaces, parents’ names and witnesses.", d: "Read it for birthplace, parents, spouse and children." };
  /* what to open for one event ("b" birth or baptism, "m" marriage, "d" death) in a country, in a year (null: not told) */
  function abroadSay(cc, kind, year, matoGrosso) {
    var t = [], l = [], church = false;
    function pre() { t.push("Ask the diocese whether a file made before the wedding survives. A foreigner’s proof of baptism might be in it; the Atlas has not confirmed that."); t.push("The Council of Trent told priests to inquire, and get the bishop’s leave, before marrying people with no settled home."); l.push(SRC.trent); }
    if (cc === "BR") {
      if (kind === "m") {
        if (year == null || year >= 1890) { t.push("A civil marriage entry was to give each side’s parentage and birthplace (1888 decree, art. 70); the civil marriage law was in force from 24 May 1890."); l.push(SRC.brReg, SRC.brMar); }
        if (year != null && year <= 1890) { church = true; t.push("Before 24 May 1890 the civil marriage law was not in force: look for the church marriage in the parish register" + (year >= 1889 ? ", and in the civil registry too" : "") + "."); pre(); if (year < 1890) l.unshift(SRC.brMar); }
      } else if (year != null && year < 1889) { church = true; t.push("Civil registration was in force everywhere in Brazil only from 1 January 1889: look first in the parish " + (kind === "d" ? "burial" : "baptism") + " register."); l.push(SRC.brStart); }
      else {
        t.push(kind === "d" ? "Brazil’s 1888 decree made a civil death entry give the birthplace, spouse, parents’ names and birthplace, and children (art. 77)." : "Brazil’s 1888 decree made a civil birth entry give the parents’ names and birthplace, where they married, and the grandparents’ names (art. 58).");
        t.push("It was in force everywhere from 1 January 1889: ask the registry office (cartório) of the place."); l.push(SRC.brReg, SRC.brStart);
      }
      if (matoGrosso && (church || year == null) && (year == null || year < 1910)) { t.push((matoGrosso === "town" ? "The town was then in Mato Grosso" : "If the town was then in Mato Grosso") + ": the Diocese of Cuiabá covered that province until Corumbá became a diocese on 10 March 1910; ask both who holds the older papers."); l.push(SRC.cuiaba, SRC.corumba); }
    } else if (cc === "UY") {
      if (year == null || year >= 1879) { t.push("Uruguay’s civil registry issues birth, marriage and death entries from 1879, department by department: ask the registry of the department where it happened."); l.push(SRC.uyReg); }
      if (year != null && year <= 1879) { t.push((year < 1879 ? "This is before 1879, the first year of the civil entries Uruguay’s registry issues" : "1879 is the first of those civil years") + ": look in the Catholic parish register of the place too."); if (year < 1879) l.push(SRC.uyReg); if (kind === "m") pre(); }
    } else if (cc === "AR") { t.push("Ask the civil registry of the province from which year it holds entries; before that, look in the parish register."); if (kind === "m") pre(); }
    else { t.push("Ask for both the civil entry and the parish register of the place: the Atlas has not checked here when civil registration began."); }
    return { text: t.join(" "), links: l.slice(0, 5) };
  }
  /* the papers of getting there, for a country across the sea; `by` is the first year the story has them there */
  function arrivalSay(cc, by, austrian) {
    var t = [], l = [];
    if (cc === "UY") { t.push("Uruguay’s national archive searches its databases of arrivals from overseas, 1829–1872, on a free request with name, nationality and rough date. It does not hold every arrival."); if (by > 1872) t.push("The story first has them there by " + by + ": ask if they may have come by 1872. For later, ask the archive where to look."); l.push(SRC.uyArr); }
    else if (cc === "AR") { t.push("Argentina’s national archive offers a search of arrivals at the port of Buenos Aires, 1882–1937."); t.push(by != null && by < 1882 ? "The story has them there by " + by + ", before it begins." : "It is that port only: they may have come another way."); l.push(SRC.arArr); }
    else if (cc === "PY") { t.push("Paraguay’s national archive says its historical section holds documents only up to 1870, port captain’s passports among them."); if (by == null || by > 1870) t.push("For a later arrival, ask the archive which office holds the papers."); l.push(SRC.pyHist, SRC.pyPass); }
    else t.push("Ask that country’s national and regional archives for arrival lists, immigrant hostel books and foreigners’ registers: the Atlas has not confirmed which survive for these years.");
    if (cc === "PY" && by != null && by <= 1890) { t.push("If they came up the river from the sea, ask at its mouth too: Uruguay’s national archive searches overseas arrivals of 1829–1872."); l.push(SRC.uyArr); }
    if (austrian) t.push("The home place was then under Austria: try Austrian as the nationality too.");
    return { text: t.join(" "), links: l };
  }

  /* WHO HOLDS A BIRTH, MARRIAGE OR DEATH: in these countries the state or territory registry (a county office for older US entries) holds the civil record, not the national archive that the nearest-archive line would name. Plain generic wording; no address is invented. */
  function vitalLine(kind, info) {
    var cc = info && info.cc; if (!/^[bmd]$/.test(kind || "")) return "";
    var at = info && info.name ? " for " + bare(info.name) : "";
    if (cc === "US") return "the state or county vital-records office" + at + ".";
    if (cc === "AU") return "the state or territory registry of births, deaths and marriages" + at + ".";
    if (/^(?:CA|NZ|GB|IE)$/.test(cc || "")) return "the civil registration office (births, deaths and marriages)" + at + ".";
    return "";
  }
  /* WHERE THE PERSON'S CARD SAYS THEY WERE: the place a birth is told in, else the place told of them, with the word the story gave it ("family came from Knin" is not "born in Knin") */
  function leadPlace(self) {
    var b = ((self && self.events) || []).filter(function (e) { return e.type === "born" && e.place; })[0];
    if (b) return "in " + bare(b.place);
    if (!self || !self.place) return "";
    var said = self.placeSaid || "";
    return (said === "from" ? "from " : said === "died" ? "died in " : "in ") + bare(self.place);
  }
  /* WHERE TO GO FOR ONE EVENT. David (23 Dec 2026), on «Birth or baptism entry · 1901 · In the parish of Ireland … Who to ask: the civil registration office», with nothing to click: a card
     that tells a person what to look for must also say ONE place to go, as a link that opens. So every birth, marriage, death and arrival step carries `go`: {t, href, say, atlas, more[]}.
     The Atlas's own book comes first where it holds one that fits the years; otherwise the first-stop source for that country and kind of event (STOPS, each read on its own page and
     already in the Atlas's provider list, or a registry's own page); with neither, the country's first-stop providers; and last, the Atlas's page for the place. Never nothing, and never a
     source for a year it does not hold (`from`/`to`). A country's state registry is chosen only when the place is inside that state (stateOf). Pure; no person goes in. */
  function S(t, href, kinds, say, o) { o = o || {}; return { t: t, href: href, kinds: kinds, say: say, from: o.from || {}, to: o.to == null ? null : o.to, state: o.state || "", pid: o.pid || "" }; }
  var STOPS = {
    IE: [
      S("IrishGenealogy.ie: civil records", "https://www.irishgenealogy.ie/", "bmd", "Civil registers of births, marriages and deaths on screen, free, and some church records. The newest years are held back by law. Search the surname and the year.", { from: { b: 1864, m: 1845, d: 1864 } }),
      S("National Library of Ireland: Catholic parish registers", "https://registers.nli.ie/", "bmd", "The surviving Catholic parish registers, photographed and free: baptisms, marriages and burials. Check the parish and the years on its list.", { to: 1880 }),
      S("National Archives of Ireland: the census", "https://nationalarchives.ie/collections/search-the-census/", "bm", "The Irish censuses, free and by name: who was in the house on census night, with ages and birthplaces.", { to: 1911 , pid: "nai-ie" })
    ],
    AU: [
      S("Queensland Historical BDM Index", "https://www.familyhistory.bdm.qld.gov.au/", "bmd", "Queensland's historical births, deaths and marriages index: search the name to see whether an entry exists, then ask the registry for the certificate.", { state: "QLD" }),
      S("NSW Births, Deaths and Marriages: family history", "https://familyhistory.bdm.nsw.gov.au/", "bmd", "New South Wales's historical index of births, deaths and marriages: search the name, then ask the registry for the certificate.", { state: "NSW" }),
      S("Births, Deaths and Marriages Victoria", "https://www.bdm.vic.gov.au/", "bmd", "Victoria's registry, with its family-history search of births, deaths and marriages.", { state: "VIC" }),
      S("National Archives of Australia: RecordSearch", "https://recordsearch.naa.gov.au/", "a", "Immigration and naturalisation files, service records and alien registration: search the name."),
      S("Trove: Australian newspapers", "https://trove.nla.gov.au/search/newspapers", "da", "The National Library's newspapers, free: notices of deaths, marriages and arrivals often name the family and where they came from.", { pid: "trove" })
    ],
    US: [
      S("Texas Department of State Health Services: vital statistics", "https://www.dshs.texas.gov/vital-statistics", "bmd", "Texas keeps its state birth, marriage and death records here. Ask which years are open to the public and how to order one.", { state: "TX" }),
      S("The 1950 census, free by name", "https://1950census.archives.gov/", "bm", "Free and searchable by name: the household, ages and birthplaces in 1950.", { from: { b: 1850, m: 1850 }, to: 1950 }, { pid: "nara" }),
      S("National Archives: genealogy and census records", "https://www.archives.gov/research/genealogy", "bmda", "Federal census returns, passenger lists and naturalisation files. Birth, marriage and death entries are held by each state or county, so ask that office for the certificate.", { pid: "nara" })
    ],
    GB: [
      S("ScotlandsPeople", "https://www.scotlandspeople.gov.uk/", "bmd", "Scotland's statutory registers, old parish registers and censuses, searchable by name.", { state: "SCT" }),
      S("Public Record Office of Northern Ireland", "https://www.proni.gov.uk/", "bmd", "The record office for the six counties: church registers and local records. Civil entries are held by the General Register Office for Northern Ireland.", { state: "NIR" }),
      S("General Register Office: England and Wales", "https://www.gro.gov.uk/", "bmd", "The index of births, marriages and deaths for England and Wales: find the entry, then order the certificate by its reference.", { from: { all: 1837 }, state: "ENG" })
    ],
    CA: [S("Library and Archives Canada", "https://www.canada.ca/en/library-archives.html", "bmda", "Censuses, immigration and military records. Births, marriages and deaths are kept by each province: ask its vital-statistics office or archive for the entry.")],
    NZ: [S("Births, Deaths and Marriages Historical Records (New Zealand)", "https://www.bdmhistoricalrecords.dia.govt.nz/", "bmd", "The official online search of New Zealand's historical births, deaths and marriages.")],
    IT: [S("Antenati: Italy's civil registers", "https://antenati.cultura.gov.it/", "bmd", "The Italian state archives' free portal: civil registers of births, marriages and deaths, searchable by place and year, and many images you can read now.")],
    HR: [S("Croatian State Archives: search of the registers", "https://www.arhiv.hr/Pretraga-mati%C4%8Dnih-knjiga", "bmd", "The state archives' own search of its parish and civil registers (matične knjige): enter the place and the years, then the name.")],
    AR: [
      S("FamilySearch Research Wiki: Argentina civil registration", "https://www.familysearch.org/en/wiki/Argentina_Civil_Registration", "bmd", "How Argentina's civil registers of births, marriages and deaths are kept, and which years can be searched free online."),
      S("CEMLA: Buenos Aires arrival books", "https://search.cemla.com", "a", "The arrival books of the port of Buenos Aires, indexed by passenger: search the surname and check its years.", { from: { a: 1882 }, to: 1960 }),
      S("Archivo General de la Nación: arrivals", "https://www.argentina.gob.ar/interior/archivo-general-de-la-nacion/consulta-de-antecedentes-migratorios", "a", "Argentina's national archive offers a search of arrivals at the port of Buenos Aires: check the years it covers.", { from: { a: 1882 }, to: 1937 }, { pid: "agn-ar" })
    ]
  };
  /* the state or country-part a place is in, only where a registry of its own exists in STOPS and the place is plainly inside it: its name, or the state named in the story and the place within its box */
  var BOX = { QLD: [-29.2, -9, 137.9, 153.7], NSW: [-37.6, -28.1, 140.9, 153.7], VIC: [-39.2, -33.9, 140.9, 150.1], TX: [25.8, 36.6, -106.7, -93.5] };
  var CITY = { QLD: /^(brisbane|gold coast|cairns|townsville|toowoomba|ipswich|rockhampton|mackay|bundaberg)$/i, NSW: /^(sydney|newcastle|wollongong|parramatta|penrith|newtown)$/i, VIC: /^(melbourne|geelong|ballarat|bendigo)$/i, TX: /^(houston|dallas|san antonio|fort worth|el paso|corpus christi)$/i,
    SCT: /^(edinburgh|glasgow|aberdeen|dundee|inverness|perth, scotland)$/i, NIR: /^(belfast|derry|londonderry|lisburn|newry)$/i };
  var STATE_WORD = { QLD: /\bqueensland\b|,\s*qld\b/i, NSW: /\bnew south wales\b|,\s*nsw\b/i, VIC: /\bvictoria\b|,\s*vic\b/i, TX: /\btexas\b|,\s*tx\b/i, SCT: /\bscotland\b/i, NIR: /\bnorthern ireland\b/i };
  function stateOf(cc, loc, text) {
    var name = bare(loc && loc.name), i = loc && loc.info, t = String(text || ""), keys = cc === "AU" ? ["QLD", "NSW", "VIC"] : cc === "US" ? ["TX"] : cc === "GB" ? ["SCT", "NIR"] : [], k;
    for (k = 0; k < keys.length; k++) if (CITY[keys[k]].test(name)) return keys[k];
    for (k = 0; k < keys.length; k++) {
      var b = BOX[keys[k]], inside = !b || !i || i.lat == null || (i.lat >= b[0] && i.lat <= b[1] && i.lon >= b[2] && i.lon <= b[3]);
      if (STATE_WORD[keys[k]].test(t) && inside) return keys[k];
    }
    return cc === "GB" ? "ENG" : "";
  }
  /* what the Atlas's own provider list says about a stop (its first sentence, its access, the years it holds): read from the data, never written here. A provider that has a `searchLink`
     template ({surname} {given} {year}) is opened on the search itself, but only once every placeholder has a value; otherwise the provider's own page opens. */
  function normUrl(u) { return String(u || "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, ""); }
  function provOf(href, prov, exact) {
    if (!prov || !href) return null; var n = normUrl(href), host = n.split("/")[0], hit = null;
    Object.keys(prov).forEach(function (k) { var p = prov[k]; if (!p || !p.url || hit) return; var q = normUrl(p.url); if (exact ? q === n : q.split("/")[0] === host) hit = p; });
    return hit;
  }
  var ACC_LABEL = { free: "Free", account: "Free with an account", index: "Index: free to search", mixed: "Partly free", paid: "Paid", catalogue: "Catalogue", onsite: "On paper, in the building", unsurveyed: "" };
  var HOLD_KIND = { b: /birth|baptism/i, m: /marriage/i, d: /death|burial/i, a: /arriv|immigr|passenger/i };
  function metaOf(p, kind) {
    if (!p) return "";
    var bits = [ACC_LABEL[p.access] || ""], rows = (p.holdings || []).filter(function (h) { return HOLD_KIND[kind] && HOLD_KIND[kind].test((h.what || "") + " " + (h.kind || "")) && h.from != null; });
    if (rows[0]) bits.push(clip(String(rows[0].what || "").replace(/^Civil registration of /i, "").toLowerCase(), 40) + " from " + rows[0].from + (rows[0].to ? " to " + rows[0].to : ""));
    return bits.filter(Boolean).join(" \u00B7 ");
  }
  function fillLink(tpl, v) {
    var ok = true, out = String(tpl || "").replace(/\{(surname|given|year)\}/g, function (m, k) { if (v && v[k] != null && v[k] !== "") return encodeURIComponent(v[k]); ok = false; return m; });
    return ok && !/\{\w+\}/.test(out) ? out : "";
  }
  function goStop(s, kind, o) {
    o = o || {}; var p = provOf(s.href, o.prov, true), pa = p || (s.pid && o.prov && o.prov[s.pid]) || null, href = (p && p.searchLink && fillLink(p.searchLink, o.names)) || s.href;
    return { t: s.t, href: href, say: p && p.what ? startSay(p, "") : s.say, atlas: false, kind: kind, meta: metaOf(pa, kind), search: href !== s.href };
  }
  function goFor(kind, loc, year, o) {
    o = o || {}; var cc = (loc && (loc.cc || (loc.info && loc.info.cc))) || "", info = loc && loc.info || null, st = stateOf(cc, loc, o.text);
    var here = (STOPS[cc] || []).filter(function (s) {
      if (s.kinds.indexOf(kind) < 0 || (s.state && s.state !== st)) return false;
      if (year == null) return true;
      var from = s.from[kind] != null ? s.from[kind] : s.from.all, lo = from == null ? -Infinity : from;
      return year >= lo && (s.to == null || year <= s.to);
    }).map(function (s) { return goStop(s, kind, o); });
    var first = [];
    if (!here.length && info && (info.provs || []).length) first = starters(info.provs, false, 2, { lat: info.lat, lon: info.lon }, info.countryName || "", year).map(function (x) { return { t: x.p.name, href: (x.p.searchLink && fillLink(x.p.searchLink, o.names)) || x.p.url, say: startSay(x.p, info.countryName || ""), atlas: false, kind: kind, meta: metaOf(x.p, kind) }; });
    var pageHref = info ? (info.isCountry && info.cc ? (o.base || "/") + "country/" + String(info.cc).toLowerCase() + "/" : info.href) : "";
    var page = pageHref ? { t: "The Atlas\u2019s page for " + bare(info.name), href: pageHref, say: "Every register the Atlas lists for it, who holds it and what it costs, in one place.", atlas: true, kind: kind } : null;
    var all = [];
    if (o.book && o.book.href) all.push({ t: "The Atlas\u2019s " + (o.book.title ? "book \u201C" + clip(o.book.title, 70) + "\u201D" : "register"), href: o.book.href, say: "The Atlas lists a book that holds " + (year != null ? "the year (" + year + ")" : o.book.win ? "the years it could fall in (" + o.book.win[0] + "\u2013" + o.book.win[1] + ")" : "these years") + ".", atlas: true, kind: kind });
    all = all.concat(here, first);
    if (!all.length && page) all.push(page);
    if (!all.length) return null;
    var out = all[0]; out = { t: out.t, href: out.href, say: out.say, atlas: out.atlas, kind: kind, meta: out.meta || "", more: all.slice(1, 3).map(function (x) { return { t: x.t, href: x.href, say: x.say, meta: x.meta || "", atlas: !!x.atlas }; }) };
    if (!o.book && page && all[0] !== page && !out.more.some(function (x) { return x.href === page.href; })) out.more.push({ t: page.t, href: page.href, say: page.say, atlas: true });
    return out;
  }
  /* MORE PLACES TO LOOK, GROUPED. The first stop is always shown; everything else the Atlas holds for the step goes behind one fold, under plain headings: the country, the region or
     district, the place itself (its own volumes for the years of the step first), and the rest (newspapers, lists, volunteer sites). Only what the data holds: a volume is listed because
     the Atlas lists it for that place and those years, a source because it is in the provider list or the curated stops; nothing is named that is not there. */
  var MORE_ORDER = ["country", "region", "place", "other"];
  function moreGroups(kind, loc, year, o, spansOf, taken) {
    var cc = (loc && (loc.cc || (loc.info && loc.info.cc))) || "", info = loc && loc.info || null, st = stateOf(cc, loc, o.text), out = [], seen = {};
    (taken || []).forEach(function (x) { if (x && x.href) seen[x.href] = 1; });
    function put(group, x) { if (!x || !x.href || !/^(https?:\/\/|\/)/.test(x.href) || seen[x.href]) return; seen[x.href] = 1; out.push({ group: group, t: x.t, href: x.href, say: x.say || "", meta: x.meta || "", atlas: !!x.atlas, vol: !!x.vol, first: false }); }
    if (info && !info.isCountry) {
      var win = year != null ? [year - 15, year + 15] : [0, 2100];
      covering(info, kind, win, spansOf).slice(0, 6).forEach(function (h) {
        put("place", { t: h.c.title ? clip(String(h.c.title).replace(/\s+/g, " ").trim(), 90) : "A register of " + bare(info.name), href: h.c.url || info.href, say: "The Atlas lists it for " + bare(info.name) + ": " + (KIND_PLURAL[kind] || "entries") + " " + yrs([h.lo, h.hi]) + ".", vol: true, atlas: true });
      });
    }
    (STOPS[cc] || []).filter(function (s) {
      if (s.kinds.indexOf(kind) < 0 || (s.state && s.state !== st)) return false;
      if (year == null) return true;
      var from = s.from[kind] != null ? s.from[kind] : s.from.all, lo = from == null ? -Infinity : from;
      return year >= lo && (s.to == null || year <= s.to);
    }).forEach(function (s) { put(s.state ? "region" : "country", goStop(s, kind, o)); });
    (info && info.provs || []).forEach(function (p) {
      if (!p || !p.url || VICTIMS.test(p.id + " " + p.name) || ACC[p.access] == null || ACC[p.access] > 3 || endsBefore(p.name, year)) return;
      if (/^(?:findagrave|billiongraves|myheritage|ancestry|geni|wikitree|familysearch)$/.test(p.id)) return;   /* these have their own groups below: the ground, and other people's trees */
      var dist = info && info.lat != null && p.at && p.at.lat != null ? km(info.lat, info.lon, p.at.lat, p.at.lon) : null, near = dist != null && dist <= 25;
      /* a regional or diocesan archive is «for the region» only when it is near the place (200 km); a far one is another region's, and is left out rather than filed under the wrong heading */
      if (/regional-archive|diocesan/.test(p.kind || "") && !(dist != null && dist <= 200)) return;
      var group = /national-archive|national-library/.test(p.kind || "") ? "country" : /regional-archive|diocesan/.test(p.kind || "") ? "region" : near ? "place" : "other";
      put(group, { t: p.name, href: (p.searchLink && fillLink(p.searchLink, o.names)) || p.url, say: startSay(p, ""), meta: metaOf(p, kind) });
    });
    /* THE GROUND, OTHER PEOPLE'S TREES AND PEOPLE TO ASK (David, 28 Dec 2026: «why aren't we graveyards, churches, neighbours, or social sites, like myheritage ... seems bare?»). Registers and archives are
       not the only places a researcher looks: the church that kept the book and its graveyard, the next parish over, the big tree and grave sites, and the people who live there. Everything below is a link
       to a search or a page that exists; none of it says a record is there. */
    var pname = info && !info.isCountry ? bare(info.name) : "", pcn = (info && (info.countryName || "")) || "";
    if (pname && /^[bmd]$/.test(kind)) {
      put("ground", { t: "Churches and graveyards near " + pname, href: info.href || "", say: "The church that kept the book and its graveyard hold the same families: a stone or a parish office can name a parent when no index does. The Atlas page maps the churches and graveyards it knows.", atlas: true });
      var nb = (info.neigh || []).filter(function (n) { return n && n.info && covering(n.info, kind, win2(year), spansOf).length; }).slice(0, 2);
      nb.forEach(function (n) { put("ground", { t: "Next door: " + bare(n.info.name) + " (" + Math.max(1, Math.round(n.km)) + " km)", href: n.info.href || "", say: "The Atlas lists " + KIND_PLURAL[kind] + " for it. A family often married, baptised or buried over the boundary: a neighbour\u2019s book is a lead, not proof.", atlas: true }); });
    }
    var P2 = o.prov || {};
    [["findagrave", "ground"], ["billiongraves", "ground"], ["myheritage", "trees"], ["ancestry", "trees"], ["geni", "trees"], ["wikitree", "trees"], ["familysearch", "trees"]].forEach(function (pg) {
      var pv = P2[pg[0]]; if (!pv || !pv.url) return;
      put(pg[1], { t: pv.name, href: (pv.searchLink && fillLink(pv.searchLink, o.names)) || pv.url, say: pg[1] === "trees" ? "Other people\u2019s family trees: a lead to a name, never proof, and living people are hidden. " + startSay(pv, "") : startSay(pv, ""), meta: metaOf(pv, kind) });
    });
    if (pname) {
      var fbq = encodeURIComponent(pname + (pcn && fold(pcn) !== fold(pname) ? " " + pcn : "") + " genealogy");
      put("ask", { t: "Facebook: search for groups about " + pname, href: "https://www.facebook.com/search/groups/?q=" + fbq, say: "A search, not a listed group: the Atlas does not know of one. Local and heritage groups often answer within a day. Read a group\u2019s rules first, and never post the details of a living person." });
      if (o.names && o.names.surname) put("ask", { t: "Facebook: search for groups about the " + o.names.surname + " family", href: "https://www.facebook.com/search/groups/?q=" + encodeURIComponent(o.names.surname + " family history"), say: "A search for family-history groups by surname. Ask what they hold before you share what you know." });
    }
    var per = {}; return out.filter(function (x) { per[x.group] = (per[x.group] || 0) + 1; return per[x.group] <= 5; }).slice(0, 26);
  }
  function win2(year) { return year != null ? [year - 15, year + 15] : [0, 2100]; }
  /* a country is not a parish: «In the parish of Ireland» is nonsense, and the United States, Australia and the like have no parish books to name */
  var NO_PARISH = /^(?:US|CA|AU|NZ|ZA)$/;
  function inParish(at) { if (!at) return ""; var n = bare(at.name); return !at.isCountry && !NO_PARISH.test(at.cc || "") ? "the parish of " + n : n; }

  function recommend(g, deps, an, eras) {
    var f = (g && g.facts) || {}, people = (g && g.people) || [], info = an.info, spans = deps.spansOf, now = deps.year || new Date().getFullYear(), HR = info.cc === "HR";
    var one = function (role) { return people.filter(function (x) { return x.role === role; })[0]; };
    var self = one("self"), fa = one("father"), mo = one("mother"), parents = people.filter(function (x) { return x.role === "parent"; });
    if (!self) return { people: [], home: [], open: [] };
    var told = /\b(1[6-9]\d\d|20[0-2]\d)\b/.exec(self.bornText || "");
    var r0 = (f.route || [])[0], born = f.born || (r0 && r0.role === "born" && r0.year) || (told ? Number(told[1]) : null);
    var place = bare(an.village ? an.village.name : info.name), served = an.village ? "the parish that served " + place : inParish(info);
    var believed = f.sheet && f.sheet.origin && f.sheet.origin.believed;
    if (believed && fold(believed) === fold(place)) served += " (the believed village, not yet confirmed)";
    /* a village beside the town: its own neighbours first, then the town's, each once */
    var seenNear = {}, nearby = [].concat((an.village && an.village.neigh) || [], info.neigh || []).filter(function (n) {
      var name = n && n.info && n.info.name; if (!name || seenNear[name] || name === info.name) return false; seenNear[name] = 1; return true; });
    var sibs = (f.siblings || []).filter(function (x) { return /^(brother|sister)$/.test(x.rel || ""); });
    var ev = function (p, type) { return ((p && p.events) || []).filter(function (e) { return e.type === type; })[0]; };
    var named = function (p, fallback) { return (p && (p.maiden && p.given ? ((p.given.typed || p.given) + " " + p.maiden) : p.name)) || fallback; };
    var whose = self.me ? "your" : self.rel ? "your " + (self.parentSide ? (self.parentSide === "mother" ? "maternal " : "paternal ") : "") + String(self.rel).replace(/-/g, " ") : "the person in the story";
    var me = self.name || whose.replace(/^./, function (c) { return c.toUpperCase(); });
    /* `ev` says what a line is about (kind b/m/d or "a" arrival, the years, the place), so the page can draw the books against the years. It changes no wording. */
    function evLoc(e) { return { cc: e.cc || (e.info && e.info.cc) || "", name: e.name || (e.info && e.info.name) || e.place || "", info: e.info || null }; }
    function evYear(w) { return w && w[0] != null ? (w[0] === w[1] || w[1] == null ? w[0] : Math.round((w[0] + w[1]) / 2)) : null; }
    function step(title, why, o) {
      o = o || {}; var out = { title: clip(title, 140), why: clip(why, 300), detail: o.detail ? clip(o.detail, 800) : "", href: o.href || "", links: o.links || [] };
      if (o.ev) { out.ev = o.ev; if (/^[bmda]$/.test(o.ev.kind || "")) out.go = goFor(o.ev.kind, evLoc(o.ev), evYear(o.ev.w), { book: o.href ? { href: o.href, title: o.bookTitle || "" } : null, text: deps.text, base: deps.base }); }
      return out;
    }
    function record(title, kind, w, why, extra, links, at) {
      var there = at && at !== info ? at : null, b = bookSay(there || info, kind, w, spans, there ? there.neigh || [] : nearby), after = !b.found && (there ? there.cc === "HR" : HR) && w[1] >= 1890 && w[0] < 1946 ? " In Croatia the church registers served as the official registers until May 1946, so ask which registry office or archive now holds the volume." : "";
      var l = (links || []).slice(); if (after) l.push({ t: "Source: State Archives in Varaždin", href: HR_CHURCH });
      return step(title + (w && !w.shown ? " · " + (w.est ? "about " : "") + yrs(w) : ""), why, { detail: b.text + after + (extra ? " " + extra : ""), href: b.href, bookTitle: b.title, links: l,
        ev: { kind: kind, w: [w[0], w[1]], est: !!w.est, info: there || info, near: there ? there.neigh || [] : nearby, vital: vitalLine(kind, there || info) } });
    }
    function est(a, b) { var w = [a, Math.min(b, now)]; w.est = true; return w; }
    var GOD = "Note the godparents and witnesses, who are often relatives, and compare them across the brothers’ and sisters’ entries.";
    function margin(y, cc) {
      var out = { say: "", links: [] };
      /* the 1907 decree is about Catholic baptism registers: no note for a family the story calls Orthodox (or any other confession), and none for a birth in a country whose births were registered by the state, not entered in a parish book */
      var civil = /^(?:US|CA|AU|NZ|GB|IE|ZA)$/.test(cc || "") && f.faith !== "catholic";
      if (y >= 1885 && y < 1975 && !(f.faith && f.faith !== "catholic") && !civil) { out.say = "In a Catholic baptism register read the margin and remarks: from 1908 the parish priest was to note a later marriage there."; out.links.push({ t: "Source: decree Ne temere (1907), IX", href: NE_TEMERE }); }
      if (HR && y >= 1946) { out.say = "In Croatia’s state birth registers a later marriage or death is entered as a note."; out.links = [{ t: "Source: State Registers Act, art. 9", href: HR_ACT }]; }
      return out;
    }
    var cards = [], me2 = !!self.me;
    /* every place the story's people are tied to, by name, so a person's own place has its own books */
    var places = Object.create(null);
    [info, f.from, f.to].concat((f.route || []).map(function (x) { return x.info; }), [].concat.apply([], (f.kin || []).map(function (k) { return (k.stops || []).map(function (x) { return x.info; }); }))).forEach(function (i) { if (i && i.name && !places[i.name]) places[i.name] = i; });
    function placeOf(p) {
      var names = [(ev(p, "born") || {}).place, p && p.place].concat(((p && p.events) || []).map(function (e) { return e.place; }));
      for (var i = 0; i < names.length; i++) if (names[i] && places[names[i]]) return places[names[i]];
      return null;
    }
    var selfB = born ? { w: f.bornApprox ? [born - 2, born + 2] : [born, born], say: "born " + (self.bornText || born), exact: !f.bornApprox } : toldWhen(self, "born");
    var sl = selfB ? selfB.w[0] : null, sHi = selfB ? selfB.w[1] : null;
    var spouse = one("spouse"), kids = people.filter(function (x) { return x.role === "child"; }), line = people.filter(function (x) { return x.role === "line"; });
    var wed = toldWhen(self, "married") || toldWhen(spouse, "married");
    /* possibly alive: a told year inside 105 years; years worked out, only when most of them are inside 90 */
    function alive(d) { return !!d && (d.exact || d.decade ? d.w[1] > now - 105 : (d.w[0] + d.w[1]) / 2 > now - 90); }
    var LIVING = "They may be alive: ask the family first, and expect a recent entry to be closed to others. " + NO_LIVING;
    function worked(w, from) { return { w: [w[0], Math.min(w[1], now)], say: "no birth year is told, so these years are worked out from " + from, exact: false }; }
    function birthStep(p, d, at, why, extra, links) {
      var w = d.w.slice(); w.est = !d.exact && !d.decade;
      return record("Birth or baptism entry", "b", w, [d.exact ? "" : cap(d.say) + (d.decade ? ", as told." : "."), why, alive(d) ? LIVING : ""].filter(Boolean).join(" "), extra || "", links, at);
    }
    /* the line under a person's name: what the story says of when and where, or that it says neither */
    function bornAt(p) { var e = ev(p, "born"); return (e && e.place && places[e.place]) || null; }
    function about(p) {
      /* a partner is often given the place the other lived in: only a birthplace is said to be theirs. Nor is anyone in the teller's own tree «from» where they only married or moved to. */
      var wedOrMoved = !!(me2 && p !== self && toldWed && !bornAt(p) && !p.place);
      var d = toldWhen(p, "born"), at = p.role === "spouse" ? bornAt(p) : wedOrMoved ? null : placeOf(p) || (p === self && r0 && r0.role === "born" && r0.info) || null, t = [d ? d.say : "", at ? p.placeNat || "from " + bare(at.name) : ""].filter(Boolean).join(", ");
      return t ? cap(t) + "." : "The story tells no birth year or place.";
    }
    function maidenStep(p) { return step("Search the birth name " + p.maiden + " on its own", "Registers file her under it. Search the same books and the neighbouring parishes, with its other spellings. A shared surname is a lead, not proof of descent.", {}); }
    /* WHERE EACH EVENT HAPPENED. A marriage or a death told in another place is looked for there, never in the books of the home village. */
    var route = (f.route || []).filter(function (r) { return r && r.info; }), cnames = deps.countries || {};
    function cname(cc) { return cnames[cc] || ""; }
    function ccOf(name) { var n = fold(name); return Object.keys(cnames).filter(function (k) { return n && fold(cnames[k]) === n; })[0] || ""; }
    function spot(r, told) { return { info: r.info.isCountry ? null : r.info, cc: r.info.cc, name: r.info.name, told: told }; }
    function whereAt(e, year) {
      if (e && e.place) {
        if (fold(bare(e.place)) === fold(place) || fold(bare(e.place)) === fold(bare(info.name))) return null;
        var hit = route.filter(function (r) { return r.info.name === e.place; })[0];
        if (hit) return spot(hit, true);
        var cc = ccOf(e.country); return cc ? { info: null, cc: cc, name: e.place, told: true } : null;
      }
      var seen = route.filter(function (r) { return r.year != null && year != null && r.year <= year; }), s = seen[seen.length - 1];
      return s && s.info.cc !== info.cc ? spot(s, false) : null;
    }
    /* "town": the Atlas's own era table files the place in Mato Grosso in that year; true: only the story names it, so it stays conditional */
    function matoGrosso(infos, year) {
      var inEra = infos.some(function (i) { return i && (i.eras || []).some(function (e) { return /mato grosso/i.test(e.polity || "") && year != null && e.from <= year && e.to >= year; }); });
      return inEra ? "town" : /mato grosso/i.test(String(deps.text || ""));
    }
    function placed(loc) { var c = cname(loc.cc); return bare(loc.name) + (c && fold(c) !== fold(bare(loc.name)) ? ", " + c : ""); }
    var NIL_NEXT = "If nothing turns up: the other register (civil or church), the years either side, the next town and every spelling.";
    function there(label, kind, year, loc, note) {
      var say = abroadSay(loc.cc, kind, year, matoGrosso([loc.info], year)), bk = loc.info && year != null ? bookSay(loc.info, kind, [year, year], spans, []) : null;
      return step(label + (year != null ? " · " + year : "") + " · " + placed(loc), (note ? note + " " : "") + (loc.told ? "" : "No place is told for it; the story has them in " + placed(loc) + " by then, so look there first. ") + READ_FOR[kind],
        { detail: say.text + (bk && bk.found ? " " + bk.text : "") + " " + NIL_NEXT, href: bk && bk.found ? bk.href : "", bookTitle: bk && bk.found ? bk.title : "", links: say.links,
          ev: { kind: kind, w: year != null ? [year, year] : null, info: loc.info, cc: loc.cc, name: loc.name, near: [], abroad: true, place: placed(loc) } });
    }
    /* the person the story is about; a teller telling of themselves has their own papers at home, and the search starts a generation back */
    var own = [], birth = [], later = [], away = [], leads = [], lands = [], sheet = f.sheet || null;
    var austrian = (eras || []).some(function (e) { return /Austria/.test(e.polity || ""); });
    var married = ev(self, "married"), died = ev(self, "died");
    /* a story told in sentences keeps «married in X» and «died in X» on the stop, not on the person */
    function fromStop(type) {
      var r = route.filter(function (x) { return x.said === type || (x.ev || []).some(function (e) { return e.type === type; }); })[0]; if (!r) return null;
      var e = (r.ev || []).filter(function (x) { return x.type === type; })[0];
      return { type: type, year: e ? e.year : type === "married" ? r.year : null, place: r.info.name, country: r.info.countryName };
    }
    /* a search the story says was made, with nothing found: never advised again, only past it */
    var nil = (f.searched || []).filter(function (x) { return /^(baptism|birth|record)$/.test(x.what); })[0];
    var nilHere = nil && (!nil.place || fold(nil.place) === fold(place) || fold(nil.place) === fold(bare(info.name)));
    var sName = (sheet && sheet.surname) || "", sugS = (sheet && sheet.sugSurname) || [], sugG = (sheet && sheet.sugGiven) || [];
    var spellings = [sName].concat(sugS).filter(Boolean);
    var wedAt = null;
    if (!me2) {
      married = married || fromStop("married"); died = died || fromStop("died");
      /* the first year the story has them in each country across the sea */
      if (!OVERSEAS.test(info.cc || "")) route.forEach(function (r) { var cc = r.info.cc; if (!OVERSEAS.test(cc || "")) return; var x = lands.filter(function (a) { return a.cc === cc; })[0]; if (!x) lands.push(x = { cc: cc, by: null }); if (r.year != null && (x.by == null || r.year < x.by)) x.by = r.year; });
      if (born) {
        var mg = margin(born, info.cc);
        var bw = f.bornApprox ? est(born - 2, born + 2) : [born, born]; if (self.bornText && !f.bornApprox) bw.shown = true;
        if (nil && nilHere) {
          var lo = [nil.from - 7, nil.from - 1], hi = [nil.to + 1, nil.to + 7], b1 = bookSay(info, "b", lo, spans, nearby), b2 = bookSay(info, "b", hi, spans, nearby);
          birth.push(step("Birth or baptism entry · " + yrs(lo) + " and " + yrs(hi), "Already searched, as told: " + yrs([nil.from, nil.to]) + (nil.place ? " in " + nil.place : "") + ", nothing found. Go either side of those years, in " + served + ".",
            { detail: "Before: " + b1.text + " After: " + b2.text + (sheet && sheet.born && sheet.born.via ? " A birth date taken from a " + sheet.born.via + "’s record can be years out." : ""), href: b2.href || b1.href, links: mg.links,
              ev: { kind: "b", w: [lo[0], hi[1]], info: info, near: nearby } }));
          var span = [lo[0], hi[1]], next = nearby.filter(function (n) { return covering(n.info, "b", span, spans).length; }).slice(0, 5).map(function (n) { return n.info.name + " (" + Math.max(1, Math.round(n.km)) + " km)"; });
          birth.push(step("The neighbouring parishes · " + yrs(span), "A nil in one parish says little: the family may have used another, or lived elsewhere then.",
            { detail: (next.length ? "The Atlas lists birth or baptism books for some of those years at: " + next.join(", ") + ". " : "The Atlas lists no neighbouring birth book for those years: ask the archive which parishes surround this one. ") + "Read the pages as well as any index, under every spelling" + (spellings.length > 1 ? " (" + spellings.join(", ") + ")" : "") + ". A nil is not proof the person was born elsewhere.", ev: { kind: "b", w: span, info: info, near: nearby, neighbours: true } }));
        } else birth.push(record("Birth or baptism entry" + (bw.shown ? " · " + self.bornText : ""), "b", bw, "In " + served + ". It should name the parents, so it tests every other name in the story.", [nil ? "Already searched, as told: " + yrs([nil.from, nil.to]) + " in " + nil.place + ", nothing found." : "", mg.say, GOD].filter(Boolean).join(" "), mg.links));
      } else if (selfB) birth.push(birthStep(self, selfB, null, "In " + served + ". It should name the parents, one generation further back.", GOD));
      else birth.push(step("Birth or baptism entry", "No birth year is told. A rough one (“born in the 1920s”) lets the plan name the book.", {}));
      wedAt = whereAt(married, married && married.year);
      if (wed || (selfB && (spouse || married || kids.length))) {
        var withWhom = spouse && spouse.name ? " with " + named(spouse) : "";
        if (wedAt) later.push(there("Marriage" + withWhom, "m", married && married.year || (wed && wed.exact ? wed.w[0] : null), wedAt));
        else {
          var mw = wed ? wed.w : married && married.year ? [married.year, married.year] : est(sl + 17, sHi + 45);
          later.push(record("Marriage" + withWhom, "m", mw, (wed ? cap(wed.say) + (wed.decade ? ", as told. " : ". ") : "") + "It names the other family; the witnesses are often relatives.", ""));
        }
      }
      var lastStop = route[route.length - 1], goneAt = died ? whereAt(died, died.year) : selfB && (born ? born <= now - 105 : !alive(selfB)) && lastStop && lastStop.info.cc !== info.cc ? spot(lastStop, false) : null;
      if (goneAt) later.push(there("Death or burial", "d", died && died.year || null, goneAt));
      else if (died && died.year) later.push(record("Death or burial", "d", [died.year, died.year], "The entry or certificate and the grave.", ""));
      else if (selfB && alive(selfB)) later.push(step("Whether they are alive", "The story tells no death. Treat them as possibly living: ask the family. " + NO_LIVING, {}));
      else if (selfB) {
        /* not before the latest thing the story shows them alive for: their wedding, or a child's birth */
        var seen = [sl].concat(wed ? [wed.w[0]] : [], kids.concat(line).map(function (k) { var b = toldWhen(k, "born"); return b ? b.w[0] - 1 : sl; }));
        later.push(record("Death or burial", "d", est(Math.max.apply(null, seen), sHi + 90), died ? "The story tells of the death but not the year." : "No death is told.", ""));
      }
      var emigrant, awayFirst;
      lands.slice(0, 3).forEach(function (x) {
        var say = arrivalSay(x.cc, x.by, austrian);
        away.push(step("Arrival in " + (cname(x.cc) || x.cc) + (x.by != null ? " · by " + x.by : ""), "An arrival paper can give age, nationality, the ship or port, and who travelled with them.",
          { detail: say.text + " If nothing turns up: every spelling, the neighbouring countries’ ports, and companions from the same place.", links: say.links, ev: { kind: "a", w: x.by != null ? [x.by, x.by] : null, by: true, abroad: true, cc: x.cc, name: cname(x.cc) || x.cc, place: cname(x.cc) || x.cc } }));
      });
      if (lands.length) {
        var man = sheet ? sheet.sex === "M" : /(father|grandfather|brother|uncle|son)$/.test(self.rel || ""), navy = austrian && man && born && born < 1865;
        away.push(step("Papers made at home before leaving", "Whatever was made at home when someone left would name them as the home records spell them.",
          { detail: (navy ? "If he served in the Austro-Hungarian navy: the Austrian State Archives search navy personnel files of men born before 1865 by name, online. They hold no civilian crews’ files and no emigrant registers. " : "") + "Ask the state archive listed under “Write to” whether passport, military conscription or harbour-office (seamen’s) files survive for the district: the Atlas has not confirmed which do.", links: navy ? [SRC.navy] : [] }));
      }
      if (sheet && (sugS.length || sugG.length)) {
        var meNames = (g.names && g.names.people || people).filter(function (x) { return x.role === "self"; })[0], forms = [], want = { latin: 1, italian: 1, croatian: 1 };
        lands.forEach(function (x) { var k = { BR: "portuguese", AR: "spanish", UY: "spanish", PY: "spanish", CL: "spanish", US: "english", AU: "english", NZ: "english", CA: "english" }[x.cc]; if (k) want[k] = 1; });
        ((meNames && meNames.given && meNames.given.groups) || []).forEach(function (gr) { if (!want[gr.lang]) return; var all = gr.forms.slice(0, 4).concat((gr.leads || []).slice(0, 3).map(function (n) { return n + " (to try)"; })); if (all.length) forms.push(gr.label + " " + all.join(", ")); });
        var rows = ((g.names && g.names.census && g.names.census.rows) || []).filter(function (r) { return spellings.indexOf(r.as || r.name) > -1; });
        var cen = HR && rows.length ? "In the 2021 census’s ten commonest surnames of each town: " + rows.map(function (r) { return (r.as || r.name) + (r.areas.length ? " is in " + r.areas.slice(0, 2).map(function (a) { return a.n; }).join(" and ") : " is in none"); }).join("; ") + ". A rank today proves nothing about then." : "";
        leads.push(step("Every spelling: " + spellings.join(", "), (sName ? "The record writes " + sName : "The record’s spelling") + (sugS.length ? "; " + sugS.join(", ") + (sugS.length === 1 ? " is a suggestion" : " are suggestions") + ", not yet seen in a record of this person." : "."),
          { detail: "First names: " + [sheet.given + " (record)"].concat(sugG.map(function (n) { return n + " (suggested)"; })).join(", ") + "." + (forms.length ? " The Atlas’s name catalogue also has: " + forms.join("; ") + "." : "") + (cen ? " " + cen : "") + " Note which spelling each register really uses." }));
      }
      var o = sheet && sheet.origin;
      if (o && o.written && (o.believed || o.parishWritten) && fold(o.believed || "") !== fold(o.parishWritten || "")) {
        leads.push(step("Which place the record means", "The record writes «" + clip(o.written, 120) + "»." + (o.believed ? " " + (o.by ? o.by.charAt(0).toUpperCase() + o.by.slice(1) + " believes " : "Suggested: ") + o.believed + "." : ""),
          { detail: "Treat that as a lead until a register shows the family there. Ask " + (o.by && !/^(I|we)$/i.test(o.by) ? o.by : "the diocesan or state archive") + " which parishes the record’s spelling" + (o.parishWritten ? " «" + o.parishWritten + "»" : "") + " could mean, in Latin and Italian forms too, and check those parishes’ books before settling on one." }));
      }
      emigrant = later.length && (wedAt || goneAt); awayFirst = !!(emigrant && (!born || nil || believed));
      own = awayFirst ? later.concat(leads, birth, away) : birth.concat(later, away, leads);
      var known = [], unknown = [];
      if (sheet) {
        var toldName = function (n) { return n && (n.recorded + ([].concat(n.sugGiven || [], n.sugSurname || []).length ? " (suggested: " + [(n.sugGiven || []).join(", "), (n.sugSurname || []).join(", ")].filter(Boolean).join(" · ") + ")" : "")); };
        known.push("Name in the record: " + toldName({ recorded: sheet.recorded, sugGiven: sugG, sugSurname: sugS }));
        if (sheet.father) known.push("Father in the record: " + toldName(sheet.father));
        if (sheet.mother) known.push("Mother in the record: " + toldName(sheet.mother));
        if (self.bornText) known.push("Born " + self.bornText);
        if (o && o.said) known.push(o.written ? "Origin as written: «" + o.written + "»" + (o.believed ? "; believed to be " + o.believed + ", not confirmed" : "") : "Origin as told: " + o.said);
        (sheet.presence || []).forEach(function (x) { known.push("In " + x.place + " by " + x.year); });
        if (sheet.married) known.push(["Married", sheet.married.spouse, sheet.married.year, sheet.married.place].filter(Boolean).join(", ").replace("Married, ", "Married "));
        if (sheet.died) known.push(["Died", sheet.died.year, sheet.died.place].filter(Boolean).join(", ").replace("Died, ", "Died "));
        if (sheet.literacy) known.push("Told as unable to read, write or sign, so each clerk spelled the name by ear");
        if (sheet.errors) known.push("The story warns that the records may hold mistakes");
        (f.searched || []).forEach(function (x) { known.push("Searched, nothing found (as told): " + x.what + (x.place ? " in " + x.place : "") + ", " + yrs([x.from, x.to])); });
        if (nil || !born || (sheet.born && sheet.born.doubt)) unknown.push("The true birth date and the parish of baptism");
        if (believed) unknown.push("Whether " + believed + " is the place the record means");
        if (sugS.length) unknown.push("Which spelling of the surname the home records use");
        if (!sheet.mother) unknown.push("The mother’s name");
        if (lands.length) unknown.push("When, how and from which port they left home");
        if (/^(ancestor|forefather|forebear)$/.test(self.rel || "")) unknown.push("How many generations lie between them and the person telling the story");
      }
      var lead = [selfB ? (born ? "born " + (self.bornText || born) : selfB.say) : "", leadPlace(self)].filter(Boolean).join(" ");
      if (awayFirst) lead = "The records made where they went come first: they may name the birthplace that the search at home depends on.";
      if (an.village) lead = (lead ? lead + ". " : "") + "The Atlas lists no books for " + place + " itself, so the books named below are those it lists under " + info.name + " and its neighbours.";
      cards.push({ title: me + (self.name ? " (" + whose + ")" : ""), why: lead ? cap(lead) : about(self), known: known, open: unknown, steps: own, who: [self] });
    }
    var folks = [fa, mo].concat(parents).filter(Boolean);
    /* grandparents and a partner's parents: their own place's books, or plainly that the place is the first thing to find */
    function elder(p, child, partner) {
      var who = named(p, p.label || p.role), steps = [], at = placeOf(p), childName = child && child !== self ? named(child, "their child") : "";
      var cb = child === self ? selfB : child ? toldWhen(child, "born") : null, d = toldWhen(p, "born") || (cb ? worked([cb.w[0] - 45, cb.w[1] - 17], "the birth of " + (childName || "their child")) : null);
      if (at && d) steps.push(birthStep(p, d, at, "In " + inParish(at) + ". It should name their parents, one generation further back."));
      else steps.push(step(at ? "Birth or baptism entry in " + bare(at.name) : "Where and when they were born", (at ? "No year is told for them or their child. " : "The story does not say where they came from, so no book is named yet. ") + (childName ? childName + "’s birth entry or certificate names them, and often where they were from." : "Their child’s birth certificate names them; ask the family."), {}));
      if (p.maiden) steps.push(maidenStep(p));
      if (partner && cb) {
        var pat = placeOf(/mother/.test(p.label || p.role) ? p : partner) || placeOf(/mother/.test(p.label || p.role) ? partner : p), mwin = est(cb.w[0] - 25, cb.w[1]);
        var title = "Marriage with " + named(partner, partner.label || partner.role), mwhy = "Before " + (childName || "their child") + " was born. It names both families.";
        steps.push(pat ? record(title, "m", mwin, mwhy + " Start in " + inParish(pat) + ".", "", [], pat) : step(title, mwhy + " The story does not say where either came from.", {}));
      }
      var gone = ev(p, "died");
      /* a death with a year and no place is looked for where the story last has them by then: a grandfather who left for Brisbane in 1948 is not looked for in the parish he was born in */
      var lastSeen = gone && gone.year && !gone.place ? [].concat.apply([], (f.kin || []).filter(function (k) { return p.key && k.key === p.key; }).map(function (k) { return k.stops || []; })).filter(function (s) { return s.info && s.year != null && s.year <= gone.year && s.role !== "mention"; }).pop() : null;
      if (lastSeen && at && lastSeen.info !== at && lastSeen.info.cc !== (at.cc || info.cc)) steps.push(there("Death or burial", "d", gone.year, spot(lastSeen, false)));
      else if (gone && gone.year) steps.push(record("Death or burial", "d", [gone.year, gone.year], "The entry or certificate and the grave.", "", [], at));
      else if (at && d && !alive(d)) steps.push(record("Death or burial", "d", est(cb ? cb.w[0] : d.w[0] + 17, d.w[1] + 90), "No death is told; the gravestone may give it.", "", [], at));
      cards.push({ title: who + (p.label && who !== p.label ? " (" + p.label + ")" : ""), why: about(p), steps: steps, who: [p] });
    }
    var grands = people.filter(function (x) { return /^(grandfather|grandmother|grandparent)$/.test(x.role) && x !== self; });
    function eldersOf(list, childFor) {
      list.forEach(function (p) {
        var side = String(p.key || "").slice(0, -1), pair = list.filter(function (q) { return q !== p && String(q.key || "").slice(0, -1) === side; })[0];
        elder(p, childFor(p), pair && list.indexOf(pair) > list.indexOf(p) ? pair : null);   /* the couple's wedding is listed once, with the first of them */
      });
    }
    if (me2) eldersOf(grands, function (p) { return /^F/.test(p.key || "") ? fa : /^M/.test(p.key || "") ? mo : null; });
    /* the parents: their marriage first, since it is the entry most likely to give both families */
    var folkB = folks.map(function (p) { return toldWhen(p, "born"); }).filter(Boolean);
    var toldWed = null;
    folks.forEach(function (p) {
      var e = ev(p, "married"); if (toldWed || !e || (e.year == null && !e.place)) return;
      var at = e.place ? places[e.place] : null;
      toldWed = { year: e.year, loc: at ? { info: at.isCountry ? null : at, cc: at.cc, name: at.name, told: true } : null };
    });
    if (folks.length && (selfB || (me2 && folkB.length) || toldWed)) {
      var pair = folks.map(function (p) { return named(p, p.role); }).join(" and ");
      var pwin = selfB ? est(sl - 25, sHi) : est(Math.max.apply(null, folkB.map(function (d) { return d.w[0]; })) + 17, Math.max.apply(null, folkB.map(function (d) { return d.w[1]; })) + 35);
      /* a wedding the story tells («married in Cape Town in 1971») is looked for in that year and there, never worked out again from the children */
      var tw = toldWed, wedStep = !tw ? record("Marriage entry", "m", pwin, "In " + served + (mo && !mo.place ? ", and in the mother’s own parish: the story does not say where she came from" : "") + ".", "Read it for both places of origin, both sets of parents and the witnesses.")
        : tw.loc && tw.loc.cc !== info.cc ? there("Marriage entry", "m", tw.year, tw.loc, "The story tells this wedding, so it is the first entry to find.")
        : record("Marriage entry", "m", tw.year != null ? [tw.year, tw.year] : pwin, "In " + (tw.loc ? inParish(tw.loc) : served) + ". The story tells this wedding.", "Read it for both places of origin, both sets of parents and the witnesses.", [], tw.loc && tw.loc.info);
      cards.push({ title: "The parents’ marriage: " + pair, why: tw ? "Told in the story" + (tw.year != null ? ": " + tw.year : "") + (tw.loc ? ", " + placed(tw.loc) : "") + "." : selfB ? "Before their first known child (" + (born || selfB.say) + "), and earlier if there were older children." : "The years are worked out from the parents’ own birth years.", steps: [wedStep], who: folks.slice() });
    }
    folks.forEach(function (p) {
      var isMo = p.role === "mother", who = named(p, p.role), steps = [], told1 = toldWhen(p, "born"), at = placeOf(p);
      var d = told1 || (selfB ? { w: [sl - 45, Math.min(sHi - (isMo ? 17 : 18), now)], exact: false } : null);
      /* where they married is not where they were born: with a wedding place told and no birthplace, no parish is named for the birth */
      var wedOnly = !!(me2 && toldWed && toldWed.loc && !bornAt(p) && !p.place);
      if (wedOnly) at = null;
      if (d && wedOnly) {
        var ww = d.w.slice(); ww.est = !d.exact && !d.decade;
        steps.push(step("Birth or baptism entry · " + (ww.est ? "about " : "") + yrs(ww), "The story does not say where " + (isMo ? "she" : p.role === "father" ? "he" : "this parent") + " was born. The marriage entry (" + [bare(toldWed.loc.name), toldWed.year].filter(Boolean).join(", ") + ") should say: find that first." + (told1 && alive(told1) ? " " + LIVING : ""), {}));
      } else if (d) {
        var mg = margin(d.w[1], (at || info).cc), w = d.w.slice(); w.est = !d.exact && !d.decade;
        var where = isMo && !at ? "She may come from another parish, so finding nothing in this one says little." : at || p.place ? "In " + (at ? inParish(at) : bare(p.place)) + "." : "In " + served + " first: the story does not say where " + (p.role === "parent" ? "this parent" : "he") + " was born.";
        steps.push(record("Birth or baptism entry", "b", w, where + (told1 && alive(told1) && !(me2 && ev(p, "died")) ? " " + LIVING : ""), mg.say, mg.links, at));
      } else steps.push(step("Birth or baptism entry", "The child’s birth year would set the years to search.", {}));
      if (p.maiden) steps.push(maidenStep(p));
      var seenAlive = ev(p, "alive"), gone = ev(p, "died");
      /* a death with a year and no place is looked for where the story last has them by then */
      var last = me2 && gone && gone.year && !gone.place ? [].concat.apply([], (f.kin || []).filter(function (k) { return p.key && k.key === p.key; }).map(function (k) { return k.stops || []; })).filter(function (s) { return s.info && s.year != null && s.year <= gone.year; }).pop() : null;
      if (last && last.info.cc !== info.cc) steps.push(there("Death or burial", "d", gone.year, spot(last, false)));
      else if (gone && gone.year) steps.push(record("Death or burial", "d", [gone.year, gone.year], "The entry or certificate and the grave.", "", [], last && last.info));
      else if (seenAlive && seenAlive.year) {
        var paper = seenAlive.year < 1945 && (info.provs || []).filter(function (x) { return /^(anno|nsk-stare-novine|nsk-digitalna)$/.test(x.id); })[0];
        steps.push(record("Death, after " + seenAlive.year, "d", est(seenAlive.year, seenAlive.year + 30), "The story has them alive " + (seenAlive.approx ? "about " : "in ") + seenAlive.year + ". Start with the gravestone: see the burial grounds below.", paper ? "Old newspapers may carry a notice: " + paper.name + "." : "", paper ? [{ t: paper.name, href: paper.url }] : []));
      } else if (selfB && !alive(told1) && !(me2 && alive(d))) steps.push(record("Death or burial", "d", est(sl, sHi + 60), "No death is told; the child’s papers and the gravestone may give it.", ""));
      cards.push({ title: who + " (" + (me2 ? "your " + p.role : p.role + " of " + me) + ")", why: about(p), steps: steps, who: [p] });
    });
    /* the other parent's parents, and theirs (keys S, then F or M up the line), belong to that side: each one's child is the person one step down */
    var theirs = people.filter(function (x) { return /^S[FM]+$/.test(x.key || "") && /^(inlaw|grandfather|grandmother)$/.test(x.role); });
    if (!me2) eldersOf(grands.filter(function (x) { return theirs.indexOf(x) < 0; }), function (p) { return /F.$/.test(p.key || "") ? fa : /M.$/.test(p.key || "") ? mo : null; });
    eldersOf(theirs, function (p) { return p.key.length === 2 ? spouse : theirs.filter(function (q) { return q.key === p.key.slice(0, -1); })[0] || null; });
    if (sibs.length && selfB) {
      var names = sibs.map(function (x) { return x.name; }).filter(Boolean), kinds = sibs.every(function (x) { return x.rel === "sister"; }) ? "sister" : sibs.every(function (x) { return x.rel === "brother"; }) ? "brother" : "brother or sister";
      cards.push({ title: (sibs.length === 1 ? "The " + kinds : "The " + sibs.length + " " + kinds.replace("brother or sister", "brothers and sisters").replace(/^(brother|sister)$/, "$1s")) + (names.length ? ": " + names.join(", ") : ", not named"), why: "The same parents, so the same books.", steps: [
        record("Their birth or baptism entries", "b", est(sl - 15, sHi + 15), "In " + served + ", under the same parents." + (names.length < sibs.length ? " This is where the missing names should be." : ""), GOD),
        step("Their descendants, as living relatives", "Ask relatives and local groups. A DNA test can also connect cousins; it is a personal choice. " + NO_LIVING, {})], who: sibs.slice() });
    }
    if (!me2) {
      var firstAway = route.filter(function (r) { return r.info.cc !== info.cc && r.year != null; })[0];
      /* the partner: their own birth entry (it names the other family), their birth name, their death */
      if (spouse && spouse.name) {
        var st = [], sat = bornAt(spouse), sd = toldWhen(spouse, "born") || (selfB ? worked([sl - 15, sHi + 15], "their partner’s birth year") : null);
        /* who married where the family went is looked for there: with no birthplace told, the story gives no reason to assume the home parish */
        var abroadWed = !sat && !spouse.place && wedAt;
        if (abroadWed) st.push(step("Marriage entry" + (married && married.year ? " · " + married.year : "") + " · " + placed(wedAt), "The story does not say where they were born, so no home parish is assumed." + (sd && alive(sd) ? " " + LIVING : ""), { detail: "It is the marriage on " + (self.name || me) + "’s card: read it for this side’s birthplace and parents, then look for their baptism where it says.", links: abroadSay(wedAt.cc, "m", married && married.year || null, matoGrosso([wedAt.info], married && married.year)).links }));
        else if (sd) st.push(birthStep(spouse, sd, sat, (sat ? "In " + inParish(sat) + "." : "The story does not say where they were born: start in " + served + ".") + " It names the other family.", GOD));
        if (spouse.maiden) st.push(maidenStep(spouse));
        var sg = ev(spouse, "died");
        if (sg && sg.year) st.push(record("Death or burial", "d", [sg.year, sg.year], "The entry or certificate and the grave.", "", [], sat));
        else if (!abroadWed && sd && !alive(sd)) st.push(record("Death or burial", "d", est(wed ? wed.w[0] : sd.w[0] + 17, sd.w[1] + 90), "No death is told; the gravestone may give it.", "", [], sat));
        if (st.length) cards.push({ title: named(spouse) + " (" + (spouse.label || (spouse.maiden || /(?:father|uncle|brother)$/.test(self.rel || "") ? "wife" : /(?:mother|aunt|sister)$/.test(self.rel || "") ? "husband" : "husband or wife")) + ")", why: about(spouse), steps: st, who: [spouse] });
      }
      /* the child the teller descends from, then each named child: the birth entry that names both parents */
      var childYears = function () {
        if (wed) return worked([Math.max(wed.w[0], selfB ? sl + 17 : wed.w[0]), wed.w[1] + 22], "the parents’ marriage");
        return selfB ? worked([sl + 17, sHi + 45], "their parent’s birth") : null;
      };
      /* a child born, or growing up, where the family went is looked for there, unless the story names a birthplace at home */
      var childStep = function (p, d, why) {
        var b = ev(p, "born"), at = null;
        if (!alive(d)) {
          if (b && whereAt(b, b.year)) at = whereAt(b, b.year);
          else if (!(b && b.place) && firstAway && firstAway.year <= (b && b.year || born + 20)) at = spot(firstAway, false);
        }
        return at ? there("Birth or baptism entry", "b", b && b.year || null, at) : birthStep(p, d, placeOf(p), why, GOD);
      };
      line.forEach(function (p) {
        var d = toldWhen(p, "born") || childYears(); if (!d) return;
        cards.push({ title: (p.key === "GM" ? "Your grandmother" : "The child you descend from") + (p.name ? ": " + p.name : " (one of the children)"), why: about(p), steps: [
          childStep(p, d, "It should name both parents: the entry that proves your line, and shows which child this was.")], who: [p] });
      });
      kids.filter(function (k) { return !k.unnamed && k.name; }).forEach(function (p) {
        var d = toldWhen(p, "born") || childYears(); if (!d) return;
        cards.push({ title: p.name + " (" + (p.label || "child") + ")", why: about(p), steps: [childStep(p, d, "Their entry names both parents.")], who: [p] });
      });
    } else if (!folks.length && !grands.length) cards.push({ title: "Start one generation back", why: "The story names no parents yet.", steps: [step("Your own birth certificate", "It names your parents. Add them to the story, with a place and a rough year, and the plan names the books.", {})] });
    /* a son or daughter not named, whose own record gave the birth date */
    var source = sheet && sheet.born && /^(son|daughter|child)$/.test(sheet.born.via || "") ? sheet.born.via : "";
    if (source && !me2) {
      var from = married && married.year || (born ? born + 17 : null), seen = {}, steps = [step("Find that record again and read the entry itself", "The birth date told comes from it, so check what it really says.", { detail: "Read it for the parents’ names as written, their ages and birthplaces, and who declared it." })];
      route.filter(function (r) { return r.info.cc !== info.cc && (from == null || r.year == null || r.year >= from); }).forEach(function (r) {
        if (seen[r.info.cc] || steps.length > 3) return; seen[r.info.cc] = 1;
        var say = abroadSay(r.info.cc, "b", null, matoGrosso([r.info], null));
        steps.push(step("Birth entries of their children · " + (cname(r.info.cc) || r.info.cc), "Each child’s entry is another chance for a parent’s birthplace to be written down.", { detail: say.text + " " + NIL_NEXT, links: say.links }));
      });
      cards.push({ title: "The " + source + " whose record gives the birth date (not named)", why: "", steps: steps });
    }
    /* at home, before writing to anyone */
    var home = [], photo = /\bphoto(?:graph)?s?\b/i.test(deps.text || "");
    var py = photo && /\bphoto(?:graph)?\b[^.!?\n]{0,60}?\b(?:around|about|circa|c\.|in|from)\s+(1[89]\d\d|20[0-2]\d)\b/i.exec(deps.text || "");
    if (photo) home.push({ title: "The photograph" + (py ? " from about " + py[1] : "") + " in the story", why: "Ask who holds the original and what is written on its back. List who is who, left to right, on a separate sheet while someone still knows.", detail: "Scan both sides. " + NO_LIVING });
    home.push({ title: "Certificates and extracts", why: "A birth, marriage or death certificate kept by a relative can name parents, a place and a register to ask for.", detail: "" });
    home.push({ title: "Graves, memorial cards and the backs of photographs", why: "Photograph the stones with their names and years; look for death notices, memorial cards and letters.", detail: photo ? "" : "Write down who holds each original." });
    /* what the story leaves open, each with the record that would answer it */
    var open = [], q = function (a, b) { open.push({ title: a, why: "What would answer it: " + b }); };
    if (!selfB && !me2) q("When was " + me + " born?", "their own birth or baptism entry, or a certificate at home.");
    if (!folks.length) q("Who were the parents of " + me + "?", "their own birth or baptism entry.");
    if (mo && !mo.maiden) q("What was the mother’s birth name?", "her child’s baptism entry or the parents’ marriage entry.");
    if (mo && !mo.place) q("Where did " + named(mo, "the mother") + " come from?", "the parents’ marriage entry, then her own baptism.");
    if (folks.length) q("When and where did the parents marry?", "the marriage register of her parish or his, before " + (born || "the first child") + ".");
    if (kids.some(function (k) { return k.unnamed || !k.name; })) q("What was the child with no name called?", "baptisms under the same parents, or a relative who knows.");
    var unnamed = sibs.filter(function (x) { return !x.name; });
    if (unnamed.length) q("What were the " + (unnamed.length > 1 ? unnamed.length + " " : "") + (unnamed.every(function (x) { return x.rel === "sister"; }) ? "sister" : unnamed.every(function (x) { return x.rel === "brother"; }) ? "brother" : "sibling") + (unnamed.length > 1 ? "s" : "") + " called?", "baptisms under the same parents, or a relative who knows.");
    folks.forEach(function (p) { var a = ev(p, "alive"); if (a && !ev(p, "died")) q("When did " + named(p, p.role) + " die?", "a gravestone or the death register after " + a.year + "."); });
    if (nil) q("Where and when was " + me + " baptised?", "the years either side of " + yrs([nil.from, nil.to]) + ", the neighbouring parishes, or a record made abroad that names the birthplace.");
    if (believed) q("Is " + believed + " the place the record means?", "an entry of this family in its registers, or a record abroad naming the parish.");
    if (sugS.length) q("Which spelling is the family’s: " + spellings.join(", ") + "?", "the first home register entry that names them with a parent already known.");
    if (lands.length) q("When and how did " + me + " leave home?", "an arrival record abroad, or a passport, conscription or seamen’s file at home.");
    if (sheet && /^(ancestor|forefather|forebear)$/.test(self.rel || "")) q("How many generations lead from " + me + " to the person telling the story?", "birth, marriage and death entries one generation at a time, backwards from the teller.");
    return { people: cards, home: home, open: open };
  }

  /* ---- THE RESEARCH ROADMAP --------------------------------------------------------------------------------------------------------------------
     David (23 Dec 2026): the story page must be one ordered roadmap of research, impeccably simple, and each step must go straight to a record or a source. The order is the one a researcher
     follows: from the most recent told fact backwards (the death, then the last move, then the marriage, then the birth, then the generation behind), because each record names the people
     and places the next one needs. The told dates place each event: a marriage before the move belongs to the country the person came from, one after it to the country they came to. Where
     an event's place is not told it is worked out from the story, and the step SAYS so. Every step carries the sources to open (`go`, see goFor) and what the record will give and what to
     carry to the next step. Pure; it reads the story's facts and the Atlas's lists, and nothing about a person leaves it. */
  var RM_NOUN = { d: "death", a: "arrival", m: "marriage", b: "birth" };
  var RM_WHY = {
    d: "A death record is usually the easiest to find, and it often names the parents and the birthplace. That opens every step behind it.",
    a: "An arrival or immigration file can give the birthplace as it was told then, the trade, the ship or port and who travelled together.",
    m: "It names both families and the witnesses, who are often relatives, and it points to the parish or district to search next.",
    b: "It names the parents, so it tests every other name in the story and takes the research one generation back.",
    p: "A marriage names the grandparents and gives the mother\u2019s maiden name, which starts the next line back.",
    l: "A census, a residence list or a departure paper puts the family in the town up to the year they left, and names everyone in the household, their ages and the trade.",
    o: "An adoption file is released through the adoption-information service or the court, not an ordinary register search. It names the adoption and can lead to the original birth entry."
  };
  var RM_LEARN = {
    d: ["the parents\u2019 names, the birthplace and the age, and often the cause of death", "the birthplace and the age"],
    a: ["the birthplace as it was told then, the trade, the ship or port and who came too", "the home town or county, and the ship"],
    m: ["both fathers\u2019 names, the bride\u2019s maiden name and the witnesses", "the parish or district and both fathers\u2019 names"],
    b: ["the parents\u2019 names and the district", "the parents\u2019 names, with the mother\u2019s maiden name"],
    p: ["the grandparents\u2019 names and the mother\u2019s maiden name", "the names and the parish"],
    l: ["who lived in the household, their ages and the trade", "the household\u2019s names and ages, and the year they left"],
    o: ["what the service can release, and the name on the original birth entry", "the date, the place and the name of the court or service"]
  };
  function pronounOf(p, f) {
    var rel = String((p && (p.rel || p.role)) || ""), sex = f && f.sheet && f.sheet.sex;
    if (p && p.me) return { p: "Your", o: "you", s: "you" };
    if (/(father|brother|uncle|son|husband|nephew)$/.test(rel) || sex === "M") return { p: "His", o: "him", s: "he" };
    if (/(mother|sister|aunt|daughter|wife|niece)$/.test(rel) || sex === "F") return { p: "Her", o: "her", s: "she" };
    return { p: "Their", o: "them", s: "they" };
  }
  function the(n) { return /^(United States( of America)?|United Kingdom|Netherlands|Philippines|Czech Republic|Bahamas|Gambia)$/.test(n) ? "the " + n : n; }
  /* WHERE TO GO WHEN NO PLACE IS TOLD (or the Atlas holds no first stop for it): the world-wide indexes, then the Atlas's own advice on where to begin. Never nothing, and never a claim about what they hold for this family. */
  function anyPlaceGo(kind, deps) {
    var base = (deps && deps.base) || "/", out = { t: "FamilySearch: search historical records", href: "https://www.familysearch.org/en/search/", say: "The largest free index of records from many countries. Search the name and a rough year; a place narrows it, and without one the first hit is only a lead.", atlas: false, kind: kind, meta: "Free with an account", more: [] };
    out.more.push(kind === "d" ? { t: "Find a Grave", href: "https://www.findagrave.com/", say: "Volunteer photographs of gravestones and burial records, searchable by name and year of death.", atlas: false, meta: "Free" } : { t: "The Atlas\u2019s guide: where to begin", href: base + "how-to-search/", say: "The order of work when you do not yet know the place: the family papers first, then the index of the country they ended in.", atlas: true });
    return out;
  }
  function roadmapOf(g, deps, an) {
    var f = (g && g.facts) || {}, people = (g && g.people) || [], now = deps.year || new Date().getFullYear(), info = (an && an.info) || null;
    function evs(p, type) { return ((p && p.events) || []).filter(function (e) { return e.type === type; })[0]; }
    function dated(p) { return ["born", "married", "died"].filter(function (t) { var e = evs(p, t); return e && e.year != null; }).length; }
    var subject = null; people.forEach(function (p) { if (dated(p) && (!subject || dated(p) > dated(subject))) subject = p; });
    /* NO DATED EVENT OF ANYONE (David, 24 Dec 2026: «My father Peter and his wife Hedviga had two children ... lived in Senj until 1951, then moved to Johannesburg» got the old list, one step): the roadmap is then built from what IS told,
       with the person the story is about (told: a named person, else the one who tells it) and a place or a name to go on. A story with neither has no roadmap, and the page says so in one line. */
    var told = false, adoptive = /\b(?:i|we)\b[^.!?]{0,40}\badopted\b|\b(?:me|i)\b[^.!?]{0,30}\bwere adopted\b|\b(?:my|our) (?:birth|biological|natural) (?:mother|father|parents?)\b/i.test(String(deps.text || ""));   /* the speaker is the adopted one */
    if (!subject || (adoptive && !people.some(function (p) { return dated(p); }))) {
      var hasPlace = !!(info || (f.route || []).some(function (r) { return r && r.info; }) || (f.kin || []).some(function (k) { return (k.stops || []).some(function (s) { return s.info; }); }));
      subject = adoptive ? { me: true, key: "ME", role: "self", name: "", events: [] }
        : people.filter(function (p) { return !p.me && p.role === "self" && p.name; })[0] || people.filter(function (p) { return !p.me && p.name; })[0] || people.filter(function (p) { return !p.me && /^(?:self|father|mother|grandfather|grandmother)$/.test(p.role || ""); })[0] || people.filter(function (p) { return !p.me; })[0] || (hasPlace ? { me: true, key: "ME", role: "self", name: "", events: [] } : null);
      if (!subject) return null;
      told = true;
    }
    /* a kin line with a `keys` list is a GROUP's (the children and the wife who «all remained in X until 1951 and then moved to Y»): it is never the subject's own, whatever its length */
    var groupKin = (f.kin || []).filter(function (k) { return Array.isArray(k.keys) && (k.stops || []).length && !(subject.key && k.keys.indexOf(subject.key) > -1); });
    var kin = (f.kin || []).filter(function (k) { return k.key && k.key === subject.key; })[0] || (f.kin || []).length === 1 && !/^X\d/.test((f.kin || [])[0].key || "") && !Array.isArray((f.kin || [])[0].keys) && !people.some(function (x) { return x !== subject && x.key && x.key === (f.kin || [])[0].key; }) && (f.kin || [])[0] || null;   /* the only kin line is the subject's own, unless it belongs to another person (the wife's line is not the husband's) */
    /* the places the story puts the person in, in order: where they began, then each move */
    var stops = [], diedYear = (function () { var e = evs(subject, "died"); return e && e.year != null ? e.year : null; })();
    /* nobody moves after they have died: a stop dated after the death is not theirs (the family's, if the story says so, is shown as the family's) */
    function stop(i, year, role) { if (i && i.name && !(diedYear != null && year != null && year > diedYear)) stops.push({ info: i, year: year == null ? null : year, role: role }); }
    var diedAt = null, guessed = false;
    if (kin && (kin.stops || []).length) kin.stops.forEach(function (s) { stop(s.info, s.year, s.role === "origin" ? "born" : "move"); });
    else (f.route || []).forEach(function (r) { if (r.said === "died") { diedAt = r.info; return; } stop(r.info, r.year, r.role === "born" ? "born" : "move"); });
    /* no place of the person's own is told: the place the story puts the family in is a place to start, never a told one */
    if (!stops.length) {
      var gs = groupKin.length ? (groupKin[0].stops || []).filter(function (s) { return s.info; })[0] : null;
      if (gs) { stops.push({ info: gs.info, year: null, role: "born" }); guessed = true; }
      else stop(f.from || info, f.born || null, "born");
    }
    var home = stops[0] || null, moves = stops.slice(1).filter(function (s) { return s.year != null; }).sort(function (a, b) { return a.year - b.year; }), last = moves[moves.length - 1] || null;
    /* THE TELLER'S OWN LINE STARTS WITH A MOVE («we moved to Johannesburg when i was 2»): that is where they went, not where they began, so no place is told for the birth or the parents' marriage. */
    if (kin && subject.me && !guessed && stops.length && stops[0].role === "move") { moves = stops.filter(function (s) { return s.year != null; }).sort(function (a, b) { return a.year - b.year; }); last = moves[moves.length - 1] || null; home = null; }
    /* the earliest year the story tells for anyone (a move, a marriage): a person who then had children was born well before it, so an undated birth can still be looked for in the books that cover those years */
    var anchorY = (function () {
      var ys = [];
      people.forEach(function (pp) { (pp.events || []).forEach(function (e) { if (e && e.year != null && e.type !== "born") ys.push(e.year); }); });
      (f.kin || []).forEach(function (k) { (k.stops || []).forEach(function (st) { if (st && st.year != null) ys.push(st.year); }); });
      return ys.length ? Math.min.apply(null, ys) : null;
    })();
    var places = Object.create(null);
    [info, f.from, f.to].concat((f.route || []).map(function (x) { return x.info; }), stops.map(function (x) { return x.info; })).forEach(function (i) { if (i && i.name && !places[i.name]) places[i.name] = i; });
    /* the places told for anyone else's line too (the grandparents were married in Senj): an event of theirs that names Senj finds it here */
    (f.kin || []).forEach(function (k) { (k.stops || []).forEach(function (st) { var i = st && st.info; if (i && i.name && !places[i.name]) places[i.name] = i; }); });
    var cn = deps.countries || {};
    function ccOf(name) { var n = fold(name); return Object.keys(cn).filter(function (k) { return n && fold(cn[k]) === n; })[0] || ""; }
    var NOLOC = { info: null, cc: "", name: "" };
    function locOf(i) { return i ? { info: i, cc: i.cc, name: i.name } : NOLOC; }
    var pr = pronounOf(subject, f), bornE = evs(subject, "born"), marE = evs(subject, "married"), diedE = evs(subject, "died");
    /* WHOSE: a step title says whose event it is. The teller: «Your»; a named person: «Ljubo’s»; a person known only by the relation: «Your grandfather’s»; only when nothing is known, «His» / «Her» / «Their». */
    var sFirst = String(subject.name || "").trim().split(/\s+/)[0], sRel = String(subject.rel || "").replace(/-/g, " ");
    /* two people called Ivan (the grandfather and the father): the step says which, by how they are related to the teller */
    var sRole = String(subject.role === "self" ? subject.rel || "" : subject.role || "").replace(/-/g, " "), sName = sFirst && !subject.me && sRole && people.filter(function (pp) { return pp !== subject && pp.name && String(pp.name).trim().split(/\s+/)[0].toLowerCase() === sFirst.toLowerCase(); }).length ? "your " + sRole + " " + sFirst : sFirst;
    pr.w = subject.me ? "Your" : sName ? sName.replace(/^./, function (c) { return c.toUpperCase(); }) + "\u2019s" : /^(?:(?:great |step |half )*(?:grand)?(?:father|mother|parent)|brother|sister|uncle|aunt|son|daughter|husband|wife|nephew|niece|cousin)/.test(sRel) ? "Your " + sRel + "\u2019s" : pr.p;
    var born = bornE && bornE.year != null ? bornE.year : (subject.role === "self" || subject.key === "ME" ? f.born : null);
    /* where an event was: the place told for it, else the place the story has the person in by that year (and whether that is told) */
    function whereWas(e, year, forDeath) {
      if (e && e.place) { var i = places[e.place]; if (i) return { loc: locOf(i), told: true }; var cc = ccOf(e.country); if (cc) return { loc: { info: null, cc: cc, name: e.place }, told: true }; }
      if (forDeath && diedAt) return { loc: locOf(diedAt), told: false, by: null };
      if (guessed) return { loc: locOf(home.info), told: false, by: null, guess: true };   /* the only place is the family's: a start, not a told place */
      if (!home) {   /* no place of origin is told: before the first move nothing is known; after it, the place of the last move by then */
        var at0 = null; moves.forEach(function (m) { if (year != null && m.year <= year) at0 = m; });
        return at0 ? { loc: locOf(at0.info), told: false, by: at0.year } : { loc: NOLOC, told: false, by: null };
      }
      var at = home, by = null;
      moves.forEach(function (m) { if (year == null || m.year <= year) { at = m; by = m.year; } });
      if (year == null && !forDeath) { at = home; by = null; }
      return { loc: locOf(at.info), told: false, by: by, before: moves.length && by == null ? moves[0].year : null };
    }
    var wholeName = String(subject.name || "").trim().split(/\s+/), dead = !!(diedE && diedE.year != null) || (born != null && born <= now - 105);
    var names = dead && wholeName.length > 1 ? { surname: wholeName[wholeName.length - 1], given: wholeName[0] } : {};
    var rows = [];
    /* the words about the death: a war or a violent end (other registers may hold it), a death on the voyage (the person never arrived) */
    var said = String(deps.text || ""), warish = !!diedE && (/\b(?:war|shot|killed|executed|partisans?|battle|massacre|murdered|fell in action|soldier|fighting|firing squad)\b/i.test(String(diedE.cause || "")) || /\b(?:in|during) the war\b/i.test(said));
    var voyage = !!diedE && /\b(?:died|death|passed away|buried)\b[^.!?]*\b(?:voyage|at sea|on board|aboard|on the ship|on the way|crossing|journey)\b/i.test(said);
    /* the family's own words: who they are, where the story puts them first */
    var grp = groupKin[0] || null, grpHome = grp ? (grp.stops || []).filter(function (x) { return x.info; })[0] : null;
    function namesOf(k) { return (k.keys || []).map(function (key) { var pe = people.filter(function (x) { return x.key === key; })[0]; return pe && pe.name ? String(pe.name).trim().split(/\s+/)[0] : ""; }).filter(Boolean); }
    function list(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0] || ""; }
    function guessNote(kind) {
      var fam = grp ? (namesOf(grp).length ? list(namesOf(grp)) : String(grp.label || "the family")) : "the family", at = grpHome ? bare(grpHome.info.name) : "", until = grpHome && grpHome.until != null ? " until " + grpHome.until : "";
      if (kind === "d") return "Not told where " + pr.s + " died. The story puts " + fam + " in " + at + until + ", not " + pr.o + ", so a start in " + at + " is only a guess: check it, and be ready to look elsewhere.";
      if (kind === "m") return "The place and the date are not told. It is before the children, so look from " + (diedYear != null ? "the death in " + diedYear : "the first move") + " backwards. The story puts " + fam + " in " + at + until + ", so start there, but that is a guess to check.";
      return "The years and the place are not told. " + (diedYear != null ? "Look from the father\u2019s death in " + diedYear + " backwards: the story says he left them behind, so they were born before it." : "Look backwards from the first move the story tells.") + " The story puts them in " + at + until + ", so start there, but that is a guess to check.";
    }
    function add(kind, year, approx, at, title, extra) {
      var loc = at.loc, gk = { p: "m", l: "b", o: "b" }[kind] || kind, bk = loc.info && !loc.info.isCountry && year != null ? bookSay(loc.info, gk, [year, year], deps.spansOf, []) : null, win = null;
      if (!bk && year == null && anchorY != null && loc.info && !loc.info.isCountry && (kind === "b" || kind === "p")) {
        win = kind === "b" ? [anchorY - 85, anchorY - 16] : [anchorY - 110, anchorY - 35];
        bk = bookSay(loc.info, gk, win, deps.spansOf, []); if (bk && bk.found) bk.win = win; else { bk = null; win = null; }
      }
      var near = year != null ? year : null;
      var go = (loc.info || loc.cc ? goFor(gk, loc, near, { book: bk && bk.found ? { href: bk.href, title: bk.title, win: bk.win || null } : null, text: deps.text, base: deps.base, prov: deps.provById, names: names && Object.assign({ year: near }, names) }) : null) || anyPlaceGo(gk, deps);
      if (!go) return;
      /* the Atlas's own page for a place is the way in only when there is nothing better to open */
      var pool = [go].concat(go.more || []), real = pool.filter(function (x) { return !(x.atlas && /^The Atlas.s page for/.test(x.t)); }); if (real.length) pool = real;
      var sources = pool.slice(0, 3).map(function (x, i) { return { t: x.t, href: x.href, say: x.say, meta: x.meta || "", atlas: !!x.atlas, first: i === 0 }; });
      var more = moreGroups(gk, loc, year, { text: deps.text, base: deps.base, prov: deps.provById, names: names && Object.assign({ year: near }, names) }, deps.spansOf, sources);
      var cnm = cn[loc.cc] || (loc.info && loc.info.countryName) || "", cname = loc.info && loc.info.isCountry ? bare(loc.info.name) : bare(loc.name) + (cnm && fold(cnm) !== fold(bare(loc.name)) ? ", " + cnm : "");
      var note = "", country = loc.info && loc.info.isCountry;
      if (!loc.info && !loc.name) note = at.note || "No place is told. Ask the older relatives first, and look for the papers at home: a certificate or a letter names the place and the registry to ask.";
      else if (at.guess) note = at.note || guessNote(kind);
      else if (kind === "d" && voyage && !at.told) note = "No place is told: the story says " + pr.s + " died on the voyage. Look in the ship\u2019s records (the passenger list, deaths at sea) and in the records of the port " + pr.s + " was bound for, " + bare(loc.name) + ", which may have entered it.";
      else if (!at.told && (kind === "b" || kind === "p") && at.by == null) note = "No town is told. The story gives " + bare(loc.name) + " as the place " + pr.s + (pr.s === "they" ? " came" : pr.s === "you" ? " come" : " came") + " from.";
      else if (!at.told) note = at.by != null ? "No place is told. The story has " + pr.o + " in " + bare(loc.name) + " by " + at.by + ", so look there first."
        : at.before ? "No place is told. The story has " + pr.o + " in " + bare(loc.name) + " before the move in " + at.before + ", so look there first."
        : "No place is told. The only place in the story is " + bare(loc.name) + ".";
      if (country && kind !== "d" && !(kind === "a")) note = (note ? note + " " : "") + "The town or district comes from the steps before this one.";
      rows.push({ kind: kind, year: year, approx: !!approx, key: year != null ? year : kind === "d" ? 9999 : kind === "b" ? -9999 : null, what: title, place: !loc.info && !loc.name || (!at.told && (kind === "d" || at.guess)) ? "Place not told" : cname, note: note, told: !!at.told, cc: loc.cc, name: loc.name, lat: loc.info && typeof loc.info.lat === "number" ? loc.info.lat : null, lon: loc.info && typeof loc.info.lon === "number" ? loc.info.lon : null,
        why: kind === "d" && warish ? RM_WHY.d + " A death in a war or by violence may be entered in a military, partisan or civil register in the place it happened, which the story does not name, and not only in the registers of the home town." : RM_WHY[kind], learn: RM_LEARN[kind][0], write: RM_LEARN[kind][1], sources: sources, more: more, ev: extra || null, id: "rm|" + kind + "|" + (year != null ? year : "") });
      return rows[rows.length - 1];
    }
    if (diedE && diedE.year != null) { var dr = add("d", diedE.year, diedE.approx, whereWas(diedE, diedE.year, true), pr.w + " death"); if (dr) dr.key = 99999; }   /* the record that opens every other step goes first */
    if (!told && last) {
      if (last && !(voyage && last.year === diedYear)) add("a", last.year, false, { loc: locOf(last.info), told: true }, pr.w + " arrival in " + the(last.info.isCountry ? bare(last.info.name) : cn[last.info.cc] || last.info.countryName || bare(last.info.name)));
    }
    var mYear = marE && marE.year != null ? marE.year : null;
    /* a death told in another country, with no year for the move: the move is still a step, undated, between the marriage and the death */
    if (!last && diedAt && home && diedAt.cc && diedAt.cc !== home.info.cc) {
      var ar = add("a", null, false, { loc: locOf(diedAt), told: true }, pr.w + " arrival in " + the(cn[diedAt.cc] || diedAt.countryName || bare(diedAt.name)));
      if (ar) { ar.key = mYear != null ? mYear + 0.5 : born != null ? born + 20 : 0; ar.note = "No year is told for the move. It comes between the marriage and the death."; }
    }
    var spouse0 = people.filter(function (x) { return x.role === "spouse"; })[0] || (mYear != null ? people.filter(function (x) { var me2 = evs(x, "married"); return x !== subject && !x.me && x.name && me2 && me2.year === mYear; })[0] : null), sp0 = spouse0 && spouse0.name ? String(spouse0.name).trim().split(/\s+/)[0] : "";
    var marTitle = sp0 ? (subject.me ? "Your marriage to " + sp0 : sFirst ? "The marriage of " + sName + " and " + sp0 : pr.w !== pr.p ? pr.w + " marriage to " + sp0 : "The marriage to " + sp0) : (pr.w !== pr.p || subject.me ? pr.w + " marriage" : "The marriage");
    if (mYear != null || marE) add("m", mYear, marE && marE.approx, whereWas(marE, mYear, false), marTitle);
    if (born != null) add("b", born, bornE && bornE.approx, whereWas(bornE, born, false), pr.w + " birth");
    /* THE FAMILY'S JOURNEY: the people the story says moved together («who all remained in X until 1951 when they moved to Y and later to Z»), each move one step, in the plural, naming them.
       The dead person is never one of them; a move the person's own route already holds is not drawn twice. */
    var gKeys = null;
    (told ? [] : groupKin).forEach(function (k, gi) {
      var who = namesOf(k), lab = String(k.label || ""), pl = /^the family$/i.test(lab) ? "The family\u2019s" : /^the children$/i.test(lab) ? "The children\u2019s" : who.length && who.length <= 4 ? list(who) + "\u2019s" : "Their", all = (k.stops || []).filter(function (x) { return x.info; }), prev = null, firstFrom = all.filter(function (x) { return x.role !== "move"; })[0] || null, nMove = 0, prevKey = firstFrom && firstFrom.until != null ? firstFrom.until : null, prevCc = firstFrom ? firstFrom.info.cc : null;
      all.filter(function (x) { return x.role === "move"; }).slice(0, 4).forEach(function (x, mi) {
        var nm = x.info.isCountry ? bare(x.info.name) : bare(x.info.name), cNm = cn[x.info.cc] || x.info.countryName || "", other = prevCc != null && x.info.cc && x.info.cc !== prevCc;
        var dup = rows.some(function (r) { return r.kind === "a" && !r.people && r.name === x.info.name && r.year === (x.year == null ? null : x.year); });
        if (dup) { prevKey = x.year != null ? x.year : prevKey; prevCc = x.info.cc || prevCc; return; }
        var title = mi === 0 ? (other ? pl + " arrival in " + the(x.info.isCountry ? nm : cNm || nm) : pl + " move to " + nm + (cNm && fold(cNm) !== fold(nm) ? ", " + cNm : "")) : pl + " later move to " + nm + (cNm && fold(cNm) !== fold(nm) ? ", " + cNm : "");
        var r = add("a", x.year == null ? null : x.year, false, { loc: locOf(x.info), told: true }, title);
        if (r) {
          r.people = who; r.id = "rm|a|" + (x.year != null ? x.year : "") + "|g" + (gi + 1) + "m" + (mi + 1);
          r.key = x.year != null ? x.year : prevKey != null ? prevKey - 0.25 : null;
          var together = who.length ? list(who) + ": the story has " + (who.length > 1 ? "them" : "this person") + " moving together. Look for " + (who.length > 1 ? "them" : "the person") + " on one list, as a family." : lab.replace(/^./, function (c) { return c.toUpperCase(); }) + ": the story has them moving together.";
          r.note = x.year == null ? together + " The year is not told: use the passenger and ships\u2019 lists and the naturalisation records of " + (cNm || nm) + " to find it" + (prevKey != null ? ", starting from the year of the move before (" + Math.floor(prevKey) + ")" : "") + "." : together;
          if (x.year == null) r.yearText = "year not told";
        }
        prevKey = x.year != null ? x.year : prevKey != null ? prevKey - 0.25 : prevKey; prevCc = x.info.cc || prevCc;
      });
      if (!gKeys) gKeys = k;
    });
    /* THE MARRIAGE AND THE BIRTHS OF A FAMILY THE STORY NAMES: told nowhere, but they come before the children's life told and start where the family lived */
    var spouse = people.filter(function (x) { return x.role === "spouse"; })[0], kids = people.filter(function (x) { return x.role === "child" && x.ofSubject; });
    if (!told && groupKin.length && grpHome && !marE && (spouse || kids.length)) {
      var sName = String(subject.name || "").trim().split(/\s+/)[0], sp = spouse && spouse.name ? String(spouse.name).trim().split(/\s+/)[0] : (pr.p === "His" ? "his wife" : pr.p === "Her" ? "her husband" : "their partner");
      if (spouse && (sName || subject.rel)) {
        var mr = add("m", null, false, { loc: locOf(grpHome.info), told: false, guess: true }, "The marriage of " + (sName || (subject.rel ? "your " + String(subject.rel).replace(/-/g, " ") : "the couple")) + " and " + sp);
        if (mr) { mr.yearText = "year not told"; mr.id = "rm|m||family"; mr.key = null; mr.famKey = 1; }
      }
      if (kids.length && !kids.some(function (x) { return evs(x, "born"); })) {
        var kn = kids.map(function (x) { return x.name ? String(x.name).trim().split(/\s+/)[0] : ""; }).filter(Boolean);
        var br = add("b", null, false, { loc: locOf(grpHome.info), told: false, guess: true }, kn.length ? (kn.length === 1 ? "The birth of " + kn[0] : "The births of " + list(kn)) : "The children\u2019s births");
        if (br) { br.yearText = "years not told"; br.id = "rm|b||family"; br.key = null; br.famKey = 2; }
      }
    }
    /* the generation behind: the parents' marriage, in the place the birth was, a generation before it */
    /* the parents' marriage is a few years either side of the first child's birth, not a generation before it (that is the parents' own birth): from the year the story says they met, else 12 years before the birth, to a year after it */
    if (born != null) {
      var pb = whereWas(bornE, born, false), metY = null;
      people.forEach(function (x) { (x.events || []).forEach(function (e) { var mm = e.type === "told" && /^Met your (?:father|mother|partner) in (\d{4})$/.exec(e.text || ""); if (mm && (metY == null || Number(mm[1]) < metY)) metY = Number(mm[1]); }); });
      /* THE STORY TELLS THE PARENTS' MARRIAGE (David, 30 Dec 2026: «my father met my mother cheryl and they were married in 1979» got "about 1967-1980"): when the teller's father or mother has a married year, that is the year, said as told */
      var wedTold = (subject.me || subject.role === "self") ? (function () { var out = null; ["father", "mother"].forEach(function (r) { var pp = people.filter(function (x) { return x.role === r; })[0], e = pp && evs(pp, "married"); if (e && e.year != null && !out) out = e; }); return out; })() : null;
      var pLo = metY != null && metY <= born ? metY : born - 12, pHi = born + 1;
      var pm = wedTold ? add("p", wedTold.year, !!wedTold.approx, whereWas(wedTold, wedTold.year, false), pr.w + " parents\u2019 marriage") : add("p", Math.round((pLo + pHi) / 2), true, pb, pr.w + " parents\u2019 marriage");
      if (pm && wedTold) pm.yearText = String(wedTold.year);
      else if (pm) { pm.yearText = "about " + pLo + "\u2013" + pHi; if (metY != null && metY <= born) pm.note = "The story has them meeting in " + metY + ", so the marriage is no earlier than that."; }
    }
    /* THE GENERATION BEHIND THAT: the grandparents' marriage, when the story tells a year or a place for it (the teller's own line only) */
    if (subject.me || subject.role === "self") {
      var gwed = null; ["grandfather", "grandmother"].forEach(function (r) { var pp = people.filter(function (x) { return x.role === r; })[0], e = pp && evs(pp, "married"); if (e && (e.year != null || e.place) && !gwed) gwed = e; });
      /* and their move, when the story dates it (the grandparents went to Botswana in 1955): an arrival or emigration record names where they came from; it comes between their marriage and the parents' */
      var gpp = people.filter(function (x) { return x.role === "grandfather" || x.role === "grandmother"; }), gmv = null;
      gpp.forEach(function (pp) { var kk = (f.kin || []).filter(function (k) { return k.key && k.key === pp.key; })[0]; ((kk && kk.stops) || []).forEach(function (st) { if (!gmv && st.info && st.info.name && st.year != null && st.role === "move") gmv = st; }); });
      if (gmv) { var gmr = add("a", gmv.year, false, { loc: locOf(gmv.info), told: true }, pr.w + " grandparents\u2019 move to " + (gmv.info.isCountry ? the(bare(gmv.info.name)) : bare(gmv.info.name))); if (gmr) gmr.key = -5500; }
      if (gwed) { var gm = add("m", gwed.year == null ? null : gwed.year, !!gwed.approx, whereWas(gwed, gwed.year, false), pr.w + " grandparents\u2019 marriage"); if (gm) { if (gwed.year != null) gm.yearText = String(gwed.year); gm.key = -6000; } }   /* after the parents\u2019 marriage (-5000): one generation further back */
    }
    /* ---- WHAT THE STORY TELLS WITHOUT A DATE ----------------------------------------------------------------------------------------------------------
       David (24 Dec 2026): every story that names a place or a person gets a roadmap, in the order a researcher works: the latest told move first (an arrival record names the birthplace), then the years in the
       place they left, the marriage of the couple the story names, the births of their children, the person's own birth, and the parents' marriage. Only what is told is told: a year or a place that is not
       told is said not to be, and a place worked out from the story is called a guess. Nobody moves after a death the story tells; nothing about a person leaves the page. One rule set, no special case. */
    function toldRows() {
      var first1 = function (p) { return p && p.name ? String(p.name).trim().split(/\s+/)[0] : ""; };
      var hasR = function (re) { return rows.some(function (r) { return re.test(r.id); }); };
      var PARTNER = { grandfather: "grandmother", grandmother: "grandfather", father: "mother", mother: "father" }, srel = subject.role === "self" ? subject.rel : subject.role;
      var partner = people.filter(function (x) { return x !== subject && !x.me && (x.role === "spouse" || (PARTNER[srel] && x.role === PARTNER[srel])) && (first1(x) || !first1(subject)); })[0] || null;
      if (partner && !first1(partner) && first1(subject)) partner = null;
      var kidsT = people.filter(function (x) { return x.role === "child" && first1(x) && x.ofSubject !== false; });
      var unit = [subject].concat(partner || [], kidsT).filter(first1).map(first1), said2 = String(deps.text || "");
      var fam = unit.length > 1 || (!first1(subject) && /\b(?:we|our|us|family|families)\b/i.test(said2));
      var P = subject.me ? (fam ? "Your family\u2019s" : "Your") : fam ? "The family\u2019s" : pr.w, him = fam ? "them" : pr.o, they = fam ? "they" : pr.s;
      /* the places the story puts the person (or the family) in, in order, with the year each is told, and the year they stayed until */
      var raw = kin && (kin.stops || []).length ? kin.stops : (f.route || []).filter(function (r) { return r.said !== "died"; });
      if (!raw.length) { var anyK = (f.kin || []).filter(function (k) { return !/^X\d/.test(k.key || "") && (k.stops || []).some(function (x) { return x.info && x.role !== "mention"; }); })[0]; if (anyK) raw = anyK.stops; }
      var ts = [];
      raw.forEach(function (x) {
        if (!x.info || !x.info.name || x.role === "mention" || x.role === "married" || (diedYear != null && x.year != null && x.year > diedYear)) return;
        var last2 = ts[ts.length - 1];
        if (last2 && last2.info.name === x.info.name && last2.year == null && x.year == null) { if (last2.until == null) last2.until = x.until == null ? null : x.until; return; }
        ts.push({ info: x.info, year: x.year == null ? null : x.year, until: x.until == null ? null : x.until, said: x.said || "", role: x.role || "", i: ts.length });
      });
      var tOrig = [], tMoves = [];
      ts.forEach(function (x, i) { (x.said === "moved" || (i > 0 && ((x.year != null && x.said !== "born") || (x.role === "move" && x.said !== "from"))) ? tMoves : tOrig).push(x); });
      var o0 = tOrig[0] || null, bornTold = !!(o0 && (o0.said === "born" || o0.role === "born"));
      function atOrig(note) { return o0 ? { loc: locOf(o0.info), told: false, guess: true, by: null, note: note } : { loc: NOLOC, told: false, by: null, note: note }; }
      function startNote(before) {
        var where = o0 ? bare(o0.info.name) + (o0.until != null ? " until " + o0.until : "") : "";
        return "The place and the year are not told. " + (before || "") + (o0 ? "The story puts " + (unit.length ? list(unit) : "the family") + " in " + where + ", so start there, but that is a guess to check." : "Ask the older relatives where it was, and look at the papers kept at home.");
      }
      var made = [];
      function mk(r, key, id, o) { if (!r) return null; r.key = key; if (id) r.id = id; if (o) Object.keys(o).forEach(function (k) { r[k] = o[k]; }); made.push(r); return r; }
      var years2 = ts.map(function (x) { return x.year; }).concat(ts.map(function (x) { return x.until; }), rows.map(function (r) { return r.year; })).filter(function (y) { return y != null; });
      var low = years2.length ? Math.min.apply(null, years2) : 0, high = years2.length ? Math.max.apply(null, years2) : 0;
      /* 0 · A DEATH THE READER FOUND IN THE ROUTE (the story names a place and a year of it, but no person carries the event): the record that opens the rest */
      var dd = (f.route || []).filter(function (r) { return r.said === "died" && r.info; })[0];
      if (dd) dd = { info: dd.info, year: null, approx: false };   /* the reader puts another event's year (the birth, the departure) on a route stop that says «died»: the year is never told from it, only the place */
      if (dd && !rows.some(function (r) { return r.kind === "d"; })) {
        var drow = add("d", dd.year == null ? null : dd.year, !!dd.approx, { loc: locOf(dd.info), told: true }, pr.w + " death");
        if (drow) { if (dd.year == null) drow.yearText = "year not told"; mk(drow, 99999, "rm|d|" + (dd.year == null ? "" : dd.year)); }
      }
      /* 1 · THE MOVES, the latest first once sorted: an arrival record names the birthplace and who came too */
      if (!rows.some(function (r) { return r.kind === "a"; })) tMoves.forEach(function (x, mi) {
        var prev = ts[x.i - 1] || null, nm = bare(x.info.name), cNm = cn[x.info.cc] || x.info.countryName || "";
        /* WHO MADE THIS MOVE (David, 28 Dec 2026: «he moved to chicago in 1938 with his wife hedviga and his 3 children» - the father's own wife, Cheryl, was not among them): when the kin lines of
           several people each carry this same place and year, those people moved together, named by how they are related to the teller; the subject's partner is not assumed to be one of them. */
        var movers = x.year == null ? [] : people.filter(function (pp) {
          if (pp.me) return false;
          var kk = (f.kin || []).filter(function (k) { return k.key && k.key === pp.key; })[0];
          return kk && (kk.stops || []).some(function (st) { return st.info && st.info.name === x.info.name && st.year === x.year && st.role !== "mention"; });
        }).map(function (pp) { var nmx = first1(pp), rl = String(pp.role || "").replace(/-/g, " "); return /^(?:self|child|spouse)$/.test(rl) || !rl ? nmx : "your " + rl + (nmx ? " " + nmx : ""); }).filter(Boolean);
        var famM = movers.length > 1, PM = famM ? "The family\u2019s" : P;
        var back = ts.slice(0, x.i).some(function (y) { return y.info.name === x.info.name; }), other = !prev || (prev.info.cc && x.info.cc && prev.info.cc !== x.info.cc);
        var title = back ? PM + " return to " + nm + (cNm && fold(cNm) !== fold(nm) ? ", " + cNm : "") : mi === 0 && other ? PM + " arrival in " + the(x.info.isCountry ? nm : cNm || nm) : PM + (mi > 0 ? " later" : "") + " move to " + nm + (cNm && fold(cNm) !== fold(nm) ? ", " + cNm : "");
        var after = x.year == null && prev && prev.until != null ? prev.until : null;
        var r = add("a", x.year, false, { loc: locOf(x.info), told: true }, title); if (!r) return;
        var together = famM ? list(movers) + ": the story has them moving together. Look for them on one list, as a family." : fam && unit.length ? list(unit) + ": the story has them moving together. Look for them on one list, as a family." : "";
        var how = x.year != null ? (prev && prev.until != null && prev.until <= x.year ? "The story has " + him + " in " + bare(prev.info.name) + " until " + prev.until + " and then here, so the arrival is in " + x.year + (x.year === prev.until ? " or a little after" : "") + ": search " + x.year + " first, then the years after." : "")
          : after != null ? "The year is not told. The story has " + him + " in " + bare(prev.info.name) + " until " + after + ", so look from " + after + " on." : "No year is told: use the passenger and ships\u2019 lists and the naturalisation records of " + (cNm || nm) + " to find it.";
        r.note = [together, how].filter(Boolean).join(" ");
        if (x.year == null) r.yearText = after != null ? "after " + after : "year not told";
        if (famM) r.people = movers.slice(); else if (fam) r.people = unit.slice();
        mk(r, x.year != null ? x.year : after != null ? after + 0.1 : high + 0.01 * (mi + 1), "rm|a|" + (x.year != null ? x.year : "") + "|t" + (mi + 1));
      });
      /* 2 · THE YEARS IN THE PLACE THEY LEFT: the year they left is told, the earlier years are not */
      if (o0 && o0.until != null && tMoves.length && !hasR(/\|l\|/)) {
        var lr = add("l", o0.until, false, { loc: locOf(o0.info), told: true }, P + " years in " + bare(o0.info.name));
        if (lr) { lr.yearText = "until " + o0.until; lr.note = "The story has " + him + " in " + bare(o0.info.name) + " until " + o0.until + "; the earlier years are not told. Look from " + o0.until + " backwards, in the censuses and the residence or departure papers."; if (fam) lr.people = unit.slice(); mk(lr, o0.until - 0.5, "rm|l|" + o0.until); }
      }
      /* 3 · THE MARRIAGE OF THE COUPLE THE STORY NAMES, before their first child */
      var coupleNamed = first1(subject) && partner && first1(partner), parentsOnly = !first1(subject) && partner && !first1(partner) && /^(?:father|mother)$/.test(subject.role === "self" ? partner.role : subject.role);
      if (!rows.some(function (r) { return r.kind === "m"; }) && (coupleNamed || (!subject.me && !first1(subject) && partner && !first1(partner)))) {
        var mp = [subject, partner].map(function (x) { var e = evs(x, "married"); return e && e.place && places[e.place] ? places[e.place] : null; }).filter(Boolean)[0] || null;
        var mtitle = coupleNamed ? "The marriage of " + first1(subject) + " and " + first1(partner) : "Your parents\u2019 marriage";
        var before = kidsT.length ? "It is before the children. " : "";
        var mr = add("m", null, false, mp ? { loc: locOf(mp), told: true } : atOrig(startNote(before + (diedYear != null ? "Look from the death in " + diedYear + " backwards. " : ""))), mtitle);
        if (mr) { mr.yearText = "year not told"; if (mp) mr.note = "The year is not told. " + before.trim(); mk(mr, low - 1, "rm|m||family"); }
      }
      /* 4 · THE BIRTHS OF THE CHILDREN THE STORY NAMES */
      if (kidsT.length && !kidsT.some(function (x) { return evs(x, "born"); }) && !rows.some(function (r) { return r.kind === "b" && r.people; })) {
        var kn = kidsT.map(first1);
        var br = add("b", null, false, atOrig(startNote(diedYear != null ? "Look from the father\u2019s death in " + diedYear + " backwards: they were born before it. " : "Look from the marriage forwards. ")), kn.length === 1 ? "The birth of " + kn[0] : "The births of " + list(kn));
        if (br) { br.yearText = "years not told"; br.people = kn; mk(br, low - 2, "rm|b||kids"); }
      }
      /* 5 · THE PERSON'S OWN BIRTH: the place they came from is the first place to look, whether or not the story says «born»; a place they only LIVED in is a guess, and is said to be */
      var cameFrom = !!(o0 && (bornTold || o0.said === "from" || o0.role === "origin"));
      function spec(x) { return x ? { loc: locOf(x.info), told: !!(x.said === "born" || x.role === "born"), by: null, guess: !(x.said === "born" || x.role === "born" || x.said === "from" || x.role === "origin") } : { loc: NOLOC, told: false, by: null }; }
      function birthNote(p, at2, extra) {
        var me = p === subject && subject.me, pp = p === subject ? pr : pronounOf(Object.assign({}, p, { rel: p.rel || p.label || p.role }), f), sub = me ? (fam ? "your family" : "you") : pp.s, gen = me ? (fam ? "your family’s" : "your") : pp.p.toLowerCase();
        var plc = at2.loc.info ? bare(at2.loc.info.name) : "", t = [];
        if (!plc) t.push("Not told where " + (me ? (fam ? "they were" : "you were") : pp.s === "they" ? "they were" : sub + " was") + " born. Ask the older relatives first, and look at the papers kept at home.");
        else if (at2.told) t.push("The year is not told.");
        else if (at2.guess) t.push("Not told where " + (me ? (fam ? "they were" : "you were") : pp.s === "they" ? "they were" : sub + " was") + " born. The story has " + (me ? (fam ? "your family" : "you") : pp.o) + " living in " + plc + ", so start there, but that is a guess to check.");
        else t.push("No town is told. The story gives " + plc + " as the place " + sub + " came from.");
        if (extra) t.push(extra);
        return t.join(" ");
      }
      function birthOf(p, key, at2) {
        var multi = tOrig.length > 1 && !bornTold ? "The story names " + list(tOrig.map(function (x) { return bare(x.info.name); })) + " without saying which was " + (p === subject && !subject.me ? pr.p.toLowerCase() : "the") + " birthplace: try each." : "";
        var who = p === subject ? pr.w : (first1(p) || "Their") + (first1(p) ? "’s" : "");
        var title = p === subject && subject.me ? (fam ? "Your family’s births" : "Your birth") : who + " birth";
        var r = add("b", null, false, at2, title); if (!r) return;
        r.yearText = "year not told";
        r.note = birthNote(p, at2, [p === subject && subject.me && fam ? "No names or years are told, so start from the oldest papers a relative holds: a certificate names the parents and the parish." : "", diedYear != null && p === subject ? "It is before the death in " + diedYear + "." : "", multi].filter(Boolean).join(" "));
        mk(r, key, "rm|b||" + (p === subject ? "self" : first1(p) || "x"));
      }
      var hasSelfBirth = rows.some(function (r) { return r.kind === "b" && !r.people; }), birthAt = spec(o0);
      if (!hasSelfBirth && !adoptive && !(subject.me && !fam && !o0 && !tMoves.length && !rows.some(function (r) { return r.kind === "d"; }))) birthOf(subject, low - 3, subject.me && !o0 && tMoves.length ? { loc: NOLOC, told: false, by: null, note: "Not told where the family was before the move. The arrival papers in the step before name the birthplace: start there." } : birthAt);
      /* the other ancestor the story names (the grandmother beside the grandfather): her own birth, in the place she came from */
      if (partner && first1(partner) && !subject.me && !hasR(new RegExp("\\|b\\|\\|" + first1(partner).replace(/[^\w]/g, "") + "$"))) {
        var pk = (f.kin || []).filter(function (k) { return k.key && k.key === partner.key; })[0], po = pk && (pk.stops || []).filter(function (x) { return x.info && x.role !== "mention" && x.role !== "married"; })[0];
        if (po) birthOf(partner, low - 3.5, spec(po));
      }
      /* EVERY OTHER PERSON THE STORY SENDS FROM A PLACE (David, 28 Dec 2026: «my grandfather ivan was from senj ... ivan was my father»): the roadmap is about one person, but a grandparent the story says came from a
         town has a birth in that town's books, and the plan must not leave it out because the teller's father had the dated marriage. */
      people.forEach(function (pp, pi) {
        if (pp === subject || pp === partner || pp.me || !first1(pp) || !/^(?:great[- ]|grand|father|mother)/.test(String(pp.role || ""))) return;
        var pk2 = (f.kin || []).filter(function (k) { return k.key && k.key === pp.key; })[0], o2 = pk2 && (pk2.stops || []).filter(function (x) { return x.info && x.info.name && (x.role === "origin" || x.said === "from" || x.said === "born"); })[0];
        if (!o2) return;
        var rel2 = String(pp.role).replace(/-/g, " "), bid = "rm|b||" + rel2.replace(/[^\w]/g, "") + first1(pp).replace(/[^\w]/g, "");
        if (hasR(new RegExp(bid.replace(/\|/g, "\\|") + "$"))) return;
        var r2 = add("b", null, false, { loc: locOf(o2.info), told: o2.said === "born" || o2.role === "born", by: null, guess: !(o2.said === "born" || o2.role === "born" || o2.said === "from" || o2.role === "origin") }, "Your " + rel2 + " " + first1(pp) + "\u2019s birth");
        if (r2) {
          r2.yearText = "year not told";
          r2.note = "No town is told. The story gives " + bare(o2.info.name) + " as the place " + first1(pp) + " came from." + (anchorY != null ? " The year is not told: " + first1(pp) + " was an adult by " + anchorY + ", so look in the years before." : "");
          mk(r2, low - 3.6 - pi * 0.01, bid);
        }
      });
      /* 6 · THE GENERATION BEHIND: the parents' marriage, where the person's birth is (and no year is told) */
      if (!subject.me && !rows.some(function (r) { return r.kind === "p"; }) && born == null) {
        var pm2 = add("p", null, false, birthAt, pr.w + " parents\u2019 marriage");
        if (pm2) { pm2.yearText = "before " + pr.p.toLowerCase() + " birth"; pm2.note = birthNote(subject, birthAt, "").replace(/^The year is not told\.$/, "The year is not told, but it is before " + pr.p.toLowerCase() + " birth.").replace(/Not told where \w+ (?:was|were) born\./, "Not told where it was."); mk(pm2, -5000, "rm|p||told"); }
      }
      /* THE ADOPTEE (the story says «adopted»): the adoption is the step with a place and a year, and the birth entry before it is what the adoption file can lead to */
      if (adoptive && !rows.some(function (r) { return r.kind === "o"; })) {
        var ad = o0, ay = ad && ad.year != null ? ad.year : null;
        var orow = add("o", ay, false, ad ? { loc: locOf(ad.info), told: true } : { loc: NOLOC, told: false }, "Your adoption");
        if (orow) { orow.note = (ad ? "" : "No place is told. ") + "Adoption records are usually sealed or restricted: ask the adoption-information service or the court of the place first, for the adoption file and the original birth record."; mk(orow, ay != null ? ay : high + 0.01, "rm|o|" + (ay != null ? ay : "")); }
        var ob = add("b", null, false, ad ? { loc: locOf(ad.info), told: false, guess: true, note: "The place and the year of your birth are not told" + (ay != null ? ": it is before the adoption in " + ay : "") + ". The adoption file can name them; until you have it, " + bare(ad.info.name) + " is only a guess, because adoptions are often made near where the child was born." } : { loc: NOLOC, told: false }, "Your original birth entry");
        if (ob) { ob.yearText = "before " + (ay != null ? ay : "the adoption"); mk(ob, (ay != null ? ay : 0) - 1, "rm|b||orig"); }
      }
      /* A STORY WITH A PLACE AND NOBODY IN IT («We came from Cork»): the arrival is looked for where they ended, and the places they left are the origin */
      if (subject.me && !tMoves.length && o0 && !adoptive && !rows.some(function (r) { return r.kind === "a"; })) {
        var rr = add("a", null, false, { loc: NOLOC, told: false }, P + " arrival");
        if (rr) { rr.yearText = "year not told"; rr.note = "Where and when " + they + (they === "you" ? " arrived" : " arrived") + " is not told. The story says " + they + (they === "you" ? " come" : " came") + " from " + bare(o0.info.name) + ". Ask the family where they settled: the arrival papers there name the birthplace."; mk(rr, high + 0.01, "rm|a||told"); }
      }
    }
    if (told || rows.length < 2) toldRows();
    if (!rows.length) return null;
    /* backwards from the most recent: dated events by year, the undated by where such a record usually falls */
    /* the family's marriage and births have no year: they come just before the earliest year the story tells, the marriage first (it names both families) */
    var earliest = rows.filter(function (r) { return !r.famKey && r.year != null; }).map(function (r) { return r.year; }).sort(function (a, b) { return a - b; })[0];
    rows.forEach(function (r) { if (r.famKey) r.key = (earliest != null ? earliest : 0) - r.famKey; });
    rows.forEach(function (r) { if (r.key == null) r.key = r.kind === "m" ? (born != null ? born + 25 : 0) : 0; if (r.kind === "p") r.key = -5000; });
    rows.sort(function (a, b) { return b.key - a.key; });
    rows.forEach(function (r, i) {
      r.n = i + 1; r.badge = i === 0 ? "Do this now" : "After step " + i; if (i > 0) r.sources = r.sources.slice(0, 2);
      r.yearText = r.yearText || (r.year != null ? (r.approx ? "about " : "") + r.year : "year not told");
      var nx = rows[i + 1]; r.next = nx ? "Next: step " + (i + 2) + ", " + nx.what.replace(/^./, function (c) { return c.toLowerCase(); }) + ", uses what you write down here." : "That is as far back as the story reaches. What you write down here starts the next generation.";
    });
    return { who: (subject.name && subject.name.trim()) || (subject.me ? "you" : "your " + String(subject.rel || subject.role || "relative").replace(/-/g, " ")), steps: rows, visible: 4 };
  }

  /* ---- build ------------------------------------------------------------------------------------------------------------------------------- */
  function build(g, deps) {
    deps = deps || {};
    var base = deps.base || "/", countries = {}, f = (g && g.facts) || {}, win = yearsOf(g), an = anchorOf(g);
    Object.keys(deps.countries || {}).forEach(function (k) { var v = deps.countries[k]; countries[k] = typeof v === "string" ? v : (v && (v.name || v.n)) || k; });
    deps.countries = countries;
    var out = { anchor: null, notes: [], sections: [], today: [], gaps: [] };
    (f.groupNotes || []).forEach(function (n) { out.notes.push(n); });   /* «my father was one of four brothers»: which of them he is, is not told */
    if (!an) {
      out.notes.push("The plan needs a place the Atlas knows. Add where it happened, with the country (for example “Gallignana, Croatia”).");
      try { out.roadmap = roadmapOf(g, deps, null); } catch (e) { if (globalThis.__RMDEBUG) console.error(e.stack); out.roadmap = null; }   /* a story with a name and no place still has a roadmap: the person's own records */
      return out;
    }
    var info = an.info, cname = countries[info.cc] || info.countryName || "", where = info.name + (cname ? ", " + cname : "");
    var region = pickRegion(info, deps.regions, countries), eras = erasFor(region, win);
    var surname = f.sheet ? [f.sheet.surname].concat(f.sheet.sugSurname || []).filter(Boolean).join(" / ") : (function () { var n = String(f.name || "").trim().split(/\s+/); return n.length > 1 ? n[n.length - 1] : ""; })();
    var mid = f.sheet && f.born ? f.born : win ? Math.round((win.lo + win.hi) / 2) : null;   /* a record copied out asks for one birth: write about that year */
    out.anchor = { name: info.name, cc: info.cc, where: where, ground: an.village ? { name: an.village.name, lat: an.village.lat, lon: an.village.lon } : null, href: info.href || (base + "place/" + (info.row && info.row.i) + "/"), lat: info.lat, lon: info.lon, region: region ? region.label : "", years: win };
    if (an.note) out.notes.push(an.note);
    var altSay = []; (an.alts || []).forEach(function (a) { var t = a.n + (countries[a.cc] ? ", " + countries[a.cc] : ""); if (t !== where && altSay.indexOf(t) < 0) altSay.push(t); });
    if (altSay.length) out.notes.push("“" + info.name + "” could also be " + altSay.slice(0, 2).join(" or ") + ". If you meant one of those, change the place in your story.");
    /* an Orthodox family's books are not the Catholic parish's: say so once, where the story says it */
    if (f.faith === "orthodox") out.notes.push("The story says Orthodox. Orthodox parishes kept their own register books, apart from the Catholic ones, so check which confession each book listed here is for." + (info.cc === "HR" ? " For Dalmatia, the state archives in Zadar and Šibenik list Orthodox and Cyrillic books in their own inventories: they are under “collections held elsewhere” on the Croatia page." : ""));
    /* any other faith the story tells (story-engine.js `faithOf` holds the one word list): one plain line on which kind of record to look for, and a link only to a provider the Atlas holds */
    else if (FAITH_GUIDE[f.faith]) {
      var fg = FAITH_GUIDE[f.faith]; out.notes.push("The story says " + fg.name + ". " + fg.say);
      var fp = fg.prov && fg.prov(info.cc), fr = fp && deps.provById && deps.provById[fp];
      if (fr && fr.url && /^https:\/\//.test(fr.url)) out.faithLinks = [{ t: fr.name || fp, href: fr.url }];
    }

    /* AN ADOPTION STORY ("I was adopted in Sydney in 1965; I am looking for my birth mother"): the registers it names are sealed or restricted, and the way in is not a register search. Generic wording only; nothing is claimed about a particular service beyond what the Atlas holds. */
    var adoptive = /\badopt(?:ed|ion|ive)\b|\b(?:birth|biological|natural)\s+(?:mother|father|parents?)\b/i.test(String(deps.text || ""));
    if (adoptive) out.notes.push("The story is about an adoption. Adoption records are usually sealed or restricted. They are released through the adoption-information service or the court of the place where the adoption was made (" + (info.cc === "AU" ? "in Australia each state and territory has its own" : "ask the courts and the civil registry of " + (cname || info.name)) + "), not through an ordinary register search: ask that service first for the original birth record and any adoption file.");
    function item(title, why, o) { o = o || {}; return { title: clip(title, 140), why: clip(why, 220), detail: o.detail ? clip(o.detail, 360) : "", href: o.href || "", tag: o.tag || "", gap: !!o.gap, draft: o.draft || null, _a: o._a }; }
    function section(key, title, items) { if (items.length) out.sections.push({ key: key, title: title, items: items }); }

    /* 1 · AT YOUR DESK */
    var desk = [];
    if (adoptive) desk.push(item("Adoption records: ask the adoption-information service or the court first", "Adoption files and the original birth record are usually sealed or restricted. The service or court of " + (cname || info.name) + " says who may apply and what can be released; the registers listed below are for the wider family.", { tag: "adoption", gap: true }));
    desk.push(item("The Atlas's page for " + info.name, "Every register the Atlas lists for it, who holds it and what it costs, in one place.", { href: out.anchor.href, tag: "start here" }));
    var cols = (info.cols || []).filter(function (c) { return c; });
    var scored = cols.map(function (c) { var known = typeof c.from === "number", ov = win && known ? (Math.min(c.to || c.from, win.hi) - Math.max(c.from, win.from)) : win ? -0.5 : 0; return { c: c, ov: ov, known: known }; })
      .filter(function (x) { return !win || x.ov >= 0 || !x.known; })
      .sort(function (a, b) { return (a.known ? 0 : 1) - (b.known ? 0 : 1) || (ACC[a.c.access] != null ? ACC[a.c.access] : 8) - (ACC[b.c.access] != null ? ACC[b.c.access] : 8) || b.ov - a.ov; });
    scored.slice(0, 4).forEach(function (x) {
      var c = x.c, kinds = (c.kinds || []).map(function (k) { return k === "b" ? "births" : k === "m" ? "marriages" : k === "d" ? "deaths" : k; }).join(", ");
      var vt = (c.title || "Register").replace(/\s+/g, " ").trim(), vr = c.from ? c.from + (c.to && c.to !== c.from ? "–" + c.to : "") : "";
      var inside = x.known && win ? insideSay(c, win, deps.spansOf) : null;
      desk.push(item(clip(vt, 80) + (vr && vt.indexOf(String(c.from)) < 0 ? " (" + vr + ")" : ""),
        !x.known ? "The Atlas does not state this volume's years: open it to see if it holds yours." : inside != null ? inside : win ? "Covers " + Math.max(c.from, win.from) + (Math.min(c.to || c.from, win.hi) > Math.max(c.from, win.from) ? "–" + Math.min(c.to || c.from, win.hi) : "") + ", inside the years of your story." : "A register the Atlas lists for this place.",
        { detail: (kinds ? kinds + ": " : "") + (ACC_SAY[c.access] || ACC_SAY.unsurveyed) + (c.provider ? ", at " + ((deps.provById && deps.provById[c.provider] && deps.provById[c.provider].name) || c.provider) : ""), href: c.url || "", tag: c.access === "free" ? "free" : c.access === "account" ? "free account" : "" }));
    });
    if (!cols.length) {
      desk.push(item("The Atlas lists no register volume for " + info.name, "That is a gap in the Atlas, not proof the books do not exist: the place's own page names the region's archive.", { gap: true, href: out.anchor.href }));
    } else if (win && !scored.length && cols.some(function (c) { return typeof c.from === "number"; })) {
      var known = cols.filter(function (c) { return typeof c.from === "number"; }), lastTo = Math.max.apply(null, known.map(function (c) { return c.to || c.from; })), firstFrom = Math.min.apply(null, known.map(function (c) { return c.from; }));
      desk.push(item("None of the listed volumes cover your years", "The volumes the Atlas lists for " + info.name + " run " + firstFrom + "–" + lastTo + "; your story's years are " + win.lo + (win.hi > win.lo ? "–" + win.hi : "") + ". Records after that are on paper: see Write to.", { gap: true, href: out.anchor.href }));
    } else if (win && scored.length && (function () { var k = cols.filter(function (c) { return typeof c.from === "number"; }); return k.length && Math.max.apply(null, k.map(function (c) { return c.to || c.from; })) < win.hi; })()) {
      desk.push(item("The listed volumes stop at " + Math.max.apply(null, cols.filter(function (c) { return typeof c.from === "number"; }).map(function (c) { return c.to || c.from; })), "Later records exist on paper, at the registry office or the archive, not online: see Write to.", { gap: true }));
    }
    /* WHERE TO START: for every country the story goes to, the country's own sources ranked by what each says it holds (see starters), the story's first place first. They are not
       desk lines: story-family.js draws them inside the card of each place the Atlas holds no book for (the first such place of a country; the rest point to it). */
    var soldier = /\b(?:soldier|army|navy|war|regiment|enlisted|conscript|veteran|military|killed in action)\b/i.test(JSON.stringify((g && g.life) || {}));
    var seenPl = {}; out.starts = [];
    var others = [info].concat((f.route || []).map(function (r) { return r && r.info; }));
    (f.kin || []).forEach(function (k) { (k.stops || []).forEach(function (st) { if (st && st.info && st.role !== "mention") others.push(st.info); }); });
    others.forEach(function (ri) {
      var key = ri && ri.cc && ri.name ? ri.cc + "|" + ri.name : ""; if (!key || seenPl[key] || out.starts.length >= 10) return; seenPl[key] = 1;
      var cn = countries[ri.cc] || ri.countryName || ri.name, list = starters(ri.provs, soldier, 3, { lat: ri.lat, lon: ri.lon }, cn);
      if (list.length) out.starts.push({ cc: ri.cc, country: cn, place: ri.name, items: list.map(function (x, i) { return { title: x.p.name, say: startSay(x.p, cn), href: x.p.url, access: ACC_SAY[x.p.access] || "", first: i === 0 && x.score > 0 }; }) });
      else {   /* a place the Atlas lists no first stop for still gets somewhere to go: the registry the table names for the country, or the Atlas's own page for it, never a bare heading */
        var gg = goFor("b", { cc: ri.cc, name: ri.name, info: ri }, null, { base: base, text: deps.text });
        if (gg) out.starts.push({ cc: ri.cc, country: cn, place: ri.name, items: [gg].concat(gg.more || []).slice(0, 2).map(function (x, i) { return { title: x.t, say: clip(String(x.say || "").split(/(?<=[.!?])\s+/)[0], 220), href: x.href, access: "", first: i === 0 && !x.atlas }; }) });
      }
    });
    section("desk", "Start at your desk", desk);

    /* 2 · THE PAPER AND THE ERA: whose archive held it, in which years */
    if (win && eras.length) {
      var ev = eras.slice(0, 4).map(function (e) {
        var names = (e.filedUnder || []).map(function (id) { return (deps.provById && deps.provById[id] && deps.provById[id].name) || (info.pname && info.pname[id]) || id; });
        return item(e.from + "–" + e.to + ": " + e.polity, "Records follow the state of the year, so these are the years to look for in " + (names[0] || "its archive") + ", not today's country.",
          { detail: (names.length ? "Filed under " + names.join(", ") + ". " : "") + (e.note && TRAP.test(e.note) ? clip(e.note, 240) : ""), tag: e.note && /THE TRAP/.test(e.note) ? "the trap" : "" });
      });
      section("era", "Whose paper it was, and when", ev);
    } else if (!win) {
      section("era", "Whose paper it was, and when", [item("Give a year, even a rough one", "The plan can then say who held " + info.name + " then and where its records are filed. A decade is enough: “born in the 1910s”.", { gap: true })]);
    }

    /* 3 · WRITE TO */
    var wr = [], ar = deps.archives || [], seen = Object.create(null);
    function contactLine(a) {
      var bits = [];
      if (a.email) bits.push(a.email + (STATE_SAY[a.state] ? " (" + STATE_SAY[a.state] + ")" : ""));
      if (a.form) bits.push("contact form on its website");
      if (a.tel) bits.push(a.tel);
      if (a.post) bits.push(a.post);
      (a.branches || []).forEach(function (b) { bits.push(b.name + " " + b.tel); });
      return bits.length ? "The Atlas holds: " + bits.join(" · ") : "The Atlas holds no address or email for it: use the website to find the contact.";
    }
    function addArch(a, why, km) {
      if (!a || seen[a.id]) return; seen[a.id] = 1;
      var it = item(a.name, why, { detail: (km != null ? km + " km away. " : "") + contactLine(a), href: a.url, tag: a.email ? "has an email" : a.form ? "has a contact form" : "", draft: null, _a: a });
      it.links = contactLinks(a); it._km = km; wr.push(it);
    }
    /* an archive that keeps this very ground (the village's, where there is one) comes before the nearest of the rest; one that keeps other ground is left out */
    var here = an.village || info, keeps = function (a) { return !a.serves || !!deps.serves && deps.serves(a, here); };
    ar = ar.filter(keeps);
    ar.filter(function (a) { return a.serves; }).forEach(function (a) { addArch(a, a.serves.say || "The Atlas lists it for this ground.", info.lat != null && a.lat != null ? Math.round(hav(info.lat, info.lon, a.lat, a.lon)) : null); });
    var eraIds = {}; eras.forEach(function (e) { (e.filedUnder || []).forEach(function (id) { eraIds[id] = 1; }); });
    var byId = {}; ar.forEach(function (a) { byId[a.id] = a; });
    Object.keys(eraIds).forEach(function (id) { var a = byId[id]; if (a && a.cc === info.cc) addArch(a, "The Atlas files " + info.name + "'s records under this archive for the years of your story.", info.lat != null && a.lat != null ? Math.round(hav(info.lat, info.lon, a.lat, a.lon)) : null); });
    if (info.lat != null) ar.map(function (a) { return { a: a, km: hav(info.lat, info.lon, a.lat, a.lon) }; })
      .filter(function (x) { return x.km <= 120 && x.a.cc === info.cc && /archive|diocesan/.test(x.a.kind); }).sort(function (x, y) { return x.km - y.km; }).slice(0, 3)
      .forEach(function (x) { addArch(x.a, x.a.kind === "diocesan" ? "The diocese keeps its parishes' registers, and often copies from the year before the state took over." : "The nearest " + (x.a.kind === "national-archive" ? "national" : "state/regional") + " archive: it holds or can say who holds the registers.", Math.round(x.km)); });
    wr = wr.slice(0, 4);
    var kept = !win || win.lo < 1946 ? wr.filter(function (i) { return i._a && i._a.serves; })[0] : null;   /* church registers: the books asked for were written before state registration */
    var dTo = wr.filter(function (i) { return i._a && i._a.kind === "regional-archive"; })[0] || wr[0];
    [kept, dTo].forEach(function (i) { if (i) i.draft = draft(info.cc, an.village ? bare(an.village.name) + " (" + info.name + ")" : info.name, surname, mid); });
    if (wr.length) wr.push(item("The registry office (matični ured / registrar / comune) of today's municipality", "Civil registers from the 1800s on are usually kept by the office of the municipality where the event happened, until they pass to an archive.", { gap: true, detail: "The Atlas does not list municipal registry offices: search for the name of the municipality with the word for registry office." }));
    section("write", "Write to", wr);

    /* 3b · ASK THE VILLAGE, and what the online books cannot show: only where the story's years are within living memory */
    var vg = [], nowY = deps.year || new Date().getFullYear(), ground2 = an.village || info, adm = (ground2.p && ground2.p.admin) || {}, vn = bare(ground2.name);
    var townSeat = !an.village && (adm.adm2 === "Grad " + vn || adm.adm1 === vn);
    if (win && win.hi >= nowY - 100 && !ground2.isCountry) {
      var q = function (words) { return "https://duckduckgo.com/?q=" + encodeURIComponent(words); }, muni = String(adm.adm2 || "").replace(/^Grad /, ""), ctx = vn + (muni && muni !== vn ? " " + muni : muni ? "" : cname ? " " + cname : ""), hr = ground2.cc === "HR";
      if (!townSeat) {
        var add = function (title, why, links) { var it = item(title, why, {}); it.links = links; vg.push(it); };
        if (hr) add("A folklore and culture society (KUD) for " + vn, "If there is one, its older members may know the families. The Atlas does not know whether there is: search, and check the official register of associations.", [{ t: "Search “KUD " + ctx + "”", href: q("KUD " + ctx) }, { t: "Official registers of associations", href: "https://registri-npo-mpu.gov.hr/" }]);
        add("Local history and heritage groups for " + vn, "People who collect a place’s history may know which families lived there.", [{ t: "Search for heritage groups", href: q(hr ? ctx + " udruga povijest baština" : ctx + " local history heritage society") }]);
        add("Village groups on social media", "Ask whether anyone remembers the family. " + NO_LIVING, [{ t: "Search Facebook groups for " + vn, href: "https://www.facebook.com/search/groups/?q=" + encodeURIComponent(vn) }]);
      }
      var lastBook = Math.max.apply(null, [0].concat([].concat(info.cols || [], (an.village && an.village.cols) || []).map(function (c) { return c && typeof c.from === "number" ? c.to || c.from : 0; })));
      var rec2 = item("Recent records and living relatives", (lastBook ? "The books the Atlas lists for " + bare(info.name) + " stop in " + lastBook + ". " : "The Atlas lists no dated books for " + bare(info.name) + ". ") + "FamilySearch does not hold everything: finding nothing there is not proof.",
        { detail: hr ? "State registers are with the registry office (matični ured). The registrar lets the person concerned, close family, an adoptive parent or guardian inspect them; anyone else needs a legal interest. Local people are often the way to living relatives." : "Recent civil entries are usually with the registry office of the place, which may limit who can see them. Local people are often the way to living relatives." });
      if (hr) rec2.links = [{ t: "Source: State Registers Act, art. 44", href: HR_ACT_NOW }];
      vg.push(rec2);
    }
    section("village", townSeat ? "Recent records" : "Ask the village", vg);

    /* 4 · LOOK NEARBY */
    var nb = [], years = win ? [win.lo, win.hi] : null;
    /* the same neighbours the place card shows (atlas-summary.js `neighbours`), each with the registers that meet the story's years */
    ((an.village || info).neigh || []).forEach(function (x) {
      var km = Math.max(1, Math.round(x.km)), vs = deps.pickVolumes ? deps.pickVolumes(x.info, years, 3) : [];
      var it = item(x.info.name, "A place " + km + " km away" + (x.books ? " with " + x.books + " volume" + (x.books === 1 ? "" : "s") + " in the Atlas" : " (the Atlas lists no volumes for it)") + ": families often married, baptised or were buried in the next parish." + (x.doubt ? " Position doubtful: the name says " + x.doubt.of + ", " + x.doubt.km + " km from this point." : ""),
        { href: x.info.href, tag: km + " km", detail: vs.length && years && !vs[0].fits ? "None of its FamilySearch registers meets your years; the nearest in time:" : "" });
      it.regs = vs.map(function (v) { var yr = v.from ? v.from + (v.to && v.to !== v.from ? "\u2013" + v.to : "") : ""; return { text: clip(v.t, 70) + (yr && v.t.indexOf(String(v.from)) < 0 ? " (" + yr + ")" : ""), href: v.url }; });
      nb.push(it);
    });
    /* today's administrative home, only where the Atlas holds it, and always saying WHICH place: a village beside the told town may be in another municipality */
    var adOf = function (i) { var a = i && i.p && i.p.admin; return a && (a.adm1 || a.adm2) ? a : null; }, adPlace = an.village && adOf(an.village) ? an.village : info, ad = adOf(adPlace);
    if (ad) nb.unshift(item("Today " + bare(adPlace.name) + " is in " + [ad.adm2, ad.adm1].filter(Boolean).join(", "), "The modern district and county: the offices and local archives that exist now are named for these." + (an.village && adPlace === info ? " The Atlas holds none for " + bare(an.village.name) + " itself, which may be in another municipality." : ""), {}));
    /* today's parish, only where a diocese's own list names the village: never read back into the story's years */
    var parish = null; (deps.archives || []).forEach(function (a) { ((a.serves && a.serves.parishes) || []).forEach(function (x) { var g2 = an.village || info, ad2 = g2.p && g2.p.admin; if (!parish && ad2 && ad2.adm1 === x.county && x.villages.indexOf(bare(g2.name)) > -1) parish = x; }); });
    if (parish) nb.push(item("Today’s parish for " + bare((an.village || info).name) + ": " + parish.name, "The diocese lists the village among this parish’s villages today.", { detail: parish.note, href: parish.url }));
    if (!/^(?:AU|NZ|US|CA|IE|GB)$/.test(info.cc || "")) nb.push(item("The district and court seats of the time, and the parish next door", parish ? "The Atlas does not hold the district (kotar / Bezirk / contea) or court seats of past states, nor which parish served a village in a past year." : "The Atlas does not hold the district (kotar / Bezirk / contea) or court seats of past states, nor a list of parishes.", { gap: true, detail: "Ask the archive in Write to which parish the village belonged to in your years: it is usually one line." }));
    section("near", "Look nearby", nb);

    /* 4b · WHERE THE FAMILY NAMES ARE MOST COMMON (Croatia, 2021 census: ranks only; see censusWhere in story-engine.js) */
    var cen = g.names && g.names.census, nm = [];
    if (cen && cen.rows) {
      var nth = function (n) { return n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || "th"); };
      var look = function (name) { var out2 = [], seen = {}; ((g.people) || []).forEach(function (pe) { var sn = pe.surname; if (sn && pe.surnameTyped === name) (sn.links || []).forEach(function (l) { if (!seen[l.url]) { seen[l.url] = 1; out2.push({ t: "Look up on " + l.name, href: l.url }); } }); }); return out2.slice(0, 2); };
      cen.rows.forEach(function (r) {
        var link = function (a) { return a && a.place ? base + "place/" + encodeURIComponent(a.place) + "/" : ""; }, it;
        if (r.areas.length) {
          var top = r.areas.slice(0, 3).map(function (a) { return a.n + " (" + nth(a.rank) + ")"; }), near = r.areas.filter(function (a) { return a.km != null; }).sort(function (a, b) { return a.km - b.km; })[0];
          it = item((r.as || r.name) + ": ranks highest in " + top.join(", "), "Its rank among each place's surnames in the 2021 census" + (near && cen.home ? ". Nearest to " + cen.home.name + ": " + near.n + ", " + near.km + " km, where it is " + nth(near.rank) : "") + ".",
            { detail: "Where a name is common is a good place to ask about it and to read the parish. It does not show that anyone there is your family.", href: link(near || r.areas[0]), tag: r.areas.length + (r.areas.length === 1 ? " place" : " places") });
        } else {
          it = item((r.as || r.name) + ": in no town's ten most common surnames", (r.counted != null ? "The 2011 census counted " + r.counted + " people with it in all of Croatia." : r.below ? "In 2011 fewer than ten people had it, or none." : "The 2021 lists do not hold it, which is not proof nobody there has it.") + " A rare name is worth searching everywhere you look.", { gap: true });
          it.advice = "A rare name is worth searching everywhere you look.";
        }
        it.links = look(r.name); nm.push(it);
      });
      if (cen.around.length && cen.home) { nm.push(item("The common surnames around " + cen.home.name + " today", cen.around.map(function (a) { return a.n + " " + a.km + " km"; }).join(", ") + ": compare them with the godparents and witnesses in the registers. They are today's names, not those of your years.",
        { detail: cen.around[0].n + ": " + cen.around[0].names.join(", ") + ".", href: cen.around[0].place ? base + "place/" + encodeURIComponent(cen.around[0].place) + "/" : "" }));
        nm[nm.length - 1].advice = "Compare the common surnames around " + cen.home.name + " with the godparents and witnesses in the registers. They are today's names, not those of your years."; }
      if (nm.length) nm[nm.length - 1].detail = (nm[nm.length - 1].detail ? nm[nm.length - 1].detail + " " : "") + "Source: Croatian Bureau of Statistics (DZS), Census 2021.";
    }
    section("names", "Where the family names are most common", nm);

    /* 5 · ON THE GROUND: burial grounds */
    var gr = ground(deps.cemeteries, an.village || info, item);
    section("ground", "Where it would be on the ground", gr);

    /* 6 · WHAT WAS HAPPENING: events whose mapped area holds the place, in the years the people were alive */
    var hp = [], evs = (deps.mort && deps.mort.events) || [];
    if (win && info.lat != null) {
      var stops = [{ n: info.name, y: info.lat, x: info.lon }]; (f.kin || []).concat([{ stops: f.route || [] }]).forEach(function (k) { (k.stops || []).forEach(function (s) { if (s.info && s.info.lat != null && s.info !== info && stops.length < 6 && s.info.cc === info.cc) stops.push({ n: s.info.name, y: s.info.lat, x: s.info.lon }); }); });
      evs.filter(function (e) { return e.poly && e.t >= win.lo && e.f <= win.hi; }).forEach(function (e) {
        var s = stops.filter(function (p) { return (e.poly || []).some(function (ring) { return inRing([p.y, p.x], ring); }); })[0];
        if (s && hp.length < 5) hp.push(item(e.n + " (" + e.f + (e.t !== e.f ? "–" + e.t : "") + ")", s.n + " lies inside the area mapped for this event, in years your story's people were alive.", { href: base + "history/", detail: "The atlas can say the place was in the area; it cannot say anyone in your family was harmed." }));
      });
    }
    if (!hp.length) hp.push(item(win ? "No mapped mass-mortality event covers " + info.name + " in your years" : "Give a year to see what the place went through", win ? "The Atlas maps 75 such events; none has " + info.name + " inside its area while the people in your story were alive. That says nothing about ordinary hard years." : "Events are matched to the years of the story.", { gap: true }));
    section("happening", "What was happening", hp);

    /* 7 · THEIR MOVES */
    var mv = [], lines = [];
    var main = (f.route || []).filter(function (r) { return r && r.info; });
    if (main.length > 1) lines.push({ label: "The person in the story", stops: main });
    (f.kin || []).forEach(function (k) { var ss = (k.stops || []).filter(function (s) { return s.info && s.role !== "mention"; }); if (ss.length && k.label !== "also named in the story") lines.push({ label: k.label.replace(/^./, function (c) { return c.toUpperCase(); }), stops: ss }); });
    var homeCc = info.cc;
    lines = lines.filter(function (ln) { return ln.stops.some(function (s) { return s.info.cc !== homeCc; }); });
    lines.forEach(function (ln) {
      /* where the story puts the family in a village beside the town the plan starts from, their moves start in the village */
      var st = ln.stops.map(function (s) { return an.village && s.info === info ? { info: an.village, year: s.year, role: s.role } : s; });
      if (st[0].info.cc !== homeCc) st.unshift({ info: an.village || info, role: "origin" });
      var desc = st.map(function (s) { return s.info.name + (s.year ? " " + s.year : ""); }).join(" → ");
      var dest = st[st.length - 1].info, dcc = dest.cc, recs = MOVE_RECORDS[dcc] || MOVE_DEFAULT;
      var legs = st.slice(1).map(function (s) { var p = destSource(s.info); return p ? s.info.name + ": " + p.name : ""; }).filter(Boolean), last = destSource(dest);
      mv.push(item(ln.label + ": " + desc, "Each move leaves paper in the place they arrived: " + recs.join("; ") + ".", { detail: legs.length ? "Start with " + legs.join(" · ") + "." : "", href: last ? last.url : "", tag: st.length - 1 + (st.length - 1 === 1 ? " move" : " moves") }));
    });
    section("moves", "Their moves, and the paper each leaves", mv);

    /* WHAT TO LOOK FOR NEXT: at home first, then each person, and at the end what the story leaves open */
    var rec = recommend(g, deps, an, eras), first = [];
    var hm = rec.home.map(function (x) { return item(x.title, x.why, { detail: x.detail }); });
    var pp = rec.people.map(function (x) { var it = item(x.title, x.why, {}); it.steps = x.steps; it.who = x.who || []; if (x.known && x.known.length) it.known = x.known.map(function (k) { return clip(k, 300); }); if (x.open && x.open.length) it.unknown = x.open.map(function (k) { return clip(k, 200); }); return it; });
    if (hm.length) first.push({ key: "home", title: "Check at home before you write", items: hm });
    if (pp.length) first.push({ key: "people", title: "What to look for next, person by person", wide: true, items: pp });
    out.sections = first.concat(out.sections);
    section("open", "What your story leaves open", rec.open.map(function (x) { return item(x.title, x.why, {}); }));

    /* TODAY */
    var d0 = out.sections.filter(function (s) { return s.key === "desk"; })[0], w0 = out.sections.filter(function (s) { return s.key === "write"; })[0], g0 = out.sections.filter(function (s) { return s.key === "ground"; })[0];
    var st0 = out.starts && out.starts[0] && out.starts[0].items[0], firstOpen = d0 && d0.items.filter(function (i) { return (i.tag === "free" || i.tag === "free account"); })[0] || (st0 ? { title: st0.title, href: st0.href } : d0 && d0.items[0]);
    /* a record copied out has one question to start with: the first thing on the person's own card */
    var lead1 = f.sheet && rec.people[0] && rec.people[0].steps[0];
    out.today.push(lead1 ? { n: 1, title: "Look for first", text: lead1.title, href: lead1.href || (lead1.links[0] && lead1.links[0].href) || "" }
      : { n: 1, title: "At your desk", text: firstOpen ? firstOpen.title : "Open the Atlas's page for " + info.name, href: firstOpen && firstOpen.href || "" });
    var drafted = w0 && w0.items.filter(function (i) { return i.draft && i._a && (i._a.email || i._a.form || i._a.serves); })[0]; /* the nearest regional archive leads over a capital's inbox */
    var mailTo = w0 && (drafted || w0.items.filter(function (i) { return i._a && i._a.email; })[0] || w0.items.filter(function (i) { return i._a && /regional|diocesan/.test(i._a.kind); })[0] || w0.items.filter(function (i) { return !i.gap; })[0]);
    if (mailTo) {
      var to = mailTo._a || {};
      out.today.push({ n: 2, title: to.email ? "Email" : "Write", text: mailTo.title + (to.email ? " (" + to.email + ")" : to.form ? " (use its contact form" + (to.tel ? ", or call " + to.tel : "") + ")" : to.tel ? " (call " + to.tel + ")" : " (the Atlas holds no address: use its site)"), href: !to.email && to.form ? to.form : mailTo.href });
    }
    var vol = (deps.archives || []).filter(function (a) { return a.kind === "volunteer" && a.cc === info.cc; })[0];
    out.today.push({ n: 3, title: "Ask people", text: vol ? "A volunteer group for " + (cname || "the country") + ": " + vol.name : "Ask the older relatives who still have the photographs, letters and documents: a name or a village on the back of a photo is a lead." + (vg.length && !townSeat ? " Then ask people in " + vn + " (see Ask the village)." : ""), href: vol ? vol.url : "" });
    var near = w0 && w0.items.filter(function (i) { return i._a && i._km != null; }).sort(function (a, b) { return a._km - b._km; })[0];
    /* a branch in the very town beats the head office down the road; what it holds is not stated, so the plan says to ask */
    var local = null; (w0 ? w0.items : []).forEach(function (i) { ((i._a && i._a.branches) || []).forEach(function (b) { if (!local && fold(b.name).indexOf(fold(info.name)) > -1) local = { b: b, i: i }; }); });
    out.today.push({ n: 4, title: "If you can go", text: local ? "Call the " + local.b.name.replace(/^./, function (c) { return c.toLowerCase(); }) + " (" + local.b.tel + "), a branch of " + local.i.title + ", and ask what it holds before you visit." : near ? "Visit or call " + near.title + " (" + near._km + " km away" + (near._a.tel ? ", " + near._a.tel : "") + ")" : "Visit the parish office in " + info.name + ".", href: local ? local.i.href : near ? near.href : "" });
    out.sections.forEach(function (s) { s.items.forEach(function (i) { delete i._a; delete i._km; }); });
    try { out.roadmap = roadmapOf(g, deps, an); } catch (e) { if (globalThis.__RMDEBUG) console.error(e.stack); out.roadmap = null; }   /* the roadmap is an extra: the plan stands without it */
    return out;
  }

  function asText(plan) {
    if (!plan || !plan.sections) return "";
    var L = ["PLAN FOR " + ((plan.anchor && plan.anchor.where) || "")];
    (plan.notes || []).forEach(function (n) { L.push("Note: " + n); });
    (plan.today || []).forEach(function (t) { L.push(t.n + ". " + t.title + ": " + t.text); });
    plan.sections.forEach(function (s) { L.push("", s.title.toUpperCase()); s.items.forEach(function (i) { L.push("- " + i.title + (i.why ? " — " + i.why : "") + (i.detail ? " [" + i.detail + "]" : "") + (i.regs || []).map(function (r) { return " <" + r.text + " " + r.href + ">"; }).join("") + (i.href ? " (" + i.href + ")" : "")); (i.known || []).forEach(function (k) { L.push("  Known: " + k); }); (i.unknown || []).forEach(function (k) { L.push("  Open: " + k); }); (i.steps || []).forEach(function (x) { L.push("  * " + x.title + (x.why ? " — " + x.why : "") + (x.detail ? " [" + x.detail + "]" : "") + (x.href ? " (" + x.href + ")" : "")); }); if (i.draft) L.push("  Draft (" + i.draft.language + "): " + i.draft.text); }); });
    return L.join("\n").slice(0, 9000);
  }

  /* ---- draw ---------------------------------------------------------------------------------------------------------------------------------- */
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  /* one person: folded, the first open; each thing to find with its years, book and sources */
  function linkTo(text, href, cls) { var a = el("a", text, cls); a.href = href; if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; } return a; }
  function personRow(i, open) {
    var li = el("li"), d = el("details", null, "sp-todo-person"), sm = el("summary"); if (open) d.open = true;
    sm.append(el("b", i.title), el("span", " \u00b7 " + i.steps.length + (i.steps.length === 1 ? " thing to find" : " things to find"), "sp-todo-why")); d.append(sm);
    [["What is known", i.known], ["Still open", i.unknown]].forEach(function (x) { if (!x[1] || !x[1].length) return; var u = el("ul", null, "sp-todo-known"); x[1].forEach(function (k) { u.append(el("li", k)); }); d.append(el("b", x[0], "sp-todo-det"), u); });
    if (i.why) d.append(el("span", i.why, "sp-todo-why"));
    var ol = el("ol", null, "sp-todo-steps");
    i.steps.forEach(function (x) {
      var s = el("li"), t = el("span", null, "sp-todo-t"), b = el("b");
      if (x.href && /^(https?:\/\/|\/)/.test(x.href)) b.append(linkTo(x.title, x.href)); else b.textContent = x.title;
      t.append(b); s.append(t);
      if (x.why) s.append(el("span", x.why, "sp-todo-why"));
      if (x.detail) s.append(el("span", x.detail, "sp-todo-det"));
      if (x.links && x.links.length) { var row = el("span", null, "sp-todo-links"); x.links.forEach(function (l) { row.append(linkTo(l.t, l.href, "k-pill sp-todo-link")); }); s.append(row); }
      ol.append(s);
    });
    d.append(ol); li.append(d); return li;
  }
  function render(plan, mount) {
    mount.textContent = "";
    if (!plan || !plan.sections || !plan.sections.length) { mount.append(el("p", (plan && plan.notes && plan.notes[0]) || "Add a place to the story and the plan fills in.", "sp-fine")); return; }
    (plan.notes || []).forEach(function (n) {
      var np = el("p", n, "sp-todo-note");
      if (plan.faithLinks && plan.faithLinks.length && /^The story says /.test(n)) { var fl = el("span", null, "sp-todo-links"); plan.faithLinks.forEach(function (l) { fl.append(linkTo(l.t, l.href, "k-pill sp-todo-link")); }); np.append(document.createTextNode(" "), fl); }
      mount.append(np);
    });
    var ol = el("ol", null, "sp-today");
    plan.today.forEach(function (t) { var li = el("li"), b = el("b", t.title); li.append(el("span", String(t.n), "sp-today-n"), b, document.createTextNode(" ")); if (t.href && /^(https?:\/\/|\/)/.test(t.href)) { var a = el("a", t.text); a.href = t.href; if (/^https?:/.test(t.href)) { a.target = "_blank"; a.rel = "noopener"; } li.append(a); } else li.append(document.createTextNode(t.text)); ol.append(li); });
    mount.append(el("h3", "Write, ask, visit", "sp-todo-h"), ol);
    var grid = el("div", null, "sp-todo-grid k-grid");
    plan.sections.forEach(function (s) {
      var card = el("section", null, "sp-todo-card k-card" + (s.wide ? " sp-todo-wide" : "")); card.append(el("h3", s.title)); card.setAttribute("data-key", s.key);
      var ul = el("ul");
      s.items.forEach(function (i) {
        if (i.steps) { ul.append(personRow(i, s.items.indexOf(i) === 0)); return; }
        var li = el("li", null, i.gap ? "is-gap" : ""), t = el("span", null, "sp-todo-t");
        if (i.href && /^(https?:\/\/|\/)/.test(i.href)) { var a = el("a", i.title); a.href = i.href; if (/^https?:/.test(i.href)) { a.target = "_blank"; a.rel = "noopener"; } var b = el("b"); b.append(a); t.append(b); } else t.append(el("b", i.title));
        if (i.tag) t.append(document.createTextNode(" "), el("span", i.tag, "k-pill is-plain sp-todo-tag"));
        li.append(t);
        if (i.why) li.append(el("span", i.why, "sp-todo-why"));
        if (i.detail) li.append(el("span", i.detail, "sp-todo-det"));
        if (i.links && i.links.length) {
          var row = el("span", null, "sp-todo-links");
          i.links.forEach(function (l) { var a = el("a", l.t, "k-pill sp-todo-link"); a.href = l.href; if (/^https?:/.test(l.href)) { a.target = "_blank"; a.rel = "noopener"; } row.append(a); });
          li.append(row);
        }
        if (i.regs && i.regs.length) { var lk = el("ul", null, "sp-todo-regs"); i.regs.forEach(function (x) { if (!/^https?:\/\//.test(x.href)) return; var l = el("li"), a2 = el("a", x.text); a2.href = x.href; a2.target = "_blank"; a2.rel = "noopener"; l.append(a2); lk.append(l); }); li.append(lk); }
        if (i.draft) { var d = el("details", null, "sp-todo-draft"), sm = el("summary", "A draft in " + i.draft.language + " — check the wording before you send"); var pre = el("p", i.draft.text, "sp-todo-draft-t"); pre.lang = ({ Croatian: "hr", Slovenian: "sl", Italian: "it", German: "de", Spanish: "es", Polish: "pl", Czech: "cs", Hungarian: "hu", French: "fr", Portuguese: "pt" })[i.draft.language] || "en"; d.append(sm, pre);
          var mail = (i.links || []).filter(function (l) { return /^mailto:/.test(l.href); })[0];
          if (mail) { var send = el("a", "Open this draft in your email", "k-pill sp-todo-link"); send.href = mail.href + "?subject=" + encodeURIComponent((plan.anchor && plan.anchor.name) || "") + "&body=" + encodeURIComponent(i.draft.text); d.append(send); }
          li.append(d); }
        ul.append(li);
      });
      card.append(ul); grid.append(card);
    });
    mount.append(grid);
    mount.append(el("p", "Worked out on this device from the Atlas's own files; nothing is sent anywhere. A line only appears where a file says it. Grey lines say what the Atlas does not hold. Cemetery positions: OpenStreetMap contributors (ODbL) and Wikidata (CC0).", "sp-fine"));
  }

  var api = { build: build, roadmapOf: roadmapOf, cellsFor: cellsFor, cemeteriesFrom: cemeteriesFrom, loadCemeteries: loadCemeteries, render: render, asText: asText, anchorOf: anchorOf, pickRegion: pickRegion, recommend: recommend, bookSay: bookSay, yearsOf: yearsOf, erasFor: erasFor, draft: draft, hav: hav, inRing: inRing, goFor: goFor, inParish: inParish, STOPS: STOPS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryTodo = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
