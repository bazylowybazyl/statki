"""Sama bryła (gładkie masy bez poszycia) do oceny kształtu."""
import math

import numpy as np
from mathutils import Matrix

import kula as K
import uzbrojenie as U
import warsztat as W
from fg_linie import (B1, B2, B4, D3, K_WIEZY, KROK, P0, REAKTOR, RUFA, SILNIKI, WIEZA_A, WIEZA_X, XK, biodro_d, biodro_g, biodro_p, burta, dno, dol,
                      poklad, skos, wierzch, wnetrze)
from naped import beczka
from powierzchnie import _siatka, emituj_np, listwa, loft, plyta


def plachta(S, u, v=(0, 1), mat='kosc', nu=140, nv=8, h=0.0):
    U_, V = np.meshgrid(np.linspace(*u, nu + 1), np.linspace(*v, nv + 1), indexing='ij')
    P, N, _, _ = S.ramka(U_, V)
    emituj_np(P + N * h, _siatka(nu + 1, nv + 1, S.znak), mat)


def wieza(x, dz, kat=0.0):
    z = float(P0(np.array(float(x)))[2]) + dz
    with W.uklad(Matrix.Translation((x, 0, z)) @ Matrix.Rotation(math.radians(kat), 4, 'Z') @ Matrix.Scale(K_WIEZY, 4)):
        K.wieza(U.R_BATERII)


def blok(dolny, gorny, z0, z1, mat='kosc'):
    """Bryła z dwóch obrysów lewej burty [(x, y), ...] od dziobu ku rufie."""
    f = lambda p, z: [(x, y, z) for x, y in p] + [(x, -y, z) for x, y in p[::-1]]
    loft(np.array([f(dolny, z0), f(gorny, z1)]), mat, False)


def zbuduj():
    def strona():
        W.nowa('Kadłub', 'Pancerz górny')
        plachta(wierzch, XK)
        plachta(skos, XK)
        W.nowa('Kadłub', 'Pancerz dolny')
        plachta(dol, XK)
        plachta(dno, XK)
        W.nowa('Systemy', 'Pas burtowy')
        plachta(burta, XK, nv=1, mat='kosc_c')
        W.nowa('Kadłub', 'Biodro')
        for S, x1 in ((biodro_g, -12.0), (biodro_p, -16.0), (biodro_d, -21.0)):
            plachta(S, (RUFA, x1))
        for a, b in ((17, 36),):
            plachta(burta, (a, b), (.12, .88), mat='grafit', nv=1, h=.15)
        W.nowa('Systemy', 'Kanał')
        plachta(wnetrze, (KROK, XK[1]), mat='grafit', nv=2)
        x = np.linspace(XK[0] + .5, XK[1] - .5, 120)
        _, n, _, _ = skos.ramka(x, np.ones(120))
        q = x > -12
        listwa(B4(x[q]) + n[q] * .1, .6, .4, 'zloto', n[q])
        W.nowa('Kadłub', 'Czubek')
        q = [k(np.array(XK[1])) for k in (B1, B2, B4, D3)]
        loft(np.array([q, [(q[0] + q[3]) / 2 + (4.5, .3, 0)] * 4]), 'kosc_j', False)
        W.nowa('Pokład', 'Pokład')
        plachta(poklad, (XK[0], KROK), mat='popiel')
    W.obie(strona)
    with W.srodek():
        W.nowa('Napęd', 'Silnik')
        for o, r, L in SILNIKI:
            with W.uklad(Matrix.Translation(o) @ Matrix.Scale(r / 60, 4)):
                beczka((0, 0, 0), 60, L * 60 / r)
        W.nowa('Kadłub', 'Stępka')
        x = np.linspace(XK[0], KROK, 50)
        z = D3(x)[:, 2]
        loft(np.stack([np.c_[x, 0 * x - 4.2, z], np.c_[x, 0 * x + 4.2, z], np.c_[x, 0 * x + 3.0, z - 1.4], np.c_[x, 0 * x - 3.0, z - 1.4]], 1), 'popiel', False)
        W.nowa('Systemy', 'Ściana kroku')
        z = float(P0(np.array(KROK))[2])
        W.pud(KROK, 0, -10.5, z - .4, 2, 11.4, 'grafit', 0)
        for y in (-2.1, 2.1):
            for q in (-4.6, .2):
                W.obrot((KROK - 2, y, q), (1, 0, 0), [(0, 1.6), (6, 1.6), (6, 1.2), (4, 1.15)], 'dzialo_j', 20)
        W.nowa('Systemy', 'Gródź rufowa')
        W.pud(RUFA + 1, 0, -12, 13, 3, 32, 'grafit', 0)
        W.nowa('Systemy', 'Reaktor')
        a, b = REAKTOR
        plyta(poklad, a, b, -.84, .84, .3, .05, 1, 'rdzen', 0, 3)
        for q in (a + 3.0, a + 8.0):
            t = np.linspace(-1, 1, 25)
            listwa(np.c_[q + 2.4 * (1 - np.abs(t) ** 1.3), t * 7.4, 12.5 + 1.5 * (1 - t * t)], 1.8, 1.0, 'kosc', (0, 0, 1))
        W.nowa('Broń', 'Wieża A')
        wieza(WIEZA_A, 1.2)
        W.nowa('Broń', 'Wieża X')
        W.obrot((WIEZA_X, 0, 11), (0, 0, 1), [(0, 6.2), (4.6, 6.2)], 'kosc', 40)
        wieza(WIEZA_X, 3.6, 180)
        W.nowa('Nadbudówka', 'Mostek')
        z = 12.0
        p = [(-6.0, 2.2), (-10.5, 6.2), (-28.0, 6.6), (-31.0, 3.6)]
        q = [(-9.2, 1.9), (-12.6, 5.2), (-27.4, 5.6), (-30.0, 3.0)]
        blok(p, q, z, z + 4.2)
        blok([(x - .4, y - .35) for x, y in q], [(-13.6, 1.5), (-15.6, 4.1), (-26.6, 4.5), (-28.8, 2.4)], z + 4.2, z + 7.0, 'szklo')
        blok([(-12.6, 1.8), (-14.8, 4.7), (-27.4, 5.0), (-29.6, 2.8)], [(-15.0, 1.3), (-16.8, 3.6), (-26.4, 3.9), (-28.2, 2.0)], z + 7.0, z + 8.6)
        for x, y in ((-20, 0),):
            W.belka((-22, 0, z + 8), (-27, 0, z + 14), .8, 3.6, 'kosc', (1, 0, 0))
        W.pud(-26.4, 0, z + 12.2, z + 13, 1.2, 7.5, 'grafit_j', .1)
