# KONTROLA PRZEJŚĆ: prawdziwe siatki stoczni kontra prostopadłościan okrętu prowadzony drogą. Bez karty i bez renderu.
#   blender -b -t 2 --factory-startup --python-exit-code 1 --python scripts/blender/stocznia_wojskowa/kontrola.py
# Dla każdej pozy (co ok. 100 m) najmniejsza odległość powierzchni pudła okrętu od budowli; wynik w metrach i nazwa najbliższej budowli.
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent)); sys.argv = sys.argv[:1] + ['--']
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import warsztat                                                     # noqa: F401
from blokada import LekkaPraca
import kadry
from miary import *
from scena import Scena


def drzewa(sc, bez=('grobla',)):
    """Siatki budowli jako drzewa przeszkód. Grobla pod drogą liczy się osobno, okręty i ruch wcale."""
    wy = []; okr = {'velox', 'niszczyciel', 'pancernik', 'aquila', 'augusta', 'tnGlowna', 'tnBateria', 'tnDzialko', 'mysliwiec'}
    for o in sc.kol.objects:
        if o.type != 'MESH' or o.data.name.split('.')[0] in okr or o.name.startswith(('statek', 'ludzik', 'wózek', 'dok21')) or o.name.split('.')[0] in bez: continue
        M = o.matrix_world; wy.append((o.name.split('.')[0], BVHTree.FromPolygons([M @ v.co for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])))
    return wy


def przejscie(sc, D, P, okret, z=0.0, kurs=None, zwis=None):
    """Prowadzi pudło okrętu po osi P (x, b). `kurs`: stały kąt albo None (dziobem wzdłuż drogi). Zwraca najmniejszy zapas [m], miejsce i budowlę."""
    L, S, H = OKRETY[okret]; dol, gora = zwis or (-H / 2, H / 2); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); naj = (9e9, None, ''); u = np.linspace(-.5, .5, max(5, int(L / .12) + 1)); q = [(a * L, b * S, c) for a in u for b in (-.5, 0, .5) for c in (dol, 0, gora) if b or c]
    for t in np.arange(0, d[-1], .10):
        p = np.array([np.interp(t, d, P[:, k]) for k in (0, 1)]); r = np.array([np.interp(min(t + .3, d[-1]), d, P[:, k]) - np.interp(max(t - .3, 0), d, P[:, k]) for k in (0, 1)]); f = np.arctan2(r[1], r[0]) if kurs is None else kurs; c, s = np.cos(f), np.sin(f)
        for a, b, h in q:
            w = Vector(sc.p((p[0] + c * a - s * b, p[1] + s * a + c * b, z + h)))
            for n, D_ in D:
                k = D_.find_nearest(w, naj[0] * .001 if naj[0] < 9e8 else 9.0)
                if k[3] is not None and k[3] * 1000 < naj[0]: naj = (k[3] * 1000, tuple(np.round(p, 2)), n)
    return naj


with LekkaPraca():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = Scena((0, 0, 0)); kadry.zbuduj(sc, dict(czesci=['pirs', 'grzbiet', 'basen', 'pochylnia', 'brama', 'kanal'], lot=(0, 60, 0, 0)), lambda *a: None); D = drzewa(sc); G = drzewa(sc, ()); G = [q for q in G if q[0] == 'grobla']; print('budowli', len(D))
    dr = droga(); t = np.linspace(0, 1, 2); start = np.array([[WYLOT - .175, B_GRACZA], [WYLOT + .6, B_GRACZA]])
    for nazwa, P, o, kw in (('wyjście z gniazda', start, 'velox', {}), ('wyjście z gniazda', start, 'niszczyciel', {}), ('basen, brama, wylot na kanał', dr[(dr[:, 0] > -5.5) & (dr[:, 0] < 16)], 'niszczyciel', {}), ('basen, brama, wylot na kanał', dr[(dr[:, 0] > -5.5) & (dr[:, 0] < 16)], 'velox', {}), ('basen, brama, wylot na kanał', dr[(dr[:, 0] > -5.0) & (dr[:, 0] < 16)], 'pancernik', dict(zwis=(-.077, .164))),
                            ('od nabrzeża przez bramę wielką', droga_kapitalna(), 'aquila', dict(zwis=(-.173, .224), bez=('nabrzeże Aquili',))), ('wodowanie, szpony odchylone', np.array([[AUGUSTA['x'], AUGUSTA['b'] + .6], [AUGUSTA['x'], 16.0]]), 'augusta', dict(kurs=np.pi, zwis=(-.25, .80), bez=('szpon', 'suwnice', 'wieże montażowe', 'łuki spawalnicze', 'pochylnia', 'wręgi Augusty', 'konstrukcja Augusty')))):
        bez = kw.pop('bez', ()); m, gdzie, co = przejscie(sc, [q for q in D if q[0] not in bez], P, o, **kw); g = przejscie(sc, G, P, o, **kw)[0] if o != 'augusta' else float('nan'); gdzie = tuple(float(q) for q in gdzie); print(f'KONTROLA {nazwa:34s} {o:12s} zapas {m:6.0f} m  przy {gdzie}  najbliżej: {co};  nad groblą {g:5.0f} m')
