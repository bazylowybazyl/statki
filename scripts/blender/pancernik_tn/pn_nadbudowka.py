"""Nadbudówka: trzy opływowe piętra, skrzydła mostka, maszt z antenami ścianowymi i niska płetwa za nim."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from nadbudowka import Pietro
from pn_linie import P0
from powierzchnie import Krzywa, Pow, listwa, loft, plyta, poszycie

K = .84                                                     # piętra liczone w większych jednostkach, żeby blachy i okna miały skalę okrętu
S = Matrix.Scale(K, 4)


def pietra():
    deck = lambda x: P0(np.asarray(x, float) * K)[..., 2] / K
    p1 = Pietro((-196, -10, 51), (-188, -36, 43), [(0, 17), (.2, 24), (.45, 27), (.7, 22), (.88, 11), (1, 3)], deck, 4)
    p2 = Pietro((-176, -50, 34), (-169, -78, 27), [(0, 13), (.25, 21), (.5, 23), (.74, 18), (.9, 9), (1, 2.5)], p1.z_dachu, 3)
    p3 = Pietro((-156, -84, 23), (-151, -106, 17), [(0, 13), (.3, 19), (.55, 21), (.8, 17), (1, 8)], p2.z_dachu, 2.4)
    return p1, p2, p3


def skrzydlo_mostka(p3):
    """Odkryte skrzydło mostka nad burtą: cienkie, cofnięte, z lampą na końcu."""
    W.nowa('Nadbudówka', 'Skrzydło mostka')
    z = float(p3.z_dachu(-122)) - 8
    k = Krzywa(np.array([[-114, 10, z + 1], [-126, 28, z + .6], [-141, 45, z], [-157, 58, z - 1]]))
    t = np.linspace(0, 1, 18)
    w, h = np.interp(t, [0, .5, 1], [34, 20, 8]), np.interp(t, [0, 1], [6, 3])
    listwa(k(t) - (0, 0, 3), w, h, 'kosc', (0, 0, 1), .9)
    listwa(k(t) + np.c_[w * .5 - .8, 0 * t, h - 4.2], 1.4, 1.4, 'zloto')
    e = k(np.array(1.0))
    W.pud(e[0], e[1] + 1, e[2] - 2.4, e[2] + .8, 7.6, 2.6, 'lampa_z' if W._strona[-1] < 0 else 'lampa_c', .3)


def maszt(p3):
    """Maszt odchylony do tyłu: ośmiokątny słup z antenami ścianowymi, dwie reje i dalmierz na szczycie."""
    W.nowa('Nadbudówka', 'Maszt')
    z0 = float(p3.z_dachu(-128)) - 3
    f = lambda t: (-126 - 15 * t, 15.5 - 7.4 * t, 11.0 - 5.0 * t, z0 + 47 * t)

    def prz(t):
        x, a, b, z = f(t)
        c = .42
        return [(x + a, -b * c, z), (x + a, b * c, z), (x + a * c, b, z), (x - a * c, b, z), (x - a, b * c, z), (x - a, -b * c, z), (x - a * c, -b, z), (x + a * c, -b, z)]
    loft(np.array([prz(t) for t in (0, .30, .31, .66, .67, 1)]), 'kosc', False)
    for t, d in ((.305, 1.2), (.665, 1.0), (1.0, 1.0)):
        x, a, b, z = f(t)
        q = np.array(prz(t))
        c = np.array([x, 0, z])
        loft(np.array([c + (q - c) * (1 + d * .1) - (0, 0, .7), c + (q - c) * (1 + d * .1) + (0, 0, .9)]), 'zloto', False)
    x, a, b, z = f(.48)
    for s in (-1, 1):                                       # anteny ścianowe na bokach i z przodu
        W.belka((x - 5.2, s * (b + .1), z), (x + 5.2, s * (b + .1), z), 13, 1.2, 'grafit_j', (0, s, 0))
        W.belka((x - 4.2, s * (b + .8), z), (x + 4.2, s * (b + .8), z), 11, .8, 'szklo', (0, s, 0))
    W.pud(x + a - .2, 0, z - 6.5, z + 6.5, 1.8, 7.6, 'grafit_j', .3)
    W.pud(x + a + .8, 0, z - 5.5, z + 5.5, .8, 6.2, 'szklo', .1)
    for t, L, lam in ((.80, 23, True), (.94, 15, False)):
        x, a, b, z = f(t)
        P = np.array([[x - 3 - abs(q) * 5, q * L, z - abs(q) * .8] for q in np.linspace(-1, 1, 9)])
        listwa(P, np.interp(np.linspace(-1, 1, 9), [-1, 0, 1], [1.8, 4.2, 1.8]), 1.6, 'kosc_j', (0, 0, 1), .4)
        for q in (-1, 1) if lam else ():
            W.pud(x - 8, q * L, z - 1.4, z + 1.4, 3.4, 1.8, 'lampa_c' if q > 0 else 'lampa_z', .2)
    x, a, b, z = f(1.0)
    W.obrot((x, 0, z), (0, 0, 1), [(0, 4.6), (1.6, 4.6), (1.6, 3.4), (3.0, 3.0)], 'grafit_j', 24)
    W.pud(x, 0, z + 3.0, z + 6.6, 4.2, 26, 'dzialo_j', .5, 1.2)
    for q in (-1, 1):
        W.obrot((x - 1.6, q * 12.2, z + 4.8), (1, 0, 0), [(0, 2.2), (4.4, 2.2), (4.4, 1.6), (4.0, 1.5)], 'grafit_j', 14)
    W.czasza((x, 0, z + 6.4), 3.4, 2.6, 'kosc_j', 20)
    W.walec((x - 2.5, 0, z + 6), (x - 9, 0, z + 30), .7, 'stal', 6, .25)


def pletwa(p1, p2, p3):
    """Niska płetwa od masztu ku rufie: jedna gładka linia, dwa granatowe pasy."""
    s = np.linspace(0, 1, 40)                               # 0 rufa, 1 przód
    xd = -198 + 66 * s
    zd = np.where(xd > -151, p3.z_dachu(xd) - 3, np.where(xd > -169, p2.z_dachu(xd) - 3, np.where(xd > -188, p1.z_dachu(xd) - 3, P0(xd * K)[..., 2] / K - 3)))
    gor = Krzywa([(-216, 0, 124), (-192, 0, 115), (-166, 0, 112), (-134, 0, 118)])(s)
    gr = 3.6 * np.sin(np.pi * np.clip(s * .84 + .10, 0, 1)) ** .6
    A, B = Krzywa(np.c_[xd, gr, zd], s), Krzywa(np.c_[gor[:, 0], gr * .25 + .3, gor[:, 2]], s)

    def f(u, v):
        p = A(u) + (B(u) - A(u)) * v[..., None]
        p[..., 0] += 15 * (4 * v * (1 - v)) * np.clip(1 - u, 0, 1) ** 2      # wklęsła krawędź spływu
        return p
    Z = Pow(f, -1)
    W.nowa('Nadbudówka', 'Płetwa')
    poszycie(Z, [0, .5, 1], u=(0, 1), dl=(26, 50), skos=-.5, detal=0, h=(.9, 1.3), krok=10, pasy=((.16, .34, 'pas'), (.42, .48, 'pas')))
    W.nowa('Nadbudówka', 'Płetwa krawędź')
    listwa(B(s) * (1, 0, 1) - (0, 0, .5), 2.8, 2.4, 'zloto')
    v = np.linspace(0, 1, 20)
    listwa(Z.p(np.zeros(20), v) * (1, 0, 1) + (1.2, 0, 0), np.interp(v, [0, 1], [4.4, 2.2]), 2.4, 'grafit', (-1, 0, 0))


def zbuduj():
    p = pietra()

    def burta():
        with W.uklad(S):
            p[0].zbuduj('Cytadela 1', (.36, .68), (.05, .90), .55, (34, 64))
            p[1].zbuduj('Cytadela 2', (.34, .70), (.05, .93), .45, (30, 60))
            p[2].zbuduj('Mostek', (.26, .80), (.10, .97), .16, (26, 50))
            skrzydlo_mostka(p[2])
            pletwa(*p)
    W.obie(burta)
    with W.srodek():
        with W.uklad(S):
            maszt(p[2])
