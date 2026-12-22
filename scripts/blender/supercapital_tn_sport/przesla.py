"""Ciemne wnęki między pancerzami: przęsła z oknami, rurami, włazami i chłodnicami wzdłuż dowolnie wygiętej krawędzi."""
import math

import numpy as np

import warsztat as W
from powierzchnie import Krzywa, jedn, listwa, pas, podklad, rama_na, rowno
from warsztat import los


def okna(w, h, rz=None, z=0.0, gest=.74, ciepl=.80):
    """Rzędy świateł na ciemnej ścianie w x h; pod każdym rzędem cienki gzyms."""
    rz = rz or max(1, int((h - 1.5) / 5.4))
    k = max(1, int((w - 1) / 3.9))
    for j in range(rz):
        y = (j - (rz - 1) / 2) * h / rz
        W.pud(0, y - 1.9, z - .6, z + .7, w, .8, 'grafit_j', .15)
        ciag = 0
        for i in range(k):
            ciag = ciag - 1 if ciag > 0 else (los.randint(2, 6) if los.random() < gest * .5 else 0)
            if ciag or los.random() < gest * .45:
                W.pud((i + .5) * w / k - w / 2, y + .25, z - .3, z + .35, 2.3, 1.75, 'okno' if los.random() < ciepl else 'okno_c', 0)


