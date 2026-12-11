/* WHICH OFFICE HOLDS THE RECORDS FOR A PLACE (`held_by` on the place's detail file, written by scripts/held_by.py from data/jurisdictions/).
 * The sentence is always «Records for this place are held by <office> (stated by <source>, read <date>)»: the source says it and the page
 * says which source, so it is never «nearest» and never the Atlas's own opinion. Pure functions, so the test can run them without a build. */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* "2026-12-11" -> "11 December 2026"; anything that is not a date comes back as it is. */
export function readOn(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : String(iso || "");
}

/* The lines the page prints, from the place's `held_by`. An entry without an office, a source and a date is dropped: a claim with no page
 * behind it is not printed. `about` is the Atlas's own page for the office as a source, only where the build linked it by provider id. */
export function heldByLines(list, href = (s) => s) {
  return (Array.isArray(list) ? list : [])
    .filter((e) => e && e.office && e.source && e.url && e.read)
    .map((e) => ({
      office: e.office,
      kind: e.kind || "",
      what: e.what || "",
      area: e.area || "",
      via: e.via || "",
      source: e.source,
      url: e.url,
      read: readOn(e.read),
      note: e.note || "",
      about: e.provider ? href(`/archive/${e.provider}/`) : "",
      contact: !!e.contact,
    }));
}
