# -*- coding: utf-8 -*-
"""OCZYSZCZALNIA ŚCIEKÓW miasta Terra Nova (budowla osobna, działka 104 × 104 m, `tn-bo-oczyszczalnia`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/oczyszczalnia.py -- <katalog oddania>

Trzy białe komory fermentacji jak jaja i trzy okrągłe osadniki z obracającym się pomostem. Widać drogę wody: mętna w pierwszym
osadniku, mieszana w owalnych rowach z wałkami napowietrzającymi, czysta w dwóch ostatnich i w kaskadzie przy ulicy.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V, krzywa  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('16', 'oczyszczalnia', 'Oczyszczalnia ścieków', (104.0, 104.0), 26.0, (14000, 2800))
R0, ZW, ZT = 16.5, 2.0, 2.55                                # osadnik: promień, lustro wody, korona muru
OSADNIKI = [(-30.5, 8.5, 'woda-osad', 176, 20), (-30.5, -29.0, 'woda-filtra', 160, 45), (7.0, -29.0, 'woda-filtra', 168, 135)]     # x, y, woda, okres pomostu, kąt schodków
JAJA = [(10.5, 34.0), (26.5, 34.0), (42.5, 34.0)]
ROWY = [(9.0, 48.0, -6.0, 5.2), (9.0, 48.0, 7.0, 18.2)]     # x0, x1, y0, y1
HX0, HX1, HY0, HY1, HC, HH = -47.0, -12.5, 31.0, 46.5, 5.2, 11.4     # hala osadu; HC — wierzch prostej ściany
WJAZD = (25.4, 33.0)
kolo = lambda r, n: [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
wycinek = lambda o, r, a0, a1, n: [(o[0] + r * math.cos((a0 + (a1 - a0) * i / n) * RAD), o[1] + r * math.sin((a0 + (a1 - a0) * i / n) * RAD)) for i in range(n + 1)]


# ------------------------------------------------------------------------------------------------ osadniki
def osadnik(S, lod, nr, x, y, woda, okres, schody):
    M = T(x, y)
    S.M = M
    if lod:
        n = 20
        S.toczona([(R0, ZP), (R0, ZT), (R0 - 1.0, ZT), (R0 - 1.0, ZW)], n, 'okladzina', maty=['okladzina', 'lakier', 'rama'])
        S.toczona([(R0 + 0.06, ZT - 0.85), (R0 + 0.06, ZT - 0.6)], n, 'zloto')
        E.lustro(S, kolo(R0 - 1.0, n), ZW, woda, ((0, 0), (4.6, 1.0)))
        S.toczona([(3.2, ZW), (3.2, ZW + 0.5), (1.4, ZW + 0.5), (1.4, 3.9), (0, 4.1)], 8, 'lakier')
    else:
        n = E.gesto(36, 2)
        prof = [(R0, ZP), (R0, ZT - 0.25), (R0 - 0.25, ZT), (R0 - 0.95, ZT), (R0 - 0.95, 1.8), (R0 - 1.75, 1.8), (R0 - 1.75, 2.28), (R0 - 1.95, 2.28), (R0 - 1.95, ZW)]
        S.toczona(prof, n, 'okladzina', metry=103.2, maty=['okladzina', 'lakier', 'lakier', 'okladzina-3', 'woda-napowietrzana' if woda == 'woda-osad' else 'woda-filtra', 'rama', 'zloto', 'lampa-cicha' if woda == 'woda-osad' else 'lampa-energii'])
        E.lustro(S, kolo(R0 - 1.95, n), ZW, woda, ((0, 0), (4.2, 1.0)))
        S.toczona([(R0 + 0.07, ZT - 0.8), (R0 + 0.07, ZT - 0.62)], n, 'zloto')
        S.toczona([(3.5, ZW), (3.5, ZW + 0.55), (3.25, ZW + 0.55), (3.25, ZW)], 16, 'lakier')      # pierścień uspokajający
        S.toczona([(1.7, ZW - 0.05), (1.45, ZW + 0.5), (1.3, 3.2), (1.75, 3.3)], 12, 'lakier')
        for k in range(9):                                  # ciemne spoiny muru
            S.M = M @ Rz(k * 40 + 20)
            S.skrzynka(R0 - 0.1, R0 + 0.1, -0.2, 0.2, ZP, ZT - 0.24, 'rama', gora='rama', boki=dict(W=None))
        S.M = M @ Rz(schody)                                # schodki na koronę, od strony placu
        for i in range(5):
            S.skrzynka(R0 + 1.65 - i * 0.36, R0 + 2.0 - i * 0.36, -0.8, 0.8, ZP, ZP + (ZT - ZP) * (i + 1) / 5, 'okladzina-2', gora='nawierzchnia', boki=dict(W=None))
        for s in (-0.85, 0.85):
            S.barierka([V(R0 + 1.9, s, ZP + 0.4), V(R0 + 0.1, s, ZT)], h=1.0, co=2.6, r=0.05, srodkowa=False)
    S.M = None
    # pomost zgarniacza: kształt rybiego brzucha, wózek jedzie po koronie muru
    W = Ksztalt()
    W.M = M
    xs = (0.0, 4.2, 8.4, 12.4, R0 - 0.3) if not lod else (0.0, 8.4, R0 - 0.3)
    dol = lambda u: 3.32 - 0.62 * math.sin(math.pi * u / (R0 - 0.3))
    W.loft([[V(u, 0.62, dol(u)), V(u, 0.8, 3.72), V(u, -0.8, 3.72), V(u, -0.62, dol(u))] for u in xs], 'lakier', kap0='lakier', kap1='rama', gl=False, maty=lambda i, j: {1: 'nawierzchnia', 3: 'rama'}.get(j, 'lakier'))
    if lod:
        W.skrzynka(R0 - 1.2, R0 + 0.1, -1.5, 1.5, ZT + 0.05, 3.5, 'rama')
    else:
        for s in (-1, 1):
            a, b = (V(0.6, 0.83 * s, 3.5), V(R0 - 0.4, 0.83 * s, 3.5))
            W.belka(a, b, 0.07, 0.16, 'zloto')
            W.barierka([V(1.0, 0.72 * s, 3.72), V(R0 - 1.3, 0.72 * s, 3.72)], h=1.0, co=6.4, r=0.05, srodkowa=False)
            W.os(V(R0 - 0.88, 1.12 * s, ZT + 0.37), V(R0 - 0.32, 1.12 * s, ZT + 0.37), 0.37, 0.37, 8, 'metal', kap0='rama', kap1='zloto')
        W.skrzynka(R0 - 1.05, R0 - 0.15, -1.55, 1.55, ZT + 0.4, 3.5, 'rama')
        W.skrzynka(R0 - 1.15, R0 - 0.35, -0.42, 0.42, 3.72, 4.75, 'lakier', gora='lampa-cicha')
        W.toczona([(1.75, 3.3), (1.75, 3.72), (0.95, 3.9), (0.72, 4.5), (0, 4.5)], 10, 'lakier', maty=['zloto', 'rama', 'lakier', 'rama'])
        W.skrzynka(3.9, R0 - 2.3, -1.3, -1.16, ZW - 0.1, ZW + 0.32, 'rama')      # listwa zbierająca z powierzchni
        for u in (5.0, 9.0, 13.0):
            W.belka(V(u, -0.6, 3.2), V(u, -1.23, ZW + 0.3), 0.12, 0.12, 'metal')
    n = 'ruch_zgarniacz_%d' % nr
    B.dodaj(lod, n, W)
    if not lod:
        B.ruch(n, 'obrot', (x, y, 0), (0, 0, 1), okres=okres, cien=False, opis='Pomost osadnika powoli obchodzi zbiornik i zgarnia osad.')


# ------------------------------------------------------------------------------------------------ rowy z wałkami
def rowy(S, lod):
    for k, (x0, x1, y0, y1) in enumerate(ROWY):
        r, yc = (y1 - y0) / 2, (y0 + y1) / 2
        n = 4 if lod else E.gesto(9, 2)
        ob = [(x1 - r + r * math.cos((-90 + 180 * i / n) * RAD), yc + r * math.sin((-90 + 180 * i / n) * RAD)) for i in range(n + 1)]
        ob += [(x0 + r + r * math.cos((90 + 180 * i / n) * RAD), yc + r * math.sin((90 + 180 * i / n) * RAD)) for i in range(n + 1)]
        g = 0.65
        if lod:
            E.wzdluz(S, ob, [(0, ZP), (0, ZT), (-g, ZT), (-g, ZW)], 'okladzina', maty={1: 'lakier', 2: 'rama', 3: None}, zamk=True)
        else:
            E.wzdluz(S, ob, [(0, ZP), (0, ZT - 0.2), (-0.2, ZT), (-g, ZT), (-g, ZW - 0.05)], 'okladzina', maty={1: 'lakier', 2: 'lakier', 3: 'okladzina-3', 4: None}, zamk=True)
            E.pas_sciany(S, ob, ZT - 0.8, ZT - 0.62, 0.07, 'zloto', zamk=True, spod=False)
        E.lustro(S, E.odsun(ob, -g, True), ZW, 'woda-napowietrzana', ((0, 0), (2.2, 1.0)))
        a, b = x0 + r + 0.6, x1 - r - 0.6
        S.skrzynka(a, b, yc - 0.3, yc + 0.3, ZW, ZT, 'okladzina-2', gora='lakier')
        for i, (xw, s) in enumerate(((x0 + 11.5, -1), (x1 - 11.5, 1))):     # wałek w jednym torze, pomost obok niego
            xp = xw + 1.9 * s
            S.skrzynka(xp - 0.75, xp + 0.75, y0 - 0.1, y1 + 0.1, ZT + 0.05, ZT + 0.4, 'lakier', gora='nawierzchnia', spod='rama')
            if lod:
                continue
            for q in (-0.7, 0.7):
                S.barierka([V(xp + q, y0, ZT + 0.4), V(xp + q, y1, ZT + 0.4)], h=1.0, co=5.6, r=0.05, srodkowa=False)
            ya, yb = (yc + 0.55, y1 - g - 0.2) if s > 0 else (y0 + g + 0.2, yc - 0.55)
            S.skrzynka(xw - 0.6, xw + 0.6, yb - 0.1 if s > 0 else ya - 1.0, yb + 1.0 if s > 0 else ya + 0.1, ZT, ZT + 1.1, 'rama', gora='zloto')      # silnik na murze
            W = Ksztalt()
            zo = ZW + 0.42
            W.os(V(xw, ya, zo), V(xw, yb, zo), 0.22, 0.22, 6, 'metal')
            for j in range(8):                              # łopatki wałka po śrubie: raz ta, raz tamta strona rozbryzguje wodę
                yy, kat = ya + (yb - ya) * (j + 0.5) / 8, j * 50 * RAD
                for m in range(2):
                    u = kat + m * math.pi
                    c, d = math.cos(u), math.sin(u)
                    W.belka(V(xw + c * 0.15, yy, zo + d * 0.15), V(xw + c * 0.95, yy, zo + d * 0.95), 0.34, 0.1, 'lakier' if j % 2 else 'zloto')
            nazwa = 'ruch_walek_%d' % (2 * k + i + 1)
            B.dodaj(0, nazwa, W)
            B.ruch(nazwa, 'obrot', (xw, (ya + yb) / 2, zo), (0, 1, 0), okres=(3.4, 3.8, 3.6, 3.2)[2 * k + i], cien=False, opis='Wałek napowietrza wodę i pcha ją po owalu.')
            E.piana(S, xw - 1.3 * s, (ya + yb) / 2, ZW + 0.03, 180 if s > 0 else 0, nr=2 * k + i)     # piana za wałkiem


# ------------------------------------------------------------------------------------------------ komory fermentacji
PROF = [(ZP, 3.5), (1.6, 4.1), (3.6, 5.35), (6.4, 6.55), (9.6, 7.1), (12.8, 6.85), (16.0, 5.85), (19.0, 4.2), (21.2, 2.75), (22.3, 2.05)]     # z, promień
STOPA = [(ZP, 7.0), (1.4, 6.35), (3.4, 6.35), (5.6, 6.75), (7.6, 7.02)]


def jajo(S, lod, nr, x, y):
    M = T(x, y)
    S.M = M
    r = lambda z: krzywa(PROF, z)
    zs = [ZP + (22.3 - ZP) * i / (7 if lod else 11) for i in range((7 if lod else 11) + 1)]
    n = 14 if lod else 22
    S.toczona([(r(z), z) for z in zs], n, 'lakier')
    S.toczona([(r(15.0) + 0.09, 14.8), (r(15.4) + 0.09, 15.4 if lod else 15.2)], n, 'lampa-cicha')
    if lod:
        S.toczona([(2.6, 22.1), (2.6, 22.7), (0, 22.95)], 8, 'rama')
        for k in range(4):
            E.pletwa(S, M, k * 90 + 45, (ZP, 7.6), r, lambda z: krzywa(STOPA, z) + (0.35 if z < 1 else 0.0), h0=0.6, h1=0.3)
        return
    S.toczona([(2.05, 22.2), (2.6, 22.3), (2.6, 22.62), (0, 22.9)], 12, 'rama', maty=['rama', 'zloto', 'rama'])
    S.toczona([(6.0, ZP), (6.0, ZP + 0.55), (3.4, ZP + 0.55)], n, 'okladzina-2', maty=['okladzina-2', 'nawierzchnia'])
    for k in range(6):                                      # podział skorupy na płaty i przypory kosza
        S.M = M @ Rz(k * 60 + 15)
        E.pasek(S, [V(r(z), 0, z) for z in zs[3:]], 0.15, 'zloto' if k % 3 == 1 else 'rama', d=0.05)
        E.pletwa(S, M, k * 60 - 15, (ZP, 2.2, 4.8, 7.6), r, lambda z: krzywa(STOPA, z), h0=0.5, h1=0.16)
    S.M = None


def pomost(S, lod):
    """Kładka nad szczytami jaj, wieża z windą i kolektor gazu."""
    y, z0, z1 = JAJA[0][1], 22.95, 23.3
    x0, x1 = -0.6, JAJA[-1][0] + 2.4
    S.skrzynka(x0, x1, y - 0.95, y + 0.95, z0, z1, 'lakier', gora='nawierzchnia', spod='rama')
    bx0, bx1, by0, by1, zw = -4.4, 0.0, y - 2.3, y + 2.3, 25.2
    E.budynek(S, lod, bx0, bx1, by0, by1, zw, r=1.5, f=0.6, mat='lakier')
    if lod:
        E.okna(S, 1, (bx0 + 1.5, by0), (bx1 - 1.5, by0), 4.6, 22.6, 1, 'szklo-hali')
        S.belka(V(x0, y - 1.0, z0 + 0.1), V(x1, y - 1.0, z0 + 0.1), 0.1, 0.3, 'zloto')
        return
    E.pas_sciany(S, E.obly(bx0, bx1, by0, by1, 1.5, 3), 23.9, 24.08, 0.08, 'zloto', zamk=True)
    for i in range(4):                                      # szyb windy w szkle
        z = 4.6 + i * 4.6
        E.okna(S, 0, (bx0 + 1.5, by0), (bx1 - 1.5, by0), z, z + 4.2, 1, 'szklo-hali')
    S.barierka([V(bx1 + 0.05, y - 0.9, z1), V(x1 - 0.1, y - 0.9, z1)], h=1.05, co=8.6, r=0.05, srodkowa=False)
    for s in (-0.9, 0.9):
        S.belka(V(bx1, y + s * 1.12, z0 + 0.12), V(x1, y + s * 1.12, z0 + 0.12), 0.08, 0.18, 'zloto')
    S.barierka([V(x1 - 0.1, y - 0.9, z1), V(x1 - 0.1, y + 0.9, z1)], h=1.05, co=3, r=0.05, srodkowa=False)
    E.portal(S, B, 0, T(-2.2, by0 - 0.9), glebia=1.4, w=1.6, zg=2.9, wejscie=None)
    for x, _ in JAJA:                                       # gaz z jaj do rury przy kładce
        E.rurociag(S, 0, [V(x, y + 1.5, 22.5), V(x, y + 1.5, 23.7), V(x - 2.6, y + 1.5, 23.7)], 0.24, n=5, kolnierze=False)
    E.rurociag(S, 0, [V(JAJA[-1][0] - 2.4, y + 1.5, 23.7), V(-1.4, y + 1.5, 23.7)], 0.3, n=5, kolnierze=False)
    # rura osadu za jajami
    E.rurociag(S, 0, [V(HX1 - 0.3, 43.6, 6.6), V(-6.8, 43.6, 6.6), V(-6.8, 43.6, 1.5), V(JAJA[-1][0], 43.6, 1.5)], 0.6, n=6, kolnierze=False, obejmy=[(0, 0.5), (2, 0.33), (2, 0.66)])
    for x, _ in JAJA:
        E.rurociag(S, 0, [V(x, 43.6, 1.5), V(x, y + 4.2, 1.5)], 0.5, n=6, kolnierze=False)


# ------------------------------------------------------------------------------------------------ hala osadu
def hala(S, lod):
    n = 8 if lod else E.gesto(13)
    yc, pol = (HY0 + HY1) / 2, (HY1 - HY0) / 2
    kr = lambda t, d=0.0: (yc - (pol + d) * math.cos(math.pi * t), HC + (HH - HC + d) * math.sin(math.pi * t) ** 0.85)
    luk = lambda x, d=0.0: [V(x, *kr(i / n, d)) for i in range(n + 1)]
    S.loft([luk(HX1), luk(HX0)], 'lakier', zamk=False)
    S.grupa()
    S.sciana((HX0, HY0), (HX1, HY0), ZP, HC, 'okladzina')
    S.grupa()
    S.sciana((HX1, HY1), (HX0, HY1), ZP, HC, 'okladzina')
    S.grupa()
    S.f([V(HX0, HY1, ZP), V(HX0, HY0, ZP)] + luk(HX0), 'okladzina')
    M = T(HX1, yc) @ Rz(90)                                 # czoło z bramami patrzy na wschód
    S.M = M
    bramy = [(-3.7, 5.0, 4.5), (3.7, 5.0, 4.5)]
    if lod:
        S.grupa()
        S.f([V(-pol, 0, ZP), V(pol, 0, ZP)] + [V(p.y - yc, 0, p.z) for p in reversed(luk(HX1))], 'okladzina')
        S.M = None
        E.okna(S, 1, (-4.6, 0), (4.6, 0), 6.4, 9.0, 1, 'szklo-hali', M=M)
    else:
        E.otwor_bramy(S, -pol, pol, 0, ZP, HC, bramy, glebia=3.0)
        S.grupa()
        S.f([V(-pol, 0, HC), V(pol, 0, HC)] + [V(p.y - yc, 0, p.z) for p in reversed(luk(HX1)[1:-1])], 'okladzina')
        S.M = None
        E.okna(S, 0, (-5.0, 0), (5.0, 0), 6.5, 8.6, 6, 'szklo-hali', M=M)
        E.okna(S, 0, (-3.0, 0), (3.0, 0), 9.05, 10.3, 3, 'szklo-hali', M=M)
    for i, (xc, w, h) in enumerate(bramy):
        E.brama(S, B, lod, i + 1, xc, 0, w, h, M=M, okres=150)
    if lod:
        for u in (0.02, 0.5, 0.98):
            x = HX0 + (HX1 - HX0) * u
            S.loft([luk(x + 0.45, 0.15), luk(x - 0.45, 0.15)], 'rama', zamk=False)
        E.okna(S, 1, (HX0 + 2, HY0), (HX1 - 2, HY0), 1.4, 3.6, 1)
        for a, b in ((HX0 + 1.2, (HX0 + HX1) / 2 - 0.8), ((HX0 + HX1) / 2 + 0.8, HX1 - 1.2)):
            p, q = kr(0.38, 0.3), kr(0.46, 0.3)
            S.tafla([V(a, *p), V(b, *p), V(b, *q), V(a, *q)], 'szklo-hali')
        return
    zeb = 5
    for k in range(zeb + 1):
        x = min(max(HX0 + (HX1 - HX0) * k / zeb, HX0 + 0.4), HX1 - 0.4)
        a, b, d = x - 0.36, x + 0.36, 0.22
        S.loft([luk(b), luk(b, d), luk(a, d), luk(a)], 'rama', zamk=False, maty=lambda i, j: 'zloto' if i != 1 else 'rama')
        for yb, s in ((HY0, -1), (HY1, 1)):
            S.skrzynka(a, b, min(yb, yb + s * d), max(yb, yb + s * d), ZP, HC, 'rama')
    for k in range(zeb):
        a, b = HX0 + (HX1 - HX0) * k / zeb + 0.8, HX0 + (HX1 - HX0) * (k + 1) / zeb - 0.8
        E.okna(S, 0, (a, HY0), (b, HY0), 1.4, 3.5, 3)
        if k in (1, 3):                                     # wywietrzniki na grzbiecie
            xm = (a + b) / 2
            S.skrzynka(xm - 1.5, xm + 1.5, yc - 1.5, yc + 1.5, HH - 0.4, HH + 0.55, 'okladzina-2', gora='rama', f=0.12)
            E.wentylator(S, B, 0, 1 if k == 1 else 2, xm, yc, HH + 0.55, 1.1, 0.5, okres=2.6 if k == 1 else 2.3)
        else:
            for t0, t1 in ((0.38, 0.46), (0.54, 0.62)):
                p, q = kr(t0, 0.12), kr(t1, 0.12)
                S.tafla([V(a, *p), V(b, *p), V(b, *q), V(a, *q)], 'szklo-hali')


# ------------------------------------------------------------------------------------------------ laboratorium, kaskada, plac
def laboratorium(S, lod):
    x0, x1, y0, y1 = 35.6, 48.2, -46.0, -23.0
    ob = E.budynek(S, lod, x0, x1, y0, y1, 9.0, r=2.0, f=0.8, mat='lakier', dach='murawa-1')
    if lod:
        for z in (1.4, 5.3):
            E.okna(S, 1, (x0, y1 - 2), (x0, y0 + 2), z, z + 2.3, 1)
            E.okna(S, 1, (x0 + 2, y0), (x1 - 2, y0), z, z + 2.3, 1)
        return
    E.pas_sciany(S, ob, 4.45, 4.62, 0.09, 'zloto', zamk=True)
    E.pas_sciany(S, ob, ZP, ZP + 0.35, 0.1, 'rama', zamk=True, spod=False)
    E.okna(S, 0, (x0, y1 - 2.1), (x0, y0 + 9.4), 1.3, 3.8, 6)
    E.okna(S, 0, (x0, y1 - 2.1), (x0, y0 + 2.1), 5.3, 7.7, 9)
    for z in (1.3, 5.3):
        E.okna(S, 0, (x0 + 2.1, y0), (x1 - 2.1, y0), z, z + 2.45, 4)
        E.okna(S, 0, (x1, y0 + 2.1), (x1, y1 - 2.1), z, z + 2.45, 9)
    E.portal(S, B, 0, T(x0 - 1.1, y0 + 5.6) @ Rz(-90), glebia=1.6, w=1.8, zg=3.1)
    S.skrzynka(x0 + 2.2, x0 + 7.2, y1 - 7.4, y1 - 2.6, 8.7, 9.75, 'okladzina-2', gora='rama', f=0.12)     # technika i panele na zielonym dachu
    for k in range(3):
        a = y0 + 3.0 + k * 4.0
        S.tafla([V(x1 - 5.6, a, 8.95), V(x1 - 2.2, a, 8.95), V(x1 - 2.2, a + 3.2, 9.7), V(x1 - 5.6, a + 3.2, 9.7)], 'solar')
        S.skrzynka(x1 - 5.5, x1 - 2.3, a + 3.0, a + 3.22, 8.7, 9.62, 'rama')
    S.skrzynka(x0 + 1.7, x0 + 2.6, y0 + 2.4, y1 - 8.6, 8.6, 9.35, 'zywoplot', gora='zywoplot-2', f=0.12)


def kaskada(S, lod):
    """Czysta woda wraca do rzeki: cztery progi wzdłuż ulicy, żywopłot po obu stronach."""
    y0, y1, xs = -49.9, -46.9, (3.0, -8.6, -20.2, -31.8, -43.4)
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        z = 1.55 - i * 0.28
        if lod:
            S.skrzynka(b, a, y0, y1, ZP, z, 'lakier', gora='woda-struga', boki=dict(E=None) if i else None)
            continue
        S.skrzynka(b, a, y0, y0 + 0.35, ZP, z + 0.22, 'lakier', boki=dict(E=None, W='lakier' if i == 3 else None))
        S.skrzynka(b, a, y1 - 0.35, y1, ZP, z + 0.22, 'lakier', boki=dict(E=None, W='lakier' if i == 3 else None))
        S.skrzynka(b, b + 0.35, y0 + 0.35, y1 - 0.35, ZP, z + 0.02, 'lakier', gora='zloto', boki=dict(S=None, N=None))
        S.grupa()
        S.f([V(b + 0.35, y0 + 0.35, z), V(a, y0 + 0.35, z), V(a, y1 - 0.35, z), V(b + 0.35, y1 - 0.35, z)], 'woda-struga')
        S.skrzynka(b + 1.2, a - 1.2, y1 + 0.25, y1 + 1.15, ZP, ZP + 1.0, 'zywoplot', gora='zywoplot-2')
    if not lod:
        S.skrzynka(3.0, 3.4, y0, y1, ZP, 1.95, 'lakier')
        E.rurociag(S, 0, [V(4.6, (y0 + y1) / 2, -0.3), V(4.6, (y0 + y1) / 2, 1.75), V(2.6, (y0 + y1) / 2, 1.75)], 0.55, kolnierze=False, obejmy=[(1, 0.5)])


def estakada(S, lod):
    """Rury z pierwszego osadnika do rowów nad drogą wewnętrzną."""
    z = 6.0
    for k, (ya, yb) in enumerate(((7.2, -0.4), (9.8, 12.6))):
        E.rurociag(S, lod, [V(-15.4, ya, 1.9), V(-12.4, ya, z), V(1.5, ya, z), V(5.0, yb, z), V(8.4, yb, z), V(10.4, yb, 2.2)], 0.62, kolana=1.6, kolnierze=False, n=6, obejmy=[(1, 0.25), (1, 0.75)])
    if lod:
        return
    for x in (-10.6, 0.4):
        for y in (6.0, 11.0):
            S.belka(V(x, y, ZP), V(x, y + (0.5 if y < 8 else -0.5), z - 0.9), 0.42, 0.42, 'lakier')
        S.skrzynka(x - 0.3, x + 0.3, 5.6, 11.4, z - 1.05, z - 0.66, 'rama', spod='rama')
        S.skrzynka(x - 0.34, x + 0.34, 5.5, 5.62, z - 1.0, z - 0.74, 'zloto', spod='zloto')


def reszta(S, lod):
    E.plac(S, B, lod, 104, 104, wjazdy=[WJAZD], oczko=8.6, plamy=[(33.0, -40.4, 3.4), (-9.6, 35.0, 3.4), (-9.6, 42.5, 3.4)],
           latarnie=[(23.9, -47.2, 60, 6.0), (33.6, -16.8, 180, 6.6), (9.6, -8.9, 180, 6.4), (-7.4, -4.4, 135, 5.8), (-11.4, 22.6, 90, 6.4), (2.6, 22.6, 180, 6.0), (49.6, 24.4, 180, 6.0),])
    (o1, o2, o3), r, n = OSADNIKI, R0 + 2.7, 3 if lod else E.gesto(7, 2)
    # trawniki w łukach między osadnikami: środkowy i przy kaskadzie, przy laboratorium prostokąt o obłych narożach
    E.trawnik(S, lod, wycinek(o2, r, 76, 14, n) + wycinek(o3, r, 164, 126, n)[1:] + wycinek(o1, r, -36, -76, n))
    E.trawnik(S, lod, [(-22.6, -46.3), (-0.9, -46.3)] + wycinek(o3, r, 246, 196, n) + wycinek(o2, r, -16, -66, n))
    E.trawnik(S, lod, E.obly(35.6, 49.8, -50.4, -47.4, 1.2, 1 if lod else 3))
    for k, (x, y, q, h) in enumerate(((-15.6, -14.2, 1.5, 1.3), (-12.4, -11.0, 1.1, 0.9), (-17.6, -9.6, 1.0, 0.8), (-11.7, -42.6, 1.5, 1.3), (-8.4, -44.2, 1.0, 0.8), (-15.0, -44.2, 1.0, 0.8))):      # krzewy
        E.krzew(S, lod, x, y, q, k)
    if lod:
        return
    S.skrzynka(36.6, 48.8, -50.0, -49.1, ZP, ZP + 1.0, 'zywoplot', gora='zywoplot-2', f=0.15)
    B.punkt('M_wjazd_1', ((WJAZD[0] + WJAZD[1]) / 2, -50.4, ZP), (0, -1, 0), szerokosc=7.0, wysokosc=6.0)
    B.punkt('M_lampa_ostrz_1', (JAJA[0][0], JAJA[0][1], 22.9))
    B.punkt('M_lampa_ostrz_2', (JAJA[-1][0], JAJA[-1][1], 22.9))


for lod in (0, 1):
    S = Ksztalt()

    def osadniki(S, lod):
        for i, o in enumerate(OSADNIKI):
            osadnik(S, lod, i + 1, *o)

    def jaja(S, lod):
        for i, j in enumerate(JAJA):
            jajo(S, lod, i + 1, *j)
        S.M = None

    for fn in (reszta, osadniki, rowy, jaja, pomost, hala, laboratorium, kaskada, estakada):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'oczyszczalnia', S)
zapisz(B, OUT)
