# CZOŁO „BRAMA” · to, co rośnie i czym się chodzi: esplanada nad krawędzią miasta od strony planety i park za bramą, na działce po budowli, która
# stała przy krawędzi (środek x 271, y −2852, ok. 1700 × 750 m).
import math
import numpy as np
from czolo_brama_bryly import *
from czolo_brama_wymiary import *

PARK = dict(x0=8.0, x1=1115.0, y0=-3225.0, y1=-2470.0, z=-419.0)


def palmiarnia(x0, x1, y0, y1, z, wys, los, n=8, pola=9):
    """Szklarnia: sklepienie z przezroczystych tafli na żebrach, w środku drzewa i linia światła pod kalenicą."""
    ym, r = (y0 + y1) / 2, (y1 - y0) / 2; lk = [(ym - r * math.cos(math.pi * i / n), z + 16 + wys * math.sin(math.pi * i / n)) for i in range(n + 1)]; X = np.linspace(x0, x1, pola + 1); P = posadzka(z)
    P.kostka(x0 - 14, x1 + 14, y0 - 14, y1 + 14, 0, 16, MARMUR, 5); P.prostokat(x0 + 6, x1 - 6, y0 + 6, y1 - 6, 16.6, TRAWA)
    for a, b in zip(X, X[1:]):
        for (ya, za), (yb, zb) in zip(lk, lk[1:]): R.tafla([(a, ya, za), (b, ya, za), (b, yb, zb), (a, yb, zb)], w.szyba, (0, (ya + yb) / 2 - ym, (za + zb) / 2 - z + 1))
    for x in X: R.rura([(x, *q) for q in lk], 5.0, PORC, 4, (False, False), 30)
    for q in lk[1:-1:2]: R.rura([(x0, *q), (x1, *q)], 2.6, MOS, 4, (False, False))
    for x, k in ((x0, -1), (x1, 1)):
        for i in range(n // 2): R.tafla([(x, *lk[i]), (x, *lk[i + 1]), (x, *lk[n - i - 1]), (x, *lk[n - i])], w.szyba, (k, 0, 0))
    P.kostka(x0 + 10, x1 - 10, ym - 5, ym + 5, wys + 4, wys + 9, ZAR); gaj(x0 + 30, x1 - 30, y0 + 30, y1 - 30, z + 16, round((x1 - x0) / 16), 20, los)


def park():
    """Ogród za bramą: oś z basenem i fontannami, palmiarnia, gaje i aleje; od miasta otwarty."""
    q = PARK; los = np.random.default_rng(71); P = posadzka(q['z']); L = licznik('park'); x0, x1, y0, y1 = (q[k] for k in ('x0', 'x1', 'y0', 'y1')); ym = (y0 + y1) / 2
    P.kostka(x0, x1, y0, y1, 0, 5, POSADZKA, 2); P.kostka(x0 + 90, x1 - 420, ym - 62, ym + 62, 5, 13, PORC, 4); P.prostokat(x0 + 102, x1 - 432, ym - 50, ym + 50, 13.4, WODA)
    for i in range(5): x = x0 + 160 + i * 110; slup([(kolo(x, ym, 14, 8), q['z'] + 13), (kolo(x, ym, 7, 8), q['z'] + 34), (kolo(x, ym, 1.5, 8), q['z'] + 70)], lambda a, b: PORC if a == 0 else DZIENNE)
    for a, b, c, d in ((x0 + 90, x1 - 420, y0 + 40, ym - 100), (x0 + 90, x1 - 420, ym + 100, y1 - 40), (x1 - 90, x1 - 20, y0 + 40, y1 - 40)): P.kostka(a, b, c, d, 5, 11, MARMUR, 3); P.prostokat(a + 8, b - 8, c + 8, d - 8, 11.4, TRAWA); gaj(a + 30, b - 30, c + 30, d - 30, q['z'] + 11, round((b - a) * (d - c) / 4200), 24, los)
    palmiarnia(x1 - 380, x1 - 130, y0 + 90, y1 - 90, q['z'] + 5, 170, los); L('ogród'); L.koniec()


def esplanada():
    """Bulwar na krawędzi miasta od strony planety: Y od wieży bramy do zagięcia tarasu, 540 m szeroki. Ulice miasta dochodzą do niego wprost."""
    los = np.random.default_rng(83); L = licznik('esplanada'); y0, y1 = -10900.0, -Y_WIEZY - S_WIEZY - 40; z = GZ3; P = posadzka(z)
    P.prostokat(-540, 0, y0, y1, .6, POSADZKA); P.kostka(-54, -8, y0, y1, 0, 16, PORC, 5)
    n = 11; d = (y1 - y0) / n
    for i in range(n):
        a, b = y0 + i * d + 34, y0 + (i + 1) * d - 34
        if abs(-(a + b) / 2 - PRZYPORY[0][0]) < 260: continue
        P.kostka(-500, -120, a, b, 0, 10, MARMUR, 4)
        if i % 3 == 1: P.prostokat(-486, -134, a + 14, b - 14, 10.6, WODA); P.kostka(-330, -290, (a + b) / 2 - 20, (a + b) / 2 + 20, 10, 26, PORC, 5); slup([(kolo(-310, (a + b) / 2, 16, 8), z + 26), (kolo(-310, (a + b) / 2, 2, 8), z + 120)], DZIENNE); gaj(-470, -430, a + 20, b - 20, z + 10, 5, 22, los)
        elif i % 3 == 2: palmiarnia(-470, -160, a + 60, b - 60, z + 10, 150, los, 6, 6)
        else: P.prostokat(-486, -134, a + 14, b - 14, 10.6, TRAWA); gaj(-450, -170, a + 50, b - 50, z + 10, 20, 30, los)
    szpaler([(-524, y0), (-524, y1)], z, 104, 26, los); szpaler([(-84, y0), (-84, y1)], z, 96, 28, los); L('bulwar'); L.koniec()
