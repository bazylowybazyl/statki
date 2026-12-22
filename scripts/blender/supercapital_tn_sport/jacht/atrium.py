"""Atrium bioder: szklana ściana na pełną wysokość w zatoce między błotnikiem a biodrem, twarzą ku dziobowi, i opływowy ogon błotnika."""
import math

import numpy as np

import warsztat as W
from burty import Poklad
from kanaly import POZIOMY, rzad
from powierzchnie import jedn, listwa, loft, pas, szyna
from rzeczy import czlowiek
from warsztat import los, nowa, obie

X0, X1 = -148.0, -44.0
XA = [-148, -130, -110, -90, -72, -58, -44]
DOL = szyna(list(zip(XA, [147.5, 155, 163.5, 171, 176.5, 178.5, 178], [-36.0] * 7)))
GORA = szyna(list(zip(XA, [148.5, 156, 165, 173, 178.5, 180, 179.5], [49, 51, 51, 49, 43, 33, 22])))
S = pas(DOL, GORA, 0, 1, (X0, X1))
GL = 13.0


def fasada():
    nowa('nadbudówka', 'Atrium')
    P = []
    for i in range(6):
        p = Poklad(S, X0 + 1, -80, POZIOMY[i], POZIOMY[i + 1], n=70, hmin=5)
        p.bryla(GL, 'drewno_j' if i % 2 else 'kamien', strop=True, szklo='szyba')
        for s in np.arange(15, p.L - 6, 15.0):
            p.szczeblina(s, .6)
        P.append(p)
    # cokół między dnem kanału a pierwszym pokładem
    x = np.linspace(X0, X1, 24)
    a = DOL(x)
    loft(np.stack([a + (0, 0, -5), a + (0, 0, 5.4), a + (0, 2.2, 5.4), a + (0, 2.2, -5)], 1), 'popiel')
    # daszek od szkła pod ostrze biodra
    x = np.linspace(-92, X1 + 1, 20)
    g = GORA(x)
    k = np.interp(x, [-92, -70, X1], [18, 17, 16.5])
    loft(np.stack([g + np.c_[0 * x, 0 * x - 1.2, 0 * x + 1.5], g + np.c_[0 * x, k, 0 * x + 3.6], g + np.c_[0 * x, k, 0 * x + .8], g + np.c_[0 * x, 0 * x - 1.2, 0 * x - 1.4]], 1), 'kosc')
    # koniec zatoki przy dziobowym ostrzu biodra
    q, r = DOL(np.array(X1)), GORA(np.array(X1))
    W.gran([(X1 - .4, q[1] - .6), (X1 + 1.2, q[1] - .6), (X1 + 1.2, q[1] + 9), (X1 - .4, q[1] + 9)], -38, r[2] + 1.2, 'kosc_j', 0)
    nowa('nadbudówka', 'Atrium okna')
    for i in range(6):
        rzad(S, -79, X1 - .6, POZIOMY[i], POZIOMY[i + 1], 3.6, 9.0, strop=True)
    nowa('wnętrza', 'Atrium wyposażenie')
    for p in P:
        p.salon(GL, 11.0, szprosy=500.0)
        for s in np.arange(5, p.L - 3, 7.0):
            if los.random() < .5:
                x, y, z, k = p.miejsce(s + los.uniform(-2, 2), 1.8)
                czlowiek(x, y, z, k - math.pi / 2 + los.uniform(-.5, .5))


def dno():
    """Posadzka zatoki łączy się z dnem kanału."""
    nowa('systemy', 'Dno zatoki')
    x = np.linspace(X0 - 4, X1 + 6, 30)
    b = DOL(np.clip(x, X0, X1))[:, 1] + 1.6
    a = np.interp(x, [-150, -80, -40], [132, 146, 143.5])
    loft(np.stack([np.c_[x, a, 0 * x - 42], np.c_[x, b, 0 * x - 42], np.c_[x, b, 0 * x - 36.05], np.c_[x, a, 0 * x - 36.05]], 1), 'grafit', False)
    x = np.linspace(X0 + 2, X1 - 4, 40)
    b = DOL(x)
    T = jedn(np.gradient(b, axis=0))
    n = np.c_[T[:, 1], -T[:, 0], 0 * x]
    n *= np.sign(-n[:, 1:2])
    listwa(b + n * 1.6 + (0, 0, .2), 1.0, .8, 'cieplo', (0, 0, 1), .1)


def ogon():
    """Łza domykająca tylny koniec błotnika."""
    nowa('kadłub', 'Ogon błotnika')
    P = np.array([(150, -36.5), (147, -14), (144.4, 3.2), (146.0, 7.0), (151.6, 8.8), (157.5, 3.9), (163.8, -6.3), (163, -15), (157, -36.5)])
    c = np.array([152.0, -36.5])
    Q = []
    for t in np.r_[0, np.linspace(.07, .92, 15), .97, 1.0]:
        f = math.sqrt(max(0.0, 1 - t ** 2.1))
        w = P - c
        w = np.c_[w[:, 0] * max(.02, f), w[:, 1] * (.30 + .70 * max(0, 1 - t ** 1.6)) * (1 if t < 1 else .98)]
        Q.append(np.c_[np.full(len(P), -80.6 - 46 * t), w[:, 0] + c[0] - 4.0 * t ** 1.5, w[:, 1] + c[1]])
    loft(np.array(Q), 'kosc')


def oslona():
    """Gładka osłona od końca atrium do dziobowego ostrza biodra: zakrywa czoła kabin."""
    nowa('kadłub', 'Osłona zatoki')
    x = np.linspace(X1 - .2, -12, 18)
    t = (x - x[0]) / (x[-1] - x[0])
    y = 178.6 + 9.0 * t ** 1.7
    zt = np.interp(t, [0, .5, 1], [24.4, 22.5, 18])
    zd = 0 * x - 13.0
    Q = np.stack([np.c_[x, y, zd], np.c_[x, y, zt - 5], np.c_[x, y + 1.6, zt - 1.6], np.c_[x, y + 5, zt], np.c_[x, 0 * x + 194, zt + 1.0], np.c_[x, 0 * x + 194, zt - 3], np.c_[x, 0 * x + 190, zt - 6], np.c_[x, 0 * x + 190, zd]], 1)
    loft(Q, 'kosc')
    listwa(np.c_[x, y, zt - 7.5][1:-3], .8, .5, 'cieplo', (0, -1, 0), .05)


def zbuduj():
    obie(oslona)
    obie(fasada)
    obie(dno)
    obie(ogon)
