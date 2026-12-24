# BUDOWLE „PALMA NOVA” — bryły z sylwetką (szara bryła koncepcji, nie model końcowy). Układ: +X lico ku wodzie, +Z góra, z = 0 grunt, metry.
# Zasada wyglądu: warstwy jak w Klifie — co kilka kondygnacji biały okap nad cofniętym szkłem, ciepłe światło pod okapem.
import math
import numpy as np

BIEL, KOSC, PIASKOWIEC = (.80, .77, .71, 0), (.62, .57, .47, 0), (.58, .44, .29, 0)
SZKLO, GRAFIT, TYTAN = (.019, .14, .164, .35), (.05, .06, .075, 0), (.32, .37, .41, 0)
ZLOTO, LISTWA, CIEPLE = (.82, .456, .114, .17), (1.0, .55, .19, .81), (1.0, .48, .16, .61)
AQUA, ZIEL, TRAWA = (.061, .747, .886, 1.0), (.035, .11, .035, 0), (.10, .20, .06, 0)
CZERW, ROZ, FIOLET, BASEN, DREWNO = (.40, .025, .045, 0), (1.0, .10, .42, .82), (.38, .16, 1.0, .82), (.05, .52, .55, 0), (.26, .15, .075, 0)


class B:
    def __init__(self): self.P, self.F, self.C, self.n = [], [], [], 0

    def dodaj(self, P, F, C):
        P = np.asarray(P, float).reshape(-1, 3); F = np.asarray(F, int).reshape(-1, 3); C = np.broadcast_to(np.asarray(C, float), (len(F), 4)) if np.ndim(C) == 1 else np.asarray(C, float)
        self.P.append(P[F].reshape(-1, 3)); self.F.append(np.arange(3 * len(F)).reshape(-1, 3) + self.n); self.C.append(np.repeat(C, 3, 0)); self.n += 3 * len(F)

    def loft(self, R, C, dno=None, dach=None, zamkniety=True):
        """R: m × n × 3 pierścieni (przeciwnie do zegara), C: barwa na każdy z m − 1 pasów."""
        R = np.asarray(R, float); m, n, _ = R.shape; v = np.arange(m * n).reshape(m, n); k = n if zamkniety else n - 1; i = np.arange(k); j = (i + 1) % n
        a, b, c, d = v[:-1][:, i], v[:-1][:, j], v[1:][:, j], v[1:][:, i]; F = np.stack([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], 2).reshape(-1, 3); C = np.asarray(C, float); C = np.broadcast_to(C, (m - 1, 4)) if C.ndim == 1 else C
        self.dodaj(R.reshape(-1, 3), F, np.repeat(C, 2 * k, 0))
        for q, kol in ((R[0][::-1], dno), (R[-1], dach)):
            if kol is not None: s = q.mean(0); self.dodaj(np.vstack([q, s]), [(i, (i + 1) % n, n) for i in range(n)], kol)

    def pudlo(self, x0, x1, y0, y1, z0, z1, C, gora=None): self.loft([[(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)] for z in (z0, z1)], C, C, gora or C)

    def walec(self, x, y, z0, z1, r0, r1, C, n=16, dach=None): a = np.arange(n) * 2 * np.pi / n; self.loft([np.stack([x + r * np.cos(a), y + r * np.sin(a), np.full(n, z)], 1) for r, z in ((r0, z0), (r1, z1))], C, None, dach or C)

    def belka(self, P, r, C, n=6, plask=1.0, gora=(0, 0, 1)):
        """Rura po łamanej P; r — promień albo tablica promieni."""
        P = np.asarray(P, float); r = np.broadcast_to(np.asarray(r, float), len(P)); t = np.gradient(P, axis=0); t /= np.maximum(1e-9, np.linalg.norm(t, axis=1, keepdims=True)); u = np.cross(t, gora); z = np.linalg.norm(u, axis=1) < 1e-3; u[z] = np.cross(t[z], (0, 1, 0))
        u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(t, u); a = np.arange(n) * 2 * np.pi / n + np.pi / n; self.loft(P[:, None] + r[:, None, None] * (u[:, None] * np.cos(a)[None, :, None] + w[:, None] * plask * np.sin(a)[None, :, None]), C, C, C)

    def siatka(self, nazwa, material=None):
        import baza
        P, F, C = np.concatenate(self.P), np.concatenate(self.F), np.concatenate(self.C); return baza.siatka(nazwa, P, F.ravel(), [('Color', 'FLOAT_COLOR', C)], material or baza.material_kodow())


