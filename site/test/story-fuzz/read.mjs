/* WHAT THE READER DOES WITH ONE STORY, as the page reads it: the summary line, the unplaced note, the place cards and the doubt.  node site/test/story-fuzz/read.mjs "My grandfather was born in Cork in 1900." */
import { readStory } from "./score.mjs";
for (const t of process.argv.slice(2)) { const r = await readStory(t, {plan:false}); console.log("TEXT",t,"\nLINE",r.line,"\nUNPLACED",r.unplaced,"\nCARDS",r.cards.map(c=>c.name+"/"+c.cc).join("|"),"\nDOUBT",r.doubt&&r.doubt.what, "\nPROBS", JSON.stringify((r.check&&r.check.problems||[]).map(p=>[p.code,p.words,p.severity]))); }
