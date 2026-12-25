"""Nastawy i narzędzia dużego okrętu: płyty dwa razy większe niż na Aquili, za to okna, włazy i światła tej samej wielkości co u niej.
Dzięki temu widać skalę: ten sam pokład, tylko jest ich kilkanaście."""
import numpy as np

import powierzchnie
import warsztat as W
from powierzchnie import Krzywa, Pow, emituj_np, listwa, pas, podklad
from warsztat import los

BL = dict(dl=(110, 230), szew=2.2, h=(2.8, 4.8), f=.9, d=3.4, krok=38, skos=.5)
_ozdoba = powierzchnie.ozdoba


def _osprzet(M, a, c, mat):
    """Osprzęt płyty jest płaski, więc na dużej wygiętej płycie musi zostać mały: większy zapadał się w nią jasną plamą."""
    _ozdoba(M, min(a, 24.0), min(c, 15.0), mat)


powierzchnie.ozdoba = _osprzet                              # tylko w tym uruchomieniu; pliki Aquili zostają bez zmian


def wycinek(S, a, b, h=0.0):
    """Pas powierzchni między v = a(u) i v = b(u), z własnym v od 0 do 1, podniesiony o h (liczba albo funkcja u, v)."""
    a, b, w = (q if callable(q) else (lambda u, *_, q=q: np.full(np.shape(u), float(q))) for q in (a, b, h))

    def f(u, v):
        p, n, _, _ = S.ramka(u, a(u) + (b(u) - a(u)) * v)
        return p + n * w(u, v)[..., None]
    return Pow(f, S.znak, S.u)


def linia(S, v, u=None, n=90, h=0.0):
    """Krzywa v = const na powierzchni (v: liczba albo funkcja u), podniesiona o h."""
    t = np.linspace(*(u or S.u), n)
    p, m, _, _ = S.ramka(t, np.broadcast_to(np.asarray(v(t) if callable(v) else v, float), t.shape))
    return Krzywa(p + m * h, t)


def _szyby():
    """W siatce do gry szyby i światła idą do osobnego obiektu: każda jedzie potem z płytą, na której leży."""
    c = W.CZESCI[-1]
    s = c.nazwa[-2:] if c.nazwa[-2:] in (' L', ' P') else ''
    nazwa = (c.nazwa[:-2] if s else c.nazwa) + ' okna' + s
    for o in reversed(W.CZESCI[-6:]):
        if o.nazwa == nazwa:
            return o
    t = W.Czesc(c.dzial, nazwa, None)
    W.CZESCI.insert(-1, t)
    return t


def kwadraty(P, X, Y, a, b, mat):
    """Wiele małych prostokątów naraz: środki P, osie X i Y (jednostkowe), wymiary a x b."""
    if not len(P):
        return
    a, b = (np.broadcast_to(np.asarray(q, float), (len(P),))[:, None] / 2 for q in (a, b))
    V = np.stack([P - X * a - Y * b, P + X * a - Y * b, P + X * a + Y * b, P - X * a + Y * b], 1).reshape(-1, 3)
    emituj_np(V, [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(len(P))], mat, False, cel=_szyby() if W.POZIOM == 1 else None)


def okna(S, u, v, dx=9.0, a=3.0, b=2.4, gest=.7, h=.3, zimne=.16, grupy=True):
    """Rzędy okien na powierzchni: u = (od, do), v = lista rzędów. Okna wzdłuż opływu co dx, tej samej wielkości co na Aquili."""
    if W.POZIOM > 1:
        return
    P_, X_, Y_ = [], [], []
    for r in v:
        t = np.linspace(*u, 240)
        q = S.p(t, np.full(240, float(r)))
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        n = int(s[-1] / dx)
        if n < 1:
            continue
        uu = np.interp((np.arange(n) + .5) * s[-1] / n, s, t)
        p, m, du, _ = S.ramka(uu, np.full(n, float(r)))
        # okna świecą grupami: całe odcinki pokładu są ciemne albo jasne
        zyje = np.array([los.random() for _ in range(n)]) < gest
        if grupy:
            fala = np.sin(np.arange(n) * dx / los.uniform(70, 130) + los.uniform(0, 6.3)) + np.sin(np.arange(n) * dx / 37 + los.uniform(0, 6.3)) * .5
            zyje &= fala > -.55
        x = du / np.linalg.norm(du, axis=-1, keepdims=True)
        P_.append((p + m * h)[zyje]); X_.append(x[zyje]); Y_.append(np.cross(m, x)[zyje])
    if not P_:
        return
    P, X, Y = map(np.concatenate, (P_, X_, Y_))
    z = np.array([los.random() for _ in range(len(P))]) < zimne
    kwadraty(P[~z], X[~z], Y[~z], a, b, 'okno')
    kwadraty(P[z], X[z], Y[z], a, b, 'okno_c')


def sciana(A, B, mat='wnetrze', znak=1, n=90, nv=1, u=None):
    """Pionowa ściana między dwiema krzywymi o wspólnym parametrze."""
    S = pas(A, B, 0, znak, u or (A.t[0], A.t[-1]))
    podklad(S, mat, 0, n, nv)
    return S


def uskok(Sg, Sd, u, znak, zloto=8.0):
    """Krawędź wyższej skorupy (jej v = 1) nad niższą (jej v = 0): ciemna ścianka z rzędem świateł, nad nią mosiężna listwa."""
    a, b = linia(Sg, 1.0, u, 120, 1.0), linia(Sd, .03, u, 120, 1.0)
    S = sciana(a, b, 'grafit', znak, 110)
    okna(S, (u[0] + .01, u[1] - .01), (.55,), 13, 4.2, 2.6, .8, .4, .75, False)
    t = np.linspace(*u, 110)
    p, n, _, _ = Sg.ramka(t, np.full(110, .992))
    listwa(p + n * 3.4, zloto, 4.2, 'zloto', n, .8)
