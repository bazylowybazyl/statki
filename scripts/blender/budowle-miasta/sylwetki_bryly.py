# -*- coding: utf-8 -*-
"""SZKICE BRYŁ brakujących budowli miasta (plansza `sylwetki.py`): pierwszy zarys projektu, nie modele do gry. Po samym obrysie ma
być wiadomo, co to za budowla. Każda funkcja rysuje jedną budowlę wokół środka działki, front −Y, 1 j. = 1 m."""
import math
import random
from mathutils import Matrix
from tn_ksztalt import RAD, V

T = Matrix.Translation
Rz = lambda a: Matrix.Rotation(a * RAD, 4, 'Z')
Rx = lambda a: Matrix.Rotation(a * RAD, 4, 'X')
Ry = lambda a: Matrix.Rotation(a * RAD, 4, 'Y')
Sx = lambda s: Matrix.Scale(s, 4, V(1, 0, 0))


# ------------------------------------------------------------------------------------------------ klocki
def wal(S, x, y, prof, n=32, mat='lakier', maty=None, a0=0, a1=360, z=0):
    S.M = T((x, y, z))
    S.toczona(prof, n, mat, maty=maty, a0=a0, a1=a1)
    S.M = None


def walec(S, x, y, r, z0, z1, mat='lakier', gora=None, n=32, f=0.4):
    wal(S, x, y, [(r, z0), (r, z1 - f), (r - f, z1), (0, z1)], n, mat, [mat, mat, gora or mat])


def kopula(S, x, y, r, z, h, mat='lakier', n=32, k=8):
    wal(S, x, y, [(r * math.cos(a * 90 / k * RAD), z + h * math.sin(a * 90 / k * RAD)) for a in range(k + 1)], n, mat)


def blok(S, x0, x1, y0, y1, z0, z1, mat='lakier', gora='dach', f=1.2, okna=0):
    """Budynek ze ściętymi narożami; `okna` — tyle pasów szkła na wysokości."""
    S.skrzynka(x0, x1, y0, y1, z0, z1, mat, gora=gora, f=f)
    h = (z1 - z0) / max(okna, 1)
    for k in range(okna):
        S.skrzynka(x0 - 0.12, x1 + 0.12, y0 - 0.12, y1 + 0.12, z0 + h * (k + 0.36), z0 + h * (k + 0.78), 'okno', gora='brak', f=f)


def luk_hali(S, x0, x1, y0, y1, z, h, mat='lakier', czolo='lakier', osx=True, n=14, zebra=0):
    """Hala o łukowym dachu; `osx` — grzbiet wzdłuż X."""
    b0, b1 = (y0, y1) if osx else (x0, x1)

    def pkt(u, t):
        b, zz = b0 + (b1 - b0) * (0.5 - 0.5 * math.cos(math.pi * t)), z + h * math.sin(math.pi * t) ** 0.75
        return V(u, b, zz) if osx else V(b, u, zz)
    e0, e1 = (x0, x1) if osx else (y1, y0)
    r = lambda u, dz=0: [pkt(u, i / n) + V(0, 0, dz) for i in range(n + 1)]
    S.loft([r(e1), r(e0)], mat, zamk=False)
    S.grupa()
    S.f(r(e0), czolo)
    S.f(list(reversed(r(e1))), czolo)
    d = 0.35 if e1 > e0 else -0.35
    for k in range(zebra):
        u = e0 + (e1 - e0) * (k + 0.5) / zebra
        S.loft([r(u + d, 0.25), r(u - d, 0.25)], 'rama', zamk=False)


def rura(S, pts, r, mat='metal', n=10):
    S.rura(pts, r, n=n, mat=mat, kap0=True, kap1=True)


def kula(S, x, y, z, r, mat='lisc', n=10, sz=1.0):
    wal(S, x, y, [(r * math.cos(a), z + sz * r * math.sin(a)) for a in [(-90 + 30 * k) * RAD for k in range(7)]], n, mat)


def drzewo(S, x, y, h=11):
    rura(S, [V(x, y, 0), V(x, y, h * 0.5)], 0.35, 'drewno', 5)
    kula(S, x, y, h * 0.62, h * 0.36, 'lisc', 9, 1.05)


