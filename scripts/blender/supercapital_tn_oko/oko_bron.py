"""Uzbrojenie okrętu-oka: wieże z Aquili na powiekach. Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło tam drobiazgów."""
import numpy as np

import uzbrojenie as U
import warsztat as W
from oko_linie import dno, powieka

W.ZAJETE.clear()
#          x, v, ile pionu
GLOWNE = [(398, .40, .75), (150, .40, .75), (-352, .39, .75)]
SREDNIE = [(520, .42, .7), (286, .50, .6), (-218, .33, .7), (-464, .60, .6), (-508, .34, .7)]
DZIALKA = [(622, .40, .7), (222, .62, .6), (40, .30, .7), (-120, .30, .7), (-420, .72, .6), (-560, .60, .7)]
DOLNE_B = [(150, .52), (-300, .52)]
DOLNE_D = [(420, .50), (0, .34), (-460, .50)]
WYRZUTNIE = [(-436, .135), (-474, .135), (-512, .17), (-550, .17), (-588, .17), (-626, .17)]

for lista, prom in ((GLOWNE, 62), (SREDNIE, 34), (DZIALKA, 13)):
    for x_, v_, _ in lista:
        q_ = powieka.p(np.array(float(x_)), np.array(v_))
        W.ZAJETE.append((float(q_[0]), float(q_[1]), prom))
for x_, v_ in WYRZUTNIE:
    q_ = powieka.p(np.array(float(x_)), np.array(v_))
    W.ZAJETE.append((float(q_[0]), float(q_[1]), 27))


def zbuduj():
    def burta():
        for i, (x, v, p) in enumerate(GLOWNE):
            W.nowa('Kadłub', f'Owiewka wieży głównej {i + 1}')
            U.owiewka(powieka, x, v, 88, 43, 6.5)
            U.postaw(f'Wieża główna {i + 1}', U.gniazdo(powieka, x, v, p, 12), U.pierscien(28, 30, 0), lambda: U.skala(1.26, U.wieza_glowna))
        for i, (x, v, p) in enumerate(SREDNIE):
            W.nowa('Kadłub', f'Owiewka baterii {i + 1}')
            U.owiewka(powieka, x, v, 46, 21, 5)
            U.postaw(f'Bateria {i + 1}', U.gniazdo(powieka, x, v, p, 8), U.pierscien(15, 16, 0), lambda: U.skala(1.2, U.wieza_srednia))
        for i, (x, v, p) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(powieka, x, v, p, 2.4), U.pierscien(6.5, 8, 0), lambda: U.skala(1.15, U.dzialko))
        for i, (x, v) in enumerate(DOLNE_B):
            U.postaw(f'Bateria dolna {i + 1}', U.gniazdo(dno, x, v, 1, 7), U.pierscien(15, 18, 0), lambda: U.skala(1.2, U.wieza_srednia))
        for i, (x, v) in enumerate(DOLNE_D):
            U.postaw(f'Działko dolne {i + 1}', U.gniazdo(dno, x, v, 1, 2.4), U.pierscien(6.5, 10, 0), lambda: U.skala(1.15, U.dzialko))
        W.nowa('Broń', 'Wyrzutnie')
        for x, v in WYRZUTNIE:
            with W.uklad(U.gniazdo(powieka, x, v, 0, 2.0)):
                U.wyrzutnia()
    W.obie(burta)
