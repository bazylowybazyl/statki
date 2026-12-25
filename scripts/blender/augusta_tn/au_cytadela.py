"""Cytadela: pięć opływowych pięter ze wstęgami okien, mostek z odchyloną szybą, płetwa i platformy pod działa osiowe."""
import numpy as np
from mathutils import Vector

import warsztat as W
from au_kadlub import poklad_g
from au_warsztat import BL, kwadraty, okna
from nadbudowka import Pietro as _Pietro
from powierzchnie import Krzywa, Pow, listwa, plyta, podklad, poszycie, ramy_krzywej


def pod(x):
    """Wysokość pokładu lancy na osi (wierzch wyższej skorupy)."""
    x = np.asarray(x, float)
    return poklad_g.p(x, np.zeros(x.shape))[..., 2]


class Pietro(_Pietro):
    """Piętro z Aquili, ale z kilkoma wstęgami szyb: jedno takie piętro ma cztery do sześciu pokładów."""

    def zbuduj(self, nazwa, pasma, s_szyby=(.03, .94), gest=.62, dl=(70, 140), dach=3, okap=True):
        S = self.sciana
        W.nowa('Nadbudówka', nazwa)
        podklad(S, 'szew', -1.0, 90, 6, (.0, .995))
        w = {**BL, 'dl': dl, 'h': (4.4, 5.8), 'podklad_mat': None, 'krok': 26}
        gran = [0] + [q for p in pasma for q in p] + [1]
        for a, b in zip(gran[::2], gran[1::2]):
            poszycie(S, [a, b], u=(0, .985), detal=.10 if b - a > .2 else 0, brzeg_v=(1, 1), **w)
        for a, b in pasma:
            for u0, u1 in ((0, s_szyby[0]), (s_szyby[1], .985)):
                poszycie(S, [a, b], u=(u0, u1), detal=0, brzeg_v=(0, 0), **{**w, 'dl': (400, 500)})
            plyta(S, *s_szyby, a, b, .8, .05, 2, 'szklo', 0, 22)
            H = float(np.linalg.norm(S.p(np.array(.4), np.array(b)) - S.p(np.array(.4), np.array(a))))
            n = max(1, int(H / 5.6))
            okna(S, s_szyby, a + (b - a) * (np.arange(n) + .5) / n, 7.2, 3.2, 2.3, gest, 1.2)
            k = Krzywa(S.p(np.linspace(*s_szyby, 90), np.full(90, .5 * (a + b))), np.linspace(*s_szyby, 90))
            L = float(np.linalg.norm(np.diff(k(np.linspace(*s_szyby, 90)), axis=0), axis=1).sum())
            for u in np.linspace(*s_szyby, max(3, int(L / 42))):
                with W.uklad(S.macierz(float(u), .5 * (a + b), .8)):
                    W.pud(0, 0, -.6, 3.4, 2.4, H + 1, 'grafit_j', .5)
            t = np.linspace(0, .985, 90)
            _, m, _, _ = S.ramka(t, np.full(90, b))
            listwa(S.p(t, np.full(90, b)) + m * 4, 3.4, 5, 'popiel', m, .5)
        W.nowa('Nadbudówka', nazwa + ' dach')
        R = self.dach
        poszycie(R, list(np.linspace(0, 1, dach + 1)), u=(.0, .965), detal=.45, brzeg_v=(0, 1), **{**BL, 'dl': (70, 150), 'krok': 26})
        t = np.linspace(.0, .985, 90)
        _, m, _, _ = R.ramka(t, np.full(90, .99))
        listwa(self.G(t) + m * 2.4, 6, 5, 'zloto', m, .8)
        # ściana od rufy: piętro zaczyna się pełną szerokością, więc bez niej z tyłu ziałaby dziura
        W.nowa('Nadbudówka', nazwa + ' ściana rufowa')
        a, b, c = self.D(np.array(0.0)), self.G(np.array(0.0)), self.C(np.array(0.0))
        q = [(a[0], 0, a[2]), tuple(a), tuple(b), (c[0], 0, c[2])]
        if W.normalna([Vector(v) for v in q]).x > 0:
            q = q[::-1]
        W.polac(q, 60, 'kosc', (2.6, 4), 2, -.8, 8, .5)
        for f in (.34, .62):
            n = max(1, int(.72 * a[1] / 9))
            kwadraty(np.c_[np.full(n, a[0] + (b[0] - a[0]) * f - 5.5), (np.arange(n) + .5) * 9, np.full(n, a[2] + (b[2] - a[2]) * f)], np.tile((0, 1.0, 0), (n, 1)), np.tile((0, 0, 1.0), (n, 1)), 4, 3, 'okno')
        if okap:                                        # rząd świateł na krawędzi tarasu
            okna(R, (.02, .92), (.90,), 26, 5, 2.6, .85, 5.4, 0, False)


