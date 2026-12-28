# -*- coding: utf-8 -*-
# WNĘTRZE GALERII HANDLOWEJ Terra Novy (`tn-hg-*`): pasaż pod szklanym sklepieniem, oglądany z góry przez dach.
#
# Jedna łagodna fala prowadzi wszystko: jasny pas posadzki, klomby z palmami i krawędzie dwóch pięter galerii. Pośrodku basen
# z kulą Ziemi, a dookoła niej pierścieniowa kładka pierwszego piętra (planeta z pierścieniem, znak gry). Między piętrami
# schody ruchome, od frontu kawiarnia i samochód na podeście, z tyłu stragany i plac zabaw.
#
# Układ: metry, +Z góra, środek pasażu w (0, 0), wejścia od −Y i +Y. Prawa strona budowana raz, lewa to jej obrót o 180°
# (fala jest nieparzysta). Wymiary biorą się z budowli (`el.sklepienie`, `h0`, `hp`), więc pasuje do każdej odmiany.
# Bryła daleka (`daleka=True`): te same miejsca i barwy, bez drobiazgów.
import math
from rysik import *

GORA, DOL = (0, 0, 1), (0, 0, -1)
SPOD = (.58, .50, .39)


class Pasaz(Rysik):
    def __init__(self, S, el, los, daleka=False):
        super().__init__(S, los, daleka); xa, xb, ya, yb, self.zs = el.sklepienie; assert abs(xa + xb) < .02 and abs(ya + yb) < .02, 'pasaz nie stoi na srodku'
        self.R = (xb - xa) / 2; self.Y = yb; self.z0 = .26; self.z1 = el.h0; self.z2 = el.h0 + el.hp; self.w1 = self.R - 6.2; self.w2 = self.R - 3.9
        k = TAU / (2 * self.Y + .4); self.c1 = lambda y: 2.4 * math.sin(k * y); self.c2 = lambda y: 1.1 * math.sin(k * y); self.e1 = lambda y: self.w1 + self.c1(y); self.e2 = lambda y: self.w2 + self.c2(y)
        self.ri, self.ro = 5.9, 8.7; self.zaj = ([], [], []); self.osob = 0

    def zbuduj(self):
        with self.S.grupa('pasaz'):
            for krok in ('posadzka', 'balkony', 'pierscien', 'most_gorny', 'basen', 'klomby', 'kawiarnia', 'stragany', 'kioski', 'auto', 'plac_zabaw', 'pietra', 'lampy_wiszace', 'banery', 'wejscia', 'zebra', 'swiatla_sklepow', 'ludzie'): getattr(self, krok)()
        return self

    def obie(self):
        """Prawa strona (0) i jej obrót na lewą (1)."""
        for q in (0, 1):
            with self.S.obrot(math.pi * q): yield q

    def lampa_q(self, q, x, y, *a): s = -1 if q else 1; self.lampa(s * x, s * y, *a)
    def zajmij(self, x, y, r, p=0, q=0): s = -1 if q else 1; self.zaj[p].append((s * x, s * y, r))

    # ---------------------------------------------------------------- posadzka
    def posadzka(self):
        n = 10 if self.dal else 28; Y = self.Y - .03; z = self.z0; ys = [-Y + 2 * Y * i / n for i in range(n + 1)]; w = self.w1 + 1.5; TK = (.055, .20, .21)
        U = [(0, 2.1, JASNY, JASNY), (2.1, w, KREM, KREM), (w, 99, CIEN, CIEN)] if self.dal else [(0, 2.1, JASNY, mnoz(JASNY, .94)), (2.1, 2.36, ZLOTO, ZLOTO), (2.36, 6.75, KREM, KREM2), (6.75, 7.1, TK, TK), (7.1, w, KREM2, KREM), (w, 99, CIEN, CIEN)]
        for j, (a, b) in enumerate(zip(ys, ys[1:])):
            for s in (-1, 1):
                for u0, u1, k0, k1 in U:
                    if u0 == 0 and s < 0: continue
                    og = lambda u, y: max(-self.R, min(self.R, self.c1(y) + s * u)); d = -u1 if u0 == 0 else u0
                    self.f(((og(d, a), a, z), (og(u1, a), a, z), (og(u1, b), b, z), (og(d, b), b, z)), k0 if j % 2 else k1, na=GORA)
        self.obrecz(0, 0, 8.95, 10.3, z + .035, 14 if self.dal else 36, JASNY)
        if not self.dal: self.obrecz(0, 0, 10.3, 10.6, z + .035, 36, ZLOTO)

    # ---------------------------------------------------------------- galerie: krawędź z listwą światła i balustradą
    def krawedz(self, a, b, z, porecz=True, za=None):
        """Czoło stropu, listwa światła i balustrada od a do b; lico po prawej stronie kierunku a → b, wnętrze galerii po lewej."""
        dx, dy = b[0] - a[0], b[1] - a[1]; l = math.sqrt(dx * dx + dy * dy)
        if l < .02: return
        n = (dy / l, -dx / l); o = lambda p, d: (p[0] - n[0] * d, p[1] - n[1] * d)
        if self.dal:
            self.scianka(a, b, z - .55, z + (1.0 if porecz else .05), (.70, .74, .68) if porecz else BIEL)
            if porecz: self.scianka(o(b, .1), o(a, .1), z, z + 1.0, SZKLO)
            return
        self.scianka(a, b, z - .52, z + .05, BIEL); self.scianka(a, b, z - .64, z - .52, CIEPLE, moc=.30, dzien=.25)
        if porecz:
            self.scianka(a, b, z + .05, z + 1.0, SZKLO); self.scianka(o(b, .07), o(a, .07), z, z + 1.0, mnoz(SZKLO, .9))
            p, q, r, s = o(a, -.05), o(b, -.05), o(b, .12), o(a, .12); self.f([(*v, z + 1.0) for v in (p, q, r, s)], ZLOTO, na=GORA)

    def balkony(self):
        for q in self.obie():
            y2 = (17.2, 20.0) if q == 0 else (-20.0, -17.2)
            for xe, z, otw, ton in ((self.e1, self.z1, ((-1.51, 1.51), (5.4, 7.8)), (KREM, KREM2)), (self.e2, self.z2, ((-16.1, -13.9), y2), (PIASEK, mnoz(PIASEK, .88)))):
                n = 9 if self.dal else 28; Y = self.Y - .28; T = sorted([-Y + 2 * Y * i / n for i in range(n + 1)] + [v for o in otw for v in o]); ost = {v for o in otw for v in o} | {-Y, Y}; ys = []
                for v in T:          # punkty podziału za blisko otworu wypadają
                    if v not in ost and any(abs(v - p) < .5 for p in ost): continue
                    ys.append(v)
                xw = self.R - .02
                for i, (a, b) in enumerate(zip(ys, ys[1:])):
                    p, r = xe(a), xe(b); wolne = any(s - .01 <= (a + b) / 2 <= t + .01 for s, t in otw)
                    if self.dal: self.f(((p, a, z), (xw, a, z), (xw, b, z), (r, b, z)), ton[0], na=GORA)
                    else:
                        self.f(((p, a, z), (p + .75, a, z), (r + .75, b, z), (r, b, z)), JASNY, na=GORA); self.f(((p + .75, a, z), (xw, a, z), (xw, b, z), (r + .75, b, z)), ton[i % 2], na=GORA)
                        self.f(((p, a, z - .24), (xw, a, z - .24), (xw, b, z - .24), (r, b, z - .24)), SPOD, na=DOL)
                    self.krawedz((r, b), (p, a), z, not wolne)
                for i in range(15): y = -Y + 2 * Y * (i + .5) / 15; self.lampa_q(q, xe(y) - .4, y, z - .8, 1.5, .8, 1)
            # schody ruchome: parter → 1 w zatoce, 1 → 2 na szerokiej części galerii
            x0 = self.w1 - .55; self.schody(x0, x0 + 2.45, 17.4, 7.8, self.z0, self.z1, 'a%d' % q); self.podest(x0, lambda y: self.e1(y) + .05, 5.4, 7.8, self.z1, 'g')
            x1 = self.w2 - 3.55; self.schody(x1, x1 + 2.45, -6.6, -13.9, self.z1, self.z2, 'b%d' % q); self.podest(x1, lambda y: self.e2(y) + .05, -16.1, -13.9, self.z2, 'g')

    def podest(self, x0, xe, y0, y1, z, wlot):
        """Spocznik schodów: od x0 do krawędzi galerii; balustrada od pustki i z boku, wolny bok przy schodach (y1)."""
        self.f(((x0, y0, z), (xe(y0), y0, z), (xe(y1), y1, z), (x0, y1, z)), JASNY, na=GORA)
        if not self.dal: self.f(((x0, y0, z - .24), (xe(y0), y0, z - .24), (xe(y1), y1, z - .24), (x0, y1, z - .24)), SPOD, na=DOL)
        self.krawedz((x0, y1), (x0, y0), z); self.krawedz((x0, y0), (xe(y0), y0), z); self.scianka((xe(y1), y1), (x0, y1), z - .5, z, BIEL)

    def schody(self, x0, x1, yd, yg, zd, zg, klucz):
        """Para schodów ruchomych: ciemne stopnie, jasne boki, poręcze ze światłem."""
        sz = (x1 - x0 - .06) / 2; L = yg - yd; s = 1 if L > 0 else -1; n = 13; H = lambda y: zd + (zg - zd) * (y - yd) / L
        for m in range(2):
            a = x0 + m * (sz + .06); b = a + sz; wa, wb = a + .15, b - .15; los = self.los.pod('schody', klucz, m)
            if self.dal: self.f(((a, yd, zd + .15), (b, yd, zd + .15), (b, yg, zg + .1), (a, yg, zg + .1)), (.12, .13, .14), na=GORA)
            else:
                for i in range(n):
                    p, q = yd + L * i / n, yd + L * (i + 1) / n; z = zd + (zg - zd) * (i + 1) / n; k = (.13, .14, .15) if i % 2 else (.09, .095, .10)
                    self.f(((wa, p, z), (wb, p, z), (wb, q, z), (wa, q, z)), k, na=GORA); self.f(((wa, p, z - (zg - zd) / n), (wb, p, z - (zg - zd) / n), (wb, p, z), (wa, p, z)), (.30, .25, .10), na=(0, -s, 0))
                self.f(((a, yd - s * 1.3, zd + .03), (b, yd - s * 1.3, zd + .03), (b, yd, zd + .03), (a, yd, zd + .03)), STAL, na=GORA); self.f(((a, yd, zd - .1), (b, yd, zd - .1), (b, yg, zg - .55), (a, yg, zg - .55)), SPOD, na=DOL)
            bok = lambda x, d, k: self.f(((x, yd, zd - .05), (x, yg, zg - .55), (x, yg, zg + .98), (x, yd, zd + .98)), k, na=(d, 0, 0))
            if m == 0 or not self.dal: bok(a, -1, BIEL)
            if m == 1 or not self.dal: bok(b, 1, BIEL)
            if not self.dal: bok(wa, 1, SZKLO); bok(wb, -1, SZKLO)
            for p, r in ((a, wa), (wb, b)): self.f(((p, yd, zd + .98), (r, yd, zd + .98), (r, yg, zg + .98), (p, yg, zg + .98)), CYJAN, na=GORA, moc=.13, dzien=.3)
            for i in range(4 if self.dal else 6):
                if los.szansa(.6): t = (i + .5 + los.u(-.2, .2)) / (4 if self.dal else 6); y = yd + L * t; self.osoba((a + b) / 2 + los.u(-.12, .12), y, H(y) + (.2 if self.dal else (zg - zd) / n * .5), s * math.pi / 2 * (1 if m == 0 else -1), los.pod(i), wolno=True)

    # ---------------------------------------------------------------- pierścieniowa kładka dookoła planety
    def pierscien(self):
        n = 16 if self.dal else 36; z = self.z1; ri, ro = self.ri, self.ro; P = lambda r, a: (r * math.cos(a), r * math.sin(a)); otw = 1.51
        for i in range(n):
            a, b = TAU * i / n, TAU * (i + 1) / n; sr = (a + b) / 2; Q = lambda r0, r1, zz: ((*P(r0, a), zz), (*P(r1, a), zz), (*P(r1, b), zz), (*P(r0, b), zz))
            if self.dal: self.f(Q(ri, ro, z), JASNY, na=GORA)
            else: self.f(Q(ri, ri + .55, z), JASNY, na=GORA); self.f(Q(ri + .55, ro - .55, z), KREM if i % 2 else KREM2, na=GORA); self.f(Q(ro - .55, ro, z), JASNY, na=GORA); self.f(Q(ri, ro, z - .24), SPOD, na=DOL)
            self.krawedz(P(ri, b), P(ri, a), z); self.krawedz(P(ro, a), P(ro, b), z, abs(math.sin(sr)) * ro > otw * 1.3)
        for i in range(12): a = TAU * i / 12; self.lampa(*P(ri - .3, a), z - .7, 1.3, .8, 1); self.lampa(*P(ro + .3, a), z - .7, 1.3, .8, 1)
        for q in self.obie():
            y0, y1 = -otw, otw; x = lambda y: math.sqrt(ro * ro - y * y) - .03; m = 1 if self.dal else 4; ys = [y0 + (y1 - y0) * i / m for i in range(m + 1)]
            for a, b in zip(ys, ys[1:]):
                self.f(((x(a), a, z + .004), (self.e1(a) + .04, a, z + .004), (self.e1(b) + .04, b, z + .004), (x(b), b, z + .004)), JASNY, na=GORA)
                if not self.dal: self.f(((x(a), a, z - .24), (self.e1(a), a, z - .24), (self.e1(b), b, z - .24), (x(b), b, z - .24)), SPOD, na=DOL)
            self.krawedz((x(y0), y0), (self.e1(y0), y0), z); self.krawedz((self.e1(y1), y1), (x(y1), y1), z)
        for i in range(4):
            x, y = P((ri + ro) / 2, math.pi / 4 + math.pi / 2 * i); self.walec(x, y, .26, self.z0, z - .24, 4 if self.dal else 8, BIEL); self.zajmij(x, y, .5)
            if not self.dal: self.walec(x, y, .42, self.z0, self.z0 + .3, 8, ZLOTO, r1=.27)

    def most_gorny(self):
        n = 4 if self.dal else 12; z = self.z2; sy = lambda x: 18.6 - 1.5 * max(0.0, 1 - (x / self.w2) ** 2); xa, xb = -self.e2(-18.6) - .1, self.e2(18.6) + .1; xs = [xa + (xb - xa) * i / n for i in range(n + 1)]; h = 1.38
        for i, (a, b) in enumerate(zip(xs, xs[1:])):
            Q = lambda d0, d1, zz: ((a, sy(a) + d0, zz), (b, sy(b) + d0, zz), (b, sy(b) + d1, zz), (a, sy(a) + d1, zz))
            if self.dal: self.f(Q(-h, h, z), JASNY, na=GORA)
            else: self.f(Q(-h, -h + .5, z + .004), JASNY, na=GORA); self.f(Q(-h + .5, h - .5, z + .004), PIASEK if i % 2 else mnoz(PIASEK, .88), na=GORA); self.f(Q(h - .5, h, z + .004), JASNY, na=GORA); self.f(Q(-h, h, z - .24), SPOD, na=DOL)
            self.krawedz((a, sy(a) - h), (b, sy(b) - h), z); self.krawedz((b, sy(b) + h), (a, sy(a) + h), z)
            self.lampa((a + b) / 2, sy((a + b) / 2), z - .8, 1.5 if not self.dal else 3.6, 1.2, 1)
        self.sy = sy

    # ---------------------------------------------------------------- basen i planeta
    def basen(self):
        n = 14 if self.dal else 26; z = self.z0; W = ((0, 2.1, (.015, .17, .21)), (2.1, 3.7, (.025, .29, .33)), (3.7, 5.0, (.06, .43, .45))) if not self.dal else ((0, 5.0, (.035, .32, .36)),)
        self.walec(0, 0, 5.5, z, z + .5, n, BIEL)
        self.obrecz(0, 0, 5.0, 5.5, z + .5, n, JASNY)
        if not self.dal:
            for i in range(n): a, b = TAU * i / n, TAU * (i + 1) / n; self.scianka((5 * math.cos(b), 5 * math.sin(b)), (5 * math.cos(a), 5 * math.sin(a)), z + .3, z + .5, CYJAN, moc=.12, dzien=.3)
        for r0, r1, k in W:
            if r0 == 0: self.tarcza(0, 0, r1, z + .36, n, k, moc=.17, dzien=.35)
            else: self.obrecz(0, 0, r0, r1, z + .36, n, k, moc=.17, dzien=.35)
        self.lampa(0, 0, z + 1.0, 5.0, 4.0, 1); self.walec(0, 0, .5, z + .3, self.z1 - .9, 4 if self.dal else 7, ZLOTO, r1=.14)
        for i in range(0 if self.dal else 12):
            a = TAU * (i + .5) / 12; x, y = 4.1 * math.cos(a), 4.1 * math.sin(a); g = (x * .86, y * .86, z + 2.3)
            for j in range(3): b, c = TAU * j / 3, TAU * (j + 1) / 3; self.f(((x + .16 * math.cos(b), y + .16 * math.sin(b), z + .36), (x + .16 * math.cos(c), y + .16 * math.sin(c), z + .36), g), (.70, .82, .84), od=(x, y, z + .9), moc=.14, dzien=.5)
        self.planeta(0, 0, self.z1 + 1.35, 2.3)

    LADY = ((-100, 46, 32, 20), (-85, 62, 40, 9), (-60, -14, 17, 27), (-92, 18, 14, 9), (17, 22, 26, 17), (24, -10, 16, 24), (20, 52, 26, 12), (90, 50, 56, 23), (80, 22, 12, 14), (108, 22, 14, 12), (45, 25, 14, 11), (134, -25, 19, 12), (-42, 73, 14, 9))

    def planeta(self, x, y, z, R):
        nu, nv = (10, 5) if self.dal else (20, 10); th = math.radians(23.4); ct, st = math.cos(th), math.sin(th)
        ob = lambda p: (x + p[0] * ct + p[2] * st, y + p[1], z - p[0] * st + p[2] * ct); K = lambda i, j: ob((R * math.cos(math.pi * (j / nv - .5)) * math.cos(TAU * i / nu), R * math.cos(math.pi * (j / nv - .5)) * math.sin(TAU * i / nu), R * math.sin(math.pi * (j / nv - .5))))
        def kol(i, j):
            lo, la = (360 * i / nu + 180) % 360 - 180, 180 * (j / nv - .5)
            if abs(la) > 74: return (.80, .84, .85)
            for a, b, p, q in self.LADY:
                d = (lo - a + 180) % 360 - 180
                if (d / p) ** 2 + ((la - b) / q) ** 2 < 1: return (.50, .36, .15) if 12 < la < 32 and -20 < lo < 60 or (a, b) == (134, -25) else (.11, .33, .075) if la < 56 else (.20, .34, .16)
            return (.020, .17, .36) if abs(la) < 40 else (.03, .21, .38)
        for j in range(nv):
            for i in range(nu):
                a, b, c, d = K(i, j), K(i + 1, j), K(i + 1, j + 1), K(i, j + 1); o = (x, y, z)
                if j > 0: self.f((a, b, c), kol(i + .67, j + .33), od=o, moc=.13, dzien=.25)
                if j < nv - 1: self.f((a, c, d), kol(i + .33, j + .67), od=o, moc=.13, dzien=.25)
        n = 12 if self.dal else 36
        for i in range(n):          # złoty pierścień w płaszczyźnie równika
            p, q = TAU * i / n, TAU * (i + 1) / n; P = lambda r, a, h: ob((r * math.cos(a), r * math.sin(a), h)); r0, r1 = R * 1.32, R * 1.66
            self.f((P(r0, p, .06), P(r1, p, .06), P(r1, q, .06), P(r0, q, .06)), (.86, .56, .16), na=GORA, moc=.10, dzien=.3); self.f((P(r0, p, -.06), P(r1, p, -.06), P(r1, q, -.06), P(r0, q, -.06)), ZLOTO, na=DOL, moc=.08)
            if not self.dal: self.f((P(r1, p, -.06), P(r1, q, -.06), P(r1, q, .06), P(r1, p, .06)), (.95, .75, .40), od=o, moc=.22, dzien=.3)

    # ---------------------------------------------------------------- klomby z palmami
    def klomb(self, um, y0, y1, los, strona):
        m = 5 if self.dal else 9; z = self.z0; h = lambda t, d=0.0: max(.12, .98 * (1 - abs(2 * t - 1) ** 3) ** .5 - d); Y = lambda t, d=0.0: y0 + d + (y1 - y0 - 2 * d) * t; T = [.5 - .5 * math.cos(math.pi * i / m) for i in range(m + 1)]
        bok = lambda s, d: [(self.c1(Y(t, d)) + um + s * h(t, d), Y(t, d)) for t in T]; A, B, C, D = bok(-1, 0), bok(1, 0), bok(-1, .24), bok(1, .24)
        for i in range(m):
            self.scianka(B[i], B[i + 1], z, z + .48, BIEL); self.scianka(A[i + 1], A[i], z, z + .48, BIEL)
            if not self.dal:
                for p, r in ((A, C), (D, B)): self.f(((*p[i], z + .48), (*r[i], z + .48), (*r[i + 1], z + .48), (*p[i + 1], z + .48)), DREWNO, na=GORA)
            self.f(((*(A if self.dal else C)[i], z + .43), (*(B if self.dal else D)[i], z + .43), (*(B if self.dal else D)[i + 1], z + .43), (*(A if self.dal else C)[i + 1], z + .43)), ZIEMIA, na=GORA)
        self.scianka(A[0], B[0], z, z + .48, BIEL); self.scianka(B[-1], A[-1], z, z + .48, BIEL)
        for i in range(24): t = i / 23; self.zajmij(self.c1(Y(t)) + um, Y(t), h(t) + .3, 0, strona)
        for i, t in enumerate((.17, .5, .83)): y = Y(t) + los.u(-.4, .4); self.palma(self.c1(y) + um, y, z + .4, los.u(5.2, 6.4) + (1.0 if i == 1 else 0), los.u(2.3, 2.75), los.pod('palma', i))
        for i in range(3 if self.dal else 9):
            t = (i + .5) / (3 if self.dal else 9) * .92 + .04; y = Y(t); s = -1 if i % 2 else 1; r = los.u(.62, .85) * (1.5 if self.dal else 1); self.krzew(self.c1(y) + um + s * (h(t) - r * .72 - .1), y, z + .40, r, los.u(.6, .95), los.pod('krzew', i), lisci=11, kwiat=(KORAL, ROZ, MIOD, (.80, .74, .62))[(i + (um > 0)) % 4] if i % 3 != 2 else None)

    def klomby(self):
        for q in self.obie():
            for um in (-5.0, 5.0): self.klomb(um, 9.7, 20.9, self.los.pod('klomb', q, um), q)

    # ---------------------------------------------------------------- stoliki, stragany, kioski
    def parasol(self, x, y, z, r, k, los, n=8):
        n = 6 if self.dal else n; A = self.kolo(x, y, r, z, n, los.u(0, 1)); s = (x, y, z + r * .42)
        for i in range(n):
            kk = k if i % 2 else (.80, .76, .68); self.f((A[i], A[(i + 1) % n], s), kk, na=GORA)
            if not self.dal: self.f((A[i], A[(i + 1) % n], (x, y, z + r * .30)), mnoz(kk, .8), na=DOL)
        if not self.dal: self.walec(x, y, .035, z - 2.0, z + .4, 3, BIEL)

    def stolik(self, x, y, z, los, k=None, osob=2, p=0, q=0):
        """Stolik z krzesłami i gośćmi; `k` — barwa parasola."""
        self.zajmij(x, y, 1.15, p, q); f = los.u(0, TAU); m = 3 if osob > 2 else 2
        if not self.dal:
            self.tarcza(x, y, .46, z + .74, 7, (.70, .60, .46)); self.walec(x, y, .05, z, z + .74, 3, GRAFIT); self.walec(x, y, .07, z + .74, z + .92, 3, CIEPLE, czapka=JASNE, moc=.22, dzien=.4)
        for i in range(m):
            a = f + TAU * i / m; px, py = x + .84 * math.cos(a), y + .84 * math.sin(a)
            if not self.dal:
                with self.S.obrot(a + math.pi, px, py, z): self.prost(-.22, .22, -.22, .22, .34, .45, DREWNO, bez='dt'); [self.f(((-.22, -.22, .45), (-.22, .22, .45), (-.27, .22, .92), (-.27, -.22, .92)), DREWNO, na=(d, 0, 0)) for d in (-1, 1)]
            if i < osob: self.osoba(px, py, z + .02, a + math.pi, los.pod('gosc', i), siedzi=True, wolno=True)
        if k: self.parasol(x, y, z + 2.25, 1.42, k, los); self.lampa_q(q, x, y, z + 1.9, 1.5, .5, 1)
        else: self.lampa_q(q, x, y, z + 1.15, .45, .3, 1)

    def kawiarnia(self):
        los = self.los.pod('kawiarnia'); B = (KORAL, MORSKI, MIOD, KORAL, SLIWKA, MIOD, MORSKI, KORAL); kol = 2 if self.w1 > 11.4 else 1; nr = 0
        for i in range(4):
            y = -19.6 + 3.05 * i
            for j in range(kol): x = self.c1(y) + (7.75 + 2.95 * j if kol > 1 else 8.4 + .5 * (-1) ** i); self.stolik(x, y + 1.2 * j, self.z0, los.pod(nr), B[nr % 8], los.wybor((1, 2, 2, 3))); nr += 1

    def stragan(self, x, y, kat, k, los):
        """Stragan: lada z towarem i dach w pasy."""
        with self.S.obrot(kat, x, y, self.z0):
            L, G = 1.55, .85; self.prost(-L, L, -G, G, 0, .95, BIEL, gora=DREWNO); self.prost(-L, L, -G - .03, -G, .55, .8, k, bez='td'); s = 4 if self.dal else 6
            for i in range(s):
                a, b = -L - .25 + (2 * L + .5) * i / s, -L - .25 + (2 * L + .5) * (i + 1) / s; kk = k if i % 2 else (.80, .76, .68)
                for zn in (-1, 1): q = ((a, zn * (G + .45), 2.35), (b, zn * (G + .45), 2.35), (b, 0, 3.0), (a, 0, 3.0)); self.f(q, kk, na=GORA); (None if self.dal else self.f(q, mnoz(kk, .75), na=DOL))
            if not self.dal:
                for zn in (-1, 1): self.f(((zn * (L + .25), -G - .45, 2.35), (zn * (L + .25), G + .45, 2.35), (zn * (L + .25), 0, 3.0)), k, na=(zn, 0, 0))
                for px in (-L, L):
                    for py in (-G, G): self.prost(px - .04, px + .04, py - .04, py + .04, .95, 2.45, BIEL, bez='dg')
                for i in range(10): u, v = -L + .3 + (2 * L - .6) * (i % 5) / 4, -.42 if i < 5 else .42; t = los.wybor((KORAL, MIOD, (.14, .36, .08), (.62, .05, .09), (.80, .62, .20), SLIWKA)); self.prost(u - .24, u + .24, v - .32, v + .32, .95, 1.12 + .1 * los.u(), t)
        self.lampa(x, y, self.z0 + 2.2, 2.6, .6, 1); [self.zajmij(x + math.cos(kat) * d, y + math.sin(kat) * d, 1.35) for d in (-.9, 0, .9)]

    def stragany(self):
        los = self.los.pod('stragany'); w = self.w1 - 6.1
        for i, (y, k) in enumerate(((10.9, KORAL), (14.7, MIOD), (18.5, MORSKI))):
            x = self.c1(y) - 6.1 - w * .5; self.stragan(x, y, math.pi / 2 + los.u(-.08, .08), k, los.pod(i))
            for j, (dx, kt) in enumerate(((1.75, math.pi), (1.95, math.pi), (-1.35, 0.0))): self.osoba(x + dx, y + (-.7, .75, .1)[j] + los.u(-.2, .2), self.z0, kt + los.u(-.4, .4), los.pod('o', i, j), wolno=True)

    def kioski(self):
        for q in self.obie():
            los = self.los.pod('kiosk', q); y = 21.0; x = self.c1(y) + self.w1 - 1.7; z = self.z0; k = (MORSKI, KORAL)[q]; n = 6 if self.dal else 12
            self.walec(x, y, 1.15, z, z + 1.1, n, k)
            if not self.dal: self.obrecz(x, y, .75, 1.3, z + 1.1, n, DREWNO); self.walec(x, y, .16, z + 1.1, z + 2.6, 5, BIEL)
            G, H = self.kolo(x, y, 1.75, z + 2.55, n), self.kolo(x, y, 1.75, z + 2.8, n); self.bryla(G, H, JASNE, moc=.2, dzien=.3)
            for i in range(n): self.f((H[i], H[(i + 1) % n], (x, y, z + 3.35)), k if i % 2 else (.80, .76, .68), na=GORA)
            if not self.dal: self.f(G, mnoz(BIEL, .9), na=DOL); self.osoba(x + .1, y + .35, z, los.u(0, TAU), los.pod('s'), wolno=True)
            self.lampa_q(q, x, y, z + 2.4, 3.0, .6, 1); self.zajmij(x, y, 1.6, 0, q)

    # ---------------------------------------------------------------- samochód na podeście i plac zabaw
    def auto(self):
        y = -16.2; x = self.c1(y); z = self.z0; n = 12 if self.dal else 24; self.zajmij(x, y, 2.9); self.walec(x, y, 2.6, z, z + .3, n, BIEL); self.tarcza(x, y, 2.42, z + .31, n, (.10, .13, .15))
        if not self.dal: self.obrecz(x, y, 2.42, 2.6, z + .3, n, CIEPLE, moc=.20, dzien=.3)
        with self.S.obrot(1.02, x, y, z + .42):
            O = lambda zz, d, k=1.0: [(px * k, py * (1 - d), zz) for px, py in ((2.3, -.42), (2.3, .42), (1.55, .94), (-1.8, 1.0), (-2.3, .72), (-2.3, -.72), (-1.8, -1.0), (1.55, -.94))]
            self.bryla(O(.18, .22, .9), O(.42, 0), (.06, .065, .07)); self.bryla(O(.42, 0), O(.74, .10, .97), KORAL, KORAL); C = lambda a, b, h, zz: [(a, -h, zz), (a, h, zz), (b, h, zz), (b, -h, zz)]
            self.bryla(C(1.05, -1.45, .74, .74), C(.25, -1.0, .54, 1.22), (.03, .09, .11), KORAL)
            if not self.dal:
                for s in (-1, 1): self.f(((2.31, s * .15, .5), (2.31, s * .40, .5), (2.31, s * .40, .62), (2.31, s * .15, .62)), JASNE, na=(1, 0, 0), moc=.4, dzien=.5); self.prost(-2.0, -.9, s * 1.02 - .13, s * 1.02 + .13, .22, .5, GRAFIT, bez='')
        self.lampa(x, y, z + 3.2, 4.5, 1.5, 1)

    def plac_zabaw(self):
        y = 14.1; x = self.c1(y); z = self.z0; n = 10 if self.dal else 20; los = self.los.pod('zabawa'); self.zajmij(x, y, 2.9); self.tarcza(x, y, 2.75, z + .05, n, MIETA)
        for dx, dy, r, k in ((-1.2, -1.0, 1.0, MIOD), (1.1, 1.2, .9, ROZ), (1.3, -1.1, .8, MORSKI)): self.tarcza(x + dx, y + dy, r, z + .09, 7 if self.dal else 12, k)
        for i, (dx, dy, r, k) in enumerate(((-1.3, 1.1, .85, KORAL), (.1, -.1, .62, MORSKI), (1.5, -1.3, .5, MIOD))):
            A = self.kolo(x + dx, y + dy, r, z + .08, 7, .3 * i); B = self.kolo(x + dx, y + dy, r * .7, z + .08 + r * .55, 7, .3 * i)
            if self.dal: [self.f((A[j], A[(j + 1) % 7], (x + dx, y + dy, z + r * .85)), k, na=GORA) for j in range(7)]
            else: self.bryla(A, B, k); [self.f((B[j], B[(j + 1) % 7], (x + dx, y + dy, z + .08 + r * .78)), k, na=GORA) for j in range(7)]
        with self.S.obrot(.7, x - .2, y + 1.2, z):          # zjeżdżalnia
            self.prost(.9, 1.6, -.4, .4, 0, 1.5, MORSKI, gora=MIOD); self.f(((-1.0, -.3, .12), (.9, -.3, 1.45), (.9, .3, 1.45), (-1.0, .3, .12)), MIOD, na=GORA)
            if not self.dal: [self.f(((-1.0, s * .3, .05), (.9, s * .3, 1.3), (.9, s * .3, 1.7), (-1.0, s * .3, .35)), KORAL, na=(0, d, 0)) for s in (-1, 1) for d in (-1, 1)]
        for i in range(4 if self.dal else 9): a = i * 2.4; r = .6 + 1.9 * los.u(); self.osoba(x + r * math.cos(a), y + r * math.sin(a), z + .06, los.u(0, TAU), los.pod('dz', i), skala=.62 if i % 4 else 1.0, idzie=True, wolno=True)
        self.lampa(x, y, z + 3.4, 3.6, 1.5, 1)

    # ---------------------------------------------------------------- piętra: donice, stoliki
    def donica(self, x, y, z, los, kat=math.pi / 2, dl=1.7, kwiat=None):
        with self.S.obrot(kat, x, y, z):
            if self.dal: self.prost(-dl * .55, dl * .55, -.4, .4, 0, .95, miesz(LISC_C, LISC_J, .6)); return
            self.prost(-dl / 2, dl / 2, -.27, .27, 0, .5, BIEL, gora=ZIEMIA)
            for i in range(2): self.krzew((-.26 + .52 * i) * dl, 0, .46, dl * .36, .62 + .25 * los.u(), los.pod('k', i), lisci=8, kwiat=kwiat)

    def pietra(self):
        KW = (KORAL, None, (.80, .74, .62), ROZ, None, MIOD)
        for q in self.obie():
            los = self.los.pod('pietra', q)
            for i, y in enumerate((-21.4, -18.6, -4.9, -2.9, 3.0, 9.6, 12.4, 15.2, 18.0, 21.0)):
                if self.dal and i % 3 == 1: continue
                self.donica(self.e1(y) + .48, y, self.z1, los.pod('d1', i), math.pi / 2 + math.atan(-(self.e1(y + .5) - self.e1(y - .5))), kwiat=KW[(i + q) % 6])
            for i, y in enumerate((-22.0, -12.6, -8.2, -3.6, 1.2, 5.8, 10.4, 15.0) if q == 0 else (-22.0, -12.6, -8.2, -3.6, 1.2, 5.8, 10.4, 15.0, 20.4)):
                if self.dal and i % 2: continue
                self.donica(self.e2(y) + .45, y, self.z2, los.pod('d2', i), math.pi / 2 + math.atan(-(self.e2(y + .5) - self.e2(y - .5))), dl=1.5, kwiat=KW[(i + 2 + q) % 6])
            for i, (y, d) in enumerate(((-20.0, 1.9), (-17.6, 3.2), (-20.9, 3.9))): self.stolik(self.e1(y) + d, y, self.z1, los.pod('s1', i), (MIOD, KORAL, MORSKI)[(i + q) % 3], 2, 1, q)
            for i, y in enumerate((-10.4, -6.0, -1.3, 3.5, 8.1, 12.7)): self.stolik(self.e2(y) + 1.35, y, self.z2, los.pod('s2', i), None if i % 2 else (KORAL, MORSKI, MIOD)[(i // 2 + q) % 3], los.wybor((1, 2, 2)), 2, q)

    # ---------------------------------------------------------------- lampy, banery
    def lampy_wiszace(self):
        n = 9
        for s in (-1, 1):
            for i in range(n):
                y = -20.8 + 41.6 * i / (n - 1); x = self.c1(y) + s * 6.4; z = self.zs + 1.5 + .8 * math.sin(i * 1.4 + s); self.kula(x, y, z, .36, JASNE, .36, 4)
                if not self.dal: zg = self.zs + .72 * math.sqrt(max(0, self.R ** 2 - x * x)) - .1; self.f(((x - .03, y, z + .3), (x + .03, y, z + .3), (x + .03, y, zg), (x - .03, y, zg)), GRAFIT, na=(0, -1, 0))
                self.lampa(x, y, z, 3.6, 1.0, 0)

    def banery(self):
        for i, (u, y, k) in enumerate(((-8.3, -13.2, KORAL), (8.3, -10.4, MORSKI), (-8.3, 10.4, MIOD), (8.3, 13.2, SLIWKA))):
            x = self.c1(y) + u; a, b = x - .95, x + .95; z0, z1 = self.z2 + .9, self.zs + 3.6
            for d in (-1, 1):
                P = lambda p, zz: (p, y + d * .02, zz); self.f((P(a, z0 + .7), P(x, z0), P(b, z0 + .7), P(b, z1), P(a, z1)), k, na=(0, d, 0), moc=-1.25)
                if not self.dal: r = .52; zz = (z0 + z1) / 2 + .7; self.f([(x + r * math.cos(TAU * j / 12), y + d * .035, zz + r * math.sin(TAU * j / 12)) for j in range(12)], (.80, .76, .68), na=(0, d, 0), moc=-1.25); self.f([(x + r * .55 * math.cos(TAU * j / 8), y + d * .05, zz + r * .55 * math.sin(TAU * j / 8)) for j in range(8)], k, na=(0, d, 0), moc=-1.25); self.f((P(a, z0 + 1.3), P(b, z0 + 1.3), P(b, z0 + 1.45), P(a, z0 + 1.45)), (.80, .76, .68), na=(0, d, 0), moc=-1.25)
            if not self.dal: self.prost(a - .08, b + .08, y - .05, y + .05, z1 - .05, z1 + .06, ZLOTO, bez='')

    # ---------------------------------------------------------------- ściany wejść od środka, żebra sklepienia
    def wejscia(self):
        S = self.S; R, zs = self.R, self.zs; hw = min(6.0, zs - 2.0); m = max(1, int(round((R - 2.4) / 6.0))); pw = (R - 2.4) / m; f = .72; nr = 0
        for s in (-1, 1):          # s — strona wejścia; lico patrzy do środka (−s)
            y = s * (self.Y - .22); pl = S.pt if s < 0 else S.pf; Q = lambda a, b, c, d, rola, dy=0.0, **kw: pl(a, b, c, d, y - s * dy, rola, **kw); W = lambda a, b, c, d, k, dy=0.0, moc=-1.0: Q(a, b, c, d, 'swiatlo', dy, barwa=k, par=(moc, DZIEN, 2.0))
            W(-R, R, hw, hw + .3, GRAFIT, .04); self.f(((-R, y - s * .04, hw + .3), (R, y - s * .04, hw + .3), (R, s * self.Y, hw + .3), (-R, s * self.Y, hw + .3)), GRAFIT, na=GORA)          # nakrywa szczelinę za szkłem
            for i in range(2 * m):
                a = -R + pw * i if i < m else 2.4 + pw * (i - m); b = a + pw; nr += 1
                if self.dal: W(a, b, self.z0, hw, KREM, 0);
                else: W(a, a + .3, self.z0, 4.35, GRAFIT); W(b - .3, b, self.z0, 4.35, GRAFIT); W(a, b, 4.35, hw, BIEL)
                with S.lokal(1 + ((60 << 14) | (15200 + (64 if s > 0 else 0) + i))): Q(a + .3, b - .3, self.z0 + .05, 4.35, 'witryna', .02 if self.dal else 0, par=(pw - .6, 4.05, float((0, 1, 0, 0)[(nr * 3) % 4])), los=((.31 * nr) % 1.0, .1, .5), barwa=(1, 1, 1))
                if not self.dal:
                    with S.lokal(1 + ((60 << 14) | (15400 + (64 if s > 0 else 0) + i))): Q(a + pw / 2 - 1.7, a + pw / 2 + 1.7, 4.62, 5.62, 'szyld', .10, par=(3.4, 1.0, float(nr % 2)), los=((.17 * nr) % 1.0, .4, .5), barwa=(KORAL, (.05, .5, .8), MIOD, (.7, .05, .4))[nr % 4])
                self.lampa(a + pw / 2, y - s * .6, 2.6, 3.2, 1.0, 10)
            with S.lokal(0): Q(-2.4, 2.4, self.z0, 4.4, 'drzwi', par=(4.8, 4.14, 4.0), barwa=(1, 1, 1))
            W(-2.4, 2.4, 4.4, hw, BIEL)
            if not self.dal: self.f([(1.0 * .62 * math.cos(TAU * j / 14), y - s * .05, 5.2 + .62 * math.sin(TAU * j / 14)) for j in range(14)], JASNE, na=(0, -s, 0), moc=.24, dzien=.4); W(-.03, .03, 5.2, 5.68, GRAFIT, .08); W(0, .34, 5.17, 5.23, GRAFIT, .08)
            self.lampa(0, y - s * .8, 3.4, 3.0, 1.0, 10)
            n = 4 if self.dal else 10          # łuk szczytu widziany od środka, przez szkło drugiej połaci
            for i in range(n):
                a0, a1 = math.pi * i / n, math.pi * (i + 1) / n; P = lambda a, d: (-(R + d) * math.cos(a), s * (self.Y - .6), zs + (R + d) * f * math.sin(a)); self.f((P(a0, 0), P(a1, 0), P(a1, .5), P(a0, .5)), BIEL, na=(0, -s, 0))

    def zebra(self):
        if self.dal: return
        R, zs, Y = self.R, self.zs, self.Y; n = 10; m = max(2, int(round(2 * Y / 6.0))); bay = 2 * Y / m; P = lambda a, y: (-(R - .05) * math.cos(a), y, zs + (R - .05) * .72 * math.sin(a))
        for j in range(m + 1):
            y = -Y + bay * j
            for i in range(n): a0, a1 = math.pi * i / n, math.pi * (i + 1) / n; self.f((P(a0, y - .12), P(a1, y - .12), P(a1, y + .12), P(a0, y + .12)), GRAFIT, na=(math.cos((a0 + a1) / 2), 0, -math.sin((a0 + a1) / 2)))

    def swiatla_sklepow(self):
        """Lampy bez ścian: światło witryn i ekranów z budowli, które stoi po bokach pasażu."""
        n = 10
        for s in (-1, 1):
            for i in range(n):
                y = -self.Y + 2 * self.Y * (i + .5) / n; self.lampa(s * (self.R - .7), y, 2.4, 3.0, 1.0, 10); self.lampa(s * (self.R - .7), y, self.z1 + 2.0, 2.3, 1.0, 11); self.lampa(s * (self.R - .6), y, self.z2 + 2.2, 2.0, 1.0, 12)

    # ---------------------------------------------------------------- ludzie
    def osoba(self, x, y, z, kat, los, wolno=False, r=.42, p=0, **kw):
        """Człowiek, jeśli miejsce jest wolne (`wolno` — bez sprawdzania). W bryle dalekiej co czwarta osoba."""
        if not wolno:
            if any((x - a) ** 2 + (y - b) ** 2 < (r + c) ** 2 for a, b, c in self.zaj[p]): return False
            self.zaj[p].append((x, y, .28))
        self.osob += 1
        if self.dal and self.osob % 4: return True
        self.czlowiek(x, y, z, kat, los, **kw); return True

    def ludzie(self):
        los = self.los.pod('ludzie')
        def tlum(n, wez, p, klucz):
            k = 0
            for i in range(n * 6):
                if k >= n: break
                l = los.pod(klucz, i); w = wez(l); z = (self.z0, self.z1, self.z2)[p]
                if w is None: continue
                x, y, kat, idzie = w
                if self.osoba(x, y, z, kat, l, p=p, idzie=idzie):
                    k += 1
                    if l.szansa(.38): b = kat + math.pi / 2; self.osoba(x + .62 * math.cos(b), y + .62 * math.sin(b), z, kat + l.u(-.25, .25), l.pod('para'), idzie=idzie, wolno=True)
        wzdluz = lambda l: (math.pi / 2 if l.szansa(.5) else -math.pi / 2) + l.u(-.35, .35); Y = self.Y - 1.2
        def aleja(l): y = l.u(-Y, Y); return (self.c1(y) + l.u(-3.6, 3.6), y, wzdluz(l), True) if abs(y) > 9 else None
        def bok(l): y = l.u(-Y, Y); s = l.wybor((-1, 1)); return self.c1(y) + s * l.u(6.4, self.w1 - .6), y, wzdluz(l), l.szansa(.7)
        def plac(l): a, r = l.u(0, TAU), l.u(9.1, self.w1 - .3); return r * math.cos(a), r * math.sin(a), a + math.pi * l.wybor((0, 1)) + l.u(-.9, .9), l.szansa(.5)
        tlum(15, aleja, 0, 'aleja'); tlum(11, bok, 0, 'bok'); tlum(13, plac, 0, 'plac')
        for i in range(7): a = TAU * i / 7 + .3; l = los.pod('brzeg', i); self.osoba(5.35 * math.cos(a), 5.35 * math.sin(a), self.z0 + .1, a, l, siedzi=True, wolno=True)
        def obchod(l): a, r = l.u(0, TAU), l.u(self.ri + .55, self.ro - .55); return r * math.cos(a), r * math.sin(a), a + math.pi / 2 * l.wybor((-1, 1)) if l.szansa(.6) else a + math.pi, True
        tlum(11, obchod, 1, 'pierscien'); x1 = self.w2 - 3.55
        for i in range(12): self.zajmij(x1 + 1.2, -6.0 - i * .72, 1.35, 1, i % 2)          # schody 1 → 2 stoją na galerii
        for p, xe, n in ((1, self.e1, 17), (2, self.e2, 12)):          # piętra: spacer i oparci o balustradę
            def galeria(l):
                y = l.u(-Y, Y); s = l.wybor((-1, 1)); e = xe(y)
                if l.szansa(.3): return s * (e + .5), s * y, math.pi if s > 0 else 0.0, False
                return s * l.u(e + 1.1, self.R - 1.3), s * y, wzdluz(l), l.szansa(.65)
            tlum(n, galeria, p, 'p%d' % p)
        def most(l): x = l.u(-self.w2 + 1.5, self.w2 - 1.5); return x, self.sy(x) + l.u(-.8, .8), l.wybor((0, math.pi)) + l.u(-.3, .3), True
        tlum(5, most, 2, 'most')

    # ---------------------------------------------------------------- cień stropów dla światła lamp (eksporter)
    def pole(self, P, strefa):
        """Ile światła lamp strefy dochodzi do punktów: 0 — kule pod sklepieniem (zasłaniają stropy), 10 / 11 / 12 — sklepy pięter."""
        import numpy as np
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; k = TAU / (2 * self.Y + .4); c = np.sin(k * y); r = np.sqrt(x * x + y * y); W = np.ones(len(P))
        p1, p2 = z < self.z1 - .1, z < self.z2 - .1
        if strefa == 0:
            W[(np.abs(x - 2.4 * c) > self.w1) & p1] = .10; W[(r > self.ri) & (r < self.ro) & p1] = .30; W[(np.abs(x - 1.1 * c) > self.w2) & p2 & ~p1] = .22; return W
        if strefa == 10: return p1.astype(float)
        if strefa == 11: return (p2 & (z > self.z1 - .35)).astype(float)
        if strefa == 12: return (z > self.z2 - .35).astype(float)
        return W