def plyta(S, dl, gl, mat='nawierzchnia'):
    x, y = dl / 2, gl / 2
    S.skrzynka(-x + 0.2, x - 0.2, -y + 0.2, y - 0.2, 0, 0.5, mat)
    for x0, x1, y0, y1 in ((-x, x, y - 0.8, y), (-x, -x + 0.8, -y, y), (x - 0.8, x, -y, y), (-x, -6, -y, -y + 0.8), (6, x, -y, -y + 0.8)):
        S.skrzynka(x0, x1, y0, y1, 0, 1.6, 'okladzina-2')


def dysk(S, x, y, r0, r1, z, mat, n=40):
    S.M = T((x, y, 0))
    S.pierscien(r0, r1, z, n, mat)
    S.M = None


def pochyly(S, p0, p1, w, h, mat='lakier', nogi=0):
    p0, p1 = V(*p0), V(*p1)
    S.belka(p0, p1, w, h, mat, kap=True)
    for k in range(nogi):
        q = p0.lerp(p1, (k + 0.5) / nogi)
        if q.z > 3:
            S.belka(q - V(0, 0, h / 2), V(q.x, q.y, 0), 0.7, 0.7, 'rama')


def slup(S, x, y, z0, z1, a=0.8, mat='rama'):
    S.belka(V(x, y, z0), V(x, y, z1), a, a, mat)


def kwadrat(x, y, a, z):
    return [V(x + sx * a, y + sy * a, z) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]


# ------------------------------------------------------------------------------------------------ energia
def mala_elektrownia(S):
    plyta(S, 52, 52)
    wal(S, -9, 8, [(12, 0.5), (12, 5), (11, 6.2), (9.6, 6.2)], maty=['lakier', 'zloto', 'dach'])
    wal(S, -9, 8, [(9.6, 6.2), (9.6, 9)], mat='okno')
    kopula(S, -9, 8, 9.6, 9, 6.5)
    walec(S, -9, 8, 2.4, 15, 16.6, 'rama')
    wal(S, 14, 11, [(8.2, 1.5), (6.6, 8), (5.5, 15), (5.6, 20), (6.4, 25), (5.7, 25), (5.0, 19)], maty=['lakier', 'lakier', 'lakier', 'zloto', 'rama', 'rama'])
    wal(S, 14, 11, [(8.2, 0.5), (8.2, 1.5)], mat='zar')
    blok(S, 2, 22, -20, -8, 0.5, 9)
    for x in (6, 13):
        S.skrzynka(x, x + 4, -20.3, -19.9, 0.5, 5.5, 'metal')
    rura(S, [V(-9, -3, 3), V(-9, -12, 3), V(3, -14, 3)], 1.1)
    rura(S, [V(2, 10, 4), V(7, 11, 4)], 1.3)


def farma_sloneczna(S):
    plyta(S, 104, 78, 'murawa')
    S.skrzynka(-3, 3, -38, 34, 0.5, 0.7, 'nawierzchnia')
    a, b = V(0, -3.6, -2.1), V(0, 3.6, 2.1)
    for r in range(5):
        for k in range(8):
            x, y = (k - 3.5) * 11.4 + (3.5 if k > 3 else -3.5), -26 + r * 13.5
            slup(S, x, y, 0.5, 3.6, 0.6)
            c = V(x, y, 3.8)
            q = [c + V(-5.2, 0, 0) + a, c + V(5.2, 0, 0) + a, c + V(5.2, 0, 0) + b, c + V(-5.2, 0, 0) + b]
            S.grupa()
            S.f(q, 'solar')
            S.f([p - V(0, -0.1, 0.25) for p in reversed(q)], 'rama')
            S.belka(q[0], q[1], 0.35, 0.35, 'lakier')
            S.belka(q[3], q[2], 0.35, 0.35, 'zloto')


