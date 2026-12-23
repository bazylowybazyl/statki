# CZOŁO „KLIF” · wymiary i kształt: jedno miejsce na liczby, czysty Python z numpy, bez bpy.
# Miasto pokazuje swój przekrój: zamieszkany klif, którego poziomy wysuwają się ku nadlatującemu jak huby na pniu. Układ: x — po torze
# (0 = krawędź miasta, ujemne przed miastem), y — od osi kanału na zewnątrz, z — wysokość bezwzględna, metry. Klif stoi po stronie x < 0.
#
#   glebokosc(y, z)       jak daleko przed krawędź sięga lico klifu na tej wysokości (stok bez półek)
#   HUBY, huba(y, …)      wielkie półki (place) i ich zarys; lico(y, z) — zabudowa razem z kopcami na hubach
#   zakresy(z0, z1)       przedziały y, w których na tej wysokości stoi klif; pokrywają cały surowy przekrój
#   STROPY                wysokości stropów od dołu do góry
# Dla odbitego miasta A nic się tu nie zmienia: odbija dopiero `czolo_klif.zbuduj(baza, strona=-1)`.
import math
import numpy as np

# ── Surowy przekrój miasta na krawędzi (zmierzony na siatkach gry: kadłub, nawierzchnia, pasaż, kil) ──
Y_PLANETA, Y_KOSMOS = -22100.0, 12000.0
Z_TARASU, Z_DACHU, Z_POKLADU, Z_DNA, Z_SPODU = -419.0, 8645.0, -842.0, -2700.0, -5540.0
Z_TORU = -3600.0
# Portale: te same otwory co w bramie na końcu tunelu (struna_brama), więc muszla domyka się tak samo z obu stron.
Y_FIL, Y_LUK = 1022.0, 1226.0                        # lica filara między pasami: poza skrajniami 1000 i 1250
Y_JAR_PL, Y_JAR_KO = 2404.0, 1996.0                  # zewnętrzne ściany portali bocznych; od kosmosu ściana schodzi się z cokołem Akweduktu
Z_IMP, Z_KLUCZ = 302.0, 713.0                        # nasada łuków bocznych i sklepienie środka, od osi toru
X_PORTALU = -1700.0                                  # usta portali


def gladko(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ── Stok ──
Y_W = np.array([-22100, -20500, -18500, -16500, -14500, -12500, -10500, -8500, -6800, -5200, -3800, -2900, -2250, -1700, 0, 1700, 2250, 2950, 3700, 4700, 6000, 7500, 9000, 10500, 12000], float)
STOK = {                                             # wysokość: głębokość w węzłach Y_W
    -6300: [100, 150, 250, 400, 500, 650, 900, 1200, 1500, 1700, 1500, 1250, 1100, 1100, 1100, 1200, 1400, 1650, 1950, 2150, 1700, 1000, 500, 250, 100],
    -5500: [150, 250, 400, 550, 700, 850, 1200, 1650, 2050, 2250, 2050, 1700, 1500, 1500, 1500, 1500, 1600, 1750, 2150, 2450, 2100, 1350, 750, 380, 120],
    -4300: [220, 420, 620, 780, 850, 1050, 1500, 2050, 2450, 2600, 2300, 1850, 1600, 1560, 1560, 1560, 1640, 1760, 2200, 2550, 2250, 1550, 950, 520, 160],
    -2700: [280, 520, 760, 900, 950, 1100, 1450, 1900, 2250, 2300, 2050, 1700, 1500, 1500, 1500, 1500, 1560, 1700, 2050, 2300, 2050, 1400, 850, 450, 160],
    -1700: [300, 560, 810, 940, 980, 1080, 1380, 1760, 2040, 2060, 1760, 1600, 1560, 1560, 1560, 1560, 1600, 1640, 1720, 2000, 1750, 1180, 660, 350, 140],
    -1699: [300, 560, 810, 940, 980, 1080, 1380, 1760, 2020, 2020, 1650, 1120, 680, 300, 300, 300, 680, 1120, 1600, 1950, 1700, 1140, 650, 350, 140],
    -842: [320, 600, 860, 980, 1000, 1050, 1300, 1600, 1800, 1750, 1400, 900, 520, 200, 200, 200, 520, 900, 1350, 1650, 1400, 900, 480, 260, 120],
    600: [330, 620, 880, 980, 1000, 1020, 1100, 1150, 1100, 900, 700, 500, 300, 200, 200, 200, 400, 700, 950, 1050, 800, 500, 300, 200, 100],
    2500: [320, 600, 820, 920, 950, 950, 900, 850, 800, 700, 500, 400, 300, 200, 200, 200, 300, 400, 500, 500, 400, 300, 200, 150, 100],
    5000: [280, 500, 700, 800, 820, 780, 700, 600, 500, 400, 300, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 150, 100],
    8650: [200, 340, 460, 540, 560, 520, 460, 400, 300, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 150, 100]}
_ZS = np.array(sorted(STOK), float); _TS = np.array([STOK[int(z)] for z in _ZS], float)


def _gladki_wiersz(y, z):
    """Wartość tablicy STOK: po y gładko (Catmull–Rom bez przestrzeleń), po z liniowo."""
    y = np.clip(np.asarray(y, float), Y_W[0], Y_W[-1]); z = float(np.clip(z, _ZS[0], _ZS[-1]))
    i = int(np.clip(np.searchsorted(_ZS, z, 'right') - 1, 0, len(_ZS) - 2)); t = (z - _ZS[i]) / (_ZS[i + 1] - _ZS[i]); w = _TS[i] * (1 - t) + _TS[i + 1] * t
    h = np.diff(Y_W); d = np.diff(w) / h; m = np.concatenate([[d[0]], np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0), [d[-1]]])
    k = np.clip(np.searchsorted(Y_W, y, 'right') - 1, 0, len(h) - 1); u = (y - Y_W[k]) / h[k]
    return (2 * u ** 3 - 3 * u ** 2 + 1) * w[k] + (u ** 3 - 2 * u ** 2 + u) * h[k] * m[k] + (3 * u ** 2 - 2 * u ** 3) * w[k + 1] + (u ** 3 - u ** 2) * h[k] * m[k + 1]


