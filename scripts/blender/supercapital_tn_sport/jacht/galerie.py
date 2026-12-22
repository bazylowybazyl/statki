"""Szklane galerie widokowe: na grzbietach błotników i bioder, most na przyporze, pomosty nad kanałami, kopuły apartamentów, teatr gwiazd."""
import math

import numpy as np

import linie as L
import warsztat as W
from pancerz import luk
from powierzchnie import jedn, listwa, loft, rama_na
from powloki import WSTEGA_B, WSTEGA_BL
from rzeczy import KANAPA, LAMPKA, LOZKO, basen, czlowiek, donica, grupa, krzew, lezak, owal, plaster, sofa_luk, stolik, zywoplot
from warsztat import los, nowa, obie, obrot, srodek
from wspolne import GAL_B, GAL_BL, GAL_P, V_MOST, drogi

GORA = np.array([0, 0, 1.0])


class Rynna:
    """Galeria w rynnie wyciętej w powierzchni S między v = a i v = b. s — droga wzdłuż (ku dziobowi), t — w poprzek (0 od a, 1 od b)."""

    def __init__(self, S, u0, u1, a, b, gl=8.6, luk_=5.2, wyl=18.0, n=170):
        u = np.linspace(u0, u1, n)
        self.A, Na, _, _ = S.ramka(u, np.full(n, a))
        self.B, Nb, _, _ = S.ramka(u, np.full(n, b))
        if self.A[-1, 0] < self.A[0, 0]:
            self.A, self.B, Na, Nb = self.A[::-1], self.B[::-1], Na[::-1], Nb[::-1]
        self.N = jedn(Na + Nb)
        self.d = drogi(.5 * (self.A + self.B))
        self.L = float(self.d[-1])
        self.n = n
        self.gl, self.luk, self.wyl = gl, luk_, wyl
        self.zp = np.minimum(self.A[:, 2], self.B[:, 2]) - gl       # podłoga pozioma w poprzek
        self.T = jedn(np.gradient(.5 * (self.A + self.B), axis=0))

    def _i(self, X, s):
        s = np.atleast_1d(np.asarray(s, float))
        return np.stack([np.interp(s, self.d, X[:, i]) for i in range(X.shape[1])], 1) if X.ndim == 2 else np.interp(s, self.d, X)

    def wys(self, s):
        """Strzałka szklanego łuku: na końcach galerii szkło schodzi na pancerz."""
        k = np.clip(np.minimum(np.asarray(s, float), self.L - np.asarray(s, float)) / self.wyl, 0, 1)
        return .5 + self.luk * np.sin(k * math.pi / 2)

    def sklepienie(self, s, t, h=0.0):
        """Punkt szkła."""
        s, t = np.broadcast_arrays(np.asarray(s, float), np.asarray(t, float))
        q = s.ravel()
        A, B, N = self._i(self.A, q), self._i(self.B, q), self._i(self.N, q)
        tt = t.ravel()[:, None]
        P = A + (B - A) * tt + N * (.7 + self.wys(q)[:, None] * np.clip(np.sin(np.pi * np.clip(tt, 0, 1)), 0, 1) ** .72 + h)
        return P.reshape(s.shape + (3,))

    def podloga(self, s, t):
        """Punkt na podłodze i kurs wzdłuż galerii."""
        A, B = self._i(self.A, s)[0], self._i(self.B, s)[0]
        T = self._i(self.T, s)[0]
        p = A + (B - A) * t
        return float(p[0]), float(p[1]), float(self._i(self.zp, s)[0]), math.atan2(T[1], T[0])

    def szer(self, s):
        return float(np.linalg.norm((self._i(self.A, s) - self._i(self.B, s))[0]))

    def koryto(self, podl='drewno_j', sciany='sciana'):
        n = self.n
        e = jedn((self.B - self.A) * (1, 1, 0))
        z = lambda P, zz: np.c_[P[:, :2], zz]
        loft(np.stack([z(self.A - e * 1, self.zp), z(self.B + e * 1, self.zp), z(self.B + e * 1, self.zp - 1.6), z(self.A - e * 1, self.zp - 1.6)], 1), podl, False)
        for P, k in ((self.A, -1), (self.B, 1)):
            c = P - e * k * .9                # przed krawędzią podkładu płyt, żeby nie wystawał w ścianie
            loft(np.stack([c + self.N * .6, z(c, self.zp - .5), z(P + e * k * 1.4, self.zp - .5), P + e * k * 1.4 + self.N * .6], 1), sciany, False)
            listwa(P + self.N * .1, 2.0, 1.5, 'kosc_j', self.N, .4)
            q = P - e * k * 1.2
            listwa(q + self.N * -1.1, .55, .6, 'cieplo', self.N, .05)
            listwa(z(q, self.zp + .3), .4, .35, 'cieplo', GORA, .05)
        for i, j in ((0, 1), (n - 1, n - 2)):
            t = jedn(self.A[i] - self.A[j]) * 1.0
            K = np.array([self.A[i] + self.N[i] * .8, self.B[i] + self.N[i] * .8, z(self.B[i:i + 1], self.zp[i:i + 1] - 1)[0], z(self.A[i:i + 1], self.zp[i:i + 1] - 1)[0]])
            loft(np.stack([K, K + t]), sciany, False)

    def szklo(self, mat='szyba', co=20.0, gr=.7):
        s = np.linspace(.5, self.L - .5, max(40, int(self.L / 7)))
        t = np.linspace(0, 1, 15)
        G = self.sklepienie(s[:, None], t[None, :])
        D = self.sklepienie(s[:, None], np.clip(t[None, ::-1], .012, .988), -gr)
        loft(np.concatenate([G, D], 1), mat)
        for i, q in enumerate(np.arange(co, self.L - co * .6, co)):
            P = self.sklepienie(np.full(17, q), np.linspace(0, 1, 17))
            c = .5 * (P[0] + P[-1])
            listwa(P, 1.7 if i % 4 == 1 else .75, 1.0, 'kosc_j', jedn(P - c + self._i(self.N, q)[0] * 4), .2, -.35)

    def goscie(self, co=13.0, ruch=.6, t0=.2, t1=.8):
        for s in np.arange(14, self.L - 12, co):
            x, y, z, k = self.podloga(s + los.uniform(-4, 4), los.uniform(t0, t1))
            if los.random() < ruch:
                czlowiek(x, y, z, k + los.choice((0, math.pi)) + los.uniform(-.25, .25), 'idzie')
            elif los.random() < .6:
                grupa(x, y, z, 2, 1.6)
            else:
                czlowiek(x, y, z)


