"""Znaki i światła: napis TERRA NOVA na biodrach, orzeł na burtach dziobu, lampy pozycyjne."""
import numpy as np

import warsztat as W
from detal import litery, odbij, orzel
from ns_blacha import blacha
from ns_linie import biodro, biodro_b, bok, grzbiet
from powierzchnie import emituj_np, rama_na

NAPIS = (.42, .50)                                          # (u, v) środka napisu na stromej burcie biodra
WYS = 4.2
ORZEL = (58.0, .50)
for _u in (.16, .29, .42, .55, .68):
    _p = biodro_b.p(np.array(_u), np.array(NAPIS[1]))
    W.ZAJETE.append((float(_p[0]), float(_p[1]), 5))
_p = bok.p(np.array(ORZEL[0]), np.array(ORZEL[1]))
W.ZAJETE.append((float(_p[0]), float(_p[1]), 8))


def tabliczka(S, u, v, dl, wys, h, skos=.55):
    """Gładka płyta pod znak: żaden szew nie przecina rysunku, dookoła ciemna szczelina."""
    _, _, du, dv = S.ramka(np.array(u), np.array(v))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    for z, hh, m in ((.4, h - .3, 'szew'), (0, h, 'kosc_j')):
        a, b, k = (dl / 2 + z) / lu, (wys / 2 + z) / lv, skos * wys / lu
        blacha(S, lambda t: u - a - k * (t - .5), lambda t: u + a - k * (t - .5), v - b, v + b, hh, m, .15, 1.6, 0, 4, (1, 1, 1, 1))


def naloz(S, V, F, u0, v0, ku, kv, h, mat, zakres=.7):
    """Kładzie rysunek wzdłuż linii v = v0: x rysunku to droga po tej linii (znak ku), y w poprzek (znak kv)."""
    u = np.linspace(u0 - zakres, u0 + zakres, 600)
    P = S.p(u, np.full(600, v0))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s -= np.interp(u0, u, s)
    uu = np.interp(V[:, 0] * ku, s, u)
    _, _, _, dv = S.ramka(uu, np.full(len(uu), v0))
    vv = v0 + kv * V[:, 1] / np.linalg.norm(dv, axis=1)
    p, n, a, b = S.ramka(uu, vv)
    zgodnie = np.einsum('ij,ij->i', np.cross(a * ku, b * kv), n).mean() > 0
    emituj_np(p + n * (h + V[:, 2])[:, None], F if zgodnie else [tuple(reversed(f)) for f in F], mat, False)


def napis():
    T = litery('TERRA NOVA', WYS, .14)
    dl = float(np.ptp(T[0][:, 0])) + 5.5
    for s in (1, -1):
        S = biodro_b if s > 0 else odbij(biodro_b)
        with W.srodek():
            W.nowa('Detal', 'Napis TERRA NOVA' + (' L' if s > 0 else ' P'))
            tabliczka(S, *NAPIS, dl, WYS * 1.75, 1.75)
            naloz(S, *T, *NAPIS, s, -1, 1.70, 'pas')


def godlo(S, u, v, wys, h, mat='pas', gr=.07):
    """Orzeł Terra Novy na gładkiej tarczy, na burcie stoi pionowo jak napis."""
    V, F = orzel(wys, gr)
    _, _, du, dv = S.ramka(np.array(float(u)), np.array(float(v)))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    W.nowa('Detal', 'Orzeł Terra Novy')
    A, B = .56 * wys, .60 * wys
    for z, hh, m in ((.4, h - .3, 'szew'), (0, h, 'kosc_j')):            # tarcza zwężana ku dołowi
        b = (B + z) / lv
        blacha(S, lambda t: u - (A + z) / lu * (1 - .38 * np.asarray(t) ** 2), lambda t: u + (A + z) / lu * (1 - .38 * np.asarray(t) ** 2), v - b, v + b,
               hh, m, .15, 1.6, 0, 3, (1, 1, 1, 1))
    q, n, a, b = S.ramka(u + V[:, 0] / lu, v - V[:, 1] / lv)
    zn = np.einsum('ij,ij->i', np.cross(a, -b), n).mean() > 0
    emituj_np(q + n * (h - .03 + V[:, 2])[:, None], F if zn else [tuple(reversed(f)) for f in F], mat, False)


def lampa(p, t, n, mat, a=2.2):
    with W.uklad(rama_na(p, t, n)):
        W.pud(0, 0, -.5, .5, a + .9, 1.5, 'grafit', .12, .3)
        W.pud(0, 0, .45, .95, a, .8, mat, .1, .15)


def zbuduj():
    if W.POZIOM > 1:
        return
    napis()

    def burta():
        godlo(bok, *ORZEL, 11.5, 2.05)
        W.nowa('Detal', 'Lampy pozycyjne')
        for S, u, v, h, m in ((bok, 128, .55, .9, 'lampa_c'), (biodro_b, .935, .45, 1.4, 'lampa_c'), (biodro, .10, .30, 1.4, 'swiatlo'),
                              (bok, 90, .70, 1.9, 'swiatlo')):
            p, n, a, _ = S.ramka(np.array(float(u)), np.array(v))
            lampa(p + n * h, a, n, m, 1.9)
        for x in (-116, 56):
            p, n, a, _ = grzbiet.ramka(np.array(float(x)), np.array(.80))
            lampa(p + n * .8, a, n, 'swiatlo', 1.4)
    W.obie(burta)
