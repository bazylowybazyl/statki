# -*- coding: utf-8 -*-
"""WZORNIK elementów klasycznych (`klasyka.py`) do oglądania z pięciu metrów. Nie jest budowlą gry: `model.sh wzornik`."""
import math
import numpy as np
import czesci as C
import klasyka as X
import postacie as L
from czesci import Z0
from siatka import A, PI, owal, z_wys


def zbuduj():
    B = C.Budowla('99', 'wzornik', 'Wzornik elementów', (52.0, 52.0), 20.0, (200000, 200000))
    for lod in (0, 1):
        S = B.cz(lod); dok = 2 - lod; C.plac(S, 52, 52, lod, .4)
        for i, d in enumerate((2, 1, 0)): X.kolumna(S, -18 + 3.2 * i, -10, Z0, 6.6, .42, dok=min(d, dok))
        P = np.array([(-8, -8), (4, -8), (4, 2), (-8, 2)], float); S.bryla(P, Z0, 6.2, 'kamien', gora='kamien-2', maty={0: None}); r = X.Rama((0, -8, 0), (0, -1, 0)); X.mur(S, r, -8, 4, Z0, 6.2, [(-5.6, 1.2, 1.7, 3.9, True), (-1.6, 1.2, 1.5, 3.2, False), (2.1, 1.2, 1.5, 3.2, False)], dok=dok); prof, zz, zp, wy = X.gzyms_glowny(0, 6.2, 1.7, .95, dok=dok); X.wyciag(S, P, prof); X.zabki(S, P, .10, zz, zz + .19, zamk=True); X.kroksztyny(S, P, .24, zp, gl=.58, h=.30, zamk=True)
        X.okno(S, (-5.6, -8, 1.2), (0, -1, 0), 1.7, 3.9, dok=dok); X.okno(S, (-1.6, -8, 1.2), (0, -1, 0), 1.5, 3.2, luk_=False, front='trojkat', dok=dok); X.okno(S, (2.1, -8, 1.2), (0, -1, 0), 1.5, 3.2, luk_=False, front='luk', dok=dok)
        for x in (-7.5, -3.6, .25): X.pilaster(S, r, x, Z0 + .1, 6.2, dok=dok)
        X.boniowanie(S, X.Rama((4, -3, 0), (1, 0, 0)), -4.6, -2.8, Z0, 6.0, dok=dok, przewiaz=.12)
        X.balustrada(S, np.array([(7, -10), (13, -10), (13, -5)], float), Z0, dok=dok, slupki=(0, 1, 2)); X.blok(S, 15, 17, -11, -9, Z0, 1.0, .05, 'marmur', dok=dok); X.kula(S, (16, -10, 1.45), .45, 'zloto', 32, 16)
        X.rzad_zarowek(S, np.array([(7, -11.5, .6), (13, -11.5, .6)]), (0, -1, 0), .45, .085, dok=dok)
        for i in range(6): L.osoba(S, 7.5 + 1.1 * i, -13.5, Z0, -90, i * 3 + 1, ('rozmowa', 'idzie', 'siedzi')[i % 3], poziom=lod)
        B.punkt('M_wejscie', (0, -20, Z0), (0, -1, 0))
    return B
