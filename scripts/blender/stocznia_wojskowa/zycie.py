# RUCH W BASENIE: niszczyciel na kotwicy, holowniki przy Auguście i Aquili, klucz myśliwców. Daje skalę; w grze zrobi to ruch statków portu i AI.
import numpy as np
import warsztat                                                     # noqa: F401
from miary import *
import okrety

HOLOWNIKI = [(-2.55, 7.25, .52, 2.4), (-1.35, 7.02, -.22, .3), (.35, 7.08, .10, 2.9), (1.55, 7.35, .55, -.4), (-3.75, 5.62, .18, .2), (-2.1, 5.72, -.16, 3.0), (-3.35, 6.95, -.30, .9), (.9, 5.35, .05, .5), (3.1, 5.75, -.18, -.7), (4.3, 6.75, .15, .1)]


def zbuduj(sc, det=2):
    sc.okret('niszczyciel', -4.15, 9.35, .02, -.35, silniki=0)
    for i, (x, b, z, k) in enumerate(HOLOWNIKI): M = okrety.rama(x, b, z, k); sc.z_gry(('statek-38', 'statek-62', 'statek-96')[i % 3], M)
    for dx, db, dz in ((0, 0, 0), (-.030, .026, .006), (-.030, -.026, -.004)): M = okrety.rama(-4.55 + dx, 6.62 + db, .115 + dz, .12, .001); sc.siatka(okrety.czesc_glb('mysliwiec', False), M)
