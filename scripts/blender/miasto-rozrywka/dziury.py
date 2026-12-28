# -*- coding: utf-8 -*-
"""KONTROLA Z ULICY: czy przez szparę widać lewą stronę ściany albo puste wnętrze. `lewe_strony.py` patrzy z góry i takich szpar nie znajdzie.
Kamery stoją dookoła działki tak nisko, jak pozwala gra (`wys=4`). Promień idzie jak w grze: ściany odwrócone tyłem nie istnieją, szyba jest przezroczysta.

  blender --factory-startup -b --python scripts/blender/miasto-rozrywka/dziury.py -- <wyjście.png> <plik bez .glb>… [px=420] [poziom=lod1]
  Zbliżenia zamiast ośmiu kamer: oko=x,y,z/x,y,z… cel=x,y,z/x,y,z… (po jednym celu na oko)

Na obrazie czerwone jest to, co w grze pokaże dziurę. Liście pomijane. Wypisuje też, gdzie leży najwięcej takich punktów."""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'budowle-miasta'))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from tn_obraz import PALETA, czytaj_glb  # noqa: E402

arg = sys.argv[sys.argv.index('--') + 1:]
opc = dict(a.split('=') for a in arg if '=' in a)
wyj, *pliki = [a for a in arg if '=' not in a]
PX = int(opc.get('px', 420))
PY = PX * 9 // 16
OKO = float(opc.get('wys', 4.0))                             # najniżej tyle nad gruntem schodzi kamera gry; eksport wycina spody poniżej 2,5 m, bo stamtąd ich nie widać
KOLOR = np.array([(0.55 + 0.4 * math.sin(i * 2.1), 0.55 + 0.4 * math.sin(i * 1.3 + 1), 0.55 + 0.4 * math.sin(i * 0.7 + 2)) for i in range(32)])
PRZEZROCZYSTE = {PALETA.index('szyba'), PALETA.index('para')}
LISCIE = PALETA.index('zielen')
rzedy = []
for f in pliki:
    wezel = 'blisko' if f.endswith('-blisko') else opc.get('poziom', 'lod0')
    (A, idx), = czytaj_glb(f + '.glb')[wezel]
    P = A['POSITION']
    P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype(np.float64)
    rola = np.round(A['_ROLA'][:, 0]).astype(int)[idx[:, 0]] % 32
    zost = ~np.isin(rola, list(PRZEZROCZYSTE))
    idx, rola = idx[zost], rola[zost]
    b = BVHTree.FromPolygons([Vector(v) for v in P.tolist()], idx.tolist())
    mn, mx = P.min(0), P.max(0)
    s, polo = (mn + mx) / 2, (mx - mn) / 2
    kadry, zle, miejsca = [], 0, {}
    trojki = lambda t: [Vector([float(v) for v in q.split(',')]) for q in t.split('/')]
    oczy = list(zip(trojki(opc['oko']), trojki(opc['cel']))) if 'oko' in opc else None
    for az in range(len(oczy)) if oczy else range(-90, 270, 45):
        a = math.radians(0 if oczy else az)
        k = min((polo[0] + 1.5) / max(abs(math.cos(a)), 1e-6), (polo[1] + 1.5) / max(abs(math.sin(a)), 1e-6))
        o = Vector((s[0] + math.cos(a) * k, s[1] + math.sin(a) * k, OKO))
        w = Vector((-math.cos(a), -math.sin(a), 0.16)).normalized()
        if oczy:
            o, w = oczy[az][0], (oczy[az][1] - oczy[az][0]).normalized()
        pr = w.cross(Vector((0, 0, 1))).normalized()
        g = pr.cross(w)
        o2 = np.zeros((PY, PX, 3))
        for j in range(PY):
            for i in range(PX):
                d = (w + pr * ((i + .5) / PX * 2 - 1) * 0.85 + g * (1 - (j + .5) / PY * 2) * 0.85 * 9 / 16).normalized()
                q, tyl, p1 = o, False, None
                for _ in range(24):
                    p, n, t, _d = b.ray_cast(q, d)
                    if p is None:
                        break
                    if n.dot(d) < 0:
                        break
                    if rola[t] != LISCIE and not tyl:
                        tyl, p1 = True, (int(rola[t]), p)
                    q = p + d * 0.002
                kol = np.array((.62, .74, .9)) if p is None else KOLOR[rola[t]] * (.45 + .55 * abs(n.dot(d)))
                if tyl and (p is None or (p - p1[1]).length > 0.6):              # tuż za odwróconą ścianą stoi następna: nic nie prześwituje
                    zle += 1
                    kol = np.array((1, 0, 0))
                    m = (PALETA[p1[0]], round(p1[1].x / 3) * 3, round(p1[1].y / 3) * 3, round(p1[1].z / 2) * 2)
                    miejsca[m] = miejsca.get(m, 0) + 1
                o2[j, i] = kol
        kadry.append(o2)
    kadry += [np.zeros((PY, PX, 3))] * (-len(kadry) % 4)
    rzedy += [np.hstack(kadry[i:i + 4]) for i in range(0, len(kadry), 4)]
    print('DZIURY %-32s %s %.2f%%' % (os.path.basename(f), wezel, 100 * zle / (len(kadry) * PX * PY)), sorted(miejsca.items(), key=lambda t: -t[1])[:9], flush=True)
O = np.vstack(rzedy)
h, w_ = O.shape[:2]
im = bpy.data.images.new('dziury', w_, h)
im.pixels.foreach_set(np.dstack([O, np.ones((h, w_))])[::-1].astype(np.float32).ravel())
im.filepath_raw, im.file_format = os.path.abspath(wyj), 'PNG'
im.save()
