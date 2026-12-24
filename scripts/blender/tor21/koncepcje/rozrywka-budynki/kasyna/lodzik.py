# KASYNO „ŁODZIK” — muszla łodzika stojąca w lagunie (tylko teren „woda”).
# Jeden gest: płaska spirala widziana od wody. Żebra przyrostu co 14 m są tu warstwami, mosiężne przegrody dzielą muszlę na komory-sale, między nimi szkło.
# Paszcza na poziomie wody patrzy w −X, ku nadlatującemu graczowi: wpływa się nią do groty z salą gier na tarasach. W środku spirali szklane oko.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty, pion, los
import kasyno_czesci as C

OPIS = dict(nazwa='Kasyno „Łodzik”', zespol='kasyna', rola='dominanta', teren='woda', przod=240.0, promien=420.0, odmiany=1, budzet=60000)

pi, rad = math.pi, math.radians
G = 3.05                                              # przyrost promienia na obrót
Y = np.array((0, 1.0, 0))


class Muszla:
    def __init__(self, H): self.k = k = H / 540.0; self.C = np.array((-20 * k, 0, 322 * k)); self.Rm = 262 * k
    def r(self, a): return self.Rm * G ** (a / (2 * pi))
    def rs(self, a): return self.r(a) * .44 * (1 + .20 * math.exp(5 * a))
    def e(self, a): q = -pi / 2 - rad(4) - a; return np.array((math.cos(q), 0, math.sin(q)))
    def os(self, a): return self.C + self.e(a) * self.r(a)
    def styczna(self, a): t = self.os(a + .01) - self.os(a - .01); return t / np.linalg.norm(t)

    def prz(self, a, fi, sk=1.0, dr=0.0):
        """Przekrój rury: fi [°] od grzbietu (0) przez bok ku wodzie (90) do szwu (180); `sk` — skala, `dr` — metry na zewnątrz."""
        f = np.radians(np.asarray(fi, float)); e = self.e(a); q = self.rs(a) * sk + np.asarray(dr, float); return self.os(a) + e * (q * np.cos(f))[:, None] + Y * (.8 * q * np.sin(f))[:, None]


def katy(hw, hb): return np.array((-30, 0, 30, 90 - hw, 90 - hw / 3, 90 + hw / 3, 90 + hw, 150, 180, 210, 270 - hb, 270 - hb / 3, 270 + hb / 3, 270 + hb))


BOK = np.array((0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1.0))                  # punkty boków: wysuwane w żebrze, cofane w szkle
SZYBY = (3, 4, 5, 10, 11, 12)


def powloka(M):
    """Rura spirali: żebra przyrostu (co piąte półka, co dziesiąte mosiężna przegroda) i szkło komór między nimi; z tyłu tylko szczeliny."""
    W, Kl = [], []; k = M.k; mu, bi, zl, sz = (K(q) for q in (E.MUSZLA, E.BIEL, E.ZLOTO, E.SZKLO)); wn, ci, cp = K(E.MACICA), K(E.CICHA), K(E.CIEPLA)
    def odcinek(a0, a1, ile, kom, hw0, hw1, ost):
        da = (a1 - a0) / ile
        for q in range(ile + (1 if ost else 0)):
            a = a0 + q * da; hw = hw0 + (hw1 - hw0) * q / ile; fi = katy(hw, 11.0); prz = q % kom == 0; pol = q % 5 == 0; s = (.25 if prz else .17) * da; eps = .7 * k / M.r(a); wys = (2.6 if prz else 1.6 if pol else 1.0) * k
            W.append(M.prz(a - s, fi, 1, BOK * wys)); W.append(M.prz(a + s, fi, 1, BOK * wys)); zb = zl if prz else bi; Kl.append([zl if prz else mu] * 2 + [zb] * 5 + [mu] * 2 + [zb] * 5)
            if ost and q == ile: break
            sw = cp if (prz or pol) else ci; boki = [mu, mu, mu, sw, sw, sw, mu, mu, mu, mu, sw, sw, sw, mu]; Kl.append(boki); W.append(M.prz(a + s + eps, fi, 1, BOK * -4.0 * k)); gl = [mu] * 14
            for j in SZYBY: gl[j] = sz
            Kl.append(gl); W.append(M.prz(a + da - s - eps, katy(hw + (hw1 - hw0) / ile, 11.0), 1, BOK * -4.0 * k)); Kl.append(boki)
    odcinek(-3.8 * pi, -2 * pi, 40, 5, 20, 38, False); odcinek(-2 * pi, 0, 120, 10, 38, 52, True); Kl = Kl[:len(W) - 1]
    plat(np.stack(W, 0), lambda i, j: Kl[i][j], ('od', tuple(M.C)), 36, zv=True)
    # linia gestu: szew spirali od oka do paszczy
    a = np.linspace(-3.7 * pi, -.12, 150); R.rura(np.array([M.prz(q, [146], 1, 1.5)[0] for q in a]), max(2.0, 540 * k / 280), E.CIEPLA, 4, (False, False))
    return katy(52, 11.0)


