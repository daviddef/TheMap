# Roadmap: Record Atlas as a recognised source for genealogical research

Written 28 December 2026 from four parallel audits (live UX, feature and code health, data and trust, the field of peers),
each measured, plus my own re-checks of the findings that matter most. Raw notes for each audit are in the session
scratchpad (`ux-audit.md`, `feature-code-audit.md`, `data-trust-audit.md`, `landscape.md`).

**Evidence tags used below.** **[V]** I re-checked it myself against the source or the live site. **[A]** reported by an
audit agent with a measurement, not re-checked by me. **[S]** suspected, from reading code, not run.

---

## 0. Where we are (updated 29 December 2026)

**In one line.** Phase 0 is done apart from `ve-perija` (it needs a source a person has read); open-a-GEDCOM-from-a-link is decided: keep it. Phase 1 is finished: nine items done, and the tenth (1.9) only needs your eyes on a phone. Phase 2 has started where it overlaps with the GEDCOM plan and the story reader; Phases 3 and 4 have not started.

**What is live, what is only on main.** Everything up to PR 620 is live: the deploy of 29 Dec 02:28 UTC passed the surname page-weight check (59,521 bytes against 60,000; place pages 67,864 against 79,000), so PRs 618, 619 and 620 are all in. The Phase 1 finish (the header's four menus, the year card with cost and who to write to, `/my-research/` held until built, the editorial policy card, the licence credits) is on main and goes live with the next deploy. The surname budget has 479 bytes of room: nothing may be added to every surname page.

**Counts.** Phase 0: 12 items, 11 done and 1 mostly (0.11: `ve-perija` still needs a source; 0.6 is done (you decided to keep open-from-a-link; a test pins it)). Phase 1: 10 items, 9 done (1.1 to 1.8, 1.10) and 1.9 mostly (the text floor and 40px targets are in; the audit's contrast failure did not reproduce). Phase 2: 10 items, none done, 4 started (2.2, 2.3, 2.7, 2.8). Phases 3 and 4: 2 started (3.2, 3.9).

**Decisions made** (section 7): the maintainer's name is on the site, with the request box and the public corrections log as the only contact routes and a 14-day aim; the licence is CC BY 4.0 for the Atlas's own work; owner pages are out of the public build; `/my-research/` starts empty; machine-read versus person-read is stated per source. **Still open, yours:** the code's licence, FamilySearch title strings, ads, and whether to stamp a licence key into the 18 JSON files that lack one.

**Next, in order.** 1. Merge this PR (Phase 1 finish and this tidy roadmap). 2. The link check's findings (12 dead links, 6 collections FamilySearch has withdrawn) and 0.11's `ve-perija`: both need a source read by a person, not a guess. 3. Phase 2 starts with 2.1 (a floor for the reader's accuracy), because it keeps every later fix fixed.

---

## 1. The position in one page

**What the Atlas already is.** The only place that joins four things for a village in a given year: *what it was called*,
*whose archive held its registers*, *where those registers are now*, and *whether you can see them tonight and at what cost*.
Peers cover slices. GOV and JewishGen date the jurisdiction. Matricula and Antenati hold images but make you already know the
parish. FamilySearch's Research Wiki is prose and its editing was frozen in 2024. Cyndi's List is a directory that says nothing
about what is behind a link. Nobody turns a typed family story into a sourced "do this now" plan in the browser with no account.
That is a real, unclaimed position. The field's own research says the commonest unsolved problem is *not knowing which archive
holds what*, then place and border changes, then "is it online?". Those are the three things the Atlas does.

**Why it is not yet recognised.** Not because the idea is wrong. Four reasons, all fixable:

1. **It does not show its working.** No "cite this page", no licence, no named maintainer, no editorial or corrections policy,
   a dead change feed, and claims about who checked a row that the data contradicts. A librarian cannot put it in a handout
   without being able to say who stands behind it.
2. **Some of what it says is not true to its own rule.** "No registers survive" is printed for eras nobody researched; the site
   says "a person last checked" about rows that AI agents checked; the link checker has never raised an alert. The Atlas's
   whole promise is that *a grey dot means nobody has looked, not that nothing is there*. The main feature breaks that promise.
3. **The first screen does not say what it is.** A stranger lands on a satellite map with eight icon buttons, and in some
   places is shown the owner's own research as if it were theirs.
4. **Its best feature, the research plan, is accurate only about two times in three.** A reader who is handed a wrong plan once
   will not come back. Recognition is earned by the plan being right.

**The strategy.** Recognition for a reference tool comes from *being trustworthy and citable first, then being linked*. So the
order is: **stop the harm, say what it is, make the plan masterful, become citable, then ask to be recommended.** Asking for
links before the trust fixes would waste the one chance at a first impression with societies and libraries.

---

## 2. What the audits found (headline numbers)

| Area | Finding | Tag |
|---|---|---|
| Scale | 3,030 providers in 237 countries; 58,928 place pages; 994 regions with 5,945 era rows; 3.51M FamilySearch volumes; 77.7% of places carry a volume | A |
| Honest headline | 85.1% of the ground has never been surveyed; unsurveyed provider share fell from 51.3% to 3.8% | A |
| Thin where researchers look | Hungary 37 place pages; Ireland 224 of 2,162 places with volumes; Norway 824 places, no volumes; Slovenia 40 of 257; Mexico 17 providers; Slovakia 13; Czechia 21; 4 countries and 106 more with three or fewer providers | A |
| "No registers survive" | Printed for every era with no filing body: 1,891 of 5,945 (31.8%); only 496 have a note that supports it; ~1,395 are simply unresearched | **V** |
| Who checked | 1,327 rows say an AI agent, 600 more say Claude; 4 say "read by a person". The providers page says "a person last checked" on every row | **V** (wording) / A (counts) |
| Evidence missing | 869 of 2,914 classified providers have no quotation and no `verified` mark | A |
| Link checker | Crashes around provider 14 of 3,030 in all six logs read; `failed=$?` captures `tee`, so it can never open an issue; last real sweep 23 Sep | **V** (tee bug) / A (crash) |
| Link health sample | 40 URLs: 33 OK, 1 dead, 3 blocked, 2 server errors, 1 timeout | A |
| Change feed | `feed.xml` has one entry, last updated 16 Sep, and place pages say "Follow what changes" | **V** |
| Citability | No cite-this-page, no `CITATION.cff`, no licence file, no dataset version or DOI, sitemap `lastmod` is the build date | A |
| Licences | Wikipedia (CC BY-SA) not credited on `/data/` or the footer though used; Commons, Antenati credits missing from footer | A |
| Reader accuracy | Fuzz run: 15% of stories fully clean, person recall 64.9% (en 86, hr 65, it 55, de 55), 46 of 148 gold stories known-fail, no CI floor | A |
| Birth dropped | "born 12 March 1880 in Zadar and died in 1949" gives a person with only `died1949` | **V** |
| Privacy claim | Tree Canvas outer page allows `https:` for open-from-link; the canvas document that holds the file allows only itself (re-checked, so milder than first reported) | **V** |
| Public page leaks | `/errands/` is public and says "Sending one is David's decision"; `/worklist/` 38,997 words; `/my-research/` seeds a stranger with the owner's 100 families | **V** (errands) / A |
| Front door | Home `h1` is screen-reader-only; the promise lives only in `<title>`; eight icon-only header buttons | **V** (h1) / A |
| Place page | Senj is 8,578 px tall (14,948 on phone), the volume list at y=3,946, "Senj (Senj)" in the title, the Croatia sources section twice | A |
| Text and targets | Share of phone text under 12px: country sources 84.5%, flags 62.7%; 5,000+ undersized tap targets across name, surname, places and providers lists | A |
| iPad | Top bar hidden below 1180px so iPad gets the phone menu; paragraphs 907-1,053px wide | A |
| Solid | 0 console errors anywhere, no horizontal overflow, focus visible on every page, reduced motion honoured, no unnamed buttons | A |
| CI | PR checks run one test; the full suite and data gate run after merge, so one failure blocks every deploy | A |
| Shape of the code | `story-engine.js` 7,042 lines; `RecordMap.astro` 13,454 lines; four separate plan renderers; 126 of 267 test files assert on source text | A |

---

## 3. The rules this roadmap follows

1. **Evidence before polish.** A page that is beautiful and wrong costs more than one that is plain and right.
2. **Three states, always.** *None exist* / *Nobody has looked* / *Known and read by <who>, on <date>, from <page>*.
   Every surface that shows a claim must be able to say which.
3. **One front door per job.** Find a record; plan research; read a register; understand a name; keep a story. One place each.
   Everything else is a link inside those.
4. **Answer first, then the argument.** Every page leads with the thing the reader came for.
5. **Nothing a stranger sees is about the owner.** Owner tools live behind their own door.
6. **Cheap to check, hard to forget.** Every trust claim gets an automated test, so it cannot quietly rot again.
7. **Fewer deploys.** Batch merges; each merge is a deploy.
8. **Declare the machine.** Say where an AI wrote, read or checked something. Declaring it is a strength; hiding it is the risk.

---

## 4. The roadmap

Sizes: **S** under a day, **M** one to three days, **L** a week or more. Items in a phase are ordered by value, not dependency;
dependencies are named. Item numbers are stable; use them in PRs and the worklist.

### Phase 0 - Stop the harm (this week; mostly S)

These make existing statements true. None needs a design decision except 0.4 and 0.6.

| # | Do | Why | Size | Status (29 Dec 2026) |
|---|---|---|---|---|
| 0.1 | **Three states on era rows.** Replace "no registers survive" on the place and region pages with *none exist* (needs a supporting note) / *not yet researched* / the filing body. Backfill the 1,395 unresearched eras as "not yet researched" automatically, and add a gate that an empty `filedUnder` must carry a note or the "not researched" flag. | The Atlas's central rule is broken by its central feature **[V]** | S | **Done, live.** #607: 474 eras read "no registers exist", 1,417 read "not yet mapped"; the data gate refuses an unsupported "no registers". |
| 0.2 | **Correct "a person last checked".** Say who surveyed (AI agent or person), show the quotation and source page on provider pages and cards (the data already holds them), and rewrite the sentence on `/providers/` and `/how-its-kept/` to match. | The page contradicts its own data **[V]** | S | **Done, live.** #607: archive pages say who read the source, the page and the sentence; the three "a person last checked" lines corrected. |
| 0.3 | **Repair the link checker.** Fix the decode crash, `set -o pipefail`, make the issue step fire, publish `linkcheck.json`, and restore the FamilySearch collections-gone check. Add a test that the workflow can fail. | Never alerted since September **[V/A]** | S | **Done, live.** #607 fixed the decode crash, the exit code and the issue step. The first weekly run after it (28 Dec) read all 3,030 sources and found 12 dead, 19 server-error, 13 odd and 6 gone FamilySearch collections, but then could not open its issue (the body was 203 KB; GitHub allows 65 KB). Fixed on #620: the issue lists only what needs a person. |
| 0.4 | **Make owner pages not public.** Take `/errands/`, `/worklist/`, `/my-work/`, `/changelog/` out of the public build (or behind a token the owner uses). Decision: do you want a public progress page at all? If yes, one clean "Progress" page replaces five. | A stranger can read the owner's unsent letters **[V]** | S | **Done, live.** #613: `/errands/`, `/worklist/`, `/changelog/` are out of the public build; a public `/progress/` shows counts only. (`/my-work/` is now a section of `/start/`, #619.) |
| 0.5 | **Stop seeding strangers with the owner's research.** `/my-research/` should start empty for a visitor; the published `research-sessions.json` merge becomes an opt-in the owner switches on. The home card, Senj tick and Tree Canvas "Research name" list stop showing owner marks. | First impression is someone else's research **[A]** | M | **Done, live.** #613: `/my-research/` starts empty; the owner's published research is an opt-in. |
| 0.6 | **Tree Canvas CSP: pin it.** *Re-graded after checking.* The bare `https:` is on the outer page only, for "Open a file from a link"; the document that parses and draws the GEDCOM (`roots/canvas.html`) allows `connect-src 'self'` and nothing else, so the audit overstated this. A test now pins that structure. Open question for you: keep open-from-link (needs `https:` on the shell) or drop it for a strictly offline page. | The promise holds where the file lives **[V]** | S | **Done: decided.** Keep open-a-GEDCOM-from-a-link (decided 29 Dec 2026). The outer page keeps `https:` for it; the document that parses and draws the file allows only itself, and a test pins both. |
| 0.7 | **Reader: the birth must survive a full date.** Fix the five date formats that drop the birth, the "A who died in 1990, was born in Cork" misreading, and the "Ana's father Josip" lost person. Add each as a gold story. | Wrong people in a plan **[V]** for the first, **[A]** for the rest | M | **Done.** #611: a full birth date keeps the birth; the death-and-birth aside; \"Ana's father Josip\". #620: a death year no longer becomes the year of the birthplace's stop (\"born in Cork and died in 1990\"). |
| 0.8 | **Request box.** `personal()` rejects any year range ("1784-1912", "12.03.1880") as a phone number. Narrow it to real phone shapes. | The one route for a records request fails on dates **[A]** | S | **Done, live.** #611 and the feedback Worker deployed: year ranges and dates are no longer taken for phone numbers. |
| 0.9 | **GEDCOM text encoding.** Decode ANSEL files properly so č, š, ž survive older software. | Silent corruption of Slavic names **[A]** | S | **Done, live.** #611: ANSEL GEDCOMs decode, č š ž survive. |
| 0.10 | **Fix `feed.xml`.** Real entries from what's-new, correct links, correct dates; or remove the "Follow what changes" link until it works. Fix sitemap `lastmod` to real change dates. | A dead feed signals an abandoned site **[V]** | S | **Done, live.** #607 built the feed from What's new; #613 removed the false build-date `lastmod`. |
| 0.11 | **Data fixes found in spot checks.** Rarotonga latitude sign; Newberry dead link; Suriname stale notice; the two questionable era claims (`ve-perija`, Zbruch). | Single errors, each easy to find by a reader | S | **Mostly done, live.** Rarotonga, Newberry, the Zbruch polity fixed (#611, #613); Suriname checked and left (still true). Open: `ve-perija` needs a source I have not read. |
| 0.12 | **Tell the truth in the footer.** "No cookies" is true only of the visit counter; name Google Fonts, the allowance call on `/read/`, Esri tiles and the ad stack where they apply. Re-read the privacy page against the live network list. | Trust page must match reality **[A]** | S | **Done.** #607: the counter cookie wording, Leaflet served here, the `/read/` allowance call disclosed. #620: re-read against the network list of 14 live pages; the privacy page now names Google Fonts' two hosts, the counter's script host, `ai.` and `api.recordatlas.org`, and a test fails if a host the pages contact is not named. |

### Phase 1 - Say what it is (weeks 1-4)

| # | Do | Why | Size | Status (29 Dec 2026) |
|---|---|---|---|---|
| 1.1 | **A front door that answers "what is this?".** One visible sentence ("Where your family's records are kept, and how to see them"), one search box, three labelled intents (*Find a record*, *Plan my research*, *Read an old register*), the same on phone and desktop. The `h1` becomes visible. The header drops to four menus plus labelled buttons. | A stranger sees a satellite map **[V h1 / A]** | M | **Done, on main.** The card leads with three intents (Find a record, Plan my research, Read an old register) and the other ways in sit under "More ways in"; the phone row is the same three plus More; the visible sentence is in. The header is four menus (The map, Names, Tools, About) plus the Record Reader and Tree Canvas icons: Places and Flags are the second tier of The map. |
| 1.2 | **Retire the clutter.** Redirect `/classic/`, `/v2/`, `/looking-for/`, `/survey/`, `/jurisdictions/`, `/about/`; fold `/surname-families/` and `/place-names/` into `/your-name/`; fold `/surnames/` into `/data/`; merge `/my-work/` into `/start/`. | Eleven pages are reachable from nowhere and several do one job **[A]** | M | **Done, live.** `/classic/`, `/my-work/`, `/surname-families/`, `/place-names/` and `/surnames/` are redirects (#619); their content is in `/start/`, `/your-name/` and `/data/`. `/v2/`, `/looking-for/`, `/survey/`, `/jurisdictions/` and `/about/` already were. |
| 1.3 | **Place page: answer card first.** One card: the records for the year you chose, whether online, what it costs, who to write to. Everything else under "More about this ground", collapsed. Dedupe the volume counts and the doubled sources section; fix "Senj (Senj)". | The answer is at y=3,946 **[A]** | L | **Done, on main.** The year box answers in four lines: whose archive held it that year, what the volumes cost (free, with an account, a catalogue card), who to write to (email and telephone from the contacts file, else the archive's own page), and the volumes themselves, cheapest first. Registers first, "Senj (Senj)" fixed, one country-sources heading, the seven steps fold. |
| 1.4 | **iPad is not a phone.** Show the top bar from 768px; cap reading width at ~70 characters everywhere; stop the Tree Canvas toolbar overlapping its wordmark. | The owner tests on an iPad; the audit found the phone layout there **[A]** | M | **Done as far as it should go.** The tablet header is live (#612). The 70-character cap is deliberately not applied to whole pages: it would narrow the pages you want wide (Orbit, the map, tables); running text in cards already stops at 82 characters. The Tree Canvas toolbar overlap did not reproduce at 768 or 1024px. |
| 1.5 | **Trust pages.** *How we check* (the real process, AI and human), *Editorial policy*, *Corrections policy with a response time*, *Who is behind this* (a named maintainer and, when you have them, advisers), *Licence*. Linked from the footer of every page. | The single biggest gap against Cyndi's List, WikiTree and the FamilySearch Wiki **[A]** | M | **Done, on main.** #617: a named maintainer, a 14-day reply, the licence, in `/how-its-kept/`; #607: who read each source; the editorial policy is a card on the same page (`/how-its-kept/#editorial`: what is listed, how a claim is marked, how AI is used, what is never worked around, living people, money). One page, not five, so a reader finds it in one place. |
| 1.6 | **Cite this page.** On every place, archive, region and country page: an Evidence Explained-style string, a permalink, a retrieved date and the dataset snapshot. One shared component. | A genealogist cannot cite what has no citation **[A]** | M | **Done, live** for place, archive, region, country, given-name and flag pages. Surname pages carry only the correction link, because they sit at their page-weight budget. |
| 1.7 | **A correction link on every page type** (region, surname, country, provider as well as place), feeding one public corrections log. | Only place and given-name pages have one **[A]** | M | **Done, live.** Every page type has a correction link into one public issues log. |
| 1.8 | **Declare a licence.** `LICENSE`, a licence field in the JSON files, `CITATION.cff`, licence/version/`dateModified` in the Dataset JSON-LD; credit Wikipedia, Commons and Antenati where they are used. Decision: pick the licence (CC BY 4.0 for the compilation is the cleanest fit for "take it and cite it"). | `/data/`, `feed.xml` and `context.json` currently say three different things **[A]** | S | **Done apart from two decisions.** CC BY 4.0, `CITATION.cff`, `LICENSE`, the Dataset licence/version/date and the `/data/` entry are in; the licence card now credits Wikidata, Wikipedia, Commons and Antenati. Not done, on purpose: a licence key inside each of the 18 published JSON files that lack one (about thirty scripts write them, and some readers walk their top-level keys, so a stamp would need a build step of its own: say if you want it); a licence for the code (your decision). |
| 1.9 | **Small text and tap targets.** Floor of 12px for content text and 40px for targets on lists; fix the two real contrast failures (`N marks` chips, `/history/` axis labels). | 84.5% of country-sources text is under 12px **[A]** | M | **Done, live; wants your eyes on a phone.** The content text under 12px is raised (#618), and on a touch screen list links and buttons are 40px tall (short ones on a place page 99 to 17, `/providers/` 975 to 2, `/data/` 1,113 to 11, `/your-name/` 646 to 156, the rest headings inside cards). The `N marks` chip measures 4.5 to 5.0 against its panel in both themes, so it passes; the audit's failure did not reproduce. |
| 1.10 | **Layout shift.** Reserve space on `/name/`, `/my-research/`, `/providers/`, `/contacts/` (CLS 0.52, 0.42, 0.21, 0.19). | Pages jump as they load **[A]** | M | **Done, on main.** `/my-research/` is held undrawn (content-visibility) until its scripts stop building it (half a second after the last change, three seconds at most, and shown at once with no script): layout shift 0.31 phone and 0.41 desktop became 0.000 and 0.013. `/providers/` 0.003, `/contacts/` 0.00 to 0.05, `/start/`, `/your-name/` and surname pages under 0.01. |

### Phase 2 - Make the plan masterful (months 1-3)

This is the differentiator. A plan that is right, short and tied to the actual register is what a researcher will remember.

| # | Do | Why | Size | Status (29 Dec 2026) |
|---|---|---|---|---|
| 2.1 | **A CI accuracy floor for the reader.** Commit a baseline from `story-fuzz` (person recall, place-in-right-box, unknown places reported) and fail a PR that lowers it. Add all gold stories to PR checks. | 15% fully clean and no floor means regressions are invisible **[A]** | M | **Done, on this branch.** `test/accuracy-floor.json` pins a fixed fuzz run (seed 1, 400 stories) rounded down: every rate, the person recall of each language, the share of fully clean stories, and no crashes; `test/story-accuracy-floor.test.js` fails if any falls more than 0.3 of a point, and if the gold known-fail list grows past 46. `node test/story-fuzz/floor.mjs --raise` lifts it after an improvement. It runs in the deploy's first job, not on pull requests, because it needs the built data. |
| 2.2 | **Fix the weak language classes.** Person recall is 86% in English and 55% in German and Italian. Make the stop-word and relation tables per language (the "Seine Frau reads as Paris" and "llegó a Buenos Aires desde Udine" directions), starting with German, Italian, Spanish, Croatian. | The Atlas's audience is multilingual by nature **[A]** | L | **Started.** Croatian rounds 7, 9, 10 (#577-#582, #604). German, 29 Dec 2026: the gloss reads «Er starb in Posen», «ist 1945 von Köln nach Australien ausgewandert», «kam in Lemberg zur Welt», «hat in Graz geheiratet», «Name, mein Großvater,», stepfather, great-grandfather, «von Beruf» and the German country names; the check reads the English reading too, so a German story no longer earns a false «not sure». German person recall in the fixed fuzz run 55 → 65%, place attribution 61 → 68%. Italian, same day: a sentence with no subject («È morto a Napoli», «Ha lasciato Napoli per l'Australia») takes the person before it, and «è venuto al mondo», «si è spento», «ha fatto il viaggio per», «è entrata in», «Il padre di mia madre», «Name, mio nonno,» and a children list are read; Italian person recall at noise 0 68 → 85%, place attribution 68 → 89%. **Spanish, 29 Dec: a gloss now exists** («Mi abuelo ... nació en Udine», «Emigró de Udine a Buenos Aires en 1925», «Llegó a Buenos Aires desde Udine», «Se casó con», «Tuvieron tres hijos, Luis, Rosa y Carlos», «Carlos, mi padre,», «el padre de mi madre», the country names, and «Murió en Rosario» with no subject takes the person before it and the right He or She); three Spanish stories read exactly as their English twins (`test/story-spanish.test.js`). It is tested on hand-written stories only: the fuzz does not write Spanish, so there is no recall figure, and Spanish names for foreign cities (Marsella, Génova) are not matched to the Atlas's own names yet. The stories the fuzz cannot write (real ones) are the test. **29 Dec, round 16 (David's live story):** the teller's own moves ("we moved, when i was 2, to Johannesburg"; "in 2006 i moved to Brisbane") are read and drawn on the line "you"; a clause after "and i ..." no longer goes to the parent named before it (the mother was "born 1979"); a grandmother named beside the grandfather is on the tree; "myfe" and similar slips are read as "my wife"; the father's brother and sister are no longer "their child"; the parents' marriage is dated from the year they met to a year after the birth, not a generation before it; and an age-derived year is not doubted. |
| 2.3 | **Place resolution.** Close the known "not yet fixed" list (Bavaria, Montevideo, Butte, Lugo, Perth, "Chile unrecognised", the 1905/1910 year slip, lower-cased "senj"); never open a plan at a catalogue dated before the event. | Wrong plans are worse than none **[A]** | L | **Mostly done.** Hull, Buzeta, Rovinju, Zadra, the Lussino year and declined Croatian places fixed earlier; checked 29 Dec 2026: Bavaria, Montevideo, Butte, Lugo, Perth, "Chile" alone, a lower-cased «senj» and two moves with two years all resolve to the right place and year, and `test/story-round15-places.test.js` pins them. **Plan side, 29 Dec:** probing 300 generated stories found a plan's first stop dated before the event (the Partisan register of 1941-45 for an arrival in 1977; an Ottoman-period list "to 1917" for a death in 1973; 17 offered sources in all). A source whose own name states its years is now not offered for a later event (`endsBefore` in `story-todo.js`, both the first stop and the "more places" list); first-stop violations went from 8 to 0 and all from 17 to 6 (the six left are the probe misreading "R 1001" as a year). A source that states no years is left in: that is not a claim it covers them. `test/story-date-guard.test.js` fails without the fix. **Still open:** a source with no stated years that is out of period by its nature (German colonial files for Cameroon offered for a 1950 birth) needs a period on the provider row, not a guess. |
| 2.4 | **One plan, one shape.** Four renderers (story, roots checklist, Tree Canvas, my-research brief) become one "roadmap" structure: *the question*, *the register*, *where it is*, *can you see it*, *what to try next*, *if it fails*. One module, many skins. | Four renderers drift and none is the best **[A]** | L | **Shape defined and tested, renderers not yet switched (29 Dec).** `site/public/js/roadmap-shape.js` is the one shape (question, register, where, can you see it, what to try next, if it fails) with an adapter for a story-roadmap step and one for a GEDCOM-plan piece; `test/roadmap-shape.test.js` fails if either stops filling all six parts, and an empty part is said as empty (never padded: no source, access class or spelling is made up). The story reader, the Tree Canvas plan, the Roots checklist and the research brief still draw their own cards; moving each onto one drawing function is the rest of this row, and "if it fails" is thin today (the story's other places, the plan's other spellings) because no renderer had it. |
| 2.5 | **"Write to this archive."** On every archive page and from every plan step that ends in paper: a letter generator in the archive's language with the right address, what to ask for, what to offer, and what the answer usually is. Replaces the `/contacts/` coverage report as the user-facing route. | "Who do I write to?" has no path today **[A]** | L | **First version, on this branch.** Every archive page (national, regional, church, volunteer, library) has a "Write to this archive" section: the address, post, telephone and contact form the Atlas holds, and a letter built in the browser in the archive's language (11 languages; English for any other country) from surname, given name, place, years and what is wanted. Copy it, or open it in your own email. Nothing is sent, stored or put in the address; an empty field stays a bracketed prompt. **Not done:** from a plan step (the story plan has its own one-paragraph draft), "what the answer usually is" (the Atlas has no evidence for that, so it says nothing), and a native speaker reading each language. |
| 2.6 | **Flagship answer pages.** "Who held the registers of *X* in *year Y*, what is online, what it costs." A one-line answer, the source, the date, and the next step, generated from existing data for the top few thousand places. These match the exact questions researchers type. | The query shape that earns links and AI citations (inference) **[A]** | L | **Done as one short answer on every place page (29 Dec, `src/lib/place-answer.js`, `PlaceAnswer.astro`):** who holds the records now (where an official text names the office), the eras the listed books reach with the archives that filed them, how many volumes can be viewed online and what needs an account, and where to start. Built only from the page's own data; a line with nothing behind it is left out. Not done: a separate page per place and year ("who held the registers of X in 1870"); the answer names the eras the books cover and links to the table. |
| 2.7 | **Tree Canvas in the family.** Same header, footer, fonts and palette; `canonical` and Open Graph; one `h1` and one `main`; open in the same tab; label the plan badge. It is the second front door, not a separate product. | Currently a separate product with its own look **[A]** | M | **Partly, live.** A Plan card and per-card colours on the Tree Canvas front page (#597); the `+` on the home page sends a GEDCOM straight to it (#610). **Done 29 Dec, except fonts and palette (kept, on purpose):** the front page is now indexable with a canonical address and the Open Graph set, has the site's links across the top (Record Atlas, The map, Names, Record Reader, My research, About) and the site's footer links, all plain links in the same tab; it has one title and one visible `main` (the other views stay hidden until opened). It is still not on the shared layout: its security policy allows nothing from any other site and it self-hosts its own friendly fonts and colours, which David likes, so the shared layout's counter, ad slot and Google Fonts stay out (`test/tree-canvas-family.test.js` pins the policy). **Not done:** the "plan badge" label (the Plan tab is an icon with no count, so there is no badge to label; say which one was meant), and a card of its own for sharing (it uses the default Open Graph picture). |
| 2.8 | **GEDCOM plan that explains itself.** After load, the first screen says what it found (people, places, gaps) and what to do first, not an empty canvas under "Who are you looking for?". Show the 8-second parse. | The plan is hidden behind an unlabelled "15" **[A]** | M | **Mostly, live.** #596, #598, #599, #609: the Plan tab reads people, places, gaps, living people, spellings, flags then and today, churches, graveyards, neighbours, tree sites; "and N more" opens its list. **First screen, on this branch:** after a GEDCOM is read a "What I found in your file" card sits over the empty canvas: people, years and places read, how long it took, the piece of work to start with, how many have no register listed, how many place texts need settling, and buttons for the plan and the Fix list. Its plan is made with only the lists already on the page, so opening a file asks the Atlas for nothing. Not shown for a tree.json, or when a file opens straight onto a page. |
| 2.9 | **Evidence-first data.** Require a quotation or `verified` mark for any access class (backfill the 869); show "checked N months ago" per row; raise the stale gate floors (`providers` 190, `regions` 32); add the checks the gate lacks (live URLs, provider position against country). | A reference must be able to show its evidence **[A]** | M | **Half done, on this branch.** `test/providers-evidence.test.js` is a ratchet: of 2,914 classified sources, 869 carry neither a `surveyQuote` nor a `verified` note, and that number may only fall; a new source with a class and no evidence fails. Every row already shows its checked date and who read it (#607). **"Checked N months ago", 29 Dec:** every row of the sources page now says how long ago it was read ("3 weeks ago") with the date in the tooltip (`test/providers-ago.test.js`). **Not done:** the backfill of the 869 (needs a person reading each page; nothing is guessed); raising the stale gate floors (`providers` 190 against 3,030 held): `scripts/raise-floors.py`, which the floors file names, is not in the repo, and a floor raised by hand from a local build can block every deploy if CI counts less (the local world file is known to lag), so the raise should be made from a CI-measured count; and live-URL and position checks. |
| 2.10 | **Search that disambiguates.** "Senj 1880" must offer *Senj, Croatia* first with country shown, never frame the map on Norway; the same for any ambiguous name. Lead with the register, then the access. | Three taps and nine characters for a single answer **[A]** | M | **Done, on this branch.** The home search lists Senj, Croatia first with its country and volume count (it already did for a name alone); a year after the name ("Senj 1880", "Hamilton 1900", "Senj 1700-1800") no longer empties the list, and choosing a place keeps the years in the box and the address, so the answer for that year follows. The map frames the chosen place, not Norway. |

### Phase 3 - Become citable and linkable (months 2-6)

| # | Do | Why | Size | Status (29 Dec 2026) |
|---|---|---|---|---|
| 3.1 | **A DOI per data release.** Zenodo via GitHub releases; the DOI and version printed on `/data/` and in `CITATION.cff`. Tag a release monthly. | The way World Historical Gazetteer and Pleiades became citable **[A]** | S | Not started. |
| 3.2 | **Dataset structured data.** Dataset JSON-LD with identifier, licence, temporal and spatial coverage on `/data/`; Place and Organization where they fit. Skip FAQPage (rich results restricted) and treat `llms.txt` as an hour's work with unproven value. | Google Dataset Search guidance **[A]** | S | **Partly, on main, not live yet.** #618: licence, version and date in the home page's Dataset JSON-LD. `/data/` itself not yet. |
| 3.3 | **Open the API properly.** An OpenAPI spec for "holder by place and year" and name variants; finish the MCP write-proposal path. Many genealogy MCP servers exist; none does jurisdiction-by-year. | Makes the Atlas the thing other tools call **[A]** | M | Not started. (A usage counter on `/data/`, #594, shows who calls the files: 1% of the first days' calls were the API.) |
| 3.4 | **Wikidata crosswalk.** Publish place to Wikidata QID, GOV ID and GeoNames ID as open data (14 of 25 sampled providers already have a QID). Propose a property later, only once others use it. | Linked-data authority without conflict of interest **[A]** | M | Not started. |
| 3.5 | **Public coverage and gaps page.** The honest map: researched / not yet researched / none exist, by country, with the "what we need" list (the 4 empty countries, Hungary, Ireland volumes, Norway, Slovenia, Mexico, Argentina, Slovakia, Czechia). A page that invites help. | Galicia Genealogy's coverage map is the model **[A]** | M | Not started. `/coverage/` ("Gaps") exists but is not yet in the three-state form. |
| 3.6 | **Target-country depth.** One country at a time to a standard: every region with era basis, every major archive surveyed by a person, holdings for the top thirty places. Order by researcher demand: Ireland, Hungary, Poland, Italy, Norway, Slovenia, Slovakia, Czechia, Mexico, Argentina. | Thin exactly where researchers look **[A]** | L (per country) | Not started. |
| 3.7 | **Region pages show their working.** Era basis, evidence class, research date, margins and a permanent era id as a citation. Mark documented placeholders (the Istria 1200 start) as placeholders. | The core feature prints approximations as fact **[A]** | M | Not started. |
| 3.8 | **Outreach to resource lists.** Libraries and archives keep "genealogy resources" pages (national archives, state and national libraries, university libraries, county libraries). Send each a one-page note with the cite string and the corrections policy. Start only after Phase 1 is live. | Low effort, medium value; needs the trust pages first **[A]** | S (per batch) | Not started. Waits for the Phase 1 pages to be live. |
| 3.9 | **Show a human behind it.** Name the maintainer; recruit three to five advisers (one per major region) from societies, with their permission, listed with what they review. Publish the review date next to the era rows they checked. | The signal Cyndi's List and WikiTree rely on **[A]** | M | **Started.** Your name and a one-line description are on `/how-its-kept/` (#617); advisers not yet. |

### Phase 4 - Be recommended (months 6-12)

| # | Do | Why | Size | Status (29 Dec 2026) |
|---|---|---|---|---|
| 4.1 | **Human verification programme.** Per country, a person reads the top archive pages and region eras and marks them verified with a name and a date. Show the share verified per country on the coverage page. | Turns "AI-assisted" into "reviewed" **[A]** | L | Not started. |
| 4.2 | **Talks.** Propose "where the records are when the border moved" to societies and conferences. Most 2027 calls closed (RootsTech 2027 closed 29 Jun 2026; Legacy's 2026 call closed 1 Sep 2025). Aim at NGS and APG calls (open in August) and the 2028 calls in spring to autumn 2027; webinars and society newsletters meanwhile. | The BYU borders webinar (Jan 2026) shows the topic is programmed **[A]** | M | Not started. |
| 4.3 | **An annual "State of the records" report.** Coverage, what changed, what closed, what we got wrong. A reason for others to cite and link. | Cyndi's List-style stewardship over time **[A]** | M | Not started. |
| 4.4 | **Community corrections.** Public log, response times kept, contributors named (with consent). Close the loop on the request box. | A living source, not a snapshot **[A]** | M | Not started. |
| 4.5 | **Independent coverage, then Wikipedia.** Seek write-ups from society newsletters and a genealogy blog or two; only then consider a Wikipedia external link or Wikidata property, within the conflict-of-interest rules. | Wikipedia needs independent, non-trivial coverage **[A]** | slow | Not started. |
| 4.6 | **Succession.** Open data plus DOI releases means the work outlives its maintainer; say so on the trust page. | Sustainability risk for a one-person project **[A]** | S | Not started. |

---

## 5. What to stop doing

- **Stop adding surfaces.** There are already five story surfaces, four plan renderers and several search boxes. New work goes into the front doors, not beside them.
- **Stop adding tests that grep source text** as the only protection for behaviour (126 of 267 test files). Replace with behaviour tests as each area is touched.
- **Stop shipping AI-checked data under a human-checked label.** Say what was done; do not hide it.
- **Pause the Record Reader** past what exists (48 of ~150 terms in two months) until the plan and trust work is done; it is the weakest return for the effort so far.
- **Pause blocked harvests** (Antenati, Poland, Argentina). Do what can be done by hand and by person-read survey rather than fight a gate.
- **Retire** `/roots/`, `deploy.yml` (manual fallback), and the 79 "leftovers" batch notes once archived.

---

## 6. How we will know it is working

| By | Measure | Target |
|---|---|---|
| End Phase 0 | Era rows that print "none exist" without a supporting note | 0 |
| End Phase 0 | Weekly link-check run opens an issue when links fail (tested) | yes |
| End Phase 0 | Tree Canvas network requests while a GEDCOM is loaded | only same-origin |
| End Phase 1 | Home page first-screen test with five strangers: "what is this for?" answered correctly | 5 of 5 |
| End Phase 1 | Place page: the register and its access visible without scrolling on phone | yes |
| End Phase 1 | Pages with a cite string, a correction link, a "checked" date | every place, archive, region, country |
| End Phase 2 | Reader fuzz: fully clean stories; person recall (de, it) | 15% to 40%; 55% to 80% |
| End Phase 2 | Plans that open at a catalogue dated before the event | 0 |
| End Phase 3 | Data releases with a DOI; Dataset JSON-LD valid | monthly; yes |
| End Phase 3 | Share of eras read by a named person | 25% in target countries |
| End Phase 4 | Independent mentions: society newsletters, library resource lists | 10 |
| End Phase 4 | Return visitors who built a plan and came back within 30 days | tracked with GoatCounter events |

---

## 7. Decisions only you can make

1. **Named maintainer and a contact address.** The trust pages and the correction route need both. (`contact.email` is already the blocker on the "people who know cannot correct the Atlas" item.)
2. **The licence.** CC BY 4.0 for the compilation is my recommendation; FamilySearch titles in `/p/*.json` need separate care because the page itself says they are not an open licence.
3. **Do owner pages stay public?** Errands, worklist, my-work, changelog. My recommendation: no; one clean "Progress" page.
4. **Ads and trust.** The site config says AdSense is off, the audit saw a full ad stack and three Google cookies on country pages, and the privacy page's "no cookies" framing covers only the counter. A reference tool aiming at libraries and societies will be judged on this. Decide before Phase 3 outreach.
5. **AI disclosure.** I recommend saying plainly which data was machine-read and which person-read, per row. It costs a little pride and buys a lot of trust.
6. **Whether `/my-research/` is for strangers.** My recommendation: yes, empty at first; the owner's marks are an opt-in.

---

## 8. Risks

- **FamilySearch.** Link-only for images, as already required. The Atlas republishes 3.5M FamilySearch title strings; check that against their terms before any Phase 3 outreach.
- **Bot-gates.** Sources that block automation stay declined and recorded, never spoofed.
- **Living people.** The GEDCOM plan runs on the device; the CSP fix (0.6) makes that enforceable.
- **One-person project.** Open data, DOI releases and named advisers are the succession story.
- **Staleness.** The FamilySearch Wiki's 2024 freeze is the cautionary example; the link checker (0.3) and visible "checked N months ago" (2.9) are the guard.
- **Evidence limits of this audit.** UX measured in Chrome emulation, not real iPad Safari or a screen reader; the AI-citation studies are vendor-run and weak; several peer figures are secondhand. Treat **[A]** items as to be re-checked when each is picked up.

---

## 9. Suggested order of the first three merges (all three merged: bundle 1 as #607, bundle 2 as #613 and #619, bundle 3 as #611; all live; 2.1 is the next to do)

Because each merge is a deploy, bundle:

1. **Truth bundle:** 0.1, 0.2, 0.3, 0.6, 0.10, 0.12, with their tests. Everything a sceptical reader would catch.
2. **Owner out, stranger in:** 0.4, 0.5, 1.2, 1.1. The first screen and the public surface.
3. **Reader bundle:** 0.7, 0.8, 0.9, then 2.1 so it stays fixed.

Then Phase 1 trust pages (1.5-1.8) as one release, so the cite string, licence, policy and corrections arrive together.
