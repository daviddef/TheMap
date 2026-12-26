/* The Worker entry: wires the tools to the real published files, the bundled terms and the shared finder. */
import "../../../site/public/js/record-reader.js";          // a classic script: it sets globalThis.raReadRecord, whatever module format the bundler reads it as
import terms from "../../../data/record-terms.json" with { type: "json" };
import { makeTools } from "./tools.js";
import { makeHandler } from "./handler.js";
import { makeLoader } from "./loader.js";
import { makeNews } from "./news.js";
import { UsageCounter, recordHit, readSummary } from "../../shared/usage.js";

export { UsageCounter };                                   // the Durable Object class the usage tallies live in (see wrangler.jsonc)

const R = globalThis.raReadRecord;
if (!R) throw new Error("record-reader.js did not load");

const memo = new Map();                                    // parsed files, per isolate, for ten minutes (see loader.js)
const loader = env => makeLoader({ env, cache: caches.default, memo });

export default {
  async fetch(request, env, ctx) {
    const tools = makeTools({ load: loader(env), R, terms: { ...terms, asOf: (terms.sources && Object.values(terms.sources)[0] && Object.values(terms.sources)[0].checked) || null } });
    /* The tallies are optional: with no USAGE binding (a local test, a preview) the API answers exactly as before. */
    const count = env.USAGE ? info => ctx.waitUntil(recordHit(env, info)) : null, usage = env.USAGE ? days => readSummary(env, days) : null;
    return makeHandler(tools, { news: makeNews({ cache: caches.default }), count, usage })(request, env);
  },
};
