# KASYNO „WACHLARZ” — flagowiec miasta rozrywki, najwyższy budynek (1500 m).
# Jeden gest: dziewięć ostrych liści z jednego zawiasu, odgiętych jak pióropusz; środkowy najwyższy i najbliżej wody. Piętra w liściach są poziome
# (warstwy co 14 m między białymi kantami), górna trzecia część gładka. W zawiasie sala główna za prawdziwą szybą, nad nią pas ekranu.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty, pion, los
import kasyno_czesci as C

OPIS = dict(nazwa='Kasyno „Wachlarz”', zespol='kasyna', rola='dominanta', teren='taras', przod=330.0, promien=560.0, odmiany=1, budzet=60000)

pi, rad = math.pi, math.radians
ILE, ZH, R0, ZD = 9, 104.0, 44.0, 142.0              # liści, wysokość zawiasu, promień nasady, dach cokołu
TW, WW = (0, .15, .32, .5, .7, .86, 1), (30, 82, 106, 80, 60, 35, 0)      # szerokość liścia wzdłuż długości
PASY = (12, 27, 43)                                  # warstwy, od których zaczynają się trzy pasy salonów z tarasem (wiążą wachlarz w poziomie)
BOW, REC, KANT = 22.0, 4.5, 6.5                      # wybrzuszenie ku wodzie, cofnięcie szkła, szerokość białego kantu


class Lisc:
    """Liść k (−4…4): krawędzie jako krzywe, z nich poziome przekroje, bo piętra mają być poziome także w pochylonym liściu."""
    def __init__(self, k, H):
        sk = H / 1500.0; self.k = k; L = (H - ZH - R0) - 58 * abs(k) ** 1.42 * sk; v = np.linspace(0, 1, 300); th = rad(k * 6.6) + rad(k * 3.0) * v ** 1.6; wd = R.wart(TW, WW, v) * (.55 + .45 * sk); d = R0 + L * v
        cx, cz, cy = d * np.sin(th), ZH + d * np.cos(th), 30 - 22 * abs(k) + 70 * sk * v ** 2.4 - BOW * np.sin(pi * v) ** .7; self.v = v; self.E = []
        for s in (-1, 1): self.E.append((cx + s * wd / 2 * np.cos(th), cy, np.maximum.accumulate(cz - s * wd / 2 * np.sin(th))))
        self.zt = float(cz[-1]); self.sk = sk

    def rzad(self, z):
        (xl, yl, zl), (xr, yr, zr) = self.E; a, b = np.interp(z, zl, self.v), np.interp(z, zr, self.v); f = lambda s, q: float(np.interp(s, self.v, q))
        return np.array((f(a, xl), f(a, yl))), np.array((f(b, xr), f(b, yr))), (a + b) / 2

    def gr(self, vm): return max(7.0, 26 - 18 * vm)

    def pkt(self, z, u, dy=0.0, m=None):
        """Punkty przekroju na wysokości z: u 0…1 od lewej krawędzi, albo `m` — metry od krawędzi (ujemne: od prawej)."""
        a, b, vm = self.rzad(z); sz = max(float(np.linalg.norm(b - a)), .01)
        if m is not None: m = np.minimum(np.abs(np.asarray(m, float)), sz * .46) * np.sign(m); u = np.where(m >= 0, m / sz, 1 + m / sz)
        u = np.asarray(u, float); p = a + (b - a) * u[:, None]; y = p[:, 1] + BOW * math.sin(pi * vm) ** .7 * (1 - (2 * u - 1) ** 2) + dy; return np.column_stack([p[:, 0], y, np.full(len(u), float(z))])

    def szer(self, z): a, b, _ = self.rzad(z); return float(np.linalg.norm(b - a))


