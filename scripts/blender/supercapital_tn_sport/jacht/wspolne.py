"""Wspólne dla jachtu: skala, linie szklanego dachu i nadbudówki, powłoki o zmiennych brzegach, krzywe na powierzchniach.

Model powstaje w jednostkach roboczych (4 na jednostkę gry); skalę nakłada `sklad.zapisz`. Pokład ma 13,2, człowiek 7,2."""

import numpy as np

import linie as L
from powierzchnie import _obwod, _siatka, emituj_np, jedn, liczba, listwa, loft, stale

SKALA = .25
PK = 13.2                                   # wysokość pokładu
S = L.KABINA
R0 = -196.0                                 # gródź między hotelem a reaktorem

# podłogi: tarasy promenady (od dziobu) i piętra hotelu
TARASY = [(640.0, 774.0, -7.5), (508.0, 640.0, 5.7), (372.0, 508.0, 18.9), (236.0, 372.0, 32.1), (128.0, 236.0, 45.3)]
PIETRA = [58.5, 71.7, 91.0, 104.2, 121.6, 134.8]


# ------------------------------------------------------------------ linie na nadbudówce
def v_na(zf):
    """v(x), w którym powierzchnia nadbudówki ma wysokość zf(x); 1, gdy szczyt leży niżej."""
    k = np.linspace(0, 1, 161)
    zf = stale(zf)

    def f(x):
        x = np.asarray(x, float)
        p = S.p(x[..., None], np.broadcast_to(k, x.shape + (161,)))[..., 2]
        c = np.broadcast_to(np.asarray(zf(x), float), x.shape)
        q = np.array([np.interp(zz, r, k) for zz, r in zip(c.ravel(), p.reshape(-1, 161))])
        return q.reshape(x.shape)
    return f


def _tabela(f, x0, x1, n=500):
    """Funkcja x policzona raz na gęstej siatce."""
    x = np.linspace(x0, x1, n)
    y = f(x)
    return lambda q: np.interp(np.asarray(q, float), x, y)


def z_maski(x, y):
    x, y = np.broadcast_arrays(np.asarray(x, float), np.abs(np.asarray(y, float)))
    return L.S_MASKA.p(x, np.clip(y / L.BARK(x)[..., 1], 0, 1))[..., 2]


def _stopa(x):
    """v, w którym szkło wychodzi 2,6 nad maskę."""
    v = np.linspace(0, 1, 201)
    w = []
    for q in np.atleast_1d(x):
        p = S.p(np.full(201, float(q)), v)
        d = p[:, 2] - z_maski(p[:, 0], p[:, 1]) - 2.6
        i = np.flatnonzero(d > 0)
        if not len(i):
            w.append(1.0)
        elif i[0] == 0:
            w.append(0.0)
        else:
            j = i[0]
            w.append(v[j - 1] + (v[j] - v[j - 1]) * -d[j - 1] / (d[j] - d[j - 1]))
    return np.array(w)


V_STOPY = _tabela(_stopa, -520, 792, 900)
# białe wstęgi: (dolna, górna krawędź) jako wysokość z(x); przy osi wąskie, na bokach szersze, ku rufie lekko się wznoszą
Z_A = (liczba([(-196, 90.0), (-60, 87.4), (60, 85.9), (150, 85.4), (200, 85.8), (232, 86.4), (300, 88)]),
       liczba([(-196, 98.6), (-60, 95.8), (60, 93.6), (130, 91.8), (180, 89.9), (206, 89.1), (300, 88)]))
Z_B = (liczba([(-196, 120.4), (-60, 117.8), (40, 115.8), (84, 114.9), (200, 113)]),
       liczba([(-196, 128.6), (-60, 125.6), (20, 123.2), (62, 122.2), (200, 121)]))
Z_DACH = liczba([(-196, 143.0), (-100, 144.4), (-30, 145.8), (-8, 146.8), (100, 149)])


def czolo(zf):
    """x, w którym linia zf dochodzi do osi."""
    zf = stale(zf)
    x = np.linspace(R0, 790, 4000)
    a = float(x[np.where(L.K_SZCZYT(x) - zf(x) > 0)[0][-1]])
    b = a + .3
    for _ in range(30):
        m = np.array(.5 * (a + b))
        a, b = (float(m), b) if L.K_SZCZYT(m) > zf(m) else (a, float(m))
    return a


