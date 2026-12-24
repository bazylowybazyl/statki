# HOTEL „KASKADA” — hotel tarasowy na stok. Jeden gest: dwie otwarte dłonie tarasów, wyższa i niższa, a między nimi dolina z wodospadem.
# Każda dłoń to muszla z porcelany (grzbiet dłoni: żebra i szczeliny okien), w której leżą cofające się tarasy z ogrodami i basenami.
# W każdej muszli trzy wnęki-ogrody na trzy warstwy. Woda spada strugami z basenu na mostku między dłońmi dziewięcioma progami do stawów przy wejściu. Linie gestu: krawędzie muszli od strony doliny.
# Na stoku tarasy cofają się o 14 m na warstwę i wchodzą w zbocze, na płaskim o 7 m i budynek stoi sam.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K, plat

OPIS = dict(nazwa='Hotel „Kaskada”', zespol='hotele', rola='dominanta', teren='stok', przod=300.0, promien=470.0, odmiany=1, budzet=60000)
Z_MOSTKA = 211.0
KAPTUR = 96.0                                        # o tyle muszla wyrasta nad najwyższy taras
rad = math.radians


class Dlon:
    """Jedna dłoń: przekrój poziomy to superelipsa, która z wysokością maleje, odsuwa się od doliny i cofa w stok."""
    def __init__(self, s, wys, cof):
        self.s, self.H, self.cof = s, wys, cof; self.n = round(wys / E.WARSTWA); self.h = wys / self.n

    def punkt(self, z, th, d=0.0):
        """Punkty przekroju na wysokości z dla kątów th [°] (0 = na zewnątrz, 90 = ku wodzie, 180 = ku dolinie), odsunięte o d na zewnątrz."""
        T = float(np.clip(z / self.H, 0, 1)); th = np.radians(np.asarray(th, float)); a = 150 * (1 - T) ** .8 + 52 + d; b = 112 - 50 * T + d; c, s = np.cos(th), np.sin(th)
        u, v = a * np.sign(c) * np.abs(c) ** .83, b * np.sign(s) * np.abs(s) ** .83; q = .22 * T; x = 200 + 90 * T ** 1.5 + u * math.cos(q) - v * math.sin(q); y = 80 - self.cof * z / E.WARSTWA + u * math.sin(q) + v * math.cos(q)
        return np.stack([self.s * x, y], 1)

    def luk(self, z, a0, a1, n, d=0.0):
        """Łuk od a0 do a1 z zewnętrzną stroną po prawej stronie biegu (także dla dłoni odbitej)."""
        P = self.punkt(z, np.linspace(a0, a1, n + 1), d); return P if self.s > 0 else P[::-1]

    def srodek(self, z): T = min(z / self.H, 1); return np.array((self.s * (200 + 90 * T ** 1.5), 80 - self.cof * z / E.WARSTWA))


# wnęki-ogrody: (pierwsza warstwa, ile warstw, kąt od, kąt do) — przerywają pasy tarasów na trzy warstwy
NISZE = {1: ((6, 3, 30, 66), (12, 3, 96, 138), (21, 3, 44, 88)), -1: ((2, 3, 104, 140), (10, 3, 34, 76), (16, 3, 92, 136))}
GL_NISZY = 12.0                                      # tylna ściana wnęki stoi tyle za szkłem warstwy nad nią


