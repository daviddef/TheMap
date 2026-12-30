# Story reader: baseline on 163 keyed stories (30 Dec 2026)

David's flagship story ("my grandfather Joseph was from Gologorica ... I moved to Brisbane in 2006 and my parents followed in 2015") came out with
almost every place and year on someone other than the teller lost, a wrong tree and a roadmap of two steps. This is the measuring stick for fixing that.

**The corpus** (`site/test/fixtures/story-corpus/`): 160 invented stories written by four independent writers (A: Balkans, Italy, Central Europe;
B: British Isles and Commonwealth; C: Iberia, Latin America, Middle East, Asia, Eastern Europe; D: the hardest shapes, 120-450 words, three or more
generations) plus David's three flagship stories (G). First names only, real places. Each carries a KEY of the people and events its text states
(nothing inferred). 1,390 people and 2,050 key events in all.

**The scorer:** `node test/stress/score-corpus.mjs site/test/fixtures/story-corpus [canon] [v]` (needs the built data, like the rest of `test/stress/`).
It reads each text as the page does and looks for every key person (by name, or by relation when unnamed) in all four lists the reading keeps relatives
in (people, siblings, others, kin) and every key place and year on that person. `canon` reads the KEY written back out as one-fact sentences
(`public/js/story-facts.js`): the ceiling for an AI step that reads the story into facts perfectly.

| | people found | key places and years found | facts on the wrong card | stories read completely right |
|---|---|---|---|---|
| as typed | 1066 / 1390 (77%) | 545 / 2050 (**27%**) | 85 | **2 / 163** |
| the key as one-fact sentences | 1133 / 1390 (82%) | 1324 / 2050 (65%) | 132 | 34 / 163 |
| set D (hardest) as typed | 331 / 468 (71%) | 140 / 636 (22%) | 30 | 0 / 40 |

Every trap is 0 for N as typed (appositive 0/62, "they" meaning the grandparents 0/57, teller moves late 0/55, same name in two generations 0/49,
siblings' children 0/46, "3 children" with fewer names 0/42, "while X has" 0/34, maternal line 0/29, descendants three down 0/21).

What it means: the reader keeps one lead person's life well and loses most of what is said of anyone else. Putting the facts into one-fact sentences first
doubles what is kept (27% to 65%) but is not enough alone; the reader itself loses 35% even then (a spouse's marriage, a non-teller's birthplace and move,
relatives named in one sentence, cousins and nephews). The plan: (1) fix the reader on those shapes, biggest loss first, with this scorer; (2) the AI step
reads the story into facts, `story-facts.js` checks each name, place and year against the typed words, and the reader reads the checked sentences.
**Targets:** key places and years as typed >= 60%, facts on the wrong card not above today's; stories read completely right >= 40%.
