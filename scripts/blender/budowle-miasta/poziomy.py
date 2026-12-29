# -*- coding: utf-8 -*-
"""KONTROLA PRZEŁĄCZENIA: te same promienie przez dwa poziomy modelu. Przy zmianie poziomu nic nie może zniknąć ani zmienić koloru,
więc w tym samym miejscu ma być ta sama rola. Wypisuje, ile obrazu się różni, i miejsca, w których światło albo szkło zniknęło.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/poziomy.py -- <lod0 bez .glb>=<drugi plik bez .glb> …

Drugi plik kończy się na `-blisko` albo jest tym samym modelem (wtedy porównanie lod0 z lod1)."""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from tn_obraz import PALETA, czytaj_glb  # noqa: E402

WAZNE = {'okno', 'okno-klatka', 'szklo', 'drzwi', 'witryna', 'okno-biuro', 'szklo-hali', 'szyba', 'swiatlo', 'zar', 'ekran', 'neon-cyjan', 'neon-magenta', 'neon-koral',
         'neon-zloto', 'panel-pv', 'lampa-ostrz', 'zloto'}


def bryla(plik, wezel):
    (A, idx), = czytaj_glb(plik + '.glb')[wezel]
    P = A['POSITION']
    P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
    rola = np.round(A['_ROLA'][:, 0]).astype(int) % 32
    idx = idx[(rola[idx[:, 0]] != 25) & (np.round(A['_RUCH'][:, 0]).astype(int)[idx[:, 0]] == 0 if '_RUCH' in A else True)]
    return BVHTree.FromPolygons([Vector(v) for v in P.tolist()], idx.tolist()), rola[idx[:, 0]], P


def trafienie(b, rola, o, d):
    """Pierwsza ściana widziana od przodu (gra nie rysuje lewych stron)."""
    for _ in range(12):
        h = b.ray_cast(o, d)
        if h[0] is None:
            return None, None
        if h[1].dot(d) < 0:
            return h[0], PALETA[int(rola[h[2]])]
        o = h[0] + d * 0.002
    return None, None


for para in sys.argv[sys.argv.index('--') + 1:]:
    a, c = para.split('=')
    (b0, r0, P), (b1, r1, _) = bryla(a, 'lod0'), bryla(c, 'blisko' if c.endswith('-blisko') else 'lod1')
    mn, mx, n = P.min(0), P.max(0), 130
    ile, inne, udzial, znikle = 0, 0, {}, {}
    for az in range(22, 382, 45):
        for el in (30, 55):
            x, e = math.radians(az), math.radians(el)
            d = -Vector((math.cos(x) * math.cos(e), math.sin(x) * math.cos(e), math.sin(e)))
            u = Vector((0, 0, 1)).cross(d).normalized()
            v, R, s = d.cross(u), max(mx[0] - mn[0], mx[1] - mn[1]) * 0.6, Vector((0, 0, float(mx[2]) * 0.3))
            for i in range(n):
                for j in range(n):
                    o = s - d * 400 + u * ((i + .5) / n * 2 - 1) * R + v * ((j + .5) / n * 2 - 1) * R
                    (p, q0), (_, q1) = trafienie(b0, r0, o, d), trafienie(b1, r1, o, d)
                    if q0 is None and q1 is None:
                        continue
                    ile += 1
                    udzial.setdefault(q0, [0, 0])[0] += 1
                    udzial.setdefault(q1, [0, 0])[1] += 1
                    if q0 != q1:
                        inne += 1
                        if q0 in WAZNE and p is not None:
                            k = (q0, q1, round(p.x / 5) * 5, round(p.y / 5) * 5, round(p.z / 3) * 3)
                            znikle[k] = znikle.get(k, 0) + 1
    print('POZIOMY %-26s inna rola w %4.1f%% obrazu |' % (os.path.basename(a), 100 * inne / ile),
          ', '.join('%s %.1f→%.1f%%' % (k, 100 * w[0] / ile, 100 * w[1] / ile) for k, w in sorted(udzial.items(), key=lambda t: -t[1][0]) if k in WAZNE and max(w) > ile * 0.002 and abs(w[0] - w[1]) > 0.18 * max(w)))
    print('   znikło:', [(k, w) for k, w in sorted(znikle.items(), key=lambda t: -t[1])[:6]])
