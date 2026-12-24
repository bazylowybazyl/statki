# MIASTO ROZRYWKI „DRUGIE DNO” · układ: jedno źródło kształtów dla planu, przekroju i bryły w Blenderze. Czysty numpy, bez bpy.
# Osie jak w `przyroda`: x — metry po łuku od Korony zespołu 13 (koniec rampy), g — metry od krawędzi tarasu przy kanale (y = −2160 − g),
# h — metry nad płaską częścią tarasu (z = −419 + h). Lustro wody: H_WODY.
import math
import numpy as np

H_WODY = 14.0
H_DNA = -2175.0                                      # dno Zapadliska: równo z dnem kanału (z = −2594)
D = np.array([math.cos(math.radians(42)), math.sin(math.radians(42))])          # oś miasta: przystań → Koło → pień palmy → Arka → Welon
V = np.array([-D[1], D[0]])                                                     # w poprzek osi, ku ścianie
KOLO = dict(s=np.array([10300., 1400.]), h=600.0, r=2000.0)                    # Koło Fortuny: środek (x, g), wysokość osi, promień
PALMA = KOLO['s'] + 4900 * D                                                    # środek korony palmy
KORZEN = KOLO['s'] + 2000 * D                                                   # pień schodzi z zapory
PRZYSTAN = KOLO['s'] + (-150 - KOLO['s'][1]) / D[1] * D                         # Przystań Zero w ujściu Zapadliska
ZAPAD = dict(x=9900.0, g=-620.0, a=3300.0, b=3850.0, dno=.50, stopni=11)        # pół elipsy otwarte na kanał
ZAPORA = 270.0                                                                  # szerokość korony zapory między morzem a Zapadliskiem
MORZE_X = (2300.0, 20600.0)


def gladko(a, b, x):
    q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)


def osiowo(u, v, s=None):
    """Układ osi miasta: u wzdłuż osi od środka palmy, v w poprzek → (x, g)."""
    s = PALMA if s is None else s; u, v = np.asarray(u, float), np.asarray(v, float)
    return s[0] + u * D[0] + v * V[0], s[1] + u * D[1] + v * V[1]


def w_osi(x, g, s=None):
    s = PALMA if s is None else s; return (x - s[0]) * D[0] + (g - s[1]) * D[1], (x - s[0]) * V[0] + (g - s[1]) * V[1]


# ── Odległości ze znakiem: dodatnie w środku figury [m] ──
def kapsula(x, g, P, r):
    """Łamana P (n × 2) o zmiennym promieniu r (n)."""
    P = np.asarray(P, float); r = np.broadcast_to(np.asarray(r, float), (len(P),)); w = np.full(np.shape(x), -1e9)
    for a, b, ra, rb in zip(P, P[1:], r, r[1:]):
        d = b - a; t = np.clip(((x - a[0]) * d[0] + (g - a[1]) * d[1]) / max(1e-9, d @ d), 0, 1)
        w = np.maximum(w, ra + (rb - ra) * t - np.hypot(x - a[0] - d[0] * t, g - a[1] - d[1] * t))
    return w


def elipsa(x, g, s, a, b, kat=0.0):
    c, q = math.cos(kat), math.sin(kat); u, v = (x - s[0]) * c + (g - s[1]) * q, -(x - s[0]) * q + (g - s[1]) * c
    k = np.sqrt((u / a) ** 2 + (v / b) ** 2) + 1e-9; n = np.sqrt((u / a ** 2) ** 2 + (v / b ** 2) ** 2) + 1e-12
    return k * (1 - k) / n


def pudlo(x, g, s, a, b, kat=0.0, r=0.0):
    c, q = math.cos(kat), math.sin(kat); u, v = np.abs((x - s[0]) * c + (g - s[1]) * q) - a + r, np.abs(-(x - s[0]) * q + (g - s[1]) * c) - b + r
    return r - np.hypot(np.maximum(u, 0), np.maximum(v, 0)) - np.minimum(np.maximum(u, v), 0)


