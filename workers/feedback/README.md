# Record Atlas feedback Worker

The "Was this what you wanted?" row under every answer in the map's Ask box. **Status: built and tested, not deployed.**

## What it keeps

One small object per press, in the R2 bucket `record-atlas-feedback`, under `fb/<date>/<time>-<random>.json`.

| Press | Kept |
|---|---|
| **Yes** | the kind of question (`sources`, `flag`, `ruler`, `oldname`, `same`, `surname`, `none`) and the time. Never the words. |
| **No**, then **Send** | the same, plus the question the visitor typed (300 characters at most) and an optional note (300 at most). Sent only when the visitor presses Send, under a line that says what goes. |

Never kept: IP address, browser, cookie, account. The address is used only for the rate limit (6 sends a minute, Cloudflare's own
limiter) and is not written anywhere. An email address, a link or a run of seven digits makes the Worker refuse the send.

## What it is for

The list of "No" questions is the evidence for the next answer to write. Each kind of question the Ask box handles today is a small
tested rule that reads a file the Atlas already publishes; this list says which rule is missing. A question no rule can answer is also
what would be sent to a bot, if one is ever built.

## Deploy it (David, in your own terminal)

Run these one at a time. The deploy token stays on your side; a session never holds it.

```bash
cd "/Volumes/DJ - Crucial - 4TB-SSD/Claude Projects/Family Projects/Record Atlas/workers/feedback"
```

```bash
npx wrangler@4 r2 bucket create record-atlas-feedback
```

```bash
npx wrangler@4 deploy --dry-run
```

```bash
npx wrangler@4 deploy
```

Set a key so only you can read the list (choose a long random string; paste it when asked; keep it in your password manager):

```bash
npx wrangler@4 secret put STATS_KEY
```

Check it answers, and that it refuses what it should:

```bash
curl -s https://feedback.recordatlas.org/v1/health
```

```bash
curl -s -X POST https://feedback.recordatlas.org/v1/feedback -H "Content-Type: application/json" -H "Origin: https://recordatlas.org" -d '{"ok":true,"intent":"flag"}'
```

## Requests: "Something you'd like to see, or a problem?"

The same Worker takes the request box (`site/public/js/request-box.js`): `POST /v1/feedback` with `{ "kind": "request", "text": "...", "page": "/read/" }`.
It is kept as `{ t, kind, text, page }` under `rq/<date>/<time>-<random>.json`: the words (600 characters at most) and the path of the page, never a query
or a `#fragment`. Anonymous like the rest, with the same refusal of an email address, a link or a long run of digits, and the same rate limit. There is
no reply address on purpose. The site's box asks `GET /v1/health` first and shows only when this Worker answers, so **the box stays hidden until you
deploy this Worker** (and until `feedback.recordatlas.org` points at it). `/privacy/` says what it keeps.

**Requests are public** (David, 18 Dec 2026): `GET /v1/requests` needs no key and lists the last 90 days, newest first, as `{ id, t, text, page, status }`
(cached for a minute; only the site's own origin may read it in a browser). The site shows it at `/requests/`, and the box says so before anyone sends.
Nothing about the sender is kept, so there is nothing to show but the words.

The owner's valve, with the key: hide a request, or say where it stands (`open`, `planned`, `done`). It never changes what was sent (the change is a
separate object under `rqm/`), and shows within a minute:

```bash
curl -s -X POST https://feedback.recordatlas.org/v1/moderate -H "Content-Type: application/json" -H "Origin: https://recordatlas.org" -H "X-Stats-Key: YOUR-KEY" -d '{"id":"2026-12-18/123523-ab12cd34","hidden":true}'
```

```bash
curl -s -X POST https://feedback.recordatlas.org/v1/moderate -H "Content-Type: application/json" -H "Origin: https://recordatlas.org" -H "X-Stats-Key: YOUR-KEY" -d '{"id":"2026-12-18/123523-ab12cd34","status":"done"}'
```

The owner's list with ids: the `requests` array in `GET /v1/summary` (hidden ones are marked), newest first.

## Read it

```bash
curl -s "https://feedback.recordatlas.org/v1/summary?days=7" -H "X-Stats-Key: YOUR-KEY"
```

Returns Yes and No totals by kind of question, and the "No" questions newest first. With no `STATS_KEY` set the route does not exist.

## If the rate limiter binding is refused

`wrangler.jsonc` uses the `ratelimits` binding. If `deploy --dry-run` rejects it, delete that one line: the Worker treats a missing
limiter as "no limit", and the size cap and the refusal of personal details still apply.