def odsun(P, d):
    """Obrys przesunięty na zewnątrz o d (wielokąt przeciwnie do zegara)."""
    a, b = P - np.roll(P, 1, 0), np.roll(P, -1, 0) - P; f = lambda e: np.stack([e[:, 1], -e[:, 0]], 1) / np.maximum(1e-9, np.hypot(*e.T))[:, None]; n = f(a) + f(b); return P + n * (d / np.maximum(.35, (n * n).sum(1) / 2) / 2 * 1.0)[:, None] if np.ndim(d) == 0 else P


def pietra(b, obrys, z0, z1, dh=17.0, okap=3.4, wneka=2.2, szklo=SZKLO, plyta=BIEL, dach=BIEL, swiatlo=LISTWA, co=3):
    """Bryła z kondygnacji: obrys(t) → n × 2 na wysokości t = 0…1. Co `co`-ta płyta ma pod okapem listwę światła."""
    k = max(1, round((z1 - z0) / dh)); dh = (z1 - z0) / k; R, C = [], []; zz = lambda Q, z: np.column_stack([Q, np.full(len(Q), z)])
    for i in range(k):
        a, c = obrys(i / k), obrys((i + .74) / k); w0, w1, o1 = odsun(a, -wneka), odsun(c, -wneka), odsun(c, okap); z = z0 + i * dh; h1, h2 = z + dh * .74, z + dh * (.98 if i < k - 1 else 1)
        R += [zz(w0, z), zz(w1, h1), zz(o1, h1 + (1.2 if i % co == co - 1 else 0)), zz(o1, h2)]; C += [szklo, swiatlo if i % co == co - 1 else KOSC, plyta, plyta]
    b.loft(R, C[:-1], None, dach)


def elipsa(a, c, n=28, kat=0.0, x=0.0, y=0.0, p=2.0):
    t = np.arange(n) * 2 * np.pi / n; u, v = a * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / p), c * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / p); return np.stack([x + u * math.cos(kat) - v * math.sin(kat), y + u * math.sin(kat) + v * math.cos(kat)], 1)


def pas_luku(R, sz, a, c, n=14):
    """Obrys łukowego skrzydła (środek łuku po stronie wody, x > 0): promień osi R, kąty a…c."""
    t = np.linspace(a, c, n); f = lambda r: np.stack([R - r * np.cos(t), r * np.sin(t)], 1); return np.concatenate([f(R + sz / 2)[::-1], f(R - sz / 2)])[::-1]


# ═══ Dominanty (jedyne) ═══
def pelnia():
    """Hotel-pierścień stojący w poprzek osi: 1100 m wysokości, 980 m światła między ramionami; przez środek widać Welon."""
    b = B(); R0, H0 = 520.0, 560.0; n = 150; a = np.linspace(0, 2 * np.pi, n + 1)[:-1] - np.pi / 2; gr = 74 + 34 * (1 - np.sin(a)) / 2; gl = 52 + 40 * (1 - np.sin(a)) / 2       # grubość promieniowa i głębokość: u dołu masywniej
    q = np.array([(-.5, .72), (-.36, 1), (.36, 1), (.5, .72), (.5, -.72), (.36, -1), (-.36, -1), (-.5, -.72)]); barwy = [BIEL, SZKLO, BIEL, ZLOTO, BIEL, SZKLO, BIEL, BIEL]
    P = np.stack([np.stack([gl[i] * q[:, 1], (R0 + gr[i] * q[:, 0] * -1) * math.cos(a[i]) * np.ones(8), H0 + (R0 + gr[i] * q[:, 0] * -1) * math.sin(a[i]) * np.ones(8)], 1) for i in range(n)]); P = np.concatenate([P, P[:1]])
    for j in range(8): b.loft(P[:, [j, (j + 1) % 8]], barwy[j], zamkniety=False)
    for r, s, kol, w in ((R0 - 58, 60, LISTWA, 5.0), (R0 + 40, 0, LISTWA, 4.0)):                          # świetlne krawędzie
        for x in ((-s, s) if s else (0,)): t = np.linspace(0, 2 * np.pi, 121); b.belka(np.stack([np.full(121, x), r * np.cos(t), H0 + r * np.sin(t)], 1), w, kol, 4, gora=(1, 0, 0))
    for i in range(24):                                                                                    # żebra co 15° i tarasy ogrodów u stóp
        t = i * np.pi / 12; c, s = math.cos(t), math.sin(t); g = 60 + 34 * (1 - s) / 2; b.belka([(x, (R0 + 62) * c, H0 + (R0 + 62) * s) for x in np.linspace(-g, g, 5)], 7, BIEL, 4, gora=(0, c, s))
    for z0, z1, r in ((0, 26, 1.0), (26, 52, .84), (52, 82, .66)): pietra(b, lambda t, r=r: elipsa(150 * r, 350 * r, 40), z0, z1, 26, 6, 3, dach=ZIEL)
    pietra(b, lambda t: elipsa(70, 150, 30), 82, 128, 23, 5); b.walec(118, 0, 26, 27.5, 26, 26, BASEN, 24); return b
