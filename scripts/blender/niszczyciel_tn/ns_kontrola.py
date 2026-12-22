"""Kontrola niszczyciela: wymiary, trójkąty, pola ostrzału na wprost, obrót wież, prześwit strug silników, dziury i wiszące części.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/niszczyciel_tn/ns_kontrola.py -- [poziom=1]
Kod wyjścia 1, gdy przednia wieża nie może strzelić prosto przed dziób albo struga trafia w kadłub.
"""
import math
import sys
from collections import Counter
from pathlib import Path

import bpy  # noqa: F401
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent / 'supercapital_tn')]
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}

import warsztat as W

W.POZIOM = int(OPC.get('poziom', 1))
import ns_okret

ns_okret.zbuduj()

V, F, wl, tr, dzial = [], [], [], Counter(), Counter()
n = 0
for i, c in enumerate(W.CZESCI):
    if not c.b:
        continue
    v, idx, b = np.concatenate(c.v), np.concatenate(c.i), np.concatenate(c.b)
    p = np.r_[0, np.cumsum(b)]
    V.append(v)
    F += [tuple(int(q) + n for q in idx[p[k]:p[k + 1]]) for k in range(len(b))]
    wl += [i] * len(b)
    n += len(v)
    tr[c.nazwa] = int(b.sum() - 2 * len(b))
    dzial[c.dzial] += tr[c.nazwa]
V = np.concatenate(V)
nazwa = [c.nazwa for c in W.CZESCI]
drzewo = BVHTree.FromPolygons([Vector(p) for p in V], F)
print('wymiary: x %.1f..%.1f  y ±%.1f  z %.1f..%.1f  =  %.0f x %.0f x %.0f j.' % (
    V[:, 0].min(), V[:, 0].max(), V[:, 1].max(), V[:, 2].min(), V[:, 2].max(), *np.ptp(V, axis=0)))
print('trójkąty:', sum(tr.values()), dict(dzial))
zle = 0


def pierwszy(p, k, dl=1e4):
    q, _, i, d = drzewo.ray_cast(Vector(p), Vector(k), dl)
    return (None, dl) if q is None else (nazwa[wl[i]], d)


# ---------------- wieże: strzał prosto przed dziób z każdej lufy, przy lufach w poziomie i podniesionych
import ns_bron as Br
import uzbrojenie as U

print('ostrzał prosto przed dziób (kąt podniesienia, od którego linia jest wolna):')
from mathutils import Matrix
from ns_linie import biodro

wieze = [('Bateria 1', Matrix.Translation(Br.RAMIE[:3]), Br.RAMIE[3], True), ('Bateria osiowa', Matrix.Translation((Br.OS[0], 0, Br.OS[1])), Br.OS[2], True),
         ('Bateria 2', U.gniazdo(biodro, Br.BIODRO[0], Br.BIODRO[1], 1, Br.BIODRO[3]), Br.BIODRO[2], False)]
for nz, M, k, przednia in wieze:
    wolne = None
    for kat in range(-6, 31):
        dobrze = True
        for y in U.LUFY_BATERII:
            a = math.radians(kat)
            # oś podniesienia luf w x = 16.5, z = 6; wylot 41 j. dalej (jednostki wieży)
            o = M @ Vector(((16.5 + 41 * math.cos(a)) * k, y * k, (6 + 41 * math.sin(a)) * k))
            d = (M.to_3x3() @ Vector((math.cos(a), 0, math.sin(a)))).normalized()
            for dy, dz in ((0, 0), (0, -.9), (.9, 0), (-.9, 0)):
                if pierwszy(o + Vector((.5, dy, dz)), d, 400)[0]:
                    dobrze = False
        if dobrze:
            wolne = kat
            break
    poch = math.degrees(math.asin((M.to_3x3() @ Vector((1, 0, 0))).normalized().z))
    print(f'  {nz}: wolne od {wolne} st., mocowanie pochylone o {poch:+.1f} st.' + ('  (przednia)' if przednia else ''))
    if przednia and (wolne is None or wolne + poch > 0):
        zle += 1
        print('    ŹLE: nie strzela poziomo przed dziób')

