# -*- coding: utf-8 -*-
"""HOTEL KAPSUŁOWY (tani): 112 białych kapsuł po obu stronach ciemnego rdzenia, każda to jeden pokój. Na dachu lądowisko latających
taksówek i panele, na wieży schodów świetlny znak łóżka, w parterze hol, bar i podjazd z daszkiem.
Podgląd i eksport: `buduj.py hotel-tani`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0, zam
from siatka import A, PI, jedn, krzywa, odsun, owal, z_wys, zaokr

DZ = (52.0, 52.0); YK = 6.0                           # oś rdzenia (y): przód zostaje na podjazd
KOL, PIE = 7, 8                                       # kolumn i pięter kapsuł na stronę
W, H, G = 4.6, 3.5, 6.0                               # moduł kapsuły: szerokość, wysokość, głębokość
X0, ZP = -18.6, 4.7                                   # lewy brzeg kapsuł, spód najniższej kapsuły
XR = X0 + KOL * W; ZD = ZP + PIE * H                  # prawy brzeg, dach kapsuł
XW = XR + 2.9                                         # oś wieży schodów


def kapsula(S, cx, cz, s, wys, lod, akcent):
    """Kapsuła wystaje z rdzenia w stronę s (±y): obła skrzynia, złota albo turkusowa rama i jedna szyba."""
    y0 = YK + s * 2.0; y1 = YK + s * (2.0 + wys); hw, hh = W / 2 - .16, H / 2 - .14
    if lod:
        S.lico([(cx - hw, y1, cz - hh), (cx + hw, y1, cz - hh), (cx + hw, y1, cz + hh), (cx - hw, y1, cz + hh)], 'okladzina', kier=(0, s, 0)); S.lico([(cx - 1.35, y1 + s * .04, cz - .85), (cx + 1.35, y1 + s * .04, cz - .85), (cx + 1.35, y1 + s * .04, cz + .85), (cx - 1.35, y1 + s * .04, cz + .85)], 'okno-pokoj', kier=(0, s, 0), uv=True)
        S.lico([(cx - hw, y0, cz + hh), (cx + hw, y0, cz + hh), (cx + hw, y1, cz + hh), (cx - hw, y1, cz + hh)], 'okladzina', kier=(0, 0, 1))
        for k in (-1, 1): S.lico([(cx + k * hw, y0, cz - hh), (cx + k * hw, y1, cz - hh), (cx + k * hw, y1, cz + hh), (cx + k * hw, y0, cz + hh)], 'okladzina', kier=(k, 0, 0))
        return
    P = zaokr(-hw, hw, -hh, hh, .85, 2 if s < 0 else 1); R = lambda sx, sz, y: np.array([(cx + p[0] * sx, y, cz + p[1] * sz) for p in P])
    S.plat([R(1, 1, y0), R(1, 1, y1 - s * .55), R(.90, .87, y1)], 'okladzina', od=(cx, y0, cz), zj=True); Q = zaokr(-1.62, 1.62, -1.12, 1.12, .5, 2 if s < 0 else 1); q = lambda d, y: np.array([(cx + p[0] * d, y, cz + p[1] * d) for p in Q])
    S.plat([R(.90, .87, y1), q(1.0, y1)], 'okladzina', kier=(0, s, 0), zj=True, gl=False); S.plat([q(1.0, y1), q(.94, y1 - s * .30)], akcent, do=(cx, y1, cz), zj=True, gl=False); a, b = 1.62 * .95, 1.12 * .95; S.lico([(cx - a, y1 - s * .28, cz - b), (cx + a, y1 - s * .28, cz - b), (cx + a, y1 - s * .28, cz + b), (cx - a, y1 - s * .28, cz + b)], 'okno-pokoj', kier=(0, s, 0), uv=True)


def pietra(B, lod):
    S = B.cz(lod); S.skrzynka(X0 - .5, XR + .4, YK - 2.0, YK + 2.0, 3.4, ZD + 1.0, 'rama', gora='dach', dol='rama')
    for s in (-1, 1):
        for i in range(KOL):
            for j in range(PIE): kapsula(S, X0 + (i + .5) * W, ZP + (j + .5) * H, s, G + (.95 if (i + j) % 2 else 0), lod, 'turkus' if (i * 5 + j * 3) % 11 == 0 else 'mosiadz')
        if not lod:                                                             # spód najniższych kapsuł widać spod daszku
            S.lico([(X0 + .2, YK + s * 2.0, ZP + .1), (XR - .2, YK + s * 2.0, ZP + .1), (XR - .2, YK + s * (2.0 + G), ZP + .1), (X0 + .2, YK + s * (2.0 + G), ZP + .1)], 'okladzina-2', kier=(0, 0, -1))
    for x, k in ((X0 - .56, -1), ):                                             # szczyt rdzenia: pas okien korytarzy
        for j in range(PIE): z = ZP + j * H; S.lico([(x, YK - 1.3, z + .8), (x, YK + 1.3, z + .8), (x, YK + 1.3, z + 2.8), (x, YK - 1.3, z + 2.8)], 'okno', kier=(k, 0, 0), uv=True)


def lozko(S, x, y, z, s, d, kat, m='neon-cyjan'):
    """Znak łóżka z rurek światła: rama, poduszka i kołdra; d — szerokość [m], kat — kierunek lica."""
    c, q = math.cos(math.radians(kat)), math.sin(math.radians(kat)); P = lambda u, v: (x - q * u * d + c * s, y + c * u * d + q * s, z + v * d)
    for L in ([(-.5, .62), (-.5, 0)], [(-.5, .17), (.5, .17)], [(.5, .42), (.5, 0)], [(-.12, .17), (-.12, .42), (.5, .42)]):
        for a, b in zip(L, L[1:]): S.belka(P(*a), P(*b), .16, .16, m)
    t = np.linspace(0, 2 * PI, 9)[:-1]; K = [P(-.32 + .10 * math.cos(q_), .31 + .085 * math.sin(q_)) for q_ in t]
    for a, b in zip(K, K[1:] + K[:1]): S.belka(a, b, .14, .14, m)


def wieza(B, lod):
    S = B.cz(lod); n = 2 if lod else 5; P = zaokr(XW - 2.5, XW + 2.5, YK - 4.8, YK + 4.8, 2.2, n); zt = ZD + 6.4; S.bryla(P, Z0, zt - .5, 'okladzina', gl=True); Q = odsun(P, -.5); S.plat([z_wys(P, zt - .5), z_wys(Q, zt)], 'okladzina', od=(XW, YK, zt - 2), zj=True); S.lico(z_wys(Q, zt), 'dach', kier=(0, 0, 1))
    for y in (YK - 1.25, YK + 1.25):                                            # wstęga światła i pas szkła wzdłuż biegu schodów
        S.lico([(XW + 2.56, y - .09, 1.2), (XW + 2.56, y + .09, 1.2), (XW + 2.56, y + .09, ZD + 1.2), (XW + 2.56, y - .09, ZD + 1.2)], 'linia-turkus', kier=(1, 0, 0))
    if not lod:                                                                 # grafitowe spoiny pancerza wieży
        for z in (8.3, 15.3, 22.3, 29.3): R_ = odsun(P, .03); S.plat([z_wys(R_, z), z_wys(R_, z + .16)], lambda i, j: None if P[j][0] > XW + 2.3 and abs(P[j][1] - YK) < 3 else 'rama', od=(XW, YK, z), zj=True)
    for j in range(9 if not lod else 3): h = (ZD - 1) / (9 if not lod else 3); z = 1.4 + j * h; S.lico([(XW + 2.55, YK - .95, z), (XW + 2.55, YK + .95, z), (XW + 2.55, YK + .95, z + h - .5), (XW + 2.55, YK - .95, z + h - .5)], 'okno', kier=(1, 0, 0), uv=True)
    if not lod: lozko(S, XW, YK, ZD + 2.0, 2.66, 5.6, 0); lozko(S, XW, YK - 4.8, ZD + 2.4, .16, 3.4, -90)
    else: S.lico([(XW + 2.58, YK - 2.6, ZD + 2.0), (XW + 2.58, YK + 2.6, ZD + 2.0), (XW + 2.58, YK + 2.6, ZD + 3.2), (XW + 2.58, YK - 2.6, ZD + 3.2)], 'linia-turkus', kier=(1, 0, 0))
    B.punkt('M_lampa_ostrz_1', (XW, YK + 3.2, zt)) if not lod else None


def dach(B, lod):
    S = B.cz(lod); z = ZD + 1.0; xl = X0 + 7.2; C.ladowisko(S, xl, YK, z + 2.3, 6.4, lod); S.obrotowa(xl, YK, [(2.0, z, 'rama'), (2.9, z + .75, 'okladzina')], 8 if lod else 16)
    if not lod:
        B.punkt('M_ladowisko_1', (xl, YK, z + 2.36), szerokosc=12.8, glebokosc=12.8); S.belka((xl + 6.2, YK, z + 2.1), (xl + 9.0, YK, z + .2), 1.4, .25, 'okladzina-2')
        for i in range(8): a = 2 * PI * i / 8 + .4; S.obrotowa(xl + 6.0 * math.cos(a), YK + 6.0 * math.sin(a), [(.14, z + 2.3, 'lampa-cicha'), (.14, z + 2.5, 'lampa-cicha'), (0, z + 2.6)], 4)
        for x in (4.6, 7.4): S.skrzynka(x - 1.0, x + 1.0, YK - 1.5, YK + 1.5, z, z + 1.3, 'metal'); S.obrotowa(x, YK, [(.75, z + 1.32, 'rama'), (0, z + 1.32)], 8)
    for s in (-1, 1):                                                           # panele słoneczne na dachu kapsuł, z dala od lądowiska
        for i in range(3, KOL): x = X0 + (i + .5) * W; y0, y1 = YK + s * 2.7, YK + s * 7.0; S.lico([(x - 1.95, y0, ZD + .55), (x + 1.95, y0, ZD + .55), (x + 1.95, y1, ZD + .12), (x - 1.95, y1, ZD + .12)], 'solar', kier=(0, 0, 1), uv=True); None if lod else S.lico([(x - 1.95, y0, ZD + .55), (x + 1.95, y0, ZD + .55), (x + 1.95, y0, ZD - .1), (x - 1.95, y0, ZD - .1)], 'metal', kier=(0, -s, 0))


def parter(B, lod):
    """Hol ze szkła pod kapsułami, bar od ulicy, podjazd pod obłym daszkiem."""
    S = B.cz(lod); n = 2 if lod else 5; P = zaokr(X0 - .2, XR - .2, YK - 7.4, YK + 7.0, 2.4, n); sr = (0, YK, 1); L = len(P); st = lambda j: 'szyba' if not lod and P[j][1] < YK - 5 and P[(j + 1) % L][1] < YK - 5 else 'okno'
    # front dzielony na tafle co ok. 3 m
    a, b = P[-1], P[0]; k = 9 if not lod else 3; F = np.array([a + (b - a) * i / k for i in range(k + 1)]); drz = lambda j: not lod and j in (4,)
    S.plat([z_wys(P, Z0), z_wys(P, .45)], 'rama', od=sr, zj=True, gl=False); S.plat([z_wys(P, .45), z_wys(P, 3.5)], lambda i, j: None if j == L - 1 else 'okno', od=sr, zj=True, tafle=True); S.plat([z_wys(F, .2), z_wys(F, 3.5)], lambda i, j: 'drzwi' if drz(j) else ('witryna' if j < 3 and not lod else 'szyba' if not lod else 'okno'), kier=(0, -1, 0), tafle=True)
    D = zaokr(X0 - 1.6, XR + .6, YK - 8.8, YK + 8.4, 3.0, n); S.plat([z_wys(P, 3.5), z_wys(D, 3.62), z_wys(D, 4.35), z_wys(odsun(D, -.3), 4.55)], lambda i, j: ('linia-ciepla' if P[j][1] < YK else 'okladzina-2', 'okladzina', 'okladzina')[i], od=(0, YK, 3.9), zj=True, gl=False); S.lico(z_wys(odsun(D, -.3), 4.55), 'dach', kier=(0, 0, 1))
    if not lod:                                                                 # wnętrze holu za szybą: posadzka, ściana, lampy, recepcja, fotele
        y0, y1 = YK - 7.3, YK - 2.6; S.lico([(X0 + 14, y0, .22), (XR - .6, y0, .22), (XR - .6, y1, .22), (X0 + 14, y1, .22)], 'drewno-sw', kier=(0, 0, 1)); S.lico([(X0 + 14, y1, .22), (XR - .6, y1, .22), (XR - .6, y1, 3.5), (X0 + 14, y1, 3.5)], 'wnetrze-cieple-2', kier=(0, -1, 0)); S.lico([(X0 + 14, y0, .22), (X0 + 14, y1, .22), (X0 + 14, y1, 3.5), (X0 + 14, y0, 3.5)], 'wnetrze-cieple-2', kier=(1, 0, 0)); S.lico([(X0 + 14, y0, 3.48), (XR - .6, y0, 3.48), (XR - .6, y1, 3.48), (X0 + 14, y1, 3.48)], 'okladzina-2', kier=(0, 0, -1))
        for x in np.linspace(X0 + 16.5, XR - 3, 5): S.lico([(x - .9, y0 + 1.6, 3.44), (x + .9, y0 + 1.6, 3.44), (x + .9, y0 + 2.0, 3.44), (x - .9, y0 + 2.0, 3.44)], 'lampa', kier=(0, 0, -1))
        S.bryla(owal(2.4, .55, 12, 2.6, 3.0, y1 - 1.0), .22, 1.3, 'biel-sw', gora='drewno-sw', gl=True)
        for x in (7.6, 9.6, 11.4): S.skrzynka(x - .42, x + .42, y0 + 1.3, y0 + 2.1, .22, .72, 'turkus-sw')
    # daszek podjazdu: obły płat na trzech smukłych słupach
    xk, yk = -3.5, YK - 17.2; Pd = zaokr(xk - 9.0, xk + 9.0, yk - 4.6, yk + 9.6, 3.6, n); S.bryla(Pd, 4.05, 4.6, 'okladzina', gora='okladzina', dol='okladzina-2'); S.plat([z_wys(odsun(Pd, .02), 4.05), z_wys(odsun(Pd, .02), 4.16)], 'obrys', od=(xk, yk + 2, 4.1), zj=True, gl=False)
    for x in (xk - 7.0, xk, xk + 7.0): S.rura([(x, yk - 2.6, Z0), (x, yk - 2.6, 4.1)], (.34, .2), 'mosiadz', 4 if lod else 8)
    if not lod:
        for x in (xk - 5.2, xk, xk + 5.2): S.obrotowa(x, yk + 2.6, [(1.75, 4.6, 'mosiadz'), (1.75, 4.74, 'mosiadz'), (1.5, 4.74, 'mosiadz'), (1.5, 4.68, 'szklo'), (0, 4.68, 'szklo')], 14, gl=False)   # świetliki daszku
        for x in (xk - 5.6, xk, xk + 5.6): S.lico([(x - 1.5, yk + 5.2, 4.03), (x + 1.5, yk + 5.2, 4.03), (x + 1.5, yk + 5.8, 4.03), (x - 1.5, yk + 5.8, 4.03)], 'lampa', kier=(0, 0, -1)); C.krag_swiatla(S, x, yk + 5.7, 3.7, Z0 + .02)
        B.punkt('M_wejscie', (-3.5, YK - 9.4, Z0), (0, -1, 0))


def otoczenie(B, lod):
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.0, slupki=13.0, oczko=8.7, pod=lambda x, y: X0 < x < XR and YK - 7 < y < YK + 6.8); z = Z0 + .015; xk, yk = -3.5, YK - 17.2
    # podjazd: łuk od wjazdu do wyjazdu, przechodzi pod daszkiem
    t = np.linspace(0, 1, 7 if lod else 17); os_ = np.stack([xk - 17.5 + 35.0 * t, -25.85 + 13.6 * np.sin(PI * t) ** .62], 1); L = odsun(os_, 2.7, False), odsun(os_, -2.7, False); m = lambda P: np.stack([np.clip(P[:, 0], -25.7, 25.7), np.maximum(P[:, 1], -25.85)], 1); a, b = m(L[0]), m(L[1]); S.plat([z_wys(a, z), z_wys(b, z)], 'rama', kier=(0, 0, 1), gl=False)
    if lod: C.donica(S, zaokr(-10.5, 2.5, 22.9, 24.2, .55, 1), lod); C.donica(S, zaokr(-8.6, 2.2, -24.6, -23.3, .55, 1), lod); C.donica(S, zaokr(-25.4, -24.3, YK - 7.6, YK + 6.0, .4, 1), lod)
    if not lod: S.listwa(z_wys(b[2:-2], Z0), .16, .03, 'obrys', konce=False)
    # postój po prawej: stanowiska ładowania
    x0, x1 = 15.4, 25.2
    S.lico([(x0, -10.0, z), (x1, -10.0, z), (x1, 24.4, z), (x0 + 4.6, 24.4, z), (x0 + 4.6, YK - 5.2, z), (x0, YK - 5.2, z)], 'rama', kier=(0, 0, 1)) if False else S.lico([(20.2, -14.0, z), (25.0, -14.0, z), (25.0, 24.4, z), (20.2, 24.4, z)], 'rama', kier=(0, 0, 1))
    if not lod:
        for k in range(12):
            y = -12.6 + 2.9 * k; S.lico([(20.4, y - .06, z + .012), (24.8, y - .06, z + .012), (24.8, y + .06, z + .012), (20.4, y + .06, z + .012)], 'biel-sw' if False else 'okladzina', kier=(0, 0, 1))
            if k % 2 == 0 and k < 11: S.skrzynka(24.4, 24.8, y + 1.2, y + 1.6, Z0, 1.5, 'okladzina'); S.lico([(24.38, y + 1.28, 1.05), (24.38, y + 1.52, 1.05), (24.38, y + 1.52, 1.35), (24.38, y + 1.28, 1.35)], 'linia-turkus', kier=(-1, 0, 0))
        for x, y, k in ((-24.4, -14, 0), (-24.4, 4, 0), (-24.4, 20, 0), (19.2, -17.5, 60), (-14.5, 24.3, -90), (6, 24.3, -90)): C.lampa(B, S, x, y, lod, 4.8, k, 1.2, 5.6)
        # taras baru przy holu
        T_ = zaokr(-24.0, -14.4, YK - 16.6, YK - 9.4, 1.6, 4); S.bryla(T_, Z0, Z0 + .14, 'okladzina-2', gora='drewno')
        for i, (x, y) in enumerate(((-21.8, YK - 14.6), (-17.4, YK - 11.6), (-21.6, YK - 11.2))): S.obrotowa(x, y, [(1.6, 2.35, ('turkus', 'okladzina', 'mosiadz')[i]), (0, 2.9)], 8, gl=False); S.rura([(x, y, Z0 + .1), (x, y, 2.8)], .05, 'mosiadz', 4); S.obrotowa(x, y, [(.5, .95, 'okladzina'), (0, .95)], 7); [S.skrzynka(x + math.cos(q) - .22, x + math.cos(q) + .22, y + math.sin(q) - .22, y + math.sin(q) + .22, Z0 + .14, .72, 'turkus') for q in (.4, 2.5, 4.6)]
        for i, (x, y) in enumerate(((-24, -21.5), (13.5, -22), (17.2, -9), (-23.8, 12), (-12, 22.8), (0, 23), (12, 22.8))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))
        for x0_, x1_, y0_, y1_ in ((-13.6, -12.2, YK - 16.2, YK - 9.8), (-25.4, -24.3, YK - 7.6, YK + 6.0), (-8.6, 2.2, -24.6, -23.3), (-24.6, -17.4, 22.9, 24.2), (-10.5, 2.5, 22.9, 24.2), (7.0, 17.6, 22.9, 24.2)): C.donica(S, zaokr(x0_, x1_, y0_, y1_, .55, 2), lod)
        for x, y in ((-12.4, -22.6), (5.6, -22.6), (-20.6, YK - 8.0), (12.9, YK - 9.6), (15.9, YK - 9.6)): C.kula_zieleni(S, x, y, lod)
        C.totem(B, S, 21.4, -23.6, 7.5, 0, lod, 'linia-turkus')


def zbuduj():
    B = C.Budowla('26', 'hotel-tani', 'Hotel kapsułowy', DZ, 45.0, (14000, 2600))
    for lod in (0, 1): otoczenie(B, lod); parter(B, lod); pietra(B, lod); wieza(B, lod); dach(B, lod)
    B.dodatki['pokoje'] = KOL * PIE * 2; return B
