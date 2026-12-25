"""Gondole na biodrach: skośny wlot z lamelami jak na pozostałych okrętach Marsa, pancerz z ciemnym rowem i okrągła dysza na rufie."""
import math
from contextlib import nullcontext

import numpy as np

import warsztat as W
from ol_linie import BECZKI, KOREKTORY, gondola
from ol_row import wneka
from ol_warsztat import BL, jedn, lampki, listwa, loft, na, pas, plyta, pod_spodem, podklad, poszycie, rama_na, sciany

G = gondola()
S = [pas(G[i], G[i + 1], 0, -1) for i in range(7)]           # 0 wierzch od wewnątrz, 1 stok, 2 bark, 3 rów, 4 spód skośny, 5 spód, 6 spód od wewnątrz
WL = np.array([k(np.array(0.0)) for k in G])                 # osiem naroży wlotu
RU = np.array([k(np.array(1.0)) for k in G])
_a = np.c_[np.ones(8), WL[:, 1:]]
PLASZ = np.linalg.lstsq(_a, WL[:, 0], rcond=None)[0]         # płaszczyzna wlotu: x = a + b y + c z
OBRECZE = (.36, .70)                                         # dwie wręgi gondoli
xw = lambda y, z: PLASZ[0] + PLASZ[1] * y + PLASZ[2] * z


def pancerz():
    w = {**BL, 'podklad_mat': None}
    for i, (n, mat, det) in enumerate((('wierzch', 'jasny', .5), ('stok', 'szary', .55), ('bark', 'pancerz', .45), (None,) * 3, ('spód skośny', 'pancerz', .6), ('spód', 'ciemny', .6), ('spód wewnętrzny', 'ciemny', .5))):
        if n is None:
            continue
        W.nowa('Kadłub', 'Gondola ' + n)
        podklad(S[i], 'szew', -1.5, 40, 4, (.012, .995))
        with pod_spodem() if i > 3 else nullcontext():
            poszycie(S[i], [.04, .52, .96] if i in (0, 1, 4) else [.04, .96], u=(.03, .985), detal=det, brzeg_v=(1, 1), brzeg_u=(1, 1), mat=mat, **{**w, 'h': (7, 11) if i in (0, 1, 2) else BL['h']})
    W.nowa('Kadłub', 'Gondola krawędzie')
    t = np.linspace(.03, .985, 90)
    for i, v, m in ((2, .97, 'jasny'), (4, .03, 'szary')):
        p, n, _, _ = S[i].ramka(t, np.full(90, v))
        listwa(p - n * 5, 16, 16, m, n, 2.2)
    for u in OBRECZE:                                     # dwie obręcze jak wręgi kadłuba
        W.nowa('Kadłub', f'Gondola obręcz {int(u * 100)}')
        for i in (0, 1, 2, 4, 5):
            plyta(S[i], u - .026, u + .026, 0, 1, 15, 1.6, 12, 'szary' if i != 1 else 'jasny', 0, 60, (1, 1, 1, 1))
            if W.POZIOM < 2 and i in (1, 2, 4):
                lampki(na(S[i], u, .5, 15, np.pi / 2), 4, 'led')
    W.nowa('Systemy', 'Gondola rów')
    wneka(G[3], G[4], .035, .97, (0, 1, 0), 62, 34)


