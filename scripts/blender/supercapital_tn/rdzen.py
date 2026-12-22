"""Dolina reaktora: pierścienie zwężające się ku dziobowi, maszynownia w ścianach i ażurowe żebra pancerza."""
import math

import numpy as np

import warsztat as W
from galerie import galeria
from linie import P, Q as Q_, bark
from powierzchnie import Krzywa, liczba, listwa, loft, podklad, rama_na, ramy_krzywej

X0, X1 = -176.0, 196.0
R = liczba([(X0, 52), (-60, 55), (60, 50), (X1, 36)])
ZO = liczba([(X0, 14), (0, 12), (X1, 4)])


def pierscien(x, dl, r, mat, z=None):
    z = float(ZO(np.array(x))) if z is None else z
    W.obrot((x, 0, z), (1, 0, 0), [(0, r - 3), (0, r - .8), (.8, r), (dl - .8, r), (dl, r - .8), (dl, r - 3)], mat, 56, zamknij=False)


def reaktor():
    W.nowa('Systemy', 'Reaktor')
    n = 9
    w = (X1 - X0) / n
    for i in range(n):
        x = X0 + i * w
        r = float(R(np.array(x + w / 2)))
        z = float(ZO(np.array(x + w / 2)))
        if W.POZIOM > 1:                            # z daleka: świecąca szczelina i ciemny pierścień na przemian
            W.obrot((x, 0, z), (1, 0, 0), [(0, r * .80), (w * .3, r * .80)], 'rdzen_j' if i in (3, 4) else 'rdzen', 56, zamknij=False)
            boki = [(0, r * .8)] if W.POZIOM == 2 else []
            W.obrot((x + w * .3, 0, z), (1, 0, 0), boki + [(0, r), (w * .7, r)] + [(w * .7, q) for _, q in boki], 'grafit_j', 56, zamknij=False)
            continue
        W.obrot((x, 0, z), (1, 0, 0), [(0, r * .72), (w, r * .72)], 'grafit', 48)
        # świecąca szczelina i cewka
        W.obrot((x + w * .10, 0, z), (1, 0, 0), [(0, r * .74), (0, r * .80), (w * .20, r * .80), (w * .20, r * .74)],
                'rdzen_j' if i in (3, 4) else 'rdzen', 56, zamknij=False)
        pierscien(x + w * .34, w * .16, r * .97, 'stal', z)
        pierscien(x + w * .54, w * .30, r, 'grafit_j', z)
        pierscien(x + w * .60, w * .05, r * 1.03, 'miedz', z)
        pierscien(x + w * .73, w * .05, r * 1.03, 'miedz', z)
        for k in range(12):
            a = math.tau * (k + .5) / 12
            c, s = math.cos(a), math.sin(a)
            W.belka((x + w * .30, c * r * .93, z + s * r * .93), (x + w * .90, c * r * .93, z + s * r * .93), 5, 5, 'tytan', (0, c, s))


def linia(dy, dz=None, z=None):
    """Krawędź barku przesunięta do środka: dz względem krawędzi albo stała wysokość z."""
    def f(u):
        p = P(u).copy()
        p[..., 1] += dy
        p[..., 2] = z if z is not None else p[..., 2] + dz
        return p
    return Krzywa(f(np.linspace(-.02, 1, 60)), np.linspace(-.02, 1, 60))


def sciany():
    """Boki doliny: dwa piętra maszynowni, półka z rurami i świetlna linia pod krawędzią barku."""
    lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
    W.nowa('Systemy', 'Dolina górna')
    galeria(linia(-5, -9), linia(-7, z=22), .0, 1.0, zewn=(0, -1, 0), dl=26, gl=8, lampa=lam,
            typy=['okna', 'rury', 'zebra', 'okna', 'sprzet', 'rury', 'okna', 'zebra'])
    W.nowa('Systemy', 'Dolina dolna')
    galeria(linia(-12, z=16), linia(-14, z=-34), .0, 1.0, zewn=(0, -1, 0), dl=31, gl=8, typy=['sprzet', 'zebra', 'rury', 'okna'])
    t = np.linspace(-.01, 1, 60)
    W.nowa('Kadłub', 'Obręb doliny')
    listwa(linia(-3.5, -7.5)(t), 9, 8.6, 'kosc', (0, 0, 1), 1.2)
    listwa(linia(-8.6, -5.5)(t), 1.3, 2.4, 'okno_c', (0, -1, 0))
    listwa(linia(-10, z=16.5)(t), 9, 5, 'popiel', (0, 0, 1), .8)
    W.nowa('Systemy', 'Przewody doliny')
    for dy, z, r, m in ((-19, 11, 3.6, 'miedz'), (-26, 6, 2.6, 'miedz'), (-20, -8, 4.4, 'stal'), (-24, -22, 3.2, 'miedz')):
        W.rura([tuple(p) for p in linia(dy, z=z)(np.linspace(0, 1, 14))], r, m, 10, 0)
        k = linia(dy, z=z)
        for u in np.linspace(.06, .94, 9) if W.POZIOM < 2 else ():
            p, d = k(np.array(u)), k.d(np.array(u))
            d = d / np.linalg.norm(d)
            W.obrot(p - d * 1.6, d, [(0, r * 1.35), (3.2, r * 1.35)], 'tytan', 10)