def faldy(y, z):
    """Fałdy klifu: długie, ukośne grzbiety spływające od wieży miasta ku portalom. Przy portalu zanikają."""
    y = np.asarray(y, float); s = 1 - .92 * np.exp(-(y / 2600.0) ** 4); q = y + .42 * np.where(y < 0, -1, 1) * np.minimum(z, 9000) * .55
    f = 270 * np.sin(q / 760.0 + .9) + 150 * np.sin(q / 390.0 - z / 2900.0 + 2.2) + 34 * np.sin(q / 197.0 + z / 1300.0)
    return f * s


def glebokosc(y, z):
    return np.maximum(_gladki_wiersz(y, z) + faldy(y, z), 60.0)


# ── Huby: wielkie półki i place, każda na własnej wysokości ──
# (wysokość wierzchu, środek y, pół szerokości, wysięg, wysokość kopca zabudowy na półce, sala nad półką albo None).
# Sala = (pół szerokości ust, wysokość, głębokość, rodzaj): otwarta hala miasta, której posadzka przechodzi w plac półki.
HUBY = [
    # wieża miasta, od góry
    (8652, -17300, 4400, 1350, 0, None), (8652, -11700, 1900, 2100, 0, None), (7450, -20300, 1350, 1200, 400, None), (7100, -14300, 1600, 1650, 0, (620, 620, 900, 'aleja')),
    (6050, -17900, 2300, 2150, 0, (900, 1050, 1300, 'aleja')), (5650, -12900, 1500, 1900, 500, None), (4800, -20500, 1450, 1350, 0, (480, 520, 800, 'aleja')), (3750, -15700, 2800, 2850, 0, (1250, 1150, 420, 'forum')),
    (3050, -20700, 1200, 1100, 400, None), (2650, -11800, 1700, 2050, 500, None), (2150, -18700, 2300, 2100, 0, (820, 850, 1300, 'aleja')), (950, -14700, 2100, 2200, 0, (800, 900, 1400, 'aleja')),
    (550, -20600, 1300, 1250, 450, None), (1150, -9500, 1500, 1900, 350, None),
    # stok i podnóże od strony planety
    (-160, -11900, 2300, 2500, 0, (760, 800, 1200, 'aleja')), (330, -7000, 1300, 2050, 250, None), (-500, -17700, 2300, 1950, 0, (820, 850, 1300, 'aleja')), (-1290, -9100, 1700, 2350, 0, (620, 620, 1200, 'aleja')),
    (-1430, -5000, 2100, 3150, 0, (900, 830, 420, 'forum')), (-1500, -20400, 1400, 1150, 400, None), (-2050, -14200, 2300, 2400, 0, (880, 900, 1500, 'aleja')), (-2690, -7300, 2100, 2950, 0, (720, 560, 1500, 'aleja')),
    (-2830, -18400, 1900, 1600, 0, (680, 700, 1100, 'aleja')), (-3420, -11500, 2100, 2350, 0, (800, 760, 1400, 'aleja')), (-3560, -4400, 1300, 2950, 300, None), (-4330, -15500, 2100, 1500, 400, None),
    (-4470, -8300, 2500, 2800, 0, (900, 700, 1500, 'aleja')), (-5490, -10700, 2300, 1950, 400, None),
    # strona kosmosu: przystanie i korzeń pod Akweduktem
    (1020, 3950, 850, 1700, 0, None), (-414, 7250, 1800, 1950, 400, None), (-1430, 4650, 1950, 3100, 0, (860, 830, 1700, 'aleja')), (-1150, 9900, 1600, 1300, 0, (640, 560, 700, 'przystan')),
    (-2400, 7800, 1900, 2400, 0, (780, 700, 1200, 'przystan')), (-2830, 4600, 1350, 3000, 0, (600, 520, 1400, 'aleja')), (-2690, 11000, 900, 900, 300, None), (-3700, 6450, 1900, 2850, 0, (740, 560, 1300, 'przystan')),
    (-3560, 9600, 1100, 1350, 300, None), (-4900, 4600, 2300, 2850, 0, (700, 500, 1100, 'przystan')), (-5900, 3750, 1400, 2150, 0, None)]


