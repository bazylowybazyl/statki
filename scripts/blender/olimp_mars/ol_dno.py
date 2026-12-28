"""Dolny pancerz i płaski spód. Spód kończy się na bloku barkowym: dalej są już tylko dwa ramiona, a między nimi wolna lufa."""
import numpy as np

import warsztat as W
from ol_blotnik import KON, OKU, WR, WREGI, przesla
from ol_linie import BARK, KIL, OBL, ROW_D, RUFA, XK
from ol_warsztat import BL, Krzywa, lampki, listwa, na, pas, plyta, pod_spodem, podklad, poszycie

dol = pas(ROW_D, OBL, 0, 1, XK)                              # od rowu do obła
spod = pas(OBL, KIL, 0, 1, XK)                               # od obła do kanału
WCIECIE = (BARK - 10, BARK - 330)                            # spód kończy się wcięciem w V: przy ramionach i na osi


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
                plyta(S, x - WR, x + WR, 0, 1, OKU, 1.6, 12, 'szary', 0, 14, (1, 1, 1, 1))
                if W.POZIOM < 2:
                    plyta(S, x - 6, x + 6, .05, .95, OKU + 1.2, 0, 0, 'szew', 0, 14, (1, 1, 1, 1))
        W.nowa('Kadłub', 'Listwa dolna burty')
        t = np.linspace(RUFA + 20, KON, 240)
        p, n, _, _ = dol.ramka(t, np.full(240, .015))
        listwa(p - n * 6, 17, 16, 'szary', n, 2.4)
        W.nowa('Systemy', 'Światła spodu')
        for i, x in enumerate(np.arange(-1900, 2000, 236)):
            if not any(abs(x - w) < WR + 22 for w in WREGI):
                lampki(na(spod, float(x), .90, 6), 3, 'led' if i % 3 else 'bialy')
    with pod_spodem():
        W.obie(strona)
        srodek()


def wciecie(v):
    """x krawędzi spodu dla położenia v w poprzek (0 i 1: ramiona, .5: oś)."""
    a, b = WCIECIE
    return a + (b - a) * (1 - 2 * abs(v - .5))


def srodek():
    with W.srodek():
        W.nowa('Kadłub', 'Pancerz środkowy spodu')
        x = np.linspace(RUFA, WCIECIE[0], 160)
        A = KIL(x)
        S = pas(KIL, Krzywa(A * (1, -1, 1), x), 0, 1, (x[0], x[-1]))
        for a, b in ((0, .27), (.27, .5), (.5, .73), (.73, 1)):
            m = wciecie(.5 * (a + b))
            szer = float(np.linalg.norm(S.p(np.array(m), np.array(b)) - S.p(np.array(m), np.array(a))))
            k = (wciecie(a) - wciecie(b)) / szer
            if W.POZIOM > 1:
                podklad(S, 'ciemny', 2, 60, 1, (x[0], m), (a, b))
                continue
            podklad(S, 'szew', -1.5, 90, 1, (x[0], min(wciecie(a), wciecie(b)) - 4), (a, b))
            poszycie(S, [a, b], u=(x[0] + 5, m), detal=.5, brzeg_v=(a == 0, b == 1), brzeg_u=(1, 1), mat='ciemny', ukos_konca=(0, k), **{**BL, 'skos': 0})