def modul(sz, H, gl, rodzaj, lampy=None):
    """Zawartość jednego przęsła. Układ: x wzdłuż, y w górę, z na zewnątrz; z = 0 to lico pancerza."""
    h = H - 3.4
    s = sz - 4.0
    # słup
    W.pud(-sz / 2, 0, -gl, -.7, 3.0, H + 1, 'tytan', .5)
    W.pud(-sz / 2, 0, -1, .5, 1.5, H * .70, 'grafit_j', .25)
    r = rodzaj
    if H < 13 and r not in ('szyba',):
        r = {'okna': 'okna', 'rury': 'rury'}.get(r, 'zebra')
    if r == 'okna':
        W.pud(0, 0, -gl, -4.6, s, h, 'grafit', .6, 1.4)
        with W.uklad(W.przesun(0, 0, -4.5)):
            okna(s - 2.4, h - 1.6)
    elif r == 'pokoje':                 # dwa duże okna i drzwi
        W.pud(0, 0, -gl, -4.6, s, h, 'grafit', .6, 1.4)
        for k in (-1, 1):
            W.pud(k * s * .25, h * .10, -4.8, -3.4, s * .40, h * .52, 'tytan', .3, 1.2)
            W.pud(k * s * .25, h * .10, -3.5, -3.1, s * .40 - 1.8, h * .52 - 1.8, 'okno_c' if k > 0 else 'okno', 0, .8)
            for q in (-1, 1):
                W.pud(k * s * .25 + q * s * .07, h * .10, -3.2, -2.7, .5, h * .52 - 1.8, 'grafit', 0)
        W.pud(0, -h * .34, -4.8, -3.8, s * .8, 1.3, 'szew', 0)
    elif r == 'rury':
        n = max(2, int(h / 7.2))
        for j in range(n):
            y = (j - (n - 1) / 2) * h / n
            q = min(3.1, h / n * .37)
            W.walec((-s / 2 - 1.5, y, -5.4), (s / 2 + 1.5, y, -5.4), q, ('miedz', 'miedz', 'stal', 'miedz')[(j + los.randint(0, 1)) % 4], 12)
            for k in (-.27, .27):
                W.walec((s * k - 1.1, y, -5.4), (s * k + 1.1, y, -5.4), q * 1.32, 'tytan', 12)
        W.pud(s * .04, 0, -7, -4.4, 2.2, h, 'grafit_j', .3)
    elif r == 'sprzet':
        W.pud(0, 0, -gl, -5.2, s, h, 'grafit', .7, 2)
        W.pud(s * .08, h * .10, -5.4, -2.6, s * .66, h * .52, 'grafit_j', .6, 1.6)
        W.pud(-s * .10, h * .10, -2.8, -1.8, s * .28, h * .30, 'tytan', .3, .8)
        W.pud(s * .28, h * .10, -2.8, -2.0, s * .14, h * .34, 'stal', .2, .4)
        W.pud(-s * .38, 0, -5.4, -3.6, s * .10, h * .8, 'stal', .3, .6)
        W.walec((-s * .3, -h * .34, -4.6), (s * .42, -h * .34, -4.6), 1.1, 'miedz', 10)
    elif r == 'zebra':
        W.pud(0, 0, -gl, -6.6, s, h, 'szew', .3)
        m = max(3, int(s / 3.5))
        for k in range(m):
            W.pud((k + .5) * s / m - s / 2, 0, -6.8, -2.2, 1.35, h - 1.6, 'stal', .3)
        for y in (-.30, .30):
            W.pud(0, h * y, -5, -2.8, s, 1.3, 'grafit_j', .2)
    elif r == 'wlaz':
        W.pud(0, 0, -gl, -4.4, s, h, 'grafit', .6, 1.6)
        a = min(s * .62, h * .86)
        W.pud(0, 0, -4.6, -2.8, a + 3, h * .86, 'tytan', .5, 2.6)
        W.pud(0, 0, -3.0, -1.8, a - 1, h * .86 - 3.6, 'popiel', .5, 2.2)
        W.pud(0, 0, -1.9, -1.4, .7, h * .86 - 5, 'szew', 0)
        for k in (-1, 1):
            W.pud(k * a * .24, 0, -1.9, -1.0, 1.1, h * .3, 'stal', .2)
            W.pud(k * (a * .5 + 4.6), 0, -4.6, -3.8, 1.5, h * .5, 'swiatlo' if k > 0 else 'grafit_j', 0)
    elif r == 'wentyl':
        W.pud(0, 0, -gl, -5.0, s, h, 'grafit', .6, 1.6)
        q = min(h * .43, s * .21)
        for k in (-1, 1):
            c = (k * s * .25, 0, -5.2)
            W.obrot(c, (0, 0, 1), [(0, q * .80), (0, q), (2.8, q), (3.3, q * .93), (3.3, q * .80), (0, q * .80)], 'tytan', 24)
            W.obrot(c, (0, 0, 1), [(-.4, q * .82), (.2, q * .82)], 'szew', 24)
            W.obrot(c, (0, 0, 1), [(0, q * .24), (2.4, q * .24), (3.0, q * .14)], 'stal', 12)
            for i in range(8):
                a = math.tau * i / 8
                W.belka((c[0] + math.cos(a) * q * .2, math.sin(a) * q * .2, -3.8), (c[0] + math.cos(a + .4) * q * .82, math.sin(a + .4) * q * .82, -3.8), q * .22, .6, 'stal')
    elif r == 'kapsuly':
        W.pud(0, 0, -gl, -5.4, s, h, 'grafit', .6, 1.6)
        n = max(2, int(s / 9.5))
        q = min(h * .36, s / n * .42)
        for k in range(n):
            c = ((k + .5) * s / n - s / 2, 0, -5.6)
            W.obrot(c, (0, 0, 1), [(0, q), (2.0, q), (2.5, q * .92)], 'tytan', 20)
            W.obrot(c, (0, 0, 1), [(2.3, q * .80), (3.4, q * .74), (4.1, q * .42), (4.3, q * .12)], 'kosc', 20)
            W.pud(c[0], -h * .43, -5.6, -4.4, 2.2, 1.2, 'lampa_z' if W._strona[-1] < 0 else 'lampa_c', 0)
    elif r == 'krata':
        W.pud(0, 0, -gl, -7.4, s, h, 'wnetrze', .3)
        W.walec((-s / 2, h * .16, -7.0), (s / 2, h * .16, -7.0), h * .11, 'miedz', 12)
        W.walec((-s / 2, -h * .2, -7.0), (s / 2, -h * .2, -7.0), h * .08, 'stal', 12)
        for a, b in ((-1, 1), (1, -1)):
            W.belka((-s / 2, a * h * .48, -3.0), (s / 2, b * h * .48, -3.0), 1.8, 1.8, 'tytan', (0, 0, 1))
    else:                               # szyba
        W.pud(0, 0, -gl, -3.0, s + 1.5, h, 'szklo', .4, 1.0)
    if lampy and H > 15:
        for k in range(3):
            W.pud(-s / 2 + 3 + 3.3 * k, -h / 2 + 1.6, -2.4, -1.2, 2.0, 1.2, lampy, 0)


