"""Spis broni superkapitału Marsa i próba ognia: które ciężkie działa strzelają prosto przed dziób, nie trafiając we własny okręt.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/olimp_mars/spis.py
"""
import collections
import math
import sys
from pathlib import Path

import numpy as np

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent / 'supercapital_tn')]
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
import warsztat as W
import ol_farby

W.POZIOM = 1
ol_farby.zbuduj(W.PALETA, prosto=True)
import ol_bron
import ol_okret

ol_okret.zbuduj()
wieze = [c for c in W.CZESCI if c.b and c.dzial == 'Broń' and not c.nazwa.startswith('Podstawa')]
ile = collections.Counter()
for c in wieze:
    r = next((q for q in ol_bron.RODZAJE if c.nazwa.startswith(q[0])), None)
    if r:
        ile[r[0]] += 1
print('stanowiska:', dict(ile), 'razem', sum(ile.values()))

V, F, kto, k = [], [], [], 0
for nr, c in enumerate(W.CZESCI):
    if not c.b:
        continue
    v, i, b = np.concatenate(c.v), np.concatenate(c.i), np.concatenate(c.b)
    V += v.tolist()
    p = 0
    for q in b:
        F.append(tuple(int(x) + k for x in i[p:p + q]))
        kto.append(c.nazwa)
        p += q
    k += len(v)
T = BVHTree.FromPolygons(V, F)


def wolna(o, d, swoje):
    """Promień od wylotu lufy: None, gdy czysto, inaczej nazwa przeszkody."""
    for _ in range(12):
        h, _, i, _ = T.ray_cast(o, d)
        if h is None:
            return None
        if kto[i] not in swoje:
            return kto[i]
        o = h + d * .5
    return 'własna wieża'


def lufy(c):
    """Czop i długość luf w układzie wieży, z samej siatki: najdalej wysunięte punkty."""
    v = (np.concatenate(c.v) - c.pivot[:3, 3]) @ c.pivot[:3, :3]
    x = v[:, 0].max()
    q = v[v[:, 0] > x - 3]
    return x, float(q[:, 2].mean()), sorted({round(float(y) / 6) * 6 for y in q[:, 1]})


wynik = collections.Counter()
for c in wieze:
    typ = 'czterolufowe' if c.nazwa.startswith('Wielka') else 'podwójne' if c.nazwa.startswith('Valkyrie') else None
    if not typ:
        continue
    M = Matrix(c.pivot.tolist())
    L, z, yy = lufy(c)
    swoje = {c.nazwa, 'Podstawa • ' + c.nazwa}
    n = (M.to_3x3() @ Vector((0, 0, 1))).normalized()
    najl = None
    for e in (0, 1, 2, 3, 5, 8):                             # podniesienie luf w stopniach, od pokładu
        d = Vector((1, 0, 0))
        g = (n - d * n.dot(d)).normalized()
        d = (d * math.cos(math.radians(e)) + g * math.sin(math.radians(e))).normalized()
        bok = g.cross(d)
        o = M.translation + n * z
        prz = [wolna(o + bok * y + d * (L + 2), d, swoje) for y in (yy[0], yy[-1])]
        if not any(prz):
            najl = e
            break
    wynik[typ, 'razem'] += 1
    wynik[typ, 'na wprost'] += najl is not None and najl <= 3
    print(f'{c.nazwa:32} ' + ('strzela na wprost, podniesienie %d°' % najl if najl is not None else 'zasłania: ' + str([p for p in prz if p][0])))
for t in ('czterolufowe', 'podwójne'):
    print(t, 'na wprost', wynik[t, 'na wprost'], 'z', wynik[t, 'razem'])
