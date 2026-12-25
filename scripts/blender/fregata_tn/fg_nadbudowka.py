"""Mostek: niska, kanciasta nadbudówka jak na korwecie. Pokład z oknami, wstęga szyb, skrzydła mostka i pochylony maszt z radarem."""
import numpy as np

import warsztat as W
from fg_poszycie import okno
from fg_skala import pomniejsz
from powierzchnie import listwa, loft

Z = (11.7, 16.3, 18.7, 20.0)                    # pokład, dach dolnej kondygnacji, szyby, dach
K = .42


def caly(p):
    """Obrys lewej burty od dziobu ku rufie → pełny wielokąt."""
    return p + [(x, -y) for x, y in p[::-1]]


DOL = caly([(-6.0, 2.2), (-10.6, 6.1), (-28.0, 6.5), (-31.4, 3.6)])
DACH = caly([(-9.4, 1.9), (-12.8, 5.0), (-27.2, 5.4), (-30.0, 3.0)])
SZYBA_D = caly([(-9.9, 1.8), (-13.1, 4.65), (-27.0, 5.0), (-29.6, 2.8)])
SZYBA_G = caly([(-13.3, 1.5), (-15.4, 3.9), (-26.4, 4.3), (-28.6, 2.4)])
GZYMS = caly([(-12.2, 1.9), (-14.7, 4.6), (-27.0, 5.0), (-29.4, 2.9)])
GORA = caly([(-14.8, 1.3), (-16.6, 3.5), (-26.2, 3.8), (-28.0, 2.0)])


def pietrowa(poziomy, mat):
    """Bryła z obrysów na kolejnych wysokościach: [(obrys, z)…]."""
    loft(np.array([[(x, y, z) for x, y in p] for p, z in poziomy]), mat, False)


def pancerz(poziomy, cel, h, szew):
    """Bryła z osobnych płyt: ciemny rdzeń, a na każdej ścianie i na wierzchu blachy ze szczelinami na krawędziach."""
    pietrowa([(W.odsun(p, .25), z) for p, z in poziomy], 'szew')
    sciany = [[(*p[i], z0), (*p[(i + 1) % len(p)], z0), (*g[(i + 1) % len(p)], z1), (*g[i], z1)]
              for (p, z0), (g, z1) in zip(poziomy, poziomy[1:]) for i in range(len(p))]
    p, z = poziomy[-1]
    for q in sciany + [[(x, y, z) for x, y in p]]:
        W.polac(q, cel, 'kosc', h, szew, szew * .5, 1.0, 0, os=(1, 0, 0), faza=h[0] * .4)


def bryla(poziomy, cel=9.0, h=(.34, .52)):
    """Bryła z osobnych płyt na ścianach."""
    if W.POZIOM > 1:
        pietrowa(poziomy, 'kosc')
        return
    with pomniejsz(K):
        pancerz([([(x / K, y / K) for x, y in p], z / K) for p, z in poziomy], cel / K, (h[0] / K, h[1] / K), .30 / K)


def sciana(p, g, z0, z1, i):
    """Układ i obrys i-tej ściany bryły o obrysach p (dół) i g (góra)."""
    j = (i + 1) % len(p)
    return W.rama([(*p[i], z0), (*p[j], z0), (*g[j], z1), (*g[i], z1)])


def zbuduj():
    with W.srodek():
        W.nowa('Nadbudówka', 'Pokładówka')
        bryla([(DOL, Z[0]), (DACH, Z[1])])
        W.nowa('Nadbudówka', 'Szyby mostka')
        pietrowa([(SZYBA_D, Z[1]), (SZYBA_G, Z[2])], 'szklo')
        W.nowa('Nadbudówka', 'Dach mostka')
        bryla([(GZYMS, Z[2]), (GORA, Z[3])], 7.0, (.28, .42))
        if W.POZIOM < 2:
            szczegoly()
        maszt()