def wlot():
    """Rama z jasnego pancerza, za nią głęboki kanał z pionowymi lamelami."""
    W.nowa('Kadłub', 'Gondola rama wlotu')
    sr = WL.mean(0)
    kier = jedn(np.array([1.0, -PLASZ[1], -PLASZ[2]]))
    d = WL - sr
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    P = np.array([(xw(y, z), y, z) for _, y, z in WL])
    ex = np.array([1.0, 0, 0])                               # rama biegnie wzdłuż gondoli, choć jej czoło jest ścięte
    pier = [P - ex * 74 + d * 1, P - ex * 52 + d * 13, P + ex * 6 + d * 13, P + ex * 13 + d * 5, P + ex * 13 - d * 22, P - ex * 4 - d * 29, P - ex * 120 - d * 34]
    if W.POZIOM:
        pier = [P - ex * 66 + d * 13, P + ex * 12 + d * 13, P + ex * 12 - d * 24, P - ex * 120 - d * 34]
    loft(np.array(pier), 'jasny', False, (False, False))
    W.nowa('Systemy', 'Gondola wnętrze wlotu')
    Q = P - ex * 118 - d * 36
    sciany(Q, 'wnetrze', kier)
    R = P - d * 32                                           # światło wlotu: tu mieszczą się lamele
    y0, y1 = 606.0, R[:, 1].max()                            # bliżej osi wlot chowa się w kadłubie

    def zakres(y):
        z = []
        for a, b in zip(R, np.roll(R, -1, 0)):
            if (a[1] - y) * (b[1] - y) <= 0 and abs(a[1] - b[1]) > 1e-6:
                z.append(a[2] + (b[2] - a[2]) * (y - a[1]) / (b[1] - a[1]))
        return min(z), max(z)
    n = 8 if W.POZIOM < 2 else 5
    for i in range(n):
        y = y0 + (y1 - y0) * (i + .5) / n
        a, b = zakres(y)
        w = 16.0
        P0 = np.array([[xw(y, z) + u, y + v, z] for z in (a - 4, b + 4) for u, v in ((-10, -3), (-10, 3), (-92, 3 + w), (-92, -3 + w))])
        loft(P0.reshape(2, 4, 3), 'stal' if i % 2 else 'tytan', False)
    if W.POZIOM < 2:
        ob = [q for q in (P - d * 46 + (2, 0, 0)) if q[1] > 600]     # wewnętrzna rama trzyma lamele, jak na mniejszych okrętach
        ob = [np.array([xw(640, ob[0][2]) + 2, 640, ob[0][2]]), *ob, np.array([xw(640, ob[-1][2]) + 2, 640, ob[-1][2]])]
        for A, B in zip(ob, ob[1:]):
            k = jedn(B - A) * 3.5
            W.walec(tuple(A - k), tuple(B + k), 5.6, 'jasny', 12)
        W.nowa('Systemy', 'Gondola światła wlotu')
        for i, m in ((1, 'led'), (2, 'bialy'), (4, 'led')):
            a, b = P[i] - d[i] * 11, P[(i + 1) % 8] - d[(i + 1) % 8] * 11
            lampki(rama_na((a + b) / 2 + ex * 13, b - a, kier), 5, m)


def dysza(o, r, L):
    """Beczka dyszy z grubymi żebrami, jak na pancerniku Marsa: ciemna korona, w środku lodowy błękit."""
    x, y, z = o
    os_ = (-1, 0, 0)
    if W.POZIOM > 1:
        W.obrot(o, os_, [(0, r * .92), (L * .25, r), (L * .8, r), (L, r * .92)], 'stal', 32, zamknij=False)
        W.obrot((x - L, y, z), os_, [(0, r * .92), (0, r * .80), (-L * .3, r * .7)], 'grafit', 32, zamknij=False)
        W.obrot((x - L * .72, y, z), os_, [(0, 0), (0, r * .72)], 'dysza', 32, zamknij=False)
        return
    W.obrot(o, os_, [(0, r * .86), (14, r * .96), (L * .22, r * .98), (L * .22, r * 1.05), (L * .32, r * 1.05), (L * .34, r * .97), (L * .74, r * .97), (L * .76, r * 1.03), (L * .92, r * 1.03), (L * .95, r * .98), (L, r * .94)], 'stal', 64, False, zamknij=False)
    for i in range(24):
        a = math.tau * i / 24
        c, s = math.cos(a), math.sin(a)
        W.belka((x - L * .33, y + c * r * .985, z + s * r * .985), (x - L * .75, y + c * r * .985, z + s * r * .985), 19, 13, 'grafit', (0, c, s))
        W.belka((x - L * .40, y + c * r * 1.045, z + s * r * 1.045), (x - L * .68, y + c * r * 1.045, z + s * r * 1.045), 9, 5, 'ciemny', (0, c, s))
    W.obrot((x - L * .95, y, z), os_, [(0, r * 1.0), (0, r * 1.03), (6, r * 1.03), (6, r * .99)], 'nikiel', 64, False, zamknij=False)
    W.obrot((x - L, y, z), os_, [(0, r * .94), (3, r * .92), (3, r * .82), (-L * .12, r * .77), (-L * .40, r * .60)], 'grafit', 64, zamknij=False)
    W.obrot((x - L * .62, y, z), os_, [(0, 0), (0, r * .62)], 'dysza', 48, zamknij=False)
    W.obrot((x - L * .63, y, z), os_, [(0, r * .26), (10, r * .24), (30, r * .12), (34, 0)], 'grafit', 32, zamknij=False)
    for i in range(18):
        a = math.tau * (i + .5) / 18
        c, s = math.cos(a), math.sin(a)
        W.belka((x - L * .64, y + c * r * .635, z + s * r * .635), (x - L * .97, y + c * r * .80, z + s * r * .80), 5, 6, 'lod', (0, c, s))


