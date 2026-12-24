# PAŁAC GIER „WIR” Z ARENĄ — wstęga galerii zwinięta w sprężynę wokół pustego środka (910 m).
# Jeden gest: sprężyna, która u góry zamyka się w poziomy pierścień z basenem dookoła. Wstęga ma trzy warstwy pięter od zewnątrz, na wierzchu tor
# spacerowy z ogrodami i lożami, a jej wewnętrzna strona jest ekranem zwróconym do pustego środka. W dole okrągła arena widoczna z góry, z kanału.
# Nośnikiem są cztery grube pnie z windami w szklanej szczelinie, skręcone w przeciwną stronę (las cienkich prętów wyglądał jak rusztowanie).
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty, pion, los
import kasyno_czesci as C

OPIS = dict(nazwa='Pałac gier „Wir”', zespol='kasyna', rola='dominanta', teren='taras', przod=400.0, promien=520.0, odmiany=1, budzet=60000)

pi, rad = math.pi, math.radians
UP = np.array((0, 0, 1.0))
HW = 42.0                                             # wysokość wstęgi: trzy warstwy
OBROTY, KAT0 = 3.3, 200.0


def przekroj(pierscien=False):
    """Przekrój wstęgi: (ułamek połowy szerokości, metry, wysokość, barwa do następnego punktu). Od spodu, licem zewnętrznym w górę, pokład, ekran."""
    P = [(-1, 0, 0, E.SPOD), (1, 0, 0, E.CIEPLA), (1, 0, 4.5, E.POSADZKA), (1, -5, 4.6, E.SZKLO), (1, -5, 8.4, E.CICHA), (1, 0, 9.2, E.BIEL), (1, 0, 13.0, E.POSADZKA), (1, -5, 13.1, E.SZKLO if pierscien else E.SALA), (1, -5, 25.2, E.CICHA), (1, 0, 26.0, E.BIEL), (1, 0, 29, E.POSADZKA),
         (1, -5, 28, E.w.galeria if pierscien else E.SZKLO), (1, -5, 36.4, E.CIEPLA), (1, 1.5, 37.2, E.PRZELEW if pierscien else E.BIEL), (1, 1.5, 43.3, E.BIEL), (1, .7, 43.3, E.BIEL), (1, .7, 42, E.DREWNO)]
    if pierscien: P += [(1, -5, 42, E.BIEL), (1, -5, 42.7, E.BASEN), (1, -9, 42.5, E.BASEN_C), (-1, 15, 42.5, E.BASEN), (-1, 11, 42.7, E.BIEL), (-1, 11, 42, E.DREWNO)]
    return P + [(-1, .8, 42, E.BIEL), (-1, .8, 43.3, E.BIEL), (-1, 0, 43.3, E.ZLOTO), (-1, 0, 39, E.CIEMNE), (-1, 1.0, 39, E.CIEMNE), (-1, 1.0, 7, E.CIEMNE), (-1, 0, 7, E.ZLOTO), (-1, 0, 4.5, E.FIOLET), (-1, 0, 1.0, E.BIEL)]


class Sprezyna:
    def __init__(self, H):
        self.k = k = H / 910.0; self.H = H; self.ZR = H - 44.0; n = 210; t = np.linspace(0, 1, n); f = np.where(t < .8, t, t - (t - .8) ** 2 / .4) / .9; self.t = t
        self.a = rad(KAT0) + t * OBROTY * 2 * pi; self.r = R.wart((0, .2, .55, .8, .92, 1), (230, 205, 150, 172, 222, 228), t) * k; self.z = 52 + (self.ZR - HW - 2.5 - 52) * f; self.b = R.wart((0, .12, .5, 1), (22, 28, 23, 27), t) * k
        self.e = np.stack([np.cos(self.a), np.sin(self.a), 0 * t], 1); self.c = self.e * self.r[:, None] + UP * self.z[:, None]

    def pkt(self, s, p, q=HW, dm=0.0):
        """Punkt na wstędze: s 0…1 wzdłuż, p −1…1 w poprzek (1 = zewnętrzna krawędź), q — wysokość nad spodem, dm — metry dalej od osi."""
        s = np.asarray(s, float); i = s * (len(self.t) - 1); f = lambda A: np.stack([np.interp(i, np.arange(len(A)), A[:, j]) for j in range(3)], 1); return f(self.c) + f(self.e) * (np.interp(i, np.arange(len(self.b)), self.b) * np.asarray(p, float) + dm)[:, None] + UP * np.asarray(q, float).reshape(-1, 1)

    def promien(self, z): return np.interp(z, self.z, self.r)


