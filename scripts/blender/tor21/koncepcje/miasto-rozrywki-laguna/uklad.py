# UKŁAD MIASTA ROZRYWKI „PALMA NOVA” — jedno miejsce na kształt i liczby. Czysty Python z numpy: czytają go plan (plan.py), przekrój (przekroj.py)
# i bryła w Blenderze (koncepcja.py), więc rysunek i scena nie mogą się rozjechać.
# x — metry po łuku od Korony zespołu 13 (jak miejsce „centrum”), g — metry od krawędzi tarasu przy kanale w głąb (ku planecie), h — nad płytą tarasu.
# Oś „Aleja Koralowa” biegnie dokładnie wzdłuż spojrzenia kamery gry w chwili wyjazdu z rampy, dlatego palma rozkłada się przed graczem jak wachlarz.
import math
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
WSP = TU.parents[1] / 'wspolne'
if str(WSP) not in sys.path: sys.path.insert(0, str(WSP))
REPO = next(p for p in TU.parents if (p / '.git').exists())
WYNIKI = REPO / '.tmp/miasto-rozrywki/laguna'
WERSJA = 10                                           # zmiana kształtów = nowy numer (unieważnia zapisane mapy)

X0, X1, G1, D = -9000.0, 48000.0, 8960.0, 10.0       # zasięg map i ich oczko
WODA = 14.0                                          # lustro nad płytą tarasu: z = −405
KAT = math.radians(27.0); COSK, SINK = math.cos(KAT), math.sin(KAT)
SRODEK = (9300.0, 4450.0)                            # środek palmy (x, g)
U_KANAL = -SRODEK[1] / SINK                          # u, na którym oś przecina krawędź kanału (−9802 m)
R_LISCI, R_POLK, SZER_POLK, KAT_POLK = 2480.0, 3180.0, 250.0, 152.0
PNIA_OD, PNIA_DO, SZER_PNIA, SZER_LISCIA = -2650.0, 1150.0, 340.0, 150.0
PRZERWY = (62.0, -62.0, 108.0, -108.0)               # przesmyki w falochronie [°]
PERLY = [(1900.0, 330.0, 'Targ'), (3500.0, 440.0, 'Muszla'), (5100.0, 300.0, 'Ogrody')]      # droga od kanału po osi, promień, nazwa
PORT = dict(x=15250.0, g=1400.0, r=1050.0, szer=110.0, od=172.0, do=478.0)       # basen jachtów: falochron od–do [°], wejście od strony palmy
ROZGWIAZDA = (29600.0, 1330.0, 620.0)
WYSPA_FORTUNY = (6100.0, 1300.0, 900.0, 430.0)          # środek i półosie wyspy kasyn, na otwartej wodzie między szybą a palmą
MOLO = (22300.0, 2480.0, 900.0)                      # x, brzeg, długość ku kanałowi
GRANICE = [-591.7 + 1891.958 * i for i in range(8)]  # granice przęseł kanału: Wielka Szyba x −592 … 12 652
SZYBA = dict(x0=GRANICE[0], x1=GRANICE[-1], y=-1640.0, tyl=-2700.0, dol=-2620.0, gora=-405.0)
PROGI = [(GRANICE[1], GRANICE[2], 'Kurtyna'), (GRANICE[6], GRANICE[7], 'Śluza jachtowa')]    # przęsła z przelewem zamiast szyby
KASKADY = (4600.0, 28500.0)

ZACHOD = [(-9500, -400), (-700, -400), (-560, 160), (-250, 420), (300, 640), (1050, 1120), (2150, 1900), (3300, 2700), (4250, 3550), (4950, 4500), (5450, 5700), (6150, 6900), (7200, 7850),
          (8600, 8360), (11000, 8500), (11000, 13000), (-9500, 13000)]
