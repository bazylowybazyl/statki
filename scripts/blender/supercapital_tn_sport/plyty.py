"""Poszycie wygiętych powierzchni: duże pola z szerokimi liniami podziału, w środku spokojne, cienkie szwy.

Powierzchnia S(u, v) jak w `powierzchnie`. Wszystkie odstępy, fazy i wysokości są w j., niezależnie od parametrów.
"""
import math
import random

import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt

import warsztat as W
from powierzchnie import _obwod, _siatka, emituj_np, jedn, stale
from warsztat import los

GRUBY, CIENKI = 2.3, .75          # szerokość linii podziału i zwykłego szwu


def _dl(P, os):
    return np.linalg.norm(np.diff(P, axis=os), axis=-1).sum(os)


def plat(S, uL, uR, vA, vB, h=1.8, mat='kosc', szwy=(.4, .4, .4, .4), f=.5, d=1.6, krok=15.0, gladko=True):
    """Płyta między uL(v)..uR(v) i vA(u)..vB(u), zamknięta bryła. szwy: cofnięcie krawędzi (uL, uR, vA, vB) w j.

    f: faza (liczba albo cztery). Odstęp jest stały na całej długości krawędzi, także w płytach zbiegających się w klin."""
    uL, uR, vA, vB = map(stale, (uL, uR, vA, vB))
    f = np.broadcast_to(np.asarray(f, float), (4,)).copy()
    f = np.minimum(f, h * .85)
    k = np.linspace(0, 1, 9)

    def uv(s, t):
        # uL i uR zależą od v; v liczone w środku u (granice rzędów są łagodne)
        um = .5 * (uL(t) + uR(t))
        vm = vA(um) + (vB(um) - vA(um)) * t
        a, b = uL(vm), uR(vm)
        u = a + (b - a) * s
        q, w = vA(u), vB(u)
        return u, q + (w - q) * t
    A, B = np.meshgrid(k, k, indexing='ij')
    P = S.p(*uv(A, B))
    Lu, Lv = _dl(P, 0), _dl(P, 1)          # długość wzdłuż dla t, w poprzek dla s
    if Lu.max() < 2 * (szwy[0] + szwy[1]) + 1 or Lv.max() < 2 * (szwy[2] + szwy[3]) + 1:
        return None
    nu = max(1, math.ceil(Lu.max() / krok))
    nv = max(1, math.ceil(Lv.max() / krok))

    def podzial(n, L, g0, g1, f0, f1):
        """Podział krawędzi długości L (tablica) na punkty: szew, faza, wnętrze, faza, szew."""
        z = np.minimum(1.0, .86 * L / max(g0 + g1 + f0 + f1, 1e-6))
        a, b = g0 * z / L, 1 - g1 * z / L
        c, e = a + f0 * z / L, b - f1 * z / L
        q = np.linspace(0, 1, n + 1)[:, None]
        return np.concatenate([a[None], c + (e - c) * q, b[None]], 0)
    t_ = np.r_[0, np.linspace(0, 1, nv + 1), 1]
    s_ = np.r_[0, np.linspace(0, 1, nu + 1), 1]
    Lut = np.maximum(np.interp(t_, k, Lu), 1e-3)
    Lvs = np.maximum(np.interp(s_, k, Lv), 1e-3)
    Sg = podzial(nu, Lut, szwy[0], szwy[1], f[0], f[1])
    Tg = podzial(nv, Lvs, szwy[2], szwy[3], f[2], f[3]).T
    hs = np.r_[h - f[0], np.full(nu + 1, h), h - f[1]]
    ht = np.r_[h - f[2], np.full(nv + 1, h), h - f[3]]
    H = np.minimum.outer(hs, ht)
    P, N, _, _ = S.ramka(*uv(Sg, Tg))
    ni, nj = len(hs), len(ht)
    G = (P + N * H[..., None]).reshape(-1, 3)
    o = _obwod(ni, nj)
    dol = P.reshape(-1, 3)[o] - N.reshape(-1, 3)[o] * d
    n, m = ni * nj, len(o)
    F = _siatka(ni, nj, S.znak)
    for i in range(m):
        j = (i + 1) % m
        F.append((o[j], o[i], n + i, n + j) if S.znak > 0 else (o[i], o[j], n + j, n + i))
    F.append(tuple(n + i for i in (range(m - 1, -1, -1) if S.znak > 0 else range(m))))
    emituj_np(np.concatenate([G, dol]), F, mat, gladko)
    return float(Lu.max()), float(Lv.max()), G.reshape(ni, nj, 3), N


def linia(c):
    """Linia podziału jako funkcja v: liczba, (u w v = 0, u w v = 1) albo lista [(v, u), …]."""
    if callable(c):
        return c
    if isinstance(c, (int, float)):
        return stale(c)
    if isinstance(c, tuple):
        a, b = c
        return lambda v: a + (b - a) * np.asarray(v, float)
    x, y = [q[0] for q in c], [q[1] for q in c]
    return lambda v: np.interp(np.asarray(v, float), x, y)


