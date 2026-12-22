"""Gładkie krzywe i powierzchnie okrętu oraz poszycie z płyt biegnących wzdłuż linii opływu.

Powierzchnia to funkcja f(u, v) -> punkty: u biegnie wzdłuż linii opływu, v w poprzek.
Płyta leży na powierzchni (dowolnie wygiętej), ma fazę, boki i dno. Szwy są prawdziwymi szczelinami.
"""
import math

import numpy as np
from mathutils import Matrix, Vector

import warsztat as W
from warsztat import los


# ---------------------------------------------------------------- krzywe
class Krzywa:
    """Naturalny splajn sześcienny przez punkty; parametr 0..1 po długości cięciw albo podany."""

    def __init__(self, punkty, par=None):
        self.Y = np.array(punkty, float)
        if self.Y.ndim == 1:
            self.Y = self.Y[:, None]
        if par is None:
            d = np.linalg.norm(np.diff(self.Y, axis=0), axis=1)
            t = np.r_[0, np.cumsum(d)]
            t /= t[-1]
        else:
            t = np.array(par, float)
        self.t = t
        n = len(t)
        self.M = np.zeros_like(self.Y)
        if n > 2:
            h = np.diff(t)
            A = np.eye(n)
            R = np.zeros_like(self.Y)
            for i in range(1, n - 1):
                A[i, i - 1], A[i, i], A[i, i + 1] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]
                R[i] = 6 * ((self.Y[i + 1] - self.Y[i]) / h[i] - (self.Y[i] - self.Y[i - 1]) / h[i - 1])
            self.M = np.linalg.solve(A, R)

        # odcinki jako wielomiany; pierwszy i ostatni to proste styczne poza końcami
        Y, M = self.Y, self.M
        h = np.diff(t)[:, None]
        c1 = (Y[1:] - Y[:-1]) / h - h * (2 * M[:-1] + M[1:]) / 6
        kon = (Y[-1] - Y[-2]) / h[-1] + h[-1] * (M[-2] + 2 * M[-1]) / 6
        z = np.zeros_like(Y[:1])
        self._t = np.r_[t[0], t]
        self._k = np.stack([np.concatenate([Y[:1], Y[:-1], Y[-1:]]), np.concatenate([c1[:1], c1, kon[None]]),
                            np.concatenate([z, M[:-1] / 2, z]), np.concatenate([z, (M[1:] - M[:-1]) / (6 * h), z])], 1)

    def __call__(self, u):
        u = np.asarray(u, float)
        i = np.searchsorted(self.t, u, side='right')
        q, k = (u - self._t[i])[..., None], self._k[i]
        return ((k[..., 3, :] * q + k[..., 2, :]) * q + k[..., 1, :]) * q + k[..., 0, :]

    def d(self, u, e=None):
        u = np.asarray(u, float)
        i = np.searchsorted(self.t, u, side='right')
        q, k = (u - self._t[i])[..., None], self._k[i]
        return (3 * k[..., 3, :] * q + 2 * k[..., 2, :]) * q + k[..., 1, :]


def liczba(tab):
    """Funkcja liczbowa z tabeli [(x, wartość), ...] po gładkiej krzywej."""
    k = Krzywa([[v] for _, v in tab], [x for x, _ in tab])
    return lambda u: k(u)[..., 0]


def lamana(tab):
    x = [a for a, _ in tab]
    y = [b for _, b in tab]
    return lambda u: np.interp(np.asarray(u, float), x, y)


def szyna(tab):
    """Szyna kadłuba z tabeli [(x, y, z), ...] parametryzowana x (przekroje w płaszczyznach x = const)."""
    t = sorted(tab)
    k = Krzywa(t, [p[0] for p in t])
    return k


