# Surname × country inventory (new vs TheMap)

A shareable list of **surnames that TheMap does not already hold**, keyed by country or region, harvested only from redistributable open sources.

## What this is

- **Not** an export of TheMap’s existing surname corpus.
- **New names only:** every surname string here is absent (after Unicode fold) from TheMap’s frequencies, surname-context, surname-wiktionary, surname-origins, and archive-surnames files at the cut below.
- Relations are labeled separately: **`found_in`** (attested in a national/common list for that place), **`origin`** (Wikidata country-of-origin / cultural family-name class), **`name_language`** (Wikidata P407 language of the name — *not* residence and *not* etymology prose).
- No Wisdom Library harvest. No invented etymologies. Soft-skip where a quotable redistributable licence was missing or the host would not answer.

## Data cut

- **TheMap commit:** `4810aad3aa7ea23af2201e13113c6eacecf0a4ad` (tip of `main`, 2026-12-04)
- **Inventory generated:** 2026-12-04 (Australia/Brisbane calendar date on the worker)
- **TheMap exclusion universe:** 962,560 unique folded surname strings
- **Candidates excluded as already in TheMap:** 256,807
- **Countries / regions in this inventory:** 82
- **Unique new surnames (folded):** 57,339
- **Rows (surname × country × relation × source):** 62,254

### How TheMap exclusion was done