def dlug(S, u0, u1, v, n=24):
    u = np.linspace(u0, u1, n)
    return float(np.linalg.norm(np.diff(S.p(u, np.full(n, float(v))), axis=0), axis=1).sum())


def poszyj(S, ciecia, rzedy=(0, 1), cel=95.0, h=1.9, mat='kosc', gr=GRUBY, ci=CIENKI, brzegi=(0, 0, 0, 0), f=.5, fg=.9,
           odcienie=True, pusty=None, barwy=None, przesuniecie=.5, rozrzut=.16, dp=4.0, pod='szew', npod=(140, 10), wys=.35, d=1.6, sam=None,
           rysy=0.0, bez_rys=(), krok=15.0):
    """Poszycie powierzchni: pola między liniami `ciecia` (szeroka szczelina), w polu rzędy i płyty z cienkim szwem.

    ciecia: linie podziału (patrz `linia`), od najmniejszego u. rzedy: granice v (liczby albo funkcje u) — wspólne
    albo słownik {nr pola: granice, None: domyślne}; wpis (v, True) oznacza szeroką linię. brzegi: cofnięcie na krawędziach
    powierzchni (u0, u1, v0, v1). krok: oczko siatki płyt (mniejsze tam, gdzie płyty przenikają się pod małym kątem). rysy: część płyt z cienkim rysunkiem (patrz `rysuj`), bez_rys: pola albo (pole, rząd) bez niego. barwy: {(pole, rząd): materiał} albo {pole: materiał}. pusty(pole, rząd, nr) -> True: bez płyty.
    Zwraca listę płyt: (pole, rząd, nr, u środka, v środka, długość, szerokość, wysokość lica)."""
    ln = [linia(c) for c in ciecia]
    if pod:
        # podkład: zamknięta skorupa pod płytami, widoczna w szwach
        from powierzchnie import podklad
        u0, u1 = float(min(ln[0](0.), ln[0](1.))), float(max(ln[-1](0.), ln[-1](1.)))
        podklad(S, pod, -1.3, npod[0], npod[1], (max(u0, S.u[0]), min(u1, S.u[1])), gr=dp)
    wyn = []
    for p in range(len(ln) - 1):
        L, R = ln[p], ln[p + 1]
        rz = rzedy.get(p, rzedy.get(None, (0, 1))) if isinstance(rzedy, dict) else rzedy
        rz = [(r if isinstance(r, tuple) else (r, False)) for r in rz]
        hp = h + los.uniform(-wys, wys) * .5
        ton = W.odcien(mat) if odcienie else mat
        for r in range(len(rz) - 1):
            a, b = stale(rz[r][0]), stale(rz[r + 1][0])
            um = .5 * (float(L(.5)) + float(R(.5)))
            vm = .5 * (float(a(np.array(um))) + float(b(np.array(um))))
            D = dlug(S, float(L(vm)), float(R(vm)), vm)
            n = max(1, round(D / (cel * los.uniform(.85, 1.2))))
            g = [0.0]
            for i in range(1, n):
                g.append((i + (przesuniecie - .5 if r % 2 else 0) + los.uniform(-rozrzut, rozrzut)) / n)
            g.append(1.0)
            sA = (brzegi[2] if r == 0 else (gr if rz[r][1] else ci) / 2)
            sB = (brzegi[3] if r == len(rz) - 2 else (gr if rz[r + 1][1] else ci) / 2)
            fA = f if r and not rz[r][1] else fg
            fB = f if r < len(rz) - 2 and not rz[r + 1][1] else fg
            for i in range(n):
                if pusty and pusty(p, r, i):
                    continue
                if sam and (p, r) not in sam:
                    continue
                uL = lambda v, q=g[i]: L(v) + (R(v) - L(v)) * q
                uR = lambda v, q=g[i + 1]: L(v) + (R(v) - L(v)) * q
                sL = (brzegi[0] if p == 0 else gr / 2) if i == 0 else ci / 2
                sR = (brzegi[1] if p == len(ln) - 2 else gr / 2) if i == n - 1 else ci / 2
                m = ton
                if odcienie and los.random() < .10:
                    m = W.odcien(mat)
                if barwy:
                    m = barwy.get((p, r, i), barwy.get((p, r), barwy.get(p, m)))
                w = plat(S, uL, uR, a, b, hp, m, (sL, sR, sA, sB), (fg if i == 0 else f, fg if i == n - 1 else f, fA, fB), d, krok)
                if w:
                    q = .5 * (g[i] + g[i + 1])
                    uc = float(L(vm)) + (float(R(vm)) - float(L(vm))) * q
                    wyn.append((p, r, i, uc, vm, w[0], w[1], hp))
                    if rysy and p not in bez_rys and (p, r) not in bez_rys:
                        _rysy_plyty(w, f'{W.CZESCI[-1].nazwa[:-2]} {p} {r} {i}', rysy)
    return wyn


# ---------------------------------------------------------------- cienki rysunek drugiego rzędu na dużych płytach
RYSY = []


