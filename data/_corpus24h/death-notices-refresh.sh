#!/bin/sh
# Fetch (politely, robots-checked) every quote source named in the spec files that is not yet in the local cache, then rebuild.
cd "$(dirname "$0")/../.." || exit 1
python3 - <<'PY' > .tmp/spec-urls.txt
import glob, hashlib, os
for f in sorted(glob.glob("data/_corpus24h/death-notices-spec/*.py")):
    ns = {}; exec(compile(open(f).read(), f, "exec"), ns)
    for r in ns["ROWS"]:
        u = r["qsrc"]
        if not os.path.exists(".tmp/death-notices-cache/" + hashlib.sha1(u.encode()).hexdigest() + ".txt"):
            print(u)
PY
sort -u .tmp/spec-urls.txt -o .tmp/spec-urls.txt
if [ -s .tmp/spec-urls.txt ]; then python3 data/_corpus24h/death-notices-fetch.py --n 50 --batch .tmp/spec-urls.txt > /dev/null 2>&1; fi
python3 data/_corpus24h/build-death-notices.py
