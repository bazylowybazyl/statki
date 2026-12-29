# -*- coding: utf-8 -*-
"""MEBLE MIEJSKIE, druga część `meble_ulicy.py`: automat z napojami, totem z mapą, szklana barierka, hydrant, lampa parkowa z pierścieniem.

Zastępują dawne propy `automat`, `tablica`, `barierka`, `hydrant` i `latarnia_halo` w tych samych miejscach planu, więc trzymają ich rzut.
Przód patrzy w −Y. Zero napisów: ekrany pokazują mapę i ikony, automat kolorowe opakowania.
"""
import math
import random
from mathutils import Matrix, Vector
from tn_blisko import tor_lamanej, uklad
from meble_czesci import RAD, bryla, front, kotwa, leb, listwa, macierz, plyta, prost, rura_zw, szyba, walec, zaokr_rogi

TOWARY = ((0.80, 0.10, 0.06), (0.95, 0.50, 0.06), (0.10, 0.45, 0.62), (0.16, 0.52, 0.20), (0.86, 0.80, 0.66), (0.52, 0.12, 0.42))
MATERIALY = {
    'czerwien': ('meble', (0.62, 0.050, 0.030), None, (0.0, 0.0, 0.0)),
    'ekran': ('szklo', (0.010, 0.012, 0.015), None, (0.0, 0.0, 0.0)),
    # treść ekranu i podświetlone półki: rola światła z małą mocą, nocą nie zlewa się w plamę, w dzień widać barwę
    'ekran-pole': ('swiatlo', (0.055, 0.30, 0.38), None, (0.09, 0.26, 1.0)), 'ekran-linia': ('swiatlo', (0.62, 0.93, 1.00), None, (0.20, 0.30, 1.0)),
    'ekran-punkt': ('swiatlo', (1.0, 0.46, 0.08), None, (0.34, 0.45, 1.0)), 'swietlowka': ('swiatlo', (1.0, 0.93, 0.82), None, (0.62, 0.55, 0.6)),
    'polka-tlo': ('swiatlo', (0.86, 0.80, 0.70), None, (0.085, 0.30, 1.0)), 'polka-bok': ('swiatlo', (0.60, 0.56, 0.50), None, (0.050, 0.22, 1.0)),
    'polka-daleka': ('swiatlo', (0.30, 0.28, 0.25), None, (0.16, 0.22, 1.0)),      # cały regał w jednej barwie: półki, cień między nimi i tył
    **{'towar-%d' % k: ('swiatlo', b, None, (0.11, 0.40, 1.0)) for k, b in enumerate(TOWARY)},
}


def rama_z_otworem(S, zewn, wewn, z, gl, mat, mat_w=None, b=0.003):
    """Płyta w układzie ściany (`front`) z otworem: oba obrysy mają tyle samo punktów. Lico na `z`, boki zewnętrzne w dół do 0, wnęka do `gl`."""
    n = len(zewn)
    S.grupa()
    for i in range(n):
        j = (i + 1) % n
        a, c, d, e = (Vector((*p, z)) for p in (zewn[i], zewn[j], wewn[j], wewn[i]))
        S.f([a, c, d, e], mat, nor=(0, 0, 1))
        k = Vector((zewn[j][1] - zewn[i][1], zewn[i][0] - zewn[j][0], 0)).normalized()
        S.f([(*zewn[i], 0), (*zewn[j], 0), (*zewn[j], z), (*zewn[i], z)], mat, nor=k)
        k = Vector((wewn[i][1] - wewn[j][1], wewn[j][0] - wewn[i][0], 0)).normalized()
        S.f([(*wewn[j], gl), (*wewn[i], gl), (*wewn[i], z), (*wewn[j], z)], mat_w or mat, nor=k)


def pas(S, P, w, z, mat):
    """Linia o szerokości `w` po łamanej w układzie ściany, na wysokości `z` nad nią."""
    for a, b in zip(P, P[1:]):
        a, b = Vector((*a, z)), Vector((*b, z))
        t = (b - a).normalized()
        q = Vector((-t.y, t.x, 0)) * w / 2
        a, b = a - t * w * 0.35, b + t * w * 0.35
        S.f([a - q, b - q, b + q, a + q], mat, nor=(0, 0, 1))


def krazek(S, x, y, r, z, mat, n=20, r0=0.0):
    """Koło albo pierścień leżący na ścianie."""
    K = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n)]
    if not r0:
        S.f([(x + r * a, y + r * b, z) for a, b in K], mat, nor=(0, 0, 1))
        return
    for (a, b), (c, d) in zip(K, K[1:] + K[:1]):
        S.f([(x + r * a, y + r * b, z), (x + r * c, y + r * d, z), (x + r0 * c, y + r0 * d, z), (x + r0 * a, y + r0 * b, z)], mat, nor=(0, 0, 1))


def prostokat(S, x0, x1, y0, y1, z, mat, r=0.0):
    S.f([(*p, z) for p in prost(x0, x1, y0, y1, r, 3)], mat, nor=(0, 0, 1))


