/* PLACE HEADLINES: GET /v1/news?q=Brisbane&country=AU&limit=2
 *
 * One or two recent headlines for a place, from the Guardian's Open Platform (content API), for apps that want a line of "what is
 * happening there" beside the time (Awake, the meeting planner, is the first). A REST route only, not an MCP tool: it reaches a third
 * party, and the MCP tool set is the Atlas's own data.
 *
 * KEY. The Guardian's developer key is a Worker secret, GUARDIAN_API_KEY, set by David (`npx wrangler secret put GUARDIAN_API_KEY`). It
 * is never in this file, never sent to a browser and never in an answer. With no key the route says so and nothing else happens.
 * (Google News's feed was tried first and answers 503 to Cloudflare's addresses; GDELT allows one request in five seconds.)
 *
 * WHAT IT KEEPS. Only the headline, the section, the Guardian link and the date; never article text. WHAT IT SENDS. Only the place
 * name, from the Worker, so the visitor's address never reaches the Guardian. Nothing about a person is asked or kept.
 * WHAT IT IS NOT. Not a finding about the place and not a claim that a headline is about this place and not a namesake. A headline is
 * kept only when the place's name is in the headline itself and the story names the place's country (a namesake elsewhere is not shown). One outlet, and it
 * is strong for the UK, Australia and the US: an empty list means "nothing found just now", never "nothing is happening".
 *
 * Pure: `fetch`, the cache and the clock are passed in, so the tests run without a network. */

export const NEWS_TTL = 30 * 60;                       // seconds an answer is kept
export const FAIL_TTL = 5 * 60;                        // seconds a failure is remembered, so a broken source is not asked again on every tap
const FETCH_MS = 8000;
const DAYS_BACK = 21;
const API = "https://content.guardianapis.com/search";

const fold = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const cleanQ = q => String(q == null ? "" : q).replace(/[\u0000-\u001f\u007f"<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const cc = v => (/^[A-Za-z]{2}$/.test(String(v || "")) ? String(v).toUpperCase() : null);

// How a country is written in a news story. The Guardian's own country tags are not predictable (world/south-africa is a 404, so is
// world/new-zealand), so the country is asked for in the story's words instead: a Brisbane story that says nothing about Australia is
// not shown, which keeps Brisbane in California and Perth in Scotland out. Names come from the platform's region names.
const ALIASES = { GB: ["UK", "Britain", "England", "Scotland", "Wales", "Northern Ireland"], US: ["US", "USA", "America"], AE: ["UAE", "Emirates"], KR: ["South Korea"], CZ: ["Czech Republic", "Czechia"], MM: ["Myanmar", "Burma"] };
export function countryTerms(code) {
  const c = cc(code); if (!c) return [];
  let name = ""; try { name = new Intl.DisplayNames(["en"], { type: "region" }).of(c) || ""; } catch { /* no name */ }
  return [...new Set([name, ...(ALIASES[c] || [])].filter(t => t && t !== c))];
}

export const searchUrl = (q, key, now = Date.now(), country = null) => {
  const from = new Date(now - DAYS_BACK * 86400000).toISOString().slice(0, 10);
  const terms = countryTerms(country).map(t => `"${t}"`);
  const u = new URL(API);
  u.searchParams.set("q", `"${q}"` + (terms.length ? ` AND (${terms.join(" OR ")})` : ""));
  u.searchParams.set("from-date", from);
  // Relevance first (a place named in the headline ranks above one named in the body), then the newest of those are kept.
  u.searchParams.set("order-by", "relevance");
  u.searchParams.set("page-size", "50");
  u.searchParams.set("api-key", key);
  return u.toString();
};

/** Headlines of a Guardian search answer that carry the place's name, newest first (the answer comes by relevance): [{title, source, section, link, published}]. */
export function pickHeadlines(body, name, limit = 2) {
  const results = body && body.response && Array.isArray(body.response.results) ? body.response.results : [];
  const want = fold(name), out = [], seen = new Set();
  const byDate = [...results].sort((a, b) => String(b.webPublicationDate).localeCompare(String(a.webPublicationDate)));
  for (const r of byDate) {
    const title = String(r.webTitle || "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
    const link = String(r.webUrl || "");
    if (!title || !/^https:\/\/(www\.)?theguardian\.com\//i.test(link)) continue;     // a headline needs words and an https link to the outlet
    if (!(" " + fold(title) + " ").includes(" " + want + " ")) continue;               // the name must be in the headline itself
    const key = fold(title); if (seen.has(key)) continue; seen.add(key);
    const d = new Date(r.webPublicationDate);
    out.push({ title: title.slice(0, 240), source: "The Guardian", section: String(r.sectionName || "").slice(0, 60), link: link.slice(0, 600), published: isNaN(d) ? null : d.toISOString() });
    if (out.length >= limit) break;
  }
  return out;
}

export function makeNews({ fetchImpl = fetch, cache = null, now = Date.now } = {}) {
  return async function news({ q, country, limit, key } = {}) {
    const name = cleanQ(q);
    if (name.length < 2) return { status: 400, body: { error: "give a place name of at least two letters" } };
    if (!key) return { status: 503, body: { error: "headlines are not switched on here: no Guardian key is set", unavailable: true } };
    const n = Math.min(Math.max(parseInt(limit, 10) || 2, 1), 5), c = cc(country);
    // A place name alone is not enough: Brisbane is also in California. Without a country there are no headlines, not a guess.
    if (!c) return { status: 200, body: { source: "The Guardian (Open Platform)", query: name, count: 0, items: [], note: "No country was given, so no headlines: a place name alone can mean several places." } };
    const ckey = `https://news-cache.recordatlas.invalid/${encodeURIComponent(fold(name))}/${c || "-"}/${n}`;
    if (cache) {
      const hit = await cache.match(ckey);
      if (hit) { try { const b = await hit.json(); return { status: b.unavailable ? 502 : 200, body: b }; } catch { /* a bad copy is a miss */ } }
    }
    const fail = async upstream => {
      const body = { error: "the news source did not answer", unavailable: true, upstream };
      if (cache) await cache.put(ckey, new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${FAIL_TTL}` } }));
      return { status: 502, body };
    };
    let json;
    try {
      const res = await fetchImpl(searchUrl(name, key, now(), c), { headers: { Accept: "application/json", "User-Agent": "RecordAtlasNews/1.0 (+https://recordatlas.org)" }, signal: AbortSignal.timeout(FETCH_MS) });
      if (!res.ok) return fail(res.status);
      json = await res.json();
    } catch (e) { return fail(e && e.name === "TimeoutError" ? "timeout" : "unreachable"); }   // the key is never in an error or an answer
    const items = pickHeadlines(json, name, n);
    const body = {
      source: "The Guardian (Open Platform)", query: name, asOf: new Date(now()).toISOString(), count: items.length, items,
      note: "Headlines are the Guardian's, linked to it; only the headline, section and date are kept. Shown only when the place's name is in the headline and the story names the place's country, so a namesake elsewhere is not shown, and an empty list means nothing was found just now, not that nothing is happening.",
    };
    if (cache) await cache.put(ckey, new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${NEWS_TTL}` } }));
    return { status: 200, body };
  };
}
