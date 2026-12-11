# Death notices, obituaries, burial and memorial sources: audit of the catalogue and of this track's additions

Track: corpus-24h `sources-death-notices`, 11 December 2026. Measured on origin/main (data/providers.json, 2813 rows) before this track's rows.

## What the catalogue already held

* Rows whose name or URL carries a death-notice, obituary, burial, cemetery, memorial, war-grave or gravestone word (list in the script below): **141**. Rows of kind `memorial`: **53**.
* Rows whose name or `what` text mentions: obituar... **60**, death notice **53**, funeral **52** (the figures in the task brief).
* Held well already: Australia (council and trust cemetery searches, Ryerson, Obituaries Australia), New Zealand councils (Auckland, Christchurch library, Dunedin, Hamilton, Palmerston North), the United States (Legacy, Find a Grave, interment.net, VA locator), the Commonwealth War Graves Commission and the Volksbund, Croatian and Slovenian osmrtnice sites, Italian Gruppo GNN/Piemme necrologie sites (Veneto), Vocento esquelas (Asturias, Cantabria, Castile), Latin American newspaper necrologicas.
* Thin or empty before this track: the regional-newspaper Traueranzeigen portals of Germany and Austria (two rows), the French regional-press carnet and avis de décès portals (two aggregators), Irish death notices and council graveyard databases (one row), UK council and trust burial searches outside Deceased Online (one council row), the Spanish Vocento esquelas outside Asturias, Cantabria and Castile, Italian QN and Gazzetta titles, Belgian, Polish, Serbian, Icelandic and Estonian cemetery or notice portals, and Canadian municipal cemetery searches.

## Per-country count (rows matching the words above, before; rows this track adds)

| Code | Country | Held before | Added |
|---|---|---|---|
| * | (all countries) | 4 | 0 |
| AD | Andorra | 1 | 0 |
| AR | Argentina | 1 | 1 |
| AT | Austria | 4 | 1 |
| AU | Australia | 24 | 5 |
| AW | Aruba | 1 | 0 |
| BB | Barbados | 1 | 0 |
| BD | Bangladesh | 2 | 0 |
| BE | Belgium | 3 | 1 |
| BM | Bermuda | 1 | 0 |
| BO | Bolivia | 1 | 0 |
| BR | Brazil | 4 | 0 |
| BS | Bahamas | 1 | 0 |
| BY | Belarus | 1 | 0 |
| CA | Canada | 8 | 1 |
| CI | Côte d'Ivoire | 2 | 0 |
| CL | Chile | 1 | 0 |
| CO | Colombia | 1 | 0 |
| CU | Cuba | 1 | 0 |
| DE | Germany | 5 | 37 |
| DK | Denmark | 2 | 0 |
| DO | Dominican Rep. | 2 | 0 |
| EE | Estonia | 0 | 2 |
| ES | Spain | 3 | 9 |
| FR | France | 7 | 18 |
| GB | United Kingdom | 8 | 15 |
| HR | Croatia | 5 | 0 |
| HU | Hungary | 1 | 0 |
| IE | Ireland | 5 | 5 |
| IL | Israel | 2 | 0 |
| IN | India | 3 | 0 |
| IS | Iceland | 0 | 1 |
| IT | Italy | 8 | 3 |
| JM | Jamaica | 1 | 0 |
| JP | Japan | 3 | 0 |
| LK | Sri Lanka | 2 | 0 |
| LT | Lithuania | 1 | 0 |
| LU | Luxembourg | 1 | 0 |
| MX | Mexico | 2 | 0 |
| NC | New Caledonia | 1 | 0 |
| NI | Nicaragua | 1 | 0 |
| NL | Netherlands | 1 | 2 |
| NZ | New Zealand | 10 | 8 |
| PK | Pakistan | 2 | 0 |
| PL | Poland | 1 | 1 |
| PR | Puerto Rico | 1 | 0 |
| PT | Portugal | 1 | 0 |
| RS | Serbia | 0 | 1 |
| RU | Russia | 1 | 0 |
| SE | Sweden | 1 | 0 |
| SI | Slovenia | 2 | 1 |
| SK | Slovakia | 1 | 0 |
| SZ | eSwatini | 1 | 0 |
| TR | Turkey | 1 | 0 |
| TT | Trinidad and Tobago | 1 | 0 |
| UA | Ukraine | 2 | 0 |
| US | United States of America | 11 | 6 |
| VE | Venezuela | 1 | 0 |
| ZA | South Africa | 6 | 0 |
| ZW | Zimbabwe | 2 | 0 |

## What this track adds

115 rows in data/_corpus24h/providers-death-notices.json, every one with a surveyed access class and the page quoted in `triageNote`/`surveyQuote` (the quote is checked by code against the page as fetched). Access mix: {'free': 103, 'index': 2, 'paid': 4, 'onsite': 1, 'mixed': 5}. Kinds: {'commercial': 63, 'memorial': 40, 'aggregator': 9, 'statistics': 1, 'index': 1, 'volunteer': 1}. No row is `unsurveyed`; the unsurveyed count does not rise.

The classes are read as follows. Where a page states a price or a free tier, the row says so ("Cost stated on the page"). Where it states nothing about cost, the row is `free` only if the notice list or search opened to an unauthenticated reader with no sign-in, fee or paywall wording on the pages read, and the row's `surveyNote` says "No cost is stated on the page". Rows that depend on the first reading are therefore the rows to re-survey first if a person walks them.

## Not added (and why)

* Robots.txt disallow or an access-denied answer to an honest client (declined, not worked around): todesanzeigenportal.ch, dekrantvantoen.nl, namibian.com.na, manchester.gov.uk burial search, tunbridgewells.gov.uk, swale.gov.uk, exeter.gov.uk, huttcity.govt.nz, upperhutt.govt.nz, selwyn.govt.nz, wellington.govt.nz, slektogdata.no, history.nebraska.gov, onlinelibrary.utah.gov, wisconsinhistory.org, yadvashem.org, dignitymemorial.com, everloved.com, obittree.com, tributearchive.com, roll-of-honour.com, cmentarzekomunalne.com.pl, sztetl.org.pl, dansnoscoeurs.fr, deces-en-france.fr, publico.pt, nation.africa, herald.co.zw, wort.lu, gva.be, nieuwsblad.be, standaard.be, jn.pt, dis-danmark.dk. The full log of every request is data/_corpus24h/death-notices-fetch-log.tsv.
* Did not answer or did not exist at the guessed address (not established): about 300 guessed hosts (many Italian, French and German newspaper sub-domains, Nordic and Baltic portals). A silent host is not a finding.
* Sites that are funeral directors, newspaper home pages with no notice section found, domain-parking pages, or services whose cost I could not read.
* Find a Grave and BillionGraves were already held; nothing was harvested from them.
