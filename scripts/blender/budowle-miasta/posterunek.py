# -*- coding: utf-8 -*-
"""MAŁY POSTERUNEK miasta Terra Nova (budowla osobna, działka 52 × 26 m, `tn-bo-posterunek`): tania wersja komisariatu na początek kolonii.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/posterunek.py -- <katalog oddania>

Z góry budynek jest tarczą policyjną ze szpicem ku ulicy, nocą obrysowaną niebieskim światłem. Obok garaż ze świetlną gwiazdą na dachu
i wieżyczka z obracającym się światłem, wokół której krążą dwa drony patrolowe.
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
B = Budowla('19', 'posterunek', 'Mały posterunek', (52.0, 26.0), 24.0, (5500, 1100))
TX, YT, YB, WT, SZPIC = -13.4, 10.6, 2.2, 8.4, 11.4         # tarcza: środek, tył, początek łuku, pół szerokości, długość łuku
H, HP = 8.6, 4.05
GX0, GX1, GY0, GY1, GH = -4.4, 14.4, -1.4, 10.6, 5.5        # garaż
WX, WY = 19.8, 5.2                                          # wieżyczka
_c = (SZPIC ** 2 - WT ** 2) / (2 * WT)                      # środek łuku boku leży po drugiej stronie osi
_R = WT + _c
_A = math.degrees(math.asin(SZPIC / _R))
prawy = lambda a: (TX - _c + _R * math.cos(a * RAD), YB - _R * math.sin(a * RAD))
lewy = lambda a: (TX + _c - _R * math.cos(a * RAD), YB - _R * math.sin(a * RAD))


def tarcza(S, lod):
    n = 3 if lod else E.gesto(8)
    ob = [lewy(_A * i / n) for i in range(n)] + [(TX, YB - SZPIC)] + [prawy(_A * i / n) for i in range(n - 1, -1, -1)]
    ob += [(TX + WT, YT)] if lod else [(TX + WT, YT - 1.4), (TX + WT - 0.42, YT - 0.42), (TX + WT - 1.4, YT)]
    ob += [(TX - WT, YT)] if lod else [(TX - WT + 1.4, YT), (TX - WT + 0.42, YT - 0.42), (TX - WT, YT - 1.4)]
    wew, zd = E.bryla_obrysu(S, lod, ob, H, 'lampa-niebieska')
    # wstęgi okien: oba łuki i boki; w prawym łuku na parterze drzwi
    m = 3 if lod else 8
    luk_l = [lewy(_A * (0.02 + 0.90 * i / m)) for i in range(m + 1)]
    luk_p = [prawy(_A * (0.92 - 0.90 * i / m)) for i in range(m + 1)]
    for p in range(2):
        z0, z1 = ZP + 1.0 + p * HP, ZP + 3.1 + p * HP
        E.wstega(S, lod, luk_l, z0, z1)
        if p:
            E.wstega(S, lod, luk_p, z0, z1)
        else:
            k = 0.36 if not lod else 0.0                    # druga tafla kończy się przed portalem
            E.wstega(S, lod, luk_p[:2] + ([tuple(u + (w - u) * k for u, w in zip(luk_p[1], luk_p[2]))] if k else []), z0, z1)
        E.wstega(S, lod, E.podziel((TX - WT, YT - 1.8), (TX - WT, YB + 0.2), 1 if lod else 4), z0, z1)
        E.wstega(S, lod, E.podziel((TX + WT - 1.9, YT), (TX - WT + 1.9, YT), 1 if lod else 6), z0, z1)
    E.wstega(S, lod, E.podziel((TX + WT, YB + 0.2), (TX + WT, YT - 1.8), 1 if lod else 4), ZP + 1.0 + HP, ZP + 3.1 + HP)
    # szpic: biała krawędź ze światłem
    if not lod:
        y = YB - SZPIC
        S.skrzynka(TX - 0.34, TX + 0.34, y - 0.22, y + 0.7, ZP, H - 0.5, 'lakier', gora='zloto', boki=dict(N=None))
        S.skrzynka(TX - 0.1, TX + 0.1, y - 0.28, y - 0.2, ZP + 0.9, H - 1.2, 'lampa-niebieska', boki=dict(N=None))
    a = 48
    x, y = prawy(a)
    M = T(x, y) @ Rz(90 - a)                                # drzwi od strony placu, prostopadle do łuku
    E.portal(S, B, lod, M @ T(0, -0.95), glebia=1.7, w=1.8, zg=3.1)
    # dach: świetlik dyspozytorni, technika, panele
    S.M = None
    if lod:
        S.skrzynka(TX - 3.4, TX + 3.4, YB - 3.0, YB + 2.6, zd, zd + 1.4, 'szklo-hali', gora='lakier')
        S.tafla([V(TX - 4.6, YT - 4.6, zd + 0.3), V(TX + 4.6, YT - 4.6, zd + 0.3), V(TX + 4.6, YT - 2.2, zd + 1.0), V(TX - 4.6, YT - 2.2, zd + 1.0)], 'solar')
        return
    ob2 = E.obly(TX - 3.6, TX + 3.6, YB - 3.4, YB + 2.6, 1.8, 3)
    S.loft([[V(*p, z) for p in ob2] for z in (zd, zd + 0.5)], 'lakier')
    for p, q in zip(ob2, ob2[1:] + ob2[:1]):
        S.tafla([V(p[0], p[1], zd + 0.55), V(q[0], q[1], zd + 0.55), V(q[0], q[1], zd + 1.75), V(p[0], p[1], zd + 1.75)], 'szklo-hali') if math.dist(p, q) > 1.4 else S.sciana(p, q, zd + 0.5, zd + 1.8, 'rama')
    w = E.odsun(ob2, 0.35, True)
    S.loft([[V(*p, zd + 1.8) for p in ob2], [V(*p, zd + 1.86) for p in w], [V(*p, zd + 2.02) for p in w], [V(*p, zd + 2.3) for p in E.odsun(ob2, -0.8, True)]], 'lakier', maty=lambda i, j: 'zloto' if i == 1 else 'lakier', kap1='dach')
    for k in range(2):
        y = YT - 5.6 + k * 2.1
        S.tafla([V(TX - 5.0, y, zd + 0.3), V(TX + 5.0, y, zd + 0.3), V(TX + 5.0, y + 1.8, zd + 0.9), V(TX - 5.0, y + 1.8, zd + 0.9)], 'solar')
        S.skrzynka(TX - 4.9, TX + 4.9, y + 1.7, y + 1.82, zd, zd + 0.82, 'rama')


def gwiazda(S, x, y, z, R, r, mat):
    """Pięcioramienna gwiazda, jeden szpic ku ulicy: rdzeń i pięć ramion, bo wklęsłego obrysu nie tnie się na trójkąty wprost."""
    P = [V(x + q * math.cos((-90 + 36 * k) * RAD), y + q * math.sin((-90 + 36 * k) * RAD), z) for k in range(10) for q in ((R if k % 2 == 0 else r),)]
    S.grupa()
    S.f([P[k] for k in range(1, 10, 2)], mat)
    for k in range(0, 10, 2):
        S.f([P[k - 1], P[k], P[k + 1]], mat)


def garaz(S, lod):
    ob = E.budynek(S, lod, GX0, GX1, GY0, GY1, GH, r=1.6, f=0.7, mat='lakier')
    if lod:
        for i, xc in enumerate((-0.4, 6.4)):
            E.brama(S, B, 1, i + 2, xc, GY0, 5.0, 3.6)
        zd = GH
    else:
        zd = GH - 0.3
        E.pas_sciany(S, ob, GH - 1.06, GH - 0.9, 0.08, 'zloto', zamk=True)
        E.pas_sciany(S, ob, ZP, ZP + 0.35, 0.1, 'rama', zamk=True, spod=False)
        for i, xc in enumerate((-0.4, 6.4)):
            S.grupa()                                       # ciemna wnęka za opuszczoną bramą
            S.f([V(xc - 2.5, GY0 - 0.03, ZP), V(xc + 2.5, GY0 - 0.03, ZP), V(xc + 2.5, GY0 - 0.03, ZP + 3.6), V(xc - 2.5, GY0 - 0.03, ZP + 3.6)], 'rama')
            S.skrzynka(xc - 1.9, xc + 1.9, GY0 - 0.08, GY0 - 0.03, ZP + 2.95, ZP + 3.25, 'lampa', boki=dict(E=None, W=None, N=None))
            E.brama(S, B, 0, i + 2, xc, GY0 - 0.06, 5.0, 3.6, okres=95 + 17 * i, pole=2.4)
        E.wstega(S, 0, E.podziel((GX1, GY0 + 2.0), (GX1, GY1 - 2.0), 4), ZP + 1.3, ZP + 3.1)
        E.wstega(S, 0, E.podziel((GX1 - 2.0, GY1), (GX0 + 1.0, GY1), 7), ZP + 1.3, ZP + 3.1)
        S.tafla([V(10.6, GY0 - 0.1, ZP + 1.3), V(13.2, GY0 - 0.1, ZP + 1.3), V(13.2, GY0 - 0.1, ZP + 3.1), V(10.6, GY0 - 0.1, ZP + 3.1)], 'okno')
    # lądowisko z gwiazdą
    x, y, n = 5.4, 4.7, 12 if lod else 26
    S.M = T(x, y)
    S.toczona([(5.0, zd), (5.0, zd + 0.62), (4.8, zd + 0.7), (0, zd + 0.7)], n, 'lakier', maty=['lakier', 'lakier', 'rama'])
    S.toczona([(4.55, zd + 0.73), (4.2, zd + 0.73)], n, 'lampa-niebieska', gl=False)
    S.M = None
    gwiazda(S, x, y, zd + 0.75, 3.5, 1.42, 'lampa-biala')


def wiezyczka(S, lod):
    M = T(WX, WY)
    S.M = M
    n = 10 if lod else 18
    prof = [(ZP, 1.75), (3.0, 1.35), (8.0, 1.1), (14.2, 1.0)]
    S.toczona([(krzywa(prof, z), z) for z in ((ZP, 5.0, 14.2) if lod else (ZP, 1.4, 3.0, 5.5, 9.0, 14.2))], n, 'lakier')
    S.toczona([(1.0, 14.0), (2.5, 15.2), (2.62, 15.45)], n, 'lakier', maty=['lakier', 'lampa-niebieska'])
    S.toczona([(2.35, 15.45), (2.35, 17.5)], n, 'rama')
    E.tafle_kolo(S, 2.5, 15.6, 17.35, 8, 'szklo-hali', M, luz=0.04)
    S.M = M
    S.toczona([(2.62, 15.45), (2.35, 15.45)], n, 'zloto', gl=False)
    S.toczona([(2.35, 17.5), (2.9, 17.55), (2.9, 17.75), (1.6, 18.35), (0.5, 18.5), (0, 18.5)], n, 'lakier', maty=['lakier', 'zloto', 'lakier', 'lakier', 'rama'])
    if not lod:
        S.toczona([(krzywa(prof, 9.0) + 0.05, 9.0), (krzywa(prof, 9.3) + 0.05, 9.3)], n, 'lampa-niebieska')
        for k in range(4):
            E.pletwa(S, M, k * 90 + 45, (ZP, 1.6, 3.4, 5.4), lambda z: krzywa(prof, z), lambda z: krzywa([(ZP, 3.1), (1.6, 2.35), (3.4, 1.75), (5.4, 1.28)], z), h0=0.34, h1=0.14)
        S.M = M @ T(1.5, 0.6)
        S.rura([V(0, 0, 18.3), V(0, 0, 21.4)], 0.06, 4, 'rama')
        S.M = None
        B.punkt('M_lampa_ostrz_1', (WX + 1.5, WY + 0.6, 21.4))
    S.M = None
    K = Ksztalt()                                           # kogut: dwie soczewki, światło obiega okolicę
    K.M = M @ T(0, 0, 18.5)
    K.toczona([(0.34, 0), (0.34, 0.3)], 8, 'rama')
    K.skrzynka(-0.42, 0.42, -0.62, 0.62, 0.3, 1.15, 'lampa-niebieska', gora='lakier', boki=dict(E='lakier', W='lakier'))
    B.dodaj(lod, 'ruch_kogut', K)
    if not lod:
        B.ruch('ruch_kogut', 'obrot', M @ V(0, 0, 18.5), (0, 0, 1), okres=3.6, cien=False, opis='Niebieskie światło na wieżyczce obraca się.')
        D = Ksztalt()
        for a, r, z in ((0, 4.2, 12.4), (150, 4.9, 13.8)):
            D.M = M @ Rz(a) @ T(r, 0, z)
            D.skrzynka(-0.42, 0.42, -0.6, 0.6, 0, 0.32, 'lakier', gora='rama', spod='lampa-niebieska')
            for sx in (-1, 1):
                D.skrzynka(min(sx * 0.4, sx * 0.95), max(sx * 0.4, sx * 0.95), -0.75, 0.75, 0.14, 0.24, 'rama', gora='rama', spod='rama')
        B.dodaj(0, 'ruch_drony', D)
        B.ruch('ruch_drony', 'obrot', M @ V(0, 0, 0), (0, 0, 1), okres=26, cien=False, opis='Dwa drony patrolowe krążą wokół wieżyczki.')


def radiowoz(S, x, y, kat):
    """Radiowóz przed garażem: niska kapsuła z niebieską belką."""
    S.M = T(x, y, ZP) @ Rz(kat)
    pr = lambda y_, a, zd, zg, k: [V(-a, y_, zd), V(a, y_, zd), V(a, y_, zd + (zg - zd) * 0.5), V(a * k, y_, zg), V(-a * k, y_, zg), V(-a, y_, zd + (zg - zd) * 0.5)]
    P = [pr(2.4, 0.9, 0.45, 0.95, 0.8), pr(1.9, 1.02, 0.32, 1.25, 0.72), pr(0.6, 1.04, 0.3, 1.62, 0.66), pr(-0.7, 1.04, 0.3, 1.55, 0.66), pr(-1.9, 1.0, 0.32, 0.98, 0.76), pr(-2.4, 0.86, 0.45, 0.78, 0.78)]
    S.loft(P, 'lakier', kap0='lampa-cicha', kap1='lampa', maty=lambda i, j: 'rama' if j == 0 else ('szklo' if j in (2, 4) and i in (1, 2) or j == 3 and i in (1, 3) else 'lakier'))
    S.skrzynka(-0.6, 0.6, -0.14, 0.14, 1.58, 1.76, 'lampa-niebieska')
    for sx in (-1, 1):
        for yy in (-1.5, 1.5):
            S.os(V(sx * 0.78, yy, 0.36), V(sx * 1.08, yy, 0.36), 0.36, 0.36, 7, 'rama', kap1='metal')
    S.M = None


def reszta(S, lod):
    E.plac(S, B, lod, 52, 26, wjazdy=[(0.4, 7.4)], oczko=6.5, r=3.6, plamy=[(-3.0, -7.6, 3.4)], latarnie=[(12.4, -10.4, 180, 4.6), (24.2, -5.4, -90, 4.0)])
    n = 3 if lod else 7
    r = _R + 1.6                                            # trawnik po lewej od szpica, po łuku tarczy
    L = [(TX + _c - r * math.cos(a * RAD), YB - r * math.sin(a * RAD)) for a in (8 + (_A - 14) * i / n for i in range(n + 1))]
    E.trawnik(S, lod, [(-24.6, L[0][1])] + ([(-24.6, -11.6)] if lod else [(-24.6, -9.4), (-24.0, -11.0), (-22.4, -11.6)]) + [(L[-1][0], -11.6)] + list(reversed(L)))
    for k, (x, y, q, h) in enumerate(((-22.6, -9.6, 1.0, 0.9), (-22.8, -5.0, 1.2, 1.2), (-19.6, -10.2, 0.8, 0.7))):      # krzewy
        E.krzew(S, lod, x, y, q, k)
    if lod:
        return
    B.punkt('M_wjazd_1', (3.9, -11.6, ZP), (0, -1, 0), szerokosc=6.6, wysokosc=5.0)
    radiowoz(S, 12.0, -6.2, 200)
    for x in (9.8, 14.2):                                   # stanowisko postojowe
        S.skrzynka(x - 0.08, x + 0.08, -9.6, -3.4, ZP, ZP + 0.03, 'zloto', boki=dict(S=None, N=None, E=None, W=None))


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, tarcza, garaz, wiezyczka):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'posterunek', S)
zapisz(B, OUT)
