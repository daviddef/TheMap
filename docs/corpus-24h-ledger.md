# Corpus push 11 Dec 2026: ledger (the coordinator updates this; read it first after any reset)

**Authority (David, 11 Dec):** spend about half of the available token budget on deep corpus growth (volumes, sources, names, contacts,
reading rooms, which areas serve which places); keep going unassisted up to 24 h. Weekly usage at start: 16% of "all models" (resets
12 Dec 20:00 UTC); stop launching new work at **58% weekly**, and hold new waves while the 5-hour window is above ~80%.
Check with `mcp__ccd_session_mgmt__get_usage` after each wave and record it below.

**Rules:** brief at `docs/corpus-24h-brief.md`. Integration branch `corpus-24h` (worktree `.tmp/ra-wt/corpus-24h`). Agents push `corpus/<track>`
branches, no PRs, no pushes to main. The coordinator merges into ONE or TWO PRs (not a stack: pushes cancel builds), runs the full tests and
`check-data.py`, applies provider patches once, runs `publish` for the name catalogues once, and asks David for "Merge".

## Wave 1 (launched 11 Dec ~04:00 UTC)

| Track | Branch | Does | Status |
|---|---|---|---|
| contacts-wikidata | corpus/contacts-wikidata | Wikidata contacts (CC0) for every institution, per country | DONE (commit 96efff49): 223,829 rows, 214 countries, 214 files 11.5 MB gz (15 MB on disk). kinds: town-hall 56,855, library 65,030, cemetery 24,425, church 21,770, museum 29,329, university 14,011, archive 10,314, diocese 1,196; e-mail 69,092, tel 98,128, addr 118,329, web 97,076. 163,760 institutions gain a way to write/ring (68,795 with e-mail). Reach: town halls 400->57,104, archives 823->9,364, libraries 161->62,302, museums 135->23,558, universities 94->4,799, churches 70->7,398. 56/56 spot-check. Slice build: 5,596 squares, none >80 KB, but TOTAL SERVED JSON 63 MB (deploy size to count!). Left out ~185k church/ground items with only a street address. **HELD: query.wikidata.org/robots.txt has `Disallow: /sparql` for all agents; this and names-given/names-places used WDQS (as 11 existing scripts already do). David must decide before any of it ships.** |
| contacts-osm | corpus/contacts-osm | OSM contacts, every country (only agent allowed on Overpass) | running |
| sources-empty | corpus/sources-empty | providers for the 21 countries with no source; patch file | DONE: 21 -> 5 countries with no source (left HM KG KP ST TF); 11 new rows + a countries patch for 6 existing rows; all ~49 URLs opened. PROBLEM: unsurveyed-share ceiling 44 -> 47 (9 new rows unsurveyed). Do NOT raise the ceiling: survey the 9 rows (read what a visitor pays) at integration. |
| volumes-inventories | corpus/volumes-inventories | survey + two adapters for machine-readable register inventories | DONE 11 Dec: Cotes-d'Armor built (1,189 claims, 437 communes, 20,963 books, 4.09M images, 20/20 spot-check, Licence Ouverte); Sweden Riksarkivet written but NOT run (its robots.txt disallows ClaudeBot, a 12 Oct decline stands: David's decision); patches in data/_corpus24h/volumes-inventories-patches.md (data.astro licence line needed) |
| names-given | corpus/names-given | given-name families via Wikidata (652 thin families first) | DONE: families 1,081 -> 1,318, forms 6,496 -> 8,894 (+2,398: 2,092 Wikidata leads, 306 Latin-case rules); 28/30 spot-check; thin families only 652 -> 620 (Wikidata too sparse for them). Reviewer note: 237 new families' headline choices need a look (e.g. Terentii, Saso). NOT published. |
| names-places | corpus/names-places | dated place names via Wikidata | DONE but LOW YIELD: 126 dated names, 55 places (32 new), catalogue 1,442 -> 1,474 places, names 2,024 -> 2,150; 30/30 spot-check (dates, language; join judged by eye); Wikidata only has 188 dated name statements over 2,201 joinable places (HR 4, IT 0, SI 2). Commit message says 64 places, true figure 55. Not published. |

