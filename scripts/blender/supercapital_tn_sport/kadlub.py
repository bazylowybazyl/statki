"""Pancerz kadłuba: maska z pokładem artyleryjskim, błotniki, biodra, przypory, ogon kropli i wanna."""
import math

import numpy as np

import linie as L
from plyty import poszyj, rysuj
from powierzchnie import Pow, jedn, listwa, loft, pas, podklad
from powloki import (CIECIA_B, CIECIA_BL, S_POKLAD, S_PROG, S_PROG_B, SZER_POKLADU, WSTEGA_B, WSTEGA_BL, X_POKLAD, _linie_blotnika, _poklad, odsuniety, rant, v_wew)
from warsztat import nowa, obie, srodek


# ------------------------------------------------------------------ błotnik przedni
def blotnik():
    g, d = _linie_blotnika()
    nowa('kadłub', 'Błotnik bok')
    poszyj(L.S_BL_BOK, g, {None: (0, 1), 1: (0, .5, 1), 2: (0, .5, 1)}, 150, 2.0, brzegi=(.3, .3, 0, .3), rysy=.9, bez_rys=(3,))
    nowa('kadłub', 'Błotnik próg')
    poszyj(S_PROG, d, (0, 1), 120, 1.6, 'antracyt', brzegi=(.3, .3, .3, 0), krok=6.0)
    rant(L.S_BL_BOK, -78, 812, .995, (60, 200))
    nowa('kadłub', 'Błotnik grzbiet')
    c = [x for x in CIECIA_BL]
    x0 = 636
    # za nosem: pełna szerokość; dalej wargi po obu stronach wstęgi
    poszyj(L.S_BL_GORA, [x0, 696, 846], (0, 1), 120, 2.0, brzegi=(.6, .3, 0, 0), npod=(60, 6))
    wy = [q for q in c if q < x0] + [x0]
    for a, b in ((0, WSTEGA_BL[0]), (WSTEGA_BL[1], 1)):
        poszyj(L.S_BL_GORA, wy, (a, b), 150, 2.0, brzegi=(.3, .6, 0, 0), pod=None)
    podklad(L.S_BL_GORA, 'szew', -4.4, 150, 8, (-80, x0), gr=3)
    nowa('kadłub', 'Błotnik wstęga')
    S = odsuniety(L.S_BL_GORA, -3.4)
    poszyj(S, [-80, 20, 118, 216, 314, 412, 510, 580, x0], (WSTEGA_BL[0] + .015, WSTEGA_BL[1] - .015), 200, 1.2, 'popiel', brzegi=(.3, .5, .2, .2), pod=None, gr=1.0, odcienie=False)
    rysuj('Linie błotnika')


# ------------------------------------------------------------------ biodro
def biodro():
    nowa('kadłub', 'Biodro bok')
    poszyj(L.S_B_BOK, CIECIA_B, {None: (0, .5, 1), 0: (0, 1), 2: (0, 1), 4: (0, 1)}, 160, 2.1, brzegi=(0, .3, .3, 0), barwy={0: 'antracyt'}, rysy=1, bez_rys=(0, 2))
    nowa('kadłub', 'Biodro próg')
    poszyj(S_PROG_B, CIECIA_B, (0, 1), 130, 1.7, 'antracyt', brzegi=(0, .3, 0, .3), krok=6.0)
    rant(L.S_B_BOK, .163, .992, .006, (.10, .02))
    nowa('kadłub', 'Biodro grzbiet')
    poszyj(L.S_B_GORA, CIECIA_B, (0, WSTEGA_B[0]), 190, 2.1, brzegi=(0, .3, 0, 0), pod=None)
    poszyj(L.S_B_GORA, [0, .12, .30, .47, .60, .80, 1], {None: (WSTEGA_B[1], 1), 3: (WSTEGA_B[1], .70, 1), 4: (WSTEGA_B[1], 1)}, 110, 2.1, brzegi=(0, .3, 0, 0), pod=None, rysy=.8)
    podklad(L.S_B_GORA, 'szew', -4.4, 150, 10, (0, 1), gr=3)
    nowa('kadłub', 'Biodro wstęga')
    S = odsuniety(L.S_B_GORA, -3.4)
    poszyj(S, np.linspace(.012, 1, 9).tolist(), (WSTEGA_B[0] + .01, WSTEGA_B[1] - .01), 200, 1.2, 'popiel', brzegi=(.3, .5, .2, .2), pod=None, gr=1.0, odcienie=False)
    rysuj('Linie biodra')