def magazyn_energii(S):
    plyta(S, 52, 52)
    S.skrzynka(-20, 20, -11, 21, 0.5, 2.2, 'rama', f=1.5)
    prof = [(4.1, 2.2), (4.1, 5), (4.25, 5), (4.25, 5.7), (4.1, 5.7), (4.1, 9), (4.25, 9), (4.25, 9.7), (4.1, 9.7), (4.1, 12), (3.2, 13.6), (1.6, 14.3), (0, 14.3)]
    maty = ['lakier', 'tafla', 'tafla', 'tafla', 'lakier', 'tafla', 'tafla', 'tafla', 'lakier', 'lakier', 'rama', 'zloto']
    for i in range(3):
        for j in range(3):
            wal(S, (i - 1) * 12.6, -4.5 + j * 9.8, prof, 24, maty=maty)
    blok(S, -20, -6, -22, -15, 0.5, 6, okna=1)
    rura(S, [V(-4, -18, 1.4), V(18, -18, 1.4), V(18, -11, 1.4)], 0.8, 'tafla')


# ------------------------------------------------------------------------------------------------ woda, odpady, żywność
def ujecie_wody(S):
    plyta(S, 78, 52)
    luk_hali(S, -33, 9, -8, 14, 0.5, 14, zebra=4)
    for k in range(3):
        y = -5 + k * 8
        rura(S, [V(9, y, 4), V(17, y, 4), V(23, y + 3, 2), V(38, y + 5, 0.6)], 1.9, 'metal', 14)
        S.belka(V(17, y, 0.5), V(17, y, 3), 4.6, 1.4, 'rama')
        x = 9 + k * 7                                        # śruby Archimedesa podnoszące wodę
        pochyly(S, (x, -24, 1), (x, -11, 8), 4.4, 1.2, 'rama')
        rura(S, [V(x, -24, 2.6), V(x, -11, 9.6)], 1.7, 'lakier', 10)
    for x in (-24, -8):
        walec(S, x, -17, 6.4, 0.5, 8, gora='dach')
        wal(S, x, -17, [(6.5, 5.6), (6.5, 6.2)], mat='zloto')


def oczyszczalnia(S):
    plyta(S, 104, 104)
    for x, y in ((-30, -28), (8, -28), (-30, 10)):
        wal(S, x, y, [(17, 0.5), (17, 3.4), (15.8, 3.4), (15.8, 2.4)], 48, maty=['lakier', 'zloto', 'lakier'])
        dysk(S, x, y, 0, 15.8, 2.5, 'woda', 48)
        walec(S, x, y, 2.4, 2.4, 5, 'rama')
        S.belka(V(x, y, 4.6), V(x + 16, y + 4.5, 4.6), 1.6, 0.7, 'lakier', kap=True)
        S.belka(V(x + 1, y + 1, 5.3), V(x + 16, y + 5.4, 5.3), 0.15, 0.9, 'zloto')
    for k in range(3):                                       # komory fermentacji: białe jaja
        prof = [(3.2, 0.5), (6.6, 5), (7.6, 10), (7.0, 15), (5.0, 20), (2.6, 23.5), (2.6, 25), (0, 25)]
        wal(S, 12 + k * 15.5, 34, prof, 28, maty=['lakier'] * 5 + ['zloto', 'rama'])
        S.skrzynka(8 + k * 13.5, 20 + k * 13.5, -4, 19, 0.5, 2.6, 'lakier', gora='woda')
    S.belka(V(8, 34, 25.4), V(47, 34, 25.4), 2, 0.6, 'rama', kap=True)
    rura(S, [V(47, 34, 25), V(47, 34, 0.5)], 1.6, 'rama')
    blok(S, 32, 48, -46, -24, 0.5, 8, okna=2)
    luk_hali(S, -46, -12, 36, 48, 0.5, 9, zebra=3)


