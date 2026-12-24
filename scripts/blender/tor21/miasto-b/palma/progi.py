# PALMA · progi zatok: mury łukowych wodospadów od liścia do liścia, po dwie półki, i tarasy wokół szczytu. Profil jak w projekcie (palma.py: zatoki),
# bo wodę o tym profilu rysuje część „morze” 4–9 m przed murem. Każdy próg to osobny model: łuki są różne, a styk z liśćmi ma być dokładny.
import numpy as np
from siatka import *
import ksztalt as K
from ksztalt import U
from grunt import drzewa


def _probki(p, poziom):
    """Numery punktów korony dla poziomu szczegółów."""
    n = len(p['l']); krok = (1, 2 if p['nj'] < 8 else 3, 7)[poziom]; return np.unique(np.concatenate([np.arange(0, n - 1, krok), [n - 1]])) if n - 1 >= 4 * krok or poziom < 2 else np.unique(np.linspace(0, n - 1, 5).astype(int))


def prog(p, s, poziom):
    """→ (siatka względem środka korony, środek (x, g), drzewa); z = 0 na niższym lustrze."""
    j = _probki(p, poziom); l, N2 = K.xy(p['l'], s), K.kier(p['N'], s); s0 = l[len(l) // 2]; P = l[j] - s0; N = N2[j]; n = len(P); g = los(71, p['nj'], p['k'], s + 1); b = Siatka(); waski = p['nj'] == 8; c = 5.0 if waski else 10.0; sucho = ~p['mok'][j] if waski else np.zeros(n, bool); sm = (sucho[:-1] & sucho[1:])[:, None]; top = 80.0
    w = lambda a, z: np.where(sucho, a, z); kol = lambda a, z: np.where(sm, np.asarray(a, float), np.asarray(z, float)); ziel = np.where(np.repeat(g.random(n // 2 + 1), 2)[:n - 1, None] < .72, np.asarray(ZIELEN, float), np.asarray(KREM, float))
    pr = [(-5, top - 3, JASNY), (-5, top + 1, JASNY)]
    for t in range(3):
        T, o = top - 27 * t, (0, 2 + c, 4 + 2 * c)[t]; d = T - 27 if t < 2 else -3.0; e = (2 + c, 4 + 2 * c, 0)[t]; g0 = T + (1 if t == 0 else .6)
        if poziom == 0: pr += [(o + w(2.2, 0), g0, JASNY), (o + w(2.7, .5), T + w(-3.6, -2.5), kol(SPOD, CIEPLE2)), (o + .5, T + w(-3.9, -2.6), CIEPLE2), (o + .5, T + w(-5.4, -4.0), kol(OKNA, TON)), (o + w(.9, 2), d + 5, kol(OKNA, JASNY) if t < 2 else kol(OKNA, TON)), (o + w(1.2, 2), d, kol(ziel, JASNY))]
        elif poziom == 1: pr += [(o + w(2.4, .2), g0, JASNY), (o + w(2.0, .5), T + w(-6.2, -3.8), kol(CIEPLE2, TON) if t else CIEPLE2), (o + .7, T + w(-8.2, -6.0), kol(OKNA, TON)), (o + w(1.2, 2), d, kol(ziel, JASNY))]
        else: pr += [(o + 1, g0, JASNY), (o + 1.4, T + w(-8.5, -6.0), kol(OKNA, TON)), (o + 1.8, d, kol(ZIELEN, JASNY))]
    pr[-1] = (*pr[-1][:2], None); R = [np.column_stack([P + N * np.broadcast_to(np.asarray(o, float), (n,))[:, None], np.broadcast_to(np.asarray(z, float), (n,))]) for o, z, _ in pr]
    for i, (A, B) in enumerate(zip(R, R[1:])):
        do = np.broadcast_to(np.asarray(pr[i + 1][0], float) - np.asarray(pr[i][0], float), (n,)); dz = B[:, 2] - A[:, 2]; wierzch = i > 0; no = np.column_stack([N * -dz[:, None], do]) if wierzch else np.column_stack([-N, 0 * dz]); b.pasmo(A, B, pr[i][2], jedn(no))
    if poziom < 2:                                                           # końce muru: pionowa ściana do płaszczyzny korony
        t = jedn(np.column_stack([np.gradient(P, axis=0), 0 * dz]))
        for e, zn in ((0, -1), (-1, 1)):
            tyl = R[0][e][:2]; Q = [(*q[e][:2], q[e][2]) for q in R[1:]]
            for a, q in zip(Q, Q[1:]):
                if abs(a[2] - q[2]) > .1: b.czworokaty([[a, q, (*tyl, q[2]), (*tyl, a[2])]], JASNY, t[e] * zn)
    D = None
    if poziom == 0:
        # Żebra na ścianach i zęby na koronie dzielą wodę na strugi; na półkach donice z palmami.
        i = np.arange(1, n - 1, 2); kat = np.arctan2(N[:, 0], -N[:, 1]); m = i[~sucho[i]]
        for t in range(3):
            o = (0, 2 + c, 4 + 2 * c)[t]; z0, z1 = (top - 27 * (t + 1) if t < 2 else -2.0), top - 27 * t - 4.2; q = m if t < 2 or len(m) < 3 else m
            if len(q): b.pudla(np.column_stack([P[q] + N[q] * (o + 1.7), np.full(len(q), z0)]), (1.3, 1.9, z1 - z0), JASNY, kat[q], bez='dy')
            u = m[::2]
            if len(u) and t == 0: b.pudla(np.column_stack([P[u] + N[u] * -1.6, np.full(len(u), top - .5)]), (1.5, 5.4, 3.4), JASNY, kat[u])
        q = i[sucho[i]]
        for t in range(3):                                                    # suche tarasy: stropy i przegrody jak w licu
            o = (0, 2 + c, 4 + 2 * c)[t]; z0 = top - 27 * (t + 1) if t < 2 else 0.0
            if len(q): b.pudla(np.column_stack([P[q] + N[q] * (o + 1.3), np.full(len(q), z0)]), (.8, 1.8, 21.6 if t < 2 else 22), BIEL, kat[q], bez='dgy')
            for h in (7.2, 14.4):
                f = np.flatnonzero(np.diff(np.concatenate([[0], sucho.astype(int), [0]])))
                for a, e in zip(f[::2], f[1::2]):
                    if e - a < 3: continue
                    A, B, C = (np.column_stack([P[a:e] + N[a:e] * (o + v), np.full(e - a, z0 + h + y)]) for v, y in ((2.1, -.4), (2.1, .7), (.7, .7))); nn = np.column_stack([N[a:e], np.zeros(e - a)]); b.pasmo(A, B, BIEL, nn); b.pasmo(B, C, KREM, (0, 0, 1))
        kep = np.convolve(g.random(n + 8), np.ones(9) / 9, 'valid') > .56 if not waski else sucho; D = []
        for d, z in ((2 + c * .5, 27), (4 + c * 1.5, 54)):
            f = np.flatnonzero(np.diff(np.concatenate([[0], kep.astype(int), [0]])))
            for a, e in zip(f[::2], f[1::2]):
                for x in range(a, e - 2, 3): zywoplot(b, np.column_stack([P[x:x + 3] + N[x:x + 3] * (d + c * .18), np.full(3, top - z + .3)]), 2.6 if waski else 4.0, 2.4, ZIELEN, x + int(z))
            m = kep & (g.random(n) < .8); D.append(drzewa(np.column_stack([P[m] + N[m] * d, np.full(m.sum(), top - z)]), 11, dict(palma=3, krzew=3, bananowiec=1.5), g))
        D = np.concatenate(D)
    return b, s0, D


if __name__ == '__main__':
    T = np.array([[prog(p, 1, k)[0].ile for k in range(3)] for p in K.progi()]); print(T.tolist(), T.sum(0) * 2)
