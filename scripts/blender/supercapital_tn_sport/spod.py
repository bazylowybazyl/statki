"""Spód i rufa: gondola stępki z galerią, wrota ładowni, pierścień dokujący, kopuła czujników, dyfuzor i pawęż."""
import math

import numpy as np

import linie as L
import warsztat as W
from plyty import Miejsce, nakladka, poszyj
from powierzchnie import jedn, liczba, listwa, loft, pas, rama_na, szyna
from powloki import KONCE, TORY, lampa
from przesla import Wneka
from warsztat import nowa, obie, obrot, srodek

X0, X1 = -540.0, 372.0
SZER = liczba([(-540, 30), (-500, 38), (-420, 48), (-300, 56), (-140, 58.5), (20, 55), (150, 46.5), (250, 33), (320, 18), (372, 1.5)])
GLEB = liczba([(-540, 9), (-500, 19), (-420, 30), (-300, 37), (-140, 39.5), (20, 37.5), (150, 31), (250, 21), (320, 11), (372, 2)])


def z_dna(x, y):
    """Wysokość dna wanny w odległości y od osi."""
    x, y = np.broadcast_arrays(np.asarray(x, float), np.abs(np.asarray(y, float)))
    P = [L.STEPKA(x), L.OBLO2(x), L.OBLO1(x), L.OBRYS(x)]
    z = P[0][..., 2].copy()
    for a, b in zip(P, P[1:]):
        t = np.clip((y - a[..., 1]) / np.maximum(b[..., 1] - a[..., 1], 1e-6), 0, 1)
        z = z + t * (b[..., 2] - a[..., 2])
    return z


def _szyna(ky, f):
    x = np.r_[np.linspace(X0, 330, 48), np.linspace(338, X1, 6)]
    w = SZER(x) * ky
    return szyna(list(zip(x, w, f(x, w))))


_dno = lambda x, w: L.STEPKA(x)[..., 2] - GLEB(np.clip(x, X0, X1))
G_GORA = _szyna(1.0, lambda x, w: z_dna(x, w) - .5)
G_PAS = _szyna(1.015, lambda x, w: z_dna(x, w) * .80 + _dno(x, w) * .20 - .5)
G_KANT = _szyna(.965, lambda x, w: _dno(x, w) + .24 * GLEB(np.clip(x, X0, X1)))
G_DOL = _szyna(.64, _dno)
G_OS = _szyna(0.0, lambda x, w: _dno(x, w) - .8)
S_LISTWA = pas(G_GORA, G_PAS, 0, 1, (X0, X1))
S_SKOS = pas(G_KANT, G_DOL, 1.2, 1, (X0, X1))
S_DNO = pas(G_DOL, G_OS, 0, 1, (X0, X1))


def stepka():
    nowa('kadłub', 'Stępka')
    s = lambda c, k: (lambda v, c=c, k=k: c + k * (np.asarray(v, float) - .5))
    ko = [X0, -470, -330, -190, -50, 90, 214, 306, 366]
    poszyj(S_LISTWA, ko, (0, 1), 130, 1.4, brzegi=(.3, .3, 0, 0), pod=None, d=3)
    poszyj(S_SKOS, [X0] + [s(c, 13) for c in ko[1:-1]] + [ko[-1]], (0, 1), 130, 1.8, brzegi=(.3, .3, 0, .3), pod=None, d=3)
    poszyj(S_DNO, ko, {None: (0, 1), 0: (0, 1)}, 140, 1.5, 'popiel', brzegi=(.3, .3, .3, .4), pod=None, d=3)
    nowa('systemy', 'Galeria stępki')
    G = Wneka(lambda x: G_PAS(x) - (0, 0, .6), lambda x: G_KANT(x) + (0, 0, .6), -528, 286, (0, 1, 0), 7.5, .5)
    G.tlo()
    G.krawedzie()
    gr = [G.droga(x) for x in (-528, -470, -400, -330, -262, -190, -120, -50, 20, 90, 152, 214, 286)]
    G.odcinki(['chlodnica', 'poklady', 'maszyny', 'poklady', 'rurociag', 'poklady', 'maszyny', 'poklady', 'rurociag', 'poklady', 'maszyny', 'poklady'], gr, lampa())
    for q in gr[1:-1]:
        G.slup(q, 5.0, 1.4, 'popiel')