def _rysy_plyty(plyta, klucz, moc):
    """Podłużna linia z uskokiem pod 45° i odchodzące od niej poprzeczne. Losowanie własne, więc układ płyt się nie zmienia.

    Punkty liczone na siatce płyty (przecięcia z jej krawędziami), więc linia leży dokładnie na licu także przy małym promieniu."""
    q = random.Random(klucz)
    Lu, Lv, G, N = plyta
    if Lu < 44 or Lv < 14 or q.random() > moc:
        return
    zn = 1 if q.random() < .5 else -1
    us = zn * min(.24, q.uniform(4.5, 9) / Lv)
    g = .5 - us / 2 + q.uniform(-.15, .15)
    sk = q.uniform(.26, .68)
    ds = abs(us) * Lv / Lu
    gl = [(0, g), (sk, g), (sk + ds, g + us)]
    do = 1.0
    if q.random() < .72:
        gl.append((1, g + us))
    else:                                   # naroże: linia skręca do krawędzi
        gl.append((sk + ds, 1 if zn > 0 else 0))
        do = sk
    lin = [(gl, .52)]
    n = 1 if Lu < 95 else 2 if Lu < 175 else 3
    for i in range(n):
        s = do * (i + q.uniform(.22, .78)) / n
        if abs(s - sk - ds / 2) < ds + 5 / Lu:
            continue
        lin.append(([(s, g if s < sk else g + us), (s, 1 if (i + (zn > 0)) % 2 else 0)], .44))
    ni, nj = G.shape[:2]
    for pkt, w in lin:
        ij = [(1 + s * (ni - 3), 1 + t * (nj - 3)) for s, t in pkt]
        ciag, wezly = [], [0]
        for (a, b), (c, d) in zip(ij, ij[1:]):
            # przecięcia z oczkami siatki i z obiema przekątnymi oczek: między nimi lico jest płaskie przy każdym podziale na trójkąty
            k = {0.0, 1.0}
            for x0, x1 in ((a, c), (b, d), (a - b, c - d), (a + b, c + d)):
                if abs(x1 - x0) > 1e-9:
                    k.update((m - x0) / (x1 - x0) for m in range(math.ceil(min(x0, x1)), math.floor(max(x0, x1)) + 1))
            k = [0.0] + sorted(t for t in k if 1e-3 < t < .999) + [1.0]
            ciag += [(a + (c - a) * t, b + (d - b) * t) for t in k[0 if not ciag else 1:]]
            wezly.append(len(ciag) - 1)
        P, M = _na_licu(G, N, np.array(ciag))
        zost = _uprosc(P, wezly)
        RYSY.append((P[zost], M[zost], w))


def _na_licu(G, N, q):
    """Punkty lica w współrzędnych siatki; z dwóch możliwych podziałów oczka na trójkąty bierze wyższy."""
    I, J = q.T
    i0, j0 = np.clip(I.astype(int), 0, G.shape[0] - 2), np.clip(J.astype(int), 0, G.shape[1] - 2)
    s, t = (I - i0)[:, None], (J - j0)[:, None]
    A, B, C, D = G[i0, j0], G[i0 + 1, j0], G[i0, j0 + 1], G[i0 + 1, j0 + 1]
    n = jedn(N[i0, j0] * (1 - s) * (1 - t) + N[i0 + 1, j0] * s * (1 - t) + N[i0, j0 + 1] * (1 - s) * t + N[i0 + 1, j0 + 1] * s * t)
    p = np.where(s > t, A + s * (B - A) + t * (D - B), A + t * (C - A) + s * (D - C))
    r = np.where(s + t < 1, A + s * (B - A) + t * (C - A), D + (1 - s) * (C - D) + (1 - t) * (B - D))
    return np.where(((p - r) * n).sum(-1, keepdims=True) > 0, p, r), n


def _uprosc(P, wezly, tol=.03):
    """Indeksy punktów łamanej po odrzuceniu tych, które leżą na prostej (tolerancja w j.); naroża zostają."""
    zost = set(wezly)
    stos = list(zip(wezly, wezly[1:]))
    while stos:
        a, b = stos.pop()
        if b - a < 2:
            continue
        d = jedn(P[b] - P[a])
        q = P[a + 1:b] - P[a]
        o = np.linalg.norm(q - (q @ d)[:, None] * d, axis=1)
        i = int(o.argmax())
        if o[i] > tol:
            i += a + 1
            zost.add(i)
            stos += [(a, i), (i, b)]
    return sorted(zost)


def rysuj(nazwa, mat='popiel_c'):
    """Zebrane linie jako osobny obiekt detalu: płaskie zamknięte listewki 0,08 j. nad licem."""
    from powierzchnie import loft, ramy_krzywej
    W.nowa('detal', nazwa)
    for P, N, w in RYSY:
        _, B, G = ramy_krzywej(P, N)
        loft(np.stack([P - B * w / 2 - G * .4, P + B * w / 2 - G * .4, P + B * w / 2 + G * .08, P - B * w / 2 + G * .08], 1), mat, False)
    RYSY.clear()


