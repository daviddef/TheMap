/* RECORD ATLAS READ TOOLS: what the API and the MCP server can answer, from the published data.
 *
 * Pure: every dependency is passed in (`load(name)` reads a published file, `R` is public/js/record-reader.js, `terms` is
 * data/record-terms.json), so the same code runs in the Worker and in the tests. Nothing is written anywhere.
 *
 * THE RULES THIS FOLLOWS (docs/atlas-mcp-plan.md section 3): no guessing (an ambiguous name comes back as candidates with
 * `ambiguous: true`, never a "closest"); every answer says which file it came from and when that file was built; nothing about
 * a person is ever returned, because nothing about a person is in these files. */

const norm = s => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const clip = (s, n) => String(s || "").slice(0, n);


/* THE GAZETTEER'S OWN FOLD AND SHARD KEY, ported character for character from site/public/js/shard-key.js (the client half
   of build.py's run_key). They have to agree with the build or a place is unfindable by its own spelling; a test pins them
   to the published shards. */
const GXL = { "đ": "d", "ł": "l", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i" };
const gfold = s => (s == null ? "" : String(s)).toLowerCase().replace(/[đłøßæœı]/g, c => GXL[c]).normalize("NFKD").replace(/[̀-ͯ]/g, "");
const ALNUM = /[\p{L}\p{N}]/u;
function runKey(s, n) { let k = ""; for (const ch of s) { if (ALNUM.test(ch)) { k += ch; if ([...k].length === n) break; } } return [...k].length === n ? k : ""; }
export function shardKey(folded, info) {
  info = info || {};
  const deep = info.deep || [], fat = info.fat || [];
  const resolve = s => { let key = runKey(s, 3); if (!key) return ""; while (deep.includes(key)) { const next = runKey(s, [...key].length + 1); if (!next) break; key = next; } return key; };
  const src = String(folded || "");
  if (!info.byword) return resolve(src);
  const words = src.split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const w of words) { const k = resolve(w); if (k && !fat.includes(k)) return k; }
  for (const w of words) { const k = resolve(w); if (k) return k; }
  return resolve(src);
}
const SCALE = d => d >= 7 ? "metropolis (millions)" : d === 6 ? "large city (100,000+)" : d === 5 ? "city (10,000+)" : d === 4 ? "town (1,000+)" : d >= 1 ? "village or smaller (under 1,000)" : "size not recorded";