WSCHOD = [(11000, 8500), (12900, 8420), (14250, 7750), (14850, 6750), (15050, 5650), (15500, 4500), (16400, 3500), (17800, 2750), (20000, 2350), (22300, 2480), (24000, 3050), (25600, 2950), (26900, 2250),
          (29000, 2330), (31500, 2850), (34000, 2500), (36500, 2050), (39000, 2250), (42000, 1800), (45000, 1100), (47000, -400), (56000, -400), (56000, 13000), (11000, 13000)]
# Kliny zieleni od morza do ściany: środki [(x, g)…], połowa szerokości, połowa szerokości rzeki (0 = bez wody).
KLINY = [([(19300, 2300), (19700, 3700), (20500, 5300), (20300, 7100), (20700, 8900)], 640, 62), ([(25900, 2900), (26500, 4600), (25800, 6700), (26300, 8900)], 520, 0), ([(32100, 2800), (31500, 4600), (32300, 6600), (31800, 8900)], 640, 46),
         ([(38600, 2200), (39300, 4600), (38700, 6600), (39300, 8900)], 700, 0), ([(2500, 2100), (1500, 3700), (1900, 5600), (900, 7300), (1300, 8900)], 460, 0), ([(-3300, 60), (-3700, 2300), (-3100, 4700), (-3600, 6700), (-3200, 8900)], 420, 0)]


def uv(x, g): dx, dg = np.asarray(x, float) - SRODEK[0], np.asarray(g, float) - SRODEK[1]; return dx * COSK + dg * SINK, -dx * SINK + dg * COSK
def xg(u, v): u, v = np.asarray(u, float), np.asarray(v, float); return SRODEK[0] + u * COSK - v * SINK, SRODEK[1] + u * SINK + v * COSK
def os_kanalu(t): return xg(U_KANAL + t, 0.0)       # punkt osi w odległości t od krawędzi kanału


def liscie():
    """Osie liści palmy w (u, v): po osiem na stronę i wierzchołkowy. Zaczynają się ukośnie z pnia i odginają na zewnątrz."""
    w = []
    for i, (u0, fi) in enumerate(zip(np.linspace(-1500, 980, 8), np.radians(np.linspace(141, 21, 8)))):
        for s in (-1, 1):
            k = np.array([R_LISCI * math.cos(fi), R_LISCI * math.sin(fi)]); p = np.array([u0, 0.0]); L = np.hypot(*(k - p)); a = max(fi - math.radians(34), math.radians(12)); m = p + .56 * L * np.array([math.cos(a), math.sin(a)])
            t = np.linspace(0, 1, 22)[:, None]; q = (1 - t) ** 2 * p + 2 * t * (1 - t) * m + t * t * k; q[:, 1] *= s; w.append(q)
    w.append(np.stack([np.linspace(PNIA_DO - 100, R_LISCI, 12), np.zeros(12)], 1)); return w


# ═══ Odległości ze znakiem: dodatnie = ląd ═══
def _odl_lamanej(X, G, P):
    d = np.full(np.shape(X), 1e9)
    for a, b in zip(P[:-1], P[1:]):
        e = b - a; t = np.clip(((X - a[0]) * e[0] + (G - a[1]) * e[1]) / max(1e-9, e @ e), 0, 1); d = np.minimum(d, np.hypot(X - a[0] - t * e[0], G - a[1] - t * e[1]))
    return d


def _wielokat(X, G, P):
    P = np.asarray(P, float); d = _odl_lamanej(X, G, np.vstack([P, P[:1]])); w = np.zeros(np.shape(X), bool)
    for a, b in zip(P, np.roll(P, -1, 0)):
        m = (a[1] > G) != (b[1] > G)
        if m.any(): w ^= m & (X < (b[0] - a[0]) * (G - a[1]) / ((b[1] - a[1]) if b[1] != a[1] else 1e-9) + a[0])
    return np.where(w, d, -d)


def gladka(P, krok=60.0):
    """Zaokrąglona łamana (Chaikin)."""
    P = np.asarray(P, float)
    for _ in range(3): P = np.concatenate([P[:1], np.stack([.75 * P[:-1] + .25 * P[1:], .25 * P[:-1] + .75 * P[1:]], 1).reshape(-1, 2), P[-1:]])
    return P