# ---------------------------------------------------------------- nakładki o dowolnym obrysie na wygiętej powierzchni
class Miejsce:
    """Układ na powierzchni: a wzdłuż opływu (ku rosnącemu x, gdy ku=1), b w poprzek; współrzędne w j."""

    def __init__(self, S, u, v, kat=0.0, ku=1):
        self.S, self.u, self.v = S, u, v
        P, N, su, sv = S.ramka(np.array(float(u)), np.array(float(v)))
        e1 = jedn(su) * ku
        e2 = np.cross(N, e1)
        c, s = math.cos(kat), math.sin(kat)
        e1, e2 = e1 * c + e2 * s, e2 * c - e1 * s
        J = np.array([[su @ e1, sv @ e1], [su @ e2, sv @ e2]])
        self.J = np.linalg.inv(J)
        self.P, self.N, self.e1, self.e2 = P, N, e1, e2

    def uv(self, a, b):
        a, b = np.asarray(a, float), np.asarray(b, float)
        return self.u + self.J[0, 0] * a + self.J[0, 1] * b, self.v + self.J[1, 0] * a + self.J[1, 1] * b

    _g = None

    def _pn(self, a, b, k=5.0):
        """Punkt i normalna z siatki co 5 j. policzonej raz na miejsce (dokładność ~0,03 j.)."""
        a, b = np.broadcast_arrays(np.asarray(a, float), np.asarray(b, float))
        r = max(float(np.abs(a).max()), float(np.abs(b).max()), 1.0) if a.size else 1.0
        if self._g is None or r > self._g[0] * k:
            n = math.ceil(max(r * 1.15, 25) / k)
            g = np.arange(-n, n + 1) * k
            P, N, _, _ = self.S.ramka(*self.uv(*np.meshgrid(g, g, indexing='ij')))
            self._g = (n, P, N)
        n, P, N = self._g
        i, j = (np.clip(np.floor(q / k).astype(int) + n, 0, 2 * n - 1) for q in (a, b))
        s, t = (a / k + n - i)[..., None], (b / k + n - j)[..., None]
        w = [G[i, j] * (1 - s) * (1 - t) + G[i + 1, j] * s * (1 - t) + G[i, j + 1] * (1 - s) * t + G[i + 1, j + 1] * s * t for G in (P, N)]
        return w[0], jedn(w[1])

    def pkt(self, a, b, h=0.0):
        P, N = self._pn(a, b)
        return P + N * (np.asarray(h, float)[..., None] if np.ndim(h) else h)

    def macierz(self, a=0.0, b=0.0, h=0.0, kat=0.0):
        """Płaski układ styczny w punkcie (a, b); oś x wzdłuż a."""
        P, N = self._pn(a, b)
        x = self.e1 - N * (self.e1 @ N)
        x /= np.linalg.norm(x)
        y = np.cross(N, x)
        P = P + N * h
        M = Matrix(((x[0], y[0], N[0], P[0]), (x[1], y[1], N[1], P[1]), (x[2], y[2], N[2], P[2]), (0, 0, 0, 1)))
        return M @ Matrix.Rotation(kat, 4, 'Z') if kat else M


def _gesto(p, krok):
    q = []
    for a, b in zip(p, p[1:] + p[:1]):
        n = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / krok))
        q += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    return q


def nakladka(m, p, h0, h1, mat, f=.45, krok=9.0, gladko=True, zw=0.0):
    """Graniastosłup o obrysie p (lista (a, b)) ułożony na powierzchni w miejscu m. Obrys może być wklęsły."""
    p = [tuple(map(float, q)) for q in p]
    if W.pole(p) < 0:
        p = p[::-1]
    f = min(f, (h1 - h0) * .6)
    # odsunięcie wierzchołków liczone na narożach, potem zagęszczenie krawędzi — bok i wierzch mają te same punkty
    g = W.odsun_ostroznie(p, f + zw) if f + zw > 0 else p
    ile = [max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / krok)) for a, b in zip(p, p[1:] + p[:1])]

    def gest(w):
        return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for (a, b), n in zip(zip(w, w[1:] + w[:1]), ile) for i in range(n)]
    P, G = np.array(gest(p)), np.array(gest(g))
    n = len(P)
    x0, x1, y0, y1 = W.rozmiar(g)
    srod = []
    if x1 - x0 > krok * 1.4 or y1 - y0 > krok * 1.4:
        for x in np.arange(x0 + krok * .6, x1, krok):
            for y in np.arange(y0 + krok * .6, y1, krok):
                srod.append((x, y))
    if srod:
        ot = [tuple(q) for q in G]
        srod = [q for q in srod if _w_srodku(ot, q, krok * .35)]
    vv = [Vector((q[0], q[1])) for q in np.r_[G, np.array(srod)] ] if srod else [Vector((q[0], q[1])) for q in G]
    out = delaunay_2d_cdt(vv, [], [list(range(n))], 1, 1e-5)
    verts, faces, orig = out[0], out[2], out[3]
    T = np.array([(q.x, q.y) for q in verts])
    gdzie = {}
    for i, o in enumerate(orig):
        for k in o:
            if k < n:
                gdzie[k] = i
    if len(gdzie) < n:              # nakładające się punkty — prosty wielokąt
        T, faces, gdzie = G, [tuple(range(n))], {i: i for i in range(n)}
    top = m.pkt(T[:, 0], T[:, 1], h1)
    bok = m.pkt(P[:, 0], P[:, 1], h1 - f)
    dol = m.pkt(P[:, 0], P[:, 1], h0)
    nt = len(T)
    F = []
    for s in faces:
        s = list(s)
        if W.pole([tuple(T[i]) for i in s]) < 0:
            s.reverse()
        F.append(tuple(s))
    for i in range(n):
        j = (i + 1) % n
        F.append((nt + i, nt + j, gdzie[j], gdzie[i]))
        F.append((nt + n + i, nt + n + j, nt + j, nt + i))
    F.append(tuple(nt + n + i for i in range(n - 1, -1, -1)))
    emituj_np(np.concatenate([top, bok, dol]), F, mat, gladko)


