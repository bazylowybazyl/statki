# -*- coding: utf-8 -*-
"""HOTEL „GROT I FOK” (luksusowy): dwa żagle na wspólnym maszcie stoją na pokładzie jachtu, który płynie po basenie. Co piąte piętro żagla
to ogród, nad fokiem wisi na maszcie „bocianie gniazdo”, czyli lądowisko latających aut. Pomysł z Palma Nova, skala zwykłego miasta.
Podgląd i eksport: `buduj.py hotel-luksusowy`.
"""
import math
import numpy as np
import czesci as C
from czesci import Z0
from hotel_miejski import donica_na
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr

DZ = (104.0, 104.0); H = 168.0                        # działka, wysokość masztu
CY = 13.5; XS, DL, WB = -43.0, 90.0, 25.5             # kadłub: oś (y), rufa (x), długość, połowa szerokości
ZD = 11.4                                             # pokład
HP = 3.9                                              # piętro żagla
PX = (0.0, -37.4)                                     # środek podjazdu


def gladko(v, X, Y):
    """Krzywa bez załamań i bez przestrzelenia przez punkty (X, Y): sześcienna Hermite'a z nachyleniami Fritscha–Carlsona."""
    X, Y = np.asarray(X, float), np.asarray(Y, float); h = np.diff(X); d = np.diff(Y) / h; m = np.concatenate([d[:1], np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(np.abs(d[:-1] + d[1:]) < 1e-9, 1, d[:-1] + d[1:]), 0), d[-1:]])
    v = np.clip(v, X[0], X[-1]); i = np.clip(np.searchsorted(X, v) - 1, 0, len(h) - 1); t = (v - X[i]) / h[i]
    return (2 * t ** 3 - 3 * t * t + 1) * Y[i] + (t ** 3 - 2 * t * t + t) * h[i] * m[i] + (3 * t * t - 2 * t ** 3) * Y[i + 1] + (t ** 3 - t * t) * h[i] * m[i + 1]


def maszt(z):
    """Oś masztu na wysokości z: lekko odchylony do tyłu i w lewo."""
    t = z / H; return 9.0 - 25.0 * t ** 1.7, CY + 2.5 - 9.0 * t ** 1.5


# ------------------------------------------------------------------------------------------------ żagle

