# -*- coding: utf-8 -*-
"""IMPREZY na płycie stadionu: mecz, koncert ze sceną na końcu boiska i gala. Każda jest częścią `im_*` widoczną tylko w swoim wydarzeniu
(maski: `Budowla.impreza`). Obrys płyty P — punkty przeciwnie do zegara, środek w (0, cy).
"""
import math
import numpy as np
import czesci as C
from siatka import A, PI, krzywa, odsun, owal, z_wys, zaokr

ZP = .2                                               # wierzch płyty


def druzyny(B, cy, dl, sz, nazwa='im_zawodnicy', ziarno=4):
    """Dwie jedenastki, sędziowie i piłka."""
    S = B.cz(0, nazwa); kx, ky = dl / 96, sz / 62; g = np.random.default_rng(ziarno)
    u = [(-46, 0), (-34, -20), (-36, -7), (-36, 7), (-34, 20), (-20, -14), (-22, 2), (-19, 16), (-6, -21), (-4, 3), (-7, 22)]
    for i, (x, y) in enumerate(u):
        for s, mt in ((1, 'turkus-sw'), (-1, 'koral-sw')): dx, dy = g.uniform(-3, 3, 2); C.czlowiek(S, (s * x + dx + (6 if i > 4 else 0)) * kx, cy + (s * y * .96 + dy) * ky, .24, mt if i else 'mosiadz-sw', 1.85, g.uniform(0, 360))
    for x, y in ((3.5, -6), (18, sz / 2 + .8), (-20, -sz / 2 - .8)): C.czlowiek(S, x, cy + y, .24, 'czern-sw', nogi='czern-sw')
    S.obrotowa(1.2, cy - 4, [(.02, .24, 'biel-sw'), (.13, .33, 'biel-sw'), (.13, .42, 'biel-sw'), (0, .5)], 6)


def murawa(B, lod, cy, dl, sz, P, nr=('im_murawa_0', 'im_murawa_1')):
    """Boisko dzienne i to samo w świetle lamp; bramki i ławki."""
    C.boisko(B.cz(lod, nr[0]), dl, sz, cy, P, lod); C.boisko(B.cz(lod, nr[1]), dl, sz, cy, P, lod, sw='-sw')
    if lod: return
    for nz, w in (('im_bramki_0', ''), ('im_bramki_1', '-sw')):
        S = B.cz(lod, nz); bl, br, tk = ('biel-sw', 'biel-sw', 'turkus-sw') if w else ('okladzina', 'okladzina-3', 'turkus')
        for s in (1, -1): C.bramka(S, s * dl / 2, cy, s, m=bl)
        for x in (-13, 13):
            y = cy + sz / 2 + 3.2; u = np.linspace(0, PI * .62, 6); pr = np.stack([y + 1.5 - 1.9 * np.sin(u), .16 + 2.3 * (1 - np.cos(u)) / (1 - math.cos(PI * .62))], 1)[::-1]
            S.plat([[(x - 5, a, b) for a, b in pr], [(x + 5, a, b) for a, b in pr]], bl, kier=(0, 1, 1)); S.plat([[(x - 5, a - .1, b - .1) for a, b in pr], [(x + 5, a - .1, b - .1) for a, b in pr]], br, kier=(0, -1, -1)); S.skrzynka(x - 4.7, x + 4.7, y + .2, y + .8, .18, .62, tk)


def tlum(S, L, R, zt):
    """Pole stojącego tłumu między łamanymi L i R (te same x albo ta sama kolejność); UV w miejscach i rzędach."""
    L, R = np.asarray(L, float), np.asarray(R, float); Uf = lambda Q: np.stack([(Q[:, 0] + 200) / .55, (Q[:, 1] + 200) / .62], 1); m = [L, L + (R - L) * .5, R]; S.plat([z_wys(Q, zt) for Q in m], 'tlum-plyty', kier=(0, 0, 1), uv=np.stack([Uf(Q) for Q in m]))
    c = (*np.vstack([L, R]).mean(0), 1); [S.plat([z_wys(q, ZP), z_wys(q, zt)], 'czern', kier=(*k, 0)) for q, k in ((L, np.mean(L - R, 0)), (R, np.mean(R - L, 0)))]
    for i in (0, -1): S.lico([(*L[i], ZP), (*R[i], ZP), (*R[i], zt), (*L[i], zt)], 'czern', kier=(*((L[i] + R[i]) / 2 - np.vstack([L, R]).mean(0)), 0))


