"""Rufa: cztery wysokie szczeliny dysz w pancernych ramach, ściana maszynowni i pokład rufowy za cytadelą."""
import math

import numpy as np

import warsztat as W
from ol_linie import BRK, GRZ, KAN, KANAL, KIL, OBL, ROW_D, ROW_G, RUFA, SZCZELINY, przy
from ol_warsztat import BL, Krzywa, lampki, loft, pas, podklad, poszycie, rama_na, sciany, zaluzja
from warsztat import los

SZYNY = (KAN, GRZ, BRK, ROW_G, ROW_D, OBL, KIL)


def obrys(a, b, r, n=7):
    """Zaokrąglony prostokąt (y, z) o połowach a x b, promień naroża r."""
    w = []
    for i, (sy, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(n):
            k = (i + j / (n - 1)) * math.tau / 4
            w.append((sy * (a - r) + r * math.cos(k), sz * (b - r) + r * math.sin(k)))
    return np.array(w)


def szczelina(o, a, b, r, L):
    """Dysza ARES: gruba rama o zaokrąglonych rogach, w głębi schodki żaru i pionowy rdzeń."""
    x, y, z = o
    n = (7, 5, 3, 2)[W.POZIOM]

    def pier(dx, da, rr=None):
        q = obrys(a + da, b + da, max(4, (rr or r) + da), n)
        return np.c_[np.full(len(q), x + dx), q[:, 0] + y, q[:, 1] + z]
    kol = [(30, 26), (-36, 30), (-44, 22), (-L * .52, 22), (-L * .56, 31), (-L * .80, 31), (-L * .84, 24), (-L, 18), (-L, 2)]
    if W.POZIOM > 1:
        kol = [(30, 28), (-L, 22), (-L, 2)]
    loft(np.array([pier(*k) for k in kol]), 'stal', False, (False, False))
    loft(np.array([pier(*k) for k in ((-L, 2), (-L * .82, -5), (-L * .82, -9))]), 'grafit', False, (False, False))
    if W.POZIOM > 1:
        sciany(pier(-L * .8, -4), 'dysza', (-1, 0, 0))
        return
    loft(np.array([pier(*k) for k in ((-L * .82, -9), (-L * .60, -13), (-L * .60, -20))]), 'ciemny', False, (False, False))
    loft(np.array([pier(-L * .605, -13.5), pier(-L * .605, -19)]), 'lod', False, (False, False))
    loft(np.array([pier(*k) for k in ((-L * .60, -20), (-L * .36, -26))]), 'grafit', False, (False, False))
    sciany(pier(-L * .36, -26), 'dysza', (-1, 0, 0))
    for t in np.linspace(-.72, .72, 5):                      # poprzeczne kierownice strugi
        W.belka((x - L * .50, y - a + 18, z + t * b), (x - L * .50, y + a - 18, z + t * b), L * .22, 7, 'stal')
    for s in (-1, 1):
        for t in np.linspace(-.8, .8, 7):
            W.belka((x - 40, y + s * (a + 25), z + t * (b - 6)), (x - L * .50, y + s * (a + 25), z + t * (b - 6)), 13, 9, 'pancerz', (0, s, 0))


def sciana_rufowa():
    P = np.array([przy(k, RUFA) for k in SZYNY])
    c = np.array([RUFA, 250.0, 0.0])
    d = (P - c) * (0, 1, 1)
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    W.nowa('Kadłub', 'Rama rufy')
    # otwarty kształt od kanału do kanału: gruba krawędź wokół całej rufy
    Q = []
    for dx, r in (((40, 15), (-34, 15), (-34, -20), (-6, -26)) if W.POZIOM else ((44, 4), (36, 15), (-26, 15), (-34, 7), (-34, -20), (-6, -26))):
        K = P + d * r + (dx, 0, 0)
        K[0, 1], K[-1, 1] = 0, 0
        K[0, 2], K[-1, 2] = P[0, 2] + r, P[-1, 2] - r
        Q.append(np.concatenate([K, np.array([[RUFA + dx, 0, .5 * (K[0, 2] + K[-1, 2])]])]))
    for i in range(7):
        for A, B in zip(Q, Q[1:]):
            sciany([A[i], A[i + 1], B[i + 1], B[i]] if i < 6 else [A[6], A[7], B[7], B[6]], 'szary', tuple(d[min(i, 6)] + (-.3 if B is Q[-1] else 0, 0, 0)))
    W.nowa('Systemy', 'Ściana rufowa')
    sciany(np.concatenate([P * (1, 1, 1), [[RUFA, 0, P[-1, 2]], [RUFA, 0, P[0, 2]]]]) + (-4, 0, 0), 'wnetrze', (-1, 0, 0))
    if W.POZIOM > 1:
        return
    # maszynownia widoczna między ramami dysz: skrzynie, rury, światła
    M0 = lambda y, z: rama_na(np.array([RUFA - 5, y, z]), (0, -1, 0), (-1, 0, 0))
    for y, z, w, h in ((208, 30, 40, 250), (208, -132, 40, 60), (416, 36, 44, 130), (410, -60, 50, 50), (300, 178, 150, 34), (112, 214, 150, 30), (300, -172, 120, 26), (18, 14, 18, 330)):
        with W.uklad(M0(y, z)):
            W.pud(0, 0, -2, 14, w, h, 'ciemny', 1.4, 4)
            W.pud(0, 0, 13, 20, w * .7, h * .86, 'pancerz' if los.random() < .5 else 'grafit', 1.2, 3)
            for k in range(int(h / 26)):
                W.pud(0, -h / 2 + 18 + 26 * k, 19.6, 22, w * .5, 5, 'stal', .5, 1)
    for y in (196, 220):
        W.walec((RUFA - 30, y, -160), (RUFA - 30, y, 170), 5, 'rdza' if y > 200 else 'tytan', 12)
    for y, z, m in ((208, 172, 'led'), (416, 116, 'bialy'), (112, 236, 'led'), (300, 200, 'bialy')):
        lampki(rama_na(np.array([RUFA - 26, y, z]), (0, -1, 0), (-1, 0, 0)), 4, m)


def poklad_rufowy():
    """Między cytadelą a rufą i od cytadeli po komorę strzałową: zakryty kanał."""
    W.nowa('Kadłub', 'Pokład rufowy')
    x = np.linspace(RUFA + 20, KANAL[0] - 250, 60)
    A = KAN(x)
    S = pas(Krzywa(np.c_[x, 0 * x, A[:, 2] + 10], x), Krzywa(np.c_[x, A[:, 1] - 4, A[:, 2] + 4], x), 0, 1, (x[0], x[-1]))
    podklad(S, 'szew', -2, 40, 2)
    poszycie(S, [0, 1], detal=.5, mat='pancerz', brzeg_v=(0, 1), brzeg_u=(1, 1), **{**BL, 'podklad_mat': None})
    if W.POZIOM > 1:
        return
    for i, t in enumerate((RUFA + 90, RUFA + 150)):
        zaluzja(S.macierz(np.array(t), np.array(.52), 5), 44, 62, 4)


def zbuduj():
    def strona():
        sciana_rufowa()
        for i, (o, a, b, r, L) in enumerate(SZCZELINY):
            W.nowa('Napęd', f'Dysza główna {i + 1}', (o[0] - L, o[1], o[2]))
            szczelina(o, a, b, r, L)
        poklad_rufowy()
    W.obie(strona)
