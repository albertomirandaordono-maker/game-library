"""Actualización diaria (la ejecuta GitHub Actions, que sí tiene acceso a internet).

Hace cuatro cosas y escribe el resultado en data/:
  1. fx.json          tipos de cambio (BCE, vía frankfurter.app)
  2. dekudeals.json   juegos de tu wishlist pública de DekuDeals (si pusiste el enlace en Ajustes)
  3. prices.json      precios eShop oficiales (España y EE. UU.) + DekuDeals (ES, HK, US: tiendas, PS Store, mínimo histórico)
  5. music.json       bandas sonoras de Spotify (si hay clave SPOTIFY_ID / SPOTIFY_SECRET en los secretos)
  4. media.json       portadas (Steam, DekuDeals o Wikipedia) para juegos sin imagen y fotos de las consolas

Nada de esto es crítico: si una fuente falla, se registra en data/update_log.json y se sigue.
"""
import json, os, re, sys, time, html, urllib.request, urllib.parse, io, traceback
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, 'data', *p)
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
WIKI_UA = 'MiLudotecaBot/1.0 (https://github.com/albertomirandaordono-maker/game-library)'
LOG = {'started': datetime.now(timezone.utc).isoformat(), 'errors': [], 'notes': []}


def get(url, ua=UA, tries=3, as_json=False):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': ua, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'})
            with urllib.request.urlopen(req, timeout=30) as r:
                b = r.read()
                return json.loads(b) if as_json else b.decode('utf-8', 'replace')
        except Exception as e:
            if i == tries - 1:
                LOG['errors'].append(f'{url[:120]}: {e}')
                return None
            time.sleep(5 + i * 10)


def load(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return default


def dump(path, obj):
    with open(path, 'w') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))


# ---------------------------------------------------------------- 1. tipos de cambio
def update_fx():
    d = get('https://api.frankfurter.app/latest?from=EUR&to=USD,HKD,CNY,GBP,JPY', as_json=True)
    if d and d.get('rates'):
        dump(D('fx.json'), {'base': 'EUR', 'date': d.get('date'), 'rates': {'EUR': 1, **d['rates']}})
        LOG['notes'].append(f"fx {d.get('date')}")


# ---------------------------------------------------------------- utilidades DekuDeals
PRICE_RE = re.compile(r'(HK\$|US\$|\$|€|£|¥)\s?(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?)|(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?)\s?€')
CUR = {'HK$': 'HKD', 'US$': 'USD', '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY'}
REGION_CUR = {'es': 'EUR', 'hk': 'HKD', 'us': 'USD'}


def num(s):
    s = s.replace(' ', '').replace(' ', '')
    if ',' in s and '.' in s:
        s = s.replace('.', '').replace(',', '.') if s.rfind(',') > s.rfind('.') else s.replace(',', '')
    elif ',' in s:
        s = s.replace(',', '.') if len(s.split(',')[-1]) <= 2 else s.replace(',', '')
    try:
        return float(s)
    except ValueError:
        return None


def prices_in(text):
    out = []
    for m in PRICE_RE.finditer(text):
        v = num(m.group(2) or m.group(3))
        if v is not None:
            out.append(v)
    return out