def jedn(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


# ---------------------------------------------------------------- powierzchnie
class Pow:
    """Powierzchnia f(u, v). znak: strona zewnętrzna względem du x dv."""

    def __init__(self, f, znak=1, u=(0.0, 1.0), v=(0.0, 1.0)):
        self.f, self.znak = f, znak
        self.u, self.v = u, v

    def p(self, u, v):
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        return self.f(u, v)

    def ramka(self, u, v):
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
        eu = (self.u[1] - self.u[0]) * 5e-4
        ev = (self.v[1] - self.v[0]) * 5e-4
        a = (self.f(u + eu, v) - self.f(u - eu, v)) / (2 * eu)
        b = (self.f(u, v + ev) - self.f(u, v - ev)) / (2 * ev)
        return self.f(u, v), jedn(np.cross(a, b)) * self.znak, a, b

    def macierz(self, u, v, h=0.0, kat=0.0):
        """Układ stycznej płaszczyzny: x wzdłuż opływu, z na zewnątrz."""
        P, N, a, _ = self.ramka(u, v)
        x = jedn(a - N * np.dot(a, N))
        y = np.cross(N, x)
        P = P + N * h
        M = Matrix(((x[0], y[0], N[0], P[0]), (x[1], y[1], N[1], P[1]), (x[2], y[2], N[2], P[2]), (0, 0, 0, 1)))
        return M @ Matrix.Rotation(kat, 4, 'Z') if kat else M

    def odwrot(self):
        return Pow(self.f, -self.znak, self.u, self.v)

    def lustro_z(self, k=1.0, dz=0.0):
        """Spód: odbicie w płaszczyźnie z = 0 ze skalą wysokości k."""
        def f(u, v):
            q = self.f(u, v).copy()
            q[..., 2] = -q[..., 2] * k + dz
            return q
        return Pow(f, -self.znak, self.u, self.v)


def pas(A, B, wyp=0.0, znak=1, u=(0.0, 1.0)):
    """Pas między szynami A (v = 0) i B (v = 1) z wypukłością wyp(u) w środku."""
    w = wyp if callable(wyp) else (lambda x: np.full(np.shape(x), float(wyp)))

    def f(uu, v):
        a, b = A(uu), B(uu)
        k = v[..., None]
        r = a + (b - a) * k
        ww = w(uu)
        if np.any(ww):
            T = A.d(uu, (u[1] - u[0]) * 1e-3) * (1 - k) + B.d(uu, (u[1] - u[0]) * 1e-3) * k
            r = r + jedn(np.cross(T, b - a)) * znak * (ww * 4 * v * (1 - v))[..., None]
        return r
    return Pow(f, znak, u)


def stale(c):
    return c if callable(c) else (lambda x: np.full(np.shape(x), float(c)))


# ---------------------------------------------------------------- zapis siatek
def emituj_np(V, F, mat, gladko=True, uv=None, cel=None):
    M = np.array(W._uklad[-1])
    if np.linalg.det(M[:3, :3]) < 0:
        F = [tuple(reversed(s)) for s in F]
    (cel or W.CZESCI[-1]).dodaj(np.asarray(V, float).reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], F, mat, gladko, uv)


def _siatka(ni, nj, znak):
    F = []
    for i in range(ni - 1):
        for j in range(nj - 1):
            a, b, c, d = i * nj + j, (i + 1) * nj + j, (i + 1) * nj + j + 1, i * nj + j + 1
            F.append((a, b, c, d) if znak > 0 else (d, c, b, a))
    return F


def _obwod(ni, nj):
    return ([i * nj for i in range(ni)] + [(ni - 1) * nj + j for j in range(1, nj)]
            + [i * nj + nj - 1 for i in range(ni - 2, -1, -1)] + [j for j in range(nj - 2, 0, -1)])


def gestosc(f, maks, tol):
    """Najmniejsza liczba równych odcinków (do maks), przy której łamane odbiegają od krzywych f(t) -> (n, k, 3) najwyżej o tol."""
    t = np.linspace(0, 1, 49)
    P = f(t)
    for n in (1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 64):
        if n >= maks:
            break
        A = f(np.linspace(0, 1, n + 1))
        i = np.minimum((t * n + 1e-9).astype(int), n - 1)
        e, d = A[i + 1] - A[i], P - A[i]
        k = np.clip((d * e).sum(-1) / np.maximum((e * e).sum(-1), 1e-9), 0, 1)
        if np.linalg.norm(d - e * k[..., None], axis=-1).max() <= tol:
            return n
    return maks


def przerzedz(Q, tol):
    """Numery przekrojów, które wystarczą: pominięte leżą najwyżej tol od prostych między zostawionymi."""
    zost, stos = [0, len(Q) - 1], [(0, len(Q) - 1)]
    while stos:
        a, b = stos.pop()
        if b - a < 2:
            continue
        e, d = Q[b] - Q[a], Q[a + 1:b] - Q[a]
        k = np.clip((d * e).sum(-1) / np.maximum((e * e).sum(-1), 1e-9), 0, 1)
        r = np.linalg.norm(d - e * k[..., None], axis=-1).max(1)
        i = int(np.argmax(r))
        if r[i] > tol:
            zost.append(a + 1 + i)
            stos += [(a, a + 1 + i), (a + 1 + i, b)]
    return sorted(zost)