def huba(y, c, s, r):
    """Zarys jednej półki: szeroki, miękki łuk; poza półką 0."""
    u = np.clip(np.abs((np.asarray(y, float) - c) / s), 0, 1); return r * (1 - u ** 2.5) ** (1 / 2.1)


def grubosc(w, r): return float(np.clip(16 + .016 * r, 26, 64))              # grubość czoła półki
def czasza(r): return 60 + .20 * r                                           # głębokość czaszy pod półką u nasady


PAS, PAS_GZYMSU = .50, .62                            # jaka część poziomu to biały pas (czoło tarasu z balustradą); co trzeci jest wyższy i wysunięty


def lico(y, z):
    """Lico zabudowy na wysokości z: stok, a nad hubą bez sali kopiec tarasów, który cofa się od jej brzegu ku stokowi."""
    m = glebokosc(y, z); d = np.zeros_like(m)
    for zh, c, w, r, h, _ in HUBY:
        if h and zh - 1 <= z < zh + h: d = np.maximum(d, (huba(y, c, w * .93, r) - m) * .70 * (1 - (z - zh) / h) ** 1.35)
    return m + np.maximum(d, 0)


def cien(y, z):
    """Wypieczony cień w załomach klifu (0,6–1,1): doliny fałd ciemniejsze, grzbiety jaśniejsze, pod czaszami hub mrok."""
    y = np.asarray(y, float); d = glebokosc(y, z); s = sum(glebokosc(y + q, z) for q in (-700, -350, 350, 700)) / 4; f = 1 + np.clip((d - s) / 230, -.42, .14)
    for zh, c, w, r, _, _ in HUBY:
        if zh - czasza(r) * 2.2 < z < zh: f = f * (1 - .34 * (np.abs(y - c) < w * .8) * (1 - (zh - z) / (czasza(r) * 2.2)))
    return f


def warstwa(y, z):
    """Ton warstw klifu: szerokie smugi jaśniejszej i ciemniejszej ceramiki, ukośne jak uławicenie skały."""
    y = np.asarray(y, float); return 1 + .10 * np.sin(z / 610.0 + y / 5200.0) + .08 * np.sin(z / 233.0 - y / 3900.0 + 1.0) + .06 * np.sin(y / 1500.0 + z / 900.0)


def zarosla(y, z):
    """Ile zieleni na ścianie (0–1): wielkie, organiczne płaty mchu i lasu, gęstsze pod hubami i przy kaskadach."""
    y = np.asarray(y, float); q = y * .92 + z * .38; p = z * .92 - y * .38
    return .5 + .27 * np.sin(q / 910.0 + 1.3) * np.sin(p / 640.0 + .4) + .20 * np.sin(q / 377.0 + p / 520.0) + .13 * np.sin(p / 251.0 - q / 610.0 + 2.0)


# ── Zasięg po y ──
def lewy(z): return float(np.interp(z, [-6300, -5540, -4610, -4100, -2900, -2050], [-9400, -12920, -18200, -20500, -21690, -22100]))
def wrab(z): return float(np.interp(z, [-2700, -2110, -1620, -1490, -1170, -1050, -842, -780, -712], [1180, 1540, 1540, 1674, 1674, 1540, 1540, 1604, 1640]))      # ściana kanału


def prawy(z):
    """Prawa granica od strony kosmosu poniżej pokładu; z zapasem na kil i dolne belki."""
    return float(np.interp(z, [-6300, -5500, -4351, -4350, -4090, -4080, -2540, -1000, -842], [5000, 6700, 8000, 8000, 8600, 10500, 12000, 12000, 11900]))


