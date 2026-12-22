"""Reaktor w krótkim oknie pokładu: pierścienie, okna i rury w ścianach, dwa żebra pancerza nad oknem."""
import math

import numpy as np

import warsztat as W
from fg_linie import B1, P0, P1, REAKTOR, wierzch
from fg_poszycie import wneka
from powierzchnie import Krzywa, listwa, rama_na, ramy_krzywej

A, B = REAKTOR
R, Z = 5.3, 4.9                                 # promień i wysokość osi reaktora
ZEBRA = (A + 2.4, A + 7.2)


def reaktor():
    W.nowa('Systemy', 'Reaktor')
    n, x0, x1 = 3, A - .8, B + .8
    w = (x1 - x0) / n
    for i in range(n):
        x = x0 + i * w
        if W.POZIOM > 1:
            W.obrot((x, 0, Z), (1, 0, 0), [(0, R * .82), (w * .36, R * .82)], 'rdzen_j' if i == 1 else 'rdzen', 40, zamknij=False)
            W.obrot((x + w * .36, 0, Z), (1, 0, 0), [(0, R), (w * .64, R)], 'grafit_j', 40, zamknij=False)
            continue
        W.obrot((x, 0, Z), (1, 0, 0), [(0, R * .74), (w, R * .74)], 'grafit', 36)
        W.obrot((x + w * .06, 0, Z), (1, 0, 0), [(0, R * .76), (0, R * .84), (w * .27, R * .84), (w * .27, R * .76)],
                'rdzen_j' if i == 1 else 'rdzen', 44, zamknij=False)
        for t, dl, q, m in ((.37, .13, .965, 'stal'), (.54, .33, 1.0, 'grafit_j'), (.60, .06, 1.045, 'miedz'), (.76, .06, 1.045, 'miedz')):
            W.obrot((x + w * t, 0, Z), (1, 0, 0), [(0, R * q - .4), (0, R * q - .1), (.1, R * q), (w * dl - .1, R * q), (w * dl, R * q - .1),
                                                 (w * dl, R * q - .4)], m, 44, zamknij=False)
        for k in range(10):
            a = math.tau * (k + .5) / 10
            c, s = math.cos(a), math.sin(a)
            W.belka((x + w * .33, c * R * .95, Z + s * R * .95), (x + w * .93, c * R * .95, Z + s * R * .95), .62, .62, 'tytan', (0, c, s))


def sciany():
    W.nowa('Systemy', 'Ściany okna reaktora')
    x = np.linspace(A - 1.5, B + 1.5, 20)
    G, D = Krzywa(P1(x) - (0, .2, .5), x), Krzywa(P1(x) * (1, 1, 0) + (0, -.4, 6.4), x)
    wneka(G, D, A - .8, B + .8, zewn=(0, -1, 0), dl=4.6, gl=1.2, cof=.2, typy=('okna', 'rury', 'okna'), lampa='lampa_c', zap=(.2, .2))
    W.nowa('Kadłub', 'Rama okna reaktora')
    listwa(P1(x[1:-1]) + (0, -.1, -.15), .9, .75, 'kosc_j', (0, 0, 1), .14)
    listwa(P1(x[1:-1]) - (0, .62, .1), .24, .34, 'okno_c', (0, -1, 0), .03)
    y = np.linspace(0, float(P1(np.array(A))[1]) + .3, 8)
    for q, s in ((A - .5, 1), (B + .5, -1)):
        z = np.interp(y, [0, y[-1]], [float(P0(np.array(q))[2]), float(P1(np.array(q))[2])])
        listwa(np.c_[0 * y + q, y, z - .15], 1.1, .85, 'kosc_j', (0, 0, 1), .16)
        listwa(np.c_[0 * y + q + s * .62, y, z - .1], .2, .3, 'okno_c', (s, 0, 0), .03)
    W.nowa('Systemy', 'Przewody okna reaktora')
    for dy, z, r, m in ((1.1, 6.2, .40, 'miedz'), (1.5, 5.2, .32, 'stal')):
        W.rura([tuple(p) for p in P1(x) * (1, 1, 0) + (0, -dy, z)], r, m, 8, 0)


