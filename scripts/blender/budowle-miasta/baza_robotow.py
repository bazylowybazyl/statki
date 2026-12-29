# -*- coding: utf-8 -*-
"""BAZA ROBOTÓW miasta Terra Nova (budowla osobna, działka 104 × 104 m, `tn-bo-baza-robotow`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/baza_robotow.py -- <katalog oddania>

Amfiteatr dla robotów: dwa łukowe skrzydła z tarasami, na których humanoidalne ładują się w rzędach (turkusowa listwa — ładuje,
bursztynowa — miejsce wolne), w osi szklana wieża z robotami na półkach i windą. Z przodu plac, wiaty ładowania i warsztat techników
z ramieniem serwisowym. Ciężkich na razie nie ma: w miejsce wozów na kołach przyjdą mechy, dla nich zostają pas na placu i wiaty.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('17', 'baza-robotow', 'Baza robotów', (104.0, 104.0), 34.0, (14000, 2800))
CX, CY = 0.0, -7.0                                          # środek placu i łuków
R1, R2, R3, RZ = 32.0, 37.0, 42.0, 47.0                     # ściany tarasów i tył skrzydła
Z1, Z2, Z3 = 3.0, 5.8, 8.8
SKRZYDLA = [(14.0, 72.0), (108.0, 166.0)]
WX, WY, RW = 0.0, 33.0, 8.7                                 # szklana wieża: dziesięciokąt o wierzchołkach co 36°
ZW0, HK, PIETER = 8.8, 3.9, 5
WJAZD = (-4.2, 4.2)
C = T(CX, CY)
bieg = lambda r, a, x=0.0, y=0.0: V(x + r * math.cos(a * RAD), y + r * math.sin(a * RAD), 0)
los = lambda k: math.fmod(abs(math.sin((k + 0.37) * 78.233) * 43758.5453), 1.0)
ku_srodkowi = lambda r, a, z: C @ Rz(a) @ T(r, 0, z) @ Rz(-90)


# ------------------------------------------------------------------------------------------------ skrzydła z tarasami
def skrzydlo(S, lod, nr, a0, a1):
    n = 7 if lod else 14
    S.M = C
    S.lukowa([(R1, ZP), (RZ, ZP), (RZ - 0.5, Z3), (R3, Z3), (R3, Z2), (R2, Z2), (R2, Z1), (R1, Z1)], a0, a1, n, 'okladzina',
             maty={0: None, 1: None, 2: 'dach', 3: 'rama', 4: 'nawierzchnia', 5: 'rama', 6: 'nawierzchnia', 7: 'rama'}, konce='okladzina')
    S.toczona([(RZ, ZP), (RZ - 0.5, Z3)], n, 'okladzina', a0=a0, a1=a1, metry=48.0)
    for r, z in ((R1, Z1), (R2, Z2), (R3, Z3)):
        S.toczona([(r - 0.05, z - 0.12), (r - 0.05, z - 0.42 if lod else z - 0.34)], n, 'lampa-energii', a0=a0, a1=a1)
        if not lod and z < Z3:
            S.toczona([(r + 0.5, z + 0.03), (r + 0.22, z + 0.03)], n, 'zloto', a0=a0, a1=a1, gl=False)
    # biały żagiel dachu nad tyłem skrzydła
    S.lukowa([(40.2, 11.15), (RZ + 0.8, 8.95), (RZ + 0.8, 9.45), (40.0, 11.75)], a0 - 0.6, a1 + 0.6, n, 'lakier', maty={0: 'okladzina-2', 3: 'zloto'}, konce='lakier')
    S.M = None
    zeb = 3 if lod else 6
    for k in range(zeb + 1):                                # żebra z tyłu niosą dach
        a = a0 + 1.2 + (a1 - a0 - 2.4) * k / zeb
        E.pletwa(S, C, a, (ZP, 9.0) if lod else (ZP, 3.0, 9.0), lambda z: RZ - 0.4, lambda z: RZ + 1.9 - 1.25 * (z / 9.0) ** 0.7, h0=0.55, h1=0.3)
        if lod:
            continue
        S.M = C @ Rz(a)                                     # słupek pod przednią krawędzią dachu
        S.belka(V(R3 + 0.5, 0, Z3), V(41.0, 0, 11.1), 0.24, 0.3, 'rama')
        S.M = None
    if lod:
        E.okna(S, 1, *[tuple(bieg(RZ - 0.4, a, CX, CY))[:2] for a in (a0 + 3, a0 + 4)], 5.4, 7.2, 1)
    else:
        for k in range(zeb):                                # okna techniki od ulicy
            a, b = [a0 + 1.2 + (a1 - a0 - 2.4) * (k + u) / zeb for u in (0.2, 0.8)]
            E.okna(S, 0, tuple(bieg(RZ - 0.26, a, CX, CY))[:2], tuple(bieg(RZ - 0.26, b, CX, CY))[:2], 5.2, 7.4, 4)
    for j in range(3):                                      # panele na żaglu
        a, b = [a0 + 4 + (a1 - a0 - 8) * (j + u) / 3 for u in (0.06, 0.94)]
        for t0, t1 in ((0.12, 0.5), (0.54, 0.92)):
            p = lambda a_, t: C @ (bieg(40.0 + (RZ + 0.8 - 40.0) * t, a_) + V(0, 0, 11.75 + (9.45 - 11.75) * t + (0.45 if lod else 0.12)))
            S.tafla([p(b, t0), p(a, t0), p(a, t1), p(b, t1)], 'solar')
    # stanowiska ładowania: listwa na ścianie między robotami, płytka pod wolnym miejscem
    for t, (rs, z) in enumerate(((R1, ZP), (R2, Z1), (R3, Z2))):
        r = rs - 0.8
        ile = int((a1 - a0 - 2.4) * RAD * r / 2.0)
        for i in range(ile):
            a = a0 + 1.2 + (a1 - a0 - 2.4) * (i + 0.5) / ile
            wolne = los(nr * 211 + t * 57 + i * 3.1) < 0.13
            if lod:
                continue
            if not wolne:
                B.robot(ku_srodkowi(r, a, z), (17, 15, 18)[t], 4, cien=3.5)      # każdy taras innego rodzaju
            S.M = ku_srodkowi(rs - 0.05, a + 0.5 * (a1 - a0 - 2.4) / ile, z)
            S.grupa()
            S.f([V(-0.09, 0, 0.35), V(0.09, 0, 0.35), V(0.09, 0, 2.05), V(-0.09, 0, 2.05)], 'lampa-energii')
            if wolne:
                S.M = ku_srodkowi(r, a, z)
                S.f([V(-0.42, -0.4, 0.05), V(0.42, -0.4, 0.05), V(0.42, 0.35, 0.05), V(-0.42, 0.35, 0.05)], 'lampa-cicha')
            S.M = None


# ------------------------------------------------------------------------------------------------ wieża z półkami
def wieza(S, lod):
    M = T(WX, WY)
    W = lambda k, r=RW: (WX + r * math.cos(k * 36 * RAD), WY + r * math.sin(k * 36 * RAD))
    # parter: ściana bez pola frontowego (tam brama na plac), drzwi na galerie tarasów
    S.grupa()
    for k in range(10):
        if k != 7 or lod:
            S.sciana(W(k), W(k + 1), ZP, ZW0, 'okladzina')
    ap, pol = RW * math.cos(18 * RAD), RW * math.sin(18 * RAD)
    F = T(WX, WY - ap)
    if not lod:
        S.M = F
        E.otwor_bramy(S, -pol, pol, 0, ZP, ZW0, [(0, 4.2, 4.2)], glebia=3.0)
        S.M = None
        E.okna(S, 0, (-pol + 0.5, 0), (pol - 0.5, 0), 5.9, 7.9, 3, 'szklo-hali', M=F)
    E.brama(S, B, lod, 2, 0, 0, 4.2, 4.2, M=F, okres=130)
    for k in (0, 1, 2, 3, 4, 6, 8):
        if lod and k % 2:
            continue
        a, b = V(*W(k, RW), 0), V(*W(k + 1, RW), 0)
        E.okna(S, lod, tuple(a.lerp(b, 0.14))[:2], tuple(a.lerp(b, 0.86))[:2], 6.0, 7.8, 3, 'okno')
    for k in (9, 5):                                        # drzwi na galerie dwóch tarasów
        a, b = V(*W(k, RW + 0.12), 0), V(*W(k + 1, RW + 0.12), 0)
        for z in (Z1, Z2):
            p, q = a.lerp(b, 0.3), a.lerp(b, 0.7)
            S.tafla([p + V(0, 0, z + 0.05), q + V(0, 0, z + 0.05), q + V(0, 0, z + 2.3), p + V(0, 0, z + 2.3)], 'drzwi')
    for s in (1, -1):                                       # galerie od wieży do tarasów
        a = 72.0 if s > 0 else 108.0
        for z, r0, r1 in ((Z1, R1, R2), (Z2, R2, R3)):
            P = [tuple(bieg(r0, a, CX, CY))[:2], tuple(bieg(r1, a, CX, CY))[:2], W(0 if s > 0 else 5), W(9 if s > 0 else 6)]
            S.pryzmat(P if s > 0 else list(reversed(P)), z - 0.45, z, 'lakier', gora='nawierzchnia', dol=None if lod else 'rama')
    # półki: płyty pięter, słupy w wierzchołkach, szyby między nimi
    zt = ZW0 + PIETER * HK
    S.M = M
    for i in range(PIETER + 1):
        z = ZW0 + i * HK
        prof = [(RW - 0.3, z - 0.42), (RW + 0.12, z - 0.42), (RW + 0.12, z)]
        if i < PIETER:
            prof.append((2.7, z))
        S.toczona((prof if not lod else prof[1:])[:-1 if i < PIETER else None], 10, 'lakier', maty=(['lakier'] if not lod else []) + ['zloto' if i in (0, PIETER) else 'lakier'], gl=False)
        S.wn = True                                         # za szybą: podłoga i sufit półki, światło z pierścienia lamp
        if i < PIETER:
            S.toczona(prof[-2:], 10, 'rama', gl=False)
            for k in range(0 if lod else 5):
                q = M @ Rz(k * 72 + 36 * i) @ V(6.0, 0, z + HK - 0.7)
                B.lampa(q.x, q.y, q.z)
        if i and not lod:                                   # sufit z pierścieniem światła
            S.toczona([(5.9, z - 0.43), (6.5, z - 0.43)], 10, 'lampa', gl=False)
            S.toczona([(2.7, z - 0.4), (RW - 0.3, z - 0.4)], 10, 'okladzina-2', gl=False)
        S.wn = False
    for k in range(10):
        S.M = M @ Rz(k * 36)
        S.belka(V(RW - 0.06, 0, ZW0), V(RW - 0.06, 0, zt - 0.4), 0.42, 0.42, 'rama')
    S.M = None
    for i in range(PIETER):
        E.tafle_kolo(S, RW - 0.12, ZW0 + i * HK + 0.06, ZW0 + (i + 1) * HK - 0.48, 10, 'szyba', M, luz=0.045)
    # dach wieży: kaptur ze złotą krawędzią, świetlik i antena
    S.M = M
    n = 10 if lod else 20
    S.toczona([(RW + 0.12, zt), (RW + 0.35, zt + 0.35), (RW - 0.6, zt + 1.25), (4.2, zt + 1.9), (0, zt + 1.95)], 10, 'lakier', maty=['zloto', 'lakier', 'lakier', 'rama'], gl=False)
    S.toczona([(1.5, zt + 1.9), (1.2, zt + 2.6), (0.3, zt + 2.9), (0.16, zt + 5.2), (0, zt + 5.2)], 8, 'lakier', maty=['rama', 'lakier', 'lakier', 'zloto'])
    S.M = None
    B.punkt('M_lampa_ostrz_1', (WX, WY, zt + 5.2)) if not lod else None
    A = Ksztalt()                                           # antena, która rozdziela zadania
    A.M = M @ T(0, 0, zt + 3.6)
    A.lukowa([(3.0, -0.35), (3.16, -0.35), (3.16, 0.35), (3.0, 0.35)], -62, 62, 5 if lod else 9, 'lakier', maty={3: 'lampa-energii'}, konce='zloto')
    A.belka(V(0.1, 0, 0), V(3.05, 0, 0), 0.2, 0.16, 'rama')
    A.belka(V(-1.7, 0, 0), V(-0.1, 0, 0), 0.4, 0.4, 'rama', kap=True)
    B.dodaj(lod, 'ruch_antena', A)
    if not lod:
        B.ruch('ruch_antena', 'obrot', M @ V(0, 0, zt + 3.6), (0, 0, 1), okres=11, cien=False, opis='Antena na wieży rozsyła robotom zadania.')
    # roboty na półkach, po dwa w polu, i winda w środku
    S.wn = True
    for i in range(PIETER):
        for k in range(20):
            zajete = los(i * 17 + k * 5.3 + 2) >= 0.26
            X = M @ Rz(k * 18 + 9) @ T(6.7, 0, ZW0 + i * HK + 0.03) @ Rz(90)
            if zajete and not lod:
                B.robot(X @ T(0, 0, 0.02), (16, 15, 18)[i % 3], 4)
            if not lod:
                S.M = X
                S.grupa()
                S.f([V(-0.62, -0.62, 0.02), V(0.62, -0.62, 0.02), V(0.62, 0.62, 0.02), V(-0.62, 0.62, 0.02)], 'lampa-energii' if zajete else 'lampa-cicha')
                S.M = None
        if lod:
            S.M = M
            S.toczona([(7.2, ZW0 + i * HK + 0.05), (6.2, ZW0 + i * HK + 0.05)], 10, 'lampa-energii', gl=False)
            S.M = None
    if lod:
        S.wn = False
        return
    S.M = M
    for k in range(4):
        S.M = M @ Rz(k * 90 + 45)
        S.belka(V(2.5, 0, ZW0), V(2.5, 0, zt - 0.4), 0.22, 0.22, 'zloto')
    S.M = None
    S.wn = False
    L = Ksztalt()
    L.wn = True
    L.M = M @ T(0, 0, ZW0)
    L.toczona([(2.3, 0.06), (2.3, 0.4), (0, 0.4)], 8, 'zloto', maty=['zloto', 'rama'], gl=False)
    L.M = None
    for x in (-0.75, 0.75):
        B.robot(M @ T(x, 0, ZW0 + 0.4) @ Rz(90 * x), 15, 0, 'ruch_winda')
    B.dodaj(0, 'ruch_winda', L)
    B.ruch('ruch_winda', 'przesuw', M @ V(0, 0, ZW0), (0, 0, 1), okres=54, zakres=HK * (PIETER - 1), postoj=0.12, cien=False, opis='Winda rozwozi roboty po półkach.')


# ------------------------------------------------------------------------------------------------ plac
def plac(S, lod):
    n = 16 if lod else 32
    S.M = C
    S.toczona([(13.2, ZP), (13.2, ZP + 0.3), (12.7, ZP + 0.42), (0, ZP + 0.42)], n, 'lakier', maty=['lakier', 'lakier', 'rama'])
    S.toczona([(13.26, ZP + 0.24), (13.26, ZP + 0.04)][::-1], n, 'lampa-energii')
    S.toczona([(26.6, ZP + 0.03), (26.3, ZP + 0.03)], 22 if lod else 44, 'zloto', gl=False)
    S.toczona([(16.6, ZP + 0.03), (16.3, ZP + 0.03)], n, 'lampa-energii', gl=False)
    if not lod:
        for k in range(12):                                 # pas dookoła placu: tędy będą wychodzić mechy
            S.toczona([(21.6, ZP + 0.03), (21.4, ZP + 0.03)], 2, 'zloto', a0=k * 30 + 4, a1=k * 30 + 16, gl=False)
    S.M = None
    for i in range(6):                                      # zmiana czeka w szyku na płytkach ładowania
        for j in range(4):
            x, y = CX + (i - 2.5) * 2.9, CY + (j - 1.5) * 3.2
            if not lod:
                B.robot(T(x, y, ZP + 0.47), 15, 4, cien=4)
            S.grupa()
            S.f([V(x - 0.7, y - 0.7, ZP + 0.47), V(x + 0.7, y - 0.7, ZP + 0.47), V(x + 0.7, y + 0.7, ZP + 0.47), V(x - 0.7, y + 0.7, ZP + 0.47)], 'lampa-energii')


# ------------------------------------------------------------------------------------------------ wiaty i warsztat
def wiaty(S, lod):
    for k in range(3):
        x, y, w, g = -45.6 + k * 7.6, -37.0, 6.4, 11.0
        n = 4 if lod else E.gesto(8)
        luk = lambda yy, d: [V(x + w * (i / n - 0.5), yy, 4.5 + 1.5 * math.sin(math.pi * i / n) ** 0.9 + d) for i in range(n + 1)]
        S.loft([luk(y - g / 2, 0.22), luk(y + g / 2, 0.22)], 'lakier', zamk=False)
        S.loft([luk(y + g / 2, 0), luk(y - g / 2, 0)], 'okladzina-2', zamk=False)
        S.loft([luk(y - g / 2, 0), luk(y - g / 2, 0.22)], 'zloto', zamk=False, gl=False)
        S.loft([luk(y + g / 2, 0.22), luk(y + g / 2, 0)], 'zloto', zamk=False, gl=False)
        for yy in (y - 3.6, y + 3.6):                       # noga w kształcie Y
            S.belka(V(x, yy, ZP), V(x, yy, 3.0), 0.5, 0.7, 'lakier')
            if not lod:
                for s in (-1, 1):
                    S.belka(V(x, yy, 2.8), V(x + s * 2.6, yy, 5.1), 0.3, 0.4, 'rama')
        S.skrzynka(x - 2.6, x + 2.6, y - 4.6, y + 4.6, ZP, ZP + 0.12, 'rama', gora='rama')
        if lod:
            continue
        S.skrzynka(x - 0.35, x + 0.35, y - 2.2, y + 2.2, ZP, 2.2, 'rama', gora='zloto')      # słup ładowania między stanowiskami
        for s in (-1, 1):
            S.grupa()
            a, b = x + s * 0.4, x + s * 0.4
            Q = [V(a, y - 1.6, 0.8), V(b, y + 1.6, 0.8), V(b, y + 1.6, 1.9), V(a, y - 1.6, 1.9)]
            S.f(Q if s > 0 else [Q[1], Q[0], Q[3], Q[2]], 'lampa-energii')
        for s in (-1, 1):                                   # oba stanowiska wolne: bursztynowa listwa
            S.grupa()
            S.f([V(x + s * 1.55 - 0.14, y - 3.6, ZP + 0.14), V(x + s * 1.55 + 0.14, y - 3.6, ZP + 0.14), V(x + s * 1.55 + 0.14, y + 3.6, ZP + 0.14), V(x + s * 1.55 - 0.14, y + 3.6, ZP + 0.14)], 'lampa-cicha')


def warsztat(S, lod):
    x0, x1, y0, y1, h = 27.0, 48.6, -47.4, -28.0, 8.4
    ob = E.budynek(S, lod, x0, x1, y0, y1, h, r=2.2, f=0.9, mat='lakier')
    M = T(x0, -34.4) @ Rz(-90)                              # brama na plac, w lewo
    E.brama(S, B, lod, 3, 0, -0.06, 5.0, 4.6, M=M, okres=120)
    if lod:
        E.okna(S, 1, (x0 + 2.4, y0), (x1 - 2.4, y0), 1.4, 6.2, 1, 'szklo-hali')
        E.swietlik(S, 1, x0 + 3, x1 - 3, -44.2, -40.2, h, h=1.2)
        E.swietlik(S, 1, x0 + 3, x1 - 3, -36.4, -32.4, h, h=1.2)
        S.grupa()
        S.f([V(16.8, -44.0, ZP + 0.1), V(23.2, -44.0, ZP + 0.1), V(23.2, -37.2, ZP + 0.1), V(16.8, -37.2, ZP + 0.1)], 'rama')
        return
    E.pas_sciany(S, ob, 6.6, 6.78, 0.09, 'zloto', zamk=True)
    E.pas_sciany(S, ob, ZP, ZP + 0.35, 0.1, 'rama', zamk=True, spod=False)
    E.okna(S, 0, (x0 + 2.4, y0), (x1 - 2.4, y0), 1.4, 6.0, 8, 'szklo-hali')
    E.okna(S, 0, (x1, y0 + 2.4), (x1, y1 - 2.4), 1.4, 3.8, 6)
    E.okna(S, 0, (x1 - 2.4, y1), (x0 + 2.4, y1), 1.4, 3.8, 7)
    for yy in (-44.2, -36.4):
        E.swietlik(S, 0, x0 + 3, x1 - 3, yy, yy + 4.0, h, h=1.2, n=5)
    for k, yy in enumerate((-31.0, -39.4)):
        E.wentylator(S, B, 0, k + 1, x1 - 4.0 - 7 * k, yy + 0.2 if k else yy, h - 0.3, 0.9, 0.5, okres=2.2 + 0.3 * k)
    E.portal(S, B, 0, T(x0 - 1.1, -42.6) @ Rz(-90), glebia=1.6, w=1.8, zg=3.1)
    # stanowisko serwisowe: ramię przegląda robota
    px, py = 20.0, -40.6
    S.skrzynka(px - 3.2, px + 3.2, py - 3.4, py + 3.4, ZP, ZP + 0.16, 'rama', gora='rama')
    for a, b in ((-3.1, -2.9), (2.9, 3.1)):
        S.skrzynka(px + a, px + b, py - 3.3, py + 3.3, ZP + 0.16, ZP + 0.2, 'zloto', boki=dict(S=None, N=None, E=None, W=None))
    B.robot(T(px, py - 0.2, ZP + 0.16) @ Rz(20), 17, 4, cien=3)
    ax, ay = px - 4.6, py + 3.6
    S.M = T(ax, ay)
    S.toczona([(1.0, ZP), (1.0, 0.8), (0.75, 1.1)], 10, 'rama', maty=['rama', 'zloto'])
    S.M = None
    kier = math.degrees(math.atan2(px - ax, -(py - ay)))    # ramię w spoczynku patrzy −Y, obrót ku robotowi
    M = T(ax, ay) @ Rz(kier)
    P1, P2 = V(0, 0.9, 4.4), V(0, -3.3, 4.0)
    A = Ksztalt()
    A.M = M
    A.toczona([(0.75, 1.1), (0.7, 1.7), (0, 1.75)], 10, 'lakier')
    A.belka(V(0, 0, 1.5), P1, 0.62, 0.7, 'lakier')
    A.os(P1 + V(-0.55, 0, 0), P1 + V(0.55, 0, 0), 0.5, 0.5, 8, 'rama', kap0='zloto', kap1='zloto')
    B.dodaj(0, 'ruch_ramie_1', A)
    B.ruch('ruch_ramie_1', 'wahadlo', M @ V(0, 0, 1.1), (0, 0, 1), okres=17, zakres=44, postoj=0.16, cien=False, opis='Ramię serwisowe obraca się nad robotem.')
    D = Ksztalt()
    D.M = M
    D.belka(P1, P2, 0.44, 0.5, 'lakier')
    D.belka(P2 + V(0, 0.1, 0), P2 + V(0, -0.35, -1.0), 0.3, 0.3, 'rama', kap=True)
    D.skrzynka(-0.2, 0.2, P2.y - 0.55, P2.y - 0.25, P2.z - 1.25, P2.z - 1.0, 'lampa-energii', spod='lampa-energii')
    B.dodaj(0, 'ruch_ramie_2', D)
    B.ruch('ruch_ramie_2', 'wahadlo', M @ P1, M.to_3x3() @ V(1, 0, 0), okres=9, zakres=16, postoj=0.1, rodzic='ruch_ramie_1', cien=False, opis='Przedramię schyla się do robota.')


def reszta(S, lod):
    E.plac(S, B, lod, 104, 104, wjazdy=[WJAZD], oczko=8.6, plamy=[(24.6, -34.4, 3.6), (0.0, 22.4, 3.4)],
           latarnie=[(-9.6, -46.4, 90, 6.2), (9.6, -46.4, -90, 6.2), (-26.8, -28.6, 135, 6.4), (27.8, -22.0, -135, 6.2), (-31.0, -46.4, 180, 5.4)])
    if not lod:
        B.punkt('M_wjazd_1', (0, -50.4, ZP), (0, -1, 0), szerokosc=8.0, wysokosc=6.0)
    # trawniki: przy ulicy po obu stronach wjazdu i w tylnych narożach, po łuku skrzydeł
    for a, b in ((-49.6, -12.4), (13.0, 25.6)):
        E.trawnik(S, lod, E.obly(a, b, -50.3, -48.2, 0.9, 1 if lod else 2))
        if not lod:
            S.skrzynka(a + 1.2, b - 1.2, -49.9, -49.0, ZP, ZP + 1.0, 'zywoplot', gora='zywoplot-2')
    n = 4 if lod else E.gesto(9)
    for s in (1, -1):
        L = [tuple(bieg(RZ + 2.9, 70 - 42 * i / n, CX, CY))[:2] for i in range(n + 1)]
        P = [(50.2, L[-1][1])] + [(50.2, 46.4), (49.1, 49.1), (46.4, 50.2)] + [(L[0][0], 50.2)] + L
        E.trawnik(S, lod, P if s > 0 else [(-x, y) for x, y in reversed(P)])
        for k, (x, y, r) in enumerate(((40.6, 41.0, 1.9), (44.4, 36.6, 1.3), (36.0, 45.0, 1.3), (47.0, 29.0, 1.2))):
            E.krzew(S, lod, s * x, y, r, k + (2 if s > 0 else 0))


for lod in (0, 1):
    S = Ksztalt()

    def skrzydla(S, lod):
        for i, (a, b) in enumerate(SKRZYDLA):
            skrzydlo(S, lod, i, a, b)

    for fn in (reszta, skrzydla, wieza, plac, wiaty, warsztat):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'baza-robotow', S)
zapisz(B, OUT)