def szum(x, y, ziarno=0):
    """Gładki szum 0…1 na siatce całkowitej."""
    xi, yi = np.floor(x), np.floor(y); fx, fy = x - xi, y - yi; fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    def h(i, j):
        q = np.sin(i * 127.1 + j * 311.7 + ziarno * 74.7) * 43758.5453; return q - np.floor(q)
    return (h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx) * (1 - fy) + (h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx) * fy


def fbm(x, y, okt=4, ziarno=0):
    w, a, s = 0.0, .5, 0.0
    for i in range(okt): w = w + a * szum(x * 2 ** i, y * 2 ** i, ziarno + i * 13); s += a; a *= .52
    return w / s


# ── Palma: pień, grzbiet, 14 liści, falochron ──
def lisc(i, strona, n=14):
    """Oś liścia nr i (0 najbliżej pnia … 6 przy szczycie) → (punkty (x, g), promienie)."""
    u0 = -740 + i * 325; kat = math.radians(124 - i * 17.2); dl = 2330.0; k0 = np.array([u0, 0.0]); k2 = np.array([80 + dl * math.cos(kat), dl * math.sin(kat)])
    m = math.radians(124 - i * 17.2 - 30); k1 = k0 + .56 * np.linalg.norm(k2 - k0) * np.array([math.cos(m), math.sin(m)])
    t = np.linspace(0, 1, n)[:, None]; q = (1 - t) ** 2 * k0 + 2 * t * (1 - t) * k1 + t ** 2 * k2; t = t[:, 0]
    return np.stack(osiowo(q[:, 0], strona * q[:, 1]), 1), 70 + 62 * np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** .7 + 20 * t


LISCIE = [(i, s) for i in range(7) for s in (-1, 1)]
R_FALOCHRONU = 2790.0
FALOCHRON = [(-139, -101), (-96, -50), (-45, 45), (50, 96), (101, 139)]          # odcinki w stopniach od osi; między nimi wejścia dla jachtów


def luk_falochronu(a, b, r=R_FALOCHRONU, krok=4.0):
    k = np.radians(np.linspace(a, b, max(2, int(abs(b - a) / krok) + 1))); return np.stack(osiowo(80 + r * np.cos(k), r * np.sin(k)), 1)


def palma(x, g):
    w = np.full(np.shape(x), -1e9); u, v = w_osi(x, g); blisko = np.hypot(u - 80, v) < 4600
    if not blisko.any(): return w
    X, G = x[blisko], g[blisko]; q = kapsula(X, G, np.stack(osiowo([-3100, -2300, -800], [0, 0, 0]), 1), [190, 172, 165])
    q = np.maximum(q, kapsula(X, G, np.stack(osiowo([-800, 1500], [0, 0]), 1), [150, 88]))
    for i, s in LISCIE: q = np.maximum(q, kapsula(X, G, *lisc(i, s)))
    for a, b in FALOCHRON: q = np.maximum(q, kapsula(X, G, luk_falochronu(a, b), 118.0))
    q = np.maximum(q, kapsula(X, G, np.stack(osiowo([2790 + 80, 3060], [0, 0]), 1), [330, 260]))      # wyspa Arki na końcu osi
    w[blisko] = q; return w


# ── Zatoka Powitalna: atole bungalowów i trzy wyspy hoteli-kielichów ──
KIELICHY = [(4300., 2150., 620.), (5750., 3350., 760.), (3650., 4150., 540.)]              # x, g, wysokość
ATOLE = [((5150., 1250.), 430., 70.), ((6550., 4900.), 520., 74.), ((4700., 5600.), 460., 70.), ((7700., 6300.), 400., 66.), ((2950, 2700), 330., 60.)]
MARINA = dict(x=(16900., 20050.), g=(620., 2650.))


