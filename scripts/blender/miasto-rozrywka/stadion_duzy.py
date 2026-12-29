# -*- coding: utf-8 -*-
"""STADION DUŻY: okrągła biała misa między falującymi wstęgami, nad nią dwa odchylone łuki, a dach zamyka się jak przesłona aparatu.

Dwanaście łopat obraca się o 60° wokół czopów na pierścieniu otworu. Wewnętrzna krawędź łopaty to 60° łuku otworu, dlatego otwarta leży
dokładnie na jego brzegu, a zamknięta sięga środka. Wysokość zależy tylko od promienia w pozie zamkniętej, więc łopaty się nie przenikają.
Podgląd i eksport: `buduj.py stadion-duzy`.
"""
import math
import numpy as np
import czesci as C
import imprezy as I_
from czesci import Z0, zam
from siatka import A, PI, jedn, katy_rowne, krzywa, na_owalu, obrot, odsun, owal, z_wys, zaokr

DZ = (234.0, 208.0); CY = 5.0                         # działka, środek misy
RD, RO, ZK, ZO = 97.0, 59.0, 40.0, 33.5               # okap dachu, otwór, płaska korona, brzeg okapu
RP = 86.0                                             # do tego promienia korona jest płaska (leżą na niej otwarte łopaty)
LP = 12                                               # łopat przesłony
BOISKO, PROG = (105.0, 68.0), (58.0, 40.5, 4.0)
DOL, GORA = (22, .78, .43, 1.3), (26, .74, .56, 15.4) # trybuny: rzędów, głębokość, wznios, wysokość pierwszego stopnia
ODS = 13.6                                            # odsunięcie górnej trybuny od progu boiska
MIEJSC = 0

kr = lambda r, n: np.stack([r * np.cos(np.arange(n) * 2 * PI / n), CY + r * np.sin(np.arange(n) * 2 * PI / n)], 1)
SR = (0, CY, 0)


# ------------------------------------------------------------------------------------------------ dach

def lopata(k, tt, qq):
    """Siatka łopaty k w pozie zamkniętej: wiersze tt [0 — brzeg, 1 — środek], kolumny qq [0 — własna krawędź, 1 — krawędź następnej]."""
    P0 = np.array([RO, 0.0]); a = np.asarray(tt, float) * PI / 3; q = np.stack([RO * np.cos(a), RO * np.sin(a)], 1) - P0; c, s = math.cos(PI / 3), math.sin(PI / 3); L = np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c], 1) + P0; r = np.linalg.norm(L, axis=1); r0 = np.where(np.asarray(tt) < 1e-6, RO + 2.4, r); L = L * (r0 / np.maximum(r, 1e-6))[:, None]
    f = 2 * PI / LP * (k + np.asarray(qq, float)); z = ZK + .75 + 5.6 * (1 - np.minimum(r / RO, 1) ** 2); return np.array([[(x * math.cos(g) - y * math.sin(g), CY + x * math.sin(g) + y * math.cos(g), h) for g in f] for (x, y), h in zip(L, z)])