def _w_srodku(p, q, zapas):
    x, y = q
    w = False
    dmin = 1e9
    for a, b in zip(p, p[1:] + p[:1]):
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            w = not w
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / max(dx * dx + dy * dy, 1e-9)))
        dmin = min(dmin, math.hypot(x - a[0] - t * dx, y - a[1] - t * dy))
    return w and dmin > zapas


def sciety(a, b, c, skos=0.0):
    """Prostokąt a x b ze ściętymi narożami c, pochylony o `skos` (a przesuwa się z b)."""
    p = W.prostokat(0, 0, a, b, c)
    return [(x + skos * y, y) for x, y in p]


def wzdluz(S, u0, u1, v, n=40):
    """Punkty i normalne linii v(u) na powierzchni."""
    u = np.linspace(u0, u1, n)
    P, N, _, _ = S.ramka(u, np.broadcast_to(stale(v)(u), u.shape))
    return P, N


def listwa_na(S, u0, u1, v, w, h, mat, dh=0.0, n=60, faza=.3):
    from powierzchnie import listwa
    P, N = wzdluz(S, u0, u1, v, n)
    listwa(P, w, h, mat, N, faza, dh)


# ---------------------------------------------------------------- osprzęt płyt (układ styczny: x wzdłuż, y w poprzek, z na zewnątrz)
def wlaz(m, a, b, mat='kosc', kat=0.0, skos=0.0):
    """Właz: rama, pokrywa ze ściętymi narożami, dwa zamki, uchwyt."""
    c = min(a, b) * .18
    nakladka(m, sciety(a, b, c, skos), -.4, .9, 'tytan', .3)
    nakladka(m, sciety(a - 2.4, b - 2.4, c * .85, skos), .3, 1.9, mat, .5)
    for s in (-1, 1):
        with W.uklad(m.macierz(s * a * .27 + skos * b * .5, b * .5 - .4, .4)):
            W.pud(0, 0, 0, 2.1, a * .13, 2.0, 'stal', .2)
    with W.uklad(m.macierz(-skos * b * .27, -b * .27, 1.8)):
        W.pud(0, 0, 0, .7, a * .3, 1.0, 'grafit', .1)


def zaluzja(m, a, b, n=None, mat='popiel', skos=0.0, wzdl=False):
    """Kratka chłodnicy: rama, ciemne dno i pochylone pióra (poprzeczne albo wzdłużne)."""
    nakladka(m, sciety(a, b, min(a, b) * .16, skos), -.4, 1.2, mat, .4)
    nakladka(m, sciety(a - 3.2, b - 3.2, min(a, b) * .12, skos), 1.0, 1.35, 'szew', 0)
    A, B = (b, a) if wzdl else (a, b)
    n = n or max(3, int((A - 4) / 3.6))
    d = (A - 4.4) / n
    for i in range(n):
        s = d * (i - (n - 1) / 2)
        l = B - 4.6
        if wzdl:
            p = [(-l / 2 + skos * s, s - d * .27), (l / 2 + skos * s, s - d * .27), (l / 2 + skos * s, s + d * .27), (-l / 2 + skos * s, s + d * .27)]
        else:
            p = [(s - d * .27 - skos * l / 2, -l / 2), (s + d * .27 - skos * l / 2, -l / 2), (s + d * .27 + skos * l / 2, l / 2), (s - d * .27 + skos * l / 2, l / 2)]
        nakladka(m, p, 1.2, 2.5, 'stal', .25)


def lampki(m, n, mat='swiatlo', odstep=3.6, a=0.0, b=0.0, dx=2.0, dy=1.1):
    with W.uklad(m.macierz(a, b, 0)):
        W.pud(0, 0, -.4, .7, n * odstep + 1.4, dy + 1.6, 'grafit', .2, .5)
        for i in range(n):
            W.pud((i - (n - 1) / 2) * odstep, 0, .5, 1.05, dx, dy, mat, 0)


