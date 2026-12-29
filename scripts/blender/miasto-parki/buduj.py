# PARKI I WESOŁE MIASTECZKO — modele do gry: `dema/budynki-miasta/tn2/tn-bo-park-<nazwa>.glb` + `.json` (umowa tn-1), wpis w `spis-osobne.json`.
#   blender -b --factory-startup -t 2 --python-exit-code 1 --python scripts/blender/miasto-parki/buduj.py -- [park|lunapark] [tylko=staw,altana] [promieni=32]
# Blender liczy tu tylko światło otoczenia (ile nieba widać z wierzchołka); siatki i zapis pliku robi czysty numpy (`siatka.py`).
import json, math, sys, time
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.path.insert(0, str(TU)); REPO = TU.parents[2]; OUT = REPO / 'dema/budynki-miasta/tn2'
import siatka as SI, czesci as CZ, zielen as ZI
from mathutils import Vector
from mathutils.bvhtree import BVHTree

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; P = dict(a.split('=', 1) for a in A if '=' in a); CO = [a for a in A if '=' not in a] or ['park']
PROMIENI, ZASIEG = int(P.get('promieni', 32)), 2.6


def nieba(D, bez=('szklo', 'swiatlo')):
    """0…1 na narożnik: udział promieni bez trafienia (bliskie trafienia ważą mocniej). Woda i lampy nie zasłaniają."""
    X, N = D[:, :3], D[:, 3:6]; T = X.reshape(-1, 3, 3); r = np.round(D[::3, 13]); T = T[~np.isin(r, [SI.R[b] for b in bez])]; u, inv = np.unique(np.round(T.reshape(-1, 3), 3), axis=0, return_inverse=True); W = np.concatenate([u, [(-400, -400, .1), (400, -400, .1), (400, 400, .1), (-400, 400, .1)]]); n = len(u); F = np.concatenate([inv.reshape(-1, 3), [(n, n + 1, n + 2), (n, n + 2, n + 3)]])
    B = BVHTree.FromPolygons(W.tolist(), F.tolist()); sr = np.repeat(X.reshape(-1, 3, 3).mean(1), 3, 0); S = X + (sr - X) * np.minimum(.08, .03 / np.maximum(np.linalg.norm(sr - X, axis=1, keepdims=True), 1e-6))
    _, pi, od = np.unique(np.concatenate([np.round(X, 2), np.round(N, 1)], 1), axis=0, return_index=True, return_inverse=True); od = od.reshape(-1)
    a, b = (np.arange(PROMIENI) + .5) / PROMIENI, np.arange(PROMIENI) * .61803398875 % 1; q, f = np.sqrt(a), b * 2 * math.pi; K = np.stack([q * np.cos(f), q * np.sin(f), np.sqrt(1 - a)], 1); los = np.random.default_rng(5); wy = np.empty(len(pi)); ray = B.ray_cast
    for j, i in enumerate(pi):
        n = N[i]; h = (0, 0, 1) if abs(n[2]) < .9 else (1, 0, 0); t = np.cross(h, n); t /= np.linalg.norm(t); w = np.cross(n, t); c, s = math.cos(k := los.uniform() * 6.283), math.sin(k); d = K[:, :1] * (c * t + s * w) + K[:, 1:2] * (c * w - s * t) + K[:, 2:] * n; o = Vector(S[i] + n * .012); z = 0.0
        for v in d.tolist():
            e = ray(o, v, ZASIEG)[3]
            if e is not None: z += 1 - (e / ZASIEG) ** 1.4
        wy[j] = 1 - z / PROMIENI
    return np.clip(wy, 0, 1)[od]


def zapisz(nazwa, f, opis):
    t = time.time(); M = {l: f(l) for l in (0, 1)}; D = {f'lod{l}': M[l].tablica() for l in M}; plik = f'tn-bo-{nazwa}'; L = SI.zapisz_glb(OUT / f'{plik}.glb', {k: (v, nieba(v)) for k, v in D.items()}); V = D['lod0']; mn, mx = V[:, :3].min(0), V[:, :3].max(0)
    m = dict(umowa='tn-1', nazwa=plik, typ='bo', klasa='osobna', ziarno=1, styl='terranova-osobne', plik=f'{plik}.glb', bajty=(OUT / f'{plik}.glb').stat().st_size, zrodlo='scripts/blender/miasto-parki', opis=opis, zakres=dict(min=[round(float(v), 2) for v in mn], max=[round(float(v), 2) for v in mx]), wysokosc=round(float(mx[2]), 2), wysokoscBezPary=round(float(mx[2]), 2), kondygnacje=1, luk=False, ciecie=0,
             dzialka=[round(float(mx[k] - mn[k]), 2) for k in (0, 1)], xMin=round(float(mn[0]), 2), xMax=round(float(mx[0]), 2), front=round(float(mn[1]), 2), lod0=L['lod0'], lod1=L['lod1'], paleta=list(SI.PALETA), podstawa=False, punkty=[], ruch=M[0].ruch)
    (OUT / f'{plik}.json').write_text(json.dumps(m, ensure_ascii=False, indent=1), encoding='utf-8'); print('BO %-26s lod0 %6d  lod1 %5d trójkątów  %7d B  h %.1f m  %.1f s' % (plik, L['lod0']['trojkaty'], L['lod1']['trojkaty'], m['bajty'], m['wysokosc'], time.time() - t), flush=True); return m


ZESTAWY = {'park': lambda: {'park-' + k: v for k, v in {**CZ.MODELE, **ZI.MODELE}.items()}}
def _luna():
    import lunapark as LU; return {'lunapark-' + k: v for k, v in LU.STOJA.items()}
ZESTAWY['lunapark'] = _luna
tylko = set(P['tylko'].split(',')) if P.get('tylko') else None; nowe = {}
for c in CO:
    for n, f in ZESTAWY[c]().items():
        if tylko and n.split('-', 1)[1] not in tylko: continue
        m = zapisz(n, f, (f.__doc__ or '').strip().split('\n')[0]); nowe[m['nazwa']] = dict(budowla=n, dzialka=m['dzialka'], rzut=m['dzialka'], wysokosc=m['wysokosc'], wysokoscBezPary=m['wysokosc'], lod0=m['lod0']['trojkaty'], lod1=m['lod1']['trojkaty'], bajty=m['bajty'])
s = OUT / 'spis-osobne.json'; S = json.loads(s.read_text(encoding='utf-8')); S['modele'] = sorted(set(S['modele']) | set(nowe)); S['opis'].update(nowe); s.write_text(json.dumps(S, ensure_ascii=False, indent=1), encoding='utf-8')