def grzbiet(z):
    """Nad tarasem miasta klif schodzi od wieży ku kanałowi łagodnym grzbietem: y jego końca na wysokości z."""
    if z > 8150: return -10600.0
    return float(np.interp(z, [-419, -380, -200, 100, 700, 1500, 2700, 4600, 6500, 8150], [-1640, -2700, -4200, -5700, -8000, -9900, -11500, -12500, -13050, -13250]))


BELKA = (-2088.0, -1700.0)                           # belka haseł nad portalami: spód i wierzch
Y_BELKI = 2350.0


def zakresy(z0, z1):
    """Przedziały y klifu między z0 i z1 (jeden poziom): [(od, do), …]."""
    z = (z0 + z1) / 2; l = min(lewy(z0), lewy(z1))
    if z < -4350:                                                            # podbrzusze: korzeń pod portalami i stopą Akweduktu
        if z < -5560: return [(-9400 + (-5560 - z) * 2.2, -3300 - (-5560 - z) * 1.5), (1900 + (-5560 - z) * .5, 6300 - (-5560 - z) * 1.3)]
        return [(l, max(prawy(z0), prawy(z1)))] if z > -5100 else [(l, -2300.0 + (-5100 - z) * 1.2), (900.0, prawy(z))]
    if z < Z_DNA: return [(l, max(prawy(z0), prawy(z1)))]
    if z < BELKA[1] and z1 <= BELKA[1] + 1: return [(l, max(prawy(z0), prawy(z1)))]      # amfiteatr za belką łączy oba przylądki
    if z < Z_TARASU + 5:
        w = min(wrab(z0), wrab(z1)); return [(l, -w), (w, max(prawy(z0), prawy(z1)) if z < -842 else 11300.0)]
    a = [(Y_PLANETA, max(grzbiet(z0), grzbiet(z1)))]
    if z < 1050: a.append((float(np.interp(z, [-419, 0, 500, 1050], [1750, 2150, 2700, 3250])), float(np.interp(z, [-419, 0, 500, 1050], [8300, 6900, 5700, 4800]))))
    return a


def zaokraglij(y, a, b, ra=420.0, rb=420.0):
    """Mnożnik głębokości, który zaokrągla końce przedziału: na krawędzi 0, więc zarys wraca do lica miasta."""
    y = np.asarray(y, float); f = lambda d, r: np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1)); return f(y - a, ra) * f(b - y, rb)


# ── Stropy ──
STALE = ((-6330.0, 0), (-4330.0, 180), (-2690.0, 137), (-414.0, 142), (8165.0, 204), (8652.0, 244))      # stropy, które muszą trafić w miasto (podłoga portali, dno kanału, taras, okap i dach), i skok pod nimi


def _podzial(a, b, sk, nr):
    """Stropy między dwoma stałymi: jedne kondygnacje niskie, inne prawie dwa razy wyższe, żeby klif nie był prążkowany."""
    n = max(2, round((b - a) / sk)); i = np.arange(n) + 7 * nr; w = 1 + .38 * np.sin(i * 1.9) + .24 * np.sin(i * 4.7 + 1); return a + (b - a) * np.cumsum(w) / w.sum()


STROPY = np.concatenate([[STALE[0][0]], *[_podzial(a, b, sk, k) for k, ((a, _), (b, sk)) in enumerate(zip(STALE, STALE[1:]))]])
HUBY = [(float(STROPY[np.abs(STROPY - q[0]).argmin()]), *q[1:]) for q in HUBY]


# ── Sale ──
def sale():
    """[dict(y środek, a pół szerokości, z podłoga, h wysokość, gl głębokość, rodzaj, huba), …]."""
    return [dict(y=float(c), a=float(q[0]), z=z, h=float(q[1]), gl=float(q[2]), rodzaj=q[3], huba=i) for i, (z, c, _, _, _, q) in enumerate(HUBY) if q]


P_SALI = 2.7


def pol_sali(s, z):
    """Pół szerokości ust sali na wysokości z; 0 poza nią."""
    t = (z - s['z']) / s['h']; return s['a'] * (1 - max(t, 0) ** P_SALI) ** (1 / P_SALI) if -.001 <= t < 1 else 0.0


def usta_sali(s, n=28, da=0.0):
    """Obrys ust (y, z) od lewej stopy przez klucz do prawej; `da` — odsunięcie na zewnątrz."""
    k = np.radians(np.linspace(180, 0, n + 1)); c, q = np.cos(k), np.sin(k); f = lambda v: np.sign(v) * np.abs(v) ** (2 / P_SALI)
    return np.stack([s['y'] + (s['a'] + da) * f(c), s['z'] + (s['h'] + da) * f(q)], 1)