def zebra():
    """Dwa żebra: segmenty pancerza na ciemnym rdzeniu, mosiężny zwornik na środku, stopy przykręcone do górnej półki pancerza."""
    t = np.linspace(-1, 1, 33)
    k = np.abs(t)
    for i, x in enumerate(ZEBRA):
        yk = float(B1(np.array(x))[1]) + 1.5                # tu żebro dochodzi do półki
        v = .5
        for _ in range(8):
            q = wierzch.p(np.array(x), np.array(v))
            v += (yk - q[1]) / float(wierzch.p(np.array(x), np.array(1.0))[1] - wierzch.p(np.array(x), np.array(0.0))[1])
        stopa, n, _, _ = wierzch.ramka(np.array(x), np.array(v))
        z0, z1 = stopa[2] + 1.0, stopa[2] + 2.1
        Q = np.c_[x + 3.0 * (1 - k ** 1.35), t * yk, z0 + (z1 - z0) * (1 - k ** 2.2)]
        w = np.interp(k, [0, .3, 1], [1.7, 1.65, 2.3])
        G = np.tile((0.0, 0, 1), (len(t), 1))
        dl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
        kon = dl[-1] / 2
        dl = dl - kon

        def wyc(a, c, krok=.6):
            q = np.linspace(a, c, max(3, int((c - a) / krok) + 1))
            f = lambda K: np.stack([np.interp(q, dl, K[:, j]) for j in range(3)], 1)
            return f(Q), np.interp(q, dl, w), f(G)

        def pasmo(a, c, szer, h, mat, dh=0.0, faza=.06):
            q, ww, g = wyc(a, c)
            listwa(q, ww * szer[0] + szer[1], h, mat, g, faza, dh)
        W.nowa('Kadłub', f'Żebro {i + 1}')
        if W.POZIOM > 1:
            pasmo(-kon, kon, (1, 0), 1.0, 'kosc')
            continue
        pasmo(-kon, kon, (1, -.3), .30, 'popiel', faza=.08)
        pasmo(-kon, kon, (1, -.7), .55, 'grafit', .2)
        gran_ = np.linspace(1.4, kon - .9, 4)
        for z in (1, -1):
            zak = lambda a, c: (a, c) if z > 0 else (-c, -a)
            for a, c in zip(gran_, gran_[1:]):
                pasmo(*zak(a + .08, c - .08), (1, 0), .42, 'kosc', .66, faza=.12)
            q, ww, g = wyc(*zak(2.0, 4.4))                    # światło robocze w szczelinie
            T, S, N = ramy_krzywej(q, g)
            W.belka(q[0] - S[0] * (ww[0] / 2 - .25) + N[0] * .45, q[-1] - S[-1] * (ww[-1] / 2 - .25) + N[-1] * .45, .2, .22, 'swiatlo', tuple(N[0]))
            with W.uklad(rama_na(stopa * (1, z, 1), (1, 0, 0), n * (1, z, 1))):
                W.pud(0, 0, .2, 1.25, 3.5, 2.2, 'popiel', .18, .5)
                W.pud(0, 0, 1.2, 1.95, 2.5, 1.5, 'grafit_j', .16, .35)
                for a in (-1, 1):
                    for c in (-1, 1):
                        W.obrot((a * 1.45, c * .72, 1.25), (0, 0, 1), [(0, .2), (.12, .2), (.17, .15)], 'zloto', 8)
        with W.uklad(rama_na(Q[len(Q) // 2], (1, 0, 0), (0, 0, 1))):
            W.gran([(-1.3, -.95), (.2, -1.0), (1.7, 0), (.2, 1.0), (-1.3, .95), (-.55, 0)], .6, 1.25, 'zloto', .12)
            W.pud(.25, 0, 1.2, 1.3, .7, .3, 'swiatlo', 0)


def zbuduj():
    W.obie(sciany)
    with W.srodek():
        reaktor()
        W.nowa('Systemy', 'Dno okna reaktora')
        b = float(P1(np.array(A))[1]) + .6
        W.pud(.5 * (A + B), 0, .2, 1.4, B - A + 4, 2 * b, 'wnetrze', 0)
        W.nowa('Kadłub', 'Grodzie reaktora')
        for q, s in ((A - 1.2, -1), (B + 1.2, 1)):
            W.obrot((q, 0, Z), (s, 0, 0), [(0, R * 1.02), (.4, R * 1.10), (2.0, R * 1.10)], 'popiel', 40)
            W.pud(q + s * 1.2, 0, .3, float(P0(np.array(q))[2]) - .5, 1.6, 2 * b, 'grafit', 0)
        zebra()
