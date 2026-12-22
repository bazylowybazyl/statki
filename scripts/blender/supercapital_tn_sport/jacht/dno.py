"""Spód jachtu: przód gondoli to salon ze szklanym dnem, dalej pierścień dokujący, luki bagażowe i dysze jak na okrętach floty."""
import math

import numpy as np

import spod
import warsztat as W
from plyty import poszyj
from powierzchnie import listwa, loft, rama_na
from powloki import lampa
from przesla import Wneka
from rzeczy import LUNETA, SOFA, balustrada, czlowiek, donica, grupa, lada, schody, stolik
from spod import G_DOL, G_GORA, G_KANT, G_OS, G_PAS, S_DNO, S_LISTWA, S_SKOS, SZER, X0, X1
from warsztat import los, nowa, obie, pud, srodek

XA, XB = 156.0, 342.0                       # szklana część gondoli
M = 13                                      # punktów na połowę przekroju


def obrys(x, d=0.0):
    """Gładki przekrój gondoli od lewej krawędzi przez dno do prawej: (2M − 1) x (y, z); d — odsunięcie do środka."""
    q = np.array(float(x))
    P = np.array([np.array(f(q))[1:] for f in (G_PAS, G_KANT, G_DOL, G_OS)])
    P[2] += (P[1] - P[2]) * .10
    P = np.concatenate([P, P[-2::-1] * (-1, 1)])
    for _ in range(3):                                          # zaokrąglenie kantów z zachowaniem końców
        A = np.empty((2 * len(P), 2))
        A[0], A[-1] = P[0], P[-1]
        A[1:-1:2] = P[:-1] * .75 + P[1:] * .25
        A[2::2] = P[:-1] * .25 + P[1:] * .75
        P = A
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, s[-1], 2 * M - 1)
    P = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1)
    T = np.gradient(P, axis=0)
    N = np.stack([T[:, 1], -T[:, 0]], 1) / np.linalg.norm(T, axis=1, keepdims=True)
    N *= np.sign(N[M - 1, 1]) * -1                              # na dnie normalna w dół, czyli na zewnątrz
    return P - N * d, N


def _pas(x, d=0.0, i0=0, i1=None):
    P, N = obrys(x, d)
    P, N = P[i0:i1], N[i0:i1]
    return np.c_[np.full(len(P), x), P], np.c_[0 * P[:, 0], N]


def szklane_dno():
    nowa('nadbudówka', 'Szklane dno')
    x = np.linspace(XA, XB, 46)
    loft(np.array([np.concatenate([_pas(q)[0], _pas(q, .8)[0][::-1]]) for q in x]), 'szyba')
    nowa('nadbudówka', 'Szklane dno żebra')
    for i, q in enumerate(np.arange(XA + 20, XB - 6, 20.0)):
        P, N = _pas(q)
        listwa(P, 2.4 if i % 3 == 2 else 1.3, 1.6, 'kosc_j', N, .3, -.6)
    for k in (3, M - 1, 2 * M - 5):
        P = np.array([_pas(q)[0][k] for q in x])
        N = np.array([_pas(q)[1][k] for q in x])
        listwa(P, 1.5, 1.4, 'kosc_j', N, .3, -.6)
    nowa('kadłub', 'Szklane dno ramy')
    for q, w in ((XA - 1, 7.0), (XB + 1, 5.0)):
        P, N = _pas(q)
        listwa(P, w, 4.2, 'kosc', N, 1.0, -1.8)
    # czub gondoli przed szkłem
    x = np.r_[np.linspace(XB, X1 - 3, 8), X1]
    Q = [_pas(min(q, X1 - 3))[0] for q in x]
    Q[-1] = Q[-1] * (0, .25, 1) + (X1, 0, 0) + (0, 0, 1) * (Q[-1][:1] - Q[-1]) * .7
    loft(np.array(Q), 'kosc')


TARASY = [(162, 196, -149.4), (196, 232, -142.6), (232, 266, -135.4), (266, 298, -128.2), (298, 325, -121.2)]


