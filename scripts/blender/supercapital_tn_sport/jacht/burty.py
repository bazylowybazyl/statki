"""Burty jachtu: przeszklone pokłady kabin w dawnych ciemnych progach, pod nimi pokład łodziowy z szalupami i przystań promów."""
import math

import numpy as np
from mathutils import Matrix

import linie as L
import warsztat as W
from burta import rama_pion
from plyty import linia
from powierzchnie import jedn, listwa, loft
from powloki import S_PROG, S_PROG_B, lampa
from przesla import Wneka
from rzeczy import SOFA, Wzor, _kanapa, _lozko, czlowiek, donica, stolik
from warsztat import los, nowa, obie, obrot, pud
from wspolne import FAS_B, FAS_BL, drogi

GORA = np.array([0, 0, 1.0])


# ------------------------------------------------------------------ pokład za szybą
class Poklad:
    """Pokład między poziomami z0 i z1, szyba leży na powierzchni S. Końce uA i uB to linie podziału (liczba albo para jak w `poszyj`).
    s — droga wzdłuż szyby, od rufy ku dziobowi; w — w głąb statku."""

    def __init__(self, S, uA, uB, z0, z1, n=150, hmin=1.2, zapas=.25):
        uA, uB = linia(uA), linia(uB)
        v = np.linspace(0, 1, 49)
        t = np.linspace(0, 1, n)

        def ciecie(z):
            u = uA(.5) + (uB(.5) - uA(.5)) * t
            for _ in range(4):
                Z = S.p(np.repeat(u[:, None], 49, 1), np.repeat(v[None], n, 0))[..., 2]
                q = np.clip(z, Z.min(1) + zapas, Z.max(1) - zapas)
                k = np.array([np.interp(a, b, v) if b[-1] > b[0] else np.interp(a, b[::-1], v[::-1]) for a, b in zip(q, Z)])
                u = uA(k) + (uB(k) - uA(k)) * t
            return S.p(u, k), u, k
        D, a, b = ciecie(z0)
        G, c, d = ciecie(z1)
        N = jedn(S.ramka(.5 * (a + c), .5 * (b + d))[1])
        ok = G[:, 2] - D[:, 2] > hmin
        # najdłuższy odcinek, na którym pokład ma jeszcze wysokość
        r, i0, naj = 0, 0, (0, 0)
        for i, o in enumerate(ok):
            r = r + 1 if o else 0
            if r > naj[1] - naj[0]:
                naj = (i - r + 1, i + 1)
        q = slice(*naj)
        self.D, self.G, self.N = D[q], G[q], N[q]
        if self.D[-1, 0] < self.D[0, 0]:
            self.D, self.G, self.N = self.D[::-1], self.G[::-1], self.N[::-1]
        self.w = jedn(-self.N * (1, 1, 0))
        self.z0, self.z1 = z0, z1
        self.d = drogi(.5 * (self.D + self.G))
        self.L = float(self.d[-1])

    def _i(self, X, s):
        return np.array([np.interp(s, self.d, X[:, i]) for i in range(3)])

    def miejsce(self, s, w=0.0):
        """Punkt na podłodze w głębi w od szyby i kurs wzdłuż pokładu."""
        D, k = self._i(self.D, s), self._i(self.w, s)
        T = np.cross(k, GORA)
        T = T if T[0] > 0 else -T
        return D[0] + k[0] * w, D[1] + k[1] * w, self.z0, math.atan2(T[1], T[0])

    def wys(self, s):
        return float(np.interp(s, self.d, self.G[:, 2]) - self.z0)

    def bryla(self, gl, podl='drewno_j', sciana='sciana', strop=False, szklo='szyba_b', brzeg=1.7):
        n = len(self.D)
        P = lambda X, w, z: np.c_[(X + self.w * w)[:, :2], np.broadcast_to(z, n)]
        z = self.z0
        loft(np.stack([P(self.D, .1, z), P(self.D, gl, z), P(self.D, gl, z - 1.3), P(self.D, .1, z - 1.3)], 1), podl, False)
        g = self.G[:, 2]
        loft(np.stack([P(self.D, gl, z - .5), P(self.D, gl, g + .5), P(self.D, gl + 1, g + .5), P(self.D, gl + 1, z - .5)], 1), sciana, False)
        if strop:
            loft(np.stack([P(self.G, -.1, g - .1), P(self.D, gl + .5, g - .1), P(self.D, gl + .5, g + 1), P(self.G, .4, g + 1)], 1), sciana, False)
        A, B = self.D + (0, 0, .5), self.G - (0, 0, .4)
        loft(np.stack([A, B, B - self.N * .5, A - self.N * .5], 1), szklo)
        listwa(P(self.D, 0, np.maximum(self.D[:, 2], z) - .35), brzeg, 1.2, 'kosc_j', jedn(self.N * (1, 1, 0)), .25, -.55)
        # ciepła linia pod stropem i przy podłodze: nocą pokład rysuje się ciągłą kreską
        k = self.G - self.D
        q = self.G + self.w * 1.6 - (0, 0, 1.0)
        listwa(q, .5, .35, 'cieplo', (0, 0, -1), .05)
        for s in (0, self.L):
            a, b, w = self._i(self.D, s), self._i(self.G, s), self._i(self.w, s)
            self._przegroda(a, b, w, gl, 1.4, 'kosc_j')

    def _przegroda(self, a, b, w, gl, gr, mat):
        a = np.array([a[0], a[1], self.z0 - .2])
        t = np.cross(w, GORA) * gr / 2
        Q = np.array([a, b + (0, 0, .3), np.array([*(a + w * gl)[:2], b[2] + .3]), a + w * gl])
        # ścianka jest zwichrowana, więc obie strony mają ten sam podział na trójkąty; inaczej lica przecinałyby się w cienkiej płycie
        if (np.cross(Q[1] - Q[0], Q[2] - Q[0]) + np.cross(Q[2] - Q[0], Q[3] - Q[0])) @ t < 0:
            t = -t
        W.emituj(np.concatenate([Q - t, Q + t]), [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)], mat, False)

    def szczeblina(self, s, gr=.75, mat='kosc_j'):
        a, b, n = self._i(self.D, s), self._i(self.G, s), self._i(self.N, s)
        W.belka(a, b, gr, .8, mat, n)

    def kabiny(self, szer=24.0, gl=17.0, zapelnij=.45, s0=0.0, s1=None):
        """Pokoje między przegrodami; tam, gdzie pokład się zwęża, zostaje samo szkło ze światłem."""
        s1 = self.L if s1 is None else s1
        k = max(1, round((s1 - s0) / szer))
        kr = (s1 - s0) / k
        for j in range(k + 1):
            s = s0 + j * kr
            if 1 < s < self.L - 1:
                self.szczeblina(s)
                self._przegroda(self._i(self.D, s), self._i(self.G, s), self._i(self.w, s), gl, .8, 'kosc_j')
        for j in range(k):
            s = s0 + (j + .5) * kr
            h = min(self.wys(s - kr * .4), self.wys(s + kr * .4), self.wys(s))
            if h < 7.4:
                continue
            x, y, z, kat = self.miejsce(s)
            pochyl = max(0.0, float((self._i(self.G, s) - self._i(self.D, s)) @ self._i(self.w, s)))
            # wzór pokoju ma głąb wzdłuż +Y, a lewa burta głąb wzdłuż −Y: stąd pół obrotu
            M = W.przesun(x, y, z, kat + math.pi) @ Matrix.Diagonal((kr / 24.0, (gl - .3) / 17.0, min(1.0, (h - .6) / 12.0), 1))
            r = los.random()
            sw = SWIATLA[int(los.random() * len(SWIATLA))]
            zam = CIEMNY if r < .10 else {'pokoj': sw, 'cieplo': 'cieplo' if sw != 'pokoj_c' else 'okno_c'}
            with W.uklad(M):
                POKOJE[los.randrange(len(POKOJE))](0, 0, 0, 0, 1, zam)
                if r > .84:
                    ZASLONY[los.randrange(2)](0, pochyl + .9, 0)
            if r >= .10 and los.random() < zapelnij:
                a, b, c, q = self.miejsce(s + los.uniform(-7, 7), pochyl + los.uniform(1.6, 4.0))
                czlowiek(a, b, c, q - math.pi / 2 + math.pi * 1.0 + los.uniform(-.6, .6))

    def salon(self, gl=17.0, co=15.0, s0=0.0, s1=None, szprosy=30.0):
        """Otwarty salon widokowy: kanapy i stoliki przodem do gwiazd, bar przy tylnej ścianie."""
        s1 = self.L if s1 is None else s1
        for s in np.arange(s0 + szprosy, s1 - szprosy * .4, szprosy):
            self.szczeblina(s, .6)
        i = 0
        for s in np.arange(s0 + co * .7, s1 - co * .5, co):
            if self.wys(s) < 8.5:
                continue
            i += 1
            x, y, z, k = self.miejsce(s, 6.2)
            zewn = k + math.pi / 2
            if i % 4 == 0:
                donica(x, y, z, 2.2)
            elif i % 4 == 2:
                stolik(x, y, z, 3, .7, False, los.choice(('tkanina', 'tkanina_k')))
            else:
                SOFA(x, y, z, zewn, .92, {'tkanina_g': 'tkanina'} if i % 3 else None)
                if los.random() < .7:
                    czlowiek(x + .4 * math.cos(zewn), y + .4 * math.sin(zewn), z - .2, zewn, 'siedzi')
            a, b, c, k = self.miejsce(s + co * .5, gl - 1.0)
            with W.uklad(W.przesun(a, b, c, k)):
                pud(0, 0, 1.0, min(10.5, self.wys(s) - 1.5), co * .62, .4, 'pokoj' if i % 3 else 'pokoj_c', 0)
            if los.random() < .5:
                a, b, c, k = self.miejsce(s + co * .5, los.uniform(9, 13))
                czlowiek(a, b, c, k + los.choice((0, math.pi)), 'idzie')


