# MIASTO ROZRYWKI · budowle powierzchni. Każda ma sylwetkę, którą widać z kanału; wymiary w metrach, spis w PROJEKT.md.
import math
import numpy as np
import uklad as U
from siatki import *

PI = math.pi
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def rad(a): return a * PI / 180


# ═══ KOŁO FORTUNY ═══════════════════════════════════════════════════════════════════════════════════════════════════
def kolo_punkt(fi, r, u=0.0):
    """Punkt Koła: fi od poziomu po stronie morza, r — promień, u — wzdłuż osi obrotu."""
    k = U.KOLO; v = r * np.cos(fi); return np.stack([k['s'][0] + v * U.V[0] + u * U.D[0], k['s'][1] + v * U.V[1] + u * U.D[1], k['h'] + r * np.sin(fi) + 0 * v], -1)


def kolo():
    b = Bryla(); n = 192; fi = np.linspace(0, 2 * PI, n + 1); sr = (fi[:-1] + fi[1:]) / 2; h = U.KOLO['h'] + U.KOLO['r'] * np.sin(sr); dol = h < -60; los = _r(7).random(n)
    def pierscien(r0, r1, u0, u1, cg, cd, boki=True, obwod=True):
        c = np.where(dol[:, None], cd, cg); A = [kolo_punkt(fi, r, u) for r, u in ((r0, u0), (r1, u0), (r1, u1), (r0, u1))]
        for i, j, czy in ((0, 1, boki), (1, 2, obwod), (2, 3, boki), (3, 0, obwod)):
            if czy: b.czworokaty(np.stack([A[i][:-1], A[i][1:], A[j][1:], A[j][:-1]], 1), c)
    lacz = np.where((los > .72)[:, None], RDZA2, RDZA)                                      # łaty na dolnym łuku
    for z in (-1, 1): pierscien(1885, 2115, z * 74, z * 128, PORC, lacz)
    pierscien(1905, 2095, -74, 74, GRAFIT, SMOLA, False); pierscien(1818, 1872, -52, 52, MOSIADZ, RDZA2)
    pas = ciag(n, 3, 7, 15)
    ciem = np.where((los > .88)[:, None], barwa(POMAR, .7), np.where((los > .70)[:, None], barwa(ROZ, .35), SMOLA))
    for z in (-1, 1):
        pierscien(1946, 2054, z * 129.5, z * 130, pas, ciem, True, False)                  # ekran: ciąg 12,5 km dookoła obręczy, z obu stron
        pierscien(2100, 2110, z * 130, z * 131, CIEPLE, ROZ, True, False); pierscien(1890, 1899, z * 130, z * 131, CIEPLE, POMAR, True, False)
    for f in np.linspace(0, 2 * PI, 49)[:-1]:                                              # żebra, które wiążą obie tarcze
        P0, P1 = kolo_punkt(np.array([f - .006, f + .006]), 2124.0, -132), kolo_punkt(np.array([f - .006, f + .006]), 2124.0, 132); c = MOSIADZ if U.KOLO['h'] + 2000 * math.sin(f) > -60 else RDZA2; b.czworokaty([P0[0], P0[1], P1[1], P1[0]], c)
        for z in (-1, 1): Q = np.stack([kolo_punkt(np.array([f - .005, f + .005]), r, z * 133) for r in (1880.0, 1940.0)]); b.czworokaty([Q[0, 0], Q[0, 1], Q[1, 1], Q[1, 0]], c)
    b.obiekt('MR Koło Fortuny', plan=True)
    # Gondole: hotele po 30 pięter, zawsze w pionie. Na górze apartamenty, na dole kabiny towarowe.
    f = np.linspace(0, 2 * PI, 41)[:-1] + .05; p = kolo_punkt(f, 1742.0); gora = p[:, 2] > -120
    for nazwa, m, w in (('gondola', gora, gondola()), ('gondola towarowa', ~gora, gondola(True))): instancje('MR ' + nazwa, w, p[m, 0], p[m, 1], p[m, 2] - 55, rad(42 + 90))
    lapy()


def gondola(towar=False):
    b = Bryla(); a = (RDZA, OKNA, barwa(CZERWONY, .6)) if towar else (PORC, OKNA, KABINA); k = 28
    b.toczona([(18, 0, a[0]), (62, 14, a[0]), (78, 34, a[2]), (80, 40, a[1]), (80, 84, a[0]), (70, 98, a[0]), (34, 112, a[0])], n=k, a=1.15, b=.86); b.pudlo(0, 0, 108, 26, 60, 34, a[0]); return b.wzor('gondola towarowa' if towar else 'gondola')