def galeria_blotnika():
    """Galeria dziobowa: chodnik wzdłuż grzbietu błotnika, ławki przy burcie, zieleń od środka."""
    nowa('nadbudówka', 'Galeria dziobowa')
    G = Rynna(L.S_BL_GORA, GAL_BL[0] + 1, GAL_BL[1] - 1, *WSTEGA_BL, 7.6, 4.6, 30.0)
    G.koryto()
    nowa('nadbudówka', 'Galeria dziobowa szkło')
    G.szklo()
    nowa('wnętrza', 'Galeria dziobowa wyposażenie')
    for i, s in enumerate(np.arange(24, G.L - 60, 38.0)):
        x, y, z, k = G.podloga(s, .84)
        KANAPA(x, y, z, k - math.pi / 2 if False else k + math.pi / 2, .8, {'tkanina_g': 'tkanina', 'tkanina_k': 'tkanina'})
        if los.random() < .7:
            czlowiek(x + .3 * math.cos(k + math.pi / 2), y + .3 * math.sin(k + math.pi / 2), z - .3, k + math.pi / 2, 'siedzi')
        a, b = G.podloga(s + 12, .13), G.podloga(s + 25, .13)
        zywoplot(np.linspace(a[:2], b[:2], 5), .5 * (a[2] + b[2]) - .1, 1.6, 2.2, 1.2, i % 2 == 0)
    G.goscie(12.0)


def galeria_biodra():
    """Promenada na biodrach: szersza, z leżakami i stolikami twarzą do gwiazd."""
    nowa('nadbudówka', 'Galeria biodra')
    G = Rynna(L.S_B_GORA, GAL_B[0] + .002, GAL_B[1] - .002, *WSTEGA_B, 7.8, 5.4, 34.0)
    G.koryto()
    nowa('nadbudówka', 'Galeria biodra szkło')
    G.szklo()
    nowa('wnętrza', 'Galeria biodra wyposażenie')
    r = 0
    for s in np.arange(22, G.L - 24, 17.0):
        r += 1
        x, y, z, k = G.podloga(s, .20)
        w = G.szer(s)
        if r % 5 in (1, 2, 3):
            lezak(x, y, z, k + math.pi / 2, .5)
            q = G.podloga(s + 5.6, .20)
            lezak(q[0], q[1], q[2], k + math.pi / 2, .5)
        elif r % 5 == 4:
            stolik(x, y, z, 3, .8)
        else:
            donica(x, y, z, 2.3)
        if r % 3 == 0:
            a, b = G.podloga(s - 6, .91), G.podloga(s + 6, .91)
            zywoplot(np.linspace(a[:2], b[:2], 5), .5 * (a[2] + b[2]) - .1, 1.7, 2.3, 1.2, r % 2 == 0)
    G.goscie(13.0, .7, .45, .8)


