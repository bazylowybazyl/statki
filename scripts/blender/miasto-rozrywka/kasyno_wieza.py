# -*- coding: utf-8 -*-
"""SZKIC, nie gotowy model: propozycja 2A, odłożona jako możliwa rozbudowa kasyna miejskiego (2026-12-28).

KASYNO Z WIEŻĄ (miejskie, wariant 1): hotel wygięty ku ulicy, po fasadzie biegną linie żarówek i spinają się nad dachem w złote pałąki.
Przed wieżą szklany pawilon wejścia: odwrócony stożek pokryty żarówkami, pod nim podjazd. Znak na szczycie to karty w dłoni.
Podgląd i eksport: `buduj.py kasyno-wieza`.
"""
import math
import numpy as np
import czesci as C
import kasyna_czesci as K
from czesci import Z0
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr

DZ = (104.0, 104.0); HP, XB = 3.6, 3.0                # piętro, szerokość pola fasady
PRZ = lambda x: 21.0 - x * x / 170.0                  # lico wieży (wygięte: końce bliżej ulicy)
TYL = lambda x: 39.0 - x * x / 420.0
STOP = ((12.0, 27), (24.0, 24), (36.0, 21))           # do |x| tyle pięter
ZP = 13.0                                             # dach podium
PW = (0.0, -19.0)                                     # środek pawilonu wejścia


def wysokosc(x): return ZP + HP * next(i for q, i in STOP if abs(x) <= q + .01)


def wieza(B, lod):
    S = B.cz(lod); xs = np.arange(-36.0, 36.1, XB); n = len(xs) - 1; F = lambda x, d=0.0: A(x, PRZ(x) - d, 0); T = lambda x, d=0.0: A(x, TYL(x) + d, 0); up = lambda v, z: v + A(0, 0, z)
    for i in range(n):
        a, b = xs[i], xs[i + 1]; sr = (a + b) / 2; h = wysokosc(sr); ile = round((h - ZP) / HP)
        for f, e, kier in ((F, -1, (0, -1, 0)), (T, 1, (0, 1, 0))):
            wneka = abs(sr) < 3 and e < 0; g = 1.6 if wneka else 0; p, q = f(a + .34, -.45 - g), f(b - .34, -.45 - g)
            if wneka: S.lico([up(f(a, -g), ZP), up(f(b, -g), ZP), up(f(b, -g), h + 3), up(f(a, -g), h + 3)], 'karmin-2', kier=kier); continue
            for k in range(ile): z = ZP + HP * k; S.lico([up(p, z + .9), up(q, z + .9), up(q, z + HP), up(p, z + HP)], 'okno-pokoj', kier=kier, uv=True); S.lico([up(p, z), up(q, z), up(q, z + .9), up(p, z + .9)], 'okladzina-2', kier=kier)
        for f, e in ((F, -1), (T, 1)):                                          # białe pilastry na granicach pól
            if i == 0 and False: continue
            for x, s in ((a, 1), (b, -1)): u, v = f(x + s * .34, 0), f(x, .0); w = f(x + s * .34, -.45); S.lico([up(u, ZP), up(v, ZP), up(v, h + 1.2), up(u, h + 1.2)], 'okladzina', kier=(0, e, 0)); S.lico([up(u, ZP), up(w, ZP), up(w, h), up(u, h)], 'okladzina', kier=(s, 0, 0))
        S.lico([up(F(a), h + 1.2), up(F(b), h + 1.2), up(F(b, -.6), h + 1.2), up(F(a, -.6), h + 1.2)], 'zloto-sw', kier=(0, 0, 1)); S.lico([up(F(a), h - .0), up(F(b), h), up(F(b), h + 1.2), up(F(a), h + 1.2)], 'okladzina', kier=(0, -1, 0)) if abs(sr) >= 3 else None
        S.lico([up(T(a), h), up(T(b), h), up(T(b), h + 1.2), up(T(a), h + 1.2)], 'okladzina', kier=(0, 1, 0)); S.lico([up(F(a, -.6), h), up(F(b, -.6), h), up(T(b, -.4), h), up(T(a, -.4), h)], 'dach', kier=(0, 0, 1))
    for x in [q * e for q, _ in STOP for e in (-1, 1)]:                         # ściany uskoków
        h1 = wysokosc(x * .98); h0 = wysokosc(x * 1.02) if abs(x) < 36 else ZP; S.lico([up(F(x), h0), up(T(x), h0), up(T(x), h1 + 1.2), up(F(x), h1 + 1.2)], 'okladzina', kier=(math.copysign(1, x), 0, 0))
        if abs(x) == 36: [S.lico([(x + math.copysign(.04, x), 24, ZP + HP * k + 1), (x + math.copysign(.04, x), 28, ZP + HP * k + 1), (x + math.copysign(.04, x), 28, ZP + HP * k + 3.2), (x + math.copysign(.04, x), 24, ZP + HP * k + 3.2)], 'okno', kier=(x, 0, 0), uv=True) for k in range(21)]
    # linie żarówek po fasadzie i złote pałąki nad dachem
    for x in (4.2, 9.0, 15.0, 21.0, 30.0):
        for e in (-1, 1): h = wysokosc(x) + (1.2 if x > 4.2 else 3.0); u, v = F(e * x - .30, .06), F(e * x + .30, .06); S.plat([[up(u, ZP + 1), up(u, h)], [up(v, ZP + 1), up(v, h)]], 'zarowki', kier=(0, -1, 0), uv=np.array([[(0, 0), (1, 0)], [(0, 1), (1, 1)]]))
    for x, wys in ((9.0, 15.0), (15.0, 26.0), (4.2, 8.0)):
        for e in (-1, 1): t = np.linspace(0, 1, 15); z0 = wysokosc(x) + (1.2 if x > 4.2 else 3.0); X = e * x * (1 - t ** 1.9 * (.72 if x > 4.2 else .45)); Z = z0 + wys * np.sin(t * PI * .62) ** .9; Q = np.stack([X, PRZ(x) - .4 + 0 * t, Z], 1); S.rura(Q, .34, 'zloto-sw', 6); S.rura(Q + (0, -.36, .05), .13, 'linia-ciepla', 3)
    zt = wysokosc(0) + 1.2; S.skrzynka(-9, 9, 26, 37, zt - 1.2, zt + 4.6, 'okladzina', gora='dach'); S.skrzynka(-1.0, 1.0, 20.6, 22.6, zt - 1.2, zt + 3.4, 'zloto-sw'); K.wachlarz_kart(S, (0, 19.4, zt + 3.2), 13.0, (0, -1, 0), ('trefl', 'karo', 'pik', 'kier', 'trefl'), 0, 19.0); K.wachlarz_kart(S, (0, 23.2, zt + 3.2), 13.0, (0, 1, 0), ('karo', 'pik', 'kier', 'trefl', 'karo'), 1, 19.0); K.zeton(S, (0, 18.2, zt + 4.6), 3.6, .9, (0, -1, 0), 'gwiazda', 0, 'karmin', 32)
    for x in (-20.0, 20.0): C.ladowisko(S, x, 27.0, wysokosc(20) + 2.6, 6.8, 0) if x > 0 else S.bryla(zaokr(x - 7, x + 7, 24, 34, 2, 3), wysokosc(20), wysokosc(20) + .5, 'okladzina', gora='woda')
    B.punkt('M_ladowisko_1', (20, 27, wysokosc(20) + 2.66), szerokosc=13.6, glebokosc=13.6)


