"""Uzbrojenie: kuliste lasery wpuszczone w poszycie (dwa duże w barkach, dziesięć małych), działka i wyrzutnie. Każda wieża to osobny obiekt z początkiem i osią Z w osi obrotu."""
import math

import numpy as np
from mathutils import Matrix

import kula as K
import warsztat as W
from linie import BARK, GRZBIET, OBLO, PAS_D, STEPKA, XK, bark, bark_d, biodro, biodro_d
from powierzchnie import jedn, pas

R_BATERII = 12.0                                        # promień małej kuli laserowej


def gniazdo(S, u, v, pion=.5, h=0.0, wzdluz=1.0):
    """Układ wieży na powierzchni: z między normalną a pionem, x do przodu. wzdluz: ile pochylenia normalnej ku rufie albo dziobowi zostaje."""
    P, N, _, _ = S.ramka(np.array(float(u)), np.array(float(v)))
    z = jedn(N * (wzdluz, 1, 1) * (1 - pion) + np.array([0, 0, math.copysign(1, N[2])]) * pion)
    x = np.array([1.0, 0, 0])
    x = jedn(x - z * np.dot(x, z))
    y = np.cross(z, x)
    P = P + N * h
    return Matrix(((x[0], y[0], z[0], P[0]), (x[1], y[1], z[1], P[1]), (x[2], y[2], z[2], P[2]), (0, 0, 0, 1)))


def stopa_dzialka():
    W.obrot((0, 0, -2), (0, 0, 1), [(0, 6.0), (2.8, 6.0), (3.4, 5.4)], 'grafit_j', 24)


def obudowa_dzialka():
    W.obrot((0, 0, 1.4), (0, 0, 1), [(0, 5.4), (1.2, 5.2)], 'grafit_j', 24)
    for s in (-1, 1):
        W.pud(-.6, s * 3.9, 2.4, 9.4, 5.4, 1.5, 'dzialo_j', .3, 0, 0, .5)


def lufa_dzialka():
    W.obrot((-5.2, 0, 7), (1, 0, 0), [(0, 1.4), (.8, 2.7), (7.4, 2.9), (8.2, 2.3)], 'kosc', 18)
    W.czasza((-2.4, 0, 9.4), 2.3, 1.9, 'kosc_j', 16, 5)


def wirnik_dzialka():
    for k in range(6):
        a = math.tau * k / 6
        W.walec((2.6, 1.15 * math.cos(a), 7 + 1.15 * math.sin(a)), (13.5, 1.15 * math.cos(a), 7 + 1.15 * math.sin(a)), .45, 'dzialo', 6)
    W.obrot((8.2, 0, 7), (1, 0, 0), [(0, 1.75), (1.1, 1.75)], 'dzialo_j', 14)


def dzialko():
    """Obrona punktowa: obrotowy zestaw sześciu luf z kopułką radaru."""
    stopa_dzialka()
    obudowa_dzialka()
    lufa_dzialka()
    wirnik_dzialka()


def wyrzutnia():
    """Blok czterech pionowych wyrzutni, zlicowany z pokładem."""
    W.pud(0, 0, -1.4, 1.5, 27, 21, 'popiel', .4, 2)
    W.pud(0, 0, 1.4, 1.7, 24.6, 18.6, 'szew', 0, 1.4)
    for i in (-1, 1):
        for j in (-1, 1):
            W.pud(i * 6.1, j * 4.6, 1.5, 3.0, 11, 8, 'kosc_j', .4, 1.6)
            W.pud(i * 6.1, j * 4.6, 2.9, 3.3, 6.4, 1.3, 'zloto', .1)
            W.pud(i * 11.0, j * 4.6, 1.6, 3.4, 1.4, 4.6, 'stal', .2)


POKLAD = pas(GRZBIET, BARK, 5, 1, XK)
DNO = pas(PAS_D, OBLO, 6, 1, XK)

