"""Pas burtowy: ciemna wnęka biegnąca od nosa po dyszę, podzielona wręgami w liniach podziału pancerza."""
import numpy as np
from mathutils import Matrix

import linie as L
import warsztat as W
from powierzchnie import jedn, listwa, loft, rama_na
from powloki import CIECIA_B, _linie_blotnika, lampa
from przesla import Wneka, galeria
from warsztat import nowa, obie, obrot

PLAN = ['poklady', 'maszyny', 'rurociag', 'poklady', 'chlodnica', 'maszyny', 'poklady', 'rurociag', 'maszyny', 'poklady', 'chlodnica', 'poklady', 'maszyny']


def wneka():
    e = 1.0
    return Wneka(lambda x: L.KRAW(x) - (0, 0, e), lambda x: L.OBRYS(x) + (0, 0, e), -752, 600, (0, 1, 0), 10.5, .6)


def podzialy():
    """Położenia x wręg: tam, gdzie linie podziału pancerza schodzą do pasa, i w połowie długich odcinków."""
    x = [d[1] for d in _linie_blotnika()[1][1:-1]] + [float(L.B_KRAW(np.array(u))[0]) for u in CIECIA_B[1:-1]]
    x = sorted(q for q in x if -740 < q < 590)
    w = [-752.0]
    for q in x + [600.0]:
        if q - w[-1] > 150:
            w.append(w[-1] + (q - w[-1]) * .56)
        w.append(q)
    return w


def odcinek_hangaru(x):
    """Numer odcinka pasa w talii okrętu: tam są wrota hangaru."""
    return next(i for i in range(len(x) - 1) if x[i] < 30 < x[i + 1])


def pas_burtowy():
    G = wneka()
    lam = lampa()
    nowa('systemy', 'Pas burtowy')
    x = podzialy()
    s = [G.droga(q) for q in x]
    h = odcinek_hangaru(x)
    G.tlo(0, s[h])
    G.tlo(s[h + 1], G.L)
    G.krawedzie()
    G.odcinki(PLAN[:h], s[:h + 1], lam)
    G.odcinki(PLAN[h + 1:] + PLAN[:1], s[h + 1:], lam)
    hangar_burtowy(G, s[h] + 3, s[h + 1] - 3, lam)
    nowa('kadłub', 'Wręgi burtowe')
    for i, q in enumerate(s):
        M, H = G.rama(q)
        with W.uklad(M):
            W.pud(0, 0, -G.gl, 1.8, 6.4, H + 2.6, 'popiel', .8, 1.2)
            W.pud(0, 0, 1.5, 2.5, 2.6, H * .60, 'grafit_j', .3, .6)
            if i % 2:
                W.pud(0, -H * .5 + 3.4, 2.2, 3.0, 3.4, 1.6, lam, .1)
    # światła pozycyjne w zewnętrznych punktach burty
    for x in (-505.0,):
        M, H = G.rama(G.droga(x))
        with W.uklad(M):
            W.pud(0, 0, -G.gl, 1.2, 14, H * .8, 'tytan', .6, 2)
            W.pud(0, 0, 1.0, 2.0, 9, H * .42, lam, .3, 1.4)


GL_HANGARU = 44.0


def rama_pion(G, s, h=0.0):
    """Układ ściany wnęki z osią y w górę (`Wneka.rama` pilnuje osi x ku dziobowi, więc na burcie ma y w dół)."""
    c, y, z, H = G.uklad(s)
    return rama_na(c[0] + z[0] * h, np.cross(y[0], z[0]), z[0]), float(H[0])