def rura_przekroju(c, e, b, prof, zamk):
    P = np.stack([c + e * (b * al + be)[:, None] + UP * q for al, be, q, _ in prof], 1); plat(P, lambda i, j: K(prof[j][3]), ('od', (0, 0, float(c[:, 2].mean()))), 20, zu=zamk, zv=True)


def wstega(S):
    """Sprężyna: bryła wstęgi z salonem w środkowej warstwie, żebra i wykusze lóż od zewnątrz, ekran od środka, życie na pokładzie."""
    rura_przekroju(S.c, S.e, S.b, przekroj(), False)
    for i in (0, -1): q = np.stack([S.c[i] + S.e[i] * (S.b[i] * al + be) + UP * h for al, be, h, _ in przekroj()], 0); C.wachlarz_szyb(np.concatenate([q, q[:1]]), q.mean(0), E.BIEL, np.cross(S.e[i], UP) * (1 if i else -1))
    i = np.arange(len(S.t))[::-1]; E.ekran_z_siatki('Wir, wstęga', np.stack([S.c[i] + S.e[i] * (-S.b[i] + .9)[:, None] + UP * 7.0, S.c[i] + S.e[i] * (-S.b[i] + .9)[:, None] + UP * 39.0], 1), 'karty', .85)
    # żebra co kilkanaście metrów dzielą pasy szkła na pokoje; co piąte pole wykusz loży z salonu
    ile = 264; ss = np.linspace(.05, .995, ile); A, B_ = S.pkt(ss, 1, [4.6], -5.0), S.pkt(ss, 1, [4.6], .35); D = UP * 32.6; T = np.gradient(S.pkt(ss, 1, [0]), axis=0); Q = np.stack([A, B_, B_ + D, A + D], 1); czworokaty(Q, E.BIEL, T); czworokaty(Q, E.BIEL, -T)
    for j in range(2, ile - 2, 5):
        s0, s1 = ss[j] + .0006, ss[j + 1] - .0006; f = lambda m_, q_: (S.pkt([s0], 1, [q_], m_)[0], S.pkt([s1], 1, [q_], m_)[0]); (a0, a1), (b0, b1), (c0, c1), (d0, d1) = f(-5, 14.2), f(6.5, 13.2), f(6.5, 24.6), f(-5, 25.0); e = S.pkt([s0], 1, [0], 1.0)[0] - S.pkt([s0], 1, [0])[0]; t = a1 - a0
        czworokaty([[b0, b1, c1, c0]], E.SALA, e); czworokaty([[a0, a1, b1, b0]], E.ZLOTO, (0, 0, -1)); czworokaty([[d0, d1, c1, c0]], E.BIEL, (0, 0, 1)); czworokaty([[a0, b0, c0, d0]], E.BIEL, -t); czworokaty([[a1, b1, c1, d1]], E.BIEL, t)
        g0, g1 = S.pkt([s0], 1, [12.6], 6.6)[0], S.pkt([s1], 1, [12.6], 6.6)[0]; czworokaty([[g0, g1, b1 + e * .1, b0 + e * .1]], E.CIEPLA, e)
    g = los(31); m = 46
    for j in range(m):                                                       # pokład: ogród, loża pod żaglem, kaskada basenów, palmy; wszędzie ludzie
        s0 = (j + .15) / m; s1 = (j + .85) / m; rodzaj = j % 4
        if s0 < .06: continue
        if rodzaj == 0:
            n = 14; s = g.uniform(s0, s1, n); p = S.pkt(s, g.uniform(-.55, .25, n), HW + .1); h = g.uniform(6, 12, n); N.drzewa(p[:, 0], p[:, 1], p[:, 2], h * .42, h, g, 'gesta', None, .12, 'oranzeria', .6)
            q = S.pkt(np.linspace(s0, s1, 5), np.full(5, -.72), HW + .12); w_ = S.pkt(np.linspace(s0, s1, 5), np.full(5, .30), HW + .12); plat(np.stack([q, w_], 1), E.TRAWA, (0, 0, 1), 30)
        elif rodzaj == 1:
            sm = (s0 + s1) / 2; d = (s1 - s0) * .34; q = S.pkt([sm - d, sm + d, sm + d, sm - d], [-.62, -.62, .55, .55], HW); q[:, 2] += (11, 7, 11, 7); E.markiza(q, E.TKANINA[(0, 4, 3)[j // 4 % 3]], .08, 3, False)
            p = S.pkt(g.uniform(sm - d, sm + d, 12), g.uniform(-.45, .25, 12), HW + .1); E.ludzie(p, j); C.stoly(S.pkt([sm], [-.1], HW + .1)[:, :2], float(S.pkt([sm], [-.1], HW + .1)[0, 2]), j, 2.2, True)
        elif rodzaj == 2:
            kr = np.linspace(s0, s1, 7); Qp = []
            for a_, b_ in zip(kr, kr[1:]):                                    # poziome lustra schodzą kaskadą z biegiem wstęgi, między nimi ściany wody
                dn, gr_ = S.pkt([a_, a_], [-.05, .78], HW + .1), S.pkt([b_ - .0004, b_ - .0004], [-.05, .78], HW + .1); z = float(gr_[0, 2]) + .7; lu = np.array([dn[0], dn[1], gr_[1], gr_[0]]); lu[:, 2] = z
                czworokaty([lu], E.BASEN, (0, 0, 1)); czworokaty([[lu[0], lu[1], dn[1], dn[0]]], E.PRZELEW, dn[0] - gr_[0]); czworokaty([[lu[1], lu[2], gr_[1], dn[1]]], E.BIEL, lu[1] - lu[0]); czworokaty([[lu[0], lu[3], gr_[0], dn[0]]], E.BIEL, lu[0] - lu[1]); Qp.append(S.pkt([(a_ + b_) / 2], [-.32], HW + .1)[0])
            E.parasole(np.array(Qp), 3.4, 3.0, (0, 1, 3), j); E.lezaki(np.array(Qp) + (0, 0, .05), float(S.a[int(s0 * 209)]) + pi / 2); E.ludzie(S.pkt(g.uniform(s0, s1, 10), g.uniform(-.6, -.15, 10), HW + .1), j)
        else:
            s = np.linspace(s0, s1, 6); E.palma_w_donicy(S.pkt(s, np.full(6, -.62), HW + .1), (8, 12), j, 1.6); E.lezaki(S.pkt(s[:-1] + .002, np.full(5, .1), HW + .1), float(S.a[int(s0 * 209)]) + pi / 2); E.parasole(S.pkt(s[:-1] + .004, np.full(5, .4), HW + .1), 3.2, 3.0, (0, 4), j)
        if rodzaj != 2: n = 8; E.ludzie(S.pkt(g.uniform(s0, s1, n), g.uniform(.45, .85, n), HW + .1), j + 100)


def pierscien(S):
    """Zamknięcie sprężyny: poziomy pierścień z barem za prawdziwą szybą i basenem dookoła, który przelewa się przez zewnętrzną krawędź."""
    n = 72; a = np.arange(n) * 2 * pi / n; e = np.stack([np.cos(a), np.sin(a), 0 * a], 1); r = S.r[-1]; b = np.full(n, S.b[-1]); z = S.ZR; c = e * r + UP * z; rura_przekroju(c, e, b, przekroj(True), True)
    q = lambda p, h: c + e * p + UP * h; bb = b[0]; plat(np.stack([q(bb - 13, 28.1), q(bb - 13, 36.3)], 1), E.SALA, ('od', (0, 0, z)), 20, zu=True); plat(np.stack([q(bb - 13, 28.1), q(bb - 5, 28.1)], 1), E.POSADZKA, (0, 0, 1), 20, zu=True)
    g = los(77); t = g.uniform(0, 2 * pi, 150); p = np.stack([np.cos(t), np.sin(t), 0 * t], 1); E.ludzie(p * (r + bb - g.uniform(6.5, 11.5, 150))[:, None] + UP * (z + 28.1), 3)
    t = g.uniform(0, 2 * pi, 90); p = np.stack([np.cos(t), np.sin(t), 0 * t], 1); E.ludzie(p * (r - bb + g.uniform(2, 10, 90))[:, None] + UP * (z + 42.05), 4)
    t = np.arange(24) * 2 * pi / 24; p = np.stack([np.cos(t), np.sin(t), 0 * t], 1); E.palma_w_donicy(p * (r - bb + 6) + UP * (z + 42.05), (7, 10), 5, 1.5); E.lezaki(p * (r - bb + 9.0) + UP * (z + 42.05), 0.0)
    for i in range(0, 72, 6): E.lampion(tuple(c[i] + e[i] * (bb - 9) + UP * 34.5), 1.3, n=5)


def pnie(S, ile=4):
    """Nośnik: cztery grube pnie z porcelany, skręcone przeciwnie do wstęgi. Idą środkiem wstęgi (węzły z windami), od strony miasta mają szklaną
    szczelinę szybu między dwiema liniami światła; u stopy i pod pierścieniem rozszerzają się w kielich."""
    s = np.linspace(0, 1, 40); z = 58 + (S.ZR + 1 - 58) * s; rr = R.wart((0, .05, .16, .5, .86, .95, 1), (20, 14, 10.5, 8.5, 9.5, 13, 19), s) * S.k; q = S.promien(z) - 1.5 * S.k
    al = np.radians((-25, -19, 19, 25, 60, 95, 130, 165, 195, 230, 265, 300)); m = [K(x) for x in (E.CIEPLA, E.SALA2, E.CIEPLA) + (E.MUSZLA,) * 9]
    for i in range(ile):
        f = i * 2 * pi / ile + pi / 4 - s * .95; e = np.stack([np.cos(f), np.sin(f), 0 * f], 1); t = np.stack([-np.sin(f), np.cos(f), 0 * f], 1); c = e * q[:, None] + UP * z[:, None]
        P = c[:, None] + rr[:, None, None] * (np.cos(al)[None, :, None] * e[:, None] + np.sin(al)[None, :, None] * t[:, None]); plat(P, lambda u, v: m[v], ('od', tuple(c.mean(0))), 40, zv=True)
        for zk in (S.ZR - 1.5,): N.obrotowa(float(c[-1, 0]), float(c[-1, 1]), [(zk - 5, rr[-1] * .98, E.ZLOTO), (zk - 3.2, rr[-1] * 1.08, E.CIEPLA), (zk - 2.4, rr[-1] * 1.08, E.ZLOTO), (zk, rr[-1] * 1.02, None)], 16)


def hologram(S, zA):
    """Widowisko w pustym środku (osobna część, gra może je podmienić): koło ruletki z obręczy światła nad podium, kula i cztery karty z samych ramek."""
    k = S.k; c = np.array((0, 0, zA + 104.0)); os_ = np.array((.22, -.30, 1.0)); os_ /= np.linalg.norm(os_); u = np.cross(os_, (0, 1.0, 0)); u /= np.linalg.norm(u); v = np.cross(os_, u)
    ko = lambda r, n=40, dz=0.0: c + os_ * dz + r * (np.cos(np.linspace(0, 2 * pi, n + 1))[:, None] * u + np.sin(np.linspace(0, 2 * pi, n + 1))[:, None] * v)
    R.rura(ko(98 * k), 3.0, E.FIOLET, 4, (False, False)); R.rura(ko(78 * k), 1.8, E.CIEPLA, 4, (False, False)); R.rura(ko(30 * k, 20), 2.0, E.FIOLET, 4, (False, False))
    for i in range(18): a = i * 2 * pi / 18; d = math.cos(a) * u + math.sin(a) * v; R.rura([c + d * 30 * k, c + d * 78 * k], .9, E.CIEPLA if i % 2 else E.FIOLET, 3, (False, False))
    E.lampion(tuple(c + (math.cos(.7) * u + math.sin(.7) * v) * 88 * k + os_ * 6), 9.0, E.LAMPA, 8); R.rura([(0, 0, zA + 9), c - os_ * 2], 1.0, E.FIOLET, 3, (False, False))
    for i in range(4):                                                        # karty: ramki 40 × 58 m, pochylone ku widowni
        a = i * pi / 2 + .5; o = np.array((math.cos(a) * 150 * k, math.sin(a) * 142 * k, zA + 92.0 + 22 * (i % 2))); b = np.array((-math.sin(a), math.cos(a), 0)); g_ = np.array((math.cos(a) * .35, math.sin(a) * .35, 1.0)); g_ /= np.linalg.norm(g_)
        r_ = [o + b * x + g_ * y for x, y in ((-20, -29), (20, -29), (20, 29), (-20, 29), (-20, -29))]; R.rura(r_, 1.5, E.CIEPLA if i % 2 else E.FIOLET, 3, (False, False)); R.rura([o + b * x + g_ * y for x, y in ((0, -13), (9, 0), (0, 13), (-9, 0), (0, -13))], 1.1, E.FIOLET if i % 2 else E.CIEPLA, 3, (False, False))


def arena(S, ekran=True):
    """→ wysokość płyty areny. Cokół: trzy stopnie tarasów, w środku misa widowni z areną, portal od bulwaru, podjazd, fontanny."""
    k = S.k; ko = lambda r, n=56, f=0.0: E.faluj(E.elipsa(r * k, r * k * .95, n), 2.4, 10, f)
    C.pas(ko(296), 0, 14, .62, 6, swiatlo=E.CIEPLA, cof=8); C.pas(ko(288), 14, 14, .58, 5.5, cof=20, posadzka=E.DREWNO); C.pas(ko(268, 52, .7), 28, 14, .58, 5); C.pas(ko(268, 52, .7), 42, 14, .58, 5.5, swiatlo=E.CIEPLA, cof=16, posadzka=E.DREWNO)
    C.pas(ko(252, 48, 1.4), 56, 14, .58, 5); C.pas(ko(252, 48, 1.4), 70, 14, .58, 6.5, swiatlo=E.CIEPLA, cof=36 * k)
    # misa widowni: stopnie w dół do areny
    n = 48; okr = lambda r: np.column_stack([E.elipsa(r * k, r * k * .95, n), np.zeros(n)]); W = []; Kl = []; r, z = 216.0, 84.0; SZ, ST, RZ = 6.25, 3.0, 18; g = los(23); Qw, Qa = [], []; AL = np.arange(12) * pi / 6 + pi / 12
    for i in range(RZ):                                                       # osiemnaście rzędów, w połowie obejście; co trzeci stopień świeci
        obejscie = i == 9; W += [okr(r) + UP * z, okr(r - SZ) + UP * z]; Kl += [E.POSADZKA if obejscie else E.TKANINA[4] if i % 2 else E.KAMIEN, E.CIEPLA if i % 3 == 2 else E.BIEL]
        for a in AL:                                                          # dwanaście alejek światła dzieli widownię na sektory
            ca, sa = math.cos(a), math.sin(a); t = np.array((-sa, ca * .95, 0)) * 1.1; p0, p1 = np.array((r * k * ca, r * k * .95 * sa, z + .18)), np.array(((r - SZ) * k * ca, (r - SZ) * k * .95 * sa, z + .18)); Qa.append((p0 - t, p0 + t, p1 + t, p1 - t))
        if not obejscie:                                                      # widzowie: bloki po kilka osób w barwach ubrań, z lukami
            rm = (r - 3.6) * k; ile = int(2 * pi * rm / 7.5); a = (np.arange(ile) + g.uniform(0, 1)) * 2 * pi / ile; a = a[(np.abs((a - pi / 12 + pi / 12) % (pi / 6) - pi / 12) * rm > 4.5) & (g.random(ile) < (.80 if i > 3 else .55))]
            for q in a: ca, sa = math.cos(q), math.sin(q); t = np.array((-sa, ca * .95, 0)) * g.uniform(2.2, 3.3); p = np.array((rm * ca, rm * .95 * sa, z)); Qw.append((p - t, p + t, p + t + (0, 0, 1.45), p - t + (0, 0, 1.45)))
        r -= SZ; z -= ST
    W.append(okr(r) + UP * z); plat(np.stack(W, 0), lambda i, j: K(Kl[i]), (0, 0, 1), 5, zv=True); zA = z; czworokaty(Qa, E.CIEPLA, (0, 0, 1))
    Qw = np.array(Qw); kol = np.array([(*E.UBRANIA[i], 0.0) for i in g.integers(0, len(E.UBRANIA), len(Qw))]); czworokaty(Qw, kol, -Qw[:, 0] * (1, 1, 0) + (0, 0, 60.0))
    plat(np.stack([okr(q) + UP * (zA + .05 * i) for i, q in enumerate((r, r - 8, r - 10, 60, 57, 30, 27, .5))], 0), lambda i, j: K((E.CIEMNE, E.FIOLET, E.CIEMNE, E.FIOLET, E.SPOD, E.FIOLET, E.CIEMNE)[i]), (0, 0, 1), 5, zv=True)
    N.obrotowa(0, 0, [(zA, 24 * k, E.ZLOTO), (zA + 2.2, 22 * k, E.POSADZKA), (zA + 2.2, 0.0, None)], 20); E.lampion((0, 0, zA + 7), 3.2, E.FIOLET, 8)
    t = g.uniform(0, 2 * pi, 260); j = g.integers(0, RZ, 260); rr = (216 - SZ * j - g.uniform(.8, 2.4, 260)) * k; E.ludzie(np.column_stack([rr * np.cos(t), rr * .95 * np.sin(t), 84 - ST * j]), 6)
    t = g.uniform(0, 2 * pi, 60); rr = (216 - SZ * 9 - g.uniform(1, 5.5, 60)) * k; E.ludzie(np.column_stack([rr * np.cos(t), rr * .95 * np.sin(t), np.full(60, 84 - ST * 9)]), 8)
    t = g.uniform(0, 2 * pi, 40); rr = g.uniform(30, 90, 40) * k; E.ludzie(np.column_stack([rr * np.cos(t), rr * .95 * np.sin(t), np.full(40, zA + .2)]), 7)
    # dach cokołu: ogrody między prętami, baseny na tarasach 28 i 56 od strony wody
    for i in range(10):
        a0 = i * 36 + 8; q = np.concatenate([E.elipsa(244 * k, 232 * k, 8, 0, 0, 2, 0, a0, a0 + 20), E.elipsa(222 * k, 211 * k, 8, 0, 0, 2, 0, a0, a0 + 20)[::-1]]); E.ogrod(q, 84, 40 + i, 8.0, (7, 13))
    E.zwisy(E.elipsa(259 * k, 246 * k, 40, 0, 0, 2, 0, 200, 340), 84, (6, 13), 16, .6)
    for s in (1, -1):
        a = 90 - s * 40; bas = E.faluj(E.elipsa(44 * k, 6.5, 30, 279 * k * math.cos(rad(a)), 265 * k * math.sin(rad(a)), 2.0, rad(a + 90)), 1.2, 3, .5); E.basen(bas, 28.1, 1.0, przelew=(s * .5, 1)); E.plaza_basenowa(bas, 28.2, 8.0, 2.4, 1, 4 + s, rad(a))
        a = 90 - s * 30; bas = E.elipsa(34 * k, 5.2, 24, 260 * k * math.cos(rad(a)), 247 * k * math.sin(rad(a)), 2.0, rad(a + 90)); E.basen(bas, 56.1, 1.0, przelew=(s * .5, 1)); q = E.elipsa(260 * k, 247 * k, 12, 0, 0, 2, 0, a - 22, a + 22); E.palma_w_donicy(np.column_stack([q[::3], np.full(len(q[::3]), 56.1)]), (7, 10), 3 + s, 1.4)
        p = E.elipsa(280 * k, 266 * k, 60, 0, 0, 2, 0, a - 50, a + 50); E.ludzie(np.column_stack([p + los(s + 2).uniform(-4, 4, p.shape), np.full(len(p), 28.1)]), 5 + s)
        for j in range(3): b = rad(90 - s * (12 + j * 5)); x, y = 281 * k * math.cos(b), 267 * k * math.sin(b); E.markiza([(x - 7, y - 6, 28 + 8), (x + 7, y - 6, 28 + 5.5), (x + 7, y + 6, 28 + 8), (x - 7, y + 6, 28 + 5.5)], E.TKANINA[(0, 4, 3)[j]])
    # portal na osi, podjazd, dwie fontanny, palmy
    y0 = 296 * k * .95 + 6; E.wejscie(0, y0, 0, 90, 64, 27.5, 40, akcent=E.FIOLET, jezyk=18); C.podjazd(0, y0 + 52, 84, 40, 12, aut=12, ziarno=5)
    for s in (1, -1): C.fontanna(s * 34, y0 + 52, .1, 15, 8, 18); E.palma_w_donicy([(s * (100 + 16 * j), y0 + 40 + 14 * (j % 2), 0) for j in range(5)] + [(s * 40, y0 + 8, 0)], (11, 16), 3 + s, 1.9)
    p = E.punkty_w(np.array([(-110, y0 + 4), (110, y0 + 4), (130, y0 + 100), (-130, y0 + 100)]), 150, 14, 1.0); p = p[(np.hypot(np.abs(p[:, 0]) - 34, p[:, 1] - y0 - 52) > 19)]; E.ludzie(np.column_stack([p, np.full(len(p), .1)]), 9)
    for a in (0, 180, 270): E.wejscie(302 * k * math.cos(rad(a)), 287 * k * math.sin(rad(a)), 0, a, 34, 20, 20, akcent=E.FIOLET, jezyk=8)
    return zA


def zbuduj(teren='taras', wysokosc=910.0, korzen=None, ekran=True):
    S = Sprezyna(float(wysokosc)); wstega(S); wyn = [E.czesc('Wir · wstęga')]; pierscien(S); wyn.append(E.czesc('Wir · pierścień')); pnie(S); wyn.append(E.czesc('Wir · pnie')); zA = arena(S, ekran)
    if teren != 'dol': C.nabrzeze(OPIS['przod'] - 14, 70)
    wyn.append(E.czesc('Wir · arena')); hologram(S, zA); wyn.append(E.czesc('Wir · hologram'))
    if korzen or (korzen is None and teren == 'dol'): E.korzen(E.elipsa(250, 238, 40), 118, 8); wyn.append(E.czesc('Wir · korzeń'))
    E.lampa((0, 0, 34), (0, 0, 1), 16.0, (90, 90), (.62, .34, 1.0)); E.lampa((0, 120, 88), (0, -.5, 1), 5.0, (120, 20), (1.0, .62, .36))
    if not ekran: E.EKRANY.clear()
    return wyn + E.zamknij_ekrany()
