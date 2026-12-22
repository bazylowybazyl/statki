"""Kadłub środkowy: grzbiet, stępka jak mostek ptaka i dziób-głowa z wizjerem między skrzydłami."""
import numpy as np

import warsztat as W
from galerie import galeria
from linie import BARK, GRZBIET, OBLO, PAS_D, PAS_G, STEPKA, XK
from powierzchnie import grot, listwa, loft, luski, pas, plyta, podklad, poszycie

ROW = (-190.0, 208.0)           # odsłonięta dolina reaktora
MASKA = -272.0                  # stąd do doliny biegnie jedna gładka tafla z godłem


def cofnij(k, d):
    return lambda u: k(u) - np.array([0, d, 0])


def strzalka(x, w=34.0):
    """Krawędź doliny równoległa do żeber: środek wysunięty ku dziobowi o w."""
    return lambda t: x + w * (1 - np.asarray(t) ** 1.35)


def dziob():
    """Głowa: jedna ostra tafla na stronę, wizjer z ciemnego szkła, mosiężny grzbiet."""
    u0, u1 = ROW[1], XK[1] - 3
    W.nowa('Kadłub', 'Dziób')
    S = pas(GRZBIET, BARK, 3, 1, XK)
    grot(S, u0 + 48, lambda t: strzalka(u0 - 2)(.5 * np.asarray(t)), 0, .5, 1.9, 7, e=1.5, brzeg=(0, 0, 1, 0))
    grot(S, u0 + 48, lambda t: strzalka(u0 - 2)(.5 + .5 * np.asarray(t)), .5, 1, 1.9, 7, e=1.5, brzeg=(0, 0, 0, 1))
    poszycie(S, [0, .5, 1], u=(u0 + 48, 392), dl=(46, 80), skos=.6, detal=.7, brzeg_v=(0, 1), brzeg_u=(0, 0))
    poszycie(S, [0, .30], u=(392, 488), dl=(60, 90), skos=.6, detal=0, brzeg_v=(0, 0), brzeg_u=(0, 0), podklad_mat=None)
    poszycie(S, [.74, 1], u=(392, 488), dl=(60, 90), skos=.6, detal=0, brzeg_v=(0, 1), brzeg_u=(0, 0), podklad_mat=None)
    poszycie(S, [0, 1], u=(488, u1), dl=(70, 110), skos=.6, detal=0, brzeg_v=(0, 1), brzeg_u=(0, 1), podklad_mat=None)
    podklad(S, 'szew', -1.2, 24, 4, (390, u1))
    poszycie(pas(BARK, PAS_G, 1, 1, XK), [0, 1], u=(120, u1), dl=(56, 100), skos=.6, detal=.1)
    W.nowa('Nadbudówka', 'Wizjer dziobu')
    plyta(S, lambda t: 398 + 26 * t, lambda t: 482 - 22 * (1 - t), .33, .71, .9, .2, 3, 'szklo', 0, 12)
    for v in (.36, .68):
        plyta(S, lambda t, v=v: 408 + 26 * v, 470, v - .022, v + .022, 1.4, .1, 2, 'okno_c', 0, 14)
    t = np.linspace(u0 + 36, u1 - 2, 40)
    W.nowa('Kadłub', 'Grzbiet dziobu')
    listwa(GRZBIET(t) + np.array([0, 0, .6]), np.linspace(5, 1.4, 40), 3.0, 'zloto')


def zbuduj():
    def strona():
        W.nowa('Kadłub', 'Grzbiet')
        S = pas(GRZBIET, BARK, 5, 1, XK)
        poszycie(S, [0, .45, 1], u=(-702, MASKA), dl=(52, 104), skos=.5, detal=.7, brzeg_v=(0, 1), brzeg_u=(1, 0))
        grot(S, MASKA, strzalka(ROW[0]), 0, 1, 2.6, 7, e=1.6, brzeg=(0, 0, 1, 1))
        luski(S, [0, .45, 1], -32, 3.0, 5, u0=-692, u1=-701, e=1.6)
        dziob()
        W.nowa('Kadłub', 'Dno')
        poszycie(pas(PAS_D, OBLO, 6, 1, XK), [0, .5, 1], u=(-705, 587), dl=(64, 128), skos=-.4, detal=.55)
        W.nowa('Kadłub', 'Stępka')
        poszycie(pas(OBLO, STEPKA, 4, 1, XK), [0, 1], u=(-705, 587), dl=(60, 124), skos=-.4, detal=.5, brzeg_v=(1, 0))
        W.nowa('Systemy', 'Pas dziobu')
        galeria(PAS_G, PAS_D, 172, 560, dl=26, gl=5, lampa='lampa_z' if W._strona[-1] < 0 else 'lampa_c')
        W.nowa('Systemy', 'Rdzeń kadłuba')
        S = pas(cofnij(PAS_G, 8), cofnij(PAS_D, 8), 0, 1, XK)
        podklad(S, 'wnetrze', 0, 80, 2)
    W.obie(strona)
    with W.srodek():
        W.nowa('Kadłub', 'Listwa stępki')
        t = np.linspace(-690, 575, 90)
        listwa(STEPKA(t) + np.array([0, 0, 1]), 7, 5, 'popiel', (0, 0, -1), .8)
        W.nowa('Kadłub', 'Czub dziobu')
        P = []
        for q, r in ((566, 1.4), (576, 1.5), (587, 1.2)):
            g = [k(np.array(float(q))) for k in (GRZBIET, BARK, PAS_G, PAS_D, OBLO, STEPKA)]
            sr = np.array([q, 0, -25.0])
            g = [p + (p - sr) / max(np.linalg.norm(p - sr), 1e-3) * r for p in g]
            P.append(g + [p * (1, -1, 1) for p in g[-2:0:-1]])
        P.append([np.array([606.0, 0, -26]) + (p - np.array([587.0, 0, -25])) * .12 for p in P[-1]])
        loft(np.array(P), 'zloto', True)
        W.walec((604, 0, -26), (650, 0, -26), .9, 'stal', 8, .25)
        W.nowa('Systemy', 'Ściana rufowa')
        x = np.array([-712.0, -706.0, -690.0])
        P = []
        for q in x:
            g = [k(np.array(q)) for k in (GRZBIET, BARK, PAS_G, PAS_D, OBLO, STEPKA)]
            g = [p - np.array([0, min(4, p[1]), 4 * np.sign(p[2])]) for p in g]
            P.append(g + [p * (1, -1, 1) for p in g[-2:0:-1]])
        loft(np.array(P), 'grafit', False)
