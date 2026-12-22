"""Nadbudówka: dwa opływowe piętra z pasem ciemnych szyb, skrzydła mostka i pochylony maszt. Okna mają rozmiar jak na Aquili, stąd widać skalę."""
import numpy as np

import warsztat as W
from nadbudowka import Pietro as Pietro_
from ns_blacha import blacha, poszycie, spod_plyt
from ns_linie import G0
from powierzchnie import Krzywa, listwa, loft, plat, rowno


class Pietro(Pietro_):
    def zbuduj(self, nazwa, szyba=(.36, .74), s_szyby=(.04, .95), okna=.6, dl=(12, 24)):
        W.nowa('Nadbudówka', nazwa)
        S, R = self.sciana, self.dach
        a, b = szyba
        if W.POZIOM > 1:
            poszycie(S, [0, a], u=(0, .985))
            poszycie(S, [b, 1], u=(0, .985))
            plat(S, (0, .985), (a, b), 'szklo', .2)
            plat(S, s_szyby, (.5 * (a + b) - .07, .5 * (a + b) + .07), 'okno', .4)
            W.nowa('Nadbudówka', nazwa + ' dach')
            poszycie(R, [0, 1], u=(0, .965))
            return
        spod_plyt(S, (.0, .995), h=-.4, nv=4)
        w = dict(dl=dl, skos=.5, h=(.9, 1.2), pod=None, detal=0, krok=4.0, d=.8)
        poszycie(S, [0, a], u=(0, .985), **w)
        poszycie(S, [b, 1], u=(0, .985), **w)
        for u0, u1 in ((0, s_szyby[0]), (s_szyby[1], .985)):
            poszycie(S, [a, b], u=(u0, u1), brzeg_v=(0, 0), **{**w, 'dl': (60, 90)})
        blacha(S, s_szyby[0], s_szyby[1], a, b, .2, 'szklo', .03, .6, 0, 3.0)
        t = np.linspace(*s_szyby, 80)
        k = Krzywa(S.p(t, np.full(80, .5 * (a + b))), t)
        uu, pp, tt, kr = rowno(k, 3.3, *s_szyby)
        H = np.linalg.norm(S.p(uu, np.full(len(uu), b)) - S.p(uu, np.full(len(uu), a)), axis=-1)
        for i, u in enumerate(uu):
            with W.uklad(S.macierz(u, .5 * (a + b), .2)):
                if i % 5 == 0:
                    W.pud(0, 0, -.2, .5, .4, H[i] + .3, 'grafit_j', .08)
                if W.los.random() < okna:
                    W.pud(kr * .5, 0, 0, .14, 2.1, min(1.5, H[i] * .62), 'okno' if W.los.random() < .85 else 'okno_c', 0)
        t = np.linspace(.0, .985, 60)
        _, n, _, _ = S.ramka(t, np.full(60, b))
        listwa(S.p(t, np.full(60, b)) + n * .75, .8, .95, 'popiel', n, .12)
        W.nowa('Nadbudówka', nazwa + ' dach')
        poszycie(R, [0, .5, 1], u=(.0, .965), dl=dl, skos=.5, detal=.35, h=(.5, .85), krok=4.0, d=.8)
        _, n, _, _ = R.ramka(t, np.full(60, .99))
        listwa(self.G(t) + n * .4, 1.0, .9, 'zloto', n, .12)


def pietra():
    pok = lambda x: G0(np.asarray(x, float))[..., 2]
    p1 = Pietro((-106, -41, 10.4), (-102, -48, 8.4), [(0, 4.0), (.2, 5.4), (.45, 6.3), (.7, 5.4), (.88, 3.2), (1, .9)], pok, 1.0, .5)
    p2 = Pietro((-97, -53, 7.2), (-94, -59, 5.3), [(0, 3.5), (.3, 4.8), (.55, 5.6), (.8, 4.5), (1, 1.8)], p1.z_dachu, .9, .4)
    return p1, p2


