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
