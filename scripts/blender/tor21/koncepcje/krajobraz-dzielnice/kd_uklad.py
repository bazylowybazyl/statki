# UKŁAD „DZIELNICE PRZYRODY”: rytm miasta i parków wzdłuż ringu, czysty Python z numpy (bez bpy).
# x — metry po łuku od Korony (miejsce „centrum”), g — metry od krawędzi tarasu przy kanale, u = x − środek parku.
# Jeden okres planu miasta (36,86 km) ma dwa równe gniazda po 18,43 km: park i dzielnicę. Rodzaj parku zależy od numeru gniazda.
import math
import numpy as np
import trasa
from przyroda import gladko, fbm, szum

OKRES = trasa.OKRES
GNIAZDO = OKRES / 2                                  # 18 430 m: park + dzielnica
SRODEK_0 = 7300.0                                    # środek parku w gnieździe 0
POL = 4050.0                                         # połowa parku przy kanale
WYBRZUSZENIE = 420.0                                 # w głębi tarasu park jest szerszy: fronty domów stają w łuk
RODZAJE = ('fiord', 'rownina', 'wyzyna')             # trzy odmiany parku na zmianę: przy dwóch gniazdach w okresie ten sam układ wraca co 3 okresy (110,6 km)
TYL_PLASKI = 12700.0                                 # gdzie taras leży płasko (bez ściany), park kończy się na tej głębokości
WODA = 14.0                                          # lustro jezior i kanału nabrzeżnego nad tarasem [m]
PAS = 400.0                                          # szerokość bulwaru przy kanale w dzielnicach
BASEN = (132.0, 262.0)                               # kanał nabrzeżny: brzegi w g
OGROD = dict(g=2750.0, a=1400.0, b=960.0, os=125.0)   # park miejski w środku dzielnicy i zielona oś od bulwaru do niego
GLEB_FRONTU, GLEB_KANALU = 322.0, 1236.0             # tyle zabudowy przy zieleni jest z tego układu, dalej zostaje plan gry


def rodzaj(n): return RODZAJE[n % 3]


def srodek(n): return SRODEK_0 + n * GNIAZDO


def gniazdo(x):
    """Numer najbliższego gniazda i położenie względem środka jego parku."""
    n = np.rint((np.asarray(x, float) - SRODEK_0) / GNIAZDO); return n.astype(int), x - SRODEK_0 - n * GNIAZDO


def polowa(g):
    """Połowa szerokości parku w odległości g od kanału: front domów wygina się w łuk obejmujący park."""
    t = np.clip(np.asarray(g, float) / 7600, 0, 1); return POL + WYBRZUSZENIE * np.sin(np.pi * t) ** 1.0


def _smax(a, b, r):
    h = np.clip(.5 + .5 * (a - b) / r, 0, 1); return b + (a - b) * h + r * h * (1 - h)


def srodek_dzielnicy(n): return srodek(n) + GNIAZDO / 2


def ogrod(x, g):
    """Odległość w głąb parku miejskiego dzielnicy (ujemna poza nim)."""
    v = np.abs(gniazdo(x)[1]) - GNIAZDO / 2; q = (np.abs(v / OGROD['a']) ** 2.6 + np.abs((g - OGROD['g']) / OGROD['b']) ** 2.6) ** (1 / 2.6); e = (1 - q) * OGROD['b']
    return np.where(e < 0, e * np.hypot(v, g - OGROD['g']) / np.maximum(1, q * OGROD['b']), e)


def cien_ogrodu(x, g):
    """0…1: zabudowa między graczem a parkiem miejskim. Zostaje niska, żeby z kanału było widać łąki i staw."""
    n, u = gniazdo(x); v = np.where(u < 0, u + GNIAZDO, u) - GNIAZDO / 2; a = OGROD['a']
    return gladko(-a - 1750, -a - 1250, v) * gladko(350, -150, v) * gladko(OGROD['g'] + 700, OGROD['g'] + 150, g) * gladko(600, 1000, g)


