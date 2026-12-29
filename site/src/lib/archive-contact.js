/* The contact the Atlas holds for one archive, for its own page («Write to this archive», roadmap 2.5). Built once from the same three files as /archives-near.json, so the page and the
   story plan can never say two different things: data/provider-emails.json first, then what Wikidata states, a `dead` address never. Returns null when the Atlas holds nothing. */
import providers from "../../../data/providers.json";
import contacts from "../../../data/provider-contacts.json";
import own from "../../../data/provider-emails.json";
import { buildArchivesNear } from "./archives-near.js";

let byId = null;
export function contactFor(id) {
  if (!byId) {
    const built = buildArchivesNear(providers, contacts, own), cols = built.cols;
    byId = new Map();
    for (const r of built.rows) { const o = {}; cols.forEach((c, i) => { o[c] = r[i]; }); byId.set(o.id, o); }
  }
  const c = byId.get(id);
  if (!c || !(c.email || c.post || c.tel || c.form)) return null;
  return { email: c.email || "", post: c.post || "", tel: c.tel || "", form: c.form || "", state: c.state || "", branches: c.branches || [] };
}
export const STATE_SAY = { answered: "has replied to a letter sent from here", delivered: "a letter sent from here was delivered", listed: "published by the institution itself", unverified: "not confirmed: check its own page first", wikidata: "from Wikidata: check it is current" };
