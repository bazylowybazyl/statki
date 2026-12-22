"""Znaki i światła: napis TERRA NOVA na biodrach, numer burtowy na dziobie, lampy pozycyjne."""
import numpy as np

import warsztat as W
from detal import litery, odbij
from fg_biodra import skraj_g
from fg_linie import biodro_g, biodro_p, burta, skos, wierzch
from powierzchnie import emituj_np, rama_na

NAPISY = (('TERRA NOVA', biodro_g, -33.9, .665, 2.35, .60), ('F 07', skos, 37.5, .46, 3.0, .78))     # tekst, powierzchnia, x, v, wysokość, podniesienie


def naloz(S, V, F, x0, v0, ku, kv, h, mat):
    """Kładzie napis wzdłuż linii v = v0: x rysunku to droga po tej linii (znak ku), y w poprzek (znak kv)."""
    x = np.linspace(x0 - 28, x0 + 28, 500)
    P = S.p(x, np.full(500, v0))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s -= np.interp(x0, x, s)
    xx = np.interp(V[:, 0] * ku, s, x)
    _, _, _, dv = S.ramka(xx, np.full(len(xx), v0))
    vv = v0 + kv * V[:, 1] / np.linalg.norm(dv, axis=1)
    p, n, a, b = S.ramka(xx, vv)
    zgodnie = np.einsum('ij,ij->i', np.cross(a * ku, b * kv), n).mean() > 0
    emituj_np(p + n * (h + V[:, 2])[:, None], F if zgodnie else [tuple(reversed(f)) for f in F], mat, False)


def lampa(p, t, n, mat, a=1.6):
    with W.uklad(rama_na(p, t, n)):
        W.pud(0, 0, -.4, .36, a + .7, 1.15, 'grafit', .1, .25)
        W.pud(0, 0, .3, .70, a, .62, mat, .08, .12)


def zbuduj():
    if W.POZIOM > 1:                            # z daleka napisy i lampy są mniejsze od piksela
        return
    for tekst, S0, x, v, wys, h in NAPISY:
        T = litery(tekst, wys, .13)
        for s in (1, -1):
            S = S0 if s > 0 else odbij(S0)
            with W.srodek():
                W.nowa('Detal', f'Napis {tekst}' + (' L' if s > 0 else ' P'))
                naloz(S, *T, x, v, -s, -1, h, 'pas')     # czytelny z własnej burty

    def strona():
        W.nowa('Detal', 'Lampy pozycyjne')
        for S, x, v, m, h in ((biodro_p, -52.7, .5, 'lampa_c', .4), (burta, 63.0, .5, 'lampa_c', .4), (wierzch, -57.2, .5, 'swiatlo', .8),
                              (wierzch, 59.0, .5, 'swiatlo', .34)):
            p, n, a, _ = S.ramka(np.array(x), np.array(v))
            lampa(p + n * h, a, n, m, 1.2)
        p, n, a, _ = skraj_g.ramka(np.array(-24.0), np.array(.5))
        lampa(p + n * .1, a, n, 'swiatlo', 1.4)
    W.obie(strona)
