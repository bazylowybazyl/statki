"""Uzbrojenie: cztery duże kule laserowe w pokładzie (dziobowa w osi, za nią para po bokach, rufowa), małe na barkach i biodrach, wyrzutnie.

Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło tam drobiazgów."""
import math

import numpy as np
from mathutils import Matrix

import kula as K
import uzbrojenie as U
import warsztat as W
from pn_linie import P0, bark, blotnik, kil, poklad, spod_b

W.ZAJETE.clear()
R_KULI, R_BATERII = 16.5, 8.5                                            # promienie kul laserowych: dużej i małej
OSIOWE = [('A', 206.0, 0), ('C', -214.0, 180)]                           # kula w osi: nazwa, x, kurs spoczynkowy
PARA = ('B', 118.0, .53)                                                 # para po bokach osi, strzela obok kuli A: nazwa, x, v na pokładzie
SREDNIE = [(bark, 136.0, .27), (blotnik, 46.0, .27), (blotnik, -206.0, .28)]
DZIALKA = [(bark, 176.0, .22, .5), (bark, 112.0, .66, .35), (blotnik, -8.0, .30, .6), (blotnik, -136.0, .30, .6), (blotnik, -242.0, .62, .4)]
DOLNE_B = [(spod_b, 146.0, .52)]
DOLNE_D = [(spod_b, 214.0, .5), (kil, -150.0, .45), (kil, 40.0, .45)]
WYRZUTNIE = [(158.0, .80), (76.0, .82), (-182.0, .82), (-206.0, .82), (-230.0, .82)]
KD = .86                                                                 # skala działek względem Aquili

for x_, y_ in [(q[1], 0.0) for q in OSIOWE] + [(PARA[1], float(poklad.p(np.array(PARA[1]), np.array(PARA[2]))[1]))]:
    W.ZAJETE.append((x_, y_, 1.75 * R_KULI))
for lista, prom in ((SREDNIE, 21), ([q[:3] for q in DZIALKA], 9)):
    for S_, u_, v_ in lista:
        q_ = S_.p(np.array(float(u_)), np.array(v_))
        W.ZAJETE.append((float(q_[0]), float(q_[1]), prom))
for x_, v_ in WYRZUTNIE:
    q_ = poklad.p(np.array(float(x_)), np.array(v_))
    W.ZAJETE.append((float(q_[0]), float(q_[1]), 13))


NAPIS = (-126.0, .60)                                                   # (x, v) napisu na biodrze
GODLO = (212.0, .42)                                                    # (x, v) orła na barku, tuż za krawędzią pancerza
for S_, (x_, v_), d_ in ((blotnik, NAPIS, (-32, 0, 32)), (bark, GODLO, (0,)), (bark, (84.0, .80), (-14, 6))):
    q_ = S_.p(np.array(x_), np.array(v_))
    W.ZAJETE += [(float(q_[0]) + d, float(q_[1]), 20) for d in d_]


def zbuduj():
    with W.srodek():
        for n, x, kat in OSIOWE:
            U.postaw('Wieża główna ' + n, Matrix.Translation((x, 0, float(P0(np.array(x))[2]) + .30 * R_KULI)) @ Matrix.Rotation(math.radians(kat), 4, 'Z'),
                     lambda: K.cokol(R_KULI), lambda: K.wieza(R_KULI))

    def burta():
        n, x, v = PARA
        U.postaw('Wieża główna ' + n, U.gniazdo(poklad, x, v, .5, .30 * R_KULI), lambda: K.cokol(R_KULI), lambda: K.wieza(R_KULI))
        for i, (S, u, v) in enumerate(SREDNIE):
            W.nowa('Kadłub', f'Owiewka baterii {i + 1}')
            K.owiewka(S, u, v, R_BATERII, 3.9, 3.4, 1.62, 3)
            U.postaw(f'Bateria {i + 1}', U.gniazdo(S, u, v, 0, 3.4 + .13 * R_BATERII, .5), lambda: K.kolnierz(R_BATERII, 8), lambda: K.wieza(R_BATERII))
        for i, (S, u, v, p) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(S, u, v, p, 1.6), U.pierscien(4.6, 6, 0), lambda: U.skala(KD, U.dzialko))
        for i, (S, u, v) in enumerate(DOLNE_B):
            U.postaw(f'Bateria dolna {i + 1}', U.gniazdo(S, u, v, 1, 2.2), lambda: K.kolnierz(R_BATERII, 11), lambda: K.wieza(R_BATERII))
        for i, (S, u, v) in enumerate(DOLNE_D):
            U.postaw(f'Działko dolne {i + 1}', U.gniazdo(S, u, v, 1, 1.6), U.pierscien(4.6, 7, 0), lambda: U.skala(KD, U.dzialko))
        if W.POZIOM > 1:
            return
        for i, (x, v) in enumerate(WYRZUTNIE):
            G = U.gniazdo(poklad, x, v, 0, 1.4)
            W.nowa('Broń', f'Wyrzutnia rakiet {i + 1}', G)
            with W.uklad(G @ Matrix.Scale(.82, 4)):
                U.wyrzutnia()
    W.obie(burta)