# ------------------------------------------------------------------------------------------------ automat
def automat(S, poziom, wariant):
    """Automat 1,2 × 0,72 × 2 m: jasny korpus, grafitowy front, za szybą pięć podświetlonych półek, obok ekran z czytnikiem, na dole klapa."""
    W, G, H = 1.20, 0.72, 2.00
    X0, X1, Z0, Z1 = -0.535, 0.245, 0.42, 1.885             # otwór szyby
    POLKI = [0.445 + 0.288 * k for k in range(5)]
    rnd = random.Random(5)
    if poziom == 2:
        S.box(-W / 2, W / 2, -G / 2, G / 2, 0.0, H, 'lakier', b=0)
        with macierz(S, front(-G / 2 - 0.004)):
            prostokat(S, -0.57, 0.57, 0.08, 1.96, 0.0, 'rama')
            prostokat(S, X0, X1, Z0, Z1, 0.004, 'polka-daleka')
            for k, z in enumerate(POLKI):
                for i in range(3):
                    prostokat(S, X0 + 0.04 + 0.25 * i, X0 + 0.22 + 0.25 * i, z, z + 0.155, 0.008, 'towar-%d' % ((k * 2 + i) % 6))
            prostokat(S, 0.32, 0.53, 1.29, 1.62, 0.008, 'ekran-pole')
        return []
    d = poziom == 0
    n = 5 if d else 2
    # korpus: boki i tył jednym łukowatym pasem, front zostaje otwarty
    O = [(0.60, -0.33), (0.60, G / 2), (-0.60, G / 2), (-0.60, -0.33)]
    r = 0.05
    ob = [O[0]] + [(0.60 - r + r * math.cos(a), G / 2 - r + r * math.sin(a)) for a in (math.pi / 2 * k / n for k in range(n + 1))] + [(-0.60 + r - r * math.sin(a), G / 2 - r + r * math.cos(a)) for a in (math.pi / 2 * k / n for k in range(n + 1))] + [O[3]]
    S.zamiec(tor_lamanej(ob, 0, False), [(0.0, 0.07), (0.0, H - 0.03)], 'lakier', b=0, kat=50)
    bryla(S, prost(-0.565, 0.565, -0.31, 0.32), [(0.0, 0.0), (0.0, 0.075)], 'wneka-cien')
    plyta(S, prost(-0.60, 0.60, -G / 2, G / 2, 0.05, n), H - 0.03, H, 'lakier', 0.006 if d else 0)
    with macierz(S, front(-0.33)):
        m = 5 if d else 2
        zew, wew = zaokr_rogi([(-0.60, 0.07), (0.60, 0.07), (0.60, H - 0.03), (-0.60, H - 0.03)], 0.028, m), zaokr_rogi([(X0, Z0), (X1, Z0), (X1, Z1), (X0, Z1)], 0.022, m)
        rama_z_otworem(S, zew, wew, 0.030, -0.004, 'rama')
        # komora z półkami: pięć ścian patrzących do środka, świeci tył i dwie świetlówki przy szybie
        g = -0.40
        S.grupa()
        S.f([(X0, Z0, g), (X1, Z0, g), (X1, Z1, g), (X0, Z1, g)], 'polka-tlo', nor=(0, 0, 1))
        for P, nn in (([(X0, Z0, 0), (X0, Z0, g), (X0, Z1, g), (X0, Z1, 0)], (1, 0, 0)), ([(X1, Z0, 0), (X1, Z1, 0), (X1, Z1, g), (X1, Z0, g)], (-1, 0, 0)), ([(X0, Z0, 0), (X1, Z0, 0), (X1, Z0, g), (X0, Z0, g)], (0, 1, 0)), ([(X0, Z1, 0), (X0, Z1, g), (X1, Z1, g), (X1, Z1, 0)], (0, -1, 0))):
            S.f(P, 'polka-bok', nor=nn)
        for x, zn in ((X0 + 0.007, 1), (X1 - 0.007, -1)):
            S.f([(x, Z0 + 0.03, -0.012), (x + zn * 0.012, Z0 + 0.03, -0.024), (x + zn * 0.012, Z1 - 0.03, -0.024), (x, Z1 - 0.03, -0.012)], 'swietlowka', nor=(zn * 0.7, 0, 0.7))
        for k, z in enumerate(POLKI):
            S.f([(X0, z - 0.010, -0.055), (X1, z - 0.010, -0.055), (X1, z, -0.055), (X0, z, -0.055)], 'stal', nor=(0, 0, 1))
            S.f([(X0, z, -0.055), (X1, z, -0.055), (X1, z, g), (X0, z, g)], 'stal', nor=(0, 1, 0))
            S.f([(X0, z - 0.010, g), (X1, z - 0.010, g), (X1, z - 0.010, -0.055), (X0, z - 0.010, -0.055)], 'polka-bok', nor=(0, -1, 0))
            if d:                                             # listwa cenowa: cienka linia światła
                prostokat(S, X0 + 0.012, X1 - 0.012, z - 0.0075, z - 0.0035, -0.0545, 'ekran-linia')
        S.f([(X0 - 0.004, Z0 - 0.004, 0.006), (X1 + 0.004, Z0 - 0.004, 0.006), (X1 + 0.004, Z1 + 0.004, 0.006), (X0 - 0.004, Z1 + 0.004, 0.006)], 'szyba', uv=True, nor=(0, 0, 1))
        # kolumna z ekranem i czytnikiem
        plyta(S, prost(0.318, 0.532, 1.285, 1.625, 0.012 if d else 0, 4), 0.030, 0.034, 'ekran', 0.0012 if d else 0)
        for i in range(3):
            for j in range(4 if d else 2):
                q = 0.066 if d else 0.132
                x, z = 0.330 + 0.0655 * i, 1.300 + (q + 0.004) * j
                prostokat(S, x, x + 0.0595, z, z + q - 0.006, 0.0346, 'ekran-punkt' if (i, j) == (1, 1) else 'ekran-pole', 0.006 if d else 0)
        if d:
            pas(S, [(0.333, 1.597), (0.440, 1.597)], 0.007, 0.0346, 'ekran-linia')
            krazek(S, 0.510, 1.597, 0.008, 0.0346, 'ekran-linia', 12)
            plyta(S, prost(0.365, 0.485, 1.090, 1.210, 0.020, 5), 0.030, 0.038, 'lakier', 0.002)
            krazek(S, 0.425, 1.150, 0.034, 0.0384, 'ekran-linia', 24, 0.0305)
            for k in range(3):                               # znak płatności zbliżeniowej: trzy łuki
                rr = 0.010 + 0.0065 * k
                pas(S, [(0.418 + rr * math.cos(a), 1.150 + rr * math.sin(a)) for a in (-0.7 + 0.35 * i for i in range(5))], 0.0022, 0.0384, 'ekran-linia')
            plyta(S, prost(0.370, 0.480, 1.010, 1.048, 0.006, 3), 0.030, 0.036, 'stal', 0.0012)
            prostokat(S, 0.386, 0.464, 1.0265, 1.0315, 0.0364, 'wneka-cien')
            S.f([(0.2585, Z0, 0.0304), (0.2645, Z0, 0.0304), (0.2645, Z1, 0.0304), (0.2585, Z1, 0.0304)], 'zloto-ciche', nor=(0, 0, 1))
            for k in range(7):                               # kratka chłodzenia
                q = 0.150 + 0.0245 * k
                prostokat(S, 0.300, 0.550, q, q + 0.011, 0.0304, 'wneka-cien', 0.004)
            for x in (-0.575, 0.575):                        # wkręty frontu
                for z in (0.115, H - 0.075):
                    with uklad(S, (x, z, 0.030), 0):
                        walec(S, [(0.0065, 0), (0.0065, 0.0012), (0.0045, 0.0018), (0.0, 0.0018)], 10, 'stal', kat=30)
        else:
            prostokat(S, 0.365, 0.485, 1.090, 1.210, 0.031, 'lakier')
            prostokat(S, 0.300, 0.550, 0.150, 0.310, 0.031, 'wneka-cien')
        # klapa wydawania
        prostokat(S, -0.430, 0.140, 0.135, 0.345, 0.0305, 'wneka-cien', 0.012 if d else 0)
        plyta(S, prost(-0.420, 0.130, 0.143, 0.318, 0.010 if d else 0, 3), 0.031, 0.040, 'stal', 0.002 if d else 0)
        if d:
            plyta(S, prost(-0.240, -0.050, 0.292, 0.306, 0.005, 2), 0.040, 0.050, 'rama', 0.0015)
    # towar: butelki, puszki i torebki stoją w rzędach, dwa zbiory barw na półkę, więc z ulicy widać pasy, z bliska sztuki
    for k, z in enumerate(POLKI):
        rodzaj = ('butelka', 'butelka', 'puszka', 'torba', 'paczka')[k]
        ile = {'butelka': 7, 'puszka': 8, 'torba': 5, 'paczka': 6}[rodzaj]
        krok = (X1 - X0 - 0.05) / ile
        for i in range(ile):
            x, mat = X0 + 0.025 + krok * (i + 0.5), 'towar-%d' % ((k * 2 + (i * 3) // ile) % 6)
            y = -0.33 + 0.055 + 0.075
            if not d:
                h = {'butelka': 0.215, 'puszka': 0.118, 'torba': 0.17, 'paczka': 0.10}[rodzaj]
                w = {'butelka': 0.030, 'puszka': 0.032, 'torba': 0.052, 'paczka': 0.050}[rodzaj]
                S.f([(x - w, y - 0.02, z), (x + w, y - 0.02, z), (x + w, y - 0.02, z + h), (x - w, y - 0.02, z + h)], mat, nor=(0, -1, 0))
                continue
            if rodzaj == 'butelka':
                q = rnd.uniform(0.95, 1.04)
                walec(S, [(0.0305, z), (0.0305, z + 0.128 * q), (0.0125, z + 0.178 * q), (0.0125, z + 0.200 * q)], 8, mat, x, y, kat=60)
                walec(S, [(0.0145, z + 0.198 * q), (0.0145, z + 0.216 * q), (0.0, z + 0.216 * q)], 8, 'lakier', x, y, kat=20)
                walec(S, [(0.0310, z + 0.045), (0.0310, z + 0.095)], 8, 'towar-4' if mat != 'towar-4' else 'towar-2', x, y, kat=20)
            elif rodzaj == 'puszka':
                walec(S, [(0.0275, z), (0.0325, z + 0.007), (0.0325, z + 0.106), (0.0265, z + 0.115)], 10, mat, x, y, kat=30)
                walec(S, [(0.0265, z + 0.115), (0.0245, z + 0.112), (0.0, z + 0.112)], 10, 'stal', x, y, kat=20)
            elif rodzaj == 'torba':                          # poduszka zgrzana u góry i u dołu
                S.grupa()
                K = [(0.050, 0.004, 0.0), (0.055, 0.020, 0.045), (0.055, 0.022, 0.110), (0.052, 0.004, 0.165), (0.052, 0.004, 0.178)]
                for (w0, g0, h0), (w1, g1, h1) in zip(K, K[1:]):
                    for zn in (-1, 1):
                        N = [Vector((0.25 * s, zn, 0)) for s in (-1, 1, 1, -1)]
                        S.f([(x - w0, y + zn * g0, z + h0), (x + w0, y + zn * g0, z + h0), (x + w1, y + zn * g1, z + h1), (x - w1, y + zn * g1, z + h1)], mat, nor=N)
                S.f([(x - 0.030, y - 0.0232, z + 0.062), (x + 0.030, y - 0.0232, z + 0.062), (x + 0.030, y - 0.0232, z + 0.100), (x - 0.030, y - 0.0232, z + 0.100)], 'towar-4' if mat != 'towar-4' else 'towar-0', nor=(0, -1, 0))
            else:
                for q in range(2):                           # dwie warstwy pudełek, górna lekko przesunięta
                    dx = 0.006 * q
                    S.box(x - 0.050 + dx, x + 0.050 + dx, y - 0.032, y + 0.03, z + 0.052 * q, z + 0.050 + 0.052 * q, mat if q == 0 else 'towar-%d' % ((k * 2 + i) % 6), b=0)
    return []


# ------------------------------------------------------------------------------------------------ totem z mapą
def tablica(S, poziom, wariant):
    """Totem 2,87 m: biały monolit na grafitowym cokole, z obu stron ciemne szkło z mapą dzielnicy i punktem „tu jesteś”."""
    W, G = 1.00, 0.115
    strony = (Matrix.Identity(4), Matrix.Rotation(math.pi, 4, 'Z'))
    # ulice mapy w metrach ekranu (środek na 0, 0); ten sam rysunek na każdym poziomie, z bliska dochodzą drobne
    GLOWNE = [[(-0.40, -0.42), (-0.12, -0.30), (0.10, 0.02), (0.40, 0.14)], [(-0.22, 0.62), (-0.14, 0.10), (-0.12, -0.30), (-0.02, -0.66)], [(-0.40, 0.26), (-0.14, 0.24), (0.16, 0.36), (0.40, 0.34)]]
    DROBNE = [[(0.10, 0.02), (0.20, -0.30), (0.40, -0.36)], [(0.20, -0.30), (0.08, -0.64)], [(0.16, 0.36), (0.10, 0.02)], [(0.16, 0.36), (0.22, 0.62)], [(-0.40, -0.08), (-0.13, -0.05)], [(-0.34, 0.62), (-0.33, 0.25)], [(-0.30, -0.38), (-0.34, -0.66)], [(0.28, 0.35), (0.31, 0.11)]]
    KWARTALY = [(-0.375, -0.185, -0.035, 0.20), (0.02, 0.17, 0.10, 0.27), (0.23, 0.385, -0.24, 0.03), (-0.09, 0.03, -0.62, -0.36), (-0.375, -0.20, 0.32, 0.56)]
    if poziom == 2:
        S.box(-0.47, 0.47, -0.08, 0.08, 0.0, 0.14, 'rama', b=0)
        S.box(-W / 2, W / 2, -G / 2, G / 2, 0.14, 2.87, 'lakier', b=0)
        for M in strony:
            with macierz(S, M @ front(-G / 2)):
                prostokat(S, -0.43, 0.43, 1.00, 2.72, 0.004, 'ekran')
                for P in GLOWNE:
                    pas(S, [(x, 1.90 + y) for x, y in (P[0], P[-1])], 0.030, 0.008, 'ekran-linia')
                prostokat(S, -0.05, 0.07, 1.84, 1.96, 0.010, 'ekran-punkt')
        return []
    d = poziom == 0
    if d:
        plyta(S, prost(-0.52, 0.52, -0.17, 0.17, 0.03, 4), 0.0, 0.014, 'rama', 0.002)
        for x in (-0.44, 0.44):
            for y in (-0.125, 0.125):
                kotwa(S, x, y, 0.014)
    bryla(S, prost(-0.47, 0.47, -0.080, 0.080, 0.022 if d else 0, 4), [(0.0, 0.0 if not d else 0.014), (0.0, 0.140)], 'rama')
    O = prost(-W / 2, W / 2, -G / 2, G / 2, 0.034, 6 if d else 2)
    bryla(S, O, [(-0.006, 0.140), (0.0, 0.146), (0.0, 2.832), (-0.008, 2.856), (-0.026, 2.870)] if d else [(0.0, 0.140), (0.0, 2.840), (-0.024, 2.870)], 'lakier', gora='lakier', kat=60)
    bryla(S, O, [(0.0, 0.790), (0.0018, 0.7912), (0.0018, 0.8018), (0.0, 0.803)] if d else [(0.002, 0.788), (0.002, 0.804)], 'zloto-ciche', kat=20)
    for M in strony:
        with macierz(S, M @ front(-G / 2)):
            plyta(S, prost(-0.43, 0.43, 1.00, 2.72, 0.030 if d else 0, 6), 0.0, 0.006, 'ekran', 0.002 if d else 0)
            for k, (x0, x1, y0, y1) in enumerate(KWARTALY):
                prostokat(S, x0, x1, 1.90 + y0, 1.90 + y1, 0.0066, 'ekran-pole', 0.02 if d else 0)
            for P in GLOWNE:
                pas(S, [(x, 1.90 + y) for x, y in P], 0.017, 0.0070, 'ekran-linia')
            if not d:
                prostokat(S, -0.035, 0.055, 1.845, 1.935, 0.010, 'ekran-punkt')
                continue
            for P in DROBNE:
                pas(S, [(x, 1.90 + y) for x, y in P], 0.007, 0.0068, 'ekran-linia')
            krazek(S, 0.010, 1.890, 0.026, 0.0078, 'ekran-punkt', 20)      # tu jesteś
            krazek(S, 0.010, 1.890, 0.056, 0.0078, 'ekran-punkt', 28, 0.047)
            # górny pas: róża wiatrów i cztery ikony usług, bez liter
            krazek(S, -0.350, 2.635, 0.040, 0.0070, 'ekran-linia', 28, 0.0355)
            S.f([(-0.350, 2.668, 0.0074), (-0.366, 2.622, 0.0074), (-0.350, 2.632, 0.0074)], 'ekran-punkt', nor=(0, 0, 1))
            S.f([(-0.350, 2.668, 0.0074), (-0.350, 2.632, 0.0074), (-0.334, 2.622, 0.0074)], 'ekran-linia', nor=(0, 0, 1))
            for k in range(4):
                x = 0.050 + 0.105 * k
                prostokat(S, x - 0.040, x + 0.040, 2.595, 2.675, 0.0066, 'ekran-pole', 0.014)
                if k == 0:                                   # przystanek
                    prostokat(S, x - 0.020, x + 0.020, 2.618, 2.652, 0.0070, 'ekran-linia', 0.008)
                    prostokat(S, x - 0.014, x + 0.014, 2.634, 2.646, 0.0074, 'ekran-pole', 0.003)
                elif k == 1:                                 # pomoc
                    prostokat(S, x - 0.007, x + 0.007, 2.613, 2.657, 0.0070, 'ekran-linia')
                    prostokat(S, x - 0.022, x + 0.022, 2.628, 2.642, 0.0071, 'ekran-linia')
                elif k == 2:                                 # park
                    krazek(S, x, 2.643, 0.017, 0.0070, 'ekran-linia', 14)
                    prostokat(S, x - 0.003, x + 0.003, 2.612, 2.632, 0.0070, 'ekran-linia')
                else:                                        # kierunek
                    pas(S, [(x - 0.018, 2.635), (x + 0.010, 2.635)], 0.007, 0.0070, 'ekran-linia')
                    S.f([(x + 0.006, 2.619, 0.0070), (x + 0.024, 2.635, 0.0070), (x + 0.006, 2.651, 0.0070)], 'ekran-linia', nor=(0, 0, 1))
            for k in range(5):                               # dolny pas: czas do pięciu przystanków
                prostokat(S, -0.385, -0.385 + (0.74, 0.58, 0.44, 0.31, 0.16)[k], 1.060 + 0.030 * k, 1.074 + 0.030 * k, 0.0068, 'ekran-pole' if k else 'ekran-linia', 0.006)
            # przycisk pomocy ze świetlnym pierścieniem na białej części
            with uklad(S, (0.0, 0.900, 0.0), 0):
                walec(S, [(0.031, 0.0), (0.031, 0.006), (0.028, 0.008), (0.022, 0.008)], 24, 'stal', kat=30)
                walec(S, [(0.021, 0.0085), (0.018, 0.0115), (0.0, 0.0120)], 20, 'stal', kat=40)
            krazek(S, 0.0, 0.900, 0.0225, 0.0084, 'ekran-linia', 24, 0.0205)
    return []


# ------------------------------------------------------------------------------------------------ barierka
def barierka(S, poziom, wariant):
    """Barierka 2 m: dwa płaskie słupki, między nimi szyba, na wierzchu drewniana poręcz jak w ławkach."""
    X = 0.80
    if poziom == 2:
        for x in (-X, X):
            S.box(x - 0.025, x + 0.025, -0.010, 0.010, 0.0, 1.03, 'rama', bez='G', b=0)
        S.box(-1.0, 1.0, -0.030, 0.030, 1.03, 1.07, 'drewno-1', dol='drewno-1', b=0)
        szyba(S, (X - 0.04, 0, 0), (-X + 0.04, 0, 0), 0.13, 0.93, (0, 1, 0), False)
        return []
    d = poziom == 0
    for x in (-X, X):
        if d:
            plyta(S, prost(x - 0.070, x + 0.070, -0.055, 0.055, 0.012, 3), 0.0, 0.010, 'rama', 0.0015)
            for q in (-1, 1):
                kotwa(S, x + q * 0.046, 0.0, 0.010)
            # słupek zwęża się ku górze: obrys w płaszczyźnie barierki, 12 mm grubości
            with macierz(S, front(-0.006)):
                plyta(S, zaokr_rogi([(x - 0.031, 0.010), (x + 0.031, 0.010), (x + 0.021, 1.022), (x - 0.021, 1.022)], 0.004, 2), 0.0, 0.0001, 'rama', 0)
            with macierz(S, front(-0.006)):
                O = [(x - 0.031, 0.010), (x + 0.031, 0.010), (x + 0.021, 1.022), (x - 0.021, 1.022)]
                S.grupa()
                for (a, b), (c, e) in zip(O[1:2] + O[3:4], O[2:3] + O[0:1]):
                    nn = Vector((e - b, a - c, 0)).normalized()
                    S.f([(a, b, 0), (c, e, 0), (c, e, -0.012), (a, b, -0.012)], 'rama', nor=nn)
                S.f([(*p, -0.012) for p in reversed(O)], 'rama', nor=(0, 0, -1))
            plyta(S, prost(x - 0.045, x + 0.045, -0.020, 0.020, 0.006, 2), 1.020, 1.026, 'rama', 0.001)
        else:
            S.box(x - 0.026, x + 0.026, -0.006, 0.006, 0.0, 1.024, 'rama', bez='G', b=0)
    listwa(S, 0.0, 1.068, 0.0, 2.00, 0.062, 0.042, 'drewno-1', 4 if d else 0, 0.016)
    if d:
        for x in (-0.9985, 0.9985):                          # stalowe czoła poręczy
            with uklad(S, (x, 0, 1.047), os=(math.copysign(1, x), 0, 0)):
                walec(S, [(0.0135, 0.0), (0.0135, 0.0030), (0.0110, 0.0042), (0.0, 0.0042)], 14, 'stal', kat=30)
    szyba(S, (X - 0.045, 0, 0), (-X + 0.045, 0, 0), 0.13, 0.93, (0, 1, 0), d, (0.80,))
    return []


# ------------------------------------------------------------------------------------------------ hydrant
def hydrant(S, poziom, wariant):
    """Hydrant 0,96 m: biała kolumna na kołnierzu, czerwona głowica z kluczem na szczycie i trzy zaślepione króćce."""
    if poziom == 2:
        walec(S, [(0.155, 0.0), (0.155, 0.06), (0.105, 0.06), (0.105, 0.62)], 6, 'lakier', maty={0: 'rama', 1: 'rama'}, kat=20)
        walec(S, [(0.128, 0.62), (0.120, 0.77), (0.046, 0.885), (0.0, 0.905)], 6, 'czerwien', kat=60)
        S.box(-0.200, 0.200, -0.046, 0.046, 0.435, 0.525, 'czerwien', dol='czerwien', b=0)
        return []
    d = poziom == 0
    n = 26 if d else 10
    if d:
        walec(S, [(0.170, 0.0), (0.170, 0.018), (0.167, 0.021), (0.118, 0.021), (0.112, 0.030), (0.112, 0.062)], n, 'rama', kat=30)
        for k in range(8):
            a = (22.5 + 45 * k) * RAD
            leb(S, 0.143 * math.cos(a), 0.143 * math.sin(a), 0.021, 0.0115, 0.010, 'stal', 6)
            leb(S, 0.133 * math.cos(a + 0.39), 0.133 * math.sin(a + 0.39), 0.094, 0.0085, 0.008, 'stal', 6)
        walec(S, [(0.112, 0.062), (0.152, 0.064), (0.153, 0.066), (0.153, 0.092), (0.151, 0.094), (0.110, 0.095)], n, 'rama', kat=30)
        walec(S, [(0.1085, 0.095), (0.1050, 0.108), (0.1050, 0.592), (0.1085, 0.602)], n, 'lakier', kat=50)
        walec(S, [(0.1062, 0.566), (0.1080, 0.5668), (0.1080, 0.5752), (0.1062, 0.576)], n, 'zloto-ciche', kat=20)
        walec(S, [(0.1085, 0.602), (0.1310, 0.604), (0.1325, 0.606), (0.1325, 0.632), (0.1310, 0.634), (0.1230, 0.635)], n, 'czerwien', kat=30)
        walec(S, [(0.1230, 0.635), (0.1230, 0.700), (0.1180, 0.760), (0.1030, 0.815), (0.0760, 0.858), (0.0480, 0.880), (0.0440, 0.884), (0.0440, 0.902), (0.0420, 0.904), (0.0, 0.904)], n, 'czerwien', kat=40)
        walec(S, [(0.0240, 0.904), (0.0205, 0.948), (0.0185, 0.950), (0.0, 0.950)], 5, 'stal', kat=20)
        for k in range(6):                                   # żebra głowicy
            a = (30 + 60 * k) * RAD
            with uklad(S, (0, 0, 0), 30 + 60 * k):
                P = [(0.1215, 0.640), (0.1330, 0.650), (0.1330, 0.700), (0.1270, 0.765), (0.1100, 0.822), (0.0800, 0.868), (0.0700, 0.862)]
                for zn in (-1, 1):
                    S.f([(x, zn * 0.0045, z) for x, z in P], 'czerwien', nor=(0, zn, 0))
                for (x0, z0), (x1, z1) in zip(P[1:-1], P[2:]):
                    S.f([(x0, -0.0045, z0), (x0, 0.0045, z0), (x1, 0.0045, z1), (x1, -0.0045, z1)], 'czerwien', nor=(z1 - z0, 0, x0 - x1))
    else:
        walec(S, [(0.165, 0.0), (0.165, 0.022), (0.112, 0.022), (0.112, 0.062), (0.153, 0.064), (0.153, 0.094), (0.105, 0.096), (0.105, 0.60)], n, 'lakier', maty={k: 'rama' for k in range(6)}, kat=30)
        walec(S, [(0.1325, 0.600), (0.1325, 0.634), (0.1230, 0.640), (0.1180, 0.760), (0.0760, 0.858), (0.0440, 0.884), (0.0440, 0.904), (0.0, 0.904)], n, 'czerwien', kat=40)
        walec(S, [(0.022, 0.904), (0.019, 0.950), (0.0, 0.950)], 5, 'stal', kat=20)
    # króćce: duży do przodu, dwa mniejsze na boki, każdy z czerwoną zaślepką i nakrętką
    for kat, r, dl, z in ((-90, 0.062, 0.095, 0.430), (0, 0.046, 0.090, 0.480), (180, 0.046, 0.090, 0.480)):
        a = kat * RAD
        os_ = Vector((math.cos(a), math.sin(a), 0))
        with uklad(S, os_ * 0.095 + Vector((0, 0, z)), os=os_):
            m = 20 if d else 8
            if d:
                walec(S, [(r + 0.016, 0.0), (r + 0.004, 0.014), (r, 0.020), (r, dl - 0.034)], m, 'lakier', kat=50)
                walec(S, [(r, dl - 0.034), (r + 0.010, dl - 0.033), (r + 0.011, dl - 0.031), (r + 0.011, dl - 0.012), (r + 0.007, dl - 0.004), (0.020, dl), (0.0, dl)], m, 'czerwien', kat=35)
                walec(S, [(0.0165, dl), (0.0150, dl + 0.021), (0.0130, dl + 0.023), (0.0, dl + 0.023)], 5, 'stal', kat=20)
                for k in range(4):                           # uchwyty klucza na obwodzie zaślepki
                    b = (45 + 90 * k) * RAD
                    with uklad(S, (0, 0, 0), 45 + 90 * k):
                        S.box(r + 0.008, r + 0.021, -0.006, 0.006, dl - 0.029, dl - 0.014, 'czerwien', dol='czerwien', b=0.0015)
            else:
                walec(S, [(r + 0.010, 0.0), (r, 0.015), (r, dl - 0.034), (r + 0.011, dl - 0.033), (r + 0.009, dl - 0.004), (0.0, dl)], m, 'czerwien', maty={0: 'lakier', 1: 'lakier'}, kat=35)
    if d:                                                    # linki, na których wiszą zaślepki
        for zn in (-1, 1):
            p0, p1 = Vector((zn * 0.165, -0.050, 0.472)), Vector((zn * 0.060, -0.090, 0.560))
            P = [p0 + (p1 - p0) * t + Vector((0, 0, -0.070 * 4 * t * (1 - t))) for t in (k / 8 for k in range(9))]
            S.rura([tuple(p) for p in P], 0.0032, n=5, mat='stal')
    return []


# ------------------------------------------------------------------------------------------------ lampa parkowa z pierścieniem
def latarnia_halo(S, poziom, wariant):
    """Lampa parkowa 4,25 m: smukły słup, wokół niego świetlny pierścień zawieszony na trzech linkach."""
    R, zp = 0.56, 3.600
    sw = [dict(p=[0.0, 0.0, zp], kierunek=[0, 0, -1], kat=150, zasieg=12.0, barwa=[1.0, 0.80, 0.56], moc=0.3)]
    if poziom == 2:
        walec(S, [(0.062, 0.0), (0.020, 4.22), (0.0, 4.25)], 4, 'lakier', faza=math.pi / 4, kat=20)
        walec(S, [(R + 0.038, zp), (R + 0.038, zp + 0.05), (R - 0.038, zp + 0.05), (R - 0.038, zp)], 10, 'rama', kat=20)
        walec(S, [(R - 0.038, zp), (R + 0.038, zp)], 10, 'klosz', kat=20)
        return sw
    d = poziom == 0
    n = 20 if d else 8
    if d:
        walec(S, [(0.155, 0.0), (0.155, 0.012), (0.152, 0.015), (0.062, 0.015)], 32, 'rama', kat=20)
        for k in range(4):
            a = (45 + 90 * k) * RAD
            kotwa(S, 0.118 * math.cos(a), 0.118 * math.sin(a), 0.015)
        walec(S, [(0.070, 0.015), (0.0640, 0.024), (0.0600, 0.900), (0.0585, 0.912), (0.0500, 0.922)], n, 'rama', kat=48)
        walec(S, [(0.0470, 0.922), (0.0520, 0.9228), (0.0520, 0.9312), (0.0470, 0.932)], n, 'zloto-ciche', kat=20)
        walec(S, [(0.0465, 0.932), (0.0400, 2.40), (0.0310, zp + 0.10), (0.0300, zp + 0.16)], n, 'lakier', kat=50)
        walec(S, [(0.0300, zp + 0.16), (0.0360, zp + 0.162), (0.0360, zp + 0.200), (0.0300, zp + 0.202)], n, 'rama', kat=20)
        walec(S, [(0.0290, zp + 0.202), (0.0180, 4.200), (0.0120, 4.236), (0.0, 4.250)], n, 'lakier', kat=50)
        m = 56
        # pierścień: aluminiowy profil z cofniętym, mlecznym kloszem od spodu i cienką linią światła w górę
        walec(S, [(R - 0.030, zp + 0.004), (R - 0.038, zp), (R - 0.0405, zp + 0.003), (R - 0.0405, zp + 0.044), (R - 0.034, zp + 0.052), (R + 0.034, zp + 0.052), (R + 0.0405, zp + 0.044), (R + 0.0405, zp + 0.003), (R + 0.038, zp), (R + 0.030, zp + 0.004)][::-1], m, 'rama', kat=35)
        walec(S, [(R - 0.030, zp + 0.004), (R - 0.022, zp - 0.001), (R + 0.022, zp - 0.001), (R + 0.030, zp + 0.004)], m, 'klosz-led', kat=70)
        walec(S, [(R + 0.0409, zp + 0.020), (R + 0.0409, zp + 0.027)], m, 'zloto-ciche', kat=20)
    else:
        walec(S, [(0.150, 0.0), (0.150, 0.014), (0.064, 0.016), (0.060, 0.91), (0.047, 0.925)], n, 'rama', kat=30)
        walec(S, [(0.047, 0.925), (0.030, zp + 0.16), (0.012, 4.236), (0.0, 4.250)], n, 'lakier', kat=50)
        walec(S, [(R + 0.040, zp), (R + 0.040, zp + 0.050), (R - 0.040, zp + 0.050), (R - 0.040, zp)], 20, 'rama', kat=20)
        walec(S, [(R - 0.040, zp), (R + 0.040, zp)], 20, 'klosz-led', kat=20)
    for k in range(3):
        a = (30 + 120 * k) * RAD
        c, s = math.cos(a), math.sin(a)
        S.rura([(0.024 * c, 0.024 * s, 4.150), (R * c, R * s, zp + 0.052)], 0.0042, n=6 if d else 3, mat='stal')
        if d:                                                # zacisk linki na pierścieniu i wspornik, który trzyma pierścień w osi
            walec(S, [(0.0120, zp + 0.052), (0.0120, zp + 0.066), (0.0070, zp + 0.074), (0.0, zp + 0.074)], 12, 'stal', R * c, R * s, kat=30)
            with uklad(S, (0, 0, zp + 0.178), 30 + 120 * k):
                S.box(0.030, 0.052, -0.007, 0.007, -0.006, 0.006, 'stal', dol='stal', b=0.001)
    return sw


MODELE = [
    ('automat', 'automat', 1, automat, 'automat z napojami, 1,2 × 0,72 × 2 m'),
    ('tablica', 'tablica', 1, tablica, 'totem z mapą dzielnicy z obu stron, 2,9 m'),
    ('barierka', 'barierka', 1, barierka, 'szklana barierka z drewnianą poręczą, 2 m'),
    ('hydrant', 'hydrant', 1, hydrant, 'hydrant z trzema króćcami'),
    ('latarnia-halo', 'latarnia_halo', 1, latarnia_halo, 'lampa parkowa z pierścieniem światła, 4,25 m'),
]
