"""Uzbrojenie: pięć dwulufowych baterii (trzy z przodu obok siebie, dwie wyżej na biodrach), sześć działek obrony, wyrzutnie w pokładzie.

Wieże pochodzą z Aquili, w mniejszej skali. Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło tam drobiazgów."""
import math

import numpy as np
from mathutils import Matrix

import uzbrojenie as U
import warsztat as W
from ns_blacha import owiewka
from ns_linie import G0, biodro, biodro_d, grzbiet, poklad
from powierzchnie import loft

W.ZAJETE.clear()
RAMIE = (27.0, 27.0, 23.0, .64)                             # x, y, wysokość osi wieży, skala
OS = (42.0, 27.8, .56)                                      # wieża na pokładzie: x, wysokość, skala
BIODRO = (.555, .60, .60, 5.4)                              # u, v na biodrze, skala, wysokość nad pancerzem
DZIALKA = [(poklad, 79, .52, .60, 1.7), (biodro, .27, .80, .64, 1.8), (biodro_d, .52, .55, .64, 1.6)]
WYRZUTNIE = (3.4, 14.0, 24.6)
Y_WYRZ = 4.9


def pkt(S, u, v):
    return S.p(np.array(float(u)), np.array(float(v)))


W.ZAJETE += [(RAMIE[0] + 1, RAMIE[1], 16), (OS[0] + 1, 0, 13)]
q_ = pkt(biodro, *BIODRO[:2])
W.ZAJETE.append((float(q_[0]) + 1, float(q_[1]), 15))
for S_, u_, v_, *_ in DZIALKA:
    q_ = pkt(S_, u_, v_)
    W.ZAJETE.append((float(q_[0]), float(q_[1]), 5.5))
for x_ in WYRZUTNIE:
    W.ZAJETE.append((x_, Y_WYRZ, 6.5))


def barbeta(h, r=13.4, n=12):
    """Opancerzona podstawa wieży [j. wieży]: segmenty pancerza ze szczelinami, u góry pierścień z mosiężną linią."""
    def f():
        U.pierscien(12.6, 14, 0)()
        W.obrot((0, 0, -h - 1), (0, 0, 1), [(0, r + 1.0), (h - 1.4, r)], 'szew', 40, zamknij=False)
        for k in range(n):
            a = [math.tau * (k + q) / n for q in (.04, .35, .65, .96)]
            obw = lambda R, z: [(R * math.cos(q), R * math.sin(q), z) for q in a]
            R0, R1 = r + 2.6, r + 1.1
            V = [obw(R0, -h - 1), obw(R0 - .2, -max(h * .45, 5.5)), obw(R1, -2.6)]
            V2 = [[(x * (1 - 1.2 / R0), y * (1 - 1.2 / R0), z) for x, y, z in p][::-1] for p in V]
            loft(np.array([p + q for p, q in zip(V, V2)]), 'kosc' if k % 3 else 'popiel', False)
        if h > 9 and W.POZIOM < 2:
            W.obrot((0, 0, -7.0), (0, 0, 1), [(0, r + 2.5), (0, r + 3.1), (1.0, r + 3.1), (1.0, r + 2.5)], 'zloto', 40, zamknij=False)
    return f


def zbuduj():
    def burta():
        x, y, z, k = RAMIE
        U.postaw('Bateria 1', Matrix.Translation((x, y, z)), lambda: U.skala(k, barbeta((z - 7.5) / k)), lambda: U.skala(k, U.wieza_srednia))
        u, v, k2, h = BIODRO
        W.nowa('Kadłub', 'Owiewka baterii 2')
        owiewka(biodro, u, v, 19, 11, 3.4)
        U.postaw('Bateria 2', U.gniazdo(biodro, u, v, 1, h), lambda: U.skala(k2, barbeta((h - .6) / k2)), lambda: U.skala(k2, U.wieza_srednia))
        for i, (S, u, v, k3, h) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(S, u, v, 1, h), lambda: U.skala(k3, U.pierscien(6.4, 7, 0)), lambda: U.skala(k3, U.dzialko))
        for i, x in enumerate(WYRZUTNIE):
            if W.POZIOM > 1:
                break
            M = grzbiet.macierz(np.array(x), np.array(Y_WYRZ / 10.6), .7)
            W.nowa('Broń', f'Wyrzutnia rakiet {i + 1}', M)
            with W.uklad(M):
                U.skala(.365, U.wyrzutnia)
    W.obie(burta)
    with W.srodek():
        x, z, k = OS
        h = z - float(G0(np.array(x))[2])
        U.postaw('Bateria osiowa', Matrix.Translation((x, 0, z)), lambda: U.skala(k, barbeta((h - .4) / k)), lambda: U.skala(k, U.wieza_srednia))
