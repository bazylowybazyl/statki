"""Błotniki: górny pancerz obu ramion od rufy po dziób. Wręgi obejmują kadłub jak obręcze, a między nimi leżą grube tafle pancerza."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from ol_linie import BRK, GRZ, KAN, ROW_G, RUFA, XK, przy
from ol_warsztat import BL, bryla, lampki, listwa, na, pas, plyta, podklad, pole, poszycie, wycinek

WREGI = (1890.0, 1410.0, 950.0, 490.0, 30.0, -560.0)         # środki obręczy; nad kanałem stoją na nich jarzma działa
WREGI_RUFY = (-1040.0, -1520.0)                              # za talią obręcz widać tylko na pokładzie, burtę zasłania gondola
WR = 46.0                                                    # połowa szerokości obręczy
KON = 2560.0                                                 # tu kończy się poszycie, dalej jest okucie dziobu
wew = pas(KAN, GRZ, 0, 1, XK)                                # wewnętrzny stok przy kanale
gora = pas(GRZ, BRK, 6, 1, XK)                               # pokład wież
bark = pas(BRK, ROW_G, 3, 1, XK)                             # stromy bark nad rowem burtowym
TARASY = (1650.0, 1180.0, 720.0, 260.0)                      # środki platform pod czterolufowe wieże
TAR_H = dict(zip(TARASY, (14.0, 28.0, 44.0, 60.0)))          # każda dalsza platforma jest wyższa, żeby tylna wieża strzelała nad przednią
TAFLA = 17.0                                                 # grubość górnej tafli
KASETONY = ((-600.0, -996.0), (-1086.0, -1476.0))            # ramy wyrzutni Hydry na pokładzie: od, do (szerokość w KAS_V)
KAS_V = (.16, .64)


def taras(x):
    """Środek i wysokość platformy wieży: na grzbiecie, a tam, gdzie ramię się zwęża, pośrodku między kanałem a barkiem."""
    y = min(float(przy(GRZ, x)[1]) + 22, .5 * float(przy(KAN, x)[1] + przy(BRK, x)[1]))
    return y, float(przy(GRZ, x)[2]) + TAR_H[x]


def z_pokladu(x, y):
    """Wysokość górnego pancerza w punkcie (x, |y|)."""
    P = [przy(k, x) for k in (KAN, GRZ, BRK, ROW_G)]
    return float(np.interp(abs(y), [p[1] for p in P], [p[2] for p in P]))


def przesla(rufa=True):
    """Odcinki między obręczami: (od, do)."""
    g = [KON, *WREGI, *(WREGI_RUFY if rufa else ()), RUFA + 30]
    return [(b + (WR if b > RUFA + 40 else 0), a - (WR if a < KON else 0)) for a, b in zip(g, g[1:])]


def obrecz(x, dno=0.0):
    """Wręga na wierzchu pancerza: idzie od kanału przez grzbiet i bark aż do rowu."""
    W.nowa('Kadłub', f'Wręga {int(x)}')
    rufa = x in WREGI_RUFY
    for S, mat, v1 in ((wew, 'szary', 1.0), (gora, 'jasny', .80 if rufa else 1.0), (bark, 'szary', 1.0)):
        if rufa and S is bark:
            continue
        plyta(S, x - WR, x + WR, .0, v1, 23, 1.8, 24, mat, 0, 60, (1, 1, 1, 1))
        p = S.p(np.array(x), np.array([.0, v1]))
        L = float(np.linalg.norm(p[1] - p[0])) / v1
        e = 13 / L
        if W.POZIOM > 1:
            continue
        plyta(S, x - WR + 15, x + WR - 15, e, v1 - e, 28, 1.4, 0, 'pancerz', 0, 60, (1, 1, 1, 1))
        for t in np.arange(30, L * v1 - 20, 58) / L:
            for k in (-1, 1):
                with W.uklad(na(S, x + k * (WR - 8), t, 23)):
                    W.pud(0, 0, -.4, 2.4, 6, 14, 'tytan', 0, 1.5)
        if S is not wew:
            lampki(na(S, x, .5 * v1, 28, np.pi / 2), 4, 'led')


def zbuduj():
    def strona():
        for nr, (a, b) in enumerate(przesla()):
            dl = b - a
            rufa = b < -600
            W.nowa('Kadłub', f'Pancerz wewnętrzny {nr + 1}')
            podklad(wew, 'szew', -1.5, max(4, int(dl / 60)), 4, (a, b))
            poszycie(wew, [.05, .52, .97], u=(a + 5, b - 5), detal=.70, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary', **BL)
            W.nowa('Kadłub', f'Pancerz grzbietu {nr + 1}')
            podklad(gora, 'szew', -1.5, max(4, int(dl / 60)), 6, (a, b))
            # gruba tafla do trzech czwartych szerokości, dalej niższy stopień wzdłuż barku
            poszycie(wycinek(gora, .02, .74), [0, .44, 1], u=(a + 8, b - 8), detal=.30 if rufa else .75, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary',
                     **{**BL, 'h': (TAFLA - 2.4, TAFLA), 'd': 2, 'f': 1.6})
            poszycie(wycinek(gora, .775, .99), [0, 1], u=(a + 3, b - 3), detal=.55, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='pancerz', **BL)
            W.nowa('Kadłub', f'Pancerz barku {nr + 1}')
            podklad(bark, 'szew', -1.5, max(4, int(dl / 60)), 5, (a, b))
            poszycie(bark, [.02, .46, .95], u=(a + 5, b - 5), detal=.70, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary', **{**BL, 'h': (6.0, 9.0)})
        for x in WREGI + WREGI_RUFY:
            obrecz(x)
        # okapy: gruba krawędź nad rowem burtowym i próg nad kanałem
        W.nowa('Kadłub', 'Okap burty')
        t = np.linspace(RUFA + 20, KON, 150)
        p, n, _, _ = bark.ramka(t, np.full(150, .985))
        listwa(p - n * 6, 17, 17, 'jasny', n, 2.4)
        W.nowa('Kadłub', 'Próg kanału')
        p, n, _, _ = wew.ramka(t, np.full(150, .012))
        listwa(p - n * 5, 15, 15, 'pancerz', n, 2.0)
        for i, x in enumerate(TARASY):
            platforma(i, x)
        for i, (b, a) in enumerate(KASETONY):
            kaseton(i, a, b)
    W.obie(strona)


def platforma(i, x):
    """Pozioma platforma pod czterolufową wieżę: sześciokąt wyrastający z grzbietu, wokół podstawy spawana stopa."""
    y, z = taras(x)
    W.nowa('Kadłub', f'Platforma wieży {i + 1}')
    g = [(-190, -62), (-118, -111), (90, -111), (154, -48), (154, 48), (90, 111), (-118, 111), (-190, 62)]
    d = [(-226, -66), (-134, -118), (104, -118), (184, -54), (190, 56), (116, 138), (-138, 138), (-234, 72)]
    poklad = lambda u, v: z_pokladu(x + u, y + v) - z
    D = [(u, v, poklad(u, v) - 16) for u, v in d]
    with W.uklad(Matrix.Translation((x, y, z))):
        if W.POZIOM > 1:
            bryla(D, [(*p, 0) for p in g], 'pancerz', 0)
        else:
            bryla([(u * .97, v * .97, h) for u, v, h in D], [(u * .97, v * .97, -3) for u, v in g], 'szew', 0)
            for j in range(8):                               # ściany są lekko skręcone, więc płyty idą po powierzchni, a nie po płaszczyźnie
                q = (j + 1) % 8
                S = pole(D[j], D[q], (*g[q], 0), (*g[j], 0), (g[j][0] + g[q][0], g[j][1] + g[q][1], 40))
                dl, h = np.hypot(*(np.array(g[q]) - g[j])), abs(D[j][2])
                v = .5 if h > 105 else .30                   # dolny rząd wchodzi w pokład, więc zostaje gładki
                w = {**BL, 'dl': (dl * .45, dl * .8), 'krok': 60}
                poszycie(S, [0, v], detal=0, mat='pancerz', brzeg_v=(1, 0), brzeg_u=(1, 1), **w)
                poszycie(S, [v, 1], detal=.85, mat='pancerz', brzeg_v=(0, 1), brzeg_u=(1, 1), **w)
            # stopa: listwa po linii styku ściany z pancerzem, załamana na grzbiecie
            P = []
            for j in range(8):
                A, B = np.array(d[j], float), np.array(d[(j + 1) % 8], float)
                gr = float(przy(GRZ, x + .5 * (A + B)[0])[1]) - y
                P.append(A)
                if (A[1] - gr) * (B[1] - gr) < 0:
                    P.append(A + (B - A) * (gr - A[1]) / (B[1] - A[1]))
            P = [np.array([p[0], p[1], poklad(*p)]) for p in P]
            for A, B in zip(P, P[1:] + P[:1]):
                k = (B - A) / np.linalg.norm(B - A)
                W.belka(tuple(A - k * 5 + (0, 0, 13)), tuple(B + k * 5 + (0, 0, 13)), 15, 26, 'jasny')
        k = W.odsun(g, 9)
        W.gran(k, -1, 5, 'szary', 1.2)
        W.obrot((0, 0, 4), (0, 0, 1), [(0, 101), (3.5, 101), (3.5, 94)], 'ciemny', 64)
        if W.POZIOM > 1:
            return
        for u, v in ((-140, -58), (-140, 58), (118, -56), (118, 56)):
            W.pud(u, v, 4.6, 8.5, 34, 26, 'jasny', .9, 5)
        for v in (-101, 101):
            for u in (-70, -20, 30):
                W.pud(u, v, 4.6, 7, 24, 7, 'tytan', .5, 2)
        for v in (-1, 1):
            for k_ in range(5):
                W.pud(-176 + 9 * k_, v * 16, 4.6, 6.6, 5, 24, 'stal', .4)


def kaseton(i, a, b):
    """Rama wyrzutni Hydry: pancerny kołnierz na pokładzie, w środku ciemna studnia, w której stoją kasety."""
    W.nowa('Kadłub', f'Rama wyrzutni {i + 1}')
    v0, v1 = KAS_V
    e = 12 / float(np.linalg.norm(gora.p(np.array(a), np.array(1.0)) - gora.p(np.array(a), np.array(0.0))))
    for u0, u1, p, q in ((a, b, v0, v0 + e), (a, b, v1 - e, v1), (a, a + 12, v0 + e, v1 - e), (b - 12, b, v0 + e, v1 - e)):
        plyta(gora, u0, u1, p, q, TAFLA + 13, 1.8, 6, 'jasny', 0, 60, (1, 1, 1, 1))
    plyta(gora, a + 12, b - 12, v0 + e, v1 - e, TAFLA + 1.6, 0, 6, 'wnetrze', 0, 60, (1, 1, 1, 1))
    if W.POZIOM > 1:
        return
    for u in (a + 6, b - 6):
        for v in (.32, .48):
            lampki(na(gora, u, v, TAFLA + 13, np.pi / 2), 2, 'led')