def hangar_burtowy(G, s0, s1, lam):
    """Hangar w talii okrętu: otwarta, oświetlona hala w pasie burtowym, trzy myśliwce na pozycjach startowych."""
    nowa('systemy', 'Hangar burtowy')
    s = G.krok(s0, s1, 8)
    c, y, z, H = G.uklad(s)
    pol = lambda k, dy, h: c + y * (k * H + dy)[:, None] + z * h
    d = GL_HANGARU
    q0 = np.full(len(s), 0.0)
    for k, a, b, m in ((-.5, 1.4, -.8, 'popiel'), (.5, .8, -1.4, 'grafit_j')):      # podłoga i strop
        loft(np.stack([pol(k, q0 + a, -1.0), pol(k, q0 + a, -d), pol(k, q0 + b, -d), pol(k, q0 + b, -1.0)], 1), m, False)
    loft(np.stack([pol(.5, q0 + .8, -d), pol(.5, q0 + .8, -d - 2.5), pol(-.5, q0 - .8, -d - 2.5), pol(-.5, q0 - .8, -d)], 1), 'grafit', False)
    for q in (s0 - 1.0, s1 + 1.0):                                                    # ściany boczne
        M, h = G.rama(q)
        with W.uklad(M):
            W.pud(0, 0, -d, -1.0, 2.0, h + 1.6, 'grafit', .2)
    L_ = s1 - s0
    M, h = rama_pion(G, (s0 + s1) / 2)
    dno, gora = -h / 2 + 1.4, h / 2 - 1.4
    with W.uklad(M):
        # tylna ściana: sterownia, wrota wind, rury
        W.pud(0, gora - 6.2, -d, -d + 5.0, L_ * .52, 8.6, 'popiel_c', .6, 1.6)
        W.pud(0, gora - 6.2, -d + 4.8, -d + 5.3, L_ * .52 - 4, 4.6, 'szklo', .1, .8)
        for i in range(9):
            if i != 4:
                W.pud((i - 4) * L_ * .052, gora - 6.4, -d + 5.2, -d + 5.6, L_ * .036, 2.6, 'okno', 0)
        for k in (-1, 1):
            W.pud(k * L_ * .375, dno + 7.6, -d, -d + 2.0, 18, 15, 'tytan', .5, 2.4)
            W.pud(k * L_ * .375, dno + 7.2, -d + 1.8, -d + 2.6, 14, 12.6, 'popiel', .4, 1.8)
            W.pud(k * L_ * .375, dno + 7.2, -d + 2.5, -d + 2.8, .8, 12, 'szew', 0)
            W.pud(k * L_ * .375, dno + 16.0, -d + 1.8, -d + 2.6, 6, 1.3, lam, 0)
        for i in range(3):
            W.walec((-L_ * .26, dno + 3.4 + 3.2 * i, -d + 2.2), (L_ * .26, dno + 3.4 + 3.2 * i, -d + 2.2), 1.05, ('miedz', 'stal', 'miedz')[i], 10)
        # belki stropu ze światłami, pasy na podłodze
        for i in range(7):
            q = (i + .5) / 7 * L_ - L_ / 2
            W.pud(q, gora - .9, -d + 1, -3, 1.6, 2.0, 'tytan', .3)
            if i < 6:
                W.pud(q + L_ / 14, gora - .5, -d + 5, -5, 5.6, .8, 'swiatlo', 0)
        for i in range(4):
            W.pud((i - 1.5) * L_ / 3, dno + .15, -d + 9, -2.2, 1.0, .5, 'okno_c', 0)
        for i in range(3):                 # stanowiska: ciemny pas startowy pod każdym myśliwcem
            W.pud((i - 1) * L_ / 3, dno + .1, -d + 7, -1.6, 12.5, .4, 'grafit', 0)
        # próg: jasna krawędź i światła podejścia
        W.pud(0, dno - .2, -2.2, .9, L_, 2.2, 'kosc_c', .5)
        for i in range(int(L_ / 6)):
            W.pud((i + .5) * 6 - int(L_ / 6) * 3, dno - .1, .7, 1.25, 2.6, 1.0, 'okno_c', 0)
        W.pud(0, gora + .2, -2.2, .9, L_, 2.2, 'popiel_c', .5)
        W.pud(0, gora - .6, -1.6, -.6, L_ - 4, .8, 'swiatlo', 0)
    nowa('detal', 'Myśliwce w hangarze')
    for i in range(3):
        M, h = rama_pion(G, (s0 + s1) / 2 + (i - 1) * L_ / 3, -17.0)
        with W.uklad(M @ Matrix.Translation((0, -h / 2 + 1.4 + 3.4, 0)) @ Matrix(((0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))):
            mysliwiec()


def mysliwiec():
    """Myśliwiec pokładowy, 24 j.: klinowy kadłub, krótkie skośne płaty, dwa silniki. Układ: +X nos, +Z góra."""
    xs = [12.5, 8, 3, -3, -8, -10.5]
    w = [.25, 1.1, 1.9, 2.4, 2.3, 1.9]
    g = [.1, .9, 1.5, 1.9, 1.6, 1.2]
    d = [-.15, -.7, -1.1, -1.2, -1.0, -.8]
    loft(np.array([[(x, a, 0), (x, a * .5, b), (x, -a * .5, b), (x, -a, 0), (x, -a * .55, c), (x, a * .55, c)] for x, a, b, c in zip(xs, w, g, d)]), 'kosc_j', False)
    loft(np.array([[(x, a, z), (x, a * .45, z + h), (x, -a * .45, z + h), (x, -a, z)] for x, a, z, h in ((7.4, .3, .8, .15), (4.8, .75, 1.1, .85), (1.6, .8, 1.5, 1.0), (-1.4, .4, 1.8, .3))]), 'szklo', False)
    for k in (1, -1):
        p = [(3.2, 1.6 * k), (-2.2, 7.6 * k), (-6.6, 8.0 * k), (-7.6, 1.8 * k)]
        W.gran(p if k > 0 else p[::-1], -.35, .30, 'kosc', .12)
        p = [(-3.4, 5.4 * k), (-4.8, 6.9 * k), (-6.5, 7.1 * k), (-6.6, 5.5 * k)]
        W.gran(p if k > 0 else p[::-1], .28, .42, 'popiel_c', 0)
        loft(np.array([[(x, 2.2 * k + q * .12, z), (x, 2.2 * k - q * .12, z), (x - 2.2, 2.9 * k - q * .1, z + 3.6), (x - 2.2, 2.9 * k + q * .1, z + 3.6)] for x, z, q in ((-5.2, 1.0, .4), (-7.0, 1.0, 1.0), (-9.4, .9, .5))]), 'popiel', False)
        obrot((-8.6, 1.25 * k, .2), (-1, 0, 0), [(0, 1.15), (2.2, 1.1), (3.2, .9), (3.2, .7), (2.2, .6)], 'silnik', 12)
        obrot((-11.0, 1.25 * k, .2), (-1, 0, 0), [(0, .66), (.25, .66)], 'zar', 12)
        W.walec((-1.0, 4.6 * k, -.9), (4.6, 4.6 * k, -.9), .42, 'grafit_j', 8, .16)
    for x, y in ((6.0, 0), (-5.0, 1.6), (-5.0, -1.6)):
        W.pud(x, y, -3.4, -.8, .7, .7, 'stal', .1)


def swiatla_dziobowe():
    e = 1.0
    nowa('systemy', 'Światła dziobowe')
    galeria(lambda x: L.KRAW(x) - (0, 0, e), lambda x: L.OBRYS(x) + (0, 0, e), 600, 842, (.3, 1, 0), 24, 7, .8, None, ['szyba'], 3)
    x = np.linspace(690, 838, 40)
    m = .5 * (L.KRAW(x) + L.OBRYS(x))
    t = jedn(np.gradient(m, axis=0))
    n = -jedn(np.cross(np.broadcast_to([0, 0, 1.0], t.shape), t))
    # moduły świetlne: krótkie odcinki z przerwami, dalej światło biegnie przez czub
    sz = np.interp(x, [690, 838], [2.0, 1.25])
    listwa(m - n * 2.0 + (0, 0, .4), sz + 1.4, 1.7, 'grafit', n, .2)        # n wskazuje do wnętrza kadłuba
    for a in np.arange(690, 836, 12.3):
        q = np.linspace(a + .5, a + 11.8, 5)
        i_ = lambda A: np.stack([np.interp(q, x, A[:, c]) for c in range(3)], 1)
        listwa(i_(m) - i_(n) * 2.7 + (0, 0, .4), np.interp(q, x, sz), 1.0, 'swiatlo', i_(n), .15)
    for q in (616, 638, 660):
        p = .5 * (L.KRAW(np.array(float(q))) + L.OBRYS(np.array(float(q))))
        with W.uklad(rama_na(p, jedn(L.KRAW.d(np.array(float(q)))), (.25, 1, 0))):
            W.pud(0, 0, -5, .2, 14, 10, 'tytan', .5, 1.6)
            W.pud(0, 0, 0, .7, 11, 7, 'grafit', .2, 1.0)
            for k in (-1, 1):
                W.pud(k * 2.7, 0, .5, 1.2, 4.4, 5.2, 'swiatlo', .2, .8)


def zbuduj():
    obie(pas_burtowy)
    obie(swiatla_dziobowe)
