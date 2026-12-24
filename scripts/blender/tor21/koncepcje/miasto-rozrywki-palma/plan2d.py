# Plan palmy z góry: dziś i po zmianie, kilka sekund.   python plan2d.py [stary]
import sys, time
from pathlib import Path
import numpy as np
from PIL import Image
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(TU.parents[1] / 'wspolne')]
import uklad as U
KAT = TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/palma'
KR = 8.0; x, g = np.arange(11800, 20200, KR), np.arange(1500, 9400, KR); X, G = np.meshgrid(x, g); mix = lambda a, b, t: a * (1 - t[..., None]) + np.array(b) * t[..., None]


def palma(K, X, G, C, E):
    """Barwy nowej palmy na tablicy C (i światło nocy E)."""
    u, v = U.w_osi(X, G); m = (np.hypot(u, v) < 3200) & (u > -2400); o = K.opisz(u[m], v[m]); c = C[m]; b = o['brzeg']; g_ = np.maximum(o['krawedz'], np.where(o['grani'] > 0, 60, -99)); wys = o['woda'] > 0
    c[(b <= 0) & wys] = c[(b <= 0) & wys] * .72 + np.array((.10, .62, .62)) * .28; c[(b <= 0) & ((o['pole'] % 1 > .955) | (o['pole'] % 1 < .02)) & (o['pole'] > .9)] = (.88, .94, .94); c[(b > 0) & o['plaza']] = (.88, .78, .58); l = (b > 0) & ~o['plaza']; c[l] = (.13, .27, .07); c[l & ((g_ < 9) | (np.abs(g_ - 40) < 9))] = (.84, .80, .71); w = np.abs(v[m]); c[l & (o['grani'] > 0)] = (.80, .77, .68); c[l & (o['grani'] > 0) & (w > 36) & (w < 60)] = (.13, .27, .07); c[l & (o['grani'] > 0) & (w < 26) & (u[m] > -2150)] = (.25, .80, .78); n = K.nerw(o) > 0; c[n] = (.25, .80, .78); C[m] = c
    if E is not None: e = E[m]; e[(b <= 0) & wys] = c[(b <= 0) & wys] * .75; e[n] = c[n]; e[l & (w < 26) & (u[m] > -2150)] = (.25, .80, .78); e[l & (g_ < 9) & (o['grani'] <= 0)] = (.5, .32, .13); E[m] = e


def barwa(nowa):
    K = None
    if nowa: import ksztalt as K; K.wstaw()
    L, H = U.lad(X, G), U.wysokosc(X, G); d = np.maximum(-L, 0); w = mix(np.full((*X.shape, 3), (.36, .80, .74)), (.05, .52, .56), np.clip(d / 60, 0, 1)); w = mix(w, (.02, .24, .38), np.clip((d - 60) / 220, 0, 1)); w = mix(w, (.01, .13, .27), np.clip((d - 280) / 500, 0, 1)); C = np.zeros((*X.shape, 3)); C[:] = (.10, .20, .07); s = U.piasek(X, G); C[L < s] = (.86, .76, .56); C = np.where((L <= 0)[..., None], w, C)
    if nowa: palma(K, X, G, C, None)
    else: C[U.palma_lad(X, G) > 0] = (.80, .77, .68); C[(U.w_palmie(X, G) > 0) & (L <= 0)] = (.25, .80, .78)
    gx, gy = np.gradient(H, KR); return np.clip(C * np.clip(1 + .22 * gx - .30 * gy, .35, 1.5)[..., None], 0, 1), H


if __name__ == '__main__':
    t = time.time(); C, H = barwa('stary' not in sys.argv); Image.fromarray((C ** .6 * 255).astype('u1')).save(KAT / ('_plan-stary.png' if 'stary' in sys.argv else '_plan.png')); print(round(time.time() - t, 1), 's')