def lapy():
    """Cztery bastiony, które trzymają stojan Koła w miejscach, gdzie przechodzi przez poziom miasta."""
    b = Bryla(); R = math.sqrt(U.KOLO['r'] ** 2 - U.KOLO['h'] ** 2)
    for zv in (-1, 1):
        for zu in (-1, 1):
            for k, (dv, du, sz, gl, h0, h1, c) in enumerate(((0, 250, 420, 200, -420, 60, OKNA), (-30, 236, 330, 170, 60, 250, OKNA), (-70, 220, 240, 140, 250, 470, OKNA), (-120, 204, 150, 110, 470, 640, PORC))):
                x, g = U.osiowo(zu * du, zv * (R + dv), U.KOLO['s']); b.pudlo(x, g, h0, gl, sz, h1 - h0, c, KREM, rad(42), .93); b.pudlo(x, g, h1, gl * 1.06, sz * 1.04, 16, ZLOTO, KREM, rad(42)); b.pudlo(x, g, h1 + 16, gl * 1.0, sz * .98, 3, CIEPLE, KREM, rad(42))
    x, g = U.osiowo(0, 0, U.KOLO['s'])                                                      # kołyska dolnego łuku
    for zu in (-1, 1):
        for v in (-520, 0, 520): p = U.osiowo(zu * 230, v, U.KOLO['s']); [b.pudlo(p[0], p[1], U.H_DNA + q * 190, 150 - q * 22, 300 - q * 44, 178, (RDZA2, OKNA, RDZA2, SMOLA)[q], RDZA, rad(42), .9) for q in range(4 if v == 0 else 3)]
    b.obiekt('MR łapy Koła', plan=True)


# ═══ MOST ZŁUDZEŃ i PRZYSTAŃ ZERO ═══════════════════════════════════════════════════════════════════════════════════
def _os(u, v, h, s=None): x, g = U.osiowo(u, v, U.KOLO['s'] if s is None else s); return np.stack([x, g, np.broadcast_to(np.asarray(h, float), np.shape(x))], -1)


def most():
    """Pasażerowie jadą nad Zapadliskiem między ścianami ekranów: widzą reklamę morza, a nie to, co jest pod nimi."""
    b = Bryla(); u0, u1 = -2260.0, 2050.0; n = 48; u = np.linspace(u0, u1, n + 1); L = _r(11)
    for v0, v1, h, c in ((-64, 64, 52, KREM), (-20, 20, 54, CIEPLE2)): b.pasmo(_os(u, v0 + 0 * u, h), _os(u, v1 + 0 * u, h), c, False)
    b.pasmo(_os(u, -64 + 0 * u, 20), _os(u, 64 + 0 * u, 20), GRAFIT, False)
    kol_ = ciag(n, 11, 3, 7)
    for z in (-1, 1):
        b.pasmo(_os(u, z * 64 + 0 * u, 20), _os(u, z * 68 + 0 * u, 54), PORC, False); b.pasmo(_os(u, z * 69 + 0 * u, 58), _os(u, z * 84 + 0 * u, 152), kol_, False)              # ściana ekranów 4,3 km × 95 m
        b.pasmo(_os(u, z * 84 + 0 * u, 152), _os(u, z * 78 + 0 * u, 162), ZLOTO, False); b.pasmo(_os(u, z * 70 + 0 * u, 54), _os(u, z * 71 + 0 * u, 58), CIEPLE, False)
    for q in np.linspace(u0, u1, 33):                                                        # obręcze nad jezdnią
        f = np.linspace(0, PI, 13); S = np.stack([_os(np.full(13, q), 80 * np.cos(f), 0)[:, 0], _os(np.full(13, q), 80 * np.cos(f), 0)[:, 1], 158 + 56 * np.sin(f)], 1); b.rura(S, 3.2, PORC, 5)
    t = np.linspace(-1, 1, 41); d = 20 - 300 * (1 - t * t); w = (u0 + u1) / 2 + t * (u1 - u0) / 2                                                                      # soczewkowa kratownica pod pomostem
    for z in (-40, 40):
        b.rura(_os(w, z + 0 * w, d), 11, STAL, 6)
        for i in range(1, 40): b.rura(np.stack([_os(w[i], z, 20), _os(w[i], z, d[i])]), 4.0, STAL, 4); j = i + (1 if i % 2 else -1); b.rura(np.stack([_os(w[i], z, 20), _os(w[j], z, d[j])]), 3.0, STAL, 4)
    b.rura(_os(w, 0 * w, d - 14), 3.5, ROZ, 5); b.obiekt('MR Most Złudzeń', plan=True)