def plat(S, u, v, mat, h=1.8):
    """Poszycie widziane z daleka: jedna płachta na wysokości lica płyt, bez szwów, boków i spodu."""
    vA, vB = map(stale, v)
    U, T = np.meshgrid(np.linspace(*u, 49), np.linspace(0, 1, 25), indexing='ij')
    P, N, _, _ = S.ramka(U, vA(U) + (vB(U) - vA(U)) * T)
    P = P + N * h
    P = P[przerzedz(P, W.TOL[W.POZIOM])]
    P = P[:, przerzedz(P.transpose(1, 0, 2), W.TOL[W.POZIOM])]
    emituj_np(P, _siatka(*P.shape[:2], S.znak), mat)


def podklad(S, mat='szew', h=-1.2, nu=60, nv=6, u=None, v=None, gr=0.0):
    """Ciągła powierzchnia pod płytami (widoczna w szwach). gr > 0 — zamknięta skorupa tej grubości."""
    u0, u1 = u or S.u
    v0, v1 = v or S.v
    if W.POZIOM:
        tol = W.TOL[W.POZIOM] * 1.3
        nu = gestosc(lambda t: S.p((u0 + (u1 - u0) * t)[:, None], np.linspace(v0, v1, 4)), nu, tol)
        nv = gestosc(lambda t: S.p(np.linspace(u0, u1, 6), (v0 + (v1 - v0) * t)[:, None]), nv, tol)
    U, V = np.meshgrid(np.linspace(u0, u1, nu + 1), np.linspace(v0, v1, nv + 1), indexing='ij')
    P, N, _, _ = S.ramka(U, V)
    F = _siatka(nu + 1, nv + 1, S.znak)
    if not gr:
        # w modelu do gry płyty są zamkniętymi bryłami, a otwarta płachta pod nimi to osobna część
        cel = W.towarzysz('podkład') if W.POZIOM == 1 and W.CZESCI[-1].dzial in ('Kadłub', 'Nadbudówka') else None
        emituj_np(P + N * h, F, mat, cel=cel)
        return
    n = (nu + 1) * (nv + 1)
    Q = np.concatenate([(P + N * h).reshape(-1, 3), (P + N * (h - gr)).reshape(-1, 3)])
    F2 = [tuple(n + i for i in reversed(s)) for s in F]
    o = _obwod(nu + 1, nv + 1)
    B = []
    for a, b in zip(o, o[1:] + o[:1]):
        B.append((b, a, n + a, n + b) if S.znak > 0 else (a, b, n + b, n + a))
    emituj_np(Q, F + F2 + B, mat)


def plyta(S, uL, uR, vA, vB, h=1.6, f=.45, d=1.4, mat='kosc', szew=1.2, krok=17.0, brzeg=(0, 0, 0, 0), dno=0.0):
    """Jedna płyta w obszarze między uL(t)..uR(t) i vA(u)..vB(u).

    brzeg: dla krawędzi (uL, uR, vA, vB) 1 = bez cofnięcia o pół szwu (krawędź bryły)."""
    uL, uR, vA, vB = map(stale, (uL, uR, vA, vB))

    def uv(s, t):
        a, b = uL(t), uR(t)
        u = a + (b - a) * s
        q, w = vA(u), vB(u)
        return u, q + (w - q) * t

    def dl(P):
        return np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    k = np.linspace(0, 1, 7)
    c = np.full(7, .5)
    Lu = dl(S.p(*uv(k, c)))
    Lv = dl(S.p(*uv(c, k)))
    if Lu < 3 * szew or Lv < 3 * szew:
        return None
    s0 = (0 if brzeg[0] else szew / 2) / Lu
    s1 = 1 - (0 if brzeg[1] else szew / 2) / Lu
    t0 = (0 if brzeg[2] else szew / 2) / Lv
    t1 = 1 - (0 if brzeg[3] else szew / 2) / Lv
    f = min(f, h * .8, (s1 - s0) * Lu * .25, (t1 - t0) * Lv * .25)
    fs, ft = f / Lu, f / Lv
    nu = max(1, math.ceil(Lu / krok))
    nv = max(1, math.ceil(Lv / krok))
    if W.POZIOM:                                    # bez faz, siatka tak gęsta, jak wymaga krzywizna
        tol = W.TOL[W.POZIOM]
        k3 = np.array([0, .5, 1])
        nu = gestosc(lambda q: S.p(*uv(s0 + (s1 - s0) * q[:, None], t0 + (t1 - t0) * k3)), nu, tol)
        nv = gestosc(lambda q: S.p(*uv(s0 + (s1 - s0) * k3, t0 + (t1 - t0) * q[:, None])), nv, tol)
        s, t = np.linspace(s0, s1, nu + 1), np.linspace(t0, t1, nv + 1)
        hs, ht = np.full(nu + 1, h), np.full(nv + 1, h)
    else:
        s = np.r_[s0, np.linspace(s0 + fs, s1 - fs, nu + 1), s1]
        t = np.r_[t0, np.linspace(t0 + ft, t1 - ft, nv + 1), t1]
        hs = np.r_[h - f, np.full(nu + 1, h), h - f]
        ht = np.r_[h - f, np.full(nv + 1, h), h - f]
    Sg, Tg = np.meshgrid(s, t, indexing='ij')
    H = np.minimum.outer(hs, ht)
    P, N, _, _ = S.ramka(*uv(Sg, Tg))
    ni, nj = len(s), len(t)
    G = (P + N * H[..., None]).reshape(-1, 3)
    if W.POZIOM > 1:                                # z daleka samo lico
        emituj_np(G, _siatka(ni, nj, S.znak), mat)
        return Lu, Lv, uv
    o = _obwod(ni, nj)
    dol = P.reshape(-1, 3)[o] - N.reshape(-1, 3)[o] * (d + dno)
    n = ni * nj
    F = _siatka(ni, nj, S.znak)
    m = len(o)
    for i in range(m):
        j = (i + 1) % m
        F.append((o[j], o[i], n + i, n + j) if S.znak > 0 else (o[i], o[j], n + j, n + i))
    F.append(tuple(n + i for i in (range(m - 1, -1, -1) if S.znak > 0 else range(m))))
    q = np.stack([(Sg * Lu).ravel(), (Tg * Lv).ravel()], 1) + (los.randrange(40) * 7.0, 0)
    emituj_np(np.concatenate([G, dol]), F, mat, True, np.concatenate([q, np.full((m, 2), -999.0)]))
    return Lu, Lv, uv