def odzysk(S):
    plyta(S, 104, 78)
    luk_hali(S, -40, 16, -4, 34, 0.5, 21, zebra=5)
    for k in range(3):
        S.skrzynka(-34 + k * 16, -25 + k * 16, -4.6, -3.4, 0.5, 8, 'rama')
        S.skrzynka(-33.4 + k * 16, -25.6 + k * 16, -4.8, -4.6, 0.5, 7.2, 'metal')
    pochyly(S, (16, 15, 12), (38, 15, 22), 3.4, 2.6, 'lakier', 3)
    for k in range(2):
        x = 30 + k * 13
        wal(S, x, 15, [(2, 6), (5.6, 11), (5.6, 22), (5, 23), (0, 23)], 24, maty=['rama', 'lakier', 'lakier', 'dach'])
        for sx, sy in ((-1, -1), (1, 1), (1, -1), (-1, 1)):
            slup(S, x + 4 * sx, 15 + 4 * sy, 0, 11)
    for i, m in enumerate(('zloto', 'tafla', 'metal', 'zielone')):
        for k in range(3):
            S.skrzynka(-40 + i * 11, -32 + i * 11, -30 + k * 5, -26 + k * 5, 0.5, 3.4 + (k % 2) * 2.8, m, f=0.2)
    for x in (12, 46):
        slup(S, x, -31, 0, 15, 1.2)
        slup(S, x, -12, 0, 15, 1.2)
        S.belka(V(x, -32, 15), V(x, -11, 15), 1.4, 1.6, 'rama', kap=True)
    S.belka(V(11, -22, 16.6), V(47, -22, 16.6), 2.2, 2, 'zloto', kap=True)
    rura(S, [V(26, -22, 16), V(26, -22, 7)], 0.3, 'rama')
    kula(S, 26, -22, 5.6, 2, 'rama')
    wal(S, 29, -22, [(9, 0.6), (4, 4), (0, 5.4)], 14, 'zwir')


def szklarnie(S):
    plyta(S, 104, 78)
    for k in range(4):
        x0 = -48 + k * 16.4
        luk_hali(S, x0, x0 + 14.6, -30, 32, 0.8, 9, 'tafla', 'tafla', osx=False, zebra=9)
        S.skrzynka(x0 - 0.2, x0 + 14.8, -30.2, 32.2, 0.5, 1.6, 'lakier', gora='murawa')
    for k in range(7):                                       # wieża upraw: tarasy zieleni między pasami szkła
        blok(S, 23, 45, 4, 24, 0.5 + k * 5.2, 3.3 + k * 5.2, 'lakier', 'lisc', f=2)
        S.skrzynka(24, 44, 5, 23, 3.3 + k * 5.2, 5.7 + k * 5.2, 'tafla', gora='brak', f=1.8)
    S.skrzynka(23, 45, 4, 24, 36.9, 38.4, 'zloto', gora='dach', f=2)
    for x in (27, 40):
        walec(S, x, -20, 5.4, 0.5, 11, 'lakier', 'dach')
        wal(S, x, -20, [(5.5, 8), (5.5, 8.7)], mat='woda')


# ------------------------------------------------------------------------------------------------ usługi
def przychodnia(S):
    plyta(S, 52, 52)
    blok(S, -20, 16, 0, 20, 0.5, 9.5, okna=2, f=3)
    blok(S, -20, -4, -16, 2, 0.5, 9.5, okna=2, f=3)
    walec(S, 6, 10, 8.5, 9.5, 11.4, 'rama', 'nawierzchnia')
    dysk(S, 6, 10, 6, 7, 11.55, 'zielone')
    S.skrzynka(4.4, 7.6, 5.6, 14.4, 11.4, 11.6, 'zielone')
    S.skrzynka(1.6, 10.4, 8.4, 11.6, 11.4, 11.62, 'zielone')
    S.skrzynka(-2, 14, -11, 0, 4.4, 5.2, 'lakier', f=0.3, spod='lakier')
    S.skrzynka(-2.2, 14.2, -11.2, -10.8, 4.6, 5.0, 'zielone')
    slup(S, 1, -9.6, 0, 4.4)
    slup(S, 11, -9.6, 0, 4.4)
    S.skrzynka(2, 10, -0.3, 0, 0.5, 4.2, 'drzwi')
    drzewo(S, 20, -18, 9)
    drzewo(S, 20, -8, 8)