def wyspy(x, g):
    w = palma(x, g)
    for a, b, _ in KIELICHY: w = np.maximum(w, elipsa(x, g, (a, b), 300, 250, .5))
    for (a, b), r, gr in ATOLE:                                                # pierścień z laguną w środku, otwarty od strony kanału
        d = np.hypot(x - a, g - b); k = np.arctan2(g - b, x - a); r2 = r * (1 + .10 * np.sin(3 * k + a))
        w = np.maximum(w, np.minimum(gr + 16 * np.sin(5 * k + b) - np.abs(d - r2), (np.abs(k + 2.2) - .34) * r))
    return w


# ── Morze i Zapadlisko ──
def zapad_q(x, g):
    return np.sqrt(((x - ZAPAD['x']) / ZAPAD['a']) ** 2 + (np.maximum(g - ZAPAD['g'], 0) / ZAPAD['b']) ** 2)


def zapad(x, g):
    """Odległość w głąb Zapadliska (dodatnia w środku) od górnej krawędzi."""
    return elipsa(x, np.maximum(g, ZAPAD['g']), (ZAPAD['x'], ZAPAD['g']), ZAPAD['a'], ZAPAD['b'])


def brzeg_kanalu(x):
    """g plaży od strony kanału."""
    return 560 + 120 * np.sin(x / 1130 + .7) + 60 * np.sin(x / 470) - 60 * gladko(13300, 14200, x) * (1 - gladko(16000, 16800, x))


def brzeg_gor(x):
    """g plaży pod wzgórzami."""
    return 7330 + 330 * np.sin(x / 1900 + 1.9) + 170 * np.sin(x / 730 + .4) + 420 * np.exp(-((x - PALMA[0] - 700) / 2300) ** 2)


def morze(x, g):
    """Dodatnie w wodzie [m od brzegu]: główna laguna, dalej wybrzeże modułowe."""
    x0, x1 = MORZE_X; r = 1500.0
    q = np.minimum(g - brzeg_kanalu(x), brzeg_gor(x) - g); q = np.minimum(q, x - x0 - 260 * np.sin(g / 900) - 500 * gladko(5200, 7600, g)); q = np.minimum(q, x1 - x - 900 * gladko(2650, 3300, g) + 260 * np.sin(g / 820))
    q = np.minimum(q, -zapad(x, g) - ZAPORA)
    m = MARINA; cypel = pudlo(x, g, (18900, 3080), 1500, 260, .05, 200); q = np.minimum(q, -cypel)                    # cypel klubowy zamyka marinę od laguny
    dalej = np.minimum(g - 760 - 130 * np.sin(x / 900), 3050 + 420 * np.sin(x / 2100 + 1) + 240 * np.sin(x / 640) - g); dalej = np.minimum(dalej, np.minimum(x - 25200 - 200 * np.sin(g / 420), 37200 - x))
    dalej = np.minimum(dalej, -elipsa(x, g, (31300, 1700), 720, 520, .3))
    return np.maximum(q, dalej)


def lad(x, g):
    """Odległość od linii brzegu: dodatnia na lądzie, ujemna w wodzie."""
    return np.maximum(-morze(x, g), wyspy(x, g))


def wzgorza(x, g):
    """Zielone wzgórza u stóp ściany: dżungla, żebra i kotły."""
    st = brzeg_gor(x) + 260; q = gladko(0, 1, (g - st) / 2700); obw = gladko(-800, 2600, x) * (1 - gladko(18300, 20850, x))
    zeb = 1 - np.abs(2 * fbm(x / 1500 + 3.1, g / 2600, 4, 5) - 1); szcz = 620 + 860 * fbm(x / 2600, x * 0 + .3, 3, 9)
    return obw * q * szcz * (.35 + .95 * zeb ** 1.7) * (1 - .55 * gladko(10600, 11600, g))