def rowek(m, p0, p1, w=.7):
    """Cienka ciemna linia malowana/wycięta między punktami układu."""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    l = math.hypot(dx, dy) or 1
    nx, ny = -dy / l * w / 2, dx / l * w / 2
    nakladka(m, [(p0[0] - nx, p0[1] - ny), (p1[0] - nx, p1[1] - ny), (p1[0] + nx, p1[1] + ny), (p0[0] + nx, p0[1] + ny)], -.5, .12, 'szew', 0)


def sruby(m, a, b, r=.75, mat='stal'):
    for x, y in ((-a / 2, -b / 2), (a / 2, -b / 2), (a / 2, b / 2), (-a / 2, b / 2)):
        with W.uklad(m.macierz(x, y, 0)):
            W.pud(0, 0, -.3, .5, r * 2, r * 2, mat, .2, r * .55)


def skrzynki(m, a, b, n=3, mat='kosc'):
    for _ in range(n):
        x, y = los.uniform(-a, a) / 2, los.uniform(-b, b) / 2
        with W.uklad(m.macierz(x, y, 0)):
            W.pud(0, 0, -.5, los.uniform(1.4, 3.0), los.uniform(3.5, 8), los.uniform(2.6, 5), los.choice((mat, 'tytan', 'popiel')), .4, .9)


# ---------------------------------------------------------------- większy osprzęt płyt i rozrzut po płytach
def panel(m, a, b, mat='kosc', skos=0.0, h=1.0, zamki=2):
    """Płyta serwisowa: ciemna szczelina dookoła, lekko wypukłe wieko, zamki przy krawędziach."""
    c = min(a, b) * .20
    nakladka(m, sciety(a + 1.5, b + 1.5, c, skos), -.5, .10, 'szew', 0)
    nakladka(m, sciety(a, b, c * .92, skos), -.5, h, mat, .45)
    for i in range(zamki):
        s = (i + .5) / zamki - .5
        with W.uklad(m.macierz(s * a * .8 + skos * (b * .5 - 2.2), b * .5 - 2.2, h - .1)):
            W.pud(0, 0, 0, .45, 3.0, 1.5, 'grafit', .1, .4)


def skrzela(m, n=5, krok=18.0, dl=34.0, dl2=22.0, szer=8.5, skos=.8, mat='kosc'):
    """Ukośne szczeliny chłodzące jak w błotniku wyścigówki; każda ma ciemne wnętrze i wypukłe pióro."""
    for i in range(n):
        a0 = (i - (n - 1) / 2) * krok
        d = dl + (dl2 - dl) * i / max(1, n - 1)
        q = lambda x0, x1, y0, y1: [(a0 + x0 + skos * y0, y0), (a0 + x1 + skos * y0, y0), (a0 + x1 + skos * y1, y1), (a0 + x0 + skos * y1, y1)]
        nakladka(m, q(-szer / 2, szer / 2, -d / 2, d / 2), -.5, 1.1, 'popiel_c', .4)
        nakladka(m, q(-szer / 2 + 1.5, szer / 2 - 1.2, -d / 2 + 1.5, d / 2 - 1.5), .9, 1.25, 'szew', 0)
        nakladka(m, q(szer / 2 - 4.4, szer / 2 - .4, -d / 2 + .8, d / 2 - .8), .9, 3.1, mat, .8)


def chlodnica(m, dl, s0, s1, pior=6, skos=.0, mat='popiel_c'):
    """Długi wlot chłodnicy: od strony dziobu wąski (s0), ku rufie szeroki (s1); wewnątrz poziome pióra."""
    ob = lambda g: [(dl / 2 - g * 2.2, -s0 / 2 + g * .5), (dl / 2 - g * 2.2, s0 / 2 - g * .5), (dl * .22, s1 * .46 - g), (-dl / 2 + 5, s1 / 2 - g), (-dl / 2 + g, s1 / 2 - 6),
                    (-dl / 2 + g, -s1 / 2 + 6), (-dl / 2 + 5, -s1 / 2 + g), (dl * .22, -s1 * .40 + g)]
    ob_ = lambda g: [(x + skos * y, y) for x, y in ob(g)]
    nakladka(m, ob_(0), -.5, 2.2, mat, .9)
    nakladka(m, ob_(3.0), 1.8, 2.35, 'szew', 0)
    # pióra zbiegają się razem z ramą ku dziobowi, każde na całą długość wlotu
    w = [-dl / 2 + 4.0, -dl / 2 + 5, dl * .22, dl / 2]
    gora, dolna = (lambda x: np.interp(x, w, [s1 / 2 - 3.8] * 2 + [s1 * .46 - 3.8, s0 / 2 - 2.4])), (lambda x: np.interp(x, w, [3.8 - s1 / 2] * 2 + [3.8 - s1 * .40, 2.4 - s0 / 2]))
    x = np.linspace(w[0], w[3] - 8.8, 60)
    d = (gora(x) - dolna(x)) / pior
    x, d = x[d > 1.5], d[d > 1.5]
    for i in range(pior):
        y = dolna(x) + (i + .5) * d
        t = slice(1 if i in (0, pior - 1) else 0, None)        # skrajne pióra omijają ścięte naroże ramy
        q = list(range(0, len(x), 6)) + ([len(x) - 1] if (len(x) - 1) % 6 else [])
        X, Y, D = x[q].copy(), y[q], d[q] * .27
        if t.start:
            X[0] += 1.8
        nakladka(m, [(u + skos * v, v) for u, v in list(zip(X, Y - D)) + list(zip(X, Y + D))[::-1]], 2.2, 3.4, 'stal', .22)
    for k in (-.18, .12):
        y0, y1 = -s1 * .42, s1 * .42
        nakladka(m, [(dl * k - .9 + skos * y0, y0), (dl * k + .9 + skos * y0, y0), (dl * k + .9 + skos * y1, y1), (dl * k - .9 + skos * y1, y1)], 2.0, 3.9, 'popiel', .3)