def text_segments(h):
    h = re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</\1>', ' ', h)
    h = re.sub(r'(?i)<img[^>]*\balt=[\'"]([^\'"]+)[\'"][^>]*>', lambda m: '\n[[' + m.group(1) + ']]\n', h)
    h = re.sub(r'(?i)<br\s*/?>|</(td|tr|div|li|p|h\d|span|a|th)>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    return [re.sub(r'\s+', ' ', s).strip() for s in t.split('\n') if s.strip()]


STORES = ['Nintendo eShop', 'PlayStation Store', 'Amazon', 'Best Buy', 'Walmart', 'Target', 'GameStop', 'GAME', 'MediaMarkt',
          'Fnac', 'El Corte Inglés', 'Carrefour', 'Xtralife', 'Play-Asia', 'Steam', 'Xbox', 'Microsoft Store', 'Gamestop', 'Toys']


def parse_item(h, region):
    """Saca de una ficha de DekuDeals: precio actual, mínimo histórico, tiendas, Metacritic, HLTB, imagen y fecha."""
    out = {'cur': REGION_CUR[region]}
    m = re.search(r'<meta[^>]+property=[\'"]og:image[\'"][^>]*content=[\'"]([^\'"]+)', h) or \
        re.search(r'<meta[^>]+content=[\'"]([^\'"]+)[\'"][^>]*property=[\'"]og:image', h)
    if m:
        out['img'] = m.group(1)
    m = re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S)
    if m:
        out['t'] = html.unescape(re.sub(r'<[^>]+>|\s+', ' ', m.group(1))).strip()
    segs = text_segments(h)
    stores = []
    try:
        a = segs.index('Current prices')
        b = next(i for i in range(a, len(segs)) if segs[i].startswith('As of') or segs[i] == 'Price history')
    except (ValueError, StopIteration):
        a = b = 0
    store = plat = ty = None
    for seg in segs[a + 1:b]:
        if seg.startswith('[[') and seg.endswith(']]'):
            store = seg[2:-2].strip()
            continue
        if re.fullmatch(r'(Switch 2|Switch|PS4|PS5|PlayStation 4|PlayStation 5|Xbox.*|Steam|PC)', seg):
            plat = seg
            continue
        if seg in ('Digital', 'Physical'):
            ty = seg
            continue
        ps = prices_in(seg)
        if ps and plat:
            st = store
            if not st or re.search(r'(?i)logo|image', st):
                st = ('Nintendo eShop' if 'Switch' in plat else 'PlayStation Store' if 'PS' in plat or 'PlayStation' in plat else plat) if ty == 'Digital' else 'Tienda física'
            stores.append([st, ps[0], 'Físico' if ty == 'Physical' else 'Digital', plat] + ([ps[1]] if len(ps) > 1 and ps[1] > ps[0] else []))
            store = None
    seen, uniq = set(), []
    for x in stores:
        k = (x[0], x[2], x[3])
        if k not in seen:
            seen.add(k)
            uniq.append(x)
    out['stores'] = uniq[:10]
    # mínimo histórico: «All time low» seguido de etiquetas (Digital/Physical) y sus precios
    try:
        i = segs.index('All time low')
        labels, vals = [], []
        for seg in segs[i + 1:i + 12]:
            if seg in ('Digital', 'Physical'):
                labels.append(seg)
            elif prices_in(seg):
                vals.append(prices_in(seg)[0])
            elif vals:
                break
        lows = dict(zip(labels, vals))
        if lows:
            out['low'] = min(lows.values())
            if 'Digital' in lows:
                out['low_d'] = lows['Digital']
            if 'Physical' in lows:
                out['low_p'] = lows['Physical']
    except ValueError:
        pass
    full = '\n'.join(segs)
    m = None if 'low' in out else re.search(r'(?i)(lowest|historical low|mínimo|precio más bajo)[^\n]{0,80}\n?[^\n]{0,60}', full)
    if m:
        ps = prices_in(m.group(0))
        if ps:
            out['low'] = min(ps)
    if 'low' not in out:
        m = re.search(r'(?i)"lowest_price"\s*:\s*"?([\d.]+)', h)
        if m:
            out['low'] = float(m.group(1))
    m = re.search(r'(?is)metacritic[^<]{0,40}</[^>]+>\s*(?:<[^>]+>\s*)*(\d{2,3})\b', h) or re.search(r'(?i)metacritic\D{0,30}(\d{2,3})\b', full)
    if m and 20 <= int(m.group(1)) <= 100:
        out['mc'] = int(m.group(1))
    m = re.search(r'(?i)main story[^\d]{0,20}(\d+(?:[.,]\d)?|\d+½)\s*h', full) or re.search(r'(?i)how long to beat[^\d]{0,60}(\d+(?:[.,]\d)?)', full)
    if m:
        out['hltb'] = num(m.group(1).replace('½', '.5'))
    m = re.search(r'(?i)release date\s*:?\s*\n?\s*([A-Za-z]{3,9}\.? \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2})', full)
    if m:
        for fmt in ('%B %d, %Y', '%b %d, %Y', '%b. %d, %Y', '%Y-%m-%d'):
            try:
                out['rel'] = datetime.strptime(m.group(1), fmt).strftime('%Y%m%d')
                break
            except ValueError:
                pass
    eshop = [s for s in uniq if s[2] == 'Digital']
    if uniq:
        out['now'] = min(s[1] for s in uniq)
    if eshop:
        out['now_digital'] = min(s[1] for s in eshop)
    return out


