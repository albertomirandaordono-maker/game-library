"""Busca portadas por plataforma en la base de datos de LaunchBox (escaneos de cajas por consola y región).

Lee tools/cover_requests.json  ([{k, t, p}] = clave del juego, título y plataforma de LaunchBox)
y guarda hasta 6 candidatas por juego en candidates/{k}_{n}.jpg más candidates/index.json,
para elegir a mano la buena. Lo ejecuta el proceso «Buscar portadas» de GitHub Actions.
"""
import io, json, os, re, sys, time, zipfile, difflib, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'candidates')
UA = 'MiLudotecaBot/1.0 (https://github.com/albertomirandaordono-maker/game-library)'
REG = ['Spain', 'Europe', 'United Kingdom', 'World', 'United States', 'North America', None, 'Japan']


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except Exception as e:
            print('  fallo', url[:90], e)
            time.sleep(5 + 10 * i)
    return None


def norm(x):
    x = x.lower().replace('&', 'and').replace('’', "'")
    return re.sub(r'[^a-z0-9]+', ' ', x).strip()


def main():
    reqs = json.load(open(os.path.join(ROOT, 'tools', 'cover_requests.json')))
    os.makedirs(OUT, exist_ok=True)
    print('Descargando Metadata.zip de LaunchBox…')
    z = get('https://gamesdb.launchbox-app.com/Metadata.zip')
    if not z:
        sys.exit('No se pudo descargar la base de datos de LaunchBox')
    zf = zipfile.ZipFile(io.BytesIO(z))
    name = next(n for n in zf.namelist() if n.lower().endswith('metadata.xml'))
    plats = {r['p'] for r in reqs}
    games, images = [], {}
    for ev, el in ET.iterparse(zf.open(name)):
        if el.tag == 'Game':
            p = el.findtext('Platform')
            if p in plats:
                games.append((el.findtext('Name') or '', p, el.findtext('DatabaseID')))
            el.clear()
        elif el.tag == 'GameImage':
            ty = el.findtext('Type') or ''
            if ty in ('Box - Front', 'Box - Front - Reconstructed', 'Fanart - Box - Front'):
                reg = el.findtext('Region') if ty == 'Box - Front' else f"{el.findtext('Region')} ({ty.split(' - ')[-1]})"
                images.setdefault(el.findtext('DatabaseID'), []).append((reg, el.findtext('FileName')))
            el.clear()
    print(len(games), 'juegos en esas plataformas')
    index = {}
    for r in reqs:
        want = norm(r['t'])
        cands = [g for g in games if g[1] == r['p']]
        cands.sort(key=lambda g: -difflib.SequenceMatcher(None, want, norm(g[0])).ratio())
        for sub in r.get('q', []):   # nombres alternativos: también vale si el nombre contiene el texto
            cands = [g for g in games if g[1] == r['p'] and norm(sub) in norm(g[0])] + cands
            print('   ', r['k'], sub, '→', [g[0] for g in games if g[1] == r['p'] and norm(sub) in norm(g[0])][:8])
        picks = []
        seen = set()
        for gname, p, gid in cands[:4]:
            if gid in seen:
                continue
            seen.add(gid)
            if not r.get('q') and difflib.SequenceMatcher(None, want, norm(gname)).ratio() < .75:
                continue
            imgs = sorted(images.get(gid, []), key=lambda x: REG.index(x[0]) if x[0] in REG else 99)
            for reg, fn in imgs:
                picks.append({'game': gname, 'region': reg, 'url': 'https://images.launchbox-app.com/' + urllib.parse.quote(fn)})
        index[r['k']] = []
        for n, c in enumerate(picks[:r.get('max', 6)]):
            b = get(c['url'], tries=2)
            if not b:
                continue
            try:
                im = Image.open(io.BytesIO(b)).convert('RGB')
                if im.width > 600:
                    im = im.resize((600, round(im.height * 600 / im.width)))
                f = f"{r['k']}_{n}.jpg"
                im.save(os.path.join(OUT, f), quality=88)
                index[r['k']].append({**c, 'f': f})
            except Exception as e:
                print('  imagen rara', c['url'], e)
            time.sleep(.3)
        print(r['k'], r['t'], r['p'], '→', len(index[r['k']]), 'candidatas', [c['game'] for c in index[r['k']]][:2])
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
