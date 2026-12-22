"""Kadłub od talii po ostrza dziobu: górny pancerz z ostrą linią ramienia, burta z odcinkami okien, dno i ściany rozcięcia."""
import numpy as np

import warsztat as W
from ns_blacha import drobnica, poszycie, uskok
from ns_galerie import galeria
from ns_linie import K1, K2, K3, K4, K5, K6, XO, bok, poklad, spod, stepka
from powierzchnie import Krzywa, listwa, loft, pas, szyna

UW = lambda v: 113.0 - 6.5 * np.asarray(v, float)           # uskok pancerza na ostrzu: v 0..1 pokład, 1..2 burta
XC = 137.0                                                  # stąd pełny czub ostrza
OKNA = ((-50, -16), (8, 46), (68, 100))                     # odcinki okien w burcie; reszta pasa to pancerz


def rynna():
    """Rynna między pancerzem a stalowym pokładem: przewody mocy od reaktora ku dziobowi i ku biodrom."""
    W.nowa('Systemy', 'Przewody pokładu')
    for a, b, tory in ((-60, -4, ((2.6, 1.0, .62, 'miedz'), (3.9, .7, .45, 'stal'))), (-2, 50, ((2.4, .9, .55, 'miedz'), (3.5, .7, .42, 'stal')))):
        x = np.linspace(a, b, 12)
        for dy, dz, r, m in tory:
            P = K1(x) + (0, dy, dz + 1.6)
            W.rura([tuple(p) for p in P], r, m, 8, 0)
            if W.POZIOM < 2:
                for q in np.linspace(a + 4, b - 4, max(3, int((b - a) / 9))):
                    p = K1(np.array(q)) + (0, dy, dz + 1.6)
                    W.pud(p[0], p[1], p[2] - r - .5, p[2] + r * .5, 1.0, r * 3.0, 'tytan', .08)


def lampy_burty():
    return 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'


def v_pasa(x):
    """Wewnętrzna krawędź jasnego pasa pancerza: biegnie przez talię i przy rozcięciu schodzi klinem do ostrza."""
    return np.interp(np.asarray(x, float), [-70, 30, 44, 56, 64, 70], [.46, .46, .40, .22, .03, 0])


def wierzch():
    # ciemny pokład między pasami
    W.nowa('Kadłub', 'Stalowy pokład')
    poszycie(poklad, (0, v_pasa), u=(-66, 60), mat='popiel_c', dl=(13, 24), skos=.3, detal=.30, ramki=.30, h=(.5, .8), d=1.0, brzeg_u=(1, 1), brzeg_v=(1, 0))
    W.nowa('Systemy', 'Osprzęt stalowego pokładu')
    drobnica(poklad, (-40, 40), (.24, .40), 18)
    # jasny pas: grubszy pancerz, od biodra po uskok na ostrzu
    W.nowa('Kadłub', 'Pas pancerza')
    gr = dict(h=(1.5, 1.9), d=1.7, ramki=.36, detal=.30, nity=True)
    sr = lambda x: .5 * (v_pasa(x) + 1)
    for x0, x1, dl in ((-66, -8, (13, 23)), (-8, 100, (26, 46))):          # w talii burta jest wklęsła: krótsze płyty
        poszycie(poklad, (v_pasa, sr, 1), u=(x0, x1), dl=dl, skos=.30, brzeg_u=(1, 0), **gr)
        poszycie(bok, (0, .5, 1), u=(x0, x1), dl=dl, skos=.30, brzeg_u=(1, 0), **gr)
    x = np.linspace(-62, 68, 80)
    p, n, _, _ = poklad.ramka(x, v_pasa(x))
    listwa(p + n * 1.45, .8, .65, 'zloto', n, .12)
    for S, dv in ((poklad, 0), (bok, 1)):
        for a, c in ((0, .5), (.5, 1)):
            uskok(S, 100, lambda t, a=a, c=c, dv=dv: UW(dv + a + (c - a) * np.asarray(t)), a, c, 1.75, 1.8, brzeg=(0, 0, a == 0, c == 1))
    W.nowa('Kadłub', 'Ostrze')
    cien = dict(h=(.6, .85), d=1.0, dl=(22, 34), skos=.3, detal=0, brzeg_u=(1, 0))
    poszycie(poklad, (0, 1), u=(104, XC), **cien)
    poszycie(bok, (0, 1), u=(96, XC), **cien)
    W.nowa('Kadłub', 'Linia ramienia')
    x = np.linspace(-62, XC, 90)
    listwa(K2(x) + (0, 0, 1.0), .7, .95, 'kosc_j', (0, .45, .9), .15)
    W.nowa('Kadłub', 'Krawędź burty')
    x = np.linspace(-64, XC, 90)
    listwa(K3(x) + (0, .1, .1), 1.1, 1.0, 'zloto', (0, .5, .86), .15)
    listwa(K4(x) + (0, .1, -.1), 1.3, .9, 'kosc_c', (0, .5, -.86), .15)


