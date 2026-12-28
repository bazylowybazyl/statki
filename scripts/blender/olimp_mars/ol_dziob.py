"""Dziób: okucia obu ramion z bateriami Deimos, wewnętrzne szyny prowadzące wiązkę i rury torped w skośnych policzkach bloku barkowego."""

import numpy as np
from mathutils import Matrix

import warsztat as W
from ol_blotnik import KON
from ol_linie import BRK, DZIOB, GRZ, KAN, KIL, OBL, ROW_D, ROW_G, WYLOT, przy
from ol_row import TORPEDY
from ol_warsztat import BL, Krzywa, bryla, jedn, lampki, listwa, loft, pas, podklad, poszycie, rama_na, sciany

SZYNY = (KAN, GRZ, BRK, ROW_G, ROW_D, OBL, KIL)
SCIECIE = .24                                                # czoło ramienia cofa się ku górze: widać je też z góry
SKOS = .30                                                   # i ku burcie: z góry każde ramię kończy się jak dłuto. Razem nie więcej niż długość okucia


def przekroj(x, r=0.0):
    """Siedem naroży ramienia w płaszczyźnie x, odsuniętych na zewnątrz o r."""
    P = np.array([przy(k, x) for k in SZYNY])
    c = P.mean(0)
    d = (P - c) * (0, 1, 1)
    return P + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1) * r


_K = np.array([przy(k, DZIOB) for k in SZYNY])
YM, ZM = float(_K[:, 1].min()), float(_K[:, 2].min())
x_czola = lambda y, z: DZIOB - SCIECIE * (z - ZM) - SKOS * (y - YM)     # płaszczyzna czoła ramienia


def _czolo():
    """Naroża ściętego czoła: każda szyna doprowadzona do płaszczyzny czoła, więc boki nosa są płaskie, a czoło leży w jednej płaszczyźnie."""
    P = []
    for k in SZYNY:
        x = DZIOB
        for _ in range(30):
            p = przy(k, x)
            x = x_czola(p[1], p[2])
        P.append((x, p[1], p[2]))
    return np.array(P)


CZOLO = _czolo()
CZ = CZOLO.mean(0)
KIER = jedn(np.array([1.0, SKOS, SCIECIE]))                  # na zewnątrz czoła


def okucie():
    """Nos ramienia: obręcz na końcu poszycia, lity pancerny klin i rama głębokiego czoła."""
    W.nowa('Kadłub', 'Okucie dziobu')
    q = lambda k, h: CZ + (CZOLO - CZ) * k + KIER * h
    Q = [przekroj(KON - 22, 4), przekroj(KON - 18, 12), przekroj(KON + 14, 12), przekroj(KON + 20, 5), q(1.02, -14), q(.975, 0), q(.83, 0), q(.80, -8)]
    if W.POZIOM:                                             # siatka do gry nie ma wąskich faz: krawędź łagodzi shader
        Q = [przekroj(KON - 20, 12), przekroj(KON + 16, 12), przekroj(KON + 16, 5), q(1.0, 0), q(.82, 0)]
    loft(np.array(Q), 'jasny', False, (False, False))
    loft(np.array([q(.82 if W.POZIOM else .80, 0 if W.POZIOM else -8), q(.78, -52)]), 'pancerz', False, (False, False))
    W.nowa('Systemy', 'Czoło dziobu')
    sciany(q(.785, -50), 'wnetrze', tuple(KIER))


def deimosy():
    """Cztery lufy baterii Deimos w czole ramienia i szeregi świateł nad nimi i pod nimi."""
    kier = (1, 0, 0)
    c = CZ
    for i, (dy, dz) in enumerate(((-27, 33), (31, 28), (-27, -36), (31, -34))):
        y, z = c[1] + dy, c[2] + dz
        x0 = x_czola(y, z) - 52
        W.nowa('Broń', f'Deimos lufa {i + 1}', (x0 + 60, y, z))
        r = 13.0
        W.obrot((x0 - 6, y, z), kier, [(0, r * 1.75), (16, r * 1.75), (19, r * 1.5), (38, r * 1.42), (41, r * 1.1), (74, r), (74, r * 1.22), (92, r * 1.22), (95, r * 1.0), (95, r * .62), (60, r * .58)], 'stal', 28, False, zamknij=False)
        W.obrot((x0 + 52, y, z), kier, [(0, 0), (1, r * .60)], 'szew', 24, zamknij=False)
        W.obrot((x0 + 24, y, z), kier, [(0, r * 1.44), (0, r * 1.56), (5, r * 1.56), (5, r * 1.44)], 'nikiel', 28, False, zamknij=False)
    if W.POZIOM > 1:
        return
    W.nowa('Systemy', 'Światła czoła dziobu')
    for dz, m, n in ((70, 'bialy', 4), (-66, 'led', 4)):
        y = c[1] + (0 if dz > 0 else -14)
        p = np.array([x_czola(y, c[2] + dz), y, c[2] + dz]) - KIER * 46
        with W.uklad(rama_na(p, (-SKOS, 1, 0), KIER)):
            W.pud(0, 0, -4, 3, n * 13 + 8, 13, 'grafit', .8, 3)
            for k in range(n):
                W.pud((k - (n - 1) / 2) * 13, 0, 2.8, 4.4, 8.6, 5, m, 0)


