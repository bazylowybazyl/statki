# UKŁAD MIASTA ROZRYWKI „WIELKA FALA” (projekt „panorama”): jedno miejsce na położenia i kształty, czysty numpy, bez bpy i bez obrazów.
# Używają go: mapa.py (rastry lądu i wody), plan.py i przekroj.py (rysunki), miasto_b.py (bryły w Blenderze).
#   x — metry po łuku od Korony zespołu 13 (koniec rampy toru), dodatnie w kierunku lotu,
#   t — metry po rozwinięciu tarasu od krawędzi kanału: 0…8800 płasko, 8800…12570 łuk, dalej ściana do 18432 (jak w dzielnice21.js),
#   h — metry nad pokładem, prostopadle do niego (także na łuku i na ścianie).
import math
import numpy as np

S_KORONY = 1900117.7188603904
X0, X1, T1, D = -12000.0, 61728.0, 18432.0, 12.0     # zasięg i oczko rastra
BRZEG, POZIOM, ZALOM, LUK, SZER = 2160.0, -419.0, 8800.0, 3770.0, 18432.0
WODA = 12.0                                          # lustro nad pokładem [m]
T_PROMENADY = 330.0                                  # do tej linii zostaje dzisiejszy pasaż i park nad ścianą kanału


def gl(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def zgiecie(x):
    """`zgiecie21` dla zespołu 13: pełna ściana do 9,3 km od Korony, potem rozwija się do płaskiego tarasu na 42,6 km."""
    return 1 - gl(9281, 42609, np.abs(np.asarray(x, float)))


def dzwon(x, x0, s): return np.exp(-((np.asarray(x, float) - x0) / s) ** 2)


# ── Punkty orientacyjne przy kanale: co ok. 5–6 km, czyli co 10–12 s przy 500 m/s ──
ZNAKI = dict(                                        # nazwa: (x, t, opis)
    wachlarz=(8000.0, 1250.0, 'Kasyno „Wachlarz”'), opera=(11200.0, 4300.0, 'Opera „Perła”'), terminal=(12700.0, 700.0, 'Terminal promów „Żagle”'),
    kolo=(16400.0, 1750.0, 'Koło „Oko Fali”'), ksiezyc=(21000.0, 1950.0, 'Hotel „Półksiężyc”'), wulkan=(26800.0, 1750.0, 'Aquapark „Wulkan”'),
    latarnia=(30000.0, 1350.0, 'Latarnia'), marina=(32300.0, 3050.0, 'Marina „Rozgwiazda”'), trybuny=(37600.0, 1250.0, 'Trybuny Wstęgi'))
ZETONY = ((3900.0, 2350.0, 430.0), (5250.0, 3500.0, 360.0), (6250.0, 2150.0, 300.0), (8300.0, 4900.0, 390.0))      # wyspy-żetony: x, t, promień
PALMA = dict(x=21000.0, t=10300.0, sierp=4500.0, szer=300.0)


def brzeg(x):
    """Linia wody od strony kanału (t)."""
    x = np.asarray(x, float); t = 700 + 120 * np.sin(x / 1160 + .6) + 60 * np.sin(x / 460 + 1.2)
    for x0, a, s in ((8000, 1350, 640), (16400, 520, 520), (21000, 1350, 520), (26800, 1950, 1150), (30000, 900, 330), (37600, 700, 1500), (45500, 900, 800), (52500, 1300, 700), (58500, 700, 1100)): t = t + a * dzwon(x, x0, s)
    return t - 250 * dzwon(x, 12700, 900)


def grzbiet(x):
    """Górna linia wody: zatoka pod amfiteatrem, język fali na łuku i ścianie, dalej morze do krawędzi nad Ziemią."""
    x = np.asarray(x, float); z = 6050 + 330 * np.sin(x / 1750) + 170 * np.sin(x / 610 + 2)
    f = 15750 + 110 * np.sin(x / 830); m = SZER + 60
    return z + (f - z) * gl(12600, 18600, x) + (m - f) * gl(25500, 31500, x)


def brama_zatoki(x): return gl(-11200, -8600, x)     # zatoka zaczyna się za rampą


# ── Palma: pień, 8 par liści i liść szczytowy, sierp falochronu z czterema wejściami ──
def _bezier(a, b, c, n=26):
    u = np.linspace(0, 1, n)[:, None]; return (1 - u) ** 2 * np.array(a) + 2 * u * (1 - u) * np.array(b) + u * u * np.array(c)


def liscie():
    """→ [(oś n × 2, połowa szerokości n)] w układzie (x, t)."""
    X, w = PALMA['x'], []
    L = (2500, 3050, 3400, 3500, 3400, 3150, 2800, 2250)
    for i, dl in enumerate(L):
        for s in (-1, 1):
            a, b = math.radians(3 + 7.6 * i), math.radians(27 + 7.9 * i); t0 = 7750 + i * 545
            p = _bezier((X + s * 90, t0), (X + s * (90 + .52 * dl * math.cos(a)), t0 + .52 * dl * math.sin(a)), (X + s * (90 + .52 * dl * math.cos(a) + .5 * dl * math.cos(b)), t0 + .52 * dl * math.sin(a) + .5 * dl * math.sin(b)))
            u = np.linspace(0, 1, len(p)); w.append((p, 66 + 62 * np.sin(np.pi * np.clip(u * .92 + .06, 0, 1)) ** .7))
    p = np.stack([np.full(14, X), np.linspace(11900, 13950, 14)], 1); w.append((p, 66 + 62 * np.sin(np.linspace(.2, 2.95, 14)) ** .7))
    return w


def pien():
    t = np.linspace(1900, 12000, 40); return np.stack([np.full(40, PALMA['x']), t], 1), np.interp(t, (1900, 3000, 7000, 9000, 12000), (420, 210, 190, 170, 90))


def sierp():
    """Segmenty falochronu: [(oś, połowa szerokości)]; przerwy to wejścia dla jachtów."""
    w = []
    for a, b in ((-33, 22), (28, 82), (98, 152), (158, 213)):
        k = np.radians(np.linspace(a, b, 40)); p = np.stack([PALMA['x'] + PALMA['sierp'] * np.cos(k), PALMA['t'] + PALMA['sierp'] * np.sin(k)], 1)
        w.append((p, PALMA['szer'] / 2 * np.sin(np.linspace(.35, np.pi - .35, 40)) ** .45))
    return w


def ramiona():
    """Marina „Rozgwiazda”: pięć ramion-nabrzeży wokół basenu."""
    x, t, _ = ZNAKI['marina']; w = []
    for i in range(5):
        a = math.radians(-54 + 72 * i); u = np.linspace(0, 1, 20); k = a + .55 * u ** 1.5; r = 210 + 1290 * u
        w.append((np.stack([x + r * np.cos(k), t + r * np.sin(k)], 1), 92 - 56 * u))
    return w


def archipelag():
    """„Naszyjnik”: prywatne wyspy, w środku rezydencja. → (x, t, promień a, promień b, kąt)"""
    w = [(38600.0, 9800.0, 720.0, 520.0, .3)]
    for i in range(15):
        k = 2 * math.pi * i / 16 + .35; r = 2750 + 260 * math.sin(3 * k); a = 230 + 120 * ((i * 7) % 5) / 4
        w.append((38600 + r * 1.28 * math.cos(k), 9800 + r * math.sin(k), a * 1.25, a * .8, k + 1.4))
    return w + [(46500., 6900., 620., 380., .5), (48900., 12100., 520., 420., 1.1), (53500., 8300., 700., 420., 2.2), (57200., 13600., 560., 400., .8), (33600., 14300., 420., 300., .2), (43800., 15300., 380., 300., 1.9)]


def wstega(n=420):
    """Tor regat: zamknięta wstęga pierścieni nad wodą, z wejściem pod falę. → (x, t, h) n × 3"""
    u = np.linspace(0, 2 * np.pi, n, endpoint=False)
    x = 35600 + 7600 * np.cos(u) + 900 * np.cos(3 * u + .5); t = 7600 + 4300 * np.sin(u) + 1150 * np.sin(2 * u + .8) - 500 * np.sin(4 * u); h = 210 + 130 * np.sin(3 * u + .7)
    return np.stack([x, t, h], 1)


MOSTY = [((7560, 1500), (6540, 2100)), ((6000, 2380), (5480, 3200)), ((4900, 3380), (4220, 2620)), ((3900, 2000), (3900, 560)), ((5590, 3600), (7930, 4800)), ((8680, 4850), (10500, 4400)), ((11200, 3880), (11200, 600)),
         ((32300, 2850), (31500, 700))]


# ── Raster: ląd i odległość ze znakiem ──
def _wstega_wielokat(p, w):
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1); w = np.asarray(w)[:, None]
    return np.concatenate([p + n * w, (p - n * w)[::-1]])


