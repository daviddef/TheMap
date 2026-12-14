#!/usr/bin/env python3
"""Turn a family archive's tree.json (the Roots & Routes data: dead people only,
living people already withheld by the archive) into the small JSON the Gravity
Tree page reads. Nothing is added: a marriage year that is derived from the first
child's birth is flagged as such (yEst), and a cause of death is never guessed.

    python3 scripts/gravity_tree_data.py TREE.json OUT.json [--title T --sub S]
"""
import json, sys, collections, argparse

PALETTE = [[94,200,216],[240,168,96],[224,112,176],[154,140,255],[120,220,140],[255,210,120],[200,200,215],[160,170,190]]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--title', default='Gravity Tree'); ap.add_argument('--sub', default='')
    ap.add_argument('--host', default='')
    a = ap.parse_args()
    t = json.load(open(a.src, encoding='utf-8'))
    P = {p['id']: p for p in t['people']}

    pairs = collections.OrderedDict()
    for p in P.values():
        f, m = p['father'], p['mother']
        if f in P or m in P:
            pairs.setdefault((f if f in P else None, m if m in P else None), []).append(p['id'])
    # a father (or mother) known alone is the same household as his one full pair, when there is exactly one
    full_by = collections.defaultdict(list)
    for (f, m) in pairs:
        if f and m:
            full_by[('f', f)].append((f, m)); full_by[('m', m)].append((f, m))
    for (f, m) in list(pairs):
        if f and not m and len(full_by[('f', f)]) == 1:
            pairs[full_by[('f', f)][0]].extend(pairs.pop((f, m)))
        elif m and not f and len(full_by[('m', m)]) == 1:
            pairs[full_by[('m', m)][0]].extend(pairs.pop((f, m)))
    # spouses with no child recorded
    have = {frozenset(x for x in k if x) for k in pairs}
    for p in P.values():
        for s in p['spouse']:
            if s in P and frozenset([p['id'], s]) not in have:
                have.add(frozenset([p['id'], s]))
                pairs[(p['id'], s)] = []
    marriages = []; pm = {}
    for i, ((f, m), kids) in enumerate(pairs.items()):
        mid = 'm%d' % i
        A, B = (f, m) if f else (m, None)
        ky = [P[k]['by'] for k in kids]
        if ky: year = min(ky) - 1
        else:
            ys = [P[x]['by'] for x in (A, B) if x]
            year = max(ys) + 22
            dd = [P[x]['dy'] for x in (A, B) if x and P[x]['dy']]
            if dd: year = min(year, min(dd) - 1)
        places = collections.Counter(P[k]['bp'] for k in kids if P[k]['bp']) or collections.Counter([P[A]['bp']] if P[A]['bp'] else [])
        place = places.most_common(1)[0][0] if places else ''
        line = P[A]['line']
        marriages.append({'id': mid, 'a': A, 'b': B, 'year': year, 'yEst': True, 'place': place, 'hue': PALETTE[line % len(PALETTE)]})
        for k in kids: pm[k] = mid
    persons = []
    nulld = 0
    for p in P.values():
        d = p['dy']; eD = bool(p['dye'])
        if d is None: d = p['by'] + 80; eD = True; nulld += 1
        persons.append({'id': p['id'], 'name': (p['given'] + ' ' + p['sur']).strip(), 'sex': p['sex'], 'b': p['by'], 'd': d,
                        'ev': min(7, 1 + len(p.get('srcs') or [])), 'pm': pm.get(p['id']),
                        'eB': bool(p['bye']), 'eD': eD, 'place': p['bp'] or '', 'line': p['line'],
                        'href': p['page'], 'note': p.get('note') or '', 'occ': p.get('occ') or ''})
    out = {'title': a.title, 'sub': a.sub, 'host': a.host, 'persons': persons, 'marriages': marriages,
           'lines': [{'name': l['sur'], 'rgb': PALETTE[i % len(PALETTE)]} for i, l in enumerate(t['lines'])]}
    json.dump(out, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('persons', len(persons), 'marriages', len(marriages), 'with-no-death-recorded', nulld,
          'single-parent households', sum(1 for m in marriages if not m['b']))

if __name__ == '__main__':
    main()
