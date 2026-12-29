# -*- coding: utf-8 -*-
"""PLANSZA SYLWETEK brakujących budowli miasta: szkice brył (`sylwetki_bryly.py`) w jednej skali, pas na dziedzinę.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/sylwetki.py -- <katalog wyjścia> [tylko=energia,woda]
  python scripts/blender/budowle-miasta/sylwetki_plansza.py <katalog wyjścia>      — podpisy i jedna plansza
"""
import json
import math
import os
import random
import sys
import bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector  # noqa: E402
import tn_budowla  # noqa: E402
from sylwetki_bryly import *  # noqa: E402,F401,F403
from tn_ksztalt import RAD, Ksztalt, V  # noqa: E402

A = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(A[0])
os.makedirs(OUT, exist_ok=True)
TYLKO = next((a[6:].split(',') for a in A[1:] if a.startswith('tylko=')), None)
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
PX = 4.0                                                    # pikseli na metr — ta sama skala w każdym pasie
EL, ODSTEP, MARG, KAT, KOMORKA = 33.0, 12.0, 10.0, 35.0, 84.0       # wysokość kamery [°], odstęp i margines [m], obrót działek [°], najwęższe pole (podpis)
tn_budowla.MAT.update({
    'lisc': (0.10, 0.24, 0.06), 'murawa': (0.16, 0.34, 0.10), 'woda': (0.05, 0.30, 0.36), 'drewno': (0.42, 0.22, 0.09), 'skala': (0.34, 0.30, 0.25), 'zwir': (0.50, 0.45, 0.37),
    'ruda': (0.30, 0.12, 0.06), 'zielone': (0.10, 0.62, 0.30), 'niebieskie': (0.05, 0.22, 0.85), 'tafla': (0.34, 0.66, 0.72), 'plac': (0.33, 0.30, 0.26)})


# ------------------------------------------------------------------------------------------------ wypoczynek, transport, surowce
def park(S):
    plyta(S, 104, 104, 'murawa')
    S.M = T((-14, 8, 0)) @ Rz(24) @ Sx(1.7)
    S.pierscien(0, 15, 0.75, 48, 'woda')
    S.toczona([(16.4, 0.5), (16.2, 1.0), (15, 1.0), (15, 0.7)], 48, 'okladzina-2')
    S.M = None
    dysk(S, 0, 0, 41, 45, 0.62, 'nawierzchnia', 60)
    S.skrzynka(-2.4, 2.4, -51, -40, 0.5, 0.66, 'nawierzchnia')
    S.belka(V(20, -34, 0.6), V(34, 28, 0.6), 4, 0.12, 'nawierzchnia')
    S.belka(V(-36, -20, 0.6), V(20, -34, 0.6), 4, 0.12, 'nawierzchnia')
    S.zebro([V(-33 + 3.6 * i, -9 + 2.6 * i, 1 + 7 * math.sin(math.pi * i / 10)) for i in range(11)], 4, 0.7, 'lakier', 'zloto', 0.3)   # kładka nad stawem
    for i in range(3):                                       # muszla koncertowa
        s = 1 - i * 0.2
        S.M = T((26, 24 - i * 5, 0.5))
        P = [[V(13 * s * math.cos(a), -k * 4.2, 13 * s * math.sin(a) + k * 0.8) for a in [math.pi * j / 14 for j in range(15)]] for k in (0, 1)]
        S.loft(P, 'lakier', zamk=False)
        S.loft([list(reversed(r)) for r in P], 'okladzina-2', zamk=False)
        S.M = None
    walec(S, 26, 12, 9, 0.5, 1.6, 'nawierzchnia')
    dysk(S, 22, -14, 0, 7, 0.9, 'woda')
    wal(S, 22, -14, [(7.6, 0.5), (7.6, 1.4), (7, 1.4)], 32, 'okladzina')
    wal(S, 22, -14, [(1.6, 0.9), (0.7, 4), (2.8, 5.4), (0, 5.6)], 20, 'zloto')
    rnd = random.Random(4)
    for _ in range(64):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(47, 66)
        x, y = r * math.cos(a), r * math.sin(a)
        if abs(x) < 48 and abs(y) < 48 and not (abs(x) < 7 and y < 0):
            drzewo(S, x, y, rnd.uniform(9, 14))
    for x, y in ((8, -30), (-24, -28), (34, -20), (-34, 28), (4, 36), (38, -2), (10, 30)):
        drzewo(S, x, y, 11)