def deku_search(title):
    h = get('https://www.dekudeals.com/search?q=' + urllib.parse.quote(title))
    if not h:
        return None
    if not os.path.exists(D('debug_search.txt')):
        with open(D('debug_search.txt'), 'w') as f:
            f.write(h[:400000])
    slugs = list(dict.fromkeys(re.findall(r'href=[\'"](?:https?://www\.dekudeals\.com)?/items/([^\'"?#/]+)', h)))
    if not slugs:
        return None
    import difflib
    want = re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-')
    return max(slugs[:30], key=lambda s: difflib.SequenceMatcher(None, want, s).ratio())


def deku_wishlist(url):
    items, seen = [], set()
    for page in range(1, 11):
        h = get(url + ('&' if '?' in url else '?') + f'page={page}')
        if not h:
            break
        found = 0
        for m in re.finditer(r'<a[^>]+href=[\'"](?:https?://www\.dekudeals\.com)?/items/([^\'"?#/]+)[\'"][^>]*>(.*?)</a>', h, re.S):
            slug, inner = m.group(1), m.group(2)
            if slug in seen:
                continue
            t = html.unescape(re.sub(r'<[^>]+>|\s+', ' ', inner)).strip()
            alt = re.search(r'alt=[\'"]([^\'"]+)', inner)
            src = re.search(r'src=[\'"]([^\'"]+)', inner)
            if not t and alt:
                t = html.unescape(alt.group(1))
            if not t:
                continue
            seen.add(slug)
            found += 1
            items.append({'slug': slug, 't': t, 'img': src.group(1) if src else None, 'p': 'PS5' if '-ps5' in slug or 'playstation' in slug else 'NSW'})
        if not found:
            break
        time.sleep(1.5)
    return items


# ---------------------------------------------------------------- 3. precios
def eshop_prices(country, lang, ids):
    out = {}
    ids = [str(i) for i in ids if i]
    for k in range(0, len(ids), 50):
        d = get(f'https://api.ec.nintendo.com/v1/price?country={country}&lang={lang}&ids=' + ','.join(ids[k:k + 50]), as_json=True)
        for p in (d or {}).get('prices', []):
            reg = p.get('regular_price') or {}
            dis = p.get('discount_price') or {}
            if not reg:
                continue
            out[str(p['title_id'])] = {'reg': float(reg['raw_value']), 'now': float(dis.get('raw_value', reg['raw_value'])),
                                       'cur': reg.get('currency'), 'end': dis.get('end_datetime')}
    return out


def update_prices(user, deku):
    wish = list(user.get('wish', []))
    for d in deku or []:
        if not any(w.get('dd') == d['slug'] for w in wish):
            wish.append({'id': 'dd:' + d['slug'], 't': d['t'], 'dd': d['slug'], 'p': d.get('p', 'NSW')})
    prev = load(D('prices.json'), {'items': {}})
    items = {}
    us = eshop_prices('US', 'en', [w.get('nu') for w in wish])
    es = eshop_prices('ES', 'es', [w.get('ne') for w in wish])
    LOG['notes'].append(f'eshop US {len(us)} · ES {len(es)} precios')
    debug_done = False
    for w in wish:
        it = {'eshop': {}, 'deku': {}}
        if w.get('nu') and str(w['nu']) in us:
            it['eshop']['US'] = us[str(w['nu'])]
        if w.get('ne') and str(w['ne']) in es:
            it['eshop']['ES'] = es[str(w['ne'])]
        slug = w.get('dd') or (prev['items'].get(w['id'], {}).get('slug'))
        if not slug:
            slug = deku_search(w['t'])
            time.sleep(1.5)
        if slug:
            it['slug'] = slug
            for region in ('es', 'us'):
                h = get(f'https://www.dekudeals.com/items/{slug}?country={region}')
                time.sleep(1.5)
                if not h:
                    continue
                if not debug_done:
                    # guarda un trozo de la primera ficha para poder ajustar el lector si DekuDeals cambia su web
                    with open(D('debug_dekudeals.txt'), 'w') as f:
                        f.write('\n'.join(text_segments(h))[:40000])
                    debug_done = True
                try:
                    it['deku'][region] = parse_item(h, region)
                except Exception as e:
                    LOG['errors'].append(f'parse {slug} {region}: {e}')
        # conserva el mínimo histórico observado por nosotros mismos
        old = prev['items'].get(w['id'], {})
        seen_low = old.get('seen_low')
        for region, d in it['deku'].items():
            v = d.get('now_digital') or d.get('now')
            if v is not None:
                e = v / (load(D('fx.json'), {}).get('rates', {}).get(d['cur'], 1) or 1)
                seen_low = min(seen_low, e) if seen_low else e
        for r, e in it['eshop'].items():
            v = e['now'] / (load(D('fx.json'), {}).get('rates', {}).get(e['cur'], 1) or 1)
            seen_low = min(seen_low, v) if seen_low else v
        if seen_low:
            it['seen_low'] = round(seen_low, 2)
        items[w['id']] = it
    dump(D('prices.json'), {'updated': datetime.now(timezone.utc).isoformat(), 'items': items})
    LOG['notes'].append(f'precios de {len(items)} juegos')