Unicode-fold match against TheMap surname strings from data/frequencies/*.json, surname-context.json, surname-wiktionary.json, surname-origins.json.gz, and archive-surnames.json. Kept only if folded form is absent.

Folding: NFKD, strip combining marks, casefold, collapse whitespace. Matching is **global on the surname string** (not “new for this country only”), so a name already on TheMap’s Polish register is not re-listed for Switzerland.

## Files

| File | Role |
| --- | --- |
| [`README.md`](./README.md) | This index |
| [`surname-country-inventory.csv`](./surname-country-inventory.csv) | Full flat dump |
| [`data.json`](./data.json) | Machine index: sources, licences, per-country counts, soft-skips |
| `XX.json` | Per-country/region surname objects (`found_in` / `origin` / `name_language`) |
| [`selaj-surname-gap.md`](./selaj-surname-gap.md) | Worked example of a mid-frequency miss (AL/XK; no inventable row) |

## Sources used (redistributable)

### ch-bfs-2025

- **Coverage:** Switzerland (`CH`)
- **Source:** Nachnamen der ständigen Wohnbevölkerung nach Gemeinde, 2025 (BFS ts-x-01.04.00.15)
- **URL:** https://statistik.admin.ch/rm/asset/36752523
- **Licence:** OPEN-BY (BFS / opendata.swiss terms_by — free use with attribution)
- **Licence URL:** https://opendata.swiss/terms-of-use#terms_by
- **Relation field(s):** `found_in`
- **Harvested:** 2026-12-04
- **Raw surnames before TheMap exclusion:** 25,236
- **Note:** National totals summed from commune rows. Only surnames with ≥8 bearers in a commune appear.

### tw-moi-112

- **Coverage:** Taiwan (`TW`)
- **Source:** Surname rankings and numbers by three age groups, ROC year 112 / 2023 (MOI Household Registration)
- **URL:** https://data.gov.tw/en/datasets/126774
- **Licence:** Open Government Data License, version 1.0 (≈ CC BY 4.0)
- **Licence URL:** https://data.gov.tw/license
- **Relation field(s):** `found_in`
- **Harvested:** 2026-12-04
- **Raw surnames before TheMap exclusion:** 2,731
- **Note:** Age bands summed per surname.

### gb-sct-nrs-2024

- **Coverage:** Scotland (United Kingdom) (`GB-SCT`)
- **Source:** Most Common Surnames 2024 (National Records of Scotland) — BMD registers
- **URL:** https://www.nrscotland.gov.uk/publications/most-common-surnames-2024/
- **Licence:** Open Government Licence v3.0
- **Licence URL:** https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
- **Relation field(s):** `found_in`
- **Harvested:** 2026-12-04
- **Raw surnames before TheMap exclusion:** 2,099
- **Note:** Region GB-SCT. Counts are 2024 register entries (births+marriages+deaths), threshold ≥10. TheMap’s GB file is England & Wales births only.

### us-census-2020

- **Coverage:** United States (`US`)
- **Source:** Frequently Occurring Last Names in the 2020 Census
- **URL:** https://www.census.gov/topics/population/genealogy/data/2020_names.html
- **Licence:** Public domain (U.S. Government work)
- **Relation field(s):** `found_in`
- **Harvested:** 2026-12-04
- **Raw surnames before TheMap exclusion:** 156,622
- **Note:** ≥100 bearers. 2020 table limited to names also in 2010, so almost all strings already sit in TheMap’s us.json.

### sigpwned-wikipedia-common

- **Coverage:** Multiple countries (`MULTI`)
- **Source:** sigpwned/popular-names-by-country-dataset (from Wikipedia most-common-surname lists, Jul 2023)
- **URL:** https://github.com/sigpwned/popular-names-by-country-dataset
- **Licence:** CC0 1.0 (dataset); Wikipedia source text is CC BY-SA 4.0
- **Licence URL:** https://creativecommons.org/publicdomain/zero/1.0/
- **Relation field(s):** `found_in`
- **Harvested:** 2026-12-04
- **Raw surnames before TheMap exclusion:** 3,150
- **Note:** Common/top surnames only (~tens per country), not full registers. Localized + romanized forms when both present.

### wikidata-family-names

- **Coverage:** Multiple (Wikidata) (`MULTI`)
- **Source:** Wikidata via QLever
- **URL:** https://www.wikidata.org/
- **Licence:** CC0 1.0 (Wikidata)
- **Licence URL:** https://creativecommons.org/publicdomain/zero/1.0/
- **Relation field(s):** `origin / name_language`
- **Harvested:** 2026-12-04
- **Raw Wikidata items with a signal:** 133,657
- **Note:** origin = P495 country of origin and/or cultural family-name subclass. name_language = P407 language of the name (NOT a country of origin or residence).

## Relation totals

| Relation | Rows | Meaning |
| --- | ---: | --- |
| `found_in` | 9,040 | Appears in an open list for that country/region |
| `origin` | 4,813 | Wikidata P495 and/or cultural family-name subclass |
| `name_language` | 48,401 | Wikidata P407 language mapped to a likely country code for indexing — **not** a claim the family is from there |

## Countries / regions (index)

Sorted by new-surname count. Open the sibling JSON for the full list.

| Code | Name | New surnames | found_in | origin | name_language | Sources | File |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| DE | Germany | 13,932 | 0 | 7 | 13,926 | wikidata-family-names | `DE.json` |
| JP | Japan | 9,856 | 100 | 2,823 | 9,669 | sigpwned-wikipedia-common, wikidata-family-names | `JP.json` |
| CH | Switzerland | 5,609 | 5,609 | 0 | 0 | ch-bfs-2025 | `CH.json` |
| EE | Estonia | 5,421 | 3 | 0 | 5,418 | sigpwned-wikipedia-common, wikidata-family-names | `EE.json` |
| RU | Russia | 4,055 | 21 | 463 | 3,627 | sigpwned-wikipedia-common, wikidata-family-names | `RU.json` |
| TW | Taiwan | 2,726 | 2,738 | 0 | 0 | sigpwned-wikipedia-common, tw-moi-112 | `TW.json` |
| TR | Türkiye | 2,394 | 5 | 1 | 2,393 | sigpwned-wikipedia-common, wikidata-family-names | `TR.json` |
| UA | Ukraine | 1,679 | 0 | 915 | 1,345 | wikidata-family-names | `UA.json` |
| ES | Spain | 1,341 | 0 | 51 | 1,335 | wikidata-family-names | `ES.json` |
| HU | Hungary | 1,133 | 0 | 0 | 1,133 | wikidata-family-names | `HU.json` |
| IT | Italy | 1,059 | 0 | 9 | 1,051 | wikidata-family-names | `IT.json` |
| FR | France | 1,051 | 0 | 120 | 941 | wikidata-family-names | `FR.json` |
| NL | Netherlands | 914 | 0 | 9 | 906 | wikidata-family-names | `NL.json` |
| CZ | Czechia | 857 | 0 | 1 | 857 | wikidata-family-names | `CZ.json` |
| RO | Romania | 766 | 0 | 0 | 766 | wikidata-family-names | `RO.json` |
| SA | Saudi Arabia | 604 | 0 | 1 | 604 | wikidata-family-names | `SA.json` |
| LV | Latvia | 588 | 0 | 1 | 587 | wikidata-family-names | `LV.json` |
| LT | Lithuania | 559 | 0 | 1 | 558 | wikidata-family-names | `LT.json` |
| SE | Sweden | 541 | 0 | 0 | 541 | wikidata-family-names | `SE.json` |
| SK | Slovakia | 499 | 0 | 1 | 499 | wikidata-family-names | `SK.json` |
| PT | Portugal | 320 | 0 | 0 | 320 | wikidata-family-names | `PT.json` |
| GE | Georgia | 305 | 23 | 150 | 143 | sigpwned-wikipedia-common, wikidata-family-names | `GE.json` |
| NO | Norway | 301 | 0 | 2 | 300 | wikidata-family-names | `NO.json` |
| BG | Bulgaria | 223 | 20 | 1 | 202 | sigpwned-wikipedia-common, wikidata-family-names | `BG.json` |
| HR | Croatia | 196 | 0 | 1 | 195 | wikidata-family-names | `HR.json` |
| IL | Israel | 180 | 34 | 0 | 146 | sigpwned-wikipedia-common, wikidata-family-names | `IL.json` |
| GR | Greece | 154 | 9 | 1 | 144 | sigpwned-wikipedia-common, wikidata-family-names | `GR.json` |
| FI | Finland | 146 | 0 | 11 | 142 | wikidata-family-names | `FI.json` |
| PL | Poland | 129 | 0 | 7 | 123 | wikidata-family-names | `PL.json` |
| KR | South Korea | 123 | 108 | 1 | 14 | sigpwned-wikipedia-common, wikidata-family-names | `KR.json` |
| KH | Cambodia | 120 | 120 | 0 | 0 | sigpwned-wikipedia-common | `KH.json` |
| CN | China | 114 | 30 | 82 | 71 | sigpwned-wikipedia-common, wikidata-family-names | `CN.json` |
| AM | Armenia | 112 | 20 | 46 | 48 | sigpwned-wikipedia-common, wikidata-family-names | `AM.json` |
| SI | Slovenia | 101 | 0 | 0 | 101 | wikidata-family-names | `SI.json` |
| IR | Iran | 67 | 0 | 3 | 66 | wikidata-family-names | `IR.json` |
| IE | Ireland | 56 | 18 | 2 | 36 | sigpwned-wikipedia-common, wikidata-family-names | `IE.json` |
| ID | Indonesia | 51 | 0 | 3 | 48 | wikidata-family-names | `ID.json` |
| VN | Vietnam | 49 | 46 | 1 | 3 | sigpwned-wikipedia-common, wikidata-family-names | `VN.json` |
| KZ | Kazakhstan | 44 | 44 | 0 | 0 | sigpwned-wikipedia-common | `KZ.json` |
| DK | Denmark | 38 | 0 | 0 | 38 | wikidata-family-names | `DK.json` |
| RS | Serbia | 36 | 10 | 0 | 26 | sigpwned-wikipedia-common, wikidata-family-names | `RS.json` |
| AL | Albania | 35 | 6 | 0 | 30 | sigpwned-wikipedia-common, wikidata-family-names | `AL.json` |
| SS | South Sudan | 35 | 0 | 35 | 0 | wikidata-family-names | `SS.json` |
| IN | India | 26 | 7 | 7 | 12 | sigpwned-wikipedia-common, wikidata-family-names | `IN.json` |
| NP | Nepal | 23 | 22 | 1 | 0 | sigpwned-wikipedia-common, wikidata-family-names | `NP.json` |
| BY | Belarus | 17 | 13 | 4 | 0 | sigpwned-wikipedia-common, wikidata-family-names | `BY.json` |
| TH | Thailand | 10 | 0 | 1 | 9 | wikidata-family-names | `TH.json` |
| ZA | South Africa | 10 | 0 | 1 | 9 | wikidata-family-names | `ZA.json` |
| BD | Bangladesh | 8 | 6 | 2 | 0 | sigpwned-wikipedia-common, wikidata-family-names | `BD.json` |
| AZ | Azerbaijan | 7 | 5 | 2 | 0 | sigpwned-wikipedia-common, wikidata-family-names | `AZ.json` |
| GB-SCT | Scotland (UK) | 7 | 3 | 0 | 4 | gb-sct-nrs-2024, wikidata-family-names | `GB-SCT.json` |
| LK | Sri Lanka | 7 | 5 | 2 | 0 | sigpwned-wikipedia-common, wikidata-family-names | `LK.json` |
| NG | Nigeria | 7 | 0 | 7 | 0 | wikidata-family-names | `NG.json` |
| XK | Kosovo | 7 | 6 | 1 | 0 | sigpwned-wikipedia-common, wikidata-family-names | `XK.json` |
| PH | Philippines | 6 | 0 | 2 | 4 | wikidata-family-names | `PH.json` |
| UG | Uganda | 5 | 0 | 5 | 0 | wikidata-family-names | `UG.json` |
| IS | Iceland | 4 | 0 | 0 | 4 | wikidata-family-names | `IS.json` |
| MY | Malaysia | 4 | 0 | 0 | 4 | wikidata-family-names | `MY.json` |
| SR | Suriname | 4 | 4 | 0 | 0 | sigpwned-wikipedia-common | `SR.json` |
| AT | Austria | 3 | 0 | 3 | 0 | wikidata-family-names | `AT.json` |
| BJ | Benin | 3 | 0 | 3 | 0 | wikidata-family-names | `BJ.json` |
| GB | United Kingdom | 3 | 0 | 0 | 3 | wikidata-family-names | `GB.json` |
| MK | North Macedonia | 3 | 3 | 0 | 0 | sigpwned-wikipedia-common | `MK.json` |
| AR | Argentina | 2 | 0 | 2 | 0 | wikidata-family-names | `AR.json` |
| BE | Belgium | 2 | 0 | 2 | 0 | wikidata-family-names | `BE.json` |
| CG | Congo | 2 | 0 | 2 | 0 | wikidata-family-names | `CG.json` |
| IQ | Iraq | 2 | 0 | 2 | 0 | wikidata-family-names | `IQ.json` |
| MZ | Mozambique | 2 | 0 | 2 | 0 | wikidata-family-names | `MZ.json` |
| PK | Pakistan | 2 | 0 | 2 | 0 | wikidata-family-names | `PK.json` |
| AF | Afghanistan | 1 | 0 | 1 | 0 | wikidata-family-names | `AF.json` |
| AU | Australia | 1 | 0 | 1 | 0 | wikidata-family-names | `AU.json` |
| BA | Bosnia and Herzegovina | 1 | 1 | 0 | 0 | sigpwned-wikipedia-common | `BA.json` |
| BR | Brazil | 1 | 0 | 1 | 0 | wikidata-family-names | `BR.json` |
| CD | DR Congo | 1 | 0 | 1 | 0 | wikidata-family-names | `CD.json` |
| CM | Cameroon | 1 | 0 | 1 | 0 | wikidata-family-names | `CM.json` |
| HT | Haiti | 1 | 0 | 1 | 0 | wikidata-family-names | `HT.json` |
| KE | Kenya | 1 | 0 | 1 | 0 | wikidata-family-names | `KE.json` |
| MN | Mongolia | 1 | 0 | 1 | 0 | wikidata-family-names | `MN.json` |
| MW | Malawi | 1 | 0 | 1 | 0 | wikidata-family-names | `MW.json` |
| TT | Trinidad and Tobago | 1 | 0 | 1 | 0 | wikidata-family-names | `TT.json` |
| US | United States | 1 | 1 | 0 | 0 | us-census-2020 | `US.json` |
| ZM | Zambia | 1 | 0 | 1 | 0 | wikidata-family-names | `ZM.json` |

## Known gaps / miss pattern

**Example:** **Selaj** (Albanian / Kosovo) — real mid-frequency surname, absent from TheMap and from inventory **rows**. No redistributable register dump, Forebears/Acta are cite-only, WisdomLib soft-skipped, and Wikidata has no family-name item. Full write-up: [`selaj-surname-gap.md`](./selaj-surname-gap.md).

**Pattern:** surnames that are common enough in AL/XK (and similar Balkan pockets) to be real family names, but sit **below** Wikipedia / “popular names” top-N cuts, lack Wikidata `family name` / `P734` structure, and home in countries whose **national surname registers are soft-absent**. Thin `sigpwned` + sparse Wikidata crumbs can make AL/XK look “covered” while the register-shaped hole remains — do not invent frequency rows from commercial aggregators.

## Blocked / soft-skipped (absent as national registers here)

Sixteen places that still lack a redistributable national surname **register** in this inventory (or could not be fetched with a quotable licence on this run). Wikipedia-common snippets or Wikidata language tags may still appear above for some of these codes — that is **not** a national register.

| # | Code | Place | Why absent / soft-skipped |
| ---: | --- | --- | --- |
| 1 | CZ | Czechia | TheMap `_refused.json`: ministry marks the open-data request “cannot publish” despite saying open data is possible. No redistributable table. |
| 2 | NL | Netherlands | TheMap `_refused.json`: CBS has no surname table; Meertens Familienamenbank is a research DB (403 / no open dump used here). |
| 3 | SE | Sweden | TheMap `_refused.json`: SCB stopped name statistics; public lookup + top-100 only — not ingested as a register. |
| 4 | AR | Argentina | TheMap `_refused.json`: RENAPER CC BY 4.0 catalogue entry exists; datosabiertos.renaper.gob.ar TLS never completed on prior checks / not harvested here. |
| 5 | HU | Hungary | TheMap `_refused.json`: Interior Ministry top-name files found; **no reuse licence stated** — soft-skip. |
| 6 | HR | Croatia (full list) | TheMap: DZS answers one name at a time (`enumerable: false`); no published full list. Partial lookup data already in TheMap — not re-exported. |
| 7 | DE | Germany | No federal open surname-frequency register (Destatis). Soft-skip as a national found-in source. |
| 8 | AT | Austria | Open data covers given names (Statistik Austria), not surnames. Soft-skip. |
| 9 | PT | Portugal | No redistributable national surname frequency file located on this pass. Soft-skip. |
| 10 | LV | Latvia | CSP publishes surnames under CC BY 4.0, but stat.gov.lv / data.stat.gov.lv did not answer from this environment (HTTP failure). Soft-skip; retry later. |
| 11 | FO | Faroe Islands | Statistics Faroe Islands surname table reported open elsewhere; PxWeb host returned 403 here. Soft-skip. |
| 12 | GL | Greenland | Statistics Greenland NAXT1 reported reusable; Statbank returned 500 here. Soft-skip. |
| 13 | JP | Japan (register) | No open national surname frequency table on e-Stat located. Wikidata Japanese family-name items are included as **origin** / **name_language** only. |
| 14 | KR | South Korea (register) | SGIS last-name API requires an access token; not called. Only CC0 Wikipedia-common forms + sparse Wikidata language tags. |
| 15 | AL | Albania (register) | No redistributable national surname register harvested. Thin Wikipedia-common + Wikidata language tags exist (see `AL.json`) — **not** a register. Worked miss: [`selaj-surname-gap.md`](./selaj-surname-gap.md). |
| 16 | XK | Kosovo (register) | Same shape as AL: no national register; thin common-list crumbs (some XK rows look like given names). Soft-skip as register coverage. |

### Also soft-skipped

- **Wisdom Library `/names`:** no quotable redistributable licence for the names database (see Project doc `wisdomlib-names-assessment.md`). Not scraped.
- **Onomaverse global surname-frequency (CC BY 4.0):** aggregator with an etymology/`origin` text field; skipped to avoid unsourced etymology and unclear upstream mixing.
- **TheMap’s own frequency files (BE, DK, ES, FI, FR, GB-E&W, HR partial, IE, IT, NO, PL, SI, US 2000/2010):** deliberately **not** copied into this deliverable — the point is names TheMap does not already have.

## Caveats

1. **`found_in` ≠ “this family is from here.”** It means the string appears in an open list tied to that country/region.
2. **`origin` is Wikidata’s claim**, crowd-sourced, often thin. Prefer QIDs in the JSON over prose.
3. **`name_language` is especially weak as geography** (e.g. German → `DE`). Use it as a language index, not a migration fact.
4. **Switzerland** is the largest new national **found_in** harvest (BFS OPEN-BY). Counts are summed from commune rows with a local floor of 8.
5. **Taiwan** is almost entirely new to TheMap (Chinese-character surnames).
6. **Scotland** and **US 2020** add almost no new *strings* after exclusion, because TheMap already holds overlapping GB/US lists — recorded honestly.
7. **sigpwned** rows are short “most common” lists, useful for coverage breadth, not depth.

## Licence of this compilation

Each row inherits its source licence (see Sources). This markdown index is offered so the lists can be shared; when redistributing the CSV/JSON, keep source attribution for OPEN-BY / OGL / CC BY / CC BY-SA upstreams, and do not imply TheMap endorsement of Wikidata accuracy.