def szczegoly():
    n = len(DOL)
    W.nowa('Nadbudówka', 'Okna mostka')
    for i in (1, n - 3):                        # długie boki pokładówki: rząd okien
        M, q = sciana(DOL, DACH, Z[0], Z[1], i)
        a, b = min(x for x, _ in q) + 2.6, max(x for x, _ in q) - 2.6
        zn = 1 if M[2][1] > 0 else -1
        with W.uklad(M):
            m = int((b - a) / 3.3)
            for k in range(m):
                if k % 4 != 3:
                    x = a + (k + .5) * (b - a) / m
                    W.pud(x, zn * .75, .3, .62, 2.6, 2.0, 'grafit_j', .06, .2)
                    okno(x, zn * .75, .5, .72, 2.1, 1.5, 'okno' if W.los.random() < .8 else 'okno_c')
    for i in range(n):                          # szyby: słupki w narożach i między taflami, za szkłem pojedyncze światła
        j = (i + 1) % n
        A0, B0 = np.array((*SZYBA_D[i], Z[1])), np.array((*SZYBA_D[j], Z[1]))
        A1, B1 = np.array((*SZYBA_G[i], Z[2])), np.array((*SZYBA_G[j], Z[2]))
        c = np.array([-20.0, 0, 0])
        L = np.linalg.norm(B0 - A0)
        m = max(1, round(L / 2.9))
        for k in range(m):
            p, r = A0 + (B0 - A0) * k / m, A1 + (B1 - A1) * k / m
            zew = (.5 * (p + r) - c) * (1, 1, 0)
            zew = zew / np.linalg.norm(zew)
            W.belka(tuple(p + zew * .05), tuple(r + zew * .05), .30, .34, 'grafit_j', tuple(zew))
        M, q = sciana(SZYBA_D, SZYBA_G, Z[1], Z[2], i)
        with W.uklad(M):
            for k in range(m):
                if W.los.random() < .42:
                    W.pud((k + .5) * L / m - L / 2, (-.35 if M[2][1] > 0 else .35), -.02, .04, 1.5, .34, 'okno', 0)
    W.nowa('Nadbudówka', 'Gzyms mostka')
    for p, z, w in ((DACH, Z[1] + .42, .5), (GZYMS, Z[2] - .02, .42)):
        q = np.array([(*v, z) for v in p + p[:1]])
        for a, b in zip(q, q[1:]):
            W.belka(tuple(a), tuple(b), w, .30, 'zloto', (0, 0, 1))
    W.nowa('Nadbudówka', 'Dach mostka osprzęt')
    W.obrot((-18.6, 0, Z[3] + .3), (0, 0, 1), [(0, 1.5), (.5, 1.5), (.5, 1.2)], 'grafit_j', 24)
    W.czasza((-18.6, 0, Z[3] + .8), 1.2, .95, 'kosc_j', 24, 6)
    for s in (-1, 1):
        W.pud(-25.3, s * 2.3, Z[3] + .3, Z[3] + 1.1, 2.2, 1.4, 'popiel', .15, .3)
        W.walec((-16.9, s * 2.5, Z[3] + .9), (-15.9, s * 2.5, Z[3] + .9), .55, 'grafit_j', 14)
        W.walec((-15.9, s * 2.5, Z[3] + .9), (-15.8, s * 2.5, Z[3] + .9), .44, 'swiatlo', 14)
        W.belka((-16.4, s * 2.5, Z[3] + .2), (-16.4, s * 2.5, Z[3] + .6), .4, .4, 'stal', (1, 0, 0))
        # skrzydła mostka z lampami pozycyjnymi
        p = [(-15.6, s * 4.0), (-16.9, s * 8.3), (-18.9, s * 8.3), (-20.6, s * 4.2)]
        W.gran(p if s < 0 else p[::-1], Z[1] + .25, Z[1] + .85, 'kosc', .14)
        W.belka((-16.75, s * 8.15, Z[1] + 1.15), (-19.0, s * 8.15, Z[1] + 1.15), .28, .75, 'kosc_j', (0, 0, 1))
        W.belka((-15.75, s * 4.6, Z[1] + 1.15), (-16.75, s * 8.1, Z[1] + 1.15), .28, .75, 'kosc_j', (0, 0, 1))
        W.pud(-17.9, s * 8.45, Z[1] + .35, Z[1] + .8, 1.5, .5, 'lampa_c' if s > 0 else 'lampa_z', .08)


def maszt():
    """Pochylony maszt: opływowy pylon ze złotą krawędzią, antena obrotowa i reje z lampami."""
    W.nowa('Nadbudówka', 'Maszt')
    P = []
    for t in np.linspace(0, 1, 6 if W.POZIOM < 2 else 2):
        x0, x1 = -21.2 - 5.0 * t, -25.0 - 3.2 * t
        g = .95 - .55 * t
        z = Z[3] - .2 + 4.0 * t
        a, b = x0 - .32 * (x0 - x1), x1 + .25 * (x0 - x1)
        P.append([(x0, 0, z), (a, g, z), (b, g * .8, z), (x1, 0, z), (b, -g * .8, z), (a, -g, z)])
    loft(np.array(P), 'kosc', False)
    if W.POZIOM > 1:
        return
    k = np.array([p[0] for p in P], float)
    listwa(k + (.05, 0, 0), .34, .22, 'zloto', (1, 0, .6), .05)
    z = Z[3] + 3.8
    W.belka((-26.6, 0, z), (-26.6, 0, z + .5), .5, .5, 'grafit_j', (1, 0, 0))
    W.pud(-26.6, 0, z + .5, z + 1.35, .7, 5.6, 'grafit_j', .12)
    W.pud(-26.2, 0, z + .62, z + 1.22, .12, 5.0, 'stal', 0)
    for s in (-1, 1):
        W.belka((-25.2, 0, Z[3] + 2.8), (-25.9, s * 3.1, Z[3] + 2.95), .34, .24, 'popiel', (0, 0, 1))
        W.pud(-25.9, s * 3.1, Z[3] + 2.8, Z[3] + 3.25, .5, .5, 'lampa_c' if s > 0 else 'lampa_z', .06)
        W.walec((-27.8, s * .9, Z[3] + .2), (-29.6, s * 1.1, Z[3] + 4.6), .11, 'stal', 6, .05)
    W.pud(-27.4, 0, z - .35, z + .1, .45, .45, 'lampa_c', .05)