## Wave 2 (launched 11 Dec ~04:35 UTC)

| Track | Branch | Does | Status |
|---|---|---|---|
| contacts-reg-south | corpus/contacts-reg-south | FR IT ES PT official open registers -> contacts adapters | DONE (commit 20eb814e): fr-annuaire 36,011 rows (35,811 town halls, 103 AD archives, 97 BDP libraries; 87% email), francearchives 1,299 archives (927 with opening hours, 376 'sur rendez-vous'), it-ipa 7,948 rows (7,891 comuni, 58 universities; PEC-only comuni not stored). ~4.1 MB in git; slice build 419 files / 21 MB in public/contacts (PAGE-WEIGHT/size to check at integration). New optional core field `hours` (reading rooms), NOT displayed yet in contacts-near.js. Joins by exact id: 0 (no shared ids). 30/30, 25/25, 22/24 spot-checks. IndicePA robots.txt answered 503: only the CKAN API and download links used (flag). ES DIR3 (8,132 ayuntamientos, 7,035 email, no coords) needs an INE->coordinates table; PT none open; ICCU/MiC timeouts; BeWeB/BNE bot-gated (declined). |
| contacts-reg-central | corpus/contacts-reg-central | DE AT CH NL BE LU (+CZ SK PL HU SI) registers -> contacts adapters | DONE (commit a31b0f1c): dnb-isil 12,800 rows (DE 12,691 AT 85 CH 23 LI 1; libraries/archives/museums; CC0), nl-oo 337 Dutch town halls (CC0; coords via PDOK BAG exact postcode+house number), nl-rce-archives 548 archive locations (PDM; no tel/email), ch-bl-gemeinden 86 municipalities. ~1.1 MB in git. Spot-checks 32/32, 25/25, 19/22 (3 phone formatting, fixed), 14/14. Its adapters need core.py `hours`+`fax` (osm agent adds fax; south agent adds hours): MERGE ORDER matters, core.py conflicts expected; sources.json conflicts expected. One stray request went to data.gov.cz/sparql which its robots disallows (rule read in the same command; nothing stored; stopped). Declined: isil.staatsbibliothek-berlin.de api/suche, Archivportal-D /struktur (robots), stmk.gv.at (bot check), knihovny.cz (418). Not established (timeouts): aleph.nkp.cz CZ ADR CC0 27 MB, data.public.lu, data.gov.hu. No open register found for AT national, CH national, BE, PL, SK, SI. Reach (build.coverage): archives 823->2,662, libraries 161->5,882, town halls 400->823. |

## Wave 3 (launched 11 Dec ~05:50 UTC)

| Track | Branch | Does | Status |
|---|---|---|---|
| contacts-reg-anglo | corpus/contacts-reg-anglo | UK IE US AU NZ ZA CA (+ UY AR BR MX CL) registers | DONE (commits e86aea6a 7498032f 122262d5): us-imls 16,812 libraries (PD), ca-odcaf 3,424 (OGL-Canada; post only), au-qld-libraries 315 (CC BY), gb-ni-libraries 98 (OGL), ie-heritage-council 586 (CC BY; 2015 file, rank 3), gb-tna-archives 2,512 (email 1,608, hours 1,839; LICENCE ONLY FROM SITE FOOTER, API terms page not established: HOLD or re-check), us-nara 13. ~24,754 rows, ~1.4 MB git, slice 1,412 files 8.3 MB, largest 75,968 B. `hours` hunk identical to south branch. Spot checks 22-30 each; only ~10 live-web checks (<20 asked). Slip: 3 calls to data.gov.ie /api/ and 2 to catalogue.data.govt.nz /api/ (robots disallow /api/), nothing stored. Declined: WA libraries CSV (202 challenge), dados.cultura.gov.br (Cloudflare), INEGI DENUE (reCAPTCHA); datos.gob.ar unreachable. Not found: UK local authority / register offices, NZ, ZA, UY, CL, state archives. Next: Scotland libraries (spatialhub, crawl-delay 10). |
| contacts-hours-ui | corpus/contacts-hours-ui | carry `hours` into built squares and show it (branch from origin/corpus/contacts-reg-south) | DONE (commit ae48a9c9, merge AFTER contacts-reg-south): hours shown on place page, map dot panel and suggested office; build.py needed no change; slice build 47,197 rows -> 708 cell files, largest 80,611 B vs 81,920 cap (TIGHT); 1,102 rows show hours (927 francearchives + 175 annuaire); chip 'By appointment' on 302 of 376 appointment mentions (not when a clock time is present). 25 tests pass; CSS/map panel NOT checked in a browser (do at integration). whats-new line suggested: 'Archives and libraries now show their reading-room opening hours, worded as the source gives them, with a By appointment note where the source says so (France to start with).' |

