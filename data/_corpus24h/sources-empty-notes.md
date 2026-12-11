# sources-empty: notes, 11 December 2026

Track: close the "countries with no source at all" gap (21 on `origin/main`: AF AQ BF BI CF EH ER GA GQ GS HM KG KM KP LA NE PF SS ST TD TF).
Method: web search to find candidates, then every URL below opened by me on 2026-12-11 (curl/urllib with the project User-Agent for status, WebFetch to read; PDFs
downloaded and read with pdftotext). Wikidata ids from the wbsearchentities / wbgetentities API, one query at a time, 2 s apart.

Outcome (measured by applying both patch files to a copy of providers.json and running `scripts/corpus_state.py`): countries with no source **21 -> 5**
(HM, KG, KP, ST, TF remain). Catalogue rows 2,802 -> 2,813 (11 new rows). 6 existing rows gain countries (patch file).

Two files carry the work:

- `providers-sources-empty.json`: 11 new rows.
- `providers-sources-empty-countries-patch.json`: for 6 existing rows, the countries to add and, per country, the page that shows it.
  Most of the gain is here: France's diplomatic archives (Nantes) publish a finding aid for each post, and those PDFs are the only
  checkable evidence for AF, BF, BI, CF, ER, GA, GQ, KM, LA, NE, TD. They are repatriated embassy, consulate and cooperation-mission files, not parish or civil
  registers; the Kabul and Niamey lists carry an "Etat civil" heading (consular civil-status files). The `why` says so.

## Warning for the coordinator: the unsurveyed-share ceiling