def posterunek(S):
    plyta(S, 52, 26)
    blok(S, -20, 0, -3, 10, 0.5, 9, okna=2, f=2)
    blok(S, 0, 18, -3, 10, 0.5, 6, f=1.5)
    for x in (4.5, 12.5):
        S.skrzynka(x - 2.8, x + 2.8, -3.3, -2.9, 0.5, 4.6, 'metal')
    S.skrzynka(-15, -6, -7, -3, 3.8, 4.5, 'lakier', f=0.2, spod='lakier')
    S.skrzynka(-15.1, -5.9, -7.1, -6.8, 3.95, 4.3, 'niebieskie')
    rura(S, [V(-16, 6, 9), V(-16, 6, 21)], 0.5, 'rama', 6)
    walec(S, -16, 6, 1.0, 19, 20.6, 'niebieskie')
    walec(S, 9, 4, 4.4, 6, 6.9, 'rama', 'nawierzchnia')
    dysk(S, 9, 4, 2.6, 3.2, 7.0, 'niebieskie')


def szkola(S):
    plyta(S, 104, 78, 'murawa')
    blok(S, -44, 20, 14, 30, 0.5, 13, okna=3, f=3)
    blok(S, -44, -29, -18, 16, 0.5, 9.5, okna=2, f=3)
    luk_hali(S, 24, 48, 4, 34, 0.5, 15, osx=False, zebra=4)
    S.skrzynka(-26, 18, -16, 12, 0.5, 0.75, 'nawierzchnia')
    S.skrzynka(-13, 1, 4, 14, 4.6, 5.6, 'zloto', f=0.3, spod='lakier')
    slup(S, -11, 5, 0, 4.6)
    slup(S, -1, 5, 0, 4.6)
    S.M = T((24, -20, 0)) @ Sx(1.75)                         # bieżnia z boiskiem
    S.pierscien(8.4, 12.5, 0.8, 40, 'zar')
    S.pierscien(0, 8.3, 0.75, 40, 'murawa')
    S.M = None
    for x, y in ((-20, -26), (-32, -28), (-8, -28), (-46, -30), (48, -4), (-20, -4), (-20, 6)):
        drzewo(S, x, y, 9)
    walec(S, -36.5, 22, 5, 13, 17, 'lakier', 'dach')
    kopula(S, -36.5, 22, 4.4, 17, 4, 'tafla')


def uczelnia(S):
    plyta(S, 156, 104, 'murawa')
    walec(S, 0, 14, 21, 0.5, 16, 'lakier', 'dach', 48, 1.2)
    for z in (4, 9):
        wal(S, 0, 14, [(21.2, z), (21.2, z + 3)], 48, 'okno')
    wal(S, 0, 14, [(15, 15.8), (15, 19)], 40, 'okno')
    kopula(S, 0, 14, 15.4, 19, 11, 'lakier', 40)
    walec(S, 0, 14, 3, 29, 32, 'zloto')
    for zn, a0, a1 in ((-1, 150, 232), (1, -52, 30)):        # dwa łukowe skrzydła wokół rotundy
        S.M = T((0, 14, 0))
        S.lukowa([(44, 0.5), (58, 0.5), (58, 14), (57, 15), (45, 15), (44, 14)], a0, a1, 18, 'lakier', maty={0: None, 3: 'dach'}, zaok=3)
        for k in range(3):
            z = 2 + k * 4.4
            S.lukowa([(43.85, z), (58.15, z), (58.15, z + 2.4), (43.85, z + 2.4)], a0 + 3, a1 - 3, 18, 'okno', maty={0: None, 2: None})
        S.M = None
        S.belka(V(zn * 20, 14, 9), V(zn * 45, 14, 9), 4, 3.4, 'okno')
        S.belka(V(zn * 20, 14, 10.9), V(zn * 45, 14, 10.9), 4.6, 0.6, 'lakier')
    P = lambda z, a: kwadrat(62, 36, a, z)
    S.loft([P(0.5, 5.5), P(20, 4.6), P(52, 3.6)], 'lakier', gl=False)
    S.loft([P(52, 3.8), P(57, 3.8)], 'okno', gl=False)
    S.loft([P(57, 4.2), P(58.4, 4.2)], 'zloto', kap1='dach', gl=False)
    walec(S, -62, 38, 9, 0.5, 12, 'lakier', 'dach')          # obserwatorium
    kopula(S, -62, 38, 8, 12, 8.5, 'metal')
    S.belka(V(-62, 34, 18), V(-62, 25, 22), 2, 2, 'rama')
    dysk(S, 0, -26, 0, 15, 0.7, 'nawierzchnia')
    dysk(S, 0, -26, 8, 9, 0.85, 'zloto')
    S.skrzynka(-5, 5, -51, -26, 0.5, 0.72, 'nawierzchnia')
    S.skrzynka(-7, 7, -10, -5, 0.5, 6.5, 'lakier', f=0.5)
    S.skrzynka(-5, 5, -10.3, -9.9, 0.5, 5.4, 'drzwi')
    for x, y in ((-26, -36), (26, -36), (-40, -42), (40, -42), (-22, -22), (22, -22), (-66, -40), (66, -40)):
        drzewo(S, x, y, 11)


