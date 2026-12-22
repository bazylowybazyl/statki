"""Rufa jachtu: trzy wielkie dysze, a między nimi dwa przeszklone salony widokowe. Przewody z reaktora rozchodzą się do dużych dysz."""
import math

import numpy as np

import linie as L
from kanaly import X_SALONU
from powierzchnie import Krzywa, Pow, jedn, listwa, loft
from powloki import rura_gladka
from rzeczy import LAMPA, LUNETA, balustrada, czlowiek, donica, grupa, krzew, lada, plaster, schody, sofa_luk, stolik
from warsztat import los, nowa, obie, obrot, pud
from wspolne import kreska, skorupa

DNO = -35.0                                 # wierzch płyt dna kanału
R_S, R_G = 66.4, 76.4                       # lico kołnierza dyszy środkowej i dyszy gondoli
Y_G = L.SILNIKI[0][1]


# ------------------------------------------------------------------ ściany kanału
def _sciana(S, u):
    """y ściany jako funkcja (x, z); u — parametry rosnące razem z x."""
    v = np.linspace(0, 1, 61)
    P = S.p(np.repeat(u[:, None], 61, 1), np.repeat(v[None], len(u), 0))
    zz = np.linspace(-36, 45, 82)
    T = np.array([np.interp(zz, q[::-1, 2], q[::-1, 1]) for q in P])
    X = P[:, 30, 0]

    def f(x, z):
        x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
        i = np.clip(np.interp(x, X, np.arange(len(X))), 0, len(X) - 1.001)
        j = np.clip(z + 36, 0, 80.999)
        a, b = i.astype(int), j.astype(int)
        p, q = i - a, j - b
        return (T[a, b] * (1 - p) + T[a + 1, b] * p) * (1 - q) + (T[a, b + 1] * (1 - p) + T[a + 1, b + 1] * p) * q
    return f


_U = np.linspace(0, 1, 400)
_XU = L.S_B_WEW.p(_U, 0 * _U)[:, 0]
Y_K = _sciana(L.S_BARK, np.linspace(-770, -380, 130))
Y_B = _sciana(L.S_B_WEW, np.linspace(1, float(np.interp(380, -_XU, _U)), 130))


def brzeg(x, z, d=0.0):
    """Ściany kanału na wysokości z (od strony kadłuba i od strony biodra); za końcem ścian — kołnierze dysz. d: o tyle w głąb ściany."""
    k = np.clip((-746 - np.asarray(x, float)) / 14, 0, 1)
    k = k * k * (3 - 2 * k)
    r = lambda q: np.sqrt(np.maximum(q * q - np.asarray(z, float) ** 2, 1))
    return Y_K(x, z) * (1 - k) + r(R_S) * k - d, Y_B(x, z) * (1 - k) + (Y_G - r(R_G)) * k + d


def v_z(S, z):
    """v(u), w którym ściana ma wysokość z (liczba albo funkcja x)."""
    k = np.linspace(0, 1, 81)

    def f(u):
        u = np.atleast_1d(np.asarray(u, float))
        P = S.p(np.repeat(u[:, None], 81, 1), np.repeat(k[None], len(u), 0))
        zz = z(P[:, 40, 0]) if callable(z) else np.full(len(u), float(z))
        return np.array([np.interp(q, p[::-1, 2], k[::-1]) for q, p in zip(zz, P)])
    return f


SCIANY = ((L.S_BARK, lambda x: x), (L.S_B_WEW, lambda x: float(np.interp(-x, -_XU, _U))))


# ------------------------------------------------------------------ szkło: kropla od dna kanału po próg między dyszami
# s: 0 dziobowa stopa … 1 próg rufowy; (x przy ścianach, x na środku, z przy ścianach, z na środku)
_S = [0, .06, .14, .25, .40, .55, .70, .82, .92, 1]
_PR = Krzywa([(-641, -620, -35.4, -35.4), (-643, -624, -27, -23), (-650, -634, -17.5, -9), (-663, -652, -8.5, 3), (-688, -683, -3.2, 10.6), (-714, -714, -1.8, 12.2),
              (-738, -742, -4.6, 8.4), (-756, -763, -11, -1.4), (-768, -780, -19.6, -14.4), (-777, -793, -28.6, -28.2)], _S)