def most():
    """Szklany most na przyporze: z hotelu na biodra."""
    g, _, gr = luk()
    nowa('nadbudówka', 'Most widokowy')
    G = Rynna(g, GAL_P[0] + .012, GAL_P[1] - .012, *V_MOST, 4.2, 6.4, 26.0, 90)
    # podłoga musi zmieścić się w cienkiej przyporze: idzie równolegle do jej wierzchu
    G.zp = .5 * (G.A[:, 2] + G.B[:, 2]) - 4.2
    e = G.B - G.A
    pod = lambda t, h: G.A + e * t + G.N * h
    loft(np.stack([pod(0, -4.2), pod(1, -4.2), pod(1, -5.0), pod(0, -5.0)], 1), 'kamien', False)
    for t, k in ((0, -1), (1, 1)):
        d = jedn(e) * k
        P = pod(t, 0) - d * .8
        loft(np.stack([P + G.N * .6, P - G.N * 4.8, P - G.N * 4.8 + d * 1.2, P + G.N * .6 + d * 1.2], 1), 'sciana', False)
        listwa(P + G.N * .1, 2.2, 1.6, 'kosc_j', G.N, .4)
        listwa(P - d * .4 - G.N * 1.2, .6, .7, 'cieplo', G.N, .05)
        listwa(P - d * .4 - G.N * 3.9, .4, .4, 'cieplo', G.N, .05)
    nowa('nadbudówka', 'Most widokowy szkło')
    G.szklo(co=23.0)
    nowa('wnętrza', 'Most widokowy wyposażenie')

    def na(s, t):
        p = G._i(G.A, s)[0] + G._i(e, s)[0] * t - G._i(G.N, s)[0] * 4.2
        T = G._i(G.T, s)[0]
        return float(p[0]), float(p[1]), float(p[2]), math.atan2(T[1], T[0])
    for s in np.arange(18, G.L - 16, 21.0):
        for t in (.16, .84):
            x, y, z, k = na(s, t)
            donica(x, y, z, 2.0)
            x, y, z, k = na(s + 10, t)
            KANAPA(x, y, z, k + (math.pi / 2 if t < .5 else -math.pi / 2), .75, {'tkanina_g': 'tkanina', 'tkanina_k': 'tkanina'})
    for s in np.arange(12, G.L - 10, 7.5):
        x, y, z, k = na(s + los.uniform(-2, 2), los.uniform(.3, .7))
        czlowiek(x, y, z, k + los.choice((0, math.pi)) + los.uniform(-.3, .3), 'idzie')


KLADKI = (452.0, 296.0, 136.0)              # x pomostów nad kanałem


def kladki():
    """Szklane rękawy z promenady do galerii dziobowej: łukiem nad ciemnym kanałem."""
    for nr, x in enumerate(KLADKI):
        nowa('nadbudówka', f'Pomost {nr + 1}')
        X = np.array(x)
        a = np.array(L.S_MASKA.p(X, np.array(float(L.K_SZER(X) / L.BARK(X)[1]) + .02)))
        b = np.array(L.S_BL_GORA.p(X, np.array(WSTEGA_BL[0] - .06)))
        t = np.linspace(0, 1, 27)
        P = a + (b - a) * t[:, None]
        P[:, 2] += 1.2 + 3.2 * np.sin(np.pi * t)
        r = 7.0
        T = jedn(np.gradient(P, axis=0))
        ex = np.array([1.0, 0, 0])
        up = jedn(np.cross(ex, T) * np.sign(np.cross(ex, T)[:, 2:3]))
        pr = lambda f, h: P + ex * f + up * h
        loft(np.stack([pr(-r, 0), pr(r, 0), pr(r * .92, -1.4), pr(r * .5, -2.4), pr(-r * .5, -2.4), pr(-r * .92, -1.4)], 1), 'kosc_j')
        loft(np.stack([pr(-r + .6, .05), pr(r - .6, .05), pr(r - .6, .35), pr(-r + .6, .35)], 1), 'drewno_j', False)
        for k in (-1, 1):
            listwa(pr(k * r, -.6), .5, .8, 'cieplo', up, .05)
        th = np.linspace(0, math.pi, 13)
        luk_ = lambda q: [pr(math.cos(w) * q, math.sin(w) * (q + 3.6)) for w in th]
        loft(np.stack(luk_(r) + luk_(r - .6)[::-1], 1), 'szyba')
        for i in range(2, 26, 4):
            Q = np.array([P[i] + ex * math.cos(w) * (r + .1) + up[i] * math.sin(w) * (r + 3.7) for w in th])
            listwa(Q, 1.0, .8, 'kosc_j', jedn(Q - P[i]), .15, -.2)
        for i, k in ((0, -1), (26, 1)):                        # portale
            Q = [np.array([P[i] + ex * math.cos(w) * q + up[i] * (math.sin(w) * (q + 3.6) - (1.5 if w in (0, math.pi) else 0)) for w in th]) for q in (r + 1.6, r - .8)]
            d = T[i] * 3.4 * k
            loft(np.stack([Q[0] - d * .5, Q[0] + d * .5, Q[1] + d * .5, Q[1] - d * .5], 1), 'kosc')
        for i in (5, 10, 16, 21):
            if los.random() < .8:
                czlowiek(P[i, 0] + los.uniform(-3, 3), P[i, 1], P[i, 2] + .35, los.choice((-1, 1)) * math.pi / 2, 'idzie')