ZEBRA = (-150.0, -78.0, -6.0, 66.0, 138.0)


def zebra():
    """Pięć ażurowych żeber nad reaktorem: segmenty pancerza na ciemnym rdzeniu, mosiężny zwornik w grocie,
    obejma na krawędzi doliny, a za nią szpon, który zwęża się i chowa pod poszyciem barku."""
    up = np.linspace(-.05, 1.05, 200)
    xp = P(up)[:, 0]
    t = np.linspace(-1, 1, 49)
    d = np.array([4.0, 11, 19, 28, 37, 45, 52])
    for i, x in enumerate(ZEBRA):
        b = P(np.interp(x, xp, up))
        r = float(R(np.array(min(x + 26, X1)))) * 1.05 + float(ZO(np.array(x)))
        zs = max(r + 7, b[2] + 5)
        k = np.abs(t)
        Q = np.c_[x + 40 * (1 - k ** 1.35), t * (b[1] - 1.5), b[2] + 3.4 + (zs - b[2] - 3.4) * (1 - k ** 2.0)]
        w = np.interp(k, [0, .25, 1], [13, 12, 23])
        # nasada: dalszy ciąg łuku po powierzchni barku
        ur = np.interp(x - .50 * d - .0045 * d * d, xp, up)
        p, n, _, _ = bark.ramka(ur, d / np.linalg.norm(Q_(ur) - P(ur), axis=-1))
        p = p + n * np.array([3.3, 2.7, 1.8, .6, -1.5, -4.6, -8.6])[:, None]
        wr = np.array([24.0, 24, 23, 20, 15.5, 10, 5])
        Q = np.concatenate([p[::-1] * (1, -1, 1), Q, p])
        w = np.r_[wr[::-1], w, wr]
        G = np.concatenate([n[::-1] * (1, -1, 1), np.tile((0.0, 0, 1), (len(t), 1)), n])
        dl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
        kon = dl[-1] / 2
        dl = dl - kon
        obj = dl[-len(d) - 1]                               # łuk przechodzi przez krawędź doliny

        def wyc(a, c, krok=3.0):
            q = np.linspace(a, c, max(3, int((c - a) / krok) + 1))
            f = lambda K: np.stack([np.interp(q, dl, K[:, j]) for j in range(3)], 1)
            return f(Q), np.interp(q, dl, w), f(G)

        def pasmo(a, c, szer, h, mat, dh=0.0, bok=None, faza=.25):
            """Odcinek listwy żebra; szer: (mnożnik szerokości, dodatek), bok: przesunięcie od krawędzi przedniej (+1) albo tylnej (-1)."""
            q, ww, g = wyc(a, c)
            if bok is not None:
                _, S, _ = ramy_krzywej(q, g)
                q = q + S * (bok[0] * ww / 2 + bok[1])[:, None]
            listwa(q, ww * szer[0] + szer[1], h, mat, g, faza, dh)

        W.nowa('Kadłub', f'Żebro {i + 1}')
        if W.POZIOM > 1:                            # z daleka: łuk w barwie pancerza i mosiężny zwornik
            pasmo(-kon, kon, (1, 0), 6.8, 'kosc')
            if W.POZIOM == 2:
                for z in (1, -1):
                    pasmo(*((obj - 4.6, obj + 4.6) if z > 0 else (-obj - 4.6, -obj + 4.6)), (1, 3.4), 8.3, 'popiel')
            with W.uklad(rama_na(Q[len(Q) // 2], (1, 0, 0), (0, 0, 1))):
                W.gran([(-9.5, -7.6), (1.5, -7.9), (13.5, 0), (1.5, 7.9), (-9.5, 7.6)], 6, 8, 'zloto')
            continue
        pasmo(-kon, kon, (1, -1.8), 1.6, 'popiel', faza=.4)
        pasmo(-kon, kon, (1, -4.6), 3.4, 'grafit', 1.3)
        n_s = 3
        gran_ = np.linspace(9, obj - 5.5, n_s + 1)
        for z in (1, -1):
            zak = lambda a, c: (a, c) if z > 0 else (-c, -a)
            for a, c in zip(gran_, gran_[1:]):
                pasmo(*zak(a + .55, c - .55), (1, 0), 2.6, 'kosc', 4.2, faza=.7)
            pasmo(*zak(obj + 5.5, kon), (1, 0), 2.6, 'kosc', 4.2, faza=.7)
            # rowki wzdłuż szpona i żaluzja nad krawędzią
            for o in (-.20, .20):
                pasmo(*zak(obj + 9, obj + 30), (.0, 1.1), .25, 'szew', 6.72, (o * 2, 0), .02)
            # obejma na krawędzi doliny ze śrubami
            pasmo(*zak(obj - 4.6, obj + 4.6), (1, 3.4), 9.2, 'popiel', -.9, faza=1.0)
            pasmo(*zak(obj - 1.7, obj + 1.7), (1, 4.4), 10.0, 'grafit_j', -1.2, faza=.6)
            q, ww, g = wyc(*zak(obj - 3.2, obj + 3.2))
            T, S, N = ramy_krzywej(q, g)
            for j in (0, -1):
                for o in (-1, 1):
                    W.obrot(q[j] + S[j] * o * ww[j] * .36 + N[j] * 8.2, N[j], [(0, 1.25), (.75, 1.25), (1.0, .95)], 'zloto', 10)
            # światła robocze w szczelinie między pancerzem a spodem
            for m in range(4):
                q, ww, g = wyc(*zak(gran_[1] + 4 + m * 5.2, gran_[1] + 7 + m * 5.2))
                T, S, N = ramy_krzywej(q, g)
                for o in (-1, 1):
                    W.belka(q[0] + S[0] * o * (ww[0] / 2 - 2.0) + N[0] * 2.9, q[-1] + S[-1] * o * (ww[-1] / 2 - 2.0) + N[-1] * 2.9,
                            1.2, 1.5, 'swiatlo', tuple(N[0]))
            # przewody chłodzenia pod żebrem
            q, ww, g = wyc(*zak(4, obj - 6), 9)
            T, S, N = ramy_krzywej(q, g)
            for o in (-.20, .20):
                W.rura([tuple(v) for v in q + S * (o * ww)[:, None] - N * 1.1], 1.15, 'miedz', 8, 0)
            for a in np.linspace(18, obj - 16, 4):
                pasmo(*zak(a - 1.2, a + 1.2), (.62, 0), 2.6, 'tytan', -2.5)
        # mosiężna krawędź natarcia i zwornik: ten sam motyw co okute pióra
        pasmo(-kon + 15, kon - 15, (.0, 1.5), 2.2, 'zloto', 4.5, (1, .1), .3)
        c = Q[len(Q) // 2]
        with W.uklad(rama_na(c, (1, 0, 0), (0, 0, 1))):
            W.gran([(-9.5, -7.6), (1.5, -7.9), (13.5, 0), (1.5, 7.9), (-9.5, 7.6), (-4.0, 0)], 3.9, 8.0, 'zloto', .8)
            W.pud(1.5, 0, 7.8, 8.5, 5.2, 2.2, 'swiatlo', 0)


def zbuduj():
    with W.srodek():
        reaktor()
        W.nowa('Systemy', 'Dno doliny')
        x = np.linspace(X0 - 16, X1 + 16, 12)
        y = np.interp(x, [X0 - 16, 100, X1 + 16], [82, 78, 52])
        Q = np.stack([np.c_[x, -y, 0 * x - 46], np.c_[x, y, 0 * x - 46], np.c_[x, y, 0 * x - 36], np.c_[x, -y, 0 * x - 36]], 1)
        loft(Q, 'wnetrze', False)
        zebra()
        W.nowa('Kadłub', 'Gródź reaktora')
        W.obrot((X0 - 4, 0, float(ZO(np.array(X0)))), (-1, 0, 0), [(0, 56), (3, 58), (16, 58)], 'popiel', 56)
        W.obrot((X1 - 2, 0, float(ZO(np.array(X1)))), (1, 0, 0), [(0, 38), (3, 40), (20, 36)], 'popiel', 56)
    W.obie(sciany)