# ---------------------------------------------------------------- 4. imágenes
CONSOLE_ARTICLES = {
    'NES': 'Nintendo Entertainment System', 'GB': 'Game Boy', 'GBC': 'Game Boy Color', 'DOS': 'IBM Personal Computer',
    'SNES': 'Super Nintendo Entertainment System', 'N64': 'Nintendo 64', 'WIN': 'Windows 98', 'PS2': 'PlayStation 2',
    'PSP': 'PlayStation Portable', 'DS': 'Nintendo DS', 'WII': 'Wii', 'WIIU': 'Wii U', 'PS4': 'PlayStation 4',
    'NSW': 'Nintendo Switch', 'NS2': 'Nintendo Switch 2', 'PS5': 'PlayStation 5'}
WIKI = 'https://en.wikipedia.org/w/api.php?format=json&action=query&prop=pageimages&piprop=thumbnail&pithumbsize=640&redirects=1&'


def wiki_thumb(title=None, search=None):
    q = ('titles=' + urllib.parse.quote(title)) if title else ('generator=search&gsrlimit=1&gsrsearch=' + urllib.parse.quote(search))
    d = get(WIKI + q, ua=WIKI_UA, as_json=True)
    for p in ((d or {}).get('query') or {}).get('pages', {}).values():
        t = p.get('thumbnail')
        if t:
            return t['source']
    return None


def save_img(url, path, w):
    try:
        from PIL import Image
        req = urllib.request.Request(url, headers={'User-Agent': WIKI_UA})
        b = urllib.request.urlopen(req, timeout=30).read()
        im = Image.open(io.BytesIO(b))
        if path.endswith('.png'):
            im = im.convert('RGBA')
        else:
            im = im.convert('RGBA')
            bg = Image.new('RGBA', im.size, (255, 255, 255, 255))
            im = Image.alpha_composite(bg, im).convert('RGB')
        if im.width > w:
            im = im.resize((w, round(im.height * w / im.width)))
        im.save(os.path.join(ROOT, path), quality=82)
        return True
    except Exception as e:
        LOG['errors'].append(f'img {url[:80]}: {e}')
        return False


def similar(a, b):
    import difflib
    n = lambda x: re.sub(r'[^a-z0-9]+', ' ', x.lower().replace('&', 'and')).strip()
    return difflib.SequenceMatcher(None, n(a), n(b)).ratio()


EDITION = re.compile(r'^(remaster(ed)?|definitive(edition)?|goty|gameoftheyear(edition)?|complete(edition)?|enhanced(edition)?|hd|'
                     r'deluxe(edition)?|ultimate(edition)?|special(edition)?|anniversary(edition)?|legendary(edition)?|nintendoswitch(edition)?|ps4|ps5)?$')


def same_game(a, b):
    """Mismo juego: nombres iguales salvo una coletilla de edición (evita «StarCraft» → «Star Crafter»)."""
    c = lambda x: re.sub(r'[^a-z0-9]+', '', x.lower().replace('&', 'and'))
    a, b = c(a), c(b)
    if not a or not b:
        return False
    if len(a) > len(b):
        a, b = b, a
    return b.startswith(a) and bool(EDITION.match(b[len(a):]))


