"""Znaki i światła: TERRA NOVA na biodrach, orzeł na płetwie, lampy pozycyjne, okręty eskorty w dokach."""
import sys
from pathlib import Path

import numpy as np
from mathutils import Matrix

import detal as D
import warsztat as W
from au_burty import biodro_n
from au_cytadela import bok_pletwy
from au_doliny import KRAW
from au_linie import BARK
from au_ostrza import dolne, gorne
from powierzchnie import plyta, rama_na

NAPIS = (.605, .585)                                        # (u, v) środka napisu na niższej skorupie biodra
WYS = 46.0                                                  # wysokość liter
ORZEL = (.53, .60, 128.0)                                   # (u, v) środka godła na płetwie, wysokość
for _t in (-200, -100, 0, 100, 200):
    _p = biodro_n.p(np.array(NAPIS[0]), np.array(NAPIS[1]))
    W.ZAJETE.append((float(_p[0]) + _t, float(_p[1]), 90))


def tablica(S, u, v, dl, wys, h):
    """Gładka płyta pod napis, końce ukośne jak ostrza, wokół ciemna szczelina."""
    _, _, du, dv = S.ramka(np.array(u), np.array(v))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    for z, hh, m in ((3.4, h - 2, 'szew'), (0, h, 'kosc_j')):
        a, b, k = (dl / 2 + z) / lu, (wys / 2 + z) / lv, .55 * wys / lu
        plyta(S, lambda t: u - a - k * (t - .5), lambda t: u + a - k * (t - .5), v - b, v + b, hh, .9, 8, m, 0, 26, (1, 1, 1, 1))


def lampa(p, t, n, mat, a=16.0):
    with W.uklad(rama_na(p, t, n)):
        W.pud(0, 0, -3, 3.4, a + 6, 10, 'grafit', .8, 2)
        W.pud(0, 0, 3, 6.4, a, 5.6, mat, .8, 1)


def eskorta(miejsca):
    """Fregaty w dokach: prawdziwy model fregaty w siatce do gry, każda jako jeden obiekt."""
    sys.path.append(str(Path(__file__).resolve().parent.parent / 'fregata_tn'))
    stan = W.CZESCI[:], W.TOL, W.DROBNE, W.ZAJETE[:], W.POZIOM
    W.CZESCI.clear()
    W.POZIOM = 1
    try:
        import fg_okret
        fg_okret.zbuduj()
        F = [c for c in W.CZESCI if c.b]
    finally:
        W.CZESCI[:], W.TOL, W.DROBNE, W.ZAJETE[:], W.POZIOM = stan
    for i, (x, y, z, kurs) in enumerate(miejsca):
        M = np.array(Matrix.Translation((x, y, z)) @ Matrix.Rotation(kurs, 4, 'Z'))
        W.nowa('Eskorta', f'Fregata {i + 1}')
        o = W.CZESCI[-1]
        for c in F:
            o.v.append(np.concatenate(c.v) @ M[:3, :3].T + M[:3, 3])
            o.i.append(np.concatenate(c.i) + o.n)
            o.b += c.b; o.m += c.m; o.g += c.g; o.uv += c.uv
            o.n += c.n


def zbuduj():
    if W.POZIOM > 1:
        return
    T = D.litery('TERRA NOVA', WYS, 2.6)
    for s in (1, -1):
        S = biodro_n if s > 0 else D.odbij(biodro_n)
        with W.srodek():
            W.nowa('Detal', 'Napis TERRA NOVA' + (' L' if s > 0 else ' P'))
            tablica(S, *NAPIS, float(np.ptp(T[0][:, 0])) + 66, 76, 8.4)
            D.naloz_wzdluz(S, *T, *NAPIS, s, -1, 7.2, 'pas')

    def strona():
        W.nowa('Detal', 'Lampy pozycyjne')
        for b, tt in ((gorne()[-1], (.60, .88)), (gorne()[0], (.90,)), (dolne()[-1], (.80,))):
            for t in tt:
                q = np.array(t)
                lampa(b.zew(q, 0 * q), b.os.d(q), b.B(q), 'lampa_c')
        for u in (.10, .35, .60, .85):
            p, n, a, _ = biodro_n.ramka(np.array(u), np.array(.97))
            lampa(p + n * 5, a, n, 'swiatlo', 10)
    W.obie(strona)
    if W.POZIOM == 0:                                       # w grze doki są puste: eskorta to osobne okręty
        srodek = lambda x: .5 * float(KRAW(np.array(x))[1] + BARK(np.array(x))[1])
        with W.srodek():
            eskorta([(x, s * srodek(x), 44, 0) for x in (-1080.0, -1440.0, -1800.0) for s in (1, -1)])
    bok, _ = bok_pletwy()
    for s in (1, -1):
        with W.srodek():
            W.nowa('Detal', 'Orzeł Terra Novy' + (' L' if s > 0 else ' P'))
            D.naloz_wzdluz(bok if s > 0 else D.odbij(bok), *D.orzel(ORZEL[2], 3), *ORZEL[:2], 1, 1, 3.6, 'pas')
    with W.srodek():
        W.nowa('Detal', 'Światła płetwy')
        W.pud(-2352, 0, 786, 800, 16, 7, 'lampa_c', 1)
