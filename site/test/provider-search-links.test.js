/* PROVIDER SEARCH LINKS. data/providers.json rows may carry `searchLink` (a template with {surname} {given} {year} {q}) and
 * `searchKind`. The story roadmap fills the template in and sends a person to the record search itself, so a template must stay a
 * valid link whether a placeholder gets a value or an empty string, and must stay on the source's own host. A pattern is added only
 * after it was seen on the site (its help page, or one manual search); none is guessed. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const P = JSON.parse(fs.readFileSync(path.join(here, "../../data/providers.json"), "utf8")).providers;
const WITH = P.filter((p) => p.searchLink !== undefined || p.searchKind !== undefined);
const KINDS = ["name-index", "catalogue", "images", "newspaper", "guide"];
const HOLES = ["surname", "given", "year", "q"];
// Hosts other than the row's own (provider id -> hosts). Keep in step with SEARCH_HOST_ALLOW in scripts/check-data.py.
const ALLOW = {};
const fill = (tpl, v) => tpl.replace(/\{([^{}]*)\}/g, (_, k) => encodeURIComponent(v[k] ?? ""));
const bare = (h) => h.replace(/^www\./, "");

test("some providers carry a search link", () => {
  assert.ok(WITH.length >= 5, `only ${WITH.length} rows have one`);
});

test("a row has both fields, or neither", () => {
  for (const p of WITH) {
    assert.equal(typeof p.searchLink, "string", `${p.id}: searchKind without a searchLink`);
    assert.ok(KINDS.includes(p.searchKind), `${p.id}: searchKind ${p.searchKind}`);
  }
});

test("every template is https and holds only the allowed placeholders", () => {
  for (const p of WITH) {
    assert.ok(p.searchLink.startsWith("https://"), `${p.id}: not https`);
    const used = [...p.searchLink.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
    for (const k of used) assert.ok(HOLES.includes(k), `${p.id}: placeholder {${k}}`);
    assert.equal(p.searchLink.split("{").length, p.searchLink.split("}").length, `${p.id}: unbalanced braces`);
  }
});

test("with every placeholder empty, and with sample values, the link parses and stays on the source's own host", () => {
  for (const p of WITH) {
    const own = bare(new URL(p.url).hostname);
    for (const v of [{}, { surname: "Tomasek", given: "Anna", year: "1901", q: "Anna Tomasek" }]) {
      const u = new URL(fill(p.searchLink, v));
      assert.equal(u.protocol, "https:", p.id);
      const h = u.hostname;
      assert.ok(h === own || h.endsWith("." + own) || (ALLOW[p.id] || []).includes(h), `${p.id}: ${h} is not ${own}`);
    }
  }
});

test("sample values land in the link, and nothing stray is left", () => {
  for (const p of WITH) {
    const v = { surname: "Tomasek", given: "Anna", year: "1901", q: "Anna Tomasek" };
    const out = fill(p.searchLink, v);
    assert.ok(!/[{}]/.test(out), `${p.id}: a placeholder survived`);
    const used = [...p.searchLink.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
    assert.ok(used.length > 0, `${p.id}: a template with no placeholder is a front page`);
    for (const k of used) assert.ok(out.includes(encodeURIComponent(v[k])), `${p.id}: {${k}} did not land`);
  }
});

test("a blank placeholder never leaves a template that is only blanks", () => {
  // The consumer sends nobody to a search with nothing in it: at least one placeholder in each template must be a name.
  for (const p of WITH) {
    const used = [...p.searchLink.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
    assert.ok(used.some((k) => ["surname", "given", "q"].includes(k)), `${p.id}: no name placeholder`);
  }
});