def dlugosc_wiersza(S, vs, u0, u1, n=90):
    """Tablica: parametr u -> droga wzdłuż linii vs(u)."""
    u = np.linspace(u0, u1, n)
    P = S.p(u, stale(vs)(u))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    return u, s


def poszycie(S, rzedy, u=None, dl=(48, 104), skos=.55, szew=1.2, h=(1.2, 2.3), f=.45, mat='kosc', detal=.22,
             krok=17.0, odcienie=True, brzeg_v=(1, 1), brzeg_u=(1, 1), pasy=(), pusty=None, ukos_konca=(0, 0), d=1.4,
             podklad_mat='szew', podklad_n=None, gr=0.0):
    """Poszycie powierzchni rzędami płyt wzdłuż opływu.

    rzedy: granice v rzędów (liczby albo funkcje u). skos: odchylenie szwu poprzecznego (szwy jak promienie pióra),
    dodatnie = krawędź dalszego v cofnięta ku u0. pasy: [(u0, u1, materiał)] malowanie.
    pusty(uc, vc) -> True: bez płyty (wnęka, podstawa wieży)."""
    u0, u1 = u or S.u
    if W.POZIOM > 1:                                # z daleka jedna płachta na barwę
        g = sorted({u0, u1, *(q for p in pasy for q in p[:2] if u0 < q < u1)})
        for a, b in zip(g, g[1:]):
            barwa = [mat] + [m for p0, p1, m in pasy if p0 <= .5 * (a + b) <= p1]
            plat(S, (a, b), (rzedy[0], rzedy[-1]), barwa[-1], .5 * sum(h))
        return
    if podklad_mat:
        L = dlugosc_wiersza(S, .5 * (S.v[0] + S.v[1]), u0, u1)[1][-1]
        nu, nv = podklad_n or (max(6, int(L / 16)), 8)
        podklad(S, podklad_mat, -1.2, nu, nv, (u0, u1), gr=gr)
    rz = [stale(r) for r in rzedy]
    for r in range(len(rz) - 1):
        vA, vB = rz[r], rz[r + 1]
        vs = lambda x, a=vA, b=vB: .5 * (a(x) + b(x))
        tu, ts = dlugosc_wiersza(S, vs, u0, u1)
        L = ts[-1]
        ciecia = [0.0]
        x = los.uniform(*dl) * los.uniform(.35, 1)
        while x < L - dl[0] * .55:
            ciecia.append(x)
            x += los.uniform(*dl)
        ciecia.append(L)
        ostre = [float(np.interp(q, tu, ts)) for p0, p1, _ in pasy for q in (p0, p1) if u0 < q < u1]
        if ostre:                                   # granica pasa malowania wypada na prostym szwie
            ciecia = sorted([c for c in ciecia if c in (0.0, L) or min(abs(c - o) for o in ostre) > dl[0] * .4] + ostre)
        uc = np.interp(ciecia, ts, tu)
        # szerokość rzędu i przelicznik na u -> przesunięcie szwu na brzegach rzędu
        przes = []
        for i, q in enumerate(uc):
            a = S.p(q, vA(np.array(q)))
            b = S.p(q, vB(np.array(q)))
            szer = np.linalg.norm(b - a)
            e = (u1 - u0) * 1e-3
            tempo = np.linalg.norm(S.p(q + e, vs(np.array(q + e))) - S.p(q - e, vs(np.array(q - e)))) / (2 * e)
            k = 0 if ciecia[i] in ostre else skos
            if i == 0:
                k = ukos_konca[0]
            if i == len(uc) - 1:
                k = ukos_konca[1]
            przes.append(k * szer / max(tempo, 1e-6))
        for i in range(len(uc) - 1):
            a, b, pa, pb = uc[i], uc[i + 1], przes[i], przes[i + 1]
            uL = lambda t, a=a, pa=pa: a + pa * (.5 - t)
            uR = lambda t, b=b, pb=pb: b + pb * (.5 - t)
            m, mv = .5 * (a + b), float(vs(np.array(.5 * (a + b))))
            if pusty and pusty(m, mv):
                continue
            barwa = mat
            for p0, p1, pm in pasy:
                if p0 <= m <= p1:
                    barwa = pm
            g = los.uniform(*h)
            w = plyta(S, uL, uR, vA, vB, g, f, d, W.odcien(barwa) if odcienie else barwa, szew, krok,
                      (brzeg_u[0] if i == 0 else 0, brzeg_u[1] if i == len(uc) - 2 else 0,
                       brzeg_v[0] if r == 0 else 0, brzeg_v[1] if r == len(rz) - 2 else 0))
            if w and detal and los.random() < detal:
                Lu, Lv, _ = w
                qu, qt = np.meshgrid(np.linspace(.08, .92, 5), np.linspace(.12, .88, 3))
                qu = (a + (b - a) * qu).ravel()
                pr = S.p(qu, vA(qu) + (vB(qu) - vA(qu)) * qt.ravel())
                if any(((pr[:, 0] - x) ** 2 + (np.abs(pr[:, 1]) - y) ** 2 < r * r * (1 if r < 20 else .72)).any() for x, y, r in W.ZAJETE):
                    continue
                if min(Lu, Lv) > 22 and los.random() < .62:
                    wzor(S, uL, uR, vA, vB, g, Lu, Lv, barwa)
                else:
                    ozdoba(S.macierz(m, mv, g), Lu * .36, Lv * .30, barwa)


