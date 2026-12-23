# Story fuzz: invented families, told in words, and a scoreboard for the story reader

Made-up stories from a **hidden truth**, marked against that truth. It measures `story-engine.js`, `story-check.js`, `story-kin.js` and `story-todo.js`; it changes none of them
(not part of `npm test`, except the 3-test smoke file `test/story-fuzz-smoke.test.js`, which asserts nothing about reader quality).

    node site/test/story-fuzz/run.mjs --n 2000 --seed 1                      # about 40 s: 2000 stories, English/Croatian/Italian/German, noise 0-3
    node site/test/story-fuzz/run.mjs --n 500 --lang en --noise 0 --json /tmp/out.json
    node site/test/story-fuzz/show.mjs hr 2 6                                 # print six Croatian stories at noise 2 (what the generator writes)
    node site/test/story-fuzz/read.mjs "My grandfather was born in Cork in 1900."   # what the reader does with one story
    node site/test/story-fuzz/calibrate.mjs                                   # which of the generator's places the Atlas resolves alone

    node site/test/story-fuzz/run.mjs --n 1000 --seed 1 --wide 1000 --json before.json   # + 1000 stories of the NEW constructions, and the BY CONSTRUCTION table
    node site/test/story-fuzz/run.mjs --compare before.json after.json                    # what moved between two runs (see "Compare two runs")

**Two instruments, two jobs.** This one invents thousands of stories and scores percentages; it finds what nobody thought of, and averages can hide a construction that fails every time.
`../story-gold/` holds 90-odd hand-written stories with the exact truth, one pass or fail each and a pass rate per construction: read `../story-gold/README.md` for how to add the story
the owner pasted. Use both: gold for "does it read what people actually write", fuzz for volume, noise and the metamorphic checks.

Flags: `--wide N` (N extra stories of the new constructions, English, a separate draw: see "The wide constructions"), `--unknown-rate R` (share of given names the catalogue does not hold in those, default 0.5), `--compare a.json b.json`, `--n` stories (default 200), `--seed`, `--lang en|hr|it|de|all` (comma list ok), `--noise 0-3|all`, `--meta-every K` (a metamorphic check on every Kth story, default 5, 0 = off),
`--shrink N` (minimal story for the N largest clusters, default 10), `--show N` clusters printed, `--json path` (the full result; keep it out of the repo). Same seed, same stories, same
numbers (timings differ). Needs the built data in `site/public/` (index.json, pi/, g/, given-names.json, shards.json) exactly as `test/story-usecases.test.js` does.

## The pieces