def manewrowe(m, mat='popiel_c', kat=0.0):
    """Cztery dysze manewrowe w okrągłym gnieździe."""
    nakladka(m, sciety(21, 13, 4.5), -.5, 1.3, mat, .5)
    for x in (-4.6, 4.6):
        for y in (-2.9, 2.9) if x > 0 else (-2.9, 2.9):
            with W.uklad(m.macierz(x, y, 1.1, kat)):
                W.obrot((0, 0, 0), (0, 0, 1), [(0, 2.35), (1.5, 2.6), (1.9, 2.4), (1.9, 1.9), (.4, 1.1)], 'stal', 14)
                W.obrot((0, 0, 0), (0, 0, 1), [(.1, 1.9), (.4, 1.9)], 'szew', 14)
                W.obrot((0, 0, 0), (0, 0, 1), [(-.4, 2.35), (0, 2.35)], 'stal', 14)


def blister(m, r=6.0, h=3.4, mat='kosc_c', a=0.0, b=0.0):
    """Niska kopułka czujnika na pierścieniu."""
    with W.uklad(m.macierz(a, b, 0)):
        W.obrot((0, 0, 0), (0, 0, 1), [(-.8, r + 1.8), (.9, r + 1.8), (1.4, r + 1.2), (1.4, r - .5), (-.8, r - .5), (-.8, r + 1.8)], 'popiel_c', 28)
        W.czasza((0, 0, 1.0), r, h, mat, 24, 5)
        W.obrot((0, 0, -.8), (0, 0, 1), [(0, r), (1.8, r)], mat, 24)


def ozdob_plyty(S, plyty, ku=1, szansa=.5, mat='kosc', skos=0.0, typy=('panel', 'wlaz', 'zaluzja', 'lampki', 'para', 'skrzynki'), margines=8.0, duze=(44, 26), omijaj=None):
    """Po jednym elemencie na wybranych płytach z listy `poszyj`. omijaj(x, y, z) -> True: zostaw płytę pustą."""
    for p, r, i, u, v, dl, sz, h in plyty:
        if los.random() > szansa:
            continue
        a, b = dl * .92 - 2 * margines, sz * .9 - 2 * margines * .7
        if a < 12 or b < 6:
            continue
        x = los.uniform(-.5, .5) * max(0, a - duze[0]) * .7
        P0 = S.p(np.array(float(u)), np.array(float(v)))
        if omijaj and omijaj(*P0):
            continue
        m = Miejsce(_odsun_pow(S, h), u, v, 0, ku)
        t = los.choice(typy)
        A, B = min(a, los.uniform(.62, 1) * duze[0]), min(b, los.uniform(.7, 1) * duze[1])
        q = _Przesuniete(m, x, los.uniform(-.5, .5) * max(0, b - B) * .7)
        if t == 'panel':
            panel(q, A, B, mat, skos, .9, 2 if A > 24 else 1)
        elif t == 'wlaz':
            wlaz(q, min(A, 24), min(B, 17), mat, skos=skos)
        elif t == 'zaluzja':
            zaluzja(q, min(A, 32), min(B, 15), None, 'popiel_c', skos, wzdl=A > 1.6 * B)
        elif t == 'lampki':
            lampki(q, los.randint(3, 6))
        elif t == 'para':
            for s in (-1, 1):
                panel(_Przesuniete(q, s * A * .27, 0), A * .46, min(B, 16), mat, skos, .8, 1)
        elif t == 'skrzynki':
            skrzynki(q, min(A, 26), min(B, 14), los.randint(2, 4), mat)
        elif t == 'manewrowe':
            manewrowe(q)
        elif t == 'blister':
            blister(q, los.uniform(3.4, 5.4), 2.4)


def _odsun_pow(S, h):
    from powierzchnie import Pow

    def f(u, v):
        P, N, _, _ = S.ramka(u, v)
        return P + N * h
    return Pow(f, S.znak, S.u, S.v)


class _Przesuniete:
    """Miejsce z przesuniętym początkiem."""

    def __init__(self, m, a, b):
        self.m, self.a, self.b = m, a, b

    def pkt(self, a, b, h=0.0):
        return self.m.pkt(np.asarray(a, float) + self.a, np.asarray(b, float) + self.b, h)

    def macierz(self, a=0.0, b=0.0, h=0.0, kat=0.0):
        return self.m.macierz(a + self.a, b + self.b, h, kat)


