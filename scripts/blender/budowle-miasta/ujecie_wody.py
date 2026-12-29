# -*- coding: utf-8 -*-
"""UJĘCIE WODY miasta Terra Nova (budowla osobna, działka 78 × 78 m, `tn-bo-ujecie-wody`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/ujecie_wody.py -- <katalog oddania>

Trzy wieże ciśnień jak kielichy mówią z daleka, że to woda. Z tyłu wchodzą rury z rzeki, trzy śruby Archimedesa (`ruch_sruba_*`)
podnoszą wodę do koryta, a z niego spływa do czterech filtrów. Za filtrami hala pomp pod łukowym dachem.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix  # noqa: E402
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V, krzywa  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('15', 'ujecie-wody', 'Ujęcie wody', (78.0, 78.0), 34.0, (10000, 2000))
WIEZE = [(-24.5, 9.0, 23.5, 6.6), (-13.0, 20.5, 29.5, 7.6), (-28.5, 27.0, 18.5, 5.6)]     # x, y, wysokość, promień kielicha
HX0, HX1, HY0, HY1, HH = 3.0, 34.5, 12.0, 29.0, 12.5                                      # hala pomp
FX0, FX1, FY0, FY1, ZF = 4.0, 34.0, -25.5, 3.5, 2.5                                       # blok filtrów
SRUBY = [-24.0, -18.6, -13.2]                                                              # osie śrub
WJAZD = (-7.4, 1.6)


# ------------------------------------------------------------------------------------------------ wieże ciśnień
STOPA = lambda n: [(ZP, n * 2.0 + 1.5), (ZP + 1.0, n * 1.62 + 1.0), (ZP + 2.4, n * 1.3 + 0.62), (ZP + 4.4, n * 1.12 + 0.36), (ZP + 7.0, n + 0.2)]     # grzbiet przypory


def wieza(S, lod, nr, x, y, h, r):
    M = T(x, y)
    S.M = M
    n = 13 if lod else 24
    z1 = h - r * 0.62                                       # krawędź kielicha
    zs = z1 - r * 0.95                                      # szyja
    noga = 0.24 * r + 0.55
    prof = [(noga * 2.0, ZP), (noga * 1.45, ZP + 1.6), (noga * 1.12, ZP + 4.2), (noga, ZP + (zs - ZP) * 0.55), (noga * 1.06, zs), (noga * 1.5, zs + (z1 - zs) * 0.28),
            (r * 0.66, zs + (z1 - zs) * 0.62), (r * 0.93, zs + (z1 - zs) * 0.92), (r, z1)]
    if lod:
        S.toczona([prof[k] for k in (0, 2, 4, 6, 8)] + [(r, z1 + 0.4), (r, z1 + 1.5), (r * 0.62, h - r * 0.12), (0, h)], n, 'lakier', maty=['lakier'] * 4 + ['zloto', 'rama', 'lakier', 'lakier'])
        E.tafle_kolo(S, r + 0.1, z1 + 0.5, z1 + 1.4, 14, 'szklo-hali', M, luz=0.04)
        S.M = M
        S.toczona([(noga + 0.12, zs - 1.0), (noga + 0.12, zs - 0.5)], 8, 'lampa-energii')
        for k in range(4):
            E.pletwa(S, M, k * 90 + 45, (ZP, ZP + 2.4, ZP + 6.4), lambda z: krzywa([(q[1], q[0]) for q in prof[:4]], z), lambda z: krzywa(STOPA(noga), z))
        return
    S.toczona(prof, n, 'lakier')
    # obręcz: światło od spodu, okna zbiornika, złota krawędź
    S.toczona([(r, z1), (r + 0.16, z1 + 0.06), (r + 0.16, z1 + 0.36), (r - 0.12, z1 + 0.36)], n, 'rama', maty=['rama', 'zloto', 'rama'])
    S.toczona([(r - 0.12, z1 + 0.36), (r - 0.12, z1 + 1.55)], n, 'rama')
    E.tafle_kolo(S, r - 0.02, z1 + 0.5, z1 + 1.42, 16, 'szklo-hali', M, luz=0.04)
    S.M = M
    S.toczona([(r + 0.12, z1 + 1.52), (r + 0.12, z1 + 1.78), (r * 0.9, h - r * 0.2), (r * 0.58, h - r * 0.055), (r * 0.24, h)], n, 'lakier', maty=['zloto', 'lakier', 'lakier', 'lakier'])
    S.toczona([(r * 0.24, h), (r * 0.24, h + 0.4), (r * 0.19, h + 0.5), (0, h + 0.5)], 14, 'rama', maty=['rama', 'zloto', 'rama'])
    S.toczona([(noga * 1.09, zs - 1.0), (noga * 1.09, zs - 0.62)], n, 'lampa-energii')
    for k in range(12):                                     # żłobienia kielicha i nogi
        S.M = M @ Rz(k * 30 + 15)
        E.pasek(S, [V(q[0], 0, q[1]) for q in prof[4:]], 0.17, 'zloto' if k % 3 == 1 else 'rama', d=0.07)
    for k in range(4):                                      # przypory stopy
        E.pletwa(S, M, k * 90 + 45, (ZP, ZP + 1.0, ZP + 2.4, ZP + 4.4, ZP + 7.0), lambda z: krzywa([(q[1], q[0]) for q in prof[:4]], z), lambda z: krzywa(STOPA(noga), z))
    if nr < 3:
        B.punkt('M_lampa_ostrz_%d' % nr, (x, y, h + 0.5))


# ------------------------------------------------------------------------------------------------ filtry
def filtry(S, lod):
    n = 4
    w = (FX1 - FX0) / n
    zw = ZF - 0.55
    if lod:
        S.skrzynka(FX0, FX1, FY0, FY1, ZP, ZF, 'okladzina', gora='nawierzchnia')
        for i in range(n):
            a = FX0 + i * w + 0.9
            E.lustro(S, [(a, FY0 + 1.6), (a + w - 1.8, FY0 + 1.6), (a + w - 1.8, FY1 - 3.4), (a, FY1 - 3.4)], ZF + 0.1, pasy=((0, 0), (1.9, 1.0)))
        E.pas_sciany(S, [(FX0, FY1), (FX0, FY0), (FX1, FY0), (FX1, FY1)], ZF - 0.5, ZF - 0.25, 0.1, 'zloto', spod=False)
        return
    ob = E.obly(FX0, FX1, FY0, FY1, 1.6, 3)
    S.loft([[V(*p, z) for p in ob] for z in (ZP, ZF - 0.2)], 'okladzina')
    E.pas_sciany(S, ob, ZF - 0.62, ZF - 0.46, 0.09, 'zloto', zamk=True)
    E.pas_sciany(S, ob, ZP, ZP + 0.35, 0.1, 'rama', zamk=True, spod=False)
    wew = E.odsun(ob, -0.2, True)
    S.loft([[V(*p, ZF - 0.2) for p in ob], [V(*p, ZF) for p in wew]], 'lakier')
    # wierzch: pomosty między basenami, woda pół metra niżej
    xs = [FX0 + 0.2] + [v for i in range(n) for v in (FX0 + i * w + 0.85, FX0 + (i + 1) * w - 0.85)] + [FX1 - 0.2]
    y0, y1 = FY0 + 1.7, FY1 - 3.3
    S.grupa()
    q = len(wew) // 4                                       # punktów na naroże (z bliska jest ich więcej)
    S.f([V(*p, ZF) for p in wew[q:3 * q]] + [V(FX0 + 0.2, y1, ZF), V(FX1 - 0.2, y1, ZF)], 'nawierzchnia')
    S.f([V(*p, ZF) for p in wew[3 * q:]] + [V(*p, ZF) for p in wew[:q]] + [V(FX1 - 0.2, y0, ZF), V(FX0 + 0.2, y0, ZF)], 'nawierzchnia')
    for i in range(n + 1):
        a, b = xs[2 * i], xs[2 * i + 1]
        S.f([V(a, y0, ZF), V(b, y0, ZF), V(b, y1, ZF), V(a, y1, ZF)], 'nawierzchnia')
    for i in range(n):
        a, b = xs[2 * i + 1], xs[2 * i + 2]
        E.lustro(S, [(a, y0), (b, y0), (b, y1), (a, y1)], zw, pasy=((0, 0), (1.9, 1.0)))
        for p, q in (((a, y1), (b, y1)), ((b, y1), (b, y0)), ((b, y0), (a, y0)), ((a, y0), (a, y1))):
            S.sciana(p, q, zw - 0.1, ZF, 'okladzina-3')
        S.skrzynka(a, b, y1 - 0.35, y1, zw, ZF + 0.12, 'rama')      # przelew
        for u in (0.25, 0.5, 0.75):                         # rury płukania pod lustrem
            yy = y0 + (y1 - y0) * u
            S.skrzynka(a + 0.1, b - 0.1, yy - 0.16, yy + 0.16, zw, zw + 0.2, 'metal', boki=dict(E=None, W=None))
    for i in range(1, n):
        a = (xs[2 * i] + xs[2 * i + 1]) / 2
        S.barierka([V(a, y0 + 0.4, ZF), V(a, y1 - 0.4, ZF)], h=1.1, co=5.6, r=0.05, srodkowa=False)
    # schodki od frontu
    for i in range(5):
        z = ZP + (ZF - ZP) * i / 5
        S.skrzynka(17.6, 20.4, FY0 - 2.0 + i * 0.4, FY0 + 0.1, z, z + (ZF - ZP) / 5, 'okladzina-2', gora='nawierzchnia', boki=dict(N=None))


# ------------------------------------------------------------------------------------------------ śruby Archimedesa
YS0, YS1, ZS0, ZS1, RS = -19.5, -4.0, 1.4, 7.0, 1.55


def sruby(S, lod):
    p0, p1 = V(0, YS0, ZS0), V(0, YS1, ZS1)
    os_ = (p1 - p0).normalized()
    L = (p1 - p0).length
    kat = math.degrees(math.atan2(ZS1 - ZS0, YS1 - YS0))
    x0, x1 = SRUBY[0] - 3.0, SRUBY[-1] + 3.0
    # koryto dolne z wodą z rzeki i blok, na którym leżą rynny
    S.skrzynka(x0, x1, YS0 - 4.4, YS0 - 0.6, ZP, 1.5, 'okladzina', gora='rama', f=0.0 if lod else 0.12)
    S.grupa()
    S.f([V(x0 + 0.5, YS0 - 3.9, 1.6), V(x1 - 0.5, YS0 - 3.9, 1.6), V(x1 - 0.5, YS0 - 1.0, 1.6), V(x0 + 0.5, YS0 - 1.0, 1.6)], 'woda-struga')
    # bok klina i zaplecze z silnikami
    S.grupa()
    gz = lambda y: ZS0 - 0.75 + (y - YS0) * (ZS1 - ZS0) / (YS1 - YS0)
    for x, kier in ((x0, 1), (x1, -1)):
        P = [V(x, YS1 + 0.2, ZP), V(x, YS0 - 0.6, ZP), V(x, YS0 - 0.6, gz(YS0 - 0.6) + 1.2), V(x, YS1 + 0.2, gz(YS1) + 1.2)]
        S.f(P if kier > 0 else list(reversed(P)), 'okladzina')
    for i in range(len(SRUBY) + 1):                         # ścianki między rynnami
        x = x0 if i == 0 else (x1 if i == len(SRUBY) else (SRUBY[i - 1] + SRUBY[i]) / 2)
        a, b = (x, x + 0.5) if i == 0 else ((x - 0.5, x) if i == len(SRUBY) else (x - 0.3, x + 0.3))
        g0, g1 = gz(YS0 - 0.6) + 1.2, gz(YS1 + 0.2) + 1.2
        S.grupa()
        S.f([V(a, YS0 - 0.6, g0), V(b, YS0 - 0.6, g0), V(b, YS1 + 0.2, g1), V(a, YS1 + 0.2, g1)], 'lakier')
        S.f([V(a, YS0 - 0.6, 1.4), V(b, YS0 - 0.6, 1.4), V(b, YS0 - 0.6, g0), V(a, YS0 - 0.6, g0)], 'lakier')
        S.f([V(b, YS0 - 0.6, g0 - 1.4), V(b, YS1 + 0.2, g1 - 1.4), V(b, YS1 + 0.2, g1), V(b, YS0 - 0.6, g0)], 'okladzina-2')
        S.f([V(a, YS1 + 0.2, g1 - 1.4), V(a, YS0 - 0.6, g0 - 1.4), V(a, YS0 - 0.6, g0), V(a, YS1 + 0.2, g1)], 'okladzina-2')
    for k, x in enumerate(SRUBY):
        M = T(x, YS0, ZS0) @ Matrix.Rotation(kat * RAD, 4, 'X')      # +Y wzdłuż osi śruby
        S.M = M
        if lod:
            S.grupa()
            S.f([V(-2.5, 0, -0.9), V(2.5, 0, -0.9), V(2.5, L, -0.9), V(-2.5, L, -0.9)], 'woda-struga')
        else:                                               # rynna: półkole z wodą na dnie
            ks = E.gesciej(range(20, 161, 28), 4)
            pr = [(-RS - 0.12, 0.25)] + [(-(RS + 0.12) * math.cos(a * RAD), -(RS + 0.12) * math.sin(a * RAD)) for a in ks] + [(RS + 0.12, 0.25)]
            S.loft([[V(u, y, w) for u, w in pr] for y in (0, L)], 'okladzina-3', zamk=False, maty=lambda i, j: 'woda-struga' if j and 47 < ks[j - 1] < 131 else 'okladzina-3')
            S.grupa()
            for a, b in ((-2.5, -RS - 0.12), (RS + 0.12, 2.5)):      # półki między rynną a ściankami
                S.f([V(a, 0, 0.25), V(b, 0, 0.25), V(b, L, 0.25), V(a, L, 0.25)], 'okladzina-2')
        S.M = None
        # śruba: wał i ślimak
        W = Ksztalt()
        W.M = M
        if lod:
            W.os(V(0, 0, 0), V(0, L, 0), 0.5, 0.5, 5, 'metal')
            g = [[V(0.4 * math.cos(a), y, 0.4 * math.sin(a)), V(RS * math.cos(a), y, RS * math.sin(a))] for a, y in ((2 * math.pi * i / 4.5, L * i / 15) for i in range(16))]
            W.loft(g, 'lakier', zamk=False)
            W.loft([[p + V(0, -0.05, 0) for p in reversed(q)] for q in g], 'okladzina-2', zamk=False)      # druga strona obok: w tym samym miejscu skleiłaby się z pierwszą
        else:
            W.os(V(0, -0.5, 0), V(0, L + 0.4, 0), 0.42, 0.42, 8, 'metal', kap0='zloto')
            zw, m = 4.5, E.gesto(9)
            N = int(zw * m)
            g = []
            for i in range(N + 1):
                a, y = 2 * math.pi * i / m, L * i / N
                g.append([V(0.4 * math.cos(a), y, 0.4 * math.sin(a)), V(RS * math.cos(a), y, RS * math.sin(a))])
            W.loft(g, 'lakier', zamk=False)
            W.loft([[p + V(0, -0.05, 0) for p in reversed(q)] for q in g], 'okladzina-2', zamk=False)
            W.loft([[q[1] + V(0, -0.09, 0), q[1] + V(0, 0.09, 0)] for q in g], 'zloto', zamk=False)
        nazwa = 'ruch_sruba_%d' % (k + 1)
        B.dodaj(lod, nazwa, W)
        if not lod:
            B.ruch(nazwa, 'obrot', (x, YS0, ZS0), os_, okres=(5.2, 5.8, 5.5)[k], cien=False, opis='Śruba Archimedesa podnosi wodę do koryta.')
    # maszynownia nad górnym końcem
    E.budynek(S, lod, x0 - 0.4, x1 + 0.4, YS1 - 0.6, YS1 + 7.4, 10.2, r=1.2, f=0.7, mat='lakier')
    if lod:
        E.okna(S, 1, (x0 + 1, YS1 - 0.6), (x1 - 1, YS1 - 0.6), 8.0, 9.2, 1)
    else:
        E.pas_sciany(S, E.obly(x0 - 0.4, x1 + 0.4, YS1 - 0.6, YS1 + 7.4, 1.2, 3), 9.3, 9.45, 0.09, 'zloto', zamk=True)
        for x in SRUBY:
            S.skrzynka(x - 1.9, x + 1.9, YS1 - 0.72, YS1 - 0.55, 5.6, 8.9, 'rama', boki=dict(N=None))
            S.tafla([V(x - 1.6, YS1 - 0.84, 7.6), V(x + 1.6, YS1 - 0.84, 7.6), V(x + 1.6, YS1 - 0.84, 8.7), V(x - 1.6, YS1 - 0.84, 8.7)], 'okno')
        for i, x in enumerate(SRUBY):
            E.wentylator(S, B, 0, i + 1, x, YS1 + 2.0, 9.9, 0.95, 0.5, okres=(2.3, 2.7, 2.5)[i])
    # koryto górne: mostkiem nad placem do filtrów
    y = FY1 - 1.6
    a, b, z = x1 + 0.2, FX0 + 0.6, 5.2
    S.skrzynka(a, b, y - 1.2, y + 1.2, z, z + 1.3, 'lakier', gora='rama', spod='lakier', f=0.0 if lod else 0.12)
    S.grupa()
    S.f([V(a, y - 0.8, z + 1.4), V(b - 0.3, y - 0.8, z + 1.4), V(b - 0.3, y + 0.8, z + 1.4), V(a, y + 0.8, z + 1.4)], 'woda-struga')
    S.skrzynka(b - 1.4, b + 1.4, y - 1.6, y + 1.6, ZF, z + 1.7, 'lakier', gora='rama', f=0.0 if lod else 0.15)
    if not lod:
        for u in (0.3, 0.72):
            x = a + (b - a) * u
            for d in (-0.8, 0.8):
                S.belka(V(x, y + d, ZP), V(x, y + d * 0.8, z), 0.4, 0.4, 'rama')
        S.skrzynka((x0 + x1) / 2 - 5.5, (x0 + x1) / 2 + 5.5, YS1 + 4.2, YS1 + 6.4, 9.9, 10.7, 'metal', gora='rama', f=0.12)
        S.skrzynka(a, b - 1.4, y - 1.26, y - 1.2, z + 0.95, z + 1.12, 'zloto', boki=dict(N=None))


# ------------------------------------------------------------------------------------------------ hala pomp
def hala(S, lod):
    n = 8 if lod else E.gesto(18)
    kr = lambda t, d=0.0: (HY0 + (HY1 - HY0) * 0.5 - ((HY1 - HY0) * 0.5 + d) * math.cos(math.pi * t), ZP + 3.2 + (HH - ZP - 3.2 + d) * math.sin(math.pi * t) ** 0.8)
    luk = lambda x, d=0.0: [V(x, *kr(i / n, d)) for i in range(n + 1)]
    S.loft([luk(HX1), luk(HX0)], 'lakier', zamk=False)
    for yb, k in ((HY0, -1), (HY1, 1)):                      # cokół
        a, b = ((HX0, yb), (HX1, yb)) if k < 0 else ((HX1, yb), (HX0, yb))
        S.grupa()
        S.sciana(a, b, ZP, ZP + 3.2, 'okladzina')
    for x, k in ((HX0, -1), (HX1, 1)):                      # czoła: ciemny łuk z taflami w siatce
        P = [V(x, HY0, ZP), V(x, HY1, ZP)] + list(reversed(luk(x)))
        S.grupa()
        S.f(P if k > 0 else list(reversed(P)), 'okladzina')
        ys = (HY0 + HY1) / 2
        if lod:
            E.okna(S, 1, *(((x, ys - 5), (x, ys + 5)) if k > 0 else ((x, ys + 5), (x, ys - 5))), ZP + 1.4, ZP + 8.6, 1, 'szklo-hali')
            continue
        for j, (z, pol, h) in enumerate(((ZP + 1.4, 6.6, 2.7), (ZP + 4.6, 5.7, 2.5), (ZP + 7.6, 3.8, 2.0))):
            a, b = ((x, ys - pol), (x, ys + pol)) if k > 0 else ((x, ys + pol), (x, ys - pol))
            E.okna(S, 0, a, b, z, z + h, max(2, round(pol / 1.1)), 'szklo-hali')
    if lod:
        for u in (0.02, 0.5, 0.98):
            x = HX0 + (HX1 - HX0) * u
            S.loft([luk(x + 0.45, 0.15), luk(x - 0.45, 0.15)], 'rama', zamk=False)
        E.okna(S, 1, (HX0 + 3, HY0), (HX1 - 3, HY0), ZP + 0.9, ZP + 2.7, 1)
        for t0, t1 in ((0.36, 0.43), (0.57, 0.64)):
            for a, b in ((HX0 + 1.2, (HX0 + HX1) / 2 - 0.8), ((HX0 + HX1) / 2 + 0.8, HX1 - 1.2)):
                p, q = kr(t0, 0.3), kr(t1, 0.3)
                S.tafla([V(a, *p), V(b, *p), V(b, *q), V(a, *q)], 'szklo-hali')
        return
    zeb = 6
    for k in range(zeb + 1):                                # żebra ze złotą krawędzią
        x = HX0 + (HX1 - HX0) * k / zeb
        x = min(max(x, HX0 + 0.4), HX1 - 0.4)
        a, b, d = x - 0.36, x + 0.36, 0.22
        S.loft([luk(b), luk(b, d), luk(a, d), luk(a)], 'rama', zamk=False, maty=lambda i, j: 'zloto' if i != 1 else 'rama')
        for yb, s in ((HY0, -1), (HY1, 1)):
            S.skrzynka(x - 0.36, x + 0.36, min(yb, yb + s * 0.22), max(yb, yb + s * 0.22), ZP, ZP + 3.3, 'rama')
    for k in range(zeb):                                    # świetliki w grzbiecie i okna w cokole
        a, b = HX0 + (HX1 - HX0) * k / zeb + 0.75, HX0 + (HX1 - HX0) * (k + 1) / zeb - 0.75
        for t0, t1 in ((0.36, 0.43), (0.57, 0.64)):
            p, q = kr(t0, 0.12), kr(t1, 0.12)
            S.tafla([V(a, *p), V(b, *p), V(b, *q), V(a, *q)], 'szklo-hali')
        E.okna(S, 0, (a + 0.1, HY0), (b - 0.1, HY0), ZP + 1.0, ZP + 2.6, 3)
    # rury z rzeki: wychodzą z ziemi przy tylnym murku i wchodzą do hali
    for x in (10.5, 17.5, 24.5):
        E.rurociag(S, 0, [V(x, 37.2, -0.8), V(x, 37.2, 2.3), V(x, HY1 - 0.2, 2.3)], 1.05, n=10, kolana=1.9, kolnierze=False, obejmy=[(1, 0.35), (1, 0.8)])


def rury(S, lod):
    """Hala → wieże: wspólny kolektor i trzy piony."""
    z = 1.5
    E.rurociag(S, lod, [V(HX0 + 0.2, 22, z), V(-5.4, 22, z), V(-9.6, 21.4, z)], 0.7, kolnierze=False, obejmy=[(0, 0.4)])
    E.rurociag(S, lod, [V(-15.0, 18.6, z), V(-22.4, 11.0, z)], 0.6, kolnierze=False, obejmy=[(0, 0.5)])
    for x in (11.5, 19.0, 26.5):                            # filtry → hala: rury z zaworami
        E.rurociag(S, lod, [V(x, FY1 - 0.3, 1.4), V(x, HY0 + 0.2, 1.4)], 0.55, kolnierze=False, obejmy=[(0, 0.2), (0, 0.8)])
        if not lod:
            S.skrzynka(x - 0.85, x + 0.85, 7.0, 8.6, ZP, 2.35, 'rama', f=0.15)
            wal = [(0.5, 0), (0.5, 0.12), (0.36, 0.12)]
            S.M = T(x, 7.8, 2.75)
            S.toczona(wal, 10, 'zloto')
            S.toczona([(0.09, -0.4), (0.09, 0.1), (0, 0.1)], 5, 'metal')
            S.M = None
    if not lod:
        E.rurociag(S, lod, [V(-15.8, 21.6, z), V(-26.4, 26.0, z)], 0.6, kolnierze=False, obejmy=[(0, 0.5)])
    else:
        for x in (10.5, 17.5, 24.5):
            S.os(V(x, 37.0, 1.6), V(x, HY1 - 0.2, 2.3), 1.05, 1.05, 5, 'metal')


def reszta(S, lod):
    E.plac(S, B, lod, 78, 78, wjazdy=[WJAZD], oczko=7.2, plamy=[(-18.0, -36.4, 3.6)], latarnie=[(2.6, -30.4, -60, 6.8), (0.6, -8.0, -90, 6.0), (19.0, -34.6, 180, 6.4), (-2.6, 9.6, 200, 6.0), (36.0, 6.6, -90, 5.6), (-35.4, 1.0, 90, 6.0)])
    # sterownia przy wjeździe
    x0, x1, y0, y1 = -28.0, -15.0, -34.0, -26.6
    E.budynek(S, lod, x0, x1, y0, y1, 5.8, r=1.6, f=0.8, mat='lakier')
    if lod:
        E.okna(S, 1, (x0 + 1.6, y0), (x0 + 7.4, y0), 1.6, 3.9, 1)
    else:
        ob = E.obly(x0, x1, y0, y1, 1.6, 3)
        E.pas_sciany(S, ob, 4.72, 4.88, 0.09, 'zloto', zamk=True)
        E.pas_sciany(S, ob, ZP, ZP + 0.35, 0.1, 'rama', zamk=True, spod=False)
        E.okna(S, 0, (x0 + 1.7, y0), (x0 + 7.4, y0), 1.5, 3.9, 3)
        E.okna(S, 0, (x1, y0 + 1.7), (x1, y1 - 1.7), 1.5, 3.9, 2)
        S.skrzynka(-25.6, -20.4, -31.8, -28.8, 5.5, 6.4, 'okladzina-2', gora='rama', f=0.12)
        S.tafla([V(-19.2, -32.2, 5.75), V(-16.6, -32.2, 5.75), V(-16.6, -28.4, 5.75), V(-19.2, -28.4, 5.75)], 'solar')
        B.punkt('M_wjazd_1', (-2.9, -37.6, ZP), (0, -1, 0), szerokosc=8.4, wysokosc=6.0)
    for x, y, h in ((-4.2, 32.8, 7.4), (0.6, 34.6, 6.0)):   # zbiorniki środków do uzdatniania
        E.zbiornik(S, lod, x, y, 1.7, h)
    E.portal(S, B, lod, T(-18.0, y0 - 1.0), glebia=1.6, w=1.75, zg=3.0)


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, filtry, sruby, hala, rury):
        p = S.trojkaty()
        fn(S, lod)
        print('LOD%d %-10s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    p = S.trojkaty()
    for nr, w in enumerate(WIEZE):
        wieza(S, lod, nr + 1, *w)
    print('LOD%d wieże      %5d' % (lod, S.trojkaty() - p))
    B.dodaj(lod, 'ujecie-wody', S)
zapisz(B, OUT)