export function makeTools({ load, R, terms }) {
  const nameIdx = new WeakMap();
  function givenIndex(g) {
    if (nameIdx.has(g)) return nameIdx.get(g);
    const by = new Map(), add = (k, row, how) => { if (!k) return; if (!by.has(k)) by.set(k, []); const a = by.get(k); if (!a.some(x => x.row === row)) a.push({ row, how }); };
    for (const row of g.rows) {
      add(norm(row.canon), row, "name");
      for (const [lang, forms] of Object.entries(row.langs || {})) for (const f of forms) add(norm(f.form), row, lang);
    }
    nameIdx.set(g, by); return by;
  }

  /* THE ATLAS'S PLACE LIST: /place-ids.json rows are [id, name, country, adm1, adm2, other names]. Indexed once per file. */
  const placeIdx = new WeakMap();
  async function placeIndex() {
    const f = await load("place-ids.json");
    if (placeIdx.has(f)) return placeIdx.get(f);
    const by = new Map();
    for (const [id, name, cc, a1, a2, others] of f.places || []) {
      /* «Senj (Senj)» is Senj in the district Senj (981 names carry such a bracket); nobody types it, so the name is indexed with and without it. */
      const bare = String(name || "").replace(/\s*\([^)]*\)\s*$/, "");
      for (const [n, how] of [[name, "name"], ...(bare !== name ? [[bare, "name"]] : []), ...(others || []).map(o => [o, "other name"])]) {
        const k = norm(n); if (!k) continue;
        if (!by.has(k)) by.set(k, []);
        by.get(k).push({ id, name, country: cc, area: [a2, a1].filter(Boolean).join(", "), matchedOn: how });
      }
    }
    placeIdx.set(f, by); return by;
  }
  async function findAtlasPlaces(q, country) {
    const k = norm(clip(q, 120)); if (!k) return null;
    const cc = country ? String(country).toUpperCase() : null, seen = new Set(), out = [];
    for (const h of (await placeIndex()).get(k) || []) { if ((cc && h.country !== cc) || seen.has(h.id)) continue; seen.add(h.id); out.push(h); }
    return out;
  }
  async function placeRecord(id) {
    if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(id || ""))) return null;
    let p; try { p = await load(`p/${id}.json`); } catch { return null; }
    const fs = p.fs || [], near = fs.filter(f => f.rank != null && f.rank <= 2);
    const total = p.volumesTotal != null ? p.volumesTotal : (p.volumes || []).length;
    return {
      source: `/p/${id}.json`, id, name: p.name, country: p.country, lat: p.lat, lon: p.lon, area: p.admin ? [p.admin.adm2, p.admin.adm1].filter(Boolean).join(", ") : null, region: p.region || null,
      page: `/place/${id}/`, otherNames: (p.aka || []).slice(0, 8),
      ...(p.official ? { officialUnit: p.official, officialNote: "Drawn from Wikidata as an official administrative unit; the Atlas holds no books for it unless listed below." } : {}),
      books: { total, oldest: (p.volumes || []).slice(0, 12).map(v => ({ title: v.t, from: v.from ?? null, to: v.to ?? null })),
               ...(p.volumesAt ? { allAt: "/" + p.volumesAt, note: "that file lists every book, as rows [title, from, to, waypoint, collection or null, url]" } : total > (p.volumes || []).length ? { note: "only the oldest are listed; the rest are beyond what this file carries" } : {}) },
      collections: { matchedTotal: p.nfs ?? fs.length,
        reachingByName: near.slice(0, 12).map(f => ({ title: f.t, from: f.from ?? null, to: f.to ?? null, rank: f.rank, namedPlace: f.where ?? null, url: f.url })),
        rankLegend: "0 catalogued under this place by name, 1 under its county, 2 under its region, 3 elsewhere in the country but narrower than the country, 4 country only. Only 0 to 2 are listed; rank 3-4 collections are in the file." },
      heldForThisPlace: (p.local || []).map(r => ({ name: r.name, url: r.url, kinds: r.kinds, from: r.from ?? null, to: r.to ?? null, access: r.access || null, district: !!r.area, readOn: r.seen || null, evidence: r.evidence || null, what: r.area ? undefined : r.what })),
      note: "Nothing here is about a person. An empty list means nothing recorded yet, not that nothing exists; the country's national sources are in atlas_providers.",
    };
  }

  const tools = {
    atlas_given_name: {
      description: "Every spelling of a given name across languages and registers (Ivan, Johann, Giovanni, Zuane and Joannes are one name), from the Atlas's catalogue. Exact matches only: an ambiguous name returns every candidate.",
      input: { type: "object", properties: { name: { type: "string", description: "A given name as written, in any language" } }, required: ["name"] },
      async run({ name }) {
        const g = await load("given-names.json"), q = norm(name);
        if (!q) return { error: "give a name" };
        const hits = givenIndex(g).get(q) || [];
        const rows = hits.map(h => h.row);
        return {
          asOf: g.built, source: "/given-names.json", query: name, ambiguous: rows.length > 1,
          note: "status: seen = met on a record; lead = the right form in that language, never yet seen; rule = made by a grammar rule (e.g. Latin cases). A lead is a thing to search, not a finding.",
          matches: rows.map(r => ({
            id: r.id, canonical: r.canon, page: `/name/${r.id}/`, forms: r.forms,
            languages: Object.fromEntries(Object.entries(r.langs || {}).map(([l, fs]) => [l, fs.slice(0, 8).map(f => ({ form: f.form, status: f.status, ...(f.seen ? { seen: f.seen } : {}), ...(f.notNominative ? { case: f.notNominative } : {}) }))])),
          })),
          ...(rows.length ? {} : { found: false, note2: "Not in the catalogue. That is not a finding about the name: the catalogue holds 630 name families so far." }),
        };
      },
    },

    atlas_term: {
      description: "What a word, abbreviation or ending in an old church register means (Latin so far), from the reading-the-record cards. Tolerates other endings, i/j, u/v and signs like 7bris.",
      input: { type: "object", properties: { word: { type: "string" }, record: { type: "string", enum: ["baptism", "marriage", "burial"], description: "Narrow to one kind of record" } }, required: ["word"] },
      async run({ word, record }) {
        const idx = R.index(terms.terms), found = R.find(idx, word, record ? { events: [record] } : undefined);
        return {
          asOf: terms.asOf || null, source: "data/record-terms.json (bundled)", query: word, count: found.length,
          terms: found.slice(0, 8).map(f => ({ id: f.term.id, forms: f.term.forms.slice(0, 8), abbreviations: f.term.abbr, means: f.term.means, records: f.term.events, role: f.term.role, note: f.term.note, sources: f.term.src.map(k => terms.sources[k] && terms.sources[k].url).filter(Boolean) })),
          ...(found.length ? {} : { found: false, note2: "No card matches. The list is short so far; that is not a finding about the word." }),
        };
      },
    },

    atlas_date: {
      description: "Decode a date as written in a register (Latin words, Roman numerals, 7bris for September) into a day, month and year, showing the working and any warning (a day that cannot exist, a Julian-calendar year).",
      input: { type: "object", properties: { text: { type: "string", description: "e.g. 'die 30 7bris 1671'" } }, required: ["text"] },
      async run({ text }) { const d = R.decodeDate(clip(text, 300)); return { source: "public/js/record-reader.js", query: text, ...d }; },
    },

    atlas_place: {
      description: "Find a place by any name it has been written under (Fiume, Rijeka and Reka are one place; Salisbury is Harare, Salisbury UK and Salisbury NC) and get its coordinates and IANA time zone. Exact names and exact other-names first, then names that START with what was typed (`prefix`) and words found inside a place's names (`within its names`), each labelled; never a closest guess. A name that belongs to several places returns every one with `ambiguous: true`. The zone is where the place is TODAY, for planning a call; it is not the clock a historical record was kept by.",
      input: { type: "object", properties: { q: { type: "string", description: "A place name as written, any spelling, three or more letters" }, country: { type: "string", description: "ISO 3166 alpha-2, to narrow namesakes, e.g. ZW" }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["q"] },
      async run({ q, country, limit }) {
        const fq = gfold(clip(q, 120)).replace(/\s+/g, " ").trim();
        if (!fq) return { error: "give a place name" };
        const n = Math.min(Math.max(Number(limit) || 8, 1), 20), cc = country ? String(country).toUpperCase() : null;
        const info = ((await load("shards.json")) || {}).g;
        const key = shardKey(fq, info);
        if (!key) return { error: "type at least three letters or digits" };
        let rows = [];
        try { rows = await load(`g/${encodeURIComponent(key)}.json`); } catch { rows = []; }
        const tz = await load("timezones.json");
        const zoneOf = r => { const i = r.length > 8 && r[8] != null ? r[8] : tz.country[r[3]]; return i == null || i < 0 ? null : tz.zones[i]; };   // -1: no zone (open sea): never the country's
        const hits = [];
        for (const r of rows) {
          if (cc && r[3] !== cc) continue;
          const name = gfold(r[0]);
          let tier = -1, alias = null;
          if (name === fq) tier = 0;
          else if ((alias = (r[4] || []).find(a => gfold(a) === fq) || null)) tier = 1;
          else if (fq.length >= 3 && name.startsWith(fq)) tier = 2;
          // The folded forms are one space-joined string, so a form of two words cannot be told from two forms: this
          // only says the typed words sit together somewhere in the place's names.
          else if ((" " + (r[5] || "") + " ").includes(" " + fq + " ")) tier = 3;
          if (tier < 0) continue;
          hits.push({ tier, r, alias });
        }
        hits.sort((a, b) => a.tier - b.tier || ((b.r[7] || 0) - (a.r[7] || 0)) || String(a.r[0]).localeCompare(String(b.r[0])) || String(a.r[3]).localeCompare(String(b.r[3])));
        const seen = new Set(), places = [];
        for (const h of hits) {
          const id = `${gfold(h.r[0])}|${h.r[3]}|${Math.round(h.r[1] * 20)}|${Math.round(h.r[2] * 20)}`;
          if (seen.has(id)) continue; seen.add(id); places.push(h);
        }
        const exact = places.filter(h => h.tier < 2);   // only an exact name or listed other name can make a query ambiguous
        return {
          asOf: tz.built, source: "/g/" + key + ".json, /timezones.json", query: q,
          ambiguous: exact.length > 1,
          note: "Coordinates and zones are the gazetteer's (GeoNames, CC BY 4.0); the zone is derived from the coordinates and is today's, not the clock of a historical record. Order is match quality, then size; it is not a ranking of which one you meant.",
          ...(places.length ? {} : { found: false, note2: "Not in the gazetteer under that spelling. That is not a finding about the place: below five thousand people only some countries are covered, and a spelling the gazetteer lacks is not a different place." }),
          total: places.length, shown: Math.min(places.length, n),
          places: places.slice(0, n).map(({ tier, r, alias }) => ({
            name: r[0], country: r[3], lat: r[1], lon: r[2], match: tier === 0 ? "name" : tier === 1 ? "other name" : tier === 2 ? "prefix" : "within its names",
            ...(alias ? { writtenAs: alias } : {}), otherNames: (r[4] || []).slice(0, 6),
            size: SCALE(r[7] || 0), ...(r[6] === "isl" ? { island: true } : {}),
            timeZone: zoneOf(r),
          })),
        };
      },
    },

    /* THE ATLAS'S OWN PLACES (the pages at /place/<id>/), as opposed to atlas_place above, which reads the gazetteer. A place id is not made from
       its name (cape-town, g-grahamstown-za, w-sandar-no-0724), so this finds the id; atlas_place_record then says what the atlas holds there. */
    atlas_find_place: {
      description: "Find a place the Atlas has a page for, by name or any other name, optionally narrowed to a country, and get its id. Exact matches only: a name shared by several places comes back as every candidate with ambiguous: true, never a guess. Use the id with atlas_place_record. A place with no page is 'not in the Atlas', which is not a finding that the place does not exist.",
      input: { type: "object", properties: { q: { type: "string", description: "A place name, any spelling the Atlas knows" }, country: { type: "string", description: "ISO 3166 alpha-2, e.g. NO" }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["q"] },
      async run({ q, country, limit }) {
        const hits = await findAtlasPlaces(q, country);
        if (hits === null) return { error: "give a place name" };
        const n = Math.min(Math.max(Number(limit) || 8, 1), 20);
        return { source: "/place-ids.json", query: q, ambiguous: hits.length > 1, total: hits.length, shown: Math.min(hits.length, n),
          ...(hits.length ? {} : { found: false, note2: "No Atlas place page has that name. Not a finding: the Atlas draws a place when a register or a listed source points at it, so many villages and parishes have none yet." }),
          places: hits.slice(0, n).map(h => ({ id: h.id, name: h.name, country: h.country, area: h.area, page: `/place/${h.id}/`, matchedOn: h.matchedOn })) };
      },
    },

    atlas_place_record: {
      description: "What the Atlas holds for one place id: its books (count, the oldest few, and where the whole list is), FamilySearch collections that reach it by name, county or region (not merely its country), sources held for the place itself or its district, its other names, and the official unit it is if it was drawn from an official list. Absence is 'nothing recorded here yet', never 'nothing exists'.",
      input: { type: "object", properties: { id: { type: "string", description: "A place id from atlas_find_place, e.g. cape-town or g-grahamstown-za" } }, required: ["id"] },
      async run({ id }) {
        const rec = await placeRecord(id);
        if (!rec) return { error: "no such place id; use atlas_find_place to get one" };
        return rec;
      },
    },

    atlas_gap_check: {
      description: "For a list of places (up to 25, by name, each with an optional country), say which the Atlas holds something for and which it holds nothing for: books, FamilySearch collections at rank 0 to 2, and sources held for the place itself (separately from sources for its whole district). A name that is not in the Atlas is 'unmatched'; a name shared by several places is 'ambiguous' and lists them. Only place names are used; send no names of people.",
      input: { type: "object", properties: { places: { type: "array", maxItems: 25, items: { oneOf: [{ type: "string" }, { type: "object", properties: { q: { type: "string" }, country: { type: "string" } }, required: ["q"] }] }, description: "Place names, or {q, country}" } }, required: ["places"] },
      async run({ places }) {
        const list = (Array.isArray(places) ? places : []).slice(0, 25).map(p => typeof p === "string" ? { q: p } : p).filter(p => p && p.q);
        if (!list.length) return { error: "give a list of place names" };
        const rows = [];
        for (const p of list) {
          const hits = await findAtlasPlaces(p.q, p.country);
          if (!hits || !hits.length) { rows.push({ query: p.q, status: "unmatched" }); continue; }
          if (hits.length > 1) { rows.push({ query: p.q, status: "ambiguous", candidates: hits.slice(0, 6).map(h => ({ id: h.id, name: h.name, country: h.country, area: h.area })) }); continue; }
          const rec = await placeRecord(hits[0].id);
          const books = rec.books.total, near = rec.collections.reachingByName.length, own = rec.heldForThisPlace.filter(r => !r.district).length, dist = rec.heldForThisPlace.filter(r => r.district).length;
          rows.push({ query: p.q, id: hits[0].id, name: hits[0].name, country: hits[0].country, books, collectionsRank0to2: near, sourcesForThePlace: own, sourcesForTheDistrict: dist,
            status: books || near || own ? "held" : dist ? "district-only" : "gap" });
        }
        const by = k => rows.filter(r => r.status === k).length;
        return { source: "/place-ids.json, /p/<id>.json", summary: { asked: rows.length, held: by("held"), districtOnly: by("district-only"), gap: by("gap"), ambiguous: by("ambiguous"), unmatched: by("unmatched") },
          note: "gap means the Atlas holds no books, no rank 0-2 collection and no source for that place, not that none exist. unmatched means the Atlas has no page under that name, which is a different gap: the place itself is not drawn yet.", places: rows };
      },
    },

    atlas_place_name_at: {
      description: "What a place was called in a given year, from the Atlas's dated catalogue (Salisbury was Harare until 1982). Returns the names attested for that year, and, separately, names given without dates (leads: search them, never date a record by them). Give a place id from atlas_find_place, or a name.",
      input: { type: "object", properties: { place: { type: "string", description: "A place id, or a place name" }, year: { type: "integer", minimum: 500, maximum: 2100 } }, required: ["place", "year"] },
      async run({ place, year }) {
        const y = Number(year);
        if (!(y >= 500 && y <= 2100)) return { error: "give a year" };
        const cat = await load("place-names.json");
        const q = norm(place);
        let rows = (cat.places || []).filter(p => p.id === place || norm(p.name) === q || (p.names || []).some(n => norm(n.name) === q));
        if (!rows.length) return { source: "/place-names.json", found: false, note2: "No dated names for that place in the catalogue. That is not a finding: only some places have been researched." };
        return { source: "/place-names.json", year: y, ambiguous: rows.length > 1,
          places: rows.slice(0, 5).map(p => {
            const dated = (p.names || []).filter(n => n.status === "attested" && (n.from == null || n.from <= y) && (n.to == null || y <= n.to));
            const leads = (p.names || []).filter(n => n.status !== "attested" || (n.from == null && n.to == null));
            return { id: p.id, name: p.name, country: p.country, calledInThatYear: dated.map(n => ({ name: n.name, lang: n.lang, kind: n.kind, from: n.from ?? null, to: n.to ?? null, sources: (n.sources || []).slice(0, 2) })),
              undatedLeads: leads.slice(0, 8).map(n => ({ name: n.name, lang: n.lang, status: n.status })) };
          }) };
      },
    },

    atlas_surname: {
      description: "The spellings of a surname the Atlas's catalogue treats as one name, each with its status (same, attested, rule, lead), and look-alikes it holds to be different names. Exact forms only. The published catalogue is small; a surname that is not in it is 'not catalogued', never 'no variants'. Nothing about any person is held.",
      input: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
      async run({ name }) {
        const q = norm(name);
        if (!q) return { error: "give a surname" };
        const d = await load("surname-families.json");
        const rows = (d.rows || []).filter(r => norm(r.name) === q || (r.forms || []).some(f => norm(f[0]) === q));
        return { source: "/surname-families.json", asOf: d.built, query: name, ambiguous: rows.length > 1,
          ...(rows.length ? {} : { found: false, note2: "Not in the published catalogue. That is not a finding that the name has no variants; the catalogue holds " + (d.rows || []).length + " families so far." }),
          families: rows.slice(0, 5).map(r => ({ id: r.id, name: r.name, page: `/surname-families/#${r.id}`, forms: r.forms, notTheSameName: (r.notSame || []).map(x => Array.isArray(x) ? { name: x[0], why: x[1] } : { name: x }) })) };
      },
    },

    atlas_providers: {
      description: "Archives and websites that hold records, with what they hold, how access works and when it was last checked. Filter by country code, access class or a word in the name.",
      input: { type: "object", properties: { country: { type: "string", description: "ISO 3166 alpha-2, e.g. HR" }, access: { type: "string" }, q: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 50 } } },
      async run({ country, access, q, limit }) {
        const p = await load("providers.json"), n = Math.min(Math.max(Number(limit) || 20, 1), 50), cc = country ? String(country).toUpperCase() : null, qq = q ? norm(q) : null;
        const rows = (p.providers || []).filter(r => (!cc || (r.countries || []).includes(cc)) && (!access || r.access === access) && (!qq || norm(r.name + " " + r.id).includes(qq)));
        return {
          source: "/providers.json", total: rows.length, shown: Math.min(rows.length, n), accessLegend: p.access,
          providers: rows.slice(0, n).map(r => ({ id: r.id, name: r.name, url: r.url, kind: r.kind, access: r.access, countries: r.countries, what: clip(r.what, 400), checked: r.checked || null })),
        };
      },
    },

    atlas_context: {
      description: "The Atlas's published contract: when it was built, what it covers and the rule for reading eras. Call this to see how fresh the data is.",
      input: { type: "object", properties: {} },
      async run() { const c = await load("context.json"); return { source: "/context.json", generated: c.generated, contract: c.contract, rule: c.rule, counts: c.counts }; },
    },
  };
  return tools;
}