def _pokoj(nr):
    """Kabina 24 x 17 x 12: szyba na y = 0, głąb ku +Y. Świeci duży panel za łóżkiem albo regał, resztę robią lampy."""
    a = -4.6 if nr % 2 else 4.6
    pud(0, 8.2, 0, .15, 17, 11, ('tkanina', 'tkanina_g', 'tkanina_k', 'tkanina')[nr % 4], 0)
    pud(a, 16.75, 1.0, 10.6, 12.5, .4, 'pokoj', 0)
    pud(-a * 1.75, 16.7, 0, 7.8, 4.4, .5, 'drewno', 0)
    pud(0, 9.0, 11.55, 11.85, 14, 1.0, 'cieplo', 0)
    if nr % 4 == 3:                                     # salonik zamiast sypialni
        with W.uklad(W.przesun(a * .6, 11.0, .1, -math.pi / 2)):
            _kanapa(9.6)
        obrot((a * .6, 5.6, 0), (0, 0, 1), [(0, 1.0), (1.5, .3), (1.7, 2.0), (1.95, 2.0)], 'drewno_j', 12)
        pud(-a * 1.4, 6.4, 0, 4.6, 2.2, 6.0, 'drewno_j', .2)
    else:
        with W.uklad(W.przesun(a, 11.6, .1, -math.pi / 2)):
            _lozko(6.2)
        with W.uklad(W.przesun(-a * 1.25, 5.4, .1, math.pi if nr % 2 else 0)):
            _kanapa(5.8)


