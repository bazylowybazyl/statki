# -*- coding: utf-8 -*-
"""HOTEL „FALA” (miejski): skręcona wieża, której balkony układają się w falę wędrującą po elewacji, a dach kończy się grzbietem fali.
W podium hol, restauracja i taras z basenem, na dachu wieży drugi basen, bar i lądowisko latających aut, od ulicy podjazd z fontanną.
Podgląd i eksport: `buduj.py hotel-miejski`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0
from hotel_tani import lozko
from siatka import A, PI, jedn, katy_rowne, na_owalu, odsun, owal, z_wys, zaokr

DZ = (78.0, 78.0); CX, CY = 4.0, 13.0                 # oś wieży
N, HP = 19, 3.7                                       # pięter pokoi i ich wysokość
ZB = 11.0; ZT = ZB + N * HP                           # dach podium, dach wieży
PX = (-3.0, -25.5)                                    # środek podjazdu


def obrys_wiezy(i, n):
    """Linia okien piętra i oraz krawędź balkonów: (W, O, normalne, fala 0–1), n punktów w stałych miejscach obwodu; całość skręca się
    ku górze. Na grzbiecie fali balkon jest głębszy, a biały pas wyższy."""
    f = i / N; a, b = 16.6, 11.0; r = 1.0 + .10 * math.sin(PI * f) - .15 * f; t = katy_rowne(a, b, n, 2.3); q = na_owalu(a * r, b * r, t, 2.3); k = math.radians(-24 + 64 * f ** 1.1); c, s = math.cos(k), math.sin(k); W = q @ np.array([[c, s], [-s, c]]) + (CX, CY)
    u = np.arange(n) / n; w = (.5 + .5 * np.sin(2 * PI * 3 * u + .62 * i)) ** 1.25; d = 1.1 + (1.35 + .85 * math.sin(PI * f)) * w; e = np.roll(W, -1, 0) - np.roll(W, 1, 0); nor = np.stack([e[:, 1], -e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]; return W, W + nor * d[:, None], nor, w


def wieza(B, lod):
    S = B.cz(lod); n = 14 if lod else 44; K = [obrys_wiezy(i, n) for i in range(N + 1)]
    for i in range(N):
        z = ZB + i * HP; W, O, nor, w = K[i]; W2, O2, _, w2 = K[i + 1]; sr = (CX, CY, z); g = lambda P, q: np.concatenate([P, (z + q)[:, None]], 1); dol, dol2 = -.16 - 1.0 * w, HP - .16 - 1.0 * w2
        if lod:
            S.plat([g(O, dol), z_wys(O, z + .95)], 'okladzina', od=sr, zj=True); S.plat([z_wys(O, z + .95), z_wys(W, z + .95)], 'okladzina', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(W, z + .95), z_wys(W, z + HP - .3)], 'okno-pokoj', od=sr, zj=True, tafle=True); S.plat([z_wys(W, z + HP - .3), g(O2, dol2)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); continue
        I = O - nor * .26
        S.plat([g(O - nor * .16, dol - .12), g(O, dol), z_wys(O, z + .95)], lambda a, b, i=i: 'obrys' if a == 0 and i % 4 == 0 else 'okladzina', od=sr, zj=True); S.plat([z_wys(O, z + .95), z_wys(I, z + .95)], 'mosiadz' if i % 4 == 0 else 'okladzina', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(I, z + .95), z_wys(I, z + .05)], 'okladzina-2', do=sr, zj=True)
        S.plat([z_wys(I, z + .05), z_wys(W, z + .05)], 'drewno', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(W, z + .05), z_wys(W, z + HP - .38)], 'okno-pokoj', od=sr, zj=True, tafle=True)
        S.plat([z_wys(W, z + HP - .38), g(O2 - nor * .16, dol2 - .12)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False)
        for j in range(0, n, 2):                                                # ścianki między pokojami
            p, q = W[j], W[j] + (I[j] - W[j]) * .92; tt = A(-nor[j][1], nor[j][0], 0) * .07
            for sg in (1, -1): S.lico([(*p, z + .05) + tt * sg, (*q, z + .05) + tt * sg, (*q, z + 1.9) + tt * sg, (*p, z + HP - .38) + tt * sg], 'okladzina', kier=tuple(tt * sg))
    korona(B, S, K[N], n, lod)


def korona(B, S, K, n, lod):
    """Grzbiet fali: ściana dachu rośnie ku tyłowi, w środku taras z basenem, z niskiej strony wysunięte lądowisko."""
    W, O, nor, w = K; z = ZT; dol = -.16 - 1.0 * w; u = np.arange(n) / n; kat = np.arctan2(O[:, 1] - CY, O[:, 0] - CX); h = 1.25 + 7.2 * (.5 + .5 * np.cos(kat - 2.35)) ** 1.9; I = O - nor * .5; g = lambda P, q: np.concatenate([P, (z + q)[:, None]], 1); sr = (CX, CY, z); o = np.zeros(n); G = O + nor * (.10 * h)[:, None]
    S.plat([g(O - nor * .16, dol - .12), g(O, dol), g(G, h)], lambda a, b: 'obrys' if a == 0 else 'okladzina', od=sr, zj=True); S.plat([g(G, h), g(G - nor * .5, h)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False); S.plat([g(G - nor * .5, h), g(I, o + .05)], 'okladzina-2', do=(CX, CY, z + 6), zj=True); S.lico(z_wys(I, z + .05), 'drewno', kier=(0, 0, 1))
    if not lod: S.plat([g(G - nor * .53, h - .32), g(G - nor * .53, h - .14)], 'linia-turkus', do=(CX, CY, z + 6), zj=True, gl=False)
    p = A(CX - 2.2, CY - 1.6, 0); Q = owal(5.4, 2.7, 10 if lod else 22, 2.6, p[0], p[1]); S.bryla(Q, z + .05, z + .5, 'okladzina', gora='woda')
    C.barek(S, CX - 3.4, CY + 5.6, z + .05, 3.4, 1.8, lod)
    xl, yl, zl = CX + 13.4, CY - 11.4, z + 4.6; C.ladowisko(S, xl, yl, zl, 7.0, lod); a, b = A(CX + 4.0, CY - 3.0, z + .1), A(xl - .6, yl + .5, zl - 2.5); S.rura([a, a + (b - a) * .5 + A(0, 0, -.5), b], (1.4, 1.6, 2.1), 'okladzina', 5 if lod else 10)
    if lod: return
    B.punkt('M_ladowisko_1', (xl, yl, zl + .06), szerokosc=14.0, glebokosc=14.0); S.belka((CX + 3.4, CY - 1.0, z + .2), (xl - 4.6, yl + 4.6, zl - .1), 1.5, .22, 'okladzina-2')
    for s in (-1, 1): S.belka((CX + 3.4 + s * .7, CY - 1.0 + s * .7, z + 1.2), (xl - 4.6 + s * .7, yl + 4.6 + s * .7, zl + .9), .07, .07, 'mosiadz')
    for i in range(10): q = 2 * PI * i / 10; S.obrotowa(xl + 6.6 * math.cos(q), yl + 6.6 * math.sin(q), [(.14, zl, 'lampa-cicha'), (.14, zl + .2, 'lampa-cicha'), (0, zl + .3)], 4)
    for i, (x, y) in enumerate(((CX + 4.6, CY + 2.6), (CX + 5.6, CY + 5.6), (CX - 8.6, CY + .6))): S.obrotowa(x, y, [(1.5, z + 2.4, ('turkus', 'okladzina', 'mosiadz')[i]), (0, z + 2.95)], 8, gl=False); S.rura([(x, y, z), (x, y, z + 2.85)], .05, 'mosiadz', 4); [S.skrzynka(x + c - .35, x + c + .35, y - 1.5, y + .3, z + .05, z + .42, 'okladzina') for c in (-.8, .8)]
    B.punkt('M_lampa_ostrz_1', (*(G[int(np.argmax(h))]), z + float(h.max())))


def podium(B, lod):
    """Dwa piętra szkła między białymi falami; na dachu taras z basenem."""
    S = B.cz(lod); n = 28 if lod else 72; t = katy_rowne(34.0, 22.0, n, 3.2); u = np.arange(n) / n; P = na_owalu(33.2, 21.6, t, 3.2) + (1.0, CY); L = len(P); sr = (1.0, CY, 5); e = np.roll(P, -1, 0) - np.roll(P, 1, 0); nor = np.stack([e[:, 1], -e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    fr = lambda j: P[j][1] < CY - 17 and P[(j + 1) % L][1] < CY - 17
    for k, (z, dw) in enumerate(((Z0, 0.0), (5.5, .8))):
        W = P + nor * (dw - 1.8); d = .9 + dw + 1.3 * np.sin(2 * PI * 5 * u + 1.9 * k) * (.6 + .4 * np.sin(2 * PI * u)); O = P + nor * d[:, None]; zg = z + (4.3 if k == 0 else 4.2)
        S.plat([z_wys(W, z), z_wys(W, zg)], lambda a, j, k=k: ('szyba' if not lod and fr(j) and k == 0 else 'okno-pokoj' if k else 'okno'), od=sr, zj=True, tafle=True)
        if lod: S.plat([z_wys(W, zg), z_wys(O, zg + .2), z_wys(O, zg + 1.5)] + ([] if k else [z_wys(W, zg + 1.5)]), lambda a, b: 'okladzina-2' if a == 0 else 'okladzina', od=sr, zj=True, gl=False); continue
        S.plat([z_wys(W, zg), z_wys(O - nor * .3, zg)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); S.plat([z_wys(O - nor * .3, zg), z_wys(O - nor * .16, zg + .12), z_wys(O, zg + .25)], lambda a, b: 'okladzina' if a else 'obrys', od=sr, zj=True); S.plat([z_wys(O, zg + .25), z_wys(O + nor * .12, zg + .9), z_wys(O - nor * .1, zg + 1.55)], 'okladzina', od=sr, zj=True); S.plat([z_wys(O - nor * .1, zg + 1.55), z_wys(O - nor * .42, zg + 1.55)], 'mosiadz' if k else 'okladzina', kier=(0, 0, 1), zj=True, gl=False)
        S.plat([z_wys(O - nor * .42, zg + 1.55), z_wys(O - nor * .42, zg + .9 if k == 0 else ZB)], 'okladzina-2', do=(1, CY, 30), zj=True); 
        if k == 0: S.plat([z_wys(O - nor * .42, zg + .9), z_wys(P + nor * (.8 - 1.8), zg + .9)], 'drewno', kier=(0, 0, 1), zj=True, gl=False)
    S.lico(z_wys(O - nor * .42 if not lod else O, ZB if not lod else 11.2), 'drewno', kier=(0, 0, 1)); z = ZB if not lod else 11.2
    # taras na dachu podium: basen w kształcie nerki po lewej, żywopłoty, leżaki, parasole
    a = np.linspace(0, 2 * PI, 14 if lod else 30, endpoint=False); Q = np.stack([-22.0 + 6.8 * np.cos(a) - 1.6 * np.sin(a) ** 2, CY + 1.5 + 11.5 * np.sin(a)], 1); S.bryla(Q, z, z + .45, 'okladzina', gora='woda')
    if lod: return
    for i, (x, y) in enumerate(((-14.2, CY - 13.5), (-12.6, CY - 9.8), (-14.0, CY + 15.4), (26.4, CY - 11.0), (28.6, CY - 5.0), (28.8, CY + 6.0), (25.6, CY + 13.0))):
        S.obrotowa(x, y, [(1.7, z + 2.4, ('turkus', 'okladzina', 'mosiadz')[i % 3]), (0, z + 3.0)], 8, gl=False); S.rura([(x, y, z), (x, y, z + 2.9)], .05, 'mosiadz', 4); [S.skrzynka(x + c - .36, x + c + .36, y - 1.6, y + .3, z, z + .4, 'okladzina') for c in (-.9, .9)]
    for q in ((-31.0, -29.7, CY - 7, CY + 9), (20.0, 27.0, CY + 16.4, CY + 17.8), (-9.0, 8.0, CY + 18.0, CY + 19.3), (18.0, 25.0, CY - 17.6, CY - 16.3)): C.donica(S, zaokr(*q, .6, 2) + (0, 0), lod) if False else donica_na(S, zaokr(*q, .6, 2), z)
    # wnętrze holu za szybą frontu: posadzka, ściana, światła, recepcja, sofy
    x0, x1, y0, y1 = -21.0, 21.0, CY - 19.0, CY - 13.5; S.lico([(x0, y0, .20), (x1, y0, .20), (x1, y1, .20), (x0, y1, .20)], 'drewno-sw', kier=(0, 0, 1)); S.lico([(x0, y1, .2), (x1, y1, .2), (x1, y1, 4.4), (x0, y1, 4.4)], 'wnetrze-cieple-2', kier=(0, -1, 0)); S.lico([(x0, y0, 4.38), (x1, y0, 4.38), (x1, y1, 4.38), (x0, y1, 4.38)], 'okladzina-2', kier=(0, 0, -1))
    for k, x in ((1, x0), (-1, x1)): S.lico([(x, y0, .2), (x, y1, .2), (x, y1, 4.4), (x, y0, 4.4)], 'wnetrze-cieple-2', kier=(k, 0, 0))
    for x in np.linspace(-17, 17, 8): S.lico([(x - 1.2, y0 + 2.0, 4.34), (x + 1.2, y0 + 2.0, 4.34), (x + 1.2, y0 + 2.4, 4.34), (x - 1.2, y0 + 2.4, 4.34)], 'lampa', kier=(0, 0, -1))
    S.bryla(owal(4.6, .7, 14, 2.6, 3.0, y1 - 1.3), .2, 1.3, 'biel-sw', gora='drewno-sw', gl=True)
    for x, m in ((-16, 'turkus-sw'), (-12, 'biel-sw'), (12, 'turkus-sw'), (16, 'biel-sw')): S.bryla(zaokr(x - 1.4, x + 1.4, y0 + 1.2, y0 + 2.2, .3, 2), .2, .72, m); S.bryla(zaokr(x - 1.4, x + 1.4, y0 + 2.2, y0 + 2.6, .15, 2), .2, 1.15, m)
    for i in range(16): q = 2.4 * i; r = .35 + .12 * i; S.obrotowa(-3.0 + r * math.cos(q), y0 + 2.6 + .7 * r * math.sin(q), [(0, 2.7 + .05 * i, 'lampa-cicha'), (.11, 2.85 + .05 * i, 'lampa-cicha'), (0, 3.0 + .05 * i)], 4, gl=False)


def donica_na(S, P, z):
    """Krzewy w donicy na dachu."""
    C.donica(S, P, 0, .5, .8, z=z)


def podjazd(B, lod):
    S = B.cz(lod); px, py = PX; n = 20 if lod else 44; z = Z0 + .015; O, I = owal(18.0, 11.0, n, 2.2, px, py), owal(11.2, 5.0, n, 2.1, px, py); O[:, 1] = np.maximum(O[:, 1], -37.6); S.plat([z_wys(I, z), z_wys(O, z)], 'rama', kier=(0, 0, 1), zj=True, gl=False)
    for x in (px - 12.4, px + 12.4): S.lico([(x - 2.8, -38.85, z - .001), (x + 2.8, -38.85, z - .001), (x + 2.2, -33.4, z - .001), (x - 2.2, -33.4, z - .001)], 'rama', kier=(0, 0, 1))
    if not lod: S.plat([z_wys(odsun(O, -.40), z + .015), z_wys(odsun(O, -.18), z + .015)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)
    J = odsun(I, -.35); S.plat([z_wys(I, Z0), z_wys(I, Z0 + .5), z_wys(J, Z0 + .5)], 'okladzina', od=(px, py, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .42), 'woda', kier=(0, 0, 1))
    # rzeźba fali w fontannie: trzy złote wstęgi zwijające się w grzbiet
    m = 7 if lod else 22
    for k in range(1 if lod else 3):
        q = np.linspace(0, 1, m); s = 1.0 - .20 * k; X = px - 6.6 * s + 11.0 * s * q - 2.8 * s * np.maximum(q - .72, 0) / .28 * np.sin((q - .72) / .28 * PI * .55).clip(0); Z = Z0 + .5 + 5.4 * s * np.sin(q ** 1.5 * PI * .62) ** 1.6 - 1.3 * s * (np.maximum(q - .72, 0) / .28) ** 2; S.rura(np.stack([X, py + (k - 1) * .95 * np.ones(m), Z], 1), np.interp(q, (0, .5, 1), (.10, .42 * s, .06)), 'mosiadz-sw', 4 if lod else 7)
    # daszek jak liść: od drzwi nad jezdnię, na dwóch smukłych słupach
    k = 9 if lod else 21; x = np.linspace(-13.0, 13.0, k); w = np.sqrt(np.maximum(1 - (x / 13.05) ** 2, 0)) ** .8; y1 = CY - 20.0; F = np.stack([px + x, y1 - 11.5 * w], 1); T = np.stack([px + x * .98, np.full(k, y1 + .8)], 1); M_ = T + (F - T) * .55; zt, zm_, zf = 5.75 * np.ones(k), 6.5 + .8 * w, 6.2 + 1.7 * w; g = lambda P, q: np.concatenate([P, q[:, None]], 1)
    S.plat([g(T, zt), g(M_, zm_), g(F, zf)], 'okladzina', kier=(0, 0, 1)); S.plat([g(T, zt - .5), g(M_, zm_ - .45), g(F, zf - .3)], 'okladzina-2', kier=(0, 0, -1)); S.plat([g(F, zf - .3), g(F, zf)], 'mosiadz', kier=(0, -1, 0))
    if not lod: S.plat([g(M_ + (F - M_) * .80, zm_ + (zf - zm_) * .80 - .38), g(M_ + (F - M_) * .87, zm_ + (zf - zm_) * .87 - .37)], 'linia-ciepla', kier=(0, 0, -1), gl=False)
    for x in (px - 7.4, px + 7.4): S.rura([(x, y1 - 6.4, Z0), (x * 1.0, y1 - 6.8, 6.6)], (.34, .20), 'mosiadz', 4 if lod else 8)
    if lod: return
    for x in (px - 6.4, px + 6.4): C.krag_swiatla(S, x, y1 - 3.2, 4.1, Z0 + .012)
    S.listwa(np.array([(px, y1 + 1.0, Z0), (px, y1 - 5.4, Z0)]), 4.4, .03, 'dywan'); B.punkt('M_wejscie', (px, y1 - 5.4, Z0), (0, -1, 0))


def otoczenie(B, lod):
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=13.0, oczko=13.0, pod=lambda x, y: abs((x - 1) / 33) ** 3 + abs((y - CY) / 21) ** 3 < 1)
    for q in ((-37.4, -36.0, -33.0, -14.0), (22.0, 34.0, -37.4, -36.0), (36.0, 37.4, -8.0, 26.0), (-24.0, -8.0, 36.2, 37.6)): C.donica(S, zaokr(*q, .6, 1 if lod else 2), lod)
    for x, y in ((-29.5, -31.5), (-25.6, -14.4), (20.0, -14.4), (24.6, -20.0), (24.6, -27.5), (-31.0, -23.0)): C.kula_zieleni(S, x, y, lod, 1.05, 1.2)
    # brama dostaw z boku podium i postój
    S.lico([(26.6, -31.0, Z0 + .015), (36.0, -31.0, Z0 + .015), (36.0, -11.5, Z0 + .015), (26.6, -11.5, Z0 + .015)], 'rama', kier=(0, 0, 1))
    if lod: return
    for k in range(7): y = -30.4 + 3.05 * k; S.lico([(27.0, y - .06, Z0 + .027), (35.6, y - .06, Z0 + .027), (35.6, y + .06, Z0 + .027), (27.0, y + .06, Z0 + .027)], 'okladzina', kier=(0, 0, 1))
    for k in range(6): y = -28.9 + 3.05 * k; S.skrzynka(35.4, 35.8, y - .2, y + .2, Z0, 1.5, 'okladzina'); S.lico([(35.38, y - .13, 1.05), (35.38, y + .13, 1.05), (35.38, y + .13, 1.35), (35.38, y - .13, 1.35)], 'linia-turkus', kier=(-1, 0, 0))
    B.punkt('M_wjazd_1', (31.0, -9.0, Z0), (0, -1, 0), szerokosc=5.0, wysokosc=4.0)
    for x, y, k in ((-37.0, -36.6, 45), (-37.0, -8, 0), (-37.0, 20, 0), (24.0, -34.0, 160), (36.6, -34.6, 135), (37.0, 30, 180), (10, 37.2, -90), (-28, 37.2, -90)): C.lampa(B, S, x, y, lod, 5.4, k, 1.3, 6.4)
    C.totem(B, S, -23.6, -36.2, 9.0, 0, lod, 'obrys'); lozko(S, -23.6, -36.62, 6.2, .12, 1.5, -90, 'linia-ciepla')
    for i, (x, y) in enumerate(((-33, -28), (-34, -4), (-35, 32), (34, 33), (16, 36), (22, -31), (-8, -13.4))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('27', 'hotel-miejski', 'Hotel „Fala”', DZ, 100.0, (24000, 3600))
    for lod in (0, 1): otoczenie(B, lod); podjazd(B, lod); podium(B, lod); wieza(B, lod)
    B.dodatki['pokoje'] = 280; return B