def nr_stropu(z): return int(np.abs(STROPY - z).argmin())


def oddech(j, y):
    """O ile taras nr j wysuwa się albo cofa względem stoku: dzięki temu jedne są szerokie, inne wąskie. Przy ustach sal i portali zero."""
    y = np.asarray(y, float); z = STROPY[j]; f = 34 * np.sin(y / 830.0 + j * 2.4) + 24 * np.sin(y / 317.0 + j * 4.1) + (16 if j % 3 == 0 else -10)
    for s in sale():
        if s['z'] - 150 < z < s['z'] + s['h'] + 150: f = f * gladko(s['a'] + 60, s['a'] + 420, np.abs(y - s['y']))
    if z < -1700: f = f * gladko(2700, 3400, np.abs(y))
    return f


# ── Usta portali: łamane (y, z od osi toru) od lewej stopy do prawej, wszystkie po tyle samo punktów ──
DNO = -700.0


def _probkuj(p, n):
    p = np.asarray(p, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, p[:, k]) for k in (0, 1)], 1)


def _luk(cy, cz, ry, rz, n=24, a0=180.0, a1=0.0, p=2.0):
    a = np.radians(np.linspace(a0, a1, n + 1)); c, s = np.cos(a), np.sin(a); f = lambda q: np.sign(q) * np.abs(q) ** (2 / p); return np.stack([cy + ry * f(c), cz + rz * f(s)], 1)


N_UST = 49


def usta_srodek():
    """(wewnątrz, usta): prostokątny prześwit ze spłaszczonym łukiem rozchyla się w wysoki kielich. Po 12 odcinków na bok i 24 na łuk,
    więc naroże prześwitu jest dokładnie w punkcie: cięciwa przez nie wchodziłaby w skrajnię."""
    def zloz(bok, luk): l, g = _probkuj(bok, 13), _probkuj(luk, 25); return np.concatenate([l[:-1], g, l[-2::-1] * (-1, 1)])
    u = np.linspace(-Y_FIL, Y_FIL, 25); we = zloz([(-Y_FIL, DNO), (-Y_FIL, Z_KLUCZ)], np.stack([u, Z_KLUCZ + 26 * (1 - (u / Y_FIL) ** 2)], 1))
    return we, zloz([(-1034, DNO), (-1034, 60), (-1044, 330), (-1110, 560), (-1215, 760), (-1262, 880)], _luk(0, 880, 1262, 470, 26, 180, 0, 2.15))


def usta_bok(s):
    """Portal boczny po stronie s (−1 planeta, +1 kosmos)."""
    zew = Y_JAR_PL if s < 0 else Y_JAR_KO; c, r = (Y_LUK + zew) / 2, (zew - Y_LUK) / 2; rz = 236.0 if s < 0 else 150.0
    we = np.concatenate([[(Y_LUK, DNO)], _luk(c, Z_IMP, r, rz, 24), [(zew, DNO)]]); zu, cu = (2760.0, 200.0) if s < 0 else (1996.0, 110.0); wu, ru = 1214.0, (zu - 1214.0) / 2
    us = np.concatenate([[(wu, DNO)], _luk(wu + ru, Z_IMP - 40, ru, rz + cu * .8, 24, p=2.2), [(zu, DNO)]]); a, b = _probkuj(we, N_UST), _probkuj(us, N_UST)
    if s < 0: a, b = a[::-1] * (-1, 1), b[::-1] * (-1, 1)
    return a, b


def wyciecia(z):
    """Przedziały y, w których lico klifu na wysokości z przecinają usta portali i sal (stropy i ściany kończą się na ich wargach)."""
    w = [(s['y'] - q, s['y'] + q) for s in sale() if (q := pol_sali(s, z)) > 30]; h = z - Z_TORU
    for _, us in (usta_srodek(), usta_bok(-1), usta_bok(1)):
        us = np.asarray(us); c = us.mean(0); q = c + (us - c) * 1.03; y = []
        for (a, b), (c_, d) in zip(q, q[1:]):
            if (b - h) * (d - h) <= 0 and b != d: y.append(a + (c_ - a) * (h - b) / (d - b))
        if h < q[:, 1].min(): continue
        if len(y) >= 2: w.append((min(y), max(y)))
    w.sort(); z_ = []
    for a, b in w:
        if z_ and a <= z_[-1][1] + 60: z_[-1] = (z_[-1][0], max(b, z_[-1][1]))
        else: z_.append((a, b))
    return z_
