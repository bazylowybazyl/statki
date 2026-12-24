# HOTEL „GROT I FOK” — ikona nad laguną, na własnej wysepce. Jeden gest: dwa żagle na wspólnym wygiętym maszcie, a między nimi pusta
# szczelina nieba, którą przecinają tylko trzy mostki z basenami. Żagle są wybrzuszone ku wodzie i tam mają warstwy tarasów; z tyłu gładka
# porcelana z żebrami. Fok wisi 74 m nad wodą i sięga poza wysepkę: pod nim jest przystań i przepływają jachty.
# Linie gestu: krawędzie szczeliny i maszt. Pokrewny Perle (dwa ciała i pustka), nie pojedynczemu żaglowi z Dubaju.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K, plat

OPIS = dict(nazwa='Hotel „Grot i Fok”', zespol='hotele', rola='dominanta', teren='woda', przod=170.0, promien=430.0, odmiany=1, budzet=60000)
pi = math.pi


class Zagiel:
    """Żagiel: kier −1 grot (ku −X), +1 fok (ku +X). u — od masztu (0) do wolnego brzegu (1), z — wysokość."""
    def __init__(self, kier, HH, z0, z1):
        self.k, self.HH, self.z0, self.z1 = kier, HH, z0, z1
        self.sz = (lambda V: R.wart((0, .06, .2, .5, .8, 1), (296, 336, 304, 205, 92, 13), V)) if kier < 0 else (lambda V: R.wart((0, .09, .22, .42, .72, 1), (104, 190, 250, 214, 112, 11), V))

    def V(self, z): return np.clip((np.asarray(z, float) - self.z0) / (self.z1 - self.z0), 0, 1)
    def maszt(self, z): t = np.asarray(z, float) / self.HH; return 70 - 190 * t ** 1.7, -36 + 70 * t ** 1.5
    def W(self, z): return self.sz(self.V(z)) * 1.0

    def lico(self, z, u):
        """Lico szkła od strony wody."""
        V = self.V(z); mx, my = self.maszt(z); W = self.W(z); u = np.asarray(u, float); x0 = mx - 20 if self.k < 0 else mx + 24 + 22 * (1 - V)
        A = (104 if self.k < 0 else 76) * (1 - V) ** .55 * np.clip(W / 250, .2, 1) ** .5; y = my + (0 if self.k < 0 else 20) + A * np.sin(pi * u ** .85) + (-34 if self.k < 0 else 52) * u * (1 - .6 * V)
        return np.stack([x0 + self.k * W * u, y + 0 * u], -1)

    def gr(self, z, u): V = self.V(z); return 9 + (36 - 24 * V) * np.sin(pi * np.asarray(u, float)) ** .6 * np.clip(self.W(z) / 140, .15, 1)
    def tyl(self, z, u): P = self.lico(z, u); P[..., 1] -= self.gr(z, u); return P


