#!/usr/bin/env python3
"""Polite, robots-obeying page reader for the death-notices sources track (corpus-24h, 11 Dec 2026).

    python3 data/_corpus24h/death-notices-fetch.py URL [URL ...] [--n 3500] [--links]

For each URL, in order, one request at a time:
  1. fetch https://HOST/robots.txt ONCE per host (same honest User-Agent) and ask whether the path may be read;
     a disallowed path is NOT fetched and is logged as `robots-disallow`; a robots.txt that errors (5xx / no answer) also stops the host;
  2. wait at least 3 s since the last request to the same host (1 s is the floor in the brief; these are mostly small sites);
  3. fetch with the project's User-Agent (no e-mail address), 429/403 are logged and the host is left alone (no workaround);
  4. print the title, the meta description, the visible text (first --n characters) and every line that mentions money, a sign-in or "free".

Every request is appended to data/_corpus24h/death-notices-fetch-log.tsv (date, url, status or reason). Standard library only.
"""
import gzip, html, json, re, sys, time, urllib.error, urllib.parse, urllib.request, urllib.robotparser
from pathlib import Path

UA = "RecordAtlas/1.0 (+https://recordatlas.org; building a free map of where family-history records are kept)"
ROOT = Path(__file__).resolve().parent.parent.parent
LOG = ROOT / "data" / "_corpus24h" / "death-notices-fetch-log.tsv"
STATE = ROOT / ".tmp" / "death-notices-robots.json"  # per-host robots verdicts, local only
MIN_GAP = 3.0

_last = {}
_robots = {}
_blocked = set()

COST = re.compile(r"(free|gratis|gratuit|kostenlos|kostenfrei|g[ra]tuito|gratuita|ingyen|besplatn|bezpłatn|bezplatn|zdarma|gratis|ilmainen|"
                  r"[$€£]\s?\d|\d\s?(€|eur|usd|gbp|\$|£)|price|pricing|tarif|preis|prezzo|precio|cena|subscri|abonn|abbonam|suscrip|premium|"
                  r"log ?in|sign ?in|register|registr|anmeld|account|konto|compte|paywall|paid|pay |payment|fee|charge|cost|"
                  r"search|suche|recherche|ricerca|busca|zoek|søg|sök|szukaj|keres|pretra|iskanje)", re.I)


def log(url, what):
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%Y-%m-%d')}\t{url}\t{what}\n")


