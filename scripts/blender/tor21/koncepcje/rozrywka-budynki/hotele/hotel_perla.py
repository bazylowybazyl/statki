# HOTEL „PERŁA” — budynek wzorcowy miasta rozrywki: na nim widać cały styl i użycie `elementy`.
# Jeden gest: dwa płatki muszli, wyższy zachodzi za niższy, rozchylone ku lagunie. W rozchyleniu tarasy z ogrodami i basenami, nad nimi pusta sala
# pod muszlą, a w niej perła — szklana sala balowa. Z tyłu same żebra i szczeliny okien, pod bulwarem korzeń w dolnym mieście.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, V3

OPIS = dict(nazwa='Hotel „Perła”', zespol='hotele', rola='dominanta', teren='taras', przod=240.0, promien=330.0, odmiany=1, budzet=60000)

T = (0, .12, .30, .45, .62, .78, .90, .97, 1.0)
PROMIEN = (.56, .72, .92, 1.0, .965, .80, .52, .24, .045)            # pąk: najszerszy w 45% wysokości, zamknięty w czubek
ROZWARCIE = (40, 50, 60, 63, 60, 50, 33, 17, 6)                       # pół otwarcia ku wodzie [°]
RX, RY = 152.0, 126.0
Z_COKOLU = 56.0


class Bryla:
    def __init__(self, wysokosc):
        self.HA, self.HB = wysokosc, wysokosc * .80; self.z_sali = Z_COKOLU + round((wysokosc * .575 - Z_COKOLU) / E.WARSTWA) * E.WARSTWA

    def os(self, t, strona): t = np.asarray(t, float); return strona * -34 * t ** 2.2, 6 + 40 * t ** 2          # czubki rozchodzą się na boki i pochylają ku wodzie
    def pr(self, t): return R.wart(T, PROMIEN, np.clip(t, 0, 1))
    def rozw(self, t): return R.wart(T, ROZWARCIE, np.clip(t, 0, 1))

    def platek(self, strona, nu=30, nv=40):
        """Siatka płatka: strona 1 — wysoki, po lewej patrząc od wody (+X), −1 — niski, zachodzi na niego z tyłu od zewnątrz."""
        H, k = (self.HA, 1.0) if strona > 0 else (self.HB, 1.075); v = np.linspace(0, 1, nv) ** .92; u = np.linspace(0, 1, nu); r = self.pr(v) * k; w = self.rozw(v)
        a0, a1 = 90 - w, np.full(nv, -128.0); a = np.radians(a0[None] + (a1 - a0)[None] * u[:, None]); dx, dy = self.os(v, -strona); x = RX * r * np.cos(a) * strona + dx; y = RY * r * np.sin(a) + dy
        return np.stack([x, y, np.broadcast_to(H * v, x.shape)], 2)

    def lico(self, z, k=1.0, s=None, n=24, faza=0.0):
        """Lico pięter w rozchyleniu na wysokości z, od płatka wysokiego (+X) do niskiego: łamana o promieniu k względem muszli."""
        s = np.linspace(0, 1, n + 1) if s is None else np.asarray(s, float); ta, tb = z / self.HA, z / self.HB; fi = np.radians((90 - self.rozw(ta)) * (1 - s) + (90 + self.rozw(tb)) * s); r = self.pr(ta) * (1 - s) + self.pr(tb) * 1.03 * s
        r = r * k * (1 + .040 * np.sin(2.6 * fi + faza)); (xa, ya), (xb, yb) = self.os(ta, -1), self.os(tb, 1); return np.stack([RX * r * np.cos(fi) + xa * (1 - s) + xb * s, RY * r * np.sin(fi) + ya * (1 - s) + yb * s], 1)

    def krag(self, z, k=.94, n=48):
        """Cały poziom wewnątrz muszli, z licem ku wodzie (posadzka sali)."""
        a = np.linspace(0, 360, n, endpoint=False); ta, tb = z / self.HA, z / self.HB; s = .5 - .5 * np.cos(np.radians(a)); fi = np.radians(a); r = (self.pr(ta) * (1 - s) + self.pr(tb) * 1.03 * s) * k; (xa, ya), (xb, yb) = self.os(ta, -1), self.os(tb, 1)
        return np.stack([RX * r * np.cos(fi) + xa * (1 - s) + xb * s, RY * r * np.sin(fi) + ya * (1 - s) + yb * s], 1)


def sierp(B, z, k0, k1, s0, s1, faza, n=10):
    s = np.linspace(s0, s1, n + 1); return np.concatenate([B.lico(z, k0, s, faza=faza), B.lico(z, k1, s, faza=faza)[::-1]])