def lisc(k, H, g):
    """Jeden liść: warstwy pięter, gładka górna trzecia część, kanty z linią gestu, tył z żebrami."""
    Q = Lisc(k, H); zt = Q.zt; ile = int(round(.60 * (zt - ZD) / E.WARSTWA)); zA = ZD + ile * E.WARSTWA; akc = E.KORAL if k == 0 else E.CIEPLA; wn = lambda z, n=5: np.linspace(KANT / max(Q.szer(z), 14), 1 - KANT / max(Q.szer(z), 14), n)
    # warstwy: szkło w cieniu, listwa, biały okap, taras; co piąta półka wysunięta i z zielenią
    G, B = [], []
    for j in range(ile):
        z = ZD + j * E.WARSTWA; pas = j in PASY and j + 2 < ile and Q.szer(z) > 34; pod = (j + 1) in PASY and j + 3 < ile and Q.szer(z + 14) > 34; polka = j % 5 == 4; out = 3.2 if polka else 0.0; u = wn(z + 7)
        if (j - 1) in PASY and j + 1 < ile and Q.szer(z - 14) > 34: continue
        if pas:                                                              # salon na dwie warstwy, cofnięty w głąb liścia: od spodu i z boków biel, w głębi ciepła ściana
            gl = REC + min(11.0, Q.gr(Q.rzad(z + 10)[2]) - REC - 4.5); G += [Q.pkt(z, u, -gl), Q.pkt(z + 21.0, u, -gl), Q.pkt(z + 22.6, u, 1.0), Q.pkt(z + 29.2, u, 1.0)]; B += [E.SALA, E.SPOD, E.BIEL, E.POSADZKA]; sr_ = Q.pkt(z, np.array((.5,)))[0]
            for q in (u[:1], u[-1:]): a_, b_ = Q.pkt(z, q, -REC - .6)[0], Q.pkt(z, q, -gl)[0]; czworokaty([[a_, b_, b_ + (0, 0, 21.0), a_ + (0, 0, 21.0)]], E.BIEL, sr_ - a_)
            n = max(2, int(Q.szer(z) / 13)); p = Q.pkt(z + .4, g.uniform(.08, .92, n), -gl * .55); h = g.uniform(7, 11, n); N.drzewa(p[:, 0], p[:, 1], p[:, 2], h * .42, h, g, 'gesta', None, .12, 'oranzeria', .4); E.ludzie(Q.pkt(z + .5, g.uniform(.1, .9, n * 2), -2.5), j + k * 5)
            continue
        if pod:                                                              # taras pod salonem: wysunięty, z basenem na całą szerokość liścia i ścianą wody na czole
            G += [Q.pkt(z, u, -REC), Q.pkt(z + 8.2, u, -REC), Q.pkt(z + 9.1, u, 10.0), Q.pkt(z + 15.2, u, 10.0), Q.pkt(z + 15.2, u, 8.8), Q.pkt(z + 14.7, u, 8.6), Q.pkt(z + 14.7, u, 1.5)]; B += [E.SZKLO, E.CIEPLA, E.PRZELEW, E.BIEL, E.BIEL, E.BASEN, E.DREWNO]
            continue
        G += [Q.pkt(z, u, -REC), Q.pkt(z + 8.2, u, -REC), Q.pkt(z + 9.1, u, out), Q.pkt(z + 15.2, u, out)]; B += [E.SZKLO, E.CIEPLA if polka else E.CICHA, E.BIEL, E.POSADZKA]
        if polka and Q.szer(z) > 40:
            p = Q.pkt(z + 15.2, u, out + .3); E.zwisy(p[:2, :2] if j % 2 else p[-2:, :2], z + 15.0, (7, 15), 9.0, .9); q = Q.pkt(z + 14.1, g.uniform(.2, .8, 5), -1.5); E.ludzie(q, j + k * 7)
    G.append(Q.pkt(zA, wn(zA), -REC)); B = [K(q) for q in B]; plat(np.stack(G, 0), lambda i, j: B[i], (0, 1, .3), 30)
    # górna trzecia część: gładka porcelana z trzema szczelinami okien, zbiega się w ostrze
    zs = np.append(np.arange(zA, zt - 20, 30.0), zt - .2); uu = np.array((0, .20, .26, .47, .53, .74, .80, 1.0)); S = []
    for z in zs: w_ = max(Q.szer(z), 14); a = min(KANT / w_, .45); S.append(Q.pkt(z, a + (1 - 2 * a) * uu, -REC if z == zA else 0.0))
    S = np.stack(S, 0); nz = len(zs); plat(S, lambda i, j: K(E.SZKLO if j % 2 and i < nz - 4 else E.MACICA), (0, 1, .1), 30)
    # kanty: mosiądz, szczelina światła, biała krawędź, linia gestu od jednej trzeciej wysokości
    zr = np.append(np.arange(ZD, zt - 16, 34.0), zt - .2); prog = ZD + (zt - ZD) * .33
    for s in (1, -1):
        W = []
        for z in zr:
            vm = Q.rzad(z)[2]; gr = Q.gr(vm); w_ = Q.szer(z); e1, e2 = min(2.2, w_ * .2), min(KANT, w_ * .45); p = Q.pkt(z, None, 0, np.array((s * 1e-6, s * e1, s * e2))); a = p[0]
            W.append([a - (0, gr, 0), a - (0, gr * .62, 0), a - (0, gr * .22, 0), a + (0, 2, 0), p[1] + (0, 2, 0), p[2] + (0, 2, 0), p[2] - (0, REC + .6, 0)])
        plat(np.array(W), lambda i, j: K((E.ZLOTO, akc if zr[i] >= prog else E.BIEL, E.BIEL, E.BIEL, akc if zr[i] >= prog else E.BIEL, E.BIEL)[j]), (-s, .6, 0), 25)
    # tył: gładka porcelana, cztery żebra zbiegające się ku ostrzu, między nimi szczeliny okien
    zb = np.append(np.linspace(ZD, zt - 40, 19), zt - .2); T = np.stack([Q.pkt(z, np.linspace(0, 1, 5), -Q.gr(Q.rzad(z)[2])) for z in zb], 1); plat(T, E.MUSZLA, (0, -1, 0), 40); n = E.normalne_siatki(T); n = -n if n[..., 1].sum() > 0 else n
    E.zebra_platka(T, n, 4, (7.0, 5.0), E.BIEL, .02, .92, 1); return Q