def _zaslony(nr):
    """Zasłony zaciągnięte do połowy: z zewnątrz widać miękkie światło."""
    for i in range(7):
        pud(-11 + i * 1.5 + (nr * 13.0), .3 * (i % 2), .3, 11.4, 1.5, .5, 'pokoj_s', 0)


POKOJE = [Wzor(_pokoj, i) for i in range(4)]
ZASLONY = [Wzor(_zaslony, i) for i in range(2)]
SWIATLA = ('pokoj', 'pokoj', 'pokoj', 'pokoj', 'pokoj_s', 'pokoj_s', 'pokoj_c')
CIEMNY = {'pokoj': 'kamien_c', 'cieplo': 'kosc_j'}


def rama_konca(S, c, mat='kosc', w=4.6, h=3.6):
    """Skośna rama na końcu przeszklenia, wzdłuż linii podziału."""
    v = np.linspace(.005, .995, 14)
    P, N, _, _ = S.ramka(np.broadcast_to(linia(c)(v), v.shape).astype(float), v)
    listwa(P, w, h, mat, N, .7, -1.0)


GL_K = 17.0


def fasada_biodra():
    """Cztery pokłady apartamentów w burcie bioder."""
    z = [-4.6 + 13.2 * i for i in range(5)]
    for i in range(4):
        nowa('nadbudówka', f'Balkony biodra {i + 1}')
        p = Poklad(S_PROG_B, FAS_B[0], FAS_B[1], z[i], z[i + 1])
        p.bryla(GL_K, strop=True)
        nowa('wnętrza', f'Kabiny biodra {i + 1}')
        p.kabiny(24.0, GL_K, .5)
    nowa('kadłub', 'Ramy balkonów biodra')
    for c in FAS_B:
        rama_konca(S_PROG_B, c)