def pasmo(S, uA, uB, vA, vB, mat, h0, h1, krok=12.0):
    """Malowany pas: cienka zamknięta warstwa między h0 a h1 nad powierzchnią."""
    return plat(S, linia(uA), linia(uB), vA, vB, h1, mat, (0, 0, 0, 0), 0.0, -h0, krok)


_kroj = {}


def _potnij_litery(V, F, krok):
    """Tnie wypukłe ściany płaskich liter wspólną kratką, żeby długie laski kładły się na wypukłej burcie."""
    from mathutils.geometry import tessellate_polygon
    P = []
    for f in F:
        p = [(float(V[i][0]), float(V[i][1])) for i in f]
        if len(p) == 3:
            P.append(p)
        else:
            P += [[p[i] for i in t] for t in tessellate_polygon([[(x, y, 0) for x, y in p]])]
    for os in (0, 1):
        lo, hi = float(V[:, os].min()), float(V[:, os].max())
        for w in np.arange(lo + krok * .53, hi, krok):
            nowe = []
            for p in P:
                d = [q[os] - w for q in p]
                if min(d) >= -1e-7 or max(d) <= 1e-7:
                    nowe.append(p)
                    continue
                a, b = [], []
                for i, q in enumerate(p):
                    j = (i + 1) % len(p)
                    if d[i] >= -1e-7:
                        a.append(q)
                    if d[i] <= 1e-7:
                        b.append(q)
                    if d[i] * d[j] < 0 and min(abs(d[i]), abs(d[j])) > 1e-7:
                        (s, ds), (t, dt) = sorted(((q, d[i]), (p[j], d[j])))
                        k = ds / (ds - dt)
                        c = [s[0] + (t[0] - s[0]) * k, s[1] + (t[1] - s[1]) * k]
                        c[os] = float(w)
                        a.append(tuple(c))
                        b.append(tuple(c))
                nowe += [q for q in (a, b) if len(q) > 2]
            P = nowe
    kl, nv, nf = {}, [], []
    for p in P:
        f = []
        for x, y in p:
            k = (round(x, 5), round(y, 5))
            if k not in kl:
                kl[k] = len(nv)
                nv.append((x, y))
            f.append(kl[k])
        f = tuple(dict.fromkeys(f))
        if len(f) > 2:
            nf.append(f)
    return np.array(nv), nf


def napis(m, tekst, wys, mat='popiel_c', h0=-.4, h1=.30, pochyl=.22, rozs=1.12, plik='C:/Windows/Fonts/bahnschrift.ttf'):
    """Napis z zamkniętych liter ułożony na powierzchni; na obu burtach czyta się od lewej do prawej."""
    import bpy
    if (tekst, pochyl, rozs) not in _kroj:
        cu = bpy.data.curves.new('napis', 'FONT')
        cu.body, cu.size, cu.resolution_u = tekst, 1.0, 3
        cu.shear, cu.space_character = pochyl, rozs
        try:
            cu.font = bpy.data.fonts.load(plik, check_existing=True)
        except RuntimeError:
            pass
        ob = bpy.data.objects.new('napis', cu)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        V = np.array([v.co[:2] for v in me.vertices])
        F = [tuple(p.vertices) for p in me.polygons]
        bpy.data.objects.remove(ob)
        # scalenie wierzchołków w tym samym miejscu
        kl, mapa, nv = {}, [], []
        for x, y in V:
            k = (round(x, 5), round(y, 5))
            if k not in kl:
                kl[k] = len(nv)
                nv.append((x, y))
            mapa.append(kl[k])
        F = [tuple(dict.fromkeys(mapa[i] for i in f)) for f in F]
        nv = np.array(nv)
        _kroj[(tekst, pochyl, rozs)] = _potnij_litery(nv, [f for f in F if len(f) > 2], (nv[:, 1].max() - nv[:, 1].min()) / 7)
    V, F = _kroj[(tekst, pochyl, rozs)]
    V = V - (V.min(0) + V.max(0)) / 2
    V = V / (V[:, 1].max() - V[:, 1].min()) * wys
    lustro = W._strona[-1] < 0
    ab = np.c_[V[:, 0] * (1 if lustro else -1), -V[:, 1]]
    FF = []
    for f in F:
        if W.pole([tuple(ab[i]) for i in f]) < 0:
            f = f[::-1]
        FF.append(tuple(f))
    kr = {}
    for f in FF:
        for a, b in zip(f, f[1:] + f[:1]):
            kr[(a, b)] = kr.get((a, b), 0) + 1
    n = len(V)
    G, D = m.pkt(ab[:, 0], ab[:, 1], h1), m.pkt(ab[:, 0], ab[:, 1], h0)
    S = FF + [tuple(n + i for i in reversed(f)) for f in FF]
    for (a, b) in kr:
        if (b, a) not in kr:
            S.append((n + a, n + b, b, a))
    emituj_np(np.concatenate([G, D]), S, mat, False)
    return float(ab[:, 0].max() - ab[:, 0].min())