# ------------------------------------------------------------------ kopuły
def kopula(a, b, h, zebra=8, pierscien=True, k0=0.0):
    """Szklana kopuła o podstawie 2a x 2b w układzie lokalnym (+Z góra), dwuścienna, z cienkimi żebrami."""
    m, n = 9, 48
    f = np.linspace(k0, math.pi / 2, m)
    th = np.linspace(0, math.tau, n, endpoint=False)
    V, F = [], []
    for gr in (0.0, .7):
        for q in f[:-1]:
            V += [(math.cos(w) * math.cos(q) * (a - gr), math.sin(w) * math.cos(q) * (b - gr), math.sin(q) * (h - gr)) for w in th]
        V.append((0, 0, h - gr))
    s = (m - 1) * n + 1
    for g in (0, 1):
        o = g * s
        S = [(o + i * n + j, o + i * n + (j + 1) % n, o + (i + 1) * n + (j + 1) % n, o + (i + 1) * n + j) for i in range(m - 2) for j in range(n)]
        S += [(o + (m - 2) * n + j, o + (m - 2) * n + (j + 1) % n, o + s - 1) for j in range(n)]
        F += S if g == 0 else [tuple(reversed(q)) for q in S]
    F += [((j + 1) % n, j, s + j, s + (j + 1) % n) for j in range(n)]
    W.emituj(V, F, 'szyba', True)
    for i in range(zebra):
        w = math.tau * (i + .5) / zebra
        q = np.linspace(k0, math.pi / 2 - .03, 16)
        P = np.c_[math.cos(w) * np.cos(q) * a, math.sin(w) * np.cos(q) * b, np.sin(q) * h]
        N = jedn(np.c_[math.cos(w) * np.cos(q) / a, math.sin(w) * np.cos(q) / b, np.sin(q) / h])
        listwa(P, np.interp(q, [0, 1.5], [1.1, .5]), .8, 'kosc_j', N, .15, -.3)
    if pierscien:
        obrot((0, 0, h - .5), (0, 0, 1), [(0, 2.2), (.9, 1.9), (1.2, .8)], 'kosc_j', 20)


