"""Uzbrojenie: kula laserowa A przed reaktorem, kula X za mostkiem (w spoczynku patrzy do tyłu), pionowe wyrzutnie i cztery działka.

Kule i działka pochodzą z Aquili. Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło pod bronią drobiazgów.
"""
import math

import numpy as np
from mathutils import Matrix

import kula as K
import uzbrojenie as U
import warsztat as W
from fg_linie import K_WIEZY, P0, WIEZA_A, WIEZA_X, dno, wierzch
from fg_skala import pomniejsz

W.ZAJETE.clear()                                # import `uzbrojenie` zgłasza miejsca wież Aquili
K_DZIALKA, K_WYRZUTNI = .33, .32
DZIALKA_G = (-24.0, .52)                        # x, v na górnej półce biodra
DZIALKA_D = (14.0, .42)                         # x, v na dnie
WYRZUTNIA = -35.0                               # x pionowych wyrzutni na pokładzie
W.ZAJETE += [(WIEZA_A, 0.0, 9.0), (WIEZA_X, 0.0, 8.0), (WYRZUTNIA, 0.0, 6.5)] + [(x, 0.0, 8.0) for x in (-8, -14, -20, -26, -31)]
for S_, (x_, v_) in ((wierzch, DZIALKA_G), (dno, DZIALKA_D)):
    q_ = S_.p(np.array(x_), np.array(v_))
    W.ZAJETE.append((float(q_[0]), abs(float(q_[1])), 3.2))


def postaw(nazwa, M, k, podstawa, budowa):
    """Podstawa i wieża jako osobne obiekty; początek i oś Z wieży leżą w osi obrotu."""
    if W.POZIOM > 1:                            # gra sama dokłada podstawy i wieże do dalekich poziomów
        return
    for n, p, f in (('Podstawa • ' + nazwa, None, podstawa), (nazwa, M, budowa)):
        W.nowa('Broń', n, p)
        with pomniejsz(k, M):
            f()


def na_pokladzie(x, dz, kat=0.0):
    return Matrix.Translation((x, 0, float(P0(np.array(x))[2]) + dz)) @ Matrix.Rotation(math.radians(kat), 4, 'Z')


def zbuduj():
    def strona():
        for nazwa, S, (x, v) in (('Działko górne', wierzch, DZIALKA_G), ('Działko dolne', dno, DZIALKA_D)):
            postaw(nazwa, U.gniazdo(S, x, v, 0, 1.35), K_DZIALKA, U.pierscien(6.4, 5, 0), U.dzialko)
    W.obie(strona)
    with W.srodek():
        for n, x, kat in (('Wieża A', WIEZA_A, 0), ('Wieża X', WIEZA_X, 180)):
            r = U.R_BATERII
            postaw(n, na_pokladzie(x, .30 * r * K_WIEZY, kat), K_WIEZY, lambda: K.cokol(r, .8 * r), lambda: K.wieza(r))
        if W.POZIOM < 2:
            M = na_pokladzie(WYRZUTNIA, .55)
            W.nowa('Broń', 'Wyrzutnie pionowe', M)
            with pomniejsz(K_WYRZUTNI, M):
                U.wyrzutnia()
