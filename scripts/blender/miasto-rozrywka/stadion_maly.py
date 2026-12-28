# -*- coding: utf-8 -*-
"""STADION MIEJSKI (mały): biała muszla z otworem jak oko, cztery maszty, dach z dwóch par łusek.

Dach jest wycinkiem kuli, dlatego łuski jadą po nim obrotem wokół jednej osi (y przez środek kuli) i zawsze pasują do pokrycia.
Impreza zmienia wygląd częściami `im_*` (maska wydarzeń) i położeniem łusek `ruch_luska_*` (stan dachu 0 — otwarty, 1 — zamknięty).
Podgląd i eksport: `buduj.py stadion-maly`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0, zam
from siatka import A, PI, jedn, katy_rowne, krzywa, na_owalu, obrot, odsun, owal, z_wys, zaokr

DZ = (156.0, 130.0); CY = 5.0                         # środek stadionu bliżej tyłu: od frontu zostaje plac
R, ZC = 200.0, 26.0                                   # kula dachu: promień i szczyt
OKAP, OTWOR, SZKLO = (74.5, 56.0, 2.4), (49.0, 34.0, 2.6), (.50, .92)      # obrysy dachu; pas szkła między ułamkami drogi okap → otwór
GR = 1.1                                              # grubość dachu
BOISKO, PROG = (96.0, 62.0), (56.0, 38.5, 4.0)        # boisko; obrys pierwszego rzędu
RZ, GL, WZ, ZT = 13, .85, .46, 1.3                    # trybuna: rzędów, głębokość, wznios, stopień pierwszego rzędu
N = 72                                                # podział obwodu (żebra elewacji = żebra dachu)
W_TYPY = ('mecz', 'koncert', 'gala', 'tor', 'festyn')

T = katy_rowne(*OKAP[:2], N, OKAP[2])
obr = lambda a, b, w, t=T: na_owalu(a, b, t, w) + (0, CY)
zk = lambda P, d=0.0: ZC - R + np.sqrt((R + d) ** 2 - P[:, 0] ** 2 - (P[:, 1] - CY) ** 2)
nak = lambda P, d=0.0: np.concatenate([P, zk(P, d)[:, None]], 1)
MIEJSC = 0


def dach(B, lod):
    S = B.cz(lod); st = 2 if lod else 1; Ok, Ot = obr(*OKAP)[::st], obr(*OTWOR)[::st]; m = lambda f: Ok + (Ot - Ok) * f; sr = (0, CY, 0); f0, f1 = SZKLO; n = len(Ok)
    kr = (0, .035, .26, f0) if not lod else (0, f0)
    S.plat([nak(m(f), -.35 if f == 0 else 0) for f in kr], 'okladzina', kier=(0, 0, 1), zj=True)                    # pokrycie
    S.plat([nak(m(f1)), nak(m(1))], 'okladzina', kier=(0, 0, 1), zj=True)                                          # belka otworu
    S.plat([nak(m(f0)), nak(m(f1))], 'szyba', kier=(0, 0, 1), zj=True, tafle=True)                                  # pas szkła nad trybuną
    S.plat([nak(Ok, -.80), nak(Ok, -.35)], 'okladzina', od=sr, zj=True); S.plat([nak(m(.012), -GR), nak(Ok, -.80)], 'linia-ciepla', od=(0, CY, 40), zj=True, gl=False)      # okap z linią światła od spodu
    S.plat([nak(m(.036), .03), nak(m(.036 + (.006 if not lod else .012)), .03)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)                      # obrys dachu: nocą owal czyta się z góry
    S.plat([nak(m(.012), -GR), nak(m(f0), -GR)], 'okladzina-2', kier=(0, 0, -1), zj=True); S.plat([nak(m(f0), -GR), nak(m(f0), -.02)], 'okladzina', do=(0, CY, 20), zj=True)
    S.plat([nak(m(1), -.45), nak(m(1), .12), nak(m(.988), .12)], lambda i, j: ('mosiadz', 'obrys')[i], do=(0, CY, 30), zj=True, gl=False)
    if not lod:
        S.plat([nak(m(f1), -.02), nak(m(f1), -GR), nak(m(1), -GR - .25)], 'okladzina-2', od=(0, CY, 40), zj=True, gl=False)
        P0, P1 = m(f0 + .006), m(f1 + .02)                                                                          # żebra szkła, w osiach żeber elewacji
        for i in range(n):
            t = jedn(np.append(P1[i] - P0[i], 0)); b = np.cross((0, 0, 1), t) * .17; a0, a1 = nak(P0[i:i + 1], .16)[0], nak(P1[i:i + 1], .16)[0]; d = A(0, 0, .75)
            S.grupa(); S.lico([a0 - b, a1 - b, a1 + b, a0 + b], 'okladzina', kier=(0, 0, 1)); S.lico([a0 - b, a1 - b, a1 - b - d, a0 - b - d], 'okladzina', kier=tuple(-b)); S.lico([a0 + b, a1 + b, a1 + b - d, a0 + b - d], 'okladzina', kier=tuple(b))
        for i in range(0, n, 2):                                                                                    # niskie szwy na pełnej części
            q = [(m(f)[i] + m(f)[(i + 1) % n]) / 2 for f in (.045, .26, f0 - .02)]; t = jedn(np.append(q[2] - q[0], 0)); b = np.cross((0, 0, 1), t) * .13; g = nak(np.array(q), .13); S.grupa()
            for k in (0, 1): S.lico([g[k] - b, g[k + 1] - b, g[k + 1] + b, g[k] + b], 'okladzina-2', kier=(0, 0, 1)); [S.lico([g[k] + s * b, g[k + 1] + s * b, g[k + 1] + s * b - (0, 0, .16), g[k] + s * b - (0, 0, .16)], 'okladzina-2', kier=tuple(s * b)) for s in (1, -1)]
    # świetlna listwa otworu: zgaszona bez imprezy, w czasie imprezy świeci na boisko
    for nz, mt in (('im_listwa_0', 'okladzina-3'), ('im_listwa_1', 'listwa-boiska'), ('im_scena', 'listwa-sceny')): S = B.cz(lod, nz); S.plat([nak(m(1), -GR - .25), nak(m(1), -.45)], mt, do=(0, CY, 20), zj=True, gl=False)


def luski(B, lod):
    """Dwie pary łusek; w pozie wyjściowej (dach otwarty) leżą na końcach, jedna na drugiej."""
    ny = 9 if lod else 17; y = np.linspace(-1, 1, ny); y = np.sign(y) * np.abs(y) ** .8 * 34.5; f = (OTWOR[0] + .8) * np.maximum(1 - np.abs(y / (OTWOR[1] + .9)) ** OTWOR[2], 0) ** (1 / OTWOR[2]); os_ = (0, CY, ZC - R)
    kat = lambda x: math.degrees(math.asin(x / R)); jazda = (kat(OTWOR[0]) - kat(OTWOR[0] / 2), kat(OTWOR[0]))
    for s in (1, -1):
        for q in (0, 1):                                                       # 0 — zewnętrzna (bliżej okapu), 1 — wewnętrzna (dochodzi do środka)
            nz = 'ruch_luska_%d' % ((0 if s > 0 else 2) + q + 1); S = B.cz(lod, nz); dr = .55 + .75 * q; X1 = f + .2 - .4 * q; X0 = np.maximum(X1 - 25.6, 0 if q == 0 else 24.6 * 0)          # kształt w pozie zamkniętej
            if q == 1: X1 = np.maximum(f - 24.0, 0); X0 = np.zeros(ny)
            maska = X1 > X0 + .3; maska = maska | np.roll(maska, 1) | np.roll(maska, -1) if q else maska; X1 = np.maximum(X1, X0 + .02); yy, a, b = y[maska], X0[maska], X1[maska]; ks = (0, .5, 1) if lod else (0, .06, .30, .70, .94, 1)
            G = np.array([nak(np.stack([s * (a + (b - a) * k), yy + CY], 1), dr) for k in ks]); M = obrot((0, 1, 0), s * jazda[q]); c = A(*os_); G = (G - c) @ M.T + c
            pas = (lambda i, j: 'okladzina') if lod else (lambda i, j: 'szyba' if i in (1, 3) and 1 <= j < len(yy) - 2 else 'okladzina'); S.plat(G, pas, kier=(0, 0, 1))
            d = A(0, 0, .5); S.plat([G[0] - d, G[0]], 'mosiadz', kier=(-s, 0, 0), gl=False); S.plat([G[-1] - d, G[-1]], 'okladzina', kier=(s, 0, 0))
            for k in (0, -1): S.plat([G[:, k] - d, G[:, k]], 'okladzina', kier=(0, -1 if k == 0 else 1, 0))
            if not lod: S.plat([G[0] - d, G[-1] - d], 'okladzina-2', kier=(0, 0, -1))
            if lod == 0: B.ruch(nz, 'stan-obrot', os_, (0, 1, 0), 'Łuska dachu: jedzie po kuli dachu i razem z trzema pozostałymi zamyka otwór nad boiskiem.', zakres=round(-s * jazda[q], 3))


def elewacja(B, lod):
    S = B.cz(lod); st = 3 if lod else 1; t = T[::st]; n = len(t); sr = (0, CY, 0); W = obr(68.5, 50, 2.6, t); D, K = obr(70, 51.5, 2.5, t), obr(73.7, 55.3, 2.4, t); zo = zk(K, 0) - GR + .05
    # parter: hol z barami, wyżej biały gzyms i ściana trybun
    wej = lambda j: abs(W[(j)][0] + W[(j + 1) % n][0]) < 34 and W[j][1] < CY
    def okno(i, j):
        if wej(j): return None
        return 'okno' if lod or j % 3 else 'witryna'
    S.plat([z_wys(W, .5), z_wys(W, 4.4)], okno, od=sr, zj=True, tafle=True); S.plat([z_wys(W, Z0), z_wys(W, .5)], 'rama', od=sr, zj=True, gl=False)
    G1, G2 = odsun(W, 1.7), odsun(W, 1.5); S.plat([z_wys(W, 4.4), z_wys(G1, 4.7), z_wys(G1, 5.5)], lambda i, j: 'okladzina-2' if i == 0 else 'okladzina', od=(0, CY, 5), zj=True, gl=False); S.plat([z_wys(G1, 5.5), z_wys(W, 5.5)], 'dach', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(W, 5.5), z_wys(W, 7.7)], 'okladzina-2', od=sr, zj=True)
    # żebra
    for i in range(n):
        nor = np.append(jedn((D[i] - (0, CY)) / (70 ** 2, 51.5 ** 2)), 0); tt = np.cross((0, 0, 1), nor); p = [np.append(D[i], Z0), np.append(D[i] + nor[:2] * .9, 5.2), np.append((D[i] + K[i]) / 2 + nor[:2] * .75, 9.6), np.append(K[i], zo[i])]; w, g = ((.8, .62, .5, .46), (1.2, 1.0, 1.0, 1.7)) if not lod else ((1.4, 1.2, 1.1, 1.0), (1, 1, 1, 1.5)); ix = range(4) if not lod else (0, 2, 3); S.grupa()
        for sg in (1, -1): S.plat([[p[k] - nor * g[k] / 2 + tt * sg * w[k] / 2, p[k] + nor * g[k] / 2 + tt * sg * w[k] / 2] for k in ix], 'okladzina', kier=tuple(tt * sg), gl=False)
        S.plat([[p[k] + nor * g[k] / 2 - tt * w[k] / 2, p[k] + nor * g[k] / 2 + tt * w[k] / 2] for k in ix], 'okladzina', kier=tuple(nor))
        if not lod and i % 2 == 0: q0, q1 = p[1] + nor * .53, p[2] + nor * .53; S.lico([q0 - tt * .07, q0 + tt * .07, q1 + tt * .07, q1 - tt * .07], 'linia-ciepla', kier=tuple(nor))


def misa(B, lod):
    """Trybuna, banda z ekranem, galeria z lożami nad ostatnim rzędem."""
    global MIEJSC
    S = B.cz(lod); n = 36 if lod else N; t = katy_rowne(*PROG[:2], n, PROG[2]); P = obr(*PROG, t); I, O, ile = C.trybuna(S, P, ZT, RZ, GL, WZ, CY); MIEJSC = ile * RZ; h0 = ZT + C.GLOWA; Pw = odsun(P, -.25); do = (0, CY, 1)
    S.plat([z_wys(Pw, .1), z_wys(Pw, 1.15)], 'okladzina', do=do, zj=True); S.plat([z_wys(Pw, 2.35), z_wys(Pw, h0 + .06), z_wys(odsun(P, .05), h0 + .06)], 'okladzina', do=(0, CY, 9), zj=True, gl=False)
    L = zam(Pw); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; d /= d[-1]; S.plat([z_wys(L, 1.15), z_wys(L, 2.35)], 'ekran-banda', do=do, uv=np.stack([np.stack([d, 0 * d], 1), np.stack([d, 0 * d + 1], 1)]))
    # galeria: przeszklone loże dookoła, od środka i od ulicy
    zt = ZT + RZ * WZ + C.GLOWA; a, b = odsun(P, RZ * GL + .35), odsun(P, RZ * GL + 3.0); S.plat([z_wys(odsun(P, RZ * GL), zt), z_wys(a, zt + .1)], 'okladzina', kier=(0, 0, 1), zj=True, gl=False)
    S.plat([z_wys(a, zt + .1), z_wys(a, zt + 2.5)], 'okno' if lod else 'witryna', do=(0, CY, zt), zj=True, tafle=True); S.plat([z_wys(b, 7.4), z_wys(b, zt)], 'okladzina', od=(0, CY, zt), zj=True); S.plat([z_wys(b, zt), z_wys(b, zt + 2.5)], 'okno', od=(0, CY, zt), zj=True, tafle=True)
    a2, b2 = odsun(P, RZ * GL - .6), odsun(P, RZ * GL + 3.6); S.plat([z_wys(b2, zt + 2.6), z_wys(b2, zt + 3.0), z_wys(a2, zt + 3.25), z_wys(a2, zt + 2.75)], lambda i, j: ('okladzina', 'okladzina', 'mosiadz')[i], od=(0, CY, zt + 2.8), zj=True, gl=False)
    if not lod: S.plat([z_wys(a2, zt + 2.75), z_wys(a, zt + 2.5)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); S.plat([z_wys(b, zt + 2.5), z_wys(b2, zt + 2.6)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False)


def murawa(B, lod):
    P = obr(PROG[0] - .3, PROG[1] - .3, PROG[2], katy_rowne(*PROG[:2], 36 if lod else N, PROG[2])); C.boisko(B.cz(lod, 'im_murawa_0'), *BOISKO, CY, P, lod); C.boisko(B.cz(lod, 'im_murawa_1'), *BOISKO, CY, P, lod, sw='-sw')
    if lod: return
    for nz, w in (('im_bramki_0', ''), ('im_bramki_1', '-sw')):
        S = B.cz(lod, nz); bl, br, tk = ('biel-sw', 'biel-sw', 'turkus-sw') if w else ('okladzina', 'okladzina-3', 'turkus')
        for s in (1, -1): C.bramka(S, s * BOISKO[0] / 2, CY, s, m=bl)
        for x in (-13, 13):                                                     # ławki rezerwowych pod łukami
            y = CY + BOISKO[1] / 2 + 3.4; u = np.linspace(0, PI * .62, 6); pr = np.stack([y + 1.5 - 1.9 * np.sin(u) * 1.0, .16 + 2.3 * (1 - np.cos(u)) / (1 - math.cos(PI * .62))], 1)[::-1]
            S.plat([[(x - 5, a, b) for a, b in pr], [(x + 5, a, b) for a, b in pr]], bl, kier=(0, 1, 1)); S.plat([[(x - 5, a - .1, b - .1) for a, b in pr], [(x + 5, a - .1, b - .1) for a, b in pr]], br, kier=(0, -1, -1)); S.skrzynka(x - 4.7, x + 4.7, y + .2, y + .8, .18, .62, tk)


def maszty(B, lod):
    for sx in (1, -1):
        for sy in (1, -1):
            S = B.cz(lod); a, b = A(sx * 69.5, CY + sy * 50 - (3 if sy > 0 else 0), .1), A(sx * 61.5, CY + sy * 42.5, 41.0); P = krzywa([a, a * .55 + b * .45 + A(sx * 1.9, sy * 1.4, 0), b], 2 if lod else 5); S.rura(P, np.linspace(1.25, .5, len(P)), 'okladzina', 5 if lod else 8)
            kier = jedn(A(sx * 8, CY, .1) - b); u = jedn(np.cross((0, 0, 1), kier)); v = np.cross(kier, u); c = b + (0, 0, .6); e = owal(4.9, 2.5, 10 if lod else 20, 2.8); F = np.array([c + kier * .55 + u * p[0] + v * p[1] for p in e]); Bk = np.array([c - kier * .45 + u * p[0] * .8 + v * p[1] * .74 for p in e])
            S.lico(F, 'rama', kier=tuple(kier)); S.lico(Bk, 'okladzina', kier=tuple(-kier)); S.plat([Bk, F], 'okladzina', od=tuple(c), zj=True); B.punkt('M_lampa_ostrz_%d' % (len([p for p in B.punkty if p['nazwa'].startswith('M_lampa_ostrz')]) + 1), c + v * 2.6 * (1 if v[2] > 0 else -1)) if not lod else None
            if not lod: S.obrotowa(a[0], a[1], [(2.3, Z0, 'okladzina'), (2.0, .55, 'okladzina'), (1.3, .7)], 12)
            siatka = [(x, y) for y in (-1.15, 0, 1.15) for x in ((-2.9, -.97, .97, 2.9) if y else (-3.6, -1.8, 0, 1.8, 3.6))] if not lod else [(0, 0)]
            for nz, mt in (('im_lampy_0', 'okladzina-3'), ('im_lampy_1', 'jupiter')):
                Q = B.cz(lod, nz)
                for x, y in siatka: r = .52 if not lod else 1; o = owal(r, r, 8, 2) if not lod else e * .88; Q.lico([c + kier * .62 + u * (x + p[0]) + v * (y + p[1]) for p in o], mt, kier=tuple(kier))


def ekrany(B, lod):
    """Dwa ekrany pod krawędzią otworu, nad końcami boiska."""
    S = B.cz(lod); y = np.linspace(-11, 11, 3 if lod else 7)
    for s in (1, -1):
        x = s * (OTWOR[0] * (1 - np.abs(y / OTWOR[1]) ** OTWOR[2]) ** (1 / OTWOR[2]) + .3); P = np.stack([x, y + CY], 1); C.ekran_luk(S, P, 12.9, 18.6, (-s, 0, 0), 'ekran-boisko', not lod)


def wejscie(B, lod):
    """Hol od ulicy: wygięta szyba, biały dach ze złotą krawędzią, na nim ekran; za szybą bilety, schody i lampy."""
    S = B.cz(lod); nx = 7 if lod else 13; x = np.linspace(-19, 19, nx); luk = lambda y0, w: np.stack([x, y0 - w * np.cos(x / 19 * PI / 2) ** .8], 1); F, D1 = luk(-50.4, 4.6), luk(-51.2, 6.4); tyl = np.stack([x, np.full(nx, -44.6)], 1); zd = 7.4
    drz = lambda j: abs(x[j] + x[j + 1]) < 8 if not lod else abs(x[j] + x[j + 1]) < 1
    S.plat([z_wys(F, .35), z_wys(F, 3.6)], lambda i, j: 'drzwi' if drz(j) else 'szyba', kier=(0, -1, 0), tafle=True); S.plat([z_wys(F, 3.6), z_wys(F, zd - .5)], 'szyba', kier=(0, -1, 0), tafle=True)
    S.plat([z_wys(D1, zd - .5), z_wys(D1, zd + .1), z_wys(D1, zd + .5)], lambda i, j: 'okladzina' if i == 0 else 'mosiadz', kier=(0, -1, 0), gl=False); S.plat([z_wys(D1, zd + .5), z_wys(tyl, zd + .5)], 'dach', kier=(0, 0, 1), gl=False); S.plat([z_wys(D1, zd - .5), z_wys(F, zd - .5)], 'linia-ciepla', kier=(0, 0, -1), gl=False)
    for s in (0, -1): S.lico([(*F[s], Z0), (*tyl[s], Z0), (*tyl[s], zd + .5), (*F[s], zd + .5)], 'okladzina', kier=(-1 if s == 0 else 1, 0, 0))
    # stopnie i wnętrze
    for k in range(1 if lod else 3): q = luk(-50.4 - 2.2 + .7 * k, 5.2 - .2 * k); z = Z0 + .12 * (k + 1); S.plat([z_wys(q, z - .12), z_wys(q, z)], 'okladzina-2', kier=(0, -1, 0), gl=False); S.plat([z_wys(q, z), z_wys(luk(-50.4 - 2.2 + .7 * (k + 1), 5.2 - .2 * (k + 1)) if k < 2 and not lod else F, z)], 'okladzina-2', kier=(0, 0, 1), gl=False)
    S.plat([z_wys(F, .36), z_wys(tyl, .36)], 'nawierzchnia', kier=(0, 0, 1), gl=False); S.lico([(-19, -44.7, .36), (19, -44.7, .36), (19, -44.7, zd), (-19, -44.7, zd)], 'okladzina', kier=(0, -1, 0)); S.plat([z_wys(F + (0, .1), zd - .52), z_wys(tyl, zd - .52)], 'okladzina-2', kier=(0, 0, -1), gl=False)
    if not lod:
        for y in (-52.4, -49.8, -47.2):
            for a, b in ((-15, -6), (-4.5, 4.5), (6, 15)):
                if y < -52 and abs(a + b) > 5: continue
                S.lico([(a, y - .22, zd - .6), (b, y - .22, zd - .6), (b, y + .22, zd - .6), (a, y + .22, zd - .6)], 'lampa', kier=(0, 0, -1))
        for s in (1, -1):
            S.bryla(owal(2.6, .9, 14, 2.6, s * 10.5, -49.6), .36, 1.45, 'okladzina', gora='drewno', gl=True); n = 9
            for k in range(n): S.skrzynka(*sorted((s * 4.6, s * 1.6)), -46.7 + .22 * k * 0 - .28 * (n - 1 - k), -44.7, .36 + .33 * k, .36 + .33 * (k + 1), 'okladzina-2', bez='N')
        for a in (-13.5, 0, 13.5): S.lico([(a - 2.6, -44.78, .4), (a + 2.6, -44.78, .4), (a + 2.6, -44.78, 3.2), (a - 2.6, -44.78, 3.2)], 'drzwi', kier=(0, -1, 0), uv=True)
    E = luk(-49.6, 4.2)[1:-1]; C.ekran_luk(S, E, zd + 1.3, zd + 6.5, (0, -1, 0), 'ekran-front', not lod)
    if not lod:
        for j in range(0, len(E), 2): S.belka((*(E[j] + (0, .5)), zd + .4), (*(E[j] + (0, .5)), zd + 1.2), .3, .3, 'rama')
        B.punkt('M_wejscie', (0, -57.5, Z0), (0, -1, 0))


def otoczenie(B, lod):
    """Plac od ulicy: kasy, pylony, maszty flagowe, dwa wjazdy z bramami, lampy, miejsca na drzewa."""
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=18.0, pod=lambda x, y: abs(x / 66) ** 2.6 + abs((y - CY) / 47.5) ** 2.6 < 1); wjazdy = (-55.0, 55.0)
    for q in (1.6, 4.2):                                                        # złote łuki posadzki równoległe do stadionu
        t = np.linspace(PI * 1.19, PI * 1.40, 4 if lod else 9)
        for s in (1, -1): P = na_owalu(OKAP[0] + q, OKAP[1] + q, t, OKAP[2]) + (0, CY); P = P * (s, 1); P = P[(P[:, 1] > -64.2) & (np.abs(P[:, 0]) > 21)]; S.listwa(z_wys(P if s > 0 else P[::-1], Z0), .22, .025, 'mosiadz', konce=False) if len(P) > 1 else None
    for k, x in enumerate(wjazdy):                                              # droga techniczna: ciemna nawierzchnia, brama w pierścieniu
        S.grupa(); yb = CY - OKAP[1] * (1 - abs(x / OKAP[0]) ** OKAP[2]) ** (1 / OKAP[2]) + 5.5; S.lico([(x - 4, -64.85, Z0 + .015), (x + 4, -64.85, Z0 + .015), (x + 4, yb, Z0 + .015), (x - 4, yb, Z0 + .015)], 'rama', kier=(0, 0, 1))
        S.skrzynka(x - 4.4, x + 4.4, yb - 2.5, yb + 5, Z0, 5.6, 'okladzina', gora='dach', bez='N'); S.lico([(x - 3.2, yb - 2.56, Z0), (x + 3.2, yb - 2.56, Z0), (x + 3.2, yb - 2.56, 4.6), (x - 3.2, yb - 2.56, 4.6)], 'metal', kier=(0, -1, 0)); S.lico([(x - 3.2, yb - 5.2, Z0 + .03), (x + 3.2, yb - 5.2, Z0 + .03), (x + 3.2, yb - 2.7, Z0 + .03), (x - 3.2, yb - 2.7, Z0 + .03)], 'pasy', kier=(0, 0, 1), uv=True)
        if not lod:
            S.skrzynka(x - 3.6, x + 3.6, yb - 2.8, yb - 2.5, 4.6, 4.95, 'mosiadz', bez='N'); S.lico([(x - 1.6, yb - 2.62, 5.05), (x + 1.6, yb - 2.62, 5.05), (x + 1.6, yb - 2.62, 5.3), (x - 1.6, yb - 2.62, 5.3)], 'lampa', kier=(0, -1, 0)); B.punkt('M_wjazd_%d' % (k + 1), (x, yb - 4, Z0), (0, -1, 0), szerokosc=6.4, wysokosc=4.5)
            for sx in (-1, 1): S.listwa(np.array([(x + sx * 4.15, -64.6, Z0), (x + sx * 4.15, yb - 2.6, Z0)]), .18, .03, 'obrys', konce=False)
    for s in (1, -1):                                                           # kasy biletowe
        x, y = s * 35.0, -58.6; P = owal(4.6, 2.1, 12 if lod else 22, 2.8, x, y); S.plat([z_wys(P, Z0), z_wys(P, .95)], 'okladzina', od=(x, y, 1), zj=True); W = odsun(P, -.12); S.plat([z_wys(W, .95), z_wys(W, 2.5)], lambda i, j: 'witryna' if not lod and W[j][1] < y else 'okno', od=(x, y, 1), zj=True, tafle=True); Dk = odsun(P, .9); S.plat([z_wys(W, 2.5), z_wys(Dk, 2.65), z_wys(Dk, 2.95), z_wys(odsun(P, .2), 3.15)], lambda i, j: ('linia-ciepla', 'okladzina', 'okladzina')[i], od=(x, y, 2.4), zj=True, gl=False); S.lico(z_wys(odsun(P, .2), 3.15), 'okladzina', kier=(0, 0, 1))
    for x in (-27, -23.5, 23.5, 27): C.totem(B, S, x, -61.6, 8.5, 0, lod)
    lam = [(-44, -60.5, 90), (44, -60.5, 90), (-14, -61.8, 90), (14, -61.8, 90), (-66, -61.5, 90), (66, -61.5, 90), (-74.5, -24, 0), (74.5, -24, 180), (-74.8, 34, -20), (74.8, 34, 200), (-52, 61.8, -90), (0, 62.6, -90), (52, 61.8, -90)]
    for x, y, k in lam: C.lampa(B, S, x, y, lod, 5.6, k, 1.5, 7.0 if abs(x) < 70 and y < 0 else 0)
    if not lod:
        for s in (1, -1):                                                       # chorągwie: barwy kolonii, bez napisów
            for k, mt in enumerate(('turkus', 'mosiadz', 'turkus')):
                x = s * (43.8 + 1.0 + 3.0 * k) + (0 if s > 0 else 0); x = s * (17.2 + 0) if False else x; y = -63.2; S.rura([(x, y, Z0), (x, y, 9.4)], .08, 'rama', 5); [S.lico([(x + .1, y, 3.6), (x + 1.25, y, 3.6), (x + 1.25, y, 9.1), (x + .1, y, 9.1)], mt, kier=(0, q, 0)) for q in (1, -1)]
        for i, (x, y) in enumerate(((-72, -57), (-64, -52.5), (72, -57), (64, -52.5), (-74, 56), (-66.5, 60), (74, 56), (66.5, 60), (-41, -62), (41, -62), (-29.5, -54.6), (29.5, -54.6))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zawodnicy(B, lod):
    """Mecz: dwie jedenastki i sędzia; stoją w ustawieniu, krążą wokół swoich miejsc."""
    if lod: return
    S = B.cz(0, 'im_zawodnicy'); u = [(-46, 0), (-34, -20), (-36, -7), (-36, 7), (-34, 20), (-20, -14), (-22, 2), (-19, 16), (-6, -21), (-4, 3), (-7, 22)]; g = np.random.default_rng(4)
    for i, (x, y) in enumerate(u):
        for s, mt in ((1, 'turkus-sw'), (-1, 'koral-sw')): dx, dy = g.uniform(-3, 3, 2); C.czlowiek(S, s * x + dx + (6 if i > 4 else 0), CY + s * y * .96 + dy, .24, mt if i else 'mosiadz-sw', 1.85, g.uniform(0, 360))
    C.czlowiek(S, 3.5, CY - 6, .24, 'czern-sw', nogi='czern-sw'); S.obrotowa(1.2, CY - 4, [(.02, .24, 'biel-sw'), (.13, .33, 'biel-sw'), (.13, .42, 'biel-sw'), (0, .5)], 6)


def koncert(B, lod):
    """Koncert: okrągła scena na środku z czterema wybiegami, nad nią pierścień ekranów na czterech pylonach, płyta z tłumem."""
    S = B.cz(lod, 'im_scena'); c = (0, CY); P = obr(PROG[0] - .3, PROG[1] - .3, PROG[2], katy_rowne(*PROG[:2], 36 if lod else N, PROG[2])); n = 16 if lod else 32
    # płyta: tłum stoi dookoła sceny (rola trybuny na płasko: UV w miejscach i rzędach)
    S.grupa(); S.lico(z_wys(P, .2), 'czern', kier=(0, 0, 1)); r1 = 13.5
    a = np.linspace(0, 2 * PI, (24 if lod else 48) + 1); I = np.stack([r1 * np.cos(a), r1 * np.sin(a) + CY], 1); O = na_owalu(53.5, 36, a, 3.4) + (0, CY); zt = .2 + C.GLOWA_PLYTY; Uf = lambda Q: np.stack([(Q[:, 0] + 100) / .55, (Q[:, 1] + 100) / .62], 1); m = [I, I + (O - I) * .5, O]
    S.plat([z_wys(Q, zt) for Q in m], 'tlum-plyty', kier=(0, 0, 1), uv=np.stack([Uf(Q) for Q in m])); S.plat([z_wys(O, .2), z_wys(O, zt)], 'czern', od=(0, CY, 1)); S.plat([z_wys(I, .2), z_wys(I, zt)], 'czern', do=(0, CY, 1)); 
    # scena i wybiegi
    zs = 1.9; kr = lambda r, k=n: owal(r, r, k, 2, 0, CY); S.plat([z_wys(kr(9.4), .2), z_wys(kr(9.4), zs - .25), z_wys(kr(9.4), zs)], lambda i, j: ('czern', 'neon-magenta')[i], od=(0, CY, 1), zj=True, gl=False, uv='pas'); S.lico(z_wys(kr(9.4), zs), 'deski-sceny', kier=(0, 0, 1)); S.plat([z_wys(kr(6.0), zs + .03), z_wys(kr(6.35), zs + .03)], 'neon-cyjan', kier=(0, 0, 1), zj=True, uv='pas')
    for k in range(4):
        with S.wstaw((0, CY, 0), 45 + 90 * k):
            S.skrzynka(9.0, 24, -1.7, 1.7, .2, zs + .5, 'czern', gora='deski-sceny', bez='W'); S.bryla(owal(3.6, 3.6, 10 if lod else 18, 2, 26.5, 0), .2, zs + .52, 'czern', gora='deski-sceny'); [S.lico([(9.2, y, zs + .55), (23.6, y, zs + .55), (23.6, y + .22, zs + .55), (9.2, y + .22, zs + .55)], 'neon-magenta', kier=(0, 0, 1), uv=True) for y in (-1.6, 1.38)]; S.plat([z_wys(owal(3.0, 3.0, 10 if lod else 18, 2, 26.5, 0), zs + .56), z_wys(owal(3.3, 3.3, 10 if lod else 18, 2, 26.5, 0), zs + .56)], 'neon-cyjan', kier=(0, 0, 1), zj=True, uv='pas')
        with S.wstaw((0, CY, 0), 90 * k):                                       # pylon z głośnikami
            S.rura(krzywa([(11.6, 0, .2), (12.6, 0, 8), (9.6, 0, 17.6)], 2 if lod else 5), (.42 if lod else np.linspace(.5, .32, 11)), 'rama', 4 if lod else 6)
            if not lod: [S.obrotowa(12.2, y, [(.5, 5 + 1.15 * q, 'czern'), (.62, 5.1 + 1.15 * q, 'czern'), (.62, 6.0 + 1.15 * q, 'czern'), (.5, 6.1 + 1.15 * q)], 6) for y in (-1.5, 1.5) for q in range(4)]
    # pierścień: ekran na zewnątrz i od środka, świetlne krawędzie
    q = zam(kr(9.0, 24 if lod else 48)); d = np.linspace(0, 1, len(q)); U = np.stack([np.stack([d, 0 * d], 1), np.stack([d, 0 * d + 1], 1)]); S.plat([z_wys(q, 11.6), z_wys(q, 16.6)], 'ekran-scena', od=(0, CY, 14), uv=U); qi = zam(kr(8.4, 24 if lod else 48)); S.plat([z_wys(qi, 11.6), z_wys(qi, 16.6)], 'rama', do=(0, CY, 14), gl=False)
    for za, zb, mt in ((16.6, 17.1, 'neon-cyjan'), (11.1, 11.6, 'neon-magenta')): q2 = kr(9.15, 24 if lod else 48); q3 = kr(8.25, 24 if lod else 48); S.plat([z_wys(q2, za), z_wys(q2, zb)], mt, od=(0, CY, 14), zj=True, uv='pas'); S.plat([z_wys(q2, zb), z_wys(q3, zb)], 'rama', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(q2, za), z_wys(q3, za)], 'rama', kier=(0, 0, -1), zj=True, gl=False)
    if not lod:                                                                 # zespół
        for x, y, mt in ((0, 0, 'biel-sw'), (-3.4, 1.6, 'mosiadz-sw'), (3.2, 1.9, 'turkus-sw'), (.4, -3.6, 'koral-sw'), (-2.2, -2.4, 'biel-sw')): C.czlowiek(S, x, CY + y, zs, mt, 1.9, nogi='czern-sw')
        S.obrotowa(.2, CY + 3.6, [(1.5, zs, 'mosiadz-sw'), (1.5, zs + .9, 'mosiadz-sw'), (0, zs + 1.0)], 10)


def zbuduj():
    B = C.Budowla('21', 'stadion-maly', 'Stadion miejski', (156, 130), 46.0, (30000, 5200))
    B.impreza('im_listwa_0', 'pusty', 'Zgaszona listwa otworu.'); B.impreza('im_listwa_1', ('mecz', 'gala', 'tor', 'festyn'), 'Listwa otworu świeci na boisko.'); B.impreza('im_lampy_0', ('pusty', 'koncert'), 'Zgaszone lampy masztów.'); B.impreza('im_lampy_1', ('mecz', 'gala', 'tor', 'festyn'), 'Zapalone lampy masztów.'); B.impreza('im_murawa_0', ('pusty',), 'Murawa bez świateł.'); B.impreza('im_murawa_1', ('mecz', 'gala', 'tor', 'festyn'), 'Murawa w świetle masztów.'); B.impreza('im_bramki_0', 'pusty', 'Bramki i ławki.'); B.impreza('im_bramki_1', 'mecz', 'Bramki i ławki w świetle masztów.')
    B.impreza('im_zawodnicy', 'mecz', 'Zawodnicy.'); B.impreza('im_scena', 'koncert', 'Scena, wybiegi, pierścień ekranów i tłum na płycie.')
    for lod in (0, 1): otoczenie(B, lod); elewacja(B, lod); misa(B, lod); murawa(B, lod); dach(B, lod); luski(B, lod); maszty(B, lod); ekrany(B, lod); wejscie(B, lod); zawodnicy(B, lod); koncert(B, lod)
    B.dodatki['dach'] = {'otwarty': 0, 'zamkniety': 1, 'wydarzenia': {'pusty': 1}}; B.dodatki['miejsca'] = dict(trybuny=int(MIEJSC), boisko=list(BOISKO)); return B