def fasada_blotnika():
    """Pokład kabin, nad nim salon widokowy ciągnący się przez cały bok dziobu."""
    z = (-11.2, 2.0, 15.2)
    nowa('nadbudówka', 'Balkony błotnika')
    p = Poklad(S_PROG, FAS_BL[0], FAS_BL[1], z[0], z[1])
    p.bryla(15.0, strop=True)
    nowa('wnętrza', 'Kabiny błotnika')
    p.kabiny(24.0, 15.0, .5)
    nowa('nadbudówka', 'Salon burtowy')
    p = Poklad(S_PROG, FAS_BL[0], FAS_BL[1], z[1], z[2])
    p.bryla(17.0, 'drewno', strop=True)
    nowa('wnętrza', 'Salon burtowy wyposażenie')
    p.salon(17.0)
    nowa('kadłub', 'Ramy balkonów błotnika')
    for c in FAS_BL:
        rama_konca(S_PROG, c)


# ------------------------------------------------------------------ szalupy
def _szalupa():
    """Szalupa-prom na 60 osób, 42 x 14 x 13: biały kadłub, pomarańczowa buda z pasem okien. +X dziób, +Z góra, początek pod stępką."""
    x = np.array([21.4, 19.6, 14.5, 5, -8, -17, -20.6])
    b = np.array([.5, 3.0, 5.6, 6.8, 6.9, 6.3, 5.3])
    d = np.array([4.4, 2.2, .6, 0, 0, .7, 1.8])
    g = np.array([6.6, 6.3, 6.0, 5.8, 5.8, 5.9, 6.1])
    loft(np.stack([np.c_[x, 0 * x, d], np.c_[x, b * .70, d + (g - d) * .28], np.c_[x, b, g - .9], np.c_[x, b, g],
                   np.c_[x, -b, g], np.c_[x, -b, g - .9], np.c_[x, -b * .70, d + (g - d) * .28]], 1), 'kosc')
    for s in (1, -1):
        listwa(np.c_[x, s * b, g - .9], .8, .5, 'miedz_p', (0, s, 0), .15)
    x = np.array([16.4, 13.2, 7, -6, -15.2, -17.6])
    b = np.array([2.4, 4.4, 5.7, 5.8, 5.3, 4.4])
    t = np.array([7.4, 10.6, 12.6, 12.7, 11.7, 9.6])
    kr = [(0.0, 1.0), (.30, 1.0), (.68, .90), (.92, .62), (1.0, .30)]        # (ułamek wysokości, ułamek szerokości)
    pas = lambda q, w: [np.c_[x, b * w, 5.7 + (t - 5.7) * q], np.c_[x, -b * w, 5.7 + (t - 5.7) * q]]
    for i, j, m, w in ((0, 1, 'pomarancz', 1.0), (1, 2, 'szklo', .985), (2, 4, 'pomarancz', 1.0)):
        L_ = [pas(q, k * w) for q, k in kr[i:j + 1]]
        loft(np.stack([p[0] for p in L_] + [p[1] for p in L_[::-1]], 1), m)
    for q in (10.5, 3.5, -3.5, -10.5):                                          # słupki okien
        for s in (1, -1):
            c = np.interp(q, x[::-1], b[::-1])
            h = np.interp(q, x[::-1], t[::-1]) - 5.7
            W.belka((q, s * c * .995, 5.7 + h * .28), (q, s * c * .90, 5.7 + h * .70), .9, .3, 'pomarancz', (0, s, 0))
    pud(-2, 0, 12.3, 13.0, 14, 2.2, 'kosc', .2, .8)
    for s in (1, -1):
        obrot((-19.8, s * 2.7, 3.7), (-1, 0, 0), [(0, 1.5), (2.4, 1.7), (3.0, 1.4), (3.0, 1.0), (1.8, .9)], 'grafit_j', 12)
        pud(18.6, s * 1.9, 5.0, 6.1, .8, 1.4, 'swiatlo', 0)