def wzor(S, uL, uR, vA, vB, g, Lu, Lv, mat):
    """Drugi poziom podziału na dużej płycie, zawsze dopasowany do krzywizny: nakładka, listwy, żaluzja albo podwójny właz."""
    def u_(s, t=.5):
        return float(uL(t) + (uR(t) - uL(t)) * s)

    def pole(s0, s1, t0, t1, h, f, m, krok=14.0, d=1.0):
        a = lambda t: uL(t) + (uR(t) - uL(t)) * s0
        b = lambda t: uL(t) + (uR(t) - uL(t)) * s1
        plyta(S, a, b, lambda u: vA(u) + (vB(u) - vA(u)) * t0, lambda u: vA(u) + (vB(u) - vA(u)) * t1, h, f, d, m, 0, krok, (1, 1, 1, 1))
    r = los.random()
    es, et = min(.30, 9 / Lu), min(.30, 6 / Lv)
    if r < .40:                                             # nakładka z drobnym osprzętem
        s1 = los.uniform(.55, 1) * (1 - 2 * es) + es
        pole(es, s1, et, 1 - et, g + 1.3, .5, W.odcien(mat))
        if los.random() < .6:
            pole(es + .10, s1 - .10, .5 - .5 / Lv, .5 + .5 / Lv, g + 1.42, .02, 'szew')
        if s1 < .72:
            with W.uklad(S.macierz(u_((s1 + 1) / 2), float(.5 * (vA(np.array(u_(.8))) + vB(np.array(u_(.8))))), g)):
                W.kratka(min(12, Lu * .2), min(14, Lv * .4))
    elif r < .62:                                           # dwie albo trzy listwy wzdłuż opływu
        n = 3 if Lv > 34 else 2
        for i in range(n):
            t = (i + 1) / (n + 1)
            w = 1.5 / Lv
            pole(es + .06 * i, 1 - es - .10 * (n - 1 - i), t - w, t + w, g + 1.5, .4, 'popiel' if i == 1 else mat)
    elif r < .80:                                           # żaluzja: szczeliny w poprzek opływu
        k = int(max(3, min(7, Lu * .5 / 6)))
        q = k * 6.0 / Lu
        pole(.5 - q / 2 - 2 / Lu, .5 + q / 2 + 2 / Lu, .5 - .30, .5 + .30, g + .5, .3, 'tytan')
        for i in range(k):
            s = .5 - q / 2 + (i + .5) * q / k
            pole(s - 1.3 / Lu, s + 1.3 / Lu, .5 - .25, .5 + .25, g + .62, .02, 'szew')
            pole(s + .9 / Lu, s + 2.1 / Lu, .5 - .25, .5 + .25, g + 1.5, .3, 'stal')
    else:                                                   # para włazów i lampki
        for i in (-1, 1):
            s = .5 + i * min(.17, 11 / Lu)
            w = min(.13, 8 / Lu)
            pole(s - w, s + w, .26, .74, g + .9, .35, 'tytan', 10)
            pole(s - w * .82, s + w * .82, .32, .68, g + 1.7, .4, W.odcien(mat), 10)
        with W.uklad(S.macierz(u_(.5), float(vA(np.array(u_(.5))) * .86 + vB(np.array(u_(.5))) * .14), g)):
            W.lampy(0, 0, 0, 3, 3.4, 'swiatlo', 1.8, 1.0)