def os_zieleni(x, g):
    v = np.abs(gniazdo(x)[1]) - GNIAZDO / 2; return np.minimum(OGROD['os'] - np.abs(v), np.minimum(g - 200, OGROD['g'] - g))


def brzeg(x, g):
    """Odległość od granicy miasta [m]: dodatnia w przyrodzie (park, bulwar przy kanale, park miejski z osią), ujemna w dzielnicy.
    Rogi są zaokrąglone, więc alejami da się jechać wzdłuż całej granicy."""
    x, g = np.asarray(x, float), np.asarray(g, float)
    return _smax(_smax(park(x, g), PAS - g, 190.0), _smax(ogrod(x, g), os_zieleni(x, g), 90.0), 90.0)


def park(x, g):
    """Jak głęboko w parku (0 poza nim) — bez bulwaru."""
    _, u = gniazdo(x); return np.minimum(polowa(g) - np.abs(u), np.where(np.asarray(x) > 34500, TYL_PLASKI - g, 1e5))


def _brzeg1(x, g):
    """`brzeg` dla jednego punktu, bez numpy (śledzenie poziomic woła ją setki tysięcy razy)."""
    def smax(a, b, r): h = min(1, max(0, .5 + .5 * (a - b) / r)); return b + (a - b) * h + r * h * (1 - h)
    n = round((x - SRODEK_0) / GNIAZDO); u = abs(x - SRODEK_0 - n * GNIAZDO); v = u - GNIAZDO / 2; t = min(1, max(0, g / 7600)); a, b = OGROD['a'], OGROD['b']
    q = (abs(v / a) ** 2.6 + abs((g - OGROD['g']) / b) ** 2.6) ** (1 / 2.6); e = (1 - q) * b
    if e < 0: e *= math.hypot(v, g - OGROD['g']) / max(1, q * b)
    o = min(OGROD['os'] - abs(v), g - 200, OGROD['g'] - g)
    return smax(smax(POL + WYBRZUSZENIE * math.sin(math.pi * t) - u, PAS - g, 190.0), smax(e, o, 90.0), 90.0)


def poziomica(d, start, koniec_g, krok=16.0, strona=1):
    """Linia stałej odległości `d` od granicy miasta: od `start` (x, g) wzdłuż brzegu, aż g przekroczy `koniec_g`."""
    x, g = map(float, start); w = []; B = _brzeg1
    for _ in range(9000):
        for _ in range(2):
            e = B(x, g); a, b = (B(x + 2, g) - B(x - 2, g)) / 4, (B(x, g + 2) - B(x, g - 2)) / 4; q = max(1e-6, a * a + b * b); x -= a * (e - d) / q; g -= b * (e - d) / q
        if w and g > koniec_g: break
        w.append((x, g)); q = math.hypot(a, b); x -= strona * b / q * krok; g += strona * a / q * krok
    return np.array(w)


def odl_odcinkow(P, x, g):
    """Odległość od łamanej P (x, g[, pół szerokości]) → (odległość minus pół szerokości, udział drogi 0…1). Tablice dowolnego kształtu."""
    P = np.asarray(P, float); naj = np.full(np.shape(x), 1e9); gdzie = np.zeros(np.shape(x)); n = len(P) - 1
    for i in range(n):
        a, b = P[i], P[i + 1]; v = b[:2] - a[:2]; t = np.clip(((x - a[0]) * v[0] + (g - a[1]) * v[1]) / max(1e-9, v @ v), 0, 1)
        e = np.hypot(x - a[0] - v[0] * t, g - a[1] - v[1] * t) - ((a[2] + (b[2] - a[2]) * t) if P.shape[1] > 2 else 0)
        m = e < naj; naj = np.where(m, e, naj); gdzie = np.where(m, (i + t) / n, gdzie)
    return naj, gdzie


def gladka(P, n=8):
    """Łamana zagęszczona krzywą Catmulla–Roma."""
    P = np.asarray(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); w = []
    for i in range(1, len(Q) - 2):
        t = np.arange(n)[:, None] / n; a, b, c, e = Q[i - 1:i + 3]
        w.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t ** 2 + (3 * b - a - 3 * c + e) * t ** 3))
    return np.vstack([*w, P[-1:]])


