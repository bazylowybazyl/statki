# -*- coding: utf-8 -*-
"""KONTROLA OKIEN: ile każdej tafli zasłania bryła tuż przed nią. Tafla jest cięciwą, a obły mur o innym podziale wychodzi przed nią
w środku: z ulicy okno jest wtedy pocięte białymi pasami. Z tafli idą promienie na wprost, trafienie do metra to zasłona.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/zakryte_okna.py -- tn-bo-bank …    (nazwa z tn2/ albo ścieżka bez .glb)

Do 15% to słupki, żebra i barierki. Więcej — wypisuje miejsca: (x, y, z) środka, ile procent tafli i jaka rola ją zasłania."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from tn_obraz import PALETA, TN2, czytaj_glb  # noqa: E402

SZKLO = [i for i, r in enumerate(PALETA) if r in ('okno', 'okno-klatka', 'szklo', 'drzwi', 'witryna', 'okno-biuro', 'szklo-hali', 'szyba')]
for pl in sys.argv[sys.argv.index('--') + 1:]:
    p = pl if os.path.isabs(pl) or '/' in pl else os.path.join(TN2, pl)
    for wezel in ('blisko',) if p.endswith('-blisko') else ('lod0', 'lod1'):
        (A, idx), = czytaj_glb(p + '.glb')[wezel]
        P = A['POSITION']
        P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
        rola = np.round(A['_ROLA'][:, 0]).astype(int) % 32
        r3 = rola[idx[:, 0]]
        stoi = (r3 != 25) & (np.round(A['_RUCH'][:, 0]).astype(int)[idx[:, 0]] == 0 if '_RUCH' in A else True)      # bez pary i części w ruchu
        idx, r3 = idx[stoi], r3[stoi]
        b = BVHTree.FromPolygons([Vector(v) for v in P.tolist()], idx.tolist())
        # tafla = wyspa trójkątów o wspólnych wierzchołkach
        wyspa = np.arange(len(P))
        t = idx[np.isin(r3, SZKLO)]
        for _ in range(64):
            m = wyspa[t].min(1)
            st = wyspa.copy()
            for k in range(3):
                np.minimum.at(wyspa, t[:, k], m)
            if (st == wyspa).all():
                break
        tafle = {}
        for tr in t:
            a, c, d = P[tr]
            n = np.cross(c - a, d - a)
            pole = np.linalg.norm(n) / 2
            if pole < 0.02:
                continue
            n = Vector(n / (2 * pole))
            ile = int(np.ceil(np.sqrt(min(64, max(4, pole / 0.05)))))
            q = tafle.setdefault(int(wyspa[tr[0]]), [0, 0, {}, [], 0.0])
            q[4] += pole
            q[3].append((a + c + d) / 3)
            for i in range(ile):
                for j in range(ile - i):
                    u, v = (i + 1 / 3) / ile, (j + 1 / 3) / ile
                    h = b.ray_cast(Vector(a + (c - a) * u + (d - a) * v) + n * 0.003, n, 1.0)
                    q[0] += 1
                    if h[0] is not None and int(r3[h[2]]) not in SZKLO:
                        q[1] += 1
                        k = PALETA[int(r3[h[2]])]
                        q[2][k] = q[2].get(k, 0) + 1
        zle = sorted(((q[1] / q[0], tuple(int(round(float(w))) for w in np.mean(q[3], 0)), max(q[2], key=q[2].get), round(q[4], 1)) for q in tafle.values() if q[1] > 0.15 * q[0]), reverse=True)
        print('OKNA %-28s %-6s zasłonięte %d z %d' % (os.path.basename(p), wezel, len(zle), len(tafle)), [('%d%%' % (100 * z), m, r, '%s m²' % s) for z, m, r, s in zle[:7]] if zle else '')