def ozdoba(M, a, c, mat):
    """Jeden element na płycie o połowach pola a x c: właz, żaluzja, nakładka, skrzynki, rowek."""
    if min(a, c) < 3.4:
        return
    with W.uklad(M):
        r = los.random()
        if r < .24:
            W.wlaz(min(a * 1.3, 26), min(c * 1.5, 20), mat)
        elif r < .42 and a > 7:
            W.kratka(min(a * 1.4, 34), min(c * 1.35, 15))
        elif r < .74:
            f = min(a, c) * .5
            W.pud(0, 0, -.6, 1.3, a * 1.7, c * 1.6, W.odcien(mat), .4, f)
            if los.random() < .4:
                W.pud(a * .4, 0, 1.2, 1.9, a * .4, 1.3, 'tytan', .1)
        elif r < .88:
            for i in range(los.randint(2, 3)):
                W.pud(los.uniform(-a, a) * .6, los.uniform(-c, c) * .5, -.4, los.uniform(1.0, 2.4), los.uniform(3, 8),
                      los.uniform(2.4, 5), los.choice((mat, 'tytan', 'popiel')), .3, .8)
        else:
            W.pud(0, c * .4, -.3, .16, a * 1.7, .7, 'szew', 0)
            W.pud(0, -c * .4, -.3, .16, a * 1.2, .7, 'szew', 0)


# ---------------------------------------------------------------- bryły po krzywych
def loft(przekroje, mat, gladko=True, konce=(True, True), cel=None):
    """Bryła z kolejnych przekrojów (tablica n x m x 3, przekrój przeciwnie do zegara patrząc w stronę +n)."""
    Q = np.asarray(przekroje, float)
    if W.POZIOM:
        Q = Q[przerzedz(Q, W.TOL[W.POZIOM])]
    n, m = Q.shape[:2]
    F = []
    for i in range(n - 1):
        for j in range(m):
            k = (j + 1) % m
            F.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
    if konce[0]:
        F.append(tuple(range(m - 1, -1, -1)))
    if konce[1]:
        F.append(tuple((n - 1) * m + j for j in range(m)))
    # orientacja: objętość dodatnia
    c = Q.reshape(-1, 3).mean(0)
    vol = 0.0
    V = Q.reshape(-1, 3) - c
    for s in F:
        for a, b in zip(s[1:-1], s[2:]):
            vol += np.dot(V[s[0]], np.cross(V[a], V[b]))
    if vol < 0:
        F = [tuple(reversed(s)) for s in F]
    emituj_np(Q.reshape(-1, 3), F, mat, gladko, cel=cel)


def ramy_krzywej(P, gora=(0, 0, 1)):
    P = np.asarray(P, float)
    T = jedn(np.gradient(P, axis=0))
    G = np.broadcast_to(np.asarray(gora, float), P.shape) if np.ndim(gora) == 1 else np.asarray(gora, float)
    S = jedn(np.cross(T, G))
    return T, S, np.cross(S, T)


def listwa(P, w, h, mat, gora=(0, 0, 1), faza=.25, dh=0.0, gladko=True):
    """Listwa o przekroju w x h wzdłuż krzywej P (dolna ściana na krzywej + dh). w, h: liczba albo tablica."""
    P = np.asarray(P, float)
    n = len(P)
    T, S, G = ramy_krzywej(P, gora)
    w = np.broadcast_to(np.asarray(w, float), (n,))
    h = np.broadcast_to(np.asarray(h, float), (n,))
    if W.POZIOM:
        if W.drobne(float(w.max()), float(h.max()), float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())):
            return
        kat = [(-w / 2, 0 * h), (w / 2, 0 * h), (w / 2, h), (-w / 2, h)]
    else:
        f = np.minimum(faza, np.minimum(w, h) * .3)
        kat = [(-w / 2, 0 * h), (w / 2, 0 * h), (w / 2, h - f), (w / 2 - f, h), (-w / 2 + f, h), (-w / 2, h - f)]
    Q = np.stack([P + S * a[:, None] + G * (b + dh)[:, None] for a, b in kat], axis=1)
    loft(Q, mat, gladko)