_K = [brzeg(np.array(x), np.array(z), .4) for x, z in ((-688.0, -3.2), (-777.0, -28.6))]


def _szklo(s, t):
    q = _PR(s)
    x, z = q[..., 0], q[..., 2]
    m = 4 * t * (1 - t)
    a, b = brzeg(x, z, .4)
    # uskok między ścianą a kołnierzem dyszy bierze na siebie sam brzeg szkła; w głębi tafla i szprosy biegną gładko
    k = np.clip((-688 - x) / 89, 0, 1)
    k = k * k * (3 - 2 * k)
    ga, gb = [np.where(x > -688, r, _K[0][i] * (1 - k) + _K[1][i] * k) for i, r in enumerate((a, b))]
    y = ga + (gb - ga) * t + (a - ga) * np.clip(1 - t, 0, 1) ** 9 + (b - gb) * np.clip(t, 0, 1) ** 9
    return np.stack([x + (q[..., 1] - x) * m, y, z + (q[..., 3] - z) * np.maximum(m, 0) ** .8], -1)


G = Pow(_szklo, -1)


def oprawa():
    """Jasne ściany obejmujące salon: zastępują dwa najniższe rzędy okien przy samej rufie."""
    nowa('nadbudówka', 'Salon rufowy oprawa')
    for i, (S, u) in enumerate(SCIANY):
        od = lambda x0, x1: sorted((u(x0), u(x1)))              # na biodrze parametr rośnie ku rufie
        skorupa(S, *od(-764.0, X_SALONU), v_z(S, 7.1), v_z(S, -36.4), 'kosc', 0.0, 8.0, 40, 6)
        zg = lambda x: np.interp(-x, -_PR(np.linspace(0, 1, 200))[:, 0], _PR(np.linspace(0, 1, 200))[:, 2]) - 2.4
        skorupa(S, *od(-752.0, -650.0), v_z(S, zg), v_z(S, DNO), 'drewno', .55, .7, 40, 4)
        # słupek między ostatnimi oknami a kołnierzem dyszy
        skorupa(S, *od(-764.0, -742.8), .012, v_z(S, 7.4), 'kosc', 0.0, 8.0, 8, 10)
    # kołnierz szkła na ścianach i na dyszach
    s = np.linspace(0, .992, 90)
    for t0, t1, y in ((0, .05, 1.0), (1, .95, -1.0)):
        P, N, _, _ = G.ramka(s, 0 * s + t1)
        P = G.p(s, 0 * s + t0) + (0, 0, .9)
        N = jedn(N + (0, y, 0))
        w = np.interp(s, [0, .05, .9, 1], [3.6, 4.8, 4.8, 4.2])
        listwa(P - N * 1.7, w, 4.4, 'kosc_j', N, 1.0)
        q = G.p(s, 0 * s + t0)[4:-6] + (0, 1.0 * y, -3.4)
        listwa(q, .7, .6, 'cieplo', (0, y, 0), .05)
    t = np.linspace(.0, 1, 40)
    listwa(G.p(0 * t, t) + (0, 0, -.6), 3.8, 3.4, 'kosc_j', (0, 0, 1), .8)