SZALUPA = Wzor(_szalupa)
Z_DO_PIONU = Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # +X rzeczy ku dziobowi, +Z w górę, +Y za burtę


def wneka(gl=15.0):
    return Wneka(lambda x: L.KRAW(x) - (0, 0, 1.0), lambda x: L.OBRYS(x) + (0, 0, 1.0), -752, 600, (0, 1, 0), gl, .6)


def _zuraw(G, s, h):
    """Dwa wysięgniki trzymają szalupę od góry; lampy pod stropem."""
    M, H = rama_pion(G, s)
    with W.uklad(M):
        for q in (-12.5, 12.5):
            P = np.array([(q, H / 2 - 2.2, -G.gl + 1.0), (q, H / 2 - 2.0, -G.gl * .55), (q, H / 2 - 3.6, -1.6), (q, H / 2 - 7.0, .6)])
            listwa(P, 1.6, 2.0, 'kosc_j', (0, 1, 0), .3)
            W.walec((q, H / 2 - 6.4, .2), (q, h, -.6), .22, 'stal', 6)
        W.pud(0, H / 2 - 1.5, -G.gl + 3, -G.gl + 9, 18, .6, 'swiatlo', 0)


def _drzwi(G, s, lam):
    M, H = rama_pion(G, s)
    d = -H / 2 + 1.2
    with W.uklad(M):
        W.pud(0, d + 5.4, -G.gl, -G.gl + 1.0, 9.6, 11.4, 'kosc', .4, 1.6)
        W.pud(0, d + 5.0, -G.gl + .8, -G.gl + 1.25, 6.8, 9.2, 'pokoj', 0)
        W.pud(0, d + 5.0, -G.gl + 1.1, -G.gl + 1.5, .5, 9.2, 'kosc_j', 0)
        W.pud(0, d + 12.4, -G.gl + .4, -G.gl + 1.0, 6.8, .7, 'cieplo', 0)


def _okienka(G, s0, s1, k, co=5.2):
    """Rząd okien załogi pod stropem pokładu łodziowego."""
    for s in np.arange(s0 + co, s1 - co * .5, co):
        if los.random() < .82:
            M, _ = G.rama(s, k, -G.gl)
            with W.uklad(M):
                W.pud(0, 0, -.2, .4, 3.0, 2.6, 'pokoj' if los.random() < .8 else 'pokoj_c', 0)


