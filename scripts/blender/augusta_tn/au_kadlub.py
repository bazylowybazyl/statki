"""Lanca: środkowy kadłub od grotu dziobu po silniki. Wzdłuż grzbietu biegnie wyższa skorupa z mosiężną krawędzią, jak na kadłubach burtowych."""
import numpy as np

import warsztat as W
from au_linie import BARK, GRZBIET, OBLO, PAS_D, PAS_G, STEPKA, XK
from au_warsztat import BL, okna, uskok, wycinek
from galerie import galeria
from powierzchnie import Krzywa, jedn, listwa, loft, pas, podklad, poszycie, rama_na

X_DOL = (-700.0, 660.0)                     # tu po bokach lancy leżą doliny reaktorów
KONC = 2606.0                               # tu kończą się płyty, dalej jest obręcz i czub
poklad = pas(GRZBIET, BARK, 16, 1, XK)
burta_g = pas(BARK, PAS_G, 5, 1, XK)
burta_d = pas(PAS_D, OBLO, 22, 1, XK)
dno = pas(OBLO, STEPKA, 12, 1, XK)


def szew(x):
    """Podział pokładu (v): przy cytadeli blisko burty, na dziobie bliżej osi, w czubie schodzi do grzbietu."""
    return np.interp(np.asarray(x, float), [-2080, -300, 300, 900, 1700, 2300, 2560], [.78, .74, .62, .52, .46, .34, .10])


poklad_g = wycinek(poklad, 0, szew, lambda u, v: np.interp(u, [-2080, 2100, 2560], [15, 15, 2]))
poklad_n = wycinek(poklad, lambda x: szew(x) - .03, 1)


def dziob():
    """Dziób okrętu, nie głowa: długie spokojne tafle, w pasie rząd wyrzutni torped, wzdłuż grzbietu światła podejścia."""
    for i in range(6 if W.POZIOM < 2 else 0):               # osobne obiekty: w grze każda rura strzela
        x = 2120 - i * 62.0
        a, b = PAS_G(np.array(x)), PAS_D(np.array(x))
        c = .5 * (a + b)
        r = min(17.0, .36 * float(np.linalg.norm(a - b)))
        W.nowa('Broń', f'Wyrzutnia torped {i + 1}', rama_na(c + jedn(np.array([.42, 1, 0])) * 10, (.42, 1, 0), (0, 0, 1)))
        for q, (r0, r1, m) in enumerate(((1.32, 1.24, 'popiel'), (1.05, .98, 'stal'))):
            W.obrot(c + (0, -10, 0), (.42, 1, 0), [(0, r * r0), (12 + 4 * q, r * r0), (14 + 4 * q, r * r1), (14 + 4 * q, r * .8)], m, 32, zamknij=False)
        W.obrot(c + (0, -14, 0), (.42, 1, 0), [(0, r * .86), (2, r * .86)], 'rdzen' if i % 2 else 'szew', 32)
    W.nowa('Systemy', 'Światła grzbietu')
    okna(poklad_g, (1900, 2500), (.16,), 40, 9, 3, .95, 5.6, 0, False)


def obrys(x, r):
    """Zamknięty przekrój lancy odsunięty na zewnątrz o r."""
    g = [k(np.array(float(x))) for k in (GRZBIET, BARK, PAS_G, PAS_D, OBLO, STEPKA)]
    sr = np.mean([p * (1, 0, 1) for p in g], 0)
    g = [p + (p - sr) / max(np.linalg.norm(p - sr), 1e-3) * r for p in g]
    return g + [p * (1, -1, 1) for p in g[-2:0:-1]]


def czub():
    """Mosiężna obręcz przykrywa końce płyt, z niej wychodzi gładki czub z iglicą."""
    W.nowa('Kadłub', 'Obręcz dziobu')
    loft(np.array([obrys(KONC + a, r) for a, r in ((-15, 5), (-12, 10), (7, 10), (11, 6))]), 'zloto', False)
    W.nowa('Kadłub', 'Czub dziobu')
    P = [obrys(KONC + a, r) for a, r in ((6, 5.5), (22, 5.4), (44, 4.4), (62, 3))]
    sr = np.mean(P[-1], 0)
    for q, k in ((24, .55), (44, .16)):
        P.append([sr + np.array([q, 0, -1.6 * q / 24]) + (p - sr) * k for p in P[3]])
    loft(np.array(P), 'kosc_j', True)
    W.walec(tuple(sr + (36, 0, -2.6)), tuple(sr + (160, 0, -2.6)), 2.4, 'stal', 10, .6)