def szklo():
    nowa('nadbudówka', 'Salon rufowy szkło')
    skorupa(G, .012, .992, 0, 1, 'szyba', 0.0, .9, 84, 26)
    nowa('nadbudówka', 'Salon rufowy żebra')
    t = np.linspace(0, 1, 34)
    for i, s in enumerate(np.linspace(.17, .70, 6)):
        kreska(G, 0 * t + s, t, 2.4 if i in (0, 5) else 1.3, 3.0 if i in (0, 5) else 2.2, 'kosc_j', .35, -2.2)
    s = np.linspace(.015, .70, 60)
    kreska(G, s, 0 * s + .5, 1.8, 2.4, 'kosc_j', .4, -2.0)
    for q in (.2, .8):
        kreska(G, s, 0 * s + q, .9, 1.8, 'kosc_j', .2, -1.8)
    # rufa: wielkie szyby, między nimi tylko cienkie szprosy
    s = np.linspace(.70, .985, 30)
    for q in (.2, .4, .6, .8):
        kreska(G, s, 0 * s + q, .8, 1.7, 'kosc_j', .2, -1.7)


def prog():
    """Jasny próg pod wielką szybą, wygięty jak balkon między dyszami, z ciepłą linią od spodu."""
    nowa('kadłub', 'Próg rufowy')
    t = np.linspace(-.035, 1.035, 50)
    E = G.p(np.ones(50), np.clip(t, 0, 1))
    E[:, 1] = np.where(t < 0, E[:, 1] + t * 95, np.where(t > 1, E[:, 1] + (t - 1) * 95, E[:, 1]))
    T = np.c_[-(-16 * (4 - 8 * np.clip(t, 0, 1))), np.full(50, 95.0), 0 * t]
    n = jedn(np.c_[-T[:, 1], T[:, 0] * -1, 0 * t])
    pr = [(-13, -37.6), (2.0, -37.6), (5.4, -35.4), (6.6, -32.2), (5.4, -29.0), (2.6, -26.9), (-.4, -26.4), (-2.4, -27.4), (-13, -34.4)]
    loft(np.stack([np.c_[(E + n * d)[:, :2], 0 * t + z] for d, z in pr], 1), 'kosc')
    q = (t > .02) & (t < .98)
    listwa(np.c_[(E + n * 3.4)[:, :2], 0 * t - 37.5][q], 1.1, .8, 'cieplo', (0, 0, -1), .1)
    listwa(np.c_[(E + n * 6.55)[:, :2], 0 * t - 32.2][q], .5, .35, 'miedz', n[q], .05)


# ------------------------------------------------------------------ wnętrze: widownia schodząca tarasami ku wielkiej szybie
TAR = [(-775.0, -744.0, -30.4, 'drewno', 13.0), (-744.0, -716.0, -25.7, 'drewno_j', 6.0), (-716.0, -690.0, -21.0, 'drewno_j', 6.0), (-690.0, -650.0, -16.3, 'kamien', 6.0)]


def czolo(i, n=25, d=.9):
    xr, _, z, _, w = TAR[i]
    t = np.linspace(0, 1, n)
    x = xr - w * 4 * t * (1 - t)
    a, b = brzeg(x, z + 2, d)
    return np.c_[x, a + (b - a) * t]


def srodek_y(x, z=-28.0):
    a, b = brzeg(np.array(float(x)), np.array(z))
    return float(a + b) / 2


