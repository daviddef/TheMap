/* THE BUILD'S VERSION, FOR THE "NEW VERSION AVAILABLE" NOTE.

   A page that stays open for hours (the Tree Canvas, Orbit, the map) keeps running the code it was loaded with. When a newer build goes live it
   cannot tell. At the end of every build this writes /version.json, {"v": "<12 hex>"}; public/js/update-notice.js asks for it now and then and,
   when it differs from the one it first saw, shows a small "A new version is available · Update".

   WHAT THE NUMBER IS. A fingerprint of the files a visitor's browser RUNS: the page templates, layouts, components, scripts and stylesheets, as
   committed. Data does not count, because a data-only deploy (a research publish, a corpus refresh) changes nothing a page needs to reload for, and
   a note after every one of those would be noise. It is read from git (the blob id of each file), not from the built output, so every slice of the
   sliced production build computes the same number and nothing here depends on the clock. Without git (a tarball, a container) it is "dev", and the
   page says nothing; it never fails a build.

   Run in the build (astro:build:done), not as an npm step, because production runs `astro build` directly (.github/workflows/deploy-r2.yml). */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/* directories whose every tracked file counts, and the file types that count */
export const WATCH_DIRS = [
  "site/src/pages", "site/src/layouts", "site/src/components", "site/src/lib", "site/src/styles", "site/src/flags-pages",
  "site/public/js", "site/public/tree-canvas", "site/public/orbit", "site/public/roots", "site/public/vendor",
];
/* and the files at the top of site/public (styles.css, atlas-tokens.css, the basemap and story stylesheets) */
export const WATCH_ROOT = "site/public/";
export const COUNTS = /\.(astro|js|mjs|ts|css|html)$/;

/* pure: [[path, blobId], ...] -> 12 hex characters. Order does not matter; one changed file changes it. */
export function fingerprint(files) {
  const h = createHash("sha1");
  for (const [p, id] of [...files].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) h.update(p + " " + id + "\n");
  return h.digest("hex").slice(0, 12);
}

/* "mode type blob<TAB>path" lines of `git ls-tree` -> the [path, blob] pairs that count */
export function parseTree(text) {
  const out = [];
  for (const line of String(text).split("\n")) {
    const m = /^\d+ blob ([0-9a-f]{40})\t(.+)$/.exec(line);
    if (m && COUNTS.test(m[2])) out.push([m[2], m[1]]);
  }
  return out;
}

export function buildVersion(cwd, ref = "HEAD") {
  try {
    const run = (args) => execFileSync("git", ["ls-tree", "--full-tree", ...args], { cwd, encoding: "utf8", maxBuffer: 128 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
    const files = parseTree(run(["-r", ref, "--", ...WATCH_DIRS])).concat(parseTree(run([ref, "--", WATCH_ROOT])));
    return files.length ? fingerprint(files) : "dev";
  } catch (e) {
    return "dev";
  }
}

export function versionIntegration() {
  const here = dirname(fileURLToPath(import.meta.url));
  return {
    name: "ra-build-version",
    hooks: {
      "astro:build:done": ({ dir }) => {
        let v = "dev";
        try { v = buildVersion(here); } catch (e) { /* never fail a build over this */ }
        try { writeFileSync(join(fileURLToPath(dir), "version.json"), JSON.stringify({ v }) + "\n"); } catch (e) { /* nor over this */ }
      },
    },
  };
}