def przystan():
    b = Bryla(); x, g = U.PRZYSTAN
    b.toczona([(300, U.H_DNA, RDZA2), (190, -2010, RDZA), (110, -1700, RDZA2), (78, -1250, BETON), (74, -760, KREM), (96, -430, PORC), (190, -190, PORC), (330, -60, PORC), (418, -8, CIEPLE), (420, 4, PORC), (424, 30, ZLOTO), (416, 38, KREM)], (x, g, 0), 72)
    for r, h in ((82, -1010), (80, -1400), (118, -1720)): b.toczona([(r + 6, h, CYJAN), (r + 6, h + 9, CYJAN)], (x, g, 0), 36)
    b.toczona([(262, 38, OKNA), (262, 74, ZLOTO), (250, 82, KREM), (176, 82, KABINA), (170, 120, KABINA), (146, 162, KABINA), (100, 194, KABINA), (46, 212, ZLOTO), (8, 330, ZLOTO)], (x, g, 0), 56)
    for i in range(20): f = 2 * PI * i / 20; S = [(x + r * math.cos(f), g + r * math.sin(f), h) for r, h in ((180, 82), (173, 122), (149, 165), (102, 198), (46, 216))]; b.rura(np.array(S), 4, PORC, 5)
    for i in range(10):                                                                     # stanowiska promów: jasne płatki z obrysem
        f = 2 * PI * i / 10 + .3; k = np.array([math.cos(f), math.sin(f)]); b.pudlo(x + 344 * k[0], g + 344 * k[1], 38, 120, 74, 4, BETON, GRAFIT, f); b.pudlo(x + 344 * k[0], g + 344 * k[1], 42, 104, 6, 1.5, CYJAN, CYJAN, f)
    b.obiekt('MR Przystań Zero', plan=True)


# ═══ HOTELE ═════════════════════════════════════════════════════════════════════════════════════════════════════════
def kielich():
    """Hotel-kielich, 620 m: trzon z windami, czasza z morzem na dachu, pod nią pierścienie apartamentów. Rodzina półek Klifu."""
    b = Bryla(); b.toczona([(120, 0, KREM), (112, 26, OKNA), (76, 40, PORC), (46, 90, OKNA), (38, 330, PORC), (44, 400, OKNA), (74, 470, OKNA), (150, 532, PORC), (206, 556, CIEPLE), (208, 561, PORC), (236, 590, ZLOTO), (240, 606, PORC), (226, 612, PIASK), (196, 608, BASEN)], n=60)
    for h, r in ((186, 118), (268, 96), (352, 132)): b.toczona([(42, h, PORC), (r, h + 20, CIEPLE), (r + 2, h + 24, PORC), (r - 4, h + 30, ZIELEN), (r - 34, h + 31, BASEN)], n=44)
    b.toczona([(52, 608, OKNA), (44, 690, PORC), (20, 716, ZLOTO), (3, 800, ZLOTO)], n=24)
    for i in range(12): f = 2 * PI * i / 12; b.pudlo(170 * math.cos(f), 170 * math.sin(f), 606, 16, 16, 14, PORC, ZLOTO, f)
    return b.wzor('kielich')


def zagiel():
    """Hotel-żagiel, 700 m: wybrzuszona biała membrana ku kanałowi, z tyłu maszt i piętra."""
    b = Bryla(); n = 27; k = 13; R = []
    for t in np.linspace(0, 1, n):
        w = 104 * (1 - t ** 1.7) ** .75 + 5; wy = 74 * math.sin(PI * (.20 + .76 * (1 - t))) * (1 - t * .55); f = np.linspace(0, PI, k); a = np.stack([-w * np.cos(f), wy * np.sin(f) ** .8 - 6], 1); R.append(np.column_stack([np.concatenate([a, [(w * .35, -60 * (1 - t) - 12), (-w * .35, -60 * (1 - t) - 12)]]), np.full(k + 2, 700 * t)]))
    for i in range(n - 1): c = np.array([PORC] * (k - 1) + [OKNA] * 3); c[:k - 1] = ZLOTO if i in (6, 13, 20) else PORC; c[0] = c[k - 2] = OKNA; b.pasmo(R[i], R[i + 1], c)
    b.rura(np.array([(0, -72, 0), (0, -40, 420), (0, -14, 700), (0, -8, 860)]), [11, 9, 7, 2], ZLOTO, 8); b.toczona([(2, 512, PORC), (40, 524, CIEPLE), (41, 528, PORC), (38, 531, GRAFIT)], (0, 74, 0), 26)
    for z in (-1, 1): b.rura(np.array([(z * r[0][0] * -1, r[0][1], r[0][2]) for r in R]), 3.4, CIEPLE, 5)
    b.pudlo(0, 0, 0, 290, 210, 24, OKNA, KREM); b.pudlo(0, 60, 24, 170, 60, 3, BASEN, BASEN); return b.wzor('żagiel')


def fala():
    """Hotel-fala: tarasowy grzbiet 260 × 74 × 104 m, ogrody na każdym piętrze."""
    b = Bryla(); s = np.linspace(-130, 130, 19); y = 14 * np.sin(s / 41)
    for i in range(7):
        h0, h1 = i * 15, i * 15 + 11; g = 37 - i * 3.6; m = np.abs(s) < 131 - i * 12; q, w = s[m], y[m]; A = np.concatenate([np.stack([q, w + g], 1), np.stack([q, w - 34], 1)[::-1]]); b.slup(A, h0, h1, OKNA, ZIELEN); b.slup(A + np.where(np.arange(len(A))[:, None] < len(q), 1, -1) * np.array([0, 2.4]), h1, h1 + 3.4, PORC, ZIELEN if i < 6 else BASEN)
    return b.wzor('fala')


