# Corpus push, 11 December 2026: the brief every agent reads first

David asked for a deep, sustained effort to grow the Atlas's corpus and close its gaps: volumes, sources, names, and the contact
numbers, addresses and reading rooms of the record-keepers, plus which areas each one serves. This file is the common brief. Your
own task is in the prompt that pointed you here.

## How the work is organised

- One **integration branch** (`corpus-24h`, in `.tmp/ra-wt/corpus-24h`) is merged by the coordinator into ONE or TWO pull requests.
  The earlier push made 78 stacked PRs and every push cancelled the previous build. Do not open a PR. Do not push to `main`.
- You work in **your own worktree and branch**, made from `origin/main`:
  `git worktree add -b corpus/<track> "<repo>/.tmp/ra-wt/<track>" origin/main`  (repo = `/Volumes/DJ - Crucial - 4TB-SSD/Claude Projects/Family Projects/Record Atlas`).
  Commit named files only (never `git add .`, `-A`, or `data/`), then `git push -u origin corpus/<track>`. Run all commands from your worktree.
- **You own the files your task names. Nothing else.** The shared files are NOT yours to edit: `data/providers.json`,
  `site/src/data/whats-new.json`, `data/places.json`, `data/_floors.json`, `data/contacts/sources.json` (see below), `data/collections.json`.
  Where your work needs a change to one of them, write it as a **patch file in your own folder** (shape given in your task) and say so
  in your report; the coordinator merges patches once, so nothing collides.
- `data/contacts/sources.json` is the one shared file you may add ONE entry to, for your own source, if your task is a contacts source.
- Do not run `npm run data` / `npm run build` (twenty minutes, and it rewrites `_place-history.json`). Use the scripts' own checks, `python3 scripts/check-data.py`
  where it is relevant and fast, and `node --test test/<your>.test.js` in `site/`. Add a fixture test for any adapter you write.

## Rules that hold for every track (they are the project's standing rules)

1. **Only positive evidence.** A silent page, a search with no result, a page that would not load: none of these is a finding. Record it in your
   report as "not established", never in a data row. "No contact held yet", never "none exists".
2. **Nothing about a person.** Organisations only: an archive, a parish office, a town hall, a cemetery company. Role mailboxes (info@, archiv@,
   matriky@, parrocchia@). No named person, no priest's, caretaker's, archivist's or genealogist's own address or number, nobody living,
   no given name in a name or surname catalogue row. If an address reads as a person, drop it.
3. **No bot-gate workarounds.** If a site blocks automated readers, shows a CAPTCHA/bot check, answers 403/429 to an honest client, or its
   robots.txt disallows the path, **stop on that source, record it as declined with the reason, move on.** Never spoof a browser, rotate
   addresses, or reach it by another route. A different, open source is fine.
4. **Be polite and identify yourself.** One request at a time per host, at least 1 s between requests (3 s for a small site), back off on 429/5xx.
   User-Agent exactly: `RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)`.
   No email address in any request, header or URL (the project's rule: the user's own details never go to outside services).
   Overpass: only the agent whose task says so may query it, one query at a time. WDQS (Wikidata): one query at a time, sleep 2 s between.
5. **Read the licence before you store anything**, on the source's own page, and write it down with the URL. Store only what the licence allows
   (CC0, CC-BY, ODbL (kept in its own files), national open-data licences, or facts an institution publishes about itself). Not used: Google
   Maps/Places, FamilySearch (its own rules: never harvest it here), Find a Grave and BillionGraves, anything behind a login, a paywall or a bot check.
6. **Every value carries its source** (a URL or a stable id) and a date read. Unverified stays labelled unverified.
7. **Verify by sampling.** Before you report, open **at least 20 random rows against the live source** and say how many matched. A harvest that
   was never spot-checked is not finished.
8. **A partial or failed harvest writes nothing** (write to a temp file, move into place after validation).
9. **Size.** Keep what you add under about 20 MB in git (gzip JSON, sorted keys, deterministic bytes). If more is worth having, stop and say so.
10. **Do not touch the user's other work.** Other sessions edit this repository. `git status` before every commit; leave files you did not touch alone.
11. **Names and places.** Surname, given-name and old-place-name spellings go through the Atlas's own tools and skills
    (`scripts/surname_variants.py`, `scripts/given_name_variants.py`, `scripts/place_names.py`; the `surname-variants` and `name-variants` skills), with evidence.
    **Typography is never a spelling; an accent is. `lead` is never a finding.** Do not keep a table of your own.
12. **Do not claim more than you did.** "Added locally", "pushed to a branch", "merged" and "live" are four different states. Say which.

## What to hand back (your final message, which the coordinator reads; keep it under 400 words)

- Branch name and the commit(s); files added/changed (paths).
- Numbers: rows/sources/names added, how many were new to the Atlas (not already held), by country if relevant.
- Verification: how many rows you spot-checked against the live source and how many matched. The licence for each source, with its URL.
- Declined or blocked sources and why. What is left that is worth doing, and roughly what it would cost.
- Any patch files for shared files (paths).

## Useful places in the repository

- `docs/contacts-plan.md`: the contacts framework and its rules. `scripts/contacts/core.py` (`make_row`, `write_source`, `check`), `harvest_osm.py` (a worked adapter).
- `data/providers.json` (2,802 sources), `data/countries.json`, `data/corpus-state.json`, `docs/corpus-state.md` (the measured gaps), `data/_floors.json` (ceilings that only come down).
- The `record-atlas-feedback` skill, section 2, says how a provider row is written (`access: "unsurveyed"` unless you verified what a visitor pays; add the Wikidata id if there is one).
- Python 3 is the language of the harvest scripts. No third-party installs (no pip install, no downloads of tools): standard library only.
