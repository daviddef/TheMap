# Selaj — surname gap finding

**Verdict:** **Selaj** is a real Albanian-family-name spelling, concentrated in **Albania** (and secondarily **Kosovo**). It is missing from TheMap’s default-branch surname files and from the surname×country inventory **rows** because it sits in the blind spot where (1) the home country has **no redistributable national surname register** in the harvest, (2) **top-N / threshold** open lists stop above its rank, and (3) **Wikidata has no family-name item** (and even the known bearers lack `P734`).

**Inventory rows:** left **unchanged**. No redistributable Selaj frequency/`found_in`/`origin`/`name_language` row meeting inventory rules was found (see §4). This file documents the hunt so ingest agents do not invent one from Forebears/Acta/WisdomLib.

Checked: 2026-12-04 (Australia/Brisbane calendar date on the worker).

---

## 1. Where Selaj appears

| Spelling | Place / role | Source | Licence / use here | Attestation quality |
| --- | --- | --- | --- | --- |
| **Selaj** | Most prevalent in **Albania** (~338); highest density Albania; also **Kosovo** (~49); ~427 worldwide; thin diaspora (Greece, India, Montenegro, IT, GB, FR, CA, …) | [Forebears — Selaj](https://forebears.io/surnames/selaj) | **Citation only** — not scraped into inventory; no open dump used | **Strong geographic distribution** (commercial aggregator; treat counts as indicative, not a national open register) |
| **Selaj** | Albanian nationals: gymnast [Riselda Selaj](https://en.wikipedia.org/wiki/Riselda_Selaj) (Wikidata [Q26705042](https://www.wikidata.org/wiki/Q26705042), citizenship Albania); boxer Elsidita Selaj on Youth Olympics pages / Wikidata [Q110809595](https://www.wikidata.org/wiki/Q110809595) | Wikipedia / Wikidata person items | Wikipedia **CC BY-SA 4.0**; Wikidata **CC0** | **Strong that the string is used as an Albanian surname**; weak as a *register* (two athletes). Neither person item has `P734` (family name) filled |
| **Šelaj** | Rare Croatian surname (~20 people / 9 households; Kutina area); Acta lists Latin **Selaj** among alternate forms | [Acta Croatica — Šelaj](https://actacroatica.com/en/surname/%C5%A0elaj/) | **Cite only** — ToS forbids scraping/derivative dumps | Separate Balkan form; do **not** merge into Albanian Selaj without care |
| Selaj (etymology prose) | Claims Albanian *selë* “horse” | Wisdom Library `/names/selaj` | **Soft-skip** — no quotable redistributable licence (same soft-skip as elsewhere in this inventory) | Not used for etymology or inventory |

**Not found as:**

- Wikidata **family name** (`Q101352`): exact `rdfs:label` “Selaj” in en/sq/hr/de/it/fr/mul → **0 items** (QLever + WDQS). Wikidata search only hits places (*Selajambe*), given-name-like *Selajdin…*, etc.
- English Wiktionary lemma **Selaj** → missing page.
- [Appendix:Albanian surnames](https://en.wiktionary.org/wiki/Appendix:Albanian_surnames) (2011 census **top 200**) → **absent** (lowest listed ~1,813 bearers; Forebears ranks Selaj ~1,635th in Albania with hundreds of bearers — below that appendix).
- Wikipedia [Category:Albanian-language surnames](https://en.wikipedia.org/wiki/Category:Albanian-language_surnames) (~198 members) → **no Selaj** (nearby *Selimaj* only).
- Inventory CSV / `AL.json` / `XK.json` → **0** Selaj rows.
- TheMap GitHub code search `Selaj` on default branch → **0** (reconfirmed this run).

**Country / region of origin (best reading):** northern Albanian / Gheg onomastic zone (Albania; Kosovo diaspora). The **-aj** patronymic/clan-style ending is typical of northern Albania and Kosovo Albanian surnames (typology also noted on the Wiktionary Albanian surnames appendix). Forebears concentration: Tirana, Shkodër, Lezhë counties. Do **not** treat WisdomLib’s *selë* gloss as established etymology.

**Variants (attested or listed by third parties; not all same lineage):**

| Form | Notes |
| --- | --- |
| Selaj | Primary Albanian Latin spelling (this hunt) |
| Šelaj | Croatian Acta entry; Forebears “alternate form” of Selaj (calculated separately, ~18) |
| Shelaj / Selai / … | Appears in Acta’s loose “including” list for Šelaj — **low confidence** as true variants of Albanian Selaj |

---

## 2. Why TheMap missed it

TheMap’s frequency corpus is a **short list of Western/open national tables** (`data/frequencies/`: BE, DK, ES, FI, FR, GB, HR partial, IE, IT, NO, PL, SI, US, …) plus Wiktionary / origins / archive surname side files. **There is no Albania (or Kosovo) frequency file.** Albania is tier **D** in `docs/source-gap-report.json` (archive geography, not surnames — but consistent with thin AL coverage).

Even where TheMap *does* have open registers, Selaj would usually fail **thresholds**:

| Source shape | Floor | Why Selaj fails |
| --- | --- | --- |
| US Census-style | ≥100 (inventory’s 2020 cut; TheMap’s US tables similar) | Forebears: **1** in US |
| Scotland NRS most-common | ≥10 register events | Diaspora too thin |
| Swiss BFS commune rows | ≥8 in a commune | Not expected at that density |
| Croatia DZS | one-name lookup / no full open list | Šelaj ~20 nationally — and Albanian Selaj is not a Croatian register story |

So TheMap miss is not a folding bug: the string was never in an ingested file.

---

## 3. Why the inventory harvest missed it

Inventory sources that *could* have produced an AL/XK `found_in` or Wikidata `origin` / `name_language` row:

| Source | What AL/XK actually got | Why not Selaj |
| --- | --- | --- |
| **sigpwned-wikipedia-common** (CC0; Wikipedia “most common” snippets) | AL: 6 `found_in` names; XK: mostly **given names** misfiled as surnames from thin lists | Top-N only — Selaj nowhere near Wikipedia/common-list depth |
| **wikidata-family-names** (CC0 via QLever) | AL: ~30 `name_language` Albanian family-name QIDs (famous/structured names) | **No Q101352 item labelled Selaj**; Riselda/Elsidita lack `P734`, so person→surname harvest would not invent the family-name item either |
| **ch-bfs / tw-moi / gb-sct-nrs / us-census-2020** | Not AL | Thresholds + wrong countries |
| **Wiktionary Appendix:Albanian surnames** (CC BY-SA) | **Not harvested** into inventory | Even if added, top-200 still excludes Selaj |
| **Albanian INSTAT / civil registry / electoral-roll full tables** | **No national register in inventory**; AL looked “covered” by Wikipedia snippets | Mikerezi et al. 2013 used 2009 electors for research; **no redistributable full dump** used here. WisdomLib soft-skipped. Forebears citation-only |

**Dominant miss mechanism:** *rare-to-mid national surname in a country without an open register, below every top-N list we ingest, and absent from Wikidata’s family-name graph.*

Secondary: Albania/Kosovo were treated as “covered” by thin Wikipedia-common + sparse Wikidata language tags (**35** new AL surnames total), which hides the register-shaped hole.

---

## 4. Inventory append?

**No.** Nothing suitable to append under inventory rules:

- Forebears → citation OK for this gap doc; **not** a redistributable dump for `AL.json`.
- WisdomLib → soft-skip.
- Acta Croatica → ToS blocks scrape/derivative storage.
- Wikidata → no family-name entity to cite as `origin` / `name_language`.
- Wikipedia athlete pages → attest the string; they are **not** a surname×country register row in the harvest schema.

Do **not** invent a Selaj row in CSV/`AL.json`/`XK.json` or in `data/frequencies`. Document the gap here instead.

---

## 5. Pattern (class of surnames we systematically under-cover)

**Class:** Mid-frequency **Albanian (esp. -aj)** and similar Balkan surnames that are:

1. Common enough to be real family names in AL/XK (hundreds of bearers), but  
2. **Below** Wikipedia / Wiktionary / “popular names” top-N cuts, and  
3. **Absent** as Wikidata `family name` items (and often without `P734` on known people), and  
4. Homed in countries whose **national surname registers are soft-absent** from the redistributable harvest (AL, XK; same shape as the listed soft-skips for CZ/NL/SE/… but less visible because a few common-list crumbs exist).

Same geometry hits other under-registered Balkan/diaspora pockets whenever we only have top-N + Wikidata structured names.

**Not** primarily: script-folding (Selaj is plain Latin), TheMap exclusion of an already-held string, or CH ≥8 alone.

---

## 6. Smallest useful fix

Ordered by leverage vs cost:

1. **Mark AL + XK explicitly** in the inventory soft-skip / “no national register” table (done in `README.md` / `data.json`). Stops false confidence.
2. **Seed Wikidata:** create family-name item **Selaj** (`instance of` family name; Albanian language / country of origin as evidence allows) and set `P734` on Q26705042 / Q110809595. Next `wikidata-family-names` harvest then picks it up under inventory rules (**CC0**). Smallest *string-level* fix for this one name.
3. **Broader AL coverage (still open-licence):** ingest Wiktionary [Appendix:Albanian surnames](https://en.wiktionary.org/wiki/Appendix:Albanian_surnames) top-200 as `found_in` AL (CC BY-SA) — improves floor, **still misses Selaj**; pair with hunting an INSTAT/civil-registry open table or a licensed research supplement that goes past top-200.
4. **Do not:** scrape Forebears, WisdomLib, or Acta; do not lower US/CH/Scotland thresholds hoping to catch Albanian mid-frequency names (diaspora too thin).

---

## 7. Sources touched this hunt

- Forebears Selaj (cite): https://forebears.io/surnames/selaj  
- Wikipedia Riselda Selaj; Albania/Youth Olympics boxing pages (Elsidita Selaj)  
- Wikidata Q26705042, Q110809595; QLever + WDQS label / family-name checks  
- Wiktionary Appendix:Albanian surnames; missing lemma Selaj  
- Wikipedia Category:Albanian-language surnames (no Selaj)  
- Acta Croatica Šelaj (cite only)  
- This inventory package (`README.md`, `AL.json`, `XK.json`, CSV)  
- TheMap `data/frequencies/` (no AL); `docs/source-gap-report.json` AL tier D  
- Soft-skip: WisdomLib (see inventory README)
