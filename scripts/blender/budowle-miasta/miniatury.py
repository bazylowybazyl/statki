# -*- coding: utf-8 -*-
"""MINIATURY budowli do kart w pasku budowania: python scripts/blender/budowle-miasta/miniatury.py [rodzaj…] [brakujace]

Rysuje każdą budowlę z katalogu (`src/game/cityBuilder/budowleBudowy.js`) z plików gry: jedna kamera, jedno światło z lewej, przezroczyste tło
i miękki cień na ziemi, więc wszystkie wyglądają jak jeden zestaw. Parki i wesołe miasteczko nie mają jednego modelu: składa je z prawdziwych
układów `miasto-parki/scena.py`. Wynik leży obok modeli (`dema/budynki-miasta/tn2/tn-bo-<rodzaj>.webp`, 320 × 232 px, karta ma 80 × 58), a lista
w `dema/budowa-miasta/ui/miniatury.js` uzupełnia się sama. `zbuduj.py` woła to po eksporcie; `brakujace` dorabia tylko te, których nie ma.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
TU = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(TU, '..', '..', '..'))
TN2 = os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
PARKI = os.path.join(TU, '..', 'miasto-parki')
W, H, SLONCE = 320, 232, (50, 200)                                          # słońce: wysokość i azymut [°], z lewej strony kadru
odw = lambda f: 0.5 - math.sin(math.asin(1 - 2 * f) / 3)                    # postęp → pole `dach` (karta je wygładza)
STAN = {'port-kolonistow': dict(scena=1, dach=odw(0.5)), 'ratusz': dict(scena=2), 'turbina': dict(czas=1.2)}
ODRZUCONE = ()                                                              # rodzaje bez miniatury, bo ich model użytkownik odrzucił
SKLADANE = {'linia': 'tn-bo-siec-slup', 'rury': 'tn-bo-siec-podpora'}                   # karty tras: portret z kilku modeli sieci, z przewodami i rurami
OS_RUR, RURY = 1.35, ((-0.775, 0.6, (0.62, 0.65, 0.68)), (0.775, 0.492, (0.20, 0.24, 0.24)))      # jak `WODA` i `SCIEK` w `tn_siec.py`
KAMERA = {'linia': (218, 20), 'rury': (222, 30), 'turbina': (250, 16), 'kasyno-male': (304, 34)}                                             # skąd patrzy (azymut, wysokość), gdy inaczej niż reszta
OD_WYSOKOSCI = {'turbina': 62.0}                                            # kadr na to, co wyżej [m]: cała turbina ginęła na karcie

if '--' in sys.argv:                                                        # w Blenderze
    import bpy
    import numpy as np
    from mathutils import Vector
    sys.path.insert(0, TU)
    from tn_obraz import Scena
    tmp = sys.argv[sys.argv.index('--') + 1]

    def rura(s, P, r, barwa, metal):
        """Przewód albo rura po punktach, tak jak rysuje je strona (`polaczenia3D.js`)."""
        c = bpy.data.curves.new('rura', 'CURVE')
        c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', r, 5
        q = c.splines.new('POLY')
        q.points.add(len(P) - 1)
        for w, p in zip(q.points, P):
            w.co = (*p, 1)
        m = bpy.data.materials.new('rura')
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value, b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = (*barwa, 1), metal, 0.45
        c.materials.append(m)
        o = bpy.data.objects.new('rura', c)
        s.sc.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target='MESH')

    def nad_ziemia(s, model, x, z):
        """Model sieci bez części w ziemi: nogi i stopy sięgają kilka metrów w dół, żeby stały na zboczu."""
        import bmesh
        o = s.model(model, x, 0, z=z)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, -z), plane_no=(0, 0, 1), clear_inner=True)
        bm.to_mesh(o.data)

    def trasa(s, r):
        if r == 'linia':
            J = json.load(open(os.path.join(TN2, 'tn-bo-siec-slup.json'), encoding='utf-8'))
            X = (-26.0, 26.0)
            for x in X:
                nad_ziemia(s, 'tn-bo-siec-slup', x, 0.0)
            for q in J['punkty']:
                if q['nazwa'].startswith('M_przewod'):
                    _, y, z = q['pozycja']
                    rura(s, [(X[0] + 52 * k / 24, y, z - 3.2 * (1 - (k / 12 - 1) ** 2)) for k in range(25)], 0.075, (0.07, 0.075, 0.08), 0.6)
        else:
            for x in (-9.0, 0.0, 9.0):
                nad_ziemia(s, 'tn-bo-siec-podpora', x, OS_RUR)
            nad_ziemia(s, 'tn-bo-siec-armatura', 4.5, OS_RUR)
            for y, pr, barwa in RURY:
                rura(s, [(-12.5, y, OS_RUR), (12.5, y, OS_RUR)], pr, barwa, 0.55)
    for r, model in json.load(open(os.path.join(tmp, 'lista.json'), encoding='utf-8')):
        az, el = KAMERA.get(r, (236, 37))
        s = Scena(rozm=(W * 2, H * 2), probki=24, slonce=SLONCE)
        if r in SKLADANE:
            trasa(s, r)
        elif model:
            s.model(model, **{'czas': 20, **STAN.get(r, {})})
        else:
            sys.path.insert(0, PARKI)
            import scena as parki
            P, k = parki.Park(False), r + '-bo0'
            P.postaw(k)
            if r.startswith('wesole'):
                parki.lunapark(False, uklad=P.U[k])
        bpy.context.view_layer.update()
        a, e = math.radians(az), math.radians(el)
        ku = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))      # od budowli do kamery
        prawo = Vector((-math.sin(a), math.cos(a), 0))
        gora = ku.cross(prawo)
        os2 = np.array([prawo, gora]).T
        kat = math.radians(SLONCE[1])
        w_bok = np.array([math.cos(kat), math.sin(kat)]) / math.tan(math.radians(SLONCE[0]))
        q, cien = [], []
        for o in s.sc.objects:
            if o.type != 'MESH' or not len(o.data.vertices):
                continue
            p = np.empty(len(o.data.vertices) * 3, np.float32)
            o.data.vertices.foreach_get('co', p)
            m = np.array(o.matrix_world)
            p = p.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
            q.append((p[p[:, 2] > OD_WYSOKOSCI[r]] if r in OD_WYSOKOSCI else p) @ os2)
            if model:                                                       # cień trójkąta na ziemi, w osiach obrazu
                o.data.calc_loop_triangles()
                t = np.empty(len(o.data.loop_triangles) * 3, np.int32)
                o.data.loop_triangles.foreach_get('vertices', t)
                z = np.maximum(p[:, 2:], 0)
                cien.append((np.column_stack([p[:, :2] - z * w_bok, np.zeros(len(p))]) @ os2)[t.reshape(-1, 3)])
        q = np.concatenate(q)
        lo, hi = q.min(0), q.max(0)
        sr = (lo + hi) / 2
        szer = max(hi[0] - lo[0], (hi[1] - lo[1]) * W / H) * 1.045
        s.sc.render.film_transparent = True
        s.sc.render.image_settings.color_mode = 'RGBA'
        s.kadr(os.path.join(tmp, r + '.png'), cel=prawo * sr[0] + gora * sr[1], odl=900, az=az, el=el, orto=szer)
        c = np.concatenate(cien) if cien else np.zeros((0, 3, 2))
        np.save(os.path.join(tmp, r + '.npy'), ((c - sr) * (1, -1) * (W / szer) + (W / 2, H / 2)).astype(np.float32))
    sys.exit(0)

sys.path.insert(0, TU)
from zbuduj import blender, czekaj_na_kolej  # noqa: E402


def z_cieniem(tmp, r):
    """Portret z miękkim cieniem na ziemi; przy brzegu kadru cień gaśnie, żeby nic nie było ucięte."""
    import numpy as np
    from PIL import Image, ImageChops, ImageDraw, ImageFilter
    obraz = Image.open(os.path.join(tmp, r + '.png')).convert('RGBa').resize((W, H), Image.LANCZOS).convert('RGBA')
    plama = Image.new('L', (W * 2, H * 2))
    d = ImageDraw.Draw(plama)
    for t in np.load(os.path.join(tmp, r + '.npy')) * 2:
        d.polygon([tuple(p) for p in t], fill=255)
    plama = plama.resize((W, H), Image.BOX).filter(ImageFilter.GaussianBlur(1.6))
    pod = ImageChops.offset(obraz.getchannel('A'), 0, 3).filter(ImageFilter.GaussianBlur(4))      # przyciemnienie tuż pod krawędzią
    x, y = np.meshgrid(np.arange(W), np.arange(H))
    brzeg = np.clip(np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y)) / 12, 0, 1)
    kontur = obraz.getchannel('A').filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))      # białe ściany odcinają się od jasnej karty
    alfa = np.maximum(np.maximum(np.asarray(plama) * 0.42, np.asarray(pod) * 0.34) * brzeg, np.asarray(kontur) * 0.5)
    cien = Image.new('RGBA', (W, H), (22, 32, 28, 0))
    cien.putalpha(Image.fromarray(alfa.astype(np.uint8)))
    return Image.alpha_composite(cien, obraz)


def lista_strony():
    """Rodzaje z miniaturą na dysku → `miniatury.js` paska (kolejność katalogu)."""
    kod = "import('./src/game/cityBuilder/budowleBudowy.js').then(m=>console.log(JSON.stringify(Object.entries(m.BUDOWLE).map(([k,b])=>[k,b.model||'']))))"
    kat = json.loads(subprocess.run(['node', '--no-warnings', '-e', kod], cwd=REPO, capture_output=True, text=True, encoding='utf-8', check=True).stdout)
    return [(r, m, os.path.join(TN2, (m or 'tn-bo-' + r) + '.webp')) for r, m in kat if r not in ODRZUCONE] + [(r, m, os.path.join(TN2, 'tn-bo-%s.webp' % r)) for r, m in SKLADANE.items()]


def zapisz_liste(kat):
    p = os.path.join(REPO, 'dema', 'budowa-miasta', 'ui', 'miniatury.js')
    t = open(p, encoding='utf-8', newline='').read()
    ma, wiersze = ["'%s'" % r for r, _, plik in kat if os.path.exists(plik)], ['']
    for r in ma:
        if len(wiersze[-1]) + len(r) > 138:
            wiersze.append('')
        wiersze[-1] += r + ', '
    nl = '\r\n' if '\r\n' in t else '\n'
    n = re.sub(r'(const Z_PORTRETEM = \[).*?(\r?\n\];)', lambda m: m.group(1) + nl + ('%s' % nl).join('  ' + w.rstrip() for w in wiersze).rstrip(',') + m.group(2), t, count=1, flags=re.S)
    if n != t:
        open(p + '.nowy', 'w', encoding='utf-8', newline='').write(n)
        os.replace(p + '.nowy', p)
        print('miniatury.js: %d budowli' % len(ma))


def zrob(rodzaje=(), brakujace=False):
    """Miniatury podanych budowli (bez listy: całego katalogu)."""
    kat = lista_strony()
    lista = [(r, m, plik) for r, m, plik in kat if (not rodzaje or r in rodzaje) and not (brakujace and os.path.exists(plik)) and (not m or os.path.exists(os.path.join(TN2, m + '.glb')))]
    if lista:
        tmp = os.path.join(REPO, '.tmp', 'budowle-miasta', 'miniatury-%d' % os.getpid())      # osobny katalog: dwa eksporty mogą iść naraz
        os.makedirs(tmp, exist_ok=True)
        json.dump([q[:2] for q in lista], open(os.path.join(tmp, 'lista.json'), 'w', encoding='utf-8'))
        if any(not m for _, m, _ in lista):                                  # układy parków prosto z modułów gry
            subprocess.run(['node', '--no-warnings', 'scripts/blender/miasto-parki/uklad.mjs'], cwd=REPO, capture_output=True, check=True)
        czekaj_na_kolej()
        blender(os.path.abspath(__file__), tmp)
        razem = 0
        for r, _, plik in lista:
            im = z_cieniem(tmp, r)
            nowy = os.path.join(tmp, r + '.webp')
            for q in range(88, 40, -6):
                im.save(nowy, 'WEBP', quality=q, alpha_quality=75, method=6)
                if os.path.getsize(nowy) <= 20 * 1024:
                    break
            os.replace(nowy, plik)
            razem += os.path.getsize(plik)
        shutil.rmtree(tmp, ignore_errors=True)
        print('miniatury: %d, razem %.0f KB' % (len(lista), razem / 1024))
    zapisz_liste(kat)


if __name__ == '__main__':
    zrob([a for a in sys.argv[1:] if a != 'brakujace'], 'brakujace' in sys.argv)
