/* Many pasted stories, read the way the PAGE reads them (story-kin's rewording first, then the parser), in ONE process (the gazetteer loads once).
   node test/stress/told-batch.mjs FILE   (stories separated by a line holding only ---)  Prints what each was read as. Needs the built data, like the rest of this folder. */
import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { F, A, ctx, parse } from "./ctx.mjs";
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const kin = (() => { const w = {}; new Function("window", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(w); return w.raStoryKin; })();
const show = (o, n = 220) => { const s = JSON.stringify(o); return s && s.length > n ? s.slice(0, n) + "…" : s; };
export function read(text) {
  const rw = kin.rewrite(text, w => !!ctx.given[A.fold(w)], plain => !!(F.takesFamily && F.takesFamily(plain, ctx)));
  const t = rw.changed ? rw.text : text;
  return { rw, t, p: parse(t) };
}
if (process.argv[1] && process.argv[1].endsWith("told-batch.mjs")) {
  const stories = fs.readFileSync(process.argv[2], "utf8").split(/\n---\n/).map(s => s.trim()).filter(Boolean);
  for (const s of stories) {
    const { rw, t, p } = read(s);
    console.log("\n» " + s.replace(/\s+/g, " ").slice(0, 150));
    if (rw.changed) console.log("  reworded: " + t.replace(/\s+/g, " ").slice(0, 200));
    console.log("  rel=" + p.rel + " name=" + JSON.stringify(p.name) + " born=" + show(p.born, 60) + " stops=" + (p.stops || []).map(x => x.row.n + "/" + (x.year ?? "-") + "/" + x.role).join(" > "));
    for (const x of (p.people || [])) console.log("  person " + x.role + ": " + (x.name || "?") + (x.events && x.events.length ? " [" + x.events.map(e => e.type + (e.year || "") + (e.place ? "@" + e.place.row.n : "")).join(", ") + "]" : ""));
    if ((p.siblings || []).length) console.log("  siblings " + show(p.siblings.map(x => x.name + (x.label ? "" : ""))));
    if ((p.others || []).length) console.log("  others " + show(p.others.map(x => (x.kin || "") + ":" + x.name)));
    if ((p.kin || []).length) console.log("  kin " + show(p.kin.map(x => x.name + "/" + (x.label || "") + "/" + (x.stops || []).map(y => y.row.n).join("+")), 300));
    if ((p.suggest || []).length) console.log("  suggest " + show(p.suggest.map(x => x.typed + "->" + (x.options || []).map(o => o.n).join("|")), 200));
    if (p.occupation) console.log("  occupation " + p.occupation);
  }
}