## Wave 4 (launched 11 Dec ~06:40 UTC; weekly 23%, 5-hour 9% at launch)

| Track | Branch | Does | Status |
|---|---|---|---|
| integration | corpus-24h (this worktree) | merges south, hours-ui, central, anglo, volumes, sources-empty (+ osm if pushed); HOLDS wikidata/names-given/names-places and gb-tna-archives; licence line; survey 9 rows; checks; weight | running |
| contacts-reg-es | corpus/contacts-reg-es | Spain DIR3 + ID-based coordinates; PT/BE/LU/PL if time | running |
| jurisdictions | corpus/jurisdictions | which archive/registry/diocese serves which place (open official lists); data/jurisdictions/<CC>.json + plan | DONE (commit 078e412d; NOT merged into corpus-24h, NOT wired into build): PL 29 state archives + 728 powiat/gmina rows (join 4/465: Atlas holds only 22 PL places), HR 203 register offices / 572 areas (join 370/572 = 65%, 471 Atlas places), SI 58 upravne enote -> 214 obcine / ~6,000 settlements (join 210/214 = 98%), CZ 1,260 registry offices / 6,377 obec rows + 7 state archives over 77 okresy (join 0: Atlas has 14 CZ region places). 8,026 cover rows, 1.5 MB; legal texts + gov.si PSI; 48/48 spot-check; declined: SK, HDA pages 404, uradni-list.si TLS. Proposal in data/_corpus24h/jurisdictions-plan.md: build.py `held_by` + 'Records for this place are held by ...' on place page, floors first, PL/CZ need TERYT/RUIAN codes on places. Incidental: gov.si UE pages list town-hall addresses/phones (not harvested). |

## Queue after wave 4

- contacts-reg-es DONE (commit 50dacf26, NOT yet merged into corpus-24h): es-dir3 5,682 town halls (e-mail only; 8,105 of 8,132 placed by INE code via IGN NGMEP CC BY 4.0; 22 no capital + 5 with two skipped), 203 KB; DIR3 reuse licence quoted (aviso-legal); 26/26 live spot-check (final report); municipal websites showed the DIR3 mailbox on 8 of 13 (DIR3 may be stale; known defect info@pelayo.com is an insurance company: add to a drop list). Declined: Eurostat GISCO LAU (non-commercial only), CNIG (human check), datos.gob.es (Incapsula), GeoNames. PT/BE/LU/PL not established (PL lead: dane.gov.pl 'Baza teleadresowa JST', TERYT, licence unread).
- **PROBLEM FOUND: download.geonames.org/robots.txt is `Disallow: /`; the it-ipa adapter (already merged in corpus-24h) takes comune coordinates from GeoNames ADM3.** Fix: replace with an official ID-keyed route (ISTAT) or hold it-ipa out. Agent `it-coords` launched.
- Slip pattern: several agents made 1-3 calls to /api/ paths that robots disallow (nothing stored). Future briefs: check robots in code BEFORE the first request to a host.

## Next waves (not launched)

- Contacts wave 2: national registers (FR annuaire, IT IndicePA, DE ISIL, ES, NL, AT, CZ, PL, SI, HR, HU, SK, UK, IE, US, AU, ZA, UY, AR, BR), one agent per country cluster;
  institutions' own contact pages (decision 1 of docs/contacts-plan.md: robots obeyed, role mailboxes only, labelled "read by script from its own site").