def steam_cover(t):
    """Carátula vertical de Steam (600x900) si el juego está en Steam con un nombre parecido."""
    d = get('https://store.steampowered.com/api/storesearch/?l=spanish&cc=es&term=' + urllib.parse.quote(t), as_json=True, tries=2)
    best = max(((d or {}).get('items') or []), key=lambda i: similar(t, i.get('name', '')), default=None)
    if not best or not same_game(t, best['name']):
        return []
    a = best['id']
    return [f'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{a}/library_600x900_2x.jpg',
            f'https://cdn.akamai.steamstatic.com/steam/apps/{a}/library_600x900.jpg',
            f'https://cdn.akamai.steamstatic.com/steam/apps/{a}/header.jpg']


def deku_cover(t):
    """Imagen de la ficha de DekuDeals (sirve para Switch, Switch 2 y PlayStation)."""
    slug = deku_search(t)
    if not slug or not same_game(t, slug.replace('-', ' ')):
        return []
    h = get('https://www.dekudeals.com/items/' + slug, tries=2)
    m = h and (re.search(r'<meta[^>]+property=[\'"]og:image[\'"][^>]*content=[\'"]([^\'"]+)', h) or
               re.search(r'<meta[^>]+content=[\'"]([^\'"]+)[\'"][^>]*property=[\'"]og:image', h))
    return [html.unescape(m.group(1))] if m else []


def wiki_cover(t, p, lang='en'):
    """Portada del cuadro de la ficha de Wikipedia (las carátulas no salen en las miniaturas normales)."""
    W = WIKI.split('?')[0].replace('en.wikipedia', lang + '.wikipedia')
    vg = 'videojuego' if lang == 'es' else 'video game'
    d = get(W + '?format=json&action=query&list=search&srlimit=5&srsearch=' + urllib.parse.quote(f'{t} {vg}'), ua=WIKI_UA, as_json=True, tries=2)
    hits = ((d or {}).get('query') or {}).get('search') or []
    titles = [x['title'] for x in hits if same_game(t, re.sub(r'\s*\(.*?\)', '', x['title']))]
    titles.sort(key=lambda x: vg not in x)   # primero «Juego (1998 video game)», no la saga
    for title in [f'{t} ({vg})'] + titles:
        d = get(W + '?format=json&action=parse&prop=wikitext&section=0&redirects=1&page=' + urllib.parse.quote(title), ua=WIKI_UA, as_json=True, tries=1)
        wt = (((d or {}).get('parse') or {}).get('wikitext') or {}).get('*', '')
        if wt and re.search(r'Infobox video game(?! series)|Ficha de videojuego', wt, re.I):
            break
    else:
        return []
    m = re.search(r'\|\s*(?:image|cover|imagen)\s*=\s*(?:\[\[)?(?:File:|Image:|Archivo:)?([^|\]\n]+?\.(?:jpe?g|png|gif|webp))', wt, re.I)
    if not m:
        return []
    d = get(W + '?format=json&action=query&prop=imageinfo&iiprop=url&iiurlwidth=480&titles=' + urllib.parse.quote('File:' + m.group(1).strip()), ua=WIKI_UA, as_json=True, tries=2)
    for pg in ((d or {}).get('query') or {}).get('pages', {}).values():
        for ii in pg.get('imageinfo') or []:
            return [ii.get('thumburl') or ii.get('url')]
    return []