def wysokosc(x, g):
    """Grunt i lustro wody nad płaską częścią tarasu, bez pokładu łuku."""
    L = lad(x, g); h = np.where(L > 0, H_WODY + 1.0 + 7.0 * gladko(0, 95, L) + 5 * gladko(95, 400, L), H_WODY) + np.where(L > 120, wzgorza(x, g), 0)
    q = zapad_q(x, g); d = zapad(x, g) > 0; z = ZAPAD; n = z['stopni']; t = np.clip((1 - q) / (1 - z['dno']), 0, 1) * n
    k = np.floor(t); f = t - k; schod = np.minimum(k + gladko(.0, .10, f), n)                                        # krawędź stopnia pionowa, półka płaska
    zapd = H_WODY + 12 + (H_DNA - H_WODY - 12) * schod / n
    h = np.where(d, zapd, h)
    u, v = w_osi(x, g, KOLO['s'])                                                                                   # rów Koła: dolny łuk musi się obracać
    dol = KOLO['h'] - np.sqrt(np.maximum((KOLO['r'] + 260) ** 2 - v ** 2, 0)); row = (np.abs(u) < 210) & d & (np.abs(v) < KOLO['r'] + 240)
    return np.where(row, np.minimum(h, np.maximum(dol, H_DNA)), h)


def piasek(x, g):
    """Szerokość plaży [m]; 0 — nabrzeże z kamienia."""
    m = MARINA; w = 78 + 40 * szum(x / 700, g / 700, 3); mar = pudlo(x, g, ((m['x'][0] + m['x'][1]) / 2, (m['g'][0] + m['g'][1]) / 2 - 100), 1750, 1150)
    w = np.where((g < 900) & (x > 13000), w * 1.7, w); w = np.where(mar > 0, 0, w); u, v = w_osi(x, g); pien = (np.abs(v) < 230) & (u < -760) & (u > -3300); w = np.where(pien, 16, w); r = np.hypot(u - 80, v)
    w = np.where((np.abs(r - R_FALOCHRONU) < 160), np.where(r < R_FALOCHRONU, 44, 5), w); w = np.where(r < 2500, np.minimum(w, 21), w)                # falochron: plaża od środka, mur od zewnątrz
    return np.where((zapad(x, g) > -ZAPORA - 30), 0, w)


HOTELE_ZAGLE = [(14050, 330, .15), (14900, 250, .05), (15750, 260, -.05), (16500, 330, -.12)]                       # rytm przy plaży kanałowej


# ── Zasięg miasta rozrywki: tu grunt przykrywa płytę, a dawna zabudowa znika ──
X_POCZ, X_PASMA, X_KONC, G_WYBRZEZA = -900.0, 20900.0, 37750.0, 3950.0


def obszar(x, g):
    """Prawda tam, gdzie leży grunt miasta rozrywki (bez sprawdzenia łuku ściany)."""
    glowny = (x > X_POCZ) & (x < X_PASMA) & (g < 11300); pas = (x >= X_PASMA - 1) & (x < X_KONC) & (g < G_WYBRZEZA + 160 * np.sin(x / 800))
    return (glowny | pas) & ((g >= 0) | (zapad(x, g) > 0))


def stopien(x, g):
    """Ciągły numer stopnia Zapadliska: 0 przy krawędzi, 11 na dnie."""
    return np.clip((1 - zapad_q(x, g)) / (1 - ZAPAD['dno']), 0, 1.35) * ZAPAD['stopni']


def punkt_zapadu(q, kat):
    """Punkt Zapadliska: q promień względny, kat 0 … π (0 = +x przy kanale, π/2 = w głąb miasta)."""
    return ZAPAD['x'] + ZAPAD['a'] * q * np.cos(kat), ZAPAD['g'] + ZAPAD['b'] * q * np.sin(kat)


def h_stopnia(k):
    """Wysokość półki po k uskokach."""
    return H_WODY + 12 + (H_DNA - H_WODY - 12) * np.asarray(k, float) / ZAPAD['stopni']


