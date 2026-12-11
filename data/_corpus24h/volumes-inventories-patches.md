# Patches for shared files (volumes-inventories track)

Neither is applied. Each is for the coordinator to merge once.

## 1. site/src/pages/data.astro: name the Licence Ouverte (the licence gate fails without it)

`python3 scripts/check-data.py` reports: `licence 'Licence Ouverte v2.0' is on coverage-claims-cotes-darmor.json and is not named anywhere on /data/.`
Add this list item beside the other source notes (for example after the Open Archieven item, around line 376):

```html
      <li><b>Licence Ouverte v2.0</b> — the Archives départementales des
        Côtes-d'Armor's inventories of the registers they have online (parish
        registers, civil registers, census lists): for each commune, the years
        of each book, the kind of act, how many images it has and its
        shelfmark, read from the three CSV files the département publishes on
        data.gouv.fr. Free to reuse, including commercially, on condition that
        the source is named, which every row does. Inventories only: no image
        and no index. A commune with no row is not known to have no registers.</li>
```

## 2. data/_declined.json: the Riksarkivet entry (id `riksarkivet-se`) is superseded only if David says so

The entry says the site names this crawler. It is true of `sok.riksarkivet.se/robots.txt` (ClaudeBot, Claude-User, Claude-SearchBot `Disallow: /`). What it did not quote is the Archives' own terms for its APIs
(https://sok.riksarkivet.se/en/data-api/api/anvandarvillkor-api, updated 2022-04-04): inventories and structured metadata are CC0 1.0, no key is needed, OAI-PMH is offered for metadata harvesting. `data.riksarkivet.se` and `oai-pmh.riksarkivet.se` publish no robots.txt rules. This track did not overturn the decision: it wrote the adapter and stopped. If David lifts the decline, replace the entry's `verdict` with "taken through the documented open API (CC0), at one request a second" and keep `andTheOtherHostsDoNoTChangeIt` as the record of the earlier reading. If he does not, delete `scripts/harvest-riksarkivet-kyrkoarkiv.py` and its test cases.

## 3. site/src/data/whats-new.json (only after the claims file is merged)

One line: "Côtes-d'Armor: 437 communes' registers, with the years of each of 20,963 books, from the département's open data."