def nisza(D, i0, k, a0, a1, ziarno):
    """Wnęka-ogród wysoka na k warstw: pokład z basenem od frontu, za nim gaj wysokich drzew, w głębi świecąca ściana sali."""
    h = D.h; z0, zt = i0 * h, (i0 + k) * h; m = 8; L = lambda z, d, b=0.0: D.luk(z, a0 + b, a1 - b, m, d); tyl = L(zt, -GL_NISZY)
    E.profil(tyl, [(0, z0, E.SALA2), (0, z0 + h * .9, E.SZKLO), (0, zt - h * .6, E.BIEL), (0, zt - 1.6, E.CIEPLA), (0, zt, None)], False); E.pokrywa(H.pas(tyl, L(zt, 0)), zt, E.SPOD, True)
    E.pokrywa(H.pas(L(z0, .3), L(z0, -11.5)), z0 + .05, E.DREWNO); E.basen(H.pas(L(z0, -2.2, 5), L(z0, -8.6, 5)), z0 + .05, 1.0); q = N._wzdluz(L(z0, -10.2, 4), 6.5, False)
    if len(q): E.lezaki(np.column_stack([q[:, :2], np.full(len(q), z0 + .1)]), 1.57); E.parasole(np.column_stack([q[::2, :2], np.full(len(q[::2]), z0 + .1)]), 2.4, 2.6, (0, 3), ziarno)
    og = H.pas(L(z0, -12.5, 1.5), D.luk(zt, a0 + 1.5, a1 - 1.5, m, -GL_NISZY + 1.2)); E.ogrod(og, z0, ziarno, 8.5, (11, 24)); H.zycie(H.pas(L(z0, -.8, 2), L(z0, -11, 2)), z0 + .1, 18, ziarno, .4)
    for a, zn in ((a0, 1), (a1, -1)):                                            # ściany boczne zamykają urwane pasy tarasów
        t = D.punkt(z0, [a + 2])[0] - D.punkt(z0, [a - 2])[0]; b = D.punkt(zt, [a], -GL_NISZY)[0]
        for j in range(k): zj = z0 + j * h; p = D.punkt(zj, [a], 4.6)[0]; H.dwustronny([(*p, zj), (*b, zj), (*b, zj + h + 1.2 * (j + 1 == k)), (*p, zj + h + 1.2)], E.BIEL, (t[0] * zn, t[1] * zn, 0))


