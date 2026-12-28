"""Górny pancerz obu ramion od rufy po dziób. Kadłub jest z płaskich bloków, a ich załamania przykrywają niskie okucia. Na bloku barkowym
działa siedzą w skośnym pasie między grubymi taflami pokładu: tafle są tak wysokie jak kołnierze studni, więc z pokładu wystaje sam klin wieży."""
import numpy as np
from mathutils import Matrix

import warsztat as W
from ol_linie import BARK, BRK, GRZ, KAN, NOS, RAMPA, ROW_G, RUFA, SCIECIE_, SK4, TALIA, WIEZE4, XK, przy
from ol_warsztat import BL, lampki, listwa, na, pas, plyta, podklad, poszycie, wycinek, zaluzja

WREGI = (NOS, RAMPA, BARK, SCIECIE_, TALIA)                  # okucia na załamaniach kadłuba
WREGI_RUFY = (-1040.0, -1520.0)                              # za talią widać je tylko na pokładzie, burtę zasłania gondola
WR = 27.0                                                    # połowa szerokości okucia
OKU = 9.0                                                    # jego wysokość nad pancerzem
KON = 2610.0                                                 # tu kończy się poszycie, dalej jest okucie dziobu
wew = pas(KAN, GRZ, 0, 1, XK)                                # wewnętrzny stok przy kanale
gora = pas(GRZ, BRK, 0, 1, XK)                               # pokład dział
bark = pas(BRK, ROW_G, 0, 1, XK)                             # stromy bark nad rowem burtowym
TAFLA = 17.0                                                 # grubość tafli na pokładzie rufowym
TAFLA_D = 22.0                                               # i na pokładach dział: tyle samo ma kołnierz studni
PAS_D = 125.0                                                # połowa szerokości skośnego pasa dział, mierzona w poprzek okrętu
KASETONY = ((-600.0, -996.0), (-1086.0, -1476.0))            # ramy wyrzutni Hydry na pokładzie: od, do (szerokość w KAS_V)
KAS_V = (.16, .64)


def z_pokladu(x, y):
    """Wysokość górnego pancerza w punkcie (x, |y|)."""
    P = [przy(k, x) for k in (KAN, GRZ, BRK, ROW_G)]
    return float(np.interp(abs(y), [p[1] for p in P], [p[2] for p in P]))


def przesla(rufa=True):
    """Odcinki między okuciami: (od, do)."""
    g = [KON, *WREGI, *(WREGI_RUFY if rufa else ()), RUFA + 30]
    return [(b + (WR if b > RUFA + 40 else 0), a - (WR if a < KON else 0)) for a, b in zip(g, g[1:])]


def _grot(dy):
    """Brzeg skośnego pasa dział jako v pokładu w funkcji x: linia przez osie skrajnych wież bloku barkowego, przesunięta o dy."""
    (x1, y1), (x0, y0) = WIEZE4[1], WIEZE4[-1]

    def v(x):
        x = np.asarray(x, float)
        a, b = GRZ(x)[..., 1], BRK(x)[..., 1]
        return np.clip((y1 + (y0 - y1) * (x1 - x) / (x1 - x0) + dy - a) / (b - a), 0.0, 1.0)
    return v


def _x_grotu(y):
    """x, w którym oś skośnego pasa ma dane y."""
    (x1, y1), (x0, y0) = WIEZE4[1], WIEZE4[-1]
    return x1 - (y - y1) / (y0 - y1) * (x1 - x0)


def okucie(x):
    """Niskie okucie załamania na wierzchu pancerza: od kanału przez pokład i bark aż do rowu."""
    W.nowa('Kadłub', f'Wręga {int(x)}')
    rufa = x in WREGI_RUFY
    for S, mat, v1 in ((wew, 'pancerz', 1.0), (gora, 'szary', .80 if rufa else 1.0), (bark, 'pancerz', 1.0)):
        if rufa and S is bark:
            continue
        plyta(S, x - WR, x + WR, .0, v1, OKU, 1.8, 18, mat, 0, 14, (1, 1, 1, 1))
        if W.POZIOM > 1:
            continue
        L = float(np.linalg.norm(np.diff(S.p(np.array(float(x)), np.array([.0, v1])), axis=0)))
        e = 12 * v1 / L
        plyta(S, x - 6, x + 6, e, v1 - e, OKU + 1.2, 0, 0, 'szew', 0, 14, (1, 1, 1, 1))
        for t in np.arange(34, L - 24, 92) / L * v1:
            for k in (-1, 1):
                with W.uklad(na(S, x + k * (WR - 9), t, OKU)):
                    W.pud(0, 0, -.4, 2.0, 7, 20, 'tytan', 0, 2)
        if S is bark:
            lampki(na(S, x, .5, OKU + 1.2, np.pi / 2), 4, 'led')


