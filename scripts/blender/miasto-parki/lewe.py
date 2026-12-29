# PARKI — ściany na lewą stronę. Gra rysuje tylko prawą stronę trójkąta, a podgląd Blendera obie, więc odwrócony dach wychodzi dopiero w grze.
# Z tyłu każdego trójkąta idą promienie w górną połowę świata; gdy dolatują do nieba, kamera nad ziemią zobaczyłaby w tym miejscu dziurę.
#   blender -b --factory-startup -t 2 --python scripts/blender/miasto-parki/lewe.py -- [tylko=kawiarnia,staw] [lod=0]
import math, sys
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, str(Path(__file__).resolve().parent))
import siatka as SI, czesci as CZ, lunapark as LU, zielen as ZI
o = dict(q.split('=', 1) for q in sys.argv[sys.argv.index('--') + 1:] if '=' in q); lod = int(o.get('lod', 0)); M = {**CZ.MODELE, **ZI.MODELE, **{'l-' + k: v for k, v in {**LU.STOJA, **LU.RUCH}.items()}}
K = 24; i = np.arange(K); a = i * 2.39996; z = .08 + .90 * (i + .5) / K; r = np.sqrt(1 - z * z); KIER = np.stack([r * np.cos(a), r * np.sin(a), z], 1); razem = 0
for k in (o['tylko'].split(',') if 'tylko' in o else M):
    s = M[k](lod); D = np.concatenate(s.cz); T = D[:, :3].reshape(-1, 3, 3); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); pole = np.linalg.norm(fn, axis=1) / 2; fn = fn / np.maximum(2 * pole, 1e-12)[:, None]; c = T.mean(1)
    # ziemia zasłania to, co pod nią: gruba płyta na poziomie trawnika
    g = 400.0; P = np.concatenate([T.reshape(-1, 3), [(-g, -g, .13), (g, -g, .13), (g, g, .13), (-g, g, .13)]]); n = len(T); F = [tuple(range(3 * q, 3 * q + 3)) for q in range(n)] + [(3 * n, 3 * n + 1, 3 * n + 2), (3 * n, 3 * n + 2, 3 * n + 3)]
    B = BVHTree.FromPolygons([tuple(p) for p in P], F); zle = {}
    # trzciny i trawy to pary płatków w obie strony: tył jednego zasłania drugi; liście krzewów leżą na ciemnym rdzeniu
    _, nr, ile = np.unique(np.round(c, 3), axis=0, return_inverse=True, return_counts=True); para = ile[nr.ravel()] > 1; lisc = D[::3, 13] % 32 == SI.R['zielen']
    for q in range(n):
        if pole[q] < 4e-4 or c[q][2] < .14 or para[q] or lisc[q]: continue
        w = -(KIER @ fn[q]); m = KIER[w > .15]; ww = w[w > .15]; st = Vector(c[q] - fn[q] * .004); v = 0.0
        for d, u in zip(m, ww):
            if B.ray_cast(st, Vector(d))[0] is None: v += u
        if v > .6: kl = (int(D[3 * q, 13]), tuple(np.round(D[3 * q, 10:13], 2))); e = zle.setdefault(kl, [0.0, 0, c[q], fn[q]]); e[0] += pole[q]; e[1] += 1
    for (rola, kol), (p, ile, gdzie, nn) in sorted(zle.items(), key=lambda e: -e[1][0])[:6]:
        if p > .02: razem += 1; print('LEWA %-16s %-13s %s  %.2f m²  %d tr.  np. %s normalna %s' % (k, SI.PALETA[rola % 32], kol, p, ile, np.round(gdzie, 1), np.round(nn, 1)), flush=True)
print('KONIEC, wpisów', razem, 'lod', lod)