| file | what it is |
|---|---|
| `places.mjs` | the places the generator may tell: real ones (each checked by `calibrate.mjs`), countries, ambiguous names (Perth, Hamilton, Springfield, Dalmatia, told with a qualifier), invented hamlets the Atlas cannot hold, the words that are **not** places (navy, regiment, church, ship, firm, hospital), surnames that are also places |
| `model.mjs` | seeded PRNG (mulberry32) and the hidden family: 1-3 generations, roles, given name or none, born/moved/married/died, service, confession, kids, two-sided, step/half, adoption, special tags |
| `templates.mjs` | the words, 4 languages, 6+ phrasings per event kind (`[a|b]` = participle by sex). **To add a phrasing, append a string.** |
| `render.mjs` | `plan()` decides every phrasing once; `layout()` turns it into text; keeps a **ledger** of exactly what was told. Noise 0-3 |
| `score.mjs` | reads a story the way the page does (kin rewrite, reader, gather, `Check.check` with the page's options, `unplacedNote`, `Todo.build`) and scores it against the ledger |
| `run.mjs` | the loop, the tables, BY CONSTRUCTION, the failure clusters with shrunk stories, the metamorphic checks, `--wide`, `--compare` |
| `compare.mjs` | `--compare before.json after.json` |

## The wide constructions (`--wide N`)

The old shapes (a person, a couple, a lineage, kids, two-sided, great, siblings, adoption, step/half) never wrote the sentences real people paste. `makeWideFamily` (`model.mjs`) and
`planWide` (`render.mjs`) with the phrases in `WIDE` (`templates.mjs`) add them, English only, with their own ledger facts:

| shape | what it writes |
|---|---|
| `kidslist` | «had 3 children, A, B and C», «had two sons A and B», «left behind N children», «was survived by», «The children of my father X were …» |
| `untilmove` | «stayed in X until/till/up to YEAR when they moved to Y and later to Z», for one person, «They all», «The family», or «N children, A and B who all remained …» |
| `owner` | the owner's pasted shape: a violent death with no place («was in the war in 1946 and was shot by the partisans»), «His wife was W and he left behind N children, A and B who all remained in X, Country until YEAR when they moved …» |
| `violent` | a death by violence with and without a year, with and without a place |
| `disappear` | «disappeared in YEAR», «went missing … never seen again», «never came back» |
| `latermoves` | «went to X in 1910, came back to Y in 1920 and later went to Z» (a return move) |
| `groupwe` | «My parents A and B and I lived in X until YEAR when we moved to Y and later to Z» |

Given names are drawn from a list the catalogue holds and a list it does not (`UNKNOWN_GIVEN` / `KNOWN_GIVEN` in `model.mjs`; `story-fuzz-wide.test.js` checks both against
`given-names.json`), at `--unknown-rate` (default 0.5). New ledger kinds: `stayed` (the year is the **departure**), a death with a cause and no place, `disappeared`, `intended`.
New rates (extra, not in the overall mean): person recall for unknown / known names, a death kept as a death, a disappearance not read as a death, a stay «until YEAR» not read
as an arrival. `scoreStory` flags «place stayed in until a year read as an arrival there» (the owner's «Moved to Senj in 1951»).

**The old stories do not move.** The wide draw has its own seed space (`seed * 1000003 + 500000 + i`) and its own random stream, `makeFamily` and every old template are untouched, and
`--wide` adds stories after the old ones and keeps its own totals: `--seed 1 --n 1000` without `--wide` gives the same stories and the same numbers as before (`story-fuzz-wide.test.js`
pins a hash of the first 200 old stories, text and ledger). The only change to old output is the new rows in `--json` (`byConstruction`, `storyLog`, `wide`), and new lines in the
category table that are printed only when a run holds data for them.

## BY CONSTRUCTION

Every story, old and new, carries the constructions it contains (the new shapes name theirs; an old story's come from its shape and tags: `children-list`, `two-sided`,
`step-family`, `adoption`, `unknown-place`, `ambiguous-place`, `later-to`...). The table prints, per construction, the stories with it, how many were **clean** (no failure of any
kind), the percentage, and the commonest failure. An average of eleven rates hides a construction that fails every time; this does not. `--json` carries it as `byConstruction`.

## Compare two runs

`run.mjs --compare before.json after.json` (both written with `--json`, same `--seed`, `--n`, `--wide`) prints the categories (overall, per language, per noise level, the wide
block) and the constructions that moved by more than 0.3 point, the failure clusters whose count changed, and **every story that went from clean to not clean**, by its key
(`seed|lang|noise`), with what it now fails. Exit code 1 when anything got worse. A run written by an older version has no story log: re-run it.

## What is measured (and what is not)

Everything is scored against **what the story told**, never against what the family model also holds but the text left out. A story that says nothing of where Anna died is
not marked wrong for not knowing. The page's own gate is reproduced: a story with no place and no named person (`tellable`) shows the generic hint, runs no check and has no summary line.

| metric | definition |
|---|---|
| person recall | a named person told (given name, not typo'd) is found: a box, "also named", sibling, child or kin entry carries the name; an unnamed person told with a place or a year is found when the reader holds a box of that role with events |
| person precision | every named person the reader shows is a told one (a place word, a navy or "Hope" shown as a person is a miss) |
| role bound | the named person's entry has the told role (grandfather, mother, uncle/aunt = "brother or sister of a parent", sibling, spouse...). Step and half relations are not checked for role |
| place recall | a told real place has a card (route or kin stops) or is named in `unplacedNote`. A place every mention of which carries a typo is not asked for |
| place precision | a card exists only for a told place (or a qualifier told with it: Illinois, Ontario). A card for a navy, a church, a ship, a firm or a person's name is a miss, and says which |
| country right | the card's country is the told one, for places that are plain or that the story qualified. Unqualified ambiguous places are reported as information only |
| direction | the summary line (`F.lede`), cut into its "Your grandfather: ...; your grandmother: ..." parts, each judged against that person's told events: born/died/married/from/arrival claims, the year beside a birth or death, journeys in order, no "arriving". A death read as an arrival is its own signature |
| attribution | the born and died places sit in the right person's box (or route, for a one-person story), under the right kind of event |
| hamlet reported | an invented place (Xyzzyville) is named in the status note and has no card; a story with only a hamlet that gets the generic hint is its own signature |
| decoy clean | no navy, church, ship, firm or hospital is named in the status note |
| false doubt | "I'm not sure I read this right" shown on a story that was fully read (every told place and person right), or about a decoy, or a fully-read story with step/half persons excluded |
| plan | adoption stories get the sealed-records path (and others do not); a family told Orthodox/Jewish/Protestant gets no "Ne temere" decree chip |
| robustness | exceptions, reads over 3 s |
| metamorphic | the same facts, laid out another way, must find the same SET of places and persons: `shuffle` (person blocks in another order), `filler` (a neutral sentence added), `capitalise sentences`, `strip accents`, `reorder clauses` (the two halves of "born in X and died in Y" swapped). The base is told with no pronouns ("selfContained"), so a shuffle is not unfair to pronoun reference. Reported as a violation rate per transformation |

The **overall score** is the plain mean of the eleven rates in the first table; **clean stories** is the share of stories with no failure of any kind. Neither is a grade: they move when
the generator's mix moves. Compare a run with an earlier run on the same `--seed` and `--n`, and read the clusters.

Not measured: anything about a person or place the story did not tell; the quality of the Tidy-with-AI path; the page's translation layer (Chrome Translator / Claude) for Croatian,
Italian and German: **these languages are read by the offline reader alone, as `test/story-usecases.test.js` 9 and 9b do**, so a German score here is the offline reader's, not what the
page shows after translation. Years are checked only beside a birth or death in the summary line. Places typed with a typo are not asked for. Real people's phrasing is only approximated:
see "Known weaknesses of the generator" below.

## Failure clusters

Each failure has a short signature ("death place read as arrival", "church read as a place and put on the map"); the run counts them, and for the largest clusters shrinks the shortest
example by deleting sentences (a person's whole block when it is the sentence that names them) while the same failure persists. The result is a minimal reproducing story.

## Adding things

- **A phrasing**: append to the kind and language in `templates.mjs`. A template needs every token it names; the renderer skips one it cannot fill.
- **A language**: add `T[lang]`, `ROLEWORDS`, `POSS`, `SIDE`, `OCC`, `WARS`, `FAITH`, a year style in `years()` and place forms in `surface()` (`render.mjs`), and names in `GIVEN` (`model.mjs`).
- **A place**: add to `PLACES`, then `node test/story-fuzz/calibrate.mjs`; a place that fails alone is the data's, not a story's.
- **A noise**: a decision in `plan()` (it changes what is told) or in `layout()`/`compose()` (it only moves words).
- **An invariant**: in `run.mjs` add a transformation to the `V` table (a `layout()` variant), implement the variant in `render.mjs` (`layout()`/`compose()`), and it is reported per transformation.
- **A check on the reading**: in `score.mjs`, give the failure a signature and `tally(C, "metric", ok)` for a rate.

## The rule

When the reader is wrong, **fix the reader and keep the story as a regression** (a test in `test/`, like `story-usecases.test.js`; the cluster's minimal story is the reproduction).
When the generator is wrong (a phrasing nobody writes, a grammar slip, a place the Atlas does not hold), **fix the generator**. Never loosen the scorer to make a number rise.
Invented people only: given names from a plain list, made-up surnames; none of a family the owner researches. Places are real, plus invented hamlets.

## Known weaknesses of the generator

- English decoys (the Royal Navy, St Mary's Church, Bethlehem Steel) appear untranslated in Croatian, Italian and German text; ambiguous-place qualifiers ("Hamilton, Ontario") are English too.
- Occupation nouns are masculine for women in hr/it/de; one sentence about a "family" for a single person says "they were".
- Literary phrasings ("came into the world", "first saw the light of day", "erblickte das Licht der Welt") are kept to about one event in ten (`RARE` in `render.mjs`); real posts mostly say "was born". Colloquial role words (nana, grandad, mum, Opa) are about a quarter of the role words.
- Croatian cases come from a rule plus a table, and are right for the places in `places.mjs` but are not a grammar.
- Stories are 1-8 sentences; real posts are longer and mix topics. Dates are years only (no day/month), ages and "x years old" are not told.
- Typos are placed only in places and given names (noise 3), never in verbs, so a typo never breaks a whole event.
- Three or four generations at most; no half-told relations ("her mother's cousin"), no "my wife's grandfather".
