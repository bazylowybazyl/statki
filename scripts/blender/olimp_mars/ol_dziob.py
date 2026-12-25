"""Dziób: okucia obu ramion z bateriami Deimos, wewnętrzne szyny prowadzące wiązkę i broda z rurami torped."""

import numpy as np

import warsztat as W
from ol_blotnik import KON
from ol_linie import BRK, DZIOB, GRZ, KAN, KIL, OBL, ROW_D, ROW_G, WYLOT, przy
from ol_warsztat import BL, Krzywa, bryla, jedn, lampki, listwa, loft, pas, podklad, polac, poszycie, rama_na, sciany

SZYNY = (KAN, GRZ, BRK, ROW_G, ROW_D, OBL, KIL)
SCIECIE = .36                                                # czoło ramienia cofa się ku górze: widać je też z góry
SKOS = .56                                                   # i ku burcie: z góry każde ramię kończy się jak dłuto


def przekroj(x, r=0.0, sciecie=0.0):
    """Siedem naroży ramienia w płaszczyźnie x, odsuniętych na zewnątrz o r; `sciecie` cofa górę."""
    P = np.array([przy(k, x) for k in SZYNY])
    c = P.mean(0)
    d = (P - c) * (0, 1, 1)
    P = P + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1) * r
    P[:, 0] -= sciecie * (P[:, 2] - P[:, 2].min()) + sciecie / SCIECIE * SKOS * (P[:, 1] - P[:, 1].min())
    return P


def okucie():
    W.nowa('Kadłub', 'Okucie dziobu')
    Q = [przekroj(KON - 26, 3), przekroj(KON - 22, 13), przekroj(KON + 26, 13), przekroj(KON + 32, 7), przekroj(DZIOB - 22, 7, SCIECIE * .9), przekroj(DZIOB, -1, SCIECIE)]
    if W.POZIOM:                                             # siatka do gry nie ma wąskich faz: krawędź łagodzi shader
        Q = [przekroj(KON - 24, 13), przekroj(KON + 30, 13), przekroj(KON + 30, 7), przekroj(DZIOB - 22, 7, SCIECIE * .9), przekroj(DZIOB, -1, SCIECIE)]
    loft(np.array(Q), 'jasny', False, (False, False))
    Q = [przekroj(DZIOB, -1, SCIECIE), przekroj(DZIOB, -12, SCIECIE), przekroj(DZIOB - 34, -15, SCIECIE)]
    loft(np.array(Q), 'pancerz', False, (False, False))
    W.nowa('Systemy', 'Czoło dziobu')
    sciany(przekroj(DZIOB - 32, -13, SCIECIE), 'wnetrze', (1, .5, .4))
    # płyty okucia: po jednej grubej tafli na każdej ścianie
    if W.POZIOM < 2:
        W.nowa('Kadłub', 'Tafle dziobu')
        a, b = przekroj(KON + 34, 8), przekroj(DZIOB - 24, 8, SCIECIE * .9)
        sr = a.mean(0)
        for i in range(7):
            j = (i + 1) % 7
            if i == 3:                                       # przedłużenie rowu burtowego: ciemne pole ze światłami
                polac([a[i], b[i], b[j], a[j]], tuple((a[i] + a[j]) / 2 * (0, 1, 1) - sr * (0, 1, 1)), 90, 'ciemny', detal=0)
                continue
            polac([a[i], b[i], b[j], a[j]], tuple(((a[i] + a[j]) / 2 - sr) * (0, 1, 1)), 96, 'szary', (3, 6), .3)


