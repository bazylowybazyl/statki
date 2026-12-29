# -*- coding: utf-8 -*-
"""KONTROLA LEWYCH STRON: ile powierzchni modelu widać od strony, której gra nie rysuje (dziura w obrazie). Promienie z ośmiu kierunków
i trzech wysokości kamery przez plik gry; ściany celowo dwustronne (druga tuż obok) pomija.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/lewe_strony.py -- tn-bo-bank …    (nazwa z tn2/ albo ścieżka bez .glb)

Do 0,1% to pojedyncze krawędzie. Więcej — wypisuje miejsca: ((numer roli, x, y, z), ile promieni)."""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from tn_obraz import TN2, czytaj_glb  # noqa: E402

for pl in sys.argv[sys.argv.index('--') + 1:]:
    p = pl if os.path.isabs(pl) or '/' in pl else os.path.join(TN2, pl)
    for wezel in ('blisko',) if p.endswith('-blisko') else ('lod0', 'lod1'):
        (A, idx), = czytaj_glb(p + '.glb')[wezel]
        P = A['POSITION']
        P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
        rola = np.round(A['_ROLA'][:, 0]).astype(int) % 32
        idx = idx[rola[idx[:, 0]] != 25]                    # para nie jest ścianą
        b = BVHTree.FromPolygons([Vector(v) for v in P.tolist()], idx.tolist())
        mn, mx, zle, ile, n = P.min(0), P.max(0), {}, 0, 110
        for az in range(0, 360, 45):
            for el in (8, 28, 52):
                a, e = math.radians(az), math.radians(el)
                d = -Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
                u = Vector((0, 0, 1)).cross(d).normalized()
                v, R, c = d.cross(u), max(mx[0] - mn[0], mx[1] - mn[1]) * 0.72, Vector((0, 0, float(mx[2]) * 0.3))
                for i in range(n):
                    for j in range(n):
                        h = b.ray_cast(c - d * 400 + u * ((i + .5) / n * 2 - 1) * R + v * ((j + .5) / n * 2 - 1) * R, d)
                        if h[0] is None:
                            continue
                        ile += 1
                        if h[1].dot(d) > 1e-3 and not any(f[1].dot(d) < -1e-3 for f in b.find_nearest_range(h[0], 0.004)):
                            k = (int(rola[idx[h[2]][0]]), round(h[0].x / 4) * 4, round(h[0].y / 4) * 4, round(h[0].z / 2) * 2)
                            zle[k] = zle.get(k, 0) + 1
        s = sum(zle.values())
        print('LEWE %-28s %-6s %5.2f%%' % (os.path.basename(p), wezel, 100 * s / max(1, ile)), sorted(zle.items(), key=lambda q: -q[1])[:8] if s > ile * 0.001 else '')
