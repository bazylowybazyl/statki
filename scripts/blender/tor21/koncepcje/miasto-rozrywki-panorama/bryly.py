# BRYŁY MIASTA ROZRYWKI: bufor czworokątów w numpy i sylwetki budowli. Bez bpy (poza `Bufor.siatka`), w metrach.
# Układ lokalny budowli: a — wzdłuż ringu (+ w kierunku lotu), b — w głąb tarasu (ku planecie), h — w górę od pokładu.
# Barwa ściany: (r, g, b, kod) z kodami warsztatu: 0 ceramika, .17 mosiądz, .35 fasada z oknami, .61 ciepłe kabiny, .81 listwa, 1 cyjan.
import math
import numpy as np

BIEL, KREM, PIASEK = (.80, .77, .71, 0.), (.66, .60, .50, 0.), (.58, .44, .28, 0.)
KORAL, ROZ, TURKUS, GRANAT = (.70, .24, .15, 0.), (.72, .38, .36, 0.), (.06, .34, .34, 0.), (.03, .06, .10, 0.)
ZLOTO, OKNA, ZIELEN = (.60, .39, .13, .17), (.05, .08, .10, .35), (.075, .16, .045, 0.)
L_CIEPLA, L_ZLOTA, L_KORAL, L_ROZ, L_FIOLET, L_CYJAN = (1.0, .60, .24, .81), (1.0, .74, .34, .81), (1.0, .30, .16, .81), (1.0, .16, .42, .81), (.56, .20, 1.0, .81), (.12, .82, .95, .81)
BASEN = (.10, .74, .78, .61)
rad = math.radians


class Bufor:
    def __init__(self): self.q, self.c = [], []

    def dodaj(self, Q, C):
        """Q: n × 4 × 3, C: (4,) albo n × 4."""
        Q = np.asarray(Q, np.float64).reshape(-1, 4, 3); self.q.append(Q); self.c.append(np.broadcast_to(np.asarray(C, np.float32), (len(Q), 4)).copy()); return self

    def plat(self, P, C, zamk=False):
        """Powierzchnia z siatki punktów m × n × 3; C: jedna barwa, barwa pasa (m−1) × 4 albo (m−1) × n' × 4."""
        P = np.asarray(P, float)
        if zamk: P = np.concatenate([P, P[:, :1]], 1)
        Q = np.stack([P[:-1, :-1], P[:-1, 1:], P[1:, 1:], P[1:, :-1]], 2); C = np.asarray(C, np.float32)
        if C.ndim == 2: C = np.broadcast_to(C[:, None], (*Q.shape[:2], 4))
        if C.ndim == 3: C = C.reshape(-1, 4)
        return self.dodaj(Q.reshape(-1, 4, 3), C)

    def czapka(self, R, C):
        """Wypełnia pierścień n × 3 wachlarzem od środka."""
        R = np.asarray(R, float); s = np.broadcast_to(R.mean(0), R.shape); n = np.roll(R, -1, 0); return self.dodaj(np.stack([R, n, s, s], 1), C)

    def bryla(self, W, C, dach=BIEL):
        """Warstwy m × n × 3 zamkniętych obrysów + dach."""
        self.plat(W, C, True); return self.czapka(W[-1], dach) if dach else self

    def pudlo(self, a0, a1, b0, b1, h0, h1, C, dach=None):
        o = np.array([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], float); return self.bryla(np.stack([np.column_stack([o, np.full(4, h)]) for h in (h0, h1)]), C, dach or C)

    def rura(self, P, r, C, n=6):
        """Rura wzdłuż łamanej P (m × 3); r liczba albo m, C jedna barwa albo (m−1) × 4."""
        P = np.asarray(P, float); d = np.gradient(P, axis=0); d /= np.maximum(1e-9, np.linalg.norm(d, axis=1, keepdims=True)); g = np.where(np.abs(d[:, 2:]) > .92, (1.0, 0, 0), (0, 0, 1.0))
        u = np.cross(d, g); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(d, u); k = 2 * np.pi * np.arange(n) / n; r = np.broadcast_to(np.asarray(r, float), len(P))[:, None, None]
        return self.plat(P[:, None] + r * (u[:, None] * np.cos(k)[None, :, None] + v[:, None] * np.sin(k)[None, :, None]), C, True)

    def kula(self, s, r, C, m=14, n=28, od=-90, do=90):
        f = np.radians(np.linspace(od, do, m)); k = 2 * np.pi * np.arange(n) / n; r = np.broadcast_to(np.asarray(r, float), 3)
        return self.plat(np.stack([s[0] + r[0] * np.cos(f)[:, None] * np.cos(k), s[1] + r[1] * np.cos(f)[:, None] * np.sin(k), s[2] + r[2] * np.sin(f)[:, None] * np.ones(n)], -1), C, True)

    def przeksztalc(self, f): self.q = [f(q.reshape(-1, 3)).reshape(-1, 4, 3) for q in self.q]; return self

    def obroc(self, kat, os=2, s=(0, 0, 0)):
        c, z = math.cos(kat), math.sin(kat); i, j = ((1, 2), (2, 0), (0, 1))[os]; s = np.asarray(s, float)
        def f(p): p = p - s; w = p.copy(); w[:, i] = c * p[:, i] - z * p[:, j]; w[:, j] = z * p[:, i] + c * p[:, j]; return w + s
        return self.przeksztalc(f)

    def przesun(self, a, b=0., h=0.): return self.przeksztalc(lambda p: p + (a, b, h))
    def skaluj(self, s): return self.przeksztalc(lambda p: p * np.asarray(s, float))
    def dolacz(self, inny): self.q += inny.q; self.c += inny.c; return self
    def kopia(self): b = Bufor(); b.q, b.c = [q.copy() for q in self.q], [c.copy() for c in self.c]; return b
    def tablice(self): return np.concatenate(self.q), np.concatenate(self.c)