def salon():
    """Tarasy schodzące ku szklanemu dnu: ze środka patrzy się prosto w dół."""
    nowa('wnętrza', 'Salon pod gwiazdami tarasy')
    x = np.linspace(XA + .5, XB - 1, 40)
    w, z = SZER(x) * 1.0, np.array([float(G_PAS(np.array(q))[2]) for q in x])
    loft(np.stack([np.c_[x, -w, z + .4], np.c_[x, w, z + .4], np.c_[x, w, z + 2], np.c_[x, -w, z + 2]], 1), 'sciana', False)
    for s in (-.62, -.22, .22, .62):
        listwa(np.c_[x, w * s, z + .5], 1.5, .5, 'cieplo', (0, 0, -1), .05)
    # tylna ściana z barem i wejściami
    P = _pas(XA + 3, 1.0)[0]
    loft(np.stack([P, P + (1.2, 0, 0)]), 'sciana', False)
    for y in (-30, -18, -6, 6, 18, 30):
        pud(XA + 4.6, y, -148, -131, .5, 9.6, 'pokoj' if abs(y) != 18 else 'pokoj_c', 0)
    for i, (x0, x1, z0) in enumerate(TARASY):
        t = np.linspace(x0, x1, 9)
        b = SZER(t) * .60
        P = np.c_[t, b, 0 * t + z0]
        if i == 0:
            loft(np.stack([P, P * (1, -1, 1), P * (1, -1, 1) - (0, 0, 1.4), P - (0, 0, 1.4)], 1), 'drewno_j', False)
        else:                                       # szklana podłoga na białym ruszcie: z dołu widać ludzi, z góry gwiazdy
            loft(np.stack([P, P * (1, -1, 1), P * (1, -1, 1) - (0, 0, .5), P - (0, 0, .5)], 1), 'szyba', False)
            for q in np.linspace(x0 + .7, x1 - .7, 5):
                W.belka((q, -float(np.interp(q, t, b)), z0 - .9), (q, float(np.interp(q, t, b)), z0 - .9), .9, .9, 'kosc_j')
            for q in (-.34, .34):
                listwa(np.c_[t, b * q, 0 * t + z0 - 1.3], .7, .8, 'kosc_j', (0, 0, 1), 0)
        for s in (1, -1):
            listwa(P * (1, s, 1) - (0, 0, .7), 1.6, .9, 'kosc_j', (0, s, 0), .2, -.3)
            listwa(P * (1, s, 1) - (0, s * 1.6, 1.4), .8, .4, 'cieplo', (0, 0, -1), .05)
            balustrada((P * (1, s, 1) - (0, s * .8, 0))[:, :2], z0)
        if i < len(TARASY) - 1:
            zn = TARASY[i + 1][2]
            schody(x1 + 1.0, x1 - 8.5, -5.2, 5.2, z0, zn)
            for s in (1, -1):
                balustrada(np.array([[x1 + .2, s * 6.4], [x1 + .2, s * float(SZER(np.array(x1))) * .58]]), zn)
        else:
            balustrada(np.array([[x1 - .8, -b[-1] * .9], [x1 - .8, b[-1] * .9]]), z0)
    nowa('wnętrza', 'Salon pod gwiazdami wyposażenie')
    a = np.linspace(-1.1, 1.1, 14)
    lada(np.c_[XA + 7 + np.cos(a) * 9, np.sin(a) * 15], TARASY[0][2], stolki=1)
    for i, (x0, x1, z0) in enumerate(TARASY):
        for s in (1, -1):
            b = float(SZER(np.array(.5 * (x0 + x1)))) * .60
            for q in np.arange(x0 + 6, x1 - 3, 8.5):
                y = s * (b - 2.4)
                r = los.random()
                if r < .62:
                    czlowiek(q, y, z0, s * math.pi / 2 + los.uniform(-.4, .4))
                elif r < .80 and i < 4:
                    LUNETA(q, y - s * 1.0, z0, s * math.pi / 2)
            if i in (1, 2, 3):
                SOFA(.5 * (x0 + x1) + 1, s * b * .52, z0, s * math.pi / 2, .82)
                czlowiek(.5 * (x0 + x1) + 1.5, s * b * .52 + s * .4, z0 - .2, s * math.pi / 2, 'siedzi')
            if i in (0, 1):
                stolik(x1 - 9, s * b * .60, z0, 3, .8)
                donica(x0 + 3.5, s * (b - 3.6), z0, 2.0)
    grupa(312, 0, TARASY[4][2], 3)


