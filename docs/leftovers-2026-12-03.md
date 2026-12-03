# Leftovers after waves 1–4 (3 December 2026)

## Rematch (blocked locally)

`scripts/match-fs-volumes.py` needs `data/fs-waypoints.json` (~1 GB, multi-day harvest). The release asset `harvest-data/fs-volumes-world.json.gz` already matches the committed promote/unplaced **run stamp** `2026-11-25T08:59:54-44850`, and already places Bessarabia / Tver governorates as areas. A new rematch waits on a waypoint harvest + re-upload of the world artefact — not on more area decisions in this checkout.

## Shipped in this leftover pass

| Gap | Change |
|---|---|
| Empty countries | **Cyprus** closed: State Archives (`cyprus-state-archives`), access **onsite**, quote from gov.cy Access to Records. Empty count **35 → 34**. |
| Survey | **Chile** national archives → **free** (SINAR digital platform quote). **Iceland** national archive → **free** (public access on the web and in the reading room). Unsurveyed share **513 → 512** tenths-%. |
| Dated names | **Gallignana** added for `gracisce` (1199–1947, Italian official), Wikipedia. Dated places **378 → 379**. |

## Still open

- 34 countries with no source (`data/_starter-gaps.json`); most have no https page that opens to this crawler.
- ~1,429 unsurveyed catalogue rows — each needs a person quote via `record-survey.py`.
- Unplaced FS names/volumes unchanged until the next waypoint rematch.
- Surname-register countries still 13.
