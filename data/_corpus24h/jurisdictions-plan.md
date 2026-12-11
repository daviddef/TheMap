# Jurisdictions: which office holds the records for a place (corpus-24h, 11 Dec 2026)

Branch `corpus/jurisdictions`. Nothing is wired into `build.py` or any page. Everything below is "added to a branch", not merged, not live.

## What was built

`scripts/jurisdictions.py` (stdlib only; `pl hr si cz join check verify`) reads official, open texts and writes `data/jurisdictions/<CC>.json`
(1.5 MB in all). Each file: `sets[]` (statement, original-language statement, limits, source urls, licence, robots note, date read) ->
`offices[]` (id, name, source_url) -> `covers[]` (name, level, within, optional `places`/`settlements`). Only what the source says; no row is
inferred from nearness (decision 3 of `docs/contacts-plan.md`).

| CC | Set | Source (read 11 Dec 2026) | Offices | Cover rows |
|---|---|---|---|---|
| PL | which state archive takes over records of bodies in which powiat/gmina | Dz.U. 2019 poz. 246 annex 5, with Dz.U. 2023 poz. 2470 sec. 3 (Gdansk+Malbork merged 1 Mar 2024), api.sejm.gov.pl | 29 archives | 728 (265 powiaty, gminy, towns, cities with powiat rights) |
| HR | which matični ured (civil register office) covers which općina/grad | Uredba o područjima matičnih ureda, NN 97/2023, art. 3 | 203 offices in 21 counties | 572 matična područja |
| SI | which regional archive covers which upravna enota | founding acts of the 6 archives (Uradni list RS, read via tax-fin-lex.si consolidated text) | 6 archives | 58 UE |
| SI | which upravna enota (holds civil registers by law) covers which občina and settlement | gov.si UE pages "občine in naselja" | 57 UE (Trbovlje page lists none: not established) | 214 občine, about 6,000 settlements |
| CZ | which matriční úřad covers which obec | Vyhláška MV 207/2001 Sb. annex 1, version in force 1 Jan 2026 (epravo.cz copy of e-Sbírka) | 1,260 offices in 14 kraje | 6,377 obec rows |
| CZ | which státní oblastní archiv takes register books of which okres | same decree, annex 3 | 7 SOA | all 77 okresy |

Licences: all are official legal texts (not protected: PL Prawo autorskie art. 4 pkt 2; HR ZAPSP art. 5; SI ZASP art. 9; CZ zakon 121/2000 sec. 3), except the gov.si
pages, which fall under public-sector information reuse (ZDIJZ). robots.txt allowed every page read (checked in code before each fetch); no bot-gated page used.
Limits are written into each set (PL: competence to take over records, not an inventory; AGAD for former eastern territories; boundary changes after 2019 not applied).

## Join to Atlas places (country + admin unit only, never name alone)

| CC | municipal rows | joined to an Atlas place | Atlas places reached | rows whose name is unique in the gazetteer |
|---|---|---|---|---|
| HR | 572 | 370 (65%) | 471 | 447 |
| SI | 214 | 210 (98%) | 217 | 154 |
| PL | 465 | 4 | 4 | 255 |
| CZ | 6,377 | 0 | 0 | 3,849 |

Why PL and CZ are low: `data/places.json` holds only 22 PL places and 14 CZ regions. The offices are right; there are almost no places to attach them to.
Unjoined rows are kept in the files and not attached.

## Verification

`verify` re-reads the live pages into a fresh cache and checks that stored names sit under the right office: 48 of 48 sampled rows match
(8 each from PL, HR, CZ registry offices, CZ archive okresy, SI archive to UE, SI UE to settlement; seed 7). The first run showed 42/48, all six misses were
the checker's own text folding (Hrvace under Sinj, five okresy under their SOA), confirmed by hand against the live text and the checker fixed.
SI page checks: 7 gov.si pages state a count one more than they list (Domzale, Lasko, Maribor x2, Murska Sobota, Ribnica, Tolmin); the file records the stated count beside the list, nothing is guessed.

## Proposal (not built)

1. Attach in `build.py` at detail time, beside `cov_of`: for a place with `country` and the matching admin unit, add `detail["held_by"] = [{office, kind, url, statement, source, read}]`.
   Join keys: HR place.admin.adm1 + adm2 (or name) to matično područje; SI place.admin.adm1 to občina, then to UE, then to archive; PL/CZ need a municipality code
   (TERYT, RUIAN/obec code) on places first.
2. Page text on the place page: "Records for this place are held by ... (stated by Uredba o područjima matičnih ureda, NN 97/2023, read 11 Dec 2026)". One line per office, never "nearest".
3. Feed the contacts side: each office is a candidate row for `data/contacts/` (name, url from its own site) so reading-room phone numbers can be harvested for the offices that matter; the offices are the work list.
4. Feed `scripts/contact_areas`/areas.py only where a source draws a boundary; these lists have no polygons, so use them as names only.
5. Before wiring: add a floor in `tests/atlas/floors.json` for the joins, and decide whether PL/CZ should wait for code columns.

## Declined or not established

- SK: matriky annex lists offices only; the decree on territorial districts (529/2001) is repealed; no archive-to-okres list found.
- HR state archives (Državni arhiv) "područje nadležnosti": HDA pages returned 404; per-archive pages not harvested.
- AT, HU, DE, CH, IT, GB, IE, US, AU, ZA, UY, AR, RS, BA, ME and diocese-to-parish lists: not searched deeply, no machine-readable open list found in the time. DE: the Baden-Wuerttemberg Landesarchiv competence PDF exists, unread.
- uradni-list.si: invalid TLS certificate, not bypassed; same acts read from tax-fin-lex.si (robots allow).
- Incidental: gov.si UE pages also list town-hall addresses and phones (emails obfuscated); not harvested here, useful for contacts.
- Test: `python3 -m unittest discover -s tests/jurisdictions` (parsers on fixtures, data invariants).
