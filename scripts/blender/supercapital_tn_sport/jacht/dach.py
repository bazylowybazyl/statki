"""Szklany dach promenady i oszklona nadbudówka: jedna tafla od nosa po reaktor, przecięta dwiema białymi wstęgami."""
import numpy as np

import linie as L
from plyty import plat
from powierzchnie import jedn, listwa, loft
from warsztat import nowa, obie, srodek
from wspolne import (Obwod, R0, S, V_A, V_B, V_DACH, V_STOPY, X_A, X_D, Z_A, Z_B, Z_DACH, gesto, kreska, skorupa)

SZ = -1.4                                   # lico szkła względem powierzchni teoretycznej
XN = 786.0                                  # czubek szkła
TYL = -186.0                                # szkło wchodzi pod tylny słupek


def zrebnica():
    """Jasny kołnierz dookoła szkła i cienka ciepła linia światła na jego stopie."""
    nowa('nadbudówka', 'Zrębnica dachu')
    x = np.r_[np.linspace(R0, 640, 150), np.linspace(650, 791.5, 60)]
    v = np.clip(L.K_SZER(x) / L.BARK(x)[:, 1], 0, 1)
    P, N, _, _ = L.S_MASKA.ramka(x, v)
    k = np.clip((793 - x) / 60, .18, 1) ** .7
    N = jedn(N + (0, .35, 0))
    listwa(P - N * 1.5, 5.2 * k, 6.4 * k, 'kosc_j', N, 1.3)
    q = x < 770
    Q = P + np.c_[0 * x, 3.6 * k, 0 * x]
    Q[:, 2] = L.S_MASKA.p(x, np.clip(Q[:, 1] / L.BARK(x)[:, 1], 0, 1))[:, 2]
    listwa(Q[q] + (0, 0, 1.9), .9, .8, 'cieplo', N[q], .1)


def stopa(x):
    """Szkło wchodzi w zrębnicę, żeby między nimi nie było szpary."""
    return np.maximum(V_STOPY(x) - .13, .0)


def szklo_boczne():
    nowa('nadbudówka', 'Szkło promenady')
    u = np.r_[np.linspace(X_A[0], 690, 90), np.linspace(694, XN, 34)]
    skorupa(S, 0, 0, stopa, lambda x: 0 * np.asarray(x, float) + 1.0, 'szyba', SZ, .9, u=u, nv=20)
    nowa('nadbudówka', 'Szkło boczne')
    skorupa(S, 0, 0, stopa, V_A[0], 'szyba', SZ, .9, u=gesto(TYL, X_A[0], 130), nv=10)


# piętra: pas szkła między wstęgami, każdy jako jedna tafla dookoła czoła
PAS_1, PAS_2 = Obwod(Z_A[1], Z_B[0], TYL), Obwod(Z_B[1], Z_DACH, TYL)


def szklo_pieter():
    for n, o, d in (('Szkło restauracji', PAS_1, 46.0), ('Szkło salonu', PAS_2, 42.0)):
        nowa('nadbudówka', n)
        o.tasma(0, 1, [(-.05, SZ), (.2, SZ), (.4, SZ), (.6, SZ), (.8, SZ), (1.05, SZ), (1.05, SZ - .9), (.8, SZ - .9), (.6, SZ - .9), (.4, SZ - .9), (.2, SZ - .9), (-.05, SZ - .9)], 'szyba', 300)
        nowa('nadbudówka', n.replace('Szkło', 'Słupki'))
        m = int(o.L / d / 2)
        for i in range(-m, m + 1):
            t = .5 + i * d / o.L
            if .006 < t < .994:
                o.szczebel(t, -.02, 1.02, .8, 2.0, 'grafit', -2.2)


def wstegi():
    """Dwie białe wstęgi: jeden ciągły pas od słupka do słupka, z dwiema wąskimi dylatacjami na burtę."""
    for n, zz, szwy in (('Wstęga dolna', Z_A, (.12, .30)), ('Wstęga górna', Z_B, (.16,))):
        o = Obwod(*zz, R0)
        nowa('nadbudówka', n)
        o.tasma(0, 1, [(.05, -2.4), (.05, 1.6), (.95, 1.6), (.95, -2.4)], 'szew', 260)
        g = sorted([0, 1] + [q for s in szwy for q in (s, 1 - s)])
        prof = [(0, -2.0), (0, 1.5), (.07, 2.7), (.2, 3.2), (.5, 3.5), (.8, 3.2), (.93, 2.7), (1, 1.5), (1, -2.0)]
        for a, b in zip(g, g[1:]):
            o.tasma(a + (.35 / o.L if a > 0 else 0), b - (.35 / o.L if b < 1 else 0), prof, 'kosc_j')
        o.kreska(.004, .996, -.03, .9, .8, 'cieplo', -.9)


