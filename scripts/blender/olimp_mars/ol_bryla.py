"""Same masy bez poszycia: do oceny sylwetki i proporcji."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from ol_linie import BECZKI, BRK, DZIOB, GRZ, KAN, KANAL, KIL, LUFA_R, OBL, OS_Z, ROW_D, ROW_G, RUFA, SZCZELINY, WYLOT, XK, gondola, przy
from powierzchnie import _siatka, emituj_np, loft, pas


def plachta(S, u=None, mat='szary', nu=150, nv=6):
    U_, V = np.meshgrid(np.linspace(*(u or S.u), nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
    emituj_np(S.p(U_, V), _siatka(nu + 1, nv + 1, S.znak), mat)


def tarcza(P, mat, odwroc=False):
    emituj_np(np.array(P), [tuple(range(len(P)))[::-1] if odwroc else tuple(range(len(P)))], mat, False)


def wieza(x, y, z, k=1.0, mat='jasny'):
    with W.uklad(Matrix.Translation((x, y, z)) @ Matrix.Scale(k, 4)):
        W.obrot((0, 0, -40), (0, 0, 1), [(0, 84), (44, 84), (50, 78)], 'ciemny', 48)
        W.gran(W.prostokat(-8, 0, 176, 128, 34), 14, 54, mat, 2, W.prostokat(-14, 0, 138, 100, 26))
        for q in (-46, -17, 17, 46):
            W.walec((60, q, 36), (280, q, 36), 8, 'stal', 12)


def osmiokat(x0, x1, w, ct, cp, czub=.24):
    """Obrys piętra: ściany boczne równoległe do osi, skosy ct z tyłu i cp z przodu, wąskie czoło."""
    return [(x0, -w * .5), (x0 + ct, -w), (x1 - cp, -w), (x1, -w * czub), (x1, w * czub), (x1 - cp, w), (x0 + ct, w), (x0, w * .5)]


def pietro(d, g, z0, z1, mat='szary', okap=0.0):
    W.gran(d, z0, z1, mat, 2, g)
    if okap:
        k = W.odsun(g, -okap)
        W.gran(k, z1 - 2, z1 + 9, 'jasny', 2)


def zbuduj():
    def strona():
        W.nowa('Kadłub', 'Błotnik')
        plachta(pas(KAN, GRZ, 0, 1, XK), mat='jasny')
        plachta(pas(GRZ, BRK, 8, 1, XK))
        plachta(pas(BRK, ROW_G, 4, 1, XK), mat='pancerz')
        W.nowa('Systemy', 'Rów')
        plachta(pas(ROW_G, ROW_D, 0, 1, XK), mat='grafit')
        W.nowa('Kadłub', 'Dno')
        plachta(pas(ROW_D, OBL, 8, 1, XK), mat='pancerz')
        plachta(pas(OBL, KIL, 4, 1, XK), mat='ciemny')
        W.nowa('Systemy', 'Ściana kanału')
        plachta(pas(KAN, KIL, 0, -1, XK), mat='grafit')
        W.nowa('Kadłub', 'Czoło ramienia')
        tarcza([przy(k, DZIOB) for k in (KAN, GRZ, BRK, ROW_G, ROW_D, OBL, KIL)], 'wnetrze', True)
        G = gondola()
        W.nowa('Kadłub', 'Gondola')
        for i, m in enumerate(('jasny', 'szary', 'pancerz', 'grafit', 'pancerz', 'ciemny', 'ciemny')):
            plachta(pas(G[i], G[i + 1], 0, -1), mat=m, nu=60, nv=3)
        tarcza([k(np.array(0.0)) for k in G], 'wnetrze', True)
        tarcza([k(np.array(1.0)) for k in G], 'grafit')
        W.nowa('Napęd', 'Beczka')
        for o, r, L in BECZKI:
            W.obrot(o, (-1, 0, 0), [(0, r * .9), (40, r), (L * .8, r * .97), (L, r * .9)], 'silnik', 48, zamknij=False)
            W.obrot((o[0] - L * .75, o[1], o[2]), (-1, 0, 0), [(0, 0), (0, r * .7)], 'dysza', 48, zamknij=False)
        for (x_, y_, z_), a, b, n, L in SZCZELINY:
            for q, k, m in ((0, 1.0, 'stal'), (.9, .8, 'dysza')):
                P = [(x_ - L * (1 - q * .02), y_ + i * a * k, z_ + j * b * k) for i, j in ((-1, -.85), (-.6, -1), (.6, -1), (1, -.85), (1, .85), (.6, 1), (-.6, 1), (-1, .85))]
                loft(np.array([[(x_ + 40, p[1], p[2]) for p in P], [(p[0] - q * 3, p[1], p[2]) for p in P]]), m, False)
        W.nowa('Broń', 'Wieże')
        for x_ in (1640, 1180, 720, 260):
            p = przy(GRZ, x_)
            wieza(x_, p[1] + 26, p[2] + 34)
        W.nowa('Nadbudówka', 'Wieża kierowania ogniem')
        with W.uklad(Matrix.Translation((-420, 292, 316))):
            pietro(osmiokat(-150, 170, 76, 60, 100), osmiokat(-122, 90, 56, 46, 66), 0, 62, okap=8)
            pietro(osmiokat(-104, 50, 40, 36, 40), osmiokat(-96, 34, 34, 30, 34), 70, 118)
            pietro(osmiokat(-112, 50, 44, 40, 40), osmiokat(-112, 66, 58, 40, 40), 118, 134, 'szklo')
            pietro(osmiokat(-118, 72, 62, 40, 44), osmiokat(-108, 40, 46, 36, 40), 134, 152, 'jasny')
    W.obie(strona)
    with W.srodek():
        W.nowa('Broń', 'Superlaser')
        x0, x1 = -300.0, WYLOT
        W.obrot((x0, 0, OS_Z), (1, 0, 0), [(0, LUFA_R), (x1 - x0 - 150, LUFA_R), (x1 - x0 - 150, LUFA_R + 18), (x1 - x0, LUFA_R + 22), (x1 - x0, LUFA_R * .72), (x1 - x0 - 110, LUFA_R * .56)], 'stal', 48, zamknij=False)
        W.obrot((x1 - 108, 0, OS_Z), (1, 0, 0), [(0, 0.0), (0, LUFA_R * .58)], 'led', 48, zamknij=False)
        for x_ in np.arange(KANAL[0] + 90, WYLOT - 190, 124):
            W.obrot((x_, 0, OS_Z), (1, 0, 0), [(0, LUFA_R), (0, LUFA_R + 14), (58, LUFA_R + 14), (58, LUFA_R)], 'tytan', 8, False, np.pi / 8, False)
            W.obrot((x_ + 78, 0, OS_Z), (1, 0, 0), [(0, LUFA_R + 1), (18, LUFA_R + 1)], 'led', 48, zamknij=False)
        W.nowa('Kadłub', 'Kil')
        x = np.linspace(RUFA, WYLOT + 40, 90)
        A = KIL(x)
        loft(np.stack([A, A * (1, -1, 1), A * (1, -1, 1) + (0, 0, 46), A + (0, 0, 46)], 1), 'grafit', False)
        W.nowa('Kadłub', 'Pokład rufowy')
        x = np.linspace(RUFA, KANAL[0], 60)
        A = KAN(x) + (0, 4, -6)
        loft(np.stack([A, A * (1, -1, 1), A * (1, -1, 1) - (0, 0, 40), A - (0, 0, 40)], 1), 'pancerz', False)
        W.nowa('Kadłub', 'Ściana rufowa')
        P = [przy(k, RUFA) for k in (KAN, GRZ, BRK, ROW_G, ROW_D, OBL, KIL)]
        tarcza(P + [p * (1, -1, 1) for p in P[::-1]], 'grafit')
        W.nowa('Nadbudówka', 'Cytadela')
        pietro(osmiokat(-1880, -220, 236, 180, 760, .10), osmiokat(-1840, -420, 200, 170, 640, .12), 226, 366)
        pietro(osmiokat(-1730, -590, 246, 220, 430, .22), osmiokat(-1730, -590, 246, 220, 430, .22), 366, 384, 'jasny')
        pietro(osmiokat(-1716, -610, 236, 214, 420, .22), osmiokat(-1560, -850, 142, 130, 280, .24), 384, 484, okap=6)
        pietro(osmiokat(-1520, -910, 118, 96, 200, .3), osmiokat(-1506, -960, 104, 90, 180, .3), 490, 640)
        pietro(osmiokat(-1510, -930, 112, 90, 160, .42), osmiokat(-1520, -880, 152, 100, 170, .42), 640, 690, 'szklo')
        pietro(osmiokat(-1534, -864, 160, 104, 176, .42), osmiokat(-1516, -980, 122, 100, 150, .42), 690, 728, 'jasny')
        pietro(osmiokat(-1450, -1170, 58, 50, 90, .3), osmiokat(-1436, -1220, 46, 40, 70, .3), 728, 804)
        W.gran(W.prostokat(-1370, 0, 60, 250, 16), 752, 776, 'pancerz', 2)
        W.walec((-1390, 0, 800), (-1436, 0, 1010), 9, 'stal', 12, 3)
        W.nowa('Kadłub', 'Jarzma kanału')
        for x_ in (1410, 950, 490):
            a = przy(KAN, x_)
            W.gran(W.prostokat(x_, 0, 96, 2 * a[1] + 90, 26), a[2] - 60, a[2] + 26, 'jasny', 3, W.prostokat(x_ - 6, 0, 66, 2 * a[1] + 40, 20))