GLOWNE = [(bark, .75, .50, 27.0)]                                                     # powierzchnia, u, v, promień kuli
SREDNIE = [(bark, .235, .44), (biodro, .36, .40), (biodro, .565, .43), (biodro, .775, .45)]
DZIALKA = [(bark, .80, .90, .6), (biodro, .20, .42, .6), (POKLAD, -652, .56, .6), (bark_d, .45, .50, 1), (biodro_d, .55, .50, 1)]
WYRZUTNIE = [(POKLAD, x, .80) for x in (-590, -552, -514, -476)]


for S_, u_, v_, r_ in [(*g[:3], 2.1 * g[3]) for g in GLOWNE] + [(*g, 46) for g in SREDNIE] + [(*g[:3], 16) for g in DZIALKA if g[0] in (bark, biodro, POKLAD)] \
        + [(POKLAD, x, .80, 26) for _, x, _ in WYRZUTNIE]:
    q_ = S_.p(np.array(float(u_)), np.array(v_))
    W.ZAJETE.append((float(q_[0]), float(q_[1]), r_))


def skala(k, budowa):
    with W.uklad(Matrix.Scale(k, 4)):
        budowa()


def postaw(nazwa, M, podstawa, budowa):
    if W.POZIOM > 1:                                # gra sama dokłada podstawy i wieże do dalekich poziomów
        return
    W.nowa('Broń', 'Podstawa • ' + nazwa)
    with W.uklad(M):
        podstawa()
    W.nowa('Broń', nazwa, M)
    with W.uklad(M):
        budowa()


def pierscien(r, gl, h):
    def f():
        W.obrot((0, 0, -gl), (0, 0, 1), [(0, r + 2.4), (gl + h - 2.2, r + 2.2), (gl + h - .6, r + .6), (gl + h - .6, r - 1.6)], 'popiel', 44)
        W.obrot((0, 0, h - 2.4), (0, 0, 1), [(0, r + 2.7), (1.0, r + 2.7)], 'zloto', 44)
        for k in range(18 if not W.POZIOM else 0):
            a = math.tau * k / 18
            W.walec((math.cos(a) * (r + .1), math.sin(a) * (r + .1), h - .9), (math.cos(a) * (r + .1), math.sin(a) * (r + .1), h - .1), .55, 'tytan', 6)
    return f


def zbuduj():
    def strona():
        for i, (S, u, v, r) in enumerate(GLOWNE):
            W.nowa('Kadłub', f'Owiewka wieży głównej {i + 1}')
            K.owiewka(S, u, v, r)
            postaw(f'Wieża główna {i + 1}', gniazdo(S, u, v, 0, 5 + .13 * r, .5), lambda: K.kolnierz(r, 16), lambda: K.wieza(r))
        for i, (S, u, v) in enumerate(SREDNIE):
            W.nowa('Kadłub', f'Owiewka baterii {i + 1}')
            K.owiewka(S, u, v, R_BATERII, 3.9, 4.0, 1.62, 3)
            postaw(f'Bateria {i + 1}', gniazdo(S, u, v, 0, 4 + .13 * R_BATERII, .5), lambda: K.kolnierz(R_BATERII, 9), lambda: K.wieza(R_BATERII))
        for i, (S, u, v, p) in enumerate(DZIALKA):
            postaw(f'Działko {i + 1}', gniazdo(S, u, v, p, 4.5), pierscien(6.4, 9, 0), dzialko)
        for i, (S, u, v) in enumerate(WYRZUTNIE):
            if W.POZIOM > 1:
                break
            M = S.macierz(np.array(float(u)), np.array(v), 2.2)
            W.nowa('Broń', f'Wyrzutnia rakiet {i + 1}', M)
            with W.uklad(M):
                wyrzutnia()
    W.obie(strona)
    with W.srodek():
        for i, x in enumerate((70.0, -520.0)):
            z = float(STEPKA(np.array(x))[2])
            M = np.diag([1.0, -1.0, -1.0, 1.0])
            M[:3, 3] = (x, 0, z - 7)
            postaw(f'Bateria dolna {i + 1}', Matrix(M), lambda: K.kolnierz(R_BATERII, 14), lambda: K.wieza(R_BATERII))