def zagiel(B, lod, k, z0, z1, szer, os_, wyb, sk):
    """k = −1 grot (na lewo od masztu), +1 fok. Od ulicy piętra tarasów, od tyłu białe płótno z listwami i oknami."""
    S = B.cz(lod); m = 5 if lod else 13; u = np.linspace(0, 1, m); V = lambda z: (z - z0) / (z1 - z0); W = lambda z: float(gladko(V(z), *szer))

    def lico(z, d=0.0, dz=0.0):
        mx, my = os_(z); w = W(z); x = mx + k * (2.2 + w * u); y = my - wyb * max(1 - V(z), 0) ** .5 * min(1, w / 22) * np.sin(PI * u ** .85) + sk * u; return np.stack([x, y - d, np.full(m, z + dz)], 1)
    grub = lambda z: 1.6 + (5.0 - 3.4 * V(z)) * np.sin(PI * u) ** .6 * min(1, W(z) / 14); tyl = lambda z, d=0.0: lico(z) + np.stack([0 * u, grub(z) + d, 0 * u], 1); ile = 0
    while z0 + (ile + 1) * HP < z1 and W(z0 + (ile + 1) * HP) > 7.0: ile += 1
    glab = lambda i: (.85 + (2.0 if i % 5 == 4 else .55) * np.sin(PI * u) ** .7)
    for i in range(ile):
        z = z0 + i * HP; ogr = i % 5 == 4; d, d2 = glab(i), glab(i + 1); a, b = lico(z, d, -.22), lico(z, d, .95)
        if i < ile - 1:                                                         # żagiel zwęża się ku górze: daszek nad końcem piętra, którego nie przykrywa następne
            for j in (0, -1): S.lico([lico(z, d2, HP - .21)[j], lico(z, -.25, HP - .21)[j], lico(z + HP, -.25, -.21)[j], lico(z + HP, d2, -.21)[j]], 'okladzina', kier=(0, 0, 1))
        if lod: S.plat([a, b], 'okladzina', kier=(0, -1, 0)); S.plat([b, lico(z, 0, .95)], 'lisc-2' if ogr else 'okladzina', kier=(0, 0, 1), gl=False); S.plat([lico(z, 0, .95), lico(z, 0, HP - .3)], 'okno-pokoj', kier=(0, -1, 0), tafle=True); S.plat([lico(z, 0, HP - .3), lico(z + HP, d2, -.22) if i < ile - 1 else lico(z, .5, HP - .22)], 'okladzina-2', kier=(0, 0, -1), gl=False); continue
        f, g = lico(z, 0, .05), lico(z, 0, HP - .36); S.plat([a, b], 'okladzina', kier=(0, -1, 0)); S.plat([b, lico(z, d - .24, .95)], 'mosiadz' if ogr else 'okladzina', kier=(0, 0, 1), gl=False); S.plat([lico(z, d - .24, .95), lico(z, d - .24, .05)], 'okladzina-2', kier=(0, 1, 0)); S.plat([lico(z, d - .24, .05), f], 'drewno', kier=(0, 0, 1), gl=False)
        S.plat([f, g], 'szklo-hali' if ogr else 'okno-pokoj', kier=(0, -1, 0), tafle=True); S.plat([g, lico(z + HP, d2, -.22) if i < ile - 1 else lico(z, .5, HP - .22)], 'okladzina-2', kier=(0, 0, -1), gl=False)
        if ogr:                                                                 # wiszący ogród: grządka z krzewami za balustradą
            q = lambda e, dz: lico(z, d - e, dz); S.plat([q(.30, .95), q(.34, 1.12), q(.98, 1.12), q(1.0, .05)], 'lisc-2', kier=(0, 0, 1)); g = q(.62, 1.0); dl_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g[:, :2], axis=0), axis=1))]; los_ = np.random.default_rng(31 * i + k + 7)
            for t in np.arange(.8, dl_[-1] - .5, 2.1): C.BIEZACA[0].zielen[0].krzew(float(np.interp(t, dl_, g[:, 0])), float(np.interp(t, dl_, g[:, 1])), z + 1.0, 'niski', float(los_.uniform(.95, 1.32)), float(los_.uniform(0, 6.28)), .15)
        else:
            for j in range(1, m - 1): p, r = f[j], lico(z, d - .3, .05)[j]; [S.lico([p + A(e, 0, 0), r + A(e, 0, 0), r + A(e, 0, 1.7), p + A(e, 0, HP - .41)], 'okladzina', kier=(e, 0, 0)) for e in (-.07, .07)]
        for j, e in ((0, -k), (-1, k)): S.lico([a[j], b[j], lico(z, 0, .95)[j], lico(z, 0, -.22)[j]], 'okladzina', kier=(e, 0, 0))
    zt = z0 + ile * HP; top = np.linspace(zt - .3, z1, 3 if lod else 8); S.plat([lico(z, .5 * (1 - (z - zt) / (z1 - zt + .3)) + .02) for z in top], 'okladzina', kier=(0, -1, 0))
    # tył: płótno, na nim pasy okien; co piąte piętro listwa żagla
    zs = np.concatenate([z0 + HP * np.arange(0, ile + 1, 5 if lod else 1), top[1:]]); T = [tyl(z) for z in zs]; okna = (1, 2) if lod else (2, 3, 4, 7, 8, 9); okno = lambda i, j: j in okna and zs[i + 1] <= zt + .01 and (lod or i % 5 != 4); S.plat(T, lambda i, j: None if okno(i, j) else 'okladzina', kier=(0, 1, 0)); S.plat(T, lambda i, j: 'okno-pokoj' if okno(i, j) else None, kier=(0, 1, 0), tafle=True)
    if not lod:
        for i in range(4, ile, 5): z = z0 + i * HP; S.plat([tyl(z + .5), tyl(z + .7, .55), tyl(z + 2.9, .55), tyl(z + 3.1)], 'okladzina', kier=(0, 1, 0)); S.plat([tyl(z + 1.72, .57), tyl(z + 1.88, .57)], 'mosiadz', kier=(0, 1, 0), gl=False)
    # brzegi gładkie; na zewnętrznym rurka światła, która nocą rysuje kształt żagla
    zk = zs if not lod else np.linspace(z0, z1, 9); L = [lico(z, .35) for z in zk]; T = [tyl(z) for z in zk]
    for j, e in ((0, -k), (-1, k)):
        F, R = np.array([q[j] for q in L]), np.array([q[j] for q in T]); K = [F, F + (R - F) * .42, F + (R - F) * .58, R]; S.plat(K, 'okladzina', kier=(e, 0, 0))
    S.rura([lico(z, .98 if z < zt else .55 * (1 - (z - zt) / (z1 - zt + .3)) + .14)[-1] + A(k * .12, 0, 0) for z in zk], .17, 'linia-ciepla', 3 if lod else 4)
    S.lico(np.vstack([lico(z0), T[0][::-1]]), 'okladzina-2', kier=(0, 0, -1))