def palmiarnia(S):
    plyta(S, 78, 78, 'murawa')
    S.skrzynka(-36, 36, -6, 18, 0.5, 2.2, 'okladzina', gora='nawierzchnia', f=0.4)
    walec(S, 0, 6, 21, 0.5, 3.4, 'okladzina', 'nawierzchnia', 48, 0.3)

    def szklo(cx, r, h, z, n):
        kopula(S, cx, 6, r, z, h, 'tafla', 36, 10)
        pkt = lambda a, t, d=0.2: V(cx + (r + d) * math.cos(t) * math.cos(a), 6 + (r + d) * math.cos(t) * math.sin(a), z + (h + d) * math.sin(t))
        for i in range(n):
            S.rura([pkt(i * 2 * math.pi / n, math.pi / 2 * j / 10) for j in range(11)], 0.32, 5, 'lakier')
        for t in (0.35, 0.7, 1.05, 1.3):
            S.rura([pkt(2 * math.pi * j / 36, t) for j in range(37)], 0.22, 4, 'zloto' if t == 1.05 else 'lakier')
    szklo(0, 19, 23, 3.4, 18)
    walec(S, 0, 6, 2.6, 26, 28, 'zloto')
    szklo(-27, 9.5, 13, 2.2, 12)
    szklo(27, 9.5, 13, 2.2, 12)
    S.skrzynka(-5, 5, -20, -10, 0.5, 7, 'lakier', gora='dach', f=0.8)
    S.skrzynka(-3, 3, -20.3, -19.9, 0.5, 5, 'drzwi')
    S.skrzynka(-4, 4, -38, -20, 0.5, 0.7, 'nawierzchnia')
    dysk(S, -22, -24, 0, 7, 0.8, 'woda')
    dysk(S, 22, -24, 0, 7, 0.8, 'woda')
    for x, y in ((-32, -32), (32, -32), (-12, -30), (12, -30), (-33, 32), (33, 32), (-18, 33), (18, 33), (0, 34)):
        drzewo(S, x, y, 10)