def tarasy():
    nowa('wnętrza', 'Salon rufowy tarasy')
    for i, (xr, xf, z, m, w) in enumerate(TAR):
        R = czolo(i)
        q = np.linspace(xr, xf, 9)[1:]
        a, b = brzeg(q, z + 2, .9)
        P = np.concatenate([R, np.c_[q, b], np.c_[q, a][::-1]])
        plaster(P, DNO - .4, z - .9, 'kamien_c')
        plaster(P, z - .9, z, m)
        if not i:
            continue
        listwa(np.c_[R, 0 * R[:, 0] + z], 1.6, .7, 'kosc_j', (0, 0, 1), .2, -.6)
        listwa(np.c_[R - (.5, 0), 0 * R[:, 0] + z - 1.5], .6, .5, 'cieplo', (0, 0, 1), .05)
        zd = TAR[i - 1][2]
        a, b = brzeg(np.array(xr), np.array(z))
        xg = xr - w * .22
        dl = 1.55 * round((z - zd) / .72)
        for y0, y1 in ((a + 1.0, a + 8.0), (b - 8.0, b - 1.0)):
            schody(xg, xg - dl, y0, y1, zd, z)
        balustrada(R[(R[:, 1] > a + 8.6) & (R[:, 1] < b - 8.6)] + (.9, 0), z, 3.4)
    # przód górnego tarasu: poręcz nad ogrodem w dziobowym czubku szkła
    x = TAR[3][1] - .8
    a, b = brzeg(np.array(x), np.array(-16.0))
    balustrada(np.c_[np.full(8, x), np.linspace(a, b, 8)], TAR[3][2], 4.0)
    t = np.linspace(.02, .98, 24)
    N = G.p(0 * t + .02, t)[:, :2] - (1.2, 0)
    plaster(np.concatenate([N, [(-651, N[-1, 1]), (-651, N[0, 1])]]), DNO - .4, DNO + .7, 'trawa')


def wyposazenie():
    nowa('wnętrza', 'Salon rufowy wyposażenie')
    c = srodek_y(-715)
    ku_rufie = math.pi
    # przy szybie: lunety, goście, stoliki
    z = TAR[0][2]
    for y in (-21, 21):
        LUNETA(-771, c + y, z, ku_rufie + .012 * y)
    for x, y, k in ((-777, -9, .1), (-776.5, -5.6, -.15), (-778, 6, 0), (-769, 1.5, .3), (-768, 30, .2), (-768, -29, -.2), (-767, 15.5, .1), (-761, -13, .4)):
        czlowiek(x, c + y, z, ku_rufie + k)
    for y in (-30, 30):
        stolik(-756, c + y, z, 3, .8, False, 'tkanina_k')
    stolik(-757.5, c, z, 4, .8, True)
    # dwa rzędy kanap po łukach wokół środka szyby
    for i, (r, k) in enumerate(((39.0, .62), (66.5, .45)), 1):
        for a0, a1 in ((-k, -.06), (.06, k)):
            sofa_luk(-776, c, TAR[i][2], r, a0, a1, 'tkanina_g' if i == 1 else 'tkanina', .5)
        for s in (-1, 1):
            donica(-776 + (r + 6.5) * math.cos(k * 1.08), c + s * (r + 6.5) * math.sin(k * 1.08), TAR[i][2], 2.0)
    # bar na górnym tarasie
    z = TAR[3][2]
    q = np.linspace(-1, 1, 15)
    lada(np.c_[-664 - 4.5 * (1 - q ** 2), c + 1 + q * 20], z, stolki=1)
    pud(-654.4, c + 1, z, z + 7.0, 1.6, 34, 'drewno', .15)
    for h in (1.6, 3.6, 5.4):
        pud(-655.5, c + 1, z + h, z + h + 1.1, .7, 31, 'pokoj', 0)
    czlowiek(-658.6, c - 6, z, ku_rufie)
    czlowiek(-658.8, c + 9, z, ku_rufie)
    grupa(-683, c - 14, z, 3)
    grupa(-683, c + 17, z, 4, 2.7)
    for y in (-30, 30):
        stolik(-677, c + y, z, 3, .7)
        LAMPA(-686, c + y * .98, z)
    for y in (-37, 37):
        donica(-662, c + y, z, 2.2)
    # ogród w dziobowym czubku
    for x, y, sk in ((-637, 0, 1.3), (-640, 9, 1.0), (-641, -10, 1.1), (-634, 5, .8), (-634, -6, .9), (-645, 20, 1.1), (-645, -21, 1.0), (-643, 31, .7), (-644, -31, .7), (-646, 2, 1.0), (-630, 0, .6)):
        krzew(x, c + 1.5 + y, DNO + .7, sk, los.random() < .4)


# ------------------------------------------------------------------ zasilanie dysz
def _bezier(*P, n=26):
    P = [np.array(p, float) for p in P]
    t = np.linspace(0, 1, n)[:, None]
    a, b, c, d = P
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t ** 2 * (1 - t) + d * t ** 3


