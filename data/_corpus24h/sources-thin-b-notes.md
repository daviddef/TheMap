# sources-thin-b: notes, 11 December 2026

Track: countries with three or fewer sources, ISO codes M to Z (the A to L half is `sources-thin-a`). Method: candidate URLs from web search and from Wikidata
(wbsearchentities, one query at a time, 2 s apart), every page opened with a polite reader (robots.txt checked in code first, honest User-Agent, 2.5 s per host, no retry
of a block). Three region sub-agents worked the same way; every row's quotation was re-checked against the live page by `verify.py` (26 of 26 found).

Files: `providers-thin-b.json` (26 new rows, all with a surveyed access class and a quoted sentence), `providers-thin-b-countries-patch.json` (3 existing rows gain countries),
`scripts/apply-corpus24h-providers-thin-b.py` (idempotent; skips an id or host already in providers.json). Applying them leaves unsurveyed rows unchanged.

Weak spots to know: the Tonga, PNG, Uzbek, Tajik and Sierra Leone statistics rows are classed free because the pages publish aggregate results openly; their quotations
say "available/published", not "free". The PMB patch for PG rests on two photograph collections named on its page.

Declined or unusable hosts: qdl.qa (403), paclii.org / tribunal-electoral.gob.pa / nso.gov.mt / justice.gov.mt / sn4hr.org (Cloudflare check), eap.bl.uk (202 challenge),
sudanarchive.net and archives.gov.mo and sac.or.th (robots.txt disallows), natlib.govt.nz and naa.gov.au (bot gate), dopa.go.th (Incapsula), catholic.sg, spiritans.org,
nbs.gov.sc ("country blocked"), FamilySearch wiki (Imperva interstitial). TLS or DNS failures (not bypassed): nationalarchives.gov.mt, statistics.gov.rw, statistics.gov.sb,
ralsa.myculture.gov.rw, archives.gov.tl, nationalarchives.gov.np and others. Hijacked into spam: aapravasighat.org, national-library.govmu.org, rmigovernment.org.
Mahatma Gandhi Institute (Mauritius) serves one template for every URL: nothing readable.
