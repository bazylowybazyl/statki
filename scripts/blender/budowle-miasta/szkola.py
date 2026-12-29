# -*- coding: utf-8 -*-
"""SZKOŁA miasta Terra Nova (budowla osobna, działka 104 × 78 m, `tn-bo-szkola`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/szkola.py -- <katalog oddania>

Z góry budynek jest otwartą książką: dwa wygięte dachy to strony, rzędy świetlików to linijki tekstu (nocą świecą), a złota wstążka
zakładki schodzi do wejścia. Obok bieżnia z boiskiem, plac zabaw z huśtawkami i karuzelą, obserwatorium z obracającą się kopułą,
a przed nim ruchomy model układu planet i wielka szachownica.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix  # noqa: E402
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V, krzywa  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402
from tn_roboty import czlowiek  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('22', 'szkola', 'Szkoła', (104.0, 78.0), 25.0, (12000, 2400))
GX, Y0, Y1, DL = -9.0, 4.0, 31.0, 30.0                      # grzbiet książki, front i tył ścian, długość strony
STRONA = [(0.0, 7.0), (0.05, 9.0), (0.14, 11.2), (0.30, 12.3), (0.50, 11.9), (0.75, 10.6), (1.0, 9.4)]     # wysokość dachu wzdłuż strony
BX, BY, BL, BR = 24.6, -17.4, 11.6, 13.4                    # bieżnia: środek, pół prostej, promień zewnętrzny
OX, OY, RO = 40.2, 25.6, 6.8                                # obserwatorium
PX, PY = -33.0, -18.6                                       # plac zabaw
UX, UY = 41.2, 9.4                                          # model układu planet
SX, SY = 28.2, 9.4                                          # szachownica
WJAZD = (-13.4, -4.6)
los = lambda k: math.fmod(abs(math.sin((k + 0.53) * 57.31) * 43758.5453), 1.0)
hz = lambda u: krzywa(STRONA, u)


# ------------------------------------------------------------------------------------------------ książka
def strona(S, lod, s):
    """Jedna strona: `s` −1 lewa, 1 prawa."""
    n = 5 if lod else 14
    us = [i / n for i in range(n + 1)] if lod else [0.0, 0.03, 0.07, 0.13, 0.20, 0.28, 0.37, 0.46, 0.55, 0.64, 0.73, 0.82, 0.91, 0.96, 1.0]
    us = E.gesciej(us)
    n = len(us) - 1

    def hd(u):                                              # wysokość na łamanej dachu, nie na gładkim łuku
        i = min(n - 1, max(0, next((k for k in range(n) if u <= us[k + 1]), n - 1)))
        t = (u - us[i]) / (us[i + 1] - us[i])
        return hz(us[i]) * (1 - t) + hz(us[i + 1]) * t

    def kawalki(u0, u1, m, l):
        """Podział pasa na tafle: z bliska równy, z daleka po jednej na odcinek łamanej, żeby tafla nie weszła pod załamanie dachu."""
        if lod:
            return [(a + 0.008, b - 0.008) for a, b in ((max(u0, us[i]), min(u1, us[i + 1])) for i in range(n)) if b - a > 0.05]
        return [(u0 + (u1 - u0) * (i + l) / m, u0 + (u1 - u0) * (i + 1 - l) / m) for i in range(m)]

    x = lambda u, d=0.0: GX + s * (0.7 + u * (DL + 0.9 - d))
    kr = lambda y, dz, d=0.0: [V(x(u, d), y, hz(u) + dz) for u in us]
    odwr = (lambda P: P) if s > 0 else (lambda P: [list(reversed(q)) for q in P])
    # dach z kartkami: trzy cienkie warstwy, każda trochę krótsza
    for k in range(1 if lod else 3):
        zg, zd, d, w = -0.42 * k, -0.42 * k - 0.24, 0.55 * k, 1.5 - 0.5 * k
        a, b = Y0 - w, Y1 + w
        S.loft(odwr([kr(a, zg, d), kr(b, zg, d)]), 'lakier', zamk=False)
        S.loft(odwr([kr(b, zd, d), kr(a, zd, d)]), 'okladzina-2', zamk=False)
        m = 'zloto' if k == 1 else 'lakier'
        S.loft(odwr([kr(a, zd, d), kr(a, zg, d)]), m, zamk=False, gl=False)
        S.loft(odwr([kr(b, zg, d), kr(b, zd, d)]), m, zamk=False, gl=False)
        q = [V(x(1, d), a, hz(1) + zd), V(x(1, d), b, hz(1) + zd), V(x(1, d), b, hz(1) + zg), V(x(1, d), a, hz(1) + zg)]
        S.f(q if s > 0 else list(reversed(q)), m)
    # ściany: szczyty pod łukiem dachu i bok
    for y, k in ((Y0, -1), (Y1, 1)):
        P = [V(x(0), y, ZP), V(GX + s * DL, y, ZP)] + [V(min(max(x(u), GX - DL), GX + DL), y, hz(u) - 1.0) for u in reversed(us)]
        S.grupa()
        S.f(P if s * k < 0 else list(reversed(P)), 'lakier')
    xb = GX + s * DL
    q = [V(xb, Y0, ZP), V(xb, Y1, ZP), V(xb, Y1, hz(1) - 0.9), V(xb, Y0, hz(1) - 0.9)]
    S.grupa()
    S.f(q if s > 0 else list(reversed(q)), 'okladzina')
    ile = 1 if lod else 9
    for p in range(2):
        z0, z1 = 1.2 + p * 3.9, 3.6 + p * 3.9
        a, b = GX + s * 3.4, GX + s * (DL - 1.0)
        E.okna(S, lod, *(((min(a, b), Y0), (max(a, b), Y0))), z0, z1, ile)
        E.okna(S, lod, *(((max(a, b), Y1), (min(a, b), Y1))), z0, z1, ile)
        E.okna(S, lod, *(((xb, Y0 + 1.4), (xb, Y1 - 1.4)) if s > 0 else ((xb, Y1 - 1.4), (xb, Y0 + 1.4))), z0, z1, 1 if lod else 7)
    if lod:
        for i in range(5):
            xs = GX + s * (4.0 + i * (DL - 4.6) / 4)
            S.belka(V(xs, Y0 - 0.95, ZP), V(xs, Y0 - 0.95, hd(abs(xs - GX) / DL) - 0.9), 0.42, 0.42, 'lakier')
    else:
        for y, k in ((Y0, -1), (Y1, 1)):                    # białe słupy pod okapem, złota linia stropu
            for i in range(5):
                xs = GX + s * (4.0 + i * (DL - 4.6) / 4)
                S.belka(V(xs, y + k * 0.95, ZP), V(xs, y + k * 0.95, hz(abs(xs - GX) / DL) - 1.1), 0.42, 0.42, 'lakier')
            a, b = sorted((GX + s * 2.0, xb))
            S.skrzynka(a, b, *sorted((y, y + k * 0.1)), 4.35, 4.52, 'zloto', boki=dict(E=None, W=None))
        S.skrzynka(*sorted((GX + s * 0.8, xb)), Y0 - 0.12, Y1 + 0.12, ZP, ZP + 0.4, 'rama', gora='brak')
    # linijki tekstu: świetliki po łuku dachu; na prawej stronie u góry ilustracja z paneli
    wiersze = 8
    for w in range(wiersze):
        y = Y1 - 2.2 - w * (Y1 - Y0 - 4.6) / (wiersze - 1)
        if s > 0 and w < 4:
            continue
        kon = (0.93, 0.93, 0.90, 0.93, 0.62, 0.93, 0.91, 0.70)[w]
        if s < 0:                                           # lewa strona: tekst zaczyna się od zewnątrz
            u0, u1 = 0.13 if kon > 0.8 else 0.93 - (kon - 0.13), 0.93
        else:
            u0, u1 = 0.13, kon
        for a, b in kawalki(u0, u1, max(4, round((u1 - u0) * 12)), 0.04):
            e = 0.22 if lod else 0.14
            q = [V(x(a), y - 0.62, hd(a) + e), V(x(b), y - 0.62, hd(b) + e), V(x(b), y + 0.62, hd(b) + e), V(x(a), y + 0.62, hd(a) + e)]
            S.tafla(q if s > 0 else [q[1], q[0], q[3], q[2]], 'szklo-hali')
    if s > 0:
        for a, b in kawalki(0.16, 0.92, 7, 0.03):
            for j in range(1 if lod else 3):
                c, d = Y1 - 14.4 + 12.8 * (j + 0.03) / (1 if lod else 3), Y1 - 14.4 + 12.8 * (j + 0.97) / (1 if lod else 3)
                e = 0.24 if lod else 0.16
                S.tafla([V(x(a), c, hd(a) + e), V(x(b), c, hd(b) + e), V(x(b), d, hd(b) + e), V(x(a), d, hd(a) + e)], 'solar')


def grzbiet(S, lod):
    """Środek książki: szklany pasaż między stronami, wejście i złota wstążka zakładki."""
    a, b = Y0 - 1.5, Y1 + 1.5
    for i in range(1 if lod else 9):
        c, d = [a + (b - a) * (i + u) / (1 if lod else 9) for u in (0.03, 0.97)]
        S.tafla([V(GX - 0.7, c, 6.9), V(GX + 0.7, c, 6.9), V(GX + 0.7, d, 6.9), V(GX - 0.7, d, 6.9)], 'szklo-hali')
    for y, k in ((Y0, -1), (Y1, 1)):
        q = [V(GX - 0.75, y, ZP), V(GX + 0.75, y, ZP), V(GX + 0.75, y, 6.9), V(GX - 0.75, y, 6.9)]
        S.grupa()
        S.f(q if k < 0 else [q[1], q[0], q[3], q[2]], 'lakier')
    E.portal(S, B, lod, T(GX, Y0 - 1.6), glebia=1.7, w=2.6, zg=3.4)
    # wstążka: z grzbietu nad wejściem w dół, na końcu wycięta w jaskółczy ogon
    n = 5 if lod else E.gesto(12)
    pr = [(Y0 + 6.0, 7.5), (Y0 + 1.0, 7.7), (Y0 - 3.0, 7.2), (Y0 - 7.0, 5.7), (Y0 - 11.0, 5.0), (Y0 - 15.0, 5.1)]
    kr = lambda t: krzywa([(-y, z) for y, z in pr], -t)
    ys = [pr[0][0] + (pr[-1][0] - pr[0][0]) * i / n for i in range(n + 1)]
    w = 1.9
    S.loft([[V(GX + w, y, kr(y) + 0.12), V(GX - w, y, kr(y) + 0.12)] for y in ys], 'zloto', zamk=False)
    S.loft([[V(GX - w, y, kr(y)), V(GX + w, y, kr(y))] for y in ys], 'lakier-2', zamk=False)
    for s in (-1, 1):
        S.loft([[V(GX + s * w, y, kr(y) + 0.12 * (s < 0)), V(GX + s * w, y, kr(y) + 0.12 * (s > 0))] for y in ys], 'zloto', zamk=False, gl=False)
        y, z = ys[-1], kr(ys[-1])
        q = [V(GX, y, z + 0.12), V(GX + s * w, y, z + 0.12), V(GX + s * w, y - 2.6, z + 0.3)]
        S.grupa()
        S.f(list(reversed(q)) if s > 0 else q, 'zloto')
        q = [p - V(0, 0, 0.12) for p in q]
        S.f(q if s > 0 else list(reversed(q)), 'lakier-2')
        for yy in (Y0 - 7.4, Y0 - 14.2):
            S.belka(V(GX + s * 1.6, yy, ZP), V(GX + s * 1.6, yy, kr(yy)), 0.3, 0.3, 'lakier')
    if not lod:
        for i in range(3):
            y = Y0 - 5.0 - i * 3.9
            S.skrzynka(GX - 0.9, GX + 0.9, y - 0.16, y + 0.16, kr(y) - 0.18, kr(y) - 0.05, 'lampa', spod='lampa')


# ------------------------------------------------------------------------------------------------ obserwatorium
def obserwatorium(S, lod):
    M = T(OX, OY)
    n = 12 if lod else 28
    S.M = M
    for a0, a1, k in ((-160, 160, 12 if lod else 24), (160, 200, 2 if lod else 3)):      # mur łamie się tam, gdzie tafle: inaczej wychodzi przed nie w środku
        S.toczona([(RO + 0.12, ZP), (RO + 0.12, ZP + 0.4)], k, 'rama', a0=a0, a1=a1)
        S.toczona([(RO, ZP + 0.4), (RO, 7.4), (RO + 0.35, 7.7), (RO + 0.35, 8.05), (RO - 0.4, 8.05)], k, 'lakier', a0=a0, a1=a1, maty=['lakier', 'lakier', 'zloto', 'lakier'])
    S.M = None
    E.tafle_kolo(S, RO + 0.1, 4.3, 6.3, 12 if lod or S.poziom < 0 else 24, 'okno', M, luz=0.08, a0=-160, a1=160)
    if not lod:
        for k in range(12):
            a0, a1 = [-160 + 320 * (k + u) / 12 for u in (0.05, 0.95)]
            S.M = M
            S.toczona([(RO + 0.05, 4.1), (RO + 0.05, 6.5)], 2, 'rama', a0=a0, a1=a1, gl=False)
        S.M = None
        E.portal(S, B, 0, M @ T(0, -RO - 0.8), glebia=1.4, w=1.5, zg=2.9, wejscie=None)
    # łącznik do prawej strony książki
    x0, x1 = GX + DL, OX - RO + 0.6
    S.skrzynka(x0, x1, OY - 2.0, OY + 2.0, 3.6, 6.9, 'lakier', gora='dach', spod='okladzina-2', boki=dict(E=None, W=None))
    E.okna(S, lod, (x0 + 0.6, OY - 2.0), (x1 - 0.8, OY - 2.0), 4.4, 6.2, 1 if lod else 4, 'szklo-hali')
    E.okna(S, lod, (x1 - 0.8, OY + 2.0), (x0 + 0.6, OY + 2.0), 4.4, 6.2, 1 if lod else 4, 'szklo-hali')
    for y in (-1.5, 1.5):
        S.belka(V((x0 + x1) / 2, OY + y, ZP), V((x0 + x1) / 2, OY + y, 3.6), 0.4, 0.4, 'lakier')
    # obracająca się kopuła ze szczeliną i teleskopem
    K = Ksztalt()
    K.M = M @ T(0, 0, 8.05)
    R, m = RO - 0.2, 4 if lod else E.gesto(7)
    szer = 13.0
    prof = [(R * math.cos(t * RAD), 0.5 + R * math.sin(t * RAD)) for t in (90 * i / m for i in range(m + 1))]
    K.toczona([(R, 0.0)] + prof, n, 'lakier', a0=szer, a1=360 - szer, maty=['zloto'] + ['lakier'] * m)
    K.toczona(prof, 2, 'rama', a0=-szer, a1=szer)
    for s in (-1, 1):                                       # brzegi szczeliny
        w = [V(r * 1.015 * math.cos(szer * RAD), s * r * math.sin(szer * RAD), z) for r, z in prof[:-1]]
        K.loft([[p, p * 1.0 + V(0.55 * math.cos(math.atan2(p.z, max(p.x, 1e-3))), 0, 0.55 * math.sin(math.atan2(p.z, max(p.x, 1e-3))))] for p in (w if s > 0 else list(reversed(w)))], 'zloto', zamk=False, gl=False)
        K.loft([[p + V(0.55 * math.cos(math.atan2(p.z, max(p.x, 1e-3))), 0, 0.55 * math.sin(math.atan2(p.z, max(p.x, 1e-3)))), p] for p in (w if s > 0 else list(reversed(w)))], 'zloto', zamk=False, gl=False)
    t = V(math.cos(48 * RAD), 0, math.sin(48 * RAD))
    K.os(V(0, 0, 1.0) + t * 3.0, V(0, 0, 1.0) + t * 7.9, 0.85, 0.85, 6 if lod else 12, 'metal', kap1='rama')
    if not lod:
        K.os(V(0, 0, 1.0) + t * 7.3, V(0, 0, 1.0) + t * 8.1, 1.0, 1.0, 12, 'zloto', kap0='zloto', kap1='rama')
    B.dodaj(lod, 'ruch_kopula', K)
    if not lod:
        B.ruch('ruch_kopula', 'obrot', M @ V(0, 0, 8.05), (0, 0, 1), okres=120, cien=True, opis='Kopuła szkolnego obserwatorium obraca się za gwiazdami.')
        B.punkt('M_lampa_ostrz_1', (OX, OY, 8.05 + 0.5 + R))


# ------------------------------------------------------------------------------------------------ sport i zabawa
def owal(r, n):
    return [(BX + BL + r * math.cos(a * RAD), BY + r * math.sin(a * RAD)) for a in (-90 + 180 * i / n for i in range(n + 1))] + \
           [(BX - BL + r * math.cos(a * RAD), BY + r * math.sin(a * RAD)) for a in (90 + 180 * i / n for i in range(n + 1))]


def boisko(S, lod):
    n = 5 if lod else E.gesto(14)
    z = ZP + (0.4 if lod else 0.24)
    ring = lambda r, zz: [V(*p, zz) for p in owal(r, n)]
    S.loft([ring(BR + 0.35, ZP), ring(BR + 0.35, z + 0.06), ring(BR, z + 0.06)], 'lakier', gl=False)
    S.loft([ring(BR, z), ring(BR - 5.0, z)], 'tartan', gl=False)
    S.grupa()
    S.f(ring(BR - 5.0, z), 'boisko-1')
    for sx in (-1, 1):                                      # cztery maszty z reflektorami
        for sy in (-1, 1):
            px, py = BX + sx * (BL + 7.6), BY + sy * (BR + 1.7)
            S.belka(V(px, py, ZP), V(px, py, 11.0), 0.3, 0.3, 'lakier')
            S.M = T(px, py, 11.0) @ Rz(math.degrees(math.atan2(BY - py, BX - px))) @ Matrix.Rotation(28 * RAD, 4, 'Y')
            S.skrzynka(-0.1, 0.28, -1.3, 1.3, -0.45, 0.45, 'rama', spod='rama', boki=dict(E='lampa-cicha'))
            S.M = None
    x0, x1, y0, y1 = BX - 13.6, BX + 13.6, BY - 7.4, BY + 7.4
    if lod:
        for a, b, c, d in ((x0, x1, y0 - 0.12, y0 + 0.12), (x0, x1, y1 - 0.12, y1 + 0.12), (x0 - 0.12, x0 + 0.12, y0, y1), (x1 - 0.12, x1 + 0.12, y0, y1), (BX - 0.12, BX + 0.12, y0, y1)):
            S.f([V(a, c, z + 0.1), V(b, c, z + 0.1), V(b, d, z + 0.1), V(a, d, z + 0.1)], 'boisko-linia')
        return
    for r in (BR - 1.25, BR - 2.5, BR - 3.75, BR - 4.94):   # linie torów
        S.loft([ring(r + 0.06, z + 0.02), ring(r - 0.06, z + 0.02)], 'linia', gl=False)
    for k in range(0, 8, 2):                                # koszenie w pasy
        a, b = x0 + (x1 - x0) * k / 8, x0 + (x1 - x0) * (k + 1) / 8
        S.grupa()
        S.f([V(a, y0, z + 0.015), V(b, y0, z + 0.015), V(b, y1, z + 0.015), V(a, y1, z + 0.015)], 'boisko-2')
    lin = lambda a, b, c, d: S.f([V(a, c, z + 0.04), V(b, c, z + 0.04), V(b, d, z + 0.04), V(a, d, z + 0.04)], 'boisko-linia')
    S.grupa()
    for c in (y0, y1):
        lin(x0, x1, c - 0.07, c + 0.07)
    for a in (x0, BX, x1):
        lin(a - 0.07, a + 0.07, y0, y1)
    S.M = T(BX, BY)
    S.toczona([(2.6, z + 0.04), (2.46, z + 0.04)], 20, 'boisko-linia', gl=False)
    S.M = None
    for a, s in ((x0, -1), (x1, 1)):                        # pola karne i bramki
        lin(*sorted((a, a - s * 3.4)), BY - 3.2 - 0.07, BY - 3.2 + 0.07)
        lin(*sorted((a, a - s * 3.4)), BY + 3.2 - 0.07, BY + 3.2 + 0.07)
        lin(a - s * 3.4 - 0.07, a - s * 3.4 + 0.07, BY - 3.2, BY + 3.2)
        for yy in (-1.8, 1.8):
            S.belka(V(a, BY + yy, z), V(a, BY + yy, z + 1.9), 0.12, 0.12, 'lakier')
            S.belka(V(a, BY + yy, z + 1.9), V(a + s * 1.2, BY + yy, z), 0.08, 0.08, 'lakier')
        S.belka(V(a, BY - 1.86, z + 1.9), V(a, BY + 1.86, z + 1.9), 0.12, 0.12, 'lakier')


def dziecko(S, x, y, kat, nr, z=ZP, sk=0.74, lod=0):
    czlowiek(S, T(x, y, z) @ Rz(kat) @ Matrix.Scale(sk, 4), nr, lod)


def zabawa(S, lod):
    """Plac zabaw: kolorowe koła, karuzela, dwie huśtawki, kopuła do wspinania, piaskownica."""
    kola = ((0.0, 0.0, 6.6, 'guma-1'), (-8.6, 5.4, 5.0, 'guma-2'), (7.6, 6.2, 4.6, 'guma-3'), (-7.4, -7.4, 4.6, 'guma-3'), (8.2, -6.8, 5.2, 'guma-2'))
    for i, (x, y, r, m) in enumerate(kola):
        S.M = T(PX + x, PY + y)
        zk = ZP + 0.27 + (0.06 if lod else 0.012) * i
        S.toczona([(r, ZP + 0.1), (r, zk), (r - 0.2, zk), (0, zk)], 10 if lod else 24, m, maty=['lakier', 'lampa-cicha', m])
    S.M = None
    z = ZP + 0.3
    # karuzela na środku, dzieci siedzą na krzesełkach
    K = Ksztalt()
    K.M = T(PX, PY, z)
    K.toczona([(2.6, 0.25), (2.6, 0.45), (0, 0.45)], 8 if lod else 16, 'guma-3', maty=['zloto', 'guma-3'])
    if not lod:
        K.toczona([(0.28, 0.45), (0.2, 1.5), (0, 1.5)], 8, 'lakier')
        K.toczona([(1.0, 1.35), (1.08, 1.41), (1.0, 1.47), (0.92, 1.41), (1.0, 1.35)], 12, 'zloto')
        for k in range(5):
            dziecko(K, PX + 1.75 * math.cos(k * 72 * RAD), PY + 1.75 * math.sin(k * 72 * RAD), k * 72 + 90, k * 3 + 1, z + 0.45, 0.6)
    B.dodaj(lod, 'ruch_karuzela', K)
    if not lod:
        B.ruch('ruch_karuzela', 'obrot', (PX, PY, z), (0, 0, 1), okres=11, cien=False, opis='Karuzela na szkolnym placu zabaw.')
    # huśtawki
    hx, hy = PX - 8.6, PY + 5.4
    for s in (-1, 1):
        for d in (-1.3, 1.3):
            S.belka(V(hx + s * 2.8, hy + d, z - 0.05), V(hx + s * 2.6, hy, z + 3.0), 0.16, 0.16, 'lakier')
    S.belka(V(hx - 2.9, hy, z + 3.0), V(hx + 2.9, hy, z + 3.0), 0.2, 0.2, 'zloto', kap=True)
    if not lod:
        for k, dx in enumerate((-1.2, 1.2)):
            H = Ksztalt()
            for q in (-0.32, 0.32):
                H.belka(V(hx + dx + q, hy, z + 0.55), V(hx + dx + q, hy, z + 3.0), 0.05, 0.05, 'rama')
            H.skrzynka(hx + dx - 0.38, hx + dx + 0.38, hy - 0.18, hy + 0.18, z + 0.48, z + 0.55, 'guma-2', spod='rama')
            dziecko(H, hx + dx, hy, 0, 5 + k * 2, z + 0.2, 0.62)
            # spoczynek z tyłu, wahnięcie do przodu i z powrotem
            os_, sr = V(1, 0, 0), V(hx + dx, hy, z + 3.0)
            R = T(*sr) @ Matrix.Rotation(-32 * RAD, 4, os_) @ T(*(-sr))
            for v in H.bm.verts:
                v.co = R @ v.co
            B.dodaj(0, 'ruch_hustawka_%d' % (k + 1), H)
            B.ruch('ruch_hustawka_%d' % (k + 1), 'wahadlo', sr, os_, okres=3.0 + 0.35 * k, zakres=64, cien=False, opis='Huśtawka.')
    # kopuła do wspinania i piaskownica
    S.M = T(PX + 8.2, PY - 6.8, z)
    R = 3.1
    if lod:
        for k in range(8):
            a = k * 45 * RAD
            P = [V(R * math.cos(t) * math.cos(a), R * math.cos(t) * math.sin(a), R * 0.92 * math.sin(t)) for t in (0.0, 0.7, 1.4)]
            for i in range(2):
                S.belka(P[i], P[i + 1], 0.2, 0.2, 'zloto' if k % 2 else 'lakier')
    else:
        for k in range(8):
            a, b = k * 45 * RAD, (k + 1) * 45 * RAD
            P = [[V(R * math.cos(t) * math.cos(q), R * math.cos(t) * math.sin(q), R * 0.92 * math.sin(t)) for t in (0.0, 0.55, 1.1)] for q in (a, b)]
            for i in range(2):
                S.belka(P[0][i], P[0][i + 1], 0.12, 0.12, 'zloto' if k % 2 else 'lakier')
                S.belka(P[0][i + 1], P[1][i + 1], 0.12, 0.12, 'lakier')
            S.belka(P[0][2], V(0, 0, R * 0.95), 0.12, 0.12, 'lakier')
        S.M = None
        dziecko(S, PX + 8.2, PY - 6.8, 40, 8, z + 2.85, 0.66)
    S.M = T(PX + 7.6, PY + 6.2, z)
    S.toczona([(2.6, 0.0), (2.6, 0.32), (2.3, 0.32), (2.3, 0.12), (0, 0.16)], 6 if lod else 12, 'lakier', maty=['guma-1', 'guma-1', 'lakier', 'piasek'])
    S.M = None
    # zjeżdżalnia
    zx, zy = PX - 7.4, PY - 7.4
    S.skrzynka(zx - 2.9, zx - 1.3, zy - 0.8, zy + 0.8, z + 2.0, z + 2.2, 'guma-3', spod='rama')
    for dx in (-2.8, -1.4):
        for dy in (-0.7, 0.7):
            S.belka(V(zx + dx, zy + dy, z), V(zx + dx, zy + dy, z + (3.4 if not lod else 2.0)), 0.14, 0.14, 'lakier')
    S.grupa()
    S.f([V(zx - 1.3, zy - 0.55, z + 2.2), V(zx + 2.6, zy - 0.55, z + 0.25), V(zx + 2.6, zy + 0.55, z + 0.25), V(zx - 1.3, zy + 0.55, z + 2.2)], 'zloto')
    if lod:
        return
    S.f([V(zx - 1.3, zy + 0.55, z + 2.05), V(zx + 2.6, zy + 0.55, z + 0.1), V(zx + 2.6, zy - 0.55, z + 0.1), V(zx - 1.3, zy - 0.55, z + 2.05)], 'rama')
    S.skrzynka(zx - 3.1, zx - 1.1, zy - 1.0, zy + 1.0, z + 3.4, z + 3.6, 'guma-1', gora='guma-1', spod='rama')
    for k, (dx, dy) in enumerate(((3.4, 5.0), (4.4, 1.6), (-3.4, -4.6), (5.9, 5.4), (9.1, 7.0), (-4.2, 1.8), (-11.6, -3.6), (2.6, -8.8), (-2.0, 8.4))):
        dziecko(S, PX + dx, PY + dy, 360 * los(k), k * 2 + 3, z if k in (3, 4) else ZP + 0.25)


def dziedziniec(S, lod):
    """Przed obserwatorium: planety krążą na ramionach dookoła złotego Słońca, obok szachownica z pionkami wysokości dziecka."""
    M = T(UX, UY)
    S.M = M
    n = 10 if lod else 28
    S.toczona([(6.0, ZP), (6.0, ZP + 0.3), (5.7, ZP + 0.3), (0, ZP + 0.3)], n, 'rama', maty=['lakier', 'lampa-cicha', 'rama'])
    if not lod:
        for r in (2.3, 3.7, 5.1):
            S.toczona([(r + 0.07, ZP + 0.32), (r - 0.07, ZP + 0.32)], n, 'zloto', gl=False)
    S.toczona([(0.55, ZP + 0.3), (0.22, ZP + 0.9), (0.22, 2.4)], 5 if lod else 8, 'lakier')
    kula = lambda K, r, m, k, w: K.toczona([(0, -r)] + [(r * math.cos(t * RAD), r * math.sin(t * RAD)) for t in (-90 + 180 * i / w for i in range(1, w))] + [(0, r)], k, m)
    S.M = M @ T(0, 0, 3.4)
    kula(S, 1.25, 'zloto', 6 if lod else 14, 4 if lod else 7)
    S.M = None
    for i, (r, q, zr, m, okres, faza) in enumerate(((2.3, 0.34, 2.35, 'guma-2', 21, 40), (3.7, 0.52, 2.1, 'guma-1', 37, 170), (5.1, 0.72, 1.85, 'lakier', 63, 285))):
        K = Ksztalt()
        K.M = M @ Rz(faza)
        K.toczona([(0.36, zr - 0.09), (0.36, zr + 0.09)], 5 if lod else 10, 'zloto', gl=False)
        K.belka(V(0.3, 0, zr), V(r, 0, zr), 0.09, 0.09, 'lakier')
        K.belka(V(r, 0, zr), V(r, 0, 3.4 - q * 0.8), 0.09, 0.09, 'lakier')
        K.M = M @ Rz(faza) @ T(r, 0, 3.4) @ Matrix.Rotation(18 * RAD, 4, 'X')
        kula(K, q, m, 5 if lod else 10, 3 if lod else 6)
        if i == 2 and not lod:                              # planeta z pierścieniem
            K.toczona([(q * 2.0, 0.02), (q * 1.4, 0.02)], 18, 'zloto', gl=False)
            K.toczona([(q * 1.4, -0.03), (q * 2.0, -0.03)], 18, 'zloto', gl=False)
        B.dodaj(lod, 'ruch_planeta_%d' % (i + 1), K)
        if not lod:
            B.ruch('ruch_planeta_%d' % (i + 1), 'obrot', (UX, UY, zr), (0, 0, 1), okres=okres, cien=False, opis='Model układu planet na dziedzińcu szkoły.')
    a, z = 0.92, ZP + (0.2 if lod else 0.12)
    S.skrzynka(SX - 4 * a - 0.35, SX + 4 * a + 0.35, SY - 4 * a - 0.35, SY + 4 * a + 0.35, ZP, z, 'lakier')
    for i in range(8):
        for j in range(8):
            if (i + j) % 2 == 0:
                x, y = SX + (i - 4) * a, SY + (j - 4) * a
                S.f([V(x, y, z + 0.02), V(x + a, y, z + 0.02), V(x + a, y + a, z + 0.02), V(x, y + a, z + 0.02)], 'rama')
    if lod:
        return
    for k, (i, j, h) in enumerate(((0, 0, 1.0), (4, 0, 1.5), (3, 1, 0.8), (4, 3, 0.8), (6, 0, 1.1), (2, 2, 1.0), (7, 7, 1.0), (4, 7, 1.5), (3, 4, 0.8), (5, 5, 1.0), (1, 6, 0.8), (6, 6, 0.8))):
        S.M = T(SX + (i - 3.5) * a, SY + (j - 3.5) * a, z)
        S.toczona([(0.3, 0), (0.3, 0.14), (0.13, 0.3), (0.12, h * 0.62), (0.23, h * 0.78), (0, h)], 7, 'okladzina-2' if k < 6 else 'rama')
    S.M = None
    for k, (x, y, q) in enumerate(((SX - 5.2, SY + 1.0, -90), (SX + 5.0, SY - 1.6, 95), (UX - 3.4, UY - 7.0, 210), (UX + 1.2, UY - 7.6, 175), (UX + 3.0, UY + 7.4, 20), (UX - 6.8, UY + 3.4, -60))):
        dziecko(S, x, y, q, k * 2 + 1)


def reszta(S, lod):
    E.plac(S, B, lod, 104, 78, wjazdy=[WJAZD], oczko=8.7, plamy=[(GX, -6.6, 3.8)], latarnie=[(-15.6, -32.0, 90, 5.0), (-2.4, -25.0, -90, 5.0), (-17.6, -12.0, -90, 4.8), (-0.6, -1.6, 0, 4.8)])
    n = 1 if lod else 3
    # trawniki: wielki po lewej z placem zabaw, za budynkiem, wokół bieżni i przy obserwatorium
    E.trawnik(S, lod, E.obly(-50.3, -17.6, -37.2, 0.6, 3.6, n))
    E.trawnik(S, lod, E.obly(-50.3, -41.4, 3.0, 37.2, 3.0, n))
    E.trawnik(S, lod, E.obly(-38.4, 20.4, 33.8, 37.2, 1.6, n))
    E.trawnik(S, lod, E.obly(-0.8, 50.3, -37.2, 0.4, 3.6, n))
    E.trawnik(S, lod, E.obly(26.0, 50.3, 34.6, 37.2, 1.2, n))
    B.punkt('M_wjazd_1', (GX, -37.4, ZP), (0, -1, 0), szerokosc=8.4, wysokosc=6.0)
    for k, (x, y, q, h) in enumerate(((-47.6, -34.4, 1.6, 1.5), (-47.0, -2.6, 1.7, 1.6), (-20.6, -34.6, 1.4, 1.3), (-46.0, 8.0, 1.6, 1.5), (-45.4, 17.4, 1.3, 1.2), (-46.4, 27.0, 1.7, 1.6), (-44.6, 34.0, 1.3, 1.2), (47.6, -34.6, 1.5, 1.4), (1.8, -34.8, 1.5, 1.4), (47.4, -1.8, 1.4, 1.3), (2.0, -1.6, 1.3, 1.2))):
        E.krzew(S, lod, x, y, q, k)
    if lod:
        return
    for x0, x1 in ((-36.0, -10.4), (-7.6, 18.0)):
        S.skrzynka(x0, x1, 35.3, 36.3, ZP, ZP + 1.1, 'zywoplot', gora='zywoplot-2')
    for y in (-26.0, -20.0, -14.0):                         # ławki przy alei
        S.skrzynka(-16.4, -15.7, y - 1.1, y + 1.1, ZP + 0.42, ZP + 0.56, 'lakier', gora='lakier')
        S.skrzynka(-16.2, -15.9, y - 0.8, y + 0.8, ZP, ZP + 0.42, 'rama', gora='brak')
    for k, (x, y, a) in enumerate(((-10.4, -22.0, 170), (-9.4, -22.8, 190), (-7.6, -17.4, 185), (-12.2, -12.6, 160), (-6.4, -29.0, 175), (-8.6, -11.4, 180))):     # uczniowie idą do szkoły
        dziecko(S, x, y, a, k * 3 + 2, ZP, 0.8 if k % 3 else 0.95)
    for k in range(9):                                      # mecz
        dziecko(S, BX - 11 + 22 * los(k + 5), BY - 6 + 12 * los(k + 31), 360 * los(k + 60), 1 if k % 2 else 2, ZP + 0.14, 0.8)


for lod in (0, 1):
    S = Ksztalt()

    def ksiazka(S, lod):
        strona(S, lod, -1)
        strona(S, lod, 1)

    for fn in (reszta, ksiazka, grzbiet, obserwatorium, boisko, zabawa, dziedziniec):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-14s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    B.dodaj(lod, 'szkola', S)
zapisz(B, OUT)
