"""Nastawy blach okrętu o długości 700 j. i osprzęt płyt w jego skali."""
from mathutils import Matrix

import powierzchnie
from warsztat import los

BL = dict(szew=.8, f=.3, d=1.1, krok=11)
SKALA = .62                                                 # Aquila jest 2,6 raza dłuższa, więc jej włazy byłyby tu za duże
_ozdoba = powierzchnie.ozdoba


def ozdoba(M, a, c, mat):
    n = 2 if a > 9 and los.random() < .5 else 1
    for i in range(n):
        q = Matrix.Translation(((i - (n - 1) / 2) * a, los.uniform(-.25, .25) * c, 0))
        _ozdoba(M @ q @ Matrix.Scale(SKALA, 4), a / SKALA / n * .8, c / SKALA * .8, mat)


powierzchnie.ozdoba = ozdoba                                # tylko w tym uruchomieniu; pliki Aquili zostają bez zmian