KASYNA = [                                                                       # korona zapory: (kąt [°], rodzaj, wysokość); 90 = najdalej od kanału
    (20, 'kosci', 300), (33, 'spirala', 470), (45, 'rubin', 230), (76, 'kopula', 160), (90, 'korona', 210), (104, 'ruletka', 190), (118, 'rubin', 250), (131, 'pagoda', 430), (144, 'kopula', 180), (157, 'spirala', 560)]
WACHLARZ = (21850.0, 1500.0, 980.0)                                               # kasyno „Poker”: pięć kart
WELON_X = 18000.0
POMOSTY = (17450.0, 18500.0, 19550.0)                                             # marina: trzy pomosty po 12 wielkich jachtów
CYPEL = ((18900., 3080.), 1500., 260., .05)

# ── 263 km między Klifem a centrum: odcinki po 12,3 km (jedna trzecia okresu planu miasta), licząc od Klifu ku centrum ──
ODCINEK = 12287.0
RODZAJE = dict(H='Riwiera hotelowa', G='Zielony przylądek', A='Atole', O='Otwarte Morze', Z='Szczelina', M='Port rybacki', P='Osiedle załogi', L='Lunaparki', S='Stare Kasyno', W='Ogrody Wjazdowe')
CIAG = 'HGAOZOMHPLSHGZOAPOMHZLW'
KLIF_X = -276817.0                                                               # przęsło 858 w układzie „centrum”


def odcinek(rodz, x, g, ziarno=0):
    """Schemat odcinka wybrzeża do planu: (ląd > 0 / woda < 0, Szczelina, las). x — 0 … 12 287 w odcinku."""
    k = 2 * math.pi / ODCINEK; f = ziarno * 1.7; br = 620 + 170 * np.sin(3 * k * x + f) * np.sin(k * x / 2) ** 2; dal = {'H': 3300, 'G': 2600, 'A': 5200, 'O': 17600, 'Z': 3400, 'M': 3000, 'P': 1700, 'L': 3700, 'S': 5000, 'W': 1000}[rodz] + 420 * np.sin(2 * k * x + f) * np.sin(k * x / 2) ** 2
    konce = 1 - np.sin(k * x / 2) ** 2; dal = dal * (1 - gladko(.80, 1, konce)) + 2300 * gladko(.80, 1, konce); w = np.minimum(g - br, dal - g); szcz = np.full(np.shape(x), -1.0); las = np.zeros(np.shape(x))
    if rodz == 'G': w = np.minimum(w, -elipsa(x, g, (6100, 1500), 3300, 2000, .2)); las = gladko(0, 300, elipsa(x, g, (6100, 1500), 3300, 2000, .2)) + (g > dal + 200) * (g < 9000)
    if rodz == 'A':
        for i in range(6): s = (1700 + i * 1750, 1900 + 1500 * ((i * 37) % 10) / 10); r = np.hypot(x - s[0], g - s[1]); w = np.minimum(w, np.abs(r - 420) - 75)
    if rodz == 'Z': szcz = elipsa(x, np.maximum(g, -620), (6100, -620), 1250, 1900); w = np.minimum(w, -szcz - 220)
    if rodz == 'M': w = np.minimum(w, np.where((np.abs((x % 900) - 450) < 60) & (g < 1900), -1, 1e9))
    if rodz == 'L': w = np.minimum(w, np.where((np.abs((x % 3000) - 1500) < 90) & (g < 2700), -1, 1e9))
    if rodz == 'S': w = np.minimum(w, -elipsa(x, g, (6100, 2700), 900, 700)); w = np.minimum(w, np.where((np.abs(x - 6100) < 90) & (g < 2700), -1, 1e9))
    if rodz == 'O': w = np.minimum(w, -elipsa(x, g, (3300, 7000), 900, 1500, .4)); w = np.minimum(w, -elipsa(x, g, (8800, 11500), 1300, 900, -.3)); las = (elipsa(x, g, (3300, 7000), 900, 1500, .4) > 90) * 1.0 + (elipsa(x, g, (8800, 11500), 1300, 900, -.3) > 90)
    return -w, szcz, las