def wieza(i):
    """Hotele pnia palmy i Mili: trzy smukłe sylwetki 170–300 m ze złotym zwieńczeniem."""
    b = Bryla()
    if i == 0:
        for k, (r, h0, h1) in enumerate(((34, 0, 90), (29, 94, 170), (23, 174, 236))): b.slup(okrag(r, 10, 1.15, .8), h0, h1, OKNA, ZIELEN); b.slup(okrag(r + 3, 10, 1.15, .8), h1, h1 + 4, ZLOTO, ZIELEN)
        b.toczona([(14, 240, PORC), (9, 262, ZLOTO), (1, 300, ZLOTO)], n=10)
    if i == 1:
        for z in (-1, 1): b.slup(okrag(17, 12, 1.5, .9) + (0, z * 17), 0, 196 + 22 * z, OKNA, KREM, .9, (0, z * 17)); b.pudlo(0, z * 17, 196 + 22 * z, 40, 6, 5, CIEPLE, ZLOTO)
        for h in (62, 118, 170): b.pudlo(0, 0, h, 34, 40, 7, PORC, ZIELEN)
    if i == 2:
        P0 = okrag(30, 8, 1.1, .85)
        for k in range(12): a = k * .085; q = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]); b.slup(P0 @ q * (1 - k * .028), k * 15, k * 15 + 12.4, OKNA, PORC); b.slup(P0 @ q * (1.06 - k * .028), k * 15 + 12.4, k * 15 + 15, PORC, PORC)
        b.toczona([(17, 180, PORC), (20, 188, CIEPLE), (20, 191, BASEN)], n=16)
    b.pudlo(0, 0, 0, 92, 70, 12, OKNA, KREM); return b.wzor(f'wieża {i}')


def arka():
    """ARKA, 960 m: hotel-brama na końcu palmy. Dwa ramiona schodzą się w ostrołuk, przez środek widać Welon."""
    b = Bryla(); n = 57; t = np.linspace(-1, 1, n); v = 430 * np.sign(t) * np.abs(t) ** .72; h = 960 * (1 - np.abs(t) ** 2.3); R = []
    for i in range(n):
        q = 1 - abs(t[i]); gr = 128 - 66 * q ** .8; gl = 176 - 84 * q ** .7; T = np.array([v[min(n - 1, i + 1)] - v[max(0, i - 1)], h[min(n - 1, i + 1)] - h[max(0, i - 1)]]); T /= np.linalg.norm(T); N = np.array([-T[1], T[0]]); R.append([(v[i] + N[0] * a * gr / 2, c * gl / 2, h[i] + N[1] * a * gr / 2) for a, c in ((-1, -.72), (-.72, -1), (.72, -1), (1, -.72), (1, .72), (.72, 1), (-.72, 1), (-1, .72))])
    R = np.array(R)
    for i in range(n - 1): c = np.array([PORC, OKNA, PORC, KREM, PORC, OKNA, PORC, CIEPLE2]); c[[1, 5]] = PORC if i % 7 == 0 else OKNA; b.pasmo(R[i], R[i + 1], c)
    for y in (-1, 1): b.rura(np.stack([R[:, 1 if y < 0 else 6, 0] * .97, np.full(n, y * 60.) + y * 28 * np.abs(t), R[:, 1 if y < 0 else 6, 2] - 6], 1)[3:-3], 5, CIEPLE, 5)
    b.pudlo(0, 0, 470, 640, 92, 26, OKNA, BASEN); b.pudlo(0, 0, 462, 660, 100, 8, ZLOTO); b.toczona([(16, 930, ZLOTO), (22, 975, ZLOTO), (12, 1000, CIEPLE), (2, 1120, ZLOTO)], n=16)
    for z in (-1, 1):
        for k, (r, hh) in enumerate(((190, 34), (150, 66), (112, 96))): b.slup(okrag(r, 26, 1.1, .92) + (z * 400, 0), 0 if k == 0 else (0, 34, 66)[k], hh, OKNA, ZIELEN)
    return b.wzor('arka')


