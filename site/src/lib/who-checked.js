/* WHO READ A SOURCE'S PAGE, said as the data says it (28 Dec 2026).
 * The providers page used to tell every reader that «a person last checked» every row. The rows say otherwise: most were read by an AI agent
 * and four by a person, and a trusted reference does not hide which. `surveyedBy` is the kind of reader, `surveySource` the page that was read,
 * `surveyQuote` the sentence that settled the access class. A row with none of them says only the date, and says that it does not know. */

export function readerOf(p) {
  const by = String((p && p.surveyedBy) || "").toLowerCase();
  if (!by) return { kind: "unknown", label: "a reader the record does not name" };
  if (/\bperson\b/.test(by) && !/not a person/.test(by)) return { kind: "person", label: "a person" };
  if (/\bai\b|claude|cursor|agent/.test(by)) return { kind: "ai", label: "an AI agent, not yet reviewed by a person" };
  return { kind: "unknown", label: "a reader the record does not name" };
}

/* The sentence for a source's page: «Last checked 9 October 2026 by an AI agent, not yet reviewed by a person.» Plain data in, plain text out. */
export function checkedLine(p) {
  const r = readerOf(p);
  return `Last checked ${p.checked} by ${r.label}.`;
}

/* The page it was read from and the sentence read there, only when both exist and the source is a web address. */
export function evidenceOf(p) {
  const src = /^https?:\/\//.test((p && p.surveySource) || "") ? p.surveySource : "";
  const quote = String((p && p.surveyQuote) || "").trim();
  return src || quote ? { source: src, quote: quote.length > 400 ? quote.slice(0, 397) + "…" : quote } : null;
}