def tarasy(D, ziarno):
    g = E.los(ziarno); n, h = D.n, D.h; nisze = [q for q in NISZE[D.s] if q[0] + q[1] < n - 1]; czynne = lambda i: [(a0, a1) for i0, k, a0, a1 in nisze if i0 <= i < i0 + k]

    def odcinki(i, obie=False):                                                  # łuki, na których warstwa i (albo i oraz i + 1) ma taras
        wyn, a = [], -20.0
        for a0, a1 in sorted(czynne(i) + (czynne(i + 1) if obie else [])):
            if a0 > a: wyn.append((a, a0))
            a = max(a, a1)
        return wyn + [(a, 175.0)]
    wolne = lambda i, th: np.array([not any(a0 - 4 < t < a1 + 4 for a0, a1 in czynne(i) + czynne(i + 1)) for t in th], bool)
    for i0, k, a0, a1 in nisze: nisza(D, i0, k, a0, a1, ziarno * 5 + i0)
    for i in range(n):
        z = i * h; T = (i + .5) / n; polka = i % 5 == 4 and not czynne(i) and not czynne(i + 1); w = 7.2 if polka else 4.6; ile = lambda a0, a1: max(3, int(round((12 + 12 * (1 - T)) * (a1 - a0) / 195))); z1 = z + h
        for a0, a1 in odcinki(i):
            P = D.luk(z, a0, a1, ile(a0, a1)); H.warstwa(P, z, h, wysun=w, zamk=False, swiatlo=E.CIEPLA if polka else E.CICHA, szklo=.48 if polka else .56)
            if i + 1 < n: E.pokrywa(H.pas(P, D.luk(z + h, a0, a1, ile(a0, a1))), z1, E.POSADZKA)
        if i + 1 == n: break
        if polka:                                                                # półka: basen od wody z równą turkusową krawędzią, ogrody po bokach, zwisy
            bas = H.pas(D.luk(z, 62, 118, 9, w - 1.6), D.luk(z, 62, 118, 9, -2.4)); E.basen(bas, z1, 1.2); E.profil(D.luk(z, 61, 119, 9, w + .08), [(0, z1 - 1.5, E.PRZELEW), (0, z1 + 1.3, None)], False); q = N._wzdluz(D.luk(z + h, 52, 128, 10, 2.0), 7.5, False)
            if len(q): E.lezaki(np.column_stack([q[:, :2], np.full(len(q), z1)]), 1.57); E.parasole(np.column_stack([q[::2, :2], np.full(len(q[::2]), z1)]), 2.4, 2.6, (0, 2), i)
            for a0, a1 in ((-14, 44), (136, 170)):
                og = H.pas(D.luk(z, a0, a1, 6, w - 1.6), D.luk(z, a0, a1, 6, -3.0)); E.ogrod(og, z1, ziarno * 7 + i + int(a0), 8.0, (6, 12)); E.zwisy(D.luk(z, a0, a1, 6, w), z1, (6, 14), 13, .8)
            H.zycie(H.pas(D.luk(z, 46, 134, 8, w - 2), D.luk(z + h, 46, 134, 8, 3.8)), z1, 12, ziarno + i, .4)
        else:                                                                    # zwykły taras: ścianki pokojów, wanny, ludzie
            for a0, a1 in odcinki(i, True): H.scianki(D.luk(z + h, a0, a1, ile(a0, a1)), z1, h * .56, 3.4, 10.0)
            th = g.uniform(0, 160, 3); th = th[wolne(i, th)]
            for c in D.punkt(z, th, 1.6): H.wanna(*c, z1, 2.0, 6)
            th = g.uniform(-10, 170, 4); th = th[wolne(i, th)]; E.ludzie(np.column_stack([D.punkt(z, th, 2.6), np.full(len(th), z1)]), ziarno + i)
            if i % 5 == 1: th = np.arange(8, 170, 23.0); th = th[wolne(i, th)]; E.palma_w_donicy(np.column_stack([D.punkt(z, th, 2.4), np.full(len(th), z1)]), (5, 8), i, 1.2)
    # szczyt dłoni: pokład, basen na krawędzi, pawilon, palmy
    z = n * h; top = D.punkt(z - h * .5, np.arange(0, 360, 15), 3.0); top = top if D.s > 0 else top[::-1]; E.pokrywa(top, z + .05, E.DREWNO); bas = H.pas(D.luk(z - h * .5, 40, 140, 8, 2.2), D.luk(z - h * .5, 40, 140, 8, -14)); E.basen(bas, z + .05, 1.2, przelew=(0, 1))
    c = D.srodek(z); N.obrotowa(c[0], c[1] - 22, [(z, 15, E.SZKLO), (z + 5.2, 15, E.SPOD), (z + 5.2, 19, E.CIEPLA), (z + 5.5, 21, E.BIEL), (z + 7.2, 19.5, E.BIEL), (z + 8.6, 9, E.BIEL), (z + 9.0, 0.0, None)], 14)
    q = D.punkt(z - h * .5, np.array((-25, 5, 170, 200, 228, 318)), -6.0); E.palma_w_donicy(np.column_stack([q, np.full(len(q), z + .05)]), (8, 12), ziarno, 1.6); H.zycie(H.pas(D.luk(z - h * .5, 20, 160, 8, -15), D.luk(z - h * .5, 20, 160, 8, -26)), z + .1, 26, ziarno + 77, .5)
    q = N._wzdluz(D.luk(z - h * .5, 30, 150, 8, -17.5), 6.0, False); E.lezaki(np.column_stack([q[:, :2], np.full(len(q), z + .1)]), 1.57); E.parasole(np.column_stack([q[::3, :2] - (0, 1.5), np.full(len(q[::3]), z + .1)]), 2.6, 2.7, (0, 2), ziarno)