def koncert(B, lod, cy, P, dl, h=17.0, nazwa='im_scena'):
    """Wielka scena na lewym końcu: ściana ekranów w łuku światła, wieże głośników, wybieg do małej sceny na środku, płyta z tłumem."""
    S = B.cz(lod, nazwa); zt = ZP + C.GLOWA_PLYTY; S.grupa(); S.lico(z_wys(P, ZP), 'czern', kier=(0, 0, 1)); xs = -dl / 2 + 4; zs = 2.0; X1 = P[:, 0].max() - 1.0; Ym = lambda x: float(np.interp(x, *(lambda q: (q[np.argsort(q[:, 0]), 0], q[np.argsort(q[:, 0]), 1]))(P[P[:, 1] > cy] - (0, cy)))) - 1.6
    # podium sceny i wybieg z okrągłą sceną
    F = np.array([(xs - 4, -21), (xs + 13, -21), (xs + 17, -13), (xs + 18.5, 0), (xs + 17, 13), (xs + 13, 21), (xs - 4, 21)]) + (0, cy); S.plat([z_wys(F, ZP), z_wys(F, zs - .28), z_wys(F, zs)], lambda i, j: ('czern', 'neon-magenta')[i], od=(xs + 4, cy, 1), zj=True, gl=False, uv='pas'); S.lico(z_wys(F, zs), 'deski-sceny', kier=(0, 0, 1))
    xb = xs + 47; S.skrzynka(xs + 18, xb - 5, cy - 2, cy + 2, ZP, zs, 'czern', gora='deski-sceny', bez='WE'); nk = 14 if lod else 28; K = owal(6.4, 6.4, nk, 2, xb, cy); S.plat([z_wys(K, ZP), z_wys(K, zs - .25), z_wys(K, zs + .02)], lambda i, j: ('czern', 'neon-cyjan')[i], od=(xb, cy, 1), zj=True, gl=False, uv='pas'); S.lico(z_wys(K, zs + .02), 'deski-sceny', kier=(0, 0, 1))
    for y in (-1.85, 1.6): S.lico([(xs + 18.6, cy + y, zs + .03), (xb - 6.6, cy + y, zs + .03), (xb - 6.6, cy + y + .25, zs + .03), (xs + 18.6, cy + y + .25, zs + .03)], 'neon-magenta', kier=(0, 0, 1), uv=True)
    # tłum: jedno pole na całej płycie (połówki stykają się za małą sceną), wycięte przy wybiegu i scenie
    xa = np.unique(np.concatenate([np.linspace(xs + 19.6, xb - 7.6, 3 if lod else 4), xb + 7.6 * np.cos(np.linspace(PI, 0, 5 if lod else 11)), np.linspace(xb + 7.6, X1 - 2.5, 3 if lod else 6)]).round(4)); g = np.array([Ym(x) for x in xa]); w = np.where(xa >= xb + 7.6 - 1e-3, 0.0, np.where(xa > xb - 7.6, np.maximum(np.sqrt(np.maximum(7.6 ** 2 - (xa - xb) ** 2, 0)), 2.9 * (xa < xb)), 2.9))
    for k in (-1, 1): tlum(S, np.stack([xa, cy + k * w], 1), np.stack([xa, cy + k * g], 1), zt)
    # ściana ekranów: środkowa wygięta i dwie boczne, nad nią łuk z rurek światła
    y = np.linspace(-15, 15, 5 if lod else 11); W = np.stack([xs - 2.6 + .012 * y * y, y + cy], 1); C.ekran_luk(S, W, zs + 1.2, zs + h * .72, (1, 0, 0), 'ekran-scena', not lod, .9)
    for k in (-1, 1): W = np.array([(xs + 1.6, cy + k * 17.2), (xs + 5.4, cy + k * 22.2)]); C.ekran_luk(S, W if k < 0 else W[::-1], zs + 3.2, zs + h * .60, (1, -k * .7, 0), 'ekran-scena', not lod, .7)
    u = np.linspace(0, PI, 11 if lod else 27); L = np.stack([xs + 3.4 + 0 * u, cy + 24.6 * np.cos(u), ZP + (h + 3) * np.sin(u) ** .62], 1); S.rura(L, .62, 'rama', 4 if lod else 6); [S.rura(L + (dx, 0, 0), .20, m, 3 if lod else 4) for dx, m in ((.72, 'neon-magenta'),)]
    if lod: return
    for r, m in ((9.0, 'neon-cyjan'), (12.6, 'neon-magenta'), (16.2, 'neon-cyjan')):            # łuki światła w posadzce sceny
        q = np.linspace(-.98, .98, 21) * math.asin(min(1, 19.0 / (r + 4))); L = lambda rr: np.stack([xs - 3 + rr * np.cos(q) * 1.18, cy + rr * np.sin(q) * 1.18], 1); S.plat([z_wys(L(r), zs + .03), z_wys(L(r + .26), zs + .03)], m, kier=(0, 0, 1), uv='pas')
    for k in (-1, 1): S.bryla(zaokr(xs - 1.0, xs + 5.0, cy + k * 12.0 - 3.4, cy + k * 12.0 + 3.4, .6, 3), zs, zs + 1.1, 'czern', gora='deski-sceny')
    for k, m in ((.86, 'neon-cyjan'), (.72, 'neon-magenta')): S.rura(np.stack([xs + 3.4 - 2.4 * (1 - k) * 4 + 0 * u, cy + 24.6 * k * np.cos(u), ZP + (h + 3) * (.2 + .8 * k) * np.sin(u) ** .62], 1), .14, m, 4)
    for k in (-1, 1):                                                           # wieże głośników, rzędy lamp
        for x, z0 in ((xs + 9.5, 6.5), (xs + 40, 5.4)):
            yy = cy + k * (23.0 if x < xs + 20 else Ym(x) - 3.0); [S.belka((x + a, yy + b, ZP), (x + a, yy + b, z0 + 8.4), .16, .16, 'rama') for a in (-.8, .8) for b in (-.8, .8)]; [S.obrotowa(x + .3 + .03 * q * q, yy, [(.7, z0 + 1.05 * q, 'czern'), (.95, z0 + .1 + 1.05 * q, 'czern'), (.95, z0 + .92 + 1.05 * q, 'czern'), (.7, z0 + 1.0 + 1.05 * q)], 6) for q in range(7)]
    for q in range(11): yy = cy + 20 * math.cos(PI * (q + .5) / 11); S.obrotowa(xs + 4.2, yy, [(0, ZP + (h + 3) * math.sin(PI * (q + .5) / 11) ** .62 - 1.7, 'lampa-cicha'), (.30, ZP + (h + 3) * math.sin(PI * (q + .5) / 11) ** .62 - 1.35, 'czern'), (.2, ZP + (h + 3) * math.sin(PI * (q + .5) / 11) ** .62 - .7)], 6)
    for x, yy, mt in ((xb, 0, 'biel-sw'), (xb - 2.6, 2.2, 'mosiadz-sw'), (xb + 2.4, -2.4, 'koral-sw'), (xs + 11, -5, 'turkus-sw'), (xs + 10, 6, 'biel-sw'), (xs + 8, 12, 'mosiadz-sw'), (xs + 8, -12, 'biel-sw')): C.czlowiek(S, x, cy + yy, zs, mt, 1.9, nogi='czern-sw')
    S.obrotowa(xs + 5.5, cy, [(2.2, zs, 'czern'), (2.2, zs + 1.0, 'mosiadz-sw'), (0, zs + 1.1)], 12)