def kontur(zf, n=160, x0=R0):
    """Połówka obrysu nadbudówki na linii wysokości zf(x): (x, v) od x0 po oś, równo wzdłuż łuku."""
    zf = stale(zf)
    xf = czolo(zf)
    xs = np.linspace(x0, xf - 26, 260)
    vs = v_na(zf)(xs)
    vv = np.linspace(vs[-1], 1, 160)[1:]
    a, b = np.full(len(vv), xf - 27.0), np.full(len(vv), xf + .3)
    for _ in range(36):
        m = .5 * (a + b)
        g = S.p(m, vv)[..., 2] > zf(m)
        a, b = np.where(g, m, a), np.where(g, b, m)
    x, v = np.r_[xs, a], np.r_[vs, vv]
    P = S.p(x, v)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    q = np.linspace(0, d[-1], n + 1)
    return np.interp(q, d, x), np.interp(q, d, v)


def _linia(zf):
    x, v = kontur(zf, 1600)
    x = np.maximum.accumulate(x)
    return lambda q: np.interp(np.asarray(q, float), x, v)


V_A, V_B, V_DACH = tuple(map(_linia, Z_A)), tuple(map(_linia, Z_B)), _linia(Z_DACH)
X_A, X_B, X_D = tuple(map(czolo, Z_A)), tuple(map(czolo, Z_B)), czolo(Z_DACH)


class Obwod:
    """Pas nadbudówki między liniami wysokości zb i zt, dookoła czoła: t = 0 lewa rufa, .5 oś, 1 prawa rufa; k = 0 dół, 1 góra."""

    def __init__(self, zb, zt, x0=R0, n=240):
        self.b, self.g = kontur(zb, n, x0), kontur(zt, n, x0)
        self.q = np.linspace(0, 1, n + 1)
        self.L = 2 * float(drogi(S.p(*self.b))[-1])

    def pkt(self, t, k, h=0.0):
        t, k = np.broadcast_arrays(np.asarray(t, float), np.asarray(k, float))
        q = 1 - np.abs(2 * t - 1)
        f = lambda i: np.interp(q, self.q, self.b[i]) * (1 - k) + np.interp(q, self.q, self.g[i]) * k
        P, N, _, _ = S.ramka(f(0), f(1))
        m = np.stack([0 * t + 1, np.where(t > .5, -1.0, 1.0), 0 * t + 1], -1)
        N = N * m
        return P * m + N * np.asarray(h, float)[..., None], N

    def tasma(self, t0, t1, profil, mat, n=None):
        """Zamknięty pas o przekroju `profil` [(k, h)…] od t0 do t1."""
        n = n or max(6, int((t1 - t0) * 300))
        T, K = np.meshgrid(np.linspace(t0, t1, n + 1), [p[0] for p in profil], indexing='ij')
        loft(self.pkt(T, K, np.array([p[1] for p in profil])[None, :] + 0 * T)[0], mat)

    def szczebel(self, t, k0, k1, w, h, mat, dh=0.0, faza=.15, n=12):
        """Listwa w poprzek pasa w miejscu t."""
        P, N = self.pkt(np.full(n, float(t)), np.linspace(k0, k1, n))
        listwa(P, w, h, mat, N, faza, dh)

    def kreska(self, t0, t1, k, w, h, mat, dh=0.0, faza=.15, n=None):
        n = n or max(12, int((t1 - t0) * 300))
        P, N = self.pkt(np.linspace(t0, t1, n), np.full(n, float(k)))
        listwa(P, w, h, mat, N, faza, dh)


def polowa(x, z):
    """Połówka szerokości nadbudówki na wysokości z (0 poza bryłą)."""
    x = np.atleast_1d(np.asarray(x, float))
    k = np.linspace(0, 1, 161)
    p = S.p(x[:, None], np.broadcast_to(k, (len(x), 161)))
    return np.array([0.0 if z >= r[-1, 2] else float(np.interp(z, r[:, 2], r[:, 1])) for r in p])


