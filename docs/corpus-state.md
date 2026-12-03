# The state of the corpus

Written by `scripts/corpus_state.py` from the data files in the repository. Each gap has a ceiling in `data/_floors.json`; the data check fails if a gap is bigger than its ceiling, so a gap can only be closed, never quietly reopened. A ceiling comes down with `--lower` after a verified gain.

| Measure | Now | Ceiling |
|---|--:|--:|
| Catalogue rows (sources) | 2,802 |  |
| Rows whose access has never been surveyed | 1,304 |  |
| Share of rows never surveyed (tenths of a percent) | 465 | 465 |
| Rows with no Wikidata id | 1,610 |  |
| Rows with no deep link | 1,660 |  |
| Countries | 237 |  |
| Countries with no source at all | 21 | 21 |
| Countries with three sources or fewer | 135 | 135 |
| FamilySearch book names with no place | 6,867 | 6,867 |
| FamilySearch volumes with no place (12 Nov figure) | 35,344 | 35,344 |
| Places with dated names | 383 |  |
| Surname families (hand-built) | 172 |  |
| Given-name families | 1,079 |  |
| Given-name forms | 6,493 |  |
| Given-name forms that are only a lead | 4,983 | 4,983 |
| Given-name families with two forms or fewer | 650 | 650 |
| Countries with a published surname table | 14 |  |
| Unplaced names decided as areas (in fs-volumes-areas.json) | 372 |  |
| Volumes covered by those area decisions | 38,027 |  |
| Countries still empty after starter-card attempts | 34 |  |

The unplaced-volume figure is the one recorded in `data/fs-volumes-unplaced.json` (12 Nov 2026); the live world file is a release asset this script does not download.