def skrzydla(p2):
    W.nowa('Nadbudówka', 'Skrzydło mostka')
    z = float(p2.z_dachu(-68)) - 2.4
    t = np.linspace(0, 1, 12)
    k = Krzywa([[-64, 3.6, z + .2], [-68, 7.4, z + .1], [-73, 10.8, z], [-77, 13.0, z - .1]])
    w, h = np.interp(t, [0, .5, 1], [7.0, 4.6, 2.4]), np.interp(t, [0, 1], [1.7, 1.1])
    listwa(k(t) - (0, 0, .8), w, h, 'kosc', (0, 0, 1), .25)
    listwa(k(t) + np.c_[w * .5 - .2, 0 * t, h - 1.0], .5, .5, 'zloto', faza=.08)
    e = k(np.array(1.0))
    W.pud(e[0], e[1] + .4, e[2] - .7, e[2] + .5, 2.2, 1.0, 'lampa_z' if W._strona[-1] < 0 else 'lampa_c', .1)


def maszt(p1, p2):
    """Maszt pochylony ku rufie: opływowa kolumna, radar i reja z lampami."""
    z0 = float(p2.z_dachu(-80)) - 1.0
    prof = [(-1, 0), (-.72, .62), (-.2, 1), (.35, .82), (1, 0)]                 # przekrój kolumny: długość wzdłuż x, szerokość w y
    obw = prof + [(a, -b) for a, b in prof[-2:0:-1]]
    W.nowa('Nadbudówka', 'Maszt')
    R = [[(x + a * dl, b * sz, z) for a, b in obw] for x, z, dl, sz in ((-79, z0, 5.6, 1.9), (-81.6, z0 + 2.6, 4.2, 1.5), (-85.0, z0 + 5.2, 3.0, 1.1), (-87.6, z0 + 6.8, 2.4, .9))]
    loft(np.array(R), 'kosc', False)
    for (x, z, dl, sz), g in (((-80.6, z0 + 1.6, 4.75, 1.72), .5), ((-85.9, z0 + 5.8, 2.75, 1.05), .45)):
        loft(np.array([[(x + a * dl * f, b * sz * f, z + dz) for a, b in obw] for dz, f in ((0, .98), (.1, 1.12), (g, 1.12), (g + .1, .98))]), 'zloto', False)
    W.pud(-87.8, 0, z0 + 6.6, z0 + 7.3, 5.0, 2.2, 'popiel', .2, .6)
    if W.POZIOM > 1:
        return
    W.nowa('Nadbudówka', 'Radar i anteny')
    W.obrot((-88, 0, z0 + 7.2), (0, 0, 1), [(0, .9), (.6, .8), (.6, .5), (1.0, .5)], 'grafit_j', 16)
    W.pud(-88, 0, z0 + 8.1, z0 + 9.2, 1.1, 7.4, 'dzialo_j', .2, .3)
    W.pud(-87.35, 0, z0 + 8.3, z0 + 9.0, .25, 6.6, 'szew', 0)
    W.belka((-84.0, -5.4, z0 + 4.4), (-84.0, 5.4, z0 + 4.4), .7, .5, 'stal')
    for s, m in ((1, 'lampa_c'), (-1, 'lampa_z')):
        W.pud(-84.0, s * 5.5, z0 + 4.0, z0 + 5.0, 1.1, .9, m, .1)
    W.walec((-89.6, 0, z0 + 7.0), (-91.4, 0, z0 + 11.4), .22, 'stal', 6, .08)
    z = float(p2.z_dachu(-64))
    W.obrot((-65, 0, z - .4), (0, 0, 1), [(0, 2.3), (.8, 2.3), (.8, 1.8), (1.2, 1.7)], 'grafit_j', 20)
    W.czasza((-65, 0, z + .75), 1.65, 1.3, 'kosc_j', 20)
    for x, y, h in ((-97, 3.0, 6), (-97, -3.0, 5)):
        z = float(p1.z_dachu(x)) - .4
        W.walec((x, y, z), (x - h * .3, y * 1.2, z + h), .22, 'stal', 6, .08)


def zbuduj():
    p1, p2 = pietra()

    def burta():
        p1.zbuduj('Pokład mostka')
        p2.zbuduj('Mostek', (.24, .82), (.08, .975), .4, (9, 18))
        skrzydla(p2)
    W.obie(burta)
    with W.srodek():
        maszt(p1, p2)
