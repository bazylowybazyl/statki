# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA: bryły wstępne ośmiu budowli (plansza sylwetek). Każda funkcja dokłada budowlę do siatki S, środek działki w początku.

Miary (działka, wysokość, pojemność) są w `SPIS`; modele do gry powstają osobno, z tych samych proporcji.
"""
import math
import numpy as np
from siatka import A, PI, Siatka, jedn, katy_rowne, krzywa, na_owalu, obrot, odsun, owal, z_wys, zaokr

SPIS = {   # rodzaj: (nazwa, działka front × głąb, pojemność, jednozdaniowy opis bryły)
    'stadion-galaktyczny': ('Stadion galaktyczny', (416, 364), '200 000 miejsc', 'kwiat z dwunastu płatków, które zamykają dach'),
    'stadion-duzy': ('Stadion duży', (234, 208), '45 000 miejsc', 'dwa łuki i dach składany jak gwiazda'),
    'stadion-maly': ('Stadion miejski', (156, 130), '8 000 miejsc', 'biała muszla z otworem jak oko, cztery maszty'),
    'kasyno-duze': ('Kasyno „Wachlarz”', (104, 104), '2 500 gości', 'wachlarz jak karty w dłoni, z Palma Nova'),
    'kasyno-male': ('Kasyno „Łodzik”', (78, 52), '400 gości', 'spiralna muszla widziana z góry, z Palma Nova'),
    'hotel-luksusowy': ('Hotel „Grot i Fok”', (104, 104), '350 pokoi', 'dwa żagle na wspólnym maszcie, z Palma Nova'),
    'hotel-miejski': ('Hotel „Fala”', (78, 78), '280 pokoi', 'skręcona wieża z falujących pięter'),
    'hotel-tani': ('Hotel kapsułowy', (52, 52), '112 pokoi', 'rząd białych kapsuł, każda to jeden pokój'),
}


def plac(S, dl, gl):
    S.skrzynka(-dl / 2 + .15, dl / 2 - .15, -gl / 2 + .15, gl / 2 - .15, -.04, .15, 'nawierzchnia')


def zam(P):
    return np.vstack([P, P[:1]])


def pasma(S, P, z0, n, h, par=1.2, cof=.6, mat='okladzina', okno='okno', nadp=.5, zamk=True):
    """n kondygnacji: biały pas parapetu z licem na obrysie P, okna cofnięte o cof."""
    W = odsun(P, -cof, zamk); sr = (*P.mean(0), 0)
    for i in range(n):
        z = z0 + i * h; f = lambda Q, q: z_wys(Q, z + q)
        S.plat([f(P, 0), f(P, par)], mat, od=sr, zj=zamk); S.plat([f(P, par), f(W, par)], mat, kier=(0, 0, 1), gl=False, zj=zamk)
        S.plat([f(W, par), f(W, h - nadp)], okno, od=sr, zj=zamk, tafle=True); S.plat([f(W, h - nadp), f(P, h - nadp)], mat, kier=(0, 0, -1), gl=False, zj=zamk)
        S.plat([f(P, h - nadp), f(P, h)], mat, od=sr, zj=zamk)


def misa(S, a, b, wyk, pietra, nt, cy, grub=1.1):
    """Trybuny: piętra [(odsunięcie, z0, rzędy, głębokość rzędu, wznios)], u — numer miejsca, v — numer rzędu."""
    t = np.linspace(0, 2 * PI, nt + 1); P0 = na_owalu(a, b, t[:-1], wyk) + (0, cy)
    for d, z0, rz, gl, wz in pietra:
        I, O = zam(odsun(P0, d)), zam(odsun(P0, d + rz * gl)); M = (I + O) / 2; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))] / .5
        L = L / L[-1] * round(L[-1] / 24) * 24; m = len(I); U = np.stack([np.stack([L, np.zeros(m)], 1), np.stack([L, np.full(m, float(rz))], 1)])
        S.plat([z_wys(I, z0 + grub), z_wys(O, z0 + grub + rz * wz)], 'trybuna', do=(0, cy, z0 + 60), uv=U)
        S.plat([z_wys(I, z0 - 1.2), z_wys(I, z0 + grub)], 'okladzina', do=(0, cy, z0)); S.plat([z_wys(O, z0 - 1.2), z_wys(O, z0 + grub + rz * wz)], 'okladzina-2', od=(0, cy, z0))
        S.plat([z_wys(I, z0 - 1.2), z_wys(O, z0 - 1.2)], 'okladzina-2', kier=(0, 0, -1))


def boisko(S, dl, sz, cy, a, b, wyk, pasy=12):
    n = 64; S.lico(z_wys(owal(a, b, n, wyk, 0, cy), .16), 'murawa-2', kier=(0, 0, 1))
    for i in range(pasy):
        x0, x1 = -dl / 2 + dl * i / pasy, -dl / 2 + dl * (i + 1) / pasy
        if i % 2: S.lico([(x0, cy - sz / 2, .2), (x1, cy - sz / 2, .2), (x1, cy + sz / 2, .2), (x0, cy + sz / 2, .2)], 'murawa-1', kier=(0, 0, 1))
    w = .5; z = .24
    def pr(x0, x1, y0, y1): S.lico([(x0, cy + y0, z), (x1, cy + y0, z), (x1, cy + y1, z), (x0, cy + y1, z)], 'linia', kier=(0, 0, 1))
    X, Y = dl / 2, sz / 2
    pr(-X, X, -Y, -Y + w); pr(-X, X, Y - w, Y); pr(-X, -X + w, -Y, Y); pr(X - w, X, -Y, Y); pr(-w / 2, w / 2, -Y, Y)
    for s in (1, -1):
        for d, q in ((16.5, 20.15), (5.5, 9.15)): xs = sorted((s * X, s * (X - d))); pr(xs[0], xs[1], -q, -q + w); pr(xs[0], xs[1], q - w, q); xk = s * (X - d); pr(min(xk, xk + s * w), max(xk, xk + s * w), -q, q)
    r = 9.15; k = 32; o = owal(r, r, k, 2, 0, cy); i_ = owal(r - w, r - w, k, 2, 0, cy); S.plat([z_wys(i_, z), z_wys(o, z)], 'linia', kier=(0, 0, 1), gl=False, zj=True)


# ------------------------------------------------------------------------------------------------ stadion miejski

def stadion_maly(S):
    dl, gl = 156, 130; cy = 4.0; plac(S, dl, gl); R, zc = 200.0, 26.0; zk = lambda P: zc - R + np.sqrt(R * R - P[:, 0] ** 2 - (P[:, 1] - cy) ** 2)
    boisko(S, 96, 62, cy, 56, 38.5, 4); misa(S, 56, 38.5, 4, [(0, 1.3, 13, .85, .46)], 64, cy)
    n = 72; t = katy_rowne(74.5, 56, n, 2.4); pk = lambda a, b, w: na_owalu(a, b, t, w) + (0, cy)
    Ok, Ot = pk(74.5, 56, 2.4), pk(49, 34, 2.6); m = [Ok + (Ot - Ok) * f for f in (0, .33, .66, 1)]
    g = lambda P, d=0.0: np.concatenate([P, (zk(P) + d)[:, None]], 1)
    S.plat([g(P) for P in m], lambda i, j: 'okladzina' if i < 2 or j % 3 else 'szklo-hali', kier=(0, 0, 1), zj=True)
    S.plat([g(P, -1.2) for P in m], 'okladzina-2', kier=(0, 0, -1), zj=True)
    S.plat([g(Ok, -1.2), g(Ok, -.45), g(Ok)], lambda i, j: ('linia-ciepla', 'okladzina')[i], od=(0, cy, 0), zj=True); S.plat([g(Ot, -1.2), g(Ot, -.5), g(Ot, .25)], lambda i, j: ('jupiter', 'zloto')[i], do=(0, cy, 20), zj=True)
    # łuski dachu zsunięte na końce
    y = np.linspace(-1, 1, 25) * 33.6; f = 49 * np.maximum(1 - np.abs(y / 34) ** 2.6, 0) ** (1 / 2.6)
    for s in (1, -1):
        for q, dr in ((0, .8), (1, 1.6)):
            X0, X1 = f + .4 - .6 * q, f + 25.0 - .8 * q; F = 74.2 * (1 - np.abs(y / 56) ** 2.4) ** (1 / 2.4); X1 = np.minimum(X1, F - .3); W = [np.stack([s * (X0 + (X1 - X0) * k), y + cy], 1) for k in (0, .5, 1)]; G = [np.concatenate([P, (zk(P) + dr)[:, None]], 1) for P in W]
            S.plat(G, 'okladzina', kier=(0, 0, 1)); S.plat([G[0] - (0, 0, .7), G[0]], 'zloto', do=(0, cy, 20)); S.plat([G[2] - (0, 0, .7), G[2]], 'okladzina', od=(0, cy, 20))
    # żebra elewacji i przeszklony obchód
    D, K = pk(70, 51.5, 2.5), pk(73.6, 55.2, 2.4); zo = zk(Ok) - 1.0; sr = (0, cy, 0)
    W = pk(68.5, 50, 2.6); S.plat([z_wys(W, .15), z_wys(W, 4.6)], 'szklo-hali', od=sr, zj=True, tafle=True); S.plat([z_wys(W, 4.6), z_wys(odsun(W, 1.6), 5.4), z_wys(odsun(W, 1.6), 6.6), z_wys(W, 8.6)], 'okladzina', od=sr, zj=True)
    for i in range(0, n):
        nor = jedn(np.append(D[i] - (0, cy), 0) * (1 / 70 ** 2, 1 / 51.5 ** 2, 0)); tt = np.cross((0, 0, 1), nor); p = [np.append(D[i], .15), np.append(D[i] + nor[:2] * 1.2, 5.0), np.append(K[i], zo[i])]; w = (.75, .6, .5); gg = (1.1, 1.0, 1.3)
        for sg in (1, -1): S.plat([[p[k] - nor * gg[k] / 2 + tt * sg * w[k] / 2, p[k] + nor * gg[k] / 2 + tt * sg * w[k] / 2] for k in range(3)], 'okladzina', kier=tuple(tt * sg))
        S.plat([[p[k] + nor * gg[k] / 2 - tt * w[k] / 2, p[k] + nor * gg[k] / 2 + tt * w[k] / 2] for k in range(3)], 'okladzina', kier=tuple(nor))
    # maszty
    for sx in (1, -1):
        for sy in (1, -1):
            a, b = A(sx * 68, cy + sy * 48 - (2 if sy > 0 else 0), .1), A(sx * 61, cy + sy * 42, 41); P = krzywa([a, a * .5 + b * .5 + A(sx * 2.2, sy * 1.6, 0), b], 5); S.rura(P, np.linspace(1.15, .5, len(P)), 'okladzina', 8)
            kier = jedn(A(-sx * .62, -sy * .52, -.55)); u = jedn(np.cross((0, 0, 1), kier)); v = np.cross(kier, u); c = b + (0, 0, .5); e = owal(4.6, 2.3, 18, 2.6); F = [c + kier * .5 + u * p[0] + v * p[1] for p in e]; B = [c - kier * .4 + u * p[0] * .92 + v * p[1] * .92 for p in e]
            S.lico(F, 'jupiter', kier=tuple(kier)); S.lico(B, 'okladzina', kier=tuple(-kier)); S.plat([B, F], 'rama', od=tuple(c), zj=True)
    # wejście główne z ekranem
    x = np.linspace(-17, 17, 9); yy = cy - 55.4 - 1.6 * np.cos(x / 17 * PI / 2); P = np.stack([x, yy], 1); S.plat([z_wys(P, 9.2), z_wys(P, 14.2)], 'ekran', kier=(0, -1, 0)); S.plat([z_wys(P + (0, .8), 8.8), z_wys(P + (0, -.1), 8.8), z_wys(P + (0, -.1), 9.2)], 'zloto', kier=(0, -1, -1))
    S.plat([z_wys(P + (0, .8), 8.8), z_wys(P + (0, .8), 14.6)], 'rama', kier=(0, 1, 0)); S.plat([z_wys(P + (0, -.1), 14.2), z_wys(P + (0, -.1), 14.6), z_wys(P + (0, .8), 14.6)], 'okladzina', kier=(0, -1, 1))


# ------------------------------------------------------------------------------------------------ stadion duży

def stadion_duzy(S):
    dl, gl = 234, 208; cy = 6.0; plac(S, dl, gl); boisko(S, 105, 68, cy, 61, 42.5, 4, 14)
    misa(S, 61, 42.5, 4, [(0, 1.3, 22, .85, .42), (15, 15.5, 26, .8, .56)], 72, cy)
    n = 80; t = katy_rowne(106, 88, n, 2.4); pk = lambda a, b, w: na_owalu(a, b, t, w) + (0, cy); sr = (0, cy, 0)
    # trzy wstęgi elewacji, coraz szersze ku górze; między nimi szkło
    z = .15
    for i, (a, b, h, wys) in enumerate(((97, 79, 7.5, 5.0), (100.5, 82.5, 7.5, 5.5), (104, 86, 8.5, 6.5))):
        W = pk(a - 3.4, b - 3.4, 2.4); O = pk(a, b, 2.4); fala = 1.1 * np.sin(2 * t + i * .9)
        S.plat([z_wys(W, z + (0 if i == 0 else fala)), z_wys(W, z + wys + fala)], 'okno' if i else 'szklo-hali', od=sr, zj=True, tafle=True)
        S.plat([z_wys(W, z + wys + fala), z_wys(O, z + wys + 1.0 + fala), z_wys(O + (O - (0, cy)) * .008, z + wys + 3.2 + fala), z_wys(O - (O - (0, cy)) * .012, z + wys + 5.2 + fala), z_wys(W, z + wys + 5.4 + fala)], lambda i, j: 'okladzina' if i else 'okladzina-2', od=sr, zj=True); z += wys + 4.9
    # korona dachu
    zo, zi = 37.0, 41.5; O, I = pk(107, 89, 2.4), pk(69, 51, 2.5); m = [O + (I - O) * f for f in (0, .06, .5, 1)]; zz = (zo - 3, zo, zo + 4.6, zi)
    S.plat([z_wys(P, q) for P, q in zip(m, zz)], 'okladzina', kier=(0, 0, 1), zj=True); S.plat([z_wys(m[0], zo - 3), z_wys(m[2], zo + 1), z_wys(m[3], zi - 2.2)], 'okladzina-2', kier=(0, 0, -1), zj=True); S.plat([z_wys(I, zi - 2.2), z_wys(I, zi - .8), z_wys(I, zi + .4)], lambda i, j: ('jupiter', 'zloto')[i], do=(0, cy, 40), zj=True)
    for f in (.30, .33): P, Q = O + (I - O) * f, O + (I - O) * (f + .012); S.plat([z_wys(P, zo + 4.6 * f / .5 + .35), z_wys(Q, zo + 4.6 * f / .5 + .5)], 'linia-turkus', kier=(0, 0, 1), zj=True)
    # dziesięć płatów dachu cofniętych na koronę: otwór ma kształt gwiazdy
    N = 10; tk = 2 * PI * np.arange(N) / N + PI / N; e = lambda q, f: na_owalu(69 * f, 51 * f, np.atleast_1d(q), 2.2)[0]
    for q in tk:
        d = PI / N * .96; c = e(q, 1.0); sh = c * .46
        P = np.array([e(q, .10), e(q - d, 1.0), e(q - d / 2, 1.0), e(q, 1.0), e(q + d / 2, 1.0), e(q + d, 1.0)]) + sh + (0, cy); z = zi + 1.2; S.bryla(P if np.cross(P[1] - P[0], P[2] - P[0]) > 0 else P[::-1], z - .5, z + .5, 'zloto', gora='okladzina')
        S.belka((*(e(q, .3) + sh + (0, cy)), z + .7), (*(e(q, 1.0) + sh + (0, cy)), z + .7), .8, .5, 'linia-turkus')
    # dwa łuki odchylone na zewnątrz i cięgna
    for s in (1, -1):
        u = np.linspace(0, PI, 33); X = 112 * np.cos(u); h = 80 * np.sin(u) ** .9; Y = cy + s * (62 + 14 * np.sin(u)); P = np.stack([X, Y, h + .1], 1); r = 1.5 + 1.5 * np.abs(np.cos(u)) ** 1.5; S.rura(P, r, 'okladzina', 8); S.rura(P + A(0, -s * 1.5, .9), .28, 'linia-ciepla', 4)
        for k in range(5, 28, 2): x = P[k, 0] * .82; yk = cy + s * 89 * (1 - min(abs(x) / 107, 1) ** 2.4) ** (1 / 2.4) * .72; S.rura([P[k], (x, yk, zo + 4.6)], .14, 'metal', 3)


# ------------------------------------------------------------------------------------------------ stadion galaktyczny

def platek(S, W, sz, gr, mat='okladzina', tyl='okladzina-2', linia='linia-ciepla', wkl=.10):
    """Płatek: W — oś [(punkt, kierunek na boki, normalna)], sz(f) — szerokość; wklęsły, z grubością i świecącą krawędzią."""
    n = len(W); f = np.linspace(0, 1, n); u = np.linspace(-1, 1, 7); L, T = [], []
    for (p, b, nn), q in zip(W, f):
        w = sz(q) / 2; g_ = gr * (1 - .75 * q) + .15; L.append([p + b * w * v - nn * w * wkl * 2 * (1 - v * v) for v in u]); T.append([x + nn * g_ for x in L[-1]])
    L, T = np.array(L), np.array(T); nl = W[n // 2][2]; S.plat(L, mat, kier=tuple(-nl)); S.plat(T, tyl if tyl else mat, kier=tuple(nl))
    for k in (0, -1): S.plat([L[:, k], T[:, k]], linia, kier=tuple(W[n // 2][1] * (-1 if k == 0 else 1)))
    return L, T


OTWOR_G, OKAP_G, ZO_G = (118.0, 94.0), (184.0, 160.0), 82.0      # otwór dachu, okap i wysokość korony stadionu galaktycznego


def platek_dachu(q, cy, otwarcie=1.0, nad=0.0, m=12):
    """Oś płatka dachu przy parametrze q: otwarcie 1 — odchylony na zewnątrz jak lilia, 0 — złożony w kopułę."""
    P = na_owalu(*OTWOR_G, np.array([q - .01, q, q + .01]), 2.3); b = np.append(jedn(P[2] - P[0]), 0); nn = np.cross(b, (0, 0, 1)); L = 95 + 10 * abs(math.cos(q)) ** 1.5
    obr = 126.0 * (1 - otwarcie); W = []; p = np.append(P[1] + (0, cy), ZO_G + 3.0 + nad)
    for f in np.linspace(0, 1, m):
        k = math.radians(76 - 40 * f - obr); d = nn * math.sin(k) + A(0, 0, 1) * math.cos(k); W.append((p.copy(), b, jedn(np.cross(b, d)))); p = p + d * L / (m - 1)
    return W


def stadion_galaktyczny(S, otwarcie=1.0):
    dl, gl = 416, 364; cy = 2.0; plac(S, dl, gl); sr = (0, cy, 0)
    S.lico(z_wys(owal(86, 62, 72, 3.0, 0, cy), .15), 'murawa-1', kier=(0, 0, 1))
    for a, b in ((84, 60), (69, 45)): S.plat([z_wys(owal(a - .8, b - .8, 72, 3.0, 0, cy), .3), z_wys(owal(a, b, 72, 3.0, 0, cy), .3)], 'linia-turkus', kier=(0, 0, 1), zj=True, gl=False)
    S.plat([z_wys(owal(69, 45, 72, 3.0, 0, cy), .22), z_wys(owal(83.2, 59.2, 72, 3.0, 0, cy), .22)], 'rama', kier=(0, 0, 1), zj=True, gl=False); boisko(S, 105, 68, cy, 66, 42, 3.4, 14)
    misa(S, 86, 62, 3.0, [(0, 2, 32, .88, .42), (24, 17, 34, .82, .46), (47, 34, 32, .8, .60), (67, 55, 30, .8, .72)], 96, cy)
    n = 96; t = katy_rowne(170, 146, n, 2.3); pk = lambda a, b, w=2.3: na_owalu(a, b, t, w) + (0, cy)
    # szklany bęben piętrami, coraz szerszy; widać go między działkami
    for i in range(7):
        a = 152 + 4.0 * i; z = 11.2 * i + .15; P, Q = pk(a, a - 24), pk(a + 1.8, a - 22.2); S.plat([z_wys(P, z), z_wys(P, z + 7.6)], 'okno' if i else 'szklo-hali', od=sr, zj=True, tafle=True); S.plat([z_wys(P, z + 7.6), z_wys(Q, z + 8.4), z_wys(Q, z + 10.4), z_wys(pk(a + 4, a - 20), z + 11.2)], lambda k, j: 'zloto' if k == 0 and i == 3 else 'okladzina', od=sr, zj=True)
    # korona nad najwyższym piętrem: łagodny pierścień, na nim zawiasy płatków
    I, O = pk(*OTWOR_G), pk(*OKAP_G); m = [O, O + (I - O) * .10, O + (I - O) * .55, I]; S.plat([z_wys(P, z) for P, z in zip(m, (ZO_G - 5, ZO_G - 1.5, ZO_G + 2.6, ZO_G + 1))], 'okladzina', kier=(0, 0, 1), zj=True); S.plat([z_wys(m[0], ZO_G - 5), z_wys(m[2], ZO_G - 1.5), z_wys(I, ZO_G - 2)], 'okladzina-2', kier=(0, 0, -1), zj=True)
    S.plat([z_wys(I, ZO_G - 2), z_wys(I, ZO_G - .4), z_wys(I, ZO_G + 1)], lambda k, j: ('jupiter', 'zloto')[k], do=(0, cy, ZO_G), zj=True)
    N = 12
    # działki: dwanaście białych łusek od ziemi pod koronę, w przerwach między płatkami
    for q in katy_rowne(170, 146, N, 2.3, .5):
        P = na_owalu(170, 146, np.array([q - .01, q, q + .01]), 2.3); b = np.append(jedn(P[2] - P[0]), 0); nn = np.cross(b, (0, 0, 1)); W = []
        for f in np.linspace(0, 1, 11): a = 153 + 49 * f ** 1.5; W.append((np.append(na_owalu(a, a - 24, np.array([q]), 2.3)[0] + (0, cy), .1 + 96 * f), b, jedn(nn + A(0, 0, -.35))))
        platek(S, W, lambda f: 82 * (1 - f ** 2.6) * (.74 + .26 * f) + 1.0, 4.5, tyl='okladzina', wkl=-.06)
    for k, q in enumerate(katy_rowne(*OTWOR_G, N, 2.3)):
        platek(S, platek_dachu(q, cy, otwarcie, 1.6 * (k % 2)), lambda f: float(np.interp(f, (0, .12, .3, .5, .7, .86, .95, 1), (40, 50, 56, 50, 36, 20, 9, .8))), 2.6, tyl='okladzina', wkl=.10)


# ------------------------------------------------------------------------------------------------ kasyna

def kasyno_male(S):
    """„Łodzik” położony na boku: spirala rury widoczna z góry, paszcza to wejście od ulicy, w środku szklane oko."""
    plac(S, 78, 52); G, Rm, k0 = 2.75, 21.5, .455; c = A(-7.0, 4.0, 0); F0 = -.30
    r = lambda a: Rm * G ** (a / (2 * PI)); rs = lambda a: r(a) * k0 * (1 + .16 * np.exp(4 * a)); e = lambda a: A(math.cos(F0 - a), math.sin(F0 - a), 0)
    def prz(a, fi, sk=1.0, dr=0.0):
        q = rs(a) * sk + np.asarray(dr); f = np.radians(fi); return c + (0, 0, rs(a) * .62 + .15) + e(a) * r(a) + e(a) * (q * np.cos(f))[:, None] + A(0, 0, 1) * (q * .92 * np.sin(f))[:, None]
    n = 84; a = np.linspace(-3.5 * PI, 0, n + 1); fi = np.array([-52, -30, -8, 14, 34, 52, 70, 90, 110, 130, 150, 172, 196, 222]); W, Kl = [], []
    for i in range(n):
        da = a[1] - a[0]; prg = i % 12 == 0; zb = i % 2 == 0; hb = .9 if prg else .45
        W += [prz(a[i], fi, 1, hb), prz(a[i] + da * .42, fi, 1, hb), prz(a[i] + da * .46, fi, 1, 0), prz(a[i] + da * .97, fi, 1, 0)]; m = 'zloto' if prg else 'okladzina'; Kl += [m, m, 'okno' if a[i] > -2.6 * PI else 'szklo', m]
    W.append(prz(0, fi, 1, .9)); boki = lambda i, j: Kl[i] if not Kl[i].startswith('ok') or Kl[i] == 'okladzina' or 2 <= j <= 4 or 8 <= j <= 9 else 'okladzina'
    S.plat(np.array(W), boki, od=tuple(c + (0, 0, 2)), gl=True)
    # paszcza: złota warga, ciepłe wnętrze, dywan
    f2 = np.linspace(-48, 228, 25); T = np.cross(e(0), (0, 0, 1)); T = T if T[1] < 0 else -T; L = [prz(0, f2, 1, .9), prz(0, f2, 1.0, 1.5) + T * 1.0, prz(0, f2, .96, .3) + T * 1.6, prz(0, f2, .86) + T * .9]; S.plat(L, lambda i, j: ('okladzina', 'zloto', 'linia-ciepla')[i], kier=tuple(T), gl=True)
    B = prz(-.42, f2, .84); S.plat([L[3], B], 'dywan', do=tuple(c + e(-.2) * r(-.2) + (0, 0, 6)), gl=True); S.lico(B, 'szklo-hali', kier=tuple(T))
    # oko
    S.obrotowa(c[0], c[1], [(3.6, 9.2, 'zloto'), (3.4, 11.4, 'szklo-hali'), (2.2, 13.0, 'szklo-hali'), (0, 13.6)], 16)
    p = c + e(0) * r(0); kd = [p + T * 2, p + T * 15]; S.listwa(np.array([(*q[:2], .15) for q in kd]), 6.0, .12, 'dywan')


def lisc(S, k, H, zh, ile):
    """Liść wachlarza: piętra poziome między białymi kantami, górna trzecia część gładka."""
    sk = H / 118.0; TW, WW = (0, .15, .32, .5, .7, .86, 1), np.array((3.4, 8.6, 11.0, 9.4, 7.0, 4.4, .5)) * sk; L = (H - zh) - 5.4 * abs(k) ** 1.45 * sk; v = np.linspace(0, 1, 60); th = math.radians(k * 8.2) + math.radians(k * 4.0) * v ** 1.6; d = 5.0 + (L - 5) * v; w = np.interp(v, TW, WW)
    cx, cz = d * np.sin(th), zh + d * np.cos(th); cy = -1.2 - (-1.9 * abs(k)) - 4.5 * v ** 2.2; E_ = []
    for s in (-1, 1): E_.append((cx + s * w / 2 * np.cos(th), cy, np.maximum.accumulate(cz - s * w / 2 * np.sin(th))))
    zt = cz[-1]
    def rz(z, dy=0.0):
        P = [A(*(float(np.interp(z, e[2], e[i])) for i in (0, 1)), z) for e in E_]; vm = float(np.interp(z, cz, v)); b = 1.5 * math.sin(PI * vm) ** .7; n = 5; u = np.linspace(0, 1, n); q = np.array([P[0] + (P[1] - P[0]) * a for a in u]); q[:, 1] += -b * (1 - (2 * u - 1) ** 2) + dy; return q, 3.4 - 2.6 * vm
    z = zh + 5; h = 3.7
    while z < zh + (zt - zh) * .62:
        a, _ = rz(z); b, _ = rz(z + 1.15); c, _ = rz(z + 1.15, .5); d_, _ = rz(z + h, .5); e_, _ = rz(z + h); S.plat([a, b], 'okladzina', kier=(0, -1, 0)); S.plat([b, c], 'okladzina', kier=(0, 0, 1)); S.plat([c, d_], 'okno', kier=(0, -1, 0), tafle=True); z += h
    zs = np.linspace(z, zt - .3, 7); S.plat([rz(q)[0] for q in zs], 'okladzina', kier=(0, -1, 0))
    zs = np.linspace(zh, zt - .3, 14); F = [rz(q) for q in zs]; T = [q + (0, g, 0) for q, g in F]; S.plat(T, 'okladzina', kier=(0, 1, 0))
    for i, s in ((0, -1), (-1, 1)):
        Pr, Ty = np.array([q[i] for q, _ in F]), np.array([q[i] for q in T]); S.plat([Pr + (s * .1, -.9, 0), Pr + (s * .1, .3, 0)], 'linia-ciepla' if s else 'okladzina', kier=(s, 0, 0)); S.plat([Pr + (s * .1, .3, 0), Ty], 'okladzina', kier=(s, 0, 0)); S.plat([Pr + (s * .1, -.9, 0), Pr + (-s * .5, -.9, 0)], 'zloto', kier=(0, -1, 0))
    S.plat([rz(zh)[0], rz(zh + 5)[0]], 'zloto', kier=(0, -1, 0))


def kasyno_duze(S):
    plac(S, 104, 104); cy = 14.0; sr = (0, cy, 0); el = lambda a, b, n=48: owal(a, b, n, 2.5, 0, cy)
    for a, b, z0, h in ((46, 33, .15, 6.4), (41, 28.5, 6.55, 6.0), (30, 20, 12.55, 5.6)):
        P = el(a, b); W = odsun(P, -2.6); S.plat([z_wys(W, z0), z_wys(W, z0 + h - 2.4)], 'szklo-hali', od=sr, zj=True, tafle=True); S.plat([z_wys(W, z0 + h - 2.4), z_wys(P, z0 + h - 1.9), z_wys(odsun(P, .3), z0 + h - .2), z_wys(P, z0 + h + .9), z_wys(odsun(P, -.5), z0 + h + .9), z_wys(odsun(P, -.5), z0 + h)], lambda i, j: ('linia-ciepla', 'okladzina', 'okladzina', 'okladzina', 'okladzina')[i], od=sr, zj=True); S.lico(z_wys(odsun(P, -.5), z0 + h), 'dach', kier=(0, 0, 1))
    zh = 18.2; S.obrotowa(0, cy, [(9.0, zh, 'zloto'), (9.6, zh + 1.2, 'linia-ciepla'), (9.6, zh + 1.7, 'szklo-hali'), (7.4, zh + 6.0, 'zloto'), (6.6, zh + 7.2, 'okladzina'), (0, zh + 7.6)], 24)
    with S.wstaw((0, cy, 0)):
        for k in (-3, 3, -2, 2, -1, 1, 0): lisc(S, k, 118.0, zh + 1.0, 7)
    # portal: łuk z ekranem i schody
    u = np.linspace(0, PI, 21); lk = lambda a, b, y: np.stack([a * np.cos(u), np.full(21, float(y)), .15 + b * np.sin(u)], 1); y0 = cy - 34.5
    S.plat([lk(9, 10.5, y0), lk(9.8, 11.4, y0 - .4), lk(11.6, 13.2, y0 - .4), lk(12.4, 14, y0)], lambda i, j: ('linia-ciepla', 'okladzina', 'zloto')[i], kier=(0, -1, 0)); S.plat([lk(12.4, 14, y0), lk(12.4, 14, y0 + 8)], 'okladzina', od=(0, y0 + 4, 3)); S.lico(lk(9, 10.5, y0 + .6), 'szklo-hali', kier=(0, -1, 0))
    S.listwa(np.array([(0, y0 - 1, .15), (0, y0 - 15, .15)]), 7, .14, 'dywan'); S.obrotowa(0, -39, [(7.0, .15, 'okladzina'), (7.0, .9, 'okladzina'), (6.3, .9, 'woda'), (0, .8)], 28); S.plat([z_wys(owal(12, 8.6, 40, 2, 0, -39), .22), z_wys(owal(17.5, 13, 40, 2, 0, -39), .22)], 'rama', kier=(0, 0, 1), zj=True, gl=False)


# ------------------------------------------------------------------------------------------------ hotele

def ladowisko(S, x, y, z, r, mat='okladzina'):
    S.obrotowa(x, y, [(r * .45, z - 1.6, mat), (r, z - .5, mat), (r, z, mat), (0, z)], 28); S.obrotowa(x, y, [(r * .98, z + .06, 'rama'), (0, z + .06)], 28)
    for a, b in ((r * .82, r * .90), (r * .40, r * .46)): S.plat([z_wys(owal(a, a, 28, 2, x, y), z + .1), z_wys(owal(b, b, 28, 2, x, y), z + .1)], 'linia-turkus', kier=(0, 0, 1), zj=True, gl=False)


def hotel_tani(S):
    plac(S, 52, 52); nk, np_ = 7, 8; w, h, gl = 4.6, 3.5, 6.2; x0 = -nk * w / 2; z0 = 4.6; yk = 5.0
    S.skrzynka(x0 - .4, x0 + nk * w + 5.4, yk - 2.2, yk + 2.2, .15, z0 + np_ * h + 1.4, 'rama', gora='dach')
    for s in (-1, 1):
        for i in range(nk):
            for j in range(np_):
                cx, cz = x0 + (i + .5) * w, z0 + (j + .5) * h; wys = gl + (.9 if (i + j) % 2 else 0); P = zaokr(-w / 2 + .14, w / 2 - .14, -h / 2 + .12, h / 2 - .12, .95, 3); y0, y1 = yk + s * 2.2, yk + s * (2.2 + wys); K = [np.array([(cx + p[0] * f, y, cz + p[1] * f) for p in P]) for f, y in ((1, y0), (1, y1 - s * .7), (.86, y1), (.70, y1), (.66, y1 - s * .35))]
                S.plat(K, lambda a, b: ('okladzina', 'okladzina', 'okladzina', 'zloto')[a], od=(cx, y0, cz), zj=True, gl=True); S.lico(K[-1], 'okno', kier=(0, s, 0))
    # wieża schodów ze świetlną wstęgą, dach z lądowiskiem, parter
    xw = x0 + nk * w + 2.6; S.bryla(zaokr(xw - 2.6, xw + 2.6, yk - 4.6, yk + 4.6, 2.2), .15, z0 + np_ * h + 5.4, 'okladzina', gora='dach', gl=True); S.belka((xw + 2.66, yk, 2), (xw + 2.66, yk, z0 + np_ * h + 4.4), .7, .2, 'linia-turkus'); S.belka((xw, yk - 4.66, 2), (xw, yk - 4.66, z0 + np_ * h + 4.4), .7, .2, 'linia-turkus')
    ladowisko(S, x0 + 8.0, yk, z0 + np_ * h + 3.0, 6.2); P = zaokr(x0 - 1.5, xw + 2.2, yk - 10.2, yk + 9.2, 3); S.plat([z_wys(odsun(P, -2.2), .15), z_wys(odsun(P, -2.2), 3.6)], 'szklo-hali', od=(0, yk, 0), zj=True, tafle=True); S.bryla(P, 3.6, 4.5, 'okladzina', gora='dach', dol='okladzina-2')
    S.bryla(zaokr(-9, 5, yk - 19, yk - 9.6, 2.5), 3.9, 4.5, 'okladzina', gora='okladzina', dol='linia-ciepla')
    for x in (-7.6, 3.6): S.rura([(x, yk - 17.4, .1), (x, yk - 17.4, 4)], .28, 'zloto', 6)


def hotel_miejski(S):
    plac(S, 78, 78); cx, cy = 3.0, 12.0; n = 40; t = np.linspace(0, 2 * PI, n, endpoint=False)
    P = zaokr(-31, 33, -10, 33, 9, 5); pasma(S, P, .15, 2, 5.2, 1.1, 1.6, okno='szklo-hali'); S.lico(z_wys(P, 10.55), 'dach', kier=(0, 0, 1))
    N, h = 19, 3.7; K = []
    for i in range(N + 1):
        f = i / N; kt = math.radians(-22 + 62 * f ** 1.1); r = 1 + .10 * math.sin(PI * f) - .16 * f; q = np.stack([17.5 * r * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .82 * (1 + .07 * np.sin(3 * t + 4 * f)), 11.5 * r * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .82 * (1 + .07 * np.cos(2 * t - 3 * f))], 1); c, s = math.cos(kt), math.sin(kt); K.append(q @ np.array([[c, s], [-s, c]]) + (cx, cy))
    z = 10.6; sr = (cx, cy, 0)
    for i in range(N):
        A0, W = K[i], odsun(K[i], -1.5); S.plat([z_wys(odsun(A0, -.25), z), z_wys(A0, z + .25), z_wys(A0, z + 1.25), z_wys(odsun(A0, -.3), z + 1.25)], 'okladzina', od=sr, zj=True); S.plat([z_wys(odsun(A0, -.3), z + 1.1), z_wys(W, z + 1.1)], 'drewno', kier=(0, 0, 1), zj=True, gl=False); S.plat([z_wys(W, z + .4), z_wys(W, z + h)], 'okno', od=sr, zj=True, tafle=True); S.plat([z_wys(W, z + h), z_wys(odsun(K[i + 1], -.25), z + h)], 'okladzina-2', kier=(0, 0, -1), zj=True, gl=False); z += h
    A0 = K[N]; S.plat([z_wys(odsun(A0, -.3), z), z_wys(A0, z + .3), z_wys(A0, z + 1.7), z_wys(odsun(A0, -.5), z + 1.7), z_wys(odsun(A0, -.5), z + .5)], lambda i, j: 'linia-ciepla' if i == 1 and False else 'okladzina', od=sr, zj=True); S.lico(z_wys(odsun(A0, -.5), z + .5), 'drewno', kier=(0, 0, 1))
    S.bryla(owal(6.5, 3.2, 24, 2.4, cx - 3, cy + 2), z + .5, z + 1.0, 'okladzina', gora='woda'); ladowisko(S, cx + 12.5, cy - 8.5, z + 5.2, 7.2); S.rura([(cx + 5, cy - 2, z), (cx + 12, cy - 8, z + 4.2)], (1.3, 2.4), 'okladzina', 8)
    # podjazd z daszkiem jak liść
    Q = np.array([(x, -10 - 13 * math.sin((x + 20) / 34 * PI) ** .8 if -20 < x < 14 else -10) for x in np.linspace(-20, 14, 17)]); W = np.stack([Q[:, 0], np.full(17, -9.5)], 1); zq = 7.6 + .9 * np.sin((Q[:, 0] + 20) / 34 * PI); S.plat([z_wys(W, 6.6), z_wys(Q, zq)], 'okladzina', kier=(0, 0, 1)); S.plat([z_wys(W, 6.0), z_wys(Q, zq - .5)], 'linia-ciepla', kier=(0, 0, -1)); S.plat([z_wys(Q, zq - .5), z_wys(Q, zq)], 'zloto', kier=(0, -1, 0))
    S.plat([z_wys(owal(10, 5.5, 32, 2, -3, -22), .22), z_wys(owal(16, 11, 32, 2, -3, -22), .22)], 'rama', kier=(0, 0, 1), zj=True, gl=False)


def zagiel(S, k, z0, z1, szer, maszt, wyb, h=3.9):
    """Żagiel: k = −1 grot (na lewo od masztu), +1 fok; piętra tarasów od frontu, gładki tył z żebrami."""
    V = lambda z: (z - z0) / (z1 - z0); W = lambda z: float(np.interp(V(z), *szer)); u = np.linspace(0, 1, 13)
    def lico(z, d=0.0):
        mx, my = maszt(z); w = W(z); x = mx + k * (2.2 + w * u); y = my - wyb * (1 - V(z)) ** .5 * min(1, w / 22) * np.sin(PI * u ** .85) + (3.0 if k < 0 else 5.0) * u - d; return np.stack([x, y, np.full(13, z)], 1)
    gr = lambda z: 1.6 + (4.8 - 3.2 * V(z)) * np.sin(PI * u) ** .6 * min(1, W(z) / 14); ile = int((z1 - z0) / h * .93)
    for i in range(ile):
        z = z0 + i * h; pol = i % 5 == 4; d = .5 + (1.5 if pol else .5) * np.sin(PI * u) ** .7; a, b, c = lico(z), lico(z + 1.1), lico(z + h - .35); a[:, 1] -= d; b[:, 1] -= d; e = lico(z + h - .35); e[:, 1] -= d * .3
        S.plat([a, b], 'okladzina', kier=(0, -1, 0)); S.plat([b, lico(z + 1.1)], 'drewno' if pol else 'okladzina', kier=(0, 0, 1), gl=False); S.plat([lico(z + .2), c], 'szklo-hali' if pol else 'okno', kier=(0, -1, 0), tafle=True); f = lico(z + h); f[:, 1] -= d; S.plat([c, f], 'okladzina-2', kier=(0, 0, -1), gl=False)
    zs = np.linspace(z0 + ile * h, z1, 6); S.plat([lico(z, .5) for z in zs], 'okladzina', kier=(0, -1, 0)); zs = np.linspace(z0, z1, 22); T = np.array([lico(z) + np.stack([0 * u, gr(z), 0 * u], 1) for z in zs]); S.plat(T, lambda i, j: 'okno' if j in (3, 8) and i % 2 and i < 17 else 'okladzina', kier=(0, 1, 0))
    for j, m in ((0, 'linia-ciepla'), (-1, 'okladzina')): F = np.array([lico(z, 1.0)[j] for z in zs]); S.plat([F, T[:, j]], m, kier=(-k if j == 0 else k, 0, 0))
    S.lico(np.vstack([lico(z0), T[0][::-1]]), 'okladzina-2', kier=(0, 0, -1))


def hotel_luksusowy(S):
    plac(S, 104, 104); H = 168.0; cy = 10.0
    def maszt(z): t = z / H; return 11 - 27 * t ** 1.7, cy + 5 - 10 * t ** 1.5
    for P, z0, h in ((owal(45, 31, 48, 2.6, 0, cy), .15, 6.0), (owal(37, 25, 48, 2.6, -2, cy + 2), 6.15, 5.4)):
        pasma(S, P, z0, 1, h, 1.0, 1.8, okno='szklo-hali', nadp=.9); S.lico(z_wys(odsun(P, -.4), z0 + h), 'drewno', kier=(0, 0, 1))
    zagiel(S, -1, 11.6, H * .965, ((0, .06, .2, .5, .8, 1), (38, 42, 39, 27, 12.5, 1.6)), maszt, 12); zagiel(S, 1, 17, H * .70, ((0, .09, .22, .42, .72, 1), (13, 24, 31, 27, 14.5, 1.5)), lambda z: (maszt(z)[0] + 3.2 + 3 * (1 - z / (H * .7)), maszt(z)[1]), 9)
    z = np.linspace(8, H, 24); mx, my = maszt(z); S.rura(np.stack([mx + 1.4, my - 1.4, z], 1), np.interp(z / H, (0, .5, 1), (2.0, 1.4, .35)), 'okladzina', 8, (False, True)); S.rura(np.stack([mx + 1.4, my - 1.4 - np.interp(z / H, (0, .5, 1), (2.0, 1.4, .35)), z], 1), .22, 'linia-ciepla', 4)
    for f in (.24, .42, .58): z = H * f; mx, my = maszt(z); S.skrzynka(mx - 3, mx + 8 , my - 6, my + 3, z, z + 1.4, 'okladzina', gora='drewno', dol='linia-ciepla')
    S.bryla(owal(15, 4.6, 36, 2.2, -17, cy - 20.5), 11.6, 12.1, 'okladzina', gora='woda'); S.bryla(owal(10, 4.0, 30, 2.2, 25, cy - 17.5), 11.6, 12.1, 'okladzina', gora='woda')
    ladowisko(S, 38, cy + 14, 28, 8.5); S.rura([(38, cy + 14, 6), (38, cy + 14, 26.5)], (1.6, 2.8), 'okladzina', 10)
    # podjazd
    S.plat([z_wys(owal(13, 7, 36, 2, 0, -36), .22), z_wys(owal(19.5, 12.5, 36, 2, 0, -36), .22)], 'rama', kier=(0, 0, 1), zj=True, gl=False); S.obrotowa(0, -36, [(7, .15, 'okladzina'), (7, 1, 'okladzina'), (6.4, 1, 'woda'), (0, .9)], 28)
    x = np.linspace(-15, 15, 15); y = cy - 31 - 9 * np.cos(x / 15 * PI / 2); zq = 5.6 + 2.6 * np.cos(x / 15 * PI / 2); Q = np.stack([x, y], 1); W = np.stack([x, np.full(15, cy - 28.0)], 1); S.plat([z_wys(W, 6.2), z_wys(Q, zq)], 'okladzina', kier=(0, 0, 1)); S.plat([z_wys(W, 5.6), z_wys(Q, zq - .4)], 'linia-ciepla', kier=(0, 0, -1)); S.plat([z_wys(Q, zq - .4), z_wys(Q, zq)], 'zloto', kier=(0, -1, 0))


BRYLY = {'stadion-galaktyczny': stadion_galaktyczny, 'stadion-duzy': stadion_duzy, 'stadion-maly': stadion_maly, 'kasyno-duze': kasyno_duze, 'kasyno-male': kasyno_male,
         'hotel-luksusowy': hotel_luksusowy, 'hotel-miejski': hotel_miejski, 'hotel-tani': hotel_tani}