def rdzen_stepki():
    nowa('kadłub', 'Stępka rdzeń')
    x = np.r_[np.linspace(X0 + 2, 330, 60), np.linspace(338, X1 - 1, 8)]
    k = 1 - 9 / np.maximum(SZER(x), 9.5)
    a, b, c, d = (np.array(f(x)) for f in (G_GORA, G_KANT, G_DOL, G_OS))
    for p in (a, b, c):
        p[:, 1] *= k
    a[:, 2] += 6
    c[:, 2] += 1.6
    d[:, 2] += 1.6
    Q = np.stack([a, b, c, d, c * (1, -1, 1), b * (1, -1, 1), a * (1, -1, 1)], 1)
    loft(Q, 'wnetrze')
    # czoło rufowe: dysza manewrowa w ramie
    zc = float(G_KANT(np.array(X0))[2] + 2)
    with W.uklad(rama_na((X0 + 1, 0, zc), (0, 1, 0), (-1, 0, 0))):
        W.pud(0, 0, -2, 1.4, 46, 10, 'tytan', .5, 2.4)
        for y in (-13, 0, 13):
            W.pud(y, 0, 1.0, 1.7, 9.5, 5.6, 'szew', 0, 1.0)


def osprzet_dna():
    """Połówka (lewa burta): skrzydło wrót ładowni, włazy i lampy na dnie gondoli."""
    nowa('systemy', 'Wrota ładowni')
    for x0, x1 in ((-318, -204), (-178, -64)):
        xm = .5 * (x0 + x1)
        m = Miejsce(S_DNO, xm, .55)
        bo = float(np.linalg.norm(S_DNO.p(np.array(xm), np.array(1.0)) - m.P))
        bz = float(np.linalg.norm(S_DNO.p(np.array(xm), np.array(0.0)) - m.P))
        L_ = x1 - x0
        nakladka(m, [(-L_ / 2, -bz + 5), (L_ / 2, -bz + 5), (L_ / 2, bo - .5), (-L_ / 2, bo - .5)], .4, 2.6, 'popiel_c', .7)
        nakladka(m, [(-L_ / 2 + 5, -bz + 10), (L_ / 2 - 5, -bz + 10), (L_ / 2 - 5, bo - 1.2), (-L_ / 2 + 5, bo - 1.2)], 1.5, 3.8, 'kosc_c', .8)
        for i in range(5):
            a = -L_ / 2 + 14 + i * (L_ - 28) / 4
            with W.uklad(m.macierz(a, (bo - bz) / 2 + 3, 3.4)):
                W.pud(0, 0, 0, 1.6, 4.4, bo + bz - 20, 'popiel', .4, .8)
            with W.uklad(m.macierz(a, -bz + 7, 1.6)):
                W.pud(0, 0, 0, 2.6, 7.5, 6, 'tytan', .4, .8)
        for a in (-L_ / 2 - 6, L_ / 2 + 6):
            with W.uklad(m.macierz(a, 0, 1.2)):
                W.pud(0, 0, 0, 1.5, 3.4, 12, 'grafit', .3, .6)
                for k in (-1, 0, 1):
                    W.pud(0, k * 3.4, 1.3, 1.9, 1.6, 2.2, 'swiatlo', 0)


