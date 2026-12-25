"""Dolny pancerz, płaska stępka i nadburcie pod kilem: długa maszynownia z oknami, na niej wieże dolne."""
import numpy as np

import warsztat as W
from ol_blotnik import KON, WR, WREGI, przesla
from ol_linie import KIL, OBL, ROW_D, RUFA, XK, przy
from ol_warsztat import BL, Krzywa, lampki, listwa, na, pas, plyta, pod_spodem, podklad, polac, poszycie
from ol_row import wneka

dol = pas(ROW_D, OBL, 8, 1, XK)                              # od rowu do obła
spod = pas(OBL, KIL, 4, 1, XK)                               # od obła do stępki
NADB = (-1500.0, 620.0)                                      # nadburcie pod kilem: od, do


def zbuduj():
    def strona():
        w = {**BL, 'dl': (170, 320)}
        for nr, (a, b) in enumerate(przesla(False)):
            n = max(4, int((b - a) / 60))
            W.nowa('Kadłub', f'Pancerz dolny {nr + 1}')
            podklad(dol, 'szew', -1.5, n, 6, (a, b))
            poszycie(dol, [.03, .30, .64, .97], u=(a + 5, b - 5), detal=.62, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='pancerz', **w)
            W.nowa('Kadłub', f'Pancerz spodu {nr + 1}')
            podklad(spod, 'szew', -1.5, n, 6, (a, b))
            poszycie(spod, [.03, .5, .98], u=(a + 5, b - 5), detal=.62, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='pancerz', **w)
        for x in WREGI:
            W.nowa('Kadłub', f'Wręga dolna {int(x)}')
            for S in (dol, spod):
                plyta(S, x - WR, x + WR, 0, 1, 11, 1.6, 12, 'szary', 0, 60, (1, 1, 1, 1))
                if W.POZIOM < 2:
                    plyta(S, x - WR + 15, x + WR - 15, .05, .95, 16, 1.4, 0, 'ciemny', 0, 60, (1, 1, 1, 1))
        W.nowa('Kadłub', 'Listwa dolna burty')
        t = np.linspace(RUFA + 20, KON, 150)
        p, n, _, _ = dol.ramka(t, np.full(150, .015))
        listwa(p - n * 6, 17, 16, 'szary', n, 2.4)
        nadburcie()
        W.nowa('Systemy', 'Światła stępki')
        for i, x in enumerate(np.arange(-1900, 2000, 236)):
            if not any(abs(x - w) < WR + 22 for w in WREGI):
                lampki(na(spod, float(x), .90, 6), 3, 'led' if i % 3 else 'bialy')
    with pod_spodem():
        W.obie(strona)
        srodek()


def srodek():
    with W.srodek():
        W.nowa('Kadłub', 'Stępka')
        x = np.linspace(RUFA, KON, 120)
        A = KIL(x)
        if W.POZIOM > 1:
            podklad(pas(KIL, Krzywa(A * (1, -1, 1), x), 0, 1, (x[0], x[-1])), 'ciemny', 2, 60, 1)
        else:
            S = pas(KIL, Krzywa(A * (1, -1, 1), x), 0, 1, (x[0], x[-1]))
            podklad(S, 'szew', -1.5, 90, 2)
            poszycie(S, [0, .28, .72, 1], u=(x[0] + 5, x[-1]), detal=.5, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='ciemny', **BL)


def nadburcie():
    """Połowa dolnej maszynowni: skośna ściana, ciemny pas okien, płaski spód."""
    x0, x1 = NADB
    d = lambda x, y, dz: (x, y, float(przy(KIL, x)[2]) + dz)
    X = np.linspace(x0, x1, 7)
    G = [d(x, 104 - 40 * (abs(x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 6, 6) for x in X]
    H = [(p[0] * .985 - 6, p[1] - 12, p[2] - 58) for p in G]
    I = [(p[0] * .96 - 16, p[1] - 38, p[2] - 92) for p in G]
    W.nowa('Kadłub', 'Nadburcie dolne')
    for i in range(6):
        polac([H[i], H[i + 1], I[i + 1], I[i]], (0, .6, -1), 120, 'pancerz', detal=.5)
        polac([(I[i][0], 0, I[i][2]), (I[i + 1][0], 0, I[i + 1][2]), I[i + 1], I[i]], (0, 0, -1), 130, 'szary', detal=.5)
    for a, b, k in ((G, H, 0), (H, I, 0), (G, H, -1), (H, I, -1)):
        q = [(a[k][0], 0, a[k][2]), a[k], b[k], (b[k][0], 0, b[k][2])]
        polac(q, (-1 if k == 0 else 1, 0, -.4), 110, 'pancerz', detal=.3)
    W.nowa('Systemy', 'Nadburcie pas')
    s = np.linspace(0, 1, 7)
    A, B = Krzywa(np.array(G) - (0, 0, 6), X), Krzywa(np.array(H) + (0, 0, 4), X)
    wneka(A, B, x0 + 30, x1 - 30, (0, 1, -.3), 58, 16, 60, ('okna', 'zebra', 'sprzet', 'okna', 'rury'))
