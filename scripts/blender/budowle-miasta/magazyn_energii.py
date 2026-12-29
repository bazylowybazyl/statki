# -*- coding: utf-8 -*-
"""MAGAZYN ENERGII miasta Terra Nova (budowla osobna, działka 52 × 52 m, `tn-bo-magazyn-energii`).

  blender --factory-startup -b --python scripts/blender/budowle-miasta/magazyn_energii.py -- <katalog oddania>

Z góry komora na baterie: w białej tacy leżą trzy ogniwa ze złotym biegunem plus, na zmianę w lewo i w prawo, jak w każdym urządzeniu.
Na wierzchu każdego jest pasek naładowania z sześciu pól. Zapala je gospodarka (`stanyBudowli.js`) numerem stanu: 0 — wszystkie (podgląd
bez gry), 1 — żadne, 2…7 — od jednego do sześciu; samotne ostatnie pole jest bursztynowe. Czwarte miejsce stoi puste, ze sprężyną
i stykiem na wierzchu: wejdzie tu dokupiona bateria (`M_modul_bateria`).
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
B = Budowla('13', 'magazyn-energii', 'Magazyn energii', (52.0, 52.0), 30.0, (8000, 1600))
R, L, NOS = 4.2, 30.0, 1.5                                  # ogniwo: promień, długość, wystający biegun plus
X0, X1, Y0, Y1 = -24.1, 11.1, -15.1, 23.9                   # taca
W0, W1 = X0 + 1.1, X1 - 1.1                                 # wnętrze między ścianami styków
GNIAZDA = [(18.7, -1), (9.2, 1), (-0.3, -1), (-9.8, 1)]     # (y, w którą stronę plus); ostatnie puste
ZT, ZS = 0.9, 7.3                                           # dno tacy, wierzch ścian ze stykami
ZB = ZT + 0.5 + R                                           # oś ogniw
POLA, PA, PB = 6, 4.6, 23.6                                 # pasek naładowania: ile pól, od i do wzdłuż ogniwa
WJAZD = (11.4, 19.4)
DX0, DX1, DY0, DY1, DH = 12.0, 24.4, 11.4, 23.9, 5.6        # dom falowników


def uklad(y, zn):
    """Układ ogniwa: Z wzdłuż osi od bieguna minus (0) do plus (L), wierzch pod kątem 180°."""
    return T((W0 + W1) / 2 - zn * 0.1, y, ZB) @ Rz(0 if zn > 0 else 180) @ Matrix.Rotation(90 * RAD, 4, 'Y') @ T(0, 0, -L / 2)


def plytka(S, z0, z1, polk, r0, r1, m, mat, dz=0.16, faza=1.8):
    """Wypukła płytka po łuku ogniwa: 180° ± polk, wierzch na r1, skosy brzegów schodzą do r0."""
    kat = [(-polk - faza, r0)] + [(-polk + 2 * polk * i / m, r1) for i in range(m + 1)] + [(polk + faza, r0)]
    ciecie = lambda z, brzeg: [V((r0 if brzeg else r) * math.cos((180 + a) * RAD), (r0 if brzeg else r) * math.sin((180 + a) * RAD), z) for a, r in kat]
    S.loft([ciecie(z0, True), ciecie(z0 + dz, False), ciecie(z1 - dz, False), ciecie(z1, True)], mat, zamk=False)


def bateria(S, lod, y, zn):
    S.M = uklad(y, zn)
    if lod:
        S.toczona([(3.2, 0.1), (R, 0.3), (R, 3.6), (R, 24.6), (R, L - 0.4), (3.6, L), (0, L)], 9, 'lakier', maty=['rama', 'rama', 'lakier', 'zloto-ciche', 'zloto-ciche', 'okladzina-2'], a0=65, a1=295)
        S.toczona([(1.6, L), (1.6, L + NOS), (0, L + NOS)], 6, 'zloto')
        S.toczona([(R + 0.2, PA - 0.5), (R + 0.2, PB + 0.5)], 3, 'rama', a0=140, a1=220)
    else:
        luk = dict(a0=65, a1=295)
        S.toczona([(0, 0.3), (2.75, 0.3), (3.0, 0.0), (3.8, 0.0), (R, 0.4), (R, 3.3)], 20, 'rama', maty=['metal', 'zloto', 'rama', 'rama', 'rama'], **luk)
        S.toczona([(R + 0.05, 3.3), (R + 0.05, 3.7)], 20, 'zloto', **luk)
        S.toczona([(R, 3.7), (R, 24.4)], 20, 'lakier', **luk)
        S.toczona([(R, 24.4), (R, L - 0.5), (3.7, L), (1.9, L)], 20, 'zloto-ciche', maty=['zloto-ciche', 'zloto-ciche', 'okladzina-2'], **luk)
        S.toczona([(R + 0.05, 24.1), (R + 0.05, 24.45)], 20, 'zloto', **luk)
        S.toczona([(1.95, L), (1.95, L + 0.25), (1.6, L + 0.25), (1.6, L + NOS - 0.15), (1.42, L + NOS), (0, L + NOS)], 12, 'zloto', maty=['rama', 'rama', 'zloto', 'zloto', 'zloto'])
        plytka(S, PA - 0.5, PB + 0.5, 37, R - 0.02, R + 0.14, 5, 'rama')
    # znaki na wierzchu: plus na złotym końcu, minus na ciemnym
    r, k = R + (0.2 if lod else 0.06), 2 if lod else 4
    for z, mat, plus in ((27.0, 'rama', True), (1.95, 'lakier', False)):
        S.toczona([(r, z - 0.42), (r, z + 0.42)], k, mat, a0=180 - 21, a1=180 + 21)
        if plus:
            for d in (-1, 1):
                S.toczona([(r, z + min(d * 0.42, d * 1.55)), (r, z + max(d * 0.42, d * 1.55))], 1, mat, a0=180 - 5.8, a1=180 + 5.8)
    S.M = None


def naladowanie(lod):
    """Pola paska: jedno `ruch_ladunek_<n>` na wszystkie ogniwa naraz, widoczne tylko w stanach ze swojej maski."""
    d = (PB - PA) / POLA
    for k in range(1, POLA + 1):
        for nazwa, mat, stany in [('ruch_ladunek_%d' % k, 'ladunek', {0} | set(range(k + 1, 8)) - ({2} if k == 1 else set()))] + ([('ruch_ladunek_niski', 'ladunek-niski', {2})] if k == 1 else []):
            K = Ksztalt()
            for y, zn in GNIAZDA[:3]:
                K.M = uklad(y, zn)
                a, b = PA + (k - 1) * d + 0.2, PA + k * d - 0.2
                if lod:
                    K.toczona([(R + 0.42, a), (R + 0.42, b)], 2, mat, a0=180 - 32, a1=180 + 32)
                else:
                    plytka(K, a, b, 32, R + 0.13, R + 0.3, 4, mat)
            B.dodaj(lod, nazwa, K)
            if not lod:
                B.ruch(nazwa, 'stoi', (0, 0, ZB), (0, 0, 1), cien=False, maska=sum(1 << s for s in stany), opis='Pole paska naładowania; świeci w stanach ze swojej maski.')


def sprezyna(S, M, z0, z1, r0, r1, zwoje=2.4, n4=4):
    """Stożkowa sprężyna styku minus: od ściany (z0, r0) do ogniwa (z1, r1)."""
    S.M = M
    n = round(zwoje * 9)
    S.rura([V((r0 + (r1 - r0) * i / n) * math.cos(i * 40 * RAD), (r0 + (r1 - r0) * i / n) * math.sin(i * 40 * RAD), z0 + (z1 - z0) * i / n) for i in range(n + 1)], 0.17, n=n4, mat='metal')
    S.M = None


def taca(S, lod):
    ob = E.obly(X0, X1, Y0, Y1, 1.7, 1 if lod else 3)
    if lod:
        E.wzdluz(S, ob, [(0, ZP), (0, 2.5), (-0.8, 2.5), (-0.8, ZT)], 'lakier', maty={3: None}, zamk=True, gl=False)
    else:
        E.wzdluz(S, ob, [(0, ZP), (0, ZP + 0.4), (0, 1.75), (0, 1.97), (0, 2.35), (-0.18, 2.55), (-0.3, 2.55), (-0.5, 2.55), (-0.8, 2.55), (-0.8, ZT)], 'lakier',
                 maty={0: 'rama', 2: 'zloto', 6: 'lampa-energii', 9: None}, zamk=True, gl=False)
    S.grupa()
    S.f([V(X0 + 0.5, Y0 + 0.5, ZT), V(X1 - 0.5, Y0 + 0.5, ZT), V(X1 - 0.5, Y1 - 0.5, ZT), V(X0 + 0.5, Y1 - 0.5, ZT)], 'rama')
    for a, b in zip(GNIAZDA, GNIAZDA[1:]):                  # progi między miejscami
        y = (a[0] + b[0]) / 2
        S.skrzynka(W0, W1, y - 0.28, y + 0.28, ZT, 2.0, 'lakier', gora='okladzina-2', boki=dict(E=None, W=None))
    for i, (y, zn) in enumerate(GNIAZDA):
        for s, xa, xb in ((-1, X0 + 0.06, W0), (1, W1, X1 - 0.06)):      # ściany styków
            S.skrzynka(xa, xb, y - 2.7, y + 2.7, ZP if lod else 2.4, ZS, 'lakier', gora='okladzina-2', f=0.0 if lod else 0.2)
            if lod:
                continue
            S.skrzynka(xa + 0.01, xb - 0.01, y - 2.7, y + 2.7, ZT, 2.6, 'okladzina-2', boki={'E' if s > 0 else 'W': None})
            x = W0 + 0.12 if s < 0 else W1 - 0.12
            S.skrzynka(min(x, x - s * -0.12), max(x, x - s * -0.12), y - 2.0, y + 2.0, ZB - 2.0, ZB + 1.35, 'zloto' if s == zn else 'metal')
        # łoże: trzy siodła
        for x in (-18.6, -6.5, 5.6):
            if i < 3:
                S.skrzynka(x - 0.6, x + 0.6, y - 2.75, y + 2.75, ZT, 2.1, 'metal')
            else:
                m = 2 if lod else 6
                luk = [V(0, y + (R + 0.05) * math.sin((-41 + 82 * k / m) * RAD), ZB - (R + 0.05) * math.cos((-41 + 82 * k / m) * RAD)) for k in range(m + 1)]
                P = [V(0, y - 3.3, ZT), V(0, y + 3.3, ZT), V(0, y + 3.3, luk[-1].z)] + list(reversed(luk)) + [V(0, y - 3.3, luk[0].z)]
                S.loft([[p + V(x - 0.6, 0, 0) for p in P], [p + V(x + 0.6, 0, 0) for p in P]], 'metal', gl=False, kap0='metal', kap1='metal')
    # łączniki szeregowe na ścianach styków: plus jednego ogniwa z minusem następnego
    for i in range(3):
        x = (X0 + W0) / 2 if i % 2 == 0 else (W1 + X1) / 2
        ya, yb = GNIAZDA[i][0] + 1.7, GNIAZDA[i + 1][0] - 1.7
        S.skrzynka(x - 0.46, x + 0.46, yb, ya, ZS + (0.02 if lod else 0.1), ZS + 0.36, 'zloto', spod='zloto')
        if not lod:
            for y in (yb + 0.55, ya - 0.55):
                S.skrzynka(x - 0.62, x + 0.62, y - 0.3, y + 0.3, ZS, ZS + 0.5, 'rama')
    # puste miejsce: szyna obejściowa po dnie, sprężyna i styk czekają na ogniwo
    y = GNIAZDA[3][0]
    S.skrzynka(W0 + 0.2, W1 - 0.2, y - 0.42, y + 0.42, ZT, ZT + 0.32, 'zloto')
    if lod:
        return
    for i, (yy, zn) in enumerate(GNIAZDA):
        M = uklad(yy, zn)
        sprezyna(S, M, -1.28, 1.5 if i == 3 else 0.28, 2.6, 1.7, 2.4 if i == 3 else 1.7, 4 if i == 3 else 3)
    for x in (W0 + 0.35, W1 - 0.35):
        S.belka(V(x, y, ZT + 0.2), V(x, y, ZB - 1.8), 0.84, 0.2, 'zloto')


def bateriePlac(S, lod):
    for y, zn in GNIAZDA[:3]:
        bateria(S, lod, y, zn)


def falowniki(S, lod):
    """Dom falowników z wentylatorami, szyny prądowe od skrajnych styków, dwa transformatory i miejsce na trzeci."""
    E.budynek(S, lod, DX0, DX1, DY0, DY1, DH, r=1.4, f=0.6, mat='lakier')
    ob = E.obly(DX0, DX1, DY0, DY1, 1.4, 3)
    if not lod:
        E.pas_sciany(S, ob, DH - 1.05, DH - 0.88, 0.08, 'zloto', zamk=True)
        E.pas_sciany(S, ob, ZP, ZP + 0.35, 0.1, 'rama', zamk=True, spod=False)
        for x in (15.0, 16.7):                              # wrota serwisowe od strony wjazdu
            S.tafla([V(x - 0.8, DY0 - 0.1, ZP + 0.05), V(x + 0.8, DY0 - 0.1, ZP + 0.05), V(x + 0.8, DY0 - 0.1, 3.4), V(x - 0.8, DY0 - 0.1, 3.4)], 'drzwi')
        S.skrzynka(13.9, 17.8, DY0 - 0.07, DY0 + 0.1, ZP, 3.75, 'rama', boki=dict(N=None))
        S.skrzynka(13.7, 18.0, DY0 - 1.0, DY0 + 0.1, 3.8, 4.02, 'lakier', gora='zloto', spod='lampa')
    for k in range(2):                                      # żaluzje: front i prawy bok
        S.M = None if k == 0 else T(DX1, 17.6) @ Rz(90) @ T(-21.2, -DY0)
        S.skrzynka(19.0, 23.4, DY0 - 0.12, DY0 + 0.05, 1.0, 3.9, 'rama', boki=dict(N=None))
        if not lod:
            for i in range(5):
                S.skrzynka(19.2, 23.2, DY0 - 0.3, DY0 - 0.12, 1.2 + i * 0.54, 1.42 + i * 0.54, 'metal', boki=dict(N=None))
    S.M = None
    for k in range(4):
        E.wentylator(S, B, lod, k + 1, 15.4 + 5.6 * (k % 2), 15.0 + 5.4 * (k // 2), DH - 0.42, 1.75, 0.75, okres=(2.3, 2.7, 2.5, 2.2)[k])
    # minus pierwszego ogniwa: krótki most ze ściany na dach; plus ostatniego: szyna na izolatorach wzdłuż tacy
    y0, y3, xs, zs = GNIAZDA[0][0], GNIAZDA[3][0], 12.6, 4.4
    S.skrzynka((W1 + X1) / 2 - 0.46, 13.3, y0 - 0.46, y0 + 0.46, ZS + 0.1, ZS + 0.36, 'zloto', spod='zloto')
    S.belka(V(13.0, y0, DH - 0.4), V(13.0, y0, ZS + 0.2), 0.6, 0.92, 'zloto')
    S.skrzynka((W1 + X1) / 2 - 0.46, xs + 0.46, y3 - 0.46, y3 + 0.46, ZS + 0.1, ZS + 0.36, 'zloto', spod='zloto')
    S.belka(V(xs + 0.16, y3, zs), V(xs + 0.16, y3, ZS + 0.2), 0.6, 0.92, 'zloto')
    S.skrzynka(xs - 0.42, xs + 0.42, y3 - 0.46, DY0 + 0.1, zs - 0.14, zs + 0.14, 'zloto', spod='zloto', boki=dict(N=None))
    for y in (y3 + 1.4, -2.6, 4.0, 9.4):
        if lod:
            S.belka(V(xs, y, ZP), V(xs, y, zs - 0.1), 0.4, 0.4, 'rama')
            continue
        S.belka(V(xs, y, ZP), V(xs, y, 2.9), 0.42, 0.42, 'rama')
        S.M = T(xs, y, 2.9)
        S.toczona([(0.42, 0.0), (0.2, 0.3), (0.42, 0.42), (0.2, 0.72), (0.42, 0.84), (0.22, 1.2), (0.5, 1.36)], 6, 'okladzina-3', gl=False)
        S.M = None
    for y in (4.4, -2.6):
        E.transformator(S, lod, 21.2, y, 90, 1.0)
    E.kanal(S, lod, (21.2, DY0 - 0.1), (21.2, 7.4), w=1.2)
    if not lod:
        for y in (4.4, -2.6):
            for d in (-1.05, 0, 1.05):
                S.pret(V(21.2, y + d, 4.15), V(24.3, y + d, 2.7), 0.05, 'rama')
        S.skrzynka(23.7, 24.9, -5.0, 6.8, ZP, ZP + 1.0, 'metal', gora='rama', f=0.1)
        for y in (4.4, -2.6):
            for d in (-1.05, 0, 1.05):
                E.izolator(S, 24.3, y + d, ZP + 1.0, 1.5)
    # płyta pod trzeci transformator: przepusty kabli pod klapami, pasy na brzegu
    S.skrzynka(18.7, 23.7, -12.6, -7.6, ZP, ZP + 0.3, 'rama', f=0.0 if lod else 0.1)
    if not lod:
        S.tafla([V(18.95, -12.35, ZP + 0.32), V(23.45, -12.35, ZP + 0.32), V(23.45, -7.85, ZP + 0.32), V(18.95, -7.85, ZP + 0.32)], 'pasy')
        for y in (-11.4, -10.1, -8.8):
            S.skrzynka(20.6, 21.8, y - 0.4, y + 0.4, ZP + 0.3, ZP + 0.48, 'metal')


def sterownia(S, lod):
    """Za szybą dyżurka: tablica z czterema paskami naładowania, pulpity, dwoje ludzi i robot."""
    x0, x1, y0, y1, h = -23.6, -10.6, -23.4, -16.3, 5.0
    ob = E.obly(x0, x1, y0, y1, 0.8, 1 if lod else 3)
    pier = lambda d, z: [V(*p, z) for p in (E.odsun(ob, d, True) if d else ob)]
    S.loft([pier(-0.1, h - 1.0), pier(0.5, h - 0.75), pier(0.62, h - 0.4), pier(0.3, h)], 'lakier', kap1='dach', maty=lambda i, j: 'zloto' if i == 1 and not lod else 'lakier')
    if lod:
        for x in (-20.4, -15.6):
            S.tafla([V(x - 1.8, -20.75, h + 0.25), V(x + 1.8, -20.75, h + 0.25), V(x + 1.8, -18.85, h + 0.25), V(x - 1.8, -18.85, h + 0.25)], 'szklo-hali')
        S.skrzynka(x0, x1, y0, y1, ZP, h - 0.9, 'lakier', gora='brak')
        S.tafla([V(x0 + 0.5, y0 - 0.12, 0.6), V(x1 - 0.5, y0 - 0.12, 0.6), V(x1 - 0.5, y0 - 0.12, h - 1.1), V(x0 + 0.5, y0 - 0.12, h - 1.1)], 'szklo-hali')
        E.portal(S, B, lod, T(x1 + 1.0, -18.2) @ Rz(90), glebia=1.1, w=1.5, zg=2.7)
        return
    zc = h - 1.0
    for x in (-21.6, -18.6, -15.6, -12.6):
        B.lampa(x, -20.2, zc - 0.3)
    for x in (-20.4, -15.6):                                # świetliki nad pulpitami
        S.skrzynka(x - 1.9, x + 1.9, -20.9, -18.7, h - 0.05, h + 0.2, 'rama', gora='brak')
        for d in (-0.9, 0.9):
            S.tafla([V(x + d - 0.85, -20.75, h + 0.21), V(x + d + 0.85, -20.75, h + 0.21), V(x + d + 0.85, -18.85, h + 0.21), V(x + d - 0.85, -18.85, h + 0.21)], 'szklo-hali')
    for k, (a, b, c, d) in enumerate(((x0, x0 + 0.35, y0, y1), (x1 - 0.35, x1, y0, y1), (x0 + 0.35, x1 - 0.35, y1 - 0.35, y1))):
        srodek = 'EWS'[k]                                   # od środka ściana wnętrza, z zewnątrz zwykły lakier
        S.wn = False
        S.skrzynka(a, b, c, d, ZP, zc, 'lakier', gora='brak', boki={srodek: None})
        S.wn = True
        S.skrzynka(a, b, c, d, ZP, zc, 'lakier', gora='brak', boki={q: None for q in 'NESW' if q != srodek})
    S.wn = True
    a, b, c, d = x0 + 0.35, x1 - 0.35, y0 + 0.1, y1 - 0.35
    S.grupa()
    S.f([V(a, c, ZP + 0.14), V(b, c, ZP + 0.14), V(b, d, ZP + 0.14), V(a, d, ZP + 0.14)], 'okladzina-3')
    S.f([V(a, d, zc - 0.02), V(b, d, zc - 0.02), V(b, c, zc - 0.02), V(a, c, zc - 0.02)], 'okladzina-2')
    S.skrzynka(x0, x1, y0 - 0.05, y0 + 0.2, ZP, 0.62, 'rama')
    n = 5
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        S.tafla([V(p + 0.08, y0 + 0.06, 0.64), V(q - 0.08, y0 + 0.06, 0.64), V(q - 0.08, y0 + 0.06, zc - 0.05), V(p + 0.08, y0 + 0.06, zc - 0.05)], 'szyba')
        S.belka(V(p, y0 + 0.08, 0.6), V(p, y0 + 0.08, zc), 0.12, 0.16, 'rama')
    S.skrzynka(a + 1.0, b - 1.0, -20.4, -20.0, zc - 0.22, zc - 0.1, 'lampa', spod='lampa')
    # tablica: cztery baterie z paskami, ostatnia pusta
    y = d - 0.12
    S.skrzynka(a + 0.6, b - 0.6, y, d + 0.02, 1.35, zc - 0.35, 'rama', boki=dict(N=None))
    pole = lambda xa, xb, za, zb, mat, e: S.f([V(xa, y - e, za), V(xb, y - e, za), V(xb, y - e, zb), V(xa, y - e, zb)], mat)
    for i in range(4):
        xa = a + 1.0 + i * 2.75
        pole(xa, xa + 2.2, 2.35, 3.2, 'lampa-cicha', 0.02)
        pole(xa + 0.07, xa + 2.13, 2.42, 3.13, 'rama', 0.04)
        pole(xa + 2.2, xa + 2.36, 2.6, 2.95, 'lampa-cicha', 0.02)
        for k in range(0 if i == 3 else 5 - i):
            pole(xa + 0.14 + k * 0.39, xa + 0.46 + k * 0.39, 2.5, 3.05, 'lampa-energii', 0.06)
        pole(xa, xa + 2.2, 1.6, 2.1, 'ladunek' if i < 3 else 'rama', 0.02)
    for x in (-20.4, -15.6):                                # pulpity i dyżurni
        S.skrzynka(x - 1.7, x + 1.7, -21.0, -20.2, ZP + 0.14, 1.05, 'lakier', gora='rama', f=0.08)
        S.tafla([V(x - 1.4, -20.9, 1.07), V(x + 1.4, -20.9, 1.07), V(x + 1.4, -20.35, 1.07), V(x - 1.4, -20.35, 1.07)], 'ladunek')
        czlowiek(S, T(x + 0.3, -21.7, ZP + 0.14) @ Rz(180), 3 if x < -18 else 5)
    B.robot(T(-12.6, -19.4, ZP + 0.14) @ Rz(140), 16, 3)
    S.M = None
    S.wn = False
    E.portal(S, B, lod, T(x1 + 1.0, -18.2) @ Rz(90), glebia=1.1, w=1.5, zg=2.7)


def reszta(S, lod):
    E.plac(S, B, lod, 52, 52, wjazdy=[WJAZD], plamy=[(-7.6, -17.2, 3.4)], latarnie=[(10.4, -21.0, 90, 5.2), (24.2, -17.6, -90, 4.8), (18.2, 0.9, -90, 4.4)])
    E.trawnik(S, lod, E.obly(-9.0, 9.4, -24.7, -18.9, 1.4, 1 if lod else 3))
    for k, (x, y, q) in enumerate(((-7.2, -23.0, 1.0), (-4.2, -20.4, 0.8), (-1.0, -23.2, 1.15), (2.4, -20.6, 0.85), (5.2, -23.0, 1.0), (7.6, -20.6, 0.8))):
        E.krzew(S, lod, x, y, q, k)
    if lod:
        return
    B.punkt('M_wjazd_1', (15.4, -24.5, ZP), (0, -1, 0), szerokosc=7.4, wysokosc=6.0)
    B.modul('bateria', -6.5, GNIAZDA[3][0], 35.0, 9.2, 12.0, 'czwarte ogniwo: o jedną trzecią większy zapas')
    B.modul('transformator', 21.2, -10.1, 5.0, 5.0, 6.0, 'trzeci transformator: szybsze oddawanie prądu')
    B.modul('chlodzenie', 0.2, -21.8, 18.0, 5.6, 6.0, 'chłodnie ogniw: mniejsze straty')
    czlowiek(S, T(14.8, -13.6, ZP) @ Rz(30), 1)
    czlowiek(S, T(15.7, -13.1, ZP) @ Rz(-60), 7)
    B.robot(T(16.2, 6.6, ZP) @ Rz(200), 17, 0, cien=3)
    S.M = None


for lod in (0, 1):
    S = Ksztalt()
    for fn in (reszta, taca, bateriePlac, falowniki, sterownia):
        p = S.trojkaty()
        fn(S, lod)
        S.M = None
        print('LOD%d %-12s %5d' % (lod, fn.__name__, S.trojkaty() - p))
    naladowanie(lod)
    B.dodaj(lod, 'magazyn-energii', S)
B.punkt('M_lampa_ostrz_1', ((X0 + W0) / 2, GNIAZDA[0][0], ZS + 0.9))
zapisz(B, OUT)
