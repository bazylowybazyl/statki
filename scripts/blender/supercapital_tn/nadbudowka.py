"""Cytadela: trzy opływowe piętra z pasami ciemnych szyb, mostek z odchyloną szybą i płetwa jak w prototypie wyścigowym."""
import math

import numpy as np

import warsztat as W
from linie import GRZBIET
from powierzchnie import Krzywa, Ostrze, Pow, jedn, liczba, listwa, loft, pas, plat, plyta, podklad, poszycie, rama_na, rowno

KROPLA = liczba([(0, .30), (.12, .63), (.28, .92), (.42, 1), (.58, .93), (.74, .71), (.88, .37), (1, 0)])


class Pietro:
    """Jedno piętro: dolny i górny obrys jako krople, s = 0 rufa, s = 1 ostry dziób. wys(s): wysokość ściany."""

    def __init__(self, dol, gora, wys, podstawa, wyp=4.0, wypd=2.0):
        self.xd, self.bd = dol[:2], dol[2]
        self.xg, self.bg = gora[:2], gora[2]
        self.wys, self.podstawa, self.wyp = liczba(wys), podstawa, wyp
        s = np.linspace(0, 1, 60)
        self.D, self.G = Krzywa(self.dolny(s), s), Krzywa(self.gorny(s), s)
        self.C = Krzywa(self.gorny(s) * (1, 0, 1) + np.c_[0 * s, 0 * s, wyp * KROPLA(s)], s)
        self.sciana = pas(self.D, self.G, lambda q: wypd * KROPLA(q), -1)
        self.dach = pas(self.C, self.G, 0, 1)

    def dolny(self, s):
        x = self.xd[0] + (self.xd[1] - self.xd[0]) * s
        return np.stack([x, self.bd * KROPLA(s), self.podstawa(x) - 3], -1)

    def gorny(self, s):
        x = self.xg[0] + (self.xg[1] - self.xg[0]) * s
        xd = self.xd[0] + (self.xd[1] - self.xd[0]) * s
        return np.stack([x, self.bg * KROPLA(s), self.podstawa(xd) + self.wys(s)], -1)

    def z_dachu(self, x):
        """Wysokość dachu na osi."""
        s = (np.asarray(x, float) - self.xg[0]) / (self.xg[1] - self.xg[0])
        return self.C(np.clip(s, 0, 1))[..., 2]

    def zbuduj(self, nazwa, szyba=(.40, .74), s_szyby=(.03, .93), okna=.5, dl=(38, 80)):
        W.nowa('Nadbudówka', nazwa)
        S = self.sciana
        a, b = szyba
        if W.POZIOM > 1:                            # z daleka: ściana, wstęga szyby z linią świateł, dach
            poszycie(S, [0, a], u=(0, .985))
            poszycie(S, [b, 1], u=(0, .985))
            plat(S, (0, .985), (a, b), 'szklo', .5)
            plat(S, s_szyby, (.5 * (a + b) - .04 * okna / .5, .5 * (a + b) + .04 * okna / .5), 'okno', 1)
            W.nowa('Nadbudówka', nazwa + ' dach')
            poszycie(self.dach, [0, 1], u=(0, .965))
            return
        podklad(S, 'szew', -1.0, 60, 4, (.0, .995))
        w = dict(dl=dl, skos=.5, h=(2.4, 3.2), f=.5, podklad_mat=None, krok=12)
        poszycie(S, [0, a], u=(0, .985), detal=.12, brzeg_v=(1, 1), **w)
        poszycie(S, [b, 1], u=(0, .985), detal=0, brzeg_v=(1, 1), **w)
        for u0, u1 in ((0, s_szyby[0]), (s_szyby[1], .985)):
            poszycie(S, [a, b], u=(u0, u1), detal=0, brzeg_v=(0, 0), **{**w, 'dl': (200, 300)})
        # szyba: ciągła wstęga ciemnego szkła, za nią pojedyncze światła
        plyta(S, s_szyby[0], s_szyby[1], a, b, .5, .05, 1.0, 'szklo', 0, 10)
        k = Krzywa(S.p(np.linspace(*s_szyby, 80), np.full(80, .5 * (a + b))), np.linspace(*s_szyby, 80))
        uu, pp, tt, kr = rowno(k, 5.2, *s_szyby)
        H = np.linalg.norm(S.p(uu, np.full(len(uu), b)) - S.p(uu, np.full(len(uu), a)), axis=-1)
        for i, u in enumerate(uu):
            M = S.macierz(u, .5 * (a + b), .5)
            with W.uklad(M):
                if i % 5 == 0:
                    W.pud(0, 0, -.4, 1.2, .9, H[i] + .8, 'grafit_j', .2)
                rz = 2 if H[i] > 10 else 1
                for r in range(rz):
                    if W.los.random() < okna:
                        W.pud(kr * .5, (r - (rz - 1) / 2) * H[i] * .44, 0, .25, 2.9, 1.7,
                              'okno' if W.los.random() < .85 else 'okno_c', 0)
        # okap nad szybą i cienka mosiężna linia na krawędzi dachu
        t = np.linspace(.0, .985, 70)
        _, n, _, _ = S.ramka(t, np.full(70, b))
        listwa(S.p(t, np.full(70, b)) + n * 2.0, 1.8, 2.2, 'popiel', n)
        W.nowa('Nadbudówka', nazwa + ' dach')
        R = self.dach
        poszycie(R, [0, .5, 1], u=(.0, .965), dl=(34, 78), skos=.5, detal=.42, h=(1.2, 2.2), brzeg_v=(0, 1), krok=12)
        _, n, _, _ = R.ramka(t, np.full(70, .99))
        listwa(self.G(t) + n * 1.0, 2.4, 2.0, 'zloto', n)


