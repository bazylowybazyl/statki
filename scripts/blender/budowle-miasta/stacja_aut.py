# -*- coding: utf-8 -*-
"""STACJA AUT LATAJĄCYCH miasta Terra Nova (budowla osobna, działka 52 × 52 m, `tn-bo-stacja-aut`): węzeł taksówek powietrznych.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/stacja_aut.py -- <katalog oddania>

Drzewo z lądowiskami: na gałęziach wokół białego pnia sześć okrągłych płyt, z przodu niskich, z tyłu wysokich, więc z kamery widać
wszystkie naraz. Po pniu jeżdżą dwie szklane windy, na dole jest hala, na szczycie salon widokowy.

Każda płyta ma punkt `M_ladowisko_<n>` (środek wierzchu, `kurs` od pnia na zewnątrz [°], `promien` [m]) dla prawdziwych lotów. Stan 0 to
podgląd: taksówki z modelu stoją i krążą. Gdy ruch prowadzą agenci miasta, strona daje stan 1 i taksówki z modelu znikają.
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix  # noqa: E402
from tn_budowla import Budowla, zapisz  # noqa: E402
from tn_ksztalt import RAD, Ksztalt, V  # noqa: E402
import tn_elementy as E  # noqa: E402
from tn_elementy import ZP, Rz, T  # noqa: E402
from tn_roboty import czlowiek  # noqa: E402

OUT = sys.argv[sys.argv.index('--') + 1]
B = Budowla('24', 'stacja-aut', 'Stacja aut latających', (52.0, 52.0), 56.0, (8000, 1600))
CX, CY, D, RP = 0.0, 1.5, 15.6, 7.0                         # pień, odległość płyt od pnia, promień płyty
PLYTY = [(-60, 14.2), (0, 18.0), (60, 24.6), (120, 28.0), (180, 21.4), (240, 11.0)]     # (kąt, wysokość wierzchu)
RT = 2.7                                                    # pień
RH, HH = 8.4, 5.2                                           # hala na dole
RS, ZS = 8.6, 34.0                                          # salon: promień szyb, podłoga
WJAZD = (-5.0, 5.0)
C = T(CX, CY)
los = lambda k: math.fmod(abs(math.sin((k + 0.71) * 47.13) * 43758.5453), 1.0)
bieg = lambda r, a, z: V(CX + r * math.cos(a * RAD), CY + r * math.sin(a * RAD), z)


def taksowka(S, M, lod=0):
    """Taksówka powietrzna w układzie: przód +X, spód na z = 0. Piaskowy kadłub, złoty dach, cztery równe wirniki w pierścieniach."""
    S.M = M
    if lod:
        S.skrzynka(-1.9, 2.0, -0.8, 0.8, 0.5, 1.75, 'taxi', gora='zloto-ciche', spod='rama')
        for x in (-1.55, 1.55):
            for y in (-1.85, 1.85):
                for w, z, mat in ((0.72, 1.36, 'lampa-energii'), (0.56, 1.44, 'rama')):
                    S.f([V(x - w, y - w, z), V(x + w, y - w, z), V(x + w, y + w, z), V(x - w, y + w, z)], mat)
        S.M = None
        return
    prz = [(-2.15, 0.34, 0.80, 0.98, 1.16), (-1.25, 0.84, 0.46, 1.02, 1.72), (0.25, 0.94, 0.40, 1.02, 1.98), (1.45, 0.78, 0.42, 0.92, 1.36), (2.35, 0.32, 0.58, 0.74, 0.86)]
    R = [[V(x, y, z) for y, z in ((-w * 0.7, a), (w * 0.7, a), (w, b), (w * 0.56, c), (-w * 0.56, c), (-w, b))] for x, w, a, b, c in prz]
    boki = {0: 'rama', 1: 'taxi', 5: 'taxi'}
    S.loft(R, 'taxi', kap0='taxi', kap1='taxi', maty=lambda i, j: boki.get(j) or ('zloto-ciche' if j == 3 and i < 2 else 'szklo' if 0 < i < 4 else 'taxi'), gl=False)
    for x in (-1.55, 1.55):
        S.belka(V(x, -1.85, 1.22), V(x, 1.85, 1.22), 0.2, 0.12, 'taxi')
        for y in (-1.85, 1.85):
            S.M = M @ T(x, y, 1.0)
            S.toczona([(0.74, 0.0), (0.76, 0.42), (0.58, 0.42)], 6, 'rama', maty=['taxi', 'lampa-energii'])
            S.toczona([(0.58, 0.34), (0, 0.38)], 6, 'rama', gl=False)
            S.M = M
    for y in (-0.55, 0.55):
        S.belka(V(-1.1, y, 0.2), V(1.2, y, 0.2), 0.12, 0.42, 'rama')
    S.M = None


def plyta(S, lod, k, kat, z):
    """Lądowisko: talerz na gałęzi, świecący krąg, znak lądowania, pomost do pnia."""
    c = bieg(D, kat, 0)
    M = T(c.x, c.y, z) @ Rz(kat)
    S.M = M
    n = 11 if lod else 22
    if lod:
        S.toczona([(1.3, -2.3), (RP + 0.2, -0.3), (RP + 0.2, 0.0), (0, 0.0)], n, 'lakier', maty=['okladzina-2', 'lakier', 'rama'])
        S.toczona([(6.35, 0.1), (5.85, 0.1)], n, 'lampa-energii', gl=False)
        S.toczona([(3.25, 0.12), (2.85, 0.12)], 8, 'lampa-biala', gl=False)
    else:
        S.toczona([(1.3, -2.3), (4.6, -1.15), (RP + 0.1, -0.4), (RP + 0.24, 0.16), (RP - 0.4, 0.16), (RP - 0.5, 0.0), (0, 0.0)], n, 'lakier',
                  maty=['okladzina-2', 'lakier', 'zloto', 'lakier', 'rama', 'rama'])
        S.toczona([(5.95, 0.03), (5.65, 0.03)], n, 'lampa-energii', gl=False)
        S.toczona([(3.2, 0.03), (2.95, 0.03)], 14, 'lampa-biala', gl=False)
        for a in range(4):                                  # znak: cztery strzałki do środka
            S.M = M @ Rz(a * 90)
            S.f([V(3.35, 0, 0.03), V(4.9, -0.62, 0.03), V(4.5, 0, 0.03)], 'lampa-biala')
            S.f([V(3.35, 0, 0.03), V(4.5, 0, 0.03), V(4.9, 0.62, 0.03)], 'lampa-biala')
        S.M = M
        S.skrzynka(-RP + 0.5, -RP + 1.1, -2.6, -1.9, 0.0, 1.1, 'lakier', gora='lampa-energii')      # ładowarka przy pomoście
    # gałąź: wygięta belka od pnia pod płytę
    S.M = C @ Rz(kat)
    w = [(RT - 0.5, z - 8.6, 1.5, 1.9), (D * 0.42, z - 4.9, 1.05, 1.5), (D * 0.75, z - 2.7, 0.75, 1.0), (D + 0.4, z - 2.0, 0.7, 0.5)]
    w = [w[0], w[2]] if lod else E.gladziej(w, 4)
    S.loft([[V(x - 0.25 * h, y, q + 0.5 * h) if g else V(x + 0.25 * h, y, q - 0.5 * h) for g, y in ((0, -b / 2), (0, b / 2), (1, b / 2), (1, -b / 2))] for x, q, b, h in w], 'lakier', gl=False,
           maty=None if lod else (lambda i, j: 'zloto' if j == 0 else 'lakier'))
    # pomost i balkon przy pniu
    S.skrzynka(RT - 0.2, D - RP + 0.2, -1.25, 1.25, z - 0.35, z, 'lakier', gora='okladzina-3', spod='okladzina-2', boki=dict(E=None, W=None))
    if lod:
        S.M = None
        return
    for y in (-1.3, 1.3):
        S.skrzynka(RT + 1.5, D - RP + 0.3, y - 0.05, y + 0.05, z, z + 1.0, 'lakier', gora='zloto')
    S.M = C
    S.toczona([(RT, z - 0.35), (RT + 1.6, z - 0.35), (RT + 1.6, z), (RT, z)], 5, 'lakier', maty=['okladzina-2', 'lakier', 'okladzina-3'], a0=kat - 62, a1=kat + 62, gl=False)
    for s in (-1, 1):
        S.toczona([(RT + 1.58, z), (RT + 1.58, z + 1.0), (RT + 1.46, z + 1.0), (RT + 1.46, z)], 2, 'lakier', maty=['lakier', 'zloto', 'lakier'], a0=kat + (18 if s > 0 else -62), a1=kat + (62 if s > 0 else -18), gl=False)
    S.M = None
    B.punkt('M_ladowisko_%d' % (k + 1), (c.x, c.y, z), (0, 0, 1), promien=RP, kurs=float(kat))
    for i in range(1 if k % 3 else 2):                      # pasażerowie czekają przy pomoście
        q = bieg(D - RP + 1.6 + i, kat, z) + V(-math.sin(kat * RAD), math.cos(kat * RAD), 0) * (0.7 - 1.3 * i)
        czlowiek(S, T(q.x, q.y, z) @ Rz(kat + 90 + 30 * i), k * 2 + i, walizka=i == 0)


def pien(S, lod):
    S.M = C
    n = 10 if lod else 20
    S.toczona([(RT + 0.9, ZP), (RT, 7.0), (RT, 27.5), (RT + 0.5, 30.0)], n, 'lakier')
    S.M = None
    for a in (-90, 90):                                     # tory wind z przodu i z tyłu
        S.M = C @ Rz(a)
        S.skrzynka(RT - 0.3, RT + 0.12, -0.75, 0.75, 1.0, 31.0, 'rama', gora='brak', boki=dict(W=None))
        if not lod:
            for y in (-0.55, 0.55):
                S.skrzynka(RT + 0.1, RT + 0.22, y - 0.07, y + 0.07, 1.0, 31.0, 'zloto', gora='brak', boki=dict(W=None))
    S.M = None
    for k, (a, okres) in enumerate(((-90, 34), (90, 41))):
        K = Ksztalt()
        K.M = C @ Rz(a) @ T(RT + 1.22, 0, 5.6)
        if lod:
            E.tafle_kolo(K, 1.05, 0.0, 2.5, 4, 'szklo-hali', K.M, luz=0.0, a0=-120, a1=120)
            K.M = C @ Rz(a) @ T(RT + 1.22, 0, 5.6)
            K.toczona([(1.15, 2.5), (0, 2.9)], 6, 'lakier')
        else:
            K.toczona([(0.3, -0.35), (1.02, 0.0), (1.02, 0.35)], 12, 'lakier', maty=['lakier', 'zloto'])
            K.toczona([(1.02, 2.5), (0.95, 2.75), (0, 3.0)], 12, 'lakier')
            E.tafle_kolo(K, 0.98, 0.35, 2.5, 6, 'szklo-hali', K.M, luz=0.06)
        n_ = 'ruch_winda_%d' % (k + 1)
        B.dodaj(lod, n_, K)
        if not lod:
            B.ruch(n_, 'przesuw', bieg(RT + 1.22, a, 5.6), (0, 0, 1), okres=okres, zakres=24.6, postoj=0.16, cien=False, opis='Winda jeździ między halą a salonem.')


def salon(S, lod):
    """Salon widokowy na szczycie: szyby dookoła, bar, goście; na dachu krąg światła i obracająca się antena."""
    S.M = C
    n = 12 if lod else 24
    zd = ZS + 3.0
    if lod:
        S.toczona([(RT + 0.4, 29.6), (RS + 0.5, ZS - 0.7), (RS + 0.5, ZS), (RS, ZS)], n, 'lakier')
        S.toczona([(RS + 0.6, zd), (RS + 0.5, zd + 0.6), (3.4, zd + 1.7), (0, zd + 1.8)], n, 'lakier', maty=['lakier', 'lakier', 'okladzina-2'])
        S.toczona([(RS, zd), (RS + 0.6, zd)], n, 'okladzina-2')
        S.toczona([(7.5, zd + 1.02), (7.0, zd + 1.14)], n, 'lampa-energii', gl=False)
        E.tafle_kolo(S, 6.2, zd + 1.4, zd + 1.66, 6, 'szklo-hali', C, r1=4.6, luz=0.0)
        E.tafle_kolo(S, RS - 0.05, ZS, zd, 12, 'szklo-hali', C, luz=0.0)
    else:
        S.toczona([(RT + 0.4, 29.6), (5.4, 31.4), (RS + 0.35, ZS - 0.95), (RS + 0.5, ZS - 0.6), (RS + 0.5, ZS - 0.42), (RS + 0.42, ZS + 0.1), (RS + 0.05, ZS + 0.2)], n, 'lakier', maty=['okladzina-2', 'lakier', 'lakier', 'zloto', 'lakier', 'lakier'])
        S.toczona([(RS - 0.1, zd - 0.05), (RS + 0.7, zd), (RS + 0.75, zd + 0.3), (RS + 0.35, zd + 0.75), (3.4, zd + 1.75), (0, zd + 1.85)], n, 'lakier', maty=['okladzina-2', 'zloto', 'lakier', 'lakier', 'okladzina-2'])
        S.M = None
        E.tafle_kolo(S, RS, ZS + 0.2, zd - 0.05, 15, 'szyba', C, luz=0.025)
        for k in range(15):
            S.belka(bieg(RS, k * 24, ZS + 0.1), bieg(RS, k * 24, zd), 0.14, 0.14, 'rama')
        S.M = C
        dach = lambda r: zd + 0.75 + (RS + 0.35 - r) * 1.0 / (RS - 3.05) + 0.04
        S.toczona([(7.5, dach(7.5)), (7.1, dach(7.1))], n, 'lampa-energii', gl=False)
        E.tafle_kolo(S, 6.2, dach(6.2), dach(4.6), 12, 'szklo-hali', C, r1=4.6, luz=0.09)      # świetliki nad salonem
        S.M = C
        # wnętrze
        for k in range(5):
            p = bieg(5.6, k * 72 + 10, zd - 0.4)
            B.lampa(p.x, p.y, p.z)
        S.wn = True
        S.toczona([(RS + 0.12, ZS + 0.12), (RT, ZS + 0.12)], n, 'okladzina-3', gl=False)
        S.toczona([(RT, ZS), (RT, zd)], 14, 'okladzina-2')
        S.toczona([(RT + 0.4, zd - 0.06), (RS - 0.05, zd - 0.06)], n, 'okladzina-2', gl=False)
        S.toczona([(5.0, ZS + 0.12), (5.0, ZS + 1.2), (4.4, ZS + 1.2), (4.4, ZS + 0.12)], 12, 'lakier', maty=['okladzina-3', 'zloto', 'lakier'], a0=20, a1=160, gl=False)
        for k in range(7):
            a = 51 * k + 12 * los(k)
            p = bieg(5.75 if 20 < a % 360 < 160 else 7.2, a, ZS + 0.12)
            czlowiek(S, T(p.x, p.y, p.z) @ Rz(a + (90 if a % 360 > 160 or a % 360 < 20 else -90)), k + 1)
        S.wn = False
    S.M = C
    S.toczona([(0.5, zd + 1.7), (0.22, zd + 3.4), (0.1, zd + 7.6)] if not lod else [(0.4, zd + 1.7), (0.1, zd + 7.6)], 4 if lod else 6, 'lakier')
    S.M = None
    A = Ksztalt()                                           # antena nawigacyjna
    A.M = C @ T(0, 0, zd + 4.2)
    if lod:
        A.skrzynka(-1.7, 1.7, -0.2, 0.2, 0, 0.6, 'lakier')
    else:
        A.skrzynka(-1.9, 1.9, -0.16, 0.16, 0.0, 0.62, 'lakier', gora='zloto', f=0.06)
        A.skrzynka(-1.7, 1.7, -0.24, -0.16, 0.1, 0.5, 'rama', boki=dict(N=None))
        A.toczona([(0.34, -0.3), (0.34, 0.85), (0, 0.9)], 8, 'rama')
    B.dodaj(lod, 'ruch_antena', A)
    if not lod:
        B.ruch('ruch_antena', 'obrot', (CX, CY, zd + 4.2), (0, 0, 1), okres=5.2, cien=False, opis='Antena nawigacyjna na dachu.')
        B.punkt('M_lampa_ostrz_1', (CX, CY, zd + 7.5))


def hala(S, lod):
    """Hala na dole: szkło dookoła pnia, bramki, ławki, pasażerowie; na dachu zielony pierścień."""
    n = 12 if lod else 24
    S.M = C
    if lod:
        S.toczona([(RH + 1.1, HH - 0.5), (RH + 1.0, HH), (RH - 0.4, HH)], n, 'lakier')
        S.toczona([(RH, HH - 0.5), (RH + 1.1, HH - 0.5)], n, 'okladzina-2')
        S.toczona([(RH - 0.4, HH), (RT + 1.0, HH)], n, 'murawa-1', gl=False)
        E.tafle_kolo(S, RH, ZP, HH - 0.5, 12, 'szklo-hali', C, luz=0.0)
        E.portal(S, B, 1, T(CX, CY - RH - 1.0), glebia=1.6, w=2.2, zg=3.7)
        return
    S.toczona([(RH - 0.1, HH - 0.75), (RH + 1.05, HH - 0.65), (RH + 1.2, HH - 0.3), (RH + 0.85, HH), (RH - 0.3, HH), (RT + 1.5, HH), (RT + 0.3, HH)], n, 'lakier',
              maty=['okladzina-2', 'zloto', 'lakier', 'lakier', 'murawa-1', 'okladzina-2'])
    S.toczona([(RH + 0.15, ZP), (RH + 0.15, ZP + 0.35), (RH - 0.1, ZP + 0.35)], n, 'rama')
    S.M = None
    m = 16
    drzwi = (11, 12)                                        # pola za portalem
    E.tafle_kolo(S, RH, ZP + 0.35, HH - 0.72, m, 'szyba', C, luz=0.03, pomin=drzwi)
    for k in range(m):
        S.belka(bieg(RH, k * 360 / m, ZP), bieg(RH, k * 360 / m, HH - 0.7), 0.24, 0.24, 'lakier' if k % 3 == 0 else 'rama')
    E.portal(S, B, 0, T(CX, CY - RH - 0.9), glebia=1.7, w=2.2, zg=3.7)
    for k in range(6):
        p = bieg(6.2, k * 60 + 30, HH - 1.2)
        B.lampa(p.x, p.y, p.z)
    S.wn = True
    S.M = C
    S.toczona([(RH - 0.02, ZP + 0.06), (RT + 0.8, ZP + 0.06)], 24, 'okladzina-3', gl=False)
    S.toczona([(RT + 0.85, ZP), (RT + 0.45, HH)], 14, 'okladzina-2')
    S.toczona([(RT + 0.4, HH - 0.78), (RH - 0.1, HH - 0.78)], 24, 'okladzina-2', gl=False)
    for a in (-128, -108, -72, -52, 30, 150):               # bramki i ławki
        S.M = C @ Rz(a)
        if a < 0:
            S.skrzynka(5.6, 6.7, -0.22, 0.22, ZP, 1.35, 'lakier', gora='rama', f=0.06)
        else:
            S.skrzynka(6.2, 6.9, -1.5, 1.5, ZP + 0.4, ZP + 0.56, 'zloto')
            S.skrzynka(6.35, 6.75, -1.2, 1.2, ZP, ZP + 0.4, 'rama', gora='brak')
    S.M = None
    for k in range(7):
        a = -160 + 47 * k + 9 * los(k + 20)
        p = bieg(5.2 + 2.0 * los(k + 40), a, ZP + 0.06)
        czlowiek(S, T(p.x, p.y, p.z) @ Rz(360 * los(k + 60)), k + 2, walizka=k % 2 == 0)
    S.wn = False
    for a in (-128, -108, -72, -52):
        S.M = C @ Rz(a)
        S.f([V(5.7, -0.16, 1.37), V(6.6, -0.16, 1.37), V(6.6, 0.16, 1.37), V(5.7, 0.16, 1.37)], 'lampa-energii')
    S.M = None


def maszyny(lod):
    """Taksówki podglądu (stan 0): cztery na płytach, jedna wznosi się i siada, dwie krążą nad stacją."""
    P = Ksztalt()
    for k in (0, 2, 4, 5):
        kat, z = PLYTY[k]
        c = bieg(D, kat, z + 0.02)
        taksowka(P, T(c.x, c.y, c.z) @ Rz(kat + (18, -24, 40, 8)[k % 4]), lod)
    B.dodaj(lod, 'ruch_taksowki', P)
    if not lod:
        B.ruch('ruch_taksowki', 'stoi', (CX, CY, 11), (0, 0, 1), cien=True, maska=1, opis='Taksówki na płytach, dopóki lotów nie prowadzą agenci miasta.')
    kat, z = PLYTY[1]
    c = bieg(D, kat, z + 0.02)
    K = Ksztalt()
    taksowka(K, T(c.x, c.y, c.z) @ Rz(75), lod)
    B.dodaj(lod, 'ruch_start', K)
    if not lod:
        B.ruch('ruch_start', 'przesuw', (c.x, c.y, c.z), (0, 0, 1), okres=38, zakres=26.0, postoj=0.24, cien=False, maska=1, opis='Taksówka startuje, czeka w powietrzu i siada.')
    for i, (r, zz, okres) in enumerate(((20.5, 45.0, 46), (22.0, 50.5, 61))):
        K = Ksztalt()
        K.M = None
        taksowka(K, C @ Rz(i * 160 + 30) @ T(r, 0, zz) @ Rz(90) @ Matrix.Rotation(14 * RAD, 4, 'X').inverted(), lod)
        n = 'ruch_krazy_%d' % (i + 1)
        B.dodaj(lod, n, K)
        if not lod:
            B.ruch(n, 'obrot', (CX, CY, zz), (0, 0, 1), okres=okres, cien=False, maska=1, opis='Taksówka krąży nad stacją.')


def reszta(S, lod):
    E.plac(S, B, lod, 52, 52, wjazdy=[WJAZD], oczko=8.7, plamy=[(CX, CY - RH - 4.0, 3.8)], latarnie=[(-8.6, -21.0, 90, 5.0), (8.6, -21.0, -90, 5.0), (-22.6, 0.0, 90, 4.8), (22.6, 0.0, -90, 4.8)])
    n = 1 if lod else 3
    # naroża: trawniki z przodu i z prawej, z lewej z tyłu pola ładowania
    for k, (x0, x1, y0, y1) in enumerate(((-24.6, -12.0, -24.6, -13.6), (12.0, 24.6, -24.6, -13.6), (12.0, 24.6, 14.2, 24.6))):
        E.trawnik(S, lod, E.obly(x0, x1, y0, y1, 2.6, n))
        for i, (u, w, r) in enumerate(((0.2, 0.28, 1.0), (0.55, 0.72, 1.2), (0.83, 0.3, 0.9))):
            E.krzew(S, lod, x0 + (x1 - x0) * u, y0 + (y1 - y0) * w, r, k * 3 + i)
    for i in range(3):
        x = -22.0 + i * 4.6
        if lod:
            S.f([V(x - 2.0, 15.0, ZP + 0.1), V(x + 2.0, 15.0, ZP + 0.1), V(x + 2.0, 23.4, ZP + 0.1), V(x - 2.0, 23.4, ZP + 0.1)], 'okladzina-3')
        else:
            S.tafla([V(x - 2.1, 15.0, ZP + 0.03), V(x + 2.1, 15.0, ZP + 0.03), V(x + 2.1, 22.6, ZP + 0.03), V(x - 2.1, 22.6, ZP + 0.03)], 'pasy')
            S.skrzynka(x - 0.5, x + 0.5, 23.2, 24.0, ZP, 1.7, 'lakier', gora='lampa-energii')
    if lod:
        return
    B.punkt('M_wjazd_1', (0, -24.5, ZP), (0, -1, 0), szerokosc=9.4, wysokosc=6.0)
    B.modul('hangar', -17.4, 19.4, 14.0, 10.0, 9.0, 'hangar serwisowy: więcej taksówek naraz')
    B.modul('ladowarki', 18.3, 19.4, 12.0, 10.0, 6.0, 'szybkie ładowarki: krótszy postój na płycie')
    B.modul('salon', -18.3, -19.1, 12.0, 10.0, 8.0, 'poczekalnia z kawiarnią: podróż bez nerwów')
    for k in range(4):
        x, y = -5.0 + 10.0 * los(k + 80), -22.0 + 9.0 * los(k + 90)
        czlowiek(S, T(x, y, ZP) @ Rz(180 + 50 * (los(k + 100) - 0.5)), k, walizka=k % 3 == 0)
    S.M = None


for lod in (0, 1):
    S = Ksztalt()

    def plyty(S, lod):
        for k, (kat, z) in enumerate(PLYTY):
            plyta(S, lod, k, kat, z)

    for fn in (reszta, hala, pien, plyty, salon):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-9s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    maszyny(lod)
    B.dodaj(lod, 'stacja-aut', S)
zapisz(B, OUT)
