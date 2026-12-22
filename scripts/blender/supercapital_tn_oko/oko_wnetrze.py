"""Wnętrze oka: przed tęczówką pokład startowy z torem w stronę dziobu, za nią przewody mocy i maszynownia."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from galerie import mysliwiec
from oko_linie import DZIOB, I, KACIK_D, KACIK_R, Z_POKLAD
from powierzchnie import Krzywa, jedn, listwa, pas, plyta, podklad, poszycie

TOR = 23.0                                                  # połowa szerokości toru startowego


def deska(x0, x1, z):
    """Pół pokładu: od osi (v = 0) do ściany oka (v = 1)."""
    x = np.linspace(x0, x1, 120)
    y = I(x)[:, 1] + 7
    zz = z(x) if callable(z) else 0 * x + z
    return pas(Krzywa(np.c_[x, 0 * x, zz], x), Krzywa(np.c_[x, y, zz], x), 0, 1, (x0, x1)), Krzywa(y[:, None], x)


def poklad_startowy():
    S, y = deska(40, KACIK_D, Z_POKLAD)
    vt = lambda x: np.minimum(TOR / y(np.asarray(x, float))[..., 0], .98)
    W.nowa('Systemy', 'Pokład startowy')
    w = dict(podklad_mat=None, krok=30, detal=.35, h=(1.0, 1.4), skos=.2)
    podklad(S, 'szew', -1, 40, 4)
    poszycie(S, [vt, lambda x: vt(x) + (1 - vt(x)) * .5, 1], u=(40, 520), dl=(40, 76), mat='popiel', brzeg_v=(0, 1), **w)
    poszycie(S, [0, vt], u=(196, KACIK_D), dl=(46, 60), mat='grafit', odcienie=False, brzeg_v=(1, 0), brzeg_u=(1, 1),
             podklad_mat=None, krok=30, detal=0, h=(.8, 1.0), skos=0)
    if W.POZIOM > 1:
        return
    W.nowa('Systemy', 'Światła toru')
    for x in np.arange(216, 566, 11.0):                     # brzeg toru i strzałki kierunku startu
        b = min(TOR, float(I(np.array(x))[1]) - 2.5)
        W.pud(x, b - .4, Z_POKLAD + .8, Z_POKLAD + 2.6, 5.0, 1.3, 'rdzen', 0)
    for x in np.arange(236, 540, 38.0):
        b = min(13.0, float(I(np.array(x))[1]) - 9)
        if b > 3:
            W.belka((x - b * .9, b, Z_POKLAD + 1.4), (x, .4, Z_POKLAD + 1.4), 1.7, .9, 'okno_c')
    # winda i oznaczenia stanowisk
    W.nowa('Systemy', 'Stanowiska')
    for x, y0 in ((262, 92), (318, 74), (372, 57)):
        with W.uklad(W.przesun(x, y0, Z_POKLAD + 1.2, math.radians(-24))):
            W.pud(0, 0, 0, .5, 44, 34, 'grafit_j', .1, 5)
            for s in (-1, 1):
                W.pud(0, s * 16.4, .3, .8, 34, .8, 'zloto', 0)
                W.pud(s * 21.3, 0, .3, .8, .8, 24, 'zloto', 0)
            W.pud(21, 12, .3, 1.8, 3, 1.4, 'okno_c', 0)
            W.pud(21, -12, .3, 1.8, 3, 1.4, 'okno_c', 0)
        W.nowa('Nadbudówka', f'Maszyna na pokładzie {x}')
        with W.uklad(W.przesun(x, y0, Z_POKLAD + 1.6, math.radians(90 - 24)) @ Matrix.Scale(2.5, 4)):
            mysliwiec()
        W.nowa('Systemy', f'Obsługa {x}')
        W.pud(x - 30, y0 + 16, Z_POKLAD, Z_POKLAD + 9, 12, 7, 'popiel', .6, 1)
        W.pud(x - 33, y0 + 16, Z_POKLAD + 8.8, Z_POKLAD + 13, 5, 5.4, 'grafit_j', .5, 1)
        W.pud(x - 24, y0 + 28, Z_POKLAD, Z_POKLAD + 6, 6, 6, 'zloto_c', .4, .6)


def tor_dziobu():
    """Katapulta w szczelinie między ostrzami: maszyny wylatują czubem okrętu."""
    W.nowa('Systemy', 'Katapulta')
    x = np.linspace(KACIK_D - 4, DZIOB - 6, 80)
    zz = np.interp(x, [560, 700, 896], [Z_POKLAD, -29, -24])
    b = I(x)[:, 1] + 1.5
    A, B = Krzywa(np.c_[x, -b, zz], x), Krzywa(np.c_[x, b, zz], x)
    podklad(pas(A, B, 0, 1, (x[0], x[-1])), 'grafit', 0, 80, 2)
    if W.POZIOM > 1:
        return
    for q in np.arange(KACIK_D + 6, 850, 15.0):
        y, z = float(I(np.array(q))[1]), float(np.interp(q, [560, 700, 896], [Z_POKLAD, -29, -24]))
        for s in (-1, 1):
            W.pud(q, s * (y - .8), z + 5, z + 6.8, 8.5, 1.0, 'rdzen', 0)
        if q % 45 < 15:
            W.pud(q, 0, z, z + 2.2, 4, 2 * y, 'popiel_c', .4)
    listwa(np.c_[x, 0 * x, zz], 2.2, 2.4, 'stal')


def przewod(P, q, co=15.0, wlot=True):
    """Przewód mocy: świecąca rura w klatce z miedzianych pierścieni i czterech szyn."""
    P = np.asarray(P, float)
    k = Krzywa(P)
    L = np.linalg.norm(np.diff(k(np.linspace(0, 1, 60)), axis=0), axis=1).sum()
    u = np.linspace(0, 1, max(8, int(L / 9)))
    W.rura([tuple(p) for p in k(u)], q * .62, 'plazma', 12)
    if W.POZIOM > 1:
        return
    T = jedn(k.d(u))
    G = np.tile((0.0, 0, 1), (len(u), 1))
    B = jedn(np.cross(T, G))
    G = np.cross(B, T)
    for a in (45, 135, 225, 315):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        W.rura([tuple(p) for p in k(u) + (B * c + G * s) * q * .92], q * .10, 'stal', 6)
    n = max(2, int(L / co))
    for i in range(n):
        w = (i + .5) / n
        p, t = k(np.array(w)), jedn(k.d(np.array(w)))
        W.obrot(p - t * 2.0, t, [(0, q * .74), (0, q), (4.0, q), (4.0, q * .74)], 'miedz' if i % 3 else 'grafit_j', 24, zamknij=False)


def przewody():
    W.nowa('Systemy', 'Przewód osiowy')
    with W.srodek():
        przewod([(-206, 0, 8), (-320, 0, 8), (-430, 0, 10), (-500, 0, 30), (-560, 0, 42), (-620, 0, 44), (-668, 0, 43)], 9.5, 16)
        W.nowa('Systemy', 'Kołnierz przewodu')
        W.obrot((-662, 0, 43), (-1, 0, 0), [(0, 8), (0, 10.4), (14, 10.4), (34, 7)], 'popiel', 28)
        W.obrot((-668, 0, 43), (-1, 0, 0), [(0, 10.9), (3, 10.9)], 'zloto', 28)
        for x in range(-712, -790, -13):
            W.pud(x, 0, 30, 34 + (x % 2), 8, 17, 'popiel_c' if x % 2 else 'grafit_j', .5, 1)

    def burta():
        W.nowa('Systemy', 'Przewód boczny')
        przewod([(-181, 84, 8), (-240, 94, 8), (-300, 101, 8), (-362, 108, 8), (-408, 121, 8)], 11.5, 14)
        W.obrot((-181, 84, 8), (.9, -.42, 0), [(-4, 16), (6, 17.5), (16, 17.5)], 'popiel', 32)
        przewod([(-196, 44, 0), (-262, 47, 0), (-330, 49, 0), (-410, 56, 0), (-462, 72, 0)], 7.5, 14)
        W.obrot((-196, 44, 0), (.97, -.22, 0), [(-4, 11), (5, 12), (14, 12)], 'popiel', 28)
    W.obie(burta)


def maszynownia():
    S, y = deska(KACIK_R - 4, -40, Z_POKLAD)
    W.nowa('Systemy', 'Pokład maszynowni')
    podklad(S, 'szew', -1, 40, 4)
    poszycie(S, [0, .36, .7, 1], u=(KACIK_R, -40), dl=(38, 72), mat='grafit', brzeg_v=(1, 1), podklad_mat=None, krok=30, detal=.5, h=(1.0, 1.6), skos=.2)
    # ściana za okiem: szczelina rufowa zaczyna się od świetlnej bramy
    W.nowa('Systemy', 'Dno szczeliny')
    x = np.linspace(-792, KACIK_R + 60, 60)
    A = Krzywa(np.c_[x, 0 * x, np.interp(x, [-500, -440], [28, Z_POKLAD])], x)
    B = Krzywa(np.c_[x, I(x)[:, 1] + 2, np.interp(x, [-500, -440], [28, Z_POKLAD])], x)
    podklad(pas(A, B, 0, 1, (x[0], x[-1])), 'grafit', 0, 60, 1)
    if W.POZIOM > 1:
        return
    # kondensatory: rząd zbiorników z miedzianym uzwojeniem między przewodami
    W.nowa('Systemy', 'Kondensatory')
    for i, (x0, y0, q, h) in enumerate(((-236, 72, 8.5, 24), (-262, 73, 8.5, 26), (-288, 75, 8.5, 24), (-314, 77, 8.5, 26), (-340, 79, 8.5, 24),
                                        (-228, 21, 8, 18), (-254, 22, 8, 20), (-280, 23, 8, 18), (-306, 24, 8, 20), (-332, 25, 8, 18), (-358, 26, 8, 20),
                                        (-384, 27, 7.5, 18), (-262, 124, 10, 30), (-292, 122, 10, 32))):
        z = Z_POKLAD + 1
        W.obrot((x0, y0, z), (0, 0, 1), [(0, q + 1.6), (3, q + 1.6), (3, q), (h, q), (h + q * .30, q * .72), (h + q * .42, 0)], 'tytan' if i % 2 else 'popiel', 20)
        for t in (.30, .48, .66):
            W.obrot((x0, y0, z + h * t), (0, 0, 1), [(0, q), (0, q + 1.1), (2.4, q + 1.1), (2.4, q)], 'miedz', 20, zamknij=False)
        W.obrot((x0, y0, z + h * .84), (0, 0, 1), [(0, q + .2), (1.6, q + .2)], 'plazma_j' if i % 3 == 0 else 'grafit_j', 20, zamknij=False)
    W.nowa('Systemy', 'Rury maszynowni')
    for dy, z, q, m in ((13, -18, 2.4, 'miedz'), (15.5, -23, 1.7, 'miedz'), (34, -20, 2.6, 'stal'), (62, -21, 2.0, 'miedz')):
        W.rura([(-206, dy, z), (-300, dy + 1, z), (-390, dy * .9, z), (-430, dy * .55, z)], q, m, 8, 30)


def zbuduj():
    def burta():
        poklad_startowy()
        maszynownia()
    W.obie(burta)
    with W.srodek():
        tor_dziobu()
    przewody()
