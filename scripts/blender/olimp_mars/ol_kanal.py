"""Kanał superlasera: ściany z żebrami i przewodami, lufa w cewkach, jarzma nad nią, komora strzałowa i wylot z płatkami."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from ol_blotnik import WREGI
from ol_linie import KAN, KANAL, KIL, LUFA_R, OS_Z, WYLOT, przy
from ol_warsztat import BL, Krzywa, bryla, lampki, loft, pas, podklad, pole, poszycie, rama_na, sciany, zaluzja
from ol_row import wneka

R = LUFA_R
JARZMA = tuple(x for x in WREGI if x > KANAL[0] + 100)        # jarzmo stoi na każdej wrędze nad kanałem
CEWKI = tuple(float(x) for x in np.arange(KANAL[0] + 190, WYLOT - 230, 116))


def os8(x0, x1, r0, r1, mat, faza=0.0, f=0.0):
    """Ośmiokątny pierścień na lufie."""
    prof = [(0, r0), (0, r1 - f), (f, r1), (x1 - x0 - f, r1), (x1 - x0, r1 - f), (x1 - x0, r0)] if f and not W.POZIOM else [(0, r0), (0, r1), (x1 - x0, r1), (x1 - x0, r0)]
    W.obrot((x0, 0, OS_Z), (1, 0, 0), prof, mat, 8, False, math.pi / 8 + faza, False)


def lufa():
    W.nowa('Broń', 'Superlaser lufa', (0, 0, OS_Z))
    W.obrot((KANAL[0] - 260, 0, OS_Z), (1, 0, 0), [(0, R), (WYLOT - KANAL[0] + 120, R)], 'ciemny', 48, zamknij=False)
    for i, x in enumerate(CEWKI):
        W.nowa('Broń', f'Cewka superlasera {i + 1}')
        os8(x, x + 62, R - 2, R + 17, 'pancerz', 0, 3)
        if W.POZIOM < 2:
            os8(x + 12, x + 24, R + 10, R + 21, 'ciemny')
            os8(x + 38, x + 50, R + 10, R + 21, 'ciemny')
            for k in range(8):
                a = math.tau * k / 8
                c, s = math.cos(a), math.sin(a)
                with W.uklad(rama_na(np.array([x + 31, c * (R + 17) * .925 * 1.0, OS_Z + s * (R + 17) * .925]), (1, 0, 0), (0, c, s))):
                    W.pud(0, 0, -1, 6, 40, 20, 'tytan', .8, 3)
                    W.pud(0, 0, 5.6, 7.4, 20, 8, 'nikiel' if k % 2 else 'grafit', .4, 2)
        # przerwa między cewkami: pierścień żaru w głębi. Pręty trzymają go tylko z boków i od spodu: przecięty z góry wyglądał jak panel lampek
        W.obrot((x + 76, 0, OS_Z), (1, 0, 0), [(0, R + 1.6), (24, R + 1.6)], 'laser', 48, zamknij=False)
        if W.POZIOM < 2:
            for k in range(8):
                a = math.tau * (k + .5) / 8
                c, s = math.cos(a), math.sin(a)
                if s > .5:
                    continue
                W.belka((x + 60, c * (R + 6), OS_Z + s * (R + 6)), (x + 118, c * (R + 6), OS_Z + s * (R + 6)), 12, 11, 'stal', (0, c, s))


def wylot():
    """Czoło działa: gruby kołnierz, osiem pancernych płatków wokół soczewki i świecące wnętrze."""
    W.nowa('Broń', 'Superlaser wylot', (WYLOT, 0, OS_Z))
    x = WYLOT
    W.obrot((x - 200, 0, OS_Z), (1, 0, 0), [(0, R), (10, R + 22), (96, R + 22), (104, R + 14), (170, R + 14), (184, R + 26), (200, R + 24), (200, R - 10)], 'stal', 64, False, zamknij=False)
    for t in (24, 64):
        W.obrot((x - 204, 0, OS_Z), (1, 0, 0), [(t, R + 22), (t, R + 27), (t + 16, R + 27), (t + 16, R + 22)], 'nikiel', 64, False, zamknij=False)
    if W.POZIOM > 1:                                         # z daleka sam żar w wylocie
        W.obrot((x - 34, 0, OS_Z), (1, 0, 0), [(0, 0), (0, R - 8)], 'szew', 24, False, zamknij=False)
        W.obrot((x - 32, 0, OS_Z), (1, 0, 0), [(0, 0), (0, 30)], 'laser_j', 16, False, zamknij=False)
        for k in range(8):
            platek(math.tau * (k + .5) / 8)
        return
    # przewód lufy: schodki w głąb, na każdym cienki żarzący się pierścień, a na dnie wąski rdzeń. Bez jednej wielkiej soczewki, żeby nie był okiem
    r, t = R - 10, 0.0
    for k in range(5):
        W.obrot((x - t, 0, OS_Z), (-1, 0, 0), [(0, r), (34, r - 2), (34, r - 9)], 'grafit', 48, False, zamknij=False)
        W.obrot((x - t - 34.2, 0, OS_Z), (-1, 0, 0), [(0, r - 3.0), (0, r - 5.4)], 'laser', 48, False, zamknij=False)
        t, r = t + 34, r - 9
    W.obrot((x - t - 60, 0, OS_Z), (1, 0, 0), [(0, 0), (0, r - 1)], 'laser_j', 48, False, zamknij=False)
    W.obrot((x - t, 0, OS_Z), (-1, 0, 0), [(0, r), (62, r)], 'szew', 48, False, zamknij=False)
    for k in range(8 if W.POZIOM < 2 else 0):                # pręty prowadzące wzdłuż przewodu
        a = math.tau * k / 8
        c, s = math.cos(a), math.sin(a)
        P = np.array([(x - 6, c * (R - 14), OS_Z + s * (R - 14)), (x - t + 6, c * (r - 4), OS_Z + s * (r - 4))])
        W.belka(P[0], P[1], 8, 11, 'tytan', (0, c, s))
    for k in range(8):
        platek(math.tau * (k + .5) / 8)


def platek(kat):
    """Jeden z ośmiu płatków przysłony: gruba tarcza na łuku, zwężona ku przodowi, od środka z żarzącą się listwą."""
    n = 5 if W.POZIOM < 2 else 2

    def luk(x, r, pol):
        a = kat + np.radians(np.linspace(-pol, pol, n))
        return np.stack([np.full(n, x), r * np.cos(a), OS_Z + r * np.sin(a)], -1)
    Q = []
    for x, r, pol, g in ((WYLOT - 26, R + 34, 19.5, 26), (WYLOT + 30, R + 34, 19.0, 24), (WYLOT + 104, R + 17, 12.5, 15), (WYLOT + 112, R + 14, 11, 10)):
        Q.append(np.concatenate([luk(x, r, pol), luk(x, r - g, pol * .96)[::-1]]))
    loft(np.array(Q), 'pancerz', False)
    if W.POZIOM > 1:
        return
    Q = [np.concatenate([luk(x, r, pol), luk(x, r - 8, pol)[::-1]]) for x, r, pol in ((WYLOT - 6, R + 39, 11), (WYLOT + 26, R + 39, 10.5), (WYLOT + 76, R + 27.5, 7))]
    loft(np.array(Q), 'jasny', False)
    for d in (-9, 0, 9):
        def kreska(x, r):
            a = kat + np.radians(d + np.array([-1.5, 1.5]))
            return np.concatenate([np.stack([np.full(2, x), q * np.cos(b), OS_Z + q * np.sin(b)], -1) for q, b in ((r, a), (r - 3, a[::-1]))])
        loft(np.array([kreska(WYLOT + 34, R + 10), kreska(WYLOT + (96 if not d else 78), R + (3.4 if not d else 5.2))]), 'laser', False)


def jarzmo(x, nr):
    """Most nad lufą na przedłużeniu wręgi: pancerny grzbiet, pod nim uchwyty cewki."""
    W.nowa('Kadłub', f'Jarzmo {nr}')
    y, z = float(przy(KAN, x)[1]), float(przy(KAN, x)[2])
    b = 60.0
    d = [(x - b, -y - 26), (x + b, -y - 26), (x + b, y + 26), (x - b, y + 26)]
    g = [(x - b + 26, -y - 4), (x + b - 34, -y - 4), (x + b - 34, y + 4), (x - b + 26, y + 4)]
    bryla([(*p, z - 10) for p in d], [(*p, z + 34) for p in g], 'jasny', 2.4)
    if W.POZIOM < 2:
        W.pud(x - 4, 0, z + 33, z + 38, 2 * b - 78, 2 * y - 46, 'pancerz', 1.4, 7)
        for s in (-1, 1):
            zaluzja(Matrix.Translation((x - 4, s * y * .42, z + 37)), 34, 42, 4)
        lampki(Matrix.Translation((x - 4, 0, z + 38)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), 3, 'led')
        # czoło mostu od dziobu: ciemna wnęka z żebrami nad lufą
        W.pud(x + b - 1.6, 0, z - 6, z + 5, 4, 2 * y - 30, 'szew', 0)
        for k in range(-5, 6):
            W.pud(x + b, k * 14, z - 6, z + 5, 4.4, 5, 'stal', 0)
    for s in (-1, 1):                                        # ramiona schodzące do cewki
        P = [(x - 34, s * (y + 4), z - 8), (x + 34, s * (y + 4), z - 8), (x + 34, s * (y + 4), OS_Z), (x - 34, s * (y + 4), OS_Z)]
        Q = [(p[0], s * 58, min(p[2], z - 14) if p[2] > OS_Z else OS_Z + 40) for p in P]
        bryla(P, Q, 'ciemny', 2)
    if W.POZIOM < 2:
        os8(x - 44, x + 44, R + 4, R + 26, 'ciemny', 0, 3)


def sciany_kanalu():
    """Boczna ściana kanału: trzy pokłady przewodów i żeber, dołem ciągła rynna z czerwonym światłem."""
    W.nowa('Systemy', 'Ściana kanału')
    x = np.linspace(KANAL[0] - 40, WYLOT + 20, 80)
    A = KAN(x)
    G, D = Krzywa(A - (0, 0, 4), x), Krzywa(np.c_[x, A[:, 1], np.minimum(A[:, 2] - 40, OS_Z - 30)], x)
    wneka(G, D, x[0], x[-1], (0, -1, 0), 92, 26, 66, ('rury', 'zebra', 'sprzet', 'rury', 'wrota', 'zebra', 'okna', 'sprzet'), 'led')
    W.nowa('Systemy', 'Dno kanału')
    y = float(A[:, 1].max())
    K = KIL(x)
    podklad(pas(Krzywa(np.c_[x, A[:, 1], K[:, 2] + 30], x), Krzywa(np.c_[x, 0 * x, K[:, 2] + 30], x), 0, 1), 'wnetrze', 0, 40, 1, (x[0], x[-1]))


def komora():
    """Komora strzałowa: pancerna obudowa zamka, z której wychodzi lufa. Zamyka kanał od strony cytadeli i niesie wieżę na osi."""
    x = KANAL[0]
    y, z = 97.0, float(przy(KAN, x - 200)[2])
    W.nowa('Kadłub', 'Komora strzałowa')
    d = [(x - 340, -y - 62), (x - 60, -y - 62), (x + 30, -y - 30), (x + 30, y + 30), (x - 60, y + 62), (x - 340, y + 62)]
    g = [(x - 330, -y - 24), (x - 80, -y - 24), (x + 6, -y + 6), (x + 6, y - 6), (x - 80, y + 24), (x - 330, y + 24)]
    D, G = [(*p, z - 40) for p in d], [(*p, z + 58) for p in g]
    if W.POZIOM > 1:
        bryla(D, G, 'szary', 0)
    else:
        bryla([(q[0] * 1.0, q[1] * .97, q[2]) for q in D], [(q[0], q[1] * .97, q[2] - 1) for q in G], 'szew', 0)
        W.gran([q[:2] for q in G], z + 50, z + 59, 'jasny', 1.8)
        for j in (0, 1, 3, 4, 5):                            # ściany obudowy; przednią zasłania tarcza
            q = (j + 1) % 6
            S = pole(D[j], D[q], G[q], G[j], (d[j][0] + d[q][0] - 2 * x + 340, d[j][1] + d[q][1], 60))
            poszycie(S, [0, .52, 1], detal=.55, mat='szary', brzeg_v=(1, 1), brzeg_u=(1, 1), **{**BL, 'dl': (90, 150), 'krok': 60})
        for k in (-1, 1):
            zaluzja(Matrix.Translation((x - 298, k * 62, z + 59)), 46, 76, 5)
    # czoło obudowy: pochyła tarcza nad lufą, po bokach dwa pancerne policzki
    W.nowa('Kadłub', 'Tarcza komory')
    c = [(-94, z + 45), (-74, z + 57), (74, z + 57), (94, z + 45), (112, z - 40), (y, OS_Z + 70), (62, OS_Z + 126), (-62, OS_Z + 126), (-y, OS_Z + 70), (-112, z - 40)]
    A = [(x + 8 + (z + 56 - q) * .42, p, q) for p, q in c]
    bryla([(q[0] - 60, q[1], q[2]) for q in A], A, 'pancerz', 2.4)
    if W.POZIOM < 2:
        n = np.array([1.0, 0, .42])
        for k in (-1, 1):
            q = np.array([x + 8 + 62 * .42, k * 72, z - 6])
            zaluzja(rama_na(q, (0, 1, 0), n), 40, 58, 5)
        for q_, m in ((z + 32, 'led'),):
            lampki(rama_na(np.array([x + 8 + (z + 56 - q_) * .42, 0, q_]), (0, 1, 0), n), 5, m)
    W.nowa('Systemy', 'Gródź kanału')
    sciany([(x + 6, -y - 6, z), (x + 6, y + 6, z), (x + 6, y + 6, -260), (x + 6, -y - 6, -260)], 'wnetrze', (1, 0, 0))
    W.nowa('Broń', 'Superlaser komora')
    W.obrot((x - 10, 0, OS_Z), (1, 0, 0), [(0, R + 16), (112, R + 16), (112, R + 34), (150, R + 34), (156, R + 28), (156, R + 12), (168, R + 10), (168, R)], 'stal', 48, False, zamknij=False)
    W.obrot((x + 146.4, 0, OS_Z), (1, 0, 0), [(0, R + 26), (0, R + 14)], 'laser', 48, False, zamknij=False)


def zbuduj():
    W.obie(sciany_kanalu)
    with W.srodek():
        lufa()
        wylot()
        komora()
        for i, x in enumerate(JARZMA):
            jarzmo(x, i + 1)
