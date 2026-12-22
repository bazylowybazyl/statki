"""Rufa: pięć beczek ustawionych w grot, kołnierze w grodzi i klapy strumienia między silnikami."""
import math

import numpy as np

import warsztat as W
from naped import beczka
from oko_linie import SILNIKI


def silnik(i, o, r, L):
    W.nowa('Napęd', f'Dysza główna {i + 1}', (o[0] - L, o[1], o[2]))
    beczka(o, r, L)
    W.nowa('Systemy', f'Kołnierz dyszy {i + 1}')
    x, y, z = o
    W.obrot((x + 6, y, z), (-1, 0, 0), [(0, r * 1.10), (12, r * 1.13), (17, r * 1.10), (17, r * .98)], 'popiel_c', 48, zamknij=False)
    W.obrot((x - 12, y, z), (-1, 0, 0), [(0, r * 1.13), (2.2, r * 1.15), (4.4, r * 1.13)], 'zloto', 48, zamknij=False)
    if W.POZIOM > 1:
        return
    for k in range(10):                                     # przewody chłodzenia od grodzi do beczki
        a = math.tau * (k + .5) / 10
        c, s = math.cos(a), math.sin(a)
        W.rura([(x + 16, y + c * r * 1.24, z + s * r * 1.24), (x - 4, y + c * r * 1.22, z + s * r * 1.22), (x - 18, y + c * r * 1.02, z + s * r * 1.02)],
               1.9, 'miedz' if k % 2 else 'stal', 8)


def zbuduj():
    with W.srodek():
        silnik(0, *SILNIKI[0])

    def burta():
        for i, (o, r, L) in enumerate(SILNIKI[1:], 1):
            silnik(i, o, r, L)
    W.obie(burta)