def update_media(user):
    media = load(D('media.json'), {'wk': {}, 'cons': {}})
    media.setdefault('ar', {})
    os.makedirs(os.path.join(ROOT, 'consoles'), exist_ok=True)
    for p, art in CONSOLE_ARTICLES.items():
        if p in media['cons']:
            continue
        u = wiki_thumb(title=art)
        if u and save_img(u, f'consoles/{p}.png', 420):
            media['cons'][p] = f'consoles/{p}.png'
        time.sleep(2)
    games = load(D('games.json'), [])
    todo = [('L%d' % g['i'], g['t'], g['p']) for g in games if not g.get('c') and not (g.get('sw') or {}).get('ic')]
    todo += [('U' + g['id'], g['t'], g['p']) for g in user.get('lib', []) if not g.get('img')]
    n, src = 0, {}
    for k, t, p in todo:
        if k in media['wk'] or n >= 60:
            continue
        nintendo = p in ('NSW', 'NS2', 'WIIU', 'WII', '3DS', 'DS')
        order = (deku_cover, steam_cover) if nintendo or p.startswith('PS') else (steam_cover,)
        for fn in order + (lambda x: wiki_cover(x, p), lambda x: wiki_cover(x, p, 'es')):
            urls = []
            try:
                urls = fn(t)
            except Exception as e:
                LOG['errors'].append(f'portada {t}: {e}')
            path = f'covers/wk_{k}.jpg'
            ok = next((u for u in urls if save_img(u, path, 400)), None)
            time.sleep(1.5)
            if ok:
                from PIL import Image
                with Image.open(os.path.join(ROOT, path)) as im:
                    media['ar'][k] = round(im.width / im.height, 3)
                media['wk'][k] = path
                name = fn.__name__ if fn.__name__ != '<lambda>' else 'wiki_cover'
                src[name] = src.get(name, 0) + 1
                n += 1
                break
        else:
            LOG['notes'].append(f'sin portada: {t}')
    dump(D('media.json'), media)
    LOG['notes'].append(f"consolas {len(media['cons'])} · portadas nuevas {n} {src} · total {len(media['wk'])}")


NINTENDO_P = {'NES', 'GB', 'GBC', 'SNES', 'N64', 'DS', 'WII', 'WIIU', 'NSW', 'NS2'}
OST_WORDS = re.compile(r'soundtrack|\bost\b|original score|score|music from|musique|banda sonora|game music|sound ?track|sound collection|original sound', re.I)


