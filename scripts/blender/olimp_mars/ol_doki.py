"""Doki eskorty w rowie burtowym: po trzy zatoki na burtę, w każdej mieści się cała fregata M-14 (160 j.)."""
import numpy as np

import warsztat as W
from ol_linie import ROW_D, ROW_G, przy
from ol_row import wneka
from ol_warsztat import Krzywa, bryla, lampki, listwa, polac, rama_na, sciany

DOKI = ((-506.0, -286.0), (-244.0, -24.0), (84.0, 304.0))
GL = 168.0                                                   # głębokość zatoki


def miejsce(a, b):
    """Środek stojącej fregaty: (x, y, z)."""
    x = .5 * (a + b)
    return x, float(przy(ROW_G, x)[1]) - 78, 3.0


def zatoka(nr, a, b):
    x = np.linspace(a, b, 9)
    G, D = ROW_G(x), ROW_D(x)
    y0 = float(min(G[:, 1].min(), D[:, 1].min())) - GL
    zg, zd = float(G[:, 2].min()) - 2, float(D[:, 2].max()) + 2
    W.nowa('Systemy', f'Dok {nr} wnętrze')
    if W.POZIOM > 1:
        sciany([(a, y0, zd), (b, y0, zd), (b, y0, zg), (a, y0, zg)], 'wnetrze', (0, 1, 0))
        sciany([(a, y0, zd), (b, y0, zd), (b, D[-1, 1], zd), (a, D[0, 1], zd)], 'grafit', (0, 0, 1))
        sciany([(a, y0, zg), (b, y0, zg), (b, G[-1, 1], zg), (a, G[0, 1], zg)], 'wnetrze', (0, 0, -1))
        for q, n in ((a, 1), (b, -1)):
            i = 0 if q == a else -1
            sciany([(q, y0, zd), (q, D[i, 1], zd), (q, G[i, 1], zg), (q, y0, zg)], 'grafit', (n, 0, 0))
        W.kwadrat(.5 * (a + b), y0 + 2, .5 * (zg + zd), 1, 1, 'okno')
    else:
        polac([(a, y0, zd), (b, y0, zd), (b, D[-1, 1] + 2, zd), (a, D[0, 1] + 2, zd)], (0, 0, 1), 80, 'pancerz', (1.5, 3), .2)
        polac([(a, y0, zg), (b, y0, zg), (b, G[-1, 1] + 2, zg), (a, G[0, 1] + 2, zg)], (0, 0, -1), 90, 'ciemny', (1.5, 3), 0)
        for q, n in ((a, 1), (b, -1)):
            i = 0 if q == a else -1
            polac([(q, y0, zd), (q, D[i, 1], zd), (q, G[i, 1], zg), (q, y0, zg)], (n, 0, 0), 70, 'pancerz', (1.5, 3), .4, os=(0, 1, 0))
            for y in (D[i, 1] - 34, D[i, 1] - 64, D[i, 1] - 94):       # pionowe świetlówki na ścianach bocznych
                with W.uklad(rama_na(np.array([q + n * 3.4, y, .5 * (zg + zd)]), (0, 0, 1), (n, 0, 0))):
                    W.pud(0, 0, -1, 3, zg - zd - 40, 7, 'grafit', .6, 2)
                    W.pud(0, 0, 2.8, 4.2, zg - zd - 50, 3, 'swietlowka' if y != D[i, 1] - 64 else 'led', 0)
        L = Krzywa(np.c_[x, np.full(9, y0 + 18), np.full(9, zg - 3)], x)
        K = Krzywa(np.c_[x, np.full(9, y0 + 18), np.full(9, zd + 3)], x)
        wneka(L, K, a + 6, b - 6, (0, 1, 0), 52, 16, 47, ('okna', 'wrota', 'okna', 'sprzet', 'okna', 'rury'), 'led')
        for y in (y0 + 44, y0 + 84, y0 + 124):              # świetlówki pod stropem
            W.pud(.5 * (a + b), y, zg - 6, zg - 2, b - a - 44, 10, 'grafit', 0, 2)
            W.pud(.5 * (a + b), y, zg - 7, zg - 5.8, b - a - 56, 5.4, 'swietlowka', 0)
        X, Y, Z = miejsce(a, b)                              # łoże fregaty: cztery szczęki u góry i u dołu
        for dx in (-46, 40):
            for s, z0, z1 in ((-1, zd, Z - 30), (1, zg, Z + 40)):
                p, q = min(z0, z1), max(z0, z1)
                W.gran(W.prostokat(X + dx, Y, 26, 34, 6), p, q, 'pancerz', 1.4)
                W.gran(W.prostokat(X + dx, Y, 34, 48, 8), (q - 7) if s < 0 else p, q if s < 0 else p + 7, 'stal', 1)
                lampki(rama_na(np.array([X + dx, Y + 17.4, .5 * (p + q)]), (1, 0, 0), (0, 1, 0)), 2, 'led')
    # jasna rama wylotu
    W.nowa('Kadłub', f'Dok {nr} rama')
    for A, z in ((G, -1), (D, 1)):
        P = A + (0, -3, z * 5)
        listwa(P, 13, 12, 'jasny', (0, 1, 0), 2)
    for i, q in ((0, a), (-1, b)):
        s = 1 if i == 0 else -1
        d = [(q - s * 2, D[i, 1] - 26, D[i, 2]), (q + s * 13, D[i, 1] - 26, D[i, 2]), (q + s * 13, G[i, 1] - 26, G[i, 2]), (q - s * 2, G[i, 1] - 26, G[i, 2])]
        g = [(q - s * 2, D[i, 1] + 10, D[i, 2]), (q + s * 9, D[i, 1] + 10, D[i, 2]), (q + s * 9, G[i, 1] + 10, G[i, 2]), (q - s * 2, G[i, 1] + 10, G[i, 2])]
        bryla(d, g, 'jasny', 2)
        if W.POZIOM < 2:
            for t, m in ((.24, 'led'), (.76, 'bialy')):
                p = D[i] + (G[i] - D[i]) * t
                lampki(rama_na(np.array([q + s * 4, p[1] + 10, p[2]]), (0, 0, 1), (0, 1, 0)), 3, m)


def zbuduj():
    def strona():
        for i, (a, b) in enumerate(DOKI):
            zatoka(i + 1, a, b)
    W.obie(strona)
