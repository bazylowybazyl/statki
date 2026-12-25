"""Spód lancy: gondola dowodzenia, oświetlony dok brzuszny i mosiężna linia stępki."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from au_cytadela import Pietro
from au_linie import STEPKA

LZ = Matrix.Diagonal((1, 1, -1, 1))


def gondola():
    d = lambda x: -STEPKA(np.asarray(x, float))[..., 2]
    g1 = Pietro((-1500, -420, 128), (-1470, -500, 108), [(0, 30), (.25, 50), (.5, 56), (.75, 44), (.9, 22), (1, 5)], d, 8, 4)
    g2 = Pietro((-1340, -640, 84), (-1316, -710, 68), [(0, 24), (.3, 38), (.55, 42), (.8, 30), (1, 6)], g1.z_dachu, 6, 3)
    g3 = Pietro((-1200, -800, 52), (-1184, -852, 40), [(0, 18), (.3, 28), (.55, 31), (.8, 24), (1, 8)], g2.z_dachu, 5, 2)
    return g1, g2, g3


def dok():
    """Dok brzuszny: rama z pancerza, w środku jasne stanowiska i pole."""
    W.nowa('Systemy', 'Dok brzuszny')
    x0, x1 = 40.0, 640.0
    x = np.linspace(x0, x1, 7)
    z = STEPKA(x)[:, 2]
    for a, b, za, zb in zip(x, x[1:], z, z[1:]):
        c, zc = .5 * (a + b), .5 * (za + zb)
        with W.uklad(Matrix.Translation((c, 0, zc)) @ Matrix.Rotation(-np.arctan2(zb - za, b - a), 4, 'Y') @ LZ):
            W.pud(0, 0, -34, 9, b - a + 1, 150, 'popiel', 2)
            W.pud(0, 0, 8.6, 9.6, b - a + 1.2, 118, 'szew', 0)
            W.pud(0, 0, 9.4, 10.4, (b - a) * .84, 104, 'grafit_j', .4, 5)
            for s in (-1, 1):
                W.pud(0, s * 64, 8, 17, b - a + 1, 13, 'kosc_j', 2.4)
                W.pud(0, s * 56.4, 9, 13, b - a + 1, 2, 'rdzen', 0)
                W.pud(0, s * 30, 10.2, 11, (b - a) * .7, 2.2, 'swiatlo', 0)
            W.pud(0, 0, 10.2, 10.8, (b - a) * .7, 1.6, 'okno_c', 0)
    for q, zq in ((x0, z[0]), (x1, z[-1])):
        W.pud(q, 0, zq - 17, zq - 4, 15, 141, 'kosc_j', 2.4)


def zbuduj():
    G = gondola()

    def strona():
        with W.uklad(LZ):
            G[0].zbuduj('Gondola', ((.30, .70),), (.05, .92), .5, dach=2)
            G[1].zbuduj('Gondola niższa', ((.28, .72),), (.06, .94), .4, dach=2)
            G[2].zbuduj('Gondola dolna', ((.26, .76),), (.08, .95), .35, (40, 80), 1)
    W.obie(strona)
    with W.srodek():
        dok()
        W.nowa('Systemy', 'Czujniki gondoli')
        with W.uklad(LZ):
            z = float(G[2].z_dachu(-960))
            W.obrot((-960, 0, z - 2), (0, 0, 1), [(0, 24), (7, 24), (7, 19), (10, 18)], 'grafit_j', 36)
            W.czasza((-960, 0, z + 7), 17, 13, 'szklo', 36)
