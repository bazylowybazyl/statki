"""Ciemne wnęki między pancerzami: maszynownia, okna, rury i hangary wzdłuż dowolnie wygiętej krawędzi."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from warsztat import los
from powierzchnie import Krzywa, Pow, jedn, listwa, pas, plat, podklad, rama_na, rowno


def modul(sz, H, gl, rodzaj=None, lampy=None):
    """Zawartość jednego przęsła. Układ: x wzdłuż, y w górę, z na zewnątrz, z = 0 to lico pancerza."""
    h = H - 3
    r = rodzaj or los.choices(('okna', 'rury', 'sprzet', 'zebra'), (34, 22, 26, 18))[0]
    if W.POZIOM > 1:
        W.kwadrat(-sz / 2, 0, -.8, 2.6, H, 'tytan')
        W.kwadrat(0, 0, -5, sz - 4.2, h * (.5 if r == 'rury' else .9), {'okna': 'grafit', 'rury': 'miedz', 'sprzet': 'grafit_j', 'zebra': 'stal'}[r])
        if r == 'okna':
            W.kwadrat(0, 0, -4, sz * .7, 1.4, 'okno')
        return
    W.pud(-sz / 2, 0, -gl, -.8, 2.6, H, 'tytan', .4)
    W.pud(-sz / 2, 0, -1, .3, 1.2, H * .74, 'grafit_j', .2)
    s = sz - 4.2
    if r == 'okna':
        W.pud(0, 0, -gl, -4.4, s, h, 'grafit', .6, 1.4)
        rz = max(1, int((h - 3) / 6.4))
        kol = max(2, int(s / 4.4))
        for j in range(rz):
            for k in range(kol):
                if los.random() < .74:
                    x, y, m = (k + .5) * s / kol - s / 2, (j - (rz - 1) / 2) * 6.4, 'okno' if los.random() < .82 else 'okno_c'
                    if W.POZIOM:                            # w grze szyba jest płaska: okien są tysiące
                        W.kwadrat(x, y, -4.0, 2.5, 2.0, m)
                    else:
                        W.pud(x, y, -4.6, -4.0, 2.5, 2.0, m, 0)
    elif r == 'rury':
        n = max(2, int(h / 8))
        for j in range(n):
            y = (j - (n - 1) / 2) * h / n
            q = min(3.0, h / n * .36)
            W.walec((-s / 2, y, -5.6), (s / 2, y, -5.6), q, los.choice(('miedz', 'miedz', 'stal')), 10)
            for k in (-.26, .26):
                W.walec((s * k - 1, y, -5.6), (s * k + 1, y, -5.6), q * 1.3, 'tytan', 10)
    elif r == 'sprzet':
        W.pud(0, 0, -max(gl, 6), -5, s, h, 'grafit', .7, 2)
        W.pud(s * .06, h * .12, -5.2, -2.6, s * .70, h * .5, 'grafit_j', .5, 1.4)
        W.pud(-s * .12, h * .12, -2.8, -1.8, s * .3, h * .28, 'stal', .3, .8)
        W.pud(0, -h * .34, -5.2, -4, s * .66, 1.8, 'szew', 0)
    else:
        W.pud(0, 0, -max(gl, 7.2), -6.4, s, h, 'szew', .3)
        m = max(3, int(s / 3.8))
        for k in range(m):
            W.pud((k + .5) * s / m - s / 2, 0, -6.6, -2.6, 1.5, h - 2, 'stal', .25)
    if lampy:
        for k in range(3):
            W.pud(-s / 2 + 3 + 3.4 * k, -h / 2 + 2, -2.2, -1.2, 2.0, 1.2, lampy, 0)


def ramy(Qg, Qd, uu, zewn):
    a, b = Qg(uu), Qd(uu)
    H = np.linalg.norm(a - b, axis=-1)
    y = jedn(a - b)
    t = jedn(Qg.d(uu) + Qd.d(uu))
    z = jedn(np.cross(t, y))
    ref = np.asarray(zewn, float)
    z = z * np.where((z * ref).sum(-1, keepdims=True) < 0, -1, 1)
    x = np.cross(y, z)
    return .5 * (a + b), x, y, z, H


def galeria(Qg, Qd, u0, u1, zewn=(0, 1, 0), dl=30, gl=11, cof=0.0, lampa=None, typy=None):
    """Wnęka między krzywymi Qg (góra) i Qd (dół). zewn: przybliżony kierunek na zewnątrz."""
    mid = Krzywa(.5 * (Qg(np.linspace(u0, u1, 40)) + Qd(np.linspace(u0, u1, 40))), np.linspace(u0, u1, 40))
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    # tylna ściana wnęki
    v = np.linspace(u0, u1, 60)
    cc, xx, yy, zz, HH = ramy(Qg, Qd, v, zewn)
    A = Krzywa(cc + yy * (HH / 2 + 1)[:, None] - zz * (gl + cof), v)
    B = Krzywa(cc - yy * (HH / 2 + 1)[:, None] - zz * (gl + cof), v)
    S = pas(A, B, 0, 1, (u0, u1))
    _, N, _, _ = S.ramka(np.array(.5 * (u0 + u1)), np.array(.5))
    if np.dot(N, zz[30]) < 0:
        S.znak = -1
    podklad(S, 'grafit' if W.POZIOM == 3 else 'wnetrze', 0, 60, 1)
    if W.POZIOM == 3:                                       # z tej odległości z wnęki zostaje ciemny pas z linią okien
        plat(S, S.u, (.47, .53), 'okno', 4)
        return
    for i in range(len(uu)):
        if H[i] < 9:                                        # w ostrym końcu wnęki moduł nie ma już miejsca
            continue
        with W.uklad(rama_na(c[i] - z[i] * cof, x[i], z[i])):
            t = typy[i % len(typy)] if typy else None
            modul(k, H[i], gl, t, (lampa if lampa and i % 3 == 1 else None))


def mysliwiec():
    """Sylwetka maszyny pokładowej; dziób w stronę -y."""
    W.gran([(0, -6.5), (1.3, -1), (5.2, 3.2), (5.0, 4.6), (1.2, 4.0), (-1.2, 4.0), (-5.0, 4.6), (-5.2, 3.2), (-1.3, -1)], 1.0, 2.0, 'dzialo_j', .2)
    W.gran([(0, -5.5), (1.1, -1.5), (1.0, 3.8), (-1.0, 3.8), (-1.1, -1.5)], 1.6, 3.1, 'kosc_c', .3)
    W.pud(0, -1.8, 3.0, 3.5, 1.1, 2.4, 'szklo', .1)


def hangar(Qg, Qd, u0, u1, zewn=(0, 1, 0), gl=34, dl=37):
    """Głęboka hala startowa w krawędzi: jasne stanowiska z maszynami, błękitna rama pola siłowego."""
    v = np.linspace(u0, u1, 40)
    mid = Krzywa(.5 * (Qg(v) + Qd(v)), v)
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    for i in range(len(uu)):
        h = H[i]
        with W.uklad(rama_na(c[i], x[i], z[i])):
            if W.POZIOM > 1:
                W.kwadrat(0, 0, -gl * .6, k + 1, h, 'popiel')
                W.kwadrat(0, h * .28, -gl * .5, k * .74, 2.4, 'swiatlo')
                continue
            W.pud(0, 0, -gl - 2, -gl, k + 2, h, 'popiel', 0)
            W.pud(0, -h * .04, -gl - .2, -gl + 1.0, k * .56, h * .60, 'grafit_j', .4, 2)
            for q in (-.17, 0, .17):
                W.pud(k * q, -h * .04, -gl + .9, -gl + 1.3, 1.1, h * .52, 'tytan', 0)
            for q in (-1, 1):
                W.pud(q * k * .36, -h * .04, -gl, -gl + 1.0, 1.4, h * .56, 'okno', 0)
            W.pud(-k / 2, 0, -gl, -2.4, 1.6, h, 'popiel', .3)
            W.pud(0, h / 2 - 1.4, -gl, -1.0, k + 1, 2.4, 'grafit_j', .2)
            for q in (.26, .56, .86):
                W.pud(0, h / 2 - 3.0, -gl * q - 2.2, -gl * q + 2.2, k * .74, .7, 'swiatlo', 0)
            W.pud(0, -h / 2 + 1.4, -gl, -.6, k + 1, 2.4, 'popiel', .2)
            for q in (-.20, .20):
                W.pud(k * q, -h / 2 + 2.75, -gl * .92, -3.0, .5, .35, 'okno_c', 0)
            with W.uklad(Matrix.Translation((0, -h / 2 + 2.8, -gl * .50)) @ Matrix.Rotation(math.radians(-90), 4, 'X') @ Matrix.Scale(1.75, 4)):
                mysliwiec()
    c, x, y, z, H = ramy(Qg, Qd, v, zewn)
    h = (H / 2 - 2.2)[:, None]
    for s in (1, -1):
        listwa(c + y * s * h - z * 1.6, 4.4, 3.4, 'kosc_c', z)
        listwa(c + y * s * (h - 2.5) - z * 1.0, .9, 1.2, 'rdzen', z)
    for i in (0, -1) if W.POZIOM < 2 else ():
        with W.uklad(rama_na(c[i], x[i], z[i])):
            W.pud(0, 0, -gl - 2, 1.8, 7, H[i], 'kosc_c', .6)
            W.pud(-3.7 if i else 3.7, 0, -1.2, .4, .8, H[i] - 7, 'rdzen', 0)
            W.pud(0, 0, 1.6, 2.3, 1.4, H[i] * .55, 'swiatlo', 0)
