# The state of the corpus

Written by `scripts/corpus_state.py` from the data files in the repository. Each gap has a ceiling in `data/_floors.json`; the data check fails if a gap is bigger than its ceiling, so a gap can only be closed, never quietly reopened. A ceiling comes down with `--lower` after a verified gain.

| Measure | Now | Ceiling |
|---|--:|--:|
| Catalogue rows (sources) | 3,029 |  |
| Rows whose access has never been surveyed | 115 |  |
| Share of rows never surveyed (tenths of a percent) | 38 | 44 |
| Rows with no Wikidata id | 1,805 |  |
| Rows with no deep link | 1,845 |  |
| Countries | 237 |  |
| Countries with no source at all | 4 | 21 |
| Countries with three sources or fewer | 106 | 135 |
| FamilySearch book names with no place | 6,867 | 6,867 |
| FamilySearch volumes with no place (12 Nov figure) | 35,344 | 35,344 |
| Places with dated names | 1,442 |  |
| Surnames | 1,053,217 |  |
| Surnames with no recorded variant | 632,618 |  |
| Surnames with no country | 32,561 |  |
| Surname families (hand-built) | 174 |  |
| Given-name families | 1,081 |  |
| Given-name forms | 6,496 |  |
| Given-name forms that are only a lead | 4,983 | 4,983 |
| Given-name families with two forms or fewer | 652 | 652 |
| Countries with a published surname table | 15 |  |
| Unplaced names decided as areas (in fs-volumes-areas.json) | 372 |  |
| Volumes covered by those area decisions | 38,027 |  |
| Countries still empty after starter-card attempts | 34 |  |

The unplaced-volume figure is the one recorded in `data/fs-volumes-unplaced.json` (12 Nov 2026); the live world file is a release asset this script does not download.