def muszla(D, zebra=9, gr=9.0):
    """Grzbiet dłoni: gładka porcelana od doliny przez tył do zewnętrznego boku, żebra i szczeliny okien; nad najwyższym tarasem zagina się
    ku wodzie jak palce stulonej dłoni. Od strony doliny linia gestu."""
    nu, nv = 25, 32; th = np.linspace(168, 347, nu); v = np.linspace(0, 1, nv); kap = KAPTUR * np.sin(np.pi * np.clip((th - 176) / 165, 0, 1)) ** 1.3 + 9; S = np.zeros((nu, nv, 3))
    for i in range(nu):
        z = -3 + (D.H + kap[i] + 3) * v; nad = np.clip((z - D.H) / KAPTUR, 0, 1.2)
        for j in range(nv): S[i, j, :2] = D.punkt(min(z[j], D.H), [th[i]], 6.5 - 56 * nad[j] ** 1.7)[0]; S[i, j, 2] = z[j]
    n = E.normalne_siatki(S); c = np.array((*D.srodek(D.H * .4), D.H * .4))
    if ((S - c) * n).sum() < 0: n = -n
    Tw = S - n * gr; plat(S, E.MUSZLA, ('od', tuple(c)), 40); plat(Tw[:, -8:], E.MACICA, ('do', tuple(c)), 40)
    f = lambda e, t: S[e] * (1 - t) + Tw[e] * t; ku = lambda e, k: tuple((S[e] - S[k]).mean(0))
    plat(np.stack([f(0, 0), f(0, .16), f(0, .66), f(0, 1)], 0), lambda i, j: K((E.BIEL, E.CIEPLA, E.ZLOTO)[i]), ku(0, 1), 20)                 # dolina: kant, światło 4,5 m, mosiądz
    plat(np.stack([f(-1, 0), f(-1, .5), f(-1, 1)], 0), lambda i, j: K((E.BIEL, E.CICHA)[i]), ku(-1, -2), 20); plat(np.stack([S[:, -1], (S[:, -1] + Tw[:, -1]) / 2, Tw[:, -1]], 1), lambda i, j: K((E.BIEL, E.CIEPLA)[j]), (0, 0, 1), 20)
    E.zebra_platka(S[3:], n[3:], zebra, (6.0, 5.0), E.BIEL, .05, .90, 1)