def os_dna():
    """Środek dna: pierścień dokujący i kopuła czujników."""
    dno = lambda x: float(_dno(np.array(float(x)), 0))
    nowa('systemy', 'Pierścień dokujący')
    x = 112.0
    o, d = (x, 0, dno(x) + 1), (0, 0, -1)
    r = 27.0
    obrot(o, d, [(-2, r + 5), (2.6, r + 5), (3.6, r + 4), (3.6, r + .5), (3.0, r - .2), (-2, r - .2), (-2, r + 5)], 'popiel_c', 48)
    obrot(o, d, [(0, r - .4), (6.4, r - .8), (7.6, r - 2.2), (7.6, r - 5), (1, r - 5.5), (0, r - .4)], 'kosc', 48)
    obrot(o, d, [(-1, r - 5.6), (2.6, r - 5.6)], 'wnetrze', 48)
    obrot(o, d, [(2, 13), (5, 13), (6, 11.6), (6, 0.0)], 'grafit_j', 32)
    obrot(o, d, [(1, 13), (2, 13)], 'grafit_j', 32)
    obrot(o, d, [(5.8, 4), (7.4, 3.4)], 'okno_c', 16)
    for i in range(12):
        a = math.tau * (i + .5) / 12
        c, s = math.cos(a), math.sin(a)
        with W.uklad(rama_na((x + c * (r - 2.8), s * (r - 2.8), dno(x) - 6.4), (-s, c, 0), (0, 0, -1))):
            W.pud(0, 0, 0, 1.4, 5, 3.0, 'tytan', .3, .6)
        W.belka((x + c * 12, s * 12, dno(x) - 2.6), (x + c * (r - 5), s * (r - 5), dno(x) - 2.6), 1.6, 2.2, 'stal')
        if i % 2:
            with W.uklad(rama_na((x + c * (r + 2.6), s * (r + 2.6), dno(x) - 2.4), (-s, c, 0), (0, 0, -1))):
                W.pud(0, 0, 0, .8, 3.0, 1.8, 'lampa_z' if s < 0 else 'lampa_c', 0)
    for i in range(4):
        a = math.tau * (i + .5) / 4
        c, s = math.cos(a), math.sin(a)
        with W.uklad(rama_na((x + c * (r + 8.5), s * (r + 8.5), dno(x) + 1), (c, s, 0), (0, 0, -1))):
            W.pud(0, 0, -1, 6.0, 9, 8, 'popiel', .8, 1.8)
            W.pud(-5, 0, 3.6, 7.6, 7, 4.6, 'tytan', .5, .8)
    nowa('systemy', 'Kopuła czujników')
    x = -424.0
    o = (x, 0, dno(x) + 1)
    obrot(o, d, [(-2, 27), (3, 27), (4.2, 25.8), (4.2, 22), (-2, 22), (-2, 27)], 'popiel_c', 48)
    obrot(o, d, [(1, 21.9), (3.4, 21.9), (3.4, 21.1), (1, 21.1), (1, 21.9)], 'okno_c', 48)
    obrot(o, d, [(-1, 21.0), (4, 21.0)], 'grafit', 48)
    W.czasza((x, 0, dno(x) - 3), 20.2, 11.5, 'kosc_c', 40, 8, d)
    obrot((x, 0, dno(x) - 3 + .4), d, [(0, 20.2), (.4, 20.2)], 'kosc_c', 40)
    for i in range(16):
        a = math.tau * i / 16
        c, s = math.cos(a), math.sin(a)
        W.belka((x + c * 19.8, s * 19.8, dno(x) - 4.6), (x + c * 13.5, s * 13.5, dno(x) - 11.0), 1.7, 1.4, 'popiel', (c, s, -1))