def blizniak():
    """Para wież na końcach falochronu: brama, przez którą przechodzi oś."""
    b = B(); pietra(b, lambda t: elipsa(40 * (1 - .45 * t), 27 * (1 - .3 * t), 18, 1.1 * t), 0, 430, 18, 4); b.walec(0, 0, 430, 470, 15, 4, SZKLO, 14, LISTWA); b.belka([(0, 0, 465), (0, 0, 560)], (4, .6), ZLOTO); pietra(b, lambda t: elipsa(92, 92, 26), -6, 22, 14, 6, dach=ZIEL); return b
def fortuna():
    """Kasyno „Fortuna”: obracająca się tarcza 620 m, przechylona 23° ku wjazdowi, na trzech splecionych nogach."""
    b = B(); H, R, prz = 400.0, 310.0, math.radians(23); X = np.array([math.cos(prz), 0, -math.sin(prz)]); Y = np.array([0, 1.0, 0]); Z = np.array([math.sin(prz), 0, math.cos(prz)]); S = np.array([0, 0, H]); t = np.arange(72) * 2 * np.pi / 72
    kr = lambda r, z: S + r * (np.cos(t)[:, None] * X + np.sin(t)[:, None] * Y) + z * Z
    b.loft([kr(60, -120), kr(190, -66), kr(292, -30), kr(R, -16), kr(R + 5, -4), kr(R + 5, 8), kr(R - 4, 16), kr(R - 22, 16), kr(R - 26, 4)], [BIEL, SZKLO, BIEL, LISTWA, BIEL, ZLOTO, ZIEL, BIEL], BIEL)
    a, c, d = kr(R - 26, 4), kr(150, -10), kr(64, 26); F = [(i, (i + 1) % 72, 72 + (i + 1) % 72, 72 + i) for i in range(72)]
    for f in F: k = CZERW if (f[0] // 3) % 2 else GRAFIT; b.dodaj(np.vstack([a, c])[list(f)], [(0, 1, 2), (0, 2, 3)], TRAWA if f[0] // 3 in (0, 12) else k)
    for i in range(24): q = i * 3; b.belka([kr(R - 26, 6)[q], kr(150, -7)[q]], 2.2, LISTWA if i % 2 else ZLOTO, 4)
    b.loft([c, kr(120, 6), d, kr(40, 60), kr(8, 116)], [ZLOTO, SZKLO, BIEL, SZKLO], None, LISTWA)
    for j in range(3): f = np.linspace(0, 1, 16); k = j * 2.094 + 1.5 * f; r = 120 - 62 * f ** .7 + 10; b.belka(np.stack([r * np.cos(k), r * np.sin(k), -8 + f * (H - 92)], 1) + np.outer(f ** 2, S + -110 * Z - (0, 0, H - 100)), 30 - 8 * f, BIEL, 8)
    pietra(b, lambda t: elipsa(34, 34, 18), 0, H - 105, 20, 3, plyta=ZLOTO); pietra(b, lambda t: elipsa(215 - 40 * t, 250 - 40 * t, 40), -8, 44, 17, 7, dach=ZIEL); return b
def zagle():
    """Trzy żagle: hotele z masztem od strony lądu, 860 / 680 / 520 m."""
    b = B()
    for y, H, x, k in ((0, 860, 0, 0), (-150, 680, 34, .10), (128, 520, 58, -.12)): zagiel_(b, H, x, y, k)
    pietra(b, lambda t: elipsa(130, 260, 40, p=2.6), -8, 30, 19, 6, dach=ZIEL); return b
def zagiel(): b = B(); zagiel_(b, 520, 0, 0, 0); pietra(b, lambda t: elipsa(90, 78, 30), -8, 24, 16, 5, dach=ZIEL); return b
def zagiel_(b, H, x0, y0, obr):
    L0 = H * .19; W0 = H * .085; c, s = math.cos(obr), math.sin(obr)
    def ob(t): L = L0 * (max(1e-3, 1 - t) ** .62) * (1 + .35 * math.sin(math.pi * t)); W = W0 * (1 - .55 * t); u = np.linspace(0, np.pi, 9); f = np.stack([-L0 * .5 + L * np.sin(u), -W * np.cos(u)], 1); q = np.vstack([f, [(-L0 * .5 - 8, W * .55), (-L0 * .5 - 8, -W * .55)]]); return np.stack([x0 + q[:, 0] * c - q[:, 1] * s, y0 + q[:, 0] * s + q[:, 1] * c], 1)
    pietra(b, ob, 0, H, 21, 3.4, dach=BIEL); f = np.linspace(0, 1.13, 12); m = np.array([[*(np.array([x0, y0]) + np.array([(-L0 * .5 - 14) * c, (-L0 * .5 - 14) * s])), H * q] for q in f]); b.belka(m, 13 - 10 * f / 1.13, BIEL, 6)
    for z in np.linspace(.12, .92, 6): q = ob(z); b.belka([(*q[-1], z * H), (*q[4], z * H - H * .06)], 3.0, ZLOTO, 4)
    q = np.array([(*ob(t)[4], t * H) for t in np.linspace(.02, .985, 24)]); b.belka(q + (3, 0, 0), 3.4, LISTWA, 4)
def muszla():
    """Opera i arena: pięć żebrowanych skorup otwartych ku palmie."""
    b = B()
    for j in range(5):
        s = 1 - .15 * j; x0 = -150 + 74 * j; W, H, L = 290 * s, 250 * s, 210 * s; th = np.linspace(0, np.pi, 33); u = np.linspace(0, 1, 9); f = lambda t, a: np.array([x0 + L * (t - .35) , W * math.cos(a) * math.sqrt(max(0, 1 - (1 - t) ** 2.2)), H * math.sin(a) * math.sqrt(max(0, 1 - (1 - t) ** 2.4)) * (1 + .20 * t)]); S = np.array([[f(t, a) for a in th] for t in u])
        zyg = 1 + .035 * np.cos(np.arange(33) * np.pi); S[:, :, 1:] *= zyg[None, :, None]; b.loft(S, BIEL, zamkniety=False); b.loft(S[::-1] * (1, .975, .97), KOSC, zamkniety=False); b.belka(S[-1], 5.5, ZLOTO, 4, gora=(1, 0, 0)); g = S[-1] * (1, .93, .93) - (26, 0, 0); o = np.array([[g[0, 0], 0, 0]]); b.dodaj(np.vstack([g, o]), [(i, i + 1, 33) for i in range(32)], CIEPLE if j == 4 else SZKLO)
    pietra(b, lambda t: elipsa(330 - 40 * t, 345 - 40 * t, 48), -10, 22, 16, 8, dach=KOSC); b.pudlo(180, 420, -60, 60, -10, 9, KOSC); return b
def latarnia():
    """Latarnia portu jachtów, 1050 m: skręcony pień z trzema galeriami i lampą, którą widać z całego kanału."""
    b = B(); g = lambda t: np.stack([(62 * (1 - .66 * t ** .8) * (1 + .16 * np.cos(3 * a))) * np.array([np.cos(a + 1.7 * t), np.sin(a + 1.7 * t)]).T for a in np.arange(30) * 2 * np.pi / 30]).reshape(30, 2) if False else (lambda a: np.stack([62 * (1 - .66 * t ** .8) * (1 + .16 * np.cos(3 * a)) * np.cos(a + 1.7 * t), 62 * (1 - .66 * t ** .8) * (1 + .16 * np.cos(3 * a)) * np.sin(a + 1.7 * t)], 1))(np.arange(30) * 2 * np.pi / 30)
    pietra(b, g, 0, 900, 25, 3.6, 2.4)
    for z, r in ((300, 88), (620, 70), (890, 74)): a = np.arange(36) * 2 * np.pi / 36; k = lambda q, h: np.stack([q * np.cos(a), q * np.sin(a), np.full(36, h)], 1); b.loft([k(r * .5, z - 34), k(r, z - 4), k(r + 3, z + 3), k(r + 3, z + 11), k(r - 4, z + 12)], [BIEL, LISTWA, BIEL, BIEL], None, ZIEL)
    b.walec(0, 0, 902, 984, 25, 31, LISTWA, 24); b.walec(0, 0, 984, 994, 40, 40, BIEL, 24); b.walec(0, 0, 994, 1050, 30, 2, SZKLO, 24)
    for i in range(12): a = i * np.pi / 6; b.belka([(33 * math.cos(a), 33 * math.sin(a), 900), (36 * math.cos(a), 36 * math.sin(a), 986)], 2.2, ZLOTO, 4)
    pietra(b, lambda t: elipsa(112 - 26 * t, 112 - 26 * t, 34), -12, 40, 17, 7, dach=ZIEL); return b
def terminal():
    """Dworzec Morski: pięć fal dachu nad halą 460 × 1000 m i cztery pirsy; oś palmy przechodzi środkiem."""
    b = B(); X = np.linspace(-520, 560, 61)
    for i, (y0, y1, h, f) in enumerate(((-230, -138, 74, .0), (-138, -46, 104, 1.1), (-46, 46, 140, 2.2), (46, 138, 104, 1.1), (138, 230, 74, .0))):
        t = np.linspace(0, np.pi, 11); S = np.array([[(x, (y0 + y1) / 2 - (y1 - y0) / 2 * math.cos(a), 26 + (h * (.72 + .28 * math.cos(x / 150 + f)) - 26) * math.sin(a) ** .8) for a in t] for x in X]); zeb = np.where(np.arange(60)[:, None] % 5 == 4, 1.0, 0.0); b.loft(S[:, ::-1], np.where(zeb > 0, np.array(LISTWA), np.array(BIEL if i % 2 == 0 else (.70, .76, .78, 0))), zamkniety=False)
        for e in (0, -1): b.dodaj(np.vstack([S[e], [[X[e], (y0 + y1) / 2, 0]]]), [(q, q + 1, 11) for q in range(10)], CIEPLE); b.belka(S[e], 4, ZLOTO, 4, gora=(1, 0, 0))
    b.pudlo(-520, 560, -232, 232, -10, 26, SZKLO, BIEL)
    for s in (-1, 1):
        for x in (-300, 60, 420): b.pudlo(x - 24, x + 24, *sorted((s * 230, s * 690)), 4, 20, SZKLO, BIEL); b.belka([(x, s * 230, 27), (x, s * 690, 27)], 3, LISTWA, 4)
    return b
def kolo():
    b = B(); t = np.linspace(0, 2 * np.pi, 73); R, H = 200, 226
    for x in (-13, 13): b.belka(np.stack([np.full(73, x), R * np.cos(t), H + R * np.sin(t)], 1), 4.5, BIEL, 5, gora=(1, 0, 0))
    b.belka(np.stack([np.zeros(73), (R + 6) * np.cos(t), H + (R + 6) * np.sin(t)], 1), 3.4, ROZ, 4, gora=(1, 0, 0))
    for i in range(24): a = i * np.pi / 12; b.belka([(0, 8 * math.cos(a), H + 8 * math.sin(a)), (0, R * math.cos(a), H + R * math.sin(a))], 1.3, TYTAN, 4, gora=(1, 0, 0)); b.walec(0, (R + 14) * math.cos(a), H + (R + 14) * math.sin(a) - 7, H + (R + 14) * math.sin(a) + 7, 8, 8, CIEPLE, 8, BIEL)
    for s in (-1, 1):
        for x in (-46, 46): b.belka([(x, s * 92, 0), (x * .25, 0, H)], (8, 5), BIEL, 5)
    pietra(b, lambda t: elipsa(130, 150, 34), -14, 14, 14, 5, dach=DREWNO); return b


# ═══ Kasyna (cztery rodzaje, skale i obroty) ═══
def zetony():
    b = B(); los = np.random.default_rng(4); z = 0.0
    for i in range(12): r = (92, 96, 90, 86, 92, 84, 80, 86, 76, 70, 74, 60)[i]; dx, dy = los.uniform(-13, 13, 2) if i else (0, 0); pietra(b, lambda t: elipsa(r, r, 36, x=dx, y=dy), z, z + 27, 27, 3, 5, plyta=(BIEL, ZLOTO, (.55, .09, .10, 0))[i % 3], dach=ZIEL if i > 8 else BIEL, co=1, swiatlo=LISTWA if i % 2 else ROZ); z += 27.5
    b.walec(0, 0, z, z + 34, 30, 22, SZKLO, 24, LISTWA); b.belka([(0, 0, z + 30), (0, 0, z + 112)], (3, .5), ZLOTO); pietra(b, lambda t: elipsa(150, 170, 36), -8, 20, 14, 6, dach=ZIEL); return b
def diament():
    b = B(); a = np.arange(12) * 2 * np.pi / 12; k = lambda r, z, o=0.: np.stack([r * np.cos(a + o), r * np.sin(a + o), np.full(12, z)], 1); R = [k(26, 0), k(96, 150, .26), k(124, 236), k(118, 268, .26), k(78, 316)]; b.loft(R, [SZKLO, (.05, .22, .30, .35), LISTWA, SZKLO], None, BASEN)
    for i in range(12):
        for p, q in zip(R[:-1], R[1:]): b.belka([p[i], q[i]], 3, ZLOTO, 4)
    for q in R[1:]: b.belka(np.vstack([q, q[:1]]), 3.2, BIEL, 4)
    pietra(b, lambda t: elipsa(150 - 30 * t, 165 - 30 * t, 32), -8, 34, 14, 6, dach=ZIEL); return b
def piramida():
    b = B()
    for i in range(9): s = 1 - i * .098; pietra(b, lambda t: elipsa(138 * s, 138 * s, 28, .0, p=5), i * 24, i * 24 + 24, 24, 4, 7, plyta=PIASKOWIEC if i % 2 else BIEL, dach=ZIEL, co=1)
    b.loft([elipsa_3(24, 216), elipsa_3(24, 246), elipsa_3(1, 292)], [SZKLO, LISTWA], None, ZLOTO); b.pudlo(120, 190, -26, 26, -8, 12, PIASKOWIEC); return b
def elipsa_3(r, z): return np.column_stack([elipsa(r, r, 28, p=5), np.full(28, z)])
def kosci():
    b = B()
    for x, y, z, s, o in ((0, -52, 0, 122, .25), (10, 66, 0, 104, -.35), (0, 4, 124, 96, .75)):
        pietra(b, lambda t: elipsa(s / 2, s / 2, 28, o, x, y, p=9), z, z + s, 20, 1.6, 1.4, plyta=BIEL if z else (.55, .06, .08, 0), dach=BIEL)
        for i, (u, v) in enumerate(((-.25, .25), (.25, .25), (0, .5), (-.25, .75), (.25, .75))): c, d = math.cos(o), math.sin(o); p = np.array([x + s * .53 * c - u * s * d, y + s * .53 * d + u * s * c, z + v * s]); b.belka([p - (c * 3, d * 3, 0), p + (c * 3, d * 3, 0)], s * .075, LISTWA, 10)
    pietra(b, lambda t: elipsa(118, 155, 32, p=3), -10, 0, 10, 6, dach=KOSC); return b


# ═══ Hotele i zabudowa powtarzalna ═══
def _skrzydlo(b, R, sz, pol, H, profil, dh=15.0, tarasy=ZIEL):
    """Łukowy hotel, którego kondygnacje cofają się według profil(z/H) → (początek, koniec) w −1…1."""
    k = round(H / dh)
    for i in range(k):
        a, c = profil(i / k); a1, c1 = profil(min(1, (i + 1) / k)); z = i * dh
        if c - a < .06: break
        pietra(b, lambda t: pas_luku(R, sz * (1 - .28 * i / k), a * pol, c * pol), z, z + dh, dh, 3.6, 2.4, dach=tarasy, co=1 if i % 3 == 0 else 9, swiatlo=LISTWA)
def grzebien(): b = B(); _skrzydlo(b, 420, 44, .45, 150, lambda t: (-1 + .62 * t ** 1.5, 1 - .62 * t ** 1.5)); _basen(b, 74, 60); return b
def fala(): b = B(); _skrzydlo(b, 460, 46, .47, 195, lambda t: (-1 + 1.45 * t ** 1.25, 1 - .12 * t)); _basen(b, 82, 46); return b
def _basen(b, x, w): b.loft([np.column_stack([elipsa(20, w, 24, x=x), np.full(24, z)]) for z in (-8, 2.2)], KOSC, None, KOSC); b.loft([np.column_stack([elipsa(15, w - 6, 24, x=x), np.full(24, z)]) for z in (2.2, 2.8)], BIEL, None, BASEN)
def korona():
    """Wieża „Korona”: smukły skręcony trzon i kielich z dwunastu wąskich tarasów, spięty obręczą."""
    b = B(); H = 420.0; pietra(b, lambda t: elipsa(27 - 6 * t, 27 - 6 * t, 20, .9 * t), 0, H, 18, 3.4); f = np.linspace(0, 1, 8)
    for i in range(12):
        a = i * np.pi / 6 + .2; c, s = math.cos(a), math.sin(a); r = 15 + 62 * f; z = H - 34 + 64 * f ** 1.7; w = 2.5 + 11 * f ** 1.2
        L, P = (np.stack([r * c - q * w * s, r * s + q * w * c, z], 1) for q in (-1, 1)); b.loft(np.stack([L, P], 1), BIEL, zamkniety=False); b.loft(np.stack([P, L], 1) - (0, 0, 4), KOSC, zamkniety=False); b.belka(np.stack([r * c, r * s, z - 4], 1), 1.6, LISTWA, 4)
    q = np.linspace(0, 2 * np.pi, 49); b.belka(np.stack([77 * np.cos(q), 77 * np.sin(q), np.full(49, H + 31)], 1), 2.6, BIEL, 5); b.belka(np.stack([80 * np.cos(q), 80 * np.sin(q), np.full(49, H + 31)], 1), 1.4, LISTWA, 4); b.walec(0, 0, H, H + 62, 13, 2, SZKLO, 14, LISTWA); pietra(b, lambda t: elipsa(62, 62, 26), -8, 26, 17, 5, dach=ZIEL); return b
def dom(): b = B(); [pietra(b, lambda t, i=i: elipsa(24 - 3.0 * i, 74 - 9 * i, 20, p=4), i * 15, i * 15 + 15, 15, 3, 2, dach=ZIEL, co=1 if i == 0 else 9) for i in range(4)]; return b
def willa():
    b = B(); pietra(b, lambda t: elipsa(15, 25, 14, p=6), -3, 8, 11, 2, 1.4, dach=TRAWA, co=1); pietra(b, lambda t: elipsa(10, 16, 14, x=-3, y=4, p=6), 8, 17, 9, 2, 1.2, dach=(.62, .30, .17, 0), co=9); b.pudlo(17, 26, -11, 11, -3, 1.2, KOSC, BASEN); return b
def bungalow():
    """Pomost 420 m z trzydziestoma domkami na palach; +X w morze."""
    b = B(); b.pudlo(-30, 420, -3, 3, 3.4, 4.4, DREWNO)
    for i in range(15):
        for s in (-1, 1): x, y = 24 + i * 27, s * 21; b.pudlo(x - 2, x + 2, *sorted((0, s * 12)), 3.4, 4.2, DREWNO); b.pudlo(x - 9, x + 9, y - 9, y + 9, 3, 4.4, DREWNO); b.pudlo(x - 6, x + 6, y - 6, y + 6, 4.4, 9, CIEPLE, KOSC); b.loft([[(x - 9, y - 9, 9), (x + 9, y - 9, 9), (x + 9, y + 9, 9), (x - 9, y + 9, 9)], [(x - 1, y - 1, 16), (x + 1, y - 1, 16), (x + 1, y + 1, 16), (x - 1, y + 1, 16)]], (.36, .27, .15, 0), None, KOSC)
    return b
def parasole():
    """Pole plaży 120 × 36 m: parasole i leżaki, kolory pasami."""
    b = B(); los = np.random.default_rng(2)
    for i in range(20):
        for j in range(4): x, y = -14 + j * 9.5 + los.uniform(-1, 1), -57 + i * 6 + los.uniform(-1, 1); k = ((.75, .10, .09, 0), (.80, .74, .62, 0), (.07, .35, .45, 0), (.80, .48, .08, 0))[(i // 5) % 4]; b.belka([(x, y, 0), (x, y, 3)], .12, BIEL, 4); b.loft([np.column_stack([elipsa(2.2, 2.2, 8, x=x, y=y), np.full(8, 2.7)]), np.column_stack([elipsa(.1, .1, 8, x=x, y=y), np.full(8, 3.6)])], k); b.pudlo(x + 1.5, x + 3.4, y - .5, y + .5, .3, .7, BIEL)
    return b
def ponton():
    """Pirs jachtowy 1300 m wzdłuż Y z odnogami i latarniami."""
    b = B(); b.pudlo(-11, 11, -650, 650, -6, 4.5, BIEL, KOSC)
    for y in range(-600, 601, 60): b.belka([(0, y, 4), (0, y, 13)], .7, TYTAN, 4); b.walec(0, y, 12, 14, 1.6, 1.6, LISTWA, 8)
    for y in (-600, -150, 300): b.pudlo(11, 40, y - 4, y + 4, 0, 4, BIEL); b.pudlo(11, 40, y + 236, y + 244, 0, 4, BIEL)
    pietra(b, lambda t: elipsa(24, 40, 20, y=600), 4, 26, 11, 3, dach=ZIEL); return b
def lodz():
    b = B(); X = np.linspace(-24, 26, 9); w = 6.2 * np.array([.82, .95, 1, 1, .96, .85, .62, .32, .02]); z = 3.2 + 1.8 * np.linspace(0, 1, 9) ** 2
    b.loft(np.array([[(x, -a, h), (x, -a * .5, -1), (x, a * .5, -1), (x, a, h)] for x, a, h in zip(X, w, z)]), BIEL); b.pudlo(-15, 8, -3.8, 3.8, 3, 6, SZKLO, BIEL); b.pudlo(-10, 3, -3, 3, 6, 8.4, BIEL); return b
def zaglowka():
    b = B(); X = np.linspace(-15, 16, 7); w = 3.6 * np.array([.7, .95, 1, .95, .75, .4, .02]); b.loft(np.array([[(x, -a, 2.4), (x, 0, -1), (x, a, 2.4)] for x, a in zip(X, w)]), DREWNO); b.belka([(1, 0, 2), (1, 0, 40)], .4, BIEL, 4)
    b.dodaj([(1.5, 0, 5), (1.5, 0, 38), (-13, 2.5, 6), (2, 0, 34), (15, 0, 4), (3, 2.0, 5)], [(0, 1, 2), (0, 2, 1), (3, 4, 5), (3, 5, 4)], (.85, .82, .76, 0)); return b


def palma_drzewo(ziarno=1):
    """Palma do 16 m: pień i jedenaście liści; barwa jak u roślin przyrody (alfa 1 = liść)."""
    los = np.random.default_rng(ziarno); b = B(); H = los.uniform(11, 15); w = los.uniform(-1, 1, 2); f = np.linspace(0, 1, 5); P = np.stack([w[0] * f ** 2, w[1] * f ** 2, H * f - .5], 1); b.belka(P, .34 - .12 * f, (.20, .15, .10, 0), 5); T = P[-1]
    for i in range(11):
        a = i * 2.399; e = .75 if i % 2 else .3; c, s = math.cos(a), math.sin(a); u = np.linspace(0, 1, 5); r = 4.6 * u; z = T[2] + 2.6 * e * np.sin(u * 2.4) - 2.6 * u ** 2; L = 1.05 * np.sin(np.clip(u + .1, 0, 1) * np.pi) ** .7 + .06
        for q in (-1, 1): A, C = np.stack([T[0] + r * c, T[1] + r * s, z], 1), np.stack([T[0] + r * c - q * L * s, T[1] + r * s + q * L * c, z - .45 * L], 1); R = np.stack([A, C], 1); b.loft(R if q > 0 else R[:, ::-1], (.085 * los.uniform(.8, 1.2), .165, .040, 1), zamkniety=False)
    return b


RODZAJE = dict(pelnia=pelnia, blizniak=blizniak, fortuna=fortuna, zagle=zagle, zagiel=zagiel, muszla=muszla, latarnia=latarnia, terminal=terminal, kolo=kolo, zetony=zetony, diament=diament, piramida=piramida, kosci=kosci, grzebien=grzebien, fala=fala, korona=korona, dom=dom)
