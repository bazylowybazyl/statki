# -*- coding: utf-8 -*-
"""Latarnie i meble ulicy Terra Novy: jeden plik gry z trzema poziomami każdego modelu (umowa tn-1 jak budynki).

  blender -b --factory-startup --python scripts/blender/budowle-miasta/meble_ulicy.py -- <katalog> [tylko=latarnia,lawka] [ao=0] [probki=48]

Wynik: `<katalog>/tn-bo-ulica.glb` (węzły `<nazwa>__lod0|1|2`) i `tn-bo-ulica.json` (wymiary, światła, trójkąty). Początek modelu stoi na
chodniku, przód patrzy w −Y (latarnia: wysięgnik nad jezdnię, ławka: strona siedzącego). lod0 — z kilku metrów, lod1 — z drugiej strony
ulicy, lod2 — z kamery gry: kilkadziesiąt trójkątów, bo stoją ich setki.

Wymiary wzięte z prawdziwych ulic, nie z głowy: słup stożkowy 196 → 68 mm, stopa 36 cm na czterech kotwach, drzwiczki serwisowe na
wysokości kolan, głowica LED 66 cm, ławka 45 cm nad ziemią, słupek 90 cm. Milimetry, więc skosy i liczba boków są podane wprost.
"""
import json
import math
import os
import random
import sys
import time
import bpy
import numpy as np
from mathutils import Matrix, Vector
TU = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [TU, os.path.dirname(TU), os.path.join(os.path.dirname(TU), 'miasto-parki')]
import przelicz_ao  # noqa: E402
from zielen_budowli import Zielen  # noqa: E402
from tn_blisko import Blisko, tor_kola, tor_lamanej, uklad  # noqa: E402
from meble_czesci import bryla, front, klapa, kotwa, leb, listwa, luk_xz, macierz, ostrze, plaskownik, plyta, prost, rura_zw, szyba, walec, zaokr_rogi  # noqa: E402
import meble_miejskie  # noqa: E402

RAD = math.pi / 180
ARG = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(ARG[0])
OPC = dict(a.split('=', 1) for a in ARG[1:])
os.makedirs(OUT, exist_ok=True)

# umowa ról z eksportera budowli, bez jego pętli po paczkach
EKSPORTER = os.path.join(os.path.dirname(TU), 'budowle_osobne_tn.py')
_t = open(EKSPORTER, encoding='utf-8').read()
E = {'__file__': EKSPORTER, '__name__': 'eksporter'}
sys.argv = sys.argv[:1] + ['--', OUT, OUT]
exec(compile(_t[:_t.index('foldery = sorted(')], EKSPORTER, 'exec'), E)
E['MAPA'].update({
    # listwy ławek: trzy odcienie jednego drewna, każda listwa z innej deski (`par.x` = 1 mówi materiałowi: słój wzdłuż pierwszej osi UV)
    'drewno-1': ('meble', (0.300, 0.150, 0.066), None, (1.0, 0.0, 0.0)), 'drewno-2': ('meble', (0.345, 0.178, 0.082), None, (1.0, 0.3, 0.0)),
    'drewno-3': ('meble', (0.262, 0.128, 0.055), None, (1.0, 0.7, 0.0)),
    'stal': ('urzadzenia', (0.56, 0.57, 0.58), None, (1.0, 0.0, 0.0)),
    'ziemia': ('meble', (0.050, 0.034, 0.021), None, (0.0, 0.0, 0.0)), 'zeliwo': ('grafit', (0.105, 0.100, 0.096), None, (0.0, 0.0, 0.0)),
    'zeliwo-wytarte': ('urzadzenia', (0.235, 0.225, 0.215), None, (1.0, 0.0, 0.0)),      # wierzchy żeber wypolerowane kołami
    # sygnalizator: zgaszone soczewki to ciemne szkło w barwie, zapalone świecą także w dzień
    **{'soczewka-' + n: ('szklo', b, None, (0.0, 0.0, 0.0)) for n, b in (('czerwona', (0.085, 0.012, 0.010)), ('zolta', (0.095, 0.055, 0.010)), ('zielona', (0.010, 0.075, 0.045)))},
    **{'sygnal-' + n: ('swiatlo', b, None, (m, 0.5, 1.0)) for n, b, m in (('czerwony', (1.0, 0.030, 0.012), 0.80), ('zolty', (1.0, 0.36, 0.02), 0.62), ('zielony', (0.020, 0.80, 0.27), 0.52))},
    'klosz': ('swiatlo', (1.0, 0.80, 0.56), None, (0.80, 0.26, 0.72)), 'klosz-led': ('swiatlo', (1.0, 0.86, 0.66), None, (1.15, 0.36, 0.80)),
})


E['MAPA']['wneka-cien'] = ('grafit', (0.012, 0.013, 0.014), None, (0.0, 0.0, 0.0))
E['MAPA'].update(meble_miejskie.MATERIALY)


# ------------------------------------------------------------------------------------------------ latarnia
SLUP, RAMIE = 0.060, 0.032                                  # promień nad tuleją i przy głowicy
TILT = 4.0                                                   # głowica podniesiona o 4°


def stopa_latarni(S, poziom, a_drzwi):
    if poziom == 0:
        plyta(S, prost(-0.185, 0.185, -0.185, 0.185, 0.045, 3), 0.0, 0.010, 'beton', 0.002)
        plyta(S, prost(-0.16, 0.16, -0.16, 0.16, 0.036, 4), 0.010, 0.028, 'rama', 0.002)
        for x in (-1, 1):
            for y in (-1, 1):
                kotwa(S, x * 0.122, y * 0.122, 0.028)
        # spaw, tuleja, stożek przejścia, złoty pierścień
        walec(S, [(0.098, 0.028), (0.090, 0.034), (0.0855, 0.042), (0.0830, 1.085), (0.0812, 1.093), (0.069, 1.110), (0.0655, 1.112), (0.0655, 1.114)], 26, 'rama', kat=48)
        walec(S, [(SLUP, 1.114), (0.0655, 1.115), (0.0655, 1.124), (SLUP, 1.125)], 24, 'zloto-ciche', kat=20)
        klapa(S, 0.0843, a_drzwi, 0.098, 0.44, 0.84, 0.0045, 'rama')
        for z in (0.475, 0.805):
            q = Vector((math.cos(a_drzwi * RAD), math.sin(a_drzwi * RAD), 0))
            with uklad(S, q * 0.0887 + Vector((0, 0, z)), os=q):
                walec(S, [(0.0125, 0), (0.0125, 0.0018), (0.0095, 0.0028), (0.0075, 0.0028), (0.0068, 0.0004), (0, 0.0004)], 12, 'stal', kat=20)
    elif poziom == 1:
        plyta(S, prost(-0.165, 0.165, -0.165, 0.165), 0.0, 0.026, 'rama', 0)
        walec(S, [(0.086, 0.026), (0.082, 1.09), (0.062, 1.12)], 10, 'rama', kat=30)
    else:
        walec(S, [(0.095, 0.0), (0.088, 1.10), (0.0, 1.10)], 4, 'rama', faza=math.pi / 4, kat=20)