# ── Obrysy i pasy pięter ──
def owal(a, b, n=28, k=2.6):
    """Zaokrąglony prostokąt (superelipsa) o połówkach a × b."""
    t = 2 * np.pi * np.arange(n) / n; c, s = np.cos(t), np.sin(t); return np.stack([a * np.sign(c) * np.abs(c) ** (2 / k), b * np.sign(s) * np.abs(s) ** (2 / k)], 1)


def pietra(H, modul=24.0, warga=6.0, wysun=3.5, barwa=BIEL, szyba=OKNA, h0=0.0):
    """Wysokości, wysunięcie i barwy pasów: okna i biały gzyms na przemian. → (h m, dr m, C (m−1) × 4)"""
    n = max(1, int(round(H / modul))); m = H / n; h, d, c = [], [], []
    for i in range(n):
        z = h0 + i * m; h += [z, z + m - warga, z + m - warga, z + m]; d += [0, 0, wysun, wysun]; c += [szyba, barwa, barwa, barwa]
    return np.array(h), np.array(d), np.array(c[:-1], np.float32)


def wieza(obrys, H, ksztalt=None, dach=BIEL, **q):
    """Wieża z pasami pięter. `ksztalt(v 0…1)` → (skala a, skala b, przesunięcie a, przesunięcie b, obrót)."""
    h, d, c = pietra(H, **q); B = Bufor(); obrys = np.asarray(obrys, float); r = np.hypot(*obrys.T); W = []
    for z, e in zip(h, d):
        sa, sb, da, db, k = ksztalt(z / H) if ksztalt else (1, 1, 0, 0, 0); o = obrys * (sa, sb); o = o * (1 + e / np.maximum(20, np.hypot(*o.T)))[:, None]; x, y = math.cos(k), math.sin(k)
        W.append(np.column_stack([o[:, 0] * x - o[:, 1] * y + da, o[:, 0] * y + o[:, 1] * x + db, np.full(len(o), z)]))
    return B.bryla(np.array(W), c, dach)


# ── Zestaw hoteli plażowych (powtarzany instancjami wzdłuż wybrzeża) ──
def zagiel(H=640):
    """Żagiel: płaska krawędź od kanału, wydęta ściana ku morzu, maszt ze światłem."""
    o = owal(150, 62, 30, 2.1); B = wieza(o, H, lambda v: (max(.05, (1 - v ** 2.2) ** .62), .55 + .45 * (1 - v), 118 * (1 - max(.05, (1 - v ** 2.2) ** .62)), 34 * math.sin(v * math.pi), 0), dach=BIEL)
    B.rura([(126, 0, 0), (132, 6, H * .7), (128, 0, H * 1.16)], [9, 8, 3], KREM); B.rura([(133, -8, 30), (139, -4, H * .7), (131, -2, H * 1.1)], 4.5, L_CIEPLA, 4)
    return B.dolacz(Bufor().bryla(np.stack([np.column_stack([owal(230, 120, 30) * s, np.full(30, z)]) for z, s in ((0, 1), (16, 1), (16, .97), (26, .95))]), [KREM, KREM, BIEL], KREM))