def _z_rzadkiej(f, d=40.0):
    """Gładkie pole odległości policzone co 40 m i podniesione do siatki map (szesnaście razy mniej punktów)."""
    x, g = np.arange(X0, X1 + d, d), np.arange(0, G1 + d, d); m = f(*np.meshgrid(x, g)); xi, gi = (np.arange(X0, X1, D) + D / 2 - X0) / d, (np.arange(0, G1, D) + D / 2) / d; a, b = np.floor(xi).astype(int), np.floor(gi).astype(int); u, v = xi - a, (gi - b)[:, None]
    return (m[b][:, a] * (1 - u) + m[b][:, a + 1] * u) * (1 - v) + (m[b + 1][:, a] * (1 - u) + m[b + 1][:, a + 1] * u) * v


def palma(X, G):
    """Ląd palmy z falochronem: (odległość pnia i liści, odległość falochronu)."""
    U, V = uv(X, G); r = np.hypot(U, V); fi = np.degrees(np.arctan2(V, U)); wyn = np.full(np.shape(X), -1e4); blisko = r < R_LISCI + 700
    u, v = U[blisko], V[blisko]; d = SZER_PNIA / 2 - _odl_lamanej(u, v, np.array([[PNIA_OD + SZER_PNIA / 2, 0], [PNIA_DO - SZER_PNIA / 2, 0]]))
    for q in liscie(): d = np.maximum(d, SZER_LISCIA / 2 - _odl_lamanej(u, v, q[::1]))
    wyn[blisko] = d
    p = np.minimum(SZER_POLK / 2 - np.abs(r - R_POLK), (KAT_POLK - np.abs(fi)) * math.pi / 180 * r)
    for a in PRZERWY: p = np.minimum(p, np.abs((fi - a + 180) % 360 - 180) * math.pi / 180 * r - 60)
    # U wierzchołka falochron rozszerza się w wyspę hotelu „Pełnia”, na obu końcach — w przylądki wież-bliźniaków.
    for a, R in ((0.0, 420.0), (KAT_POLK, 230.0), (-KAT_POLK, 230.0)): c = math.radians(a); p = np.maximum(p, R - np.hypot(U - R_POLK * math.cos(c), V - R_POLK * math.sin(c)))
    return wyn, p


def port(X, G):
    q = PORT; r = np.hypot(X - q['x'], G - q['g']); k = (np.degrees(np.arctan2(G - q['g'], X - q['x'])) - q['od']) % 360; pas = q['szer'] / 2 - np.abs(r - q['r']); d = np.where(k < q['do'] - q['od'], pas, -1e4)
    for a, R in ((q['od'], 120.0), (q['do'], 100.0)): c = math.radians(a); d = np.maximum(d, R - np.hypot(X - q['x'] - q['r'] * math.cos(c), G - q['g'] - q['r'] * math.sin(c)))
    return d


def rozgwiazda(X, G):
    x, g, R = ROZGWIAZDA; r = np.hypot(X - x, G - g); a = np.arctan2(G - g, X - x); return R * (.42 + .58 * (.5 + .5 * np.cos(5 * a + .6)) ** 1.6) - r


