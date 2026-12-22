"""Spód: gondola na stępce (dolne stanowisko dowodzenia i czujniki), mosiężna linia stępki i pas świetlny."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from linie import STEPKA
from nadbudowka import Pietro
from powierzchnie import listwa

LZ = Matrix.Diagonal((1, 1, -1, 1))


def gondola():
    dno = lambda x: -STEPKA(np.asarray(x, float))[..., 2]
    g1 = Pietro((-430, -20, 34), (-416, -52, 27), [(0, 9), (.25, 15), (.5, 17), (.75, 13), (.9, 7), (1, 1.5)], dno, 3)
    g2 = Pietro((-372, -110, 20), (-364, -136, 14.5), [(0, 7), (.3, 11), (.55, 12), (.8, 9), (1, 2)], g1.z_dachu, 2)
    return g1, g2


def zbuduj():
    g1, g2 = gondola()

    def strona():
        with W.uklad(LZ):
            g1.zbuduj('Gondola', (.34, .70), (.06, .92), .4, (44, 90))
            g2.zbuduj('Gondola dolna', (.28, .74), (.08, .94), .3, (40, 80))
    W.obie(strona)
    with W.srodek():
        W.nowa('Kadłub', 'Mosiężna linia stępki')
        for a, b in ((-20, 560), (-690, -432)):
            x = np.linspace(a, b, 60)
            listwa(STEPKA(x) - (0, 0, 3.6), np.interp(x, [a, a + 40, b - 40, b], [1.2, 3.0, 3.0, 1.2]), 1.6, 'zloto', (0, 0, -1), .4)
        W.nowa('Systemy', 'Czujniki gondoli')
        with W.uklad(LZ):
            z = float(g2.z_dachu(-190))
            W.obrot((-190, 0, z - 1), (0, 0, 1), [(0, 8), (2.4, 8), (2.4, 6.4), (3.6, 6)], 'grafit_j', 28)
            W.czasza((-190, 0, z + 2.6), 5.9, 4.6, 'szklo', 28)
            z = float(g2.z_dachu(-300))
            for dx in (-9, 9):
                W.pud(-300 + dx, 0, z - 1, z + 2.2, 13, 9, 'popiel', .5, 2)
                W.pud(-300 + dx, 0, z + 2.0, z + 2.6, 8, 5, 'szew', 0, 1)