def wydma(L=980, H=230):
    """Wydma: długi, niski blok wygięty jak fala, tarasy schodzą ku plaży, na dachu ogród."""
    n = 46; u = np.linspace(-1, 1, n); a = u * L / 2; b = 120 * np.sin(u * 2.7); hg = H * (.42 + .58 * np.exp(-((u + .22) / .5) ** 2)) * np.clip((1 - np.abs(u) ** 6), .12, 1); B = Bufor(); m = 8
    for i in range(m):
        z0, z1 = hg * i / m, hg * (i + 1) / m; prz = b - 95 + 15 * i; tyl = b + 78 - 3 * i; w = z1 - 5
        for y0, y1, x0, x1, c in ((prz, prz, z0, w, OKNA), (prz - 5, prz - 5, w, z1, BIEL), (tyl, tyl, z0, w, OKNA), (tyl + 4, tyl + 4, w, z1, BIEL)): B.plat(np.stack([np.stack([a, y0, x0], 1), np.stack([a, y1, x1], 1)]), c)
        B.plat(np.stack([np.stack([a, prz - 5, z1], 1), np.stack([a, prz + 15, z1], 1)]), ZIELEN if i % 2 else BASEN if i % 4 == 0 else KREM)
    B.plat(np.stack([np.stack([a, b - 95 + 15 * m - 5, hg], 1), np.stack([a, b, hg + 7], 1), np.stack([a, b + 60, hg], 1)]), np.array([ZIELEN, KREM], np.float32)); B.rura(np.stack([a, b - 102, np.full(n, 9.)], 1), 3.5, L_CIEPLA, 4)
    return B


def iglica(H=880):
    """Iglica z trzech skręconych płatków, zwęża się ku górze jak muszla wieżyczki."""
    t = 2 * np.pi * np.arange(36) / 36; o = np.stack([np.cos(t), np.sin(t)], 1) * (78 + 24 * np.cos(3 * t))[:, None]
    B = wieza(o, H, lambda v: ((1 - .82 * v ** 1.5) * (1 + .10 * math.sin(v * 9)),) * 2 + (0, 0, 2.2 * v), dach=ZLOTO); B.rura([(0, 0, H), (0, 0, H * 1.18)], [10, 1.5], ZLOTO); B.kula((0, 0, H * 1.02), 13, L_ZLOTA, 6, 10)
    return B.dolacz(schodki(((190, 170, 20), (150, 130, 44))))


def schodki(w, k=2.6):
    B = Bufor(); z = 0
    for a, b, h in w:
        o = owal(a, b, 32, k); B.bryla(np.stack([np.column_stack([o, np.full(32, z)]), np.column_stack([o, np.full(32, h - 5)]), np.column_stack([o * 1.02, np.full(32, h - 5)]), np.column_stack([o * 1.02, np.full(32, h)])]), [OKNA, BIEL, BIEL], ZIELEN); z = h
    return B


def tarasy(H=420):
    """Kaskada: piętrzące się owale przesunięte ku plaży, na każdym ogród albo basen."""
    B = Bufor(); n = 9; z = 0
    for i in range(n):
        v = i / n; h = H * (i + 1) / n; o = owal(230 * (1 - .66 * v), 130 * (1 - .55 * v), 34) + (60 * v * math.sin(i * 1.3), 95 * v)
        B.bryla(np.stack([np.column_stack([o, np.full(34, q)]) for q in (z, z + (h - z) * .5 - 5, h - 6, h)]), [OKNA, OKNA, BIEL], BASEN if i % 3 == 1 else ZIELEN); z = h
    return B


def koral(H=560):
    """Koral: pięć pni wyrasta z jednego cokołu, na końcach kule-apartamenty."""
    B = schodki(((210, 180, 22), (150, 140, 46))); los = np.random.default_rng(4)
    for i in range(6):
        k = i * 1.05 + .3; r = 60 + 90 * (i % 2); hh = H * (.62 + .38 * ((i * 5) % 6) / 5); u = np.linspace(0, 1, 9); P = np.stack([(30 + r * u ** 1.6) * math.cos(k), (30 + r * u ** 1.6) * math.sin(k), 40 + (hh - 40) * u], 1); o = owal(34, 34, 16, 2)
        h, d, c = pietra(hh - 40); W = np.stack([np.column_stack([o * (1.1 - .35 * v + e / 40), np.full(16, 40 + z)]) + (*[np.interp(v, u, P[:, q]) for q in (0, 1)], 0) for z, e, v in zip(h, d, h / (hh - 40))]); B.bryla(W, c, KORAL)
        B.kula((*P[-1][:2], hh + 26), (52, 52, 40), [KORAL if q % 2 else OKNA for q in range(9)], 10, 18)
    return B


