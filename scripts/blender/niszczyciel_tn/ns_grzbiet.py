"""Stalowy pokład na osi: klin dziobowy, reaktor pod trzema belkami pancernymi i ogon kadłuba z galerią okien między silnikami."""
import math

import numpy as np

import warsztat as W
from ns_blacha import drobnica, poszycie
from ns_linie import G0, G1, G2, RDZEN, RUFA, grzbiet, grzbiet_b, splot
from powierzchnie import listwa, loft, szyna

XG = (-124.0, 60.0)
_r = lambda i, y=None: szyna([(w[0], 0 if y is None else w[y], w[i]) for w in RUFA])
R0, R1, R2, R3 = _r(2), szyna([(w[0], w[1], w[2] - .8) for w in RUFA]), szyna([(w[0], w[3], w[4]) for w in RUFA]), _r(5)
XE = (RUFA[0][0], RUFA[-1][0])
rufa_g, rufa_b, rufa_d = (splot(p, (0, 1), 1, XE) for p in ((R0, R1), (R1, R2), (R2, R3)))


def poklad():
    W.nowa('Kadłub', 'Pokład')
    w = dict(mat='popiel_c', dl=(12, 26), skos=.35, detal=.34, ramki=.40, h=(.5, .85), d=1.0, brzeg_v=(0, 1))
    for a, b in ((XG[0], RDZEN[0] - 1.5), (RDZEN[1] + 1.5, XG[1])):
        poszycie(grzbiet, (0, 1), u=(a, b), brzeg_u=(1, 1), **w)
    W.nowa('Systemy', 'Osprzęt pokładu')
    drobnica(grzbiet, (-122, -106), (.15, .85), 7)
    drobnica(grzbiet, (-46, -38), (.30, .85), 3)
    drobnica(grzbiet, (28, 58), (.62, .92), 5)
    W.nowa('Kadłub', 'Bok pokładu')
    poszycie(grzbiet_b, (0, 1), u=XG, mat='grafit_j', dl=(16, 34), skos=.2, detal=0, h=(.35, .5), d=.8, pod_nv=2)
    x = np.linspace(XG[0], XG[1] - 1, 90)
    listwa(G1(x) + (0, -.1, .1), 1.3, 1.1, 'kosc_j', (0, .3, 1), .2)
    y = np.linspace(-120, 54, 80)
    listwa(G2(y) + (0, .5, 1.2), .45, .7, 'okno_c', (0, 1, .4), .05)


def klin():
    W.nowa('Kadłub', 'Klin pokładu')
    R = []
    for x, f in ((58.5, 1.0), (60, 1.0), (63.5, 1.0), (66.4, 1.0), (68.4, .2)):
        q = np.array(min(x, 66.6))
        a, b, c = G0(q), G1(q), G2(q)
        o = np.array([x, 0, float(c[2])])
        g = [np.array([x, 0, a[2] + 1.0]), np.array([x, b[1] + .4, b[2] + 1.0]), np.array([x, c[1] + .5, c[2] - .5])]
        g = [o + (p - o) * f for p in g]
        R.append(g + [p * (1, -1, 1) for p in g[:0:-1]])
    loft(np.array(R), 'kosc_j', False)
    t = np.linspace(-1, 1, 9)
    a, b = G0(np.array(58.6)), G1(np.array(58.6))
    listwa(np.c_[0 * t + 58.4, t * (b[1] + .5), a[2] + (b[2] - a[2]) * np.abs(t) + .85], .9, .6, 'zloto', (0, 0, 1), .12)


def reaktor():
    x0, x1 = RDZEN
    W.nowa('Systemy', 'Reaktor')
    r, z = 7.4, 13.6
    n = 5
    w = (x1 - x0) / n
    if W.POZIOM == 3:                               # z daleka zostaje błękitny pas z ciemnymi przerwami
        kat = np.linspace(0, math.pi, 5)
        g = np.linspace(x0, x1, 8)
        for i, (a, b) in enumerate(zip(g, g[1:])):
            loft(np.array([[(x, r * math.cos(q), z + r * math.sin(q)) for q in kat] for x in (a, b)]), 'grafit_j' if i % 2 else 'rdzen', False)
    else:
        for i in range(n):
            x = x0 + i * w
            pier = lambda a, dl, q, m: W.obrot((x + w * a, 0, z), (1, 0, 0), [(0, q - .7), (0, q - .2), (.2, q), (dl - .2, q), (dl, q - .2), (dl, q - .7)], m, 40,
                                               zamknij=False)
            W.obrot((x, 0, z), (1, 0, 0), [(0, r * .74), (w, r * .74)], 'grafit', 32)
            W.obrot((x + w * .05, 0, z), (1, 0, 0), [(0, r * .78), (0, r * .86), (w * .38, r * .86), (w * .38, r * .78)], 'rdzen_j' if i == 2 else 'rdzen', 40, zamknij=False)
            pier(.50, w * .40, r, 'grafit_j')
            pier(.55, .7, r * 1.05, 'miedz')
            pier(.76, .7, r * 1.05, 'miedz')
    W.nowa('Systemy', 'Szyb reaktora')
    W.pud(.5 * (x0 + x1), 0, 1.0, 3.4, x1 - x0 + 4, 21, 'wnetrze', 0)
    for s in (-1, 1):
        W.pud(.5 * (x0 + x1), s * 9.6, 3, 21.6, x1 - x0 + 3, 1.2, 'wnetrze', 0)
        W.pud(x0 - .6 if s < 0 else x1 + .6, 0, 3, 21.6, 1.2, 20, 'grafit', 0)
        for k, (dz, rr, m) in enumerate(((19.2, .8, 'miedz'), (17.2, .6, 'miedz'), (15.0, .9, 'stal'))):
            W.walec((x0, s * 8.5, dz), (x1, s * 8.5, dz), rr, m, 10)
        for i in range(7):
            if W.POZIOM < 2:
                W.pud(x0 + 2.2 + i * (x1 - x0 - 4.4) / 6, s * 8.6, 5, 21, .8, 1.4, 'tytan', .1)
        listwa(np.array([(x0 + .5, s * 8.9, 20.6), (.5 * (x0 + x1), s * 8.9, 20.6), (x1 - .5, s * 8.9, 20.6)]), .5, .5, 'okno_c', (0, -s, 0), .05)
    # zrębnica i trzy belki pancerne w kształcie grotu
    W.nowa('Kadłub', 'Zrębnica reaktora')
    zg = float(G0(np.array(.5 * (x0 + x1)))[2]) + .3
    for s in (-1, 1):
        W.pud(.5 * (x0 + x1), s * 9.9, zg - 2.6, zg + 1.7, x1 - x0 + 6.4, 2.2, 'kosc_j', .35, .4)
        W.pud(x0 - 2.0 if s < 0 else x1 + 2.0, 0, zg - 2.4, zg + 1.7, 2.4, 17.8, 'kosc_j', .35, 0)
        W.pud(.5 * (x0 + x1), s * 9.0, zg + 1.6, zg + 2.05, x1 - x0 + 1.0, .5, 'zloto', .1)
    W.nowa('Kadłub', 'Belki reaktora')
    for i in range(3):
        x = x0 + (i + .5) * (x1 - x0) / 3 - 2.4
        t = np.linspace(-1, 1, 15)
        P = np.c_[x + 5.2 * (1 - np.abs(t)), t * 9.4, 0 * t + zg + .3]
        listwa(P, 3.4, .7, 'popiel', (0, 0, 1), .1)
        for a, b in ((0, 7), (7, 14)):
            listwa(P[a:b + 1] + (0, 0, .7), 3.0, 1.25, 'kosc', (0, 0, 1), .3)
        listwa(P + (1.55, 0, .5), .45, 1.5, 'zloto', (0, 0, 1), .1)