def stadion(S):
    plyta(S, 208, 156)
    n = 72
    kat = [2 * math.pi * i / n for i in range(n)]
    el = lambda r, z: [V((62 + r) * math.cos(a), (42 + r) * math.sin(a), z if not callable(z) else z(a)) for a in kat]
    fala = lambda a: 8 * math.cos(a) ** 2                    # dach unosi się nad długimi trybunami
    S.loft([el(30, 0.5), el(33, 9), el(36, lambda a: 34 - fala(a))], 'lakier', maty=lambda i, j: 'lakier' if j % 3 else ('rama' if i == 0 else 'okno'))
    S.loft([el(36, lambda a: 34 - fala(a)), el(34, lambda a: 36 - fala(a)), el(12, lambda a: 32 - fala(a) * 0.8), el(11.4, lambda a: 31 - fala(a) * 0.8)], 'lakier',
           maty=lambda i, j: 'zloto' if i == 0 else ('lakier' if i == 2 or j % 2 else 'dach'))
    S.loft([el(28, lambda a: 24 - fala(a) * 0.7), el(-6, 3), el(-7, 0.6)], 'okladzina-3', maty=lambda i, j: ('niebieskie' if (j // 9) % 2 else 'okladzina-2') if i == 0 else 'rama')
    S.M = Sx(62 / 42)
    S.pierscien(0, 36, 0.7, 60, 'murawa')
    S.M = None
    dysk(S, 0, 0, 7.4, 8, 1.05, 'lakier')
    S.skrzynka(-0.3, 0.3, -26, 26, 0.9, 1.05, 'lakier')
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x, y = sx * 82, sy * 56
        S.belka(V(x, y, 0), V(x * 0.97, y * 0.97, 52), 1.6, 1.6, 'rama')
        S.belka(V(x * 0.97 - 5, y * 0.97, 53), V(x * 0.97 + 5, y * 0.97, 53), 1.4, 5, 'lampa', kap=True)


def ladowisko(S):
    plyta(S, 182, 182)
    M = T((-14, 14, 0))
    S.M = M
    S.toczona([(64, 0.5), (60, 5), (57, 5)], 72, 'okladzina', maty=['okladzina', 'zloto'])
    for r0, r1, z, m in ((50, 57, 5, 'plac'), (48.6, 50, 5, 'zloto'), (0, 48.6, 5, 'nawierzchnia'), (22, 24, 5.15, 'lakier'), (10, 11, 5.15, 'zloto')):
        S.pierscien(r0, r1, z, 72, m)
    for k in range(6):                                       # osłony przed strumieniem dysz
        a = 30 + k * 60
        S.lukowa([(53, 5), (56, 5), (57.4, 15), (55.6, 15)], a - 13, a + 13, 8, 'lakier', maty={0: None, 2: 'zloto'})
    S.lukowa([(72, 0.5), (92, 0.5), (94, 14), (90, 19), (76, 19), (70, 13)], -78, 6, 26, 'lakier', maty={0: None, 5: 'okno', 1: 'okno', 3: 'dach'}, zaok=6)
    S.M = None
    wal(S, 66, 66, [(9, 0.5), (5, 8), (3.6, 30), (4.4, 40), (9, 46), (10, 46.6), (10, 51), (8.6, 53), (0, 53)], 32, maty=['lakier', 'lakier', 'lakier', 'lakier', 'zloto', 'okno', 'lakier', 'dach'])
    wal(S, -14, 14, [(4, 9), (9, 12), (11, 22), (10, 36), (6, 48), (0, 55)], 28, maty=['rama', 'lakier', 'zloto', 'lakier', 'lakier'])   # statek kolonistów
    for k in range(4):
        a = (45 + k * 90) * RAD
        S.belka(V(-14 + 9 * math.cos(a), 14 + 9 * math.sin(a), 16), V(-14 + 17 * math.cos(a), 14 + 17 * math.sin(a), 5), 2.2, 1.4, 'rama')
    for k in range(3):
        walec(S, -74 + k * 15, -74, 6, 0.5, 12, 'lakier', 'dach')
        wal(S, -74 + k * 15, -74, [(6.1, 9), (6.1, 9.8)], mat='zloto')


def stacja_aut(S):
    plyta(S, 52, 52)
    wal(S, 0, 2, [(9.5, 0.5), (6, 4), (4.2, 10), (3.6, 24), (4, 32), (5.4, 35)], 32)
    wal(S, 0, 2, [(4.35, 11), (3.85, 23)], 32, 'okno')
    wal(S, 0, 2, [(5.4, 35), (6, 36), (4, 39), (0, 40)], 32, maty=['zloto', 'okno', 'lakier'])
    for a, z, d in ((-120, 10, 14.6), (-30, 14, 15.2), (60, 18.5, 14.6), (150, 23, 14.8), (240, 28, 13.6)):
        k = V(math.cos(a * RAD), math.sin(a * RAD), 0)
        q = V(0, 2, 0) + k * d
        wal(S, q.x, q.y, [(1.5, z - 3), (7.4, z - 0.6), (8, z), (7.2, z + 0.25), (0, z + 0.2)], 32, maty=['lakier', 'zloto', 'lakier', 'nawierzchnia'])
        dysk(S, q.x, q.y, 4.6, 5.3, z + 0.4, 'tafla')
        S.belka(V(0, 2, z - 1.2) + k * 2.5, V(q.x, q.y, z - 1.2), 3, 1.4, 'lakier')
    S.skrzynka(-7, 7, -16, -9, 0.5, 5, 'okno', gora='lakier', f=0.8)


def tartak(S):
    plyta(S, 104, 78)
    luk_hali(S, -8, 40, 8, 32, 0.5, 15, zebra=4)
    for k in range(4):
        S.skrzynka(-4 + k * 11, 4 + k * 11, 7.6, 8, 0.5, 6, 'okno')

    def stos(x0, x1, y, n):
        for w in range(n):
            for k in range(n - w):
                q = y + (k + w / 2) * 2.1
                rura(S, [V(x0, q, 1.6 + w * 1.8), V(x1, q, 1.6 + w * 1.8)], 1.05, 'drewno', 8)
    stos(-46, -28, 10, 6)
    stos(-46, -28, -10, 6)
    stos(-22, -8, -12, 4)
    for y in (-14, 27):
        slup(S, -49, y, 0, 17, 1.3)
        slup(S, -25, y, 0, 17, 1.3)
        S.belka(V(-50, y, 17.6), V(-24, y, 17.6), 1.6, 1.6, 'zloto', kap=True)
    S.belka(V(-37, -16, 19), V(-37, 29, 19), 2.2, 1.8, 'lakier', kap=True)
    rura(S, [V(-37, 4, 18), V(-37, 4, 15)], 0.3, 'rama')
    S.belka(V(-41, 4, 14.6), V(-33, 4, 14.6), 1.6, 0.8, 'rama', kap=True)
    pochyly(S, (-24, 20, 5), (-7, 20, 6), 4, 1, 'rama')
    for i in range(4):
        for j in range(2):
            S.skrzynka(4 + i * 10, 11 + i * 10, -30 + j * 12, -21 + j * 12, 0.5, 4.2 + (i % 2) * 2, 'drewno', f=0.15)
    wal(S, 46, 24, [(1, 6), (4.6, 11), (4.6, 23), (4, 24), (0, 26)], 24, maty=['rama', 'lakier', 'lakier', 'dach'])
    rura(S, [V(39, 22, 12), V(43, 24, 24)], 0.9)


def kopalnia(S):
    plyta(S, 104, 104)
    for sx in (-1, 1):                                       # wieża szybowa z kołami
        S.belka(V(-22 + sx * 5, 12, 0.5), V(-22 + sx * 2.8, 12, 42), 1.8, 1.8, 'lakier')
        S.belka(V(-22 + sx * 5, 26, 0.5), V(-22 + sx * 2.8, 22, 42), 1.8, 1.8, 'lakier')
        S.belka(V(-22 + sx * 5, -16, 0.5), V(-22 + sx * 2.8, 12, 40), 1.8, 1.8, 'rama')
    for z in (12, 24, 34):
        S.skrzynka(-27.6, -16.4, 11, 25, z, z + 1, 'rama')
    S.skrzynka(-26.5, -17.5, 9, 24, 41, 42.6, 'rama', f=0.2)
    for y in (12.5, 20.5):
        S.M = T((-22, y, 47)) @ Ry(90)
        S.toczona([(4.4, -0.6), (5, -0.6), (5, 0.6), (4.4, 0.6), (4.4, -0.6)], 32, 'zloto')
        for k in range(6):
            S.belka(V(0, 0, 0), V(4.7 * math.cos(k * 60 * RAD), 4.7 * math.sin(k * 60 * RAD), 0), 0.35, 0.35, 'rama')
        S.M = None
        slup(S, -25.4, y, 42, 47)
        slup(S, -18.6, y, 42, 47)
    blok(S, -33, -11, 6, 32, 0.5, 10, f=1.5)
    luk_hali(S, -36, -8, -36, -20, 0.5, 12, zebra=3)
    rura(S, [V(-22, 12.5, 51.8), V(-22, -24, 11)], 0.25, 'rama', 5)
    pochyly(S, (-11, 20, 9), (24, 20, 27), 3.4, 2.8, 'lakier', 4)
    S.skrzynka(20, 48, 11, 29, 24, 31, 'lakier', gora='dach', f=1)
    for k in range(2):
        x = 27.5 + k * 14
        wal(S, x, 20, [(2, 3), (6.4, 9), (6.4, 24)], 28, maty=['rama', 'lakier'])
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            slup(S, x + sx * 5, 20 + sy * 5, 0, 10)
    pochyly(S, (34, 11, 6), (34, -14, 15), 2.6, 2, 'rama', 2)
    wal(S, 34, -22, [(15, 0.6), (7, 6.5), (0, 11)], 20, 'ruda')
    wal(S, 8, -34, [(9, 0.6), (4, 4), (0, 6.5)], 16, 'ruda')


def kamieniolom(S):
    plyta(S, 156, 130, 'zwir')
    rnd = random.Random(7)

    def taras(z0, z1, cof):
        P = [(-76 + 152 * i / 24, min(61, 32 + 16 * math.cos((i / 24 - 0.5) * 2 * math.pi) + rnd.uniform(-2.2, 2.2) + cof)) for i in range(25)]
        G = [V(x, min(61.5, y + 1.6), z1) for x, y in P]
        S.loft([[V(x, y, z0) for x, y in P], G], 'skala', zamk=False, gl=False)
        S.grupa()
        S.f(G + [V(76, 64, z1), V(-76, 64, z1)], 'zwir')
    taras(0.5, 8, -8)
    taras(8, 16, 3)
    taras(16, 24, 13)
    S.M = T((-32, 2, 0))                                     # koparka z kołem czerpakowym
    S.skrzynka(-9, -5, -8, 8, 0.6, 3.4, 'rama', f=0.6)
    S.skrzynka(5, 9, -8, 8, 0.6, 3.4, 'rama', f=0.6)
    S.skrzynka(-7, 7, -6, 6, 3.4, 9, 'lakier', gora='dach', f=1)
    S.belka(V(0, -14, 13), V(0, 6, 9), 3, 3, 'lakier', kap=True)
    S.belka(V(0, 4, 9), V(0, 26, 14), 2.4, 2.4, 'zloto', kap=True)
    rura(S, [V(0, -10, 12), V(0, 2, 22), V(0, 24, 15)], 0.25, 'rama', 4)
    M = T((-32, 29, 14))
    S.M = M @ Ry(90)
    S.toczona([(4.6, -1.2), (6.4, -1.2), (6.4, 1.2), (4.6, 1.2), (4.6, -1.2)], 24, 'rama')
    for k in range(10):
        S.M = M @ Rx(k * 36)
        S.skrzynka(-1.6, 1.6, -1.2, 1.2, 6, 8.2, 'zloto')
    S.M = None
    pochyly(S, (-32, -12, 12), (6, -26, 14), 2.6, 1.8, 'rama', 3)
    blok(S, 6, 26, -36, -18, 0.5, 20, f=1)
    S.skrzynka(9, 23, -36.3, -35.9, 0.6, 7, 'rama')
    for x, y, r, h, m in ((54, -8, 15, 10, 'zwir'), (58, -36, 12, 8, 'skala'), (32, -52, 9, 6, 'okladzina-3')):
        wal(S, x, y, [(r, 0.6), (r * 0.5, h * 0.6), (0, h)], 18, m)
    pochyly(S, (26, -22, 16), (52, -10, 14), 2.4, 1.6, 'lakier', 2)
    pochyly(S, (26, -32, 12), (56, -36, 11), 2.4, 1.6, 'lakier', 2)
    blok(S, -66, -44, -56, -44, 0.5, 8, okna=2)


# ------------------------------------------------------------------------------------------------ pasy: (klucz, szkic albo plik GLB, dl, gl, wysokość)
G = globals()
SRC = os.path.join(REPO, '.tmp', 'oddanie-budynki-tn', 'oddanie')
PASY = [
    ('energia', [('turbina', os.path.join(REPO, '.tmp', 'budowle-miasta', 'oddanie', '11-turbina', 'turbina.glb'), 78, 78, 108), ('mala_elektrownia', 0, 52, 52, 25),
                 ('farma_sloneczna', 0, 104, 78, 6), ('magazyn_energii', 0, 52, 52, 14), ('elektrownia', os.path.join(SRC, '03-elektrownia', 'elektrownia.glb'), 156, 156, 36)]),
    ('woda', [('ujecie_wody', 0, 78, 52, 15), ('oczyszczalnia', 0, 104, 104, 26), ('odzysk', 0, 104, 78, 25), ('szklarnie', 0, 104, 78, 39), ('stacja_mediow', os.path.join(SRC, '01-stacja-mediow', 'stacja-mediow.glb'), 52, 52, 25)]),
    ('uslugi', [('przychodnia', 0, 52, 52, 12), ('posterunek', 0, 52, 26, 21), ('szkola', 0, 104, 78, 21), ('uczelnia', 0, 156, 104, 59), ('szpital', os.path.join(SRC, '07-szpital', 'szpital.glb'), 104, 104, 60)]),
    ('wladza', [('ratusz', 0, 104, 104, 77), ('bank', 0, 52, 52, 66), ('dom_kultury', 0, 104, 78, 39), ('baza_techniczna', 0, 78, 52, 24)]),
    ('wypoczynek', [('park', 0, 104, 104, 14), ('palmiarnia', 0, 78, 78, 28), ('stadion', 0, 208, 156, 40)]),
    ('transport', [('ladowisko', 0, 182, 182, 55), ('stacja_aut', 0, 52, 52, 40)]),
    ('surowce', [('tartak', 0, 104, 78, 26), ('kopalnia', 0, 104, 104, 52), ('kamieniolom', 0, 156, 130, 24)]),
]


def pas(nazwa, lista):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    x, opis = 0.0, []
    for klucz, plik, dl, gl, h in lista:
        sk, ck = math.sin(KAT * RAD), math.cos(KAT * RAD)
        wid, gleb = dl * ck + gl * sk, dl * sk + gl * ck     # rzut obróconej działki: szerokość i głębokość
        wid = max(wid if klucz != 'turbina' else 0, KOMORKA)
        baza = bpy.data.objects.new('baza ' + klucz, None)
        baza.location, baza.rotation_euler = (x + wid / 2, gleb / 2, 0), (0, 0, KAT * RAD)
        sc.collection.objects.link(baza)
        if plik:
            przed = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=plik)
            for q in [q for q in bpy.data.objects if q not in przed]:
                if q.parent is None:
                    q.parent = baza
        else:
            S = Ksztalt()
            G[klucz](S)
            o = S.gotowa(klucz, tn_budowla._material)
            o.parent = baza
            sc.collection.objects.link(o)
        opis.append(dict(klucz=klucz, x0=x, szer=wid, dl=dl, gl=gl, gleb=gleb, h=h, jest=bool(plik) and klucz != 'turbina'))
        x += wid + ODSTEP
    szer = x - ODSTEP
    w = bpy.data.worlds.new('w')
    sc.world = w
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.78, 0.86, 1.0, 1), 0.42
    L = bpy.data.lights.new('s', 'SUN')
    L.energy, L.angle, L.color = 3.3, 0.02, (1, 0.94, 0.84)
    lo = bpy.data.objects.new('s', L)
    lo.rotation_euler = Vector((-0.75, -0.38, 0.85)).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(lo)
    bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, -0.03))
    m = bpy.data.materials.new('tlo')
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = (0.20, 0.225, 0.235, 1), 1, 0
    bpy.context.object.data.materials.append(m)
    for nm, e in (('zar', 0.8), ('tafla', 0.12), ('zielone', 0.5), ('niebieskie', 0.6), ('lampa', 0.7)):
        for q in bpy.data.materials:
            if q.name.split('.')[0] == nm:
                k = q.node_tree.nodes.get('Principled BSDF')
                k.inputs['Emission Color'].default_value, k.inputs['Emission Strength'].default_value = k.inputs['Base Color'].default_value, e
    s, c = math.sin(EL * RAD), math.cos(EL * RAD)
    # w obrazie: v = y · sin(el) + z · cos(el); szczyt budowli zwykle nad środkiem działki
    bpy.context.view_layer.update()
    gora = 0.0
    for o in sc.objects:
        if o.type == 'MESH' and len(o.data.vertices) > 4:
            for v in o.data.vertices:
                w_ = o.matrix_world @ v.co
                gora = max(gora, w_.y * s + w_.z * c)
    Hm, Wm = gora + 2 * MARG, szer + 2 * MARG
    kam = bpy.data.cameras.new('k')
    ko = bpy.data.objects.new('k', kam)
    sc.collection.objects.link(ko)
    sc.camera = ko
    kam.type, kam.sensor_fit, kam.ortho_scale, kam.clip_end = 'ORTHO', 'HORIZONTAL', Wm, 5000
    kier = Vector((0, -c, s))
    ko.location = Vector((szer / 2, 0, 0)) + Vector((0, s, c)) * (Hm / 2 - MARG) + kier * 1500
    ko.rotation_euler = kier.to_track_quat('Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 32
    sc.eevee.use_raytracing = True
    sc.render.resolution_x, sc.render.resolution_y = round(Wm * PX), round(Hm * PX)
    sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = 'AgX', 'AgX - High Contrast', 0.1
    sc.render.filepath = os.path.join(OUT, 'pas-%s.png' % nazwa)
    bpy.ops.render.render(write_still=True)
    json.dump(dict(pas=nazwa, px=PX, marg=MARG, szer=sc.render.resolution_x, wys=sc.render.resolution_y, budowle=opis), open(os.path.join(OUT, 'pas-%s.json' % nazwa), 'w', encoding='utf-8'), indent=1)
    print('PAS', nazwa, sc.render.resolution_x, 'x', sc.render.resolution_y, flush=True)


for nazwa, lista in PASY:
    if not TYLKO or nazwa in TYLKO:
        pas(nazwa, lista)
