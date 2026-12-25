"""Cytadela: niska wyspa, pancerny płaszcz z okapem, baszta z rzędami okien, wysunięty mostek i dalocelownik. Całość odchylona ku rufie."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from ol_warsztat import jedn, lampki, okna, plyta, polac, pole, rama_na, sciany


def wieniec(x0, x1, w, ct, cp, czub=.24, tyl=.5):
    """Lewa połowa obrysu piętra od osi na rufie do osi na dziobie: sześć punktów (x, y)."""
    return [(x0, 0.0), (x0, w * tyl), (x0 + ct, w), (x1 - cp, w), (x1, w * czub), (x1, 0.0)]


def pietro(nazwa, d, g, z0, z1, mat='szary', okien=(), pasy=(), detal=.35, cel=95, lewa=.30, zebra=0.0, gest=.62):
    """Ściany między obrysami d (na z0) i g (na z1). `okien`: wysokości (0..1) ciemnych wstęg z oknami, `pasy`: grubość wstęgi."""
    W.nowa('Nadbudówka', nazwa)
    for i in range(5):
        A, B = (*d[i], z0), (*d[i + 1], z0)
        C, D = (*g[i + 1], z1), (*g[i], z1)
        m = np.array([(d[i][0] + d[i + 1][0]) / 2 - (d[0][0] + d[-1][0]) / 2, (d[i][1] + d[i + 1][1]) / 2 * 1.4, 30.0])
        if i == 0:
            m = np.array([-1.0, 0, .2])
        if i == 4:
            m = np.array([1.0, 0, .2])
        dl = math.dist(A, B)
        if dl < 6:
            continue
        S = pole(A, B, C, D, m)
        H = math.dist(S.p(np.array(.5), np.array(0.0)), S.p(np.array(.5), np.array(1.0)))
        gr = sorted(okien)
        if W.POZIOM > 1:
            polac([A, B, C, D], m, 999, mat)
            for v in gr:
                q = [S.p(np.array(u), np.array(w)) + np.array(jedn(m)) * 4.5 for u, w in ((.06, v - 5 / H), (.94, v - 5 / H), (.94, v + 5 / H), (.06, v + 5 / H))]
                sciany(q, 'szklo', m)
                okna(S, (.08, .92), (v,), h=5.2)
            continue
        hs = 5.4 / H                                         # połowa wysokości wstęgi okien
        kr = [0.0] + [q for v in gr for q in (v - hs, v + hs)] + [1.0]
        for a, b in zip(kr[::2], kr[1::2]):
            if (b - a) * H > 5:
                polac([S.p(np.array(u), np.array(w)) for u, w in ((0, a), (1, a), (1, b), (0, b))], m, cel, mat, detal=detal if (b - a) * H > 26 else 0, os=(1, 0, 0) if i in (1, 2, 3) else (0, 1, 0))
        for v in gr:
            q = [S.p(np.array(u), np.array(w)) for u, w in ((0, v - hs), (1, v - hs), (1, v + hs), (0, v + hs))]
            sciany([p - np.array(jedn(m)) * 2 for p in q], 'szew', m)
            if dl > 24:
                plyta(S, 5 / dl, 1 - 5 / dl, v - hs * .86, v + hs * .86, .6, .05, 2, 'szklo', 0, 200)
                okna(S, (8 / dl, 1 - 8 / dl), (v - hs * .30, v + hs * .34) if H > 40 else (v,), 6.4, 3.0, 2.2, gest, 1.0)
        for u in ((0, 1) if 0 < i < 4 else ()):              # wzmocnione naroża
            p, q = S.p(np.array(float(u)), np.array(0.0)), S.p(np.array(float(u)), np.array(1.0))
            W.belka(tuple(p), tuple(q), 9, 9, 'jasny', tuple(m))
        if zebra and dl > 2 * zebra:
            for u in np.linspace(0, 1, int(dl / zebra) + 1)[1:-1]:
                p, q = S.p(np.array(float(u)), np.array(.02)), S.p(np.array(float(u)), np.array(.98))
                W.belka(tuple(p), tuple(q), 6, 13, 'pancerz', tuple(m))


def dach(nazwa, g, z, mat='jasny', cel=90, okap=9.0, gr=9.0, detal=.6):
    """Płyta dachu z wysuniętym okapem."""
    W.nowa('Nadbudówka', nazwa + ' dach')
    k = [(x + okap * (1 if x > g[2][0] else -1) * (1 if i in (0, 1, 4, 5) else .4), y + (okap if y else 0)) for i, (x, y) in enumerate(g)]
    pelny = lambda q: [(x, y) for x, y in q] + [(x, -y) for x, y in q[-2:0:-1]]
    W.gran([(x, y) for x, y in k], z - 2, z + gr, 'pancerz', 1.6)
    polac([(*p, z + gr) for p in W.odsun_ostroznie(k[::-1] if W.pole(k) < 0 else k, [4] * len(k))], (0, 0, 1), cel, mat, (2.6, 4.2), detal, gr=2)


def okap(nazwa, g, z, h, wys):
    """Ciemna galeria pod szerokim okapem: rząd okien i świateł w cieniu, nad nim gruba krawędź pancerza."""
    W.nowa('Nadbudówka', nazwa)
    b = [(x * 1.0, y) for x, y in g]
    for i in range(5):
        A, B = np.array([*b[i], z]), np.array([*b[i + 1], z])
        dl = float(np.linalg.norm(B - A))
        if dl < 8:
            continue
        m = np.array([(A[0] + B[0]) / 2 - (g[0][0] + g[-1][0]) / 2, (A[1] + B[1]) * .7, 0.0])
        m = np.array([-1.0, 0, 0]) if i == 0 else np.array([1.0, 0, 0]) if i == 4 else m
        t = (B - A) / dl
        n = jedn(m - t * np.dot(m, t))
        q = [A - n * 16, B - n * 16, B - n * 16 + (0, 0, h), A - n * 16 + (0, 0, h)]
        sciany(q, 'wnetrze', n)
        S = pole(*q, n)
        if W.POZIOM > 1:
            okna(S, (.03, .97), (.5,), h=1)
            continue
        for v in (.34, .70):
            okna(S, (4 / dl, 1 - 4 / dl), (v,), 6.6, 3.2, 2.4, .72, 1.0)
        k = max(1, int(dl / 34))
        for j in range(k + 1):
            p = A + (B - A) * j / k - n * 14
            W.belka(tuple(p), tuple(p + (0, 0, h)), 5, 20, 'tytan', tuple(n))
        for j in range(k):
            if j % 4 == 1:
                lampki(rama_na(A + (B - A) * (j + .5) / k - n * 11 + (0, 0, h * .12), t, n), 3, 'led')
    k = [(x + (wys if x > g[2][0] and i > 2 else -wys * .5 if i < 2 else 0), y + (wys if y else 0)) for i, (x, y) in enumerate(g)]
    W.gran(k, z + h, z + h + 15, 'jasny', 2.6, [(x, y) for x, y in W.odsun_ostroznie(k[::-1] if W.pole(k) < 0 else k, [6] * len(k))][::(-1 if W.pole(k) < 0 else 1)])


def w_tyl(w, o):
    """Obrys przesunięty ku rufie. Baszta z mostkiem pochyla się do tyłu, każde piętro trochę dalej: pionowa wyglądała na przyczepioną."""
    return [(x - o, y) for x, y in w]


Z0 = 262.0
WYSPA_D, WYSPA_G = wieniec(-1880, -372, 234, 180, 700, .16), wieniec(-1846, -530, 200, 170, 600, .18)
OKAP = wieniec(-1736, -590, 236, 220, 430, .22)
PLASZCZ_D, PLASZCZ_G = wieniec(-1726, -604, 232, 216, 424, .22), wieniec(-1560, -850, 142, 130, 284, .24)
BASZTA_D, BASZTA_G = wieniec(-1522, -912, 118, 96, 200, .3), w_tyl(wieniec(-1508, -964, 103, 90, 178, .3), 72)
MOST_D, MOST_G = w_tyl(wieniec(-1512, -930, 110, 90, 162, .42), 72), w_tyl(wieniec(-1524, -878, 150, 100, 170, .42), 88)
CZAPA, CZAPA_G = w_tyl(wieniec(-1536, -864, 160, 104, 176, .42), 90), w_tyl(wieniec(-1516, -984, 120, 98, 150, .42), 104)
DAL_D, DAL_G = w_tyl(wieniec(-1450, -1170, 58, 50, 90, .3), 106), w_tyl(wieniec(-1436, -1216, 46, 40, 72, .3), 134)
Z1, Z2, Z3, Z4, Z5, Z6 = 366.0, 394.0, 506.0, 672.0, 724.0, 762.0


def wieze_ognia():
    """Niższa wieża kierowania ogniem obok komory strzałowej (druga powstaje jako odbicie)."""
    def o(*a):
        L = wieniec(*a)[1:-1]
        return [(x, -y) for x, y in L] + L[::-1]             # przeciwnie do zegara
    with W.uklad(Matrix.Translation((-430.0, 300.0, 316.0))):
        W.nowa('Nadbudówka', 'Wieża ogniowa')
        _boki(o(-160, 176, 80, 60, 100, .3), o(-128, 96, 58, 46, 66, .3), -46, 64, 'szary', (.80,))
        W.gran(o(-136, 106, 65, 48, 68, .3), 64, 74, 'jasny', 1.8)
        _boki(o(-104, 50, 40, 34, 40, .3), o(-98, 36, 35, 30, 36, .3), 74, 128, 'pancerz', (.30, .68))
        W.nowa('Nadbudówka', 'Wieża ogniowa kabina')
        _boki(o(-108, 48, 42, 36, 40, .4), o(-114, 66, 57, 40, 42, .4), 128, 146, 'szklo', ())
        W.gran(o(-122, 74, 63, 42, 46, .4), 146, 160, 'szary', 1.8, o(-112, 50, 50, 38, 42, .4))
        if W.POZIOM > 1:
            return
        for s in (-1, 1):                                    # ramiona dalocelownika
            W.pud(-30, s * 66, 148, 162, 34, 46, 'pancerz', 1.4, 6)
            W.obrot((-8, s * 78, 155), (1, 0, 0), [(0, 6), (22, 6), (22, 4.6)], 'szklo', 20, False)
        W.walec((-60, 0, 158), (-78, 0, 268), 2.6, 'stal', 8, 1)
        lampki(Matrix.Translation((20, 0, 160.4)), 3, 'led')


def _boki(d, g, z0, z1, mat, okien):
    n = len(d)
    sx = sum(p[0] for p in d) / n
    for i in range(n):
        j = (i + 1) % n
        A, B, C, D = (*d[i], z0), (*d[j], z0), (*g[j], z1), (*g[i], z1)
        dl = math.dist(A, B)
        if dl < 4:
            continue
        m = np.array([(d[i][0] + d[j][0]) / 2 - sx, (d[i][1] + d[j][1]) / 2 * 2, 14.0])
        S = pole(A, B, C, D, m)
        if mat == 'szklo':
            sciany([A, B, C, D], 'szklo', m)
            okna(S, (4 / dl, 1 - 4 / dl), (.5,), 6, 3, 2.4, .5, .5)
            W.belka(A, D, 3, 4, 'tytan', tuple(m))
            continue
        polac([A, B, C, D], m, 70, mat, detal=.25, os=(1, 0, 0) if abs(m[1]) > 6 else (0, 1, 0))
        for v in okien if W.POZIOM < 2 else ():
            H = math.dist(A, D)
            plyta(S, 6 / dl, 1 - 6 / dl, v - 4 / H, v + 4 / H, 5.6, .3, 2, 'szklo', 0, 200)
            okna(S, (9 / dl, 1 - 9 / dl), (v,), 6.2, 3, 2.3, .6, 6.2)


def maszty():
    W.nowa('Nadbudówka', 'Maszty')
    z = Z6 + 44
    W.gran(W.prostokat(-1346, 0, 60, 252, 18), z - 14, z + 10, 'pancerz', 2)     # ramię dalmierza w poprzek
    for s in (-1, 1):
        W.gran(W.prostokat(-1340, s * 124, 82, 34, 9), z - 18, z + 14, 'szary', 1.6)
        W.obrot((-1300, s * 124, z - 2), (1, 0, 0), [(0, 11), (16, 11), (16, 8)], 'szklo', 24, False)
        if W.POZIOM < 2:
            W.pud(-1352, s * 124, z + 13.6, z + 17, 30, 16, 'jasny', .8, 3)
            lampki(rama_na(np.array([-1340, s * 141.4, z - 2]), (1, 0, 0), (0, s, 0)), 3, 'led')
    zt = Z6 + 92
    W.obrot((-1330, 0, zt - 4), (0, 0, 1), [(0, 30), (8, 30), (8, 22), (16, 20)], 'ciemny', 40, False)
    W.czasza((-1330, 0, zt + 11), 19, 14, 'jasny', 32)
    for x, y, h, r in ((-1392, 0, 236, 6.4), (-1418, 22, 128, 3.2), (-1418, -22, 104, 3.2), (-1268, 0, 74, 3.0)):
        W.walec((x, y, zt - 6), (x - h * .18, y, zt + h), r, 'stal', 10, r * .3)
        W.obrot((x, y, zt - 6), (0, 0, 1), [(0, r * 2.4), (9, r * 1.7)], 'grafit', 16)
        if W.POZIOM < 2:
            for t in (.34, .52):
                W.obrot((x - h * .18 * t, y, zt - 6 + (h + 6) * t), (0, 0, 1), [(0, r * 1.5), (5, r * 1.5)], 'tytan', 12)
    W.walec((-1424, -34, zt + 118), (-1424, 34, zt + 118), 2.4, 'tytan', 8)
    W.obrot((-1392 - 236 * .18, 0, zt + 236), (0, 0, 1), [(0, 3), (7, 3)], 'led', 12)


def zbuduj():
    def strona():
        pietro('Wyspa', WYSPA_D, WYSPA_G, Z0 - 44, Z1, 'szary', (.42, .74), detal=.35, cel=130)
        dach('Wyspa', WYSPA_G, Z1 - 8, 'pancerz', 110, 7, 8, .4)
        okap('Galeria pod okapem', OKAP, Z1 - 2, 28, 15)
        pietro('Płaszcz cytadeli', [(x, y) for x, y in PLASZCZ_D], PLASZCZ_G, Z2 + 13, Z3, 'szary', (), detal=.55, cel=120)
        dach('Płaszcz cytadeli', PLASZCZ_G, Z3, 'jasny')
        pietro('Baszta', BASZTA_D, BASZTA_G, Z3 + 6, Z4, 'pancerz', (.16, .36, .56, .76), detal=.15, cel=80, zebra=74)
        W.nowa('Nadbudówka', 'Mostek')
        for i in range(5):
            A, B, C, D = (*MOST_D[i], Z4), (*MOST_D[i + 1], Z4), (*MOST_G[i + 1], Z5), (*MOST_G[i], Z5)
            dl = math.dist(A, B)
            m = np.array([(-1, 0, 0), (-1, .8, 0), (0, 1, 0), (1, .8, 0), (1, 0, 0)][i], float)
            S = pole(A, B, C, D, m)
            sciany([A, B, C, D], 'szklo', m)
            if W.POZIOM > 1:
                okna(S, (.05, .95), (.30, .70), h=1)
                continue
            for v0, v1, h, mm in ((0, .16, 5, 'pancerz'), (.46, .54, 3.4, 'tytan'), (.88, 1, 5, 'pancerz')):
                plyta(S, 0, 1, v0, v1, h, .6, 2, mm, 0, 400, (1, 1, 1, 1))
            okna(S, (4 / dl, 1 - 4 / dl), (.26, .36, .64, .74), 6.0, 3.1, 2.4, .60, 1.0)
            for u in np.linspace(0, 1, max(2, int(dl / 30) + 1)):
                p, q = S.p(np.array(float(u)), np.array(.1)), S.p(np.array(float(u)), np.array(.95))
                W.belka(tuple(p), tuple(q), 3.4, 6, 'tytan', tuple(m))
        W.nowa('Nadbudówka', 'Czapa mostka')
        W.gran(CZAPA[::-1] if W.pole(CZAPA) < 0 else CZAPA, Z5, Z5 + 12, 'pancerz', 1.8)
        gg = CZAPA_G
        for i in range(5):
            A, B, C, D = (*CZAPA[i], Z5 + 12), (*CZAPA[i + 1], Z5 + 12), (*gg[i + 1], Z6), (*gg[i], Z6)
            m = np.array([(-1, 0, .6), (-1, .8, .8), (0, 1, .8), (1, .8, .8), (1, 0, .6)][i], float)
            polac([A, B, C, D], m, 84, 'szary', detal=.4, os=(1, 0, 0) if i in (1, 2, 3) else (0, 1, 0))
        dach('Czapa mostka', gg, Z6 - 2, 'jasny', 74, 0, 4)
        pietro('Dalocelownik', DAL_D, DAL_G, Z6, Z6 + 90, 'pancerz', (.62,), detal=.2, cel=60)
        dach('Dalocelownik', DAL_G, Z6 + 88, 'szary', 60, 6, 7, .3)
        wieze_ognia()
    W.obie(strona)
    with W.srodek(), W.uklad(Matrix.Translation((-134, 0, 0))):
        maszty()