def stepka():
    """Poszycie gondoli za szklaną częścią, z rzędami okien w bocznej galerii."""
    nowa('kadłub', 'Stępka')
    s = lambda c, k: (lambda v, c=c, k=k: c + k * (np.asarray(v, float) - .5))
    ko = [X0, -470, -330, -190, -50, 60, XA - 3]
    poszyj(S_LISTWA, ko[:-1] + [214, 306, 366], (0, 1), 150, 1.4, 'kosc', brzegi=(.3, .3, 0, 0), pod=None, d=3)
    poszyj(S_SKOS, [X0] + [s(c, 13) for c in ko[1:-1]] + [ko[-1]], (0, 1), 160, 1.8, brzegi=(.3, .3, 0, .3), pod=None, d=3)
    poszyj(S_DNO, ko, (0, 1), 170, 1.5, 'popiel', brzegi=(.3, .3, .3, .4), pod=None, d=3)
    nowa('systemy', 'Galeria stępki')
    G = Wneka(lambda x: G_PAS(x) - (0, 0, .6), lambda x: G_KANT(x) + (0, 0, .6), -528, XA - 4, (0, 1, 0), 7.5, .5)
    G.tlo()
    G.krawedzie()
    gr = [G.droga(x) for x in (-528, -470, -400, -330, -262, -190, -120, -50, 20, 90, XA - 4)]
    G.odcinki(['chlodnica', 'rurociag'], gr[:3], lampa())
    okna_galerii(G, gr[2] + 3, gr[-1] - 2)
    for q in gr[1:-1]:
        G.slup(q, 5.0, 1.4, 'popiel')


def okna_galerii(G, s0, s1, szer=11.0):
    """Dwa rzędy dużych okien w burcie gondoli, za jedną szybą."""
    s = G.krok(s0, s1, 10)
    a, n = G.pkt(s, .5, -.6, -1.8)
    b, _ = G.pkt(s, -.5, -.6, 1.8)
    loft(np.stack([a, b, b - n * .5, a - n * .5], 1), 'szyba')
    G.polka(s0, s1, 0, -G.gl, -.5, 1.5, 'kosc_j')
    for q in np.arange(s0 + szer / 2, s1 - szer / 2, szer):
        for k in (-.25, .25):
            M_, H = G.rama(q, k, -G.gl)
            with W.uklad(M_):
                W.pud(0, 0, .2, .8, szer - 1.4, H / 2 - 3.4, los.choice(('pokoj', 'pokoj', 'pokoj', 'pokoj_s', 'pokoj_c')), 0)
        M_, H = G.rama(q + szer / 2, 0, -G.gl)
        with W.uklad(M_):
            W.pud(0, 0, 0, G.gl - .4, .9, H - 2, 'kosc_j', 0)


def rdzen():
    """Ciemne wnętrze gondoli za płytami i czoło rufowe z dyszą manewrową."""
    nowa('kadłub', 'Stępka rdzeń')
    x = np.linspace(X0 + 2, XA - 2, 60)
    k = 1 - 9 / np.maximum(SZER(x), 9.5)
    a, b, c, d = (np.array(f(x)) for f in (G_GORA, G_KANT, G_DOL, G_OS))
    for p in (a, b, c):
        p[:, 1] *= k
    a[:, 2] += 6
    c[:, 2] += 1.6
    d[:, 2] += 1.6
    loft(np.stack([a, b, c, d, c * (1, -1, 1), b * (1, -1, 1), a * (1, -1, 1)], 1), 'wnetrze')
    zc = float(G_KANT(np.array(X0))[2] + 2)
    with W.uklad(rama_na((X0 + 1, 0, zc), (0, 1, 0), (-1, 0, 0))):
        W.pud(0, 0, -2, 1.4, 46, 10, 'tytan', .5, 2.4)
        for y in (-13, 0, 13):
            W.pud(y, 0, 1.0, 1.7, 9.5, 5.6, 'szew', 0, 1.0)


def zbuduj():
    for f in (stepka, spod.osprzet_dna, spod.listwy_dna, spod.dyfuzor, spod.pawez):
        obie(f)
    with srodek():
        rdzen()
        spod.os_dna()
        szklane_dno()
        salon()