def mostki(L, H, g):
    """Poziome mostki z basenem przelewowym tam, gdzie między liśćmi jest już pusto."""
    for zf in (.50, .59, .68):
        z = round(H * zf / E.WARSTWA) * E.WARSTWA + ZD % E.WARSTWA + 1.2
        for a, b in zip(L, L[1:]):
            if z > min(a.zt, b.zt) - 60: continue
            pa, pb = a.pkt(z, np.array((1.0,)))[0], b.pkt(z, np.array((0.0,)))[0]; d = pb[0] - pa[0]
            if d < 12 or d > 130: continue
            ga, gb = a.gr(a.rzad(z)[2]), b.gr(b.rzad(z)[2]); P = np.array([(pa[0] - 3, pa[1] - ga * .7), (pb[0] + 3, pb[1] - gb * .7), (pb[0] + 3, pb[1] + 15), (pa[0] - 3, pa[1] + 15)]); N.bryla(P, z - 8.5, z, E.BIEL, E.DREWNO, E.BASEN)      # gruba płyta ze świecącym szklanym dnem
            czworokaty([[(*P[3], z - 8.5) + np.array((0, .15, 0)), (*P[2], z - 8.5) + np.array((0, .15, 0)), (*P[2], z + .55) + np.array((0, .15, 0)), (*P[3], z + .55) + np.array((0, .15, 0))]], E.PRZELEW, (0, 1, 0))
            c = P.mean(0); bas = c + (P - c) * (.88, .62) + (0, 3.6); E.basen(bas, z, .9, przelew=(0, 1)); N.tasma(P[:2][::-1], z, P[:2][::-1], z + 1.2, E.BIEL, False, 1.0); N.tasma(P[:2], z, P[:2], z + 1.2, E.BIEL, False, 1.0)
            q = g.uniform(0, 1, (6, 1)); E.ludzie(np.column_stack([P[0] + (P[1] - P[0]) * q + (0, 2.2), np.full(6, z)]), int(z) + a.k)


