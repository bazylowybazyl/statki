# -*- coding: utf-8 -*-
"""BANK miasta Terra Nova (budowla osobna, działka 52 × 52 m, `tn-bo-bank`): po jego zbudowaniu miasto może brać pożyczki.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/bank.py -- <katalog oddania>

Wieża jest stosem monet: okrągłe piętra ze złotym karbowanym brzegiem, lekko poprzesuwane, a na szczycie wielka moneta, która powoli się
obraca. Na dole kolumnada, za szkłem holu drzwi skarbca z obracającym się kołem, z boku zajezdnia konwojów.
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
B = Budowla('21', 'bank', 'Bank', (52.0, 52.0), 80.0, (8000, 1600))
CX, CY = 0.0, 4.0
C = T(CX, CY)
PD, ZA, ZG = 1.5, 7.4, 8.95                                 # posadzka holu, spód i wierzch gzymsu
RS, RG, RH = 19.5, 20.4, 15.4                               # ściana cokołu, gzyms, szkło holu
F0, F1 = 221.0, 319.0                                       # otwarty front z kolumnadą
PIETRO, GRUPY = 3.9, [(0.0, 0.0, 13.3), (1.5, 0.5, 12.8), (-0.9, 1.3, 13.2), (0.7, -0.9, 12.6)]     # po trzy piętra: przesunięcie i promień
bieg = lambda r, a, z=0.0: V(CX + r * math.cos(a * RAD), CY + r * math.sin(a * RAD), z)


def cokol(S, lod):
    n = 6 if lod else 14
    S.M = C
    # schody i podest od frontu, podmurówka dookoła
    sch = [(23.2, ZP), (23.2, 0.6), (22.6, 0.6), (22.6, 0.9), (22.0, 0.9), (22.0, 1.2), (21.4, 1.2), (21.4, PD), (RH - 0.3, PD)]
    if lod:
        sch = [(23.2, ZP), (21.4, PD), (RH - 0.3, PD)]
    S.toczona(sch, n, 'okladzina', maty=(['nawierzchnia'] * 2 if lod else ['okladzina', 'nawierzchnia'] * 4), a0=F0, a1=F1, metry=48.0, gl=False)
    m = 12 if lod else 26
    S.toczona([(RS + 0.5, ZP), (RS + 0.5, PD), (RS, PD + 0.2), (RS, ZA)], m, 'okladzina', maty=['rama', 'rama', 'okladzina'], a0=F1, a1=F0 + 360, metry=84.0)
    # gzyms ze złotym pasem i dach-ogród
    g = 14 if lod else 36
    S.toczona([(RH - 0.3 if not lod else RS, ZA), (RG, ZA), (RG, ZA + 0.5), (RG, ZG - 0.25), (RG - 0.3, ZG), (RS - 0.4, ZG)], g, 'lakier', maty=['okladzina-2', 'zloto', 'lakier', 'lakier', 'lakier'])
    S.toczona([(RS - 0.4, ZG + 0.02), (15.0, ZG + 0.02)], g, 'murawa-1', gl=False)
    S.toczona([(15.0, ZG + 0.02), (10.0, ZG + 0.02)], g, 'nawierzchnia', gl=False)
    S.M = None
    for a, s in ((F0, 1), (F1, -1)):                        # boki frontu: policzki schodów i ściany do szkła holu
        S.M = C @ Rz(a)
        S.skrzynka(RS - 0.2, 23.6, *sorted((0.0, -s * 1.3)), ZP, PD + 0.55, 'lakier', gora='zloto', f=0.0 if lod else 0.12)
        q = [V(RH, 0, PD), V(RS, 0, PD), V(RS, 0, ZA), V(RH, 0, ZA)]
        S.grupa()
        S.f(list(reversed(q)) if s > 0 else q, 'okladzina')
        S.M = None
    # okna cokołu: wysokie, w parach
    E.tafle_kolo(S, RS + 0.12, 2.9, 6.5, 8 if lod else 14, 'okno', C, luz=0.16, a0=F1 + 30, a1=F0 + 354)
    if not lod:
        S.M = C
        for i in range(14):
            a, b = [F1 + 30 + (F0 + 324 - F1) * (i + u) / 14 for u in (0.12, 0.88)]
            S.toczona([(RS + 0.05, 2.7), (RS + 0.05, 6.7)], 1, 'rama', a0=a, a1=b, gl=False)
        S.M = None
    for k in range(7):                                      # krzewy w ogrodzie na dachu
        S.M = C @ Rz(51.4 * k + 14)
        E.krzew(S, lod, 17.0, 0, 1.1 if k % 2 else 0.8, k, z=ZG + 0.02)
    S.M = None
    # kolumny
    ile = 8
    for k in range(ile):
        a = F0 + 7 + (F1 - F0 - 14) * k / (ile - 1)
        S.M = C @ Rz(a) @ T(18.7, 0)
        if lod:
            S.toczona([(0.62, PD), (0.56, ZA)], 5, 'lakier')
        else:
            S.toczona([(0.95, PD), (0.95, PD + 0.3), (0.66, PD + 0.5), (0.56, ZA - 0.55), (0.9, ZA - 0.2), (0.9, ZA)], 8, 'lakier', maty=['zloto', 'lakier', 'lakier', 'lakier', 'zloto'])
    S.M = None


def hol(S, lod):
    """Szkło holu, a za nim posadzka, światło i ściana ze skarbcem."""
    n = 6 if lod else 12
    da = (F1 - F0) / n
    for i in range(n):
        a, b = F0 + da * i, F0 + da * (i + 1)
        a_, b_ = (a, b) if lod else (a + da * 0.035, b - da * 0.035)
        drzwi = not lod and i in (2, 9)
        z0 = PD + 3.3 if drzwi else PD + 0.12
        S.tafla([bieg(RH, a_, z0), bieg(RH, b_, z0), bieg(RH, b_, ZA - 0.1), bieg(RH, a_, ZA - 0.1)], 'szklo-hali' if lod else 'szyba')
        if drzwi:
            S.tafla([bieg(RH + 0.06, a_, PD + 0.05), bieg(RH + 0.06, b_, PD + 0.05), bieg(RH + 0.06, b_, PD + 3.1), bieg(RH + 0.06, a_, PD + 3.1)], 'drzwi')
    if lod:
        return
    S.M = C
    for i in range(n + 1):
        S.M = C @ Rz(F0 + da * i)
        S.belka(V(RH, 0, PD), V(RH, 0, ZA), 0.3, 0.26, 'rama')
    for i in (2, 9):                                        # daszki nad drzwiami po bokach skarbca
        S.M = C @ Rz(F0 + da * (i + 0.5))
        S.skrzynka(RH - 0.1, RH + 1.5, -1.5, 1.5, PD + 3.12, PD + 3.34, 'lakier', gora='zloto', spod='lampa')
    S.M = None
    for x, dy in ((-6.0, 9.4), (0.0, 9.4), (6.0, 9.4), (-3.4, 14.0), (3.4, 14.0)):
        B.lampa(CX + x, CY - dy, ZA - 0.4)
    S.wn = True                                             # od tego miejsca wnętrze holu
    L = [bieg(RH - 0.05, F0 + da * i) for i in range(n + 1)]
    w = [V(CX + 8.0, CY - 4.4, 0), V(CX - 8.0, CY - 4.4, 0)]
    S.grupa()
    S.f([p + V(0, 0, PD + 0.03) for p in L + w], 'okladzina')
    S.grupa()
    S.f([p + V(0, 0, ZA - 0.08) for p in reversed(L + w)], 'okladzina-2')
    P = [L[-1], w[0], w[1], L[0]]
    for i, (p, q) in enumerate(zip(P, P[1:])):              # ściany holu, środkowa ze skarbcem
        S.grupa()
        S.f([q + V(0, 0, PD), p + V(0, 0, PD), p + V(0, 0, ZA - 0.08), q + V(0, 0, ZA - 0.08)], 'okladzina-2' if i == 1 else 'okladzina-3')
    for x in (-6.0, 0.0, 6.0):
        S.skrzynka(CX + x - 2.0, CX + x + 2.0, CY - 9.6, CY - 9.2, ZA - 0.32, ZA - 0.2, 'lampa', spod='lampa')
    for x in (-7.4, 7.4):                                   # lady
        S.skrzynka(CX + x - 2.4, CX + x + 2.4, CY - 9.4, CY - 8.2, PD, PD + 1.1, 'lakier', gora='zloto', f=0.1)
    # skarbiec: okrągłe drzwi z ryglami, koło się obraca
    y, zc = CY - 4.4, PD + 2.95
    M = T(CX, y, zc) @ E.Matrix.Rotation(90 * RAD, 4, 'X')      # oś Z układu patrzy na −Y
    S.M = M
    S.toczona([(2.75, 0.0), (2.75, 0.3), (2.35, 0.42), (2.2, 0.3), (0.0, 0.3)], 20, 'metal', maty=['zloto', 'zloto', 'rama', 'metal'])
    S.toczona([(3.3, 0.06), (3.0, 0.06)], 20, 'lampa', gl=False)
    for k in range(8):
        S.M = M @ Rz(k * 45 + 22.5)
        S.belka(V(1.45, 0, 0.36), V(2.15, 0, 0.36), 0.26, 0.2, 'zloto', kap=True)
    S.M = None
    K = Ksztalt()
    K.wn = True
    K.M = M
    K.toczona([(0.34, 0.3), (0.34, 0.78), (0, 0.78)], 8, 'zloto')
    for k in range(5):
        K.M = M @ Rz(k * 72)
        K.belka(V(0.2, 0, 0.66), V(1.15, 0, 0.66), 0.13, 0.13, 'zloto', kap=True)
    K.M = M
    K.toczona([(1.02, 0.58), (1.16, 0.66), (1.02, 0.74), (0.9, 0.66), (1.02, 0.58)], 14, 'zloto')
    S.wn = False
    B.dodaj(0, 'ruch_kolo', K)
    B.ruch('ruch_kolo', 'wahadlo', M @ V(0, 0, 0.6), (0, -1, 0), okres=22, zakres=300, postoj=0.18, cien=False, opis='Koło na drzwiach skarbca.')


def wieza(S, lod):
    """Dwanaście pięter w czterech przesuniętych grupach; brzeg stropu jak karbowany brzeg monety."""
    n, m = (10, 10) if lod else (20, 18)
    for i in range(12):
        dx, dy, R = GRUPY[i // 3]
        M = C @ T(dx, dy)
        z, rw = ZG + i * PIETRO, R - 1.35
        S.M = M
        if lod:
            S.toczona([(R, z + 3.05), (R, z + 3.88), (rw if i % 3 < 2 else 0, z + 3.9)], n, 'zloto', maty=['zloto', 'lakier'])
            E.tafle_kolo(S, rw, z, z + 3.2, m, 'okno', M, luz=0.01)
            continue
        S.toczona([(rw, z), (rw, z + 3.0), (R - 0.02, z + 3.02), (R - 0.02, z + 3.88), (rw if i % 3 < 2 else 0, z + PIETRO)], n, 'lakier', maty=['rama', 'okladzina-2', 'rama', 'lakier'])      # pod przesuniętą grupą strop jest pełny
        E.tafle_kolo(S, R + 0.05, z + 3.1, z + 3.8, n, 'zloto-karb', M, luz=0.13)
        E.tafle_kolo(S, rw + 0.12, z + 0.35, z + 2.9, m, 'okno', M, luz=0.03)
    S.M = None


def moneta(lod):
    """Moneta na szczycie: rant, pole i strzałka w górę ze znaku Terra Novy."""
    n = 14 if lod else 32
    dx, dy, _ = GRUPY[3]
    z = ZG + 12 * PIETRO
    M = C @ T(dx, dy)
    S = Ksztalt()
    S.M = M
    R = 13.0
    if lod:
        S.toczona([(9.4, z), (R, z + 0.5), (R, z + 1.75), (0, z + 1.75)], n, 'zloto', maty=['rama', 'zloto', 'zloto'])
    else:
        S.toczona([(9.4, z), (R, z + 0.5), (R, z + 1.7), (R - 0.25, z + 2.0), (R - 1.15, z + 2.0), (R - 1.15, z + 1.72), (R - 1.6, z + 1.72), (0, z + 1.72)], n, 'zloto', maty=['rama', 'zloto', 'zloto', 'zloto', 'zloto', 'lampa-cicha', 'zloto'], gl=True)
        E.tafle_kolo(S, R + 0.06, z + 0.62, z + 1.6, 36, 'zloto-karb', M, luz=0.2)
        S.M = M
        S.toczona([(8.9, z + 1.76), (8.6, z + 1.76)], n, 'rama', gl=False)
    zz = z + (1.95 if lod else 1.8)
    for P in ([(0, 7.6), (-6.0, -4.4), (-3.7, -4.4), (0, 3.1)], [(0, 7.6), (0, 3.1), (3.7, -4.4), (6.0, -4.4)], [(0, 0.6), (-2.1, -4.4), (0, -3.0)], [(0, 0.6), (0, -3.0), (2.1, -4.4)]):
        S.grupa()
        S.f([V(x, y, zz) for x, y in P], 'lampa-biala')
    S.M = None
    B.dodaj(lod, 'ruch_moneta', S)
    if not lod:
        B.ruch('ruch_moneta', 'obrot', M @ V(0, 0, z), (0, 0, 1), okres=96, cien=True, opis='Moneta na szczycie powoli się obraca.')
        B.punkt('M_lampa_ostrz_1', tuple(M @ V(0, 0, z + 1.75)))


def konwoje(S, lod):
    """Zajezdnia z boku i opancerzony wóz na podjeździe."""
    x0, x1, y0, y1, h = 16.2, 24.6, 6.0, 17.0, 5.7
    ob = E.budynek(S, lod, x0, x1, y0, y1, h, r=1.4, f=0.7, mat='lakier')
    xc = 20.0
    if not lod:
        S.grupa()
        S.f([V(xc - 2.4, y0 - 0.03, ZP), V(xc + 2.4, y0 - 0.03, ZP), V(xc + 2.4, y0 - 0.03, ZP + 3.9), V(xc - 2.4, y0 - 0.03, ZP + 3.9)], 'rama')
        E.pas_sciany(S, ob, h - 1.06, h - 0.9, 0.08, 'zloto', zamk=True)
        S.skrzynka(18.6, 22.4, 10.0, 13.4, h - 0.3, h + 0.5, 'okladzina-2', gora='rama', f=0.12)
    E.brama(S, B, lod, 2, xc, y0 - 0.06, 4.8, 3.9, okres=125, pole=2.6)
    S.M = T(20.2, -4.6, ZP) @ Rz(180)
    if lod:
        S.skrzynka(-1.25, 1.25, -3.2, 3.2, 0.4, 2.7, 'lakier-2', gora='lakier')
        S.M = None
        return
    pr = lambda y, a, zd, zg, k: [V(-a, y, zd), V(a, y, zd), V(a, y, zd + (zg - zd) * 0.6), V(a * k, y, zg), V(-a * k, y, zg), V(-a, y, zd + (zg - zd) * 0.6)]
    W = [pr(3.3, 1.25, 0.5, 2.7, 0.86), pr(-1.2, 1.25, 0.5, 2.8, 0.86), pr(-1.5, 1.22, 0.5, 2.5, 0.82), pr(-2.9, 1.15, 0.5, 1.7, 0.86), pr(-3.5, 1.05, 0.55, 1.45, 0.88)]
    S.loft(W, 'lakier-2', kap0='rama', kap1='rama', gl=False, maty=lambda i, j: 'rama' if j == 0 else ('szklo' if (i == 2 and j in (2, 3, 4)) else ('zloto' if i == 0 and j in (1, 5) else 'lakier-2')))
    for sx in (-1, 1):
        for yy in (-2.2, 0.9, 2.3):
            S.os(V(sx * 0.95, yy, 0.52), V(sx * 1.32, yy, 0.52), 0.52, 0.52, 7, 'rama', kap1='metal')
    S.skrzynka(-0.9, 0.9, -3.56, -3.46, 0.9, 1.1, 'lampa', boki=dict(N=None))
    S.M = None


def reszta(S, lod):
    E.plac(S, B, lod, 52, 52, wjazdy=[(-7.0, 7.0), (16.6, 22.5)], oczko=6.5, r=3.2, plamy=[(0.0, -20.8, 3.4)], latarnie=[(-10.4, -21.8, 180, 4.6), (11.4, -21.8, 180, 4.6), (24.6, -13.0, -90, 4.2)])
    n = 3 if lod else E.gesto(8)
    # trawniki w narożach po łuku cokołu
    L = [tuple(bieg(RS + 2.4, 101 + 68 * i / n))[:2] for i in range(n + 1)]
    E.trawnik(S, lod, [(L[0][0], 24.7), (-22.6, 24.7), (-24.7, 22.6), (-24.7, L[-1][1])] + list(reversed(L)))
    L = [tuple(bieg(24.6, 217 + 11 * i / n))[:2] for i in range(n + 1)]
    E.trawnik(S, lod, [(-24.7, L[0][1] - 1.0), (-24.7, -22.6), (-22.6, -24.7), (L[-1][0], -24.7)] + list(reversed(L)))
    for k, (x, y, q, h) in enumerate(((-22.4, 21.8, 1.5, 1.4), (-17.0, 22.8, 1.1, 1.0), (-22.8, 16.4, 1.0, 0.9), (-22.8, -21.6, 1.3, 1.2), (-17.6, -22.8, 1.0, 0.9))):
        E.krzew(S, lod, x, y, q, k)
    for x in (-13.6, 13.6):
        E.krzew(S, lod, x, -17.8, 1.2, 3, z=ZP + 0.62)
    if lod:
        return
    B.punkt('M_wjazd_1', (19.5, -24.6, ZP), (0, -1, 0), szerokosc=5.8, wysokosc=5.0)
    B.punkt('M_wejscie', (CX, CY - RH - 1.0, PD), (0, -1, 0))
    for x in (-13.6, 13.6):                                 # okrągłe donice przy schodach
        S.M = T(x, -17.8)
        S.toczona([(1.5, ZP), (1.7, ZP + 0.8), (1.45, ZP + 0.8), (1.45, ZP + 0.65), (0, ZP + 0.65)], 12, 'lakier', maty=['lakier', 'zloto', 'lakier', 'zywoplot'])
    S.M = None


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, cokol, hol, wieza, konwoje):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-10s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'bank', S)
    moneta(lod)
zapisz(B, OUT)