def paszcza(M, fi):
    """Warga z koralowym lakierem i linią we wnęce, wnętrze z macicy perłowej z galeriami po bokach, w głębi tarcza światła z mosiężnymi promieniami.
    W grocie sala gier: tarasy z przeszklonymi salami pod spodem, środkiem dywan na pochylniach, u wody przystań."""
    T = M.styczna(0.0); k = M.k; a_k = -1.0; fi = np.linspace(0, 360, 64, endpoint=False); sr = tuple(M.os(-.45))
    L = [M.prz(0, fi, 1.02) - T * 8 * k, M.prz(0, fi, 1.06) - T * 1 * k, M.prz(0, fi, 1.045) + T * 6.5 * k, M.prz(0, fi, .992) + T * 7.5 * k, M.prz(0, fi, .985) + T * 3.5 * k, M.prz(0, fi, .945) + T * 3.5 * k, M.prz(0, fi, .925) + T * 3.5 * k, M.prz(0, fi, .90) + T * 1.0 * k, M.prz(-.02, fi, .90)]      # warga wysunięta przed ostatnie żebro muszli
    plat(np.stack(L, 0), lambda i, j: K((E.BIEL, E.BIEL, E.BIEL, E.BIEL, C.LAKIER, E.KORAL, E.ZLOTO, E.MACICA)[i]), tuple(T), 30, zv=True)
    aa = np.linspace(-.02, a_k, 15); fi2 = np.linspace(0, 360, 40, endpoint=False); plat(np.stack([M.prz(a, fi2, .90) for a in aa], 0), lambda i, j: K(E.SALA2 if i % 4 == 3 else E.MACICA), ('do', sr), 40, zv=True)
    P = M.prz(a_k, np.linspace(0, 360, 21), .90); C.wachlarz_szyb(P, M.os(a_k), E.SALA2, T); o = M.os(a_k) + T * .6
    for q in P[:-1:2]: R.rura([o, q + T * .6], .7 * k, E.ZLOTO, 3, (False, False))
    R.toczenie(o, T, [(0, 16 * k, E.ZLOTO), (1.5, 13 * k, E.CIEPLA), (2.5, 6 * k, E.ZLOTO), (3, 0, E.ZLOTO)], E.ZLOTO, 16)
    # galerie po obu ścianach, na dwóch wysokościach: półka z balustradą i linią światła, za nią pas przeszklonych sal
    ag = np.linspace(-.10, -.97, 19); zw = np.sin(np.linspace(0, pi, 19)) ** .45                 # półka wyrasta ze ściany i w nią wraca
    for f0, s in ((104, 1), (127, 1), (256, -1), (233, -1)):
        prof = ((-5, 0, E.SPOD), (-1.3, 1, E.CIEPLA), (0, 1, E.BIEL), (.9, 1, E.BIEL), (.9, .94, E.BIEL), (0, .94, E.POSADZKA), (0, .13, E.SALA), (7.5, .13, E.MACICA), (8.3, 0, None))
        W = np.stack([np.stack([M.prz(a, [f0 + s * d], .899 - .085 * gl * w_)[0] for d, gl, _ in prof], 0) for a, w_ in zip(ag, zw)], 0); plat(W, lambda i, j: K(prof[j][2]), ('do', sr), 30)
    # sala gier na tarasach: stopnie po dnie rury, coraz wyżej w głąb muszli
    st = [-.20 - .052 * i for i in range(15)]; S = [M.prz(a, [48], .90)[0] for a in st]; g = los(17); SR = 9.0 * k
    x0, w0, z0 = S[0]; czworokaty([[(x0, -w0, z0), (x0, w0, z0), (x0, w0, -8), (x0, -w0, -8)]], E.PIASKOWIEC, (-1, 0, 0))
    for i in range(len(S) - 1):
        (x0, w0, z0), (x1, w1, z1) = S[i], S[i + 1]; dz = z1 - z0; dl = min(1.45 * dz, x1 - x0 - 2.5)
        czworokaty([[(x0, -SR, z0 + .06), (x1, -SR, z0 + .06), (x1, SR, z0 + .06), (x0, SR, z0 + .06)]], C.DYWAN, (0, 0, 1)); czworokaty([[(x1 - dl, -SR, z0 + .1), (x1, -SR, z1 + .06), (x1, SR, z1 + .06), (x1 - dl, SR, z0 + .1)]], C.DYWAN, (-1, 0, 1))
        for s in (1, -1):
            czworokaty([[(x0, s * SR, z0), (x1, s * SR, z0), (x1, s * w0, z0), (x0, s * w0, z0)]], E.TKANINA[4] if i % 2 else E.POSADZKA, (0, 0, 1))
            for h0, h1, m in ((0, dz - 2.0, E.SALA), (dz - 2.0, dz - 1.4, E.CIEPLA), (dz - 1.4, dz, E.BIEL)): f0, f1 = h0 / dz, h1 / dz; czworokaty([[(x1, s * SR, z0 + h0), (x1, s * (w0 + (w1 - w0) * f0), z0 + h0), (x1, s * (w0 + (w1 - w0) * f1), z0 + h1), (x1, s * SR, z0 + h1)]], m, (-1, 0, 0))
            czworokaty([[(x1 - dl, s * SR, z0), (x1, s * SR, z0), (x1, s * SR, z1 + 1.1), (x1 - dl, s * SR, z0 + 1.1)]], E.BIEL, (0, s, 0)); czworokaty([[(x1 - dl, s * (SR - .05), z0 + .1), (x1, s * (SR - .05), z1 + .1), (x1, s * (SR - .05), z1 + .55), (x1 - dl, s * (SR - .05), z0 + .55)]], E.CIEPLA, (0, -s, 0))
            if i: E.balustrada([(x0 + .5, s * (SR + .4)), (x0 + .5, s * (w0 - 1.5))], z0, 1.2)
            if i < 12: y = s * (w0 - 7.5); xm = (x0 + x1) / 2 + 1; N.obrotowa(xm, y, [(z0, 3.9, E.TKANINA[4]), (z0 + 1.4, 4.1, E.ZLOTO), (z0 + 1.4, 3.0, E.TKANINA[1]), (z0 + .55, 2.8, E.DREWNO), (z0 + .55, 0.0, None)], 8); E.lampion((xm, y, z0 + 4.6), 1.0, n=5)
        if i < 11:
            n = 2 if i > 6 else 3; ys = np.linspace(SR + 9, w0 - 17, n); T_ = np.array([((x0 + x1) / 2 + 1 + (2.5 if j % 2 else -2.5), s * y) for s in (1, -1) for j, y in enumerate(ys)]); C.stoly(T_, z0, 40 + i, 2.3, lampy=True)
            p = g.uniform((x0 + 1.5, SR + 1), (x1 - 2, w0 - 3), (16, 2)) * np.where(g.random((16, 1)) < .5, (1, 1), (1, -1)); E.ludzie(np.column_stack([p, np.full(16, z0)]), 60 + i); q = g.uniform((x0 + 1, -SR + 1), (x1 - dl - .5, SR - 1), (4, 2)); E.ludzie(np.column_stack([q, np.full(4, z0 + .08)]), 90 + i)
            if i % 3 == 1: E.palma_w_donicy([(x0 + 3.2, s * (SR + 4), z0) for s in (1, -1)], (6, 9), i, 1.3)
    # przystań: pokład u stóp tarasów, dywan do samej wody, dwa pylony z latarniami, pomosty i łodzie wpływające do groty
    x0, w0, z0 = S[0]; xp = x0 - 46 * k; N.pudlo(xp, x0, -w0 * .80, w0 * .80, -7.0, -1.0, E.PIASKOWIEC, 'd'); czworokaty([[(xp, -w0 * .80, -.95), (x0, -w0 * .80, -.95), (x0, w0 * .80, -.95), (xp, w0 * .80, -.95)]], E.DREWNO, (0, 0, 1)); czworokaty([[(xp, -SR, -.9), (x0, -SR, -.9), (x0, SR, -.9), (xp, SR, -.9)]], C.DYWAN, (0, 0, 1))
    czworokaty([[(xp - .05, -w0 * .80, -1.9), (xp - .05, w0 * .80, -1.9), (xp - .05, w0 * .80, -1.2), (xp - .05, -w0 * .80, -1.2)]], E.CIEPLA, (-1, 0, 0))
    for s in (1, -1):
        N.obrotowa(xp + 3, s * (SR + 4), [(-1.0, 2.6, E.BIEL), (17.0, 1.5, E.ZLOTO), (18.0, 2.3, E.ZLOTO), (18.6, 0.0, None)], 8); E.lampion((xp + 3, s * (SR + 4), 22.0), 3.0, n=8)
        E.pomost([(xp, s * w0 * .42), (xp - 44 * k, s * w0 * .50)], 5.0, -1.5, 12.0, E.CIEPLA); E.pomost([(xp, s * w0 * .72), (xp - 60 * k, s * w0 * .92)], 5.0, -1.5, 12.0, E.CIEPLA)
        E.jacht(xp - 22 * k, s * w0 * .60, 30 * k, pi + s * .12, 3 + s); E.jacht(xp - 26 * k, s * w0 * .26, 22 * k, pi - s * .05, 6 + s); E.palma_w_donicy([(xp + 8 + 9 * j, s * w0 * .74, -.95) for j in range(4)], (7, 10), 3 + s, 1.4)
    p = g.uniform((xp + 2, -w0 * .7), (x0 - 2, w0 * .7), (46, 2)); E.ludzie(np.column_stack([p, np.full(46, -.9)]), 33); E.jacht(xp - 96 * k, 6.0, 34 * k, .06, 12)
    C.zyrandol(M.prz(-.34, [180], .86)[0], 12 * k, 9, 30 * k, 3)
    for a, f in ((-.56, 168), (-.56, 192), (-.80, 180)): C.zyrandol(M.prz(a, [f], .84)[0], 7 * k, 7, 24 * k)
    E.lampa((x0 + 10, 0, z0 + 2), (.25, 0, 1), 4.2, (60, 70), (1.0, .55, .30)); E.lampa(tuple(S[8] + (0, -S[8][1], 3)), (.5, 0, 1), 3.2, (50, 50), (1.0, .60, .34)); E.lampa(tuple(M.os(-.45) + (0, 0, 20)), (-.3, 0, -1), 2.4, (60, 90), (1.0, .50, .28))


