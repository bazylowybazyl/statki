# -*- coding: utf-8 -*-
# RYSIK WNĘTRZ (galerie handlowe, potem hole biurowców): ściany, meble, ludzie i zieleń do siatki generatora budynków
# (`gb.siatka.Siatka`), z wypiekiem światła prawdziwych lamp.
#
# Wnętrze nie ma własnego materiału. Każda jego ściana ma rolę `swiatlo` umowy tn-1, bo tylko ona ma moc nocną w danych
# wierzchołka: barwa ściany = barwa powierzchni, `par.x` = ile światła lamp na nią pada (× 5 w materiale), `par.y` = ile z tego
# zostaje za dnia, `par.z` ≥ 1 = powierzchnia w swojej barwie. Eksporter woła `doswietl` i liczy `par.x` z listy lamp.
#   par.x < 0      powierzchnia do doświetlenia (wartość bezwzględna — mnożnik),
#   par.x ≥ 0      sama świeci (lampa, listwa, kula),
#   par.z = 3      zieleń: miękka normalna zapisana w UV modułu (`oct`), eksporter wpisuje ją do siatki i zeruje UV.
import math
import numpy as np

TAU = math.tau
DZIEN = 0.55          # udział światła lamp za dnia: wnętrze ma być kolorowe także przez niebieskawe szkło sklepienia
ZIEL = 3.0

# ---------------------------------------------------------------- barwy (liniowo), wspólne z parkami miasta
BIEL = (.80, .75, .65); KREM = (.68, .47, .26); KREM2 = (.46, .285, .14); JASNY = (.82, .70, .49); CIEN = (.40, .27, .15); PIASEK = (.62, .37, .17)
ZLOTO = (.66, .41, .11); GRAFIT = (.075, .08, .088); STAL = (.40, .42, .44); DREWNO = (.36, .21, .105); SZKLO = (.62, .74, .71)
KORAL = (.82, .15, .06); TURKUS = (.03, .29, .29); MORSKI = (.05, .50, .47); MIOD = (.88, .43, .05); GRANAT = (.028, .055, .13); SLIWKA = (.33, .09, .29); MIETA = (.42, .62, .47); ROZ = (.78, .36, .42)
KURTKI = (KORAL, TURKUS, MIOD, (.74, .70, .62), GRANAT, SLIWKA, (.10, .32, .15), (.60, .05, .09), (.28, .43, .62), MORSKI, (.70, .66, .58), ROZ)
SPODNIE = ((.05, .06, .09), (.16, .18, .22), (.34, .27, .19), (.60, .56, .48), (.07, .12, .21), (.11, .10, .10))
SKORA = ((.62, .40, .28), (.45, .26, .16), (.23, .12, .07), (.74, .51, .37)); WLOSY = ((.03, .02, .015), (.12, .06, .03), (.35, .20, .07), (.26, .25, .23), (.05, .03, .02))
LISC_C = (.025, .085, .015); LISC_J = (.16, .36, .045); PALMA_C = (.045, .15, .02); PALMA_J = (.21, .44, .055); ZIEMIA = (.040, .055, .022)
CIEPLE = (1.0, .77, .47); JASNE = (1.0, .90, .72); CYJAN = (.22, .86, .92)


def mnoz(c, m): return tuple(min(1.0, v * m) for v in c)
def miesz(a, b, t): return tuple(p * (1 - t) + q * t for p, q in zip(a, b))


def oct_(n):
    """Kierunek jednostkowy → dwie liczby (ośmiościan)."""
    l = abs(n[0]) + abs(n[1]) + abs(n[2]) or 1.0; x, y, z = n[0] / l, n[1] / l, n[2] / l
    if z < 0: x, y = (1 - abs(y)) * math.copysign(1, x), (1 - abs(x)) * math.copysign(1, y)
    return x, y