# ═══ KASYNA ═════════════════════════════════════════════════════════════════════════════════════════════════════════
def _kostka(b, s, bok, M):
    e = bok / 2; q = Bryla(); n = {'z': [(0, 0)], 'x': [(-1, -1), (0, 0), (1, 1)], 'y': [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 'X': [(-1, 1), (1, -1)], 'Y': [(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)]}
    os = {'z': ((1, 0, 0), (0, 1, 0), (0, 0, 1)), 'x': ((0, 1, 0), (0, 0, 1), (1, 0, 0)), 'X': ((0, 1, 0), (0, 0, 1), (-1, 0, 0)), 'y': ((1, 0, 0), (0, 0, 1), (0, 1, 0)), 'Y': ((1, 0, 0), (0, 0, 1), (0, -1, 0))}
    for k, (U_, W, N) in os.items():
        U_, W, N = map(np.array, (U_, W, N)); f = .84; q.czworokaty([[N * e + (U_ * a + W * c) * e * f for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]], OKNA)
        for a, c in n[k]: K = okrag(e * .19, 18); q.trojkaty([[N * (e + 1.5) + U_ * (a * .5 * e + p[0]) + W * (c * .5 * e + p[1]) for p in (K[i], K[(i + 1) % 18], (0, 0))] for i in range(18)], KABINA)
    n8 = [np.array(p) for p in ((1, 1, 1), (1, 1, -1), (1, -1, 1), (1, -1, -1), (-1, 1, 1), (-1, 1, -1), (-1, -1, 1), (-1, -1, -1))]
    for i in range(3):                                                                       # fazy krawędzi i naroża
        j, k = [t for t in range(3) if t != i]
        for sj in (-1, 1):
            for sk in (-1, 1):
                P0 = [];
                for si, (aj, ak) in ((-1, (1, .84)), (1, (1, .84)), (1, (.84, 1)), (-1, (.84, 1))): p = np.zeros(3); p[i], p[j], p[k] = si * .84, sj * aj, sk * ak; P0.append(p * e)
                q.czworokaty([P0], ZLOTO)
    q.trojkaty([[p * e * np.where(np.arange(3) == a, 1, .84) for a in range(3)] for p in n8], ZLOTO); b.dodaj(q, M, s)


def _obrot(ax, ay, az):
    a, c, d = rad(ax), rad(ay), rad(az); X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Y = np.array([[math.cos(c), 0, math.sin(c)], [0, 1, 0], [-math.sin(c), 0, math.cos(c)]]); Z = np.array([[math.cos(d), -math.sin(d), 0], [math.sin(d), math.cos(d), 0], [0, 0, 1]]); return Z @ Y @ X


def kasyno(rodz):
    """Wysokość wzoru: 100 m; skala robi resztę. Sylwetka mówi, co jest w środku."""
    b = Bryla()
    if rodz == 'kosci': _kostka(b, (-34, 4, 37), 64, _obrot(0, 0, 24)); _kostka(b, (34, -6, 44), 56, _obrot(38, 28, 12)); b.pudlo(0, 0, 0, 150, 84, 9, OKNA, KREM)
    if rodz == 'rubin':
        prof = ((12, 0), (54, 48), (60, 60), (60, 66), (38, 88), (0.1, 100)); f = np.linspace(0, 2 * PI, 9)
        b.toczona([(r, z, c) for (r, z), c in zip(prof, (GRAFIT, OKNA, ZLOTO, (.030, .010, .018, .35), (.045, .012, .024, 0), None))], n=8)
        for a in f[:-1]: b.rura(np.array([(r * 1.01 * math.cos(a), r * 1.01 * math.sin(a), z) for r, z in prof]), .55, barwa(ROZ, .7), 4)
        b.toczona([(60.6, 61, barwa(ROZ, .7)), (60.6, 62, barwa(ROZ, .7))], n=8, wiek=False); b.pudlo(0, 0, 0, 120, 80, 8, OKNA, KREM)
    if rodz == 'kopula':
        b.toczona([(78, 0, OKNA), (78, 16, ZLOTO), (80, 20, POMAR), (80, 23, PORC), (70, 25, KABINA), (66, 48, KABINA), (52, 70, KABINA), (30, 86, KABINA), (10, 92, ZLOTO), (3, 118, ZLOTO)], n=48)
        for i in range(16): f = 2 * PI * i / 16; b.rura(np.array([(r * math.cos(f), r * math.sin(f), z) for r, z in ((71, 24), (67.5, 48), (53.5, 71), (31, 87.5), (9, 94))]), 1.7, PORC, 4)
    if rodz == 'korona':
        b.toczona([(52, 0, OKNA), (54, 22, ZLOTO), (57, 26, CIEPLE), (57, 28, PORC), (58, 40, OKNA)], n=54, wiek=False)
        for i in range(9):
            f = 2 * PI * i / 9; t = np.linspace(0, 1, 7)                                      # dziewięć płatków, które rozchylają się nad tarasem
            for z in (0, 1): sz = PI / 9 * 1.12 * np.sin(PI * np.clip(.42 + .58 * t, 0, 1)) ** .6; r = 56 + 22 * t ** 1.6 + 2.0 * z; A = np.stack([np.stack([r * np.cos(f + d * sz), r * np.sin(f + d * sz), 36 + 56 * t], 1) for d in (-1, -.5, 0, .5, 1)], 1); [b.pasmo(A[:, j], A[:, j + 1], PORC if z else (.60, .46, .28, 0), False) for j in range(4)]
        b.toczona([(57, 40, KREM), (30, 40, CIEPLE), (28, 40, KABINA), (24, 58, KABINA), (10, 68, ZLOTO), (1, 96, ZLOTO)], n=36)
    if rodz == 'ruletka':
        q = Bryla(); n = 38; f = np.linspace(0, 2 * PI, n + 1)
        def kr(r, z): return np.stack([r * np.cos(f), r * np.sin(f), np.full(n + 1, z)], 1)
        c = np.array([(.26, .012, .012, .81) if i % 2 else SMOLA for i in range(n)]); c[0] = barwa(ZIELONY, .4)
        q.pasmo(kr(92, 0), kr(100, 14), PORC, False); q.pasmo(kr(100, 14), kr(94, 20), ZLOTO, False); q.pasmo(kr(94, 20), kr(66, 12), c, False); q.pasmo(kr(66, 12), kr(60, 13), CIEPLE, False); q.pasmo(kr(60, 13), kr(16, 22), MOSIADZ, False); q.pasmo(kr(16, 22), kr(5, 46), ZLOTO, False)
        b.dodaj(q, _obrot(-17, 0, 0), (0, 0, 52)); b.toczona([(46, 0, OKNA), (34, 24, OKNA), (52, 50, PORC)], n=30); b.toczona([(80, 0, OKNA), (80, 8, KREM)], n=30)
    if rodz == 'pagoda':
        for k in range(8): r, h = 33 - k * 3.1, k * 11.4; b.slup(okrag(r, 8, od=PI / 8), h, h + 8.2, OKNA, KREM); b.toczona([(r + 9.5, h + 8.2, CIEPLE), (r + 9.6, h + 8.9, (.03, .20, .15, 0)), (r - 1, h + 11.6, KREM)], n=8)
        b.toczona([(6, 91, ZLOTO), (3, 98, ZLOTO), (.4, 116, ZLOTO)], n=8)
    if rodz == 'spirala':                                                                    # trzy skręcone wstęgi pięter wokół świecącego rdzenia
        b.toczona([(4.6, 0, KABINA), (4.0, 94, ZLOTO), (1.2, 100, ZLOTO), (.4, 116, ZLOTO)], n=12)
        for k in range(46):
            for j in range(3): a = k * .105 + j * 2 * PI / 3; r = 9.5 - k * .085; b.pudlo(r * math.cos(a), r * math.sin(a), k * 2.05, 11.5 - k * .11, 7.2, 1.55, OKNA, PORC, a + PI / 2); b.pudlo(r * math.cos(a), r * math.sin(a), k * 2.05 + 1.55, 12.2 - k * .11, 7.8, .5, PORC if k % 9 else CIEPLE, PORC, a + PI / 2)
        b.toczona([(30, 0, OKNA), (30, 5, ZLOTO), (30.6, 6, KREM)], n=26)
    return b.wzor('kasyno ' + rodz)


def _znak(k):
    """Znaki kart jako łamane w polu −1…1."""
    f = np.linspace(0, 2 * PI, 41)[:-1]
    if k == 0: return np.array([(0, 1.1), (.72, 0), (0, -1.1), (-.72, 0)])
    serce = np.stack([16 * np.sin(f) ** 3, 13 * np.cos(f) - 5 * np.cos(2 * f) - 2 * np.cos(3 * f) - np.cos(4 * f)], 1) / 16
    return serce if k == 1 else serce * (1, -1) + (0, .15)


def wachlarz():
    """Kasyno POKER, 980 m: pięć kart w dłoni. Lica kart to ekrany, brzegi — windy, z tyłu piętra hotelu."""
    b = Bryla(); H = 900.0; W = 330.0
    for i in range(5):
        a = rad(-37 + 18.5 * i); y = 52.0 * (2 - i); c, s = math.cos(a), math.sin(a); K = lambda x, z, yy=0.0: (x * c + (z + 170) * s, y + yy, -170 * .82 + 40 + (z + 170) * c - x * s); r = 34
        ob = [(-W / 2 + r, 0), (W / 2 - r, 0), (W / 2, r), (W / 2, H - r), (W / 2 - r, H), (-W / 2 + r, H), (-W / 2, H - r), (-W / 2, r)]; A, B = np.array([K(x, z, 13) for x, z in ob]), np.array([K(x, z, -13) for x, z in ob])
        b.pasmo(A, B, ZLOTO); b.denko(B, OKNA); b.denko(A, OKNA); m = (0, 1, 0, 2, 1)[i]; kol_ = barwa(CZERWONY, .85) if m < 2 else (.55, .48, .36, .81)
        for e in (-.5, -.34, .34, .5): b.pasmo(np.array([K(W * e * .985 - 7, z, 17) for z in (r, H - r)]), np.array([K(W * e * .985 + 7, z, 17) for z in (r, H - r)]), PORC, False)
        for z in np.linspace(60, H - 60, 9): b.pasmo(np.array([K(x, z - 5, 16) for x in (-W * .5, W * .5)]), np.array([K(x, z + 5, 16) for x in (-W * .5, W * .5)]), PORC, False)
        b.denko(np.array([K(x, z, 16.5) for x, z in ((-W * .34, 325), (W * .34, 325), (W * .34, 615), (-W * .34, 615))]), (.020, .012, .016, 0))
        zn = _znak(m); duze = np.array([K(p[0] * 98, 470 + p[1] * 98, 18.5) for p in zn]); b.denko(duze, kol_)
        for sx, sz in ((-1, 1), (1, -1)): b.denko(np.array([K(sx * 134 + p[0] * 17, 450 + sz * 400 + p[1] * 17, 18) for p in zn]), kol_)
        b.rura(np.array([K(x * .955, 8 + (z - 8) * .985, 15) for x, z in ob + ob[:1]]), 2.6, CIEPLE if m < 2 else CYJAN, 4)
    for k, (sx, sy, h0, h1) in enumerate(((760, 420, 0, 44), (640, 350, 44, 78), (520, 280, 78, 104))): b.pudlo(0, 0, h0, sx, sy, h1 - h0, OKNA, KREM); b.pudlo(0, 0, h1, sx * 1.02, sy * 1.03, 5, ZLOTO, ZIELEN); b.pudlo(0, 0, h1 - 7, sx * 1.004, sy * 1.006, 4, ROZ)
    return b.wzor('wachlarz')


def muszla():
    """Muszla koncertowa na cypelku: sześć zagnieżdżonych skorup, widownia na wodzie."""
    b = Bryla()
    for k in range(6):
        R = 230 - k * 30; f = np.linspace(.0, PI, 25); w = 26; y0 = -k * 34
        for d, c in ((0, PORC), (7, CIEPLE if k < 5 else KABINA)): A = np.stack([(R - d) * np.cos(f), np.full(25, y0 + 0.), (R - d) * 1.02 * np.sin(f) ** .9], 1); B = np.stack([(R - 24 - d) * np.cos(f), np.full(25, y0 - 40.), (R - 24 - d) * 1.0 * np.sin(f) ** .9], 1); b.pasmo(A, B, c, False)
    for k in range(9): r = 90 + k * 24; b.toczona([(r, 2 + k * 6, KREM), (r + 20, 2 + k * 6, ZIELEN if k % 3 == 2 else PIASK), (r + 24, 8 + k * 6, KREM)], (0, 40, 0), 30, od=.25, do=PI - .25, wiek=False)
    return b.wzor('muszla')


def arena():
    """Arena: na wierzchu legalne walki i wyścigi, szyb w środku schodzi do Klatki pod pokładem."""
    b = Bryla(); b.toczona([(170, 0, OKNA), (196, 60, PORC), (214, 96, CIEPLE), (216, 101, PORC), (222, 120, ZLOTO), (208, 126, KREM), (150, 74, KREM), (112, 34, POMAR), (104, 30, SMOLA), (46, 30, CZERWONY), (42, 28, SMOLA)], n=64, a=1.25)
    for i in range(24): f = 2 * PI * i / 24; b.rura(np.array([(212.5 * math.cos(f) * r, 170 * math.sin(f) * r, z) for r, z in ((1.0, 0), (1.32, 70), (1.42, 150), (1.02, 178))]), 4.2, PORC, 5)
    return b.wzor('arena')


def bastion(i):
    """Głowica ujścia Zapadliska: domyka cięcie nabrzeża od dna kanału po promenadę. U dołu dok i rdza, wyżej piętra urzędów, na dachu ogrody i wieża."""
    b = Bryla(); h = U.H_DNA - 110; L = _r(15, i)
    for k in range(17):                                                                       # piętra po 132 m, każde trochę inne: wykusze, loggie, pasy światła
        g = h + 132 * (k + 1); q = k / 16; sx, sy = 470 + 34 * math.sin(k * 1.7), 690 + 40 * math.cos(k * 1.3); c = OKNA if k % 4 != 3 else (RDZA2 if q < .45 else (.40, .36, .29, 0)); b.pudlo(0, 0, h + 132 * k, sx, sy, 116, c, KREM); b.pudlo(0, 0, g - 16, sx + 26, sy + 26, 9, RDZA2 if q < .45 else PORC, KREM); b.pudlo(0, 0, g - 7, sx + 12, sy + 12, 5, barwa(POMAR, .8) if q < .3 else barwa(ROZ, .7) if q < .55 else CIEPLE2, KREM)
        for z in (-1, 1): b.pudlo(z * L.uniform(110, 170), 0, h + 132 * k + 20, 74, sy + 60, 70, (RDZA, MORSKA)[k % 2] if q < .45 else PORC, KREM)
    b.pudlo(0, 0, -45, 500, 700, 62, PORC, (.30, .27, .22, 0)); b.pudlo(0, -190, 17, 440, 260, 3, KREM, ZIELEN); b.pudlo(0, 250, 17, 400, 130, 3, KREM, ZIELEN)
    for q in range(4): b.pudlo(-150 + q * 100, 60, 17, 58, 74, 34 + 26 * (q % 2), OKNA, ZIELEN)
    for z in (-1, 1): b.slup(okrag(96, 24) + (z * 120, -190), 17, 40, OKNA, ZIELEN); b.slup(okrag(64, 24) + (z * 120, -190), 40, 66, OKNA, BASEN); b.toczona([(52, 17, GRAFIT), (52, 24, CYJAN), (51, 25, GRAFIT)], (z * 150, 240, 0), 24)
    if i == 0:                                                                                # Wieża Celna: chłodna, jedyna uczciwa w okolicy
        b.toczona([(74, 17, OKNA), (50, 210, PORC), (44, 380, OKNA), (50, 430, PORC), (112, 470, CYJAN), (114, 478, OKNA), (114, 506, PORC), (80, 530, PORC), (18, 548, STAL), (3, 720, CYJAN)], n=40); f = np.linspace(0, 2 * PI, 9)[:-1]
        for a in f: b.rura(np.array([(76 * math.cos(a), 76 * math.sin(a), 17), (53 * math.cos(a), 53 * math.sin(a), 210), (47 * math.cos(a), 47 * math.sin(a), 380), (112 * math.cos(a), 112 * math.sin(a), 468)]), 4, PORC, 5)
    else:                                                                                     # Latarnia Przemytnika: mruga legalnie i nielegalnie
        for k in range(9): a = k * .19; q = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]); b.slup(np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) @ q * (80 - k * 5.0), 17 + k * 56, 17 + k * 56 + 50, OKNA, KREM); b.slup(np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) @ q * (85 - k * 5.0), 67 + k * 56, 73 + k * 56, ZLOTO, KREM)
        b.toczona([(38, 520, PORC), (54, 545, KABINA), (54, 588, ZLOTO), (28, 624, ZLOTO), (3, 710, ZLOTO)], n=24)
    return b.wzor(f'bastion {i}')