def tarasy(B):
    """Piętra hotelu w rozchyleniu: cztery cofające się warstwy i wysunięta półka z ogrodem i basenem, trzy razy."""
    ile = round((B.z_sali - Z_COKOLU) / E.WARSTWA); g = E.los(21)
    for i in range(ile):
        z = Z_COKOLU + i * E.WARSTWA; f = i * .20; polka = i % 5 == 4; k = 1.0 if polka else .93 - .030 * (i % 5); P = B.lico(z + 7, k, faza=f, n=26); ost = i == ile - 1
        q, z1 = E.warstwa(P, z, wysun=7.0 if polka else 4.6, zamk=False, swiatlo=E.CIEPLA if polka else E.CICHA, szklo=.42 if polka else .56)
        if not polka: E.przegrody(P, z + .1, 7.4, 3.3, 8.5)
        if ost: continue
        if polka:                                                            # półka: basen w środku, ogród po bokach, zwisy przez krawędź
            bas = sierp(B, z1, .985, .905, .36, .64, f, 12); E.basen(bas, z1, przelew=(0, 1)); E.plaza_basenowa(bas, z1, 9.0, 2.6, 1, i)
            for a, b in ((.03, .32), (.68, .97)): E.ogrod(sierp(B, z1, .985, .915, a, b, f), z1, i * 3 + int(a * 10), 8.0, (6, 12))
            E.ludzie(np.column_stack([E.punkty_w(sierp(B, z1, .99, .92, .32, .68, f), 34, i, .8), np.full(34, z1)])[:34], i); E.zwisy(q[1:9], z1, (7, 16), udzial=.95); E.zwisy(q[-9:-1], z1, (7, 16), udzial=.95)
        else:                                                                # zwykły taras: pojedyncze jacuzzi, palmy, ludzie
            s = g.uniform(.05, .95, 9); p = B.lico(z1, k + .012, np.sort(s), faza=f); E.ludzie(np.column_stack([p, np.full(9, z1)]), i + 50)
            for c in B.lico(z1, k - .005, g.uniform(.08, .92, 3), faza=f): E.basen(E.elipsa(2.6, 1.7, 8, *c), z1, .4)


