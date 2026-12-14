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
    ap.add_argument('--atlas', default='', help='the archive roots page atlas-data.json (places, flags, regions)')
    ap.add_argument('--flag-eras', default='', help='the archive flag-eras.json (polity and dates for each flag)')
    a = ap.parse_args()
    t = json.load(open(a.src, encoding='utf-8'))
    P = {p['id']: p for p in t['people']}

    # The archive keeps one row per RECORD, so one person can appear twice (De Franceschi / Defranceschi,
    # same parents, same birth year). Show them once: same parents + same name (case, spaces and sch/ch~sk/k
    # folded) + same birth year. Only people with a known parent are merged. The archive is not changed.
    import re, unicodedata
    def fold(n):
        n = unicodedata.normalize('NFD', n); n = ''.join(c for c in n if not unicodedata.combining(c)).lower()
        return re.sub(r'[^a-z0-9]', '', n.replace('sch', 'sk').replace('ch', 'k').replace('ck', 'k'))
    canon = {i: i for i in P}
    for _ in range(6):
        groups = collections.defaultdict(list)
        for i, p in P.items():
            f, m = canon.get(p['father']) if p['father'] in P else None, canon.get(p['mother']) if p['mother'] in P else None
            if f or m:
                groups[(f, m, fold(p['given'] + p['sur']), p['by'])].append(i)
        changed = False
        for ids in groups.values():
            if len(ids) > 1:
                keep = max(ids, key=lambda i: (len(P[i].get('srcs') or []), -len(i)))
                for i in ids:
                    if canon[i] != keep: canon[i] = keep; changed = True
        # point everything that was merged into a merged person at the survivor
        for i in list(canon):
            while canon[canon[i]] != canon[i]: canon[i] = canon[canon[i]]
        if not changed: break
    merged_n = collections.Counter(canon.values())
    for i, c in canon.items():
        if i != c:
            P[c]['srcs'] = list(P[c].get('srcs') or []) + list(P[i].get('srcs') or [])
    for i in [i for i, c in canon.items() if i != c]: del P[i]
    for p in P.values():
        p['father'] = canon.get(p['father']) if p['father'] in canon else None
        p['mother'] = canon.get(p['mother']) if p['mother'] in canon else None
        p['spouse'] = sorted({canon[x] for x in p['spouse'] if x in canon and canon[x] != p['id']})
        p['_rec'] = merged_n[p['id']]
    print('merged duplicate records:', sum(1 for i, c in canon.items() if i != c), 'into', sum(1 for c in set(canon.values()) if merged_n[c] > 1), 'people')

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
                        'rec': p.get('_rec', 1), 'href': p['page'], 'note': p.get('note') or '', 'occ': p.get('occ') or ''})
    # Record Atlas flags and region names by place and year, the same rule the Roots & Routes page uses
    flags = {}
    if a.atlas:
        at = json.load(open(a.atlas, encoding='utf-8'))
        fe = json.load(open(a.flag_eras, encoding='utf-8')) if a.flag_eras else {}
        byname = {}
        for pl in at['places']:
            byname[pl['n']] = pl
            if pl.get('mp'): byname[pl['mp']] = pl
        def flag_at(pl, year):
            L = pl['fl']
            if not L: return None
            k = L[0][1]
            for fr, ix in L:
                if fr <= year: k = ix
                else: break
            return k
        def polity_at(pl, year):
            reg = pl.get('reg')
            if not reg or reg not in at['regions']: return ''
            es = at['regions'][reg]['eras']
            for e in es:
                if e[0] <= year < e[1]: return e[3]
            return es[-1][3] if year >= es[-1][1] else ''
        by_id = {p['id']: p for p in t['people']}
        for q in persons:
            src = P[q['id']]
            pb = byname.get(src['bp'] or ''); pd = byname.get(src['dp'] or '') or pb
            if pb:
                ix = flag_at(pb, src['by'])
                if ix is not None: q['fb'] = at['fid'][ix]; flags.setdefault(at['fid'][ix], ix)
                q['pb'] = polity_at(pb, src['by'])
            if pd and q['d'] is not None:
                ix = flag_at(pd, q['d'])
                if ix is not None and at['fid'][ix] != q.get('fb'):
                    q['fd'] = at['fid'][ix]; flags.setdefault(at['fid'][ix], ix)
                    q['pd'] = polity_at(pd, q['d'])
        flags = {fid: {'vb': at['flags'][ix][0], 'svg': at['flags'][ix][1],
                       'pol': (fe.get(fid) or {}).get('polity', ''), 'dates': (fe.get(fid) or {}).get('dates', '')}
                 for fid, ix in flags.items()}
    out = {'flags': flags, 'title': a.title, 'sub': a.sub, 'host': a.host, 'persons': persons, 'marriages': marriages,
           'lines': [{'name': l['sur'], 'rgb': PALETTE[i % len(PALETTE)]} for i, l in enumerate(t['lines'])]}
    json.dump(out, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('persons', len(persons), 'marriages', len(marriages), 'with-no-death-recorded', nulld,
          'single-parent households', sum(1 for m in marriages if not m['b']))

if __name__ == '__main__':
    main()
