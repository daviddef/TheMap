/* WHO HOLDS A COLLECTION ROW.

   collections-full.json is FamilySearch's catalogue (data/collections.json, no
   `provider` on any row) with every holder's coverage claims appended to it by
   scripts/build.py (data/coverage-claims*.json: Rigsarkivet, Open Archieven,
   Porta fontium, the National Archives of Ireland and others), and each of
   those rows carries the holder's provider id. Pages that headed the whole list
   "FamilySearch collections", with FamilySearch's «a free account opens the
   images», were describing a Danish parish-register site in FamilySearch's
   words, and printing «0 records» for holders that state no count at all.

   So: a row without a provider is FamilySearch's; a row with one is that
   holder's, named from providers.json. */
export const isFamilySearch = (c) => !c.provider;

/* The holder's own name for itself; the row's own `holder` text (Open Archieven
   names the archive that holds each set) when the provider is not in the list;
   the id last, so a row is never printed with no holder at all. */
export function holderName(c, byId) {
  const p = (byId || {})[c.provider];
  return (p && p.name) || c.holder || c.provider || "another holder";
}

/* A holder's rows, grouped by holder and sorted by holder name, then title (by
   name, not by size: a reader looks for a holder, not the biggest). */
export function byHolder(rows, byId) {
  const bag = new Map();
  for (const c of rows) {
    const k = c.provider || "";
    if (!bag.has(k)) bag.set(k, { id: k, name: holderName(c, byId), url: ((byId || {})[k] || {}).url || null, rows: [] });
    bag.get(k).rows.push(c);
  }
  const out = [...bag.values()];
  out.forEach((g) => g.rows.sort((a, b) => String(a.title).localeCompare(String(b.title))));
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/* «1,234 records», or nothing: a holder that states no count has no zero to
   print, and a zero would read as «nothing is held». */
export const recordsText = (n) => (n > 0 ? `${n.toLocaleString("en")} records` : "");