def oko(M):
    """Środek spirali: od wody soczewka z prawdziwej szyby z trzema pokładami sali, z tyłu mosiężna tarcza. Pod okiem półka z basenem przelewowym."""
    k = M.k; c = M.C; r = 56 * k; y0 = 20 * k
    R.toczenie(c + Y * y0, Y, [(0, r + 5 * k, E.BIEL), (5 * k, r + 3 * k, E.ZLOTO), (7 * k, r, E.CIEPLA), (7.5 * k, r - 1.5 * k, E.w.galeria), (20 * k, r * .80, E.w.galeria), (30 * k, r * .50, E.w.galeria), (35 * k, r * .16, E.ZLOTO), (36 * k, 0, E.ZLOTO)], E.BIEL, 24)
    R.toczenie(c + Y * (y0 - 1), Y, [(0, 0, E.SALA2), (.2, r, E.SALA2)], E.SALA2, 24)                # dno sali za szybą
    for i, dz in enumerate((-.52, -.10, .32)):
        z = c[2] + dz * r; w_ = r * math.sqrt(1 - dz * dz) * .92; N.pudlo(c[0] - w_, c[0] + w_, y0 + .5, y0 + 13 * k - 3 * abs(i - 1), z - 1.2, z, E.POSADZKA, 'd'); czworokaty([[(c[0] - w_, y0 + 13.1 * k - 3 * abs(i - 1), z - 1.2), (c[0] + w_, y0 + 13.1 * k - 3 * abs(i - 1), z - 1.2), (c[0] + w_, y0 + 13.1 * k - 3 * abs(i - 1), z - .4), (c[0] - w_, y0 + 13.1 * k - 3 * abs(i - 1), z - .4)]], E.CIEPLA, (0, 1, 0))
        p = los(i, 3).uniform((c[0] - w_ + 2, y0 + 2), (c[0] + w_ - 2, y0 + 10 * k - 3 * abs(i - 1)), (16, 2)); E.ludzie(np.column_stack([p, np.full(16, z)]), 70 + i); C.stoly([(c[0] - w_ * .4, y0 + 6), (c[0] + w_ * .4, y0 + 6)], z, 80 + i, 2.0, False)
    C.zyrandol(c + (0, y0 + 14 * k, r * .78), 6 * k, 7, 14 * k)
    R.toczenie(c - Y * y0, -Y, [(0, r + 5 * k, E.BIEL), (5 * k, r + 2 * k, E.ZLOTO), (8 * k, r * .86, E.MUSZLA), (17 * k, r * .52, E.SZKLO), (20 * k, r * .30, E.ZLOTO), (21 * k, 0, E.ZLOTO)], E.BIEL, 24)
    # półka pod okiem
    z = c[2] - 80 * k; P = E.elipsa(64 * k, 34 * k, 28, c[0], 30 * k); N.bryla(P, z - 3.5, z, E.BIEL, E.DREWNO, E.SPOD); bas = E.elipsa(50 * k, 9 * k, 22, c[0], 54 * k); E.basen(bas, z, 1.0, przelew=(0, 1))
    q = E.elipsa(63 * k, 33 * k, 16, c[0], 30 * k, 2.0, 0, 200, 340); E.balustrada(E.elipsa(63.6 * k, 33.6 * k, 12, c[0], 30 * k, 2.0, 0, 0, 180), z, 1.2)
    p = los(4).uniform((c[0] - 50 * k, 36 * k), (c[0] + 50 * k, 44 * k), (22, 2)); E.ludzie(np.column_stack([p, np.full(22, z)]), 5); E.palma_w_donicy([(c[0] + s * 44 * k, 42 * k, z) for s in (-1, -.5, .5, 1)], (7, 10), 4); E.lezaki(np.column_stack([np.linspace(c[0] - 36 * k, c[0] + 36 * k, 12), np.full(12, 41 * k), np.full(12, z)]), pi / 2)