def pietra():
    p1 = Pietro((-1990, -250, 208), (-1955, -335, 184), [(0, 52), (.2, 74), (.45, 82), (.7, 66), (.88, 35), (1, 8)], pod, 11, 5)
    p2 = Pietro((-1880, -560, 152), (-1852, -640, 130), [(0, 42), (.25, 62), (.5, 70), (.74, 54), (.9, 28), (1, 7)], p1.z_dachu, 9, 4)
    p3 = Pietro((-1750, -800, 110), (-1728, -880, 92), [(0, 38), (.3, 56), (.55, 62), (.8, 47), (1, 14)], p2.z_dachu, 8, 4)
    p4 = Pietro((-1630, -985, 78), (-1613, -1058, 64), [(0, 34), (.3, 50), (.55, 56), (.8, 43), (1, 16)], p3.z_dachu, 7, 3)
    p5 = Pietro((-1530, -1135, 52), (-1516, -1204, 39), [(0, 30), (.3, 44), (.55, 50), (.8, 41), (1, 20)], p4.z_dachu, 6, 3)
    return p1, p2, p3, p4, p5


def platformy():
    """Podwyższenia pod działa osiowe: przednie strzela nad parą z dziobu, tylne nad dolinami."""
    a = Pietro((590, 1130, 150), (608, 1080, 130), [(0, 48), (.3, 66), (.6, 62), (1, 18)], pod, 5, 3)
    b = Pietro((-250, 230, 152), (-232, 180, 132), [(0, 50), (.3, 68), (.6, 64), (1, 18)], pod, 5, 3)
    return a, b


def mostek_dziobu():
    """Niska sterówka na grzbiecie dziobu."""
    return Pietro((1880, 2170, 40), (1896, 2136, 31), [(0, 14), (.3, 23), (.6, 25), (.85, 17), (1, 7)], pod, 4, 2)


def bok_pletwy():
    """Lewy bok płetwy: u od rufy ku dziobowi, v od pokładu w górę. Zwraca też krzywą górnej krawędzi."""
    s = np.linspace(0, 1, 60)
    xd = -2090 + 640 * s
    zd = Krzywa([[190], [232], [300], [372], [442], [520]], [-2090, -1955, -1852, -1728, -1613, -1450])(xd)[:, 0]       # gładka, cała schowana pod dachami
    kr = Krzywa([(-2350, 0, 792), (-2170, 0, 706), (-1980, 0, 648), (-1750, 0, 612), (-1450, 0, 594)])
    B0 = kr(s)
    gr = 15 * np.sin(np.pi * np.clip(s * .84 + .10, 0, 1)) ** .6
    A, B = Krzywa(np.c_[xd, gr, zd], s), Krzywa(np.c_[B0[:, 0], gr * .25 + .8, B0[:, 2]], s)

    def f(u, v):
        p = A(u) + (B(u) - A(u)) * v[..., None]
        p[..., 0] += 84 * (4 * v * (1 - v)) * np.clip(1 - u, 0, 1) ** 2
        p[..., 1] += 4.6 * (4 * v * (1 - v)) * np.sin(np.pi * np.clip(u, 0, 1))
        return p
    return Pow(f, -1), B