# ------------------------------------------------------------------ maska i ogon kropli
def bark():
    nowa('kadłub', 'Bark maski')
    s = lambda c, k=.9: (lambda v, c=c, k=k: c - k * 60 * np.asarray(v, float))
    ciecia = [-520, s(-352), s(-172), s(30), s(212), s(392), s(566), s(722), 806]
    poszyj(L.S_MASKA, ciecia, (lambda x: v_wew(x) + .5 / L.BARK(x)[..., 1], 1), 130, 1.9, brzegi=(.4, .4, 0, 0), npod=(200, 12), rysy=.8)
    nowa('kadłub', 'Nos')
    poszyj(L.S_MASKA, [806, 846], (0, 1), 80, 1.9, brzegi=(.4, .3, .4, 0), pod=None)
    poszyj(L.S_NOS, [680, 760, 846], (0, 1), 90, 1.6, 'popiel', brzegi=(0, .3, .3, .3), npod=(30, 3))
    nowa('kadłub', 'Ogon kropli')
    poszyj(L.S_MASKA, [-770, s(-664, .3), s(-520, .0)], {0: (0, .5, 1), 1: (0, .5, 1)}, 110, 2.0, brzegi=(.4, .4, .4, 0), pod=None, rysy=1)
    rysuj('Linie barku')


def koniec_klina():
    """x, w którym grzbiet klina nadbudówki schodzi do poziomu pokładu."""
    x = np.linspace(200, 250, 1001)
    return float(np.interp(0, -(L.K_SZCZYT(x) + 2.0 - L.MASKA(x)[:, 2] - 6.7), x))


def poklad():
    """Pokład artyleryjski: ciemniejszy klin z mostkiem na końcu, grodź boczna i listwa świetlna."""
    nowa('kadłub', 'Pokład artyleryjski')
    s = lambda c, k=1.0: (lambda v, c=c, k=k: c - k * 34 * np.asarray(v, float))
    poszyj(S_POKLAD, [150, s(236, .8), s(400, .8), s(590, .8), s(690, .6), 806], (lambda x: np.minimum(.9, 7 / SZER_POKLADU(x)), 1), 240, 1.3, 'popiel',
           brzegi=(.3, .3, .6, 0), gr=1.4, npod=(120, 8), dp=2.4, odcienie=False, rysy=1, krok=6.0)
    rysuj('Linie pokładu', 'grafit_j')
    x = np.linspace(X_POKLAD[0], X_POKLAD[1] - 2, 90)
    w = SZER_POKLADU(x)
    a = _poklad(x, np.ones(90))
    listwa(a - (0, 0, 8.6), 2.4, 9.2, 'popiel_c', (0, 0, 1), .5)
    # listwa na styku klina nadbudówki z pokładem
    x1 = koniec_klina()
    x = x1 - (x1 - 152) * np.linspace(0, 1, 70) ** 2
    v = np.linspace(0, 1, 400)
    y = np.zeros(70)
    for i, q in enumerate(x[1:], 1):
        K = L.KABINA.p(np.full(400, q), v)
        dz = K[:, 2] + 2.0 - (L.MASKA(np.array(q))[2] + 6.7 - .0013 * K[:, 1] ** 2)
        y[i] = np.interp(0, dz, K[:, 1])
    P = np.c_[x, y, L.MASKA(x)[:, 2] + 6.7 - .0013 * y * y]
    listwa(P, 2.6, 4.2, 'popiel_c', (0, 0, 1), .4, -3.3)


