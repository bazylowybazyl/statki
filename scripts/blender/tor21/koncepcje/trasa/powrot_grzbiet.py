# PASY OD PLANETY · GRZBIET I ZEJŚCIE (przęsła 160–238): dwie wręgi na przęsło, w tych samych miejscach co wręgi Grzbietu i żebra zejścia
# (x = ±473). Zaczynają się w klindze pasa wewnętrznego, tam gdzie kończy się tamta wręga, więc na zejściu nie zależą od szyny głównej,
# która biegnie wysoko nad pasami. Pod wielką szyną, między wręgami, wisi ogród pod szkłem z mieszkaniami od spodu (odwrócony ziggurat jak
# ogród wiszący Grzbietu): stoi POD klingą, więc prześwity na planetę zostają wolne. Pas dolny trzyma hak „Struny”.
# Barwy i fasady z `o_grzbiet_narz.py` (paleta i narzędzia), zieleń przez `zielen.py`.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import zielen as Z
import o_grzbiet_narz as G
import powrot as P
import powrot_narz as N
from siatki import K, V3

WREGI = (-473.0, 473.0)
OS = R.krzywa([(-1536, -366), (-1700, -470), (-1900, -590), (-2206, -668), (-2700, -850), (-3200, -985), (-3700, -1010), (-4150, -930), (-4520, -740), (-4760, -470), (-4850, -230)], 40)
def z_osi(y): return float(np.interp(-y, -OS[:, 0], OS[:, 1]))