def czub():
    """Jasny czub ostrza z cienką złotą obręczą."""
    W.nowa('Kadłub', 'Czub ostrza')
    R = []
    for x, r in ((XC - 2.0, 1.25), (XC, 1.35), (142, 1.3), (147, 1.2), (152, 1.05), (156, .85), (160, .55)):
        q = np.array(float(x))
        g = [K1(q), .5 * (K1(q) + K2(q)), K2(q), .5 * (K2(q) + K3(q)), K3(q), K4(q), .5 * (K4(q) + K5(q)), K5(q), K6(q)]
        c = np.mean(g, axis=0)
        R.append([p + (p - c) / max(np.linalg.norm(p - c), 1e-3) * r for p in g])
    c = np.mean(R[-1], axis=0)
    R.append([np.array([164.0, c[1] + .1, c[2] - .5]) + (p - c) * .04 for p in R[-1]])
    loft(np.array(R[1:]), 'kosc_j', True)
    W.nowa('Kadłub', 'Obręcz ostrza')
    o = np.array(R[1])
    c = o.mean(0)
    loft(np.array([(o - c) * f + c + (dx, 0, 0) for dx, f in ((-.7, 1.0), (-.6, 1.09), (.2, 1.09), (.3, 1.0))]), 'zloto', False)


def burta():
    """Pas między górnym a dolnym pancerzem: krótkie odcinki okien, między nimi cofnięte płyty."""
    W.nowa('Systemy', 'Okna burty')
    for a, b in OKNA:
        galeria(K3, K4, a, b, dl=10.5, gl=4.0, cof=1.0, lampa=lampy_burty())
    W.nowa('Kadłub', 'Pancerz burty')
    x = np.linspace(-66, XC, 80)
    S = pas(szyna([(*p[:1], p[1] - .9, p[2]) for p in K3(x)]), szyna([(*p[:1], p[1] - .9, p[2]) for p in K4(x)]), 0, 1, (-66, XC))
    kon = [-66] + [q for p in OKNA for q in p] + [XC]
    for a, b in zip(kon[::2], kon[1::2]):
        if b - a > 3:
            poszycie(S, (0, 1), u=(a, b), dl=(14, 26), skos=.6, mat='kosc_c', detal=0, h=(.5, .7), brzeg_u=(1, 1), pod_nv=2)
            for q in (a, b):
                if q not in (kon[0], kon[-1]):
                    p, g = S.p(np.array(float(q)), np.array(0.0)), S.p(np.array(float(q)), np.array(1.0))
                    listwa(np.array([g + (0, .3, -.3), .5 * (g + p) + (0, .3, 0), p + (0, .3, .3)]), 1.5, 1.2, 'popiel', (0, 1, 0), .15)


def dno():
    W.nowa('Kadłub', 'Dno')
    poszycie(spod, (0, .26, .52, .76, 1), u=(-66, 66), dl=(22, 40), skos=-.35, detal=.30, ramki=.34, h=(.8, 1.2), d=1.4, brzeg_u=(1, 0))
    poszycie(spod, (0, .52, 1), u=(66, XC), dl=(26, 44), skos=-.35, detal=.10, h=(.7, 1.0), d=1.0, brzeg_u=(0, 1))