def przeslona(B, lod):
    tt = np.array((0, .08, .32, .58, .84, 1)) if lod else np.array((0, .07, .22, .38, .54, .70, .85, .95, 1)); qq = np.array((0, .10, .90, 1.0)) if lod else np.array((0, .09, .36, .63, .90, 1.05))
    for k in range(LP):
        nz = 'ruch_lopata_%d' % (k + 1); S = B.cz(lod, nz); t = 2 * PI * k / LP; piv = A(RO * math.cos(t), CY + RO * math.sin(t), ZK); M = obrot((0, 0, 1), -60.0); G = (lopata(k, tt, qq) - piv) @ M.T + piv; d = A(0, 0, .55)
        if not lod: G[:, -1, 2] -= .16                                           # zakładka pod następną łopatę
        ciemne = (lambda i, j: j == 1 and 1 <= i <= 3) if lod else (lambda i, j: 1 <= j <= 3 and 1 <= i <= 5); S.plat(G, lambda i, j: None if ciemne(i, j) else 'okladzina', kier=(0, 0, 1)); S.plat(G, lambda i, j: 'szyba' if ciemne(i, j) else None, kier=(0, 0, 1), tafle=True)
        if not lod: S.plat(G - d, 'okladzina-2', kier=(0, 0, -1)); S.obrotowa(piv[0], piv[1], [(1.5, ZK - .1, 'okladzina'), (1.5, ZK + 1.5, 'mosiadz'), (1.1, ZK + 1.8, 'mosiadz'), (0, ZK + 1.8)], 12)
        c = tuple(G.reshape(-1, 3).mean(0) - (0, 0, .3)); S.plat([G[:, 0] - d, G[:, 0]], 'mosiadz', od=c, gl=False); S.plat([G[0] - d, G[0]], 'okladzina', od=c, gl=False); S.plat([G[:, -1] - d, G[:, -1]], 'okladzina', od=c, gl=False)
        if lod == 0: B.ruch(nz, 'stan-obrot', tuple(piv), (0, 0, 1), 'Łopata przesłony: obraca się wokół czopa i razem z jedenastoma pozostałymi zamyka otwór nad boiskiem.', zakres=60.0)


