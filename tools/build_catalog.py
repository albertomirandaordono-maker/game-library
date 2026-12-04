"""Construye data/catalog.json (buscador de juegos de Switch) y añade imágenes
de la eShop a los juegos de Switch de data/games.json.

Fuente: blawar/titledb en GitHub (US.en.json y ES.es.json).
Uso:  python3 tools/build_catalog.py <carpeta con US.en.json y ES.es.json>
"""
import json, re, sys, unicodedata, difflib, os, ast

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', 'cache')
CDN = 'https://img-eshop.cdn.nintendo.net/i/'

# Títulos de la biblioteca que no casan solos con el nombre de la eShop
OVERRIDES = {
    'Doom (2016)': 'DOOM',
    'FIFA 23': 'EA SPORTS FIFA 23 Nintendo Switch™ Legacy Edition',
    'Starlink: Battle for Atlas': 'Starlink: Battle for Atlas™ Digital Edition',
    "Sid Meier's Civilization VI": 'Sid Meier’s Civilization VI',
    'Overcooked': 'Overcooked Special Edition',
    'Dragon Ball Xenoverse 2': 'DRAGON BALL XENOVERSE 2 for Nintendo Switch',
    'SteamWorld Heist': 'SteamWorld Heist: Ultimate Edition',
    'Detective Pikachu': None,
}


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = s.replace('&', 'and')
    s = re.sub(r'[^a-z0-9 ]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def h(url):
    return url[len(CDN):] if url and url.startswith(CDN) else url


def lst(v):
    if isinstance(v, list):
        return v
    try:
        return ast.literal_eval(v) if v and v != 'None' else []
    except Exception:
        return []


us = json.load(open(os.path.join(SRC, 'US.en.json')))
es = json.load(open(os.path.join(SRC, 'ES.es.json')))

# nsuId europeo por title id (sirve para precios eShop España)
es_by_id = {}
es_name = {}
for e in es.values():
    tid = e.get('id')
    if tid and e.get('nsuId') and str(e.get('isDemo')) != 'True':
        es_by_id.setdefault(tid, e['nsuId'])
        es_name.setdefault(tid, e.get('name'))

cat = []
for e in us.values():
    n = e.get('name')
    if not n or not e.get('iconUrl') or str(e.get('isDemo')) == 'True' or 'demo' in n.lower():
        continue
    cat.append(e)
cat.sort(key=lambda e: str(e.get('releaseDate') or '99999999'))

idx = {}
for e in cat:
    idx.setdefault(norm(e['name']), []).append(e)
exact = {e['name']: e for e in cat}
keys = list(idx)


def find(title):
    if title in OVERRIDES:
        o = OVERRIDES[title]
        return exact.get(o) if o else None
    n = norm(title)
    c = idx.get(n)
    if not c:
        m = sorted([k for k in keys if k.startswith(n + ' ')], key=len)
        if m:
            c = idx[m[0]]
    if not c:
        m = difflib.get_close_matches(n, keys, 1, 0.9)
        if m:
            c = idx[m[0]]
    return c[0] if c else None


def sw(e):
    d = {'ic': h(e.get('iconUrl')), 'bn': h(e.get('bannerUrl')),
         'ss': [h(u) for u in lst(e.get('screenshots'))[:4]], 'nu': e.get('nsuId')}
    if es_by_id.get(e.get('id')):
        d['ne'] = es_by_id[e['id']]
    return {k: v for k, v in d.items() if v}


games = json.load(open(os.path.join(ROOT, 'data', 'games.json')))
hit = 0
for g in games:
    if g['p'] not in ('NSW', 'NS2'):
        continue
    e = find(g['t'])
    if e:
        g['sw'] = sw(e)
        hit += 1
json.dump(games, open(os.path.join(ROOT, 'data', 'games.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('biblioteca enlazada con eShop:', hit)

# Catálogo compacto para el buscador: [nombre, fecha, icono, banner, nsu US, nsu ES, categorías, editor]
seen = set()
rows = []
for e in cat:
    key = (e['name'], e.get('id'))
    if key in seen:
        continue
    seen.add(key)
    cats = lst(e.get('category'))
    rows.append([e['name'], str(e.get('releaseDate') or ''), h(e.get('iconUrl')), h(e.get('bannerUrl')) or '',
                 e.get('nsuId') or 0, es_by_id.get(e.get('id'), 0), ','.join(cats[:3]),
                 (e.get('publisher') if e.get('publisher') not in (None, 'None') else '')])
json.dump(rows, open(os.path.join(ROOT, 'data', 'catalog.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('catálogo:', len(rows), 'juegos')
