# -*- coding: utf-8 -*-
"""PRZYCHODNIA miasta Terra Nova (budowla osobna, działka 52 × 52 m, `tn-bo-przychodnia`): tania wersja szpitala na początek kolonii.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/przychodnia.py -- <katalog oddania>

Budynek jest krzyżem, więc z góry od razu widać, co to jest; nocą krzyż rysuje zielona linia po krawędzi dachu. W środku poczekalnia
pod szklaną kopułą. Z przodu ogród ze stawem i lądowisko z aerokaretką, przy wejściu obracający się świetlny krzyż.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V  # noqa: E402
import tn_elementy as E  # noqa: E402
import tn_zielen  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('18', 'przychodnia', 'Przychodnia', (52.0, 52.0), 20.0, (8000, 1600))
CX, CY = 0.0, 3.4
RAMIONA = (20.6, 18.2, 20.6, 18.4)                          # wschód, tył, zachód, front: od środka do końca ramienia
W, RO, RI = 6.6, 4.2, 2.4                                   # pół szerokości ramienia, narożnik zewnętrzny i wklęsły
H, HP = 8.8, 4.15                                           # krawędź dachu, wysokość piętra
RK = 7.7                                                    # bęben kopuły
C = T(CX, CY)
kat = lambda r, a: (r * math.cos(a * RAD), r * math.sin(a * RAD))


def ramie(L, n):
    """Obrys jednego ramienia wzdłuż +X, od połowy wklęsłego naroża do połowy następnego."""
    luk = lambda cx, cy, r, a0, a1, m: [(cx + r * math.cos((a0 + (a1 - a0) * i / m) * RAD), cy + r * math.sin((a0 + (a1 - a0) * i / m) * RAD)) for i in range(m + 1)]
    m = max(1, n // 2)
    return (luk(W + RI, -W - RI, RI, 135, 90, m) + luk(L - RO, -W + RO, RO, -90, 0, n) + luk(L - RO, W - RO, RO, 0, 90, n) + luk(W + RI, W + RI, RI, 270, 225, m))


def obrys(lod):
    n = 1 if lod else E.gesto(5, 2)
    P = []
    for k, L in enumerate(RAMIONA):
        c, s = kat(1, 90 * k)
        P += [(CX + x * c - y * s, CY + x * s + y * c) for x, y in ramie(L, n)[:-1]]
    return P, len(P) // 4


def bryla(S, lod):
    ob, m = obrys(lod)
    ring = lambda d, z: [V(*p, z) for p in (E.odsun(ob, d, True) if d else ob)]
    if lod:
        S.loft([ring(0, ZP), ring(0, H - 0.5), ring(-0.7, H)], 'lakier')
    else:
        S.loft([ring(0.1, ZP), ring(0.1, ZP + 0.4)], 'rama')
        S.loft([ring(0, ZP + 0.4), ring(0, H - 0.75), ring(-0.22, H - 0.22), ring(-0.72, H), ring(-0.8, H)], 'lakier')
        S.loft([ring(0.05, H - 1.05), ring(0.05, H - 0.89)], 'zloto', gl=False)
        S.loft([ring(-1.16, H), ring(-1.16, H - 0.4)], 'lakier', gl=False)
    S.loft([ring(-0.7 if lod else -0.8, H + (0.03 if lod else 0.0)), ring(-1.16, H + (0.03 if lod else 0.0))], 'lampa-zielona', gl=False)     # świetlny krzyż na dachu
    wew, zd = E.odsun(ob, -1.16, True), H if lod else H - 0.4
    S.grupa()
    for k in range(4):                                      # połać w czterech kawałkach dookoła bębna
        luk = [V(CX + r * math.cos((90 * k + a) * RAD), CY + r * math.sin((90 * k + a) * RAD), zd) for a, r in ((45, RK * math.cos(15 * RAD)), (30, RK), (0, RK), (-30, RK), (-45, RK * math.cos(15 * RAD)))]      # po bokach dwunastokątnego bębna
        S.f([V(*wew[(k * m + i) % len(wew)], zd) for i in range(m + 1)] + luk, 'dach')
    # wstęgi okien: dookoła każdego ramienia, na dwóch piętrach; na końcu frontowym parter jest wejściem
    for k, L in enumerate(RAMIONA):
        S.M = C @ Rz(90 * k)
        x0, x1 = W + RI + 0.5, L - RO
        n = 1 if lod else 5                                 # tyle, ile odcinków ma naroże muru: inaczej wychodzi między ramami
        bok = [x0 + (x1 - x0) * i / (1 if lod else 4) for i in range((1 if lod else 4) + 1)]
        pts = [(x, -W) for x in bok] + [(L - RO + RO * math.cos(a * RAD), -W + RO + RO * math.sin(a * RAD)) for a in (-90 + 90 * i / n for i in range(1, n + 1))]
        kon = [(L, -W + RO + (2 * W - 2 * RO) * i / (1 if lod else 3)) for i in range(1, 1 if lod else 3)]
        pts = pts + kon + [(x, -y) for x, y in reversed(pts)]
        for p in range(2):
            z0, z1 = ZP + 1.0 + p * HP, ZP + 3.1 + p * HP
            ciag = []                                       # z bliska kolejne tafle to jedna wstęga po łuku, przerywana portalem i garażem
            for i, (a, b) in enumerate(zip(pts, pts[1:])):
                sr = (a[1] + b[1]) / 2
                if k == 3 and p == 0 and abs(sr) < 3.1 and a[0] > L - 1.0:
                    continue                                # portal
                if k == 0 and p == 0 and sr < 0 and a[0] < x1 - 0.1 and abs(a[1] - b[1]) < 0.01:
                    continue                                # garaż karetki
                if S.poziom < 0:
                    if ciag and ciag[-1][-1] == a:
                        ciag[-1].append(b)
                    else:
                        ciag.append([a, b])
                    continue
                t = (V(*b, 0) - V(*a, 0)).normalized()
                nr = V(t.y, -t.x, 0)
                q = lambda pt, d, z: V(pt[0] + nr.x * d, pt[1] + nr.y * d, z)
                if not lod:
                    S.grupa()
                    e = t * 0.02                            # zakładka na złączu ram
                    S.f([q(a, 0.06, z0 - 0.18) - e, q(b, 0.06, z0 - 0.18) + e, q(b, 0.06, z1 + 0.18) + e, q(a, 0.06, z1 + 0.18) - e], 'rama')
                g = t * (0.06 if not lod else 0.0)
                S.tafla([q(a, 0.13, z0) + g, q(b, 0.13, z0) - g, q(b, 0.13, z1) - g, q(a, 0.13, z1) + g], 'okno')
            for c in ciag:
                E.wstega(S, 0, c, z0, z1)
        S.M = None


def dach(S, lod):
    """Zieleń na bocznych ramionach, panele i technika na tylnym, taras na frontowym."""
    z = H if lod else H - 0.4
    for s in (-1, 1):
        x0, x1 = sorted((CX + s * 10.6, CX + s * 18.4))
        S.skrzynka(x0, x1, CY - 4.6, CY + 4.6, z, z + 0.3, 'lakier-2', gora='murawa-1', f=0.0 if lod else 0.8)
        for k, (dx, dy, r) in enumerate(((2.0, -2.6, 1.0), (5.6, 1.8, 1.25), (3.2, 2.9, 0.8))):
            E.krzew(S, lod, x0 + dx, CY + s * dy, r, k + (3 if s > 0 else 0), z=z + 0.25)
    for k in range(2 if lod else 3):
        y = CY + 10.0 + k * 2.5
        S.tafla([V(-3.8, y, z + 0.35), V(3.8, y, z + 0.35), V(3.8, y + 2.1, z + 0.95), V(-3.8, y + 2.1, z + 0.95)], 'solar')
        if not lod:
            S.skrzynka(-3.7, 3.7, y + 1.98, y + 2.12, z, z + 0.86, 'rama')
    if lod:
        return
    S.skrzynka(CX - 3.4, CX + 0.4, CY - 14.6, CY - 11.4, z, z + 1.15, 'okladzina-2', gora='rama', f=0.12)
    E.wentylator(S, B, 0, 1, CX - 2.4, CY - 13.0, z + 1.15, 0.72, 0.4, okres=2.1)
    E.wentylator(S, B, 0, 2, CX - 0.6, CY - 13.0, z + 1.15, 0.72, 0.4, okres=2.4)


def kopula(S, lod):
    """Bęben i kopuła ze szkła nad poczekalnią; w środku galeria, recepcja i dwa drzewa."""
    n = 12
    zd, z1, z2, z3, z4 = H - 0.4, H + 0.35, H + 2.1, H + 4.3, H + 5.7
    r1, r2, r3 = RK - 0.35, 5.7, 2.5
    S.M = C
    szk = 'szklo-hali' if lod else 'szyba'
    S.toczona([(RK, zd), (RK, z1), (r1 + 0.1, z1)], n, 'lakier', maty=['lakier', 'zloto'])
    for (ra, za), (rb, zb) in (((r1, z1), (r1, z2)), ((r1, z2 + 0.1), (r2, z3)), ((r2, z3 + 0.05), (r3, z4))):
        E.tafle_kolo(S, ra, za, zb, n, szk, C, r1=rb, luz=0.025)
        S.M = C
    S.toczona([(r3 + 0.12, z4 - 0.06), (r3 + 0.12, z4 + 0.2), (1.2, z4 + 0.55), (0, z4 + 0.6)], n, 'lakier', maty=['zloto', 'lakier', 'lakier'])
    if lod:
        return
    S.toczona([(r1 + 0.1, z2 - 0.08), (r1 + 0.14, z2 + 0.14)], n, 'lakier')
    for k in range(n):                                      # żebra: cztery główne białe, reszta grafitowa
        S.M = C @ Rz(k * 30)
        gl = k % 3 == 0
        S.zebro([(r1 - 0.06, 0, z1), (r1 - 0.06, 0, z2), (r2 - 0.04, 0, z3), (r3 - 0.02, 0, z4)], 0.5 if gl else 0.16, 0.3 if gl else 0.12, 'lakier' if gl else 'rama', zloto='zloto' if gl else None, linia=0.1)
    S.M = C
    # wnętrze: światło z listwy nad galerią i spod galerii
    for k in range(6):
        for r, z in ((6.2, ZP + HP + 2.6), (5.8, ZP + HP - 0.7)):
            x, y = kat(r, k * 60 + 30)
            B.lampa(CX + x, CY + y, z)
    S.wn = True
    S.toczona([(6.9, H - 0.1), (6.9, ZP + 0.1)], n, 'okladzina-2')
    S.pierscien(0, 6.9, ZP + 0.12, n, 'nawierzchnia')
    S.toczona([(6.9, H - 0.1), (RK, H - 0.1)][::-1], n, 'lakier', gl=False)
    zg = ZP + HP
    S.toczona([(4.9, zg - 0.35), (4.9, zg)][::-1], n, 'zloto', gl=False)
    S.toczona([(6.9, zg), (4.9, zg)], n, 'okladzina', gl=False)
    S.toczona([(4.98, zg + 1.0), (4.98, zg)], n, 'szklo', gl=False)
    S.toczona([(6.86, zg + 2.9), (6.86, zg + 2.65)], n, 'lampa', gl=False)
    S.toczona([(2.1, ZP + 0.1), (2.1, ZP + 1.2), (1.5, ZP + 1.2), (1.5, ZP + 0.1)], 12, 'lakier', maty=['lakier', 'zloto', 'okladzina-2'])
    for a, h in ((52, 6.8), (228, 5.6)):
        x, y = kat(3.5, a)
        S.M = C @ T(x, y)
        S.toczona([(0.9, ZP + 0.1), (0.9, ZP + 0.65), (0, ZP + 0.65)], 7, 'lakier', maty=['lakier', 'zywoplot'])
        tn_zielen.drzewko(0, CX + x, CY + y, ZP + 0.6, h, 'smukle', int(a), 0.35)
    S.M = None
    S.wn = False


def wejscie(S, lod):
    """Portal na końcu frontowego ramienia, biały daszek ze złotą krawędzią, obracający się krzyż przy ulicy."""
    yf = CY - RAMIONA[3]
    E.portal(S, B, lod, T(CX, yf - 1.2), glebia=1.7, w=1.95, zg=2.7)
    x0, x1, y0, y1, z = CX - 5.4, CX + 5.4, yf - 4.8, yf + 0.6, 4.35
    n = 4 if lod else E.gesto(10, 2)
    luk = lambda y, d: [V(x0 + (x1 - x0) * i / n, y, z + 0.55 * math.sin(math.pi * i / n) + d) for i in range(n + 1)]
    S.loft([luk(y0, 0.24), luk(y1, 0.24)], 'lakier', zamk=False)
    S.loft([luk(y1, 0), luk(y0, 0)], 'okladzina-2', zamk=False)
    S.loft([luk(y0, 0), luk(y0, 0.24)], 'zloto', zamk=False, gl=False)
    S.loft([luk(y1, 0.24), luk(y1, 0)], 'lakier', zamk=False, gl=False)
    for x, a, b in ((x0, y1, y0), (x1, y0, y1)):
        S.f([V(x, a, z), V(x, b, z), V(x, b, z + 0.24), V(x, a, z + 0.24)], 'zloto')
    for x in (x0 + 0.5, x1 - 0.5):
        S.belka(V(x, y0 + 0.8, ZP), V(x, y0 + 0.8, z + 0.15), 0.34, 0.34, 'lakier')
        if not lod:
            S.skrzynka(x - 0.24, x + 0.24, y0 + 0.56, y0 + 1.04, ZP, ZP + 0.35, 'rama')
    if not lod:
        S.skrzynka(CX - 2.6, CX + 2.6, y0 + 1.6, y0 + 2.0, z + 0.36, z + 0.5, 'lampa', spod='lampa')
    # świetlny krzyż
    px, py = -7.4, -21.2
    rz = lambda zz, a, b: [V(px + sx * a, py + sy * b, zz) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
    S.loft([rz(ZP, 0.62, 0.42), rz(ZP + 1.0, 0.5, 0.34), rz(5.2, 0.26, 0.2)], 'lakier', kap1='zloto', gl=False)
    K = Ksztalt()
    K.M = T(px, py, 6.6)
    for a, b in ((1.35, 0.46), (0.46, 1.35)):
        K.skrzynka(-a, a, -0.3, 0.3, -b, b, 'lampa-zielona', boki=dict(E='lakier', W='lakier'), gora='lakier', spod='lakier')
    B.dodaj(lod, 'ruch_krzyz', K)
    if not lod:
        B.ruch('ruch_krzyz', 'obrot', (px, py, 6.6), (0, 0, 1), okres=12, cien=False, opis='Świetlny krzyż przy wejściu.')


def karetki(S, lod):
    """Garaż w prawym ramieniu, lądowisko z krzyżem i aerokaretka."""
    yf = CY - W
    M = T(13.0, yf)
    if not lod:
        S.grupa()
        S.f([V(10.7, yf - 0.03, ZP), V(15.3, yf - 0.03, ZP), V(15.3, yf - 0.03, ZP + 3.3), V(10.7, yf - 0.03, ZP + 3.3)], 'rama')
        S.skrzynka(11.2, 14.8, yf - 0.08, yf - 0.03, ZP + 2.7, ZP + 3.0, 'lampa', boki=dict(E=None, W=None, N=None))
    E.brama(S, B, lod, 2, 0, -0.06, 4.6, 3.3, M=M, okres=110, pole=2.6)
    lx, ly, r = 16.4, -14.4, 5.4
    n = 12 if lod else 28
    S.M = T(lx, ly)
    S.toczona([(r, ZP), (r, ZP + 0.22), (0, ZP + 0.22)], n, 'rama', maty=['lakier', 'rama'])
    S.toczona([(r - 0.35, ZP + 0.25), (r - 0.65, ZP + 0.25)], n, 'lampa-zielona', gl=False)
    if not lod:
        for x0, x1, y0, y1 in ((-3.1, 3.1, -0.85, 0.85), (-0.85, 0.85, 0.85, 3.1), (-0.85, 0.85, -3.1, -0.85)):      # krzyż na płycie
            S.grupa()
            S.f([V(x0, y0, ZP + 0.26), V(x1, y0, ZP + 0.26), V(x1, y1, ZP + 0.26), V(x0, y1, ZP + 0.26)], 'lampa-biala')
    # aerokaretka: kapsuła z czterema osłoniętymi wirnikami
    S.M = T(lx, ly, ZP + 0.26) @ Rz(28)
    P = [(-3.0, 0.35, 0.9, 1.35), (-2.5, 0.95, 0.62, 1.95), (-0.6, 1.15, 0.5, 2.2), (1.2, 1.1, 0.5, 2.1), (2.6, 0.75, 0.62, 1.55), (3.2, 0.3, 0.8, 1.15)]
    ks = lambda y, a, zd, zg: [V(-a, y, zd + (zg - zd) * 0.45), V(-a * 0.7, y, zd), V(a * 0.7, y, zd), V(a, y, zd + (zg - zd) * 0.45), V(a * 0.6, y, zg), V(-a * 0.6, y, zg)]
    Q = [ks(-y, a, c, d) for y, a, c, d in (P if not lod else (P[0], P[2], P[5]))]
    S.loft(Q, 'lakier', kap0='lakier', kap1='lakier', maty=lambda i, j: {1: 'rama'}.get(j, 'szklo' if j in (3, 4, 5) and i == len(Q) - 2 and not lod else 'lakier'))
    if not lod:
        S.skrzynka(-1.2, 1.2, -0.15, 0.15, 0.95, 1.2, 'lampa-zielona', boki=dict(S=None, N=None), gora='brak')
        for sx in (-1, 1):
            for sy in (-1.7, 1.7):
                S.M = T(lx, ly, ZP + 0.26) @ Rz(28) @ T(sx * 2.05, sy, 1.25)
                S.toczona([(0.86, -0.2), (0.9, 0.2), (0.76, 0.22), (0.74, -0.1)], 10, 'lakier', maty=['lakier', 'zloto', 'rama'])
                S.pierscien(0, 0.76, 0.02, 10, 'rama')
                S.M = T(lx, ly, ZP + 0.26) @ Rz(28)
                S.belka(V(sx * 0.8, sy * 0.8, 1.3), V(sx * 1.35, sy * 0.95, 1.25), 0.5, 0.16, 'rama')
        for sx in (-0.75, 0.75):
            S.belka(V(sx, -1.9, 0.08), V(sx, 1.9, 0.08), 0.12, 0.12, 'rama', kap=True)
            for yy in (-1.2, 1.2):
                S.belka(V(sx, yy, 0.1), V(sx * 0.7, yy, 0.6), 0.1, 0.1, 'rama')
    S.M = None


def reszta(S, lod):
    E.plac(S, B, lod, 52, 52, wjazdy=[(-3.4, 3.4), (12.6, 19.6)], oczko=6.5, r=4.0, plamy=[(CX, CY - RAMIONA[3] - 4.4, 3.6)],
           latarnie=[(8.2, -22.0, 180, 4.6), (23.2, -4.6, 135, 4.4), (-7.6, -5.4, 135, 4.2)])
    if not lod:
        B.punkt('M_wjazd_1', (16.1, -24.6, ZP), (0, -1, 0), szerokosc=6.6, wysokosc=5.0)
        B.punkt('M_lampa_ostrz_1', (CX, CY, H + 6.3))
    # ogród od frontu: trawnik ze stawem, z tyłu dwa trawniki
    r = 1 if lod else 3
    E.trawnik(S, lod, E.obly(-24.6, -9.2, -24.4, -6.4, 3.2, r))
    for s in (-1, 1):
        a, b = sorted((s * 9.4, s * 24.6))
        E.trawnik(S, lod, E.obly(a, b, 12.4, 24.6, 2.6, r))
    n = 8 if lod else 18
    S.M = T(-17.6, -15.2)
    kolo = lambda R: [(R * math.cos(2 * math.pi * i / n), R * math.sin(2 * math.pi * i / n)) for i in range(n)]
    S.toczona([(3.7, ZP), (3.7, ZP + 0.45), (3.3, ZP + 0.45), (3.3, ZP + 0.25)], n, 'lakier')
    E.lustro(S, kolo(3.3), ZP + 0.27, pasy=((0, 0), (1.5, 1.0)))
    S.M = None
    krzewy = ((-22.6, -20.6, 1.2, 1.2), (-13.0, -21.8, 1.0, 0.9), (-22.4, -9.6, 1.1, 1.0), (-12.4, -9.4, 1.3, 1.3), (13.6, 22.4, 1.2, 1.1), (21.6, 15.6, 1.3, 1.2), (22.2, 21.8, 1.0, 0.9), (-13.2, 22.2, 1.0, 0.9), (-21.8, 16.0, 1.3, 1.2), (-22.4, 22.2, 1.1, 1.0))
    for k, (x, y, q, h) in enumerate(krzewy):
        E.krzew(S, lod, x, y, q, k)
    if lod:
        return
    S.skrzynka(-23.6, -10.6, -23.7, -22.9, ZP, ZP + 0.95, 'zywoplot', gora='zywoplot-2')
    for a in (35, 145, 215, 325):                           # ławki wokół stawu
        S.M = T(-17.6, -15.2) @ Rz(a)
        S.skrzynka(4.4, 5.0, -1.0, 1.0, ZP + 0.45, ZP + 0.6, 'lakier', gora='lakier')
        S.skrzynka(4.55, 4.85, -0.8, 0.8, ZP + 0.1, ZP + 0.45, 'rama', gora='brak')
    S.M = None


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, bryla, dach, kopula, wejscie, karetki):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'przychodnia', S)
zapisz(B, OUT)