def _przewod(P, r, krok=26.0):
    """Gruby przewód z obejmami; co druga przerwa świeci na niebiesko."""
    rura_gladka(P, r, 'grafit_j', 18)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    w = lambda s: np.array([np.interp(s, d, P[:, i]) for i in range(3)])
    for i, s in enumerate(np.arange(krok * .55, d[-1] - 6, krok)):
        k = jedn(w(s + 2) - w(s - 2))
        obrot(w(s) - k * 2.2, k, [(0, r + 1.4), (.8, r + 2.2), (3.6, r + 2.2), (4.4, r + 1.4)], 'tytan', 20)
        if i % 2 == 0 and s + krok * .5 < d[-1] - 3:
            obrot(w(s + krok * .5) - k * 1.4, k, [(0, r + .7), (2.8, r + .7)], 'rdzen', 20)


def przewody():
    """Szyna plazmowa z reaktora dochodzi do rozdzielacza, a z niego po jednym przewodzie do dyszy środkowej i dyszy gondoli."""
    nowa('systemy', 'Przewody zasilania')
    x = np.linspace(-236, -444, 34)
    a, b = L.STOPA(x)[:, 1], L._bs(x)
    k = np.clip(((x + 236) / -464 - .10) / .62, 0, 1)
    y = a + 13 + (b - a - 30) * k ** 1.4 * (2 - k) * .55
    P = np.c_[x, y, 0 * x - 23]
    _przewod(P, 8.2)
    e = P[-1]
    obrot((e[0] - 7, e[1], DNO - .3), (0, 0, 1), [(0, 15), (2.2, 15), (3.2, 13), (17.5, 13), (20.5, 10.5), (21.5, 6), (21.5, 0)], 'tytan', 32)
    obrot((e[0] - 7, e[1], -23.8), (0, 0, 1), [(0, 13.5), (1.8, 13.5)], 'rdzen', 32)
    obrot((e[0] - 7, e[1], -14.0), (0, 0, 1), [(0, 5.0), (.8, 4.4), (.8, 0)], 'rdzen', 24)
    for znak, cel, x1 in ((-1, Y_K, -556.0), (1, Y_B, -566.0)):
        ys = float(cel(x1, -27.0)) + znak * 11
        o = np.array([e[0] - 11, e[1] + znak * 6, -23.5])
        _przewod(_bezier(o, o + (-40, znak * 7, -1), (x1 + 34, ys - znak * 17, -26.8), (x1, ys, -26.8)), 7.6, 24)
    # chłodzenie: trzy rury wzdłuż biodra, jedna po drugiej wchodzą w jego ścianę
    x = np.linspace(-236, -430, 40)
    a, b = L.STOPA(x)[:, 1], L._bs(x)
    for q, r, m, z, x1 in ((.88, 2.4, 'miedz', 4.4, -462.0), (.80, 3.0, 'miedz', 5.2, -480.0), (.70, 2.0, 'stal', 4.0, -498.0)):
        y = a + (b - a) * q
        i = x > x1 + 46
        P = np.c_[x, y, 0 * x - 36 + z][i]
        ys = float(Y_B(x1, -31.0)) + 8
        K = _bezier(P[-1], P[-1] + (P[-1] - P[-2]) * 4, (x1 + 9, P[-1, 1] + 2, P[-1, 2]), (x1, ys, P[-1, 2]), n=16)
        P = np.concatenate([P, K[1:]])
        rura_gladka(P, r, m)
        for j in range(2, len(P) - 9, 5):
            obrot(P[j] - (1.2, 0, 0), (1, 0, 0), [(0, r * 1.35), (2.4, r * 1.35)], 'tytan', 12)


def zbuduj():
    for f in (przewody, oprawa, szklo, prog, tarasy, wyposazenie):
        obie(f)