# ═══ Woda: kształty w układzie parku (u, g) ═══════════════════════════════════════════════════════════════════════════
OCZKO = (520.0, 330.0)                              # staw parku miejskiego: półosie
BASENY_OSI = (540.0, 1700.0, 24.0)                   # lustro wody w osi: od g, do g, pół szerokości
# Fiord: szeroka zatoka przy kanale i ramię, które wchodzi skosem między masywy. Zatoka dochodzi do nabrzeża pod domami.
FIORD_ZATOKA = [(-3500, 860, 760), (-2500, 960, 760), (-1300, 1050, 800), (-350, 980, 640), (420, 760, 330)]
FIORD_RAMIE = [(-1500, 1200, 620), (-900, 2100, 560), (-150, 3000, 470), (560, 3900, 420), (1080, 4900, 380), (1320, 5900, 330), (1500, 6700, 230)]
# Równina: jezioro ujściowe przy kanale, rzeka w zakolach spod gór (z biegiem wody), starorzecza i przystań pod wysokim frontem dzielnicy.
ROWNINA_JEZIORO = [(-3300, 620, 260), (-2700, 700, 380), (-2000, 640, 330), (-1500, 520, 200)]
ROWNINA_RZEKA = [(3350, 5350), (2700, 4500), (2950, 3700), (2050, 3300), (1500, 4150), (700, 3900), (820, 2850), (300, 2150), (-500, 2650), (-1050, 3250), (-1700, 2700), (-1450, 1900), (-2050, 1350), (-2450, 800)]
STARORZECZA = [[(1250, 2350, 45), (1500, 2000, 70), (1950, 1950, 70), (2250, 2250, 45)], [(-2950, 2350, 40), (-3150, 2750, 65), (-2950, 3150, 65), (-2600, 3250, 40)], [(-150, 1250, 40), (150, 980, 62), (560, 1000, 60), (780, 1280, 35)]]
ROWNINA_PRZYSTAN = [(2900, 560, 300), (3500, 760, 560), (4000, 980, 760)]
# Wyżyna: leśny płaskowyż z urwiskiem ku kanałowi, wodospad i jezioro pod nim.
WYZYNA_JEZIORO = [(-1900, 900, 330), (-1000, 1150, 560), (0, 1350, 640), (900, 1150, 520), (1600, 850, 300)]
KRAWEDZ_WYZYNY = 2350.0                              # g urwiska
# Alkowy skalne otwarte ku wodzie: (u, g wylotu, u, g ściany, promień, dno, nachylenie ścian); wodospady: bieg potoku (u, g) z góry na dół i zlewnia [m²].
ALKOWY = {'fiord': [(-150, 2480, 640, 2590, 330, 9, 3.4)], 'rownina': [(3120, 4950, 3290, 5650, 370, 50, 3.2)], 'wyzyna': [(-150, 1850, -150, 2430, 470, 8, 3.6)]}
# Doliny wiszące nad alkową: (u, g, pół szerokości dna, wysokość dna) — z ich progu spada woda.
DOLINY = {'fiord': [(3000, 2950, 110, 860), (2500, 2850, 170, 720), (1700, 2710, 190, 640), (1040, 2640, 150, 590)], 'rownina': [(2950, 7400, 120, 1150), (3120, 6700, 190, 800), (3270, 6180, 180, 680)], 'wyzyna': []}
WODOSPADY = {'fiord': [(3000, 2950), (2500, 2850), (1750, 2710), (1250, 2660), (820, 2610), (450, 2560), (60, 2500)], 'rownina': [(3000, 7300), (3150, 6600), (3280, 6050), (3260, 5700), (3330, 5380)],
             'wyzyna': [(700, 6200), (900, 5200), (350, 4300), (500, 3500), (-50, 2950), (-150, 2500), (-120, 2000), (-60, 1700)]}
ZLEWNIA = 1.4e7
