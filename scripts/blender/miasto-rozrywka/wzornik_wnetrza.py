# -*- coding: utf-8 -*-
"""WZORNIK wnętrz kasyna (`kasyna_wnetrza.py`): pokój otwarty od frontu, do oglądania z kilku metrów. Nie jest budowlą gry."""
import czesci as C
import kasyna_wnetrza as W
from czesci import Z0


def zbuduj():
    B = C.Budowla('98', 'wzornik-wnetrza', 'Wzornik wnętrz', (52.0, 52.0), 20.0, (200000, 200000))
    for lod in (0, 1):
        S = B.cz(lod); dok = 2 - lod; C.plac(S, 52, 52, lod, 0); S.wn = True; z = Z0 + .02
        for Q, k, m in ((((-12, -4), (12, -4), (12, 6), (-12, 6)), (0, 0, 1), 'posadzka'),): S.lico([(*q, z) for q in Q], m, kier=k)
        S.lico([(-12, 6, z), (12, 6, z), (12, 6, 7), (-12, 6, 7)], 'kamien', kier=(0, -1, 0))
        for i in range(5): W.automat(S, -9.5 + 1.15 * i, -.5, z, 0, i, dok, i * 3 if i % 2 == 0 else None)
        W.ruletka(B, S, 0, .5, z, 0, dok, (1, 4, 7, 9, 12)); W.stolik(B, S, 5.6, .6, z, 0, dok, (2, 5, 8, 11)); W.lada(B, S, -5, 4.2, z, 0, 5.0, dok, (3, 6, 10)); W.lada(B, S, 6, 4.4, z, 0, 4.0, dok, (13, 14), False); W.poslupki(S, [(9, -3), (9, -1), (9, 1)], z, dok); W.zyrandol(B, S, 0, .5, 5.6, 1.2, dok); W.zyrandol(B, S, -7, 0, 5.6, 1.2, dok); W.zyrandol(B, S, 7, 0, 5.6, 1.2, dok); S.wn = False
        if lod == 0: B.dodatki['lampy'] = list(B.lampy)
        B.punkt('M_wejscie', (0, -20, Z0), (0, -1, 0))
    return B
