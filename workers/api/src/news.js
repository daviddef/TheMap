/* PLACE HEADLINES: GET /v1/news?q=Brisbane%20Australia&country=AU&limit=2
 *
 * One or two current headlines for a place, from Google News's public RSS feed, for apps that want a line of "what is
 * happening there" next to the time (Awake, the meeting planner, is the first). It is a REST route only, not an MCP tool: it
 * reaches a third party, and the MCP tool set is the Atlas's own data.
 *
 * WHAT IT KEEPS. Only the headline, the outlet's name, the outlet's link and the date. Never article text or a snippet: the
 * reader follows the link to the outlet. WHAT IT SENDS. Only the place name (and the country edition) to Google, from the
 * Worker, so the visitor's address never reaches Google. Nothing about a person is asked or kept.
 * WHAT IT IS NOT. Not a finding about the place, not a ranking, not a claim the headline is about this place rather than a
 * namesake (the caller sends the country name with the place to narrow it). An empty list is "nothing found just now".
 *
 * Pure: `fetch`, the cache and the clock are passed in, so the tests run without a network. */

export const NEWS_TTL = 30 * 60;                       // seconds an answer is kept
const MAX_FEED = 400000;                               // bytes of feed read: a feed is ~100 KB; anything far larger is not one
const FETCH_MS = 8000;
const FAIL_TTL = 5 * 60;                              // seconds a failure is remembered, so a blocked feed is not asked again on every tap

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decode = s => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }
    return ENT[e.toLowerCase()] ?? m;
  })
  .replace(/<[^>]*>/g, "")                              // a tag left in a title is dropped, never shown
  .replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();

const tag = (block, name) => { const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i")); return m ? decode(m[1]) : ""; };

/** Items of an RSS document as {title, source, link, published}. Google writes "Headline - Outlet"; the outlet is cut off the title. */
export function parseFeed(xml, limit = 2) {
  const out = [], seen = new Set();
  for (const m of String(xml || "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const b = m[1];
    let title = tag(b, "title"), source = tag(b, "source"), link = tag(b, "link");
    if (!source) { const cut = title.lastIndexOf(" - "); if (cut > 10) source = title.slice(cut + 3).trim(); }
    if (source && title.endsWith(" - " + source)) title = title.slice(0, -(source.length + 3)).trim();
    if (!title || !/^https:\/\//i.test(link)) continue;     // a headline needs words and a safe link
    const key = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (seen.has(key)) continue; seen.add(key);
    const d = new Date(tag(b, "pubDate"));
    out.push({ title: title.slice(0, 240), source: source.slice(0, 80), link: link.slice(0, 600), published: isNaN(d) ? null : d.toISOString() });
    if (out.length >= limit) break;
  }
  return out;
}

const cleanQ = q => String(q == null ? "" : q).replace(/[\u0000-\u001f\u007f"<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const cc = v => (/^[A-Za-z]{2}$/.test(String(v || "")) ? String(v).toUpperCase() : null);

export const feedUrl = (q, country) => {
  const c = country || "US";
  // `when:7d` keeps it to this week's news; the phrase is quoted so a two-word place stays one search.
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`"${q}" when:7d`)}&hl=en-${c}&gl=${c}&ceid=${c}:en`;
};

export function makeNews({ fetchImpl = fetch, cache = null, now = Date.now } = {}) {
  return async function news({ q, country, limit } = {}) {
    const query = cleanQ(q);
    if (query.length < 2) return { status: 400, body: { error: "give a place name of at least two letters" } };
    const c = cc(country), n = Math.min(Math.max(parseInt(limit, 10) || 2, 1), 5);
    const key = `https://news-cache.recordatlas.invalid/${encodeURIComponent(query.toLowerCase())}/${c || "-"}/${n}`;
    if (cache) {
      const hit = await cache.match(key);
      if (hit) { try { const b = await hit.json(); return { status: b.unavailable ? 502 : 200, body: b }; } catch { /* a bad copy is a miss */ } }
    }
    const fail = async upstream => { const body = { error: "the news source did not answer", unavailable: true, upstream }; if (cache) await cache.put(key, new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${FAIL_TTL}` } })); return { status: 502, body }; };
    let xml;
    try {
      const res = await fetchImpl(feedUrl(query, c), { headers: { "User-Agent": "RecordAtlasNews/1.0 (+https://recordatlas.org)", Accept: "application/rss+xml, application/xml" }, signal: AbortSignal.timeout(FETCH_MS) });
      if (!res.ok) return fail(res.status);
      xml = (await res.text()).slice(0, MAX_FEED);
    } catch (e) { return fail(e && e.name === "TimeoutError" ? "timeout" : "unreachable"); }
    const body = {
      source: "Google News RSS (public feed)", edition: `${c || "US"}:en`, query, asOf: new Date(now()).toISOString(),
      note: "Headlines are the outlets', linked to them; only the headline, outlet and date are kept. A headline matched on a place name may be about a namesake. An empty list means nothing was found just now, not that nothing is happening.",
      count: 0, items: parseFeed(xml, n),
    };
    body.count = body.items.length;
    if (cache) await cache.put(key, new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${NEWS_TTL}` } }));
    return { status: 200, body };
  };
}
