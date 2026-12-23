# The gold stories: hand-written, with the exact truth

The fuzz scoreboard (`../story-fuzz/`) invents families and scores the reader in percentages. It missed a real failure the owner pasted by hand, because (a) its templates never wrote that
construction, (b) an average hides a construction that fails every time, and (c) its names come from the list the reader knows. The gold corpus is the other half of the instrument:

- **stories written by hand, in the way people paste them** (run-on, lower-case, "my nana", "we", "they", migrations, wars, adoptions, step-families, regions, old place names...),
- each with the **exact truth**, written from the words by a careful human reader, **never from what the reader currently does**: who is in the story, how they are related, what happened to
  whom, where and when, which places must have a card, and what must **not** be on the page (a child bound as the father, a departure year read as an arrival),
- a **pass or a fail per story**, and a **pass rate per construction**, not a score.

Invented people only (Osric, Wilhelmina, Bertrand, Hedda, Lidwina...), a mix of given names the catalogue holds and does not hold. Never a family the owner researches, never a real person
(`story-gold.test.js` refuses the owner's surnames anywhere in a story).

    node site/test/story-gold/run.mjs                        # the table: one line per story, then BY CONSTRUCTION, then the count
    node site/test/story-gold/run.mjs --verbose              # every failing assertion of every story, not only the first
    node site/test/story-gold/run.mjs --tag until-departure  # only the stories with this construction
    node site/test/story-gold/run.mjs --only owner-shape-1   # one story
    node site/test/story-gold/run.mjs --json before.json     # keep a run; later: --compare before.json after.json
    node site/test/story-fuzz/read.mjs "text"                # what the reader does with one story (the line, the cards, the doubt)
    node --test site/test/story-gold.test.js                 # the same, as the test (green on main: known failures are listed)

## Files

| file | what it is |
|---|---|
| `corpus/*.mjs` | the stories (JSON-shaped data, one array per file, grouped by theme) |
| `known-fail.json` | `{ "<story id>": "<why it fails today>" }`: the stories the reader fails today |
| `check.mjs` | one story's truth against what the reader holds: the assertions, and the schema in its header comment |
| `view.mjs` | the reader's answer folded into one plain shape (persons with events, cards, the summary line) |
| `synth.mjs` | a view built from the truth alone, so the corpus checks itself |
| `run.mjs` | the runner and the table, `--compare`, `--write-known-fail`, `--prune-known-fail` |
| `../story-gold.test.js` | the test: one test per story, and guards on the corpus itself |

## A story

```js
{ id: "owner-shape-1",
  tags: ["children-list", "until-departure", "group-move", "later-to", "violent-death", "unknown-name"],
  ambiguous: "why two readings are possible (assert only what is certain)",        // optional
  text: "My father Osric was in the war in 1946 and was shot by the partisans. His wife was Wilhelmina and he left behind 2 children, Tomas and Hugo who all remained in Senj, ...",
  people: [["f", "Osric", "father"], ["w", "Wilhelmina", "spouse"], ["t", "Tomas", "child"]],      // [id, name|null, relation, count?]
  events: [["f", "died", null, null, "shot|kill"], ["t", "moved-to", 1951, "Johannesburg"]],       // [who, kind, year|null, place|null, cause?]
  places: [{ n: "Senj", cc: "HR" }, "Brisbane"],              // each must have a card (right country when cc is given) or be named in the "did not recognise" note
  mustNot: [{ person: { name: "Tomas", rel: "father" } }, { event: { kinds: ["moved-to", "born"], place: "Senj" } }, { card: "Lika", cc: "PH" }],
  line: { has: ["Ireland to Brisbane"], not: ["arriving"] },       // the one-line summary
  plan: { has: ["adoption"] } }                                    // the research plan (JSON text)
```

**Event kinds.** `born`, `married`, `died` (year, place, `cause` as a regex tested on the reader's cause words and on the story-wide death clause the page keeps), `lived`, `from` (where
they came from), `moved-to` (**year = the arrival year**, place = the destination), `moved-from` (**year = the DEPARTURE year**, place = the origin), `disappeared`. A place `"A|B"` accepts
either name (`"Rijeka|Fiume"`, `"Wroclaw|Breslau"`). A year or place of `null` asserts nothing about it.

**Relations.** `father mother grandfather grandmother great-grandfather great-grandmother child sibling spouse uncle aunt great-uncle great-aunt step half`. `child` is a child of the person
the story is about. `spouse` is "his wife", "her husband" (a story that says "his wife" does not say she is the speaker's grandmother). `uncle`/`aunt` are matched as "brother or sister of a
parent" (the page cannot tell them from a sibling's line); `step` and `half` are found by name alone. `anyRole: true` on a named person means the words do not settle the role. `count: N`
asks for N unnamed people of a kind.

**What a failing assertion means.** `people`: the named person is not on the page, or is bound to the wrong role ("Tomas should be the child; the page binds Tomas as father").
`events`: the page lacks the event, has it at the wrong year, or holds the year on another kind of event. `places`: no card, or the wrong country. `mustNot`: the page says what it
must not. The first failing assertion is what the table prints; `--verbose` prints all. Always checked, whatever the story says: the page never invents a person who is not in the
story and never keeps a junk word ("Tomas and") as a name.

**Constructions (tags).** `children-list` (names listed after "had N children" / "left behind"), `until-departure` («until/till/up to YEAR when …»: the year is a departure),
`later-to`, `group-move` ("they", "who all", "the family", "we"), `we-move`, `who-all`, `violent-death`, `war`, `disappearance`, `unknown-name` (a name the catalogue does not hold),
`region-place` (Dalmatia, the Banat, Galicia, Lika, Slavonia...), `old-place-name` (Fiume, Danzig, Breslau, Salisbury, Lemberg...), `two-sided`, `four-grandparents`, `great-grand`,
`adoption`, `step-family`, `twice-married`, `speaker-is-child`, `own-birth`, `spouse-only`, `unnamed-relative`, `nickname-relation` (nana, opa, nonna, pop), `return-move`,
`separate-moves`, `shape-owner` (the owner's pasted shape), `shape-earlier` (the earlier pastes), `other-language`, `diacritics`, `lowercase`, `uppercase`, `run-on`, `texas`, ...
Tag every story with every construction it contains; a new construction is just a new tag, and the table picks it up.

## Known failures: the list only shrinks

`known-fail.json` lists the stories the reader fails today, each with the first failing assertion at the time. The test is green on main because of it, and it has two edges:

- a story that is **not** listed and fails, fails the test (a regression, or a wrong truth: decide which);
- a story that **is** listed and now passes fails the test with **"now passes: remove knownFail"**. Run `node test/story-gold/run.mjs --prune-known-fail`, which removes exactly those
  entries and never adds one. So a fix flips its stories, the list shrinks, and nobody can leave a fixed story on the list or a broken one off it.

## Adding a story from a real failure

The owner pastes a story that read wrong on the live page. Do not paste it into the corpus: it has real people in it.

1. Keep its **shape** and **invent every person** (names from the owner's list of safe ones: Osric, Wilhelmina, Bertrand, Hedda, Lidwina, Tomas, Perpetua, Aldous...; mix names the
   catalogue holds with names it does not: `node -e` against `public/given-names.json`, or `story-fuzz/read.mjs`). Keep the places (places are not people).
2. Write the **truth from the words**, as a careful person would: who is related to the speaker how, what each person did, where, when. Where the words truly allow two readings, write
   `ambiguous: "why"` and assert only what is certain. Do **not** look at what the reader does first, and never bend the truth to it.
3. Write the `mustNot` lines for the exact failure the owner saw (the child bound as the father; the departure year read as an arrival; the card in the wrong country).
4. Tag every construction. Put it in the theme file it fits (`corpus/`), run `node test/story-gold/run.mjs --only <id> --verbose`.
5. If it fails (it should: that is why it was pasted) add it to `known-fail.json` with the reason, so main stays green until the reader is fixed. Then fix the reader, run
   `--prune-known-fail`, and the story stays as a regression test.

## Compare two runs

    node site/test/story-gold/run.mjs --json before.json         # before a reader change
    node site/test/story-gold/run.mjs --json after.json          # after
    node site/test/story-gold/run.mjs --compare before.json after.json

prints every construction whose pass rate moved by more than 0.3 point, every story that **stopped passing**, every story that started to pass. For the fuzz scoreboard:
`node site/test/story-fuzz/run.mjs --n 1000 --seed 1 --wide 1000 --json before.json`, change the reader, the same with `after.json`, then
`node site/test/story-fuzz/run.mjs --compare before.json after.json`: categories and constructions that moved by more than 0.3 point, the failure clusters that grew, and **every story that
went from clean to not clean** (the exit code is 1 when anything got worse), so a regression cannot hide inside an average.

## Honest limits: what this still cannot test

- **The translation step.** Croatian, Italian and German stories here are read by the offline reader alone. The page can translate first (Chrome Translator, Claude); what it hands the
  reader after that is not tested. The three non-English gold stories say only that the offline reader works on them.
- **Tidy with AI.** The model-based rewrite is not run (no network, not deterministic). A story the reader fails may read right after Tidy, and Tidy can introduce its own errors.
- **The iPad, the phone, any browser.** The reader runs in node against the built data. Nothing here draws the page: a correct reading can still be drawn wrongly (a card hidden under the
  map, a drawer that does not open). The page's own tests and a person with an iPad cover that.
- **What the page says about a cause.** The page keeps one death clause for the whole story, not one per person: a cause is found if the story-wide clause carries it, so a story with two
  deaths cannot show a cause given to the wrong one.
- **Whether the story is what the person meant.** The truth is what a careful reader says from the words. A person who means something the words do not say is not tested.
- **Coverage.** 90-odd stories are a sample of how people write, not the population. The corpus grows by the owner's pastes; the fuzz generator (`--wide`) widens it mechanically but
  writes only the constructions it has templates for.
- **Names.** The "unknown" names are unknown to the catalogue today; if the catalogue grows to hold one (`story-fuzz-wide.test.js` checks), move it to the known list.