def spotify_token():
    import base64
    cid, sec = os.environ.get('SPOTIFY_ID', '').strip(), os.environ.get('SPOTIFY_SECRET', '').strip()
    if not cid or not sec:
        return None
    req = urllib.request.Request('https://accounts.spotify.com/api/token', data=b'grant_type=client_credentials',
                                 headers={'Authorization': 'Basic ' + base64.b64encode(f'{cid}:{sec}'.encode()).decode(),
                                          'Content-Type': 'application/x-www-form-urlencoded'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read())['access_token']
    except Exception as e:
        LOG['errors'].append(f'spotify token: {e}')
        return None


SPOTIFY_STOP = {'why': None}


def spotify_search(tok, q):
    """Busca álbumes. Si Spotify pide esperar mucho (límite de peticiones), se para la búsqueda en esta pasada."""
    if SPOTIFY_STOP['why']:
        return []
    u = 'https://api.spotify.com/v1/search?type=album&limit=10&market=ES&q=' + urllib.parse.quote(q)
    for i in range(2):
        try:
            req = urllib.request.Request(u, headers={'Authorization': 'Bearer ' + tok})
            with urllib.request.urlopen(req, timeout=20) as r:
                return (json.loads(r.read()).get('albums') or {}).get('items') or []
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = int(e.headers.get('Retry-After', '30') or 30)
                if wait > 30 or i:
                    SPOTIFY_STOP['why'] = f'Spotify pide esperar {wait} s'
                    SPOTIFY_STOP['wait'] = wait
                    return []
                time.sleep(wait + 1)
                continue
            LOG['errors'].append(f'spotify {q[:40]}: {e} {e.read()[:200]!r}')
            if e.code in (400, 401, 403):
                SPOTIFY_STOP['why'] = f'Spotify responde {e.code}'
            return []
        except Exception as e:
            LOG['errors'].append(f'spotify {q[:40]}: {e}')
            return []
    return []


OST_FILL = set('''original game video videogame soundtrack soundtracks ost score music musique from the of a an official sound track tracks
collection selections selection complete deluxe edition expanded extended digital remastered vol volume 1 i one part disc
banda sonora del de la juego videojuego playstation nintendo and with orchestral orchestra arrangements arranged themes theme songs'''.split())


def ost_match(title, album):
    """El álbum es la banda sonora de ESE juego: lleva el título completo y el resto son palabras de «banda sonora».
    Así «God of War» no coge «God of War Ragnarök OST» ni «Uncharted» coge «Uncharted 2»."""
    c = lambda x: re.sub(r'[^a-z0-9]+', ' ', x.lower().replace('&', 'and').replace('ö', 'o').replace('é', 'e')).strip()
    t, a = c(title), c(album)
    if not t or f' {t} ' not in f' {a} ' or not OST_WORDS.search(album):
        return False
    rest = f' {a} '.replace(f' {t} ', ' ', 1).split()
    return all(w in OST_FILL for w in rest)


def update_music(user):
    tok = spotify_token()
    mus = load(D('music.json'), {'items': {}, 'miss': {}})
    if not tok:
        LOG['notes'].append('Spotify: sin clave (añade SPOTIFY_ID y SPOTIFY_SECRET en Settings → Secrets)')
        return
    now = time.time()
    if mus.get('pause_until', 0) > now:
        LOG['notes'].append(f"Spotify: en pausa {round((mus['pause_until'] - now) / 3600, 1)} h más (límite de peticiones)")
        return
    games = [('L%d' % g['i'], g['t'], g['p']) for g in load(D('games.json'), [])][::-1]   # primero los más recientes
    games += [('U' + g['id'], g['t'], g['p']) for g in user.get('lib', [])]
    today = datetime.now(timezone.utc).strftime('%Y%m%d')
    found = tried = 0
    for k, t, p in games:
        if k in mus['items'] or k in mus.get('block', {}) or (user.get('sc') or {}).get(k, {}).get('sp'):   # block: revisados a mano y descartados
            continue
        if k in mus['miss'] and int(today) - int(mus['miss'][k]) < 300:   # se reintenta cada ~3 meses
            continue
        if tried >= 120 or SPOTIFY_STOP['why']:
            break
        tried += 1
        best = None
        for q in (f'{t} soundtrack', f'{t} original soundtrack', t):
            items = [a for a in spotify_search(tok, q) if ost_match(t, a.get('name', ''))]
            if items:
                items.sort(key=lambda a: (-('original' in a['name'].lower()), -a.get('total_tracks', 0)))
                best = items[0]
                break
            time.sleep(.4)
        if SPOTIFY_STOP['why']:
            break
        if best:
            imgs = best.get('images') or [{}]
            mus['items'][k] = {'id': best['id'], 'n': best['name'], 'y': (best.get('release_date') or '')[:4], 'a': ', '.join(x['name'] for x in best.get('artists', [])[:2]),
                               'img': (imgs[-2] if len(imgs) > 1 else imgs[0]).get('url')}
            mus['miss'].pop(k, None)
            found += 1
        else:
            mus['miss'][k] = today
        time.sleep(1)
    if SPOTIFY_STOP.get('wait'):
        mus['pause_until'] = int(now + SPOTIFY_STOP['wait'] + 600)
    mus['updated'] = datetime.now(timezone.utc).isoformat()
    dump(D('music.json'), mus)
    LOG['notes'].append(f"Spotify: {found} bandas sonoras nuevas de {tried} juegos · total {len(mus['items'])}" + (f" · parado: {SPOTIFY_STOP['why']}" if SPOTIFY_STOP['why'] else ''))


def main():
    for f in ('debug_search.txt', 'debug_dekudeals.txt'):
        if os.path.exists(D(f)):
            os.remove(D(f))
    user = load(D('user.json'), {})
    for step, fn in (('fx', update_fx), ('media', lambda: update_media(user)), ('music', lambda: update_music(user))):
        try:
            fn()
        except Exception:
            LOG['errors'].append(step + ': ' + traceback.format_exc()[-400:])
    deku = []
    url = (user.get('cfg') or {}).get('dd')
    if url and 'dekudeals.com' in url:
        try:
            deku = deku_wishlist(url.split('#')[0])
            dump(D('dekudeals.json'), {'updated': datetime.now(timezone.utc).isoformat(), 'url': url, 'items': deku})
            LOG['notes'].append(f'wishlist DekuDeals: {len(deku)} juegos')
        except Exception:
            LOG['errors'].append('deku wishlist: ' + traceback.format_exc()[-400:])
    try:
        update_prices(user, deku)
    except Exception:
        LOG['errors'].append('prices: ' + traceback.format_exc()[-400:])
    LOG['finished'] = datetime.now(timezone.utc).isoformat()
    dump(D('update_log.json'), LOG)
    print(json.dumps(LOG, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
