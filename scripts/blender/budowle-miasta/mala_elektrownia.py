# -*- coding: utf-8 -*-
"""MAŁA ELEKTROWNIA miasta Terra Nova (budowla osobna na start kolonii, działka 52 × 52 m, `tn-bo-mala-elektrownia`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/mala_elektrownia.py -- <katalog oddania>

Jeden reaktor pod kopułą, jedna chłodnia z parą, hala turbiny i dwa transformatory: ta sama rodzina co wielka elektrownia, ale
sylwetka z jednym kominem mówi od razu, która jest która.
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
B = Budowla('12', 'mala-elektrownia', 'Mała elektrownia', (52.0, 52.0), 45.0, (8000, 1600))
RX, RY, RR = -9.4, 7.4, 11.2                                # reaktor: środek i promień pierścienia
CX, CY = 14.6, 13.0                                         # chłodnia
HX0, HX1, HY0, HY1, HZ = 2.6, 23.4, -15.0, -2.6, 8.6         # hala turbiny
BRAMY = [(8.0, 5.4, 5.2), (15.6, 5.4, 5.2)]
WJAZD = (5.4, 18.2)


def reaktor(S, lod):
    M = T(RX, RY)
    n = 20 if lod else 42
    S.M = M
    if lod:                                                 # mur łamie się pod żebrami, bo inaczej wychodzi przed okna
        S.toczona([(RR, ZP), (RR, 4.7)], 12, 'lakier', faza=15)
    else:
        S.toczona([(RR + 0.25, ZP), (RR + 0.25, ZP + 0.45), (RR, ZP + 0.55), (RR, 4.7)], n, 'lakier', maty=['rama', 'rama', 'lakier'])
    S.toczona([(RR, 4.7), (10.5, 5.4), (9.3, 5.9)] if lod else [(RR, 4.7), (RR - 0.18, 5.12), (10.6, 5.42), (9.3, 5.95)], n, 'lakier')
    if not lod:
        S.toczona([(RR, 4.28), (RR + 0.09, 4.32), (RR + 0.09, 4.5), (RR, 4.54)], n, 'zloto')
    # bęben ze szkła i kopuła
    S.toczona([(9.1, 5.9), (9.1, 8.3)], n, 'rama')
    E.tafle_kolo(S, 9.24, 6.12, 8.16, 20 if lod else 24, 'szklo-hali', M, luz=0.05)
    S.M = M
    kr = lambda t: (9.5 * math.cos(t * RAD), 8.95 + 6.3 * math.sin(t * RAD))
    if lod:
        S.toczona([(9.7, 8.3), (9.7, 8.9)] + [kr(t) for t in (18, 38, 58, 75)], n, 'lakier')
        S.toczona([(2.6, 14.9), (2.4, 15.7), (0, 15.7)], 8, 'rama', maty=['rama', 'lampa-cicha'])
        for i in range(6):
            S.M = M @ Rz(i * 60 + 30)
            S.loft([[V(kr(t)[0] + 0.12, s * 0.34, kr(t)[1] + 0.12) for s in (-1, 1)] for t in (2, 26, 50, 75)], 'rama', zamk=False)
        for i in range(12):                                 # pierścień: żebra i okna jednym polem
            S.M = M @ Rz(i * 30 + 15)
            S.loft([[V(r, s * 0.34, z) for s in (-1, 1)] for r, z in ((RR + 0.2, ZP), (RR + 0.2, 4.8), (9.4, 6.05))], 'rama', zamk=False)
        S.M = M
        S.toczona([(RR + 0.09, 4.26), (RR + 0.09, 4.54)], n, 'zloto')
        E.tafle_kolo(S, RR + 0.12, 1.5, 3.7, 12, 'okno', M, luz=0.1, a0=15, a1=375, pomin=(1, 2, 8))
        S.M = None
        return
    S.toczona([(9.1, 8.28), (9.74, 8.4), (9.74, 8.72), (9.5, 8.95)], n, 'lakier', maty=['rama', 'zloto', 'lakier'])
    S.toczona([kr(t) for t in (0, 13, 27, 41, 55, 67, 77)], n, 'lakier')
    S.toczona([(2.6, 14.75), (2.7, 15.5), (2.45, 15.75), (1.75, 15.75), (1.75, 15.5), (0, 15.5)], 18, 'rama', maty=['rama', 'zloto', 'rama', 'rama', 'lampa-cicha'])
    for i in range(6):                                      # żebra kopuły biegną z pierścienia aż do korony
        S.M = M @ Rz(i * 60 + 30)
        S.zebro([V(kr(t)[0] - 0.1, 0, kr(t)[1] - 0.1) for t in E.gesciej((1, 14, 28, 44, 61, 77))], 0.62, 0.34, 'rama', zloto='zloto', linia=0.09)
        S.M = M @ Rz(i * 60)
        E.pasek(S, [V(kr(t)[0], 0, kr(t)[1]) for t in E.gesciej((4, 16, 30, 45, 61, 76))], 0.17)
    # pierścień: żebra co 30 stopni, w polach okna sterowni, od tyłu żaluzje
    prof = [(RR - 0.4, ZP), (RR + 0.24, ZP), (RR + 0.24, 4.85), (10.7, 5.62), (9.3, 6.12), (RR - 1.9, 5.7)]
    for i in range(12):
        S.M = M
        a = i * 30 + 15
        S.lukowa(prof, a - 1.7, a + 1.7, 1, 'rama', maty={0: None, 4: None, 5: None}, konce='rama')
        S.lukowa([(RR + 0.24, ZP + 0.9), (RR + 0.3, ZP + 0.9), (RR + 0.3, 4.4), (RR + 0.24, 4.4)], a - 0.4, a + 0.4, 1, 'zloto', maty={0: None, 3: None})
        if i == 8:                                          # wejście
            continue
        b0, b1 = a + 3.0, a + 27.0
        sr = (a + 15) % 360
        if 20 < sr < 100:                                   # za chłodnią: kratownice wymiennika
            for z in (1.5, 2.3, 3.1):
                S.lukowa([(RR - 0.05, z), (RR + 0.22, z), (RR - 0.05, z + 0.42)], b0 + 3, b1 - 3, 3, 'metal', maty={2: None})
            continue
        S.lukowa([(RR, 1.35), (RR + 0.08, 1.35), (RR + 0.08, 3.85), (RR, 3.85)], b0, b1, 4, 'rama', maty={3: None})
        for k_ in range(3):
            u0, u1 = b0 + 0.9 + k_ * 7.55, b0 + 0.9 + k_ * 7.55 + 7.0
            q = lambda u, z: V((RR + 0.19) * math.cos(u * RAD), (RR + 0.19) * math.sin(u * RAD), z)
            S.tafla([q(u0, 1.55), q(u1, 1.55), q(u1, 3.65), q(u0, 3.65)], 'okno')
    S.M = None
    B.punkt('M_lampa_ostrz_1', (RX, RY - 2.1, 15.75))


HIP = lambda z: 5.4 * math.sqrt(1 + ((z - 19.5) / 13.6) ** 2)


def chlodnia(S, lod):
    M = T(CX, CY)
    n = 14 if lod else 30
    S.M = M
    zs = (2.4, 8, 14, 20, 27) if lod else (2.4, 5.2, 8.6, 12.4, 16.4, 20.4, 23.8, 26.6)
    S.toczona([(HIP(z), z) for z in zs], n, 'lakier')
    if lod:
        S.toczona([(HIP(27), 27), (HIP(27) - 0.5, 27), (5.0, 21), (0, 21)], n, 'rama', maty=['lakier', 'rama', 'rama'])
        for z in (26.3, 23.4, 4.9):
            S.toczona([(HIP(z) + 0.1, z), (HIP(z + 0.5) + 0.1, z + 0.5)], n, 'zloto')
        E.tafle_kolo(S, 8.0, ZP, 2.4, 12, 'zar', M, luz=0.02)
        S.M = M
        S.toczona([(9.9, ZP), (9.9, 0.95), (9.4, 0.95)], n, 'okladzina-2')
        S.M = None
        return
    r = HIP(26.6)
    S.toczona([(r, 26.6), (r + 0.28, 26.75), (r + 0.28, 27.3), (r + 0.05, 27.5), (r - 0.45, 27.5)], n, 'lakier', maty=['zloto', 'zloto', 'lakier', 'lakier'])
    S.toczona([(r - 0.45, 27.5), (HIP(21) - 0.5, 21), (0, 21)], n, 'rama')
    for z in (23.6, 4.9):
        q = HIP(z)
        S.toczona([(q + 0.07, z), (HIP(z + 0.32) + 0.07, z + 0.32)], n, 'zloto')
    S.toczona([(HIP(2.4) - 0.7, 2.38), (HIP(2.4), 2.4)], n, 'rama')
    # stopa: skrzyżowane podpory, za nimi żar wymiennika
    rs, rg = HIP(2.4) - 0.25, 9.35
    for i in range(18):
        a0, a1, a2 = [(i + u) * 20 * RAD for u in (0, 0.5, 1)]
        g = V(rs * math.cos(a1), rs * math.sin(a1), 2.5)
        for a in (a0, a2):
            S.pret(V(rg * math.cos(a), rg * math.sin(a), ZP), g, 0.19, 'rama')
    E.tafle_kolo(S, 7.75, ZP + 0.1, 2.35, 18, 'zar', M, luz=0.02)
    S.M = M
    S.toczona([(10.0, ZP), (9.95, 0.95), (9.55, 0.95), (9.55, ZP + 0.05)], n, 'okladzina-2')
    S.M = None
    B.punkt('M_para_1', (CX, CY, 26.4), promien=5.1, wysokosc=30.0)
    B.punkt('M_lampa_ostrz_2', (CX + r + 0.1, CY, 27.4))


def hala(S, lod):
    y0, y1 = HY0, HY1
    if lod:
        E.budynek(S, 1, HX0, HX1, y0, y1, HZ, r=1.4, f=1.2)
        for k, (xc, w, h) in enumerate(BRAMY):
            S.grupa()
            S.f([V(xc - w / 2 - 0.4, y0 - 0.1, ZP), V(xc + w / 2 + 0.4, y0 - 0.1, ZP), V(xc + w / 2 + 0.4, y0 - 0.1, ZP + h + 0.4), V(xc - w / 2 - 0.4, y0 - 0.1, ZP + h + 0.4)], 'rama')
            E.brama(S, B, 1, k + 1, xc, y0 - 0.1, w, h)
            S.skrzynka(xc - w / 2 - 0.5, xc + w / 2 + 0.5, y0 - 0.45, y0 - 0.1, ZP + h + 0.25, ZP + h + 0.5, 'zloto', boki=dict(N=None))
        E.pas_sciany(S, E.obly(HX0, HX1, y0, y1, 1.4, 1), HZ - 1.5, HZ - 1.25, 0.1, 'zloto', zamk=True, spod=False)
        E.okna(S, 1, (HX0, -4.6), (HX0, -10.6), 4.6, 6.4, 1)
        E.okna(S, 1, (19.4, y0), (22.0, y0), 3.4, 5.4, 1)
        E.swietlik(S, 1, HX0 + 3, HX1 - 3, -11.4, -8.6, HZ, 1.0)
        E.okna(S, 1, (HX1, y0 + 2), (HX1, y1 - 2), 2.0, 4.6, 1)
        S.skrzynka(HX0 + 3, HX0 + 9, -6.4, -4.4, HZ - 0.1, HZ + 0.8, 'rama')
        return
    # front z otworami bram: ściana prosta między obłymi narożami, reszta bryły bez pola frontu
    r = 1.5
    ob = E.obly(HX0, HX1, y0, y1, r, 3)
    pole = len(ob) - 1                                       # odcinek od ostatniego punktu lewego naroża do pierwszego prawego = front
    S.loft([[V(*p, z) for p in ob] for z in (ZP, HZ - 1.1)], 'okladzina', maty=lambda i, j: None if j == pole else 'okladzina')
    E.otwor_bramy(S, HX0 + r, HX1 - r, y0, ZP, HZ - 1.1, BRAMY, glebia=3.4)
    prog = [(0, HZ - 1.1), (-0.32, HZ - 0.34), (-1.1, HZ), (-1.55, HZ)]
    S.loft([[V(*p, z) for p in (E.odsun(ob, d, True) if d else ob)] for d, z in prog], 'lakier')
    w = E.odsun(ob, -1.55, True)
    S.loft([[V(*p, HZ) for p in w], [V(*p, HZ - 0.3) for p in w]], 'lakier', kap1='dach', gl=False)
    E.pas_sciany(S, ob, HZ - 1.34, HZ - 1.16, 0.09, 'zloto', zamk=True)
    for k, (xc, bw, h) in enumerate(BRAMY):
        E.brama(S, B, 0, k + 1, xc, y0, bw, h, okres=(150, 190)[k])
    E.okna(S, 0, (19.4, y0), (22.0, y0), 3.4, 5.4, 2)
    E.okna(S, 0, (HX1, y0 + 2.2), (HX1, y1 - 2.2), 2.2, 4.9, 5)
    E.okna(S, 0, (HX0, -4.6), (HX0, -10.6), 4.6, 6.4, 4)
    for x in (HX0 + 1.9, HX0 + 8.1, HX0 + 14.3):
        E.swietlik(S, 0, x, x + 5.2, -13.0, -9.6, HZ - 0.3, 1.0, n=2)
    S.skrzynka(HX0 + 2.0, HX0 + 9.2, -7.6, -4.7, HZ - 0.3, HZ + 0.55, 'okladzina-2', gora='rama', f=0.12)
    for i in range(3):
        E.wentylator(S, B, 0, i + 1, HX0 + 3.4 + i * 2.2, -6.15, HZ + 0.55, 0.9, 0.5, okres=(2.2, 2.6, 2.4)[i])
    S.skrzynka(16.5, 21.2, -7.4, -5.0, HZ - 0.3, HZ + 1.2, 'metal', gora='rama', f=0.14)
    for k in range(4):
        S.skrzynka(16.9 + k * 1.05, 17.55 + k * 1.05, -7.5, -7.4, HZ + 0.05, HZ + 0.9, 'rama')


def rury(S, lod):
    for y, z in ((9.4, 3.5), (12.2, 3.5)):                   # reaktor → chłodnia (końce schowane w bryłach)
        E.rurociag(S, lod, [V(0.0, y, z), V(8.4, y + 0.8, z)], 0.72, kolnierze=False, obejmy=[(0, 0.42), (0, 0.6)])
    E.rurociag(S, lod, [V(-0.6, 2.4, 3.6), V(5.2, -0.4, 3.6), V(5.2, -3.0, 3.6)], 0.62, kolana=1.6, kolnierze=False, obejmy=[(0, 0.45)])      # reaktor → hala
    if lod:
        return
    E.rurociag(S, lod, [V(21.2, 5.6, 1.0), V(21.2, 0.6, 1.0), V(21.2, 0.6, 4.2), V(21.2, -2.6, 4.2)], 0.5, kolana=1.1, obejmy=[(0, 0.6)])
    E.rurociag(S, lod, [V(19.6, 5.2, 1.0), V(19.6, 0.2, 1.0), V(19.6, 0.2, 3.4), V(19.6, -2.9, 3.4)], 0.4, kolana=1.0, kolnierze=False)


def rozdzielnia(S, lod):
    E.kanal(S, lod, (HX0 + 0.1, -12.6), (-6.2, -12.6))
    a = E.transformator(S, lod, -9.4, -12.6, 90)
    b = E.transformator(S, lod, -17.2, -12.6, 90)
    # bramka linii: dwa słupy i belka z trzema izolatorami wiszącymi nad transformatorami
    for x in (-13.3, -21.2):
        for y in (-18.6, -6.6):
            S.belka(V(x, y, ZP), V(x, y * 0.96 - 0.5, 9.4), 0.42, 0.42, 'rama')
        S.skrzynka(x - 0.28, x + 0.28, -19.4, -5.8, 9.2, 9.9, 'rama', gora='zloto', spod='rama')
        if not lod:
            for t in (a if x > -15 else b):
                S.pret(t, V(x, t.y, 9.2), 0.05, 'rama')
    if lod:
        return
    for p, q in zip(a, b):
        S.pret(V(-13.3, p.y, 9.2), V(-21.2, q.y, 9.2), 0.05, 'rama')
        S.pret(V(-21.2, q.y, 9.2), V(-23.3, q.y, 2.5), 0.05, 'rama')
        E.izolator(S, -23.3, q.y, ZP + 1.0, 1.25)
    S.skrzynka(-24.2, -22.5, -14.9, -10.3, ZP, ZP + 1.0, 'metal', gora='rama', f=0.1)       # głowice kablowe: stąd linia idzie pod ziemią
    S.barierka([V(-20.6, -20.6, ZP), V(-5.0, -20.6, ZP), V(-5.0, -17.0, ZP)], h=1.2, co=3.9, r=0.055, srodkowa=False)


def reszta(S, lod):
    E.plac(S, B, lod, 52, 52, wjazdy=[WJAZD], plamy=[(RX, -7.6, 5.4), (11.8, -19.4, 8.2)], latarnie=[(-3.9, -22.2, -90, 5.2), (22.6, 3.2, -90, 4.8)])
    E.portal(S, B, lod, T(RX, RY - RR - 1.5), glebia=2.6)
    for x, y in ((-22.0, 17.4), (-18.0, 21.8)):             # zbiorniki paliwa w narożu
        E.zbiornik(S, lod, x, y, 1.75, 7.2)
    if not lod:
        E.rurociag(S, 0, [V(-21.0, 16.8, 1.3), V(-16.6, 14.4, 1.3)], 0.28, kolnierze=False, obejmy=[(0, 0.5)])
        E.rurociag(S, 0, [V(-17.6, 20.8, 1.3), V(-14.6, 16.2, 1.3)], 0.28, kolnierze=False, obejmy=[(0, 0.5)])


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, reaktor, chlodnia, hala, rury, rozdzielnia):
        p = S.trojkaty()
        fn(S, lod)
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'mala-elektrownia', S)
zapisz(B, OUT)
