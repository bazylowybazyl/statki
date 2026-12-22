"""Głębokie kanały między kadłubem głównym, błotnikami i biodrami: zamiast maszyn ściany pełne okien, w dnie światła i zasilanie dysz."""
import numpy as np

import linie as L
import warsztat as W
from burty import Poklad
from plyty import poszyj
from powierzchnie import listwa, loft, podklad
from warsztat import los, nowa, obie, pud
from wspolne import skorupa
from rzeczy import czlowiek

OKNA = ('pokoj',) * 9 + ('pokoj_s',) * 5 + ('pokoj_c', 'kamien_c')          # przewaga ciepłego światła: z daleka ściana ma być spokojna


def rzad(S, u0, u1, z0, z1, gl=6.5, szer=15.0, strop=False):
    """Rząd wysokich okien: jasne wnętrze za szybą, przegrody co okno, gdzieniegdzie sylwetka."""
    p = Poklad(S, u0, u1, z0, z1, n=90, hmin=2.0)
    p.bryla(gl, 'kosc_j', 'popiel', strop)
    k = max(1, round(p.L / szer))
    kr = p.L / k
    for j in range(k):
        s = (j + .5) * kr
        h = min(p.wys(s - kr * .4), p.wys(s + kr * .4))
        if j:
            p.szczeblina(j * kr, .8 if j % 3 else 1.6, 'popiel_c')
        if h < 5:
            continue
        x, y, z, kat = p.miejsce(s, gl - .6)
        with W.uklad(W.przesun(x, y, z, kat)):
            pud(0, 0, .9, h - 1.1, kr - 1.6, .5, OKNA[int(los.random() * len(OKNA))], 0)
        if h > 9 and los.random() < .10:
            x, y, z, kat = p.miejsce(s + los.uniform(-4, 4), 3.2)
            czlowiek(x, y, z, kat + 1.57)


POZIOMY = [-31.0 + 13.2 * i for i in range(7)]
X_SALONU = -632.0                           # za tym x dolne dwa rzędy okien ustępują salonowi rufowemu (rufa_j.py)
_u = np.linspace(0, 1, 400)
U_SALONU = float(np.interp(-X_SALONU, -L.S_B_WEW.p(_u, 0 * _u)[:, 0], _u))


def sciany():
    nowa('systemy', 'Ściany kanałów')
    skorupa(L.S_BARK, -770, 676, .02, 1, 'popiel', -7.6, 2.0, 200, 4)
    skorupa(L.S_KANAL_ZEW, -80, 676, 0, .98, 'popiel', -7.6, 1.6, 110, 4)
    skorupa(L.S_B_WEW, 0, .97, .02, 1, 'popiel', -7.6, 2.0, 110, 4)
    nowa('nadbudówka', 'Okna kadłuba od kanału')
    for i in range(1, 6):
        rzad(L.S_BARK, X_SALONU + .8 if i < 3 else -742, 566 if i < 2 else 648, POZIOMY[i], POZIOMY[i + 1], strop=True)
    nowa('nadbudówka', 'Okna błotnika od kanału')
    for i in range(2, 6):
        rzad(L.S_KANAL_ZEW, -62, 648, POZIOMY[i], POZIOMY[i + 1], 6.0, strop=True)
    nowa('nadbudówka', 'Okna biodra od kanału')
    for i in range(1, 7):
        rzad(L.S_B_WEW, .045, U_SALONU - .0013 if i < 3 else .93, POZIOMY[i], POZIOMY[i] + 13.2, strop=True)


def dna():
    nowa('systemy', 'Dno kanałów')
    podklad(L.S_KANAL, 'grafit', 0, 120, 3, (-80, 676), gr=3)
    podklad(L.S_TUNEL, 'wnetrze', -3, 90, 4, gr=5)
    poszyj(L.S_TUNEL, [-786, -700, -590, -480, -370, -260, -146], (0, .16, .5, .84, 1), 70, 1.0, 'grafit', brzegi=(.3, .3, .3, .3), pod=None, d=3, gr=2.0)
    x = np.linspace(-146, -80, 6)
    a = L.STOPA(x)
    Q = np.stack([np.c_[x, a[:, 1], 0 * x - 42], np.c_[x, 0 * x + 150, 0 * x - 42], np.c_[x, 0 * x + 150, 0 * x - 36], np.c_[x, a[:, 1], 0 * x - 36]], 1)
    loft(Q, 'grafit', False)
    # linie światła wzdłuż obu krawędzi dna
    x = np.linspace(-74, 640, 100)
    a, b = L.STOPA(x), L.KANAL(x)
    k = np.minimum(3.0, .2 * (b[:, 1] - a[:, 1]))[:, None] * (0, 1, 0)
    listwa(a + k + (0, 0, .2), 1.0, .8, 'cieplo', (0, 0, 1), .1)
    listwa(b - k + (0, 0, .2), 1.0, .8, 'cieplo', (0, 0, 1), .1)
    x = np.linspace(-752, -160, 80)
    a = L.STOPA(x)
    b = np.array([L._bs(np.array(q)) for q in x])
    for y in (a[:, 1] + 4, b - 4):
        listwa(np.c_[x, y, 0 * x - 34.8], 1.2, .9, 'cieplo', (0, 0, 1), .1)


def zbuduj():
    obie(sciany)
    obie(dna)