def mapy():
    """Mapy (wiersz = g, kolumna = x) co D metrów: E — odległość od brzegu (+ ląd), P — E samej palmy z falochronem, S — szerokość plaży, M — ile miasta (utwardzone), Z — zieleń, W — czy teren należy do kurortu (stara zabudowa znika)."""
    plik = WYNIKI / f'mapy-{WERSJA}.npz'
    if plik.exists(): q = np.load(plik); return {k: q[k] for k in q.files}
    from przyroda import fbm, gladko
    x, g = np.arange(X0, X1, D) + D / 2, np.arange(0, G1, D) + D / 2; X, G = np.meshgrid(x, g); n1 = fbm(X / 900, G / 900, 4, 11); n2 = fbm(X / 170, G / 170, 3, 12)
    wgl = _z_rzadkiej(lambda a, b: np.maximum(_wielokat(a, b, gladka(ZACHOD)), _wielokat(a, b, gladka(WSCHOD)))); lad = wgl + 90 * n1 + 16 * n2; klin = np.full(X.shape, -1e4); rzeka = np.full(X.shape, 1e4)
    for P_, sz, rz in KLINY:
        d = _z_rzadkiej(lambda a, b: _odl_lamanej(a, b, gladka(P_))) + 26 * n2; klin = np.maximum(klin, sz + 260 * n1 - d)
        if rz: lad = np.minimum(lad, d - rz * (1 + .5 * n1)); rzeka = np.minimum(rzeka, d)
    lad = np.maximum(lad, np.where(X > SZYBA['x1'] + 60, np.minimum(150 + 70 * n1 - G, X - SZYBA['x1'] - 60), -1e4)); a, b, ra, rb = WYSPA_FORTUNY; wf = (1 - np.hypot((X - a) / ra, (G - b) / rb)) * rb + 22 * n2
    lisc, polk = palma(X, G); E = np.maximum(np.maximum(lad, lisc), polk); perly = np.full(X.shape, -1e4)
    for t, r, _ in PERLY: a, b = os_kanalu(t); perly = np.maximum(perly, r - np.hypot(X - a, G - b))
    pt = port(X, G); rg = rozgwiazda(X, G) + 14 * n2; E = np.maximum.reduce([E, perly, pt, rg, wf]); P = np.maximum(lisc, polk)
    S = np.full(X.shape, 62.0); S = np.where((lad > -200) & (X < 5600), 34.0, S); S = np.where((lad > -200) & (X > 15800), 105 + 40 * n1, S); S = np.where(lisc > -40, 20.0, S); S = np.where(polk > -40, 46.0, S); S = np.where(pt > -20, 0.0, S); S = np.where((rzeka < 330) & (wgl > 260), 9.0, S)
    glab = np.where(X > 11000, 1750, 1350) + 520 * n1 + 60 * n2; wn = np.maximum.reduce([glab - wgl, klin, G - 8330 - 90 * n1]); W = wn > 0                      # ile lądu bierze kurort, licząc od wody; do tego kliny i park pod ścianą
    W &= X > -5200 - 500 * n1; W &= X < 46500 + 700 * n1
    M = np.where(lad > 0, gladko(.03, .12, fbm(X / 520, G / 520, 3, 15)) * gladko(S + 10, S + 60, lad) * gladko(80, -60, klin), 0.0); M = np.where(pt > 0, 1.0, M); M = np.where((lisc > 0) & (np.abs(uv(X, G)[1]) < SZER_PNIA / 2) & (uv(X, G)[0] < PNIA_DO), .55, M)
    Z = np.clip(.5 + 1.1 * fbm(X / 330, G / 330, 4, 16), 0, 1) * (1 - M); q = dict(E=E, P=P, S=S, M=M, Z=Z, W=W.astype(np.float32), lad=lad, wn=wn); q = {k: v.astype(np.float32) for k, v in q.items()}
    WYNIKI.mkdir(parents=True, exist_ok=True); np.savez_compressed(plik, **q); return q


def czytaj(m, x, g):
    """Próbkowanie liniowe mapy w punktach."""
    i, j = (np.asarray(x, float) - X0) / D - .5, np.asarray(g, float) / D - .5; i = np.clip(i, 0, m.shape[1] - 1.001); j = np.clip(j, 0, m.shape[0] - 1.001); a, b = np.floor(i).astype(int), np.floor(j).astype(int); u, v = i - a, j - b
    return (m[b, a] * (1 - u) + m[b, a + 1] * u) * (1 - v) + (m[b + 1, a] * (1 - u) + m[b + 1, a + 1] * u) * v