def baza_techniczna(S):
    plyta(S, 78, 52)
    blok(S, -34, 12, 4, 22, 0.5, 9.5, f=1.6)
    for k in range(5):
        S.skrzynka(-32 + k * 9, -25 + k * 9, 3.6, 4, 0.5, 7, 'zloto')
        S.skrzynka(-32 + k * 9, -25 + k * 9, 3.5, 3.7, 4, 5, 'okno')
    kopula(S, 25, 10, 11.5, 2, 11, 'lakier', 32, 8)
    wal(S, 25, 10, [(11.5, 0.5), (11.5, 2)], 32, 'rama')
    S.skrzynka(21, 29, -3, 2, 0.5, 6, 'rama', f=0.4)
    for k in range(4):                                       # wiaty ładowania śmieciarek i pługów
        x = -28 + k * 11
        slup(S, x, -14, 0, 5)
        S.skrzynka(x - 4.4, x + 4.4, -18, -10, 5, 5.5, 'solar', f=0.1, spod='lakier')
    rura(S, [V(14, 18, 0.5), V(14, 18, 24)], 0.6, 'rama', 6)
    walec(S, 14, 18, 1.2, 22, 24, 'lampa')


# ------------------------------------------------------------------------------------------------ władza, pieniądze, kultura
def ratusz(S):
    plyta(S, 104, 104)
    for r, z in ((31, 1.4), (28.5, 2.4), (26, 3.4)):
        walec(S, 0, 16, r, 0.5, z, 'okladzina', 'nawierzchnia', 48, 0.1)
    c = V(0, 16, 0)
    for a0, a1 in ((-64, 62), (118, 244)):                   # łukowe skrzydła obejmują plac od frontu
        S.M = T(c)
        S.lukowa([(31, 0.5), (45, 0.5), (45, 17), (43.6, 18), (32.4, 18), (31, 17)], a0, a1, 22, 'lakier', maty={0: None, 3: 'dach'}, zaok=2.5)
        S.lukowa([(30.8, 5), (45.2, 5), (45.2, 14.5), (30.8, 14.5)], a0 + 3, a1 - 3, 22, 'okno', maty={0: None, 2: None})
        for k in range(12):
            a = a0 + 5 + (a1 - a0 - 10) * k / 11
            S.lukowa([(30.4, 3), (45.6, 3), (45.6, 17.2), (30.4, 17.2)], a - 0.6, a + 0.6, 1, 'lakier', maty={0: None})
        S.lukowa([(30.7, 15.2), (45.3, 15.2), (45.3, 15.9), (30.7, 15.9)], a0 + 2, a1 - 2, 22, 'zloto', maty={0: None, 2: None})
        S.M = None
    wal(S, 0, 16, [(15.5, 3.4), (12.5, 9), (10.4, 18), (9.2, 32), (8.4, 48), (8.0, 62)], 36)
    wal(S, 0, 16, [(8.5, 50), (8.2, 60)], 36, 'okno')
    wal(S, 0, 16, [(9.6, 62), (10.2, 64), (10.2, 66), (0, 66)], 36, maty=['lakier', 'zloto', 'dach'])
    for k in range(8):                                       # żebra wieży i złota korona
        a = k * 45 * RAD
        q = V(math.cos(a), math.sin(a), 0)
        S.belka(c + q * 9.4 + V(0, 0, 66), c + q * 7.2 + V(0, 0, 76), 0.9, 1.6, 'zloto', kap=True)
        S.belka(c + q * 15.8 + V(0, 0, 3), c + q * 9.8 + V(0, 0, 30), 1.0, 2.2, 'rama')
        S.belka(c + q * 9.8 + V(0, 0, 30), c + q * 8.8 + V(0, 0, 62), 1.0, 1.6, 'rama')
    walec(S, 0, 16, 4.6, 66, 71, 'okno', 'zloto')
    dysk(S, 0, -30, 9, 10, 0.75, 'zloto')
    dysk(S, 0, -30, 0, 6, 0.8, 'woda')
    S.skrzynka(-6, 6, -4, 3, 3.4, 11, 'lakier', f=0.8)
    S.skrzynka(-3.4, 3.4, -4.3, -3.9, 3.4, 9, 'drzwi')
    S.loft([[V(-8, -20, 0.5), V(8, -20, 0.5)], [V(-8, -9, 3.5), V(8, -9, 3.5)]], 'nawierzchnia', zamk=False)