def ramy(Qg, Qd, uu, zewn):
    a, b = Qg(uu), Qd(uu)
    H = np.linalg.norm(a - b, axis=-1)
    y = jedn(a - b)
    e = 1e-3 * (np.max(uu) - np.min(uu) if np.size(uu) > 1 else 1.0) + 1e-6
    t = jedn((Qg(uu + e) - Qg(uu - e)) + (Qd(uu + e) - Qd(uu - e)))
    z = jedn(np.cross(t, y))
    ref = np.asarray(zewn, float)
    z = z * np.where((z * ref).sum(-1, keepdims=True) < 0, -1, 1)
    return .5 * (a + b), np.cross(y, z), y, z, H


def galeria(Qg, Qd, u0, u1, zewn=(0, 1, 0), dl=30, gl=11, cof=0.0, lampa=None, typy=('okna', 'rury', 'sprzet', 'zebra'), hmin=5, sciana='wnetrze', listwy=True):
    """Wnęka między krzywymi Qg (góra) i Qd (dół). zewn: przybliżony kierunek na zewnątrz; cof: cofnięcie lica w głąb."""
    q = np.linspace(u0, u1, 60)
    mid = Krzywa(.5 * (Qg(q) + Qd(q)), q)
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    v = np.linspace(u0, u1, 90)
    cc, xx, yy, zz, HH = ramy(Qg, Qd, v, zewn)
    A = Krzywa(cc + yy * (HH / 2 + 1)[:, None] - zz * (gl + cof), v)
    B = Krzywa(cc - yy * (HH / 2 + 1)[:, None] - zz * (gl + cof), v)
    S = pas(A, B, 0, 1, (u0, u1))
    _, N, _, _ = S.ramka(np.array(.5 * (u0 + u1)), np.array(.5))
    if np.dot(N, zz[45]) < 0:
        S.znak = -1
    podklad(S, sciana, 0, 90, 1, gr=2.5)
    if listwy:
        for s in (1, -1):
            listwa(cc + yy * (s * (HH / 2 - .9))[:, None] - zz * (cof + 4.6), 1.9, 4.0, 'stal', zz, .3)
    # kierunek osi x modułu wzdłuż rosnącego x okrętu
    for i in range(len(uu)):
        if H[i] < hmin:
            continue
        xi = x[i] if x[i][0] > 0 else -x[i]
        with W.uklad(rama_na(c[i] - z[i] * cof, xi, z[i])):
            modul(k, H[i], gl, typy[i % len(typy)], (lampa if lampa and i % 3 == 1 else None))


def zebro_na(P, N, w, h, mat, faza=.5, dh=0.0):
    """Wręga: listwa o szerokości w i wysokości h wzdłuż krzywej P na powierzchni o normalnych N."""
    listwa(P, w, h, mat, N, faza, dh)