def dach():
    """Pokrywa mostka: gładka czapka z miękką krawędzią."""
    nowa('nadbudówka', 'Dach')
    x = gesto(R0, X_D - .05, 90)
    v0 = V_DACH(x)
    t = np.array([0, .03, .10, .25, .5, .75, 1])
    h = np.array([1.2, 2.4, 3.0, 3.3, 3.4, 3.4, 3.4])
    P, N, _, _ = S.ramka(np.repeat(x[:, None], 7, 1), v0[:, None] + (1 - v0)[:, None] * t)
    g, d = P + N * h[:, None], P - N * 2.0
    Q = np.concatenate([g, g[:, -2::-1] * (1, -1, 1), d[:, 0:1] * (1, -1, 1), d[:, -1:], d[:, 0:1]], 1)
    loft(Q, 'kosc')
    o = Obwod(Z_DACH, lambda q: Z_DACH(q) + 3, R0)
    o.kreska(.004, .996, -.2, .9, .8, 'cieplo', -.9)


def slupki():
    """Tylne słupki: szkło kończy się ukośną krawędzią, pochyloną jak tylna szyba coupé."""
    nowa('nadbudówka', 'Słupki tylne')
    for a, b, x0, x1 in ((V_STOPY, V_A[0], -128, -152), (V_A[1], V_B[0], -150, -166), (V_B[1], V_DACH, -164, -178)):
        va, vb = float(a(np.array(-160.))), float(b(np.array(-160.)))
        plat(S, R0, lambda v, p=x0, q=x1: p + (q - p) * np.clip((np.asarray(v, float) - va) / (vb - va), 0, 1),
             lambda x, a=a: a(x) - .004, lambda x, b=b: b(x) + .004, 2.4, 'kosc', (.4, 0, 0, 0), .6, 5.0, 7.0)


def zebro_x(x0, v, v0):
    """Żebro w kształcie łuku odchylonego ku rufie; na osi biegnie w poprzek okrętu."""
    return x0 - 30 * ((1 - v) / (1 - v0)) ** 2 * min(1, (806 - x0) / 170)


def zebra():
    """Żebra dachu: co czwarte grubsze; podłużnica od nosa po słupek dzieli szkło na dwie kondygnacje."""
    nowa('nadbudówka', 'Żebra dachu')
    for i, x0 in enumerate(np.arange(268, 776, 40.0)):
        v0 = float(V_STOPY(x0 - 28)) - .06
        v = np.linspace(v0, 1, 36)
        g = i % 3 == 0
        w = (2.4 if g else 1.3) * min(1, .42 + (800 - x0) / 260)
        kreska(S, zebro_x(x0, v, v0), v, np.linspace(w * 1.4, w, 36), 3.0 if g else 2.2, 'kosc_j', .35, -2.6 if g else -2.2)
    x = np.r_[np.linspace(TYL, X_A[0], 90), np.linspace(X_A[0] + 6, 756, 90)]
    k = np.interp(x, [-190, 120, 240], [.54, .54, .52])
    v = V_STOPY(x) + (np.where(x < X_A[0], V_A[0](np.minimum(x, X_A[0])), 1) - V_STOPY(x)) * k
    g = np.exp(-((x - X_A[0]) / 26) ** 2)
    v = v * (1 - g) + np.interp(x, x[g < .02], v[g < .02]) * g
    kreska(S, x, v, np.interp(x, [600, 756], [1.3, .7]), 2.0, 'kosc_j', .3, -2.0)
    nowa('nadbudówka', 'Słupki szyb')
    for x0 in np.arange(-132, 200, 40.0):
        va, vb = float(V_STOPY(np.array(x0))) - .05, float(V_A[0](np.array(x0 + 0.0)))
        v = np.linspace(va, vb + .01, 12)
        t = (v - va) / (vb - va)
        kreska(S, x0 + 10 * t - 8 * (1 - t) ** 2, np.minimum(v, V_A[0](x0 + 10 * t) + .01), 1.0, 2.2, 'kosc_j', .2, -2.2)


def grzbiet():
    nowa('nadbudówka', 'Grzbiet dachu')
    x = np.linspace(X_A[0] - 6, 784, 130)
    kreska(S, x, 0 * x + 1, np.interp(x, [600, 784], [2.6, 1.2]), np.interp(x, [600, 784], [3.0, 1.8]), 'kosc_j', .5, -2.4)


def zbuduj():
    for f in (zrebnica, szklo_boczne, slupki, zebra):
        obie(f)
    with srodek():
        szklo_pieter()
        wstegi()
        dach()
        grzbiet()