def gala(B, lod, cy, P, skala=1.0, nazwa='im_gala'):
    """Gala: ciemna posadzka ze złotym rysunkiem, na środku trójstopniowa scena ze złotym drzewem światła, dwa kręgi tancerzy, cztery widownie."""
    S = B.cz(lod, nazwa); k_ = skala; S.grupa(); S.lico(z_wys(P, ZP), 'czern', kier=(0, 0, 1)); n = 24 if lod else 72; c = (0, cy); a_, b_ = P[:, 0].max(), P[:, 1].max() - cy; e = lambda f, m=n: np.stack([a_ * f * np.cos(np.arange(m) * 2 * PI / m), cy + b_ * f * np.sin(np.arange(m) * 2 * PI / m)], 1)
    S.plat([z_wys(e(.608), ZP + .012), z_wys(e(.93), ZP + .012)], 'dywan-gali', kier=(0, 0, 1), zj=True, gl=False)
    for f, w in ((.93, .010), (.60, .008), (.40, .008)): S.plat([z_wys(e(f), ZP + .02), z_wys(e(f + w), ZP + .02)], 'obrys', kier=(0, 0, 1), zj=True, gl=False)
    r1 = 10.5 * k_
    if not lod:
        for i in range(24):                                                     # promienie i łuki rozety
            t = 2 * PI * i / 24; u = np.linspace(0, 1, 7); q = lambda s: np.stack([(r1 + (a_ * .60 - r1) * u) * np.cos(t + s * u * .52), cy + (r1 + (b_ * .60 - r1) * u) * np.sin(t + s * u * .52)], 1)
            for s in (1, -1): S.listwa(z_wys(q(s), ZP), .16, .022, 'obrys', konce=False)
        los = np.random.default_rng(7)                                          # stoły z gośćmi w dwóch kręgach
        for ile, f in ((round(16 * k_ ** .9), .695), (round(22 * k_ ** .9), .835)):
            for i in range(ile):
                t = 2 * PI * (i + (.5 if f < .7 else 0)) / ile; x, y = a_ * f * math.cos(t), cy + b_ * f * math.sin(t); S.obrotowa(x, y, [(1.12, ZP + .1, 'biel-sw'), (1.12, ZP + .76, 'biel-sw'), (0, ZP + .76, 'biel-sw')], 9, gl=False); S.obrotowa(x, y, [(.16, ZP + .76, 'lampa-cicha'), (.10, ZP + 1.22, 'lampa-cicha'), (0, ZP + 1.25)], 4)
                for q in np.arange(5) * 2 * PI / 5 + los.uniform(0, 2): m_ = ('czern-sw', 'mosiadz-sw', 'biel-sw', 'koral-sw', 'turkus-sw')[int(los.integers(0, 5))]; X, Y = x + 1.55 * math.cos(q), y + 1.55 * math.sin(q); S.obrotowa(X, Y, [(.24, ZP + .1, m_), (.25, ZP + .95, m_), (.09, ZP + 1.1, 'skora-sw'), (.12, ZP + 1.3, 'skora-sw'), (0, ZP + 1.42)], 4)
    z = ZP; m = 16 if lod else 40
    for r, h, mt in ((r1, .9, 'biel-sw'), (r1 * .70, .9, 'biel-sw'), (r1 * .42, 1.0, 'mosiadz-sw')): K = owal(r, r, m, 2, *c); S.plat([z_wys(K, z), z_wys(K, z + h - .22), z_wys(K, z + h)], lambda i, j, mt=mt: (mt, 'neon-zloto')[i], od=(*c, z), zj=True, gl=False, uv='pas'); S.lico(z_wys(K, z + h), 'biel-sw', kier=(0, 0, 1)); z += h
    # złote drzewo: pień i konary, na końcach światła
    H = 15.0 * k_; S.obrotowa(*c, [(1.3 * k_, z, 'mosiadz-sw'), (.55 * k_, z + H * .22, 'mosiadz-sw'), (.42 * k_, z + H * .55, 'mosiadz-sw'), (0, z + H * .75)], 6 if lod else 10); nk = 6 if lod else 14
    for i in range(nk):
        t = 2 * PI * i / nk; dl_ = (1.0, .78)[i % 2]; u = np.linspace(0, 1, 4 if lod else 9); R_ = (.35 + 7.6 * dl_ * u ** 1.25) * k_; Z = z + H * (.30 + .10 * (i % 2)) + H * .62 * np.sin(u * PI * .62) * (1.12 - .2 * dl_); Q = np.stack([R_ * np.cos(t + .7 * u), cy + R_ * np.sin(t + .7 * u), Z], 1); S.rura(Q, np.linspace(.26, .07, len(u)) * k_, 'mosiadz-sw', 3 if lod else 4)
        if not lod: [S.obrotowa(Q[j][0], Q[j][1], [(0, Q[j][2] - .75, 'lampa-cicha'), (.24, Q[j][2] - .45, 'lampa-cicha'), (0, Q[j][2] - .1)], 4, gl=False) for j in (4, 6, 8)]
    if lod: return
    for r, ile, mt, faza in ((r1 * 1.45, 24, 'biel-sw', 0), (r1 * .84, 14, 'mosiadz-sw', .2), (r1 * .55, 8, 'koral-sw', .1)):   # tancerze w kręgach
        for i in range(ile): t = 2 * PI * i / ile + faza; C.czlowiek(S, r * math.cos(t), cy + r * math.sin(t), ZP if r > r1 else ZP + .9 if r > r1 * .7 else ZP + 1.8, mt, 1.85, nogi=mt)
    zt = ZP + C.GLOWA_PLYTY                                                     # goście na płycie: cztery łuki
    for i in range(4): t = np.linspace(-.52, .52, 9) + PI / 4 + i * PI / 2; tlum(S, np.stack([a_ * .43 * np.cos(t), cy + b_ * .43 * np.sin(t)], 1), np.stack([a_ * .58 * np.cos(t), cy + b_ * .58 * np.sin(t)], 1), zt)