# ---------------- obrót wież o 360 stopni: obudowa i lufy nie wchodzą w kadłub
def siatka(wyb):
    v, f, m = [], [], 0
    for c in wyb:
        if not c.b:
            continue
        idx, b = np.concatenate(c.i), np.concatenate(c.b)
        p = np.r_[0, np.cumsum(b)]
        v.append(np.concatenate(c.v))
        f += [tuple(int(q) + m for q in idx[p[k]:p[k + 1]]) for k in range(len(b))]
        m += len(v[-1])
    return np.concatenate(v), f


print('obrót wież: kąty kursu, przy których wieża dotyka kadłuba (lufy w poziomie):')
for c in [c for c in W.CZESCI if c.dzial == 'Broń' and c.pivot is not None and c.pivot.ndim == 2 and 'Wyrzutnia' not in c.nazwa and not c.nazwa.endswith(' P')]:
    reszta = [d for d in W.CZESCI if d is not c and d.nazwa != 'Podstawa • ' + c.nazwa]
    v, f = siatka(reszta)
    kad = BVHTree.FromPolygons([Vector(p) for p in v], f)
    v, f = siatka([c])
    M = np.array(c.pivot)
    lok = (v - M[:3, 3]) @ np.linalg.inv(M[:3, :3]).T
    f = [s for s in f if lok[list(s), 2].min() > 1.0]        # stopa i pierścień stoją, obraca się obudowa z lufami
    kolizje = []
    for kat in range(0, 360, 10):
        k, q = math.cos(math.radians(kat)), math.sin(math.radians(kat))
        w = (lok @ np.array([[k, -q, 0], [q, k, 0], [0, 0, 1]]).T) @ M[:3, :3].T + M[:3, 3]
        if kad.overlap(BVHTree.FromPolygons([Vector(p) for p in w], f)):
            kolizje.append(kat if kat <= 180 else kat - 360)
    print(f'  {c.nazwa}: {kolizje or "nic"}')

# ---------------- struga silnika: walec o promieniu wylotu za dyszą
from ns_linie import SILNIK

(x, y, z), r, L = SILNIK
traf = Counter()
for a in np.linspace(0, math.tau, 48, endpoint=False):
    for q in (.5, .8, .95):
        o = (x - L - 1.2, y + math.cos(a) * r * .88 * q, z + math.sin(a) * r * .88 * q)
        for odch in (0, 4):                          # struga rozchyla się o kilka stopni
            k = Vector((-1, math.cos(a) * math.tan(math.radians(odch)), math.sin(a) * math.tan(math.radians(odch)))).normalized()
            co, d = pierwszy(o, k, 200)
            if co:
                traf[co] += 1
print('struga trafia w:', dict(traf) or 'nic')
zle += bool(traf)
# ---------------- dziury: z zewnątrz nie widać tylnych stron ścian
rng = np.random.default_rng(3)
tyly = Counter()
ile = 0
for k in range(26):
    d = rng.normal(size=3)
    d /= np.linalg.norm(d)
    u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0))
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    for _ in range(1500):
        o = np.array([rng.uniform(-160, 160), 0, 0]) + u * rng.uniform(-90, 90) + w * rng.uniform(-70, 70) - d * 600
        q, m, i, _ = drzewo.ray_cast(Vector(o), Vector(d))
        if q is None:
            continue
        ile += 1
        if m.dot(Vector(d)) > .02:
            tyly[nazwa[wl[i]]] += 1
print(f'tyły ścian widoczne z zewnątrz: {sum(tyly.values())} z {ile} promieni', dict(tyly.most_common(8)))

# ---------------- części bez styku z resztą okrętu
kaw, nr, wisi = [], 0, Counter()
for c in W.CZESCI:
    for v, b in zip(c.v, c.b):
        kaw.append((nr, len(b), c.nazwa, v))
        nr += len(b)
nr_kaw = np.concatenate([np.full(l, i) for i, (_, l, _, _) in enumerate(kaw)])
for i, (_, _, nz, v) in enumerate(kaw):
    pr = v[np.linspace(0, len(v) - 1, min(len(v), 24)).astype(int)]
    if not any(nr_kaw[f] != i for p in pr for _, _, f, _ in drzewo.find_nearest_range(Vector(p), .9)):
        wisi[nz] += 1
print('części bez styku (0,9 j.):', dict(wisi) or '-')
najw = tr.most_common(12)
print('najcięższe:', ', '.join(f'{a} {b}' for a, b in najw))
sys.exit(1 if zle else 0)