- Sources for the 135 countries with three sources or fewer (after sources-empty shows its yield).
- Jurisdictions: which archive/diocese/registry serves which place (contact-areas, coverage-claims).
- Surnames from Wikidata (families, equivalences) through `surname_variants.py`.
- Integration: merge branches, provider patches, `check-data.py`, full `npm test` in a worktree with built data, slice build for page weight, ONE PR.

## Log

- 11 Dec: wave 1 launched. Usage at launch: weekly 16%, 5-hour 8%.

- 11 Dec: volumes-inventories reported. Matricula, FreeREG, Szukaj, APE, Archion, Hungaricana, Antenati, ais.ra.ee, ceskearchivy declined/blocked (see its survey). Open question for David: lift the Riksarkivet decline? (CC0 API, documented harvesting, but robots.txt names Claude agents; ~4 h run).
- 11 Dec ~04:20 UTC: usage after ~40 min of six agents: weekly 18% (+2), 5-hour 23% (+15, resets 06:30). The 5-hour window is the binding limit (~22%/hour with six agents); wave 2 waits until some wave-1 agents finish.
- 11 Dec: sources-empty reported (see table). Integration TODO: apply data/_corpus24h/providers-sources-empty*.json via a script, survey the 9 unsurveyed new rows so the ceiling holds; existing row it-archivio-storico-diplomatico-africa-italiana points at a bot-managed site (check).
- 11 Dec ~04:35: wave 2 (two contacts-register agents) launched with four wave-1 agents still running. Places-per-source ranking was unreliable (places.json shape); the source layer is already deep (IT 202, US 250, GB 203, FR 271 sources), so more sources has lower yield than contacts/volumes now.
- 11 Dec: names-given reported. Integration: merge catalogue (additive), run given_name_variants.py check, publish ONCE at the end; next idea for thin families: per-language Wikipedia/Wiktionary name pages.
- 11 Dec: names-places reported (low yield; Wikidata is sparse for dated names). Better source for Habsburg-era HR/SI/AT/HU/SK/RO names would be historical gazetteers / national place-name registers (check licences; Wikipedia is CC BY-SA = share-alike, keep separate); GeoNames alternateNames (CC BY, ~400 MB, undated leads) not used.
- 11 Dec ~05:30 UTC: contacts-reg-south reported. Usage: weekly 19%, 5-hour 31% (resets 06:30). Coordinator context ~78% full: this ledger is the source of truth after compaction.
- NEXT (queue, launch as agents finish and the 5-hour window allows): (a) contacts display of `hours` + 'reading room' on place/provider panels (small UI task, own worktree); (b) ES DIR3 + INE coords; (c) national registers for GB IE US AU ZA NZ CA (+ UY AR BR MX); (d) institutions' own contact pages crawler (decision 1) as source `site`, one country first; (e) jurisdictions: which archive/diocese serves which place; (f) historical place names for HR/SI/AT/HU/SK/RO from national registers; (g) surname variants from Wikidata through surname_variants.py; (h) INTEGRATION branch.
- 11 Dec ~05:45: contacts-reg-central reported. Proposed field `appt` (appointment URL) not added; rows need coordinates (HU, PL, BE need an exact-address geocoder). Still running: contacts-wikidata, contacts-osm.
- 11 Dec ~05:50: wave 3 launched (anglo registers; hours UI). Still running from wave 1: contacts-wikidata, contacts-osm.
- 11 Dec ~06:00: contacts-hours-ui reported. NOTE cell size is tight: largest cell 80,611 B of 81,920 with only the south+central rows; osm/wikidata/anglo will add more: check the cap at integration (split rule).
- 11 Dec ~06:20: contacts-wikidata reported (largest single gain). POLICY FLAG to David: WDQS robots.txt disallows /sparql for everyone; brief rule 3 says stop when robots disallows. The project's own scripts (provider contacts, admin names, places, leaders, surnames...) have used WDQS for months; Wikimedia's docs invite programmatic WDQS use with a descriptive User-Agent. Not mine to override: data from WDQS (contacts-wikidata, names-given, names-places) stays OUT of the integration PR until David says yes. Alternative if no: Wikidata dumps (huge) or per-entity API (needs Q-id lists).
- 11 Dec ~06:30: contacts-reg-anglo reported. Only contacts-osm still running. Quality flags to resolve at integration: TNA licence, WDQS robots (David), two robots /api/ slips (nothing stored).
- 11 Dec ~06:40: wave 4 launched (integration, ES, jurisdictions). After integration reports: browser-check the hours CSS and the contacts panel, then open ONE PR for David. Waiting on David: (1) WDQS-sourced data yes/no; (2) lift Riksarkivet decline? (3) TNA licence. Own-site contact crawler (decision 1 of contacts-plan) NOT yet launched: do after integration. Weekly usage so far +7 points for 11 agents.