# ---------------------------------------------------------------- wnęka z długimi odcinkami (pokłady, rurociąg, chłodnica, maszyny)
class Wneka:
    """Wnęka między krzywymi Qg i Qd. Położenia: s — droga wzdłuż (j.), k — wysokość −0,5…0,5, h — wysunięcie na zewnątrz (j.)."""

    def __init__(self, Qg, Qd, u0, u1, zewn=(0, 1, 0), gl=10.0, cof=0.0, n=240):
        self.Qg, self.Qd, self.zewn, self.gl, self.cof = Qg, Qd, zewn, gl, cof
        self.u = np.linspace(u0, u1, n)
        P = .5 * (Qg(self.u) + Qd(self.u))
        self.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        self.L = float(self.s[-1])
        # oś x modułu ma biec ku dziobowi
        self.ku = 1 if P[-1, 0] > P[0, 0] else -1

    def par(self, s):
        return np.interp(np.asarray(s, float), self.s, self.u)

    def droga(self, x):
        """Droga s dla położenia x okrętu."""
        P = .5 * (self.Qg(self.u) + self.Qd(self.u))[:, 0]
        return float(np.interp(x, P, self.s) if self.ku > 0 else np.interp(-x, -P, self.s))

    def uklad(self, s):
        u = np.atleast_1d(self.par(s))
        c, x, y, z, H = ramy(self.Qg, self.Qd, u, self.zewn)
        return c - z * self.cof, y, z, H

    def H(self, s):
        return self.uklad(s)[3]

    def pkt(self, s, k=0.0, h=0.0, dy=0.0):
        c, y, z, H = self.uklad(s)
        return c + y * (np.asarray(k) * H + dy)[..., None] + z * (np.zeros(len(c)) + h)[..., None], z

    def rama(self, s, k=0.0, h=0.0):
        c, y, z, H = self.uklad(s)
        x = np.cross(y[0], z[0])
        x = x if x[0] > 0 else -x
        return rama_na(c[0] + y[0] * k * H[0] + z[0] * h, x, z[0]), float(H[0])

    def krok(self, s0, s1, d=14.0):
        return np.linspace(s0, s1, max(3, int(abs(s1 - s0) / d) + 1))

    # ---- elementy
    def tlo(self, s0=None, s1=None, mat='wnetrze'):
        s = self.krok(s0 or 0, self.L if s1 is None else s1, 18)
        a, n = self.pkt(s, .5, -self.gl, 1.0)
        b, _ = self.pkt(s, -.5, -self.gl, -1.0)
        from powierzchnie import loft
        loft(np.stack([a, b, b - n * 2.5, a - n * 2.5], 1), mat, True)

    def polka(self, s0, s1, k, h0, h1, gr, mat, dy=0.0, faza=.3):
        """Podłużna półka na wysokości k, od głębokości h0 do h1, grubość gr."""
        from powierzchnie import loft
        s = self.krok(s0, s1)
        P, n = self.pkt(s, k, 0, dy)
        c, y, z, H = self.uklad(s)
        Q = np.stack([P + n * h0 - y * gr / 2, P + n * (h1 - faza) - y * gr / 2, P + n * h1 - y * (gr / 2 - faza), P + n * h1 + y * (gr / 2 - faza),
                      P + n * (h1 - faza) + y * gr / 2, P + n * h0 + y * gr / 2], 1)
        loft(Q, mat, True)

    def slup(self, s, w=4.0, h=.6, mat='tytan'):
        M, H = self.rama(s)
        with W.uklad(M):
            W.pud(0, 0, -self.gl - .5, h, w, H + 1.6, mat, .6)
            W.pud(0, 0, h - .3, h + .7, w * .45, H * .62, 'grafit_j', .3)

    def krawedzie(self, s0=None, s1=None):
        s0, s1 = s0 or 0, self.L if s1 is None else s1
        for k, dy in ((.5, -1.0), (-.5, 1.0)):
            self.polka(s0, s1, k, -self.gl, -1.6, 2.0, 'stal', dy)

    # ---- odcinki
    def poklady(self, s0, s1, gest=.62, gleb=-4.6, ciepl=.82):
        """Pokłady mieszkalne: rzędy okien ciągnące się przez cały odcinek, gzymsy, co kilkanaście okien pionowy słupek."""
        self.polka(s0 + .6, s1 - .6, 0, -self.gl, gleb, 1e-3 + float(self.H((s0 + s1) / 2)[0]) - 3.6, 'grafit')
        H = float(self.H((s0 + s1) / 2)[0]) - 5.0
        rz = max(1, int(H / 5.0))
        for j in range(rz):
            k = ((j + .5) / rz - .5) * H / (H + 5.0)
            self.polka(s0 + 1, s1 - 1, k, gleb - .5, gleb + .95, .75, 'grafit_j', -H / rz * .42)
            s, ciag = s0 + 2.6, 0
            zaj = los.random() < .5
            while s < s1 - 2.4:
                if ciag <= 0:
                    zaj = not zaj
                    ciag = los.randint(3, 9) if zaj else max(1, int(los.randint(1, 7) * (1 - gest) * 1.7))
                ciag -= 1
                if zaj:
                    M, _ = self.rama(s, k, gleb)
                    with W.uklad(M):
                        W.pud(0, .25, -.3, .28, 1.9, 1.5, 'okno' if los.random() < ciepl else 'okno_c', 0)
                s += 3.3
        for s in np.arange(s0 + 24, s1 - 10, 27.0):
            M, h = self.rama(s, 0, gleb)
            with W.uklad(M):
                W.pud(0, 0, -.5, 1.7, 1.5, h - 4.4, 'grafit_j', .3)

    def rurociag(self, s0, s1, mats=('miedz', 'stal', 'miedz', 'miedz')):
        """Ciągłe rury przez cały odcinek: kołnierze, wsporniki, zawory."""
        from powloki import rura_gladka
        H = float(self.H((s0 + s1) / 2)[0]) - 4
        n = max(2, min(4, int(H / 6.6)))
        s = self.krok(s0 + .5, s1 - .5, 9)
        self.polka(s0 + .6, s1 - .6, 0, -self.gl, -self.gl + 1.6, H, 'grafit')
        kol = np.arange(s0 + 9, s1 - 5, 21.0)
        for j in range(n):
            k = ((j + .5) / n - .5) * H / (H + 4)
            r = min(3.0, H / n * .36)
            P, _ = self.pkt(s, k, -self.gl + 4.8)
            rura_gladka(P, r, mats[j % len(mats)])
            for q in kol + (j % 2) * 6:
                A, _ = self.pkt([q - 1.1, q + 1.1], k, -self.gl + 4.8)
                W.walec(tuple(A[0]), tuple(A[1]), r * 1.34, 'tytan', 14)
        for q in kol[::2] + 12:
            M, h = self.rama(q)
            with W.uklad(M):
                W.pud(0, 0, -self.gl, -self.gl + 8.6, 2.4, H, 'grafit_j', .4)
                W.pud(0, H * .28, -self.gl + 8, -self.gl + 9.6, 4.6, 4.2, 'tytan', .3, .8)

    def chlodnica(self, s0, s1):
        """Chłodnica: długie poziome pióra, za nimi ciemność."""
        H = float(self.H((s0 + s1) / 2)[0]) - 4
        n = max(3, int(H / 3.6))
        self.polka(s0 + .6, s1 - .6, 0, -self.gl, -self.gl + 1.4, H, 'szew')
        for j in range(n):
            self.polka(s0 + 1.2, s1 - 1.2, ((j + .5) / n - .5) * H / (H + 4), -self.gl + 1, -1.8, 1.1, 'stal', 0, .25)
        for q in np.arange(s0 + 15, s1 - 6, 30.0):
            M, h = self.rama(q)
            with W.uklad(M):
                W.pud(0, 0, -self.gl, -1.3, 1.8, H, 'grafit_j', .3)

    def maszyny(self, s0, s1, lampa=None, typy=('sprzet', 'krata', 'wlaz', 'zebra', 'kapsuly', 'wentyl', 'pokoje'), nr=0):
        """Moduły różnej szerokości."""
        s, i = s0, nr
        szer = {'sprzet': 30, 'krata': 24, 'wlaz': 26, 'zebra': 17, 'kapsuly': 40, 'wentyl': 34, 'pokoje': 32, 'okna': 28, 'rury': 26}
        while s < s1 - 7:
            r = typy[i % len(typy)]
            w = szer[r] * los.uniform(.85, 1.15)
            if s1 - (s + w) < 13:
                w = s1 - s
            M, H = self.rama(s + w / 2)
            with W.uklad(M):
                modul(w, H, self.gl, r, lampa if i % 2 else None)
            s += w
            i += 1
        return i

    def odcinki(self, plan, granice, lampa=None):
        """plan: rodzaje kolejnych odcinków; granice: drogi s (rosnąco)."""
        nr = 0
        for i in range(len(granice) - 1):
            a, b = granice[i], granice[i + 1]
            r = plan[i % len(plan)]
            if r == 'poklady':
                self.poklady(a + 2, b - 2)
            elif r == 'rurociag':
                self.rurociag(a + 2, b - 2)
            elif r == 'chlodnica':
                self.chlodnica(a + 2, b - 2)
            else:
                nr = self.maszyny(a + 2, b - 2, lampa, nr=nr)