def glebokosc(x, g, E):
    """Głębia morza [m] pod lustrem: płycizny przy brzegach i w palmie, dalej laguna 25–40 m, przy szybie rów „Otchłań” 2,2 km."""
    x, g, E = (np.asarray(q, float) for q in (x, g, E)); u, v = uv(x, g); r = np.hypot(u, v); wewn = np.clip((R_POLK - r) / 300, 0, 1)
    d = np.minimum(-E * .045, 26 - 17 * wewn); d = np.maximum(d, np.minimum(-E * .10, 34.0) * (1 - wewn) * .8)
    # Mielizny i atole na otwartej wodzie, a przy rowie jasny próg rafy (z góry: turkusowa wstęga nad granatem).
    from przyroda import fbm, gladko
    n = fbm(x / 760, g / 520, 4, 51); m2 = fbm(x / 210, g / 210, 3, 52); d = d - (1 - wewn) * gladko(.10, .34, n + .25 * m2) * np.maximum(0, d - 2.5); kr = 470 + 190 * fbm(x / 1100, x * 0 + .3, 3, 53) + 60 * m2; wzdl = gladko(SZYBA['x0'], SZYBA['x0'] + 500, x) * gladko(SZYBA['x1'] + 160, SZYBA['x1'] - 420, x)
    prog = np.exp(-((g - kr - 120) / 105) ** 2) * wzdl; d = d * (1 - prog) + (2.2 + 3 * np.clip(m2 + .3, 0, 1)) * prog; row = gladko(kr, kr - 210, g) * wzdl; return np.maximum(np.where(row > 0, np.maximum(d, row * np.clip(-E / 160, 0, 1) * 1500), d), 0)


# ═══ Budowle: rodzaj, x, g, kierunek (radiany w układzie x, g: dokąd patrzy lico), skala, wysokość lądu liczy scena ═══
def wzdluz(P, krok, od=0.0, do=None):
    """Punkty co `krok` wzdłuż łamanej → (punkt, styczna, normalna w prawo od biegu)."""
    P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; s = np.arange(od, L[-1] if do is None else do, krok); q = np.stack([np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])], 1)
    e = np.interp(s + 5, L, P[:, 0]) - np.interp(s - 5, L, P[:, 0]), np.interp(s + 5, L, P[:, 1]) - np.interp(s - 5, L, P[:, 1]); t = np.stack(e, 1); t /= np.maximum(1e-9, np.hypot(*t.T))[:, None]; return q, t, np.stack([-t[:, 1], t[:, 0]], 1)


BRZEG_SWIATEL = gladka([(300, 640), (1050, 1120), (2150, 1900), (3300, 2700), (4250, 3550), (4950, 4500), (5450, 5700), (6150, 6900), (7200, 7850)])
ZLOTY_BRZEG = gladka([(15050, 5650), (15500, 4500), (16400, 3500), (17800, 2750), (20000, 2350), (22300, 2480), (24000, 3050), (25600, 2950), (26900, 2250), (29000, 2330), (31500, 2850), (34000, 2500), (36500, 2050), (39000, 2250), (42000, 1800)])
# Brzeg Świateł od kanału: naprzemiennie kasyna i teatry; (rodzaj, odsunięcie od wody, skala)
PASMO = [('zetony', 230, 1.0), ('diament', 210, 1.0), ('fala', 190, 1.0), ('korona', 240, 1.1), ('piramida', 240, 1.0), ('kosci', 230, 1.0), ('zagle', 260, 1.0), ('zetony', 230, .8), ('piramida', 260, .85), ('diament', 220, .85), ('fala', 200, 1.0),
         ('kosci', 240, .8), ('zetony', 250, .9)]


