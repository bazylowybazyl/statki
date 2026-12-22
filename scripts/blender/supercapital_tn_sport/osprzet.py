"""Osprzęt na pancerzu: skrzela, chłodnice, płyty serwisowe, włazy, dysze manewrowe, malowanie i napisy."""
import math

import numpy as np

import linie as L
import warsztat as W
from plyty import Miejsce, _Przesuniete, blister, chlodnica, lampki, manewrowe, nakladka, napis, panel, pasmo, sciety, skrzela, wlaz, zaluzja
from kadlub import koniec_klina
from powierzchnie import listwa
from powloki import S_POKLAD, S_PROG, S_PROG_B, SZER_POKLADU, odsuniety, rura_gladka, szer
from warsztat import nowa, obie, srodek

H = 2.1                             # wysokość lica płyt pancerza nad powierzchnią teoretyczną
BLB, BLD = odsuniety(L.S_BL_BOK, H), odsuniety(S_PROG, 1.7)
BB, BD, BG = odsuniety(L.S_B_BOK, H), odsuniety(S_PROG_B, 1.8), odsuniety(L.S_B_GORA, H)
WA, WB, WC = odsuniety(L.S_WAN1, 2.0), odsuniety(L.S_WAN2, 1.7), odsuniety(L.S_WAN3, 1.7)
MA = odsuniety(L.S_MASKA, 2.0)
KA = odsuniety(L.KABINA, 2.0)


def na_x(S, x, v, kat=0.0):
    """Miejsce na powierzchni biodra dla położenia x okrętu."""
    u = np.linspace(0, 1, 300)
    q = S.p(u, np.full(300, float(v)))[:, 0]
    return Miejsce(S, float(np.interp(-x, -q, u)), v, kat, -1)


def malowanie():
    """Ukośne pasy w liniach podziału pancerza: podwójny na błotniku i na rufie biodra."""
    nowa('detal', 'Malowanie')
    k1, k2 = .80, .62
    for a, b, m in ((584, 616, 'popiel'), (621, 629, 'popiel_c')):
        s = szer(L.S_BL_BOK, a)
        g = [(x, x + k1 * s) for x in (a, b)]
        pasmo(L.S_BL_BOK, g[0], g[1], .0, 1, m, 1.6, 2.42)
    for a, b, m in ((.800, .845, 'popiel'), (.852, .863, 'popiel_c')):
        pasmo(L.S_B_BOK, a, b, 0, 1, m, 1.6, 2.5)


def napisy():
    nowa('detal', 'Napisy')
    napis(na_x(BB, -326, .45), 'TERRA NOVA', 16.0, 'grafit_j')
    napis(Miejsce(BLB, 462, .50), 'TN 01', 17, 'grafit_j')


def wrota(m, a, b, skos=0.0):
    """Wielkie wrota remontowe: rama z zawiasami, dwa skrzydła z przetłoczeniami, lampy i ryglowania."""
    s = lambda x0, x1, y0, y1, c: [(x + (x0 + x1) / 2 + skos * (y + (y0 + y1) / 2), y + (y0 + y1) / 2) for x, y in W.prostokat(0, 0, x1 - x0, y1 - y0, c)]
    nakladka(m, s(-a / 2 - 4, a / 2 + 4, -b / 2 - 4, b / 2 + 4, 7), -.5, .9, 'kosc_c', .6)
    nakladka(m, s(-a / 2, a / 2, -b / 2, b / 2, 4.5), .4, 1.15, 'szew', 0)
    for q in (-1, 1):
        x0, x1 = (-a / 2 + .8, -.45) if q < 0 else (.45, a / 2 - .8)
        nakladka(m, s(x0, x1, -b / 2 + .8, b / 2 - .8, 3.6), .6, 2.2, 'kosc_j', .6)
        for k in (-1, 0, 1):
            nakladka(m, s(x0 + 5, x1 - 5, k * b * .27 - 2.6, k * b * .27 + 2.6, 1.4), 1.9, 2.75, 'kosc', .5)
        for k in (-.30, .30):
            with W.uklad(m.macierz(q * (a / 2 + .6) + skos * k * b, k * b, .8)):
                W.pud(0, 0, 0, 2.0, 4.6, 6.4, 'tytan', .4, .8)
        nakladka(m, s(q * a * .25 - 5, q * a * .25 + 5, b / 2 + .9, b / 2 + 2.9, .5), .8, 1.35, 'grafit', .2)
        for k in (-1, 0, 1):
            with W.uklad(m.macierz(q * a * .25 + 3.1 * k + skos * (b / 2 + 1.9), b / 2 + 1.9, 1.2)):
                W.pud(0, 0, 0, .5, 1.9, 1.0, 'swiatlo', 0)