def pietra():
    deck = lambda x: GRZBIET(np.asarray(x, float))[..., 2]
    p1 = Pietro((-664, -218, 71), (-650, -250, 60), [(0, 20), (.2, 29), (.45, 33), (.7, 26), (.88, 13), (1, 3)], deck, 5)
    p2 = Pietro((-622, -300, 47), (-612, -334, 38), [(0, 14), (.25, 23), (.5, 26), (.74, 20), (.9, 10), (1, 2.5)], p1.z_dachu, 4)
    p3 = Pietro((-566, -378, 31), (-560, -412, 22.5), [(0, 13), (.3, 20), (.55, 23), (.8, 18), (1, 8)], p2.z_dachu, 3)
    return p1, p2, p3


def pletwa(p1, p2, p3):
    """Płetwa od mostka do rufy: niska z przodu, wygięta w górę na końcu, z wklęsłą krawędzią spływu."""
    n = 48
    s = np.linspace(0, 1, n)                        # 0 rufa, 1 przód
    xd = -716 + 236 * s
    zd = np.where(xd > -560, p3.z_dachu(xd) - 4, np.where(xd > -612, p2.z_dachu(xd) - 4, np.where(xd > -650, p1.z_dachu(xd) - 4,
                  GRZBIET(xd)[..., 2] - 4)))
    zd = np.minimum(zd, np.interp(xd, [-716, -650, -600, -556, -490], [62, 70, 100, 128, 150]))
    kr = Krzywa([(-782, 0, 221), (-726, 0, 193), (-660, 0, 174), (-584, 0, 163.5), (-482, 0, 158.5)])
    B0 = kr(s)
    gr = 5.0 * np.sin(np.pi * np.clip(s * .84 + .10, 0, 1)) ** .6
    A = Krzywa(np.c_[xd, gr, zd], s)
    B = Krzywa(np.c_[B0[:, 0], gr * .25 + .3, B0[:, 2]], s)

    def f(u, v):
        p = A(u) + (B(u) - A(u)) * v[..., None]
        p[..., 0] += 26 * (4 * v * (1 - v)) * np.clip(1 - u, 0, 1) ** 2      # wklęsła krawędź spływu
        p[..., 1] += 1.6 * (4 * v * (1 - v)) * np.sin(np.pi * np.clip(u, 0, 1))
        return p
    S = Pow(f, -1)
    W.nowa('Nadbudówka', 'Płetwa')
    poszycie(S, [0, .40, .74, 1], u=(.0, 1), dl=(40, 84), skos=-.5, detal=0, h=(1.0, 1.5), krok=14, pasy=((.10, .24, 'pas'), (.285, .32, 'pas')))
    W.nowa('Nadbudówka', 'Płetwa krawędź')
    listwa(B(s) * (1, 0, 1) + (0, 0, -.6), 3.4, 2.8, 'zloto')
    v = np.linspace(0, 1, 24)
    K = S.p(np.zeros(24), v) * (1, 0, 1)
    listwa(K + (1.4, 0, 0), np.interp(v, [0, 1], [5.4, 2.6]), 3.0, 'grafit', (-1, 0, 0))
    listwa(K[2:-3] - (1.4, 0, 0), 1.2, .8, 'rdzen', (-1, 0, 0))
    return S


def skrzydla_mostka(p3):
    """Wąskie skrzydła mostka odchylone do tyłu, z lampami pozycyjnymi na końcach."""
    def strona():
        W.nowa('Nadbudówka', 'Skrzydło mostka')
        z = float(p3.z_dachu(-430)) - 9
        P = np.array([[-418, 14, z + 1], [-438, 34, z + .6], [-462, 52, z], [-488, 66, z - 1]])
        k = Krzywa(P)
        t = np.linspace(0, 1, 20)
        w = np.interp(t, [0, .5, 1], [40, 24, 9])
        h = np.interp(t, [0, 1], [7, 3.4])
        listwa(k(t) - (0, 0, 3), w, h, 'kosc', (0, 0, 1), 1.0)
        listwa(k(t) + np.c_[w * .5 - 1, 0 * t, h - 4.4], 1.6, 1.6, 'zloto')
        lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
        e = k(np.array(1.0))
        W.pud(e[0], e[1] + 1.2, e[2] - 2.6, e[2] + .9, 9, 3, lam, .3)
    W.obie(strona)


def zbuduj():
    p1, p2, p3 = pietra()

    def burta():
        p1.zbuduj('Pokład 1', (.36, .66), (.05, .90))
        p2.zbuduj('Pokład 2', (.34, .70), (.05, .93))
        p3.zbuduj('Mostek', (.26, .80), (.10, .97), .16, (30, 60))
        pletwa(p1, p2, p3)
    W.obie(burta)
    skrzydla_mostka(p3)
    with W.srodek():
        W.nowa('Nadbudówka', 'Czujniki')
        z = float(p3.z_dachu(-440))
        W.obrot((-446, 0, z - 1), (0, 0, 1), [(0, 9), (2.5, 9), (2.5, 7), (4, 6.6)], 'grafit_j', 28)
        W.czasza((-446, 0, z + 3), 6.4, 4.6, 'kosc_j', 28)
        for x, r in ((-420, 1.1), (-470, 1.4)):
            z = float(p3.z_dachu(x))
            W.walec((x, 0, z - 1), (x - 6, 0, z + 20), r, 'stal', 8, r * .4)
