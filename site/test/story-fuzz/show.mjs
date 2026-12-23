/* PRINT GENERATED STORIES, to look at what the generator writes.  node site/test/story-fuzz/show.mjs [lang=en] [noise=0] [count=8] [firstSeed=1] */
import { makeFamily } from "./model.mjs";
import { makeStory } from "./render.mjs";
const [lang, noise, n, first] = [process.argv[2] || "en", +process.argv[3] || 0, +process.argv[4] || 8, +process.argv[5] || 1];
for (let s = first; s < first + n; s++) {
  const fam = makeFamily(s, { lang }), st = makeStory(fam, { lang, noise });
  console.log(`--- seed ${s} ${fam.shape} [${fam.tags}]\n${st.text}`);
}
