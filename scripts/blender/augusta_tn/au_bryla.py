"""Sama bryła (gładkie masy bez poszycia) do oceny proporcji."""
import numpy as np

import kula as K
import uzbrojenie as U
import warsztat as W
from au_linie import (BARK, GRZBIET, OBLO, OSIOWE, P, P2, PAS_D, PAS_G, PD, PD2, Q, Q2, QD, QD2, SILNIKI, STEPKA, XK, bark, bark_d, biodro, biodro_d)
from au_ostrza import dolne, gorne, pokrywy
from naped import beczka
from mathutils import Matrix
from powierzchnie import _siatka, emituj_np, listwa, loft, pas


def plachta(S, u=None, v=(0, 1), mat='kosc', nu=120, nv=14):
    U_, V = np.meshgrid(np.linspace(*(u or S.u), nu + 1), np.linspace(*v, nv + 1), indexing='ij')
    emituj_np(S.p(U_, V), _siatka(nu + 1, nv + 1, S.znak), mat)


def ostrze(b, mat='piora', spod=False):
    for k in ('gw', 'gz', 'dw', 'dz'):
        plachta(b.polac(k), (0, .985), mat=mat, nu=70, nv=5)
    for z in (True, False):
        plachta(b.bok(z), (0, .985), mat='grafit', nu=70, nv=1)
    b.czub(.90, 'zloto', 4)
    t = np.linspace(0, .9, 60)
    if spod:
        listwa(b.dol(t), 7, 9, 'zloto', -b.G(t))
    else:
        listwa(b.grz(t), 7, 9, 'zloto', b.G(t))


KROPLA = [(0, .30), (.12, .63), (.28, .92), (.42, 1), (.58, .93), (.74, .71), (.88, .37), (1, .02)]


def pietro(x0, x1, b, z0, z1, zw=.86):
    s = np.linspace(0, 1, 60)
    k = np.interp(s, [a for a, _ in KROPLA], [c for _, c in KROPLA])
    x = x0 + (x1 - x0) * s
    d = 40
    g = lambda x_, b_, z_: np.stack([np.r_[x_, x_[::-1]], np.r_[b_ * k, -(b_ * k)[::-1]], np.full(2 * len(x_), z_)], 1)[::-1]
    loft(np.array([g(x, b, z0), g(x0 + d + (x1 - x0 - 2.4 * d) * s, b * zw, z1)]), 'kosc', False)
    loft(np.array([g(x0 + d * .4 + (x1 - x0 - d) * s, b * .955, z0 + (z1 - z0) * .42), g(x0 + d * .6 + (x1 - x0 - 1.4 * d) * s, b * .94, z0 + (z1 - z0) * .60)]), 'szklo', False)