def blizniaki(H=760):
    """Dwie skręcone wieże spięte pierścieniem z basenem na szczycie."""
    B = Bufor()
    for s in (-1, 1):
        w = wieza(owal(58, 46, 24, 3), H, lambda v, s=s: (1 - .22 * v, 1 - .22 * v, -s * 60 * math.sin(v * math.pi / 2) ** 2, 0, s * 1.3 * v), dach=BIEL); B.dolacz(w.przesun(s * 150, 0, 0))
    k = np.linspace(0, 2 * np.pi, 49); o = np.stack([150 * np.cos(k), 74 * np.sin(k)], 1); i = o * .72; pl = lambda q, z: np.column_stack([q, np.full(49, z)])
    B.plat(np.stack([pl(i, H - 4), pl(o * .9, H - 26), pl(o, H - 4), pl(o, H + 8), pl(i, H + 8)]), np.array([OKNA, BIEL, L_CYJAN, BASEN], np.float32)); return B.dolacz(schodki(((270, 120, 20), (210, 90, 40))))


ZESTAW = dict(zagiel=zagiel, wydma=wydma, iglica=iglica, tarasy=tarasy, koral=koral, blizniaki=blizniaki)


def willa(nr=0):
    """Willa nad wodą: dwie białe płyty, taras, basen. Setki sztuk na liściach palmy i wyspach."""
    B = Bufor(); B.pudlo(-19, 19, -13, 13, 0, 5, KREM); B.pudlo(-15, 12, -8, 10, 5, 11, OKNA, BIEL); B.pudlo(-17, 15, -11, 12, 11, 12.5, BIEL)
    if nr: B.pudlo(-6, 13, -5, 9, 12.5, 18, OKNA, BIEL); B.pudlo(-9, 15, -8, 11, 18, 19.5, BIEL if nr == 1 else KORAL)
    B.pudlo(-8, 14, -25, -15, 0, 3.4, KREM, BASEN); B.pudlo(-17, 15, -11.6, -11, 9.6, 10.6, L_CIEPLA); return B


def palma_drzewo():
    """Palma: pochylony pień i dziewięć liści z dwóch płatów każdy (18 m)."""
    B = Bufor(); u = np.linspace(0, 1, 5); P = np.stack([2.4 * u ** 2, 0 * u, 15 * u], 1); B.rura(P, [.55, .42, .36, .32, .30], (.16, .11, .07, 0.), 5)
    for i in range(10):
        k = i * .6283 + (.2 if i % 2 else 0); w = np.linspace(0, 1, 5); r = 6.4 * w; z = 15 + 2.6 * np.sin(w * 2.3) - 4.4 * w ** 2.4 + (.8 if i % 2 else 0); s = 1.05 * np.sin(np.pi * np.clip(w * .85 + .12, 0, 1)); c, q = math.cos(k), math.sin(k)
        L = lambda z_, e: np.stack([2.4 + r * c - e * s * q, r * q + e * s * c, z + z_], 1); B.plat(np.stack([L(-.55 * s, -1), L(0, 0), L(-.55 * s, 1)]), np.array([(.10, .20, .05, 0.), (.085, .17, .045, 0.)], np.float32))
    return B