def szyna_wiazki():
    """Wewnętrzna ściana ramienia przed wylotem: pancerz i trzy żarzące się szyny, które prowadzą wiązkę."""
    x = np.linspace(WYLOT - 10, DZIOB - 74, 24)
    A, B = KAN(x), KIL(x)
    G, D = Krzywa(A - (0, 1, 6), x), Krzywa(np.c_[x, A[:, 1] - 1, B[:, 2] + 6], x)
    S = pas(G, D, 0, -1, (x[0], x[-1]))
    W.nowa('Kadłub', 'Ściana wewnętrzna ramienia')
    podklad(S, 'szew', -2, 8, 3)
    poszycie(S, [0, .22, .42], detal=.2, mat='pancerz', brzeg_v=(1, 1), brzeg_u=(1, 1), **{**BL, 'podklad_mat': None, 'dl': (70, 130)})
    poszycie(S, [.62, 1], detal=.2, mat='pancerz', brzeg_v=(1, 1), brzeg_u=(1, 1), **{**BL, 'podklad_mat': None, 'dl': (70, 130)})
    W.nowa('Broń', 'Szyny wiązki')
    p, n, _, _ = S.ramka(x, np.full(24, .52))
    listwa(p - n * 6, 34, 13, 'grafit', n, 2)
    listwa((p + n * 6.4)[1:-1], 6.0, 2.2, 'laser', n[1:-1], 0)
    for dz in (-12, 12):
        listwa((p + n * 6.4 + (0, 0, dz))[1:-1], 6, 5, 'stal', n[1:-1], .8)
    if W.POZIOM < 2:
        for i in range(2, 23, 3):
            with W.uklad(rama_na(p[i] + n[i] * 5, (1, 0, 0), n[i])):
                W.pud(0, 0, -4, 8, 9, 42, 'pancerz', 1.2, 2)


def torpedy():
    """Sześć rur torped w policzku: gruba tarcza przykrywa rów burtowy na skosie między blokiem barkowym a dziobowym."""
    a, b = TORPEDY
    P = lambda k, x, r=0.0: np.array(przy(k, x)) + n * r
    T = jedn((przy(ROW_G, b) - przy(ROW_G, a)) * (1, 1, 0))
    n = np.array([-T[1], T[0], 0.0])
    n = n if n[1] > 0 else -n
    os_ = jedn(n + np.array([1.15, 0, 0]))
    W.nowa('Kadłub', 'Policzek torpedowy')
    d = [P(ROW_G, a, -30) + (0, 0, 6), P(ROW_G, b, -30) + (0, 0, 6), P(ROW_D, b, -30) - (0, 0, 6), P(ROW_D, a, -30) - (0, 0, 6)]
    g = [P(ROW_G, a, 19) + (10, 0, -4), P(ROW_G, b, 19) + (-10, 0, -4), P(ROW_D, b, 19) + (-10, 0, 4), P(ROW_D, a, 19) + (10, 0, 4)]
    bryla(d, g, 'szary', 2.2)
    G, D = .5 * (g[0] + g[1]), .5 * (g[2] + g[3])
    c, H, L = .5 * (G + D), float(np.linalg.norm(G - D)), float(np.linalg.norm(g[1] - g[0]))
    ux, uz = jedn(g[1] - g[0]), np.array([0, 0, 1.0])
    if W.POZIOM < 2:
        with W.uklad(rama_na(c, ux, n)):
            W.pud(0, 0, -1, 4, L * .80, H * .74, 'ciemny', 1.4, 9)
            for k in (-1, 1):
                lampki(Matrix.Translation((k * L * .45, 0, .5)) @ Matrix.Rotation(np.pi / 2, 4, 'Z'), 4, 'led')
    elif W.POZIOM == 2:
        with W.uklad(rama_na(c, ux, n)):
            W.kwadrat(0, 0, 2, L * .78, H * .6, 'szew')
    r = 17.0
    for w in range(2):
        for i in range(3):
            q = c + ux * ((i - 1) * L * .255) + uz * ((.5 - w) * H * .37) + n * 4
            W.nowa('Broń', f'Wyrzutnia torped {3 * w + i + 1}', rama_na(q, os_, (0, 0, 1)))
            if W.POZIOM > 1:
                continue
            W.obrot(q - os_ * 26, os_, [(0, r * 1.28), (40, r * 1.28), (44, r * 1.16), (44, r * .92), (10, r * .86)], 'stal', 28, False, zamknij=False)
            W.obrot(q - os_ * 8, os_, [(0, 0), (.8, r * .88)], 'czerwien', 24, zamknij=False)


def zbuduj():
    def strona():
        okucie()
        deimosy()
        szyna_wiazki()
        torpedy()
    W.obie(strona)