def oznaczenia():
    """Małe napisy robocze: numery hangarów i wyrzutni."""
    nowa('detal', 'Oznaczenia')
    napis(na_x(BD, 22, .42), 'HANGAR 1' if W._strona[-1] > 0 else 'HANGAR 2', 6.4, 'kosc_c')
    for i, u in enumerate((.505, .615, .725, .835)):
        q = L.S_B_GORA.p(np.array([u, u + .055]), np.array([.70, .70]))
        napis(na_x(BG, float(q[1][0]), .56, math.pi), f'R{i + 1}', 6.0, 'popiel_c')


def pokrywy(S, xs, v, a, b, ku=1, skos=0.0):
    """Równy rząd małych pokryw wzdłuż krawędzi: drzwi amunicyjne pod wieżami."""
    for i, x in enumerate(xs):
        m = Miejsce(S, x, v, 0, ku) if ku > 0 else na_x(S, x, v)
        nakladka(m, sciety(a + 1.2, b + 1.2, 1.4, skos), -.4, .12, 'szew', 0)
        nakladka(m, sciety(a, b, 1.2, skos), -.4, 1.0, 'kosc_c' if i % 4 else 'popiel', .35)


def blotnik():
    nowa('detal', 'Błotnik osprzęt')
    skrzela(Miejsce(BLB, 120, .50), 5, 18, 34, 24)
    panel(Miejsce(BLB, 262, .30), 42, 17, 'kosc_j', .8)
    panel(Miejsce(BLB, 300, .72), 30, 15, 'kosc_j', .8, zamki=1)
    wlaz(Miejsce(BLB, 352, .36), 21, 15, 'kosc', skos=.8)
    lampki(Miejsce(BLB, 266, .74), 4)
    zaluzja(Miejsce(BLB, 530, .50), 22, 15, 6, 'popiel_c', .8)
    pokrywy(BLB, [x for x in np.arange(168, 640, 22.0) if min(abs(x + 6 - c) for c in (208, 374, 540)) > 9], .085, 14.5, 5.2, 1, .8)
    manewrowe(Miejsce(BLB, 676, .52))
    lampki(Miejsce(BLB, 706, .50), 3)
    panel(Miejsce(BLB, -12, .50), 34, 16, 'kosc_j', .8)
    lampki(Miejsce(BLB, 30, .72), 3)
    for x, a in ((-34, 22), (176, 34), (420, 30), (505, 22)):
        panel(Miejsce(BLD, x, .5), a, min(13, szer(L.S_BL_DOL, x) * .5), 'antracyt_j', .62, .8, 1)
    for x in (110, 268, 356):
        lampki(Miejsce(BLD, x, .5), 5)