def podium(B, lod):
    """Dwa piętra sal: szkło przy ulicy, wyżej karminowy pas z bębnami i żarówkami, na dachu taras z basenem."""
    S = B.cz(lod); P = zaokr(-47, 47, -14, 41, 9, 6); n = len(P); front = lambda j: P[j][1] < -8 and P[(j + 1) % n][1] < -8; od = dict(od=(0, 12, 6), zj=True); R = lambda d, z: z_wys(odsun(P, d), z); S.plat([R(-2.6, Z0), R(-2.6, 5.2)], lambda i, j: 'okno', tafle=True, **od); S.plat([R(-2.6, 5.2), R(.4, 5.2)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False)
    S.plat([R(.4, 5.2), R(.4, 5.9)], 'zarowki', uv='pas', **od); S.plat([R(.4, 5.9), R(.1, 6.1)], 'zloto-sw', gl=False, **od); S.plat([R(.0, 6.1), R(.0, 11.6)], lambda i, j: None if P[j][1] < -13.9 and P[(j + 1) % n][1] < -13.9 else 'okladzina', **od); S.plat([R(.1, 11.6), R(.5, 11.8)], 'zloto-sw', gl=False, **od); S.plat([R(.5, 11.8), R(.5, 12.5)], 'zarowki', uv='pas', **od); S.plat([R(.5, 12.5), R(.7, 12.7), R(.7, 13.9), R(.3, 13.9), R(.3, ZP)], 'okladzina', gl=False, od=(0, 12, 12), zj=True); S.lico(R(.3, ZP), 'dach', kier=(0, 0, 1))
    for e in (-1, 1):                                                           # skrzydła: bębny automatu, obok lamele
        x0, x1 = sorted((e * 17.0, e * 38.0)); S.plat([[(x0, -14.25, 6.7), (x1, -14.25, 6.7)], [(x0, -14.25, 11.1), (x1, -14.25, 11.1)]], 'bebny', kier=(0, -1, 0), uv=np.array([[(0, 0), (1, 0)], [(0, 1), (1, 1)]])); m = 60; X = np.linspace(-38, 38, m * 2 + 1); Y = np.where(np.arange(len(X)) % 2 == 0, -14.02, -14.40)
        if e > 0: L = np.stack([X, Y], 1); S.plat([z_wys(L, 6.1), z_wys(L, 11.6)], lambda i, j: None if 17.0 <= abs((X[j] + X[j + 1]) / 2) <= 38 else ('karmin' if j % 2 else 'karmin-2'), kier=(0, -1, 0), gl=False)
        for z in (6.4, 11.1): S.skrzynka(x0 - .3, x1 + .3, -14.6, -14.0, z, z + .3, 'zloto-sw')
        for x in (x0 - .3, x1): S.skrzynka(x, x + .3, -14.6, -14.0, 6.4, 11.4, 'zloto-sw')
    S.lico([(-46.6, 40, 6.6), (-46.6, 40, 6.6), (-46.6, 40, 6.6)], 'dach') if False else None
    # taras na dachu podium
    for e in (-1, 1): S.bryla(owal(7.5, 3.4, 26, 2.4, e * 30, -5.0), ZP, ZP + .45, 'okladzina', gora='woda'); S.bryla(zaokr(e * 30 - 12, e * 30 + 12, -11.5, 3.5, 2, 3), ZP, ZP + .06, 'drewno', gora='drewno'); C.barek(S, e * 43.0, 14, ZP, 1.8, 2.6, 0, 'karmin')
    for i, x in enumerate((-40, -20.5, 20.5, 40)): S.obrotowa(x, -8.6, [(1.7, ZP + 2.5, ('karmin', 'okladzina')[i % 2]), (0, ZP + 3.1)], 8, gl=False); S.rura([(x, -8.6, ZP), (x, -8.6, ZP + 3.0)], .05, 'mosiadz', 4)


def pawilon(B, lod):
    """Wejście: kielich z żarówek na jednej kolumnie, na nim szklana kopuła; pod spodem podjazd dookoła i dywan."""
    S = B.cz(lod); x, y = PW; n = 48; O = lambda r: owal(r, r, n, 2, x, y); K.podniebienie(S, O(16.0), O(3.6), (8.8, 5.6), 7); k = dict(od=(x, y, 9), zj=True); S.plat([z_wys(O(16.0), 8.8), z_wys(O(16.5), 9.0)], 'zloto-sw', gl=False, **k); S.plat([z_wys(O(16.5), 9.0), z_wys(O(16.5), 9.75)], 'zarowki', uv='pas', **k); S.plat([z_wys(O(16.5), 9.75), z_wys(O(16.7), 9.95), z_wys(O(16.7), 10.7), z_wys(O(14.6), 10.9)], lambda i, j: 'zloto-sw' if i != 1 else 'karmin', gl=False, od=(x, y, 6), zj=True)
    K.kopula(S, x, y, 10.9, 14.4, 8.4, n, 7, lambda i, j: 'szklo-hali' if i < 6 else 'zloto-sw', 4, 2.0, r1=1.2); S.obrotowa(x, y, [(1.4, 19.2, 'zloto-sw'), (1.8, 19.8, 'zloto-sw'), (.5, 20.6, 'zloto-sw'), (.15, 24.0)], 14); S.plat([z_wys(O(14.5), 12.9), z_wys(O(14.3), 13.5)], 'zarowki', uv='pas', **k)
    E = owal(3.5, 3.5, 24, 2, x, y); E = np.vstack([E, E[:1]]); d = np.linspace(0, 1, 25); S.plat([z_wys(E, 1.5), z_wys(E, 4.9)], 'bebny', od=(x, y, 3), uv=np.stack([np.stack([d, 0 * d], 1), np.stack([d, 0 * d + 1], 1)])); S.obrotowa(x, y, [(4.2, Z0, 'zloto-sw'), (4.0, 1.4, 'zloto-sw'), (3.5, 1.5)], 24); S.obrotowa(x, y, [(3.5, 4.9, 'zloto-sw'), (4.2, 5.4, 'zloto-sw'), (3.8, 5.6)], 24)
    a = np.linspace(-.62, .62, 9) + PI / 2; L = lambda r, z: np.stack([x + r * np.cos(a), y + r * np.sin(a), 0 * a + z], 1); S.lico([(-9, -13.8, Z0 + .1), (9, -13.8, Z0 + .1), (9, -11.4, Z0 + .1), (-9, -11.4, Z0 + .1)], 'dywan-sw', kier=(0, 0, 1)); [S.lico([(q - 1.5, -11.36, .3), (q + 1.5, -11.36, .3), (q + 1.5, -11.36, 4.4), (q - 1.5, -11.36, 4.4)], 'drzwi', kier=(0, -1, 0), uv=True) for q in (-6.4, -3.2, 0, 3.2, 6.4)]
    z = Z0 + .016; S.plat([z_wys(O(7.2), z), z_wys(O(14.4), z)], 'rama', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(O(6.8), z), z_wys(O(7.0), z)], 'obrys', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(O(4.3), z), z_wys(O(6.8), z)], 'dywan-sw', kier=(0, 0, 1), zj=True, gl=False)
    for q, m in ((-2.5, 'czern'), (-1.75, 'biel-sw'), (-.55, 'mosiadz')): K.auto(S, x + 10.8 * math.cos(q), y + 10.8 * math.sin(q), math.degrees(q) + 90, m, 6.2 if m == 'czern' else 4.8)
    for q in range(8): t = 2 * PI * (q + .5) / 8; C.krag_swiatla(S, x + 10.5 * math.cos(t), y + 10.5 * math.sin(t), 4.4, Z0 + .02 + .0012 * q)