def budowle():
    w = []; dod = lambda r, x, g, k, s=1.0: w.append((r, float(x), float(g), float(k), float(s)))
    # Falochron: „Pełnia” na osi, wieże-bliźniaki na końcach, między nimi hotele licem do palmy.
    x, g = xg(R_POLK, 0); dod('pelnia', x, g, KAT + math.pi)
    for s in (-1, 1): a = math.radians(KAT_POLK) * s; x, g = xg(R_POLK * math.cos(a), R_POLK * math.sin(a)); dod('blizniak', x, g, KAT + math.pi)
    for i, a in enumerate(np.arange(20, 146, 10.5)):
        if min(abs(a - 62), abs(a - 108)) < 5: continue
        for s in (-1, 1): c = math.radians(a) * s; x, g = xg((R_POLK - 8) * math.cos(c), (R_POLK - 8) * math.sin(c)); dod(('grzebien', 'fala', 'grzebien')[i % 3], x, g, KAT + c + math.pi, 1.0 + .18 * (i % 2))
    for u, v, s in ((820, 0, 1.0), (560, -70, .8), (560, 70, .72)): x, g = xg(u, v); dod('korona', x, g, KAT, s)       # plac „Korona liści” na szczycie pnia
    for u in np.arange(PNIA_OD + 260, 420, 215.0):                               # pień: dwa rzędy hoteli, środkiem bulwar i kolejka
        for s in (-1, 1): x, g = xg(u, s * 104); dod('dom', x, g, KAT + s * math.pi / 2, 1.0)
    q, t, n = wzdluz(BRZEG_SWIATEL, 640.0, 420.0)
    for (r, od, s), p, nn in zip(PASMO, q, n): dod(r, *(p + nn * od), math.atan2(-nn[1], -nn[0]), s)
    a, b = WYSPA_FORTUNY[:2]                                                       # wyspa kasyn: tarcza „Fortuna” przechylona ku nadlatującemu
    for r, dx, dg, s in (('fortuna', 0, 0, 1.0), ('zetony', -620, -40, .9), ('diament', 610, -90, .95), ('kosci', 480, 190, .8), ('korona', -430, 200, .8)): dod(r, a + dx, b + dg, -2.42, s)
    x, g = os_kanalu(PERLY[1][0]); dod('muszla', x, g, KAT + math.pi)
    x, g = os_kanalu(PERLY[0][0]); dod('piramida', x, g, KAT + math.pi, .55)
    dod('terminal', *os_kanalu(560.0), KAT); c = math.radians(PORT['od']); dod('latarnia', PORT['x'] + PORT['r'] * math.cos(c), PORT['g'] + PORT['r'] * math.sin(c), 0)
    # Złoty Brzeg: hotele grzebieniem za plażą, co piąte miejsce wieża; dalej pierwszy rząd parku.
    q, t, n = wzdluz(ZLOTY_BRZEG, 560.0, 500.0)
    for i, (p, nn) in enumerate(zip(q, n)):
        if any(np.min(np.hypot(*(np.asarray(K[0]) + np.linspace(0, 1, 9)[:, None] * (np.asarray(K[1]) - np.asarray(K[0])) - (p + nn * 300)).T)) < 330 for K, _, rz in KLINY if rz): continue
        r = ('grzebien', 'fala', 'korona', 'grzebien', 'piramida', 'fala', 'zagiel')[i % 7]; dod(r, *(p + nn * (300 + 40 * (i % 3))), math.atan2(-nn[1], -nn[0]), (1.15, 1.2, .9, 1.35, .9, 1.4, .75)[i % 7])
    dod('kolo', MOLO[0], MOLO[1] - MOLO[2] + 60, -math.pi / 2)
    return w


def wille():
    """Rezydencje po obu stronach liści: (x, g, kierunek ku wodzie)."""
    w = []
    for q in liscie():
        q, t, n = wzdluz(q, 86.0, 330.0)
        for p, nn in zip(q, n):
            for s in (-1, 1):
                a = p + nn * s * 31; x, g = xg(*a); b = xg(*(a + nn * s)); w.append((float(x), float(g), math.atan2(b[1] - g, b[0] - x)))
    return np.array(w)


def bungalowy():
    """Domki na palach: (x, g, kierunek pomostu)."""
    return [(17700.0, 2700.0, -math.pi / 2 - .35), (23500.0, 2800.0, -math.pi / 2 - .15), (24500.0, 3030.0, -math.pi / 2), (28050.0, 2190.0, -math.pi / 2 + .1), (32600.0, 2650.0, -math.pi / 2), (12950.0, 8050.0, -math.pi / 2 - .5), (13900.0, 7500.0, -2.6)]


