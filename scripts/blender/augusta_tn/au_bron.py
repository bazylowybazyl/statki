"""Uzbrojenie: pięć wielkich kul na lancy, rząd dużych wzdłuż wyższej skorupy obu burt, małe na niższej, działka obrony i bloki wyrzutni.

Kule, działka i wyrzutnie pochodzą z Aquili. Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło pod bronią drobiazgów."""
import numpy as np
from mathutils import Matrix

import kula as K
import uzbrojenie as U
import warsztat as W
from au_burty import bark_g, bark_n, biodro_g, biodro_n
from au_cytadela import platformy, pod
from au_kadlub import poklad_g, poklad_n
from au_linie import STEPKA, bark_d, biodro_d

W.ZAJETE.clear()
R_MAIOR, R_ORBIS, R_MINOR = 62.0, 36.0, 17.0
OSIOWE = [1640.0]                                                       # x wielkiej kuli na osi pokładu
PARA = (1330.0, .92)                                                    # x, v pary obok osi (na wyższej skorupie)
NA_PLATFORMACH = [(0, 850.0), (1, -30.0)]                               # numer platformy, x
DUZE = [(bark_g, .90, .46), (bark_g, .755, .64), (bark_g, .60, .69), (biodro_g, .27, .50), (biodro_g, .41, .50), (biodro_g, .55, .50), (biodro_g, .69, .48)]
MALE = [(bark_n, .90, .42), (bark_n, .76, .50), (bark_n, .60, .52), (bark_n, .42, .55), (bark_n, .20, .55), (biodro_n, .16, .55), (biodro_n, .32, .52), (biodro_n, .43, .24),
        (biodro_n, .62, .16), (biodro_n, .79, .30), (poklad_n, 1880, .45), (poklad_n, 1430, .55), (poklad_n, 1060, .55), (poklad_n, -760, .50), (poklad_n, -1440, .50)]
DZIALKA = [(bark_n, .97, .80), (bark_n, .68, .82), (bark_n, .51, .20), (bark_n, .30, .85), (bark_g, .83, .18), (bark_g, .97, .22), (biodro_n, .08, .25), (biodro_n, .24, .85),
           (biodro_n, .39, .80), (biodro_n, .52, .92), (biodro_n, .80, .84), (biodro_g, .34, .16), (biodro_g, .62, .16), (biodro_g, .80, .25), (poklad_n, 2200, .5), (poklad_n, 1660, .72),
           (poklad_n, 820, .6), (poklad_n, -1100, .5), (poklad_n, -1800, .5)]
DZIALKA_D = [(bark_d, .40, .5), (bark_d, .74, .3), (biodro_d, .35, .5), (biodro_d, .62, .7), (biodro_d, .84, .3)]
MALE_D = [(bark_d, .60, .62), (biodro_d, .22, .5), (biodro_d, .50, .35), (biodro_d, .72, .52)]
OS_D = [1300.0, 860.0, -1700.0]                                         # duże kule pod stępką
WYRZUTNIE = [(poklad_g, x, .52) for x in np.arange(300, 620, 52.0)] + [(poklad_g, x, .82) for x in np.arange(300, 620, 52.0)] + [(poklad_g, x, .60) for x in (1010, 1062, 1114)] \
    + [(biodro_n, u, .62) for u in (.86, .895)]


def _zajmij(S, u, v, r):
    q = S.p(np.array(float(u)), np.array(float(v)))
    W.ZAJETE.append((float(q[0]), abs(float(q[1])), r))


for x_ in OSIOWE:
    W.ZAJETE.append((x_, 0.0, 1.8 * R_MAIOR))
_zajmij(poklad_g, *PARA, 1.8 * R_MAIOR)
for lista_, r_ in ((DUZE, 2.6 * R_ORBIS), (MALE, 2.9 * R_MINOR), (DZIALKA, 14), (DZIALKA_D, 14), (MALE_D, 30), (WYRZUTNIE, 36)):
    for S_, u_, v_ in lista_:
        _zajmij(S_, u_, v_, r_)


def kula(nazwa, M, r, cokol, gl):
    U.postaw(nazwa, M, (lambda: K.cokol(r, gl)) if cokol else (lambda: K.kolnierz(r, gl)), lambda: K.wieza(r))


def zbuduj():
    P = platformy()

    def strona():
        kula('Wielka kula para', U.gniazdo(poklad_g, *PARA, .5, .30 * R_MAIOR + 3), R_MAIOR, True, 34)
        for i, (S, u, v) in enumerate(DUZE):
            W.nowa('Kadłub', f'Owiewka dużej kuli {i + 1}')
            K.owiewka(S, u, v, R_ORBIS, 3.7, 9, 1.5, 5, 7)
            kula(f'Duża kula {i + 1}', U.gniazdo(S, u, v, 0, 9 + .13 * R_ORBIS, .5), R_ORBIS, False, 26)
        for i, (S, u, v) in enumerate(MALE):
            W.nowa('Kadłub', f'Owiewka małej kuli {i + 1}')
            K.owiewka(S, u, v, R_MINOR, 3.9, 7.5, 1.62, 3, 6)
            kula(f'Mała kula {i + 1}', U.gniazdo(S, u, v, 0, 7.5 + .13 * R_MINOR, .5), R_MINOR, False, 16)
        for i, (S, u, v) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(S, u, v, .5, 7), U.pierscien(6.4, 14, 0), U.dzialko)
        for i, (S, u, v) in enumerate(DZIALKA_D):
            U.postaw(f'Działko dolne {i + 1}', U.gniazdo(S, u, v, .8, 7), U.pierscien(6.4, 14, 0), U.dzialko)
        for i, (S, u, v) in enumerate(MALE_D):
            kula(f'Mała kula dolna {i + 1}', U.gniazdo(S, u, v, .8, 7), R_MINOR, False, 18)
        for i, (S, u, v) in enumerate(WYRZUTNIE if W.POZIOM < 2 else ()):
            M = S.macierz(np.array(float(u)), np.array(float(v)), 4.6)
            W.nowa('Broń', f'Wyrzutnia rakiet {i + 1}', M)
            with W.uklad(M @ Matrix.Scale(1.5, 4)):
                U.wyrzutnia()
    W.obie(strona)
    with W.srodek():
        for i, x in enumerate(OSIOWE):
            kula(f'Wielka kula osiowa {i + 1}', Matrix.Translation((x, 0, float(pod(x)) + .30 * R_MAIOR + 3)), R_MAIOR, True, 34)
        for i, (nr, x) in enumerate(NA_PLATFORMACH):
            kula(f'Wielka kula na platformie {i + 1}', Matrix.Translation((x, 0, float(P[nr].z_dachu(x)) + .30 * R_MAIOR + 3)), R_MAIOR, True, 24)
        for i, x in enumerate(OS_D):
            M = np.diag([1.0, -1.0, -1.0, 1.0])
            M[:3, 3] = (x, 0, float(STEPKA(np.array(x))[2]) - 16)
            kula(f'Duża kula dolna {i + 1}', Matrix(M), R_ORBIS, False, 30)