def biodro():
    nowa('detal', 'Biodro osprzęt')
    # chłodnice w dolnej połaci: pierwsza zaczyna się ostrzem jak wlot NACA
    chlodnica(na_x(BD, -214, .54), 118, 5, 27, 6, mat='antracyt_j')
    chlodnica(na_x(BD, -372, .54), 132, 25, 33, 7, mat='antracyt_j')
    for x, a, b in ((-498, 34, 20), (-558, 26, 20), (-668, 30, 18)):
        panel(na_x(BD, x, .5), a, b, 'antracyt_j', 0, .9)
    wlaz(na_x(BD, -606, .52), 22, 18, 'antracyt_j')
    lampki(na_x(BD, -528, .84), 5)
    lampki(na_x(BD, -640, .20), 4)
    # bok
    panel(na_x(BB, -196, .34), 46, 22, 'kosc_j', .2)
    panel(na_x(BB, -206, .72), 30, 16, 'kosc_j', .2, zamki=1)
    panel(na_x(BB, -382, .76), 40, 17, 'kosc_j', .2, zamki=2)
    wlaz(na_x(BB, -262, .76), 20, 15, skos=.2)
    lampki(na_x(BB, -158, .60), 4)
    zaluzja(na_x(BB, -286, .18), 34, 12, 8, 'popiel_c', .2)
    wrota(na_x(BB, -500, .48), 60, 40, .15)
    wlaz(na_x(BB, -556, .64), 24, 18, skos=.15)
    zaluzja(na_x(BB, -556, .28), 30, 16, 7, 'popiel_c', .15)
    lampki(na_x(BB, -470, .76), 6)
    manewrowe(na_x(BB, -704, .52))
    lampki(na_x(BB, -676, .52), 3)
    pokrywy(BB, [x for x in np.arange(-690, -190, 24.0) if min(abs(x - c) for c in (-292, -444, -606)) > 12], .915, 16, 5.6, -1, .2)
    blister(na_x(BB, -590, .74), 5.5, 3.0)
    # wewnętrzny stok przed wyrzutniami i między nimi
    for x, v, a, b in ((-226, .74, 34, 22), (-276, .66, 26, 20)):
        panel(na_x(BG, x, v), a, b, 'kosc_j', .1)
    zaluzja(na_x(BG, -326, .72), 34, 20, 8, 'popiel_c', .1)
    for x in (-470, -552, -634):
        lampki(na_x(BG, x + 1, .92), 4)


def wstegi():
    """Między średnimi wieżami: wrota amunicyjne, kratki i lampy podejściowe."""
    nowa('detal', 'Wstęgi osprzęt')
    S = odsuniety(L.S_BL_GORA, -2.1)
    for x in (560, 420, 308, 196, 84, 30):
        w = szer(L.S_BL_GORA, x) * .62
        m = Miejsce(S, x, .51)
        b = min(13, w - 7)
        if b < 5:
            continue
        nakladka(m, sciety(26, b, 2.2), -.4, 1.4, 'popiel_c', .4)
        nakladka(m, sciety(22, b - 3.4, 1.6), 1.0, 2.2, 'kosc_c', .4)
        for a in (-19, 19):
            lampki(_Przesuniete(m, a, 0), 1, 'swiatlo', dx=2.2, dy=1.6)
    S = odsuniety(L.S_B_GORA, -2.1)
    for i, x in enumerate((-236, -330, -428, -528, -664)):
        m = na_x(S, x, .24)
        nakladka(m, sciety(30, 14, 2.6), -.4, 1.4, 'popiel_c', .4)
        if i % 2:
            for k in range(6):
                nakladka(m, [(-10 + 4 * k - .9, -5), (-10 + 4 * k + .9, -5), (-10 + 4 * k + .9, 5), (-10 + 4 * k - .9, 5)], 1.0, 2.6, 'stal', .3)
        else:
            nakladka(m, sciety(25, 10, 1.8), 1.0, 2.3, 'kosc_c', .4)
        for a in (-22, 22):
            lampki(_Przesuniete(m, a, 0), 1, 'swiatlo', dx=2.2, dy=1.6)


def pokład():
    nowa('detal', 'Pokład osprzęt')
    S = odsuniety(S_POKLAD, 1.4)
    for x, v, a, b, r in ((402, .60, 34, 17, 'w'), (396, .26, 18, 11, 'k'), (584, .55, 26, 12, 'w'), (612, .55, 14, 10, 'k'), (214, .74, 26, 15, 'w'), (246, .77, 20, 9, 'k'), (664, .5, 20, 8, 'k')):
        m = Miejsce(S, x, v)
        if r == 'w':
            wlaz(m, a, b, 'kosc_c')
        else:
            zaluzja(m, a, b, None, 'popiel_c')
    # rząd lamp wzdłuż krawędzi pokładu
    for x in np.arange(176, 720, 34.0):
        lampki(Miejsce(S, x, 1 - 4.0 / float(SZER_POKLADU(np.array(x)))), 1, 'swiatlo', dx=2.4, dy=1.2)


