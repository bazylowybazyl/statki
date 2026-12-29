# -*- coding: utf-8 -*-
"""TURBINA WIATROWA miasta Terra Nova (budowla osobna, działka 78 × 78 m, `tn-bo-turbina`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/turbina.py -- <katalog oddania>

Potem `scripts/blender/budowle_osobne_tn.py -- <katalog oddania> dema/budynki-miasta/tn2 tylko=turbina`.

Fundament schodzi pod grunt (talus tarasu i boki dojazdu), dlatego turbina stoi na zboczu bez cokołu strony (`podstawa=False`).
Działka ma 3 × 3 oczka, bo głowica staje do wiatru niezależnie od kierunku drogi: wirnik o promieniu 37 m mieści się w niej pod
każdym kątem i dwie turbiny obok siebie się nie zahaczą. Dolna łopata kończy się 35 m nad ziemią, 20 m nad koronami lasu.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix, Vector  # noqa: E402
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import POZIOM, RAD, Ksztalt, V, gesciej, gesto, gladko, gladziej, krzywa  # noqa: E402
from tn_blisko import wygladz  # noqa: E402
import tn_elementy as E  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
PIASTA, R, POCHYL, STOZEK = 72.0, 37.0, 5.0, 2.5
ZP = 0.5                                                    # wierzch tarasu
MASZT = [(0.5, 4.7), (2.0, 4.05), (4.5, 3.45), (7.5, 3.02), (11, 2.72), (16, 2.46), (24, 2.24), (38, 1.98), (54, 1.72), (69, 1.5)]
r_masztu = lambda z: krzywa(MASZT, z)
B = Budowla('11', 'turbina', 'Turbina wiatrowa', (78.0, 78.0), 115.0, (9000, 1500), podstawa=False)
# układ głowicy: początek w osi masztu na wysokości piasty, przód −Y uniesiony o POCHYL
GLOWICA = Matrix.Translation((0, 0, PIASTA)) @ Matrix.Rotation(-POCHYL * RAD, 4, 'X')
OS_WIRNIKA, S_WIRNIKA = GLOWICA.to_3x3() @ Vector((0, 1, 0)), GLOWICA @ Vector((0, -5.7, 0))


# ------------------------------------------------------------------------------------------------ maszt i stopa
def maszt(S, lod):
    zs = [0.5, 8, 17, 42, 68.4] if lod else [0.5, 1.2, 2.2, 3.6, 5.4, 7.6, 10.5, 14, 18.5, 27, 38, 50, 60, 68.4]
    n = 10 if lod else 24
    S.toczona([(r_masztu(z), z) for z in zs], n, 'lakier')
    for z, w in ((17.6, 0.5), (43.0, 0.34), (65.6, 0.34)):
        r = r_masztu(z)
        if lod:
            S.toczona([(r + 0.1, z), (r + 0.1, z + 0.5)], n, 'zloto')
            continue
        S.toczona([(r, z - 0.62), (r + 0.05, z - 0.55), (r + 0.05, z - 0.07), (r, z)], n, 'rama')
        S.opaska(r, z, z + w, 0.1, n, 'zloto')
    # łożysko głowicy: ciemny pierścień i pas światła pod gondolą
    if lod:
        S.toczona([(1.75, 68.4), (1.75, 70.5)], n, 'rama')
        return
    S.toczona([(1.5, 68.3), (1.78, 68.55), (1.78, 68.95), (1.64, 69.0)], n, 'rama')
    S.toczona([(1.64, 69.0), (1.64, 69.28)], n, 'lampa-cicha')
    S.toczona([(1.64, 69.28), (1.92, 69.35), (1.92, 70.6)], n, 'rama')


PLETWA = [(0.5, 9.9), (1.1, 9.35), (2.4, 8.05), (4.4, 6.5), (7.0, 5.1), (10.0, 4.05), (13.5, 3.2), (17.0, 2.52)]


def pletwy(S, lod):
    """Trzy przypory zlewające się z masztem: białe boki, grafitowy grzbiet ze złotymi krawędziami."""
    zs = [0.5, 2.4, 6, 11, 17] if lod else gesciej([0.5, 1.1, 1.9, 3.0, 4.6, 6.6, 9.0, 11.6, 14.4, 17.0])
    for kat in (90, 210, 330):
        S.M = Matrix.Rotation(kat * RAD, 4, 'Z')
        P = []
        for z in zs:
            ro, ri, h, f = krzywa(PLETWA, z), r_masztu(z) - 0.3, 0.42 + 0.5 * (1 - gladko(0.5, 13, z)), 0.17
            P.append([V(ri, -h * 1.5, z), V(ro - f - 0.9, -h * 1.08, z), V(ro - f, -h, z), V(ro, -h + f, z), V(ro, h - f, z), V(ro - f, h, z), V(ro - f - 0.9, h * 1.08, z), V(ri, h * 1.5, z)])
        S.loft(P, 'lakier', zamk=False, maty=lambda i, j: {2: 'zloto', 3: 'rama', 4: 'zloto'}.get(j, 'lakier'))
    S.M = None


def luk_bramy(w, zd, zg, n):
    """Obrys bramy w płaszczyźnie frontu, zgodnie z zegarem patrząc od −Y: [(x, z)]."""
    return [(-w, zd)] + [(-w * math.cos(math.pi * k / n), zg + w * math.sin(math.pi * k / n)) for k in range(n + 1)] + [(w, zd)]


def portal(S, lod):
    if POZIOM < 0:
        return E.portal(S, B, lod, E.T(0, -6.75), glebia=3.75, w=2.05, zg=3.2, z=ZP)
    n = 4 if lod else 10
    zew, wew, zl = luk_bramy(2.05, ZP, 3.2, n), luk_bramy(1.45, ZP, 3.2, n), luk_bramy(1.9, ZP, 3.2, n)
    na = lambda P, y: [V(x, y, z) for x, z in P]
    S.loft([na(zew, -6.75), na(zew, -3.0)], 'lakier', zamk=False)
    S.loft([na(zl, -6.75), na(zew, -6.75)], 'zloto', zamk=False, gl=False)
    S.loft([na(wew, -6.75), na(zl, -6.75)], 'rama', zamk=False, gl=False)
    if not lod:
        S.loft([na(wew, -6.1), na(wew, -6.75)], 'rama', zamk=False)
    y = -6.65 if lod else -6.1
    S.grupa()
    S.f([V(x, y, z) for x, z in reversed(wew[1:-1])], 'rama')
    S.tafla([V(-1.45, y, ZP), V(1.45, y, ZP), V(1.45, y, 3.2), V(-1.45, y, 3.2)], 'drzwi')
    if not lod:
        S.skrzynka(-0.85, 0.85, y - 0.22, y, 3.5, 3.74, 'lampa', f=0.0, spod='lampa')
        B.punkt('M_wejscie', (0, -7.2, ZP), (0, -1, 0))


# ------------------------------------------------------------------------------------------------ taras, dojazd
OTWOR = 15.2                                                # połowa kąta przerwy w murku na dojazd [°]


def taras(S, lod):
    n = 24 if lod else 60
    S.toczona([(17.4, -7.0), (14.9, 0.02)], n, 'beton')
    plamy = [] if lod else [(0, -9.6, 6.2), (9.0 * math.cos(32 * RAD), 9.0 * math.sin(32 * RAD), 4.6), (9.6 * math.cos(136 * RAD), 9.6 * math.sin(136 * RAD), 5.2)]
    S.posadzka(4.0, 10.7, ZP, n, 'nawierzchnia', 42, plamy)
    S.pierscien(10.7, 11.15, ZP, n, 'rama')
    S.posadzka(11.15, 13.75, ZP, n, 'nawierzchnia', 78, plamy)
    S.pierscien(8.0, 8.3, ZP + 0.1, n, 'zloto')
    prof = [(14.9, 0.0), (14.8, 1.25), (14.55, 1.5), (13.95, 1.5), (13.75, 1.3), (13.75, ZP)]
    if lod:
        prof = [(14.9, 0.0), (14.8, 1.5), (13.75, 1.5), (13.75, ZP)]
    for a0, a1 in ((-90 + OTWOR, 22.0), (78.0, 270 - OTWOR)):     # końce murka wchodzą w stację, przy dojeździe mają czoła
        k = max(3, round(n * (a1 - a0) / 360))
        a = a0 if a0 < 0 else a1
        S.grupa()
        czolo = [V(r * math.cos(a * RAD), r * math.sin(a * RAD), z) for r, z in prof]
        S.f(czolo if a == a1 else list(reversed(czolo)), 'okladzina')
        S.toczona(prof, k, 'okladzina', a0=a0, a1=a1, metry=round((a1 - a0) * RAD * 14.6 / 2.4) * 2.4, mv=0.3)
        if not lod:
            S.toczona([(14.84, 0.72), (14.98, 0.76), (14.96, 0.92), (14.82, 0.96)], k, 'zloto', a0=a0 + (1.2 if a0 < 0 else 5.5), a1=a1 - (1.2 if a0 > 0 else 5.5))
            m = round((a1 - a0) / 19)
            for i in range(1, m):
                S.M = Matrix.Rotation((a0 + (a1 - a0) * i / m) * RAD, 4, 'Z')
                S.skrzynka(14.02, 14.5, -0.3, 0.3, 1.5, 1.78, 'lampa-cicha')
            S.M = None


def dojazd(S, lod):
    y0, y1, x, zd = -38.85, -14.82, 2.7, -3.0
    k = 1 if lod else gesto(5)
    S.toczona([(15.0, -0.6), (15.0, ZP), (13.75, ZP)], 2 if lod else 5, 'nawierzchnia', maty=['okladzina-2', 'nawierzchnia'], a0=-90 - OTWOR, a1=-90 + OTWOR, metry=8, gl=False)
    zy = lambda y: 0.16 + (ZP - 0.16) * gladko(y0, y1, y)
    ys = [y0 + (y1 - y0) * i / k for i in range(k + 1)]
    ys[-1] = -14.99 if lod else -14.9
    for a, b in zip(ys, ys[1:]):
        S.grupa()
        S.f([V(-x, a, zy(a)), V(x, a, zy(a)), V(x, b, zy(b)), V(-x, b, zy(b))], 'nawierzchnia')
    for zn in (-1, 1):
        prof = lambda y: [V(zn * (x + 0.75), y, zd), V(zn * (x + 0.45), y, zy(y) + 0.1), V(zn * (x + 0.36), y, zy(y) + 0.2), V(zn * (x + 0.06), y, zy(y) + 0.2), V(zn * x, y, zy(y))]
        P = [prof(y) if zn < 0 else list(reversed(prof(y))) for y in ys]
        S.loft(P, 'okladzina-2', zamk=False)
        if not lod:
            S.grupa()
            for a, b in zip(ys, ys[1:]):                    # złota nitka prowadząca do tarasu
                u0, u1 = sorted((zn * (x - 0.55), zn * (x - 0.39)))
                S.f([V(u0, a, zy(a) + 0.1), V(u1, a, zy(a) + 0.1), V(u1, b, zy(b) + 0.1), V(u0, b, zy(b) + 0.1)], 'zloto')
            for y in (-35.0, -28.0, -21.0):
                u = zn * (x + 0.25)
                S.skrzynka(u - 0.16, u + 0.16, y - 0.16, y + 0.16, zy(y) + 0.1, zy(y) + 0.95, 'rama', gora='brak')
                S.skrzynka(u - 0.2, u + 0.2, y - 0.2, y + 0.2, zy(y) + 0.95, zy(y) + 1.15, 'lampa-cicha', spod='rama')
        # pylon przy wejściu na taras: żagiel zwężający się ku górze, światło od strony drogi
        u, h = zn * 4.35, 5.4
        rz = lambda z, a, b, dy: [V(u + sx * a, -14.1 + dy + sy * b, z) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        S.loft([rz(-0.5, 0.42, 0.95, 0), rz(1.4, 0.40, 0.85, 0), rz(h, 0.26, 0.42, 0.42)], 'lakier', gl=False)
        S.loft([rz(h, 0.30, 0.46, 0.42), rz(h + 0.22, 0.30, 0.46, 0.44)], 'zloto', kap1='zloto', gl=False)
        if not lod:
            S.loft([rz(1.6, 0.13, 0.86, -0.03), rz(h - 0.5, 0.11, 0.49, 0.30)], 'lampa-cicha', maty=lambda i, j: 'lampa-cicha' if j == 3 else ('rama' if j != 1 else None), gl=False)


# ------------------------------------------------------------------------------------------------ stacja na łuku i szafy
def stacja(S, lod):
    a0, a1, r0, r1, zg = 18.0, 82.0, 10.95, 14.95, 4.5
    n = 5 if lod else 12
    prof = [(r0, ZP), (r1, 0.0), (r1, zg - 0.8), (r1 - 0.7, zg), (r0 + 0.7, zg), (r0, zg - 0.8)]
    S.lukowa(prof, a0, a1, n, 'lakier', maty={0: None}, zaok=0.0 if lod else 0.9, konce='lakier')
    # grafitowy pas dachu
    S.lukowa([(12.3, zg), (13.7, zg), (13.7, zg + 0.35), (12.3, zg + 0.35)], a0 + 7, a1 - 7, n, 'rama', maty={0: None})
    na = lambda r, a, z: V(r * math.cos(a * RAD), r * math.sin(a * RAD), z)
    if lod:
        S.tafla([na(r0 - 0.1, 64, 1.6), na(r0 - 0.1, 28, 1.6), na(r0 - 0.1, 28, 3.2), na(r0 - 0.1, 64, 3.2)], 'okno')
        S.lukowa([(r1, 1.3), (r1 + 0.12, 1.3), (r1 + 0.12, 3.1), (r1, 3.1)], a0 + 8, a1 - 8, 3, 'metal', maty={0: None, 3: None})
        return
    zeb = [(r0 - 0.16, ZP), (r1 + 0.16, 0.0), (r1 + 0.16, zg - 0.72), (r1 - 0.64, zg + 0.16), (r0 + 0.64, zg + 0.16), (r0 - 0.16, zg - 0.72)]
    for a in (a0 + 6.0, 39.0, 61.0, a1 - 6.0):              # żebra: grafit w złotych krawędziach
        S.lukowa(zeb, a - 0.85, a + 0.85, 1, 'rama', maty={0: None}, konce='zloto')
    for a in range(5):                                      # okna sterowni od strony masztu
        b0, b1 = 59.6 - a * 4.0, 59.6 - a * 4.0 - 3.6
        S.tafla([na(r0 - 0.1, b0, 1.75), na(r0 - 0.1, b1, 1.75), na(r0 - 0.1, b1, 3.25), na(r0 - 0.1, b0, 3.25)], 'okno')
    S.lukowa([(r0 - 0.16, 1.5), (r0, 1.5), (r0, 1.7), (r0 - 0.16, 1.7)], 40.0, 60.0, 5, 'rama', maty={2: None})
    S.lukowa([(r0 - 0.16, 3.3), (r0, 3.3), (r0, 3.5), (r0 - 0.16, 3.5)], 40.0, 60.0, 5, 'rama', maty={2: None})
    S.tafla([na(r0 - 0.1, 36, ZP), na(r0 - 0.1, 28, ZP), na(r0 - 0.1, 28, 3.1), na(r0 - 0.1, 36, 3.1)], 'drzwi')
    S.lukowa([(r0 - 0.5, 3.2), (r0, 3.2), (r0, 3.45), (r0 - 0.5, 3.45)], 26.5, 37.5, 3, 'zloto', maty={2: None})
    S.tafla([na(r0 - 0.1, 75, 1.0), na(r0 - 0.1, 64, 1.0), na(r0 - 0.1, 64, 3.3), na(r0 - 0.1, 75, 3.3)], 'szklo-hali')
    for b0, b1 in ((25.0, 36.5), (41.5, 58.5), (63.5, 75.0)):   # żaluzje od zewnątrz
        S.lukowa([(r1, 1.05), (r1 + 0.05, 1.05), (r1 + 0.05, 3.2), (r1, 3.2)], b0, b1, 3, 'rama', maty={0: None, 3: None})
        for k in range(4):
            z = 1.2 + k * 0.5
            S.lukowa([(r1 + 0.03, z), (r1 + 0.26, z), (r1 + 0.05, z + 0.3)], b0 + 0.6, b1 - 0.6, 3, 'metal', maty={2: None})
    # kanał energii: maszt → stacja, świecące tafle w ciemnej rynnie
    S.M = Matrix.Rotation(50 * RAD, 4, 'Z')
    S.skrzynka(3.6, 11.0, -0.75, 0.75, ZP, ZP + 0.45, 'rama', f=0.12)
    for k in range(4):
        x0 = 4.7 + k * 1.55
        S.tafla([V(x0, 0.42, ZP + 0.56), V(x0, -0.42, ZP + 0.56), V(x0 + 1.35, -0.42, ZP + 0.56), V(x0 + 1.35, 0.42, ZP + 0.56)], 'szklo-hali')
        S.skrzynka(x0 + 1.33, x0 + 1.57, -0.62, 0.62, ZP + 0.4, ZP + 0.68, 'zloto')
    S.M = None
    B.punkt('M_wjazd_1', (0, -38.0, 0.2), (0, -1, 0), szerokosc=5.4, wysokosc=6.0)


def wentylatory(kat):
    """Kosz wentylatora na dachu stacji i wirnik (osobna część)."""
    r, z = 13.0, 4.85
    srodek = V(r * math.cos(kat * RAD), r * math.sin(kat * RAD), z)
    K, W = Ksztalt(), Ksztalt()
    K.M = W.M = Matrix.Translation(srodek)
    K.toczona([(0.86, 0.0), (0.86, 0.42), (0.7, 0.42), (0.7, 0.05)], 12, 'metal')
    K.pierscien(0.0, 0.7, 0.05, 12, 'rama')
    for k in range(4):
        W.M = Matrix.Translation(srodek) @ Matrix.Rotation(k * math.pi / 2, 4, 'Z')
        W.grupa()
        W.f([V(0.06, -0.2, 0.2), V(0.66, -0.24, 0.16), V(0.66, 0.16, 0.34), V(0.06, 0.1, 0.32)], 'metal')
    return srodek, K, W


def szafy(S, lod):
    for i in range(5):                                      # falowniki: rząd białych szaf po drugiej stronie masztu
        S.M = Matrix.Rotation((113 + i * 11.2) * RAD, 4, 'Z')
        S.skrzynka(11.7, 13.3, -1.0, 1.0, ZP, 3.05, 'lakier', gora='rama', f=0.0 if lod else 0.14)
        if lod:
            continue
        S.skrzynka(11.56, 11.7, -0.72, 0.72, ZP + 0.35, 2.7, 'rama', f=0.0)
        for k in range(3):
            S.skrzynka(11.44, 11.56, -0.56, 0.56, 1.1 + k * 0.42, 1.32 + k * 0.42, 'metal')
        S.skrzynka(11.46, 11.56, -0.56, 0.56, 2.42, 2.52, 'lampa-cicha')
        S.skrzynka(11.66, 13.34, -1.04, 1.04, 2.74, 2.84, 'zloto', gora='zloto')
    S.M = None


# ------------------------------------------------------------------------------------------------ dźwig masztu
KAT_WINDY, W0, W1 = 270.0, 11.0, 58.5


def szyna(S, lod):
    S.M = Matrix.Rotation(KAT_WINDY * RAD, 4, 'Z')
    if lod:                                                 # z daleka: ciemny pas na froncie masztu
        zs = (6.4, 16, 40, 64.6)
        S.loft([[V(r_masztu(z) + 0.16, -0.48, z), V(r_masztu(z) + 0.16, 0.48, z)] for z in zs], 'rama', zamk=False)
        S.M = None
        return
    S.zebro([V(r_masztu(z) - 0.12, 0, z) for z in (6.4, 9, 12, 16, 22, 30, 40, 52, 64.6)], 0.92, 0.24, 'rama', zloto='zloto', linia=0.1)
    S.M = None


def winda():
    W = Ksztalt()
    W.M = Matrix.Rotation(KAT_WINDY * RAD, 4, 'Z')
    r = r_masztu(W0) + 0.14
    W.skrzynka(r, r + 1.35, -0.78, 0.78, W0 - 1.2, W0 + 1.2, 'lakier', f=0.16, spod='rama')
    W.skrzynka(r + 1.35, r + 1.42, -0.55, 0.55, W0 - 0.35, W0 + 0.75, 'szklo', gora='rama')
    W.skrzynka(r - 0.02, r + 1.38, -0.81, 0.81, W0 - 0.72, W0 - 0.6, 'zloto', gora='zloto')
    a = Matrix.Rotation(KAT_WINDY * RAD, 3, 'Z') @ V(r_masztu(W1) - r_masztu(W0), 0, W1 - W0)
    return W, a


# ------------------------------------------------------------------------------------------------ głowica
FI = [-11, 8, 28, 50, 72, 90, 108, 130, 152, 172, 191, 194.5, 215, 242, 270, 298, 325, 345.5]
GONDOLA = [(-10.0, 0.34, 0.75, 0.75), (-9.2, 0.85, 1.35, 0.6), (-7.6, 1.6, 2.02, 0.36), (-5.2, 2.2, 2.45, 0.16), (-2.2, 2.52, 2.65, 0.04), (0.9, 2.52, 2.62, 0), (3.1, 2.28, 2.34, 0), (4.15, 1.98, 2.0, 0), (4.5, 1.72, 1.72, 0)]


def gondola(S, lod):
    S.M = GLOWICA
    fi = [-14, 40, 90, 140, 194, 230, 270, 310] if lod else gesciej(FI + [FI[0] + 360])[:-1]
    G = [GONDOLA[k] for k in (0, 2, 4, 6, 8)] if lod else gladziej(GONDOLA)
    q = gesto(1)                                            # odcinków obrysu na jeden kąt z FI
    p = lambda c: math.copysign(abs(c) ** 0.8, c)
    P = [[V(w * p(math.cos(f * RAD)), -s, z + h * p(math.sin(f * RAD))) for f in fi] for s, w, h, z in G]
    if lod:
        S.loft(P, 'lakier', kap0='rama', kap1='rama', maty=lambda i, j: 'rama' if j >= 4 else 'lakier')
    else:
        S.loft(P, 'lakier', kap0='rama', kap1='rama', maty=lambda i, j: 'zloto' if j // q in (10, 17) else ('rama' if 10 < j // q < 17 else 'lakier'))
    # chłodnica na grzbiecie: rama z żebrami, pochylona do tyłu
    S.M = GLOWICA @ Matrix.Translation((0, 5.3, 2.2)) @ Matrix.Rotation(-22 * RAD, 4, 'X')
    if lod:
        S.skrzynka(-2.0, 2.0, -0.22, 0.22, 0, 2.15, 'rama', gora='zloto')
        S.M = GLOWICA
        S.skrzynka(-1.35, 1.35, -1.6, 3.5, 2.3, 2.78, 'rama')
        S.M = None
        return
    S.skrzynka(-2.05, -1.8, -0.28, 0.28, 0, 2.1, 'rama')
    S.skrzynka(1.8, 2.05, -0.28, 0.28, 0, 2.1, 'rama')
    S.skrzynka(-2.05, 2.05, -0.3, 0.3, 2.1, 2.28, 'rama', gora='zloto', spod='rama')
    S.skrzynka(-1.8, 1.8, 0.0, 0.1, 0.1, 2.1, 'metal')
    for k in range(6):
        x = -1.5 + k * 0.6
        S.skrzynka(x - 0.07, x + 0.07, -0.2, 0.24, 0.1, 2.1, 'rama', gora='brak')
    for k, x in enumerate((-1.92, 1.92)):
        B.punkt('M_lampa_ostrz_%d' % (k + 1), S.M @ V(x, 0, 2.28), czesc='ruch_glowica')
    # pomost serwisowy na grzbiecie
    S.M = GLOWICA
    S.skrzynka(-1.35, 1.35, -1.6, 3.5, 2.45, 2.78, 'rama', f=0.1)
    S.skrzynka(-0.5, 0.5, 0.2, 1.2, 2.78, 2.9, 'lampa-cicha', gora='metal')
    S.barierka([V(-1.25, 3.4, 2.78), V(-1.25, -1.5, 2.78), V(1.25, -1.5, 2.78), V(1.25, 3.4, 2.78)], h=1.05, co=1.7, r=0.045, srodkowa=False)
    S.M = None


# łopata: odległość od osi → cięciwa, grubość / cięciwa, skręcenie [°]
CIECIWA = [(2.0, 2.05), (3.4, 2.12), (5.0, 2.55), (7.0, 3.35), (9.5, 4.0), (12.0, 4.05), (17.0, 3.5), (23.0, 2.8), (29.0, 2.15), (33.0, 1.66), (35.6, 1.2), (36.6, 0.8), (37.0, 0.42)]
GRUBOSC = [(2.0, 1.0), (3.4, 0.98), (5.0, 0.72), (7.0, 0.46), (9.0, 0.34), (12.0, 0.27), (17.0, 0.22), (25.0, 0.19), (37.0, 0.17)]
SKRET = [(2.0, 15), (6.0, 13.5), (9.0, 10.5), (13.0, 7), (18.0, 4), (25.0, 1.8), (37.0, 0)]
XS = [0, 0.02, 0.085, 0.21, 0.4, 0.62, 0.84, 1.0, 0.84, 0.62, 0.4, 0.21, 0.085, 0.02]


def lopata(S, lod):
    st = [2.0, 3.3, 5.6, 9.4, 14, 21, 28.6, 30.6, 34.8, 37.0] if lod else [2.0, 3.3, 4.2, 5.1, 6.1, 7.1, 8.2, 9.4, 10.7, 12.2, 14.4, 17.4, 21.0, 24.6, 28.0, 28.9, 30.4, 31.3, 33.2, 34.8, 35.9, 36.6, 37.0]
    kr, st = st, st if lod else gesciej(st, 2)
    q_ = 1 if lod else gesto(1, 2)                          # odcinków na jeden z tabeli
    xs = [0, 0.3, 1.0, 0.3] if lod else gesciej(XS + XS[:1], 2)[:-1]
    pol = len(xs) // 2
    P = []
    for q in st:
        c, t, s = krzywa(CIECIWA, q) * (1.06 if lod else 1.0), krzywa(GRUBOSC, q) * (1.3 if lod else 1.0), krzywa(SKRET, q) * RAD
        kolo = 1 - gladko(2.6, 7.6, q)
        sierp = 2.9 * gladko(0, 1, (q - 13) / 34) * 2                      # koniec cofnięty jak szabla
        przod = math.tan(STOZEK * RAD) * q + 1.1 * (q / R) ** 3
        r_ = []
        for k, x in enumerate(xs):
            zn = 1 if k <= pol else -1
            yt = 5 * min(t, 0.6) * c * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
            X, Y = (0.3 - x) * c, zn * yt + 0.03 * c * 4 * x * (1 - x)
            a = math.pi * (k / pol if k <= pol else (2 * pol - k) / pol)
            kx, ky = 0.5 * c * math.cos(a), zn * 0.5 * c * math.sin(a)
            X, Y = X + (kx - X) * kolo, Y + (ky - Y) * kolo
            X, Y = X * math.cos(s) + Y * math.sin(s), -X * math.sin(s) + Y * math.cos(s)
            r_.append(V(X - sierp, Y - przod, q - 0.35 * sierp * (q / R)))
        P.append(r_)

    def barwa(i, j):
        a, j = kr[i // q_], j // q_
        if a < 3.2:
            return 'rama'
        if a >= 34.8:
            return 'lampa-cicha' if a >= 35.8 or lod else 'zloto'
        if a in (28.0, 30.4, 28.6):
            return 'zloto'
        return 'lakier-2' if not lod and a > 13 and j in (0, 1, 12, 13) else 'lakier'          # krawędź natarcia z twardszej powłoki
    S.loft(P, 'lakier', kap1='lampa-cicha', maty=barwa)


def wirnik(S, lod):
    n = 8 if lod else gesto(20, 2)
    prof = [(4.55, 1.95), (5.2, 2.12), (6.6, 2.05), (7.8, 1.45), (8.75, 0.4)] if lod else [(4.6, 1.78), (4.75, 2.0), (5.15, 2.12), (6.35, 2.12), (6.5, 2.1), (7.1, 1.9), (7.75, 1.5), (8.3, 0.95), (8.62, 0.5), (8.75, 0.18)]
    prof, nr = wygladz(prof) if POZIOM < 0 else (prof, range(len(prof)))
    S.M = GLOWICA
    P = [[V(r * math.cos(2 * math.pi * k / n), -s, r * math.sin(2 * math.pi * k / n)) for k in range(n)] for s, r in prof]
    S.loft(P, 'lakier', kap1='zloto', maty=(lambda i, j: 'rama' if i == 0 else 'lakier') if lod else (lambda i, j: {0: 'rama', 1: 'rama', 3: 'zloto', 7: 'rama', 8: 'zloto'}.get(nr[i], 'lakier')))
    for k in range(3):
        S.M = GLOWICA @ Matrix.Translation((0, -5.7, 0)) @ Matrix.Rotation(k * 120 * RAD, 4, 'Y')
        if not lod:
            S.toczona([(1.32, 1.75), (1.32, 2.25), (1.2, 2.35)], 14, 'zloto', maty=['rama', 'zloto'])
        lopata(S, lod)
    S.M = None


# ------------------------------------------------------------------------------------------------ złożenie
B.ruch('ruch_glowica', 'wiatr', (0, 0, PIASTA), (0, 0, 1), okres=110, zakres=3, opis='Głowica z gondolą obraca się na maszcie frontem do wiatru i lekko się koryguje.')
B.ruch('ruch_wirnik', 'obrot', S_WIRNIKA, OS_WIRNIKA, okres=6.6, rodzic='ruch_glowica', cien=False, opis='Wirnik z trzema łopatami obraca się wokół osi gondoli (jeden obrót w 6,6 s).')
Wn, droga = winda()
B.ruch('ruch_winda', 'przesuw', Matrix.Rotation(KAT_WINDY * RAD, 3, 'Z') @ V(r_masztu(W0), 0, W0), droga, okres=120, zakres=round(droga.length, 3), postoj=0.3, cien=False, opis='Winda serwisowa jeździ po szynie na maszcie i stoi na obu końcach.')
for lod in (0, 1):
    S = Ksztalt()
    for fn in (maszt, pletwy, portal, taras, dojazd, stacja, szafy):
        przed = S.trojkaty()
        fn(S, lod)
        print('LOD%d %-8s %5d' % (lod, fn.__name__, S.trojkaty() - przed))
    szyna(S, lod)
    if not lod:
        for i, kat in enumerate((35.0, 65.0)):
            c, K, W = wentylatory(kat)
            B.ruch('ruch_wentylator_%d' % (i + 1), 'obrot', c, (0, 0, 1), okres=2.4, cien=False, opis='Wentylator na dachu stacji.')
            B.dodaj(0, 'wentylator-%d' % (i + 1), K)
            B.dodaj(0, 'ruch_wentylator_%d' % (i + 1), W)
        B.dodaj(0, 'ruch_winda', Wn)
    B.dodaj(lod, 'turbina', S)
    G, W = Ksztalt(), Ksztalt()
    gondola(G, lod)
    wirnik(W, lod)
    print('LOD%d gondola %d, wirnik %d' % (lod, G.trojkaty(), W.trojkaty()))
    B.dodaj(lod, 'ruch_glowica', G)
    B.dodaj(lod, 'ruch_wirnik', W)
zapisz(B, OUT)