def cokol(a, b, z0, z1, w=2.4):
    """Kołnierz kopuły: owalny pierścień z ciepłą linią od środka."""
    P = owal(0, 0, a, b, 48)
    T = jedn(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    N = np.c_[T[:, 1], -T[:, 0]]
    r = lambda d, z: np.c_[P + N * d, np.full(48, z)]
    Q = np.stack([r(-1.0, z0), r(w + .8, z0), r(w, z1 - .8), r(w - .8, z1), r(-.3, z1), r(-1.0, z1 - .7)], 1)
    loft(np.concatenate([Q, Q[:1]]), 'kosc_j', True, (False, False))
    Q = np.stack([r(-1.5, z1 - 1.5), r(-1.0, z1 - 1.5), r(-1.0, z1 - .8), r(-1.5, z1 - .8)], 1)
    loft(np.concatenate([Q, Q[:1]]), 'cieplo', False, (False, False))


APARTAMENTY = ((.575, 25, 17.5), (.670, 23.5, 16.8), (.762, 22, 16), (.850, 20, 14.8))


def apartamenty():
    """Cztery apartamenty na burtę, każdy pod własną kopułą: sypialnia, salon i jacuzzi pod gwiazdami."""
    for nr, (u, a, b) in enumerate(APARTAMENTY):
        P, N, su, _ = L.S_B_GORA.ramka(np.array(u), np.array(.705))
        N = jedn(N + GORA * 1.1)
        x = -np.asarray(su)
        with W.uklad(rama_na(P + N * 1.2, x, N)):
            nowa('nadbudówka', f'Apartament {nr + 1}')
            cokol(a, b, -5.0, 3.4)
            plaster(owal(0, 0, a - .5, b - .5, 48), -2, 1.6, 'drewno_j')
            nowa('nadbudówka', f'Apartament {nr + 1} szkło')
            with W.uklad(W.przesun(0, 0, 2.6)):
                kopula(a - .4, b - .4, 11.5, 6)
            nowa('wnętrza', f'Apartament {nr + 1} wnętrze')
            z = 1.6
            LOZKO(-a * .52, 0, z, 0, .92)
            basen(owal(a * .50, -b * .30, 5.2, 5.2, 26), z, 1.4)
            sofa_luk(a * .16, b * .44, z, 5.0, .3, 2.8, 'tkanina_g', .4)
            stolik(a * .16, b * .50, z, 0)
            LAMPKA(a * .05, -b * .62, z)
            krzew(a * .72, b * .40, z, .9)
            krzew(-a * .30, -b * .70, z, .9)
            plaster(owal(-a * .30, 0, 7.5, 6.2, 24, 4), z, z + .15, 'tkanina')
            czlowiek(a * .50 + 2.4, -b * .30 + 1.6, z - 2.2, 3.4, 'siedzi')
            czlowiek(los.uniform(-2, 3), los.uniform(-3, 2), z)


def teatr():
    """Teatr gwiazd na rufie: widownia w pięciu kręgach pod wielką kopułą, pośrodku świecąca planeta."""
    X, R = -604.0, 41.0
    z0 = float(L.S_MASKA.p(np.array(X), np.array(0.0))[2])
    with W.uklad(W.przesun(X, 0, z0)):
        nowa('nadbudówka', 'Teatr gwiazd')
        cokol(R, R, -12, 5.6, 3.2)
        plaster(owal(0, 0, R - .5, R - .5, 64), -4, 3.4, 'drewno')
        nowa('nadbudówka', 'Teatr gwiazd szkło')
        with W.uklad(W.przesun(0, 0, 4.6)):
            kopula(R - .6, R - .6, 27.0, 16)
        nowa('wnętrza', 'Teatr gwiazd widownia')
        z = 3.4
        for i, r in enumerate((17, 21.5, 26, 30.5, 35)):
            h = i * 1.3
            if i:
                Q = [(r - 2.6, 0), (r + 2.0, 0), (r + 2.0, h), (r - 2.6, h)]
                a = np.linspace(.30, math.tau - .30, 64)
                loft(np.stack([np.c_[np.cos(a) * q, np.sin(a) * q, 0 * a + z + k] for q, k in Q], 1), 'kosc_c', False)
            sofa_luk(0, 0, z + h, r, .36, math.tau - .36, 'tkanina_g' if i % 2 else 'tkanina_k', .55)
        obrot((0, 0, z), (0, 0, 1), [(0, 12), (.6, 12), (.8, 11.4)], 'lakier', 48)
        obrot((0, 0, z + .8), (0, 0, 1), [(0, 10.6), (.15, 10.6)], 'holo', 48)
        obrot((0, 0, z + .95), (0, 0, 1), [(0, 9.8), (.1, 9.8)], 'lakier', 48)
        nowa('wnętrza', 'Teatr gwiazd planeta')
        kula = [(math.sin(q) * 6.4, math.cos(q) * 6.4) for q in np.linspace(-math.pi / 2, math.pi / 2, 17)]
        obrot((0, 0, z + 12.5), (.25, .1, 1), [(t, max(r, 0)) for t, r in kula], 'planeta', 36)
        obrot((0, 0, z + 12.5), (.25, .1, 1), [(-.12, 8.4), (.12, 8.4), (.12, 11.8), (-.12, 11.8), (-.12, 8.4)], 'cieplo', 56)
        for i in range(3):
            a = 2.1 * i + .5
            czlowiek(math.cos(a) * 13.9, math.sin(a) * 13.9, z, a + math.pi)


def zbuduj():
    for f in (galeria_blotnika, galeria_biodra, most, kladki, apartamenty):
        obie(f)
    with srodek():
        teatr()