def zbuduj():
    def strona():
        W.nowa('Kadłub', 'Bark')
        plachta(bark); plachta(bark_d)
        plachta(biodro); plachta(biodro_d)
        W.nowa('Systemy', 'Burty')
        plachta(pas(Q, QD, 0, 1), mat='grafit', nv=2); plachta(pas(Q2, QD2, 0, -1), mat='grafit', nv=2)
        plachta(pas(P, PD, 0, -1), mat='grafit', nv=2); plachta(pas(P2, PD2, 0, 1), mat='grafit', nv=2)
        for n, L in (('Ostrze', gorne()), ('Pokrywa', pokrywy()), ('Ostrze dolne', dolne())):
            for i, b in enumerate(L):
                W.nowa('Kadłub', f'{n} {i + 1}')
                ostrze(b, 'piora' if n != 'Pokrywa' else 'kosc_c', n == 'Ostrze dolne')
        W.nowa('Kadłub', 'Lanca')
        for a, b, w, m in ((GRZBIET, BARK, 14, 'kosc'), (BARK, PAS_G, 3, 'kosc'), (PAS_G, PAS_D, 0, 'grafit'), (PAS_D, OBLO, 16, 'kosc'), (OBLO, STEPKA, 10, 'popiel')):
            plachta(pas(a, b, w, 1, XK), mat=m, nu=160, nv=6)
        W.nowa('Kadłub', 'Listwy')
        t = np.linspace(0, 1, 90)
        for S, z in ((bark, 1), (biodro, 1)):
            _, n, _, _ = S.ramka(t, np.full(90, .985))
            listwa(S.p(t, np.full(90, .985)), 11, 7, 'zloto', n)
            _, n, _, _ = S.ramka(t, np.full(90, .015))
            listwa(S.p(t, np.full(90, .015)), 9, 6, 'zloto', n)
        # dolina: walec reaktora i żebra
        W.nowa('Systemy', 'Reaktor')
        for i in range(17):
            x = -700 + i * 80
            W.obrot((x, 335, 30), (1, 0, 0), [(0, 74), (24, 74)], 'rdzen', 40, zamknij=False)
            W.obrot((x + 24, 335, 30), (1, 0, 0), [(0, 74), (0, 92), (56, 92), (56, 74)], 'grafit_j', 40, zamknij=False)
        W.nowa('Kadłub', 'Żebra')
        for x in np.linspace(-620, 640, 10):
            k = np.linspace(-1, 1, 25)
            up = np.linspace(0, 1, 200)
            pz = P(np.interp(x, P(up)[:, 0], up)) if x > -470 else P2(np.interp(-x, -P2(up)[:, 0], up))
            a, b = BARK(np.array(float(x))), pz
            Y = a[1] + (b[1] - a[1]) * (k + 1) / 2
            Z = a[2] + (b[2] - a[2]) * (k + 1) / 2 + 46 * (1 - k * k)
            listwa(np.c_[x + 60 * (1 - np.abs(k) ** 1.4), Y, Z], 44, 16, 'kosc')
        W.nowa('Napęd', 'Silniki')
        for o, r, L in SILNIKI:
            with W.uklad(Matrix.Translation(o) @ Matrix.Scale(r / 60, 4)):
                beczka((0, 0, 0), 60, L * 60 / r)
    W.obie(strona)
    with W.srodek():
        W.nowa('Napęd', 'Silniki osiowe')
        for o, r, L in OSIOWE:
            with W.uklad(Matrix.Translation(o) @ Matrix.Scale(r / 60, 4)):
                beczka((0, 0, 0), 60, L * 60 / r)
        W.nowa('Nadbudówka', 'Cytadela')
        z = 206
        for x0, x1, b, h in ((-1960, -240, 196, 74), (-1840, -560, 148, 66), (-1700, -840, 108, 58), (-1580, -1060, 74, 50), (-1500, -1220, 46, 42)):
            pietro(x0, x1, b, z - 12, z + h)
            z += h - 6
        W.nowa('Nadbudówka', 'Płetwa')
        loft(np.array([[(-2030, -9, 215), (-1420, -9, 380), (-1420, 9, 380), (-2030, 9, 215)], [(-2230, -3, 700), (-1500, -3, 505), (-1500, 3, 505), (-2230, 3, 700)]]), 'kosc_j', False)
        W.nowa('Broń', 'Kule osiowe')
        for x in (1480, 1150, 820, -110):
            with W.uklad(Matrix.Translation((x, 0, float(GRZBIET(np.array(float(x)))[2]) + 10))):
                K.cokol(46); K.wieza(46)

    def bron():
        W.nowa('Broń', 'Kule')
        for S, u, v, r in ((bark, .84, .26, 30), (bark, .72, .52, 30), (bark, .60, .76, 30), (biodro, .36, .42, 30), (biodro, .54, .46, 30), (biodro, .72, .48, 30)):
            with W.uklad(U.gniazdo(S, u, v, 0, 10, .5)):
                K.kolnierz(r, 20); K.wieza(r)
    W.obie(bron)
