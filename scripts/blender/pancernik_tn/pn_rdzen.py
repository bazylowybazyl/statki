"""Reaktor pod pokładem: w otworze między kulami B a cytadelą leżą ukośne belki pancerne, przez które widać pierścienie."""
import math

import numpy as np

import warsztat as W
from pn_linie import P0, P1, RDZEN, RDZEN_V
from powierzchnie import listwa, loft

X0, X1 = RDZEN
ZO, R = 6.0, 30.0


def brzeg(x):
    """Krawędź otworu na lewej burcie."""
    x = np.asarray(x, float)
    a, b = P0(x), P1(x)
    return a + (b - a) * RDZEN_V


def pierscien(x, dl, r, mat):
    W.obrot((x, 0, ZO), (1, 0, 0), [(0, r - 2), (0, r - .5), (.5, r), (dl - .5, r), (dl, r - .5), (dl, r - 2)], mat, 40, zamknij=False)


def reaktor():
    W.nowa('Systemy', 'Reaktor')
    n = 5
    w = (X1 - X0) / n
    for i in range(n):
        x = X0 + i * w
        if W.POZIOM > 1:
            W.obrot((x, 0, ZO), (1, 0, 0), [(0, R * .8), (w * .3, R * .8)], 'rdzen', 40, zamknij=False)
            W.obrot((x + w * .3, 0, ZO), (1, 0, 0), [(0, R), (w * .7, R)], 'grafit_j', 40, zamknij=False)
            continue
        W.obrot((x, 0, ZO), (1, 0, 0), [(0, R * .72), (w, R * .72)], 'grafit', 32)
        W.obrot((x + w * .06, 0, ZO), (1, 0, 0), [(0, R * .74), (0, R * .84), (w * .30, R * .84), (w * .30, R * .74)], 'rdzen_j' if i == 2 else 'rdzen', 40,
                zamknij=False)
        pierscien(x + w * .40, w * .14, R * .97, 'stal')
        pierscien(x + w * .58, w * .30, R, 'grafit_j')
        for q in (.64, .77):
            pierscien(x + w * q, w * .06, R * 1.035, 'miedz')
        for k in range(10):
            a = math.tau * (k + .5) / 10
            c, s = math.cos(a), math.sin(a)
            W.belka((x + w * .36, c * R * .93, ZO + s * R * .93), (x + w * .92, c * R * .93, ZO + s * R * .93), 3, 3, 'tytan', (0, c, s))


def szyb():
    W.nowa('Systemy', 'Szyb reaktora')
    x = np.linspace(X0, X1, 8)
    b = brzeg(x)
    for s in (1, -1):
        t = b * (1, s, 1)
        loft(np.stack([t - (0, 0, 2), t * (1, 1, 0) + (0, 0, -20), t * (1, 1, 0) + (0, s * 2, -20), t + (0, s * 2, -2)], 1), 'grafit', False)
        for z, r, m in ((b[:, 2].min() - 9, 1.9, 'miedz'), (b[:, 2].min() - 15, 1.5, 'stal'), (b[:, 2].min() - 21, 2.1, 'miedz')):
            W.rura([(X0, s * (b[0, 1] - 3), z), (X1, s * (b[-1, 1] - 3), z)], r, m, 8, 12)
    for q, d in ((X0, -2), (X1, 2)):
        e = brzeg(np.array(q))
        z0 = float(P0(np.array(q))[2])
        loft(np.array([[(q + k, -e[1], e[2] - 1.6), (q + k, 0, z0 - 1.6), (q + k, e[1], e[2] - 1.6), (q + k, e[1], -20), (q + k, -e[1], -20)] for k in (0, d)]), 'grafit', False)
    loft(np.array([[(q, -44, -28), (q, 44, -28), (q, 44, -25), (q, -44, -25)] for q in (X0, X1)]), 'wnetrze', False)


def belki():
    """Pięć belek pancernych w łagodny grot ku dziobowi, równo z pokładem; każda stoi na ukos jak żaluzja."""
    n = 5
    t = np.linspace(-1, 1, 15)
    k = np.abs(t)
    for i in range(n):
        x = X0 + (X1 - X0 - 11) * (i + .5) / n + 1.0
        e = brzeg(np.array(x))
        zs = float(P0(np.array(x + 6))[2])
        P = np.c_[x + 10 * (1 - k), t * (e[1] + 1.5), e[2] + (zs - e[2]) * (1 - k ** 2) - 1.4]
        W.nowa('Kadłub', f'Belka reaktora {i + 1}')
        g = np.tile((.56, 0, .83), (15, 1))
        listwa(P, 5.0, 2.6, 'popiel_c', g, .5)
        listwa(P, 3.8, 1.2, 'kosc_c', g, .3, 2.5)
        listwa(P[1:-1] + (1.7, 0, -1.2), .7, 1.0, 'zloto', g[1:-1], .1, 2.9)
    W.nowa('Kadłub', 'Rama reaktora')
    x = np.linspace(X0 - 1, X1 + 1, 12)
    for s in (1, -1):
        listwa(brzeg(x) * (1, s, 1) + (0, 0, .4), 4.6, 2.6, 'kosc_j', (0, 0, 1), .6)
        listwa(brzeg(x) * (1, s, 1) - (0, s * 2.7, .4), .9, 1.8, 'okno_c', (0, 0, 1), .1)
    for q in (X0, X1):
        e, z0 = brzeg(np.array(q)), float(P0(np.array(q))[2])
        t = np.linspace(-1, 1, 11)
        listwa(np.c_[0 * t + q, t * (e[1] + 2), e[2] + (z0 - e[2]) * (1 - t * t) + .4], 4.6, 2.8, 'kosc_j', (0, 0, 1), .6)


def zbuduj():
    with W.srodek():
        reaktor()
        szyb()
        belki()