def willa(i):
    b = Bryla(); L = _r(31, i); b.pudlo(0, 0, 0, 46, 38, 1.4, KREM, ZIELEN); b.pudlo(L.uniform(-6, 6), -6, 1.4, 26 + 5 * (i % 3), 15, 6.5, OKNA, PORC); b.pudlo(L.uniform(-8, 8), -8, 8, 17, 12, 6, PORC, PORC if i % 2 else ZIELEN); b.pudlo(3, 10, 1.4, 20, 8, .5, BASEN, BASEN)
    b.pudlo(-9, 3, 8, 14, 6, .7, CIEPLE, PORC); return b.wzor(f'willa {i}')


def willa_bossa(i):
    """Posesja na końcu liścia: mur, wieża, lądowisko, szyb windy do Drugiego Dna."""
    b = Bryla(); c = (PORC, (.20, .175, .15, 0), GRAFIT)[i % 3]; b.pudlo(0, 0, 0, 176, 128, 7, c, ZIELEN); b.pudlo(-18, -8, 7, 92, 48, 15, OKNA, c); b.pudlo(-26, -12, 22, 62, 36, 13, c, KREM); b.pudlo(-26, -12, 35, 66, 40, 2, ZLOTO, KREM); b.pudlo(-8, 38, 7, 78, 22, 1, BASEN, BASEN); b.pudlo(-60, -34, 7, 17, 17, 58, c, ZLOTO); b.pudlo(-60, -34, 65, 19, 19, 3, (CIEPLE, ROZ, CZERWONY)[i % 3])
    b.toczona([(25, 7, GRAFIT), (25, 13, CYJAN), (24.5, 13.5, GRAFIT), (17, 13.6, CYJAN), (15, 13.7, GRAFIT)], (58, -26, 0), 24); b.toczona([(9, 7, OKNA), (9, 30, ZLOTO), (2, 36, ZLOTO)], (40, 30, 0), 14); return b.wzor(f'posesja {i}')