def dyfuzor():
    """Pionowe płetwy pod rufą, jak dyfuzor wyścigówki; prowadzą strugę i niosą światła."""
    nowa('kadłub', 'Dyfuzor')
    for y, x0 in ((0, -572), (52, -566), (104, -556), (156, -560), (206, -588)):
        q = np.linspace(x0, -812, 22)
        k = (q - x0) / (-812 - x0)
        h = 27 * np.sin(np.clip(k * 1.18, 0, 1) * math.pi / 2) ** 1.25 * np.interp(k, [0, .80, 1], [1, 1, .52]) + .4
        zz = z_dna(np.maximum(q, -770), np.full(22, float(y)))
        zz = zz + np.interp(-q, [770, 812], [0, 9])
        g = np.interp(k, [0, .3, 1], [1.0, 3.6, 2.4])
        zg = zz + np.interp(-q, [764, 772], [8, 3])
        Q = np.stack([np.c_[q, y - g, zg], np.c_[q, y - g * .82, zz - h + 1.6], np.c_[q, y - g * .3, zz - h], np.c_[q, y + g * .3, zz - h], np.c_[q, y + g * .82, zz - h + 1.6], np.c_[q, y + g, zg]], 1)
        if y == 0 and W._strona[-1] < 0:
            continue
        loft(Q, 'popiel_c')
        # mała lampa na końcu płetwy zamiast długiej listwy
        W.pud(-812.4, y, zz[-1] - h[-1] + 2.5, zz[-1] - 1.5, 1.6, 2.0, 'okno_c', .2)


def listwy_dna():
    """Długie listwy od dziobu po dyfuzor: każda przechodzi w swoją płetwę."""
    nowa('kadłub', 'Listwy dna')
    for k, (x1, x0) in KONCE.items():
        x = np.r_[np.linspace(x0, x0 - 170, 18), np.linspace(x0 - 200, x1 + 120, 40), np.linspace(x1 + 105, x1, 12)]
        y = TORY[k](x)
        t = np.interp(x, [x1, x1 + 100, x0 - 170, x0], [.02, 1, 1, .02])
        h = 9.0 * np.sin(t * math.pi / 2) ** .8
        g = .7 + 3.3 * t
        z = z_dna(x, y)
        n = jedn(np.c_[-np.gradient(y), np.gradient(x), 0 * x])
        n = n * np.sign(n[:, 1:2])
        P = np.c_[x, y, z]
        w = lambda a, b: P + n * (g * a)[:, None] + np.c_[0 * x, 0 * x, b]
        loft(np.stack([w(-1.5, 0 * x + 5), w(-1.3, -h * .30), w(-.55, -h * .92), w(-.25, -h), w(.25, -h), w(.55, -h * .92), w(1.3, -h * .30), w(1.5, 0 * x + 5)], 1), 'kosc_c')