def korytarz(G, s0, s1, podl='drewno_j'):
    """Tło, podłoga, strop i światła odcinka pasa."""
    G.tlo(s0, s1, 'sciana')
    G.polka(s0, s1, -.5, -G.gl, -.6, 2.0, 'kosc_j', 1.0)
    G.polka(s0, s1, -.5, -G.gl + .5, -1.4, .4, podl, 2.1, .1)
    G.polka(s0, s1, .5, -G.gl, -1.0, 2.0, 'kosc_j', -1.0)
    G.polka(s0 + 1, s1 - 1, .5, -G.gl + .4, -G.gl + 1.4, .7, 'cieplo', -2.8, .1)
    G.polka(s0 + 1, s1 - 1, -.5, -1.9, -1.3, .5, 'cieplo', 2.4, .1)


def lodzie(G, s0, s1, lam):
    n = max(1, int((s1 - s0) / 56))
    k = (s1 - s0) / n
    for i in range(n):
        s = s0 + (i + .5) * k
        M, H = rama_pion(G, s, -2.2)
        dno = -H / 2 + 4.6
        with W.uklad(M @ Matrix.Translation((0, dno, 0)) @ Z_DO_PIONU):
            SZALUPA(0, 0, 0)
        _zuraw(G, s, dno + 11)
        if i:
            _drzwi(G, s0 + i * k, lam)
    _okienka(G, s0, s1, .30)
    for _ in range(int((s1 - s0) / 40)):
        s = los.uniform(s0 + 6, s1 - 6)
        P, _ = G.pkt(np.array([s]), -.5, -G.gl + 3.2, 2.4)
        czlowiek(*P[0], los.uniform(0, 6.28), los.choice(('stoi', 'idzie')))


def lobby(G, s0, s1):
    """Wejście pasażerskie: szklana ściana na całą wysokość pasa, w środku recepcja."""
    s = G.krok(s0, s1, 10)
    c, y, z, H = G.uklad(s)
    pol = lambda k, dy, h: c + y * (k * H + dy)[:, None] + z * h
    loft(np.stack([pol(-.5, 1.6, .2), pol(.5, -1.6, .2), pol(.5, -1.6, -.4), pol(-.5, 1.6, -.4)], 1), 'szyba', False)
    M, h = rama_pion(G, (s0 + s1) / 2)
    dl = s1 - s0
    with W.uklad(M):
        for i in range(int(dl / 9.5)):
            q = (i + .5) * 9.5 - int(dl / 9.5) * 4.75
            W.pud(q, 0, -G.gl, -G.gl + .6, 7.6, h - 7, ('pokoj', 'pokoj', 'pokoj_c', 'pokoj')[i % 4], 0)
            W.pud(q + 4.75, 0, -G.gl, -G.gl + 1.0, 1.4, h - 3, 'miedz_p', 0)
        for q in np.arange(-dl / 2 + 14, dl / 2 - 8, 14.0):
            W.belka((q, -h / 2 + 1, .1), (q, h / 2 - 1, .1), .8, 1.0, 'kosc_j', (0, 0, 1))
    for q in np.linspace(s0 + 8, s1 - 8, int(dl / 11)):
        P, _ = G.pkt(np.array([q]), -.5, los.uniform(-G.gl + 4, -3), 2.4)
        czlowiek(*P[0], los.uniform(0, 6.28), los.choice(('stoi', 'idzie')))


GL_P = 47.0
X_P = (-34.0, 94.0)                         # przystań promów w talii statku