def oct_wstecz(uv):
    x, y = uv[:, 0], uv[:, 1]; z = 1 - np.abs(x) - np.abs(y); t = np.clip(-z, 0, 1); n = np.stack([x - np.copysign(t, x), y - np.copysign(t, y), z], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


class Rysik:
    def __init__(self, S, los, daleka=False):
        self.S = S; self.los = los; self.dal = daleka; self.obr = None; self.lekkie = 1.0; self.lampy = []          # lampy: (x, y, z, moc, promień², strefa)

    # ---------------------------------------------------------------- podstawy
    def f(self, pts, barwa, na=None, od=None, moc=-1.0, dzien=DZIEN, um=None, z=2.0):
        """Ściana z punktów. `na` — kierunek, w który ma patrzeć, `od` — punkt, od którego ma być odwrócona (bryły wypukłe)."""
        if na is not None or od is not None:
            nx = ny = nz = 0.0; n = len(pts)
            for i in range(n):
                a, b = pts[i], pts[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1])
            if od is not None: q = [sum(p[k] for p in pts) / n - od[k] for k in range(3)]
            else: q = na
            if nx * q[0] + ny * q[1] + nz * q[2] < 0: pts = pts[::-1]; um = um[::-1] if um else None
        self.S.wielokat(pts, 'swiatlo', barwa=barwa, par=(moc, dzien, z), **({'um': um} if um else {}))

    def prost(self, x0, x1, y0, y1, z0, z1, barwa, bez='d', gora=None, moc=-1.0, dzien=DZIEN):
        kw = dict(par=(moc, dzien, 2.0)); S = self.S
        S.prost(x0, x1, y0, y1, z0, z1, 'swiatlo', bez=bez + ('g' if gora else ''), barwa=barwa, **kw)
        if gora: S.pg(x0, x1, y0, y1, z1, 'swiatlo', barwa=gora, **kw)

    def scianka(self, a, b, z0, z1, barwa, z0b=None, z1b=None, **kw):
        """Pionowy pas od a do b (2D), widoczny z prawej strony kierunku a → b; `z0b`, `z1b` — wysokości przy b."""
        z0b = z0 if z0b is None else z0b; z1b = z1 if z1b is None else z1b
        self.f(((a[0], a[1], z0), (b[0], b[1], z0b), (b[0], b[1], z1b), (a[0], a[1], z1)), barwa, **kw)

    def bryla(self, dol, gora, barwa, czapka=None, **kw):
        """Ściany między dwoma obrysami o tej samej liczbie punktów (przeciwnie do zegara z góry), z czapką."""
        n = len(dol)
        for i in range(n): j = (i + 1) % n; self.f((dol[i], dol[j], gora[j], gora[i]), barwa, **kw)
        if czapka: self.f(gora, czapka, na=(0, 0, 1), **kw)

    def kolo(self, x, y, r, z, n, faza=0.0): return [(x + r * math.cos(faza + TAU * i / n), y + r * math.sin(faza + TAU * i / n), z) for i in range(n)]
    def tarcza(self, x, y, r, z, n, barwa, faza=0.0, **kw): self.f(self.kolo(x, y, r, z, n, faza), barwa, na=(0, 0, 1), **kw)

    def obrecz(self, x, y, r0, r1, z, n, barwa, a0=0.0, a1=TAU, dol=False, **kw):
        """Płaski pierścień (albo jego łuk). `barwa` — krotka barwy albo funkcja (numer) → barwa."""
        for i in range(n):
            p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; P = lambda r, a: (x + r * math.cos(a), y + r * math.sin(a), z)
            self.f((P(r0, p), P(r1, p), P(r1, q), P(r0, q)), barwa(i) if callable(barwa) else barwa, na=(0, 0, -1 if dol else 1), **kw)

    def walec(self, x, y, r, z0, z1, n, barwa, r1=None, czapka=None, faza=0.0, **kw):
        self.bryla(self.kolo(x, y, r, z0, n, faza), self.kolo(x, y, r if r1 is None else r1, z1, n, faza), barwa, czapka, **kw)

    def lampa(self, x, y, z, moc, r2=1.0, strefa=0): self.lampy.append((x, y, z, moc, r2, strefa))

    def kula(self, x, y, z, r, barwa, moc, seg=6, dzien=.35):
        """Świecąca kula lampy: dwa pasy i dwa bieguny."""
        n = seg; h = r * .55; q = r * .84; o = (x, y, z); kw = dict(od=o, moc=moc, dzien=dzien)
        if self.dal:          # ostrosłup
            A = self.kolo(x, y, r, z - r * .5, 4)
            for i in range(4): self.f((A[i], A[(i + 1) % 4], (x, y, z + r)), barwa, **kw)
            return
        A, B = self.kolo(x, y, q, z - h, n), self.kolo(x, y, q, z + h, n, math.pi / n)
        for i in range(n):
            j = (i + 1) % n
            for t in ((A[i], A[j], B[i]), (A[j], B[j], B[i]), (B[i], B[j], (x, y, z + r)), (A[i], A[j], (x, y, z - r))): self.f(t, barwa, **kw)

    # ---------------------------------------------------------------- zieleń (miękkie normalne w UV modułu)
    def lisc(self, pts, nn, barwa, dwie=False):
        """Trójkąt albo czworokąt zieleni z normalnymi narożników `nn`; `dwie` — widoczny z obu stron."""
        M = self.obr; nn = [(M[0] * n[0] - M[1] * n[1], M[1] * n[0] + M[0] * n[1], n[2]) for n in nn] if M else nn; um = [oct_(n) for n in nn]; self.f(pts, barwa, um=um, z=ZIEL)          # normalna w układzie budynku, także gdy część stoi pod kątem
        if dwie: self.f(pts[::-1], mnoz(barwa, .72), um=um[::-1], z=ZIEL)

    def krzew(self, x, y, z, R, H, los, ciemna=LISC_C, jasna=LISC_J, lisci=13, kwiat=None):
        """Roślina z dużych liści wygiętych w łuk: środkowe stoją, zewnętrzne opadają. W bryle dalekiej sam ostrosłup."""
        f = los.u(0, TAU); s = (x, y, z + H * .1); N = lambda p: self._jedn(((p[0] - s[0]) / R, (p[1] - s[1]) / R, (p[2] - s[2]) / H * .8 + .45))
        n = 4 if self.dal else 5; r = R * (.95 if self.dal else .55); K = self.kolo(x, y, r, z, n, f); g = (x, y, z + H * (.95 if self.dal else .5)); k = miesz(ciemna, jasna, .62 if self.dal else .12)
        for i in range(n): q = (K[i], K[(i + 1) % n], g); self.lisc(q, [N(p) for p in q], k)
        if self.dal: return
        for i in range(lisci):
            t = (i + .5) / lisci; a = i * 2.39996 + f; d = (math.cos(a), math.sin(a)); p = (-d[1], d[0]); L = R * los.u(.85, 1.15); w = R * los.u(.17, .24) * (1 - .25 * (1 - t)); r1, r2 = L * (.16 + .46 * t), L * (.30 + .80 * t); h1, h2 = H * (1.02 - .42 * t) * los.u(.9, 1.1), H * (1.22 - 1.02 * t) * los.u(.9, 1.1)
            B = (x + d[0] * R * .06, y + d[1] * R * .06, z + .03); P = lambda q, h, b: (x + d[0] * q + p[0] * b, y + d[1] * q + p[1] * b, z + h); S1, S2, T = P(r1, h1, -w), P(r1, h1, w), P(r2, h2, 0)
            kol = kwiat if kwiat and i % 3 == 1 else mnoz(miesz(ciemna, jasna, .35 + .6 * t), los.u(.8, 1.25)); d2 = t < .4
            for q in ((B, S1, S2), (S1, T, S2)): self.lisc(q, [N(v) for v in q], kol, dwie=d2 and q[0] is S1)

    @staticmethod
    def _jedn(v):
        l = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) or 1.0; return (v[0] / l, v[1] / l, v[2] / l)

    def palma(self, x, y, z, H, R, los):
        """Palma: smukły pień z lekkim łukiem i korona z wygiętych liści złożonych wzdłuż nerwu."""
        ka = los.u(0, TAU); wy = los.u(.25, .6); T = lambda t: (x + math.cos(ka) * wy * t * t, y + math.sin(ka) * wy * t * t, z + H * t); n = 3 if self.dal else 5; K = (0.0, 1.0) if self.dal else (0.0, .45, 1.0); r = lambda t: .17 - .06 * t
        for t0, t1 in zip(K, K[1:]):
            a, b = T(t0), T(t1); self.bryla(self.kolo(a[0], a[1], r(t0) * (1.35 if t0 == 0 else 1), a[2], n), self.kolo(b[0], b[1], r(t1), b[2], n), miesz((.20, .13, .075), (.30, .21, .12), t1))
        s = T(1.0); o = (s[0], s[1], s[2] - R * .45); ile = 6 if self.dal else 13
        for i in range(ile):
            gora = i % 3 == 0; a = TAU * i / ile + los.u(-.16, .16) + ka; d = (math.cos(a), math.sin(a)); p = (-d[1], d[0]); L = R * los.u(.86, 1.08); w = R * (.125 if self.dal else .092); wz = R * (.50 if gora else .24) * los.u(.85, 1.15); op = R * (.50 if gora else .74) * los.u(.85, 1.15)
            Q = lambda t, b, dz=0.0: (s[0] + d[0] * L * t * (1 - .10 * t) + p[0] * b, s[1] + d[1] * L * t * (1 - .10 * t) + p[1] * b, s[2] + wz * math.sin(math.pi * min(1, t * 1.05)) - op * t * t * t + dz)
            kol = mnoz(miesz(PALMA_C, PALMA_J, .35 + .65 * los.u()), 1.0); NN = lambda q: self._jedn((q[0] - o[0], q[1] - o[1], (q[2] - o[2]) + R * .5))
            C = ((0.0, .25), (.42, 1.0), (1.0, .06)) if not self.dal else ((0.0, .5), (.5, 1.25), (1.0, .1))
            for (t0, w0), (t1, w1) in zip(C, C[1:]):
                if self.dal: q = (Q(t0, -w * w0), Q(t1, -w * w1), Q(t1, w * w1), Q(t0, w * w0)); self.lisc(q, [NN(v) for v in q], mnoz(kol, .9 + .2 * t0)); continue
                for zn in (-1, 1):
                    q = (Q(t0, 0), Q(t1, 0), Q(t1, zn * w * w1, -.10 * w0 * w), Q(t0, zn * w * w0, -.55 * w * w0)); q = q if zn > 0 else q[::-1]; self.lisc(q, [NN(v) for v in q], mnoz(kol, (1.0 if zn > 0 else .80) * (.86 + .3 * t0)), dwie=gora)

    def drzewo(self, x, y, z, H, R, los, ciemna=(.020, .070, .012), jasna=(.17, .37, .05)):
        """Drzewo liściaste: pień i korona z kęp dużych liści na ciemnym rdzeniu, z miękkim cieniowaniem od środka korony."""
        f = los.u(0, TAU); wy = R * los.u(.04, .16); T = (x + wy * math.cos(f), y + wy * math.sin(f)); hp = H * .46; r = .035 * H; n = 3 if self.dal else 5; o = (T[0], T[1], z + H * .58); N = lambda p: self._jedn(((p[0] - o[0]) / R, (p[1] - o[1]) / R, (p[2] - o[2]) / (H * .42) + .3))
        self.bryla(self.kolo(x, y, r * 1.3, z, n), self.kolo(T[0], T[1], r * .8, z + hp, n), (.20, .135, .085))
        if self.dal and self.lekkie < 1:          # największe budynki: korona z pięciu boków
            K = [[(T[0] + R * q * math.cos(f + TAU * i / 5), T[1] + R * q * math.sin(f + TAU * i / 5), z + H * h) for i in range(5)] for q, h in ((.82, .40), (.86, .74))]; g = (T[0], T[1], z + H * .99)
            for i in range(5): m = (i + 1) % 5; q = (K[0][i], K[0][m], K[1][m], K[1][i]); self.lisc(q, [N(p) for p in q], mnoz(miesz(ciemna, jasna, .42 * los.u(.8, 1.2)), .80)); q = (K[1][i], K[1][m], g); self.lisc(q, [N(p) for p in q], mnoz(miesz(ciemna, jasna, .80), .80))
            return
        if self.dal:
            K = [[(T[0] + R * q * math.cos(f + TAU * (i + .5 * (j % 2)) / 6), T[1] + R * q * math.sin(f + TAU * (i + .5 * (j % 2)) / 6), z + H * h) for i in range(6)] for j, (q, h) in enumerate(((.72, .36), (.98, .60), (.62, .86)))]; g = (T[0], T[1], z + H * .99)
            for j in range(2):
                for i in range(6): m = (i + 1) % 6; q = (K[j][i], K[j][m], K[j + 1][m], K[j + 1][i]); self.lisc(q, [N(p) for p in q], mnoz(miesz(ciemna, jasna, (.28, .62)[j] * los.u(.8, 1.2)), .80))
            for i in range(6): q = (K[2][i], K[2][(i + 1) % 6], g); self.lisc(q, [N(p) for p in q], mnoz(miesz(ciemna, jasna, .85), .80))
            return
        KE = [(0.0, 0.0, .80, .56)] + [(.52 * math.cos(f + TAU * i / 5), .52 * math.sin(f + TAU * i / 5), los.u(.52, .66), los.u(.46, .56)) for i in range(5)]; lz = self.lekkie; KE = KE if lz >= 1 else [KE[0]] + [(.50 * math.cos(f + TAU * i / 3), .50 * math.sin(f + TAU * i / 3), los.u(.52, .66), los.u(.56, .64)) for i in range(3)]          # `lekkie` < 1: mniej kęp i liści, za to większych
        for c, (dx, dy, h, q) in enumerate(KE):
            cx, cy, cz, rr = T[0] + dx * R, T[1] + dy * R, z + H * h, R * q; w = min(rr, H * .22); D = self.kolo(cx, cy, rr * .80, cz, 5, f + c)
            for i in range(5):
                for g, k in (((cx, cy, cz + w * .80), .34), ((cx, cy, cz - w * .6), .02)): v = (D[i], D[(i + 1) % 5], g) if g[2] > cz else (D[(i + 1) % 5], D[i], g); self.lisc(v, [N(p) for p in v], miesz(ciemna, jasna, k))
            m = int(round((19 if c == 0 else 16) * lz * (R / 1.9) ** 1.15))          # liść rośnie wolniej niż korona
            for i in range(m):
                u = 1 - (i + .5) / m * 1.45; a = i * 2.39996 + f + c; s = math.sqrt(max(0.0, 1 - u * u)); d = (s * math.cos(a), s * math.sin(a), u); p = (cx + d[0] * rr, cy + d[1] * rr, cz + d[2] * w); nn = N(p); e = self._jedn((d[0] + los.u(-.5, .5), d[1] + los.u(-.5, .5), d[2] * .8 + los.u(.1, .7)))
                b = los.u(0, TAU); q0 = self._jedn((e[1] * math.cos(b) - e[2] * math.sin(b), e[2] * math.sin(b) * .4 - e[0] * math.cos(b), e[0] * math.sin(b) - e[1] * math.sin(b) * .4 + .02)); q1 = (e[1] * q0[2] - e[2] * q0[1], e[2] * q0[0] - e[0] * q0[2], e[0] * q0[1] - e[1] * q0[0]); l = los.u(.31, .46) * (R / 1.9) ** .45 * lz ** -.5; sz = l * los.u(.50, .66)
                P = lambda i0, i1, h: tuple(p[k] + q0[k] * i0 * l + q1[k] * i1 * sz + e[k] * h * l for k in range(3)); kol = mnoz(miesz(ciemna, jasna, max(.12, min(1.0, .30 + .42 * (d[2] + .25) + .30 * nn[2] * h))), los.u(.78, 1.24)); v = (P(-1, 0, -.12), P(0, -1, .10), P(1, 0, -.12), P(0, 1, .10)); self.lisc(v, [nn] * 4, kol)

    # ---------------------------------------------------------------- ludzie
    def czlowiek(self, x, y, z, kat, los, skala=1.0, idzie=False, siedzi=False):
        """Sylwetka z kilku brył, przodem w +x: nogi, tułów ze skosem barków, głowa z włosami. W bryle dalekiej smukły ostrosłup."""
        S = self.S; k = skala * los.u(.94, 1.06); kur = mnoz(los.wybor(KURTKI), los.u(.85, 1.2)); spo = los.wybor(SPODNIE); sk = los.wybor(SKORA); wl = los.wybor(WLOSY)
        W = lambda b, d, zz, dx=0.0: ((dx - d * k, -b * k, zz * k), (dx + d * k, -b * k, zz * k), (dx + d * k, b * k, zz * k), (dx - d * k, b * k, zz * k))
        with S.obrot(kat, x, y, z):
            if self.dal:
                D = W(.30, .22, .55 if siedzi else .1); s = (0, 0, (1.35 if siedzi else 1.85) * k)
                for i in range(4): self.f((D[i], D[(i + 1) % 4], s), kur, od=(0, 0, .6 * k))
                return
            b = .40 if siedzi else .84          # biodra
            if siedzi: self.bryla(W(.19, .22, b - .12, .22 * k), W(.17, .21, b + .06, .22 * k), spo, spo)
            elif idzie:
                for zn in (-1, 1): self.bryla(self.kolo(zn * .19 * k, zn * .09 * k, .085 * k, 0, 3), self.kolo(zn * .03 * k, zn * .08 * k, .115 * k, b * k, 3), spo)
            else: self.bryla(self.kolo(0, 0, .15 * k, 0, 3), self.kolo(0, 0, .20 * k, b * k, 3), spo)
            G = W(.235, .13, b + .57); self.bryla(W(.17, .115, b), G, kur); s = (0, 0, (b + .69) * k)
            for i in range(4): self.f((G[i], G[(i + 1) % 4], s), mnoz(kur, 1.12), od=(0, 0, (b + .3) * k))
            zg = (b + .67) * k; P, Q = self.kolo(.015 * k, 0, .085 * k, zg, 4, math.pi / 4), self.kolo(.005 * k, 0, .122 * k, zg + .17 * k, 4, math.pi / 4); g = (-.01 * k, 0, zg + .255 * k); o = (0, 0, zg + .1 * k)
            for i in range(4): j = (i + 1) % 4; self.f((P[i], P[j], Q[j], Q[i]), sk if i == 3 else miesz(wl, sk, .35 if i != 1 else 0), od=o); self.f((Q[i], Q[j], g), wl, od=o)


