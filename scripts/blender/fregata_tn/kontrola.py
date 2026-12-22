"""Kontrola zapisanej sceny: wymiary, linia strzału wież, obrys wież, struga silnika, części wiszące w powietrzu, siatki.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/fregata_tn/kontrola.py
Czyta .tmp/blender/fregata-tn-nowa/fregata-tn-nowa.blend (scena.py … zapis). Kod wyjścia 1, gdy coś jest nie tak.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent / 'supercapital_tn')]
from fg_linie import K_WIEZY, SILNIKI  # noqa: E402

OUT = TU.parents[2] / '.tmp' / 'blender' / 'fregata-tn-nowa'
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'fregata-tn-nowa.blend'), load_ui=False)
OB = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Struga')]
bledy = []


def siatka(o):
    me, M = o.data, np.array(o.matrix_world)
    V = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', V)
    return V.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], [tuple(p.vertices) for p in me.polygons]


S = {o.name: siatka(o) for o in OB}
P = np.concatenate([v for v, _ in S.values()])
wym = np.ptp(P, axis=0)
print(f'wymiary: {wym[0]:.1f} x {wym[1]:.1f} x {wym[2]:.1f} j. (x {P[:, 0].min():.1f}…{P[:, 0].max():.1f}, z {P[:, 2].min():.1f}…{P[:, 2].max():.1f})')
print('trójkąty:', sum(len(f) - 2 for _, F in S.values() for f in F), 'obiekty:', len(S))


def drzewo(nazwy):
    V, F, n = [], [], 0
    for q in nazwy:
        v, f = S[q]
        V.append(v)
        F += [tuple(i + n for i in s) for s in f]
        n += len(v)
    return BVHTree.FromPolygons(np.concatenate(V).tolist(), F)


# ---- wieże: strzał na wprost, sektor bez przeszkód i szerokość względem kadłuba
kadlub = np.concatenate([v for q, (v, _) in S.items() if 'Wieża' not in q and 'Broń' not in q])
for w, prosto in (('Wieża A', 0), ('Wieża X', 180)):          # wieża X w spoczynku patrzy za rufę
    o = bpy.data.objects[w]
    T = drzewo([q for q in S if q != w])
    c = o.matrix_world.translation

    def _r(az, el, d, y):
        a, e = math.radians(az), math.radians(el)
        return Vector((d * math.cos(a) * math.cos(e) - y * math.sin(a), d * math.sin(a) * math.cos(e) + y * math.cos(a), d * math.sin(e)))
    zas = lambda az, el: any(T.ray_cast(c + Vector((0, 0, 6.0 * K_WIEZY)) + _r(az, el, 14 * K_WIEZY, y), _r(az, el, 1, 0), 900)[0] is not None
                             for y in (-3.9 * K_WIEZY, 3.9 * K_WIEZY))
    wprost = [e for e in (0, -2, -4, -5, -6) if not zas(prosto, e)]
    wolne = [a for a in range(-180, 180, 5) if not zas(a, 0)]
    v = S[w][0]
    tul = (v[:, 0] - c.x) * math.cos(math.radians(prosto)) < 17.5 * K_WIEZY
    szer = float(np.abs(v[tul, 1]).max())
    k = float(np.abs(kadlub[np.abs(kadlub[:, 0] - c.x) < 4, 1]).max())
    zaj = [a for a in range(-180, 180, 5) if a not in wolne]
    print(f'{w}: prosto ({prosto} st.) wolna przy opuszczeniu {wprost} st.; w poziomie wolne {len(wolne) * 5} z 360 st., zasłonięte: {zaj[:1]}…{zaj[-1:]}; '
          f'połowa szerokości wieży {szer:.1f} j., kadłuba w tym miejscu {k:.1f} j.')
    if 0 not in wprost or -4 not in wprost or szer > k:
        bledy.append(w)

# ---- strugi silników w nic nie trafiają
poza = np.concatenate([v for q, (v, _) in S.items() if 'Dysza' not in q])
for (x0, y0, z0), r, L in SILNIKI:
    za = poza[poza[:, 0] < x0 - L]
    naj = float(np.hypot(np.abs(za[:, 1]) - y0, za[:, 2] - z0).min()) if len(za) else 99.0
    print(f'struga: promień wylotu {r * .88:.1f} j., najbliższa część za wylotem {naj:.1f} j. od osi')
    if naj < r * .95:
        bledy.append('struga')

# ---- osprzęt grodzi nie wychodzi poza obrys rufy
from fg_linie import B1, B2, B4, D1, D2, D3, RUFA  # noqa: E402
g = np.array([k(np.array(RUFA))[1:] for k in (B1, B2, B4, D1, D2, D3)])
v = np.concatenate([v for q, (v, _) in S.items() if q.startswith('Osprzęt grodzi L')])
poza = 0
for a, b in zip(g, g[1:]):                      # wielokąt wypukły od pokładu po stępkę: wszystkie punkty po tej samej stronie krawędzi
    d = (b[0] - a[0]) * (v[:, 2] - a[1]) - (b[1] - a[1]) * (v[:, 1] - a[0])
    poza = max(poza, int((d > 0).sum()))
print('osprzęt grodzi poza obrysem rufy:', poza)
if poza:
    bledy.append('gródź')

# ---- części wiszące w powietrzu: wyspy siatki dalej niż 0,35 j. od reszty okrętu
V, F, wyspa, nazwa = [], [], [], []
n = ile = 0
for q, (v, f) in S.items():
    ojc = np.arange(len(v))
    E = np.array([(a, b) for s in f for a, b in zip(s, s[1:] + s[:1])])
    while True:                                 # najmniejszy numer w spójnym kawałku
        m = np.minimum(ojc[E[:, 0]], ojc[E[:, 1]])
        nowe = ojc.copy()
        np.minimum.at(nowe, E[:, 0], m)
        np.minimum.at(nowe, E[:, 1], m)
        nowe = nowe[nowe]
        if (nowe == ojc).all():
            break
        ojc = nowe
    _, id_ = np.unique(ojc, return_inverse=True)
    V.append(v)
    F += [tuple(i + n for i in s) for s in f]
    wyspa.append(id_ + ile)
    nazwa += [q] * (id_.max() + 1)
    n += len(v)
    ile += id_.max() + 1
V, wyspa = np.concatenate(V), np.concatenate(wyspa)
T = BVHTree.FromPolygons(V.tolist(), F)
fw = wyspa[[s[0] for s in F]]
kol = np.argsort(wyspa, kind='stable')
gran = np.searchsorted(wyspa[kol], np.arange(ile + 1))
los = np.random.default_rng(1)
duze = set(np.flatnonzero(np.bincount(fw) > 30).tolist())
wisi = []
for i in range(ile):
    q = kol[gran[i]:gran[i + 1]]
    probki = V[q if len(q) < 60 else los.choice(q, 60, replace=False)]
    if i in duze:                               # duża płachta styka się z resztą w środku ściany, nie w wierzchołku
        f = np.flatnonzero(fw == i)
        probki = np.concatenate([probki, [V[list(F[k])].mean(0) for k in los.choice(f, min(200, len(f)), replace=False)]])
    if not any(fw[t[2]] != i for p in probki for t in T.find_nearest_range(Vector(p), .35)):
        wisi.append((nazwa[i], V[q].mean(0).round(1).tolist()))
print(f'kawałki siatki: {ile}, wiszące: {len(wisi)}', wisi[:12])
if wisi:
    bledy.append('wiszące części')
# ---- ściany o zerowym polu
zero = 0
for v, f in S.values():
    for s in f:
        a = v[list(s)]
        zero += np.linalg.norm(np.cross(a[1:-1] - a[0], a[2:] - a[0]).sum(0)) < 1e-7
print('ściany o zerowym polu:', int(zero))
print('KONTROLA:', 'błędy: ' + ', '.join(bledy) if bledy else 'w porządku')
sys.exit(1 if bledy else 0)