def wyspa(M):
    """Wyspa-klub pod stopą muszli: dwa stopnie tarasów, na górze ogród z pawilonem pod nawisem muszli, od kanału kaskada basenów do samej wody,
    od lądu portal i most, od wody schody z pomostami."""
    k = M.k; cx = 240 * k; el = lambda rx, ry, n=56, f=.4: E.faluj(E.elipsa(rx * k, ry * k, n, cx, 0, 2.3), 2.5 * k, 8, f); pu = lambda a, rx, ry: (cx + rx * k * math.cos(rad(a)), ry * k * math.sin(rad(a)))
    A, B_ = el(182, 190, 64), el(152, 160); C.pas(A, E.Z_WODY - 3, 13, .50, 5.0, swiatlo=E.CIEPLA, cof=32 * k, posadzka=E.DREWNO, okna=E.PIASKOWIEC); z1 = E.Z_WODY + 10
    C.pas(B_, z1, 14, .60, 5.5, swiatlo=E.CIEPLA, cof=36 * k, okna=E.SALA); z2 = z1 + 14; E.pokrywa(el(120, 128, 40), z2 + .05, E.TRAWA); E.pokrywa(el(156, 164, 40), z1 + .02, E.POSADZKA)
    # pawilon klubu: przeszklony bęben pod dachem-muszlą, wokół niego pierścień posadzki ze stołami
    px, py = cx + 34 * k, 0.0; N.obrotowa(px, py, [(z2, 44 * k, E.DREWNO), (z2 + .3, 44 * k, E.DREWNO), (z2 + .3, 31 * k, E.SALA), (z2 + 10.5, 31 * k, E.CIEPLA), (z2 + 11.3, 31 * k, E.SPOD), (z2 + 11.3, 41 * k, E.BIEL), (z2 + 13.4, 42 * k, E.MUSZLA), (z2 + 19.5, 20 * k, E.MUSZLA), (z2 + 23.5, 7 * k, E.ZLOTO), (z2 + 26.5, 2.0, E.ZLOTO), (z2 + 27, 0.0, None)], 28)
    E.lampion((px, py, z2 + 30.5), 2.6, n=8); t = np.arange(10) * pi / 5 + .3; C.stoly(np.column_stack([px + 37.5 * k * np.cos(t), py + 37.5 * k * np.sin(t)]), z2 + .3, 21, 2.0, True)
    g = los(9); q = E.punkty_w(el(114, 122, 40), 210, 5, 3.0); q = q[(np.hypot(q[:, 0] - px, q[:, 1] - py) > 50 * k) & (np.abs(q[:, 1]) < 118 * k)]; h = g.uniform(8, 15, len(q)); N.drzewa(q[:, 0], q[:, 1], np.full(len(q), z2), h * .42, h, g, 'gesta', None, .1, 'oranzeria', .7)
    t = np.arange(18) * 2 * pi / 18                                           # latarnie w ogrodzie: nocą wyspa nie jest czarną plamą
    for a in t: x, y = cx + 104 * k * math.cos(a), 112 * k * math.sin(a); R.rura([(x, y, z2), (x, y, z2 + 6.5)], .22, E.ZLOTO, 3, (False, False)); E.lampion((x, y, z2 + 7.4), 1.5, n=6)
    E.zwisy(E.elipsa(156 * k, 164 * k, 34, cx, 0, 2.3, 0, 20, 160), z2, (5, 11), 14, .6); E.zwisy(E.elipsa(156 * k, 164 * k, 24, cx, 0, 2.3, 0, 205, 335), z2, (5, 10), 16, .5)
    # kaskada od kanału: basen na dachu przelewa się do basenu na tarasie, ten do laguny
    bas = E.faluj(E.elipsa(62 * k, 11 * k, 32, cx + 6 * k, 138 * k, 2.0, -.05), 1.6, 3, .5); E.basen(bas, z2 + .05, 1.2, przelew=(0, 1)); E.plaza_basenowa(bas, z2 + .1, 8.0, 2.6, 1, 5, pi / 2)
    bas = E.faluj(E.elipsa(74 * k, 9 * k, 34, cx + 4 * k, 171 * k, 2.0, -.03), 1.4, 4, .2); E.basen(bas, z1 + .05, 1.2, przelew=(0, 1)); E.parasole(np.array([(cx + (j - 4.5) * 15 * k, 158 * k, z1 + .1) for j in range(10)]), 3.0, 2.9, (0, 1, 3), 8)
    bas = E.faluj(E.elipsa(48 * k, 10 * k, 30, cx + 6 * k, -138 * k, 2.0, .06), 1.6, 3, .5); E.basen(bas, z2 + .05, 1.2, przelew=(0, -1)); E.plaza_basenowa(bas, z2 + .1, 8.0, 2.6, 1, 3, -pi / 2)
    for s in (1, -1):
        q = E.elipsa(166 * k, 174 * k, 18, cx, 0, 2.3, 0, 90 * s - 62, 90 * s + 62); E.palma_w_donicy(np.column_stack([q[::2], np.full(len(q[::2]), z1 + .1)]), (8, 12), 3 + s); p = np.repeat(q, 4, 0) + los(s + 5).uniform(-6, 6, (len(q) * 4, 2)); E.ludzie(np.column_stack([p, np.full(len(p), z1 + .1)]), 5 + s)
        for j in range(5): x, y = pu(90 * s + (j - 2) * 15 + (0 if s < 0 else 44 * (1 if j > 1 else -1)), 164, 172); E.markiza([(x - 8, y - 7, z1 + 9), (x + 8, y - 7, z1 + 6), (x + 8, y + 7, z1 + 9), (x - 8, y + 7, z1 + 6)], E.TKANINA[(0, 1, 3, 0, 4)[j]])
    p = E.punkty_w(el(112, 120, 30), 90, 3, 3.0); p = p[np.hypot(p[:, 0] - px, p[:, 1] - py) > 33 * k]; E.ludzie(np.column_stack([p, np.full(len(p), z2 + .3)]), 13)
    # portal od strony lądu, most, fontanna na osi; od wody schody, z ich stopy pomosty z jachtami
    E.wejscie(cx, -166 * k, z1, -90, 40, 13.5, 22, akcent=E.KORAL, jezyk=10); E.pomost([(cx, -182 * k), (cx + 14, -250 * k), (cx - 10, -330 * k)], 12.0, z1 - .2, 18.0, E.CIEPLA); C.fontanna(cx + 136 * k, 0, z1 + .05, 13 * k, 8, 14)
    for xs in (-96, 104):                                                    # dwa biegi schodów po bokach kaskady
        x = cx + xs * k; ys = 176 * k; E.schody(x - 22, x + 22, ys, ys + 18, E.Z_WODY - 2, z1, 8); d = 1 if xs > 0 else -1
        E.pomost([(x, ys + 17), (x + d * 10, ys + 52), (x + d * 34, ys + 84)], 6.0, -1.5, 12.0, E.CIEPLA); E.jacht(x + d * 30, ys + 46, 52 if d > 0 else 40, pi / 2 + d * .35, 4 + d, zagle=d < 0); E.jacht(x - d * 16, ys + 60, 30, pi / 2 - d * .2, 9 + d)
    E.jacht(cx + 214 * k, 40, 44, 1.5, 9); E.pomost([(cx + 186 * k, 30), (cx + 204 * k, 34)], 5.0, -1.5, 12.0, E.CIEPLA)
    E.lampa((cx, 0, z2 + 46), (0, 0, -1), 1.6, (150, 150), (1.0, .74, .46))


def zbuduj(teren='woda', wysokosc=540.0, ekran=False):
    M = Muszla(float(wysokosc)); fi = powloka(M); wyn = [E.czesc('Łodzik · muszla')]; paszcza(M, fi); wyn.append(E.czesc('Łodzik · paszcza i grota')); oko(M); wyn.append(E.czesc('Łodzik · oko')); wyspa(M); wyn.append(E.czesc('Łodzik · wyspa'))
    E.lampa(tuple(M.C + (0, 22 * M.k, -30 * M.k)), (0, .25, 1), 2.2, (40, 10), (1.0, .62, .36))
    return wyn + E.zamknij_ekrany()