def sala(y0=178.0, z0=28.0, szer=110.0, wys=92.0, gleb=78.0):
    """Sala główna w zawiasie: łuk z prawdziwą szybą dzieloną jak wachlarz, w środku stoły, galerie i żyrandole."""
    u, h = C.luk(1, 1, 20); pk = lambda sx, sz, y: np.column_stack([u * sx, np.full(len(u), float(y)), z0 + h * sz]); ys = y0 - 6; yk = y0 - gleb; sr = (0, y0 - gleb / 2, z0 + wys * .4)
    plat(np.stack([pk(szer, wys, y0), pk(szer + 4, wys + 2, y0 + 1.5), pk(szer + 7, wys + 3.5, y0 + 1.5), pk(szer + 16, wys + 8, y0)], 0), lambda i, j: K((E.KORAL, E.ZLOTO, E.BIEL)[i]), (0, 1, 0), 30)      # czoło łuku
    plat(np.stack([pk(szer + 16, wys + 8, y0), pk(szer + 16, wys + 8, yk - 6)], 0), E.BIEL, ('od', sr), 40); plat(np.stack([pk(szer, wys, y0), pk(szer, wys, ys)], 0), E.BIEL, ('do', sr), 40)
    S = pk(szer, wys, ys); C.wachlarz_szyb(S[::-1], (0, ys, z0))
    for i in range(2, 19, 2): R.rura([(0, ys + .3, z0), S[i] + (0, .3, 0)], .55, E.ZLOTO, 3, (False, False))
    for f in (.34, .67): q = pk(szer * f, wys * f, ys + .3); R.rura(q, .45, E.ZLOTO, 3, (False, False))
    N.obrotowa(0, ys + .5, [(z0, 7.5, E.ZLOTO), (z0 + 3.2, 5.5, E.CIEPLA), (z0 + 4.2, 3.0, E.ZLOTO), (z0 + 4.8, 0.0, None)], 12)                # nasada wachlarza szyb
    rz = (ys - .5, ys - 22, ys - 24.5, ys - 46, ys - 48.5, yk); plat(np.stack([pk(szer, wys, y) for y in rz], 0), lambda i, j: K((E.MACICA, E.KORAL, E.MACICA, E.KORAL, E.SALA2)[i]), ('do', sr), 40)
    Bk = pk(szer, wys, yk); C.wachlarz_szyb(Bk[::-1], (0, yk, z0), E.SALA); hw = szer / 2
    czworokaty([[(-hw, yk, z0 + .2), (hw, yk, z0 + .2), (hw, ys, z0 + .2), (-hw, ys, z0 + .2)]], E.TKANINA[4], (0, 0, 1)); czworokaty([[(-hw * .78, yk + 8, z0 + .3), (hw * .78, yk + 8, z0 + .3), (hw * .78, ys - 6, z0 + .3), (-hw * .78, ys - 6, z0 + .3)]], E.POSADZKA, (0, 0, 1))
    for i, zg in enumerate((z0 + 22, z0 + 44)):                               # galerie w głębi
        w_ = hw * (.93 - .16 * i); N.pudlo(-w_, w_, yk, yk + 15 - 3 * i, zg - 1.6, zg, E.BIEL, 'd'); czworokaty([[(-w_, yk + 15.1 - 3 * i, zg - 1.6), (w_, yk + 15.1 - 3 * i, zg - 1.6), (w_, yk + 15.1 - 3 * i, zg - .5), (-w_, yk + 15.1 - 3 * i, zg - .5)]], E.CIEPLA, (0, 1, 0))
        p = los(i, 5).uniform((-w_ + 2, yk + 2), (w_ - 2, yk + 12 - 3 * i), (26, 2)); E.ludzie(np.column_stack([p, np.full(26, zg)]), i + 30)
    T = np.array([(x + dx, y + dy) for x in (-36, -17, 17, 36) for y in (yk + 23, yk + 43, yk + 61) for dx, dy in ((-4.5, 0), (4.5, 0), (0, 5.5))]); C.stoly(T, z0 + .3, 3, 2.3)
    czworokaty([[(-5, yk, z0 + .34), (5, yk, z0 + .34), (5, ys, z0 + .34), (-5, ys, z0 + .34)]], C.DYWAN, (0, 0, 1))
    for h in (13.0, 28.0, 43.0):                                              # loże wzdłuż obu ścian sklepienia, na trzech wysokościach
        xw = hw * math.sqrt(max(1 - ((h - 1.5) / wys) ** 2, 0)) - .5
        for s in (1, -1):
            N.pudlo(*sorted((s * (xw - 8.5), s * xw)), yk + 16, ys - 5, z0 + h - 1.5, z0 + h, E.BIEL, ''); czworokaty([[(s * (xw - 8.55), yk + 16, z0 + h - 1.5), (s * (xw - 8.55), ys - 5, z0 + h - 1.5), (s * (xw - 8.55), ys - 5, z0 + h - .7), (s * (xw - 8.55), yk + 16, z0 + h - .7)]], E.CIEPLA, (-s, 0, 0))
            czworokaty([[(s * (xw - .3), yk + 16, z0 + h), (s * (xw - .3), ys - 5, z0 + h), (s * (xw - 1.6), ys - 5, z0 + h + 6.5), (s * (xw - 1.6), yk + 16, z0 + h + 6.5)]], E.SALA, (-s, 0, 0))
            yy = np.arange(yk + 21, ys - 8, 9.0); E.ludzie(np.column_stack([np.full(len(yy) * 2, s * (xw - 5)) + los(int(h)).uniform(-2.5, 2.5, len(yy) * 2), np.repeat(yy, 2) + los(int(h), 2).uniform(-3, 3, len(yy) * 2), np.full(len(yy) * 2, z0 + h)]), int(h) + s)
            for y in yy[::2]: E.lampion((s * (xw - 4.5), y, z0 + h + 4.6), .8, n=5)
    for i in range(1, 20, 2): R.rura([(0, yk + .4, z0 + 2), Bk[i] + (0, .4, 0)], .5, E.ZLOTO, 3, (False, False))
    N.obrotowa(0, yk + 7, [(z0 + .3, 15, E.DREWNO), (z0 + 1.5, 15.5, E.ZLOTO), (z0 + 1.5, 12.5, E.TKANINA[2]), (z0 + 1.2, 12, E.DREWNO), (z0 + 1.2, 4, E.ZLOTO), (z0 + 9, 2.2, E.CIEPLA), (z0 + 10.5, 4.5, E.ZLOTO), (z0 + 11, 0.0, None)], 16)      # okrągły bar w głębi
    C.zyrandol((0, ys - 34, z0 + wys * .95), 15.0, 9, 17.0, 3)
    for x in (-30, 30): C.zyrandol((x, ys - 26, z0 + wys * .78), 7.5, 7, 13)
    p = los(8).uniform((-hw + 4, yk + 14), (hw - 4, ys - 3), (70, 2)); E.ludzie(np.column_stack([p, np.full(70, z0 + .3)]), 12)
    E.lampa((0, ys - 26, z0 + 1), (0, -.1, 1), 7.0, (70, 40), (1.0, .56, .30)); E.lampa((0, yk + 6, z0 + 50), (0, 1, -.25), 2.5, (60, 30), (1.0, .62, .36))


