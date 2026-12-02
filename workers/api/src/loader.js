/* HOW THE API READS A PUBLISHED FILE.
 *
 * The site's pages and data are served at recordatlas.org by the `workers/pages` Worker, from the R2 bucket `record-atlas-site`.
 * This Worker is on the same Cloudflare zone, and a Worker's request to a hostname on its own zone does NOT go through that other
 * Worker's route: it reaches the fallback origin directly, which holds only what was published there before the cutover. So a data
 * file that exists in R2 alone (timezones.json, the first one) answered 404 here while answering 200 to everyone else, and the 404
 * page was then served from the cache as if it were the file (2 Dec 2026).
 *
 * So: read the bucket directly when it is bound (`env.SITE`, read-only use), fall back to the site address only for a file the bucket
 * does not hold, and never trust or keep an answer that is not a good JSON file.
 *
 * Pure: the bucket, `fetch`, the cache and the clock are all passed in, so the tests run without a network or an account. */

export const TTL = 10 * 60 * 1000;

/** A file name is a relative published path: no leading slash, no `..`, no NUL. Anything else is refused, not rewritten. */
export function safeName(name) {
  const s = String(name == null ? "" : name);
  if (!s || s.startsWith("/") || s.includes("\0") || s.split("/").includes("..")) return null;
  return s;
}

/** An answer is a good file only if it is a 2xx whose body is JSON; an HTML error page served with a 200 is not one. */
export const looksJson = res => res && res.ok && !/^text\/html/i.test(res.headers.get("content-type") || "");

export function makeLoader({ env = {}, fetchImpl = fetch, cache = null, now = Date.now, memo = new Map() } = {}) {
  const origin = (env.SITE_ORIGIN || "https://recordatlas.org").replace(/\/$/, "");
  return async function load(name) {
    const file = safeName(name);
    if (!file) throw new Error(`published file ${name}: not a published path`);
    const hit = memo.get(file);
    if (hit && now() - hit.at < TTL) return hit.data;
    let data, got = false;

    if (env.SITE && typeof env.SITE.get === "function") {            // the bucket first: it holds every file the site publishes
      const obj = await env.SITE.get(file);
      if (obj) { data = await obj.json(); got = true; }
    }
    if (!got) {                                                         // not in the bucket: ask the site, through the edge cache
      const url = `${origin}/${file}`;
      let res = cache ? await cache.match(url) : null;
      if (res && !looksJson(res)) res = null;                           // a cached error page is a miss, never an answer
      if (!res) {
        res = await fetchImpl(url, { cf: { cacheTtl: 3600 } });
        if (!res.ok) throw new Error(`published file ${file}: ${res.status}`);
        if (!looksJson(res)) throw new Error(`published file ${file}: not JSON`);
        if (cache) {
          const copy = new Response(res.clone().body, res); copy.headers.set("Cache-Control", "public, max-age=3600");
          await cache.put(url, copy);
        }
      }
      data = await res.json();
    }
    memo.set(file, { at: now(), data });
    return data;
  };
}