# ── Budowle jedyne ──
def wachlarz():
    """KASYNO „WACHLARZ”: dziewięć piór-hoteli rozłożonych jak karty w dłoni, spiętych trzema łukami; krawędź każdego pióra to ekran."""
    B = Bufor(); n = 9
    for i in range(n):
        v = i / (n - 1) * 2 - 1; kat = rad(58) * v; H = 1390 - 330 * abs(v) ** 1.6; o = owal(66, 30, 22, 3.2); w = wieza(o, H - 170, lambda q: (.62 + .62 * q ** .8, 1 - .35 * q, 0, 0, 0), dach=ZLOTO, modul=26, warga=6.5)
        w.kula((0, 0, H - 172), (80, 21, 46), [ZLOTO, KORAL, KORAL, ZLOTO, ZLOTO], 6, 22, 0, 90); m = 22; z = np.linspace(20, H - 190, m + 1); sz = 66 * (.62 + .62 * (z / (H - 170)) ** .8)
        for s in (-1, 1):                                            # ekran: pas światła na krawędzi pióra, od złota do koralu i różu
            t = np.linspace(0, 1, m)[:, None]; C = np.concatenate([(1 - t) * L_ZLOTA[:3] + t * (L_KORAL[:3] if i % 2 else L_ROZ[:3]), np.full((m, 1), .81)], 1); w.plat(np.stack([np.stack([s * (sz + 5), np.full(m + 1, -15.), z], 1), np.stack([s * (sz + 5), np.full(m + 1, 15.), z], 1)], 1), C.astype(np.float32))
        w.przesun(0, 8 * (i % 2) - 4, 170).obroc(kat, 1); B.dolacz(w)
    for r, g in ((520, 13), (820, 11), (1090, 9)):
        k = np.radians(np.linspace(-58, 58, 40)); B.rura(np.stack([r * np.sin(k), np.full(40, -36.), r * np.cos(k)], 1), g, ZLOTO); B.rura(np.stack([r * np.sin(k), np.full(40, -50.), r * np.cos(k)], 1), 4, L_CIEPLA, 4)
    B.kula((0, 0, 40), (250, 150, 190), [OKNA, BIEL, OKNA, BIEL, OKNA, BIEL, ZLOTO], 8, 36, 0, 90); return B.dolacz(schodki(((430, 300, 18), (350, 235, 42), (280, 180, 70))))