def _prom():
    """Prom orbitalny na 40 osób, 40 x 13 x 11: opływowy, z ciągłym pasem panoramicznych okien. +X nos, +Z góra, początek pod brzuchem."""
    x = np.array([20.5, 18.5, 13, 4, -8, -16, -19.5])
    b = np.array([.6, 3.0, 5.4, 6.3, 6.3, 5.6, 4.6])
    d = np.array([3.4, 2.0, .7, 0, 0, .8, 1.9])
    t = np.array([4.6, 6.6, 9.2, 10.8, 10.8, 9.6, 8.2])
    f = [(0, .45), (.16, .86), (.40, 1.0), (.64, .92), (.88, .62), (1.0, .22)]
    pas = lambda q, w: [np.c_[x, b * w, d + (t - d) * q], np.c_[x, -b * w, d + (t - d) * q]]
    for i, j, m, w in ((0, 2, 'kosc', 1.0), (2, 4, 'szklo', .985), (4, 5, 'kosc', 1.0)):
        L_ = [pas(q, k * w) for q, k in f[i:j + 1]]
        loft(np.stack([p[0] for p in L_] + [p[1] for p in L_[::-1]], 1), m)
    for s in (1, -1):
        listwa(np.c_[x, s * b * 1.0, d + (t - d) * .40], .55, .35, 'miedz_p', (0, s, .2), .1)
        for q in np.arange(-12, 13, 4.8):
            c, h, e = (np.interp(q, x[::-1], k[::-1]) for k in (b, t, d))
            W.belka((q, s * c * .985, e + (h - e) * .42), (q - 1.2, s * c * .62, e + (h - e) * .87), .55, .35, 'kosc', (0, s, .4))
            if q < 10:
                W.pud(q + 2.4, s * (c * .97), e + (h - e) * .46, e + (h - e) * .60, 2.6, .5, 'okno', 0)
        obrot((-18.6, s * 2.6, 4.6), (-1, 0, 0), [(0, 1.9), (2.6, 2.1), (3.4, 1.8), (3.4, 1.4), (2.0, 1.2)], 'silnik', 14)
        obrot((-20.4, s * 2.6, 4.6), (-1, 0, 0), [(0, 1.25), (.2, 1.25)], 'zar', 14)
        W.gran([(-9, s * 5.4), (-15.5, s * 9.4), (-18.4, s * 9.6), (-17.4, s * 4.6)][::s], 3.4, 4.1, 'kosc_j', .15)
    pud(16.6, 0, 1.4, 2.0, 1.6, 3.2, 'swiatlo', 0)


PROM = Wzor(_prom)