def sala(B):
    """Pusta przestrzeń pod muszlą: posadzka z basenem nad krawędzią, ogród, perła na łodydze, linie przyrostu na ścianach."""
    z = B.z_sali; P = B.krag(z); E.pokrywa(P, z + .2, E.DREWNO); L = B.lico(z, 1.035, n=26, faza=3.6); bas = sierp(B, z, 1.02, .87, .17, .83, 3.6, 18); E.basen(bas, z + .25, 1.8, przelew=(0, 1)); E.balustrada(L[:5], z); E.balustrada(L[-5:], z)
    W = B.lico(z, .80, np.linspace(.14, .86, 15), faza=3.6); E.lezaki(np.column_stack([W, np.full(15, z + .3)]), 1.57); E.parasole(np.column_stack([W[::2] + (0, -2), np.full(8, z + .3)]), 2.8, 2.8)
    # wodny krąg wokół perły, ogrody pod ścianą muszli, parkiet i loże
    E.pokrywa(E.elipsa(38, 34, 36, 0, 22), z + .30, E.BASEN_C); E.profil(E.elipsa(38, 34, 36, 0, 22), [(1.6, z + .2, E.BIEL), (1.6, z + .75, E.BIEL), (0, z + .75, E.CICHA), (0, z + .3, None)], True); E.pokrywa(E.elipsa(21, 21, 24, 0, 22), z + .8, E.POSADZKA); E.profil(E.elipsa(21, 21, 24, 0, 22), [(0, z, E.CICHA), (0, z + .8, None)], True)
    E.N.pudlo(-3, 3, 40, 62, z + .5, z + 1.0, E.DREWNO); g = E.los(12); a = np.radians(np.linspace(128, 412, 30)); f = lambda k, w_: np.array([Q for Q in B.krag(z, k, 72)[[int(round(np.degrees(q) % 360 / 5)) % 72 for q in w_]]])
    for i in range(5): w_ = np.radians(np.linspace(134 + i * 56, 134 + i * 56 + 42, 8)); E.ogrod(np.concatenate([f(.97, w_), f(.77, w_)[::-1]]), z + .2, 60 + i, 7.5, (8, 17), podszyt=.8)
    for i, q in enumerate(np.radians((14, 32, 148, 166, 200, 340))): c = np.array((66 * math.cos(q), 16 + 56 * math.sin(q))); E.N.obrotowa(*c, [(z, 6.5, E.CIEPLA), (z + .5, 6.5, E.TKANINA[(1, 2, 3)[i % 3]]), (z + 1.2, 6.2, E.TKANINA[0]), (z + 1.2, 0.0, None)], 12)
    p = E.punkty_w(P, 200, 8, 9.0); d = np.hypot(p[:, 0], p[:, 1] - 22); p = p[(d > 40) & (d < 82) & (p[:, 1] < 60) | (d < 19)]; E.ludzie(np.column_stack([p[:110], np.where(np.hypot(p[:110, 0], p[:110, 1] - 22) < 21, z + .8, z + .3)]), 3); q = np.radians(np.arange(0, 360, 24)); E.palma_w_donicy(np.column_stack([48 * np.cos(q), 22 + 44 * np.sin(q), np.full(15, z + .3)]), (10, 15), 4, 1.8)
    # perła
    cx, cy, r = 0.0, 22.0, 45.0; zc = z + 74; E.N.obrotowa(cx, cy, [(z, 15, E.CIEPLA), (z + 1.2, 15, E.BIEL), (z + 9, 6.5, E.BIEL), (z + 20, 5.2, E.BIEL), (zc - r - 1, 13, E.BIEL), (zc - r * .86, r * .52, E.ZLOTO), (zc - r * .84, r * .54, None)], 20)
    m, n = 20, 11; el = np.linspace(-1.02, 1.5708, n); a = np.arange(m) * 2 * math.pi / m; S = np.stack([np.stack([cx + r * math.cos(e) * np.cos(a), cy + r * math.cos(e) * np.sin(a), np.full(m, zc + r * math.sin(e))], 1) for e in el], 1)
    R.siec(S[:, :-1], K(E.w.galeria), zu=True, kat=1.0); E.N.toczenie((cx, cy, zc), (0, 0, 1), [(r * math.sin(el[-2]), r * math.cos(el[-2]) + .4, E.ZLOTO), (r * 1.04, 0.0, None)], E.ZLOTO, m)
    for i in range(0, m, 2): c = np.array((cx, cy, zc)); q = S[i, :-1]; E.N.rura(c + (q - c) * 1.012, .75, E.ZLOTO, 4)
    for h, rr in ((-.62, 1), (-.25, 1), (.12, 1), (.47, 1)):
        q = r * math.sqrt(1 - h * h) * .95; E.N.obrotowa(cx, cy, [(zc + h * r - .9, 0.0, E.SALA), (zc + h * r - .9, q - 1.2, E.CIEPLA), (zc + h * r + .1, q, E.BIEL), (zc + h * r + 1.0, q, E.POSADZKA), (zc + h * r + 1.0, 0.0, None)], m); p = E.punkty_w(E.elipsa(q - 2, q - 2, 24, cx, cy), 26, int(h * 90) + 80); E.ludzie(np.column_stack([p, np.full(len(p), zc + h * r + 1)]), 7)
    E.N.obrotowa(cx, cy, [(zc - r * .8, 3.2, E.SALA), (zc + r * .92, 1.6, None)], 8); E.lampion((cx, cy, zc + r * .72), 5, n=8)
    # linie przyrostu: galerie wzdłuż wewnętrznej strony płatków
    for q, sw in ((B.z_sali + 38, E.CICHA), (B.z_sali + 92, E.CIEPLA)):
        P = B.krag(q, .955, 60); a = np.degrees(np.arctan2(P[:, 1] - 20, P[:, 0])) % 360; i = np.nonzero((a > 130) & (a < 408 - 0) | (a < 48))[0]; P = np.roll(P, -np.nonzero(a > 130)[0][0], 0); a = np.roll(a, -np.nonzero(a > 130)[0][0]); P = P[(a > 130) | (a < 48)][::-1]; E.profil(P, [(-1, q - 2.6, E.SPOD), (3.2, q - 1.2, sw), (3.4, q - .5, E.BIEL), (3.4, q + 1.2, E.BIEL), (2.8, q + 1.2, E.BIEL), (2.8, q, E.POSADZKA), (-1, q, None)], False)


