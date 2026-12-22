"""Prześwity wież w zapisanej scenie: co 10 stopni obraca każdą wieżę i sprawdza, w co wchodzi.

blender --background <scena.blend> --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/wieze.py -- [wieze=<wzorzec nazwy>] [dz=0,2,4]
`dz` podnosi wieżę o tyle jednostek wzdłuż jej osi: tak dobiera się wysokość podstawy.
Kod wyjścia 1, gdy wieża przenika coś w spoczynku albo średnia lub obrona punktowa nie ma pełnego obrotu.
Wielkie wieże mają martwe pole tam, gdzie lufy trafiają na sąsiednią wieżę, mostek albo reaktor."""
import re
import sys
from math import radians

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
KROK = 10
PODSTAWY = {'Wieża główna': 'Barbeta główna', 'Wieża średnia': 'Podstawa średnia', 'Obrona ': 'Podstawa obrony '}


def dane(o):
    me = o.data
    me.calc_loop_triangles()
    v, t = np.empty(len(me.vertices) * 3), np.empty(len(me.loop_triangles) * 3, int)
    me.vertices.foreach_get('co', v)
    me.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3), t.reshape(-1, 3)


def os_wiezy(me, v):
    """Oś obrotu: prostopadła do wieńca, czyli do pierwszej bryły siatki. Działka pod dnem mają ją skośną."""
    n = max(me.polygons[0].vertices)
    for q in me.polygons:
        if min(q.vertices) > n:
            break
        n = max(n, *q.vertices)
    w = v[:n + 1]
    k = np.linalg.svd(w - w.mean(0))[2][2]
    return k if k @ v.mean(0) > 0 else -k


OB = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Panel')}
SIATKI = {n: dane(o) for n, o in OB.items()}
SWIAT = {}
for n, (v, t) in SIATKI.items():
    m = np.array(OB[n].matrix_world)
    SWIAT[n] = v @ m[:3, :3].T + m[:3, 3]
zle = 0
for n in sorted(OB):
    para = next((p for p in PODSTAWY if n.startswith(p)), None)
    if not para or not re.search(OPC.get('wieze', ''), n):
        continue
    v, t = SIATKI[n]
    c, r, k = np.array(OB[n].matrix_world.translation), np.linalg.norm(v, axis=1).max(), os_wiezy(OB[n].data, v)
    V, T, N, ile = [], [], [], 0
    for q in OB:                                        # otoczenie w zasięgu luf, bez własnej podstawy
        if q in (n, n.replace(para, PODSTAWY[para])):
            continue
        w = SWIAT[q][SIATKI[q][1]]
        ok = (w.min(1) < c + r).all(1) & (w.max(1) > c - r).all(1)
        if ok.any():
            V.append(SWIAT[q])
            T.append(SIATKI[q][1][ok] + ile)
            N += [q] * int(ok.sum())
            ile += len(SWIAT[q])
    oto = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(T).tolist())
    for dz in map(float, OPC.get('dz', '0').split(',')):
        kol = {}
        for a in range(0, 360, KROK):
            m = np.array(Matrix.Translation(Vector(c + k * dz)) @ Matrix.Rotation(radians(a), 4, Vector(k)))
            for _, j in BVHTree.FromPolygons((v @ m[:3, :3].T + m[:3, 3]).tolist(), t.tolist()).overlap(oto):
                kol.setdefault(a, set()).add(N[j])
        op = n + (f' +{dz:g}' if dz else '')
        print(f'{op}: ' + ('pełny obrót' if not kol else f'martwe pole {len(kol) * KROK} st.: ' + '; '.join(f'{a}: {", ".join(sorted(q))}' for a, q in sorted(kol.items()))))
        zle += not dz and (0 in kol or bool(kol) and para != 'Wieża główna')
print('BŁĘDY:', zle)
sys.exit(1 if zle else 0)
