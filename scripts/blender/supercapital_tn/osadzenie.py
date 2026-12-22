"""Osadzanie ostrzy: nasada trzyma się od spodu poszycia, z którego ostrze wychodzi, dalej ostrze ma własną linię."""
import math

import numpy as np

from powierzchnie import Ostrze


def rzut(S, x, y, u=.9, v=.5, n=14):
    """Parametry (u, v) punktu powierzchni leżącego nad punktem (x, y) planu."""
    x, y = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
    u, v = np.full(x.shape, float(u)), np.full(x.shape, float(v))
    for _ in range(n):
        p, _, a, b = S.ramka(u, v)
        dx, dy = x - p[..., 0], y - p[..., 1]
        D = a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]
        u = u + np.clip((dx * b[..., 1] - dy * b[..., 0]) / D, -.2, .2)
        v = v + np.clip((a[..., 0] * dy - a[..., 1] * dx) / D, -.2, .2)
    return u, v


def osadz(S, par, luz, u_konca, z_dalej, prz_dalej, skret=1.0, z_max=1e9):
    """Ostrze spod powierzchni S. par: argumenty Ostrze bez z i prz. luz: odstęp grzbietu od poszycia.

    z_dalej(te, z): dalsze punkty wysokości osi, te to miejsce wyjścia spod poszycia. skret: ile przechyłu poszycia bierze nasada.
    z_max: najwyższe położenie osi w nasadzie (miejsce dla piór leżących wyżej)."""
    b = Ostrze(**par, z=[(0, 0), (1, 0)], prz=[(0, 0), (1, 0)])
    t = np.linspace(0, .7, 71)
    p = b.os(t)
    u, _ = rzut(S, p[:, 0], p[:, 1])
    te = float(t[int(np.argmax(u >= u_konca))]) if np.any(u >= u_konca) else .7
    te = max(te, .06)
    tt = np.array([0, te * .5, te])
    p = b.os(tt)
    u, v = rzut(S, p[:, 0], p[:, 1])
    q, n, _, _ = S.ramka(u, v)
    k = np.gradient(b.os(np.linspace(0, 1, 201)), axis=0)
    kat = np.interp(tt, np.linspace(0, 1, 201), np.arctan2(k[:, 1], k[:, 0]))
    bok = np.c_[-np.sin(kat), np.cos(kat)]
    h = (b.hg if n[0, 2] > 0 else b.hd)(tt) + b.ho(tt) + luz
    z = np.minimum(q[:, 2] - h / n[:, 2], z_max)
    prz = np.degrees(np.arctan((n[:, :2] * bok).sum(1) / n[:, 2])) * skret
    return Ostrze(**par, z=list(zip(tt, z)) + z_dalej(te, float(z[-1])), prz=list(zip(tt, prz)) + prz_dalej), te


def chmura(ostrza, polaci=('gw', 'gz'), nu=140, nv=9):
    """Punkty wierzchu ostrzy: do liczenia wysokości, na której kładzie się następna warstwa."""
    u, v = np.meshgrid(np.linspace(0, .97, nu), np.linspace(0, 1, nv), indexing='ij')
    return np.concatenate([b.polac(k).p(u, v).reshape(-1, 3) for b in ostrza for k in polaci])


def wierzch(P, x, y, r=9.0, dol=False):
    """Najwyższy (albo najniższy) punkt chmury w promieniu r od (x, y)."""
    d = (P[:, 0] - x) ** 2 + (P[:, 1] - y) ** 2
    w = P[d < r * r, 2]
    if not len(w):
        return float(P[np.argmin(d), 2])
    return float(w.min() if dol else w.max())