def cokol(B, ekran=True):
    """Trzy warstwy podstawy: płaty tarasów schodzące ku wodzie, portal na osi, ekran na całą szerokość pod ogrodem dachu."""
    pl = lambda rx, ry, y, p=2.5, f=0.0: E.faluj(E.elipsa(rx, ry, 64, 0, y, p), 3.2, 7, f); P1, P2, P3 = pl(212, 150, 12), pl(196, 134, 10, f=.9), pl(180, 122, 8, f=1.8)
    E.warstwa(P1, 0, 18, wysun=6, szklo=.66, swiatlo=E.CIEPLA, posadzka=E.POSADZKA); E.warstwa(P2, 18, 18, wysun=5.5, posadzka=E.POSADZKA); E.warstwa(P3, 36, 20, wysun=6.5, szklo=.80, swiatlo=E.CIEPLA)
    if ekran: q = E.elipsa(180.5, 122.5, 40, 0, 8, 2.5, 0, 22, 158); E.pas_ekranu('Perła, wstęga nad wejściem', E.odsun(q, 3.4), 38.5, 50.0, plansza='fala')
    # ogród na dachu cokołu, dookoła nasady płatków
    P = E.odsun(P3, 3.5, True); r = np.roll(P, -1, 0); g = E.los(5); q = E.punkty_w(P, 330, 5, 5.0); q = q[((q[:, 0] / 122) ** 2 + ((q[:, 1] - 8) / 98) ** 2 > 1) & ~((np.abs(q[:, 0]) < 34) & (q[:, 1] > 60))]; h = g.uniform(7, 14, len(q)); E.pokrywa(E.odsun(P, -3, True), Z_COKOLU + .2, E.TRAWA)
    E.N.drzewa(q[:, 0], q[:, 1], np.full(len(q), Z_COKOLU), h * .42, h, g, 'gesta', None, .1, 'oranzeria', .7); E.zwisy(np.concatenate([E.odsun(P3, 6.4, True)] * 1), Z_COKOLU, (6, 13), 17, .55)
    # płaty z basenami po obu stronach portalu
    for s in (1, -1):
        A = E.elipsa(98, 70, 40, s * 148, 134, 2.2, s * -.32); E.warstwa(A, 0, 13, wysun=4.5, szklo=.60, swiatlo=E.CIEPLA, posadzka=E.DREWNO); bas = E.faluj(E.elipsa(62, 30, 40, s * 156, 146, 2.0, s * -.32), 5, 3, .6)
        E.taras_z_basenem(E.odsun(A, 3.0, True), 13, bas, 11 + s, 26, 70, przelew=(0, 1)); C = E.elipsa(58, 42, 30, s * 112, 106, 2.2, s * -.3); E.warstwa(C, 13, 14, wysun=4, posadzka=E.DREWNO); E.taras_z_basenem(E.odsun(C, 2.6, True), 27, E.elipsa(26, 9, 22, s * 118, 118, 2.4, s * -.3), 31 + s, 12, 30)
        for j in range(3): x, y = s * (178 + j * 19), 100 - j * 24; E.markiza([(x - 9, y - 8, 21), (x + 9, y - 8, 17.5), (x + 9, y + 8, 21), (x - 9, y + 8, 17.5)], E.TKANINA[0 if j != 1 else 1])
    E.wejscie(0, 187, 0, 90, 46, 40, 58, jezyk=20)
    for s in (1, -1): E.basen(np.array([(s * 30 - 5, 192), (s * 30 + 5, 192), (s * 30 + 5, 228), (s * 30 - 5, 228)]), .1, .8); E.palma_w_donicy([(s * 42, y, 0) for y in (194, 206, 218, 230)], (10, 14), 3)
    p = E.punkty_w(np.array([(-22, 180), (22, 180), (60, 236), (-60, 236)]), 90, 14, 1.0); E.ludzie(np.column_stack([p, np.full(len(p), .1)]), 9)


def nabrzeze():
    """Zejście do wody: schody, pomost i dwa jachty."""
    E.schody(-46, 46, 238, 258, -6, 0, 8); E.pomost([(70, 240), (84, 285), (72, 338)], 5.5); E.jacht(98, 300, 58, 1.35, 4); E.jacht(54, 296, 40, 1.8, 7, zagle=True)


def zbuduj(teren='taras', wysokosc=560.0, korzen=None, ekran=True):
    B = Bryla(float(wysokosc)); wyn = []
    for s, n in ((1, 11), (-1, 9)):
        S = B.platek(s); E.platek(S, 11.0, srodek=(0, 20, B.z_sali), zebra=n, zebro=(6.0, 5.0), okna=1, od_v=.12, do_v=.88)
    wyn.append(E.czesc('Perła · płatki')); tarasy(B); wyn.append(E.czesc('Perła · tarasy')); sala(B); wyn.append(E.czesc('Perła · sala pod muszlą')); cokol(B, ekran)
    if teren != 'dol': nabrzeze()
    wyn.append(E.czesc('Perła · cokół'))
    if korzen or (korzen is None and teren == 'dol'): E.korzen(E.elipsa(150, 104, 40, 0, 10, 2.6), 118, 4); wyn.append(E.czesc('Perła · korzeń'))
    z = B.z_sali + 6
    for x, y, k in ((62, -34, (-.55, -.25, 1)), (-60, -34, (.55, -.25, 1)), (0, -62, (0, .15, 1))): E.lampa((x, y, z), k, 6.0, (46, 18), (1.0, .60, .34))
    for x, y in ((118, -92), (-128, -88)): E.lampa((x, y, Z_COKOLU + 8), (-x * .002, -y * .0015, 1), 1.3, (50, 14), (1.0, .62, .32))
    return wyn + E.zamknij_ekrany()
