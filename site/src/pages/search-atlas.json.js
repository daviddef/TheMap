/* WHAT THE HEADER SEARCH KNOWS BEFORE IT ASKS FOR ANYTHING ELSE: countries, flag histories, hubs and eras, in one file fetched when the box is first opened.
 *
 * David: «when using search, and typing, e.g. croatia, i dont see flags, or countries, names, era's, hubs». The box answered from the directory of sources alone.
 * Places and names have their own files (index.json, the gazetteer and surname shards, given-names.json) and are not repeated here.
 *
 * flags:     [name, path, inner svg of the flag (viewBox 300 × 200) or ""]
 * countries: [cc, name, places drawn, volumes walked, has a country page, index into flags or -1, [[id, name, volumes], …] its places with the most volumes]
 * hubs:      [name, path, what it is, country codes]
 * eras:      [polity, [[dates, first year, index into flags], …]], one row to a polity however many countries' pages tell it
 */
import fs from "node:fs";
import path from "node:path";
import points from "../../public/country-points.json";
import fi from "../../public/flag-index.json";
import fe from "../../public/flag-eras.json";
import { flagFor, flagHref } from "../lib/flags.js";
import { COUNTRY_PAGES } from "../lib/country-pages.js";

/* The places with the most volumes in each country. The map's first file holds only the biggest dots of each five-degree square, so a whole country can be
   absent from it; the rest are in the pi/ squares. Both are read here, at build time, so that no reader has to fetch them. */
const TOP = 6;
function topPlaces() {
  const dir = path.join(process.cwd(), "public");
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const squares = fs.existsSync(path.join(dir, "pi")) ? fs.readdirSync(path.join(dir, "pi")).filter((f) => f.endsWith(".json")).sort() : [];
  const by = new Map();
  for (const f of ["index.json", ...squares.map((f) => `pi/${f}`)]) {
    const j = read(f);
    for (const p of Array.isArray(j) ? j : j.places || []) {
      if (!p.v || !p.cc) continue;
      if (!by.has(p.cc)) by.set(p.cc, new Map());
      by.get(p.cc).set(p.i, [p.i, p.n, p.v]);
    }
  }
  return new Map([...by].map(([cc, m]) => [cc, [...m.values()].sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1])).slice(0, TOP)]));
}

export function GET() {
  const flags = (fi.countries || []).map((c) => [c.name, flagHref(c.url), c.flag || ""]);
  const byRecord = new Map((fi.countries || []).map((c, i) => [c, i]));
  const bySlug = new Map(flags.map((f, i) => [String(f[1]).replace(/^\/flags\/|\/$/g, ""), i]));
  const top = topPlaces();
  const countries = (points.countries || []).map((c) => {
    const rec = flagFor(c.cc);
    return [c.cc, c.n, c.p || 0, c.v || 0, COUNTRY_PAGES.has(c.cc) ? 1 : 0, rec ? byRecord.get(rec) : -1, top.get(c.cc) || []];
  });
  const hubs = (fi.hubs || []).map((h) => [h.name, flagHref(h.url), h.meta || "", (h.holds && h.holds.ccs) || []]);
  const eras = new Map();
  for (const e of fe.eras || []) {
    const at = bySlug.get(e.slug);
    if (at === undefined || !e.polity) continue;
    if (!eras.has(e.polity)) eras.set(e.polity, []);
    eras.get(e.polity).push([e.dates || "", typeof e.from === "number" ? e.from : null, at]);
  }
  return new Response(JSON.stringify({ flags, countries, hubs, eras: [...eras] }), { headers: { "Content-Type": "application/json" } });
}