def glowica(S, poziom):
    """Głowica LED w układzie końca ramienia: +X na zewnątrz, oś ramienia na z = 0,022."""
    L = 0.66
    if poziom == 2:
        bryla(S, [(0.0, -0.05), (0.14, -0.14), (L, -0.13), (L, 0.13), (0.14, 0.14), (0.0, 0.05)], [(0, 0), (0, 0.045)], 'rama', gora='rama', kat=20)
        S.f([(0.12, -0.10, 0.0), (0.62, -0.10, 0.0), (0.62, 0.10, 0.0), (0.12, 0.10, 0.0)], 'klosz', nor=(0, 0, -1))
        return
    pol = [(0.0, -0.052), (0.150, -0.146), (L, -0.128), (L, 0.128), (0.150, 0.146), (0.0, 0.052)]
    if poziom == 1:
        t = bryla(S, zaokr_rogi(pol, [0.0, 0.10, 0.07, 0.07, 0.10, 0.0], 2), [(-0.014, 0.0), (0, 0.004), (0, 0.022), (-0.040, 0.046)], 'rama', gora='rama')
        S.pokrywa(t, -0.014, 0.0, 'lakier', False)
        for y in (-0.055, 0.055):
            S.f([(0.16, y - 0.034, -0.006), (0.59, y - 0.034, -0.006), (0.59, y + 0.034, -0.006), (0.16, y + 0.034, -0.006)], 'klosz', nor=(0, 0, -1))
        for y in (-0.06, 0.0, 0.06):
            S.box(0.20, 0.56, y - 0.004, y + 0.004, 0.046, 0.066, 'rama', b=0)
        return
    O = zaokr_rogi(pol, [0.0, 0.12, 0.075, 0.075, 0.12, 0.0], 7)
    t = bryla(S, O, [(-0.016, 0.006), (-0.016, 0.0015), (-0.0145, 0.0), (-0.003, 0.0), (0, 0.003), (0, 0.020), (-0.004, 0.0285), (-0.013, 0.0365), (-0.026, 0.0425), (-0.043, 0.046)], 'rama', gora='rama')
    S.pokrywa(t, -0.016, 0.006, 'lakier', False)
    # dwa klosze z mlecznego szkła, pod nimi rząd soczewek
    for y in (-0.056, 0.056):
        K = zaokr_rogi([(0.165, y - 0.036), (0.595, y - 0.036), (0.595, y + 0.036), (0.165, y + 0.036)], 0.0345, 6)
        bryla(S, K, [(-0.002, 0.0005), (0.0042, 0.0005), (0.0050, 0.0013), (0.0050, 0.006)], 'rama', kat=20)
        k = tor_lamanej(K, 0, True)
        S.zamiec(k, [(-0.022, -0.0095), (-0.010, -0.0080), (-0.002, -0.0030), (0.0, 0.002)], 'klosz', b=0, kat=60)
        S.pokrywa(k, -0.022, -0.0095, 'klosz', False)
        for i in range(8):
            with macierz(S, Matrix.Translation((0.204 + i * 0.0503, y, -0.0095)) @ Matrix.Rotation(math.pi, 4, 'X')):
                walec(S, [(0.0125, 0.0), (0.0085, 0.0030), (0, 0.0036)], 10, 'klosz-led', kat=80)
    # osłona osprzętu przy nasadzie: ciemna pokrywa ze szwem, na dwóch wkrętach
    bryla(S, zaokr_rogi([(0.004, -0.0355), (0.137, -0.1195), (0.137, 0.1195), (0.004, 0.0355)], [0.0, 0.014, 0.014, 0.0], 4), [(-0.0025, -0.0030), (0.0, -0.0008), (0.0, 0.006)], 'rama', dol='rama', kat=20)
    for x, y in ((0.112, 0.078), (0.112, -0.078)):
        with macierz(S, Matrix.Translation((x, y, -0.0030)) @ Matrix.Rotation(math.pi, 4, 'X')):
            leb(S, 0, 0, 0, 0.0065, 0.0035, 'stal', 6)
    for x, y in ((0.622, 0.085), (0.622, -0.085)):
        with macierz(S, Matrix.Translation((x, y, 0.006)) @ Matrix.Rotation(math.pi, 4, 'X')):
            leb(S, 0, 0, 0, 0.0065, 0.004, 'stal', 6)
    # radiator: żebra ze ściętymi końcami
    S.grupa()
    for k in range(10):
        y, x0, x1 = -0.0855 + 0.019 * k, 0.185, 0.575 if 0 < k < 9 else 0.545
        for zn in (-1, 1):
            q = y + zn * 0.0019
            S.f([(x0, q, 0.045), (x1, q, 0.045), (x1 - 0.022, q, 0.069), (x0 + 0.022, q, 0.069)], 'rama', nor=(0, zn, 0))
        for a, b, nn in ((0, 1, (0, 0, 1)), (2, 0, (-0.74, 0, 0.67)), (1, 3, (0.74, 0, 0.67))):
            P = [(x0 + 0.022, 0.069), (x1 - 0.022, 0.069), (x0, 0.045), (x1, 0.045)]
            (xa, za), (xb, zb) = P[a], P[b]
            S.f([(xa, y - 0.0019, za), (xb, y - 0.0019, zb), (xb, y + 0.0019, zb), (xa, y + 0.0019, za)], 'rama', nor=nn)
    # czujnik zmierzchu na grzbiecie, obejma ramienia z dwiema śrubami, złoty pierścień
    walec(S, [(0.034, 0.045), (0.034, 0.055), (0.031, 0.058), (0.027, 0.058)], 18, 'rama', 0.118, 0.0, kat=20)
    walec(S, [(0.027, 0.058), (0.0265, 0.070), (0.021, 0.081), (0.011, 0.087), (0, 0.088)], 18, 'lakier', 0.118, 0.0, kat=60)
    with macierz(S, Matrix.Translation((0, 0, 0.022)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')):
        walec(S, [(RAMIE, -0.062), (0.0385, -0.060), (0.0395, -0.058), (0.0395, 0.040), (0.0300, 0.075)], 20, 'rama', kat=30)
        walec(S, [(RAMIE, -0.0705), (0.0348, -0.0700), (0.0348, -0.0625), (RAMIE, -0.0620)], 20, 'zloto-ciche', kat=20)
    for x in (-0.044, -0.018):
        with macierz(S, Matrix.Translation((x, 0, 0.022 - 0.0390)) @ Matrix.Rotation(math.pi, 4, 'X')):
            leb(S, 0, 0, 0, 0.0085, 0.007, 'stal', 6)


def koniec_ramienia(P):
    """Układ głowicy: początek w końcu krzywej, +X po stycznej podniesionej o TILT."""
    p = Vector(P[-1])
    return Matrix.Translation(p) @ Matrix.Rotation(-TILT * RAD, 4, 'Y') @ Matrix.Translation((0.045, 0, -0.022))


def latarnia(S, poziom, wariant):
    """Słup stożkowy, który sam przechodzi w ramię; wariant 2 — dwa ramiona na obie strony."""
    ile = (20, 8, 2)[poziom]
    n = (18, 8, 4)[poziom]
    sw = []
    with uklad(S, (0, 0, 0), -90):                           # budowana ramieniem w +X, w modelu ramię patrzy w −Y
        stopa_latarni(S, poziom, 180 if wariant == 1 else 90)
        if wariant == 1:
            P = luk_xz(0, 6.55, 1.30, 90 - TILT, ile, 0.22)
            P = [(0, 0, 1.10)] + ([(0, 0, 1.9), (0, 0, 4.2)] if poziom == 0 else []) + P
            rura_zw(S, P, ostrze(P, SLUP, RAMIE), n, 'lakier')
            ramiona = [(P, 0)]
        else:
            g = 6.30
            walec(S, [(SLUP, 1.10), (0.050, g), (0.0, g)] if poziom else [(SLUP, 1.10), (0.0505, g - 0.045)], n, 'lakier', faza=math.pi / 4 if poziom == 2 else 0, kat=20)
            if poziom == 0:
                walec(S, [(0.0505, g - 0.045), (0.0580, g - 0.043), (0.0590, g - 0.040), (0.0590, g + 0.030), (0.0540, g + 0.036), (0.0, g + 0.036)], 20, 'rama', kat=30)
                walec(S, [(0.050, g - 0.055), (0.0545, g - 0.0545), (0.0545, g - 0.0455), (0.050, g - 0.045)], 20, 'zloto-ciche', kat=20)
            P = luk_xz(0.012, g, 1.32, 90 - TILT, ile, 0.20)
            ramiona = [(P, 0), (P, 180)]
        for P, kat in ramiona:
            with macierz(S, Matrix.Rotation(kat * RAD, 4, 'Z')):
                if wariant == 2:
                    rura_zw(S, P, ostrze(P, 0.041, RAMIE), n if poziom else 16, 'lakier')
                M = koniec_ramienia(P)
                with macierz(S, M):
                    glowica(S, poziom)
                q = Matrix.Rotation((kat - 90) * RAD, 4, 'Z') @ M
                sw.append(dict(p=[round(c, 3) for c in q @ Vector((0.38, 0, -0.012))], kierunek=[round(c, 4) for c in (q.to_3x3() @ Vector((0, 0, -1)))], kat=70, zasieg=24.0, barwa=[1.0, 0.80, 0.56], moc=1.0))
    return sw


# ------------------------------------------------------------------------------------------------ niska lampa, słupek
def lampa_niska(S, poziom, wariant):
    """Lampa chodnikowa: biały trzon, świecący pierścień między lamelami, grafitowa czapka."""
    if poziom == 2:
        walec(S, [(0.078, 0.0), (0.072, 0.70)], 5, 'lakier', kat=20)
        walec(S, [(0.056, 0.70), (0.056, 0.84)], 5, 'klosz', kat=20)
        walec(S, [(0.078, 0.84), (0.0, 0.875)], 5, 'rama', kat=20)
    elif poziom == 1:
        walec(S, [(0.084, 0.0), (0.084, 0.03), (0.0735, 0.03), (0.0735, 0.70), (0.055, 0.70)], 10, 'lakier', maty={0: 'rama', 1: 'rama'}, kat=30)
        walec(S, [(0.055, 0.70), (0.055, 0.84)], 10, 'klosz', kat=20)
        for h in (0.733, 0.768, 0.803):
            walec(S, [(0.0685, h - 0.007), (0.0685, h)], 10, 'rama', kat=20)
        walec(S, [(0.055, 0.838), (0.0745, 0.84), (0.0745, 0.862), (0.060, 0.875), (0, 0.878)], 10, 'rama', kat=50)
    else:
        n = 26
        walec(S, [(0.094, 0.0), (0.094, 0.008), (0.092, 0.010), (0.0765, 0.010)], n, 'rama', kat=20)
        for k in range(3):
            leb(S, 0.0855 * math.cos((30 + 120 * k) * RAD), 0.0855 * math.sin((30 + 120 * k) * RAD), 0.010, 0.0062, 0.0045, 'stal', 6)
        walec(S, [(0.0765, 0.010), (0.0765, 0.046), (0.0745, 0.048)], n, 'rama', kat=20)
        walec(S, [(0.0725, 0.048), (0.0725, 0.052), (0.0740, 0.0535), (0.0740, 0.6860), (0.0725, 0.688)], n, 'lakier', kat=50)
        walec(S, [(0.0728, 0.6875), (0.0752, 0.6882), (0.0752, 0.6955), (0.0725, 0.696)], n, 'zloto-ciche', kat=20)
        walec(S, [(0.0740, 0.696), (0.0740, 0.704), (0.0725, 0.7055), (0.052, 0.7055)], n, 'rama', kat=20)
        walec(S, [(0.053, 0.7055), (0.053, 0.838)], n, 'klosz', kat=20)
        for z in (0.736, 0.770, 0.804):                      # lamele kierują światło w dół
            walec(S, [(0.053, z - 0.004), (0.0705, z - 0.0085), (0.0715, z - 0.0065), (0.053, z)], n, 'rama', kat=20)
        for k in range(3):
            a = (90 + 120 * k) * RAD
            with uklad(S, (0.0655 * math.cos(a), 0.0655 * math.sin(a), 0), math.degrees(a)):
                S.box(-0.004, 0.004, -0.0035, 0.0035, 0.7055, 0.838, 'rama', bez='G', b=0)
        walec(S, [(0.050, 0.8365), (0.0725, 0.8365), (0.0740, 0.838), (0.0740, 0.862), (0.0725, 0.8655), (0.066, 0.8695), (0.040, 0.8735), (0.0, 0.8745)], n, 'rama', kat=40)
    return [dict(p=[0.0, 0.0, 0.77], kierunek=[0, 0, -1], kat=170, zasieg=5.0, barwa=[1.0, 0.80, 0.56], moc=0.16)]


def slupek(S, poziom, wariant):
    """Słupek: lekko zwężony trzon, stalowa czapka ścięta na ukos w stronę jezdni, złota linia pod nią."""
    skos = math.tan(14 * RAD)
    R0, R1, H = 0.0610, 0.0520, 0.865

    def sciety(r, z, n, mat, z_d, mat_g=None, b=0.0025):
        """Walec od `z_d` ze ściętym czołem; ścięcie opada ku −Y."""
        K = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
        h = lambda x, y: z + y * skos
        nn = Vector((0, -skos, 1)).normalized()
        S.grupa()
        for i in range(n):
            (a, c), (d, e) = K[i], K[(i + 1) % n]
            na, nb = Vector((a, c, 0)), Vector((d, e, 0))
            S.f([(r * a, r * c, z_d), (r * d, r * e, z_d), (r * d, r * e, h(r * d, r * e) - b), (r * a, r * c, h(r * a, r * c) - b)], mat, nor=[na, nb, nb, na])
            if b:
                q = r - b
                S.f([(r * a, r * c, h(r * a, r * c) - b), (r * d, r * e, h(r * d, r * e) - b), (q * d, q * e, h(q * d, q * e)), (q * a, q * c, h(q * a, q * c))], mat, nor=[na, nb, nn, nn])
        q = r - b
        S.f([(q * a, q * c, h(q * a, q * c)) for a, c in K], mat_g or mat, nor=nn)
    if poziom == 2:
        walec(S, [(0.066, 0.0), (0.056, 0.80)], 5, 'rama', kat=20)
        sciety(0.056, 0.89, 5, 'stal', 0.80, b=0)
    elif poziom == 1:
        walec(S, [(0.080, 0.0), (0.080, 0.012), (R0, 0.012), (R1, 0.815)], 10, 'rama', kat=20)
        sciety(R1, 0.893, 10, 'stal', 0.815, b=0)
    else:
        n = 26
        walec(S, [(0.083, 0.0), (0.083, 0.007), (0.081, 0.009), (0.066, 0.011), (0.0625, 0.014)], n, 'rama', kat=40)
        walec(S, [(R0 + 0.001, 0.014), (R0, 0.030), (R1, 0.806), (R1 - 0.0018, 0.808)], n, 'rama', kat=40)
        walec(S, [(R1 - 0.0018, 0.808), (R1 - 0.0008, 0.8085), (R1 - 0.0008, 0.8145), (R1 - 0.0018, 0.815)], n, 'zloto-ciche', kat=20)
        walec(S, [(R1 - 0.0018, 0.815), (R1, 0.8168), (R1, 0.830)], n, 'stal', kat=30)
        sciety(R1, 0.893, n, 'stal', 0.830, b=0.003)
    return []


# ------------------------------------------------------------------------------------------------ ławka
SIEDZ = [(-0.262 + k * 0.0705, 0.4435 - 0.0036 * k) for k in range(6)]      # środek górnej krawędzi listew siedziska (y, z)
OPARCIE = (0.196, 0.545, 14.0)                              # początek oparcia (y, z) i pochylenie [°]


def lawka(S, poziom, wariant):
    """Ławka 2 m: drewniane listwy na trzech giętych płaskownikach, podłokietniki z tej samej linii co przednie nogi."""
    y0, z0, po = OPARCIE
    t, nn = Vector((math.sin(po * RAD), math.cos(po * RAD))), Vector((-math.cos(po * RAD), math.sin(po * RAD)))      # wzdłuż oparcia, ku siedzącemu
    if poziom == 2:
        S.box(-1.0, 1.0, -0.295, 0.130, 0.405, 0.44, 'drewno-1', dol='drewno-1', b=0)
        a, c = Vector((y0, z0)), Vector((y0, z0)) + t * 0.30
        S.f([(-1, a.x, a.y), (1, a.x, a.y), (1, c.x, c.y), (-1, c.x, c.y)], 'drewno-1', nor=(0, nn.x, nn.y))
        S.f([(-1, a.x + 0.03, a.y), (1, a.x + 0.03, a.y), (1, c.x + 0.03, c.y), (-1, c.x + 0.03, c.y)], 'drewno-1', nor=(0, -nn.x, -nn.y))
        for x in (-0.9, 0.9):
            S.box(x - 0.03, x + 0.03, -0.27, 0.20, 0.0, 0.405, 'rama', bez='G', b=0)
        return []
    d = poziom == 0
    maty = ['drewno-%d' % (1 + (k * 2 + k // 3) % 3) for k in range(10)]
    for k, (y, z) in enumerate(SIEDZ):
        listwa(S, y, z, -3.0 if k else 6.0, 2.0, 0.062, 0.032, maty[k], 2 if d else 0)
    for k in range(4):
        p = Vector((y0, z0)) + t * (0.036 + 0.0755 * k)
        listwa(S, p.x, p.y, 90 + po, 2.0, 0.063, 0.026, maty[6 + k], 2 if d else 0)
    n = 6 if d else 2
    pod = Vector((0.0, -0.036))                               # wspornik pod listwami
    for x in (-0.86, 0.86) + ((0.0,) if d or True else ()):
        bok = abs(x) > 0.1
        w = 0.056
        zs = [Vector(SIEDZ[0]) + pod + Vector((-0.022, 0.0)), Vector(SIEDZ[-1]) + pod + Vector((0.052, 0.0))]
        kon = Vector((y0, z0)) + Vector((-nn.x, -nn.y)) * 0.031 + t * 0.310
        # siedzisko i oparcie: jeden płaskownik
        plaskownik(S, [(zs[0].x, zs[0].y), (y0 + 0.026, zs[1].y - 0.001), (kon.x, kon.y)], x, w, 0.010, 'rama', n, 0.075, 0.0015 if d else 0)
        # końce: noga, podłokietnik i druga noga to jedna pętla, listwy przechodzą przez jej środek
        o = x + (0.058 if x > 0 else -0.058 if x < 0 else 0)
        if bok:
            plaskownik(S, [(-0.290, 0.008), (-0.320, 0.640), (0.146, 0.658), (0.262, 0.008)], o, 0.050, 0.010, 'rama', n, 0.070, 0.0015 if d else 0)
            for yy, zz in ((-0.309, zs[0].y), (0.190, zs[1].y)):      # poprzeczki łączą pętlę ze wspornikiem siedziska
                S.box(min(x, o) - 0.004, max(x, o) + 0.004, yy, yy + 0.040, zz - 0.0145, zz - 0.005, 'rama', dol='rama', b=0)
        else:
            plaskownik(S, [(-0.290, 0.008), (-0.262, zs[0].y - 0.005)], x, w, 0.010, 'rama', 1, 0.0, 0.0015 if d else 0)
            plaskownik(S, [(0.262, 0.008), (0.150, zs[1].y + 0.002)], x, w, 0.010, 'rama', 1, 0.0, 0.0015 if d else 0)
        if d:
            for y, xx in ((-0.290, o), (0.262, o)):
                plyta(S, prost(xx - 0.042, xx + 0.042, y - 0.036, y + 0.036, 0.012, 3), 0.0, 0.008, 'rama', 0.0015)
                for zn in (-1, 1):
                    leb(S, xx + zn * 0.0, y + zn * 0.024, 0.008, 0.0075, 0.005, 'stal', 6)
            # mosiężne wkręty w każdej listwie
            for k, (y, z) in enumerate(SIEDZ):
                with macierz(S, Matrix.Translation((x, y, z)) @ Matrix.Rotation((-3.0 if k else 6.0) * RAD, 4, 'X')):
                    leb(S, 0, 0, -0.0006, 0.0078, 0.0024, 'zloto-ciche', 8, True)
            for k in range(4):
                p = Vector((y0, z0)) + t * (0.036 + 0.0755 * k)
                with macierz(S, Matrix.Translation((x, p.x, p.y)) @ Matrix.Rotation((90 + po) * RAD, 4, 'X')):
                    leb(S, 0, 0, -0.0006, 0.0078, 0.0024, 'zloto-ciche', 8, True)
    return []


# ------------------------------------------------------------------------------------------------ kosz, stojak, donica, szafka
def kosz(S, poziom, wariant):
    """Kosz: pionowe listwy na okrągłym wkładzie, stalowy wieniec, daszek na trzech płaskownikach."""
    if poziom == 2:
        walec(S, [(0.205, 0.02), (0.205, 0.82)], 6, 'drewno-1', kat=20)
        walec(S, [(0.205, 0.94), (0.205, 1.0), (0.0, 1.0)], 6, 'rama', kat=20)
        return []
    n = 34 if poziom == 0 else 10
    if poziom:
        walec(S, [(0.14, 0.0), (0.14, 0.07), (0.205, 0.07), (0.205, 0.10)], n, 'rama', kat=20)
        walec(S, [(0.200, 0.10), (0.200, 0.80)], n, 'drewno-1', kat=20)
        walec(S, [(0.207, 0.80), (0.207, 0.835), (0.165, 0.835)], n, 'rama', kat=20)
        walec(S, [(0.165, 0.70), (0.0, 0.70)][::-1][::-1], n, 'wneka-cien', kat=20)
        walec(S, [(0.0, 0.975), (0.214, 0.975), (0.214, 0.995), (0.0, 1.005)], n, 'rama', kat=20)
        for k in range(3):
            a = (90 + 120 * k) * RAD
            S.belka((0.186 * math.cos(a), 0.186 * math.sin(a), 0.83), (0.186 * math.cos(a), 0.186 * math.sin(a), 0.976), 0.03, 0.03, 'rama', b=0)
        return []
    walec(S, [(0.160, 0.0), (0.160, 0.010), (0.158, 0.012), (0.136, 0.012)], n, 'rama', kat=20)
    for k in range(3):
        leb(S, 0.148 * math.cos((30 + 120 * k) * RAD), 0.148 * math.sin((30 + 120 * k) * RAD), 0.012, 0.0075, 0.005)
    walec(S, [(0.136, 0.012), (0.136, 0.070)], n, 'rama', kat=20)
    walec(S, [(0.136, 0.068), (0.205, 0.068), (0.2075, 0.0705), (0.2075, 0.0985), (0.2055, 0.1005), (0.176, 0.1005)], n, 'rama', kat=20)
    walec(S, [(0.1765, 0.1005), (0.1765, 0.795)], n, 'wneka-cien', kat=20)
    ile = 20
    for k in range(ile):
        a = 2 * math.pi * (k + 0.5) / ile
        q, t = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        S.wyciagnij([(-0.0245, -0.0085), (0.0245, -0.0085), (0.0245, 0.0085), (-0.0245, 0.0085)], q * 0.1920 + Vector((0, 0, 0.1015)), q * 0.1920 + Vector((0, 0, 0.7935)), t, q,
                    'drewno-%d' % (1 + (k * 2 + k // 3) % 3), b=0.0035)
    walec(S, [(0.176, 0.7940), (0.2075, 0.7940), (0.2085, 0.7950), (0.2085, 0.8280), (0.2060, 0.8320), (0.1690, 0.8320), (0.1660, 0.8290), (0.1660, 0.690)], n, 'rama', kat=35)
    walec(S, [(0.2085, 0.8060), (0.2094, 0.8066), (0.2094, 0.8124), (0.2085, 0.8130)], n, 'zloto-ciche', kat=20)
    walec(S, [(0.1662, 0.700), (0.0, 0.700)], n, 'wneka-cien', kat=20)
    for k in range(3):
        a = 90 + 120 * k
        with uklad(S, (0.188 * math.cos(a * RAD), 0.188 * math.sin(a * RAD), 0), a):
            S.box(-0.004, 0.004, -0.020, 0.020, 0.830, 0.977, 'rama', bez='G', b=0)
    walec(S, [(0.150, 0.9760), (0.2120, 0.9760), (0.2150, 0.9790), (0.2150, 0.9900), (0.2120, 0.9940), (0.120, 1.0020), (0.0, 1.0040)], n, 'rama', kat=35)
    walec(S, [(0.0, 0.9762), (0.151, 0.9762)], n, 'rama', kat=20)
    return []


def stojak(S, poziom, wariant):
    """Stojak na rowery: cztery pałąki z giętego płaskownika na wspólnej szynie, rower staje bokiem do ulicy."""
    ile, krok = 4, 0.82
    X = [(k - (ile - 1) / 2) * krok for k in range(ile)]
    if poziom == 2:
        for x in X:
            for zn in (-1, 1):
                S.box(x - 0.025, x + 0.025, zn * 0.35 - 0.012, zn * 0.35 + 0.012, 0.0, 0.79, 'rama', bez='G', b=0)
            S.box(x - 0.025, x + 0.025, -0.362, 0.362, 0.79, 0.81, 'rama', dol=None, b=0)
        return []
    d = poziom == 0
    for x in X:
        plaskownik(S, [(-0.360, 0.008), (-0.330, 0.805), (0.330, 0.805), (0.360, 0.008)], x, 0.052, 0.011, 'rama', 6 if d else 2, 0.13, 0.0018 if d else 0)
        S.box(x - 0.021, x + 0.021, -0.341, 0.341, 0.408, 0.418, 'rama', dol='rama', b=0)
        if d:
            # gumowa listwa na grzbiecie, żeby rama roweru się nie rysowała, i cienka złota obwódka przy jej końcach
            S.wyciagnij(zaokr_rogi([(-0.017, 0.0), (0.017, 0.0), (0.017, 0.007), (-0.017, 0.007)], [0, 0, 0.0055, 0.0055], 2), (x, -0.185, 0.8105), (x, 0.185, 0.8105), (1, 0, 0), (0, 0, 1), 'wneka-cien', kap0='wneka-cien', kap1='wneka-cien', b=0)
            for y in (-0.195, 0.195):
                S.box(x - 0.0265, x + 0.0265, y - 0.004, y + 0.004, 0.8095, 0.8122, 'zloto-ciche', b=0)
            for zn in (-1, 1):
                plyta(S, prost(x - 0.045, x + 0.045, zn * 0.360 - 0.045, zn * 0.360 + 0.045, 0.012, 3), 0.0, 0.008, 'rama', 0.0015)
                for q in (-1, 1):
                    leb(S, x + q * 0.032, zn * 0.360 + zn * 0.026, 0.008, 0.0075, 0.005)
    for y in (-0.300, 0.300):                                # szyny łączące pałąki w jedną całość
        S.box(X[0] - 0.026, X[-1] + 0.026, y - 0.022, y + 0.022, 0.0, 0.007, 'rama', b=0.0012 if d else 0)
    return []


def kepa(S, x, y, z, r, h, ile, ziarno, odcinki=3, szer=0.0085, klosy=0):
    """Kępa trawy ozdobnej: źdźbła wyrastają z koła `r` i pochylają się na boki; każde ma dwie strony z normalną zwróconą ku górze."""
    rnd = random.Random(ziarno)
    S.grupa()

    def zdzblo(a, od, wys, wyg, w, mat, n):
        t, q = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        P = []
        for k in range(n + 1):
            u = k / n
            P.append((Vector((x, y, z)) + t * (od + wyg * u ** 1.9) + Vector((0, 0, wys * (u - 0.26 * (wyg / wys) * u ** 3))), w * (0.75 + 0.6 * u - 1.35 * u * u) if k < n else 0.0))
        for zn in (1, -1):
            nn = (t * 0.55 * zn + Vector((0, 0, 0.85))).normalized()
            o = t * 0.0004 * zn
            for (p0, w0), (p1, w1) in zip(P, P[1:]):
                S.f([p0 - q * w0 / 2 + o, p0 + q * w0 / 2 + o, p1 + q * w1 / 2 + o, p1 - q * w1 / 2 + o][:3 if w1 == 0 else 4] if w1 else [p0 - q * w0 / 2 + o, p0 + q * w0 / 2 + o, p1 + o], mat, nor=tuple(nn))
        return P[-1][0], (P[-1][0] - P[-2][0]).normalized()
    for k in range(ile):
        a = 2 * math.pi * (k * 0.618 + rnd.uniform(-0.06, 0.06))
        dl = rnd.uniform(0.62, 1.0)
        zdzblo(a, r * math.sqrt(rnd.random()), h * dl, h * dl * rnd.uniform(0.16, 0.62), szer * rnd.uniform(0.8, 1.25), 'lisc-%d' % rnd.choice((3, 3, 4, 4, 5)), odcinki)
    for k in range(klosy):                                   # suche kłosy na cienkich łodygach
        a = rnd.uniform(0, 2 * math.pi)
        p, t = zdzblo(a, r * 0.4 * rnd.random(), h * rnd.uniform(1.12, 1.34), h * rnd.uniform(0.18, 0.42), 0.0028, 'trawa-sucha', odcinki)
        u = t.orthogonal().normalized()
        v = t.cross(u)
        for j in range(3):
            c0, c1 = (u * math.cos(b) + v * math.sin(b) for b in (2.094 * j, 2.094 * (j + 1)))
            m, g = p + t * 0.055, p + t * 0.17
            S.f([p - t * 0.01, m + c0 * 0.0095, m + c1 * 0.0095], 'trawa-sucha', nor=[c0 + c1, c0, c1])
            S.f([m + c0 * 0.0095, m + c1 * 0.0095, g], 'trawa-sucha', nor=[c0, c1, c0 + c1])


def donica(S, poziom, wariant):
    """Donica uliczna: jasny kompozyt nad cofniętym cokołem, trawy ozdobne i niskie krzewy. Wariant 2 jest kwadratowy i ma wolny środek na
    drzewo miasta (`drzewo` w JSON-ie): drzewo z kartek strony wygląda lepiej niż cokolwiek z płatków."""
    L, W, H, R = (1.60, 0.60, 0.56, 0.11) if wariant == 1 else (1.36, 1.36, 0.60, 0.16)
    KEPY = ((-0.62, 0.02, 0.62), (-0.24, 0.10, 0.50), (0.16, 0.05, 0.60), (0.60, -0.02, 0.66)) if wariant == 1 else ((-0.45, -0.45, 0.55), (0.46, -0.42, 0.60), (-0.42, 0.46, 0.62), (0.45, 0.45, 0.54))
    KRZEWY = ((-0.42, -0.08, 0.27), (-0.05, -0.09, 0.29), (0.38, 0.04, 0.31)) if wariant == 1 else ((-0.10, -0.46, 0.30), (-0.46, -0.08, 0.29), (0.46, 0.04, 0.31), (0.08, 0.46, 0.31), (0.20, -0.40, 0.24), (-0.22, 0.44, 0.25))
    if poziom == 2:
        bryla(S, prost(-L / 2, L / 2, -W / 2, W / 2), [(-0.04, 0.0), (0.0, H)], 'beton', gora='ziemia', kat=20)
        for k, (x, y, h) in enumerate(KEPY):
            walec(S, [(0.10, H), (0.24, H + h * 0.7), (0.0, H + h * 0.85)], 5, 'lisc-3' if k % 2 else 'lisc-4', x, y, k * 0.7, kat=60)
        return []
    d = poziom == 0
    t = tor_lamanej(prost(-L / 2, L / 2, -W / 2, W / 2, R, 7 if d else 2), 0, True)
    S.zamiec(t, [(-0.085, 0.0), (-0.085, 0.052)], 'rama', b=0)
    S.zamiec(t, ([(-0.085, 0.050), (-0.046, 0.050), (-0.042, 0.054), (-0.003, H - 0.012), (-0.004, H - 0.005), (-0.010, H), (-0.040, H), (-0.045, H - 0.004), (-0.050, H - 0.070)] if d
                 else [(-0.085, 0.050), (-0.044, 0.050), (0.0, H), (-0.045, H), (-0.050, H - 0.07)]), 'beton', b=0, kat=35)
    S.pokrywa(t, -0.050, H - 0.065, 'ziemia')
    zz = H - 0.068
    for k, (x, y, h) in enumerate(KEPY):
        kepa(S, x, y, zz, 0.075, h, 58 if d else 13, 11 + 7 * k + wariant, 3 if d else 2, 0.0095 if d else 0.026, 9 if d else 2)
    Z = Zielen(0 if d else 1)
    for k, (x, y, sk) in enumerate(KRZEWY):
        Z.krzew(x, y, zz - 0.02, 'niski', skala=sk, kat=k * 2.1 + wariant, gestosc=1.0 if d else 0.15)
    S.dodatki = [Z]
    return []


# cztery zestawy barw jak we wzorze gruntu (`RABATA` w `gruntMiasta3D.js`): zewnętrzny krąg, środek
RABATY = (((0.72, 0.05, 0.50), (0.34, 0.10, 0.72)), ((0.10, 0.55, 0.70), (0.82, 0.86, 0.86)), ((0.86, 0.60, 0.05), (0.86, 0.28, 0.04)), ((0.72, 0.05, 0.06), (0.86, 0.36, 0.50)))
for _k, _b in enumerate(RABATY):
    for _i, _c in enumerate(_b):
        E['MAPA']['kwiat-%d%d' % (_k, _i)] = ('meble', _c, None, (0.0, 0.0, 0.0))


def rabata(S, poziom, wariant):
    """Rabata o promieniu 1,6 m (strona skaluje ją w poziomie): kamienny pierścień, zielona obwódka, dwa kręgi kwiatów. Środek o promieniu
    0,28 m jest pusty, bo część rabat otacza drzewo. Pierścień schodzi 0,75 m pod grunt: na zboczu strona podnosi rabatę do wyższego brzegu,
    a z niższej strony widać wtedy murek zamiast talerza w powietrzu."""
    R, m, rnd = 1.60, wariant - 1, random.Random(40 + wariant)
    A, B = 'kwiat-%d0' % m, 'kwiat-%d1' % m
    n = (36, 16, 10)[poziom]

    def kopula(prof, ile, maty):
        S.grupa()
        kat = [2 * math.pi * j / ile for j in range(ile + 1)]
        for k, ((ra, za), (rb, zb)) in enumerate(zip(prof, prof[1:])):
            nz = Vector((zb - za, 0, ra - rb)).normalized()
            for j in range(ile):
                c, q = (Vector((math.cos(t), math.sin(t), 0)) for t in (kat[j], kat[j + 1]))
                P = [c * ra + Vector((0, 0, za)), q * ra + Vector((0, 0, za)), q * rb + Vector((0, 0, zb)), c * rb + Vector((0, 0, zb))]
                N = [tuple(v * nz.x + Vector((0, 0, nz.z))) for v in (c, q, q, c)]
                S.f(P if rb > 0 else P[:3], maty[k], nor=N if rb > 0 else N[:3])
    if poziom == 2:
        walec(S, [(R, -0.75), (R, 0.10), (1.49, 0.10)], n, 'beton', kat=20)
        kopula([(1.49, 0.08), (0.98, 0.26), (0.60, 0.37), (0.0, 0.38)], n, ['lisc-2'] * 3)
        for i in range(30):                                  # duże romby: przy 10 px/m kwiat ma trzy piksele i dalej czyta się jak kwiat
            r, a = math.sqrt(0.30 ** 2 + (1.16 ** 2 - 0.30 ** 2) * (i + 0.5) / 30), i * 2.39996
            g = Vector((r * math.cos(a), r * math.sin(a), 0.40 if r < 0.62 else 0.33))
            u, v = Vector((math.cos(a), math.sin(a), -0.2)) * 0.14, Vector((-math.sin(a), math.cos(a), 0)) * 0.14
            S.f([g - u, g + v, g + u, g - v], B if r < 0.70 else A, nor=(math.cos(a) * 0.3, math.sin(a) * 0.3, 1))
        return []
    d = poziom == 0
    walec(S, [(R, -0.75), (R, 0.086), (1.586, 0.100), (1.502, 0.100), (1.490, 0.088), (1.490, 0.030)] if d else [(R, -0.75), (R, 0.10), (1.49, 0.10), (1.49, 0.03)], n, 'beton', kat=30)
    if d:
        walec(S, [(1.492, 0.045), (0.85, 0.100), (0.0, 0.120)], n // 2, 'ziemia', kat=50)
    else:
        zielen = [(1.492, 0.05), (1.22, 0.22), (0.80, 0.29), (0.62, 0.39), (0.33, 0.41), (0.29, 0.13), (0.0, 0.12)]
        kopula(zielen, 12, ['lisc-2'] * 4 + ['ziemia'] * 2)
    ziem = lambda r: 0.120 - 0.075 * min(1.0, r / 1.49) ** 1.6

    def platek(p, a, dl, sz, mat, wzn, nor=(0, 0, 1), dwie=True):
        """Romb od punktu `p` w kierunku `a`, `wzn` — jak wysoko kończy się nad początkiem."""
        t, q = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        k = p + t * dl + Vector((0, 0, wzn))
        s_ = p + t * dl * 0.55 + Vector((0, 0, wzn * 0.75))
        nn = (Vector(nor) + t * 0.35).normalized()
        S.f([p, s_ + q * sz / 2, k, s_ - q * sz / 2], mat, nor=tuple(nn))
        if dwie:
            o = Vector((0, 0, -0.0006))
            S.f([p + o, s_ - q * sz / 2 + o, k + o, s_ + q * sz / 2 + o], mat, nor=(-nn.x, -nn.y, 0.5))
    # obwódka z niskich kępek
    ile = 30 if d else 14
    for i in range(ile):
        a = 2 * math.pi * (i + rnd.uniform(-0.15, 0.15)) / ile
        p = Vector((1.325 * math.cos(a), 1.325 * math.sin(a), ziem(1.32)))
        S.grupa()
        for k in range(13 if d else 3):
            b = a + k * 2.4 + rnd.uniform(-0.3, 0.3)
            w = rnd.uniform(0.35, 1.0)
            platek(p + Vector((0, 0, 0.02 * (1 - w))), b, (0.10 + 0.075 * w) * (1 if d else 1.5), 0.052 if d else 0.17, 'lisc-%d' % rnd.choice((3, 4, 4, 5)), 0.17 * (1.25 - w), dwie=d)
    # kwiaty: spirala daje równy rozkład bez rzędów
    ile, r0, r1 = (180, 0.30, 1.17) if d else (74, 0.34, 1.15)
    for i in range(ile):
        r = math.sqrt(r0 ** 2 + (r1 ** 2 - r0 ** 2) * (i + 0.5) / ile)
        a = i * 2.39996 + rnd.uniform(-0.12, 0.12)
        srodek = r < 0.70
        h = (0.40 if srodek else 0.27) * rnd.uniform(0.82, 1.15)
        p = Vector((r * math.cos(a), r * math.sin(a), ziem(r)))
        S.grupa()
        kol = B if srodek else A
        if not d:                                            # z drugiej strony ulicy kwiat to jeden jasny romb tuż nad zieloną kopułą, inaczej z boku widać latające płatki
            z = next(za + (zb - za) * (ra - r) / (ra - rb) for (ra, za), (rb, zb) in zip(zielen, zielen[1:]) if ra >= r >= rb)
            g = Vector((p.x, p.y, z + 0.035 + 0.02 * rnd.random()))
            u, v = Vector((math.cos(a), math.sin(a), -0.25)) * 0.095, Vector((-math.sin(a), math.cos(a), 0)) * 0.095
            S.f([g - u, g + v, g + u, g - v], kol, nor=(math.cos(a) * 0.3, math.sin(a) * 0.3, 1))
            continue
        for k in range(3):                                   # liście u nasady zasłaniają ziemię
            platek(p, a + k * 2.1 + rnd.uniform(-0.5, 0.5), rnd.uniform(0.11, 0.17), 0.06, 'lisc-%d' % rnd.choice((2, 3, 3, 4)), h * rnd.uniform(0.35, 0.62), dwie=False)
        g = p + Vector((rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03), h))
        if i % 2 == 0:                                       # łodyga: z boku widać, że kwiat na czymś stoi
            S.f([p + Vector((-0.004, 0, 0)), p + Vector((0.004, 0, 0)), g], 'lisc-3', nor=(0, -0.6, 0.8))
            S.f([p + Vector((0.004, 0, 0)), p + Vector((-0.004, 0, 0)), g], 'lisc-3', nor=(0, 0.6, 0.8))
        rk, np_ = rnd.uniform(0.050, 0.072), 6
        f0, os_ = rnd.uniform(0, 1), Vector((math.cos(a) * 0.25, math.sin(a) * 0.25, 1)).normalized()
        u = os_.orthogonal().normalized()
        v = os_.cross(u)
        K = [g + (u * math.cos(2 * math.pi * (k + f0) / np_) + v * math.sin(2 * math.pi * (k + f0) / np_)) * rk - os_ * 0.012 for k in range(np_)]
        for k in range(np_):                                 # główka: płytki stożek płatków, od spodu widać ją tylko z bliska
            e = (K[k] + K[(k + 1) % np_]) / 2 - g
            S.f([g, K[k], K[(k + 1) % np_]], kol, nor=tuple((os_ + e.normalized() * 0.45).normalized()))
        S.f([q - os_ * 0.004 for q in reversed(K)], 'lisc-4', nor=tuple(-os_))
        S.f([g + os_ * 0.006 + (u * math.cos(2.094 * k) + v * math.sin(2.094 * k)) * rk * 0.30 for k in range(3)], 'kwiat-20' if m != 2 else 'kwiat-11', nor=tuple(os_))
    return []


def szafka(S, poziom, wariant):
    """Szafka elektryczna: betonowy cokół, dwoje drzwi z żaluzjami, okap, klamka z zamkiem i mała lampka stanu."""
    W, D_, H = 1.00, 0.40, 1.28
    if poziom == 2:
        S.box(-W / 2, W / 2, -D_ / 2, D_ / 2, 0.0, H, 'lakier', b=0)
        return []
    d = poziom == 0
    plyta(S, prost(-W / 2 + 0.015, W / 2 - 0.015, -D_ / 2 + 0.015, D_ / 2 - 0.015, 0.02 if d else 0, 3), 0.0, 0.11, 'beton', 0.004 if d else 0)
    O = prost(-W / 2, W / 2, -D_ / 2, D_ / 2, 0.028 if d else 0, 4)
    bryla(S, O, [(0.0, 0.11), (0.0, H - 0.045)], 'lakier')
    bryla(S, O, [(0.0, H - 0.048), (0.016, H - 0.048), (0.018, H - 0.046), (0.018, H - 0.026), (0.012, H - 0.018), (-0.030, H - 0.004), (-0.12, H)] if d else [(0.0, H - 0.048), (0.018, H - 0.048), (0.018, H - 0.026), (-0.12, H)], 'rama', gora='rama', kat=30)
    for zn in (-1, 1):
        x0, x1 = (0.004, W / 2 - 0.020) if zn > 0 else (-W / 2 + 0.020, -0.004)
        with macierz(S, front(-D_ / 2)):
            if d:
                S.f([(x0 - 0.004, 0.139, 0.0008), (x1 + 0.004, 0.139, 0.0008), (x1 + 0.004, H - 0.076, 0.0008), (x0 - 0.004, H - 0.076, 0.0008)], 'wneka-cien', nor=(0, 0, 1))
            plyta(S, prost(x0, x1, 0.143, H - 0.080, 0.008 if d else 0, 2), 0.0, 0.006, 'lakier', 0.0018 if d else 0)
            cx = (x0 + x1) / 2
            for z0 in (0.215, H - 0.235):
                if not d:
                    S.f([(cx - 0.14, z0, 0.0068), (cx + 0.14, z0, 0.0068), (cx + 0.14, z0 + 0.10, 0.0068), (cx - 0.14, z0 + 0.10, 0.0068)], 'rama', nor=(0, 0, 1))
                    continue
                S.f([(cx - 0.150, z0 - 0.008, 0.0066), (cx + 0.150, z0 - 0.008, 0.0066), (cx + 0.150, z0 + 0.110, 0.0066), (cx - 0.150, z0 + 0.110, 0.0066)], 'wneka-cien', nor=(0, 0, 1))
                for k in range(6):                           # żaluzja: blaszka pochylona w dół, wysunięta u dołu
                    q = z0 + 0.0175 * k
                    S.f([(cx - 0.146, q, 0.0155), (cx + 0.146, q, 0.0155), (cx + 0.146, q + 0.0165, 0.0070), (cx - 0.146, q + 0.0165, 0.0070)], 'lakier', nor=(0, 0.45, 0.89))
                    S.f([(cx - 0.146, q, 0.0155), (cx + 0.146, q, 0.0155), (cx + 0.146, q - 0.0012, 0.0066), (cx - 0.146, q - 0.0012, 0.0066)], 'rama', nor=(0, -1, 0))
                    for zb in (-1, 1):
                        S.f([(cx + zb * 0.146, q, 0.0155), (cx + zb * 0.146, q + 0.0165, 0.0070), (cx + zb * 0.146, q, 0.0066)], 'lakier', nor=(zb, 0, 0))
            for h in (0.24, 0.64, 1.04) if d else ():        # zawiasy na zewnętrznym brzegu
                xz = x1 + 0.004 if zn > 0 else x0 - 0.004
                with macierz(S, Matrix.Translation((xz, h, 0.004)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')):
                    walec(S, [(0.0, 0.0), (0.0062, 0.0), (0.0062, 0.055), (0.0, 0.055)], 8, 'stal', kat=20)
    with macierz(S, front(-D_ / 2 - 0.006)):
        if d:
            plyta(S, prost(0.030, 0.062, 0.600, 0.760, 0.014, 4), 0.0, 0.0045, 'rama', 0.0012)
            S.wyciagnij(zaokr_rogi([(-0.0075, 0.0), (0.0075, 0.0), (0.0075, 0.011), (-0.0075, 0.011)], [0, 0, 0.004, 0.004], 2), (0.046, 0.628, 0.0065), (0.046, 0.722, 0.0065), (1, 0, 0), (0, 0, 1), 'stal', kap0='stal', kap1='stal', b=0.001)
            with macierz(S, Matrix.Translation((0.046, 0.742, 0.0045))):
                walec(S, [(0.0085, 0.0), (0.0085, 0.0020), (0.0055, 0.0020), (0.0050, 0.0006), (0.0, 0.0006)], 12, 'stal', kat=20)
            plyta(S, prost(-0.075, -0.030, 1.020, 1.034, 0.0065, 4), 0.0, 0.0030, 'lampa-energii', 0.0008)
        else:
            S.box(0.034, 0.058, 0.61, 0.75, 0.0, 0.014, 'rama', b=0)
    return []


# ------------------------------------------------------------------------------------------------ wiata, sygnalizator, właz
def wiata(S, poziom, wariant):
    """Wiata przystanku 4,5 m: słupy przechodzą łukiem w belki dachu, tylna i boczna szyba, ławka z listew, świetlny pierścień przystanku."""
    L, tyl, przod = 4.50, 0.80, -0.88
    X = (-2.04, -0.68, 0.68, 2.04)
    d = poziom == 0
    pion = Matrix.Translation((0, 0.72, 2.535)) @ Matrix.Rotation(-3.4 * RAD, 4, 'X')      # dach opada ku tyłowi
    # dach: jasna płyta o zaokrąglonych narożach, na niej ogniwa, pod nią dwie linie światła
    O = [(x, y - 0.72) for x, y in prost(-L / 2, L / 2, przod, tyl, 0.20 if poziom < 2 else 0, 7 if d else 2)]
    with macierz(S, pion):
        bryla(S, O, [(-0.030, 0.0), (-0.004, 0.010), (0.0, 0.020), (0.0, 0.050), (-0.006, 0.060), (-0.020, 0.066)] if d else [(0, 0), (0, 0.066)], 'lakier', gora='lakier', dol='lakier', kat=45)
        for k in range(3):
            x0 = -2.02 + 1.36 * k
            if poziom == 2 and k:
                continue
            x1 = 2.02 if poziom == 2 else x0 + 1.32
            S.tafla([(x0, -1.38, 0.0705), (x1, -1.38, 0.0705), (x1, -0.12, 0.0705), (x0, -0.12, 0.0705)], 'solar') if d else S.f([(x0, -1.38, 0.0705), (x1, -1.38, 0.0705), (x1, -0.12, 0.0705), (x0, -0.12, 0.0705)], 'solar', uv=True, nor=(0, 0, 1))
        for y in (-1.30, -0.28) if poziom < 2 else ():
            if d:
                k = zaokr_rogi([(-1.95, y - 0.022), (1.95, y - 0.022), (1.95, y + 0.022), (-1.95, y + 0.022)], 0.0215, 5)
                bryla(S, k, [(-0.002, 0.0), (0.004, 0.0), (0.004, 0.0)][:2] + [(0.004, 0.002)], 'rama', kat=20)
                kk = tor_lamanej(k, 0, True)
                S.zamiec(kk, [(-0.012, -0.0065), (-0.003, -0.0040), (0.0, 0.0005)], 'klosz', b=0, kat=70)
                S.pokrywa(kk, -0.012, -0.0065, 'klosz', False)
            else:
                S.f([(-1.95, y - 0.022, -0.004), (1.95, y - 0.022, -0.004), (1.95, y + 0.022, -0.004), (-1.95, y + 0.022, -0.004)], 'klosz', nor=(0, 0, -1))
    # słupy z belkami: jeden gięty profil
    for x in X if poziom < 2 else (X[0], X[3]):
        if d:
            plaskownik(S, [(0.72, 0.012), (0.72, 2.480), (-0.76, 2.5679)], x, 0.060, 0.090, 'rama', 7, 0.24, 0.004)
            plyta(S, prost(x - 0.080, x + 0.080, 0.62, 0.82, 0.018, 3), 0.0, 0.012, 'rama', 0.002)
            for q in (-1, 1):
                for w in (-1, 1):
                    leb(S, x + q * 0.056, 0.72 + w * 0.075, 0.012, 0.0100, 0.008)
        elif poziom == 1:
            plaskownik(S, [(0.72, 0.0), (0.72, 2.480), (-0.76, 2.5679)], x, 0.060, 0.090, 'rama', 2, 0.24, 0)
        else:
            S.box(x - 0.04, x + 0.04, 0.68, 0.76, 0.0, 2.50, 'rama', bez='G', b=0)
    # szyby: trzy z tyłu między słupami, jedna boczna; na nich dwa mleczne paski na wysokości wzroku
    tafla = lambda a, b, n: szyba(S, a, b, 0.18, 2.32, n, d, (1.02, 1.52))
    if poziom == 2:
        tafla((X[3], 0.72, 0), (X[0], 0.72, 0), (0, 1, 0))
    else:
        for x0, x1 in zip(X, X[1:]):
            tafla((x1 - 0.045, 0.72, 0), (x0 + 0.045, 0.72, 0), (0, 1, 0))
        tafla((X[0], 0.66, 0), (X[0], -0.34, 0), (-1, 0, 0))
        n = 14 if d else 6
        walec(S, [(0.060, 0.0), (0.060, 0.010), (0.021, 0.012), (0.021, 2.545)] if d else [(0.022, 0.0), (0.022, 2.54)], n, 'rama', X[0], -0.365, kat=20)
    # ławka na dwóch wspornikach od słupów
    if poziom == 2:
        S.box(-1.2, 1.2, 0.22, 0.56, 0.42, 0.46, 'drewno-1', dol='drewno-1', b=0)
    else:
        for k in range(4):
            listwa(S, 0.245 + 0.0905 * k, 0.465, 0.0, 2.40, 0.080, 0.032, 'drewno-%d' % (1 + (k * 2) % 3), 2 if d else 0)
        for x in (X[1], X[2]):
            plaskownik(S, [(0.680, 0.395), (0.190, 0.427)], x, 0.050, 0.012, 'rama', 1, 0.0, 0.0015 if d else 0)
            if d:
                for k in range(4):
                    leb(S, x, 0.245 + 0.0905 * k, 0.4645, 0.0080, 0.0024, 'zloto-ciche', 8, True)
    # znak przystanku: turkusowy pierścień na smukłym słupku
    px, py = 2.62, -0.46
    n = (16, 8, 4)[poziom]
    if poziom == 2:
        walec(S, [(0.035, 0.0), (0.03, 2.62)], 4, 'rama', px, py, kat=20)
    else:
        walec(S, [(0.070, 0.0), (0.070, 0.010), (0.034, 0.014), (0.026, 2.60), (0.0, 2.60)] if d else [(0.034, 0.0), (0.026, 2.60)], n, 'rama', px, py, kat=20)
    m = (32, 12, 8)[poziom]
    for zn in (1, -1):
        with macierz(S, Matrix.Translation((px, py, 2.84)) @ Matrix.Rotation(zn * math.pi / 2, 4, 'Y')):
            if d:
                walec(S, [(0.176, 0.0), (0.176, 0.014), (0.180, 0.017)], m, 'rama', kat=20)
                walec(S, [(0.232, 0.017), (0.180, 0.017)], m, 'lampa-energii', kat=20)
                walec(S, [(0.246, 0.0), (0.246, 0.014), (0.243, 0.017), (0.232, 0.017)], m, 'rama', kat=20)
                S.obrot(0, 0, [(0.176, 0.014), (0.176, 0.0)], m, 'rama', b=0, dokladnie=True)
            else:
                walec(S, [(0.246, 0.0), (0.246, 0.017), (0.176, 0.017)], m, 'lampa-energii', kat=20)
                S.obrot(0, 0, [(0.176, 0.017), (0.176, 0.0)], m, 'rama', b=0, dokladnie=True)
    return [dict(p=[0.0, -0.10, 2.52], kierunek=[0, 0, -1], kat=75, zasieg=7.0, barwa=[1.0, 0.80, 0.56], moc=0.30)]


def sygnalizator(S, poziom, wariant):
    """Sygnalizator na słupie: trzy soczewki dla aut (ku +X, skąd nadjeżdżają), dwie dla pieszych (ku −Y, przez jezdnię) i przycisk.
    Wariant to stan świateł: 1 — auta jadą, 2 — piesi idą, 3 — żółte."""
    ZAP = {1: ('zielona', 'czerwona'), 2: ('czerwona', 'zielona'), 3: ('zolta', 'czerwona')}[wariant]
    SW = {'czerwona': 'sygnal-czerwony', 'zolta': 'sygnal-zolty', 'zielona': 'sygnal-zielony'}
    n = (20, 8, 4)[poziom]
    stopa_latarni(S, poziom, 90)
    if poziom == 0:
        walec(S, [(SLUP, 1.110), (0.0500, 3.87), (0.0480, 3.88), (0.0, 3.885)], n, 'rama', kat=30)
    else:
        walec(S, [(0.060, 1.10), (0.050, 3.88), (0.0, 3.88)], n, 'rama', faza=math.pi / 4 if poziom == 2 else 0, kat=20)

    def glowica_s(M, lista, H, ekran, r=0.100):
        """Skrzynka z soczewkami w układzie: Z ku patrzącemu, Y w górę, początek w środku skrzynki na jej tylnej ścianie."""
        w, g = 0.150, 0.125
        with macierz(S, M):
            if ekran and poziom < 2:                         # tło z jasnym obrzeżem: soczewki widać pod słońce
                rr, k = (0.075, 5) if poziom == 0 else (0.0, 1)
                for a, zz, mat in ((0.014, 0.034, 'lakier'), (0.0, 0.037, 'rama')):
                    bryla(S, prost(-w - 0.085 - a, w + 0.085 + a, -H / 2 - 0.085 - a, H / 2 + 0.085 + a, rr + a if rr else 0, k), [(0, zz - 0.010), (0, zz)], mat, gora=mat, dol=mat, kat=20)
            O = prost(-w, w, -H / 2, H / 2, 0.045 if poziom == 0 else 0, 5)
            bryla(S, O, [(-0.006, 0.0), (0.0, 0.006), (0.0, g - 0.006), (-0.006, g)] if poziom == 0 else [(0, 0), (0, g)], 'rama', gora='rama', dol='rama' if poziom == 0 else None, kat=35)
            ile = len(lista)
            for k, barwa in enumerate(lista):
                y = (ile - 1) / 2 * 0.270 - 0.270 * k
                pali = barwa.endswith('!')
                b = barwa.rstrip('!')
                mat = SW[b] if pali else 'soczewka-' + b
                with macierz(S, Matrix.Translation((0, y, g))):
                    if poziom:
                        walec(S, [(r, 0.004), (0.0, 0.004)], 8 if poziom == 1 else 5, mat, kat=20)
                        if poziom == 1:
                            S.obrot(0, 0, [(r + 0.010, 0.0), (r + 0.010, 0.13)], 6, 'rama', b=0, a0=0, a1=180, dokladnie=True)
                            S.obrot(0, 0, [(r + 0.007, 0.13), (r + 0.007, 0.0)], 6, 'wneka-cien', b=0, a0=0, a1=180, dokladnie=True)
                        continue
                    walec(S, [(r + 0.014, 0.0), (r + 0.014, 0.010), (r + 0.011, 0.013), (r, 0.013), (r, 0.004)], 28, 'rama', kat=20)
                    walec(S, [(r, 0.004), (r * 0.80, 0.0125), (r * 0.45, 0.0185), (0.0, 0.0205)], 28, mat, kat=60)
                    # daszek: rozcięta rura, u góry najdłuższa
                    m, R1, R2 = 18, r + 0.0125, r + 0.0100
                    S.grupa()
                    P = []
                    for j in range(m + 1):
                        a = (-22 + 224 * j / m) * RAD
                        P.append((math.cos(a), math.sin(a), 0.045 + 0.125 * (0.5 + 0.5 * math.sin(a)) ** 0.8))
                    for (c0, s0, l0), (c1, s1, l1) in zip(P, P[1:]):
                        S.f([(R1 * c0, R1 * s0, 0.010), (R1 * c1, R1 * s1, 0.010), (R1 * c1, R1 * s1, l1), (R1 * c0, R1 * s0, l0)], 'rama', nor=[(c0, s0, 0), (c1, s1, 0), (c1, s1, 0), (c0, s0, 0)])
                        S.f([(R2 * c0, R2 * s0, 0.010), (R2 * c1, R2 * s1, 0.010), (R2 * c1, R2 * s1, l1), (R2 * c0, R2 * s0, l0)], 'wneka-cien', nor=[(-c0, -s0, 0), (-c1, -s1, 0), (-c1, -s1, 0), (-c0, -s0, 0)])
                        S.f([(R1 * c0, R1 * s0, l0), (R1 * c1, R1 * s1, l1), (R2 * c1, R2 * s1, l1), (R2 * c0, R2 * s0, l0)], 'rama', nor=(0, 0, 1))
    zn = lambda b: b + '!' if b in ZAP else b
    ku_x = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # Z ku +X, Y w górę
    auta = [b + '!' if b == ZAP[0] else b for b in ('czerwona', 'zolta', 'zielona')]
    piesi = [b + '!' if b == ZAP[1] else b for b in ('czerwona', 'zielona')]
    glowica_s(Matrix.Translation((0.085, 0.0, 3.38)) @ ku_x, auta, 0.860, True)
    glowica_s(Matrix.Translation((0.0, -0.085, 2.51)) @ front(0.0), piesi, 0.590, False)
    if poziom == 0:
        for (dx, dy), zz in (((1, 0), 3.66), ((1, 0), 3.10), ((0, -1), 2.71), ((0, -1), 2.31)):      # uchwyty głowic: obejma słupa i ramię
            walec(S, [(0.0510, zz - 0.022), (0.0600, zz - 0.020), (0.0600, zz + 0.020), (0.0510, zz + 0.022)], n, 'stal', kat=20)
            S.belka((dx * 0.05, dy * 0.05, zz), (dx * 0.09, dy * 0.09, zz), 0.034, 0.030, 'rama', b=0)
        # przycisk dla pieszych: puszka z podświetlonym pierścieniem, na wysokości ręki
        with macierz(S, Matrix(((0, 0, -1, -0.0820), (-1, 0, 0, 0), (0, 1, 0, 1.02), (0, 0, 0, 1)))):
            bryla(S, prost(-0.045, 0.045, -0.085, 0.085, 0.026, 6), [(0.0, -0.020), (0.0, 0.044), (-0.006, 0.050)], 'rama', gora='rama', kat=35)
            with macierz(S, Matrix.Translation((0, 0.018, 0.050))):
                walec(S, [(0.0300, 0.0), (0.0300, 0.004), (0.0285, 0.0055), (0.0225, 0.0055)], 22, 'stal', kat=20)
                walec(S, [(0.0225, 0.0052), (0.0175, 0.0052)], 22, 'lampa-energii', kat=20)
                walec(S, [(0.0175, 0.0040), (0.0165, 0.0095), (0.0, 0.0105)], 22, 'stal', kat=35)
    elif poziom == 1:
        S.box(-0.128, -0.080, -0.045, 0.045, 0.935, 1.105, 'rama', b=0)
    return []


def wlaz(S, poziom, wariant):
    """Właz studni Ø 62 cm równo z nawierzchnią: wieniec i trzy kręgi żeliwnych żeber."""
    n = (40, 14, 8)[poziom]
    walec(S, [(0.365, 0.0), (0.365, 0.0022), (0.0, 0.0022)] if poziom else [(0.370, 0.0), (0.366, 0.0035), (0.318, 0.0035), (0.316, 0.0015)], n, 'zeliwo', maty={1: 'zeliwo-wytarte'}, kat=20)
    if poziom:
        return []
    walec(S, [(0.316, 0.0015), (0.308, 0.0015)], n, 'wneka-cien', kat=20)
    walec(S, [(0.308, 0.0015), (0.306, 0.0022), (0.0, 0.0022)], n, 'zeliwo', kat=20)
    S.grupa()
    for r0, r1, ile, faz in ((0.052, 0.110, 6, 0.0), (0.128, 0.200, 12, 0.5), (0.218, 0.292, 20, 0.0)):
        for k in range(ile):
            a0, a1 = (2 * math.pi * (k + faz + q) / ile for q in (0.09, 0.91))
            m = 2 if r1 > 0.2 else 3
            A = [a0 + (a1 - a0) * j / m for j in range(m + 1)]
            b, zz = 0.003, 0.0052
            p = lambda r, a, h: (r * math.cos(a), r * math.sin(a), h)
            db = lambda r: b / r
            for u, v in zip(A, A[1:]):
                u2, v2 = (u + (db(r0) if u == A[0] else 0)), (v - (db(r0) if v == A[-1] else 0))
                S.f([p(r0 + b, u2, zz), p(r1 - b, u2, zz), p(r1 - b, v2, zz), p(r0 + b, v2, zz)], 'zeliwo-wytarte', nor=(0, 0, 1))
                for r, rr, q in ((r1, r1 - b, 1), (r0, r0 + b, -1)):
                    S.f([p(r, u, 0.0022), p(r, v, 0.0022), p(rr, v2, zz), p(rr, u2, zz)], 'zeliwo', nor=(q * math.cos((u + v) / 2) * 0.7, q * math.sin((u + v) / 2) * 0.7, 0.7))
            for a, a_, q in ((a0, a0 + db(r0), -1), (a1, a1 - db(r0), 1)):
                S.f([p(r0, a, 0.0022), p(r1, a, 0.0022), p(r1 - b, a_, zz), p(r0 + b, a_, zz)], 'zeliwo', nor=(-math.sin(a) * q * 0.7, math.cos(a) * q * 0.7, 0.7))
    return []


def kratka(S, poziom, wariant):
    """Kratka ściekowa 52 × 34 cm przy krawężniku: rama, ciemna studzienka i pręty w poprzek jazdy."""
    W, D_ = 0.52, 0.34
    if poziom:
        S.f([(-W / 2, -D_ / 2, 0.002), (W / 2, -D_ / 2, 0.002), (W / 2, D_ / 2, 0.002), (-W / 2, D_ / 2, 0.002)], 'zeliwo', nor=(0, 0, 1))
        if poziom == 1:
            for k in range(4):
                x = -0.165 + 0.11 * k
                S.f([(x - 0.036, -0.13, 0.0035), (x + 0.036, -0.13, 0.0035), (x + 0.036, 0.13, 0.0035), (x - 0.036, 0.13, 0.0035)], 'wneka-cien', nor=(0, 0, 1))
        return []
    t = tor_lamanej(prost(-W / 2, W / 2, -D_ / 2, D_ / 2, 0.012, 3), 0, True)
    S.zamiec(t, [(0.0, 0.0), (-0.003, 0.0045), (-0.026, 0.0045), (-0.028, 0.0030), (-0.028, 0.0008)], 'zeliwo', b=0, kat=20)
    S.pokrywa(t, -0.028, 0.0008, 'wneka-cien')
    for k in range(11):
        x = -0.205 + 0.041 * k
        S.wyciagnij([(-0.0075, 0.0), (0.0075, 0.0), (0.0060, 0.0036), (-0.0060, 0.0036)], (x, -D_ / 2 + 0.026, 0.0008), (x, D_ / 2 - 0.026, 0.0008), (1, 0, 0), (0, 0, 1), 'zeliwo-wytarte', b=0)
    for y in (-0.055, 0.055):
        S.box(-W / 2 + 0.026, W / 2 - 0.026, y - 0.006, y + 0.006, 0.0008, 0.0040, 'zeliwo', b=0)
    return []


# ------------------------------------------------------------------------------------------------ zapis
MODELE = [
    ('latarnia-1', 'latarnia', 1, latarnia, 'latarnia uliczna, jedno ramię nad jezdnię'),
    ('latarnia-2', 'latarnia', 2, latarnia, 'latarnia podwójna, ramiona na obie strony'),
    ('lampa-niska', 'lampa_niska', 1, lampa_niska, 'niska lampa chodnikowa'),
    ('slupek', 'slupek', 1, slupek, 'słupek przy krawężniku'),
    ('lawka', 'lawka', 1, lawka, 'ławka z oparciem, 2 m'),
    ('kosz', 'kosz', 1, kosz, 'kosz na śmieci z daszkiem'),
    ('stojak', 'stojak', 1, stojak, 'stojak na cztery rowery, 2,5 m'),
    ('donica-1', 'donica_uliczna', 1, donica, 'donica 1,6 m z trawami'),
    ('donica-2', 'donica_uliczna', 2, donica, 'donica 1,4 × 1,4 m z wolnym środkiem na drzewo miasta'),
    ('rabata-1', 'rabata', 1, rabata, 'rabata o promieniu 1,6 m, magenta i fiolet'),
    ('rabata-2', 'rabata', 2, rabata, 'rabata o promieniu 1,6 m, błękit i biel'),
    ('rabata-3', 'rabata', 3, rabata, 'rabata o promieniu 1,6 m, żółć i pomarańcz'),
    ('rabata-4', 'rabata', 4, rabata, 'rabata o promieniu 1,6 m, czerwień i róż'),
    ('szafka', 'szafka', 1, szafka, 'szafka elektryczna 1 m'),
    ('wiata', 'wiata', 1, wiata, 'wiata przystanku 4,5 m z ławką i znakiem'),
    ('sygnalizator-1', 'sygnalizator', 1, sygnalizator, 'sygnalizator: auta jadą'),
    ('sygnalizator-2', 'sygnalizator', 2, sygnalizator, 'sygnalizator: piesi idą'),
    ('sygnalizator-3', 'sygnalizator', 3, sygnalizator, 'sygnalizator: żółte'),
    ('wlaz', 'wlaz', 1, wlaz, 'właz studni, Ø 74 cm z wieńcem'),
    ('kratka', 'kratka', 1, kratka, 'kratka ściekowa 52 × 34 cm'),
    *meble_miejskie.MODELE,
]
SKALA_AO = 8.0                                               # cień liczy się na powiększonym modelu: próbka odsunięta o 0,5 mm, nie 4


def material(nazwa):
    return bpy.data.materials.get(nazwa) or bpy.data.materials.new(nazwa)


def rozsun(D):
    """Dwie strony małego liścia leżą w tym samym miejscu i skleiłyby się w jedną: druga odsuwa się o pół milimetra. Trójkąty zerowe odpadają."""
    T = D.reshape(-1, 3, D.shape[1])
    n = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3])
    pole = np.linalg.norm(n, axis=1)
    T, n = T[pole > 2e-9], n[pole > 2e-9] / pole[pole > 2e-9, None]
    q = np.round(T[:, :, :3], 3)
    kol = np.lexsort((q[:, :, 2], q[:, :, 1], q[:, :, 0]), axis=1)
    _, nr, ile = np.unique(np.take_along_axis(q, kol[:, :, None], 1).reshape(len(T), 9), axis=0, return_inverse=True, return_counts=True)
    nr = nr.ravel()
    T = T.copy()
    for k in np.flatnonzero(ile > 1):
        for i, t in enumerate(np.flatnonzero(nr == k)):
            T[t, :, :3] += n[t] * 0.0005 * (i + 1)
    return T.reshape(-1, D.shape[1])


def zrob(nazwa, rodzina, wariant, fun, opis, ao, probki):
    M = dict(nazwa=nazwa, rodzina=rodzina, wariant=wariant, opis=opis, trojkaty=[], wierzcholki=[])
    for poziom in (0, 1, 2):
        S = Blisko()
        S.blad_rury, S.ulistnia = 0.0012, False
        sw = fun(S, poziom, wariant)
        ob = [S.gotowa('zrodlo', material)] + [q.gotowa('zielen%d' % k, material) for k, q in enumerate(getattr(S, 'dodatki', []))]
        for o in ob:
            bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.update()
        D, _ = E['zbierz'](ob, bpy.context.evaluated_depsgraph_get(), [], False, spod_z=-2.0 if poziom < 2 else -0.97)
        for o in ob:
            bpy.data.objects.remove(o, do_unlink=True)
        s_ = np.isin(np.round(D[:, 13]), [E['R'][k] for k in ('panel-pv', 'szyba')])      # glTF odwraca v, a materiał liczy taflę od dołu
        D[s_, 9] = 1.0 - D[s_, 9]
        D[np.round(D[:, 13]) == E['R']['szyba'], 17] = 0.0        # goła tafla: `szkloMiasta.js` nie dorysowuje jej ramy ani nocnej poświaty sali
        if getattr(S, 'dodatki', None):
            D = rozsun(D)
        D[:, 3:8] = np.round(D[:, 3:8], 4)
        o, kol, V = E['siatka']('%s__lod%d' % (nazwa, poziom), D)
        k = len(o.data.polygons)
        if ao:
            F = np.empty(k * 3, np.int32)
            o.data.loops.foreach_get('vertex_index', F)
            przelicz_ao.ZASIEG, przelicz_ao.PODLOGA = 0.45 * SKALA_AO, 0.12
            kol[:, 3] = przelicz_ao.policz(V[:, 0:3] * SKALA_AO, V[:, 3:6], F.reshape(-1, 3), np.round(V[:, 13]).astype(int), probki)
            for x in bpy.context.scene.objects:
                x.hide_render = False
        o.data.color_attributes['kolor'].data.foreach_set('color', kol.ravel().astype(np.float32))
        o.data.color_attributes.active_color = o.data.color_attributes['kolor']
        M['trojkaty'].append(k)
        M['wierzcholki'].append(len(V))
        if poziom == 0:
            mn, mx = V[:, 0:3].min(0), V[:, 0:3].max(0)
            M['rzut'] = dict(min=[round(float(v), 3) for v in mn[:2]], max=[round(float(v), 3) for v in mx[:2]], r=round(float(np.linalg.norm(V[:, 0:2], axis=1).max()), 3))
            M['wysokosc'] = round(float(mx[2]), 3)
            if sw:
                M['swiatla'] = sw
            if rodzina == 'rabata':
                M['promien'] = 1.6                          # strona rozciąga ją w poziomie do promienia z planu
            if nazwa == 'donica-2':
                M['drzewo'] = dict(p=[0.0, 0.0, 0.53], wysokosc=[3.0, 4.5])
    print('MEBEL %-12s %s trójkątów, wysokość %.2f m' % (nazwa, ' / '.join(map(str, M['trojkaty'])), M['wysokosc']), flush=True)
    return M


def main():
    tylko = set(OPC['tylko'].split(',')) if OPC.get('tylko') else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t0 = time.time()
    W = [zrob(*m, int(OPC.get('ao', 1)), int(OPC.get('probki', 48))) for m in MODELE if not tylko or m[0] in tylko or m[1] in tylko]
    bpy.ops.object.select_all(action='DESELECT')
    ob = [o for o in bpy.context.scene.objects if '__lod' in o.name]
    for o in ob:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ob[0]
    glb = os.path.join(OUT, 'tn-bo-ulica.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True, export_texcoords=True,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_attributes=True, export_cameras=False, export_lights=False, export_animations=False)
    json.dump(dict(umowa='tn-1', typ='meble-ulicy', plik='tn-bo-ulica.glb', bajty=os.path.getsize(glb), uv1_v='w-gore', paleta=list(E['PALETA']),
                   uklad='Blender: +Z gora, 1 j. = 1 m, poczatek na chodniku, przod = -Y; plik glTF: +Y gora', wezly='<nazwa>__lod0 | __lod1 | __lod2', modele=W),
              open(os.path.join(OUT, 'tn-bo-ulica.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('MEBLE: %d modeli, %.1f MB, %.0f s' % (len(W), os.path.getsize(glb) / 1e6, time.time() - t0), flush=True)


main()
