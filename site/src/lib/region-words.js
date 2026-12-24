/* THE NAMES A STORY USES FOR A REGION, as keys, for the story reader.
 *
 * A story says «born in Dalmatia», «from Slavonia», «the Banat», «came from Lika». These are regions, not towns. The worldwide gazetteer holds a Dalmatia in
 * Pennsylvania, a Slavonia in Colorado, three Likas in the Philippines, and the reader drew those. The Atlas already holds the regions (data/regions.json, 994 of
 * them, each with its countries, its outline and, where it has them, other names); here each name a region goes by is a key to it:
 *   tier 1  the region's own name: the head of its label («Dalmatia» from «Dalmatia», «Bavaria» from «Bavaria — Munich, Franconia and Swabia», «Banat» from
 *           «Transylvania and the Banat»), and the other names it lists in `alt` («Dalmacija», «Siebenbürgen»);
 *   tier 2  a name in its `sub` line («Lika, Kordun, Banija, …») that is no place the Atlas holds, in one word.
 * Nothing is typed or guessed: a key is here because regions.json says so. The reader applies a key only where no place of that name lies in the region's own
 * countries and no well-documented namesake exists elsewhere, so «Bavaria» (a place the Atlas holds) and «Aurora, Illinois» are left as they are.
 *
 * Output (compact; the reader turns it into keys when it loads it, so that one fold serves both):
 *   r: [[id, name, cc, x, y, "CC,CC", [tier 1 names], [tier 2 names]], …]   the region: its main country (the one with most of its places, else the first listed), the middle
 *      of its outline, all its countries, and the names it goes by. A name two regions both claim stays with the one whose claim is stronger (tier, then the label's
 *      own head before an alternative name, then the region with fewer countries).
 * Pure: the build (src/pages/place-aliases.json.js) and the test harness both call it with the parsed files. */

export function fold(s) {
  return String(s == null ? "" : s).toLowerCase()
    .replace(/đ/g, "d").replace(/ł/g, "l").replace(/ø/g, "o").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/œ/g, "oe")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

const COMPASS = /^(?:northern|southern|eastern|western|central|upper|lower|north|south|east|west|greater|inner|outer)\b/i;
const NOT_NAME = /^(?:every|all|the rest|other|some|parts?|a few|many|most)\b|\d/i;

/* the names a label gives the region itself: «Transylvania and the Banat» is Transylvania and the Banat; «Bavaria — Munich, Franconia and Swabia» is Bavaria */
export function labelNames(label) {
  const l = String(label || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const head = l.split(/ [—–-] |: /)[0];
  const out = [];
  for (let part of head.split(/ and the | and |, | \/ /)) {
    part = part.replace(/^the\s+/i, "").trim();
    if (!part || COMPASS.test(part) || NOT_NAME.test(part) || part.split(" ").length > 3) continue;
    out.push(part);
  }
  return out;
}

/* the names a `sub` line lists, one word each: «Lika, Kordun, Banija, the Slavonian frontier, Srijem» is Lika, Kordun, Banija, Srijem */
export function subNames(sub) {
  const out = [];
  for (let x of String(sub || "").split(/,|;| and /)) {
    x = x.replace(/\([^)]*\)/g, " ").split(/ [—–-] /)[0].replace(/\s+/g, " ").trim();
    if (x && !/\s/.test(x) && x.length >= 4 && /^\p{Lu}/u.test(x)) out.push(x);
  }
  return out;
}

function middle(ring) {
  let y = 0, x = 0, n = 0;
  for (const p of ring || []) if (Array.isArray(p) && p.length >= 2) { y += p[0]; x += p[1]; n++; }
  return n ? [+(x / n).toFixed(3), +(y / n).toFixed(3)] : null;
}

export function regionWords(regions, places) {
  const list = Array.isArray(regions) ? regions : (regions && regions.regions) || [];
  const rows = Array.isArray(places) ? places : Array.isArray(places && places.places) ? places.places : Object.values((places && places.places) || places || {});
  const known = new Set(), tally = {};
  for (const p of rows) {
    known.add(fold(p.name));
    for (const n of p.names || []) known.add(fold(n.n));
    if (p.region && p.country) { const t = (tally[p.region] ||= {}); t[p.country] = (t[p.country] || 0) + 1; }
  }
  const claims = {}, made = [];
  const claim = (key, ri, tier, rank, name, ncc, id) => { if (key.length < 4) return; (claims[key] ||= []).push({ ri, tier, rank, name, ncc, id }); };
  for (const reg of list) {
    const m = middle(reg.ring);
    if (!m || !(reg.countries || []).length) continue;
    const t = tally[reg.id] || {};
    const main = Object.keys(t).sort((a, b) => t[b] - t[a] || a.localeCompare(b))[0] || reg.countries[0];
    const names = labelNames(reg.label);
    const ri = made.push([reg.id, names[0] || String(reg.label || "").split(/ [—–-] |: /)[0].replace(/^the\s+/i, ""), main, m[0], m[1], reg.countries.join(","), [], []]) - 1;
    names.forEach((n, i) => claim(fold(n), ri, 1, i === 0 ? 0 : 1, n, reg.countries.length, reg.id));
    for (const a of reg.alt || []) claim(fold(a), ri, 1, 2, a, reg.countries.length, reg.id);
    for (const s of subNames(reg.sub)) { const f = fold(s); if (!known.has(f)) claim(f, ri, 2, 3, s, reg.countries.length, reg.id); }
  }
  for (const key of Object.keys(claims).sort()) {
    const c = claims[key].sort((a, b) => a.tier - b.tier || a.rank - b.rank || a.ncc - b.ncc || a.id.localeCompare(b.id))[0], row = made[c.ri][c.tier === 1 ? 6 : 7];
    if (!row.some((x) => fold(x) === key)) row.push(c.name);
  }
  return { r: made.filter((x) => x[6].length || x[7].length) };
}
