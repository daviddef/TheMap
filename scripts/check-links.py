#!/usr/bin/env python3
"""Re-test every provider link, and be honest about what a failure is.

This site's one claim about itself is that a directory which lies is worse than
no directory. Fifty-nine providers all say «checked 2026-09-16» and nothing in
the world will change that date by itself. Links rot, portals move, and free
things quietly become paid.

THE HARD PART IS NOT FETCHING, IT IS JUDGING, and the first cut of this got it
wrong twice over.

It used urllib, and urllib could not reach the General Register Office — which
answered 200 to curl in the same minute. A checker that reports a live site as
dead because of its own TLS negotiation will be ignored inside a month, and an
ignored checker is worse than none. It shells out to curl now.

And half the archives worth listing sit behind Cloudflare or Incapsula: the
Romanian national archive answers 503 to anything that is not a browser and the
Lithuanian one answers 403, while both are perfectly alive for the human this
map is written for. A challenge is recorded as a challenge.

So there are three kinds of bad news and only two of them are failures:

  dead          404 or 410 — the server is there and says the page is not
  server-error  5xx, twice, with no challenge behind it
  unverified    nothing came back at all. This is EVIDENCE ABOUT THE CHECKER
                as much as about the site, and it is reported separately so
                that a human can tell the difference.

    python3 scripts/check-links.py [--json out.json] [--quiet]

Exit codes: 0 every source answered or was only challenged; 1 something is really broken; 2 THE CHECKER CRASHED (it has never been allowed to
look like a clean run since 28 Dec 2026).
"""
import argparse, json, os, subprocess, sys, time

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(_ROOT)

# Honest about what it is. A link checker that disguises itself as Chrome is
# doing the thing this project refused to do when Matricula's robots.txt said no.
UA = ("RecordAtlasLinkCheck/1.0 (+https://github.com/daviddef/TheMap; "
      "weekly link check, one request per source)")

CHALLENGE = ("cloudflare", "incapsula", "_incapsula", "just a moment",
             "attention required", "checking your browser", "verifying your browser",
             "ddos-guard", "security verification", "cf-ray")


def probe(url, timeout=25):
    """curl, because it is the thing that actually works and it is on every
    runner. Follows redirects, prints the final status, and gives us a little
    of the body to look for a challenge in."""
    try:
        # BYTES, not text=True: a PDF, an image or a Latin-1 page is not UTF-8, and decoding it strictly raised UnicodeDecodeError around
        # provider 14 of 3,030 in every weekly run from 5 Oct to 21 Dec 2026, so the checker never got past the first dozen sources while
        # GitHub showed it green. A body we cannot read as text is still a body; it is decoded with errors="replace" below.
        r = subprocess.run(
            ["curl", "-sSL", "--max-time", str(timeout), "--compressed",
             "-A", UA, "-w", "\n__STATUS__%{http_code}", url],
            capture_output=True, timeout=timeout + 10)
    except subprocess.TimeoutExpired:
        return None, "", "timed out"
    except OSError as e:                                     # curl missing or not runnable: the checker's fault, said as such
        return None, "", f"could not run curl: {e}"[:120]
    out = (r.stdout or b"").decode("utf-8", errors="replace")
    status = None
    if "__STATUS__" in out:
        body, _, code = out.rpartition("__STATUS__")
        status = int(code.strip() or 0) or None
        out = body[-4000:]
    if not status:
        return None, "", ((r.stderr or b"").decode("utf-8", errors="replace") or "no response").strip()[:120]
    return status, out.lower(), None


def judge(status, body, err):
    if err or status is None:
        return "unverified", err or "no response"
    challenged = any(sig in body for sig in CHALLENGE)
    if 200 <= status < 400:
        return "ok", f"HTTP {status}"
    if status in (401, 403, 429) or (challenged and status >= 400):
        return "challenged", f"HTTP {status}" + (" — bot challenge" if challenged else " — refuses non-browsers")
    if status in (404, 410):
        return "dead", f"HTTP {status}"
    if status >= 500:
        return "server-error", f"HTTP {status}"
    return "odd", f"HTTP {status}"


ORDER = ["dead", "server-error", "odd", "unverified", "challenged", "ok"]
REAL_FAILURES = ("dead", "server-error", "odd")