# ---------------------------------------------------------------- światło lamp na ścianach
def natezenie(P, N, lampy, pole, tlo=.055, oplyw=.35, sufit=.95):
    """Ile światła lamp pada na punkty P (n, 3) o normalnych N. `pole(P, strefa)` — ile lamp danej strefy widzi punkt (0…1)."""
    E = np.full(len(P), tlo); Z = {}
    for x, y, z, moc, r2, st in lampy:
        if st not in Z: Z[st] = pole(P, st)
        d = np.array((x, y, z)) - P; q = (d * d).sum(1); c = np.clip(((d * N).sum(1) / np.sqrt(np.maximum(q, 1e-6)) + oplyw) / (1 + oplyw), 0, 1); E += moc * c / (q + r2) * Z[st]
    return sufit * (1 - np.exp(-E / sufit))


def doswietl(me, rola, par, rysik, pole, R_SWIATLO=11):
    """Hak eksportera: `par.x` ścian do doświetlenia z lamp wnętrza i miękkie normalne zieleni. Każda ściana ma własne wierzchołki."""
    nV = len(me.vertices); P = np.empty(nV * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(float)
    nP = len(me.polygons); FN = np.empty(nP * 3, np.float32); me.polygons.foreach_get('normal', FN); FN = FN.reshape(-1, 3); ls = np.empty(nP, np.int32); me.polygons.foreach_get('loop_start', ls); lt = np.empty(nP, np.int32); me.polygons.foreach_get('loop_total', lt)
    nL = len(me.loops); lv = np.empty(nL, np.int32); me.loops.foreach_get('vertex_index', lv); lp = np.repeat(np.arange(nP), lt); N = np.zeros((nV, 3)); N[lv] = FN[lp]
    moje = (np.round(rola[:, 0]).astype(int) % 32 == R_SWIATLO) & (par[:, 0] < 0); ziel = (np.round(rola[:, 0]).astype(int) % 32 == R_SWIATLO) & (par[:, 2] > 2.5)
    if ziel.any():
        um = me.uv_layers['M']; U = np.empty(nL * 2, np.float32); um.data.foreach_get('uv', U); U = U.reshape(-1, 2); w = ziel[lv]; n = oct_wstecz(U[w].astype(float)); f = N[lv[w]]; n = np.where(((n * f).sum(1) < -.55)[:, None], -n, n); N[lv[w]] = n; U[w] = 0; um.data.foreach_set('uv', U.ravel())
    if moje.any():
        E = natezenie(P[moje], N[moje], rysik.lampy, pole); g = (N[moje][:, 2] > .95) & (P[moje][:, 2] < getattr(rysik, 'z0', .3) + .02); print('SWIATLO posadzka parteru: 10%% %.2f, polowa %.2f, 90%% %.2f; wszystko %.2f' % (*np.percentile(E[g], (10, 50, 90)), np.median(E)), flush=True); par[moje, 0] = (E * -par[moje, 0] / 5).astype(np.float32)
    if ziel.any():
        me.polygons.foreach_set('use_smooth', np.ones(nP, bool)); me.normals_split_custom_set_from_vertices([tuple(v) for v in N])
    return int(moje.sum()), int(ziel.sum())