def deimosy():
    """Cztery lufy baterii Deimos w czole ramienia i szereg świateł nad nimi."""
    P = przekroj(DZIOB, 0, 0)
    c = P.mean(0)
    kier = (1, 0, 0)
    for i, (y, z) in enumerate(((c[1] - 17, 16), (c[1] + 21, 14), (c[1] - 17, -36), (c[1] + 21, -34))):
        x0 = DZIOB - 40 - SCIECIE * (z + 98) - SKOS * (y - P[:, 1].min())
        W.nowa('Broń', f'Deimos lufa {i + 1}', (x0 + 60, y, z))
        r = 9.4
        W.obrot((x0 - 6, y, z), kier, [(0, r * 1.75), (16, r * 1.75), (19, r * 1.5), (38, r * 1.42), (41, r * 1.1), (74, r), (74, r * 1.22), (92, r * 1.22), (95, r * 1.0), (95, r * .62), (60, r * .58)], 'stal', 28, False, zamknij=False)
        W.obrot((x0 + 52, y, z), kier, [(0, 0), (1, r * .60)], 'szew', 24, zamknij=False)
        W.obrot((x0 + 24, y, z), kier, [(0, r * 1.44), (0, r * 1.56), (5, r * 1.56), (5, r * 1.44)], 'nikiel', 28, False, zamknij=False)
    if W.POZIOM > 1:
        return
    W.nowa('Systemy', 'Światła czoła dziobu')
    for z, m, n in ((44, 'bialy', 3), (-66, 'led', 4)):
        x0 = DZIOB - 31 - SCIECIE * (z + 98) - SKOS * (c[1] + 2 - P[:, 1].min())
        with W.uklad(rama_na(np.array([x0, c[1] + 2, z]), (-SKOS, 1, 0), (1, SKOS, SCIECIE))):
            W.pud(0, 0, -2, 3, n * 13 + 8, 13, 'grafit', .8, 3)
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


def broda():
    """Klin pod wylotem, łączy oba ramiona. W skośnym czole dwanaście rur torped w dwóch rzędach."""
    x0, x1 = WYLOT - 330, WYLOT + 156
    zz = lambda x: float(przy(KIL, min(x, KON))[2])
    zk = zz(KON)
    W.nowa('Kadłub', 'Broda dziobu')
    gora = [(x0, -112), (x1 - 60, -112), (x1, -88), (x1, 88), (x1 - 60, 112), (x0, 112)]
    dol = [(x0 + 96, -94), (x1 - 150, -94), (x1 - 104, -78), (x1 - 104, 78), (x1 - 150, 94), (x0 + 96, 94)]
    zd = lambda x: zz(x) - 58
    bryla([(x, y, zz(x) + 12) for x, y in gora], [(x, y, zd(x)) for x, y in dol], 'pancerz', 2.4)
    A, B = np.array([x1, 0, zk + 12.0]), np.array([x1 - 104, 0, zd(x1 - 104)])
    k = jedn(B - A)
    os_ = jedn(np.array([1.0, 0, -.55]))
    n = jedn(np.array([-k[2], 0, k[0]]) * (1 if -k[2] > 0 else -1))
    if W.POZIOM < 2:
        W.nowa('Kadłub', 'Broda płyty')
        a, b = x0 + 96, x1 - 150
        polac([(a, -92, zd(a)), (b, -92, zd(b)), (b, 92, zd(b)), (a, 92, zd(a))], (0, 0, -1), 105, 'ciemny', detal=.6)
        for s in (-1, 1):
            polac([(x0 + 4, s * 112, zz(x0) + 6), (x1 - 62, s * 112, zz(x1) + 6), (b, s * 95, zd(b)), (a, s * 95, zd(a))], (0, s, -.3), 100, 'pancerz', detal=.7)
        W.nowa('Systemy', 'Tarcza wyrzutni torped')
        c = A + (B - A) * .52
        with W.uklad(rama_na(c, (0, 1, 0), n)):
            W.pud(0, 0, -6, 3, 172, 66, 'ciemny', 1.4, 8)
    if W.POZIOM == 2:
        with W.uklad(rama_na(A + (B - A) * .52, (0, 1, 0), n)):
            W.kwadrat(0, 0, 3, 166, 52, 'szew')
    for r in range(2):
        for i in range(6):
            q = A + (B - A) * (.36 + .32 * r) + (0, (i - 2.5) * 27, 0)
            W.nowa('Broń', f'Wyrzutnia torped {6 * r + i + 1}', rama_na(q, os_, (0, 0, 1)))
            if W.POZIOM > 1:
                continue
            W.obrot(q - os_ * 14, os_, [(0, 12.4), (20, 12.4), (23, 11.2), (23, 9.2), (5, 8.8)], 'stal', 24, False, zamknij=False)
            W.obrot(q - os_ * 3, os_, [(0, 0), (.6, 8.8)], 'czerwien', 20, zamknij=False)
    if W.POZIOM < 2:
        W.nowa('Systemy', 'Światła brody')
        for s in (-1, 1):
            lampki(rama_na(np.array([x1 - 128, s * 101, zk - 22]), (1, 0, 0), (0, s, -.3)), 4, 'bialy')


def zbuduj():
    def strona():
        okucie()
        deimosy()
        szyna_wiazki()
    W.obie(strona)
    with W.srodek():
        broda()
