"""Uzbrojenie: pięć kul laserowych (para na pokładach po bokach grzbietu, jedna na grzbiecie, para na biodrach), sześć działek obrony, wyrzutnie w pokładzie.

Kule i działka pochodzą z Aquili, w mniejszej skali. Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło tam drobiazgów."""
import numpy as np
from mathutils import Matrix

import kula as K
import uzbrojenie as U
import warsztat as W
from ns_linie import G0, biodro, biodro_d, grzbiet, poklad

W.ZAJETE.clear()
R = 5.2                                                     # promień kuli laserowej
RAMIE = (57.0, .60)                                         # x, v na pokładzie, przed końcem grzbietu
OS = 39.0                                                   # x kuli na grzbiecie
BIODRO = (.555, .60)                                        # u, v na biodrze
DZIALKA = [(poklad, 79, .52, .60, 1.7), (biodro, .27, .80, .64, 1.8), (biodro_d, .52, .55, .64, 1.6)]
WYRZUTNIE = (3.4, 14.0, 24.6)
Y_WYRZ = 4.9


def pkt(S, u, v):
    return S.p(np.array(float(u)), np.array(float(v)))


def mocowania():
    """Kule laserowe: nazwa, układ gniazda, czy strzela prosto przed dziób. Pary podane dla lewej burty."""
    return [('Bateria 1', U.gniazdo(poklad, *RAMIE, 0, .30 * R + .7, .5), True),
            ('Bateria osiowa', Matrix.Translation((OS, 0, float(G0(np.array(OS))[2]) + .30 * R)), True),
            ('Bateria 2', U.gniazdo(biodro, *BIODRO, 0, 1.9 + .13 * R, .5), False)]


W.ZAJETE.append((OS, 0, 10))
for q_ in (pkt(poklad, *RAMIE), pkt(biodro, *BIODRO)):
    W.ZAJETE.append((float(q_[0]) - 1, float(q_[1]), 13))
for S_, u_, v_, *_ in DZIALKA:
    q_ = pkt(S_, u_, v_)
    W.ZAJETE.append((float(q_[0]), float(q_[1]), 5.5))
for x_ in WYRZUTNIE:
    W.ZAJETE.append((x_, Y_WYRZ, 6.5))


def zbuduj():
    M = {n: (n, m) for n, m, _ in mocowania()}

    def burta():
        U.postaw(*M['Bateria 1'], lambda: K.cokol(R, .75 * R), lambda: K.wieza(R))
        W.nowa('Kadłub', 'Owiewka baterii 2')
        K.owiewka(biodro, *BIODRO, R, 3.9, 1.9, 1.62, 3, 1.25)
        U.postaw(*M['Bateria 2'], lambda: K.kolnierz(R, .75 * R), lambda: K.wieza(R))
        for i, (S, u, v, k3, h) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(S, u, v, 1, h), lambda: U.skala(k3, U.pierscien(6.4, 7, 0)), lambda: U.skala(k3, U.dzialko))
        for i, x in enumerate(WYRZUTNIE):
            if W.POZIOM > 1:
                break
            G = grzbiet.macierz(np.array(x), np.array(Y_WYRZ / 10.6), .7)
            W.nowa('Broń', f'Wyrzutnia rakiet {i + 1}', G)
            with W.uklad(G):
                U.skala(.365, U.wyrzutnia)
    W.obie(burta)
    with W.srodek():
        U.postaw(*M['Bateria osiowa'], lambda: K.cokol(R, .75 * R), lambda: K.wieza(R))