def grot(S, u0, kraw, vA, vB, h=2.6, d=6.0, mat='kosc', e=.0075, krok=10, brzeg=(1, 0, 0, 0)):
    """Płyta zakończona krawędzią kraw(t) z mosiężnym obrzeżem o półszerokości e (w u)."""
    przod = float(kraw(np.array(.5))) > u0
    L, R = (u0, kraw) if przod else (kraw, u0)
    plyta(S, L, R, vA, vB, h, .6, d, mat, 1.2, krok, brzeg if przod else (brzeg[1], brzeg[0], *brzeg[2:]))
    plyta(S, lambda t: kraw(t) - e, lambda t: kraw(t) + e, vA, vB, h + .8, .5, d, 'zloto', .5, krok, (0, 0, *brzeg[2:]))


def luski(S, rz, wysiegi, h=2.6, d=6.0, mat='kosc', u0=.99, u1=1.0, e=None):
    """Rzędy poszycia zakończone grotami z mosiężną krawędzią. wysiegi: o ile (w u) grot wystaje poza u1, liczba albo lista;
    ujemne = grot ku malejącemu u."""
    for i, (a, c) in enumerate(zip(rz, rz[1:])):
        w = wysiegi[i] if isinstance(wysiegi, (list, tuple)) else wysiegi
        e_ = e or (.0075 * w / .062 if w < .1 else .012)
        grot(S, u0, lambda t, w=w: u1 + w * (1 - np.abs(2 * np.asarray(t) - 1) ** 1.25), a, c, h, d, mat, e_)


def rama_na(P, x, z):
    """Macierz: początek P, oś x wzdłuż x, oś z możliwie blisko z."""
    x = jedn(np.asarray(x, float))
    z = np.asarray(z, float)
    z = jedn(z - x * np.dot(z, x))
    y = np.cross(z, x)
    return Matrix(((x[0], y[0], z[0], P[0]), (x[1], y[1], z[1], P[1]), (x[2], y[2], z[2], P[2]), (0, 0, 0, 1)))


def rowno(k, odstep, u0=0.0, u1=1.0, zapas=0.0):
    """Punkty co `odstep` wzdłuż krzywej: (parametr u, punkt, styczna)."""
    u = np.linspace(u0, u1, 200)
    P = k(u)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    L = s[-1] - 2 * zapas
    n = max(1, int(L / odstep))
    q = zapas + (np.arange(n) + .5) * L / n
    uu = np.interp(q, s, u)
    return uu, k(uu), jedn(k.d(uu)), L / n


