# Empty countries still blocked (3 December 2026)

After batches 2–8, **21** ISO countries in `data/countries.json` still have no catalogue source. This list is what was tried and why each remains empty. Positive evidence only: a row is added when an https page opens with a quotable access claim. Polar / uninhabited codes without an archive institution are noted as such.

| CC | Name | Tried / status |
|---|---|---|
| AF | Afghanistan | No institution website in world-archives / archives-wikidata harvests. |
| AQ | Antarctica | No civilian archive institution. |
| BF | Burkina Faso | `https://www.archives.gov.bf/` → **503 Maintenance**. |
| BI | Burundi | Former national-library domain now spam; no replacement https found. |
| CF | Central African Republic | No institution website found. |
| EH | Western Sahara | No institution website found. |
| ER | Eritrea | `eritreanarchives.org` unreachable / bot gate. |
| GA | Gabon | `dgabd.ga` answers **http only**; no working https. |
| GQ | Equatorial Guinea | `primatura.gq` / `gov.gq` unreachable (timeouts). |
| GS | South Georgia | No archive institution. |
| HM | Heard & McDonald Is. | Uninhabited; no institution. |
| KG | Kyrgyzstan | `archive.kg` **http only**; `digital.gov.kg` archive page **502**. |
| KM | Comoros | No working https institution page found. |
| KP | North Korea | GPSH / related hosts unreachable. |
| LA | Laos | National library page near-empty / not usable as a source. |
| NE | Niger | National archives host **http only**; population-ministry archives page is a secondary bureau, not used as the empty-country fill. |
| PF | French Polynesia | `archives.pf` unreachable from this environment (DNS/connect fail; earlier 500s). Content exists elsewhere but could not be opened here. |
| SS | South Sudan | `mcmnh.gov.ss` returns a bot wall (~23-byte body) despite public catalogue pages in search indexes. |
| ST | São Tomé and Príncipe | `ahstp.org` unreachable. |
| TD | Chad | `archives.gouv.td` **504** / connect fail here (search indexes show a free digital portal — retry later). |
| TF | French Southern & Antarctic Lands | No archive institution. |

## Not blocked forever

Retry candidates when the host answers: **TD**, **PF**, **SS**, **KG** (https), **BF** (after maintenance), **GA** (if https appears). Surname / survey work does not depend on clearing these.