def bungalow():
    b = Bryla(); b.pudlo(0, 0, 1, 24, 18, 2, KREM, PIASK); b.toczona([(9.5, 3, OKNA), (9, 7, (.30, .20, .10, 0)), (12, 7.4, (.30, .20, .10, 0)), (.6, 15, (.22, .14, .07, 0))], n=12); b.pudlo(10, 0, 3, 5, 9, .4, BASEN, BASEN); return b.wzor('bungalow')


def polka(i):
    """Półka na ścianie: huba 1,1–1,5 km jak na Klifie, z ogrodem, basenem i wieżami. Tu mieszkają ci, którzy patrzą na wszystkich z góry."""
    b = Bryla(); L = _r(77, i); b.toczona([(60, -420, KREM), (240, -250, PORC), (430, -120, KREM), (560, -50, PORC), (606, -14, CIEPLE), (610, -4, PORC), (612, 14, ZLOTO), (600, 20, KREM), (560, 18, ZIELEN), (250, 20, BASEN), (150, 18, KREM)], n=72, a=1.25, b=.92)
    for h, r in ((-180, 350), (-85, 500)): b.toczona([(r, h, OKNA), (r + 34, h + 26, OKNA)], n=60, a=1.25, b=.92)
    for k in range(16): f, r = L.uniform(0, 6.28), L.uniform(300, 520); w = L.uniform(24, 44); h = L.uniform(70, 260); x, y = 1.25 * r * math.cos(f), .92 * r * math.sin(f); b.slup(okrag(w, 10) + (x, y), 14, h, OKNA, ZIELEN, .86, (x, y)); b.slup(okrag(w * .9, 10) + (x, y), h, h + 7, ZLOTO, BASEN)
    b.toczona([(120, 18, KABINA), (104, 90, KABINA), (60, 140, KABINA), (6, 160, ZLOTO), (2, 260, ZLOTO)], n=30); return b.wzor(f'półka {i}')