# ------------------------------------------------------------------ powłoki
def skorupa(P_, u0, u1, vA, vB, mat, h=0.0, gr=1.0, nu=160, nv=10, u=None, gladko=True):
    """Zamknięta skorupa na powierzchni P_ między liniami vA(u) i vB(u); lico na wysokości h, grubość gr do środka."""
    u = np.linspace(u0, u1, nu + 1) if u is None else np.asarray(u, float)
    nu = len(u) - 1
    a, b = (np.broadcast_to(stale(q)(u), u.shape).astype(float) for q in (vA, vB))
    t = np.linspace(0, 1, nv + 1)
    U = np.repeat(u[:, None], nv + 1, 1)
    V = a[:, None] + (b - a)[:, None] * t
    P, N, _, _ = P_.ramka(U, V)
    F = _siatka(nu + 1, nv + 1, P_.znak)
    n = (nu + 1) * (nv + 1)
    o = _obwod(nu + 1, nv + 1)
    B = [((i, j, n + j, n + i) if P_.znak < 0 else (j, i, n + i, n + j)) for i, j in zip(o, o[1:] + o[:1])]
    emituj_np(np.concatenate([(P + N * h).reshape(-1, 3), (P + N * (h - gr)).reshape(-1, 3)]), F + [tuple(n + i for i in reversed(s)) for s in F] + B, mat, gladko)


def gesto(x0, x1, n, k=2.0):
    """Podział od x0 do x1 zagęszczony przy x1 (czoło wstęgi na osi)."""
    return x1 - (x1 - x0) * np.linspace(1, 0, n + 1) ** k


def kreska(P_, u, v, w, h, mat, faza=.3, dh=0.0):
    """Listwa wzdłuż łamanej (u, v) na powierzchni."""
    P, N, _, _ = P_.ramka(np.asarray(u, float), np.asarray(v, float))
    listwa(P, w, h, mat, N, faza, dh)


def tasma(A, B, g0, g1, mat, gladko=True):
    """Pozioma płyta między krzywymi A i B (tablice n x 3), od g0 do g1 w pionie względem ich wysokości."""
    A, B = np.asarray(A, float), np.asarray(B, float)
    d, g = np.array([0, 0, g0]), np.array([0, 0, g1])
    loft(np.stack([A + d, B + d, B + g, A + g], 1), mat, gladko)


def sciana(P, z0, z1, gr, mat, gladko=True):
    """Pionowa ściana wzdłuż łamanej P (n x 2 albo n x 3): od z0 do z1 (liczby albo tablice), grubość gr w lewo od kierunku."""
    P = np.asarray(P, float)[:, :2]
    T = jedn(np.gradient(P, axis=0))
    N = np.c_[-T[:, 1], T[:, 0]] * gr
    n = len(P)
    z0, z1 = np.broadcast_to(z0, (n,)), np.broadcast_to(z1, (n,))
    loft(np.stack([np.c_[P, z0], np.c_[P + N, z0], np.c_[P + N, z1], np.c_[P, z1]], 1), mat, gladko)


def drogi(P):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.asarray(P, float), axis=0), axis=1))]


def po_drodze(P, s):
    """Punkty i styczne łamanej P w odległościach s."""
    P = np.asarray(P, float)
    d = drogi(P)
    s = np.atleast_1d(np.asarray(s, float))
    Q = np.stack([np.interp(s, d, P[:, i]) for i in range(P.shape[1])], 1)
    e = max(d[-1] * 1e-3, 1e-3)
    T = np.stack([np.interp(np.minimum(s + e, d[-1]), d, P[:, i]) - np.interp(np.maximum(s - e, 0), d, P[:, i]) for i in range(P.shape[1])], 1)
    return Q, jedn(T)


# ------------------------------------------------------------------ rynny galerii na grzbietach: zakres i krawędzie
GAL_BL = (22.0, 632.0)                      # x galerii na błotniku
GAL_B = (.070, .930)                        # u galerii na biodrze
GAL_P = (.055, .935)                        # t szklanego mostu na przyporze
V_MOST = (.27, .73)


# ------------------------------------------------------------------ wolna wysokość pod szklanym dachem
_XD = np.linspace(100, 790, 139)
_VD = np.linspace(0, 1, 61)
_PD = S.p(np.repeat(_XD[:, None], 61, 1), np.repeat(_VD[None], 139, 0))


def sufit(x, y, r=0.0):
    """Najniższa wysokość szkła w promieniu r od punktu (x, y)."""
    w = 1e9
    for dx in (-r, 0, r):
        i = int(np.clip(round((x + dx - 100) / 5), 0, 138))
        yy, zz = _PD[i, ::-1, 1], _PD[i, ::-1, 2]
        w = min(w, float(np.interp(abs(y) + r, yy, zz)) if abs(y) + r < yy[-1] else -1e3)
    return w


# ------------------------------------------------------------------ przeszklone burty: końce fasad (linie podziału progów)
from powloki import _linie_blotnika
FAS_BL = (_linie_blotnika()[1][1], _linie_blotnika()[1][4])
FAS_B = (.155, .955)