def pas_stepki():
    W.nowa('Kadłub', 'Pas stępki')
    poszycie(stepka, (0, 1), dl=(15, 26), skos=.35, mat='kosc_c', detal=.3, ramki=.3, h=(.7, 1.0), d=1.2, brzeg_v=(0, 1))


def rozciecie():
    """Wewnętrzna ściana ostrza: dwa piętra maszynowni, światło pod krawędzią pokładu. Na końcu rozcięcia pionowa stewa."""
    W.nowa('Systemy', 'Ściana rozcięcia')
    x = np.linspace(XO, XC, 50)
    A, B = K1(x), K6(x)
    q = lambda k: Krzywa(A + (B - A) * k + (0, 1.2, 0), x)
    galeria(q(.07), q(.46), XO + 5, 130, zewn=(0, -1, 0), dl=10.5, gl=3.2, lampa=lampy_burty(), typy=['okna', 'rury', 'okna', 'sprzet', 'zebra'])
    galeria(q(.55), q(.93), XO + 5, 124, zewn=(0, -1, 0), dl=12.5, gl=3.2, typy=['sprzet', 'zebra', 'okna', 'rury'])
    W.nowa('Kadłub', 'Półka rozcięcia')
    t = np.linspace(XO + 1, XC, 50)
    listwa(q(.505)(t) + (0, -.2, -.6), np.interp(t, [XO, 90, XC], [2.6, 2.2, 1.0]), 1.2, 'popiel', (0, 0, 1), .2)
    listwa(K1(t) + (0, .5, -.9), 1.6, 1.7, 'kosc_j', (0, 0, 1), .2)
    listwa(K1(t) + (0, 1.3, -1.5), .45, .7, 'okno_c', (0, -1, 0), .05)
    listwa(K6(t) + (0, .6, .5), 1.6, 1.2, 'kosc_c', (0, 0, -1), .2)
    W.nowa('Kadłub', 'Stewa')
    z = np.linspace(-20.8, 15.2, 12)
    listwa(np.c_[0 * z + XO + 1.4, 0 * z + .2, z], 2.6, 2.2, 'kosc_j', (1, 0, 0), .5)
    listwa(np.c_[0 * z + XO + 3.4, 0 * z + .1, z], .6, .5, 'zloto', (1, 0, 0), .1)


def zbuduj():
    def strona():
        wierzch()
        czub()
        burta()
        dno()
        pas_stepki()
        rozciecie()
        rynna()
        W.nowa('Systemy', 'Rdzeń kadłuba')
        x = np.linspace(-80, XO + 1, 24)
        P = np.stack([K1(x) - (0, 0, 2.2), K2(x) - (0, 1.2, 2.4), K3(x) - (0, 6.8, .6), K4(x) + (0, -6.8, .6), K5(x) + (0, -1.4, 2.2),
                      np.c_[x, 0 * x, K6(x)[:, 2] + 2.4], np.c_[x, 0 * x, np.interp(x, [-80, -40, -36, -2, 2, 63], [14, 14, -2, -2, 14, 12])]], 1)
        P[:, 0, 1] = np.maximum(P[:, 0, 1], .1)
        loft(P, 'wnetrze', False)
    W.obie(strona)
    with W.srodek():
        W.nowa('Kadłub', 'Linia stępki')
        t = np.linspace(-108, XO - 1, 60)
        z = np.interp(t, [-124, -96, -66, -42], [-19.6, -25.6, -28.0, -28.7])
        z = np.where(t < -50, z, K6(t)[:, 2])
        listwa(np.c_[t, 0 * t, z - .7], np.interp(t, [-108, -90, 40, XO], [.7, 1.8, 1.8, .7]), 1.0, 'zloto', (0, 0, -1), .2)