def zbuduj():
    konc = KONC

    def strona():
        W.nowa('Kadłub', 'Pokład wyższa skorupa')
        rz = [0, .44, .88]
        poszycie(poklad_g, rz, u=(-2060, konc), detal=.5, brzeg_v=(0, 0), brzeg_u=(1, 0), **BL)
        poszycie(poklad_g, [.88, 1], u=(-2060, konc), detal=0, brzeg_v=(0, 1), brzeg_u=(1, 0), mat='pas', podklad_mat=None, odcienie=False, **{**BL, 'dl': (240, 420)})
        W.nowa('Kadłub', 'Pokład niższa skorupa')
        poszycie(poklad_n, [0, .5, 1], u=(-2060, konc), detal=.5, brzeg_v=(1, 1), brzeg_u=(1, 0), **BL)
        W.nowa('Systemy', 'Pokład uskok')
        uskok(poklad_g, poklad_n, (-2050, 2380), 1, 7)
        W.nowa('Kadłub', 'Burta lancy')
        poszycie(burta_g, [0, .52, 1], u=(-2060, konc), detal=.4, brzeg_u=(1, 0), **{**BL, 'skos': .6})
        W.nowa('Kadłub', 'Listwa burty')
        t = np.linspace(-2050, konc, 160)
        _, n, _, _ = burta_g.ramka(t, np.full(160, .02))
        listwa(BARK(t) + n * 2, 9, 6, 'zloto', n, .9)
        W.nowa('Kadłub', 'Dno lancy')
        poszycie(burta_d, [0, .34, .67, 1], u=(-2060, konc), detal=.45, brzeg_u=(1, 0), **{**BL, 'dl': (130, 270), 'skos': -.4})
        W.nowa('Kadłub', 'Stępka lancy')
        poszycie(dno, [0, .5, 1], u=(-2060, konc), detal=.4, brzeg_v=(1, 0), brzeg_u=(1, 0), **{**BL, 'dl': (130, 270), 'skos': -.4})
        # pas maszynowni i okien wzdłuż całej burty
        W.nowa('Systemy', 'Pas lancy')
        lam = 'lampa_c'
        galeria(PAS_G, PAS_D, 680, 1760, dl=58, gl=24, lampa=lam)
        galeria(PAS_G, PAS_D, 2150, 2470, dl=46, gl=18, typy=['okna', 'zebra', 'okna', 'rury'])
        W.nowa('Systemy', 'Pas lancy w dolinie')
        galeria(PAS_G, PAS_D, X_DOL[0] - 30, 672, dl=58, gl=24, typy=['okna', 'rury', 'zebra', 'okna', 'sprzet'])
        W.nowa('Systemy', 'Pas lancy rufa')
        galeria(PAS_G, PAS_D, -2050, X_DOL[0] - 40, dl=58, gl=24, typy=['okna', 'sprzet', 'okna', 'rury', 'zebra'])
        W.nowa('Systemy', 'Rdzeń lancy')
        x = np.linspace(-2060, konc, 120)
        A, B = Krzywa(PAS_G(x) - (0, 28, -4) * np.ones((120, 3)), x), Krzywa(PAS_D(x) - (0, 28, 4) * np.ones((120, 3)), x)
        podklad(pas(A, B, 0, 1, (x[0], x[-1])), 'wnetrze', 0, 120, 2)
        dziob()
    W.obie(strona)
    with W.srodek():
        W.nowa('Kadłub', 'Grzbiet lancy')
        t = np.linspace(700, konc, 120)
        p, n, _, _ = poklad_g.ramka(t, np.full(120, .0))
        listwa(p * (1, 0, 1) + (0, 0, 1.5), np.interp(t, [700, 2100, konc], [12, 10, 4]), np.interp(t, [700, 2300, konc], [9, 9, 5]), 'zloto', (0, 0, 1), 1.2)
        W.nowa('Kadłub', 'Listwa stępki')
        t = np.linspace(-2050, konc, 160)
        listwa(STEPKA(t) + (0, 0, 2), 22, 14, 'popiel', (0, 0, -1), 2.4)
        listwa(STEPKA(t[8:-6]) - (0, 0, 11.5), 8, 4.4, 'zloto', (0, 0, -1), 1.0)
        czub()
        W.nowa('Systemy', 'Ściana rufowa')
        P = []
        for q in (-2085.0, -2068.0, -2020.0):
            g = [k(np.array(q)) for k in (GRZBIET, BARK, PAS_G, PAS_D, OBLO, STEPKA)]
            g = [p - np.array([0, min(10, p[1]), 10 * np.sign(p[2])]) for p in g]
            P.append(g + [p * (1, -1, 1) for p in g[-2:0:-1]])
        loft(np.array(P), 'grafit', False)