def otoczenie(B, lod):
    S = B.cz(lod); C.plac(S, *DZ, lod, 1.1, slupki=13.0, oczko=13.0, pod=lambda x, y: abs(x) < 45 and -11 < y < 39); z = Z0 + .014
    for e in (-1, 1):                                                           # dojazd od ulicy i fontanny po bokach
        S.lico([(e * 6.0, -51.85, z), (e * 14.0, -51.85, z), (e * 12.4, -28.0, z), (e * 6.0, -31.0, z)], 'rama', kier=(0, 0, 1)); x, y = e * 32.0, -33.0; O = owal(12.0, 8.0, 36, 2.3, x, y); J = odsun(O, -.5); S.plat([z_wys(O, Z0), z_wys(O, Z0 + .55), z_wys(J, Z0 + .55)], 'okladzina', od=(x, y, 0), zj=True, gl=False); S.lico(z_wys(J, Z0 + .45), 'woda', kier=(0, 0, 1))
        K.strumienie(B, S, 'ruch_fontanna_%d' % (1 if e < 0 else 2), [(x + 7.5 * math.cos(q), y + 4.4 * math.sin(q)) for q in np.arange(10) * 2 * PI / 10], 4.6, 7 if e < 0 else 8, lod=lod); K.strumienie(B, S, 'ruch_fontanna_%d' % (3 if e < 0 else 4), [(x + q, y) for q in (-1.6, 0, 1.6)], 9.0, 10 if e < 0 else 11, .22, lod); C.totem(B, S, e * 18.6, -49.4, 9.0, 0, 0, 'linia-koral')
        for q in ((e * 47 - 3, e * 47 + 3, -50.0, -48.7), (e * 30 - 9, e * 30 + 9, -50.0, -48.7)): C.donica(S, zaokr(*q, .55, 2), 0)
    for x, y, k in ((-49.6, -48, 45), (49.6, -48, 135), (-20, -40, 60), (20, -40, 120), (-49.6, -20, 0), (49.6, -20, 180), (-49.6, 30, 0), (49.6, 30, 180), (0, 49.6, -90)): C.lampa(B, S, x, y, 0, 6.0, k, 1.4, 7.0)
    B.punkt('M_wejscie', (0, -30, Z0), (0, -1, 0)); B.punkt('M_wjazd_1', (-30, 45, Z0), (0, 1, 0), szerokosc=6.0, wysokosc=4.2); K.modul(B, 'skrzydlo_lewe', -41.0, -24.0, 16.0, 14.0); K.modul(B, 'skrzydlo_prawe', 41.0, -24.0, 16.0, 14.0); K.modul(B, 'taras', 0, 4.0, 30.0, 14.0, ZP); K.modul(B, 'zaplecze', 0, 46.5, 80.0, 8.0)
    for i, (x, y) in enumerate(((-47, -40), (47, -40), (-48, -4), (48, -4), (-44, 47), (44, 47))): B.punkt('M_drzewo_%d' % (i + 1), (x, y, Z0))


def zbuduj():
    B = C.Budowla('25', 'kasyno-wieza', 'Kasyno z wieżą', DZ, 150.0, (30000, 30000))
    return K.propozycja(B, lambda lod: (otoczenie(B, lod), podium(B, lod), wieza(B, lod), pawilon(B, lod)))