def raw_get(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=0.5", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read(1_500_000)
        if r.headers.get("Content-Encoding") == "gzip":
            body = gzip.decompress(body)
        ct = r.headers.get_content_charset() or "utf-8"
        return r.status, r.geturl(), body.decode(ct, "replace")


def wait(host):
    gap = time.time() - _last.get(host, 0)
    if gap < MIN_GAP:
        time.sleep(MIN_GAP - gap)
    _last[host] = time.time()


def robots_ok(url):
    p = urllib.parse.urlsplit(url)
    host = p.netloc
    if host in _blocked:
        return False, "host-stopped"
    if host not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        wait(host)
        ru = f"{p.scheme}://{host}/robots.txt"
        try:
            st, _, txt = raw_get(ru, 15)
            rp.parse(txt.splitlines())
            _robots[host] = rp
            log(ru, f"robots {st}")
        except urllib.error.HTTPError as e:
            if 400 <= e.code < 500 and e.code not in (401, 403, 429):
                rp.parse([])  # no robots.txt: nothing disallowed
                _robots[host] = rp
                log(ru, f"robots {e.code} (none)")
            else:
                _blocked.add(host)
                log(ru, f"robots {e.code} -> host left alone")
                return False, f"robots.txt answered {e.code}"
        except Exception as e:  # noqa: BLE001
            _blocked.add(host)
            log(ru, f"robots error {type(e).__name__} -> host left alone")
            return False, f"robots.txt unreachable ({type(e).__name__})"
    ok = _robots[host].can_fetch("RecordAtlas", url) and _robots[host].can_fetch(UA, url)
    return ok, ("" if ok else "robots-disallow")


def strip(h):
    h = re.sub(r"(?is)<(script|style|noscript|svg|template)\b.*?</\1>", " ", h)
    title = re.search(r"(?is)<title[^>]*>(.*?)</title>", h)
    meta = re.search(r'(?is)<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']', h)
    links = re.findall(r'(?is)<a\b[^>]*href=["\']([^"\'#][^"\']*)["\'][^>]*>(.*?)</a>', h)
    t = re.sub(r"(?is)<br\s*/?>|</(p|div|li|h\d|tr|section|article|footer|header|nav|ul|ol|table|form)>", "\n", h)
    t = re.sub(r"(?s)<[^>]+>", " ", t)
    t = html.unescape(t)
    t = "\n".join(re.sub(r"[ \t ]+", " ", l).strip() for l in t.splitlines())
    t = re.sub(r"\n{2,}", "\n", t).strip()
    return (html.unescape(title.group(1)).strip() if title else ""), (html.unescape(meta.group(1)).strip() if meta else ""), t, links


def read(url, n=3500, show_links=False, compact=False):
    out = []
    def print(*a):
        out.append(" ".join(str(x) for x in a))
    ok, why = robots_ok(url)
    if not ok:
        print(f"## {url}\n   NOT FETCHED: {why}\n")
        log(url, why)
        return "\n".join(out)
    host = urllib.parse.urlsplit(url).netloc
    wait(host)
    try:
        st, final, body = raw_get(url)
    except urllib.error.HTTPError as e:
        log(url, f"HTTP {e.code}")
        if e.code in (403, 429, 503):
            _blocked.add(host)
        print(f"## {url}\n   HTTP {e.code}{' -> host left alone' if e.code in (403,429,503) else ''}\n")
        return "\n".join(out)
    except Exception as e:  # noqa: BLE001
        log(url, f"error {type(e).__name__}")
        print(f"## {url}\n   ERROR {type(e).__name__}: {e}\n")
        return "\n".join(out)
    log(url, f"{st}")
    title, meta, text, links = strip(body)
    import hashlib
    cd = ROOT / ".tmp" / "death-notices-cache"
    cd.mkdir(parents=True, exist_ok=True)
    (cd / (hashlib.sha1(url.encode()).hexdigest() + ".txt")).write_text(url + "\n" + final + "\n" + title + "\n" + meta + "\n" + text, encoding="utf-8")
    print(f"## {url}  [{st}] -> {final}\nTITLE: {title}\nMETA: {meta}\nTEXT({len(text)} chars): {text[:n]}")
    hot = [l for l in text.splitlines() if COST.search(l) and len(l) < 300]
    if hot:
        print("COST/ACCESS LINES:")
        for l in hot[: (10 if compact else 40)]:
            print("  -", l)
    if show_links:
        seen = set()
        print("LINKS:")
        for href, lab in links:
            lab = re.sub(r"<[^>]+>", " ", lab)
            lab = re.sub(r"\s+", " ", html.unescape(lab)).strip()
            if lab and href not in seen and len(lab) < 80:
                seen.add(href)
                print("  *", lab, "->", urllib.parse.urljoin(final, href))
            if len(seen) > 60:
                break
    print()
    return "\n".join(out)


STRICT = re.compile(r"(\bfree\b|gratis|gratuit|kostenlos|kostenfrei|ingyen|besplatn|bezpłatn|bezplatn|zdarma|ilmainen|gratuito|gratuita|gratuitement|"
                    r"[$€£]\s?\d|\d\s?(€|eur\b|£|\$|usd|kr\b|zł|chf)|subscri|abonn|abbonam|suscrip|member|paywall|premium|\bfees?\b|charge|"
                    r"\bpay|log ?in to|sign ?in to|registration|registrier|anmeld|inscri|account|konto|compte|tarif|preis|prezzo|precio|cena|cost)", re.I)
FOLLOW = re.compile(r"(faq|haeufig|häufig|fragen|about|ueber|über|uber|propos|chi-siamo|quienes|pricing|prices|tarif|preis|kosten|price|conditions|cgu|cgv|terms|agb|help|aide|hilfe|ayuda|aiuto|search|suche|recherche|ricerca|busca|zoek|burial|grave|records|database|deceased|conditions|about-us)", re.I)


def probe(url, n=14):
    """Home page plus up to 3 same-host pages whose link or label looks like FAQ/pricing/about/search; prints only cost/access lines."""
    out = []
    first = read(url, 0, True, True)
    out.append(first.split("COST/ACCESS LINES:")[0].split("TEXT(")[0])
    out += ["     - " + l.strip() for l in first.split("TEXT(")[-1].split("COST/ACCESS LINES:")[0].splitlines()[:0]]
    if "NOT FETCHED" in first or "\n   HTTP" in first or "\n   ERROR" in first:
        return first
    host = urllib.parse.urlsplit(url).netloc
    cands = []
    for ln in first.splitlines():
        m = re.match(r"\s+\* (.*) -> (https?://\S+)", ln)
        if m and urllib.parse.urlsplit(m.group(2)).netloc == host and FOLLOW.search(m.group(1) + " " + m.group(2)):
            if m.group(2).split("#")[0].rstrip("/") != url.rstrip("/") and m.group(2) not in [c for c in cands]:
                cands.append(m.group(2))
    for c in cands[:3]:
        txt = read(c, 100000, False, False)
        lines = [l.strip() for l in txt.split("TEXT(")[-1].split("COST/ACCESS LINES:")[0].splitlines() if STRICT.search(l) and 8 < len(l.strip()) < 260]
        out.append("  >> " + c)
        for l in lines[:n]:
            out.append("     - " + l)
    return "\n".join(out)


def prose(url, n=1400):
    txt = read(url, 200000, False, True)
    if "NOT FETCHED" in txt.split("\n")[1:2][0:1].__str__() or "TEXT(" not in txt:
        return txt
    head = txt.split("TEXT(")[0]
    body = txt.split("TEXT(")[1].split("COST/ACCESS LINES:")[0]
    lines = [l.strip() for l in body.splitlines() if len(l.strip()) > 55]
    seen, keep = set(), []
    for l in lines:
        if l not in seen:
            seen.add(l); keep.append(l)
    return head.strip() + "\n" + " | ".join(keep)[:n] + "\n"


def sbatch(path, n):
    import concurrent.futures as cf
    urls = [l.strip() for l in Path(path).read_text().splitlines() if l.strip() and not l.startswith("#")]
    byhost = {}
    for u in urls:
        byhost.setdefault(urllib.parse.urlsplit(u).netloc, []).append(u)
    res = {}
    def work(host):
        for u in byhost[host]:
            res[u] = prose(u, n)
    with cf.ThreadPoolExecutor(12) as ex:
        list(ex.map(work, byhost))
    for u in urls:
        print(res.get(u, "## " + u + "  (no result)\n"))


def pbatch(path):
    import concurrent.futures as cf
    urls = [l.strip() for l in Path(path).read_text().splitlines() if l.strip() and not l.startswith("#")]
    byhost = {}
    for u in urls:
        byhost.setdefault(urllib.parse.urlsplit(u).netloc, []).append(u)
    res = {}
    def work(host):
        for u in byhost[host]:
            res[u] = probe(u)
    with cf.ThreadPoolExecutor(12) as ex:
        list(ex.map(work, byhost))
    for u in urls:
        print(res.get(u, "## " + u + "  (no result)\n"))


def batch(path, n, compact, links):
    import concurrent.futures as cf
    urls = [l.strip() for l in Path(path).read_text().splitlines() if l.strip() and not l.startswith("#")]
    byhost = {}
    for u in urls:
        byhost.setdefault(urllib.parse.urlsplit(u).netloc, []).append(u)
    res = {}
    def work(host):
        for u in byhost[host]:
            res[u] = read(u, n, links, compact)
    with cf.ThreadPoolExecutor(12) as ex:
        list(ex.map(work, byhost))
    for u in urls:
        print(res.get(u, "## " + u + "  (no result)\n"))


if __name__ == "__main__":
    args = sys.argv[1:]
    n = 3500
    links = False
    urls = []
    i = 0
    while i < len(args):
        if args[i] == "--n":
            n = int(args[i + 1]); i += 2; continue
        if args[i] == "--prose":
            sbatch(args[i + 1], n); sys.exit(0)
        if args[i] == "--probe":
            pbatch(args[i + 1]); sys.exit(0)
        if args[i] == "--batch":
            batch(args[i + 1], n, True, links); sys.exit(0)
        if args[i] == "--links":
            links = True; i += 1; continue
        urls.append(args[i]); i += 1
    for u in urls:
        print(read(u, n, links))