# ---------------------------------------------------------------- ostrze: pióro skrzydła jako opancerzony klin
class Ostrze:
    """Pióro skrzydła. Oś w planie ze zmiennym kursem, przekrój: grzbiet bliżej krawędzi wewnętrznej, ciemny obrzeż.

    kurs: [(t, stopnie)], z: [(t, wysokość osi)], prz: [(t, przechył w stopniach, + = krawędź zewnętrzna w dół)]
    szer: szerokość największa, wys: (grzbiet nad obrzeżem, obrzeż połowa, spód pod obrzeżem)."""

    def __init__(self, o, kurs, L, szer, wys, z, prz, udzial=.40, czub=.66, ostrosc=1.7, nos=.25, wejscie=.80):
        n = 121
        t = np.linspace(0, 1, n)
        a = np.radians(liczba(kurs)(t))
        x = o[0] + np.r_[0, np.cumsum((np.cos(a[1:]) + np.cos(a[:-1])) / 2)] * L / (n - 1)
        y = o[1] + np.r_[0, np.cumsum((np.sin(a[1:]) + np.sin(a[:-1])) / 2)] * L / (n - 1)
        zz = liczba(z)(t)
        self.L, self.t = L, t
        self.os = Krzywa(np.c_[x, y, zz], t)
        self.T = np.c_[np.cos(a), np.sin(a), np.zeros(n)]
        r = np.radians(liczba(prz)(t))
        bok = np.c_[-np.sin(a), np.cos(a), np.zeros(n)]          # na zewnątrz (+y dla lewej burty)
        gora = np.array([0, 0, 1.0])
        self.B = Krzywa(bok * np.cos(r)[:, None] - gora * np.sin(r)[:, None], t)
        self.G = Krzywa(bok * np.sin(r)[:, None] + gora * np.cos(r)[:, None], t)
        # szerokość: łagodne wejście, pełnia, zwężenie do czuba
        w = wejscie + (1 - wejscie) * np.sin(np.minimum(1, t / .42) * math.pi / 2)
        k = np.clip((t - czub) / (1 - czub), 0, 1)
        w = w * (1 - k ** ostrosc)
        w = np.maximum(w, .012)
        self.w = liczba(list(zip(t, w * szer)))
        self.wz = w
        g = np.clip(w, 0, 1) ** .8
        zw = 1 - .38 * t
        self.hg = liczba(list(zip(t, wys[0] * g * zw)))
        self.ho = liczba(list(zip(t, np.maximum(wys[1] * (1 - .45 * t) * np.clip(w * 1.6, 0, 1), .5))))
        self.hd = liczba(list(zip(t, wys[2] * g * zw)))
        # w czubie grzbiet przechodzi na środek; nos: przesunięcie czuba ku krawędzi zewnętrznej (+) lub wewnętrznej (-)
        self.ud = liczba(list(zip(t, udzial + (.5 - udzial) * k)))
        self.nos = liczba(list(zip(t, nos * szer * .5 * k ** 2)))

    def pkt(self, t, bok, gora):
        """bok, gora: tablice jak t, w j. od osi."""
        t = np.asarray(t, float)
        return self.os(t) + self.B(t) * (np.asarray(bok) + self.nos(t))[..., None] + self.G(t) * np.asarray(gora)[..., None]

    # szyny przekroju
    def wew(self, t, h=0.0, cof=0.0):
        t = np.asarray(t, float)
        return self.pkt(t, -self.w(t) * self.ud(t) + cof, h)

    def zew(self, t, h=0.0, cof=0.0):
        t = np.asarray(t, float)
        return self.pkt(t, self.w(t) * (1 - self.ud(t)) - cof, h)

    def grz(self, t, dh=0.0):
        t = np.asarray(t, float)
        return self.pkt(t, 0 * t, self.ho(t) + self.hg(t) + dh)

    def dol(self, t):
        t = np.asarray(t, float)
        return self.pkt(t, 0 * t, -self.ho(t) - self.hd(t))

    def polac(self, ktora):
        """Powierzchnia połaci: 'gw' góra wewnętrzna, 'gz' góra zewnętrzna, 'dw', 'dz' spód. v: 0 grzbiet, 1 krawędź."""
        zewn = ktora[1] == 'z'
        gora = ktora[0] == 'g'

        def f(u, v):
            a = self.grz(u) if gora else self.dol(u)
            h = self.ho(u) if gora else -self.ho(u)
            b = self.zew(u, h) if zewn else self.wew(u, h)
            k = v[..., None]
            wyp = (self.w(u) * .035 * 4 * v * (1 - v))[..., None]
            return a + (b - a) * k + self.G(u) * (wyp if gora else -wyp)
        return Pow(f, 1 if zewn == gora else -1)

    def bok(self, zewn):
        """Ciemny bok pióra między górną a dolną krawędzią."""
        f = self.zew if zewn else self.wew

        def g(u, v):
            h = self.ho(u)
            a = f(u, h)
            return a + (f(u, -h) - a) * v[..., None]
        return Pow(g, 1 if zewn else -1)

    def rdzen(self, t0, t1, cof, mat='grafit', n=48):
        t = np.linspace(t0, t1, n)
        h = self.ho(t)
        c = np.minimum(cof, self.w(t) * .22)
        Q = np.stack([self.wew(t, h - .5, c), self.wew(t, -h + .5, c), self.dol(t) + self.G(t) * 1.4, self.zew(t, -h + .5, c),
                      self.zew(t, h - .5, c), self.grz(t, -1.4)], axis=1)
        loft(Q, mat, cel=W.towarzysz('rdzeń') if W.POZIOM == 1 else None)

    def czub(self, t0, mat='zloto', pog=1.4, n=22):
        """Pełny czub (nakładka) od t0 do końca."""
        t = t0 + (1 - t0) * np.linspace(0, 1, n) ** .8
        h = self.ho(t)
        p = np.full(n, pog)
        Q = np.stack([self.pkt(t, -self.w(t) * self.ud(t) - p * .3, h), self.pkt(t, -self.w(t) * self.ud(t) - p * .3, -h),
                      self.pkt(t, 0 * t, -h - self.hd(t) - p), self.pkt(t, self.w(t) * (1 - self.ud(t)) + p * .3, -h),
                      self.pkt(t, self.w(t) * (1 - self.ud(t)) + p * .3, h), self.pkt(t, 0 * t, h + self.hg(t) + p)], axis=1)
        loft(Q, mat, True, (W.POZIOM < 2,) * 2)