def opera():
    """OPERA „PERŁA”: świecąca kula w otwartej muszli, skorupa 900 m, żebra na przemian biel i róż."""
    B = Bufor(); n, m = 54, 16; f = np.linspace(-1, 1, n + 1); r = np.linspace(.10, 1, m)[:, None]
    def skorupa(R, wyp, C1, C2, unies):
        fal = np.abs(np.cos(f * 13.5)); k = f * rad(82); q = R * (.88 + .12 * fal) * np.cos(k * .55) ** .35; a = r * q * np.sin(k); z = r * q * np.cos(k); b = wyp * ((1 - r ** 2) - .35 * r * fal * .3)
        P = np.stack([a, b * np.ones_like(a), z], -1); C = np.array([C1 if int(i // 3) % 2 else C2 for i in range(n)], np.float32); b_ = Bufor().plat(P, np.broadcast_to(C[None], (m - 1, n, 4))); b_.plat(np.stack([P[-1], P[-1] + (0, 16, 0)]), L_ZLOTA); b_.plat(P + (0, 16, 0), OKNA); return b_.obroc(unies, 0)
    B.dolacz(skorupa(820, 330, BIEL, ROZ, rad(-24)).przesun(0, 170, 30)); B.dolacz(skorupa(620, -150, BIEL, KREM, rad(82)).przesun(0, 120, 40))
    B.kula((0, -40, 225), 175, [(1.0, .86, .70, .61) if i % 3 else (.95, .80, .66, .81) for i in range(17)], 18, 40); return B.dolacz(schodki(((640, 380, 16), (520, 300, 34))))


def kolo(R=760):
    """KOŁO „OKO FALI”: 1,5 km średnicy, w płaszczyźnie poprzecznej do kanału (pełny krąg w kadrze lotu), 48 kabin-salonów."""
    B = Bufor(); n = 144; k = np.linspace(0, 2 * np.pi, n + 1); H = R + 95; krag = lambda r, a: np.stack([np.full(n + 1, a), r * np.sin(k), H + r * np.cos(k)], 1)
    t = np.linspace(0, 1, n); tecza = np.stack([.62 + .38 * np.cos(2 * np.pi * t), .42 + .22 * np.cos(2 * np.pi * (t - .38)), .50 + .46 * np.cos(2 * np.pi * (t - .60)), np.full(n, .81)], 1).astype(np.float32)
    for a in (-34, 34): B.rura(krag(R, a), 13, BIEL); B.rura(krag(R - 42, a * 1.1), 7, tecza, 5)
    B.rura(krag(R * .70, 0), 6, BIEL, 5)
    for i in range(48):
        q = 2 * np.pi * i / 48; s, c = math.sin(q), math.cos(q)
        for a in (-34, 34): B.rura([(a * .55, 46 * s, H + 46 * c), (a, R * s, H + R * c)], 4.2, BIEL if i % 4 else ZLOTO, 4)
        B.kula((0, (R + 30) * s, H + (R + 30) * c), (30, 22, 26), [OKNA, BIEL, L_CIEPLA, BIEL, OKNA], 6, 12)
    for a in (-1, 1):
        for b in (-1, 1): B.rura([(a * 250, b * 330, 0), (a * 62, b * 26, H)], [30, 17], BIEL, 8)
        B.rura([(a * 250, -330, 0), (a * 250, 330, 0)], 20, BIEL)
    B.rura([(-105, 0, H), (105, 0, H)], 48, ZLOTO, 20); B.kula((-105, 0, H), (22, 60, 60), L_ZLOTA, 6, 20); return B


def ksiezyc(R=600):
    """HOTEL „PÓŁKSIĘŻYC”: sierp stojący na dolnym łuku, otwarty ku górze i ku palmie; środek trzyma szklana kula sali balowej."""
    n = 150; k = np.radians(np.linspace(-148, 148, n)); g = 168 * np.cos(k / 2 * .98) ** 1.25 + 7; r = R - g; o = owal(1, 1, 18, 2.4); W = []
    for i, (q, w, rr) in enumerate(zip(k, g, r)):
        e = 1.0 if i % 3 else 1.045; c = np.array([0, -math.sin(q) * rr, R - math.cos(q) * rr]); u = np.array([0, -math.sin(q), -math.cos(q)]); W.append(c + (o[:, :1] * (46 + w * .24) * e) * np.array([1., 0, 0]) + o[:, 1:] * w * e * u)
    B = Bufor().plat(np.array(W), np.array([OKNA if i % 3 else BIEL for i in range(n - 1)], np.float32), True); s = np.array([w.mean(0) for w in W]); wew = np.array([w[13] for w in W]); B.rura(np.concatenate([wew[8:-8] + (0, 0, 0)]), 6, L_ZLOTA, 5)
    for i in (0, -1): B.kula(s[i], 26, L_ZLOTA, 6, 12)
    B.kula((0, 0, R * .93), 118, [OKNA if i % 2 else ZLOTO for i in range(13)], 14, 28); B.rura([(0, -330, R * .90), (0, 330, R * .90)], 9, ZLOTO); return B.przesun(0, 0, -34).dolacz(schodki(((330, 420, 18), (240, 330, 44))))


def wulkan(H=1080, R=900):
    """AQUAPARK „WULKAN”: stromy stożek z tarasami basenów, sześć zjeżdżalni-serpentyn, wodospady i jezioro w kraterze."""
    B = Bufor(); n, m = 120, 56; k = 2 * np.pi * np.arange(n) / n; los = 1 + .10 * np.sin(3 * k + .4) + .07 * np.sin(7 * k) + .03 * np.sin(17 * k); W, C = [], []; prom = lambda v: 165 + R * (1 - v) ** 2.1
    for i in range(m):
        v = i / (m - 1); u = v * 14; st = min(1, (int(u) + min(1, (u % 1) * 2.6)) / 14); r = prom(st); q = 1 - .55 * st; W.append(np.stack([r * (1 + (los - 1) * q) * np.cos(k), r * (1 + (los - 1) * q) * np.sin(k) * .9, np.full(n, H * v)], 1)); d = int(u)
        C.append([BASEN if (j * 7 + d * 13) % 120 < 26 and d % 2 else (.36, .27, .18, 0.) if u % 1 < .38 and math.sin(j * .47 + d * 2.1) + math.sin(j * .21 - d) > .2 else (.11, .20, .055, 0.) if math.sin(j * .33 + d * 1.7) > .3 else ZIELEN for j in range(n)])
    B.plat(np.array(W), np.array(C[:-1], np.float32), True); g = W[-1].copy(); g[:, 2] -= 44; g[:, :2] *= .80; B.plat(np.stack([W[-1], g]), KREM, True); B.czapka(g, BASEN); w = W[-1] * (1.03, 1.03, 1) + (0, 0, 4); B.rura(np.concatenate([w, w[:1]]), 7, L_KORAL, 5)
    for q in (.35, 2.2, 3.5, 5.1):                                          # wodospady z krateru
        v = np.linspace(.99, 0, 30); r = prom(v) + 16; s = 26 + 34 * (1 - v); B.plat(np.stack([np.stack([r * math.cos(q) - s * e * math.sin(q), (r * math.sin(q) + s * e * math.cos(q)) * .9, H * v + 6], 1) for e in (-1, 1)]), (.72, .86, .90, .61))
    for i, c in enumerate((L_CYJAN, L_KORAL, L_ZLOTA, L_CYJAN, L_ROZ, L_ZLOTA)):
        u = np.linspace(0, 1, 130); q = i * 1.047 + (8.2 if i % 2 else -7.0) * u; z = 14 + (H - 30) * (1 - u) ** 1.25; r = prom(np.clip(z / H, 0, 1)) + 46 + 20 * np.sin(u * 60 + i); P = np.stack([r * np.cos(q), r * np.sin(q) * .9, z], 1); B.rura(P, 8, c, 6)
    for i in range(3): q = 1.1 + i * 2.1; B.kula(((R + 190) * math.cos(q), (R + 190) * math.sin(q) * .9, 0), (150, 150, 105), [L_CIEPLA if j % 3 == 2 else OKNA for j in range(8)], 9, 26, 0, 90)
    return B


def latarnia(H=1480):
    """LATARNIA: skręcony, wysmukły słup z galerią i głowicą światła; najwyższy punkt wybrzeża."""
    B = wieza(owal(78, 78, 8, 7), H, lambda v: (1 - .66 * v ** .8,) * 2 + (0, 0, 2.6 * v), dach=ZLOTO, modul=30, warga=9); k = 2 * np.pi * np.arange(32) / 32; o = np.stack([np.cos(k), np.sin(k)], 1); pl = lambda r, z: np.column_stack([o * r, np.full(32, z)])
    B.bryla(np.stack([pl(24, H - 60), pl(100, H), pl(104, H + 14), pl(52, H + 16), pl(50, H + 92), pl(76, H + 96), pl(6, H + 150)]), [KREM, ZLOTO, BIEL, (1., .84, .55, .925), BIEL, ZLOTO], ZLOTO); B.rura([(0, 0, H + 150), (0, 0, H + 260)], [6, 1], ZLOTO)
    u = np.linspace(0, 1, 60)
    for s in (0, np.pi): B.rura(np.stack([(82 - 52 * u ** .8) * np.cos(s + .4 + 7.5 * u), (82 - 52 * u ** .8) * np.sin(s + .4 + 7.5 * u), 20 + (H - 90) * u], 1), 4.5, L_CIEPLA, 4)
    return B.dolacz(schodki(((250, 210, 18), (180, 150, 46), (120, 110, 80))))


def terminal():
    """TERMINAL PROMÓW „ŻAGLE”: siedem łupin nad halą, za nimi pomosty dla promów 634 m."""
    B = Bufor(); m, n = 14, 20
    for i in range(7):
        x = (i - 3) * 265; H = 430 - 46 * abs(i - 3) ** 1.25; v = np.linspace(0, 1, m)[:, None]; u = np.linspace(-1, 1, n)[None]; w = 175 * (1 - v ** 1.7) ** .7
        P = np.stack([x + u * w + 60 * v ** 2, -150 + 330 * v ** 1.6 + 90 * u ** 2 * (1 - v), H * np.sin(v * np.pi / 2) ** .85 * (1 - .42 * u ** 2 * (1 - v * .6))], -1); B.plat(P, BIEL); B.plat(P + (0, 9, -5), OKNA); B.rura(P[:, 0], 5, L_ZLOTA, 4); B.rura(P[:, -1], 5, L_ZLOTA, 4)
        B.plat(np.stack([P[0], P[0] * (1, 1, 0)]), OKNA)
    B.bryla(np.stack([np.column_stack([owal(1050, 260, 48, 5), np.full(48, z)]) for z in (0, 34, 40)]), [OKNA, BIEL], KREM)
    for i in range(4): x = -750 + 500 * i; B.pudlo(x - 26, x + 26, 230, 1080, 0, 22, KREM); B.pudlo(x - 3, x + 3, 240, 1070, 22, 25, L_CIEPLA); B.kula((x, 1080, 10), (70, 70, 46), [OKNA, BIEL, OKNA, ZLOTO], 5, 20, 0, 90)
    return B


def zeton(r):
    """Wyspa-żeton: stos okrągłych kondygnacji kasyna z karbami jak na żetonie."""
    B = Bufor(); n = 60; k = 2 * np.pi * np.arange(n) / n; o = np.stack([np.cos(k), np.sin(k)], 1); z = 8.0; pl = lambda q, h: np.column_stack([o * q, np.full(n, h)])
    for i, (q, h) in enumerate(((.80, 64), (.70, 58), (.60, 74), (.42, 70))):
        q *= r; h *= r / 330; kr = np.array([[L_KORAL if i % 2 else L_ZLOTA] if (j // 5) % 2 else [BIEL] for j in range(n)], np.float32)[:, 0]; B.plat(np.stack([pl(q, z), pl(q, z + h * .30)]), OKNA, True); B.plat(np.stack([pl(q * 1.02, z + h * .30), pl(q * 1.02, z + h * .56)]), kr[None], True); B.plat(np.stack([pl(q, z + h * .56), pl(q, z + h * .9), pl(q * 1.03, z + h * .9), pl(q * 1.03, z + h)]), np.array([OKNA, BIEL, BIEL], np.float32), True); B.czapka(pl(q * 1.03, z + h), ZIELEN if i % 2 else KREM); z += h
    B.kula((0, 0, z), r * .30, [OKNA, ZLOTO, OKNA, ZLOTO, OKNA, L_CIEPLA], 7, 30, 0, 90); return B


def pawilon_mariny():
    B = Bufor(); n = 40; k = 2 * np.pi * np.arange(n) / n; o = np.stack([np.cos(k), np.sin(k)], 1); r = 1 + .16 * np.cos(5 * k); pl = lambda q, h: np.column_stack([o * (q * r)[:, None], np.full(n, h)])
    B.bryla(np.stack([pl(120, 0), pl(150, 40), pl(238, 58), pl(240, 66), pl(150, 76), pl(110, 150), pl(150, 168), pl(152, 175), pl(40, 230)]), [OKNA, L_CIEPLA, BIEL, BIEL, OKNA, L_CIEPLA, BIEL, BIEL], ZLOTO); return B


def kropla(H=560):
    """HOTEL „KROPLA”: wisi pod grzywą (h rośnie w dół od okapu), najgrubszy w połowie, na dole szklany salon."""
    return wieza(owal(62, 62, 26, 2.2), H, lambda v: (.34 + .80 * math.sin(math.pi * min(1, v * .92 + .04)) ** .9,) * 2 + (0, 0, .5 * v), dach=L_ZLOTA)


def pierscien(r=95):
    B = Bufor(); k = np.linspace(0, 2 * np.pi, 37); B.rura(np.stack([0 * k, r * np.cos(k), r * np.sin(k)], 1), 6, L_CYJAN, 5); B.rura(np.stack([0 * k + 10, (r + 9) * np.cos(k), (r + 9) * np.sin(k)], 1), 6, BIEL, 5); return B


def parasol():
    B = Bufor(); k = 2 * np.pi * np.arange(8) / 8; o = np.stack([np.cos(k), np.sin(k)], 1); W = np.stack([np.column_stack([o * 3.4, np.full(8, 2.6)]), np.column_stack([o * .1, np.full(8, 3.9)])]); B.plat(W, np.array([[KORAL if j % 2 else BIEL for j in range(8)]], np.float32), True); B.pudlo(-3.6, -1.4, -4.2, -.2, .3, .9, BIEL); B.pudlo(1.4, 3.6, -4.2, -.2, .3, .9, TURKUS); return B


def klub_plazowy(nr=0):
    """Pawilon na plaży: falisty dach na słupach, taras, basen."""
    B = Bufor(); u = np.linspace(-1, 1, 15); a = 46 * u; z = 13 + 4.5 * np.sin(u * 5 + nr) ; B.plat(np.stack([np.stack([a, np.full(15, y), z + e], 1) for y, e in ((-20, 0), (0, 3), (20, 0), (20, -1.6), (-20, -1.6), (-20, 0))]), BIEL if nr else KREM); B.pudlo(-38, 38, -11, 14, 0, 9, OKNA); B.pudlo(-52, 52, -34, 24, 0, 2, PIASEK); B.pudlo(-30, 12, -31, -20, 2, 2.6, BASEN); B.pudlo(-40, 40, -11.6, -11, 8, 9, L_CIEPLA); return B


def molo(L=820):
    """Molo z restauracją na końcu."""
    B = Bufor(); B.pudlo(-9, 9, 0, L, 5, 7, KREM); B.pudlo(-9.6, -9, 0, L, 7, 7.8, L_CIEPLA); B.pudlo(9, 9.6, 0, L, 7, 7.8, L_CIEPLA)
    for y in range(30, L, 60): B.pudlo(-8, -6, y, y + 2, -8, 5, BIEL); B.pudlo(6, 8, y, y + 2, -8, 5, BIEL)
    return B.dolacz(schodki(((70, 70, 14), (52, 52, 30), (34, 34, 44)), 2).kula((0, 0, 44), (30, 30, 22), [OKNA, ZLOTO, OKNA, L_CIEPLA], 5, 20, 0, 90).przesun(0, L + 50, 4))
