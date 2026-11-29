/* PARISH BOOK LISTS, one file per holder in data/parish-lists/, written by scripts/import-parish-lists.py.

   A row is a parish as the holder's own list names it. It carries no coordinates and no present-day country, so it is
   shown on the list's page and offered from a country's page, and is deliberately not hung on any place: a name alone
   does not say which of two namesake villages is meant. */
import fs from "node:fs";
import path from "node:path";

const CANDIDATES = [path.join(process.cwd(), "..", "data", "parish-lists"), path.join(process.cwd(), "data", "parish-lists")];
const ORDER = ["finland-sshy", "agad-warsaw", "belarus-archives", "szczecin-archive", "venice-patriarchate", "concordia-pordenone"];
let cache = null;

export function parishLists() {
  if (cache) return cache;
  const dir = CANDIDATES.find((d) => fs.existsSync(d));
  const files = dir ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
  const rank = (l) => (ORDER.indexOf(l.id) + 1) || ORDER.length + 1;
  cache = files.map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  return cache;
}

export const listsFor = (cc) => parishLists().filter((l) => l.countries.includes(cc));
export const yearsOf = (p) => (p.from && p.to ? (p.from === p.to ? `${p.from}` : `${p.from}–${p.to}`) : p.from ? `from ${p.from}` : p.to ? `to ${p.to}` : "");
