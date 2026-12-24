# MIASTO ROZRYWKI · rastry układu (12 m) w pamięci na dysku: odległość od brzegu, wysokość, plaża, poziom basenu. Liczą się raz na zmianę uklad.py.
import hashlib
from pathlib import Path
import numpy as np
import uklad as U

KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/projekt'
KR, X0, X1, G0, G1 = 12.0, -1500.0, 38700.0, -996.0, 11500.0


def _licz():
    x, g = np.arange(X0, X1, KR), np.arange(G0, G1, KR); W = {k: np.empty((len(g), len(x)), np.float32) for k in ('H', 'L', 'S', 'W')}; ob = np.empty((len(g), len(x)), bool)
    for a in range(0, len(g), 130):
        s = slice(a, a + 130); X, G = np.meshgrid(x, g[s]); W['H'][s] = U.wysokosc(X, G); W['L'][s] = U.lad(X, G); W['S'][s] = U.piasek(X, G); W['W'][s] = U.wzgorza(X, G); ob[s] = U.obszar(X, G)
    return dict(W, ob=ob)


_M = None
def mapy():
    global _M
    if _M is None:
        n = hashlib.sha1((Path(U.__file__).read_bytes() + repr((KR, X0, X1, G0, G1)).encode())).hexdigest()[:10]; p = KAT / f'mapy-{n}.npz'
        if p.exists(): z = np.load(p); _M = {k: z[k] for k in z.files}
        else:
            KAT.mkdir(parents=True, exist_ok=True); [q.unlink() for q in KAT.glob('mapy-*.npz')]; _M = _licz(); np.savez(p, **_M)
    return _M


def czytaj(k, x, g, gladko=True):
    """Wartość rastra w punktach; `gladko` — dwuliniowo, inaczej najbliższa komórka (wysokości przy murach)."""
    a = mapy()[k]; i, j = (np.asarray(x, float) - X0) / KR, (np.asarray(g, float) - G0) / KR; i, j = np.clip(i, 0, a.shape[1] - 1.001), np.clip(j, 0, a.shape[0] - 1.001)
    if not gladko: return a[np.rint(j).astype(int), np.rint(i).astype(int)]
    i0, j0 = i.astype(int), j.astype(int); u, v = i - i0, j - j0; return (a[j0, i0] * (1 - u) + a[j0, i0 + 1] * u) * (1 - v) + (a[j0 + 1, i0] * (1 - u) + a[j0 + 1, i0 + 1] * u) * v
