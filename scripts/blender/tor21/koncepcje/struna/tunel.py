# TUNEL „STRUNY”: gładka muszla z długich lameli. Każda zachodzi na następną, a w szczelinie między nimi biegnie wstęga światła,
# która omywa sąsiednią lamelę. Szerokość lameli oddycha w obrębie segmentu (na stykach zawsze ta sama), więc światło płynie.
# Raz na segment dwie płetwy z otwartego toru zamykają się nad pasem głównym. W segmencie ze studnią lamele od strony planety
# rozchylają się jak powieka i widać poziomy miasta. Osie jak w tor.py: z — od osi lotu (−3600).
import math
import numpy as np
import warsztat as w
import rzezba as R
from rzezba import K, V3
import tor

L, PORC, KOSC, TYT, GRA, MOS, SAT = tor.L, tor.PORC, tor.KOSC, tor.TYT, tor.GRA, tor.MOS, tor.SAT
CIEMNY, GLEBIA, NITKA = tor.CIEMNY, tor.GLEBIA, tor.NITKA
DZIEN = w.nowy_kolor('Struna • wstęga dzienna', (.62, .80, 1.0), .85)
CIEPLA = w.nowy_kolor('Struna • wstęga ciepła', (1.0, .83, .60), .81)
KORONA = w.nowy_kolor('Struna • wstęga główna', (.34, .44, .55), .85)
TAFLA = w.glazing
SZYBA = w.nowy_kolor('Struna • szyba mieszkania', (.022, .040, .055))
CHLODNA = w.nowy_kolor('Struna • ceramika stropu', (.60, .63, .64))   # chłodniejsza od porcelany toru, żeby strop nie był beżowy
ZIEL, TRAWA = w.foliage, w.lawn

A, H, Z0, P = 2800.0, 1075.0, -275.0, 2.7            # półszerokość, wysokość, poziom podstawy i wykładnik muszli
Y_LAM = (0, 420, 880, 1370, 1860, 2320, 2660, 2800)  # granice lameli po szerokości, od klucza do ściany
ODDECH = (0, 46, -52, 58, -50, 34, -14, 0)           # o ile granica przesuwa się w środku segmentu