# ------------------------------------------------------------------------------------------------ kadłub

def poklad(n):
    """Obrys pokładu od rufy (przeciwnie do zegara, dziób w prawo), punkty co równą drogę; drugi wynik to położenie wzdłuż kadłuba 0–1."""
    s = (1 - np.cos(np.linspace(0, PI, 600))) / 2; r = (1 - (1 - np.minimum(s / .30, 1)) ** 2.7) ** (1 / 2.7); q = np.maximum(s - .40, 0) / .60; w = WB * r * np.maximum(1 - q ** 2.3, 0) ** .72; x = XS + DL * s
    P = np.concatenate([np.stack([x, CY - w], 1), np.stack([x, CY + w], 1)[::-1][1:-1]]); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))]); Q = np.vstack([P, P[:1]]); t = np.arange(n) / n * d[-1]; O = np.stack([np.interp(t, d, Q[:, 0]), np.interp(t, d, Q[:, 1])], 1); return O, (O[:, 0] - XS) / DL


def kadlub(B, lod):
    S = B.cz(lod); n = 30 if lod else 84; P, s = poklad(n); sr = (1, CY, 7); wz = 1.0 + 2.4 * np.maximum((s - .45) / .55, 0) ** 2 + .7 * np.maximum((.16 - s) / .16, 0) ** 2; g = lambda d, z: np.concatenate([odsun(P, d), np.broadcast_to(np.asarray(z, float), n).reshape(-1, 1)], 1); przod = lambda j: P[j][1] < CY - 20 and abs(P[j][0]) < 24 and abs(P[(j + 1) % n][0]) < 24
    if lod:
        S.plat([g(-3.0, Z0), g(-3.0, 4.6)], 'okno', od=sr, zj=True, tafle=True); S.plat([g(-3.0, 4.6), g(-.8, 4.9), g(.1, 6.5), g(1.0, 9.2), g(1.5, ZD + wz)], lambda i, j: 'okladzina-2' if i == 0 else 'okno' if i == 2 and .10 < s[j] < .84 else 'okladzina', od=sr, zj=True, gl=False); S.lico(g(1.4, ZD + .3 * wz), 'drewno', kier=(0, 0, 1)); return P, s
    S.plat([g(-3.0, Z0), g(-3.0, 4.6)], lambda i, j: 'szyba' if przod(j) else 'okno', od=sr, zj=True, tafle=True); S.plat([g(-3.0, 4.6), g(-1.0, 4.75)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False)
    ok = lambda i, j: .07 < s[j] < .86 and .07 < s[(j + 1) % n] < .86; S.plat([g(-1.0, 4.75), g(-.75, 4.93)], 'obrys', od=sr, zj=True); S.plat([g(-.75, 4.93), g(-.35, 5.7), g(.12, 6.6)], 'okladzina', od=sr, zj=True); S.plat([g(-.33, 5.62), g(-.24, 5.80)], 'mosiadz', od=sr, zj=True, gl=False)
    S.plat([g(.12, 6.6), g(1.02, 9.2)], lambda i, j: 'okno' if ok(i, j) else 'okladzina', od=sr, zj=True); S.plat([g(1.02, 9.2), g(1.35, ZD - .1), g(1.5, ZD + wz)], 'okladzina', od=sr, zj=True); S.plat([g(1.5, ZD + wz), g(1.14, ZD + wz)], 'mosiadz', kier=(0, 0, 1), zj=True, gl=False); S.plat([g(1.14, ZD + wz), g(1.14, ZD)], 'okladzina-2', do=(1, CY, 30), zj=True); S.lico(g(1.14, ZD), 'drewno', kier=(0, 0, 1))
    hol(B, S); return P, s


def hol(B, S):
    """Wnętrze za szybą frontu: posadzka, ściana, światła, recepcja, sofy, żyrandol."""
    y0, y1, x0, x1 = CY - WB + 3.3, CY - WB + 9.5, -22.0, 22.0; S.lico([(x0, y0, .2), (x1, y0, .2), (x1, y1, .2), (x0, y1, .2)], 'drewno-sw', kier=(0, 0, 1)); S.lico([(x0, y1, .2), (x1, y1, .2), (x1, y1, 4.6), (x0, y1, 4.6)], 'wnetrze-cieple-2', kier=(0, -1, 0)); S.lico([(x0, y0, 4.58), (x1, y0, 4.58), (x1, y1, 4.58), (x0, y1, 4.58)], 'okladzina-2', kier=(0, 0, -1))
    for k, x in ((1, x0), (-1, x1)): S.lico([(x, y0, .2), (x, y1, .2), (x, y1, 4.6), (x, y0, 4.6)], 'wnetrze-cieple-2', kier=(k, 0, 0))
    for x in np.linspace(-18.5, 18.5, 8): S.lico([(x - 1.2, y0 + 2.4, 4.54), (x + 1.2, y0 + 2.4, 4.54), (x + 1.2, y0 + 2.8, 4.54), (x - 1.2, y0 + 2.8, 4.54)], 'lampa', kier=(0, 0, -1))
    S.bryla(owal(5.0, .8, 16, 2.6, 0, y1 - 1.6), .2, 1.3, 'mosiadz-sw', gora='biel-sw', gl=True)
    for x, m in ((-17, 'turkus-sw'), (-12.5, 'biel-sw'), (12.5, 'biel-sw'), (17, 'turkus-sw')): S.bryla(zaokr(x - 1.5, x + 1.5, y0 + 1.4, y0 + 2.4, .3, 2), .2, .72, m); S.bryla(zaokr(x - 1.5, x + 1.5, y0 + 2.4, y0 + 2.8, .15, 2), .2, 1.15, m)
    for i in range(18): q = 2.4 * i; r = .3 + .13 * i; S.obrotowa(r * math.cos(q), y0 + 2.8 + .6 * r * math.sin(q), [(0, 2.7 + .05 * i, 'lampa-cicha'), (.11, 2.85 + .05 * i, 'lampa-cicha'), (0, 3.0 + .05 * i)], 4, gl=False)


def basen(B, lod, P, s):
    """Woda dookoła kadłuba, przerwana wejściem od frontu i bramą od tyłu; przy rufie trzy łodzie hotelu."""
    S = B.cz(lod); n = len(P); wej = lambda j: (P[j][1] < CY and abs(P[j][0]) < 17.5) or (P[j][1] > CY and 2 < P[j][0] < 14); m = lambda Q: np.clip(Q, (-50.4, -50.4), (50.4, 50.4)); I, O = m(odsun(P, -3.05)), m(odsun(P, 5.2)); pas = []
    for j in range(n):
        if not wej(j) and wej((j - 1) % n):
            k = [j]
            while not wej((k[-1] + 1) % n): k.append((k[-1] + 1) % n)
            pas.append(k)
    for k in pas:
        S.plat([z_wys(I[k], Z0 + .24), z_wys(O[k], Z0 + .24)], 'woda', kier=(0, 0, 1), gl=False); R = np.vstack([I[k[:1]], O[k], I[k[-1:]]]); S.listwa(z_wys(R, Z0), .6, .42, 'okladzina', konce=True)
    if lod: return
    for j in (2, 6, n - 5):                                                     # łodzie wzdłuż burty
        q = P[j] + (odsun(P, 1)[j] - P[j]) * 3.0; t = P[(j + 1) % n] - P[(j - 1) % n]
        with S.wstaw((*q, Z0 + .24), math.degrees(math.atan2(t[1], t[0]))):
            X = np.array((-3.0, -2.9, 0, 1.8, 3.4)); Y = np.array((0, .95, 1.12, .85, 0)); K = np.concatenate([np.stack([X, -Y], 1), np.stack([X[1:-1], Y[1:-1]], 1)[::-1]]); S.plat([z_wys(K * (.86, .72), 0), z_wys(K, .75)], 'okladzina', od=(0, 0, .3), zj=True); S.lico(z_wys(odsun(K, -.12), .62), 'drewno', kier=(0, 0, 1)); S.bryla(zaokr(-.5, .9, -.55, .55, .25, 2), .62, 1.25, 'szklo', gora='okladzina')


def pokladowe(B, lod):
    """Na pokładzie: długi basen przed grotem, okrągły na dziobie, bar pod fokiem, leżaki, żywopłoty."""
    S = B.cz(lod); z = ZD + .02
    for Q in (owal(15.5, 3.3, 14 if lod else 36, 2.3, -18.0, CY - 17.6), owal(5.4, 4.0, 10 if lod else 24, 2.2, 33.5, CY - 3.0)): S.bryla(Q, z, z + .4, 'okladzina', gora='woda')
    C.barek(S, 20.5, CY - 10.5, z, 4.0, 2.2, lod, 'turkus')
    if lod: return
    for i, (x, y) in enumerate(((-34.5, CY - 13.2), (-29.5, CY - 11.8), (-6.0, CY - 12.0), (-1.0, CY - 11.4), (27.0, CY + 4.5), (31.0, CY + 5.5), (12.0, CY - 18.4), (4.6, CY - 19.6))):
        S.obrotowa(x, y, [(1.7, z + 2.4, ('okladzina', 'turkus', 'mosiadz')[i % 3]), (0, z + 3.0)], 8, gl=False); S.rura([(x, y, z), (x, y, z + 2.9)], .05, 'mosiadz', 4); [S.skrzynka(x + c - .36, x + c + .36, y - 1.6, y + .3, z, z + .4, 'okladzina') for c in (-.9, .9)]
    for q in ((-39.6, -38.4, CY - 9, CY + 8), (-30, -12, CY + 22.0, CY + 23.3), (-4, 12, CY + 22.0, CY + 23.3), (36.4, 40.6, CY + 1.6, CY + 2.8)): donica_na(S, zaokr(*q, .55, 2), z)
    for x, y in ((-36.5, CY + 13.5), (-34.0, CY - 17.5), (20.0, CY + 15.0), (27.0, CY + 11.0), (24.0, CY - 16.6)): C.kula_zieleni(S, x, y, lod, 1.0, 1.2, z=ZD)
    brzeg = poklad(300)[0]
    for x, y, k in ((-37.4, CY - 11.0, 30), (15.4, CY - 17.6, 100), (36.0, CY - 8.0, 140), (-24.0, CY + 19.6, -90), (18.0, CY + 17.4, -90)): C.lampa(B, S, x, y, lod, 3.6, k, .8, min(4.2, float(np.linalg.norm(brzeg - (x, y), axis=1).min()) - .4), z=ZD)


# ------------------------------------------------------------------------------------------------ maszt, daszek, podjazd

def maszt_z_gniazdem(B, lod):
    S = B.cz(lod); n = 9 if lod else 28; z = np.linspace(ZD - 1, H, n); mx, my = maszt(z); r = np.interp(z / H, (0, .5, 1), (2.0, 1.4, .30)); O = np.stack([mx + 1.2, my - 1.2, z], 1); S.rura(O, r, 'okladzina', 5 if lod else 10, (False, True)); S.rura(O + np.stack([0 * z, -r, 0 * z], 1), .18 if not lod else .26, 'linia-ciepla', 3 if lod else 4)
    for f in (.26, .44):                                                        # szklane mosty między żaglami
        zz = H * f; x, y = maszt(zz); xa, xb = x - 3.4, x + 9.4; S.skrzynka(xa, xb, y - 5.2, y + 1.8, zz, zz + .9, 'okladzina', gora='drewno', dol='okladzina-2'); R = np.array([(xa + (xb - xa) * q / 4, y - 4.4) for q in range(5)] + [(xb - (xb - xa) * q / 4, y + 1.2) for q in range(5)]); S.plat([z_wys(R, zz + .9), z_wys(R, zz + 3.6)], 'okno', od=(x + 3, y - 1.6, zz + 2), zj=True, tafle=True); S.skrzynka(xa, xb, y - 5.0, y + 1.6, zz + 3.6, zz + 4.2, 'okladzina', gora='okladzina', dol='okladzina-2')
        if not lod: S.lico([(xa, y - 5.23, zz + .3), (xb, y - 5.23, zz + .3), (xb, y - 5.23, zz + .48), (xa, y - 5.23, zz + .48)], 'obrys', kier=(0, -1, 0))
    zg = 127.5; x, y = maszt(zg); xl, yl = x + 10.6, y - 3.4; C.ladowisko(S, xl, yl, zg, 8.0, lod); S.rura([(x + 1.4, y - 1.0, zg - 9.0), (xl - 2.0, yl + .6, zg - 3.6), (xl, yl, zg - 1.4)], (.9, 1.5, 3.0), 'okladzina', 5 if lod else 10); S.obrotowa(x + 1.2, y - 1.2, [(1.6, zg - 1.2, 'okladzina'), (3.0, zg - .6, 'okladzina'), (3.0, zg + .1, 'okladzina'), (1.4, zg + .1)], 6 if lod else 16)
    if not lod:
        B.punkt('M_ladowisko_1', (xl, yl, zg + .06), szerokosc=16.0, glebokosc=16.0); B.punkt('M_lampa_ostrz_1', (float(O[-1][0]), float(O[-1][1]), H))
        for i in range(12): q = 2 * PI * i / 12; S.obrotowa(xl + 7.6 * math.cos(q), yl + 7.6 * math.sin(q), [(.15, zg, 'lampa-cicha'), (.15, zg + .22, 'lampa-cicha'), (0, zg + .32)], 4)
        for q in (.62, .80, .92): zz = H * q; x, y = maszt(zz); S.obrotowa(x + 1.2, y - 1.2, [(float(np.interp(q, (0, .5, 1), (2.0, 1.4, .30))) + .12, zz, 'mosiadz'), (float(np.interp(q, (0, .5, 1), (2.0, 1.4, .30))) + .12, zz + .5, 'mosiadz')], 10)


def podjazd(B, lod):
    """Daszek jak spinaker: wydęty płat od burty nad jezdnię, zaczepiony na dwóch bomach; pod nim dywan, przed nim fontanna z busolą."""
    S = B.cz(lod); px, py = PX; z = Z0 + .015; n = 22 if lod else 48; O, I = owal(19.5, 11.8, n, 2.2, px, py), owal(12.4, 5.6, n, 2.1, px, py); O[:, 1] = np.maximum(O[:, 1], -50.4); S.plat([z_wys(I, z), z_wys(O, z)], 'rama', kier=(0, 0, 1), zj=True, gl=False)
    for x in (px - 13.6, px + 13.6): S.lico([(x - 2.8, -51.85, z - .001), (x + 2.8, -51.85, z - .001), (x + 2.2, -45.6, z - .001), (x - 2.2, -45.6, z - .001)], 'rama', kier=(0, 0, 1))
    J = odsun(I, -.35); S.plat([z_wys(I, Z0), z_wys(I, Z0 + .5), z_wys(J, Z0 + .5)], 'okladzina', od=(px, py, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .42), 'woda', kier=(0, 0, 1)); y1 = CY - WB - .6; a, b = (4, 7) if lod else (9, 17); v, t = np.linspace(0, 1, a), np.linspace(-1, 1, b)
    def plat_(dz):
        return np.array([[(px + 14.5 * q * (1 - .18 * w), y1 + 1.6 - 15.0 * w + 2.6 * q * q * w, 6.4 + (3.9 * math.sin(PI * (.10 + .74 * w)) - 1.2) * (1 - .62 * q * q) - 1.0 * q * q * w + dz) for q in t] for w in v])
    G, D = plat_(0), plat_(-.32); S.plat(G, 'okladzina', kier=(0, 0, 1)); S.plat(D, 'okladzina-2', kier=(0, 0, -1)); S.plat([D[-1], G[-1]], 'mosiadz', kier=(0, -1, 0)); [S.plat([D[:, j], G[:, j]], 'mosiadz', kier=(e, 0, 0)) for j, e in ((0, -1), (-1, 1))]
    for j, e in ((0, -1), (-1, 1)): q = G[-1, j]; S.rura([(q[0] + e * .5, q[1] - .3, Z0), (q[0] + e * .05, q[1], q[2] + 2.2)], (.34, .12), 'mosiadz', 4 if lod else 8)
    if lod: return
    S.plat([z_wys(odsun(O, -.42), z + .015), z_wys(odsun(O, -.18), z + .015)], 'obrys', kier=(0, 0, 1), zj=True, gl=False); S.plat([D[-2] + (0, 0, -.03), D[-2] + (D[-1] - D[-2]) * .16 + (0, 0, -.03)], 'linia-ciepla', kier=(0, 0, -1), gl=False)
    S.listwa(np.array([(px, y1 + 3.2, Z0), (px, y1 - 9.4, Z0)]), 4.8, .03, 'dywan'); B.punkt('M_wejscie', (px, y1 - 9.4, Z0), (0, -1, 0))
    for e in (-1, 1):
        C.krag_swiatla(S, px + e * 7.4, y1 - 5.6, 4.6, Z0 + .012)
        for q in range(4): S.obrotowa(px + e * 3.0, y1 - 1.4 - 2.4 * q, [(.26, Z0, 'mosiadz'), (.05, Z0 + .10, 'mosiadz'), (.05, Z0 + 1.0, 'mosiadz'), (.11, Z0 + 1.05, 'mosiadz'), (0, Z0 + 1.2)], 6)
    for i in range(10): q = 2 * PI * i / 10; S.obrotowa(px + 8.4 * math.cos(q), py + 3.2 * math.sin(q), [(.12, Z0 + .4, 'lampa-cicha'), (.12, Z0 + .62, 'lampa-cicha'), (0, Z0 + .72)], 4)


def busola(B, lod):
    """Złota sfera z trzech obręczy w fontannie obraca się powoli jak przyrząd żeglarski."""
    S = B.cz(lod); px, py = PX; S.obrotowa(px, py, [(1.5, Z0 + .3, 'okladzina'), (1.1, Z0 + 1.1, 'okladzina'), (.30, Z0 + 1.7, 'okladzina'), (.22, Z0 + 2.4)], 6 if lod else 12); K = B.cz(lod, 'ruch_busola'); c = A(px, py, Z0 + 5.3); m = 10 if lod else 22
    for i, (o, r) in enumerate((((0, 0, 1), 3.0), ((1, .35, .25), 2.75), ((-.4, 1, .45), 2.5))):
        o = jedn(A(*o)); e1 = jedn(np.cross(o, (.3, .2, 1) if abs(o[2]) < .9 else (1, 0, 0))); e2 = np.cross(o, e1); q = np.linspace(0, 2 * PI, m + 1); R = c + r * (np.cos(q)[:, None] * e1 + np.sin(q)[:, None] * e2); K.rura(R, .15, 'mosiadz-sw', 3 if lod else 5)
    if not lod: K.belka(c - (0, 0, 3.0), c + (0, 0, 3.0), .09, .09, 'mosiadz-sw'); K.obrotowa(px, py, [(0, c[2] - .6, 'mosiadz-sw'), (.42, c[2] - .4, 'mosiadz-sw'), (.6, c[2], 'mosiadz-sw'), (.42, c[2] + .4, 'mosiadz-sw'), (0, c[2] + .6)], 8); B.ruch('ruch_busola', 'obrot', tuple(c), (0, 0, 1), 'Złota busola w fontannie obraca się powoli dookoła pionowej osi.', okres=40, cien=False)


def otoczenie(B, lod):
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=13.0, oczko=13.0, pod=lambda x, y: abs((x - 0) / 38) ** 3 + abs((y - CY) / 22) ** 3 < 1)
    for q in ((-50.4, -48.8, -47.0, -20.0), (48.8, 50.4, -47.0, -16.0), (24.0, 44.0, -50.2, -48.8), (-44.0, -26.0, -50.2, -48.8), (-20.0, -4.0, 48.4, 50.0)): C.donica(S, zaokr(*q, .6, 1 if lod else 2), lod)
    for x, y in ((-26.5, -40.0), (-23.6, -26.0), (23.6, -26.0), (26.5, -40.0), (-36.0, -29.0), (36.0, -22.5), (-44.0, -37.0)): C.kula_zieleni(S, x, y, lod, 1.1, 1.3)
    S.lico([(30.0, -45.0, Z0 + .015), (46.0, -45.0, Z0 + .015), (46.0, -27.0, Z0 + .015), (30.0, -27.0, Z0 + .015)], 'rama', kier=(0, 0, 1))
    if lod: return
    for k in range(7): y = -44.6 + 2.9 * k; S.lico([(38.4, y - .06, Z0 + .027), (45.6, y - .06, Z0 + .027), (45.6, y + .06, Z0 + .027), (38.4, y + .06, Z0 + .027)], 'okladzina', kier=(0, 0, 1))
    for k in range(6): y = -43.15 + 2.9 * k; S.skrzynka(45.4, 45.8, y - .2, y + .2, Z0, 1.5, 'okladzina'); S.lico([(45.38, y - .13, 1.05), (45.38, y + .13, 1.05), (45.38, y + .13, 1.35), (45.38, y - .13, 1.35)], 'linia-turkus', kier=(-1, 0, 0))
    B.punkt('M_wjazd_1', (8.0, CY + WB + 4.0, Z0), (0, 1, 0), szerokosc=5.4, wysokosc=4.2)
    for x, y, k in ((-49.6, -49.0, 45), (-49.6, -14.0, 0), (49.4, -49.0, 135), (28.0, -31.0, 150), (-28.0, -31.0, 30), (49.4, 30.0, 180), (20.0, 49.6, -90), (-40.0, 49.6, -70)): C.lampa(B, S, x, y, lod, 6.0, k, 1.4, 7.0)
    for x in (-22.6, 22.6): C.totem(B, S, x, -49.6, 9.0, 0, lod, 'obrys')
    for i, (x, y) in enumerate(((-38, -42), (-46, -26), (46, -20), (-44, 46), (38, 46), (20, -46), (-20, -46))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('28', 'hotel-luksusowy', 'Hotel „Grot i Fok”', DZ, 180.0, (34000, 5200))
    for lod in (0, 1):
        otoczenie(B, lod); P, s = kadlub(B, lod); basen(B, lod, P, s); pokladowe(B, lod); podjazd(B, lod); busola(B, lod)
        zagiel(B, lod, -1, ZD + .4, H * .965, ((0, .07, .22, .5, .8, 1), (35.5, 40, 38, 27.5, 13, 1.6)), maszt, 12.0, 3.0)
        zagiel(B, lod, 1, ZD + 5.6, H * .70, ((0, .10, .26, .46, .74, 1), (12, 21, 26, 23.5, 13.5, 1.5)), lambda z: (maszt(z)[0] + 3.0 + 2.6 * (1 - z / (H * .7)), maszt(z)[1]), 8.5, 4.5); maszt_z_gniazdem(B, lod)
        S = B.cz(lod); x0 = maszt(ZD + 6)[0] + 7.5                              # fok wisi nad pokładem na szybie windy i dwóch zastrzałach
        Q = owal(2.4, 1.6, 6 if lod else 14, 2.2, x0 + 2.0, CY + 1.4); S.plat([z_wys(Q, ZD), z_wys(Q, ZD + 5.8)], 'okno' if not lod else 'okladzina', od=(*Q.mean(0), ZD + 3), zj=True, tafle=True); [S.rura([(x0 + 3.4 + e * 2.6, CY - .4 + abs(e) * .4, ZD), (x0 + 3.0 + e * 4.0, CY - 2.0, ZD + 5.8)], (.34, .5), 'okladzina', 4 if lod else 8) for e in (-1.0, 1.0)]
    B.dodatki['pokoje'] = 350; return B