def tafla(nazwa, u, rzedy, h=TAFLA_D, detal=.55):
    """Gruba tafla pokładu z wielkich płyt, z jaśniejszą krawędzią."""
    W.nowa('Kadłub', nazwa)
    poszycie(gora, rzedy, u=u, detal=detal, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary', **{**BL, 'h': (h - 2.0, h), 'd': 2, 'f': 1.8, 'skos': 0})


def krawedz(nazwa, u, v, mat='jasny', w=13, h=9):
    """Listwa na brzegu tafli, od strony dział."""
    W.nowa('Kadłub', nazwa)
    t = np.linspace(*u, max(3, int(abs(u[1] - u[0]) / 40)))
    p, n, _, _ = gora.ramka(t, v(t))
    listwa(p + n * (TAFLA_D - 2), w, h, mat, n, 1.6)


def poklad_barku(a, b):
    """Blok barkowy: skośny pas dział, po jego obu stronach grube tafle. Z góry to grot strzały zwrócony ku dziobowi."""
    z, d = _grot(-PAS_D), _grot(PAS_D)
    W.nowa('Kadłub', 'Pas dział')
    podklad(gora, 'szew', -1.5, 40, 12, (a, b))
    x0, x1 = a + 8, b - 8
    xz, xz2 = _x_grotu(870 - 46 - PAS_D), _x_grotu(870 - 170 - PAS_D)      # zewnętrzna tafla: początek i miejsce, od którego mieści dwa rzędy płyt
    xw, xw2 = _x_grotu(188 + 46 + PAS_D), _x_grotu(188 + 170 + PAS_D)      # wewnętrzna: koniec i ostatnie miejsce na dwa rzędy
    w = {**BL, 'dl': (170, 290), 'skos': 0}
    # tam, gdzie nie ma tafli, pas dział sięga aż do krawędzi pokładu
    for u, od, do in (((x0, xz - 5), z, 1.0), ((xz - 2, xw + 2), z, d), ((xw + 5, x1), .0, d)):
        f, g = (q if callable(q) else (lambda x, q=q: np.full(np.shape(x), q)) for q in (od, do))
        poszycie(gora, [od, lambda x, f=f, g=g: .5 * (f(x) + g(x)), do], u=u, detal=.30, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='pancerz', **w)
    tafla('Tafla wewnętrzna', (x0, xw2), [.0, lambda x: .5 * z(x), z])
    tafla('Tafla wewnętrzna koniec', (xw2 + 3, xw), [.0, z], detal=0)
    krawedz('Tafla wewnętrzna krawędź', (x0 + 6, xw - 6), z)
    tafla('Tafla zewnętrzna koniec', (xz, xz2), [d, 1.0], detal=0)
    tafla('Tafla zewnętrzna', (xz2 + 3, x1), [d, lambda x: .5 * (d(x) + 1), 1.0])
    krawedz('Tafla zewnętrzna krawędź', (xz + 6, x1 - 6), d)


def poklad_dziobu(a, b):
    """Blok dziobowy: tafla przed wieżą i za nią, między nimi niższe pole działa."""
    x, y = WIEZE4[0]
    p, q = x - 122, x + 122
    W.nowa('Kadłub', 'Pole działa dziobowego')
    podklad(gora, 'szew', -1.5, 20, 6, (a, b))
    poszycie(gora, [.0, .5, 1], u=(p - 4, q + 4), detal=.3, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='pancerz', **{**BL, 'dl': (110, 180), 'skos': 0})
    tafla('Tafla dziobowa tylna', (a + 6, p - 8), [.0, .5, 1.0])
    tafla('Tafla dziobowa przednia', (q + 8, b - 6), [.0, .5, 1.0])


def studnia(nazwa, x, y, dol=False):
    """Kołnierz i ciemne dno studni, w której obraca się czterolufowa wieża."""
    W.nowa('Kadłub', nazwa)
    k = SK4                                                  # promienie jak wieża, wysokość kołnierza jak tafle
    W.obrot((0, 0, -10), (0, 0, 1), [(0, 128 * k), (28, 128 * k), (33, 122 * k), (33, 111 * k), (13, 108 * k)], 'pancerz', 72, False, zamknij=False)
    W.obrot((0, 0, 9 if W.POZIOM > 1 else 3), (0, 0, 1), [(0, 0), (0, 110 * k)], 'szew', 48, False, zamknij=False)   # z daleka ponad lekkim skosem pokładu
    if W.POZIOM > 1:
        return
    for i in range(12):
        t = 2 * np.pi * (i + .5) / 12
        with W.uklad(Matrix.Rotation(t, 4, 'Z') @ Matrix.Translation((116.5 * k, 0, 22.8))):
            W.pud(0, 0, -1, 2.2, 6, 22, 'ciemny' if i % 3 else 'szary', .6, 2)
    for i in range(4):
        t = 2 * np.pi * (i + .5) / 4
        with W.uklad(Matrix.Rotation(t, 4, 'Z') @ Matrix.Translation((126 * k, 0, 11)) @ Matrix.Rotation(np.pi / 2, 4, 'Y')):
            lampki(Matrix.Rotation(np.pi / 2, 4, 'Z'), 3, 'led')


def zbuduj():
    def strona():
        for nr, (a, b) in enumerate(przesla()):
            dl = b - a
            rufa = b < -600
            W.nowa('Kadłub', f'Pancerz wewnętrzny {nr + 1}')
            podklad(wew, 'szew', -1.5, max(4, int(dl / 60)), 2, (a, b))
            poszycie(wew, [.05, .97], u=(a + 5, b - 5), detal=.55, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary', **BL)
            if a > SCIECIE_ and b < BARK:
                poklad_barku(a, b)
            elif a > RAMPA and b < NOS:
                poklad_dziobu(a, b)
            else:
                W.nowa('Kadłub', f'Pancerz grzbietu {nr + 1}')
                podklad(gora, 'szew', -1.5, max(4, int(dl / 60)), 6, (a, b))
                if rufa:                                     # gruba tafla do trzech czwartych szerokości, dalej niższy stopień wzdłuż barku
                    poszycie(wycinek(gora, .02, .74), [0, .44, 1], u=(a + 8, b - 8), detal=.30, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary',
                             **{**BL, 'h': (TAFLA - 2.4, TAFLA), 'd': 2, 'f': 1.6})
                    poszycie(wycinek(gora, .775, .99), [0, 1], u=(a + 3, b - 3), detal=.55, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='pancerz', **BL)
                else:
                    poszycie(gora, [.02, .34, .67, .98], u=(a + 6, b - 6), detal=.55, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary', **{**BL, 'h': (6.0, 9.0)})
            W.nowa('Kadłub', f'Pancerz barku {nr + 1}')
            podklad(bark, 'szew', -1.5, max(4, int(dl / 60)), 3, (a, b))
            poszycie(bark, [.02, .5, .95], u=(a + 5, b - 5), detal=.50, brzeg_v=(1, 1), brzeg_u=(1, 1), mat='szary', **{**BL, 'h': (6.0, 9.0)})
        for x in WREGI + WREGI_RUFY:
            okucie(x)
        # okapy: gruba krawędź nad rowem burtowym i próg nad kanałem
        W.nowa('Kadłub', 'Okap burty')
        t = np.linspace(RUFA + 20, KON, 240)
        p, n, _, _ = bark.ramka(t, np.full(240, .985))
        listwa(p - n * 6, 17, 17, 'jasny', n, 2.4)
        W.nowa('Kadłub', 'Próg kanału')
        p, n, _, _ = wew.ramka(t, np.full(240, .012))
        listwa(p - n * 5, 15, 15, 'pancerz', n, 2.0)
        for i, (x, y) in enumerate(WIEZE4):
            with W.uklad(Matrix.Translation((x, y, z_pokladu(x, y)))):
                studnia(f'Studnia wieży {i + 1}', x, y)
        for i, (b, a) in enumerate(KASETONY):
            kaseton(i, a, b)
    W.obie(strona)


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