def rufa():
    W.nowa('Kadłub', 'Rufa')
    w = dict(dl=(13, 24), skos=.3, h=(.6, .95), d=1.0)
    poszycie(rufa_g, (0, 1), mat='popiel_c', detal=.2, brzeg_v=(0, 1), **w)
    poszycie(rufa_b, (0, .34, .68, 1), detal=.15, ramki=.3, **w)
    W.nowa('Systemy', 'Osprzęt rufy')
    drobnica(rufa_g, (-146, -112), (.2, .85), 9, .9)
    poszycie(rufa_d, (0, 1), mat='kosc_c', detal=0, brzeg_v=(1, 0), **w)


def pawez():
    """Pawęż: rzędy ciepłych okien jak w galerii rufowej żaglowca, w grubej ramie."""
    x = XE[0]
    k = lambda f, q: np.array([p * (1, f, 1) + (0, 0, (1 - f) * 4) for p in q])
    g = [R(np.array(x)) for R in (R0, R1, R2, R3)]
    g = np.array(g + [p * (1, -1, 1) for p in g[2:0:-1]])
    W.nowa('Systemy', 'Pawęż')
    loft(np.array([g * (1, .96, .97) + (5, 0, 0), g * (1, .96, .97) + (1.6, 0, 0)]), 'grafit', False)
    zg, zd = float(R1(np.array(x))[2]), float(R2(np.array(x))[2])
    n = 6
    for j in range(n):
        z = zg - 2.6 - j * (zg - zd - 4.6) / (n - 1)
        b = np.interp(z, [zd, zg], [R2(np.array(x))[1], R1(np.array(x))[1]]) - 1.7
        kol = max(2, int(2 * b / 3.3))
        if W.POZIOM > 1:
            W.pud(x + 1.2, 0, z - .5, z + .5, .8, 2 * b, 'okno', 0)
            continue
        for i in range(kol):
            if W.los.random() < .86:
                W.pud(x + 1.25, (i - (kol - 1) / 2) * 3.3, z - .95, z + .95, .8, 2.3, 'okno' if W.los.random() < .85 else 'okno_c', 0)
        W.pud(x + 1.0, 0, z - 1.75, z - 1.4, 1.4, 2 * b + 1.2, 'tytan', .05)
    W.nowa('Kadłub', 'Rama pawęży')
    c = g.mean(0)
    loft(np.array([(g - c) * (1, f, f) + c + (dx, 0, 0) for dx, f in ((2.2, 1.0), (1.9, 1.10), (-.7, 1.10), (-1.0, 1.05), (-.9, .93), (1.4, .90))]), 'kosc_j', False)
    loft(np.array([(g - c) * (1, f, f) + c + (dx, 0, 0) for dx, f in ((2.9, 1.0), (2.8, 1.125), (2.0, 1.125), (1.9, 1.0))]), 'zloto', False)


def zbuduj():
    def strona():
        poklad()
        rufa()
    W.obie(strona)
    with W.srodek():
        klin()
        reaktor()
        W.nowa('Systemy', 'Rdzeń rufy')
        R = []
        for x in (-80, -112, -148):
            q = np.array(float(max(min(x, XE[1]), XE[0])))
            g = [p + d for p, d in ((R0(q), (0, 0, -1.6)), (R1(q), (0, -1.4, -1.4)), (R2(q), (0, -1.2, 1.2)), (R3(q), (0, 0, 1.6)))]
            g = [np.array([x, *p[1:]]) for p in g]
            R.append(g + [p * (1, -1, 1) for p in g[2:0:-1]])
        loft(np.array(R), 'wnetrze', False)
        pawez()
