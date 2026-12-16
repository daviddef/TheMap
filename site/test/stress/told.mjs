/* One pasted story, read the way the PAGE reads it: story-kin's rewording first, then the parser. Not part of npm test (it needs the built data, like the rest of this folder).
   node test/stress/told.mjs FILE   (the file holds the story; nothing is printed that the story does not say) */
import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url";
import { F, A, ctx, parse } from "./ctx.mjs";
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const kin = (() => { const w = {}; new Function("window", fs.readFileSync(path.join(SITE, "public/js/story-kin.js"), "utf8"))(w); return w.raStoryKin; })();
const text = process.argv[2] === "-e" ? process.argv[3] : fs.readFileSync(process.argv[2], "utf8");
const rw = kin.rewrite(text, w => !!ctx.given[A.fold(w)], plain => !!(F.takesFamily && F.takesFamily(plain, ctx)));
const t = rw.changed ? rw.text : text;
console.log("— reworded:", !!rw.changed, rw.changed ? "(" + (rw.notes ? rw.notes.length : "?") + " notes)" : "");
if (rw.changed && process.argv.includes("text")) console.log(t);
const p = parse(t);
console.log("rel=" + p.rel + " name=" + JSON.stringify(p.name));
console.log("stops=" + (p.stops || []).map(s => s.row.n + "/" + s.row.cc + "/" + (s.year ?? "-") + "/" + s.role).join(" > "));
for (const x of (p.people || [])) console.log("  " + x.role + ": " + (x.name || "?") + (x.events && x.events.length ? " [" + x.events.map(e => e.type + (e.year || "") + (e.place ? "@" + e.place.row.n : "")).join(", ") + "]" : ""));
console.log("keys: " + Object.keys(p).join(" "));
