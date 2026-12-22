"""Pancerz jachtu: gładkie duże połacie, w grzbietach błotników, bioder i przypór wycięte rynny szklanych galerii."""

import numpy as np

import kadlub
import linie as L
import warsztat as W
from plyty import Miejsce, poszyj, zaluzja
from powierzchnie import Pow, loft, pas
from powloki import CIECIA_BL, S_PROG, S_PROG_B, WSTEGA_B, WSTEGA_BL, _linie_blotnika, odsuniety, rant
from warsztat import nowa, obie, srodek
from wspolne import FAS_B, FAS_BL, GAL_B, GAL_BL, GAL_P, V_MOST, skorupa


def blotnik():
    g, d = _linie_blotnika()
    nowa('kadłub', 'Błotnik bok')
    poszyj(L.S_BL_BOK, g, (0, 1), 240, 2.0, brzegi=(.3, .3, 0, .3))
    nowa('kadłub', 'Błotnik próg')
    # środek progu zajmują przeszklone pokłady; ciemne płyty zostają na obu końcach
    (a0, a1), (b0, b1) = FAS_BL
    poszyj(S_PROG, d[:2], (0, 1), 200, 1.6, 'antracyt', brzegi=(.3, .3, .3, 0), krok=6.0, pod=None)
    poszyj(S_PROG, d[4:], (0, 1), 200, 1.6, 'antracyt', brzegi=(.3, .3, .3, 0), krok=6.0, pod=None)
    skorupa(S_PROG, d[0][0], a1, lambda x: np.clip((np.asarray(x, float) - a0) / (a1 - a0), 0, .999), 1, 'szew', -1.3, 4, 60, 6)
    skorupa(S_PROG, b0, d[-1][0], 0, lambda x: np.clip((np.asarray(x, float) - b0) / (b1 - b0), .001, 1), 'szew', -1.3, 4, 90, 6)
    rant(L.S_BL_BOK, -78, 812, .995, (60, 200))
    nowa('kadłub', 'Błotnik grzbiet')
    x0, x1 = GAL_BL
    a, b = WSTEGA_BL
    poszyj(L.S_BL_GORA, [x1, 696, 846], (0, 1), 160, 2.0, brzegi=(.2, .3, 0, 0), npod=(60, 6))
    poszyj(L.S_BL_GORA, [-80, x0], (0, 1), 160, 2.0, brzegi=(.3, .2, 0, 0), npod=(30, 6))
    c = [x0] + [x for x in CIECIA_BL if x0 + 40 < x < x1 - 40] + [x1]
    # podkład kończy się przed ścianą galerii: jest prostopadły do pancerza, a ściana pionowa, więc przy samej krawędzi wystawałby do środka
    for p, q, p1, q1 in ((0, a, 0, a - .07), (b, 1, b + .07, 1)):
        poszyj(L.S_BL_GORA, c, (p, q), 240, 2.0, brzegi=(.2, .2, 0, 0), pod=None)
        skorupa(L.S_BL_GORA, x0 - 4, x1 + 4, p1, q1, 'szew', -1.3, 4, 150, 3)


def biodro():
    nowa('kadłub', 'Biodro bok')
    # trzecia płyta jest na tyle długa, że mieści całą nazwę statku bez szwu
    poszyj(L.S_B_BOK, (0, .155, .335, .775, .89, 1), (0, 1), 420, 2.1, brzegi=(0, .3, .3, 0))
    nowa('kadłub', 'Biodro próg')
    poszyj(S_PROG_B, [0, FAS_B[0]], (0, 1), 200, 1.7, 'antracyt', brzegi=(0, .3, 0, .3), krok=6.0)
    # za ostatnią kabiną jasna osłona maszynowni z żaluzją: ciemna płyta wyglądała z daleka jak dziura w burcie
    poszyj(S_PROG_B, [FAS_B[1], 1], (0, 1), 200, 1.7, 'kosc', brzegi=(.3, .3, 0, .3), krok=6.0)
    zaluzja(Miejsce(odsuniety(S_PROG_B, 1.7), .5 * (FAS_B[1] + 1) + .001, .50), 17, 30, 7, 'popiel_c', 0, True)
    rant(L.S_B_BOK, .163, .992, .006, (.10, .02))
    nowa('kadłub', 'Biodro grzbiet')
    (u0, u1), (a, b) = GAL_B, WSTEGA_B
    cz = [u0, .155, .345, .555, .775, u1]
    poszyj(L.S_B_GORA, cz, (0, a), 240, 2.1, brzegi=(0, .2, 0, 0), pod=None)
    poszyj(L.S_B_GORA, [u0, .12, .30, .47, .64, .80, u1], (b, 1), 240, 2.1, brzegi=(.2, .2, 0, 0), pod=None)
    poszyj(L.S_B_GORA, [0, u0], (0, 1), 160, 2.1, brzegi=(0, .2, 0, 0), pod=None)
    poszyj(L.S_B_GORA, [u1, 1], (0, 1), 160, 2.1, brzegi=(.2, .3, 0, 0), pod=None)
    skorupa(L.S_B_GORA, u0, u1, 0, a - .03, 'szew', -1.3, 4, 120, 3)
    skorupa(L.S_B_GORA, u0, u1, b + .035, 1, 'szew', -1.3, 4, 120, 8)
    skorupa(L.S_B_GORA, 0, u0, 0, 1, 'szew', -1.3, 4, 12, 12)
    skorupa(L.S_B_GORA, u1, 1, 0, 1, 'szew', -1.3, 4, 12, 12)