def przystan(G, s0, s1, lam):
    """Hala promów w talii: cztery jednostki dziobami do wyjścia, poczekalnia za szybą na tylnej ścianie."""
    s = G.krok(s0, s1, 8)
    c, y, z, H = G.uklad(s)
    pol = lambda k, dy, h: c + y * (k * H + dy)[:, None] + z * h
    d = GL_P
    for k, a, b, m in ((-.5, 1.4, -.8, 'kamien'), (.5, .8, -1.4, 'kosc_j')):
        loft(np.stack([pol(k, a, -1.0), pol(k, a, -d), pol(k, b, -d), pol(k, b, -1.0)], 1), m, False)
    loft(np.stack([pol(.5, .8, -d), pol(.5, .8, -d - 2.5), pol(-.5, -.8, -d - 2.5), pol(-.5, -.8, -d)], 1), 'sciana', False)
    for q in (s0 - 1.0, s1 + 1.0):
        M, h = rama_pion(G, q)
        with W.uklad(M):
            W.pud(0, 0, -d, .6, 2.4, h + 1.6, 'kosc', .3)
    dl = s1 - s0
    M, h = rama_pion(G, (s0 + s1) / 2)
    dno, gora = -h / 2 + 1.4, h / 2 - 1.4
    with W.uklad(M):
        for i in range(int(dl / 10)):                       # dwa poziomy poczekalni za szkłem
            q = (i + .5) * 10 - int(dl / 10) * 5
            for z0, hh, m in ((dno + 1.2, 10.4, 'pokoj'), (dno + 15.0, 9.4, 'pokoj_s' if i % 3 else 'pokoj_c')):
                W.pud(q, z0 + hh / 2, -d, -d + .5, 9.0, hh, m, 0)
            W.pud(q + 5, 0, -d, -d + 1.4, .9, h - 3, 'kosc_j', 0)
        W.pud(0, dno + 13.4, -d, -d + 7.0, dl, 1.4, 'kosc', .3)            # antresola
        balustrada_ = [(-dl / 2 + 1, -d + 6.6), (dl / 2 - 1, -d + 6.6)]
        for i in range(8):
            q = (i + .5) / 8 * dl - dl / 2
            W.pud(q, gora - .8, -d + 1, -3, 1.4, 1.8, 'kosc', .3)
            if i < 7:
                W.pud(q + dl / 16, gora - .4, -d + 6, -6, 6.0, .7, 'swiatlo', 0)
        for i in range(5):                                  # linie prowadzące na podłodze
            W.pud((i - 2) * dl / 4 * .98, dno + .15, -d + 9, -2.2, .8, .5, 'okno_c', 0)
        W.pud(0, dno - .2, -2.2, 1.2, dl, 2.4, 'kosc', .6)
        W.pud(0, gora + .2, -2.2, 1.2, dl, 2.4, 'kosc', .6)
        for i in range(int(dl / 5)):
            W.pud((i + .5) * 5 - int(dl / 5) * 2.5, dno - .1, 1.0, 1.5, 2.2, .9, 'okno_c', 0)
        W.pud(0, gora - 1.0, -1.8, -.8, dl - 4, .9, 'cieplo', 0)
    nowa('detal', 'Promy')
    for i in range(4):
        q = (s0 + s1) / 2 + (i - 1.5) * dl / 4
        M, h = rama_pion(G, q, -24.0)
        with W.uklad(M @ Matrix.Translation((0, -h / 2 + 3.6, 0)) @ Matrix(((0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))):
            if i != 2:
                PROM(0, 0, 0)
            for a in (-9, 7):                               # płozy cumownicze w podłodze
                W.pud(a, 0, -1.6, .9, 2.2, 7.0, 'grafit_j', .2)
    nowa('wnętrza', 'Pasażerowie przystani')
    for i in range(26):
        q = los.uniform(s0 + 5, s1 - 5)
        gor = los.random() < .3
        P, _ = G.pkt(np.array([q]), -.5, los.uniform(-d + 2, -d + 6) if gor else los.choice((los.uniform(-d + 3, -d + 8), los.uniform(-30, -8))), 15.6 if gor else 1.5)
        k = (q - s0) / (dl / 4) % 1
        if gor or P[0, 1] and (k < .18 or k > .82 or q > s0 + dl * .5 and q < s0 + dl * .75):
            czlowiek(*P[0], los.uniform(0, 6.28), los.choice(('stoi', 'idzie', 'idzie')))


def pas_lodziowy():
    lam = lampa()
    G = wneka()
    g = lambda x: G.droga(x)
    p0, p1 = g(X_P[0]), g(X_P[1])
    a, b = g(-700.0), g(566.0)
    l0, l1 = g(300.0), g(372.0)
    nowa('systemy', 'Pokład łodziowy')
    for s0, s1 in ((0, p0 - 2), (p1 + 2, G.L)):
        korytarz(G, s0, s1)
    nowa('detal', 'Szalupy rufowe')
    lodzie(G, a, p0 - 12, lam)
    nowa('detal', 'Szalupy dziobowe')
    lodzie(G, p1 + 12, l0 - 2, lam)
    lodzie(G, l1 + 2, b, lam)
    nowa('nadbudówka', 'Lobby burtowe')
    lobby(G, l0, l1)
    nowa('systemy', 'Przystań promów')
    przystan(G, p0, p1, lam)
    nowa('kadłub', 'Ramy pasa łodziowego')
    for q, w in ((a, 6), (p0 - 4, 7), (p1 + 4, 7), (l0, 4.5), (l1, 4.5), (b, 6)):
        M, H = rama_pion(G, q)
        with W.uklad(M):
            W.pud(0, 0, -G.gl, 1.9, w, H + 2.4, 'kosc', .8, 1.2)
            W.pud(0, -H / 2 + 4.2, 1.7, 2.4, w * .5, 1.8, lam, .1)
    for s0, s1, m in ((0, a, 'kosc'), (b, G.L, 'antracyt')):
        G.polka(s0, s1, 0, -G.gl, -3.0, float(G.H((s0 + s1) / 2)[0]) - 4, m)


def zbuduj():
    obie(fasada_biodra)
    obie(fasada_blotnika)
    obie(pas_lodziowy)