def pletwa():
    """Płetwa od mostka do rufy: niska z przodu, wygięta w górę na końcu, z wklęsłą krawędzią spływu."""
    S, B = bok_pletwy()
    s = np.linspace(0, 1, 60)
    W.nowa('Nadbudówka', 'Płetwa')
    poszycie(S, [0, .28, .54, .78, 1], u=(.0, 1), detal=.12, pasy=((.10, .22, 'pas'), (.26, .30, 'pas')), **{**BL, 'dl': (90, 180), 'skos': -.5, 'h': (2.4, 3.4)})
    W.nowa('Nadbudówka', 'Płetwa krawędź')
    listwa(B(s) * (1, 0, 1) + (0, 0, -1.6), 9, 7, 'zloto', faza=1.2)
    v = np.linspace(0, 1, 30)
    K = S.p(np.zeros(30), v) * (1, 0, 1)
    listwa(K + (4, 0, 0), np.interp(v, [0, 1], [15, 7]), 8, 'grafit', (-1, 0, 0))
    listwa(K[2:-3] - (4, 0, 0), 3.2, 2.2, 'rdzen', (-1, 0, 0))
    okna(S, (.42, .96), np.linspace(.10, .42, 6), 9, 3, 2.4, .5, 4)


def skrzydla_mostka(p):
    def strona():
        W.nowa('Nadbudówka', 'Skrzydło mostka')
        z = float(p.z_dachu(-1290)) - 26
        k = Krzywa(np.array([[-1296, 30, z + 3], [-1326, 84, z + 5], [-1374, 134, z + 8], [-1444, 176, z + 12]]))
        t = np.linspace(0, 1, 30)
        w, h = np.interp(t, [0, .35, .8, 1], [66, 46, 24, 9]), np.interp(t, [0, 1], [11, 5])
        listwa(k(t) - (0, 0, 5), w, h, 'kosc', (0, 0, 1), 2)
        _, S, G = ramy_krzywej(k(t))
        for z_ in (1, -1):
            listwa(k(t) + S * (z_ * (w / 2 - 1.4))[:, None] + (0, 0, 1) * (h - 6)[:, None], 2.8, 3, 'zloto', (0, 0, 1), .5)
        listwa(k(t[2:-3]) + S[2:-3] * (w[2:-3] / 2)[:, None] - (0, 0, 2), 1.6, 1.4, 'okno', S[2:-3])
        e = k(np.array(1.0))
        W.pud(e[0], e[1] + 1, e[2] - 5, e[2] + 2, 15, 7, 'lampa_c', .8)
    W.obie(strona)


def zbuduj():
    P = pietra()
    A = platformy()

    def burta():
        P[0].zbuduj('Pokład 1', ((.20, .38), (.56, .74)), (.04, .90))
        P[1].zbuduj('Pokład 2', ((.22, .40), (.60, .78)), (.04, .92))
        P[2].zbuduj('Pokład 3', ((.28, .64),), (.05, .93), dach=2)
        P[3].zbuduj('Pokład 4', ((.28, .66),), (.05, .94), dl=(50, 100), dach=2)
        P[4].zbuduj('Mostek', ((.22, .82),), (.10, .97), .30, (44, 84), 2)
        for i, a in enumerate(A):
            a.zbuduj(f'Platforma działa {i + 1}', ((.34, .66),), (.05, .88), .7, (60, 120), 2)
        mostek_dziobu().zbuduj('Mostek dziobu', ((.26, .80),), (.08, .96), .35, (44, 84), 1, False)
        pletwa()
    W.obie(burta)
    skrzydla_mostka(P[4])
    with W.srodek():
        W.nowa('Nadbudówka', 'Czujniki')
        z = float(P[4].z_dachu(-1330))
        W.obrot((-1340, 0, z - 2), (0, 0, 1), [(0, 26), (7, 26), (7, 20), (11, 19)], 'grafit_j', 40)
        W.czasza((-1340, 0, z + 8), 18, 13, 'kosc_j', 40)
        for x, y, h, r in ((-1262, 0, 62, 3.2), (-1395, 12, 86, 2.6), (-1395, -12, 74, 2.6), (-1436, 0, 54, 3)):
            z = float(P[4].z_dachu(x)) - 3
            W.walec((x, y, z), (x - h * .30, y * 1.2, z + h), r, 'stal', 8, r * .35)
            W.obrot((x, y, z), (0, 0, 1), [(0, 7), (5, 5)], 'grafit', 12)
        for x, w in ((-760, 34), (-690, 28)):               # kopuły dalocelowników na tarasach
            z = float(P[1].z_dachu(x))
            W.obrot((x, 0, z - 2), (0, 0, 1), [(0, w * .5), (6, w * .5), (6, w * .40), (12, w * .38)], 'grafit_j', 32)
            W.czasza((x, 0, z + 9), w * .37, w * .26, 'kosc_j', 32)
