# Record Atlas read API and remote MCP server

Answers questions about the Atlas's published data over plain web requests and over MCP, so other people's apps and AI assistants can
use it. **Status: phase 1 built and tested, not deployed.** It holds no database and no secret: it reads the files the site already
publishes (cached for an hour) and the reading-the-record cards bundled at deploy time. It cannot write anything.

## What it answers

| Request | Tool name (MCP) | Returns |
|---|---|---|
| `GET /v1/given-name/Joannes` | `atlas_given_name` | every spelling of the name across languages, each marked seen, lead or rule; an ambiguous name returns all candidates and `ambiguous: true` |
| `GET /v1/term?q=uxoris&record=baptism` | `atlas_term` | what a register word, abbreviation or ending means, with its sources |
| `GET /v1/date?text=die 30 7bris 1671` | `atlas_date` | the date, the working, and warnings |
| `GET /v1/place?q=Pisino&country=HR` | `atlas_place` | a place by any name it has been written under, with coordinates and its IANA time zone (today's). Exact names and listed other-names first, then prefixes; a name shared by several places returns all of them with `ambiguous: true`; never a closest guess |
| `GET /v1/providers?country=HR` | `atlas_providers` | archives and sites holding records, with access class and last-checked date |
| `GET /v1/find-place?q=Sandar&country=NO` | `atlas_find_place` | the Atlas's own place pages by name or other name, with the id; a namesake returns every candidate with `ambiguous: true` |
| `GET /v1/place-record/<id>` | `atlas_place_record` | what the Atlas holds for one place: books, FamilySearch collections reaching it by name, county or region (rank 0-2), sources held for the place itself (and, marked `district: true`, for its district), other names, official unit |
| `GET /v1/gap-check?places=["Cape Town","Bathurst"]` | `atlas_gap_check` | up to 25 place names, each `held`, `district-only`, `gap`, `ambiguous` or `unmatched`; place names only, never people |
| `GET /v1/place-name-at?place=Harare&year=1954` | `atlas_place_name_at` | what the place was called that year from the dated catalogue; undated names only as leads |
| `GET /v1/surname/Lerena` | `atlas_surname` | the catalogue's spellings with status, and look-alikes held to be different; not catalogued is not "no variants" |
| `GET /v1/news?q=Brisbane&country=AU&limit=2` | (REST only, not an MCP tool) | one or two recent headlines for a place from the Guardian Open Platform, cached 30 minutes: headline, section, Guardian link and date only, never article text, and only when the place's name is in the headline. Needs the Worker secret `GUARDIAN_API_KEY` (without it: 503 `unavailable`). Only the place name reaches the Guardian, from the Worker. A headline may be about a namesake; an empty list is "nothing found just now" |
| `GET /v1/context` | `atlas_context` | when the data was built and how to read eras |
| `GET /v1/health`, `GET /v1/tools` | | a liveness check, and the tool list with schemas |

Every answer says which file it came from and when that file was built. An empty answer is "not in the catalogue", never "does not
exist". There is no fuzzy fallback: a name that is not exact comes back as nothing, not as the closest match.

## Usage counts

`GET /v1/usage?days=30` (1 to 90) says how much the files and the API are used: calls and downloads per day, by kind of client (own pages, crawler or AI assistant, another website, a script, by hand), by call or file pattern, and by country. **Counts only**: no address, no question text, no user agent, no referrer, no cookie. The Atlas's own pages and `/research-receipts/*`, `/research-sessions.json` are not counted; health and the tool list are not counted. The tallies live in one Durable Object (`UsageCounter`, SQLite, kept 120 days) hosted by this Worker; the pages Worker (`workers/pages`) reaches it through a binding (`script_name: record-atlas-api`), so **deploy this Worker first**, then the pages Worker. The `/data/` page draws the numbers. If the binding is absent nothing is counted and every answer is unchanged.

## Using it from Claude or another MCP client

The MCP address is `https://api.recordatlas.org/mcp` (streamable HTTP, JSON replies, no login). In Claude: Settings, Connectors,
Add custom connector, and paste that address. It works as soon as it is deployed.

## Who may use it

- **Anyone, no key:** public data, read only. Cloudflare's rate limit (below) is the guard.
- **An app with a key (optional):** the app sends `X-Atlas-Key`. Keys name the app and, in a later step, get a bigger allowance. David
  makes them: pick a long random string, hash it, and put only the hash in the Worker's secret `APP_KEYS`, as
  `[{"name":"my-app","sha256":"<hex>"}]`. A key that is sent and wrong is refused (401); a missing key is fine.
- **Later (not built):** writes are proposals that only David approves (worklist row 98), and a person's allowance is tied to the
  same six-word identity as research sync (row 128), with no registration.

## Deploy (David, in your own terminal)

The token stays on your side; a session never holds it. Open this folder (`workers/api`) in your checkout.

```bash
read -s "CLOUDFLARE_API_TOKEN?Token: " && export CLOUDFLARE_API_TOKEN && echo
```

```bash
npx wrangler@4 deploy --dry-run
```

```bash
npx wrangler@4 deploy
```

```bash
curl -s https://api.recordatlas.org/v1/health
```

```bash
unset CLOUDFLARE_API_TOKEN
```

The dry run bundles the Worker and lists its settings without changing anything. A warning about `record-reader.js` being a
"CommonJS file in a module package" is expected and harmless: that file is a plain script shared with the website.

**Rate limit (dashboard, no token):** Security, WAF, Rate limiting rules, Create. Hostname equals `api.recordatlas.org`, 120 requests
per minute per IP, block for 10 minutes. (The free plan allows one rule; if the sync Worker's rule is already used, widen it to
match either hostname.)

## Run the tests

```bash
cd "/Volumes/DJ - Crucial - 4TB-SSD/Claude Projects/Family Projects/Record Atlas/site" && node --test test/api.test.js
```

They use small invented files and never touch the network.

## What comes next

Places and eras (`atlas_eras`: who held a place in a year, which provider holds those years), surnames and their variants,
what has been searched, and then the write proposals. The design for all of it is in `docs/atlas-mcp-plan.md`.

## Where it reads the published files from

From the R2 bucket `record-atlas-site` directly (binding `SITE`, read only), and from `SITE_ORIGIN` only for a file the bucket does not hold
(`src/loader.js`). A Worker's request to its own zone does not pass through the Worker that serves the site, so reading the site's own
address missed any file that exists only in R2 (timezones.json answered 404 here and 200 to the public). An error page is never cached or
returned as if it were a file. Tests: `node --test test/api-loader.test.js` in `site`.