def wrega(x):
    """Belka jak kość: smukła przy pasie wewnętrznym, najgrubsza pod wielką szyną, czubek cienki. W bokach galeria załogi z rzędem okien."""
    n = len(OS); t = np.linspace(0, 1, n); gr = R.wart((0, .12, .35, .6, .85, 1), (26, 40, 70, 92, 60, 5), t); sz = R.wart((0, .12, .35, .6, .85, 1), (34, 28, 40, 48, 34, 6), t)
    C = np.concatenate([np.full((n, 1), x), OS], 1); T, U, Nn = R.osie(C); Nn = Nn if Nn[n // 2][2] > 0 else -Nn
    u = np.array((-.5, -.5, -.5, -.30, .30, .5, .5, .5, .30, -.30)); v = np.array((-.34, -.10, .34, .5, .5, .34, -.10, -.34, -.5, -.5))
    def barwa(i, j):
        if j in (2, 3, 4): return K(G.popiel, .75 if t[i] < .78 else 1.5)        # wierzch pod pasami ciemny, czubek jasny
        return K(G.tytan, 1.3) if j in (0, 1, 5, 6) else K(G.satyna, .55) if j == 8 else K(G.grafit)
    R.loft(C, U, Nn, lambda i: np.stack([u * sz[i], v * gr[i]], 1), barwa, kat=22)
    for s in (-1, 1):                                                        # galeria załogi: ciemny pas, okna, listwy
        for y0, y1 in ((-2950, -2420), (-4050, -3160)):
            ys = np.linspace(y0, y1, 6); r = np.linspace(y0, y1, round(abs(y1 - y0) / 18.3) + 1)
            def pas(ya, yb, h0, h1, d): q = [(x + s * (float(np.interp(-y_, -OS[:, 0], sz)) / 2 + d), y_, z_osi(y_) + h) for y_, h in ((ya, h0), (yb, h0), (yb, h1), (ya, h1))]; return q[::-s]
            G.czw([pas(a, b, -10.5, 8.5, .7) for a, b in zip(ys, ys[1:])], G.grafit); G.czw([pas(a, b, h, h + 1.8, 2.0) for a, b in zip(ys, ys[1:]) for h in (8.5, -12.3)], G.popiel)
            G.czw([pas(a + 2.2, b - 2.2, *h, 1.3) for h in ((.9, 6.2), (-8.2, -2.9)) for a, b in zip(r, r[1:])], G.cieple)
    for y, pas, s0, g0 in ((P.Y_MALY - 4, 'maly', 60, 18), (P.Y_DUZY + 185, 'duzy', 110, 28), (P.Y_DUZY - 70, 'duzy', 110, 28)):
        z, nn = P.spod(pas, y); N.stopa(V3(x, y, z_osi(y) + 16), y, z, nn, s0, g0, G.tytan, swiatlo=False)
    q = V3(x, *OS[-1]); R.toczenie(q + V3(0, 0, -6), (0, -.25, 1), [(0, 4, G.grafit), (10, 3.2, G.mosiadz), (12, 2.4, G.czerwone), (20, 2, G.grafit), (22, 1, G.grafit), (70, .4, G.grafit)], G.grafit, 6)
    z, nn = szyny.brzeg('wewnetrzna', -1540.0); N.kolnierz(x, -1540, z, nn, 60, 40, G.mosiadz, 8)
    return C


def ogrod(rng, x0, x1, pieter=2):
    """Ogród wiszący pod wielką szyną: pokład z gajem pod szklanym ostrołukiem, pod nim piętra mieszkań coraz węższe, z widokiem na planetę."""
    z, y0, y1 = -1010.0, P.Y_DUZY - 190, P.Y_DUZY + 150
    for y in (y0 + 22, y1 - 22):                                             # dwa dźwigary między wręgami
        G.pudla([(WREGI[0], WREGI[1], y - 12, y + 12, z - 26, z - 1)], G.perla); G.pudla([(x0, x1, y - 12.8, y + 12.8, z - 15, z - 12.6)], G.polmrok, 'dg')
    for i in range(pieter):
        a, b, c, d = x0 + i * 58, x1 - i * 74, y0 + i * 30, y1 - i * 26; zg, zd = z - i * 84, z - (i + 1) * 84
        pl = np.array([(a, c + 36), (a + 12, c + 12), (a + 36, c), (b - 36, c), (b - 12, c + 12), (b, c + 36), (b, d - 36), (b - 12, d - 12), (b - 36, d), (a + 36, d), (a + 12, d - 12), (a, d - 36)])
        G.fasada(pl, zd, zg, True); G.gzyms(pl, zg - 8, 8, 8, G.porcelana, True); G.gzyms(pl, zd + 42, 3.6, 2.2, G.perla, True); G.plyta(pl, zd, G.tytan, True)
        if i == 0: G.plyta(pl, zg, G.lupek)
        G.pilastry(pl, zd, zg - 8, 62, 4, 5, G.perla, True, dol=True)
    a, b, c, d = x0 + 12, x1 - 12, y0 + 10, y1 - 10; sr = (c + d) / 2
    G.gaj(a, b, c, sr - 14, z + .4, rng, 27, (14, 30), kwiaty=.05, mix='taras'); G.gaj(a, b, sr + 14, d, z + .4, rng, 27, (14, 30), kwiaty=.05, mix='taras'); G.pudla([(a, b, sr - 2, sr + 2, z + .4, z + 2)], G.listwa, 'd')
    Z.zwisy([(x0 + 40, y0 - 9.5), (x1 - 40, y0 - 9.5)], z + 1.5, (12, 30)); Z.zwisy([(x1 - 40, y1 + 9.5), (x0 + 40, y1 + 9.5)], z + 1.5, (12, 30))
    p = G.ostroluk(sr, z + 3, (d - c) / 2 + 6, 58, 10); m = round((b - a) / 76); xs = np.linspace(a, b, m + 1); G.zebra(p, xs[::3], 12, 8, G.porcelana, False, True); G.zebra(p, [q for i, q in enumerate(xs) if i % 3], 4, 4.4, G.mosiadz); G.szyby_luku(p, xs, (sr, z)); G.pudla([(a, b, sr - 2, sr + 2, z + 61, z + 65)], G.mosiadz)
    for xx in np.linspace(x0 + 60, x1 - 60, 4):                              # cięgna do brzucha klingi
        for y in (y0 + 22, y1 - 22): zb = P.spod('duzy', y)[0]; R.rura([V3(xx, y, z - 2), V3(xx, y, zb + 6)], 2.6, G.mosiadz, 5, (False, False))


def _przeslo(nazwa, ziarno, ogrody):
    def buduj():
        rng = np.random.default_rng(ziarno)
        for x in WREGI: C = wrega(x)
        P.hak(C)
        for a, b, k in ogrody: ogrod(rng, a, b, k)
        return R.czesc('Powrót · ' + nazwa, 'przeslo')
    return buduj


def odmiana(n): return 'gz_b' if n % 3 == 0 else 'gz_a'
ODMIANY = {'gz_a': _przeslo('wręgi Grzbietu z ogrodem', 31, ((-400, 400, 2),)), 'gz_b': _przeslo('wręgi Grzbietu z dwoma ogrodami', 32, ((-430, -40, 2), (60, 430, 3)))}