def dolina(DA, DB, cof, teren):
    """Mostek z basenem i szklaną salą, pod nim progi wodospadu, na dole wejście między dwiema strugami i dwa stawy."""
    yb = 80 - cof * Z_MOSTKA / E.WARSTWA - 24; xa, xb = DB.punkt(Z_MOSTKA, [180])[0][0] - 10, DA.punkt(Z_MOSTKA, [180])[0][0] + 10; z = Z_MOSTKA
    Pm = np.array([(xa, yb - 30), (xb, yb - 30), (xb, yb + 14), (xb * .5, yb + 22), (xa * .5, yb + 22), (xa, yb + 14)])
    E.profil(Pm, [(-3, z - 9, E.SPOD), (0, z - 7, E.CIEPLA), (.8, z - 6.2, E.BIEL), (.8, z + 1.2, E.BIEL), (0, z + 1.2, E.BIEL), (0, z, None)], True); E.pokrywa(E.odsun(Pm, -3, True), z - 9, E.SPOD, True); E.pokrywa(Pm, z + .02, E.DREWNO)
    bas = np.array([(xa + 16, yb + 2), (xb - 16, yb + 2), (xb - 14, yb + 12), (xb * .5, yb + 19.5), (xa * .5, yb + 19.5), (xa + 14, yb + 12)]); E.basen(bas, z + .02, 1.6, przelew=(0, 1))
    # szklana sala nad wodospadem: jedyna prawdziwa szyba budynku
    xs = (xa + xb) / 2; m, k = 12, 6; a = np.linspace(0, math.pi, m + 1); S = np.stack([np.stack([xs + (22 + 30 * np.sin(math.pi * t)) * np.cos(a), np.full(m + 1, yb - 26 + 22 * t), z + (11 + 8 * np.sin(math.pi * t)) * np.sin(a)], 1) for t in np.linspace(0, 1, k)], 1)
    R.siec(S, K(E.w.galeria), kat=1.0, odwroc=True)
    for j in range(0, m + 1, 2): R.rura(S[j], .45, E.ZLOTO, 4, (False, False))
    E.czworokaty([[(xs - 50, yb - 26, z + .1), (xs + 50, yb - 26, z + .1), (xs + 50, yb - 5, z + .1), (xs - 50, yb - 5, z + .1)]], E.POSADZKA, (0, 0, 1)); E.lampion((xs, yb - 15, z + 13), 2.6); H.zycie(np.array([(xs - 44, yb - 24), (xs + 44, yb - 24), (xs + 44, yb - 7), (xs - 44, yb - 7)]), z + .15, 40, 5, .5)
    q = np.array([(x, yb - 2.5) for x in np.linspace(xa + 20, xb - 20, 12)]); E.lezaki(np.column_stack([q, np.full(12, z + .1)]), 1.57); E.parasole(np.column_stack([q[::3], np.full(4, z + .1)]), 2.6, 2.7, (0, 2), 3); E.palma_w_donicy([(x, yb - 27, z) for x in (xa + 8, xa + 24, xb - 24, xb - 8)], (8, 12), 5, 1.6)
    # progi: woda schodzi doliną ku wejściu strugami, baseny progów są ciemne i coraz szersze
    # Każdy próg to nieregularna misa w mokrej skale, przesunięta raz w lewo, raz w prawo; woda przelewa się przez cały jej przód.
    ile = 9; dz = (Z_MOSTKA - 22) / ile; y0 = yb + 20; dy = (168 - y0) / ile; g = E.los(31); SZ = (20, 27, 25, 34, 31, 42, 39, 52, 58); CX = (-5, 7, -9, 8, -10, 6, -9, 5, 0)
    H.kurtyna_luk(np.array([(xb * .5 - 5, yb + 22.4), (xa * .5 + 5, yb + 22.4)]), z + .5, z - dz + .4, g, 3.6, 4.5)
    for k in range(1, ile + 1):
        zk = Z_MOSTKA - dz * k; yk = y0 + dy * k; w = SZ[k - 1]; cx = CX[k - 1]; ost = k == ile; c = np.array((cx, yk - (dy + 24) / 2)); S = E.faluj(E.elipsa(w + 13, (dy + 24) / 2 + 1, 26, *c, 2.7), 1.9, 5, k * 1.7)
        zn = zk - dz - 4; E.profil(S, [(1.5, zn, H.SKALA), (2.4, zk - dz * .62, H.SKALA_J), (.2, zk - dz * .55, H.SKALA), (1.2, zk - dz * .12, H.SKALA_J), (-.4, zk + .9, H.SKALA_J), (-2.2, zk + .9, None)], True, 12)
        E.pokrywa(E.odsun(S, -2.2, True), zk + .9 - 1.2, H.SKALA); M_ = c + (S - c) * (w / (w + 13), .985); q = E.odsun(M_, -4.0, True); R.siec(np.stack([E.pion(M_, zk + .75), E.pion(q, zk + .75)], 1), K(E.BASEN), zu=True, kat=5); E.pokrywa(q, zk + .75, E.BASEN_C)
        i = np.nonzero((S[:, 1] > c[1] + (dy + 24) * .22) & (np.abs(S[:, 0] - cx) < w * .95))[0]; i = np.sort(i); P = E.odsun(S, .2, True)[i]; P = P[np.argsort(-P[:, 0])]
        if ost: P1, P2 = P[P[:, 0] > 27], P[P[:, 0] < -27]
        for q_ in ((P1, P2) if ost else (P,)):
            if len(q_) > 1: H.kurtyna_luk(q_, zk + .9, .2 if ost else zk - dz + .8, g, 3.6, 3.2)
        for sgn in (1, -1):                                                      # głazy i zieleń na brzegach mis
            for _ in range(2): x, y, r = cx + sgn * (w + g.uniform(3, 14)), c[1] + g.uniform(-.2, .5) * dy, g.uniform(2.2, 4.6); N.obrotowa(x, y, [(zk - 2.5, r * 1.1, H.SKALA_J), (zk + r * .35, r, H.SKALA_J), (zk + r * .85, r * .45, H.SKALA), (zk + r * .95, 0.0, None)], 6)
            x = cx + sgn * (w + 9) + g.uniform(-4, 5, 4); y = c[1] + g.uniform(-.55, .5, 4) * (dy + 20); hh = g.uniform(5, 12, 4); N.drzewa(x, y, np.full(4, zk), hh * .42, hh, g, 'gesta', None, .2, 'oranzeria', .8)
        E.ludzie([(cx + sgn * (w + 4), yk - 3.5 - q, zk + .6) for sgn in (1, -1) for q in (0, 4.5)], k)
    # wejście między strugami, stawy, schody do wody
    E.wejscie(0, 170, 0, 90, 46, 22, 34, jezyk=0)
    for sgn in (1, -1):
        st = E.faluj(E.elipsa(42, 19, 18, sgn * 74, 199, 2.3, sgn * -.22), 2.5, 3, .5); E.basen(st, .1, 1.5, m=E.BASEN_C, przelew=None); E.palma_w_donicy([(sgn * 27, y, 0) for y in (182, 196, 210, 224)], (9, 13), 3, 1.6)
        A = E.elipsa(92, 44, 30, sgn * 268, 232, 2.3, sgn * -.2); E.warstwa(A, 0, 13, wysun=4.5, szklo=.6, swiatlo=E.CIEPLA, posadzka=E.DREWNO); E.taras_z_basenem(E.odsun(A, 3.0, True), 13, E.faluj(E.elipsa(56, 18, 26, sgn * 272, 240, 2.1, sgn * -.2), 3.5, 3, .6), 21 + sgn, 18, 46, przelew=(0, 1))
        for j in range(2): x, y = sgn * (140 + j * 22), 236 - j * 6; E.markiza([(x - 9, y - 8, 9), (x + 9, y - 8, 5.5), (x + 9, y + 8, 9), (x - 9, y + 8, 5.5)], E.TKANINA[0 if j else 3])
    H.zycie(np.array([(-24, 172), (24, 172), (60, 292), (-60, 292)]), .1, 40, 14, 1.0)
    if teren != 'dol': E.schody(-50, 50, 296, 314, -6, 0, 8); E.pomost([(-78, 300), (-92, 345), (-80, 398)], 5.5); E.jacht(-110, 362, 62, 1.75, 3); E.jacht(-58, 352, 36, 1.4, 8, zagle=True); E.pomost([(84, 300), (96, 352)], 4.5); E.jacht(114, 338, 44, 1.5, 6)