# ------------------------------------------------------------------ przypora
def przypora():
    A, B = L.P_PRZOD, L.P_TYL
    gr = lambda t: np.interp(t, [0, .5, 1], [13, 10.5, 7.5])
    G = pas(B, A, lambda t: gr(t) * .55, 1)
    if G.ramka(np.array(.5), np.array(.5))[1][2] < 0:
        G.znak = -1
        G = pas(B, A, lambda t: gr(t) * .55, -1)
    D = pas(B, A, lambda t: -gr(t) * .45, G.znak)
    nowa('kadłub', 'Przypora rdzeń')
    n, m = 50, 11
    t, k = np.linspace(0, 1, n), np.linspace(0.02, .98, m)
    T, K = np.meshgrid(t, k, indexing='ij')
    g, d = G.p(T, K), D.p(T, K)
    N = G.ramka(T, K)[1]
    loft(np.concatenate([g - N * 1.2, (d + N * 1.2)[:, ::-1]], 1), 'szew')
    nowa('kadłub', 'Przypora')
    s = lambda c, q: (lambda v, c=c, q=q: c + q * (np.asarray(v, float) - .5))
    ciecia = [0, s(.26, .10), s(.62, .05), 1]
    poszyj(G, ciecia, (.075, .925), 200, 1.6, brzegi=(0, 0, .3, .3), pod=None, rysy=1)
    rysuj('Linie przypory')
    nowa('kadłub', 'Przypora spód')
    Do = Pow(D.f, -D.znak, D.u, D.v)
    poszyj(Do, [0, .3, .65, 1], (.075, .925), 200, 1.4, 'popiel', brzegi=(0, 0, .3, .3), pod=None)
    for v in (0.0, 1.0):
        _krawedz_przypory(G, v, gr)