def luk(y):
    """Muszla: y ≥ 0 → (y, z) i normalna do środka."""
    y = np.minimum(np.asarray(y, float), A - .01); q = (y / A) ** P; z = Z0 + H * (1 - q) ** (1 / P)
    dz = -H / A * (1 - q) ** (1 / P - 1) * (y / A) ** (P - 1); n = np.stack([dz, -np.ones_like(y)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.stack([y, z], -1), n


def lamela(xs, ya, yb, zn, m, od=48.0, do=5.0, n=5, nr=1, m2=None):
    """Lamela między granicami ya(x) i yb(x): przy kluczu wisi niżej (`od`), przy ścianie dochodzi do muszli (`do`)."""
    P_ = []
    for i, x in enumerate(xs):
        y = np.linspace(ya[i], yb[i], n + 1); p, no = luk(y); q = p + no * np.linspace(od, do, n + 1)[:, None]; P_.append(np.concatenate([np.full((n + 1, 1), x), q], 1))
    P_ = np.array(P_); P_[:, :, 1] *= zn; k = max(1, (len(xs) - 1) // 4); rnd = np.random.default_rng(nr); ton = 1 + .03 * (rnd.random(64) * 2 - 1)
    R.siec(P_, lambda i, j: K(m2 if m2 and j >= n - 1 else m, ton[(i // k) % 64]), kat=50, odwroc=zn < 0)
    for i in range(1, len(xs) - 1, 2 if len(xs) < 30 else 5):
        s = P_[i] + V3(0, 0, -.8) - V3(0, .8, 0) * np.sign(P_[i][:, 1:2]); R.siec(np.stack([s - V3(1.6, 0, 0), s + V3(1.6, 0, 0)], 1), K(GRA), kat=60)
    return P_


def prog(xs, y, zn, m, a=5.0, b=48.0, szer=None):
    """Uskok między lamelami: od brzegu poprzedniej (a) do wiszącej niżej następnej (b); to jest wstęga światła."""
    p, no = luk(y); X = np.asarray(xs)[:, None]; q0, q1 = np.concatenate([X, p + no * a], 1), np.concatenate([X, p + no * b], 1); t = .52
    P_ = np.stack([q0, q0 + (q1 - q0) * t, q0 + (q1 - q0) * .90, q1], 1); P_[:, :, 1] *= zn
    R.siec(P_, lambda i, j: K((GRA, m, MOS)[j]), kat=30, odwroc=zn < 0)


def muszla(studnia=False, od=0):
    xs = np.linspace(-946, 946, 37 if studnia else 17); f = .5 + .5 * np.cos(2 * math.pi * xs / L)          # 0 na stykach, 1 w środku
    y = [np.full(len(xs), float(a)) + o * f for a, o in zip(Y_LAM, ODDECH)]
    # klucz: szeroka, spokojna wstęga dzienna, najszersza w środku segmentu
    ws = 26 + 46 * f; p, no = luk(ws); X = xs[:, None]
    zs = np.full(len(xs), Z0 + H + 8.0); lista = range(od, 7)
    for zn in (-1, 1) if not od else ():
        P_ = np.stack([np.stack([xs, zn * ws * q, zs], 1) for q in (0, .22, .5, .78, .97)] + [np.stack([xs, zn * ws, p[:, 1] - 32], 1), np.stack([xs, zn * (ws + 5), p[:, 1] - 38], 1)], 1)
        R.siec(P_, lambda i, j: K(KORONA, (1.5, 1.15, .72, .34)[j]) if j < 4 else K((GRA, MOS)[j - 4]), kat=30, odwroc=zn < 0)
        for q in (.16, .48, .80):                                            # żaluzje biegną wzdłuż toru
            c = np.stack([xs, zn * ws * q, zs], 1); R.siec(np.stack([c + V3(0, 0, -2), c + V3(0, 0, -30), c + V3(0, 2.4, -30), c + V3(0, 2.4, -2)], 1), K(SAT), kat=30)
    for zn in (-1, 1):
        ot = studnia and zn < 0
        if od:                                                               # wolny brzeg nawy: gruba warga ze światłem
            q, no = luk(y[od]); X = xs[:, None]; R.siec(np.array([[(x, zn * a, b) for a, b in ((q_[0] + 6, q_[1] + 40), (q_[0] - 30, q_[1] + 30), (q_[0] - 34, q_[1] - 34), (q_[0] - 28, q_[1] - 40), (q_[0] + n_[0] * 48, q_[1] + n_[1] * 48))] for x, q_, n_ in zip(xs, q, no)]), lambda i, j: K((PORC, PORC, CIEPLA, MOS)[j]), kat=30)
        for k in lista:
            ya = y[k] if k else ws + 6; yb = y[k + 1].copy(); m = CHLODNA if k < 3 else PORC if k % 2 == 0 else KOSC; ya2 = ya.copy()
            if ot and k == 3: yb = yb - GORNA * powieka(xs)
            if ot and k == 4: ya2 = ya + DOLNA * powieka(xs)
            if ot and k == 4: yb = np.maximum(yb, ya2 + 50)
            if ot and k == 5: ya2 = np.maximum(ya, y[4] + DOLNA * powieka(xs) + 50)
            lamela(xs, ya2, yb, zn, m, 38 if k == 0 else 48, 5, 3 if k > 4 else 5, k + 1)
            if k < 6 and not (ot and k in (3, 4)): prog(xs, y[k + 1], zn, DZIEN if k < 3 else CIEPLA)
            if ot and k == 4: prog(xs, yb, zn, CIEPLA)
            if ot and k == 3:                                                # poza okiem zwykły uskok, w oku gruba rama obu powiek
                w_ = np.abs(xs) >= POL_OKA - 20
                for zak in (xs < 0, xs > 0): prog(xs[w_ & zak], y[4][w_ & zak], zn, CIEPLA)
                o = np.abs(xs) <= POL_OKA + 30; xo = xs[o][:, None]
                for yy, s, mm in ((y[4][o] - GORNA * powieka(xs[o]), -1, DZIEN), (y[4][o] + DOLNA * powieka(xs[o]), 1, CIEPLA)):
                    q, no = luk(yy); st = np.concatenate([np.diff(q, axis=0)[:1], np.diff(q, axis=0)]); q = q.copy(); pr = np.array([(xo[i, 0], zn * (q[i] + no[i] * d_)[0], (q[i] + no[i] * d_)[1]) for i in range(len(q)) for d_ in (52, 46, 30, 24, -30)]).reshape(len(q), 5, 3)
                    R.siec(pr, lambda i, j: K((PORC, GRA, mm, PORC)[j]), kat=30)
    # ściana pod muszlą: galerie dla obsługi i cokół ze światłem
    for zn in (-1, 1):
        g = [(2795, Z0 + 2, 0, GRA)] + [(-q[0] if 0 else q[0], q[1], 0, q[3]) for q in galerie_sciany(2770, Z0 - 8, 4)] + [(2766, Z0 - 58, 0, CIEPLA), (2760, Z0 - 66, 0, GRA), (2752, Z0 - 68, 0, PORC), (2700, Z0 - 176, 0, PORC), (2560, Z0 - 262, 0, GRA)]
        Q, M = R.obrys([(zn * a, b, r, m) for a, b, r, m in g], domkniety=False); R.wyciag(Q, M, domkniety=False, kat=20)


def galerie_sciany(y, z, ile, wys=9.5, plyta=2.5):
    wyn = []
    for i in range(ile):
        a = z - i * (wys + plyta); wyn += [(y + 5, a, 0, TAFLA), (y + 5, a - wys, 0, KOSC), (y, a - wys, 0, KOSC), (y, a - wys - plyta, 0, GRA)]
    return wyn


POL_OKA, GORNA, DOLNA = 850.0, 690.0, 880.0          # połowa długości oka i rozchylenie obu powiek [m po szerokości muszli]


def powieka(xs, pol=POL_OKA):
    return np.where(np.abs(xs) < pol, np.cos(np.clip(xs / pol, -1, 1) * math.pi / 2) ** 1.15, 0.0)


def zebro(n=30):
    """Płetwa z otwartego toru, zamknięta w łuk: z podłogi po ścianie do klucza, wychylona w stronę jazdy."""
    for zn in (-1, 1):
        t = np.linspace(0, 1, n + 1); kat = np.linspace(0, math.pi / 2, 24); y = np.minimum(2794 * np.cos(kat) ** .62, 2794); y[-1] = 0; q, _ = luk(np.maximum(y, 84)); q = np.concatenate([[(2640, Z0 - 236), (2724, Z0 - 130), (2768, Z0 - 40)], q[1:-1]]); pp = R.krzywa(q, n)
        T2 = np.gradient(pp, axis=0); T2 /= np.linalg.norm(T2, axis=1, keepdims=True); no = np.stack([-T2[:, 1], T2[:, 0]], 1); no *= np.where(no[:, :1] * -1 + no[:, 1:] * -.4 < 0, -1, 1); d = R.wart((0, .12, .3, .7, 1), (10, 26, 44, 50, 40), t)
        C = np.stack([-420 + 860 * t ** 1.2, zn * (pp + no * d[:, None])[:, 0], (pp + no * d[:, None])[:, 1]], 1); ci = R.wart((0, .16, .4, .75, 1), (560, 400, 250, 140, 44), t); T, U, N = R.osie(C)
        sr = np.stack([np.zeros(n + 1), zn * no[:, 0], no[:, 1]], 1); N = np.where(((N * sr).sum(1) < 0)[:, None], -N, N); g = R.wart((0, .5, 1), (56, 44, 26), t)
        u = np.array((-.5, -.47, -.22, -.05, .05, .22, .47, .5, .5, -.5)); v = np.array((-.3, -.1, .5, .5, .5, .5, -.1, -.3, -.6, -.6))
        R.loft(C, U, N, lambda i: np.stack([u * ci[i], v * g[i]], 1), lambda i, j: K(MOS) if j in (0, 6) else K(CIEPLA if .02 < i / n < .97 else GRA, .8) if j == 3 else K(PORC), kat=16)


def podloga(boki=False):
    """Trzy klingi stoją na wspólnym dnie: gładkie niecki z ciemną taflą, w której odbijają się wstęgi, i linią światła na dnie."""
    S = TAFLA
    for zn, q in ((1, [(498, -640, 0, GRA), (520, -652, 0, CIEPLA), (529, -655, 0, GRA), (540, -660, 0, PORC), (600, -676, 0, MOS), (604, -677, 0, S), (880, -690, 0, TYT), (888, -690, 0, S), (1180, -676, 0, S), (1290, -612, 0, MOS), (1294, -609, 0, PORC), (1330, -567, 0, GRA), (1334, -562, 0, KOSC), (1366, -522, 0, GRA), (1370, -517, 0, PORC), (1400, -480, 0, PORC), (1424, -420, 0, MOS), (1428, -416, 0, GRA), (1436, -392, 0, CIEPLA), (1437, -384, 0, GRA), (1440, -340, 0, GRA)]),
                  (1, [(1940, -436, 0, GRA), (1990, -470, 0, PORC), (2026, -512, 0, GRA), (2030, -516, 0, KOSC), (2070, -560, 0, PORC), (2130, -608, 0, MOS), (2134, -610, 0, S), (2500, -618, 0, MOS), (2504, -616, 0, PORC), (2560, Z0 - 262, 0, PORC)]),
                  (-1, [(488, -640, 0, GRA), (510, -652, 0, CIEPLA), (519, -655, 0, GRA), (530, -660, 0, PORC), (590, -676, 0, MOS), (594, -677, 0, S), (880, -690, 0, TYT), (888, -690, 0, S), (1190, -676, 0, S), (1300, -612, 0, MOS), (1304, -609, 0, PORC), (1336, -567, 0, GRA), (1340, -562, 0, KOSC), (1368, -522, 0, GRA), (1372, -517, 0, PORC), (1400, -480, 0, PORC), (1424, -420, 0, MOS), (1428, -416, 0, GRA), (1438, -396, 0, CIEPLA), (1439, -388, 0, GRA), (1444, -330, 0, GRA)]),
                  (-1, [(1650, -392, 0, GRA), (1700, -470, 0, PORC), (1736, -516, 0, GRA), (1740, -520, 0, KOSC), (1780, -570, 0, PORC), (1850, -622, 0, MOS), (1854, -624, 0, S), (2500, -632, 0, MOS), (2504, -630, 0, PORC), (2560, Z0 - 262, 0, PORC)])):
        if boki and q[0][0] < 600: q = [(1260, -734, 0, GRA)] + [k for k in q if k[0] > 1289]
        Q, M = R.obrys([(zn * a, b, r, m) for a, b, r, m in q], domkniety=False); R.wyciag(Q, M, domkniety=False, kat=26)
    for zn, y, z in ((1, 2330, -616), (-1, 2200, -630)):                     # droga serwisowa z pojazdami
        for x in (-610, 140, 700): tor.wozek(x + (120 if zn < 0 else 0), zn * y, z, 40)


def studnia():
    """Poziomy miasta za rozchyloną powieką: owalne atrium, trzynaście tarasów z białymi balustradami, ogrody, okna mieszkań w
    długich pasach, kładki i windy. Światło pada z góry, z pokładu miasta."""
    n = 30; a0, b0 = 940.0, 645.0; yc = -2225.0; fi = np.linspace(math.radians(180 - 50), math.radians(360 + 50), n + 1); los = np.random.default_rng(4)
    def obw(a, b, z):
        q = max(0.0, min(1.0, (z + 60 - Z0) / H)); ys = A * (1 - q ** P) ** (1 / P) if z > Z0 else A
        return np.stack([np.clip(a * np.cos(fi), -944, 944), np.clip(yc + b * np.sin(fi), -2893.0, -min(ys + 45, 2850.0) if z < 700 else 0.0)], 1)
    z3 = lambda p, h: np.concatenate([p, np.full((len(p), 1), h)], 1); TIER = 118.0
    for i, z in enumerate(np.arange(-215.0, 1400.0, TIER)):
        cof = 70 + 22 * (i % 3 == 1); a, b = a0 - max(0, 4 - i) * 36, b0 - max(0, 4 - i) * 26; p0, p1 = obw(a, b, z), obw(a + cof, b + cof, z); p2 = p1
        R.siec(np.stack([z3(p1, z), z3(p0 + (p1 - p0) * .12, z), z3(p0, z + 5), z3(p0, z + 17), z3(p0 + (p1 - p0) * .05, z + 17), z3(p0 + (p1 - p0) * .05, z + 13), z3(p1, z + 13)], 1), lambda q, j: K((KOSC, CIEPLA, PORC, MOS, PORC, w.slab)[j]), kat=26)
        poz = [z + 13]                                                       # elewacja: pasy okien między stropami, okna świecą odcinkami
        for k in range(4): poz += [z + 13 + k * 25.5 + 3.5, z + 13 + k * 25.5 + 25.5]
        poz.append(z + TIER)
        R.siec(np.stack([z3(p1 + (p2 - p1) * (h - z) / TIER, h) for h in poz], 1), lambda q, j: K(KOSC, .62) if j % 2 == 0 else K(SZYBA), kat=30)
        for k in range(4):                                                   # pojedyncze mieszkania: ok. 9 m na okno, świeci mniej więcej co czwarte
            d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p1, axis=0), axis=1))]); s = np.arange(d[-1] * .20, d[-1] * .80, 9.5); q = np.stack([np.interp(s, d, p1[:, 0]), np.interp(s, d, p1[:, 1]), np.full(len(s), z + 13 + k * 25.5 + 13)], 1); R.okna(q, (0, 0, 1.0), los, 8.5, .74, .27, -1.2, tor.OKNO)
        if i % 3 == 1:                                                       # ogrody na szerszych tarasach
            R.siec(np.stack([z3(p0 + (p1 - p0) * .10, z + 14), z3(p0 + (p1 - p0) * .66, z + 14)], 1), K(TRAWA), kat=60)
            for k in range(1, n):
                for _ in range(1 if abs(p0[k][0]) < 915 else 0):
                    q = p0[k] + (p1[k] - p0[k]) * los.uniform(.16, .60); r = los.uniform(10, 17); R.toczenie((*q, z + 13), (0, 0, 1), [(0, r * .5, ZIEL), (r * .7, r, ZIEL), (r * 1.6, r * .62, TRAWA), (r * 2.1, 0, TRAWA)], ZIEL, 5)
    for k in (12, 15, 18):                                                   # windy w szklanych szybach, na tylnej ścianie
        p = obw(a0 - 10, b0 - 10, 150)[k]; R.toczenie((*p, 150), (0, 0, 1), [(0, 13, SZYBA), (1250, 13, SZYBA)], SZYBA, 8, 50)
        for z in los.uniform(180, 1200, 4): R.toczenie((*p, z), (0, 0, 1), [(0, 14.5, w.strip), (12, 14.5, w.strip)], w.strip, 8)
    for z, k in ((139, 9), (493, 19), (847, 11)):                           # kładki przez atrium
        p, q = obw(a0, b0, z)[k], obw(a0, b0, z)[n - k + (4 if k < 15 else -4)]; m = (p + q) / 2 + np.array((0, 120.0)); s = np.linspace(0, 1, 13)[:, None]; g = (1 - s) ** 2 * p + 2 * s * (1 - s) * m + s ** 2 * q
        R.siec(np.array([[(x, y - 13, z + 6), (x, y + 13, z + 6), (x, y + 15, z + 13), (x, y + 13, z + 17), (x, y - 13, z + 17), (x, y - 15, z + 13)] for x, y in g]), lambda i, j: K((KOSC, MOS, PORC, TRAWA, PORC, MOS)[j]), zv=True, kat=30)


def tor_w_tunelu():
    R.wyciag(*tor.profil_glowny(-690), kat=15); R.wyciag(*tor.profil_wewn(), kat=15); R.wyciag(*tor.profil_zewn(), kat=15)
    tor.cewki('L', 40, 20); tor.cewki('P', 40, 24); tor.cewki('W', 40, 17); tor.cewki('Z', 40, 17); tor.rowek_glowny()
    for y in (tor.Y_WEWN, tor.Y_ZEWN + 130):                                 # pasy boczne na krótkich ostrzach
        for x in (-473, 473): R.dodaj([(x - 170, y - 46, -640), (x + 110, y - 46, -640), (x + 110, y + 46, -640), (x - 170, y + 46, -640), (x - 60, y - 30, -372), (x + 130, y - 30, -372), (x + 130, y + 30, -372), (x - 60, y + 30, -372)],
                                              [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], K(PORC, .9))


def segment(ze_studnia=False):
    tor_w_tunelu(); podloga(); muszla(ze_studnia)
    if ze_studnia: studnia()
    else: zebro()
    return R.czesc('Struna · tunel ze studnią' if ze_studnia else 'Struna · tunel', 'tunel')


def pasy_boczne():
    """Pod rampą i pod centrum pas główny odchodzi w górę, a pasy boczne lecą dalej w swoich nawach: połówki tej samej muszli."""
    R.wyciag(*tor.profil_wewn(), kat=15); R.wyciag(*tor.profil_zewn(), kat=15); tor.cewki('W', 40, 17); tor.cewki('Z', 40, 17); podloga(True); muszla(False, 3)
    return R.czesc('Struna · nawy boczne pod miastem', 'rampa')