def widowisko(B, lod, cy, P, r=14.0, ramion=6, nazwa='im_scena'):
    """Wielkie widowisko: okrągła scena na środku, wybiegi do małych scen, nad nią dwa pierścienie ekranów na łukowych pylonach, dookoła tłum."""
    S = B.cz(lod, nazwa); c = (0, cy); zt = ZP + C.GLOWA_PLYTY; S.grupa(); S.lico(z_wys(P, ZP), 'czern', kier=(0, 0, 1)); n = 24 if lod else 56; kr = lambda q, k=n: owal(q, q, k, 2, *c); r1 = r * 1.38; k = len(P); f = np.arctan2(P[:, 1] - cy, P[:, 0]); I = np.stack([r1 * np.cos(f), cy + r1 * np.sin(f)], 1); O = P + (np.array(c) - P) * .035
    Uf = lambda Q: np.stack([(Q[:, 0] + 200) / .55, (Q[:, 1] + 200) / .62], 1); m = [np.vstack([q, q[:1]]) for q in (I, I + (O - I) * .5, O)]; S.plat([z_wys(q, zt) for q in m], 'tlum-plyty', kier=(0, 0, 1), uv=np.stack([Uf(q) for q in m])); S.plat([z_wys(m[2], ZP), z_wys(m[2], zt)], 'czern', od=(*c, 1)); S.plat([z_wys(m[0], ZP), z_wys(m[0], zt)], 'czern', do=(*c, 1))
    zs = 2.6
    for q, h, mt in ((r, zs, 'neon-magenta'), (r * .58, zs + 1.0, 'neon-cyjan')): S.plat([z_wys(kr(q), ZP), z_wys(kr(q), h - .32), z_wys(kr(q), h)], lambda i, j, mt=mt: ('czern', mt)[i], od=(*c, 1), zj=True, gl=False, uv='pas'); S.lico(z_wys(kr(q), h), 'deski-sceny', kier=(0, 0, 1))
    for q, mt in ((r * .92, 'neon-cyjan'), (r * .74, 'neon-magenta')): S.plat([z_wys(kr(q), zs + .03), z_wys(kr(q + .3), zs + .03)], mt, kier=(0, 0, 1), zj=True, uv='pas')
    for i in range(ramion):                                                     # wybiegi nad tłumem i małe sceny na ich końcach
        with S.wstaw((0, cy, 0), 360 / ramion * (i + .5)):
            x1 = r * 2.35; m2 = 10 if lod else 22; S.skrzynka(r * .97, x1, -1.9, 1.9, zs - .1, zs + .5, 'czern', gora='deski-sceny', dol='czern', bez='W'); K = owal(4.4, 4.4, m2, 2, x1 + 3.4, 0); S.plat([z_wys(K, ZP), z_wys(K, zs + .2), z_wys(K, zs + .52)], lambda a, j: ('czern', 'neon-cyjan')[a], od=(x1 + 3.4, 0, 1), zj=True, gl=False, uv='pas'); S.lico(z_wys(K, zs + .52), 'deski-sceny', kier=(0, 0, 1)); [S.lico([(r, y, zs + .53), (x1, y, zs + .53), (x1, y + .26, zs + .53), (r, y + .26, zs + .53)], 'neon-magenta', kier=(0, 0, 1), uv=True) for y in (-1.8, 1.54)]
            if not lod: C.czlowiek(S, x1 + 3.4, .4, zs + .52, ('biel-sw', 'mosiadz-sw', 'turkus-sw')[i % 3], 1.9, nogi='czern-sw')
        with S.wstaw((0, cy, 0), 360 / ramion * i): S.rura(krzywa([(r * 1.16, 0, ZP), (r * 1.42, 0, 13), (r * 1.12, 0, 29)], 3 if lod else 6), np.linspace(.75, .42, 7 if lod else 13), 'rama', 4 if lod else 7); [S.obrotowa(r * 1.30, y, [(.7, 9 + 1.3 * q, 'czern'), (.95, 9.1 + 1.3 * q, 'czern'), (.95, 10.1 + 1.3 * q, 'czern'), (.7, 10.2 + 1.3 * q)], 6) for y in (-2.0, 2.0) for q in range(0 if lod else 5)]
    for q, za, zb in ((r * 1.08, 19.0, 28.0), (r * .74, 30.5, 34.5)):           # pierścienie: ekran na zewnątrz, świetlne krawędzie
        L = kr(q, 32 if lod else 64); L = np.vstack([L, L[:1]]); d = np.linspace(0, 1, len(L)); U = np.stack([np.stack([d, 0 * d], 1), np.stack([d, 0 * d + 1], 1)]); S.plat([z_wys(L, za), z_wys(L, zb)], 'ekran-scena', od=(*c, za), uv=U); L2 = kr(q - .8, 32 if lod else 64); S.plat([z_wys(L2, za), z_wys(L2, zb)], 'rama', do=(*c, za), zj=True, gl=False)
        for z0, z1, mt in ((zb, zb + .6, 'neon-cyjan'), (za - .6, za, 'neon-magenta')): a, b = kr(q + .15, 32 if lod else 64), kr(q - .95, 32 if lod else 64); S.plat([z_wys(a, z0), z_wys(a, z1)], mt, od=(*c, z0), zj=True, uv='pas'); S.plat([z_wys(a, z1), z_wys(b, z1)], 'rama', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(a, z0), z_wys(b, z0)], 'rama', kier=(0, 0, -1), zj=True, gl=False)
    if lod: return
    for x, y, mt in ((0, 0, 'biel-sw'), (-3.6, 2.2, 'mosiadz-sw'), (3.8, 1.9, 'turkus-sw'), (.6, -4.4, 'koral-sw'), (-2.6, -3.2, 'biel-sw')): C.czlowiek(S, x, cy + y, zs + 1.0, mt, 1.9, nogi='czern-sw')
    for i in range(18): t = 2 * PI * i / 18; C.czlowiek(S, r * .83 * math.cos(t), cy + r * .83 * math.sin(t), zs, ('mosiadz-sw', 'biel-sw')[i % 2], 1.85, nogi='czern-sw')


def zapisz(B, gale=True):
    """Maski części wspólnych dla stadionów z meczem, koncertem i galą."""
    sw = ('mecz', 'tor', 'festyn')
    for n, s, o in (('im_murawa_0', 'pusty', 'Murawa bez świateł.'), ('im_murawa_1', sw, 'Murawa w świetle lamp.'), ('im_bramki_0', 'pusty', 'Bramki i ławki bez świateł.'), ('im_bramki_1', ('mecz',), 'Bramki i ławki w świetle lamp.'), ('im_zawodnicy', 'mecz', 'Zawodnicy.'), ('im_scena', 'koncert', 'Scena koncertu z tłumem na płycie.'), ('im_gala', 'gala', 'Złota gala: posadzka, scena z drzewem światła, tancerze.')): B.impreza(n, s, o)