def zagiel(Zg, ziarno, nseg, zebra):
    g = E.los(ziarno); ile = round((Zg.z1 - Zg.z0) / E.WARSTWA); h = (Zg.z1 - Zg.z0) / ile; k = Zg.k; zk = Zg.z1
    for i in range(ile):
        z = Zg.z0 + i * h; zm = z + h / 2; W = float(Zg.W(zm))
        if W < 34: zk = z; break
        ue = 3.2 / W; ns = max(4, int(round(nseg * min(1, W / 230) ** .7))); us = np.linspace(ue, 1 - ue, ns + 1); P = Zg.lico(zm, us); P = P if k < 0 else P[::-1]; uu = us if k < 0 else us[::-1]; polka = i % 5 == 4
        w = 4.6 + ((5.6 if polka else .9) * np.sin(pi * uu) ** .7)
        kr, z1 = H.warstwa(P, z, h, wysun=w, cof=2.6, zamk=False, swiatlo=E.CIEPLA if polka else E.CICHA, szklo=.50 if polka else .58, lekka=z > 330, okna=E.SALA2 if polka else E.SZKLO if i % 3 == 0 else E.SZKLO_C)      # nocą świeci kształt: półki i co trzecia warstwa pokoi, reszta to ciemne szkło
        if polka and W > 90:                                                     # półka: ogrody i co druga z basenem na wybrzuszeniu
            a, b = int(ns * .30), int(math.ceil(ns * .70)); zew, wew = E.odsun(P, w - 1.5)[a:b + 1], E.odsun(P, 1.1)[a:b + 1]
            if (i // 5) % 2 == 0: E.basen(H.pas(zew, wew), z1, 1.0, przelew=(0, 1)); q = (zew + wew) / 2
            else: E.ogrod(H.pas(zew, wew), z1, ziarno + i, 7.5, (6, 11))
            for c0, c1 in ((1, a), (b, ns - 1)):
                if c1 - c0 >= 1: E.ogrod(H.pas(E.odsun(P, w - 1.5)[c0:c1 + 1], E.odsun(P, 1.1)[c0:c1 + 1]), z1, ziarno + i * 3 + c0, 7.0, (5, 10)); E.zwisy(kr[c0:c1 + 1], z1, (6, 15), 12, .8)
            q = E.odsun(P, 2.2)[1:-1]; E.ludzie(np.column_stack([q[g.integers(0, len(q), 10)] + g.uniform(-3, 3, (10, 2)) * (1, .3), np.full(10, z1)]), i)
        elif z < 620:
            if i + 1 < ile: H.scianki(E.odsun(P, .2), z1, h * .58, 3.3, 9.0 if z < 330 else 13.5)
            if z < 330:
                q = E.odsun(P, 2.6)[1:-1]; j = g.integers(0, len(q), 5); E.ludzie(np.column_stack([q[j] + g.uniform(-4, 4, (5, 2)) * (1, .2), np.full(5, z1)]), i + 40)
                if i % 3 == 0: c = E.odsun(P, 3.0)[len(P) // 2 + (1 if i % 2 else -1)]; H.wanna(*c, z1, 1.9, 6)
    # tył: gładka porcelana, żebra zbiegające się ku czubkowi, szczeliny okien
    nu, nv = 13, 42; zs = Zg.z0 + (Zg.z1 - Zg.z0) * np.linspace(0, 1, nv) ** .95; u = np.linspace(0, 1, nu); S = np.stack([np.column_stack([Zg.tyl(z, u), np.full(nu, z)]) for z in zs], 1); n = E.normalne_siatki(S)
    if n[..., 1].sum() > 0: n = -n
    plat(S, E.MUSZLA, (0, -1, 0), 40); E.zebra_platka(S, n, zebra, (6.5, 5.0), E.BIEL, .03, .93, 2)                      # tył: kilka długich szczelin okien zamiast mozaiki
    if k < 0: H.pas_na_platku(S, n, (zebra // 2 + 1) / zebra * (nu - 1), .035, .87, 11.0, E.SALA, 1.2, E.ZLOTO)                                    # i jedno jasne atrium na całą wysokość grota
    # kanty: od szczeliny linia gestu, wolny brzeg biały
    F = lambda z, uu, d=0.0: np.array((*Zg.lico(z, np.array([uu]))[0], z)) + (0, d, 0); T_ = lambda z, uu: np.array((*Zg.tyl(z, np.array([uu]))[0], z))
    zz = Zg.z0 + (zk - Zg.z0) * np.linspace(0, 1, 34); ue = lambda z: 3.4 / float(Zg.W(z))
    lu = np.stack([np.stack([F(z, ue(z), 6.2), F(z, 0, 6.2), F(z, 0, 4.0), F(z, 0, 4.0) * .22 + T_(z, 0) * .78, T_(z, 0)], 0) for z in zz], 1)
    for a, m in enumerate((E.BIEL, E.BIEL, E.CIEPLA, E.ZLOTO)): plat(lu[a:a + 2], m, (0, 1, 0) if a == 0 else (-k, 0, 0), 20)
    le = np.stack([np.stack([F(z, 1 - ue(z), 6.2), F(z, 1, 6.2), F(z, 1, 2.0) * .5 + T_(z, 1) * .5, T_(z, 1)], 0) for z in zz], 1)
    for a, m in enumerate((E.BIEL, E.BIEL, E.CIEPLA)): plat(le[a:a + 2], m, (0, 1, 0) if a == 0 else (k, 0, 0), 20)
    # czubek: gładki, bez warstw
    zt = np.linspace(zk, Zg.z1 + 6, 7); ut = np.linspace(0, 1, 5); C = np.stack([np.column_stack([Zg.lico(min(z, Zg.z1), ut) * (1 - .0) + (0, 6.2 * (1 - (z - zk) / (Zg.z1 + 6 - zk)) ** .5), np.full(5, z)]) for z in zt], 1); Cb = np.stack([np.column_stack([Zg.tyl(min(z, Zg.z1), ut), np.full(5, z)]) for z in zt], 1)
    sr = (C[:, -1] + Cb[:, -1]).mean(0) / 2; C[:, -1] = sr + (C[:, -1] - sr) * .25; Cb[:, -1] = sr + (Cb[:, -1] - sr) * .25; plat(C, E.MUSZLA, (0, 1, 0), 40); plat(Cb[:, -2:], E.MUSZLA, (0, -1, 0), 40)
    for e, kk in ((0, -k), (-1, k)): plat(np.stack([C[e], Cb[e]], 0), E.CIEPLA if e == 0 else E.BIEL, (kk, 0, 0), 20)
    plat(np.stack([C[:, -1], Cb[:, -1]], 1), E.BIEL, (0, 0, 1), 20); E.czworokaty([[C[0, 0], C[-1, 0], C[-1, 0] + (0, -6.2, 0), C[0, 0] + (0, -6.2, 0)]], E.POSADZKA, (0, 0, 1))
    return ile, h


def spod(Zg):
    """Spód foka: z wody i z jachtów patrzy się na niego od dołu. Ciemny strop z trzema liniami światła."""
    u = np.linspace(0, 1, 9); z = Zg.z0; A, B_ = Zg.lico(z + 7, u) + (0, 5.5), Zg.tyl(z + 7, u); E.pokrywa(H.pas(A, B_), z, E.SPOD, True)
    for t in (.25, .5, .75): q = A * (1 - t) + B_ * t; E.czworokaty([[(*q[j], z - .15), (*q[j + 1], z - .15), (*(q[j + 1] - (0, 1.6)), z - .15), (*(q[j] - (0, 1.6)), z - .15)] for j in range(8)], E.CIEPLA, (0, 0, -1))
    E.profil((A if Zg.k < 0 else A[::-1]), [(.3, z - 1.0, E.BIEL), (.3, z + 1.0, None)], False)


def maszt(Zg, HH):
    s = np.linspace(0, 1.0, 30); z = HH * s; mx, my = Zg.maszt(z); r = R.wart((0, .5, 1.0), (13.5, 9.5, 2.2), s); R.rura(np.stack([mx, my - 8, z], 1), r, E.BIEL, 8, (False, True))
    for zn in (1, -1):                                                           # linia gestu na maszcie: od wody i od miasta
        a = np.stack([mx - r * .42, my - 8 + zn * r * .955, z], 1); b = np.stack([mx + r * .42, my - 8 + zn * r * .955, z], 1); plat(np.stack([a, b], 0), E.CIEPLA, (0, zn, 0), 20)


def mostki(G, F, HH, poziomy, ziarno=3):
    """Trzy mostki przez szczelinę: pokład, basen przelewowy od wody, palmy; środkowy ma szklany ogród zimowy."""
    for j, z in enumerate(poziomy):
        mx, my = G.maszt(z); xa = float(G.lico(z, [0.0])[0][0]) - 4; xb = float(F.lico(z, [0.0])[0][0]) + 4; sz = j < 2; y0, y1 = float(my) - 26, float(my) + (48 if sz else 20); nos = 9; xc = (xa + xb) / 2; m_ = float(my)      # dwa dolne mostki to szerokie tarasy widokowe
        P = np.array([(xa, y0), (xb, y0), (xb, y1), ((xa + xb) / 2 + 9, y1 + nos), ((xa + xb) / 2 - 9, y1 + nos), (xa, y1)])
        if sz: P = np.array([(xa, y0), (xb, y0), (xb, m_ + 26), (xb + 18, m_ + 50), (xc + 13, m_ + 86), (xc - 13, m_ + 86), (xa - 18, m_ + 50), (xa, m_ + 26)])      # język tarasu wychodzi przed żagle
        E.profil(P, [(-3.5, z - 8, E.SPOD), (0, z - 6.5, E.CIEPLA), (.9, z - 5.6, E.BIEL), (.9, z + 1.25, E.BIEL), (0, z + 1.25, E.BIEL), (0, z, None)], True); E.pokrywa(E.odsun(P, -3.5, True), z - 8, E.SPOD, True); E.pokrywa(P, z + .03, E.DREWNO)
        bas = np.array([(xa + 5, float(my) + 9), (xb - 5, float(my) + 9), (xb - 5, y1 - 1.5), ((xa + xb) / 2 + 9, y1 + nos - 1.5), ((xa + xb) / 2 - 9, y1 + nos - 1.5), (xa + 5, y1 - 1.5)])
        if sz: bas = np.array([(xa + 5, m_ + 12), (xb - 5, m_ + 12), (xb - 5, m_ + 27), (xb + 13, m_ + 50), (xc + 10, m_ + 82.5), (xc - 10, m_ + 82.5), (xa - 13, m_ + 50), (xa + 5, m_ + 27)])
        E.basen(bas, z + .03, 1.2, przelew=(0, 1))
        E.czworokaty([[(xa + 3, y, z - 8.1), (xb - 3, y, z - 8.1), (xb - 3, y + 2.2, z - 8.1), (xa + 3, y + 2.2, z - 8.1)] for y in np.linspace(y0 + 6, y1 - 6, 4 if sz else 2)], E.CIEPLA, (0, 0, -1))      # ciepłe światło od spodu
        if sz:
            for x0, x1 in ((xa + 1.5, xa + 11), (xb - 11, xb - 1.5)): og = np.array([(x0, float(my) - 14), (x1, float(my) - 14), (x1, float(my) + 6.5), (x0, float(my) + 6.5)]); E.ogrod(og, z + .05, j * 7 + int(x0), 5.5, (6, 11)); E.zwisy(np.array([(xa if x0 < xa + 5 else xb, float(my) + 6), (xa if x0 < xa + 5 else xb, float(my) - 14)])[::(1 if x0 < xa + 5 else -1)], z, (6, 13), 7, .9)
        q = np.array([(x, float(my) + 5.5) for x in np.linspace(xa + 6, xb - 6, 7) if abs(x - float(mx)) > 15]); E.lezaki(np.column_stack([q, np.full(len(q), z + .1)]), 1.57); E.parasole(np.column_stack([q[::2], np.full(len(q[::2]), z + .1)]), 2.5, 2.7, (0, 2), j)
        E.palma_w_donicy([(x, y0 + 3, z) for x in (xa + 5, xb - 5)], (8, 12), j + ziarno, 1.6); H.zycie(np.array([(xa + 3, y0 + 2), (xb - 3, y0 + 2), (xb - 3, float(my) + 7), (xa + 3, float(my) + 7)]), z + .1, 24, j + ziarno, .5)
        if j == 1:                                                               # ogród zimowy: jedyna prawdziwa szyba
            m, kk = 10, 5; a = np.linspace(0, pi, m + 1); xs = np.linspace(xa + 3, xb - 3, kk); S = np.stack([np.stack([np.full(m + 1, x), y0 + 11 + 10.5 * np.cos(a), z + 10.5 * np.sin(a) * (1 + .25 * math.sin(pi * i / (kk - 1)))], 1) for i, x in enumerate(xs)], 0)
            R.siec(S, K(E.w.galeria), kat=1.0, odwroc=True); [R.rura(S[i], .4, E.ZLOTO, 4, (False, False)) for i in range(kk)]; E.lampion(((xa + xb) / 2 + 12, y0 + 11, z + 6), 2.2)


def wyspa(teren, G, F):
    """Wysepka: plaża, dwa płaty cokołu z ogrodem, portal od wody, taras z basenem, przystań pod fokiem."""
    woda = teren == 'woda'; cx = -112.0
    if woda:
        W = E.faluj(E.elipsa(292, 168, 48, cx, 14, 2.3), 9, 4, .7); E.profil(W, [(34, -13, E.PIASKOWIEC), (16, E.Z_WODY - .4, E.PIASKOWIEC), (0, .3, E.BIEL), (-.9, .3, None)], True); E.pokrywa(W, .3, E.POSADZKA)
        q = E.punkty_w(H.pas(np.vstack([E.odsun(W, 13, True), E.odsun(W, 13, True)[:1]]), np.vstack([E.odsun(W, 2, True), E.odsun(W, 2, True)[:1]])), 60, 4, 1.0)
        b = np.radians(np.arange(0, 360, 5.0)); q = np.stack([cx + 300 * np.sign(np.cos(b)) * np.abs(np.cos(b)) ** .87, 14 + 176 * np.sign(np.sin(b)) * np.abs(np.sin(b)) ** .87], 1); q = q[(q[:, 1] > 60) | (q[:, 0] < -250)]
        E.parasole(np.column_stack([q, np.full(len(q), -2.6)]), 2.5, 2.6, (0, 1, 2), 2); E.ludzie(np.column_stack([q + (2.5, 1.5), np.full(len(q), -2.6)]), 4)
        a = np.radians(np.arange(8, 360, 9.0)); q = np.stack([cx + 276 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .87, 14 + 152 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .87], 1); E.palmy(np.column_stack([q, np.full(len(q), .3)]), (10, 16), 6, .5)
    P1, P2 = E.faluj(E.elipsa(232, 118, 44, cx, 6, 2.5), 3.5, 6, .3), E.faluj(E.elipsa(206, 98, 40, cx - 6, 2, 2.5), 3.0, 6, 1.4)
    E.warstwa(P1, 0, 20, wysun=6.5, szklo=.64, swiatlo=E.CIEPLA, posadzka=E.POSADZKA); E.warstwa(P2, 20, 22, wysun=6, szklo=.62, swiatlo=E.CIEPLA)
    D = E.odsun(P2, 3.5, True); E.pokrywa(E.odsun(D, -2.5, True), 42.2, E.TRAWA); q = E.punkty_w(D, 260, 9, 5.0); lic = G.lico(49, np.linspace(0, 1, 30)); tl = G.tyl(49, np.linspace(0, 1, 30))
    ok = np.array([not (lic[:, 0].min() - 6 < x < lic[:, 0].max() + 6 and np.interp(x, lic[::-1, 0], tl[::-1, 1]) - 8 < y < np.interp(x, lic[::-1, 0], lic[::-1, 1]) + 12) for x, y in q]) & (np.hypot(q[:, 0] - 70, q[:, 1] + 44) > 26); q = q[ok]
    g = E.los(8); hh = g.uniform(7, 14, len(q)); N.drzewa(q[:, 0], q[:, 1], np.full(len(q), 42.0), hh * .42, hh, g, 'gesta', None, .1, 'oranzeria', .7); E.zwisy(np.vstack([E.odsun(P2, 5.9, True)]), 42, (6, 13), 17, .5)
    # płat z basenem od wody i portal
    A = E.elipsa(86, 44, 36, cx - 84, 122, 2.2, -.16); E.warstwa(A, 0, 12, wysun=4.5, szklo=.6, swiatlo=E.CIEPLA, posadzka=E.DREWNO); E.taras_z_basenem(E.odsun(A, 3.0, True), 12, E.faluj(E.elipsa(54, 18, 30, cx - 86, 130, 2.0, -.16), 4, 3, .6), 12, 16, 46, przelew=(0, 1))
    C = E.elipsa(70, 34, 30, cx + 130, 104, 2.2, .3); E.warstwa(C, 0, 20, wysun=4.5, szklo=.64, swiatlo=E.CIEPLA, posadzka=E.DREWNO); E.taras_z_basenem(E.odsun(C, 3.0, True), 20, E.elipsa(40, 12, 24, cx + 134, 110, 2.2, .3), 14, 12, 34, przelew=(0, 1))
    E.wejscie(cx + 26, 128, 0, 90, 62, 34, 36, jezyk=16); E.palma_w_donicy([(cx + 26 + s * 40, y, .3) for s in (1, -1) for y in (136, 150, 164)], (10, 14), 3)
    H.zycie(np.array([(cx - 4, 128), (cx + 56, 128), (cx + 80, 176), (cx - 30, 176)]), .35, 60, 5, 1.0)
    if woda:
        E.schody(cx - 14, cx + 66, 180, 196, E.Z_WODY - 1, .3, 6); E.pomost([(cx + 26, 192), (cx + 30, 250)], 6.0); E.pomost([(cx - 20, 250), (cx + 80, 250)], 5.0); E.jacht(cx - 8, 268, 46, .1, 3); E.jacht(cx + 62, 270, 58, -.1, 5)
        # przystań pod fokiem: tu przepływają jachty
        E.pomost([(118, 40), (190, 52), (262, 40)], 5.5); E.pomost([(190, 52), (196, 118)], 4.5); E.jacht(232, 84, 64, 1.45, 7); E.jacht(160, 92, 40, 1.7, 9, zagle=True); E.jacht(300, 12, 84, .5, 11)
    # bom i wsporniki foka: bom biegnie pod całą stopą żagla od masztu do rogu, z cokołu podpierają go trzy łuki
    us = np.linspace(0, 1, 8); sr = (F.lico(F.z0, us) + F.tyl(F.z0, us)) / 2; bm = np.vstack([np.array((*G.maszt(F.z0 - 6), F.z0 - 6.0)) + (0, -8, 0), np.column_stack([sr, np.full(8, F.z0 - 5.5)])]); R.rura(bm, np.linspace(7.0, 2.4, 9), E.BIEL, 8, (False, True))
    E.plat(np.stack([bm[1:] + (0, 1.6, -5.2) * np.linspace(1, .4, 8)[:, None], bm[1:] + (0, -1.6, -5.2) * np.linspace(1, .4, 8)[:, None]], 0), E.CIEPLA, (0, 0, -1), 20)
    mx, my = G.maszt(60)
    for u_, r0 in ((.2, 5.5), (.82, 6.5)): f0 = (F.lico(F.z0, np.array([u_]))[0] + F.tyl(F.z0, np.array([u_]))[0]) / 2; R.rura(R.krzywa([(float(mx) + 6, float(my) - 8, 30), (float(mx) + 30 + 60 * u_, float(my) - 4, 50 + 16 * u_), (f0[0], f0[1], F.z0 - 9)], 8), np.linspace(r0, 3.2, 9), E.BIEL, 6, (False, False))
    if woda: E.ogrod(E.faluj(E.elipsa(34, 21, 18, 128, 66, 2.2, .5), 2, 3, .4), .3, 33, 7.0, (8, 14)); q = E.elipsa(42, 28, 9, 128, 66, 2.2, .5); E.palmy(np.column_stack([q, np.full(len(q), .3)]), (10, 15), 12, .4)      # ogród na placu przy przystani
    mx, my = G.maszt(60); f0 = F.lico(F.z0, np.array([.5]))[0]; R.rura(R.krzywa([(float(mx) + 6, float(my) - 8, 30), (float(mx) + 40, float(my), 58), (f0[0], f0[1] - 14, F.z0 - 1)], 8), np.linspace(8, 4, 9), E.BIEL, 6, (False, False))


def geometria(teren='woda', wyn=None, wysokosc=1170.0):
    HH = float(wysokosc); z0 = 42.0; G = Zagiel(-1, HH, z0, z0 + round((HH * .952 - z0) / E.WARSTWA) * E.WARSTWA); F = Zagiel(1, HH, z0 + 28, z0 + 28 + round((HH * .70 - z0 - 28) / E.WARSTWA) * E.WARSTWA)
    zagiel(G, 31, 15, 7); zagiel(F, 47, 12, 5); spod(F); H.zamknij(wyn, 'Grot i Fok · żagle'); maszt(G, HH); mostki(G, F, HH, [z0 + round((HH * f - z0) / E.WARSTWA) * E.WARSTWA for f in (.225, .42, .60)]); H.zamknij(wyn, 'Grot i Fok · maszt i mostki')
    wyspa(teren, G, F); H.zamknij(wyn, 'Grot i Fok · wysepka')
    for x, y, kier in ((-170, -150, (.1, .55, .8)), (190, -120, (-.2, .5, .8))): E.lampa((x, y, 50), kier, 3.0, (70, 24), (1.0, .64, .36))        # tył żagli nie ginie w nocy
    mx, my = G.maszt(HH * .42); E.lampa((float(mx) + 8, float(my) + 6, HH * .42 + 14), (.55, -.1, .8), 3.0, (30, 16), (1.0, .62, .32)); E.lampa((150, 60, 8), (0, 0, 1), 1.6, (60, 30), (1.0, .66, .40))


def zbuduj(teren='woda', wysokosc=1170.0):
    wyn = []; geometria(teren, wyn, wysokosc); return wyn + E.zamknij_ekrany()
