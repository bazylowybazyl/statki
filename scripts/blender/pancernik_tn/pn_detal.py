"""Znaki i światła: napis TERRA NOVA na biodrach, orzeł na barkach, lampy pozycyjne na ostrzach."""
import numpy as np

import warsztat as W

_ile = len(W.ZAJETE)
from detal import litery, orzel  # noqa: E402 (moduł Aquili dopisuje swoje zajęte miejsca, więc cofamy listę)

del W.ZAJETE[_ile:]
from pn_bron import GODLO, NAPIS  # noqa: E402
from pn_linie import B4, bark, blotnik  # noqa: E402
from powierzchnie import Pow, emituj_np, podklad, rama_na  # noqa: E402


def odbij(S):
    return Pow(lambda u, v: S.f(u, v) * np.array([1.0, -1.0, 1.0]), -S.znak, S.u, S.v)


def naloz(S, V, F, u0, v0, kierunek, h, mat):
    """Rysunek na powierzchni: x rysunku wzdłuż wektora `kierunek` (rzut na styczną), y w lewo od niego."""
    _, n, a, b = S.ramka(np.array(float(u0)), np.array(float(v0)))
    x = np.asarray(kierunek, float)
    x = x - n * np.dot(x, n)
    x /= np.linalg.norm(x)
    y = np.cross(n, x)
    A = np.linalg.pinv(np.stack([a, b], 1))
    du, dv = A @ x, A @ y
    u, v = u0 + V[:, 0] * du[0] + V[:, 1] * dv[0], v0 + V[:, 0] * du[1] + V[:, 1] * dv[1]
    p, m, _, _ = S.ramka(u, v)
    emituj_np(p + m * (h + V[:, 2])[:, None], F, mat, False)


def naloz_luk(S, V, F, u0, v0, ku, h, mat):
    """Napis wzdłuż linii v = v0: x rysunku to droga po tej linii (ku = -1: pisany ku rufie), więc litery idą za krzywizną burty."""
    u = np.linspace(u0 - 90, u0 + 90, 400)
    P = S.p(u, np.full(400, v0))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s -= np.interp(u0, u, s)
    uu = np.interp(V[:, 0] * ku, s, u)
    _, _, _, dv = S.ramka(uu, np.full(len(uu), v0))
    vv = v0 - V[:, 1] / np.linalg.norm(dv, axis=1)
    p, n, a, b = S.ramka(uu, vv)
    zgodnie = np.einsum('ij,ij->i', np.cross(a * ku, -b), n).mean() > 0
    emituj_np(p + n * (h + V[:, 2])[:, None], F if zgodnie else [tuple(reversed(f)) for f in F], mat, False)


def zbuduj():
    if W.POZIOM > 1:
        return
    T = litery('TERRA NOVA', 10.4, .6)
    O = orzel(30, .8)
    for s in (1, -1):
        dop = ' L' if s > 0 else ' P'
        G, K = (blotnik, bark) if s > 0 else (odbij(blotnik), odbij(bark))
        with W.srodek():
            W.nowa('Detal', 'Napis TERRA NOVA' + dop)
            (x, v), dl = NAPIS, float(np.ptp(T[0][:, 0])) + 12
            _, _, _, dv = G.ramka(np.array(x), np.array(v))
            q = 8.8 / float(np.linalg.norm(dv))
            for z, hh, m in ((.9, 1.8, 'szew'), (0, 2.1, 'kosc_j')):
                podklad(G, m, hh, 24, 3, (x - dl / 2 - z, x + dl / 2 + z), (v - q * (1 + z * .12), v + q * (1 + z * .12)), 1.6)
            naloz_luk(G, *T, x, v, -s, 2.0, 'pas')                  # czytelny z własnej burty
            W.nowa('Detal', 'Orzeł Terra Novy' + dop)
            V = np.c_[O[0][:, 1], -O[0][:, 0], O[0][:, 2]]          # góra rysunku ku dziobowi
            naloz(K, V, O[1], *GODLO, (1, 0, 0), 1.7, 'pas')

    def strona():
        W.nowa('Detal', 'Lampy pozycyjne')
        lam = 'lampa_c' if W._strona[-1] >= 0 else 'lampa_z'
        for x in (338.0, 120.0, -246.0):
            q = np.array(x)
            _, n, _, _ = blotnik.ramka(q, np.array(.97))
            with W.uklad(rama_na(B4(q) + n * 1.4, B4.d(q), n)):
                W.pud(0, 0, -.9, .9, 6, 2.6, 'grafit', .2, .6)
                W.pud(0, 0, .8, 1.7, 4.4, 1.5, lam, .2, .3)
    W.obie(strona)