`data/_floors.json` has "Share of rows never surveyed" at 44 (tenths of a percent). With these 11 rows it is 47 (131 unsurveyed of 2,813) and `check-data.py`
adds exactly one FAIL: "47 is over its ceiling of 44". I did not guess an access class I could not read: 2 rows carry a read quotation (NYU: free; SPRI: onsite)
and 9 are `unsurveyed`. Either raise the ceiling for this push and say why, or survey those 9 (a person's job). Apart from that one line, check-data's
FAIL list is the same as on a clean main checkout (79 FAILs there too, all "site/public/*.json is not there", because a fresh worktree has no built data).

## Per country

- **AF Afghanistan.** Found: NYU Afghanistan Digital Library (row; free, public domain, 1871-1930 Afghan publications, search still pilot; publications not registers).
  CADN Kabul consular section 1957-1992 and embassy files 1939-1992 (patch). Not established: the National Archives of Afghanistan have no website I could find
  (Wikidata Q2860544 has no official site); no register index.
- **AQ Antarctica.** Found: BAS Club Database of Winterers (row; 1944-2020, name/base/year/job; whether it needs Club login not stated), SPRI Thomas H Manning Polar Archives
  (row; by appointment). Declined: bas.ac.uk archive page answered 202 with an AWS WAF challenge header (bot-check), not used.
- **BF Burkina Faso.** Found: CADN Ouagadougou cooperation mission 1960-1999 and embassy 1935-2000 (patch). Not established: archives.gov.bf (Wikidata's site for the national
  archives) answered 503 "Maintenance en cours"; a maintenance page is not a finding. Kaya colonial archives (British Library EAP462) are held by the national archive per
  search snippets, but eap.bl.uk is bot-challenged (see below).
- **BI Burundi.** Found: Belgian Africa Archives (existing row) cover Ruanda-Urundi 1885-1962, including etat civil, with a BUR "Residence de l'Urundi" series now at the Belgian
  State Archives; CADN Bujumbura cooperation mission 1990-1997 and a La Courneuve Burundi 1960-1965 inventory (patches). Not established: the Archives nationales du
  Burundi's own page; the British Library EAP684 inventory exists but eap.bl.uk is bot-challenged.
- **CF Central African Republic.** Found: CADN's Bangui administration archives (Oubangui-Chari, AEF) 1907-1960 (patch). Not established: any CAR-held archive site.
- **EH Western Sahara.** Found: AGA (Alcala de Henares) holds a Sahara Occidental 1902-1976 group (patch; read on the AGA's own fondos page). Not established: any Sahrawi-held archive.
- **ER Eritrea.** Found: CADN Asmara embassy 1990-1996 (patch). Not established: eritreanarchives.org (Wikidata's site for the Research and Documentation Center) shows a hosting
  "Account Suspended" page. Italian colonial records (Archivio storico diplomatico, esteri.it) sit behind a Radware bot-manager redirect, declined; note the existing row
  `it-archivio-storico-diplomatico-africa-italiana` points at that host.
- **GA Gabon.** Found: CADN Libreville embassy 1986-1994 and cooperation mission (patch); Defap library (row, Gabon tag rests on the Talagouga exhibition named on its home page).
  Not established: DGABD (national archives/library) has no site I found; press says its buildings are in poor condition.
- **GQ Equatorial Guinea.** Found: AGA Guinea Ecuatorial 1843-1968 fonds (patch), CADN Malabo embassy 1963-1983 and cooperation mission 1979-1995 (patch). Not established: any
  Malabo-held archive.
- **GS South Georgia.** Found: South Georgia Museum (row), Whalers' Memory Bank with its Roll Call (row). The Falkland Islands Jane Cameron National Archives has a "South Georgia
  whaling people" page per search results, but the URL answered 404 for me, so no patch was written.
- **HM Heard and McDonald Islands.** Nothing established. The Australian Antarctic Division's cultural-heritage page covers sealing relics and the 1947-55 Atlas Cove station
  but does not say where records are held; naa.gov.au answered 403 to the automated reader and was not pursued.
- **KG Kyrgyzstan.** Nothing established. archives.gov.kg has an expired/self-signed TLS certificate (Python, curl and WebFetch all refuse); nlkr.gov.kg answers only on plain
  http (the catalogue requires https); neb.kg (National Electronic Library) showed a counter of 0 documents. The Open List (ru.openlist.wiki, already in the catalogue for
  RU UA GE BY) says it covers repression victims "in the USSR" but nothing I read names Kyrgyzstan, so no patch.
- **KM Comoros.** Found: CNDRS Moroni, which houses the Archives Nationales (row; page names the archives only), CADN Moroni cooperation mission 1979-1998 (patch).
- **KP North Korea.** Nothing established. nkinfo.unikorea.go.kg ... correction: nkinfo.unikorea.go.kr (Ministry of Unification, Seoul) answers 200 but its pages arrive
  empty to a non-JavaScript reader, so nothing is claimed. NARA's Korean War page lists US casualty and POW records, not North Korean records.
- **LA Laos.** Found: Digital Library of Lao Manuscripts (row; texts, no person records), CADN Vientiane embassy 1982-1995, MAET 1949-1981, documentation 1907-1976 (patch).
  nationallibraryoflaos.org answered 200 with an empty page: nothing claimed.
- **NE Niger.** Found: CADN Niamey embassy 1950-1989 (patch; includes consular civil-status heading). Not established: the national archives' own site.
- **PF French Polynesia.** Found: Societe des Etudes Oceaniennes (row), and three patches: ANOM (Oceanie series, online inventory and civil-status registers, per an official
  Assemblee nationale answer; anom.archivesnationales.culture.gouv.fr and www.archivesnationales.culture.gouv.fr/anom did not answer from this machine, so the ANOM
  site itself is untested), the territorial archives service (archives.pf has a TLS certificate this machine rejects, so the existing row's page was not opened), and the
  Pacific Manuscripts Bureau's French Polynesia finding aid. Tahiti Heritage (tahitiheritage.pf) opened but is an "all rights reserved" encyclopaedia of sites, not records: not added.
- **SS South Sudan.** Found: Durham Sudan Archive (row), National Archive of South Sudan via the Rift Valley Institute project page (row; no archive website found).
- **ST Sao Tome and Principe.** Nothing established. ahstp.org (named by a country portal) does not resolve; the Arquivo Historico Ultramarino site (ahu.dglab.gov.pt) shows
  a "site in maintenance" page and its PDFs answered 503; digitarq.ahu.arquivos.pt redirects to Digitarq, which names no overseas holdings on its home page.
- **TD Chad.** Found: CADN Ndjamena cooperation mission 1960-1998 (patch). Not established: Archives nationales du Tchad site.
- **TF French Southern and Antarctic Lands.** Nothing established. taaf.fr opens and has a Documentation section but its pages do not say it holds archives or personnel lists.

## Declined / blocked (not worked around)

- eap.bl.uk (British Library Endangered Archives Programme): every page answered HTTP 202, empty, header `x-amzn-waf-action: challenge`. Declined; this removes the most
  obvious source for BI, BF, LA, ER, KG. Worth asking David whether a person may read it.
- bas.ac.uk: same 202 challenge.
- esteri.it: Radware bot-manager redirect (validate.perfdrive.com). Declined.
- naa.gov.au: 403 to the automated reader. Declined.
- Not bot-checks but not usable: archives.gov.bf (503 maintenance), eritreanarchives.org (suspended), archives.gov.kg (certificate), archives.pf (certificate), nlkr.gov.kg (http only),
  ahstp.org (no DNS), mafrome.org (Missionaries of Africa archives, TLS alert), anom.archivesnationales.culture.gouv.fr (no answer).

## What would be worth doing next

- A person-read of eap.bl.uk project pages (EAP684 Burundi, EAP462 Burkina Faso, EAP1319 Laos): real archive inventories for three of the five remaining thin countries.
- Missionaries of Africa (White Fathers) archives, Rome: search results say it holds regional series for Burkina Faso and Burundi, but its site would not complete TLS from here.
- ANOM's own pages for AEF/AOF/Comores/TAAF once its host answers; then HM, KG, KP, ST, TF can be retried.
