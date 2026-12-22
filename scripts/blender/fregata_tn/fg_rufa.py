"""Rufa: jeden wielki silnik, kołnierz z przewodami, gródź i próg pokładu nad dyszą."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from fg_linie import B1, B2, B4, D1, D2, D3, P0, RUFA, SILNIKI
from fg_skala import pomniejsz
from naped import beczka
from powierzchnie import loft


def silnik(i, o, r, L):
    x, y, z = o
    W.nowa('Napęd', f'Dysza główna {i + 1}', (x - L, y, z))
    with pomniejsz(r / 60, Matrix.Translation(o)):
        beczka((0, 0, 0), 60, L * 60 / r)
    W.nowa('Systemy', f'Kołnierz dyszy {i + 1}')
    q = RUFA + .4
    W.obrot((q, y, z), (-1, 0, 0), [(0, r * 1.10), (2.2, r * 1.12), (3.0, r * 1.08), (3.0, r * .98)], 'popiel_c', 48, zamknij=False)
    W.obrot((q - 1.1, y, z), (-1, 0, 0), [(0, r * 1.12), (.35, r * 1.14), (.7, r * 1.12)], 'zloto', 48, zamknij=False)
    if W.POZIOM > 1:
        return
    for k in range(12):                         # przewody chłodzenia od grodzi do beczki
        a = math.tau * (k + .5) / 12
        c, s = math.cos(a), math.sin(a)
        p = lambda dx, d: (q + dx, y + c * r * d, z + s * r * d)
        W.rura([p(.4, 1.02), p(-3.6, 1.01), p(-4.4, 1.09), p(-7.2, 1.09), p(-8.0, 1.0)], .30, 'miedz' if k % 3 else 'stal', 8)


def do_burty(a, q=RUFA, zapas=.90):
    """Odległość od osi dyszy do poszycia w przekroju x = q w kierunku a [rad] (0 = lewa burta, w górę dodatnie)."""
    g = [k(np.array(q))[1:] * zapas for k in (B1, B2, B4, D1, D2, D3)]
    c, s = math.cos(a), math.sin(a)
    for (y0, z0), (y1, z1) in zip(g, g[1:]):
        t = (c * z0 - s * y0) / ((c * z0 - s * y0) - (c * z1 - s * y1))
        if 0 <= t <= 1:
            return c * (y0 + (y1 - y0) * t) + s * (z0 + (z1 - z0) * t)
    return SILNIKI[0][1] * 1.12


def zbuduj():
    for i, (o, r, L) in enumerate(SILNIKI):
        if o[1]:
            W.obie(lambda: silnik(i, o, r, L))
        else:
            with W.srodek():
                silnik(i, o, r, L)
    with W.srodek():
        W.nowa('Systemy', 'Gródź rufowa')
        P = []
        for q in (RUFA - .2, RUFA + 1.6, RUFA + 5):
            g = [k(np.array(q)) for k in (B1, B2, B4, D1, D2, D3)]
            sr = np.array([q, 0, 0])
            g = [sr + (p - sr) * .955 for p in g]
            P.append(g + [p * (1, -1, 1) for p in g[::-1]])
        loft(np.array(P), 'grafit', False)
        if W.POZIOM > 1:
            return
        # próg pokładu nad dyszą: jasna belka z lampami, pod nią żebra grodzi
        z = float(P0(np.array(RUFA))[2])
        b = float(B1(np.array(RUFA))[1])
        W.nowa('Kadłub', 'Próg rufowy')
        W.pud(RUFA - 1.0, 0, z - 1.5, z + .2, 1.6, 2 * b - .6, 'kosc', .22, .4)
        for y in (-3.4, 3.4):
            W.pud(RUFA - 1.85, y, z - 1.1, z - .35, .3, 3.4, 'swiatlo', .06)
        W.pud(RUFA - 1.85, 0, z - 1.0, z - .45, .3, 1.1, 'lampa_c', .06)

    def bok():
        """Gródź obok dyszy: żebra, pionowe rury i lampa robocza."""
        W.nowa('Systemy', 'Osprzęt grodzi')
        r = SILNIKI[0][1] * 1.12
        for a in np.radians(range(-30, 61, 15)):    # żebra od kołnierza do burty
            c, s, n = math.cos(a), math.sin(a), do_burty(a)
            if n > r + .8:
                W.belka((RUFA - .3, c * r, s * r), (RUFA - .3, c * n, s * n), .7, .9, 'tytan', (1, 0, 0))
        for y, m, q in ((16.7, 'miedz', 4.6), (17.4, 'stal', 3.6)):
            W.walec((RUFA - .65, y, -q), (RUFA - .65, y, q), .30, m, 10)
            for h in (-.55, 0, .55):
                W.walec((RUFA - .65, y, q * h - .25), (RUFA - .65, y, q * h + .25), .42, 'tytan', 10)
        W.pud(RUFA - .5, 15.9, 6.2, 7.1, .5, 1.3, 'swiatlo', .06)
    W.obie(bok)