def v_dachu(x):
    """Krawędź otworu w masce: obrys stopy nadbudówki i szklanego dachu."""
    x = np.asarray(x, float)
    return np.where(x > 792, 0, np.clip(L.K_SZER(np.clip(x, -520, 792)) / L.BARK(x)[..., 1], 0, 1))


def bark():
    nowa('kadłub', 'Bark maski')
    s = lambda c, k=.9: (lambda v, c=c, k=k: c - k * 60 * np.asarray(v, float))
    poszyj(L.S_MASKA, [-520, s(-352), s(-172), s(30), s(212), s(392), s(566), s(722), 806], (v_dachu, 1), 240, 1.9, brzegi=(.4, .4, 0, 0), pod=None)
    skorupa(L.S_MASKA, -520, 806, v_dachu, 1, 'szew', -1.3, 4, 260, 6)
    nowa('kadłub', 'Nos')
    poszyj(L.S_MASKA, [806, 846], (0, 1), 80, 1.9, brzegi=(.4, .3, .4, 0), npod=(20, 8))
    poszyj(L.S_NOS, [680, 760, 846], (0, 1), 90, 1.6, 'popiel', brzegi=(0, .3, .3, .3), npod=(30, 3))
    nowa('kadłub', 'Ogon kropli')
    poszyj(L.S_MASKA, [-770, s(-664, .3), s(-520, .0)], (0, 1), 200, 2.0, brzegi=(.4, .4, .4, 0), npod=(50, 10))


def luk(g=True):
    """Powierzchnie przypory: górna i dolna."""
    A, B = L.P_PRZOD, L.P_TYL
    gr = lambda t: np.interp(t, [0, .5, 1], [13, 10.5, 7.5])
    G = pas(B, A, lambda t: gr(t) * .55, 1)
    if G.ramka(np.array(.5), np.array(.5))[1][2] < 0:
        G = pas(B, A, lambda t: gr(t) * .55, -1)
    return G, pas(B, A, lambda t: -gr(t) * .45, G.znak), gr


def przypora():
    """Łuk od nadbudówki na biodro; środkiem biegnie rynna szklanego mostu."""
    G, D, gr = luk()
    (t0, t1), (a, b) = GAL_P, V_MOST
    nowa('kadłub', 'Przypora rdzeń')
    k = np.r_[.02, .10, .19, a - .001, a + .012, .5, b - .012, b + .001, .81, .90, .98]
    t = np.r_[0, t0, t0 + .001, np.linspace(t0 + .02, t1 - .02, 46), t1 - .001, t1, 1]
    T, K = np.meshgrid(t, k, indexing='ij')
    g, d = G.p(T, K), D.p(T, K)
    N = G.ramka(T, K)[1]
    w = np.where((K > a) & (K < b) & (T > t0) & (T < t1), np.minimum(7.4, gr(T) * .62), 1.2)
    loft(np.concatenate([g - N * w[..., None], (d + N * 1.2)[:, ::-1]], 1), 'szew', False)
    nowa('kadłub', 'Przypora')
    s = lambda c, q: (lambda v, c=c, q=q: c + q * (np.asarray(v, float) - .5))
    for p, q in ((.075, a), (b, .925)):
        poszyj(G, [t0, s(.36, .06), s(.68, .04), t1], (p, q), 260, 1.6, brzegi=(.2, .2, .3, .2) if p < .5 else (.2, .2, .2, .3), pod=None)
    poszyj(G, [0, t0], (.075, .925), 200, 1.6, brzegi=(0, .2, .3, .3), pod=None)
    poszyj(G, [t1, 1], (.075, .925), 200, 1.6, brzegi=(.2, 0, .3, .3), pod=None)
    nowa('kadłub', 'Przypora spód')
    Do = Pow(D.f, -D.znak, D.u, D.v)
    poszyj(Do, [0, .33, .66, 1], (.075, .925), 260, 1.4, 'popiel', brzegi=(0, 0, .3, .3), pod=None)
    for v in (0.0, 1.0):
        kadlub._krawedz_przypory(G, v, gr)


def zbuduj():
    for f in (blotnik, biodro, bark, przypora):
        obie(f)
    with srodek():
        kadlub.czub()
        W.CZESCI.pop()                      # klin pokładu artyleryjskiego: na jachcie w tym miejscu zaczyna się szklany dach
