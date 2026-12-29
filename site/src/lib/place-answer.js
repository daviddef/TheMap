/* THE SHORT ANSWER ON A PLACE PAGE (roadmap 2.6, 29 Dec 2026): «who held the registers of X in the years its books cover, what is online, where to start»,
   in a few lines a reader (or a search engine, or an assistant quoting the page) can lift whole. It is built ONLY from what the page already holds, and a
   line with nothing behind it is left out, never filled with a guess: an era the Atlas has not worked out is not «nobody», a place with no listed
   volume is not «nothing exists». Pure functions, so the test runs them without a build.

   place:   { name }
   region:  { eras: [{ from, to, polity, regime, filedUnder: [providerId], noRegisters }] } | null
   regimes: regions.json's `regimes` (label per regime)
   prov:    { providerId: { name } }
   span:    [from, to] | null, the years the listed volumes cover
   cs:      the collections: { title, url, access, from, to, provider }
   heldBy:  heldByLines(...): { office, what, source, read, url }
   volTotal: the number the page prints for «N volumes» */

const ONLINE = new Set(["free", "account"]);

/* «ARHiNET — Croatian State Archives» is «ARHiNET» in a line of five names: the part before the dash is the name the archive goes by */
export function shortName(n) { const s = String(n || ""); const i = s.indexOf(" \u2014 "); return i > 2 ? s.slice(0, i) : s; }

/* the eras the listed books reach, oldest first, at most three (a place with seven eras and books across all of them gets the three that hold most) */
export function erasFor(region, span) {
  const eras = (region && region.eras) || [];
  if (!eras.length) return [];
  const hit = span ? eras.filter((e) => +e.from < span[1] + 1 && +e.to > span[0]) : eras.slice(-2);
  const worked = hit.filter((e) => (e.filedUnder && e.filedUnder.length) || e.noRegisters);
  const pick = worked.length > 3
    ? worked.slice().sort((a, b) => (Math.min(+b.to, span ? span[1] : +b.to) - Math.max(+b.from, span ? span[0] : +b.from)) - (Math.min(+a.to, span ? span[1] : +a.to) - Math.max(+a.from, span ? span[0] : +a.from))).slice(0, 3)
    : worked;
  return pick.sort((a, b) => +a.from - +b.from);
}

export function onlineCounts(cs) {
  const list = Array.isArray(cs) ? cs : [];
  const n = (a) => list.filter((c) => c.access === a).length;
  const free = n("free"), account = n("account");
  return { total: list.length, free, account, online: free + account, paper: n("onsite"), other: list.length - free - account - n("onsite") };
}

export function startHere(cs) {
  const list = (Array.isArray(cs) ? cs : []).filter((c) => c && c.url && ONLINE.has(c.access));
  const rank = (c) => (c.access === "free" ? 0 : 1);
  list.sort((a, b) => rank(a) - rank(b) || (a.from || 9999) - (b.from || 9999));
  return list[0] || null;
}

export function answer({ place, region, regimes = {}, prov = {}, span, cs, heldBy = [], volTotal = 0 }) {
  const out = { held: null, eras: [], online: null, start: null };
  const h = (heldBy || [])[0];
  if (h && h.office) out.held = { office: h.office, what: h.what || "", source: h.source, read: h.read, url: h.url };
  out.eras = erasFor(region, span).map((e) => ({
    from: e.from, to: e.to, polity: e.polity || (regimes[e.regime] && regimes[e.regime].label) || "",
    none: !!e.noRegisters && !(e.filedUnder && e.filedUnder.length),
    archives: (e.filedUnder || []).filter((f) => prov[f]).slice(0, 4).map((f) => ({ id: f, name: shortName(prov[f].name) })),
  }));
  const c = onlineCounts(cs);
  if (c.total > 0) out.online = Object.assign({ of: Math.max(volTotal || 0, c.total) }, c);
  out.start = startHere(cs);
  out.any = !!(out.held || out.eras.length || out.online || out.start);
  return out;
}

/* the same answer as one sentence, for tests and for anything that wants plain text */
export function say(a, name) {
  const t = [];
  if (a.held) t.push(`${a.held.office} ${a.held.what || "holds the records"}`.trim() + ".");
  a.eras.forEach((e) => t.push(`${e.from}–${e.to}, ${e.polity}: ` + (e.none ? "no registers exist." : `filed with ${e.archives.map((x) => x.name).join(", ")}.`)));
  if (a.online) t.push(`${a.online.online} of ${a.online.total} listed volumes can be opened online` + (a.online.paper ? `, ${a.online.paper} only on paper.` : "."));
  if (a.start) t.push(`Start with ${a.start.title}.`);
  return t.join(" ");
}
