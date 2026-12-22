"""Biodra: tylne błotniki nad silnikami, wloty z listwami w burtach i pióra ogona między beczkami silników.

Ten sam język co bark skrzydła: linie wychodzą z talii, rozchylają się nad zewnętrznymi silnikami i kończą łuskami oraz piórami.
"""
import math

import numpy as np

import warsztat as W
from galerie import galeria, ramy
from linie import BARK, P2, PD2, Q2, QD2, biodro, biodro_d
from osadzenie import osadz
from powierzchnie import Krzywa, Ostrze, listwa, loft, luski, pas, plyta, podklad, poszycie


def kurs(S, v, u=.85):
    a = S.p(np.array(u + .02), np.array(v)) - S.p(np.array(u - .02), np.array(v))
    return math.degrees(math.atan2(a[1], a[0])) % 360


def pokrywy():
    """Pióra wychodzące spod łusek biodra, leżą na zewnętrznych silnikach."""
    wynik = []
    for i, v in enumerate((.13, .37, .61, .85)):
        s = i / 3
        o = biodro.p(np.array(.74), np.array(v))
        k = kurs(biodro, v)
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.45, 180 - 1.5 * s), (1, 178 - 9 * s if i < 3 else 156)], L=(292, 262, 232, 205)[i], szer=46 - 3 * i,
                   wys=(7, 4.2, 4), udzial=.5, czub=.42, ostrosc=1.6, nos=0, wejscie=.80 if i < 3 else .20)
        # skrajne pióro głębiej: burta biodra ucieka tam pod grzbiet i złota listwa wychodziła przez blachę, a krawędź pióra
        # przebijała wierzch burtowego; czubek w bok, bo na wprost wbijał się w pióro burtowe
        b, _ = osadz(biodro, par, 2.5 if i < 3 else 8.5, 1.03, lambda te, z: [(max(.72, te + .12), z - 3 + 2 * s), (1, z - 9 + 5 * s)],
                     [(1, [6, 3, -4, -14][i])], 1.0)
        wynik.append(b)
    return wynik


def ogon():
    """Długie pióra między beczkami: na osi, między silnikami i na zewnątrz."""
    miedzy = Ostrze((-596, 120), kurs=[(0, 180), (.5, 180), (1, 177)], L=298, szer=44, wys=(8, 5, 9),
                    z=[(0, 40), (.4, 47), (.7, 40), (1, 22)], prz=[(0, 0), (1, 0)], udzial=.5, czub=.42, ostrosc=1.6, nos=0)
    burtowe = Ostrze((-596, 212), kurs=[(0, 179), (.35, 176), (1, 166)], L=286, szer=52, wys=(8, 6.5, 8),
                     z=[(0, -34), (.35, -33), (.7, -31), (1, -18)], prz=[(0, -14), (.5, -12), (1, -6)], udzial=.5, czub=.42,
                     ostrosc=1.6, nos=0, wejscie=.22)              # wąska nasada: pióro wyrasta z burty, nie wystaje z niej ucięte
    return [('między silnikami', miedzy), ('burtowe', burtowe)]


def zbuduj():
    from skrzydla import obrzeze, zbuduj_ostrze
    C = pokrywy()
    O = ogon()

    def burta():
        W.nowa('Kadłub', 'Biodro')
        rz = [0, .25, .49, .73, 1]
        poszycie(biodro, rz, dl=(64, 128), skos=.45, detal=.60, pasy=((.845, .895, 'pas'), (.915, .932, 'pas')), h=(1.6, 2.6), gr=7, brzeg_u=(1, 0))
        luski(biodro, rz, .062)
        W.nowa('Kadłub', 'Biodro spód')
        rd = [0, .30, .58, .82, 1]
        poszycie(biodro_d, rd, dl=(70, 140), skos=.45, detal=.55, gr=6, brzeg_u=(1, 0))
        luski(biodro_d, rd, .062)
        W.nowa('Kadłub', 'Listwa biodra')
        t = np.linspace(.02, .99, 60)
        _, n, _, _ = biodro.ramka(t, np.full(60, .985))
        listwa(biodro.p(t, np.full(60, .985)) + n * 1.6, 4, 2.4, 'zloto', n)
        for i, b in enumerate(C):
            zbuduj_ostrze(b, i, 'Pióro ogona', .90, 'kosc', (.3, .5), okucie=False)
        for i, (n_, b) in enumerate(O):
            zbuduj_ostrze(b, i, 'Ogon ' + n_, .92, 'kosc', (.3, .5), okucie=False)
            obrzeze(b, i, 'Ogon ' + n_, .42, .90)
        W.nowa('Systemy', 'Wlot burtowy')
        u = np.linspace(.10, .56, 50)
        c, x, y, z, H = ramy(Q2, QD2, u, (0, 1, 0))
        S = pas(Krzywa(c + y * (H / 2)[:, None] - z * 16, u), Krzywa(c - y * (H / 2)[:, None] - z * 16, u), 0, -1, (.10, .56))
        podklad(S, 'wnetrze', 0, 50, 2)
        for k in range(4):
            q = (k + .5) / 4 - .5
            listwa(c + y * (H * q * .86)[:, None] - z * 13, 3.4, 13.5, 'kosc', z)
            listwa(c + y * (H * q * .86)[:, None] - z * 15 + y * -4.2, 1.0, 1.0, 'blask', z)
        W.nowa('Systemy', 'Burta biodra')
        galeria(Q2, QD2, .0, .095, dl=24, gl=9, typy=['rury', 'zebra', 'okna'])
        galeria(Q2, QD2, .57, .985, dl=27, gl=9, lampa='lampa_z' if W._strona[-1] < 0 else 'lampa_c')
        # szczelina między biodrem a pokładem: maszynownia i świetlna linia
        W.nowa('Systemy', 'Szczelina biodra')
        w = np.linspace(.0, .97, 60)
        G = P2(w)
        D = np.stack([G[:, 0], G[:, 1], np.interp(G[:, 0], [-742, -500, -296], [22, 26, 34])], 1)
        galeria(Krzywa(G - (0, 3, 5), w), Krzywa(D - (0, 5, 0), w), .06, .97, zewn=(0, -1, 0), dl=24, gl=7,
                typy=['rury', 'zebra', 'okna', 'sprzet'])
        W.nowa('Kadłub', 'Obręb biodra')
        listwa(G - (0, 2.5, 5.5), 7, 7.4, 'kosc', (0, 0, 1), 1.0)
        listwa(G - (0, 6.4, 4), 1.2, 2.2, 'okno_c', (0, -1, 0))
        W.nowa('Systemy', 'Gródź rufowa')
        v = np.linspace(.04, .96, 5 if W.POZIOM > 1 else 11)
        R = []
        for u in (.86, .93):
            a, n, _, _ = biodro.ramka(np.full(len(v), u), v)
            b, m, _, _ = biodro_d.ramka(np.full(len(v), u), v)
            R.append(np.concatenate([a - n * 8, (b - m * 7)[::-1]]))
        loft(np.array(R), 'grafit', False)
    W.obie(burta)
    with W.srodek():
        b = Ostrze((-560, 0), kurs=[(0, 180), (1, 180)], L=352, szer=50, wys=(9, 5.5, 10), z=[(0, 50), (.35, 60), (.7, 50), (1, 27)],
                   prz=[(0, 0), (1, 0)], udzial=.5, czub=.42, ostrosc=1.6, nos=0)
        zbuduj_ostrze(b, 0, 'Ogon na osi', .92, 'kosc', (.3, .5), okucie=False)
        obrzeze(b, 0, 'Ogon na osi', .42, .90)