def elipsa(x, t, a, b, kat=0.0, n=48, falisty=0.0):
    k = np.linspace(0, 2 * np.pi, n, endpoint=False); r = 1 + falisty * (np.sin(3 * k + x) * .6 + np.sin(5 * k + t) * .4); u, v = a * r * np.cos(k), b * r * np.sin(k)
    return np.stack([x + u * math.cos(kat) - v * math.sin(kat), t + u * math.sin(kat) + v * math.cos(kat)], 1)


def odleglosc(Z, zasieg, d=D):
    """Odległość [m] do najbliższej zaznaczonej komórki, najwyżej `zasieg` (dokładna, bez scipy)."""
    n = int(zasieg / d) + 1; nx = Z.shape[1]; i = np.arange(nx, dtype=np.float32)[None]; duzo = np.float32(1e6)
    lewo = np.maximum.accumulate(np.where(Z, i, -duzo), 1); prawo = np.minimum.accumulate(np.where(Z, i, duzo)[:, ::-1], 1)[:, ::-1]
    g = np.minimum(np.minimum(i - lewo, prawo - i), n + 1).astype(np.float32) ** 2; w = g.copy()
    for k in range(1, n + 1): w[k:] = np.minimum(w[k:], g[:-k] + k * k); w[:-k] = np.minimum(w[:-k], g[k:] + k * k)
    return np.minimum(np.sqrt(w), n + 1) * d