def bank(S):
    plyta(S, 52, 52)
    blok(S, -20, 20, -10, 20, 0.5, 13, f=2.4)
    for k in range(9):
        x = -18 + k * 4.5
        if abs(x) > 8:
            S.skrzynka(x - 0.7, x + 0.7, -11.4, -10, 0.5, 11.5, 'lakier', f=0.3)
    S.skrzynka(-19, -8.6, -10.25, -9.9, 1.5, 10.5, 'okno')
    S.skrzynka(8.6, 19, -10.25, -9.9, 1.5, 10.5, 'okno')
    M = T((0, -10, 7.4)) @ Rx(90)                            # portal jak okrągłe drzwi skarbca
    S.M = M
    S.toczona([(8.2, 0), (8.2, 2.2), (7.2, 2.8), (6.2, 2.8), (6.2, 1.2)], 40, 'rama', maty=['rama', 'zloto', 'zloto', 'rama'])
    S.pierscien(3.4, 6.2, 1.2, 40, 'metal')
    S.toczona([(3.4, 1.2), (3.4, 1.9), (0, 1.9)], 32, 'zloto', maty=['rama', 'zloto'])
    for k in range(8):
        S.M = M @ Rz(k * 45)
        S.skrzynka(3.4, 6.2, -0.45, 0.45, 1.2, 1.8, 'rama')
    S.M = None
    blok(S, -13, -1, -2, 16, 13, 58, okna=13, f=1.6)
    blok(S, 1, 13, -4, 14, 13, 66, okna=15, f=1.6)
    S.skrzynka(-1.1, 1.1, -3, 15, 13, 62, 'zloto')


def dom_kultury(S):
    plyta(S, 104, 78)
    S.skrzynka(-42, 42, -20, 28, 0.5, 4, 'okladzina', gora='nawierzchnia', f=2)
    n = 16
    for y, sk, x in ((20, 1.0, 4), (8, 0.84, 0), (-3, 0.66, -4)):    # trzy żagle dachu, przeszklone czoła
        w = h = 34 * sk

        def ar(s, dy, hh):
            return [V(x + w * s * math.cos(math.pi * j / n), y + dy, 4 + hh * math.sin(math.pi * j / n) ** 0.8) for j in range(n + 1)]
        P = [ar(0.7, 14, h * 0.42), ar(0.94, 4, h * 0.8), ar(1.0, -8, h)]
        S.loft(P, 'lakier', zamk=False)
        S.loft([list(reversed(r)) for r in P], 'okladzina-2', zamk=False)
        S.loft([ar(1.0, -8, h), [p + V(0, -0.5, 0.7) for p in ar(1.0, -8, h)]], 'zloto', zamk=False)
        S.grupa()
        S.f(ar(0.97, -4, h * 0.93), 'okno')
    S.loft([[V(-16, -36, 0.5), V(16, -36, 0.5)], [V(-16, -20, 4), V(16, -20, 4)]], 'nawierzchnia', zamk=False)
    dysk(S, -34, -29, 0, 5.5, 0.9, 'woda')
    dysk(S, 34, -29, 0, 5.5, 0.9, 'woda')
