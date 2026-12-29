# RUCH W BASENIE: niszczyciel na kotwicy, holowniki przy Auguście i Aquili, klucz myśliwców. Daje skalę; w grze zrobi to ruch statków portu i AI.
import numpy as np
import warsztat                                                     # noqa: F401
from bryly import Bufor
from miary import *
from tworzywa_w import *
import okrety

HOLOWNIKI = [(-3.9, 6.72, .42, 2.4), (-2.75, 6.62, -.12, .3), (-1.2, 6.66, .16, 2.9), (.1, 6.70, .45, -.4), (-3.75, 5.62, .18, .2), (-2.35, 5.72, -.16, 3.0), (-4.75, 6.62, -.30, .9), (-.6, 5.45, .05, .5), (1.6, 5.75, -.18, -.7), (2.8, 6.75, .15, .1)]


def nabrzeze(sc):
    """Dwa niszczyciele przy dolnym nabrzeżu, pod Aquilą."""
    for x in (-2.9, -.9): sc.okret('niszczyciel', x, 5.0, DNO + .16, 0, silniki=0)                       # dwa niszczyciele przy dolnym nabrzeżu, pod Aquilą
    B = Bufor()
    for x in (-2.9, -.9):
        for dx in (-.10, .08): B.pudlo((x + dx - .015, 4.93, DNO), (x + dx + .015, 5.07, DNO + .115), GRANAT_D)
        B.siec([[(x - .24, b, DNO + .004), (x + .24, b, DNO + .004)] for b in (4.88, 4.888)], TURKUS_LINIA); B.siec([[(x - .24, b, DNO + .004), (x + .24, b, DNO + .004)] for b in (5.112, 5.12)], TURKUS_LINIA)
        B.pudlo((x - .16, 4.80, DNO), (x + .16, 4.86, DNO + .10), PANC_S); B.pudlo((x - .15, 4.862, DNO + .085), (x + .15, 4.868, DNO + .092), ROBOCZA); sc.plama((x, 4.88, DNO + .09), (0, 1, -.4), .05, .30, .01, (1.0, .93, .82), 2.8)
    sc.dodaj('dolne nabrzeże', B)


def zbuduj(sc, det=2):
    sc.okret('niszczyciel', -5.25, 9.6, .02, -.35, silniki=0)
    nabrzeze(sc)
    for i, (x, b, z, k) in enumerate(HOLOWNIKI): M = okrety.rama(x, b, z, k); sc.z_gry(('statek-38', 'statek-62', 'statek-96')[i % 3], M)
    for dx, db, dz in ((0, 0, 0), (-.030, .026, .006), (-.030, -.026, -.004)): M = okrety.rama(-4.55 + dx, 6.62 + db, .115 + dz, .12, .001); sc.siatka(okrety.czesc_glb('mysliwiec', False), M)