## INTEGRATION (11 Dec, integration agent) on branch corpus-24h

**Merged, in this order:** contacts-reg-south, contacts-hours-ui, contacts-reg-central, contacts-reg-anglo (without gb-tna-archives), volumes-inventories, sources-empty. contacts-osm had NOT pushed (no origin/corpus/contacts-osm; its worktree still had uncommitted work): not merged. When it lands, expect core.py conflicts (its own `hours` cleaner and `fax`; this branch already has the south `hours` and a `fax` line, see below).

**HELD (not merged, pending David's decision on the Wikidata Query Service robots.txt `Disallow: /sparql`):**
- origin/corpus/contacts-wikidata  commit 96efff49
- origin/corpus/names-given        commit 6613ed6e
- origin/corpus/names-places       commit 302d1db0

**HELD (licence not established):** gb-tna-archives (from contacts-reg-anglo): the licence was read only from a site footer. Its adapter registration was removed from data/contacts/sources.json and its data file moved (not deleted) to data/_corpus24h/held/gb-tna-archives-GB.json.gz. Its harvest script and fixture test stay in the repository (code only, no data).

**Conflict resolutions:** data/contacts/sources.json merged by key (every entry kept, valid JSON); core.py `hours` hunk merged cleanly (identical in south and anglo); a `fax` line (as the osm branch's) was added to core.make_row because central's DE/AT/CH rows (4,215) carry `fax` and core.check() would otherwise fail them; site/test/contacts-reg-central.test.js: "nach Vereinbarung" is now expected to be kept as hours (the shared core keeps appointment wording, as for "Sur rendez-vous"; the old test assumed a digit rule that only the osm branch had).

**OPEN: unsurveyed-share ceiling.** After applying the sources-empty patches (scripts/apply-corpus24h-providers.py) and surveying what pages state (Durham Sudan Archive -> onsite, Defap library -> onsite), the share is 46 against a ceiling of 44 (129 unsurveyed of 2,813). Four more rows must be surveyed (unsurveyed <= 125) or David decides. The ceiling was NOT raised.
- 11 Dec ~07:10: INTEGRATION reported (see its section above): corpus-24h merged south, hours-ui, central, anglo (minus gb-tna), volumes, sources-empty (11 rows + 6 country patches; providers 2,813). HELD: contacts-wikidata 96efff49, names-given 6613ed6e, names-places 302d1db0, gb-tna data. Open gate: unsurveyed share 46 vs ceiling 44 (129 of 2,813; need <=125): survey agent a3db24f2 launched to survey 14-20 existing rows (do NOT raise the ceiling). Weight of merged contacts layer: 82,216 rows, 2,078 files, 33.5 MB raw / 6.7 MB gz, largest 81,416 B of 81,920 (tight; 108 squares split); deploy fits (~1% of file count). TODO after survey: browser-check the hours CSS/map panel, rerun check-data, then ONE PR for David. contacts-osm still not pushed (its worktree has uncommitted core.py). Waiting on David: WDQS yes/no, Riksarkivet, TNA licence.
- 11 Dec ~07:20: jurisdictions reported (data only; wiring is a proposal). Candidate follow-up: wire held_by for HR+SI (high join) as a small tested change; harvest the gov.si UE town-hall contacts.
- 11 Dec ~07:35: contacts-reg-es reported; GeoNames robots problem found; it-coords agent launched. Survey agent and contacts-osm still running.