def tyl_na_stoku(DA, DB, cof, nach=.46):
    """Tył na stoku (przyjęty stok 25° od 40 m za licem, jak w studiu): przypory pod przewieszonymi muszlami, ogrody u ich stóp
    i oświetlony most od miasta na mostek z basenem."""
    def zt(y): d = max(0.0, -40.0 - y); s = min(1.0, d / 160); return nach * d * s * s * (3 - 2 * s)
    for D in (DA, DB):
        for th in (222, 250, 278):
            zs = D.H * (.60 if th == 250 else .5); a = D.punkt(zs, [th], 3.0)[0]; out = D.punkt(zs, [th], 63.0)[0] - a; b = a + out * 1.25 + (0, -45); zb = zt(b[1])
            R.rura(R.krzywa([(*a, zs), (*(a + out * .95 + (0, -8)), zs * .7 + zb * .3 + 18), (*b, zb - 5)], 8), np.linspace(5.0, 9.5, 9), E.BIEL, 6, (False, False))
            N.obrotowa(b[0], b[1], [(zb - 45, 31, E.PIASKOWIEC), (zb + 2.0, 31, E.CIEPLA), (zb + 2.7, 31.6, E.BIEL), (zb + 4.2, 31.6, E.BIEL), (zb + 4.2, 30.4, None)], 14); E.ogrod(E.elipsa(29, 29, 14, b[0], b[1]), zb + 3.2, int(th) + D.s, 9.0, (8, 16))
    z = Z_MOSTKA; yb = 80 - cof * z / E.WARSTWA - 24; xs = (DB.punkt(z, [180])[0][0] + DA.punkt(z, [180])[0][0]) / 2; y1 = yb - 29; ye = y1
    while zt(ye) < z - 1 and ye > y1 - 700: ye -= 10
    N.obrotowa(xs, ye, [(z - 60, 36, E.PIASKOWIEC), (z - 1.6, 36, E.CIEPLA), (z - .9, 36.6, E.BIEL), (z + 1.2, 36.6, E.BIEL), (z + 1.2, 35.6, E.BIEL), (z, 35.6, E.POSADZKA), (z, 0.0, None)], 16); q = E.elipsa(30, 30, 8, xs, ye); E.palma_w_donicy(np.column_stack([q, np.full(8, z)]), (9, 13), 4, 1.6)      # plac u wejścia od miasta
    ye -= 8; P = np.array([(xs - 13, ye), (xs + 13, ye), (xs + 13, y1), (xs - 13, y1)])
    E.profil(P, [(-2.5, z - 5.5, E.SPOD), (0, z - 4, E.CIEPLA), (.7, z - 3.2, E.BIEL), (.7, z + 1.25, E.BIEL), (0, z + 1.25, E.BIEL), (0, z, None)], True); E.pokrywa(E.odsun(P, -2.5, True), z - 5.5, E.SPOD, True); E.pokrywa(P, z + .02, E.POSADZKA)
    ys = np.arange(y1 - 20, ye + 20, -34.0); E.palma_w_donicy([(xs + s * 10, y, z) for y in ys for s in (1, -1)], (8, 12), 9, 1.5); H.zycie(E.odsun(P, -3, True), z + .1, 60, 19, .5)
    for y in np.arange(y1 - 70, ye + 30, -95.0):
        if zt(y) < z - 12: N.pudlo(xs - 4, xs + 4, y - 3, y + 3, zt(y) - 12, z - 5.5, E.BIEL, 'dg')