def dach(B, lod):
    S = B.cz(lod); n = 36 if lod else 120; g = lambda r, z: z_wys(kr(r, n), z); od = (0, CY, 0)
    prof = [(RD, ZO), (RD - 1.6, ZO + 1.0), (92.4, 37.0), (RP + 1.4, ZK - .3), (RP, ZK)] if not lod else [(RD, ZO), (92.4, 37.0), (RP, ZK)]
    S.plat([g(r, z) for r, z in prof], 'okladzina', kier=(0, 0, 1), zj=True); S.plat([g(RP, ZK), g(RO + 2.6, ZK)], 'okladzina-2' if not lod else 'okladzina', kier=(0, 0, 1), zj=True, gl=False)
    S.plat([g(RD, ZO - 1.5), g(RD, ZO)], 'okladzina', od=od, zj=True); S.plat([g(RD - 1.6, ZO - 1.9), g(RD, ZO - 1.5)], 'linia-ciepla', od=(0, CY, 60), zj=True, gl=False); S.plat([g(RD - 1.6, ZO - 1.9), g(RO + 3.0, ZK - 3.2)], 'okladzina-2', kier=(0, 0, -1), zj=True)
    # pierścień otworu: biała belka ze złotym rantem
    S.plat([g(RO + 2.6, ZK), g(RO + 2.6, ZK + .55), g(RO + .4, ZK + .55)], 'okladzina', od=(0, CY, ZK - 8), zj=True, gl=False); S.plat([g(RO + .4, ZK + .55), g(RO + .1, ZK + .2)], 'mosiadz', do=(0, CY, ZK + 6), zj=True, gl=False); S.plat([g(RO + .1, ZK + .2), g(RO + .1, ZK - 1.9)], 'okladzina', do=(0, CY, ZK), zj=True)
    S.plat([g(RP + 1.0, ZK - .18), g(RP + 1.5, ZK - .28)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)
    for nz, mt in (('im_listwa_0', 'okladzina-3'), ('im_listwa_1', 'listwa-boiska'), ('im_listwa_2', 'listwa-sceny'), ('im_listwa_3', 'obrys')): Q = B.cz(lod, nz); Q.plat([g(RO + .1, ZK - 2.5), g(RO + .1, ZK - 1.9)], mt, do=(0, CY, ZK), zj=True, gl=False)
    # lampy boiska w belce otworu: osiem grup po sześć
    for nz, mt in (('im_lampy_0', 'okladzina-3'), ('im_lampy_1', 'jupiter')):
        Q = B.cz(lod, nz)
        for k in range(8):
            t0 = 2 * PI * (k + .5) / 8
            for i in range(1 if lod else 6):
                t = t0 + (0 if lod else (i - 2.5) * .034); p = A((RO + 1.2) * math.cos(t), CY + (RO + 1.2) * math.sin(t), ZK - 3.3); kier = jedn(A(0, CY, 0) - p); u = jedn(np.cross((0, 0, 1), kier)); v = np.cross(kier, u); w = 5.6 if lod else .8; o = owal(w, .8, 6 if lod else 8, 2); Q.lico([p + u * a + v * b for a, b in o], mt, kier=tuple(kier))
    if lod: return
    for k in range(8): t = 2 * PI * (k + .5) / 8; q = np.linspace(-.115, .115, 7); S.rura([(( RO + 1.6) * math.cos(t + a), CY + (RO + 1.6) * math.sin(t + a), ZK - 3.3) for a in q], .75, 'rama', 6)
    for i in range(LP):                                                         # tory, po których jadą końce łopat, i rowki korony
        t0 = 2 * PI * i / LP; q = np.linspace(0, 1, 11); r = RO + 4 + (RP - RO - 6) * np.sin(q * PI / 2); S.listwa(np.stack([r * np.cos(t0 + q * .62), CY + r * np.sin(t0 + q * .62), 0 * q + ZK], 1), .5, .05, 'rama', konce=False)
    for i in range(0, n, 2):                                                    # szwy okapu, w osiach żeber wstęg
        t = 2 * PI * i / n; p = [A(r * math.cos(t), CY + r * math.sin(t), z + .06) for r, z in ((RD - 1.7, ZO + 1.0), (92.4, 37.0), (RP + 1.6, ZK - .34))]; b = A(-math.sin(t), math.cos(t), 0) * .16; S.grupa(); [S.lico([p[k] - b, p[k + 1] - b, p[k + 1] + b, p[k] + b], 'okladzina-3', kier=(0, 0, 1)) for k in (0, 1)]


def luki(B, lod):
    """Dwa łuki od narożnika do narożnika, odchylone na zewnątrz; cięgna trzymają pierścień korony."""
    S = B.cz(lod)
    for s in (1, -1):
        u = np.linspace(0, PI, 15 if lod else 41); X = 111.5 * np.cos(u); h = 61.0 * np.sin(u) ** .80; Y = CY * (1 - np.sin(u)) + s * (64 + 35.5 * np.sin(u) ** 1.1); P = np.stack([X, Y, h + Z0], 1); P[[0, -1], 2] = 1.0; r = 1.35 + 1.5 * np.abs(np.cos(u)) ** 1.6; S.rura(P, r, 'okladzina', 5 if lod else 10); S.rura(P + np.stack([0 * u, -s * r * .55, r * .86], 1), .20 if not lod else .3, 'obrys', 3 if lod else 4)
        for e in (1, -1): S.obrotowa(e * 111.5, float(P[0][1]), [(4.2, Z0, 'okladzina'), (3.6, 1.3, 'okladzina'), (2.6, 1.6)], 8 if lod else 18)
        if lod: continue
        for k in range(6, 35, 2):
            t = math.atan2(s * 1.0, P[k, 0] / 62.0); q = A((RP + 3) * math.cos(t), CY + (RP + 3) * math.sin(t), ZK - .6); S.rura([P[k], q], .13, 'metal', 3)
        m = len(u) // 2; B.punkt('M_lampa_ostrz_%d' % (1 if s > 0 else 2), P[m] + (0, 0, r[m]))


# ------------------------------------------------------------------------------------------------ elewacja i misa

def elewacja(B, lod):
    """Trzy białe wstęgi falują dookoła; nad wejściem wznoszą się w portal. Między nimi szkło, u góry ciemne żaluzje."""
    S = B.cz(lod); n = 40 if lod else 120; t = np.arange(n) * 2 * PI / n; dt = (t - 1.5 * PI + PI) % (2 * PI) - PI; g = lambda r, z: np.concatenate([kr(r, n) if np.ndim(r) == 0 else np.stack([r * np.cos(t), CY + r * np.sin(t)], 1), np.broadcast_to(np.asarray(z, float), n).reshape(-1, 1)], 1); od = (0, CY, 12); garb = lambda w: np.exp(-(dt / w) ** 2)
    wst = [(8.2 + 5.6 * garb(.23) + .7 * np.sin(3 * t + .4), 3.2, 90.6), (16.9 + 3.4 * garb(.30) + 1.0 * np.sin(3 * t + 1.9), 3.4, 92.0), (25.6 + 1.3 * garb(.4) + 1.1 * np.sin(3 * t + 3.4), 3.8, 93.6)]; dol = np.full(n, .5); wej = lambda j: abs(dt[j]) < .235 and abs(dt[(j + 1) % n]) < .235
    S.plat([g(90.0, Z0), g(90.0, .5)], lambda i, j: None if wej(j) else 'rama', od=od, zj=True, gl=False)
    for i, (z, h, r) in enumerate(wst):
        rw = 90.0 + 1.3 * i; S.plat([g(rw, dol), g(rw, z - h / 2)], lambda a, j, i=i: ('szyba' if i == 0 and wej(j) and not lod else 'okno'), od=od, zj=True, tafle=True)
        if lod: S.plat([g(rw, z - h / 2), g(r + 2.0, z - h / 2 + .4), g(r + 2.6, z + h / 2), g(rw + .6, z + h / 2 + .2)], 'okladzina', od=od, zj=True)
        else:
            S.plat([g(rw, z - h / 2), g(r + 1.7, z - h / 2 + .10)], 'okladzina-2', kier=(0, 0, -1), zj=True); S.plat([g(r + 1.7, z - h / 2 + .10), g(r + 2.0, z - h / 2 + .34)], 'obrys', od=od, zj=True, gl=False); S.plat([g(r + 2.0, z - h / 2 + .34), g(r + 2.5, z), g(r + 2.6, z + h / 2 - .35)], 'okladzina', od=od, zj=True)
            S.plat([g(r + 2.6, z + h / 2 - .35), g(r + 2.45, z + h / 2 - .1)], 'mosiadz', od=od, zj=True, gl=False); S.plat([g(r + 2.45, z + h / 2 - .1), g(rw + .6, z + h / 2 + .25)], 'okladzina', kier=(0, 0, 1), zj=True)
        dol = z + h / 2
    # żaluzje pod okapem i smukłe wsporniki dachu
    S.plat([g(93.6, dol), g(93.9, ZO - 2.2)], 'rama', od=od, zj=True)
    for k in range(0, n, 1 if lod else 2):
        a = t[k]; e, f = A(math.cos(a), math.sin(a), 0), A(-math.sin(a), math.cos(a), 0); p, q = SR + e * 95.6 + A(0, 0, dol[k] - .4), SR + e * 96.0 + A(0, 0, ZO - 1.6); w = .55 if lod else .26; S.grupa(); [S.lico([p + f * w * s, q + f * w * s, q + f * w * s - e * 1.9, p + f * w * s - e * 1.9], 'okladzina', kier=tuple(f * s)) for s in (1, -1)]; S.lico([p - f * w, p + f * w, q + f * w, q - f * w], 'okladzina', kier=tuple(e))


def misa(B, lod):
    """Dwie trybuny, między nimi pierścień lóż ze szkłem, dookoła boiska banda z ekranem."""
    global MIEJSC
    S = B.cz(lod); n = 48 if lod else 96; P = na_owalu(*PROG[:2], katy_rowne(*PROG[:2], n, PROG[2]), PROG[2]) + (0, CY); do = (0, CY, 2); MIEJSC = 0; ob = lambda d: odsun(P, d)
    for (rz, gl, wz, z0), od_ in ((DOL, 0.0), (GORA, ODS)): _, _, ile = C.trybuna(S, ob(od_), z0, rz, gl, wz, CY); MIEJSC += ile * rz
    h0 = DOL[3] + C.GLOWA; Pw = ob(-.25); S.plat([z_wys(Pw, .1), z_wys(Pw, 1.15)], 'okladzina', do=do, zj=True); S.plat([z_wys(Pw, 2.35), z_wys(Pw, h0 + .06), z_wys(ob(.05), h0 + .06)], 'okladzina', do=(0, CY, 9), zj=True, gl=False)
    L = zam(Pw); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; d /= d[-1]; U = np.stack([np.stack([d, 0 * d], 1), np.stack([d, 0 * d + 1], 1)]); S.plat([z_wys(L, 1.15), z_wys(L, 2.35)], 'ekran-banda', do=do, uv=U)
    # loże: szkło w cieniu górnej trybuny, nad nim druga banda
    zt = DOL[3] + DOL[0] * DOL[2] + C.GLOWA; g0 = DOL[0] * DOL[1]; b = ob(g0 + .3); hb = GORA[3] + C.GLOWA; F = ob(ODS - .1); S.plat([z_wys(b, DOL[3] + DOL[0] * DOL[2] - .2), z_wys(b, zt)], 'okladzina', do=(0, CY, zt), zj=True, gl=False); S.plat([z_wys(b, zt), z_wys(b, zt + 2.7)], 'okno' if lod else 'witryna', do=(0, CY, zt), zj=True, tafle=True); S.plat([z_wys(F, GORA[3] - 1.1), z_wys(b, zt + 2.7)], 'okladzina-2', kier=(0, 0, -1), zj=True)
    F2 = zam(F); S.plat([z_wys(F, GORA[3] - 1.1), z_wys(F, GORA[3] - .55)], 'okladzina', do=(0, CY, zt), zj=True); S.plat([z_wys(F2, GORA[3] - .55), z_wys(F2, GORA[3] + .45)], 'ekran-banda', do=(0, CY, zt), uv=U); S.plat([z_wys(F, GORA[3] + .45), z_wys(F, hb + .05), z_wys(ob(ODS + .06), hb + .05)], 'okladzina', do=(0, CY, hb + 9), zj=True, gl=False)
    # ściana za ostatnim rzędem, galeria i przejście do elewacji
    g1 = ODS + GORA[0] * GORA[1]; zg = GORA[3] + GORA[0] * GORA[2] + C.GLOWA; K = ob(g1 + .2); S.plat([z_wys(K, zg - .4), z_wys(K, zg + .9)], 'mosiadz', do=(0, CY, zg), zj=True, gl=False); S.plat([z_wys(K, zg + .9), z_wys(K, 36.4)], 'wnetrze-cieple', do=(0, CY, zg), zj=True)


def ekrany(B, lod):
    """Cztery ekrany pod belką otworu, na skosach boiska."""
    S = B.cz(lod)
    for k in range(4): t0 = PI / 4 + k * PI / 2; q = np.linspace(-.19, .19, 3 if lod else 9)[::-1]; C.ekran_luk(S, np.stack([(RO - 1.2) * np.cos(t0 + q), CY + (RO - 1.2) * np.sin(t0 + q)], 1), ZK - 13.6, ZK - 5.6, (-math.cos(t0), -math.sin(t0), 0), 'ekran-boisko', not lod)


# ------------------------------------------------------------------------------------------------ wejście i plac

def wejscie(B, lod):
    """Portal pod uniesioną wstęgą: schody, hol za szybą, daszek ze złotą krawędzią i ekran od ulicy."""
    S = B.cz(lod); m = 9 if lod else 17; a = np.linspace(-.215, .215, m) + 1.5 * PI; L = lambda r, z: np.stack([r * np.cos(a), CY + r * np.sin(a), np.full(m, float(z))], 1); od = (0, CY, 4)
    for k in range(1 if lod else 4): r = 95.6 - 1.15 * k; z = Z0 + .15 * (k + 1); S.plat([L(r, z - .15), L(r, z)], 'okladzina-2', od=od, gl=False); S.plat([L(r, z), L(r - 1.15 if k < 3 and not lod else 88, z)], 'okladzina-2', kier=(0, 0, 1), gl=False)
    zb = 9.9; S.plat([L(92.0, zb), L(98.4, zb + .7), L(98.6, zb + 1.2)], lambda i, j: 'okladzina-2' if i == 0 else 'mosiadz', kier=(0, -1, -.6), gl=False); S.plat([L(98.6, zb + 1.2), L(92.0, zb + 1.2)], 'okladzina', kier=(0, 0, 1), gl=False); S.plat([L(97.6, zb + .60), L(98.1, zb + .655)], 'linia-ciepla', kier=(0, 0, -1), gl=False)
    if not lod:
        z0 = Z0 + .62; S.plat([L(89.8, z0), L(80.0, z0)], 'drewno-sw', kier=(0, 0, 1), gl=False); S.plat([L(80.0, z0), L(80.0, 11.0)], 'wnetrze-cieple-2', kier=(0, -1, 0)); S.plat([L(89.8, 11.0), L(80.0, 11.0)], 'okladzina-2', kier=(0, 0, -1), gl=False)
        for j in range(1, m - 1, 2):
            for r in (82.6, 86.4): c = A(r * math.cos(a[j]), CY + r * math.sin(a[j]), 10.9); S.lico([c + A(x, y, 0) for x, y in ((-1.3, -.24), (1.3, -.24), (1.3, .24), (-1.3, .24))], 'lampa', kier=(0, 0, -1))
        for j in range(0, m - 1, 2): p, q = L(80.05, z0)[j], L(80.05, z0)[j + 1]; S.lico([p, q, q + (0, 0, 3.4), p + (0, 0, 3.4)], 'drzwi', kier=(0, -1, 0), uv=True)
        for x in (-13, 0, 13): S.bryla(owal(3.2, .9, 14, 2.6, x, CY - 84.6), z0, z0 + 1.1, 'biel-sw', gora='drewno-sw', gl=True)
        for j in range(1, m - 1): p = L(90.0, z0)[j]; S.belka(p, p + (0, 0, 9.0), .16, .30, 'mosiadz')
        B.punkt('M_wejscie', (0, CY - 97.5, Z0), (0, -1, 0))
    q = np.linspace(-.150, .150, 5 if lod else 11) + 1.5 * PI; C.ekran_luk(S, np.stack([99.4 * np.cos(q), CY + 99.4 * np.sin(q)], 1) if False else np.stack([97.8 * np.cos(q), CY + 97.8 * np.sin(q)], 1), 16.8, 24.6, (0, -1, 0), 'ekran-front', not lod)
    if not lod: [S.belka((97.0 * math.cos(q[j]), CY + 97.0 * math.sin(q[j]), z), (92.4 * math.cos(q[j]), CY + 92.4 * math.sin(q[j]), z), .35, .35, 'rama') for j in (1, 5, 9) for z in (17.6, 23.8)]


def otoczenie(B, lod):
    """Cztery narożne place: od ulicy fontanny z kasami, z tyłu lądowiska latających autobusów; boczne wjazdy techniczne."""
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=18.0, pod=lambda x, y: math.hypot(x, y - CY) < 86)
    for r in (99.6, 102.4):                                                     # złote łuki posadzki
        for s in (1, -1): q = np.linspace(.30, .62, 5 if lod else 12) * s + 1.5 * PI; P = np.stack([r * np.cos(q), CY + r * np.sin(q)], 1); P = P[P[:, 1] > -103.2]; S.listwa(z_wys(P if s > 0 else P[::-1], Z0), .26, .025, 'mosiadz', konce=False) if len(P) > 1 else None
    for s in (1, -1):
        x, y = s * 88.0, -80.0; P = owal(15.0, 10.5, 16 if lod else 36, 2.4, x, y); J = odsun(P, -.6); S.plat([z_wys(P, Z0), z_wys(P, Z0 + .5), z_wys(J, Z0 + .5)], 'okladzina', od=(x, y, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .42), 'woda', kier=(0, 0, 1))
        if not lod:
            for i in range(9): q = 2 * PI * i / 9; S.obrotowa(x + 10.4 * math.cos(q), y + 6.6 * math.sin(q), [(.12, Z0 + .4, 'lampa-cicha'), (.12, Z0 + .62, 'lampa-cicha'), (0, Z0 + .72)], 4)
        u = np.linspace(0, 1, 6 if lod else 16); [S.rura(np.stack([x + s * 0 + (-6 + 12 * u) * c, y + (-6 + 12 * u) * d, Z0 + .4 + h * np.sin(PI * u)], 1), np.interp(u, (0, .5, 1), (.14, .34, .14)), 'mosiadz-sw', 3 if lod else 6) for c, d, h in ((1, .2, 6.6), (.3, .8, 5.2), (-.7, .6, 4.0))]
        for px, py in ((s * 62.0, -97.0), (s * 47.0, -98.4)):                    # kasy
            P = owal(4.6, 2.1, 12 if lod else 22, 2.8, px, py); S.plat([z_wys(P, Z0), z_wys(P, .95)], 'okladzina', od=(px, py, 1), zj=True); W = odsun(P, -.12); S.plat([z_wys(W, .95), z_wys(W, 2.5)], 'okno', od=(px, py, 1), zj=True, tafle=True); Dk = odsun(P, .9); S.plat([z_wys(W, 2.5), z_wys(Dk, 2.65), z_wys(Dk, 2.95), z_wys(odsun(P, .2), 3.15)], lambda i, j: ('obrys', 'okladzina', 'okladzina')[i], od=(px, py, 2.4), zj=True, gl=False); S.lico(z_wys(odsun(P, .2), 3.15), 'okladzina', kier=(0, 0, 1))
        # lądowisko latających autobusów w tylnym narożniku, z rampą
        xl, yl = s * 93.0, 84.0; C.ladowisko(S, xl, yl, 5.2, 12.0, lod); S.obrotowa(xl, yl, [(4.4, Z0, 'okladzina'), (3.2, 3.8, 'okladzina')], 8 if lod else 18); S.belka((xl - s * 8.0, yl - 8.0, 4.9), (xl - s * 17.0, yl - 21.0, Z0 + .1), 3.4, .3, 'okladzina-2')
        if not lod: B.punkt('M_ladowisko_%d' % (1 if s > 0 else 2), (xl, yl, 5.26), szerokosc=24.0, glebokosc=24.0); [S.obrotowa(xl + 11.4 * math.cos(q), yl + 11.4 * math.sin(q), [(.16, 5.2, 'lampa-cicha'), (.16, 5.45, 'lampa-cicha'), (0, 5.55)], 4) for q in np.arange(14) * 2 * PI / 14]
        # wjazd techniczny z boku
        S.lico([(s * 99.0, -58.0, Z0 + .015), (s * 107.0, -58.0, Z0 + .015), (s * 107.0, -103.85, Z0 + .015), (s * 99.0, -103.85, Z0 + .015)] if False else [(s * 104.0, -103.85, Z0 + .015), (s * 112.0, -103.85, Z0 + .015), (s * 112.0, -36.0, Z0 + .015), (s * 104.0, -36.0, Z0 + .015)], 'rama', kier=(0, 0, 1)); S.skrzynka(*sorted((s * 91.0, s * 103.6)), -48.0, -36.0, Z0, 5.8, 'okladzina', gora='dach'); S.lico([(s * 103.64, -46.2, Z0), (s * 103.64, -37.8, Z0), (s * 103.64, -37.8, 4.8), (s * 103.64, -46.2, 4.8)], 'metal', kier=(s, 0, 0))
        if not lod: S.lico([(s * 103.7, -45.6, 5.0), (s * 103.7, -38.4, 5.0), (s * 103.7, -38.4, 5.3), (s * 103.7, -45.6, 5.3)], 'lampa', kier=(s, 0, 0)); B.punkt('M_wjazd_%d' % (1 if s > 0 else 2), (s * 106.0, -42.0, Z0), (s, 0, 0), szerokosc=8.0, wysokosc=4.7); S.listwa(np.array([(s * 104.15, -103.4, Z0), (s * 104.15, -36.2, Z0)]), .18, .03, 'obrys', konce=False)
        for k, y in enumerate((-100.4,)): [C.totem(B, S, s * x, y, 11.0, 0, lod) for x in (26.0, 31.0)]
        for q in ((66.0, 98.0, -66.6, -65.2), (70.0, 76.0, -103.0, -101.6), (112.6, 114.2, 8, 40), (112.6, 114.2, -30, -6), (60.0, 76.0, 100.4, 101.8)): x0, x1 = sorted((s * q[0], s * q[1])); C.donica(S, zaokr(x0, x1, q[2], q[3], .6, 1 if lod else 2), lod) if not (q[0] == 66.0) else None
        for x, y in ((72.0, -88.0), (76.0, -70.5), (104.0 - 3.4, -92.0), (98.0, -66.0), (70.0, 97.0), (108.0, 62.0), (74.0, 74.6)): C.kula_zieleni(S, s * x, y, lod, 1.3, 1.5)
    if lod: return
    for x, y, k in ((-80, -100.6, 90), (80, -100.6, 90), (-18, -101.4, 90), (18, -101.4, 90), (-52, -92.0, 60), (52, -92.0, 120), (-101, -72, 30), (101, -72, 150), (-114.6, -20, 0), (114.6, -20, 180), (-114.6, 52, 0), (114.6, 52, 180), (-58, 101, -90), (58, 101, -90), (0, 102.6, -90)): C.lampa(B, S, x, y, lod, 7.0, k, 1.7, 8.5)
    for i, (x, y) in enumerate(((-112, -98), (112, -98), (-66, -84), (66, -84), (-100, 60), (100, 60), (-112, 98), (112, 98), (-78, 98), (78, 98))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('22', 'stadion-duzy', 'Stadion duży', DZ, 86.0, (52000, 9000)); I_.zapisz(B)
    B.impreza('im_listwa_0', 'pusty', 'Zgaszona listwa otworu.'); B.impreza('im_listwa_1', ('mecz', 'tor', 'festyn'), 'Listwa otworu świeci na boisko.'); B.impreza('im_listwa_2', 'koncert', 'Listwa otworu w barwie koncertu.'); B.impreza('im_listwa_3', 'gala', 'Złota listwa gali.'); B.impreza('im_lampy_0', ('pusty', 'koncert', 'gala'), 'Zgaszone lampy boiska.'); B.impreza('im_lampy_1', ('mecz', 'tor', 'festyn'), 'Zapalone lampy boiska.')
    for lod in (0, 1):
        otoczenie(B, lod); elewacja(B, lod); misa(B, lod); dach(B, lod); przeslona(B, lod); luki(B, lod); ekrany(B, lod); wejscie(B, lod)
        P = na_owalu(PROG[0] - .3, PROG[1] - .3, katy_rowne(*PROG[:2], 32 if lod else 72, PROG[2]), PROG[2]) + (0, CY); I_.murawa(B, lod, CY, *BOISKO, P); I_.koncert(B, lod, CY, P, BOISKO[0]); I_.gala(B, lod, CY, P, 1.05)
        if not lod: I_.druzyny(B, CY, *BOISKO)
    B.dodatki['dach'] = {'otwarty': 0, 'zamkniety': 1, 'wydarzenia': {'pusty': 1}}; B.dodatki['miejsca'] = dict(trybuny=int(MIEJSC), boisko=list(BOISKO)); return B