# ═══ Riwiera: 277 km wybrzeża między Klifem a Palmą. Moduł = 1/5 okresu planu miasta, więc styk trzyma się ulic i osiedli ═══
OKRES = 36860.94593549855
MODUL = OKRES / 5
X_KLIFU = (858 * 1891.95819260118) - 1900117.7188603904          # przęsło 858 w układzie x
RODZAJE = dict(P=('Plaża', 'hotele grzebieniem, 100 m piasku'), Z=('Zatoka', 'okrągły basen jachtów, falochron'), N=('Namorzyny', 'delta, rezerwat, ścieżki na palach'), K=('Kanały', 'wille przy grachtach, mosty'),
               W=('Wydmy', 'park, golf, kemping, korty'), M=('Molo', 'pomosty, wesołe miasteczko'), F=('Fiord', 'skały, kaskady, uzdrowisko'), B=('Bezkres', 'morze do zewnętrznej krawędzi'))
ZNAKI = [(-262, 'Latarnia Klifu'), (-226, 'Atol'), (-189, 'Karuzela'), (-152, 'Fiord Siedmiu Źródeł'), (-115, 'Żółw'), (-78, 'Bezkres'), (-41, 'Ogród Koralowy')]


def zgiecie(x_km):
    from przyroda import zgiecie as z
    return z(1900117.7188603904 + np.asarray(x_km, float) * 1000)


def riwiera():
    """Kolejne moduły od Klifu do Palmy: (x początku [km], rodzaj, odbicie, głębokość morza [m w głąb tarasu])."""
    los = np.random.default_rng(858); w = []; x = X_KLIFU; popr = ['P']; licz = {k: 0 for k in RODZAJE}
    while x < X0 - 200:
        x1 = min(x + MODUL, X0); f = float(zgiecie((x + x1) / 2000)); pula = {'P': 3, 'Z': 2, 'K': 1.6, 'W': 1.6, 'M': 1.2, 'N': 2} if f > .15 and f < .9 else {'P': 2.4, 'N': 2, 'B': 3.2, 'W': 1.4, 'M': 1, 'Z': 1} if f <= .15 else {'F': 3.4, 'P': 2, 'Z': 1.4, 'K': 1.8, 'M': .8}
        wagi = {k: v / (1 + .9 * licz[k]) for k, v in pula.items() if k not in popr[-2:]}; k = str(los.choice(list(wagi), p=np.array(list(wagi.values())) / sum(wagi.values())))
        w.append((x / 1000, k, bool(los.random() < .5), dict(P=3000, Z=4200, N=5200, K=4600, W=2300, M=2800, F=3600, B=8800)[k] * float(los.uniform(.9, 1.1)), f)); popr.append(k); licz[k] += 1; x = x1
    return w


if __name__ == '__main__':
    m = mapy(); print({k: (v.shape, float(v.min()), float(v.max())) for k, v in m.items()}); dx = D * D / 1e6; E, W = m['E'], m['W'] > .5
    print('woda', (E[W] < 0).sum() * dx, 'km²; ląd kurortu', (E[W] > 0).sum() * dx, 'km²; plaża', ((E > 0) & (E < m['S']) & W).sum() * dx); b = budowle(); print(len(b), 'budowli', {r: sum(q[0] == r for q in b) for r in {q[0] for q in b}}, 'wille', len(wille()))
    r = riwiera(); print(len(r), 'modułów', ''.join(q[1] for q in r)); print('oś od kanału', os_kanalu(0), 'Pełnia', xg(R_POLK, 0))
    import trasa; k = trasa.kamera_gry('centrum', 0, ciasno=0.0, kadr=trasa.KADR_KANALU); print('oko', k['oko']); o = k['oko']; print('kierunek osi z oka', math.degrees(math.atan2(2160 + SRODEK[1] + o[1], SRODEK[0] - o[0])), 'oś', math.degrees(KAT))