def pawez():
    """Rufowa ściana wanny: jasna rama po obrysie, w środku żaluzje i niebieska listwa świetlna przez całą szerokość."""
    X = -770.0
    xx = np.array(X)
    ob = [np.array(L.OBRYS(xx)), np.array(L.OBLO1(xx)), np.array(L.OBLO2(xx)), np.array(L.STEPKA(xx))]
    nowa('napęd', 'Pawęż')
    P = np.array([ob[0] + (0, 0, 2), ob[0], ob[0] * .5 + ob[1] * .5 + (0, 5.0, -3.4), ob[1] + (0, 1.0, -.6), ob[1] * .5 + ob[2] * .5, ob[2], ob[3]])
    P = P[::-1]
    N = len(P)
    # rama: profil biegnie od osi do burty
    sr = np.array([X, 0, -46.0])
    wn = np.array([[X, max(0, p[1] - 9 * (p[1] > 1)), p[2] + (8.5 if p[1] < 240 else 5.5)] for p in P])
    wn[-1, 2] = wn[-2, 2] = -40
    Q = np.stack([P + (3, 0, 0), P + (-10, 0, 1.0), wn + (-12.5, 0, 0), wn + (3, 0, 0)], 1)
    loft(Q, 'popiel', False, (True, True))
    # tylna ściana
    y = np.linspace(0, 282, 60)
    zd = np.interp(y, P[:, 1], P[:, 2]) + 3
    Q = np.stack([np.c_[0 * y + X + 2, y, 0 * y - 33], np.c_[0 * y + X + 2, y, zd], np.c_[0 * y + X - 2, y, zd], np.c_[0 * y + X - 2, y, 0 * y - 33]], 1)
    loft(Q, 'wnetrze', False)
    # półka górna zamyka tunele i wannę
    Q = np.stack([np.c_[0 * y + X + 4, y, 0 * y - 40], np.c_[0 * y + X - 13, y, 0 * y - 40], np.c_[0 * y + X - 13, y, 0 * y - 34.5], np.c_[0 * y + X + 4, y, 0 * y - 34.5]], 1)
    loft(Q, 'popiel_c', False)
    # listwa świetlna przez całą szerokość
    nowa('systemy', 'Listwa rufowa')
    Q = np.c_[0 * y + X - 13.2, y, 0 * y - 42.4][y < 276]
    listwa(Q, 2.6, 1.6, 'rdzen', (-1, 0, 0), .3)
    listwa(Q + (-.1, 0, -2.6), 1.6, 2.6, 'tytan', (-1, 0, 0), .3)
    # żaluzje i żebra
    nowa('napęd', 'Pawęż żaluzje')
    for z in np.arange(-50, -84, -5.4):
        g = [q for q in y if np.interp(q, P[:, 1], P[:, 2]) + 9 < z]
        if len(g) < 3:
            continue
        a = np.array(g)
        Q = np.stack([np.c_[0 * a + X - 2, a, 0 * a + z + 2.4], np.c_[0 * a + X - 9, a, 0 * a + z - .6], np.c_[0 * a + X - 9, a, 0 * a + z + .8], np.c_[0 * a + X - 2, a, 0 * a + z + 3.8]], 1)
        loft(Q, 'stal', False)
    for q in (26, 78, 130, 181, 232):
        z = float(np.interp(q, P[:, 1], P[:, 2]))
        W.belka((X - 7, q, -40), (X - 7, q, z + 5), 5.5, 9, 'popiel_c', (1, 0, 0))
        with W.uklad(rama_na((X - 11.6, q, -52), (0, 1, 0), (-1, 0, 0))):
            W.pud(0, 0, -.4, .7, 3.0, 5.0, lampa() if q == 232 else 'swiatlo', 0, .6)


def grodz_tunelu():
    """Zamknięcie tunelu między gondolami: rama z żebrami, przez którą wychodzą dysze pomocnicze."""
    nowa('napęd', 'Gródź tunelu')
    X = -754.0
    y0, y1 = 54.0, 160.0
    P = np.array([(y0, -36), (y1, -36), (y1, 9), (y1 - 8, 15), (y0 + 8, 15), (y0, 9)], float)
    Q = [np.c_[np.full(6, X + d), (P - P.mean(0)) * k + P.mean(0)] for d, k in ((8, 1), (-3, 1), (-6, .97))]
    loft(np.array(Q), 'grafit', False)
    for q in L.POMOCNICZE:
        obrot((X + 2, q[1], q[2]), (-1, 0, 0), [(0, q[3] - 2), (0, q[3] + 3.6), (12, q[3] + 3.6), (14, q[3] + 1.8), (14, q[3] - 2), (0, q[3] - 2)], 'popiel_c', 40)
    for y in (y0 + 9, .5 * (L.POMOCNICZE[0][1] + L.POMOCNICZE[1][1]), y1 - 9):
        W.belka((X - 6, y, -34), (X - 6, y, 13), 4.4, 6, 'tytan', (1, 0, 0))
    W.belka((X - 6, y0 + 5, 12.5), (X - 6, y1 - 5, 12.5), 4.4, 7, 'popiel_c', (0, 0, 1))
    for y in np.linspace(y0 + 16, y1 - 16, 7):
        with W.uklad(rama_na((X - 9.6, y, 12.5), (0, 1, 0), (-1, 0, 0))):
            W.pud(0, 0, -.3, .5, 4.5, 1.6, 'swiatlo', 0)


def zbuduj():
    for f in (stepka, osprzet_dna, listwy_dna, dyfuzor, pawez, grodz_tunelu):
        obie(f)
    with srodek():
        rdzen_stepki()
        os_dna()