def szum(x, y, ziarno=0):
    """Gładki szum 2D 0…1 z interpolacją siatki, do barw i linii brzegu."""
    i, j = np.floor(x), np.floor(y); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    h = lambda a, b: np.modf(np.abs(np.sin(a * 127.1 + b * 311.7 + ziarno * 17.3) * 43758.5453))[0]
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v


# ── Miasto, które ustępuje: maska (x, t) dla `przyroda.usun_zabudowe` ──
LOZE = (-11800.0, 14900.0)                           # amfiteatr hoteli na łuku
X_DALEKO = 104000.0                                  # do tego miejsca ciągnie się Morze Otwarte (początek następnej fali)
PASAZE = ((11023.0, 383.0, 700.0, -11900.0), (16288.0, 608.0, 720.0, 23500.0))      # dzisiejsze pasaże techniczne: t, h, połowa pasa, od którego x schodzą pod wodę


def zajete(x, t):
    x, t = np.asarray(x, float), np.asarray(t, float); dalej = (x >= X1 - 150) & (x < X_DALEKO) & (t > T_PROMENADY); w = (x > X0 + 150) & (x < X1 - 150)
    morze = (t > T_PROMENADY) & (t < grzbiet(x) + 330 + 500 * gl(15000, 18000, x) * (1 - gl(26500, 30500, x)))
    luk = (x > LOZE[0]) & (x < LOZE[1]) & (t > 6000) & (t < 12650)
    return dalej | w & (morze | luk | (x > 40000) & (t > T_PROMENADY))          # od 40 km taras jest płaski aż do krawędzi, `przyroda.do_planu` zawyża tam t o 3770 m