def rynna():
    """Rynna w osi pokładu, od klina nadbudówki po nos: dwa miedziane przewody, szyna między nimi i klamry."""
    nowa('systemy', 'Przewody rynny')
    S = odsuniety(S_POKLAD, -1.3)
    x = np.linspace(koniec_klina(), 742, 84)
    P, N, _, _ = S.ramka(x, 0 * x)
    for y in (-4.1, 4.1):
        rura_gladka(P + (0, y, 0) + N * 1.05, 1.3, 'miedz', 10)
    listwa(P, 2.6, 1.0, 'stal', N, .3, -.3)
    for q in np.arange(232, 736, 30.0):
        nakladka(Miejsce(S, q, 0), [(-1.0, -5.8), (1.0, -5.8), (1.0, 5.8), (-1.0, 5.8)], -.3, 2.6, 'tytan', .3)
    nakladka(Miejsce(S, 744, 0), sciety(9, 11.6, 2), -.3, 2.8, 'tytan', .5)


def maska():
    nowa('detal', 'Bark osprzęt')
    for x, v, a, b in ((300, .86, 40, 12), (352, .87, 26, 11), (470, .88, 30, 9), (110, .89, 34, 13), (-30, .93, 0, 0)):
        if a:
            panel(Miejsce(MA, x, v), a, b, 'kosc_j', -.6, .9, 1)
    zaluzja(Miejsce(MA, 160, .87), 34, 13, 8, 'popiel_c', -.6)
    lampki(Miejsce(MA, 258, .87), 4)
    lampki(Miejsce(MA, 420, .88), 4)
    # ogon kropli
    for x, v, a, b, r in ((-694, .34, 34, 22, 'p'), (-700, .76, 30, 16, 'z'), (-664, .80, 22, 15, 'w'), (-540, .72, 26, 15, 'z'), (-728, .55, 5, 0, 'l')):
        m = Miejsce(MA, x, v)
        {'p': lambda: panel(m, a, b, 'kosc_j'), 'z': lambda: zaluzja(m, a, b, None, 'popiel_c'), 'w': lambda: wlaz(m, a, b), 'l': lambda: lampki(m, 5)}[r]()


def mostek():
    nowa('detal', 'Mostek osprzęt')
    # piętro dolne
    for x, v, a, b, r in ((92, .23, 30, 13, 'p'), (54, .26, 16, 12, 'w'), (-26, .115, 38, 11, 'p'), (-72, .105, 24, 10, 'z'), (-128, .105, 36, 11, 'p'), (-172, .10, 15, 10, 'w'),
                          (10, .15, 4, 0, 'l'), (-99, .105, 3, 0, 'l'), (130, .20, 4, 0, 'l')):
        m = Miejsce(KA, x, v)
        {'p': lambda: panel(m, a, b, 'kosc_j', -.2), 'z': lambda: zaluzja(m, a, b, None, 'popiel_c'), 'w': lambda: wlaz(m, a, b), 'l': lambda: lampki(m, int(a))}[r]()
    # dach: radomy, kratki klimatyzacji, włazy
    for x, v, a, b, r in ((-96, .82, 28, 12, 'z'), (-60, .84, 16, 11, 'w'), (-150, .80, 0, 0, 'b'), (-24, .87, 18, 9, 'p')):
        m = Miejsce(KA, x, v)
        {'p': lambda: panel(m, a, b, 'kosc_j'), 'z': lambda: zaluzja(m, a, b, None, 'popiel_c'), 'w': lambda: wlaz(m, a, b), 'b': lambda: blister(m, 6.4, 4.4)}[r]()
    # osłona reaktora
    for x, v, a, b, r in ((-234, .20, 38, 15, 'p'), (-282, .20, 28, 14, 'z'), (-360, .20, 34, 13, 'p'), (-404, .20, 22, 12, 'w'), (-252, .46, 5, 0, 'l'), (-372, .46, 5, 0, 'l')):
        m = Miejsce(KA, x, v)
        {'p': lambda: panel(m, a, b, 'kosc_j'), 'z': lambda: zaluzja(m, a, b, None, 'popiel_c'), 'w': lambda: wlaz(m, a, b), 'l': lambda: lampki(m, int(a))}[r]()


def burty():
    for f in (malowanie, napisy, oznaczenia, blotnik, biodro):
        obie(f)


def gora():
    for f in (wstegi, pokład, maska, mostek):
        obie(f)
    with srodek():
        rynna()