def rufa():
    W.nowa('Kadłub', 'Gondola ściana rufowa')
    sr = RU.mean(0)
    d = jedn((RU - sr) * (0, 1, 1))
    Q = [RU + (30, 0, 0) + d * 2, RU + (22, 0, 0) + d * 9, RU + (-14, 0, 0) + d * 9, RU + (-22, 0, 0) + d * 1, RU + (-22, 0, 0) - d * 22, RU + (0, 0, 0) - d * 26]
    if W.POZIOM:
        Q = [RU + (28, 0, 0) + d * 9, RU + (-22, 0, 0) + d * 9, RU + (-22, 0, 0) - d * 22, RU + (0, 0, 0) - d * 26]
    loft(np.array(Q), 'szary', False, (False, False))
    sciany(RU + (-2, 0, 0) - d * 24, 'grafit', (-1, 0, 0))
    for (x, y, z), r, L in BECZKI:
        W.nowa('Napęd', 'Dysza gondoli', (x - L, y, z))
        dysza((x, y, z), r, L)
    for i, ((x, y, z), r, L) in enumerate(KOREKTORY):        # małe silniki korekcyjne przy kadłubie
        W.nowa('Napęd', f'Dysza korekcyjna {i + 1}', (x - L, y, z))
        dysza((x, y, z), r, L)
        if W.POZIOM < 2:
            W.nowa('Systemy', f'Gondola przyrządy rufy {i + 1}')
            W.obrot((x - 18, y, z), (-1, 0, 0), [(0, r * 1.16), (16, r * 1.13), (16, r * .9)], 'ciemny', 48, False, zamknij=False)
            for a in (52, 128, 232, 308):                    # skrzynie i światła w narożach ściany rufowej
                c, s_ = math.cos(math.radians(a)), math.sin(math.radians(a))
                with W.uklad(rama_na(np.array([RU[0, 0] - 3, y + c * r * 1.36, z + s_ * r * 1.30]), (0, -s_, c), (-1, 0, 0))):
                    W.pud(0, 0, -2, 11, 62, 22, 'pancerz', 1.4, 5)
                    W.pud(0, 0, 10.6, 13, 44, 11, 'ciemny', .8, 3)
                    for k in (-1, 0, 1):
                        W.pud(k * 13, 0, 12.8, 14.4, 7, 4.4, 'led' if a > 180 else 'bialy', 0)


def anteny():
    """Cienkie anteny za burtą, jak na mniejszych okrętach Marsa."""
    if W.POZIOM > 1:
        return
    W.nowa('Detal', 'Anteny gondoli')
    for u, v, L, k in ((.60, .22, 150, .34), (.62, .80, 118, .30), (.86, .5, 96, .5)):
        p, n, du, _ = S[3].ramka(np.array(u), np.array(v))
        t = jedn(du)
        with W.uklad(rama_na(p + n * 2, t, n)):
            W.pud(0, 0, -30, 10, 34, 20, 'pancerz', 1.4, 5)
            W.obrot((0, 0, 9), (0, 0, 1), [(0, 7), (8, 5.4), (18, 3)], 'stal', 16)
        a = p + n * 20
        W.walec(tuple(a), tuple(a + (n * (1 - k) + t * k) * L), 1.7, 'stal', 8, .6)


def zbuduj():
    def strona():
        pancerz()
        wlot()
        rufa()
        anteny()
    W.obie(strona)