def _krawedz_przypory(G, v, gr):
    """Pełna krawędź przypory. Wyrasta ostrzem z brzegu barku maski, na drugim końcu zwęża się i wchodzi w grzbiet biodra."""
    n = 64
    t = np.linspace(.03, .97, n)
    P, N = G.p(t, np.full(n, v)), G.ramka(t, np.full(n, .5))[1]
    bok = np.sign((np.cross(np.gradient(P, axis=0), N) * (P - G.p(t, np.full(n, .5)))).sum(-1)[n // 2])
    q = gr(t)
    # początek: wzdłuż brzegu barku, ku dziobowi przy krawędzi przedniej, ku rufie przy tylnej
    x0 = G.p(np.array(0.0), np.array(v))[0]
    x = x0 + (1 if v else -1) * np.linspace(78, 12, 12)
    Pp, Np, _, _ = L.S_MASKA.ramka(x, np.ones(12))
    Pp = Pp + Np * .5
    s = np.linspace(0, 1, 13)[1:]
    if v:                       # przednia: skręca wzdłuż linii, na której przypora leży na biodrze
        Pk, Nk, _, _ = G.ramka(np.ones(12), 1 - .46 * s)
        Pk = Pk - Nk * (1.8 * s * s)[:, None]
    else:                       # tylna: dalej wzdłuż wewnętrznej wargi biodra, coraz głębiej pod poszycie
        U, V = np.meshgrid(np.linspace(0, 1, 401), np.linspace(0, 1, 101), indexing='ij')
        B = L.S_B_GORA.p(U, V)

        def na_biodrze(c):
            i = np.argmin((B[..., 0] - c[0]) ** 2 + (B[..., 1] - c[1]) ** 2)
            return np.array([U.flat[i], V.flat[i]])
        a, b = na_biodrze(P[-1]), na_biodrze(P[-1] + jedn(P[-1] - P[-4]) * 40)
        b[1] = max(b[1], WSTEGA_B[1] + .09)
        Pk, Nk, _, _ = L.S_B_GORA.ramka(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s)
        h0 = float((P[-1] - L.S_B_GORA.p(np.array(a[0]), np.array(a[1]))) @ N[-1])
        Pk = Pk + Nk * (h0 + (-2.6 - h0) * s * s * (3 - 2 * s))[:, None]
    C, M = np.concatenate([Pp, P, Pk]), np.concatenate([Np, N, Nk])
    q = np.r_[np.full(12, q[0]), q, np.full(12, q[-1])]
    # wygładzenie przejść i równy podział po długości
    for _ in range(3):
        C[1:-1] = .25 * C[:-2] + .5 * C[1:-1] + .25 * C[2:]
        M[1:-1] = .25 * M[:-2] + .5 * M[1:-1] + .25 * M[2:]
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    e = np.linspace(0, d[-1], 110)
    C, M, q = (np.stack([np.interp(e, d, w[:, i]) for i in range(w.shape[1])], 1) for w in (C, M, q[:, None]))
    T = jedn(np.gradient(C, axis=0))
    S = jedn(np.cross(T, M)) * bok
    M = jedn(M - T * (M * T).sum(-1, keepdims=True))
    k = np.clip(np.minimum(.04 + .96 * (e / 120) ** .85, .10 + .90 * (d[-1] - e) / 60), 0, 1)[:, None]
    Q = np.stack([C + (-S * 5.4 + M * (q * .30 + 1.6)) * k, C + (-S * 1.6 + M * (q * .17 + 1.2)) * k, C + S * 1.2 * k, C - (S * 1.6 + M * (q * .15 + 1.0)) * k,
                  C - (S * 5.4 + M * (q * .26 + 1.2)) * k], 1)
    loft(Q, 'kosc')


def czub():
    """Czub: jedna ostra bryła. Górna i dolna osłona schodzą się ku końcowi, w szczelinie między nimi szkło i światło dziobowe."""
    x0, x1 = 846.8, 884.0
    t = np.r_[np.linspace(0, .56, 7), 1 - .40 * np.cos(np.linspace(.12, 1, 12) * math.pi / 2)]
    x = x0 + (x1 - x0) * t
    k = np.sqrt(np.maximum(0, 1 - (np.maximum(x - 866, 0) / (x1 + .04 - 866)) ** 2))
    w = np.minimum(x, 879.9)
    zs = -28.7
    kr, ob = L.KRAW(w), L.OBRYS(w)
    sc = (.10 + .26 * t ** 2) * (kr[:, 2] - ob[:, 2])          # szczelina zwęża się ku czubkowi
    sz = kr[:, 1] / ob[:, 1] * (1 - .02 * t)                    # dolna osłona dochodzi do obrysu górnej

    def bryla(y, z, mat, gladko=False):
        """Przekroje z połówek (y, z), od osi do osi; skalowane ku czubkowi."""
        y, z = np.array(y).T * k[:, None], zs + (np.array(z).T - zs) * k[:, None]
        P = np.stack([np.repeat(x[:, None], y.shape[1], 1), y, z], -1)
        loft(np.concatenate([P, P[:, -2:0:-1] * (1, -1, 1)], 1), mat, gladko)
    nowa('kadłub', 'Czub górny')
    r = [f(w) for f in (L.MASKA, L.BARK, L.WEW, L.GRZB, L.BOK)]
    y = [p[:, 1] * 1.02 + (1.5 if i else 0) for i, p in enumerate(r)] + [kr[:, 1] * 1.02 + 1.5, 0 * x]
    z = [p[:, 2] + 1.9 for p in r] + [kr[:, 2] - sc, kr[:, 2] - sc]
    bryla(y, z, 'antracyt_j')
    nowa('kadłub', 'Czub dolny')
    r = [f(w) for f in (L.OBRYS, L.OBLO1, L.OBLO2, L.STEPKA)]
    y = [0 * x] + [p[:, 1] * sz * 1.02 + (1.5 if i < 3 else 0) for i, p in enumerate(r)]
    z = [ob[:, 2] + sc] + [p[:, 2] - 1.9 * (i > 0) + sc * (i == 0) for i, p in enumerate(r)]
    bryla(y, z, 'antracyt_j')
    nowa('systemy', 'Światło czuba')
    yc = kr[:, 1] * .97
    bryla([0 * x, yc, yc, 0 * x], [kr[:, 2] + 1, kr[:, 2] + 1, ob[:, 2] - 1, ob[:, 2] - 1], 'szklo')
    m = .5 * (kr[:, 2] + ob[:, 2])
    P = np.c_[x, yc * k, zs + (m - zs) * k]
    P = np.concatenate([P * (1, -1, 1), P[::-1]])
    T = jedn(np.gradient(P, axis=0))
    N = np.c_[T[:, 1], -T[:, 0], 0 * T[:, 0]]
    N = N * np.sign((N * (P - (850, 0, 0))).sum(1))[:, None]
    q = np.r_[t, t[::-1]]
    listwa(P - N * .3, 1.35 - .55 * q, .75, 'swiatlo', N, .1)
    # zakończenie koryta pokładu: klin z okiem dalmierza
    nowa('kadłub', 'Klin pokładu')
    x = np.array([794., 801, 807, 813, 818])
    b = np.array([5.2, 4.6, 3.4, 1.7, .35])
    zd = L.MASKA(x)[:, 2]
    h = np.array([5.6, 5.8, 4.6, 2.9, 2.0])
    Q = np.stack([np.c_[x, -b - .8, zd - 1.5], np.c_[x, b + .8, zd - 1.5], np.c_[x, b, zd + h - 1.0], np.c_[x, b * .7, zd + h], np.c_[x, -b * .7, zd + h], np.c_[x, -b, zd + h - 1.0]], 1)
    loft(Q, 'popiel_c', False)


def zbuduj():
    for f in (blotnik, biodro, bark, poklad, przypora):
        obie(f)
    with srodek():
        czub()
