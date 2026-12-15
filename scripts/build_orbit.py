#!/usr/bin/env python3
"""Assemble the Orbit page from its template and engine.

    python3 scripts/build_orbit.py OUT.html                # the invented sample family
    python3 scripts/build_orbit.py OUT.html DATA.json      # a real archive (see orbit_data.py)
    python3 scripts/build_orbit.py --shell OUT.html        # the page without data, for the Tree Canvas to fill in the browser
"""
import json, sys, pathlib
here = pathlib.Path(__file__).parent
tpl = (here / 'gt-template.html').read_text(encoding='utf-8')
eng = (here / 'gt-engine.js').read_text(encoding='utf-8')
data = ''
if sys.argv[1] == '--shell':   # the page with its engine and NO data: the Tree Canvas fills /*DATA*/ in the browser and shows it in an iframe
    out = tpl.replace('/*ENGINE*/', eng).replace('of an invented family history from 1745 to today', 'of your own family file, with every family the records connect shown as its own galaxy,')
    pathlib.Path(sys.argv[2]).write_text(out, encoding='utf-8'); print('wrote shell', sys.argv[2], len(out), 'bytes'); sys.exit(0)
if len(sys.argv) > 2:
    raw = json.dumps(json.load(open(sys.argv[2], encoding='utf-8')), ensure_ascii=False, separators=(',', ':'))
    data = 'window.GT_DATA=' + raw.replace('</', '<\\/') + ';'
out = tpl.replace('/*DATA*/', data).replace('/*ENGINE*/', eng)
if data:
    out = out.replace('of an invented family history from 1745 to today', 'of a real surname one-name study, with every family the records connect shown as its own galaxy,').replace('Every person is a star:', 'Every person is a star:')
pathlib.Path(sys.argv[1]).write_text(out, encoding='utf-8')
print('wrote', sys.argv[1], len(out), 'bytes', 'real data' if data else 'sample')
