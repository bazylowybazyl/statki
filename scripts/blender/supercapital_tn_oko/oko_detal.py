"""Znaki i światła: napisy na granatowej kresce, numer na rufie, lampy pozycyjne."""
import numpy as np

import warsztat as W
from detal import litery, odbij
from oko_linie import E, EL, ZADZIOR, powieka, v_z_y, y_zadzioru
from powierzchnie import emituj_np, rama_na


NAPIS = (356.0, .895)                                       # x i v środka napisu na kresce
NAZWA = (-172.0, .895)


def naloz(S, V, F, x0, v0, ku, kv, h, mat):
    """Kładzie napis wzdłuż linii v = v0: x rysunku to droga po tej linii (znak ku), y w poprzek (znak kv)."""
    x = np.linspace(x0 - 200, x0 + 200, 500)
    P = S.p(x, np.full(500, v0))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s -= np.interp(x0, x, s)
    xx = np.interp(V[:, 0] * ku, s, x)
    _, _, _, dv = S.ramka(xx, np.full(len(xx), v0))
    vv = v0 + kv * V[:, 1] / np.linalg.norm(dv, axis=1)
    p, n, a, b = S.ramka(xx, vv)
    zgodnie = np.einsum('ij,ij->i', np.cross(a * ku, b * kv), n).mean() > 0
    emituj_np(p + n * (h + V[:, 2])[:, None], F if zgodnie else [tuple(reversed(f)) for f in F], mat, False)


def lampa(p, t, n, mat, a=6.0):
    with W.uklad(rama_na(p, t, n)):
        W.pud(0, 0, -1.2, 1.3, a + 2.2, 3.6, 'grafit', .3, .8)
        W.pud(0, 0, 1.2, 2.4, a, 2.0, mat, .3, .4)


def zbuduj():
    if W.POZIOM > 1:
        return
    for tekst, (x, v), wys in (('TERRA NOVA', NAPIS, 15.0), ('ARGUS', NAZWA, 17.0)):
        T = litery(tekst, wys, .7)
        for s in (1, -1):
            S = powieka if s > 0 else odbij(powieka)
            with W.srodek():
                W.nowa('Detal', f'Napis {tekst}' + (' L' if s > 0 else ' P'))
                # czytelny z własnej burty: na lewej tekst biegnie ku rufie, na prawej ku dziobowi
                naloz(S, *T, x, v, -s, -1, 1.9, 'zloto')

    def burta():
        W.nowa('Detal', 'Lampy pozycyjne')
        for x in (-560, -90, 420, 742):
            q = np.array(float(x))
            lampa(.5 * (E(q) + EL(q)) + (0, 1.2, 0), (1, 0, 0), (0, 1, 0), 'lampa_c')
        for x, v in ((-590, .20), (-300, .12), (470, .16), (690, .30)):
            p, n, a, _ = powieka.ramka(np.array(float(x)), np.array(v))
            lampa(p + n * 2.2, a, n, 'swiatlo', 4)
        x = np.array(ZADZIOR + 44)                          # na wierzchu zadzioru, w połowie jego szerokości
        v = .5 * (float(v_z_y(powieka, y_zadzioru)(x)) + 1)
        p, n, a, _ = powieka.ramka(x, np.array(v))
        lampa(p + n * 1.8, a, n, 'lampa_c', 5)
    W.obie(burta)