def collections_check():
    """Are the 3,488 collection links still real?

    NOT BY FETCHING 3,488 URLS. Every one of them is
    familysearch.org/search/collection/<id>, and the id comes from
    FamilySearch's own catalogue — so the question «do these still exist» is
    answered by re-reading the catalogue ONCE and seeing which ids have gone.
    One public request replaces three and a half thousand, against a service
    that has already rate-limited this project for asking too often.
    """
    import urllib.request
    try:
        cols = json.load(open("data/collections.json"))["collections"]
    except FileNotFoundError:
        return None
    req = urllib.request.Request(
        "https://www.familysearch.org/search/orchestration/collectionListData",
        headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            live = {c["collectionId"] for c in json.loads(r.read().decode())["collectionList"]}
    except Exception as e:
        return {"error": f"{type(e).__name__}: {e}"}
    ours = {c["cc"] for c in cols}
    gone = sorted(ours - live)
    return {"ours": len(ours), "live": len(live), "gone": gone,
            "added": len(live - ours)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", default="")
    ap.add_argument("--quiet", action="store_true")
    ap.add_argument("--skip-collections", action="store_true")
    a = ap.parse_args()

    provs = json.load(open("data/providers.json"))["providers"]
    rows = []
    for p in provs:
        # ONE BAD SOURCE MUST NEVER END THE RUN. Whatever a single probe raises is that source's result («unverified»: the checker could
        # not tell), recorded and reported, and the next source is checked.
        try:
            verdict, detail = judge(*probe(p["url"]))
            if verdict in ("server-error", "unverified"):    # one retry, politely
                time.sleep(3)
                verdict, detail = judge(*probe(p["url"]))
        except Exception as e:                               # noqa: BLE001 - deliberately broad, see above
            verdict, detail = "unverified", f"checker error: {type(e).__name__}: {e}"[:140]
        rows.append({"id": p["id"], "name": p["name"], "url": p["url"],
                     "verdict": verdict, "detail": detail, "checked": p["checked"]})
        if not a.quiet and verdict != "challenged":
            print(f"  {verdict:13} {p['id']:18} {detail}")
        time.sleep(1)                                        # one a second, no more

    rows.sort(key=lambda r: ORDER.index(r["verdict"]))
    counts = {}
    for r in rows:
        counts[r["verdict"]] = counts.get(r["verdict"], 0) + 1
    print("\n" + " · ".join(f"{v}: {n}" for v, n in sorted(counts.items())))

    if a.json:
        json.dump({"checked": time.strftime("%Y-%m-%d"), "counts": counts, "rows": rows},
                  open(a.json, "w"), ensure_ascii=False, indent=1)

    col = None if a.skip_collections else collections_check()
    if col and not col.get("error"):
        print(f"\ncollections: {col['ours']} held, {len(col['gone'])} no longer in the "
              f"FamilySearch catalogue, {col['added']} in the catalogue we do not hold")
        for cc in col["gone"][:12]:
            title = next((c["title"] for c in json.load(open("data/collections.json"))["collections"]
                          if c["cc"] == cc), cc)
            print(f"  GONE  {cc}  {title[:64]}")
    elif col:
        print(f"\ncollections: could not check — {col['error']}")

    broken = [r for r in rows if r["verdict"] in REAL_FAILURES]
    unver = [r for r in rows if r["verdict"] == "unverified"]

    # A HUNDRED AND THIRTY IDENTICAL ROWS IS NOT A REPORT. Antenati's firewall
    # refuses every non-browser, so all 119 of its archives come back
    # «challenged» every single week — and a weekly report that is 130 lines of
    # the same known fact is one nobody finishes reading. Grouped by host, with
    # the ones carrying their own verification said once.
    ch = [r for r in rows if r["verdict"] == "challenged"]
    if ch:
        import collections as _c
        from urllib.parse import urlparse
        hosts = _c.Counter(urlparse(r["url"]).netloc for r in ch)
        print(f"\nchallenged by a firewall, which is not a fault ({len(ch)}):")
        for h, n in hosts.most_common(8):
            note = ""
            if n > 5:
                vp = [p for p in json.load(open("data/providers.json"))["providers"]
                      if urlparse(p["url"]).netloc == h and p.get("verified")]
                if vp:
                    note = f" — all {len(vp)} verified against that site's own sitemap"
            print(f"  {n:4}  {h}{note}")
        if len(hosts) > 8:
            print(f"  … and {len(hosts) - 8} more hosts")

    if col and col.get("gone"):
        print(f"\n{len(col['gone'])} collection(s) have left the catalogue and their links "
              f"on this map are now dead. Re-run scripts/harvest-familysearch.py.")
    if broken:
        print(f"\nBROKEN — the server answered and the page is not there ({len(broken)}):")
        for r in broken:
            print(f"  - {r['name']} — {r['url']} — {r['detail']}")
    if unver:
        print(f"\nCOULD NOT VERIFY ({len(unver)}) — nothing came back. This may be the "
              f"checker's own network rather than the site; check by hand before changing "
              f"anything:")
        for r in unver:
            print(f"  - {r['name']} — {r['url']} — {r['detail']}")

    # If nothing at all could be reached, the network is the story, not the sites.
    if len(unver) > len(rows) * 0.5:
        print("\nMore than half of everything was unreachable. That is this checker's "
              "network, not fifty archives going down at once. Nothing is being reported.")
        sys.exit(0)
    if not broken and not unver:
        print("every source answered")
    sys.exit(1 if broken else 0)


if __name__ == "__main__":
    # Say non-ASCII names (Zbirka, Archivio, Biblioteka...) on a runner whose locale is plain ASCII, instead of dying on the first one.
    for _s in (sys.stdout, sys.stderr):
        try:
            _s.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    try:
        main()
    except SystemExit:
        raise
    except BaseException:
        # A crash is not «no broken links». Exit 2 is the workflow's signal that the CHECKER failed, so the run goes red and says so.
        import traceback
        traceback.print_exc()
        print("\nTHE LINK CHECKER ITSELF CRASHED, so this run says nothing about the sources.")
        sys.exit(2)
