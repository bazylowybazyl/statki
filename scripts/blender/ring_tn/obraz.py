# OBRAZ KOŃCOWY: ekspozycja aparatu, potem bloom i krzywa barw gry (wzory z tor21/wspolne/render.py, tam z src/3d/tsl/bloomCompute.js i kolorGry.js).
import numpy as np


def aces(c): return np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1)
def srgb(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** .41666 - .055)


def _zmniejsz(a, h, w):
    def os(b, n, axis):
        m = b.shape[axis]; p = (np.arange(n) + .5) * m / n - .5; i = np.clip(np.floor(p).astype(int), 0, m - 1); f = p - np.floor(p); ks = [1, 1, 1]; ks[axis] = n
        return b.take(i, axis) * (1 - f.reshape(ks)) + b.take(np.minimum(i + 1, m - 1), axis) * f.reshape(ks)
    return os(os(a, h, 0), w, 1)


def bloom(o, sila=.38, prom=.4, prog=.9):
    lum = o @ np.array([.2126, .7152, .0722]); t = np.clip((lum - prog) / .01, 0, 1); h, w = round(o.shape[0] / 2), round(o.shape[1] / 2); a = _zmniejsz(np.minimum(o, 60) * (t * t * (3 - 2 * t))[..., None], h, w); wynik = np.zeros_like(o)
    for r, wsp in zip((6, 10, 14, 18, 22), (1.0, .8, .6, .4, .2)):
        a = _zmniejsz(a, h, w) if a.shape[:2] != (h, w) else a; k = np.exp(-.5 * (np.arange(-r + 1, r) / (r / 3)) ** 2); k /= k.sum()
        for ax in (1, 0):
            b = np.pad(a, [(r - 1, r - 1) if q == ax else (0, 0) for q in range(3)], 'edge'); a = sum(k[i] * b.take(range(i, i + a.shape[ax]), ax) for i in range(len(k)))
        wynik += _zmniejsz(a, *o.shape[:2]) * (wsp + (1.2 - wsp - wsp) * prom); h, w = round(h / 2), round(w / 2)
    return o + wynik * sila


def gotowy(o, ekspozycja=1.0, sila=.15): return srgb(aces(bloom(np.nan_to_num(o, nan=0, posinf=60).astype(np.float64) * ekspozycja, sila)))
