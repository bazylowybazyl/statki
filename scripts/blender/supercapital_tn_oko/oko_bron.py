"""Uzbrojenie okrętu-oka: kule laserowe i działka z Aquili na powiekach. Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło tam drobiazgów."""
import numpy as np

import kula as K
import uzbrojenie as U
import warsztat as W
from oko_linie import dno, powieka

W.ZAJETE.clear()
R_GLOWNE, R_SREDNIE = 27.0, 13.0                # promienie kul laserowych
GLOWNE = [(398, .40), (150, .40), (-352, .39)]                                          # x, v na powiece
SREDNIE = [(520, .42), (286, .50), (-218, .33), (-464, .60), (-508, .34)]
#          x, v, ile pionu
DZIALKA = [(622, .40, .7), (222, .62, .6), (40, .30, .7), (-120, .30, .7), (-420, .72, .6), (-560, .60, .7)]
DOLNE_B = [(150, .52), (-300, .52)]
DOLNE_D = [(420, .50), (0, .34), (-460, .50)]
WYRZUTNIE = [(-436, .135), (-474, .135), (-512, .17), (-550, .17), (-588, .17), (-626, .17)]

for lista, prom in ((GLOWNE, 62), (SREDNIE, 34), (DZIALKA, 13)):
    for x_, v_, *_ in lista:
        q_ = powieka.p(np.array(float(x_)), np.array(v_))
        W.ZAJETE.append((float(q_[0]), float(q_[1]), prom))
for x_, v_ in WYRZUTNIE:
    q_ = powieka.p(np.array(float(x_)), np.array(v_))
    W.ZAJETE.append((float(q_[0]), float(q_[1]), 27))


def zbuduj():
    def burta():
        for i, (x, v) in enumerate(GLOWNE):
            W.nowa('Kadłub', f'Owiewka wieży głównej {i + 1}')
            K.owiewka(powieka, x, v, R_GLOWNE, h=7, rant_h=5)
            U.postaw(f'Wieża główna {i + 1}', U.gniazdo(powieka, x, v, 0, 7 + .13 * R_GLOWNE, .5), lambda: K.kolnierz(R_GLOWNE, 16), lambda: K.wieza(R_GLOWNE))
        for i, (x, v) in enumerate(SREDNIE):
            W.nowa('Kadłub', f'Owiewka baterii {i + 1}')
            K.owiewka(powieka, x, v, R_SREDNIE, 3.9, 5.0, 1.62, 3, 4)
            U.postaw(f'Bateria {i + 1}', U.gniazdo(powieka, x, v, 0, 5 + .13 * R_SREDNIE, .5), lambda: K.kolnierz(R_SREDNIE, 9), lambda: K.wieza(R_SREDNIE))
        for i, (x, v, p) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(powieka, x, v, p, 2.4), U.pierscien(6.5, 8, 0), lambda: U.skala(1.15, U.dzialko))
        for i, (x, v) in enumerate(DOLNE_B):
            U.postaw(f'Bateria dolna {i + 1}', U.gniazdo(dno, x, v, 1, 5), lambda: K.kolnierz(R_SREDNIE, 16), lambda: K.wieza(R_SREDNIE))
        for i, (x, v) in enumerate(DOLNE_D):
            U.postaw(f'Działko dolne {i + 1}', U.gniazdo(dno, x, v, 1, 2.4), U.pierscien(6.5, 10, 0), lambda: U.skala(1.15, U.dzialko))
        W.nowa('Broń', 'Wyrzutnie')
        for x, v in WYRZUTNIE:
            with W.uklad(U.gniazdo(powieka, x, v, 0, 2.0)):
                U.wyrzutnia()
    W.obie(burta)