def cokol(H, ekran=True):
    """Trzy stopnie tarasów, sala w łuku, portal, ekran nad łukiem, baseny po obu stronach, ogród wokół nasady liści."""
    kat = lambda rx: 90 - math.degrees(math.acos((61.0 / rx) ** 1.3))                       # łuk kończy się na ścianie sali (x = 61)
    el = lambda rx, ry, n=56, a=None: E.elipsa(rx, ry, n, 0, 20, 2.6) if a is None else E.elipsa(rx, ry, n, 0, 20, 2.6, 0, 90 + kat(rx), 450 - kat(rx))
    A = E.faluj(el(270, 182, 64), 2.6, 9); C.pas(A, 0, 14, .64, 6, swiatlo=E.CIEPLA, cof=9); C.pas(E.odsun(A, -8, True), 14, 14, .58, 5.5, cof=40, posadzka=E.DREWNO); E.pokrywa(el(232, 156, 40), 28.05, E.POSADZKA)
    for i in range(3): C.pas(el(226 - 5 * i, 150 - 5 * i, 52, 12.5), 28 + 14 * i, 14, .58, 5.0 if i < 2 else 6.5, False, E.CIEPLA if i == 2 else E.CICHA, cof=6 if i < 2 else 18, okna=E.SZKLO_C if i == 1 else E.SALA2)      # sale gry: ciągłe ciepłe pasy, nie mozaika mieszkań
    for i in range(4): C.pas(el(198 - 5 * i, 128 - 4 * i, 48, 15.5), 70 + 14 * i, 14, .58, 5.0, False, E.CICHA, cof=6, okna=E.SALA2 if i % 2 else E.SZKLO_C)
    Kr = el(186, 118, 48); C.pas(Kr, 126, 16, .22, 5.0, True, E.CIEPLA, cof=14); E.pokrywa(el(176, 110, 40), ZD + .05, E.TRAWA)
    if ekran: E.pas_ekranu('Wachlarz, pas nad salą', E.elipsa(186, 118, 34, 0, 20, 2.6, 0, 24, 156), 130.6, 141.0, wysun=5.9, plansza='fala', moc=.7)
    sala()
    # kołnierz zawiasu i ogród na dachu
    kl = E.elipsa(80, 80, 36, 0, -24)                                         # zawias jak klejnot: przeszklona latarnia w mosiężnej oprawie z dwiema liniami światła
    E.profil(kl, [(0, ZD, E.ZLOTO), (2.5, ZD + 3.0, E.CIEPLA), (2.5, ZD + 4.4, E.ZLOTO), (-1.5, ZD + 6.0, E.SALA), (-1.5, ZD + 33.0, E.ZLOTO), (2.0, ZD + 35.0, E.CIEPLA), (2.0, ZD + 36.6, E.ZLOTO), (-3.0, ZD + 40.0, E.BIEL), (-12, ZD + 46.0, E.MUSZLA), (-30, ZD + 56, None)], True)
    N.pilastry(E.odsun(kl, -1.5, True), ZD + 6.0, ZD + 33.0, 13.0, 1.3, 3.2, E.ZLOTO, True)
    g = los(5); q = E.punkty_w(el(172, 106, 40), 330, 5, 4.0); q = q[((q[:, 0] / 90) ** 2 + ((q[:, 1] + 24) / 90) ** 2 > 1)]; h = g.uniform(8, 16, len(q)); N.drzewa(q[:, 0], q[:, 1], np.full(len(q), ZD), h * .42, h, g, 'gesta', None, .1, 'oranzeria', .7)
    E.zwisy(E.elipsa(192, 124, 30, 0, 20, 2.6, 0, 170, 370), ZD, (6, 13), 17, .5)
    # ogrody na stopniu 70 i baseny na stopniu 28
    for a0 in (24, 196, 262, 318): q = np.concatenate([E.elipsa(214, 138, 10, 0, 20, 2.6, 0, a0, a0 + 34), E.elipsa(203, 131, 10, 0, 20, 2.6, 0, a0, a0 + 34)[::-1]]); E.ogrod(q, 70, a0, 8.0, (6, 12)); E.zwisy(E.elipsa(222, 146, 8, 0, 20, 2.6, 0, a0, a0 + 34), 70, (6, 14), 12, .8)
    for s in (1, -1):
        a = 90 - s * 47; bas = E.faluj(E.elipsa(46, 9.5, 30, 244 * math.cos(rad(a)), 20 + 166 * math.sin(rad(a)), 2.0, rad(a + 90)), 1.6, 3, .5); E.basen(bas, 28.1, 1.2, przelew=(s * .5, 1)); E.plaza_basenowa(bas, 28.2, 8.0, 2.6, 1, 4 + s, rad(a))
        q = E.elipsa(247, 166, 12, 0, 20, 2.6, 0, a - 30, a + 30)[:, :2]; E.palma_w_donicy(np.column_stack([q[::2], np.full(len(q[::2]), 28.1)]), (8, 12), 3 + s); p = E.elipsa(240, 160, 40, 0, 20, 2.6, 0, a - 34, a + 34); E.ludzie(np.column_stack([p + los(s + 2).uniform(-5, 5, p.shape), np.full(len(p), 28.1)]), 5 + s)
        for j in range(3): b = rad(90 - s * (16 + j * 5.5)); x, y = 246 * math.cos(b), 20 + 163 * math.sin(b); E.markiza([(x - 8, y - 7, 28 + 9), (x + 8, y - 7, 28 + 6), (x + 8, y + 7, 28 + 9), (x - 8, y + 7, 28 + 6)], E.TKANINA[(0, 1, 3)[j]])
    q = los(3).uniform((-52, 176), (52, 196), (40, 2)); E.ludzie(np.column_stack([q, np.full(40, 28.1)]), 21)
    # portal, podjazd z fontanną, palmy
    for s in (1, -1):                                                         # dwa biegi schodów paradnych po bokach portalu: oświetlona droga z podjazdu do sali
        E.schody(*sorted((s * 33, s * 59)), 188, 244, 0, 28, 28, E.BIEL)
        for x in (s * 33, s * 59): czworokaty([[(x, 188, 28), (x, 244, 0), (x, 244, 1.5), (x, 188, 29.5)]], E.CIEPLA, (1 if abs(x) > 40 else -1) * s * np.array((1.0, 0, 0))); czworokaty([[(x, 188, 28), (x, 244, 0), (x, 244, 1.5), (x, 188, 29.5)]], E.BIEL, (-1 if abs(x) > 40 else 1) * s * np.array((1.0, 0, 0)))
        N.obrotowa(s * 46, 249, [(0, 3.0, E.BIEL), (15, 1.7, E.ZLOTO), (16, 2.6, E.ZLOTO), (16.6, 0.0, None)], 8); E.lampion((s * 46, 249, 20.0), 3.0, n=8); yl = los(s + 4).uniform(190, 242, 14); E.ludzie(np.column_stack([los(s + 3).uniform(s * 46 - 11, s * 46 + 11, 14), yl, np.ceil((244 - yl) / 2) * 1.0]), 40 + s)
        for x, d in ((s * 33, -s), (s * 59, s)): czworokaty([[(x, 188, 0), (x, 244, 0), (x, 244, 0), (x, 188, 28)]], E.BIEL, (d, 0, 0))
    E.wejscie(0, 208, 0, 90, 52, 27, 34, akcent=E.KORAL, jezyk=15); C.podjazd(0, 266, 78, 46, 12, aut=12, ziarno=3); C.fontanna(0, 266, .1, 27, 10, 26)
    for s in (1, -1): E.palma_w_donicy([(s * 34, y, 0) for y in (214, 226)] + [(s * (92 + 15 * j), 262 + 13 * (j % 2), 0) for j in range(4)], (11, 16), 3 + s, 1.9); E.basen(np.array([(s * 110 - 26, 214), (s * 110 + 26, 214), (s * 110 + 26, 222), (s * 110 - 26, 222)]), .1, .8)
    p = E.punkty_w(np.array([(-90, 212), (90, 212), (120, 318), (-120, 318)]), 130, 14, 1.0); p = p[np.hypot(p[:, 0], (p[:, 1] - 266) * 1.3) > 34]; E.ludzie(np.column_stack([p, np.full(len(p), .1)]), 9)


def zbuduj(teren='taras', wysokosc=1500.0, korzen=None, ekran=True):
    H = float(wysokosc); g = los(41); L = []; wyn = []
    for k in (-4, 4, -3, 3, -2, 2, -1, 1, 0): L.append(lisc(k, H, g))
    wyn.append(E.czesc('Wachlarz · liście')); L.sort(key=lambda q: q.k); mostki(L, H, g); wyn.append(E.czesc('Wachlarz · mostki')); cokol(H, ekran)
    if teren != 'dol': C.nabrzeze(OPIS['przod'] - 14, 70)
    wyn.append(E.czesc('Wachlarz · cokół'))
    if korzen or (korzen is None and teren == 'dol'): E.korzen(E.elipsa(230, 150, 40, 0, 20, 2.6), 118, 6); wyn.append(E.czesc('Wachlarz · korzeń'))
    for x in (-150, 0, 150): E.lampa((x, 150, ZD + 6), (x * .0015, -.32, 1), 14.0, (90, 16), (1.0, .66, .40))      # światło na nasadzie liści
    return wyn + E.zamknij_ekrany()