def geometria(teren='stok', wyn=None, cofniecie=None, wysokosc=495.0):
    cof = float(cofniecie) if cofniecie is not None else (14.0 if teren == 'stok' else 7.0); Hh = float(wysokosc); DA, DB = Dlon(1, Hh - KAPTUR - 2, cof), Dlon(-1, (Hh - KAPTUR - 2) * .79, cof)
    muszla(DA, 9); muszla(DB, 8); H.zamknij(wyn, 'Kaskada · muszle'); tarasy(DA, 11); tarasy(DB, 23); H.zamknij(wyn, 'Kaskada · tarasy'); dolina(DA, DB, cof, teren)
    if teren == 'stok': tyl_na_stoku(DA, DB, cof)
    H.zamknij(wyn, 'Kaskada · dolina i wejście')
    yb = 80 - cof * Z_MOSTKA / E.WARSTWA
    for D in (DA, DB):                                                           # światło na ścianach doliny i na szczytach
        c = D.srodek(D.H); E.lampa((c[0], c[1] + 10, D.H + 5), (0, -.75, .65), 5.0, (50, 14), (1.0, .62, .34))           # wnętrze zagiętej muszli
        c = D.punkt(Z_MOSTKA + 40, [176], 30)[0]; E.lampa((c[0], c[1] + 20, Z_MOSTKA + 12), (D.s * .75, -.2, .6), 4.5, (60, 20), (1.0, .62, .34)); c = D.punkt(60, [150], 40)[0]; E.lampa((c[0], c[1], 40), (D.s * .5, -.5, .7), 2.2, (50, 16), (1.0, .62, .34))


def zbuduj(teren='stok', cofniecie=None, wysokosc=495.0):
    wyn = []; geometria(teren, wyn, cofniecie, wysokosc); return wyn + E.zamknij_ekrany()
