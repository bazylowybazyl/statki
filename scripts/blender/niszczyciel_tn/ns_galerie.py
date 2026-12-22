"""Ciemne wnęki małego okrętu: okna, rury i maszynownia w szczelinach o wysokości 4–14 j. Okno ma ten sam rozmiar co na Aquili."""
import numpy as np

import warsztat as W
from galerie import ramy
from powierzchnie import Krzywa, pas, plat, podklad, rama_na, rowno
from warsztat import los


def modul(sz, H, gl, rodzaj=None, lampy=None):
    """Zawartość jednego przęsła. Układ: x wzdłuż, y w górę, z na zewnątrz, z = 0 to lico pancerza."""
    h = H - 1.3
    r = rodzaj or los.choices(('okna', 'rury', 'sprzet', 'zebra'), (36, 22, 24, 18))[0]
    if W.POZIOM > 1:
        W.kwadrat(-sz / 2, 0, -.4, 1.1, H, 'tytan')
        W.kwadrat(0, 0, -1.8, sz - 1.8, h * (.5 if r == 'rury' else .9), {'okna': 'grafit', 'rury': 'miedz', 'sprzet': 'grafit_j', 'zebra': 'stal'}[r])
        if r == 'okna':
            W.kwadrat(0, 0, -1.4, sz * .7, 1.2, 'okno')
        return
    W.pud(-sz / 2, 0, -gl, -.4, 1.15, H, 'tytan', .15)
    W.pud(-sz / 2, 0, -.5, .1, .5, H * .72, 'grafit_j', .06)
    s = sz - 1.9
    if r == 'okna':
        W.pud(0, 0, -gl, -1.9, s, h, 'grafit', .2, .5)
        rz = max(1, int((h + .4) / 3.3))
        kol = max(2, int(s / 3.4))
        for j in range(rz):
            for k in range(kol):
                if los.random() < .78:
                    W.pud((k + .5) * s / kol - s / 2, (j - (rz - 1) / 2) * 3.3, -2.0, -1.65, 2.3, 1.7, 'okno' if los.random() < .82 else 'okno_c', 0)
    elif r == 'rury':
        n = max(2, int(h / 3.2))
        for j in range(n):
            y = (j - (n - 1) / 2) * h / n
            q = min(1.15, h / n * .36)
            W.walec((-s / 2, y, -2.3), (s / 2, y, -2.3), q, los.choice(('miedz', 'miedz', 'stal')), 10)
            for k in (-.26, .26):
                W.walec((s * k - .5, y, -2.3), (s * k + .5, y, -2.3), q * 1.3, 'tytan', 10)
    elif r == 'sprzet':
        W.pud(0, 0, -gl, -2.2, s, h, 'grafit', .25, .7)
        W.pud(s * .06, h * .12, -2.3, -1.1, s * .70, h * .5, 'grafit_j', .18, .5)
        W.pud(-s * .12, h * .12, -1.2, -.8, s * .3, h * .28, 'stal', .1, .3)
        W.pud(0, -h * .34, -2.3, -1.8, s * .66, .7, 'szew', 0)
    else:
        W.pud(0, 0, -gl, -2.8, s, h, 'szew', .1)
        m = max(3, int(s / 1.7))
        for k in range(m):
            W.pud((k + .5) * s / m - s / 2, 0, -2.9, -1.1, .65, h - .7, 'stal', .08)
    if lampy:
        for k in range(3):
            W.pud(-s / 2 + 1.2 + 1.6 * k, -h / 2 + .8, -1.2, -.6, 1.0, .65, lampy, 0)


def galeria(Qg, Qd, u0, u1, zewn=(0, 1, 0), dl=11, gl=4.2, cof=0.0, lampa=None, typy=None, mini=3.4, co=3):
    """Wnęka między krzywymi Qg (góra) i Qd (dół). zewn: przybliżony kierunek na zewnątrz."""
    v = np.linspace(u0, u1, 40)
    mid = Krzywa(.5 * (Qg(v) + Qd(v)), v)
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    v = np.linspace(u0, u1, 60)
    cc, xx, yy, zz, HH = ramy(Qg, Qd, v, zewn)
    A = Krzywa(cc + yy * (HH / 2 + .4)[:, None] - zz * (gl + cof), v)
    B = Krzywa(cc - yy * (HH / 2 + .4)[:, None] - zz * (gl + cof), v)
    S = pas(A, B, 0, 1, (u0, u1))
    _, N, _, _ = S.ramka(np.array(.5 * (u0 + u1)), np.array(.5))
    if np.dot(N, zz[30]) < 0:
        S.znak = -1
    podklad(S, 'grafit' if W.POZIOM == 3 else 'wnetrze', 0, 60, 1)
    if W.POZIOM == 3:
        plat(S, S.u, (.44, .56), 'okno', 1.6)
        return
    for i in range(len(uu)):
        if H[i] < mini:
            continue
        with W.uklad(rama_na(c[i] - z[i] * cof, x[i], z[i])):
            modul(k, H[i], gl, typy[i % len(typy)] if typy else None, lampa if lampa and i % co == 1 else None)
