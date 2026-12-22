"""Uzbrojenie: trzy wieże trzylufowe w osi (B strzela nad A, C ku rufie), baterie na barkach i biodrach, wyrzutnie w pokładzie.

Miejsca zgłasza przy wczytaniu, żeby poszycie nie kładło tam drobiazgów."""
import math

import numpy as np
from mathutils import Matrix

import uzbrojenie as U
import warsztat as W
from pn_linie import P0, bark, blotnik, kil, poklad, spod_b, spod_k
from powierzchnie import plyta

W.ZAJETE.clear()
OSIOWE = [('A', 200.0, 5.0, 0), ('B', 115.0, 25.0, 0), ('C', -214.0, 6.0, 180)]      # nazwa, x, wysokość barbety nad pokładem, kurs spoczynkowy
SREDNIE = [(bark, 136.0, .27, .55, 0), (blotnik, 46.0, .27, .55, 0), (blotnik, -206.0, .28, .6, 180)]
DZIALKA = [(bark, 176.0, .22, .5), (bark, 112.0, .66, .35), (blotnik, -8.0, .30, .6), (blotnik, -136.0, .30, .6), (blotnik, -242.0, .62, .4)]
DOLNE_B = [(spod_b, 146.0, .52)]
DOLNE_D = [(spod_b, 214.0, .5), (kil, -150.0, .45), (kil, 40.0, .45)]
WYRZUTNIE = [(158.0, .80), (76.0, .82), (-182.0, .82), (-206.0, .82), (-230.0, .82)]
KG, KS, KD = 1.08, .95, .86                                              # skale wież względem Aquili

for _, x_, _, _ in OSIOWE:
    W.ZAJETE.append((x_, 0.0, 46))
for lista, prom in (([q[:3] for q in SREDNIE], 21), ([q[:3] for q in DZIALKA], 9)):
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


def owiewka(S, u, v, a, b, h, kier=1):
    """Kroplowa podkładka pod wieżą, tępym końcem w stronę luf."""
    if W.POZIOM == 3:
        return
    _, _, du, dv = S.ramka(np.array(float(u)), np.array(v))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    for dod, hh, m in ((1.7, h * .62, 'zloto'), (0, h, 'kosc_j')):
        A, B = (a + dod * 1.6) / lu, (b + dod) / lv
        c = u - kier * A * .16
        s = lambda q, c=c, A=A: np.clip(.5 - .5 * kier * (np.asarray(q) - c) / A, 0, 1)
        plyta(S, c - A, c + A, lambda q, B=B, s=s: v - B * U.KROPLA(s(q)), lambda q, B=B, s=s: v + B * U.KROPLA(s(q)), hh, .7, 2.4, m, 0, 5, (1, 1, 1, 1))


def barbeta(nazwa, x, h):
    """Barbeta wieży głównej: wysoka ma pancerny stożek z listwami, niska sam kołnierz."""
    z = float(P0(np.array(x))[2])
    W.nowa('Kadłub', 'Barbeta ' + nazwa)
    r = 30.0
    W.obrot((x, 0, z - 4), (0, 0, 1), [(0, r + 6), (4.6, r + 5.4), (6.0, r + 3), (h + 1.5, r), (h + 3.4, r), (h + 4, r - 1.4), (h + 4, 0)], 'kosc_j', 56)
    W.obrot((x, 0, z + 1.6), (0, 0, 1), [(0, r + 3.6), (1.5, r + 3.3)], 'zloto', 56, zamknij=False)
    W.obrot((x, 0, z + h - 2.2), (0, 0, 1), [(0, r + .9), (1.6, r + .9)], 'zloto', 56, zamknij=False)
    if h > 12:
        for k in range(20):
            a = math.tau * (k + .5) / 20
            c, s = math.cos(a), math.sin(a)
            W.belka((x + c * (r + 2.4), s * (r + 2.4), z + 4), (x + c * (r + .6), s * (r + .6), z + h - 3), 3.2, 1.6, 'popiel', (c, s, .1))
    return z + h


def zbuduj():
    with W.srodek():
        for n, x, h, kat in OSIOWE:
            z = barbeta(n, x, h)
            U.postaw('Wieża główna ' + n, Matrix.Translation((x, 0, z)) @ Matrix.Rotation(math.radians(kat), 4, 'Z'), U.pierscien(23.4, 6, 0),
                     lambda: U.skala(KG, U.wieza_glowna))

    def burta():
        for i, (S, u, v, p, kat) in enumerate(SREDNIE):
            W.nowa('Kadłub', f'Owiewka baterii {i + 1}')
            owiewka(S, u, v, 35, 16.5, 3.4, -1 if kat else 1)
            U.postaw(f'Bateria {i + 1}', U.gniazdo(S, u, v, p, 4.4) @ Matrix.Rotation(math.radians(kat), 4, 'Z'), U.pierscien(11.8, 13, 0),
                     lambda: U.skala(KS, U.wieza_srednia))
        for i, (S, u, v, p) in enumerate(DZIALKA):
            U.postaw(f'Działko {i + 1}', U.gniazdo(S, u, v, p, 1.6), U.pierscien(4.6, 6, 0), lambda: U.skala(KD, U.dzialko))
        for i, (S, u, v) in enumerate(DOLNE_B):
            U.postaw(f'Bateria dolna {i + 1}', U.gniazdo(S, u, v, 1, 4.2), U.pierscien(11.8, 11, 0), lambda: U.skala(KS, U.wieza_srednia))
        for i, (S, u, v) in enumerate(DOLNE_D):
            U.postaw(f'Działko dolne {i + 1}', U.gniazdo(S, u, v, 1, 1.6), U.pierscien(4.6, 7, 0), lambda: U.skala(KD, U.dzialko))
        W.nowa('Broń', 'Wyrzutnie')
        for x, v in WYRZUTNIE:
            with W.uklad(U.gniazdo(poklad, x, v, 0, 1.4) @ Matrix.Scale(.82, 4)):
                U.wyrzutnia()
    W.obie(burta)
